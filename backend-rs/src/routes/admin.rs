use crate::db_collections::ConsolidatedDbExt;
use crate::auth::{hash_password, normalize_email, normalize_username, AuthUser};
use crate::cache::CacheStats;
use crate::error::{AppError, AppResult};
use crate::gemini::PoolSummary;
use crate::matching::estimate_tokens_saved;
use crate::models::{now_iso, AuditEvent, Role, User, UserPublic};
use crate::routes::admin_v2::record_admin_audit;
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Document};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Serialize)]
pub struct AdminStatsResponse {
    pub total_users: u64,
    pub admin_count: u64,
    pub teacher_count: u64,
    pub student_count: u64,
    pub active_users: u64,
    pub total_classes: u64,
    pub total_exams: u64,
    pub total_submissions: u64,
    pub total_learning_paths: u64,
    pub total_library_labs: u64,
    pub total_library_usage: u64,
    /// P0.5 Real anti-spam aggregated usage count (zero fake/legacy seeded counts).
    pub real_library_usage: u64,
    pub lesson_library_usage: u64,
    pub lab_library_usage: u64,
    pub verified_library_assets: u64,
    pub hidden_library_assets: u64,
    pub estimated_tokens_saved: u64,
    pub open_feedbacks: u64,
    pub cache_stats: CacheStats,
    pub recent_events: Vec<AuditEvent>,
    pub gemini_pool: PoolSummary,
}

#[derive(Deserialize)]
pub struct ListUsersQuery {
    pub role: Option<String>,
    pub is_active: Option<bool>,
    pub search: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Serialize)]
pub struct ListUsersResponse {
    pub users: Vec<UserPublic>,
    pub total: u64,
    pub page: u64,
    pub limit: u64,
}

#[derive(Deserialize)]
pub struct CreateUserRequest {
    pub username: String,
    #[serde(default)]
    pub email: String,
    pub full_name: String,
    pub role: String,
    pub password: String,
    #[serde(default = "default_true")]
    pub is_active: bool,
    #[serde(default)]
    pub education_level: String,
    #[serde(default)]
    pub grade_level: String,
    #[serde(default)]
    pub school_name: Option<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Deserialize)]
pub struct BulkUserItem {
    pub username: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub full_name: String,
    #[serde(default)]
    pub role: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub education_level: String,
    #[serde(default)]
    pub grade_level: String,
    #[serde(default)]
    pub school_name: Option<String>,
}

#[derive(Deserialize)]
pub struct BulkUsersRequest {
    pub users: Vec<BulkUserItem>,
}

#[derive(Serialize)]
pub struct BulkUserError {
    pub row: usize,
    pub username: String,
    pub message: String,
}

#[derive(Serialize)]
pub struct BulkUsersResponse {
    pub created: usize,
    pub skipped: usize,
    pub errors: Vec<BulkUserError>,
}

#[derive(Deserialize)]
pub struct UpdateUserRequest {
    pub full_name: Option<String>,
    pub email: Option<String>,
    pub role: Option<String>,
    pub is_active: Option<bool>,
    pub education_level: Option<String>,
    pub grade_level: Option<String>,
    pub school_name: Option<String>,
}

#[derive(Deserialize)]
pub struct ResetPasswordRequest {
    pub new_password: String,
}

#[derive(Deserialize)]
pub struct AddKeyRequest {
    #[serde(alias = "api_key")]
    pub key: String,
    pub label: Option<String>,
}

#[derive(Deserialize)]
pub struct UpdateGeminiConfigRequest {
    #[serde(default, alias = "model")]
    pub primary_model: Option<String>,
    #[serde(default)]
    pub fast_model: Option<String>,
    #[serde(default)]
    pub deep_model: Option<String>,
    #[serde(default)]
    pub fallback_models: Option<Vec<String>>,
    #[serde(default)]
    pub reset_unavailable_cache: Option<bool>,
}

#[derive(Debug, Default, Deserialize)]
pub struct AdminGeminiTestRequest {
    #[serde(default)]
    pub prompt: Option<String>,
    #[serde(default)]
    pub key_id: Option<String>,
    #[serde(default)]
    pub reset_keys_before_test: Option<bool>,
}

#[derive(Serialize, Deserialize)]
struct CachedAdminDbCounts {
    total_users: u64,
    admin_count: u64,
    teacher_count: u64,
    student_count: u64,
    active_users: u64,
    total_classes: u64,
    total_exams: u64,
    total_submissions: u64,
    total_learning_paths: u64,
    total_library_labs: u64,
    total_library_usage: u64,
    lesson_library_usage: u64,
    lab_library_usage: u64,
    verified_library_assets: u64,
    hidden_library_assets: u64,
    estimated_tokens_saved: u64,
    open_feedbacks: u64,
}

pub async fn get_stats(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<AdminStatsResponse>> {
    auth.require_admin()?;
    if let Some(cached_val) = state.cache.admin_stats.get("global").await {
        if let Ok(c) = serde_json::from_value::<CachedAdminDbCounts>(cached_val) {
            state.cache.record_hit();
            return Ok(Json(AdminStatsResponse {
                total_users: c.total_users,
                admin_count: c.admin_count,
                teacher_count: c.teacher_count,
                student_count: c.student_count,
                active_users: c.active_users,
                total_classes: c.total_classes,
                total_exams: c.total_exams,
                total_submissions: c.total_submissions,
                total_learning_paths: c.total_learning_paths,
                total_library_labs: c.total_library_labs,
                total_library_usage: c.total_library_usage,
                real_library_usage: c.total_library_usage,
                lesson_library_usage: c.lesson_library_usage,
                lab_library_usage: c.lab_library_usage,
                verified_library_assets: c.verified_library_assets,
                hidden_library_assets: c.hidden_library_assets,
                estimated_tokens_saved: c.estimated_tokens_saved,
                open_feedbacks: c.open_feedbacks,
                cache_stats: state.cache.stats(),
                recent_events: state.worker.recent_events(),
                gemini_pool: state.gemini.summary().await,
            }));
        }
    }
    state.cache.record_miss();

    let db = state.db.get().await?;
    let users = db.col::<Document>("users");
    let classes_col = db.col::<Document>("classes");
    let exams_col = db.col::<Document>("exams");
    let subs_col = db.col::<Document>("submissions");
    let paths_col = db.col::<Document>("learning_paths");
    let lib_col = db.col::<Document>("shared_library");
    let feedback_col = db.col::<Document>("feedbacks");

    // P0.5 Zero Mock Data: Aggregate ONLY verified `real_usage_count` (never legacy unbacked/seeded `usage_count`)
    let lib_agg_pipeline = vec![doc! {
        "$group": {
            "_id": null,
            "lesson_usage": {
                "$sum": {
                    "$cond": [
                        { "$eq": [{ "$toUpper": { "$ifNull": ["$asset_type", ""] } }, "LESSON"] },
                        { "$convert": { "input": { "$ifNull": ["$real_usage_count", 0_i64] }, "to": "long", "onError": 0_i64, "onNull": 0_i64 } },
                        0_i64
                    ]
                }
            },
            "lab_usage": {
                "$sum": {
                    "$cond": [
                        { "$ne": [{ "$toUpper": { "$ifNull": ["$asset_type", ""] } }, "LESSON"] },
                        { "$convert": { "input": { "$ifNull": ["$real_usage_count", 0_i64] }, "to": "long", "onError": 0_i64, "onNull": 0_i64 } },
                        0_i64
                    ]
                }
            },
            "verified_count": {
                "$sum": { "$cond": [{ "$eq": ["$is_verified", true] }, 1_i64, 0_i64] }
            },
            "hidden_count": {
                "$sum": { "$cond": [{ "$eq": ["$is_hidden", true] }, 1_i64, 0_i64] }
            }
        }
    }];

    let (
        total_users,
        admin_count,
        teacher_count,
        student_count,
        active_users,
        total_classes,
        total_exams,
        total_submissions,
        total_learning_paths,
        total_library_labs,
        open_feedbacks,
        lib_agg_rows,
        gemini_pool,
    ) = tokio::join!(
        users.count_documents(doc! {}),
        users.count_documents(doc! { "role": { "$in": ["ADMIN", "SUPER_ADMIN"] } }),
        users.count_documents(doc! { "role": "TEACHER" }),
        users.count_documents(doc! { "role": "STUDENT" }),
        users.count_documents(doc! { "is_active": true }),
        classes_col.count_documents(doc! {}),
        exams_col.count_documents(doc! {}),
        subs_col.count_documents(doc! {}),
        paths_col.count_documents(doc! {}),
        lib_col.count_documents(doc! {}),
        feedback_col.count_documents(doc! { "status": "open" }),
        async {
            match lib_col.aggregate(lib_agg_pipeline).await {
                Ok(cur) => cur.try_collect::<Vec<Document>>().await,
                Err(e) => Err(e),
            }
        },
        async { Ok::<_, mongodb::error::Error>(state.gemini.summary().await) }
    );

    let read_u64 = |d: &Document, k: &str| -> u64 {
        d.get_i64(k)
            .map(|v| v.max(0) as u64)
            .or_else(|_| d.get_i32(k).map(|v| v.max(0) as u64))
            .or_else(|_| d.get_f64(k).map(|v| if v.is_finite() { v.max(0.0).round() as u64 } else { 0 }))
            .unwrap_or(0)
    };
    let (lesson_library_usage, lab_library_usage, verified_library_assets, hidden_library_assets) =
        match lib_agg_rows {
            Ok(rows) => match rows.first() {
                Some(row) => (
                    read_u64(row, "lesson_usage"),
                    read_u64(row, "lab_usage"),
                    read_u64(row, "verified_count"),
                    read_u64(row, "hidden_count"),
                ),
                None => (0, 0, 0, 0),
            },
            Err(e) => {
                tracing::error!(
                    endpoint = "/api/admin/stats",
                    collection = "shared_library",
                    error = %e,
                    "Failed to aggregate shared_library for token-savings KPI"
                );
                (0, 0, 0, 0)
            }
        };
    let total_library_usage = lesson_library_usage.saturating_add(lab_library_usage);
    let estimated_tokens_saved = estimate_tokens_saved(lesson_library_usage, lab_library_usage);

    let counts = CachedAdminDbCounts {
        total_users: total_users.map_err(|e| AppError::db_op("/api/admin/stats", "users", e))?,
        admin_count: admin_count.map_err(|e| AppError::db_op("/api/admin/stats", "users", e))?,
        teacher_count: teacher_count.map_err(|e| AppError::db_op("/api/admin/stats", "users", e))?,
        student_count: student_count.map_err(|e| AppError::db_op("/api/admin/stats", "users", e))?,
        active_users: active_users.map_err(|e| AppError::db_op("/api/admin/stats", "users", e))?,
        total_classes: total_classes.map_err(|e| AppError::db_op("/api/admin/stats", "classes", e))?,
        total_exams: total_exams.map_err(|e| AppError::db_op("/api/admin/stats", "exams", e))?,
        total_submissions: total_submissions
            .map_err(|e| AppError::db_op("/api/admin/stats", "submissions", e))?,
        total_learning_paths: total_learning_paths
            .map_err(|e| AppError::db_op("/api/admin/stats", "learning_paths", e))?,
        total_library_labs: total_library_labs
            .map_err(|e| AppError::db_op("/api/admin/stats", "shared_library", e))?,
        total_library_usage,
        lesson_library_usage,
        lab_library_usage,
        verified_library_assets,
        hidden_library_assets,
        estimated_tokens_saved,
        open_feedbacks: open_feedbacks.unwrap_or(0),
    };
    if let Ok(val) = serde_json::to_value(&counts) {
        state
            .cache
            .admin_stats
            .insert("global".to_string(), val)
            .await;
    }
    Ok(Json(AdminStatsResponse {
        total_users: counts.total_users,
        admin_count: counts.admin_count,
        teacher_count: counts.teacher_count,
        student_count: counts.student_count,
        active_users: counts.active_users,
        total_classes: counts.total_classes,
        total_exams: counts.total_exams,
        total_submissions: counts.total_submissions,
        total_learning_paths: counts.total_learning_paths,
        total_library_labs: counts.total_library_labs,
        total_library_usage: counts.total_library_usage,
        real_library_usage: counts.total_library_usage,
        lesson_library_usage: counts.lesson_library_usage,
        lab_library_usage: counts.lab_library_usage,
        verified_library_assets: counts.verified_library_assets,
        hidden_library_assets: counts.hidden_library_assets,
        estimated_tokens_saved: counts.estimated_tokens_saved,
        open_feedbacks: counts.open_feedbacks,
        cache_stats: state.cache.stats(),
        recent_events: state.worker.recent_events(),
        gemini_pool: gemini_pool.unwrap_or(PoolSummary {
            total: 0,
            healthy: 0,
            cooldown: 0,
            dead: 0,
        }),
    }))
}

pub async fn list_users(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<ListUsersQuery>,
) -> AppResult<Json<ListUsersResponse>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let users_col = db.col::<User>("users");

    let mut filter = doc! {};
    if let Some(role_str) = q
        .role
        .as_deref()
        .filter(|s| !s.trim().is_empty() && !s.eq_ignore_ascii_case("ALL"))
    {
        if let Some(role) = Role::from_str_flex(role_str) {
            filter.insert("role", role.as_str());
        }
    }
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

    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(50).clamp(1, 200);
    let skip = (page - 1) * limit;

    let total = users_col.count_documents(filter.clone()).await?;
    let cursor = users_col
        .find(filter)
        .sort(doc! { "created_at": -1 })
        .skip(skip)
        .limit(limit as i64)
        .await?;
    let users: Vec<UserPublic> = cursor
        .try_collect::<Vec<User>>()
        .await?
        .into_iter()
        .map(UserPublic::from)
        .collect();

    Ok(Json(ListUsersResponse {
        users,
        total,
        page,
        limit,
    }))
}

pub async fn create_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateUserRequest>,
) -> AppResult<Json<UserPublic>> {
    auth.require_admin()?;
    let username = normalize_username(&req.username);
    if username.len() < 3 {
        return Err(AppError::bad_request("Tên đăng nhập phải từ 3 ký tự."));
    }
    if req.password.len() < 6 {
        return Err(AppError::bad_request("Mật khẩu phải từ 6 ký tự."));
    }
    let role = Role::from_str_flex(&req.role)
        .ok_or_else(|| AppError::bad_request("Vai trò phải là ADMIN, TEACHER hoặc STUDENT."))?;
    let email = normalize_email(&req.email);
    let full_name = if req.full_name.trim().is_empty() {
        username.clone()
    } else {
        req.full_name.trim().to_string()
    };

    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    if users.find_one(doc! { "username": &username }).await?.is_some() {
        return Err(AppError::conflict("Tên đăng nhập đã tồn tại."));
    }
    if !email.is_empty() && users.find_one(doc! { "email": &email }).await?.is_some() {
        return Err(AppError::conflict("Email đã tồn tại."));
    }

    let now = now_iso();
    let user = User {
        id: Uuid::new_v4().to_string(),
        username,
        email: email.clone(),
        full_name,
        role,
        password_hash: hash_password(&req.password)?,
        is_active: req.is_active,
        email_verified: !email.is_empty(),
        education_level: req.education_level.trim().to_ascii_uppercase(),
        grade_level: req.grade_level.trim().to_string(),
        school_name: req
            .school_name
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty()),
        muted_until_ms: None,
        dashboard_layout: Vec::new(),
        default_graphics_tier: None,
        token_version: 0,
        created_at: now.clone(),
        updated_at: now,
    };
    users.insert_one(&user).await?;
    Ok(Json(UserPublic::from(user)))
}

pub async fn bulk_create_users(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BulkUsersRequest>,
) -> AppResult<Json<BulkUsersResponse>> {
    auth.require_admin()?;
    if req.users.len() > 500 {
        return Err(AppError::bad_request("Tối đa 500 tài khoản mỗi lần nhập."));
    }

    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    let mut created = 0usize;
    let mut skipped = 0usize;
    let mut errors = Vec::new();
    let now = now_iso();

    // Pre-fetch existing usernames & emails in ONE batched `$in` query (eliminates 2*N sequential DB round-trips!)
    let candidate_usernames: Vec<String> = req
        .users
        .iter()
        .map(|u| normalize_username(&u.username))
        .filter(|u| u.len() >= 3)
        .collect();
    let candidate_emails: Vec<String> = req
        .users
        .iter()
        .map(|u| normalize_email(&u.email))
        .filter(|e| !e.is_empty())
        .collect();

    let mut existing_usernames: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut existing_emails: std::collections::HashSet<String> = std::collections::HashSet::new();
    if !candidate_usernames.is_empty() || !candidate_emails.is_empty() {
        let mut or_clauses = Vec::new();
        if !candidate_usernames.is_empty() {
            or_clauses.push(doc! { "username": { "$in": &candidate_usernames } });
        }
        if !candidate_emails.is_empty() {
            or_clauses.push(doc! { "email": { "$in": &candidate_emails } });
        }
        if let Ok(cur) = crate::cpu_guard::measure_db(
            db.col::<Document>("users")
                .find(doc! { "$or": or_clauses })
                .projection(doc! { "_id": 0, "username": 1, "email": 1 }),
        )
        .await
        {
            if let Ok(docs) = cur.try_collect::<Vec<Document>>().await {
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

    for (idx, item) in req.users.into_iter().enumerate() {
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
        let email = normalize_email(&item.email);
        let password = item.password.trim().to_string();
        if password.len() < 6 {
            skipped += 1;
            errors.push(BulkUserError {
                row,
                username,
                message: "Thiếu mật khẩu hợp lệ (phải có ít nhất 6 ký tự).".to_string(),
            });
            continue;
        }
        let role = Role::from_str_flex(&item.role).unwrap_or(Role::Student);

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

        let user = User {
            id: Uuid::new_v4().to_string(),
            username: username.clone(),
            email: email.clone(),
            full_name: if item.full_name.trim().is_empty() {
                username.clone()
            } else {
                item.full_name.trim().to_string()
            },
            role,
            password_hash: hash_password(&password)?,
            is_active: true,
            email_verified: !email.is_empty(),
            education_level: item.education_level.trim().to_ascii_uppercase(),
            grade_level: item.grade_level.trim().to_string(),
            school_name: item
                .school_name
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
            muted_until_ms: None,
            dashboard_layout: Vec::new(),
            default_graphics_tier: None,
            token_version: 0,
            created_at: now.clone(),
            updated_at: now.clone(),
        };
        match users.insert_one(user).await {
            Ok(_) => created += 1,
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

    Ok(Json(BulkUsersResponse {
        created,
        skipped,
        errors,
    }))
}

pub async fn update_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<UpdateUserRequest>,
) -> AppResult<Json<UserPublic>> {
    auth.require_admin()?;
    let db = state.db.get().await?;
    let users = db.col::<User>("users");

    let target = users
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy người dùng."))?;

    let mut set_doc = doc! { "updated_at": now_iso() };
    if let Some(full_name) = req.full_name {
        let trimmed = full_name.trim();
        if !trimmed.is_empty() {
            set_doc.insert("full_name", trimmed);
        }
    }
    if let Some(email_raw) = req.email {
        let email = normalize_email(&email_raw);
        if !email.is_empty()
            && email != target.email
            && users
                .find_one(doc! { "email": &email, "id": { "$ne": &id } })
                .await?
                .is_some()
        {
            return Err(AppError::conflict("Email đã được dùng bởi tài khoản khác."));
        }
        set_doc.insert("email", email);
    }
    if let Some(role_raw) = req.role {
        let role = Role::from_str_flex(&role_raw)
            .ok_or_else(|| AppError::bad_request("Vai trò không hợp lệ."))?;
        if target.id == auth.user.id && !role.is_admin() {
            return Err(AppError::bad_request(
                "Không thể tự hạ quyền tài khoản Quản trị đang đăng nhập.",
            ));
        }
        set_doc.insert("role", role.as_str());
    }
    if let Some(is_active) = req.is_active {
        if target.id == auth.user.id && !is_active {
            return Err(AppError::bad_request(
                "Không thể tự khóa tài khoản đang đăng nhập.",
            ));
        }
        set_doc.insert("is_active", is_active);
    }
    if let Some(edu) = req.education_level {
        set_doc.insert("education_level", edu.trim().to_ascii_uppercase());
    }
    if let Some(grade) = req.grade_level {
        set_doc.insert("grade_level", grade.trim());
    }
    if let Some(school) = req.school_name {
        let trimmed = school.trim();
        if trimmed.is_empty() {
            set_doc.insert("school_name", mongodb::bson::Bson::Null);
        } else {
            set_doc.insert("school_name", trimmed);
        }
    }

    users
        .update_one(doc! { "id": &id }, doc! { "$set": set_doc })
        .await?;
    state.cache.invalidate_user(&id).await;

    let updated = users
        .find_one(doc! { "id": &id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy người dùng."))?;

    record_admin_audit(
        &db,
        &auth.user,
        "USER_UPDATE",
        "user",
        Some(updated.id.clone()),
        "Cập nhật thông tin tài khoản người dùng",
        serde_json::json!({ "username": updated.username, "role": updated.role, "is_active": updated.is_active }),
    )
    .await;

    Ok(Json(UserPublic::from(updated)))
}

pub async fn reset_user_password(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<ResetPasswordRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    if req.new_password.len() < 6 {
        return Err(AppError::bad_request("Mật khẩu mới phải từ 6 ký tự."));
    }
    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    let res = users
        .update_one(
            doc! { "id": &id },
            doc! {
                "$set": {
                    "password_hash": hash_password(&req.new_password)?,
                    "updated_at": now_iso()
                },
                "$inc": { "token_version": 1_i32 }
            },
        )
        .await?;
    if res.matched_count == 0 {
        return Err(AppError::not_found("Không tìm thấy người dùng."));
    }
    state.cache.invalidate_user(&id).await;
    Ok(Json(serde_json::json!({
        "ok": true,
        "message": "Đã đặt lại mật khẩu thành công."
    })))
}

pub async fn delete_user(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    if id == auth.user.id {
        return Err(AppError::bad_request(
            "Không thể tự xóa tài khoản Admin đang đăng nhập.",
        ));
    }
    let db = state.db.get().await?;
    let res = db
        .col::<User>("users")
        .delete_one(doc! { "id": &id })
        .await?;
    if res.deleted_count == 0 {
        return Err(AppError::not_found("Không tìm thấy người dùng."));
    }
    state.cache.invalidate_user(&id).await;
    record_admin_audit(
        &db,
        &auth.user,
        "USER_DELETE",
        "user",
        Some(id),
        "Xóa tài khoản người dùng",
        serde_json::json!({}),
    )
    .await;
    Ok(Json(serde_json::json!({ "ok": true })))
}

// =========================================================================
// GEMINI API KEY POOL MANAGEMENT
// =========================================================================

pub async fn list_keys(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let (keys, summary) = state.gemini.list_masked().await;
    let cfg = state.gemini.config_view();
    Ok(Json(serde_json::json!({
        "keys": keys,
        "summary": summary,
        "model": cfg.primary_model,
        "primary_model": cfg.primary_model,
        "fast_model": cfg.fast_model,
        "deep_model": cfg.deep_model,
        "fallback_models": cfg.fallback_models,
        "active_model": cfg.active_model,
    })))
}

pub async fn add_key(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<AddKeyRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let key = state
        .gemini
        .add_key(req.key, req.label)
        .await
        .map_err(AppError::bad_request)?;
    let summary = state.gemini.summary().await;
    Ok(Json(serde_json::json!({ "key": key, "summary": summary })))
}

pub async fn delete_key(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    if !state.gemini.remove_key(&id).await {
        return Err(AppError::not_found("Không tìm thấy API key trong pool."));
    }
    let summary = state.gemini.summary().await;
    Ok(Json(serde_json::json!({ "ok": true, "summary": summary })))
}

pub async fn test_key(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let result = state
        .gemini
        .test_key(&id)
        .await
        .ok_or_else(|| AppError::not_found("Không tìm thấy API key trong pool."))?;
    let summary = state.gemini.summary().await;
    let diag = serde_json::json!({
        "id": result.key.id,
        "label": result.key.label,
        "masked": result.key.masked_key,
        "masked_key": result.key.masked_key,
        "status": result.status,
        "ok": result.ok,
        "status_code": result.status_code,
        "model_used": result.model_used,
        "latency_ms": result.latency_ms,
        "error": result.error,
    });
    Ok(Json(serde_json::json!({
        "ok": result.ok,
        "status": result.status,
        "status_code": result.status_code,
        "model_used": result.model_used,
        "fallback_models": result.fallback_models,
        "latency_ms": result.latency_ms,
        "sample_reply": result.sample_reply,
        "error": result.error,
        "key": result.key,
        "keys": [diag],
        "summary": summary,
    })))
}

pub async fn reset_key(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let key = state
        .gemini
        .reset_key(&id)
        .await
        .ok_or_else(|| AppError::not_found("Không tìm thấy API key trong pool."))?;
    let summary = state.gemini.summary().await;
    Ok(Json(serde_json::json!({ "key": key, "summary": summary })))
}

/// `GET /api/admin/gemini/config` — View active Gemini primary/fast/deep models & fallback chain.
pub async fn get_gemini_config(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let cfg = state.gemini.config_view();
    let summary = state.gemini.summary().await;
    Ok(Json(serde_json::json!({
        "model": cfg.model,
        "primary_model": cfg.primary_model,
        "fast_model": cfg.fast_model,
        "deep_model": cfg.deep_model,
        "fallback_models": cfg.fallback_models,
        "active_model": cfg.active_model,
        "summary": summary,
    })))
}

/// `PUT /api/admin/gemini/config` — Update Gemini primary/fast/deep models & fallback chain at runtime.
pub async fn update_gemini_config(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UpdateGeminiConfigRequest>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let reset_cache = req.reset_unavailable_cache.unwrap_or(true);
    let updated = state
        .gemini
        .update_model_config(
            req.primary_model,
            req.fast_model,
            req.deep_model,
            req.fallback_models,
            reset_cache,
        )
        .map_err(AppError::bad_request)?;
    let summary = state.gemini.summary().await;

    if let Ok(db) = state.db.get().await {
        record_admin_audit(
            &db,
            &auth.user,
            "GEMINI_CONFIG_UPDATE",
            "gemini_config",
            None,
            "Cập nhật cấu hình model & fallback chain Gemini AI",
            serde_json::json!({
                "primary_model": updated.primary_model,
                "fast_model": updated.fast_model,
                "deep_model": updated.deep_model,
                "fallback_models": updated.fallback_models,
            }),
        )
        .await;
    }

    Ok(Json(serde_json::json!({
        "ok": true,
        "model": updated.model,
        "primary_model": updated.primary_model,
        "fast_model": updated.fast_model,
        "deep_model": updated.deep_model,
        "fallback_models": updated.fallback_models,
        "active_model": updated.active_model,
        "summary": summary,
    })))
}

/// `POST /api/admin/gemini/test` — Test every configured Gemini key AND run a real live analysis prompt.
pub async fn test_gemini_gateway(
    State(state): State<AppState>,
    auth: AuthUser,
    body: Option<Json<AdminGeminiTestRequest>>,
) -> AppResult<Json<serde_json::Value>> {
    auth.require_admin()?;
    let req = body.map(|Json(v)| v).unwrap_or_default();
    if let Some(ref kid) = req.key_id {
        if !kid.trim().is_empty() && !state.gemini.has_key(kid.trim()) {
            return Err(AppError::not_found("Không tìm thấy API key trong pool."));
        }
    }
    let key_id_clean = req
        .key_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let report = state
        .gemini
        .test_gateway(
            req.prompt.as_deref(),
            key_id_clean,
            req.reset_keys_before_test.unwrap_or(false),
        )
        .await;

    Ok(Json(serde_json::json!({
        "ok": report.ok,
        "model_used": report.model_used,
        "primary_model": report.primary_model,
        "fallback_models": report.fallback_models,
        "latency_ms": report.latency_ms,
        "sample_reply": report.sample_reply,
        "error": report.error,
        "summary": report.summary,
        "keys": report.keys,
    })))
}
