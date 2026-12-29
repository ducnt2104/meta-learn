use crate::db_collections::ConsolidatedDbExt;
use crate::access::can_teacher_manage_student;
use crate::auth::{
    generate_share_code_8_12, hash_password, normalize_custom_code, normalize_email,
    normalize_username, AuthUser,
};
use crate::error::{AppError, AppResult};
use crate::models::{
    default_medium, now_iso, ClassAssignment, ClassPost, ClassSubmission, Classroom,
    QuestionBankItem, Role, Submission, User, UserPublic,
};
use crate::pagination::PageResponse;
use crate::routes::admin::{BulkUserError, BulkUsersResponse};
use crate::routes::classroom::can_manage_class;
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::response::{IntoResponse, Response};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Deserialize)]
pub struct CreateClassRequest {
    pub name: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub grade: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub school_year: Option<String>,
    #[serde(default)]
    pub is_public: bool,
    #[serde(default)]
    pub join_mode: Option<crate::models::ClassJoinMode>,
    #[serde(default)]
    pub custom_slug: Option<String>,
    #[serde(default)]
    pub join_code: Option<String>,
    #[serde(default)]
    pub cover_image: Option<String>,
    #[serde(default)]
    pub theme_color: Option<String>,
    #[serde(default)]
    pub show_leaderboard: Option<bool>,
}

#[derive(Deserialize)]
pub struct UpdateClassRequest {
    pub name: Option<String>,
    pub subject: Option<String>,
    pub grade: Option<String>,
    pub description: Option<String>,
    pub school_year: Option<String>,
    pub is_public: Option<bool>,
    pub join_mode: Option<crate::models::ClassJoinMode>,
    pub custom_slug: Option<String>,
    pub join_code: Option<String>,
    pub cover_image: Option<String>,
    pub theme_color: Option<String>,
    pub show_leaderboard: Option<bool>,
}

#[derive(Deserialize)]
pub struct JoinClassRequest {
    pub join_code: String,
}

#[derive(Deserialize)]
pub struct ResetStudentPasswordRequest {
    pub new_password: String,
}

#[derive(Serialize)]
pub struct ClassDetailResponse {
    #[serde(flatten)]
    pub classroom: Classroom,
    pub student_count: usize,
    pub students: Vec<UserPublic>,
}

pub async fn list_classes(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<Classroom>>> {
    let db = state.db.get().await?;
    let col = db.col::<Classroom>("classes");
    let filter = match auth.user.role {
        Role::SuperAdmin | Role::Admin => doc! { "is_disbanded": { "$ne": true } },
        Role::Moderator | Role::Teacher => doc! {
            "is_disbanded": { "$ne": true },
            "$or": [{ "teacher_id": &auth.user.id }, { "co_teacher_ids": &auth.user.id }]
        },
        Role::Student => doc! {
            "is_disbanded": { "$ne": true },
            "student_ids": &auth.user.id
        },
    };
    let list = col
        .find(filter)
        .sort(doc! { "created_at": -1 })
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    Ok(Json(list))
}

pub async fn create_class(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateClassRequest>,
) -> AppResult<Json<Classroom>> {
    auth.require_teacher_or_admin()?;
    let name = req.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::bad_request("Vui lòng nhập tên lớp học."));
    }

    let db = state.db.get().await?;
    let col = db.col::<Classroom>("classes");

    let custom_raw = req
        .custom_slug
        .as_deref()
        .or(req.join_code.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let (join_code, join_code_normalized, custom_slug) = if let Some(raw_code) = custom_raw {
        let normalized = normalize_custom_code(raw_code)
            .map_err(|msg| AppError::validation("INVALID_CLASS_CODE", msg))?;
        let clash = col
            .find_one(doc! {
                "$or": [
                    { "join_code_normalized": &normalized },
                    { "join_code": normalized.to_ascii_uppercase() },
                    { "custom_slug": &normalized }
                ]
            })
            .await?;
        if clash.is_some() {
            return Err(AppError::conflict(format!(
                "Mã lớp '{normalized}' đã tồn tại. Vui lòng chọn mã khác."
            )));
        }
        (normalized.clone(), Some(normalized.clone()), Some(normalized))
    } else {
        let auto_code = unique_join_code(&col).await?;
        let norm = auto_code.to_ascii_lowercase();
        (auto_code, Some(norm), None)
    };

    let now = now_iso();
    let classroom = Classroom {
        id: Uuid::new_v4().to_string(),
        name,
        subject: req.subject.trim().to_string(),
        grade: req.grade.trim().to_string(),
        description: req.description.trim().to_string(),
        teacher_id: auth.user.id.clone(),
        teacher_name: auth.user.full_name.clone(),
        join_code,
        join_code_normalized,
        custom_slug,
        cover_image: req.cover_image.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        theme_color: req.theme_color.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        show_leaderboard: req.show_leaderboard.unwrap_or(true),
        student_ids: vec![],
        school_year: req.school_year.unwrap_or_default().trim().to_string(),
        join_mode: req.join_mode.unwrap_or(crate::models::ClassJoinMode::AutoJoin),
        co_teacher_ids: vec![],
        pending_student_ids: vec![],
        banned_student_ids: vec![],
        is_public: req.is_public,
        is_disbanded: false,
        disbanded_at: None,
        created_at: now.clone(),
        updated_at: now,
    };
    col.insert_one(&classroom).await?;
    state.cache.invalidate_public_classes().await;
    Ok(Json(classroom))
}

pub(crate) async fn unique_join_code(col: &crate::db_collections::ScopedCol<Classroom>) -> AppResult<String> {
    for _ in 0..16 {
        let code = generate_share_code_8_12(10);
        let norm = code.to_ascii_lowercase();
        if col
            .find_one(doc! {
                "$or": [
                    { "join_code": &code },
                    { "join_code_normalized": &norm }
                ]
            })
            .await?
            .is_none()
        {
            return Ok(code);
        }
    }
    Err(AppError::internal("Không thể sinh mã lớp duy nhất."))
}

pub async fn get_class(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<ClassDetailResponse>> {
    let db = state.db.get().await?;
    let classroom = db
        .col::<Classroom>("classes")
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;

    let is_owner = can_manage_class(&classroom, &auth.user);
    let is_admin = auth.user.role == Role::Admin;
    let is_enrolled = classroom.student_ids.iter().any(|s| s == &auth.user.id);
    if !is_owner && !is_admin && !is_enrolled {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không có quyền truy cập lớp học này."));
    }

    let student_count = classroom.student_ids.len();
    let students = if (is_owner || is_admin) && !classroom.student_ids.is_empty() {
        db.col::<User>("users")
            .find(doc! { "id": { "$in": &classroom.student_ids } })
            .await?
            .try_collect::<Vec<User>>()
            .await?
            .into_iter()
            .map(UserPublic::from)
            .collect()
    } else {
        vec![]
    };

    Ok(Json(ClassDetailResponse {
        classroom,
        student_count,
        students,
    }))
}

pub async fn update_class(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<UpdateClassRequest>,
) -> AppResult<Json<Classroom>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let col = db.col::<Classroom>("classes");
    let existing = col
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;

    if !can_manage_class(&existing, &auth.user) {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không sở hữu lớp học này."));
    }
    if existing.is_disbanded {
        return Err(AppError::gone(
            "CLASS_DISBANDED",
            "Lớp học này đã giải tán.",
        ));
    }

    let mut set_doc = doc! { "updated_at": now_iso() };
    if let Some(name) = req.name {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            set_doc.insert("name", trimmed);
        }
    }
    if let Some(subject) = req.subject {
        set_doc.insert("subject", subject.trim());
    }
    if let Some(grade) = req.grade {
        set_doc.insert("grade", grade.trim());
    }
    if let Some(description) = req.description {
        set_doc.insert("description", description.trim());
    }
    if let Some(sy) = req.school_year {
        set_doc.insert("school_year", sy.trim());
    }
    if let Some(is_pub) = req.is_public {
        set_doc.insert("is_public", is_pub);
    }
    if let Some(jm) = req.join_mode {
        if let Ok(b) = mongodb::bson::to_bson(&jm) {
            set_doc.insert("join_mode", b);
        }
    }
    if let Some(cover) = req.cover_image {
        let trimmed = cover.trim();
        if trimmed.is_empty() {
            set_doc.insert("cover_image", mongodb::bson::Bson::Null);
        } else {
            set_doc.insert("cover_image", trimmed);
        }
    }
    if let Some(color) = req.theme_color {
        let trimmed = color.trim();
        if trimmed.is_empty() {
            set_doc.insert("theme_color", mongodb::bson::Bson::Null);
        } else {
            set_doc.insert("theme_color", trimmed);
        }
    }
    if let Some(show_lb) = req.show_leaderboard {
        set_doc.insert("show_leaderboard", show_lb);
    }
    if let Some(raw_slug) = req.custom_slug.or(req.join_code) {
        let trimmed = raw_slug.trim();
        if !trimmed.is_empty() {
            let normalized = normalize_custom_code(trimmed)
                .map_err(|msg| AppError::validation("INVALID_CLASS_CODE", msg))?;
            let clash = col
                .find_one(doc! {
                    "id": { "$ne": &id },
                    "$or": [
                        { "join_code_normalized": &normalized },
                        { "join_code": normalized.to_ascii_uppercase() },
                        { "join_code": &normalized },
                        { "custom_slug": &normalized }
                    ]
                })
                .await?;
            if clash.is_some() {
                return Err(AppError::conflict(format!(
                    "Mã lớp '{normalized}' đã được lớp khác sử dụng."
                )));
            }
            set_doc.insert("join_code", &normalized);
            set_doc.insert("join_code_normalized", &normalized);
            set_doc.insert("custom_slug", &normalized);
        }
    }

    col.update_one(doc! { "id": &id }, doc! { "$set": set_doc }).await?;
    let updated = col
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
    Ok(Json(updated))
}

pub async fn delete_class(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let col = db.col::<Classroom>("classes");
    let existing = col
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
    if existing.teacher_id != auth.user.id && auth.user.role != Role::Admin {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không sở hữu lớp học này."));
    }
    col.delete_one(doc! { "id": &id }).await?;
    // Cascade cleanup orphaned classroom posts, assignments, and student submissions
    let _ = db
        .col::<ClassPost>("class_posts")
        .delete_many(doc! { "class_id": &id })
        .await;
    let _ = db
        .col::<ClassAssignment>("class_assignments")
        .delete_many(doc! { "class_id": &id })
        .await;
    let _ = db
        .col::<ClassSubmission>("class_submissions")
        .delete_many(doc! { "class_id": &id })
        .await;
    state.cache.invalidate_public_classes().await;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn join_class(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<JoinClassRequest>,
) -> AppResult<Json<Classroom>> {
    let raw = req.join_code.trim();
    if raw.is_empty() {
        return Err(AppError::bad_request("Vui lòng nhập mã lớp hoặc đường dẫn lớp học."));
    }
    let upper = raw.to_ascii_uppercase();
    let norm = normalize_custom_code(raw).unwrap_or_else(|_| raw.to_ascii_lowercase());
    let db = state.db.get().await?;
    let col = db.col::<Classroom>("classes");
    let existing = col
        .find_one(doc! {
            "$or": [
                { "join_code_normalized": &norm },
                { "join_code": &upper },
                { "join_code": raw },
                { "custom_slug": &norm }
            ]
        })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học với mã này."))?;

    if existing.is_disbanded {
        return Err(AppError::gone(
            "CLASS_DISBANDED",
            "Lớp học này đã giải tán và không còn nhận thành viên mới.",
        ));
    }

    if existing.banned_student_ids.iter().any(|id| id == &auth.user.id) {
        return Err(AppError::forbidden(
            "CLASS_BANNED",
            "Bạn đã bị khóa quyền tham gia lớp học này.",
        ));
    }

    if existing.join_mode == crate::models::ClassJoinMode::InviteOnly
        && !existing.student_ids.iter().any(|id| id == &auth.user.id)
        && existing.teacher_id != auth.user.id
        && !existing.co_teacher_ids.iter().any(|id| id == &auth.user.id)
    {
        return Err(AppError::forbidden(
            "INVITE_ONLY",
            "Lớp học này chỉ nhận học sinh theo lời mời trực tiếp từ giáo viên.",
        ));
    }

    if existing.join_mode == crate::models::ClassJoinMode::ApprovalRequired
        && !existing.student_ids.iter().any(|id| id == &auth.user.id)
        && existing.teacher_id != auth.user.id
        && !existing.co_teacher_ids.iter().any(|id| id == &auth.user.id)
    {
        let now = now_iso();
        let now_ms = chrono::Utc::now().timestamp_millis();
        col.update_one(
            doc! { "id": &existing.id },
            doc! {
                "$addToSet": { "pending_student_ids": &auth.user.id },
                "$set": { "updated_at": &now }
            },
        )
        .await?;

        // Sync PENDING_APPROVAL into unified membership_requests collection if not already open
        let req_col = db.col::<crate::models_v3::MembershipRequestDoc>("membership_requests");
        let existing_req = req_col
            .find_one(doc! {
                "target_kind": "CLASS",
                "target_id": &existing.id,
                "user_id": &auth.user.id,
                "status": "PENDING_APPROVAL",
                "expires_at_ms": { "$gt": now_ms },
            })
            .await?;
        if existing_req.is_none() {
            let mreq = crate::models_v3::MembershipRequestDoc {
                id: Uuid::new_v4().to_string(),
                target_kind: "CLASS".to_string(),
                target_id: existing.id.clone(),
                target_name: existing.name.clone(),
                inviter_id: auth.user.id.clone(),
                inviter_name: auth.user.full_name.clone(),
                user_id: auth.user.id.clone(),
                user_name: auth.user.full_name.clone(),
                direction: "REQUEST".to_string(),
                status: "PENDING_APPROVAL".to_string(),
                message: None,
                decided_by: None,
                created_at: now.clone(),
                updated_at: now.clone(),
                created_at_ms: now_ms,
                updated_at_ms: now_ms,
                expires_at_ms: now_ms + crate::routes::community::REQUEST_TTL_MS,
            };
            let _ = req_col.insert_one(&mreq).await;
            let mut mgrs = vec![existing.teacher_id.clone()];
            mgrs.extend(existing.co_teacher_ids.clone());
            state.realtime.push_users(
                &mgrs,
                crate::realtime::RealtimeEvent::new(
                    "community:request_created",
                    None,
                    serde_json::json!({ "request": mreq }),
                ),
            );
        }

        crate::routes::classroom::push_notifications(
            &db,
            std::slice::from_ref(&existing.teacher_id),
            crate::models::NotificationKind::ClassJoinRequest,
            &format!("Yêu cầu tham gia lớp {}", existing.name),
            &format!("{} đã gửi yêu cầu tham gia lớp bằng mã {}.", auth.user.full_name, existing.join_code),
            Some(format!("/classes/{}", existing.id)),
        )
        .await;
        let updated = col
            .find_one(doc! { "id": &existing.id })
            .await?
            .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
        return Ok(Json(updated));
    }

    col.update_one(
        doc! { "id": &existing.id },
        doc! {
            "$addToSet": { "student_ids": &auth.user.id },
            "$set": { "updated_at": now_iso() }
        },
    )
    .await?;
    state.cache.invalidate_public_classes().await;

    let updated = col
        .find_one(doc! { "id": &existing.id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
    Ok(Json(updated))
}

pub async fn remove_student(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((class_id, student_id)): Path<(String, String)>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let col = db.col::<Classroom>("classes");
    let existing = col
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
    if !can_manage_class(&existing, &auth.user) {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không sở hữu lớp học này."));
    }
    if existing.is_disbanded {
        return Err(AppError::gone(
            "CLASS_DISBANDED",
            "Lớp học này đã giải tán.",
        ));
    }
    col.update_one(
        doc! { "id": &class_id },
        doc! {
            "$pull": { "student_ids": &student_id },
            "$set": { "updated_at": now_iso() }
        },
    )
    .await?;
    state.cache.invalidate_public_classes().await;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn reset_student_password(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((class_id, student_id)): Path<(String, String)>,
    Json(req): Json<ResetStudentPasswordRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    if req.new_password.len() < 6 {
        return Err(AppError::bad_request("Mật khẩu mới phải từ 6 ký tự."));
    }
    let db = state.db.get().await?;
    let classroom = db
        .col::<Classroom>("classes")
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;

    if !can_manage_class(&classroom, &auth.user) {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không sở hữu lớp học này."));
    }
    if !classroom.student_ids.iter().any(|s| s == &student_id) {
        return Err(AppError::not_found("Học sinh không thuộc lớp học này."));
    }

    let users = db.col::<User>("users");
    let student = users
        .find_one(doc! { "id": &student_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tài khoản học sinh."))?;
    if student.role != Role::Student {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Giáo viên chỉ được đặt lại mật khẩu cho tài khoản học sinh (STUDENT).",
        ));
    }

    users
        .update_one(
            doc! { "id": &student_id },
            doc! { "$set": { "password_hash": hash_password(&req.new_password)?, "updated_at": now_iso() } },
        )
        .await?;
    state.cache.invalidate_user(&student_id).await;

    Ok(Json(serde_json::json!({ "ok": true, "message": "Đã đặt lại mật khẩu học sinh." })))
}

// =========================================================================
// QUESTION BANK CRUD
// =========================================================================

#[derive(Deserialize)]
pub struct QuestionBankQuery {
    pub subject: Option<String>,
    pub topic_tag: Option<String>,
    pub difficulty: Option<String>,
    pub search: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Deserialize)]
pub struct CreateBankItemRequest {
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub grade: String,
    pub content: String,
    pub options: Vec<String>,
    pub correct_index: usize,
    #[serde(default)]
    pub explanation: String,
    #[serde(default)]
    pub topic_tag: String,
    #[serde(default = "default_medium")]
    pub difficulty: String,
    pub image_url: Option<String>,
}

#[derive(Deserialize)]
pub struct UpdateBankItemRequest {
    pub subject: Option<String>,
    pub grade: Option<String>,
    pub content: Option<String>,
    pub options: Option<Vec<String>>,
    pub correct_index: Option<usize>,
    pub explanation: Option<String>,
    pub topic_tag: Option<String>,
    pub difficulty: Option<String>,
    pub image_url: Option<String>,
}

pub async fn list_question_bank(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<QuestionBankQuery>,
) -> AppResult<Response> {
    // Both TEACHER & STUDENT can list their own question bank items; ADMIN sees all.
    let db = state.db.get().await?;
    let mut filter = if auth.user.role == Role::Admin {
        doc! {}
    } else {
        doc! { "teacher_id": &auth.user.id }
    };
    if let Some(subject) = q.subject.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        filter.insert("subject", subject);
    }
    if let Some(topic) = q.topic_tag.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        filter.insert("topic_tag", topic);
    }
    if let Some(diff) = q.difficulty.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        filter.insert("difficulty", diff);
    }
    if let Some(search) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let escaped = regex::escape(search);
        filter.insert("content", doc! { "$regex": escaped, "$options": "i" });
    }

    let col = db.col::<QuestionBankItem>("question_bank");
    if q.page.is_some() || q.limit.is_some() {
        let page = q.page.unwrap_or(1).max(1);
        let limit = q.limit.unwrap_or(50).clamp(1, 200);
        let skip = page.saturating_sub(1).saturating_mul(limit);
        let total = col.count_documents(filter.clone()).await?;
        let items = col
            .find(filter)
            .sort(doc! { "created_at": -1, "id": -1 })
            .skip(skip)
            .limit(limit as i64)
            .await?
            .try_collect::<Vec<_>>()
            .await?;
        return Ok(Json(PageResponse::new(items, page, limit, total)).into_response());
    }

    let items = col
        .find(filter)
        .sort(doc! { "created_at": -1, "id": -1 })
        .limit(500)
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    Ok(Json(items).into_response())
}

pub async fn create_question_bank_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateBankItemRequest>,
) -> AppResult<Json<QuestionBankItem>> {
    // Both TEACHER & STUDENT can add questions to their own bank.
    if req.content.trim().is_empty() {
        return Err(AppError::bad_request("Nội dung câu hỏi không được để trống."));
    }
    if req.options.len() < 2 || req.correct_index >= req.options.len() {
        return Err(AppError::bad_request("Câu hỏi cần ít nhất 2 phương án và chỉ số đáp án đúng hợp lệ."));
    }
    let now = now_iso();
    let diff = normalize_difficulty(&req.difficulty);
    let item = QuestionBankItem {
        id: Uuid::new_v4().to_string(),
        bank_id: None,
        teacher_id: auth.user.id.clone(),
        subject: req.subject.trim().to_string(),
        grade: req.grade.trim().to_string(),
        chapter: String::new(),
        tags: Vec::new(),
        visibility: crate::models::Visibility::Private,
        content: req.content.trim().to_string(),
        options: req.options,
        correct_index: req.correct_index,
        explanation: req.explanation.trim().to_string(),
        topic_tag: req.topic_tag.trim().to_string(),
        cognitive_level: crate::models::CognitiveLevel::from_difficulty(&diff),
        difficulty: diff,
        image_url: req.image_url,
        media_urls: Vec::new(),
        passage_id: None,
        question_type: crate::models::QuestionType::McqSingle,
        section: crate::models::ExamSection::PartI,
        points_centi: Some(25),
        scoring_rule: None,
        pinned_option_indices: Vec::new(),
        true_false_items: Vec::new(),
        accepted_answers: Vec::new(),
        numeric_tolerance: None,
        unit: None,
        sample_answer: None,
        rubric_criteria: Vec::new(),
        rounding_step_centi: None,
        allow_essay_images: false,
        hint: String::new(),
        mermaid_diagram: None,
        interactive_graph: None,
        media_blocks: Vec::new(),
        explanation_media_blocks: Vec::new(),
        created_at: now.clone(),
        updated_at: now,
    };
    let db = state.db.get().await?;
    db.col::<QuestionBankItem>("question_bank")
        .insert_one(&item)
        .await?;
    Ok(Json(item))
}

pub async fn update_question_bank_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<UpdateBankItemRequest>,
) -> AppResult<Json<QuestionBankItem>> {
    // Ownership checked below (TEACHER/STUDENT can only edit their own items; ADMIN can edit all).
    let db = state.db.get().await?;
    let col = db.col::<QuestionBankItem>("question_bank");
    let existing = col
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy câu hỏi."))?;
    if existing.teacher_id != auth.user.id && auth.user.role != Role::Admin {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không có quyền sửa câu hỏi này."));
    }

    let mut set_doc = doc! { "updated_at": now_iso() };
    if let Some(v) = req.subject {
        set_doc.insert("subject", v.trim());
    }
    if let Some(v) = req.grade {
        set_doc.insert("grade", v.trim());
    }
    if let Some(v) = req.content {
        if !v.trim().is_empty() {
            set_doc.insert("content", v.trim());
        }
    }
    let next_opts_len = if let Some(opts) = &req.options {
        if opts.len() < 2 {
            return Err(AppError::bad_request("Cần ít nhất 2 phương án trả lời."));
        }
        set_doc.insert("options", opts);
        opts.len()
    } else {
        existing.options.len()
    };
    let effective_correct = req.correct_index.unwrap_or(existing.correct_index);
    if effective_correct >= next_opts_len {
        return Err(AppError::bad_request(
            "Chỉ số đáp án đúng vượt quá số phương án.",
        ));
    }
    if let Some(ci) = req.correct_index {
        set_doc.insert("correct_index", ci as i64);
    }
    if let Some(v) = req.explanation {
        set_doc.insert("explanation", v.trim());
    }
    if let Some(v) = req.topic_tag {
        set_doc.insert("topic_tag", v.trim());
    }
    if let Some(v) = req.difficulty {
        set_doc.insert("difficulty", normalize_difficulty(&v));
    }
    if let Some(v) = req.image_url {
        set_doc.insert("image_url", v);
    }

    col.update_one(doc! { "id": &id }, doc! { "$set": set_doc }).await?;
    let updated = col
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy câu hỏi."))?;
    Ok(Json(updated))
}

pub async fn delete_question_bank_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    // Ownership checked below.
    let db = state.db.get().await?;
    let col = db.col::<QuestionBankItem>("question_bank");
    let existing = col
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy câu hỏi."))?;
    if existing.teacher_id != auth.user.id && auth.user.role != Role::Admin {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không có quyền xóa câu hỏi này."));
    }
    col.delete_one(doc! { "id": &id }).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

fn normalize_difficulty(s: &str) -> String {
    match s.trim().to_ascii_lowercase().as_str() {
        "easy" | "dễ" | "de" | "nhận biết" => "easy".to_string(),
        "hard" | "khó" | "kho" | "vận dụng cao" => "hard".to_string(),
        _ => "medium".to_string(),
    }
}

// =========================================================================
// SCOPED TEACHER CONSOLE (ADMIN-LIKE FEATURES STRICTLY FOR OWN CLASSES/EXAMS)
// =========================================================================

#[derive(Serialize)]
pub struct TeacherStatsResponse {
    pub total_classes: usize,
    pub total_students: usize,
    pub active_students: usize,
    pub total_exams: u64,
    pub total_submissions: u64,
    pub total_bank_questions: u64,
}

#[derive(Serialize)]
pub struct TeacherStudentRow {
    #[serde(flatten)]
    pub user: UserPublic,
    pub class_ids: Vec<String>,
    pub class_names: Vec<String>,
}

#[derive(Deserialize)]
pub struct ListTeacherStudentsQuery {
    pub class_id: Option<String>,
    pub is_active: Option<bool>,
    pub search: Option<String>,
}

#[derive(Deserialize)]
pub struct TeacherCreateStudentRequest {
    pub username: String,
    #[serde(default)]
    pub email: String,
    pub full_name: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct TeacherBulkStudentItem {
    pub username: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub full_name: String,
    #[serde(default)]
    pub password: String,
}

#[derive(Deserialize)]
pub struct TeacherBulkStudentsRequest {
    pub students: Vec<TeacherBulkStudentItem>,
}

#[derive(Deserialize)]
pub struct TeacherUpdateStudentRequest {
    pub full_name: Option<String>,
    pub email: Option<String>,
    pub is_active: Option<bool>,
}

async fn load_managed_classes(db: &mongodb::Database, actor: &User) -> AppResult<Vec<Classroom>> {
    let filter = match actor.role {
        Role::SuperAdmin | Role::Admin => doc! {},
        Role::Moderator | Role::Teacher => {
            doc! { "$or": [{ "teacher_id": &actor.id }, { "co_teacher_ids": &actor.id }] }
        }
        Role::Student => {
            return Err(AppError::forbidden(
                "TEACHER_REQUIRED",
                "Chỉ giáo viên hoặc quản trị viên mới có quyền truy cập mục này.",
            ))
        }
    };
    let classes = db
        .col::<Classroom>("classes")
        .find(filter)
        .sort(doc! { "created_at": -1 })
        .await?
        .try_collect::<Vec<_>>()
        .await?;
    Ok(classes)
}

fn bson_count_u64(doc: &mongodb::bson::Document, key: &str) -> u64 {
    match doc.get(key) {
        Some(mongodb::bson::Bson::Int64(v)) => (*v).max(0) as u64,
        Some(mongodb::bson::Bson::Int32(v)) => (*v).max(0) as u64,
        Some(mongodb::bson::Bson::Double(v)) => (*v).max(0.0) as u64,
        _ => 0,
    }
}

async fn compute_teacher_stats_single_rtt(
    db: &mongodb::Database,
    teacher_id: &str,
    is_admin: bool,
) -> AppResult<TeacherStatsResponse> {
    use crate::cpu_guard::measure_db;
    use mongodb::bson::Document;

    // Branch A: Single `$facet` + `$lookup` pipeline on `classes` -> `users` (1 RTT!)
    // Computes `total_classes`, `total_students`, and `active_students` in ONE MongoDB round-trip.
    let class_match = if is_admin {
        doc! { "doc_kind": "classroom" }
    } else {
        doc! {
            "doc_kind": "classroom",
            "$or": [{ "teacher_id": teacher_id }, { "co_teacher_ids": teacher_id }]
        }
    };
    let class_pipeline = vec![
        doc! { "$match": class_match },
        doc! {
            "$facet": {
                "class_count": [
                    { "$count": "c" }
                ],
                "students": [
                    { "$project": { "student_ids": { "$ifNull": ["$student_ids", []] } } },
                    { "$unwind": "$student_ids" },
                    { "$group": { "_id": "$student_ids" } },
                    {
                        "$lookup": {
                            "from": "users",
                            "let": { "sid": "$_id" },
                            "pipeline": [
                                {
                                    "$match": {
                                        "$expr": {
                                            "$and": [
                                                { "$eq": ["$doc_kind", "user"] },
                                                { "$eq": ["$id", "$$sid"] },
                                                { "$eq": ["$role", "STUDENT"] }
                                            ]
                                        }
                                    }
                                },
                                { "$project": { "_id": 0, "is_active": 1 } }
                            ],
                            "as": "u"
                        }
                    },
                    { "$unwind": "$u" },
                    {
                        "$group": {
                            "_id": null,
                            "total": { "$sum": 1 },
                            "active": {
                                "$sum": { "$cond": [{ "$eq": ["$u.is_active", true] }, 1, 0] }
                            }
                        }
                    }
                ]
            }
        },
    ];

    // Branch B: Single `$facet` pipeline on physical `exams` collection (1 RTT!)
    // Combines `total_exams`, `total_submissions` (via `$lookup` into `exam_attempts` for teachers),
    // AND `total_bank_questions` (`doc_kind: "bank_item"`) into ONE MongoDB aggregation!
    let exams_root_match = if is_admin {
        doc! { "doc_kind": { "$in": ["exam", "bank_item"] } }
    } else {
        doc! {
            "$or": [
                { "doc_kind": "exam", "creator_id": teacher_id, "deleted_at": null },
                { "doc_kind": "bank_item", "teacher_id": teacher_id }
            ]
        }
    };
    let exam_facet_stages = if is_admin {
        vec![
            doc! { "$match": { "doc_kind": "exam", "deleted_at": null } },
            doc! { "$count": "total_exams" },
        ]
    } else {
        vec![
            doc! { "$match": { "doc_kind": "exam", "creator_id": teacher_id, "deleted_at": null } },
            doc! { "$project": { "_id": 0, "id": 1 } },
            doc! {
                "$lookup": {
                    "from": "exam_attempts",
                    "let": { "eid": "$id" },
                    "pipeline": [
                        {
                            "$match": {
                                "$expr": {
                                    "$and": [
                                        { "$eq": ["$doc_kind", "submission"] },
                                        { "$eq": ["$exam_id", "$$eid"] }
                                    ]
                                }
                            }
                        },
                        { "$count": "c" }
                    ],
                    "as": "subs"
                }
            },
            doc! {
                "$group": {
                    "_id": null,
                    "total_exams": { "$sum": 1 },
                    "total_submissions": {
                        "$sum": { "$ifNull": [{ "$arrayElemAt": ["$subs.c", 0] }, 0] }
                    }
                }
            },
        ]
    };
    let bank_facet_stages = if is_admin {
        vec![
            doc! { "$match": { "doc_kind": "bank_item" } },
            doc! { "$count": "c" },
        ]
    } else {
        vec![
            doc! { "$match": { "doc_kind": "bank_item", "teacher_id": teacher_id } },
            doc! { "$count": "c" },
        ]
    };
    let exams_pipeline = vec![
        doc! { "$match": exams_root_match },
        doc! {
            "$facet": {
                "exams": exam_facet_stages,
                "bank": bank_facet_stages,
            }
        },
    ];

    let class_fut = async {
        let cur = measure_db(db.collection::<Document>("classes").aggregate(class_pipeline)).await?;
        let mut docs = cur.try_collect::<Vec<Document>>().await?;
        Ok::<Option<Document>, AppError>(docs.pop())
    };
    let exams_fut = async {
        let cur = measure_db(db.collection::<Document>("exams").aggregate(exams_pipeline)).await?;
        let mut docs = cur.try_collect::<Vec<Document>>().await?;
        Ok::<Option<Document>, AppError>(docs.pop())
    };
    let admin_subs_fut = async {
        if is_admin {
            let cnt = measure_db(db.col::<Submission>("submissions").count_documents(doc! {})).await?;
            Ok::<Option<u64>, AppError>(Some(cnt))
        } else {
            Ok::<Option<u64>, AppError>(None)
        }
    };

    // Execute ALL pipelines concurrently -> 1 MongoDB RTT wall-clock on cold miss!
    let (class_doc, exams_doc, admin_subs_opt) =
        tokio::try_join!(class_fut, exams_fut, admin_subs_fut)?;

    let total_classes = class_doc
        .as_ref()
        .and_then(|d| d.get_array("class_count").ok())
        .and_then(|a| a.first())
        .and_then(|b| b.as_document())
        .map(|d| bson_count_u64(d, "c") as usize)
        .unwrap_or(0);
    let (total_students, active_students) = class_doc
        .as_ref()
        .and_then(|d| d.get_array("students").ok())
        .and_then(|a| a.first())
        .and_then(|b| b.as_document())
        .map(|d| (bson_count_u64(d, "total") as usize, bson_count_u64(d, "active") as usize))
        .unwrap_or((0, 0));

    let exams_row = exams_doc
        .as_ref()
        .and_then(|d| d.get_array("exams").ok())
        .and_then(|a| a.first())
        .and_then(|b| b.as_document());
    let total_exams = exams_row
        .map(|d| bson_count_u64(d, "total_exams"))
        .unwrap_or(0);
    let total_submissions = admin_subs_opt.unwrap_or_else(|| {
        exams_row
            .map(|d| bson_count_u64(d, "total_submissions"))
            .unwrap_or(0)
    });
    let total_bank_questions = exams_doc
        .as_ref()
        .and_then(|d| d.get_array("bank").ok())
        .and_then(|a| a.first())
        .and_then(|b| b.as_document())
        .map(|d| bson_count_u64(d, "c"))
        .unwrap_or(0);

    Ok(TeacherStatsResponse {
        total_classes,
        total_students,
        active_students,
        total_exams,
        total_submissions,
        total_bank_questions,
    })
}

/// `GET /api/teacher/stats` — SWR L1 Cached (60s soft / 300s hard) + Singleflight + 1-RTT `$facet` aggregation.
/// Warm/SWR latency `< 2 ms` (0 DB RTT); cold miss collapsed from 6 sequential RTTs (~1200ms) to 1 parallel RTT!
pub async fn get_teacher_stats(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: axum::http::HeaderMap,
) -> AppResult<axum::response::Response> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let is_admin = auth.user.role.is_admin();
    let cache_key = if is_admin {
        "admin:all".to_string()
    } else {
        format!("teacher:{}", auth.user.id)
    };
    let uid = auth.user.id.clone();

    let (val, outcome) = state
        .cache
        .get_or_load_swr_value(
            &state.cache.teacher_stats_swr,
            cache_key,
            "teacher_stats",
            std::time::Duration::from_secs(60),
            std::time::Duration::from_secs(300),
            move || {
                let db_c = db.clone();
                let uid_c = uid.clone();
                async move {
                    let stats = compute_teacher_stats_single_rtt(&db_c, &uid_c, is_admin).await?;
                    serde_json::to_value(stats).map_err(|e| AppError::internal(e.to_string()))
                }
            },
        )
        .await
        .map_err(|arc_err| match std::sync::Arc::try_unwrap(arc_err) {
            Ok(e) => e,
            Err(shared) => AppError::internal(format!("Không thể tính thống kê giáo viên: {shared}")),
        })?;

    Ok(crate::http_cache::json_response_with_etag(
        &headers,
        &val,
        crate::http_cache::CachePolicy::PRIVATE_REVALIDATE,
        Some(outcome.header_str()),
    ))
}

pub async fn list_my_students(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<ListTeacherStudentsQuery>,
) -> AppResult<Json<Vec<TeacherStudentRow>>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let all_managed = load_managed_classes(&db, &auth.user).await?;

    let scoped_classes: Vec<&Classroom> = if let Some(cid) = q.class_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let Some(found) = all_managed.iter().find(|c| c.id == cid) else {
            return Err(AppError::forbidden(
                "FORBIDDEN",
                "Bạn không có quyền xem học sinh của lớp học này.",
            ));
        };
        vec![found]
    } else {
        all_managed.iter().collect()
    };

    let mut class_map: HashMap<String, Vec<(String, String)>> = HashMap::new();
    for c in scoped_classes {
        for sid in &c.student_ids {
            class_map
                .entry(sid.clone())
                .or_default()
                .push((c.id.clone(), c.name.clone()));
        }
    }

    let sid_vec: Vec<String> = class_map.keys().cloned().collect();
    if sid_vec.is_empty() {
        return Ok(Json(vec![]));
    }

    let mut filter = doc! {
        "id": { "$in": &sid_vec },
        "role": "STUDENT",
    };
    if let Some(active) = q.is_active {
        filter.insert("is_active", active);
    }
    if let Some(search) = q.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let escaped = regex::escape(search);
        filter.insert(
            "$or",
            vec![
                doc! { "username": { "$regex": &escaped, "$options": "i" } },
                doc! { "full_name": { "$regex": &escaped, "$options": "i" } },
                doc! { "email": { "$regex": &escaped, "$options": "i" } },
            ],
        );
    }

    let users = db
        .col::<User>("users")
        .find(filter)
        .sort(doc! { "full_name": 1 })
        .await?
        .try_collect::<Vec<User>>()
        .await?;

    let rows = users
        .into_iter()
        .map(|u| {
            let pairs = class_map.remove(&u.id).unwrap_or_default();
            let class_ids = pairs.iter().map(|(id, _)| id.clone()).collect();
            let class_names = pairs.into_iter().map(|(_, n)| n).collect();
            TeacherStudentRow {
                user: UserPublic::from(u),
                class_ids,
                class_names,
            }
        })
        .collect();
    Ok(Json(rows))
}

pub async fn create_class_student(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(class_id): Path<String>,
    Json(req): Json<TeacherCreateStudentRequest>,
) -> AppResult<Json<UserPublic>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let classes_col = db.col::<Classroom>("classes");
    let classroom = classes_col
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
    if !can_manage_class(&classroom, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Bạn chỉ có thể tạo học sinh cho lớp học do mình quản lý.",
        ));
    }
    if classroom.is_disbanded {
        return Err(AppError::gone(
            "CLASS_DISBANDED",
            "Lớp học này đã giải tán.",
        ));
    }

    let username = normalize_username(&req.username);
    if username.len() < 3 || username.len() > 40 {
        return Err(AppError::validation(
            "INVALID_USERNAME",
            "Tên đăng nhập phải từ 3 đến 40 ký tự.",
        ));
    }
    if req.password.len() < 6 {
        return Err(AppError::validation(
            "WEAK_PASSWORD",
            "Mật khẩu phải ít nhất 6 ký tự.",
        ));
    }
    let full_name = if req.full_name.trim().is_empty() {
        username.clone()
    } else {
        req.full_name.trim().to_string()
    };
    let email = normalize_email(&req.email);
    if !email.is_empty() && (!email.contains('@') || !email.contains('.')) {
        return Err(AppError::validation("INVALID_EMAIL", "Email không hợp lệ."));
    }

    let users = db.col::<User>("users");
    if users.find_one(doc! { "username": &username }).await?.is_some() {
        return Err(AppError::conflict(
            "Tên đăng nhập đã tồn tại. Nếu học sinh đã có tài khoản, hãy gửi mã lớp để học sinh tự tham gia.",
        ));
    }
    if !email.is_empty() && users.find_one(doc! { "email": &email }).await?.is_some() {
        return Err(AppError::conflict("Email này đã được sử dụng."));
    }

    let now = now_iso();
    let student = User {
        id: Uuid::new_v4().to_string(),
        username,
        email,
        full_name,
        // Strictly forced to STUDENT — teachers can NEVER create TEACHER/ADMIN accounts
        role: Role::Student,
        password_hash: hash_password(&req.password)?,
        is_active: true,
        email_verified: false,
        education_level: String::new(),
        grade_level: String::new(),
        school_name: None,
        muted_until_ms: None,
        dashboard_layout: Vec::new(),
        default_graphics_tier: None,
        token_version: 0,
        created_at: now.clone(),
        updated_at: now.clone(),
    };
    users.insert_one(&student).await?;
    classes_col
        .update_one(
            doc! { "id": &class_id },
            doc! {
                "$addToSet": { "student_ids": &student.id },
                "$set": { "updated_at": now }
            },
        )
        .await?;
    state.cache.invalidate_public_classes().await;

    Ok(Json(UserPublic::from(student)))
}

pub async fn bulk_create_class_students(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(class_id): Path<String>,
    Json(req): Json<TeacherBulkStudentsRequest>,
) -> AppResult<Json<BulkUsersResponse>> {
    auth.require_teacher_or_admin()?;
    if req.students.len() > 200 {
        return Err(AppError::bad_request(
            "Tối đa 200 học sinh mỗi lần nhập hàng loạt.",
        ));
    }
    let db = state.db.get().await?;
    let classes_col = db.col::<Classroom>("classes");
    let classroom = classes_col
        .find_one(doc! { "id": &class_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy lớp học."))?;
    if !can_manage_class(&classroom, &auth.user) {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Bạn chỉ có thể nhập học sinh vào lớp học do mình quản lý.",
        ));
    }
    if classroom.is_disbanded {
        return Err(AppError::gone(
            "CLASS_DISBANDED",
            "Lớp học này đã giải tán.",
        ));
    }

    let users = db.col::<User>("users");
    let mut created = 0usize;
    let mut skipped = 0usize;
    let mut errors = Vec::new();
    let mut new_ids: Vec<String> = Vec::new();
    let now = now_iso();

    // Batch duplicate check in 1 MongoDB query instead of 2*N sequential `find_one` calls
    let cand_usernames: Vec<String> = req
        .students
        .iter()
        .map(|s| normalize_username(&s.username))
        .filter(|u| u.len() >= 3)
        .collect();
    let cand_emails: Vec<String> = req
        .students
        .iter()
        .map(|s| normalize_email(&s.email))
        .filter(|e| !e.is_empty())
        .collect();
    let mut existing_usernames: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut existing_emails: std::collections::HashSet<String> = std::collections::HashSet::new();
    if !cand_usernames.is_empty() || !cand_emails.is_empty() {
        let mut or_clauses = Vec::new();
        if !cand_usernames.is_empty() {
            or_clauses.push(doc! { "username": { "$in": &cand_usernames } });
        }
        if !cand_emails.is_empty() {
            or_clauses.push(doc! { "email": { "$in": &cand_emails } });
        }
        if let Ok(cur) = crate::cpu_guard::measure_db(
            db.col::<mongodb::bson::Document>("users")
                .find(doc! { "$or": or_clauses })
                .projection(doc! { "_id": 0, "username": 1, "email": 1 }),
        )
        .await
        {
            if let Ok(docs) = cur.try_collect::<Vec<mongodb::bson::Document>>().await {
                for d in docs {
                    if let Ok(u) = d.get_str("username") {
                        existing_usernames.insert(u.to_string());
                    }
                    if let Ok(e) = d.get_str("email") {
                        if !e.is_empty() {
                            existing_emails.insert(e.to_string());
                        }
                    }
                }
            }
        }
    }

    for (idx, item) in req.students.into_iter().enumerate() {
        let row = idx + 1;
        let username = normalize_username(&item.username);
        if username.len() < 3 {
            skipped += 1;
            errors.push(BulkUserError {
                row,
                username,
                message: "Tên đăng nhập quá ngắn (< 3 ký tự).".to_string(),
            });
            continue;
        }
        let password = if item.password.trim().is_empty() {
            // Zero hardcoded passwords: generate a secure random temporary password per student
            format!("ML{}!", generate_share_code_8_12(10))
        } else {
            item.password.trim().to_string()
        };
        if password.len() < 6 {
            skipped += 1;
            errors.push(BulkUserError {
                row,
                username,
                message: "Mật khẩu phải ít nhất 6 ký tự.".to_string(),
            });
            continue;
        }
        let email = normalize_email(&item.email);
        if existing_usernames.contains(&username) {
            skipped += 1;
            errors.push(BulkUserError {
                row,
                username,
                message: "Tên đăng nhập đã tồn tại.".to_string(),
            });
            continue;
        }
        if !email.is_empty() && existing_emails.contains(&email) {
            skipped += 1;
            errors.push(BulkUserError {
                row,
                username,
                message: "Email đã tồn tại.".to_string(),
            });
            continue;
        }
        existing_usernames.insert(username.clone());
        if !email.is_empty() {
            existing_emails.insert(email.clone());
        }

        let student_id = Uuid::new_v4().to_string();
        let student = User {
            id: student_id.clone(),
            username: username.clone(),
            email,
            full_name: if item.full_name.trim().is_empty() {
                username.clone()
            } else {
                item.full_name.trim().to_string()
            },
            // Strictly STUDENT only!
            role: Role::Student,
            password_hash: hash_password(&password)?,
            is_active: true,
            email_verified: false,
            education_level: String::new(),
            grade_level: String::new(),
            school_name: None,
            muted_until_ms: None,
            dashboard_layout: Vec::new(),
            default_graphics_tier: None,
            token_version: 0,
            created_at: now.clone(),
            updated_at: now.clone(),
        };
        match users.insert_one(student).await {
            Ok(_) => {
                created += 1;
                new_ids.push(student_id);
            }
            Err(e) => {
                skipped += 1;
                errors.push(BulkUserError {
                    row,
                    username,
                    message: format!("Không thể lưu: {e}"),
                });
            }
        }
    }

    if !new_ids.is_empty() {
        classes_col
            .update_one(
                doc! { "id": &class_id },
                doc! {
                    "$addToSet": { "student_ids": { "$each": &new_ids } },
                    "$set": { "updated_at": now }
                },
            )
            .await?;
        state.cache.invalidate_public_classes().await;
    }

    Ok(Json(BulkUsersResponse {
        created,
        skipped,
        errors,
    }))
}

pub async fn update_my_student(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(student_id): Path<String>,
    Json(req): Json<TeacherUpdateStudentRequest>,
) -> AppResult<Json<UserPublic>> {
    auth.require_teacher_or_admin()?;
    let db = state.db.get().await?;
    let managed_classes = load_managed_classes(&db, &auth.user).await?;
    let managed_student_ids: Vec<String> = managed_classes
        .into_iter()
        .flat_map(|c| c.student_ids)
        .collect();

    let users = db.col::<User>("users");
    let target = users
        .find_one(doc! { "id": &student_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tài khoản học sinh."))?;

    if !can_teacher_manage_student(&auth.user, &target, &managed_student_ids) {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Bạn chỉ có quyền quản lý tài khoản học sinh thuộc lớp học của mình.",
        ));
    }

    let mut set_doc = doc! { "updated_at": now_iso() };
    if let Some(full_name) = req.full_name {
        let trimmed = full_name.trim();
        if !trimmed.is_empty() {
            set_doc.insert("full_name", trimmed);
        }
    }
    if let Some(email_raw) = req.email {
        let email = normalize_email(&email_raw);
        if !email.is_empty() && email != target.email {
            if !email.contains('@') || !email.contains('.') {
                return Err(AppError::validation("INVALID_EMAIL", "Email không hợp lệ."));
            }
            if users
                .find_one(doc! { "email": &email, "id": { "$ne": &student_id } })
                .await?
                .is_some()
            {
                return Err(AppError::conflict("Email đã được dùng bởi tài khoản khác."));
            }
        }
        set_doc.insert("email", email);
    }
    if let Some(is_active) = req.is_active {
        set_doc.insert("is_active", is_active);
    }

    users
        .update_one(doc! { "id": &student_id }, doc! { "$set": set_doc })
        .await?;
    state.cache.invalidate_user(&student_id).await;
    let updated = users
        .find_one(doc! { "id": &student_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy học sinh."))?;
    Ok(Json(UserPublic::from(updated)))
}

pub async fn reset_my_student_password(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(student_id): Path<String>,
    Json(req): Json<ResetStudentPasswordRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_teacher_or_admin()?;
    if req.new_password.len() < 6 {
        return Err(AppError::bad_request("Mật khẩu mới phải từ 6 ký tự."));
    }
    let db = state.db.get().await?;
    let managed_classes = load_managed_classes(&db, &auth.user).await?;
    let managed_student_ids: Vec<String> = managed_classes
        .into_iter()
        .flat_map(|c| c.student_ids)
        .collect();

    let users = db.col::<User>("users");
    let target = users
        .find_one(doc! { "id": &student_id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tài khoản học sinh."))?;

    if !can_teacher_manage_student(&auth.user, &target, &managed_student_ids) {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Bạn chỉ có quyền đặt lại mật khẩu cho học sinh thuộc lớp học của mình.",
        ));
    }

    users
        .update_one(
            doc! { "id": &student_id },
            doc! { "$set": { "password_hash": hash_password(&req.new_password)?, "updated_at": now_iso() } },
        )
        .await?;
    state.cache.invalidate_user(&student_id).await;
    Ok(Json(serde_json::json!({ "ok": true, "message": "Đã đặt lại mật khẩu học sinh." })))
}
