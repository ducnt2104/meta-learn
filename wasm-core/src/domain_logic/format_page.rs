//! RPG Quadratic Level Solver, Compact & Vietnamese Exact Number Formatting, Duration Formatter,
//! Pagination Range Builder, Zero-Jargon Friendly Error Mapper, and Page/Cursor Envelope Normalizers
//! (1:1 parity with `frontend/src/lib/format.ts`, `frontend/src/hooks/usePagination.ts`, and `frontend/src/lib/api.ts`).

use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::OnceLock;

pub const RPG_BASE_STEP_EXP: i64 = 250;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RpgLevelInfo {
    pub level: i64,
    pub exp: i64,
    #[serde(rename = "levelExpStart")]
    pub level_exp_start: i64,
    #[serde(rename = "nextLevelExp")]
    pub next_level_exp: i64,
    #[serde(rename = "expInLevel")]
    pub exp_in_level: i64,
    #[serde(rename = "expNeededInLevel")]
    pub exp_needed_in_level: i64,
    #[serde(rename = "progressPct")]
    pub progress_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PaginationComputation {
    pub page: i64,
    pub limit: i64,
    #[serde(rename = "totalItems")]
    pub total_items: i64,
    #[serde(rename = "totalPages")]
    pub total_pages: i64,
    pub offset: i64,
    #[serde(rename = "startItem")]
    pub start_item: i64,
    #[serde(rename = "endItem")]
    pub end_item: i64,
    #[serde(rename = "hasPrev")]
    pub has_prev: bool,
    #[serde(rename = "hasNext")]
    pub has_next: bool,
}

/// Nonlinear quadratic RPG level curve:
/// - Level L starts at `125 * L * (L - 1)` EXP.
/// - Each subsequent level requires `250 * L` additional EXP.
/// - `10_003_940` EXP -> `level: 283, levelExpStart: 9975750, nextLevelExp: 10046500, expInLevel: 28190, expNeededInLevel: 70750, progressPct: 39.8`.
pub fn compute_rpg_level(raw_exp: f64) -> RpgLevelInfo {
    let exp = if raw_exp.is_finite() && raw_exp > 0.0 {
        raw_exp.floor() as i64
    } else {
        0
    };

    let approx = (((1.0 + (8.0 * (exp as f64)) / (RPG_BASE_STEP_EXP as f64)).sqrt() - 1.0) / 2.0)
        .floor()
        .max(0.0) as i64
        + 1;
    let mut level = approx.max(1);

    let level_start_fn = |l: i64| -> i64 { (RPG_BASE_STEP_EXP * l * (l - 1)) / 2 };

    while level_start_fn(level + 1) <= exp {
        level += 1;
    }
    while level > 1 && level_start_fn(level) > exp {
        level -= 1;
    }

    let level_exp_start = level_start_fn(level);
    let next_level_exp = level_start_fn(level + 1);
    let exp_in_level = (exp - level_exp_start).max(0);
    let exp_needed_in_level = (next_level_exp - level_exp_start).max(RPG_BASE_STEP_EXP);
    let raw_pct =
        (((exp_in_level as f64) / (exp_needed_in_level as f64)) * 1000.0 + 0.5).floor() / 10.0;
    let progress_pct = raw_pct.clamp(0.0, 100.0);

    RpgLevelInfo {
        level,
        exp,
        level_exp_start,
        next_level_exp,
        exp_in_level,
        exp_needed_in_level,
        progress_pct,
    }
}

pub fn compute_rpg_level_json_impl(raw_exp: f64) -> String {
    let info = compute_rpg_level(raw_exp);
    serde_json::to_string(&info).unwrap_or_else(|_| "{}".to_string())
}

/// Formats large numbers compactly (`0`, `950`, `1K`, `12.5K`, `1M` for `999_950`, `10M`, `1.3B`, `-4.5K`).
pub fn format_compact_number_impl(val: f64) -> String {
    if !val.is_finite() {
        return "0".to_string();
    }
    let sign = if val < 0.0 { "-" } else { "" };
    let abs = val.abs();

    if abs < 1000.0 {
        let trunc = abs.trunc() as u64;
        if trunc == 0 {
            return "0".to_string();
        }
        return format!("{}{}", sign, trunc);
    }

    let format_unit = |scaled: f64, suffix: &str| -> String {
        // Match JS Math.round(scaled * 10) / 10 for positive scaled values
        let tenths = (scaled * 10.0 + 0.5).floor() as u64;
        if tenths.is_multiple_of(10) {
            format!("{}{}{}", sign, tenths / 10, suffix)
        } else {
            format!("{}{}.{}{}", sign, tenths / 10, tenths % 10, suffix)
        }
    };

    if abs < 999_950.0 {
        return format_unit(abs / 1_000.0, "K");
    }
    if abs < 999_950_000.0 {
        return format_unit(abs / 1_000_000.0, "M");
    }
    format_unit(abs / 1_000_000_000.0, "B")
}

/// Formats an exact integer with Vietnamese `.` thousands separators (`10.003.940`, `-1.250`, `0` for NaN/Inf).
pub fn format_exact_number_vi_impl(val: f64) -> String {
    if !val.is_finite() {
        return "0".to_string();
    }
    let truncated = val.trunc();
    if truncated == 0.0 {
        return "0".to_string();
    }
    let negative = truncated < 0.0;
    let abs_u = truncated.abs() as u128;
    if abs_u == 0 {
        return "0".to_string();
    }
    let digits = abs_u.to_string();
    let len = digits.len();
    let mut out = String::with_capacity(len + len / 3 + 2);
    if negative {
        out.push('-');
    }
    for (idx, ch) in digits.chars().enumerate() {
        if idx > 0 && (len - idx).is_multiple_of(3) {
            out.push('.');
        }
        out.push(ch);
    }
    out
}

/// Formats seconds into `MM:SS` or `HH:MM:SS`.
pub fn format_duration_seconds_impl(sec: f64) -> String {
    let total = if sec.is_finite() && sec > 0.0 {
        sec.floor() as u64
    } else {
        0
    };
    let h = total / 3600;
    let m = (total % 3600) / 60;
    let s = total % 60;
    if h > 0 {
        format!("{:02}:{:02}:{:02}", h, m, s)
    } else {
        format!("{:02}:{:02}", m, s)
    }
}

pub fn compute_pagination_state(
    raw_page: f64,
    raw_limit: f64,
    total_items: f64,
    has_explicit_total_pages: bool,
    explicit_total_pages: f64,
) -> PaginationComputation {
    let safe_total = if total_items.is_finite() && total_items > 0.0 {
        total_items.floor() as i64
    } else {
        0
    };
    let limit = if raw_limit.is_finite() {
        (raw_limit.floor() as i64).max(1)
    } else {
        24
    };
    let computed_pages = if safe_total > 0 {
        (safe_total + limit - 1) / limit
    } else {
        1
    };
    let total_pages = if has_explicit_total_pages && explicit_total_pages.is_finite() {
        (explicit_total_pages.floor() as i64).max(1)
    } else {
        computed_pages.max(1)
    };
    let parsed_page = if raw_page.is_finite() {
        raw_page.floor() as i64
    } else {
        1
    };
    let page = parsed_page.max(1).min(total_pages);
    let offset = (page - 1) * limit;
    let start_item = if safe_total == 0 { 0 } else { offset + 1 };
    let end_item = if safe_total == 0 {
        0
    } else {
        safe_total.min(offset + limit)
    };

    PaginationComputation {
        page,
        limit,
        total_items: safe_total,
        total_pages,
        offset,
        start_item,
        end_item,
        has_prev: page > 1,
        has_next: page < total_pages,
    }
}

pub fn compute_pagination_state_json_impl(
    raw_page: f64,
    raw_limit: f64,
    total_items: f64,
    has_explicit_total_pages: bool,
    explicit_total_pages: f64,
) -> String {
    let state = compute_pagination_state(
        raw_page,
        raw_limit,
        total_items,
        has_explicit_total_pages,
        explicit_total_pages,
    );
    serde_json::to_string(&state).unwrap_or_else(|_| "{}".to_string())
}

pub fn build_pagination_range_json_impl(
    current_page: i32,
    total_pages: i32,
    sibling_count: i32,
) -> String {
    let total = total_pages.max(1);
    let current = current_page.max(1).min(total);
    let siblings = sibling_count.max(0);

    let max_simple_pages = siblings * 2 + 5;
    if total <= max_simple_pages {
        let simple: Vec<Value> = (1..=total).map(|p| json!(p)).collect();
        return serde_json::to_string(&simple).unwrap_or_else(|_| "[1]".to_string());
    }

    let left_sibling = (current - siblings).max(1);
    let right_sibling = (current + siblings).min(total);
    let show_left_ellipsis = left_sibling > 2;
    let show_right_ellipsis = right_sibling < total - 1;

    let mut tokens: Vec<Value> = Vec::with_capacity((max_simple_pages + 2) as usize);

    if !show_left_ellipsis && show_right_ellipsis {
        let left_count = 3 + 2 * siblings;
        for p in 1..=left_count {
            tokens.push(json!(p));
        }
        tokens.push(json!("ellipsis-right"));
        tokens.push(json!(total));
    } else if show_left_ellipsis && !show_right_ellipsis {
        let right_count = 3 + 2 * siblings;
        let start = total - right_count + 1;
        tokens.push(json!(1));
        tokens.push(json!("ellipsis-left"));
        for p in start..=total {
            tokens.push(json!(p));
        }
    } else {
        tokens.push(json!(1));
        tokens.push(json!("ellipsis-left"));
        for p in left_sibling..=right_sibling {
            tokens.push(json!(p));
        }
        tokens.push(json!("ellipsis-right"));
        tokens.push(json!(total));
    }

    serde_json::to_string(&tokens).unwrap_or_else(|_| "[1]".to_string())
}

fn technical_error_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| {
        Regex::new(
            r#"(?i)<!DOCTYPE|<html\b|<body\b|<head\b|<title\b|</(html|body|div|p|h1|title)>|\b(WASM|WebAssembly|IndexedDB|SQLite|OPFS|WebGPU|ONNX|CORS|JWT|BSON|MongoDB|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|HTTP_\d{3}|ERR_[A-Z0-9_]+|WORKER_[A-Z0-9_]+|TypeError|SyntaxError|ReferenceError|RangeError|AbortError|NetworkError|Failed to fetch|Failed to deserialize|Failed to parse|Load failed|Unexpected token|JSON\.parse|stack trace|panicked at|Internal server error|Bad Gateway|Service Unavailable|Gateway Time-?out|missing field|invalid type:|serde_json|axum::|hyper::|reqwest::|nginx|cloudflare)\b|(\n\s*at\s+\S+)|(\{\s*"(error|code|stack|detail)")"#,
        )
        .expect("valid technical error pattern regex")
    })
}

fn generic_status_placeholder_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| {
        Regex::new(r"(?i)^(Yêu cầu thất bại|Lỗi tải tệp)\s*\(\d+\)$")
            .expect("valid placeholder status regex")
    })
}

fn friendly_message_for_http_status(status: i32, retry_after_sec: f64) -> String {
    match status {
        0 => "Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại."
            .to_string(),
        400 => "Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại và thử lại.".to_string(),
        401 => "Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập lại."
            .to_string(),
        403 => "Bạn không có quyền thực hiện thao tác này.".to_string(),
        404 => "Không tìm thấy nội dung bạn yêu cầu.".to_string(),
        409 => "Dữ liệu bị trùng lặp hoặc đã có thay đổi. Vui lòng tải lại trang và thử lại."
            .to_string(),
        410 => "Nội dung hoặc phiên làm việc này không còn khả dụng.".to_string(),
        413 => "Tệp tải lên vượt quá dung lượng cho phép. Vui lòng chọn tệp nhỏ hơn.".to_string(),
        422 => "Dữ liệu chưa đúng định dạng yêu cầu. Vui lòng kiểm tra lại các trường thông tin."
            .to_string(),
        429 => {
            if retry_after_sec.is_finite() && retry_after_sec > 0.0 {
                format!(
                    "Bạn thao tác hơi nhanh. Vui lòng đợi khoảng {} giây rồi thử lại.",
                    retry_after_sec.ceil() as u64
                )
            } else {
                "Hệ thống đang bận xử lý. Vui lòng đợi một lát rồi thử lại.".to_string()
            }
        }
        s if s >= 500 => {
            "Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.".to_string()
        }
        _ => "Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.".to_string(),
    }
}

fn truncate_first_line(s: &str, max_chars: usize) -> String {
    let first_line = s.lines().next().unwrap_or("").trim();
    first_line.chars().take(max_chars).collect()
}

/// Converts any caught error into a clean Vietnamese message without leaking stack traces,
/// HTML proxy errors, HTTP codes, or internal technical jargon (`api.ts::toFriendlyErrorMessage`).
pub fn friendly_error_message_impl(
    raw_msg: &str,
    status: i32,
    retry_after_sec: f64,
    is_api_error: bool,
    fallback: &str,
) -> String {
    let raw = raw_msg.trim();
    let effective_fallback = if fallback.trim().is_empty() {
        "Đã xảy ra sự cố tạm thời. Vui lòng thử lại sau."
    } else {
        fallback.trim()
    };

    if is_api_error {
        if raw.is_empty()
            || generic_status_placeholder_regex().is_match(raw)
            || technical_error_regex().is_match(raw)
        {
            return friendly_message_for_http_status(status, retry_after_sec);
        }
        let cleaned = truncate_first_line(raw, 240);
        return if cleaned.is_empty() {
            friendly_message_for_http_status(status, retry_after_sec)
        } else {
            cleaned
        };
    }

    if raw.is_empty() || technical_error_regex().is_match(raw) {
        return effective_fallback.to_string();
    }
    let cleaned = truncate_first_line(raw, 240);
    if cleaned.is_empty() {
        effective_fallback.to_string()
    } else {
        cleaned
    }
}

/// Normalizes both v4 `{ totalPages }` and legacy `{ total_pages }` or bare-array API responses.
pub fn normalize_page_envelope_json_impl(
    raw_json: &str,
    fallback_page: f64,
    fallback_limit: f64,
) -> String {
    let safe_fallback_limit = if fallback_limit.is_finite() && fallback_limit > 0.0 {
        fallback_limit.floor() as i64
    } else {
        24
    };
    let safe_fallback_page = if fallback_page.is_finite() && fallback_page > 0.0 {
        fallback_page.floor() as i64
    } else {
        1
    };

    let parsed: Value = serde_json::from_str(raw_json).unwrap_or_else(|_| json!({}));

    if let Some(arr) = parsed.as_array() {
        let total = arr.len() as i64;
        let total_pages = if total > 0 {
            ((total + safe_fallback_limit - 1) / safe_fallback_limit).max(1)
        } else {
            1
        };
        let page = safe_fallback_page.min(total_pages).max(1);
        return json!({
            "items": arr,
            "page": page,
            "limit": safe_fallback_limit,
            "total": total,
            "totalPages": total_pages,
            "total_pages": total_pages
        })
        .to_string();
    }

    let obj = parsed.as_object();
    let items: Vec<Value> = obj
        .and_then(|o| {
            o.get("items")
                .and_then(Value::as_array)
                .or_else(|| o.get("data").and_then(Value::as_array))
                .or_else(|| o.get("results").and_then(Value::as_array))
        })
        .cloned()
        .unwrap_or_default();

    let page = obj
        .and_then(|o| o.get("page"))
        .and_then(Value::as_f64)
        .filter(|v| v.is_finite() && *v > 0.0)
        .map(|v| v.floor() as i64)
        .unwrap_or(safe_fallback_page);

    let limit = obj
        .and_then(|o| o.get("limit"))
        .and_then(Value::as_f64)
        .filter(|v| v.is_finite() && *v > 0.0)
        .map(|v| v.floor() as i64)
        .unwrap_or(safe_fallback_limit);

    let total = obj
        .and_then(|o| o.get("total"))
        .and_then(Value::as_f64)
        .filter(|v| v.is_finite() && *v >= 0.0)
        .map(|v| v.floor() as i64)
        .unwrap_or(items.len() as i64);

    let computed_pages = if total > 0 {
        ((total + limit - 1) / limit).max(1)
    } else {
        1
    };

    let total_pages = obj
        .and_then(|o| o.get("totalPages"))
        .and_then(Value::as_f64)
        .filter(|v| v.is_finite() && *v > 0.0)
        .or_else(|| {
            obj.and_then(|o| o.get("total_pages"))
                .and_then(Value::as_f64)
                .filter(|v| v.is_finite() && *v > 0.0)
        })
        .map(|v| (v.floor() as i64).max(1))
        .unwrap_or(computed_pages);

    json!({
        "items": items,
        "page": page,
        "limit": limit,
        "total": total,
        "totalPages": total_pages,
        "total_pages": total_pages
    })
    .to_string()
}

/// Normalizes both v4 `{ hasMore, nextBeforeId }` and legacy `{ has_more, next_cursor, messages }` cursor payloads.
pub fn normalize_cursor_envelope_json_impl(raw_json: &str) -> String {
    let parsed: Value = serde_json::from_str(raw_json).unwrap_or_else(|_| json!({}));

    if let Some(arr) = parsed.as_array() {
        return json!({
            "items": arr,
            "hasMore": false,
            "has_more": false,
            "nextBeforeId": Value::Null,
            "next_cursor": Value::Null
        })
        .to_string();
    }

    let obj = parsed.as_object();
    let items: Vec<Value> = obj
        .and_then(|o| {
            o.get("items")
                .and_then(Value::as_array)
                .or_else(|| o.get("messages").and_then(Value::as_array))
        })
        .cloned()
        .unwrap_or_default();

    let next_before_id: Option<String> = obj
        .and_then(|o| o.get("nextBeforeId"))
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .or_else(|| {
            obj.and_then(|o| o.get("next_cursor"))
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
        })
        .map(|s| s.to_string());

    let has_more = obj
        .and_then(|o| o.get("hasMore"))
        .and_then(Value::as_bool)
        .or_else(|| obj.and_then(|o| o.get("has_more")).and_then(Value::as_bool))
        .unwrap_or_else(|| next_before_id.is_some());

    json!({
        "items": items,
        "hasMore": has_more,
        "has_more": has_more,
        "nextBeforeId": next_before_id,
        "next_cursor": next_before_id
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_rpg_level_and_number_formatters() {
        let lv: Value = serde_json::from_str(&compute_rpg_level_json_impl(10_003_940.0)).unwrap();
        assert_eq!(lv["level"], 283);
        assert_eq!(lv["levelExpStart"], 9_975_750);
        assert_eq!(lv["nextLevelExp"], 10_046_500);
        assert_eq!(lv["expInLevel"], 28_190);
        assert_eq!(lv["expNeededInLevel"], 70_750);
        assert!((lv["progressPct"].as_f64().unwrap() - 39.8).abs() < 1e-9);

        assert_eq!(format_compact_number_impl(0.0), "0");
        assert_eq!(format_compact_number_impl(950.0), "950");
        assert_eq!(format_compact_number_impl(1_000.0), "1K");
        assert_eq!(format_compact_number_impl(12_500.0), "12.5K");
        assert_eq!(format_compact_number_impl(999_950.0), "1M");
        assert_eq!(format_compact_number_impl(10_003_940.0), "10M");
        assert_eq!(format_compact_number_impl(1_250_000_000.0), "1.3B");
        assert_eq!(format_compact_number_impl(-4_500.0), "-4.5K");

        assert_eq!(format_exact_number_vi_impl(10_003_940.0), "10.003.940");
        assert_eq!(format_exact_number_vi_impl(-1_250.0), "-1.250");
        assert_eq!(format_exact_number_vi_impl(f64::NAN), "0");
        assert_eq!(format_exact_number_vi_impl(f64::INFINITY), "0");

        assert_eq!(format_duration_seconds_impl(65.9), "01:05");
        assert_eq!(format_duration_seconds_impl(3661.0), "01:01:01");
    }

    #[test]
    fn verify_pagination_and_envelopes() {
        let p: Value =
            serde_json::from_str(&compute_pagination_state_json_impl(5.0, 24.0, 50.0, false, 0.0))
                .unwrap();
        assert_eq!(p["totalPages"], 3);
        assert_eq!(p["page"], 3);
        assert_eq!(p["startItem"], 49);
        assert_eq!(p["endItem"], 50);
        assert_eq!(p["hasPrev"], true);
        assert_eq!(p["hasNext"], false);

        let r: Value = serde_json::from_str(&build_pagination_range_json_impl(5, 20, 1)).unwrap();
        assert_eq!(
            r,
            json!([1, "ellipsis-left", 4, 5, 6, "ellipsis-right", 20])
        );

        let page_env: Value = serde_json::from_str(&normalize_page_envelope_json_impl(
            r#"{"data":[{"id":1},{"id":2}],"total":25,"total_pages":3}"#,
            1.0,
            12.0,
        ))
        .unwrap();
        assert_eq!(page_env["items"].as_array().unwrap().len(), 2);
        assert_eq!(page_env["totalPages"], 3);
        assert_eq!(page_env["total_pages"], 3);

        let cur_env: Value = serde_json::from_str(&normalize_cursor_envelope_json_impl(
            r#"{"messages":[{"id":"m1"}],"next_cursor":"c_9"}"#,
        ))
        .unwrap();
        assert_eq!(cur_env["hasMore"], true);
        assert_eq!(cur_env["nextBeforeId"], "c_9");
    }

    #[test]
    fn verify_friendly_error_message_matches_v5_phase1_zerobloat_tests() {
        assert_eq!(
            friendly_error_message_impl("Mã phòng thi không tồn tại.", 404, 0.0, true, ""),
            "Mã phòng thi không tồn tại."
        );
        assert!(
            friendly_error_message_impl("Yêu cầu thất bại (401)", 401, 0.0, true, "")
                .contains("đăng nhập")
        );
        assert!(
            friendly_error_message_impl("Yêu cầu thất bại (429)", 429, 15.0, true, "")
                .contains("15 giây")
        );
        assert_eq!(
            friendly_error_message_impl(
                "TypeError: Cannot read properties of undefined\n    at foo.ts:42:10",
                0,
                0.0,
                false,
                "Không thể xử lý yêu cầu."
            ),
            "Không thể xử lý yêu cầu."
        );
        let html_err = friendly_error_message_impl(
            "<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><h1>502 Bad Gateway</h1></body></html>",
            502,
            0.0,
            true,
            "",
        );
        assert!(html_err.contains("tạm thời"));
        assert!(!html_err.contains("DOCTYPE"));
        let axum_err = friendly_error_message_impl(
            "Failed to deserialize the JSON body into the target type: missing field `topic`",
            422,
            0.0,
            true,
            "",
        );
        assert!(axum_err.contains("định dạng"));
        assert!(!axum_err.contains("deserialize"));
    }
}
