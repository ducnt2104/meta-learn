//! Exam Split-View Question Confidence Inspector & 4-Character Short-Answer Validator.
//!
//! Matches `ExamSplitViewInspector.tsx::evaluateQuestionConfidence` and
//! `A50ShortAnswerInput.tsx::validateA50ShortAnswer` 1:1.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ShortAnswerValidation {
    pub valid: bool,
    pub normalized: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// Validates and normalizes a Part III 4-character short answer (`0-9`, leading `-`, single `,`).
pub fn validate_short_answer_4char(val: &str) -> ShortAnswerValidation {
    let normalized: String = val
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| if c == '.' { ',' } else { c })
        .collect();

    if normalized.is_empty() {
        return ShortAnswerValidation {
            valid: true,
            normalized: String::new(),
            error: None,
        };
    }

    if normalized.chars().count() > 4 {
        let truncated: String = normalized.chars().take(4).collect();
        return ShortAnswerValidation {
            valid: false,
            normalized: truncated,
            error: Some("Đáp án trả lời ngắn chỉ gồm tối đa 4 ký tự.".to_string()),
        };
    }

    if !normalized
        .chars()
        .all(|c| c.is_ascii_digit() || c == ',' || c == '-')
    {
        return ShortAnswerValidation {
            valid: false,
            normalized,
            error: Some("Chỉ được nhập chữ số (0–9), dấu trừ (-) và dấu phẩy (,).".to_string()),
        };
    }

    let minus_positions: Vec<usize> = normalized
        .char_indices()
        .filter(|&(_, c)| c == '-')
        .map(|(i, _)| i)
        .collect();
    if minus_positions.iter().any(|&p| p > 0) || minus_positions.len() > 1 {
        return ShortAnswerValidation {
            valid: false,
            normalized,
            error: Some("Dấu trừ (-) chỉ được đặt ở ô đầu tiên.".to_string()),
        };
    }

    if normalized == "-" {
        return ShortAnswerValidation {
            valid: false,
            normalized,
            error: Some("Cần nhập thêm chữ số sau dấu trừ (-).".to_string()),
        };
    }

    let comma_positions: Vec<usize> = normalized
        .char_indices()
        .filter(|&(_, c)| c == ',')
        .map(|(i, _)| i)
        .collect();
    if comma_positions.len() > 1 {
        return ShortAnswerValidation {
            valid: false,
            normalized,
            error: Some("Chỉ được dùng tối đa một dấu phẩy (,).".to_string()),
        };
    }

    if let Some(&cp) = comma_positions.first() {
        if cp == 0 {
            return ShortAnswerValidation {
                valid: false,
                normalized,
                error: Some("Dấu phẩy (,) không thể đặt ở ô đầu tiên.".to_string()),
            };
        }
        if cp == normalized.len() - 1 {
            return ShortAnswerValidation {
                valid: false,
                normalized,
                error: Some("Dấu phẩy (,) không thể nằm ở vị trí cuối cùng.".to_string()),
            };
        }
    }

    if normalized.starts_with("-,") {
        return ShortAnswerValidation {
            valid: false,
            normalized,
            error: Some("Sau dấu trừ (-) phải là chữ số trước dấu phẩy (,).".to_string()),
        };
    }

    ShortAnswerValidation {
        valid: true,
        normalized,
        error: None,
    }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct QuestionConfidenceResult {
    pub status: &'static str,
    pub reasons: Vec<String>,
}

fn is_stale_missing_answer_reason(r: &str) -> bool {
    let lower = r.to_lowercase();
    (lower.contains("chưa") && lower.contains("đáp án")) || lower.contains("thiếu đáp án")
}

pub fn evaluate_question_confidence_value(q: &Value) -> QuestionConfidenceResult {
    let mut ordered_reasons: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    let mut add_reason = |msg: String| {
        if seen.insert(msg.clone()) {
            ordered_reasons.push(msg);
        }
    };

    if let Some(arr) = q.get("review_reasons").and_then(|v| v.as_array()) {
        for r in arr {
            if let Some(s) = r.as_str() {
                if !s.is_empty() {
                    add_reason(s.to_string());
                }
            }
        }
    }

    let qt = q
        .get("question_type")
        .and_then(|v| v.as_str())
        .unwrap_or("MCQ_SINGLE");
    let content = q
        .get("content")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();

    if content.chars().count() < 4 {
        add_reason("Nội dung câu hỏi quá ngắn hoặc bị trống".to_string());
    }

    let mut mcq_has_key = false;
    let mut short_has_key = false;

    match qt {
        "MCQ_SINGLE" => {
            let valid_opts = q
                .get("options")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter(|o| o.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false))
                        .count()
                })
                .unwrap_or(0);
            if valid_opts < 2 {
                add_reason("Thiếu phương án trắc nghiệm".to_string());
            }
            let correct_idx = q.get("correct_index").and_then(|v| v.as_i64());
            if let Some(idx) = correct_idx {
                if idx >= 0 {
                    mcq_has_key = true;
                } else {
                    add_reason("Chưa xác định đáp án đúng".to_string());
                }
            } else {
                add_reason("Chưa xác định đáp án đúng".to_string());
            }
        }
        "TRUE_FALSE_GROUP" => {
            let count = q
                .get("true_false_items")
                .and_then(|v| v.as_array())
                .map(|a| a.len())
                .unwrap_or(0);
            if count < 4 {
                add_reason("Chưa đủ 4 mệnh đề Đúng/Sai (a, b, c, d)".to_string());
            }
        }
        "SHORT_ANSWER" => {
            let ans = q
                .get("accepted_answers")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            if ans.is_empty() {
                add_reason("Chưa có đáp án trả lời ngắn".to_string());
            } else {
                short_has_key = true;
                for a in &ans {
                    if let Some(s) = a.as_str() {
                        let chk = validate_short_answer_4char(s);
                        if !chk.valid {
                            if let Some(err) = chk.error {
                                add_reason(err);
                            }
                        }
                    }
                }
            }
        }
        _ => {}
    }

    if (qt == "MCQ_SINGLE" && mcq_has_key) || (qt == "SHORT_ANSWER" && short_has_key) {
        ordered_reasons.retain(|r| !is_stale_missing_answer_reason(r));
    }

    QuestionConfidenceResult {
        status: if ordered_reasons.is_empty() {
            "green"
        } else {
            "yellow"
        },
        reasons: ordered_reasons,
    }
}

pub fn exam_evaluate_question_confidence_json_impl(question_json: &str) -> String {
    let val = serde_json::from_str::<Value>(question_json).unwrap_or_else(|_| json!({}));
    let res = evaluate_question_confidence_value(&val);
    serde_json::to_string(&res).unwrap_or_else(|_| r#"{"status":"yellow","reasons":[]}"#.to_string())
}

pub fn exam_filter_review_questions_json_impl(questions_json: &str, only_yellow: bool) -> String {
    let Ok(Value::Array(items)) = serde_json::from_str::<Value>(questions_json) else {
        return "[]".to_string();
    };
    let mut out = Vec::new();
    for (idx, q) in items.into_iter().enumerate() {
        let conf = evaluate_question_confidence_value(&q);
        if !only_yellow || conf.status == "yellow" {
            out.push(json!({
                "question": q,
                "originalIndex": idx,
                "confidence": conf
            }));
        }
    }
    Value::Array(out).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_green_and_yellow_confidence_accurately() {
        let ok = json!({
            "id": "q1",
            "content": "Đạo hàm của $x^3$ là gì?",
            "options": ["$3x^2$", "$x^2$", "$3x$", "$x^3$"],
            "correct_index": 0,
            "question_type": "MCQ_SINGLE"
        });
        assert_eq!(evaluate_question_confidence_value(&ok).status, "green");

        let missing_key = json!({
            "id": "q2",
            "content": "Câu chưa có đáp án đúng",
            "options": ["A1", "B1", "C1", "D1"],
            "correct_index": null,
            "question_type": "MCQ_SINGLE"
        });
        assert_eq!(evaluate_question_confidence_value(&missing_key).status, "yellow");

        let bad_short = json!({
            "id": "q3",
            "content": "Câu trả lời ngắn vượt quá 4 ký tự",
            "options": [],
            "accepted_answers": ["123456"],
            "question_type": "SHORT_ANSWER"
        });
        assert_eq!(evaluate_question_confidence_value(&bad_short).status, "yellow");
    }

    #[test]
    fn validates_short_answer_4char_edge_cases() {
        assert!(validate_short_answer_4char("-1,5").valid);
        assert!(validate_short_answer_4char("3.25").valid);
        assert_eq!(validate_short_answer_4char("3.25").normalized, "3,25");
        assert!(!validate_short_answer_4char("12345").valid);
        assert!(!validate_short_answer_4char("-,5").valid);
        assert!(!validate_short_answer_4char("-").valid);
        assert!(!validate_short_answer_4char("1,2,").valid);
    }
}
