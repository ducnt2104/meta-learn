//! v4 Server-Side Reports & Theme Preview Routes:
//! - `GET /api/exams/{id}/printable-html` (Authenticated Teacher/Owner/Admin; deterministic N-variant A4 HTML or JSON)
//! - `GET /api/exams/{id}/theme-preview` (Weak ETag `304 Not Modified`; resolves effective theme + CSS tokens with teacher lock)
//! - `GET /api/classes/{id}/gradebook-report` (Authenticated Class Teacher/Admin; 7-bin distribution + formula-safe UTF-8 BOM CSV)
//! - `GET /api/submissions/{id}/diagnostic` (Authenticated Student Owner / Exam Creator / Admin; post-attempt diagnostic gap report)

use crate::db_collections::ConsolidatedDbExt;
use crate::access::can_manage_exam;
use crate::auth::{AuthUser, OptionalAuthUser};
use crate::diagnostic_engine::build_attempt_diagnostic_report;
use crate::error::{AppError, AppResult};
use crate::export_engine::{
    build_gradebook_csv, classify_academic_tier_vi, compute_gradebook_distribution,
    generate_printable_variants_bundle, normalize_submission_score_10, render_printable_bundle_html,
    sanitize_download_slug, ClassGradebookReport, GradebookExamColumn, GradebookStudentRow,
    PrintableVariantsOptions,
};
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::models::{now_iso, AttemptSnapshot, CheatLogEntry, Classroom, Exam, Role, Submission, User};
use crate::models_v3::{CanonicalExamLoadout, UserWalletDoc};
use crate::rich_content::{compile_exam_theme_tokens, resolve_effective_exam_loadout};
use crate::routes::classroom::can_manage_class;
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use serde::Deserialize;
use serde_json::json;
use std::collections::{BTreeMap, HashMap};

#[derive(Debug, Deserialize)]
pub struct PrintableExamQuery {
    #[serde(default = "default_variants")]
    pub variants: usize,
    #[serde(default = "default_start_code")]
    pub start_code: u32,
    #[serde(default = "default_true")]
    pub include_answer_key: bool,
    #[serde(default)]
    pub include_answer_sheet: bool,
    #[serde(default)]
    pub include_essay_rubric: bool,
    #[serde(default)]
    pub format: Option<String>,
    #[serde(default)]
    pub salt: Option<String>,
}

fn default_variants() -> usize {
    4
}
fn default_start_code() -> u32 {
    101
}
fn default_true() -> bool {
    true
}

/// `GET /api/exams/{id}/printable-html`
pub async fn get_exam_printable_html(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(exam_id): Path<String>,
    Query(q): Query<PrintableExamQuery>,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề thi được yêu cầu."))?;

    if !can_manage_exam(&exam, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_EXAM_EXPORT",
            "Bạn không có quyền xuất bản in cho đề thi này.",
        ));
    }

    let opts = PrintableVariantsOptions {
        variant_count: q.variants.clamp(1, 12),
        start_code: q.start_code.clamp(1, 9988),
        include_answer_key: q.include_answer_key,
        include_answer_sheet: q.include_answer_sheet,
        include_essay_rubric: q.include_essay_rubric,
        essay_lines_per_point: 5,
        custom_seed_salt: q.salt,
    };

    let bundle = generate_printable_variants_bundle(&exam, &opts);
    if q.format
        .as_deref()
        .map(|s| s.eq_ignore_ascii_case("json"))
        .unwrap_or(false)
    {
        return Ok(Json(bundle).into_response());
    }

    let html = render_printable_bundle_html(&exam, &bundle, &opts);
    let slug = sanitize_download_slug(&exam.title, "de-thi-in");
    let disposition = format!("inline; filename=\"{}-ma-de.html\"", slug);

    let mut resp = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(header::CACHE_CONTROL, "private, no-store")
        .body(Body::from(html))
        .map_err(|_| AppError::internal("Không thể khởi tạo trang bản in đề thi."))?;

    if let Ok(hv) = HeaderValue::from_str(&disposition) {
        resp.headers_mut().insert(header::CONTENT_DISPOSITION, hv);
    }
    Ok(resp)
}

#[derive(Debug, Deserialize)]
pub struct ExamThemePreviewQuery {
    #[serde(default)]
    pub student_theme_id: Option<String>,
    #[serde(default)]
    pub answer_effect: Option<String>,
    #[serde(default)]
    pub transition: Option<String>,
    #[serde(default)]
    pub timer_style: Option<String>,
    #[serde(default)]
    pub celebration: Option<String>,
}

/// `GET /api/exams/{id}/theme-preview`
pub async fn get_exam_theme_preview(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: HeaderMap,
    Path(exam_key): Path<String>,
    Query(q): Query<ExamThemePreviewQuery>,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let trimmed = exam_key.trim();
    let upper = trimmed.to_ascii_uppercase();

    let exam = db
        .col::<Exam>("exams")
        .find_one(doc! {
            "$or": [
                { "id": trimmed },
                { "share_code": trimmed },
                { "share_code_normalized": &upper },
                { "custom_slug": trimmed }
            ]
        })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề thi tương ứng."))?;

    let mut owned_items: Option<Vec<String>> = None;
    let mut student_loadout: Option<CanonicalExamLoadout> = None;

    if let Some(user) = &opt_auth.0 {
        if let Ok(Some(wallet)) = db
            .col::<UserWalletDoc>("user_wallets")
            .find_one(doc! { "user_id": &user.id })
            .await
        {
            owned_items = Some(wallet.owned_items.clone());
            let mut base = wallet.exam_equipped.to_canonical();
            if let Some(t) = q.student_theme_id.as_deref().filter(|s| !s.trim().is_empty()) {
                base.theme = t.trim().to_string();
            }
            if let Some(fx) = q.answer_effect.as_deref().filter(|s| !s.trim().is_empty()) {
                base.answer_effect = fx.trim().to_string();
            }
            if let Some(tr) = q.transition.as_deref().filter(|s| !s.trim().is_empty()) {
                base.transition = tr.trim().to_string();
            }
            if let Some(tm) = q.timer_style.as_deref().filter(|s| !s.trim().is_empty()) {
                base.timer_style = tm.trim().to_string();
            }
            if let Some(cb) = q.celebration.as_deref().filter(|s| !s.trim().is_empty()) {
                base.celebration = cb.trim().to_string();
            }
            student_loadout = Some(base);
        }
    } else if let Some(t) = q.student_theme_id.as_deref().filter(|s| !s.trim().is_empty()) {
        student_loadout = Some(CanonicalExamLoadout {
            theme: t.trim().to_string(),
            answer_effect: q.answer_effect.unwrap_or_else(|| "ans_fx_default".to_string()),
            transition: q.transition.unwrap_or_else(|| "trans_fx_default".to_string()),
            timer_style: q.timer_style.unwrap_or_else(|| "timer_skin_default".to_string()),
            celebration: q.celebration.unwrap_or_else(|| "celeb_fx_default".to_string()),
        });
    }

    let resolved = resolve_effective_exam_loadout(
        &exam.exam_theme_id,
        exam.allow_student_theme,
        student_loadout.as_ref(),
        owned_items.as_deref(),
    );
    let effective_loadout = CanonicalExamLoadout {
        theme: resolved.effective_theme_id.clone(),
        answer_effect: resolved.answer_effect.clone(),
        transition: resolved.transition.clone(),
        timer_style: resolved.timer_style.clone(),
        celebration: resolved.celebration.clone(),
    };
    let compiled = compile_exam_theme_tokens(&resolved.effective_theme_id, Some(&effective_loadout));

    let payload = json!({
        "exam_id": exam.id,
        "exam_theme_id": exam.exam_theme_id,
        "allow_student_theme": exam.allow_student_theme,
        "resolved": resolved,
        "compiled": compiled,
    });

    let policy = if opt_auth.0.is_some() {
        CachePolicy::PRIVATE_REVALIDATE
    } else {
        CachePolicy::PUBLIC_FAST
    };
    Ok(json_response_with_etag(&headers, &payload, policy, Some("COMPUTED")))
}

#[derive(Debug, Deserialize)]
pub struct GradebookReportQuery {
    #[serde(default)]
    pub format: Option<String>,
}

/// `GET /api/classes/{id}/gradebook-report`
pub async fn get_class_gradebook_report(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(class_id): Path<String>,
    Query(q): Query<GradebookReportQuery>,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let classroom = db
        .col::<Classroom>("classes")
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;

    if !can_manage_class(&classroom, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_GRADEBOOK",
            "Chỉ giáo viên phụ trách lớp hoặc quản trị viên mới xem được bảng điểm tổng hợp.",
        ));
    }

    // Fetch exams assigned to this class (bounded at 200 to protect RAM)
    let mut exam_cursor = db
        .col::<Exam>("exams")
        .find(doc! {
            "deleted_at": null,
            "$or": [
                { "class_id": &class_id },
                { "class_ids": &class_id }
            ]
        })
        .await?;
    let mut class_exams: Vec<Exam> = Vec::new();
    while let Some(ex) = exam_cursor.try_next().await? {
        class_exams.push(ex);
        if class_exams.len() >= 200 {
            break;
        }
    }

    let exam_ids: Vec<String> = class_exams.iter().map(|e| e.id.clone()).collect();
    let student_ids: Vec<String> = classroom.student_ids.clone();

    // Load student directory
    let mut users_map: HashMap<String, User> = HashMap::new();
    if !student_ids.is_empty() {
        let mut u_cur = db
            .col::<User>("users")
            .find(doc! { "id": { "$in": &student_ids } })
            .await?;
        while let Some(u) = u_cur.try_next().await? {
            users_map.insert(u.id.clone(), u);
        }
    }

    // Load submissions for class exams (bounded at 5,000 docs)
    let mut subs: Vec<Submission> = Vec::new();
    if !exam_ids.is_empty() {
        let mut s_cur = db
            .col::<Submission>("submissions")
            .find(doc! { "exam_id": { "$in": &exam_ids } })
            .await?;
        while let Some(sub) = s_cur.try_next().await? {
            subs.push(sub);
            if subs.len() >= 5_000 {
                break;
            }
        }
    }

    // Group best score per (student_id, exam_id) and compute exam columns
    let mut per_student_exam_best: HashMap<String, BTreeMap<String, f64>> = HashMap::new();
    let mut per_student_latest: HashMap<String, (i64, f64)> = HashMap::new();
    let mut per_student_time_sec: HashMap<String, u64> = HashMap::new();
    let mut per_exam_scores: HashMap<String, Vec<f64>> = HashMap::new();
    let mut all_scores: Vec<f64> = Vec::new();

    for sub in &subs {
        let score10 = normalize_submission_score_10(sub);
        per_exam_scores
            .entry(sub.exam_id.clone())
            .or_default()
            .push(score10);
        all_scores.push(score10);

        if let Some(sid) = sub.student_id.as_ref().filter(|s| !s.is_empty()) {
            let entry = per_student_exam_best
                .entry(sid.clone())
                .or_default()
                .entry(sub.exam_id.clone())
                .or_insert(score10);
            if score10 > *entry {
                *entry = score10;
            }

            let ts = sub.effective_submitted_at_ms();
            per_student_latest
                .entry(sid.clone())
                .and_modify(|(prev_ts, prev_s)| {
                    if ts >= *prev_ts {
                        *prev_ts = ts;
                        *prev_s = score10;
                    }
                })
                .or_insert((ts, score10));

            let dur_s = sub.effective_duration_ms() / 1000;
            *per_student_time_sec.entry(sid.clone()).or_insert(0) += dur_s;
        }
    }

    let exam_columns: Vec<GradebookExamColumn> = class_exams
        .iter()
        .map(|ex| {
            let sc = per_exam_scores.get(&ex.id).cloned().unwrap_or_default();
            let avg = if sc.is_empty() {
                0.0
            } else {
                ((sc.iter().sum::<f64>() / sc.len() as f64) * 100.0).round() / 100.0
            };
            GradebookExamColumn {
                exam_id: ex.id.clone(),
                title: ex.title.clone(),
                max_score: 10.0,
                submission_count: sc.len(),
                average_score: avg,
            }
        })
        .collect();

    let assigned_total = class_exams.len();
    let mut student_rows: Vec<GradebookStudentRow> = student_ids
        .iter()
        .map(|sid| {
            let (username, full_name) = match users_map.get(sid) {
                Some(u) => (u.username.clone(), u.full_name.clone()),
                None => (sid.clone(), "Học sinh".to_string()),
            };
            let exam_scores = per_student_exam_best.remove(sid).unwrap_or_default();
            let completed = exam_scores.len();
            let completion_rate_pct = if assigned_total == 0 {
                0.0
            } else {
                ((completed as f64 / assigned_total as f64) * 1000.0).round() / 10.0
            };
            let (avg_score, best_score) = if exam_scores.is_empty() {
                (None, None)
            } else {
                let sum: f64 = exam_scores.values().sum();
                let best = exam_scores.values().copied().fold(0.0_f64, f64::max);
                let avg = ((sum / exam_scores.len() as f64) * 100.0).round() / 100.0;
                (Some(avg), Some(best))
            };
            let latest_score = per_student_latest.get(sid).map(|(_, s)| *s);
            let total_time_minutes = per_student_time_sec.get(sid).copied().unwrap_or(0) / 60;

            GradebookStudentRow {
                student_id: sid.clone(),
                username,
                full_name,
                completed_exams: completed,
                assigned_exams: assigned_total,
                completion_rate_pct,
                average_score: avg_score,
                best_score,
                latest_score,
                academic_tier_vi: classify_academic_tier_vi(avg_score).to_string(),
                total_time_minutes,
                exam_scores,
            }
        })
        .collect();

    student_rows.sort_by(|a, b| a.full_name.cmp(&b.full_name));

    let report = ClassGradebookReport {
        class_id: classroom.id.clone(),
        class_name: classroom.name.clone(),
        subject: classroom.subject.clone(),
        grade: classroom.grade.clone(),
        school_year: classroom.school_year.clone(),
        student_count: student_rows.len(),
        exam_columns,
        distribution: compute_gradebook_distribution(&all_scores),
        students: student_rows,
        generated_at: now_iso(),
    };

    if q.format
        .as_deref()
        .map(|s| s.eq_ignore_ascii_case("csv"))
        .unwrap_or(false)
    {
        let csv_body = build_gradebook_csv(&report);
        let slug = sanitize_download_slug(&classroom.name, "bang-diem-lop");
        let disposition = format!("attachment; filename=\"{}-bang-diem.csv\"", slug);
        let mut resp = Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "text/csv; charset=utf-8")
            .header(header::CACHE_CONTROL, "private, no-store")
            .body(Body::from(csv_body))
            .map_err(|_| AppError::internal("Không thể xuất tệp bảng điểm CSV."))?;
        if let Ok(hv) = HeaderValue::from_str(&disposition) {
            resp.headers_mut().insert(header::CONTENT_DISPOSITION, hv);
        }
        return Ok(resp);
    }

    Ok(Json(report).into_response())
}

/// `GET /api/submissions/{id}/diagnostic`
pub async fn get_submission_diagnostic(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(submission_id): Path<String>,
) -> AppResult<Json<crate::diagnostic_engine::AttemptDiagnosticReport>> {
    let db = state.db.get().await?;
    let sub = db
        .col::<Submission>("submissions")
        .find_one(doc! { "id": &submission_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy bài nộp."))?;

    let exam_opt = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &sub.exam_id })
        .await?;

    let is_owner = sub
        .student_id
        .as_deref()
        .map(|sid| sid == auth.user.id)
        .unwrap_or(false);
    let is_exam_manager = exam_opt
        .as_ref()
        .map(|ex| can_manage_exam(ex, &auth.user))
        .unwrap_or(false);
    let is_admin = matches!(auth.user.role, Role::SuperAdmin | Role::Admin);

    if !is_owner && !is_exam_manager && !is_admin {
        return Err(AppError::forbidden(
            "FORBIDDEN_DIAGNOSTIC",
            "Bạn không có quyền xem báo cáo phân tích bài làm này.",
        ));
    }

    let snap_opt = if let Some(snap_id) = sub.snapshot_id.as_ref().or(sub.attempt_id.as_ref()) {
        match db
            .col::<crate::models::ExamAttempt>("exam_attempts")
            .find_one(doc! { "attempt_id": snap_id })
            .await
            .ok()
            .flatten()
        {
            Some(att) if att.snapshot.is_some() => att.snapshot,
            _ => db
                .col::<AttemptSnapshot>("attempt_snapshots")
                .find_one(doc! { "attempt_id": snap_id })
                .await
                .ok()
                .flatten(),
        }
    } else {
        None
    };

    let extra_logs: Vec<CheatLogEntry> = if let Some(att_id) = &sub.attempt_id {
        let mut cursor = db
            .col::<CheatLogEntry>("cheat_logs")
            .find(doc! { "attempt_id": att_id })
            .await
            .ok();
        let mut out = Vec::new();
        if let Some(ref mut cur) = cursor {
            while let Ok(Some(item)) = cur.try_next().await {
                out.push(item);
                if out.len() >= 100 {
                    break;
                }
            }
        }
        out
    } else {
        Vec::new()
    };

    let report = build_attempt_diagnostic_report(
        &sub,
        exam_opt.as_ref(),
        snap_opt.as_ref(),
        if extra_logs.is_empty() {
            None
        } else {
            Some(&extra_logs)
        },
    );
    Ok(Json(report))
}

/// `GET /api/submissions/{id}/diagnostic-html`
pub async fn get_submission_diagnostic_html(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(submission_id): Path<String>,
) -> AppResult<Response> {
    let Json(report) = get_submission_diagnostic(State(state), auth, Path(submission_id)).await?;
    let html = crate::diagnostic_report_html::render_diagnostic_report_html(&report);
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(header::CACHE_CONTROL, "private, no-store")
        .body(Body::from(html))
        .map_err(|_| AppError::internal("Không thể tạo báo cáo phân tích dạng trang in."))
}

/// `GET /api/exams/{id}/psychometrics` (Classical Test Theory item analysis & Cronbach's alpha)
pub async fn get_exam_psychometrics(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(exam_id): Path<String>,
) -> AppResult<Json<crate::psychometrics_export::ExamPsychometricsReport>> {
    let db = state.db.get().await?;
    let exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề thi."))?;

    if !can_manage_exam(&exam, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_PSYCHOMETRICS",
            "Chỉ giáo viên tạo đề hoặc quản trị viên mới xem được chỉ số phân hóa đề thi.",
        ));
    }

    let mut cur = db
        .col::<Submission>("submissions")
        .find(doc! { "exam_id": &exam.id })
        .await?;
    let mut subs = Vec::new();
    while let Some(sub) = cur.try_next().await? {
        subs.push(sub);
        if subs.len() >= 5_000 {
            break;
        }
    }

    let report = crate::psychometrics_export::compute_exam_psychometrics(&exam, &subs);
    Ok(Json(report))
}

/// `GET /api/exams/{id}/gradebook.csv` (Formula-safe UTF-8 BOM CSV exam leaderboard export)
pub async fn get_exam_gradebook_csv(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(exam_id): Path<String>,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề thi."))?;

    if !can_manage_exam(&exam, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_EXAM_EXPORT",
            "Bạn không có quyền xuất bảng điểm CSV của đề thi này.",
        ));
    }

    let mut cur = db
        .col::<Submission>("submissions")
        .find(doc! { "exam_id": &exam.id })
        .await?;
    let mut subs = Vec::new();
    while let Some(sub) = cur.try_next().await? {
        subs.push(sub);
        if subs.len() >= 5_000 {
            break;
        }
    }

    let csv_body = crate::psychometrics_export::build_exam_gradebook_csv(&exam, &subs);
    let slug = sanitize_download_slug(&exam.title, "bang-diem-de-thi");
    let disposition = format!("attachment; filename=\"{slug}-ket-qua.csv\"");
    let mut resp = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/csv; charset=utf-8")
        .header(header::CACHE_CONTROL, "private, no-store")
        .body(Body::from(csv_body))
        .map_err(|_| AppError::internal("Không thể xuất tệp CSV kết quả thi."))?;
    if let Ok(hv) = HeaderValue::from_str(&disposition) {
        resp.headers_mut().insert(header::CONTENT_DISPOSITION, hv);
    }
    Ok(resp)
}

/// `GET /api/learning/readiness-report` (Authenticated Student Adaptive Mastery & Exam Readiness Report)
pub async fn get_student_readiness_report(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let mut sub_cur = db
        .col::<Submission>("submissions")
        .find(doc! { "student_id": &auth.user.id })
        .await?;
    let mut subs = Vec::new();
    while let Some(sub) = sub_cur.try_next().await? {
        subs.push(sub);
        if subs.len() >= 250 {
            break;
        }
    }

    let mut mis_cur = db
        .col::<crate::models_v2::MistakeNotebookEntry>("mistake_notebook")
        .find(doc! { "user_id": &auth.user.id, "mastered": { "$ne": true } })
        .await?;
    let mut mistakes = Vec::new();
    while let Some(m) = mis_cur.try_next().await? {
        mistakes.push(m);
        if mistakes.len() >= 400 {
            break;
        }
    }

    let report = crate::adaptive_mastery_engine::compute_student_readiness_report(
        &subs,
        &mistakes,
        chrono::Utc::now(),
    );
    Ok(json_response_with_etag(
        &headers,
        &report,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

/// `GET /api/exams/{id}/quality-audit` (Pre-publish GDPT 2018 Exam Quality Audit)
pub async fn get_exam_quality_audit(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề thi."))?;

    if !can_manage_exam(&exam, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_EXAM_AUDIT",
            "Chỉ giáo viên tạo đề hoặc quản trị viên mới xem được báo cáo kiểm định chất lượng đề thi.",
        ));
    }

    let report = crate::exam_quality_audit::audit_exam_quality(&exam);
    Ok(json_response_with_etag(
        &headers,
        &report,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

/// `GET /api/matrices/{id}/blueprint-audit` (GDPT 2018 Exam Matrix Blueprint Audit)
pub async fn get_matrix_blueprint_audit(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(matrix_id): Path<String>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let matrix = db
        .col::<crate::models_v2::ExamMatrix>("exam_matrices")
        .find_one(doc! { "id": &matrix_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ma trận đề thi."))?;

    let is_public = matrix.visibility == crate::models_v2::Visibility::PublicCommunity;
    if !is_public && matrix.owner_id != auth.user.id && !auth.user.role.is_admin() {
        return Err(AppError::forbidden(
            "FORBIDDEN_MATRIX_AUDIT",
            "Bạn không có quyền xem báo cáo kiểm định ma trận đề thi này.",
        ));
    }

    let report = crate::exam_quality_audit::audit_matrix_blueprint(&matrix);
    Ok(json_response_with_etag(
        &headers,
        &report,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

async fn load_class_learning_insights(
    state: &AppState,
    classroom: &Classroom,
) -> AppResult<crate::classroom_insights_engine::ClassroomLearningInsightsReport> {
    let db = state.db.get().await?;
    let class_id = &classroom.id;

    let mut students = Vec::new();
    if !classroom.student_ids.is_empty() {
        let mut u_cur = db
            .col::<User>("users")
            .find(doc! { "id": { "$in": &classroom.student_ids } })
            .await?;
        while let Some(u) = u_cur.try_next().await? {
            students.push(u);
            if students.len() >= 500 {
                break;
            }
        }
    }

    let mut a_cur = db
        .col::<crate::models_v25::ClassAssignment>("class_assignments")
        .find(doc! { "class_id": class_id })
        .await?;
    let mut assignments = Vec::new();
    let mut exam_ids = Vec::new();
    while let Some(a) = a_cur.try_next().await? {
        if let Some(ref eid) = a.exam_id {
            exam_ids.push(eid.clone());
        }
        assignments.push(a);
        if assignments.len() >= 200 {
            break;
        }
    }

    let mut cs_cur = db
        .col::<crate::models_v25::ClassSubmission>("class_submissions")
        .find(doc! { "class_id": class_id })
        .await?;
    let mut class_submissions = Vec::new();
    while let Some(cs) = cs_cur.try_next().await? {
        class_submissions.push(cs);
        if class_submissions.len() >= 5_000 {
            break;
        }
    }

    let mut exam_submissions = Vec::new();
    if !exam_ids.is_empty() && !classroom.student_ids.is_empty() {
        let mut es_cur = db
            .col::<Submission>("submissions")
            .find(doc! {
                "exam_id": { "$in": &exam_ids },
                "student_id": { "$in": &classroom.student_ids },
            })
            .await?;
        while let Some(es) = es_cur.try_next().await? {
            exam_submissions.push(es);
            if exam_submissions.len() >= 5_000 {
                break;
            }
        }
    }

    let mut p_cur = db
        .col::<crate::models_v25::ClassPost>("class_posts")
        .find(doc! { "class_id": class_id, "require_ack": true })
        .await?;
    let mut posts = Vec::new();
    while let Some(p) = p_cur.try_next().await? {
        posts.push(p);
        if posts.len() >= 100 {
            break;
        }
    }

    Ok(
        crate::classroom_insights_engine::compute_classroom_learning_insights(
            classroom,
            &students,
            &assignments,
            &class_submissions,
            &exam_submissions,
            &posts,
        ),
    )
}

/// `GET /api/classes/{id}/learning-insights` (Classroom Cohort Learning Insights & Early Warning)
pub async fn get_class_learning_insights(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(class_id): Path<String>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let classroom = db
        .col::<Classroom>("classes")
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;

    if !can_manage_class(&classroom, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_CLASS_INSIGHTS",
            "Chỉ giáo viên phụ trách lớp hoặc quản trị viên mới xem được phân tích tiến độ lớp học.",
        ));
    }

    let report = load_class_learning_insights(&state, &classroom).await?;
    Ok(json_response_with_etag(
        &headers,
        &report,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

#[derive(Debug, Deserialize)]
pub struct StarterBlueprintQuery {
    #[serde(default)]
    pub subject: Option<String>,
    #[serde(default)]
    pub grade: Option<String>,
    #[serde(default = "default_blueprint_duration")]
    pub duration: u32,
}

fn default_blueprint_duration() -> u32 {
    45
}

/// `GET /api/exams/starter-blueprint` (9-Subject GDPT 2018 10.00-point Starter Blueprint & Sample Questions)
pub async fn get_starter_exam_blueprint(
    headers: HeaderMap,
    Query(q): Query<StarterBlueprintQuery>,
) -> AppResult<Response> {
    let subject = q.subject.as_deref().unwrap_or("Toán học");
    let grade = q.grade.as_deref().unwrap_or("12");
    let bp =
        crate::exam_template_generator::build_starter_exam_blueprint(subject, grade, q.duration);
    Ok(json_response_with_etag(
        &headers,
        &bp,
        CachePolicy::PUBLIC_CATALOG,
        None,
    ))
}

/// `GET /api/exams/{id}/integrity-report` (Timing Forensics, Rapid-Response & Pairwise Concordance Review)
pub async fn get_exam_integrity_report(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(exam_id): Path<String>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let exam = db
        .col::<Exam>("exams")
        .find_one(doc! { "id": &exam_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề thi."))?;

    if !can_manage_exam(&exam, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_EXAM_INTEGRITY",
            "Chỉ giáo viên phụ trách đề hoặc quản trị viên mới xem được báo cáo giám sát phòng thi.",
        ));
    }

    let mut sub_cur = db
        .col::<Submission>("submissions")
        .find(doc! { "exam_id": &exam_id })
        .await?;
    let mut submissions = Vec::new();
    let mut attempt_ids = Vec::new();
    while let Some(sub) = sub_cur.try_next().await? {
        if let Some(ref aid) = sub.attempt_id {
            attempt_ids.push(aid.clone());
        }
        submissions.push(sub);
        if submissions.len() >= 5_000 {
            break;
        }
    }

    let log_filter = if attempt_ids.is_empty() {
        doc! { "exam_id": &exam_id }
    } else {
        doc! {
            "$or": [
                { "exam_id": &exam_id },
                { "attempt_id": { "$in": &attempt_ids } },
            ]
        }
    };
    let mut cheat_logs = Vec::new();
    if let Ok(mut log_cur) = db
        .col::<CheatLogEntry>("cheat_logs")
        .find(log_filter)
        .await
    {
        while let Ok(Some(entry)) = log_cur.try_next().await {
            cheat_logs.push(entry);
            if cheat_logs.len() >= 5_000 {
                break;
            }
        }
    }

    let report =
        crate::proctor_integrity_engine::analyze_exam_integrity(&exam, &submissions, &cheat_logs);
    Ok(json_response_with_etag(
        &headers,
        &report,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

#[derive(Debug, Deserialize)]
pub struct ClassSummarySheetQuery {
    #[serde(default)]
    pub include_slips: bool,
}

/// `GET /api/classes/{id}/summary-sheet.html` (Print-Ready A4 Class Academic Summary & Parent-Teacher Progress Slips)
pub async fn get_class_summary_sheet_html(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(class_id): Path<String>,
    Query(q): Query<ClassSummarySheetQuery>,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let classroom = db
        .col::<Classroom>("classes")
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;

    if !can_manage_class(&classroom, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN_CLASS_SUMMARY_SHEET",
            "Chỉ giáo viên phụ trách lớp hoặc quản trị viên mới xuất được phiếu tổng hợp lớp.",
        ));
    }

    let report = load_class_learning_insights(&state, &classroom).await?;
    let date_vi = chrono::Utc::now()
        .checked_add_signed(chrono::Duration::hours(7))
        .unwrap_or_else(chrono::Utc::now)
        .format("%d/%m/%Y")
        .to_string();
    let html = crate::school_report_html::render_class_summary_sheet_html(
        &report,
        &classroom.teacher_name,
        &classroom.subject,
        &classroom.school_year,
        &date_vi,
        q.include_slips,
    );
    let slug = sanitize_download_slug(&classroom.name, "phieu-tong-hop-lop");
    let disposition = format!("inline; filename=\"{}-tong-hop.html\"", slug);

    let mut resp = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(header::CACHE_CONTROL, "private, no-store")
        .body(Body::from(html))
        .map_err(|_| AppError::internal("Không thể khởi tạo phiếu tổng hợp học tập lớp."))?;

    if let Ok(hv) = HeaderValue::from_str(&disposition) {
        resp.headers_mut().insert(header::CONTENT_DISPOSITION, hv);
    }
    Ok(resp)
}

#[derive(Debug, Deserialize)]
pub struct KnowledgeGraphQuery {
    #[serde(default)]
    pub subject: Option<String>,
    #[serde(default)]
    pub weak_topics: Option<String>,
    #[serde(default)]
    pub grade: Option<u8>,
    #[serde(default = "default_daily_minutes")]
    pub daily_minutes: u16,
}

fn default_daily_minutes() -> u16 {
    45
}

/// `GET /api/learning/knowledge-graph` (9-Subject GDPT 2018 Prerequisite DAG & Remediation Path Resolver)
pub async fn get_curriculum_knowledge_graph(
    headers: HeaderMap,
    Query(q): Query<KnowledgeGraphQuery>,
) -> AppResult<Response> {
    let subject = q.subject.as_deref().unwrap_or("Toán học");
    let weak_topics: Vec<String> = q
        .weak_topics
        .as_deref()
        .unwrap_or("")
        .split([',', ';', '|'])
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .take(24)
        .collect();
    let report = crate::curriculum_knowledge_graph::build_curriculum_knowledge_graph(
        subject,
        &weak_topics,
        q.grade,
        q.daily_minutes,
    );
    Ok(json_response_with_etag(
        &headers,
        &report,
        CachePolicy::PUBLIC_CATALOG,
        None,
    ))
}
