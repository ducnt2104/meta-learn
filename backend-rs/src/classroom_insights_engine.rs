//! Classroom Cohort Learning Insights & Early-Warning Support Engine (`classroom_insights_engine`).
//!
//! Aggregates student roster, class assignments, essay/exam submissions, and directive
//! acknowledgements into an actionable plain-Vietnamese teaching dashboard report:
//! - Per-student completion rate, on-time rate, late/missing counts, directive ack rate,
//!   average 10-point score, score trajectory delta, and early-warning support tier
//! - Per-assignment submission & score summary
//! - 5-tier class academic distribution & priority teacher interventions
//!
//! 100% plain Vietnamese UI copy — zero internal technical jargon.

use crate::models::{Classroom, Submission, User};
use crate::models_v25::{
    AssignmentKind, ClassAssignment, ClassPost, ClassSubmission, ClassSubmissionStatus,
};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Serialize)]
pub struct StudentCohortInsight {
    pub student_id: String,
    pub full_name: String,
    pub username: String,
    pub assigned_count: usize,
    pub submitted_count: usize,
    pub on_time_count: usize,
    pub late_count: usize,
    pub missing_count: usize,
    pub completion_rate_pct: f64,
    pub directive_ack_rate_pct: f64,
    pub average_score_10: Option<f64>,
    pub momentum_delta: Option<f64>,
    pub risk_tier: &'static str,
    pub risk_label_vi: &'static str,
    pub support_suggestion_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AssignmentInsightRow {
    pub assignment_id: String,
    pub title: String,
    pub kind_label_vi: &'static str,
    pub assigned_students: usize,
    pub submitted_students: usize,
    pub late_students: usize,
    pub completion_rate_pct: f64,
    pub average_score_10: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AcademicTierBucket {
    pub tier_key: &'static str,
    pub label_vi: &'static str,
    pub count: usize,
    pub pct: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ClassroomLearningInsightsReport {
    pub class_id: String,
    pub class_name: String,
    pub total_students: usize,
    pub total_assignments: usize,
    pub total_directives: usize,
    pub class_completion_rate_pct: f64,
    pub class_average_score_10: Option<f64>,
    pub at_risk_count: usize,
    pub watch_count: usize,
    pub thriving_count: usize,
    pub academic_distribution: Vec<AcademicTierBucket>,
    pub assignment_insights: Vec<AssignmentInsightRow>,
    pub student_insights: Vec<StudentCohortInsight>,
    pub priority_actions_vi: Vec<String>,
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

fn is_assigned_to(a: &ClassAssignment, student_id: &str) -> bool {
    a.target_student_ids.is_empty() || a.target_student_ids.iter().any(|id| id == student_id)
}

/// Computes comprehensive cohort learning & early-warning insights for a `Classroom`.
pub fn compute_classroom_learning_insights(
    classroom: &Classroom,
    students: &[User],
    assignments: &[ClassAssignment],
    class_submissions: &[ClassSubmission],
    exam_submissions: &[Submission],
    posts: &[ClassPost],
) -> ClassroomLearningInsightsReport {
    // Index essay/class submissions by (assignment_id, student_id) keeping latest/highest
    let mut class_sub_map: HashMap<(&str, &str), &ClassSubmission> = HashMap::new();
    for s in class_submissions {
        let key = (s.assignment_id.as_str(), s.student_id.as_str());
        class_sub_map
            .entry(key)
            .and_modify(|prev| {
                if s.submitted_at > prev.submitted_at {
                    *prev = s;
                }
            })
            .or_insert(s);
    }

    // Index linked exam submissions by (exam_id, student_id) keeping highest score
    let mut exam_sub_map: HashMap<(&str, &str), &Submission> = HashMap::new();
    for s in exam_submissions {
        if let Some(ref sid) = s.student_id {
            let key = (s.exam_id.as_str(), sid.as_str());
            exam_sub_map
                .entry(key)
                .and_modify(|prev| {
                    if s.score > prev.score {
                        *prev = s;
                    }
                })
                .or_insert(s);
        }
    }

    // Count required-acknowledgement directive posts per student
    let directive_posts: Vec<&ClassPost> = posts.iter().filter(|p| p.require_ack).collect();
    let total_directives = directive_posts.len();
    let mut ack_counts: HashMap<&str, usize> = HashMap::new();
    for p in &directive_posts {
        let mut seen_in_post = HashSet::new();
        for ack in &p.acknowledgements {
            if seen_in_post.insert(ack.user_id.as_str()) {
                *ack_counts.entry(ack.user_id.as_str()).or_insert(0) += 1;
            }
        }
    }

    // Per-assignment accumulators
    struct AssignAcc {
        assigned: usize,
        submitted: usize,
        late: usize,
        scores: Vec<f64>,
    }
    let mut assign_acc: HashMap<&str, AssignAcc> = assignments
        .iter()
        .map(|a| {
            (
                a.id.as_str(),
                AssignAcc {
                    assigned: 0,
                    submitted: 0,
                    late: 0,
                    scores: Vec::new(),
                },
            )
        })
        .collect();

    // Sort assignments chronologically so momentum slope compares earlier vs recent scores
    let mut ordered_assignments: Vec<&ClassAssignment> = assignments.iter().collect();
    ordered_assignments.sort_by(|a, b| a.created_at.cmp(&b.created_at));

    let mut student_insights: Vec<StudentCohortInsight> = Vec::with_capacity(students.len());
    let mut all_assigned_slots = 0usize;
    let mut all_submitted_slots = 0usize;
    let mut all_student_avgs: Vec<f64> = Vec::new();

    let mut at_risk_count = 0usize;
    let mut watch_count = 0usize;
    let mut thriving_count = 0usize;

    let mut tier_xs = 0usize;
    let mut tier_gioi = 0usize;
    let mut tier_kha = 0usize;
    let mut tier_tb = 0usize;
    let mut tier_yeu = 0usize;

    for stu in students {
        let sid = stu.id.as_str();
        let mut assigned_count = 0usize;
        let mut submitted_count = 0usize;
        let mut on_time_count = 0usize;
        let mut late_count = 0usize;
        let mut chrono_scores: Vec<f64> = Vec::new();

        for a in &ordered_assignments {
            if !is_assigned_to(a, sid) {
                continue;
            }
            assigned_count += 1;
            all_assigned_slots += 1;
            if let Some(acc) = assign_acc.get_mut(a.id.as_str()) {
                acc.assigned += 1;
            }

            let mut did_submit = false;
            let mut is_late = false;
            let mut score_10: Option<f64> = None;

            if a.kind == AssignmentKind::Exam {
                if let Some(ref eid) = a.exam_id {
                    if let Some(es) = exam_sub_map.get(&(eid.as_str(), sid)) {
                        did_submit = true;
                        score_10 = Some(es.score.clamp(0.0, 10.0));
                        if let Some(ref due) = a.due_at {
                            if !due.is_empty() && es.submitted_at.as_str() > due.as_str() {
                                is_late = true;
                            }
                        }
                    }
                }
            }

            if !did_submit {
                if let Some(cs) = class_sub_map.get(&(a.id.as_str(), sid)) {
                    if cs.status != ClassSubmissionStatus::InProgress {
                        did_submit = true;
                        is_late = cs.status == ClassSubmissionStatus::Late;
                        if let Some(sc) = cs.score_centi {
                            let max_c = cs.max_score_centi.max(1);
                            score_10 = Some(((sc as f64 / max_c as f64) * 10.0).clamp(0.0, 10.0));
                        }
                    }
                }
            }

            if did_submit {
                submitted_count += 1;
                all_submitted_slots += 1;
                if is_late {
                    late_count += 1;
                } else {
                    on_time_count += 1;
                }
                if let Some(acc) = assign_acc.get_mut(a.id.as_str()) {
                    acc.submitted += 1;
                    if is_late {
                        acc.late += 1;
                    }
                    if let Some(s10) = score_10 {
                        acc.scores.push(s10);
                    }
                }
                if let Some(s10) = score_10 {
                    chrono_scores.push(s10);
                }
            }
        }

        let missing_count = assigned_count.saturating_sub(submitted_count);
        let completion_rate_pct = if assigned_count > 0 {
            round1((submitted_count as f64 / assigned_count as f64) * 100.0)
        } else {
            100.0
        };

        let acked = ack_counts.get(sid).copied().unwrap_or(0);
        let directive_ack_rate_pct = if total_directives > 0 {
            round1((acked as f64 / total_directives as f64) * 100.0)
        } else {
            100.0
        };

        let average_score_10 = if !chrono_scores.is_empty() {
            let avg = chrono_scores.iter().sum::<f64>() / chrono_scores.len() as f64;
            let r = round2(avg);
            all_student_avgs.push(r);
            if r >= 9.0 {
                tier_xs += 1;
            } else if r >= 8.0 {
                tier_gioi += 1;
            } else if r >= 6.5 {
                tier_kha += 1;
            } else if r >= 5.0 {
                tier_tb += 1;
            } else {
                tier_yeu += 1;
            }
            Some(r)
        } else {
            None
        };

        let momentum_delta = if chrono_scores.len() >= 2 {
            let split = chrono_scores.len() / 2;
            let first_avg = chrono_scores[..split].iter().sum::<f64>() / split as f64;
            let second_avg = chrono_scores[split..].iter().sum::<f64>()
                / (chrono_scores.len() - split) as f64;
            Some(round2(second_avg - first_avg))
        } else {
            None
        };

        let low_score = average_score_10.map(|s| s < 5.0).unwrap_or(false);
        let med_score = average_score_10.map(|s| s < 6.5).unwrap_or(false);
        let sharp_drop = momentum_delta.map(|d| d <= -1.5).unwrap_or(false);

        let (risk_tier, risk_label_vi, support_suggestion_vi) = if low_score
            || (assigned_count >= 2 && completion_rate_pct < 50.0)
            || missing_count >= 3
        {
            at_risk_count += 1;
            (
                "can_ho_tro_ngay",
                "Cần hỗ trợ ngay",
                if missing_count >= 2 {
                    format!(
                        "Học sinh đang thiếu {missing_count} bài tập — nên nhắn nhắc trực tiếp và giao bài ôn cơ bản."
                    )
                } else {
                    "Điểm trung bình dưới 5,0 — nên trao đổi riêng và hướng dẫn ôn lại Sổ tay câu sai."
                        .into()
                },
            )
        } else if med_score || sharp_drop || late_count >= 2 || (assigned_count > 0 && completion_rate_pct < 80.0) {
            watch_count += 1;
            (
                "can_theo_doi",
                "Cần theo dõi",
                if sharp_drop {
                    "Điểm các bài gần đây có dấu hiệu giảm — nên kiểm tra lại phần kiến thức vừa học."
                        .into()
                } else {
                    "Cần nhắc duy trì tiến độ nộp bài đúng hạn và luyện thêm câu hỏi vận dụng."
                        .into()
                },
            )
        } else {
            thriving_count += 1;
            (
                "vung_vang",
                "Học tập ổn định",
                "Duy trì phong độ tốt, có thể giao thêm bài nâng cao để bứt phá.".into(),
            )
        };

        student_insights.push(StudentCohortInsight {
            student_id: stu.id.clone(),
            full_name: stu.full_name.clone(),
            username: stu.username.clone(),
            assigned_count,
            submitted_count,
            on_time_count,
            late_count,
            missing_count,
            completion_rate_pct,
            directive_ack_rate_pct,
            average_score_10,
            momentum_delta,
            risk_tier,
            risk_label_vi,
            support_suggestion_vi,
        });
    }

    // Sort students so at-risk appear first for teacher triage
    student_insights.sort_by(|a, b| {
        let rank = |t: &str| match t {
            "can_ho_tro_ngay" => 0,
            "can_theo_doi" => 1,
            _ => 2,
        };
        rank(a.risk_tier)
            .cmp(&rank(b.risk_tier))
            .then_with(|| a.completion_rate_pct.total_cmp(&b.completion_rate_pct))
    });

    let assignment_insights: Vec<AssignmentInsightRow> = ordered_assignments
        .iter()
        .map(|a| {
            let acc = &assign_acc[a.id.as_str()];
            let comp = if acc.assigned > 0 {
                round1((acc.submitted as f64 / acc.assigned as f64) * 100.0)
            } else {
                0.0
            };
            let avg = if !acc.scores.is_empty() {
                Some(round2(acc.scores.iter().sum::<f64>() / acc.scores.len() as f64))
            } else {
                None
            };
            AssignmentInsightRow {
                assignment_id: a.id.clone(),
                title: a.title.clone(),
                kind_label_vi: match a.kind {
                    AssignmentKind::Exam => "Đề kiểm tra",
                    AssignmentKind::Essay => "Bài tập tự luận",
                },
                assigned_students: acc.assigned,
                submitted_students: acc.submitted,
                late_students: acc.late,
                completion_rate_pct: comp,
                average_score_10: avg,
            }
        })
        .collect();

    let scored_students = all_student_avgs.len();
    let mk_tier = |key: &'static str, lbl: &'static str, cnt: usize| AcademicTierBucket {
        tier_key: key,
        label_vi: lbl,
        count: cnt,
        pct: if scored_students > 0 {
            round1((cnt as f64 / scored_students as f64) * 100.0)
        } else {
            0.0
        },
    };
    let academic_distribution = vec![
        mk_tier("xuat_sac", "Xuất sắc (9.0 – 10)", tier_xs),
        mk_tier("gioi", "Giỏi (8.0 – 8.9)", tier_gioi),
        mk_tier("kha", "Khá (6.5 – 7.9)", tier_kha),
        mk_tier("trung_binh", "Trung bình (5.0 – 6.4)", tier_tb),
        mk_tier("can_co_gang", "Cần cố gắng (< 5.0)", tier_yeu),
    ];

    let class_completion_rate_pct = if all_assigned_slots > 0 {
        round1((all_submitted_slots as f64 / all_assigned_slots as f64) * 100.0)
    } else {
        100.0
    };
    let class_average_score_10 = if !all_student_avgs.is_empty() {
        Some(round2(
            all_student_avgs.iter().sum::<f64>() / all_student_avgs.len() as f64,
        ))
    } else {
        None
    };

    let mut priority_actions_vi = Vec::new();
    if at_risk_count > 0 {
        priority_actions_vi.push(format!(
            "Có {at_risk_count} học sinh cần hỗ trợ ngay — ưu tiên gửi lời nhắc bài tập và hỗ trợ ôn kiến thức nền."
        ));
    }
    if let Some(lowest_a) = assignment_insights
        .iter()
        .filter(|a| a.assigned_students > 0 && a.completion_rate_pct < 70.0)
        .min_by(|a, b| a.completion_rate_pct.total_cmp(&b.completion_rate_pct))
    {
        priority_actions_vi.push(format!(
            "Bài \"{}\" mới đạt tỷ lệ hoàn thành {:.0}% — cân nhắc gửi nhắc nhở toàn lớp.",
            lowest_a.title, lowest_a.completion_rate_pct
        ));
    }
    if priority_actions_vi.is_empty() {
        priority_actions_vi.push(
            "Tiến độ học tập của lớp đang rất đều và tích cực; tiếp tục duy trì lịch kiểm tra định kỳ."
                .into(),
        );
    }

    ClassroomLearningInsightsReport {
        class_id: classroom.id.clone(),
        class_name: classroom.name.clone(),
        total_students: students.len(),
        total_assignments: assignments.len(),
        total_directives,
        class_completion_rate_pct,
        class_average_score_10,
        at_risk_count,
        watch_count,
        thriving_count,
        academic_distribution,
        assignment_insights,
        student_insights,
        priority_actions_vi,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn identifies_at_risk_students_and_computes_cohort_distribution() {
        let classroom: Classroom = serde_json::from_value(json!({
            "id": "cls1",
            "name": "12A1 Toán nâng cao",
            "subject": "Toán học",
            "grade": "12",
            "join_code": "12A1TOAN",
            "teacher_id": "t1",
            "teacher_name": "Cô Lan",
            "student_ids": ["u1", "u2"],
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z"
        }))
        .unwrap();

        let mk_user = |id: &str, name: &str| -> User {
            serde_json::from_value(json!({
                "id": id,
                "username": id,
                "email": format!("{id}@school.edu.vn"),
                "full_name": name,
                "password_hash": "",
                "role": "STUDENT",
                "created_at": "2026-01-01T00:00:00Z",
                "updated_at": "2026-01-01T00:00:00Z"
            }))
            .unwrap()
        };
        let students = vec![mk_user("u1", "Nguyễn An"), mk_user("u2", "Trần Bình")];

        let assignments: Vec<ClassAssignment> = vec![
            serde_json::from_value(json!({
                "id": "a1", "class_id": "cls1", "author_id": "t1", "author_name": "Cô Lan",
                "kind": "EXAM", "title": "Kiểm tra 15 phút", "exam_id": "ex1",
                "created_at": "2026-01-02T00:00:00Z", "updated_at": "2026-01-02T00:00:00Z"
            }))
            .unwrap(),
            serde_json::from_value(json!({
                "id": "a2", "class_id": "cls1", "author_id": "t1", "author_name": "Cô Lan",
                "kind": "ESSAY", "title": "Bài tập tự luận chương 1",
                "created_at": "2026-01-05T00:00:00Z", "updated_at": "2026-01-05T00:00:00Z"
            }))
            .unwrap(),
        ];

        let exam_subs: Vec<Submission> = vec![
            serde_json::from_value(json!({
                "id": "s1", "exam_id": "ex1", "student_id": "u1", "student_name": "Nguyễn An",
                "class_name": "12A1", "score": 9.2, "correct_count": 9, "total_questions": 10,
                "submitted_at": "2026-01-03T00:00:00Z"
            }))
            .unwrap(),
            serde_json::from_value(json!({
                "id": "s2", "exam_id": "ex1", "student_id": "u2", "student_name": "Trần Bình",
                "class_name": "12A1", "score": 4.2, "correct_count": 4, "total_questions": 10,
                "submitted_at": "2026-01-03T00:00:00Z"
            }))
            .unwrap(),
        ];

        let class_subs: Vec<ClassSubmission> = vec![serde_json::from_value(json!({
            "id": "cs1", "class_id": "cls1", "assignment_id": "a2",
            "student_id": "u1", "student_name": "Nguyễn An",
            "status": "GRADED", "score_centi": 850, "max_score_centi": 1000,
            "submitted_at": "2026-01-06T00:00:00Z", "updated_at": "2026-01-06T00:00:00Z"
        }))
        .unwrap()];

        let rep = compute_classroom_learning_insights(
            &classroom,
            &students,
            &assignments,
            &class_subs,
            &exam_subs,
            &[],
        );
        assert_eq!(rep.total_students, 2);
        assert_eq!(rep.at_risk_count, 1);
        assert_eq!(rep.thriving_count, 1);
        assert_eq!(rep.student_insights[0].student_id, "u2");
        assert_eq!(rep.student_insights[0].risk_tier, "can_ho_tro_ngay");

        let serialized = serde_json::to_string(&rep).unwrap();
        for forbidden in ["WASM", "MongoDB", "FPS", "JWT", "BKT", "FSRS"] {
            assert!(!serialized.contains(forbidden), "Found forbidden term {forbidden}");
        }
    }
}
