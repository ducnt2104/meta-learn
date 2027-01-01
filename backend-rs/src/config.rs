use argon2::password_hash::rand_core::{OsRng, RngCore};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use std::env;
use std::path::PathBuf;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub port: u16,
    pub app_public_url: String,
    pub mongodb_uri: Option<String>,
    pub mongodb_db_name: String,
    #[allow(dead_code)]
    pub mongodb_min_pool_size: u32,
    #[allow(dead_code)]
    pub mongodb_max_pool_size: u32,
    pub mongodb_max_idle_secs: u64,
    pub gemini_api_keys: Vec<String>,
    pub gemini_model: String,
    pub gemini_fast_model: String,
    pub gemini_deep_model: String,
    pub gemini_fallback_models: Vec<String>,
    pub jwt_secret: String,
    pub jwt_ephemeral: bool,
    pub guest_session_secret: String,
    pub mlc_daily_cap: i64,
    pub mlc_min_submit_duration_sec: u64,
    pub admin_init_username: Option<String>,
    pub admin_init_password: Option<String>,
    pub admin_init_email: Option<String>,
    pub otp_pepper: Option<String>,
    pub otp_provider: String,
    pub otp_webhook_url: Option<String>,
    pub otp_webhook_secret: Option<String>,
    pub resend_api_key: Option<String>,
    pub resend_from_email: String,
    pub smtp_host: Option<String>,
    pub smtp_port: u16,
    pub smtp_user: Option<String>,
    pub smtp_pass: Option<String>,
    pub smtp_from: Option<String>,
    #[allow(dead_code)]
    pub media_storage_dir: Option<PathBuf>,
    #[allow(dead_code)]
    pub s3_endpoint: Option<String>,
    #[allow(dead_code)]
    pub s3_bucket: Option<String>,
    #[allow(dead_code)]
    pub s3_access_key: Option<String>,
    #[allow(dead_code)]
    pub s3_secret_key: Option<String>,
    #[allow(dead_code)]
    pub cloudinary_url: Option<String>,
    pub static_dir: PathBuf,
    pub cors_origin: String,
}

fn opt_env(key: &str) -> Option<String> {
    env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

impl AppConfig {
    pub fn from_env() -> Self {
        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.trim().parse::<u16>().ok())
            .unwrap_or(8080);

        let app_public_url = opt_env("APP_PUBLIC_URL")
            .map(|u| u.trim_end_matches('/').to_string())
            .unwrap_or_else(|| format!("http://localhost:{port}"));

        let mongodb_uri = opt_env("MONGODB_URI");

        let mongodb_db_name = opt_env("MONGODB_DB_NAME")
            .or_else(|| mongodb_uri.as_deref().and_then(extract_db_name_from_uri))
            .unwrap_or_else(|| "metalearn_ai".to_string());

        let mongodb_min_pool_size = env::var("MONGODB_MIN_POOL_SIZE")
            .ok()
            .and_then(|v| v.trim().parse::<u32>().ok())
            .unwrap_or(4)
            .clamp(1, 50);

        let mongodb_max_pool_size = env::var("MONGODB_MAX_POOL_SIZE")
            .ok()
            .and_then(|v| v.trim().parse::<u32>().ok())
            .unwrap_or(20)
            .clamp(mongodb_min_pool_size, 200);

        let mongodb_max_idle_secs = env::var("MONGODB_MAX_IDLE_SECS")
            .ok()
            .and_then(|v| v.trim().parse::<u64>().ok())
            .unwrap_or(300)
            .clamp(60, 600);

        let gemini_api_keys = resolve_gemini_keys_from_raw(
            env::var("GEMINI_API_KEYS").ok().as_deref(),
            env::var("GEMINI_API_KEY").ok().as_deref(),
        );

        let (gemini_model, gemini_fast_model, gemini_deep_model, gemini_fallback_models) =
            resolve_gemini_models_from_raw(
                opt_env("GEMINI_MODEL").as_deref(),
                opt_env("GEMINI_FAST_MODEL").as_deref(),
                opt_env("GEMINI_DEEP_MODEL").as_deref(),
                opt_env("GEMINI_FALLBACK_MODELS").as_deref(),
            );

        let (jwt_secret, jwt_ephemeral) = match opt_env("JWT_SECRET").filter(|v| v.len() >= 16) {
            Some(secret) => (secret, false),
            None => {
                let mut bytes = [0u8; 48];
                OsRng.fill_bytes(&mut bytes);
                (URL_SAFE_NO_PAD.encode(bytes), true)
            }
        };

        let guest_session_secret = opt_env("GUEST_SESSION_SECRET")
            .filter(|v| v.len() >= 16)
            .unwrap_or_else(|| {
                use sha2::{Digest, Sha256};
                let mut h = Sha256::new();
                h.update(b"metalearn-guest-session-secret-v1:");
                h.update(jwt_secret.as_bytes());
                hex::encode(h.finalize())
            });

        let mlc_daily_cap = env::var("MLC_DAILY_CAP")
            .ok()
            .and_then(|v| v.trim().parse::<i64>().ok())
            .unwrap_or(500)
            .clamp(50, 100_000);

        let mlc_min_submit_duration_sec = env::var("MLC_MIN_SUBMIT_DURATION_SEC")
            .ok()
            .and_then(|v| v.trim().parse::<u64>().ok())
            .unwrap_or(10)
            .clamp(1, 300);

        // Zero hardcoded default admin credentials — bootstrap ONLY when explicitly provided via env!
        let admin_init_username = opt_env("ADMIN_INIT_USERNAME");
        let admin_init_password = opt_env("ADMIN_INIT_PASSWORD");
        let admin_init_email = opt_env("ADMIN_INIT_EMAIL");

        let otp_pepper = opt_env("OTP_PEPPER");
        let otp_provider = opt_env("OTP_PROVIDER")
            .map(|v| v.to_ascii_lowercase())
            .unwrap_or_else(|| "auto".to_string());
        let otp_webhook_url = opt_env("OTP_WEBHOOK_URL");
        let otp_webhook_secret = opt_env("OTP_WEBHOOK_SECRET");

        let resend_api_key = opt_env("RESEND_API_KEY");
        let smtp_host = opt_env("SMTP_HOST");
        let smtp_port = env::var("SMTP_PORT")
            .ok()
            .and_then(|v| v.trim().parse::<u16>().ok())
            .unwrap_or(587);
        let smtp_user = opt_env("SMTP_USER");
        let smtp_pass = opt_env("SMTP_PASS");
        let smtp_from = opt_env("SMTP_FROM");
        let resend_from_email = opt_env("RESEND_FROM_EMAIL")
            .or_else(|| smtp_from.clone())
            .unwrap_or_else(|| "MetaLearn AI <no-reply@metalearn.vn>".to_string());

        let media_storage_dir = opt_env("MEDIA_STORAGE_DIR").map(PathBuf::from);
        let s3_endpoint = opt_env("S3_ENDPOINT");
        let s3_bucket = opt_env("S3_BUCKET");
        let s3_access_key = opt_env("S3_ACCESS_KEY");
        let s3_secret_key = opt_env("S3_SECRET_KEY");
        let cloudinary_url = opt_env("CLOUDINARY_URL");

        let static_dir = resolve_static_dir(opt_env("STATIC_DIR"));
        let cors_origin = opt_env("CORS_ORIGIN").unwrap_or_else(|| "*".to_string());

        Self {
            port,
            app_public_url,
            mongodb_uri,
            mongodb_db_name,
            mongodb_min_pool_size,
            mongodb_max_pool_size,
            mongodb_max_idle_secs,
            gemini_api_keys,
            gemini_model,
            gemini_fast_model,
            gemini_deep_model,
            gemini_fallback_models,
            jwt_secret,
            jwt_ephemeral,
            guest_session_secret,
            mlc_daily_cap,
            mlc_min_submit_duration_sec,
            admin_init_username,
            admin_init_password,
            admin_init_email,
            otp_pepper,
            otp_provider,
            otp_webhook_url,
            otp_webhook_secret,
            resend_api_key,
            resend_from_email,
            smtp_host,
            smtp_port,
            smtp_user,
            smtp_pass,
            smtp_from,
            media_storage_dir,
            s3_endpoint,
            s3_bucket,
            s3_access_key,
            s3_secret_key,
            cloudinary_url,
            static_dir,
            cors_origin,
        }
    }

    pub fn effective_otp_pepper(&self) -> &str {
        self.otp_pepper
            .as_deref()
            .unwrap_or(self.jwt_secret.as_str())
    }

    pub fn has_email_transport(&self) -> bool {
        self.otp_webhook_url.is_some()
            || self.resend_api_key.is_some()
            || (self.smtp_host.is_some() && self.smtp_user.is_some() && self.smtp_pass.is_some())
    }
}

fn resolve_static_dir(configured: Option<String>) -> PathBuf {
    if let Some(dir) = configured
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
    {
        let path = PathBuf::from(dir);
        if path.exists() {
            return path;
        }
        let fallback = PathBuf::from("../frontend/dist");
        if fallback.exists() {
            return fallback;
        }
        return path;
    }

    let primary = PathBuf::from("./static");
    if primary.exists() {
        return primary;
    }
    let fallback = PathBuf::from("../frontend/dist");
    if fallback.exists() {
        return fallback;
    }
    primary
}

fn extract_db_name_from_uri(uri: &str) -> Option<String> {
    let without_scheme = uri.split("://").nth(1)?;
    let after_host = without_scheme.split('/').nth(1)?;
    let db_part = after_host.split('?').next()?.trim();
    if db_part.is_empty() {
        None
    } else {
        Some(db_part.to_string())
    }
}

pub fn resolve_gemini_keys_from_raw(
    keys_env: Option<&str>,
    single_key_env: Option<&str>,
) -> Vec<String> {
    let mut keys = keys_env
        .map(crate::gemini::parse_gemini_api_keys)
        .unwrap_or_default();
    if keys.is_empty() {
        if let Some(single) = single_key_env {
            keys = crate::gemini::parse_gemini_api_keys(single);
        }
    }
    keys
}

pub fn resolve_gemini_models_from_raw(
    model_env: Option<&str>,
    fast_env: Option<&str>,
    deep_env: Option<&str>,
    fallback_env: Option<&str>,
) -> (String, String, String, Vec<String>) {
    let resolve_one = |raw: Option<&str>, default_val: &str| -> String {
        if let Some(candidate) = raw.and_then(crate::gemini::normalize_gemini_model_name) {
            if !crate::gemini::is_deprecated_gemini_model(&candidate) {
                return candidate;
            }
            tracing::warn!(
                configured_model = %candidate,
                fallback_model = %default_val,
                "Ignoring deprecated Gemini model from environment; defaulting to modern model"
            );
        }
        default_val.to_string()
    };

    let primary = resolve_one(model_env, crate::gemini::DEFAULT_PRIMARY_MODEL);
    let fast = resolve_one(fast_env, &primary);
    let deep = resolve_one(deep_env, &primary);
    let fallbacks = fallback_env
        .map(crate::gemini::parse_gemini_model_list)
        .filter(|v| !v.is_empty())
        .unwrap_or_else(crate::gemini::default_fallback_models);

    (primary, fast, deep, fallbacks)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_db_name_from_uri() {
        assert_eq!(
            extract_db_name_from_uri(
                "mongodb+srv://u:p@cluster.mongodb.net/my_db?retryWrites=true"
            ),
            Some("my_db".to_string())
        );
        assert_eq!(
            extract_db_name_from_uri("mongodb://localhost:27017/"),
            None
        );
        assert_eq!(
            extract_db_name_from_uri("mongodb://localhost:27017/metalearn?authSource=admin"),
            Some("metalearn".to_string())
        );
    }

    #[test]
    fn resolves_gemini_keys_with_fallback_to_single_env() {
        let multi = resolve_gemini_keys_from_raw(
            Some(" \"AIzaKeyOne\" ; 'AIzaKeyTwo',\r\nAIzaKeyOne ; "),
            Some("AIzaFallbackShouldNotBeUsed"),
        );
        assert_eq!(multi, vec!["AIzaKeyOne", "AIzaKeyTwo"]);

        let single = resolve_gemini_keys_from_raw(Some("  ; , \n "), Some(" \"AIzaSingleKey\" "));
        assert_eq!(single, vec!["AIzaSingleKey"]);

        let none = resolve_gemini_keys_from_raw(None, Some("   "));
        assert!(none.is_empty());
    }

    #[test]
    fn resolves_gemini_models_and_rejects_deprecated_1_5_defaults() {
        let (primary, fast, deep, fallbacks) = resolve_gemini_models_from_raw(
            Some("gemini-1.5-flash"),
            Some("gemini-1.5-pro"),
            None,
            None,
        );
        assert_eq!(primary, "gemini-2.5-flash");
        assert_eq!(fast, "gemini-2.5-flash");
        assert_eq!(deep, "gemini-2.5-flash");
        assert!(fallbacks.iter().any(|m| m == "gemini-2.5-flash"));
        assert!(fallbacks.iter().any(|m| m == "gemini-2.0-flash"));
        assert!(fallbacks.iter().any(|m| m == "gemini-2.5-pro"));
        assert!(!fallbacks.iter().any(|m| m.starts_with("gemini-1.5")));
    }
}
