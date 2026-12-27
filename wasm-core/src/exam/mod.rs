//! MetaLearn AI v4 Exam Room Utilities:
//! - Monotonic anti-drift timer synchronization
//! - `Uint32Array` question progress & flag bitmask
//! - Post-exam Diagnostic Gap Report (1:1 parity with `frontend/src/lib/diagnosticGap.ts`)
//! - Exam publish question sanitizer & custom share code validator (1:1 with `examFileIngest.ts`)

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

pub mod a50_editor_sheet;
pub mod creator_subexam_offline;
pub mod ingest_splitview_outbox;
pub mod runtime_mistake_ingest;

// ============================================================================
// 1. Monotonic Timer Sync (immune to system wall-clock tampering)
// ============================================================================

#[derive(Debug, Clone, Serialize)]
pub struct MonotonicTimerSyncResult {
    pub is_unlimited: bool,
    pub expired: bool,
    pub remaining_ms: f64,
    pub remaining_seconds: u64,
    pub elapsed_monotonic_ms: f64,
    pub initial_remaining_ms: f64,
    pub estimated_server_now_ms: f64,
    pub urgency: &'static str,
    pub formatted: String,
}

fn format_mm_ss(total_seconds: u64) -> String {
    let hrs = total_seconds / 3600;
    let mins = (total_seconds % 3600) / 60;
    let secs = total_seconds % 60;
    if hrs > 0 {
        format!("{hrs:02}:{mins:02}:{secs:02}")
    } else {
        format!("{mins:02}:{secs:02}")
    }
}

pub fn exam_monotonic_timer_sync_impl(
    server_now_ms: f64,
    expires_at_ms: f64,
    client_perf_anchor_ms: f64,
    client_perf_now_ms: f64,
) -> String {
    let s_now = if server_now_ms.is_finite() {
        server_now_ms
    } else {
        0.0
    };
    let anchor = if client_perf_anchor_ms.is_finite() {
        client_perf_anchor_ms
    } else {
        0.0
    };
    let c_now = if client_perf_now_ms.is_finite() {
        client_perf_now_ms
    } else {
        anchor
    };
    let elapsed_monotonic_ms = (c_now - anchor).max(0.0);

    if !expires_at_ms.is_finite() || expires_at_ms <= 0.0 {
        let res = MonotonicTimerSyncResult {
            is_unlimited: true,
            expired: false,
            remaining_ms: 0.0,
            remaining_seconds: 0,
            elapsed_monotonic_ms,
            initial_remaining_ms: 0.0,
            estimated_server_now_ms: s_now + elapsed_monotonic_ms,
            urgency: "unlimited",
            formatted: "∞".into(),
        };
        return serde_json::to_string(&res).unwrap_or_else(|_| "{}".into());
    }

    let initial_remaining_ms = (expires_at_ms - s_now).max(0.0);
    let remaining_ms = (initial_remaining_ms - elapsed_monotonic_ms).max(0.0);
    let remaining_seconds = (remaining_ms / 1000.0).ceil() as u64;
    let expired = remaining_ms <= 0.0;
    let urgency = if expired {
        "expired"
    } else if remaining_seconds <= 60 {
        "critical"
    } else if remaining_seconds <= 300 {
        "warning"
    } else {
        "normal"
    };

    let res = MonotonicTimerSyncResult {
        is_unlimited: false,
        expired,
        remaining_ms,
        remaining_seconds,
        elapsed_monotonic_ms,
        initial_remaining_ms,
        estimated_server_now_ms: s_now + elapsed_monotonic_ms,
        urgency,
        formatted: format_mm_ss(remaining_seconds),
    };
    serde_json::to_string(&res).unwrap_or_else(|_| "{}".into())
}

// ============================================================================
// 2. Question Progress & Flag Bitmask (`Uint32Array`)
//    bit 0 (1) = answered, bit 1 (2) = flagged
// ============================================================================

fn is_answer_value_filled(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(_) => true,
        Value::Number(n) => n.as_f64().map(|f| f.is_finite() && f >= 0.0).unwrap_or(false),
        Value::String(s) => !s.trim().is_empty(),
        Value::Array(arr) => !arr.is_empty() && arr.iter().any(is_answer_value_filled),
        Value::Object(map) => {
            !map.is_empty()
                && map.values().any(|sub| match sub {
                    Value::Bool(_) => true,
                    Value::String(s) => !s.trim().is_empty(),
                    Value::Number(n) => n.as_f64().is_some(),
                    _ => false,
                })
        }
    }
}

pub fn exam_progress_bitmask_u32_impl(
    answers_json: &str,
    flags_json: &str,
    question_ids_json: &str,
) -> Vec<u32> {
    let question_ids: Vec<String> =
        serde_json::from_str(question_ids_json).unwrap_or_default();
    if question_ids.is_empty() {
        return Vec::new();
    }

    let answers: Map<String, Value> = match serde_json::from_str::<Value>(answers_json) {
        Ok(Value::Object(m)) => m,
        _ => Map::new(),
    };

    let flagged_set: HashSet<String> = match serde_json::from_str::<Value>(flags_json) {
        Ok(Value::Array(arr)) => arr
            .into_iter()
            .filter_map(|v| match v {
                Value::String(s) => Some(s),
                Value::Number(n) => Some(n.to_string()),
                _ => None,
            })
            .collect(),
        Ok(Value::Object(map)) => map
            .into_iter()
            .filter_map(|(k, v)| {
                let truthy = match v {
                    Value::Bool(b) => b,
                    Value::Number(n) => n.as_f64().unwrap_or(0.0) != 0.0,
                    _ => false,
                };
                if truthy { Some(k) } else { None }
            })
            .collect(),
        _ => HashSet::new(),
    };

    let mut out = Vec::with_capacity(question_ids.len());
    for qid in &question_ids {
        let mut mask = 0u32;
        if let Some(ans) = answers.get(qid) {
            if is_answer_value_filled(ans) {
                mask |= 1;
            }
        }
        if flagged_set.contains(qid) {
            mask |= 2;
        }
        out.push(mask);
    }
    out
}

// ============================================================================
// 3. Post-Exam Diagnostic Gap Report (1:1 parity with diagnosticGap.ts)
// ============================================================================

#[derive(Debug, Clone, Deserialize)]
struct DiagnosticQuestionInput {
    #[serde(default)]
    question_id: Option<String>,
    #[serde(default)]
    question_index: Option<usize>,
    #[serde(default)]
    is_correct: bool,
    #[serde(default)]
    question_type: Option<String>,
    #[serde(default)]
    topic_tag: Option<String>,
    #[serde(default)]
    cognitive_level: Option<String>,
    #[serde(default)]
    time_spent_ms: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DiagnosticBreakdownItem {
    pub key: String,
    pub label: String,
    pub correct: usize,
    pub total: usize,
    pub accuracy_pct: f64,
    pub avg_time_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DiagnosticGapReport {
    pub topic_breakdown: Vec<DiagnosticBreakdownItem>,
    pub question_type_breakdown: Vec<DiagnosticBreakdownItem>,
    pub bloom_breakdown: Vec<DiagnosticBreakdownItem>,
    pub avg_time_ms: u64,
    pub total_time_ms: u64,
    pub weak_topics: Vec<String>,
    pub wrong_question_ids: Vec<String>,
    pub wrong_question_indices: Vec<usize>,
}

struct BucketAcc {
    key: String,
    label: String,
    correct: usize,
    total: usize,
    time_sum_ms: f64,
    timed_count: usize,
}

fn safe_nonneg(v: f64) -> f64 {
    if v.is_finite() && v >= 0.0 {
        v
    } else {
        0.0
    }
}

fn normalize_question_type_key(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("").trim().to_ascii_uppercase().as_str() {
        "TRUE_FALSE" | "TRUE_FALSE_GROUP" => "TRUE_FALSE_GROUP",
        "SHORT_ANSWER" | "SHORT" => "SHORT_ANSWER",
        "ESSAY" => "ESSAY",
        _ => "MCQ_SINGLE",
    }
}

fn question_type_label(key: &str) -> &'static str {
    match key {
        "MCQ_SINGLE" => "Phần I · Trắc nghiệm 4 lựa chọn",
        "TRUE_FALSE_GROUP" => "Phần II · Đúng / Sai",
        "SHORT_ANSWER" => "Phần III · Trả lời ngắn",
        "ESSAY" => "Phần IV · Tự luận",
        _ => "Phần I · Trắc nghiệm 4 lựa chọn",
    }
}

fn normalize_bloom_key(raw: Option<&str>) -> Option<String> {
    let upper = raw.unwrap_or("").trim().to_ascii_uppercase();
    if upper.is_empty() {
        return None;
    }
    let norm = match upper.as_str() {
        "REMEMBER" | "NB" | "NHAN_BIET" => "REMEMBER",
        "UNDERSTAND" | "TH" | "THONG_HIEU" => "UNDERSTAND",
        "APPLY" | "VD" | "VAN_DUNG" => "APPLY",
        "HIGH_APPLY" | "APPLY_HIGH" | "VDC" | "VAN_DUNG_CAO" => "HIGH_APPLY",
        _ => return Some(upper),
    };
    Some(norm.to_string())
}

fn bloom_label(key: &str) -> String {
    match key {
        "REMEMBER" => "Nhận biết (NB)".into(),
        "UNDERSTAND" => "Thông hiểu (TH)".into(),
        "APPLY" => "Vận dụng (VD)".into(),
        "HIGH_APPLY" => "Vận dụng cao (VDC)".into(),
        other => other.to_string(),
    }
}

fn push_bucket(
    map: &mut HashMap<String, BucketAcc>,
    key: String,
    label: String,
    is_correct: bool,
    q_time_ms: f64,
) {
    let entry = map.entry(key.clone()).or_insert_with(|| BucketAcc {
        key,
        label,
        correct: 0,
        total: 0,
        time_sum_ms: 0.0,
        timed_count: 0,
    });
    entry.total += 1;
    if is_correct {
        entry.correct += 1;
    }
    if q_time_ms > 0.0 {
        entry.time_sum_ms += q_time_ms;
        entry.timed_count += 1;
    }
}

fn finalize_buckets(
    map: HashMap<String, BucketAcc>,
    preferred_order: Option<&[&str]>,
) -> Vec<DiagnosticBreakdownItem> {
    let mut rows: Vec<DiagnosticBreakdownItem> = map
        .into_values()
        .map(|acc| {
            let accuracy_pct = if acc.total > 0 {
                ((acc.correct as f64 / acc.total as f64) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            let avg_time_ms = if acc.timed_count > 0 {
                (acc.time_sum_ms / acc.timed_count as f64).round() as u64
            } else {
                0
            };
            DiagnosticBreakdownItem {
                key: acc.key,
                label: acc.label,
                correct: acc.correct,
                total: acc.total,
                accuracy_pct: accuracy_pct.clamp(0.0, 100.0),
                avg_time_ms,
            }
        })
        .collect();

    if let Some(order) = preferred_order {
        rows.sort_by(|a, b| {
            let ia = order.iter().position(|&k| k == a.key);
            let ib = order.iter().position(|&k| k == b.key);
            match (ia, ib) {
                (Some(x), Some(y)) => x.cmp(&y),
                (Some(_), None) => std::cmp::Ordering::Less,
                (None, Some(_)) => std::cmp::Ordering::Greater,
                (None, None) => a.label.cmp(&b.label),
            }
        });
    } else {
        rows.sort_by(|a, b| {
            a.accuracy_pct
                .total_cmp(&b.accuracy_pct)
                .then_with(|| b.total.cmp(&a.total))
                .then_with(|| a.label.cmp(&b.label))
        });
    }
    rows
}

pub fn exam_diagnostic_gap_json_impl(items_json: &str, timings_json: &str) -> String {
    let list: Vec<DiagnosticQuestionInput> =
        serde_json::from_str(items_json).unwrap_or_default();

    let mut timings_map: HashMap<String, f64> = HashMap::new();
    let mut total_duration_ms: f64 = 0.0;

    if let Ok(Value::Object(obj)) = serde_json::from_str::<Value>(timings_json) {
        if let Some(td) = obj.get("total_duration_ms").and_then(Value::as_f64) {
            total_duration_ms = safe_nonneg(td);
        }
        if let Some(Value::Object(inner)) = obj.get("timings") {
            for (k, v) in inner {
                if let Some(n) = v.as_f64() {
                    timings_map.insert(k.clone(), safe_nonneg(n));
                }
            }
        } else {
            for (k, v) in &obj {
                if k == "total_duration_ms" {
                    continue;
                }
                if let Some(n) = v.as_f64() {
                    timings_map.insert(k.clone(), safe_nonneg(n));
                }
            }
        }
    }

    if list.is_empty() {
        let empty = DiagnosticGapReport {
            topic_breakdown: Vec::new(),
            question_type_breakdown: Vec::new(),
            bloom_breakdown: Vec::new(),
            avg_time_ms: 0,
            total_time_ms: total_duration_ms.round() as u64,
            weak_topics: Vec::new(),
            wrong_question_ids: Vec::new(),
            wrong_question_indices: Vec::new(),
        };
        return serde_json::to_string(&empty).unwrap_or_else(|_| "{}".into());
    }

    let mut topic_map: HashMap<String, BucketAcc> = HashMap::new();
    let mut type_map: HashMap<String, BucketAcc> = HashMap::new();
    let mut bloom_map: HashMap<String, BucketAcc> = HashMap::new();
    let mut wrong_ids = Vec::new();
    let mut wrong_indices = Vec::new();
    let mut sum_question_time_ms = 0.0;

    for (idx, item) in list.iter().enumerate() {
        let q_id = item.question_id.as_deref().unwrap_or("");
        let q_idx = item.question_index.unwrap_or(idx);
        let raw_time = if let Some(t) = item.time_spent_ms {
            safe_nonneg(t)
        } else if !q_id.is_empty() {
            timings_map.get(q_id).copied().unwrap_or(0.0)
        } else {
            0.0
        };
        sum_question_time_ms += raw_time;

        if !item.is_correct {
            if !q_id.is_empty() {
                wrong_ids.push(q_id.to_string());
            }
            wrong_indices.push(q_idx);
        }

        let topic_label = item
            .topic_tag
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Kiến thức chung")
            .to_string();
        push_bucket(
            &mut topic_map,
            topic_label.to_lowercase(),
            topic_label,
            item.is_correct,
            raw_time,
        );

        let qt_key = normalize_question_type_key(item.question_type.as_deref());
        push_bucket(
            &mut type_map,
            qt_key.to_string(),
            question_type_label(qt_key).to_string(),
            item.is_correct,
            raw_time,
        );

        if let Some(b_key) = normalize_bloom_key(item.cognitive_level.as_deref()) {
            let b_label = bloom_label(&b_key);
            push_bucket(&mut bloom_map, b_key, b_label, item.is_correct, raw_time);
        }
    }

    let resolved_total = if sum_question_time_ms > 0.0 {
        sum_question_time_ms
    } else {
        total_duration_ms
    };
    let avg_time_ms = if !list.is_empty() && resolved_total > 0.0 {
        (resolved_total / list.len() as f64).round() as u64
    } else {
        0
    };

    const TYPE_ORDER: &[&str] = &["MCQ_SINGLE", "TRUE_FALSE_GROUP", "SHORT_ANSWER", "ESSAY"];
    const BLOOM_ORDER: &[&str] = &["REMEMBER", "UNDERSTAND", "APPLY", "HIGH_APPLY"];

    let topic_breakdown = finalize_buckets(topic_map, None);
    let question_type_breakdown = finalize_buckets(type_map, Some(TYPE_ORDER));
    let bloom_breakdown = finalize_buckets(bloom_map, Some(BLOOM_ORDER));

    let weak_topics = topic_breakdown
        .iter()
        .filter(|t| t.accuracy_pct < 60.0 && t.total > 0)
        .map(|t| t.label.clone())
        .collect();

    let report = DiagnosticGapReport {
        topic_breakdown,
        question_type_breakdown,
        bloom_breakdown,
        avg_time_ms,
        total_time_ms: resolved_total.round() as u64,
        weak_topics,
        wrong_question_ids: wrong_ids,
        wrong_question_indices: wrong_indices,
    };
    serde_json::to_string(&report).unwrap_or_else(|_| "{}".into())
}

// ============================================================================
// 4. Exam Publish Sanitizer & Custom Code Validator (1:1 with examFileIngest.ts)
// ============================================================================

pub fn exam_sanitize_publish_json_impl(questions_json: &str) -> String {
    let raw_arr: Vec<Value> = match serde_json::from_str(questions_json) {
        Ok(Value::Array(arr)) => arr,
        _ => return "[]".into(),
    };

    let mut sanitized = Vec::with_capacity(raw_arr.len());
    for item in raw_arr {
        let Value::Object(mut obj) = item else {
            continue;
        };
        let qt = obj
            .get("question_type")
            .and_then(Value::as_str)
            .unwrap_or("MCQ_SINGLE")
            .to_string();

        let raw_opts: Vec<Value> = obj
            .get("options")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();

        let safe_opts: Vec<Value> = if qt == "MCQ_SINGLE" {
            let mut opts: Vec<Value> = raw_opts
                .into_iter()
                .map(|v| match v {
                    Value::String(s) => Value::String(s),
                    Value::Null => Value::String(String::new()),
                    other => Value::String(other.to_string()),
                })
                .collect();
            while opts.len() < 2 {
                opts.push(Value::String(String::new()));
            }
            opts
        } else {
            raw_opts
        };

        let mut safe_correct_index: usize = obj
            .get("correct_index")
            .and_then(Value::as_f64)
            .filter(|n| n.is_finite() && *n >= 0.0)
            .map(|n| n.floor() as usize)
            .unwrap_or(0);

        if qt == "MCQ_SINGLE" {
            if !safe_opts.is_empty() && safe_correct_index >= safe_opts.len() {
                safe_correct_index = 0;
            }
        } else {
            safe_correct_index = 0;
        }

        obj.insert("options".into(), Value::Array(safe_opts));
        obj.insert("correct_index".into(), json!(safe_correct_index));
        obj.remove("source_line");
        obj.remove("source_snippet");
        sanitized.push(Value::Object(obj));
    }

    serde_json::to_string(&sanitized).unwrap_or_else(|_| "[]".into())
}

pub fn exam_validate_custom_code_json_impl(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return json!({ "valid": true, "normalized": "" }).to_string();
    }
    let normalized: String = trimmed
        .to_ascii_uppercase()
        .chars()
        .filter(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
        .collect();

    if normalized.len() < 6 || normalized.len() > 12 {
        return json!({
            "valid": false,
            "normalized": normalized,
            "error": "Mã phòng thi tùy chỉnh phải gồm từ 6 đến 12 ký tự chữ in hoa hoặc chữ số."
        })
        .to_string();
    }

    if !normalized
        .chars()
        .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
    {
        return json!({
            "valid": false,
            "normalized": normalized,
            "error": "Mã phòng thi chỉ được chứa chữ cái A–Z và chữ số 0–9."
        })
        .to_string();
    }

    json!({ "valid": true, "normalized": normalized }).to_string()
}
