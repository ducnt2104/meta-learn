//! Phase 5 Backend Hooks:
//! - Interactive 2D/3D Lab Progress & Micro-Quiz MLC Reward (`POST /api/library/progress`)
//! - Knowledge Radar & "Hôm nay nên ôn gì" Recommendations (`GET /api/analytics/knowledge-radar`)
//! - Public User Profile Card & 180-day Activity Heatmap (`GET /api/users/{id}/public-profile`)
//! - Persistent Dashboard Widget Layout (`PUT /api/auth/dashboard-layout`)

use crate::db_collections::ConsolidatedDbExt;
use crate::auth::{AuthUser, OptionalAuthUser};
use crate::catalog_registry;
use crate::cpu_guard::measure_db;
use crate::economy_tx::{get_wallet_hot, run_mlc_transaction_cached, MlcTxSpec};
use crate::error::{AppError, AppResult};
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::models::{now_iso, MistakeNotebookEntry, Submission, User};
use crate::models_v3::{LabProgressDoc, UserWalletDoc};
use crate::routes::quests::record_quest_action;
use crate::state::AppState;
use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::response::Response;
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Bson, Document};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{BTreeMap, HashMap};
use std::sync::Arc;
use std::time::Duration;
use uuid::Uuid;

const LAB_PROGRESS_SOFT_TTL: Duration = Duration::from_secs(60);
const LAB_PROGRESS_HARD_TTL: Duration = Duration::from_secs(240);
const KNOWLEDGE_RADAR_SOFT_TTL: Duration = Duration::from_secs(60);
const KNOWLEDGE_RADAR_HARD_TTL: Duration = Duration::from_secs(240);
const PUBLIC_PROFILE_SOFT_TTL: Duration = Duration::from_secs(60);
const PUBLIC_PROFILE_HARD_TTL: Duration = Duration::from_secs(300);
const WEEKLY_RANK_MAP_SOFT_TTL: Duration = Duration::from_secs(60);
const WEEKLY_RANK_MAP_HARD_TTL: Duration = Duration::from_secs(300);

// =========================================================================
// 0. NONLINEAR RPG LEVEL CURVE & REAL PET GAMEPLAY BUFFS (SINGLE SOURCE)
// =========================================================================

const RPG_BASE_STEP_EXP: u64 = 250;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RpgLevelInfo {
    pub level: u64,
    pub exp: u64,
    #[serde(rename = "levelExpStart")]
    pub level_exp_start_camel: u64,
    pub level_exp_start: u64,
    #[serde(rename = "nextLevelExp")]
    pub next_level_exp_camel: u64,
    pub next_level_exp: u64,
    #[serde(rename = "expInLevel")]
    pub exp_in_level_camel: u64,
    pub exp_in_level: u64,
    #[serde(rename = "expNeededInLevel")]
    pub exp_needed_in_level_camel: u64,
    pub exp_needed_in_level: u64,
    #[serde(rename = "progressPct")]
    pub progress_pct_camel: f64,
    pub progress_pct: f64,
}

/// Exact parity with `frontend/src/lib/format.ts::computeRpgLevel`.
/// Level L starts at `125 * L * (L - 1)` EXP; `10_003_940 EXP -> Lv.283`.
pub fn compute_rpg_level(exp: u64) -> RpgLevelInfo {
    let level = ((((1.0 + (8.0 * (exp as f64)) / (RPG_BASE_STEP_EXP as f64)).sqrt()) - 1.0) / 2.0)
        .floor()
        .max(0.0) as u64
        + 1;
    let level_exp_start = (RPG_BASE_STEP_EXP.saturating_mul(level).saturating_mul(level.saturating_sub(1))) / 2;
    let next_level_exp = (RPG_BASE_STEP_EXP.saturating_mul(level.saturating_add(1)).saturating_mul(level)) / 2;
    let exp_in_level = exp.saturating_sub(level_exp_start);
    let exp_needed_in_level = next_level_exp
        .saturating_sub(level_exp_start)
        .max(RPG_BASE_STEP_EXP);
    let progress_pct = (((exp_in_level as f64) / (exp_needed_in_level as f64)) * 1000.0)
        .round()
        .clamp(0.0, 1000.0)
        / 10.0;

    RpgLevelInfo {
        level,
        exp,
        level_exp_start_camel: level_exp_start,
        level_exp_start,
        next_level_exp_camel: next_level_exp,
        next_level_exp,
        exp_in_level_camel: exp_in_level,
        exp_in_level,
        exp_needed_in_level_camel: exp_needed_in_level,
        exp_needed_in_level,
        progress_pct_camel: progress_pct,
        progress_pct,
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct PetBuffs {
    pub pet_id: String,
    pub stage: u8,
    pub rarity: String,
    #[serde(rename = "mlcBonusPct")]
    pub mlc_bonus_pct_camel: u32,
    pub mlc_bonus_pct: u32,
    #[serde(rename = "expBonusPct")]
    pub exp_bonus_pct_camel: u32,
    pub exp_bonus_pct: u32,
    #[serde(rename = "streakShield")]
    pub streak_shield_camel: bool,
    pub streak_shield: bool,
    #[serde(rename = "wrongReviewReminder")]
    pub wrong_review_reminder_camel: bool,
    pub wrong_review_reminder: bool,
}

pub fn compute_pet_buffs(pet_id: &str, stage: u8) -> PetBuffs {
    let trimmed = pet_id.trim();
    if trimmed.is_empty() {
        return PetBuffs::default();
    }
    let st = stage.clamp(1, 4);
    let rarity = catalog_registry::lookup_item(trimmed)
        .map(|it| it.rarity)
        .unwrap_or("common");
    let (mlc_pct, exp_pct, streak_shield) = match rarity {
        "mythic" | "unique" => (10 + (st as u32) * 6, 15 + (st as u32) * 8, true),
        "legendary" => (6 + (st as u32) * 5, 10 + (st as u32) * 6, st >= 2),
        "epic" => (4 + (st as u32) * 4, 6 + (st as u32) * 5, st >= 4),
        "rare" => (2 + (st as u32) * 3, 4 + (st as u32) * 4, false),
        _ => ((st as u32) * 2, (st as u32) * 3, false),
    };
    let wrong_reminder = st >= 2
        || trimmed.contains("cu_")
        || trimmed.contains("meo")
        || trimmed.contains("robot")
        || trimmed.contains("soc");

    PetBuffs {
        pet_id: trimmed.to_string(),
        stage: st,
        rarity: rarity.to_string(),
        mlc_bonus_pct_camel: mlc_pct,
        mlc_bonus_pct: mlc_pct,
        exp_bonus_pct_camel: exp_pct,
        exp_bonus_pct: exp_pct,
        streak_shield_camel: streak_shield,
        streak_shield,
        wrong_review_reminder_camel: wrong_reminder,
        wrong_review_reminder: wrong_reminder,
    }
}

pub fn compute_pet_buffs_for_wallet(wallet: Option<&UserWalletDoc>) -> PetBuffs {
    let Some(w) = wallet else {
        return PetBuffs::default();
    };
    let pet_id = if !w.equipped.pet_id.trim().is_empty() {
        w.equipped.pet_id.trim()
    } else if let Some(ref ps) = w.pet_state {
        ps.pet_id.trim()
    } else {
        ""
    };
    if pet_id.is_empty() {
        return PetBuffs::default();
    }
    let stage = w
        .pet_state
        .as_ref()
        .filter(|ps| ps.pet_id == pet_id || w.equipped.pet_id.is_empty())
        .map(|ps| ps.stage.clamp(1, 4))
        .unwrap_or(1);
    compute_pet_buffs(pet_id, stage)
}

pub fn apply_bonus_pct_i64(base: i64, pct: u32) -> i64 {
    if base <= 0 || pct == 0 {
        return base;
    }
    ((base as f64) * (1.0 + (pct as f64) / 100.0)).round() as i64
}

pub fn apply_bonus_pct_u64(base: u64, pct: u32) -> u64 {
    if base == 0 || pct == 0 {
        return base;
    }
    ((base as f64) * (1.0 + (pct as f64) / 100.0)).round() as u64
}

// =========================================================================
// 1. LAB PROGRESS & MICRO-QUIZ COMPLETION (`POST /api/library/progress`, `GET /api/library/progress/mine`)
// =========================================================================

/// Validates a lab slug/ID for both `shared_library` IDs and client-side `labs-catalog` / legacy slugs.
pub fn is_valid_lab_slug(raw: &str) -> bool {
    let trimmed = raw.trim();
    !trimmed.is_empty()
        && trimmed.len() <= 120
        && trimmed
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b':' | b'/'))
}

#[derive(Deserialize)]
pub struct LabProgressRequest {
    #[serde(alias = "lab_id")]
    pub lab_slug: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub completed_steps: Vec<usize>,
    #[serde(default)]
    pub quiz_passed: bool,
    #[serde(default)]
    pub quiz_score: u32,
    #[serde(default)]
    pub quiz_total: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct LabProgressSummary {
    pub lab_id: String,
    pub completed: bool,
    pub quiz_passed: bool,
    pub quiz_score: u32,
    pub quiz_total: u32,
    pub runs_count: u32,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
struct ProjectedLabRow {
    #[serde(default)]
    lab_slug: String,
    #[serde(default)]
    quiz_passed: bool,
    #[serde(default)]
    quiz_score: u32,
    #[serde(default)]
    quiz_total: u32,
    #[serde(default)]
    runs_count: u32,
    #[serde(default)]
    reward_claimed: bool,
    #[serde(default)]
    exp_earned: u64,
    #[serde(default)]
    mlc_earned: u64,
    #[serde(default)]
    updated_at: String,
}

/// `GET /api/library/progress/mine` — SWR + Singleflight cached summary of caller's completed labs
/// and cumulative EXP/MLC earned from Interactive Lab quick verification quizzes.
pub async fn get_my_lab_progress(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let uid = auth.user.id.clone();
    let db_c = db.clone();
    let uid_c = uid.clone();

    let (payload, outcome) = state
        .cache
        .get_or_load_swr_value(
            &state.cache.lab_progress_swr,
            uid,
            "lab_progress",
            LAB_PROGRESS_SOFT_TTL,
            LAB_PROGRESS_HARD_TTL,
            move || {
                let db_i = db_c.clone();
                let u = uid_c.clone();
                async move {
                    let docs = measure_db(
                        db_i.col::<ProjectedLabRow>("lab_progress")
                            .find(doc! { "user_id": &u })
                            .projection(doc! {
                                "_id": 0,
                                "lab_slug": 1,
                                "quiz_passed": 1,
                                "quiz_score": 1,
                                "quiz_total": 1,
                                "runs_count": 1,
                                "reward_claimed": 1,
                                "exp_earned": 1,
                                "mlc_earned": 1,
                                "updated_at": 1,
                            })
                            .sort(doc! { "updated_at_ms": -1 })
                            .limit(500),
                    )
                    .await
                    .map_err(|e| e.to_string())?
                    .try_collect::<Vec<ProjectedLabRow>>()
                    .await
                    .map_err(|e| e.to_string())?;

                    let mut completed_ids: Vec<String> = Vec::new();
                    let mut progress_by_id: HashMap<String, LabProgressSummary> = HashMap::new();
                    let mut total_exp_earned = 0u64;
                    let mut total_mlc_earned = 0u64;

                    for p in docs {
                        let completed = p.quiz_passed;
                        if completed {
                            completed_ids.push(p.lab_slug.clone());
                        }
                        let exp_for_row = if p.exp_earned > 0 {
                            p.exp_earned
                        } else if p.reward_claimed {
                            40
                        } else {
                            0
                        };
                        let mlc_for_row = if p.mlc_earned > 0 {
                            p.mlc_earned
                        } else if p.reward_claimed {
                            30
                        } else {
                            0
                        };
                        total_exp_earned = total_exp_earned.saturating_add(exp_for_row);
                        total_mlc_earned = total_mlc_earned.saturating_add(mlc_for_row);

                        progress_by_id.insert(
                            p.lab_slug.clone(),
                            LabProgressSummary {
                                lab_id: p.lab_slug,
                                completed,
                                quiz_passed: p.quiz_passed,
                                quiz_score: p.quiz_score,
                                quiz_total: p.quiz_total,
                                runs_count: p.runs_count.max(1),
                                updated_at: p.updated_at,
                            },
                        );
                    }

                    Ok::<serde_json::Value, String>(json!({
                        "completed_ids": completed_ids,
                        "progress_by_id": progress_by_id,
                        "completed_count": completed_ids.len(),
                        "total_exp_earned": total_exp_earned,
                        "total_mlc_earned": total_mlc_earned,
                    }))
                }
            },
        )
        .await
        .map_err(|e| AppError::internal(format!("Lab progress error: {e}")))?;

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        Some(outcome.header_str()),
    ))
}

/// `POST /api/library/progress` — Saves interactive lab experiment progress, awards 30 MLC + 40 EXP
/// (+ Pet buff %) idempotently once per lab on first `quiz_passed == true`, and tracks lab quests.
pub async fn save_lab_progress(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<LabProgressRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let slug = req.lab_slug.trim();
    if !is_valid_lab_slug(slug) {
        return Err(AppError::validation(
            "INVALID_LAB_SLUG",
            "Mã mô phỏng không hợp lệ (chỉ chấp nhận ký tự an toàn và tối đa 120 ký tự).",
        ));
    }

    let db = state.db.get().await?;
    let col = db.col::<LabProgressDoc>("lab_progress");
    let existing = col
        .find_one(doc! { "user_id": &auth.user.id, "lab_slug": slug })
        .await?;

    let mut merged_steps = existing
        .as_ref()
        .map(|e| e.completed_steps.clone())
        .unwrap_or_default();
    for s in req.completed_steps {
        if !merged_steps.contains(&s) && merged_steps.len() < 32 {
            merged_steps.push(s);
        }
    }
    merged_steps.sort_unstable();

    let already_rewarded = existing.as_ref().map(|e| e.reward_claimed).unwrap_or(false);
    let now_quiz_passed =
        existing.as_ref().map(|e| e.quiz_passed).unwrap_or(false) || req.quiz_passed;
    let should_award = now_quiz_passed && !already_rewarded;
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let mut mlc_awarded = 0i64;
    let mut exp_awarded = 0u64;
    let mut rewarded_now = false;
    let mut wallet_opt = None;

    if should_award {
        let existing_wallet = get_wallet_hot(&state, &db, &auth.user.id).await.ok();
        let buffs = compute_pet_buffs_for_wallet(existing_wallet.as_ref());
        let boosted_mlc = apply_bonus_pct_i64(30, buffs.mlc_bonus_pct);
        let boosted_exp = apply_bonus_pct_u64(40, buffs.exp_bonus_pct);
        let outcome = run_mlc_transaction_cached(
            &state,
            &db,
            MlcTxSpec {
                user_id: auth.user.id.clone(),
                idempotency_key: format!("lab_complete:{}:{}", auth.user.id, slug),
                kind: "lab_complete".to_string(),
                delta_mlc: boosted_mlc,
                delta_exp: boosted_exp,
                metadata: json!({
                    "lab_slug": slug,
                    "subject": req.subject.trim(),
                    "pet_mlc_bonus_pct": buffs.mlc_bonus_pct,
                    "pet_exp_bonus_pct": buffs.exp_bonus_pct,
                }),
                ..Default::default()
            },
        )
        .await?;
        if !outcome.duplicate {
            mlc_awarded = boosted_mlc;
            exp_awarded = boosted_exp;
            rewarded_now = true;
        }
        wallet_opt = Some(outcome.wallet);
    }

    let prev_exp = existing.as_ref().map(|e| e.exp_earned).unwrap_or(0);
    let prev_mlc = existing.as_ref().map(|e| e.mlc_earned).unwrap_or(0);
    let next_runs = existing
        .as_ref()
        .map(|e| e.runs_count.saturating_add(1))
        .unwrap_or(1);
    let next_quiz_total = existing
        .as_ref()
        .map(|e| e.quiz_total.max(req.quiz_total))
        .unwrap_or(req.quiz_total);

    let progress_doc = LabProgressDoc {
        id: existing
            .as_ref()
            .map(|e| e.id.clone())
            .unwrap_or_else(|| Uuid::new_v4().to_string()),
        user_id: auth.user.id.clone(),
        lab_slug: slug.to_string(),
        subject: req.subject.trim().chars().take(64).collect(),
        completed_steps: merged_steps,
        quiz_passed: now_quiz_passed,
        quiz_score: existing
            .as_ref()
            .map(|e| e.quiz_score.max(req.quiz_score))
            .unwrap_or(req.quiz_score),
        quiz_total: next_quiz_total,
        runs_count: next_runs,
        reward_claimed: already_rewarded || should_award,
        exp_earned: prev_exp.max(exp_awarded),
        mlc_earned: prev_mlc.max(mlc_awarded.max(0) as u64),
        updated_at: now,
        updated_at_ms: now_ms,
    };

    measure_db(
        col.replace_one(
            doc! { "user_id": &auth.user.id, "lab_slug": slug },
            &progress_doc,
        )
        .upsert(true),
    )
    .await?;

    // Increment daily/weekly lab quest progress & invalidate user analytics/quests/profile/bootstrap
    let _ = record_quest_action(&db, &state.realtime, &auth.user.id, "lab_run", 1).await;
    state.cache.invalidate_user_analytics(&auth.user.id).await;
    state.cache.invalidate_user_quests(&auth.user.id).await;
    state.cache.invalidate_user_profile(&auth.user.id).await;
    state.cache.invalidate_user_bootstrap(&auth.user.id).await;

    Ok(Json(json!({
        "ok": true,
        "lab_id": slug,
        "completed": now_quiz_passed,
        "quiz_passed": now_quiz_passed,
        "rewarded": rewarded_now,
        "already_rewarded": already_rewarded,
        "mlc_awarded": mlc_awarded,
        "exp_awarded": exp_awarded,
        "progress": progress_doc,
        "wallet": wallet_opt,
    })))
}

// =========================================================================
// 2. KNOWLEDGE RADAR & "HÔM NAY NÊN ÔN GÌ" (`GET /api/analytics/knowledge-radar`)
// =========================================================================

#[derive(Debug, Clone, Serialize)]
pub struct SubjectMasteryAxis {
    pub subject: String,
    pub mastery_percent: f64,
    pub attempts: usize,
    pub exam_attempts: usize,
    pub mistake_count: usize,
    pub due_mistakes: usize,
    pub completed_labs: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct WeakTopicRecommendation {
    pub subject: String,
    pub topic: String,
    pub reason: String,
    pub mistake_count: usize,
    pub due_now: usize,
    pub priority: String, // "high" | "medium" | "low"
    pub recommended_action: String,
    pub lab_query: String,
    pub lab_search_query: String,
    pub lab_url: String,
}

fn percent_encode_query(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// Pure Knowledge Radar & recommendation builder (unit-tested!).
pub fn compute_knowledge_radar(
    submissions: &[Submission],
    mistakes: &[MistakeNotebookEntry],
    lab_progress: &[LabProgressDoc],
    now_ms: i64,
) -> (Vec<SubjectMasteryAxis>, Vec<WeakTopicRecommendation>) {
    const CANONICAL_SUBJECTS: &[&str] = &[
        "Toán học",
        "Vật lí",
        "Hóa học",
        "Sinh học",
        "Tin học",
        "Lịch sử",
        "Địa lí",
        "Ngữ văn",
        "Tiếng Anh",
    ];

    let norm_subject = |raw: &str| -> String {
        let low = raw.trim().to_lowercase();
        if low.contains("toán") || low.contains("toan") {
            "Toán học".to_string()
        } else if low.contains("vật l") || low.contains("vat l") {
            "Vật lí".to_string()
        } else if low.contains("hóa") || low.contains("hoa") {
            "Hóa học".to_string()
        } else if low.contains("sinh") {
            "Sinh học".to_string()
        } else if low.contains("tin") {
            "Tin học".to_string()
        } else if low.contains("sử") || low.contains("su") {
            "Lịch sử".to_string()
        } else if low.contains("địa") || low.contains("dia") {
            "Địa lí".to_string()
        } else if low.contains("văn") || low.contains("van") {
            "Ngữ văn".to_string()
        } else if low.contains("anh") || low.contains("english") {
            "Tiếng Anh".to_string()
        } else if raw.trim().is_empty() {
            "Tổng hợp".to_string()
        } else {
            raw.trim().to_string()
        }
    };

    let mut sub_scores: HashMap<String, Vec<f64>> = HashMap::new();
    for s in submissions {
        let subj = norm_subject(&s.subject);
        let pct = match (s.total_score_centi, s.max_score_centi) {
            (Some(sc), Some(mc)) if mc > 0 => (sc as f64 / mc as f64) * 100.0,
            _ => (s.score.clamp(0.0, 10.0) / 10.0) * 100.0,
        };
        sub_scores.entry(subj).or_default().push(pct.clamp(0.0, 100.0));
    }

    let mut mistake_counts: HashMap<String, (usize, usize)> = HashMap::new();
    let mut topic_buckets: HashMap<(String, String), (usize, usize)> = HashMap::new();
    for m in mistakes {
        if m.mastered {
            continue;
        }
        let subj = norm_subject(&m.subject);
        let is_due = m.next_review_at_ms <= now_ms;
        let entry = mistake_counts.entry(subj.clone()).or_insert((0, 0));
        entry.0 += 1;
        if is_due {
            entry.1 += 1;
        }
        let topic = if !m.topic_tag.trim().is_empty() {
            m.topic_tag.trim().to_string()
        } else if !m.chapter.trim().is_empty() {
            m.chapter.trim().to_string()
        } else {
            "Kiến thức trọng tâm".to_string()
        };
        let tb = topic_buckets.entry((subj, topic)).or_insert((0, 0));
        tb.0 += 1;
        if is_due {
            tb.1 += 1;
        }
    }

    let mut lab_counts: HashMap<String, usize> = HashMap::new();
    for lp in lab_progress {
        if lp.quiz_passed || !lp.completed_steps.is_empty() {
            let subj = norm_subject(&lp.subject);
            *lab_counts.entry(subj).or_insert(0) += 1;
        }
    }

    let mut axes = Vec::with_capacity(CANONICAL_SUBJECTS.len());
    for &subj in CANONICAL_SUBJECTS {
        let scores = sub_scores.get(subj);
        let exam_attempts = scores.map(|v| v.len()).unwrap_or(0);
        let (m_cnt, m_due) = mistake_counts.get(subj).copied().unwrap_or((0, 0));
        let completed_labs = lab_counts.get(subj).copied().unwrap_or(0);

        let base = if let Some(v) = scores.filter(|v| !v.is_empty()) {
            v.iter().sum::<f64>() / v.len() as f64
        } else if completed_labs > 0 {
            (40.0 + (completed_labs as f64 * 8.0)).min(85.0)
        } else {
            0.0
        };
        let penalty = (m_due as f64 * 4.0).min(25.0);
        let bonus = (completed_labs as f64 * 2.5).min(12.0);
        let mastery = if exam_attempts == 0 && completed_labs == 0 && m_cnt == 0 {
            0.0
        } else {
            ((base - penalty + bonus).clamp(5.0, 100.0) * 10.0).round() / 10.0
        };

        axes.push(SubjectMasteryAxis {
            subject: subj.to_string(),
            mastery_percent: mastery,
            attempts: exam_attempts,
            exam_attempts,
            mistake_count: m_cnt,
            due_mistakes: m_due,
            completed_labs,
        });
    }

    let mut recs: Vec<WeakTopicRecommendation> = topic_buckets
        .into_iter()
        .map(|((subject, topic), (cnt, due))| {
            let priority = if due >= 2 || cnt >= 4 {
                "high"
            } else if due >= 1 || cnt >= 2 {
                "medium"
            } else {
                "low"
            };
            let action = format!(
                "Ôn lại {cnt} câu sai chuyên đề \"{topic}\" ({due} câu đến hạn FSRS) và chạy mô phỏng tương tác."
            );
            let lab_q = format!("{subject} {topic}");
            let lab_url = format!(
                "/library?subject={}&q={}",
                percent_encode_query(&subject),
                percent_encode_query(&topic)
            );
            WeakTopicRecommendation {
                reason: action.clone(),
                recommended_action: action,
                lab_query: lab_q.clone(),
                lab_search_query: lab_q,
                lab_url,
                subject,
                topic,
                mistake_count: cnt,
                due_now: due,
                priority: priority.to_string(),
            }
        })
        .collect();
    recs.sort_by(|a, b| {
        b.due_now
            .cmp(&a.due_now)
            .then_with(|| b.mistake_count.cmp(&a.mistake_count))
            .then_with(|| a.subject.cmp(&b.subject))
    });
    recs.truncate(8);

    (axes, recs)
}

#[derive(Debug, Deserialize)]
struct ProjectedRadarLab {
    #[serde(default)]
    subject: String,
    #[serde(default)]
    completed_steps: Vec<usize>,
    #[serde(default)]
    quiz_passed: bool,
}

/// `GET /api/analytics/knowledge-radar` — SWR + Singleflight cached with strict field projections.
pub async fn get_knowledge_radar(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let uid = auth.user.id.clone();
    let db_c = db.clone();
    let uid_c = uid.clone();

    let (payload, outcome) = state
        .cache
        .get_or_load_swr_value(
            &state.cache.knowledge_radar_swr,
            uid,
            "knowledge_radar",
            KNOWLEDGE_RADAR_SOFT_TTL,
            KNOWLEDGE_RADAR_HARD_TTL,
            move || {
                let db_i = db_c.clone();
                let u = uid_c.clone();
                async move {
                    let now_ms = chrono::Utc::now().timestamp_millis();

                    let (subs, raw_mistakes, proj_labs) = tokio::try_join!(
                        async {
                            let cur = measure_db(
                                db_i.col::<Submission>("submissions")
                                    .find(doc! { "student_id": &u })
                                    .projection(doc! {
                                        "_id": 0,
                                        "subject": 1,
                                        "score": 1,
                                        "total_score_centi": 1,
                                        "max_score_centi": 1,
                                    })
                                    .sort(doc! { "submitted_at_ms": -1 })
                                    .limit(200),
                            )
                            .await
                            .map_err(|e| e.to_string())?;
                            cur.try_collect::<Vec<Submission>>()
                                .await
                                .map_err(|e| e.to_string())
                        },
                        async {
                            let cur = measure_db(
                                db_i.col::<Document>("mistake_notebook")
                                    .find(doc! { "user_id": &u, "mastered": false })
                                    .projection(doc! {
                                        "_id": 0,
                                        "subject": 1,
                                        "topic_tag": 1,
                                        "chapter": 1,
                                        "mastered": 1,
                                        "next_review_at_ms": 1,
                                    })
                                    .limit(300),
                            )
                            .await
                            .map_err(|e| e.to_string())?;
                            cur.try_collect::<Vec<Document>>()
                                .await
                                .map_err(|e| e.to_string())
                        },
                        async {
                            let cur = measure_db(
                                db_i.col::<ProjectedRadarLab>("lab_progress")
                                    .find(doc! { "user_id": &u })
                                    .projection(doc! {
                                        "_id": 0,
                                        "subject": 1,
                                        "completed_steps": 1,
                                        "quiz_passed": 1,
                                    })
                                    .limit(500),
                            )
                            .await
                            .map_err(|e| e.to_string())?;
                            cur.try_collect::<Vec<ProjectedRadarLab>>()
                                .await
                                .map_err(|e| e.to_string())
                        }
                    )?;

                    let mistakes: Vec<MistakeNotebookEntry> = raw_mistakes
                        .into_iter()
                        .filter_map(|d| mongodb::bson::from_document::<MistakeNotebookEntry>(d).ok())
                        .collect();

                    let labs: Vec<LabProgressDoc> = proj_labs
                        .into_iter()
                        .map(|p| LabProgressDoc {
                            id: String::new(),
                            user_id: u.clone(),
                            lab_slug: String::new(),
                            subject: p.subject,
                            completed_steps: p.completed_steps,
                            quiz_passed: p.quiz_passed,
                            quiz_score: 0,
                            quiz_total: 0,
                            runs_count: 0,
                            reward_claimed: false,
                            exp_earned: 0,
                            mlc_earned: 0,
                            updated_at: String::new(),
                            updated_at_ms: 0,
                        })
                        .collect();

                    let (radar, recommendations) =
                        compute_knowledge_radar(&subs, &mistakes, &labs, now_ms);
                    let total_due = mistakes
                        .iter()
                        .filter(|m| !m.mastered && m.next_review_at_ms <= now_ms)
                        .count();
                    let active_axes: Vec<f64> = radar
                        .iter()
                        .filter(|a| a.mastery_percent > 0.0)
                        .map(|a| a.mastery_percent)
                        .collect();
                    let overall_mastery = if active_axes.is_empty() {
                        0.0
                    } else {
                        ((active_axes.iter().sum::<f64>() / active_axes.len() as f64) * 10.0)
                            .round()
                            / 10.0
                    };

                    Ok::<serde_json::Value, String>(json!({
                        "axes": radar,
                        "radar": radar,
                        "recommendations": recommendations,
                        "due_mistakes_count": total_due,
                        "total_due_mistakes": total_due,
                        "overall_mastery_percent": overall_mastery,
                        "completed_labs_count": labs.iter().filter(|l| l.quiz_passed).count(),
                        "total_exams_taken": subs.len(),
                    }))
                }
            },
        )
        .await
        .map_err(|e| AppError::internal(format!("Knowledge radar error: {e}")))?;

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        Some(outcome.header_str()),
    ))
}

// =========================================================================
// 3. PUBLIC PROFILE CARD & 180-DAY HEATMAP (`GET /api/users/{id}/public-profile`)
// =========================================================================

#[derive(Debug, Deserialize)]
struct ProjectedProfileSub {
    #[serde(default)]
    score: f64,
    #[serde(default)]
    submitted_at: String,
    #[serde(default)]
    total_score_snapshot: Option<f64>,
    #[serde(default)]
    max_score_centi: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct ProjectedProfileFocus {
    #[serde(default)]
    started_at: String,
    #[serde(default)]
    effective_focus_seconds: u64,
}

#[derive(Debug, Deserialize)]
struct ProjectedProfileLab {
    #[serde(default)]
    updated_at: String,
    #[serde(default)]
    quiz_passed: bool,
}

#[derive(Debug, Deserialize)]
struct ProjectedWeeklyFocus {
    #[serde(default)]
    user_id: Option<String>,
    #[serde(default)]
    effective_focus_seconds: u64,
}

/// Shared L1 SWR + Singleflight weekly rank map (`user_id -> 1-based rank`, soft 60s / hard 300s).
/// Replaces per-request uncached global table scans in `GET /api/users/:id/public-profile`!
async fn load_weekly_rank_map_cached(
    state: &AppState,
    db: &mongodb::Database,
) -> Arc<HashMap<String, usize>> {
    let db_c = db.clone();
    match state
        .cache
        .get_or_load_swr_value(
            &state.cache.weekly_rank_map_swr,
            "current".to_string(),
            "weekly_rank_map",
            WEEKLY_RANK_MAP_SOFT_TTL,
            WEEKLY_RANK_MAP_HARD_TTL,
            move || {
                let db_i = db_c.clone();
                async move {
                    let now_ms = chrono::Utc::now().timestamp_millis();
                    let week_ago = now_ms - 7 * 86_400_000;
                    let end_ms = now_ms + 60_000;
                    let start_iso = chrono::DateTime::from_timestamp_millis(week_ago)
                        .map(|dt| dt.to_rfc3339())
                        .unwrap_or_default();
                    let end_iso = chrono::DateTime::from_timestamp_millis(end_ms)
                        .map(|dt| dt.to_rfc3339())
                        .unwrap_or_default();

                    let (subs_docs, focus_docs) = tokio::try_join!(
                        async {
                            let cur = measure_db(
                                db_i.col::<Document>("submissions")
                                    .find(doc! {
                                        "submitted_at_ms": { "$gte": week_ago, "$lt": end_ms },
                                        "student_id": { "$ne": Bson::Null }
                                    })
                                    .projection(doc! { "_id": 0, "student_id": 1, "score": 1 })
                                    .limit(3000),
                            )
                            .await
                            .map_err(|e| e.to_string())?;
                            cur.try_collect::<Vec<Document>>()
                                .await
                                .map_err(|e| e.to_string())
                        },
                        async {
                            let cur = measure_db(
                                db_i.col::<ProjectedWeeklyFocus>("focus_sessions")
                                    .find(doc! {
                                        "completed": true,
                                        "started_at": { "$gte": &start_iso, "$lt": &end_iso },
                                        "user_id": { "$ne": Bson::Null }
                                    })
                                    .projection(doc! {
                                        "_id": 0,
                                        "user_id": 1,
                                        "effective_focus_seconds": 1
                                    })
                                    .limit(2000),
                            )
                            .await
                            .map_err(|e| e.to_string())?;
                            cur.try_collect::<Vec<ProjectedWeeklyFocus>>()
                                .await
                                .map_err(|e| e.to_string())
                        }
                    )?;

                    let mut map: HashMap<String, (i64, u64)> = HashMap::new();
                    for d in subs_docs {
                        let Ok(uid) = d.get_str("student_id") else { continue };
                        if uid.trim().is_empty() {
                            continue;
                        }
                        let sc = d
                            .get_f64("score")
                            .or_else(|_| d.get_i64("score").map(|v| v as f64))
                            .or_else(|_| d.get_i32("score").map(|v| v as f64))
                            .unwrap_or(0.0);
                        let entry = map.entry(uid.to_string()).or_insert((0, 0));
                        entry.0 += (sc * 10.0).round() as i64 + 20;
                        entry.1 += 1;
                    }
                    for f in focus_docs {
                        let Some(uid) = f.user_id else { continue };
                        if uid.trim().is_empty() {
                            continue;
                        }
                        let mins = (f.effective_focus_seconds / 60).max(1);
                        let entry = map.entry(uid).or_insert((0, 0));
                        entry.0 += mins as i64 * 2;
                    }

                    let mut ranked: Vec<(String, i64, u64)> = map
                        .into_iter()
                        .map(|(uid, (pts, exams))| (uid, pts, exams))
                        .collect();
                    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| b.2.cmp(&a.2)));

                    let mut rank_map = HashMap::with_capacity(ranked.len());
                    for (idx, (uid, _, _)) in ranked.into_iter().enumerate() {
                        rank_map.insert(uid, idx + 1);
                    }
                    Ok::<Arc<HashMap<String, usize>>, String>(Arc::new(rank_map))
                }
            },
        )
        .await
    {
        Ok((m, _)) => m,
        Err(e) => {
            tracing::warn!(error = %e, "Failed to load cached weekly rank map");
            Arc::new(HashMap::new())
        }
    }
}

/// `GET /api/users/by-username/{username}/public-profile` — Dedicated alias resolving by username.
pub async fn get_public_profile_by_username(
    state: State<AppState>,
    opt_auth: OptionalAuthUser,
    Path(username): Path<String>,
    headers: HeaderMap,
) -> AppResult<Response> {
    get_public_profile(state, opt_auth, Path(username), headers).await
}

fn build_profile_achievements(
    subs: &[ProjectedProfileSub],
    wallet_opt: Option<&UserWalletDoc>,
    total_focus_minutes: u64,
    mastered_mistakes: u64,
) -> Vec<serde_json::Value> {
    let streak = wallet_opt.map(|w| w.daily_streak).unwrap_or(0);
    let owned_count = wallet_opt.map(|w| w.owned_items.len()).unwrap_or(0);
    let exam_count = subs.len();
    let perfect_ten_count = subs
        .iter()
        .filter(|s| {
            let max_pts = s
                .total_score_snapshot
                .or_else(|| s.max_score_centi.map(|c| c as f64 / 100.0))
                .unwrap_or(10.0);
            max_pts > 0.0 && (s.score >= max_pts - 0.01 || s.score >= 9.99)
        })
        .count();

    vec![
        json!({
            "id": "ach_streak_7",
            "title": "Chuỗi 7 ngày bền bỉ",
            "description": "Duy trì chuỗi học tập liên tục từ 7 ngày trở lên",
            "icon": "flame",
            "unlocked": streak >= 7,
            "progress": streak.min(7),
            "target": 7,
        }),
        json!({
            "id": "ach_streak_30",
            "title": "Huyền thoại 30 ngày",
            "description": "Duy trì chuỗi học tập liên tục suốt 30 ngày",
            "icon": "crown",
            "unlocked": streak >= 30,
            "progress": streak.min(30),
            "target": 30,
        }),
        json!({
            "id": "ach_perfect_10",
            "title": "Điểm 10 tuyệt đối",
            "description": "Đạt điểm tối đa trong ít nhất 1 đề thi",
            "icon": "star",
            "unlocked": perfect_ten_count >= 1,
            "progress": perfect_ten_count.min(1),
            "target": 1,
        }),
        json!({
            "id": "ach_exams_10",
            "title": "Chinh phục 10 đề thi",
            "description": "Hoàn thành từ 10 đề thi trở lên",
            "icon": "trophy",
            "unlocked": exam_count >= 10,
            "progress": exam_count.min(10),
            "target": 10,
        }),
        json!({
            "id": "ach_exams_50",
            "title": "Bậc thầy luyện đề",
            "description": "Hoàn thành 50 đề thi trên hệ thống",
            "icon": "award",
            "unlocked": exam_count >= 50,
            "progress": exam_count.min(50),
            "target": 50,
        }),
        json!({
            "id": "ach_collector_20",
            "title": "Nhà sưu tầm Cửa hàng",
            "description": "Sở hữu từ 20 vật phẩm cá nhân hóa trở lên",
            "icon": "sparkles",
            "unlocked": owned_count >= 20,
            "progress": owned_count.min(20),
            "target": 20,
        }),
        json!({
            "id": "ach_focus_300",
            "title": "Tập trung sâu 5 giờ",
            "description": "Tích lũy từ 300 phút học tập Pomodoro hiệu quả",
            "icon": "clock",
            "unlocked": total_focus_minutes >= 300,
            "progress": total_focus_minutes.min(300),
            "target": 300,
        }),
        json!({
            "id": "ach_mistakes_10",
            "title": "Khắc tinh câu sai",
            "description": "Ôn tập thành thạo ít nhất 10 câu trong Sổ tay câu sai",
            "icon": "check",
            "unlocked": mastered_mistakes >= 10,
            "progress": mastered_mistakes.min(10),
            "target": 10,
        }),
    ]
}

/// Builds the cacheable base Public Profile JSON payload in 1 single parallel `tokio::try_join!` round
/// with strict field projections and cached weekly rank lookup (no per-viewer state baked in).
async fn build_public_profile_base_payload(
    state: &AppState,
    db: &mongodb::Database,
    uid: &str,
    preloaded_user: Option<User>,
) -> Result<serde_json::Value, String> {
    let uid_owned = uid.to_string();

    let (user, wallet_opt, subs, focus_sessions, labs, mastered_mistakes, weekly_rank_map) =
        tokio::try_join!(
            async {
                if let Some(u) = preloaded_user {
                    return Ok::<User, String>(u);
                }
                if let Some(u) = state.cache.user_sessions.get(&uid_owned).await {
                    return Ok(u);
                }
                let found = measure_db(
                    db.col::<User>("users")
                        .find_one(doc! { "id": &uid_owned })
                        .projection(doc! { "password_hash": 0 }),
                )
                .await
                .map_err(|e| e.to_string())?;
                found.ok_or_else(|| "NOT_FOUND".to_string())
            },
            async {
                match get_wallet_hot(state, db, &uid_owned).await {
                    Ok(w) => Ok::<Option<UserWalletDoc>, String>(Some(w)),
                    Err(e) => {
                        tracing::warn!(user_id = %uid_owned, error = ?e, "Public profile wallet fetch failed");
                        Ok(None)
                    }
                }
            },
            async {
                let cur = measure_db(
                    db.col::<ProjectedProfileSub>("submissions")
                        .find(doc! { "student_id": &uid_owned })
                        .projection(doc! {
                            "_id": 0,
                            "score": 1,
                            "submitted_at": 1,
                            "total_score_snapshot": 1,
                            "max_score_centi": 1,
                        })
                        .sort(doc! { "submitted_at_ms": -1 })
                        .limit(300),
                )
                .await
                .map_err(|e| e.to_string())?;
                cur.try_collect::<Vec<ProjectedProfileSub>>()
                    .await
                    .map_err(|e| e.to_string())
            },
            async {
                let cur = measure_db(
                    db.col::<ProjectedProfileFocus>("focus_sessions")
                        .find(doc! { "user_id": &uid_owned })
                        .projection(doc! {
                            "_id": 0,
                            "started_at": 1,
                            "effective_focus_seconds": 1,
                        })
                        .sort(doc! { "started_at": -1 })
                        .limit(300),
                )
                .await
                .map_err(|e| e.to_string())?;
                cur.try_collect::<Vec<ProjectedProfileFocus>>()
                    .await
                    .map_err(|e| e.to_string())
            },
            async {
                let cur = measure_db(
                    db.col::<ProjectedProfileLab>("lab_progress")
                        .find(doc! { "user_id": &uid_owned })
                        .projection(doc! {
                            "_id": 0,
                            "updated_at": 1,
                            "quiz_passed": 1,
                        })
                        .limit(500),
                )
                .await
                .map_err(|e| e.to_string())?;
                cur.try_collect::<Vec<ProjectedProfileLab>>()
                    .await
                    .map_err(|e| e.to_string())
            },
            async {
                measure_db(
                    db.col::<Document>("mistake_notebook")
                        .count_documents(doc! { "user_id": &uid_owned, "mastered": true }),
                )
                .await
                .map_err(|e| e.to_string())
            },
            async { Ok::<Arc<HashMap<String, usize>>, String>(load_weekly_rank_map_cached(state, db).await) }
        )?;

    if !user.username.trim().is_empty() {
        state
            .cache
            .username_to_uid
            .insert(user.username.to_ascii_lowercase(), user.id.clone())
            .await;
    }

    let privacy = wallet_opt
        .as_ref()
        .map(|w| w.profile_privacy.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("public");
    let normalized_privacy = match privacy {
        "friends" | "friends_only" => "friends_only",
        "private" | "hide_stats" => "hide_stats",
        _ => "public",
    };

    // Build 180-day activity heatmap keyed by YYYY-MM-DD (masked per-viewer on response if private)
    let mut heatmap: BTreeMap<String, u32> = BTreeMap::new();
    let bump = |map: &mut BTreeMap<String, u32>, iso: &str, pts: u32| {
        if iso.len() >= 10 {
            let day = &iso[..10];
            *map.entry(day.to_string()).or_insert(0) += pts;
        }
    };
    for s in &subs {
        bump(&mut heatmap, &s.submitted_at, 2);
    }
    for f in &focus_sessions {
        bump(&mut heatmap, &f.started_at, 1);
    }
    for l in &labs {
        bump(&mut heatmap, &l.updated_at, 1);
    }

    let heatmap_points: Vec<serde_json::Value> = heatmap
        .into_iter()
        .rev()
        .take(180)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .map(|(date, count)| {
            let level = match count {
                0 => 0,
                1..=2 => 1,
                3..=5 => 2,
                6..=9 => 3,
                _ => 4,
            };
            json!({ "date": date, "count": count, "level": level })
        })
        .collect();

    let total_focus_minutes: u64 = focus_sessions
        .iter()
        .map(|f| f.effective_focus_seconds / 60)
        .sum();
    let labs_completed = labs.iter().filter(|l| l.quiz_passed).count();
    let avg_score: f64 = if !subs.is_empty() {
        let sum: f64 = subs.iter().map(|s| s.score).sum();
        ((sum / subs.len() as f64) * 100.0).round() / 100.0
    } else {
        0.0
    };
    let weekly_rank: Option<usize> = weekly_rank_map.get(&user.id).copied();

    let xp = wallet_opt.as_ref().map(|w| w.exp).unwrap_or(0);
    let level_info = compute_rpg_level(xp);
    let pet_buffs = compute_pet_buffs_for_wallet(wallet_opt.as_ref());
    let equipped = wallet_opt
        .as_ref()
        .map(|w| w.equipped.clone())
        .unwrap_or_default();
    let pet_id = if !equipped.pet_id.trim().is_empty() {
        Some(equipped.pet_id.clone())
    } else {
        wallet_opt
            .as_ref()
            .and_then(|w| w.pet_state.as_ref())
            .map(|p| p.pet_id.clone())
            .filter(|s| !s.is_empty())
    };
    let pet_xp = wallet_opt
        .as_ref()
        .and_then(|w| w.pet_state.as_ref())
        .map(|p| p.xp)
        .unwrap_or(0);
    let pet_level = crate::routes::economy_v3::pet_level_from_xp(pet_xp);
    let pet_evolution_tier = crate::routes::economy_v3::pet_evolution_tier_from_level(pet_level);
    let achievements =
        build_profile_achievements(&subs, wallet_opt.as_ref(), total_focus_minutes, mastered_mistakes);
    let showcased_badges: Vec<String> = wallet_opt
        .as_ref()
        .map(|w| {
            if !w.showcased_badges.is_empty() {
                w.showcased_badges.clone()
            } else {
                w.owned_items
                    .iter()
                    .filter(|id| id.starts_with("badge_"))
                    .take(5)
                    .cloned()
                    .collect()
            }
        })
        .unwrap_or_default();

    Ok(json!({
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "education_level": user.education_level,
        "grade_level": user.grade_level,
        "school_name": user.school_name,
        "bio": crate::routes::chat::sanitize_chat_xss(
            wallet_opt.as_ref().map(|w| w.bio.as_str()).unwrap_or("")
        ),
        "profile_privacy": privacy,
        "privacy_mode": normalized_privacy,
        "can_view_details": true,
        "showcased_badges": showcased_badges,
        "achievements": achievements,
        "elo_rating": wallet_opt.as_ref().map(|w| w.elo_rating).unwrap_or(1000),
        "duel_wins": wallet_opt.as_ref().map(|w| w.duel_wins).unwrap_or(0),
        "duel_losses": wallet_opt.as_ref().map(|w| w.duel_losses).unwrap_or(0),
        "friendship_status": "none",
        "friendship_id": null,
        "online": false,
        "presence_status": "offline",
        "presence_label": "Ngoại tuyến",
        "level": level_info.level,
        "xp": xp,
        "exp": xp,
        "levelInfo": &level_info,
        "level_info": &level_info,
        "joined_at": user.created_at,
        "created_at": user.created_at,
        "equipped": equipped,
        "cosmetic_tiers": wallet_opt.as_ref().map(|w| &w.cosmetic_tiers),
        "pet_id": pet_id,
        "pet_state": wallet_opt.as_ref().and_then(|w| w.pet_state.as_ref()),
        "pet_level": pet_level,
        "pet_evolution_tier": pet_evolution_tier,
        "petBuffs": &pet_buffs,
        "pet_buffs": &pet_buffs,
        "daily_streak": wallet_opt.as_ref().map(|w| w.daily_streak).unwrap_or(0),
        "avg_score": avg_score,
        "weekly_rank": weekly_rank,
        "total_exams_completed": subs.len(),
        "total_labs_completed": labs_completed,
        "total_mistakes_mastered": mastered_mistakes,
        "stats": {
            "exams_completed": subs.len(),
            "avg_score": avg_score,
            "weekly_rank": weekly_rank,
            "focus_minutes": total_focus_minutes,
            "labs_completed": labs_completed,
            "mistakes_mastered": mastered_mistakes,
            "owned_cosmetics": wallet_opt.as_ref().map(|w| w.owned_items.len()).unwrap_or(0),
        },
        "activity_heatmap": heatmap_points,
        "heatmap": heatmap_points,
    }))
}

/// `GET /api/users/{id}/public-profile` — SWR + Singleflight cached (`< 2 ms` warm/SWR),
/// resolves by user ID OR username, overlays live RAM presence & viewer friendship/privacy cleanly.
pub async fn get_public_profile(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    Path(id_or_username): Path<String>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let raw_key = id_or_username.trim().trim_start_matches('@');
    if raw_key.is_empty() {
        return Err(AppError::not_found("Không tìm thấy hồ sơ người dùng."));
    }
    let lower_key = raw_key.to_ascii_lowercase();

    // Fast 0ms L1 identity resolution (profile cache -> username alias -> auth session -> caller self -> DB)
    let mut preloaded_user: Option<User> = None;
    let resolved_uid: String = if state.cache.public_profile_swr.get(raw_key).await.is_some() {
        raw_key.to_string()
    } else if let Some(mapped_uid) = state.cache.username_to_uid.get(&lower_key).await {
        mapped_uid
    } else if let Some(cached_u) = state.cache.user_sessions.get(raw_key).await {
        if !cached_u.username.trim().is_empty() {
            state
                .cache
                .username_to_uid
                .insert(cached_u.username.to_ascii_lowercase(), cached_u.id.clone())
                .await;
        }
        let id = cached_u.id.clone();
        preloaded_user = Some(cached_u);
        id
    } else if let Some(self_u) = opt_auth
        .0
        .as_ref()
        .filter(|u| u.id == raw_key || u.username.eq_ignore_ascii_case(raw_key))
    {
        if !self_u.username.trim().is_empty() {
            state
                .cache
                .username_to_uid
                .insert(self_u.username.to_ascii_lowercase(), self_u.id.clone())
                .await;
        }
        let id = self_u.id.clone();
        preloaded_user = Some(self_u.clone());
        id
    } else {
        let user = measure_db(
            db.col::<User>("users")
                .find_one(doc! {
                    "$or": [
                        { "id": raw_key },
                        { "username": &lower_key },
                        { "username": raw_key }
                    ]
                })
                .projection(doc! { "password_hash": 0 }),
        )
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy hồ sơ người dùng."))?;
        if !user.username.trim().is_empty() {
            state
                .cache
                .username_to_uid
                .insert(user.username.to_ascii_lowercase(), user.id.clone())
                .await;
        }
        let id = user.id.clone();
        preloaded_user = Some(user);
        id
    };

    let viewer_id = opt_auth.0.as_ref().map(|u| u.id.as_str());
    let is_self = viewer_id == Some(resolved_uid.as_str());
    let st_c = state.clone();
    let db_c = db.clone();
    let uid_c = resolved_uid.clone();
    let preloaded_once = Arc::new(std::sync::Mutex::new(preloaded_user));

    // Fetch SWR-cached base profile AND viewer-target friendship relation IN PARALLEL!
    let (profile_res, (friendship_status, friendship_id)) = tokio::join!(
        state.cache.get_or_load_swr_value(
            &state.cache.public_profile_swr,
            resolved_uid.clone(),
            "public_profile",
            PUBLIC_PROFILE_SOFT_TTL,
            PUBLIC_PROFILE_HARD_TTL,
            move || {
                let st = st_c.clone();
                let db_i = db_c.clone();
                let u = uid_c.clone();
                let pre = preloaded_once
                    .lock()
                    .ok()
                    .and_then(|mut guard| guard.take());
                async move { build_public_profile_base_payload(&st, &db_i, &u, pre).await }
            },
        ),
        async {
            match viewer_id {
                Some(vid) if vid == resolved_uid.as_str() => ("self".to_string(), None),
                Some(vid) => {
                    measure_db(crate::routes::friends::get_friendship_relation(
                        &db,
                        vid,
                        &resolved_uid,
                    ))
                    .await
                }
                None => ("none".to_string(), None),
            }
        }
    );

    let (mut payload, outcome) = match profile_res {
        Ok(pair) => pair,
        Err(err) => {
            if err.as_str() == "NOT_FOUND" {
                return Err(AppError::not_found("Không tìm thấy hồ sơ người dùng."));
            }
            return Err(AppError::internal(format!("Public profile error: {err}")));
        }
    };

    // Overlay live 0ms RAM presence + viewer-relative friendship & strict privacy masking
    let presence_status = state.realtime.get_activity(&resolved_uid);
    let presence_label = crate::routes::friends::presence_label_vi(&presence_status);
    let normalized_privacy = payload
        .get("privacy_mode")
        .and_then(|v| v.as_str())
        .unwrap_or("public")
        .to_string();
    let can_view_details = is_self
        || normalized_privacy == "public"
        || (normalized_privacy == "friends_only" && friendship_status == "accepted")
        || opt_auth.0.as_ref().is_some_and(|u| u.role.is_admin());

    if let Some(obj) = payload.as_object_mut() {
        obj.insert("can_view_details".to_string(), json!(can_view_details));
        obj.insert("friendship_status".to_string(), json!(friendship_status));
        obj.insert("friendship_id".to_string(), json!(friendship_id));
        obj.insert("online".to_string(), json!(presence_status != "offline"));
        obj.insert("presence_status".to_string(), json!(presence_status));
        obj.insert("presence_label".to_string(), json!(presence_label));

        if !can_view_details {
            obj.insert("achievements".to_string(), json!([]));
            obj.insert("avg_score".to_string(), json!(0.0));
            obj.insert("weekly_rank".to_string(), json!(null));
            obj.insert("total_exams_completed".to_string(), json!(0));
            obj.insert("total_labs_completed".to_string(), json!(0));
            obj.insert("total_mistakes_mastered".to_string(), json!(0));
            obj.insert("activity_heatmap".to_string(), json!([]));
            obj.insert("heatmap".to_string(), json!([]));
            if let Some(stats_obj) = obj.get_mut("stats").and_then(|v| v.as_object_mut()) {
                stats_obj.insert("exams_completed".to_string(), json!(0));
                stats_obj.insert("avg_score".to_string(), json!(0.0));
                stats_obj.insert("weekly_rank".to_string(), json!(null));
                stats_obj.insert("focus_minutes".to_string(), json!(0));
                stats_obj.insert("labs_completed".to_string(), json!(0));
                stats_obj.insert("mistakes_mastered".to_string(), json!(0));
            }
        }
    }

    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        Some(outcome.header_str()),
    ))
}

// =========================================================================
// 4. DASHBOARD LAYOUT PERSISTENCE (`PUT /api/auth/dashboard-layout`)
// =========================================================================

#[derive(Deserialize)]
pub struct DashboardLayoutRequest {
    #[serde(default)]
    pub order: Vec<String>,
    #[serde(default)]
    pub hidden: Vec<String>,
    #[serde(default)]
    pub widgets: Vec<String>,
}

fn sanitize_widget_ids(raw_list: Vec<String>) -> Vec<String> {
    let mut clean: Vec<String> = Vec::new();
    for raw in raw_list.into_iter().take(20) {
        let t: String = raw
            .trim()
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
            .take(48)
            .collect();
        if !t.is_empty() && !clean.contains(&t) {
            clean.push(t);
        }
    }
    clean
}

/// `PUT /api/auth/dashboard-layout` — Accepts both `{ order, hidden }` and `{ widgets }`.
pub async fn update_dashboard_layout(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<DashboardLayoutRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let raw_order = if !req.order.is_empty() {
        req.order
    } else {
        req.widgets
    };
    let clean_order = sanitize_widget_ids(raw_order);
    let clean_hidden = sanitize_widget_ids(req.hidden);

    let db = state.db.get().await?;
    db.col::<User>("users")
        .update_one(
            doc! { "id": &auth.user.id },
            doc! {
                "$set": {
                    "dashboard_layout": &clean_order,
                    "dashboard_hidden_widgets": &clean_hidden,
                    "updated_at": now_iso(),
                }
            },
        )
        .await?;
    state.cache.invalidate_user(&auth.user.id).await;
    Ok(Json(json!({
        "ok": true,
        "layout": {
            "order": clean_order,
            "hidden": clean_hidden,
        },
        "dashboard_layout": clean_order,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knowledge_radar_computes_9_subjects_and_prioritizes_due_weak_topics() {
        let now_ms = 2_000_000_i64;
        let mistakes = vec![
            MistakeNotebookEntry {
                subject: "Toán học".into(),
                topic_tag: "Tích phân".into(),
                next_review_at_ms: 1_000_000, // due!
                mastered: false,
                ..Default::default()
            },
            MistakeNotebookEntry {
                subject: "Toán học".into(),
                topic_tag: "Tích phân".into(),
                next_review_at_ms: 1_500_000, // due!
                mastered: false,
                ..Default::default()
            },
            MistakeNotebookEntry {
                subject: "Vật lý".into(), // variant spelling normalized to "Vật lí"
                topic_tag: "Dao động điều hòa".into(),
                next_review_at_ms: 5_000_000, // not due yet
                mastered: false,
                ..Default::default()
            },
        ];
        let labs = vec![LabProgressDoc {
            id: "lp1".into(),
            user_id: "u1".into(),
            lab_slug: "vat-li-con-lac".into(),
            subject: "Vật lí".into(),
            completed_steps: vec![0, 1, 2],
            quiz_passed: true,
            quiz_score: 100,
            quiz_total: 3,
            runs_count: 1,
            reward_claimed: true,
            exp_earned: 40,
            mlc_earned: 30,
            updated_at: now_iso(),
            updated_at_ms: now_ms,
        }];

        let (axes, recs) = compute_knowledge_radar(&[], &mistakes, &labs, now_ms);
        assert_eq!(axes.len(), 9);
        let phys = axes.iter().find(|a| a.subject == "Vật lí").unwrap();
        assert_eq!(phys.completed_labs, 1);
        assert_eq!(phys.mistake_count, 1);
        assert!(phys.mastery_percent > 0.0);

        assert_eq!(recs.len(), 2);
        assert_eq!(recs[0].subject, "Toán học");
        assert_eq!(recs[0].topic, "Tích phân");
        assert_eq!(recs[0].due_now, 2);
        assert_eq!(recs[0].priority, "high");
        assert!(recs[0].lab_url.starts_with("/library?subject="));
        assert!(!recs[0].reason.is_empty());

        let parsed_layout: DashboardLayoutRequest = serde_json::from_str(
            r#"{"order":["daily_pet","knowledge_radar"],"hidden":["mini_audio"]}"#,
        )
        .unwrap();
        assert_eq!(parsed_layout.order, vec!["daily_pet", "knowledge_radar"]);
        assert_eq!(parsed_layout.hidden, vec!["mini_audio"]);
    }

    #[test]
    fn rpg_level_curve_matches_frontend_and_pet_buffs_scale_with_stage_and_rarity() {
        assert_eq!(compute_rpg_level(0).level, 1);
        assert_eq!(compute_rpg_level(249).level, 1);
        assert_eq!(compute_rpg_level(250).level, 2);
        let high = compute_rpg_level(10_003_940);
        assert_eq!(high.level, 283);
        assert!(high.progress_pct >= 0.0 && high.progress_pct <= 100.0);

        let common_s1 = compute_pet_buffs("pet_cu_tri_thuc", 1);
        assert_eq!(common_s1.mlc_bonus_pct, 2);
        assert_eq!(common_s1.exp_bonus_pct, 3);
        assert!(common_s1.wrong_review_reminder);

        let mythic_s4 = compute_pet_buffs("pet_linh_thu_thien_ha", 4);
        assert_eq!(mythic_s4.mlc_bonus_pct, 34);
        assert_eq!(mythic_s4.exp_bonus_pct, 47);
        assert!(mythic_s4.streak_shield);
        assert!(mythic_s4.wrong_review_reminder);

        assert_eq!(apply_bonus_pct_i64(100, 15), 115);
        assert_eq!(apply_bonus_pct_u64(40, 25), 50);
    }

    #[test]
    fn lab_slug_validation_and_legacy_progress_deserialization() {
        assert!(is_valid_lab_slug("vat-li-con-lac"));
        assert!(is_valid_lab_slug("legacy-physics"));
        assert!(is_valid_lab_slug("legacy-3d"));
        assert!(is_valid_lab_slug("math/fn_2d:v1.2"));
        assert!(!is_valid_lab_slug(""));
        assert!(!is_valid_lab_slug("   "));
        assert!(!is_valid_lab_slug("bad slug with spaces"));
        assert!(!is_valid_lab_slug(&"a".repeat(121)));

        let legacy_lp: LabProgressDoc = serde_json::from_value(json!({
            "id": "lp-old",
            "user_id": "u1",
            "lab_slug": "legacy-physics",
            "quiz_passed": true,
            "reward_claimed": true,
            "updated_at": "2026-01-01T00:00:00Z",
            "updated_at_ms": 1000
        }))
        .unwrap();
        assert_eq!(legacy_lp.quiz_total, 0);
        assert_eq!(legacy_lp.runs_count, 0);
        assert_eq!(legacy_lp.exp_earned, 0);
        assert_eq!(legacy_lp.mlc_earned, 0);

        let req_alias: LabProgressRequest = serde_json::from_value(json!({
            "lab_id": "legacy-3d",
            "subject": "Toán học",
            "quiz_passed": true,
            "quiz_score": 3,
            "quiz_total": 3
        }))
        .unwrap();
        assert_eq!(req_alias.lab_slug, "legacy-3d");
        assert_eq!(req_alias.quiz_total, 3);
    }
}
