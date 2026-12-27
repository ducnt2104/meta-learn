//! Wave 4 Exam Runtime, Mistake Notebook, Spreadsheet Export/Ingest & Shop/Wallet Normalizer.
//!
//! Moves deterministic exam payload building, GDPT 2018 Mẫu A50 practice/retry grading,
//! SSE delta parsing, formula-safe CSV/multi-sheet export row generation, CSV/JSON exam ingest,
//! and wallet/shop route normalization from TypeScript into Rust WASM.

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap, HashSet};

fn fin(v: f64, fallback: f64) -> f64 {
    if v.is_finite() { v } else { fallback }
}

fn r1(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 10.0).round() / 10.0
}

fn r2(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 100.0).round() / 100.0
}

fn option_letter(idx: usize) -> String {
    if idx < 26 {
        ((b'A' + idx as u8) as char).to_string()
    } else {
        format!("{}", idx + 1)
    }
}

// ============================================================================
// 1. Exam Room Answer Payload Builder, Practice Grader & Review Filters
// ============================================================================

#[derive(Debug, Default, Deserialize)]
struct AnswerStateInput {
    #[serde(default)]
    mcq: HashMap<String, Option<i64>>,
    #[serde(default)]
    tf: HashMap<String, HashMap<String, bool>>,
    #[serde(default)]
    short: HashMap<String, String>,
    #[serde(default, rename = "essayText")]
    essay_text: HashMap<String, String>,
    #[serde(default, rename = "essayMedia")]
    essay_media: HashMap<String, Vec<Value>>,
}

/// Builds the canonical submission payload array for all 4 GDPT 2018 Mẫu A50 question types.
pub fn exam_build_answer_payload_json_impl(answer_state_json: &str, questions_json: &str) -> String {
    let state: AnswerStateInput = serde_json::from_str(answer_state_json).unwrap_or_default();
    let questions: Vec<Value> = serde_json::from_str(questions_json).unwrap_or_default();
    let mut out: Vec<Value> = Vec::with_capacity(questions.len());

    for q in &questions {
        let qid = q.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        let qt = q
            .get("question_type")
            .and_then(Value::as_str)
            .unwrap_or("MCQ_SINGLE");
        match qt {
            "MCQ_SINGLE" => {
                let sel = state.mcq.get(&qid).and_then(|v| *v);
                out.push(json!({
                    "question_id": qid,
                    "selected_index": sel,
                }));
            }
            "TRUE_FALSE_GROUP" => {
                let tf_map = state.tf.get(&qid).cloned().unwrap_or_default();
                out.push(json!({
                    "question_id": qid,
                    "selected_index": Value::Null,
                    "tf_answers": tf_map,
                }));
            }
            "SHORT_ANSWER" => {
                let txt = state.short.get(&qid).cloned().unwrap_or_default();
                out.push(json!({
                    "question_id": qid,
                    "selected_index": Value::Null,
                    "short_answer": txt,
                }));
            }
            _ => {
                let txt = state.essay_text.get(&qid).cloned().unwrap_or_default();
                let media_ids: Vec<String> = state
                    .essay_media
                    .get(&qid)
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|m| m.get("id").and_then(Value::as_str).map(String::from))
                            .collect()
                    })
                    .unwrap_or_default();
                out.push(json!({
                    "question_id": qid,
                    "selected_index": Value::Null,
                    "essay_text": txt,
                    "essay_media_ids": media_ids,
                }));
            }
        }
    }
    serde_json::to_string(&out).unwrap_or_else(|_| "[]".into())
}

fn normalize_short_text(raw: &str) -> String {
    raw.trim()
        .to_lowercase()
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| if c == ',' { '.' } else { c })
        .collect()
}

fn match_short_answer(user_raw: &str, accepted: &[String], tolerance: f64) -> bool {
    let norm_u = normalize_short_text(user_raw);
    if norm_u.is_empty() {
        return false;
    }
    let user_num = norm_u.parse::<f64>().ok().filter(|n| n.is_finite());
    let tol = if tolerance.is_finite() && tolerance >= 0.0 {
        tolerance
    } else {
        0.0
    };
    for acc in accepted {
        let norm_a = normalize_short_text(acc);
        if norm_a.is_empty() {
            continue;
        }
        if norm_u == norm_a {
            return true;
        }
        if let (Some(u), Some(a)) = (user_num, norm_a.parse::<f64>().ok().filter(|n| n.is_finite())) {
            if (u - a).abs() <= tol.max(1e-6) {
                return true;
            }
        }
    }
    false
}

/// Evaluates a single practice-mode question immediately using official GDPT 2018 centi-point rules.
pub fn exam_evaluate_practice_question_json_impl(question_json: &str, answer_state_json: &str) -> String {
    let Ok(q) = serde_json::from_str::<Value>(question_json) else {
        return json!({ "is_correct": false, "awarded_points_centi": 0, "max_points_centi": 0 }).to_string();
    };
    let state: AnswerStateInput = serde_json::from_str(answer_state_json).unwrap_or_default();
    let qid = q.get("id").and_then(Value::as_str).unwrap_or("");
    let qt = q
        .get("question_type")
        .and_then(Value::as_str)
        .unwrap_or("MCQ_SINGLE");
    let explanation = q
        .get("explanation")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let default_max = match qt {
        "TRUE_FALSE_GROUP" => 100i64,
        "SHORT_ANSWER" => 50,
        "ESSAY" => 100,
        _ => 25,
    };
    let max_centi = q
        .get("points_centi")
        .and_then(Value::as_i64)
        .filter(|&v| v > 0)
        .unwrap_or(default_max);

    match qt {
        "MCQ_SINGLE" => {
            let correct_idx = q.get("correct_index").and_then(Value::as_i64).unwrap_or(-1);
            let sel = state.mcq.get(qid).and_then(|v| *v);
            let is_correct = sel == Some(correct_idx) && correct_idx >= 0;
            json!({
                "is_correct": is_correct,
                "awarded_points_centi": if is_correct { max_centi } else { 0 },
                "max_points_centi": max_centi,
                "explanation": explanation,
            })
            .to_string()
        }
        "TRUE_FALSE_GROUP" => {
            let items = q
                .get("true_false_items")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let student_map = state.tf.get(qid).cloned().unwrap_or_default();
            let mut matched = 0usize;
            for (idx, it) in items.iter().enumerate() {
                let letter = ((b'a' + idx as u8) as char).to_string();
                let id_key = it.get("id").and_then(Value::as_str).unwrap_or(&letter);
                let expected = it.get("is_true").and_then(Value::as_bool);
                let got = student_map
                    .get(id_key)
                    .or_else(|| student_map.get(&letter))
                    .copied();
                if expected.is_some() && got == expected {
                    matched += 1;
                }
            }
            let ratio = match matched {
                0 => 0.0,
                1 => 0.10,
                2 => 0.25,
                3 => 0.50,
                _ => 1.0,
            };
            let awarded = ((max_centi as f64) * ratio).round() as i64;
            let is_correct = !items.is_empty() && matched == items.len();
            json!({
                "is_correct": is_correct,
                "matched_statements": matched,
                "total_statements": items.len(),
                "awarded_points_centi": awarded,
                "max_points_centi": max_centi,
                "explanation": explanation,
            })
            .to_string()
        }
        "SHORT_ANSWER" => {
            let accepted: Vec<String> = q
                .get("accepted_answers")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .map(String::from)
                        .collect()
                })
                .unwrap_or_default();
            let tol = q
                .get("numeric_tolerance")
                .and_then(Value::as_f64)
                .unwrap_or(0.0);
            let user_txt = state.short.get(qid).map(String::as_str).unwrap_or("");
            let is_correct = match_short_answer(user_txt, &accepted, tol);
            json!({
                "is_correct": is_correct,
                "awarded_points_centi": if is_correct { max_centi } else { 0 },
                "max_points_centi": max_centi,
                "explanation": explanation,
            })
            .to_string()
        }
        _ => json!({
            "is_correct": false,
            "awarded_points_centi": 0,
            "max_points_centi": max_centi,
            "explanation": explanation,
            "needs_manual_review": true,
        })
        .to_string(),
    }
}

/// Checks whether a submission result authorizes full question-by-question review.
pub fn exam_can_view_full_review_wasm_impl(result_json: &str) -> bool {
    let Ok(v) = serde_json::from_str::<Value>(result_json) else {
        return false;
    };
    let access = v
        .get("review_access")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_ascii_uppercase();
    if matches!(access.as_str(), "DISABLED" | "SCORE_ONLY" | "AFTER_DEADLINE") {
        return false;
    }
    if matches!(
        access.as_str(),
        "FULL" | "IMMEDIATE_FULL" | "SCORE_AND_ANSWERS" | "FULL_REVIEW"
    ) {
        return true;
    }
    let policy = v
        .get("review_policy")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_ascii_uppercase();
    if matches!(policy.as_str(), "IMMEDIATE_FULL" | "FULL") {
        return true;
    }
    v.get("show_result_immediately")
        .and_then(Value::as_bool)
        .unwrap_or(false)
}

/// Extracts incremental text chunk / full markdown / done flag from an SSE data line.
pub fn exam_extract_sse_delta_json_impl(raw_line: &str) -> String {
    let trimmed = raw_line.trim();
    if trimmed.is_empty() {
        return json!({ "chunk": "", "done": false }).to_string();
    }
    if trimmed == "[DONE]" {
        return json!({ "chunk": "", "done": true }).to_string();
    }
    match serde_json::from_str::<Value>(trimmed) {
        Ok(Value::Object(obj)) => {
            for key in ["delta", "chunk", "token", "text"] {
                if let Some(s) = obj.get(key).and_then(Value::as_str) {
                    return json!({ "chunk": s }).to_string();
                }
            }
            for key in ["explanation_markdown", "explanation"] {
                if let Some(s) = obj.get(key).and_then(Value::as_str) {
                    return json!({ "chunk": "", "full": s }).to_string();
                }
            }
            if obj.get("done").and_then(Value::as_bool) == Some(true) {
                return json!({ "chunk": "", "done": true }).to_string();
            }
            json!({ "chunk": "" }).to_string()
        }
        _ => json!({ "chunk": raw_line }).to_string(),
    }
}

/// Filters post-exam review question details by `"all" | "wrong" | "correct"`.
pub fn exam_filter_review_items_json_impl(details_json: &str, filter: &str) -> String {
    let list: Vec<Value> = serde_json::from_str(details_json).unwrap_or_default();
    let f = filter.trim().to_ascii_lowercase();
    let out: Vec<Value> = list
        .into_iter()
        .filter(|d| {
            let correct = d.get("is_correct").and_then(Value::as_bool).unwrap_or(false);
            match f.as_str() {
                "wrong" => !correct,
                "correct" => correct,
                _ => true,
            }
        })
        .collect();
    serde_json::to_string(&out).unwrap_or_else(|_| "[]".into())
}

// ============================================================================
// 2. Mistake Notebook Hydrator, Legacy TF Parser & Inline Retry Grader
// ============================================================================

fn parse_legacy_tf_from_summary(raw: &str) -> HashMap<String, bool> {
    let mut map = HashMap::new();
    let lower = raw.to_lowercase();
    let tokens: Vec<&str> = lower.split(|c: char| matches!(c, '•' | ';' | '\n' | ',')).collect();
    for seg in tokens {
        let s = seg.trim();
        let bytes = s.as_bytes();
        if bytes.len() >= 3 && (b'a'..=b'd').contains(&bytes[0]) {
            let letter = (bytes[0] as char).to_string();
            let rest = s[1..].trim_start_matches(|c: char| matches!(c, ')' | '.' | ':' | ' '));
            if rest.starts_with("đúng") || rest.starts_with("true") || rest == "đ" {
                map.insert(letter, true);
            } else if rest.starts_with("sai") || rest.starts_with("false") || rest == "s" {
                map.insert(letter, false);
            }
        }
    }
    map
}

fn infer_mcq_idx(entry: &Value) -> Option<usize> {
    if let Some(idx) = entry
        .get("student_selected_index")
        .and_then(Value::as_i64)
        .filter(|&n| n >= 0)
    {
        return Some(idx as usize);
    }
    let raw = entry
        .get("user_wrong_answer_display")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .or_else(|| entry.get("last_user_answer_summary").and_then(Value::as_str))
        .unwrap_or("")
        .trim();
    let mut chars = raw.chars();
    let first = chars.next()?.to_ascii_uppercase();
    if ('A'..='H').contains(&first) {
        let sep = chars.next();
        if sep.is_none() || matches!(sep, Some('.' | ')' | ' ')) {
            return Some((first as u8 - b'A') as usize);
        }
    }
    None
}

fn build_tf_comparisons_val(entry: &Value) -> Vec<Value> {
    if let Some(arr) = entry.get("tf_comparisons").and_then(Value::as_array) {
        if !arr.is_empty() {
            return arr
                .iter()
                .enumerate()
                .map(|(idx, row)| {
                    let letter = ((b'a' + idx as u8) as char).to_string();
                    let label = row
                        .get("label")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .unwrap_or(&letter)
                        .to_string();
                    let id = row
                        .get("id")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .unwrap_or(&label)
                        .to_string();
                    let s_ans = row.get("student_answer").and_then(Value::as_bool);
                    let c_ans = row.get("correct_answer").and_then(Value::as_bool);
                    let is_ok = row
                        .get("is_correct")
                        .and_then(Value::as_bool)
                        .unwrap_or_else(|| s_ans.is_some() && s_ans == c_ans);
                    let mut m = row.as_object().cloned().unwrap_or_default();
                    m.insert("id".into(), json!(id));
                    m.insert("label".into(), json!(label));
                    m.insert("is_correct".into(), json!(is_ok));
                    Value::Object(m)
                })
                .collect();
        }
    }

    let raw_items = entry
        .get("question_snapshot")
        .and_then(|s| s.get("true_false_items"))
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if raw_items.is_empty() {
        return Vec::new();
    }

    let ordered: Vec<Value> = if let Some(order) = entry.get("tf_sub_item_order").and_then(Value::as_array) {
        if order.len() == raw_items.len() {
            order
                .iter()
                .filter_map(|v| v.as_u64().and_then(|i| raw_items.get(i as usize).cloned()))
                .collect()
        } else {
            raw_items
        }
    } else {
        raw_items
    };

    let student_map = entry
        .get("student_tf_answers")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let correct_map = entry
        .get("tf_correct_map")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let summary_str = entry
        .get("user_wrong_answer_display")
        .and_then(Value::as_str)
        .or_else(|| entry.get("last_user_answer_summary").and_then(Value::as_str))
        .unwrap_or("");
    let fallback_map = parse_legacy_tf_from_summary(summary_str);

    ordered
        .iter()
        .enumerate()
        .map(|(idx, item)| {
            let letter = ((b'a' + idx as u8) as char).to_string();
            let id_key = item
                .get("id")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or(&letter)
                .to_string();
            let s_val = student_map
                .get(&id_key)
                .and_then(Value::as_bool)
                .or_else(|| student_map.get(&letter).and_then(Value::as_bool))
                .or_else(|| fallback_map.get(&letter).copied());
            let c_val = correct_map
                .get(&id_key)
                .and_then(Value::as_bool)
                .or_else(|| correct_map.get(&letter).and_then(Value::as_bool))
                .or_else(|| item.get("is_true").and_then(Value::as_bool));
            let is_ok = s_val.is_some() && s_val == c_val;
            json!({
                "id": id_key,
                "label": letter,
                "content": item.get("content").and_then(Value::as_str).unwrap_or(""),
                "student_answer": s_val,
                "correct_answer": c_val,
                "is_correct": is_ok,
            })
        })
        .collect()
}

/// Hydrates a Mistake Notebook entry into clean display fields, TF comparisons, and due status.
pub fn mistake_hydrate_card_json_impl(entry_json: &str, now_ms: f64) -> String {
    let Ok(entry) = serde_json::from_str::<Value>(entry_json) else {
        return json!({
            "question_text": "Nội dung câu hỏi đang được đồng bộ lại.",
            "options": [],
            "image_url": Value::Null,
            "explanation": "",
            "inferred_mcq_index": Value::Null,
            "tf_comparisons": [],
            "correct_answer": "—",
            "wrong_answer": "Chưa trả lời",
            "is_due_now": false,
        })
        .to_string();
    };

    let snap = entry.get("question_snapshot");
    let question_text = snap
        .and_then(|s| s.get("content"))
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("Nội dung câu hỏi đang được đồng bộ lại.");

    let options: Vec<String> = entry
        .get("options_snapshot")
        .and_then(Value::as_array)
        .filter(|a| !a.is_empty())
        .or_else(|| snap.and_then(|s| s.get("options")).and_then(Value::as_array))
        .map(|arr| {
            arr.iter()
                .map(|v| v.as_str().unwrap_or("").to_string())
                .collect()
        })
        .unwrap_or_default();

    let image_url = entry
        .get("question_image_url")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .or_else(|| {
            snap.and_then(|s| s.get("image_url"))
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
        });

    let explanation = entry
        .get("explanation_snapshot")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .or_else(|| snap.and_then(|s| s.get("explanation")).and_then(Value::as_str))
        .unwrap_or("");

    let correct_answer = if let Some(s) = entry
        .get("correct_answer_display")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
    {
        s.to_string()
    } else if let Some(sn) = snap {
        if let Some(ci) = sn.get("correct_index").and_then(Value::as_u64) {
            if let Some(opt) = options.get(ci as usize) {
                format!("{}. {}", option_letter(ci as usize), opt)
            } else {
                "—".to_string()
            }
        } else if let Some(acc) = sn.get("accepted_answers").and_then(Value::as_array) {
            let joined: Vec<&str> = acc.iter().filter_map(Value::as_str).collect();
            if joined.is_empty() { "—".into() } else { joined.join(" / ") }
        } else if let Some(tfs) = sn.get("true_false_items").and_then(Value::as_array) {
            tfs.iter()
                .enumerate()
                .map(|(i, it)| {
                    let lbl = (b'a' + i as u8) as char;
                    let ok = it.get("is_true").and_then(Value::as_bool).unwrap_or(false);
                    format!("{lbl}) {}", if ok { "Đúng" } else { "Sai" })
                })
                .collect::<Vec<_>>()
                .join(" • ")
        } else {
            sn.get("sample_answer")
                .and_then(Value::as_str)
                .unwrap_or("—")
                .to_string()
        }
    } else {
        "—".to_string()
    };

    let wrong_answer = entry
        .get("student_short_answer")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            entry
                .get("student_essay_text")
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
        })
        .or_else(|| {
            entry
                .get("user_wrong_answer_display")
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
        })
        .or_else(|| entry.get("last_user_answer_summary").and_then(Value::as_str))
        .unwrap_or("Chưa trả lời");

    let mastered = entry.get("mastered").and_then(Value::as_bool).unwrap_or(false);
    let next_rev = entry
        .get("next_review_at_ms")
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let is_due_now = !mastered && (next_rev <= 0.0 || next_rev <= fin(now_ms, 0.0));

    json!({
        "question_text": question_text,
        "options": options,
        "image_url": image_url,
        "explanation": explanation,
        "inferred_mcq_index": infer_mcq_idx(&entry),
        "tf_comparisons": build_tf_comparisons_val(&entry),
        "correct_answer": correct_answer,
        "wrong_answer": wrong_answer,
        "is_due_now": is_due_now,
    })
    .to_string()
}

/// Grades an inline retry attempt inside Mistake Notebook.
pub fn mistake_grade_retry_json_impl(entry_json: &str, draft_json: &str) -> String {
    let Ok(entry) = serde_json::from_str::<Value>(entry_json) else {
        return json!({ "is_correct": false, "score_summary": "Dữ liệu không hợp lệ." }).to_string();
    };
    let Ok(draft) = serde_json::from_str::<Value>(draft_json) else {
        return json!({ "is_correct": false, "score_summary": "Chưa có câu trả lời." }).to_string();
    };
    let snap = entry.get("question_snapshot").cloned().unwrap_or(Value::Null);
    let qt = snap
        .get("question_type")
        .and_then(Value::as_str)
        .or_else(|| entry.get("question_type").and_then(Value::as_str))
        .unwrap_or("MCQ_SINGLE");

    match qt {
        "MCQ_SINGLE" => {
            let correct_idx = snap.get("correct_index").and_then(Value::as_i64).unwrap_or(-1);
            let sel = draft.get("mcqIndex").and_then(Value::as_i64);
            let ok = sel == Some(correct_idx) && correct_idx >= 0;
            json!({
                "is_correct": ok,
                "score_summary": if ok {
                    "Chính xác! Bạn đã khắc phục được câu hỏi này."
                } else {
                    "Chưa chính xác. Xem lại lời giải và đáp án đúng bên dưới nhé."
                }
            })
            .to_string()
        }
        "TRUE_FALSE_GROUP" => {
            let comps = build_tf_comparisons_val(&entry);
            let tf_draft = draft
                .get("tfAnswers")
                .and_then(Value::as_object)
                .cloned()
                .unwrap_or_default();
            let mut matched = 0usize;
            for c in &comps {
                let id_k = c.get("id").and_then(Value::as_str).unwrap_or("");
                let lbl = c.get("label").and_then(Value::as_str).unwrap_or("");
                let expected = c.get("correct_answer").and_then(Value::as_bool);
                let got = tf_draft
                    .get(id_k)
                    .and_then(Value::as_bool)
                    .or_else(|| tf_draft.get(lbl).and_then(Value::as_bool));
                if expected.is_some() && got == expected {
                    matched += 1;
                }
            }
            let total = comps.len();
            let ok = total > 0 && matched == total;
            json!({
                "is_correct": ok,
                "matched_count": matched,
                "total_count": total,
                "score_summary": format!("Đúng {matched}/{total} mệnh đề Đúng/Sai.")
            })
            .to_string()
        }
        "SHORT_ANSWER" => {
            let accepted: Vec<String> = snap
                .get("accepted_answers")
                .and_then(Value::as_array)
                .map(|arr| arr.iter().filter_map(Value::as_str).map(String::from).collect())
                .unwrap_or_default();
            let tol = snap.get("numeric_tolerance").and_then(Value::as_f64).unwrap_or(0.0);
            let text = draft.get("shortText").and_then(Value::as_str).unwrap_or("");
            let ok = match_short_answer(text, &accepted, tol);
            json!({
                "is_correct": ok,
                "score_summary": if ok {
                    "Chính xác! Đáp số khớp hoàn toàn."
                } else {
                    "Đáp số chưa trùng khớp. Hãy kiểm tra lại bước tính."
                }
            })
            .to_string()
        }
        _ => json!({
            "is_correct": Value::Null,
            "score_summary": "Đã ghi nhận bài làm tự luận — hãy đối chiếu với đáp án mẫu."
        })
        .to_string(),
    }
}

// ============================================================================
// 3. Formula-Safe Spreadsheet/CSV Exporter & Tabular/JSON Exam Ingest
// ============================================================================

/// Neutralizes Excel/Calc formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
pub fn export_sanitize_cell_wasm_impl(raw: &str) -> String {
    if raw.starts_with(|c: char| matches!(c, '=' | '+' | '-' | '@' | '\t' | '\r')) {
        format!("'{raw}")
    } else {
        raw.to_string()
    }
}

fn csv_escape(raw: &str) -> String {
    let safe = export_sanitize_cell_wasm_impl(raw);
    if safe.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", safe.replace('"', "\"\""))
    } else {
        safe
    }
}

fn val_to_str(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Bool(b)) => b.to_string(),
        Some(other) => other.to_string(),
    }
}

/// Generates a full UTF-8 BOM RFC-4180 CSV leaderboard string from ExamAnalytics JSON.
pub fn export_analytics_csv_wasm_impl(analytics_json: &str) -> String {
    let v: Value = serde_json::from_str(analytics_json).unwrap_or(Value::Null);
    let mut lines: Vec<String> = Vec::new();
    let headers = [
        "Hạng",
        "Họ tên",
        "Lớp",
        "Điểm ưu tiên",
        "Cao nhất",
        "Đầu tiên",
        "Gần nhất",
        "Thời gian (giây)",
        "Số lần chuyển tab",
        "Thời gian nộp",
    ];
    lines.push(headers.iter().map(|h| csv_escape(h)).collect::<Vec<_>>().join(","));

    if let Some(lb) = v.get("leaderboard").and_then(Value::as_array) {
        for row in lb {
            let score = row.get("score").and_then(Value::as_f64).unwrap_or(0.0);
            let cols = [
                val_to_str(row.get("rank")),
                val_to_str(row.get("name")),
                val_to_str(row.get("class_name")),
                format!("{}", r2(score)),
                format!("{}", r2(row.get("highest_score").and_then(Value::as_f64).unwrap_or(score))),
                format!("{}", r2(row.get("first_score").and_then(Value::as_f64).unwrap_or(score))),
                format!("{}", r2(row.get("latest_score").and_then(Value::as_f64).unwrap_or(score))),
                val_to_str(row.get("time_spent_seconds")),
                val_to_str(row.get("tab_switch_count")),
                val_to_str(row.get("submitted_at")),
            ];
            lines.push(cols.iter().map(|c| csv_escape(c)).collect::<Vec<_>>().join(","));
        }
    }
    format!("\u{FEFF}{}", lines.join("\r\n"))
}

fn build_gradebook_stats_obj(scores: &[f64]) -> (Value, Vec<Value>, Vec<Value>) {
    let stats_json = crate::export_gradebook_stats_json(&serde_json::to_string(scores).unwrap_or_else(|_| "[]".into()));
    let stats: Value = serde_json::from_str(&stats_json).unwrap_or(Value::Null);
    let summary = vec![
        json!({ "Chỉ số": "Sĩ số / Tổng bài có điểm", "Giá trị": stats["totalCount"] }),
        json!({ "Chỉ số": "Điểm trung bình", "Giá trị": stats["average"] }),
        json!({ "Chỉ số": "Trung vị", "Giá trị": stats["median"] }),
        json!({ "Chỉ số": "Điểm cao nhất", "Giá trị": stats["max"] }),
        json!({ "Chỉ số": "Điểm thấp nhất", "Giá trị": stats["min"] }),
        json!({ "Chỉ số": "Số lượng Đạt (>= 5.0)", "Giá trị": stats["passCount"] }),
        json!({ "Chỉ số": "Tỷ lệ Đạt (>= 5.0) (%)", "Giá trị": format!("{}%", stats["passRatePct"]) }),
        json!({ "Chỉ số": "Số lượng Giỏi (>= 8.0)", "Giá trị": stats["excellentCount"] }),
        json!({ "Chỉ số": "Tỷ lệ Giỏi (>= 8.0) (%)", "Giá trị": format!("{}%", stats["excellentRatePct"]) }),
    ];
    let dist: Vec<Value> = stats
        .get("distribution")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .map(|b| {
                    json!({
                        "Khoảng điểm": b["range"],
                        "Số lượng": b["count"],
                        "Tỷ lệ (%)": format!("{}%", b["percentage"]),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    (stats, summary, dist)
}

/// Builds sanitized multi-sheet JSON tables for Exam Analytics `.xlsx` export.
pub fn export_analytics_sheets_json_impl(analytics_json: &str) -> String {
    let v: Value = serde_json::from_str(analytics_json).unwrap_or(Value::Null);
    let mut detail_rows: Vec<Value> = Vec::new();
    let mut scores: Vec<f64> = Vec::new();

    if let Some(lb) = v.get("leaderboard").and_then(Value::as_array) {
        for row in lb {
            let sc = row.get("score").and_then(Value::as_f64).unwrap_or(0.0);
            if sc.is_finite() {
                scores.push(sc);
            }
            detail_rows.push(json!({
                "Hạng": row.get("rank").and_then(Value::as_i64).unwrap_or(0),
                "Họ tên": export_sanitize_cell_wasm_impl(&val_to_str(row.get("name"))),
                "Lớp": export_sanitize_cell_wasm_impl(&val_to_str(row.get("class_name"))),
                "Điểm ưu tiên": r2(sc),
                "Cao nhất": r2(row.get("highest_score").and_then(Value::as_f64).unwrap_or(sc)),
                "Đầu tiên": r2(row.get("first_score").and_then(Value::as_f64).unwrap_or(sc)),
                "Gần nhất": r2(row.get("latest_score").and_then(Value::as_f64).unwrap_or(sc)),
                "Thời gian (giây)": row.get("time_spent_seconds").and_then(Value::as_i64).unwrap_or(0),
                "Chuyển tab": row.get("tab_switch_count").and_then(Value::as_i64).unwrap_or(0),
                "Nộp lúc": export_sanitize_cell_wasm_impl(&val_to_str(row.get("submitted_at"))),
            }));
        }
    }

    let (_, mut summary_rows, dist_rows) = build_gradebook_stats_obj(&scores);
    summary_rows.insert(
        0,
        json!({
            "Chỉ số": "Tổng bài nộp",
            "Giá trị": v.get("total_submissions").and_then(Value::as_i64).unwrap_or(detail_rows.len() as i64),
        }),
    );

    let item_rows: Vec<Value> = v
        .get("item_analysis")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .enumerate()
                .map(|(idx, item)| {
                    let wrong_idx = item.get("most_common_wrong_index").and_then(Value::as_u64);
                    let rate = item.get("correct_rate").and_then(Value::as_f64).unwrap_or(0.0);
                    json!({
                        "Câu": idx + 1,
                        "Nội dung": export_sanitize_cell_wasm_impl(&val_to_str(item.get("content"))),
                        "Số đúng": item.get("correct_count").and_then(Value::as_i64).unwrap_or(0),
                        "Tổng làm": item.get("attempt_count").and_then(Value::as_i64).unwrap_or(0),
                        "Tỉ lệ đúng (%)": r1(rate * 100.0),
                        "Phương án sai phổ biến": wrong_idx.map(|i| option_letter(i as usize)).unwrap_or_else(|| "—".into()),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    json!({
        "detail_rows": detail_rows,
        "summary_rows": summary_rows,
        "distribution_rows": dist_rows,
        "item_rows": item_rows,
    })
    .to_string()
}

/// Builds sanitized multi-sheet JSON tables for Classroom Gradebook `.xlsx` export.
pub fn export_gradebook_sheets_json_impl(req_json: &str) -> String {
    let v: Value = serde_json::from_str(req_json).unwrap_or(Value::Null);
    let detail_rows: Vec<Value> = v
        .get("detailRows")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .map(|row| {
                    let mut out = Map::new();
                    if let Some(obj) = row.as_object() {
                        for (k, val) in obj {
                            if val.is_number() {
                                out.insert(k.clone(), val.clone());
                            } else {
                                out.insert(k.clone(), json!(export_sanitize_cell_wasm_impl(&val_to_str(Some(val)))));
                            }
                        }
                    }
                    Value::Object(out)
                })
                .collect()
        })
        .unwrap_or_default();

    let scores: Vec<f64> = v
        .get("studentAverageScores")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().filter_map(Value::as_f64).filter(|n| n.is_finite()).collect())
        .unwrap_or_default();

    let (_, mut summary_rows, dist_rows) = build_gradebook_stats_obj(&scores);
    summary_rows.insert(
        0,
        json!({
            "Chỉ số": "Tổng sĩ số lớp",
            "Giá trị": v.get("totalStudents").and_then(Value::as_i64).unwrap_or(0),
        }),
    );
    if let Some(cls) = v.get("className").and_then(Value::as_str).filter(|s| !s.is_empty()) {
        summary_rows.insert(
            0,
            json!({
                "Chỉ số": "Lớp học",
                "Giá trị": export_sanitize_cell_wasm_impl(cls),
            }),
        );
    }

    json!({
        "detail_rows": detail_rows,
        "summary_rows": summary_rows,
        "distribution_rows": dist_rows,
    })
    .to_string()
}

/// Converts JSON rows from a spreadsheet into formatted exam text ready for `parse_exam_ast`.
pub fn ingest_tabular_rows_json_impl(rows_json: &str, sheet_name: &str) -> String {
    let rows: Vec<Map<String, Value>> = serde_json::from_str(rows_json).unwrap_or_default();
    let mut lines: Vec<String> = Vec::new();
    let mut q_idx = 0usize;

    let pick_col = |row: &Map<String, Value>, keys: &[&str]| -> String {
        for (k, val) in row {
            let kl = k.trim().to_lowercase();
            for &want in keys {
                if kl == want || kl.contains(want) {
                    let s = val_to_str(Some(val)).trim().to_string();
                    if !s.is_empty() {
                        return s;
                    }
                }
            }
        }
        String::new()
    };

    for row in &rows {
        let content = pick_col(row, &["câu hỏi", "cau hoi", "nội dung", "noi dung", "question", "stem"]);
        if content.is_empty() {
            continue;
        }
        q_idx += 1;
        lines.push(format!("Câu {q_idx}: {content}"));
        let ans = pick_col(row, &["đáp án", "dap an", "correct", "answer"]).to_ascii_uppercase();
        for (idx, keys) in [
            (0usize, ["a", "option a", "phương án a", "dap an a"].as_slice()),
            (1, ["b", "option b", "phương án b", "dap an b"].as_slice()),
            (2, ["c", "option c", "phương án c", "dap an c"].as_slice()),
            (3, ["d", "option d", "phương án d", "dap an d"].as_slice()),
        ] {
            let opt = pick_col(row, keys);
            if !opt.is_empty() {
                let letter = option_letter(idx);
                let star = if ans == letter || ans.starts_with(&format!("{letter}.")) { "*" } else { "" };
                lines.push(format!("{star}{letter}. {opt}"));
            }
        }
        let expl = pick_col(row, &["giải thích", "giai thich", "lời giải", "explanation"]);
        if !expl.is_empty() {
            lines.push(format!("Lời giải: {expl}"));
        }
        lines.push(String::new());
    }

    json!({
        "sheet_name": sheet_name,
        "question_count": q_idx,
        "text": lines.join("\n").trim(),
    })
    .to_string()
}

// ============================================================================
// 4. Full Wallet & Shop Tab Params Normalizers
// ============================================================================

#[derive(Debug, Serialize)]
struct ResolvedShopTab {
    #[serde(rename = "mainTab")]
    main_tab: &'static str,
    #[serde(rename = "subChip")]
    sub_chip: String,
    #[serde(rename = "openExtras")]
    open_extras: Option<&'static str>,
}

/// Resolves `/shop?tab=...&mega=...` query params cleanly into the unified 4-tab layout.
pub fn shop_resolve_tab_params_json_impl(raw_tab: &str, raw_mega: &str) -> String {
    let t = raw_tab.trim().to_ascii_lowercase();
    let m = raw_mega.trim().to_ascii_lowercase();

    let res = if matches!(t.as_str(), "mystery" | "utilities" | "giftcode") {
        let extra = match t.as_str() {
            "utilities" => "utilities",
            "giftcode" => "giftcode",
            _ => "mystery",
        };
        ResolvedShopTab { main_tab: "exam_room", sub_chip: "all".into(), open_extras: Some(extra) }
    } else if m == "treasures_utils" {
        ResolvedShopTab { main_tab: "exam_room", sub_chip: "all".into(), open_extras: Some("mystery") }
    } else if matches!(
        t.as_str(),
        "mld_vault" | "mld_vault_exclusive" | "upgrade_stones" | "study_perks"
    ) || m == "mld_vault" {
        ResolvedShopTab {
            main_tab: "mld_vault",
            sub_chip: if t == "mld_vault" || t.is_empty() { "all".into() } else { t },
            open_extras: None,
        }
    } else if t == "profile_prestige" {
        ResolvedShopTab { main_tab: "profile_prestige", sub_chip: "all".into(), open_extras: None }
    } else if t == "vip_fx_themes" {
        ResolvedShopTab { main_tab: "vip_fx_themes", sub_chip: "all".into(), open_extras: None }
    } else if t == "audio_bgm" {
        ResolvedShopTab { main_tab: "audio_bgm", sub_chip: "all".into(), open_extras: None }
    } else if matches!(
        t.as_str(),
        "exam_room" | "exam_theme" | "answer_effect" | "transition_effect" | "timer_skin" | "timer_style" | "celebration_effect"
    ) {
        let sub = if t == "exam_room" {
            "all".to_string()
        } else if t == "timer_style" {
            "timer_skin".to_string()
        } else {
            t
        };
        ResolvedShopTab { main_tab: "exam_room", sub_chip: sub, open_extras: None }
    } else if matches!(t.as_str(), "inventory" | "owned" | "presets") {
        ResolvedShopTab { main_tab: "inventory", sub_chip: "all".into(), open_extras: None }
    } else if matches!(
        t.as_str(),
        "profile" | "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "chat_bubbles" | "stickers"
    ) {
        ResolvedShopTab {
            main_tab: "profile",
            sub_chip: if t == "profile" { "all".into() } else { t },
            open_extras: None,
        }
    } else if matches!(m.as_str(), "profile_identity" | "social_chat") {
        ResolvedShopTab { main_tab: "profile", sub_chip: "all".into(), open_extras: None }
    } else if matches!(
        t.as_str(),
        "space_audio"
            | "themes"
            | "theme"
            | "backgrounds"
            | "animated_themes"
            | "ui_effects"
            | "cursor_trails"
            | "click_effects"
            | "task_effects"
            | "bgm_packs"
            | "sound_packs"
            | "pets"
            | "audio_studio"
    ) {
        let sub = if t == "space_audio" {
            "all".into()
        } else if t == "theme" {
            "themes".into()
        } else {
            t
        };
        ResolvedShopTab { main_tab: "space_audio", sub_chip: sub, open_extras: None }
    } else if matches!(m.as_str(), "spaces_bg" | "effects_fx" | "audio_focus") {
        ResolvedShopTab { main_tab: "space_audio", sub_chip: "all".into(), open_extras: None }
    } else {
        ResolvedShopTab { main_tab: "exam_room", sub_chip: "all".into(), open_extras: None }
    };

    serde_json::to_string(&res).unwrap_or_else(|_| r#"{"mainTab":"exam_room","subChip":"all","openExtras":null}"#.into())
}

/// Normalizes a full `UserWallet` JSON document cleanly with daily cap reset and free theme grants.
pub fn normalize_full_wallet_json_impl(
    raw_json: &str,
    default_equipped_json: &str,
    free_theme_keys_json: &str,
    now_ms: f64,
) -> String {
    let today = crate::domain_logic::wallet::utc7_date_string_impl(now_ms);
    let raw: Value = serde_json::from_str(raw_json).unwrap_or(Value::Null);
    let def_eq: Map<String, Value> = serde_json::from_str(default_equipped_json).unwrap_or_default();
    let free_keys: Vec<String> = serde_json::from_str(free_theme_keys_json).unwrap_or_default();

    let mut owned_set: HashSet<String> = free_keys.into_iter().collect();
    let mut owned_vec: Vec<String> = Vec::new();
    for k in &owned_set {
        owned_vec.push(k.clone());
    }
    if let Some(arr) = raw.get("owned_items").and_then(Value::as_array) {
        for item in arr {
            if let Some(s) = item.as_str().map(str::trim).filter(|s| !s.is_empty()) {
                if owned_set.insert(s.to_string()) {
                    owned_vec.push(s.to_string());
                }
            }
        }
    }
    owned_vec.sort();

    let eq_raw = raw.get("equipped").and_then(Value::as_object);
    let mut equipped = Map::new();
    for key in [
        "title", "badge", "ui_effect", "sound_pack", "background", "task_effect",
        "cursor_trail", "click_effect", "avatar", "avatar_frame", "theme",
        "custom_avatar_url", "banner", "chat_bubble", "pet_id", "bgm_pack", "animated_theme",
    ] {
        let val = eq_raw
            .and_then(|o| o.get(key))
            .cloned()
            .unwrap_or_else(|| def_eq.get(key).cloned().unwrap_or(Value::Null));
        equipped.insert(key.into(), val);
    }
    let stickers: Vec<Value> = eq_raw
        .and_then(|o| o.get("stickers"))
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|s| s.as_str().map(str::trim).filter(|x| !x.is_empty()).map(|x| json!(x)))
                .collect()
        })
        .unwrap_or_default();
    equipped.insert("stickers".into(), Value::Array(stickers));

    let caps_date = raw
        .get("daily_caps_date")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or(&today);
    let caps_reset = caps_date != today;

    let nonneg_i64 = |k: &str, min_v: i64, def_v: i64| -> i64 {
        raw.get(k)
            .and_then(Value::as_f64)
            .filter(|n| n.is_finite())
            .map(|n| (n.round() as i64).max(min_v))
            .unwrap_or(def_v)
    };

    let dedup_strs = |k: &str| -> Vec<String> {
        let mut seen = HashSet::new();
        let mut out = Vec::new();
        if let Some(arr) = raw.get(k).and_then(Value::as_array) {
            for v in arr {
                if let Some(s) = v.as_str().map(str::trim).filter(|x| !x.is_empty()) {
                    if seen.insert(s.to_string()) {
                        out.push(s.to_string());
                    }
                }
            }
        }
        out
    };

    let mut out = Map::new();
    if let Some(id) = raw.get("id").filter(|v| !v.is_null()) {
        out.insert("id".into(), id.clone());
    }
    if let Some(uid) = raw.get("user_id").filter(|v| !v.is_null()) {
        out.insert("user_id".into(), uid.clone());
    }
    let nonneg_i64_alias = |primary: &str, legacy: &str, min_v: i64, def_v: i64| -> i64 {
        raw.get(primary)
            .or_else(|| raw.get(legacy))
            .and_then(Value::as_f64)
            .filter(|n| n.is_finite())
            .map(|n| (n.round() as i64).max(min_v))
            .unwrap_or(def_v)
    };

    out.insert("balance".into(), json!(nonneg_i64("balance", 0, 0)));
    out.insert("total_earned".into(), json!(nonneg_i64("total_earned", 0, 0)));
    out.insert("mld_balance".into(), json!(nonneg_i64_alias("mld_balance", "mlg_balance", 0, 0)));
    out.insert("mld_total_earned".into(), json!(nonneg_i64_alias("mld_total_earned", "mlg_total_earned", 0, 0)));
    out.insert("exp".into(), json!(nonneg_i64("exp", 0, 0)));
    out.insert("daily_streak".into(), json!(nonneg_i64("daily_streak", 0, 0)));
    out.insert("last_checkin_date".into(), raw.get("last_checkin_date").cloned().unwrap_or(Value::Null));
    out.insert("owned_items".into(), json!(owned_vec));
    out.insert("equipped".into(), Value::Object(equipped));

    if let Some(ex) = raw.get("exam_equipped").and_then(Value::as_object) {
        let timer = ex
            .get("timer_skin")
            .filter(|v| !v.is_null())
            .or_else(|| ex.get("timer_style"))
            .cloned()
            .unwrap_or(Value::Null);
        out.insert(
            "exam_equipped".into(),
            json!({
                "exam_theme": ex.get("exam_theme").cloned().unwrap_or(Value::Null),
                "answer_effect": ex.get("answer_effect").cloned().unwrap_or(Value::Null),
                "transition_effect": ex.get("transition_effect").cloned().unwrap_or(Value::Null),
                "timer_skin": timer.clone(),
                "timer_style": timer,
                "celebration_effect": ex.get("celebration_effect").cloned().unwrap_or(Value::Null),
            }),
        );
    }

    let presets: Vec<Value> = raw
        .get("presets")
        .and_then(Value::as_array)
        .map(|a| a.iter().take(12).cloned().collect())
        .unwrap_or_default();
    out.insert("presets".into(), Value::Array(presets));
    out.insert("onboarding_completed_v1".into(), json!(raw.get("onboarding_completed_v1").and_then(Value::as_bool).unwrap_or(false)));
    out.insert("read_handbook_chapters".into(), json!(dedup_strs("read_handbook_chapters")));
    out.insert("claimed_milestones".into(), json!(dedup_strs("claimed_milestones")));
    out.insert("daily_caps_date".into(), json!(today));
    out.insert("daily_caps_used".into(), if caps_reset { json!({}) } else { raw.get("daily_caps_used").cloned().unwrap_or_else(|| json!({})) });
    out.insert("daily_mlc_earned".into(), json!(if caps_reset { 0 } else { nonneg_i64("daily_mlc_earned", 0, 0) }));
    out.insert("daily_target_counts".into(), if caps_reset { json!({}) } else { raw.get("daily_target_counts").cloned().unwrap_or_else(|| json!({})) });
    out.insert("cosmetic_tiers".into(), raw.get("cosmetic_tiers").cloned().unwrap_or_else(|| json!({})));
    out.insert("arena_tickets".into(), json!(nonneg_i64("arena_tickets", 0, 0)));
    out.insert("streak_freezes".into(), json!(nonneg_i64("streak_freezes", 0, 0)));
    out.insert("ai_pro_credits".into(), json!(nonneg_i64("ai_pro_credits", 0, 0)));
    out.insert("schema_version".into(), json!(nonneg_i64("schema_version", 1, 3)));
    out.insert("version".into(), json!(nonneg_i64("version", 1, 1)));
    out.insert("updated_at_ms".into(), json!(nonneg_i64("updated_at_ms", 0, fin(now_ms, 0.0).round() as i64)));
    if let Some(ca) = raw.get("created_at").filter(|v| !v.is_null()) {
        out.insert("created_at".into(), ca.clone());
    }
    if let Some(ua) = raw.get("updated_at").filter(|v| !v.is_null()) {
        out.insert("updated_at".into(), ua.clone());
    }

    Value::Object(out).to_string()
}

/// Computes aggregate summary counts across Mistake Notebook entries (total, due, mastered, by-subject).
pub fn mistake_compute_overview_json_impl(entries_json: &str, now_ms: f64) -> String {
    let entries: Vec<Value> = serde_json::from_str(entries_json).unwrap_or_default();
    let mut due_count = 0usize;
    let mut mastered_count = 0usize;
    let mut by_subject: BTreeMap<String, usize> = BTreeMap::new();
    let now = fin(now_ms, 0.0);

    for e in &entries {
        let mastered = e.get("mastered").and_then(Value::as_bool).unwrap_or(false);
        if mastered {
            mastered_count += 1;
        } else {
            let next_rev = e.get("next_review_at_ms").and_then(Value::as_f64).unwrap_or(0.0);
            if next_rev <= 0.0 || next_rev <= now {
                due_count += 1;
            }
        }
        let subj = e
            .get("subject")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Chung")
            .to_string();
        *by_subject.entry(subj).or_insert(0) += 1;
    }

    json!({
        "total": entries.len(),
        "due_today": due_count,
        "mastered_count": mastered_count,
        "subjects": by_subject,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_a50_practice_questions_accurately() {
        let tf_q = json!({
            "id": "q2",
            "question_type": "TRUE_FALSE_GROUP",
            "points_centi": 100,
            "true_false_items": [
                { "id": "a", "content": "A", "is_true": true },
                { "id": "b", "content": "B", "is_true": false },
                { "id": "c", "content": "C", "is_true": true },
                { "id": "d", "content": "D", "is_true": false }
            ]
        });
        let ans_3 = json!({ "tf": { "q2": { "a": true, "b": false, "c": true, "d": true } } });
        let r3: Value = serde_json::from_str(&exam_evaluate_practice_question_json_impl(&tf_q.to_string(), &ans_3.to_string())).unwrap();
        assert_eq!(r3["awarded_points_centi"], 50);
        assert_eq!(r3["is_correct"], false);

        let short_q = json!({
            "id": "q3",
            "question_type": "SHORT_ANSWER",
            "points_centi": 50,
            "accepted_answers": ["12.5"],
            "numeric_tolerance": 0.01
        });
        let ans_short = json!({ "short": { "q3": "12,50" } });
        let rs: Value = serde_json::from_str(&exam_evaluate_practice_question_json_impl(&short_q.to_string(), &ans_short.to_string())).unwrap();
        assert_eq!(rs["is_correct"], true);
        assert_eq!(rs["awarded_points_centi"], 50);
    }

    #[test]
    fn sanitizes_formula_injection_in_csv_and_hydrates_mistakes() {
        assert_eq!(export_sanitize_cell_wasm_impl("=SUM(A1:A5)"), "'=SUM(A1:A5)");
        let csv = export_analytics_csv_wasm_impl(&json!({
            "leaderboard": [{ "rank": 1, "name": "=CMD()", "class_name": "12A1", "score": 9.5, "time_spent_seconds": 300, "tab_switch_count": 0 }]
        }).to_string());
        assert!(csv.starts_with('\u{FEFF}'));
        assert!(csv.contains("'=CMD()"));

        let hydrated: Value = serde_json::from_str(&mistake_hydrate_card_json_impl(&json!({
            "user_wrong_answer_display": "a) Đúng • b) Sai",
            "question_snapshot": {
                "content": "Xét hàm số",
                "true_false_items": [
                    { "id": "a", "content": "Ý a", "is_true": true },
                    { "id": "b", "content": "Ý b", "is_true": true }
                ]
            }
        }).to_string(), 1000.0)).unwrap();
        assert_eq!(hydrated["tf_comparisons"][0]["is_correct"], true);
        assert_eq!(hydrated["tf_comparisons"][1]["is_correct"], false);
    }

    #[test]
    fn parses_tabular_rows_and_resolves_shop_tabs() {
        let parsed: Value = serde_json::from_str(&ingest_tabular_rows_json_impl(&json!([
            { "Câu hỏi": "2+2=?", "A": "3", "B": "4", "C": "5", "D": "6", "Đáp án": "B" }
        ]).to_string(), "Sheet1")).unwrap();
        assert_eq!(parsed["question_count"], 1);
        assert!(parsed["text"].as_str().unwrap().contains("*B. 4"));

        let tab: Value = serde_json::from_str(&shop_resolve_tab_params_json_impl("timer_style", "")).unwrap();
        assert_eq!(tab["mainTab"], "exam_room");
        assert_eq!(tab["subChip"], "timer_skin");
    }
}
