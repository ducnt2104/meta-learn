#![allow(dead_code)]

use crate::db_collections::ConsolidatedDbExt;
use crate::config::AppConfig;
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, ExamMedia};
use base64::{engine::general_purpose::STANDARD, Engine};
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use mongodb::Database;
use serde::Serialize;
use serde_json::json;
use std::path::Path;
use std::time::Duration;
use uuid::Uuid;

pub const MAX_MEDIA_BYTES: usize = 5 * 1024 * 1024; // 5MB per image
const CLOUDINARY_INCOMING_TRANSFORMATION: &str = "c_limit,w_1920,h_1920";
const CLOUDINARY_DELIVERY_TRANSFORMATION: &str = "f_auto,q_auto:good,dpr_auto";

#[derive(Debug, Clone, Serialize)]
pub struct SavedMedia {
    pub id: String,
    pub url: String,
    pub mime_type: String,
    pub size_bytes: usize,
    pub storage_backend: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub external_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cloudinary_public_id: Option<String>,
}

#[derive(Debug, Clone)]
pub struct LoadedMedia {
    pub id: String,
    pub mime_type: String,
    pub bytes: Vec<u8>,
    pub external_url: Option<String>,
}

#[derive(Debug, Clone)]
pub enum MediaServeResult {
    /// 302 redirect directly to optimized Cloudinary CDN delivery URL (zero bytes proxied through 512MB RAM).
    Redirect { location: String },
    /// Binary payload served from persistent disk or legacy base64 record.
    Bytes(LoadedMedia),
}

/// Inserts Cloudinary delivery optimization transforms (`f_auto,q_auto:good,dpr_auto`)
/// directly after `/upload/` when missing so clients receive WebP/AVIF straight from Cloudinary CDN.
pub fn optimize_cloudinary_delivery_url(raw_url: &str) -> String {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let lower = trimmed.to_ascii_lowercase();
    if !lower.contains("res.cloudinary.com") {
        return trimmed.to_string();
    }
    if lower.contains("f_auto") {
        return trimmed.to_string();
    }
    if let Some(pos) = trimmed.find("/upload/") {
        let split_at = pos + "/upload/".len();
        let (prefix, suffix) = trimmed.split_at(split_at);
        return format!("{prefix}{CLOUDINARY_DELIVERY_TRANSFORMATION}/{suffix}");
    }
    trimmed.to_string()
}

/// Extracts Cloudinary `public_id` (e.g. `metalearn_media/<uuid>`) from a standard delivery URL.
pub fn extract_cloudinary_public_id_from_url(url: &str) -> Option<String> {
    let trimmed = url.trim();
    let idx = trimmed.find("/upload/")?;
    let after = &trimmed[idx + "/upload/".len()..];
    let after_no_query = after.split('?').next().unwrap_or(after);
    let mut segments: Vec<&str> = after_no_query
        .split('/')
        .filter(|s| !s.is_empty())
        .collect();
    if segments.is_empty() {
        return None;
    }
    // Strip leading transformation segments (contain commas or `f_auto`/`c_limit`/`q_auto`) and version segment (`v123456`)
    while let Some(&first) = segments.first() {
        let is_version = first.starts_with('v')
            && first.len() > 1
            && first[1..].chars().all(|c| c.is_ascii_digit());
        let is_transform = first.contains(',')
            || first.starts_with("f_")
            || first.starts_with("q_")
            || first.starts_with("c_")
            || first.starts_with("w_")
            || first.starts_with("h_")
            || first.starts_with("dpr_");
        if is_version || is_transform {
            segments.remove(0);
        } else {
            break;
        }
    }
    if segments.is_empty() {
        return None;
    }
    let joined = segments.join("/");
    let without_ext = match joined.rsplit_once('.') {
        Some((stem, ext))
            if matches!(
                ext.to_ascii_lowercase().as_str(),
                "png" | "jpg" | "jpeg" | "webp" | "gif" | "avif"
            ) =>
        {
            stem.to_string()
        }
        _ => joined,
    };
    if without_ext.is_empty() {
        None
    } else {
        Some(without_ext)
    }
}

/// Validates image bytes against strict MIME allowlist + magic header signatures.
/// Returns `(canonical_mime_type, safe_extension)`.
pub fn validate_image_bytes(
    claimed_mime: &str,
    bytes: &[u8],
) -> AppResult<(&'static str, &'static str)> {
    if bytes.is_empty() {
        return Err(AppError::validation("EMPTY_IMAGE", "Tệp hình ảnh trống."));
    }
    if bytes.len() > MAX_MEDIA_BYTES {
        return Err(AppError::validation(
            "MEDIA_TOO_LARGE",
            "Ảnh vượt quá dung lượng tối đa 5MB.",
        ));
    }

    let sniffed = sniff_image_magic(bytes).ok_or_else(|| {
        AppError::validation(
            "IMAGE_ONLY",
            "Chỉ chấp nhận định dạng ảnh hợp lệ: PNG, JPEG, WEBP hoặc GIF.",
        )
    })?;

    let normalized_claim = claimed_mime.trim().to_ascii_lowercase();
    if !normalized_claim.is_empty()
        && normalized_claim != "application/octet-stream"
        && !matches!(
            normalized_claim.as_str(),
            "image/png" | "image/jpeg" | "image/jpg" | "image/webp" | "image/gif"
        )
    {
        return Err(AppError::validation(
            "INVALID_MIME",
            "MIME type không nằm trong danh sách ảnh được phép (PNG, JPEG, WEBP, GIF).",
        ));
    }

    Ok(sniffed)
}

/// Strict exam-figure image validator (`POST /api/exams/media/upload`):
/// Allows ONLY `image/webp`, `image/png`, `image/jpeg` up to 5 MB with verified magic bytes.
pub fn validate_exam_image_bytes(
    claimed_mime: &str,
    bytes: &[u8],
) -> AppResult<(&'static str, &'static str)> {
    if bytes.is_empty() {
        return Err(AppError::validation("EMPTY_IMAGE", "Tệp hình ảnh trống."));
    }
    if bytes.len() > MAX_MEDIA_BYTES {
        return Err(AppError::validation(
            "MEDIA_TOO_LARGE",
            "Ảnh vượt quá dung lượng tối đa 5MB.",
        ));
    }

    let sniffed = match sniff_image_magic(bytes) {
        Some(("image/png", ext)) => ("image/png", ext),
        Some(("image/jpeg", ext)) => ("image/jpeg", ext),
        Some(("image/webp", ext)) => ("image/webp", ext),
        _ => {
            return Err(AppError::validation(
                "INVALID_IMAGE_TYPE",
                "Chỉ chấp nhận định dạng ảnh WEBP, PNG hoặc JPEG hợp lệ.",
            ));
        }
    };

    let normalized_claim = claimed_mime
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if !normalized_claim.is_empty() && normalized_claim != "application/octet-stream" {
        let canonical_claim = match normalized_claim.as_str() {
            "image/png" => "image/png",
            "image/jpeg" | "image/jpg" => "image/jpeg",
            "image/webp" => "image/webp",
            _ => {
                return Err(AppError::validation(
                    "INVALID_MIME",
                    "Định dạng ảnh không được hỗ trợ (chỉ chấp nhận image/webp, image/png, image/jpeg).",
                ));
            }
        };
        if canonical_claim != sniffed.0 {
            return Err(AppError::validation(
                "MIME_MISMATCH",
                "Nội dung tệp ảnh không khớp với định dạng khai báo.",
            ));
        }
    }

    Ok(sniffed)
}

/// Decodes & validates a base64 `data:image/<webp|png|jpeg>;base64,...` URI (max 5 MB decoded).
pub fn decode_exam_media_data_url(data_url: &str) -> AppResult<(&'static str, &'static str, Vec<u8>)> {
    let trimmed = data_url.trim();
    let rest = trimmed.strip_prefix("data:").ok_or_else(|| {
        AppError::validation(
            "INVALID_DATA_URL",
            "Chuỗi ảnh base64 không hợp lệ (phải bắt đầu bằng data:image/...;base64,).",
        )
    })?;
    let (meta, b64_part) = rest.split_once(',').ok_or_else(|| {
        AppError::validation(
            "INVALID_DATA_URL",
            "Chuỗi ảnh data_url thiếu dữ liệu base64.",
        )
    })?;
    let meta_lower = meta.trim().to_ascii_lowercase();
    if !meta_lower.ends_with(";base64") {
        return Err(AppError::validation(
            "INVALID_DATA_URL",
            "Chỉ hỗ trợ data_url mã hóa base64.",
        ));
    }
    let claimed_mime = meta_lower.trim_end_matches(";base64").trim();
    if !matches!(claimed_mime, "image/webp" | "image/png" | "image/jpeg" | "image/jpg") {
        return Err(AppError::validation(
            "INVALID_MIME",
            "Chỉ chấp nhận ảnh image/webp, image/png hoặc image/jpeg.",
        ));
    }
    // Pre-decode cap so malicious payloads cannot spike RAM before hitting 5 MB check
    let compact_b64: String = b64_part.chars().filter(|c| !c.is_whitespace()).collect();
    if compact_b64.len() > 7_000_000 {
        return Err(AppError::validation(
            "MEDIA_TOO_LARGE",
            "Ảnh vượt quá dung lượng tối đa 5MB.",
        ));
    }
    let decoded = STANDARD.decode(&compact_b64).map_err(|_| {
        AppError::validation("INVALID_BASE64", "Dữ liệu base64 của ảnh bị lỗi.")
    })?;
    let (canonical_mime, ext) = validate_exam_image_bytes(claimed_mime, &decoded)?;
    Ok((canonical_mime, ext, decoded))
}

fn sniff_image_magic(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 8 && &bytes[..8] == b"\x89PNG\r\n\x1a\n" {
        return Some(("image/png", "png"));
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(("image/jpeg", "jpg"));
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("image/webp", "webp"));
    }
    if bytes.len() >= 6 && (&bytes[..6] == b"GIF87a" || &bytes[..6] == b"GIF89a") {
        return Some(("image/gif", "gif"));
    }
    None
}

fn is_safe_media_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn is_safe_filename(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 80
        && !name.contains("..")
        && !name.contains('/')
        && !name.contains('\\')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
}

/// Saves image media using configured backend priority:
/// 1) Cloudinary (when `CLOUDINARY_URL` is configured)
/// 2) Persistent Disk (`MEDIA_STORAGE_DIR`) with safe UUID filename
/// 3) MongoDB `exam_media` base64 fallback
///
/// Always records a lightweight index doc in `exam_media` so `/api/media/{id}` works uniformly.
pub async fn save_media(
    db: &Database,
    config: &AppConfig,
    owner_id: Option<String>,
    file_name: &str,
    claimed_mime: &str,
    bytes: &[u8],
) -> AppResult<SavedMedia> {
    let (canonical_mime, ext) = validate_image_bytes(claimed_mime, bytes)?;
    let id = Uuid::new_v4().to_string();
    let safe_orig_name: String = file_name
        .chars()
        .filter(|c| !c.is_control() && *c != '/' && *c != '\\')
        .take(120)
        .collect();
    let safe_orig_name = if safe_orig_name.trim().is_empty() {
        format!("{id}.{ext}")
    } else {
        safe_orig_name
    };
    let url = format!("/api/media/{id}");
    let now = now_iso();

    // 1. Optional Cloudinary signed upload (incoming c_limit,w_1920,h_1920 -> zero base64 in MongoDB!)
    if let Some(ref cloud_url) = config.cloudinary_url {
        match upload_to_cloudinary(cloud_url, &id, canonical_mime, ext, bytes).await {
            Ok((public_id_full, secure_url)) => {
                let doc_entry = ExamMedia {
                    id: id.clone(),
                    owner_id,
                    mime_type: canonical_mime.to_string(),
                    file_name: safe_orig_name,
                    size_bytes: bytes.len(),
                    data_base64: String::new(),
                    storage_path: None,
                    external_url: Some(secure_url.clone()),
                    cloudinary_public_id: Some(public_id_full.clone()),
                    created_at: now,
                };
                db.col::<ExamMedia>("exam_media")
                    .insert_one(doc_entry)
                    .await?;
                return Ok(SavedMedia {
                    id,
                    url,
                    mime_type: canonical_mime.to_string(),
                    size_bytes: bytes.len(),
                    storage_backend: "cloudinary".to_string(),
                    external_url: Some(optimize_cloudinary_delivery_url(&secure_url)),
                    cloudinary_public_id: Some(public_id_full),
                });
            }
            Err(err) => {
                tracing::warn!(error = %err, "Cloudinary upload failed; falling back to local/MongoDB storage");
            }
        }
    }

    // 2. Persistent disk storage (`MEDIA_STORAGE_DIR`)
    if let Some(ref storage_dir) = config.media_storage_dir {
        let disk_name = format!("{id}.{ext}");
        match write_to_disk(storage_dir, &disk_name, bytes).await {
            Ok(()) => {
                let doc_entry = ExamMedia {
                    id: id.clone(),
                    owner_id,
                    mime_type: canonical_mime.to_string(),
                    file_name: safe_orig_name,
                    size_bytes: bytes.len(),
                    data_base64: String::new(),
                    storage_path: Some(disk_name),
                    external_url: None,
                    cloudinary_public_id: None,
                    created_at: now,
                };
                db.col::<ExamMedia>("exam_media")
                    .insert_one(doc_entry)
                    .await?;
                return Ok(SavedMedia {
                    id,
                    url,
                    mime_type: canonical_mime.to_string(),
                    size_bytes: bytes.len(),
                    storage_backend: "disk".to_string(),
                    external_url: None,
                    cloudinary_public_id: None,
                });
            }
            Err(err) => {
                tracing::warn!(error = %err, dir = %storage_dir.display(), "Disk media write failed; falling back to MongoDB");
            }
        }
    }

    // 3. MongoDB `exam_media` base64 fallback (only when neither Cloudinary nor persistent disk is available)
    let doc_entry = ExamMedia {
        id: id.clone(),
        owner_id,
        mime_type: canonical_mime.to_string(),
        file_name: safe_orig_name,
        size_bytes: bytes.len(),
        data_base64: STANDARD.encode(bytes),
        storage_path: None,
        external_url: None,
        cloudinary_public_id: None,
        created_at: now,
    };
    db.col::<ExamMedia>("exam_media")
        .insert_one(doc_entry)
        .await?;

    Ok(SavedMedia {
        id,
        url,
        mime_type: canonical_mime.to_string(),
        size_bytes: bytes.len(),
        storage_backend: "mongodb".to_string(),
        external_url: None,
        cloudinary_public_id: None,
    })
}

/// Fast media resolution for `GET /api/media/{id}`:
/// When the record points to an external Cloudinary URL, returns a zero-RAM `302 Found` redirect
/// to the auto-optimized delivery URL (`f_auto,q_auto:good,dpr_auto`) instead of proxying bytes.
pub async fn resolve_media_for_serve(
    db: &Database,
    config: &AppConfig,
    id: &str,
) -> AppResult<MediaServeResult> {
    let trimmed = id.trim();
    if !is_safe_media_id(trimmed) {
        return Err(AppError::bad_request("Mã tệp media không hợp lệ."));
    }

    if let Some(record) = db
        .col::<ExamMedia>("exam_media")
        .find_one(doc! { "id": trimmed })
        .await?
    {
        if let Some(ref ext_url) = record.external_url {
            let clean = ext_url.trim();
            if clean.starts_with("https://") || clean.starts_with("http://") {
                return Ok(MediaServeResult::Redirect {
                    location: optimize_cloudinary_delivery_url(clean),
                });
            }
        }

        if let (Some(ref dir), Some(ref rel_name)) =
            (&config.media_storage_dir, &record.storage_path)
        {
            if is_safe_filename(rel_name) {
                let full_path = dir.join(rel_name);
                if let Ok(bytes) = tokio::fs::read(&full_path).await {
                    return Ok(MediaServeResult::Bytes(LoadedMedia {
                        id: record.id,
                        mime_type: record.mime_type,
                        bytes,
                        external_url: None,
                    }));
                }
            }
        }

        if !record.data_base64.is_empty() {
            let bytes = STANDARD
                .decode(&record.data_base64)
                .map_err(|_| AppError::internal("Dữ liệu ảnh lưu trữ bị lỗi."))?;
            return Ok(MediaServeResult::Bytes(LoadedMedia {
                id: record.id,
                mime_type: record.mime_type,
                bytes,
                external_url: None,
            }));
        }
    }

    let loaded = load_media(db, config, trimmed).await?;
    Ok(MediaServeResult::Bytes(loaded))
}

/// Transparently loads media by ID from disk, MongoDB `exam_media`, or Cloudinary external URL.
pub async fn load_media(
    db: &Database,
    config: &AppConfig,
    id: &str,
) -> AppResult<LoadedMedia> {
    let trimmed = id.trim();
    if !is_safe_media_id(trimmed) {
        return Err(AppError::bad_request("Mã tệp media không hợp lệ."));
    }

    if let Some(record) = db
        .col::<ExamMedia>("exam_media")
        .find_one(doc! { "id": trimmed })
        .await?
    {
        // Priority A: persistent disk file referenced by metadata record
        if let (Some(ref dir), Some(ref rel_name)) =
            (&config.media_storage_dir, &record.storage_path)
        {
            if is_safe_filename(rel_name) {
                let full_path = dir.join(rel_name);
                if let Ok(bytes) = tokio::fs::read(&full_path).await {
                    return Ok(LoadedMedia {
                        id: record.id,
                        mime_type: record.mime_type,
                        bytes,
                        external_url: None,
                    });
                }
            }
        }

        // Priority B: inline base64 in MongoDB `exam_media`
        if !record.data_base64.is_empty() {
            let bytes = STANDARD
                .decode(&record.data_base64)
                .map_err(|_| AppError::internal("Dữ liệu ảnh lưu trữ bị lỗi."))?;
            return Ok(LoadedMedia {
                id: record.id,
                mime_type: record.mime_type,
                bytes,
                external_url: None,
            });
        }

        // Priority C: Cloudinary / external URL proxy
        if let Some(ref ext_url) = record.external_url {
            let client = reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(10))
                .timeout(Duration::from_secs(20))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new());
            if let Ok(resp) = client.get(ext_url).send().await {
                if resp.status().is_success() {
                    if let Ok(b) = resp.bytes().await {
                        return Ok(LoadedMedia {
                            id: record.id,
                            mime_type: record.mime_type,
                            bytes: b.to_vec(),
                            external_url: Some(ext_url.clone()),
                        });
                    }
                }
            }
            return Err(AppError::not_found(
                "Không thể tải ảnh từ kho lưu trữ ngoài.",
            ));
        }
    }

    // Fallback: direct disk lookup by `<id>.<ext>` if file exists without DB record
    if let Some(ref dir) = config.media_storage_dir {
        for (ext, mime) in [
            ("png", "image/png"),
            ("jpg", "image/jpeg"),
            ("webp", "image/webp"),
            ("gif", "image/gif"),
        ] {
            let candidate = dir.join(format!("{trimmed}.{ext}"));
            if let Ok(bytes) = tokio::fs::read(&candidate).await {
                return Ok(LoadedMedia {
                    id: trimmed.to_string(),
                    mime_type: mime.to_string(),
                    bytes,
                    external_url: None,
                });
            }
        }
    }

    Err(AppError::not_found("Không tìm thấy tệp hình ảnh."))
}

async fn write_to_disk(dir: &Path, filename: &str, bytes: &[u8]) -> Result<(), String> {
    if !is_safe_filename(filename) {
        return Err("Tên tệp không an toàn.".to_string());
    }
    tokio::fs::create_dir_all(dir)
        .await
        .map_err(|e| format!("Không thể tạo thư mục media: {e}"))?;
    let path = dir.join(filename);
    tokio::fs::write(&path, bytes)
        .await
        .map_err(|e| format!("Không thể ghi tệp media: {e}"))?;
    Ok(())
}

struct CloudinaryConfig {
    api_key: String,
    api_secret: String,
    cloud_name: String,
}

fn parse_cloudinary_url(raw: &str) -> Option<CloudinaryConfig> {
    let rest = raw.trim().strip_prefix("cloudinary://")?;
    let (creds, cloud_name) = rest.split_once('@')?;
    let (api_key, api_secret) = creds.split_once(':')?;
    let cloud = cloud_name.split('/').next()?.trim();
    if api_key.trim().is_empty() || api_secret.trim().is_empty() || cloud.is_empty() {
        return None;
    }
    Some(CloudinaryConfig {
        api_key: api_key.trim().to_string(),
        api_secret: api_secret.trim().to_string(),
        cloud_name: cloud.to_string(),
    })
}

async fn upload_to_cloudinary(
    cloudinary_url: &str,
    public_id: &str,
    mime_type: &str,
    ext: &str,
    bytes: &[u8],
) -> Result<(String, String), String> {
    let cfg = parse_cloudinary_url(cloudinary_url)
        .ok_or_else(|| "CLOUDINARY_URL không đúng định dạng cloudinary://key:secret@cloud".to_string())?;
    let timestamp = chrono::Utc::now().timestamp();
    let folder = "metalearn_media";
    let transformation = CLOUDINARY_INCOMING_TRANSFORMATION;
    // Cloudinary signature: alphabetical params joined by '&' + api_secret, SHA-1 hex
    let to_sign = format!(
        "folder={folder}&public_id={public_id}&timestamp={timestamp}&transformation={transformation}{}",
        cfg.api_secret
    );
    let signature = sha1_hex(to_sign.as_bytes());

    let part = reqwest::multipart::Part::bytes(bytes.to_vec())
        .file_name(format!("{public_id}.{ext}"))
        .mime_str(mime_type)
        .map_err(|e| format!("MIME error: {e}"))?;

    let form = reqwest::multipart::Form::new()
        .text("api_key", cfg.api_key)
        .text("folder", folder.to_string())
        .text("public_id", public_id.to_string())
        .text("timestamp", timestamp.to_string())
        .text("transformation", transformation.to_string())
        .text("signature", signature)
        .part("file", part);

    let endpoint = format!(
        "https://api.cloudinary.com/v1_1/{}/image/upload",
        cfg.cloud_name
    );
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Client build error: {e}"))?;

    let resp = client
        .post(&endpoint)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Cloudinary HTTP error: {e}"))?;
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!("Cloudinary HTTP {}: {}", status.as_u16(), body));
    }
    let val: serde_json::Value =
        serde_json::from_str(&body).map_err(|e| format!("Cloudinary JSON error: {e}"))?;
    let secure_url = val["secure_url"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| "Cloudinary không trả về secure_url".to_string())?;
    let full_public_id = val["public_id"]
        .as_str()
        .map(str::to_string)
        .unwrap_or_else(|| format!("{folder}/{public_id}"));
    Ok((full_public_id, secure_url))
}

/// Permanently destroys an asset on Cloudinary via SHA-1 signed `POST /v1_1/{cloud}/image/destroy`.
pub async fn destroy_cloudinary_asset(cloudinary_url: &str, public_id: &str) -> Result<(), String> {
    let clean_pid = public_id.trim();
    if clean_pid.is_empty() {
        return Err("public_id trống".to_string());
    }
    let cfg = parse_cloudinary_url(cloudinary_url)
        .ok_or_else(|| "CLOUDINARY_URL không đúng định dạng cloudinary://key:secret@cloud".to_string())?;
    let timestamp = chrono::Utc::now().timestamp();
    // Alphabetical params: invalidate=true&public_id=<pid>&timestamp=<ts><api_secret>
    let to_sign = format!(
        "invalidate=true&public_id={clean_pid}&timestamp={timestamp}{}",
        cfg.api_secret
    );
    let signature = sha1_hex(to_sign.as_bytes());

    let form = reqwest::multipart::Form::new()
        .text("api_key", cfg.api_key)
        .text("invalidate", "true".to_string())
        .text("public_id", clean_pid.to_string())
        .text("timestamp", timestamp.to_string())
        .text("signature", signature);

    let endpoint = format!(
        "https://api.cloudinary.com/v1_1/{}/image/destroy",
        cfg.cloud_name
    );
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("Client build error: {e}"))?;

    let resp = client
        .post(&endpoint)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Cloudinary destroy HTTP error: {e}"))?;
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!("Cloudinary destroy HTTP {}: {}", status.as_u16(), body));
    }
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&body) {
        let res = val["result"].as_str().unwrap_or("");
        if res == "ok" || res == "not found" {
            return Ok(());
        }
        return Err(format!("Cloudinary destroy result: {res}"));
    }
    Ok(())
}

/// Deletes a media asset from Cloudinary/persistent disk (best-effort) and removes its metadata from `exam_media`.
pub async fn delete_media_asset(
    db: &Database,
    config: &AppConfig,
    id: &str,
) -> AppResult<bool> {
    let trimmed = id.trim();
    if !is_safe_media_id(trimmed) {
        return Err(AppError::bad_request("Mã tệp media không hợp lệ."));
    }
    let col = db.col::<ExamMedia>("exam_media");
    let Some(record) = col.find_one(doc! { "id": trimmed }).await? else {
        return Ok(false);
    };

    if let Some(ref cloud_url) = config.cloudinary_url {
        let maybe_pid = record
            .cloudinary_public_id
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| {
                record
                    .external_url
                    .as_deref()
                    .and_then(extract_cloudinary_public_id_from_url)
            });
        if let Some(pid) = maybe_pid {
            if let Err(err) = destroy_cloudinary_asset(cloud_url, &pid).await {
                tracing::warn!(media_id = %record.id, public_id = %pid, error = %err, "Failed to destroy Cloudinary asset");
            }
        }
    }

    if let (Some(ref dir), Some(ref rel_name)) = (&config.media_storage_dir, &record.storage_path) {
        if is_safe_filename(rel_name) {
            let _ = tokio::fs::remove_file(dir.join(rel_name)).await;
        }
    }

    col.delete_one(doc! { "id": &record.id }).await?;
    Ok(true)
}

/// Migrates legacy `exam_media` documents containing inline `data_base64` onto Cloudinary (priority 1)
/// or persistent disk `MEDIA_STORAGE_DIR` (priority 2) and clears `data_base64` to reclaim MongoDB Atlas M0 storage.
pub async fn cleanup_legacy_base64_media(
    db: &Database,
    config: &AppConfig,
    max_batch: usize,
) -> AppResult<serde_json::Value> {
    let limit = max_batch.clamp(1, 500) as i64;
    let has_cloudinary = config.cloudinary_url.is_some();
    let has_disk = config.media_storage_dir.is_some();

    if !has_cloudinary && !has_disk {
        return Err(AppError::validation(
            "NO_EXTERNAL_STORAGE",
            "Chưa cấu hình CLOUDINARY_URL hoặc MEDIA_STORAGE_DIR nên không thể di chuyển ảnh base64 ra khỏi MongoDB.",
        ));
    }

    let col = db.col::<ExamMedia>("exam_media");
    let query = doc! { "data_base64": { "$exists": true, "$ne": "" } };
    let records: Vec<ExamMedia> = col
        .find(query.clone())
        .limit(limit)
        .await?
        .try_collect()
        .await?;

    let mut migrated_cloudinary = 0usize;
    let mut migrated_disk = 0usize;
    let mut failed = 0usize;
    let mut freed_bytes: u64 = 0;
    let mut errors: Vec<String> = Vec::new();
    let scanned = records.len();

    for rec in records {
        let raw_b64_len = rec.data_base64.len() as u64;
        // If record already has a valid Cloudinary external_url, just clear redundant data_base64!
        if let Some(ref ext_url) = rec.external_url {
            if !ext_url.trim().is_empty() {
                let maybe_pid = rec
                    .cloudinary_public_id
                    .clone()
                    .or_else(|| extract_cloudinary_public_id_from_url(ext_url));
                let mut set_doc = doc! { "data_base64": "" };
                if let Some(pid) = maybe_pid {
                    set_doc.insert("cloudinary_public_id", pid);
                }
                if col
                    .update_one(doc! { "id": &rec.id }, doc! { "$set": set_doc })
                    .await
                    .is_ok()
                {
                    migrated_cloudinary += 1;
                    freed_bytes = freed_bytes.saturating_add(raw_b64_len);
                } else {
                    failed += 1;
                }
                continue;
            }
        }

        let decoded = match STANDARD.decode(rec.data_base64.trim()) {
            Ok(b) => b,
            Err(_) => {
                failed += 1;
                if errors.len() < 10 {
                    errors.push(format!("{}: dữ liệu base64 bị lỗi", rec.id));
                }
                continue;
            }
        };
        let (canonical_mime, ext) = match validate_image_bytes(&rec.mime_type, &decoded) {
            Ok(v) => v,
            Err(_) => {
                failed += 1;
                if errors.len() < 10 {
                    errors.push(format!("{}: định dạng ảnh không hợp lệ", rec.id));
                }
                continue;
            }
        };

        let mut migrated = false;
        if let Some(ref cloud_url) = config.cloudinary_url {
            match upload_to_cloudinary(cloud_url, &rec.id, canonical_mime, ext, &decoded).await {
                Ok((full_pid, secure_url)) => {
                    match col
                        .update_one(
                            doc! { "id": &rec.id },
                            doc! {
                                "$set": {
                                    "data_base64": "",
                                    "external_url": &secure_url,
                                    "cloudinary_public_id": &full_pid,
                                    "mime_type": canonical_mime,
                                    "size_bytes": decoded.len() as i64,
                                }
                            },
                        )
                        .await
                    {
                        Ok(_) => {
                            migrated_cloudinary += 1;
                            freed_bytes = freed_bytes.saturating_add(raw_b64_len);
                            migrated = true;
                        }
                        Err(e) => {
                            // Avoid orphan Cloudinary asset on DB update failure
                            let _ = destroy_cloudinary_asset(cloud_url, &full_pid).await;
                            if errors.len() < 10 {
                                errors.push(format!("{}: lỗi cập nhật DB ({e})", rec.id));
                            }
                        }
                    }
                }
                Err(e) => {
                    if errors.len() < 10 {
                        errors.push(format!("{}: Cloudinary upload thất bại ({e})", rec.id));
                    }
                }
            }
        }

        if !migrated {
            if let Some(ref storage_dir) = config.media_storage_dir {
                let disk_name = format!("{}.{ext}", rec.id);
                match write_to_disk(storage_dir, &disk_name, &decoded).await {
                    Ok(()) => {
                        if col
                            .update_one(
                                doc! { "id": &rec.id },
                                doc! {
                                    "$set": {
                                        "data_base64": "",
                                        "storage_path": &disk_name,
                                        "mime_type": canonical_mime,
                                        "size_bytes": decoded.len() as i64,
                                    }
                                },
                            )
                            .await
                            .is_ok()
                        {
                            migrated_disk += 1;
                            freed_bytes = freed_bytes.saturating_add(raw_b64_len);
                            migrated = true;
                        }
                    }
                    Err(e) => {
                        if errors.len() < 10 {
                            errors.push(format!("{}: lỗi ghi đĩa ({e})", rec.id));
                        }
                    }
                }
            }
        }

        if !migrated {
            failed += 1;
        }
    }

    let remaining_base64_count = col.count_documents(query).await.unwrap_or(0);
    let freed_mb = ((freed_bytes as f64 / (1024.0 * 1024.0)) * 100.0).round() / 100.0;

    Ok(json!({
        "ok": true,
        "scanned": scanned,
        "migrated_cloudinary": migrated_cloudinary,
        "migrated_disk": migrated_disk,
        "failed": failed,
        "remaining_base64_count": remaining_base64_count,
        "freed_bytes": freed_bytes,
        "freed_mb": freed_mb,
        "errors": errors,
    }))
}

/// Pure-Rust RFC 3174 SHA-1 hex helper solely for Cloudinary API request signing.
fn sha1_hex(data: &[u8]) -> String {
    let mut h0: u32 = 0x67452301;
    let mut h1: u32 = 0xEFCDAB89;
    let mut h2: u32 = 0x98BADCFE;
    let mut h3: u32 = 0x10325476;
    let mut h4: u32 = 0xC3D2E1F0;

    let bit_len = (data.len() as u64) * 8;
    let mut padded = data.to_vec();
    padded.push(0x80);
    while (padded.len() % 64) != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.as_chunks::<64>().0 {
        let mut w = [0u32; 80];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..80 {
            w[i] = (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1);
        }
        let (mut a, mut b, mut c, mut d, mut e) = (h0, h1, h2, h3, h4);
        for (i, &wi) in w.iter().enumerate() {
            let (f, k) = match i {
                0..=19 => ((b & c) | ((!b) & d), 0x5A827999u32),
                20..=39 => (b ^ c ^ d, 0x6ED9EBA1u32),
                40..=59 => ((b & c) | (b & d) | (c & d), 0x8F1BBCDCu32),
                _ => (b ^ c ^ d, 0xCA62C1D6u32),
            };
            let temp = a
                .rotate_left(5)
                .wrapping_add(f)
                .wrapping_add(e)
                .wrapping_add(k)
                .wrapping_add(wi);
            e = d;
            d = c;
            c = b.rotate_left(30);
            b = a;
            a = temp;
        }
        h0 = h0.wrapping_add(a);
        h1 = h1.wrapping_add(b);
        h2 = h2.wrapping_add(c);
        h3 = h3.wrapping_add(d);
        h4 = h4.wrapping_add(e);
    }

    format!("{h0:08x}{h1:08x}{h2:08x}{h3:08x}{h4:08x}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_magic_headers_and_rejects_svg_or_oversize() {
        let png = b"\x89PNG\r\n\x1a\n0000";
        assert_eq!(validate_image_bytes("image/png", png).unwrap(), ("image/png", "png"));
        let jpg = b"\xFF\xD8\xFF\xE0xxxx";
        assert_eq!(validate_image_bytes("image/jpeg", jpg).unwrap(), ("image/jpeg", "jpg"));
        let svg = b"<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>";
        assert!(validate_image_bytes("image/svg+xml", svg).is_err());
        assert!(validate_image_bytes("image/png", &[]).is_err());
    }

    #[test]
    fn exam_media_strict_whitelist_data_url_and_size_cap() {
        let webp = b"RIFF\x12\x00\x00\x00WEBPVP8 0000";
        let png = b"\x89PNG\r\n\x1a\n0000";
        let jpg = b"\xFF\xD8\xFF\xE0xxxx";
        let gif = b"GIF89a000000";

        assert_eq!(validate_exam_image_bytes("image/webp", webp).unwrap(), ("image/webp", "webp"));
        assert_eq!(validate_exam_image_bytes("image/png", png).unwrap(), ("image/png", "png"));
        assert_eq!(validate_exam_image_bytes("image/jpeg", jpg).unwrap(), ("image/jpeg", "jpg"));

        // Reject GIF, SVG, spoofed MIME, and >5MB oversize
        assert!(validate_exam_image_bytes("image/gif", gif).is_err());
        assert!(validate_exam_image_bytes("image/webp", png).is_err());
        let mut oversized = vec![0u8; MAX_MEDIA_BYTES + 1];
        oversized[..8].copy_from_slice(b"\x89PNG\r\n\x1a\n");
        assert!(validate_exam_image_bytes("image/png", &oversized).is_err());

        // Data URL roundtrip for WEBP
        let data_url = format!("data:image/webp;base64,{}", STANDARD.encode(webp));
        let (mime, ext, bytes) = decode_exam_media_data_url(&data_url).unwrap();
        assert_eq!(mime, "image/webp");
        assert_eq!(ext, "webp");
        assert_eq!(bytes, webp);

        // Reject SVG & GIF data URLs
        let gif_url = format!("data:image/gif;base64,{}", STANDARD.encode(gif));
        assert!(decode_exam_media_data_url(&gif_url).is_err());
        let svg_url = format!("data:image/svg+xml;base64,{}", STANDARD.encode(b"<svg/>"));
        assert!(decode_exam_media_data_url(&svg_url).is_err());
    }

    #[test]
    fn sha1_matches_rfc3174_vector_and_parses_cloudinary() {
        assert_eq!(
            sha1_hex(b"abc"),
            "a9993e364706816aba3e25717850c26c9cd0d89d"
        );
        let cfg = parse_cloudinary_url("cloudinary://12345:sec_abc@demo-cloud").unwrap();
        assert_eq!(cfg.api_key, "12345");
        assert_eq!(cfg.api_secret, "sec_abc");
        assert_eq!(cfg.cloud_name, "demo-cloud");

        let raw = "https://res.cloudinary.com/demo-cloud/image/upload/v1735000000/metalearn_media/abc-123.png";
        let opt = optimize_cloudinary_delivery_url(raw);
        assert_eq!(
            opt,
            "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto:good,dpr_auto/v1735000000/metalearn_media/abc-123.png"
        );
        // Idempotent when f_auto already present
        assert_eq!(optimize_cloudinary_delivery_url(&opt), opt);
        assert_eq!(
            extract_cloudinary_public_id_from_url(&opt).as_deref(),
            Some("metalearn_media/abc-123")
        );
    }
}
