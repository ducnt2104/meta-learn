//! Exam Room Integrity & Timing Forensics Engine (`proctor_integrity_engine`).
//!
//! Provides teachers with objective, respectful pedagogical review indicators for
//! completed exam submissions:
//! - Rapid-response anomaly scoring on high-cognitive (`APPLY` / `HIGH_APPLY`) items
//! - Completion-pace cohort percentile & outlier detection
//! - Focus-loss / tab-switch event correlation (`CheatLogEntry` + `tab_switch_count`)
//! - Pairwise wrong-answer concordance index across overlapping submission windows
//!
//! All teacher-facing descriptions use respectful, non-accusatory plain Vietnamese
//! with zero internal technical jargon.

use crate::models::{Exam, Submission};
use crate::models_v2::{CheatLogEntry, CognitiveLevel, QuestionType};
use chrono::DateTime;
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};

#[derive(Debug, Clone, Serialize)]
pub struct SubmissionIntegrityRow {
    pub submission_id: String,
    pub student_name: String,
    pub class_name: String,
    pub score_10: f64,
    pub time_spent_seconds: u64,
    pub pace_percentile: f64,
    pub tab_switch_count: u32,
    pub cheat_event_count: usize,
    pub rapid_hard_correct_count: usize,
    pub rapid_guess_count: usize,
    pub integrity_index_100: u32,
    pub review_tier: &'static str,
    pub review_label_vi: &'static str,
    pub signals_vi: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConcordancePairAlert {
    pub first_submission_id: String,
    pub first_student_name: String,
    pub second_submission_id: String,
    pub second_student_name: String,
    pub shared_wrong_count: usize,
    pub concordance_pct: f64,
    pub time_gap_minutes: f64,
    pub note_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PaceHistogramBin {
    pub label_vi: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExamIntegrityReport {
    pub exam_id: String,
    pub exam_title: String,
    pub total_submissions: usize,
    pub median_duration_seconds: u64,
    pub normal_count: usize,
    pub watch_count: usize,
    pub review_recommended_count: usize,
    pub total_focus_events: usize,
    pub event_type_breakdown: BTreeMap<String, usize>,
    pub pace_histogram: Vec<PaceHistogramBin>,
    pub submissions: Vec<SubmissionIntegrityRow>,
    pub concordance_pairs: Vec<ConcordancePairAlert>,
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

fn parse_iso_timestamp_sec(iso: &str) -> Option<i64> {
    DateTime::parse_from_rfc3339(iso.trim())
        .ok()
        .map(|dt| dt.timestamp())
}

fn friendly_event_label_vi(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "tab_switch" | "visibility_hidden" => "Rời màn hình bài làm",
        "window_blur" | "blur" => "Chuyển cửa sổ ứng dụng",
        "fullscreen_exit" => "Thoát chế độ toàn màn hình",
        "copy_attempt" | "context_menu" => "Thao tác sao chép/chuột phải",
        "paste_attempt" => "Thao tác dán nội dung",
        "drag_attempt" => "Kéo thả nội dung đề thi",
        "devtools" | "devtools_shortcut" => "Mở công cụ kiểm tra trình duyệt",
        "screenshot_attempt" => "Thao tác chụp ảnh màn hình",
        "session_conflict" => "Mở đồng thời nhiều phiên làm bài",
        _ => "Sự kiện rời tập trung khác",
    }
}

/// Computes a comprehensive, respectful integrity & timing forensics report for an `Exam`.
pub fn analyze_exam_integrity(
    exam: &Exam,
    submissions: &[Submission],
    cheat_logs: &[CheatLogEntry],
) -> ExamIntegrityReport {
    let total_subs = submissions.len();

    // Map question_id -> (cognitive_level, question_type)
    let q_meta: HashMap<&str, (CognitiveLevel, QuestionType)> = exam
        .questions
        .iter()
        .map(|q| (q.id.as_str(), (q.cognitive_level, q.question_type)))
        .collect();

    // Index cheat logs by attempt_id and by student_id
    let mut logs_by_attempt: HashMap<&str, usize> = HashMap::new();
    let mut event_type_breakdown: BTreeMap<String, usize> = BTreeMap::new();
    for log in cheat_logs {
        *logs_by_attempt.entry(log.attempt_id.as_str()).or_insert(0) += 1;
        let lbl = friendly_event_label_vi(&log.event_type).to_string();
        *event_type_breakdown.entry(lbl).or_insert(0) += 1;
    }

    // Compute median completion duration
    let mut durations: Vec<u64> = submissions
        .iter()
        .map(|s| s.time_spent_seconds)
        .filter(|&t| t > 0)
        .collect();
    durations.sort_unstable();
    let median_duration_seconds = if durations.is_empty() {
        0
    } else {
        durations[durations.len() / 2]
    };

    // Build 5-bin completion pace histogram based on exam duration (or max observed)
    let ref_dur_sec = if exam.duration_minutes > 0 {
        (exam.duration_minutes as u64) * 60
    } else {
        durations.last().copied().unwrap_or(1800).max(300)
    };
    let mut pace_bins = [0usize; 5];
    for s in submissions {
        let ratio = if ref_dur_sec > 0 {
            s.time_spent_seconds as f64 / ref_dur_sec as f64
        } else {
            0.5
        };
        let b = if ratio < 0.2 {
            0
        } else if ratio < 0.4 {
            1
        } else if ratio < 0.65 {
            2
        } else if ratio < 0.9 {
            3
        } else {
            4
        };
        pace_bins[b] += 1;
    }
    let pace_histogram = vec![
        PaceHistogramBin { label_vi: "Rất nhanh (<20% giờ)".into(), count: pace_bins[0] },
        PaceHistogramBin { label_vi: "Nhanh (20–40% giờ)".into(), count: pace_bins[1] },
        PaceHistogramBin { label_vi: "Vừa phải (40–65% giờ)".into(), count: pace_bins[2] },
        PaceHistogramBin { label_vi: "Đều đặn (65–90% giờ)".into(), count: pace_bins[3] },
        PaceHistogramBin { label_vi: "Sát giờ (>90% giờ)".into(), count: pace_bins[4] },
    ];

    // Pre-extract wrong MCQ signatures for pairwise wrong-answer concordance
    // Map: sub_idx -> (timestamp_opt, HashMap<question_id, selected_index>)
    let mut wrong_sigs: Vec<(usize, Option<i64>, HashMap<&str, usize>)> =
        Vec::with_capacity(total_subs);

    let mut rows: Vec<SubmissionIntegrityRow> = Vec::with_capacity(total_subs);
    let mut normal_count = 0usize;
    let mut watch_count = 0usize;
    let mut review_recommended_count = 0usize;

    for (sub_idx, sub) in submissions.iter().enumerate() {
        let timing_map: HashMap<&str, u64> = sub
            .question_timings
            .iter()
            .map(|t| (t.question_id.as_str(), t.time_ms))
            .collect();

        let mut rapid_hard_correct = 0usize;
        let mut rapid_guess = 0usize;
        let mut wrong_map: HashMap<&str, usize> = HashMap::new();

        for d in &sub.question_results {
            let (cog, qt) = q_meta
                .get(d.question_id.as_str())
                .copied()
                .unwrap_or((d.cognitive_level, d.question_type));

            if let Some(&ms) = timing_map.get(d.question_id.as_str()) {
                if ms > 0 && ms < 3_500 {
                    let is_hard = matches!(cog, CognitiveLevel::Apply | CognitiveLevel::HighApply);
                    if d.is_correct && is_hard {
                        rapid_hard_correct += 1;
                    } else if !d.is_correct && ms < 2_000 {
                        rapid_guess += 1;
                    }
                }
            }

            if !d.is_correct && qt == QuestionType::McqSingle {
                if let Some(sel) = d.selected_index {
                    wrong_map.insert(d.question_id.as_str(), sel);
                }
            }
        }

        wrong_sigs.push((sub_idx, parse_iso_timestamp_sec(&sub.submitted_at), wrong_map));

        let attempt_log_cnt = sub
            .attempt_id
            .as_deref()
            .and_then(|aid| logs_by_attempt.get(aid).copied())
            .unwrap_or(0);

        // Percentile of duration within cohort (lower = faster than peers)
        let pace_percentile = if !durations.is_empty() && sub.time_spent_seconds > 0 {
            let faster_or_eq = durations
                .iter()
                .filter(|&&d| d <= sub.time_spent_seconds)
                .count();
            round1((faster_or_eq as f64 / durations.len() as f64) * 100.0)
        } else {
            50.0
        };

        let mut signals_vi: Vec<String> = Vec::new();
        let mut deduction: i32 = 0;

        if sub.tab_switch_count >= 5 {
            deduction += 30;
            signals_vi.push(format!(
                "Chuyển khỏi màn hình làm bài {} lần trong phiên thi.",
                sub.tab_switch_count
            ));
        } else if sub.tab_switch_count >= 2 {
            deduction += 12;
            signals_vi.push(format!(
                "Rời màn hình bài làm {} lần.",
                sub.tab_switch_count
            ));
        }

        if attempt_log_cnt >= 6 {
            deduction += 15;
            signals_vi.push(format!(
                "Ghi nhận {attempt_log_cnt} sự kiện mất tập trung trong nhật ký phòng thi."
            ));
        }

        if rapid_hard_correct >= 3 {
            deduction += 25;
            signals_vi.push(format!(
                "Trả lời đúng {rapid_hard_correct} câu Vận dụng / Vận dụng cao với thời gian dưới 3,5 giây/câu."
            ));
        } else if rapid_hard_correct >= 2 {
            deduction += 10;
            signals_vi.push(format!(
                "Có {rapid_hard_correct} câu mức độ vận dụng trả lời rất nhanh (<3,5 giây)."
            ));
        }

        if rapid_guess >= 4 {
            deduction += 10;
            signals_vi.push(format!(
                "Có {rapid_guess} câu chọn nhanh dưới 2 giây và sai — dấu hiệu chọn vội."
            ));
        }

        if median_duration_seconds >= 180
            && sub.time_spent_seconds > 0
            && sub.time_spent_seconds * 4 < median_duration_seconds
            && sub.score >= 8.0
        {
            deduction += 20;
            signals_vi.push(format!(
                "Hoàn thành trong {} giây (nhanh gấp hơn 4 lần trung vị lớp) với điểm {:.2}.",
                sub.time_spent_seconds, sub.score
            ));
        }

        let integrity_index_100 = (100 - deduction).clamp(10, 100) as u32;
        let (review_tier, review_label_vi) = if integrity_index_100 < 60 {
            review_recommended_count += 1;
            ("nen_doi_chieu", "Nên đối chiếu thêm")
        } else if integrity_index_100 < 85 {
            watch_count += 1;
            ("can_luu_y", "Cần lưu ý nhẹ")
        } else {
            normal_count += 1;
            ("binh_thuong", "Bình thường")
        };

        rows.push(SubmissionIntegrityRow {
            submission_id: sub.id.clone(),
            student_name: sub.student_name.clone(),
            class_name: sub.class_name.clone(),
            score_10: round2(sub.score),
            time_spent_seconds: sub.time_spent_seconds,
            pace_percentile,
            tab_switch_count: sub.tab_switch_count,
            cheat_event_count: attempt_log_cnt,
            rapid_hard_correct_count: rapid_hard_correct,
            rapid_guess_count: rapid_guess,
            integrity_index_100,
            review_tier,
            review_label_vi,
            signals_vi,
        });
    }

    // Pairwise wrong-answer concordance (bounded to first 160 submissions for predictable CPU/RAM)
    let mut concordance_pairs: Vec<ConcordancePairAlert> = Vec::new();
    let cmp_limit = wrong_sigs.len().min(160);
    for i in 0..cmp_limit {
        if wrong_sigs[i].2.len() < 4 {
            continue;
        }
        for j in (i + 1)..cmp_limit {
            if wrong_sigs[j].2.len() < 4 {
                continue;
            }
            // Check overlapping time window if both timestamps exist (<= 25 min apart)
            let time_gap_min = match (wrong_sigs[i].1, wrong_sigs[j].1) {
                (Some(t1), Some(t2)) => ((t1 - t2).abs() as f64) / 60.0,
                _ => 0.0,
            };
            if time_gap_min > 25.0 {
                continue;
            }

            let mut shared_wrong = 0usize;
            for (qid, sel_i) in &wrong_sigs[i].2 {
                if wrong_sigs[j].2.get(qid) == Some(sel_i) {
                    shared_wrong += 1;
                }
            }
            if shared_wrong >= 4 {
                let denom = wrong_sigs[i].2.len().min(wrong_sigs[j].2.len()).max(1);
                let pct = round1((shared_wrong as f64 / denom as f64) * 100.0);
                if pct >= 70.0 {
                    let s1 = &submissions[wrong_sigs[i].0];
                    let s2 = &submissions[wrong_sigs[j].0];
                    concordance_pairs.push(ConcordancePairAlert {
                        first_submission_id: s1.id.clone(),
                        first_student_name: s1.student_name.clone(),
                        second_submission_id: s2.id.clone(),
                        second_student_name: s2.student_name.clone(),
                        shared_wrong_count: shared_wrong,
                        concordance_pct: pct,
                        time_gap_minutes: round1(time_gap_min),
                        note_vi: format!(
                            "Hai bài làm trùng {shared_wrong} phương án sai giống hệt nhau ({pct:.0}%) trong khoảng cách {:.1} phút — giáo viên nên xem lại để đánh giá công bằng.",
                            time_gap_min
                        ),
                    });
                    if concordance_pairs.len() >= 15 {
                        break;
                    }
                }
            }
        }
        if concordance_pairs.len() >= 15 {
            break;
        }
    }

    // Sort submissions so lowest integrity index (needing teacher review) appears first
    rows.sort_by(|a, b| {
        a.integrity_index_100
            .cmp(&b.integrity_index_100)
            .then_with(|| b.tab_switch_count.cmp(&a.tab_switch_count))
    });

    let mut recommendations_vi: Vec<String> = Vec::new();
    if review_recommended_count > 0 {
        recommendations_vi.push(format!(
            "Có {review_recommended_count} bài làm có tín hiệu tốc độ hoặc rời màn hình đáng chú ý — giáo viên nên trao đổi trực tiếp, mang tính xây dựng với học sinh."
        ));
    }
    if !concordance_pairs.is_empty() {
        recommendations_vi.push(format!(
            "Phát hiện {} cặp bài làm có mức trùng phương án sai cao — nên bật chế độ đảo câu hỏi và đảo phương án ở các đợt kiểm tra tiếp theo.",
            concordance_pairs.len()
        ));
    }
    if recommendations_vi.is_empty() {
        recommendations_vi.push(
            "Quá trình làm bài diễn ra ổn định, tốc độ phân bố tự nhiên và không ghi nhận bất thường đáng kể."
                .into(),
        );
    }

    ExamIntegrityReport {
        exam_id: exam.id.clone(),
        exam_title: exam.title.clone(),
        total_submissions: total_subs,
        median_duration_seconds,
        normal_count,
        watch_count,
        review_recommended_count,
        total_focus_events: cheat_logs.len(),
        event_type_breakdown,
        pace_histogram,
        submissions: rows,
        concordance_pairs,
        recommendations_vi,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn flags_rapid_hard_answers_tab_switches_and_shared_wrong_concordance() {
        let exam: Exam = serde_json::from_value(json!({
            "id": "ex_int_1",
            "title": "Kiểm tra giữa kỳ Toán 12",
            "creator_id": "t1",
            "share_code": "GK12",
            "duration_minutes": 45,
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z",
            "questions": [
                {"id":"q1","question_type":"MCQ_SINGLE","cognitive_level":"HIGH_APPLY","correct_index":0,"options":["A","B","C","D"]},
                {"id":"q2","question_type":"MCQ_SINGLE","cognitive_level":"APPLY","correct_index":0,"options":["A","B","C","D"]},
                {"id":"q3","question_type":"MCQ_SINGLE","cognitive_level":"APPLY","correct_index":0,"options":["A","B","C","D"]},
                {"id":"q4","question_type":"MCQ_SINGLE","cognitive_level":"REMEMBER","correct_index":0,"options":["A","B","C","D"]},
                {"id":"q5","question_type":"MCQ_SINGLE","cognitive_level":"REMEMBER","correct_index":0,"options":["A","B","C","D"]},
                {"id":"q6","question_type":"MCQ_SINGLE","cognitive_level":"UNDERSTAND","correct_index":0,"options":["A","B","C","D"]}
            ]
        }))
        .unwrap();

        let sub_fast: Submission = serde_json::from_value(json!({
            "id": "s_fast",
            "exam_id": "ex_int_1",
            "student_name": "Học sinh A",
            "class_name": "12A1",
            "score": 9.0,
            "correct_count": 5,
            "total_questions": 6,
            "time_spent_seconds": 120,
            "tab_switch_count": 6,
            "submitted_at": "2026-05-01T08:15:00Z",
            "question_timings": [
                {"question_id":"q1","time_ms":1800},
                {"question_id":"q2","time_ms":2100},
                {"question_id":"q3","time_ms":2400}
            ],
            "question_results": [
                {"question_id":"q1","is_correct":true,"selected_index":0},
                {"question_id":"q2","is_correct":true,"selected_index":0},
                {"question_id":"q3","is_correct":true,"selected_index":0}
            ]
        }))
        .unwrap();

        let make_wrong_pair = |id: &str, name: &str, iso: &str| -> Submission {
            serde_json::from_value(json!({
                "id": id,
                "exam_id": "ex_int_1",
                "student_name": name,
                "class_name": "12A1",
                "score": 3.0,
                "correct_count": 2,
                "total_questions": 6,
                "time_spent_seconds": 1200,
                "tab_switch_count": 0,
                "submitted_at": iso,
                "question_results": [
                    {"question_id":"q1","is_correct":false,"selected_index":2},
                    {"question_id":"q2","is_correct":false,"selected_index":3},
                    {"question_id":"q3","is_correct":false,"selected_index":1},
                    {"question_id":"q4","is_correct":false,"selected_index":2}
                ]
            }))
            .unwrap()
        };

        let s_p1 = make_wrong_pair("s_p1", "Học sinh B", "2026-05-01T08:30:00Z");
        let s_p2 = make_wrong_pair("s_p2", "Học sinh C", "2026-05-01T08:34:00Z");

        let rep = analyze_exam_integrity(&exam, &[sub_fast, s_p1, s_p2], &[]);
        assert_eq!(rep.total_submissions, 3);
        assert_eq!(rep.review_recommended_count, 1);
        assert_eq!(rep.submissions[0].submission_id, "s_fast");
        assert_eq!(rep.concordance_pairs.len(), 1);
        assert_eq!(rep.concordance_pairs[0].shared_wrong_count, 4);

        let dumped = serde_json::to_string(&rep).unwrap();
        for bad in ["WASM", "Rust", "MongoDB", "FPS", "JWT", "Azota"] {
            assert!(!dumped.contains(bad), "Forbidden term {bad}");
        }
    }
}
