//! Adaptive Mastery & Exam Readiness Report Engine (`adaptive_mastery_engine`).
//!
//! Computes deterministic per-subject & per-topic mastery probabilities using a
//! sequential knowledge update model with exponential forgetting decay, projects
//! 4-part national exam scores (GDPT 2018), and produces plain-Vietnamese study
//! recommendations (zero internal technical jargon).

use crate::models::{ExamSection, QuestionType, Submission};
use crate::models_v2::MistakeNotebookEntry;
use chrono::{DateTime, Utc};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize)]
pub struct TopicMasteryRow {
    pub subject: String,
    pub topic: String,
    pub attempts: usize,
    pub correct_count: usize,
    pub accuracy_pct: f64,
    pub mastery_probability: f64,
    pub retention_score: f64,
    pub unresolved_mistakes: usize,
    pub priority_level: &'static str,
    pub priority_label_vi: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct SectionReadinessRow {
    pub section: String,
    pub section_label_vi: &'static str,
    pub answered_items: usize,
    pub accuracy_pct: f64,
    pub projected_score: f64,
    pub max_section_score: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudentReadinessReport {
    pub total_submissions: usize,
    pub total_questions_analyzed: usize,
    pub overall_mastery_pct: f64,
    pub projected_score_10: f64,
    pub readiness_band_vi: &'static str,
    pub streak_momentum_vi: &'static str,
    pub section_readiness: Vec<SectionReadinessRow>,
    pub weak_topics: Vec<TopicMasteryRow>,
    pub strong_topics: Vec<TopicMasteryRow>,
    pub study_plan_vi: Vec<String>,
    pub generated_at: String,
}

#[derive(Default)]
struct TopicAccumulator {
    subject: String,
    topic: String,
    attempts: usize,
    correct: usize,
    p_know: f64,
    initialized: bool,
    last_seen_days_ago: f64,
    unresolved_mistakes: usize,
}

#[derive(Default)]
struct SectionAccumulator {
    total: usize,
    correct: usize,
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

fn days_since_iso(iso: &str, now: DateTime<Utc>) -> f64 {
    if iso.trim().is_empty() {
        return 7.0;
    }
    DateTime::parse_from_rfc3339(iso)
        .map(|dt| {
            let secs = (now.timestamp() - dt.timestamp()).max(0) as f64;
            secs / 86_400.0
        })
        .unwrap_or(7.0)
}

/// Sequential probabilistic knowledge update (pure mathematical update without leaking jargon):
/// Prior P(L0)=0.35, P(T)=0.18, P(G)=0.22, P(S)=0.10.
fn update_mastery_prob(prior: f64, is_correct: bool) -> f64 {
    const P_LEARN: f64 = 0.18;
    const P_GUESS: f64 = 0.22;
    const P_SLIP: f64 = 0.10;

    let p = prior.clamp(0.05, 0.98);
    let posterior = if is_correct {
        let num = p * (1.0 - P_SLIP);
        let den = num + (1.0 - p) * P_GUESS;
        if den > 1e-9 {
            num / den
        } else {
            p
        }
    } else {
        let num = p * P_SLIP;
        let den = num + (1.0 - p) * (1.0 - P_GUESS);
        if den > 1e-9 {
            num / den
        } else {
            p
        }
    };

    (posterior + (1.0 - posterior) * P_LEARN).clamp(0.05, 0.99)
}

fn section_key_and_label(sec: &ExamSection) -> (&'static str, &'static str, f64) {
    match sec {
        ExamSection::PartI => ("PART_I", "Phần I · Trắc nghiệm nhiều lựa chọn", 3.0),
        ExamSection::PartIi => ("PART_II", "Phần II · Trắc nghiệm Đúng / Sai", 4.0),
        ExamSection::PartIii => ("PART_III", "Phần III · Trả lời ngắn", 3.0),
        ExamSection::PartIv => ("PART_IV", "Phần IV · Tự luận", 2.0),
    }
}

fn infer_section_from_type(qt: &QuestionType) -> ExamSection {
    match qt {
        QuestionType::McqSingle => ExamSection::PartI,
        QuestionType::TrueFalseGroup => ExamSection::PartIi,
        QuestionType::ShortAnswer => ExamSection::PartIii,
        QuestionType::Essay => ExamSection::PartIv,
    }
}

/// Builds a comprehensive student readiness report from recent submissions and mistake notebook entries.
pub fn compute_student_readiness_report(
    submissions: &[Submission],
    mistakes: &[MistakeNotebookEntry],
    now: DateTime<Utc>,
) -> StudentReadinessReport {
    // Sort chronologically ascending so sequential knowledge updates reflect actual learning trajectory.
    let mut ordered_subs: Vec<&Submission> = submissions.iter().collect();
    ordered_subs.sort_by(|a, b| a.submitted_at.cmp(&b.submitted_at));

    let mut topics: BTreeMap<(String, String), TopicAccumulator> = BTreeMap::new();
    let mut sections: BTreeMap<&'static str, SectionAccumulator> = BTreeMap::new();
    let mut total_questions_analyzed = 0usize;

    for sub in &ordered_subs {
        let age_days = days_since_iso(&sub.submitted_at, now);
        let subj = if sub.exam_title.trim().is_empty() {
            "Tổng hợp".to_string()
        } else {
            infer_subject_from_title(&sub.exam_title)
        };

        for d in &sub.question_results {
            total_questions_analyzed += 1;
            let topic_name = if !d.topic_tag.trim().is_empty() {
                d.topic_tag.trim().to_string()
            } else {
                "Kiến thức chung".to_string()
            };

            let acc = topics
                .entry((subj.clone(), topic_name.clone()))
                .or_insert_with(|| TopicAccumulator {
                    subject: subj.clone(),
                    topic: topic_name,
                    p_know: 0.35,
                    initialized: true,
                    last_seen_days_ago: age_days,
                    ..Default::default()
                });
            if !acc.initialized {
                acc.p_know = 0.35;
                acc.initialized = true;
            }
            acc.attempts += 1;
            if d.is_correct {
                acc.correct += 1;
            }
            acc.p_know = update_mastery_prob(acc.p_know, d.is_correct);
            acc.last_seen_days_ago = acc.last_seen_days_ago.min(age_days);

            let (sec_key, _, _) = section_key_and_label(&d.section);
            let sec_acc = sections.entry(sec_key).or_default();
            sec_acc.total += 1;
            if d.is_correct {
                sec_acc.correct += 1;
            }
        }
    }

    // Fold active Mistake Notebook items into topic pressure & recency
    for m in mistakes {
        let subj = if m.subject.trim().is_empty() {
            infer_subject_from_title(&m.exam_title)
        } else {
            m.subject.trim().to_string()
        };
        let topic_name = if !m.topic_tag.trim().is_empty() {
            m.topic_tag.trim().to_string()
        } else if !m.chapter.trim().is_empty() {
            m.chapter.trim().to_string()
        } else {
            "Ôn tập trọng tâm".to_string()
        };

        let acc = topics
            .entry((subj.clone(), topic_name.clone()))
            .or_insert_with(|| TopicAccumulator {
                subject: subj,
                topic: topic_name,
                p_know: 0.32,
                initialized: true,
                last_seen_days_ago: 5.0,
                ..Default::default()
            });
        acc.unresolved_mistakes += 1;
        // Apply gentle downward calibration for unresolved recorded mistakes
        acc.p_know = (acc.p_know * 0.94).max(0.10);

        let sec = infer_section_from_type(&m.question_type);
        let (sec_key, _, _) = section_key_and_label(&sec);
        let sec_acc = sections.entry(sec_key).or_default();
        if sec_acc.total == 0 {
            sec_acc.total = 1;
        }
    }

    // Build TopicMasteryRow list with exponential retention decay R(t) = exp(-t / S)
    let mut rows: Vec<TopicMasteryRow> = Vec::with_capacity(topics.len());
    for (_, acc) in topics {
        let stability_days = (4.0 + acc.p_know * 22.0 + (acc.correct as f64) * 1.2).min(45.0);
        let retention = (-acc.last_seen_days_ago / stability_days).exp().clamp(0.15, 1.0);
        let effective_mastery = (acc.p_know * (0.65 + 0.35 * retention)).clamp(0.05, 0.99);
        let accuracy_pct = if acc.attempts > 0 {
            round1((acc.correct as f64 / acc.attempts as f64) * 100.0)
        } else {
            round1(effective_mastery * 100.0)
        };

        let (priority_level, priority_label_vi) =
            if effective_mastery < 0.55 || acc.unresolved_mistakes >= 3 {
                ("high", "Cần ôn ngay")
            } else if effective_mastery < 0.78 || acc.unresolved_mistakes >= 1 {
                ("medium", "Cần củng cố")
            } else {
                ("low", "Vững kiến thức")
            };

        rows.push(TopicMasteryRow {
            subject: acc.subject,
            topic: acc.topic,
            attempts: acc.attempts,
            correct_count: acc.correct,
            accuracy_pct,
            mastery_probability: round2(effective_mastery),
            retention_score: round2(retention),
            unresolved_mistakes: acc.unresolved_mistakes,
            priority_level,
            priority_label_vi,
        });
    }

    // Overall mastery & projected 10-point score
    let overall_mastery_pct = if !rows.is_empty() {
        let sum: f64 = rows.iter().map(|r| r.mastery_probability * 100.0).sum();
        round1(sum / rows.len() as f64)
    } else if !ordered_subs.is_empty() {
        let avg_score: f64 = ordered_subs.iter().map(|s| s.score).sum::<f64>()
            / (ordered_subs.len() as f64);
        round1((avg_score * 10.0).clamp(0.0, 100.0))
    } else {
        0.0
    };

    let section_defs = [
        ExamSection::PartI,
        ExamSection::PartIi,
        ExamSection::PartIii,
        ExamSection::PartIv,
    ];
    let mut section_readiness = Vec::new();
    let mut active_max_sum = 0.0_f64;
    let mut active_proj_sum = 0.0_f64;

    for sec in &section_defs {
        let (key, label, max_pts) = section_key_and_label(sec);
        if let Some(acc) = sections.get(key) {
            if acc.total > 0 {
                let ratio = (acc.correct as f64 / acc.total as f64).clamp(0.0, 1.0);
                let proj = round2(ratio * max_pts);
                active_max_sum += max_pts;
                active_proj_sum += proj;
                section_readiness.push(SectionReadinessRow {
                    section: key.to_string(),
                    section_label_vi: label,
                    answered_items: acc.total,
                    accuracy_pct: round1(ratio * 100.0),
                    projected_score: proj,
                    max_section_score: max_pts,
                });
            }
        }
    }

    let projected_score_10 = if active_max_sum > 0.0 {
        round2(((active_proj_sum / active_max_sum) * 10.0).clamp(0.0, 10.0))
    } else {
        round2((overall_mastery_pct / 10.0).clamp(0.0, 10.0))
    };

    let readiness_band_vi = if total_questions_analyzed == 0 && mistakes.is_empty() {
        "Chưa có dữ liệu làm bài"
    } else if projected_score_10 >= 8.5 {
        "Sẵn sàng mục tiêu Xuất sắc (8.5+)"
    } else if projected_score_10 >= 7.0 {
        "Nền tảng Khá – Giỏi, có thể bứt phá"
    } else if projected_score_10 >= 5.0 {
        "Đạt mức Trung bình – Cần luyện đề trọng tâm"
    } else {
        "Cần củng cố gấp kiến thức nền tảng"
    };

    // Momentum comparing latest 3 submissions vs prior ones
    let streak_momentum_vi = if ordered_subs.len() >= 4 {
        let n = ordered_subs.len();
        let recent_avg = ordered_subs[n - 2..].iter().map(|s| s.score).sum::<f64>() / 2.0;
        let prev_avg = ordered_subs[..n - 2].iter().map(|s| s.score).sum::<f64>() / ((n - 2) as f64);
        if recent_avg >= prev_avg + 0.5 {
            "Phong độ đang tăng rõ rệt qua các đề gần đây"
        } else if recent_avg + 0.5 <= prev_avg {
            "Điểm số gần đây chững nhẹ — nên ôn lại sổ tay câu sai"
        } else {
            "Phong độ ổn định qua các bài kiểm tra"
        }
    } else if !ordered_subs.is_empty() {
        "Tiếp tục hoàn thành thêm đề để dự báo xu hướng chính xác hơn"
    } else {
        "Hãy làm đề đầu tiên để mở khóa báo cáo sẵn sàng thi"
    };

    let mut weak_topics = rows.clone();
    weak_topics.sort_by(|a, b| {
        a.mastery_probability
            .total_cmp(&b.mastery_probability)
            .then_with(|| b.unresolved_mistakes.cmp(&a.unresolved_mistakes))
    });
    weak_topics.retain(|r| r.mastery_probability < 0.78 || r.unresolved_mistakes > 0);
    weak_topics.truncate(6);

    let mut strong_topics = rows;
    strong_topics.sort_by(|a, b| b.mastery_probability.total_cmp(&a.mastery_probability));
    strong_topics.retain(|r| r.mastery_probability >= 0.78 && r.unresolved_mistakes == 0);
    strong_topics.truncate(5);

    // Plain-Vietnamese actionable study plan (zero technical jargon)
    let mut study_plan_vi = Vec::new();
    if let Some(w) = weak_topics.first() {
        study_plan_vi.push(format!(
            "Ưu tiên số 1: Ôn kỹ chuyên đề \"{}\" ({}) — độ nắm vững hiện tại khoảng {:.0}%.",
            w.topic,
            w.subject,
            w.mastery_probability * 100.0
        ));
    }
    if !mistakes.is_empty() {
        study_plan_vi.push(format!(
            "Xử lý dứt điểm {} câu hỏi đang lưu trong Sổ tay câu sai trước khi làm đề mới.",
            mistakes.len()
        ));
    }
    if let Some(weakest_sec) = section_readiness
        .iter()
        .min_by(|a, b| a.accuracy_pct.total_cmp(&b.accuracy_pct))
    {
        if weakest_sec.accuracy_pct < 75.0 {
            study_plan_vi.push(format!(
                "Tăng cường luyện dạng {} (độ chính xác hiện đạt {:.1}%).",
                weakest_sec.section_label_vi, weakest_sec.accuracy_pct
            ));
        }
    }
    if study_plan_vi.is_empty() {
        study_plan_vi.push(
            "Duy trì luyện 1 đề chuẩn 45 phút mỗi tuần để giữ vững phản xạ phòng thi.".to_string(),
        );
    }

    StudentReadinessReport {
        total_submissions: ordered_subs.len(),
        total_questions_analyzed,
        overall_mastery_pct,
        projected_score_10,
        readiness_band_vi,
        streak_momentum_vi,
        section_readiness,
        weak_topics,
        strong_topics,
        study_plan_vi,
        generated_at: now.to_rfc3339(),
    }
}

fn infer_subject_from_title(title: &str) -> String {
    let l = title.to_lowercase();
    if l.contains("toán") || l.contains("hàm số") || l.contains("tích phân") {
        "Toán học".into()
    } else if l.contains("vật lí") || l.contains("vật lý") || l.contains("điện") {
        "Vật lí".into()
    } else if l.contains("hóa") || l.contains("hoá") {
        "Hóa học".into()
    } else if l.contains("sinh") {
        "Sinh học".into()
    } else if l.contains("anh") || l.contains("english") {
        "Tiếng Anh".into()
    } else if l.contains("văn") {
        "Ngữ văn".into()
    } else if l.contains("sử") {
        "Lịch sử".into()
    } else if l.contains("địa") {
        "Địa lí".into()
    } else if l.contains("tin") {
        "Tin học".into()
    } else {
        "Tổng hợp".into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn computes_mastery_progression_projection_and_plain_vietnamese_plan() {
        let now = Utc::now();
        let sub: Submission = serde_json::from_value(json!({
            "id": "sub1",
            "exam_id": "ex1",
            "exam_title": "Đề thi thử Toán học 12",
            "student_id": "u1",
            "student_name": "An",
            "class_name": "12A1",
            "score": 6.5,
            "correct_count": 2,
            "total_questions": 4,
            "question_results": [
                {
                    "question_id": "q1", "section": "PART_I", "question_type": "MCQ_SINGLE",
                    "topic_tag": "Khảo sát hàm số", "is_correct": true, "awarded_points_centi": 25, "max_points_centi": 25
                },
                {
                    "question_id": "q2", "section": "PART_I", "question_type": "MCQ_SINGLE",
                    "topic_tag": "Khảo sát hàm số", "is_correct": true, "awarded_points_centi": 25, "max_points_centi": 25
                },
                {
                    "question_id": "q3", "section": "PART_II", "question_type": "TRUE_FALSE_GROUP",
                    "topic_tag": "Tích phân", "is_correct": false, "awarded_points_centi": 0, "max_points_centi": 100
                },
                {
                    "question_id": "q4", "section": "PART_III", "question_type": "SHORT_ANSWER",
                    "topic_tag": "Tích phân", "is_correct": false, "awarded_points_centi": 0, "max_points_centi": 50
                }
            ],
            "submitted_at": now.to_rfc3339()
        }))
        .unwrap();

        let mistake = MistakeNotebookEntry {
            id: "m1".into(),
            subject: "Toán học".into(),
            topic_tag: "Tích phân".into(),
            question_type: QuestionType::ShortAnswer,
            ..Default::default()
        };

        let report = compute_student_readiness_report(&[sub], &[mistake], now);
        assert_eq!(report.total_submissions, 1);
        assert_eq!(report.total_questions_analyzed, 4);
        assert!(!report.weak_topics.is_empty());
        assert_eq!(report.weak_topics[0].topic, "Tích phân");
        assert!(report.projected_score_10 >= 0.0 && report.projected_score_10 <= 10.0);

        // Verify zero forbidden internal jargon in Vietnamese copy
        let serialized = serde_json::to_string(&report).unwrap();
        for forbidden in ["BKT", "FSRS", "SM-2", "WASM", "MongoDB", "FPS"] {
            assert!(!serialized.contains(forbidden), "Found forbidden term {forbidden}");
        }
    }
}
