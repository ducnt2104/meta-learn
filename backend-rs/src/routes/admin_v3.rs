//! MetaLearn AI v3.0 Ultra — Comprehensive Admin Center (Pillar 1, Pillar 3 & Pillar 4):
//! - Chat & Community Moderation (single/bulk delete with reason, timed Mute, room lock/disband, Reports Queue, filter config)
//! - User Security & Recovery (Force Logout All Devices, Wallet/Ledger Inspector, 1-Click Profile Snapshot Restore)
//! - Economy Health Dashboard (MLC/MLG total supply, 14-day Faucet vs Sink chart, Top Wealthy, Inflation Alerts) & Super Admin Rebase
//! - Global Broadcast Banners, Maintenance Mode & Quick Content Moderation.

use crate::db_collections::ConsolidatedDbExt;
use crate::auth::{extract_bearer_from_headers, load_user_cached, verify_jwt, AuthUser, OptionalAuthUser};
use crate::catalog_registry;
use crate::economy_tx::{
    build_wallet_ws_patch, capture_profile_snapshot, run_mlc_transaction, MlcTxSpec,
};
use crate::error::{AppError, AppResult};
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::maintenance::{
    default_maintenance_grace_minutes, default_maintenance_reason, normalize_maintenance_scope,
    MaintenanceConfig,
};
use crate::models::{now_iso, Exam, Role, SharedLabItem, User};
use crate::models_v3::{
    AdminAuditLogDoc, ChatChannelDoc, ChatMessageDoc, ChatMuteDoc, ChatReportDoc, MailDoc,
    PrivateGroupDoc, ProfileSnapshotDoc, RewardBundle, RewardLedgerDoc, ShopItemOverrideDoc,
    SystemBroadcastDoc, SystemRuntimeConfigDoc, UserWalletDoc,
};
use crate::realtime::RealtimeEvent;
use crate::routes::admin_v2::{record_admin_audit, record_admin_audit_diff};
use crate::routes::economy::{get_or_init_wallet, utc7_date_from_ms};
use crate::state::AppState;
use crate::telemetry::{read_process_rss_mb, LiveAuditEntry};
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State};
use axum::http::HeaderMap;
use axum::response::Response;
use axum::Json;
use futures_util::{SinkExt, StreamExt, TryStreamExt};
use mongodb::bson::{doc, to_bson, Document};
use serde::Deserialize;
use serde_json::json;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::Arc;
use std::time::Duration;
use uuid::Uuid;

// =========================================================================
// PURE HELPERS (UNIT-TESTED!)
// =========================================================================

/// Parses mute duration presets (`15m`, `1h`, `24h`, `7d`, `permanent`, `unmute`) into `(muted_until_ms, is_permanent)`.
pub fn resolve_mute_duration_ms(preset: &str, now_ms: i64) -> AppResult<(i64, bool)> {
    match preset.trim().to_ascii_lowercase().as_str() {
        "15m" | "15min" => Ok((now_ms + 15 * 60 * 1000, false)),
        "1h" | "60m" => Ok((now_ms + 60 * 60 * 1000, false)),
        "24h" | "1d" => Ok((now_ms + 24 * 60 * 60 * 1000, false)),
        "7d" => Ok((now_ms + 7 * 24 * 60 * 60 * 1000, false)),
        "permanent" | "perm" | "forever" => Ok((now_ms + 100 * 365 * 24 * 60 * 60 * 1000, true)),
        "unmute" | "0" | "clear" => Ok((0, false)),
        _ => Err(AppError::validation(
            "INVALID_MUTE_DURATION",
            "Thời hạn cấm chat phải là: 15m, 1h, 24h, 7d, permanent hoặc unmute.",
        )),
    }
}

/// Computes new MLC balance during an Economy Rebase while preserving balances at or below threshold.
pub fn compute_rebased_balance(
    current_balance: i64,
    threshold_mlc: i64,
    scale_ratio: f64,
    floor_after_rebase: i64,
    hard_cap_mlc: Option<i64>,
) -> i64 {
    if current_balance <= threshold_mlc {
        return current_balance;
    }
    let ratio = scale_ratio.clamp(0.0001, 1.0);
    let excess = (current_balance - threshold_mlc) as f64;
    let scaled = threshold_mlc + (excess * ratio).round() as i64;
    let mut next = scaled.max(floor_after_rebase).min(current_balance);
    if let Some(cap) = hard_cap_mlc {
        if cap >= 0 {
            next = next.min(cap);
        }
    }
    next.max(0)
}

/// Verifies whether actor can run Super Admin operations (SuperAdmin always; Admin allowed ONLY when no SuperAdmin exists yet).
async fn ensure_super_admin_or_sole_admin(db: &mongodb::Database, user: &User) -> AppResult<()> {
    if user.role.is_super_admin() {
        return Ok(());
    }
    if user.role == Role::Admin {
        let super_count = db
            .col::<User>("users")
            .count_documents(doc! { "role": "SUPER_ADMIN", "is_active": true })
            .await
            .unwrap_or(0);
        if super_count == 0 {
            return Ok(());
        }
    }
    Err(AppError::forbidden(
        "SUPER_ADMIN_REQUIRED",
        "Chỉ Quản trị viên cấp cao mới có quyền thực hiện thao tác Tái cân bằng Kinh tế.",
    ))
}

pub async fn load_runtime_config(
    state: &AppState,
    db: &mongodb::Database,
) -> SystemRuntimeConfigDoc {
    let db_c = db.clone();
    match state
        .cache
        .get_or_load_coalesced(
            &state.cache.system_config,
            "runtime".to_string(),
            move || async move {
                let cfg = crate::cpu_guard::measure_db(
                    db_c.col::<SystemRuntimeConfigDoc>("system_runtime_config")
                        .find_one(doc! { "id": "global" }),
                )
                .await
                .ok()
                .flatten()
                .unwrap_or_default();
                serde_json::to_value(&cfg).map_err(|e| e.to_string())
            },
        )
        .await
    {
        Ok((val, _)) => serde_json::from_value::<SystemRuntimeConfigDoc>(val).unwrap_or_default(),
        Err(_) => SystemRuntimeConfigDoc::default(),
    }
}

// =========================================================================
// 1. CHAT & COMMUNITY MODERATION
// =========================================================================

#[derive(Deserialize)]
pub struct DeleteChatMsgModRequest {
    #[serde(default)]
    pub reason: String,
}

/// `POST /api/admin/moderation/messages/{id}/delete` — Soft-deletes a single message with reason + realtime push.
pub async fn mod_delete_message(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(msg_id): Path<String>,
    Json(req): Json<DeleteChatMsgModRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let db = state.db.get().await?;
    let reason = if req.reason.trim().is_empty() {
        "Vi phạm quy tắc cộng đồng".to_string()
    } else {
        req.reason.trim().chars().take(240).collect()
    };

    let col = db.col::<ChatMessageDoc>("chat_messages");
    let msg = col
        .find_one(doc! { "id": msg_id.trim() })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tin nhắn."))?;

    let tombstone = format!("Tin nhắn đã bị quản trị viên gỡ bỏ ({reason})");
    col.update_one(
        doc! { "id": &msg.id },
        doc! {
            "$set": {
                "deleted": true,
                "content": &tombstone,
                "deleted_reason": &reason,
                "deleted_by": &auth.user.id,
            }
        },
    )
    .await?;

    state.realtime.publish_room(
        &msg.channel_id,
        RealtimeEvent::new(
            "chat:message_deleted",
            Some(msg.channel_id.clone()),
            json!({
                "message_id": msg.id,
                "channel_id": msg.channel_id,
                "reason": reason,
                "tombstone": tombstone,
            }),
        ),
    );

    record_admin_audit_diff(
        &db,
        &auth.user,
        "MOD_MESSAGE_DELETE",
        "chat_message",
        Some(msg.id.clone()),
        &reason,
        Some(json!({ "content": msg.content, "sender_id": msg.sender_id })),
        Some(json!({ "deleted": true, "deleted_reason": reason })),
        json!({ "channel_id": msg.channel_id, "sender_name": msg.sender_name }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "message_id": msg.id,
        "tombstone": tombstone,
    })))
}

#[derive(Deserialize)]
pub struct BulkDeleteMessagesRequest {
    #[serde(default)]
    pub user_id: Option<String>,
    #[serde(default)]
    pub channel_id: Option<String>,
    #[serde(default)]
    pub since_ms: Option<i64>,
    #[serde(default)]
    pub until_ms: Option<i64>,
    pub reason: String,
}

/// `POST /api/admin/moderation/messages/bulk-delete` — Deletes messages matching user/channel/time range.
pub async fn mod_bulk_delete_messages(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BulkDeleteMessagesRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let reason = req.reason.trim();
    if reason.is_empty() {
        return Err(AppError::validation(
            "REASON_REQUIRED",
            "Vui lòng nhập lý do xóa hàng loạt tin nhắn.",
        ));
    }
    if req.user_id.is_none() && req.channel_id.is_none() && req.since_ms.is_none() {
        return Err(AppError::validation(
            "FILTER_REQUIRED",
            "Cần chọn ít nhất một bộ lọc (người dùng, phòng chat hoặc khoảng thời gian).",
        ));
    }

    let mut filter = doc! { "deleted": { "$ne": true } };
    if let Some(ref uid) = req.user_id {
        if !uid.trim().is_empty() {
            filter.insert("sender_id", uid.trim());
        }
    }
    if let Some(ref cid) = req.channel_id {
        if !cid.trim().is_empty() {
            filter.insert("channel_id", cid.trim());
        }
    }
    if req.since_ms.is_some() || req.until_ms.is_some() {
        let mut range = doc! {};
        if let Some(s) = req.since_ms {
            range.insert("$gte", s);
        }
        if let Some(u) = req.until_ms {
            range.insert("$lte", u);
        }
        filter.insert("created_at_ms", range);
    }

    let db = state.db.get().await?;
    let col = db.col::<ChatMessageDoc>("chat_messages");
    let tombstone = format!("Tin nhắn đã bị quản trị viên gỡ bỏ ({reason})");
    let upd = col
        .update_many(
            filter,
            doc! {
                "$set": {
                    "deleted": true,
                    "content": &tombstone,
                    "deleted_reason": reason,
                    "deleted_by": &auth.user.id,
                }
            },
        )
        .await?;

    if let Some(ref cid) = req.channel_id {
        state.realtime.publish_room(
            cid.trim(),
            RealtimeEvent::new(
                "chat:bulk_deleted",
                Some(cid.trim().to_string()),
                json!({ "user_id": req.user_id, "count": upd.modified_count, "reason": reason }),
            ),
        );
    } else {
        state.realtime.broadcast_global(RealtimeEvent::new(
            "chat:bulk_deleted",
            None,
            json!({ "user_id": req.user_id, "count": upd.modified_count, "reason": reason }),
        ));
    }

    record_admin_audit(
        &db,
        &auth.user,
        "MOD_MESSAGE_BULK_DELETE",
        "chat_message",
        req.user_id.clone().or_else(|| req.channel_id.clone()),
        reason,
        json!({
            "user_id": req.user_id,
            "channel_id": req.channel_id,
            "since_ms": req.since_ms,
            "until_ms": req.until_ms,
            "deleted_count": upd.modified_count,
        }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "deleted_count": upd.modified_count,
    })))
}

#[derive(Deserialize)]
pub struct ModMuteUserRequest {
    pub user_id: String,
    /// "15m" | "1h" | "24h" | "7d" | "permanent" | "unmute"
    pub duration: String,
    #[serde(default)]
    pub channel_id: Option<String>,
    pub reason: String,
}

/// `POST /api/admin/moderation/mute` — Timed mute (`15m/1h/24h/7d/permanent/unmute`), enforced immediately on WS + REST.
pub async fn mod_mute_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<ModMuteUserRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let reason = req.reason.trim();
    if reason.is_empty() {
        return Err(AppError::validation(
            "REASON_REQUIRED",
            "Vui lòng nhập lý do cấm chat.",
        ));
    }
    let db = state.db.get().await?;
    let target = db
        .col::<User>("users")
        .find_one(doc! { "id": req.user_id.trim() })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy người dùng."))?;

    if target.role.rank() >= auth.user.role.rank() && target.id != auth.user.id {
        return Err(AppError::forbidden(
            "ROLE_HIERARCHY_BLOCKED",
            "Không thể cấm chat tài khoản có cấp quản trị cao hơn hoặc ngang cấp.",
        ));
    }

    let now_ms = chrono::Utc::now().timestamp_millis();
    let (muted_until_ms, is_permanent) = resolve_mute_duration_ms(&req.duration, now_ms)?;
    let before_muted = target.muted_until_ms;

    if muted_until_ms == 0 {
        // Unmute
        db.col::<User>("users")
            .update_one(
                doc! { "id": &target.id },
                doc! { "$set": { "muted_until_ms": mongodb::bson::Bson::Null, "updated_at": now_iso() } },
            )
            .await?;
        let _ = db
            .col::<ChatMuteDoc>("chat_mutes")
            .delete_many(doc! { "user_id": &target.id })
            .await;
    } else {
        let mute_doc = ChatMuteDoc {
            id: Uuid::new_v4().to_string(),
            user_id: target.id.clone(),
            channel_id: req
                .channel_id
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string),
            muted_until_ms,
            mute_chat: true,
            ban_images: false,
            ban_links: false,
            ban_exam_share: false,
            is_permanent,
            duration_preset: Some(req.duration.trim().to_ascii_lowercase()),
            reason: reason.chars().take(240).collect(),
            muted_by: auth.user.id.clone(),
            created_at: now_iso(),
        };
        db.col::<ChatMuteDoc>("chat_mutes")
            .insert_one(&mute_doc)
            .await?;
        if mute_doc.channel_id.is_none() {
            db.col::<User>("users")
                .update_one(
                    doc! { "id": &target.id },
                    doc! { "$set": { "muted_until_ms": muted_until_ms, "updated_at": now_iso() } },
                )
                .await?;
        }
    }

    state.cache.invalidate_user(&target.id).await;
    state.realtime.push_user(
        &target.id,
        RealtimeEvent::new(
            "chat:muted",
            req.channel_id.clone(),
            json!({
                "muted_until_ms": if muted_until_ms == 0 { serde_json::Value::Null } else { json!(muted_until_ms) },
                "is_permanent": is_permanent,
                "duration": req.duration,
                "reason": reason,
            }),
        ),
    );

    record_admin_audit_diff(
        &db,
        &auth.user,
        if muted_until_ms == 0 {
            "MOD_USER_UNMUTE"
        } else {
            "MOD_USER_MUTE"
        },
        "user",
        Some(target.id.clone()),
        reason,
        Some(json!({ "muted_until_ms": before_muted })),
        Some(json!({ "muted_until_ms": muted_until_ms, "is_permanent": is_permanent })),
        json!({ "username": target.username, "duration": req.duration, "channel_id": req.channel_id }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "user_id": target.id,
        "muted_until_ms": if muted_until_ms == 0 { None } else { Some(muted_until_ms) },
        "is_permanent": is_permanent,
    })))
}

#[derive(Deserialize)]
pub struct ModRoomActionRequest {
    /// "chat_channel" | "private_group"
    #[serde(default = "default_chat_channel_kind")]
    pub kind: String,
    /// "lock" | "unlock" | "disband"
    pub action: String,
    pub reason: String,
}

fn default_chat_channel_kind() -> String {
    "chat_channel".to_string()
}

/// `POST /api/admin/moderation/rooms/{id}/action` — Lock/Unlock/Disband chat room or private group.
pub async fn mod_room_action(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(room_id): Path<String>,
    Json(req): Json<ModRoomActionRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let reason = req.reason.trim();
    if reason.is_empty() {
        return Err(AppError::validation("REASON_REQUIRED", "Vui lòng nhập lý do xử lý phòng."));
    }
    let act = req.action.trim().to_ascii_lowercase();
    if !matches!(act.as_str(), "lock" | "unlock" | "disband") {
        return Err(AppError::validation(
            "INVALID_ACTION",
            "Hành động phải là lock, unlock hoặc disband.",
        ));
    }

    let db = state.db.get().await?;
    let set_doc = match act.as_str() {
        "lock" => doc! { "is_locked": true },
        "unlock" => doc! { "is_locked": false },
        _ => doc! { "is_disbanded": true, "is_locked": true, "disbanded_at": now_iso() },
    };

    if req.kind.eq_ignore_ascii_case("private_group") {
        let res = db
            .col::<PrivateGroupDoc>("private_groups")
            .update_one(doc! { "id": room_id.trim() }, doc! { "$set": set_doc })
            .await?;
        if res.matched_count == 0 {
            return Err(AppError::not_found("Không tìm thấy nhóm kín."));
        }
    } else {
        let res = db
            .col::<ChatChannelDoc>("chat_channels")
            .update_one(doc! { "id": room_id.trim() }, doc! { "$set": set_doc })
            .await?;
        if res.matched_count == 0 {
            return Err(AppError::not_found("Không tìm thấy phòng trò chuyện."));
        }
    }

    record_admin_audit(
        &db,
        &auth.user,
        &format!("MOD_ROOM_{}", act.to_ascii_uppercase()),
        &req.kind,
        Some(room_id.trim().to_string()),
        reason,
        json!({ "action": act }),
    )
    .await;

    Ok(Json(json!({ "ok": true, "room_id": room_id, "action": act })))
}

#[derive(Deserialize, Default)]
pub struct ReportsListQuery {
    pub status: Option<String>,
    pub limit: Option<u64>,
}

/// `GET /api/admin/moderation/reports` — Violations Reports Queue.
pub async fn list_moderation_reports(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<ReportsListQuery>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let db = state.db.get().await?;
    let mut filter = doc! {};
    if let Some(st) = q.status.as_deref().map(str::trim).filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all")) {
        filter.insert("status", st.to_ascii_lowercase());
    }
    let limit = q.limit.unwrap_or(50).clamp(1, 200) as i64;
    let items = db
        .col::<ChatReportDoc>("chat_reports")
        .find(filter)
        .sort(doc! { "created_at_ms": -1, "created_at": -1 })
        .limit(limit)
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    let open_count = db
        .col::<ChatReportDoc>("chat_reports")
        .count_documents(doc! { "status": "open" })
        .await
        .unwrap_or(0);
    Ok(Json(json!({ "items": items, "open_count": open_count })))
}

#[derive(Deserialize)]
pub struct ResolveReportRequest {
    /// "dismiss" | "delete_message" | "mute_15m" | "mute_24h" | "lock_room"
    pub action: String,
    #[serde(default)]
    pub note: String,
}

/// `POST /api/admin/moderation/reports/{id}/resolve`
pub async fn resolve_moderation_report(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(report_id): Path<String>,
    Json(req): Json<ResolveReportRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let db = state.db.get().await?;
    let reports_col = db.col::<ChatReportDoc>("chat_reports");
    let report = reports_col
        .find_one(doc! { "id": report_id.trim() })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy báo cáo vi phạm."))?;

    let act = req.action.trim().to_ascii_lowercase();
    let note = if req.note.trim().is_empty() {
        format!("Xử lý báo cáo: {act}")
    } else {
        req.note.trim().chars().take(240).collect()
    };

    if act == "delete_message" || act == "mute_15m" || act == "mute_24h" {
        let tombstone = format!("Tin nhắn đã bị quản trị viên gỡ bỏ ({note})");
        let _ = db
            .col::<ChatMessageDoc>("chat_messages")
            .update_one(
                doc! { "id": &report.message_id },
                doc! { "$set": { "deleted": true, "content": &tombstone, "deleted_reason": &note, "deleted_by": &auth.user.id } },
            )
            .await;
        state.realtime.publish_room(
            &report.channel_id,
            RealtimeEvent::new(
                "chat:message_deleted",
                Some(report.channel_id.clone()),
                json!({ "message_id": report.message_id, "channel_id": report.channel_id, "reason": note, "tombstone": tombstone }),
            ),
        );
    }

    if (act == "mute_15m" || act == "mute_24h") && report.sender_id.is_some() {
        let uid = report.sender_id.clone().unwrap_or_default();
        let dur = if act == "mute_15m" { "15m" } else { "24h" };
        let now_ms = chrono::Utc::now().timestamp_millis();
        if let Ok((until_ms, _)) = resolve_mute_duration_ms(dur, now_ms) {
            let _ = db
                .col::<User>("users")
                .update_one(
                    doc! { "id": &uid },
                    doc! { "$set": { "muted_until_ms": until_ms, "updated_at": now_iso() } },
                )
                .await;
            state.cache.invalidate_user(&uid).await;
        }
    } else if act == "lock_room" {
        let _ = db
            .col::<ChatChannelDoc>("chat_channels")
            .update_one(doc! { "id": &report.channel_id }, doc! { "$set": { "is_locked": true } })
            .await;
    }

    let next_status = if act == "dismiss" { "dismissed" } else { "resolved" };
    reports_col
        .update_one(
            doc! { "id": &report.id },
            doc! {
                "$set": {
                    "status": next_status,
                    "resolved_by": &auth.user.id,
                    "resolution_action": &act,
                    "resolution_note": &note,
                    "resolved_at": now_iso(),
                }
            },
        )
        .await?;

    record_admin_audit(
        &db,
        &auth.user,
        "MOD_REPORT_RESOLVE",
        "chat_report",
        Some(report.id.clone()),
        &note,
        json!({ "action": act, "message_id": report.message_id, "channel_id": report.channel_id }),
    )
    .await;

    Ok(Json(json!({ "ok": true, "status": next_status, "action": act })))
}

/// `GET /api/admin/moderation/filter-config`
pub async fn get_moderation_filter_config(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<SystemRuntimeConfigDoc>> {
    auth.require_moderator()?;
    let db = state.db.get().await?;
    Ok(Json(load_runtime_config(&state, &db).await))
}

#[derive(Deserialize)]
pub struct UpdateFilterConfigRequest {
    pub custom_banned_words: Vec<String>,
    pub block_spam_links: bool,
}

/// `PUT /api/admin/moderation/filter-config`
pub async fn update_moderation_filter_config(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UpdateFilterConfigRequest>,
) -> AppResult<Json<SystemRuntimeConfigDoc>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let mut cfg = load_runtime_config(&state, &db).await;
    cfg.custom_banned_words = req
        .custom_banned_words
        .into_iter()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty() && s.len() <= 64)
        .take(200)
        .collect();
    cfg.block_spam_links = req.block_spam_links;
    cfg.updated_at = now_iso();
    cfg.updated_at_ms = chrono::Utc::now().timestamp_millis();

    db.col::<SystemRuntimeConfigDoc>("system_runtime_config")
        .update_one(
            doc! { "id": "global" },
            doc! {
                "$set": {
                    "custom_banned_words": &cfg.custom_banned_words,
                    "block_spam_links": cfg.block_spam_links,
                    "updated_at": &cfg.updated_at,
                    "updated_at_ms": cfg.updated_at_ms,
                },
                "$setOnInsert": {
                    "id": "global",
                    "maintenance_mode": cfg.maintenance_mode,
                    "maintenance_message": &cfg.maintenance_message,
                    "daily_repeatable_mlc_cap": cfg.daily_repeatable_mlc_cap,
                    "giftcode_max_mlc_admin": cfg.giftcode_max_mlc_admin,
                    "giftcode_max_mlc_super_admin": cfg.giftcode_max_mlc_super_admin,
                    "inflation_alert_threshold_mlc": cfg.inflation_alert_threshold_mlc,
                }
            },
        )
        .upsert(true)
        .await?;
    state.cache.invalidate_system_ops().await;

    record_admin_audit(
        &db,
        &auth.user,
        "MOD_FILTER_CONFIG_UPDATE",
        "system_config",
        Some("global".into()),
        "Cập nhật bộ lọc từ cấm & chống spam liên kết",
        json!({ "banned_words_count": cfg.custom_banned_words.len(), "block_spam_links": cfg.block_spam_links }),
    )
    .await;

    Ok(Json(cfg))
}

// =========================================================================
// 2. USER SECURITY, WALLET/LEDGER INSPECTOR & 1-CLICK SNAPSHOT RESTORE
// =========================================================================

#[derive(Deserialize, Default)]
pub struct RevokeSessionRequest {
    #[serde(default)]
    pub reason: String,
}

/// `POST /api/admin/users/{id}/revoke-sessions` — Forces logout on all active devices via `token_version` bump.
pub async fn revoke_user_sessions(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_id): Path<String>,
    Json(req): Json<RevokeSessionRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let target = db
        .col::<User>("users")
        .find_one(doc! { "id": target_id.trim() })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy người dùng."))?;

    db.col::<User>("users")
        .update_one(
            doc! { "id": &target.id },
            doc! {
                "$inc": { "token_version": 1_i32 },
                "$set": { "updated_at": now_iso() },
            },
        )
        .await?;
    state.cache.invalidate_user(&target.id).await;
    state.realtime.push_user(
        &target.id,
        RealtimeEvent::new(
            "auth:session_revoked",
            None,
            json!({ "message": "Quản trị viên đã yêu cầu đăng xuất khỏi mọi thiết bị." }),
        ),
    );

    let reason = if req.reason.trim().is_empty() {
        "Buộc đăng xuất toàn bộ thiết bị".to_string()
    } else {
        req.reason.trim().to_string()
    };
    record_admin_audit(
        &db,
        &auth.user,
        "USER_REVOKE_SESSIONS",
        "user",
        Some(target.id.clone()),
        &reason,
        json!({ "username": target.username }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "message": format!("Đã buộc đăng xuất mọi phiên của tài khoản {}.", target.username),
    })))
}

/// `GET /api/admin/users/{id}/wallet-ledger` — Inspects any user's wallet & dual-currency ledger.
pub async fn get_user_wallet_and_ledger(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, target_id.trim()).await?;
    let ledger = db
        .col::<RewardLedgerDoc>("reward_ledger")
        .find(doc! { "user_id": target_id.trim() })
        .sort(doc! { "created_at_ms": -1 })
        .limit(80)
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    Ok(Json(json!({
        "wallet": wallet,
        "ledger": ledger,
    })))
}

/// `GET /api/admin/users/{id}/snapshots` — Lists backup Profile Snapshots for 1-click recovery.
pub async fn list_user_snapshots(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let items = db
        .col::<ProfileSnapshotDoc>("profile_snapshots")
        .find(doc! { "user_id": target_id.trim() })
        .sort(doc! { "created_at_ms": -1 })
        .limit(30)
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    Ok(Json(json!({ "items": items })))
}

/// `POST /api/admin/users/{id}/snapshots/{snap_id}/restore` — 1-click profile & loadout restore from Snapshot.
pub async fn restore_user_snapshot(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((target_id, snap_id)): Path<(String, String)>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let snap = db
        .col::<ProfileSnapshotDoc>("profile_snapshots")
        .find_one(doc! { "id": snap_id.trim(), "user_id": target_id.trim() })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy bản sao dự phòng hồ sơ này."))?;

    // Save a pre-restore safety backup first!
    let _ = capture_profile_snapshot(&db, target_id.trim(), "pre_restore", Some(auth.user.id.clone())).await;

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let bson_eq = to_bson(&snap.equipped)
        .map_err(|_| AppError::internal("Không thể mã hóa trang bị từ bản sao."))?;
    let bson_presets = to_bson(&snap.presets)
        .map_err(|_| AppError::internal("Không thể mã hóa bộ phối từ bản sao."))?;

    // Atomic targeted `$set` on users & user_wallets — NEVER `replace_one`!
    let _ = db
        .col::<User>("users")
        .update_one(
            doc! { "id": target_id.trim() },
            doc! {
                "$set": {
                    "full_name": &snap.full_name,
                    "education_level": &snap.education_level,
                    "grade_level": &snap.grade_level,
                    "school_name": &snap.school_name,
                    "updated_at": &now,
                }
            },
        )
        .await?;

    let _ = db
        .col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! { "user_id": target_id.trim() },
            doc! {
                "$set": {
                    "balance": snap.wallet_balance_mlc,
                    "mld_balance": snap.wallet_balance_mld,
                    "exp": snap.wallet_exp as i64,
                    "daily_streak": snap.daily_streak as i64,
                    "owned_items": &snap.owned_items,
                    "equipped": bson_eq,
                    "presets": bson_presets,
                    "updated_at": &now,
                    "updated_at_ms": now_ms,
                },
                "$inc": { "version": 1_i64 }
            },
        )
        .await?;

    state.cache.invalidate_user(target_id.trim()).await;
    let restored_wallet = get_or_init_wallet(&db, target_id.trim()).await?;
    state.realtime.push_user(
        target_id.trim(),
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&restored_wallet, "snapshot_restore", &[]),
        ),
    );

    record_admin_audit(
        &db,
        &auth.user,
        "USER_SNAPSHOT_RESTORE",
        "user",
        Some(target_id.clone()),
        &format!("Khôi phục hồ sơ từ bản sao {}", snap.created_at),
        json!({ "snapshot_id": snap.id, "trigger": snap.trigger }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "wallet": restored_wallet,
        "message": "Đã khôi phục hồ sơ & trang bị từ bản sao dự phòng thành công!",
    })))
}

// =========================================================================
// 3. ECONOMY HEALTH DASHBOARD & SUPER ADMIN REBASE TOOL (PILLAR 3 + 4)
// =========================================================================

fn read_bson_i64_safe(doc: &Document, key: &str) -> i64 {
    match doc.get(key) {
        Some(mongodb::bson::Bson::Int64(v)) => *v,
        Some(mongodb::bson::Bson::Int32(v)) => *v as i64,
        Some(mongodb::bson::Bson::Double(v)) if v.is_finite() => v.round() as i64,
        Some(mongodb::bson::Bson::String(s)) => s.trim().parse::<i64>().unwrap_or(0),
        _ => 0,
    }
}

#[derive(Deserialize, Default)]
pub struct EconomyHealthQuery {
    #[serde(default)]
    pub days: Option<i64>,
}

/// Computes exact Gini coefficient (`0.0..=1.0`), Top 10% wealth share (`0.0..=100.0%`),
/// and median balance over non-negative balances.
pub fn compute_gini_and_top10(raw_balances: &[i64]) -> (f64, f64, i64) {
    let mut vals: Vec<i64> = raw_balances.iter().map(|&v| v.max(0)).collect();
    if vals.is_empty() {
        return (0.0, 0.0, 0);
    }
    vals.sort_unstable();
    let n = vals.len();
    let median = if n % 2 == 1 {
        vals[n / 2]
    } else {
        (vals[n / 2 - 1].saturating_add(vals[n / 2])) / 2
    };
    let total: f64 = vals.iter().map(|&v| v as f64).sum();
    if total <= 0.0 {
        return (0.0, 0.0, median);
    }
    // Standard sorted-vector Gini: G = sum_{i=1..n} (2i - n - 1) * x_i / (n * sum x_i)
    let mut weighted_sum = 0.0_f64;
    let nf = n as f64;
    for (idx, &v) in vals.iter().enumerate() {
        let i = (idx + 1) as f64;
        weighted_sum += (2.0 * i - nf - 1.0) * (v as f64);
    }
    let gini = (weighted_sum / (nf * total)).clamp(0.0, 1.0);
    let top_k = ((n as f64 * 0.1).ceil() as usize).max(1).min(n);
    let top_sum: f64 = vals[n - top_k..].iter().map(|&v| v as f64).sum();
    let top10_pct = ((top_sum / total) * 1000.0).round() / 10.0;
    (((gini * 1000.0).round() / 1000.0), top10_pct, median)
}

fn classify_faucet_source(kind: &str) -> (&'static str, &'static str) {
    let k = kind.trim().to_ascii_lowercase();
    if k.contains("exam") || k.contains("bounty") || k.contains("duel") || k.contains("score") {
        ("exam_rewards", "Thi thử & Đấu trường")
    } else if k.contains("quest") || k.contains("milestone") || k.contains("achievement") || k.contains("compendium") || k.contains("pass") {
        ("quests_milestones", "Nhiệm vụ & Thành tựu")
    } else if k.contains("checkin") || k.contains("streak") || k.contains("pomodoro") || k.contains("focus") || k.contains("lesson") {
        ("checkin_focus", "Điểm danh, Bài học & Tập trung")
    } else if k.contains("giftcode") || k.contains("event") || k.contains("mail") || k.contains("boss") {
        ("giftcode_events", "Giftcode, Hòm thư & Sự kiện")
    } else if k.contains("admin") || k.contains("grant") || k.contains("refund") {
        ("admin_grants", "Quản trị cấp & Hoàn trả")
    } else {
        ("other_faucet", "Nguồn tạo khác")
    }
}

fn classify_sink_source(kind: &str) -> (&'static str, &'static str) {
    let k = kind.trim().to_ascii_lowercase();
    if k.contains("upgrade") || k.contains("tier") || k.contains("evolve") {
        ("cosmetic_upgrade", "Nâng bậc Hiệu ứng (Bậc 2–7)")
    } else if k.contains("chest") || k.contains("mystery") || k.contains("gacha") || k.contains("limited") {
        ("chests_limited", "Rương Kho báu & Vật phẩm Hữu hạn")
    } else if k.contains("pet") {
        ("pet_care_breakthrough", "Thú cưng & Đột phá Linh thú")
    } else if k.contains("preset") || k.contains("utility") || k.contains("streak") || k.contains("perk") || k.contains("shield") || k.contains("audio") {
        ("utilities_perks", "Slot Bộ phối & Đặc quyền học tập")
    } else if k.contains("shop") || k.contains("purchase") || k.contains("combo") || k.contains("bundle") || k.contains("market") {
        ("shop_purchase", "Mua vật phẩm Cửa hàng")
    } else if k.contains("rebase") {
        ("admin_rebase", "Chuẩn hóa kinh tế (Rebase)")
    } else {
        ("other_sink", "Nguồn tiêu khác")
    }
}

pub fn compute_economy_health_score(
    mlc_burn_ratio: f64,
    mld_burn_ratio: f64,
    gini_mlc: f64,
    anomaly_count: usize,
    wallet_count: usize,
    net_inflation_7d_pct: f64,
) -> (u32, &'static str, &'static str) {
    let mut score: f64 = 100.0;
    // 1. MLC burn balance (ideal 0.65..=1.15)
    if mlc_burn_ratio < 0.65 {
        score -= ((0.65 - mlc_burn_ratio) / 0.65) * 32.0;
    } else if mlc_burn_ratio > 1.35 {
        score -= ((mlc_burn_ratio - 1.35).min(0.8) / 0.8) * 14.0;
    }
    // 2. MLD burn balance (ideal 0.35..=1.10)
    if mld_burn_ratio < 0.35 {
        score -= ((0.35 - mld_burn_ratio) / 0.35) * 20.0;
    }
    // 3. Wealth concentration (Gini > 0.62 starts warning)
    if gini_mlc > 0.62 {
        score -= ((gini_mlc - 0.62) / 0.38).min(1.0) * 22.0;
    }
    // 4. Anomaly wallet ratio
    if wallet_count > 0 && anomaly_count > 0 {
        let ratio = (anomaly_count as f64 / wallet_count as f64).min(1.0);
        score -= (ratio * 28.0).min(18.0);
    }
    // 5. 7-day net inflation spike
    if net_inflation_7d_pct > 15.0 {
        score -= ((net_inflation_7d_pct - 15.0) / 45.0).min(1.0) * 15.0;
    }

    let final_score = score.round().clamp(0.0, 100.0) as u32;
    if final_score >= 72 {
        (final_score, "healthy", "Khỏe mạnh")
    } else if final_score >= 45 {
        (final_score, "inflation_warning", "Cảnh báo lạm phát")
    } else {
        (final_score, "critical_imbalance", "Mất cân bằng nghiêm trọng")
    }
}

#[allow(clippy::too_many_arguments)]
pub fn build_economy_policy_recommendations(
    mlc_burn_ratio: f64,
    mld_burn_ratio: f64,
    gini_mlc: f64,
    top10_pct_mlc: f64,
    anomaly_count: usize,
    threshold_mlc: i64,
    admin_gift_faucet_share_pct: f64,
    total_mld_supply: i64,
    outlier_days_count: usize,
) -> Vec<serde_json::Value> {
    let mut recs: Vec<serde_json::Value> = Vec::new();

    if mlc_burn_ratio < 0.65 {
        let pct = (mlc_burn_ratio * 100.0).round() as i64;
        let sev = if mlc_burn_ratio < 0.4 { "critical" } else { "warning" };
        recs.push(json!({
            "id": "policy_mlc_sink_deficit",
            "severity": sev,
            "title": "Tỷ lệ tiêu hủy Xu Học tập (MLC) đang thấp hơn ngưỡng cân bằng",
            "evidence": format!("Tỷ lệ tiêu hủy/tạo mới MLC hiện chỉ đạt {pct}% (mục tiêu an toàn: 65% – 105%)."),
            "suggested_actions": [
                "Áp dụng bảng giá phân tầng cao cho nhóm vật phẩm S, SS, SSS để hấp thụ lượng Xu dư thừa.",
                "Khuyến khích học sinh nâng bậc hiệu ứng (Bậc 2–7) và mở Rương Tinh Vân / Thần Thoại.",
                "Rà soát giới hạn thưởng lặp bài thi hằng ngày để giữ sức mua ổn định."
            ],
            "dry_run_preset": {
                "threshold_mlc": threshold_mlc,
                "scale_ratio": 0.05,
                "hard_cap_mlc": threshold_mlc.saturating_mul(2),
                "price_multiplier_high_rarity": 1.5,
                "reason_template": format!("Cân bằng cung cầu Xu Học tập khi tỷ lệ tiêu hủy ở mức {pct}%")
            }
        }));
    }

    if mld_burn_ratio < 0.40 && total_mld_supply > 0 {
        let pct = (mld_burn_ratio * 100.0).round() as i64;
        recs.push(json!({
            "id": "policy_mld_sink_expansion",
            "severity": if mld_burn_ratio < 0.15 { "critical" } else { "warning" },
            "title": "Kim Cương Tri Thức (MLD) tích trữ cao, cần đẩy mạnh kênh tiêu hủy",
            "evidence": format!("Tổng cung đạt {total_mld_supply} MLD nhưng tỷ lệ tiêu hủy MLD mới đạt {pct}% (mục tiêu >= 40%)."),
            "suggested_actions": [
                "Mở đợt vật phẩm Hữu hạn (Limited SSS) giới hạn số lượng toàn server định giá bằng MLD trong 72 giờ.",
                "Đẩy mạnh kênh tiêu MLD qua Đột phá Linh thú (Cấp 2–5), Nâng bậc Bậc 4–7 và Mở khóa Slot Bộ trang bị nhanh (Slot 4–5).",
                "Kích hoạt ưu đãi Rương Độc Bản và Khiên bảo vệ chuỗi học bằng MLD."
            ]
        }));
    }

    if gini_mlc >= 0.70 || top10_pct_mlc >= 65.0 || anomaly_count > 0 {
        recs.push(json!({
            "id": "policy_wealth_concentration",
            "severity": if gini_mlc >= 0.80 || anomaly_count >= 5 { "critical" } else { "warning" },
            "title": "Tài sản tập trung mạnh ở nhóm ví dẫn đầu",
            "evidence": format!(
                "Chỉ số Gini MLC = {:.2}, Top 10% ví nắm giữ {:.1}% tổng cung và có {anomaly_count} tài khoản vượt ngưỡng cảnh báo.",
                gini_mlc, top10_pct_mlc
            ),
            "suggested_actions": [
                "Chạy Mô phỏng Chuẩn hóa (Dry Run Rebase) cho các ví vượt ngưỡng lạm phát cũ để xem tác động tới Gini trước khi áp dụng.",
                "Ưu tiên tạo vật phẩm sưu tầm Chí tôn SSS đắt giá để nhóm ví giàu tự nguyện tiêu Xu thay vì can thiệp đột ngột."
            ],
            "dry_run_preset": {
                "threshold_mlc": threshold_mlc,
                "scale_ratio": 0.01,
                "hard_cap_mlc": threshold_mlc.saturating_mul(2),
                "reason_template": "Chuẩn hóa số dư vượt ngưỡng nhằm thu hẹp chênh lệch tài sản và bảo vệ giá trị Xu Học tập"
            }
        }));
    }

    if admin_gift_faucet_share_pct >= 35.0 || outlier_days_count > 0 {
        recs.push(json!({
            "id": "policy_faucet_spike_guard",
            "severity": "warning",
            "title": "Phát hiện ngày đột biến phát hành tiền tệ từ Giftcode / Cấp phát",
            "evidence": format!(
                "Có {outlier_days_count} ngày đột biến trong chu kỳ và nhóm Giftcode/Admin chiếm {:.1}% tổng nguồn tạo mới.",
                admin_gift_faucet_share_pct
            ),
            "suggested_actions": [
                "Bật thang đo Logarit (Symlog) trên biểu đồ để quan sát chính xác xu hướng của các ngày học bình thường.",
                "Chuyển phần thưởng Giftcode/Sự kiện từ tiền mặt MLC lớn sang vật phẩm độc quyền hoặc đá nâng bậc không gây lạm phát."
            ]
        }));
    }

    if recs.is_empty() {
        recs.push(json!({
            "id": "policy_healthy_status",
            "severity": "info",
            "title": "Nền kinh tế MLC & MLD đang vận hành ổn định",
            "evidence": format!(
                "Tỷ lệ tiêu hủy MLC đạt {}%, MLD đạt {}%, chỉ số Gini = {:.2}.",
                (mlc_burn_ratio * 100.0).round() as i64,
                (mld_burn_ratio * 100.0).round() as i64,
                gini_mlc
            ),
            "suggested_actions": [
                "Duy trì chu kỳ xoay vòng vật phẩm Hữu hạn hằng tuần để giữ nhịp tiêu thụ tự nhiên.",
                "Tiếp tục theo dõi tỷ lệ lạm phát ròng 7 ngày và 30 ngày trong các đợt sự kiện lớn."
            ]
        }));
    }

    recs
}

/// `GET /api/admin/economy/health?days=7|14|30` — Deep Dual-Currency Economy Health (MLC + MLD),
/// Gini & Top 10% share, Velocity, Net Inflation 7d/30d, Faucet/Sink Breakdowns, Outlier Flags & Policy Advisor.
/// Backed by MongoDB Aggregation + 60s L1 Moka TTL cache per `days` window.
pub async fn get_economy_health(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<EconomyHealthQuery>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;

    let window_days: i64 = match query.days.unwrap_or(14) {
        7 => 7,
        30 => 30,
        _ => 14,
    };
    let cache_key = format!("v9_days_{window_days}");
    if let Some(cached) = state.cache.admin_economy_health.get(&cache_key).await {
        state.cache.record_hit();
        return Ok(Json(cached));
    }
    state.cache.record_miss();

    let db = state.db.get().await?;
    let cfg = load_runtime_config(&state, &db).await;
    let threshold = cfg.inflation_alert_threshold_mlc.max(1);
    let wallets_col = db.col::<Document>("user_wallets");
    let ledger_col = db.col::<Document>("reward_ledger");

    let now_ms = chrono::Utc::now().timestamp_millis();
    let lookback_days = window_days.max(30);
    let lookback_ago_ms = now_ms - lookback_days * 24 * 60 * 60 * 1000;
    let lookback_ago_dt = mongodb::bson::DateTime::from_millis(lookback_ago_ms);
    let lookback_ago_iso = chrono::DateTime::from_timestamp_millis(lookback_ago_ms)
        .map(|d| d.to_rfc3339())
        .unwrap_or_default();
    let window_start_ms = now_ms - window_days * 24 * 60 * 60 * 1000;
    let seven_days_ago_ms = now_ms - 7 * 24 * 60 * 60 * 1000;
    let thirty_days_ago_ms = now_ms - 30 * 24 * 60 * 60 * 1000;

    // Fetch projected wallet balances (lightweight 4-field projection) for exact supply, Gini, Top 10%, Median, Top 15
    let wallets_fut = async {
        match wallets_col
            .find(doc! {})
            .projection(doc! {
                "_id": 0,
                "user_id": 1,
                "balance": 1,
                "mld_balance": 1,
                "mlg_balance": 1,
                "total_earned": 1
            })
            .await
        {
            Ok(cur) => cur.try_collect::<Vec<Document>>().await,
            Err(e) => Err(e),
        }
    };

    // Fetch projected 30d ledger records to compute exact dual-currency daily series, 7d/30d inflation,
    // velocity, active wallets, and Faucet/Sink breakdowns in 1 single DB round-trip!
    let ledger_fut = async {
        match ledger_col
            .find(doc! {
                "$or": [
                    { "created_at_ms": { "$gte": lookback_ago_ms } },
                    { "created_at": { "$gte": lookback_ago_dt } },
                    { "created_at": { "$gte": &lookback_ago_iso } }
                ]
            })
            .projection(doc! {
                "_id": 0,
                "user_id": 1,
                "kind": 1,
                "flow_type": 1,
                "delta_mlc": 1,
                "delta_mld": 1,
                "delta_mlg": 1,
                "created_at_ms": 1,
                "created_at": 1
            })
            .await
        {
            Ok(cur) => cur.try_collect::<Vec<Document>>().await,
            Err(e) => Err(e),
        }
    };

    let (wallets_res, ledger_res) = tokio::join!(wallets_fut, ledger_fut);
    let raw_wallets = wallets_res.map_err(|e| {
        AppError::db_op_full("/api/admin/economy/health", "users(wallet)", "find_projected", e)
    })?;
    let mut raw_ledger = match ledger_res {
        Ok(docs) => docs,
        Err(e) => {
            tracing::error!(endpoint = "/api/admin/economy/health", error = %e, "reward_ledger scan failed; trying mlc_transactions fallback");
            Vec::new()
        }
    };

    // Supplement from `mlc_transactions` if `reward_ledger` is empty on older DBs
    if raw_ledger.is_empty() {
        if let Ok(cur) = db
            .col::<Document>("mlc_transactions")
            .find(doc! { "created_at_ms": { "$gte": lookback_ago_ms } })
            .projection(doc! { "_id": 0, "user_id": 1, "kind": 1, "amount": 1, "delta_mld": 1, "created_at_ms": 1 })
            .await
        {
            if let Ok(txs) = cur.try_collect::<Vec<Document>>().await {
                for tx in txs {
                    let amt = read_bson_i64_safe(&tx, "amount");
                    let mld = read_bson_i64_safe(&tx, "delta_mld");
                    let ts = read_bson_i64_safe(&tx, "created_at_ms");
                    let kind = tx.get_str("kind").unwrap_or("tx").to_string();
                    let uid = tx.get_str("user_id").unwrap_or("").to_string();
                    raw_ledger.push(doc! {
                        "user_id": uid,
                        "kind": kind,
                        "delta_mlc": amt,
                        "delta_mld": mld,
                        "created_at_ms": ts,
                    });
                }
            }
        }
    }

    let wallet_count = raw_wallets.len();
    let mut mlc_balances: Vec<i64> = Vec::with_capacity(wallet_count);
    let mut mld_balances: Vec<i64> = Vec::with_capacity(wallet_count);
    let mut total_mlc_supply: i64 = 0;
    let mut total_mld_supply: i64 = 0;
    let mut anomaly_count: usize = 0;
    let mut normalized_wallets: Vec<(i64, String, i64, i64)> = Vec::with_capacity(wallet_count);

    for w in &raw_wallets {
        let bal = read_bson_i64_safe(w, "balance");
        let mld = if w.contains_key("mld_balance") {
            read_bson_i64_safe(w, "mld_balance")
        } else {
            read_bson_i64_safe(w, "mlg_balance")
        };
        let earned = read_bson_i64_safe(w, "total_earned");
        let uid = w.get_str("user_id").unwrap_or("").to_string();
        mlc_balances.push(bal);
        mld_balances.push(mld);
        total_mlc_supply = total_mlc_supply.saturating_add(bal);
        total_mld_supply = total_mld_supply.saturating_add(mld);
        if bal >= threshold {
            anomaly_count += 1;
        }
        normalized_wallets.push((bal, uid, mld, earned));
    }

    let (gini_mlc, top10_pct_share_mlc, median_mlc) = compute_gini_and_top10(&mlc_balances);
    let (gini_mld, top10_pct_share_mld, _) = compute_gini_and_top10(&mld_balances);

    normalized_wallets.sort_by_key(|a| std::cmp::Reverse(a.0));
    normalized_wallets.truncate(15);

    let uid_set: Vec<String> = normalized_wallets
        .iter()
        .map(|(_, uid, _, _)| uid.trim())
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();
    let mut user_map: HashMap<String, (String, String, String)> = HashMap::with_capacity(uid_set.len());
    if !uid_set.is_empty() {
        if let Ok(cur) = db
            .col::<Document>("users")
            .find(doc! { "id": { "$in": &uid_set } })
            .projection(doc! { "_id": 0, "id": 1, "username": 1, "full_name": 1, "role": 1 })
            .await
        {
            if let Ok(docs) = cur.try_collect::<Vec<Document>>().await {
                for u in docs {
                    if let Ok(uid) = u.get_str("id") {
                        let username = u.get_str("username").unwrap_or("unknown").to_string();
                        let full_name = u.get_str("full_name").unwrap_or("Người dùng").to_string();
                        let role = u.get_str("role").unwrap_or("STUDENT").to_string();
                        user_map.insert(uid.to_string(), (username, full_name, role));
                    }
                }
            }
        }
    }

    let top_accounts: Vec<serde_json::Value> = normalized_wallets
        .iter()
        .map(|(bal, uid, mld, earned)| {
            let u = user_map.get(uid.as_str());
            json!({
                "user_id": uid,
                "username": u.map(|x| x.0.as_str()).unwrap_or("unknown"),
                "full_name": u.map(|x| x.1.as_str()).unwrap_or("Người dùng"),
                "role": u.map(|x| x.2.as_str()).unwrap_or("STUDENT"),
                "mlc_balance": bal,
                "mld_balance": mld,
                "mlg_balance": mld,
                "total_earned": earned,
                "is_anomaly": *bal >= threshold,
            })
        })
        .collect();

    // Daily dual-currency series for requested window_days + 7d/30d net inflation + breakdowns
    // Tuple: (faucet_mlc, sink_mlc, faucet_mld, sink_mld)
    let mut daily_map: BTreeMap<String, (i64, i64, i64, i64)> = BTreeMap::new();
    for day_offset in (0..window_days).rev() {
        let day_key = utc7_date_from_ms(now_ms - day_offset * 24 * 60 * 60 * 1000);
        daily_map.entry(day_key).or_insert((0, 0, 0, 0));
    }

    let mut total_faucet_window_mlc: i64 = 0;
    let mut total_sink_window_mlc: i64 = 0;
    let mut total_faucet_window_mld: i64 = 0;
    let mut total_sink_window_mld: i64 = 0;
    let mut net_mlc_7d: i64 = 0;
    let mut net_mlc_30d: i64 = 0;
    let mut active_wallets_set: HashSet<String> = HashSet::new();

    // Breakdown maps: category -> (label, mlc, mld, tx_count)
    let mut faucet_bd: HashMap<&'static str, (&'static str, i64, i64, u64)> = HashMap::new();
    let mut sink_bd: HashMap<&'static str, (&'static str, i64, i64, u64)> = HashMap::new();

    for row in &raw_ledger {
        let ts_ms = {
            let ms = read_bson_i64_safe(row, "created_at_ms");
            if ms > 0 {
                ms
            } else if let Ok(dt) = row.get_datetime("created_at") {
                dt.timestamp_millis()
            } else if let Ok(iso) = row.get_str("created_at") {
                chrono::DateTime::parse_from_rfc3339(iso)
                    .map(|d| d.timestamp_millis())
                    .unwrap_or(0)
            } else {
                0
            }
        };
        if ts_ms < lookback_ago_ms {
            continue;
        }
        let d_mlc = read_bson_i64_safe(row, "delta_mlc");
        let d_mld = if row.contains_key("delta_mld") {
            read_bson_i64_safe(row, "delta_mld")
        } else {
            read_bson_i64_safe(row, "delta_mlg")
        };
        let kind = row.get_str("kind").unwrap_or("");
        let flow = row.get_str("flow_type").unwrap_or("");
        let is_rebase = flow.eq_ignore_ascii_case("rebase") || kind.contains("rebase");

        if ts_ms >= seven_days_ago_ms {
            net_mlc_7d = net_mlc_7d.saturating_add(d_mlc);
        }
        if ts_ms >= thirty_days_ago_ms {
            net_mlc_30d = net_mlc_30d.saturating_add(d_mlc);
        }

        if ts_ms < window_start_ms {
            continue;
        }
        if let Ok(uid) = row.get_str("user_id") {
            if !uid.trim().is_empty() {
                active_wallets_set.insert(uid.to_string());
            }
        }

        let dk = utc7_date_from_ms(ts_ms);
        let entry = daily_map.entry(dk).or_insert((0, 0, 0, 0));

        if d_mlc > 0 {
            entry.0 = entry.0.saturating_add(d_mlc);
            total_faucet_window_mlc = total_faucet_window_mlc.saturating_add(d_mlc);
        } else if d_mlc < 0 {
            let abs_v = d_mlc.abs();
            entry.1 = entry.1.saturating_add(abs_v);
            if !is_rebase {
                total_sink_window_mlc = total_sink_window_mlc.saturating_add(abs_v);
            }
        }

        if d_mld > 0 {
            entry.2 = entry.2.saturating_add(d_mld);
            total_faucet_window_mld = total_faucet_window_mld.saturating_add(d_mld);
        } else if d_mld < 0 {
            let abs_v = d_mld.abs();
            entry.3 = entry.3.saturating_add(abs_v);
            total_sink_window_mld = total_sink_window_mld.saturating_add(abs_v);
        }

        if d_mlc > 0 || d_mld > 0 {
            let (cat, lbl) = classify_faucet_source(kind);
            let b = faucet_bd.entry(cat).or_insert((lbl, 0, 0, 0));
            b.1 = b.1.saturating_add(d_mlc.max(0));
            b.2 = b.2.saturating_add(d_mld.max(0));
            b.3 = b.3.saturating_add(1);
        }
        if d_mlc < 0 || d_mld < 0 {
            let (cat, lbl) = classify_sink_source(kind);
            let b = sink_bd.entry(cat).or_insert((lbl, 0, 0, 0));
            b.1 = b.1.saturating_add(if d_mlc < 0 { d_mlc.abs() } else { 0 });
            b.2 = b.2.saturating_add(if d_mld < 0 { d_mld.abs() } else { 0 });
            b.3 = b.3.saturating_add(1);
        }
    }

    // Outlier detection using median of non-zero daily peaks so 100M spikes are clearly flagged
    let mut mlc_peaks: Vec<i64> = daily_map
        .values()
        .map(|&(f, s, _, _)| f.max(s))
        .filter(|&v| v > 0)
        .collect();
    mlc_peaks.sort_unstable();
    let median_daily_mlc = if mlc_peaks.is_empty() {
        0
    } else {
        mlc_peaks[mlc_peaks.len() / 2]
    };

    let mut mld_peaks: Vec<i64> = daily_map
        .values()
        .map(|&(_, _, fm, sm)| fm.max(sm))
        .filter(|&v| v > 0)
        .collect();
    mld_peaks.sort_unstable();
    let median_daily_mld = if mld_peaks.is_empty() {
        0
    } else {
        mld_peaks[mld_peaks.len() / 2]
    };

    let mut outlier_days_count = 0usize;
    let daily_series: Vec<serde_json::Value> = daily_map
        .into_iter()
        .map(|(date, (faucet_mlc, sink_mlc, faucet_mld, sink_mld))| {
            let peak_mlc = faucet_mlc.max(sink_mlc);
            let peak_mld = faucet_mld.max(sink_mld);
            let is_outlier_mlc = peak_mlc >= 10_000
                && ((median_daily_mlc > 0 && peak_mlc as f64 >= (median_daily_mlc as f64) * 3.5)
                    || (median_daily_mlc == 0 && peak_mlc >= 100_000));
            let is_outlier_mld = peak_mld >= 50
                && ((median_daily_mld > 0 && peak_mld as f64 >= (median_daily_mld as f64) * 3.5)
                    || (median_daily_mld == 0 && peak_mld >= 200));
            if is_outlier_mlc || is_outlier_mld {
                outlier_days_count += 1;
            }
            let outlier_note = if is_outlier_mlc && is_outlier_mld {
                Some("Đột biến đồng thời MLC & MLD")
            } else if is_outlier_mlc {
                Some("Đột biến dòng chảy MLC")
            } else if is_outlier_mld {
                Some("Đột biến dòng chảy MLD")
            } else {
                None
            };
            json!({
                "date": date,
                "faucet_mlc": faucet_mlc,
                "sink_mlc": sink_mlc,
                "net_mlc": faucet_mlc - sink_mlc,
                "faucet_mld": faucet_mld,
                "sink_mld": sink_mld,
                "net_mld": faucet_mld - sink_mld,
                "mld_minted": faucet_mld,
                "mlg_minted": faucet_mld,
                "is_outlier_mlc": is_outlier_mlc,
                "is_outlier_mld": is_outlier_mld,
                "outlier_note": outlier_note,
            })
        })
        .collect();

    let mlc_burn_ratio = if total_faucet_window_mlc > 0 {
        ((total_sink_window_mlc as f64 / total_faucet_window_mlc as f64) * 100.0).round() / 100.0
    } else if total_sink_window_mlc > 0 {
        1.0
    } else {
        0.0
    };
    let mld_burn_ratio = if total_faucet_window_mld > 0 {
        ((total_sink_window_mld as f64 / total_faucet_window_mld as f64) * 100.0).round() / 100.0
    } else if total_sink_window_mld > 0 {
        1.0
    } else {
        0.0
    };

    let velocity_mlc = if total_mlc_supply > 0 {
        (((total_faucet_window_mlc + total_sink_window_mlc) as f64 / total_mlc_supply as f64)
            * 100.0)
            .round()
            / 100.0
    } else {
        0.0
    };
    let velocity_mld = if total_mld_supply > 0 {
        (((total_faucet_window_mld + total_sink_window_mld) as f64 / total_mld_supply as f64)
            * 100.0)
            .round()
            / 100.0
    } else {
        0.0
    };

    let base_supply_7d = (total_mlc_supply - net_mlc_7d).max(1);
    let net_inflation_7d_pct =
        (((net_mlc_7d as f64 / base_supply_7d as f64) * 1000.0).round() / 10.0).clamp(-100.0, 999.9);
    let base_supply_30d = (total_mlc_supply - net_mlc_30d).max(1);
    let net_inflation_30d_pct = (((net_mlc_30d as f64 / base_supply_30d as f64) * 1000.0).round()
        / 10.0)
        .clamp(-100.0, 999.9);

    let mut faucet_breakdown: Vec<serde_json::Value> = faucet_bd
        .into_iter()
        .map(|(cat, (lbl, mlc, mld, tx_count))| {
            let share_mlc_pct = if total_faucet_window_mlc > 0 {
                ((mlc as f64 / total_faucet_window_mlc as f64) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            let share_mld_pct = if total_faucet_window_mld > 0 {
                ((mld as f64 / total_faucet_window_mld as f64) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            json!({
                "category": cat,
                "label": lbl,
                "mlc": mlc,
                "mld": mld,
                "share_mlc_pct": share_mlc_pct,
                "share_mld_pct": share_mld_pct,
                "tx_count": tx_count,
            })
        })
        .collect();
    faucet_breakdown.sort_by(|a, b| {
        b["mlc"].as_i64().unwrap_or(0).cmp(&a["mlc"].as_i64().unwrap_or(0))
    });

    let mut sink_breakdown: Vec<serde_json::Value> = sink_bd
        .into_iter()
        .map(|(cat, (lbl, mlc, mld, tx_count))| {
            let share_mlc_pct = if total_sink_window_mlc > 0 {
                ((mlc as f64 / total_sink_window_mlc as f64) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            let share_mld_pct = if total_sink_window_mld > 0 {
                ((mld as f64 / total_sink_window_mld as f64) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            json!({
                "category": cat,
                "label": lbl,
                "mlc": mlc,
                "mld": mld,
                "share_mlc_pct": share_mlc_pct,
                "share_mld_pct": share_mld_pct,
                "tx_count": tx_count,
            })
        })
        .collect();
    sink_breakdown.sort_by(|a, b| {
        b["mlc"].as_i64().unwrap_or(0).cmp(&a["mlc"].as_i64().unwrap_or(0))
    });

    let admin_gift_share_pct: f64 = faucet_breakdown
        .iter()
        .filter(|item| {
            matches!(
                item["category"].as_str(),
                Some("giftcode_events") | Some("admin_grants")
            )
        })
        .map(|item| item["share_mlc_pct"].as_f64().unwrap_or(0.0))
        .sum();

    let (health_score, health_status, health_label_vi) = compute_economy_health_score(
        mlc_burn_ratio,
        mld_burn_ratio,
        gini_mlc,
        anomaly_count,
        wallet_count,
        net_inflation_7d_pct,
    );

    let policy_recommendations = build_economy_policy_recommendations(
        mlc_burn_ratio,
        mld_burn_ratio,
        gini_mlc,
        top10_pct_share_mlc,
        anomaly_count,
        threshold,
        admin_gift_share_pct,
        total_mld_supply,
        outlier_days_count,
    );

    let payload = json!({
        "window_days": window_days,
        "wallet_count": wallet_count,
        "active_wallets_window": active_wallets_set.len(),
        "total_mlc_supply": total_mlc_supply,
        "total_mld_supply": total_mld_supply,
        "total_mlg_supply": total_mld_supply,
        "total_faucet_window_mlc": total_faucet_window_mlc,
        "total_sink_window_mlc": total_sink_window_mlc,
        "total_faucet_window_mld": total_faucet_window_mld,
        "total_sink_window_mld": total_sink_window_mld,
        "total_faucet_14d": total_faucet_window_mlc,
        "total_sink_14d": total_sink_window_mlc,
        "sink_to_faucet_ratio": mlc_burn_ratio,
        "mlc_burn_ratio": mlc_burn_ratio,
        "mld_burn_ratio": mld_burn_ratio,
        "health_score": health_score,
        "health_status": health_status,
        "health_label_vi": health_label_vi,
        "gini_mlc": gini_mlc,
        "gini_mld": gini_mld,
        "top10_pct_share_mlc": top10_pct_share_mlc,
        "top10_pct_share_mld": top10_pct_share_mld,
        "median_mlc": median_mlc,
        "velocity_mlc": velocity_mlc,
        "velocity_mld": velocity_mld,
        "net_inflation_7d_pct": net_inflation_7d_pct,
        "net_inflation_30d_pct": net_inflation_30d_pct,
        "inflation_threshold_mlc": threshold,
        "anomaly_count": anomaly_count,
        "top_accounts": top_accounts,
        "daily_series": daily_series,
        "faucet_breakdown": faucet_breakdown,
        "sink_breakdown": sink_breakdown,
        "policy_recommendations": policy_recommendations,
    });

    state
        .cache
        .admin_economy_health
        .insert(cache_key, payload.clone())
        .await;

    Ok(Json(payload))
}

#[derive(Deserialize)]
pub struct EconomyRebaseRequest {
    /// Only accounts with balance strictly above this threshold are rebased (default: 50,000 MLC).
    #[serde(default = "default_rebase_threshold")]
    pub threshold_mlc: i64,
    /// Scale factor applied to excess above threshold (e.g., 0.01 turns 9.9M excess into 99k).
    #[serde(default = "default_rebase_ratio")]
    pub scale_ratio: f64,
    /// Optional absolute ceiling after rebase (e.g., 25,000 MLC).
    #[serde(default)]
    pub hard_cap_mlc: Option<i64>,
    #[serde(default = "default_dry_run_true")]
    pub dry_run: bool,
    pub reason: String,
}

fn default_rebase_threshold() -> i64 {
    50_000
}
fn default_rebase_ratio() -> f64 {
    0.01
}
fn default_dry_run_true() -> bool {
    true
}

/// `POST /api/admin/economy/rebase` — Super Admin transparent anti-inflation currency rebase.
pub async fn rebase_economy(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<EconomyRebaseRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    ensure_super_admin_or_sole_admin(&db, &auth.user).await?;
    let reason = req.reason.trim();
    if reason.is_empty() {
        return Err(AppError::validation(
            "REASON_REQUIRED",
            "Vui lòng nhập lý do tái cân bằng kinh tế để thông báo minh bạch tới người dùng.",
        ));
    }

    let threshold = req.threshold_mlc.max(1_000);
    let all_wallet_bals: Vec<Document> = db
        .col::<Document>("user_wallets")
        .find(doc! {})
        .projection(doc! { "_id": 0, "user_id": 1, "balance": 1 })
        .await?
        .try_collect()
        .await?;
    let mut before_bals: Vec<i64> = Vec::with_capacity(all_wallet_bals.len());
    let mut after_bals: Vec<i64> = Vec::with_capacity(all_wallet_bals.len());
    let mut before_total_supply_mlc: i64 = 0;
    let mut after_total_supply_mlc: i64 = 0;
    for wd in &all_wallet_bals {
        let b = read_bson_i64_safe(wd, "balance").max(0);
        before_bals.push(b);
        before_total_supply_mlc = before_total_supply_mlc.saturating_add(b);
        let projected = if b > threshold {
            compute_rebased_balance(b, threshold, req.scale_ratio, threshold, req.hard_cap_mlc)
                .min(b)
        } else {
            b
        };
        after_bals.push(projected);
        after_total_supply_mlc = after_total_supply_mlc.saturating_add(projected);
    }
    let (before_gini_mlc, _, _) = compute_gini_and_top10(&before_bals);
    let (after_gini_mlc, _, _) = compute_gini_and_top10(&after_bals);

    let affected = db
        .col::<UserWalletDoc>("user_wallets")
        .find(doc! { "balance": { "$gt": threshold } })
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let mut preview_rows = Vec::new();
    let mut total_removed_mlc: i64 = 0;
    let mut affected_user_ids = Vec::new();
    let batch_id = Uuid::new_v4().to_string();

    for w in affected {
        let next_bal = compute_rebased_balance(
            w.balance,
            threshold,
            req.scale_ratio,
            threshold,
            req.hard_cap_mlc,
        );
        if next_bal >= w.balance {
            continue;
        }
        let delta = w.balance - next_bal;
        total_removed_mlc += delta;
        affected_user_ids.push(w.user_id.clone());

        if !req.dry_run {
            let _ = capture_profile_snapshot(
                &db,
                &w.user_id,
                "economy_rebase",
                Some(auth.user.id.clone()),
            )
            .await;

            let outcome = run_mlc_transaction(
                &db,
                MlcTxSpec {
                    user_id: w.user_id.clone(),
                    idempotency_key: format!("rebase:{batch_id}:{}", w.user_id),
                    kind: "economy_rebase".to_string(),
                    set_exact_balance: Some(next_bal),
                    flow_type: Some("rebase".to_string()),
                    metadata: json!({
                        "batch_id": batch_id,
                        "before_mlc": w.balance,
                        "after_mlc": next_bal,
                        "reason": reason,
                    }),
                    ..Default::default()
                },
            )
            .await?;

            state.realtime.push_user(
                &w.user_id,
                RealtimeEvent::new(
                    "wallet:updated",
                    None,
                    build_wallet_ws_patch(&outcome.wallet, "economy_rebase", &[]),
                ),
            );
        }

        preview_rows.push(json!({
            "user_id": w.user_id,
            "before_mlc": w.balance,
            "after_mlc": next_bal,
            "delta_mlc": -delta,
        }));
    }

    if !req.dry_run && !affected_user_ids.is_empty() {
        // Send transparent inbox notice to all affected users
        let now = now_iso();
        let now_ms = chrono::Utc::now().timestamp_millis();
        let notice_mail = MailDoc {
            id: Uuid::new_v4().to_string(),
            scope: "users".to_string(),
            target_user_ids: affected_user_ids.clone(),
            classroom_id: None,
            sender_id: auth.user.id.clone(),
            sender_name: "Ban Quản trị MetaLearn AI".to_string(),
            title: "Thông báo chuẩn hóa mặt bằng giá trị Xu Học tập (MLC)".to_string(),
            body: format!(
                "Hệ thống đã thực hiện tái cân bằng giá trị Xu Học tập về chuẩn mới (100 MLC ≈ 1 bài thi đạt chuẩn hoặc 1 phiên tập trung 25 phút). Lý do: {reason}. Toàn bộ vật phẩm, danh hiệu, khung đại diện và lịch sử học tập của bạn được bảo toàn nguyên vẹn 100%."
            ),
            rewards: RewardBundle::default(),
            expires_at_ms: None,
            claim_count: 0,
            created_at: now,
            created_at_ms: now_ms,
        };
        let _ = db.col::<MailDoc>("mails").insert_one(&notice_mail).await;

        record_admin_audit(
            &db,
            &auth.user,
            "ECONOMY_REBASE",
            "economy",
            Some(batch_id.clone()),
            reason,
            json!({
                "affected_count": affected_user_ids.len(),
                "total_removed_mlc": total_removed_mlc,
                "threshold_mlc": threshold,
                "scale_ratio": req.scale_ratio,
                "hard_cap_mlc": req.hard_cap_mlc,
            }),
        )
        .await;
        state.cache.invalidate_admin_caches().await;
    }

    Ok(Json(json!({
        "ok": true,
        "dry_run": req.dry_run,
        "affected_count": preview_rows.len(),
        "total_removed_mlc": total_removed_mlc,
        "before_total_supply_mlc": before_total_supply_mlc,
        "after_total_supply_mlc": after_total_supply_mlc,
        "before_gini_mlc": before_gini_mlc,
        "after_gini_mlc": after_gini_mlc,
        "projected_burn_ratio_lift_pct": if before_total_supply_mlc > 0 {
            ((total_removed_mlc as f64 / before_total_supply_mlc as f64) * 1000.0).round() / 10.0
        } else {
            0.0
        },
        "preview": preview_rows,
    })))
}

#[derive(Deserialize, Default)]
pub struct CleanupBase64Request {
    #[serde(default)]
    pub max_batch: Option<usize>,
}

/// `POST /api/admin/storage/cleanup-base64` — Migrates legacy inline `data_base64` records in `exam_media`
/// out of MongoDB Atlas M0 into Cloudinary (or persistent disk) to keep DB storage strictly `< 250 MB / 512 MB`.
pub async fn cleanup_base64_media(
    State(state): State<AppState>,
    auth: AuthUser,
    body: Option<Json<CleanupBase64Request>>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let max_batch = body.and_then(|b| b.0.max_batch).unwrap_or(100);
    let report = crate::media::cleanup_legacy_base64_media(&db, &state.config, max_batch).await?;
    state.cache.infra_db_stats.invalidate_all();
    state.cache.cloudinary_usage_cache.invalidate_all();
    record_admin_audit(
        &db,
        &auth.user,
        "CLEANUP_LEGACY_BASE64_MEDIA",
        "storage",
        None,
        "Dọn dữ liệu ảnh base64 tồn đọng trong MongoDB sang Cloudinary/Đĩa",
        report.clone(),
    )
    .await;
    Ok(Json(report))
}

// =========================================================================
// 4. GLOBAL BROADCAST BANNER, MAINTENANCE MODE & CONTENT MODERATION
// =========================================================================

/// `GET /api/system/status` — Public cached active broadcasts & maintenance status.
pub async fn get_public_system_status(
    State(state): State<AppState>,
    _opt_auth: OptionalAuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    if let Some(cached) = state.cache.active_broadcasts.get("status").await {
        state.cache.record_hit();
        return Ok(json_response_with_etag(
            &headers,
            &cached,
            CachePolicy::PUBLIC_DISCOVERY,
            Some("HIT"),
        ));
    }
    state.cache.record_miss();

    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let broadcasts = db
        .col::<SystemBroadcastDoc>("system_broadcasts")
        .find(doc! {
            "is_active": true,
            "$or": [
                { "expires_at_ms": null },
                { "expires_at_ms": { "$gt": now_ms } }
            ]
        })
        .sort(doc! { "created_at_ms": -1 })
        .limit(5)
        .await?
        .try_collect::<Vec<_>>()
        .await
        .unwrap_or_default();

    let maint = state.maintenance.snapshot();
    let payload = json!({
        "maintenance_mode": maint.enabled,
        "maintenance_message": maint.reason,
        "maintenance": maint.to_public_json(),
        "broadcasts": broadcasts,
    });
    state
        .cache
        .active_broadcasts
        .insert("status".to_string(), payload.clone())
        .await;

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PUBLIC_DISCOVERY,
        Some("MISS"),
    ))
}

/// `GET /api/admin/broadcasts`
pub async fn list_admin_broadcasts(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let items = db
        .col::<SystemBroadcastDoc>("system_broadcasts")
        .find(doc! {})
        .sort(doc! { "created_at_ms": -1 })
        .limit(50)
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    let maint = state.maintenance.snapshot();
    Ok(Json(json!({
        "items": items,
        "maintenance_mode": maint.enabled,
        "maintenance_message": maint.reason,
        "maintenance": maint.to_public_json(),
    })))
}

#[derive(Deserialize)]
pub struct CreateBroadcastRequest {
    /// "info" | "maintenance" | "event"
    #[serde(default = "default_broadcast_level")]
    pub level: String,
    pub title: String,
    pub message: String,
    #[serde(default)]
    pub link_url: Option<String>,
    #[serde(default)]
    pub expires_at_ms: Option<i64>,
}

fn default_broadcast_level() -> String {
    "info".to_string()
}

/// `POST /api/admin/broadcasts`
pub async fn create_broadcast(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateBroadcastRequest>,
) -> AppResult<Json<SystemBroadcastDoc>> {
    auth.require_admin()?;
    let level = req.level.trim().to_ascii_lowercase();
    if !matches!(level.as_str(), "info" | "maintenance" | "event") {
        return Err(AppError::validation(
            "INVALID_LEVEL",
            "Mức độ thông báo phải là info, maintenance hoặc event.",
        ));
    }
    let title = req.title.trim().to_string();
    let message = req.message.trim().to_string();
    if title.is_empty() || message.is_empty() {
        return Err(AppError::validation(
            "INVALID_BROADCAST",
            "Tiêu đề và nội dung thông báo không được để trống.",
        ));
    }

    let db = state.db.get().await?;
    let doc_item = SystemBroadcastDoc {
        id: Uuid::new_v4().to_string(),
        level,
        title: title.chars().take(120).collect(),
        message: message.chars().take(400).collect(),
        link_url: req
            .link_url
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && s.len() <= 300),
        is_active: true,
        expires_at_ms: req.expires_at_ms,
        created_by: auth.user.id.clone(),
        created_by_name: auth.user.full_name.clone(),
        created_at: now_iso(),
        created_at_ms: chrono::Utc::now().timestamp_millis(),
    };
    db.col::<SystemBroadcastDoc>("system_broadcasts")
        .insert_one(&doc_item)
        .await?;
    state.cache.invalidate_system_ops().await;
    state
        .maintenance
        .broadcast_notice(json!({ "broadcast": doc_item }));
    state.realtime.broadcast_global(RealtimeEvent::new(
        "system:broadcast",
        None,
        json!({ "broadcast": doc_item }),
    ));

    push_live_audit_to_telemetry(
        &state,
        &auth.user,
        "BROADCAST_CREATE",
        "system_broadcast",
        Some(doc_item.id.clone()),
        &doc_item.title,
    );
    record_admin_audit(
        &db,
        &auth.user,
        "BROADCAST_CREATE",
        "system_broadcast",
        Some(doc_item.id.clone()),
        &doc_item.title,
        json!({ "level": doc_item.level }),
    )
    .await;

    Ok(Json(doc_item))
}

/// `DELETE /api/admin/broadcasts/{id}`
pub async fn delete_broadcast(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    db.col::<SystemBroadcastDoc>("system_broadcasts")
        .update_one(doc! { "id": id.trim() }, doc! { "$set": { "is_active": false } })
        .await?;
    state.cache.invalidate_system_ops().await;
    Ok(Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct ToggleMaintenanceRequest {
    pub enabled: bool,
    #[serde(default)]
    pub scope: Option<String>,
    #[serde(default, alias = "message")]
    pub reason: Option<String>,
    #[serde(default, alias = "estimatedEndAt")]
    pub estimated_end_at: Option<String>,
    #[serde(default)]
    pub estimated_end_at_ms: Option<i64>,
    #[serde(default, alias = "scheduledStartAt")]
    pub scheduled_start_at: Option<String>,
    #[serde(default)]
    pub scheduled_start_at_ms: Option<i64>,
    #[serde(default)]
    pub allow_active_exam_grace_minutes: Option<u32>,
}

/// `PUT /api/admin/maintenance` — Enables/disables Hard Maintenance Mode (DB -> RAM Hub + live SSE + Audit diff).
pub async fn set_maintenance_mode(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<ToggleMaintenanceRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let mut cfg = load_runtime_config(&state, &db).await;
    let before_maint = state.maintenance.snapshot();
    let before_snapshot = before_maint.to_public_json();

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let scope = req
        .scope
        .as_deref()
        .map(normalize_maintenance_scope)
        .unwrap_or_else(|| normalize_maintenance_scope(&cfg.maintenance_scope));
    let reason = req
        .reason
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(300).collect::<String>())
        .unwrap_or_else(|| {
            if cfg.maintenance_message.trim().is_empty() {
                default_maintenance_reason()
            } else {
                cfg.maintenance_message.clone()
            }
        });
    let grace_minutes = req
        .allow_active_exam_grace_minutes
        .map(|m| m.min(180))
        .unwrap_or_else(|| {
            if cfg.maintenance_allow_active_exam_grace_minutes == 0 && !before_maint.enabled {
                default_maintenance_grace_minutes()
            } else {
                cfg.maintenance_allow_active_exam_grace_minutes
            }
        });

    let (started_at, started_at_ms) = if req.enabled {
        if before_maint.enabled && before_maint.started_at_ms.is_some() {
            (before_maint.started_at.clone(), before_maint.started_at_ms)
        } else {
            (Some(now.clone()), Some(now_ms))
        }
    } else {
        (None, None)
    };

    let estimated_end_at = if req.enabled {
        req.estimated_end_at
            .map(|s| s.trim().chars().take(64).collect::<String>())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                req.estimated_end_at_ms
                    .and_then(chrono::DateTime::from_timestamp_millis)
                    .map(|dt| dt.to_rfc3339())
            })
    } else {
        None
    };
    let estimated_end_at_ms = if req.enabled {
        req.estimated_end_at_ms.or_else(|| {
            estimated_end_at
                .as_deref()
                .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
                .map(|dt| dt.timestamp_millis())
        })
    } else {
        None
    };

    let scheduled_start_at = if req.enabled {
        None
    } else {
        req.scheduled_start_at
            .map(|s| s.trim().chars().take(64).collect::<String>())
            .filter(|s| !s.is_empty())
    };
    let scheduled_start_at_ms = if req.enabled {
        None
    } else {
        req.scheduled_start_at_ms.or_else(|| {
            scheduled_start_at
                .as_deref()
                .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
                .map(|dt| dt.timestamp_millis())
        })
    };

    cfg.maintenance_mode = req.enabled;
    cfg.maintenance_scope = scope.clone();
    cfg.maintenance_message = reason.clone();
    cfg.maintenance_started_at = started_at.clone();
    cfg.maintenance_started_at_ms = started_at_ms;
    cfg.maintenance_estimated_end_at = estimated_end_at.clone();
    cfg.maintenance_estimated_end_at_ms = estimated_end_at_ms;
    cfg.maintenance_scheduled_start_at = scheduled_start_at.clone();
    cfg.maintenance_scheduled_start_at_ms = scheduled_start_at_ms;
    cfg.maintenance_allow_active_exam_grace_minutes = grace_minutes;
    cfg.maintenance_updated_by = Some(auth.user.full_name.clone());
    cfg.updated_at = now.clone();
    cfg.updated_at_ms = now_ms;

    let opt_str_bson = |v: &Option<String>| -> mongodb::bson::Bson {
        match v {
            Some(s) => mongodb::bson::Bson::String(s.clone()),
            None => mongodb::bson::Bson::Null,
        }
    };
    let opt_i64_bson = |v: Option<i64>| -> mongodb::bson::Bson {
        match v {
            Some(n) => mongodb::bson::Bson::Int64(n),
            None => mongodb::bson::Bson::Null,
        }
    };

    db.col::<SystemRuntimeConfigDoc>("system_runtime_config")
        .update_one(
            doc! { "id": "global" },
            doc! {
                "$set": {
                    "maintenance_mode": cfg.maintenance_mode,
                    "maintenance_scope": &cfg.maintenance_scope,
                    "maintenance_message": &cfg.maintenance_message,
                    "maintenance_started_at": opt_str_bson(&cfg.maintenance_started_at),
                    "maintenance_started_at_ms": opt_i64_bson(cfg.maintenance_started_at_ms),
                    "maintenance_estimated_end_at": opt_str_bson(&cfg.maintenance_estimated_end_at),
                    "maintenance_estimated_end_at_ms": opt_i64_bson(cfg.maintenance_estimated_end_at_ms),
                    "maintenance_scheduled_start_at": opt_str_bson(&cfg.maintenance_scheduled_start_at),
                    "maintenance_scheduled_start_at_ms": opt_i64_bson(cfg.maintenance_scheduled_start_at_ms),
                    "maintenance_allow_active_exam_grace_minutes": cfg.maintenance_allow_active_exam_grace_minutes as i64,
                    "maintenance_updated_by": opt_str_bson(&cfg.maintenance_updated_by),
                    "updated_at": &cfg.updated_at,
                    "updated_at_ms": cfg.updated_at_ms,
                },
                "$setOnInsert": {
                    "id": "global",
                    "custom_banned_words": &cfg.custom_banned_words,
                    "block_spam_links": cfg.block_spam_links,
                    "daily_repeatable_mlc_cap": cfg.daily_repeatable_mlc_cap,
                    "giftcode_max_mlc_admin": cfg.giftcode_max_mlc_admin,
                    "giftcode_max_mlc_super_admin": cfg.giftcode_max_mlc_super_admin,
                    "inflation_alert_threshold_mlc": cfg.inflation_alert_threshold_mlc,
                }
            },
        )
        .upsert(true)
        .await?;

    let next_maint = MaintenanceConfig::from_runtime_doc(&cfg);
    let after_snapshot = next_maint.to_public_json();

    // Update live RAM MaintenanceHub (pushes `system:maintenance_changed` SSE to all connected clients!)
    state.maintenance.update(next_maint);
    state.cache.invalidate_system_ops().await;
    state.cache.bootstrap_cache.invalidate_all();

    state.realtime.broadcast_global(RealtimeEvent::new(
        "system:maintenance",
        None,
        json!({
            "maintenance_mode": cfg.maintenance_mode,
            "message": cfg.maintenance_message,
            "maintenance": after_snapshot,
        }),
    ));

    push_live_audit_to_telemetry(
        &state,
        &auth.user,
        "SYSTEM_MAINTENANCE_TOGGLE",
        "system_config",
        Some("global".into()),
        if cfg.maintenance_mode {
            "Bật chế độ bảo trì cứng hệ thống"
        } else {
            "Tắt chế độ bảo trì hệ thống"
        },
    );
    record_admin_audit_diff(
        &db,
        &auth.user,
        "SYSTEM_MAINTENANCE_TOGGLE",
        "system_config",
        Some("global".into()),
        if cfg.maintenance_mode {
            "Bật chế độ bảo trì cứng hệ thống"
        } else {
            "Tắt chế độ bảo trì hệ thống"
        },
        Some(before_snapshot),
        Some(after_snapshot.clone()),
        json!({
            "scope": cfg.maintenance_scope,
            "reason": cfg.maintenance_message,
            "allow_active_exam_grace_minutes": cfg.maintenance_allow_active_exam_grace_minutes,
        }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "maintenance_mode": cfg.maintenance_mode,
        "maintenance_message": cfg.maintenance_message,
        "maintenance": after_snapshot,
    })))
}

#[derive(Deserialize)]
pub struct MaintenanceWarningRequest {
    #[serde(default = "default_warning_minutes")]
    pub minutes: u32,
    #[serde(default)]
    pub scope: Option<String>,
    #[serde(default, alias = "message")]
    pub reason: Option<String>,
}

fn default_warning_minutes() -> u32 {
    5
}

/// `POST /api/admin/maintenance/warning` — Broadcasts a pre-maintenance countdown (default 5 min) over SSE & WS.
pub async fn broadcast_maintenance_warning(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<MaintenanceWarningRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let minutes = req.minutes.clamp(1, 120);
    let now_ms = chrono::Utc::now().timestamp_millis();
    let scheduled_ms = now_ms + (minutes as i64) * 60_000;
    let scheduled_iso = chrono::DateTime::from_timestamp_millis(scheduled_ms)
        .map(|dt| dt.to_rfc3339())
        .unwrap_or_else(now_iso);

    let current = state.maintenance.snapshot();
    let scope = req
        .scope
        .as_deref()
        .map(normalize_maintenance_scope)
        .unwrap_or_else(|| current.scope.clone());
    let reason = req
        .reason
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(300).collect::<String>())
        .unwrap_or_else(|| {
            format!(
                "Hệ thống sẽ bắt đầu bảo trì nâng cấp sau {minutes} phút. Vui lòng hoàn tất và lưu bài làm hiện tại."
            )
        });

    let db = state.db.get().await?;
    let now = now_iso();
    let _ = db
        .col::<SystemRuntimeConfigDoc>("system_runtime_config")
        .update_one(
            doc! { "id": "global" },
            doc! {
                "$set": {
                    "maintenance_scope": &scope,
                    "maintenance_scheduled_start_at": &scheduled_iso,
                    "maintenance_scheduled_start_at_ms": scheduled_ms,
                    "maintenance_updated_by": &auth.user.full_name,
                    "updated_at": &now,
                    "updated_at_ms": now_ms,
                }
            },
        )
        .upsert(true)
        .await;

    let mut next_cfg = current.clone();
    next_cfg.scope = scope.clone();
    next_cfg.scheduled_start_at = Some(scheduled_iso.clone());
    next_cfg.scheduled_start_at_ms = Some(scheduled_ms);
    next_cfg.updated_by = Some(auth.user.full_name.clone());
    next_cfg.updated_at = now.clone();
    state.maintenance.load_initial(next_cfg);
    state.maintenance.broadcast_countdown(
        minutes,
        &scope,
        &reason,
        Some(scheduled_iso.clone()),
        Some(scheduled_ms),
    );
    state.cache.invalidate_system_ops().await;

    state.realtime.broadcast_global(RealtimeEvent::new(
        "system:maintenance_countdown",
        None,
        json!({
            "minutes_remaining": minutes,
            "scope": scope,
            "reason": reason,
            "scheduled_start_at": scheduled_iso,
            "scheduled_start_at_ms": scheduled_ms,
        }),
    ));

    record_admin_audit_diff(
        &db,
        &auth.user,
        "SYSTEM_MAINTENANCE_WARNING",
        "system_config",
        Some("global".into()),
        &format!("Phát cảnh báo đếm ngược bảo trì {minutes} phút"),
        Some(current.to_public_json()),
        Some(json!({
            "minutes_remaining": minutes,
            "scope": scope,
            "reason": reason,
            "scheduled_start_at": scheduled_iso,
        })),
        json!({ "minutes": minutes, "scope": scope }),
    )
    .await;

    Ok(Json(json!({
        "ok": true,
        "minutes_remaining": minutes,
        "scope": scope,
        "reason": reason,
        "scheduled_start_at": scheduled_iso,
        "scheduled_start_at_ms": scheduled_ms,
    })))
}

// =========================================================================
// 5. LIVE RUST TELEMETRY, REALTIME ADMIN WS, FLUSH L1 CACHE & LIVE SHOP CRUD
// =========================================================================

/// Strict RBAC predicate for Admin Realtime Command Center & Telemetry WS:
/// ONLY `Admin` and `SuperAdmin` are permitted (rejects `Moderator`, `Teacher`, `Student`).
pub fn can_access_admin_telemetry(role: Role) -> bool {
    role.is_admin()
}

fn push_live_audit_to_telemetry(
    state: &AppState,
    actor: &User,
    action: &str,
    target_type: &str,
    target_id: Option<String>,
    reason: &str,
) {
    state.telemetry.push_audit_log(LiveAuditEntry {
        id: Uuid::new_v4().to_string(),
        actor_id: actor.id.clone(),
        actor_name: actor.full_name.clone(),
        action: action.to_string(),
        target_type: target_type.to_string(),
        target_id,
        reason: reason.trim().chars().take(300).collect(),
        created_at: now_iso(),
        created_at_ms: chrono::Utc::now().timestamp_millis(),
    });
}

static DB_ACTIVE_EXAMS_CACHED: std::sync::atomic::AtomicUsize =
    std::sync::atomic::AtomicUsize::new(0);
static DB_ACTIVE_EXAMS_LAST_MS: std::sync::atomic::AtomicI64 =
    std::sync::atomic::AtomicI64::new(0);

async fn count_active_exam_and_pomodoro(state: &AppState) -> (usize, usize) {
    let online_ids = state.realtime.online_user_ids();
    let mut ws_in_exam = 0usize;
    let mut ws_pomodoro = 0usize;
    for uid in &online_ids {
        match state.realtime.get_activity(uid).as_str() {
            "in_exam" => ws_in_exam += 1,
            "pomodoro" => ws_pomodoro += 1,
            _ => {}
        }
    }
    let live_proctor = state.proctor_hub.active_participant_count();

    // Refresh DB recent-attempt count at most once every 30s (NEVER every 2s per WS viewer!)
    let now_ms = chrono::Utc::now().timestamp_millis();
    let prev_ms = DB_ACTIVE_EXAMS_LAST_MS.load(std::sync::atomic::Ordering::Relaxed);
    let db_recent_attempts = if now_ms.saturating_sub(prev_ms) >= 30_000
        && DB_ACTIVE_EXAMS_LAST_MS
            .compare_exchange(
                prev_ms,
                now_ms,
                std::sync::atomic::Ordering::AcqRel,
                std::sync::atomic::Ordering::Relaxed,
            )
            .is_ok()
    {
        let cutoff_ms = now_ms - 30 * 60 * 1000;
        let fresh = match state.db.get().await {
            Ok(db) => crate::cpu_guard::measure_db(
                db.col::<Document>("exam_attempts").count_documents(doc! {
                    "submitted": { "$ne": true },
                    "$or": [
                        { "updated_at_ms": { "$gte": cutoff_ms } },
                        { "started_at_ms": { "$gte": cutoff_ms } },
                    ]
                }),
            )
            .await
            .unwrap_or(0) as usize,
            Err(_) => 0,
        };
        DB_ACTIVE_EXAMS_CACHED.store(fresh, std::sync::atomic::Ordering::Relaxed);
        fresh
    } else {
        DB_ACTIVE_EXAMS_CACHED.load(std::sync::atomic::Ordering::Relaxed)
    };

    (ws_in_exam.max(live_proctor).max(db_recent_attempts), ws_pomodoro)
}

async fn fetch_recent_audit_entries(
    state: &AppState,
    limit: i64,
    since_ms: Option<i64>,
) -> Vec<LiveAuditEntry> {
    let Ok(db) = state.db.get().await else {
        return state.telemetry.recent_audit_logs(limit.max(1) as usize);
    };
    let filter = match since_ms {
        Some(ts) => doc! { "created_at_ms": { "$gt": ts } },
        None => doc! {},
    };
    let docs = match crate::cpu_guard::measure_db(
        db.col::<AdminAuditLogDoc>("admin_audit_logs")
            .find(filter)
            .sort(doc! { "created_at_ms": -1 })
            .limit(limit.clamp(1, 50)),
    )
    .await
    {
        Ok(cur) => cur.try_collect::<Vec<_>>().await.unwrap_or_default(),
        Err(_) => Vec::new(),
    };
    docs.into_iter()
        .map(|d| LiveAuditEntry {
            id: d.id,
            actor_id: d.actor_id,
            actor_name: d.actor_name,
            action: d.action,
            target_type: d.target_type,
            target_id: d.target_id,
            reason: d.reason,
            created_at: d.created_at,
            created_at_ms: d.created_at_ms,
        })
        .collect()
}

async fn fetch_cached_infra_db_stats(state: &AppState) -> serde_json::Value {
    if let Some(cached) = state.cache.infra_db_stats.get("db_stats").await {
        return cached;
    }
    let fallback = json!({
        "mongodb_storage_mb": serde_json::Value::Null,
        "mongodb_data_mb": serde_json::Value::Null,
        "mongodb_index_mb": serde_json::Value::Null,
        "mongodb_limit_mb": 512,
    });
    let Ok(db) = state.db.get().await else {
        return fallback;
    };
    let val = match tokio::time::timeout(
        Duration::from_secs(3),
        db.run_command(doc! { "dbStats": 1, "scale": 1 }),
    )
    .await
    {
        Ok(Ok(d)) => {
            let read_f64 = |k: &str| -> f64 {
                match d.get(k) {
                    Some(mongodb::bson::Bson::Double(v)) if v.is_finite() => *v,
                    Some(mongodb::bson::Bson::Int64(v)) => *v as f64,
                    Some(mongodb::bson::Bson::Int32(v)) => *v as f64,
                    _ => 0.0,
                }
            };
            let data_bytes = read_f64("dataSize");
            let storage_bytes = read_f64("storageSize");
            let index_bytes = read_f64("indexSize");
            let total_bytes = (storage_bytes + index_bytes).max(data_bytes);
            let to_mb = |b: f64| ((b / (1024.0 * 1024.0)) * 100.0).round() / 100.0;
            json!({
                "mongodb_storage_mb": to_mb(total_bytes),
                "mongodb_data_mb": to_mb(data_bytes),
                "mongodb_index_mb": to_mb(index_bytes),
                "mongodb_limit_mb": 512,
            })
        }
        _ => fallback,
    };
    state
        .cache
        .infra_db_stats
        .insert("db_stats".to_string(), val.clone())
        .await;
    val
}

async fn fetch_cached_cloudinary_usage(state: &AppState) -> serde_json::Value {
    if let Some(cached) = state.cache.cloudinary_usage_cache.get("summary").await {
        return cached;
    }
    let configured = state.config.cloudinary_url.is_some();
    let fallback = json!({
        "configured": configured,
        "media_count": 0,
        "used_mb": 0.0,
        "limit_gb": 25,
        "base64_legacy_count": 0,
        "base64_legacy_mb": 0.0,
    });
    let Ok(db) = state.db.get().await else {
        return fallback;
    };
    let pipeline = vec![doc! {
        "$group": {
            "_id": null,
            "media_count": { "$sum": 1_i64 },
            "total_bytes": {
                "$sum": {
                    "$convert": { "input": { "$ifNull": ["$size_bytes", 0_i64] }, "to": "long", "onError": 0_i64, "onNull": 0_i64 }
                }
            },
            "base64_count": {
                "$sum": {
                    "$cond": [
                        { "$gt": [{ "$strLenCP": { "$ifNull": ["$data_base64", ""] } }, 0_i64] },
                        1_i64,
                        0_i64
                    ]
                }
            },
            "base64_bytes": {
                "$sum": {
                    "$strLenCP": { "$ifNull": ["$data_base64", ""] }
                }
            }
        }
    }];
    let val = match tokio::time::timeout(
        Duration::from_secs(3),
        async {
            match db.col::<Document>("exam_media").aggregate(pipeline).await {
                Ok(cur) => cur.try_collect::<Vec<Document>>().await,
                Err(e) => Err(e),
            }
        },
    )
    .await
    {
        Ok(Ok(rows)) => {
            if let Some(row) = rows.first() {
                let media_count = read_bson_i64_safe(row, "media_count").max(0);
                let total_bytes = read_bson_i64_safe(row, "total_bytes").max(0);
                let base64_count = read_bson_i64_safe(row, "base64_count").max(0);
                let base64_bytes = read_bson_i64_safe(row, "base64_bytes").max(0);
                json!({
                    "configured": configured,
                    "media_count": media_count,
                    "used_mb": ((total_bytes as f64 / (1024.0 * 1024.0)) * 100.0).round() / 100.0,
                    "limit_gb": 25,
                    "base64_legacy_count": base64_count,
                    "base64_legacy_mb": ((base64_bytes as f64 / (1024.0 * 1024.0)) * 100.0).round() / 100.0,
                })
            } else {
                fallback
            }
        }
        _ => fallback,
    };
    state
        .cache
        .cloudinary_usage_cache
        .insert("summary".to_string(), val.clone())
        .await;
    val
}

async fn build_admin_telemetry_snapshot(state: &AppState) -> serde_json::Value {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let rss_mb = read_process_rss_mb();
    let cpu_percent = state.telemetry.read_process_cpu_pct();
    let uptime_seconds = state.uptime_seconds();
    let cache_stats = state.cache.stats();
    let api_latency = state.telemetry.api_latency_snapshot();
    let exam_submit_latency = state.telemetry.exam_submit_latency_snapshot();
    let db_rtt = crate::telemetry::global_db_rtt_snapshot();
    let submit_queue = state.submit_pipeline.snapshot();
    let cheat_log_queue = state.cheat_log_batcher.snapshot();
    let counters = state.telemetry.counters();
    let error_rate_pct = state.telemetry.error_rate_pct();
    let (requests_last_60s, req_per_sec) = state.telemetry.request_rate_60s(uptime_seconds);
    let in_flight_requests = state.telemetry.in_flight_requests();
    let online_ws_users = state.realtime.online_user_ids().len();
    let online_sse_clients = state.maintenance.online_sse_clients();
    let (active_exam_takers, active_pomodoro_users) = count_active_exam_and_pomodoro(state).await;
    let (db_stats_hud, cloudinary_hud) = tokio::join!(
        fetch_cached_infra_db_stats(state),
        fetch_cached_cloudinary_usage(state),
    );
    let gemini_pool = state.gemini.status_snapshot();
    let maintenance = state.maintenance.snapshot().to_public_json();
    let cache_hit_rate_pct = ((cache_stats.hit_rate * 100.0) * 10.0).round() / 10.0;
    let cache_bytes_used_mb =
        ((cache_stats.bytes_used as f64 / (1024.0 * 1024.0)) * 100.0).round() / 100.0;
    let cache_bytes_cap_mb =
        ((cache_stats.bytes_cap as f64 / (1024.0 * 1024.0)) * 100.0).round() / 100.0;

    // Append real sample into bounded 60-point Sparkline Ring Buffer (throttled to >=1.8s)
    state
        .telemetry
        .record_history_point(crate::telemetry::TelemetryHistoryPoint {
            ts_ms: now_ms,
            rss_mb,
            api_p95_ms: api_latency.p95_ms,
            submit_p95_ms: exam_submit_latency.p95_ms,
            cache_hit_rate_pct,
        });
    let history_60 = state.telemetry.history_snapshot();
    let top_slow_endpoints = state.telemetry.top_slow_endpoints(5);

    json!({
        "rss_mb": rss_mb,
        "memory_limit_mb": 512,
        "mongodb_storage_mb": db_stats_hud["mongodb_storage_mb"],
        "mongodb_data_mb": db_stats_hud["mongodb_data_mb"],
        "mongodb_index_mb": db_stats_hud["mongodb_index_mb"],
        "mongodb_limit_mb": 512,
        "cloudinary": cloudinary_hud,
        "cpu_percent": cpu_percent,
        "uptime_seconds": uptime_seconds,
        "db_connected": state.db.is_connected_fast(),
        "req_per_sec": req_per_sec,
        "requests_last_60s": requests_last_60s,
        "in_flight_requests": in_flight_requests,
        "error_rate_pct": error_rate_pct,
        "api_avg_ms": api_latency.avg_ms,
        "api_p50_ms": api_latency.p50_ms,
        "api_p95_ms": api_latency.p95_ms,
        "exam_submit_p50_ms": exam_submit_latency.p50_ms,
        "exam_submit_p95_ms": exam_submit_latency.p95_ms,
        "l1_cache_hit_rate_pct": cache_hit_rate_pct,
        "l1_cache_entries": cache_stats.entries,
        "l1_cache_hits": cache_stats.hits,
        "l1_cache_misses": cache_stats.misses,
        "l1_cache_swr_hits": cache_stats.swr_hits,
        "l1_cache_coalesced_hits": cache_stats.coalesced_hits,
        "l1_cache_evictions": cache_stats.evictions,
        "l1_cache_in_flight": cache_stats.in_flight,
        "l1_cache_bytes_used": cache_stats.bytes_used,
        "l1_cache_bytes_cap": cache_stats.bytes_cap,
        "l1_cache_bytes_used_mb": cache_bytes_used_mb,
        "l1_cache_bytes_cap_mb": cache_bytes_cap_mb,
        "ws_connections": online_ws_users,
        "sse_connections": online_sse_clients,
        "online_users": online_ws_users.max(online_sse_clients),
        "active_exam_takers": active_exam_takers,
        "active_pomodoro_users": active_pomodoro_users,
        "admin_ws_viewers": state.telemetry.active_admin_ws_count(),
        "api_latency": api_latency,
        "exam_submit_latency": exam_submit_latency,
        "db_rtt": db_rtt,
        "submit_queue": submit_queue,
        "cheat_log_queue": cheat_log_queue,
        "history_60": history_60,
        "top_slow_endpoints": top_slow_endpoints,
        "cache": cache_stats,
        "online_ws_users": online_ws_users,
        "online_sse_clients": online_sse_clients,
        "counters": counters,
        "gemini_pool": gemini_pool,
        "maintenance": maintenance,
        "timestamp_ms": now_ms,
    })
}

/// `GET /api/admin/telemetry` — Real OS RSS MB, CPU %, live REQ/s (60s sliding window), error rate,
/// active exam takers, P50/P95/Avg latencies, AppCache hit-rate, online WS/SSE, Gemini pool, and recent audits.
pub async fn get_admin_telemetry(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    if !can_access_admin_telemetry(auth.user.role) {
        return Err(AppError::forbidden(
            "ADMIN_REQUIRED",
            "Chỉ Quản trị viên mới có quyền xem giám sát hệ thống.",
        ));
    }
    let mut snapshot = build_admin_telemetry_snapshot(&state).await;
    let audits = fetch_recent_audit_entries(&state, 20, None).await;
    if let Some(obj) = snapshot.as_object_mut() {
        obj.insert("recent_audit_logs".to_string(), json!(audits));
    }
    Ok(Json(snapshot))
}

#[derive(Deserialize, Default)]
pub struct AdminTelemetryWsQuery {
    pub token: Option<String>,
}

/// `GET /api/ws/admin/telemetry?token=<jwt>` — Strictly RBAC-enforced (`Admin` / `SuperAdmin` ONLY)
/// real-time Admin Command Center WebSocket streaming telemetry every 2s + live audit logs.
pub async fn admin_telemetry_ws(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<AdminTelemetryWsQuery>,
) -> AppResult<Response> {
    let token = q
        .token
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| extract_bearer_from_headers(&headers))
        .ok_or_else(|| {
            AppError::unauthorized("Vui lòng đăng nhập Quản trị viên để kết nối kênh giám sát.")
        })?;

    let claims = verify_jwt(&token, &state.config.jwt_secret)?;
    let user = load_user_cached(&state, &claims.sub)
        .await?
        .ok_or_else(|| AppError::unauthorized("Tài khoản không tồn tại."))?;

    if !user.is_active || user.token_version != claims.tv {
        return Err(AppError::unauthorized(
            "Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.",
        ));
    }

    if !can_access_admin_telemetry(user.role) {
        if let Ok(db) = state.db.get().await {
            record_admin_audit(
                &db,
                &user,
                "ADMIN_TELEMETRY_WS_DENIED",
                "admin_telemetry_ws",
                Some(user.id.clone()),
                "Từ chối kết nối kênh giám sát Admin do không đủ quyền hạn",
                json!({ "role": user.role.as_str(), "username": user.username }),
            )
            .await;
        }
        push_live_audit_to_telemetry(
            &state,
            &user,
            "ADMIN_TELEMETRY_WS_DENIED",
            "admin_telemetry_ws",
            Some(user.id.clone()),
            "Từ chối kết nối kênh giám sát Admin do không đủ quyền hạn",
        );
        return Err(AppError::forbidden(
            "ADMIN_REQUIRED",
            "Truy cập bị từ chối: chỉ Quản trị viên mới được phép kết nối kênh giám sát trực tiếp.",
        ));
    }

    let state_ws = state.clone();
    Ok(ws.on_upgrade(move |socket| handle_admin_telemetry_socket(socket, state_ws)))
}

struct AdminWsViewerGuard {
    state: AppState,
}

impl Drop for AdminWsViewerGuard {
    fn drop(&mut self) {
        self.state.telemetry.dec_admin_ws();
    }
}

async fn handle_admin_telemetry_socket(socket: WebSocket, state: AppState) {
    state.telemetry.inc_admin_ws();
    let _viewer_guard = AdminWsViewerGuard {
        state: state.clone(),
    };

    let (mut ws_tx, mut ws_rx) = socket.split();
    let mut audit_rx = state.telemetry.subscribe_audit_logs();

    // Immediate initial snapshot + recent audit history
    let initial_snap = build_admin_telemetry_snapshot(&state).await;
    let initial_audits = fetch_recent_audit_entries(&state, 25, None).await;
    let mut seen_audit_ids: HashSet<String> =
        initial_audits.iter().map(|a| a.id.clone()).collect();
    let mut last_audit_ts_ms: i64 = initial_audits
        .iter()
        .map(|a| a.created_at_ms)
        .max()
        .unwrap_or_else(|| chrono::Utc::now().timestamp_millis());

    let init_frame = json!({
        "type": "telemetry:snapshot",
        "payload": initial_snap,
        "audit_logs": initial_audits,
        "ts_ms": chrono::Utc::now().timestamp_millis(),
    });
    if ws_tx
        .send(Message::Text(init_frame.to_string().into()))
        .await
        .is_err()
    {
        return;
    }

    // Telemetry emits 2s/tick ONLY while this Admin WS is connected — ZERO MongoDB queries per 2s tick!
    let mut tick = tokio::time::interval(Duration::from_secs(2));
    tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut db_audit_sync_tick = tokio::time::interval(Duration::from_secs(20));
    db_audit_sync_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    db_audit_sync_tick.tick().await; // consume immediate first tick

    loop {
        tokio::select! {
            _ = tick.tick() => {
                let snap = build_admin_telemetry_snapshot(&state).await;
                let frame = json!({
                    "type": "telemetry:update",
                    "payload": snap,
                    "ts_ms": chrono::Utc::now().timestamp_millis(),
                });
                if ws_tx.send(Message::Text(frame.to_string().into())).await.is_err() {
                    break;
                }
            }
            _ = db_audit_sync_tick.tick() => {
                // Lightweight 20s out-of-band audit catch-up for audit entries written by other modules
                let newer = fetch_recent_audit_entries(&state, 12, Some(last_audit_ts_ms)).await;
                for entry in newer.into_iter().rev() {
                    if entry.created_at_ms > last_audit_ts_ms {
                        last_audit_ts_ms = entry.created_at_ms;
                    }
                    if seen_audit_ids.insert(entry.id.clone()) {
                        if seen_audit_ids.len() > 256 {
                            seen_audit_ids.clear();
                            seen_audit_ids.insert(entry.id.clone());
                        }
                        let audit_frame = json!({
                            "type": "audit:new",
                            "payload": entry,
                            "ts_ms": chrono::Utc::now().timestamp_millis(),
                        });
                        if ws_tx.send(Message::Text(audit_frame.to_string().into())).await.is_err() {
                            return;
                        }
                    }
                }
            }
            live_audit = audit_rx.recv() => {
                if let Ok(entry) = live_audit {
                    if entry.created_at_ms > last_audit_ts_ms {
                        last_audit_ts_ms = entry.created_at_ms;
                    }
                    if seen_audit_ids.insert(entry.id.clone()) {
                        let audit_frame = json!({
                            "type": "audit:new",
                            "payload": entry,
                            "ts_ms": chrono::Utc::now().timestamp_millis(),
                        });
                        if ws_tx.send(Message::Text(audit_frame.to_string().into())).await.is_err() {
                            break;
                        }
                    }
                }
            }
            incoming = ws_rx.next() => {
                match incoming {
                    Some(Ok(Message::Text(txt))) => {
                        if txt.trim() == "ping" || txt.contains("\"ping\"") {
                            let pong = json!({ "type": "pong", "ts_ms": chrono::Utc::now().timestamp_millis() });
                            if ws_tx.send(Message::Text(pong.to_string().into())).await.is_err() {
                                break;
                            }
                        }
                    }
                    Some(Ok(Message::Ping(p))) => {
                        if ws_tx.send(Message::Pong(p)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Err(_)) => break,
                    _ => {}
                }
            }
        }
    }
}

#[derive(Deserialize, Default)]
pub struct FlushCacheRequest {
    #[serde(default)]
    pub namespace: Option<String>,
}

/// Normalizes admin cache flush namespace strings, supporting both `"learning"` and `"lessons"`.
pub fn normalize_cache_namespace(raw: Option<&str>) -> crate::cache::CacheNamespace {
    let cleaned = raw.unwrap_or("").trim().to_ascii_lowercase();
    match cleaned.as_str() {
        "learning" | "curriculum" => crate::cache::CacheNamespace::Lessons,
        other => crate::cache::CacheNamespace::from_str_flex(other)
            .unwrap_or(crate::cache::CacheNamespace::All),
    }
}

/// `POST /api/admin/cache/flush` — Flushes either a specific L1 Cache namespace
/// (`auth`, `exams`, `shop`, `leaderboard`, `learning`/`lessons`, `system`) or `all` (default, 100% backward compatible).
pub async fn flush_l1_cache(
    State(state): State<AppState>,
    auth: AuthUser,
    body: axum::body::Bytes,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let req: FlushCacheRequest = if body.is_empty() {
        FlushCacheRequest::default()
    } else {
        serde_json::from_slice(&body).unwrap_or_default()
    };
    let ns = normalize_cache_namespace(req.namespace.as_deref());

    let before_stats = state.cache.stats();
    state.cache.invalidate_namespace(ns).await;
    let after_stats = state.cache.stats();
    let flushed_at = now_iso();

    let ns_label = match ns {
        crate::cache::CacheNamespace::All => "toàn bộ L1 Cache",
        crate::cache::CacheNamespace::Auth => "nhóm Auth / Phiên người dùng",
        crate::cache::CacheNamespace::Exams => "nhóm Đề thi & Đáp án",
        crate::cache::CacheNamespace::Shop => "nhóm Cửa hàng & Kinh tế",
        crate::cache::CacheNamespace::Leaderboard => "nhóm Bảng xếp hạng",
        crate::cache::CacheNamespace::Lessons => "nhóm Bài học & Thư viện",
        crate::cache::CacheNamespace::System => "nhóm Cấu hình & Sự kiện hệ thống",
    };

    push_live_audit_to_telemetry(
        &state,
        &auth.user,
        "CACHE_FLUSH_L1",
        "system_cache",
        Some(ns.as_str().to_string()),
        &format!("Làm mới L1 Cache ({ns_label})"),
    );
    if let Ok(db) = state.db.get().await {
        record_admin_audit_diff(
            &db,
            &auth.user,
            "CACHE_FLUSH_L1",
            "system_cache",
            Some(ns.as_str().to_string()),
            &format!("Làm mới bộ nhớ đệm L1 RAM ({ns_label})"),
            Some(json!(before_stats)),
            Some(json!({ "namespace": ns.as_str(), "flushed_at": flushed_at })),
            json!({ "namespace": ns.as_str(), "flushed_at": flushed_at }),
        )
        .await;
    }

    Ok(Json(json!({
        "ok": true,
        "namespace": ns.as_str(),
        "flushed_at": flushed_at,
        "cache": after_stats,
        "message": format!("Đã làm mới {ns_label} thành công."),
    })))
}

/// Loads live Admin `ShopItemOverrideDoc` records through L1 RAM `AppCache::shop_overrides`
/// with Singleflight coalescing (0ms DB when warm).
pub async fn load_shop_overrides_cached(
    state: &AppState,
    db: &mongodb::Database,
) -> Arc<Vec<ShopItemOverrideDoc>> {
    let db_c = db.clone();
    state
        .cache
        .get_or_load_coalesced(
            &state.cache.shop_overrides,
            "all".to_string(),
            move || async move {
                let resolved = match crate::cpu_guard::measure_db(
                    db_c.col::<ShopItemOverrideDoc>("shop_item_overrides")
                        .find(doc! {}),
                )
                .await
                {
                    Ok(cur) => cur.try_collect::<Vec<_>>().await.unwrap_or_default(),
                    Err(_) => Vec::new(),
                };
                Ok::<Arc<Vec<ShopItemOverrideDoc>>, String>(Arc::new(resolved))
            },
        )
        .await
        .map(|(v, _)| v)
        .unwrap_or_else(|_| Arc::new(Vec::new()))
}

#[derive(Deserialize, Default)]
pub struct AdminShopItemsQuery {
    pub shop_section: Option<String>,
    pub category: Option<String>,
    pub q: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

/// `GET /api/admin/shop/items` — Lists merged live shop items + raw Admin overrides.
pub async fn list_admin_shop_items(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<AdminShopItemsQuery>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let overrides = load_shop_overrides_cached(&state, &db).await;
    let payload = catalog_registry::build_catalog_payload_with_overrides(
        &catalog_registry::CatalogFilterOptions {
            shop_section: q.shop_section.as_deref(),
            category: q.category.as_deref(),
            query: q.q.as_deref(),
            page: Some(q.page.unwrap_or(1).max(1)),
            limit: Some(q.limit.unwrap_or(50).clamp(1, 200)),
            ..Default::default()
        },
        &overrides,
    );
    Ok(Json(json!({
        "catalog": payload,
        "overrides": overrides.as_ref(),
        "override_count": overrides.len(),
    })))
}

#[derive(Deserialize)]
pub struct AdminCreateShopItemRequest {
    pub id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_custom_shop_category")]
    pub category: String,
    #[serde(default = "default_custom_shop_section")]
    pub shop_section: String,
    #[serde(default = "default_custom_shop_rarity")]
    pub rarity: String,
    #[serde(default)]
    pub price_mlc: i64,
    #[serde(default)]
    pub price_mld: i64,
    #[serde(default)]
    pub preview_colors: Vec<String>,
}

fn default_custom_shop_category() -> String {
    "titles".to_string()
}
fn default_custom_shop_section() -> String {
    "mld_vault".to_string()
}
fn default_custom_shop_rarity() -> String {
    "epic".to_string()
}

/// `POST /api/admin/shop/items` — Creates a new live Shop item in `economy_ledger` (`doc_kind: "shop_item_override"`).
pub async fn create_admin_shop_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<AdminCreateShopItemRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let name = req.name.trim();
    if name.is_empty() || name.chars().count() > 120 {
        return Err(AppError::validation(
            "INVALID_ITEM_NAME",
            "Tên vật phẩm phải từ 1 đến 120 ký tự.",
        ));
    }
    if req.price_mlc < 0 || req.price_mlc > 1_000_000 || req.price_mld < 0 || req.price_mld > 10_000 {
        return Err(AppError::validation(
            "INVALID_PRICE",
            "Giá MLC (0..1.000.000) hoặc MLD (0..10.000) không hợp lệ.",
        ));
    }

    let raw_id = req
        .id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| {
            format!(
                "custom_{}",
                Uuid::new_v4().simple().to_string().chars().take(10).collect::<String>()
            )
        });
    let item_id: String = raw_id
        .to_ascii_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | ':'))
        .take(64)
        .collect();
    if item_id.len() < 3 {
        return Err(AppError::validation(
            "INVALID_ITEM_ID",
            "Mã vật phẩm phải dài ít nhất 3 ký tự hợp lệ.",
        ));
    }

    let db = state.db.get().await?;
    let col = db.col::<ShopItemOverrideDoc>("shop_item_overrides");
    if col.find_one(doc! { "id": &item_id }).await?.is_some()
        || catalog_registry::lookup_item(&item_id).is_some()
    {
        return Err(AppError::conflict(format!(
            "Mã vật phẩm '{item_id}' đã tồn tại trong cửa hàng."
        )));
    }

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let item_doc = ShopItemOverrideDoc {
        id: item_id.clone(),
        name: name.to_string(),
        description: req.description.trim().chars().take(320).collect(),
        category: req.category.trim().to_ascii_lowercase(),
        shop_section: catalog_registry::normalize_shop_section(&req.shop_section).to_string(),
        rarity: req.rarity.trim().to_ascii_lowercase(),
        price_mlc: req.price_mlc,
        price_mld: req.price_mld,
        is_active: true,
        is_custom: true,
        is_deleted: false,
        preview_colors: req.preview_colors.into_iter().take(6).collect(),
        updated_by: auth.user.id.clone(),
        created_at: now.clone(),
        updated_at: now,
        updated_at_ms: now_ms,
    };

    col.insert_one(&item_doc).await?;
    state.cache.invalidate_shop_catalog().await;

    record_admin_audit_diff(
        &db,
        &auth.user,
        "SHOP_ITEM_CREATE",
        "shop_item",
        Some(item_doc.id.clone()),
        &format!("Tạo vật phẩm cửa hàng mới: {}", item_doc.name),
        None,
        Some(json!(item_doc)),
        json!({ "price_mlc": item_doc.price_mlc, "price_mld": item_doc.price_mld }),
    )
    .await;

    Ok(Json(json!({ "ok": true, "item": item_doc })))
}

#[derive(Deserialize)]
pub struct AdminPatchShopItemRequest {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub shop_section: Option<String>,
    #[serde(default)]
    pub rarity: Option<String>,
    #[serde(default)]
    pub price_mlc: Option<i64>,
    #[serde(default)]
    pub price_mld: Option<i64>,
    #[serde(default)]
    pub is_active: Option<bool>,
    #[serde(default)]
    pub preview_colors: Option<Vec<String>>,
}

/// `PATCH /api/admin/shop/items/{id}` — Live-updates pricing/metadata/section for any built-in or custom item.
pub async fn patch_admin_shop_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(item_id): Path<String>,
    Json(req): Json<AdminPatchShopItemRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let id = item_id.trim();
    if id.is_empty() || id.len() > 128 {
        return Err(AppError::validation("INVALID_ITEM_ID", "Mã vật phẩm không hợp lệ."));
    }
    if let Some(p) = req.price_mlc {
        if !(0..=1_000_000).contains(&p) {
            return Err(AppError::validation("INVALID_PRICE", "Giá MLC phải từ 0 đến 1.000.000."));
        }
    }
    if let Some(p) = req.price_mld {
        if !(0..=10_000).contains(&p) {
            return Err(AppError::validation("INVALID_PRICE", "Giá MLD phải từ 0 đến 10.000."));
        }
    }

    let db = state.db.get().await?;
    let col = db.col::<ShopItemOverrideDoc>("shop_item_overrides");
    let existing_ov = col.find_one(doc! { "id": id }).await?;
    let static_item = catalog_registry::lookup_item(id);

    if existing_ov.is_none() && static_item.is_none() {
        return Err(AppError::not_found("Không tìm thấy vật phẩm trong cửa hàng."));
    }

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let before_snapshot = existing_ov
        .as_ref()
        .map(|ov| json!(ov))
        .or_else(|| static_item.map(|it| json!({
            "id": it.id,
            "name": it.name,
            "price_mlc": it.price,
            "price_mld": catalog_registry::price_mld_for_item(it.id),
            "shop_section": catalog_registry::shop_section_for_item(it),
            "rarity": it.rarity,
            "is_active": true,
        })));

    let mut next_doc = match existing_ov {
        Some(ov) => ov,
        None => {
            let st = static_item.expect("checked above");
            ShopItemOverrideDoc {
                id: st.id.to_string(),
                name: st.name.to_string(),
                description: st.description.to_string(),
                category: st.category.to_string(),
                shop_section: catalog_registry::shop_section_for_item(st).to_string(),
                rarity: st.rarity.to_string(),
                price_mlc: st.price,
                price_mld: catalog_registry::price_mld_for_item(st.id),
                is_active: true,
                is_custom: false,
                is_deleted: false,
                preview_colors: Vec::new(),
                updated_by: auth.user.id.clone(),
                created_at: now.clone(),
                updated_at: now.clone(),
                updated_at_ms: now_ms,
            }
        }
    };

    if let Some(n) = req.name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        next_doc.name = n.chars().take(120).collect();
    }
    if let Some(d) = req.description {
        next_doc.description = d.trim().chars().take(320).collect();
    }
    if let Some(c) = req.category.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        next_doc.category = c.to_ascii_lowercase();
    }
    if let Some(sec) = req.shop_section.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        next_doc.shop_section = catalog_registry::normalize_shop_section(sec).to_string();
    }
    if let Some(r) = req.rarity.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        next_doc.rarity = r.to_ascii_lowercase();
    }
    if let Some(p) = req.price_mlc {
        next_doc.price_mlc = p;
    }
    if let Some(p) = req.price_mld {
        next_doc.price_mld = p;
    }
    if let Some(active) = req.is_active {
        next_doc.is_active = active;
        if active {
            next_doc.is_deleted = false;
        }
    }
    if let Some(colors) = req.preview_colors {
        next_doc.preview_colors = colors.into_iter().take(6).collect();
    }
    next_doc.updated_by = auth.user.id.clone();
    next_doc.updated_at = now;
    next_doc.updated_at_ms = now_ms;

    col.replace_one(doc! { "id": &next_doc.id }, &next_doc)
        .upsert(true)
        .await?;
    state.cache.invalidate_shop_catalog().await;

    push_live_audit_to_telemetry(
        &state,
        &auth.user,
        "SHOP_ITEM_UPDATE",
        "shop_item",
        Some(next_doc.id.clone()),
        &format!("Cập nhật vật phẩm cửa hàng: {}", next_doc.name),
    );
    record_admin_audit_diff(
        &db,
        &auth.user,
        "SHOP_ITEM_UPDATE",
        "shop_item",
        Some(next_doc.id.clone()),
        &format!("Cập nhật vật phẩm cửa hàng: {}", next_doc.name),
        before_snapshot,
        Some(json!(next_doc)),
        json!({ "price_mlc": next_doc.price_mlc, "price_mld": next_doc.price_mld }),
    )
    .await;

    Ok(Json(json!({ "ok": true, "item": next_doc })))
}

/// `DELETE /api/admin/shop/items/{id}` — Hides/soft-deletes a built-in item override or removes a custom shop item.
pub async fn delete_admin_shop_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(item_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let id = item_id.trim();
    let db = state.db.get().await?;
    let col = db.col::<ShopItemOverrideDoc>("shop_item_overrides");
    let existing_ov = col.find_one(doc! { "id": id }).await?;
    let static_item = catalog_registry::lookup_item(id);

    if existing_ov.is_none() && static_item.is_none() {
        return Err(AppError::not_found("Không tìm thấy vật phẩm trong cửa hàng."));
    }

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    if let Some(ov) = existing_ov {
        if ov.is_custom && static_item.is_none() {
            col.delete_one(doc! { "id": &ov.id }).await?;
        } else {
            col.update_one(
                doc! { "id": &ov.id },
                doc! {
                    "$set": {
                        "is_active": false,
                        "is_deleted": true,
                        "updated_by": &auth.user.id,
                        "updated_at": &now,
                        "updated_at_ms": now_ms,
                    }
                },
            )
            .await?;
        }
        state.cache.invalidate_shop_catalog().await;
        record_admin_audit_diff(
            &db,
            &auth.user,
            "SHOP_ITEM_DELETE",
            "shop_item",
            Some(ov.id.clone()),
            &format!("Ẩn/xóa vật phẩm cửa hàng: {}", ov.name),
            Some(json!(ov)),
            Some(json!({ "is_active": false, "is_deleted": true })),
            json!({ "is_custom": ov.is_custom }),
        )
        .await;
    } else if let Some(st) = static_item {
        let tombstone = ShopItemOverrideDoc {
            id: st.id.to_string(),
            name: st.name.to_string(),
            description: st.description.to_string(),
            category: st.category.to_string(),
            shop_section: catalog_registry::shop_section_for_item(st).to_string(),
            rarity: st.rarity.to_string(),
            price_mlc: st.price,
            price_mld: catalog_registry::price_mld_for_item(st.id),
            is_active: false,
            is_custom: false,
            is_deleted: true,
            preview_colors: Vec::new(),
            updated_by: auth.user.id.clone(),
            created_at: now.clone(),
            updated_at: now,
            updated_at_ms: now_ms,
        };
        col.replace_one(doc! { "id": &tombstone.id }, &tombstone)
            .upsert(true)
            .await?;
        state.cache.invalidate_shop_catalog().await;
        record_admin_audit_diff(
            &db,
            &auth.user,
            "SHOP_ITEM_DELETE",
            "shop_item",
            Some(tombstone.id.clone()),
            &format!("Ẩn vật phẩm cửa hàng: {}", tombstone.name),
            Some(json!({ "id": st.id, "is_active": true })),
            Some(json!({ "id": st.id, "is_active": false, "is_deleted": true })),
            json!({ "is_custom": false }),
        )
        .await;
    }

    Ok(Json(json!({ "ok": true, "id": id })))
}

/// Normalizes `GET /api/admin/content?kind=...` and `PATCH /api/admin/content/{kind}/{id}`.
pub fn normalize_admin_content_kind(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("exams").trim().to_ascii_lowercase().as_str() {
        "library" | "shared_library" | "labs" => "library",
        "lesson" | "lessons" | "interactive_lesson" | "interactive_lessons" => "lesson",
        "curriculum" | "curriculum_override" | "curriculum_overrides" => "curriculum",
        "cheat_logs" | "cheat_log" | "proctor_logs" | "proctor" | "violations" => "cheat_logs",
        _ => "exams",
    }
}

/// Maps an anti-cheat / proctor violation event type to a 3-tier severity (`high`, `medium`, `low`).
pub fn classify_cheat_event_severity(event_type: &str) -> &'static str {
    match event_type.trim().to_ascii_lowercase().as_str() {
        "devtools"
        | "devtools_shortcut"
        | "session_conflict"
        | "multi_session"
        | "screenshot_attempt" => "high",
        "fullscreen_exit"
        | "exit_fullscreen"
        | "tab_switch"
        | "visibility_hidden"
        | "tab_hidden"
        | "paste_attempt"
        | "paste" => "medium",
        _ => "low",
    }
}

/// Human-friendly Vietnamese label for anti-cheat / proctor events.
pub fn cheat_event_label_vi(event_type: &str) -> &'static str {
    match event_type.trim().to_ascii_lowercase().as_str() {
        "tab_switch" | "visibility_hidden" | "tab_hidden" => "Chuyển tab / rời màn hình",
        "window_blur" | "blur" => "Mất tiêu điểm cửa sổ",
        "fullscreen_exit" | "exit_fullscreen" => "Thoát chế độ toàn màn hình",
        "devtools" | "devtools_shortcut" => "Mở DevTools / phím tắt kiểm tra",
        "screenshot_attempt" => "Thao tác chụp ảnh màn hình",
        "session_conflict" | "multi_session" => "Xung đột phiên làm bài (2 thiết bị/tab)",
        "copy_attempt" | "copy" | "context_menu" | "right_click" => {
            "Sao chép / mở menu chuột phải"
        }
        "paste_attempt" | "paste" => "Dán nội dung vào bài thi",
        "drag_attempt" => "Kéo thả nội dung đề thi",
        _ => "Cảnh báo giám sát khác",
    }
}

/// Checks whether a violation severity satisfies an optional admin severity filter.
pub fn filter_cheat_log_severity(event_severity: &str, filter_severity: Option<&str>) -> bool {
    let Some(raw) = filter_severity.map(str::trim).filter(|s| !s.is_empty()) else {
        return true;
    };
    let lower = raw.to_ascii_lowercase();
    if matches!(lower.as_str(), "all" | "*") {
        return true;
    }
    event_severity.eq_ignore_ascii_case(&lower)
}

/// Normalizes CMS review status values for built-in curriculum & custom lessons.
pub fn normalize_curriculum_review_status(raw: Option<&str>) -> Option<&'static str> {
    match raw?.trim().to_ascii_lowercase().as_str() {
        "draft" => Some("draft"),
        "pending" => Some("pending"),
        "reviewed" => Some("reviewed"),
        "approved" => Some("approved"),
        "flagged" => Some("flagged"),
        _ => None,
    }
}

/// Normalizes exam visibility values accepted by Admin content governance.
pub fn normalize_exam_visibility(raw: Option<&str>) -> Option<&'static str> {
    match raw?.trim().to_ascii_uppercase().as_str() {
        "PUBLIC" => Some("PUBLIC"),
        "LINK_ONLY" => Some("LINK_ONLY"),
        "CLASS_ONLY" => Some("CLASS_ONLY"),
        "PRIVATE" => Some("PRIVATE"),
        _ => None,
    }
}

#[derive(Deserialize, Default)]
pub struct AdminContentQuery {
    pub kind: Option<String>, // "exams" | "library" | "lesson" | "curriculum" | "cheat_logs"
    pub q: Option<String>,
    pub limit: Option<u64>,
    #[serde(default)]
    pub severity: Option<String>,
    #[serde(default)]
    pub exam_id: Option<String>,
    #[serde(default)]
    pub subject: Option<String>,
    #[serde(default)]
    pub grade: Option<String>,
}

/// `GET /api/admin/content` — Unified Admin CMS, Exams Governance, Shared Library & Anti-Cheat Monitor feed.
pub async fn list_admin_content(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<AdminContentQuery>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let db = state.db.get().await?;
    let limit = q.limit.unwrap_or(50).clamp(1, 150) as i64;
    let kind = normalize_admin_content_kind(q.kind.as_deref());

    if kind == "library" {
        let mut filter = doc! {};
        if let Some(search) = q.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            filter.insert(
                "title",
                doc! { "$regex": regex::escape(search), "$options": "i" },
            );
        }
        let items = db
            .col::<SharedLabItem>("shared_library")
            .find(filter)
            .sort(doc! { "created_at": -1 })
            .limit(limit)
            .await?
            .try_collect::<Vec<_>>()
            .await?;
        let mapped: Vec<serde_json::Value> = items
            .into_iter()
            .map(|it| {
                json!({
                    "id": it.id,
                    "title": it.title,
                    "subject": it.subject,
                    "is_verified": it.is_verified,
                    "is_hidden": it.is_hidden,
                    "usage_count": it.usage_count,
                    "created_at": it.created_at,
                })
            })
            .collect();
        return Ok(Json(json!({ "kind": "library", "items": mapped })));
    }

    if kind == "curriculum" {
        let mut cur_filter = doc! { "doc_kind": "curriculum_override" };
        if let Some(search) = q.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let esc = regex::escape(search);
            cur_filter.insert(
                "$or",
                vec![
                    doc! { "id": { "$regex": &esc, "$options": "i" } },
                    doc! { "lesson_id": { "$regex": &esc, "$options": "i" } },
                    doc! { "title": { "$regex": &esc, "$options": "i" } },
                    doc! { "review_note": { "$regex": &esc, "$options": "i" } },
                ],
            );
        }
        let raw_overrides = db
            .collection::<Document>("shared_library")
            .find(cur_filter)
            .sort(doc! { "updated_at_ms": -1 })
            .limit(200)
            .await?
            .try_collect::<Vec<_>>()
            .await?;
        let mapped: Vec<serde_json::Value> = raw_overrides
            .into_iter()
            .map(|d| {
                let lid = d
                    .get_str("lesson_id")
                    .or_else(|_| d.get_str("id"))
                    .unwrap_or_default()
                    .to_string();
                let is_hidden = d.get_bool("is_hidden").unwrap_or(false);
                json!({
                    "id": lid,
                    "lesson_id": d.get_str("lesson_id").or_else(|_| d.get_str("id")).unwrap_or_default(),
                    "title": d.get_str("title").unwrap_or_default(),
                    "is_hidden": is_hidden,
                    "is_published": d.get_bool("is_published").unwrap_or(!is_hidden),
                    "is_verified": d.get_bool("is_verified").unwrap_or(false),
                    "review_status": d.get_str("review_status").unwrap_or("reviewed"),
                    "review_note": d.get_str("review_note").unwrap_or_default(),
                    "updated_by": d.get_str("updated_by").unwrap_or_default(),
                    "updated_by_name": d.get_str("updated_by_name").unwrap_or_default(),
                    "updated_at": d.get_str("updated_at").unwrap_or_default(),
                })
            })
            .collect();
        return Ok(Json(json!({ "kind": "curriculum", "items": mapped })));
    }

    if kind == "lesson" {
        let mut and_clauses: Vec<Document> = Vec::new();
        if let Some(search) = q.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let esc = regex::escape(search);
            and_clauses.push(doc! {
                "$or": [
                    { "title": { "$regex": &esc, "$options": "i" } },
                    { "chapter": { "$regex": &esc, "$options": "i" } },
                    { "subject": { "$regex": &esc, "$options": "i" } },
                    { "author_name": { "$regex": &esc, "$options": "i" } },
                ]
            });
        }
        if let Some(sub) = q.subject.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            and_clauses.push(doc! {
                "subject": { "$regex": regex::escape(sub), "$options": "i" }
            });
        }
        if let Some(gr) = q.grade.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            and_clauses.push(doc! {
                "grade_level": { "$regex": regex::escape(gr), "$options": "i" }
            });
        }
        let lesson_filter = if and_clauses.is_empty() {
            doc! {}
        } else {
            doc! { "$and": and_clauses }
        };
        let raw_lessons = db
            .col::<Document>("interactive_lessons")
            .find(lesson_filter)
            .sort(doc! { "updated_at": -1 })
            .limit(limit)
            .await?
            .try_collect::<Vec<_>>()
            .await?;
        let mapped: Vec<serde_json::Value> = raw_lessons
            .into_iter()
            .map(|d| {
                let blocks_val: Vec<serde_json::Value> = d
                    .get_array("blocks")
                    .ok()
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|b| serde_json::to_value(b).ok())
                            .collect()
                    })
                    .unwrap_or_default();
                let is_hidden = d.get_bool("is_hidden").unwrap_or(false);
                json!({
                    "id": d.get_str("id").unwrap_or_default(),
                    "title": d.get_str("title").unwrap_or_default(),
                    "description": d.get_str("description").unwrap_or_default(),
                    "subject": d.get_str("subject").unwrap_or_default(),
                    "grade_level": d.get_str("grade_level").unwrap_or_default(),
                    "education_level": d.get_str("education_level").unwrap_or_default(),
                    "chapter": d.get_str("chapter").unwrap_or_default(),
                    "author_id": d.get_str("author_id").unwrap_or_default(),
                    "author_name": d.get_str("author_name").unwrap_or_default(),
                    "blocks_count": blocks_val.len(),
                    "blocks": blocks_val,
                    "is_hidden": is_hidden,
                    "is_published": d.get_bool("is_published").unwrap_or(!is_hidden),
                    "is_verified": d.get_bool("is_verified").unwrap_or(false),
                    "review_status": d.get_str("review_status").unwrap_or("pending"),
                    "review_note": d.get_str("review_note").unwrap_or_default(),
                    "created_at": d.get_str("created_at").unwrap_or_default(),
                    "updated_at": d.get_str("updated_at").unwrap_or_default(),
                })
            })
            .collect();
        return Ok(Json(json!({ "kind": "lesson", "items": mapped })));
    }

    if kind == "cheat_logs" {
        let mut log_filter = doc! {};
        if let Some(eid) = q.exam_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            log_filter.insert("exam_id", eid);
        }
        let fetch_limit = (limit * 3).clamp(limit, 300);
        let raw_logs: Vec<crate::models::CheatLogEntry> = db
            .col::<crate::models::CheatLogEntry>("cheat_logs")
            .find(log_filter)
            .sort(doc! { "timestamp_ms": -1 })
            .limit(fetch_limit)
            .await?
            .try_collect()
            .await?;

        let mut unique_exam_ids: Vec<String> = raw_logs
            .iter()
            .map(|l| l.exam_id.clone())
            .filter(|id| !id.is_empty())
            .collect();
        unique_exam_ids.sort();
        unique_exam_ids.dedup();

        let mut exam_meta_map: HashMap<String, (String, String, String)> = HashMap::new();
        if !unique_exam_ids.is_empty() {
            if let Ok(cur) = db
                .col::<Document>("exams")
                .find(doc! { "id": { "$in": &unique_exam_ids } })
                .projection(doc! { "_id": 0, "id": 1, "title": 1, "share_code": 1, "subject": 1 })
                .await
            {
                if let Ok(docs) = cur.try_collect::<Vec<Document>>().await {
                    for ed in docs {
                        if let Ok(eid) = ed.get_str("id") {
                            exam_meta_map.insert(
                                eid.to_string(),
                                (
                                    ed.get_str("title").unwrap_or("Đề thi").to_string(),
                                    ed.get_str("share_code").unwrap_or_default().to_string(),
                                    ed.get_str("subject").unwrap_or_default().to_string(),
                                ),
                            );
                        }
                    }
                }
            }
        }

        let search_lower = q
            .q
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_lowercase);

        let mut high_count = 0usize;
        let mut medium_count = 0usize;
        let mut low_count = 0usize;
        let mut by_event_type: BTreeMap<String, usize> = BTreeMap::new();
        let mut mapped: Vec<serde_json::Value> = Vec::new();

        for entry in raw_logs {
            let severity = classify_cheat_event_severity(&entry.event_type);
            let event_label_vi = cheat_event_label_vi(&entry.event_type);
            let (exam_title, exam_share_code, exam_subject) = exam_meta_map
                .get(&entry.exam_id)
                .cloned()
                .unwrap_or_else(|| ("Đề thi không xác định".to_string(), String::new(), String::new()));

            if let Some(ref ql) = search_lower {
                let matches_q = entry.student_name.to_lowercase().contains(ql)
                    || entry.event_type.to_lowercase().contains(ql)
                    || event_label_vi.to_lowercase().contains(ql)
                    || entry.detail.to_lowercase().contains(ql)
                    || exam_title.to_lowercase().contains(ql)
                    || exam_share_code.to_lowercase().contains(ql)
                    || entry.attempt_id.to_lowercase().contains(ql);
                if !matches_q {
                    continue;
                }
            }

            if !filter_cheat_log_severity(severity, q.severity.as_deref()) {
                continue;
            }

            match severity {
                "high" => high_count += 1,
                "medium" => medium_count += 1,
                _ => low_count += 1,
            }
            *by_event_type
                .entry(entry.event_type.trim().to_ascii_lowercase())
                .or_insert(0) += 1;

            if mapped.len() < (limit as usize) {
                mapped.push(json!({
                    "id": entry.id,
                    "attempt_id": entry.attempt_id,
                    "exam_id": entry.exam_id,
                    "exam_title": exam_title,
                    "exam_share_code": exam_share_code,
                    "exam_subject": exam_subject,
                    "student_id": entry.student_id,
                    "student_name": if entry.student_name.trim().is_empty() {
                        "Thí sinh ẩn danh"
                    } else {
                        entry.student_name.as_str()
                    },
                    "event_type": entry.event_type,
                    "event_label_vi": event_label_vi,
                    "severity": severity,
                    "detail": entry.detail,
                    "timestamp_ms": entry.timestamp_ms,
                    "timestamp_iso": entry.timestamp_iso,
                }));
            }
        }

        let total_matched = high_count + medium_count + low_count;
        return Ok(Json(json!({
            "kind": "cheat_logs",
            "items": mapped,
            "summary": {
                "total": total_matched,
                "high_count": high_count,
                "medium_count": medium_count,
                "low_count": low_count,
                "by_event_type": by_event_type,
            }
        })));
    }

    // Default: kind == "exams" (with anti_cheat_config & real violation counts from cheat_logs)
    let mut and_clauses: Vec<Document> = vec![doc! { "deleted_at": null }];
    if let Some(search) = q.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let esc = regex::escape(search);
        and_clauses.push(doc! {
            "$or": [
                { "title": { "$regex": &esc, "$options": "i" } },
                { "share_code": { "$regex": &esc, "$options": "i" } },
                { "creator_name": { "$regex": &esc, "$options": "i" } },
            ]
        });
    }
    if let Some(sub) = q.subject.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        and_clauses.push(doc! {
            "subject": { "$regex": regex::escape(sub), "$options": "i" }
        });
    }
    if let Some(gr) = q.grade.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let esc = regex::escape(gr);
        and_clauses.push(doc! {
            "$or": [
                { "grade": { "$regex": &esc, "$options": "i" } },
                { "grade_level": { "$regex": &esc, "$options": "i" } },
            ]
        });
    }

    let raw_exams = db
        .col::<Document>("exams")
        .find(doc! { "$and": and_clauses })
        .projection(doc! { "questions": 0, "access_password_hash": 0 })
        .sort(doc! { "created_at": -1 })
        .limit(limit)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let exam_ids: Vec<String> = raw_exams
        .iter()
        .filter_map(|d| d.get_str("id").ok().map(str::to_string))
        .collect();

    let mut violation_map: HashMap<String, (i64, String)> = HashMap::new();
    if !exam_ids.is_empty() {
        let agg_pipeline = vec![
            doc! { "$match": { "exam_id": { "$in": &exam_ids } } },
            doc! {
                "$group": {
                    "_id": "$exam_id",
                    "violation_count": { "$sum": 1_i64 },
                    "last_violation_at": { "$max": "$timestamp_iso" },
                }
            },
        ];
        if let Ok(cur) = db.col::<Document>("cheat_logs").aggregate(agg_pipeline).await {
            if let Ok(rows) = cur.try_collect::<Vec<Document>>().await {
                for r in rows {
                    if let Ok(eid) = r.get_str("_id") {
                        let cnt = read_bson_i64_safe(&r, "violation_count").max(0);
                        let last_at = r.get_str("last_violation_at").unwrap_or("").to_string();
                        violation_map.insert(eid.to_string(), (cnt, last_at));
                    }
                }
            }
        }
    }

    let mapped: Vec<serde_json::Value> = raw_exams
        .into_iter()
        .map(|d| {
            let id = d.get_str("id").unwrap_or_default().to_string();
            let (violation_count, last_violation_at) = violation_map
                .get(&id)
                .cloned()
                .unwrap_or_else(|| (0, String::new()));
            let ac = d.get_document("anti_cheat_config").ok();
            let anti_cheat = json!({
                "enabled": ac.and_then(|c| c.get_bool("enabled").ok()).unwrap_or(true),
                "track_tab_switch": ac.and_then(|c| c.get_bool("track_tab_switch").ok()).unwrap_or(true),
                "track_blur": ac.and_then(|c| c.get_bool("track_blur").ok()).unwrap_or(true),
                "require_fullscreen": ac.and_then(|c| c.get_bool("require_fullscreen").ok()).unwrap_or(false),
                "block_copy_context": ac.and_then(|c| c.get_bool("block_copy_context").ok()).unwrap_or(false),
                "detect_devtools_shortcuts": ac.and_then(|c| c.get_bool("detect_devtools_shortcuts").ok()).unwrap_or(true),
                "show_watermark": ac.and_then(|c| c.get_bool("show_watermark").ok()).unwrap_or(true),
                "enforce_single_session": ac.and_then(|c| c.get_bool("enforce_single_session").ok()).unwrap_or(true),
                "strict_timer_reject_late": ac.and_then(|c| c.get_bool("strict_timer_reject_late").ok()).unwrap_or(false),
                "auto_submit_on_max": ac.and_then(|c| c.get_bool("auto_submit_on_max").ok()).unwrap_or(false),
                "max_violations": ac.and_then(|c| {
                    let v = read_bson_i64_safe(c, "max_violations");
                    if v > 0 { Some(v) } else { None }
                }),
                "grace_buffer_seconds": ac.map(|c| {
                    let v = read_bson_i64_safe(c, "grace_buffer_seconds");
                    if v > 0 { v } else { 15 }
                }).unwrap_or(15),
            });
            let grade = d
                .get_str("grade")
                .ok()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| d.get_str("grade_level").ok())
                .unwrap_or_default();
            json!({
                "id": id,
                "title": d.get_str("title").unwrap_or_default(),
                "subject": d.get_str("subject").unwrap_or_default(),
                "grade": grade,
                "share_code": d.get_str("share_code").unwrap_or_default(),
                "creator_name": d.get_str("creator_name").unwrap_or_default(),
                "visibility": d.get_str("visibility").unwrap_or("LINK_ONLY"),
                "is_published": d.get_bool("is_published").unwrap_or(true),
                "is_verified": d.get_bool("is_verified").unwrap_or(false),
                "is_hidden": d.get_bool("is_hidden").unwrap_or(false),
                "duration_minutes": read_bson_i64_safe(&d, "duration_minutes").max(0),
                "attempts_count": read_bson_i64_safe(&d, "attempts_count").max(0),
                "violation_count": violation_count,
                "last_violation_at": if last_violation_at.is_empty() { serde_json::Value::Null } else { json!(last_violation_at) },
                "anti_cheat": anti_cheat,
                "created_at": d.get_str("created_at").unwrap_or_default(),
            })
        })
        .collect();
    Ok(Json(json!({ "kind": "exams", "items": mapped })))
}

#[derive(Deserialize)]
pub struct AdminContentPatchRequest {
    #[serde(default)]
    pub is_published: Option<bool>,
    #[serde(default)]
    pub is_verified: Option<bool>,
    #[serde(default)]
    pub is_hidden: Option<bool>,
    #[serde(default)]
    pub visibility: Option<String>,
    #[serde(default)]
    pub review_status: Option<String>,
    #[serde(default)]
    pub review_note: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub reason: String,
}

/// `PATCH /api/admin/content/{kind}/{id}` — Approves, hides, unpublishes or records CMS review state with Audit Log.
pub async fn patch_admin_content(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((kind, id)): Path<(String, String)>,
    Json(req): Json<AdminContentPatchRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_moderator()?;
    let clean_id = id.trim().to_string();
    if clean_id.is_empty() || clean_id.len() > 160 {
        return Err(AppError::validation(
            "INVALID_CONTENT_ID",
            "Mã nội dung không hợp lệ.",
        ));
    }
    let norm_kind = normalize_admin_content_kind(Some(&kind));
    let db = state.db.get().await?;
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let mut set_doc = doc! { "updated_at": &now };
    if let Some(t) = req.title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        set_doc.insert("title", t.chars().take(180).collect::<String>());
    }

    match norm_kind {
        "library" => {
            if let Some(v) = req.is_verified {
                set_doc.insert("is_verified", v);
            }
            if let Some(h) = req.is_hidden {
                set_doc.insert("is_hidden", h);
            }
            db.col::<SharedLabItem>("shared_library")
                .update_one(doc! { "id": &clean_id }, doc! { "$set": set_doc })
                .await?;
            state.cache.invalidate_library().await;
        }
        "lesson" => {
            if let Some(v) = req.is_verified {
                set_doc.insert("is_verified", v);
            }
            if let Some(h) = req.is_hidden {
                set_doc.insert("is_hidden", h);
                if req.is_published.is_none() {
                    set_doc.insert("is_published", !h);
                }
            }
            if let Some(p) = req.is_published {
                set_doc.insert("is_published", p);
                if req.is_hidden.is_none() {
                    set_doc.insert("is_hidden", !p);
                }
            }
            if let Some(st) = normalize_curriculum_review_status(req.review_status.as_deref()) {
                set_doc.insert("review_status", st);
            }
            if let Some(ref note) = req.review_note {
                set_doc.insert("review_note", note.trim().chars().take(500).collect::<String>());
            }
            set_doc.insert("reviewed_by", &auth.user.id);
            set_doc.insert("reviewed_by_name", &auth.user.full_name);
            db.col::<Document>("interactive_lessons")
                .update_one(doc! { "id": &clean_id }, doc! { "$set": set_doc })
                .await?;
            state
                .cache
                .invalidate_namespace(crate::cache::CacheNamespace::Lessons)
                .await;
        }
        "curriculum" => {
            set_doc.insert("doc_kind", "curriculum_override");
            set_doc.insert("id", &clean_id);
            set_doc.insert("lesson_id", &clean_id);
            set_doc.insert("updated_by", &auth.user.id);
            set_doc.insert("updated_by_name", &auth.user.full_name);
            set_doc.insert("updated_at_ms", now_ms);
            if let Some(h) = req.is_hidden {
                set_doc.insert("is_hidden", h);
                if req.is_published.is_none() {
                    set_doc.insert("is_published", !h);
                }
            }
            if let Some(p) = req.is_published {
                set_doc.insert("is_published", p);
                if req.is_hidden.is_none() {
                    set_doc.insert("is_hidden", !p);
                }
            }
            if let Some(v) = req.is_verified {
                set_doc.insert("is_verified", v);
            }
            if let Some(st) = normalize_curriculum_review_status(req.review_status.as_deref()) {
                set_doc.insert("review_status", st);
            }
            if let Some(ref note) = req.review_note {
                set_doc.insert("review_note", note.trim().chars().take(500).collect::<String>());
            }
            let det_id = format!("curriculum_override:{clean_id}");
            db.collection::<Document>("shared_library")
                .update_one(
                    doc! { "_id": &det_id },
                    doc! {
                        "$set": set_doc,
                        "$setOnInsert": {
                            "created_at": &now,
                        }
                    },
                )
                .upsert(true)
                .await?;
            state
                .cache
                .invalidate_namespace(crate::cache::CacheNamespace::Lessons)
                .await;
        }
        _ => {
            if let Some(pub_flag) = req.is_published {
                set_doc.insert("is_published", pub_flag);
            }
            if let Some(v) = req.is_verified {
                set_doc.insert("is_verified", v);
            }
            if let Some(h) = req.is_hidden {
                set_doc.insert("is_hidden", h);
                if h && req.is_published.is_none() {
                    set_doc.insert("is_published", false);
                }
            }
            if let Some(vis) = normalize_exam_visibility(req.visibility.as_deref()) {
                set_doc.insert("visibility", vis);
            }
            db.col::<Exam>("exams")
                .update_one(doc! { "id": &clean_id }, doc! { "$set": set_doc })
                .await?;
            state.cache.invalidate_public_exams().await;
        }
    }

    let audit_reason = if req.reason.trim().is_empty() {
        format!("Cập nhật kiểm duyệt nội dung ({norm_kind})")
    } else {
        req.reason.trim().chars().take(300).collect()
    };

    push_live_audit_to_telemetry(
        &state,
        &auth.user,
        "ADMIN_CONTENT_UPDATE",
        norm_kind,
        Some(clean_id.clone()),
        &audit_reason,
    );
    record_admin_audit(
        &db,
        &auth.user,
        "ADMIN_CONTENT_UPDATE",
        norm_kind,
        Some(clean_id.clone()),
        &audit_reason,
        json!({
            "is_published": req.is_published,
            "is_verified": req.is_verified,
            "is_hidden": req.is_hidden,
            "visibility": req.visibility,
            "review_status": req.review_status,
        }),
    )
    .await;

    Ok(Json(json!({ "ok": true, "kind": norm_kind, "id": clean_id })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mute_duration_presets_and_rbac_hierarchy() {
        let now = 1_700_000_000_000_i64;
        let (u15, perm15) = resolve_mute_duration_ms("15m", now).unwrap();
        assert_eq!(u15, now + 15 * 60 * 1000);
        assert!(!perm15);

        let (u24, _) = resolve_mute_duration_ms("24h", now).unwrap();
        assert_eq!(u24, now + 24 * 3600 * 1000);

        let (up, is_perm) = resolve_mute_duration_ms("permanent", now).unwrap();
        assert!(up > now);
        assert!(is_perm);

        assert_eq!(resolve_mute_duration_ms("unmute", now).unwrap(), (0, false));
        assert!(resolve_mute_duration_ms("invalid_preset", now).is_err());

        // Strict 5-tier RBAC ordering
        assert!(Role::SuperAdmin.rank() > Role::Admin.rank());
        assert!(Role::Admin.rank() > Role::Moderator.rank());
        assert!(Role::Moderator.rank() > Role::Teacher.rank());
        assert!(Role::Teacher.rank() > Role::Student.rank());

        // Strict Admin Telemetry WS RBAC enforcement
        assert!(can_access_admin_telemetry(Role::SuperAdmin));
        assert!(can_access_admin_telemetry(Role::Admin));
        assert!(!can_access_admin_telemetry(Role::Moderator));
        assert!(!can_access_admin_telemetry(Role::Teacher));
        assert!(!can_access_admin_telemetry(Role::Student));
    }

    #[test]
    fn economy_rebase_scales_inflated_accounts_without_touching_normal_learners() {
        // Normal learner with 2,500 MLC -> untouched!
        assert_eq!(
            compute_rebased_balance(2_500, 50_000, 0.01, 50_000, Some(100_000)),
            2_500
        );
        // Inflated account with 9,918,109 MLC -> scaled transparently & capped cleanly
        let rebased = compute_rebased_balance(9_918_109, 50_000, 0.005, 50_000, Some(100_000));
        assert_eq!(rebased, 99_341);
        assert!((50_000..=100_000).contains(&rebased));
    }

    #[test]
    fn admin_content_kind_and_anti_cheat_helpers_normalize_cleanly() {
        // Content kinds including curriculum overrides, custom lessons & cheat logs
        assert_eq!(normalize_admin_content_kind(Some("curriculum")), "curriculum");
        assert_eq!(
            normalize_admin_content_kind(Some("CURRICULUM_OVERRIDES")),
            "curriculum"
        );
        assert_eq!(normalize_admin_content_kind(Some("lesson")), "lesson");
        assert_eq!(normalize_admin_content_kind(Some("lessons")), "lesson");
        assert_eq!(normalize_admin_content_kind(Some("cheat_logs")), "cheat_logs");
        assert_eq!(normalize_admin_content_kind(Some("proctor_logs")), "cheat_logs");
        assert_eq!(normalize_admin_content_kind(Some("library")), "library");
        assert_eq!(normalize_admin_content_kind(Some("exams")), "exams");
        assert_eq!(normalize_admin_content_kind(None), "exams");

        // Anti-cheat severity classification & filtering
        assert_eq!(classify_cheat_event_severity("devtools_shortcut"), "high");
        assert_eq!(classify_cheat_event_severity("session_conflict"), "high");
        assert_eq!(classify_cheat_event_severity("tab_switch"), "medium");
        assert_eq!(classify_cheat_event_severity("fullscreen_exit"), "medium");
        assert_eq!(classify_cheat_event_severity("window_blur"), "low");
        assert_eq!(classify_cheat_event_severity("copy_attempt"), "low");

        assert!(filter_cheat_log_severity("high", None));
        assert!(filter_cheat_log_severity("medium", Some("all")));
        assert!(filter_cheat_log_severity("high", Some("HIGH")));
        assert!(!filter_cheat_log_severity("low", Some("high")));

        // Review status, exam visibility & learning cache namespace alias
        assert_eq!(normalize_curriculum_review_status(Some("Approved")), Some("approved"));
        assert_eq!(normalize_curriculum_review_status(Some("flagged")), Some("flagged"));
        assert_eq!(normalize_curriculum_review_status(Some("unknown")), None);
        assert_eq!(normalize_exam_visibility(Some("public")), Some("PUBLIC"));
        assert_eq!(normalize_exam_visibility(Some("invalid")), None);
        assert_eq!(
            normalize_cache_namespace(Some("learning")),
            crate::cache::CacheNamespace::Lessons
        );
        assert_eq!(
            normalize_cache_namespace(Some("auth")),
            crate::cache::CacheNamespace::Auth
        );
        assert_eq!(
            normalize_cache_namespace(Some("all")),
            crate::cache::CacheNamespace::All
        );
    }
}
