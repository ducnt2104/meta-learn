//! Server-Side Post-Exam Diagnostic Gap, Pacing, Proctor Summarizer & Study Plan Engine.
//!
//! Responsibilities:
//! - Computes `AttemptDiagnosticReport` from a `Submission` (hydrated with optional `Exam` or `AttemptSnapshot`
//!   metadata and `CheatLogEntry` proctor logs).
//! - Per-topic accuracy, score & time breakdown, ranking `weak_topics` (`accuracy_pct < 60.0`) weakest-first.
//! - Exact 4 GDPT 2018 question-type breakdown (`MCQ_SINGLE`, `TRUE_FALSE_GROUP`, `SHORT_ANSWER`, `ESSAY`).
//! - Exact 4 Bloom cognitive-level breakdown (`REMEMBER`, `UNDERSTAND`, `APPLY`, `HIGH_APPLY`).
//! - Pacing & rapid-guess detector (`< 3_000` milliseconds on long stems) formatted strictly in natural
//!   human-friendly Vietnamese (`"45 giây / câu"`, `"1 phút 20 giây / câu"`) with ZERO raw `"ms"` jargon.
//! - Plain-Vietnamese proctor event summarizer (`visibility_hidden` -> `"Chuyển khỏi màn hình làm bài"`,
//!   `fullscreen_exit` -> `"Thoát chế độ toàn màn hình"`, etc.).
//! - Actionable next-step Vietnamese study recommendations linking weak topics to `/library` and `/mistakes`.

use crate::models::{
    AttemptSnapshot, CheatLogEntry, CognitiveLevel, Exam, Question, QuestionSnapshot,
    QuestionTiming, QuestionType, Submission, SubmissionDetail,
};
use crate::scoring::centi_to_points;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Threshold (in internal milliseconds) below which an answer on a long question stem is flagged as a rapid guess.
pub const RAPID_GUESS_THRESHOLD_MS: u64 = 3_000;
/// Minimum character count on a question stem (including options/statements) considered a "long stem" for rapid-guess detection.
pub const LONG_STEM_MIN_CHARS: usize = 45;
/// Accuracy percentage below which a topic is classified as weak (`< 60.0%`).
pub const WEAK_TOPIC_THRESHOLD_PCT: f64 = 60.0;
/// Accuracy percentage at or above which a topic is classified as strong (`>= 80.0%`).
pub const STRONG_TOPIC_THRESHOLD_PCT: f64 = 80.0;

// =========================================================================
// 1. NATURAL PLAIN-VIETNAMESE DURATION & PACE FORMATTERS (ZERO `ms` JARGON)
// =========================================================================

#[inline]
fn round_pct_2(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    let r = (v * 100.0).round() / 100.0;
    if r == 0.0 {
        0.0
    } else {
        r
    }
}

/// Formats an internal millisecond duration into natural plain Vietnamese
/// (e.g. `"dưới 1 giây"`, `"45 giây"`, `"1 phút 20 giây"`, `"1 giờ 5 phút"`).
/// Never exposes `"ms"`, `"msec"`, or internal unit abbreviations.
pub fn format_duration_vi(duration_ms: u64) -> String {
    if duration_ms == 0 {
        return "0 giây".to_string();
    }
    if duration_ms < 1_000 {
        return "dưới 1 giây".to_string();
    }
    let total_secs = (duration_ms + 499) / 1_000;
    let hours = total_secs / 3_600;
    let rem_after_hours = total_secs % 3_600;
    let minutes = rem_after_hours / 60;
    let seconds = rem_after_hours % 60;

    if hours > 0 {
        if minutes == 0 && seconds == 0 {
            format!("{hours} giờ")
        } else if seconds == 0 {
            format!("{hours} giờ {minutes} phút")
        } else {
            format!("{hours} giờ {minutes} phút {seconds} giây")
        }
    } else if minutes > 0 {
        if seconds == 0 {
            format!("{minutes} phút")
        } else {
            format!("{minutes} phút {seconds} giây")
        }
    } else {
        format!("{seconds} giây")
    }
}

/// Formats a per-question average or single-question pace into natural plain Vietnamese
/// (e.g. `"45 giây / câu"`, `"1 phút 20 giây / câu"`, `"dưới 1 giây / câu"`).
pub fn format_pace_per_question_vi(duration_ms: u64) -> String {
    if duration_ms == 0 {
        return "Chưa ghi nhận nhịp độ".to_string();
    }
    format!("{} / câu", format_duration_vi(duration_ms))
}

/// Percent-encodes a UTF-8 query parameter safely for internal SPA links (`/library?q=...`, `/mistakes?topic=...`).
pub fn encode_url_query_component(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() * 2);
    for byte in raw.trim().bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else if byte == b' ' {
            out.push_str("%20");
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

// =========================================================================
// 2. PLAIN-VIETNAMESE PROCTOR EVENT TRANSLATOR & SUMMARIZER
// =========================================================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProctorEventGroupSummary {
    pub label_vi: String,
    pub count: usize,
    pub advice_vi: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProctorTimelineNote {
    pub label_vi: String,
    pub occurred_at_iso: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProctorActivitySummary {
    pub total_events: usize,
    pub tab_switch_count: u32,
    pub focus_rating_vi: String,
    pub overview_vi: String,
    pub grouped_events: Vec<ProctorEventGroupSummary>,
    pub recent_notes: Vec<ProctorTimelineNote>,
}

/// Maps internal proctor/anti-cheat event codes to calm, natural plain-Vietnamese descriptions
/// and constructive focus advice (zero technical jargon).
pub fn translate_proctor_event_vi(raw_event_type: &str) -> (&'static str, &'static str) {
    let norm = raw_event_type.trim().to_ascii_lowercase().replace('-', "_");
    match norm.as_str() {
        "visibility_hidden" | "tab_switch" | "tab_hidden" | "page_hidden" | "switch_tab" => (
            "Chuyển khỏi màn hình làm bài",
            "Nên giữ cố định trang đề thi trên màn hình đến khi hoàn tất nộp bài.",
        ),
        "fullscreen_exit" | "exit_fullscreen" | "fullscreen_leave" => (
            "Thoát chế độ toàn màn hình",
            "Hãy duy trì chế độ toàn màn hình để tập trung tối đa và tuân thủ quy chế phòng thi.",
        ),
        "window_blur" | "blur" | "focus_lost" | "lost_focus" => (
            "Rời tiêu điểm cửa sổ làm bài",
            "Hạn chế mở thông báo hoặc ứng dụng chạy nền làm gián đoạn quá trình suy nghĩ.",
        ),
        "copy" | "copy_attempt" | "cut" | "cut_attempt" => (
            "Thao tác sao chép nội dung đề bài",
            "Tránh sao chép văn bản trong phòng thi có bật chế độ bảo vệ đề.",
        ),
        "paste" | "paste_attempt" => (
            "Thao tác dán văn bản từ bên ngoài",
            "Hãy tự gõ trực tiếp lập luận và đáp án của bạn vào khung trả lời.",
        ),
        "context_menu" | "right_click" => (
            "Mở bảng chọn chuột phải trong phòng thi",
            "Sử dụng thanh điều hướng câu hỏi của phòng thi thay vì thao tác chuột phải.",
        ),
        "devtools_open" | "inspect" | "console_open" => (
            "Mở công cụ kiểm tra trình duyệt",
            "Vui lòng đóng các bảng công cụ phụ của trình duyệt trong suốt thời gian làm bài.",
        ),
        "print_screen" | "screenshot_attempt" => (
            "Thao tác chụp màn hình trong lúc làm bài",
            "Không chụp hoặc chia sẻ nội dung đề thi khi kỳ thi đang diễn ra.",
        ),
        "disconnected" | "network_disconnect" | "offline" | "reconnect" => (
            "Gián đoạn kết nối mạng tạm thời",
            "Kiểm tra đường truyền mạng ổn định trước khi bắt đầu các bài thi có giới hạn giờ.",
        ),
        _ => (
            "Rời trạng thái tập trung màn hình làm bài",
            "Giữ màn hình làm bài liên tục giúp duy trì mạch tư duy ổn định hơn.",
        ),
    }
}

/// Summarizes proctor logs and `tab_switch_count` into plain Vietnamese without raw event codes.
pub fn summarize_proctor_events_vi(
    cheat_logs: &[CheatLogEntry],
    tab_switch_count: u32,
) -> ProctorActivitySummary {
    let mut counts_by_label: HashMap<&'static str, (usize, &'static str)> = HashMap::new();
    let mut order_labels: Vec<&'static str> = Vec::new();
    let mut recent_notes = Vec::new();

    for entry in cheat_logs {
        let (label_vi, advice_vi) = translate_proctor_event_vi(&entry.event_type);
        if !counts_by_label.contains_key(label_vi) {
            order_labels.push(label_vi);
        }
        let slot = counts_by_label.entry(label_vi).or_insert((0, advice_vi));
        slot.0 += 1;

        if recent_notes.len() < 10 {
            recent_notes.push(ProctorTimelineNote {
                label_vi: label_vi.to_string(),
                occurred_at_iso: entry.timestamp_iso.clone(),
            });
        }
    }

    // Reconcile `tab_switch_count` if the counter recorded switches beyond stored `cheat_logs`
    let logged_switches = counts_by_label
        .get("Chuyển khỏi màn hình làm bài")
        .map(|(c, _)| *c)
        .unwrap_or(0);
    if (tab_switch_count as usize) > logged_switches {
        let (lbl, adv) = translate_proctor_event_vi("visibility_hidden");
        if !counts_by_label.contains_key(lbl) {
            order_labels.push(lbl);
        }
        counts_by_label.insert(lbl, (tab_switch_count as usize, adv));
    }

    let mut grouped_events: Vec<ProctorEventGroupSummary> = order_labels
        .into_iter()
        .filter_map(|lbl| {
            let (cnt, adv) = counts_by_label.get(lbl)?;
            Some(ProctorEventGroupSummary {
                label_vi: lbl.to_string(),
                count: *cnt,
                advice_vi: adv.to_string(),
            })
        })
        .collect();
    grouped_events.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.label_vi.cmp(&b.label_vi)));

    let total_events: usize = grouped_events.iter().map(|g| g.count).sum();
    let (focus_rating_vi, overview_vi) = match total_events {
        0 => (
            "Tập trung tuyệt đối".to_string(),
            "Bạn giữ màn hình làm bài ổn định và tập trung xuyên suốt bài thi, không có gián đoạn nào.".to_string(),
        ),
        1..=2 => (
            "Tập trung tốt".to_string(),
            format!(
                "Hệ thống ghi nhận {total_events} lần gián đoạn ngắn trên màn hình làm bài; nhìn chung nhịp làm bài vẫn ổn định."
            ),
        ),
        3..=5 => (
            "Có gián đoạn nhẹ".to_string(),
            format!(
                "Có {total_events} lần rời trạng thái tập trung màn hình. Hãy tắt thông báo ngoài lề để không đứt mạch suy nghĩ."
            ),
        ),
        _ => (
            "Cần cải thiện độ tập trung".to_string(),
            format!(
                "Ghi nhận {total_events} lần rời màn hình hoặc gián đoạn thao tác phòng thi. Việc chuyển màn hình nhiều lần dễ gây mất thời gian và nhầm lẫn."
            ),
        ),
    };

    ProctorActivitySummary {
        total_events,
        tab_switch_count,
        focus_rating_vi,
        overview_vi,
        grouped_events,
        recent_notes,
    }
}

// =========================================================================
// 3. DIAGNOSTIC REPORT DATA CONTRACTS
// =========================================================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TopicDiagnosticItem {
    pub topic: String,
    pub correct_count: usize,
    pub total_count: usize,
    pub wrong_count: usize,
    pub awarded_points: f64,
    pub max_points: f64,
    pub accuracy_pct: f64,
    pub score_rate_pct: f64,
    pub is_weak: bool,
    pub mastery_label_vi: String,
    pub avg_pace_vi: String,
    pub total_time_vi: String,
    pub question_numbers: Vec<usize>,
    pub wrong_question_ids: Vec<String>,
    pub library_url: String,
    pub mistakes_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct QuestionTypeDiagnosticItem {
    /// Exact GDPT key: `"MCQ_SINGLE"` | `"TRUE_FALSE_GROUP"` | `"SHORT_ANSWER"` | `"ESSAY"`.
    pub question_type_key: String,
    pub label_vi: String,
    pub present_in_exam: bool,
    pub correct_count: usize,
    pub total_count: usize,
    pub awarded_points: f64,
    pub max_points: f64,
    pub accuracy_pct: f64,
    pub score_rate_pct: f64,
    pub avg_pace_vi: String,
    pub comment_vi: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BloomDiagnosticItem {
    /// Exact Bloom key: `"REMEMBER"` | `"UNDERSTAND"` | `"APPLY"` | `"HIGH_APPLY"`.
    pub cognitive_key: String,
    pub label_vi: String,
    pub present_in_exam: bool,
    pub correct_count: usize,
    pub total_count: usize,
    pub awarded_points: f64,
    pub max_points: f64,
    pub accuracy_pct: f64,
    pub score_rate_pct: f64,
    pub avg_pace_vi: String,
    pub comment_vi: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RapidGuessAlert {
    pub question_number: usize,
    pub question_id: String,
    pub topic: String,
    pub question_type_label_vi: String,
    pub stem_preview: String,
    pub is_correct: bool,
    pub time_spent_vi: String,
    pub warning_vi: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PacingBottleneckItem {
    pub question_number: usize,
    pub question_id: String,
    pub topic: String,
    pub is_correct: bool,
    pub time_spent_vi: String,
    pub advice_vi: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PacingAnalysisSummary {
    pub total_time_vi: String,
    pub avg_pace_vi: String,
    pub rhythm_label_vi: String,
    pub pacing_overview_vi: String,
    pub rapid_guess_count: usize,
    pub rapid_guesses: Vec<RapidGuessAlert>,
    pub slow_bottlenecks: Vec<PacingBottleneckItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct StudyRecommendationItem {
    pub priority: u8,
    pub category_vi: String,
    pub title_vi: String,
    pub detail_vi: String,
    pub action_label_vi: String,
    pub target_path: String,
    pub estimated_duration_vi: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AttemptDiagnosticReport {
    pub submission_id: String,
    pub exam_id: String,
    pub exam_title: String,
    pub subject: String,
    pub score: f64,
    pub max_score: f64,
    pub score_rate_pct: f64,
    pub correct_count: usize,
    pub total_questions: usize,
    pub overall_accuracy_pct: f64,
    pub headline_vi: String,
    pub study_plan_summary_vi: String,
    pub weak_topics: Vec<String>,
    pub strong_topics: Vec<String>,
    pub topic_breakdown: Vec<TopicDiagnosticItem>,
    pub question_type_breakdown: Vec<QuestionTypeDiagnosticItem>,
    pub bloom_breakdown: Vec<BloomDiagnosticItem>,
    pub pacing: PacingAnalysisSummary,
    pub proctor_summary: ProctorActivitySummary,
    pub recommendations: Vec<StudyRecommendationItem>,
}

// =========================================================================
// 4. DIAGNOSTIC COMPUTATION ENGINE
// =========================================================================

fn gdpt_type_meta(qt: QuestionType) -> (&'static str, &'static str) {
    match qt {
        QuestionType::McqSingle => ("MCQ_SINGLE", "Trắc nghiệm nhiều lựa chọn (Phần I)"),
        QuestionType::TrueFalseGroup => ("TRUE_FALSE_GROUP", "Trắc nghiệm Đúng/Sai (Phần II)"),
        QuestionType::ShortAnswer => ("SHORT_ANSWER", "Trả lời ngắn (Phần III)"),
        QuestionType::Essay => ("ESSAY", "Tự luận (Phần IV)"),
    }
}

fn bloom_tier_meta(lvl: CognitiveLevel) -> (&'static str, &'static str) {
    match lvl {
        CognitiveLevel::Remember => ("REMEMBER", "Nhận biết"),
        CognitiveLevel::Understand => ("UNDERSTAND", "Thông hiểu"),
        CognitiveLevel::Apply => ("APPLY", "Vận dụng"),
        CognitiveLevel::HighApply => ("HIGH_APPLY", "Vận dụng cao"),
    }
}

fn classify_mastery_label_vi(accuracy_pct: f64) -> &'static str {
    if accuracy_pct >= 85.0 {
        "Nắm rất vững"
    } else if accuracy_pct >= 70.0 {
        "Khá vững"
    } else if accuracy_pct >= WEAK_TOPIC_THRESHOLD_PCT {
        "Đạt mức cơ bản"
    } else if accuracy_pct >= 35.0 {
        "Cần củng cố ngay"
    } else {
        "Hổng kiến thức trọng tâm"
    }
}

fn estimate_question_reading_chars(d: &SubmissionDetail) -> usize {
    let mut chars = d.content.trim().chars().count();
    for opt in &d.options {
        chars += opt.trim().chars().count();
    }
    for tf in &d.true_false_items {
        chars += tf.content.trim().chars().count();
    }
    chars
}

/// Hydrates legacy or sparse `SubmissionDetail` entries using `AttemptSnapshot` or `Exam`
/// so topic tags, stems, options, cognitive levels, and max points are always accurate.
pub fn hydrate_submission_details_for_diagnostic(
    sub: &Submission,
    exam_opt: Option<&Exam>,
    snap_opt: Option<&AttemptSnapshot>,
) -> Vec<SubmissionDetail> {
    let exam_map: HashMap<&str, &Question> = exam_opt
        .map(|e| e.questions.iter().map(|q| (q.id.as_str(), q)).collect())
        .unwrap_or_default();
    let snap_map: HashMap<&str, &QuestionSnapshot> = snap_opt
        .map(|s| s.questions.iter().map(|q| (q.id.as_str(), q)).collect())
        .unwrap_or_default();

    if !sub.question_results.is_empty() {
        return sub
            .question_results
            .iter()
            .map(|raw| {
                let mut d = raw.clone();
                if let Some(sq) = snap_map.get(d.question_id.as_str()) {
                    if d.content.trim().is_empty() {
                        d.content = sq.content.clone();
                    }
                    if d.options.is_empty() {
                        d.options = sq.options.clone();
                    }
                    if d.true_false_items.is_empty() {
                        d.true_false_items = sq.true_false_items.clone();
                    }
                    if d.topic_tag.trim().is_empty() {
                        d.topic_tag = if !sq.topic_tag.trim().is_empty() {
                            sq.topic_tag.clone()
                        } else {
                            sq.chapter.clone()
                        };
                    }
                    if d.max_points_centi <= 0 {
                        d.max_points_centi = sq.points_centi.max(0);
                    }
                } else if let Some(eq) = exam_map.get(d.question_id.as_str()) {
                    if d.content.trim().is_empty() {
                        d.content = eq.content.clone();
                    }
                    if d.options.is_empty() {
                        d.options = eq.options.clone();
                    }
                    if d.true_false_items.is_empty() {
                        d.true_false_items = eq.true_false_items.clone();
                    }
                    if d.topic_tag.trim().is_empty() {
                        d.topic_tag = if !eq.topic_tag.trim().is_empty() {
                            eq.topic_tag.clone()
                        } else {
                            eq.chapter.clone()
                        };
                    }
                    if d.max_points_centi <= 0 {
                        d.max_points_centi = eq.effective_points_centi();
                    }
                }
                if d.max_points_centi <= 0 {
                    d.max_points_centi = d.question_type.default_points_centi();
                }
                if d.is_correct && d.awarded_points_centi <= 0 {
                    d.awarded_points_centi = d.max_points_centi;
                }
                d
            })
            .collect();
    }

    // Legacy v1 submissions that stored only `answers` without `question_results`: reconstruct cleanly!
    if let Some(exam) = exam_opt {
        let ans_map: HashMap<&str, Option<usize>> = sub
            .answers
            .iter()
            .map(|a| (a.question_id.as_str(), a.selected_index))
            .collect();
        return exam
            .questions
            .iter()
            .map(|q| {
                let sel = ans_map.get(q.id.as_str()).copied().flatten();
                let is_ok = sel == Some(q.correct_index);
                let max_c = q.effective_points_centi();
                SubmissionDetail {
                    question_id: q.id.clone(),
                    selected_index: sel,
                    correct_index: q.correct_index,
                    is_correct: is_ok,
                    explanation: q.explanation.clone(),
                    content: q.content.clone(),
                    options: q.options.clone(),
                    question_type: q.question_type,
                    section: q.effective_section(),
                    cognitive_level: q.cognitive_level,
                    topic_tag: if !q.topic_tag.trim().is_empty() {
                        q.topic_tag.clone()
                    } else {
                        q.chapter.clone()
                    },
                    awarded_points_centi: if is_ok { max_c } else { 0 },
                    max_points_centi: max_c,
                    tf_answers: None,
                    tf_correct_map: None,
                    tf_correct_count: None,
                    true_false_items: q.true_false_items.clone(),
                    short_answer: None,
                    accepted_answers: q.accepted_answers.clone(),
                    essay_text: None,
                    essay_media_ids: Vec::new(),
                    sample_answer: q.sample_answer.clone(),
                    essay_grading: None,
                    image_url: q.image_url.clone(),
                    mermaid_diagram: q.mermaid_diagram.clone(),
                    interactive_graph: q.interactive_graph.clone(),
                    media_blocks: q.media_blocks.clone(),
                    explanation_media_blocks: q.explanation_media_blocks.clone(),
                }
            })
            .collect();
    }

    Vec::new()
}

/// Computes the complete, zero-jargon post-attempt `AttemptDiagnosticReport`.
pub fn build_attempt_diagnostic_report(
    sub: &Submission,
    exam_opt: Option<&Exam>,
    snap_opt: Option<&AttemptSnapshot>,
    extra_cheat_logs: Option<&[CheatLogEntry]>,
) -> AttemptDiagnosticReport {
    let details = hydrate_submission_details_for_diagnostic(sub, exam_opt, snap_opt);
    let total_questions = details.len();

    let exam_title = if !sub.exam_title.trim().is_empty() {
        sub.exam_title.trim().to_string()
    } else if let Some(ex) = exam_opt {
        ex.title.trim().to_string()
    } else {
        "Bài kiểm tra đánh giá".to_string()
    };

    let subject = if !sub.subject.trim().is_empty() {
        sub.subject.trim().to_string()
    } else if let Some(ex) = exam_opt {
        ex.subject.trim().to_string()
    } else {
        "Tổng hợp".to_string()
    };

    // Merge per-question timings safely
    let mut timing_map: HashMap<&str, u64> = HashMap::new();
    let mut sum_per_q_ms: u64 = 0;
    for QuestionTiming {
        question_id,
        time_ms,
    } in &sub.question_timings
    {
        let entry = timing_map.entry(question_id.as_str()).or_insert(0);
        *entry = entry.saturating_add(*time_ms);
        sum_per_q_ms = sum_per_q_ms.saturating_add(*time_ms);
    }

    let has_explicit_timings = !timing_map.is_empty() && sum_per_q_ms > 0;
    let total_duration_ms = if sum_per_q_ms > 0 {
        sum_per_q_ms.max(sub.effective_duration_ms())
    } else {
        sub.effective_duration_ms()
    };
    let avg_time_ms = if total_questions == 0 {
        0
    } else {
        total_duration_ms / (total_questions as u64)
    };

    // Combine embedded `sub.cheat_logs` + optional DB `extra_cheat_logs` without duplicates
    let mut merged_logs: Vec<CheatLogEntry> = sub.cheat_logs.clone();
    if let Some(extra) = extra_cheat_logs {
        for e in extra {
            if !merged_logs.iter().any(|m| !e.id.is_empty() && m.id == e.id) {
                merged_logs.push(e.clone());
            }
        }
    }
    let proctor_summary = summarize_proctor_events_vi(&merged_logs, sub.tab_switch_count);

    // Accumulators: (correct, total, awarded_centi, max_centi, time_ms, q_nums, wrong_qids)
    #[derive(Default)]
    struct BucketAcc {
        correct: usize,
        total: usize,
        awarded_centi: i64,
        max_centi: i64,
        time_ms: u64,
        q_nums: Vec<usize>,
        wrong_qids: Vec<String>,
    }

    let mut topic_acc: HashMap<String, BucketAcc> = HashMap::new();
    let mut qtype_acc: HashMap<QuestionType, BucketAcc> = HashMap::new();
    let mut bloom_acc: HashMap<CognitiveLevel, BucketAcc> = HashMap::new();
    let mut rapid_guesses: Vec<RapidGuessAlert> = Vec::new();
    let mut slow_bottlenecks: Vec<PacingBottleneckItem> = Vec::new();
    let mut total_correct = 0usize;

    for (idx, d) in details.iter().enumerate() {
        let q_num = idx + 1;
        let explicit_q_ms = timing_map.get(d.question_id.as_str()).copied();
        let q_ms = explicit_q_ms.unwrap_or(if has_explicit_timings { 0 } else { avg_time_ms });

        if d.is_correct {
            total_correct += 1;
        }

        let topic_name = {
            let t = d.topic_tag.trim();
            if t.is_empty() {
                "Chuyên đề tổng hợp".to_string()
            } else {
                t.to_string()
            }
        };

        let awarded_c = d.awarded_points_centi.max(0);
        let max_c = d.max_points_centi.max(0);

        for acc in [
            topic_acc.entry(topic_name.clone()).or_default(),
            qtype_acc.entry(d.question_type).or_default(),
            bloom_acc.entry(d.cognitive_level).or_default(),
        ] {
            acc.correct += usize::from(d.is_correct);
            acc.total += 1;
            acc.awarded_centi += awarded_c;
            acc.max_centi += max_c;
            acc.time_ms = acc.time_ms.saturating_add(q_ms);
            acc.q_nums.push(q_num);
            if !d.is_correct {
                acc.wrong_qids.push(d.question_id.clone());
            }
        }

        // Rapid-guess detection: only trigger when we have explicit per-question timing > 0 and < 3_000 ms on a long stem
        if let Some(actual_ms) = explicit_q_ms {
            let reading_len = estimate_question_reading_chars(d);
            let is_complex_type = matches!(
                d.question_type,
                QuestionType::TrueFalseGroup | QuestionType::ShortAnswer | QuestionType::Essay
            );
            if actual_ms > 0
                && actual_ms < RAPID_GUESS_THRESHOLD_MS
                && (reading_len >= LONG_STEM_MIN_CHARS || is_complex_type)
            {
                let (_, qt_lbl) = gdpt_type_meta(d.question_type);
                let preview_raw = d.content.trim();
                let preview: String = preview_raw.chars().take(72).collect();
                let stem_preview = if preview_raw.chars().count() > 72 {
                    format!("{preview}…")
                } else {
                    preview
                };
                let warning_vi = if d.is_correct {
                    "Trả lời rất nhanh trên câu hỏi dài — nên đọc rà soát lại các điều kiện bẫy trước khi nộp.".to_string()
                } else {
                    "Khoanh vội khi chưa đủ thời gian đọc hết dữ kiện đề bài dẫn đến mất điểm đáng tiếc.".to_string()
                };
                rapid_guesses.push(RapidGuessAlert {
                    question_number: q_num,
                    question_id: d.question_id.clone(),
                    topic: topic_name.clone(),
                    question_type_label_vi: qt_lbl.to_string(),
                    stem_preview,
                    is_correct: d.is_correct,
                    time_spent_vi: format_duration_vi(actual_ms),
                    warning_vi,
                });
            }

            // Slow bottleneck detection (`>= 180s` or `> 2.5x` average pace when `>= 45s`)
            let bottleneck_cutoff = if avg_time_ms > 0 {
                ((avg_time_ms as f64) * 2.5).round() as u64
            } else {
                180_000
            }
            .max(45_000);
            if actual_ms >= 180_000 || actual_ms > bottleneck_cutoff {
                let advice_vi = if d.is_correct {
                    "Giải đúng nhưng tốn nhiều thời gian; hãy luyện thêm dạng bài này để rút ngắn thao tác.".to_string()
                } else {
                    "Dừng quá lâu ở câu khó nhưng vẫn chưa ra đáp án đúng; nên đánh dấu tạm để ưu tiên câu chắc điểm trước.".to_string()
                };
                slow_bottlenecks.push(PacingBottleneckItem {
                    question_number: q_num,
                    question_id: d.question_id.clone(),
                    topic: topic_name,
                    is_correct: d.is_correct,
                    time_spent_vi: format_duration_vi(actual_ms),
                    advice_vi,
                });
            }
        }
    }

    // 1. Build Per-Topic Breakdown (sorted weakest-first!)
    let mut topic_breakdown: Vec<TopicDiagnosticItem> = topic_acc
        .into_iter()
        .map(|(topic, acc)| {
            let acc_pct = if acc.total == 0 {
                0.0
            } else {
                round_pct_2((acc.correct as f64 / acc.total as f64) * 100.0)
            };
            let score_pct = if acc.max_centi <= 0 {
                acc_pct
            } else {
                round_pct_2((acc.awarded_centi as f64 / acc.max_centi as f64) * 100.0)
            };
            let avg_q_ms = if acc.total == 0 {
                0
            } else {
                acc.time_ms / (acc.total as u64)
            };
            let enc_topic = encode_url_query_component(&topic);
            TopicDiagnosticItem {
                is_weak: acc_pct < WEAK_TOPIC_THRESHOLD_PCT,
                mastery_label_vi: classify_mastery_label_vi(acc_pct).to_string(),
                correct_count: acc.correct,
                total_count: acc.total,
                wrong_count: acc.total.saturating_sub(acc.correct),
                awarded_points: centi_to_points(acc.awarded_centi),
                max_points: centi_to_points(acc.max_centi),
                accuracy_pct: acc_pct,
                score_rate_pct: score_pct,
                avg_pace_vi: format_pace_per_question_vi(avg_q_ms),
                total_time_vi: format_duration_vi(acc.time_ms),
                question_numbers: acc.q_nums,
                wrong_question_ids: acc.wrong_qids,
                library_url: format!("/library?q={enc_topic}"),
                mistakes_url: format!("/mistakes?topic={enc_topic}"),
                topic,
            }
        })
        .collect();

    topic_breakdown.sort_by(|a, b| {
        a.accuracy_pct
            .total_cmp(&b.accuracy_pct)
            .then_with(|| a.score_rate_pct.total_cmp(&b.score_rate_pct))
            .then_with(|| b.total_count.cmp(&a.total_count))
            .then_with(|| a.topic.cmp(&b.topic))
    });

    let weak_topics: Vec<String> = topic_breakdown
        .iter()
        .filter(|t| t.is_weak)
        .map(|t| t.topic.clone())
        .collect();
    let strong_topics: Vec<String> = topic_breakdown
        .iter()
        .filter(|t| t.accuracy_pct >= STRONG_TOPIC_THRESHOLD_PCT)
        .map(|t| t.topic.clone())
        .collect();

    // 2. Build Exact 4 GDPT Question-Type Breakdown
    let mut question_type_breakdown = Vec::with_capacity(4);
    for qt in [
        QuestionType::McqSingle,
        QuestionType::TrueFalseGroup,
        QuestionType::ShortAnswer,
        QuestionType::Essay,
    ] {
        let (key, label_vi) = gdpt_type_meta(qt);
        if let Some(acc) = qtype_acc.remove(&qt) {
            let acc_pct = round_pct_2((acc.correct as f64 / acc.total.max(1) as f64) * 100.0);
            let score_pct = if acc.max_centi <= 0 {
                acc_pct
            } else {
                round_pct_2((acc.awarded_centi as f64 / acc.max_centi as f64) * 100.0)
            };
            let avg_ms = acc.time_ms / (acc.total.max(1) as u64);
            let comment_vi = if score_pct >= 80.0 {
                "Làm chủ tốt cấu trúc và cách trình bày dạng câu hỏi này.".to_string()
            } else if score_pct >= 60.0 {
                "Đạt mức khá; chú ý đọc kỹ từng ý mệnh đề hoặc đơn vị kết quả để tối đa hóa điểm.".to_string()
            } else {
                match qt {
                    QuestionType::TrueFalseGroup => {
                        "Dạng Đúng/Sai tính điểm lũy tiến theo đủ 4 mệnh đề; cần rà soát kỹ từng ý a, b, c, d.".to_string()
                    }
                    QuestionType::ShortAnswer => {
                        "Cần kiểm tra kỹ quy tắc làm tròn số, dấu âm và đơn vị trước khi điền đáp số.".to_string()
                    }
                    QuestionType::Essay => {
                        "Nên trình bày đủ các bước lập luận theo thang điểm để không mất điểm thành phần.".to_string()
                    }
                    QuestionType::McqSingle => {
                        "Cần ôn lại kiến thức nền tảng và kỹ năng loại trừ phương án nhiễu.".to_string()
                    }
                }
            };
            question_type_breakdown.push(QuestionTypeDiagnosticItem {
                question_type_key: key.to_string(),
                label_vi: label_vi.to_string(),
                present_in_exam: true,
                correct_count: acc.correct,
                total_count: acc.total,
                awarded_points: centi_to_points(acc.awarded_centi),
                max_points: centi_to_points(acc.max_centi),
                accuracy_pct: acc_pct,
                score_rate_pct: score_pct,
                avg_pace_vi: format_pace_per_question_vi(avg_ms),
                comment_vi,
            });
        } else {
            question_type_breakdown.push(QuestionTypeDiagnosticItem {
                question_type_key: key.to_string(),
                label_vi: label_vi.to_string(),
                present_in_exam: false,
                correct_count: 0,
                total_count: 0,
                awarded_points: 0.0,
                max_points: 0.0,
                accuracy_pct: 0.0,
                score_rate_pct: 0.0,
                avg_pace_vi: "Không có trong đề".to_string(),
                comment_vi: "Đề thi này không sử dụng dạng câu hỏi này.".to_string(),
            });
        }
    }

    // 3. Build Exact 4 Bloom Cognitive-Level Breakdown
    let mut bloom_breakdown = Vec::with_capacity(4);
    for lvl in [
        CognitiveLevel::Remember,
        CognitiveLevel::Understand,
        CognitiveLevel::Apply,
        CognitiveLevel::HighApply,
    ] {
        let (key, label_vi) = bloom_tier_meta(lvl);
        if let Some(acc) = bloom_acc.remove(&lvl) {
            let acc_pct = round_pct_2((acc.correct as f64 / acc.total.max(1) as f64) * 100.0);
            let score_pct = if acc.max_centi <= 0 {
                acc_pct
            } else {
                round_pct_2((acc.awarded_centi as f64 / acc.max_centi as f64) * 100.0)
            };
            let avg_ms = acc.time_ms / (acc.total.max(1) as u64);
            let comment_vi = match (lvl, acc_pct >= 75.0, acc_pct >= 50.0) {
                (_, true, _) => format!("Mức {label_vi} đạt độ chính xác cao ({acc_pct:.0}%)."),
                (CognitiveLevel::Remember | CognitiveLevel::Understand, false, _) => format!(
                    "Đang mất điểm đáng tiếc ở mức {label_vi}; cần hệ thống lại định nghĩa và công thức gốc."
                ),
                (_, false, true) => format!(
                    "Đã có hướng tiếp cận mức {label_vi} nhưng cần rèn thêm bài tập biến đổi đa bước."
                ),
                (_, false, false) => format!(
                    "Mức {label_vi} còn gặp nhiều lúng túng; hãy củng cố chắc phần Thông hiểu trước khi nâng độ khó."
                ),
            };
            bloom_breakdown.push(BloomDiagnosticItem {
                cognitive_key: key.to_string(),
                label_vi: label_vi.to_string(),
                present_in_exam: true,
                correct_count: acc.correct,
                total_count: acc.total,
                awarded_points: centi_to_points(acc.awarded_centi),
                max_points: centi_to_points(acc.max_centi),
                accuracy_pct: acc_pct,
                score_rate_pct: score_pct,
                avg_pace_vi: format_pace_per_question_vi(avg_ms),
                comment_vi,
            });
        } else {
            bloom_breakdown.push(BloomDiagnosticItem {
                cognitive_key: key.to_string(),
                label_vi: label_vi.to_string(),
                present_in_exam: false,
                correct_count: 0,
                total_count: 0,
                awarded_points: 0.0,
                max_points: 0.0,
                accuracy_pct: 0.0,
                score_rate_pct: 0.0,
                avg_pace_vi: "Không có trong đề".to_string(),
                comment_vi: "Đề thi này không phân bổ câu hỏi ở mức độ này.".to_string(),
            });
        }
    }

    // 4. Build Pacing Summary
    let (rhythm_label_vi, pacing_overview_vi) = if total_questions == 0 {
        (
            "Chưa có dữ liệu câu hỏi".to_string(),
            "Bài nộp chưa ghi nhận danh sách câu hỏi chi tiết.".to_string(),
        )
    } else if !rapid_guesses.is_empty() && !slow_bottlenecks.is_empty() {
        (
            "Phân bổ thời gian chưa đồng đều".to_string(),
            format!(
                "Bạn mất nhiều thời gian ở {} câu khó và trả lời quá vội ở {} câu đề dài. Hãy làm chắc câu vừa sức trước.",
                slow_bottlenecks.len(),
                rapid_guesses.len()
            ),
        )
    } else if !rapid_guesses.is_empty() {
        (
            "Có dấu hiệu làm bài vội".to_string(),
            format!(
                "Phát hiện {} câu hỏi dài được chốt đáp án quá nhanh (nhịp trung bình toàn bài: {}). Hãy đọc kỹ từ khóa phủ định và điều kiện đề bài.",
                rapid_guesses.len(),
                format_pace_per_question_vi(avg_time_ms)
            ),
        )
    } else if !slow_bottlenecks.is_empty() {
        (
            "Bị chững nhịp ở một số câu khó".to_string(),
            format!(
                "Nhịp trung bình đạt {} nhưng có {} câu chiếm thời lượng lớn. Hãy đặt mốc tối đa cho mỗi câu để giữ thời gian soát bài cuối giờ.",
                format_pace_per_question_vi(avg_time_ms),
                slow_bottlenecks.len()
            ),
        )
    } else {
        (
            "Nhịp độ làm bài hợp lý".to_string(),
            format!(
                "Bạn phân bổ thời gian đều đặn với tốc độ trung bình {}, hoàn thành bài trong {}.",
                format_pace_per_question_vi(avg_time_ms),
                format_duration_vi(total_duration_ms)
            ),
        )
    };

    let pacing = PacingAnalysisSummary {
        total_time_vi: format_duration_vi(total_duration_ms),
        avg_pace_vi: format_pace_per_question_vi(avg_time_ms),
        rhythm_label_vi,
        pacing_overview_vi,
        rapid_guess_count: rapid_guesses.len(),
        rapid_guesses,
        slow_bottlenecks,
    };

    // 5. Build Actionable Study Recommendations linking directly to `/mistakes` and `/library`
    let mut recommendations: Vec<StudyRecommendationItem> = Vec::new();
    let wrong_total = total_questions.saturating_sub(total_correct);

    if wrong_total > 0 {
        let primary_weak = weak_topics.first().cloned();
        let mistakes_target = match primary_weak.as_deref() {
            Some(tp) => format!("/mistakes?topic={}", encode_url_query_component(tp)),
            None => "/mistakes".to_string(),
        };
        recommendations.push(StudyRecommendationItem {
            priority: 1,
            category_vi: "Khắc phục lỗi sai".to_string(),
            title_vi: format!("Ôn tập lại {wrong_total} câu chưa đạt điểm tối đa trong Sổ tay câu sai"),
            detail_vi: "Xem kỹ lời giải từng bước, đối chiếu mệnh đề nhầm lẫn và luyện lặp lại ngắt quãng để ghi nhớ sâu.".to_string(),
            action_label_vi: "Mở Sổ tay câu sai".to_string(),
            target_path: mistakes_target,
            estimated_duration_vi: "15 phút".to_string(),
        });
    }

    for (idx, wt) in topic_breakdown.iter().filter(|t| t.is_weak).take(3).enumerate() {
        recommendations.push(StudyRecommendationItem {
            priority: (2 + idx as u8).min(5),
            category_vi: "Bù đắp chuyên đề yếu".to_string(),
            title_vi: format!(
                "Củng cố chuyên đề \"{}\" (hiện đạt {:.0}% chính xác)",
                wt.topic, wt.accuracy_pct
            ),
            detail_vi: format!(
                "Tra cứu bài giảng trực quan, sơ đồ tư duy và mô phỏng tương tác về \"{}\" trong Thư viện học liệu.",
                wt.topic
            ),
            action_label_vi: "Khám phá Thư viện học liệu".to_string(),
            target_path: wt.library_url.clone(),
            estimated_duration_vi: "20 phút".to_string(),
        });
    }

    if pacing.rapid_guess_count > 0 {
        recommendations.push(StudyRecommendationItem {
            priority: 3,
            category_vi: "Kỹ năng phòng thi".to_string(),
            title_vi: "Điều chỉnh thói quen đọc lướt câu hỏi dài".to_string(),
            detail_vi: format!(
                "Có {} câu đề dài bạn trả lời quá nhanh. Hãy gạch chân dữ kiện chính và đơn vị đo trước khi chọn phương án.",
                pacing.rapid_guess_count
            ),
            action_label_vi: "Rèn luyện lại các câu sai".to_string(),
            target_path: "/mistakes".to_string(),
            estimated_duration_vi: "10 phút".to_string(),
        });
    }

    if recommendations.is_empty() {
        let enc_subj = encode_url_query_component(&subject);
        recommendations.push(StudyRecommendationItem {
            priority: 1,
            category_vi: "Nâng cao năng lực".to_string(),
            title_vi: format!("Thử sức chuyên đề vận dụng cao môn {subject}"),
            detail_vi: "Bạn đã nắm vững toàn bộ kiến thức trong bài thi này. Hãy khám phá thêm mô phỏng chuyên sâu tại Thư viện.".to_string(),
            action_label_vi: "Mở Thư viện nâng cao".to_string(),
            target_path: format!("/library?q={enc_subj}"),
            estimated_duration_vi: "20 phút".to_string(),
        });
    }

    // Score & summary headlines
    let max_score = sub
        .total_score_snapshot
        .filter(|v| v.is_finite() && *v > 0.0)
        .or_else(|| sub.max_score_centi.filter(|&c| c > 0).map(centi_to_points))
        .unwrap_or(10.0);
    let score = if sub.score.is_finite() {
        round_pct_2(sub.score.max(0.0))
    } else {
        centi_to_points(sub.effective_score_centi().max(0))
    };
    let score_rate_pct = if max_score > 0.0 {
        round_pct_2(((score / max_score) * 100.0).clamp(0.0, 100.0))
    } else {
        0.0
    };
    let overall_accuracy_pct = if total_questions == 0 {
        0.0
    } else {
        round_pct_2((total_correct as f64 / total_questions as f64) * 100.0)
    };

    let headline_vi = if score_rate_pct >= 85.0 {
        format!("Kết quả xuất sắc ({score:.2}/{max_score:.2} điểm) — nền tảng kiến thức rất vững vàng!")
    } else if score_rate_pct >= 70.0 {
        format!("Kết quả khá tốt ({score:.2}/{max_score:.2} điểm) — chỉ cần khắc phục vài lỗ hổng nhỏ để bứt phá.")
    } else if score_rate_pct >= 50.0 {
        format!("Đạt yêu cầu cơ bản ({score:.2}/{max_score:.2} điểm) — cần ưu tiên ôn tập các chuyên đề dưới 60%.")
    } else {
        format!("Cần củng cố nền tảng ({score:.2}/{max_score:.2} điểm) — hãy bắt đầu từ Sổ tay câu sai và Thư viện bài giảng.")
    };

    let study_plan_summary_vi = if weak_topics.is_empty() {
        format!(
            "Bạn đạt tỷ lệ đúng {overall_accuracy_pct:.0}% trên toàn bài với nhịp độ trung bình {}. Tiếp tục duy trì phong độ bằng các bài luyện nâng cao tại Thư viện.",
            pacing.avg_pace_vi
        )
    } else {
        format!(
            "Ưu tiên ôn tập {} chuyên đề trọng tâm ({}) kết hợp rà soát câu sai tại Sổ tay câu sai để cải thiện điểm số nhanh nhất.",
            weak_topics.len(),
            weak_topics.iter().take(3).cloned().collect::<Vec<_>>().join(", ")
        )
    };

    AttemptDiagnosticReport {
        submission_id: sub.id.clone(),
        exam_id: sub.exam_id.clone(),
        exam_title,
        subject,
        score,
        max_score,
        score_rate_pct,
        correct_count: total_correct,
        total_questions,
        overall_accuracy_pct,
        headline_vi,
        study_plan_summary_vi,
        weak_topics,
        strong_topics,
        topic_breakdown,
        question_type_breakdown,
        bloom_breakdown,
        pacing,
        proctor_summary,
        recommendations,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{ExamMode, GradedBy, GradingStatus};

    #[test]
    fn plain_vietnamese_time_and_proctor_formatting_contain_zero_raw_jargon() {
        assert_eq!(format_pace_per_question_vi(45_000), "45 giây / câu");
        assert_eq!(format_pace_per_question_vi(80_000), "1 phút 20 giây / câu");
        assert_eq!(format_pace_per_question_vi(600), "dưới 1 giây / câu");
        assert!(!format_pace_per_question_vi(45_000).contains("ms"));

        let (v1, _) = translate_proctor_event_vi("visibility_hidden");
        assert_eq!(v1, "Chuyển khỏi màn hình làm bài");
        let (v2, _) = translate_proctor_event_vi("fullscreen_exit");
        assert_eq!(v2, "Thoát chế độ toàn màn hình");
    }

    #[test]
    fn diagnostic_engine_ranks_weak_topics_and_covers_4_gdpt_and_4_bloom_tiers() {
        let mk_detail = |id: &str, topic: &str, ok: bool, qt: QuestionType, cog: CognitiveLevel| -> SubmissionDetail {
            SubmissionDetail {
                question_id: id.into(),
                selected_index: Some(0),
                correct_index: if ok { 0 } else { 1 },
                is_correct: ok,
                explanation: String::new(),
                content: "Cho hàm số liên tục trên đoạn đóng có đạo hàm cấp hai dương trên toàn miền xác định.".into(),
                options: vec!["A".into(), "B".into(), "C".into(), "D".into()],
                question_type: qt,
                section: qt.default_section(),
                cognitive_level: cog,
                topic_tag: topic.into(),
                awarded_points_centi: if ok { 100 } else { 0 },
                max_points_centi: 100,
                tf_answers: None,
                tf_correct_map: None,
                tf_correct_count: None,
                true_false_items: vec![],
                short_answer: None,
                accepted_answers: vec![],
                essay_text: None,
                essay_media_ids: vec![],
                sample_answer: None,
                essay_grading: None,
                image_url: None,
                mermaid_diagram: None,
                interactive_graph: None,
                media_blocks: vec![],
                explanation_media_blocks: vec![],
            }
        };

        let sub = Submission {
            id: "sub-diag-1".into(),
            exam_id: "ex-1".into(),
            attempt_id: Some("att-1".into()),
            exam_title: "Đề Toán 12".into(),
            subject: "Toán học".into(),
            share_code: "TOAN12".into(),
            student_id: Some("stu-1".into()),
            guest_session_id: None,
            student_name: "Minh".into(),
            class_name: "12A1".into(),
            answers: vec![],
            question_timings: vec![
                QuestionTiming { question_id: "q1".into(), time_ms: 1_500 },
                QuestionTiming { question_id: "q2".into(), time_ms: 45_000 },
                QuestionTiming { question_id: "q3".into(), time_ms: 80_000 },
                QuestionTiming { question_id: "q4".into(), time_ms: 120_000 },
            ],
            score: 5.0,
            correct_count: 2,
            total_questions: 4,
            time_spent_seconds: 246,
            tab_switch_count: 1,
            is_late: false,
            client_id: None,
            submitted_at: "2026-12-26T10:00:00Z".into(),
            schema_version: 2,
            total_score_centi: Some(200),
            max_score_centi: Some(400),
            duration_ms: 246_500,
            submitted_at_ms: 1_766_740_000_000,
            status: GradingStatus::Graded,
            graded_by: GradedBy::Auto,
            exam_mode: ExamMode::Exam,
            sub_exam_code: None,
            snapshot_id: None,
            question_ids: vec!["q1".into(), "q2".into(), "q3".into(), "q4".into()],
            total_score_snapshot: Some(10.0),
            section_scores: vec![],
            question_results: vec![
                mk_detail("q1", "Logarit", false, QuestionType::McqSingle, CognitiveLevel::Remember),
                mk_detail("q2", "Tích phân", false, QuestionType::TrueFalseGroup, CognitiveLevel::Understand),
                mk_detail("q3", "Tích phân", true, QuestionType::ShortAnswer, CognitiveLevel::Apply),
                mk_detail("q4", "Hình không gian", true, QuestionType::Essay, CognitiveLevel::HighApply),
            ],
            cheat_logs: vec![CheatLogEntry {
                id: "cl-1".into(),
                attempt_id: "att-1".into(),
                exam_id: "ex-1".into(),
                student_id: Some("stu-1".into()),
                student_name: "Minh".into(),
                event_type: "visibility_hidden".into(),
                detail: String::new(),
                timestamp_ms: 1_000,
                timestamp_iso: "2026-12-26T09:58:00Z".into(),
            }],
            variant_snapshot: None,
        };

        let report = build_attempt_diagnostic_report(&sub, None, None, None);
        // Logarit = 0%, Tích phân = 50% (< 60%), Hình không gian = 100%
        assert_eq!(report.weak_topics, vec!["Logarit", "Tích phân"]);
        assert_eq!(report.question_type_breakdown.len(), 4);
        assert_eq!(report.bloom_breakdown.len(), 4);
        assert_eq!(report.pacing.rapid_guess_count, 1);
        assert_eq!(report.proctor_summary.grouped_events[0].label_vi, "Chuyển khỏi màn hình làm bài");
        assert!(report.recommendations.iter().any(|r| r.target_path.starts_with("/mistakes")));
        assert!(report.recommendations.iter().any(|r| r.target_path.starts_with("/library")));
    }
}
