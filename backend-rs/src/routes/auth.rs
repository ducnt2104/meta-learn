use crate::db_collections::ConsolidatedDbExt;
use crate::access::parse_public_register_role;
use crate::auth::{
    build_clear_refresh_cookie, build_refresh_cookie, constant_time_eq,
    extract_bearer_from_headers, extract_refresh_token_from_headers, generate_otp_6,
    generate_refresh_token, hash_otp, hash_password_async, hash_refresh_token, is_valid_email,
    normalize_email, normalize_username, sign_jwt, verify_jwt, verify_password_async, AuthUser,
    ClientIp, REFRESH_TOKEN_TTL_SECONDS,
};
use crate::economy_tx::load_user_exam_loadout_cached;
use crate::email::OtpPurpose;
use crate::error::{AppError, AppResult};
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::models::{now_iso, EmailOtpDoc, User, UserPublic};
use crate::models_v3::{CanonicalExamLoadout, ExamEquippedLoadout, RefreshTokenDoc};
use crate::state::AppState;
use axum::extract::State;
use axum::http::{header, HeaderMap, HeaderValue};
use axum::response::{IntoResponse, Response};
use axum::Json;
use mongodb::bson::{doc, DateTime as BsonDateTime};
use mongodb::Database;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const OTP_TTL_SECONDS: i64 = 300; // 5 minutes
const OTP_COOLDOWN_SECONDS: u64 = 60;
const OTP_MAX_PER_HOUR: usize = 5;
const OTP_MAX_ATTEMPTS: u32 = 5;

const ALLOWED_EDUCATION_LEVELS: &[&str] = &["TIEU_HOC", "THCS", "THPT", "DAI_HOC", "TU_HOC"];

#[derive(Deserialize)]
pub struct RequestOtpRequest {
    pub email: String,
    pub purpose: String, // "register" | "reset_password"
}

#[derive(Serialize)]
pub struct RequestOtpResponse {
    pub sent: bool,
    pub expires_in_seconds: i64,
    pub cooldown_seconds: u64,
}

#[derive(Deserialize)]
pub struct RegisterRequest {
    pub username: String,
    pub email: String,
    pub otp_code: String,
    pub password: String,
    pub full_name: String,
    /// Allowed values: `STUDENT` or `TEACHER`. `ADMIN` is strictly rejected with 403.
    #[serde(default)]
    pub role: Option<String>,
    pub education_level: String,
    pub grade_level: String,
    #[serde(default)]
    pub school_name: Option<String>,
}

#[derive(Deserialize)]
pub struct ResetPasswordRequest {
    pub email: String,
    pub otp_code: String,
    pub new_password: String,
}

#[derive(Deserialize)]
pub struct UpdateProfileRequest {
    pub full_name: Option<String>,
    pub education_level: Option<String>,
    pub grade_level: Option<String>,
    pub school_name: Option<String>,
    pub default_graphics_tier: Option<u8>,
    pub bio: Option<String>,
    pub profile_privacy: Option<String>,
    pub showcased_badges: Option<Vec<String>>,
}

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: UserPublic,
}

#[derive(Serialize)]
pub struct MeResponse {
    pub user: UserPublic,
    pub exam_equipped: ExamEquippedLoadout,
    pub equipped_exam_loadout: CanonicalExamLoadout,
}

#[derive(Deserialize)]
pub struct ChangePasswordRequest {
    pub current_password: String,
    pub new_password: String,
}

fn normalize_education_level(raw: &str) -> AppResult<String> {
    let norm = raw.trim().to_ascii_uppercase();
    if ALLOWED_EDUCATION_LEVELS.contains(&norm.as_str()) {
        Ok(norm)
    } else {
        Err(AppError::validation(
            "INVALID_EDUCATION_LEVEL",
            "Cấp học phải là một trong: TIEU_HOC, THCS, THPT, DAI_HOC hoặc TU_HOC.",
        ))
    }
}

fn validate_otp_format(raw: &str) -> AppResult<String> {
    let code = raw.trim();
    if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::validation(
            "INVALID_OTP_FORMAT",
            "Mã OTP phải gồm đúng 6 chữ số.",
        ));
    }
    Ok(code.to_string())
}

/// Atomically verifies a 6-digit OTP against MongoDB `email_otps` with max-5-attempts locking.
async fn verify_and_consume_otp(
    db: &Database,
    jwt_secret: &str,
    email: &str,
    purpose: OtpPurpose,
    otp_code: &str,
) -> AppResult<()> {
    let col = db.col::<EmailOtpDoc>("email_otps");
    let now_ms = chrono::Utc::now().timestamp_millis();

    let Some(otp_doc) = col
        .find_one(doc! {
            "email": email,
            "purpose": purpose.as_str(),
            "consumed": false,
        })
        .sort(doc! { "created_at": -1 })
        .await?
    else {
        return Err(AppError::validation(
            "INVALID_OTP",
            "Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.",
        ));
    };

    if otp_doc.expires_at.timestamp_millis() <= now_ms {
        return Err(AppError::validation(
            "OTP_EXPIRED",
            "Mã OTP đã hết hạn (quá 5 phút). Vui lòng yêu cầu mã mới.",
        ));
    }

    let max_att = otp_doc.max_attempts.max(1);
    if otp_doc.attempts >= max_att {
        return Err(AppError::rate_limited(
            "Mã OTP đã bị khóa do nhập sai quá 5 lần. Vui lòng yêu cầu gửi mã OTP mới.",
        ));
    }

    let expected_hash = hash_otp(email, purpose.as_str(), otp_code, jwt_secret);
    if !constant_time_eq(&otp_doc.code_hash, &expected_hash) {
        let _ = col
            .update_one(
                doc! { "id": &otp_doc.id },
                doc! { "$inc": { "attempts": 1_i32 } },
            )
            .await;
        let next_attempts = otp_doc.attempts + 1;
        let remaining = max_att.saturating_sub(next_attempts);
        if remaining == 0 {
            return Err(AppError::rate_limited(
                "Bạn đã nhập sai mã OTP 5 lần. Mã này đã bị khóa, vui lòng yêu cầu mã mới.",
            ));
        }
        return Err(AppError::validation(
            "INVALID_OTP",
            format!("Mã OTP không chính xác. Bạn còn {remaining} lần thử."),
        ));
    }

    // Atomic verify & consume guard against concurrent replay
    let consume_res = col
        .update_one(
            doc! {
                "id": &otp_doc.id,
                "consumed": false,
                "attempts": { "$lt": max_att as i64 },
                "expires_at": { "$gt": BsonDateTime::now() }
            },
            doc! {
                "$set": {
                    "consumed": true,
                    "consumed_at": now_iso(),
                }
            },
        )
        .await?;

    if consume_res.modified_count == 0 {
        return Err(AppError::validation(
            "INVALID_OTP",
            "Mã OTP đã được sử dụng hoặc hết hạn. Vui lòng yêu cầu mã mới.",
        ));
    }

    Ok(())
}

/// `POST /api/auth/request-otp`
pub async fn request_otp(
    State(state): State<AppState>,
    ClientIp(ip): ClientIp,
    Json(req): Json<RequestOtpRequest>,
) -> AppResult<Json<RequestOtpResponse>> {
    let email = normalize_email(&req.email);
    if !is_valid_email(&email) {
        return Err(AppError::validation(
            "INVALID_EMAIL",
            "Địa chỉ email không hợp lệ. Vui lòng kiểm tra lại.",
        ));
    }
    let purpose = OtpPurpose::parse(&req.purpose).ok_or_else(|| {
        AppError::validation(
            "INVALID_PURPOSE",
            "Mục đích OTP phải là 'register' hoặc 'reset_password'.",
        )
    })?;

    // 1. Check in-memory sliding-window cooldown (60s) & hourly limit (5/h per email & per IP)
    if let Err((_wait, msg)) = state.otp_limiter.check_allowed(
        &email,
        &ip,
        OTP_COOLDOWN_SECONDS,
        OTP_MAX_PER_HOUR,
    ) {
        return Err(AppError::rate_limited(msg));
    }

    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    let otps = db.col::<EmailOtpDoc>("email_otps");

    // 2. Also verify MongoDB-backed 60s cooldown so restarts cannot bypass cooldown
    let now_ms = chrono::Utc::now().timestamp_millis();
    if let Some(latest) = otps
        .find_one(doc! { "email": &email, "purpose": purpose.as_str() })
        .sort(doc! { "created_at": -1 })
        .await?
    {
        let elapsed_ms = now_ms - latest.created_at.timestamp_millis();
        if elapsed_ms >= 0 && elapsed_ms < (OTP_COOLDOWN_SECONDS as i64 * 1000) {
            let wait = ((OTP_COOLDOWN_SECONDS as i64 * 1000 - elapsed_ms) / 1000).max(1);
            return Err(AppError::rate_limited(format!(
                "Vui lòng chờ {wait} giây trước khi yêu cầu gửi lại mã OTP."
            )));
        }
    }

    // 3. Domain account checks
    let recipient_name: Option<String> = match purpose {
        OtpPurpose::Register => {
            if users.find_one(doc! { "email": &email }).await?.is_some() {
                return Err(AppError::conflict(
                    "Email này đã được đăng ký tài khoản. Vui lòng đăng nhập hoặc dùng Quên mật khẩu.",
                ));
            }
            None
        }
        OtpPurpose::ResetPassword => {
            let user = users
                .find_one(doc! { "email": &email })
                .await?
                .ok_or_else(|| {
                    AppError::not_found(
                        "Không tìm thấy tài khoản nào được đăng ký bằng địa chỉ email này.",
                    )
                })?;
            if !user.is_active {
                return Err(AppError::forbidden(
                    "ACCOUNT_DISABLED",
                    "Tài khoản của bạn đang bị khóa. Vui lòng liên hệ quản trị viên.",
                ));
            }
            Some(user.full_name)
        }
    };

    // 4. Generate CSPRNG 6-digit OTP and store SHA-256 hash with 5-minute TTL
    let otp_code = generate_otp_6();
    let code_hash = hash_otp(
        &email,
        purpose.as_str(),
        &otp_code,
        state.config.effective_otp_pepper(),
    );
    let otp_id = Uuid::new_v4().to_string();

    // Invalidate previous unconsumed OTPs for same email+purpose
    let _ = otps
        .update_many(
            doc! { "email": &email, "purpose": purpose.as_str(), "consumed": false },
            doc! { "$set": { "consumed": true, "consumed_at": now_iso() } },
        )
        .await;

    let otp_doc = EmailOtpDoc {
        id: otp_id.clone(),
        email: email.clone(),
        purpose: purpose.as_str().to_string(),
        code_hash,
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        consumed: false,
        consumed_at: None,
        request_ip: ip.clone(),
        created_at: BsonDateTime::from_millis(now_ms),
        expires_at: BsonDateTime::from_millis(now_ms + OTP_TTL_SECONDS * 1000),
    };
    otps.insert_one(&otp_doc).await?;

    // 5. Deliver real email via Resend HTTPS API / SMTP fallback
    if let Err(err) = state
        .email
        .send_otp(&email, &otp_code, purpose, recipient_name.as_deref())
        .await
    {
        // Roll back OTP document so user is not stuck in cooldown when mail provider errors
        let _ = otps.delete_one(doc! { "id": &otp_id }).await;
        return Err(err);
    }

    state.otp_limiter.record_sent(&email, &ip);

    Ok(Json(RequestOtpResponse {
        sent: true,
        expires_in_seconds: OTP_TTL_SECONDS,
        cooldown_seconds: OTP_COOLDOWN_SECONDS,
    }))
}

/// `POST /api/auth/register` — Strictly requires verified Email OTP + education profile.
pub async fn register(
    State(state): State<AppState>,
    ClientIp(ip): ClientIp,
    headers: HeaderMap,
    Json(req): Json<RegisterRequest>,
) -> AppResult<Response> {
    let username = normalize_username(&req.username);
    if username.len() < 3 || username.len() > 40 {
        return Err(AppError::validation(
            "INVALID_USERNAME",
            "Tên đăng nhập phải từ 3 đến 40 ký tự.",
        ));
    }
    if !username
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.' || c == '-')
    {
        return Err(AppError::validation(
            "INVALID_USERNAME",
            "Tên đăng nhập chỉ được chứa chữ cái không dấu, số, dấu '_', '.', '-'.",
        ));
    }
    if req.password.len() < 6 {
        return Err(AppError::validation(
            "WEAK_PASSWORD",
            "Mật khẩu phải có ít nhất 6 ký tự.",
        ));
    }
    let full_name = req.full_name.trim().to_string();
    if full_name.is_empty() || full_name.chars().count() > 100 {
        return Err(AppError::validation(
            "INVALID_NAME",
            "Vui lòng nhập họ và tên hợp lệ (tối đa 100 ký tự).",
        ));
    }
    let email = normalize_email(&req.email);
    if !is_valid_email(&email) {
        return Err(AppError::validation(
            "INVALID_EMAIL",
            "Vui lòng nhập địa chỉ email hợp lệ để xác thực OTP.",
        ));
    }
    let otp_code = validate_otp_format(&req.otp_code)?;
    let role = parse_public_register_role(req.role.as_deref())?;
    let education_level = normalize_education_level(&req.education_level)?;
    let grade_level = req.grade_level.trim().to_string();
    if grade_level.is_empty() || grade_level.chars().count() > 60 {
        return Err(AppError::validation(
            "INVALID_GRADE_LEVEL",
            "Vui lòng chọn khối lớp hoặc bậc học của bạn.",
        ));
    }
    let school_name = req
        .school_name
        .map(|s| s.trim().chars().take(120).collect::<String>())
        .filter(|s| !s.is_empty());

    let db = state.db.get().await?;
    let users = db.col::<User>("users");

    // Pre-check duplicates BEFORE consuming OTP so a taken username doesn't waste a valid OTP
    if users.find_one(doc! { "username": &username }).await?.is_some() {
        return Err(AppError::conflict("Tên đăng nhập này đã được sử dụng."));
    }
    if users.find_one(doc! { "email": &email }).await?.is_some() {
        return Err(AppError::conflict("Email này đã được đăng ký."));
    }

    // Atomic OTP verification & consumption (NEVER creates unverified account!)
    verify_and_consume_otp(
        &db,
        state.config.effective_otp_pepper(),
        &email,
        OtpPurpose::Register,
        &otp_code,
    )
    .await?;

    let password_hash = hash_password_async(req.password.clone()).await?;
    let now = now_iso();
    let user = User {
        id: Uuid::new_v4().to_string(),
        username,
        email,
        full_name,
        role,
        password_hash,
        is_active: true,
        email_verified: true,
        education_level,
        grade_level,
        school_name,
        muted_until_ms: None,
        dashboard_layout: Vec::new(),
        default_graphics_tier: None,
        token_version: 0,
        created_at: now.clone(),
        updated_at: now,
    };

    users.insert_one(&user).await?;
    let token = sign_jwt(&user, &state.config.jwt_secret)?;
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .chars()
        .take(200)
        .collect::<String>();
    let refresh_cookie =
        issue_refresh_token_cookie(&state, &db, &user.id, None, &ua, &ip).await.ok();
    Ok(auth_response_with_cookie(
        AuthResponse {
            token,
            user: UserPublic::from(user),
        },
        refresh_cookie.as_deref(),
    ))
}

/// `POST /api/auth/reset-password` — Real Email OTP password reset + JWT invalidation via `token_version`.
pub async fn reset_password(
    State(state): State<AppState>,
    Json(req): Json<ResetPasswordRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let email = normalize_email(&req.email);
    if !is_valid_email(&email) {
        return Err(AppError::validation(
            "INVALID_EMAIL",
            "Địa chỉ email không hợp lệ.",
        ));
    }
    let otp_code = validate_otp_format(&req.otp_code)?;
    if req.new_password.len() < 6 {
        return Err(AppError::validation(
            "WEAK_PASSWORD",
            "Mật khẩu mới phải có ít nhất 6 ký tự.",
        ));
    }

    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    let user = users
        .find_one(doc! { "email": &email })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tài khoản gắn với email này."))?;

    if !user.is_active {
        return Err(AppError::forbidden(
            "ACCOUNT_DISABLED",
            "Tài khoản của bạn đang bị khóa. Vui lòng liên hệ quản trị viên.",
        ));
    }

    verify_and_consume_otp(
        &db,
        state.config.effective_otp_pepper(),
        &email,
        OtpPurpose::ResetPassword,
        &otp_code,
    )
    .await?;

    let new_hash = hash_password_async(req.new_password.clone()).await?;
    users
        .update_one(
            doc! { "id": &user.id },
            doc! {
                "$set": {
                    "password_hash": new_hash,
                    "email_verified": true,
                    "updated_at": now_iso(),
                },
                "$inc": { "token_version": 1_i32 }
            },
        )
        .await?;
    state.cache.invalidate_user(&user.id).await;
    let _ = db
        .collection::<RefreshTokenDoc>("refresh_tokens")
        .update_many(
            doc! { "user_id": &user.id, "revoked": false },
            doc! { "$set": { "revoked": true } },
        )
        .await;

    Ok(Json(serde_json::json!({
        "ok": true,
        "message": "Đặt lại mật khẩu thành công. Các phiên đăng nhập cũ đã được đăng xuất để bảo vệ tài khoản của bạn."
    })))
}

/// Strips HTML/script/style/svg/img tags, inline `on*=` event handlers, and dangerous URI schemes
/// from profile bio text so zero stored XSS can ever persist in MongoDB.
pub fn sanitize_profile_bio(raw: &str) -> String {
    use regex::Regex;
    use std::sync::OnceLock;

    static RE_BLOCKS: OnceLock<Regex> = OnceLock::new();
    static RE_TAGS: OnceLock<Regex> = OnceLock::new();
    static RE_HANDLERS: OnceLock<Regex> = OnceLock::new();
    static RE_SCHEMES: OnceLock<Regex> = OnceLock::new();

    let re_blocks = RE_BLOCKS.get_or_init(|| {
        Regex::new(r"(?is)<\s*(script|style|iframe|object|embed|svg)[^>]*>.*?<\s*/\s*(script|style|iframe|object|embed|svg)\s*>")
            .expect("valid block regex")
    });
    let re_tags = RE_TAGS.get_or_init(|| {
        Regex::new(r"(?is)<[^>]*>").expect("valid tag regex")
    });
    let re_handlers = RE_HANDLERS.get_or_init(|| {
        Regex::new(r"(?i)\bon[a-z]{2,20}\s*=\s*[^\s>]*").expect("valid handler regex")
    });
    let re_schemes = RE_SCHEMES.get_or_init(|| {
        Regex::new(r"(?i)\b(?:javascript|vbscript|data\s*:\s*text/html)\s*:?").expect("valid scheme regex")
    });

    let step1 = re_blocks.replace_all(raw, "");
    let step2 = re_tags.replace_all(&step1, "");
    let step3 = re_handlers.replace_all(&step2, "");
    let step4 = re_schemes.replace_all(&step3, "");
    let step5: String = step4
        .chars()
        .filter(|&c| !c.is_control() && c != '<' && c != '>')
        .collect();
    step5
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(240)
        .collect()
}

/// `PATCH /api/auth/profile` — Update display name & education metadata.
pub async fn update_profile(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UpdateProfileRequest>,
) -> AppResult<Json<UserPublic>> {
    let mut set_doc = doc! { "updated_at": now_iso() };

    if let Some(full_name) = req.full_name {
        let trimmed = full_name.trim();
        if trimmed.is_empty() || trimmed.chars().count() > 100 {
            return Err(AppError::validation(
                "INVALID_NAME",
                "Họ và tên phải từ 1 đến 100 ký tự.",
            ));
        }
        set_doc.insert("full_name", trimmed);
    }

    if let Some(edu) = req.education_level {
        let normalized = normalize_education_level(&edu)?;
        set_doc.insert("education_level", normalized);
    }

    if let Some(grade) = req.grade_level {
        let trimmed = grade.trim();
        if trimmed.chars().count() > 60 {
            return Err(AppError::validation(
                "INVALID_GRADE_LEVEL",
                "Khối lớp tối đa 60 ký tự.",
            ));
        }
        set_doc.insert("grade_level", trimmed);
    }

    if let Some(school) = req.school_name {
        let trimmed: String = school.trim().chars().take(120).collect();
        if trimmed.is_empty() {
            set_doc.insert("school_name", mongodb::bson::Bson::Null);
        } else {
            set_doc.insert("school_name", trimmed);
        }
    }

    if let Some(tier) = req.default_graphics_tier {
        if !(1..=5).contains(&tier) {
            return Err(AppError::validation(
                "INVALID_GRAPHICS_TIER",
                "Mức đồ họa phải từ 1 đến 5.",
            ));
        }
        set_doc.insert("default_graphics_tier", tier as i32);
    }

    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    users
        .update_one(doc! { "id": &auth.user.id }, doc! { "$set": set_doc })
        .await?;

    // Persist social profile metadata (bio, privacy, 3-5 showcased badges) on user_wallets cleanly
    let mut wallet_set = doc! {};
    if let Some(bio) = req.bio {
        let clean_bio = sanitize_profile_bio(&bio);
        wallet_set.insert("bio", clean_bio);
    }
    if let Some(privacy) = req.profile_privacy {
        let normalized = match privacy.trim().to_ascii_lowercase().as_str() {
            "friends" | "friends_only" => "friends_only",
            "private" | "hide_stats" => "hide_stats",
            _ => "public",
        };
        wallet_set.insert("profile_privacy", normalized);
    }
    if let Some(badges) = req.showcased_badges {
        let clean_badges: Vec<String> = badges
            .into_iter()
            .map(|b| b.trim().to_string())
            .filter(|b| !b.is_empty() && b.len() <= 80)
            .take(5)
            .collect();
        wallet_set.insert("showcased_badges", clean_badges);
    }
    if !wallet_set.is_empty() {
        let _ = crate::routes::economy::get_or_init_wallet(&db, &auth.user.id).await;
        wallet_set.insert("updated_at", now_iso());
        let _ = db
            .col::<crate::models_v3::UserWalletDoc>("user_wallets")
            .update_one(doc! { "user_id": &auth.user.id }, doc! { "$set": wallet_set })
            .await;
    }

    state.cache.invalidate_user(&auth.user.id).await;

    let updated = users
        .find_one(doc! { "id": &auth.user.id })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tài khoản."))?;

    Ok(Json(UserPublic::from(updated)))
}

fn is_https_cookie(state: &AppState) -> bool {
    state
        .config
        .app_public_url
        .trim()
        .to_ascii_lowercase()
        .starts_with("https://")
}

async fn issue_refresh_token_cookie(
    state: &AppState,
    db: &Database,
    user_id: &str,
    existing_family_id: Option<String>,
    user_agent: &str,
    ip: &str,
) -> AppResult<String> {
    let raw_token = generate_refresh_token();
    let token_hash = hash_refresh_token(&raw_token, &state.config.jwt_secret);
    let now_dt = chrono::Utc::now();
    let now_ms = now_dt.timestamp_millis();
    let exp_ms = now_ms + REFRESH_TOKEN_TTL_SECONDS * 1000;
    let family_id = existing_family_id.unwrap_or_else(|| Uuid::new_v4().to_string());

    let rec = RefreshTokenDoc {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        family_id,
        token_hash,
        user_agent: user_agent.to_string(),
        ip: ip.to_string(),
        revoked: false,
        replaced_by: None,
        created_at: now_dt.to_rfc3339(),
        created_at_ms: now_ms,
        expires_at: BsonDateTime::from_millis(exp_ms),
        expires_at_ms: exp_ms,
    };
    db.collection::<RefreshTokenDoc>("refresh_tokens")
        .insert_one(&rec)
        .await?;
    Ok(build_refresh_cookie(
        &raw_token,
        REFRESH_TOKEN_TTL_SECONDS,
        is_https_cookie(state),
    ))
}

fn auth_response_with_cookie(body: AuthResponse, cookie_val: Option<&str>) -> Response {
    let mut resp = Json(body).into_response();
    if let Some(c) = cookie_val {
        if let Ok(hv) = HeaderValue::from_str(c) {
            resp.headers_mut().append(header::SET_COOKIE, hv);
        }
    }
    resp
}

pub async fn login(
    State(state): State<AppState>,
    ClientIp(ip): ClientIp,
    headers: HeaderMap,
    Json(req): Json<LoginRequest>,
) -> AppResult<Response> {
    let identifier = req.username.trim().to_ascii_lowercase();
    if identifier.is_empty() || req.password.is_empty() {
        return Err(AppError::bad_request(
            "Vui lòng nhập tên đăng nhập/email và mật khẩu.",
        ));
    }

    let db = state.db.get().await?;
    let users = db.col::<User>("users");
    let user = users
        .find_one(doc! {
            "$or": [
                { "username": &identifier },
                { "email": &identifier }
            ]
        })
        .await?
        .ok_or_else(|| AppError::unauthorized("Sai tên đăng nhập hoặc mật khẩu."))?;

    if !verify_password_async(req.password.clone(), user.password_hash.clone()).await {
        return Err(AppError::unauthorized("Sai tên đăng nhập hoặc mật khẩu."));
    }
    if !user.is_active {
        return Err(AppError::forbidden(
            "ACCOUNT_DISABLED",
            "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.",
        ));
    }

    let token = sign_jwt(&user, &state.config.jwt_secret)?;
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .chars()
        .take(200)
        .collect::<String>();
    let refresh_cookie =
        issue_refresh_token_cookie(&state, &db, &user.id, None, &ua, &ip).await.ok();

    Ok(auth_response_with_cookie(
        AuthResponse {
            token,
            user: UserPublic::from(user),
        },
        refresh_cookie.as_deref(),
    ))
}

/// `POST /api/auth/refresh` — Rotates HttpOnly `SameSite=Lax` refresh token cookie with reuse revocation.
pub async fn refresh_session(
    State(state): State<AppState>,
    ClientIp(ip): ClientIp,
    headers: HeaderMap,
) -> AppResult<Response> {
    let raw_token = extract_refresh_token_from_headers(&headers)
        .ok_or_else(|| AppError::unauthorized("Không tìm thấy phiên làm mới đăng nhập."))?;

    let db = state.db.get().await?;
    let col = db.collection::<RefreshTokenDoc>("refresh_tokens");
    let token_hash = hash_refresh_token(&raw_token, &state.config.jwt_secret);
    let now_ms = chrono::Utc::now().timestamp_millis();

    let Some(existing) = col.find_one(doc! { "token_hash": &token_hash }).await? else {
        return Err(AppError::unauthorized("Phiên đăng nhập không hợp lệ hoặc đã bị thu hồi."));
    };

    // Reuse detection: a previously rotated/revoked token was replayed -> revoke ENTIRE token family!
    if existing.revoked {
        let _ = col
            .update_many(
                doc! { "family_id": &existing.family_id },
                doc! { "$set": { "revoked": true } },
            )
            .await;
        tracing::warn!(
            user_id = %existing.user_id,
            family_id = %existing.family_id,
            "Refresh token reuse detected; revoked entire session family"
        );
        return Err(AppError::unauthorized(
            "Phát hiện tái sử dụng phiên đăng nhập. Toàn bộ phiên liên quan đã bị thu hồi để bảo vệ tài khoản.",
        ));
    }

    if existing.expires_at_ms <= now_ms {
        let _ = col
            .update_one(
                doc! { "id": &existing.id },
                doc! { "$set": { "revoked": true } },
            )
            .await;
        return Err(AppError::unauthorized("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
    }

    let new_token_id = Uuid::new_v4().to_string();
    // Atomic rotation gate: ONLY ONE concurrent refresh wins
    let rotated = col
        .update_one(
            doc! { "id": &existing.id, "revoked": false },
            doc! {
                "$set": {
                    "revoked": true,
                    "replaced_by": &new_token_id,
                }
            },
        )
        .await?;

    if rotated.modified_count == 0 {
        let _ = col
            .update_many(
                doc! { "family_id": &existing.family_id },
                doc! { "$set": { "revoked": true } },
            )
            .await;
        return Err(AppError::unauthorized(
            "Phiên làm mới đã được sử dụng. Vui lòng đăng nhập lại.",
        ));
    }

    let user = db
        .col::<User>("users")
        .find_one(doc! { "id": &existing.user_id })
        .await?
        .ok_or_else(|| AppError::unauthorized("Tài khoản không còn tồn tại."))?;
    if !user.is_active {
        return Err(AppError::forbidden(
            "ACCOUNT_DISABLED",
            "Tài khoản của bạn đã bị khóa.",
        ));
    }

    let next_raw = generate_refresh_token();
    let next_hash = hash_refresh_token(&next_raw, &state.config.jwt_secret);
    let now_dt = chrono::Utc::now();
    let next_exp_ms = now_dt.timestamp_millis() + REFRESH_TOKEN_TTL_SECONDS * 1000;
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .chars()
        .take(200)
        .collect::<String>();

    let next_doc = RefreshTokenDoc {
        id: new_token_id,
        user_id: user.id.clone(),
        family_id: existing.family_id,
        token_hash: next_hash,
        user_agent: ua,
        ip,
        revoked: false,
        replaced_by: None,
        created_at: now_dt.to_rfc3339(),
        created_at_ms: now_dt.timestamp_millis(),
        expires_at: BsonDateTime::from_millis(next_exp_ms),
        expires_at_ms: next_exp_ms,
    };
    col.insert_one(&next_doc).await?;

    let access_token = sign_jwt(&user, &state.config.jwt_secret)?;
    let cookie = build_refresh_cookie(&next_raw, REFRESH_TOKEN_TTL_SECONDS, is_https_cookie(&state));

    let mut resp = Json(serde_json::json!({
        "ok": true,
        "token": access_token,
        "user": UserPublic::from(user),
    }))
    .into_response();
    if let Ok(hv) = HeaderValue::from_str(&cookie) {
        resp.headers_mut().append(header::SET_COOKIE, hv);
    }
    Ok(resp)
}

/// `POST /api/auth/logout` — Revokes active refresh token family, evicts L1 user session cache immediately,
/// and clears HttpOnly refresh cookie.
pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let mut logout_user_id: Option<String> = extract_bearer_from_headers(&headers)
        .and_then(|tok| verify_jwt(&tok, &state.config.jwt_secret).ok())
        .map(|claims| claims.sub);

    if let Some(raw_token) = extract_refresh_token_from_headers(&headers) {
        if let Ok(db) = state.db.get().await {
            let token_hash = hash_refresh_token(&raw_token, &state.config.jwt_secret);
            let col = db.collection::<RefreshTokenDoc>("refresh_tokens");
            if let Ok(Some(rec)) = col.find_one(doc! { "token_hash": &token_hash }).await {
                if logout_user_id.is_none() {
                    logout_user_id = Some(rec.user_id.clone());
                }
                let _ = col
                    .update_many(
                        doc! { "family_id": &rec.family_id },
                        doc! { "$set": { "revoked": true } },
                    )
                    .await;
            }
        }
    }

    if let Some(uid) = logout_user_id {
        state.cache.invalidate_user(&uid).await;
    }

    let clear_cookie = build_clear_refresh_cookie(is_https_cookie(&state));
    let mut resp = Json(serde_json::json!({
        "ok": true,
        "message": "Đã đăng xuất thành công.",
    }))
    .into_response();
    if let Ok(hv) = HeaderValue::from_str(&clear_cookie) {
        resp.headers_mut().append(header::SET_COOKIE, hv);
    }
    Ok(resp)
}

pub async fn me(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> Response {
    let cache_warm = state.cache.wallet_hot_cache.contains_key(&auth.user.id);
    let exam_equipped = match state.db.get().await {
        Ok(db) => load_user_exam_loadout_cached(&state, &db, &auth.user.id).await,
        Err(_) => ExamEquippedLoadout::default(),
    };
    let equipped_exam_loadout = exam_equipped.to_canonical();
    let body = MeResponse {
        user: UserPublic::from(auth.user),
        exam_equipped,
        equipped_exam_loadout,
    };
    json_response_with_etag(
        &headers,
        &body,
        CachePolicy::PRIVATE_REVALIDATE,
        Some(if cache_warm { "HIT" } else { "MISS" }),
    )
}

pub async fn change_password(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<ChangePasswordRequest>,
) -> AppResult<Json<serde_json::Value>> {
    if !verify_password_async(req.current_password.clone(), auth.user.password_hash.clone()).await {
        return Err(AppError::bad_request("Mật khẩu hiện tại không chính xác."));
    }
    if req.new_password.len() < 6 {
        return Err(AppError::validation(
            "WEAK_PASSWORD",
            "Mật khẩu mới phải có ít nhất 6 ký tự.",
        ));
    }

    let db = state.db.get().await?;
    let new_hash = hash_password_async(req.new_password.clone()).await?;
    db.col::<User>("users")
        .update_one(
            doc! { "id": &auth.user.id },
            doc! { "$set": { "password_hash": new_hash, "updated_at": now_iso() } },
        )
        .await?;
    state.cache.invalidate_user(&auth.user.id).await;
    let _ = db
        .collection::<RefreshTokenDoc>("refresh_tokens")
        .update_many(
            doc! { "user_id": &auth.user.id, "revoked": false },
            doc! { "$set": { "revoked": true } },
        )
        .await;

    Ok(Json(
        serde_json::json!({ "ok": true, "message": "Đổi mật khẩu thành công." }),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_education_level_and_otp_format() {
        assert_eq!(normalize_education_level("thpt").unwrap(), "THPT");
        assert_eq!(normalize_education_level("TIEU_HOC").unwrap(), "TIEU_HOC");
        assert!(normalize_education_level("INVALID").is_err());

        assert_eq!(validate_otp_format(" 012345 ").unwrap(), "012345");
        assert!(validate_otp_format("12345").is_err());
        assert!(validate_otp_format("12345a").is_err());
    }

    #[test]
    fn sanitize_profile_bio_strips_scripts_img_onerror_and_javascript_uri() {
        let dirty = "Xin chào <script>alert(1)</script><img src=x onerror=alert(2)> học sinh!";
        let clean = sanitize_profile_bio(dirty);
        assert!(!clean.to_ascii_lowercase().contains("<script"));
        assert!(!clean.to_ascii_lowercase().contains("onerror"));
        assert!(!clean.contains('<') && !clean.contains('>'));
        assert!(clean.contains("Xin chào") && clean.contains("học sinh!"));

        let js_uri = "Click javascript:alert(9) onmouseover=evil() ok";
        let clean_js = sanitize_profile_bio(js_uri);
        assert!(!clean_js.to_ascii_lowercase().contains("javascript:"));
        assert!(!clean_js.to_ascii_lowercase().contains("onmouseover="));
    }
}
