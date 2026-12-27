//! Pedagogical Exam Quality & Matrix Blueprint Auditor (`exam_quality_audit`).
//!
//! Performs deterministic pre-publish quality audits on `Exam` and `ExamMatrix` documents
//! aligned with Bộ GD&ĐT GDPT 2018 4-part national exam standards:
//! - Cognitive pyramid balance (`40% Nhận biết : 30% Thông hiểu : 20% Vận dụng : 10% Vận dụng cao`)
//! - 4-Part structure & 10.0-point score-scale verification
//! - Answer-key uniformity (chi-square + consecutive-letter streak guard) & True/False balance
//! - Option-length cueing bias detection (correct choice significantly longer than distractors)
//! - Near-duplicate question stem detection via diacritic-folded Vietnamese token Jaccard similarity
//! - Part III A50 4-character short-answer compliance & missing-explanation coverage
//!
//! 100% plain Vietnamese pedagogical copy — zero internal technical jargon.

use crate::models::{Exam, Question};
use crate::models_v2::{CognitiveLevel, ExamMatrix, ExamSection, QuestionType};
use serde::Serialize;
use std::collections::{BTreeMap, HashSet};

#[derive(Debug, Clone, Serialize)]
pub struct CognitiveTierAudit {
    pub level: &'static str,
    pub label_vi: &'static str,
    pub count: usize,
    pub actual_pct: f64,
    pub target_pct: f64,
    pub delta_pct: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct SectionStructureAudit {
    pub section: &'static str,
    pub label_vi: &'static str,
    pub question_count: usize,
    pub total_points: f64,
    pub missing_explanation_count: usize,
    pub missing_topic_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct AnswerKeyBalanceReport {
    pub mcq_graded_count: usize,
    pub letter_counts: BTreeMap<String, usize>,
    pub max_letter_share_pct: f64,
    pub longest_same_letter_streak: usize,
    pub uniformity_score_100: f64,
    pub tf_true_count: usize,
    pub tf_false_count: usize,
    pub tf_true_share_pct: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DuplicateQuestionPair {
    pub first_question_number: usize,
    pub second_question_number: usize,
    pub similarity_pct: f64,
    pub preview_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExamQualityIssue {
    pub severity: &'static str,
    pub severity_label_vi: &'static str,
    pub question_number: Option<usize>,
    pub category_vi: &'static str,
    pub message_vi: String,
    pub suggestion_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExamQualityAuditReport {
    pub exam_id: String,
    pub exam_title: String,
    pub question_count: usize,
    pub total_points: f64,
    pub quality_score_100: u32,
    pub readiness_tier_vi: &'static str,
    pub cognitive_pyramid: Vec<CognitiveTierAudit>,
    pub sections: Vec<SectionStructureAudit>,
    pub answer_key_balance: AnswerKeyBalanceReport,
    pub duplicate_pairs: Vec<DuplicateQuestionPair>,
    pub option_length_bias_questions: Vec<usize>,
    pub explanation_coverage_pct: f64,
    pub topic_coverage_pct: f64,
    pub issues: Vec<ExamQualityIssue>,
    pub recommendations_vi: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct MatrixBlueprintAuditReport {
    pub matrix_id: String,
    pub matrix_name: String,
    pub rule_count: usize,
    pub total_planned_questions: usize,
    pub total_planned_points: f64,
    pub quality_score_100: u32,
    pub readiness_tier_vi: &'static str,
    pub cognitive_pyramid: Vec<CognitiveTierAudit>,
    pub section_counts: BTreeMap<String, usize>,
    pub section_points: BTreeMap<String, f64>,
    pub issues: Vec<ExamQualityIssue>,
    pub recommendations_vi: Vec<String>,
}

fn round1(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 10.0).round() / 10.0
}

fn round2(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 100.0).round() / 100.0
}

fn fold_vi_char(c: char) -> char {
    match c {
        'à' | 'á' | 'ả' | 'ã' | 'ạ' | 'ă' | 'ằ' | 'ắ' | 'ẳ' | 'ẵ' | 'ặ' | 'â' | 'ầ' | 'ấ'
        | 'ẩ' | 'ẫ' | 'ậ' | 'À' | 'Á' | 'Ả' | 'Ã' | 'Ạ' | 'Ă' | 'Ằ' | 'Ắ' | 'Ẳ' | 'Ẵ' | 'Ặ'
        | 'Â' | 'Ầ' | 'Ấ' | 'Ẩ' | 'Ẫ' | 'Ậ' => 'a',
        'è' | 'é' | 'ẻ' | 'ẽ' | 'ẹ' | 'ê' | 'ề' | 'ế' | 'ể' | 'ễ' | 'ệ' | 'È' | 'É' | 'Ẻ'
        | 'Ẽ' | 'Ẹ' | 'Ê' | 'Ề' | 'Ế' | 'Ể' | 'Ễ' | 'Ệ' => 'e',
        'ì' | 'í' | 'ỉ' | 'ĩ' | 'ị' | 'Ì' | 'Í' | 'Ỉ' | 'Ĩ' | 'Ị' => 'i',
        'ò' | 'ó' | 'ỏ' | 'õ' | 'ọ' | 'ô' | 'ồ' | 'ố' | 'ổ' | 'ỗ' | 'ộ' | 'ơ' | 'ờ' | 'ớ'
        | 'ở' | 'ỡ' | 'ợ' | 'Ò' | 'Ó' | 'Ỏ' | 'Õ' | 'Ọ' | 'Ô' | 'Ồ' | 'Ố' | 'Ổ' | 'Ỗ' | 'Ộ'
        | 'Ơ' | 'Ờ' | 'Ớ' | 'Ở' | 'Ỡ' | 'Ợ' => 'o',
        'ù' | 'ú' | 'ủ' | 'ũ' | 'ụ' | 'ư' | 'ừ' | 'ứ' | 'ử' | 'ữ' | 'ự' | 'Ù' | 'Ú' | 'Ủ'
        | 'Ũ' | 'Ụ' | 'Ư' | 'Ừ' | 'Ứ' | 'Ử' | 'Ữ' | 'Ự' => 'u',
        'ỳ' | 'ý' | 'ỷ' | 'ỹ' | 'ỵ' | 'Ỳ' | 'Ý' | 'Ỷ' | 'Ỹ' | 'Ỵ' => 'y',
        'đ' | 'Đ' => 'd',
        other => other.to_ascii_lowercase(),
    }
}

fn tokenize_vi_stem(text: &str) -> HashSet<String> {
    let mut folded = String::with_capacity(text.len());
    for ch in text.chars() {
        let fc = fold_vi_char(ch);
        if fc.is_ascii_alphanumeric() {
            folded.push(fc);
        } else {
            folded.push(' ');
        }
    }
    folded
        .split_whitespace()
        .filter(|w| w.len() >= 2)
        .map(String::from)
        .collect()
}

fn jaccard_similarity(a: &HashSet<String>, b: &HashSet<String>) -> f64 {
    if a.is_empty() || b.is_empty() {
        return 0.0;
    }
    let inter = a.intersection(b).count();
    let uni = a.len() + b.len() - inter;
    if uni == 0 {
        0.0
    } else {
        inter as f64 / uni as f64
    }
}

fn is_valid_a50_short_answer(raw: &str) -> bool {
    let norm: String = raw
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| if c == '.' { ',' } else { c })
        .collect();
    if norm.is_empty() || norm.chars().count() > 4 {
        return false;
    }
    if !norm
        .chars()
        .all(|c| c.is_ascii_digit() || c == ',' || c == '-')
    {
        return false;
    }
    if norm == "-" || norm.starts_with("-,") {
        return false;
    }
    if let Some(m) = norm.find('-') {
        if m > 0 || norm.rfind('-') != Some(0) {
            return false;
        }
    }
    if let Some(c) = norm.find(',') {
        if norm.rfind(',') != Some(c) || c == 0 || c == norm.len() - 1 {
            return false;
        }
    }
    true
}

fn question_effective_centi(q: &Question) -> i64 {
    q.points_centi
        .unwrap_or_else(|| q.question_type.default_points_centi())
        .max(0)
}

fn build_cognitive_pyramid(counts: [usize; 4], total: usize) -> Vec<CognitiveTierAudit> {
    let specs: [(&'static str, &'static str, f64); 4] = [
        ("REMEMBER", "Nhận biết", 40.0),
        ("UNDERSTAND", "Thông hiểu", 30.0),
        ("APPLY", "Vận dụng", 20.0),
        ("HIGH_APPLY", "Vận dụng cao", 10.0),
    ];
    specs
        .iter()
        .enumerate()
        .map(|(i, &(code, label, target))| {
            let actual = if total > 0 {
                round1((counts[i] as f64 / total as f64) * 100.0)
            } else {
                0.0
            };
            CognitiveTierAudit {
                level: code,
                label_vi: label,
                count: counts[i],
                actual_pct: actual,
                target_pct: target,
                delta_pct: round1(actual - target),
            }
        })
        .collect()
}

/// Runs a comprehensive pre-publish pedagogical & structural quality audit on an `Exam`.
pub fn audit_exam_quality(exam: &Exam) -> ExamQualityAuditReport {
    let total_q = exam.questions.len();
    let mut issues: Vec<ExamQualityIssue> = Vec::new();
    let mut penalty: i32 = 0;

    if total_q == 0 {
        issues.push(ExamQualityIssue {
            severity: "high",
            severity_label_vi: "Cần sửa ngay",
            question_number: None,
            category_vi: "Cấu trúc đề",
            message_vi: "Đề thi hiện chưa có câu hỏi nào.".into(),
            suggestion_vi: "Thêm câu hỏi thủ công hoặc nhập đề từ tệp Word/PDF trước khi xuất bản."
                .into(),
        });
        penalty += 50;
    }

    let mut cog_counts = [0usize; 4];
    let mut sec_counts = [0usize; 4];
    let mut sec_centi = [0i64; 4];
    let mut sec_missing_exp = [0usize; 4];
    let mut sec_missing_topic = [0usize; 4];

    let mut letter_counts: BTreeMap<String, usize> = BTreeMap::new();
    for l in ["A", "B", "C", "D"] {
        letter_counts.insert(l.to_string(), 0);
    }
    let mut mcq_graded_count = 0usize;
    let mut longest_streak = 0usize;
    let mut current_streak = 0usize;
    let mut last_letter: Option<usize> = None;

    let mut tf_true_count = 0usize;
    let mut tf_false_count = 0usize;
    let mut option_length_bias_questions: Vec<usize> = Vec::new();
    let mut with_explanation = 0usize;
    let mut with_topic = 0usize;

    let mut stem_tokens: Vec<(usize, HashSet<String>, String)> = Vec::with_capacity(total_q);

    for (idx, q) in exam.questions.iter().enumerate() {
        let q_num = idx + 1;
        let sec_idx = match q.section {
            ExamSection::PartI => 0,
            ExamSection::PartIi => 1,
            ExamSection::PartIii => 2,
            ExamSection::PartIv => 3,
        };
        sec_counts[sec_idx] += 1;
        sec_centi[sec_idx] += question_effective_centi(q);

        match q.cognitive_level {
            CognitiveLevel::Remember => cog_counts[0] += 1,
            CognitiveLevel::Understand => cog_counts[1] += 1,
            CognitiveLevel::Apply => cog_counts[2] += 1,
            CognitiveLevel::HighApply => cog_counts[3] += 1,
        }

        if q.explanation.trim().is_empty() {
            sec_missing_exp[sec_idx] += 1;
        } else {
            with_explanation += 1;
        }

        if q.topic_tag.trim().is_empty() {
            sec_missing_topic[sec_idx] += 1;
        } else {
            with_topic += 1;
        }

        if q.content.trim().chars().count() < 5 {
            penalty += 5;
            issues.push(ExamQualityIssue {
                severity: "high",
                severity_label_vi: "Cần sửa ngay",
                question_number: Some(q_num),
                category_vi: "Nội dung câu hỏi",
                message_vi: format!("Câu {q_num} có nội dung quá ngắn hoặc bị trống."),
                suggestion_vi: "Kiểm tra lại đề bài và bổ sung đầy đủ dữ kiện cho học sinh.".into(),
            });
        } else {
            let toks = tokenize_vi_stem(&q.content);
            if toks.len() >= 5 {
                let preview: String = q.content.replace('\n', " ").chars().take(72).collect();
                stem_tokens.push((q_num, toks, preview));
            }
        }

        match q.question_type {
            QuestionType::McqSingle => {
                let non_empty_opts = q.options.iter().filter(|o| !o.trim().is_empty()).count();
                if non_empty_opts < 2 {
                    penalty += 8;
                    issues.push(ExamQualityIssue {
                        severity: "high",
                        severity_label_vi: "Cần sửa ngay",
                        question_number: Some(q_num),
                        category_vi: "Phương án trắc nghiệm",
                        message_vi: format!(
                            "Câu {q_num} chỉ có {non_empty_opts} phương án có nội dung."
                        ),
                        suggestion_vi: "Cần bổ sung ít nhất 4 phương án rõ ràng cho trắc nghiệm chuẩn."
                            .into(),
                    });
                }
                let ci = q.correct_index;
                if ci < q.options.len() {
                    mcq_graded_count += 1;
                    let letter = ((b'A' + (ci as u8 % 26)) as char).to_string();
                    *letter_counts.entry(letter).or_insert(0) += 1;
                    if last_letter == Some(ci) {
                        current_streak += 1;
                    } else {
                        current_streak = 1;
                        last_letter = Some(ci);
                    }
                    if current_streak > longest_streak {
                        longest_streak = current_streak;
                    }

                    // Option-length cueing detector
                    let correct_len = q.options[ci].trim().chars().count();
                    let distractor_lens: Vec<usize> = q
                        .options
                        .iter()
                        .enumerate()
                        .filter(|(i, o)| *i != ci && !o.trim().is_empty())
                        .map(|(_, o)| o.trim().chars().count())
                        .collect();
                    if distractor_lens.len() >= 2 {
                        let avg_dist = distractor_lens.iter().sum::<usize>() as f64
                            / distractor_lens.len() as f64;
                        if correct_len >= 24
                            && avg_dist >= 2.0
                            && (correct_len as f64) >= avg_dist * 1.85
                        {
                            option_length_bias_questions.push(q_num);
                        }
                    }
                } else {
                    penalty += 8;
                    issues.push(ExamQualityIssue {
                        severity: "high",
                        severity_label_vi: "Cần sửa ngay",
                        question_number: Some(q_num),
                        category_vi: "Đáp án đúng",
                        message_vi: format!("Câu {q_num} có chỉ số đáp án vượt quá số phương án."),
                        suggestion_vi: "Chọn lại đáp án đúng hợp lệ trong danh sách phương án."
                            .into(),
                    });
                }
            }
            QuestionType::TrueFalseGroup => {
                if q.true_false_items.len() != 4 {
                    penalty += 4;
                    issues.push(ExamQualityIssue {
                        severity: "medium",
                        severity_label_vi: "Nên kiểm tra",
                        question_number: Some(q_num),
                        category_vi: "Đúng/Sai Phần II",
                        message_vi: format!(
                            "Câu {q_num} hiện có {} ý Đúng/Sai (chuẩn Mẫu A50 là 4 ý a, b, c, d).",
                            q.true_false_items.len()
                        ),
                        suggestion_vi: "Bổ sung đủ 4 mệnh đề a, b, c, d để áp dụng đúng thang điểm 0.1 / 0.25 / 0.5 / 1.0."
                            .into(),
                    });
                }
                for it in &q.true_false_items {
                    if it.is_true {
                        tf_true_count += 1;
                    } else {
                        tf_false_count += 1;
                    }
                }
            }
            QuestionType::ShortAnswer => {
                if q.accepted_answers.is_empty() {
                    penalty += 8;
                    issues.push(ExamQualityIssue {
                        severity: "high",
                        severity_label_vi: "Cần sửa ngay",
                        question_number: Some(q_num),
                        category_vi: "Trả lời ngắn Phần III",
                        message_vi: format!("Câu {q_num} chưa có đáp án số hợp lệ."),
                        suggestion_vi: "Nhập ít nhất một đáp án chuẩn (tối đa 4 ký tự gồm chữ số, dấu trừ, dấu phẩy)."
                            .into(),
                    });
                } else {
                    for ans in &q.accepted_answers {
                        if !is_valid_a50_short_answer(ans) {
                            penalty += 5;
                            issues.push(ExamQualityIssue {
                                severity: "medium",
                                severity_label_vi: "Nên kiểm tra",
                                question_number: Some(q_num),
                                category_vi: "Chuẩn ô tô A50",
                                message_vi: format!(
                                    "Câu {q_num} có đáp án \"{ans}\" vượt chuẩn 4 ký tự của phiếu tô A50."
                                ),
                                suggestion_vi: "Làm tròn hoặc rút gọn đáp án về tối đa 4 ký tự (ví dụ: -2,5 hoặc 125)."
                                    .into(),
                            });
                        }
                    }
                }
            }
            QuestionType::Essay => {
                if q.rubric_criteria.is_empty() {
                    penalty += 2;
                    issues.push(ExamQualityIssue {
                        severity: "low",
                        severity_label_vi: "Gợi ý tối ưu",
                        question_number: Some(q_num),
                        category_vi: "Biểu điểm Tự luận",
                        message_vi: format!("Câu {q_num} (Tự luận) chưa thiết lập tiêu chí chấm điểm chi tiết."),
                        suggestion_vi: "Thêm các ý biểu điểm để hỗ trợ chấm bài minh bạch và nhất quán hơn."
                            .into(),
                    });
                }
            }
        }
    }

    // Near-duplicate stem detection (bounded at first 200 questions for O(N^2) safety)
    let mut duplicate_pairs: Vec<DuplicateQuestionPair> = Vec::new();
    let limit = stem_tokens.len().min(200);
    for i in 0..limit {
        for j in (i + 1)..limit {
            let sim = jaccard_similarity(&stem_tokens[i].1, &stem_tokens[j].1);
            if sim >= 0.72 {
                duplicate_pairs.push(DuplicateQuestionPair {
                    first_question_number: stem_tokens[i].0,
                    second_question_number: stem_tokens[j].0,
                    similarity_pct: round1(sim * 100.0),
                    preview_vi: stem_tokens[i].2.clone(),
                });
                if duplicate_pairs.len() >= 10 {
                    break;
                }
            }
        }
        if duplicate_pairs.len() >= 10 {
            break;
        }
    }
    if !duplicate_pairs.is_empty() {
        penalty += (duplicate_pairs.len() as i32 * 5).min(15);
        for dup in &duplicate_pairs {
            issues.push(ExamQualityIssue {
                severity: "medium",
                severity_label_vi: "Nên kiểm tra",
                question_number: Some(dup.second_question_number),
                category_vi: "Trùng lặp nội dung",
                message_vi: format!(
                    "Câu {} và Câu {} có mức độ tương đồng {:.0}%.",
                    dup.first_question_number, dup.second_question_number, dup.similarity_pct
                ),
                suggestion_vi: "Kiểm tra xem hai câu có bị dán nhầm trùng nhau hay không.".into(),
            });
        }
    }

    // Answer key uniformity analysis
    let max_letter_cnt = letter_counts.values().copied().max().unwrap_or(0);
    let max_letter_share_pct = if mcq_graded_count > 0 {
        round1((max_letter_cnt as f64 / mcq_graded_count as f64) * 100.0)
    } else {
        0.0
    };
    let uniformity_score_100 = if mcq_graded_count >= 4 {
        let expected = mcq_graded_count as f64 / 4.0;
        let chi_sq: f64 = ["A", "B", "C", "D"]
            .iter()
            .map(|l| {
                let obs = *letter_counts.get(*l).unwrap_or(&0) as f64;
                (obs - expected).powi(2) / expected.max(1.0)
            })
            .sum();
        round1((100.0 - chi_sq * 8.0).clamp(15.0, 100.0))
    } else {
        100.0
    };
    if mcq_graded_count >= 8 && max_letter_share_pct > 45.0 {
        penalty += 6;
        issues.push(ExamQualityIssue {
            severity: "medium",
            severity_label_vi: "Nên kiểm tra",
            question_number: None,
            category_vi: "Phân bố đáp án",
            message_vi: format!(
                "Một phương án trắc nghiệm chiếm tới {:.1}% tổng số đáp án đúng (nên phân đều quanh 25%).",
                max_letter_share_pct
            ),
            suggestion_vi: "Bật chế độ đảo phương án hoặc điều chỉnh lại vị trí đáp án đúng cho cân đối."
                .into(),
        });
    }
    if longest_streak >= 4 {
        penalty += 4;
        issues.push(ExamQualityIssue {
            severity: "low",
            severity_label_vi: "Gợi ý tối ưu",
            question_number: None,
            category_vi: "Chuỗi đáp án lặp",
            message_vi: format!("Có chuỗi {longest_streak} câu liên tiếp cùng một chữ cái đáp án đúng."),
            suggestion_vi: "Bật trộn vị trí phương án để tránh học sinh đoán theo quy luật.".into(),
        });
    }
    if !option_length_bias_questions.is_empty() {
        penalty += 3;
        issues.push(ExamQualityIssue {
            severity: "low",
            severity_label_vi: "Gợi ý tối ưu",
            question_number: option_length_bias_questions.first().copied(),
            category_vi: "Độ dài phương án nhiễu",
            message_vi: format!(
                "Có {} câu mà đáp án đúng dài hơn đáng kể so với các phương án nhiễu.",
                option_length_bias_questions.len()
            ),
            suggestion_vi: "Cân bằng độ dài các phương án A/B/C/D để học sinh không đoán mẹo theo độ dài."
                .into(),
        });
    }

    let tf_total = tf_true_count + tf_false_count;
    let tf_true_share_pct = if tf_total > 0 {
        round1((tf_true_count as f64 / tf_total as f64) * 100.0)
    } else {
        50.0
    };

    let total_centi: i64 = sec_centi.iter().sum();
    let total_points = round2(total_centi as f64 / 100.0);
    if total_q > 0 && (total_points - 10.0).abs() > 0.05 {
        penalty += 4;
        issues.push(ExamQualityIssue {
            severity: "low",
            severity_label_vi: "Gợi ý tối ưu",
            question_number: None,
            category_vi: "Thang điểm tổng",
            message_vi: format!("Tổng điểm thô hiện tại là {total_points:.2} điểm (khác mốc chuẩn 10,00 điểm)."),
            suggestion_vi: "Kiểm tra lại mục Cấu hình tính điểm theo Phần nếu muốn chuẩn hóa đúng 10 điểm."
                .into(),
        });
    }

    let cognitive_pyramid = build_cognitive_pyramid(cog_counts, total_q);
    let sec_defs = [
        ("PART_I", "Phần I · Trắc nghiệm nhiều lựa chọn"),
        ("PART_II", "Phần II · Trắc nghiệm Đúng / Sai"),
        ("PART_III", "Phần III · Trả lời ngắn"),
        ("PART_IV", "Phần IV · Tự luận"),
    ];
    let sections: Vec<SectionStructureAudit> = sec_defs
        .iter()
        .enumerate()
        .filter(|(i, _)| sec_counts[*i] > 0)
        .map(|(i, &(code, label))| SectionStructureAudit {
            section: code,
            label_vi: label,
            question_count: sec_counts[i],
            total_points: round2(sec_centi[i] as f64 / 100.0),
            missing_explanation_count: sec_missing_exp[i],
            missing_topic_count: sec_missing_topic[i],
        })
        .collect();

    let explanation_coverage_pct = if total_q > 0 {
        round1((with_explanation as f64 / total_q as f64) * 100.0)
    } else {
        0.0
    };
    let topic_coverage_pct = if total_q > 0 {
        round1((with_topic as f64 / total_q as f64) * 100.0)
    } else {
        0.0
    };
    if total_q >= 4 && explanation_coverage_pct < 50.0 {
        penalty += 3;
    }

    let quality_score_100 = (100 - penalty).clamp(0, 100) as u32;
    let readiness_tier_vi = if quality_score_100 >= 90 {
        "Đạt chuẩn xuất bản xuất sắc"
    } else if quality_score_100 >= 75 {
        "Tốt — Có thể phát hành ngay"
    } else if quality_score_100 >= 55 {
        "Khá — Nên rà soát các cảnh báo trước khi thi"
    } else {
        "Cần chỉnh sửa cấu trúc & đáp án trước khi phát hành"
    };

    let mut recommendations_vi = Vec::new();
    if explanation_coverage_pct < 80.0 && total_q > 0 {
        recommendations_vi.push(format!(
            "Bổ sung lời giải chi tiết cho các câu còn trống (hiện đã phủ {:.0}% câu hỏi) để học sinh tự ôn tốt hơn sau khi nộp bài.",
            explanation_coverage_pct
        ));
    }
    if topic_coverage_pct < 80.0 && total_q > 0 {
        recommendations_vi.push(format!(
            "Gắn thẻ chuyên đề cho câu hỏi (hiện đạt {:.0}%) để biểu đồ năng lực theo chuyên đề hiển thị đầy đủ.",
            topic_coverage_pct
        ));
    }
    if recommendations_vi.is_empty() && issues.is_empty() {
        recommendations_vi.push(
            "Đề thi có cấu trúc cân đối, đáp án phân bố tự nhiên và sẵn sàng giao cho lớp học."
                .into(),
        );
    }

    ExamQualityAuditReport {
        exam_id: exam.id.clone(),
        exam_title: exam.title.clone(),
        question_count: total_q,
        total_points,
        quality_score_100,
        readiness_tier_vi,
        cognitive_pyramid,
        sections,
        answer_key_balance: AnswerKeyBalanceReport {
            mcq_graded_count,
            letter_counts,
            max_letter_share_pct,
            longest_same_letter_streak: longest_streak,
            uniformity_score_100,
            tf_true_count,
            tf_false_count,
            tf_true_share_pct,
        },
        duplicate_pairs,
        option_length_bias_questions,
        explanation_coverage_pct,
        topic_coverage_pct,
        issues,
        recommendations_vi,
    }
}

/// Audits an `ExamMatrix` blueprint against GDPT 2018 balance and 10.0-point scale targets.
pub fn audit_matrix_blueprint(matrix: &ExamMatrix) -> MatrixBlueprintAuditReport {
    let mut cog_counts = [0usize; 4];
    let mut section_counts: BTreeMap<String, usize> = BTreeMap::new();
    let mut section_points_centi: BTreeMap<String, i64> = BTreeMap::new();
    let mut total_q = 0usize;
    let mut total_centi = 0i64;
    let mut issues = Vec::new();
    let mut penalty = 0i32;

    for rule in &matrix.rules {
        total_q += rule.count;
        let per_q = rule
            .points_centi
            .unwrap_or_else(|| rule.question_type.default_points_centi())
            .max(0);
        let rule_centi = per_q * (rule.count as i64);
        total_centi += rule_centi;

        let sec_key = match rule.section {
            ExamSection::PartI => "PART_I",
            ExamSection::PartIi => "PART_II",
            ExamSection::PartIii => "PART_III",
            ExamSection::PartIv => "PART_IV",
        };
        *section_counts.entry(sec_key.to_string()).or_insert(0) += rule.count;
        *section_points_centi.entry(sec_key.to_string()).or_insert(0) += rule_centi;

        match rule.cognitive_level.unwrap_or(CognitiveLevel::Understand) {
            CognitiveLevel::Remember => cog_counts[0] += rule.count,
            CognitiveLevel::Understand => cog_counts[1] += rule.count,
            CognitiveLevel::Apply => cog_counts[2] += rule.count,
            CognitiveLevel::HighApply => cog_counts[3] += rule.count,
        }
    }

    if matrix.rules.is_empty() || total_q == 0 {
        penalty += 50;
        issues.push(ExamQualityIssue {
            severity: "high",
            severity_label_vi: "Cần sửa ngay",
            question_number: None,
            category_vi: "Quy tắc ma trận",
            message_vi: "Ma trận chưa có dòng quy tắc rút câu hỏi nào.".into(),
            suggestion_vi: "Thêm ít nhất một quy tắc theo Phần và mức độ nhận thức.".into(),
        });
    }

    let total_points = round2(total_centi as f64 / 100.0);
    if total_q > 0 && (total_points - 10.0).abs() > 0.05 {
        penalty += 10;
        issues.push(ExamQualityIssue {
            severity: "medium",
            severity_label_vi: "Nên kiểm tra",
            question_number: None,
            category_vi: "Tổng điểm ma trận",
            message_vi: format!(
                "Tổng điểm dự kiến theo ma trận là {total_points:.2} điểm (chênh lệch so với thang 10,00 điểm)."
            ),
            suggestion_vi: "Điều chỉnh số câu hoặc điểm mỗi câu trong ma trận để tổng đạt tròn 10 điểm."
                .into(),
        });
    }

    let pyramid = build_cognitive_pyramid(cog_counts, total_q);
    let max_drift = pyramid
        .iter()
        .map(|t| t.delta_pct.abs())
        .fold(0.0_f64, f64::max);
    if total_q >= 10 && max_drift > 25.0 {
        penalty += 8;
        issues.push(ExamQualityIssue {
            severity: "low",
            severity_label_vi: "Gợi ý tối ưu",
            question_number: None,
            category_vi: "Phân hóa nhận thức",
            message_vi: format!(
                "Tỷ lệ phân bố mức độ nhận thức lệch tối đa {:.1}% so với khung tham chiếu 40-30-20-10.",
                max_drift
            ),
            suggestion_vi: "Cân nhắc phân bổ lại tỷ lệ câu Nhận biết, Thông hiểu và Vận dụng."
                .into(),
        });
    }

    let section_points: BTreeMap<String, f64> = section_points_centi
        .into_iter()
        .map(|(k, v)| (k, round2(v as f64 / 100.0)))
        .collect();

    let quality_score_100 = (100 - penalty).clamp(0, 100) as u32;
    let readiness_tier_vi = if quality_score_100 >= 90 {
        "Ma trận chuẩn mực, cân đối"
    } else if quality_score_100 >= 75 {
        "Ma trận tốt, sẵn sàng sinh đề"
    } else {
        "Cần cân chỉnh thêm quy tắc ma trận"
    };

    let mut recommendations_vi = Vec::new();
    if issues.is_empty() {
        recommendations_vi.push(
            "Ma trận có tổng điểm tròn 10 và tỷ lệ câu hỏi hợp lý giữa các mức độ nhận thức."
                .into(),
        );
    } else {
        recommendations_vi.push(
            "Rà soát các dòng quy tắc được đánh dấu để bộ đề sinh ra đồng đều độ khó giữa các mã đề."
                .into(),
        );
    }

    MatrixBlueprintAuditReport {
        matrix_id: matrix.id.clone(),
        matrix_name: matrix.name.clone(),
        rule_count: matrix.rules.len(),
        total_planned_questions: total_q,
        total_planned_points: total_points,
        quality_score_100,
        readiness_tier_vi,
        cognitive_pyramid: pyramid,
        section_counts,
        section_points,
        issues,
        recommendations_vi,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn detects_duplicates_key_streaks_option_bias_and_a50_violations() {
        let exam: Exam = serde_json::from_value(json!({
            "id": "ex_audit_1",
            "title": "Đề kiểm tra Giải tích 12",
            "creator_id": "t1",
            "share_code": "GT12",
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z",
            "questions": [
                {
                    "id": "q1", "section": "PART_I", "question_type": "MCQ_SINGLE", "cognitive_level": "REMEMBER",
                    "content": "Cho hàm số bậc ba có đồ thị như hình vẽ hỏi số điểm cực trị là bao nhiêu?",
                    "options": ["Một điểm cực trị duy nhất trên toàn bộ tập xác định thực rất dài để kiểm tra độ lệch độ dài", "Hai", "Ba", "Bốn"],
                    "correct_index": 0, "points_centi": 250
                },
                {
                    "id": "q2", "section": "PART_I", "question_type": "MCQ_SINGLE", "cognitive_level": "REMEMBER",
                    "content": "Cho hàm số bậc ba có đồ thị như hình vẽ hỏi số điểm cực trị là bao nhiêu",
                    "options": ["1", "2", "3", "4"], "correct_index": 0, "points_centi": 250
                },
                {
                    "id": "q3", "section": "PART_I", "question_type": "MCQ_SINGLE", "cognitive_level": "UNDERSTAND",
                    "content": "Tính tích phân cơ bản trên đoạn từ không tới một của hàm đa thức",
                    "options": ["1", "2", "3", "4"], "correct_index": 0, "points_centi": 250
                },
                {
                    "id": "q4", "section": "PART_I", "question_type": "MCQ_SINGLE", "cognitive_level": "APPLY",
                    "content": "Tìm giá trị lớn nhất của biểu thức lượng giác trên đoạn đóng",
                    "options": ["1", "2", "3", "4"], "correct_index": 0, "points_centi": 200
                },
                {
                    "id": "q5", "section": "PART_III", "question_type": "SHORT_ANSWER", "cognitive_level": "HIGH_APPLY",
                    "content": "Tính thể tích khối chóp tam giác đều cạnh đáy bằng hai",
                    "accepted_answers": ["12345"], "points_centi": 50
                }
            ]
        }))
        .unwrap();

        let rep = audit_exam_quality(&exam);
        assert_eq!(rep.question_count, 5);
        assert!((rep.total_points - 10.0).abs() < 0.01);
        assert_eq!(rep.answer_key_balance.longest_same_letter_streak, 4);
        assert_eq!(rep.duplicate_pairs.len(), 1);
        assert_eq!(rep.option_length_bias_questions, vec![1]);
        assert!(rep.issues.iter().any(|i| i.category_vi == "Chuẩn ô tô A50"));

        let s = serde_json::to_string(&rep).unwrap();
        for bad in ["WASM", "MongoDB", "FPS", "JWT", "Azota"] {
            assert!(!s.contains(bad), "Forbidden term {bad}");
        }
    }
}
