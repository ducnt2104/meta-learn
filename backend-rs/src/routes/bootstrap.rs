//! Single-Request Startup Hydration Endpoint (`GET /api/bootstrap`).
//!
//! Two-Layer SWR + Singleflight Architecture:
//! 1. **Public / System Config Layer** (`runtime_config` + `maintenance` + `broadcasts`):
//!    Globally cached as pre-serialized zero-copy `Arc<Bytes>` (`CacheNamespace::System`, SWR 90s/300s)
//!    -> 100% cache hit (`< 1 ms`, 0 DB RTT) for guests and shared across all authenticated users.
//! 2. **User Session / Profile Layer** (`bootstrap_swr`, keyed by `user_id`):
//!    Cached with Stale-While-Revalidate (soft 90s / hard 300s) + Singleflight coalescing.
//!    On cold miss, executes ALL independent queries in parallel (`tokio::try_join!`) and collapses
//!    notifications + active learning progress into single-RTT `$facet` MongoDB aggregations while
//!    consolidating wallet, inventory, equipped loadout, UI/theme preferences, and learning progress.

use crate::auth::OptionalAuthUser;
use crate::cache::{CacheNamespace, PreSerializedEntry};
use crate::cpu_guard::measure_db;
use crate::db_collections::ConsolidatedDbExt;
use crate::economy_tx::get_wallet_hot;
use crate::error::AppResult;
use crate::http_cache::{bytes_response_with_etag, json_response_with_etag, CachePolicy};
use crate::models::{NotificationItem, Role, User};
use crate::models_v3::{MailDoc, MembershipRequestDoc, RewardBundle, SystemBroadcastDoc};
use crate::routes::admin_v3::load_runtime_config;
use crate::state::AppState;
use axum::extract::State;
use axum::http::HeaderMap;
use axum::response::Response;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Document};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::time::Duration;

const PUBLIC_BOOTSTRAP_SOFT_TTL: Duration = Duration::from_secs(90);
const PUBLIC_BOOTSTRAP_HARD_TTL: Duration = Duration::from_secs(300);
const USER_BOOTSTRAP_SOFT_TTL: Duration = Duration::from_secs(90);
const USER_BOOTSTRAP_HARD_TTL: Duration = Duration::from_secs(300);

#[derive(Debug, Deserialize)]
struct ProjectedMailSummary {
    #[serde(default)]
    id: String,
    #[serde(default)]
    rewards: RewardBundle,
}

#[derive(Debug, Deserialize)]
struct ProjectedMailClaimSummary {
    #[serde(default)]
    mail_id: String,
    #[serde(default)]
    read_at: Option<String>,
    #[serde(default)]
    claimed_at: Option<String>,
    #[serde(default)]
    deleted_at: Option<String>,
}

fn extract_facet_count(fdoc: &Document, field: &str) -> u64 {
    fdoc.get_array(field)
        .ok()
        .and_then(|arr| arr.first())
        .and_then(|b| b.as_document())
        .and_then(|d| {
            d.get_i64("c")
                .ok()
                .or_else(|| d.get_i32("c").ok().map(|v| v as i64))
        })
        .unwrap_or(0)
        .max(0) as u64
}

fn bson_doc_u64(d: &Document, key: &str) -> Option<u64> {
    d.get_i64(key)
        .ok()
        .or_else(|| d.get_i32(key).ok().map(|v| v as i64))
        .map(|v| v.max(0) as u64)
}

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

/// Builds a user's complete consolidated bootstrap payload with 100% parallel `tokio::try_join!`
/// hydration, single-RTT `$facet` aggregations for notifications & active learning progress,
/// and strict field projections omitting heavy arrays/bodies.
async fn build_user_bootstrap_payload(
    state: &AppState,
    db: &mongodb::Database,
    user: &User,
) -> Result<Value, String> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let uid = user.id.clone();
    let is_admin = user.role == Role::Admin || user.role == Role::SuperAdmin;

    let (
        (effective_maint, broadcasts),
        wallet_opt,
        notifs_res,
        inbox_counts,
        pending_req_count,
        pinned_channels,
        classes_summary,
        learning_progress,
    ) = tokio::try_join!(
        // 0. Public/System config layer (L1 cached -> 0ms DB!)
        async { Ok::<_, String>(load_public_system_config_parts(state, db).await) },
        // 1. Wallet via L1 Moka `wallet_hot_cache` (0ms DB when warm!)
        async {
            match get_wallet_hot(state, db, &uid).await {
                Ok(w) => Ok::<_, String>(Some(w)),
                Err(e) => {
                    tracing::warn!(user_id = %uid, error = ?e, "Bootstrap wallet hydration failed");
                    Ok(None)
                }
            }
        },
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
                Err(e) => {
                    tracing::warn!(user_id = %uid, error = %e, "Bootstrap notifications facet failed");
                    None
                }
            };
            let Some(fdoc) = facet_doc else {
                return Ok::<_, String>((0u64, Vec::<NotificationItem>::new()));
            };
            let unread = extract_facet_count(&fdoc, "unread");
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
            Ok((unread, items))
        },
        // 3. Inbox unread/unclaimed summary — ALL 3 queries IN PARALLEL with minimal projections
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
                                    Err(e) => {
                                        tracing::warn!(error = %e, "Bootstrap global mails query failed");
                                        Vec::new()
                                    }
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
                        db.col::<ProjectedMailSummary>("mails")
                            .find(doc! {
                                "scope": { "$in": ["users", "classroom"] },
                                "target_user_ids": &uid,
                                "$or": [
                                    { "expires_at_ms": null },
                                    { "expires_at_ms": { "$gt": now_ms } }
                                ]
                            })
                            .projection(doc! { "_id": 0, "id": 1, "rewards": 1 })
                            .sort(doc! { "created_at_ms": -1 })
                            .limit(40),
                    )
                    .await
                    {
                        Ok(cur) => cur
                            .try_collect::<Vec<ProjectedMailSummary>>()
                            .await
                            .unwrap_or_default(),
                        Err(e) => {
                            tracing::warn!(user_id = %uid, error = %e, "Bootstrap direct mails query failed");
                            Vec::new()
                        }
                    }
                },
                async {
                    match measure_db(
                        db.col::<ProjectedMailClaimSummary>("user_mail_claims")
                            .find(doc! { "user_id": &uid })
                            .projection(doc! {
                                "_id": 0,
                                "mail_id": 1,
                                "read_at": 1,
                                "claimed_at": 1,
                                "deleted_at": 1,
                            }),
                    )
                    .await
                    {
                        Ok(cur) => cur
                            .try_collect::<Vec<ProjectedMailClaimSummary>>()
                            .await
                            .unwrap_or_default(),
                        Err(e) => {
                            tracing::warn!(user_id = %uid, error = %e, "Bootstrap mail claims query failed");
                            Vec::new()
                        }
                    }
                }
            );
            let claim_map: std::collections::HashMap<String, ProjectedMailClaimSummary> = claims
                .into_iter()
                .map(|c| (c.mail_id.clone(), c))
                .collect();
            let mut unread = 0usize;
            let mut unclaimed = 0usize;
            let mut seen_mail_ids: HashSet<String> = HashSet::new();
            for m in global_mails
                .into_iter()
                .map(|g| ProjectedMailSummary {
                    id: g.id,
                    rewards: g.rewards,
                })
                .chain(direct_mails.into_iter())
            {
                if m.id.is_empty() || !seen_mail_ids.insert(m.id.clone()) {
                    continue;
                }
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
            Ok::<_, String>((unread, unclaimed))
        },
        // 4. Pending community requests count (invites sent to user)
        async {
            let count = match measure_db(
                db.col::<MembershipRequestDoc>("membership_requests")
                    .count_documents(doc! {
                        "user_id": &uid,
                        "status": "PENDING_INVITEE",
                    }),
            )
            .await
            {
                Ok(c) => c,
                Err(e) => {
                    tracing::warn!(user_id = %uid, error = %e, "Bootstrap pending requests count failed");
                    0
                }
            };
            Ok::<_, String>(count)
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
                Err(e) => {
                    tracing::warn!(user_id = %uid, error = %e, "Bootstrap pinned channels query failed");
                    Vec::new()
                }
            };
            Ok::<_, String>(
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
                    .collect::<Vec<Value>>(),
            )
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
                Err(e) => {
                    tracing::warn!(user_id = %uid, error = %e, "Bootstrap classes summary query failed");
                    Vec::new()
                }
            };
            let mut seen = HashSet::new();
            Ok::<_, String>(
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
                    .collect::<Vec<Value>>(),
            )
        },
        // 7. Consolidated Active Learning Progress: SINGLE `$facet` on `shared_library` (0 extra RTT!)
        async {
            let pipeline = vec![
                doc! {
                    "$match": {
                        "doc_kind": {
                            "$in": ["curriculum_progress", "lab_progress", "mistake", "learning_path"]
                        },
                        "user_id": &uid,
                    }
                },
                doc! {
                    "$facet": {
                        "curriculum_recent": [
                            { "$match": { "doc_kind": "curriculum_progress" } },
                            { "$sort": { "updated_at_ms": -1 } },
                            { "$limit": 12 },
                            {
                                "$project": {
                                    "_id": 0,
                                    "lesson_id": 1,
                                    "status": 1,
                                    "progress_pct": 1,
                                    "last_section_id": 1,
                                    "checkpoint_score_pct": 1,
                                    "bookmarked": 1,
                                    "updated_at": 1,
                                }
                            }
                        ],
                        "curriculum_completed": [
                            {
                                "$match": {
                                    "doc_kind": "curriculum_progress",
                                    "status": { "$in": ["completed", "mastered"] }
                                }
                            },
                            { "$count": "c" }
                        ],
                        "labs_completed": [
                            { "$match": { "doc_kind": "lab_progress", "quiz_passed": true } },
                            { "$count": "c" }
                        ],
                        "mistakes_due": [
                            {
                                "$match": {
                                    "doc_kind": "mistake",
                                    "mastered": false,
                                    "next_review_at_ms": { "$lte": now_ms }
                                }
                            },
                            { "$count": "c" }
                        ],
                        "active_paths": [
                            { "$match": { "doc_kind": "learning_path" } },
                            { "$sort": { "updated_at": -1 } },
                            { "$limit": 5 },
                            {
                                "$project": {
                                    "_id": 0,
                                    "id": 1,
                                    "topic": 1,
                                    "subject": 1,
                                    "grade": 1,
                                    "status": 1,
                                    "progress_percent": 1,
                                    "updated_at": 1,
                                }
                            }
                        ],
                    }
                },
            ];
            let facet_doc = match measure_db(
                db.collection::<Document>("shared_library").aggregate(pipeline),
            )
            .await
            {
                Ok(cur) => cur
                    .try_collect::<Vec<Document>>()
                    .await
                    .ok()
                    .and_then(|mut v| v.pop()),
                Err(e) => {
                    tracing::warn!(user_id = %uid, error = %e, "Bootstrap learning_progress facet failed");
                    None
                }
            };
            let Some(fdoc) = facet_doc else {
                return Ok::<_, String>(json!({
                    "resume_lesson": null,
                    "recent_lessons": [],
                    "completed_lessons_count": 0,
                    "completed_labs_count": 0,
                    "due_mistakes_count": 0,
                    "active_paths": [],
                }));
            };
            let mut resume_in_progress: Option<Value> = None;
            let mut resume_any: Option<Value> = None;
            let recent_lessons: Vec<Value> = fdoc
                .get_array("curriculum_recent")
                .ok()
                .map(|arr| {
                    arr.iter()
                        .filter_map(|b| b.as_document())
                        .map(|d| {
                            let status = d.get_str("status").unwrap_or("not_started");
                            let item = json!({
                                "lesson_id": d.get_str("lesson_id").unwrap_or_default(),
                                "status": status,
                                "progress_pct": bson_doc_u64(d, "progress_pct").unwrap_or(0),
                                "last_section_id": d.get_str("last_section_id").ok(),
                                "checkpoint_score_pct": bson_doc_u64(d, "checkpoint_score_pct"),
                                "bookmarked": d.get_bool("bookmarked").unwrap_or(false),
                                "updated_at": d.get_str("updated_at").unwrap_or_default(),
                            });
                            if resume_in_progress.is_none() && status == "in_progress" {
                                resume_in_progress = Some(item.clone());
                            }
                            if resume_any.is_none() && status != "not_started" {
                                resume_any = Some(item.clone());
                            }
                            item
                        })
                        .collect()
                })
                .unwrap_or_default();
            let active_paths: Vec<Value> = fdoc
                .get_array("active_paths")
                .ok()
                .map(|arr| {
                    arr.iter()
                        .filter_map(|b| b.as_document())
                        .map(|d| {
                            json!({
                                "id": d.get_str("id").unwrap_or_default(),
                                "topic": d.get_str("topic").unwrap_or_default(),
                                "subject": d.get_str("subject").unwrap_or_default(),
                                "grade": d.get_str("grade").unwrap_or_default(),
                                "status": d.get_str("status").unwrap_or_default(),
                                "progress_percent": bson_doc_u64(d, "progress_percent").unwrap_or(0),
                                "updated_at": d.get_str("updated_at").unwrap_or_default(),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            Ok(json!({
                "resume_lesson": resume_in_progress.or(resume_any),
                "recent_lessons": recent_lessons,
                "completed_lessons_count": extract_facet_count(&fdoc, "curriculum_completed"),
                "completed_labs_count": extract_facet_count(&fdoc, "labs_completed"),
                "due_mistakes_count": extract_facet_count(&fdoc, "mistakes_due"),
                "active_paths": active_paths,
            }))
        },
    )?;

    let wallet_val = wallet_opt.as_ref().and_then(|w| serde_json::to_value(w).ok());
    let inventory_val = wallet_opt.as_ref().map(|w| {
        json!({
            "items": &w.inventory,
            "owned_items": &w.owned_items,
            "cosmetic_tiers": &w.cosmetic_tiers,
            "total_owned": w.inventory.len().max(w.owned_items.len()),
        })
    });
    let equipped_val = wallet_opt.as_ref().map(|w| {
        json!({
            "loadout": &w.equipped,
            "exam_equipped": &w.exam_equipped,
            "equipped_exam_loadout": w.exam_equipped.to_canonical(),
            "presets": &w.presets,
            "pet_state": &w.pet_state,
        })
    });
    let preferences_val = json!({
        "theme": wallet_opt
            .as_ref()
            .map(|w| w.equipped.theme.as_str())
            .unwrap_or(""),
        "animated_theme": wallet_opt
            .as_ref()
            .map(|w| w.equipped.animated_theme.as_str())
            .unwrap_or(""),
        "exam_theme": wallet_opt
            .as_ref()
            .map(|w| w.exam_equipped.to_canonical().theme)
            .unwrap_or_else(|| "exam_theme_default".to_string()),
        "default_graphics_tier": user.default_graphics_tier,
        "dashboard_layout": &user.dashboard_layout,
        "audio_prefs": wallet_opt.as_ref().and_then(|w| w.audio_prefs.as_ref()),
        "profile_privacy": wallet_opt
            .as_ref()
            .map(|w| w.profile_privacy.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or("public"),
    });

    let mut user_val = serde_json::to_value(user).unwrap_or(Value::Null);
    if let Some(obj) = user_val.as_object_mut() {
        obj.remove("password_hash");
    }

    let total_catalog_count =
        crate::catalog_registry::all_items().len() + crate::bounty::all_exam_shop_items().len();

    Ok(json!({
        "authenticated": true,
        "server_time_ms": now_ms,
        "total_catalog_count": total_catalog_count,
        "maintenance_mode": effective_maint.enabled,
        "maintenance_message": effective_maint.reason,
        "maintenance": effective_maint.to_public_json(),
        "broadcasts": broadcasts,
        "user": user_val,
        "wallet": wallet_val,
        "inventory": inventory_val,
        "equipped": equipped_val,
        "preferences": preferences_val,
        "learning_progress": learning_progress,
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
    }))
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
        let total_catalog_count =
            crate::catalog_registry::all_items().len() + crate::bounty::all_exam_shop_items().len();
        let fallback = json!({
            "authenticated": false,
            "server_time_ms": now_ms,
            "total_catalog_count": total_catalog_count,
            "maintenance_mode": maint.enabled,
            "maintenance_message": maint.reason,
            "maintenance": maint.to_public_json(),
            "broadcasts": [],
            "user": null,
            "wallet": null,
            "inventory": null,
            "equipped": null,
            "preferences": null,
            "learning_progress": null,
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
                        let total_catalog_count = crate::catalog_registry::all_items().len()
                            + crate::bounty::all_exam_shop_items().len();
                        let payload = json!({
                            "authenticated": false,
                            "server_time_ms": ts,
                            "total_catalog_count": total_catalog_count,
                            "maintenance_mode": effective_maint.enabled,
                            "maintenance_message": effective_maint.reason,
                            "maintenance": effective_maint.to_public_json(),
                            "broadcasts": broadcasts,
                            "user": null,
                            "wallet": null,
                            "inventory": null,
                            "equipped": null,
                            "preferences": null,
                            "learning_progress": null,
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
                async move { build_user_bootstrap_payload(&st, &db_i, &u).await }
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
