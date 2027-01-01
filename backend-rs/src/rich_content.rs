//! Server-Side Rich Content Engine: Media Tag Parser & SSRF/XSS Sanitizer,
//! Legacy Diagram-to-Mindmap AST Normalizer, Standalone SVG Renderers,
//! and WCAG-Verified Exam Theme & Loadout Token Compiler.
//!
//! Security & Memory Invariants (<256MB Render Budget):
//! - Zero external network fetches; pure deterministic O(N) parsing with strict size/depth bounds.
//! - Blocks all dangerous URI schemes (`javascript:`, `vbscript:`, `data:text/html`, `data:image/svg+xml`,
//!   `file:`, `ftp:`, `gopher:`, `blob:`) and private/loopback/link-local/IMDS SSRF targets
//!   (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254`, `localhost`,
//!   IPv6 `::1`/`fc00::`/`fe80::`, and decimal/hex/octal obfuscated IPv4 literals).
//! - Bounds Mindmap AST depth (`<= 8`) and total nodes (`<= 128`) with strict HTML/XML escaping.
//! - Enforces Teacher Theme Lock (`allow_student_theme == false`) and student wallet ownership checks,
//!   verifying WCAG 2.1 AA contrast (`>= 4.5`) across all compiled Exam Room themes.

use crate::bounty;
use crate::catalog_registry;
use crate::export_engine::escape_html;
use crate::models::{Exam, InteractiveLesson, LessonBlock, MindmapNode, Question, QuestionMediaBlock};
use crate::models_v3::CanonicalExamLoadout;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::net::{Ipv4Addr, Ipv6Addr};

/// Hard ceiling on Mindmap AST nesting depth (`1..=8`).
pub const MAX_MINDMAP_DEPTH: usize = 8;
/// Hard ceiling on total Mindmap AST nodes to prevent memory amplification.
pub const MAX_MINDMAP_NODES: usize = 128;
/// Hard ceiling on media blocks extracted per single text field.
pub const MAX_MEDIA_BLOCKS_PER_TEXT: usize = 16;
/// Maximum allowed raster `data:image/*;base64,` URI byte length inside inline tags (256 KB).
pub const MAX_INLINE_DATA_IMAGE_BYTES: usize = 256 * 1024;

// =========================================================================
// 1. SSRF & XSS-SAFE MEDIA URL SANITIZER
// =========================================================================

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UrlSanitizeOutcome {
    pub safe_url: Option<String>,
    pub blocked: bool,
    pub reason_code: Option<&'static str>,
    pub notice_vi: Option<String>,
}

impl UrlSanitizeOutcome {
    fn allowed(url: String) -> Self {
        Self {
            safe_url: Some(url),
            blocked: false,
            reason_code: None,
            notice_vi: None,
        }
    }

    fn blocked(code: &'static str, notice_vi: &str) -> Self {
        Self {
            safe_url: None,
            blocked: true,
            reason_code: Some(code),
            notice_vi: Some(notice_vi.to_string()),
        }
    }
}

/// Checks if an `Ipv4Addr` belongs to any loopback, unspecified, private RFC1918, link-local / cloud IMDS,
/// CGNAT, benchmarking, multicast, or broadcast range.
pub fn is_non_public_ipv4(ip: Ipv4Addr) -> bool {
    let octets = ip.octets();
    ip.is_loopback() // 127.0.0.0/8
        || ip.is_unspecified() // 0.0.0.0/8
        || octets[0] == 0
        || ip.is_private() // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
        || ip.is_link_local() // 169.254.0.0/16 (includes AWS/GCP/Azure 169.254.169.254)
        || ip.is_multicast() // 224.0.0.0/4
        || ip.is_broadcast() // 255.255.255.255
        || (octets[0] == 100 && (octets[1] & 0b1100_0000) == 64) // 100.64.0.0/10 CGNAT
        || (octets[0] == 192 && octets[1] == 0 && octets[2] == 0) // 192.0.0.0/24
        || (octets[0] == 192 && octets[1] == 0 && octets[2] == 2) // 192.0.2.0/24 TEST-NET-1
        || (octets[0] == 198 && (octets[1] == 18 || octets[1] == 19)) // 198.18.0.0/15
        || (octets[0] == 198 && octets[1] == 51 && octets[2] == 100) // 198.51.100.0/24
        || (octets[0] == 203 && octets[1] == 0 && octets[2] == 113) // 203.0.113.0/24
        || octets[0] >= 240 // 240.0.0.0/4 reserved
}

/// Checks if an `Ipv6Addr` is loopback (`::1`), unspecified (`::`), unique-local (`fc00::/7`),
/// link-local (`fe80::/10`), multicast, or wraps a non-public IPv4 address (`::ffff:127.0.0.1`, `::ffff:169.254.169.254`).
pub fn is_non_public_ipv6(ip: Ipv6Addr) -> bool {
    if ip.is_loopback() || ip.is_unspecified() || ip.is_multicast() {
        return true;
    }
    if let Some(mapped_v4) = ip.to_ipv4_mapped().or_else(|| ip.to_ipv4()) {
        if is_non_public_ipv4(mapped_v4) {
            return true;
        }
    }
    let seg0 = ip.segments()[0];
    // fc00::/7 unique-local (fc00..=fdff) or fe80::/10 link-local (fe80..=febf)
    (seg0 & 0xfe00) == 0xfc00 || (seg0 & 0xffc0) == 0xfe80
}

/// Attempts to decode standard AND obfuscated IPv4 literals (decimal single-u32 `2130706433`,
/// hex `0x7f000001` / `0x7f.0.0.1`, or octal `0177.0.0.1`) so SSRF filters cannot be bypassed.
fn parse_obfuscated_ipv4(host: &str) -> Option<Ipv4Addr> {
    if let Ok(ip) = host.parse::<Ipv4Addr>() {
        return Some(ip);
    }
    let parts: Vec<&str> = host.split('.').collect();
    if parts.is_empty() || parts.len() > 4 {
        return None;
    }

    let parse_part = |s: &str| -> Option<u32> {
        if s.is_empty() {
            return None;
        }
        if let Some(hex_s) = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")) {
            u32::from_str_radix(hex_s, 16).ok()
        } else if s.len() > 1 && s.starts_with('0') && s.bytes().all(|b| (b'0'..=b'7').contains(&b))
        {
            u32::from_str_radix(s, 8).ok()
        } else if s.bytes().all(|b| b.is_ascii_digit()) {
            s.parse::<u32>().ok()
        } else {
            None
        }
    };

    let nums: Option<Vec<u32>> = parts.iter().map(|p| parse_part(p)).collect();
    let nums = nums?;

    match nums.as_slice() {
        [single] => Some(Ipv4Addr::from(*single)),
        [a, rest] if *a <= 255 && *rest <= 0x00FF_FFFF => Some(Ipv4Addr::new(
            *a as u8,
            ((*rest >> 16) & 0xFF) as u8,
            ((*rest >> 8) & 0xFF) as u8,
            (*rest & 0xFF) as u8,
        )),
        [a, b, rest] if *a <= 255 && *b <= 255 && *rest <= 0xFFFF => Some(Ipv4Addr::new(
            *a as u8,
            *b as u8,
            ((*rest >> 8) & 0xFF) as u8,
            (*rest & 0xFF) as u8,
        )),
        [a, b, c, d] if *a <= 255 && *b <= 255 && *c <= 255 && *d <= 255 => {
            Some(Ipv4Addr::new(*a as u8, *b as u8, *c as u8, *d as u8))
        }
        _ => None,
    }
}

/// Checks whether a host authority points to localhost, internal metadata services, or private IPs.
fn is_ssrf_host(raw_host: &str) -> bool {
    let trimmed = raw_host.trim().trim_end_matches('.');
    if trimmed.is_empty() {
        return true;
    }

    // Bracketed IPv6 literal e.g. `[::1]` or `[::ffff:169.254.169.254]`
    let unbracketed = trimmed
        .strip_prefix('[')
        .and_then(|s| s.strip_suffix(']'))
        .unwrap_or(trimmed);

    if let Ok(v6) = unbracketed.parse::<Ipv6Addr>() {
        return is_non_public_ipv6(v6);
    }
    if let Some(v4) = parse_obfuscated_ipv4(unbracketed) {
        return is_non_public_ipv4(v4);
    }

    let lower = unbracketed.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "localhost"
            | "localhost.localdomain"
            | "local"
            | "internal"
            | "broadcasthost"
            | "ip6-localhost"
            | "ip6-loopback"
            | "metadata"
            | "metadata.google.internal"
            | "metadata.goog"
            | "instance-data"
            | "kubernetes"
            | "kubernetes.default"
            | "kubernetes.default.svc"
            | "host.docker.internal"
    ) {
        return true;
    }

    if lower.ends_with(".localhost")
        || lower.ends_with(".local")
        || lower.ends_with(".internal")
        || lower.ends_with(".home.arpa")
        || lower.ends_with(".lan")
        || lower.ends_with(".nip.io")
        || lower.ends_with(".sslip.io")
        || lower.ends_with(".xip.io")
    {
        return true;
    }

    // Reject single-label intranet hostnames without a public TLD dot
    if !lower.contains('.') {
        return true;
    }

    false
}

/// Extracts the host portion of an `http://` or `https://` URL (stripping userinfo, port, path, query).
fn extract_http_host(after_scheme: &str) -> Option<&str> {
    let authority_end = after_scheme
        .find(['/', '?', '#', '\\'])
        .unwrap_or(after_scheme.len());
    let authority = &after_scheme[..authority_end];
    if authority.is_empty() {
        return None;
    }
    // Reject credentials/userinfo `@` spoofing like `https://cdn.safe.com@169.254.169.254/`
    if authority.contains('@') {
        return None;
    }

    if authority.starts_with('[') {
        let close = authority.find(']')?;
        let after_bracket = &authority[close + 1..];
        if !after_bracket.is_empty() && !after_bracket.starts_with(':') {
            return None;
        }
        return Some(&authority[..=close]);
    }

    let host = match authority.rsplit_once(':') {
        Some((h, port)) if !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()) => h,
        Some(_) => return None,
        None => authority,
    };
    if host.is_empty() {
        None
    } else {
        Some(host)
    }
}

/// Strictly validates and sanitizes a media URL (used on `[IMAGE]` tags, `image_url`, and `media_urls`).
/// Blocks XSS schemes (`javascript:`, `vbscript:`, `data:text/html`, `data:image/svg+xml`, `file:`)
/// and internal/cloud-metadata SSRF hosts (`127.0.0.1`, `169.254.169.254`, `localhost`, RFC1918).
pub fn sanitize_media_url(raw: &str) -> UrlSanitizeOutcome {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return UrlSanitizeOutcome::blocked("EMPTY_URL", "Đường dẫn hình ảnh đang để trống.");
    }
    if trimmed.len() > MAX_INLINE_DATA_IMAGE_BYTES {
        return UrlSanitizeOutcome::blocked(
            "URL_TOO_LARGE",
            "Dữ liệu hình ảnh đính kèm vượt quá giới hạn dung lượng cho phép.",
        );
    }

    // Collapse ASCII control characters / tabs / newlines to defeat `java\tscript:` obfuscation
    let collapsed: String = trimmed
        .chars()
        .filter(|c| !c.is_control() && !c.is_whitespace())
        .collect();
    let lower_collapsed = collapsed.to_ascii_lowercase();

    for dangerous_prefix in [
        "javascript:",
        "vbscript:",
        "file:",
        "ftp:",
        "gopher:",
        "ws:",
        "wss:",
        "blob:",
        "about:",
        "chrome:",
        "jar:",
        "view-source:",
    ] {
        if lower_collapsed.starts_with(dangerous_prefix) {
            return UrlSanitizeOutcome::blocked(
                "DANGEROUS_SCHEME",
                "Đã chặn đường dẫn hình ảnh chứa giao thức không an toàn.",
            );
        }
    }

    // Check `data:` URIs: ONLY allow raster image base64 (`png`, `jpeg`, `jpg`, `webp`, `gif`);
    // strictly block `data:text/html`, `data:image/svg+xml`, `data:application/*`, etc.
    if lower_collapsed.starts_with("data:") {
        const SAFE_RASTER_PREFIXES: &[&str] = &[
            "data:image/png;base64,",
            "data:image/jpeg;base64,",
            "data:image/jpg;base64,",
            "data:image/webp;base64,",
            "data:image/gif;base64,",
        ];
        if SAFE_RASTER_PREFIXES
            .iter()
            .any(|p| lower_collapsed.starts_with(p))
        {
            return UrlSanitizeOutcome::allowed(collapsed);
        }
        return UrlSanitizeOutcome::blocked(
            "UNSAFE_DATA_URI",
            "Đã chặn dữ liệu nhúng trực tiếp không phải định dạng ảnh tĩnh an toàn.",
        );
    }

    // Allow safe internal media route `/api/media/<id>` or `/assets/<path>` without `..` traversal
    if trimmed.starts_with("/api/media/") || trimmed.starts_with("/assets/") {
        if trimmed.contains("..")
            || trimmed.contains('\\')
            || trimmed.contains('<')
            || trimmed.contains('>')
            || trimmed.contains('"')
            || trimmed.contains('\'')
        {
            return UrlSanitizeOutcome::blocked(
                "PATH_TRAVERSAL",
                "Đường dẫn tệp nội bộ chứa ký tự điều hướng không hợp lệ.",
            );
        }
        return UrlSanitizeOutcome::allowed(trimmed.to_string());
    }

    // Reject protocol-relative `//evil` or arbitrary schemes
    let after_scheme = if let Some(rest) = trimmed.strip_prefix("https://").or_else(|| trimmed.strip_prefix("HTTPS://")) {
        rest
    } else if let Some(rest) = trimmed.strip_prefix("http://").or_else(|| trimmed.strip_prefix("HTTP://")) {
        rest
    } else {
        // Check case-insensitive http(s)://
        let lower_trim = trimmed.to_ascii_lowercase();
        if lower_trim.starts_with("https://") {
            &trimmed[8..]
        } else if lower_trim.starts_with("http://") {
            &trimmed[7..]
        } else {
            return UrlSanitizeOutcome::blocked(
                "UNSUPPORTED_SCHEME",
                "Chỉ chấp nhận đường dẫn hình ảnh công khai hợp lệ hoặc tệp đã tải lên hệ thống.",
            );
        }
    };

    let Some(host) = extract_http_host(after_scheme) else {
        return UrlSanitizeOutcome::blocked(
            "INVALID_HOST",
            "Đường dẫn hình ảnh có địa chỉ máy chủ không hợp lệ.",
        );
    };

    if is_ssrf_host(host) {
        return UrlSanitizeOutcome::blocked(
            "SSRF_PRIVATE_HOST_BLOCKED",
            "Đã chặn đường dẫn trỏ tới mạng nội bộ hoặc địa chỉ máy chủ riêng tư.",
        );
    }

    if trimmed.chars().any(|c| c.is_control() || matches!(c, '<' | '>' | '"' | '\'')) {
        return UrlSanitizeOutcome::blocked(
            "UNSAFE_URL_CHARS",
            "Đường dẫn hình ảnh chứa ký tự không an toàn.",
        );
    }

    UrlSanitizeOutcome::allowed(trimmed.to_string())
}

// =========================================================================
// 2. INLINE MEDIA TAG PARSER (`[CHART]`, `[DIAGRAM]`, `[GRAPH]`, `[MODEL3D]`, `[IMAGE]`)
// =========================================================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ExtractedMediaTagsResult {
    pub cleaned_text: String,
    pub blocks: Vec<QuestionMediaBlock>,
    pub security_warnings: Vec<String>,
}

const SUPPORTED_MEDIA_TAGS: &[(&str, &str)] = &[
    ("CHART", "chart"),
    ("DIAGRAM", "diagram"),
    ("GRAPH", "graph"),
    ("MODEL3D", "model3d"),
    ("IMAGE", "image"),
];

/// Parses shorthand `key=val; data=a:1, b:2` into a structured `serde_json::Map`.
fn parse_shorthand_kv_payload(raw_body: &str) -> Map<String, Value> {
    let mut map = Map::new();
    for segment in raw_body.split([';', '\n']) {
        let seg = segment.trim();
        if seg.is_empty() {
            continue;
        }
        let Some((k_raw, v_raw)) = seg.split_once('=') else {
            continue;
        };
        let key = k_raw.trim().to_ascii_lowercase().replace('-', "_");
        let val = v_raw.trim().trim_matches('"').trim_matches('\'');
        if key.is_empty() {
            continue;
        }

        if key == "data" || key == "series" || key == "values" {
            // Parse `a:10, b:25, c:40` into `[{"label": "a", "value": 10.0}, ...]`
            let mut series = Vec::new();
            for pair in val.split(',') {
                let p = pair.trim();
                if p.is_empty() {
                    continue;
                }
                if let Some((lbl, num_s)) = p.split_once(':') {
                    if let Ok(num) = num_s.trim().parse::<f64>() {
                        if num.is_finite() {
                            series.push(json!({
                                "label": lbl.trim(),
                                "value": num,
                            }));
                        }
                    }
                } else if let Ok(num) = p.parse::<f64>() {
                    if num.is_finite() {
                        series.push(json!({
                            "label": format!("#{}", series.len() + 1),
                            "value": num,
                        }));
                    }
                }
            }
            map.insert("data".to_string(), Value::Array(series));
        } else if key == "domain" || key == "x_range" || key == "y_range" {
            let nums: Vec<f64> = val
                .replace("..", ",")
                .split(',')
                .filter_map(|s| s.trim().parse::<f64>().ok())
                .filter(|v| v.is_finite())
                .collect();
            if nums.len() >= 2 {
                map.insert(key, json!([nums[0], nums[1]]));
            } else {
                map.insert(key, Value::String(val.to_string()));
            }
        } else if val.eq_ignore_ascii_case("true") {
            map.insert(key, Value::Bool(true));
        } else if val.eq_ignore_ascii_case("false") {
            map.insert(key, Value::Bool(false));
        } else if let Ok(n) = val.parse::<f64>() {
            if n.is_finite() {
                map.insert(key, json!(n));
            }
        } else {
            map.insert(key, Value::String(val.to_string()));
        }
    }
    map
}

/// Recursively sanitizes a JSON configuration value inside a `QuestionMediaBlock`:
/// - Strips event-handler keys (`onload`, `onerror`, `onclick`, etc.) and `<script` payloads.
/// - Validates URL fields (`url`, `src`, `href`, `image_url`, `texture_url`, `glb_url`) via `sanitize_media_url`.
#[allow(clippy::only_used_in_recursion)]
fn sanitize_media_config_value(
    block_type: &str,
    val: Value,
    warnings: &mut Vec<String>,
    depth: usize,
) -> Value {
    if depth > 8 {
        return Value::Null;
    }
    match val {
        Value::Object(map) => {
            let mut clean = Map::new();
            for (k, v) in map {
                let k_low = k.trim().to_ascii_lowercase();
                if k_low.starts_with("on")
                    || matches!(k_low.as_str(), "html" | "raw_html" | "dangerouslysetinnerhtml" | "script")
                {
                    warnings.push(format!("Đã loại bỏ thuộc tính không an toàn '{k}'."));
                    continue;
                }
                if matches!(
                    k_low.as_str(),
                    "url" | "src" | "href" | "image_url" | "poster" | "texture_url" | "model_url" | "glb_url"
                ) {
                    if let Some(raw_u) = v.as_str() {
                        let outcome = sanitize_media_url(raw_u);
                        if let Some(safe_u) = outcome.safe_url {
                            clean.insert(k, Value::String(safe_u));
                        } else {
                            if let Some(msg) = outcome.notice_vi {
                                warnings.push(msg);
                            }
                            clean.insert("blocked_unsafe_url".to_string(), Value::Bool(true));
                        }
                    }
                    continue;
                }
                let clean_child = sanitize_media_config_value(block_type, v, warnings, depth + 1);
                clean.insert(k, clean_child);
            }
            Value::Object(clean)
        }
        Value::Array(arr) => Value::Array(
            arr.into_iter()
                .take(128)
                .map(|item| sanitize_media_config_value(block_type, item, warnings, depth + 1))
                .collect(),
        ),
        Value::String(s) => {
            // Strip null bytes; for non-diagram fields neutralize raw `<script` tags
            let no_null: String = s.chars().filter(|&c| c != '\0').collect();
            if no_null.to_ascii_lowercase().contains("<script") {
                warnings.push("Đã vô hiệu hóa thẻ mã lệnh nhúng trong nội dung đa phương tiện.".to_string());
                Value::String(escape_html(&no_null))
            } else {
                Value::String(no_null)
            }
        }
        other => other,
    }
}

fn build_sanitized_media_block(
    block_type: &str,
    raw_body: &str,
    seq_index: usize,
    warnings: &mut Vec<String>,
) -> Option<QuestionMediaBlock> {
    let trimmed = raw_body.trim();
    if trimmed.is_empty() {
        return None;
    }

    let parsed_json: Option<Value> = if trimmed.starts_with('{') && trimmed.ends_with('}') {
        serde_json::from_str::<Value>(trimmed).ok()
    } else {
        None
    };

    let raw_config: Value = match (block_type, parsed_json) {
        (_, Some(v)) => v,
        ("image", None) => {
            if trimmed.contains('=') {
                Value::Object(parse_shorthand_kv_payload(trimmed))
            } else {
                json!({ "url": trimmed })
            }
        }
        ("diagram", None) => {
            if trimmed.contains('=') && !trimmed.contains("-->") && !trimmed.contains("---") {
                Value::Object(parse_shorthand_kv_payload(trimmed))
            } else {
                let tree = parse_diagram_to_mindmap_tree(trimmed);
                json!({
                    "source": trimmed,
                    "mindmap_tree": tree,
                })
            }
        }
        ("graph", None) => {
            if trimmed.contains('=') {
                let mut m = parse_shorthand_kv_payload(trimmed);
                if let Some(expr) = m.remove("expr") {
                    m.entry("expression".to_string()).or_insert(expr);
                }
                Value::Object(m)
            } else {
                json!({
                    "expression": trimmed,
                    "x_range": [-6.0, 6.0],
                    "y_range": [-6.0, 6.0],
                })
            }
        }
        ("chart" | "model3d", None) => {
            let m = parse_shorthand_kv_payload(trimmed);
            if m.is_empty() {
                json!({ "preset": trimmed })
            } else {
                Value::Object(m)
            }
        }
        _ => Value::Object(parse_shorthand_kv_payload(trimmed)),
    };

    let sanitized_cfg = sanitize_media_config_value(block_type, raw_config, warnings, 0);

    // If this is an `[IMAGE]` block whose URL was blocked or missing, reject the unsafe image block completely!
    if block_type == "image" {
        let has_valid_url = sanitized_cfg
            .get("url")
            .or_else(|| sanitized_cfg.get("src"))
            .or_else(|| sanitized_cfg.get("image_url"))
            .and_then(Value::as_str)
            .is_some_and(|u| !u.trim().is_empty());
        if !has_valid_url {
            return None;
        }
    }

    let title = sanitized_cfg
        .get("title")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
        .chars()
        .take(140)
        .collect::<String>();
    let caption = sanitized_cfg
        .get("caption")
        .or_else(|| sanitized_cfg.get("alt"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(240).collect::<String>());
    let exam_safe = sanitized_cfg
        .get("exam_safe")
        .and_then(Value::as_bool)
        .unwrap_or(true);

    Some(QuestionMediaBlock {
        id: format!("media-{block_type}-{}", seq_index + 1),
        block_type: block_type.to_string(),
        title,
        caption,
        exam_safe,
        config: sanitized_cfg,
    })
}

/// Extracts and sanitizes all `[CHART]...[/CHART]`, `[DIAGRAM]...[/DIAGRAM]`, `[GRAPH]...[/GRAPH]`,
/// `[MODEL3D]...[/MODEL3D]`, and `[IMAGE]...[/IMAGE]` blocks from a question stem or explanation.
pub fn extract_and_sanitize_media_tags(raw_text: &str) -> ExtractedMediaTagsResult {
    if !raw_text.contains('[') {
        return ExtractedMediaTagsResult {
            cleaned_text: raw_text.trim().to_string(),
            blocks: Vec::new(),
            security_warnings: Vec::new(),
        };
    }

    let mut working = raw_text.to_string();
    let mut blocks: Vec<QuestionMediaBlock> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();

    // Scan sequentially from earliest opening tag so block ordering matches author document order
    loop {
        if blocks.len() >= MAX_MEDIA_BLOCKS_PER_TEXT {
            break;
        }
        let upper = working.to_ascii_uppercase();
        let mut earliest: Option<(usize, usize, usize, &'static str)> = None;

        for &(tag_upper, block_kind) in SUPPORTED_MEDIA_TAGS {
            let open_pat = format!("[{tag_upper}]");
            let close_pat = format!("[/{tag_upper}]");
            if let Some(open_pos) = upper.find(&open_pat) {
                let body_start = open_pos + open_pat.len();
                if let Some(rel_close) = upper[body_start..].find(&close_pat) {
                    let body_end = body_start + rel_close;
                    let close_end = body_end + close_pat.len();
                    let take = match earliest {
                        None => true,
                        Some((prev_open, _, _, _)) => open_pos < prev_open,
                    };
                    if take {
                        earliest = Some((open_pos, body_start, close_end, block_kind));
                    }
                }
            }
        }

        let Some((open_pos, body_start, close_end, block_kind)) = earliest else {
            break;
        };
        let close_tag_len = block_kind.len() + 3; // `[/` + TAG + `]`
        let body_end = close_end.saturating_sub(close_tag_len);
        let raw_body = working[body_start..body_end].to_string();

        if let Some(block) =
            build_sanitized_media_block(block_kind, &raw_body, blocks.len(), &mut warnings)
        {
            blocks.push(block);
        }

        working.replace_range(open_pos..close_end, "\n");
    }

    let cleaned_lines: Vec<&str> = working
        .lines()
        .map(str::trim_end)
        .collect();
    let cleaned_text = cleaned_lines.join("\n").trim().to_string();

    ExtractedMediaTagsResult {
        cleaned_text,
        blocks,
        security_warnings: warnings,
    }
}

/// Sanitizes an existing `QuestionMediaBlock` in-place (returns `None` if an `image` block contains an SSRF/XSS URL).
pub fn sanitize_existing_media_block(
    block: &QuestionMediaBlock,
    warnings: &mut Vec<String>,
) -> Option<QuestionMediaBlock> {
    let kind = block.block_type.trim().to_ascii_lowercase();
    let clean_cfg = sanitize_media_config_value(&kind, block.config.clone(), warnings, 0);
    if kind == "image" {
        let valid_url = clean_cfg
            .get("url")
            .or_else(|| clean_cfg.get("src"))
            .or_else(|| clean_cfg.get("image_url"))
            .and_then(Value::as_str)
            .is_some_and(|u| !u.trim().is_empty());
        if !valid_url {
            return None;
        }
    }
    Some(QuestionMediaBlock {
        id: if block.id.trim().is_empty() {
            format!("media-{kind}")
        } else {
            block.id.trim().chars().take(64).collect()
        },
        block_type: kind,
        title: block.title.trim().chars().take(140).collect(),
        caption: block
            .caption
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.chars().take(240).collect()),
        exam_safe: block.exam_safe,
        config: clean_cfg,
    })
}

/// Enriches & sanitizes all questions and passages of an `Exam` in-place:
/// - Extracts inline `[CHART]`/`[DIAGRAM]`/`[GRAPH]`/`[MODEL3D]`/`[IMAGE]` tags from `content` and `explanation`
/// - Sanitizes pre-existing `media_blocks`, `explanation_media_blocks`, `image_url`, and `media_urls` against XSS/SSRF.
///
/// Returns all plain-Vietnamese security notices generated during sanitization.
pub fn enrich_exam_questions_media(exam: &mut Exam) -> Vec<String> {
    let mut all_warnings = Vec::new();

    for passage in &mut exam.passages {
        passage.media_urls.retain_mut(|u| {
            let res = sanitize_media_url(u);
            if let Some(safe) = res.safe_url {
                *u = safe;
                true
            } else {
                if let Some(msg) = res.notice_vi {
                    all_warnings.push(msg);
                }
                false
            }
        });
    }

    for q in &mut exam.questions {
        all_warnings.extend(enrich_single_question_media(q));
    }

    all_warnings
}

pub fn enrich_single_question_media(q: &mut Question) -> Vec<String> {
    let mut warnings = Vec::new();

    // 1. Sanitize direct `image_url` and `media_urls`
    if let Some(ref raw_img) = q.image_url {
        let out = sanitize_media_url(raw_img);
        if let Some(safe) = out.safe_url {
            q.image_url = Some(safe);
        } else {
            if let Some(msg) = out.notice_vi {
                warnings.push(msg);
            }
            q.image_url = None;
        }
    }
    q.media_urls.retain_mut(|u| {
        let out = sanitize_media_url(u);
        if let Some(safe) = out.safe_url {
            *u = safe;
            true
        } else {
            if let Some(msg) = out.notice_vi {
                warnings.push(msg);
            }
            false
        }
    });

    // 2. Sanitize pre-existing `media_blocks` & `explanation_media_blocks`
    q.media_blocks = q
        .media_blocks
        .iter()
        .filter_map(|b| sanitize_existing_media_block(b, &mut warnings))
        .collect();
    q.explanation_media_blocks = q
        .explanation_media_blocks
        .iter()
        .filter_map(|b| sanitize_existing_media_block(b, &mut warnings))
        .collect();

    // 3. Extract inline tags from `content`
    let stem_res = extract_and_sanitize_media_tags(&q.content);
    if !stem_res.blocks.is_empty() || !stem_res.security_warnings.is_empty() {
        q.content = stem_res.cleaned_text;
        q.media_blocks.extend(stem_res.blocks);
        warnings.extend(stem_res.security_warnings);
    }

    // 4. Extract inline tags from `explanation`
    let expl_res = extract_and_sanitize_media_tags(&q.explanation);
    if !expl_res.blocks.is_empty() || !expl_res.security_warnings.is_empty() {
        q.explanation = expl_res.cleaned_text;
        q.explanation_media_blocks.extend(expl_res.blocks);
        warnings.extend(expl_res.security_warnings);
    }

    q.media_blocks.truncate(MAX_MEDIA_BLOCKS_PER_TEXT);
    q.explanation_media_blocks.truncate(MAX_MEDIA_BLOCKS_PER_TEXT);
    warnings
}

// =========================================================================
// 3. MINDMAP LEGACY DIAGRAM & AST NORMALIZER + STANDALONE SVG RENDERERS
// =========================================================================

const MINDMAP_COLOR_GROUPS: [&str; 6] = [
    "indigo", "emerald", "amber", "rose", "cyan", "violet",
];

fn clean_mindmap_text(raw: &str, max_chars: usize) -> String {
    // Strip raw HTML tags like `<script>...</script>` or `<b>` into safe plain text
    let mut plain = String::with_capacity(raw.len().min(max_chars + 16));
    let mut in_tag = false;
    for ch in raw.chars() {
        if ch == '\0' || (ch.is_control() && ch != ' ') {
            continue;
        }
        if ch == '<' {
            in_tag = true;
            continue;
        }
        if ch == '>' && in_tag {
            in_tag = false;
            continue;
        }
        if !in_tag {
            plain.push(ch);
        }
    }
    let collapsed = plain.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = collapsed.trim();
    if trimmed.chars().count() > max_chars {
        let mut s: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
        s.push('…');
        s
    } else {
        trimmed.to_string()
    }
}

fn normalize_node_recursive(
    node: &MindmapNode,
    depth: usize,
    path_prefix: &str,
    inherited_color: Option<&str>,
    total_counter: &mut usize,
) -> Option<MindmapNode> {
    if depth > MAX_MINDMAP_DEPTH || *total_counter >= MAX_MINDMAP_NODES {
        return None;
    }
    *total_counter += 1;

    let label = {
        let cleaned = clean_mindmap_text(&node.label, 120);
        if cleaned.is_empty() {
            if depth == 1 {
                "Chủ đề trọng tâm".to_string()
            } else {
                format!("Ý chính {}", *total_counter)
            }
        } else {
            cleaned
        }
    };

    let summary = node
        .summary
        .as_deref()
        .map(|s| clean_mindmap_text(s, 220))
        .filter(|s| !s.is_empty());

    let id = {
        let raw_id: String = node
            .id
            .trim()
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .take(40)
            .collect();
        if raw_id.is_empty() {
            path_prefix.to_string()
        } else {
            raw_id
        }
    };

    let color_group = node
        .color_group
        .as_deref()
        .map(|s| clean_mindmap_text(s, 24).to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .or_else(|| inherited_color.map(str::to_string));

    let mut children = Vec::new();
    if depth < MAX_MINDMAP_DEPTH {
        for (idx, child) in node.children.iter().enumerate() {
            if *total_counter >= MAX_MINDMAP_NODES {
                break;
            }
            let branch_color = if depth == 1 {
                Some(MINDMAP_COLOR_GROUPS[idx % MINDMAP_COLOR_GROUPS.len()])
            } else {
                color_group.as_deref()
            };
            let child_prefix = format!("{path_prefix}-{idx}");
            if let Some(norm_child) = normalize_node_recursive(
                child,
                depth + 1,
                &child_prefix,
                branch_color,
                total_counter,
            ) {
                children.push(norm_child);
            }
        }
    }

    Some(MindmapNode {
        id,
        label,
        summary,
        color_group,
        children,
    })
}

/// Normalizes any `MindmapNode` tree into a bounded-depth (`<= 8`), bounded-size (`<= 128`),
/// XSS-clean AST with deterministic IDs and branch color groups.
pub fn normalize_mindmap_tree(root: &MindmapNode) -> MindmapNode {
    let mut counter = 0usize;
    normalize_node_recursive(root, 1, "mm-0", Some("indigo"), &mut counter).unwrap_or_else(|| {
        MindmapNode {
            id: "mm-0".to_string(),
            label: "Chủ đề trọng tâm".to_string(),
            summary: None,
            color_group: Some("indigo".to_string()),
            children: Vec::new(),
        }
    })
}

/// Parses a single Mermaid endpoint token like `A[Hàm số bậc hai]`, `B(Đạo hàm)`, `C{Cực trị}`,
/// `D((Đỉnh I))`, or bare `NodeA` into `(node_id, display_label)`.
fn parse_mermaid_node_token(raw_tok: &str) -> Option<(String, String)> {
    let trimmed = raw_tok.trim().trim_end_matches(';').trim();
    if trimmed.is_empty() {
        return None;
    }

    for (open_delim, close_delim) in [
        ("((", "))"),
        ("([", "])"),
        ("[[", "]]"),
        ("{{", "}}"),
        ("[", "]"),
        ("(", ")"),
        ("{", "}"),
        (">", "]"),
    ] {
        if let Some(open_idx) = trimmed.find(open_delim) {
            let id_part = trimmed[..open_idx].trim();
            let after_open = &trimmed[open_idx + open_delim.len()..];
            if let Some(close_idx) = after_open.rfind(close_delim) {
                let raw_id = if id_part.is_empty() {
                    &after_open[..close_idx]
                } else {
                    id_part
                };
                let label_raw = after_open[..close_idx]
                    .trim()
                    .trim_matches('"')
                    .trim_matches('\'');
                let id_clean = clean_mindmap_text(raw_id, 40).replace(' ', "_");
                let label_clean = clean_mindmap_text(label_raw, 120);
                if !id_clean.is_empty() {
                    return Some((
                        id_clean.clone(),
                        if label_clean.is_empty() {
                            id_clean
                        } else {
                            label_clean
                        },
                    ));
                }
            }
        }
    }

    let bare = clean_mindmap_text(trimmed.trim_matches('"').trim_matches('\''), 80);
    if bare.is_empty() {
        None
    } else {
        let id = bare.replace(' ', "_");
        Some((id, bare))
    }
}

/// Splits a Mermaid flowchart edge line (`A[Root] --> B[Child]`, `A -->|label| B`, `A ==> B`, `A --- B`)
/// into `(lhs_token, edge_note, rhs_token)`.
fn split_mermaid_edge_line(line: &str) -> Option<(&str, Option<String>, &str)> {
    for arrow in ["==>", "-.->", "-->", "---", "->", "--"] {
        if let Some(pos) = line.find(arrow) {
            let lhs = line[..pos].trim();
            let mut rhs = line[pos + arrow.len()..].trim();
            let mut edge_note = None;
            if let Some(after_pipe) = rhs.strip_prefix('|') {
                if let Some(end_pipe) = after_pipe.find('|') {
                    let note = clean_mindmap_text(&after_pipe[..end_pipe], 80);
                    if !note.is_empty() {
                        edge_note = Some(note);
                    }
                    rhs = after_pipe[end_pipe + 1..].trim();
                }
            }
            if !lhs.is_empty() && !rhs.is_empty() {
                return Some((lhs, edge_note, rhs));
            }
        }
    }
    None
}

fn parse_mermaid_flowchart_to_tree(raw: &str) -> Option<MindmapNode> {
    let mut labels: HashMap<String, String> = HashMap::new();
    let mut summaries: HashMap<String, String> = HashMap::new();
    let mut adj: HashMap<String, Vec<String>> = HashMap::new();
    let mut incoming_count: HashMap<String, usize> = HashMap::new();
    let mut order_seen: Vec<String> = Vec::new();

    let register_id = |id: &str, seen: &mut Vec<String>| {
        if !seen.iter().any(|x| x == id) {
            seen.push(id.to_string());
        }
    };

    for raw_line in raw.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with("%%") {
            continue;
        }
        let lower = line.to_ascii_lowercase();
        if lower.starts_with("graph ")
            || lower == "graph"
            || lower.starts_with("flowchart ")
            || lower == "flowchart"
            || lower.starts_with("subgraph ")
            || lower == "end"
            || lower.starts_with("style ")
            || lower.starts_with("classdef ")
            || lower.starts_with("class ")
            || lower.starts_with("linkstyle ")
            || lower.starts_with("click ")
        {
            continue;
        }

        // Support semicolon-separated edges on one line
        for stmt in line.split(';') {
            let s = stmt.trim();
            if s.is_empty() {
                continue;
            }
            if let Some((lhs_raw, edge_note, rhs_raw)) = split_mermaid_edge_line(s) {
                if let (Some((u_id, u_lbl)), Some((v_id, v_lbl))) = (
                    parse_mermaid_node_token(lhs_raw),
                    parse_mermaid_node_token(rhs_raw),
                ) {
                    register_id(&u_id, &mut order_seen);
                    register_id(&v_id, &mut order_seen);
                    labels
                        .entry(u_id.clone())
                        .and_modify(|cur| {
                            if cur == &u_id && u_lbl != u_id {
                                *cur = u_lbl.clone();
                            }
                        })
                        .or_insert(u_lbl);
                    labels
                        .entry(v_id.clone())
                        .and_modify(|cur| {
                            if cur == &v_id && v_lbl != v_id {
                                *cur = v_lbl.clone();
                            }
                        })
                        .or_insert(v_lbl);
                    if let Some(note) = edge_note {
                        summaries.entry(v_id.clone()).or_insert(note);
                    }
                    let children = adj.entry(u_id).or_default();
                    if !children.contains(&v_id) {
                        children.push(v_id.clone());
                        *incoming_count.entry(v_id).or_insert(0) += 1;
                    }
                }
            }
        }
    }

    if order_seen.is_empty() {
        return None;
    }

    // Choose roots with zero incoming edges (preserving appearance order)
    let mut roots: Vec<String> = order_seen
        .iter()
        .filter(|id| incoming_count.get(*id).copied().unwrap_or(0) == 0)
        .cloned()
        .collect();
    if roots.is_empty() {
        roots.push(order_seen[0].clone());
    }

    fn build_dfs(
        curr: &str,
        labels: &HashMap<String, String>,
        summaries: &HashMap<String, String>,
        adj: &HashMap<String, Vec<String>>,
        visited: &mut HashSet<String>,
        depth: usize,
    ) -> MindmapNode {
        visited.insert(curr.to_string());
        let mut children = Vec::new();
        if depth < MAX_MINDMAP_DEPTH {
            if let Some(next_ids) = adj.get(curr) {
                for nxt in next_ids {
                    if !visited.contains(nxt) && visited.len() < MAX_MINDMAP_NODES {
                        children.push(build_dfs(nxt, labels, summaries, adj, visited, depth + 1));
                    }
                }
            }
        }
        MindmapNode {
            id: curr.to_string(),
            label: labels
                .get(curr)
                .cloned()
                .unwrap_or_else(|| curr.to_string()),
            summary: summaries.get(curr).cloned(),
            color_group: None,
            children,
        }
    }

    let mut visited = HashSet::new();
    let root_node = if roots.len() == 1 {
        build_dfs(&roots[0], &labels, &summaries, &adj, &mut visited, 1)
    } else {
        let mut top_children = Vec::new();
        for r in &roots {
            if !visited.contains(r) && visited.len() < MAX_MINDMAP_NODES {
                top_children.push(build_dfs(r, &labels, &summaries, &adj, &mut visited, 2));
            }
        }
        MindmapNode {
            id: "mm-root".to_string(),
            label: "Sơ đồ kiến thức tổng hợp".to_string(),
            summary: None,
            color_group: Some("indigo".to_string()),
            children: top_children,
        }
    };

    Some(normalize_mindmap_tree(&root_node))
}

fn parse_indented_outline_to_tree(raw: &str) -> MindmapNode {
    let mut items: Vec<(usize, String, Option<String>)> = Vec::new();

    for raw_line in raw.lines() {
        let trimmed_end = raw_line.trim_end();
        if trimmed_end.trim().is_empty() {
            continue;
        }
        let trimmed = trimmed_end.trim_start();
        let lower = trimmed.to_ascii_lowercase();
        if lower == "mindmap" || lower.starts_with("```") {
            continue;
        }

        // Compute indent level from leading spaces/tabs OR Markdown `#` heading depth
        let (indent_rank, content_slice) = if trimmed.starts_with('#') {
            let hashes = trimmed.chars().take_while(|&c| c == '#').count();
            (hashes.saturating_sub(1) * 2, trimmed[hashes..].trim())
        } else {
            let space_equiv: usize = trimmed_end
                .chars()
                .take_while(|c| c.is_whitespace())
                .map(|c| if c == '\t' { 2 } else { 1 })
                .sum();
            let stripped = trimmed
                .strip_prefix("- ")
                .or_else(|| trimmed.strip_prefix("* "))
                .or_else(|| trimmed.strip_prefix("+ "))
                .or_else(|| trimmed.strip_prefix("• "))
                .unwrap_or_else(|| {
                    // Strip numbered prefix like `1. ` or `2) `
                    let digits_end = trimmed.chars().take_while(|c| c.is_ascii_digit()).count();
                    if digits_end > 0 {
                        let rest = &trimmed[digits_end..];
                        rest.strip_prefix(". ")
                            .or_else(|| rest.strip_prefix(") "))
                            .unwrap_or(trimmed)
                    } else {
                        trimmed
                    }
                });
            (space_equiv, stripped)
        };

        // Also unpack Mermaid `mindmap` wrapper tokens like `root((Chủ đề))`
        let parsed_lbl = parse_mermaid_node_token(content_slice)
            .map(|(_, l)| l)
            .unwrap_or_else(|| clean_mindmap_text(content_slice, 120));

        if parsed_lbl.is_empty() {
            continue;
        }

        let (label, summary) = match parsed_lbl.split_once(" : ") {
            Some((l, s)) if !l.trim().is_empty() => (
                clean_mindmap_text(l, 120),
                Some(clean_mindmap_text(s, 200)).filter(|x| !x.is_empty()),
            ),
            _ => (parsed_lbl, None),
        };

        items.push((indent_rank, label, summary));
        if items.len() >= MAX_MINDMAP_NODES {
            break;
        }
    }

    if items.is_empty() {
        return normalize_mindmap_tree(&MindmapNode {
            id: "mm-0".to_string(),
            label: "Chủ đề trọng tâm".to_string(),
            summary: None,
            color_group: Some("indigo".to_string()),
            children: Vec::new(),
        });
    }

    // Build nested hierarchy from `(indent_rank, label, summary)` using recursive slice partition
    fn build_outline_slice(
        slice: &[(usize, String, Option<String>)],
        idx_offset: usize,
        depth: usize,
    ) -> Vec<MindmapNode> {
        if slice.is_empty() || depth > MAX_MINDMAP_DEPTH {
            return Vec::new();
        }
        let min_indent = slice.iter().map(|(ind, _, _)| *ind).min().unwrap_or(0);
        let mut nodes = Vec::new();
        let mut i = 0usize;

        while i < slice.len() {
            let (_, ref lbl, ref sum) = slice[i];
            let mut j = i + 1;
            while j < slice.len() && slice[j].0 > min_indent {
                j += 1;
            }
            let children = if i + 1 < j && depth < MAX_MINDMAP_DEPTH {
                build_outline_slice(&slice[i + 1..j], idx_offset + i + 1, depth + 1)
            } else {
                Vec::new()
            };
            nodes.push(MindmapNode {
                id: format!("mm-{}", idx_offset + i),
                label: lbl.clone(),
                summary: sum.clone(),
                color_group: None,
                children,
            });
            i = j;
        }
        nodes
    }

    let top_nodes = build_outline_slice(&items, 0, 1);
    let root = if top_nodes.len() == 1 {
        top_nodes.into_iter().next().unwrap_or_default()
    } else {
        MindmapNode {
            id: "mm-0".to_string(),
            label: "Sơ đồ tổng quan bài học".to_string(),
            summary: None,
            color_group: Some("indigo".to_string()),
            children: top_nodes,
        }
    };
    normalize_mindmap_tree(&root)
}

/// Deterministically converts JSON (`MindmapNode`, `{ "root": ... }`, `{ "nodes": ..., "edges": ... }`),
/// Mermaid flowcharts (`A[Label] --> B[Label]`), Mermaid `mindmap` blocks, or indented outlines
/// into a bounded-depth (`<= 8`), XSS-clean `MindmapNode` tree.
pub fn parse_diagram_to_mindmap_tree(raw_input: &str) -> MindmapNode {
    let mut trimmed = raw_input.trim();
    // Strip optional markdown code fences ```mermaid ... ``` or ```json ... ```
    if let Some(after_fence) = trimmed.strip_prefix("```") {
        if let Some(nl_pos) = after_fence.find('\n') {
            let body = &after_fence[nl_pos + 1..];
            trimmed = body.strip_suffix("```").unwrap_or(body).trim();
        }
    }

    if trimmed.is_empty() {
        return normalize_mindmap_tree(&MindmapNode::default());
    }

    // 1. JSON payload (`MindmapNode`, `{ "root": MindmapNode }`, or `{ "nodes": [...], "edges": [...] }`)
    if trimmed.starts_with('{') {
        if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
            if let Some(root_val) = val.get("root") {
                if let Ok(node) = serde_json::from_value::<MindmapNode>(root_val.clone()) {
                    return normalize_mindmap_tree(&node);
                }
            }
            if val.get("label").is_some() || val.get("children").is_some() {
                if let Ok(node) = serde_json::from_value::<MindmapNode>(val.clone()) {
                    return normalize_mindmap_tree(&node);
                }
            }
            if let Some(nodes_arr) = val.get("nodes").and_then(Value::as_array) {
                let mut synth_lines = vec!["graph TD".to_string()];
                let mut id_to_lbl: HashMap<String, String> = HashMap::new();
                for n in nodes_arr.iter().take(MAX_MINDMAP_NODES) {
                    let id = n
                        .get("id")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .trim()
                        .to_string();
                    let lbl = n
                        .get("label")
                        .or_else(|| n.get("title"))
                        .and_then(Value::as_str)
                        .unwrap_or(&id)
                        .trim()
                        .to_string();
                    if !id.is_empty() {
                        id_to_lbl.insert(id, lbl);
                    }
                }
                if let Some(edges_arr) = val.get("edges").and_then(Value::as_array) {
                    for e in edges_arr.iter().take(MAX_MINDMAP_NODES * 2) {
                        let from = e
                            .get("from")
                            .or_else(|| e.get("source"))
                            .and_then(Value::as_str)
                            .unwrap_or("");
                        let to = e
                            .get("to")
                            .or_else(|| e.get("target"))
                            .and_then(Value::as_str)
                            .unwrap_or("");
                        if !from.is_empty() && !to.is_empty() {
                            let fl = id_to_lbl.get(from).map(String::as_str).unwrap_or(from);
                            let tl = id_to_lbl.get(to).map(String::as_str).unwrap_or(to);
                            synth_lines.push(format!("{from}[{fl}] --> {to}[{tl}]"));
                        }
                    }
                }
                if let Some(tree) = parse_mermaid_flowchart_to_tree(&synth_lines.join("\n")) {
                    return tree;
                }
            }
        }
    }

    // 2. Mermaid Flowchart (`-->`, `==>`, `-.->`, `---`, `->`)
    if trimmed.contains("-->")
        || trimmed.contains("==>")
        || trimmed.contains("-.->")
        || trimmed.contains("---")
        || trimmed.to_ascii_lowercase().starts_with("graph ")
        || trimmed.to_ascii_lowercase().starts_with("flowchart ")
    {
        if let Some(tree) = parse_mermaid_flowchart_to_tree(trimmed) {
            return tree;
        }
    }

    // 3. Indented outline / Mermaid `mindmap` / Markdown bullets
    parse_indented_outline_to_tree(trimmed)
}

/// Normalizes all `MindmapTree` blocks inside an `InteractiveLesson` in-place.
#[allow(dead_code)]
pub fn normalize_interactive_lesson_mindmaps(lesson: &mut InteractiveLesson) {
    for block in &mut lesson.blocks {
        if let LessonBlock::MindmapTree { root, .. } = block {
            *root = normalize_mindmap_tree(root);
        }
    }
}

#[allow(dead_code)]
fn mindmap_palette_hex(color_group: Option<&str>) -> (&'static str, &'static str, &'static str) {
    match color_group.unwrap_or("indigo") {
        "emerald" => ("#ECFDF5", "#059669", "#064E3B"),
        "amber" => ("#FFFBEB", "#D97706", "#78350F"),
        "rose" => ("#FFF1F2", "#E11D48", "#881337"),
        "cyan" => ("#ECFEFF", "#0891B2", "#164E63"),
        "violet" => ("#F5F3FF", "#7C3AED", "#4C1D95"),
        _ => ("#EEF2FF", "#4F46E5", "#1E1B4B"),
    }
}

/// Renders a normalized `MindmapNode` tree into a standalone, responsive, XSS-safe `<svg>` string.
#[allow(dead_code)]
pub fn render_mindmap_svg(raw_root: &MindmapNode) -> String {
    let root = normalize_mindmap_tree(raw_root);

    struct LayoutBox<'a> {
        node: &'a MindmapNode,
        depth: usize,
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        parent_xy: Option<(f64, f64)>,
    }

    fn measure_leaves(n: &MindmapNode) -> usize {
        if n.children.is_empty() {
            1
        } else {
            n.children.iter().map(measure_leaves).sum::<usize>().max(1)
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn place_nodes<'a>(
        node: &'a MindmapNode,
        depth: usize,
        y_top: f64,
        row_unit: f64,
        parent_right_xy: Option<(f64, f64)>,
        out: &mut Vec<LayoutBox<'a>>,
        max_x: &mut f64,
        max_y: &mut f64,
    ) {
        let leaves = measure_leaves(node) as f64;
        let span_h = leaves * row_unit;
        let center_y = y_top + span_h * 0.5;
        let box_w = 200.0_f64;
        let box_h = if node.summary.is_some() { 54.0 } else { 38.0 };
        let x = 28.0 + (depth as f64) * 248.0;
        let y = center_y - box_h * 0.5;

        *max_x = max_x.max(x + box_w + 32.0);
        *max_y = max_y.max(y + box_h + 28.0);

        out.push(LayoutBox {
            node,
            depth,
            x,
            y,
            w: box_w,
            h: box_h,
            parent_xy: parent_right_xy,
        });

        let my_right = (x + box_w, center_y);
        let mut cursor_y = y_top;
        for child in &node.children {
            let c_leaves = measure_leaves(child) as f64;
            let c_span = c_leaves * row_unit;
            place_nodes(
                child,
                depth + 1,
                cursor_y,
                row_unit,
                Some(my_right),
                out,
                max_x,
                max_y,
            );
            cursor_y += c_span;
        }
    }

    let mut boxes = Vec::new();
    let mut width = 320.0_f64;
    let mut height = 120.0_f64;
    place_nodes(
        &root,
        0,
        24.0,
        70.0,
        None,
        &mut boxes,
        &mut width,
        &mut height,
    );

    let w_int = width.ceil() as i64;
    let h_int = height.ceil() as i64;
    let safe_root_title = escape_html(&root.label);

    let mut svg = String::with_capacity(1024 + boxes.len() * 340);
    svg.push_str(&format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {w_int} {h_int}\" width=\"100%\" role=\"img\" aria-label=\"Sơ đồ tư duy: {safe_root_title}\">\n"
    ));
    svg.push_str(&format!("  <title>Sơ đồ tư duy: {safe_root_title}</title>\n"));
    svg.push_str(&format!(
        "  <rect x=\"0\" y=\"0\" width=\"{w_int}\" height=\"{h_int}\" rx=\"12\" fill=\"#F8FAFC\" />\n"
    ));

    // Draw smooth cubic Bézier connectors first
    for b in &boxes {
        if let Some((px, py)) = b.parent_xy {
            let tx = b.x;
            let ty = b.y + b.h * 0.5;
            let cx1 = px + (tx - px) * 0.48;
            let cx2 = px + (tx - px) * 0.52;
            let (_, stroke, _) = mindmap_palette_hex(b.node.color_group.as_deref());
            svg.push_str(&format!(
                "  <path d=\"M {px:.1} {py:.1} C {cx1:.1} {py:.1}, {cx2:.1} {ty:.1}, {tx:.1} {ty:.1}\" fill=\"none\" stroke=\"{stroke}\" stroke-width=\"2\" stroke-opacity=\"0.65\" />\n"
            ));
        }
    }

    // Draw node cards & escaped text labels
    for b in &boxes {
        let (fill, stroke, ink) = if b.depth == 0 {
            ("#1E1B4B", "#4F46E5", "#FFFFFF")
        } else {
            mindmap_palette_hex(b.node.color_group.as_deref())
        };
        let label_trunc: String = b.node.label.chars().take(26).collect();
        let label_disp = if b.node.label.chars().count() > 26 {
            format!("{}…", escape_html(&label_trunc))
        } else {
            escape_html(&b.node.label)
        };

        svg.push_str(&format!(
            "  <g transform=\"translate({:.1},{:.1})\">\n",
            b.x, b.y
        ));
        svg.push_str(&format!(
            "    <rect x=\"0\" y=\"0\" width=\"{:.1}\" height=\"{:.1}\" rx=\"9\" fill=\"{fill}\" stroke=\"{stroke}\" stroke-width=\"1.8\" />\n",
            b.w, b.h
        ));
        let text_y = if b.node.summary.is_some() { 21.0 } else { 23.5 };
        svg.push_str(&format!(
            "    <text x=\"12\" y=\"{text_y:.1}\" fill=\"{ink}\" font-family=\"system-ui, -apple-system, sans-serif\" font-size=\"12.5\" font-weight=\"600\">{label_disp}</text>\n"
        ));
        if let Some(ref sum) = b.node.summary {
            let sum_trunc: String = sum.chars().take(30).collect();
            let sum_disp = if sum.chars().count() > 30 {
                format!("{}…", escape_html(&sum_trunc))
            } else {
                escape_html(sum)
            };
            let sub_ink = if b.depth == 0 { "#CBD5E1" } else { "#475569" };
            svg.push_str(&format!(
                "    <text x=\"12\" y=\"39\" fill=\"{sub_ink}\" font-family=\"system-ui, -apple-system, sans-serif\" font-size=\"10.5\">{sum_disp}</text>\n"
            ));
        }
        svg.push_str("  </g>\n");
    }

    svg.push_str("</svg>");
    svg
}

/// Evaluates simple educational math expressions `f(x)` (`x`, `+`, `-`, `*`, `/`, `^`, `sin`, `cos`, `sqrt`, `abs`)
/// deterministically without any dynamic script execution, returning `Some(y)` when finite.
#[allow(dead_code)]
fn eval_safe_math_y(expr: &str, x: f64) -> Option<f64> {
    // Minimal recursive-descent parser for arithmetic & elementary functions of `x`
    struct Parser<'a> {
        bytes: &'a [u8],
        pos: usize,
        x_val: f64,
    }

    impl<'a> Parser<'a> {
        fn skip_ws(&mut self) {
            while self.pos < self.bytes.len() && self.bytes[self.pos].is_ascii_whitespace() {
                self.pos += 1;
            }
        }

        fn parse_expr(&mut self) -> Option<f64> {
            let mut v = self.parse_term()?;
            loop {
                self.skip_ws();
                if self.pos >= self.bytes.len() {
                    break;
                }
                match self.bytes[self.pos] {
                    b'+' => {
                        self.pos += 1;
                        v += self.parse_term()?;
                    }
                    b'-' => {
                        self.pos += 1;
                        v -= self.parse_term()?;
                    }
                    _ => break,
                }
            }
            Some(v)
        }

        fn parse_term(&mut self) -> Option<f64> {
            let mut v = self.parse_power()?;
            loop {
                self.skip_ws();
                if self.pos >= self.bytes.len() {
                    break;
                }
                let b = self.bytes[self.pos];
                if b == b'*' {
                    self.pos += 1;
                    v *= self.parse_power()?;
                } else if b == b'/' {
                    self.pos += 1;
                    let denom = self.parse_power()?;
                    if denom.abs() < 1e-12 {
                        return None;
                    }
                    v /= denom;
                } else if b == b'x' || b == b'X' || b == b'(' {
                    // Implicit multiplication e.g. `2x` or `3(x+1)`
                    v *= self.parse_power()?;
                } else {
                    break;
                }
            }
            Some(v)
        }

        fn parse_power(&mut self) -> Option<f64> {
            let base = self.parse_unary()?;
            self.skip_ws();
            if self.pos < self.bytes.len() && self.bytes[self.pos] == b'^' {
                self.pos += 1;
                let exp = self.parse_unary()?;
                Some(base.powf(exp))
            } else {
                Some(base)
            }
        }

        fn parse_unary(&mut self) -> Option<f64> {
            self.skip_ws();
            if self.pos >= self.bytes.len() {
                return None;
            }
            match self.bytes[self.pos] {
                b'+' => {
                    self.pos += 1;
                    self.parse_unary()
                }
                b'-' => {
                    self.pos += 1;
                    Some(-self.parse_unary()?)
                }
                _ => self.parse_primary(),
            }
        }

        fn parse_primary(&mut self) -> Option<f64> {
            self.skip_ws();
            if self.pos >= self.bytes.len() {
                return None;
            }
            let b = self.bytes[self.pos];
            if b == b'(' {
                self.pos += 1;
                let v = self.parse_expr()?;
                self.skip_ws();
                if self.pos < self.bytes.len() && self.bytes[self.pos] == b')' {
                    self.pos += 1;
                }
                return Some(v);
            }
            if b.is_ascii_digit() || b == b'.' {
                let start = self.pos;
                while self.pos < self.bytes.len()
                    && (self.bytes[self.pos].is_ascii_digit() || self.bytes[self.pos] == b'.')
                {
                    self.pos += 1;
                }
                let s = std::str::from_utf8(&self.bytes[start..self.pos]).ok()?;
                return s.parse::<f64>().ok();
            }
            if b.is_ascii_alphabetic() {
                let start = self.pos;
                while self.pos < self.bytes.len() && self.bytes[self.pos].is_ascii_alphabetic() {
                    self.pos += 1;
                }
                let ident = std::str::from_utf8(&self.bytes[start..self.pos])
                    .ok()?
                    .to_ascii_lowercase();
                match ident.as_str() {
                    "x" => return Some(self.x_val),
                    "pi" => return Some(std::f64::consts::PI),
                    "e" => return Some(std::f64::consts::E),
                    func => {
                        let arg = self.parse_unary()?;
                        let res = match func {
                            "sin" => arg.sin(),
                            "cos" => arg.cos(),
                            "tan" => arg.tan(),
                            "sqrt" => {
                                if arg < 0.0 {
                                    return None;
                                }
                                arg.sqrt()
                            }
                            "abs" => arg.abs(),
                            "ln" | "log" => {
                                if arg <= 0.0 {
                                    return None;
                                }
                                arg.ln()
                            }
                            "exp" => arg.exp(),
                            _ => return None,
                        };
                        return Some(res);
                    }
                }
            }
            None
        }
    }

    let cleaned = expr
        .trim()
        .trim_start_matches("y=")
        .trim_start_matches("y =")
        .trim_start_matches("f(x)=")
        .trim_start_matches("f(x) =")
        .trim();
    if cleaned.is_empty() || cleaned.len() > 160 {
        return None;
    }
    let mut p = Parser {
        bytes: cleaned.as_bytes(),
        pos: 0,
        x_val: x,
    };
    let val = p.parse_expr()?;
    p.skip_ws();
    if p.pos == p.bytes.len() && val.is_finite() {
        Some(val)
    } else {
        None
    }
}

/// Renders a standalone, zero-XSS `<svg>` chart (`bar`, `line`, `pie`, or `function`) from JSON config.
#[allow(dead_code)]
pub fn render_chart_svg(config: &Value) -> String {
    let kind = config
        .get("kind")
        .or_else(|| config.get("chart_kind"))
        .or_else(|| config.get("type"))
        .and_then(Value::as_str)
        .unwrap_or("bar")
        .trim()
        .to_ascii_lowercase();
    let title = escape_html(
        config
            .get("title")
            .and_then(Value::as_str)
            .unwrap_or("Biểu đồ dữ liệu trực quan")
            .trim(),
    );

    let mut points: Vec<(String, f64)> = Vec::new();
    if let Some(arr) = config
        .get("data")
        .or_else(|| config.get("series"))
        .and_then(Value::as_array)
    {
        for (idx, entry) in arr.iter().take(24).enumerate() {
            if let Some(num) = entry.as_f64().filter(|v| v.is_finite()) {
                points.push((format!("Mục {}", idx + 1), num));
            } else if let Some(obj) = entry.as_object() {
                let lbl = obj
                    .get("label")
                    .or_else(|| obj.get("name"))
                    .or_else(|| obj.get("x"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
                    .unwrap_or_else(|| format!("Mục {}", idx + 1));
                let val = obj
                    .get("value")
                    .or_else(|| obj.get("y"))
                    .and_then(Value::as_f64)
                    .filter(|v| v.is_finite())
                    .unwrap_or(0.0);
                points.push((lbl, val));
            }
        }
    }

    let width = 560;
    let height = 320;
    let mut svg = String::with_capacity(2048);
    svg.push_str(&format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {width} {height}\" width=\"100%\" role=\"img\" aria-label=\"{title}\">\n"
    ));
    svg.push_str(&format!("  <title>{title}</title>\n"));
    svg.push_str(&format!(
        "  <rect x=\"0\" y=\"0\" width=\"{width}\" height=\"{height}\" rx=\"12\" fill=\"#FFFFFF\" stroke=\"#E2E8F0\" />\n"
    ));
    svg.push_str(&format!(
        "  <text x=\"280\" y=\"28\" text-anchor=\"middle\" fill=\"#0F172A\" font-family=\"system-ui, sans-serif\" font-size=\"14\" font-weight=\"700\">{title}</text>\n"
    ));

    // Function plot mode (`kind == "function"` or config has `expression`)
    if kind == "function" || config.get("expression").is_some() {
        let expr = config
            .get("expression")
            .and_then(Value::as_str)
            .unwrap_or("x^2");
        let (x_min, x_max) = config
            .get("x_range")
            .and_then(Value::as_array)
            .filter(|a| a.len() >= 2)
            .and_then(|a| Some((a[0].as_f64()?, a[1].as_f64()?)))
            .filter(|(lo, hi)| lo.is_finite() && hi.is_finite() && hi > lo)
            .unwrap_or((-5.0, 5.0));
        let (y_min, y_max) = config
            .get("y_range")
            .and_then(Value::as_array)
            .filter(|a| a.len() >= 2)
            .and_then(|a| Some((a[0].as_f64()?, a[1].as_f64()?)))
            .filter(|(lo, hi)| lo.is_finite() && hi.is_finite() && hi > lo)
            .unwrap_or((-5.0, 5.0));

        let (px0, py0, pw, ph) = (56.0_f64, 48.0_f64, 464.0_f64, 232.0_f64);
        let map_x = |x: f64| px0 + ((x - x_min) / (x_max - x_min)) * pw;
        let map_y = |y: f64| py0 + ph - ((y - y_min) / (y_max - y_min)) * ph;

        svg.push_str(&format!(
            "  <rect x=\"{px0}\" y=\"{py0}\" width=\"{pw}\" height=\"{ph}\" fill=\"#F8FAFC\" stroke=\"#CBD5E1\" />\n"
        ));
        if x_min <= 0.0 && 0.0 <= x_max {
            let zx = map_x(0.0);
            svg.push_str(&format!(
                "  <line x1=\"{zx:.1}\" y1=\"{py0}\" x2=\"{zx:.1}\" y2=\"{:.1}\" stroke=\"#64748B\" stroke-width=\"1.2\" />\n",
                py0 + ph
            ));
        }
        if y_min <= 0.0 && 0.0 <= y_max {
            let zy = map_y(0.0);
            svg.push_str(&format!(
                "  <line x1=\"{px0}\" y1=\"{zy:.1}\" x2=\"{:.1}\" y2=\"{zy:.1}\" stroke=\"#64748B\" stroke-width=\"1.2\" />\n",
                px0 + pw
            ));
        }

        let mut path_d = String::new();
        let mut pen_down = false;
        let steps = 120usize;
        for step in 0..=steps {
            let x = x_min + (x_max - x_min) * (step as f64 / steps as f64);
            if let Some(y) = eval_safe_math_y(expr, x) {
                if y >= y_min - (y_max - y_min) * 0.25 && y <= y_max + (y_max - y_min) * 0.25 {
                    let sx = map_x(x);
                    let sy = map_y(y.clamp(y_min, y_max));
                    if !pen_down {
                        path_d.push_str(&format!("M {sx:.1} {sy:.1} "));
                        pen_down = true;
                    } else {
                        path_d.push_str(&format!("L {sx:.1} {sy:.1} "));
                    }
                    continue;
                }
            }
            pen_down = false;
        }
        if !path_d.is_empty() {
            svg.push_str(&format!(
                "  <path d=\"{}\" fill=\"none\" stroke=\"#4F46E5\" stroke-width=\"2.4\" />\n",
                path_d.trim()
            ));
        }
        svg.push_str(&format!(
            "  <text x=\"280\" y=\"304\" text-anchor=\"middle\" fill=\"#475569\" font-family=\"monospace\" font-size=\"11\">y = {}</text>\n",
            escape_html(expr)
        ));
        svg.push_str("</svg>");
        return svg;
    }

    if points.is_empty() {
        svg.push_str("  <text x=\"280\" y=\"168\" text-anchor=\"middle\" fill=\"#64748B\" font-family=\"system-ui, sans-serif\" font-size=\"12\">Chưa có dữ liệu biểu đồ</text>\n</svg>");
        return svg;
    }

    const BAR_COLORS: [&str; 6] = ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6"];

    if kind == "pie" {
        let total: f64 = points.iter().map(|(_, v)| v.max(0.0)).sum();
        let (cx, cy, r) = (180.0_f64, 174.0_f64, 96.0_f64);
        if total <= 1e-9 {
            svg.push_str(&format!(
                "  <circle cx=\"{cx}\" cy=\"{cy}\" r=\"{r}\" fill=\"#E2E8F0\" />\n"
            ));
        } else {
            let mut angle = -std::f64::consts::FRAC_PI_2;
            for (idx, (lbl, raw_v)) in points.iter().enumerate() {
                let v = raw_v.max(0.0);
                let frac = v / total;
                let sweep = frac * std::f64::consts::TAU;
                let color = BAR_COLORS[idx % BAR_COLORS.len()];
                if frac >= 0.9999 {
                    svg.push_str(&format!(
                        "  <circle cx=\"{cx}\" cy=\"{cy}\" r=\"{r}\" fill=\"{color}\" />\n"
                    ));
                } else if frac > 0.0 {
                    let x1 = cx + r * angle.cos();
                    let y1 = cy + r * angle.sin();
                    let next_a = angle + sweep;
                    let x2 = cx + r * next_a.cos();
                    let y2 = cy + r * next_a.sin();
                    let large_arc = i32::from(sweep > std::f64::consts::PI);
                    svg.push_str(&format!(
                        "  <path d=\"M {cx:.1} {cy:.1} L {x1:.1} {y1:.1} A {r:.1} {r:.1} 0 {large_arc} 1 {x2:.1} {y2:.1} Z\" fill=\"{color}\" stroke=\"#FFFFFF\" stroke-width=\"1.5\" />\n"
                    ));
                    angle = next_a;
                }
                let ly = 72.0 + (idx as f64) * 24.0;
                if ly < 296.0 {
                    svg.push_str(&format!(
                        "  <rect x=\"320\" y=\"{:.1}\" width=\"12\" height=\"12\" rx=\"3\" fill=\"{color}\" />\n",
                        ly - 10.0
                    ));
                    svg.push_str(&format!(
                        "  <text x=\"338\" y=\"{ly:.1}\" fill=\"#1E293B\" font-family=\"system-ui, sans-serif\" font-size=\"11.5\">{} ({:.1}%)</text>\n",
                        escape_html(&lbl.chars().take(20).collect::<String>()),
                        frac * 100.0
                    ));
                }
            }
        }
        svg.push_str("</svg>");
        return svg;
    }

    // Bar or Line chart
    let max_val = points
        .iter()
        .map(|(_, v)| v.abs())
        .fold(1.0_f64, f64::max);
    let (x0, y0, plot_w, plot_h) = (56.0_f64, 50.0_f64, 468.0_f64, 214.0_f64);
    svg.push_str(&format!(
        "  <line x1=\"{x0}\" y1=\"{:.1}\" x2=\"{:.1}\" y2=\"{:.1}\" stroke=\"#475569\" stroke-width=\"1.4\" />\n",
        y0 + plot_h,
        x0 + plot_w,
        y0 + plot_h
    ));
    svg.push_str(&format!(
        "  <line x1=\"{x0}\" y1=\"{y0}\" x2=\"{x0}\" y2=\"{:.1}\" stroke=\"#475569\" stroke-width=\"1.4\" />\n",
        y0 + plot_h
    ));

    let n = points.len();
    let slot_w = plot_w / (n as f64);

    if kind == "line" {
        let mut poly = String::new();
        let mut circles = String::new();
        for (idx, (lbl, val)) in points.iter().enumerate() {
            let cx = x0 + slot_w * (idx as f64 + 0.5);
            let h_ratio = (val.max(0.0) / max_val).clamp(0.0, 1.0);
            let cy = y0 + plot_h * (1.0 - h_ratio);
            if idx == 0 {
                poly.push_str(&format!("M {cx:.1} {cy:.1} "));
            } else {
                poly.push_str(&format!("L {cx:.1} {cy:.1} "));
            }
            circles.push_str(&format!(
                "  <circle cx=\"{cx:.1}\" cy=\"{cy:.1}\" r=\"4\" fill=\"#4F46E5\" stroke=\"#FFFFFF\" stroke-width=\"1.5\" />\n"
            ));
            let short_lbl: String = lbl.chars().take(10).collect();
            circles.push_str(&format!(
                "  <text x=\"{cx:.1}\" y=\"{:.1}\" text-anchor=\"middle\" fill=\"#334155\" font-family=\"system-ui, sans-serif\" font-size=\"10.5\">{}</text>\n",
                y0 + plot_h + 18.0,
                escape_html(&short_lbl)
            ));
        }
        svg.push_str(&format!(
            "  <path d=\"{}\" fill=\"none\" stroke=\"#4F46E5\" stroke-width=\"2.4\" />\n",
            poly.trim()
        ));
        svg.push_str(&circles);
    } else {
        let bar_w = (slot_w * 0.62).clamp(10.0, 54.0);
        for (idx, (lbl, val)) in points.iter().enumerate() {
            let h_ratio = (val.max(0.0) / max_val).clamp(0.0, 1.0);
            let bh = (plot_h * h_ratio).max(2.0);
            let bx = x0 + slot_w * (idx as f64 + 0.5) - bar_w * 0.5;
            let by = y0 + plot_h - bh;
            let color = BAR_COLORS[idx % BAR_COLORS.len()];
            svg.push_str(&format!(
                "  <rect x=\"{bx:.1}\" y=\"{by:.1}\" width=\"{bar_w:.1}\" height=\"{bh:.1}\" rx=\"4\" fill=\"{color}\" />\n"
            ));
            svg.push_str(&format!(
                "  <text x=\"{:.1}\" y=\"{:.1}\" text-anchor=\"middle\" fill=\"#0F172A\" font-family=\"system-ui, sans-serif\" font-size=\"10.5\" font-weight=\"600\">{val:.1}</text>\n",
                bx + bar_w * 0.5,
                (by - 5.0).max(y0 - 4.0)
            ));
            let short_lbl: String = lbl.chars().take(10).collect();
            svg.push_str(&format!(
                "  <text x=\"{:.1}\" y=\"{:.1}\" text-anchor=\"middle\" fill=\"#334155\" font-family=\"system-ui, sans-serif\" font-size=\"10.5\">{}</text>\n",
                bx + bar_w * 0.5,
                y0 + plot_h + 18.0,
                escape_html(&short_lbl)
            ));
        }
    }

    svg.push_str("</svg>");
    svg
}

// =========================================================================
// 4. SERVER-SIDE EXAM THEME & LOADOUT COMPILER + WCAG 2.1 CONTRAST VERIFIER
// =========================================================================

#[derive(Debug, Clone, Copy)]
struct ExamThemePaletteSpec {
    pub canonical_id: &'static str,
    pub shop_item_id: &'static str,
    pub display_name_vi: &'static str,
    pub is_dark: bool,
    pub is_free_starter: bool,
    pub bg: &'static str,
    pub surface: &'static str,
    pub surface_elevated: &'static str,
    pub ink: &'static str,
    pub ink_muted: &'static str,
    pub accent: &'static str,
    pub accent_soft: &'static str,
    pub accent_ink: &'static str,
    pub border: &'static str,
    pub border_strong: &'static str,
    pub focus_ring: &'static str,
    pub correct_bg: &'static str,
    pub correct_ink: &'static str,
    pub wrong_bg: &'static str,
    pub wrong_ink: &'static str,
    pub warning_bg: &'static str,
    pub warning_ink: &'static str,
}

const EXAM_THEME_PALETTES: &[ExamThemePaletteSpec] = &[
    // ── 6 Core Exam Room Themes (v4 & Legacy ID Parity) ──────────────────
    ExamThemePaletteSpec {
        canonical_id: "exam_theme_standard",
        shop_item_id: "exam_theme_default",
        display_name_vi: "Phòng thi Tiêu chuẩn",
        is_dark: false,
        is_free_starter: true,
        bg: "#F8FAFC",
        surface: "#FFFFFF",
        surface_elevated: "#F1F5F9",
        ink: "#0F172A",
        ink_muted: "#334155",
        accent: "#3730A3",
        accent_soft: "#EEF2FF",
        accent_ink: "#FFFFFF",
        border: "#CBD5E1",
        border_strong: "#64748B",
        focus_ring: "#4F46E5",
        correct_bg: "#DCFCE7",
        correct_ink: "#14532D",
        wrong_bg: "#FEE2E2",
        wrong_ink: "#7F1D1D",
        warning_bg: "#FEF3C7",
        warning_ink: "#78350F",
    },
    ExamThemePaletteSpec {
        canonical_id: "exam_theme_zen",
        shop_item_id: "exam_theme_minimal_zen",
        display_name_vi: "Tĩnh tâm Tối giản (Zen)",
        is_dark: false,
        is_free_starter: false,
        bg: "#F5F5F0",
        surface: "#FFFFFF",
        surface_elevated: "#EAEAE2",
        ink: "#141A17",
        ink_muted: "#37423D",
        accent: "#115E59",
        accent_soft: "#CCFBF1",
        accent_ink: "#FFFFFF",
        border: "#CBD5CE",
        border_strong: "#5C6F66",
        focus_ring: "#0F766E",
        correct_bg: "#D1FAE5",
        correct_ink: "#064E3B",
        wrong_bg: "#FEE2E2",
        wrong_ink: "#7F1D1D",
        warning_bg: "#FEF3C7",
        warning_ink: "#78350F",
    },
    ExamThemePaletteSpec {
        canonical_id: "exam_theme_pastel",
        shop_item_id: "exam_theme_pastel",
        display_name_vi: "Pastel Dịu Mắt",
        is_dark: false,
        is_free_starter: false,
        bg: "#FAF5FF",
        surface: "#FFFFFF",
        surface_elevated: "#F3E8FF",
        ink: "#1E1630",
        ink_muted: "#4A3B63",
        accent: "#6B21A8",
        accent_soft: "#F3E8FF",
        accent_ink: "#FFFFFF",
        border: "#D8B4FE",
        border_strong: "#9333EA",
        focus_ring: "#7E22CE",
        correct_bg: "#DCFCE7",
        correct_ink: "#14532D",
        wrong_bg: "#FCE7F3",
        wrong_ink: "#831843",
        warning_bg: "#FEF3C7",
        warning_ink: "#78350F",
    },
    ExamThemePaletteSpec {
        canonical_id: "exam_theme_classic_paper",
        shop_item_id: "exam_theme_classic_paper",
        display_name_vi: "Giấy thi Cổ điển",
        is_dark: false,
        is_free_starter: false,
        bg: "#F7F1E3",
        surface: "#FFFDF7",
        surface_elevated: "#EFE6D2",
        ink: "#1F160F",
        ink_muted: "#4A3728",
        accent: "#7C2D12",
        accent_soft: "#FFEDD5",
        accent_ink: "#FFFFFF",
        border: "#D6C7B2",
        border_strong: "#8C6D46",
        focus_ring: "#9A3412",
        correct_bg: "#DCFCE7",
        correct_ink: "#14532D",
        wrong_bg: "#FEE2E2",
        wrong_ink: "#7F1D1D",
        warning_bg: "#FEF3C7",
        warning_ink: "#78350F",
    },
    ExamThemePaletteSpec {
        canonical_id: "exam_theme_cyberpunk",
        shop_item_id: "exam_theme_cyberpunk_neon",
        display_name_vi: "Ánh Điện Tương Lai (Cyberpunk)",
        is_dark: true,
        is_free_starter: false,
        bg: "#090614",
        surface: "#120D24",
        surface_elevated: "#1C1438",
        ink: "#F8FAFC",
        ink_muted: "#CBD5E1",
        accent: "#22D3EE",
        accent_soft: "#164E63",
        accent_ink: "#04131A",
        border: "#3B2866",
        border_strong: "#EC4899",
        focus_ring: "#22D3EE",
        correct_bg: "#052E16",
        correct_ink: "#86EFAC",
        wrong_bg: "#450A0A",
        wrong_ink: "#FCA5A5",
        warning_bg: "#451A03",
        warning_ink: "#FDE68A",
    },
    ExamThemePaletteSpec {
        canonical_id: "exam_theme_galaxy",
        shop_item_id: "exam_theme_galaxy",
        display_name_vi: "Tinh Vân Vũ Trụ (Galaxy)",
        is_dark: true,
        is_free_starter: false,
        bg: "#07091A",
        surface: "#0F1535",
        surface_elevated: "#192252",
        ink: "#F1F5F9",
        ink_muted: "#CBD5E1",
        accent: "#818CF8",
        accent_soft: "#1E1B4B",
        accent_ink: "#07091A",
        border: "#2E3A78",
        border_strong: "#6366F1",
        focus_ring: "#38BDF8",
        correct_bg: "#052E16",
        correct_ink: "#86EFAC",
        wrong_bg: "#450A0A",
        wrong_ink: "#FCA5A5",
        warning_bg: "#451A03",
        warning_ink: "#FDE68A",
    },
    // ── Canonical & Phase 2 Global Workspace Themes ──────────────────────
    ExamThemePaletteSpec {
        canonical_id: "theme_dark",
        shop_item_id: "theme:dark",
        display_name_vi: "Bóng Đêm Sâu Tập Trung",
        is_dark: true,
        is_free_starter: true,
        bg: "#0B1120",
        surface: "#111827",
        surface_elevated: "#1F2937",
        ink: "#F8FAFC",
        ink_muted: "#CBD5E1",
        accent: "#60A5FA",
        accent_soft: "#1E3A8A",
        accent_ink: "#081024",
        border: "#334155",
        border_strong: "#64748B",
        focus_ring: "#60A5FA",
        correct_bg: "#052E16",
        correct_ink: "#86EFAC",
        wrong_bg: "#450A0A",
        wrong_ink: "#FCA5A5",
        warning_bg: "#451A03",
        warning_ink: "#FDE68A",
    },
    ExamThemePaletteSpec {
        canonical_id: "theme_nord",
        shop_item_id: "theme:nord",
        display_name_vi: "Băng Cực Bắc Âu (Nord)",
        is_dark: true,
        is_free_starter: false,
        bg: "#242933",
        surface: "#2E3440",
        surface_elevated: "#3B4252",
        ink: "#ECEFF4",
        ink_muted: "#D8DEE9",
        accent: "#88C0D0",
        accent_soft: "#3B4252",
        accent_ink: "#161920",
        border: "#4C566A",
        border_strong: "#81A1C1",
        focus_ring: "#88C0D0",
        correct_bg: "#1A2E22",
        correct_ink: "#A3BE8C",
        wrong_bg: "#3B1D24",
        wrong_ink: "#F8B4BF",
        warning_bg: "#3A2E1B",
        warning_ink: "#EBCB8B",
    },
    ExamThemePaletteSpec {
        canonical_id: "theme_dracula",
        shop_item_id: "theme:dracula",
        display_name_vi: "Đêm Thạch Anh (Dracula)",
        is_dark: true,
        is_free_starter: false,
        bg: "#1E1F29",
        surface: "#282A36",
        surface_elevated: "#343746",
        ink: "#F8F8F2",
        ink_muted: "#D6D6EA",
        accent: "#BD93F9",
        accent_soft: "#44475A",
        accent_ink: "#14151D",
        border: "#44475A",
        border_strong: "#FF79C6",
        focus_ring: "#8BE9FD",
        correct_bg: "#0F2F1D",
        correct_ink: "#8AFFB2",
        wrong_bg: "#3F1219",
        wrong_ink: "#FF9AA2",
        warning_bg: "#3E3110",
        warning_ink: "#F1FA8C",
    },
    ExamThemePaletteSpec {
        canonical_id: "theme_tokyo_night",
        shop_item_id: "theme:tokyo_night",
        display_name_vi: "Đêm Đô Thị (Tokyo Night)",
        is_dark: true,
        is_free_starter: false,
        bg: "#16161E",
        surface: "#1A1B26",
        surface_elevated: "#24283B",
        ink: "#E6EAFF",
        ink_muted: "#C0CAF5",
        accent: "#7AA2F7",
        accent_soft: "#283457",
        accent_ink: "#0E1018",
        border: "#3B4261",
        border_strong: "#7DCFFF",
        focus_ring: "#7AA2F7",
        correct_bg: "#102B22",
        correct_ink: "#9ECE6A",
        wrong_bg: "#3C1620",
        wrong_ink: "#F7768E",
        warning_bg: "#3B2C16",
        warning_ink: "#E0AF68",
    },
    ExamThemePaletteSpec {
        canonical_id: "theme_forest_zen",
        shop_item_id: "theme:forest",
        display_name_vi: "Rừng Đại Ngàn Xanh",
        is_dark: false,
        is_free_starter: false,
        bg: "#F2F8F4",
        surface: "#FFFFFF",
        surface_elevated: "#E3F1E8",
        ink: "#0F2419",
        ink_muted: "#2D4A3B",
        accent: "#166534",
        accent_soft: "#DCFCE7",
        accent_ink: "#FFFFFF",
        border: "#BBD9C5",
        border_strong: "#15803D",
        focus_ring: "#16A34A",
        correct_bg: "#DCFCE7",
        correct_ink: "#14532D",
        wrong_bg: "#FEE2E2",
        wrong_ink: "#7F1D1D",
        warning_bg: "#FEF3C7",
        warning_ink: "#78350F",
    },
    ExamThemePaletteSpec {
        canonical_id: "theme_sakura_bloom",
        shop_item_id: "theme:sakura",
        display_name_vi: "Hoa Anh Đào Mùa Xuân",
        is_dark: false,
        is_free_starter: false,
        bg: "#FFF5F7",
        surface: "#FFFFFF",
        surface_elevated: "#FFE4EB",
        ink: "#261219",
        ink_muted: "#59313F",
        accent: "#9D174D",
        accent_soft: "#FCE7F3",
        accent_ink: "#FFFFFF",
        border: "#FBCFE8",
        border_strong: "#DB2777",
        focus_ring: "#BE185D",
        correct_bg: "#DCFCE7",
        correct_ink: "#14532D",
        wrong_bg: "#FEE2E2",
        wrong_ink: "#7F1D1D",
        warning_bg: "#FEF3C7",
        warning_ink: "#78350F",
    },
    ExamThemePaletteSpec {
        canonical_id: "theme_eclipse",
        shop_item_id: "theme:eclipse",
        display_name_vi: "Nhật Thực Hoàng Kim (Eclipse)",
        is_dark: true,
        is_free_starter: false,
        bg: "#0D0B0A",
        surface: "#171412",
        surface_elevated: "#241F1B",
        ink: "#FAF6F0",
        ink_muted: "#D6CEC2",
        accent: "#F59E0B",
        accent_soft: "#451A03",
        accent_ink: "#140B02",
        border: "#443A30",
        border_strong: "#D97706",
        focus_ring: "#FBBF24",
        correct_bg: "#052E16",
        correct_ink: "#86EFAC",
        wrong_bg: "#450A0A",
        wrong_ink: "#FCA5A5",
        warning_bg: "#451A03",
        warning_ink: "#FDE68A",
    },
];

/// Returns all canonical Exam Theme IDs supported by the Server-Side Exam Theme Compiler.
#[allow(dead_code)]
pub fn all_supported_exam_theme_ids() -> Vec<&'static str> {
    EXAM_THEME_PALETTES.iter().map(|p| p.canonical_id).collect()
}

fn lookup_theme_palette(raw_id: &str) -> Option<&'static ExamThemePaletteSpec> {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return None;
    }
    let norm = trimmed
        .strip_prefix("theme:")
        .unwrap_or(trimmed)
        .to_ascii_lowercase()
        .replace('-', "_");

    let target_canonical = match norm.as_str() {
        "standard" | "default" | "light" | "exam_theme_standard" | "exam_theme_default" => {
            "exam_theme_standard"
        }
        "zen" | "minimal_zen" | "exam_theme_zen" | "exam_theme_minimal_zen" => "exam_theme_zen",
        "pastel" | "exam_theme_pastel" => "exam_theme_pastel",
        "classic_paper" | "paper" | "royal_parchment" | "exam_theme_classic_paper" => {
            "exam_theme_classic_paper"
        }
        "cyberpunk" | "cyberpunk_neon" | "exam_theme_cyberpunk" | "exam_theme_cyberpunk_neon" => {
            "exam_theme_cyberpunk"
        }
        "galaxy" | "midnight_aurora" | "exam_theme_galaxy" => "exam_theme_galaxy",
        "dark" | "solarized_dark" | "ocean_abyss" | "theme_dark" => "theme_dark",
        "nord" | "arctic_ice" | "ocean_breeze" | "theme_nord" => "theme_nord",
        "dracula" | "catppuccin_mocha" | "catppuccin" | "theme_dracula" => "theme_dracula",
        "tokyo_night" | "tokyo" | "theme_tokyo_night" => "theme_tokyo_night",
        "forest" | "forest_zen" | "emerald_academy" | "theme_forest_zen" => "theme_forest_zen",
        "sakura" | "sakura_bloom" | "catppuccin_latte" | "theme_sakura_bloom" => {
            "theme_sakura_bloom"
        }
        "eclipse" | "sunset_amber" | "solarized_light" | "theme_eclipse" => "theme_eclipse",
        _ => {
            // Also check Phase 2 animated/workspace themes in catalog_registry
            if catalog_registry::lookup_item(trimmed).is_some() {
                if norm.contains("cyber") || norm.contains("neon") || norm.contains("luong_tu") {
                    "exam_theme_cyberpunk"
                } else if norm.contains("thien_ha")
                    || norm.contains("tinh_van")
                    || norm.contains("vu_tru")
                    || norm.contains("sao")
                {
                    "exam_theme_galaxy"
                } else if norm.contains("rung") || norm.contains("sen") || norm.contains("ngoc") {
                    "theme_forest_zen"
                } else if norm.contains("dao") || norm.contains("pastel") {
                    "exam_theme_pastel"
                } else {
                    "exam_theme_standard"
                }
            } else {
                return None;
            }
        }
    };

    EXAM_THEME_PALETTES
        .iter()
        .find(|p| p.canonical_id == target_canonical)
}

/// Parses `#RGB`, `#RRGGBB`, or `#RRGGBBAA` into `(r, g, b)` bytes.
pub fn parse_hex_rgb(hex_color: &str) -> Option<(u8, u8, u8)> {
    let h = hex_color.trim().strip_prefix('#').unwrap_or(hex_color.trim());
    match h.len() {
        3 => {
            let r = u8::from_str_radix(&h[0..1], 16).ok()? * 17;
            let g = u8::from_str_radix(&h[1..2], 16).ok()? * 17;
            let b = u8::from_str_radix(&h[2..3], 16).ok()? * 17;
            Some((r, g, b))
        }
        6 | 8 => {
            let r = u8::from_str_radix(&h[0..2], 16).ok()?;
            let g = u8::from_str_radix(&h[2..4], 16).ok()?;
            let b = u8::from_str_radix(&h[4..6], 16).ok()?;
            Some((r, g, b))
        }
        _ => None,
    }
}

/// Computes WCAG 2.1 relative luminance (`0.0..=1.0`) for an sRGB `(r, g, b)` triplet.
pub fn compute_relative_luminance(r: u8, g: u8, b: u8) -> f64 {
    let lin = |channel: u8| -> f64 {
        let c = (channel as f64) / 255.0;
        if c <= 0.04045 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/// Computes the exact WCAG 2.1 contrast ratio (`1.0..=21.0`) between two hex colors.
/// Returns `1.0` if either hex string is malformed.
pub fn compute_wcag_contrast_ratio(fg_hex: &str, bg_hex: &str) -> f64 {
    let (Some((r1, g1, b1)), Some((r2, g2, b2))) =
        (parse_hex_rgb(fg_hex), parse_hex_rgb(bg_hex))
    else {
        return 1.0;
    };
    let l1 = compute_relative_luminance(r1, g1, b1);
    let l2 = compute_relative_luminance(r2, g2, b2);
    let (hi, lo) = if l1 >= l2 { (l1, l2) } else { (l2, l1) };
    let ratio = (hi + 0.05) / (lo + 0.05);
    (ratio * 100.0).round() / 100.0
}

fn is_theme_owned_by_wallet(raw_theme: &str, spec: &ExamThemePaletteSpec, owned: &[String]) -> bool {
    if spec.is_free_starter {
        return true;
    }
    let trimmed = raw_theme.trim();
    if owned.iter().any(|o| {
        o.eq_ignore_ascii_case(trimmed)
            || o.eq_ignore_ascii_case(spec.canonical_id)
            || o.eq_ignore_ascii_case(spec.shop_item_id)
    }) {
        return true;
    }
    // Check alias pairs (`exam_theme_zen` <-> `exam_theme_minimal_zen`, `exam_theme_cyberpunk` <-> `exam_theme_cyberpunk_neon`, `cyberpunk` <-> `theme:cyberpunk`)
    let aliases: &[&str] = match spec.canonical_id {
        "exam_theme_zen" => &["exam_theme_zen", "exam_theme_minimal_zen", "minimal-zen"],
        "exam_theme_pastel" => &["exam_theme_pastel", "pastel"],
        "exam_theme_classic_paper" => &["exam_theme_classic_paper", "classic-paper"],
        "exam_theme_cyberpunk" => &[
            "exam_theme_cyberpunk",
            "exam_theme_cyberpunk_neon",
            "cyberpunk",
            "theme:cyberpunk",
        ],
        "exam_theme_galaxy" => &["exam_theme_galaxy", "galaxy", "theme:galaxy"],
        _ => &[spec.canonical_id, spec.shop_item_id],
    };
    if aliases
        .iter()
        .any(|a| owned.iter().any(|o| o.eq_ignore_ascii_case(a)))
    {
        return true;
    }
    catalog_registry::is_item_owned(owned, trimmed)
}

fn resolve_effect_slot(
    category: &str,
    default_id: &'static str,
    requested: Option<&str>,
    owned_items: Option<&[String]>,
) -> String {
    let Some(raw) = requested.map(str::trim).filter(|s| !s.is_empty()) else {
        return default_id.to_string();
    };
    if let Some(item) = bounty::lookup_exam_shop_item_for_slot(category, raw) {
        let allowed = match owned_items {
            None => true,
            Some(owned) => bounty::is_exam_shop_item_owned(owned, item),
        };
        if allowed {
            return item.id.clone();
        }
    }
    default_id.to_string()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ResolvedExamLoadout {
    pub effective_theme_id: String,
    pub shop_theme_id: String,
    pub theme_name_vi: String,
    pub answer_effect: String,
    pub transition: String,
    pub timer_style: String,
    pub celebration: String,
    pub locked_by_teacher: bool,
    pub ownership_fallback: bool,
}

/// Resolves the effective Exam Room theme & cosmetic loadout for a student attempt:
/// - **Teacher Lock**: When `allow_student_theme == false`, strictly enforces `exam_theme_id`
///   (falling back to `"exam_theme_standard"`) and resets student overrides regardless of student preference!
/// - **Ownership Guard**: When `owned_items` is `Some(owned)`, any unowned paid student theme or effect
///   gracefully falls back to the teacher's theme (or `"exam_theme_standard"` / free starter defaults).
pub fn resolve_effective_exam_loadout(
    exam_theme_id: &str,
    allow_student_theme: bool,
    student_loadout: Option<&CanonicalExamLoadout>,
    owned_items: Option<&[String]>,
) -> ResolvedExamLoadout {
    let teacher_spec = lookup_theme_palette(exam_theme_id).unwrap_or(&EXAM_THEME_PALETTES[0]);

    if !allow_student_theme {
        return ResolvedExamLoadout {
            effective_theme_id: teacher_spec.canonical_id.to_string(),
            shop_theme_id: teacher_spec.shop_item_id.to_string(),
            theme_name_vi: teacher_spec.display_name_vi.to_string(),
            answer_effect: "ans_fx_default".to_string(),
            transition: "trans_fx_default".to_string(),
            timer_style: "timer_skin_default".to_string(),
            celebration: "celeb_fx_default".to_string(),
            locked_by_teacher: true,
            ownership_fallback: false,
        };
    }

    let mut chosen_spec = teacher_spec;
    let mut ownership_fallback = false;

    if let Some(stu) = student_loadout {
        let req_theme = stu.theme.trim();
        if !req_theme.is_empty()
            && !req_theme.eq_ignore_ascii_case("default")
            && !req_theme.eq_ignore_ascii_case("exam_theme_default")
            && !req_theme.eq_ignore_ascii_case("exam_theme_standard")
        {
            if let Some(stu_spec) = lookup_theme_palette(req_theme) {
                let is_owned = match owned_items {
                    None => true,
                    Some(owned) => is_theme_owned_by_wallet(req_theme, stu_spec, owned),
                };
                if is_owned {
                    chosen_spec = stu_spec;
                } else {
                    ownership_fallback = true;
                }
            } else {
                ownership_fallback = true;
            }
        }
    }

    let answer_effect = resolve_effect_slot(
        "answer_effect",
        "ans_fx_default",
        student_loadout.map(|s| s.answer_effect.as_str()),
        owned_items,
    );
    let transition = resolve_effect_slot(
        "transition_effect",
        "trans_fx_default",
        student_loadout.map(|s| s.transition.as_str()),
        owned_items,
    );
    let timer_style = resolve_effect_slot(
        "timer_skin",
        "timer_skin_default",
        student_loadout.map(|s| s.timer_style.as_str()),
        owned_items,
    );
    let celebration = resolve_effect_slot(
        "celebration_effect",
        "celeb_fx_default",
        student_loadout.map(|s| s.celebration.as_str()),
        owned_items,
    );

    ResolvedExamLoadout {
        effective_theme_id: chosen_spec.canonical_id.to_string(),
        shop_theme_id: chosen_spec.shop_item_id.to_string(),
        theme_name_vi: chosen_spec.display_name_vi.to_string(),
        answer_effect,
        transition,
        timer_style,
        celebration,
        locked_by_teacher: false,
        ownership_fallback,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompiledExamThemeTokens {
    pub theme_id: String,
    pub shop_item_id: String,
    pub display_name_vi: String,
    pub is_dark: bool,
    pub wcag_bg_ink_ratio: f64,
    pub wcag_surface_ink_ratio: f64,
    pub wcag_aa_passed: bool,
    pub wcag_aaa_passed: bool,
    pub loadout: CanonicalExamLoadout,
    pub tokens: BTreeMap<String, String>,
    pub css_inline_style: String,
    pub css_scope_rule: String,
}

/// Compiles an Exam Room theme + cosmetic loadout (`answer_effect`, `transition`, `timer_style`, `celebration`)
/// into deterministic CSS custom properties (`--exam-bg`, `--exam-surface`, `--exam-ink`, `--exam-accent`, `--exam-border`, etc.)
/// and verifies WCAG 2.1 contrast (`>= 4.5`).
pub fn compile_exam_theme_tokens(
    theme_id: &str,
    loadout_opt: Option<&CanonicalExamLoadout>,
) -> CompiledExamThemeTokens {
    let spec = lookup_theme_palette(theme_id).unwrap_or(&EXAM_THEME_PALETTES[0]);

    let answer_effect = loadout_opt
        .map(|l| l.answer_effect.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("ans_fx_default");
    let transition = loadout_opt
        .map(|l| l.transition.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("trans_fx_default");
    let timer_style = loadout_opt
        .map(|l| l.timer_style.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("timer_skin_default");
    let celebration = loadout_opt
        .map(|l| l.celebration.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("celeb_fx_default");

    let (ans_fx_key, ans_ring_ms) = match answer_effect {
        "ans_fx_ripple" | "ripple" => ("ripple", "320ms"),
        "ans_fx_neon_pulse" | "neon-pulse" => ("neon-pulse", "380ms"),
        "ans_fx_starlight" | "starlight" => ("starlight", "420ms"),
        _ => ("instant", "140ms"),
    };

    let (trans_key, trans_ms, trans_easing) = match transition {
        "trans_fx_smooth_slide" | "smooth-slide" => {
            ("smooth-slide", "220ms", "cubic-bezier(0.22, 1, 0.36, 1)")
        }
        "trans_fx_spotlight" | "spotlight" => {
            ("spotlight", "260ms", "cubic-bezier(0.16, 1, 0.3, 1)")
        }
        _ => ("instant", "0ms", "linear"),
    };

    let timer_key = match timer_style {
        "timer_skin_minimal" | "minimal" => "minimal",
        "timer_skin_flip" | "flip" => "flip",
        "timer_skin_neon_ring" | "neon-ring" => "neon-ring",
        _ => "standard",
    };

    let (celeb_key, particle_budget) = match celebration {
        "celeb_fx_gold_confetti" | "gold-confetti" => ("gold-confetti", "48"),
        "celeb_fx_aurora" | "aurora" => ("aurora", "56"),
        "celeb_fx_galaxy_fireworks" | "galaxy-fireworks" => ("galaxy-fireworks", "64"),
        _ => ("standard", "24"),
    };

    let mut tokens = BTreeMap::new();
    tokens.insert("--exam-bg".into(), spec.bg.into());
    tokens.insert("--exam-surface".into(), spec.surface.into());
    tokens.insert("--exam-surface-elevated".into(), spec.surface_elevated.into());
    tokens.insert("--exam-ink".into(), spec.ink.into());
    tokens.insert("--exam-ink-muted".into(), spec.ink_muted.into());
    tokens.insert("--exam-accent".into(), spec.accent.into());
    tokens.insert("--exam-accent-soft".into(), spec.accent_soft.into());
    tokens.insert("--exam-accent-ink".into(), spec.accent_ink.into());
    tokens.insert("--exam-border".into(), spec.border.into());
    tokens.insert("--exam-border-strong".into(), spec.border_strong.into());
    tokens.insert("--exam-focus-ring".into(), spec.focus_ring.into());
    tokens.insert("--exam-correct-bg".into(), spec.correct_bg.into());
    tokens.insert("--exam-correct-ink".into(), spec.correct_ink.into());
    tokens.insert("--exam-wrong-bg".into(), spec.wrong_bg.into());
    tokens.insert("--exam-wrong-ink".into(), spec.wrong_ink.into());
    tokens.insert("--exam-warning-bg".into(), spec.warning_bg.into());
    tokens.insert("--exam-warning-ink".into(), spec.warning_ink.into());
    tokens.insert(
        "--exam-color-scheme".into(),
        if spec.is_dark { "dark" } else { "light" }.into(),
    );
    tokens.insert("--exam-answer-effect".into(), ans_fx_key.into());
    tokens.insert("--exam-answer-ring-ms".into(), ans_ring_ms.into());
    tokens.insert("--exam-transition-kind".into(), trans_key.into());
    tokens.insert("--exam-transition-ms".into(), trans_ms.into());
    tokens.insert("--exam-transition-easing".into(), trans_easing.into());
    tokens.insert("--exam-timer-style".into(), timer_key.into());
    tokens.insert("--exam-celebration-kind".into(), celeb_key.into());
    tokens.insert("--exam-particle-budget".into(), particle_budget.into());

    let css_inline_style = tokens
        .iter()
        .map(|(k, v)| format!("{k}:{v}"))
        .collect::<Vec<_>>()
        .join(";");
    let css_scope_rule = format!(".exam-room-theme-scope{{{css_inline_style};}}");

    let wcag_bg_ink_ratio = compute_wcag_contrast_ratio(spec.ink, spec.bg);
    let wcag_surface_ink_ratio = compute_wcag_contrast_ratio(spec.ink, spec.surface);
    let min_ratio = wcag_bg_ink_ratio.min(wcag_surface_ink_ratio);

    CompiledExamThemeTokens {
        theme_id: spec.canonical_id.to_string(),
        shop_item_id: spec.shop_item_id.to_string(),
        display_name_vi: spec.display_name_vi.to_string(),
        is_dark: spec.is_dark,
        wcag_bg_ink_ratio,
        wcag_surface_ink_ratio,
        wcag_aa_passed: min_ratio >= 4.5,
        wcag_aaa_passed: min_ratio >= 7.0,
        loadout: CanonicalExamLoadout {
            theme: spec.canonical_id.to_string(),
            answer_effect: answer_effect.to_string(),
            transition: transition.to_string(),
            timer_style: timer_style.to_string(),
            celebration: celebration.to_string(),
        },
        tokens,
        css_inline_style,
        css_scope_rule,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn media_sanitizer_blocks_xss_and_ssrf_and_parses_valid_tags() {
        let raw = concat!(
            "Quan sát biểu đồ sau:\n",
            "[CHART]kind=bar; title=Sản lượng; data=Q1:12, Q2:19, Q3:25[/CHART]\n",
            "[IMAGE]javascript:alert(1)[/IMAGE]\n",
            "[IMAGE]http://169.254.169.254/latest/meta-data/iam[/IMAGE]\n",
            "[IMAGE]https://cdn.metalearn.edu.vn/math/fig1.png[/IMAGE]"
        );
        let res = extract_and_sanitize_media_tags(raw);
        assert_eq!(res.cleaned_text, "Quan sát biểu đồ sau:");
        assert_eq!(res.blocks.len(), 2);
        assert_eq!(res.blocks[0].block_type, "chart");
        assert_eq!(res.blocks[1].block_type, "image");
        assert_eq!(
            res.blocks[1].config["url"],
            "https://cdn.metalearn.edu.vn/math/fig1.png"
        );
        assert!(res.security_warnings.len() >= 2);
    }

    #[test]
    fn mindmap_normalizer_caps_depth_and_renders_clean_svg() {
        let mermaid = "graph TD\nA[Hàm số] --> B[Đạo hàm]\nB --> C[Cực trị <script>x</script>]";
        let tree = parse_diagram_to_mindmap_tree(mermaid);
        assert_eq!(tree.label, "Hàm số");
        assert_eq!(tree.children.len(), 1);
        let svg = render_mindmap_svg(&tree);
        assert!(svg.starts_with("<svg "));
        assert!(!svg.contains("<script"));
    }

    #[test]
    fn all_exam_themes_satisfy_wcag_aa_contrast_and_teacher_lock() {
        for id in all_supported_exam_theme_ids() {
            let compiled = compile_exam_theme_tokens(id, None);
            assert!(
                compiled.wcag_bg_ink_ratio >= 4.5,
                "Theme {id} failed bg/ink contrast: {}",
                compiled.wcag_bg_ink_ratio
            );
            assert!(
                compiled.wcag_surface_ink_ratio >= 4.5,
                "Theme {id} failed surface/ink contrast: {}",
                compiled.wcag_surface_ink_ratio
            );
            assert!(compiled.wcag_aa_passed);
        }

        let stu = CanonicalExamLoadout {
            theme: "exam_theme_cyberpunk".into(),
            answer_effect: "ans_fx_neon_pulse".into(),
            transition: "trans_fx_spotlight".into(),
            timer_style: "timer_skin_neon_ring".into(),
            celebration: "celeb_fx_aurora".into(),
        };
        // Teacher lock overrides student preference
        let locked = resolve_effective_exam_loadout(
            "exam_theme_classic_paper",
            false,
            Some(&stu),
            Some(&["exam_theme_cyberpunk".into()]),
        );
        assert!(locked.locked_by_teacher);
        assert_eq!(locked.effective_theme_id, "exam_theme_classic_paper");

        // Unowned paid theme falls back to free starter `exam_theme_standard`
        let unowned = resolve_effective_exam_loadout("", true, Some(&stu), Some(&[]));
        assert!(unowned.ownership_fallback);
        assert_eq!(unowned.effective_theme_id, "exam_theme_standard");
    }
}
