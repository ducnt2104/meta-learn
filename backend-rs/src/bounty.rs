//! MetaLearn AI — Financial-Grade Integer (`i64`) MLC Economy, Creator Bounty Pool Escrow,
//! Atomic Top-1 Milestone & Final Jackpot Settlement, DB-Backed Exam Room Shop, and Unified Ledger.

use crate::db_collections::ConsolidatedDbExt;
use crate::access::parse_iso_ms;
use crate::auth::{AuthUser, OptionalAuthUser};
use crate::config::AppConfig;
use crate::economy_tx::{build_wallet_ws_patch, run_mlc_transaction, MlcTxSpec};
use crate::error::{AppError, AppResult};
use crate::leaderboard::build_azota_leaderboard_v2;
use crate::models::{
    now_iso, BountyPayoutRecord, BountyPoolStatus, Exam, ExamBountyPool, ExamRewardTierRule,
    Submission,
};
use crate::models_v3::{
    BountyClaimDoc, ExamEquippedLoadout, ExamRewardRecordDoc, ExamShopItemDoc, MlcLedgerDoc,
    UserWalletDoc,
};
use crate::realtime::RealtimeEvent;
use crate::routes::economy::{get_or_init_wallet, today_utc7};
use crate::routes::exams::find_owned_exam;
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, to_bson};
use mongodb::options::ReturnDocument;
use mongodb::Database;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashSet;
use std::sync::OnceLock;
use uuid::Uuid;

// =========================================================================
// 1. PURE INTEGER (`i64`) ANTI-INFLATION EXAM SCORE MLC ENGINE
// =========================================================================

/// Converts an exam score (stored in exact centi-points) to integer MLC on the canonical
/// 10-point floor (`10 MLC / 1.0 điểm`, i.e. `round(score_10 * 10) as i64`, e.g. `8.5 -> 85 MLC`).
pub fn compute_exam_score_mlc(total_score_centi: i64, max_score_centi: i64) -> i64 {
    if total_score_centi <= 0 || max_score_centi <= 0 {
        return 0;
    }
    let norm_centi_10 = ((total_score_centi as i128 * 1000 + (max_score_centi as i128 / 2))
        / (max_score_centi as i128))
        .clamp(0, 1000) as i64;
    (norm_centi_10 + 5) / 10
}

/// Converts a 0.0..=10.0 score directly to integer MLC (`round(score * 10) as i64`).
#[allow(dead_code)]
pub fn score_10_to_mlc_i64(score_10: f64) -> i64 {
    if !score_10.is_finite() || score_10 <= 0.0 {
        return 0;
    }
    let clamped = score_10.clamp(0.0, 10.0);
    (clamped * 10.0).round() as i64
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ExamScoreRewardEval {
    pub score_mlc: i64,
    pub prev_best_mlc: i64,
    pub delta_mlc: i64,
    pub awarded_mlc: i64,
    pub daily_cap: i64,
    pub daily_remaining_after: i64,
    pub reason: String,
    pub is_personal_best: bool,
}

/// Pure 3-layer anti-farm evaluation:
/// 1) Only logged-in accounts earn MLC (guests receive 0).
/// 2) Minimum duration anti-spam check + only positive personal-best delta on the same `exam_id`.
/// 3) Daily account earning cap (`daily_cap`, default 500 MLC/day UTC+7).
#[allow(clippy::too_many_arguments)]
pub fn evaluate_exam_score_reward(
    is_authenticated: bool,
    total_score_centi: i64,
    max_score_centi: i64,
    duration_sec: u64,
    min_valid_duration_sec: u64,
    prev_best_mlc_unlocked: i64,
    daily_mlc_earned_today: i64,
    daily_cap: i64,
) -> ExamScoreRewardEval {
    let score_mlc = compute_exam_score_mlc(total_score_centi, max_score_centi);
    let safe_prev = prev_best_mlc_unlocked.max(0);
    let safe_daily = daily_mlc_earned_today.max(0);
    let safe_cap = daily_cap.max(0);
    let rem_before = (safe_cap - safe_daily).max(0);

    if !is_authenticated {
        return ExamScoreRewardEval {
            score_mlc,
            prev_best_mlc: safe_prev,
            delta_mlc: 0,
            awarded_mlc: 0,
            daily_cap: safe_cap,
            daily_remaining_after: rem_before,
            reason: "GUEST_NO_REWARD".to_string(),
            is_personal_best: false,
        };
    }

    if duration_sec < min_valid_duration_sec {
        return ExamScoreRewardEval {
            score_mlc,
            prev_best_mlc: safe_prev,
            delta_mlc: 0,
            awarded_mlc: 0,
            daily_cap: safe_cap,
            daily_remaining_after: rem_before,
            reason: "DURATION_TOO_SHORT".to_string(),
            is_personal_best: false,
        };
    }

    let delta_mlc = (score_mlc - safe_prev).max(0);
    if delta_mlc == 0 {
        return ExamScoreRewardEval {
            score_mlc,
            prev_best_mlc: safe_prev,
            delta_mlc: 0,
            awarded_mlc: 0,
            daily_cap: safe_cap,
            daily_remaining_after: rem_before,
            reason: if score_mlc == 0 {
                "ZERO_SCORE".to_string()
            } else {
                "NO_PERSONAL_BEST_IMPROVEMENT".to_string()
            },
            is_personal_best: false,
        };
    }

    if rem_before <= 0 {
        return ExamScoreRewardEval {
            score_mlc,
            prev_best_mlc: safe_prev,
            delta_mlc,
            awarded_mlc: 0,
            daily_cap: safe_cap,
            daily_remaining_after: 0,
            reason: "DAILY_CAP_REACHED".to_string(),
            is_personal_best: true,
        };
    }

    let awarded_mlc = delta_mlc.min(rem_before);
    let reason = if awarded_mlc < delta_mlc {
        "AWARDED_CAPPED_BY_DAILY_LIMIT".to_string()
    } else if safe_prev == 0 {
        "FIRST_VALID_SUBMIT".to_string()
    } else {
        "PERSONAL_BEST_IMPROVEMENT".to_string()
    };

    ExamScoreRewardEval {
        score_mlc,
        prev_best_mlc: safe_prev,
        delta_mlc,
        awarded_mlc,
        daily_cap: safe_cap,
        daily_remaining_after: (rem_before - awarded_mlc).max(0),
        reason,
        is_personal_best: true,
    }
}

/// Computes exact integer (`i64`) Final Jackpot shares for 1..=3 eligible logged-in winners.
/// Conservation invariant: `payouts.iter().sum::<i64>() == remaining_balance` ALWAYS (remainder goes to Top 1).
pub fn compute_jackpot_distribution(
    remaining_balance: i64,
    splits_pct: [i64; 3],
    winner_count: usize,
) -> Vec<i64> {
    if remaining_balance <= 0 || winner_count == 0 {
        return Vec::new();
    }
    let n = winner_count.min(3);
    let active_weights: Vec<i64> = splits_pct[..n].iter().map(|&w| w.max(0)).collect();
    let sum_w: i64 = active_weights.iter().sum();
    if sum_w <= 0 {
        let mut out = vec![0i64; n];
        out[0] = remaining_balance;
        return out;
    }

    let mut payouts = vec![0i64; n];
    let mut non_top1_sum = 0i64;
    for i in 1..n {
        let share = ((remaining_balance as i128 * active_weights[i] as i128) / (sum_w as i128)) as i64;
        payouts[i] = share.max(0);
        non_top1_sum += payouts[i];
    }
    payouts[0] = (remaining_balance - non_top1_sum).max(0);
    payouts
}

/// Validates a creator's Dual-Currency (MLC + MLD) Bounty Pool configuration.
pub fn validate_bounty_pool_config(pool: &ExamBountyPool) -> AppResult<()> {
    let has_any_funding = pool.total_funded > 0 || pool.total_funded_mld > 0;
    if !pool.enabled && !has_any_funding {
        return Ok(());
    }
    if pool.total_funded < 0 || pool.remaining_balance < 0 {
        return Err(AppError::validation(
            "INVALID_BOUNTY_AMOUNT",
            "Số dư Quỹ thưởng MLC không được âm.",
        ));
    }
    if pool.total_funded_mld < 0 || pool.remaining_balance_mld < 0 {
        return Err(AppError::validation(
            "INVALID_BOUNTY_MLD_AMOUNT",
            "Số dư Quỹ thưởng MLD không được âm.",
        ));
    }
    if pool.enabled && pool.total_funded < 50 && pool.total_funded_mld < 1 {
        return Err(AppError::validation(
            "BOUNTY_TOO_SMALL",
            "Quỹ thưởng đề thi tối thiểu là 50 MLC hoặc 1 MLD.",
        ));
    }
    let mode = pool.reward_mode.trim().to_ascii_lowercase();
    if !mode.is_empty()
        && !matches!(
            mode.as_str(),
            "top_rank" | "completion" | "score_threshold" | "multi_tier"
        )
    {
        return Err(AppError::validation(
            "INVALID_REWARD_MODE",
            "Chế độ trao thưởng phải là top_rank, completion, score_threshold hoặc multi_tier.",
        ));
    }
    if mode == "multi_tier" && !pool.reward_tiers.is_empty() {
        let mut req_mlc = 0_i64;
        let mut req_mld = 0_i64;
        for r in &pool.reward_tiers {
            if r.mlc < 0 || r.mld < 0 {
                return Err(AppError::validation(
                    "INVALID_TIER_REWARD",
                    "Giá trị thưởng trong từng mốc không được âm.",
                ));
            }
            let slots = r.max_slots() as i64;
            req_mlc = req_mlc.saturating_add(r.mlc.saturating_mul(slots));
            req_mld = req_mld.saturating_add(r.mld.saturating_mul(slots));
        }
        if req_mlc > pool.total_funded {
            return Err(AppError::validation(
                "BOUNTY_ESCROW_INSUFFICIENT_MLC",
                format!(
                    "Tổng quỹ MLC nạp ({}) chưa đủ cho tất cả các mốc thưởng đã cấu hình (cần tối thiểu {req_mlc} MLC).",
                    pool.total_funded
                ),
            ));
        }
        if req_mld > pool.total_funded_mld {
            return Err(AppError::validation(
                "BOUNTY_ESCROW_INSUFFICIENT_MLD",
                format!(
                    "Tổng quỹ MLD nạp ({}) chưa đủ cho tất cả các mốc thưởng đã cấu hình (cần tối thiểu {req_mld} MLD).",
                    pool.total_funded_mld
                ),
            ));
        }
    }
    if pool.reward_mlc_per_winner < 0 || pool.reward_mld_per_winner < 0 {
        return Err(AppError::validation(
            "INVALID_WINNER_REWARD",
            "Mức thưởng mỗi suất thắng không được âm.",
        ));
    }
    if !pool.min_score_percent.is_finite() || !(0.0..=100.0).contains(&pool.min_score_percent) {
        return Err(AppError::validation(
            "INVALID_MIN_SCORE",
            "Ngưỡng điểm tối thiểu phải từ 0% đến 100%.",
        ));
    }
    if pool.top1_milestone_reward < 0 || pool.top1_milestone_reward_mld < 0 {
        return Err(AppError::validation(
            "INVALID_MILESTONE_REWARD",
            "Thưởng chạm Top 1 không được âm.",
        ));
    }
    if pool.top1_milestone_reward > pool.total_funded && pool.total_funded > 0 {
        return Err(AppError::validation(
            "MILESTONE_EXCEEDS_POOL",
            "Mức thưởng chạm Top 1 (MLC) không được lớn hơn tổng Quỹ thưởng MLC.",
        ));
    }
    if pool.top1_milestone_reward_mld > pool.total_funded_mld && pool.total_funded_mld > 0 {
        return Err(AppError::validation(
            "MILESTONE_MLD_EXCEEDS_POOL",
            "Mức thưởng chạm Top 1 (MLD) không được lớn hơn tổng Quỹ thưởng MLD.",
        ));
    }
    if matches!(mode.as_str(), "completion" | "score_threshold") {
        if pool.reward_mlc_per_winner > pool.total_funded && pool.reward_mlc_per_winner > 0 {
            return Err(AppError::validation(
                "WINNER_REWARD_EXCEEDS_POOL",
                "Thưởng MLC mỗi suất không được lớn hơn tổng Quỹ MLC.",
            ));
        }
        if pool.reward_mld_per_winner > pool.total_funded_mld && pool.reward_mld_per_winner > 0 {
            return Err(AppError::validation(
                "WINNER_REWARD_MLD_EXCEEDS_POOL",
                "Thưởng MLD mỗi suất không được lớn hơn tổng Quỹ MLD.",
            ));
        }
    }
    let splits_sum: i64 = pool.jackpot_splits_pct.iter().sum();
    if pool.jackpot_splits_pct.iter().any(|&p| p < 0) || splits_sum != 100 {
        return Err(AppError::validation(
            "INVALID_JACKPOT_SPLITS",
            "Tỷ lệ chia giải thưởng chung cuộc (Top 1 / Top 2 / Top 3) phải không âm và có tổng đúng bằng 100%.",
        ));
    }
    Ok(())
}

/// Effective minimum taking duration (in seconds) scaled safely for short quizzes.
pub fn effective_min_submit_duration_sec(cfg: &AppConfig, question_count: usize) -> u64 {
    let base = cfg.mlc_min_submit_duration_sec;
    let scaled_by_q = ((question_count.max(1) as u64) * 2).min(base);
    scaled_by_q.max(3)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmitMlcOutcome {
    pub score_awarded_mlc: i64,
    pub top1_bounty_mlc: i64,
    pub total_awarded_mlc: i64,
    #[serde(default)]
    pub awarded_mld: i64,
    pub is_personal_best: bool,
    pub reached_rank: Option<usize>,
    pub daily_cap: i64,
    pub daily_remaining: i64,
    pub reason: String,
    pub wallet_balance: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wallet_mld_balance: Option<i64>,
}

/// Transparent Kim Cương Tri Thức (MLD) award for verified Top 1–3 exam rankings.
pub fn mld_reward_for_verified_exam_rank(rank: usize) -> i64 {
    match rank {
        1 => 3,
        2 => 2,
        3 => 1,
        _ => 0,
    }
}

/// Ultra-fast Critical-Path Exam Score MLC/MLD Reward (`<= 2` DB RTTs).
/// Performs ONLY wallet + personal-best lookup (concurrent via `tokio::try_join!`) and the
/// authoritative idempotent reward transaction — NO full leaderboard scan or bounty scan on hot path!
#[allow(clippy::too_many_arguments)]
pub async fn award_exam_score_reward_fast(
    state: &AppState,
    db: &Database,
    exam: &Exam,
    user_id: &str,
    submission_id: &str,
    total_score_centi: i64,
    max_score_centi: i64,
    duration_sec: u64,
    question_count: usize,
) -> AppResult<SubmitMlcOutcome> {
    let min_dur = effective_min_submit_duration_sec(&state.config, question_count);
    let today = today_utc7();
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let rec_col = db.col::<ExamRewardRecordDoc>("exam_reward_records");
    let (mut wallet, existing_rec) = tokio::try_join!(
        crate::economy_tx::get_wallet_hot(state, db, user_id),
        async {
            crate::cpu_guard::measure_db(
                rec_col.find_one(doc! { "exam_id": &exam.id, "user_id": user_id }),
            )
            .await
            .map_err(AppError::from)
        }
    )?;

    if wallet.daily_caps_date != today {
        wallet.daily_caps_date = today.clone();
        wallet.daily_mlc_earned = 0;
        let db_bg = db.clone();
        let uid_bg = user_id.to_string();
        let today_bg = today.clone();
        tokio::spawn(async move {
            let _ = db_bg
                .col::<UserWalletDoc>("user_wallets")
                .update_one(
                    doc! { "user_id": uid_bg, "daily_caps_date": { "$ne": &today_bg } },
                    doc! {
                        "$set": {
                            "daily_caps_date": &today_bg,
                            "daily_mlc_earned": 0_i64,
                            "daily_caps_used": {},
                            "daily_target_counts": {},
                        }
                    },
                )
                .await;
        });
    }

    let prev_best_mlc = existing_rec
        .as_ref()
        .map(|r| r.best_mlc_unlocked)
        .unwrap_or(0);

    let eval = evaluate_exam_score_reward(
        true,
        total_score_centi,
        max_score_centi,
        duration_sec,
        min_dur,
        prev_best_mlc,
        wallet.daily_mlc_earned,
        state.config.mlc_daily_cap,
    );

    let mut final_wallet_balance = wallet.balance;
    let mut final_mld_balance = wallet.mld_balance;
    let mut score_awarded = 0_i64;

    if eval.awarded_mlc > 0 {
        let idemp = format!("exam_score:{}:{}:{}", exam.id, user_id, submission_id);
        let title_vi = if prev_best_mlc == 0 {
            format!("Thưởng điểm bài thi \"{}\"", exam.title)
        } else {
            format!("Phá kỷ lục cá nhân bài thi \"{}\"", exam.title)
        };
        let tx = crate::economy_tx::run_mlc_transaction_with_wallet_cached(
            state,
            db,
            wallet.clone(),
            MlcTxSpec {
                user_id: user_id.to_string(),
                idempotency_key: idemp,
                kind: "EXAM_SCORE_REWARD".to_string(),
                delta_mlc: eval.awarded_mlc,
                flow_type: Some("faucet".to_string()),
                metadata: json!({
                    "exam_id": exam.id,
                    "submission_id": submission_id,
                    "title_vi": title_vi,
                    "score_mlc": eval.score_mlc,
                    "prev_best_mlc": prev_best_mlc,
                    "delta_mlc": eval.delta_mlc,
                }),
                ..Default::default()
            },
        )
        .await?;

        if !tx.duplicate {
            score_awarded = eval.awarded_mlc;
            final_wallet_balance = tx.wallet.balance;
            final_mld_balance = tx.wallet.mld_balance;

            let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_score_reward", &[]);
            state
                .realtime
                .push_user(user_id, RealtimeEvent::new("wallet:updated", None, ws_patch));

            // Non-blocking bookkeeping for `daily_mlc_earned` and per-exam personal best record
            let db_bg = db.clone();
            let uid_bg = user_id.to_string();
            let exam_id_bg = exam.id.clone();
            let next_unlocked = prev_best_mlc + score_awarded;
            tokio::spawn(async move {
                let _ = db_bg
                    .col::<UserWalletDoc>("user_wallets")
                    .update_one(
                        doc! { "user_id": &uid_bg },
                        doc! { "$inc": { "daily_mlc_earned": score_awarded } },
                    )
                    .await;
                let rec_col_bg = db_bg.col::<ExamRewardRecordDoc>("exam_reward_records");
                if let Some(prev) = existing_rec {
                    let _ = rec_col_bg
                        .update_one(
                            doc! { "id": &prev.id },
                            doc! {
                                "$set": {
                                    "best_score_centi": prev.best_score_centi.max(total_score_centi),
                                    "best_mlc_unlocked": next_unlocked,
                                    "updated_at": &now,
                                    "updated_at_ms": now_ms,
                                },
                                "$inc": { "attempts_rewarded": 1_i32 }
                            },
                        )
                        .await;
                } else {
                    let _ = rec_col_bg
                        .insert_one(ExamRewardRecordDoc {
                            id: Uuid::new_v4().to_string(),
                            exam_id: exam_id_bg,
                            user_id: uid_bg,
                            best_score_centi: total_score_centi,
                            best_mlc_unlocked: next_unlocked,
                            attempts_rewarded: 1,
                            updated_at: now,
                            updated_at_ms: now_ms,
                        })
                        .await;
                }
            });
        }
    }

    Ok(SubmitMlcOutcome {
        score_awarded_mlc: score_awarded,
        top1_bounty_mlc: 0,
        total_awarded_mlc: score_awarded,
        awarded_mld: 0,
        is_personal_best: eval.is_personal_best,
        reached_rank: None,
        daily_cap: eval.daily_cap,
        daily_remaining: eval.daily_remaining_after,
        reason: eval.reason,
        wallet_balance: Some(final_wallet_balance),
        wallet_mld_balance: Some(final_mld_balance),
    })
}

/// Deferred post-submit leaderboard scan: awards verified Top 1–3 MLD (`+3 / +2 / +1 MLD`)
/// and Top-1 Milestone Bounty + pushes realtime notifications AFTER HTTP 200 has returned!
#[allow(clippy::too_many_arguments)]
pub async fn process_post_submit_top_rank_rewards(
    state: AppState,
    db: Database,
    exam: Exam,
    user_id: String,
    display_name: String,
    submission_id: String,
    total_score_centi: i64,
    max_score_centi: i64,
    duration_sec: u64,
    question_count: usize,
) {
    let min_dur = effective_min_submit_duration_sec(&state.config, question_count);
    if duration_sec < min_dur {
        return;
    }

    let Ok(cur) = db
        .col::<Submission>("submissions")
        .find(doc! { "exam_id": &exam.id })
        .projection(doc! {
            "answers": 0,
            "question_results": 0,
            "question_timings": 0,
            "cheat_logs": 0,
        })
        .await
    else {
        return;
    };
    let subs: Vec<Submission> = cur.try_collect().await.unwrap_or_default();
    let lb = build_azota_leaderboard_v2(
        &subs,
        &exam.effective_leaderboard_config(),
        None,
        None,
        Some(&user_id),
    );
    let Some(reached_rank) = lb
        .entries
        .iter()
        .find(|e| e.student_id.as_deref() == Some(user_id.as_str()))
        .map(|e| e.rank)
    else {
        return;
    };

    // 1. Verified Top 1-3 MLD reward (requires >= 50% score, idempotent per exam + user + rank tier)
    let score_passed = max_score_centi > 0 && total_score_centi * 2 >= max_score_centi;
    let mld_bonus = if score_passed {
        mld_reward_for_verified_exam_rank(reached_rank)
    } else {
        0
    };
    if mld_bonus > 0 {
        let idemp = format!("exam_top_mld:{}:{}:rank_{}", exam.id, user_id, reached_rank);
        if let Ok(tx) = run_mlc_transaction(
            &db,
            MlcTxSpec {
                user_id: user_id.clone(),
                idempotency_key: idemp,
                kind: "EXAM_TOP_RANK_MLD".to_string(),
                delta_mld: mld_bonus,
                flow_type: Some("faucet".to_string()),
                metadata: json!({
                    "exam_id": exam.id,
                    "submission_id": submission_id,
                    "rank": reached_rank,
                    "title_vi": format!(
                        "Thưởng Top {reached_rank} đề thi \"{}\" (+{mld_bonus} Kim Cương Tri Thức MLD)",
                        exam.title
                    ),
                }),
                ..Default::default()
            },
        )
        .await
        {
            if !tx.duplicate {
                let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_top_rank_mld", &[]);
                state
                    .realtime
                    .push_user(&user_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
                let _ = db
                    .col::<crate::models::NotificationItem>("notifications")
                    .insert_one(crate::models::NotificationItem {
                        id: Uuid::new_v4().to_string(),
                        user_id: user_id.clone(),
                        kind: crate::models::NotificationKind::Announcement,
                        title: format!("Chúc mừng Top {reached_rank} — +{mld_bonus} MLD!"),
                        body: format!(
                            "Bạn đạt hạng {reached_rank} đề thi \"{}\" và nhận +{mld_bonus} Kim Cương Tri Thức (MLD).",
                            exam.title
                        ),
                        link: Some(format!("/exam/{}", exam.share_code)),
                        is_read: false,
                        created_at: now_iso(),
                    })
                    .await;
            }
        }
    }

    // 2. Completion / Score-Threshold Dual-Currency Bounty Pool payout (`exam_reward:{examId}:{userId}`)
    let _ = try_award_exam_bounty_winner(
        &state,
        &db,
        &exam,
        &user_id,
        &display_name,
        &submission_id,
        total_score_centi,
        max_score_centi,
    )
    .await;

    // 3. Top 1 Milestone Bounty Pool payout (MLC + MLD)
    if reached_rank == 1 {
        let _ = try_award_top1_milestone_bounty(
            &state,
            &db,
            &exam,
            &user_id,
            &display_name,
            &submission_id,
        )
        .await;
    }
}

/// Authoritative server-side Exam Score MLC + Instant Top-1 Milestone Bounty processor.
#[allow(dead_code)]
#[allow(clippy::too_many_arguments)]
pub async fn process_exam_submission_rewards(
    state: &AppState,
    db: &Database,
    exam: &Exam,
    user_id: &str,
    display_name: &str,
    submission_id: &str,
    total_score_centi: i64,
    max_score_centi: i64,
    duration_sec: u64,
    question_count: usize,
) -> AppResult<SubmitMlcOutcome> {
    let min_dur = effective_min_submit_duration_sec(&state.config, question_count);
    let today = today_utc7();
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let mut wallet = get_or_init_wallet(db, user_id).await?;
    if wallet.daily_caps_date != today {
        let _ = db
            .col::<UserWalletDoc>("user_wallets")
            .update_one(
                doc! { "user_id": user_id },
                doc! {
                    "$set": {
                        "daily_caps_date": &today,
                        "daily_mlc_earned": 0_i64,
                        "daily_caps_used": {},
                        "daily_target_counts": {},
                    }
                },
            )
            .await;
        wallet.daily_caps_date = today.clone();
        wallet.daily_mlc_earned = 0;
    }

    let rec_col = db.col::<ExamRewardRecordDoc>("exam_reward_records");
    let existing_rec = rec_col
        .find_one(doc! { "exam_id": &exam.id, "user_id": user_id })
        .await?;
    let prev_best_mlc = existing_rec
        .as_ref()
        .map(|r| r.best_mlc_unlocked)
        .unwrap_or(0);

    let eval = evaluate_exam_score_reward(
        true,
        total_score_centi,
        max_score_centi,
        duration_sec,
        min_dur,
        prev_best_mlc,
        wallet.daily_mlc_earned,
        state.config.mlc_daily_cap,
    );

    let mut final_wallet_balance = wallet.balance;
    let mut score_awarded = 0_i64;

    if eval.awarded_mlc > 0 {
        let idemp = format!("exam_score:{}:{}:{}", exam.id, user_id, submission_id);
        let title_vi = if prev_best_mlc == 0 {
            format!("Thưởng điểm bài thi \"{}\"", exam.title)
        } else {
            format!("Phá kỷ lục cá nhân bài thi \"{}\"", exam.title)
        };
        let tx = crate::economy_tx::run_mlc_transaction_with_wallet_cached(
            state,
            db,
            wallet.clone(),
            MlcTxSpec {
                user_id: user_id.to_string(),
                idempotency_key: idemp,
                kind: "EXAM_SCORE_REWARD".to_string(),
                delta_mlc: eval.awarded_mlc,
                flow_type: Some("faucet".to_string()),
                metadata: json!({
                    "exam_id": exam.id,
                    "submission_id": submission_id,
                    "title_vi": title_vi,
                    "score_mlc": eval.score_mlc,
                    "prev_best_mlc": prev_best_mlc,
                    "delta_mlc": eval.delta_mlc,
                }),
                ..Default::default()
            },
        )
        .await?;

        if !tx.duplicate {
            score_awarded = eval.awarded_mlc;
            final_wallet_balance = tx.wallet.balance;

            // Update daily_mlc_earned counter atomically
            let _ = db
                .col::<UserWalletDoc>("user_wallets")
                .update_one(
                    doc! { "user_id": user_id },
                    doc! { "$inc": { "daily_mlc_earned": score_awarded } },
                )
                .await;

            // Upsert per-exam best MLC record
            let next_unlocked = prev_best_mlc + score_awarded;
            if let Some(prev) = existing_rec {
                let _ = rec_col
                    .update_one(
                        doc! { "id": &prev.id },
                        doc! {
                            "$set": {
                                "best_score_centi": prev.best_score_centi.max(total_score_centi),
                                "best_mlc_unlocked": next_unlocked,
                                "updated_at": &now,
                                "updated_at_ms": now_ms,
                            },
                            "$inc": { "attempts_rewarded": 1_i32 }
                        },
                    )
                    .await;
            } else {
                let _ = rec_col
                    .insert_one(ExamRewardRecordDoc {
                        id: Uuid::new_v4().to_string(),
                        exam_id: exam.id.clone(),
                        user_id: user_id.to_string(),
                        best_score_centi: total_score_centi,
                        best_mlc_unlocked: next_unlocked,
                        attempts_rewarded: 1,
                        updated_at: now.clone(),
                        updated_at_ms: now_ms,
                    })
                    .await;
            }
            let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_score_reward", &[]);
            state
                .realtime
                .push_user(user_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
        }
    }

    // Recompute rank & evaluate Top 1 Milestone Bounty when duration is valid
    let mut reached_rank: Option<usize> = None;
    let mut top1_bounty_mlc = 0_i64;

    if duration_sec >= min_dur {
        let subs = db
            .col::<Submission>("submissions")
            .find(doc! { "exam_id": &exam.id })
            .projection(doc! {
                "answers": 0,
                "question_results": 0,
                "question_timings": 0,
                "cheat_logs": 0,
            })
            .await?
            .try_collect::<Vec<_>>()
            .await?;

        let lb = build_azota_leaderboard_v2(
            &subs,
            &exam.effective_leaderboard_config(),
            None,
            None,
            Some(user_id),
        );
        reached_rank = lb
            .entries
            .iter()
            .find(|e| e.student_id.as_deref() == Some(user_id))
            .map(|e| e.rank);

        if reached_rank == Some(1) {
            if let Ok(Some((won, new_bal))) = try_award_top1_milestone_bounty(
                state,
                db,
                exam,
                user_id,
                display_name,
                submission_id,
            )
            .await
            {
                top1_bounty_mlc = won;
                final_wallet_balance = new_bal;
            }
        }
    }

    Ok(SubmitMlcOutcome {
        score_awarded_mlc: score_awarded,
        top1_bounty_mlc,
        total_awarded_mlc: score_awarded + top1_bounty_mlc,
        awarded_mld: 0,
        is_personal_best: eval.is_personal_best,
        reached_rank,
        daily_cap: eval.daily_cap,
        daily_remaining: eval.daily_remaining_after,
        reason: eval.reason,
        wallet_balance: Some(final_wallet_balance),
        wallet_mld_balance: Some(wallet.mld_balance),
    })
}

// =========================================================================
// 2. CREATOR BOUNTY POOL ESCROW, TOP-1 MILESTONE & FINAL JACKPOT SETTLEMENT
// =========================================================================

fn is_dup_key(err: &mongodb::error::Error) -> bool {
    let s = err.to_string();
    s.contains("E11000") || s.contains("duplicate key")
}

/// Atomically debits creator wallet (`balance >= delta_mlc && mld_balance >= delta_mld`) and locks
/// dual-currency funds into `exam.bounty_pool`, logging `EXAM_ESCROW_LOCK` in `wallet_ledger`/`mlc_ledger`.
pub async fn fund_exam_bounty_escrow(
    state: &AppState,
    db: &Database,
    creator_id: &str,
    exam: &Exam,
    requested: &ExamBountyPool,
) -> AppResult<ExamBountyPool> {
    validate_bounty_pool_config(requested)?;

    let current = exam.bounty_pool.clone().unwrap_or_default();
    if matches!(current.status, BountyPoolStatus::Settling | BountyPoolStatus::Settled) {
        return Err(AppError::conflict(
            "Quỹ thưởng của đề thi này đã được quyết toán, không thể chỉnh sửa thêm.",
        ));
    }

    // Anti-tamper invariant: creator may NEVER reduce already-funded escrow below existing totals
    if requested.total_funded < current.total_funded {
        return Err(AppError::validation(
            "BOUNTY_REDUCTION_FORBIDDEN",
            format!(
                "Không thể giảm Quỹ thưởng đã nạp ({} MLC). Hãy dùng \"Thu hồi quỹ dư\" nếu muốn thu hồi số dư chưa phát.",
                current.total_funded
            ),
        ));
    }
    if requested.total_funded_mld < current.total_funded_mld {
        return Err(AppError::validation(
            "BOUNTY_MLD_REDUCTION_FORBIDDEN",
            format!(
                "Không thể giảm Quỹ Kim Cương đã nạp ({} MLD). Hãy dùng \"Thu hồi quỹ dư\" nếu muốn thu hồi số dư chưa phát.",
                current.total_funded_mld
            ),
        ));
    }

    let delta_mlc = requested.total_funded - current.total_funded;
    let delta_mld = requested.total_funded_mld - current.total_funded_mld;
    if !requested.enabled && current.total_funded == 0 && current.total_funded_mld == 0 {
        return Ok(ExamBountyPool::default());
    }

    if delta_mlc > 0 || delta_mld > 0 {
        // Explicit upfront balance check for crisp 400 INSUFFICIENT_COINS / INSUFFICIENT_MLD errors
        let creator_wallet = get_or_init_wallet(db, creator_id).await?;
        if creator_wallet.balance < delta_mlc {
            return Err(AppError::validation(
                "INSUFFICIENT_COINS",
                format!(
                    "Số dư MetaLearn Coin không đủ để nạp quỹ thưởng (cần {delta_mlc} MLC, hiện có {} MLC).",
                    creator_wallet.balance
                ),
            ));
        }
        if creator_wallet.mld_balance < delta_mld {
            return Err(AppError::validation(
                "INSUFFICIENT_MLD",
                format!(
                    "Số dư Kim Cương Tri Thức không đủ để nạp quỹ thưởng (cần {delta_mld} MLD, hiện có {} MLD).",
                    creator_wallet.mld_balance
                ),
            ));
        }

        let idemp = format!(
            "bounty_fund:{}:{}:{}:{}",
            exam.id,
            requested.total_funded,
            requested.total_funded_mld,
            Uuid::new_v4()
        );
        let outcome = run_mlc_transaction(
            db,
            MlcTxSpec {
                user_id: creator_id.to_string(),
                idempotency_key: idemp,
                kind: "EXAM_ESCROW_LOCK".to_string(),
                delta_mlc: -delta_mlc,
                delta_mld: -delta_mld,
                flow_type: Some("transfer".to_string()),
                metadata: json!({
                    "exam_id": exam.id,
                    "title_vi": format!("Nạp Quỹ thưởng cho đề thi \"{}\"", exam.title),
                    "total_funded": requested.total_funded,
                    "total_funded_mld": requested.total_funded_mld,
                    "delta_mlc": delta_mlc,
                    "delta_mld": delta_mld,
                    "reward_mode": requested.reward_mode,
                }),
                ..Default::default()
            },
        )
        .await?;

        let ws_patch = build_wallet_ws_patch(&outcome.wallet, "exam_escrow_lock", &[]);
        state
            .realtime
            .push_user(creator_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
    }

    let next_remaining_mlc = current.remaining_balance + delta_mlc;
    let next_remaining_mld = current.remaining_balance_mld + delta_mld;
    let next_status = if next_remaining_mlc > 0
        || next_remaining_mld > 0
        || requested.total_funded > 0
        || requested.total_funded_mld > 0
    {
        BountyPoolStatus::Active
    } else {
        BountyPoolStatus::None
    };

    let normalized_mode = match requested.reward_mode.trim().to_ascii_lowercase().as_str() {
        "completion" => "completion".to_string(),
        "score_threshold" => "score_threshold".to_string(),
        "multi_tier" => "multi_tier".to_string(),
        _ => "top_rank".to_string(),
    };

    let updated_pool = ExamBountyPool {
        enabled: requested.enabled || requested.total_funded > 0 || requested.total_funded_mld > 0,
        total_funded: requested.total_funded,
        remaining_balance: next_remaining_mlc,
        total_funded_mld: requested.total_funded_mld,
        remaining_balance_mld: next_remaining_mld,
        reward_mode: normalized_mode,
        reward_mlc_per_winner: requested.reward_mlc_per_winner.max(0),
        reward_mld_per_winner: requested.reward_mld_per_winner.max(0),
        min_score_percent: requested.min_score_percent.clamp(0.0, 100.0),
        max_winners: requested.max_winners,
        winners_paid: current.winners_paid,
        status: next_status,
        top1_milestone_reward: requested.top1_milestone_reward.max(0),
        top1_milestone_reward_mld: requested.top1_milestone_reward_mld.max(0),
        one_time_per_user: requested.one_time_per_user,
        jackpot_splits_pct: requested.jackpot_splits_pct,
        reward_tiers: requested.reward_tiers.clone(),
        attached_badge_ids: requested.attached_badge_ids.clone(),
        funded_by: Some(
            current
                .funded_by
                .unwrap_or_else(|| creator_id.to_string()),
        ),
        settled_at: current.settled_at,
        settlement_summary: current.settlement_summary,
    };

    let bson_pool = to_bson(&updated_pool)
        .map_err(|_| AppError::internal("Không thể mã hóa cấu hình Quỹ thưởng."))?;
    db.col::<Exam>("exams")
        .update_one(
            doc! { "id": &exam.id },
            doc! { "$set": { "bounty_pool": bson_pool, "updated_at": now_iso() } },
        )
        .await?;

    state.cache.invalidate_exam(&exam.share_code, &exam.id).await;
    Ok(updated_pool)
}

/// Refunds 100% remaining dual-currency escrow (MLC + MLD) back to creator if exam is deleted/cancelled with zero valid logged-in submissions.
/// Forbids deleting an exam with an active bounty pool that already has valid logged-in participants (must settle or refund first).
pub async fn handle_bounty_on_exam_delete(
    state: &AppState,
    db: &Database,
    exam: &Exam,
) -> AppResult<i64> {
    let Some(ref pool) = exam.bounty_pool else {
        return Ok(0);
    };
    if pool.status != BountyPoolStatus::Active
        || (pool.remaining_balance <= 0 && pool.remaining_balance_mld <= 0)
    {
        return Ok(0);
    }

    let valid_subs = db
        .col::<Submission>("submissions")
        .count_documents(doc! {
            "exam_id": &exam.id,
            "student_id": { "$ne": null }
        })
        .await?;
    if valid_subs > 0 {
        return Err(AppError::conflict(
            "Đề thi đang có Quỹ thưởng và đã có thí sinh nộp bài. Vui lòng bấm \"Đóng đề & Chốt thưởng\" hoặc \"Thu hồi quỹ dư\" trước khi xóa đề.",
        ));
    }

    // Atomically claim ACTIVE -> REFUNDED so concurrent delete/settle/refund cannot double-refund
    let locked = db
        .col::<Exam>("exams")
        .find_one_and_update(
            doc! { "id": &exam.id, "bounty_pool.status": "ACTIVE" },
            doc! {
                "$set": {
                    "bounty_pool.status": "REFUNDED",
                    "bounty_pool.remaining_balance": 0_i64,
                    "bounty_pool.remaining_balance_mld": 0_i64,
                    "bounty_pool.settled_at": now_iso(),
                    "updated_at": now_iso(),
                }
            },
        )
        .return_document(ReturnDocument::Before)
        .await?;

    let Some(before_exam) = locked else {
        return Ok(0);
    };
    let refund_amt = before_exam
        .bounty_pool
        .as_ref()
        .map(|p| p.remaining_balance.max(0))
        .unwrap_or(0);
    let refund_mld = before_exam
        .bounty_pool
        .as_ref()
        .map(|p| p.remaining_balance_mld.max(0))
        .unwrap_or(0);
    if refund_amt <= 0 && refund_mld <= 0 {
        return Ok(0);
    }

    let creator_id = before_exam
        .bounty_pool
        .as_ref()
        .and_then(|p| p.funded_by.as_deref())
        .unwrap_or(&before_exam.creator_id);

    let tx = run_mlc_transaction(
        db,
        MlcTxSpec {
            user_id: creator_id.to_string(),
            idempotency_key: format!("bounty_refund_delete:{}", exam.id),
            kind: "EXAM_ESCROW_REFUND".to_string(),
            delta_mlc: refund_amt,
            delta_mld: refund_mld,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "exam_id": exam.id,
                "title_vi": format!("Hoàn trả Quỹ thưởng do hủy đề \"{}\"", exam.title),
                "refunded_mlc": refund_amt,
                "refunded_mld": refund_mld,
                "reason": "exam_deleted_no_submissions",
            }),
            ..Default::default()
        },
    )
    .await?;

    let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_escrow_refund", &[]);
    state
        .realtime
        .push_user(creator_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
    state.cache.invalidate_exam(&exam.share_code, &exam.id).await;
    Ok(refund_amt)
}

/// P0.3 Completion & Score-Threshold Dual-Currency Winner Payout from `exam.bounty_pool`.
/// Idempotency Key: `exam_reward:{examId}:{userId}`. Atomically decrements remaining MLC & MLD
/// and increments `winners_paid` when `< max_winners`.
#[allow(clippy::too_many_arguments)]
pub async fn try_award_exam_bounty_winner(
    state: &AppState,
    db: &Database,
    exam: &Exam,
    user_id: &str,
    display_name: &str,
    submission_id: &str,
    total_score_centi: i64,
    max_score_centi: i64,
) -> AppResult<Option<(i64, i64)>> {
    let latest_exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam.id })
        .await?
        .unwrap_or_else(|| exam.clone());

    let Some(pool) = latest_exam.bounty_pool.as_ref() else {
        return Ok(None);
    };
    if !pool.enabled || pool.status != BountyPoolStatus::Active {
        return Ok(None);
    }
    let mode = pool.reward_mode.trim().to_ascii_lowercase();
    if !matches!(mode.as_str(), "completion" | "score_threshold") {
        return Ok(None);
    }
    if mode == "score_threshold" {
        let pct = if max_score_centi > 0 {
            (total_score_centi as f64 / max_score_centi as f64) * 100.0
        } else {
            0.0
        };
        if pct + 1e-6 < pool.min_score_percent {
            return Ok(None);
        }
    }

    let pay_mlc = pool.reward_mlc_per_winner.max(0);
    let pay_mld = pool.reward_mld_per_winner.max(0);
    if pay_mlc == 0 && pay_mld == 0 {
        return Ok(None);
    }
    if pool.remaining_balance < pay_mlc || pool.remaining_balance_mld < pay_mld {
        return Ok(None);
    }
    if pool.max_winners > 0 && pool.winners_paid >= pool.max_winners {
        return Ok(None);
    }

    let idemp = format!("exam_reward:{}:{}", exam.id, user_id);
    let claim_type = "EXAM_WINNER_REWARD".to_string();
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    // 1. Reserve unique per-(exam, user) claim
    let claim_doc = BountyClaimDoc {
        id: Uuid::new_v4().to_string(),
        exam_id: exam.id.clone(),
        user_id: user_id.to_string(),
        claim_type: claim_type.clone(),
        amount_mlc: pay_mlc,
        submission_id: Some(submission_id.to_string()),
        idempotency_key: idemp.clone(),
        created_at: now.clone(),
        created_at_ms: now_ms,
    };
    let claims_col = db.col::<BountyClaimDoc>("bounty_claims");
    if let Err(err) = claims_col.insert_one(&claim_doc).await {
        if is_dup_key(&err) {
            return Ok(None);
        }
        return Err(AppError::from(err));
    }

    // 2. Atomic conditional decrement of remaining MLC + MLD and winners_paid < max_winners
    let mut filter = doc! {
        "id": &exam.id,
        "bounty_pool.status": "ACTIVE",
        "bounty_pool.remaining_balance": { "$gte": pay_mlc },
        "bounty_pool.remaining_balance_mld": { "$gte": pay_mld },
    };
    if pool.max_winners > 0 {
        filter.insert("bounty_pool.winners_paid", doc! { "$lt": pool.max_winners as i64 });
    }
    let payout_type = if mode == "score_threshold" {
        "SCORE_THRESHOLD_REWARD"
    } else {
        "COMPLETION_REWARD"
    };
    let payout_rec = BountyPayoutRecord {
        user_id: user_id.to_string(),
        display_name: display_name.to_string(),
        rank: 0,
        payout_type: payout_type.to_string(),
        amount_mlc: pay_mlc,
        amount_mld: pay_mld,
        items_granted: Vec::new(),
        custom_badge_id: None,
        idempotency_key: idemp.clone(),
        paid_at: now.clone(),
    };
    let bson_rec = to_bson(&payout_rec).unwrap_or(mongodb::bson::Bson::Null);

    let decremented = db
        .col::<Exam>("exams")
        .find_one_and_update(
            filter,
            doc! {
                "$inc": {
                    "bounty_pool.remaining_balance": -pay_mlc,
                    "bounty_pool.remaining_balance_mld": -pay_mld,
                    "bounty_pool.winners_paid": 1_i32,
                },
                "$push": { "bounty_pool.settlement_summary": bson_rec },
                "$set": { "updated_at": &now },
            },
        )
        .return_document(ReturnDocument::After)
        .await?;

    if decremented.is_none() {
        let _ = claims_col.delete_one(doc! { "id": &claim_doc.id }).await;
        return Ok(None);
    }

    // 3. Credit student wallet atomically with idempotency key `exam_reward:{examId}:{userId}`
    let tx = run_mlc_transaction(
        db,
        MlcTxSpec {
            user_id: user_id.to_string(),
            idempotency_key: idemp,
            kind: "EXAM_BOUNTY_WINNER".to_string(),
            delta_mlc: pay_mlc,
            delta_mld: pay_mld,
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "exam_id": exam.id,
                "submission_id": submission_id,
                "reward_mode": mode,
                "pay_mlc": pay_mlc,
                "pay_mld": pay_mld,
                "title_vi": format!("Nhận thưởng quỹ đề thi \"{}\"", exam.title),
            }),
            ..Default::default()
        },
    )
    .await?;

    let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_bounty_winner", &[]);
    state
        .realtime
        .push_user(user_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
    state.cache.invalidate_exam(&exam.share_code, &exam.id).await;

    Ok(Some((pay_mlc, pay_mld)))
}

/// Mode 1: Instant Top 1 Milestone Bounty (MLC + MLD) using unique `bounty_claims` + atomic `$gte` pool decrement.
pub async fn try_award_top1_milestone_bounty(
    state: &AppState,
    db: &Database,
    exam: &Exam,
    user_id: &str,
    display_name: &str,
    submission_id: &str,
) -> AppResult<Option<(i64, i64)>> {
    let latest_exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam.id })
        .await?
        .unwrap_or_else(|| exam.clone());

    let Some(pool) = latest_exam.bounty_pool.as_ref() else {
        return Ok(None);
    };
    let reward_mlc = pool.top1_milestone_reward.max(0);
    let reward_mld = pool.top1_milestone_reward_mld.max(0);
    if !pool.enabled
        || pool.status != BountyPoolStatus::Active
        || (reward_mlc == 0 && reward_mld == 0)
        || pool.remaining_balance < reward_mlc
        || pool.remaining_balance_mld < reward_mld
    {
        return Ok(None);
    }

    let claim_type = if pool.one_time_per_user {
        "TOP1_MILESTONE".to_string()
    } else {
        format!("TOP1_MILESTONE:{submission_id}")
    };
    let idemp = format!("bounty_top1:{}:{}:{}", exam.id, user_id, claim_type);
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let claim_doc = BountyClaimDoc {
        id: Uuid::new_v4().to_string(),
        exam_id: exam.id.clone(),
        user_id: user_id.to_string(),
        claim_type: claim_type.clone(),
        amount_mlc: reward_mlc,
        submission_id: Some(submission_id.to_string()),
        idempotency_key: idemp.clone(),
        created_at: now.clone(),
        created_at_ms: now_ms,
    };
    let claims_col = db.col::<BountyClaimDoc>("bounty_claims");
    if let Err(err) = claims_col.insert_one(&claim_doc).await {
        if is_dup_key(&err) {
            return Ok(None);
        }
        return Err(AppError::from(err));
    }

    let payout_rec = BountyPayoutRecord {
        user_id: user_id.to_string(),
        display_name: display_name.to_string(),
        rank: 1,
        payout_type: "TOP1_MILESTONE".to_string(),
        amount_mlc: reward_mlc,
        amount_mld: reward_mld,
        items_granted: Vec::new(),
        custom_badge_id: None,
        idempotency_key: idemp.clone(),
        paid_at: now.clone(),
    };
    let bson_rec = to_bson(&payout_rec).unwrap_or(mongodb::bson::Bson::Null);
    let mut filter = doc! {
        "id": &exam.id,
        "bounty_pool.status": "ACTIVE",
        "bounty_pool.remaining_balance": { "$gte": reward_mlc },
    };
    if reward_mld > 0 {
        filter.insert("bounty_pool.remaining_balance_mld", doc! { "$gte": reward_mld });
    }
    let decremented = db
        .col::<Exam>("exams")
        .find_one_and_update(
            filter,
            doc! {
                "$inc": {
                    "bounty_pool.remaining_balance": -reward_mlc,
                    "bounty_pool.remaining_balance_mld": -reward_mld,
                    "bounty_pool.winners_paid": 1_i32,
                },
                "$push": { "bounty_pool.settlement_summary": bson_rec },
                "$set": { "updated_at": &now },
            },
        )
        .return_document(ReturnDocument::After)
        .await?;

    if decremented.is_none() {
        let _ = claims_col.delete_one(doc! { "id": &claim_doc.id }).await;
        return Ok(None);
    }

    let tx = run_mlc_transaction(
        db,
        MlcTxSpec {
            user_id: user_id.to_string(),
            idempotency_key: idemp,
            kind: "BOUNTY_TOP1_MILESTONE".to_string(),
            delta_mlc: reward_mlc,
            delta_mld: reward_mld,
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "exam_id": exam.id,
                "submission_id": submission_id,
                "title_vi": format!("Thưởng chạm Top 1 đề thi \"{}\"", exam.title),
                "claim_type": claim_type,
                "reward_mlc": reward_mlc,
                "reward_mld": reward_mld,
            }),
            ..Default::default()
        },
    )
    .await?;

    let ws_patch = build_wallet_ws_patch(&tx.wallet, "bounty_top1_milestone", &[]);
    state
        .realtime
        .push_user(user_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
    state.cache.invalidate_exam(&exam.share_code, &exam.id).await;

    Ok(Some((reward_mlc, tx.wallet.balance)))
}

#[derive(Debug, Clone, Serialize)]
pub struct BountySettlementResult {
    pub settled: bool,
    pub already_settled: bool,
    pub total_disbursed_mlc: i64,
    pub total_disbursed_mld: i64,
    pub refunded_to_creator_mlc: i64,
    pub refunded_to_creator_mld: i64,
    pub payouts: Vec<BountyPayoutRecord>,
}

/// Mode 2: Idempotent Atomic Final Jackpot Settlement (`ACTIVE -> SETTLING -> SETTLED`) for BOTH MLC & MLD.
pub async fn settle_exam_bounty_jackpot(
    state: &AppState,
    db: &Database,
    exam_id: &str,
    close_exam_now: bool,
) -> AppResult<BountySettlementResult> {
    let exams_col = db.col::<Exam>("exams");
    let now = now_iso();

    let mut lock_set = doc! {
        "bounty_pool.status": "SETTLING",
        "updated_at": &now,
    };
    if close_exam_now {
        lock_set.insert("available_to", &now);
    }

    let locked_opt = exams_col
        .find_one_and_update(
            doc! {
                "id": exam_id,
                "bounty_pool.status": "ACTIVE",
            },
            doc! { "$set": lock_set },
        )
        .return_document(ReturnDocument::Before)
        .await?;

    let Some(exam_before) = locked_opt else {
        let cur = exams_col.find_one(doc! { "id": exam_id }).await?;
        let existing_payouts = cur
            .as_ref()
            .and_then(|e| e.bounty_pool.as_ref())
            .map(|p| p.settlement_summary.clone())
            .unwrap_or_default();
        return Ok(BountySettlementResult {
            settled: false,
            already_settled: true,
            total_disbursed_mlc: 0,
            total_disbursed_mld: 0,
            refunded_to_creator_mlc: 0,
            refunded_to_creator_mld: 0,
            payouts: existing_payouts,
        });
    };

    let pool = exam_before.bounty_pool.clone().unwrap_or_default();
    let remaining = pool.remaining_balance.max(0);
    let remaining_mld = pool.remaining_balance_mld.max(0);
    let mut new_payouts: Vec<BountyPayoutRecord> = Vec::new();
    let mut total_disbursed = 0_i64;
    let mut total_disbursed_mld = 0_i64;
    let mut refunded_to_creator = 0_i64;
    let mut refunded_to_creator_mld = 0_i64;

    if remaining > 0 || remaining_mld > 0 {
        let subs = db
            .col::<Submission>("submissions")
            .find(doc! { "exam_id": exam_id })
            .projection(doc! {
                "answers": 0,
                "question_results": 0,
                "question_timings": 0,
                "cheat_logs": 0,
            })
            .await?
            .try_collect::<Vec<_>>()
            .await?;

        let lb = build_azota_leaderboard_v2(
            &subs,
            &exam_before.effective_leaderboard_config(),
            None,
            None,
            None,
        );

        let mut all_ranked_users: Vec<(String, String, usize, f64)> = Vec::new();
        let mut seen_uid: HashSet<String> = HashSet::new();
        for entry in &lb.entries {
            if let Some(ref uid) = entry.student_id {
                if !uid.trim().is_empty() && seen_uid.insert(uid.clone()) {
                    all_ranked_users.push((uid.clone(), entry.name.clone(), entry.rank, entry.score));
                }
            }
        }
        let eligible_winners: Vec<(String, String, usize)> = all_ranked_users
            .iter()
            .take(3)
            .map(|(u, n, r, _)| (u.clone(), n.clone(), *r))
            .collect();

        if pool.reward_mode.eq_ignore_ascii_case("multi_tier") && !pool.reward_tiers.is_empty() {
            // v7.0 Flexible Multi-Tier Exam Rewards Settlement (exact_rank, rank_range, score_threshold)
            let mut rem_mlc = remaining;
            let mut rem_mld = remaining_mld;
            for (rule_idx, rule) in pool.reward_tiers.iter().enumerate() {
                let mode_low = rule.mode.trim().to_ascii_lowercase();
                let mut matched_users: Vec<(String, String, usize)> = Vec::new();
                match mode_low.as_str() {
                    "exact_rank" => {
                        let target_rank = rule.rank_from.unwrap_or(1).max(1);
                        if let Some((u, n, r, _)) = all_ranked_users.iter().find(|x| x.2 == target_rank) {
                            matched_users.push((u.clone(), n.clone(), *r));
                        }
                    }
                    "rank_range" => {
                        let r_from = rule.rank_from.unwrap_or(1).max(1);
                        let r_to = rule.rank_to.unwrap_or(r_from).max(r_from);
                        for (u, n, r, _) in &all_ranked_users {
                            if *r >= r_from && *r <= r_to {
                                matched_users.push((u.clone(), n.clone(), *r));
                            }
                        }
                    }
                    "score_threshold" => {
                        let min_s = rule.min_score.unwrap_or(0.0);
                        let cap = rule.max_winners.unwrap_or(100).max(1) as usize;
                        for (u, n, r, sc) in &all_ranked_users {
                            if *sc >= min_s {
                                matched_users.push((u.clone(), n.clone(), *r));
                                if matched_users.len() >= cap {
                                    break;
                                }
                            }
                        }
                    }
                    _ => {}
                }

                for (uid, name, rank) in matched_users {
                    let pay_mlc = rule.mlc.max(0).min(rem_mlc);
                    let pay_mld = rule.mld.max(0).min(rem_mld);
                    let mut grant_items = rule.item_ids.clone();
                    if let Some(ref bid) = rule.custom_badge_id {
                        let btrim = bid.trim();
                        if !btrim.is_empty() {
                            grant_items.push(format!("teacher_badge:{btrim}"));
                        }
                    }
                    if pay_mlc <= 0 && pay_mld <= 0 && grant_items.is_empty() {
                        continue;
                    }
                    let idemp = format!("bounty_tier:{exam_id}:r{rule_idx}:{uid}");
                    let tx = run_mlc_transaction(
                        db,
                        MlcTxSpec {
                            user_id: uid.clone(),
                            idempotency_key: idemp.clone(),
                            kind: "BOUNTY_MULTI_TIER".to_string(),
                            delta_mlc: pay_mlc,
                            delta_mld: pay_mld,
                            grant_items: grant_items.clone(),
                            flow_type: Some("faucet".to_string()),
                            metadata: json!({
                                "exam_id": exam_id,
                                "rank": rank,
                                "rule_id": rule.id,
                                "rule_label": rule.label,
                                "custom_badge_id": rule.custom_badge_id,
                                "title_vi": format!("Thưởng mốc thành tích Hạng #{rank} đề thi \"{}\"", exam_before.title),
                            }),
                            ..Default::default()
                        },
                    )
                    .await?;
                    rem_mlc = (rem_mlc - pay_mlc).max(0);
                    rem_mld = (rem_mld - pay_mld).max(0);
                    total_disbursed += pay_mlc;
                    total_disbursed_mld += pay_mld;
                    new_payouts.push(BountyPayoutRecord {
                        user_id: uid.clone(),
                        display_name: name,
                        rank,
                        payout_type: "MULTI_TIER_REWARD".to_string(),
                        amount_mlc: pay_mlc,
                        amount_mld: pay_mld,
                        items_granted: grant_items.clone(),
                        custom_badge_id: rule.custom_badge_id.clone(),
                        idempotency_key: idemp,
                        paid_at: now.clone(),
                    });
                    let ws_patch = build_wallet_ws_patch(&tx.wallet, "bounty_multi_tier", &grant_items);
                    state
                        .realtime
                        .push_user(&uid, RealtimeEvent::new("wallet:updated", None, ws_patch));
                }
            }

            // Refund any unspent escrow remainder cleanly back to creator
            if rem_mlc > 0 || rem_mld > 0 {
                let creator_id = pool
                    .funded_by
                    .as_deref()
                    .unwrap_or(&exam_before.creator_id);
                let idemp = format!("bounty_tier_refund:{exam_id}");
                let tx = run_mlc_transaction(
                    db,
                    MlcTxSpec {
                        user_id: creator_id.to_string(),
                        idempotency_key: idemp.clone(),
                        kind: "EXAM_ESCROW_REFUND".to_string(),
                        delta_mlc: rem_mlc,
                        delta_mld: rem_mld,
                        flow_type: Some("transfer".to_string()),
                        metadata: json!({
                            "exam_id": exam_id,
                            "title_vi": format!("Hoàn quỹ dư sau chốt thưởng đa mốc đề \"{}\"", exam_before.title),
                        }),
                        ..Default::default()
                    },
                )
                .await?;
                refunded_to_creator = rem_mlc;
                refunded_to_creator_mld = rem_mld;
                new_payouts.push(BountyPayoutRecord {
                    user_id: creator_id.to_string(),
                    display_name: exam_before.creator_name.clone(),
                    rank: 0,
                    payout_type: "CREATOR_REFUND".to_string(),
                    amount_mlc: rem_mlc,
                    amount_mld: rem_mld,
                    items_granted: Vec::new(),
                    custom_badge_id: None,
                    idempotency_key: idemp,
                    paid_at: now.clone(),
                });
                let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_escrow_refund", &[]);
                state
                    .realtime
                    .push_user(creator_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
            }
        } else if eligible_winners.is_empty() {
            let creator_id = pool
                .funded_by
                .as_deref()
                .unwrap_or(&exam_before.creator_id);
            let idemp = format!("bounty_jackpot_refund:{exam_id}");
            let tx = run_mlc_transaction(
                db,
                MlcTxSpec {
                    user_id: creator_id.to_string(),
                    idempotency_key: idemp.clone(),
                    kind: "EXAM_ESCROW_REFUND".to_string(),
                    delta_mlc: remaining,
                    delta_mld: remaining_mld,
                    flow_type: Some("transfer".to_string()),
                    metadata: json!({
                        "exam_id": exam_id,
                        "title_vi": format!("Hoàn trả Quỹ thưởng chung cuộc đề \"{}\" (chưa có thí sinh đăng nhập)", exam_before.title),
                        "refunded_mlc": remaining,
                        "refunded_mld": remaining_mld,
                    }),
                    ..Default::default()
                },
            )
            .await?;
            refunded_to_creator = remaining;
            refunded_to_creator_mld = remaining_mld;
            new_payouts.push(BountyPayoutRecord {
                user_id: creator_id.to_string(),
                display_name: exam_before.creator_name.clone(),
                rank: 0,
                payout_type: "CREATOR_REFUND".to_string(),
                amount_mlc: remaining,
                amount_mld: remaining_mld,
                items_granted: Vec::new(),
                custom_badge_id: None,
                idempotency_key: idemp,
                paid_at: now.clone(),
            });
            let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_escrow_refund", &[]);
            state
                .realtime
                .push_user(creator_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
        } else {
            let shares_mlc = compute_jackpot_distribution(
                remaining,
                pool.jackpot_splits_pct,
                eligible_winners.len(),
            );
            let shares_mld = compute_jackpot_distribution(
                remaining_mld,
                pool.jackpot_splits_pct,
                eligible_winners.len(),
            );
            for (idx, (uid, name, rank)) in eligible_winners.into_iter().enumerate() {
                let amt_mlc = shares_mlc.get(idx).copied().unwrap_or(0);
                let amt_mld = shares_mld.get(idx).copied().unwrap_or(0);
                if amt_mlc <= 0 && amt_mld <= 0 {
                    continue;
                }
                let idemp = format!("bounty_jackpot:{exam_id}:slot_{idx}:{uid}");
                let tx = run_mlc_transaction(
                    db,
                    MlcTxSpec {
                        user_id: uid.clone(),
                        idempotency_key: idemp.clone(),
                        kind: "BOUNTY_FINAL_JACKPOT".to_string(),
                        delta_mlc: amt_mlc,
                        delta_mld: amt_mld,
                        flow_type: Some("faucet".to_string()),
                        metadata: json!({
                            "exam_id": exam_id,
                            "rank": rank,
                            "amount_mlc": amt_mlc,
                            "amount_mld": amt_mld,
                            "title_vi": format!("Thưởng chung cuộc Hạng #{rank} đề thi \"{}\"", exam_before.title),
                        }),
                        ..Default::default()
                    },
                )
                .await?;
                total_disbursed += amt_mlc;
                total_disbursed_mld += amt_mld;
                new_payouts.push(BountyPayoutRecord {
                    user_id: uid.clone(),
                    display_name: name,
                    rank,
                    payout_type: "FINAL_JACKPOT".to_string(),
                    amount_mlc: amt_mlc,
                    amount_mld: amt_mld,
                    items_granted: Vec::new(),
                    custom_badge_id: None,
                    idempotency_key: idemp,
                    paid_at: now.clone(),
                });
                let ws_patch = build_wallet_ws_patch(&tx.wallet, "bounty_final_jackpot", &[]);
                state
                    .realtime
                    .push_user(&uid, RealtimeEvent::new("wallet:updated", None, ws_patch));
            }
        }
    }

    let mut all_payouts = pool.settlement_summary;
    all_payouts.extend(new_payouts.clone());
    let bson_summary = to_bson(&all_payouts).unwrap_or(mongodb::bson::Bson::Array(Vec::new()));

    exams_col
        .update_one(
            doc! { "id": exam_id },
            doc! {
                "$set": {
                    "bounty_pool.status": "SETTLED",
                    "bounty_pool.remaining_balance": 0_i64,
                    "bounty_pool.remaining_balance_mld": 0_i64,
                    "bounty_pool.settled_at": &now,
                    "bounty_pool.settlement_summary": bson_summary,
                    "updated_at": &now,
                }
            },
        )
        .await?;

    state
        .cache
        .invalidate_exam(&exam_before.share_code, &exam_before.id)
        .await;

    Ok(BountySettlementResult {
        settled: true,
        already_settled: false,
        total_disbursed_mlc: total_disbursed,
        total_disbursed_mld,
        refunded_to_creator_mlc: refunded_to_creator,
        refunded_to_creator_mld,
        payouts: new_payouts,
    })
}

/// Checks if an exam has an `ACTIVE` bounty pool past `available_to` and triggers lazy settlement.
pub async fn maybe_lazy_settle_exam_bounty(state: &AppState, db: &Database, exam: &Exam) -> bool {
    let Some(ref pool) = exam.bounty_pool else {
        return false;
    };
    if !pool.enabled || pool.status != BountyPoolStatus::Active {
        return false;
    }
    let Some(close_ms) = parse_iso_ms(exam.available_to.as_deref()) else {
        return false;
    };
    let now_ms = chrono::Utc::now().timestamp_millis();
    if now_ms < close_ms {
        return false;
    }
    match settle_exam_bounty_jackpot(state, db, &exam.id, false).await {
        Ok(res) => res.settled,
        Err(e) => {
            tracing::warn!(exam_id = %exam.id, error = %e, "Lazy bounty settlement failed");
            false
        }
    }
}

/// Spawns periodic Tokio background sweeper (every 30s) that settles any `ACTIVE` bounty pool
/// whose `available_to` close time has passed.
pub fn spawn_bounty_settlement_sweeper(state: AppState) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(30));
        loop {
            interval.tick().await;
            let Ok(db) = state.db.get().await else {
                continue;
            };
            let Ok(cursor) = db
                .col::<Exam>("exams")
                .find(doc! {
                    "bounty_pool.status": "ACTIVE",
                    "available_to": { "$ne": null },
                    "deleted_at": null,
                })
                .limit(50)
                .await
            else {
                continue;
            };
            let Ok(exams) = cursor.try_collect::<Vec<Exam>>().await else {
                continue;
            };
            let now_ms = chrono::Utc::now().timestamp_millis();
            for exam in exams {
                if let Some(close_ms) = parse_iso_ms(exam.available_to.as_deref()) {
                    if now_ms >= close_ms {
                        if let Err(e) = settle_exam_bounty_jackpot(&state, &db, &exam.id, false).await {
                            tracing::warn!(exam_id = %exam.id, error = %e, "Background bounty sweeper failed");
                        }
                    }
                }
            }
        }
    });
}

// =========================================================================
// 3. HTTP HANDLERS: BOUNTY FUND, SETTLE, EXAM ROOM SHOP & CURSOR LEDGER
// =========================================================================

#[derive(Deserialize)]
pub struct FundBountyRequest {
    #[serde(default)]
    pub total_funded: i64,
    #[serde(default)]
    pub total_funded_mld: i64,
    #[serde(default = "default_reward_mode_req")]
    pub reward_mode: String,
    #[serde(default)]
    pub reward_mlc_per_winner: i64,
    #[serde(default)]
    pub reward_mld_per_winner: i64,
    #[serde(default)]
    pub min_score_percent: f64,
    #[serde(default)]
    pub max_winners: u32,
    #[serde(default)]
    pub top1_milestone_reward: i64,
    #[serde(default)]
    pub top1_milestone_reward_mld: i64,
    #[serde(default = "default_true_bounty")]
    pub one_time_per_user: bool,
    #[serde(default = "default_splits")]
    pub jackpot_splits_pct: [i64; 3],
    #[serde(default)]
    pub reward_tiers: Vec<ExamRewardTierRule>,
    #[serde(default)]
    pub attached_badge_ids: Vec<String>,
}

fn default_reward_mode_req() -> String {
    "top_rank".to_string()
}

fn default_true_bounty() -> bool {
    true
}

fn default_splits() -> [i64; 3] {
    [100, 0, 0]
}

/// `POST /api/exams/{id}/bounty/fund` — Creator funds or tops up Dual-Currency (MLC + MLD) Exam Bounty Pool atomically.
pub async fn fund_exam_bounty_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<FundBountyRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let exam = find_owned_exam(&db, &id, &auth).await?;
    let spec = ExamBountyPool {
        enabled: true,
        total_funded: req.total_funded,
        remaining_balance: req.total_funded,
        total_funded_mld: req.total_funded_mld,
        remaining_balance_mld: req.total_funded_mld,
        reward_mode: req.reward_mode,
        reward_mlc_per_winner: req.reward_mlc_per_winner,
        reward_mld_per_winner: req.reward_mld_per_winner,
        min_score_percent: req.min_score_percent,
        max_winners: req.max_winners,
        status: BountyPoolStatus::Active,
        top1_milestone_reward: req.top1_milestone_reward,
        top1_milestone_reward_mld: req.top1_milestone_reward_mld,
        one_time_per_user: req.one_time_per_user,
        jackpot_splits_pct: req.jackpot_splits_pct,
        reward_tiers: req.reward_tiers,
        attached_badge_ids: req.attached_badge_ids,
        ..Default::default()
    };
    let updated_pool = fund_exam_bounty_escrow(&state, &db, &auth.user.id, &exam, &spec).await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    Ok(Json(json!({
        "ok": true,
        "bounty_pool": updated_pool,
        "wallet_balance": wallet.balance,
        "wallet_mld_balance": wallet.mld_balance,
    })))
}

/// `POST /api/exams/{id}/bounty/refund` — Teacher/Admin clicks "Thu hồi quỹ dư":
/// Atomically zeroes remaining MLC & MLD balances, marks status `REFUNDED`, and credits exact
/// remaining balances back to creator wallet (`EXAM_ESCROW_REFUND`).
pub async fn refund_exam_bounty_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let exam = find_owned_exam(&db, &id, &auth).await?;
    let now = now_iso();

    let locked = db
        .col::<Exam>("exams")
        .find_one_and_update(
            doc! {
                "id": &exam.id,
                "bounty_pool.status": "ACTIVE",
            },
            doc! {
                "$set": {
                    "bounty_pool.status": "REFUNDED",
                    "bounty_pool.remaining_balance": 0_i64,
                    "bounty_pool.remaining_balance_mld": 0_i64,
                    "bounty_pool.settled_at": &now,
                    "updated_at": &now,
                }
            },
        )
        .return_document(ReturnDocument::Before)
        .await?;

    let Some(before_exam) = locked else {
        let cur_exam = db.col::<Exam>("exams").find_one(doc! { "id": &exam.id }).await?;
        let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
        return Ok(Json(json!({
            "ok": true,
            "already_refunded": true,
            "refunded_mlc": 0,
            "refunded_mld": 0,
            "bounty_pool": cur_exam.and_then(|e| e.bounty_pool),
            "wallet_balance": wallet.balance,
            "wallet_mld_balance": wallet.mld_balance,
        })));
    };

    let pool_before = before_exam.bounty_pool.clone().unwrap_or_default();
    let refund_mlc = pool_before.remaining_balance.max(0);
    let refund_mld = pool_before.remaining_balance_mld.max(0);
    let beneficiary_id = pool_before
        .funded_by
        .as_deref()
        .unwrap_or(&before_exam.creator_id)
        .to_string();

    let idemp = format!("exam_escrow_refund:{}", exam.id);
    if refund_mlc > 0 || refund_mld > 0 {
        let tx = run_mlc_transaction(
            &db,
            MlcTxSpec {
                user_id: beneficiary_id.clone(),
                idempotency_key: idemp.clone(),
                kind: "EXAM_ESCROW_REFUND".to_string(),
                delta_mlc: refund_mlc,
                delta_mld: refund_mld,
                flow_type: Some("transfer".to_string()),
                metadata: json!({
                    "exam_id": exam.id,
                    "title_vi": format!("Thu hồi quỹ dư đề thi \"{}\"", exam.title),
                    "refunded_mlc": refund_mlc,
                    "refunded_mld": refund_mld,
                }),
                ..Default::default()
            },
        )
        .await?;

        let payout_rec = BountyPayoutRecord {
            user_id: beneficiary_id.clone(),
            display_name: auth.user.full_name.clone(),
            rank: 0,
            payout_type: "CREATOR_REFUND".to_string(),
            amount_mlc: refund_mlc,
            amount_mld: refund_mld,
            items_granted: Vec::new(),
            custom_badge_id: None,
            idempotency_key: idemp,
            paid_at: now.clone(),
        };
        if let Ok(bson_rec) = to_bson(&payout_rec) {
            let _ = db
                .col::<Exam>("exams")
                .update_one(
                    doc! { "id": &exam.id },
                    doc! { "$push": { "bounty_pool.settlement_summary": bson_rec } },
                )
                .await;
        }

        let ws_patch = build_wallet_ws_patch(&tx.wallet, "exam_escrow_refund", &[]);
        state
            .realtime
            .push_user(&beneficiary_id, RealtimeEvent::new("wallet:updated", None, ws_patch));
    }

    state.cache.invalidate_exam(&exam.share_code, &exam.id).await;
    let updated_exam = db.col::<Exam>("exams").find_one(doc! { "id": &exam.id }).await?;
    let wallet = get_or_init_wallet(&db, &beneficiary_id).await?;
    Ok(Json(json!({
        "ok": true,
        "refunded_mlc": refund_mlc,
        "refunded_mld": refund_mld,
        "bounty_pool": updated_exam.and_then(|e| e.bounty_pool),
        "wallet_balance": wallet.balance,
        "wallet_mld_balance": wallet.mld_balance,
    })))
}

/// `POST /api/exams/{id}/bounty/settle` — Teacher clicks "Đóng đề & Chốt thưởng".
pub async fn settle_exam_bounty_endpoint(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let exam = find_owned_exam(&db, &id, &auth).await?;
    let res = settle_exam_bounty_jackpot(&state, &db, &exam.id, true).await?;
    let updated_exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam.id })
        .await?;
    Ok(Json(json!({
        "ok": true,
        "settlement": res,
        "bounty_pool": updated_exam.and_then(|e| e.bounty_pool),
    })))
}

// =========================================================================
// 4. DB-BACKED EXAM ROOM SHOP (Themes + Custom Exam Effects, Anti-Inflation Prices)
// =========================================================================

pub fn default_exam_shop_items() -> Vec<ExamShopItemDoc> {
    vec![
        // ── Chủ đề Phòng thi (500 – 1.500 MLC) ──────────────────────────
        ExamShopItemDoc {
            id: "exam_theme_default".into(),
            category: "exam_theme".into(),
            name: "Phòng thi Tiêu chuẩn".into(),
            description: "Giao diện phòng thi sáng rõ, tối ưu đọc đề dài và chống mỏi mắt.".into(),
            price_mlc: 0,
            rarity: "common".into(),
            skin_key: "default".into(),
            preview_colors: vec!["#F8FAFC".into(), "#FFFFFF".into(), "#4F46E5".into()],
            sort_order: 1,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "exam_theme_minimal_zen".into(),
            category: "exam_theme".into(),
            name: "Minimalist Zen".into(),
            description: "Không gian tĩnh tâm tối giản, giảm nhiễu thị giác để tập trung sâu.".into(),
            price_mlc: 500,
            rarity: "rare".into(),
            skin_key: "minimal-zen".into(),
            preview_colors: vec!["#F5F5F0".into(), "#FFFFFF".into(), "#0F766E".into()],
            sort_order: 2,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "exam_theme_pastel".into(),
            category: "exam_theme".into(),
            name: "Pastel Dịu Mắt".into(),
            description: "Tông oải hương và bạc hà nhẹ nhàng giúp giảm áp lực phòng thi.".into(),
            price_mlc: 650,
            rarity: "rare".into(),
            skin_key: "pastel".into(),
            preview_colors: vec!["#FAF5FF".into(), "#FFFFFF".into(), "#9333EA".into()],
            sort_order: 3,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "exam_theme_classic_paper".into(),
            category: "exam_theme".into(),
            name: "Giấy thi Cổ điển".into(),
            description: "Mô phỏng giấy đề thi ngà ấm thanh lịch với kiểu chữ học thuật chuẩn mực.".into(),
            price_mlc: 800,
            rarity: "epic".into(),
            skin_key: "classic-paper".into(),
            preview_colors: vec!["#F7F1E3".into(), "#FFFDF7".into(), "#9A3412".into()],
            sort_order: 4,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "exam_theme_cyberpunk_neon".into(),
            category: "exam_theme".into(),
            name: "Cyberpunk Neon".into(),
            description: "Phòng thi tương lai với viền neon lam-hồng sắc nét và độ tương phản cao.".into(),
            price_mlc: 1200,
            rarity: "legendary".into(),
            skin_key: "cyberpunk-neon".into(),
            preview_colors: vec!["#090614".into(), "#EC4899".into(), "#06B6D4".into()],
            sort_order: 5,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "exam_theme_galaxy".into(),
            category: "exam_theme".into(),
            name: "Vũ trụ Galaxy".into(),
            description: "Nền tinh vân sâu thẳm điểm ánh sao cực quang đầy cảm hứng chinh phục điểm 10.".into(),
            price_mlc: 1500,
            rarity: "mythic".into(),
            skin_key: "galaxy".into(),
            preview_colors: vec!["#07091A".into(), "#6366F1".into(), "#22D3EE".into()],
            sort_order: 6,
            is_active: true,
        },
        // ── Hiệu ứng chọn đáp án (150 – 280 MLC) ────────────────────────
        ExamShopItemDoc {
            id: "ans_fx_default".into(),
            category: "answer_effect".into(),
            name: "Phản hồi Chuẩn".into(),
            description: "Đổi màu khung đáp án sắc nét tức thì khi chọn.".into(),
            price_mlc: 0,
            rarity: "common".into(),
            skin_key: "default".into(),
            preview_colors: vec!["#4F46E5".into(), "#EEF2FF".into()],
            sort_order: 10,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "ans_fx_ripple".into(),
            category: "answer_effect".into(),
            name: "Sóng sáng Phản hồi".into(),
            description: "Vòng sóng lan tỏa nhẹ mỗi khi bạn chốt phương án trả lời.".into(),
            price_mlc: 150,
            rarity: "common".into(),
            skin_key: "ripple".into(),
            preview_colors: vec!["#0EA5E9".into(), "#38BDF8".into()],
            sort_order: 11,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "ans_fx_neon_pulse".into(),
            category: "answer_effect".into(),
            name: "Xung Điện Quang".into(),
            description: "Nhịp sáng viền năng lượng sắc lẹm tạo cảm giác chắc chắn từng câu.".into(),
            price_mlc: 220,
            rarity: "rare".into(),
            skin_key: "neon-pulse".into(),
            preview_colors: vec!["#EC4899".into(), "#22D3EE".into()],
            sort_order: 12,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "ans_fx_starlight".into(),
            category: "answer_effect".into(),
            name: "Hạt Sao Hội Tụ".into(),
            description: "Ánh kim tinh tế nổi bật trên ô đáp án đang được chọn.".into(),
            price_mlc: 280,
            rarity: "epic".into(),
            skin_key: "starlight".into(),
            preview_colors: vec!["#F59E0B".into(), "#FDE68A".into()],
            sort_order: 13,
            is_active: true,
        },
        // ── Hiệu ứng chuyển câu (160 – 240 MLC) ─────────────────────────
        ExamShopItemDoc {
            id: "trans_fx_default".into(),
            category: "transition_effect".into(),
            name: "Chuyển câu Nhanh".into(),
            description: "Chuyển trực tiếp đến câu tiếp theo không độ trễ.".into(),
            price_mlc: 0,
            rarity: "common".into(),
            skin_key: "default".into(),
            preview_colors: vec!["#64748B".into(), "#E2E8F0".into()],
            sort_order: 20,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "trans_fx_smooth_slide".into(),
            category: "transition_effect".into(),
            name: "Trượt Mượt Lụa".into(),
            description: "Chuyển khung câu hỏi trượt dọc êm ái, liền mạch.".into(),
            price_mlc: 160,
            rarity: "common".into(),
            skin_key: "smooth-slide".into(),
            preview_colors: vec!["#6366F1".into(), "#A5B4FC".into()],
            sort_order: 21,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "trans_fx_spotlight".into(),
            category: "transition_effect".into(),
            name: "Tiêu Điểm Ánh Sáng".into(),
            description: "Làm nổi bật câu hỏi đang làm bằng quầng sáng tập trung tinh tế.".into(),
            price_mlc: 240,
            rarity: "rare".into(),
            skin_key: "spotlight".into(),
            preview_colors: vec!["#10B981".into(), "#6EE7B7".into()],
            sort_order: 22,
            is_active: true,
        },
        // ── Giao diện đồng hồ đếm ngược (150 – 260 MLC) ─────────────────
        ExamShopItemDoc {
            id: "timer_skin_default".into(),
            category: "timer_skin".into(),
            name: "Đồng hồ Chuẩn".into(),
            description: "Đồng hồ số đơn sắc dễ đọc, tự đổi màu khi sắp hết giờ.".into(),
            price_mlc: 0,
            rarity: "common".into(),
            skin_key: "default".into(),
            preview_colors: vec!["#0F172A".into(), "#E2E8F0".into()],
            sort_order: 30,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "timer_skin_minimal".into(),
            category: "timer_skin".into(),
            name: "Nhịp Thở Tối Giản".into(),
            description: "Khung thời gian thanh mảnh nhẹ mắt giúp giữ nhịp bình tĩnh.".into(),
            price_mlc: 150,
            rarity: "common".into(),
            skin_key: "minimal".into(),
            preview_colors: vec!["#0D9488".into(), "#CCFBF1".into()],
            sort_order: 31,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "timer_skin_flip".into(),
            category: "timer_skin".into(),
            name: "Đồng hồ Lật Số Cổ Điển".into(),
            description: "Kiểu ô lật số đậm nét như đồng hồ thi đấu chuyên nghiệp.".into(),
            price_mlc: 200,
            rarity: "rare".into(),
            skin_key: "flip".into(),
            preview_colors: vec!["#1E293B".into(), "#F59E0B".into()],
            sort_order: 32,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "timer_skin_neon_ring".into(),
            category: "timer_skin".into(),
            name: "Vòng Năng Lượng Tiến Độ".into(),
            description: "Viền sáng neon theo tiến độ thời gian còn lại cực kỳ trực quan.".into(),
            price_mlc: 260,
            rarity: "epic".into(),
            skin_key: "neon-ring".into(),
            preview_colors: vec!["#06B6D4".into(), "#8B5CF6".into()],
            sort_order: 33,
            is_active: true,
        },
        // ── Hiệu ứng ăn mừng khi nộp bài (180 – 300 MLC) ────────────────
        ExamShopItemDoc {
            id: "celeb_fx_default".into(),
            category: "celebration_effect".into(),
            name: "Pháo Giấy Cơ Bản".into(),
            description: "Chúc mừng gọn nhẹ khi đạt kết quả tốt sau bài thi.".into(),
            price_mlc: 0,
            rarity: "common".into(),
            skin_key: "default".into(),
            preview_colors: vec!["#10B981".into(), "#4F46E5".into()],
            sort_order: 40,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "celeb_fx_gold_confetti".into(),
            category: "celebration_effect".into(),
            name: "Pháo Giấy Hoàng Kim".into(),
            description: "Cơn mưa ánh kim lấp lánh tôn vinh thành tích cao của bạn.".into(),
            price_mlc: 180,
            rarity: "rare".into(),
            skin_key: "gold-confetti".into(),
            preview_colors: vec!["#F59E0B".into(), "#FDE047".into()],
            sort_order: 41,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "celeb_fx_aurora".into(),
            category: "celebration_effect".into(),
            name: "Cực Quang Chiến Thắng".into(),
            description: "Dải hào quang bắc cực rực rỡ tỏa sáng quanh bảng điểm.".into(),
            price_mlc: 250,
            rarity: "epic".into(),
            skin_key: "aurora".into(),
            preview_colors: vec!["#22D3EE".into(), "#A855F7".into()],
            sort_order: 42,
            is_active: true,
        },
        ExamShopItemDoc {
            id: "celeb_fx_galaxy_fireworks".into(),
            category: "celebration_effect".into(),
            name: "Pháo Hoa Tinh Vân".into(),
            description: "Màn pháo hoa tinh tú bùng nổ mượt mà khi nộp bài đạt điểm cao.".into(),
            price_mlc: 300,
            rarity: "legendary".into(),
            skin_key: "galaxy-fireworks".into(),
            preview_colors: vec!["#EC4899".into(), "#6366F1".into(), "#FBBF24".into()],
            sort_order: 43,
            is_active: true,
        },
    ]
}

static EXAM_SHOP_REGISTRY: OnceLock<Vec<ExamShopItemDoc>> = OnceLock::new();

/// Authoritative in-memory slice of all 21 Exam Room Shop items (Single Source of Truth).
pub fn all_exam_shop_items() -> &'static [ExamShopItemDoc] {
    EXAM_SHOP_REGISTRY.get_or_init(default_exam_shop_items)
}

/// Looks up an Exam Room Shop item by canonical ID or frontend alias (case-insensitive).
pub fn lookup_exam_shop_item(raw_id: &str) -> Option<&'static ExamShopItemDoc> {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return None;
    }
    let normalized = match trimmed.to_ascii_lowercase().as_str() {
        "timer_default" => "timer_skin_default",
        "timer_minimal" => "timer_skin_minimal",
        "timer_flip" => "timer_skin_flip",
        "timer_neon_ring" => "timer_skin_neon_ring",
        _ => trimmed,
    };
    all_exam_shop_items()
        .iter()
        .find(|it| it.id.eq_ignore_ascii_case(normalized))
}

/// Looks up an Exam Room Shop item for a specific category by canonical ID OR `skin_key` (e.g. `"galaxy"` -> `"exam_theme_galaxy"`).
pub fn lookup_exam_shop_item_for_slot(
    category: &str,
    raw_val: &str,
) -> Option<&'static ExamShopItemDoc> {
    let trimmed = raw_val.trim();
    if trimmed.is_empty() {
        return None;
    }
    let norm_slug = trimmed.to_ascii_lowercase().replace('_', "-");
    all_exam_shop_items().iter().find(|it| {
        it.category == category
            && (it.id.eq_ignore_ascii_case(trimmed)
                || it.skin_key.eq_ignore_ascii_case(&norm_slug))
    })
}

/// Checks if a requested category string matches an `ExamShopItemDoc.category` (accepts canonical & v4 alias names).
pub fn exam_shop_category_matches(item: &ExamShopItemDoc, requested: &str) -> bool {
    let req = requested.trim().to_ascii_lowercase();
    if item.category == req {
        return true;
    }
    matches!(
        (item.category.as_str(), req.as_str()),
        ("exam_theme", "theme" | "exam_themes")
            | ("transition_effect", "transition" | "transitions")
            | ("timer_skin", "timer_style" | "timer")
            | ("celebration_effect", "celebration" | "celebrations")
            | ("answer_effect", "answer" | "answer_effects")
    )
}

/// Checks whether a user owns an Exam Room Shop item (free items `price_mlc == 0` are always owned,
/// matching canonical ID, `skin_key`, `theme:`-stripped, and case-insensitive aliases!).
pub fn is_exam_shop_item_owned(owned_items: &[String], item: &ExamShopItemDoc) -> bool {
    if item.price_mlc <= 0 {
        return true;
    }
    let canon_id = crate::models_v3::canonicalize_inventory_id(&item.id);
    let canon_skin = crate::models_v3::canonicalize_inventory_id(&item.skin_key);
    owned_items.iter().any(|o| {
        let t = o.trim();
        let co = crate::models_v3::canonicalize_inventory_id(t);
        t.eq_ignore_ascii_case(&item.id)
            || t.eq_ignore_ascii_case(&item.skin_key)
            || (!canon_id.is_empty() && co == canon_id)
            || (!canon_skin.is_empty() && co == canon_skin)
    })
}

/// P0.1 Unified Exam Room Ownership Check against full `UserWalletDoc` + active Admin overrides:
/// checks `inventory[canonical].quantity >= 1`, `owned_items` (canonical/alias/`skin_key`/`theme:`-insensitive),
/// free items (`price_mlc <= 0`), active 0-price overrides, AND currently equipped slots (`equipped` & `exam_equipped`).
pub fn is_exam_shop_item_owned_wallet(
    wallet: &UserWalletDoc,
    item: &ExamShopItemDoc,
    active_overrides: &[crate::models_v3::ShopItemOverrideDoc],
) -> bool {
    if item.price_mlc <= 0 {
        return true;
    }
    if active_overrides.iter().any(|ov| {
        ov.is_active
            && !ov.is_deleted
            && (ov.id.eq_ignore_ascii_case(&item.id) || ov.id.eq_ignore_ascii_case(&item.skin_key))
            && ov.price_mlc <= 0
            && ov.price_mld <= 0
    }) {
        return true;
    }
    let canon_id = crate::models_v3::canonicalize_inventory_id(&item.id);
    let canon_skin = crate::models_v3::canonicalize_inventory_id(&item.skin_key);
    if wallet
        .inventory
        .get(&canon_id)
        .map(|e| e.quantity >= 1)
        .unwrap_or(false)
        || (!canon_skin.is_empty()
            && wallet
                .inventory
                .get(&canon_skin)
                .map(|e| e.quantity >= 1)
                .unwrap_or(false))
    {
        return true;
    }
    if is_exam_shop_item_owned(&wallet.owned_items, item) {
        return true;
    }
    crate::catalog_registry::wallet_equipped_ids_all(wallet)
        .into_iter()
        .any(|eq| {
            let ceq = crate::models_v3::canonicalize_inventory_id(eq);
            eq.eq_ignore_ascii_case(&item.id)
                || eq.eq_ignore_ascii_case(&item.skin_key)
                || ceq == canon_id
                || (!canon_skin.is_empty() && ceq == canon_skin)
        })
}

/// Ensures legacy MongoDB records never leak technical FPS jargon into the Shop UI.
pub fn sanitize_exam_shop_description(id: &str, desc: &str) -> String {
    if id == "trans_fx_smooth_slide" || desc.to_ascii_uppercase().contains("FPS") {
        if let Some(authoritative) = lookup_exam_shop_item(id) {
            return authoritative.description.clone();
        }
    }
    desc.to_string()
}

/// Serializes Exam Room items with optional ownership & equipped status flags.
pub fn build_exam_shop_items_json(
    items: &[ExamShopItemDoc],
    owned_set: Option<&HashSet<String>>,
    exam_equipped: Option<&ExamEquippedLoadout>,
) -> Vec<serde_json::Value> {
    items
        .iter()
        .map(|it| {
            let owned = it.price_mlc == 0
                || owned_set.map(|s| s.contains(&it.id)).unwrap_or(false);
            let equipped = exam_equipped
                .map(|eq| match it.category.as_str() {
                    "exam_theme" => {
                        eq.exam_theme == it.id
                            || (eq.exam_theme.is_empty() && it.price_mlc == 0)
                    }
                    "answer_effect" => {
                        eq.answer_effect == it.id
                            || (eq.answer_effect.is_empty() && it.price_mlc == 0)
                    }
                    "transition_effect" => {
                        eq.transition_effect == it.id
                            || (eq.transition_effect.is_empty() && it.price_mlc == 0)
                    }
                    "timer_skin" => {
                        eq.timer_skin == it.id
                            || (eq.timer_skin.is_empty() && it.price_mlc == 0)
                    }
                    "celebration_effect" => {
                        eq.celebration_effect == it.id
                            || (eq.celebration_effect.is_empty() && it.price_mlc == 0)
                    }
                    _ => false,
                })
                .unwrap_or(it.price_mlc == 0);
            json!({
                "id": it.id,
                "category": it.category,
                "name": it.name,
                "description": sanitize_exam_shop_description(&it.id, &it.description),
                "price_mlc": it.price_mlc,
                "rarity": it.rarity,
                "skin_key": it.skin_key,
                "preview_colors": it.preview_colors,
                "sort_order": it.sort_order,
                "owned": owned,
                "equipped": equipped,
            })
        })
        .collect()
}

/// Idempotently seeds real Exam Room Shop items into MongoDB `exam_shop_items` on server startup.
/// Also updates legacy `trans_fx_smooth_slide` description so `"FPS"` never appears in DB docs.
pub async fn seed_exam_shop_items(db: &Database) {
    let col = db.col::<ExamShopItemDoc>("exam_shop_items");
    for item in default_exam_shop_items() {
        let _ = col
            .update_one(
                doc! { "id": &item.id },
                doc! {
                    "$setOnInsert": to_bson(&item).unwrap_or(mongodb::bson::Bson::Null)
                },
            )
            .upsert(true)
            .await;
        if item.id == "trans_fx_smooth_slide" {
            let _ = col
                .update_one(
                    doc! { "id": "trans_fx_smooth_slide" },
                    doc! { "$set": { "description": &item.description } },
                )
                .await;
        }
    }
}

/// `GET /api/economy/exam-shop` — Real DB-backed Exam Room Themes & Effects catalog + ownership state.
pub async fn get_exam_shop(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let col = db.col::<ExamShopItemDoc>("exam_shop_items");
    let mut items = col
        .find(doc! { "is_active": true })
        .sort(doc! { "sort_order": 1 })
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    if items.is_empty() {
        seed_exam_shop_items(&db).await;
        items = col
            .find(doc! { "is_active": true })
            .sort(doc! { "sort_order": 1 })
            .await?
            .try_collect::<Vec<_>>()
            .await?;
    }

    let (owned_items, owned_set, exam_equipped, balance) = if let Some(ref user) = opt_auth.0 {
        let w = get_or_init_wallet(&db, &user.id).await?;
        let set: HashSet<String> = w.owned_items.iter().cloned().collect();
        (w.owned_items, set, w.exam_equipped, w.balance)
    } else {
        (Vec::new(), HashSet::new(), ExamEquippedLoadout::default(), 0)
    };

    let enriched = build_exam_shop_items_json(&items, Some(&owned_set), Some(&exam_equipped));
    let equipped_exam_loadout = exam_equipped.to_canonical();

    Ok(Json(json!({
        "items": enriched,
        "owned_items": owned_items,
        "exam_equipped": exam_equipped,
        "equipped_exam_loadout": equipped_exam_loadout,
        "balance": balance,
    })))
}

#[derive(Deserialize)]
pub struct PurchaseExamShopRequest {
    pub item_id: String,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/economy/exam-shop/purchase` — Atomic DB purchase for Exam Room skins/effects.
/// Enforces server-side price, atomic `balance >= price`, atomic `owned_items $nin [item.id]`, and idempotency_key.
pub async fn purchase_exam_shop_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<PurchaseExamShopRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let item_id = req.item_id.trim();
    if item_id.is_empty() || item_id.len() > 128 || item_id.chars().any(char::is_control) {
        return Err(AppError::validation(
            "INVALID_ITEM_ID",
            "Mã vật phẩm phòng thi không hợp lệ.",
        ));
    }

    // Authoritative server-side lookup (DB + canonical in-memory registry fallback; never trusts client price)
    let item = match db
        .col::<ExamShopItemDoc>("exam_shop_items")
        .find_one(doc! { "id": item_id, "is_active": true })
        .await?
    {
        Some(mut db_item) => {
            if let Some(reg) = lookup_exam_shop_item(&db_item.id) {
                db_item.price_mlc = reg.price_mlc;
                db_item.description = reg.description.clone();
            }
            db_item
        }
        None => lookup_exam_shop_item(item_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("Không tìm thấy vật phẩm phòng thi này."))?,
    };

    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    if is_exam_shop_item_owned(&wallet.owned_items, &item) {
        let canonical = wallet.exam_equipped.to_canonical();
        return Ok(Json(json!({
            "ok": true,
            "purchased": false,
            "already_owned": true,
            "balance": wallet.balance,
            "owned_items": wallet.owned_items,
            "exam_equipped": wallet.exam_equipped,
            "equipped_exam_loadout": canonical,
            "item_id": item.id,
        })));
    }

    if wallet.balance < item.price_mlc {
        return Err(AppError::validation(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MetaLearn Coin không đủ (cần {} MLC, hiện có {} MLC).",
                item.price_mlc, wallet.balance
            ),
        ));
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128 && !s.chars().any(char::is_control))
        .map(str::to_string)
        .unwrap_or_else(|| format!("exam_shop_buy:{}:{}", auth.user.id, item.id));

    let outcome = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "SHOP_PURCHASE".to_string(),
            delta_mlc: -item.price_mlc,
            grant_items: vec![item.id.clone()],
            require_unowned_grant_items: true,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "item_id": item.id,
                "category": item.category,
                "title_vi": format!("Mua giao diện phòng thi \"{}\"", item.name),
                "price_mlc": item.price_mlc,
            }),
            ..Default::default()
        },
    )
    .await?;

    if !outcome.duplicate {
        let ws_patch =
            build_wallet_ws_patch(&outcome.wallet, "exam_shop_purchase", std::slice::from_ref(&item.id));
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new("wallet:updated", None, ws_patch),
        );
    }

    let canonical = outcome.wallet.exam_equipped.to_canonical();
    Ok(Json(json!({
        "ok": true,
        "purchased": !outcome.duplicate,
        "already_owned": outcome.duplicate,
        "balance": outcome.wallet.balance,
        "owned_items": outcome.wallet.owned_items,
        "exam_equipped": outcome.wallet.exam_equipped,
        "equipped_exam_loadout": canonical,
        "item_id": item.id,
    })))
}

#[derive(Deserialize)]
pub struct EquipExamShopRequest {
    pub item_id: String,
}

/// `PUT /api/economy/exam-shop/equip` — Equips an owned (or free) Exam Room skin/effect.
pub async fn equip_exam_shop_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<EquipExamShopRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let item_id = req.item_id.trim();
    let item = match db
        .col::<ExamShopItemDoc>("exam_shop_items")
        .find_one(doc! { "id": item_id, "is_active": true })
        .await?
    {
        Some(db_item) => db_item,
        None => lookup_exam_shop_item(item_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("Không tìm thấy vật phẩm phòng thi này."))?,
    };

    let _guard = state.lock_user(&auth.user.id).await;
    let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
    if !is_exam_shop_item_owned_wallet(&wallet, &item, &overrides) {
        return Err(AppError::item_not_owned(
            item.id.clone(),
            "Bạn chưa sở hữu vật phẩm phòng thi này.",
        ));
    }

    let field_path = match item.category.as_str() {
        "exam_theme" => "exam_equipped.exam_theme",
        "answer_effect" => "exam_equipped.answer_effect",
        "transition_effect" => "exam_equipped.transition_effect",
        "timer_skin" => "exam_equipped.timer_skin",
        "celebration_effect" => "exam_equipped.celebration_effect",
        _ => {
            return Err(AppError::validation(
                "INVALID_CATEGORY",
                "Danh mục phòng thi không hợp lệ.",
            ));
        }
    };

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    field_path: &item.id,
                    "updated_at": &now,
                    "updated_at_ms": now_ms,
                },
                "$inc": { "version": 1_i64 },
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví."))?;

    let canonical = updated.exam_equipped.to_canonical();
    state.cache.put_wallet_hot(&updated).await;
    state.cache.bootstrap_cache.invalidate(&auth.user.id).await;
    Ok(Json(json!({
        "ok": true,
        "exam_equipped": updated.exam_equipped,
        "equipped_exam_loadout": canonical,
        "balance": updated.balance,
        "wallet": updated,
    })))
}

// =========================================================================
// 5. UNIFIED TRANSPARENT TRANSACTION LEDGER (CURSOR-BASED PAGINATION)
// =========================================================================

#[derive(Deserialize, Default)]
pub struct MlcLedgerQuery {
    pub cursor: Option<String>,
    pub limit: Option<i64>,
    pub tx_type: Option<String>,
    pub exam_id: Option<String>,
}

/// `GET /api/economy/mlc-ledger` — Cursor-based financial audit trail for Students & Creators.
pub async fn list_mlc_ledger(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<MlcLedgerQuery>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let mut filter = doc! { "user_id": &auth.user.id };

    if let Some(ref tt) = q.tx_type {
        let trimmed = tt.trim().to_ascii_uppercase();
        if !trimmed.is_empty() && trimmed != "ALL" {
            if trimmed == "BOUNTY" {
                filter.insert(
                    "tx_type",
                    doc! { "$in": ["BOUNTY_FUND_ESCROW", "BOUNTY_TOP1_MILESTONE", "BOUNTY_FINAL_JACKPOT", "BOUNTY_REFUND"] },
                );
            } else if trimmed == "EXAM" {
                filter.insert(
                    "tx_type",
                    doc! { "$in": ["EXAM_SCORE_REWARD", "BOUNTY_TOP1_MILESTONE", "BOUNTY_FINAL_JACKPOT"] },
                );
            } else {
                filter.insert("tx_type", trimmed);
            }
        }
    }
    if let Some(ref eid) = q.exam_id {
        let trimmed = eid.trim();
        if !trimmed.is_empty() {
            filter.insert("exam_id", trimmed);
        }
    }
    if let Some(ref raw_cur) = q.cursor {
        if let Some((ts_str, id_str)) = raw_cur.trim().split_once('|') {
            if let Ok(ts) = ts_str.parse::<i64>() {
                filter.insert(
                    "$or",
                    vec![
                        doc! { "created_at_ms": { "$lt": ts } },
                        doc! { "created_at_ms": ts, "id": { "$lt": id_str } },
                    ],
                );
            }
        }
    }

    let mut rows = db
        .col::<MlcLedgerDoc>("mlc_ledger")
        .find(filter)
        .sort(doc! { "created_at_ms": -1, "id": -1 })
        .limit(limit + 1)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let has_more = rows.len() > limit as usize;
    if has_more {
        rows.truncate(limit as usize);
    }
    let next_cursor = if has_more {
        rows.last().map(|r| format!("{}|{}", r.created_at_ms, r.id))
    } else {
        None
    };

    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    Ok(Json(json!({
        "items": rows,
        "has_more": has_more,
        "hasMore": has_more,
        "next_cursor": next_cursor,
        "balance": wallet.balance,
        "daily_mlc_earned": wallet.daily_mlc_earned,
        "daily_mlc_cap": state.config.mlc_daily_cap,
    })))
}

/// Builds a standardized `MlcLedgerDoc` from an `MlcTxSpec` & outcome (mirrored inside `economy_tx.rs`).
#[allow(clippy::too_many_arguments)]
pub fn build_mlc_ledger_doc(
    user_id: &str,
    idempotency_key: &str,
    kind: &str,
    delta_mlc: i64,
    balance_after: i64,
    metadata: &serde_json::Value,
    now: &str,
    now_ms: i64,
) -> MlcLedgerDoc {
    let tx_type = match kind {
        "EXAM_SCORE_REWARD"
        | "EXAM_ESCROW_LOCK"
        | "EXAM_ESCROW_REFUND"
        | "EXAM_BOUNTY_WINNER"
        | "BOUNTY_FUND_ESCROW"
        | "BOUNTY_TOP1_MILESTONE"
        | "BOUNTY_FINAL_JACKPOT"
        | "BOUNTY_REFUND"
        | "SHOP_PURCHASE" => kind.to_string(),
        k if k.contains("purchase") || k.contains("shop") => "SHOP_PURCHASE".to_string(),
        k if k.contains("exam") => "EXAM_SCORE_REWARD".to_string(),
        _ => "OTHER".to_string(),
    };
    let exam_id = metadata
        .get("exam_id")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let title_vi = metadata
        .get("title_vi")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| match tx_type.as_str() {
            "EXAM_SCORE_REWARD" => "Thưởng điểm hoàn thành bài thi".to_string(),
            "EXAM_ESCROW_LOCK" | "BOUNTY_FUND_ESCROW" => "Nạp Quỹ thưởng Đề thi".to_string(),
            "EXAM_ESCROW_REFUND" | "BOUNTY_REFUND" => "Thu hồi phần dư Quỹ thưởng".to_string(),
            "EXAM_BOUNTY_WINNER" => "Nhận thưởng Quỹ đề thi".to_string(),
            "BOUNTY_TOP1_MILESTONE" => "Thưởng nóng chạm Top 1".to_string(),
            "BOUNTY_FINAL_JACKPOT" => "Thưởng chung cuộc Bảng xếp hạng".to_string(),
            "SHOP_PURCHASE" => "Mua sắm vật phẩm Cửa hàng".to_string(),
            _ => format!("Giao dịch Xu MLC ({kind})"),
        });

    MlcLedgerDoc {
        id: Uuid::new_v4().to_string(),
        idempotency_key: idempotency_key.to_string(),
        user_id: user_id.to_string(),
        exam_id,
        tx_type,
        direction: if delta_mlc >= 0 {
            "CREDIT".to_string()
        } else {
            "DEBIT".to_string()
        },
        amount: delta_mlc,
        balance_after,
        title_vi,
        metadata: metadata.clone(),
        created_at: now.to_string(),
        created_at_ms: now_ms,
    }
}

// =========================================================================
// 6. UNIT & CONCURRENCY TESTS (`tokio::join!` FOR MILESTONE & JACKPOT)
// =========================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::Arc;
    use tokio::sync::Mutex;

    /// In-memory transactional bounty harness mirroring MongoDB's exact atomic gates:
    /// - Unique index on `(exam_id, user_id, claim_type)` for Milestone claims
    /// - Conditional `$gte` pool decrement
    /// - Atomic `ACTIVE -> SETTLING -> SETTLED` status lock for Final Jackpot
    /// - Unique `idempotency_key` ledger table
    struct AtomicBountyEngine {
        remaining_balance: i64,
        status: BountyPoolStatus,
        milestone_reward: i64,
        one_time_per_user: bool,
        jackpot_splits_pct: [i64; 3],
        claims_unique: HashSet<(String, String, String)>,
        ledger_idempotency: HashSet<String>,
        wallets: HashMap<String, i64>,
    }

    impl AtomicBountyEngine {
        fn new(initial_pool: i64, milestone_reward: i64, splits: [i64; 3]) -> Self {
            Self {
                remaining_balance: initial_pool,
                status: BountyPoolStatus::Active,
                milestone_reward,
                one_time_per_user: true,
                jackpot_splits_pct: splits,
                claims_unique: HashSet::new(),
                ledger_idempotency: HashSet::new(),
                wallets: HashMap::new(),
            }
        }

        fn try_claim_top1(&mut self, exam_id: &str, user_id: &str, req_id: &str) -> i64 {
            if self.status != BountyPoolStatus::Active || self.milestone_reward <= 0 {
                return 0;
            }
            let claim_type = if self.one_time_per_user {
                "TOP1_MILESTONE".to_string()
            } else {
                format!("TOP1_MILESTONE:{req_id}")
            };
            let key = (exam_id.to_string(), user_id.to_string(), claim_type.clone());
            // Unique index gate
            if !self.claims_unique.insert(key.clone()) {
                return 0;
            }
            // Conditional $gte pool decrement
            if self.remaining_balance < self.milestone_reward {
                self.claims_unique.remove(&key);
                return 0;
            }
            let idemp = format!("bounty_top1:{exam_id}:{user_id}:{claim_type}");
            if !self.ledger_idempotency.insert(idemp) {
                return 0;
            }
            self.remaining_balance -= self.milestone_reward;
            *self.wallets.entry(user_id.to_string()).or_insert(0) += self.milestone_reward;
            self.milestone_reward
        }

        fn try_settle_jackpot(&mut self, exam_id: &str, winners: &[&str], creator_id: &str) -> i64 {
            // Atomic ACTIVE -> SETTLING lock
            if self.status != BountyPoolStatus::Active {
                return 0;
            }
            self.status = BountyPoolStatus::Settling;
            let pool_rem = self.remaining_balance;
            let mut disbursed = 0_i64;

            if pool_rem > 0 {
                if winners.is_empty() {
                    let idemp = format!("bounty_jackpot_refund:{exam_id}");
                    if self.ledger_idempotency.insert(idemp) {
                        *self.wallets.entry(creator_id.to_string()).or_insert(0) += pool_rem;
                        disbursed += pool_rem;
                    }
                } else {
                    let shares = compute_jackpot_distribution(
                        pool_rem,
                        self.jackpot_splits_pct,
                        winners.len(),
                    );
                    for (idx, (&uid, &amt)) in winners.iter().zip(shares.iter()).enumerate() {
                        if amt <= 0 {
                            continue;
                        }
                        let idemp = format!("bounty_jackpot:{exam_id}:slot_{idx}:{uid}");
                        if self.ledger_idempotency.insert(idemp) {
                            *self.wallets.entry(uid.to_string()).or_insert(0) += amt;
                            disbursed += amt;
                        }
                    }
                }
            }

            self.remaining_balance = 0;
            self.status = BountyPoolStatus::Settled;
            disbursed
        }
    }

    #[test]
    fn exam_score_mlc_floor_delta_and_daily_cap_invariants() {
        // 8.50 / 10.00 -> 85 MLC; 10.00 / 10.00 -> 100 MLC; 7.25 / 10.00 -> 73 MLC
        assert_eq!(compute_exam_score_mlc(850, 1000), 85);
        assert_eq!(compute_exam_score_mlc(1000, 1000), 100);
        assert_eq!(compute_exam_score_mlc(725, 1000), 73);
        assert_eq!(score_10_to_mlc_i64(8.5), 85);
        // Non-10 max score normalizes cleanly (e.g., 17/20 = 8.5/10 -> 85 MLC)
        assert_eq!(compute_exam_score_mlc(1700, 2000), 85);

        // Layer 1: Guest gets 0 MLC
        let guest = evaluate_exam_score_reward(false, 950, 1000, 120, 10, 0, 0, 500);
        assert_eq!(guest.awarded_mlc, 0);
        assert_eq!(guest.reason, "GUEST_NO_REWARD");

        // Layer 2a: 1-second spam submit gets 0 MLC
        let spam = evaluate_exam_score_reward(true, 1000, 1000, 1, 10, 0, 0, 500);
        assert_eq!(spam.awarded_mlc, 0);
        assert_eq!(spam.reason, "DURATION_TOO_SHORT");

        // Layer 2b: First valid attempt (6.0 -> 60 MLC), repeat same/lower (5.5 -> 0), PB improvement (8.5 -> +25 delta)
        let first = evaluate_exam_score_reward(true, 600, 1000, 180, 10, 0, 0, 500);
        assert_eq!(first.awarded_mlc, 60);
        assert!(first.is_personal_best);

        let repeat_lower = evaluate_exam_score_reward(true, 550, 1000, 180, 10, 60, 60, 500);
        assert_eq!(repeat_lower.awarded_mlc, 0);
        assert_eq!(repeat_lower.reason, "NO_PERSONAL_BEST_IMPROVEMENT");

        let pb_delta = evaluate_exam_score_reward(true, 850, 1000, 200, 10, 60, 60, 500);
        assert_eq!(pb_delta.delta_mlc, 25);
        assert_eq!(pb_delta.awarded_mlc, 25);
        assert_eq!(pb_delta.reason, "PERSONAL_BEST_IMPROVEMENT");

        // Layer 3: Daily cap (500 MLC/day): user already earned 470 today, new 8.0 score (+80 delta) capped at 30!
        let capped = evaluate_exam_score_reward(true, 800, 1000, 200, 10, 0, 470, 500);
        assert_eq!(capped.delta_mlc, 80);
        assert_eq!(capped.awarded_mlc, 30);
        assert_eq!(capped.daily_remaining_after, 0);
        assert_eq!(capped.reason, "AWARDED_CAPPED_BY_DAILY_LIMIT");

        let exhausted = evaluate_exam_score_reward(true, 1000, 1000, 200, 10, 0, 500, 500);
        assert_eq!(exhausted.awarded_mlc, 0);
        assert_eq!(exhausted.reason, "DAILY_CAP_REACHED");
    }

    #[test]
    fn jackpot_integer_distribution_conserves_every_single_mlc() {
        // 1000 MLC split 60/25/15 -> 600, 250, 150
        assert_eq!(compute_jackpot_distribution(1000, [60, 25, 15], 3), vec![600, 250, 150]);
        // Odd remainder: 100 MLC split 34/33/33 -> 34 + 33 + 33 = 100; 101 MLC -> 35 + 33 + 33 = 101 (remainder -> Top 1)
        let odd = compute_jackpot_distribution(101, [34, 33, 33], 3);
        assert_eq!(odd.iter().sum::<i64>(), 101);
        assert_eq!(odd, vec![35, 33, 33]);
        // Only 1 winner -> receives 100% of remaining pool
        assert_eq!(compute_jackpot_distribution(777, [60, 25, 15], 1), vec![777]);
        // 2 winners on [60, 25, 15] -> scaled over 85 weight, remainder -> Top 1
        let two = compute_jackpot_distribution(1000, [60, 25, 15], 2);
        assert_eq!(two.iter().sum::<i64>(), 1000);
        assert!(two[0] > two[1]);
    }

    #[tokio::test]
    async fn concurrent_top1_milestone_and_final_jackpot_never_overdraw_or_double_pay() {
        // Pool has 250 MLC, Top 1 milestone = 100 MLC (so at most 2 distinct users can claim 100 MLC -> 50 MLC left!)
        let engine = Arc::new(Mutex::new(AtomicBountyEngine::new(250, 100, [60, 25, 15])));

        // Race 8 concurrent tasks: u1 x3 (duplicate user), u2 x2, u3 x2, u4 x1
        let claim_task = |eng: Arc<Mutex<AtomicBountyEngine>>, uid: &'static str, rid: &'static str| async move {
            tokio::task::yield_now().await;
            let mut guard = eng.lock().await;
            guard.try_claim_top1("exam-bounty-1", uid, rid)
        };

        let (r1, r2, r3, r4, r5, r6, r7, r8) = tokio::join!(
            claim_task(engine.clone(), "u1", "r1"),
            claim_task(engine.clone(), "u1", "r2"),
            claim_task(engine.clone(), "u1", "r3"),
            claim_task(engine.clone(), "u2", "r4"),
            claim_task(engine.clone(), "u2", "r5"),
            claim_task(engine.clone(), "u3", "r6"),
            claim_task(engine.clone(), "u3", "r7"),
            claim_task(engine.clone(), "u4", "r8"),
        );

        let milestone_total = r1 + r2 + r3 + r4 + r5 + r6 + r7 + r8;
        assert_eq!(milestone_total, 200, "Only 2 x 100 MLC can be claimed from 250 MLC pool");
        {
            let guard = engine.lock().await;
            assert_eq!(guard.remaining_balance, 50, "Pool balance must never go negative");
            // Same user u1 must never receive more than 100 MLC
            assert!(*guard.wallets.get("u1").unwrap_or(&0) <= 100);
            assert!(*guard.wallets.get("u2").unwrap_or(&0) <= 100);
        }

        // Now race 6 concurrent Final Jackpot Settlement calls via tokio::join!
        let settle_task = |eng: Arc<Mutex<AtomicBountyEngine>>| async move {
            tokio::task::yield_now().await;
            let mut guard = eng.lock().await;
            guard.try_settle_jackpot("exam-bounty-1", &["u1", "u2", "u3"], "creator-1")
        };

        let (s1, s2, s3, s4, s5, s6) = tokio::join!(
            settle_task(engine.clone()),
            settle_task(engine.clone()),
            settle_task(engine.clone()),
            settle_task(engine.clone()),
            settle_task(engine.clone()),
            settle_task(engine.clone()),
        );

        let settled_sum = s1 + s2 + s3 + s4 + s5 + s6;
        assert_eq!(settled_sum, 50, "Exactly ONE settlement executes and disburses remaining 50 MLC");
        let non_zero_settlements = [s1, s2, s3, s4, s5, s6].iter().filter(|&&x| x > 0).count();
        assert_eq!(non_zero_settlements, 1);

        let guard = engine.lock().await;
        assert_eq!(guard.status, BountyPoolStatus::Settled);
        assert_eq!(guard.remaining_balance, 0);
        let total_wallet_credits: i64 = guard.wallets.values().sum();
        assert_eq!(
            total_wallet_credits, 250,
            "Total disbursed across milestones + final jackpot must equal initial 250 MLC exactly"
        );
    }

    #[test]
    fn exam_shop_registry_has_21_items_and_zero_fps_jargon() {
        let items = all_exam_shop_items();
        assert_eq!(items.len(), 21);
        for it in items {
            assert!(
                !it.description.to_ascii_uppercase().contains("FPS"),
                "Forbidden 'FPS' leaked in exam shop item {}: {}",
                it.id,
                it.description
            );
            assert!(
                !it.name.to_ascii_uppercase().contains("FPS"),
                "Forbidden 'FPS' leaked in exam shop item name {}",
                it.id
            );
        }
        let slide = lookup_exam_shop_item("trans_fx_smooth_slide").expect("trans_fx_smooth_slide");
        assert_eq!(
            slide.description,
            "Chuyển khung câu hỏi trượt dọc êm ái, liền mạch."
        );
        // Legacy DB description containing FPS is sanitized automatically
        assert_eq!(
            sanitize_exam_shop_description(
                "trans_fx_smooth_slide",
                "Chuyển khung câu hỏi mượt mà theo trục dọc chuẩn 60–120FPS."
            ),
            "Chuyển khung câu hỏi trượt dọc êm ái, liền mạch."
        );
    }

    #[test]
    fn v6_dual_currency_bounty_pool_validation_and_backward_compat_deserialization() {
        // Legacy JSON missing all v6 fields deserializes cleanly with defaults
        let legacy: ExamBountyPool = serde_json::from_value(json!({
            "enabled": true,
            "total_funded": 500,
            "remaining_balance": 500,
            "status": "ACTIVE",
            "top1_milestone_reward": 100
        }))
        .expect("legacy bounty pool deserialization");
        assert_eq!(legacy.total_funded_mld, 0);
        assert_eq!(legacy.remaining_balance_mld, 0);
        assert_eq!(legacy.reward_mode, "top_rank");
        assert_eq!(legacy.max_winners, 0);
        assert_eq!(legacy.winners_paid, 0);
        assert!(validate_bounty_pool_config(&legacy).is_ok());

        // MLD-only completion pool passes cleanly!
        let mld_pool = ExamBountyPool {
            enabled: true,
            total_funded: 0,
            remaining_balance: 0,
            total_funded_mld: 20,
            remaining_balance_mld: 20,
            reward_mode: "score_threshold".to_string(),
            reward_mlc_per_winner: 0,
            reward_mld_per_winner: 2,
            min_score_percent: 80.0,
            max_winners: 10,
            ..Default::default()
        };
        assert!(validate_bounty_pool_config(&mld_pool).is_ok());

        // Invalid reward mode & out-of-range score rejected
        let mut bad_mode = mld_pool.clone();
        bad_mode.reward_mode = "hack_mode".to_string();
        assert!(validate_bounty_pool_config(&bad_mode).is_err());

        let mut bad_score = mld_pool.clone();
        bad_score.min_score_percent = 120.0;
        assert!(validate_bounty_pool_config(&bad_score).is_err());

        let mut bad_mld = mld_pool.clone();
        bad_mld.reward_mld_per_winner = 25; // exceeds total_funded_mld=20
        assert!(validate_bounty_pool_config(&bad_mld).is_err());
    }
}
