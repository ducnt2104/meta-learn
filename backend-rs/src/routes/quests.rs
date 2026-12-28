//! Daily & Weekly Quest Engine with exact UTC+7 (Vietnam) reset boundaries
//! (`00:00 GMT+7` daily, Monday `00:00 GMT+7` weekly) and Daily Milestone Chests (25%/50%/75%/100%).

use crate::db_collections::ConsolidatedDbExt;
use crate::auth::AuthUser;
use crate::catalog_registry;
use crate::economy_tx::{build_wallet_ws_patch, run_mlc_transaction, MlcTxSpec};
use crate::error::{AppError, AppResult};
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::models::now_iso;
use crate::models_v3::{UserQuestProgressDoc, UserWalletDoc};
use crate::realtime::RealtimeEvent;
use crate::routes::profile_radar::{
    apply_bonus_pct_i64, apply_bonus_pct_u64, compute_pet_buffs_for_wallet, compute_rpg_level,
};
use crate::state::AppState;
use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::response::Response;
use axum::Json;
use chrono::{Datelike, FixedOffset, TimeZone, Utc};
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Document};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize)]
pub struct QuestDefinition {
    pub id: &'static str,
    pub cadence: &'static str, // "daily" | "weekly"
    pub title: &'static str,
    pub description: &'static str,
    pub action_key: &'static str,
    pub target: u32,
    pub reward_mlc: i64,
    pub reward_mld: i64,
    pub reward_exp: u64,
    pub link: &'static str,
}

pub const QUEST_DEFINITIONS: &[QuestDefinition] = &[
    // Daily quests (6)
    QuestDefinition {
        id: "daily_checkin",
        cadence: "daily",
        title: "Điểm danh học tập",
        description: "Mở ứng dụng và điểm danh ngày mới để giữ chuỗi streak.",
        action_key: "checkin",
        target: 1,
        reward_mlc: 20,
        reward_mld: 0,
        reward_exp: 25,
        link: "/shop",
    },
    QuestDefinition {
        id: "daily_exam_complete",
        cadence: "daily",
        title: "Hoàn thành 1 bài luyện tập / đề thi",
        description: "Nộp thành công ít nhất 1 đề luyện tập hoặc đề kiểm tra.",
        action_key: "exam_submit",
        target: 1,
        reward_mlc: 40,
        reward_mld: 0,
        reward_exp: 60,
        link: "/join",
    },
    QuestDefinition {
        id: "daily_mistakes_3",
        cadence: "daily",
        title: "Chinh phục 3 câu trong Sổ tay câu sai",
        description: "Ôn lại và đánh giá ít nhất 3 câu hỏi sai theo lịch FSRS/SM-2.",
        action_key: "mistake_review",
        target: 3,
        reward_mlc: 45,
        reward_mld: 0,
        reward_exp: 70,
        link: "/mistakes",
    },
    QuestDefinition {
        id: "daily_lab_run",
        cadence: "daily",
        title: "Thực hành 1 mô phỏng 2D/3D",
        description: "Mở và hoàn thành bước thí nghiệm trong Thư viện mô phỏng 2D/3D.",
        action_key: "lab_run",
        target: 1,
        reward_mlc: 35,
        reward_mld: 0,
        reward_exp: 50,
        link: "/library",
    },
    QuestDefinition {
        id: "daily_pomodoro_25",
        cadence: "daily",
        title: "Hoàn thành 1 phiên Pomodoro 25 phút",
        description: "Tập trung học sâu liên tục 25 phút với đồng hồ tập trung.",
        action_key: "pomodoro_complete",
        target: 1,
        reward_mlc: 35,
        reward_mld: 0,
        reward_exp: 50,
        link: "/learn",
    },
    QuestDefinition {
        id: "daily_social_interact",
        cadence: "daily",
        title: "Tương tác Cộng đồng / Lớp học",
        description: "Gửi 1 câu hỏi, phản hồi hoặc bài thảo luận trong Chat / Lớp học.",
        action_key: "social_interact",
        target: 1,
        reward_mlc: 25,
        reward_mld: 0,
        reward_exp: 35,
        link: "/chat",
    },
    // Weekly quests (4) — Transparent MLD rewards for sustained weekly effort!
    QuestDefinition {
        id: "weekly_exams_5",
        cadence: "weekly",
        title: "Luyện đề bền bỉ cả tuần",
        description: "Hoàn thành 5 đề thi hoặc bài luyện tập trong tuần này.",
        action_key: "exam_submit",
        target: 5,
        reward_mlc: 150,
        reward_mld: 2,
        reward_exp: 220,
        link: "/join",
    },
    QuestDefinition {
        id: "weekly_mistakes_15",
        cadence: "weekly",
        title: "Bậc thầy sửa lỗi sai",
        description: "Ôn tập 15 lượt câu sai trong tuần này.",
        action_key: "mistake_review",
        target: 15,
        reward_mlc: 160,
        reward_mld: 2,
        reward_exp: 240,
        link: "/mistakes",
    },
    QuestDefinition {
        id: "weekly_labs_5",
        cadence: "weekly",
        title: "Nhà thám hiểm phòng thí nghiệm",
        description: "Trải nghiệm 5 bài mô phỏng tương tác 2D/3D trong tuần.",
        action_key: "lab_run",
        target: 5,
        reward_mlc: 140,
        reward_mld: 1,
        reward_exp: 200,
        link: "/library",
    },
    QuestDefinition {
        id: "weekly_pomodoro_5",
        cadence: "weekly",
        title: "Kỷ luật tập trung sâu",
        description: "Hoàn thành 5 phiên Pomodoro 25 phút trong tuần.",
        action_key: "pomodoro_complete",
        target: 5,
        reward_mlc: 140,
        reward_mld: 1,
        reward_exp: 200,
        link: "/learn",
    },
];

pub const DAILY_MILESTONE_CHESTS: &[(u32, i64, u64)] = &[
    (25, 25, 30),
    (50, 45, 55),
    (75, 65, 80),
    (100, 120, 150),
];

/// Returns `(daily_period_key "YYYY-MM-DD", weekly_period_key "YYYY-Www", next_daily_reset_ms, next_weekly_reset_ms)` in exact UTC+7.
pub fn current_utc7_periods(now_ms: i64) -> (String, String, i64, i64) {
    let offset = FixedOffset::east_opt(7 * 3600).expect("UTC+7");
    let utc_dt = Utc
        .timestamp_millis_opt(now_ms)
        .single()
        .unwrap_or_else(Utc::now);
    let vn = utc_dt.with_timezone(&offset);

    let daily_key = vn.format("%Y-%m-%d").to_string();
    let iso_week = vn.iso_week();
    let weekly_key = format!("{:04}-W{:02}", iso_week.year(), iso_week.week());

    // Next midnight UTC+7
    let next_day = vn.date_naive().succ_opt().unwrap_or_else(|| vn.date_naive());
    let next_daily_dt = offset
        .from_local_datetime(&next_day.and_hms_opt(0, 0, 0).expect("midnight"))
        .single()
        .map(|d| d.timestamp_millis())
        .unwrap_or(now_ms + 86_400_000);

    // Next Monday 00:00 UTC+7
    let days_from_mon = vn.weekday().num_days_from_monday() as i64;
    let days_until_next_mon = 7 - days_from_mon;
    let next_mon = vn.date_naive() + chrono::Duration::days(days_until_next_mon);
    let next_weekly_dt = offset
        .from_local_datetime(&next_mon.and_hms_opt(0, 0, 0).expect("midnight"))
        .single()
        .map(|d| d.timestamp_millis())
        .unwrap_or(now_ms + 7 * 86_400_000);

    (daily_key, weekly_key, next_daily_dt, next_weekly_dt)
}

async fn get_or_init_period_doc(
    db: &mongodb::Database,
    user_id: &str,
    period_key: &str,
    cadence: &str,
) -> AppResult<UserQuestProgressDoc> {
    let col = db.col::<UserQuestProgressDoc>("user_quests");
    if let Some(doc_item) = col
        .find_one(doc! { "user_id": user_id, "period_key": period_key })
        .await?
    {
        return Ok(doc_item);
    }
    let fresh = UserQuestProgressDoc {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        period_key: period_key.to_string(),
        cadence: cadence.to_string(),
        progress: HashMap::new(),
        claimed_quest_ids: Vec::new(),
        claimed_milestones: Vec::new(),
        updated_at: now_iso(),
        updated_at_ms: chrono::Utc::now().timestamp_millis(),
    };
    let _ = col.insert_one(&fresh).await;
    Ok(col
        .find_one(doc! { "user_id": user_id, "period_key": period_key })
        .await?
        .unwrap_or(fresh))
}

/// Reusable helper callable from any backend handler (exams, labs, mistakes, chat, checkin) to increment quest progress.
pub async fn record_quest_action(
    db: &mongodb::Database,
    realtime: &crate::realtime::RealtimeHub,
    user_id: &str,
    action_key: &str,
    delta: u32,
) -> AppResult<()> {
    if delta == 0 {
        return Ok(());
    }
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (daily_key, weekly_key, _, _) = current_utc7_periods(now_ms);
    let col = db.col::<UserQuestProgressDoc>("user_quests");
    let now = now_iso();

    for (pkey, cadence) in [(&daily_key, "daily"), (&weekly_key, "weekly")] {
        let _ = get_or_init_period_doc(db, user_id, pkey, cadence).await?;
        let mut inc_doc = doc! {};
        for def in QUEST_DEFINITIONS {
            if def.cadence == cadence && def.action_key == action_key {
                inc_doc.insert(format!("progress.{}", def.id), delta as i64);
            }
        }
        if !inc_doc.is_empty() {
            let _ = col
                .update_one(
                    doc! { "user_id": user_id, "period_key": pkey },
                    doc! {
                        "$inc": inc_doc,
                        "$set": { "updated_at": &now, "updated_at_ms": now_ms }
                    },
                )
                .await;
        }
    }

    // Also award real Study Pass bonus XP for sustained daily actions
    let pass_xp_delta: i64 = match action_key {
        "exam_submit" => 60 * (delta as i64),
        "pomodoro_complete" => 40 * (delta as i64),
        "lab_run" => 30 * (delta as i64),
        "checkin" => 25 * (delta as i64),
        "mistake_review" => 15 * (delta as i64),
        "social_interact" => 10 * (delta as i64),
        _ => 0,
    };
    if pass_xp_delta > 0 {
        let pass_col = db.collection::<UserStudyPassDoc>("user_study_pass");
        let _ = pass_col
            .update_one(
                doc! { "user_id": user_id, "season_id": STUDY_PASS_SEASON_ID },
                doc! {
                    "$inc": { "bonus_xp": pass_xp_delta },
                    "$set": { "updated_at": &now, "updated_at_ms": now_ms },
                    "$setOnInsert": {
                        "_id": format!("sp:{}:{}", STUDY_PASS_SEASON_ID, user_id),
                        "id": Uuid::new_v4().to_string(),
                        "user_id": user_id,
                        "season_id": STUDY_PASS_SEASON_ID,
                        "claimed_tiers": Vec::<i32>::new(),
                        "created_at": &now,
                    }
                },
            )
            .upsert(true)
            .await;
    }

    realtime.push_user(
        user_id,
        RealtimeEvent::new(
            "quest:updated",
            None,
            json!({ "action_key": action_key, "delta": delta, "study_pass_xp_delta": pass_xp_delta }),
        ),
    );
    Ok(())
}

fn build_quest_view(
    def: &QuestDefinition,
    doc_item: &UserQuestProgressDoc,
) -> serde_json::Value {
    let cur = doc_item
        .progress
        .get(def.id)
        .copied()
        .unwrap_or(0)
        .min(def.target);
    let claimed = doc_item.claimed_quest_ids.iter().any(|x| x == def.id);
    let completed = cur >= def.target;
    json!({
        "id": def.id,
        "kind": def.cadence,
        "cadence": def.cadence,
        "code": def.action_key,
        "action_key": def.action_key,
        "title": def.title,
        "description": def.description,
        "progress": cur,
        "target": def.target,
        "completed": completed,
        "claimed": claimed,
        "claimable": completed && !claimed,
        "reward_mlc": def.reward_mlc,
        "reward_mld": def.reward_mld,
        "reward_exp": def.reward_exp,
        "action_link": def.link,
        "link": def.link,
    })
}

fn compute_daily_percent(daily_doc: &UserQuestProgressDoc) -> u32 {
    let daily_defs: Vec<&QuestDefinition> = QUEST_DEFINITIONS
        .iter()
        .filter(|d| d.cadence == "daily")
        .collect();
    if daily_defs.is_empty() {
        return 0;
    }
    let completed = daily_defs
        .iter()
        .filter(|d| daily_doc.progress.get(d.id).copied().unwrap_or(0) >= d.target)
        .count();
    ((completed * 100) / daily_defs.len()) as u32
}

/// `GET /api/quests`
pub async fn get_quests(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (daily_key, weekly_key, next_daily_ms, next_weekly_ms) = current_utc7_periods(now_ms);

    let (daily_doc, weekly_doc) = tokio::try_join!(
        get_or_init_period_doc(&db, &auth.user.id, &daily_key, "daily"),
        get_or_init_period_doc(&db, &auth.user.id, &weekly_key, "weekly"),
    )?;

    let daily_quests: Vec<serde_json::Value> = QUEST_DEFINITIONS
        .iter()
        .filter(|d| d.cadence == "daily")
        .map(|d| build_quest_view(d, &daily_doc))
        .collect();
    let weekly_quests: Vec<serde_json::Value> = QUEST_DEFINITIONS
        .iter()
        .filter(|d| d.cadence == "weekly")
        .map(|d| build_quest_view(d, &weekly_doc))
        .collect();

    let daily_percent = compute_daily_percent(&daily_doc);
    let milestones: Vec<serde_json::Value> = DAILY_MILESTONE_CHESTS
        .iter()
        .map(|&(pct, mlc, exp)| {
            let claimed = daily_doc.claimed_milestones.contains(&pct);
            let unlocked = daily_percent >= pct;
            let reward_mld = if pct == 100 { 2_i64 } else { 0_i64 };
            json!({
                "percent": pct,
                "reward_mlc": mlc,
                "reward_mld": reward_mld,
                "reward_exp": exp,
                "unlocked": unlocked,
                "claimed": claimed,
                "claimable": unlocked && !claimed,
            })
        })
        .collect();

    let ach_views = load_achievements_view(&db, &auth.user.id).await.unwrap_or_default();

    Ok(Json(json!({
        "daily_period": daily_key,
        "weekly_period": weekly_key,
        "daily_reset_at_ms": next_daily_ms,
        "weekly_reset_at_ms": next_weekly_ms,
        "next_daily_reset_ms": next_daily_ms,
        "next_weekly_reset_ms": next_weekly_ms,
        "daily_progress_percent": daily_percent,
        "daily_percent": daily_percent,
        "daily": daily_quests,
        "weekly": weekly_quests,
        "achievements": ach_views,
        "milestones": milestones,
    })))
}

#[derive(Deserialize)]
pub struct TrackQuestRequest {
    #[serde(alias = "code")]
    pub action_key: String,
    #[serde(default = "default_delta_1")]
    pub delta: u32,
}

fn default_delta_1() -> u32 {
    1
}

/// `POST /api/quests/track`
pub async fn track_quest(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<TrackQuestRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let key = req.action_key.trim().to_ascii_lowercase();
    if !matches!(
        key.as_str(),
        "checkin"
            | "exam_submit"
            | "mistake_review"
            | "lab_run"
            | "pomodoro_complete"
            | "social_interact"
    ) {
        return Err(AppError::validation(
            "INVALID_QUEST_ACTION",
            "Hành động nhiệm vụ không hợp lệ.",
        ));
    }
    let db = state.db.get().await?;
    let delta = req.delta.clamp(1, 5);
    record_quest_action(&db, &state.realtime, &auth.user.id, &key, delta).await?;
    Ok(Json(json!({ "ok": true, "action_key": key, "delta": delta })))
}

/// `POST /api/quests/{id}/claim`
pub async fn claim_quest(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(quest_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let def = QUEST_DEFINITIONS
        .iter()
        .find(|d| d.id == quest_id.trim())
        .ok_or_else(|| AppError::not_found("Không tìm thấy nhiệm vụ."))?;

    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (daily_key, weekly_key, _, _) = current_utc7_periods(now_ms);
    let period_key = if def.cadence == "daily" {
        daily_key
    } else {
        weekly_key
    };

    let pdoc = get_or_init_period_doc(&db, &auth.user.id, &period_key, def.cadence).await?;
    let progress = pdoc.progress.get(def.id).copied().unwrap_or(0);
    if progress < def.target {
        return Err(AppError::validation(
            "QUEST_INCOMPLETE",
            "Bạn chưa hoàn thành mục tiêu của nhiệm vụ này.",
        ));
    }

    let res = db
        .col::<UserQuestProgressDoc>("user_quests")
        .update_one(
            doc! {
                "user_id": &auth.user.id,
                "period_key": &period_key,
                "claimed_quest_ids": { "$ne": def.id },
            },
            doc! {
                "$addToSet": { "claimed_quest_ids": def.id },
                "$set": { "updated_at": now_iso(), "updated_at_ms": now_ms },
            },
        )
        .await?;

    if res.modified_count == 0 {
        return Err(AppError::conflict("Bạn đã nhận thưởng nhiệm vụ này rồi."));
    }

    let w_opt = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one(doc! { "user_id": &auth.user.id })
        .await
        .ok()
        .flatten();
    let buffs = compute_pet_buffs_for_wallet(w_opt.as_ref());
    let boosted_mlc = apply_bonus_pct_i64(def.reward_mlc, buffs.mlc_bonus_pct);
    let boosted_exp = apply_bonus_pct_u64(def.reward_exp, buffs.exp_bonus_pct);

    let outcome = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("quest:{}:{}:{}", auth.user.id, period_key, def.id),
            kind: "quest_reward".to_string(),
            delta_mlc: boosted_mlc,
            delta_mld: def.reward_mld,
            delta_exp: boosted_exp,
            metadata: json!({
                "quest_id": def.id,
                "period_key": period_key,
                "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
                "pet_exp_bonus_pct": buffs.exp_bonus_pct,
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
            build_wallet_ws_patch(&outcome.wallet, "quest_reward", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "quest_id": def.id,
        "awarded_mlc": boosted_mlc,
        "awarded_mld": def.reward_mld,
        "reward_mlc": boosted_mlc,
        "reward_mld": def.reward_mld,
        "reward_exp": boosted_exp,
        "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
        "pet_exp_bonus_pct": buffs.exp_bonus_pct,
        "wallet": outcome.wallet,
    })))
}

/// `POST /api/quests/claim-all` — Applies active Pet buff % consistently with `claim_quest`.
pub async fn claim_all_quests(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (daily_key, weekly_key, _, _) = current_utc7_periods(now_ms);

    let (daily_doc, weekly_doc) = tokio::try_join!(
        get_or_init_period_doc(&db, &auth.user.id, &daily_key, "daily"),
        get_or_init_period_doc(&db, &auth.user.id, &weekly_key, "weekly"),
    )?;

    let w_opt = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one(doc! { "user_id": &auth.user.id })
        .await
        .ok()
        .flatten();
    let buffs = compute_pet_buffs_for_wallet(w_opt.as_ref());

    let mut total_mlc = 0i64;
    let mut total_mld = 0i64;
    let mut total_exp = 0u64;
    let mut claimed_ids = Vec::new();
    let mut latest_wallet = None;

    for def in QUEST_DEFINITIONS {
        let (pdoc, pkey) = if def.cadence == "daily" {
            (&daily_doc, &daily_key)
        } else {
            (&weekly_doc, &weekly_key)
        };
        let cur = pdoc.progress.get(def.id).copied().unwrap_or(0);
        if cur < def.target || pdoc.claimed_quest_ids.iter().any(|x| x == def.id) {
            continue;
        }
        let upd = db
            .col::<UserQuestProgressDoc>("user_quests")
            .update_one(
                doc! {
                    "user_id": &auth.user.id,
                    "period_key": pkey,
                    "claimed_quest_ids": { "$ne": def.id },
                },
                doc! {
                    "$addToSet": { "claimed_quest_ids": def.id },
                    "$set": { "updated_at": now_iso(), "updated_at_ms": now_ms },
                },
            )
            .await?;
        if upd.modified_count > 0 {
            let boosted_mlc = apply_bonus_pct_i64(def.reward_mlc, buffs.mlc_bonus_pct);
            let boosted_exp = apply_bonus_pct_u64(def.reward_exp, buffs.exp_bonus_pct);
            let outcome = run_mlc_transaction(
                &db,
                MlcTxSpec {
                    user_id: auth.user.id.clone(),
                    idempotency_key: format!("quest:{}:{}:{}", auth.user.id, pkey, def.id),
                    kind: "quest_reward".to_string(),
                    delta_mlc: boosted_mlc,
                    delta_mld: def.reward_mld,
                    delta_exp: boosted_exp,
                    metadata: json!({
                        "quest_id": def.id,
                        "period_key": pkey,
                        "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
                        "pet_exp_bonus_pct": buffs.exp_bonus_pct,
                    }),
                    ..Default::default()
                },
            )
            .await?;
            total_mlc += boosted_mlc;
            total_mld += def.reward_mld;
            total_exp += boosted_exp;
            claimed_ids.push(def.id);
            latest_wallet = Some(outcome.wallet);
        }
    }

    if let Some(ref wallet) = latest_wallet {
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(wallet, "quest_claim_all", &[]),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "claimed_count": claimed_ids.len(),
        "claimed_ids": claimed_ids,
        "total_mlc": total_mlc,
        "total_mld": total_mld,
        "total_exp": total_exp,
        "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
        "pet_exp_bonus_pct": buffs.exp_bonus_pct,
        "wallet": latest_wallet,
    })))
}

/// `POST /api/quests/milestone/{pct}/claim` (pct in {25, 50, 75, 100}) — Applies active Pet buff %.
pub async fn claim_daily_milestone(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(pct): Path<u32>,
) -> AppResult<Json<serde_json::Value>> {
    let &(milestone_pct, reward_mlc, reward_exp) = DAILY_MILESTONE_CHESTS
        .iter()
        .find(|&&(p, _, _)| p == pct)
        .ok_or_else(|| AppError::bad_request("Mốc rương ngày phải là 25, 50, 75 hoặc 100."))?;

    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (daily_key, _, _, _) = current_utc7_periods(now_ms);
    let daily_doc = get_or_init_period_doc(&db, &auth.user.id, &daily_key, "daily").await?;
    let current_pct = compute_daily_percent(&daily_doc);
    if current_pct < milestone_pct {
        return Err(AppError::validation(
            "MILESTONE_LOCKED",
            format!("Bạn cần đạt {milestone_pct}% tiến độ nhiệm vụ ngày để mở rương này."),
        ));
    }

    let upd = db
        .col::<UserQuestProgressDoc>("user_quests")
        .update_one(
            doc! {
                "user_id": &auth.user.id,
                "period_key": &daily_key,
                "claimed_milestones": { "$ne": milestone_pct as i64 },
            },
            doc! {
                "$addToSet": { "claimed_milestones": milestone_pct as i64 },
                "$set": { "updated_at": now_iso(), "updated_at_ms": now_ms },
            },
        )
        .await?;

    if upd.modified_count == 0 {
        return Err(AppError::conflict("Rương mốc ngày này đã được mở rồi."));
    }

    let w_opt = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one(doc! { "user_id": &auth.user.id })
        .await
        .ok()
        .flatten();
    let buffs = compute_pet_buffs_for_wallet(w_opt.as_ref());
    let boosted_mlc = apply_bonus_pct_i64(reward_mlc, buffs.mlc_bonus_pct);
    let boosted_exp = apply_bonus_pct_u64(reward_exp, buffs.exp_bonus_pct);

    let reward_mld = if milestone_pct == 100 { 2_i64 } else { 0_i64 };
    let outcome = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!(
                "quest_milestone:{}:{}:{}",
                auth.user.id, daily_key, milestone_pct
            ),
            kind: "quest_milestone".to_string(),
            delta_mlc: boosted_mlc,
            delta_mld: reward_mld,
            delta_exp: boosted_exp,
            metadata: json!({
                "period_key": daily_key,
                "milestone_pct": milestone_pct,
                "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
                "pet_exp_bonus_pct": buffs.exp_bonus_pct,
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
            build_wallet_ws_patch(&outcome.wallet, "quest_milestone", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "percent": milestone_pct,
        "awarded_mlc": boosted_mlc,
        "awarded_mld": reward_mld,
        "reward_mlc": boosted_mlc,
        "reward_mld": reward_mld,
        "reward_exp": boosted_exp,
        "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
        "pet_exp_bonus_pct": buffs.exp_bonus_pct,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// PHASE 6 UNIFIED MOTIVATION LOOP SUMMARY (`GET /api/quests/motivation-summary`)
// =========================================================================

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct MotivationNextAction {
    pub id: String,
    pub label: String,
    pub reward_hint: String,
    pub href: String,
    pub category: String, // "quests" | "mistakes" | "labs" | "exams" | "shop" | "community"
}

/// Pure prioritized next-action builder based strictly on live user metrics (zero mock stats).
pub fn build_motivation_next_actions(
    quests_claimable_count: usize,
    mistakes_due_count: u64,
    labs_completed_count: u64,
    exams_completed_count: u64,
    joined_classes_count: u64,
    mlc_balance: i64,
) -> Vec<MotivationNextAction> {
    let mut actions = Vec::new();
    if quests_claimable_count > 0 {
        actions.push(MotivationNextAction {
            id: "claim_quests".into(),
            label: format!("Nhận thưởng {quests_claimable_count} nhiệm vụ & rương đã hoàn thành"),
            reward_hint: "+MLC & EXP (kèm buff Thú cưng)".into(),
            href: "/quests".into(),
            category: "quests".into(),
        });
    }
    if mistakes_due_count > 0 {
        actions.push(MotivationNextAction {
            id: "review_due_mistakes".into(),
            label: format!("Ôn ngay {mistakes_due_count} câu sai đến hạn lặp lại ngắt quãng"),
            reward_hint: "+45 MLC & +70 EXP nhiệm vụ ngày".into(),
            href: "/exams?tab=history&spaced=1".into(),
            category: "mistakes".into(),
        });
    }
    if labs_completed_count == 0 {
        actions.push(MotivationNextAction {
            id: "try_interactive_lab".into(),
            label: "Thực hành 1 mô phỏng 2D/3D & vượt Quiz kiểm chứng".into(),
            reward_hint: "+30 MLC & +40 EXP mỗi mô phỏng".into(),
            href: "/library".into(),
            category: "labs".into(),
        });
    } else {
        actions.push(MotivationNextAction {
            id: "explore_more_labs".into(),
            label: "Khám phá thêm phòng thí nghiệm mô phỏng mới".into(),
            reward_hint: "+30 MLC & +40 EXP khi vượt Quiz".into(),
            href: "/library?status=uncompleted".into(),
            category: "labs".into(),
        });
    }
    if exams_completed_count == 0 {
        actions.push(MotivationNextAction {
            id: "take_public_exam".into(),
            label: "Thử sức 1 đề thi công khai trong Kho Đề".into(),
            reward_hint: "+40 MLC & +60 EXP nhiệm vụ ngày".into(),
            href: "/exams?tab=public".into(),
            category: "exams".into(),
        });
    }
    if joined_classes_count == 0 {
        actions.push(MotivationNextAction {
            id: "join_community".into(),
            label: "Khám phá lớp học công khai hoặc phòng học tập trung".into(),
            reward_hint: "+25 MLC & +35 EXP khi tương tác".into(),
            href: "/community?tab=discover".into(),
            category: "community".into(),
        });
    }
    if mlc_balance >= 100 {
        actions.push(MotivationNextAction {
            id: "upgrade_shop_pet".into(),
            label: "Nâng cấp Thú cưng hoặc mở khóa vật phẩm tăng buff".into(),
            reward_hint: "Tăng % thưởng MLC & EXP vĩnh viễn".into(),
            href: "/shop".into(),
            category: "shop".into(),
        });
    }
    actions.truncate(4);
    actions
}

/// `GET /api/quests/motivation-summary` — Single parallel live snapshot connecting the 4-stage
/// MetaLearn Motivation Loop (Learn -> Earn EXP/MLC -> Upgrade Pet/Inventory -> Shine in Community).
pub async fn get_motivation_summary(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let uid = &auth.user.id;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (daily_key, weekly_key, _, _) = current_utc7_periods(now_ms);

    let wallet_col = db.col::<UserWalletDoc>("user_wallets");
    let lab_col = db.col::<Document>("lab_progress");
    let sub_col = db.col::<Document>("submissions");
    let mistake_col = db.col::<Document>("mistake_notebook");
    let class_col = db.col::<Document>("classes");

    let (
        wallet_res,
        daily_res,
        weekly_res,
        labs_res,
        exams_res,
        mistakes_res,
        classes_res,
    ) = tokio::join!(
        wallet_col.find_one(doc! { "user_id": uid }),
        get_or_init_period_doc(&db, uid, &daily_key, "daily"),
        get_or_init_period_doc(&db, uid, &weekly_key, "weekly"),
        lab_col.count_documents(doc! { "user_id": uid, "quiz_passed": true }),
        sub_col.count_documents(doc! { "student_id": uid }),
        mistake_col.count_documents(doc! {
            "user_id": uid,
            "mastered": false,
            "next_review_at_ms": { "$lte": now_ms },
        }),
        class_col.count_documents(doc! {
            "is_disbanded": { "$ne": true },
            "$or": [
                { "student_ids": uid },
                { "teacher_id": uid },
                { "co_teacher_ids": uid },
            ]
        }),
    );

    let wallet_opt = wallet_res.ok().flatten();
    let daily_doc = daily_res?;
    let weekly_doc = weekly_res?;
    let labs_completed_count = labs_res.unwrap_or(0);
    let exams_completed_count = exams_res.unwrap_or(0);
    let mistakes_due_count = mistakes_res.unwrap_or(0);
    let joined_classes_count = classes_res.unwrap_or(0);

    let exp = wallet_opt.as_ref().map(|w| w.exp).unwrap_or(0);
    let mlc_balance = wallet_opt.as_ref().map(|w| w.balance).unwrap_or(0);
    let streak_days = wallet_opt.as_ref().map(|w| w.daily_streak).unwrap_or(0);
    let level_info = compute_rpg_level(exp);
    let pet_buffs = compute_pet_buffs_for_wallet(wallet_opt.as_ref());
    let pet_id = if !pet_buffs.pet_id.is_empty() {
        Some(pet_buffs.pet_id.clone())
    } else {
        None
    };
    let pet_stage = if pet_id.is_some() { pet_buffs.stage } else { 0 };

    let all_catalog = catalog_registry::all_items();
    let total_catalog_count = all_catalog.len();
    let owned_items_count = match wallet_opt.as_ref() {
        Some(w) => all_catalog
            .iter()
            .filter(|it| it.free || catalog_registry::is_item_owned(&w.owned_items, it.id))
            .count(),
        None => all_catalog.iter().filter(|it| it.free).count(),
    };

    let daily_defs: Vec<&QuestDefinition> = QUEST_DEFINITIONS
        .iter()
        .filter(|d| d.cadence == "daily")
        .collect();
    let quests_total_today = daily_defs.len();
    let quests_completed_today = daily_defs
        .iter()
        .filter(|d| daily_doc.progress.get(d.id).copied().unwrap_or(0) >= d.target)
        .count();

    let daily_claimable = daily_defs
        .iter()
        .filter(|d| {
            daily_doc.progress.get(d.id).copied().unwrap_or(0) >= d.target
                && !daily_doc.claimed_quest_ids.iter().any(|x| x == d.id)
        })
        .count();
    let weekly_claimable = QUEST_DEFINITIONS
        .iter()
        .filter(|d| d.cadence == "weekly")
        .filter(|d| {
            weekly_doc.progress.get(d.id).copied().unwrap_or(0) >= d.target
                && !weekly_doc.claimed_quest_ids.iter().any(|x| x == d.id)
        })
        .count();
    let daily_pct = compute_daily_percent(&daily_doc);
    let milestones_claimable = DAILY_MILESTONE_CHESTS
        .iter()
        .filter(|&&(pct, _, _)| daily_pct >= pct && !daily_doc.claimed_milestones.contains(&pct))
        .count();
    let quests_claimable_count = daily_claimable + weekly_claimable + milestones_claimable;

    let next_actions = build_motivation_next_actions(
        quests_claimable_count,
        mistakes_due_count,
        labs_completed_count,
        exams_completed_count,
        joined_classes_count,
        mlc_balance,
    );

    let payload = json!({
        "streak_days": streak_days,
        "level_info": level_info,
        "exp": exp,
        "mlc_balance": mlc_balance,
        "owned_items_count": owned_items_count,
        "total_catalog_count": total_catalog_count,
        "pet_id": pet_id,
        "pet_stage": pet_stage,
        "pet_buffs": pet_buffs,
        "quests_claimable_count": quests_claimable_count,
        "quests_completed_today": quests_completed_today,
        "quests_total_today": quests_total_today,
        "labs_completed_count": labs_completed_count,
        "exams_completed_count": exams_completed_count,
        "mistakes_due_count": mistakes_due_count,
        "joined_classes_count": joined_classes_count,
        "next_actions": next_actions,
    });

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

// =========================================================================
// PHASE 7 — ROTATING MONTHLY STUDY PASS (12 THEMES, 280 MLD PREMIUM) & 5-BRANCH ACHIEVEMENTS
// =========================================================================

pub const STUDY_PASS_SEASON_ID: &str = "S7-MONTHLY";
#[allow(dead_code)]
pub const STUDY_PASS_SEASON_NAME: &str = "Vé Học Tập Theo Tháng · MetaLearn v7";
pub const STUDY_PASS_PREMIUM_COST_MLD: i64 = 280;

pub struct MonthlyPassThemeSpec {
    #[allow(dead_code)]
    pub month: u32,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub colors: [&'static str; 3],
    pub premium_capstone_item_id: &'static str,
    pub premium_capstone_item_name: &'static str,
}

/// 12 rotating monthly Study Pass themes automatically selected from UTC+7 `YYYY-MM`.
pub const MONTHLY_PASS_THEMES: &[MonthlyPassThemeSpec] = &[
    MonthlyPassThemeSpec { month: 1, name: "Tháng 1 · Khởi Nguyên Ánh Sáng", subtitle: "Bứt phá đầu năm với tinh thần kỷ luật mới", colors: ["#1E3A8A", "#3B82F6", "#38BDF8"], premium_capstone_item_id: "v7_thm_ve_hoc_tap_mua_xuan", premium_capstone_item_name: "Giao diện động Sắc Xuân Học Đường" },
    MonthlyPassThemeSpec { month: 2, name: "Tháng 2 · Hoa Xuân Khai Trí", subtitle: "Gieo hạt tri thức, đón lộc thành công", colors: ["#881337", "#F43F5E", "#FBBF24"], premium_capstone_item_id: "v7_frm_ve_hoc_tap_mua_xuan", premium_capstone_item_name: "Khung đại diện Sắc Xuân Học Đường" },
    MonthlyPassThemeSpec { month: 3, name: "Tháng 3 · Thanh Xuân Bứt Tốc", subtitle: "Năng lượng tuổi trẻ chinh phục mục tiêu", colors: ["#065F46", "#10B981", "#34D399"], premium_capstone_item_id: "v7_trl_ve_hoc_tap_mua_xuan", premium_capstone_item_name: "Vệt con trỏ Sắc Xuân Học Đường" },
    MonthlyPassThemeSpec { month: 4, name: "Tháng 4 · Mưa Sao Luyện Đề", subtitle: "Tăng tốc ôn luyện cho kỳ thi giữa kỳ", colors: ["#312E81", "#6366F1", "#A855F7"], premium_capstone_item_id: "v7_thm_ve_hoc_tap_mua_he", premium_capstone_item_name: "Giao diện động Sóng Biển Mùa Hè" },
    MonthlyPassThemeSpec { month: 5, name: "Tháng 5 · Phượng Đỏ Chinh Phục", subtitle: "Nước rút rực rỡ mùa thi cuối năm", colors: ["#7C2D12", "#EA580C", "#FACC15"], premium_capstone_item_id: "v7_frm_ve_hoc_tap_mua_he", premium_capstone_item_name: "Khung đại diện Sóng Biển Mùa Hè" },
    MonthlyPassThemeSpec { month: 6, name: "Tháng 6 · Sóng Biển Mùa Hè", subtitle: "Học tập sảng khoái, giữ vững phong độ", colors: ["#0C4A6E", "#0284C7", "#22D3EE"], premium_capstone_item_id: "v7_trl_ve_hoc_tap_mua_he", premium_capstone_item_name: "Vệt con trỏ Sóng Biển Mùa Hè" },
    MonthlyPassThemeSpec { month: 7, name: "Tháng 7 · Thiên Hà Mùa Hạ", subtitle: "Khám phá tri thức khoa học không giới hạn", colors: ["#1E1B4B", "#4F46E5", "#EC4899"], premium_capstone_item_id: "v7_thm_ve_hoc_tap_mua_thu", premium_capstone_item_name: "Giao diện động Lá Phong Mùa Thu" },
    MonthlyPassThemeSpec { month: 8, name: "Tháng 8 · Khởi Động Năm Học Mới", subtitle: "Chuẩn bị hành trang vững vàng trước thềm năm học", colors: ["#78350F", "#D97706", "#FDE047"], premium_capstone_item_id: "v7_frm_ve_hoc_tap_mua_thu", premium_capstone_item_name: "Khung đại diện Lá Phong Mùa Thu" },
    MonthlyPassThemeSpec { month: 9, name: "Tháng 9 · Mùa Thu Tựu Trường", subtitle: "Sắc vàng lá phong và khởi đầu rực rỡ", colors: ["#92400E", "#F59E0B", "#FB923C"], premium_capstone_item_id: "v7_trl_ve_hoc_tap_mua_thu", premium_capstone_item_name: "Vệt con trỏ Lá Phong Mùa Thu" },
    MonthlyPassThemeSpec { month: 10, name: "Tháng 10 · Học Giả Ánh Trăng", subtitle: "Tập trung sâu và bứt phá bảng xếp hạng", colors: ["#3B0764", "#9333EA", "#F472B6"], premium_capstone_item_id: "v7_thm_ve_hoc_tap_mua_dong", premium_capstone_item_name: "Giao diện động Băng Đăng Mùa Đông" },
    MonthlyPassThemeSpec { month: 11, name: "Tháng 11 · Tri Ân & Tỏa Sáng", subtitle: "Khẳng định năng lực bằng những cột mốc thực chất", colors: ["#14532D", "#16A34A", "#4ADE80"], premium_capstone_item_id: "v7_frm_ve_hoc_tap_mua_dong", premium_capstone_item_name: "Khung đại diện Băng Đăng Mùa Đông" },
    MonthlyPassThemeSpec { month: 12, name: "Tháng 12 · Băng Đăng Siêu Việt", subtitle: "Về đích ngoạn mục tổng kết năm học tập", colors: ["#0F172A", "#0EA5E9", "#A5F3FC"], premium_capstone_item_id: "v7_trl_ve_hoc_tap_mua_dong", premium_capstone_item_name: "Vệt con trỏ Băng Đăng Mùa Đông" },
];

pub fn current_monthly_pass_key_and_theme(now_ms: i64) -> (String, &'static MonthlyPassThemeSpec) {
    let offset = FixedOffset::east_opt(7 * 3600).expect("UTC+7");
    let vn = Utc
        .timestamp_millis_opt(now_ms)
        .single()
        .unwrap_or_else(Utc::now)
        .with_timezone(&offset);
    let month_key = format!("{:04}-{:02}", vn.year(), vn.month());
    let idx = (vn.month().saturating_sub(1) as usize) % MONTHLY_PASS_THEMES.len();
    (month_key, &MONTHLY_PASS_THEMES[idx])
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct StudyPassTierDef {
    pub tier: u32,
    pub xp_required: u64,
    pub title: &'static str,
    pub reward_mlc: i64,
    pub reward_mld: i64,
    pub reward_exp: u64,
    pub reward_item_id: Option<&'static str>,
    pub reward_item_name: Option<&'static str>,
    pub highlight: bool,
}

pub const STUDY_PASS_TIERS: &[StudyPassTierDef] = &[
    StudyPassTierDef {
        tier: 1,
        xp_required: 100,
        title: "Khởi Bước Kỷ Luật",
        reward_mlc: 80,
        reward_mld: 0,
        reward_exp: 80,
        reward_item_id: None,
        reward_item_name: None,
        highlight: false,
    },
    StudyPassTierDef {
        tier: 2,
        xp_required: 250,
        title: "Nhịp Điệu Tập Trung",
        reward_mlc: 120,
        reward_mld: 1,
        reward_exp: 120,
        reward_item_id: None,
        reward_item_name: None,
        highlight: false,
    },
    StudyPassTierDef {
        tier: 3,
        xp_required: 450,
        title: "Danh Hiệu Học Giả Mùa 6",
        reward_mlc: 150,
        reward_mld: 1,
        reward_exp: 150,
        reward_item_id: Some("title_chu_ky_tap_trung"),
        reward_item_name: Some("Danh hiệu: Chu Kỳ Tập Trung"),
        highlight: true,
    },
    StudyPassTierDef {
        tier: 4,
        xp_required: 700,
        title: "Bứt Phá Luyện Đề",
        reward_mlc: 200,
        reward_mld: 2,
        reward_exp: 180,
        reward_item_id: None,
        reward_item_name: None,
        highlight: false,
    },
    StudyPassTierDef {
        tier: 5,
        xp_required: 1000,
        title: "Huy Hiệu Cực Quang",
        reward_mlc: 260,
        reward_mld: 3,
        reward_exp: 240,
        reward_item_id: Some("badge_pha_le_cuc_quang"),
        reward_item_name: Some("Huy hiệu: Pha Lê Cực Quang"),
        highlight: true,
    },
    StudyPassTierDef {
        tier: 6,
        xp_required: 1400,
        title: "Bền Bỉ Mỗi Ngày",
        reward_mlc: 320,
        reward_mld: 3,
        reward_exp: 280,
        reward_item_id: None,
        reward_item_name: None,
        highlight: false,
    },
    StudyPassTierDef {
        tier: 7,
        xp_required: 1850,
        title: "Danh Hiệu Cực Quang",
        reward_mlc: 400,
        reward_mld: 4,
        reward_exp: 350,
        reward_item_id: Some("title_cuc_quang_bac_cuc"),
        reward_item_name: Some("Danh hiệu: Cực Quang Phương Bắc"),
        highlight: true,
    },
    StudyPassTierDef {
        tier: 8,
        xp_required: 2350,
        title: "Kho Báu Tri Thức",
        reward_mlc: 480,
        reward_mld: 5,
        reward_exp: 420,
        reward_item_id: None,
        reward_item_name: None,
        highlight: false,
    },
    StudyPassTierDef {
        tier: 9,
        xp_required: 2900,
        title: "Chạm Đỉnh Tinh Hoa",
        reward_mlc: 600,
        reward_mld: 6,
        reward_exp: 500,
        reward_item_id: Some("badge_de_vuong_tri_thuc"),
        reward_item_name: Some("Huy hiệu: Đế Vương Tri Thức"),
        highlight: true,
    },
    StudyPassTierDef {
        tier: 10,
        xp_required: 3500,
        title: "Vương Miện Tối Thượng Mùa 6",
        reward_mlc: 1000,
        reward_mld: 10,
        reward_exp: 800,
        reward_item_id: Some("vault_quantum_prism_frame"),
        reward_item_name: Some("Khung Lăng Kính Lượng Tử"),
        highlight: true,
    },
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserStudyPassDoc {
    #[serde(default)]
    pub id: String,
    pub user_id: String,
    pub season_id: String,
    #[serde(default)]
    pub bonus_xp: u64,
    #[serde(default)]
    pub claimed_tiers: Vec<u32>,
    #[serde(default)]
    pub claimed_premium_tiers: Vec<u32>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub updated_at_ms: i64,
}

/// Computes live Study Pass XP from Pomodoro sessions, Exam submissions, Daily streak & tracked quest bonus XP.
pub fn compute_study_pass_xp(
    pomodoro_completed: u64,
    exams_submitted: u64,
    daily_streak: u32,
    bonus_xp: u64,
) -> u64 {
    let from_pomodoro = pomodoro_completed.saturating_mul(40);
    let from_exams = exams_submitted.saturating_mul(60);
    let from_streak = (daily_streak as u64).saturating_mul(25);
    // Use max of activity-derived XP vs incremental bonus XP to avoid double-counting while staying generous
    let derived = from_pomodoro
        .saturating_add(from_exams)
        .saturating_add(from_streak);
    derived.max(bonus_xp) + (bonus_xp / 4)
}

pub fn resolve_study_pass_tier(xp: u64) -> u32 {
    let mut tier = 0u32;
    for def in STUDY_PASS_TIERS {
        if xp >= def.xp_required {
            tier = def.tier;
        }
    }
    tier
}

async fn get_or_init_study_pass_doc(
    db: &mongodb::Database,
    user_id: &str,
    season_id: &str,
) -> AppResult<UserStudyPassDoc> {
    let col = db.collection::<UserStudyPassDoc>("user_study_pass");
    if let Some(existing) = col
        .find_one(doc! { "user_id": user_id, "season_id": season_id })
        .await?
    {
        return Ok(existing);
    }
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let fresh = UserStudyPassDoc {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        season_id: season_id.to_string(),
        bonus_xp: 0,
        claimed_tiers: Vec::new(),
        claimed_premium_tiers: Vec::new(),
        created_at: now.clone(),
        updated_at: now,
        updated_at_ms: now_ms,
    };
    let _ = col.insert_one(&fresh).await;
    Ok(col
        .find_one(doc! { "user_id": user_id, "season_id": season_id })
        .await?
        .unwrap_or(fresh))
}

async fn build_study_pass_payload(
    db: &mongodb::Database,
    user_id: &str,
) -> AppResult<serde_json::Value> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (month_key, theme) = current_monthly_pass_key_and_theme(now_ms);
    let season_id = format!("PASS-{month_key}");

    let wallet_col = db.col::<UserWalletDoc>("user_wallets");
    let focus_col = db.col::<Document>("focus_sessions");
    let sub_col = db.col::<Document>("submissions");
    let (pass_doc_res, wallet_res, pomodoro_res, exams_res) = tokio::join!(
        get_or_init_study_pass_doc(db, user_id, &season_id),
        wallet_col.find_one(doc! { "user_id": user_id }),
        focus_col.count_documents(doc! { "user_id": user_id, "completed": true }),
        sub_col.count_documents(doc! { "student_id": user_id }),
    );

    let pass_doc = pass_doc_res?;
    let wallet_opt = wallet_res.ok().flatten();
    let is_premium = wallet_opt
        .as_ref()
        .map(|w| w.study_pass_premium_months.iter().any(|m| m == &month_key))
        .unwrap_or(false);
    let pomodoro_count = pomodoro_res.unwrap_or(0);
    let exams_count = exams_res.unwrap_or(0);
    let daily_streak = wallet_opt.as_ref().map(|w| w.daily_streak).unwrap_or(0);

    let total_xp = compute_study_pass_xp(pomodoro_count, exams_count, daily_streak, pass_doc.bonus_xp);
    let current_tier = resolve_study_pass_tier(total_xp);
    let max_xp = STUDY_PASS_TIERS.last().map(|t| t.xp_required).unwrap_or(3500);
    let next_tier_def = STUDY_PASS_TIERS.iter().find(|t| t.xp_required > total_xp);

    let tiers: Vec<serde_json::Value> = STUDY_PASS_TIERS
        .iter()
        .map(|t| {
            let unlocked = total_xp >= t.xp_required;
            let claimed = pass_doc.claimed_tiers.contains(&t.tier);
            let premium_claimed = pass_doc.claimed_premium_tiers.contains(&t.tier);
            let prem_mlc = t.reward_mlc.saturating_mul(2);
            let prem_mld = (t.reward_mld.saturating_mul(2)).max(2);
            let (prem_item_id, prem_item_name) = if t.tier == 10 {
                (Some(theme.premium_capstone_item_id), Some(theme.premium_capstone_item_name))
            } else if t.tier == 5 {
                (Some("chest_tinh_anh_lam"), Some("Rương Tinh Anh Lam Ngọc"))
            } else {
                (None, None)
            };
            json!({
                "tier": t.tier,
                "xp_required": t.xp_required,
                "title": t.title,
                "reward_mlc": t.reward_mlc,
                "reward_mld": t.reward_mld,
                "reward_exp": t.reward_exp,
                "reward_item_id": t.reward_item_id,
                "reward_item_name": t.reward_item_name,
                "premium_reward_mlc": prem_mlc,
                "premium_reward_mld": prem_mld,
                "premium_reward_item_id": prem_item_id,
                "premium_reward_item_name": prem_item_name,
                "highlight": t.highlight,
                "unlocked": unlocked,
                "claimed": claimed,
                "claimable": unlocked && !claimed,
                "premium_claimed": premium_claimed,
                "premium_claimable": is_premium && unlocked && !premium_claimed,
            })
        })
        .collect();

    let claimable_count = tiers
        .iter()
        .filter(|t| {
            t.get("claimable").and_then(|v| v.as_bool()).unwrap_or(false)
                || t.get("premium_claimable")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false)
        })
        .count();

    Ok(json!({
        "season_id": season_id,
        "month_key": month_key,
        "season_name": theme.name,
        "theme_subtitle": theme.subtitle,
        "theme_colors": theme.colors,
        "is_premium": is_premium,
        "premium_price_mld": STUDY_PASS_PREMIUM_COST_MLD,
        "total_xp": total_xp,
        "max_xp": max_xp,
        "current_tier": current_tier,
        "max_tier": STUDY_PASS_TIERS.len(),
        "next_tier": next_tier_def.map(|t| t.tier),
        "next_tier_xp": next_tier_def.map(|t| t.xp_required),
        "claimable_count": claimable_count,
        "sources": {
            "pomodoro_completed": pomodoro_count,
            "exams_submitted": exams_count,
            "daily_streak": daily_streak,
            "bonus_xp": pass_doc.bonus_xp,
        },
        "claimed_tiers": pass_doc.claimed_tiers,
        "claimed_premium_tiers": pass_doc.claimed_premium_tiers,
        "tiers": tiers,
    }))
}

/// `GET /api/quests/study-pass` — Live rotating Monthly Study Pass (`YYYY-MM`) with Free & Premium tracks.
pub async fn get_study_pass(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let payload = build_study_pass_payload(&db, &auth.user.id).await?;
    Ok(Json(payload))
}

#[derive(Deserialize, Default)]
pub struct ActivateStudyPassPremiumRequest {
    #[serde(default)]
    #[allow(dead_code)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/quests/study-pass/activate-premium` — Unlocks current month's Premium Study Pass track for `280 MLD` atomically.
pub async fn activate_study_pass_premium(
    State(state): State<AppState>,
    auth: AuthUser,
    body: Option<Json<ActivateStudyPassPremiumRequest>>,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (month_key, theme) = current_monthly_pass_key_and_theme(now_ms);
    let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;

    if wallet.study_pass_premium_months.iter().any(|m| m == &month_key) {
        let pass = build_study_pass_payload(&db, &auth.user.id).await?;
        return Ok(Json(json!({
            "ok": true,
            "is_premium": true,
            "already_active": true,
            "month_key": month_key,
            "message": "Vé Học Tập Cao Cấp tháng này đã được kích hoạt!",
            "study_pass": pass,
            "wallet": wallet,
        })));
    }

    if wallet.mld_balance < STUDY_PASS_PREMIUM_COST_MLD {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức không đủ để mở Vé Cao Cấp (cần {STUDY_PASS_PREMIUM_COST_MLD} MLD, hiện có {} MLD).",
                wallet.mld_balance
            ),
        ));
    }

    let _ = body;
    let idemp = format!("study_pass_premium:{}:{month_key}", auth.user.id);
    let outcome = crate::economy_tx::run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "STUDY_PASS_PREMIUM_ACTIVATE".to_string(),
            delta_mld: -STUDY_PASS_PREMIUM_COST_MLD,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "month_key": &month_key,
                "theme_name": theme.name,
                "title_vi": format!("Kích hoạt Vé Học Tập Cao Cấp ({})", theme.name),
            }),
            ..Default::default()
        },
    )
    .await?;

    db.col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! { "$addToSet": { "study_pass_premium_months": &month_key } },
        )
        .await?;
    let mut updated_wallet = outcome.wallet;
    if !updated_wallet.study_pass_premium_months.contains(&month_key) {
        updated_wallet.study_pass_premium_months.push(month_key.clone());
    }
    state.cache.put_wallet_hot(&updated_wallet).await;
    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&updated_wallet, "study_pass_premium", &[]),
        ),
    );

    let pass = build_study_pass_payload(&db, &auth.user.id).await?;
    Ok(Json(json!({
        "ok": true,
        "is_premium": true,
        "month_key": month_key,
        "cost_mld": STUDY_PASS_PREMIUM_COST_MLD,
        "message": format!("Kích hoạt thành công Vé Cao Cấp — {}!", theme.name),
        "study_pass": pass,
        "balance": updated_wallet.balance,
        "mld_balance": updated_wallet.mld_balance,
        "wallet": updated_wallet,
    })))
}

#[derive(Deserialize)]
pub struct ClaimStudyPassTierRequest {
    pub tier: u32,
    #[serde(default)]
    pub track: Option<String>, // "free" | "premium"
}

/// `POST /api/quests/study-pass/claim` — Idempotently claims an unlocked Monthly Study Pass Free or Premium tier.
pub async fn claim_study_pass_tier(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<ClaimStudyPassTierRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let tier_def = STUDY_PASS_TIERS
        .iter()
        .find(|t| t.tier == req.tier)
        .ok_or_else(|| {
            AppError::validation("INVALID_TIER", "Cấp độ Study Pass không hợp lệ (1–10).")
        })?;

    let is_premium_track = req
        .track
        .as_deref()
        .map(|t| t.trim().eq_ignore_ascii_case("premium"))
        .unwrap_or(false);

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (month_key, theme) = current_monthly_pass_key_and_theme(now_ms);
    let season_id = format!("PASS-{month_key}");

    let _ = get_or_init_study_pass_doc(&db, &auth.user.id, &season_id).await?;
    let pass_snapshot = build_study_pass_payload(&db, &auth.user.id).await?;
    let total_xp = pass_snapshot
        .get("total_xp")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    if total_xp < tier_def.xp_required {
        return Err(AppError::validation(
            "STUDY_PASS_LOCKED",
            format!(
                "Bạn cần tích lũy đủ {} điểm Học tập để mở khóa Cấp {}.",
                tier_def.xp_required, tier_def.tier
            ),
        ));
    }

    if is_premium_track {
        let is_prem = pass_snapshot
            .get("is_premium")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if !is_prem {
            return Err(AppError::forbidden(
                "PREMIUM_PASS_REQUIRED",
                "Bạn cần kích hoạt Vé Học Tập Cao Cấp tháng này (280 MLD) để nhận phần thưởng nhánh Cao Cấp.",
            ));
        }
    }

    let now = now_iso();
    let col = db.collection::<UserStudyPassDoc>("user_study_pass");
    let claim_field = if is_premium_track {
        "claimed_premium_tiers"
    } else {
        "claimed_tiers"
    };
    let upd = col
        .update_one(
            doc! {
                "user_id": &auth.user.id,
                "season_id": &season_id,
                claim_field: { "$ne": tier_def.tier as i32 },
            },
            doc! {
                "$addToSet": { claim_field: tier_def.tier as i32 },
                "$set": { "updated_at": &now, "updated_at_ms": now_ms },
            },
        )
        .await?;

    if upd.modified_count == 0 {
        return Err(AppError::conflict(
            "Bạn đã nhận phần thưởng mốc Study Pass này rồi.",
        ));
    }

    let (award_mlc, award_mld, grant_items, inv_grants, item_name_opt) = if is_premium_track {
        let mlc = tier_def.reward_mlc.saturating_mul(2);
        let mld = tier_def.reward_mld.saturating_mul(2).max(2);
        let (gi, ig, nm) = if tier_def.tier == 10 {
            (
                vec![theme.premium_capstone_item_id.to_string()],
                vec![(theme.premium_capstone_item_id.to_string(), 1, "pass".to_string())],
                Some(theme.premium_capstone_item_name),
            )
        } else if tier_def.tier == 5 {
            (
                Vec::new(),
                vec![("chest_tinh_anh_lam".to_string(), 1, "pass".to_string())],
                Some("Rương Tinh Anh Lam Ngọc"),
            )
        } else {
            (Vec::new(), Vec::new(), None)
        };
        (mlc, mld, gi, ig, nm)
    } else {
        let gi: Vec<String> = tier_def
            .reward_item_id
            .map(|s| vec![s.to_string()])
            .unwrap_or_default();
        let ig: Vec<(String, u32, String)> = gi
            .iter()
            .map(|id| (id.clone(), 1, "pass".to_string()))
            .collect();
        (
            tier_def.reward_mlc,
            tier_def.reward_mld,
            gi,
            ig,
            tier_def.reward_item_name,
        )
    };

    let track_key = if is_premium_track { "premium" } else { "free" };
    let outcome = crate::economy_tx::run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!(
                "study_pass:{}:{}:{track_key}:tier:{}",
                season_id, auth.user.id, tier_def.tier
            ),
            kind: "study_pass_reward".to_string(),
            delta_mlc: award_mlc,
            delta_mld: award_mld,
            delta_exp: tier_def.reward_exp,
            grant_items: grant_items.clone(),
            inventory_grants: inv_grants,
            metadata: json!({
                "season_id": season_id,
                "month_key": month_key,
                "track": track_key,
                "tier": tier_def.tier,
                "title": tier_def.title,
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
            build_wallet_ws_patch(&outcome.wallet, "study_pass_reward", &grant_items),
        ),
    );

    let updated_pass = build_study_pass_payload(&db, &auth.user.id).await?;
    Ok(Json(json!({
        "ok": true,
        "tier": tier_def.tier,
        "track": track_key,
        "title": tier_def.title,
        "awarded_mlc": award_mlc,
        "awarded_mld": award_mld,
        "awarded_exp": tier_def.reward_exp,
        "awarded_items": grant_items,
        "reward_item_name": item_name_opt,
        "study_pass": updated_pass,
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// AUTO ACHIEVEMENTS ENGINE (REAL MONGODB + IDEMPOTENT AUTO-GRANT)
// =========================================================================

#[derive(Debug, Clone, Copy, Serialize)]
pub struct AchievementDef {
    pub id: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    pub category: &'static str, // "streak" | "exam" | "shop" | "focus"
    pub target: u64,
    pub reward_mlc: i64,
    pub reward_mld: i64,
    pub reward_item_id: Option<&'static str>,
    pub reward_item_name: Option<&'static str>,
}

pub const ACHIEVEMENT_DEFS: &[AchievementDef] = &[
    AchievementDef {
        id: "streak_7",
        title: "Ngọn Lửa 7 Ngày",
        description: "Duy trì chuỗi điểm danh học tập liên tiếp 7 ngày.",
        category: "streak",
        target: 7,
        reward_mlc: 150,
        reward_mld: 2,
        reward_item_id: Some("badge_ngon_lua_nho"),
        reward_item_name: Some("Huy hiệu: Ngọn Lửa Bền Bỉ"),
    },
    AchievementDef {
        id: "streak_30",
        title: "Kỷ Luật 30 Ngày Bất Bại",
        description: "Duy trì chuỗi học tập liên tiếp suốt 30 ngày.",
        category: "streak",
        target: 30,
        reward_mlc: 600,
        reward_mld: 8,
        reward_item_id: Some("title_nguoi_giu_chuoi"),
        reward_item_name: Some("Danh hiệu: Người Giữ Chuỗi Bất Bại"),
    },
    AchievementDef {
        id: "perfect_score_10",
        title: "Điểm 10 Tuyệt Đối",
        description: "Đạt điểm tối đa 10/10 (100%) trong một bài thi bất kỳ.",
        category: "exam",
        target: 1,
        reward_mlc: 200,
        reward_mld: 3,
        reward_item_id: Some("badge_vuong_mien_vang"),
        reward_item_name: Some("Huy hiệu: Vương Miện Hoàng Kim"),
    },
    AchievementDef {
        id: "exams_10",
        title: "Chiến Binh 10 Đề Thi",
        description: "Chinh phục thành công 10 đề thi hoặc bài luyện tập.",
        category: "exam",
        target: 10,
        reward_mlc: 250,
        reward_mld: 3,
        reward_item_id: Some("title_chien_binh_on_thi"),
        reward_item_name: Some("Danh hiệu: Chiến Binh Ôn Thi"),
    },
    AchievementDef {
        id: "exams_50",
        title: "Đại Kiện Tướng 50 Đề Thi",
        description: "Hoàn thành 50 đề thi trên toàn hệ thống MetaLearn.",
        category: "exam",
        target: 50,
        reward_mlc: 800,
        reward_mld: 10,
        reward_item_id: Some("title_huyen_thoai_meta"),
        reward_item_name: Some("Danh hiệu: Huyền Thoại MetaLearn"),
    },
    AchievementDef {
        id: "shop_collector_20",
        title: "Nhà Sưu Tầm Cửa Hàng",
        description: "Sở hữu từ 20 vật phẩm trang trí & âm thanh trở lên.",
        category: "shop",
        target: 20,
        reward_mlc: 300,
        reward_mld: 4,
        reward_item_id: Some("badge_kim_cuong_lam"),
        reward_item_name: Some("Huy hiệu: Kim Cương Lam Ngọc"),
    },
    AchievementDef {
        id: "pomodoro_10",
        title: "Bậc Thầy Tập Trung",
        description: "Hoàn thành 10 phiên học sâu Pomodoro.",
        category: "focus",
        target: 10,
        reward_mlc: 200,
        reward_mld: 2,
        reward_item_id: Some("title_bac_thay_pomodoro"),
        reward_item_name: Some("Danh hiệu: Bậc Thầy Nhịp Tập Trung"),
    },
    AchievementDef {
        id: "lab_explorer_5",
        title: "Nhà Thám Hiểm Phòng Thí Nghiệm",
        description: "Hoàn thành 5 bài mô phỏng tương tác trực quan.",
        category: "study",
        target: 5,
        reward_mlc: 180,
        reward_mld: 2,
        reward_item_id: Some("badge_binh_thi_nghiem"),
        reward_item_name: Some("Huy hiệu: Bình Thí Nghiệm Xanh"),
    },
    AchievementDef {
        id: "curriculum_master_10",
        title: "Học Giả Chăm Chỉ 10 Bài",
        description: "Hoàn thành 10 bài học tương tác trong Góc Học Tập.",
        category: "study",
        target: 10,
        reward_mlc: 320,
        reward_mld: 4,
        reward_item_id: Some("v7_bdg_vuong_mien_thu_khoa"),
        reward_item_name: Some("Huy hiệu Vương Miện Thủ Khoa"),
    },
    AchievementDef {
        id: "collection_50",
        title: "Đại Sưu Tầm 50 Vật Phẩm",
        description: "Sở hữu từ 50 vật phẩm trang trí & âm thanh trong Kho đồ.",
        category: "collection",
        target: 50,
        reward_mlc: 750,
        reward_mld: 10,
        reward_item_id: Some("v7_frm_tri_tue_vo_han"),
        reward_item_name: Some("Khung đại diện Trí Tuệ Vô Hạn"),
    },
    AchievementDef {
        id: "social_friends_5",
        title: "Kết Nối Cộng Đồng",
        description: "Kết bạn cùng 5 bạn học đồng hành trên MetaLearn.",
        category: "social",
        target: 5,
        reward_mlc: 200,
        reward_mld: 3,
        reward_item_id: Some("v7_bdg_ket_noi_tri_ky"),
        reward_item_name: Some("Huy hiệu Sợi Dây Tri Kỷ"),
    },
    AchievementDef {
        id: "streak_100",
        title: "Bất Diệt 100 Ngày Học Tập",
        description: "Duy trì chuỗi học tập liên tiếp suốt 100 ngày.",
        category: "streak",
        target: 100,
        reward_mlc: 2500,
        reward_mld: 30,
        reward_item_id: Some("v7_ttl_ban_linh_chien_than"),
        reward_item_name: Some("Danh hiệu Bản Lĩnh Chiến Thần"),
    },
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserAchievementDoc {
    #[serde(rename = "_id")]
    pub doc_id: String,
    pub user_id: String,
    pub achievement_id: String,
    pub title: String,
    pub reward_mlc: i64,
    pub reward_mld: i64,
    #[serde(default)]
    pub reward_item_id: Option<String>,
    pub unlocked_at: String,
    pub unlocked_at_ms: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct NewlyUnlockedAchievement {
    pub id: String,
    pub title: String,
    pub description: String,
    pub reward_mlc: i64,
    pub reward_mld: i64,
    pub reward_item_id: Option<String>,
    pub reward_item_name: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct UserAchievementStats {
    pub daily_streak: u64,
    pub perfect_scores: u64,
    pub exams_completed: u64,
    pub owned_items_count: u64,
    pub pomodoro_completed: u64,
    pub labs_completed: u64,
    pub curriculum_completed: u64,
    pub friends_count: u64,
}

pub fn progress_for_achievement(def: &AchievementDef, stats: &UserAchievementStats) -> u64 {
    match def.id {
        "streak_7" | "streak_30" | "streak_100" => stats.daily_streak,
        "perfect_score_10" => stats.perfect_scores,
        "exams_10" | "exams_50" => stats.exams_completed,
        "shop_collector_20" | "collection_50" => stats.owned_items_count,
        "pomodoro_10" => stats.pomodoro_completed,
        "lab_explorer_5" => stats.labs_completed,
        "curriculum_master_10" => stats.curriculum_completed,
        "social_friends_5" => stats.friends_count,
        _ => 0,
    }
}

async fn load_user_achievement_stats(
    db: &mongodb::Database,
    user_id: &str,
) -> UserAchievementStats {
    let wallet_col = db.col::<UserWalletDoc>("user_wallets");
    let sub_col = db.col::<Document>("submissions");
    let focus_col = db.col::<Document>("focus_sessions");
    let lab_col = db.col::<Document>("lab_progress");
    let cur_col = db.col::<Document>("curriculum_progress");
    let fr_col = db.col::<Document>("friendships");
    let (wallet_res, exams_res, perfect_res, pomo_res, labs_res, cur_res, fr_res) = tokio::join!(
        wallet_col.find_one(doc! { "user_id": user_id }),
        sub_col.count_documents(doc! { "student_id": user_id }),
        sub_col.count_documents(doc! {
            "student_id": user_id,
            "$or": [
                { "score": { "$gte": 9.99 } },
                { "percentage": { "$gte": 99.9 } },
                { "score_percent": { "$gte": 99.9 } },
            ]
        }),
        focus_col.count_documents(doc! { "user_id": user_id, "completed": true }),
        lab_col.count_documents(doc! { "user_id": user_id, "quiz_passed": true }),
        cur_col.count_documents(doc! { "user_id": user_id, "status": { "$in": ["completed", "mastered"] } }),
        fr_col.count_documents(doc! {
            "status": "accepted",
            "$or": [{ "requester_id": user_id }, { "addressee_id": user_id }]
        }),
    );

    let wallet_opt = wallet_res.ok().flatten();
    let owned_items_count = wallet_opt
        .as_ref()
        .map(|w| w.inventory.len().max(w.owned_items.len()) as u64)
        .unwrap_or(0);

    UserAchievementStats {
        daily_streak: wallet_opt.as_ref().map(|w| w.daily_streak as u64).unwrap_or(0),
        perfect_scores: perfect_res.unwrap_or(0),
        exams_completed: exams_res.unwrap_or(0),
        owned_items_count,
        pomodoro_completed: pomo_res.unwrap_or(0),
        labs_completed: labs_res.unwrap_or(0),
        curriculum_completed: cur_res.unwrap_or(0),
        friends_count: fr_res.unwrap_or(0),
    }
}

/// Evaluates all real user milestones in MongoDB and atomically grants any newly earned achievements
/// (badges/titles + MLC/MLD) with strict idempotency (`_id: ach:{user_id}:{ach_id}`).
pub async fn evaluate_and_grant_achievements(
    db: &mongodb::Database,
    user_id: &str,
) -> AppResult<Vec<NewlyUnlockedAchievement>> {
    let stats = load_user_achievement_stats(db, user_id).await;
    let ach_col = db.collection::<UserAchievementDoc>("user_achievements");

    let existing_docs = ach_col
        .find(doc! { "user_id": user_id })
        .await?
        .try_collect::<Vec<_>>()
        .await
        .unwrap_or_default();
    let existing_ids: HashSet<String> = existing_docs
        .into_iter()
        .map(|d| d.achievement_id)
        .collect();

    let mut newly_unlocked = Vec::new();
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    for def in ACHIEVEMENT_DEFS {
        if existing_ids.contains(def.id) {
            continue;
        }
        let progress = progress_for_achievement(def, &stats);
        if progress < def.target {
            continue;
        }

        let doc_item = UserAchievementDoc {
            doc_id: format!("ach:{}:{}", user_id, def.id),
            user_id: user_id.to_string(),
            achievement_id: def.id.to_string(),
            title: def.title.to_string(),
            reward_mlc: def.reward_mlc,
            reward_mld: def.reward_mld,
            reward_item_id: def.reward_item_id.map(str::to_string),
            unlocked_at: now.clone(),
            unlocked_at_ms: now_ms,
        };

        // Deterministic `_id` ensures only ONE concurrent caller can insert & trigger reward grant
        if ach_col.insert_one(&doc_item).await.is_err() {
            continue;
        }

        let grant_items: Vec<String> = def
            .reward_item_id
            .map(|s| vec![s.to_string()])
            .unwrap_or_default();

        let _ = run_mlc_transaction(
            db,
            MlcTxSpec {
                user_id: user_id.to_string(),
                idempotency_key: format!("achievement:{}:{}", user_id, def.id),
                kind: "achievement_reward".to_string(),
                delta_mlc: def.reward_mlc,
                delta_mld: def.reward_mld,
                delta_exp: 100,
                grant_items,
                metadata: json!({
                    "achievement_id": def.id,
                    "title": def.title,
                }),
                ..Default::default()
            },
        )
        .await;

        newly_unlocked.push(NewlyUnlockedAchievement {
            id: def.id.to_string(),
            title: def.title.to_string(),
            description: def.description.to_string(),
            reward_mlc: def.reward_mlc,
            reward_mld: def.reward_mld,
            reward_item_id: def.reward_item_id.map(str::to_string),
            reward_item_name: def.reward_item_name.map(str::to_string),
        });
    }

    Ok(newly_unlocked)
}

async fn load_achievements_view(
    db: &mongodb::Database,
    user_id: &str,
) -> AppResult<Vec<serde_json::Value>> {
    let ach_col = db.collection::<UserAchievementDoc>("user_achievements");
    let (stats, docs_res) = tokio::join!(
        load_user_achievement_stats(db, user_id),
        ach_col.find(doc! { "user_id": user_id })
    );
    let unlocked_map: HashMap<String, UserAchievementDoc> = match docs_res {
        Ok(cur) => cur
            .try_collect::<Vec<_>>()
            .await
            .unwrap_or_default()
            .into_iter()
            .map(|d| (d.achievement_id.clone(), d))
            .collect(),
        Err(_) => HashMap::new(),
    };

    Ok(ACHIEVEMENT_DEFS
        .iter()
        .map(|def| {
            let cur = progress_for_achievement(def, &stats).min(def.target);
            let unlocked_doc = unlocked_map.get(def.id);
            let unlocked = unlocked_doc.is_some();
            json!({
                "id": def.id,
                "kind": "achievement",
                "category": def.category,
                "title": def.title,
                "description": def.description,
                "progress": cur,
                "target": def.target,
                "completed": unlocked || cur >= def.target,
                "claimed": unlocked,
                "unlocked": unlocked,
                "unlocked_at": unlocked_doc.map(|d| d.unlocked_at.as_str()),
                "reward_mlc": def.reward_mlc,
                "reward_mld": def.reward_mld,
                "reward_exp": 100,
                "reward_item_id": def.reward_item_id,
                "reward_item_name": def.reward_item_name,
            })
        })
        .collect())
}

/// `GET /api/achievements/mine` — Evaluates milestones, auto-grants any newly reached achievements,
/// pushes live WS celebration if unlocked, and returns full achievement progress.
pub async fn get_my_achievements(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let newly_unlocked = evaluate_and_grant_achievements(&db, &auth.user.id).await?;

    if !newly_unlocked.is_empty() {
        if let Ok(Some(wallet)) = db
            .col::<UserWalletDoc>("user_wallets")
            .find_one(doc! { "user_id": &auth.user.id })
            .await
        {
            let granted_items: Vec<String> = newly_unlocked
                .iter()
                .filter_map(|a| a.reward_item_id.clone())
                .collect();
            state.realtime.push_user(
                &auth.user.id,
                RealtimeEvent::new(
                    "wallet:updated",
                    None,
                    build_wallet_ws_patch(&wallet, "achievement_reward", &granted_items),
                ),
            );
        }
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "achievement:unlocked",
                None,
                json!({ "items": &newly_unlocked }),
            ),
        );
    }

    let items = load_achievements_view(&db, &auth.user.id).await?;
    let unlocked_count = items
        .iter()
        .filter(|it| it.get("unlocked").and_then(|v| v.as_bool()).unwrap_or(false))
        .count();
    let total_mlc_earned: i64 = items
        .iter()
        .filter(|it| it.get("unlocked").and_then(|v| v.as_bool()).unwrap_or(false))
        .filter_map(|it| it.get("reward_mlc").and_then(|v| v.as_i64()))
        .sum();
    let total_mld_earned: i64 = items
        .iter()
        .filter(|it| it.get("unlocked").and_then(|v| v.as_bool()).unwrap_or(false))
        .filter_map(|it| it.get("reward_mld").and_then(|v| v.as_i64()))
        .sum();

    Ok(Json(json!({
        "items": items,
        "newly_unlocked": newly_unlocked,
        "summary": {
            "unlocked_count": unlocked_count,
            "total_count": ACHIEVEMENT_DEFS.len(),
            "total_mlc_earned": total_mlc_earned,
            "total_mld_earned": total_mld_earned,
        }
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utc7_daily_and_weekly_reset_boundaries_are_exact() {
        // 2026-12-27 is Sunday in UTC+7. 16:59:59Z = 23:59:59 UTC+7 (still Sunday, 2026-W52)
        let sun_before_midnight = chrono::DateTime::parse_from_rfc3339("2026-12-27T16:59:59Z")
            .unwrap()
            .timestamp_millis();
        // 17:00:00Z = 00:00:00 UTC+7 Monday 2026-12-28 (2026-W53)
        let mon_midnight = chrono::DateTime::parse_from_rfc3339("2026-12-27T17:00:00Z")
            .unwrap()
            .timestamp_millis();

        let (d1, w1, next_d1, next_w1) = current_utc7_periods(sun_before_midnight);
        let (d2, w2, _, _) = current_utc7_periods(mon_midnight);

        assert_eq!(d1, "2026-12-27");
        assert_eq!(d2, "2026-12-28");
        assert_ne!(w1, w2);
        assert_eq!(next_d1, mon_midnight);
        assert_eq!(next_w1, mon_midnight);

        let tr: TrackQuestRequest = serde_json::from_str(r#"{"code":"exam_submit","delta":2}"#).unwrap();
        assert_eq!(tr.action_key, "exam_submit");
        assert_eq!(tr.delta, 2);
    }

    #[test]
    fn motivation_next_actions_prioritize_claimable_quests_and_due_mistakes() {
        let actions = build_motivation_next_actions(2, 5, 0, 0, 0, 250);
        assert_eq!(actions.len(), 4);
        assert_eq!(actions[0].id, "claim_quests");
        assert_eq!(actions[0].href, "/quests");
        assert_eq!(actions[1].id, "review_due_mistakes");
        assert_eq!(actions[1].href, "/exams?tab=history&spaced=1");
        assert_eq!(actions[2].id, "try_interactive_lab");
        assert_eq!(actions[3].id, "take_public_exam");

        let veteran = build_motivation_next_actions(0, 0, 4, 3, 2, 500);
        assert_eq!(veteran.len(), 2);
        assert_eq!(veteran[0].id, "explore_more_labs");
        assert_eq!(veteran[1].id, "upgrade_shop_pet");
    }

    #[test]
    fn study_pass_tiers_and_achievement_thresholds_work_accurately() {
        assert_eq!(STUDY_PASS_TIERS.len(), 10);
        assert_eq!(resolve_study_pass_tier(0), 0);
        assert_eq!(resolve_study_pass_tier(100), 1);
        assert_eq!(resolve_study_pass_tier(1000), 5);
        assert_eq!(resolve_study_pass_tier(3500), 10);

        let xp = compute_study_pass_xp(5, 4, 7, 200);
        // derived = 5*40 + 4*60 + 7*25 = 200 + 240 + 175 = 615; + 200/4 = 665
        assert_eq!(xp, 665);
        assert_eq!(resolve_study_pass_tier(xp), 3);

        let stats = UserAchievementStats {
            daily_streak: 10,
            perfect_scores: 1,
            exams_completed: 12,
            owned_items_count: 22,
            pomodoro_completed: 10,
            labs_completed: 6,
            curriculum_completed: 0,
            friends_count: 0,
        };
        let met: Vec<&str> = ACHIEVEMENT_DEFS
            .iter()
            .filter(|d| progress_for_achievement(d, &stats) >= d.target)
            .map(|d| d.id)
            .collect();
        assert!(met.contains(&"streak_7"));
        assert!(!met.contains(&"streak_30"));
        assert!(met.contains(&"perfect_score_10"));
        assert!(met.contains(&"exams_10"));
        assert!(!met.contains(&"exams_50"));
        assert!(met.contains(&"shop_collector_20"));
        assert!(met.contains(&"pomodoro_10"));
        assert!(met.contains(&"lab_explorer_5"));
    }
}
