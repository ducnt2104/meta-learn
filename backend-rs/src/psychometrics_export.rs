//! Classical Test Theory (CTT) Psychometric Item-Analysis & Exam Gradebook CSV/HTML Engine.
//!
//! Computes authentic educational measurement metrics server-side in Rust (`backend-rs`)
//! with bounded memory (<256MB Render budget):
//! - Item difficulty index `p_i` (proportion answering correctly)
//! - Upper-27% vs Lower-27% discrimination index `D_i`
//! - Point-biserial correlation `r_pb` between item score and total exam score
//! - Cronbach's Alpha reliability coefficient `alpha`
//! - Distractor analysis & Vietnamese pedagogical recommendations
//! - RFC-4180 UTF-8 BOM formula-safe CSV exam gradebook export

use crate::export_engine::normalize_submission_score_10;
use crate::models::{Exam, Submission};
use serde::Serialize;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize)]
pub struct PsychometricItemMetric {
    pub question_id: String,
    pub order: usize,
    pub section: String,
    pub question_type: String,
    pub content_preview: String,
    pub attempts: usize,
    pub difficulty_p: f64,
    pub difficulty_tier_vi: String,
    pub discrimination_d: f64,
    pub point_biserial_r: f64,
    pub quality_tier_vi: String,
    pub distractor_counts: Vec<usize>,
    pub recommendation_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExamPsychometricsReport {
    pub exam_id: String,
    pub exam_title: String,
    pub submission_count: usize,
    pub question_count: usize,
    pub mean_score_10: f64,
    pub std_dev_10: f64,
    pub median_score_10: f64,
    pub cronbach_alpha: Option<f64>,
    pub reliability_label_vi: String,
    pub items: Vec<PsychometricItemMetric>,
}

fn round3(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 1000.0).round() / 1000.0
}

fn round2(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 100.0).round() / 100.0
}

fn sanitize_csv_formula(raw: &str) -> String {
    if raw.starts_with(|c: char| matches!(c, '=' | '+' | '-' | '@' | '\t' | '\r')) {
        format!("'{raw}")
    } else {
        raw.to_string()
    }
}

fn escape_csv_cell(raw: &str) -> String {
    let safe = sanitize_csv_formula(raw);
    if safe.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", safe.replace('"', "\"\""))
    } else {
        safe
    }
}

fn classify_difficulty_vi(p: f64) -> &'static str {
    if p >= 0.85 {
        "Rất dễ"
    } else if p >= 0.65 {
        "Dễ – Vừa sức"
    } else if p >= 0.40 {
        "Trung bình chuẩn"
    } else if p >= 0.20 {
        "Khó (Vận dụng)"
    } else {
        "Rất khó (Phân hóa cao)"
    }
}

fn classify_discrimination_vi(d: f64, r_pb: f64) -> (&'static str, &'static str) {
    let signal = if r_pb.is_finite() && r_pb.abs() > 1e-4 {
        r_pb
    } else {
        d
    };
    if signal >= 0.35 {
        (
            "Phân hóa xuất sắc",
            "Giữ nguyên vào ngân hàng đề chuẩn; phân loại tốt học sinh khá – giỏi.",
        )
    } else if signal >= 0.20 {
        (
            "Phân hóa tốt",
            "Câu hỏi đạt chuẩn khảo thí, phù hợp sử dụng trong đề kiểm tra định kỳ.",
        )
    } else if signal >= 0.08 {
        (
            "Phân hóa trung bình",
            "Có thể tinh chỉnh phương án nhiễu để tăng độ phân hóa.",
        )
    } else if signal >= 0.0 {
        (
            "Phân hóa thấp",
            "Nên rà soát độ rõ ràng của câu dẫn hoặc điều chỉnh mức độ kiến thức.",
        )
    } else {
        (
            "Cảnh báo phân hóa âm",
            "Học sinh điểm cao làm sai nhiều hơn nhóm điểm thấp — cần kiểm tra lại đáp án chuẩn.",
        )
    }
}

fn classify_alpha_vi(alpha: Option<f64>) -> &'static str {
    match alpha {
        None => "Cần tối thiểu 2 bài nộp và 2 câu hỏi để tính độ tin cậy",
        Some(a) if a >= 0.85 => "Độ tin cậy rất cao (Chuẩn khảo thí)",
        Some(a) if a >= 0.70 => "Độ tin cậy tốt",
        Some(a) if a >= 0.55 => "Độ tin cậy khá (Chấp nhận được cho kiểm tra ngắn)",
        Some(_) => "Độ tin cậy thấp — nên tăng số câu hỏi hoặc cân bằng độ khó",
    }
}

/// Computes full Classical Test Theory psychometrics for an exam and its submissions.
pub fn compute_exam_psychometrics(exam: &Exam, submissions: &[Submission]) -> ExamPsychometricsReport {
    let n_subs = submissions.len();
    let n_qs = exam.questions.len();

    let total_scores: Vec<f64> = submissions
        .iter()
        .map(normalize_submission_score_10)
        .collect();
    let mean_10 = if n_subs > 0 {
        total_scores.iter().sum::<f64>() / n_subs as f64
    } else {
        0.0
    };
    let var_total = if n_subs > 1 {
        total_scores
            .iter()
            .map(|&s| (s - mean_10).powi(2))
            .sum::<f64>()
            / n_subs as f64
    } else {
        0.0
    };
    let std_dev_10 = var_total.sqrt();

    let mut sorted_scores = total_scores.clone();
    sorted_scores.sort_by(|a, b| a.total_cmp(b));
    let median_10 = if sorted_scores.is_empty() {
        0.0
    } else if sorted_scores.len() % 2 == 1 {
        sorted_scores[sorted_scores.len() / 2]
    } else {
        0.5 * (sorted_scores[sorted_scores.len() / 2 - 1] + sorted_scores[sorted_scores.len() / 2])
    };

    // Rank submission indices descending by total score for Upper-27% / Lower-27% groups
    let mut ranked_indices: Vec<usize> = (0..n_subs).collect();
    ranked_indices.sort_by(|&a, &b| total_scores[b].total_cmp(&total_scores[a]));
    let group_k = ((n_subs as f64) * 0.27).ceil() as usize;
    let group_k = group_k.min(n_subs / 2);

    // Pre-index each submission's question_results by question_id
    let per_sub_maps: Vec<HashMap<&str, (f64, Option<usize>)>> = submissions
        .iter()
        .map(|sub| {
            let mut m = HashMap::with_capacity(sub.question_results.len());
            for qr in &sub.question_results {
                let norm_item = if qr.max_points_centi > 0 {
                    (qr.awarded_points_centi as f64 / qr.max_points_centi as f64).clamp(0.0, 1.0)
                } else if qr.is_correct {
                    1.0
                } else {
                    0.0
                };
                m.insert(qr.question_id.as_str(), (norm_item, qr.selected_index));
            }
            m
        })
        .collect();

    let mut sum_item_vars = 0.0;
    let mut items_out = Vec::with_capacity(n_qs);

    for (q_idx, q) in exam.questions.iter().enumerate() {
        let mut item_vals = Vec::with_capacity(n_subs);
        let mut distractor_counts = vec![0usize; q.options.len().max(4)];
        let mut attempts = 0usize;

        for map in &per_sub_maps {
            if let Some(&(val, sel_opt)) = map.get(q.id.as_str()) {
                attempts += 1;
                item_vals.push(val);
                if let Some(opt_i) = sel_opt {
                    if opt_i < distractor_counts.len() {
                        distractor_counts[opt_i] += 1;
                    }
                }
            } else {
                item_vals.push(0.0);
            }
        }

        let p = if n_subs > 0 {
            item_vals.iter().sum::<f64>() / n_subs as f64
        } else {
            0.0
        };
        let item_var = if n_subs > 1 {
            item_vals.iter().map(|&v| (v - p).powi(2)).sum::<f64>() / n_subs as f64
        } else {
            0.0
        };
        sum_item_vars += item_var;

        // Upper-27% vs Lower-27% discrimination index D
        let disc_d = if group_k > 0 {
            let upper_avg = ranked_indices[..group_k]
                .iter()
                .map(|&si| item_vals[si])
                .sum::<f64>()
                / group_k as f64;
            let lower_avg = ranked_indices[n_subs - group_k..]
                .iter()
                .map(|&si| item_vals[si])
                .sum::<f64>()
                / group_k as f64;
            upper_avg - lower_avg
        } else {
            0.0
        };

        // Pearson / Point-biserial correlation with total score
        let r_pb = if n_subs > 1 && item_var > 1e-9 && var_total > 1e-9 {
            let cov: f64 = (0..n_subs)
                .map(|i| (item_vals[i] - p) * (total_scores[i] - mean_10))
                .sum::<f64>()
                / n_subs as f64;
            (cov / (item_var.sqrt() * std_dev_10)).clamp(-1.0, 1.0)
        } else {
            0.0
        };

        let (quality_vi, rec_vi) = classify_discrimination_vi(disc_d, r_pb);
        let preview: String = q
            .content
            .replace('\n', " ")
            .chars()
            .take(120)
            .collect();

        items_out.push(PsychometricItemMetric {
            question_id: q.id.clone(),
            order: q_idx + 1,
            section: format!("{:?}", q.section),
            question_type: format!("{:?}", q.question_type),
            content_preview: preview,
            attempts,
            difficulty_p: round3(p),
            difficulty_tier_vi: classify_difficulty_vi(p).to_string(),
            discrimination_d: round3(disc_d),
            point_biserial_r: round3(r_pb),
            quality_tier_vi: quality_vi.to_string(),
            distractor_counts,
            recommendation_vi: rec_vi.to_string(),
        });
    }

    // Cronbach's Alpha using unit-scaled item sum variance
    let cronbach_alpha = if n_qs >= 2 && n_subs >= 2 {
        let sum_totals: Vec<f64> = (0..n_subs)
            .map(|si| {
                exam.questions
                    .iter()
                    .map(|q| per_sub_maps[si].get(q.id.as_str()).map(|x| x.0).unwrap_or(0.0))
                    .sum::<f64>()
            })
            .collect();
        let m_sum = sum_totals.iter().sum::<f64>() / n_subs as f64;
        let var_sum = sum_totals
            .iter()
            .map(|&s| (s - m_sum).powi(2))
            .sum::<f64>()
            / n_subs as f64;
        if var_sum > 1e-9 {
            let k = n_qs as f64;
            let raw_alpha = (k / (k - 1.0)) * (1.0 - (sum_item_vars / var_sum));
            Some(round3(raw_alpha.clamp(-1.0, 1.0)))
        } else {
            None
        }
    } else {
        None
    };

    ExamPsychometricsReport {
        exam_id: exam.id.clone(),
        exam_title: exam.title.clone(),
        submission_count: n_subs,
        question_count: n_qs,
        mean_score_10: round2(mean_10),
        std_dev_10: round2(std_dev_10),
        median_score_10: round2(median_10),
        cronbach_alpha,
        reliability_label_vi: classify_alpha_vi(cronbach_alpha).to_string(),
        items: items_out,
    }
}

/// Builds a UTF-8 BOM formula-safe CSV exam gradebook directly from submissions.
pub fn build_exam_gradebook_csv(exam: &Exam, submissions: &[Submission]) -> String {
    let mut rows: Vec<(f64, u64, &Submission)> = submissions
        .iter()
        .map(|s| (normalize_submission_score_10(s), s.effective_duration_ms() / 1000, s))
        .collect();
    rows.sort_by(|a, b| b.0.total_cmp(&a.0).then_with(|| a.1.cmp(&b.1)));

    let mut lines = Vec::with_capacity(rows.len() + 2);
    lines.push(
        [
            "Hạng",
            "Mã đề con",
            "Họ tên học sinh",
            "Lớp",
            "Điểm (thang 10)",
            "Số câu đúng",
            "Tổng câu",
            "Thời gian (giây)",
            "Cảnh báo chuyển tab",
            "Thời điểm nộp",
        ]
        .iter()
        .map(|h| escape_csv_cell(h))
        .collect::<Vec<_>>()
        .join(","),
    );

    for (rank_idx, (score10, dur_s, sub)) in rows.into_iter().enumerate() {
        let name = if !sub.student_name.trim().is_empty() {
            sub.student_name.as_str()
        } else {
            "Thí sinh"
        };
        let cls = sub.class_name.as_str();
        let sub_code = sub.sub_exam_code.as_deref().unwrap_or(&exam.share_code);
        let cols = [
            (rank_idx + 1).to_string(),
            sub_code.to_string(),
            name.to_string(),
            cls.to_string(),
            format!("{:.2}", score10),
            sub.correct_count.to_string(),
            sub.total_questions.max(exam.questions.len()).to_string(),
            dur_s.to_string(),
            sub.tab_switch_count.to_string(),
            sub.submitted_at.clone(),
        ];
        lines.push(cols.iter().map(|c| escape_csv_cell(c)).collect::<Vec<_>>().join(","));
    }

    format!("\u{FEFF}{}", lines.join("\r\n"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn sample_exam_and_subs() -> (Exam, Vec<Submission>) {
        let exam: Exam = serde_json::from_value(json!({
            "id": "ex_psy_1",
            "title": "Kiểm tra Toán 12",
            "creator_id": "t1",
            "share_code": "TOAN12",
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z",
            "questions": [
                { "id": "q1", "content": "Câu hỏi 1", "options": ["A", "B", "C", "D"], "correct_index": 0, "section": "PART_I", "question_type": "MCQ_SINGLE", "points_centi": 100 },
                { "id": "q2", "content": "Câu hỏi 2", "options": ["A", "B", "C", "D"], "correct_index": 0, "section": "PART_I", "question_type": "MCQ_SINGLE", "points_centi": 100 },
                { "id": "q3", "content": "Câu hỏi 3", "options": ["A", "B", "C", "D"], "correct_index": 0, "section": "PART_I", "question_type": "MCQ_SINGLE", "points_centi": 100 }
            ]
        }))
        .expect("valid sample exam");

        let make_sub = |id: &str, name: &str, flags: [bool; 3]| -> Submission {
            let correct = flags.iter().filter(|&&b| b).count();
            let qrs: Vec<_> = flags
                .iter()
                .enumerate()
                .map(|(idx, &ok)| {
                    json!({
                        "question_id": format!("q{}", idx + 1),
                        "is_correct": ok,
                        "selected_index": if ok { 0 } else { 1 },
                        "awarded_points_centi": if ok { 100 } else { 0 },
                        "max_points_centi": 100
                    })
                })
                .collect();
            serde_json::from_value(json!({
                "id": id,
                "exam_id": "ex_psy_1",
                "student_name": name,
                "class_name": "12A1",
                "score": (correct as f64 / 3.0) * 10.0,
                "correct_count": correct,
                "total_questions": 3,
                "question_results": qrs
            }))
            .expect("valid sample submission")
        };

        let subs = vec![
            make_sub("s1", "An", [true, true, true]),
            make_sub("s2", "Bình", [true, true, false]),
            make_sub("s3", "=Malicious()", [true, false, false]),
            make_sub("s4", "Dung", [false, false, false]),
        ];
        (exam, subs)
    }

    #[test]
    fn computes_ctt_psychometrics_and_formula_safe_csv() {
        let (exam, subs) = sample_exam_and_subs();
        let report = compute_exam_psychometrics(&exam, &subs);
        assert_eq!(report.submission_count, 4);
        assert_eq!(report.question_count, 3);
        assert!((report.mean_score_10 - 5.0).abs() < 0.05);
        assert!(report.cronbach_alpha.unwrap_or(0.0) > 0.5);
        assert!(report.items[0].difficulty_p > report.items[2].difficulty_p);
        assert!(report.items[1].point_biserial_r > 0.5);

        let csv = build_exam_gradebook_csv(&exam, &subs);
        assert!(csv.starts_with('\u{FEFF}'));
        assert!(csv.contains("'=Malicious()"));
    }
}
