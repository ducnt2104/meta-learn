//! Phase 4 Engaging Learning Mechanics:
//! 1. 1v1 Live Quiz Duel (`POST /api/duels`, `GET /api/duels/active`, `GET /api/duels/{code}`,
//!    `POST /api/duels/{code}/join`, `POST /api/duels/{code}/answer`)
//! 2. Pomodoro Co-Study Rooms & Reward Completion (`POST /api/focus/rooms`,
//!    `GET /api/focus/rooms/{code}`, `POST /api/focus/rooms/{code}/join`, `POST /api/focus/complete`)
//! 3. Weekly Leaderboard & Idempotent Top 3 MLD/Badge Settlement (`GET /api/leaderboard/weekly`)

use crate::auth::{AuthUser, OptionalAuthUser};
use crate::db_collections::ConsolidatedDbExt;
use crate::economy_tx::{build_wallet_ws_patch, run_mlc_transaction, MlcTxSpec};
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, Exam, FocusSession, NotificationItem, NotificationKind, User};
use crate::models_v3::UserWalletDoc;
use crate::realtime::RealtimeEvent;
use crate::routes::economy::{get_or_init_wallet, today_utc7};
use crate::routes::economy_v3::award_pet_xp;
use crate::routes::quests::{current_utc7_periods, record_quest_action};
use crate::state::AppState;
use axum::extract::{Path, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use mongodb::Database;
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

// =========================================================================
// 1. 1V1 LIVE QUIZ DUEL
// =========================================================================

const DUEL_WIN_MLC: i64 = 60;
const DUEL_PARTICIPATION_MLC: i64 = 15;
const DUEL_DAILY_REWARD_CAP: u32 = 5;
const DUEL_ELO_WIN: i32 = 20;
const DUEL_ELO_LOSS: i32 = 12;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuelQuestionItem {
    pub index: usize,
    pub content: String,
    pub options: Vec<String>,
    pub correct_index: usize,
    #[serde(default)]
    pub subject: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuelPlayerState {
    pub user_id: String,
    pub username: String,
    pub full_name: String,
    #[serde(default)]
    pub avatar: String,
    #[serde(default)]
    pub avatar_frame: String,
    #[serde(default)]
    pub elo_rating: i32,
    #[serde(default)]
    pub score: i32,
    #[serde(default)]
    pub correct_count: usize,
    #[serde(default)]
    pub answered_indices: Vec<usize>,
    #[serde(default)]
    pub finished: bool,
    #[serde(default)]
    pub finished_at_ms: Option<i64>,
    #[serde(default)]
    pub reward_mlc: i64,
    #[serde(default)]
    pub elo_delta: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuizDuelDoc {
    pub id: String,
    pub room_code: String,
    pub title: String,
    pub subject: String,
    #[serde(default)]
    pub source_exam_code: Option<String>,
    /// `"waiting" | "active" | "finished"`
    pub status: String,
    pub host_id: String,
    pub questions: Vec<DuelQuestionItem>,
    pub players: Vec<DuelPlayerState>,
    #[serde(default)]
    pub winner_id: Option<String>,
    #[serde(default)]
    pub is_draw: bool,
    #[serde(default)]
    pub rewards_settled: bool,
    pub created_at: String,
    pub created_at_ms: i64,
    #[serde(default)]
    pub started_at_ms: Option<i64>,
    #[serde(default)]
    pub finished_at_ms: Option<i64>,
}

fn generate_6char_code() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::thread_rng();
    (0..6)
        .map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char)
        .collect()
}

fn quick_curated_duel_questions() -> Vec<DuelQuestionItem> {
    vec![
        DuelQuestionItem {
            index: 0,
            content: "Đạo hàm của hàm số $y = x^3 - 3x^2 + 2$ là:".into(),
            options: vec![
                "$3x^2 - 6x$".into(),
                "$3x^2 - 3x$".into(),
                "$x^2 - 6x$".into(),
                "$3x^2 + 6x$".into(),
            ],
            correct_index: 0,
            subject: "Toán học".into(),
        },
        DuelQuestionItem {
            index: 1,
            content: "Đơn vị của công suất điện trong hệ SI là:".into(),
            options: vec!["Jun (J)".into(), "Oát (W)".into(), "Vôn (V)".into(), "Ampe (A)".into()],
            correct_index: 1,
            subject: "Vật lí".into(),
        },
        DuelQuestionItem {
            index: 2,
            content: "Số hiệu nguyên tử của nguyên tố Cacbon (C) là bao nhiêu?".into(),
            options: vec!["4".into(), "6".into(), "8".into(), "12".into()],
            correct_index: 1,
            subject: "Hóa học".into(),
        },
        DuelQuestionItem {
            index: 3,
            content: "Giá trị của $\\log_2(32)$ bằng:".into(),
            options: vec!["4".into(), "5".into(), "6".into(), "16".into()],
            correct_index: 1,
            subject: "Toán học".into(),
        },
        DuelQuestionItem {
            index: 4,
            content: "Choose the correct sentence: She _____ in Hanoi since 2020.".into(),
            options: vec![
                "lives".into(),
                "lived".into(),
                "has lived".into(),
                "is living".into(),
            ],
            correct_index: 2,
            subject: "Tiếng Anh".into(),
        },
        DuelQuestionItem {
            index: 5,
            content: "Bào quan nào được mệnh danh là \"nhà máy năng lượng\" của tế bào nhân thực?".into(),
            options: vec!["Ribôxôm".into(), "Ti thể".into(), "Bộ máy Gôngi".into(), "Lizôxôm".into()],
            correct_index: 1,
            subject: "Sinh học".into(),
        },
        DuelQuestionItem {
            index: 6,
            content: "Độ phức tạp thời gian trung bình của thuật toán Tìm kiếm nhị phân (Binary Search) là:".into(),
            options: vec!["$O(1)$".into(), "$O(\\log n)$".into(), "$O(n)$".into(), "$O(n \\log n)$".into()],
            correct_index: 1,
            subject: "Tin học".into(),
        },
        DuelQuestionItem {
            index: 7,
            content: "Công thức tính diện tích hình tròn bán kính $R$ là:".into(),
            options: vec!["$2\\pi R$".into(), "$\\pi R^2$".into(), "$\\frac{1}{2}\\pi R^2$".into(), "$4\\pi R^2$".into()],
            correct_index: 1,
            subject: "Toán học".into(),
        },
        DuelQuestionItem {
            index: 8,
            content: "Trong chân không, tốc độ ánh sáng xấp xỉ bằng:".into(),
            options: vec![
                "$3 \\times 10^6\\text{ m/s}$".into(),
                "$3 \\times 10^8\\text{ m/s}$".into(),
                "$3 \\times 10^{10}\\text{ m/s}$".into(),
                "$1{,}5 \\times 10^8\\text{ m/s}$".into(),
            ],
            correct_index: 1,
            subject: "Vật lí".into(),
        },
        DuelQuestionItem {
            index: 9,
            content: "Khí nào chiếm tỉ lệ thể tích lớn nhất (~78%) trong khí quyển Trái Đất?".into(),
            options: vec!["Oxi ($O_2$)".into(), "Nitơ ($N_2$)".into(), "Cacbonic ($CO_2$)".into(), "Argon ($Ar$)".into()],
            correct_index: 1,
            subject: "Hóa học".into(),
        },
    ]
}

fn sanitize_duel_for_client(duel: &QuizDuelDoc) -> serde_json::Value {
    let reveal_answers = duel.status == "finished";
    let qs: Vec<serde_json::Value> = duel
        .questions
        .iter()
        .map(|q| {
            if reveal_answers {
                json!({
                    "index": q.index,
                    "content": q.content,
                    "options": q.options,
                    "correct_index": q.correct_index,
                    "subject": q.subject,
                })
            } else {
                json!({
                    "index": q.index,
                    "content": q.content,
                    "options": q.options,
                    "subject": q.subject,
                })
            }
        })
        .collect();

    json!({
        "id": duel.id,
        "room_code": duel.room_code,
        "title": duel.title,
        "subject": duel.subject,
        "source_exam_code": duel.source_exam_code,
        "status": duel.status,
        "host_id": duel.host_id,
        "total_questions": duel.questions.len(),
        "questions": qs,
        "players": duel.players,
        "winner_id": duel.winner_id,
        "is_draw": duel.is_draw,
        "created_at": duel.created_at,
        "started_at_ms": duel.started_at_ms,
        "finished_at_ms": duel.finished_at_ms,
    })
}

fn broadcast_duel_update(state: &AppState, duel: &QuizDuelDoc, event_type: &str) {
    let payload = sanitize_duel_for_client(duel);
    let room_key = format!("duel:{}", duel.room_code);
    let ev = RealtimeEvent::new(event_type, Some(room_key.clone()), payload);
    state.realtime.publish_room(&room_key, ev.clone());
    let uids: Vec<String> = duel.players.iter().map(|p| p.user_id.clone()).collect();
    state.realtime.push_users(&uids, ev);
}

#[derive(Deserialize, Default)]
pub struct CreateDuelRequest {
    #[serde(default)]
    pub exam_code: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub opponent_user_id: Option<String>,
}

/// `POST /api/duels` — Create a 1v1 Live Quiz Duel room (from any exam code or 10 quick questions).
pub async fn create_duel(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateDuelRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let host_wallet = get_or_init_wallet(&db, &auth.user.id).await?;

    let mut questions: Vec<DuelQuestionItem> = Vec::new();
    let mut title = req
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(100).collect::<String>())
        .unwrap_or_else(|| "Đấu trí nhanh 10 câu tổng hợp".to_string());
    let mut subject = "Tổng hợp".to_string();
    let mut source_exam_code = None;

    if let Some(code_raw) = req.exam_code.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let code_upper = code_raw.to_ascii_uppercase();
        if let Some(exam) = db
            .col::<Exam>("exams")
            .find_one(doc! {
                "$or": [
                    { "share_code": &code_upper },
                    { "share_code_normalized": &code_upper },
                    { "id": code_raw }
                ]
            })
            .await?
        {
            let mcq_list: Vec<DuelQuestionItem> = exam
                .questions
                .iter()
                .filter(|q| q.options.len() >= 2)
                .take(10)
                .enumerate()
                .map(|(idx, q)| DuelQuestionItem {
                    index: idx,
                    content: q.content.clone(),
                    options: q.options.clone(),
                    correct_index: q.correct_index.min(q.options.len().saturating_sub(1)),
                    subject: exam.subject.clone(),
                })
                .collect();
            if mcq_list.len() >= 3 {
                questions = mcq_list;
                title = format!("Đấu 1v1 · {}", exam.title);
                subject = if exam.subject.trim().is_empty() {
                    "Tổng hợp".to_string()
                } else {
                    exam.subject.clone()
                };
                source_exam_code = Some(exam.share_code.clone());
            }
        }
    }

    if questions.is_empty() {
        questions = quick_curated_duel_questions();
    }

    let mut room_code = generate_6char_code();
    let col = db.col::<QuizDuelDoc>("quiz_duels");
    for _ in 0..4 {
        if col.find_one(doc! { "room_code": &room_code }).await?.is_none() {
            break;
        }
        room_code = generate_6char_code();
    }

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let host_player = DuelPlayerState {
        user_id: auth.user.id.clone(),
        username: auth.user.username.clone(),
        full_name: auth.user.full_name.clone(),
        avatar: host_wallet.equipped.avatar.clone(),
        avatar_frame: host_wallet.equipped.avatar_frame.clone(),
        elo_rating: host_wallet.elo_rating,
        score: 0,
        correct_count: 0,
        answered_indices: Vec::new(),
        finished: false,
        finished_at_ms: None,
        reward_mlc: 0,
        elo_delta: 0,
    };

    let duel = QuizDuelDoc {
        id: Uuid::new_v4().to_string(),
        room_code: room_code.clone(),
        title,
        subject,
        source_exam_code,
        status: "waiting".to_string(),
        host_id: auth.user.id.clone(),
        questions,
        players: vec![host_player],
        winner_id: None,
        is_draw: false,
        rewards_settled: false,
        created_at: now.clone(),
        created_at_ms: now_ms,
        started_at_ms: None,
        finished_at_ms: None,
    };

    col.insert_one(&duel).await.map_err(|e| {
        AppError::db_op_full("/api/duels", "quiz_duels", "insert_one", e)
    })?;

    // If opponent_user_id specified, notify them directly via Header Bell & WS
    if let Some(opp_id) = req
        .opponent_user_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != auth.user.id)
    {
        let notif = NotificationItem {
            id: Uuid::new_v4().to_string(),
            user_id: opp_id.to_string(),
            kind: NotificationKind::CommunityInvite,
            title: "Lời mời Thách Đấu 1v1!".to_string(),
            body: format!(
                "{} mời bạn thi đấu 1v1 \"{}\" (Mã phòng: {}).",
                auth.user.full_name, duel.title, duel.room_code
            ),
            link: Some(format!("/duel/{}", duel.room_code)),
            is_read: false,
            created_at: now,
        };
        let _ = db
            .col::<NotificationItem>("notifications")
            .insert_one(&notif)
            .await;
        state.realtime.push_user(
            opp_id,
            RealtimeEvent::new(
                "notification:new",
                None,
                serde_json::to_value(&notif).unwrap_or_else(|_| json!({ "room_code": duel.room_code })),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "duel": sanitize_duel_for_client(&duel),
    })))
}

/// `GET /api/duels/active` — Lists open waiting rooms & caller's recent duels.
pub async fn list_active_duels(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let cutoff_ms = chrono::Utc::now().timestamp_millis() - 24 * 60 * 60 * 1000;
    let uid = opt_auth.0.as_ref().map(|u| u.id.as_str()).unwrap_or("");
    let filter = if uid.is_empty() {
        doc! { "status": "waiting", "created_at_ms": { "$gte": cutoff_ms } }
    } else {
        doc! {
            "created_at_ms": { "$gte": cutoff_ms },
            "$or": [
                { "status": "waiting" },
                { "players.user_id": uid }
            ]
        }
    };
    let duels = db
        .col::<QuizDuelDoc>("quiz_duels")
        .find(filter)
        .sort(doc! { "created_at_ms": -1 })
        .limit(25)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let items: Vec<serde_json::Value> = duels.iter().map(sanitize_duel_for_client).collect();
    Ok(Json(json!({ "duels": items })))
}

/// `GET /api/duels/{code}` — Get live state of a 1v1 Quiz Duel room.
pub async fn get_duel(
    State(state): State<AppState>,
    Path(code): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let room_code = code.trim().to_ascii_uppercase();
    let duel = db
        .col::<QuizDuelDoc>("quiz_duels")
        .find_one(doc! { "room_code": &room_code })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy phòng thách đấu với mã này."))?;
    Ok(Json(json!({ "duel": sanitize_duel_for_client(&duel) })))
}

/// `POST /api/duels/{code}/join` — Join an open 1v1 duel room and start match live!
pub async fn join_duel(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let room_code = code.trim().to_ascii_uppercase();
    let col = db.col::<QuizDuelDoc>("quiz_duels");
    let mut duel = col
        .find_one(doc! { "room_code": &room_code })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy phòng thách đấu."))?;

    if duel.players.iter().any(|p| p.user_id == auth.user.id) {
        return Ok(Json(json!({ "ok": true, "duel": sanitize_duel_for_client(&duel) })));
    }
    if duel.status != "waiting" || duel.players.len() >= 2 {
        return Err(AppError::validation("DUEL_FULL", "Phòng đấu đã đủ 2 người hoặc đã kết thúc."));
    }

    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    duel.players.push(DuelPlayerState {
        user_id: auth.user.id.clone(),
        username: auth.user.username.clone(),
        full_name: auth.user.full_name.clone(),
        avatar: wallet.equipped.avatar.clone(),
        avatar_frame: wallet.equipped.avatar_frame.clone(),
        elo_rating: wallet.elo_rating,
        score: 0,
        correct_count: 0,
        answered_indices: Vec::new(),
        finished: false,
        finished_at_ms: None,
        reward_mlc: 0,
        elo_delta: 0,
    });
    let now_ms = chrono::Utc::now().timestamp_millis();
    duel.status = "active".to_string();
    duel.started_at_ms = Some(now_ms);

    let players_bson = mongodb::bson::to_bson(&duel.players).unwrap_or(mongodb::bson::Bson::Array(vec![]));
    col.update_one(
        doc! { "room_code": &room_code },
        doc! { "$set": { "status": "active", "started_at_ms": now_ms, "players": players_bson } },
    )
    .await?;

    broadcast_duel_update(&state, &duel, "duel:state");

    Ok(Json(json!({
        "ok": true,
        "duel": sanitize_duel_for_client(&duel),
    })))
}

#[derive(Deserialize)]
pub struct DuelAnswerRequest {
    pub question_index: usize,
    pub selected_index: usize,
}

/// `POST /api/duels/{code}/answer` — Submit answer for a question, broadcast live progress, settle MLC + Elo on completion.
pub async fn submit_duel_answer(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
    Json(req): Json<DuelAnswerRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let room_code = code.trim().to_ascii_uppercase();
    let col = db.col::<QuizDuelDoc>("quiz_duels");
    let mut duel = col
        .find_one(doc! { "room_code": &room_code })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy phòng đấu."))?;

    if duel.status == "finished" {
        return Ok(Json(json!({
            "ok": true,
            "is_correct": false,
            "duel": sanitize_duel_for_client(&duel),
        })));
    }
    let Some(q) = duel.questions.get(req.question_index) else {
        return Err(AppError::validation("INVALID_QUESTION", "Chỉ số câu hỏi không hợp lệ."));
    };
    let Some(player) = duel.players.iter_mut().find(|p| p.user_id == auth.user.id) else {
        return Err(AppError::forbidden("NOT_IN_DUEL", "Bạn không phải thành viên phòng đấu này."));
    };

    let already = player.answered_indices.contains(&req.question_index);
    let is_correct = req.selected_index == q.correct_index;
    let now_ms = chrono::Utc::now().timestamp_millis();

    if !already {
        player.answered_indices.push(req.question_index);
        if is_correct {
            player.correct_count += 1;
            player.score += 100;
        }
        if player.answered_indices.len() >= duel.questions.len() {
            player.finished = true;
            player.finished_at_ms = Some(now_ms);
        }
    }

    // Check if match should finalize (2 players both finished, OR solo practice finished if waiting)
    let all_finished = duel.players.len() >= 2 && duel.players.iter().all(|p| p.finished);
    let mut event_name = "duel:progress";

    if all_finished && !duel.rewards_settled {
        duel.status = "finished".to_string();
        duel.finished_at_ms = Some(now_ms);
        duel.rewards_settled = true;
        event_name = "duel:finished";

        let p0 = &duel.players[0];
        let p1 = &duel.players[1];
        let (winner_idx, is_draw) = if p0.score > p1.score {
            (Some(0usize), false)
        } else if p1.score > p0.score {
            (Some(1usize), false)
        } else if p0.finished_at_ms.unwrap_or(i64::MAX) < p1.finished_at_ms.unwrap_or(i64::MAX) {
            (Some(0usize), false)
        } else if p1.finished_at_ms.unwrap_or(i64::MAX) < p0.finished_at_ms.unwrap_or(i64::MAX) {
            (Some(1usize), false)
        } else {
            (None, true)
        };
        duel.is_draw = is_draw;
        duel.winner_id = winner_idx.map(|i| duel.players[i].user_id.clone());

        let today = today_utc7();
        for (idx, pl) in duel.players.iter_mut().enumerate() {
            let is_winner = winner_idx == Some(idx);
            let w = get_or_init_wallet(&db, &pl.user_id).await.ok();
            let wins_today = w
                .as_ref()
                .map(|ww| if ww.duel_reward_date == today { ww.duel_reward_wins_today } else { 0 })
                .unwrap_or(0);

            let mlc_award = if is_winner {
                if wins_today < DUEL_DAILY_REWARD_CAP { DUEL_WIN_MLC } else { 0 }
            } else if is_draw {
                if wins_today < DUEL_DAILY_REWARD_CAP { DUEL_PARTICIPATION_MLC * 2 } else { 0 }
            } else {
                DUEL_PARTICIPATION_MLC
            };
            let elo_delta = if is_draw { 4 } else if is_winner { DUEL_ELO_WIN } else { -DUEL_ELO_LOSS };
            let next_elo = (pl.elo_rating + elo_delta).max(600);
            pl.reward_mlc = mlc_award;
            pl.elo_delta = elo_delta;
            pl.elo_rating = next_elo;

            if mlc_award > 0 {
                if let Ok(outcome) = run_mlc_transaction(
                    &db,
                    MlcTxSpec {
                        user_id: pl.user_id.clone(),
                        idempotency_key: format!("duel:{}:{}", duel.id, pl.user_id),
                        kind: "quiz_duel_reward".to_string(),
                        delta_mlc: mlc_award,
                        delta_exp: if is_winner { 45 } else { 20 },
                        metadata: json!({
                            "room_code": duel.room_code,
                            "winner": is_winner,
                            "score": pl.score,
                            "elo_delta": elo_delta,
                        }),
                        ..Default::default()
                    },
                )
                .await
                {
                    state.realtime.push_user(
                        &pl.user_id,
                        RealtimeEvent::new(
                            "wallet:updated",
                            None,
                            build_wallet_ws_patch(&outcome.wallet, "quiz_duel_reward", &[]),
                        ),
                    );
                }
            }

            let mut set_doc = doc! { "elo_rating": next_elo };
            let mut inc_doc = doc! {};
            if is_winner {
                inc_doc.insert("duel_wins", 1_i32);
                set_doc.insert("duel_reward_date", &today);
                set_doc.insert("duel_reward_wins_today", (wins_today + 1) as i32);
            } else if !is_draw {
                inc_doc.insert("duel_losses", 1_i32);
            }
            let mut upd = doc! { "$set": set_doc };
            if !inc_doc.is_empty() {
                upd.insert("$inc", inc_doc);
            }
            let _ = db
                .col::<UserWalletDoc>("user_wallets")
                .update_one(doc! { "user_id": &pl.user_id }, upd)
                .await;
            let _ = award_pet_xp(&db, &pl.user_id, if is_winner { 35 } else { 15 }).await;
            let _ = record_quest_action(&db, &state.realtime, &pl.user_id, "exam_submit", 1).await;
        }
    }

    let players_bson = mongodb::bson::to_bson(&duel.players).unwrap_or(mongodb::bson::Bson::Array(vec![]));
    col.update_one(
        doc! { "room_code": &room_code },
        doc! {
            "$set": {
                "status": &duel.status,
                "players": players_bson,
                "winner_id": &duel.winner_id,
                "is_draw": duel.is_draw,
                "rewards_settled": duel.rewards_settled,
                "finished_at_ms": duel.finished_at_ms,
            }
        },
    )
    .await?;

    broadcast_duel_update(&state, &duel, event_name);

    Ok(Json(json!({
        "ok": true,
        "is_correct": is_correct,
        "correct_index": q.correct_index,
        "duel": sanitize_duel_for_client(&duel),
    })))
}

// =========================================================================
// 2. POMODORO CO-STUDY ROOMS & COMPLETION REWARD (+25 MLC + 50 Pet EXP)
// =========================================================================

const POMODORO_REWARD_MLC: i64 = 25;
const POMODORO_PET_XP: u64 = 50;
const POMODORO_DAILY_CAP: u32 = 6;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoStudyParticipant {
    pub user_id: String,
    pub username: String,
    pub full_name: String,
    #[serde(default)]
    pub avatar: String,
    #[serde(default)]
    pub joined_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoStudyRoomDoc {
    pub id: String,
    pub room_code: String,
    pub title: String,
    pub host_id: String,
    pub duration_minutes: u32,
    pub ends_at_ms: i64,
    pub participants: Vec<CoStudyParticipant>,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Deserialize, Default)]
pub struct CreateCoStudyRequest {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub duration_minutes: Option<u32>,
}

/// `POST /api/focus/rooms` — Create a Pomodoro Co-Study Room to invite friends!
pub async fn create_costudy_room(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateCoStudyRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let duration_minutes = req.duration_minutes.unwrap_or(25).clamp(5, 90);
    let now_ms = chrono::Utc::now().timestamp_millis();
    let ends_at_ms = now_ms + (duration_minutes as i64) * 60_000;
    let room_code = generate_6char_code();
    let title = req
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(80).collect::<String>())
        .unwrap_or_else(|| format!("Phòng Pomodoro của {}", auth.user.full_name));

    let room = CoStudyRoomDoc {
        id: Uuid::new_v4().to_string(),
        room_code: room_code.clone(),
        title,
        host_id: auth.user.id.clone(),
        duration_minutes,
        ends_at_ms,
        participants: vec![CoStudyParticipant {
            user_id: auth.user.id.clone(),
            username: auth.user.username.clone(),
            full_name: auth.user.full_name.clone(),
            avatar: wallet.equipped.avatar,
            joined_at_ms: now_ms,
        }],
        created_at: now_iso(),
        created_at_ms: now_ms,
    };

    db.col::<CoStudyRoomDoc>("costudy_rooms")
        .insert_one(&room)
        .await?;
    state.realtime.set_activity(&auth.user.id, "pomodoro");

    Ok(Json(json!({ "ok": true, "room": room })))
}

/// `GET /api/focus/rooms/{code}`
pub async fn get_costudy_room(
    State(state): State<AppState>,
    Path(code): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let room_code = code.trim().to_ascii_uppercase();
    let room = db
        .col::<CoStudyRoomDoc>("costudy_rooms")
        .find_one(doc! { "room_code": &room_code })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy phòng học chung Pomodoro."))?;
    Ok(Json(json!({ "room": room })))
}

/// `POST /api/focus/rooms/{code}/join`
pub async fn join_costudy_room(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(code): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let room_code = code.trim().to_ascii_uppercase();
    let col = db.col::<CoStudyRoomDoc>("costudy_rooms");
    let mut room = col
        .find_one(doc! { "room_code": &room_code })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy phòng học chung Pomodoro."))?;

    if !room.participants.iter().any(|p| p.user_id == auth.user.id) {
        let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
        room.participants.push(CoStudyParticipant {
            user_id: auth.user.id.clone(),
            username: auth.user.username.clone(),
            full_name: auth.user.full_name.clone(),
            avatar: wallet.equipped.avatar,
            joined_at_ms: chrono::Utc::now().timestamp_millis(),
        });
        let p_bson = mongodb::bson::to_bson(&room.participants).unwrap_or(mongodb::bson::Bson::Array(vec![]));
        col.update_one(
            doc! { "room_code": &room_code },
            doc! { "$set": { "participants": p_bson } },
        )
        .await?;
    }

    state.realtime.set_activity(&auth.user.id, "pomodoro");
    let uids: Vec<String> = room.participants.iter().map(|p| p.user_id.clone()).collect();
    state.realtime.push_users(
        &uids,
        RealtimeEvent::new("costudy:update", Some(format!("costudy:{room_code}")), json!({ "room": &room })),
    );

    Ok(Json(json!({ "ok": true, "room": room })))
}

#[derive(Deserialize, Default)]
pub struct CompletePomodoroRequest {
    #[serde(default)]
    pub duration_minutes: u32,
    #[serde(default)]
    pub room_code: Option<String>,
    #[serde(default)]
    pub topic: Option<String>,
}

/// `POST /api/focus/complete` — Completes solo or co-study Pomodoro session -> awards real MLC + Pet EXP!
pub async fn complete_pomodoro_session(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CompletePomodoroRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let mins = req.duration_minutes.clamp(1, 120);
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let today = today_utc7();
    let count_today = if wallet.focus_reward_date == today {
        wallet.focus_reward_count_today
    } else {
        0
    };

    let co_study_bonus = if req.room_code.as_deref().map(str::trim).is_some_and(|s| !s.is_empty()) {
        5_i64
    } else {
        0_i64
    };
    let base_mlc = if mins >= 25 {
        POMODORO_REWARD_MLC + co_study_bonus
    } else {
        ((POMODORO_REWARD_MLC * mins as i64) / 25).max(5) + co_study_bonus
    };
    let awarded_mlc = if count_today < POMODORO_DAILY_CAP { base_mlc } else { 0 };
    let pet_xp_gain = if mins >= 25 { POMODORO_PET_XP } else { (POMODORO_PET_XP * mins as u64 / 25).max(15) };

    let now = now_iso();
    let session_doc = FocusSession {
        id: Uuid::new_v4().to_string(),
        user_id: Some(auth.user.id.clone()),
        guest_session_id: None,
        topic: req.topic.unwrap_or_else(|| "Tập trung Pomodoro".to_string()),
        preset: format!("{mins}/5"),
        planned_seconds: (mins as u64) * 60,
        total_session_seconds: (mins as u64) * 60,
        effective_focus_seconds: (mins as u64) * 60,
        distraction_count: 0,
        distraction_seconds: 0,
        purity_percent: 100.0,
        strict_mode: false,
        broken_focus: false,
        ambient_track: "off".to_string(),
        distraction_events: vec![],
        completed: true,
        started_at: now.clone(),
        ended_at: now,
    };
    let _ = db.col::<FocusSession>("focus_sessions").insert_one(&session_doc).await;

    let mut next_balance = wallet.balance;
    if awarded_mlc > 0 {
        if let Ok(outcome) = run_mlc_transaction(
            &db,
            MlcTxSpec {
                user_id: auth.user.id.clone(),
                idempotency_key: format!("pomodoro:{}:{}", auth.user.id, Uuid::new_v4()),
                kind: "pomodoro_focus_complete".to_string(),
                delta_mlc: awarded_mlc,
                delta_exp: 25,
                metadata: json!({
                    "duration_minutes": mins,
                    "room_code": req.room_code,
                    "pet_xp_gain": pet_xp_gain,
                }),
                ..Default::default()
            },
        )
        .await
        {
            next_balance = outcome.wallet.balance;
            state.realtime.push_user(
                &auth.user.id,
                RealtimeEvent::new(
                    "wallet:updated",
                    None,
                    build_wallet_ws_patch(&outcome.wallet, "pomodoro_complete", &[]),
                ),
            );
        }
        let _ = db
            .col::<UserWalletDoc>("user_wallets")
            .update_one(
                doc! { "user_id": &auth.user.id },
                doc! {
                    "$set": {
                        "focus_reward_date": &today,
                        "focus_reward_count_today": (count_today + 1) as i32,
                    }
                },
            )
            .await;
    }

    let pet_state = award_pet_xp(&db, &auth.user.id, pet_xp_gain).await.ok();
    let _ = record_quest_action(&db, &state.realtime, &auth.user.id, "focus_session", 1).await;
    state.realtime.set_activity(&auth.user.id, "online");
    if let Some(ref rc) = req.room_code.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let db_aff = db.clone();
        let uid_aff = auth.user.id.clone();
        let code_upper = rc.to_ascii_uppercase();
        tokio::spawn(async move {
            if let Ok(Some(room)) = db_aff
                .col::<CoStudyRoomDoc>("costudy_rooms")
                .find_one(doc! { "room_code": &code_upper })
                .await
            {
                for p in &room.participants {
                    if p.user_id != uid_aff {
                        let _ = crate::routes::v7_social_events::increment_friend_affinity(
                            &db_aff,
                            &uid_aff,
                            &p.user_id,
                            8,
                        )
                        .await;
                    }
                }
            }
        });
    }

    Ok(Json(json!({
        "ok": true,
        "awarded_mlc": awarded_mlc,
        "pet_xp_gain": pet_xp_gain,
        "pet_state": pet_state,
        "balance": next_balance,
        "daily_remaining": POMODORO_DAILY_CAP.saturating_sub(count_today + 1),
    })))
}

// =========================================================================
// 3. WEEKLY LEADERBOARD & AUTOMATIC TOP 3 SETTLEMENT
// =========================================================================

fn utc7_week_start_ms(now_ms: i64) -> i64 {
    use chrono::{Datelike, TimeZone, Utc};
    let shifted_sec = (now_ms / 1000) + 7 * 3600;
    let dt = Utc.timestamp_opt(shifted_sec, 0).single().unwrap_or_else(Utc::now);
    let days_from_mon = dt.weekday().num_days_from_monday() as i64;
    let start_day_utc7 = dt.date_naive() - chrono::Duration::days(days_from_mon);
    let start_naive = start_day_utc7.and_hms_opt(0, 0, 0).unwrap();
    let start_utc = Utc.from_utc_datetime(&start_naive).timestamp() - 7 * 3600;
    start_utc * 1000
}

pub async fn compute_weekly_scores(
    db: &Database,
    start_ms: i64,
    end_ms: i64,
) -> AppResult<Vec<(String, i64, u64, u64)>> {
    let subs = db
        .col::<mongodb::bson::Document>("submissions")
        .find(doc! {
            "submitted_at_ms": { "$gte": start_ms, "$lt": end_ms },
            "student_id": { "$ne": mongodb::bson::Bson::Null }
        })
        .projection(doc! { "student_id": 1, "score": 1 })
        .limit(3000)
        .await?
        .try_collect::<Vec<mongodb::bson::Document>>()
        .await
        .unwrap_or_default();

    let mut map: HashMap<String, (i64, u64, u64)> = HashMap::new(); // (points, exams, focus_mins)
    for d in subs {
        let Ok(uid) = d.get_str("student_id") else { continue };
        if uid.trim().is_empty() { continue; }
        let sc = d.get_f64("score").or_else(|_| d.get_i64("score").map(|v| v as f64)).unwrap_or(0.0);
        let entry = map.entry(uid.to_string()).or_insert((0, 0, 0));
        entry.0 += (sc * 10.0).round() as i64 + 20;
        entry.1 += 1;
    }

    let start_iso = chrono::DateTime::from_timestamp_millis(start_ms)
        .map(|dt| dt.to_rfc3339())
        .unwrap_or_default();
    let end_iso = chrono::DateTime::from_timestamp_millis(end_ms)
        .map(|dt| dt.to_rfc3339())
        .unwrap_or_default();
    let focus_docs = db
        .col::<FocusSession>("focus_sessions")
        .find(doc! {
            "completed": true,
            "started_at": { "$gte": &start_iso, "$lt": &end_iso },
            "user_id": { "$ne": mongodb::bson::Bson::Null }
        })
        .limit(2000)
        .await?
        .try_collect::<Vec<_>>()
        .await
        .unwrap_or_default();

    for f in focus_docs {
        let Some(uid) = f.user_id else { continue };
        let mins = (f.effective_focus_seconds / 60).max(1);
        let entry = map.entry(uid).or_insert((0, 0, 0));
        entry.0 += mins as i64 * 2;
        entry.2 += mins;
    }

    let mut ranked: Vec<(String, i64, u64, u64)> = map
        .into_iter()
        .map(|(uid, (pts, exams, mins))| (uid, pts, exams, mins))
        .collect();
    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| b.2.cmp(&a.2)));
    Ok(ranked)
}

async fn settle_previous_week_top3_if_needed(state: &AppState, db: &Database, now_ms: i64) {
    let cur_start = utc7_week_start_ms(now_ms);
    let prev_start = cur_start - 7 * 86_400_000;
    let (_, prev_week_key, _, _) = current_utc7_periods(prev_start + 3_600_000);
    let marker_id = format!("weekly_lb_settled:{prev_week_key}");
    let mig_col = db.collection::<mongodb::bson::Document>("schema_migrations");
    if mig_col.find_one(doc! { "_id": &marker_id }).await.ok().flatten().is_some() {
        return;
    }
    let Ok(ranked) = compute_weekly_scores(db, prev_start, cur_start).await else { return };
    let prizes: [(i64, &str, &str); 3] = [
        (5, "badge_weekly_top1", "Quán Quân BXH Tuần"),
        (3, "badge_weekly_top2", "Á Quân BXH Tuần"),
        (2, "badge_weekly_top3", "Hạng 3 BXH Tuần"),
    ];
    for (idx, (uid, pts, _, _)) in ranked.iter().take(3).enumerate() {
        if *pts <= 0 { continue; }
        let (mld_award, badge_id, label) = prizes[idx];
        let _ = run_mlc_transaction(
            db,
            MlcTxSpec {
                user_id: uid.clone(),
                idempotency_key: format!("weekly_top:{prev_week_key}:rank{}", idx + 1),
                kind: "weekly_leaderboard_top3".to_string(),
                delta_mld: mld_award,
                grant_items: vec![badge_id.to_string()],
                metadata: json!({ "week": prev_week_key, "rank": idx + 1, "weekly_score": pts }),
                ..Default::default()
            },
        )
        .await;
        let notif = NotificationItem {
            id: Uuid::new_v4().to_string(),
            user_id: uid.clone(),
            kind: NotificationKind::CommunityInvite,
            title: format!("Chúc mừng {label} ({prev_week_key})!"),
            body: format!("Bạn đạt Top {} Bảng Xếp Hạng Tuần và nhận +{mld_award} MLD cùng huy hiệu danh dự.", idx + 1),
            link: Some("/profile".to_string()),
            is_read: false,
            created_at: now_iso(),
        };
        let _ = db
            .col::<NotificationItem>("notifications")
            .insert_one(&notif)
            .await;
        state.realtime.push_user(
            uid,
            RealtimeEvent::new("notification:new", None, serde_json::to_value(&notif).unwrap_or_default()),
        );
    }
    let _ = mig_col
        .replace_one(
            doc! { "_id": &marker_id },
            doc! { "_id": &marker_id, "week": prev_week_key, "settled_at": now_iso() },
        )
        .upsert(true)
        .await;
}

/// `GET /api/leaderboard/weekly` — Real Weekly Leaderboard with automatic Top 3 MLD/Badge rewards,
/// Moka L1 cache (TTL 20s), and genuine active-wallet fallback early in the week (zero mock data!).
pub async fn get_weekly_leaderboard(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (_, week_key, _, week_reset_ms) = current_utc7_periods(now_ms);
    let week_start_ms = utc7_week_start_ms(now_ms);

    // Non-blocking idempotent settlement for previous week's Top 3
    {
        let bg_state = state.clone();
        let bg_db = db.clone();
        tokio::spawn(async move {
            settle_previous_week_top3_if_needed(&bg_state, &bg_db, now_ms).await;
        });
    }

    let cache_key = format!("weekly:{week_key}");
    let cached_base = if let Some(val) = state.cache.weekly_leaderboard_cache.get(&cache_key).await {
        state.cache.record_hit();
        val
    } else {
        state.cache.record_miss();
        let mut ranked = compute_weekly_scores(&db, week_start_ms, now_ms + 60_000).await?;
        let mut is_fallback_active = false;

        // P0.3 Real Fallback: early in the week when 0 submissions/focus_sessions exist yet,
        // pull top real active users from MongoDB `user_wallets` sorted by real EXP/streak/ELO (zero mock!).
        if ranked.is_empty() {
            is_fallback_active = true;
            let active_wallets = db
                .col::<UserWalletDoc>("user_wallets")
                .find(doc! {})
                .sort(doc! { "exp": -1, "daily_streak": -1, "elo_rating": -1 })
                .limit(50)
                .await?
                .try_collect::<Vec<_>>()
                .await?;
            for w in active_wallets {
                let activity_score = (w.exp as i64 / 10)
                    .saturating_add((w.daily_streak as i64) * 15)
                    .saturating_add((w.elo_rating as i64 - 1000).max(0));
                ranked.push((w.user_id, activity_score.max(1), 0, 0));
            }
        }

        let top_ids: Vec<String> = ranked.iter().take(50).map(|(u, _, _, _)| u.clone()).collect();
        let unique_ids: Vec<String> = top_ids
            .iter()
            .cloned()
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();

        let (users, wallets) = if unique_ids.is_empty() {
            (Vec::new(), Vec::new())
        } else {
            tokio::try_join!(
                async {
                    db.col::<User>("users")
                        .find(doc! { "id": { "$in": &unique_ids }, "is_active": true })
                        .await?
                        .try_collect::<Vec<_>>()
                        .await
                        .map_err(AppError::from)
                },
                async {
                    db.col::<UserWalletDoc>("user_wallets")
                        .find(doc! { "user_id": { "$in": &unique_ids } })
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

        let mut entries = Vec::new();
        let mut display_rank = 0usize;
        for (uid, score, exams, focus_mins) in &ranked {
            let Some(u) = u_map.get(uid) else { continue };
            display_rank += 1;
            let w = w_map.get(uid);
            let tier = crate::routes::classroom::rank_effect_tier_for_rank(display_rank);
            entries.push(json!({
                "rank": display_rank,
                "user_id": u.id,
                "username": u.username,
                "full_name": u.full_name,
                "weekly_score": score,
                "exams_completed": exams,
                "focus_minutes": focus_mins,
                "exp": w.map(|x| x.exp).unwrap_or(0),
                "elo_rating": w.map(|x| x.elo_rating).unwrap_or(1000),
                "daily_streak": w.map(|x| x.daily_streak).unwrap_or(0),
                "equipped": w.map(|x| &x.equipped),
                "rank_effect_tier": tier,
                "reward_preview": match display_rank {
                    1 => "+5 MLD · Huy hiệu Top 1 Tuần",
                    2 => "+3 MLD · Huy hiệu Top 2 Tuần",
                    3 => "+2 MLD · Huy hiệu Top 3 Tuần",
                    _ => "",
                },
            }));
            if display_rank >= 30 {
                break;
            }
        }

        let val = json!({
            "week_key": week_key,
            "resets_at_ms": week_reset_ms,
            "is_early_week_fallback": is_fallback_active,
            "entries": entries,
            "total_participants": display_rank.max(ranked.len()),
        });
        state
            .cache
            .weekly_leaderboard_cache
            .insert(cache_key, val.clone())
            .await;
        val
    };

    let caller_id = opt_auth.0.as_ref().map(|u| u.id.as_str());
    let mut resp = cached_base;
    let mut my_rank: Option<usize> = None;
    let mut my_entry: Option<serde_json::Value> = None;
    if let Some(cid) = caller_id {
        if let Some(arr) = resp.get("entries").and_then(|v| v.as_array()) {
            for item in arr {
                if item.get("user_id").and_then(|v| v.as_str()) == Some(cid) {
                    my_rank = item.get("rank").and_then(|v| v.as_u64()).map(|r| r as usize);
                    my_entry = Some(item.clone());
                    break;
                }
            }
        }
    }
    if let Some(obj) = resp.as_object_mut() {
        obj.insert("my_rank".to_string(), json!(my_rank));
        obj.insert("my_entry".to_string(), json!(my_entry));
    }

    Ok(Json(resp))
}
