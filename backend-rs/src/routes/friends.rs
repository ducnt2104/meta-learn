//! Phase 4 Social Ecosystem: Friendships, Accent-Insensitive User Discovery & Real Presence.
//!
//! Stored cleanly in consolidated `social_inbox` (`doc_kind: "friendship"`, `_id: "friendship:<pair_key>"`)
//! with unique partial index on `(doc_kind, pair_key)` to prevent duplicate friend records.

use crate::auth::AuthUser;
use crate::db_collections::ConsolidatedDbExt;
use crate::error::{AppError, AppResult};
use crate::matching::normalize_vn;
use crate::models::{now_iso, NotificationItem, NotificationKind, User};
use crate::models_v3::UserWalletDoc;
use crate::realtime::RealtimeEvent;
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use mongodb::Database;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FriendshipDoc {
    pub id: String,
    pub pair_key: String,
    pub requester_id: String,
    pub addressee_id: String,
    /// `"pending" | "accepted" | "blocked"`
    pub status: String,
    #[serde(default)]
    pub blocked_by: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub created_at_ms: i64,
}

pub fn make_pair_key(a: &str, b: &str) -> String {
    let a = a.trim();
    let b = b.trim();
    if a <= b {
        format!("{a}:{b}")
    } else {
        format!("{b}:{a}")
    }
}

/// Returns the viewer-relative friendship status with `target_id`:
/// `"self" | "none" | "pending_sent" | "pending_received" | "accepted" | "blocked"`
pub async fn get_friendship_relation(
    db: &Database,
    viewer_id: &str,
    target_id: &str,
) -> (String, Option<String>) {
    if viewer_id == target_id {
        return ("self".to_string(), None);
    }
    let pk = make_pair_key(viewer_id, target_id);
    let hit = db
        .col::<FriendshipDoc>("friendships")
        .find_one(doc! { "pair_key": &pk })
        .await
        .ok()
        .flatten();
    let Some(doc) = hit else {
        return ("none".to_string(), None);
    };
    let rel = match doc.status.as_str() {
        "accepted" => "accepted",
        "blocked" => "blocked",
        "pending" => {
            if doc.requester_id == viewer_id {
                "pending_sent"
            } else {
                "pending_received"
            }
        }
        _ => "none",
    };
    (rel.to_string(), Some(doc.id))
}

async fn load_users_and_wallets_map(
    db: &Database,
    ids: &[String],
) -> AppResult<(HashMap<String, User>, HashMap<String, UserWalletDoc>)> {
    if ids.is_empty() {
        return Ok((HashMap::new(), HashMap::new()));
    }
    let unique: Vec<String> = ids
        .iter()
        .cloned()
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let (users, wallets) = tokio::try_join!(
        async {
            db.col::<User>("users")
                .find(doc! { "id": { "$in": &unique } })
                .await?
                .try_collect::<Vec<_>>()
                .await
                .map_err(AppError::from)
        },
        async {
            db.col::<UserWalletDoc>("user_wallets")
                .find(doc! { "user_id": { "$in": &unique } })
                .await?
                .try_collect::<Vec<_>>()
                .await
                .map_err(AppError::from)
        }
    )?;
    let u_map = users.into_iter().map(|u| (u.id.clone(), u)).collect();
    let w_map = wallets.into_iter().map(|w| (w.user_id.clone(), w)).collect();
    Ok((u_map, w_map))
}

pub fn presence_label_vi(activity: &str) -> &'static str {
    match activity {
        "in_exam" => "Đang làm đề thi",
        "pomodoro" => "Đang học Pomodoro",
        "online" => "Đang online",
        _ => "Ngoại tuyến",
    }
}

fn format_friend_card(
    state: &AppState,
    user: &User,
    wallet: Option<&UserWalletDoc>,
    friendship_id: Option<&str>,
    status: &str,
) -> serde_json::Value {
    let activity = state.realtime.get_activity(&user.id);
    let online = activity != "offline";
    let exp = wallet.map(|w| w.exp).unwrap_or(0);
    let lvl = crate::routes::profile_radar::compute_rpg_level(exp);
    json!({
        "id": user.id,
        "user_id": user.id,
        "friendship_id": friendship_id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "grade_level": user.grade_level,
        "school_name": user.school_name,
        "online": online,
        "presence_status": activity,
        "presence_label": presence_label_vi(&activity),
        "friendship_status": status,
        "level": lvl.level,
        "daily_streak": wallet.map(|w| w.daily_streak).unwrap_or(0),
        "elo_rating": wallet.map(|w| w.elo_rating).unwrap_or(1000),
        "equipped": wallet.map(|w| &w.equipped),
    })
}

async fn push_social_notification(
    state: &AppState,
    db: &Database,
    user_id: &str,
    _kind: &str,
    title: &str,
    body: &str,
    link: &str,
) {
    let notif = NotificationItem {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        kind: NotificationKind::CommunityInvite,
        title: title.to_string(),
        body: body.to_string(),
        link: Some(link.to_string()),
        is_read: false,
        created_at: now_iso(),
    };
    let _ = db
        .col::<NotificationItem>("notifications")
        .insert_one(&notif)
        .await;
    state.realtime.push_user(
        user_id,
        RealtimeEvent::new(
            "notification:new",
            None,
            serde_json::to_value(&notif).unwrap_or_else(|_| json!({ "title": title })),
        ),
    );
}

/// `GET /api/friends` — List caller's accepted friends with real presence & equipped cosmetics.
pub async fn list_friends(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let docs = db
        .col::<FriendshipDoc>("friendships")
        .find(doc! {
            "status": "accepted",
            "$or": [
                { "requester_id": &auth.user.id },
                { "addressee_id": &auth.user.id }
            ]
        })
        .sort(doc! { "created_at_ms": -1 })
        .limit(200)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let other_ids: Vec<String> = docs
        .iter()
        .map(|d| {
            if d.requester_id == auth.user.id {
                d.addressee_id.clone()
            } else {
                d.requester_id.clone()
            }
        })
        .collect();

    let (u_map, w_map) = load_users_and_wallets_map(&db, &other_ids).await?;
    let mut friends: Vec<serde_json::Value> = Vec::with_capacity(docs.len());
    for d in &docs {
        let oid = if d.requester_id == auth.user.id {
            &d.addressee_id
        } else {
            &d.requester_id
        };
        if let Some(u) = u_map.get(oid) {
            friends.push(format_friend_card(
                &state,
                u,
                w_map.get(oid),
                Some(&d.id),
                "accepted",
            ));
        }
    }
    // Online friends first
    friends.sort_by(|a, b| {
        let ao = a.get("online").and_then(|v| v.as_bool()).unwrap_or(false);
        let bo = b.get("online").and_then(|v| v.as_bool()).unwrap_or(false);
        bo.cmp(&ao)
    });

    let online_count = friends
        .iter()
        .filter(|f| f.get("online").and_then(|v| v.as_bool()).unwrap_or(false))
        .count();

    Ok(Json(json!({
        "friends": friends,
        "total": friends.len(),
        "online_count": online_count,
    })))
}

/// `GET /api/friends/requests` — Incoming & outgoing friend requests + blocked users.
pub async fn list_friend_requests(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let docs = db
        .col::<FriendshipDoc>("friendships")
        .find(doc! {
            "status": { "$in": ["pending", "blocked"] },
            "$or": [
                { "requester_id": &auth.user.id },
                { "addressee_id": &auth.user.id }
            ]
        })
        .sort(doc! { "created_at_ms": -1 })
        .limit(200)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let other_ids: Vec<String> = docs
        .iter()
        .map(|d| {
            if d.requester_id == auth.user.id {
                d.addressee_id.clone()
            } else {
                d.requester_id.clone()
            }
        })
        .collect();
    let (u_map, w_map) = load_users_and_wallets_map(&db, &other_ids).await?;

    let mut incoming = Vec::new();
    let mut outgoing = Vec::new();
    let mut blocked = Vec::new();

    for d in &docs {
        let oid = if d.requester_id == auth.user.id {
            &d.addressee_id
        } else {
            &d.requester_id
        };
        let Some(u) = u_map.get(oid) else { continue };
        if d.status == "pending" && d.addressee_id == auth.user.id {
            incoming.push(format_friend_card(
                &state,
                u,
                w_map.get(oid),
                Some(&d.id),
                "pending_received",
            ));
        } else if d.status == "pending" && d.requester_id == auth.user.id {
            outgoing.push(format_friend_card(
                &state,
                u,
                w_map.get(oid),
                Some(&d.id),
                "pending_sent",
            ));
        } else if d.status == "blocked" && d.blocked_by.as_deref() == Some(auth.user.id.as_str()) {
            blocked.push(format_friend_card(
                &state,
                u,
                w_map.get(oid),
                Some(&d.id),
                "blocked",
            ));
        }
    }

    Ok(Json(json!({
        "incoming": incoming,
        "outgoing": outgoing,
        "blocked": blocked,
        "incoming_count": incoming.len(),
    })))
}

#[derive(Deserialize)]
pub struct FriendSearchQuery {
    #[serde(default)]
    pub q: String,
    #[serde(default)]
    pub limit: Option<usize>,
}

/// `GET /api/friends/search?q=` — Vietnamese accent-insensitive user discovery by name or `@username`.
pub async fn search_friends(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<FriendSearchQuery>,
) -> AppResult<Json<serde_json::Value>> {
    let raw_q = query.q.trim().trim_start_matches('@');
    let norm_q = normalize_vn(raw_q);
    let limit = query.limit.unwrap_or(20).clamp(1, 40);

    let db = state.db.get().await?;
    let all_active = db
        .col::<User>("users")
        .find(doc! { "is_active": true, "id": { "$ne": &auth.user.id } })
        .limit(400)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let matched: Vec<User> = all_active
        .into_iter()
        .filter(|u| {
            if norm_q.is_empty() {
                return true;
            }
            let uname = normalize_vn(&u.username);
            let fname = normalize_vn(&u.full_name);
            let school = u
                .school_name
                .as_deref()
                .map(normalize_vn)
                .unwrap_or_default();
            uname.contains(&norm_q) || fname.contains(&norm_q) || school.contains(&norm_q)
        })
        .take(limit)
        .collect();

    let ids: Vec<String> = matched.iter().map(|u| u.id.clone()).collect();
    let (_, w_map) = load_users_and_wallets_map(&db, &ids).await?;

    let pair_keys: Vec<String> = ids
        .iter()
        .map(|oid| make_pair_key(&auth.user.id, oid))
        .collect();
    let rel_docs = if pair_keys.is_empty() {
        Vec::new()
    } else {
        db.col::<FriendshipDoc>("friendships")
            .find(doc! { "pair_key": { "$in": &pair_keys } })
            .await?
            .try_collect::<Vec<_>>()
            .await
            .unwrap_or_default()
    };
    let rel_map: HashMap<String, FriendshipDoc> = rel_docs
        .into_iter()
        .map(|d| (d.pair_key.clone(), d))
        .collect();

    let mut users_out = Vec::with_capacity(matched.len());
    for u in &matched {
        let pk = make_pair_key(&auth.user.id, &u.id);
        let (status, fid) = match rel_map.get(&pk) {
            None => ("none", None),
            Some(d) => match d.status.as_str() {
                "accepted" => ("accepted", Some(d.id.as_str())),
                "blocked" => ("blocked", Some(d.id.as_str())),
                "pending" if d.requester_id == auth.user.id => ("pending_sent", Some(d.id.as_str())),
                "pending" => ("pending_received", Some(d.id.as_str())),
                _ => ("none", Some(d.id.as_str())),
            },
        };
        users_out.push(format_friend_card(&state, u, w_map.get(&u.id), fid, status));
    }

    Ok(Json(json!({ "users": users_out, "total": users_out.len() })))
}

#[derive(Deserialize)]
pub struct SendFriendRequestBody {
    #[serde(default)]
    pub target_user_id: Option<String>,
    #[serde(default)]
    pub username: Option<String>,
}

/// `POST /api/friends/request` — Send a friend request (or auto-accept if target already requested).
pub async fn send_friend_request(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<SendFriendRequestBody>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let target = if let Some(tid) = req.target_user_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        db.col::<User>("users")
            .find_one(doc! { "id": tid, "is_active": true })
            .await?
    } else if let Some(uname) = req.username.as_deref().map(|s| s.trim().trim_start_matches('@')).filter(|s| !s.is_empty()) {
        db.col::<User>("users")
            .find_one(doc! { "username": uname.to_ascii_lowercase(), "is_active": true })
            .await?
    } else {
        return Err(AppError::validation("TARGET_REQUIRED", "Vui lòng chọn người dùng cần kết bạn."));
    }
    .ok_or_else(|| AppError::not_found("Không tìm thấy tài khoản này."))?;

    if target.id == auth.user.id {
        return Err(AppError::validation("SELF_FRIEND", "Bạn không thể tự kết bạn với chính mình."));
    }

    let pk = make_pair_key(&auth.user.id, &target.id);
    let col = db.col::<FriendshipDoc>("friendships");
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    if let Some(existing) = col.find_one(doc! { "pair_key": &pk }).await? {
        match existing.status.as_str() {
            "accepted" => {
                return Ok(Json(json!({
                    "ok": true,
                    "status": "accepted",
                    "friendship_id": existing.id,
                    "message": "Hai bạn đã là bạn bè."
                })));
            }
            "blocked" => {
                return Err(AppError::forbidden("FRIEND_BLOCKED", "Không thể gửi lời mời kết bạn tới người dùng này."));
            }
            "pending" if existing.requester_id == auth.user.id => {
                return Ok(Json(json!({
                    "ok": true,
                    "status": "pending_sent",
                    "friendship_id": existing.id,
                    "message": "Bạn đã gửi lời mời kết bạn trước đó."
                })));
            }
            "pending" => {
                // Reciprocal request -> auto-accept cleanly!
                col.update_one(
                    doc! { "pair_key": &pk },
                    doc! { "$set": { "status": "accepted", "updated_at": &now } },
                )
                .await?;
                push_social_notification(
                    &state,
                    &db,
                    &target.id,
                    "friend_accepted",
                    "Kết bạn thành công!",
                    &format!("{} đã trở thành bạn bè với bạn.", auth.user.full_name),
                    &format!("/u/{}", auth.user.username),
                )
                .await;
                return Ok(Json(json!({
                    "ok": true,
                    "status": "accepted",
                    "friendship_id": existing.id,
                    "message": format!("Đã kết bạn với {}!", target.full_name)
                })));
            }
            _ => {}
        }
    }

    let doc = FriendshipDoc {
        id: Uuid::new_v4().to_string(),
        pair_key: pk,
        requester_id: auth.user.id.clone(),
        addressee_id: target.id.clone(),
        status: "pending".to_string(),
        blocked_by: None,
        created_at: now.clone(),
        updated_at: now,
        created_at_ms: now_ms,
    };
    col.insert_one(&doc).await.map_err(|e| {
        AppError::db_op_full("/api/friends/request", "friendships", "insert_one", e)
    })?;

    push_social_notification(
        &state,
        &db,
        &target.id,
        "friend_request",
        "Lời mời kết bạn mới",
        &format!("{} (@{}) muốn kết bạn với bạn.", auth.user.full_name, auth.user.username),
        "/community?tab=requests",
    )
    .await;
    state.realtime.push_user(
        &target.id,
        RealtimeEvent::new(
            "community:request_created",
            None,
            json!({ "kind": "friend_request", "from_user_id": auth.user.id, "from_name": auth.user.full_name }),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "status": "pending_sent",
        "friendship_id": doc.id,
        "message": format!("Đã gửi lời mời kết bạn tới {}.", target.full_name)
    })))
}

#[derive(Deserialize)]
pub struct RespondFriendBody {
    /// `"accept" | "reject" | "cancel"`
    pub action: String,
}

/// `POST /api/friends/{id}/respond` — Accept, reject, or cancel a pending friend request.
pub async fn respond_friend_request(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(friendship_id): Path<String>,
    Json(req): Json<RespondFriendBody>,
) -> AppResult<Json<serde_json::Value>> {
    let action = req.action.trim().to_ascii_lowercase();
    if !matches!(action.as_str(), "accept" | "reject" | "cancel") {
        return Err(AppError::validation("INVALID_ACTION", "Hành động phải là accept, reject hoặc cancel."));
    }
    let db = state.db.get().await?;
    let col = db.col::<FriendshipDoc>("friendships");
    let fid = friendship_id.trim();
    let existing = col
        .find_one(doc! {
            "$or": [
                { "id": fid },
                { "pair_key": make_pair_key(&auth.user.id, fid) }
            ]
        })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lời mời kết bạn."))?;

    if existing.status != "pending" {
        return Err(AppError::validation("NOT_PENDING", "Lời mời kết bạn này đã được xử lý trước đó."));
    }

    if action == "cancel" {
        if existing.requester_id != auth.user.id {
            return Err(AppError::forbidden("FORBIDDEN", "Bạn không có quyền hủy lời mời này."));
        }
        col.delete_one(doc! { "pair_key": &existing.pair_key }).await?;
        return Ok(Json(json!({ "ok": true, "status": "none", "message": "Đã hủy lời mời kết bạn." })));
    }

    if existing.addressee_id != auth.user.id {
        return Err(AppError::forbidden("FORBIDDEN", "Chỉ người nhận mới có thể chấp nhận hoặc từ chối."));
    }

    if action == "reject" {
        col.delete_one(doc! { "pair_key": &existing.pair_key }).await?;
        return Ok(Json(json!({ "ok": true, "status": "none", "message": "Đã từ chối lời mời kết bạn." })));
    }

    // Accept
    col.update_one(
        doc! { "pair_key": &existing.pair_key },
        doc! { "$set": { "status": "accepted", "updated_at": now_iso() } },
    )
    .await?;

    push_social_notification(
        &state,
        &db,
        &existing.requester_id,
        "friend_accepted",
        "Lời mời kết bạn được chấp nhận",
        &format!("{} đã chấp nhận lời mời kết bạn của bạn!", auth.user.full_name),
        &format!("/u/{}", auth.user.username),
    )
    .await;
    state.realtime.push_user(
        &existing.requester_id,
        RealtimeEvent::new(
            "community:request_updated",
            None,
            json!({ "kind": "friend_accepted", "user_id": auth.user.id }),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "status": "accepted",
        "friendship_id": existing.id,
        "message": "Đã chấp nhận kết bạn!"
    })))
}

/// `DELETE /api/friends/{user_id}` — Unfriend a user.
pub async fn unfriend_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_user_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let pk = make_pair_key(&auth.user.id, target_user_id.trim());
    db.col::<FriendshipDoc>("friendships")
        .delete_one(doc! { "pair_key": &pk, "status": { "$in": ["accepted", "pending"] } })
        .await?;
    Ok(Json(json!({ "ok": true, "status": "none", "message": "Đã hủy kết bạn." })))
}

#[derive(Deserialize)]
pub struct BlockUserBody {
    pub target_user_id: String,
}

/// `POST /api/friends/block` — Block a user cleanly (prevents DM & friend requests).
pub async fn block_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BlockUserBody>,
) -> AppResult<Json<serde_json::Value>> {
    let target_id = req.target_user_id.trim();
    if target_id.is_empty() || target_id == auth.user.id {
        return Err(AppError::validation("INVALID_TARGET", "Không thể tự chặn chính mình."));
    }
    let db = state.db.get().await?;
    let pk = make_pair_key(&auth.user.id, target_id);
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let col = db.col::<FriendshipDoc>("friendships");
    if col.find_one(doc! { "pair_key": &pk }).await?.is_some() {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! { "$set": { "status": "blocked", "blocked_by": &auth.user.id, "updated_at": &now } },
        )
        .await?;
    } else {
        let doc = FriendshipDoc {
            id: Uuid::new_v4().to_string(),
            pair_key: pk,
            requester_id: auth.user.id.clone(),
            addressee_id: target_id.to_string(),
            status: "blocked".to_string(),
            blocked_by: Some(auth.user.id.clone()),
            created_at: now.clone(),
            updated_at: now,
            created_at_ms: now_ms,
        };
        col.insert_one(&doc).await?;
    }
    Ok(Json(json!({ "ok": true, "status": "blocked", "message": "Đã chặn người dùng này." })))
}

/// `DELETE /api/friends/block/{user_id}` — Unblock a previously blocked user.
pub async fn unblock_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_user_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let pk = make_pair_key(&auth.user.id, target_user_id.trim());
    db.col::<FriendshipDoc>("friendships")
        .delete_one(doc! { "pair_key": &pk, "status": "blocked", "blocked_by": &auth.user.id })
        .await?;
    Ok(Json(json!({ "ok": true, "status": "none", "message": "Đã bỏ chặn người dùng." })))
}
