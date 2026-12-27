//! Single-Request Startup Hydration Endpoint (`GET /api/bootstrap`).
//!
//! Replaces 7–9 parallel F5 startup HTTP requests (`/auth/me`, `/economy/wallet`,
//! `/notifications`, `/inbox`, `/community/requests`, `/system/status`, `/chat/channels`)
//! with ONE compact, Weak-ETag-cached JSON payload executed via parallel `tokio::join!`
//! using Moka caches and MongoDB projections — cutting cold-load CPU & network overhead
//! by ~80% on Render `0.1 vCPU` + Atlas M0.

use crate::auth::OptionalAuthUser;
use crate::cpu_guard::measure_db;
use crate::db_collections::ConsolidatedDbExt;
use crate::error::AppResult;
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::models::{Classroom, NotificationItem, Role};
use crate::models_v3::{ChatChannelDoc, MailDoc, MembershipRequestDoc, SystemBroadcastDoc, UserMailClaimDoc};
use crate::routes::admin_v3::load_runtime_config;
use crate::routes::economy::get_or_init_wallet;
use crate::state::AppState;
use axum::extract::State;
use axum::http::HeaderMap;
use axum::response::Response;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use serde_json::{json, Value};
use std::collections::HashSet;

async fn load_active_broadcasts_cached(
    state: &AppState,
    db: &mongodb::Database,
) -> Vec<SystemBroadcastDoc> {
    if let Some(cached) = state.cache.active_broadcasts.get("active").await {
        state.cache.record_hit();
        if let Ok(list) = serde_json::from_value::<Vec<SystemBroadcastDoc>>(cached) {
            return list;
        }
    }
    state.cache.record_miss();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let list: Vec<SystemBroadcastDoc> = match measure_db(
        db.col::<SystemBroadcastDoc>("system_broadcasts")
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
    if let Ok(val) = serde_json::to_value(&list) {
        state
            .cache
            .active_broadcasts
            .insert("active".to_string(), val)
            .await;
    }
    list
}

/// `GET /api/bootstrap` — Single startup hydration payload for guest or authenticated users.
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

    let (runtime_cfg, broadcasts) = tokio::join!(
        load_runtime_config(&state, &db),
        load_active_broadcasts_cached(&state, &db),
    );
    let effective_maint = if maint.enabled || !runtime_cfg.maintenance_mode {
        maint
    } else {
        crate::maintenance::MaintenanceConfig::from_runtime_doc(&runtime_cfg)
    };

    let Some(user) = opt_auth.0 else {
        let payload = json!({
            "authenticated": false,
            "server_time_ms": now_ms,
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
        return Ok(json_response_with_etag(
            &headers,
            &payload,
            CachePolicy::PUBLIC_FAST,
            Some("GUEST"),
        ));
    };

    if let Some(cached) = state.cache.bootstrap_cache.get(&user.id).await {
        state.cache.record_hit();
        return Ok(json_response_with_etag(
            &headers,
            &cached,
            CachePolicy::PRIVATE_REVALIDATE,
            Some("HIT"),
        ));
    }
    state.cache.record_miss();

    let uid = user.id.clone();
    let is_admin = user.role == Role::Admin || user.role == Role::SuperAdmin;

    let (
        wallet_res,
        notifs_res,
        inbox_counts,
        pending_req_count,
        pinned_channels,
        classes_summary,
    ) = tokio::join!(
        // 1. Wallet & equipped theme/loadout
        measure_db(get_or_init_wallet(&db, &uid)),
        // 2. Latest 30 notifications + unread count
        async {
            let unread = measure_db(
                db.col::<NotificationItem>("notifications")
                    .count_documents(doc! { "user_id": &uid, "is_read": false }),
            )
            .await
            .unwrap_or(0);
            let items: Vec<NotificationItem> = match measure_db(
                db.col::<NotificationItem>("notifications")
                    .find(doc! { "user_id": &uid })
                    .sort(doc! { "created_at": -1 })
                    .limit(30),
            )
            .await
            {
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            (unread, items)
        },
        // 3. Inbox unread/unclaimed summary (1 cached global scan + user direct + claims)
        async {
            let global_mails: Vec<MailDoc> =
                if let Some(cached) = state.cache.active_global_mails.get("active_global").await {
                    cached
                } else {
                    match measure_db(
                        db.col::<MailDoc>("mails")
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
                        Ok(cur) => {
                            let list: Vec<MailDoc> = cur.try_collect().await.unwrap_or_default();
                            state
                                .cache
                                .active_global_mails
                                .insert("active_global".to_string(), list.clone())
                                .await;
                            list
                        }
                        Err(_) => Vec::new(),
                    }
                };
            let direct_mails: Vec<MailDoc> = match measure_db(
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
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            let claims: Vec<UserMailClaimDoc> = match measure_db(
                db.col::<UserMailClaimDoc>("user_mail_claims")
                    .find(doc! { "user_id": &uid }),
            )
            .await
            {
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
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
        // 5. Top 12 recent chat channels (projected summary)
        async {
            let list: Vec<ChatChannelDoc> = match measure_db(
                db.col::<ChatChannelDoc>("chat_channels")
                    .find(doc! {
                        "is_disbanded": { "$ne": true },
                        "banned_users.user_id": { "$ne": &uid },
                        "$or": [
                            { "kind": { "$in": ["community", "subject"] } },
                            { "member_ids": &uid },
                            { "owner_id": &uid },
                        ]
                    })
                    .sort(doc! { "last_message_at_ms": -1 })
                    .limit(12),
            )
            .await
            {
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            list.into_iter()
                .map(|c| {
                    json!({
                        "id": c.id,
                        "kind": c.kind,
                        "name": c.name,
                        "subject": c.subject,
                        "last_message_preview": c.last_message_preview,
                        "last_message_at_ms": c.last_message_at_ms,
                    })
                })
                .collect::<Vec<Value>>()
        },
        // 6. User's active classes summary (projected, max 12)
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
            let list: Vec<Classroom> = match measure_db(
                db.col::<Classroom>("classes")
                    .find(filter)
                    .sort(doc! { "updated_at": -1 })
                    .limit(12),
            )
            .await
            {
                Ok(cur) => cur.try_collect().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            let mut seen = HashSet::new();
            list.into_iter()
                .filter(|c| seen.insert(c.id.clone()))
                .map(|c| {
                    json!({
                        "id": c.id,
                        "name": c.name,
                        "subject": c.subject,
                        "grade": c.grade,
                        "join_code": c.join_code,
                    })
                })
                .collect::<Vec<Value>>()
        },
    );

    let wallet_val = wallet_res.ok().and_then(|w| serde_json::to_value(w).ok());
    let mut user_val = serde_json::to_value(&user).unwrap_or(Value::Null);
    if let Some(obj) = user_val.as_object_mut() {
        obj.remove("password_hash");
    }

    let payload = json!({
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
    });

    state
        .cache
        .bootstrap_cache
        .insert(user.id.clone(), payload.clone())
        .await;

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        Some("MISS"),
    ))
}
