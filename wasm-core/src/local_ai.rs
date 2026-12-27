//! Offline Deterministic Local AI Study Helpers.
//! Migrated 100% from frontend/src/lib/localAiEngine.ts:
//! - `local_ai_normalize_ocr`
//! - `local_ai_suggest_bloom`
//! - `local_ai_summary_json`
//! - `local_ai_flashcards_json`

use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::LazyLock;

static RE_CAU_HEADER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?im)(^|\n)[ \t]*C[âàáảãầấẩẫậăằắẳẵặuư][uư][ \t]*(\d{1,3})[ \t]*([.:)])")
        .expect("valid cau header regex")
});

static RE_PHAN_HEADER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?im)(^|\n)[ \t]*PH[ÂẦÁA]N[ \t]+(I{1,3}|IV)\b").expect("valid phan regex")
});

static RE_HORIZ_SPACES: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"[ \t]{2,}").expect("valid spaces regex"));

static RE_MULTI_NEWLINES: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\n{3,}").expect("valid newlines regex"));

static RE_CHEM_HINT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)hóa|hoa|chem").expect("valid chem hint regex"));

static RE_COMMON_CHEM_FORMULAS: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"\b(H2O|CO2|SO2|SO3|NO2|NH3|CH4|C2H5OH|HCl|HNO3|H2SO4|H3PO4|NaOH|KOH|Ca\(OH\)2|NaCl|CaCO3|Fe2O3|Fe3O4|CuSO4|AgNO3|BaSO4|KMnO4|K2Cr2O7)\b",
    )
    .expect("valid chem formula regex")
});

static RE_DIGITS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(\d+)").expect("valid digits regex"));

static RE_BLOOM_HIGH_APPLY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"cực trị|giá trị lớn nhất|giá trị nhỏ nhất|tham số m|biện luận|chứng minh rằng|tối ưu|tổng quát|mọi giá trị|có bao nhiêu giá trị nguyên",
    )
    .expect("valid high apply regex")
});

static RE_BLOOM_APPLY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"tính |tìm |giải phương trình|xác định giá trị|viết phương trình|tính diện tích|tính thể tích|xác suất|cường độ|hiệu suất|phản ứng hoàn toàn",
    )
    .expect("valid apply regex")
});

static RE_BLOOM_REMEMBER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"phát biểu nào.*đúng|phát biểu nào.*sai|định nghĩa|khái niệm|đơn vị đo|công thức nào|ký hiệu|thuộc loại|là gì|nào sau đây là",
    )
    .expect("valid remember regex")
});

static RE_OPTION_PREFIX: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[A-D]\.\s").expect("valid option prefix regex"));

pub fn local_ai_normalize_ocr_impl(raw_text: &str, subject_hint: &str) -> String {
    if raw_text.is_empty() {
        return String::new();
    }

    let mut text = raw_text
        .replace("\r\n", "\n")
        .replace('\u{00a0}', " ");

    text = RE_CAU_HEADER
        .replace_all(&text, "${1}Câu ${2}${3}")
        .into_owned();
    text = RE_PHAN_HEADER
        .replace_all(&text, "${1}PHẦN ${2}")
        .into_owned();

    text = text
        .replace("<=", "\\le ")
        .replace('≤', "\\le ")
        .replace(">=", "\\ge ")
        .replace('≥', "\\ge ")
        .replace("!=", "\\ne ")
        .replace('≠', "\\ne ")
        .replace('±', "\\pm ");

    text = RE_HORIZ_SPACES.replace_all(&text, " ").into_owned();
    text = RE_MULTI_NEWLINES.replace_all(&text, "\n\n").into_owned();
    text = text.trim().to_string();

    if RE_CHEM_HINT.is_match(subject_hint) {
        text = RE_COMMON_CHEM_FORMULAS
            .replace_all(&text, |caps: &regex::Captures| {
                let formula = &caps[0];
                let formatted = RE_DIGITS.replace_all(formula, "_$1");
                format!("$\\mathrm{{{formatted}}}$")
            })
            .into_owned();
    }

    text
}

pub fn local_ai_suggest_bloom_impl(content: &str, question_type: &str) -> String {
    let lower = content.to_lowercase();
    if RE_BLOOM_HIGH_APPLY.is_match(&lower) {
        return "HIGH_APPLY".into();
    }
    let qt_upper = question_type.trim().to_ascii_uppercase();
    if RE_BLOOM_APPLY.is_match(&lower) || qt_upper == "SHORT_ANSWER" || qt_upper == "ESSAY" {
        return "APPLY".into();
    }
    if RE_BLOOM_REMEMBER.is_match(&lower) {
        return "REMEMBER".into();
    }
    "UNDERSTAND".into()
}

fn split_sentences(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for line in text.split('\n') {
        let trimmed_line = line.trim();
        if trimmed_line.is_empty() {
            continue;
        }
        let mut start = 0usize;
        let chars: Vec<(usize, char)> = trimmed_line.char_indices().collect();
        let mut i = 0usize;
        while i < chars.len() {
            let (idx, ch) = chars[i];
            if matches!(ch, '.' | '!' | '?') {
                if let Some(&(_next_idx, next_ch)) = chars.get(i + 1) {
                    if next_ch.is_whitespace() {
                        let end = idx + ch.len_utf8();
                        let piece = trimmed_line[start..end].trim();
                        if !piece.is_empty() {
                            out.push(piece.to_string());
                        }
                        // Skip whitespace
                        let mut k = i + 1;
                        while k < chars.len() && chars[k].1.is_whitespace() {
                            k += 1;
                        }
                        start = if k < chars.len() {
                            chars[k].0
                        } else {
                            trimmed_line.len()
                        };
                        i = k;
                        continue;
                    }
                } else {
                    let piece = trimmed_line[start..].trim();
                    if !piece.is_empty() {
                        out.push(piece.to_string());
                    }
                    start = trimmed_line.len();
                    let _ = idx;
                }
            }
            i += 1;
        }
        if start < trimmed_line.len() {
            let piece = trimmed_line[start..].trim();
            if !piece.is_empty() {
                out.push(piece.to_string());
            }
        }
    }
    out
}

pub fn local_ai_summary_json_impl(text: &str, max_points: usize) -> String {
    let limit = if max_points == 0 { 6 } else { max_points };
    let sentences = split_sentences(text);
    let mut seen: HashSet<String> = HashSet::new();
    let mut out: Vec<String> = Vec::with_capacity(limit);

    for s in sentences {
        let len = s.chars().count();
        if !(25..=260).contains(&len) || RE_OPTION_PREFIX.is_match(&s) {
            continue;
        }
        let key: String = s.to_lowercase().chars().take(40).collect();
        if !seen.insert(key) {
            continue;
        }
        out.push(s);
        if out.len() >= limit {
            break;
        }
    }

    serde_json::to_string(&out).unwrap_or_else(|_| "[]".into())
}

#[derive(Debug, Clone, Deserialize)]
struct FlashcardQuestionInput {
    #[serde(default)]
    content: String,
    #[serde(default)]
    options: Vec<String>,
    #[serde(default)]
    correct_index: Option<usize>,
    #[serde(default)]
    explanation: Option<String>,
    #[serde(default)]
    accepted_answers: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
struct FlashcardOutput {
    front: String,
    back: String,
}

pub fn local_ai_flashcards_json_impl(questions_json: &str) -> String {
    let questions: Vec<FlashcardQuestionInput> =
        serde_json::from_str(questions_json).unwrap_or_default();

    let cards: Vec<FlashcardOutput> = questions
        .into_iter()
        .filter(|q| !q.content.trim().is_empty())
        .map(|q| {
            let mut answer = String::new();
            if let Some(ci) = q.correct_index {
                if let Some(opt) = q.options.get(ci) {
                    if !opt.is_empty() {
                        let letter = char::from(b'A' + (ci.min(25) as u8));
                        answer = format!("{letter}. {opt}");
                    }
                }
            }
            if answer.is_empty() && !q.accepted_answers.is_empty() {
                answer = q.accepted_answers.join(" / ");
            }
            let mut parts: Vec<String> = Vec::with_capacity(2);
            if !answer.is_empty() {
                parts.push(answer);
            }
            if let Some(exp) = q.explanation.filter(|e| !e.trim().is_empty()) {
                parts.push(exp);
            }
            let back = if parts.is_empty() {
                "Xem lại lý thuyết liên quan.".to_string()
            } else {
                parts.join("\n\n")
            };
            FlashcardOutput {
                front: q.content.trim().to_string(),
                back,
            }
        })
        .collect();

    serde_json::to_string(&cards).unwrap_or_else(|_| "[]".into())
}
