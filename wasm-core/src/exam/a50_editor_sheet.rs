//! Wave 5 A50 Short-Answer Validation, Answer Sheet Grouping, Exam Editor Type Conversion,
//! Import Preview Diagnostics, Section Scoring Mutations, Printable Variant Normalization,
//! Shop Taxonomy/3D Emblem SVG & Hardware-Aware Local AI Route Selection.

use crate::shop::index_engine::infer_style_tag;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashMap;

// ============================================================================
// 1. A50 Part III Short Answer Validation & Paste Sanitizer
// ============================================================================

#[derive(Debug, Serialize)]
pub struct A50ValidationOut {
    pub valid: bool,
    pub normalized: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub fn validate_a50_short_answer_struct(val: &str) -> A50ValidationOut {
    let normalized: String = val
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| if c == '.' { ',' } else { c })
        .collect();

    if normalized.is_empty() {
        return A50ValidationOut {
            valid: true,
            normalized: String::new(),
            error: None,
        };
    }

    if normalized.chars().count() > 4 {
        let cut: String = normalized.chars().take(4).collect();
        return A50ValidationOut {
            valid: false,
            normalized: cut,
            error: Some("Đáp án trả lời ngắn chỉ gồm tối đa 4 ký tự.".into()),
        };
    }

    if !normalized
        .chars()
        .all(|c| c.is_ascii_digit() || c == ',' || c == '-')
    {
        return A50ValidationOut {
            valid: false,
            normalized,
            error: Some("Chỉ được nhập chữ số (0–9), dấu trừ (-) và dấu phẩy (,).".into()),
        };
    }

    if let Some(first_minus) = normalized.find('-') {
        if first_minus > 0 || normalized.rfind('-') != Some(0) {
            return A50ValidationOut {
                valid: false,
                normalized,
                error: Some("Dấu trừ (-) chỉ được đặt ở ô đầu tiên.".into()),
            };
        }
    }

    if normalized == "-" {
        return A50ValidationOut {
            valid: false,
            normalized,
            error: Some("Cần nhập thêm chữ số sau dấu trừ (-).".into()),
        };
    }

    if let Some(first_comma) = normalized.find(',') {
        if normalized.rfind(',') != Some(first_comma) {
            return A50ValidationOut {
                valid: false,
                normalized,
                error: Some("Chỉ được dùng tối đa một dấu phẩy (,).".into()),
            };
        }
        if first_comma == 0 {
            return A50ValidationOut {
                valid: false,
                normalized,
                error: Some("Dấu phẩy (,) không thể đặt ở ô đầu tiên.".into()),
            };
        }
        if first_comma == normalized.len() - 1 {
            return A50ValidationOut {
                valid: false,
                normalized,
                error: Some("Dấu phẩy (,) không thể nằm ở vị trí cuối cùng.".into()),
            };
        }
    }

    if normalized.starts_with("-,") {
        return A50ValidationOut {
            valid: false,
            normalized,
            error: Some("Sau dấu trừ (-) phải là chữ số trước dấu phẩy (,).".into()),
        };
    }

    A50ValidationOut {
        valid: true,
        normalized,
        error: None,
    }
}

pub fn a50_validate_short_answer_json_impl(val: &str) -> String {
    serde_json::to_string(&validate_a50_short_answer_struct(val))
        .unwrap_or_else(|_| r#"{"valid":true,"normalized":""}"#.into())
}

pub fn a50_sanitize_paste_wasm_impl(raw: &str) -> String {
    let mut out = String::with_capacity(4);
    let mut has_comma = false;
    for ch in raw
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| if c == '.' { ',' } else { c })
    {
        if out.len() >= 4 {
            break;
        }
        if ch.is_ascii_digit() {
            out.push(ch);
        } else if ch == '-' && out.is_empty() {
            out.push('-');
        } else if ch == ',' && !has_comma && !out.is_empty() && out != "-" && out.len() < 3 {
            out.push(',');
            has_comma = true;
        }
    }
    out
}

pub fn a50_can_insert_char_json_impl(chars_json: &str, idx: usize, ch: &str) -> String {
    let chars: Vec<String> = serde_json::from_str(chars_json).unwrap_or_default();
    let Some(c) = ch.chars().next() else {
        return json!({ "ok": false, "reason": "Ký tự rỗng." }).to_string();
    };
    if c.is_ascii_digit() {
        return json!({ "ok": true }).to_string();
    }
    if c == '-' {
        return if idx == 0 {
            json!({ "ok": true }).to_string()
        } else {
            json!({ "ok": false, "reason": "Dấu trừ (-) chỉ được đặt ở ô đầu tiên." }).to_string()
        };
    }
    if c == ',' {
        if idx == 0 {
            return json!({ "ok": false, "reason": "Dấu phẩy (,) không thể đặt ở ô đầu tiên." })
                .to_string();
        }
        if idx == 3 {
            return json!({ "ok": false, "reason": "Dấu phẩy (,) không thể đặt ở ô cuối cùng." })
                .to_string();
        }
        if idx == 1 && chars.first().map(String::as_str) == Some("-") {
            return json!({ "ok": false, "reason": "Sau dấu trừ (-) phải là chữ số." }).to_string();
        }
        let other_has_comma = chars
            .iter()
            .enumerate()
            .any(|(i, s)| i != idx && s == ",");
        if other_has_comma {
            return json!({ "ok": false, "reason": "Mỗi đáp án chỉ có tối đa 1 dấu phẩy (,)." })
                .to_string();
        }
        return json!({ "ok": true }).to_string();
    }
    json!({
        "ok": false,
        "reason": "Chỉ chấp nhận chữ số 0–9, dấu trừ (-) và dấu phẩy (,)."
    })
    .to_string()
}

// ============================================================================
// 2. A50 Answer Sheet Completion Checker & Section Grouper
// ============================================================================

fn is_q_answered(q: &Value, state: &Value) -> bool {
    let qid = q.get("id").and_then(Value::as_str).unwrap_or("");
    let qt = q
        .get("question_type")
        .and_then(Value::as_str)
        .unwrap_or("MCQ_SINGLE");
    match qt {
        "MCQ_SINGLE" => state
            .get("mcq")
            .and_then(|m| m.get(qid))
            .map(|v| !v.is_null())
            .unwrap_or(false),
        "TRUE_FALSE_GROUP" => {
            let total = q
                .get("true_false_items")
                .and_then(Value::as_array)
                .map(|a| a.len())
                .filter(|&n| n > 0)
                .unwrap_or(4);
            let answered = state
                .get("tf")
                .and_then(|m| m.get(qid))
                .and_then(Value::as_object)
                .map(|o| o.len())
                .unwrap_or(0);
            answered >= total
        }
        "SHORT_ANSWER" => state
            .get("short")
            .and_then(|m| m.get(qid))
            .and_then(Value::as_str)
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false),
        _ => {
            let has_text = state
                .get("essayText")
                .and_then(|m| m.get(qid))
                .and_then(Value::as_str)
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            let has_media = state
                .get("essayMedia")
                .and_then(|m| m.get(qid))
                .and_then(Value::as_array)
                .map(|a| !a.is_empty())
                .unwrap_or(false);
            has_text || has_media
        }
    }
}

pub fn a50_is_question_answered_wasm_impl(question_json: &str, state_json: &str) -> bool {
    let q: Value = serde_json::from_str(question_json).unwrap_or(Value::Null);
    let st: Value = serde_json::from_str(state_json).unwrap_or(Value::Null);
    is_q_answered(&q, &st)
}

pub fn a50_build_answer_sheet_groups_json_impl(
    questions_json: &str,
    state_json: &str,
    flags_json: &str,
    section_order_json: &str,
    restart_per_part: bool,
) -> String {
    let questions: Vec<Value> = serde_json::from_str(questions_json).unwrap_or_default();
    let state: Value = serde_json::from_str(state_json).unwrap_or(Value::Null);
    let flags: HashMap<String, bool> = serde_json::from_str(flags_json).unwrap_or_default();
    let custom_order: Vec<String> = serde_json::from_str(section_order_json).unwrap_or_default();

    let defaults = ["PART_I", "PART_II", "PART_III", "PART_IV"];
    let mut ordered: Vec<String> = if custom_order.is_empty() {
        defaults.iter().map(|s| s.to_string()).collect()
    } else {
        custom_order
    };
    for s in defaults {
        if !ordered.iter().any(|x| x == s) {
            ordered.push(s.to_string());
        }
    }

    let mut answered_count = 0usize;
    let mut answered_vec = Vec::with_capacity(questions.len());
    for q in &questions {
        let done = is_q_answered(q, &state);
        if done {
            answered_count += 1;
        }
        answered_vec.push(done);
    }

    let mut groups = Vec::new();
    for sec in ordered {
        let mut items = Vec::new();
        let mut local_idx = 0usize;
        for (idx, q) in questions.iter().enumerate() {
            let q_sec = q.get("section").and_then(Value::as_str).unwrap_or("PART_I");
            if q_sec != sec {
                continue;
            }
            let qid = q.get("id").and_then(Value::as_str).unwrap_or("");
            let display_number = if restart_per_part {
                local_idx + 1
            } else {
                idx + 1
            };
            let flagged = flags.get(qid).copied().unwrap_or(false);
            let done = answered_vec[idx];

            // Compute display letter for Part I
            let mut letter = String::new();
            if sec == "PART_I" {
                if let Some(orig) = state.pointer(&format!("/mcq/{qid}")).and_then(Value::as_u64) {
                    let disp = q
                        .get("option_order")
                        .and_then(Value::as_array)
                        .and_then(|ord| {
                            ord.iter().position(|v| v.as_u64() == Some(orig))
                        })
                        .unwrap_or(orig as usize);
                    if disp < 26 {
                        letter.push((b'A' + disp as u8) as char);
                    }
                }
            }

            let short_val = if sec == "PART_III" {
                state
                    .pointer(&format!("/short/{qid}"))
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim()
                    .replace('.', ",")
                    .chars()
                    .take(4)
                    .collect::<String>()
            } else {
                String::new()
            };

            items.push(json!({
                "idx": idx,
                "localIdx": local_idx,
                "displayNumber": display_number,
                "id": qid,
                "done": done,
                "flagged": flagged,
                "letter": letter,
                "shortVal": short_val,
            }));
            local_idx += 1;
        }
        if !items.is_empty() {
            groups.push(json!({
                "section": sec,
                "items": items,
            }));
        }
    }

    json!({
        "answeredCount": answered_count,
        "totalCount": questions.len(),
        "groups": groups,
    })
    .to_string()
}

// ============================================================================
// 3. Exam Question Editor Conversion, Import Preview Diagnostics & Scoring Mutator
// ============================================================================

fn default_centi_for(qt: &str) -> u64 {
    match qt {
        "TRUE_FALSE_GROUP" => 100,
        "SHORT_ANSWER" => 50,
        "ESSAY" => 200,
        _ => 25,
    }
}

pub fn exam_editor_convert_type_json_impl(
    question_json: &str,
    next_type: &str,
    rub_id: &str,
) -> String {
    let mut q: Value = serde_json::from_str(question_json).unwrap_or_else(|_| json!({}));
    let sec = match next_type {
        "TRUE_FALSE_GROUP" => "PART_II",
        "SHORT_ANSWER" => "PART_III",
        "ESSAY" => "PART_IV",
        _ => "PART_I",
    };
    if let Some(obj) = q.as_object_mut() {
        obj.insert("question_type".into(), json!(next_type));
        obj.insert("section".into(), json!(sec));
        obj.insert("points_centi".into(), json!(default_centi_for(next_type)));

        if next_type == "MCQ_SINGLE" {
            let needs_opts = obj
                .get("options")
                .and_then(Value::as_array)
                .map(|a| a.len() < 2)
                .unwrap_or(true);
            if needs_opts {
                obj.insert("options".into(), json!(["", "", "", ""]));
            }
        } else if next_type == "TRUE_FALSE_GROUP" {
            let needs_tf = obj
                .get("true_false_items")
                .and_then(Value::as_array)
                .map(|a| a.is_empty())
                .unwrap_or(true);
            if needs_tf {
                obj.insert(
                    "true_false_items".into(),
                    json!([
                        { "id": "a", "content": "", "is_true": true },
                        { "id": "b", "content": "", "is_true": false },
                        { "id": "c", "content": "", "is_true": true },
                        { "id": "d", "content": "", "is_true": false }
                    ]),
                );
            }
        } else if next_type == "SHORT_ANSWER" {
            if !obj.contains_key("accepted_answers") {
                obj.insert("accepted_answers".into(), json!([]));
            }
        } else if next_type == "ESSAY" {
            let needs_rub = obj
                .get("rubric_criteria")
                .and_then(Value::as_array)
                .map(|a| a.is_empty())
                .unwrap_or(true);
            if needs_rub {
                let rid = if rub_id.trim().is_empty() {
                    "rub_1"
                } else {
                    rub_id
                };
                obj.insert(
                    "rubric_criteria".into(),
                    json!([{ "id": rid, "description": "Trình bày lập luận đúng", "max_score_centi": 100 }]),
                );
            }
            obj.insert("allow_essay_images".into(), json!(true));
        }
    }
    q.to_string()
}

pub fn exam_import_preview_diagnostics_json_impl(
    questions_json: &str,
    base_warnings_json: &str,
) -> String {
    let items: Vec<Value> = serde_json::from_str(questions_json).unwrap_or_default();
    let mut warnings: Vec<String> = serde_json::from_str(base_warnings_json).unwrap_or_default();

    let mut p1 = 0usize;
    let mut p2 = 0usize;
    let mut p3 = 0usize;
    let mut p4 = 0usize;

    for (idx, q) in items.iter().enumerate() {
        let sec = q.get("section").and_then(Value::as_str).unwrap_or("PART_I");
        match sec {
            "PART_II" => p2 += 1,
            "PART_III" => p3 += 1,
            "PART_IV" => p4 += 1,
            _ => p1 += 1,
        }
        let qt = q
            .get("question_type")
            .and_then(Value::as_str)
            .unwrap_or("MCQ_SINGLE");
        if qt == "MCQ_SINGLE" && q.get("correct_index").map(Value::is_null).unwrap_or(true) {
            warnings.push(format!("Câu {} (Phần I): Chưa chọn đáp án đúng.", idx + 1));
        }
        if qt == "SHORT_ANSWER" {
            let ans = q
                .get("accepted_answers")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            if ans.is_empty() {
                warnings.push(format!(
                    "Câu {} (Phần III): Chưa có đáp án trả lời ngắn.",
                    idx + 1
                ));
            } else {
                for a in ans {
                    if let Some(s) = a.as_str() {
                        let chk = validate_a50_short_answer_struct(s);
                        if !chk.valid {
                            warnings.push(format!(
                                "Câu {} (Phần III - \"{}\"): {}",
                                idx + 1,
                                s,
                                chk.error.unwrap_or_default()
                            ));
                        }
                    }
                }
            }
        }
    }

    json!({
        "warnings": warnings,
        "partCounts": {
            "PART_I": p1,
            "PART_II": p2,
            "PART_III": p3,
            "PART_IV": p4,
        }
    })
    .to_string()
}

fn parse_points_to_milli(raw: &str) -> i64 {
    let cleaned = raw.replace(',', ".");
    let n = cleaned.trim().parse::<f64>().unwrap_or(0.0);
    if !n.is_finite() || n < 0.0 {
        return 0;
    }
    (n * 1000.0).round() as i64
}

pub fn exam_section_scoring_mutate_json_impl(op: &str, payload_json: &str) -> String {
    let payload: Value = serde_json::from_str(payload_json).unwrap_or(Value::Null);
    let mut cfg = payload.get("config").cloned().unwrap_or_else(|| json!({}));
    if !cfg.is_object() {
        cfg = json!({});
    }
    let counts = payload.get("sectionCounts").cloned().unwrap_or_else(|| json!({}));

    let c_p1 = counts.get("PART_I").and_then(Value::as_i64).unwrap_or(0).max(0);
    let c_p2 = counts.get("PART_II").and_then(Value::as_i64).unwrap_or(0).max(0);
    let c_p3 = counts.get("PART_III").and_then(Value::as_i64).unwrap_or(0).max(0);
    let c_p4 = counts.get("PART_IV").and_then(Value::as_i64).unwrap_or(0).max(0);

    match op {
        "standard_preset" => {
            return json!({
                "mode": "per_question_by_part",
                "section_totals_milli": {
                    "PART_I": c_p1 * 250,
                    "PART_II": c_p2 * 1000,
                    "PART_III": c_p3 * 500,
                    "PART_IV": c_p4 * 1000,
                },
                "per_question_milli": {
                    "PART_I": 250,
                    "PART_II": 1000,
                    "PART_III": 500,
                    "PART_IV": 1000,
                },
                "tf_tiers_milli": [0, 100, 250, 500, 1000],
            })
            .to_string();
        }
        "even_ten_preset" => {
            let secs = [
                ("PART_I", c_p1),
                ("PART_II", c_p2),
                ("PART_III", c_p3),
                ("PART_IV", c_p4),
            ];
            let active: Vec<(&str, i64)> = secs.into_iter().filter(|&(_, c)| c > 0).collect();
            let total_q: i64 = active.iter().map(|&(_, c)| c).sum();
            let mut totals = Map::new();
            totals.insert("PART_I".into(), json!(0));
            totals.insert("PART_II".into(), json!(0));
            totals.insert("PART_III".into(), json!(0));
            totals.insert("PART_IV".into(), json!(0));

            if total_q > 0 {
                let mut distributed = 0_i64;
                for (i, &(sec, cnt)) in active.iter().enumerate() {
                    if i == active.len() - 1 {
                        totals.insert(sec.into(), json!((10_000 - distributed).max(0)));
                    } else {
                        let share = ((10_000.0 * cnt as f64) / (total_q as f64)).round() as i64;
                        totals.insert(sec.into(), json!(share));
                        distributed += share;
                    }
                }
            } else {
                totals.insert("PART_I".into(), json!(3000));
                totals.insert("PART_II".into(), json!(4000));
                totals.insert("PART_III".into(), json!(3000));
            }
            if let Some(obj) = cfg.as_object_mut() {
                obj.insert("mode".into(), json!("per_section_total"));
                obj.insert("section_totals_milli".into(), Value::Object(totals));
            }
            return cfg.to_string();
        }
        "set_per_question" => {
            let sec = payload.get("section").and_then(Value::as_str).unwrap_or("PART_I");
            let raw = payload.get("rawPoints").and_then(Value::as_str).unwrap_or("0");
            let milli = parse_points_to_milli(raw);
            let mut tiers: [i64; 5] = [0, 100, 250, 500, 1000];
            if let Some(arr) = cfg.get("tf_tiers_milli").and_then(Value::as_array) {
                if arr.len() == 5 {
                    for (i, v) in arr.iter().enumerate() {
                        tiers[i] = v.as_i64().unwrap_or(tiers[i]);
                    }
                }
            }
            if sec == "PART_II" && milli > 0 && tiers[4] > 0 && tiers[4] != milli {
                let ratio = (milli as f64) / (tiers[4] as f64);
                tiers[1] = (tiers[1] as f64 * ratio).round() as i64;
                tiers[2] = (tiers[2] as f64 * ratio).round() as i64;
                tiers[3] = (tiers[3] as f64 * ratio).round() as i64;
                tiers[4] = milli;
            }
            if let Some(obj) = cfg.as_object_mut() {
                let pq = obj
                    .entry("per_question_milli")
                    .or_insert_with(|| json!({}));
                if let Some(m) = pq.as_object_mut() {
                    m.insert(sec.into(), json!(milli));
                }
                obj.insert("tf_tiers_milli".into(), json!(tiers));
            }
            return cfg.to_string();
        }
        "set_tf_tier" => {
            let idx = payload.get("tierIdx").and_then(Value::as_u64).unwrap_or(0).min(4) as usize;
            let raw = payload.get("rawPoints").and_then(Value::as_str).unwrap_or("0");
            let milli = parse_points_to_milli(raw);
            let mut tiers: [i64; 5] = [0, 100, 250, 500, 1000];
            if let Some(arr) = cfg.get("tf_tiers_milli").and_then(Value::as_array) {
                if arr.len() == 5 {
                    for (i, v) in arr.iter().enumerate() {
                        tiers[i] = v.as_i64().unwrap_or(tiers[i]);
                    }
                }
            }
            tiers[idx] = milli;
            if let Some(obj) = cfg.as_object_mut() {
                obj.insert("tf_tiers_milli".into(), json!(tiers));
                if idx == 4 {
                    let pq = obj
                        .entry("per_question_milli")
                        .or_insert_with(|| json!({}));
                    if let Some(m) = pq.as_object_mut() {
                        m.insert("PART_II".into(), json!(milli));
                    }
                }
            }
            return cfg.to_string();
        }
        _ => {
            let sec = payload.get("section").and_then(Value::as_str).unwrap_or("PART_I");
            let raw = payload.get("rawPoints").and_then(Value::as_str).unwrap_or("0");
            let milli = parse_points_to_milli(raw);
            if let Some(obj) = cfg.as_object_mut() {
                let st = obj
                    .entry("section_totals_milli")
                    .or_insert_with(|| json!({}));
                if let Some(m) = st.as_object_mut() {
                    m.insert(sec.into(), json!(milli));
                }
            }
            return cfg.to_string();
        }
    }
}

// ============================================================================
// 4. HTML Escape & Printable Variants Preview Normalizer
// ============================================================================

pub fn escape_html_wasm_impl(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() + 8);
    for ch in raw.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

pub fn exam_normalize_variants_preview_json_impl(
    raw_json: &str,
    fallback_meta_json: &str,
) -> String {
    let raw: Value = serde_json::from_str(raw_json).unwrap_or(Value::Null);
    let fb: Value = serde_json::from_str(fallback_meta_json).unwrap_or(Value::Null);

    let variants = raw
        .get("variants")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let codes: Vec<String> = raw
        .get("codes")
        .and_then(Value::as_array)
        .filter(|a| !a.is_empty())
        .map(|a| {
            a.iter()
                .map(|v| v.as_str().map(String::from).unwrap_or_else(|| v.to_string()))
                .collect()
        })
        .unwrap_or_else(|| {
            variants
                .iter()
                .map(|v| {
                    v.get("code")
                        .and_then(Value::as_str)
                        .map(String::from)
                        .unwrap_or_else(|| v.get("code").map(Value::to_string).unwrap_or_default())
                })
                .collect()
        });

    let mut matrix: Vec<Value> = raw
        .get("master_answer_key_matrix")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .enumerate()
                .map(|(idx, row)| {
                    let qn = row
                        .get("question_number")
                        .and_then(Value::as_u64)
                        .unwrap_or((idx + 1) as u64);
                    let sec = row
                        .get("section")
                        .and_then(Value::as_str)
                        .unwrap_or("PART_I");
                    let qt = row
                        .get("question_type")
                        .and_then(Value::as_str)
                        .unwrap_or("MCQ_SINGLE");
                    let by_code = row
                        .get("answers_by_code")
                        .filter(|v| v.is_object())
                        .cloned()
                        .unwrap_or_else(|| json!({}));
                    json!({
                        "question_number": qn,
                        "section": sec,
                        "question_type": qt,
                        "answers_by_code": by_code,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    if matrix.is_empty() && !variants.is_empty() {
        let max_len = variants
            .iter()
            .map(|v| {
                v.get("answer_key")
                    .and_then(Value::as_array)
                    .map(|a| a.len())
                    .unwrap_or(0)
            })
            .max()
            .unwrap_or(0);
        for q_idx in 0..max_len {
            let first = variants[0]
                .get("answer_key")
                .and_then(Value::as_array)
                .and_then(|a| a.get(q_idx));
            let mut by_code = Map::new();
            for v in &variants {
                let code = v
                    .get("code")
                    .and_then(Value::as_str)
                    .map(String::from)
                    .unwrap_or_else(|| v.get("code").map(Value::to_string).unwrap_or_default());
                let disp = v
                    .get("answer_key")
                    .and_then(Value::as_array)
                    .and_then(|a| a.get(q_idx))
                    .and_then(|entry| entry.get("answer_display"))
                    .and_then(Value::as_str)
                    .unwrap_or("—");
                by_code.insert(code, json!(disp));
            }
            matrix.push(json!({
                "question_number": q_idx + 1,
                "section": first.and_then(|f| f.get("section")).and_then(Value::as_str).unwrap_or("PART_I"),
                "question_type": first.and_then(|f| f.get("question_type")).and_then(Value::as_str).unwrap_or("MCQ_SINGLE"),
                "answers_by_code": Value::Object(by_code),
            }));
        }
    }

    let pick_str = |key: &str, default: &str| -> String {
        raw.get(key)
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .or_else(|| fb.get(key).and_then(Value::as_str).filter(|s| !s.is_empty()))
            .unwrap_or(default)
            .to_string()
    };

    let dur = raw
        .get("duration_minutes")
        .and_then(Value::as_i64)
        .filter(|&d| d > 0)
        .or_else(|| fb.get("duration_minutes").and_then(Value::as_i64).filter(|&d| d > 0))
        .unwrap_or(45);

    let passages = raw
        .get("passages")
        .and_then(Value::as_array)
        .or_else(|| fb.get("passages").and_then(Value::as_array))
        .cloned()
        .unwrap_or_default();

    json!({
        "exam_id": raw.get("exam_id").and_then(Value::as_str).unwrap_or(""),
        "title": pick_str("title", "ĐỀ KIỂM TRA"),
        "organization": pick_str("organization", ""),
        "school_year": pick_str("school_year", ""),
        "subject": pick_str("subject", ""),
        "duration_minutes": dur,
        "codes": codes,
        "variants": variants,
        "master_answer_key_matrix": matrix,
        "passages": passages,
    })
    .to_string()
}

// ============================================================================
// 5. Shop Taxonomy Resolver, Shop 3D Emblem SVG & Local AI Hardware Router
// ============================================================================

pub fn shop_taxonomy_op_json_impl(op: &str, arg: &str) -> String {
    match op {
        "infer_style" => json!({ "value": infer_style_tag(arg) }).to_string(),
        "infer_engine" => {
            let eng = match arg {
                "backgrounds"
                | "animated_themes"
                | "cursor_trails"
                | "click_effects"
                | "task_effects" => "canvas2d",
                "sound_packs" => "webaudio",
                "bgm_packs" => "audio_stream",
                _ => "svg",
            };
            json!({ "value": eng }).to_string()
        }
        "engine_label_vi" => {
            let label = match arg.trim().to_ascii_lowercase().as_str() {
                "canvas2d" | "cursor_trails" | "click_effects" | "task_effects" => {
                    "Hiệu ứng động"
                }
                "webgl2" | "shader" | "multi_layer" | "backgrounds" | "animated_themes" => {
                    "Ánh sáng đa tầng"
                }
                "glb3d" | "3d" | "interactive_3d" => "Tương tác 3D",
                "webaudio" | "sound_packs" | "sfx" => "Âm thanh mượt",
                "audio_stream" | "bgm_packs" | "bgm" => "Nhạc nền tập trung",
                _ => "Đồ họa sắc nét",
            };
            json!({ "value": label }).to_string()
        }
        "shop_section" => {
            let sec = crate::shop::index_engine::resolve_shop_section(arg);
            json!({ "value": sec }).to_string()
        }
        "normalize_rarity" => {
            let r = match arg.trim().to_ascii_lowercase().as_str() {
                "rare" => "rare",
                "epic" => "epic",
                "legendary" => "legendary",
                "unique" | "mythic" => "mythic",
                _ => "common",
            };
            json!({ "value": r }).to_string()
        }
        "resolve_mega" => {
            let mg = match arg {
                "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "pets" => {
                    "profile_identity"
                }
                "ui_effects"
                | "animated_themes"
                | "cursor_trails"
                | "click_effects"
                | "task_effects" => "effects_fx",
                "themes" | "backgrounds" => "spaces_bg",
                "bgm_packs" | "sound_packs" | "audio_studio" => "audio_focus",
                "chat_bubbles" | "stickers" => "social_chat",
                "mystery" | "utilities" | "giftcode" => "treasures_utils",
                _ => "effects_fx",
            };
            json!({ "value": mg }).to_string()
        }
        _ => json!({ "value": "" }).to_string(),
    }
}

/// Renders a rich procedural VIP vector preview SVG (delegating to `shop_vip_preview_svg_wasm_impl`).
pub fn shop_3d_emblem_svg_wasm_impl(item_id: &str, c0: &str, c1: &str, c2: &str) -> String {
    let colors_json = json!([c0, c1, c2]).to_string();
    let (category, style, rarity) = crate::shop::with_shop_index(|idx| {
        if let Some(it) = idx.lookup(item_id) {
            (it.category.clone(), it.style.clone(), it.rarity.clone())
        } else {
            (
                "themes".to_string(),
                infer_style_tag(&item_id.replace('_', " ")).to_string(),
                "rare".to_string(),
            )
        }
    });
    crate::svg_gen::vip_preview::shop_vip_preview_svg_wasm_impl(
        item_id,
        &category,
        &style,
        &rarity,
        1,
        &colors_json,
    )
}

#[derive(Debug, Deserialize)]
struct HardwareClassifyReq {
    #[serde(default)]
    has_web_gpu: bool,
    #[serde(default)]
    device_memory_gb: Option<f64>,
    #[serde(default = "def_cores")]
    cpu_cores: u32,
}

fn def_cores() -> u32 {
    4
}

#[derive(Debug, Deserialize)]
struct RouteResolveReq {
    task: String,
    tier: String,
    mode: String,
    is_online: bool,
    has_offline_pack: bool,
}

/// Evaluates device hardware tier & safest AI execution route for `localAiEngine.ts`.
pub fn local_ai_hardware_and_route_json_impl(op: &str, payload_json: &str) -> String {
    if op == "classify_hardware" {
        let req: HardwareClassifyReq =
            serde_json::from_str(payload_json).unwrap_or(HardwareClassifyReq {
                has_web_gpu: false,
                device_memory_gb: None,
                cpu_cores: 4,
            });
        let tier = if req.device_memory_gb.map(|m| m <= 2.0).unwrap_or(false) || req.cpu_cores <= 2
        {
            "light"
        } else if req.has_web_gpu
            && req.device_memory_gb.map(|m| m >= 8.0).unwrap_or(true)
            && req.cpu_cores >= 6
        {
            "high"
        } else {
            "standard"
        };

        let summary_vi = match tier {
            "high" => "Thiết bị cấu hình mạnh — Sẵn sàng tách đề, nhận diện ảnh & hỗ trợ cục bộ mượt mà.",
            "standard" => "Thiết bị phổ thông — Tự động cân bằng xử lý cục bộ nhanh và AI Đám mây khi cần suy luận sâu.",
            _ => "Thiết bị cấu hình nhẹ — Tự động tối ưu bộ nhớ, ưu tiên tách đề nhanh & AI Đám mây để tránh giật lag.",
        };
        let recommended_mode = if tier == "light" { "cloud" } else { "auto" };

        return json!({
            "tier": tier,
            "summaryVi": summary_vi,
            "recommendedMode": recommended_mode,
        })
        .to_string();
    }

    let req: RouteResolveReq = serde_json::from_str(payload_json).unwrap_or(RouteResolveReq {
        task: "parse".into(),
        tier: "standard".into(),
        mode: "auto".into(),
        is_online: true,
        has_offline_pack: false,
    });

    let route = if req.task == "parse" || req.task == "bloom_tag" {
        "tier0_local"
    } else if !req.is_online {
        if req.has_offline_pack {
            "tier1_local_pack"
        } else {
            "tier0_local"
        }
    } else if req.mode == "cloud" {
        "tier2_cloud_sse"
    } else if req.mode == "local" {
        if req.task == "deep_explain" {
            "tier2_cloud_sse"
        } else if req.tier == "light" {
            "tier0_local"
        } else {
            "tier1_local_pack"
        }
    } else if req.task == "deep_explain" {
        "tier2_cloud_sse"
    } else if req.task == "ocr_fix" {
        if req.tier == "light" {
            "tier2_cloud_sse"
        } else {
            "tier1_local_pack"
        }
    } else {
        "tier0_local"
    };

    json!({ "route": route }).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a50_short_answer_validation_and_paste_match_spec() {
        let ok: Value = serde_json::from_str(&a50_validate_short_answer_json_impl("-3.5")).unwrap();
        assert_eq!(ok["valid"], true);
        assert_eq!(ok["normalized"], "-3,5");

        let bad_long: Value =
            serde_json::from_str(&a50_validate_short_answer_json_impl("12345")).unwrap();
        assert_eq!(bad_long["valid"], false);
        assert_eq!(bad_long["normalized"], "1234");

        let bad_minus_comma: Value =
            serde_json::from_str(&a50_validate_short_answer_json_impl("-,5")).unwrap();
        assert_eq!(bad_minus_comma["valid"], false);

        assert_eq!(a50_sanitize_paste_wasm_impl("  -1.25abc "), "-1,2");
        assert_eq!(a50_sanitize_paste_wasm_impl("12.34"), "12,3");

        let ins: Value = serde_json::from_str(&a50_can_insert_char_json_impl(
            r#"["-","","",""]"#,
            1,
            ",",
        ))
        .unwrap();
        assert_eq!(ins["ok"], false);
    }

    #[test]
    fn answer_sheet_scoring_variants_taxonomy_and_local_ai_work() {
        let sheet: Value = serde_json::from_str(&a50_build_answer_sheet_groups_json_impl(
            r#"[{"id":"q1","section":"PART_I","question_type":"MCQ_SINGLE"},{"id":"q2","section":"PART_III","question_type":"SHORT_ANSWER"}]"#,
            r#"{"mcq":{"q1":2},"tf":{},"short":{"q2":"4.5"},"essayText":{},"essayMedia":{}}"#,
            r#"{"q2":true}"#,
            "[]",
            true,
        ))
        .unwrap();
        assert_eq!(sheet["answeredCount"], 2);
        assert_eq!(sheet["groups"][0]["items"][0]["letter"], "C");
        assert_eq!(sheet["groups"][1]["items"][0]["shortVal"], "4,5");

        let even: Value = serde_json::from_str(&exam_section_scoring_mutate_json_impl(
            "even_ten_preset",
            r#"{"config":{},"sectionCounts":{"PART_I":12,"PART_II":4,"PART_III":4,"PART_IV":0}}"#,
        ))
        .unwrap();
        let sum = even["section_totals_milli"]["PART_I"].as_i64().unwrap()
            + even["section_totals_milli"]["PART_II"].as_i64().unwrap()
            + even["section_totals_milli"]["PART_III"].as_i64().unwrap();
        assert_eq!(sum, 10_000);

        assert_eq!(escape_html_wasm_impl("<a&'\"b>"), "&lt;a&amp;&#39;&quot;b&gt;");

        let emblem = shop_3d_emblem_svg_wasm_impl("item_1", "#6366f1", "#ec4899", "#06b6d4");
        assert!(emblem.starts_with("<svg") && emblem.ends_with("</svg>"));
        assert!(!emblem.contains("Canvas 2D") && !emblem.contains("Mô hình 3D"));

        let lbl: Value = serde_json::from_str(&shop_taxonomy_op_json_impl(
            "engine_label_vi",
            "webgl2",
        ))
        .unwrap();
        assert_eq!(lbl["value"], "Ánh sáng đa tầng");

        let route: Value = serde_json::from_str(&local_ai_hardware_and_route_json_impl(
            "resolve_route",
            r#"{"task":"ocr_fix","tier":"light","mode":"auto","is_online":true,"has_offline_pack":false}"#,
        ))
        .unwrap();
        assert_eq!(route["route"], "tier2_cloud_sse");
    }
}
