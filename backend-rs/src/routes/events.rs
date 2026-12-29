//! MetaLearn AI v6.0 Ultra — Real MongoDB Server Events Hub (`server_events` + `event_claims`).
//! - `GET /api/events`: Live active & upcoming server events with multipliers and per-user claim status.
//! - `POST /api/events/{id}/claim`: Idempotent event reward claim (MLC + MLD + cosmetic items).
//! - Admin CRUD (`GET/POST /api/admin/events`, `PATCH/DELETE /api/admin/events/{id}`) with realtime broadcast!

use crate::auth::{normalize_custom_code, AuthUser, OptionalAuthUser};
use crate::catalog_registry;
use crate::economy_tx::{build_wallet_ws_patch, run_mlc_transaction, MlcTxSpec};
use crate::error::{AppError, AppResult};
use crate::models::now_iso;
use crate::models_v3::{EventClaimDoc, ServerEventDoc};
use crate::realtime::RealtimeEvent;
use crate::routes::admin_v2::record_admin_audit;
use crate::routes::economy::get_or_init_wallet;
use crate::state::AppState;
use axum::extract::{Path, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use mongodb::Database;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use uuid::Uuid;

const EVENTS_PUBLIC_CACHE_KEY: &str = "v6_server_events_public";

fn is_dup_key(err: &mongodb::error::Error) -> bool {
    let s = err.to_string();
    s.contains("E11000") || s.contains("duplicate key")
}

fn parse_iso_to_ms(raw: &str) -> Option<i64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    chrono::DateTime::parse_from_rfc3339(trimmed)
        .ok()
        .map(|dt| dt.timestamp_millis())
}

/// Computes canonical lifecycle status (`"active" | "upcoming" | "ended"`) for a server event.
pub fn compute_event_status(ev: &ServerEventDoc, now_ms: i64) -> &'static str {
    if !ev.is_active {
        return "ended";
    }
    if ev.starts_at_ms > 0 && now_ms < ev.starts_at_ms {
        return "upcoming";
    }
    if ev.ends_at_ms > 0 && now_ms > ev.ends_at_ms {
        return "ended";
    }
    "active"
}

pub fn event_has_claimable_reward(ev: &ServerEventDoc) -> bool {
    ev.reward_mlc > 0 || ev.reward_mld > 0 || !ev.reward_items.is_empty()
}

/// Computes peak active MLC & MLD multipliers across all currently active server events.
pub fn compute_active_multipliers(events: &[ServerEventDoc], now_ms: i64) -> (f64, f64) {
    let mut max_mlc = 1.0_f64;
    let mut max_mld = 1.0_f64;
    for ev in events {
        if compute_event_status(ev, now_ms) == "active" {
            if ev.mlc_multiplier.is_finite() && ev.mlc_multiplier > max_mlc {
                max_mlc = ev.mlc_multiplier.clamp(1.0, 5.0);
            }
            if ev.mld_multiplier.is_finite() && ev.mld_multiplier > max_mld {
                max_mld = ev.mld_multiplier.clamp(1.0, 5.0);
            }
        }
    }
    (max_mlc, max_mld)
}

async fn load_all_events_cached(state: &AppState, db: &Database) -> AppResult<Vec<ServerEventDoc>> {
    let db_c = db.clone();
    let (val, _) = state
        .cache
        .get_or_load_coalesced(
            &state.cache.active_events,
            EVENTS_PUBLIC_CACHE_KEY.to_string(),
            move || async move {
                let list: Vec<ServerEventDoc> = crate::cpu_guard::measure_db(
                    db_c.collection::<ServerEventDoc>("server_events")
                        .find(doc! {})
                        .sort(doc! { "priority": -1, "starts_at_ms": -1 }),
                )
                .await?
                .try_collect()
                .await?;
                serde_json::to_value(&list)
                    .map_err(|e| AppError::internal(format!("Events serialize error: {e}")))
            },
        )
        .await
        .map_err(|_| AppError::internal("Không thể tải danh sách sự kiện máy chủ."))?;
    Ok(serde_json::from_value::<Vec<ServerEventDoc>>(val).unwrap_or_default())
}

#[allow(dead_code)]
pub async fn load_active_event_multipliers(state: &AppState, db: &Database) -> (f64, f64) {
    let now_ms = chrono::Utc::now().timestamp_millis();
    match load_all_events_cached(state, db).await {
        Ok(list) => compute_active_multipliers(&list, now_ms),
        Err(_) => (1.0, 1.0),
    }
}

/// `GET /api/events` — Lists active & upcoming Server Events with live multipliers, ETag 304, and claim status.
pub async fn list_events(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: axum::http::HeaderMap,
) -> AppResult<axum::response::Response> {
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let events_warm = state.cache.active_events.contains_key(EVENTS_PUBLIC_CACHE_KEY);

    let (all_events, claimed_ids) = tokio::try_join!(
        load_all_events_cached(&state, &db),
        async {
            if let Some(ref user) = opt_auth.0 {
                let claims: Vec<EventClaimDoc> = crate::cpu_guard::measure_db(
                    db.collection::<EventClaimDoc>("event_claims")
                        .find(doc! { "user_id": &user.id }),
                )
                .await?
                .try_collect()
                .await
                .unwrap_or_default();
                Ok::<HashSet<String>, AppError>(claims.into_iter().map(|c| c.event_id).collect())
            } else {
                Ok::<HashSet<String>, AppError>(HashSet::new())
            }
        }
    )?;

    let (mlc_mult, mld_mult) = compute_active_multipliers(&all_events, now_ms);

    let mut visible: Vec<Value> = Vec::new();
    for ev in &all_events {
        let status = compute_event_status(ev, now_ms);
        // Show active, upcoming, and recently ended (within 3 days) active-flag events
        let recently_ended = ev.is_active
            && status == "ended"
            && ev.ends_at_ms > 0
            && now_ms.saturating_sub(ev.ends_at_ms) <= 3 * 86_400_000;
        if !ev.is_active || (status == "ended" && !recently_ended) {
            continue;
        }
        let claimed = claimed_ids.contains(&ev.id);
        let can_claim = status == "active" && event_has_claimable_reward(ev) && !claimed;
        let mut obj = serde_json::to_value(ev).unwrap_or_else(|_| json!({}));
        if let Some(map) = obj.as_object_mut() {
            map.insert("status".to_string(), json!(status));
            map.insert("claimed".to_string(), json!(claimed));
            map.insert("can_claim".to_string(), json!(can_claim));
        }
        visible.push(obj);
    }

    let payload = json!({
        "events": visible,
        "active_multipliers": {
            "mlc": mlc_mult,
            "mld": mld_mult,
        },
        "server_now_ms": now_ms,
    });
    let policy = if opt_auth.0.is_some() {
        crate::http_cache::CachePolicy::PRIVATE_REVALIDATE
    } else {
        crate::http_cache::CachePolicy::PUBLIC_FAST
    };
    Ok(crate::http_cache::json_response_with_etag(
        &headers,
        &payload,
        policy,
        Some(if events_warm { "HIT" } else { "MISS" }),
    ))
}

/// `POST /api/events/{id}/claim` — Idempotent server event reward claim (MLC + MLD + cosmetics).
pub async fn claim_event_reward(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let key = id.trim();
    if key.is_empty() {
        return Err(AppError::validation("INVALID_EVENT_ID", "Mã sự kiện không hợp lệ."));
    }
    let db = state.db.get().await?;
    let events_col = db.collection::<ServerEventDoc>("server_events");
    let event = events_col
        .find_one(doc! { "$or": [ { "id": key }, { "slug": key } ] })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy sự kiện yêu cầu."))?;

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let status = compute_event_status(&event, now_ms);
    if status != "active" {
        return Err(AppError::validation(
            "EVENT_NOT_ACTIVE",
            if status == "upcoming" {
                "Sự kiện này chưa bắt đầu. Hãy quay lại khi đồng hồ đếm ngược kết thúc!"
            } else {
                "Sự kiện này đã kết thúc hoặc tạm dừng."
            },
        ));
    }

    if !event_has_claimable_reward(&event) {
        return Err(AppError::validation(
            "EVENT_NO_CLAIMABLE_REWARD",
            "Sự kiện này là sự kiện nhân thưởng tự động, không có gói quà nhận trực tiếp.",
        ));
    }

    let claims_col = db.collection::<EventClaimDoc>("event_claims");
    let claim_doc = EventClaimDoc {
        id: Uuid::new_v4().to_string(),
        event_id: event.id.clone(),
        user_id: auth.user.id.clone(),
        reward_mlc: event.reward_mlc.max(0),
        reward_mld: event.reward_mld.max(0),
        reward_items: event.reward_items.clone(),
        claimed_at: now.clone(),
        claimed_at_ms: now_ms,
    };

    if let Err(err) = claims_col.insert_one(&claim_doc).await {
        if is_dup_key(&err) {
            let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
            return Ok(Json(json!({
                "ok": true,
                "claimed": false,
                "already_claimed": true,
                "event_id": event.id,
                "reward_mlc": 0,
                "reward_mld": 0,
                "reward_items": Vec::<String>::new(),
                "balance": wallet.balance,
                "mld_balance": wallet.mld_balance,
                "owned_items": wallet.owned_items,
                "wallet": wallet,
            })));
        }
        return Err(AppError::from(err));
    }

    let mut grant_keys: Vec<String> = Vec::new();
    for raw_item in &event.reward_items {
        for k in catalog_registry::canonical_keys_for_raw_id(raw_item) {
            if !grant_keys.contains(&k) {
                grant_keys.push(k);
            }
        }
    }

    let tx_res = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("event_claim:{}:{}", event.id, auth.user.id),
            kind: "EVENT_REWARD_CLAIM".to_string(),
            delta_mlc: event.reward_mlc.max(0),
            delta_mld: event.reward_mld.max(0),
            grant_items: grant_keys.clone(),
            require_unowned_grant_items: false,
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "event_id": event.id,
                "event_title": event.title,
                "reward_mlc": event.reward_mlc.max(0),
                "reward_mld": event.reward_mld.max(0),
                "reward_items": &event.reward_items,
                "title_vi": format!("Nhận quà sự kiện \"{}\"", event.title),
            }),
            ..Default::default()
        },
    )
    .await;

    let outcome = match tx_res {
        Ok(o) => o,
        Err(err) => {
            let _ = claims_col.delete_one(doc! { "id": &claim_doc.id }).await;
            return Err(err);
        }
    };

    let updated = outcome.wallet;
    state.cache.invalidate_user(&auth.user.id).await;
    let ws_patch = build_wallet_ws_patch(&updated, "event_claim", &grant_keys);
    state
        .realtime
        .push_user(&auth.user.id, RealtimeEvent::new("wallet:updated", None, ws_patch));

    Ok(Json(json!({
        "ok": true,
        "claimed": !outcome.duplicate,
        "already_claimed": outcome.duplicate,
        "event_id": event.id,
        "reward_mlc": if outcome.duplicate { 0 } else { event.reward_mlc.max(0) },
        "reward_mld": if outcome.duplicate { 0 } else { event.reward_mld.max(0) },
        "reward_items": if outcome.duplicate { Vec::new() } else { event.reward_items },
        "balance": updated.balance,
        "mld_balance": updated.mld_balance,
        "owned_items": updated.owned_items,
        "wallet": updated,
    })))
}

// =========================================================================
// ADMIN CRUD FOR SERVER EVENTS (/api/admin/events)
// =========================================================================

#[derive(Debug, Deserialize)]
pub struct CreateAdminEventRequest {
    pub title: String,
    #[serde(default)]
    pub slug: Option<String>,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub event_type: Option<String>,
    #[serde(default)]
    pub banner_theme: Option<String>,
    #[serde(default)]
    pub badge_label: Option<String>,
    #[serde(default)]
    pub mlc_multiplier: Option<f64>,
    #[serde(default)]
    pub mld_multiplier: Option<f64>,
    #[serde(default)]
    pub reward_mlc: i64,
    #[serde(default)]
    pub reward_mld: i64,
    #[serde(default)]
    pub reward_items: Vec<String>,
    #[serde(default)]
    pub featured_item_ids: Vec<String>,
    #[serde(default)]
    pub starts_at: Option<String>,
    #[serde(default)]
    pub ends_at: Option<String>,
    #[serde(default)]
    pub is_active: Option<bool>,
    #[serde(default)]
    pub priority: Option<i32>,
    #[serde(default)]
    pub broadcast_toast: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct PatchAdminEventRequest {
    pub title: Option<String>,
    pub description: Option<String>,
    pub event_type: Option<String>,
    pub banner_theme: Option<String>,
    pub badge_label: Option<String>,
    pub mlc_multiplier: Option<f64>,
    pub mld_multiplier: Option<f64>,
    pub reward_mlc: Option<i64>,
    pub reward_mld: Option<i64>,
    pub reward_items: Option<Vec<String>>,
    pub featured_item_ids: Option<Vec<String>>,
    pub starts_at: Option<String>,
    pub ends_at: Option<String>,
    pub is_active: Option<bool>,
    pub priority: Option<i32>,
    #[serde(default)]
    pub broadcast_toast: Option<bool>,
}

fn normalize_event_type(raw: Option<&str>) -> String {
    match raw.unwrap_or("multiplier").trim().to_ascii_lowercase().as_str() {
        "multiplier" => "multiplier".to_string(),
        "leaderboard_race" => "leaderboard_race".to_string(),
        "limited_drop" => "limited_drop".to_string(),
        "seasonal_quest" => "seasonal_quest".to_string(),
        "reward_gift" => "reward_gift".to_string(),
        _ => "multiplier".to_string(),
    }
}

fn broadcast_event_realtime(state: &AppState, ev: &ServerEventDoc, action: &str, send_toast: bool) {
    state.realtime.broadcast_global(RealtimeEvent::new(
        "event:updated",
        None,
        json!({
            "action": action,
            "event": ev,
        }),
    ));
    if send_toast && ev.is_active {
        state.realtime.broadcast_global(RealtimeEvent::new(
            "system:broadcast",
            None,
            json!({
                "id": format!("ev_toast_{}", ev.id),
                "title": format!("Sự kiện mới: {}", ev.title),
                "message": if ev.description.trim().is_empty() {
                    format!("Sự kiện {} đang diễn ra! Vào mục Sự kiện để tham gia ngay.", ev.title)
                } else {
                    ev.description.clone()
                },
                "level": "event",
                "link": "/events",
                "event_id": ev.id,
            }),
        ));
    }
}

/// `GET /api/admin/events` — Admin list of all server events (including inactive/ended).
pub async fn list_admin_events(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let items: Vec<ServerEventDoc> = db
        .collection::<ServerEventDoc>("server_events")
        .find(doc! {})
        .sort(doc! { "priority": -1, "created_at": -1 })
        .await?
        .try_collect()
        .await?;
    let total = items.len();
    Ok(Json(json!({
        "items": items,
        "total": total,
    })))
}

/// `POST /api/admin/events` — Admin creates a new live server event & optionally broadcasts global toast.
pub async fn create_admin_event(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateAdminEventRequest>,
) -> AppResult<Json<Value>> {
    auth.require_admin()?;
    let title = req.title.trim().chars().take(120).collect::<String>();
    if title.is_empty() {
        return Err(AppError::validation(
            "INVALID_EVENT_TITLE",
            "Tiêu đề sự kiện không được để trống.",
        ));
    }

    let now_dt = chrono::Utc::now();
    let now = now_dt.to_rfc3339();
    let now_ms = now_dt.timestamp_millis();

    let starts_at_ms = req
        .starts_at
        .as_deref()
        .and_then(parse_iso_to_ms)
        .unwrap_or(now_ms);
    let ends_at_ms = req
        .ends_at
        .as_deref()
        .and_then(parse_iso_to_ms)
        .unwrap_or(starts_at_ms + 7 * 86_400_000);

    if ends_at_ms <= starts_at_ms {
        return Err(AppError::validation(
            "INVALID_EVENT_SCHEDULE",
            "Thời gian kết thúc sự kiện phải sau thời gian bắt đầu.",
        ));
    }

    let starts_at = chrono::DateTime::from_timestamp_millis(starts_at_ms)
        .map(|d| d.to_rfc3339())
        .unwrap_or_else(|| now.clone());
    let ends_at = chrono::DateTime::from_timestamp_millis(ends_at_ms)
        .map(|d| d.to_rfc3339())
        .unwrap_or_else(|| now.clone());

    let raw_slug = req.slug.as_deref().unwrap_or(&title);
    let slug = normalize_custom_code(raw_slug)
        .unwrap_or_else(|_| format!("event-{}", &Uuid::new_v4().to_string()[..8]));

    let id = Uuid::new_v4().to_string();
    let ev = ServerEventDoc {
        id: id.clone(),
        slug,
        title: title.clone(),
        description: req.description.trim().chars().take(500).collect(),
        event_type: normalize_event_type(req.event_type.as_deref()),
        banner_theme: req
            .banner_theme
            .unwrap_or_else(|| "galaxy".to_string())
            .trim()
            .to_ascii_lowercase(),
        badge_label: req
            .badge_label
            .unwrap_or_else(|| "Sự Kiện".to_string())
            .trim()
            .chars()
            .take(40)
            .collect(),
        mlc_multiplier: req.mlc_multiplier.unwrap_or(1.0).clamp(1.0, 5.0),
        mld_multiplier: req.mld_multiplier.unwrap_or(1.0).clamp(1.0, 5.0),
        reward_mlc: req.reward_mlc.clamp(0, 100_000),
        reward_mld: req.reward_mld.clamp(0, 1_000),
        reward_items: req
            .reward_items
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(12)
            .collect(),
        featured_item_ids: req
            .featured_item_ids
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(16)
            .collect(),
        starts_at,
        starts_at_ms,
        ends_at,
        ends_at_ms,
        is_active: req.is_active.unwrap_or(true),
        priority: req.priority.unwrap_or(10),
        created_by: auth.user.full_name.clone(),
        created_at: now.clone(),
        updated_at: now,
    };

    let db = state.db.get().await?;
    db.collection::<ServerEventDoc>("server_events")
        .insert_one(&ev)
        .await
        .map_err(|e| {
            if is_dup_key(&e) {
                AppError::conflict("Mã đường dẫn (slug) sự kiện đã tồn tại. Vui lòng chọn tên khác.")
            } else {
                AppError::from(e)
            }
        })?;

    state.cache.invalidate_events().await;
    record_admin_audit(
        &db,
        &auth.user,
        "CREATE_SERVER_EVENT",
        "server_event",
        Some(ev.id.clone()),
        &format!("Tạo sự kiện server: {}", ev.title),
        json!({ "event_id": ev.id, "slug": ev.slug, "is_active": ev.is_active }),
    )
    .await;
    broadcast_event_realtime(&state, &ev, "created", req.broadcast_toast.unwrap_or(true));

    Ok(Json(json!({
        "ok": true,
        "event": ev,
    })))
}

/// `PATCH /api/admin/events/{id}` — Admin edits/toggles a server event and broadcasts update.
pub async fn update_admin_event(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<PatchAdminEventRequest>,
) -> AppResult<Json<Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let col = db.collection::<ServerEventDoc>("server_events");
    let mut existing = col
        .find_one(doc! { "id": id.trim() })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy sự kiện cần cập nhật."))?;

    if let Some(t) = req.title {
        let clean = t.trim().chars().take(120).collect::<String>();
        if clean.is_empty() {
            return Err(AppError::validation("INVALID_EVENT_TITLE", "Tiêu đề sự kiện không được để trống."));
        }
        existing.title = clean;
    }
    if let Some(d) = req.description {
        existing.description = d.trim().chars().take(500).collect();
    }
    if let Some(et) = req.event_type {
        existing.event_type = normalize_event_type(Some(&et));
    }
    if let Some(bt) = req.banner_theme {
        existing.banner_theme = bt.trim().to_ascii_lowercase();
    }
    if let Some(bl) = req.badge_label {
        existing.badge_label = bl.trim().chars().take(40).collect();
    }
    if let Some(m) = req.mlc_multiplier {
        existing.mlc_multiplier = m.clamp(1.0, 5.0);
    }
    if let Some(m) = req.mld_multiplier {
        existing.mld_multiplier = m.clamp(1.0, 5.0);
    }
    if let Some(r) = req.reward_mlc {
        existing.reward_mlc = r.clamp(0, 100_000);
    }
    if let Some(r) = req.reward_mld {
        existing.reward_mld = r.clamp(0, 1_000);
    }
    if let Some(items) = req.reward_items {
        existing.reward_items = items
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(12)
            .collect();
    }
    if let Some(fids) = req.featured_item_ids {
        existing.featured_item_ids = fids
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .take(16)
            .collect();
    }
    if let Some(sa) = req.starts_at {
        if let Some(ms) = parse_iso_to_ms(&sa) {
            existing.starts_at_ms = ms;
            existing.starts_at = chrono::DateTime::from_timestamp_millis(ms)
                .map(|d| d.to_rfc3339())
                .unwrap_or(sa);
        }
    }
    if let Some(ea) = req.ends_at {
        if let Some(ms) = parse_iso_to_ms(&ea) {
            existing.ends_at_ms = ms;
            existing.ends_at = chrono::DateTime::from_timestamp_millis(ms)
                .map(|d| d.to_rfc3339())
                .unwrap_or(ea);
        }
    }
    if existing.ends_at_ms <= existing.starts_at_ms {
        return Err(AppError::validation(
            "INVALID_EVENT_SCHEDULE",
            "Thời gian kết thúc sự kiện phải sau thời gian bắt đầu.",
        ));
    }
    if let Some(active) = req.is_active {
        existing.is_active = active;
    }
    if let Some(prio) = req.priority {
        existing.priority = prio;
    }
    existing.updated_at = now_iso();

    col.replace_one(doc! { "id": &existing.id }, &existing).await?;
    state.cache.invalidate_events().await;
    record_admin_audit(
        &db,
        &auth.user,
        "UPDATE_SERVER_EVENT",
        "server_event",
        Some(existing.id.clone()),
        &format!("Cập nhật sự kiện server: {}", existing.title),
        json!({ "event_id": existing.id, "is_active": existing.is_active }),
    )
    .await;
    broadcast_event_realtime(
        &state,
        &existing,
        "updated",
        req.broadcast_toast.unwrap_or(false),
    );

    Ok(Json(json!({
        "ok": true,
        "event": existing,
    })))
}

/// `DELETE /api/admin/events/{id}` — Admin deletes a server event.
pub async fn delete_admin_event(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let trimmed = id.trim();
    let res = db
        .collection::<ServerEventDoc>("server_events")
        .delete_one(doc! { "id": trimmed })
        .await?;
    if res.deleted_count == 0 {
        return Err(AppError::not_found("Không tìm thấy sự kiện cần xóa."));
    }
    state.cache.invalidate_events().await;
    record_admin_audit(
        &db,
        &auth.user,
        "DELETE_SERVER_EVENT",
        "server_event",
        Some(trimmed.to_string()),
        "Xóa sự kiện server",
        json!({ "event_id": trimmed }),
    )
    .await;
    state.realtime.broadcast_global(RealtimeEvent::new(
        "event:deleted",
        None,
        json!({ "id": trimmed }),
    ));

    Ok(Json(json!({
        "ok": true,
        "deleted": true,
        "id": trimmed,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_event(active: bool, start_ms: i64, end_ms: i64, mlc_x: f64, mld_x: f64) -> ServerEventDoc {
        ServerEventDoc {
            id: "ev-1".into(),
            slug: "ev-1".into(),
            title: "Test Event".into(),
            description: "Desc".into(),
            event_type: "multiplier".into(),
            banner_theme: "galaxy".into(),
            badge_label: "x2".into(),
            mlc_multiplier: mlc_x,
            mld_multiplier: mld_x,
            reward_mlc: 100,
            reward_mld: 2,
            reward_items: vec![],
            featured_item_ids: vec![],
            starts_at: String::new(),
            starts_at_ms: start_ms,
            ends_at: String::new(),
            ends_at_ms: end_ms,
            is_active: active,
            priority: 10,
            created_by: "admin".into(),
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    #[test]
    fn event_lifecycle_and_active_multiplier_aggregation() {
        let now = 1_750_000_000_000_i64;
        let active_ev = sample_event(true, now - 10_000, now + 10_000, 2.0, 1.5);
        let upcoming_ev = sample_event(true, now + 50_000, now + 100_000, 3.0, 3.0);
        let ended_ev = sample_event(true, now - 100_000, now - 10_000, 4.0, 4.0);
        let disabled_ev = sample_event(false, now - 10_000, now + 10_000, 5.0, 5.0);

        assert_eq!(compute_event_status(&active_ev, now), "active");
        assert_eq!(compute_event_status(&upcoming_ev, now), "upcoming");
        assert_eq!(compute_event_status(&ended_ev, now), "ended");
        assert_eq!(compute_event_status(&disabled_ev, now), "ended");

        let (mlc_m, mld_m) =
            compute_active_multipliers(&[active_ev, upcoming_ev, ended_ev, disabled_ev], now);
        assert_eq!(mlc_m, 2.0);
        assert_eq!(mld_m, 1.5);
    }
}
