use crate::error::{AppError, AppResult};
use crate::models::{
    AnswerEntry, AttemptSnapshot, CognitiveLevel, EssayGradingResult, Exam, ExamPassageGroup,
    ExamSection, ExamSectionDef, GradedBy, GradingStatus, Question, QuestionSnapshot, QuestionType,
    ReadingPassage, ScoringRule, SectionScoreSummary, SectionScoringConfig, SectionScoringMode,
    ShuffleGroupsMode, SubmissionDetail,
};
use rand::rngs::StdRng;
use rand::seq::SliceRandom;
use rand::SeedableRng;
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::Decimal;
use std::collections::{HashMap, HashSet};

/// Exact conversion from integer centi-points to 2-decimal f64 without IEEE-754 drift.
pub fn centi_to_points(centi: i64) -> f64 {
    Decimal::new(centi, 2).to_f64().unwrap_or(0.0)
}

/// Exact conversion from integer milli-points (1000 = 1.000 pt) to `rust_decimal::Decimal`.
#[allow(dead_code)]
pub fn milli_to_decimal(milli: i64) -> Decimal {
    Decimal::new(milli, 3)
}

/// Exact Part II True/False progressive scoring in millipoints using `rust_decimal` (zero float drift).
#[allow(dead_code)]
pub fn score_true_false_group_milli(
    correct_sub_count: usize,
    tf_tiers_milli: &[i64; 5],
    max_points_milli: i64,
) -> i64 {
    if max_points_milli <= 0 {
        return 0;
    }
    let idx = correct_sub_count.min(4);
    let tier = tf_tiers_milli[idx].max(0);
    let tier_max = tf_tiers_milli[4].max(1);
    if max_points_milli == tier_max {
        return tier;
    }
    let scaled = (Decimal::from(tier) * Decimal::from(max_points_milli) / Decimal::from(tier_max))
        .round_dp(0);
    scaled.to_i64().unwrap_or(0).clamp(0, max_points_milli)
}

/// Applies Section-Based Scoring (`PerSectionTotal` or `PerQuestionByPart`) onto `questions`
/// using exact `rust_decimal` + Hamilton largest-remainder in millipoints (`1000 = 1.000 pt`),
/// storing exact centi-points (`points_centi`) and Part II `ScoringRule` on each question.
/// Returns total exam score in millipoints.
pub fn apply_section_scoring(
    questions: &mut [Question],
    cfg: &SectionScoringConfig,
) -> AppResult<i64> {
    // Validate monotonic non-negative Part II tiers
    for w in cfg.tf_tiers_milli.windows(2) {
        if w[0] < 0 || w[1] < w[0] {
            return Err(AppError::validation(
                "INVALID_TF_TIERS",
                "Thang điểm Phần II Đúng/Sai phải không âm và tăng dần từ 0 đến 4 ý đúng.",
            ));
        }
    }

    let part_ii_rule = ScoringRule {
        true_false_points_centi: [
            (Decimal::new(cfg.tf_tiers_milli[0], 1).round_dp(0)).to_i64().unwrap_or(0),
            (Decimal::new(cfg.tf_tiers_milli[1], 1).round_dp(0)).to_i64().unwrap_or(0),
            (Decimal::new(cfg.tf_tiers_milli[2], 1).round_dp(0)).to_i64().unwrap_or(0),
            (Decimal::new(cfg.tf_tiers_milli[3], 1).round_dp(0)).to_i64().unwrap_or(0),
            (Decimal::new(cfg.tf_tiers_milli[4], 1).round_dp(0)).to_i64().unwrap_or(0),
        ],
    };

    let mut by_sec: HashMap<ExamSection, Vec<usize>> = HashMap::new();
    for (i, q) in questions.iter().enumerate() {
        by_sec.entry(q.effective_section()).or_default().push(i);
    }

    let mut total_milli = 0_i64;
    for (sec, indices) in by_sec {
        let count = indices.len() as i64;
        if count == 0 {
            continue;
        }
        match cfg.mode {
            SectionScoringMode::PerSectionTotal => {
                if let Some(&sec_total_milli) = cfg.section_totals_milli.get(&sec) {
                    if sec_total_milli < 0 {
                        return Err(AppError::validation(
                            "INVALID_SECTION_SCORE",
                            "Tổng điểm từng phần không được âm.",
                        ));
                    }
                    let sec_total_centi = Decimal::new(sec_total_milli, 1)
                        .round_dp(0)
                        .to_i64()
                        .unwrap_or(0);
                    let base = sec_total_centi / count;
                    let rem = (sec_total_centi % count).max(0) as usize;
                    for (pos, &qi) in indices.iter().enumerate() {
                        let extra = if pos < rem { 1 } else { 0 };
                        questions[qi].points_centi = Some(base + extra);
                        if sec == ExamSection::PartIi {
                            questions[qi].scoring_rule = Some(part_ii_rule.clone());
                        }
                    }
                    total_milli += sec_total_milli;
                } else {
                    for &qi in &indices {
                        total_milli += questions[qi].effective_points_centi() * 10;
                    }
                }
            }
            SectionScoringMode::PerQuestionByPart => {
                if let Some(&per_q_milli) = cfg.per_question_milli.get(&sec) {
                    if per_q_milli < 0 {
                        return Err(AppError::validation(
                            "INVALID_SECTION_SCORE",
                            "Điểm mỗi câu theo phần không được âm.",
                        ));
                    }
                    let per_q_centi = Decimal::new(per_q_milli, 1)
                        .round_dp(0)
                        .to_i64()
                        .unwrap_or(0);
                    for &qi in &indices {
                        questions[qi].points_centi = Some(per_q_centi);
                        if sec == ExamSection::PartIi {
                            questions[qi].scoring_rule = Some(part_ii_rule.clone());
                        }
                    }
                    total_milli += per_q_milli * count;
                } else {
                    for &qi in &indices {
                        total_milli += questions[qi].effective_points_centi() * 10;
                    }
                }
            }
        }
    }

    Ok(total_milli)
}

/// Converts f64 score to integer centi-points using exact half-up rounding.
pub fn points_to_centi(pts: f64) -> i64 {
    if !pts.is_finite() {
        return 0;
    }
    (pts * 100.0).round() as i64
}

/// Rounds centi-points to a configured step (e.g. 25 = 0.25 pt) and clamps to [0, max_centi].
pub fn round_and_clamp_centi(raw_centi: i64, step_centi: i64, max_centi: i64) -> i64 {
    let clamped = raw_centi.clamp(0, max_centi.max(0));
    if step_centi <= 1 {
        return clamped;
    }
    let rounded = ((clamped as f64 / step_centi as f64).round() as i64) * step_centi;
    rounded.clamp(0, max_centi.max(0))
}

/// Scores a Part II True/False 4-statement group using integer centi-points.
/// Default rule: 0->0, 1->10 (0.1), 2->25 (0.25), 3->50 (0.5), 4->100 (1.0).
/// When `max_points_centi <= 0` (diagnostic/survey 0-point question), ALWAYS awards 0!
pub fn score_true_false_group(
    correct_sub_count: usize,
    rule: &ScoringRule,
    max_points_centi: i64,
) -> i64 {
    if max_points_centi <= 0 {
        return 0;
    }
    let idx = correct_sub_count.min(4);
    let base_centi = rule.true_false_points_centi[idx].max(0);
    if max_points_centi == 100 {
        base_centi
    } else {
        // Scale proportionally relative to the rule's max entry (normally 100)
        let rule_max = rule.true_false_points_centi[4].max(1);
        (base_centi * max_points_centi + rule_max / 2) / rule_max
    }
}

/// Validates and normalizes a Part III Short Answer strictly per Vietnam Ministry A50 standard:
/// - Maximum 4 characters
/// - Only ASCII digits `0-9`, optional leading `-` at index 0, and at most one decimal comma `,`
/// - Automatically normalizes `.` -> `,` and Unicode minus (`−`, `–`) -> `-`
/// - Rejects leading/trailing `,`, bare `-`, `-,`, or strings longer than 4 chars.
pub fn validate_a50_short_answer(raw: &str) -> Result<String, String> {
    let normalized = raw
        .trim()
        .replace(['\u{00a0}', ' '], "")
        .replace(['−', '–'], "-")
        .replace('.', ",");

    if normalized.is_empty() {
        return Err("Đáp án trả lời ngắn không được để trống.".to_string());
    }
    if normalized.chars().count() > 4 {
        return Err(format!(
            "Đáp án '{}' vượt quá 4 ký tự theo quy định trả lời ngắn (tối đa 4 ô: số 0-9, dấu '-' ở đầu và tối đa 1 dấu ',').",
            raw.trim()
        ));
    }

    let chars: Vec<char> = normalized.chars().collect();
    let mut comma_count = 0usize;
    let mut digit_count = 0usize;

    for (idx, &ch) in chars.iter().enumerate() {
        match ch {
            '0'..='9' => digit_count += 1,
            '-' => {
                if idx != 0 {
                    return Err(format!(
                        "Dấu '-' trong đáp án '{}' chỉ được phép đứng ở vị trí đầu tiên (đúng định dạng trả lời ngắn).",
                        raw.trim()
                    ));
                }
            }
            ',' => {
                comma_count += 1;
                if comma_count > 1 {
                    return Err(format!(
                        "Đáp án '{}' chỉ được phép chứa tối đa 1 dấu phẩy thập phân ','.",
                        raw.trim()
                    ));
                }
                if idx == 0 || idx == chars.len() - 1 {
                    return Err(format!(
                        "Dấu ',' trong đáp án '{}' không được nằm ở đầu hoặc cuối.",
                        raw.trim()
                    ));
                }
                if idx == 1 && chars[0] == '-' {
                    return Err(format!(
                        "Đáp án '{}' không hợp lệ (dấu ',' không thể đứng ngay sau dấu '-').",
                        raw.trim()
                    ));
                }
            }
            _ => {
                return Err(format!(
                    "Đáp án '{}' chứa ký tự '{}' không hợp lệ theo định dạng trả lời ngắn (chỉ cho phép 0-9, '-' ở đầu và ',').",
                    raw.trim(),
                    ch
                ));
            }
        }
    }

    if digit_count == 0 {
        return Err(format!(
            "Đáp án '{}' phải chứa ít nhất một chữ số 0-9.",
            raw.trim()
        ));
    }

    Ok(normalized)
}

/// Normalizes a Part III short answer: trims whitespace, collapses spaces, converts Vietnamese
/// decimal comma to dot for numeric expressions, strips leading '+', and lowercases.
pub fn normalize_short_answer(raw: &str) -> String {
    let trimmed = raw
        .trim()
        .replace('\u{00a0}', " ")
        .replace(['−', '–'], "-");
    let collapsed = trimmed.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.is_empty() {
        return String::new();
    }

    // If it matches a decimal number written with comma (e.g. "-12,5", "+0,25", "12,34")
    let compact = collapsed.replace(' ', "");
    if looks_like_numeric_with_comma(&compact) {
        let dot = compact.replace(',', ".");
        return normalize_numeric_str(&dot);
    }
    if looks_like_numeric_with_dot(&compact) {
        return normalize_numeric_str(&compact);
    }

    collapsed.to_lowercase()
}

fn looks_like_numeric_with_comma(s: &str) -> bool {
    let body = s.strip_prefix('-').or_else(|| s.strip_prefix('+')).unwrap_or(s);
    if body.is_empty() {
        return false;
    }
    let comma_count = body.chars().filter(|&c| c == ',').count();
    let dot_count = body.chars().filter(|&c| c == '.').count();
    comma_count == 1
        && dot_count == 0
        && body.chars().all(|c| c.is_ascii_digit() || c == ',')
        && body.chars().any(|c| c.is_ascii_digit())
}

fn looks_like_numeric_with_dot(s: &str) -> bool {
    let body = s.strip_prefix('-').or_else(|| s.strip_prefix('+')).unwrap_or(s);
    if body.is_empty() {
        return false;
    }
    let dot_count = body.chars().filter(|&c| c == '.').count();
    let comma_count = body.chars().filter(|&c| c == ',').count();
    dot_count <= 1
        && comma_count == 0
        && body.chars().all(|c| c.is_ascii_digit() || c == '.')
        && body.chars().any(|c| c.is_ascii_digit())
}

fn normalize_numeric_str(s: &str) -> String {
    let stripped = s.strip_prefix('+').unwrap_or(s);
    if let Ok(val) = stripped.parse::<f64>() {
        if val.is_finite() {
            if val == 0.0 {
                return "0".to_string();
            }
            // Strip redundant trailing fractional zeros (e.g. "12.50" -> "12.5", "4.0" -> "4")
            let formatted = format!("{val}");
            return formatted;
        }
    }
    stripped.to_string()
}

#[allow(dead_code)]
pub fn parse_short_number(raw: &str) -> Option<f64> {
    let norm = normalize_short_answer(raw);
    if norm.is_empty() {
        return None;
    }
    let v = norm.parse::<f64>().ok()?;
    if v.is_finite() {
        Some(v)
    } else {
        None
    }
}

pub fn is_short_answer_match(
    student_raw: &str,
    accepted_answers: &[String],
    numeric_tolerance: Option<f64>,
) -> bool {
    let student_norm = normalize_short_answer(student_raw);
    if student_norm.is_empty() {
        return false;
    }
    let student_num = student_norm.parse::<f64>().ok().filter(|v| v.is_finite());

    for acc in accepted_answers {
        let acc_norm = normalize_short_answer(acc);
        if acc_norm.is_empty() {
            continue;
        }
        if student_norm == acc_norm {
            return true;
        }
        if let (Some(eps), Some(sn), Some(an)) = (
            numeric_tolerance.filter(|e| *e >= 0.0 && e.is_finite()),
            student_num,
            acc_norm.parse::<f64>().ok().filter(|v| v.is_finite()),
        ) {
            if (sn - an).abs() <= eps + 1e-12 {
                return true;
            }
        }
    }
    false
}

#[derive(Debug, Clone)]
pub struct GradedAttemptOutput {
    pub total_score_centi: i64,
    pub max_score_centi: i64,
    /// Legacy 0..10 float display score (exact centi-point division)
    pub score: f64,
    pub correct_count: usize,
    pub total_questions: usize,
    pub status: GradingStatus,
    pub graded_by: GradedBy,
    pub details: Vec<SubmissionDetail>,
    pub section_scores: Vec<SectionScoreSummary>,
    pub has_pending_essay: bool,
    pub pending_essay_question_ids: Vec<String>,
}

/// Grades an attempt against its immutable AttemptSnapshot using exact integer centi-points.
pub fn grade_snapshot(
    snapshot: &AttemptSnapshot,
    answers: &[AnswerEntry],
    existing_essay_grades: &HashMap<String, EssayGradingResult>,
    has_healthy_ai: bool,
) -> GradedAttemptOutput {
    let ans_map: HashMap<&str, &AnswerEntry> = answers
        .iter()
        .map(|a| (a.question_id.as_str(), a))
        .collect();

    let mut total_score_centi = 0i64;
    let mut max_score_centi = 0i64;
    let mut correct_count = 0usize;
    let mut details = Vec::with_capacity(snapshot.questions.len());
    let mut pending_essay_question_ids = Vec::new();
    let mut used_ai = false;
    let mut used_teacher = false;

    let mut sec_buckets: HashMap<ExamSection, (i64, i64, usize, usize)> = HashMap::new();

    for q in &snapshot.questions {
        let q_max_centi = q.points_centi.max(0);
        max_score_centi += q_max_centi;

        let entry_opt = ans_map.get(q.id.as_str()).copied();
        let (detail, awarded_centi, is_full_correct) = match q.question_type {
            QuestionType::McqSingle => {
                let selected = entry_opt.and_then(|e| e.selected_index);
                let ok = selected == Some(q.correct_index);
                let awarded = if ok { q_max_centi } else { 0 };
                (
                    build_base_detail(q, selected, ok, awarded, q_max_centi),
                    awarded,
                    ok,
                )
            }
            QuestionType::TrueFalseGroup => {
                let tf_map = entry_opt
                    .and_then(|e| e.tf_answers.clone())
                    .unwrap_or_default();
                let mut tf_correct_map = HashMap::new();
                let mut sub_correct = 0usize;
                for item in &q.true_false_items {
                    tf_correct_map.insert(item.id.clone(), item.is_true);
                    if tf_map.get(&item.id).copied() == Some(item.is_true) {
                        sub_correct += 1;
                    }
                }
                let rule = &q.scoring_rule;
                let awarded = score_true_false_group(sub_correct, rule, q_max_centi);
                let full_ok = !q.true_false_items.is_empty()
                    && sub_correct == q.true_false_items.len();
                let mut d = build_base_detail(q, None, full_ok, awarded, q_max_centi);
                d.tf_answers = Some(tf_map);
                d.tf_correct_map = Some(tf_correct_map);
                d.tf_correct_count = Some(sub_correct);
                d.true_false_items = if q.sub_item_order.len() == q.true_false_items.len() {
                    q.sub_item_order
                        .iter()
                        .filter_map(|&idx| q.true_false_items.get(idx).cloned())
                        .collect()
                } else {
                    q.true_false_items.clone()
                };
                (d, awarded, full_ok)
            }
            QuestionType::ShortAnswer => {
                let raw = entry_opt
                    .and_then(|e| e.short_answer.as_deref())
                    .unwrap_or("");
                let ok = is_short_answer_match(raw, &q.accepted_answers, q.numeric_tolerance);
                let awarded = if ok { q_max_centi } else { 0 };
                let mut d = build_base_detail(q, None, ok, awarded, q_max_centi);
                d.short_answer = entry_opt.and_then(|e| e.short_answer.clone());
                d.accepted_answers = q.accepted_answers.clone();
                (d, awarded, ok)
            }
            QuestionType::Essay => {
                let essay_text = entry_opt
                    .and_then(|e| e.essay_text.clone())
                    .unwrap_or_default();
                let essay_media_ids = entry_opt
                    .map(|e| e.essay_media_ids.clone())
                    .unwrap_or_default();
                let is_empty = essay_text.trim().is_empty() && essay_media_ids.is_empty();

                let grading = if let Some(existing) = existing_essay_grades.get(&q.id) {
                    match existing.graded_by {
                        GradedBy::Ai => used_ai = true,
                        GradedBy::Teacher => used_teacher = true,
                        GradedBy::Hybrid => {
                            used_ai = true;
                            used_teacher = true;
                        }
                        GradedBy::Auto => {}
                    }
                    Some(existing.clone())
                } else if is_empty {
                    Some(EssayGradingResult {
                        status: GradingStatus::Graded,
                        graded_by: GradedBy::Auto,
                        awarded_score_centi: Some(0),
                        max_score_centi: q_max_centi,
                        criteria_breakdown: Vec::new(),
                        strengths: Vec::new(),
                        mistakes: vec!["Thí sinh không nộp bài làm tự luận.".to_string()],
                        improvement_suggestions: Vec::new(),
                        manual_override_score_centi: None,
                        teacher_comment: None,
                        notice: None,
                        graded_at: Some(crate::models::now_iso()),
                    })
                } else {
                    pending_essay_question_ids.push(q.id.clone());
                    let status = if has_healthy_ai {
                        GradingStatus::PendingAi
                    } else {
                        GradingStatus::PendingManualReview
                    };
                    let notice = if has_healthy_ai {
                        Some("Bài làm đang chờ AI chấm theo biểu điểm rubric.".to_string())
                    } else {
                        Some("Chưa cấu hình GEMINI_API_KEYS trong môi trường (.env.example). Câu tự luận đã được chuyển sang trạng thái chờ giáo viên chấm tay (PENDING_MANUAL_REVIEW).".to_string())
                    };
                    Some(EssayGradingResult {
                        status,
                        graded_by: GradedBy::Auto,
                        awarded_score_centi: None,
                        max_score_centi: q_max_centi,
                        criteria_breakdown: Vec::new(),
                        strengths: Vec::new(),
                        mistakes: Vec::new(),
                        improvement_suggestions: Vec::new(),
                        manual_override_score_centi: None,
                        teacher_comment: None,
                        notice,
                        graded_at: None,
                    })
                };

                let awarded = grading
                    .as_ref()
                    .and_then(|g| g.manual_override_score_centi.or(g.awarded_score_centi))
                    .unwrap_or(0)
                    .clamp(0, q_max_centi);
                let full_ok = q_max_centi > 0 && awarded == q_max_centi;
                let mut d = build_base_detail(q, None, full_ok, awarded, q_max_centi);
                d.essay_text = Some(essay_text);
                d.essay_media_ids = essay_media_ids;
                d.sample_answer = q.sample_answer.clone();
                d.essay_grading = grading;
                (d, awarded, full_ok)
            }
        };

        total_score_centi += awarded_centi;
        if is_full_correct {
            correct_count += 1;
        }
        let sec = sec_buckets.entry(q.section).or_insert((0, 0, 0, 0));
        sec.0 += awarded_centi;
        sec.1 += q_max_centi;
        if is_full_correct {
            sec.2 += 1;
        }
        sec.3 += 1;
        details.push(detail);
    }

    // Legacy v1 compatibility: proportional /10.0 scaling
    let (final_score_centi, final_max_centi, display_score) = if snapshot.schema_version < 2 {
        let total_q = snapshot.questions.len();
        let legacy_centi = if total_q == 0 {
            0
        } else {
            ((correct_count as f64 / total_q as f64) * 1000.0).round() as i64
        };
        (legacy_centi, 1000, centi_to_points(legacy_centi))
    } else {
        (total_score_centi, max_score_centi, centi_to_points(total_score_centi))
    };

    let mut sections: Vec<(ExamSection, (i64, i64, usize, usize))> = sec_buckets.into_iter().collect();
    sections.sort_by_key(|(s, _)| s.sort_order());
    let section_scores = sections
        .into_iter()
        .map(|(section, (sc, mc, cc, tq))| SectionScoreSummary {
            section,
            label: section.label_vi().to_string(),
            score_centi: sc,
            max_score_centi: mc,
            correct_count: cc,
            total_questions: tq,
        })
        .collect();

    let has_pending_essay = !pending_essay_question_ids.is_empty();
    let status = if has_pending_essay {
        if has_healthy_ai {
            GradingStatus::GradingAi
        } else {
            GradingStatus::PendingManualReview
        }
    } else {
        GradingStatus::Graded
    };
    let graded_by = match (used_ai, used_teacher) {
        (true, true) => GradedBy::Hybrid,
        (true, false) => GradedBy::Ai,
        (false, true) => GradedBy::Teacher,
        (false, false) => GradedBy::Auto,
    };

    GradedAttemptOutput {
        total_score_centi: final_score_centi,
        max_score_centi: final_max_centi,
        score: display_score,
        correct_count,
        total_questions: snapshot.questions.len(),
        status,
        graded_by,
        details,
        section_scores,
        has_pending_essay,
        pending_essay_question_ids,
    }
}

/// Recomputes a submission's total centi-points after an AI grade or teacher manual override.
pub fn recompute_submission_totals(details: &[SubmissionDetail]) -> (i64, i64, usize, Vec<SectionScoreSummary>, GradingStatus, GradedBy) {
    let mut total_centi = 0i64;
    let mut max_centi = 0i64;
    let mut correct_count = 0usize;
    let mut sec_buckets: HashMap<ExamSection, (i64, i64, usize, usize)> = HashMap::new();
    let mut has_pending = false;
    let mut used_ai = false;
    let mut used_teacher = false;

    for d in details {
        let awarded = match d.question_type {
            QuestionType::Essay => {
                if let Some(g) = &d.essay_grading {
                    if matches!(g.status, GradingStatus::PendingAi | GradingStatus::GradingAi | GradingStatus::PendingManualReview) {
                        has_pending = true;
                    }
                    match g.graded_by {
                        GradedBy::Ai => used_ai = true,
                        GradedBy::Teacher => used_teacher = true,
                        GradedBy::Hybrid => {
                            used_ai = true;
                            used_teacher = true;
                        }
                        GradedBy::Auto => {}
                    }
                    g.manual_override_score_centi
                        .or(g.awarded_score_centi)
                        .unwrap_or(0)
                        .clamp(0, d.max_points_centi.max(0))
                } else {
                    d.awarded_points_centi
                }
            }
            _ => d.awarded_points_centi,
        };
        total_centi += awarded;
        max_centi += d.max_points_centi.max(0);
        if d.is_correct {
            correct_count += 1;
        }
        let b = sec_buckets.entry(d.section).or_insert((0, 0, 0, 0));
        b.0 += awarded;
        b.1 += d.max_points_centi.max(0);
        if d.is_correct {
            b.2 += 1;
        }
        b.3 += 1;
    }

    let mut sections: Vec<_> = sec_buckets.into_iter().collect();
    sections.sort_by_key(|(s, _)| s.sort_order());
    let section_scores = sections
        .into_iter()
        .map(|(section, (sc, mc, cc, tq))| SectionScoreSummary {
            section,
            label: section.label_vi().to_string(),
            score_centi: sc,
            max_score_centi: mc,
            correct_count: cc,
            total_questions: tq,
        })
        .collect();

    let status = if has_pending {
        GradingStatus::PendingManualReview
    } else {
        GradingStatus::Graded
    };
    let graded_by = match (used_ai, used_teacher) {
        (true, true) => GradedBy::Hybrid,
        (true, false) => GradedBy::Ai,
        (false, true) => GradedBy::Teacher,
        (false, false) => GradedBy::Auto,
    };

    (total_centi, max_centi, correct_count, section_scores, status, graded_by)
}

fn build_base_detail(
    q: &QuestionSnapshot,
    selected_index: Option<usize>,
    is_correct: bool,
    awarded_points_centi: i64,
    max_points_centi: i64,
) -> SubmissionDetail {
    SubmissionDetail {
        question_id: q.id.clone(),
        selected_index,
        correct_index: q.correct_index,
        is_correct,
        explanation: q.explanation.clone(),
        content: q.content.clone(),
        options: q.options.clone(),
        question_type: q.question_type,
        section: q.section,
        cognitive_level: q.cognitive_level,
        topic_tag: q.topic_tag.clone(),
        awarded_points_centi,
        max_points_centi,
        tf_answers: None,
        tf_correct_map: None,
        tf_correct_count: None,
        true_false_items: Vec::new(),
        short_answer: None,
        accepted_answers: Vec::new(),
        essay_text: None,
        essay_media_ids: Vec::new(),
        sample_answer: None,
        essay_grading: None,
        image_url: q.image_url.clone(),
        mermaid_diagram: q.mermaid_diagram.clone(),
        interactive_graph: q.interactive_graph.clone(),
        media_blocks: q.media_blocks.clone(),
        explanation_media_blocks: q.explanation_media_blocks.clone(),
    }
}

pub fn build_cognitive_and_topic_breakdown(
    details: &[SubmissionDetail],
) -> (Vec<BreakdownEntry>, Vec<BreakdownEntry>) {
    let mut cog: HashMap<CognitiveLevel, (i64, i64, usize)> = HashMap::new();
    let mut topic: HashMap<String, (i64, i64, usize)> = HashMap::new();
    for d in details {
        let ce = cog.entry(d.cognitive_level).or_insert((0, 0, 0));
        ce.0 += d.awarded_points_centi;
        ce.1 += d.max_points_centi;
        ce.2 += 1;

        let tname = if d.topic_tag.trim().is_empty() {
            "Tổng hợp".to_string()
        } else {
            d.topic_tag.trim().to_string()
        };
        let te = topic.entry(tname).or_insert((0, 0, 0));
        te.0 += d.awarded_points_centi;
        te.1 += d.max_points_centi;
        te.2 += 1;
    }

    let cog_entries = [
        (CognitiveLevel::Remember, "Nhận biết"),
        (CognitiveLevel::Understand, "Thông hiểu"),
        (CognitiveLevel::Apply, "Vận dụng"),
        (CognitiveLevel::HighApply, "Vận dụng cao"),
    ]
    .into_iter()
    .filter_map(|(k, label)| {
        let (sc, mc, cnt) = cog.get(&k).copied()?;
        let pct = if mc > 0 { ((sc as f64 / mc as f64) * 1000.0).round() / 10.0 } else { 0.0 };
        Some(BreakdownEntry {
            label: label.to_string(),
            score_centi: sc,
            max_score_centi: mc,
            percent: pct,
            question_count: cnt,
        })
    })
    .collect();

    let mut topic_entries: Vec<BreakdownEntry> = topic
        .into_iter()
        .map(|(label, (sc, mc, cnt))| {
            let pct = if mc > 0 { ((sc as f64 / mc as f64) * 1000.0).round() / 10.0 } else { 0.0 };
            BreakdownEntry {
                label,
                score_centi: sc,
                max_score_centi: mc,
                percent: pct,
                question_count: cnt,
            }
        })
        .collect();
    topic_entries.sort_by(|a, b| a.label.cmp(&b.label));
    (cog_entries, topic_entries)
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct BreakdownEntry {
    pub label: String,
    pub score_centi: i64,
    pub max_score_centi: i64,
    pub percent: f64,
    pub question_count: usize,
}

// =========================================================================
// SMART SEEDED HIERARCHICAL FISHER-YATES SHUFFLE (v8.0)
// =========================================================================

#[derive(Debug, Clone)]
pub struct HierarchicalAttemptBundle {
    pub snapshot: AttemptSnapshot,
    pub sections: Vec<ExamSectionDef>,
    pub passage_groups: Vec<ExamPassageGroup>,
    pub question_section_map: HashMap<String, String>,
}

fn seeded_std_rng(seed_str: &str) -> StdRng {
    let hash = blake3::hash(seed_str.as_bytes());
    StdRng::from_seed(*hash.as_bytes())
}

enum ShuffleUnit<'a> {
    Standalone(&'a Question),
    PassageBlock {
        questions: Vec<&'a Question>,
        shuffle_inner: bool,
    },
}

fn shuffle_section_units<'a>(
    qs: Vec<&'a Question>,
    q_to_passage: &HashMap<String, String>,
    pg_shuffle_inner: &HashMap<String, bool>,
    exam_shuffle_questions: bool,
    section_shuffle_items: bool,
    rng: &mut StdRng,
) -> Vec<&'a Question> {
    if qs.is_empty() {
        return Vec::new();
    }
    let mut units: Vec<ShuffleUnit<'a>> = Vec::with_capacity(qs.len());
    let mut passage_unit_pos: HashMap<String, usize> = HashMap::new();

    for q in qs {
        let pid_opt = q
            .passage_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .or_else(|| q_to_passage.get(&q.id).cloned());

        if let Some(pid) = pid_opt {
            if let Some(&pos) = passage_unit_pos.get(&pid) {
                if let ShuffleUnit::PassageBlock {
                    ref mut questions, ..
                } = units[pos]
                {
                    questions.push(q);
                }
            } else {
                let shuffle_inner = pg_shuffle_inner.get(&pid).copied().unwrap_or(false);
                let pos = units.len();
                passage_unit_pos.insert(pid, pos);
                units.push(ShuffleUnit::PassageBlock {
                    questions: vec![q],
                    shuffle_inner,
                });
            }
        } else {
            units.push(ShuffleUnit::Standalone(q));
        }
    }

    if exam_shuffle_questions && section_shuffle_items && units.len() > 1 {
        units.shuffle(rng);
    }

    let mut out = Vec::new();
    for unit in units {
        match unit {
            ShuffleUnit::Standalone(q) => out.push(q),
            ShuffleUnit::PassageBlock {
                mut questions,
                shuffle_inner,
            } => {
                // Respect `shuffle_inner_questions`:
                // - `false` (LOCKED): preserves sequential child order (Cloze Test (1)...(2)...!)
                // - `true`: shuffles child questions inside this passage while keeping them tightly bound!
                if exam_shuffle_questions && shuffle_inner && questions.len() > 1 {
                    questions.shuffle(rng);
                }
                out.extend(questions);
            }
        }
    }
    out
}

/// Builds an immutable `AttemptSnapshot` + structured `sections` & `passage_groups` using
/// deterministic per-attempt `attempt_seed` Hierarchical Fisher-Yates shuffling:
/// 1. Keeps multi-section structure intact (respecting per-section `shuffle_items` and `shuffle_groups`).
/// 2. Keeps every `passage_group` tightly bound as an atomic block with ALL its child questions.
/// 3. Respects `passage_group.shuffle_inner_questions` (`false` locks Cloze Test order, `true` shuffles comprehension children).
/// 4. Independently shuffles A/B/C/D MCQ options (preserving pinned/auto-pinned options) and True/False a/b/c/d items.
pub fn build_hierarchical_attempt_snapshot(
    attempt_id: &str,
    exam: &Exam,
    questions_pool: &[Question],
    sub_exam_code: Option<String>,
    available_to_ms: Option<i64>,
    now_ms: i64,
    attempt_seed: &str,
) -> HierarchicalAttemptBundle {
    let sub_cfg = exam.effective_sub_exam_config();
    let mut rng = seeded_std_rng(attempt_seed);

    let effective_pgs = exam.effective_passage_groups();
    let mut pg_by_id: HashMap<String, ExamPassageGroup> = HashMap::new();
    let mut pg_shuffle_inner: HashMap<String, bool> = HashMap::new();
    let mut q_to_passage: HashMap<String, String> = HashMap::new();

    for pg in &effective_pgs {
        if pg.id.trim().is_empty() {
            continue;
        }
        pg_by_id.insert(pg.id.clone(), pg.clone());
        pg_shuffle_inner.insert(pg.id.clone(), pg.shuffle_inner_questions);
        for qid in &pg.question_ids {
            q_to_passage.entry(qid.clone()).or_insert_with(|| pg.id.clone());
        }
    }
    for p in &exam.passages {
        if !p.id.trim().is_empty() {
            pg_by_id.entry(p.id.clone()).or_insert_with(|| ExamPassageGroup {
                id: p.id.clone(),
                section_id: None,
                title: p.title.clone(),
                passage_content: p.content.clone(),
                media_urls: p.media_urls.clone(),
                shuffle_inner_questions: false,
                question_ids: Vec::new(),
            });
            pg_shuffle_inner.entry(p.id.clone()).or_insert(false);
        }
    }
    for q in questions_pool {
        if let Some(pid) = q.passage_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            q_to_passage.insert(q.id.clone(), pid.to_string());
        }
    }

    let custom_sections = exam.effective_sections();
    let mut ordered_questions: Vec<&Question> = Vec::with_capacity(questions_pool.len());
    let mut question_section_map: HashMap<String, String> = HashMap::with_capacity(questions_pool.len());
    let mut final_sections: Vec<ExamSectionDef> = Vec::new();
    let mut chosen_legacy_order: Vec<ExamSection> = Vec::new();

    if !custom_sections.is_empty() {
        let mut secs = custom_sections;
        secs.sort_by_key(|s| s.order);
        match sub_cfg.shuffle_groups {
            ShuffleGroupsMode::None => {}
            ShuffleGroupsMode::All => {
                if secs.len() > 1 {
                    secs.shuffle(&mut rng);
                }
            }
            ShuffleGroupsMode::BySet => {
                let mut objective: Vec<ExamSectionDef> = secs
                    .iter()
                    .filter(|s| s.part != Some(ExamSection::PartIv))
                    .cloned()
                    .collect();
                let essays: Vec<ExamSectionDef> = secs
                    .iter()
                    .filter(|s| s.part == Some(ExamSection::PartIv))
                    .cloned()
                    .collect();
                if objective.len() > 1 {
                    objective.shuffle(&mut rng);
                }
                objective.extend(essays);
                secs = objective;
            }
        }

        // Map each question_id -> custom section_id
        let mut q_to_sec: HashMap<String, String> = HashMap::new();
        for s in &secs {
            for qid in &s.question_ids {
                q_to_sec.entry(qid.clone()).or_insert_with(|| s.id.clone());
            }
            for pgid in &s.passage_group_ids {
                if let Some(pg) = pg_by_id.get(pgid) {
                    for qid in &pg.question_ids {
                        q_to_sec.entry(qid.clone()).or_insert_with(|| s.id.clone());
                    }
                }
            }
        }
        for pg in pg_by_id.values() {
            if let Some(ref sid) = pg.section_id {
                if secs.iter().any(|s| &s.id == sid) {
                    for qid in &pg.question_ids {
                        q_to_sec.entry(qid.clone()).or_insert_with(|| sid.clone());
                    }
                }
            }
        }
        for q in questions_pool {
            if !q_to_sec.contains_key(&q.id) {
                if let Some(pid) = q_to_passage.get(&q.id) {
                    if let Some(sid) = pg_by_id.get(pid).and_then(|pg| pg.section_id.as_ref()) {
                        if secs.iter().any(|s| &s.id == sid) {
                            q_to_sec.insert(q.id.clone(), sid.clone());
                        }
                    }
                }
            }
        }

        let mut sec_buckets: HashMap<String, Vec<&Question>> = HashMap::new();
        let mut unassigned: Vec<&Question> = Vec::new();
        for q in questions_pool {
            if let Some(sid) = q_to_sec.get(&q.id) {
                sec_buckets.entry(sid.clone()).or_default().push(q);
            } else {
                unassigned.push(q);
            }
        }

        for (idx, mut s) in secs.into_iter().enumerate() {
            let qs = sec_buckets.remove(&s.id).unwrap_or_default();
            if qs.is_empty() {
                continue;
            }
            let arranged = shuffle_section_units(
                qs,
                &q_to_passage,
                &pg_shuffle_inner,
                exam.shuffle_questions,
                s.shuffle_items,
                &mut rng,
            );
            let mut sec_qids = Vec::with_capacity(arranged.len());
            let mut sec_pgids = Vec::new();
            for q in arranged {
                let legacy_part = q.effective_section();
                if !chosen_legacy_order.contains(&legacy_part) {
                    chosen_legacy_order.push(legacy_part);
                }
                question_section_map.insert(q.id.clone(), s.id.clone());
                sec_qids.push(q.id.clone());
                if let Some(pid) = q_to_passage.get(&q.id) {
                    if !sec_pgids.contains(pid) {
                        sec_pgids.push(pid.clone());
                    }
                }
                ordered_questions.push(q);
            }
            s.order = idx;
            s.question_ids = sec_qids;
            s.passage_group_ids = sec_pgids;
            final_sections.push(s);
        }

        if !unassigned.is_empty() {
            let arranged = shuffle_section_units(
                unassigned,
                &q_to_passage,
                &pg_shuffle_inner,
                exam.shuffle_questions,
                true,
                &mut rng,
            );
            let fallback_id = "sec_other".to_string();
            let mut sec_qids = Vec::with_capacity(arranged.len());
            let mut sec_pgids = Vec::new();
            for q in arranged {
                let legacy_part = q.effective_section();
                if !chosen_legacy_order.contains(&legacy_part) {
                    chosen_legacy_order.push(legacy_part);
                }
                question_section_map.insert(q.id.clone(), fallback_id.clone());
                sec_qids.push(q.id.clone());
                if let Some(pid) = q_to_passage.get(&q.id) {
                    if !sec_pgids.contains(pid) {
                        sec_pgids.push(pid.clone());
                    }
                }
                ordered_questions.push(q);
            }
            final_sections.push(ExamSectionDef {
                id: fallback_id,
                title: "Phần câu hỏi bổ sung".to_string(),
                description: String::new(),
                order: final_sections.len(),
                shuffle_items: exam.shuffle_questions,
                part: None,
                question_ids: sec_qids,
                passage_group_ids: sec_pgids,
            });
        }
    } else {
        // Legacy flat exam grouped cleanly by canonical ExamSection (Part I..IV)
        let mut grouped: HashMap<ExamSection, Vec<&Question>> = HashMap::new();
        for q in questions_pool {
            grouped.entry(q.effective_section()).or_default().push(q);
        }
        let canonical = [
            ExamSection::PartI,
            ExamSection::PartIi,
            ExamSection::PartIii,
            ExamSection::PartIv,
        ];
        chosen_legacy_order = canonical
            .into_iter()
            .filter(|s| grouped.contains_key(s))
            .collect();
        match sub_cfg.shuffle_groups {
            ShuffleGroupsMode::None => {}
            ShuffleGroupsMode::All => chosen_legacy_order.shuffle(&mut rng),
            ShuffleGroupsMode::BySet => {
                let mut objective: Vec<ExamSection> = chosen_legacy_order
                    .iter()
                    .copied()
                    .filter(|&s| s != ExamSection::PartIv)
                    .collect();
                let has_essay = chosen_legacy_order.contains(&ExamSection::PartIv);
                objective.shuffle(&mut rng);
                if has_essay {
                    objective.push(ExamSection::PartIv);
                }
                chosen_legacy_order = objective;
            }
        }

        for (idx, &section) in chosen_legacy_order.iter().enumerate() {
            let Some(qs) = grouped.remove(&section) else {
                continue;
            };
            let arranged = shuffle_section_units(
                qs,
                &q_to_passage,
                &pg_shuffle_inner,
                exam.shuffle_questions,
                true,
                &mut rng,
            );
            let sec_id = match section {
                ExamSection::PartI => "PART_I",
                ExamSection::PartIi => "PART_II",
                ExamSection::PartIii => "PART_III",
                ExamSection::PartIv => "PART_IV",
            }
            .to_string();
            let mut sec_qids = Vec::with_capacity(arranged.len());
            let mut sec_pgids = Vec::new();
            for q in arranged {
                question_section_map.insert(q.id.clone(), sec_id.clone());
                sec_qids.push(q.id.clone());
                if let Some(pid) = q_to_passage.get(&q.id) {
                    if !sec_pgids.contains(pid) {
                        sec_pgids.push(pid.clone());
                    }
                }
                ordered_questions.push(q);
            }
            final_sections.push(ExamSectionDef {
                id: sec_id,
                title: section.label_vi().to_string(),
                description: String::new(),
                order: idx,
                shuffle_items: exam.shuffle_questions,
                part: Some(section),
                question_ids: sec_qids,
                passage_group_ids: sec_pgids,
            });
        }
    }

    let mut snapshots = Vec::with_capacity(ordered_questions.len());
    let mut total_score_centi: i64 = 0;

    for q in ordered_questions {
        let opt_order = if q.question_type == QuestionType::McqSingle {
            let n = q.options.len();
            let mut order: Vec<usize> = (0..n).collect();
            if exam.shuffle_options && n > 1 {
                let mut movable_slots = Vec::with_capacity(n);
                let mut movable_vals = Vec::with_capacity(n);
                for (i, opt_txt) in q.options.iter().enumerate() {
                    let pinned = q.pinned_option_indices.contains(&i)
                        || crate::matrix::is_auto_pinned_option(opt_txt);
                    if !pinned {
                        movable_slots.push(i);
                        movable_vals.push(i);
                    }
                }
                movable_vals.shuffle(&mut rng);
                for (slot, val) in movable_slots.into_iter().zip(movable_vals) {
                    order[slot] = val;
                }
            }
            order
        } else {
            Vec::new()
        };

        let mut sub_order: Vec<usize> = (0..q.true_false_items.len()).collect();
        if q.question_type == QuestionType::TrueFalseGroup
            && exam.shuffle_true_false_items
            && sub_order.len() > 1
        {
            sub_order.shuffle(&mut rng);
        }

        let resolved_pid = q
            .passage_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .or_else(|| q_to_passage.get(&q.id).cloned());

        let rule = q
            .scoring_rule
            .clone()
            .unwrap_or_else(|| exam.scoring_rule.clone());
        let pts = q.effective_points_centi();
        total_score_centi += pts;
        snapshots.push(QuestionSnapshot {
            id: q.id.clone(),
            section: q.effective_section(),
            question_type: q.question_type,
            content: q.content.clone(),
            options: q.options.clone(),
            option_order: opt_order,
            correct_index: q.correct_index,
            pinned_option_indices: q.pinned_option_indices.clone(),
            true_false_items: q.true_false_items.clone(),
            sub_item_order: sub_order,
            accepted_answers: q.accepted_answers.clone(),
            numeric_tolerance: q.numeric_tolerance,
            unit: q.unit.clone(),
            sample_answer: q.sample_answer.clone(),
            rubric_criteria: q.rubric_criteria.clone(),
            rounding_step_centi: q.rounding_step_centi,
            allow_essay_images: q.allow_essay_images,
            points_centi: pts,
            scoring_rule: rule,
            explanation: q.explanation.clone(),
            hint: q.hint.clone(),
            topic_tag: q.topic_tag.clone(),
            chapter: q.chapter.clone(),
            cognitive_level: q.cognitive_level,
            difficulty: q.difficulty.clone(),
            image_url: q.image_url.clone(),
            media_urls: q.media_urls.clone(),
            passage_id: resolved_pid,
            mermaid_diagram: q.mermaid_diagram.clone(),
            interactive_graph: q.interactive_graph.clone(),
            media_blocks: q.media_blocks.clone(),
            explanation_media_blocks: q.explanation_media_blocks.clone(),
        });
    }

    // Build remapped ReadingPassages + ExamPassageGroups preserving exact shuffled appearance order
    let mut remapped_passages: Vec<ReadingPassage> = Vec::new();
    let mut remapped_passage_groups: Vec<ExamPassageGroup> = Vec::new();
    let mut seen_pids: HashSet<String> = HashSet::new();

    for (idx, q) in snapshots.iter().enumerate() {
        let Some(ref pid) = q.passage_id else {
            continue;
        };
        if seen_pids.insert(pid.clone()) {
            let meta = pg_by_id.get(pid);
            let title = meta.map(|m| m.title.clone()).unwrap_or_default();
            let content = meta.map(|m| m.passage_content.clone()).unwrap_or_default();
            let media_urls = meta.map(|m| m.media_urls.clone()).unwrap_or_default();
            let shuffle_inner = meta.map(|m| m.shuffle_inner_questions).unwrap_or(false);
            let sec_id = question_section_map
                .get(&q.id)
                .cloned()
                .or_else(|| meta.and_then(|m| m.section_id.clone()));

            remapped_passages.push(ReadingPassage {
                id: pid.clone(),
                title: title.clone(),
                content: content.clone(),
                media_urls: media_urls.clone(),
                question_indices: vec![idx],
            });
            remapped_passage_groups.push(ExamPassageGroup {
                id: pid.clone(),
                section_id: sec_id,
                title,
                passage_content: content,
                media_urls,
                shuffle_inner_questions: shuffle_inner,
                question_ids: vec![q.id.clone()],
            });
        } else {
            if let Some(rp) = remapped_passages.iter_mut().find(|p| &p.id == pid) {
                rp.question_indices.push(idx);
            }
            if let Some(pg) = remapped_passage_groups.iter_mut().find(|p| &p.id == pid) {
                pg.question_ids.push(q.id.clone());
            }
        }
    }

    let snapshot = AttemptSnapshot {
        attempt_id: attempt_id.to_string(),
        exam_id: exam.id.clone(),
        schema_version: exam.schema_version,
        attempt_seed: attempt_seed.to_string(),
        sub_exam_code,
        exam_mode: exam.exam_mode,
        review_policy: exam.review_policy,
        available_to_ms,
        scoring_rule: exam.scoring_rule.clone(),
        section_scoring: exam
            .section_scoring
            .clone()
            .or_else(|| sub_cfg.section_scoring.clone()),
        section_order: chosen_legacy_order,
        hide_group_titles: sub_cfg.hide_group_titles,
        restart_numbering_per_part: sub_cfg.restart_numbering_per_part,
        total_score_centi: Some(total_score_centi),
        passages: remapped_passages,
        questions: snapshots,
        created_at_ms: now_ms,
    };

    HierarchicalAttemptBundle {
        snapshot,
        sections: final_sections,
        passage_groups: remapped_passage_groups,
        question_section_map,
    }
}

/// Reconstructs ordered `sections`, `passage_groups`, and `question_section_map` for an already
/// started `AttemptSnapshot` during `resume_attempt` (without changing `AttemptSnapshot` layout).
pub fn rebuild_attempt_hierarchy_from_snapshot(
    exam: &Exam,
    snapshot: &AttemptSnapshot,
) -> (Vec<ExamSectionDef>, Vec<ExamPassageGroup>, HashMap<String, String>) {
    let custom_secs = exam.effective_sections();
    let effective_pgs = exam.effective_passage_groups();
    let pg_meta: HashMap<&str, &ExamPassageGroup> = effective_pgs
        .iter()
        .map(|pg| (pg.id.as_str(), pg))
        .collect();

    let mut q_to_sec: HashMap<String, String> = HashMap::new();
    let mut sec_meta_map: HashMap<String, ExamSectionDef> = HashMap::new();
    for s in &custom_secs {
        sec_meta_map.insert(s.id.clone(), s.clone());
        for qid in &s.question_ids {
            q_to_sec.entry(qid.clone()).or_insert_with(|| s.id.clone());
        }
        for pgid in &s.passage_group_ids {
            if let Some(pg) = pg_meta.get(pgid.as_str()) {
                for qid in &pg.question_ids {
                    q_to_sec.entry(qid.clone()).or_insert_with(|| s.id.clone());
                }
            }
        }
    }

    let mut sections_out: Vec<ExamSectionDef> = Vec::new();
    let mut sec_pos: HashMap<String, usize> = HashMap::new();
    let mut question_section_map: HashMap<String, String> = HashMap::new();
    let mut passage_groups_out: Vec<ExamPassageGroup> = Vec::new();
    let mut pg_pos: HashMap<String, usize> = HashMap::new();

    for q in &snapshot.questions {
        let sec_id = q_to_sec
            .get(&q.id)
            .cloned()
            .or_else(|| {
                q.passage_id
                    .as_deref()
                    .and_then(|pid| pg_meta.get(pid))
                    .and_then(|pg| pg.section_id.clone())
            })
            .unwrap_or_else(|| match q.section {
                ExamSection::PartI => "PART_I".to_string(),
                ExamSection::PartIi => "PART_II".to_string(),
                ExamSection::PartIii => "PART_III".to_string(),
                ExamSection::PartIv => "PART_IV".to_string(),
            });

        question_section_map.insert(q.id.clone(), sec_id.clone());
        let s_idx = if let Some(&idx) = sec_pos.get(&sec_id) {
            idx
        } else {
            let idx = sections_out.len();
            sec_pos.insert(sec_id.clone(), idx);
            let mut def = sec_meta_map.get(&sec_id).cloned().unwrap_or_else(|| ExamSectionDef {
                id: sec_id.clone(),
                title: q.section.label_vi().to_string(),
                description: String::new(),
                order: idx,
                shuffle_items: exam.shuffle_questions,
                part: Some(q.section),
                question_ids: Vec::new(),
                passage_group_ids: Vec::new(),
            });
            def.order = idx;
            def.question_ids.clear();
            def.passage_group_ids.clear();
            sections_out.push(def);
            idx
        };
        sections_out[s_idx].question_ids.push(q.id.clone());

        if let Some(ref pid) = q.passage_id {
            if !sections_out[s_idx].passage_group_ids.contains(pid) {
                sections_out[s_idx].passage_group_ids.push(pid.clone());
            }
            if let Some(&pidx) = pg_pos.get(pid) {
                passage_groups_out[pidx].question_ids.push(q.id.clone());
            } else {
                let pidx = passage_groups_out.len();
                pg_pos.insert(pid.clone(), pidx);
                let snap_p = snapshot.passages.iter().find(|p| &p.id == pid);
                let meta_p = pg_meta.get(pid.as_str());
                passage_groups_out.push(ExamPassageGroup {
                    id: pid.clone(),
                    section_id: Some(sec_id.clone()),
                    title: meta_p
                        .map(|m| m.title.clone())
                        .or_else(|| snap_p.map(|p| p.title.clone()))
                        .unwrap_or_default(),
                    passage_content: meta_p
                        .map(|m| m.passage_content.clone())
                        .or_else(|| snap_p.map(|p| p.content.clone()))
                        .unwrap_or_default(),
                    media_urls: meta_p
                        .map(|m| m.media_urls.clone())
                        .or_else(|| snap_p.map(|p| p.media_urls.clone()))
                        .unwrap_or_default(),
                    shuffle_inner_questions: meta_p.map(|m| m.shuffle_inner_questions).unwrap_or(false),
                    question_ids: vec![q.id.clone()],
                });
            }
        }
    }

    (sections_out, passage_groups_out, question_section_map)
}

// =========================================================================
// REVERSE OPTION MAPPING & SERVER-AUTHORITATIVE TIMER HELPERS (v8.0)
// =========================================================================

/// Maps a student's clicked display option index (`0..N`) back to the canonical original option index
/// using the server's immutable `option_order` (`display_index -> orig_index`).
#[allow(dead_code)]
pub fn reverse_map_display_option(option_order: &[usize], display_index: usize) -> Option<usize> {
    if option_order.is_empty() {
        return Some(display_index);
    }
    option_order.get(display_index).copied()
}

/// Maps a canonical original option index back to its display index in the student's shuffled variant.
#[allow(dead_code)]
pub fn forward_map_orig_option(option_order: &[usize], orig_index: usize) -> Option<usize> {
    if option_order.is_empty() {
        return Some(orig_index);
    }
    option_order.iter().position(|&orig| orig == orig_index)
}

/// Grades answers where MCQ `selected_index` values are raw *display* indices by reverse-mapping
/// them server-side through each `QuestionSnapshot.option_order` before scoring.
#[allow(dead_code)]
pub fn grade_snapshot_with_display_answers(
    snapshot: &AttemptSnapshot,
    display_answers: &[AnswerEntry],
    existing_essay_grades: &HashMap<String, EssayGradingResult>,
    has_healthy_ai: bool,
) -> GradedAttemptOutput {
    let q_map: HashMap<&str, &QuestionSnapshot> = snapshot
        .questions
        .iter()
        .map(|q| (q.id.as_str(), q))
        .collect();
    let canonical_answers: Vec<AnswerEntry> = display_answers
        .iter()
        .map(|a| {
            let mut next = a.clone();
            if let Some(q) = q_map.get(a.question_id.as_str()) {
                if q.question_type == QuestionType::McqSingle {
                    next.selected_index = a
                        .selected_index
                        .and_then(|disp| reverse_map_display_option(&q.option_order, disp));
                }
            }
            next
        })
        .collect();
    grade_snapshot(snapshot, &canonical_answers, existing_essay_grades, has_healthy_ai)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TimerEvaluation {
    pub remaining_ms: Option<i64>,
    pub remaining_seconds: Option<i64>,
    pub elapsed_ms: u64,
    pub is_late: bool,
    pub exceeds_grace_buffer: bool,
    pub capped_duration_ms: u64,
}

/// Server-authoritative timer calculation strictly derived from `started_at_ms`, `expires_at_ms`,
/// `duration_minutes`, `now_ms`, and `grace_buffer_seconds` (never trusts client clock!).
pub fn evaluate_server_timer(
    started_at_ms: i64,
    expires_at_ms: i64,
    duration_minutes: u32,
    now_ms: i64,
    grace_buffer_seconds: u32,
) -> TimerEvaluation {
    let elapsed_ms = (now_ms - started_at_ms).max(0) as u64;
    let is_unlimited = duration_minutes == 0 || expires_at_ms <= 0;
    if is_unlimited {
        return TimerEvaluation {
            remaining_ms: None,
            remaining_seconds: None,
            elapsed_ms,
            is_late: false,
            exceeds_grace_buffer: false,
            capped_duration_ms: elapsed_ms,
        };
    }

    let effective_expires_ms = if expires_at_ms > 0 {
        expires_at_ms
    } else {
        started_at_ms.saturating_add((duration_minutes as i64) * 60 * 1000)
    };
    let grace_sec = grace_buffer_seconds.clamp(5, 300) as i64;
    let grace_ms = grace_sec * 1000;
    let rem_ms = (effective_expires_ms - now_ms).max(0);
    let exceeds_grace = now_ms > effective_expires_ms.saturating_add(grace_ms);
    let max_duration_ms = ((duration_minutes as u64) * 60 + (grace_sec as u64)) * 1000;

    TimerEvaluation {
        remaining_ms: Some(rem_ms),
        remaining_seconds: Some((rem_ms + 999) / 1000),
        elapsed_ms,
        is_late: exceeds_grace,
        exceeds_grace_buffer: exceeds_grace,
        capped_duration_ms: elapsed_ms.min(max_duration_ms),
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LateSubmitAction {
    AcceptClientAnswers,
    AutoFinalizeDraftAnswers,
    RejectLate,
}

/// Decides how server handles a submission relative to server-authoritative deadline + grace buffer.
pub fn decide_late_submit_action(
    timer: &TimerEvaluation,
    strict_reject_late: bool,
    has_valid_draft_before_cutoff: bool,
    now_ms: i64,
    expires_at_ms: i64,
    grace_buffer_seconds: u32,
) -> LateSubmitAction {
    if !timer.exceeds_grace_buffer {
        return LateSubmitAction::AcceptClientAnswers;
    }
    if strict_reject_late {
        return LateSubmitAction::RejectLate;
    }
    let grace_ms = (grace_buffer_seconds.clamp(5, 300) as i64) * 1000;
    // If we have a valid server autosave from before expiry+grace, auto-finalize using that draft
    // (preventing late client tampering). If more than 10 minutes past grace with no draft, reject!
    if has_valid_draft_before_cutoff {
        LateSubmitAction::AutoFinalizeDraftAnswers
    } else if expires_at_ms > 0 && now_ms > expires_at_ms.saturating_add(grace_ms).saturating_add(600_000) {
        LateSubmitAction::RejectLate
    } else {
        LateSubmitAction::AcceptClientAnswers
    }
}

/// Recursively audits any serialized JSON payload intended for an examinee during active taking
/// to prove 0% answer/solution/rubric leakage.
#[allow(dead_code)]
pub fn assert_json_has_no_answer_leakage(val: &serde_json::Value) -> Result<(), String> {
    const FORBIDDEN_KEYS: &[&str] = &[
        "correct_index",
        "correct_answer",
        "correct_answers",
        "answer_key",
        "explanation",
        "solution",
        "is_true",
        "accepted_answers",
        "sample_answer",
        "rubric_criteria",
        "access_password_hash",
        "hint",
    ];
    match val {
        serde_json::Value::Object(map) => {
            for (k, v) in map {
                if FORBIDDEN_KEYS.contains(&k.as_str()) {
                    return Err(format!("Leaked forbidden key '{k}' in student exam payload"));
                }
                assert_json_has_no_answer_leakage(v)?;
            }
            Ok(())
        }
        serde_json::Value::Array(arr) => {
            for item in arr {
                assert_json_has_no_answer_leakage(item)?;
            }
            Ok(())
        }
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{ExamMode, ReviewPolicy, TrueFalseSubItem};

    #[test]
    fn true_false_progressive_scoring_exact_centi_points_no_float_drift() {
        let rule = ScoringRule::default();
        assert_eq!(score_true_false_group(0, &rule, 100), 0);
        assert_eq!(score_true_false_group(1, &rule, 100), 10);
        assert_eq!(score_true_false_group(2, &rule, 100), 25);
        assert_eq!(score_true_false_group(3, &rule, 100), 50);
        assert_eq!(score_true_false_group(4, &rule, 100), 100);

        // 0.1 + 0.25 + 0.5 MUST equal 0.85 exactly (NOT 0.8500000000000001)
        let sum_centi = score_true_false_group(1, &rule, 100)
            + score_true_false_group(2, &rule, 100)
            + score_true_false_group(3, &rule, 100);
        assert_eq!(sum_centi, 85);
        assert_eq!(centi_to_points(sum_centi), 0.85);
        assert_eq!(format!("{:.2}", centi_to_points(sum_centi)), "0.85");

        // Custom scoring rule
        let custom = ScoringRule {
            true_false_points_centi: [0, 20, 40, 70, 100],
        };
        assert_eq!(score_true_false_group(2, &custom, 100), 40);
        assert_eq!(score_true_false_group(3, &custom, 200), 140);

        // Diagnostic 0-point True/False question MUST award 0 even when all 4 statements are right!
        assert_eq!(score_true_false_group(4, &rule, 0), 0);
        assert_eq!(score_true_false_group(2, &rule, 0), 0);
        assert_eq!(score_true_false_group(4, &rule, -10), 0);
    }

    #[test]
    fn a50_short_answer_4_char_standard_validation() {
        assert_eq!(validate_a50_short_answer("2,5").unwrap(), "2,5");
        assert_eq!(validate_a50_short_answer("2.5").unwrap(), "2,5");
        assert_eq!(validate_a50_short_answer("-1,5").unwrap(), "-1,5");
        assert_eq!(validate_a50_short_answer("−0.5").unwrap(), "-0,5");
        assert_eq!(validate_a50_short_answer("1234").unwrap(), "1234");
        assert_eq!(validate_a50_short_answer("-999").unwrap(), "-999");
        assert_eq!(validate_a50_short_answer(" 0 ").unwrap(), "0");

        // Invalid per A50
        assert!(validate_a50_short_answer("").is_err());
        assert!(validate_a50_short_answer("12345").is_err());
        assert!(validate_a50_short_answer("-12,5").is_err()); // 5 chars
        assert!(validate_a50_short_answer("1-2").is_err()); // '-' not at index 0
        assert!(validate_a50_short_answer(",5").is_err()); // leading comma
        assert!(validate_a50_short_answer("5,").is_err()); // trailing comma
        assert!(validate_a50_short_answer("-,5").is_err()); // comma after minus
        assert!(validate_a50_short_answer("1,2,").is_err()); // multiple commas
        assert!(validate_a50_short_answer("12a").is_err()); // alpha char
        assert!(validate_a50_short_answer("-").is_err()); // bare minus
    }

    #[test]
    fn short_answer_normalization_comma_dot_and_epsilon() {
        assert_eq!(normalize_short_answer("  -12,50  "), "-12.5");
        assert_eq!(normalize_short_answer("+0,25"), "0.25");
        assert_eq!(normalize_short_answer("−3,0"), "-3");
        assert_eq!(normalize_short_answer("  Hà   Nội "), "hà nội");

        assert!(is_short_answer_match("12,5", &["12.5".to_string()], None));
        assert!(is_short_answer_match(" -0,50 ", &["-0.5".to_string()], None));
        assert!(is_short_answer_match("3.14", &["3.14159".to_string()], Some(0.01)));
        assert!(!is_short_answer_match("3.2", &["3.14159".to_string()], Some(0.01)));
        assert!(is_short_answer_match("CO2", &["h2o".to_string(), "co2".to_string()], None));
        assert!(!is_short_answer_match("", &["".to_string()], None));
    }

    #[test]
    fn full_a50_snapshot_grading_with_all_four_types() {
        let rule = ScoringRule::default();
        let snap = AttemptSnapshot {
            attempt_id: "att-1".into(),
            exam_id: "ex-1".into(),
            attempt_seed: "seed-1".into(),
            schema_version: 2,
            sub_exam_code: Some("101".into()),
            exam_mode: ExamMode::Exam,
            review_policy: ReviewPolicy::ImmediateFull,
            available_to_ms: None,
            scoring_rule: rule.clone(),
            section_scoring: None,
            section_order: Vec::new(),
            hide_group_titles: false,
            restart_numbering_per_part: false,
            total_score_centi: None,
            passages: Vec::new(),
            created_at_ms: 1000,
            questions: vec![
                QuestionSnapshot {
                    id: "q1".into(),
                    section: ExamSection::PartI,
                    question_type: QuestionType::McqSingle,
                    content: "1+1?".into(),
                    options: vec!["1".into(), "2".into(), "3".into(), "4".into()],
                    option_order: vec![0, 1, 2, 3],
                    correct_index: 1,
                    pinned_option_indices: vec![],
                    true_false_items: vec![],
                    sub_item_order: vec![],
                    accepted_answers: vec![],
                    numeric_tolerance: None,
                    unit: None,
                    sample_answer: None,
                    rubric_criteria: vec![],
                    rounding_step_centi: None,
                    allow_essay_images: false,
                    points_centi: 25,
                    scoring_rule: rule.clone(),
                    explanation: "2".into(),
                    hint: String::new(),
                    topic_tag: "Số học".into(),
                    chapter: String::new(),
                    cognitive_level: CognitiveLevel::Remember,
                    difficulty: "easy".into(),
                    image_url: None,
                    media_urls: vec![],
                    passage_id: None,
                    mermaid_diagram: None,
                    interactive_graph: None,
                    media_blocks: vec![],
                    explanation_media_blocks: vec![],
                },
                QuestionSnapshot {
                    id: "q2".into(),
                    section: ExamSection::PartIi,
                    question_type: QuestionType::TrueFalseGroup,
                    content: "Xét hàm y=x^2".into(),
                    options: vec![],
                    option_order: vec![],
                    correct_index: 0,
                    pinned_option_indices: vec![],
                    true_false_items: vec![
                        TrueFalseSubItem { id: "a".into(), content: "a".into(), is_true: true },
                        TrueFalseSubItem { id: "b".into(), content: "b".into(), is_true: false },
                        TrueFalseSubItem { id: "c".into(), content: "c".into(), is_true: true },
                        TrueFalseSubItem { id: "d".into(), content: "d".into(), is_true: false },
                    ],
                    sub_item_order: vec![0, 1, 2, 3],
                    accepted_answers: vec![],
                    numeric_tolerance: None,
                    unit: None,
                    sample_answer: None,
                    rubric_criteria: vec![],
                    rounding_step_centi: None,
                    allow_essay_images: false,
                    points_centi: 100,
                    scoring_rule: rule.clone(),
                    explanation: String::new(),
                    hint: String::new(),
                    topic_tag: "Hàm số".into(),
                    chapter: String::new(),
                    cognitive_level: CognitiveLevel::Understand,
                    difficulty: "medium".into(),
                    image_url: None,
                    media_urls: vec![],
                    passage_id: None,
                    mermaid_diagram: None,
                    interactive_graph: None,
                    media_blocks: vec![],
                    explanation_media_blocks: vec![],
                },
                QuestionSnapshot {
                    id: "q3".into(),
                    section: ExamSection::PartIii,
                    question_type: QuestionType::ShortAnswer,
                    content: "Tính 25/2".into(),
                    options: vec![],
                    option_order: vec![],
                    correct_index: 0,
                    pinned_option_indices: vec![],
                    true_false_items: vec![],
                    sub_item_order: vec![],
                    accepted_answers: vec!["12.5".into()],
                    numeric_tolerance: Some(0.01),
                    unit: None,
                    sample_answer: None,
                    rubric_criteria: vec![],
                    rounding_step_centi: None,
                    allow_essay_images: false,
                    points_centi: 50,
                    scoring_rule: rule.clone(),
                    explanation: String::new(),
                    hint: String::new(),
                    topic_tag: "Số học".into(),
                    chapter: String::new(),
                    cognitive_level: CognitiveLevel::Apply,
                    difficulty: "medium".into(),
                    image_url: None,
                    media_urls: vec![],
                    passage_id: None,
                    mermaid_diagram: None,
                    interactive_graph: None,
                    media_blocks: vec![],
                    explanation_media_blocks: vec![],
                },
                QuestionSnapshot {
                    id: "q4".into(),
                    section: ExamSection::PartIv,
                    question_type: QuestionType::Essay,
                    content: "Chứng minh".into(),
                    options: vec![],
                    option_order: vec![],
                    correct_index: 0,
                    pinned_option_indices: vec![],
                    true_false_items: vec![],
                    sub_item_order: vec![],
                    accepted_answers: vec![],
                    numeric_tolerance: None,
                    unit: None,
                    sample_answer: Some("Lời giải mẫu".into()),
                    rubric_criteria: vec![],
                    rounding_step_centi: Some(25),
                    allow_essay_images: true,
                    points_centi: 200,
                    scoring_rule: rule,
                    explanation: String::new(),
                    hint: String::new(),
                    topic_tag: "Đại số".into(),
                    chapter: String::new(),
                    cognitive_level: CognitiveLevel::HighApply,
                    difficulty: "hard".into(),
                    image_url: None,
                    media_urls: vec![],
                    passage_id: None,
                    mermaid_diagram: None,
                    interactive_graph: None,
                    media_blocks: vec![],
                    explanation_media_blocks: vec![],
                },
            ],
        };

        let mut tf = HashMap::new();
        tf.insert("a".into(), true);
        tf.insert("b".into(), false);
        tf.insert("c".into(), true);
        tf.insert("d".into(), true); // wrong -> 3/4 correct => 50 centi-pts (0.5)

        let answers = vec![
            AnswerEntry::mcq("q1".into(), Some(1)), // +25
            AnswerEntry { question_id: "q2".into(), selected_index: None, tf_answers: Some(tf), short_answer: None, essay_text: None, essay_media_ids: vec![] }, // +50
            AnswerEntry { question_id: "q3".into(), selected_index: None, tf_answers: None, short_answer: Some("12,5".into()), essay_text: None, essay_media_ids: vec![] }, // +50
            AnswerEntry { question_id: "q4".into(), selected_index: None, tf_answers: None, short_answer: None, essay_text: Some("Bài làm của em".into()), essay_media_ids: vec![] }, // pending
        ];

        // No Gemini keys => PENDING_MANUAL_REVIEW (NO fake score!)
        let res = grade_snapshot(&snap, &answers, &HashMap::new(), false);
        assert_eq!(res.total_score_centi, 125); // 0.25 + 0.50 + 0.50 + 0 = 1.25
        assert_eq!(res.score, 1.25);
        assert_eq!(res.max_score_centi, 375);
        assert_eq!(res.status, GradingStatus::PendingManualReview);
        assert!(res.has_pending_essay);
        assert_eq!(res.pending_essay_question_ids, vec!["q4"]);
        assert!(res.details[3].essay_grading.as_ref().unwrap().awarded_score_centi.is_none());
    }

    fn make_hierarchical_test_exam() -> Exam {
        let make_mcq = |id: &str, stem: &str, pid: Option<&str>, correct: usize| -> Question {
            let mut q = Question::mcq_simple(
                id.into(),
                stem.into(),
                vec![
                    format!("{id}-opt0"),
                    format!("{id}-opt1"),
                    format!("{id}-opt2"),
                    format!("{id}-opt3"),
                ],
                correct,
                format!("Secret explanation for {id}"),
                "Reading".into(),
                "medium".into(),
                None,
            );
            q.passage_id = pid.map(str::to_string);
            q
        };

        let questions = vec![
            make_mcq("s1_q1", "Standalone 1", None, 0),
            make_mcq("s1_q2", "Standalone 2", None, 1),
            make_mcq("s1_q3", "Standalone 3", None, 2),
            // Reading comprehension passage (shuffle_inner_questions = true)
            make_mcq("rc_q1", "Main idea?", Some("pg_rc"), 1),
            make_mcq("rc_q2", "Author tone?", Some("pg_rc"), 2),
            make_mcq("rc_q3", "Inference?", Some("pg_rc"), 3),
            make_mcq("rc_q4", "Vocabulary?", Some("pg_rc"), 0),
            // Cloze test passage (shuffle_inner_questions = false -> LOCKED!)
            make_mcq("cloze_1", "Blank (1)", Some("pg_cloze"), 2),
            make_mcq("cloze_2", "Blank (2)", Some("pg_cloze"), 0),
            make_mcq("cloze_3", "Blank (3)", Some("pg_cloze"), 3),
            make_mcq("cloze_4", "Blank (4)", Some("pg_cloze"), 1),
        ];

        let passages = vec![
            ReadingPassage {
                id: "pg_rc".into(),
                title: "Reading Comprehension".into(),
                content: "Long English reading passage...".into(),
                media_urls: vec![],
                question_indices: vec![3, 4, 5, 6],
            },
            ReadingPassage {
                id: "pg_cloze".into(),
                title: "Cloze Test".into(),
                content: "Fill (1) ___ and (2) ___ and (3) ___ and (4) ___.".into(),
                media_urls: vec![],
                question_indices: vec![7, 8, 9, 10],
            },
        ];

        let sub_cfg = crate::models::SubExamConfig {
            sections: vec![
                ExamSectionDef {
                    id: "sec_1".into(),
                    title: "Section 1: Grammar".into(),
                    description: "Standalone MCQs".into(),
                    order: 0,
                    shuffle_items: true,
                    part: Some(ExamSection::PartI),
                    question_ids: vec!["s1_q1".into(), "s1_q2".into(), "s1_q3".into()],
                    passage_group_ids: vec![],
                },
                ExamSectionDef {
                    id: "sec_2".into(),
                    title: "Section 2: Reading & Cloze".into(),
                    description: "Passages".into(),
                    order: 1,
                    shuffle_items: true,
                    part: Some(ExamSection::PartI),
                    question_ids: vec![
                        "rc_q1".into(),
                        "rc_q2".into(),
                        "rc_q3".into(),
                        "rc_q4".into(),
                        "cloze_1".into(),
                        "cloze_2".into(),
                        "cloze_3".into(),
                        "cloze_4".into(),
                    ],
                    passage_group_ids: vec!["pg_rc".into(), "pg_cloze".into()],
                },
            ],
            passage_groups: vec![
                ExamPassageGroup {
                    id: "pg_rc".into(),
                    section_id: Some("sec_2".into()),
                    title: "Reading Comprehension".into(),
                    passage_content: "Long English reading passage...".into(),
                    media_urls: vec![],
                    shuffle_inner_questions: true,
                    question_ids: vec![
                        "rc_q1".into(),
                        "rc_q2".into(),
                        "rc_q3".into(),
                        "rc_q4".into(),
                    ],
                },
                ExamPassageGroup {
                    id: "pg_cloze".into(),
                    section_id: Some("sec_2".into()),
                    title: "Cloze Test".into(),
                    passage_content: "Fill (1) ___ and (2) ___ and (3) ___ and (4) ___.".into(),
                    media_urls: vec![],
                    shuffle_inner_questions: false,
                    question_ids: vec![
                        "cloze_1".into(),
                        "cloze_2".into(),
                        "cloze_3".into(),
                        "cloze_4".into(),
                    ],
                },
            ],
            ..Default::default()
        };

        serde_json::from_value(serde_json::json!({
            "id": "exam-hier-1",
            "title": "English Hierarchical Exam",
            "creator_id": "t1",
            "share_code": "ENGHIER1",
            "duration_minutes": 45,
            "shuffle_questions": true,
            "shuffle_options": true,
            "schema_version": 2,
            "questions": questions,
            "passages": passages,
            "sub_exam_config": sub_cfg,
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z"
        }))
        .expect("hierarchical exam")
    }

    #[test]
    fn hierarchical_fisher_yates_keeps_passages_atomic_and_locks_cloze_order() {
        let exam = make_hierarchical_test_exam();
        let mut saw_rc_inner_shuffled = false;
        let mut saw_passage_blocks_swapped = false;

        // Deterministic reproducibility for identical seed
        let b_a = build_hierarchical_attempt_snapshot(
            "att-det",
            &exam,
            &exam.questions,
            None,
            None,
            1_000,
            "fixed-seed-42",
        );
        let b_b = build_hierarchical_attempt_snapshot(
            "att-det",
            &exam,
            &exam.questions,
            None,
            None,
            1_000,
            "fixed-seed-42",
        );
        let ids_a: Vec<&str> = b_a.snapshot.questions.iter().map(|q| q.id.as_str()).collect();
        let ids_b: Vec<&str> = b_b.snapshot.questions.iter().map(|q| q.id.as_str()).collect();
        assert_eq!(ids_a, ids_b, "identical seed must produce identical permutation");

        for i in 0..30 {
            let seed = format!("student-{i}-seed");
            let bundle = build_hierarchical_attempt_snapshot(
                &format!("att-{i}"),
                &exam,
                &exam.questions,
                None,
                None,
                1_000,
                &seed,
            );
            let qids: Vec<&str> = bundle
                .snapshot
                .questions
                .iter()
                .map(|q| q.id.as_str())
                .collect();
            assert_eq!(qids.len(), 11);

            // Section 1 items ALWAYS occupy slots 0..3 before Section 2 (slots 3..11)
            let s1_slice = &qids[0..3];
            assert!(s1_slice.iter().all(|id| id.starts_with("s1_")));

            // Cloze passage children MUST be contiguous AND strictly locked in exact order 1 -> 2 -> 3 -> 4!
            let cloze_positions: Vec<usize> = qids
                .iter()
                .enumerate()
                .filter(|(_, id)| id.starts_with("cloze_"))
                .map(|(idx, _)| idx)
                .collect();
            assert_eq!(cloze_positions.len(), 4);
            assert_eq!(
                cloze_positions,
                vec![
                    cloze_positions[0],
                    cloze_positions[0] + 1,
                    cloze_positions[0] + 2,
                    cloze_positions[0] + 3
                ],
                "Cloze child questions must stay contiguous"
            );
            let cloze_ids: Vec<&str> = cloze_positions.iter().map(|&p| qids[p]).collect();
            assert_eq!(
                cloze_ids,
                vec!["cloze_1", "cloze_2", "cloze_3", "cloze_4"],
                "Cloze child order MUST stay locked when shuffle_inner_questions == false"
            );

            // Reading comprehension children MUST be contiguous AND can shuffle internally!
            let rc_positions: Vec<usize> = qids
                .iter()
                .enumerate()
                .filter(|(_, id)| id.starts_with("rc_"))
                .map(|(idx, _)| idx)
                .collect();
            assert_eq!(rc_positions.len(), 4);
            assert_eq!(
                rc_positions,
                vec![
                    rc_positions[0],
                    rc_positions[0] + 1,
                    rc_positions[0] + 2,
                    rc_positions[0] + 3
                ],
                "Reading comprehension child questions must stay contiguous"
            );
            let rc_ids: Vec<&str> = rc_positions.iter().map(|&p| qids[p]).collect();
            if rc_ids != vec!["rc_q1", "rc_q2", "rc_q3", "rc_q4"] {
                saw_rc_inner_shuffled = true;
            }
            if cloze_positions[0] < rc_positions[0] {
                saw_passage_blocks_swapped = true;
            }
        }

        assert!(
            saw_rc_inner_shuffled,
            "shuffle_inner_questions == true should shuffle inner reading comprehension questions"
        );
        assert!(
            saw_passage_blocks_swapped,
            "passage blocks should shuffle as atomic units within their section"
        );
    }

    #[test]
    fn reverse_option_mapping_grades_shuffled_mcq_with_100_percent_accuracy() {
        let exam = make_hierarchical_test_exam();
        let bundle = build_hierarchical_attempt_snapshot(
            "att-opt-map",
            &exam,
            &exam.questions,
            None,
            None,
            1_000,
            "option-map-seed-777",
        );

        // Simulate a student clicking the DISPLAY index of the correct answer on every odd question
        // and a WRONG display index on every even question!
        let mut display_answers = Vec::new();
        let mut expected_correct = 0usize;
        for (idx, q) in bundle.snapshot.questions.iter().enumerate() {
            let correct_disp = forward_map_orig_option(&q.option_order, q.correct_index)
                .expect("correct option must be present in permutation");
            assert_eq!(
                reverse_map_display_option(&q.option_order, correct_disp),
                Some(q.correct_index)
            );
            if idx % 2 == 0 {
                display_answers.push(AnswerEntry::mcq(q.id.clone(), Some(correct_disp)));
                expected_correct += 1;
            } else {
                let wrong_disp = (correct_disp + 1) % q.options.len();
                display_answers.push(AnswerEntry::mcq(q.id.clone(), Some(wrong_disp)));
            }
        }

        let graded = grade_snapshot_with_display_answers(
            &bundle.snapshot,
            &display_answers,
            &HashMap::new(),
            false,
        );
        assert_eq!(graded.correct_count, expected_correct);
        assert_eq!(graded.total_score_centi, (expected_correct as i64) * 25);
    }

    #[test]
    fn server_authoritative_timer_and_grace_buffer_enforcement() {
        let started = 1_000_000i64;
        let duration_min = 30u32;
        let expires = started + (duration_min as i64) * 60 * 1000;

        // 1. Mid-exam: exact remaining time strictly from server clock
        let mid = evaluate_server_timer(started, expires, duration_min, started + 600_000, 15);
        assert_eq!(mid.remaining_seconds, Some(1200));
        assert!(!mid.is_late);
        assert!(!mid.exceeds_grace_buffer);
        assert_eq!(
            decide_late_submit_action(&mid, true, false, started + 600_000, expires, 15),
            LateSubmitAction::AcceptClientAnswers
        );

        // 2. Within 15s grace buffer: still accepted
        let in_grace = evaluate_server_timer(started, expires, duration_min, expires + 10_000, 15);
        assert_eq!(in_grace.remaining_seconds, Some(0));
        assert!(!in_grace.exceeds_grace_buffer);
        assert_eq!(
            decide_late_submit_action(&in_grace, true, false, expires + 10_000, expires, 15),
            LateSubmitAction::AcceptClientAnswers
        );

        // 3. Past grace buffer with strict_reject_late -> RejectLate
        let late = evaluate_server_timer(started, expires, duration_min, expires + 20_000, 15);
        assert!(late.is_late);
        assert!(late.exceeds_grace_buffer);
        assert_eq!(
            decide_late_submit_action(&late, true, true, expires + 20_000, expires, 15),
            LateSubmitAction::RejectLate
        );

        // 4. Past grace buffer with valid autosaved draft & non-strict mode -> AutoFinalizeDraftAnswers
        assert_eq!(
            decide_late_submit_action(&late, false, true, expires + 20_000, expires, 15),
            LateSubmitAction::AutoFinalizeDraftAnswers
        );

        // 5. Unlimited duration (0 min) -> never expires
        let unlimited = evaluate_server_timer(started, 0, 0, started + 99_999_999, 15);
        assert_eq!(unlimited.remaining_seconds, None);
        assert!(!unlimited.is_late);
    }
}
