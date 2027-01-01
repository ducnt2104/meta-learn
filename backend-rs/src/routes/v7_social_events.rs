//! MetaLearn AI v7.0 Hyper-Upgrade Social, Events/Minigames, Multi-Leaderboard Hub,
//! Teacher Badge Studio, Class/Community Funds & Chat Skins, Real-Time Presence &
//! Admin Online Inspector + Room Moderation Routes.

use crate::auth::{AuthUser, OptionalAuthUser};
use crate::catalog_registry;
use crate::db_collections::ConsolidatedDbExt;
use crate::economy_tx::{
    build_wallet_ws_patch, get_wallet_hot, run_mlc_transaction_cached, MlcTxSpec,
};
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, Classroom, Role, User};
use crate::models_v3::{
    AdminAuditLogDoc, BossRaidAttackerEntry, BossRaidDoc, ChatChannelDoc, FriendAffinityDoc,
    GroupFundBuff, GroupFundDoc, GroupFundLedgerEntry, PrivateGroupDoc, TeacherCustomBadgeDoc,
    UserEventProgressDoc, UserWalletDoc,
};
use crate::realtime::{PresenceSession, RealtimeEvent};
use crate::routes::chat::sanitize_chat_xss;
use crate::routes::classroom::rank_effect_tier_for_rank;
use crate::routes::economy::today_utc7;
use crate::routes::friends::{make_pair_key, FriendshipDoc};
use crate::routes::quests::current_utc7_periods;
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, to_bson};
use mongodb::Database;
use rand::Rng;
use serde::Deserialize;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

/// Strict XSS sanitizer for short user-provided labels (nicknames, badges, fund notes, presence labels).
/// Strips HTML tags, dangerous schemes, and control characters cleanly.
pub fn sanitize_strict_label(raw: &str, max_chars: usize) -> String {
    let mut s = sanitize_chat_xss(raw);
    // Remove any remaining angle brackets to completely neutralize HTML/script tags in plain-text labels
    s = s.replace('<', "").replace('>', "");
    s.trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(max_chars)
        .collect::<String>()
        .trim()
        .to_string()
}

fn sanitize_hex_color(raw: &str, fallback: &str) -> String {
    let t = raw.trim();
    if (t.len() == 4 || t.len() == 7 || t.len() == 9)
        && t.starts_with('#')
        && t[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        t.to_string()
    } else {
        fallback.to_string()
    }
}

// =========================================================================
// 1. MULTI-LEADERBOARD HUB (/api/leaderboards/hub)
// =========================================================================

#[derive(Deserialize, Default)]
pub struct LeaderboardHubQuery {
    /// `"study" | "exam" | "streak" | "collection" | "event" | "affinity"`
    pub category: Option<String>,
    /// `"public" | "class"`
    pub scope: Option<String>,
    pub class_id: Option<String>,
}

/// `GET /api/leaderboards/hub` — Multi-category live leaderboard with Singleflight + SWR + ETag 304.
pub async fn get_leaderboards_hub(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: axum::http::HeaderMap,
    Query(q): Query<LeaderboardHubQuery>,
) -> AppResult<axum::response::Response> {
    let category = match q
        .category
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .as_deref()
    {
        Some("exam") => "exam",
        Some("streak") => "streak",
        Some("collection") => "collection",
        Some("event") => "event",
        Some("affinity") => "affinity",
        _ => "study",
    };
    let scope = match q
        .scope
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .as_deref()
    {
        Some("class") => "class",
        _ => "public",
    };
    let class_filter = q
        .class_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let db = state.db.get().await?;
    let cache_key = format!(
        "hub:{category}:{scope}:{}",
        class_filter.as_deref().unwrap_or("all")
    );

    let db_lb = db.clone();
    let class_filter_c = class_filter.clone();
    let (base_payload, cache_outcome) = state
        .cache
        .get_or_load_coalesced(
            &state.cache.leaderboards_hub_cache,
            cache_key,
            move || async move {
                build_leaderboards_hub_payload(&db_lb, category, scope, class_filter_c.as_deref())
                    .await
            },
        )
        .await
        .map_err(|_| AppError::internal("Không thể tải bảng xếp hạng trung tâm."))?;

    let caller_id = opt_auth.0.as_ref().map(|u| u.id.as_str());
    let mut resp = base_payload;
    let mut my_rank: Option<usize> = None;
    let mut my_entry: Option<serde_json::Value> = None;
    if let Some(cid) = caller_id {
        if let Some(arr) = resp.get_mut("entries").and_then(|v| v.as_array_mut()) {
            for item in arr.iter_mut() {
                let is_me = item.get("user_id").and_then(|v| v.as_str()) == Some(cid);
                if let Some(obj) = item.as_object_mut() {
                    obj.insert("is_me".to_string(), json!(is_me));
                }
                if is_me {
                    my_rank = item.get("rank").and_then(|v| v.as_u64()).map(|r| r as usize);
                    my_entry = Some(item.clone());
                }
            }
        }
    }
    if let Some(obj) = resp.as_object_mut() {
        obj.insert("my_rank".to_string(), json!(my_rank));
        obj.insert("my_entry".to_string(), json!(my_entry));
    }
    let policy = if caller_id.is_some() {
        crate::http_cache::CachePolicy::PRIVATE_REVALIDATE
    } else {
        crate::http_cache::CachePolicy::PUBLIC_FAST
    };
    Ok(crate::http_cache::json_response_with_etag(
        &headers,
        &resp,
        policy,
        Some(cache_outcome.header_str()),
    ))
}

/// Pure DB builder for Multi-Category Leaderboards Hub (reused by both HTTP handler & startup cache warmer).
pub async fn build_leaderboards_hub_payload(
    db: &Database,
    category: &str,
    scope: &str,
    class_filter: Option<&str>,
) -> AppResult<serde_json::Value> {
    let allowed_uids: Option<Vec<String>> = if scope == "class" {
        if let Some(cid) = class_filter {
            crate::cpu_guard::measure_db(
                db.col::<Classroom>("classes").find_one(doc! { "id": cid }),
            )
            .await?
            .map(|c| c.student_ids)
        } else {
            None
        }
    } else {
        None
    };

    let mut entries: Vec<serde_json::Value> = Vec::new();
    let period_label: &str;

    if category == "affinity" {
            period_label = "Top Cặp Đôi & Tri Kỷ Gắn Kết";
            let aff_docs = db
                .col::<FriendAffinityDoc>("friend_affinities")
                .find(doc! { "affinity_points": { "$gt": 0_i64 } })
                .sort(doc! { "affinity_points": -1 })
                .limit(30)
                .await?
                .try_collect::<Vec<_>>()
                .await?;
            let mut uids = Vec::new();
            for a in &aff_docs {
                uids.push(a.user_a.clone());
                uids.push(a.user_b.clone());
            }
            let unique: Vec<String> = uids.into_iter().collect::<HashSet<_>>().into_iter().collect();
            let (users, wallets) = if unique.is_empty() {
                (Vec::new(), Vec::new())
            } else {
                tokio::try_join!(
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
                )?
            };
            let u_map: HashMap<String, User> = users.into_iter().map(|u| (u.id.clone(), u)).collect();
            let w_map: HashMap<String, UserWalletDoc> =
                wallets.into_iter().map(|w| (w.user_id.clone(), w)).collect();

            for (idx, a) in aff_docs.into_iter().enumerate() {
                let rank = idx + 1;
                let ua = u_map.get(&a.user_a);
                let ub = u_map.get(&a.user_b);
                let (Some(ua), Some(ub)) = (ua, ub) else {
                    continue;
                };
                let wa = w_map.get(&a.user_a);
                let display_a = if ua.full_name.trim().is_empty() {
                    ua.username.clone()
                } else {
                    ua.full_name.clone()
                };
                let display_b = if ub.full_name.trim().is_empty() {
                    ub.username.clone()
                } else {
                    ub.full_name.clone()
                };
                entries.push(json!({
                    "rank": rank,
                    "user_id": ua.id,
                    "username": ua.username,
                    "display_name": display_a,
                    "full_name": display_a,
                    "partner_user_id": ub.id,
                    "partner_name": display_b,
                    "score": a.affinity_points,
                    "xp": wa.map(|w| w.exp).unwrap_or(0),
                    "exp": wa.map(|w| w.exp).unwrap_or(0),
                    "mlc": wa.map(|w| w.balance.max(0)).unwrap_or(0),
                    "daily_streak": wa.map(|w| w.daily_streak).unwrap_or(0),
                    "collection_percent": 0.0_f64,
                    "count": a.affinity_points,
                    "is_me": false,
                    "metric_label": "điểm gắn kết",
                    "secondary_metric": a.relationship.as_deref().unwrap_or("Tri kỷ học tập"),
                    "rank_effect_tier": rank_effect_tier_for_rank(rank),
                    "equipped": wa.map(|w| json!({
                        "avatar": w.equipped.avatar,
                        "avatar_frame": w.equipped.avatar_frame,
                        "title": w.equipped.title,
                        "custom_avatar_url": w.equipped.custom_avatar_url,
                    })),
                }));
            }
        } else if category == "event" {
            period_label = "Top Chiến Binh Săn Boss & Sự Kiện";
            let now_ms = chrono::Utc::now().timestamp_millis();
            let (_, week_key, _, _) = current_utc7_periods(now_ms);
            let boss_opt = db
                .col::<BossRaidDoc>("boss_raids")
                .find_one(doc! { "week_key": &week_key })
                .await?;
            let mut attackers: Vec<BossRaidAttackerEntry> = boss_opt
                .map(|b| b.attackers.into_values().collect())
                .unwrap_or_default();
            attackers.sort_by(|a, b| b.damage.cmp(&a.damage));
            for (idx, atk) in attackers.into_iter().take(30).enumerate() {
                let rank = idx + 1;
                let display = if atk.display_name.trim().is_empty() {
                    atk.username.clone()
                } else {
                    atk.display_name.clone()
                };
                entries.push(json!({
                    "rank": rank,
                    "user_id": atk.user_id,
                    "username": atk.username,
                    "display_name": display,
                    "full_name": display,
                    "score": atk.damage,
                    "xp": 0_u64,
                    "exp": 0_u64,
                    "mlc": 0_i64,
                    "daily_streak": 0_u32,
                    "collection_percent": 0.0_f64,
                    "count": atk.attacks,
                    "is_me": false,
                    "metric_label": "sát thương Boss",
                    "secondary_metric": format!("{} đòn tấn công", atk.attacks),
                    "rank_effect_tier": rank_effect_tier_for_rank(rank),
                    "equipped": null,
                }));
            }
        } else {
            let wallet_filter = match &allowed_uids {
                Some(ids) => doc! { "user_id": { "$in": ids } },
                None => doc! {},
            };
            let (sort_doc, label) = match category {
                "exam" => (doc! { "elo_rating": -1, "duel_wins": -1, "exp": -1 }, "BXH Học Thuật & Luyện Thi"),
                "streak" => (doc! { "daily_streak": -1, "exp": -1 }, "BXH Chuỗi Học Tập Bền Bỉ"),
                "collection" => (doc! { "exp": -1 }, "BXH Bộ Sưu Tập Vật Phẩm"),
                _ => (doc! { "exp": -1, "daily_streak": -1 }, "BXH Học Tập Toàn Hệ Thống"),
            };
            period_label = label;

            let mut wallets = db
                .col::<UserWalletDoc>("user_wallets")
                .find(wallet_filter)
                .sort(sort_doc)
                .limit(120)
                .await?
                .try_collect::<Vec<_>>()
                .await?;

            if category == "collection" {
                wallets.sort_by(|a, b| {
                    b.inventory
                        .len()
                        .max(b.owned_items.len())
                        .cmp(&a.inventory.len().max(a.owned_items.len()))
                        .then_with(|| b.exp.cmp(&a.exp))
                });
            }

            let uids: Vec<String> = wallets.iter().take(50).map(|w| w.user_id.clone()).collect();
            let users = if uids.is_empty() {
                Vec::new()
            } else {
                db.col::<User>("users")
                    .find(doc! { "id": { "$in": &uids }, "is_active": true })
                    .await?
                    .try_collect::<Vec<_>>()
                    .await?
            };
            let u_map: HashMap<String, User> = users.into_iter().map(|u| (u.id.clone(), u)).collect();
            let total_catalog = catalog_registry::all_items().len().max(1);

            let mut rank = 0usize;
            for w in wallets.into_iter().take(50) {
                let Some(u) = u_map.get(&w.user_id) else {
                    continue;
                };
                rank += 1;
                let owned_cnt = w.inventory.len().max(w.owned_items.len());
                let coll_pct = ((owned_cnt as f64 / total_catalog as f64) * 1000.0).round() / 10.0;
                let (score, metric_label, secondary) = match category {
                    "exam" => (
                        w.elo_rating as u64,
                        "ELO học thuật",
                        format!("{} trận thắng · {} EXP", w.duel_wins, w.exp),
                    ),
                    "streak" => (
                        w.daily_streak as u64,
                        "ngày liên tiếp",
                        format!("{} EXP tích lũy", w.exp),
                    ),
                    "collection" => (
                        owned_cnt as u64,
                        "vật phẩm",
                        format!("{coll_pct:.1}% bộ sưu tập"),
                    ),
                    _ => (
                        w.exp,
                        "EXP học tập",
                        format!("Chuỗi {} ngày", w.daily_streak),
                    ),
                };
                let display = if u.full_name.trim().is_empty() {
                    u.username.clone()
                } else {
                    u.full_name.clone()
                };
                entries.push(json!({
                    "rank": rank,
                    "user_id": u.id,
                    "username": u.username,
                    "display_name": display,
                    "full_name": display,
                    "class_name": u.school_name,
                    "score": score,
                    "xp": w.exp,
                    "exp": w.exp,
                    "mlc": w.balance.max(0),
                    "elo_rating": w.elo_rating,
                    "duel_wins": w.duel_wins,
                    "count": owned_cnt,
                    "is_me": false,
                    "metric_label": metric_label,
                    "secondary_metric": secondary,
                    "daily_streak": w.daily_streak,
                    "collection_percent": if coll_pct.is_finite() { coll_pct } else { 0.0_f64 },
                    "rank_effect_tier": rank_effect_tier_for_rank(rank),
                    "equipped": {
                        "avatar": w.equipped.avatar,
                        "avatar_frame": w.equipped.avatar_frame,
                        "title": w.equipped.title,
                        "custom_avatar_url": w.equipped.custom_avatar_url,
                    },
                }));
                if rank >= 30 {
                    break;
                }
            }
        }

    let total_participants = entries.len();
    Ok(json!({
        "category": category,
        "scope": scope,
        "period_label": period_label,
        "entries": entries,
        "total_participants": total_participants,
    }))
}

// =========================================================================
// 2. TEACHER BADGE STUDIO (/api/teacher/badges)
// =========================================================================

#[derive(Deserialize)]
pub struct CreateTeacherBadgeRequest {
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_badge_shape")]
    pub shape: String,
    #[serde(default = "default_badge_icon")]
    pub icon: String,
    #[serde(default)]
    pub gradient_from: String,
    #[serde(default)]
    pub gradient_to: String,
    #[serde(default = "default_badge_border")]
    pub border_style: String,
}

fn default_badge_shape() -> String {
    "shield".to_string()
}
fn default_badge_icon() -> String {
    "trophy".to_string()
}
fn default_badge_border() -> String {
    "glow".to_string()
}

/// `GET /api/teacher/badges` — Lists custom badges designed by the teacher (or all for Admin).
pub async fn list_teacher_badges(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let filter = if auth.user.role.is_admin() {
        doc! {}
    } else {
        doc! { "created_by": &auth.user.id }
    };
    let items = db
        .col::<TeacherCustomBadgeDoc>("teacher_badges")
        .find(filter)
        .sort(doc! { "created_at_ms": -1 })
        .limit(100)
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    Ok(Json(json!({ "items": items, "badges": items })))
}

/// `POST /api/teacher/badges` — Creates a custom teacher badge with strict XSS sanitization.
pub async fn create_teacher_badge(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateTeacherBadgeRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    let name = sanitize_strict_label(&req.name, 60);
    if name.len() < 2 {
        return Err(AppError::validation(
            "INVALID_BADGE_NAME",
            "Tên phù hiệu cần tối thiểu 2 ký tự hợp lệ.",
        ));
    }
    let description = sanitize_strict_label(&req.description, 200);
    let shape = match req.shape.trim().to_ascii_lowercase().as_str() {
        "star" => "star",
        "hexagon" => "hexagon",
        "crown" => "crown",
        "medal" => "medal",
        _ => "shield",
    }
    .to_string();
    let border_style = match req.border_style.trim().to_ascii_lowercase().as_str() {
        "solid" => "solid",
        "shimmer" => "shimmer",
        "rainbow" => "rainbow",
        "pulse" => "pulse",
        _ => "glow",
    }
    .to_string();
    let icon = sanitize_strict_label(&req.icon, 24);
    let gradient_from = sanitize_hex_color(&req.gradient_from, "#6366F1");
    let gradient_to = sanitize_hex_color(&req.gradient_to, "#A855F7");

    let badge = TeacherCustomBadgeDoc {
        id: Uuid::new_v4().to_string(),
        name,
        description,
        shape,
        icon: if icon.is_empty() { "trophy".to_string() } else { icon },
        gradient_from,
        gradient_to,
        border_style,
        created_by: auth.user.id.clone(),
        creator_name: auth.user.full_name.clone(),
        created_at: now_iso(),
        created_at_ms: chrono::Utc::now().timestamp_millis(),
    };

    let db = state.db.get().await?;
    db.col::<TeacherCustomBadgeDoc>("teacher_badges")
        .insert_one(&badge)
        .await?;

    Ok(Json(json!({ "ok": true, "badge": badge })))
}

/// `DELETE /api/teacher/badges/{id}` — Deletes a custom teacher badge (owner or Admin).
pub async fn delete_teacher_badge(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(badge_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let filter = if auth.user.role.is_admin() {
        doc! { "id": badge_id.trim() }
    } else {
        doc! { "id": badge_id.trim(), "created_by": &auth.user.id }
    };
    let res = db
        .col::<TeacherCustomBadgeDoc>("teacher_badges")
        .delete_one(filter)
        .await?;
    if res.deleted_count == 0 {
        return Err(AppError::not_found("Không tìm thấy phù hiệu này hoặc bạn không có quyền xóa."));
    }
    Ok(Json(json!({ "ok": true })))
}

// =========================================================================
// 3. EVENTS & MINIGAMES (SPEED BLITZ, CO-OP BOSS RAID, STREAK SURVIVAL)
// =========================================================================

const SPEED_BLITZ_MAX_DAILY: u32 = 5;
const BOSS_RAID_MAX_DAILY: u32 = 8;
const BOSS_MAX_HP: i64 = 100_000;

async fn get_or_init_event_progress(
    db: &Database,
    user_id: &str,
) -> AppResult<UserEventProgressDoc> {
    let col = db.col::<UserEventProgressDoc>("event_user_progress");
    let today = today_utc7();
    if let Some(mut doc_p) = col.find_one(doc! { "user_id": user_id }).await? {
        let mut changed = false;
        if doc_p.speed_blitz_day != today {
            doc_p.speed_blitz_day = today.clone();
            doc_p.speed_blitz_attempts_today = 0;
            changed = true;
        }
        if doc_p.boss_attack_day != today {
            doc_p.boss_attack_day = today.clone();
            doc_p.boss_attacks_today = 0;
            changed = true;
        }
        if changed {
            let _ = col
                .update_one(
                    doc! { "user_id": user_id },
                    doc! {
                        "$set": {
                            "speed_blitz_day": &doc_p.speed_blitz_day,
                            "speed_blitz_attempts_today": 0_i32,
                            "boss_attack_day": &doc_p.boss_attack_day,
                            "boss_attacks_today": 0_i32,
                            "updated_at": now_iso(),
                        }
                    },
                )
                .await;
        }
        return Ok(doc_p);
    }

    let fresh = UserEventProgressDoc {
        id: format!("evp:{user_id}"),
        user_id: user_id.to_string(),
        speed_blitz_day: today.clone(),
        speed_blitz_attempts_today: 0,
        speed_blitz_best_score: 0,
        speed_blitz_best_combo: 0,
        boss_attack_day: today,
        boss_attacks_today: 0,
        survival_cycle_key: current_utc7_periods(chrono::Utc::now().timestamp_millis()).1,
        survival_day: 0,
        survival_last_checkin_day: String::new(),
        survival_claimed_days: Vec::new(),
        updated_at: now_iso(),
    };
    let _ = col.insert_one(&fresh).await;
    Ok(fresh)
}

async fn get_or_init_weekly_boss_raid(db: &Database) -> AppResult<BossRaidDoc> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (_, week_key, _, week_reset_ms) = current_utc7_periods(now_ms);
    let col = db.col::<BossRaidDoc>("boss_raids");
    if let Some(existing) = col.find_one(doc! { "week_key": &week_key }).await? {
        return Ok(existing);
    }
    let ends_at = chrono::DateTime::from_timestamp_millis(week_reset_ms)
        .map(|d| d.to_rfc3339())
        .unwrap_or_else(now_iso);
    let boss = BossRaidDoc {
        id: format!("boss_{week_key}"),
        week_key: week_key.clone(),
        boss_name: "Hư Vô Lượng Tử · Quái Vật Lãng Quên".to_string(),
        boss_title: "Boss Kiến Thức Toàn Server Tuần Này".to_string(),
        subject: "Tổng hợp Khoa học & Toán học".to_string(),
        hp_current: BOSS_MAX_HP,
        hp_max: BOSS_MAX_HP,
        status: "active".to_string(),
        reward_chest_id: "chest_boss_raid_vu_tru".to_string(),
        reward_chest_name: "Rương Chiến Lợi Phẩm Boss Toàn Server".to_string(),
        reward_mlc: 500,
        reward_mld: 6,
        ends_at,
        attackers: HashMap::new(),
        reward_claimed_users: Vec::new(),
        updated_at: now_iso(),
    };
    let _ = col.insert_one(&boss).await;
    Ok(col
        .find_one(doc! { "week_key": &week_key })
        .await?
        .unwrap_or(boss))
}

fn format_boss_raid_state(
    boss: &BossRaidDoc,
    my_uid: Option<&str>,
    my_attacks_today: u32,
) -> serde_json::Value {
    let mut ranked: Vec<&BossRaidAttackerEntry> = boss.attackers.values().collect();
    ranked.sort_by(|a, b| b.damage.cmp(&a.damage));
    let top_attackers: Vec<serde_json::Value> = ranked
        .iter()
        .take(15)
        .enumerate()
        .map(|(i, a)| {
            json!({
                "rank": i + 1,
                "user_id": a.user_id,
                "display_name": a.display_name,
                "username": a.username,
                "damage": a.damage,
                "attacks": a.attacks,
            })
        })
        .collect();
    let my_damage = my_uid
        .and_then(|uid| boss.attackers.get(uid))
        .map(|a| a.damage)
        .unwrap_or(0);
    json!({
        "boss_id": boss.id,
        "boss_name": boss.boss_name,
        "boss_title": boss.boss_title,
        "subject": boss.subject,
        "hp_current": boss.hp_current.max(0),
        "hp_max": boss.hp_max,
        "status": boss.status,
        "total_participants": boss.attackers.len(),
        "my_damage": my_damage,
        "my_attacks_today": my_attacks_today,
        "max_attacks_today": BOSS_RAID_MAX_DAILY,
        "reward_chest_name": boss.reward_chest_name,
        "reward_mlc": boss.reward_mlc,
        "reward_mld": boss.reward_mld,
        "ends_at": boss.ends_at,
        "top_attackers": top_attackers,
    })
}

const SURVIVAL_REWARDS: &[(u32, &str, i64, i64, Option<&str>)] = &[
    (1, "Ngày 1 · Khởi Động", 60, 0, None),
    (2, "Ngày 2 · Giữ Nhịp", 90, 1, None),
    (3, "Ngày 3 · Tăng Tốc", 130, 1, None),
    (4, "Ngày 4 · Kiên Trì", 180, 2, None),
    (5, "Ngày 5 · Bứt Phá", 240, 2, Some("Rương Tri Thức Khởi Đầu")),
    (6, "Ngày 6 · Chạm Đỉnh", 320, 3, None),
    (7, "Ngày 7 · Bất Bại", 500, 6, Some("Rương Tinh Anh Lam Ngọc")),
];

fn format_streak_survival_state(p: &UserEventProgressDoc, next_daily_ms: i64) -> serde_json::Value {
    let today = today_utc7();
    let checked_in_today = p.survival_last_checkin_day == today;
    let milestones: Vec<serde_json::Value> = SURVIVAL_REWARDS
        .iter()
        .map(|&(day, label, mlc, mld, item_lbl)| {
            json!({
                "day": day,
                "label": label,
                "reward_mlc": mlc,
                "reward_mld": mld,
                "reward_item_label": item_lbl,
                "claimed": p.survival_claimed_days.contains(&day),
                "unlocked": p.survival_day >= day,
            })
        })
        .collect();
    json!({
        "current_day": p.survival_day,
        "max_days": 7,
        "checked_in_today": checked_in_today,
        "next_reset_at": chrono::DateTime::from_timestamp_millis(next_daily_ms).map(|d| d.to_rfc3339()),
        "milestones": milestones,
    })
}

/// `GET /api/events/hub` — Speed Blitz, Co-op Boss Raid & 7-Day Streak Survival live hub.
pub async fn get_events_hub(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (_, _, next_daily_ms, _) = current_utc7_periods(now_ms);
    let boss = get_or_init_weekly_boss_raid(&db).await?;

    let (prog, uid_opt) = if let Some(ref u) = opt_auth.0 {
        (get_or_init_event_progress(&db, &u.id).await?, Some(u.id.as_str()))
    } else {
        (
            UserEventProgressDoc {
                id: String::new(),
                user_id: String::new(),
                speed_blitz_day: today_utc7(),
                speed_blitz_attempts_today: 0,
                speed_blitz_best_score: 0,
                speed_blitz_best_combo: 0,
                boss_attack_day: today_utc7(),
                boss_attacks_today: 0,
                survival_cycle_key: String::new(),
                survival_day: 0,
                survival_last_checkin_day: String::new(),
                survival_claimed_days: Vec::new(),
                updated_at: now_iso(),
            },
            None,
        )
    };

    Ok(Json(json!({
        "server_now_ms": now_ms,
        "speed_blitz": {
            "daily_attempts_used": prog.speed_blitz_attempts_today,
            "daily_attempts_max": SPEED_BLITZ_MAX_DAILY,
            "best_score": prog.speed_blitz_best_score,
            "best_combo": prog.speed_blitz_best_combo,
            "reward_per_correct_mlc": 12,
        },
        "boss_raid": format_boss_raid_state(&boss, uid_opt, prog.boss_attacks_today),
        "streak_survival": format_streak_survival_state(&prog, next_daily_ms),
    })))
}

#[derive(Deserialize)]
pub struct SpeedBlitzSubmitRequest {
    pub correct_count: u32,
    pub total_questions: u32,
    #[serde(default)]
    pub max_combo: u32,
    #[serde(default)]
    pub duration_ms: u64,
    #[serde(default)]
    pub subject: Option<String>,
}

/// `POST /api/events/minigames/speed-blitz/submit` — Server-validated Speed Blitz score, combo multiplier & anti-farm rewards.
pub async fn submit_speed_blitz(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<SpeedBlitzSubmitRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let total_q = req.total_questions.clamp(1, 30);
    let correct = req.correct_count.min(total_q);
    let max_combo = req.max_combo.min(correct);

    // Anti-bot speed sanity guard: reject physically impossible sub-250ms/question bots
    let min_plausible_ms = (correct as u64).saturating_mul(250);
    if correct >= 5 && req.duration_ms > 0 && req.duration_ms < min_plausible_ms {
        return Err(AppError::validation(
            "SPEED_BLITZ_TOO_FAST",
            "Tốc độ trả lời bất thường. Vui lòng chơi trung thực để nhận thưởng.",
        ));
    }

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let prog = get_or_init_event_progress(&db, &auth.user.id).await?;
    if prog.speed_blitz_attempts_today >= SPEED_BLITZ_MAX_DAILY {
        return Err(AppError::validation(
            "DAILY_LIMIT_REACHED",
            format!("Bạn đã dùng hết {SPEED_BLITZ_MAX_DAILY} lượt Đấu Trường Tốc Độ hôm nay."),
        ));
    }

    let combo_mult: f64 = match max_combo {
        0..=2 => 1.0,
        3..=5 => 1.25,
        6..=9 => 1.5,
        _ => 1.8,
    };
    let score = ((correct as f64) * 100.0 * combo_mult).round() as u32;
    let awarded_mlc = (((correct as f64) * 12.0 * combo_mult).round() as i64).clamp(0, 260);
    let awarded_mld = if correct >= 8 && max_combo >= 5 { 2 } else if correct >= 5 { 1 } else { 0 };
    let next_attempts = prog.speed_blitz_attempts_today + 1;

    db.col::<UserEventProgressDoc>("event_user_progress")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "speed_blitz_day": today_utc7(),
                    "speed_blitz_attempts_today": next_attempts as i32,
                    "speed_blitz_best_score": prog.speed_blitz_best_score.max(score) as i32,
                    "speed_blitz_best_combo": prog.speed_blitz_best_combo.max(max_combo) as i32,
                    "updated_at": now_iso(),
                }
            },
        )
        .await?;

    let tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!(
                "speed_blitz:{}:{}:{}",
                auth.user.id,
                today_utc7(),
                next_attempts
            ),
            kind: "EVENT_SPEED_BLITZ".to_string(),
            delta_mlc: awarded_mlc,
            delta_mld: awarded_mld,
            delta_exp: (correct as u64) * 10,
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "correct": correct,
                "total": total_q,
                "max_combo": max_combo,
                "score": score,
                "subject": req.subject,
                "title_vi": format!("Đấu Trường Tốc Độ: {correct}/{total_q} câu đúng (Combo x{max_combo})"),
            }),
            ..Default::default()
        },
    )
    .await?;

    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&tx.wallet, "speed_blitz", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "score": score,
        "combo_multiplier": combo_mult,
        "awarded_mlc": awarded_mlc,
        "awarded_mld": awarded_mld,
        "daily_attempts_left": SPEED_BLITZ_MAX_DAILY.saturating_sub(next_attempts),
        "message": format!("Chúc mừng! Bạn đạt {score} điểm (+{awarded_mlc} MLC, +{awarded_mld} MLD)."),
        "wallet": tx.wallet,
    })))
}

/// `GET /api/events/boss-raid` — Live Co-op Boss Raid state.
pub async fn get_boss_raid_endpoint(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let boss = get_or_init_weekly_boss_raid(&db).await?;
    let (uid_opt, attacks_today) = if let Some(ref u) = opt_auth.0 {
        let p = get_or_init_event_progress(&db, &u.id).await?;
        (Some(u.id.as_str()), p.boss_attacks_today)
    } else {
        (None, 0)
    };
    Ok(Json(format_boss_raid_state(&boss, uid_opt, attacks_today)))
}

#[derive(Deserialize)]
pub struct BossRaidAttackRequest {
    #[serde(default)]
    pub damage_source: String, // "quiz" | "exam" | "quick_strike"
    #[serde(default)]
    pub correct_count: Option<u32>,
    #[serde(default)]
    pub score: Option<f64>,
}

/// `POST /api/events/boss-raid/attack` — Deals server-calculated damage to the shared server Boss & drops chests on defeat!
pub async fn attack_boss_raid_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BossRaidAttackRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let prog = get_or_init_event_progress(&db, &auth.user.id).await?;
    if prog.boss_attacks_today >= BOSS_RAID_MAX_DAILY {
        return Err(AppError::validation(
            "DAILY_LIMIT_REACHED",
            format!("Bạn đã dùng hết {BOSS_RAID_MAX_DAILY} lượt tấn công Boss hôm nay."),
        ));
    }

    let mut boss = get_or_init_weekly_boss_raid(&db).await?;
    let base_dmg: u64 = match req.damage_source.trim().to_ascii_lowercase().as_str() {
        "exam" => {
            let sc = req.score.unwrap_or(7.0).clamp(1.0, 10.0);
            (sc * 420.0).round() as u64
        }
        "quiz" => {
            let c = req.correct_count.unwrap_or(3).clamp(1, 10) as u64;
            c * 450
        }
        _ => 1200,
    };
    let critical = rand::thread_rng().gen_ratio(1, 4);
    let damage_dealt = if critical { (base_dmg * 3) / 2 } else { base_dmg };

    let next_hp = (boss.hp_current - damage_dealt as i64).max(0);
    let newly_defeated = boss.status != "defeated" && next_hp == 0;
    boss.hp_current = next_hp;
    if next_hp == 0 {
        boss.status = "defeated".to_string();
    }
    let entry = boss
        .attackers
        .entry(auth.user.id.clone())
        .or_insert_with(|| BossRaidAttackerEntry {
            user_id: auth.user.id.clone(),
            display_name: auth.user.full_name.clone(),
            username: auth.user.username.clone(),
            damage: 0,
            attacks: 0,
        });
    entry.damage = entry.damage.saturating_add(damage_dealt);
    entry.attacks = entry.attacks.saturating_add(1);
    boss.updated_at = now_iso();

    let next_attacks_today = prog.boss_attacks_today + 1;
    let mut awarded_mlc = 45_i64 + if critical { 20 } else { 0 };
    let mut awarded_mld = if critical { 1 } else { 0 };
    let mut chest_dropped: Option<String> = None;
    let mut inv_grants = Vec::new();

    if (newly_defeated || boss.status == "defeated")
        && !boss.reward_claimed_users.contains(&auth.user.id)
    {
        boss.reward_claimed_users.push(auth.user.id.clone());
        awarded_mlc += boss.reward_mlc;
        awarded_mld += boss.reward_mld;
        chest_dropped = Some(boss.reward_chest_name.clone());
        inv_grants.push((boss.reward_chest_id.clone(), 1, "event".to_string()));
    }

    if let (Ok(atk_bson), Ok(claimed_bson)) = (
        to_bson(&boss.attackers),
        to_bson(&boss.reward_claimed_users),
    ) {
        let _ = db
            .col::<BossRaidDoc>("boss_raids")
            .update_one(
                doc! { "week_key": &boss.week_key },
                doc! {
                    "$set": {
                        "hp_current": boss.hp_current,
                        "status": &boss.status,
                        "attackers": atk_bson,
                        "reward_claimed_users": claimed_bson,
                        "updated_at": &boss.updated_at,
                    }
                },
            )
            .await;
    }

    db.col::<UserEventProgressDoc>("event_user_progress")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "boss_attack_day": today_utc7(),
                    "boss_attacks_today": next_attacks_today as i32,
                    "updated_at": now_iso(),
                }
            },
        )
        .await?;

    let tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!(
                "boss_atk:{}:{}:{}",
                auth.user.id,
                today_utc7(),
                next_attacks_today
            ),
            kind: "EVENT_BOSS_ATTACK".to_string(),
            delta_mlc: awarded_mlc,
            delta_mld: awarded_mld,
            delta_exp: 35,
            inventory_grants: inv_grants,
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "boss_id": &boss.id,
                "damage": damage_dealt,
                "critical": critical,
                "chest_dropped": &chest_dropped,
                "title_vi": format!("Tấn công Boss gây {damage_dealt} sát thương"),
            }),
            ..Default::default()
        },
    )
    .await?;

    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&tx.wallet, "boss_raid_attack", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "damage_dealt": damage_dealt,
        "critical": critical,
        "awarded_mlc": awarded_mlc,
        "awarded_mld": awarded_mld,
        "chest_dropped": chest_dropped,
        "boss": format_boss_raid_state(&boss, Some(&auth.user.id), next_attacks_today),
        "message": if critical {
            format!("Chí mạng! Gây {damage_dealt} sát thương lên Boss!")
        } else {
            format!("Gây {damage_dealt} sát thương lên Boss!")
        },
        "wallet": tx.wallet,
    })))
}

/// `POST /api/events/streak-survival/checkin` — Daily escalating 7-day Streak Survival checkin.
pub async fn checkin_streak_survival(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let mut prog = get_or_init_event_progress(&db, &auth.user.id).await?;
    let today = today_utc7();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (_, _, next_daily_ms, _) = current_utc7_periods(now_ms);

    if prog.survival_last_checkin_day == today {
        return Ok(Json(json!({
            "ok": true,
            "current_day": prog.survival_day,
            "awarded_mlc": 0,
            "awarded_mld": 0,
            "streak_survival": format_streak_survival_state(&prog, next_daily_ms),
            "message": "Bạn đã điểm danh Thử Thách Chuỗi Bất Bại hôm nay rồi!",
        })));
    }

    let next_day = if prog.survival_day >= 7 { 1 } else { prog.survival_day + 1 };
    if next_day == 1 {
        prog.survival_claimed_days.clear();
    }
    prog.survival_day = next_day;
    prog.survival_last_checkin_day = today.clone();
    if !prog.survival_claimed_days.contains(&next_day) {
        prog.survival_claimed_days.push(next_day);
    }

    let (_, _, mlc, mld, item_lbl) = SURVIVAL_REWARDS[(next_day - 1) as usize];
    let mut inv_grants = Vec::new();
    if next_day == 5 {
        inv_grants.push(("chest_tri_thuc_co_ban".to_string(), 1, "event".to_string()));
    } else if next_day == 7 {
        inv_grants.push(("chest_tinh_anh_lam".to_string(), 1, "event".to_string()));
    }

    let claimed_i32: Vec<i32> = prog.survival_claimed_days.iter().map(|&d| d as i32).collect();
    db.col::<UserEventProgressDoc>("event_user_progress")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "survival_day": next_day as i32,
                    "survival_last_checkin_day": &today,
                    "survival_claimed_days": claimed_i32,
                    "updated_at": now_iso(),
                }
            },
        )
        .await?;

    let tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("streak_survival:{}:{today}", auth.user.id),
            kind: "EVENT_STREAK_SURVIVAL".to_string(),
            delta_mlc: mlc,
            delta_mld: mld,
            delta_exp: 40,
            inventory_grants: inv_grants,
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "day": next_day,
                "title_vi": format!("Điểm danh Chuỗi Bất Bại Ngày {next_day}"),
            }),
            ..Default::default()
        },
    )
    .await?;

    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&tx.wallet, "streak_survival", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "current_day": next_day,
        "awarded_mlc": mlc,
        "awarded_mld": mld,
        "awarded_item_label": item_lbl,
        "streak_survival": format_streak_survival_state(&prog, next_daily_ms),
        "message": format!("Hoàn thành Ngày {next_day} Chuỗi Bất Bại (+{mlc} MLC, +{mld} MLD)!"),
        "wallet": tx.wallet,
    })))
}

// =========================================================================
// 4. SOCIAL AFFINITY, RELATIONSHIPS & NICKNAMES (/api/friends/*)
// =========================================================================

fn intimacy_tier(points: u64) -> (u32, &'static str, u64) {
    match points {
        0..=49 => (1, "Mới quen", 50),
        50..=149 => (2, "Bạn cùng tiến", 150),
        150..=349 => (3, "Cặp bài trùng", 350),
        350..=699 => (4, "Tri kỷ học thuật", 700),
        700..=1499 => (5, "Tâm giao bền chặt", 1500),
        _ => (6, "Huyền thoại đồng hành", 3000),
    }
}

/// Reusable helper called automatically on chat DM, co-study, gift MLC, P2P trade, and duel/exam!
pub async fn increment_friend_affinity(
    db: &Database,
    user_a: &str,
    user_b: &str,
    delta: u64,
) -> AppResult<()> {
    if user_a.trim().is_empty() || user_b.trim().is_empty() || user_a == user_b || delta == 0 {
        return Ok(());
    }
    let pk = make_pair_key(user_a, user_b);
    let (ua, ub) = if user_a <= user_b {
        (user_a.to_string(), user_b.to_string())
    } else {
        (user_b.to_string(), user_a.to_string())
    };
    let col = db.col::<FriendAffinityDoc>("friend_affinities");
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let res = col
        .update_one(
            doc! { "pair_key": &pk },
            doc! {
                "$inc": { "affinity_points": delta as i64 },
                "$set": { "last_interaction_at": &now, "updated_at_ms": now_ms },
            },
        )
        .await?;
    if res.matched_count == 0 {
        let fresh = FriendAffinityDoc {
            id: format!("aff:{pk}"),
            pair_key: pk,
            user_a: ua,
            user_b: ub,
            affinity_points: delta,
            relationship: None,
            pending_relationship: None,
            pending_requested_by: None,
            nicknames: HashMap::new(),
            last_interaction_at: now,
            updated_at_ms: now_ms,
        };
        let _ = col.insert_one(&fresh).await;
    }
    Ok(())
}

/// `GET /api/friends/affinity` — Lists caller's friends with live affinity score, intimacy level, relationship tags & nicknames.
pub async fn get_friends_affinity(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let (friendships, aff_docs) = tokio::try_join!(
        async {
            db.col::<FriendshipDoc>("friendships")
                .find(doc! {
                    "status": "accepted",
                    "$or": [
                        { "requester_id": &auth.user.id },
                        { "addressee_id": &auth.user.id }
                    ]
                })
                .limit(200)
                .await?
                .try_collect::<Vec<_>>()
                .await
                .map_err(AppError::from)
        },
        async {
            db.col::<FriendAffinityDoc>("friend_affinities")
                .find(doc! {
                    "$or": [
                        { "user_a": &auth.user.id },
                        { "user_b": &auth.user.id }
                    ]
                })
                .limit(200)
                .await?
                .try_collect::<Vec<_>>()
                .await
                .map_err(AppError::from)
        }
    )?;

    let aff_map: HashMap<String, FriendAffinityDoc> = aff_docs
        .into_iter()
        .map(|a| (a.pair_key.clone(), a))
        .collect();
    let friend_ids: Vec<String> = friendships
        .iter()
        .map(|f| {
            if f.requester_id == auth.user.id {
                f.addressee_id.clone()
            } else {
                f.requester_id.clone()
            }
        })
        .collect();
    let users = if friend_ids.is_empty() {
        Vec::new()
    } else {
        db.col::<User>("users")
            .find(doc! { "id": { "$in": &friend_ids } })
            .await?
            .try_collect::<Vec<_>>()
            .await?
    };
    let u_map: HashMap<String, User> = users.into_iter().map(|u| (u.id.clone(), u)).collect();

    let mut items = Vec::with_capacity(friend_ids.len());
    for fid in friend_ids {
        let pk = make_pair_key(&auth.user.id, &fid);
        let aff = aff_map.get(&pk);
        let pts = aff.map(|a| a.affinity_points).unwrap_or(0);
        let (lvl, lbl, next_pts) = intimacy_tier(pts);
        let u = u_map.get(&fid);
        items.push(json!({
            "friend_user_id": fid,
            "username": u.map(|x| x.username.as_str()),
            "full_name": u.map(|x| x.full_name.as_str()),
            "affinity_points": pts,
            "intimacy_level": lvl,
            "intimacy_label": lbl,
            "next_level_points": next_pts,
            "relationship_tag": aff.and_then(|a| a.relationship.clone()),
            "pending_relationship_tag": aff.and_then(|a| a.pending_relationship.clone()),
            "pending_from_user_id": aff.and_then(|a| a.pending_requested_by.clone()),
            "nickname": aff.and_then(|a| a.nicknames.get(&auth.user.id).cloned()),
            "their_nickname_for_me": aff.and_then(|a| a.nicknames.get(&fid).cloned()),
        }));
    }
    items.sort_by(|a, b| {
        let ap = a.get("affinity_points").and_then(|v| v.as_u64()).unwrap_or(0);
        let bp = b.get("affinity_points").and_then(|v| v.as_u64()).unwrap_or(0);
        bp.cmp(&ap)
    });

    Ok(Json(json!({ "items": items })))
}

#[derive(Deserialize)]
pub struct SetRelationshipRequest {
    pub relationship_tag: Option<String>,
}

/// `POST /api/friends/{user_id}/relationship` — Sets or proposes a relationship tag (`best_friend|lover|crush|classmate|rival`).
pub async fn set_friend_relationship(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_id): Path<String>,
    Json(req): Json<SetRelationshipRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let tid = target_id.trim();
    if tid.is_empty() || tid == auth.user.id {
        return Err(AppError::validation("INVALID_TARGET", "Người dùng không hợp lệ."));
    }
    let db = state.db.get().await?;
    let pk = make_pair_key(&auth.user.id, tid);
    let col = db.col::<FriendAffinityDoc>("friend_affinities");
    let _ = increment_friend_affinity(&db, &auth.user.id, tid, 1).await;

    let Some(raw_tag) = req.relationship_tag.as_deref().map(str::trim).filter(|s| !s.is_empty()) else {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! {
                "$set": {
                    "relationship": null,
                    "pending_relationship": null,
                    "pending_requested_by": null,
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .await?;
        return Ok(Json(json!({ "ok": true, "status": "cleared", "pending": false })));
    };

    let tag = match raw_tag.to_ascii_lowercase().as_str() {
        "best_friend" => "best_friend",
        "lover" => "lover",
        "crush" => "crush",
        "classmate" => "classmate",
        "rival" => "rival",
        _ => {
            return Err(AppError::validation(
                "INVALID_RELATIONSHIP",
                "Nhãn mối quan hệ phải là best_friend, lover, crush, classmate hoặc rival.",
            ));
        }
    };
    let requires_mutual = matches!(tag, "best_friend" | "lover" | "rival");

    if requires_mutual {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! {
                "$set": {
                    "pending_relationship": tag,
                    "pending_requested_by": &auth.user.id,
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .await?;
        Ok(Json(json!({
            "ok": true,
            "status": "pending_confirmation",
            "pending": true,
            "message": "Đã gửi lời mời xác nhận mối quan hệ 2 chiều.",
        })))
    } else {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! {
                "$set": {
                    "relationship": tag,
                    "pending_relationship": null,
                    "pending_requested_by": null,
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .await?;
        Ok(Json(json!({
            "ok": true,
            "status": "active",
            "pending": false,
            "message": "Đã cập nhật nhãn mối quan hệ thành công.",
        })))
    }
}

#[derive(Deserialize)]
pub struct RespondRelationshipRequest {
    pub accept: bool,
}

/// `POST /api/friends/{user_id}/relationship/respond` — Accepts or declines a 2-way relationship tag proposal.
pub async fn respond_friend_relationship(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_id): Path<String>,
    Json(req): Json<RespondRelationshipRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let pk = make_pair_key(&auth.user.id, target_id.trim());
    let col = db.col::<FriendAffinityDoc>("friend_affinities");
    let aff = col
        .find_one(doc! { "pair_key": &pk })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lời mời mối quan hệ."))?;
    let Some(pending) = aff.pending_relationship else {
        return Err(AppError::validation("NO_PENDING_INVITE", "Không có lời mời nào đang chờ."));
    };
    if aff.pending_requested_by.as_deref() == Some(auth.user.id.as_str()) {
        return Err(AppError::validation("CANNOT_SELF_APPROVE", "Hãy chờ người bạn kia xác nhận."));
    }

    if req.accept {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! {
                "$set": {
                    "relationship": &pending,
                    "pending_relationship": null,
                    "pending_requested_by": null,
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                },
                "$inc": { "affinity_points": 25_i64 },
            },
        )
        .await?;
        Ok(Json(json!({ "ok": true, "message": "Đã xác nhận mối quan hệ thành công (+25 điểm gắn kết)!" })))
    } else {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! {
                "$set": {
                    "pending_relationship": null,
                    "pending_requested_by": null,
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .await?;
        Ok(Json(json!({ "ok": true, "message": "Đã từ chối lời mời mối quan hệ." })))
    }
}

#[derive(Deserialize)]
pub struct SetNicknameRequest {
    pub nickname: String,
}

/// `PUT /api/friends/{user_id}/nickname` — Sets an XSS-sanitized personal nickname for a friend.
pub async fn set_friend_nickname(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(target_id): Path<String>,
    Json(req): Json<SetNicknameRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let tid = target_id.trim();
    if tid.is_empty() || tid == auth.user.id {
        return Err(AppError::validation("INVALID_TARGET", "Người dùng không hợp lệ."));
    }
    let clean_nick = sanitize_strict_label(&req.nickname, 40);
    let db = state.db.get().await?;
    let pk = make_pair_key(&auth.user.id, tid);
    let _ = increment_friend_affinity(&db, &auth.user.id, tid, 1).await;
    let col = db.col::<FriendAffinityDoc>("friend_affinities");
    let mut doc_aff = col
        .find_one(doc! { "pair_key": &pk })
        .await?
        .ok_or_else(|| AppError::internal("Không thể khởi tạo dữ liệu gắn kết."))?;

    if clean_nick.is_empty() {
        doc_aff.nicknames.remove(&auth.user.id);
    } else {
        doc_aff.nicknames.insert(auth.user.id.clone(), clean_nick.clone());
    }
    if let Ok(nb) = to_bson(&doc_aff.nicknames) {
        col.update_one(
            doc! { "pair_key": &pk },
            doc! { "$set": { "nicknames": nb, "updated_at_ms": chrono::Utc::now().timestamp_millis() } },
        )
        .await?;
    }

    Ok(Json(json!({
        "ok": true,
        "nickname": clean_nick,
    })))
}

// =========================================================================
// 5. CLASS & COMMUNITY FUNDS + CHAT SKINS + CLASS BUFFS (/api/funds/{scope}/{target_id})
// =========================================================================

struct RoomSkinSpec {
    id: &'static str,
    name: &'static str,
    description: &'static str,
    cost_mlc: i64,
    cost_mld: i64,
    preview_gradient: &'static str,
    accent_hex: &'static str,
}

const GROUP_ROOM_SKINS: &[RoomSkinSpec] = &[
    RoomSkinSpec {
        id: "skin_classic_paper",
        name: "Giấy Học Đường Cổ Điển",
        description: "Giao diện phòng chat tinh gọn, dễ đọc.",
        cost_mlc: 0,
        cost_mld: 0,
        preview_gradient: "linear-gradient(135deg, #334155, #475569)",
        accent_hex: "#475569",
    },
    RoomSkinSpec {
        id: "skin_aurora_library",
        name: "Thư Viện Cực Quang",
        description: "Hiệu ứng bầu trời cực quang xanh lục bảo dịu mắt cho cả lớp.",
        cost_mlc: 1200,
        cost_mld: 5,
        preview_gradient: "linear-gradient(135deg, #064E3B, #059669, #22D3EE)",
        accent_hex: "#10B981",
    },
    RoomSkinSpec {
        id: "skin_cyber_academy",
        name: "Học Viện Ánh Sao",
        description: "Nền vũ trụ chòm sao lấp lánh kết hợp viền phát sáng cho phòng chat.",
        cost_mlc: 2400,
        cost_mld: 12,
        preview_gradient: "linear-gradient(135deg, #1E1B4B, #4F46E5, #A855F7)",
        accent_hex: "#6366F1",
    },
    RoomSkinSpec {
        id: "skin_golden_hall",
        name: "Đại Sảnh Hoàng Kim",
        description: "Phòng chat danh giá ánh vàng hổ phách dành cho tập thể xuất sắc.",
        cost_mlc: 4000,
        cost_mld: 25,
        preview_gradient: "linear-gradient(135deg, #78350F, #D97706, #FBBF24)",
        accent_hex: "#F59E0B",
    },
];

const FUND_BUFF_COST_MLC: i64 = 800;
const FUND_BUFF_COST_MLD: i64 = 4;

fn normalize_fund_scope(raw: &str) -> AppResult<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "class" => Ok("class"),
        "community" => Ok("community"),
        _ => Err(AppError::validation(
            "INVALID_FUND_SCOPE",
            "Phạm vi quỹ phải là 'class' hoặc 'community'.",
        )),
    }
}

async fn get_or_init_group_fund(
    db: &Database,
    scope: &str,
    target_id: &str,
) -> AppResult<GroupFundDoc> {
    let col = db.col::<GroupFundDoc>("group_funds");
    if let Some(f) = col
        .find_one(doc! { "scope": scope, "target_id": target_id })
        .await?
    {
        return Ok(f);
    }
    let fresh = GroupFundDoc {
        id: format!("fund:{scope}:{target_id}"),
        scope: scope.to_string(),
        target_id: target_id.to_string(),
        balance_mlc: 0,
        balance_mld: 0,
        active_skin_id: "skin_classic_paper".to_string(),
        unlocked_skin_ids: vec!["skin_classic_paper".to_string()],
        active_buff: None,
        ledger: Vec::new(),
        updated_at: now_iso(),
        updated_at_ms: chrono::Utc::now().timestamp_millis(),
    };
    let _ = col.insert_one(&fresh).await;
    Ok(col
        .find_one(doc! { "scope": scope, "target_id": target_id })
        .await?
        .unwrap_or(fresh))
}

fn format_group_fund_json(fund: &GroupFundDoc) -> serde_json::Value {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let buff_json = fund.active_buff.as_ref().and_then(|b| {
        if b.expires_at_ms > now_ms {
            Some(json!({
                "id": "class_boost_20",
                "active": true,
                "label": b.label,
                "bonus_pct": b.bonus_pct,
                "bonus_percent": b.bonus_pct,
                "expires_at": b.expires_at,
                "expires_at_ms": b.expires_at_ms,
                "activated_by": b.activated_by,
            }))
        } else {
            None
        }
    });
    let ledger: Vec<serde_json::Value> = fund
        .ledger
        .iter()
        .rev()
        .take(50)
        .map(|row| {
            json!({
                "id": row.id,
                "actor_id": row.actor_id,
                "user_id": row.actor_id,
                "actor_name": row.actor_name,
                "display_name": row.actor_name,
                "kind": row.kind,
                "action": row.kind,
                "amount_mlc": row.amount_mlc,
                "amount_mld": row.amount_mld,
                "note": row.note,
                "created_at": row.created_at,
            })
        })
        .collect();
    let available_skins: Vec<serde_json::Value> = GROUP_ROOM_SKINS
        .iter()
        .map(|s| {
            json!({
                "id": s.id,
                "name": s.name,
                "description": s.description,
                "cost_mlc": s.cost_mlc,
                "cost_mld": s.cost_mld,
                "preview_gradient": s.preview_gradient,
                "accent_hex": s.accent_hex,
            })
        })
        .collect();
    json!({
        "scope": fund.scope,
        "target_id": fund.target_id,
        "balance_mlc": fund.balance_mlc,
        "balance_mld": fund.balance_mld,
        "active_skin_id": fund.active_skin_id,
        "unlocked_skin_ids": fund.unlocked_skin_ids,
        "unlocked_skins": fund.unlocked_skin_ids,
        "active_buff": buff_json,
        "buff_cost_mlc": FUND_BUFF_COST_MLC,
        "buff_cost_mld": FUND_BUFF_COST_MLD,
        "ledger": ledger,
        "available_skins": available_skins,
    })
}

/// `GET /api/funds/{scope}/{target_id}` — Returns Class or Community Fund balance, skins, active buff & ledger.
pub async fn get_group_fund_endpoint(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path((scope_raw, target_id)): Path<(String, String)>,
) -> AppResult<Json<serde_json::Value>> {
    let scope = normalize_fund_scope(&scope_raw)?;
    let db = state.db.get().await?;
    let fund = get_or_init_group_fund(&db, scope, target_id.trim()).await?;
    Ok(Json(format_group_fund_json(&fund)))
}

#[derive(Deserialize)]
pub struct ContributeFundRequest {
    #[serde(default)]
    pub amount_mlc: i64,
    #[serde(default)]
    pub amount_mld: i64,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/funds/{scope}/{target_id}/contribute` — Atomically contributes MLC/MLD from user wallet into Class/Community Fund.
pub async fn contribute_group_fund_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((scope_raw, target_id)): Path<(String, String)>,
    Json(req): Json<ContributeFundRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let scope = normalize_fund_scope(&scope_raw)?;
    let tid = target_id.trim();
    if req.amount_mlc < 0 || req.amount_mld < 0 || (req.amount_mlc == 0 && req.amount_mld == 0) {
        return Err(AppError::validation(
            "INVALID_CONTRIBUTION",
            "Số lượng đóng góp phải lớn hơn 0 MLC hoặc 0 MLD.",
        ));
    }

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if wallet.balance < req.amount_mlc {
        return Err(AppError::payment_required("INSUFFICIENT_COINS", "Số dư MLC không đủ để đóng góp quỹ."));
    }
    if wallet.mld_balance < req.amount_mld {
        return Err(AppError::payment_required("INSUFFICIENT_MLD", "Số dư MLD không đủ để đóng góp quỹ."));
    }

    let _ = get_or_init_group_fund(&db, scope, tid).await?;
    let safe_note = sanitize_strict_label(req.note.as_deref().unwrap_or("Đóng góp xây dựng tập thể"), 120);
    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("fund_contrib:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("fund_contrib:{}:{scope}:{tid}:{}", auth.user.id, Uuid::new_v4()));

    let tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "GROUP_FUND_CONTRIBUTE".to_string(),
            delta_mlc: -req.amount_mlc,
            delta_mld: -req.amount_mld,
            delta_exp: 15,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "scope": scope,
                "target_id": tid,
                "note": &safe_note,
                "title_vi": format!("Đóng góp Quỹ {}", if scope == "class" { "Lớp học" } else { "Cộng đồng" }),
            }),
            ..Default::default()
        },
    )
    .await?;

    if !tx.duplicate {
        let entry = GroupFundLedgerEntry {
            id: Uuid::new_v4().to_string(),
            actor_id: auth.user.id.clone(),
            actor_name: auth.user.full_name.clone(),
            kind: "contribute".to_string(),
            amount_mlc: req.amount_mlc,
            amount_mld: req.amount_mld,
            note: safe_note,
            created_at: now_iso(),
        };
        let bson_entry = to_bson(&entry).unwrap_or(mongodb::bson::Bson::Null);
        db.col::<GroupFundDoc>("group_funds")
            .update_one(
                doc! { "scope": scope, "target_id": tid },
                doc! {
                    "$inc": {
                        "balance_mlc": req.amount_mlc,
                        "balance_mld": req.amount_mld,
                    },
                    "$push": { "ledger": bson_entry },
                    "$set": {
                        "updated_at": now_iso(),
                        "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                    }
                },
            )
            .await?;
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&tx.wallet, "group_fund_contribute", &[]),
            ),
        );
    }

    let updated_fund = get_or_init_group_fund(&db, scope, tid).await?;
    let mut resp = format_group_fund_json(&updated_fund);
    let fund_copy = resp.clone();
    if let Some(obj) = resp.as_object_mut() {
        obj.insert("ok".to_string(), json!(true));
        obj.insert("fund".to_string(), fund_copy);
        obj.insert("wallet".to_string(), json!(tx.wallet));
    }
    Ok(Json(resp))
}

#[derive(Deserialize)]
pub struct UnlockFundSkinRequest {
    pub skin_id: String,
}

/// `POST /api/funds/{scope}/{target_id}/unlock-skin` — Unlocks or equips a Chat Room Skin from the shared Fund balance.
pub async fn unlock_group_fund_skin_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((scope_raw, target_id)): Path<(String, String)>,
    Json(req): Json<UnlockFundSkinRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let scope = normalize_fund_scope(&scope_raw)?;
    let tid = target_id.trim();
    let Some(skin) = GROUP_ROOM_SKINS
        .iter()
        .find(|s| s.id.eq_ignore_ascii_case(req.skin_id.trim()))
    else {
        return Err(AppError::not_found("Không tìm thấy giao diện phòng chat này."));
    };

    let _guard = state.lock_user(&format!("fund:{scope}:{tid}")).await;
    let db = state.db.get().await?;
    let fund = get_or_init_group_fund(&db, scope, tid).await?;
    let col = db.col::<GroupFundDoc>("group_funds");

    if fund.unlocked_skin_ids.iter().any(|s| s == skin.id) {
        // Already unlocked -> equip immediately for free!
        col.update_one(
            doc! { "scope": scope, "target_id": tid },
            doc! { "$set": { "active_skin_id": skin.id, "updated_at": now_iso() } },
        )
        .await?;
    } else {
        if fund.balance_mlc < skin.cost_mlc || fund.balance_mld < skin.cost_mld {
            return Err(AppError::payment_required(
                "INSUFFICIENT_FUND_BALANCE",
                format!(
                    "Quỹ chung chưa đủ để mở khóa '{}' (cần {} MLC + {} MLD).",
                    skin.name, skin.cost_mlc, skin.cost_mld
                ),
            ));
        }
        let entry = GroupFundLedgerEntry {
            id: Uuid::new_v4().to_string(),
            actor_id: auth.user.id.clone(),
            actor_name: auth.user.full_name.clone(),
            kind: "unlock_skin".to_string(),
            amount_mlc: -skin.cost_mlc,
            amount_mld: -skin.cost_mld,
            note: format!("Mở khóa giao diện phòng \"{}\"", skin.name),
            created_at: now_iso(),
        };
        let bson_entry = to_bson(&entry).unwrap_or(mongodb::bson::Bson::Null);
        let upd = col
            .update_one(
                doc! {
                    "scope": scope,
                    "target_id": tid,
                    "balance_mlc": { "$gte": skin.cost_mlc },
                    "balance_mld": { "$gte": skin.cost_mld },
                },
                doc! {
                    "$inc": { "balance_mlc": -skin.cost_mlc, "balance_mld": -skin.cost_mld },
                    "$addToSet": { "unlocked_skin_ids": skin.id },
                    "$push": { "ledger": bson_entry },
                    "$set": {
                        "active_skin_id": skin.id,
                        "updated_at": now_iso(),
                        "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                    }
                },
            )
            .await?;
        if upd.modified_count == 0 {
            return Err(AppError::conflict("Quỹ chung không đủ số dư để mở khóa giao diện."));
        }
    }

    let updated_fund = get_or_init_group_fund(&db, scope, tid).await?;
    let mut resp = format_group_fund_json(&updated_fund);
    let fund_copy = resp.clone();
    if let Some(obj) = resp.as_object_mut() {
        obj.insert("ok".to_string(), json!(true));
        obj.insert("fund".to_string(), fund_copy);
    }
    Ok(Json(resp))
}

#[derive(Deserialize, Default)]
pub struct ActivateFundBuffRequest {
    #[serde(default)]
    pub duration_hours: Option<u32>,
}

/// `POST /api/funds/{scope}/{target_id}/activate-buff` — Activates a +20% 24h Group Learning Buff from the shared Fund.
pub async fn activate_group_fund_buff_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((scope_raw, target_id)): Path<(String, String)>,
    body: Option<Json<ActivateFundBuffRequest>>,
) -> AppResult<Json<serde_json::Value>> {
    let scope = normalize_fund_scope(&scope_raw)?;
    let tid = target_id.trim();
    let hours = body
        .and_then(|b| b.0.duration_hours)
        .unwrap_or(24)
        .clamp(2, 48) as i64;

    let _guard = state.lock_user(&format!("fund:{scope}:{tid}")).await;
    let db = state.db.get().await?;
    let fund = get_or_init_group_fund(&db, scope, tid).await?;
    if fund.balance_mlc < FUND_BUFF_COST_MLC || fund.balance_mld < FUND_BUFF_COST_MLD {
        return Err(AppError::payment_required(
            "INSUFFICIENT_FUND_BALANCE",
            format!("Quỹ chung cần tối thiểu {FUND_BUFF_COST_MLC} MLC và {FUND_BUFF_COST_MLD} MLD để kích hoạt Buff +20%."),
        ));
    }

    let now_ms = chrono::Utc::now().timestamp_millis();
    let expires_at_ms = now_ms + hours * 3_600_000;
    let expires_at = chrono::DateTime::from_timestamp_millis(expires_at_ms)
        .map(|d| d.to_rfc3339())
        .unwrap_or_else(now_iso);
    let buff = GroupFundBuff {
        active: true,
        label: format!("+20% Thưởng Học Tập ({hours} giờ)"),
        bonus_pct: 20,
        expires_at,
        expires_at_ms,
        activated_by: auth.user.full_name.clone(),
    };
    let entry = GroupFundLedgerEntry {
        id: Uuid::new_v4().to_string(),
        actor_id: auth.user.id.clone(),
        actor_name: auth.user.full_name.clone(),
        kind: "activate_buff".to_string(),
        amount_mlc: -FUND_BUFF_COST_MLC,
        amount_mld: -FUND_BUFF_COST_MLD,
        note: buff.label.clone(),
        created_at: now_iso(),
    };
    let bson_buff = to_bson(&buff).unwrap_or(mongodb::bson::Bson::Null);
    let bson_entry = to_bson(&entry).unwrap_or(mongodb::bson::Bson::Null);

    let upd = db
        .col::<GroupFundDoc>("group_funds")
        .update_one(
            doc! {
                "scope": scope,
                "target_id": tid,
                "balance_mlc": { "$gte": FUND_BUFF_COST_MLC },
                "balance_mld": { "$gte": FUND_BUFF_COST_MLD },
            },
            doc! {
                "$inc": {
                    "balance_mlc": -FUND_BUFF_COST_MLC,
                    "balance_mld": -FUND_BUFF_COST_MLD,
                },
                "$set": {
                    "active_buff": bson_buff,
                    "updated_at": now_iso(),
                    "updated_at_ms": now_ms,
                },
                "$push": { "ledger": bson_entry },
            },
        )
        .await?;
    if upd.modified_count == 0 {
        return Err(AppError::conflict("Quỹ chung không đủ số dư để kích hoạt Buff."));
    }

    let updated_fund = get_or_init_group_fund(&db, scope, tid).await?;
    let mut resp = format_group_fund_json(&updated_fund);
    let fund_copy = resp.clone();
    if let Some(obj) = resp.as_object_mut() {
        obj.insert("ok".to_string(), json!(true));
        obj.insert("fund".to_string(), fund_copy);
    }
    Ok(Json(resp))
}

// =========================================================================
// 6. REAL-TIME PRESENCE HEARTBEAT & ADMIN ONLINE INSPECTOR
// =========================================================================

#[derive(Deserialize)]
pub struct PresenceHeartbeatRequest {
    #[serde(default)]
    pub guest_sid: Option<String>,
    #[serde(default)]
    pub page: String,
    #[serde(default)]
    pub page_label: String,
    #[serde(default)]
    pub activity_label: String,
    #[serde(default)]
    pub detail: Option<String>,
    #[serde(default)]
    pub started_at_ms: i64,
}

/// `POST /api/presence/heartbeat` — Zero-DB-I/O real-time presence tracker for BOTH logged-in members AND guests!
pub async fn presence_heartbeat(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    Json(req): Json<PresenceHeartbeatRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let page = sanitize_strict_label(&req.page, 120);
    let page_label = sanitize_strict_label(&req.page_label, 80);
    let activity_label = sanitize_strict_label(&req.activity_label, 120);
    let detail = req
        .detail
        .as_deref()
        .map(|d| sanitize_strict_label(d, 160))
        .filter(|s| !s.is_empty());

    let session = if let Some(user) = opt_auth.0 {
        PresenceSession {
            session_id: format!("u_{}", user.id),
            user_id: Some(user.id.clone()),
            display_name: user.full_name.clone(),
            username: Some(user.username.clone()),
            role: user.role.as_str().to_string(),
            kind: "member".to_string(),
            page: if page.is_empty() { "/".to_string() } else { page },
            page_label: if page_label.is_empty() { "Trang chủ".to_string() } else { page_label },
            activity_label: if activity_label.is_empty() {
                "Đang trực tuyến".to_string()
            } else {
                activity_label
            },
            detail,
            started_at_ms: req.started_at_ms,
            last_seen_ms: chrono::Utc::now().timestamp_millis(),
        }
    } else {
        let gsid = req
            .guest_sid
            .as_deref()
            .map(|s| sanitize_strict_label(s, 48))
            .filter(|s| s.len() >= 4)
            .unwrap_or_else(|| format!("g_{}", Uuid::new_v4().simple()));
        let suffix: String = gsid.chars().rev().take(4).collect::<String>().chars().rev().collect();
        PresenceSession {
            session_id: gsid,
            user_id: None,
            display_name: format!("Khách #{suffix}"),
            username: None,
            role: "GUEST".to_string(),
            kind: "guest".to_string(),
            page: if page.is_empty() { "/".to_string() } else { page },
            page_label: if page_label.is_empty() { "Trang chủ".to_string() } else { page_label },
            activity_label: if activity_label.is_empty() {
                "Đang tham quan".to_string()
            } else {
                activity_label
            },
            detail,
            started_at_ms: req.started_at_ms,
            last_seen_ms: chrono::Utc::now().timestamp_millis(),
        }
    };

    state.realtime.upsert_presence_session(session);
    Ok(Json(json!({ "ok": true })))
}

/// `GET /api/admin/v3/online-inspector` — Strictly `ADMIN`/`SUPER_ADMIN`. Separates `members_count` vs `guests_count`
/// and lists every live session with real-time page, activity_label, detail & duration.
pub async fn get_admin_online_inspector(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let (members_count, guests_count, sessions, server_now_ms) =
        state.realtime.snapshot_online_inspector();
    Ok(Json(json!({
        "total_online": members_count + guests_count,
        "members_count": members_count,
        "guests_count": guests_count,
        "sessions": sessions,
        "server_now_ms": server_now_ms,
    })))
}

// =========================================================================
// 7. ADMIN / SUPER_ADMIN ROOM GOVERNANCE & MODERATION (/api/admin/v3/moderation/rooms)
// =========================================================================

#[derive(Deserialize, Default)]
pub struct AdminModerationRoomsQuery {
    pub scope: Option<String>,
    pub q: Option<String>,
}

/// `GET /api/admin/v3/moderation/rooms` — Strictly `ADMIN`/`SUPER_ADMIN`. Lists Private Groups, Classes & Community Chat Channels.
pub async fn list_admin_moderation_rooms(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<AdminModerationRoomsQuery>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let scope_filter = q
        .scope
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let search = q
        .q
        .as_deref()
        .map(crate::matching::normalize_vn)
        .filter(|s| !s.is_empty());

    let (groups, classes, channels) = tokio::try_join!(
        async {
            if matches!(scope_filter.as_deref(), None | Some("private") | Some("group")) {
                db.col::<PrivateGroupDoc>("private_groups")
                    .find(doc! {})
                    .limit(100)
                    .await?
                    .try_collect::<Vec<_>>()
                    .await
                    .map_err(AppError::from)
            } else {
                Ok(Vec::new())
            }
        },
        async {
            if matches!(scope_filter.as_deref(), None | Some("class")) {
                db.col::<Classroom>("classes")
                    .find(doc! {})
                    .limit(100)
                    .await?
                    .try_collect::<Vec<_>>()
                    .await
                    .map_err(AppError::from)
            } else {
                Ok(Vec::new())
            }
        },
        async {
            if matches!(scope_filter.as_deref(), None | Some("community") | Some("chat")) {
                db.col::<ChatChannelDoc>("chat_channels")
                    .find(doc! {})
                    .limit(100)
                    .await?
                    .try_collect::<Vec<_>>()
                    .await
                    .map_err(AppError::from)
            } else {
                Ok(Vec::new())
            }
        }
    )?;

    let mut items: Vec<serde_json::Value> = Vec::new();
    for g in groups {
        let status = if g.is_disbanded {
            "deleted"
        } else if g.is_locked {
            "locked"
        } else {
            "active"
        };
        items.push(json!({
            "id": g.id,
            "scope": "private",
            "name": g.name,
            "owner_name": g.owner_name,
            "owner_id": g.owner_id,
            "members_count": g.member_ids.len(),
            "messages_count": 0,
            "status": status,
            "created_at": g.created_at,
        }));
    }
    for c in classes {
        let status = if c.is_disbanded { "deleted" } else { "active" };
        items.push(json!({
            "id": c.id,
            "scope": "class",
            "name": c.name,
            "owner_name": c.teacher_name,
            "owner_id": c.teacher_id,
            "members_count": c.student_ids.len() + 1,
            "messages_count": 0,
            "status": status,
            "created_at": c.created_at,
        }));
    }
    for ch in channels {
        let status = if ch.is_disbanded {
            "deleted"
        } else if ch.is_locked {
            "locked"
        } else {
            "active"
        };
        items.push(json!({
            "id": ch.id,
            "scope": "community",
            "name": ch.name,
            "owner_name": ch.owner_id.as_deref().unwrap_or("Hệ thống"),
            "owner_id": ch.owner_id,
            "members_count": ch.member_ids.len(),
            "messages_count": 0,
            "status": status,
            "last_activity_at": ch.last_message_preview,
            "created_at": ch.created_at,
        }));
    }

    if let Some(ref s) = search {
        items.retain(|it| {
            let nm = it.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let own = it.get("owner_name").and_then(|v| v.as_str()).unwrap_or("");
            crate::matching::normalize_vn(nm).contains(s)
                || crate::matching::normalize_vn(own).contains(s)
        });
    }

    let total = items.len();
    Ok(Json(json!({ "items": items, "total": total })))
}

#[derive(Deserialize)]
pub struct AdminRoomModerationActionRequest {
    /// `"lock" | "unlock" | "ban" | "delete"`
    pub action: String,
    pub reason: String,
}

/// `POST /api/admin/v3/moderation/rooms/{scope}/{id}/action` — Strictly `require_admin()` (blocks `STUDENT` & `TEACHER` with `403 FORBIDDEN`!).
/// Executes `lock | unlock | ban | delete` across `private | group | class | community | chat` and logs to non-blocking Audit Batcher!
pub async fn perform_admin_room_moderation_v7(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((scope_raw, room_id)): Path<(String, String)>,
    Json(req): Json<AdminRoomModerationActionRequest>,
) -> AppResult<Json<serde_json::Value>> {
    // STRICT ADMIN/SUPER_ADMIN ONLY (explicitly rejects STUDENT and TEACHER with 403!)
    auth.require_admin()?;
    if !matches!(auth.user.role, Role::Admin | Role::SuperAdmin) {
        return Err(AppError::forbidden(
            "ADMIN_REQUIRED",
            "Chỉ Quản trị viên (ADMIN/SUPER_ADMIN) mới có quyền kiểm duyệt phòng/cộng đồng.",
        ));
    }

    let action = req.action.trim().to_ascii_lowercase();
    if !matches!(action.as_str(), "lock" | "unlock" | "ban" | "delete") {
        return Err(AppError::validation(
            "INVALID_ACTION",
            "Hành động kiểm duyệt phải là lock, unlock, ban hoặc delete.",
        ));
    }
    let reason = sanitize_strict_label(&req.reason, 240);
    if reason.len() < 3 {
        return Err(AppError::validation(
            "REASON_REQUIRED",
            "Vui lòng nhập lý do kiểm duyệt tối thiểu 3 ký tự.",
        ));
    }

    let scope = match scope_raw.trim().to_ascii_lowercase().as_str() {
        "private" | "group" => "private",
        "class" => "class",
        "community" | "chat" => "community",
        _ => {
            return Err(AppError::validation(
                "INVALID_SCOPE",
                "Phạm vi phòng không hợp lệ (private, class hoặc community).",
            ));
        }
    };

    let db = state.db.get().await?;
    let rid = room_id.trim();
    let now = now_iso();
    let set_doc = match action.as_str() {
        "lock" => doc! { "is_locked": true, "moderation_reason": &reason, "updated_at": &now },
        "unlock" => doc! { "is_locked": false, "is_banned": false, "moderation_reason": null, "updated_at": &now },
        "ban" => doc! { "is_locked": true, "is_banned": true, "is_disbanded": true, "moderation_reason": &reason, "disbanded_at": &now, "updated_at": &now },
        _ => doc! { "is_locked": true, "is_disbanded": true, "moderation_reason": &reason, "disbanded_at": &now, "updated_at": &now },
    };

    let matched = match scope {
        "private" => {
            db.col::<PrivateGroupDoc>("private_groups")
                .update_one(doc! { "id": rid }, doc! { "$set": set_doc })
                .await?
                .matched_count
        }
        "class" => {
            db.col::<Classroom>("classes")
                .update_one(doc! { "id": rid }, doc! { "$set": set_doc })
                .await?
                .matched_count
        }
        _ => {
            db.col::<ChatChannelDoc>("chat_channels")
                .update_one(doc! { "id": rid }, doc! { "$set": set_doc })
                .await?
                .matched_count
        }
    };

    if matched == 0 {
        return Err(AppError::not_found("Không tìm thấy phòng/nhóm cần kiểm duyệt."));
    }

    let audit_id = Uuid::new_v4().to_string();
    state.audit_batcher.record_admin_audit(AdminAuditLogDoc {
        id: audit_id.clone(),
        actor_id: auth.user.id.clone(),
        actor_name: format!("{} ({})", auth.user.full_name, auth.user.role.as_str()),
        action: format!("V7_MOD_ROOM_{}_{}", scope.to_ascii_uppercase(), action.to_ascii_uppercase()),
        target_type: scope.to_string(),
        target_id: Some(rid.to_string()),
        reason: reason.clone(),
        before: None,
        after: None,
        details: json!({
            "actor_username": auth.user.username,
            "actor_role": auth.user.role.as_str(),
            "scope": scope,
            "room_id": rid,
            "action": action,
        }),
        created_at: now,
        created_at_ms: chrono::Utc::now().timestamp_millis(),
    });

    Ok(Json(json!({
        "ok": true,
        "scope": scope,
        "room_id": rid,
        "action": action,
        "status": match action.as_str() {
            "unlock" => "active",
            "lock" => "locked",
            "ban" => "banned",
            _ => "deleted",
        },
        "audit_log_id": audit_id,
        "message": format!("Đã thực hiện '{action}' cho phòng thành công."),
    })))
}
