//! Single-Request Startup Hydration Endpoint (`GET /api/bootstrap`).
//!
//! Two-Layer SWR + Singleflight Architecture:
//! 1. **Public / System Config Layer** (`runtime_config` + `maintenance` + `broadcasts`):
//!    Globally cached as pre-serialized zero-copy `Arc<Bytes>` (`CacheNamespace::System`, SWR 60s/300s)
//!    -> 100% cache hit (`< 1 ms`, 0 DB RTT) for guests and shared across all authenticated users.
//! 2. **User Session / Profile Layer** (`bootstrap_swr`, keyed by `user_id`):
//!    Cached with Stale-While-Revalidate (soft 60s / hard 180s) + Singleflight coalescing.
//!    On cold miss, executes ALL independent queries in parallel (`tokio::join!`) and collapses
//!    notifications unread count + top-30 items into a SINGLE `$facet` MongoDB aggregation.

use crate::auth::OptionalAuthUser;
use crate::cache::{CacheNamespace, PreSerializedEntry};
use crate::cpu_guard::measure_db;
use crate::db_collections::ConsolidatedDbExt;
use crate::economy_tx::get_wallet_hot;
use crate::error::AppResult;
use crate::http_cache::{bytes_response_with_etag, json_response_with_etag, CachePolicy};
use crate::models::{NotificationItem, Role, User};
use crate::models_v3::{MailDoc, MembershipRequestDoc, SystemBroadcastDoc, UserMailClaimDoc};
use crate::routes::admin_v3::load_runtime_config;
use crate::state::AppState;
use axum::extract::State;
use axum::http::HeaderMap;
use axum::response::Response;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Document};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::time::Duration;

const PUBLIC_BOOTSTRAP_SOFT_TTL: Duration = Duration::from_secs(60);
const PUBLIC_BOOTSTRAP_HARD_TTL: Duration = Duration::from_secs(300);
const USER_BOOTSTRAP_SOFT_TTL: Duration = Duration::from_secs(60);
const USER_BOOTSTRAP_HARD_TTL: Duration = Duration::from_secs(180);

pub async fn load_active_broadcasts_cached(
    state: &AppState,
    db: &mongodb::Database,
) -> Vec<SystemBroadcastDoc> {
    let db_c = db.clone();
    match state
        .cache
        .get_or_load_coalesced(
            &state.cache.active_broadcasts,
            "active".to_string(),
            move || async move {
                let now_ms = chrono::Utc::now().timestamp_millis();
                let list: Vec<SystemBroadcastDoc> = match measure_db(
                    db_c.col::<SystemBroadcastDoc>("system_broadcasts")
                        .find(doc! {
                            "is_active": true,
                            "$or": [
                                { "expires_at_ms": null },
                                { "expires_at_ms": { "$gt": now_ms } }
                            ]
                        })
                        .sort(doc! { "created_at_ms": -1 })
                        .limit(5),
                )
                .await
                {
                    Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                    Err(_) => Vec::new(),
                };
                serde_json::to_value(&list).map_err(|e| e.to_string())
            },
        )
        .await
    {
        Ok((val, _)) => serde_json::from_value::<Vec<SystemBroadcastDoc>>(val).unwrap_or_default(),
        Err(_) => Vec::new(),
    }
}

/// Builds the globally shared Public/System Bootstrap payload (`< 1 ms` when cached via SWR).
async fn load_public_system_config_parts(
    state: &AppState,
    db: &mongodb::Database,
) -> (crate::maintenance::MaintenanceConfig, Vec<SystemBroadcastDoc>) {
    let maint = state.maintenance.snapshot();
    let (runtime_cfg, broadcasts) = tokio::join!(
        load_runtime_config(state, db),
        load_active_broadcasts_cached(state, db),
    );
    let effective_maint = if maint.enabled || !runtime_cfg.maintenance_mode {
        maint
    } else {
        crate::maintenance::MaintenanceConfig::from_runtime_doc(&runtime_cfg)
    };
    (effective_maint, broadcasts)
}

/// Builds a user's complete bootstrap payload with maximum parallelism (`tokio::join!`) and
/// single-RTT `$facet` aggregation for notifications.
async fn build_user_bootstrap_payload(
    state: &AppState,
    db: &mongodb::Database,
    user: &User,
) -> Value {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let uid = user.id.clone();
    let is_admin = user.role == Role::Admin || user.role == Role::SuperAdmin;

    let (
        (effective_maint, broadcasts),
        wallet_res,
        notifs_res,
        inbox_counts,
        pending_req_count,
        pinned_channels,
        classes_summary,
    ) = tokio::join!(
        // 0. Public/System config layer (L1 cached -> 0ms DB!)
        load_public_system_config_parts(state, db),
        // 1. Wallet via L1 Moka `wallet_hot_cache` (0ms DB when warm!)
        get_wallet_hot(state, db, &uid),
        // 2. Notifications: SINGLE `$facet` aggregation (unread count + latest 30 items in 1 RTT!)
        async {
            let pipeline = vec![
                doc! { "$match": { "user_id": &uid } },
                doc! {
                    "$facet": {
                        "unread": [
                            { "$match": { "is_read": false } },
                            { "$count": "c" }
                        ],
                        "items": [
                            { "$sort": { "created_at": -1 } },
                            { "$limit": 30 }
                        ]
                    }
                },
            ];
            let facet_doc = match measure_db(
                db.col::<Document>("notifications").aggregate(pipeline),
            )
            .await
            {
                Ok(cur) => cur
                    .try_collect::<Vec<Document>>()
                    .await
                    .ok()
                    .and_then(|mut v| v.pop()),
                Err(_) => None,
            };
            let Some(fdoc) = facet_doc else {
                return (0u64, Vec::<NotificationItem>::new());
            };
            let unread = fdoc
                .get_array("unread")
                .ok()
                .and_then(|arr| arr.first())
                .and_then(|b| b.as_document())
                .and_then(|d| {
                    d.get_i64("c")
                        .ok()
                        .or_else(|| d.get_i32("c").ok().map(|v| v as i64))
                })
                .unwrap_or(0)
                .max(0) as u64;
            let items: Vec<NotificationItem> = fdoc
                .get_array("items")
                .ok()
                .map(|arr| {
                    arr.iter()
                        .filter_map(|b| b.as_document())
                        .filter_map(|d| mongodb::bson::from_document::<NotificationItem>(d.clone()).ok())
                        .collect()
                })
                .unwrap_or_default();
            (unread, items)
        },
        // 3. Inbox unread/unclaimed summary — ALL 3 queries IN PARALLEL (with coalesced global mails!)
        async {
            let (global_mails, direct_mails, claims) = tokio::join!(
                async {
                    let db_m = db.clone();
                    state
                        .cache
                        .get_or_load_coalesced(
                            &state.cache.active_global_mails,
                            "active_global".to_string(),
                            move || async move {
                                let list: Vec<MailDoc> = match measure_db(
                                    db_m.col::<MailDoc>("mails")
                                        .find(doc! {
                                            "scope": "global",
                                            "$or": [
                                                { "expires_at_ms": null },
                                                { "expires_at_ms": { "$gt": now_ms } }
                                            ]
                                        })
                                        .sort(doc! { "created_at_ms": -1 })
                                        .limit(30),
                                )
                                .await
                                {
                                    Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                                    Err(_) => Vec::new(),
                                };
                                Ok::<Vec<MailDoc>, String>(list)
                            },
                        )
                        .await
                        .map(|(v, _)| v)
                        .unwrap_or_default()
                },
                async {
                    match measure_db(
                        db.col::<MailDoc>("mails")
                            .find(doc! {
                                "scope": { "$in": ["users", "classroom"] },
                                "target_user_ids": &uid,
                                "$or": [
                                    { "expires_at_ms": null },
                                    { "expires_at_ms": { "$gt": now_ms } }
                                ]
                            })
                            .sort(doc! { "created_at_ms": -1 })
                            .limit(40),
                    )
                    .await
                    {
                        Ok(cur) => cur.try_collect::<Vec<MailDoc>>().await.unwrap_or_default(),
                        Err(_) => Vec::new(),
                    }
                },
                async {
                    match measure_db(
                        db.col::<UserMailClaimDoc>("user_mail_claims")
                            .find(doc! { "user_id": &uid }),
                    )
                    .await
                    {
                        Ok(cur) => cur.try_collect::<Vec<UserMailClaimDoc>>().await.unwrap_or_default(),
                        Err(_) => Vec::new(),
                    }
                }
            );
            let claim_map: std::collections::HashMap<String, UserMailClaimDoc> =
                claims.into_iter().map(|c| (c.mail_id.clone(), c)).collect();
            let mut unread = 0usize;
            let mut unclaimed = 0usize;
            for m in global_mails.into_iter().chain(direct_mails.into_iter()) {
                let cl = claim_map.get(&m.id);
                if cl.is_some_and(|c| c.deleted_at.is_some()) {
                    continue;
                }
                if !cl.is_some_and(|c| c.read_at.is_some()) {
                    unread += 1;
                }
                let has_rew = m.rewards.mlc > 0
                    || m.rewards.mld > 0
                    || m.rewards.exp > 0
                    || !m.rewards.items.is_empty();
                if has_rew && !cl.is_some_and(|c| c.claimed_at.is_some()) {
                    unclaimed += 1;
                }
            }
            (unread, unclaimed)
        },
        // 4. Pending community requests count (invites sent to user)
        async {
            measure_db(
                db.col::<MembershipRequestDoc>("membership_requests")
                    .count_documents(doc! {
                        "user_id": &uid,
                        "status": "PENDING_INVITEE",
                    }),
            )
            .await
            .unwrap_or(0)
        },
        // 5. Top 12 recent chat channels — minimal projection (omits heavy member_ids / banned_users!)
        async {
            let docs: Vec<Document> = match measure_db(
                db.col::<Document>("chat_channels")
                    .find(doc! {
                        "is_disbanded": { "$ne": true },
                        "banned_users.user_id": { "$ne": &uid },
                        "$or": [
                            { "kind": { "$in": ["community", "subject"] } },
                            { "member_ids": &uid },
                            { "owner_id": &uid },
                        ]
                    })
                    .projection(doc! {
                        "_id": 0,
                        "id": 1,
                        "kind": 1,
                        "name": 1,
                        "subject": 1,
                        "last_message_preview": 1,
                        "last_message_at_ms": 1,
                    })
                    .sort(doc! { "last_message_at_ms": -1 })
                    .limit(12),
            )
            .await
            {
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            docs.into_iter()
                .map(|c| {
                    json!({
                        "id": c.get_str("id").unwrap_or_default(),
                        "kind": c.get_str("kind").unwrap_or_default(),
                        "name": c.get_str("name").unwrap_or_default(),
                        "subject": c.get_str("subject").ok(),
                        "last_message_preview": c.get_str("last_message_preview").ok(),
                        "last_message_at_ms": c.get_i64("last_message_at_ms").unwrap_or(0),
                    })
                })
                .collect::<Vec<Value>>()
        },
        // 6. User's active classes summary — minimal projection (omits heavy student_ids array!)
        async {
            let filter = if is_admin {
                doc! { "is_disbanded": { "$ne": true } }
            } else {
                doc! {
                    "is_disbanded": { "$ne": true },
                    "$or": [
                        { "teacher_id": &uid },
                        { "co_teacher_ids": &uid },
                        { "student_ids": &uid },
                    ]
                }
            };
            let docs: Vec<Document> = match measure_db(
                db.col::<Document>("classes")
                    .find(filter)
                    .projection(doc! {
                        "_id": 0,
                        "id": 1,
                        "name": 1,
                        "subject": 1,
                        "grade": 1,
                        "join_code": 1,
                    })
                    .sort(doc! { "updated_at": -1 })
                    .limit(12),
            )
            .await
            {
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            let mut seen = HashSet::new();
            docs.into_iter()
                .filter_map(|c| {
                    let cid = c.get_str("id").ok()?.to_string();
                    if !seen.insert(cid.clone()) {
                        return None;
                    }
                    Some(json!({
                        "id": cid,
                        "name": c.get_str("name").unwrap_or_default(),
                        "subject": c.get_str("subject").unwrap_or_default(),
                        "grade": c.get_str("grade").unwrap_or_default(),
                        "join_code": c.get_str("join_code").unwrap_or_default(),
                    }))
                })
                .collect::<Vec<Value>>()
        },
    );

    let wallet_val = wallet_res.ok().and_then(|w| serde_json::to_value(w).ok());
    let mut user_val = serde_json::to_value(user).unwrap_or(Value::Null);
    if let Some(obj) = user_val.as_object_mut() {
        obj.remove("password_hash");
    }

    json!({
        "authenticated": true,
        "server_time_ms": now_ms,
        "maintenance_mode": effective_maint.enabled,
        "maintenance_message": effective_maint.reason,
        "maintenance": effective_maint.to_public_json(),
        "broadcasts": broadcasts,
        "user": user_val,
        "wallet": wallet_val,
        "notifications": {
            "unread_count": notifs_res.0,
            "items": notifs_res.1,
        },
        "inbox": {
            "unread_count": inbox_counts.0,
            "unclaimed_count": inbox_counts.1,
        },
        "pending_community_requests": pending_req_count,
        "pinned_channels": pinned_channels,
        "classes_summary": classes_summary,
    })
}

/// `GET /api/bootstrap` — Two-layer SWR + Singleflight startup hydration (`< 2 ms` warm/SWR).
pub async fn get_app_bootstrap(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let maint = state.maintenance.snapshot();
    let Ok(db) = state.db.get().await else {
        let fallback = json!({
            "authenticated": false,
            "server_time_ms": now_ms,
            "maintenance_mode": maint.enabled,
            "maintenance_message": maint.reason,
            "maintenance": maint.to_public_json(),
            "broadcasts": [],
            "user": null,
            "wallet": null,
            "notifications": { "unread_count": 0, "items": [] },
            "inbox": { "unread_count": 0, "unclaimed_count": 0 },
            "pending_community_requests": 0,
            "pinned_channels": [],
            "classes_summary": [],
        });
        return Ok(json_response_with_etag(
            &headers,
            &fallback,
            CachePolicy::PUBLIC_FAST,
            Some("DEGRADED"),
        ));
    };

    // Layer 1: Guest -> global zero-copy pre-serialized `Arc<Bytes>` SWR (100% cache hit!)
    let Some(user) = opt_auth.0 else {
        let st_bg = state.clone();
        let db_bg = db.clone();
        let (entry, outcome) = state
            .cache
            .get_or_load_swr_bytes(
                CacheNamespace::System,
                "bootstrap:guest:v1",
                PUBLIC_BOOTSTRAP_SOFT_TTL,
                PUBLIC_BOOTSTRAP_HARD_TTL,
                move || {
                    let st = st_bg.clone();
                    let db_i = db_bg.clone();
                    async move {
                        let ts = chrono::Utc::now().timestamp_millis();
                        let (effective_maint, broadcasts) =
                            load_public_system_config_parts(&st, &db_i).await;
                        let payload = json!({
                            "authenticated": false,
                            "server_time_ms": ts,
                            "maintenance_mode": effective_maint.enabled,
                            "maintenance_message": effective_maint.reason,
                            "maintenance": effective_maint.to_public_json(),
                            "broadcasts": broadcasts,
                            "user": null,
                            "wallet": null,
                            "notifications": { "unread_count": 0, "items": [] },
                            "inbox": { "unread_count": 0, "unclaimed_count": 0 },
                            "pending_community_requests": 0,
                            "pinned_channels": [],
                            "classes_summary": [],
                        });
                        PreSerializedEntry::from_json_value(
                            &payload,
                            CacheNamespace::System,
                            PUBLIC_BOOTSTRAP_SOFT_TTL,
                            PUBLIC_BOOTSTRAP_HARD_TTL,
                        )
                        .map_err(|e| e.to_string())
                    }
                },
            )
            .await
            .map_err(|e| crate::error::AppError::internal(format!("Bootstrap error: {e}")))?;

        return Ok(bytes_response_with_etag(
            &headers,
            entry.body,
            &entry.etag,
            CachePolicy::PUBLIC_FAST,
            Some(outcome.header_str()),
        ));
    };

    // Layer 2: Authenticated User -> Per-User SWR (60s soft / 180s hard) + Singleflight coalescing!
    let uid = user.id.clone();
    let st_u = state.clone();
    let db_u = db.clone();
    let user_c = user.clone();
    let (mut payload, outcome) = state
        .cache
        .get_or_load_swr_value(
            &state.cache.bootstrap_swr,
            uid,
            "bootstrap_user",
            USER_BOOTSTRAP_SOFT_TTL,
            USER_BOOTSTRAP_HARD_TTL,
            move || {
                let st = st_u.clone();
                let db_i = db_u.clone();
                let u = user_c.clone();
                async move {
                    let val = build_user_bootstrap_payload(&st, &db_i, &u).await;
                    Ok::<Value, String>(val)
                }
            },
        )
        .await
        .map_err(|e| crate::error::AppError::internal(format!("Bootstrap error: {e}")))?;

    // Overlay live in-RAM maintenance flag so hard maintenance takes effect within 0ms even on cached payload
    if maint.enabled {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("maintenance_mode".to_string(), json!(true));
            obj.insert("maintenance_message".to_string(), json!(maint.reason));
            obj.insert("maintenance".to_string(), maint.to_public_json());
        }
    }

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        Some(outcome.header_str()),
    ))
}
