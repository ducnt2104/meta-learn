use crate::models::{
    GradingStatus, LeaderboardConfig, LeaderboardCriterion, LeaderboardMode,
    LeaderboardTieBreaker, RankingCriterion, Submission,
};
use crate::scoring::centi_to_points;
use serde::Serialize;
use std::cmp::Ordering;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize)]
pub struct AzotaLeaderboardEntry {
    pub rank: usize,
    pub submission_id: String,
    pub student_id: Option<String>,
    pub name: String,
    pub class_name: String,
    pub total_score_centi: i64,
    pub max_score_centi: i64,
    pub score: f64,
    pub correct_count: usize,
    pub total_questions: usize,
    pub duration_ms: u64,
    pub time_spent_seconds: u64,
    pub submitted_at_ms: i64,
    pub submitted_at: String,
    pub tab_switch_count: u32,
    pub is_late: bool,
    pub status: GradingStatus,
    pub sub_exam_code: Option<String>,
    pub is_viewer: bool,
    pub is_guest: bool,
    // All 3 score metrics computed simultaneously per participant
    pub highest_score: f64,
    pub highest_score_centi: i64,
    pub highest_duration_seconds: u64,
    pub highest_submitted_at: String,
    pub first_score: f64,
    pub first_score_centi: i64,
    pub first_duration_seconds: u64,
    pub first_submitted_at: String,
    pub latest_score: f64,
    pub latest_score_centi: i64,
    pub latest_duration_seconds: u64,
    pub latest_submitted_at: String,
    pub attempt_count: usize,
    /// Competitive chase gap vs. the participant directly above (rank < self.rank):
    /// positive centi-points behind on the primary score criterion (`0` when tied on score!).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gap_to_above_score_centi: Option<i64>,
    /// Positive seconds slower than the participant directly above (meaningful when tied on score).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gap_to_above_seconds: Option<i64>,
    /// Rank number directly above (e.g. `1` when chasing `#1`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chasing_rank: Option<usize>,
    /// Positive centi-points behind `#1`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gap_to_top1_score_centi: Option<i64>,
    /// Positive seconds slower than `#1` (on primary attempt).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gap_to_top1_seconds: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AzotaLeaderboardResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exam_id: Option<String>,
    pub mode: LeaderboardMode,
    pub enabled: bool,
    pub ranking_criteria: Vec<RankingCriterion>,
    pub priority_order: Vec<LeaderboardCriterion>,
    pub tie_breaker: LeaderboardTieBreaker,
    pub can_manage_ranking: bool,
    pub total_participants: usize,
    pub viewer_rank: Option<usize>,
    pub entries: Vec<AzotaLeaderboardEntry>,
    pub available_classes: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_cursor: Option<String>,
    pub has_more: bool,
}

struct ParticipantMetrics<'a> {
    /// Best attempt: highest score DESC -> fastest duration ASC -> earliest submit ASC.
    /// Guarantees that if multiple attempts tie for highest score, `highest` is the fastest one!
    highest: &'a Submission,
    /// Chronologically earliest attempt.
    first: &'a Submission,
    /// Chronologically most recent attempt.
    latest: &'a Submission,
    /// Overall fastest attempt across all attempts (used only if `fastest_time` precedes any score criterion).
    fastest_overall: &'a Submission,
    attempt_count: usize,
}

impl<'a> ParticipantMetrics<'a> {
    fn pick_for_score_criterion(&self, criterion: Option<RankingCriterion>) -> &'a Submission {
        match criterion {
            Some(RankingCriterion::HighestScore) => self.highest,
            Some(RankingCriterion::LatestScore) => self.latest,
            Some(RankingCriterion::FirstScore) => self.first,
            _ => self.fastest_overall,
        }
    }

    fn primary_submission(&self, criteria: &[RankingCriterion]) -> &'a Submission {
        for &c in criteria {
            if c.is_score_criterion() {
                return self.pick_for_score_criterion(Some(c));
            }
        }
        if criteria.contains(&RankingCriterion::FastestTime) {
            self.fastest_overall
        } else if criteria.contains(&RankingCriterion::EarliestSubmit) {
            self.first
        } else {
            self.highest
        }
    }
}

fn finite_or_zero(v: f64) -> f64 {
    if v.is_finite() { v } else { 0.0 }
}

fn compare_attempts_best_first(a: &Submission, b: &Submission) -> Ordering {
    // 1. total_score_centi DESC
    b.effective_score_centi()
        .cmp(&a.effective_score_centi())
        // 2. duration_ms ASC (fastest among equal highest-score attempts wins!)
        .then_with(|| a.effective_duration_ms().cmp(&b.effective_duration_ms()))
        // 3. submitted_at_ms ASC
        .then_with(|| a.effective_submitted_at_ms().cmp(&b.effective_submitted_at_ms()))
}

fn compare_attempts_fastest_first(a: &Submission, b: &Submission) -> Ordering {
    a.effective_duration_ms()
        .cmp(&b.effective_duration_ms())
        .then_with(|| b.effective_score_centi().cmp(&a.effective_score_centi()))
        .then_with(|| a.effective_submitted_at_ms().cmp(&b.effective_submitted_at_ms()))
}

/// Evaluates the ordered dynamic multi-criteria tie key for Competition Ranking (`1, 2, 2, 4`).
/// Each criterion produces a signed `i64` key where **smaller compares better** (ascending),
/// ending with `earliest_submit` (integer seconds) as the universal fallback tie-breaker.
fn dynamic_rank_key(m: &ParticipantMetrics<'_>, criteria: &[RankingCriterion]) -> Vec<i64> {
    let mut keys: Vec<i64> = Vec::with_capacity(criteria.len() + 1);
    let mut active_score: Option<RankingCriterion> = None;
    let mut has_earliest_submit = false;

    for &crit in criteria {
        match crit {
            RankingCriterion::HighestScore => {
                active_score = Some(RankingCriterion::HighestScore);
                keys.push(-m.highest.effective_score_centi());
            }
            RankingCriterion::LatestScore => {
                active_score = Some(RankingCriterion::LatestScore);
                keys.push(-m.latest.effective_score_centi());
            }
            RankingCriterion::FirstScore => {
                active_score = Some(RankingCriterion::FirstScore);
                keys.push(-m.first.effective_score_centi());
            }
            RankingCriterion::FastestTime => {
                // Match the attempt of the preceding score criterion (or overall fastest if none precedes)
                let ref_sub = m.pick_for_score_criterion(active_score);
                keys.push((ref_sub.effective_duration_ms() / 1000) as i64);
            }
            RankingCriterion::FewestAttempts => {
                keys.push(m.attempt_count as i64);
            }
            RankingCriterion::EarliestSubmit => {
                has_earliest_submit = true;
                let ref_sub = if active_score.is_some() {
                    m.pick_for_score_criterion(active_score)
                } else {
                    m.first
                };
                keys.push(ref_sub.effective_submitted_at_ms() / 1000);
            }
        }
    }

    // Default final tie-breaker if all selected criteria tie: earliest submit (integer seconds ASC)
    if !has_earliest_submit {
        let ref_sub = m.primary_submission(criteria);
        keys.push(ref_sub.effective_submitted_at_ms() / 1000);
    }

    keys
}

fn compare_participants_dynamic(
    a: &ParticipantMetrics<'_>,
    b: &ParticipantMetrics<'_>,
    criteria: &[RankingCriterion],
) -> Ordering {
    let ka = dynamic_rank_key(a, criteria);
    let kb = dynamic_rank_key(b, criteria);
    let primary_ord = ka.cmp(&kb);
    if primary_ord != Ordering::Equal {
        return primary_ord;
    }

    // Deterministic sub-second ordering (does NOT alter competition rank, which uses `dynamic_rank_key`)
    let pa = a.primary_submission(criteria);
    let pb = b.primary_submission(criteria);
    pa.effective_duration_ms()
        .cmp(&pb.effective_duration_ms())
        .then_with(|| pa.effective_submitted_at_ms().cmp(&pb.effective_submitted_at_ms()))
        .then_with(|| pa.id.cmp(&pb.id))
}

fn participant_key(s: &Submission) -> String {
    if let Some(uid) = s.student_id.as_deref().filter(|x| !x.trim().is_empty()) {
        return format!("u:{uid}");
    }
    if let Some(gid) = s.guest_session_id.as_deref().filter(|x| !x.trim().is_empty()) {
        return format!("g:{gid}");
    }
    format!(
        "n:{}|{}",
        s.student_name.trim().to_lowercase(),
        s.class_name.trim().to_lowercase()
    )
}

/// Legacy single-mode entry point backed directly by `build_azota_leaderboard_v2`.
#[allow(dead_code)]
pub fn build_azota_leaderboard(
    submissions: &[Submission],
    mode: LeaderboardMode,
    class_filter: Option<&str>,
    search_query: Option<&str>,
    viewer_user_id: Option<&str>,
) -> AzotaLeaderboardResponse {
    let cfg = LeaderboardConfig::from_legacy(mode, true);
    build_azota_leaderboard_v2(submissions, &cfg, class_filter, search_query, viewer_user_id)
}

/// Authoritative Backend Leaderboard v2/v3:
/// - Evaluates teacher-configured Dynamic Multi-Criteria `ranking_criteria` in exact priority order
/// - Matches `fastest_time` strictly to the attempt of the preceding score criterion (fastest among tied highest scores!)
/// - Computes Competition Ranking (1, 2, 2, 4) globally BEFORE display filters
/// - Computes competitive chase gap vs. rank above & Top 1
pub fn build_azota_leaderboard_v2(
    submissions: &[Submission],
    config: &LeaderboardConfig,
    class_filter: Option<&str>,
    search_query: Option<&str>,
    viewer_user_id: Option<&str>,
) -> AzotaLeaderboardResponse {
    build_azota_leaderboard_v3(
        submissions,
        config,
        class_filter,
        search_query,
        viewer_user_id,
        None,
        None,
        None,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn build_azota_leaderboard_v3(
    submissions: &[Submission],
    config: &LeaderboardConfig,
    class_filter: Option<&str>,
    search_query: Option<&str>,
    viewer_user_id: Option<&str>,
    viewer_guest_sid: Option<&str>,
    cursor: Option<&str>,
    limit: Option<usize>,
) -> AzotaLeaderboardResponse {
    let normalized = config.clone().normalized();
    let criteria = normalized.effective_ranking_criteria();

    // Collect available classes across all eligible submissions
    let mut classes_set: Vec<String> = submissions
        .iter()
        .map(|s| s.class_name.trim().to_string())
        .filter(|c| !c.is_empty())
        .collect();
    classes_set.sort();
    classes_set.dedup();

    // Group attempts per participant and compute all metrics simultaneously
    let mut grouped: HashMap<String, Vec<&Submission>> = HashMap::new();
    for s in submissions {
        grouped.entry(participant_key(s)).or_default().push(s);
    }

    let mut participants: Vec<ParticipantMetrics<'_>> = grouped
        .into_values()
        .filter_map(|attempts| {
            let first_item = *attempts.first()?;
            let attempt_count = attempts.len();

            let mut highest = first_item;
            let mut first = first_item;
            let mut latest = first_item;
            let mut fastest_overall = first_item;

            for &s in attempts.iter().skip(1) {
                if compare_attempts_best_first(s, highest) == Ordering::Less {
                    highest = s;
                }
                if compare_attempts_fastest_first(s, fastest_overall) == Ordering::Less {
                    fastest_overall = s;
                }
                let s_sub = s.effective_submitted_at_ms();
                if s_sub < first.effective_submitted_at_ms()
                    || (s_sub == first.effective_submitted_at_ms() && s.id < first.id)
                {
                    first = s;
                }
                if s_sub > latest.effective_submitted_at_ms()
                    || (s_sub == latest.effective_submitted_at_ms() && s.id > latest.id)
                {
                    latest = s;
                }
            }

            Some(ParticipantMetrics {
                highest,
                first,
                latest,
                fastest_overall,
                attempt_count,
            })
        })
        .collect();

    // Sort globally BEFORE assigning competition ranks (so class/search filters preserve true rank)
    participants.sort_by(|a, b| compare_participants_dynamic(a, b, &criteria));

    let mut ranked: Vec<AzotaLeaderboardEntry> = Vec::with_capacity(participants.len());
    let mut prev_key: Option<Vec<i64>> = None;
    let mut prev_rank: usize = 0;

    // Track primary score & duration of `#1` and the rank group immediately above for competitive chase gaps
    let mut top1_score_centi: Option<i64> = None;
    let mut top1_dur_sec: Option<u64> = None;
    let mut last_higher_rank: Option<(usize, i64, u64)> = None;
    let mut current_group_info: Option<(usize, i64, u64)> = None;

    for (idx, pm) in participants.iter().enumerate() {
        let key = dynamic_rank_key(pm, &criteria);
        let is_same_rank = prev_key.as_deref() == Some(key.as_slice());
        let rank = if is_same_rank {
            prev_rank
        } else {
            // Starting a strictly lower rank group -> promote previous group to `last_higher_rank`
            if let Some(prev_grp) = current_group_info {
                last_higher_rank = Some(prev_grp);
            }
            idx + 1
        };
        prev_key = Some(key);
        prev_rank = rank;

        let primary = pm.primary_submission(&criteria);
        let score_centi = primary.effective_score_centi();
        let max_centi = primary.max_score_centi.unwrap_or(1000);
        let duration_ms = primary.effective_duration_ms();
        let duration_sec = duration_ms / 1000;
        let submitted_at_ms = primary.effective_submitted_at_ms();

        if !is_same_rank {
            current_group_info = Some((rank, score_centi, duration_sec));
        }
        if rank == 1 && top1_score_centi.is_none() {
            top1_score_centi = Some(score_centi);
            top1_dur_sec = Some(duration_sec);
        }

        let (chasing_rank, gap_to_above_score_centi, gap_to_above_seconds) =
            if let Some((above_rank, above_score, above_sec)) = last_higher_rank {
                let score_diff = (above_score - score_centi).max(0);
                let sec_diff = (duration_sec as i64) - (above_sec as i64);
                (
                    Some(above_rank),
                    Some(score_diff),
                    if sec_diff > 0 { Some(sec_diff) } else { None },
                )
            } else {
                (None, None, None)
            };

        let (gap_to_top1_score_centi, gap_to_top1_seconds) = if rank > 1 {
            let s_gap = top1_score_centi.map(|t| (t - score_centi).max(0));
            let d_gap = top1_dur_sec.and_then(|t| {
                let diff = (duration_sec as i64) - (t as i64);
                if diff > 0 { Some(diff) } else { None }
            });
            (s_gap, d_gap)
        } else {
            (None, None)
        };

        let is_viewer = viewer_user_id
            .zip(primary.student_id.as_deref())
            .map(|(v, sid)| v == sid)
            .unwrap_or(false)
            || viewer_guest_sid
                .zip(primary.guest_session_id.as_deref())
                .map(|(vg, gsid)| vg == gsid)
                .unwrap_or(false);
        let is_guest = primary
            .student_id
            .as_deref()
            .map(|s| s.trim().is_empty())
            .unwrap_or(true);

        let highest_centi = pm.highest.effective_score_centi();
        let first_centi = pm.first.effective_score_centi();
        let latest_centi = pm.latest.effective_score_centi();

        ranked.push(AzotaLeaderboardEntry {
            rank,
            submission_id: primary.id.clone(),
            student_id: primary.student_id.clone(),
            name: primary.student_name.clone(),
            class_name: primary.class_name.clone(),
            total_score_centi: score_centi,
            max_score_centi: max_centi,
            score: finite_or_zero(centi_to_points(score_centi)),
            correct_count: primary.correct_count,
            total_questions: primary.total_questions,
            duration_ms,
            time_spent_seconds: duration_sec,
            submitted_at_ms,
            submitted_at: primary.submitted_at.clone(),
            tab_switch_count: primary.tab_switch_count,
            is_late: primary.is_late,
            status: primary.status,
            sub_exam_code: primary.sub_exam_code.clone(),
            is_viewer,
            is_guest,
            highest_score: finite_or_zero(centi_to_points(highest_centi)),
            highest_score_centi: highest_centi,
            highest_duration_seconds: pm.highest.effective_duration_ms() / 1000,
            highest_submitted_at: pm.highest.submitted_at.clone(),
            first_score: finite_or_zero(centi_to_points(first_centi)),
            first_score_centi: first_centi,
            first_duration_seconds: pm.first.effective_duration_ms() / 1000,
            first_submitted_at: pm.first.submitted_at.clone(),
            latest_score: finite_or_zero(centi_to_points(latest_centi)),
            latest_score_centi: latest_centi,
            latest_duration_seconds: pm.latest.effective_duration_ms() / 1000,
            latest_submitted_at: pm.latest.submitted_at.clone(),
            attempt_count: pm.attempt_count,
            gap_to_above_score_centi,
            gap_to_above_seconds,
            chasing_rank,
            gap_to_top1_score_centi,
            gap_to_top1_seconds,
        });
    }

    let viewer_rank = ranked.iter().find(|e| e.is_viewer).map(|e| e.rank);
    let total_participants = ranked.len();

    // Apply display filters AFTER ranking so a student's true rank stays intact
    let class_f = class_filter
        .map(|c| c.trim().to_lowercase())
        .filter(|c| !c.is_empty());
    let search_f = search_query
        .map(|q| q.trim().to_lowercase())
        .filter(|q| !q.is_empty());

    let filtered: Vec<AzotaLeaderboardEntry> = ranked
        .into_iter()
        .filter(|e| {
            if let Some(ref cf) = class_f {
                if e.class_name.trim().to_lowercase() != *cf {
                    return false;
                }
            }
            if let Some(ref sf) = search_f {
                if !e.name.to_lowercase().contains(sf) && !e.class_name.to_lowercase().contains(sf) {
                    return false;
                }
            }
            true
        })
        .collect();

    let total_filtered = filtered.len();
    let offset = cursor
        .and_then(|c| c.trim().parse::<usize>().ok())
        .unwrap_or(0)
        .min(total_filtered);

    let (paged_entries, next_cursor, has_more) = match limit.filter(|&l| l > 0) {
        Some(lim) => {
            let end = (offset + lim).min(total_filtered);
            let slice = filtered[offset..end].to_vec();
            let more = end < total_filtered;
            let next = if more { Some(end.to_string()) } else { None };
            (slice, next, more)
        }
        None => {
            if offset > 0 {
                (filtered[offset..].to_vec(), None, false)
            } else {
                (filtered, None, false)
            }
        }
    };

    AzotaLeaderboardResponse {
        exam_id: None,
        mode: normalized.primary_as_legacy_mode(),
        enabled: normalized.enabled,
        ranking_criteria: criteria,
        priority_order: normalized.priority_order,
        tie_breaker: normalized.tie_breaker,
        can_manage_ranking: false,
        total_participants,
        viewer_rank,
        entries: paged_entries,
        available_classes: classes_set,
        next_cursor,
        has_more,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{Exam, ExamMode, GradedBy};

    fn make_sub(
        id: &str,
        uid: Option<&str>,
        name: &str,
        cls: &str,
        score_centi: i64,
        duration_ms: u64,
        submitted_at_ms: i64,
    ) -> Submission {
        Submission {
            id: id.into(),
            exam_id: "e1".into(),
            attempt_id: None,
            exam_title: "Đề".into(),
            subject: "Toán".into(),
            share_code: "TEST01".into(),
            student_id: uid.map(|x| x.into()),
            guest_session_id: None,
            student_name: name.into(),
            class_name: cls.into(),
            answers: vec![],
            question_timings: vec![],
            score: centi_to_points(score_centi),
            correct_count: 0,
            total_questions: 10,
            time_spent_seconds: duration_ms / 1000,
            tab_switch_count: 0,
            is_late: false,
            client_id: None,
            submitted_at: format!(
                "2026-12-01T08:{:02}:00Z",
                ((submitted_at_ms / 60_000) % 60).max(0)
            ),
            schema_version: 2,
            total_score_centi: Some(score_centi),
            max_score_centi: Some(1000),
            duration_ms,
            submitted_at_ms,
            status: GradingStatus::Graded,
            graded_by: GradedBy::Auto,
            exam_mode: ExamMode::Exam,
            sub_exam_code: None,
            snapshot_id: None,
            question_ids: vec![],
            total_score_snapshot: None,
            section_scores: vec![],
            question_results: vec![],
            cheat_logs: vec![],
            variant_snapshot: None,
        }
    }

    /// HOTFIX Mandatory Test Case 1 & 2:
    /// - Student A: Attempt 1 = 10.0đ in 03:35 (215s)
    /// - Student B: Attempt 1 = 9.36đ (300s), Attempt 2 = 10.0đ in 02:24 (144s)
    ///
    /// Case 1 (`[highest_score, fastest_time]`): Student B MUST be #1 (and Student A shows +71s chase gap)!
    /// Case 2 (switch to `[first_score, fastest_time]`): Student A immediately returns to #1!
    #[test]
    fn hotfix_dynamic_ranking_speed_preset_and_instant_switch_to_first_score() {
        let subs = vec![
            // Student A: lần 1: 10đ - 03:35 (215s)
            make_sub("a1", Some("uA"), "Thí sinh A", "12A1", 1000, 215_000, 1_000_000),
            // Student B: lần 1: 9.36đ (300s), lần 2: 10đ - 02:24 (144s)
            make_sub("b1", Some("uB"), "Thí sinh B", "12A1", 936, 300_000, 1_100_000),
            make_sub("b2", Some("uB"), "Thí sinh B", "12A1", 1000, 144_000, 2_000_000),
        ];

        // Test Case 1: Preset "Đua Top Tốc Độ" = [highest_score, fastest_time]
        let cfg_speed = LeaderboardConfig::from_ranking_criteria(
            vec![RankingCriterion::HighestScore, RankingCriterion::FastestTime],
            true,
        );
        let lb_speed = build_azota_leaderboard_v2(&subs, &cfg_speed, None, None, None);
        assert_eq!(
            lb_speed.ranking_criteria,
            vec![RankingCriterion::HighestScore, RankingCriterion::FastestTime]
        );
        assert_eq!(lb_speed.entries[0].name, "Thí sinh B");
        assert_eq!(lb_speed.entries[0].rank, 1);
        assert_eq!(lb_speed.entries[0].time_spent_seconds, 144);
        assert_eq!(lb_speed.entries[1].name, "Thí sinh A");
        assert_eq!(lb_speed.entries[1].rank, 2);
        assert_eq!(lb_speed.entries[1].gap_to_above_score_centi, Some(0));
        assert_eq!(lb_speed.entries[1].gap_to_above_seconds, Some(71)); // 215 - 144 = 71s!

        // Test Case 2: Switch to Preset "Chuẩn Thi Thử (1 Lần)" = [first_score, fastest_time]
        let cfg_first = LeaderboardConfig::from_ranking_criteria(
            vec![RankingCriterion::FirstScore, RankingCriterion::FastestTime],
            true,
        );
        let lb_first = build_azota_leaderboard_v2(&subs, &cfg_first, None, None, None);
        assert_eq!(
            lb_first.ranking_criteria,
            vec![RankingCriterion::FirstScore, RankingCriterion::FastestTime]
        );
        assert_eq!(lb_first.entries[0].name, "Thí sinh A");
        assert_eq!(lb_first.entries[0].rank, 1);
        assert_eq!(lb_first.entries[1].name, "Thí sinh B");
        assert_eq!(lb_first.entries[1].rank, 2);
        assert_eq!(lb_first.entries[1].score, 9.36);
        assert_eq!(lb_first.entries[1].gap_to_above_score_centi, Some(64)); // 10.00 - 9.36 = 0.64đ
    }

    /// Verifies `fastest_time` uses the attempt matching the preceding score criterion,
    /// and when multiple attempts share the highest score, chooses the fastest among them!
    #[test]
    fn fastest_time_matches_preceding_score_criterion_and_fewest_attempts() {
        let subs = vec![
            // Student C: attempt 1 = 10đ in 240s, attempt 2 = 10đ in 120s, attempt 3 = 8đ in 90s (latest=8đ, 90s)
            make_sub("c1", Some("uC"), "Cường", "12A1", 1000, 240_000, 1_000_000),
            make_sub("c2", Some("uC"), "Cường", "12A1", 1000, 120_000, 2_000_000),
            make_sub("c3", Some("uC"), "Cường", "12A1", 800, 90_000, 3_000_000),
            // Student D: attempt 1 = 10đ in 150s (only 1 attempt, highest=10đ/150s, latest=10đ/150s)
            make_sub("d1", Some("uD"), "Dũng", "12A1", 1000, 150_000, 1_500_000),
        ];

        // 1. [highest_score, fastest_time]: Cường's fastest 10đ is 120s < Dũng's 150s => Cường #1
        let cfg1 = LeaderboardConfig::from_ranking_criteria(
            vec![RankingCriterion::HighestScore, RankingCriterion::FastestTime],
            true,
        );
        let r1 = build_azota_leaderboard_v2(&subs, &cfg1, None, None, None);
        assert_eq!(r1.entries[0].name, "Cường");
        assert_eq!(r1.entries[0].time_spent_seconds, 120);

        // 2. [highest_score, fewest_attempts]: both 10đ, Dũng has 1 attempt < Cường's 3 => Dũng #1
        let cfg2 = LeaderboardConfig::from_ranking_criteria(
            vec![RankingCriterion::HighestScore, RankingCriterion::FewestAttempts],
            true,
        );
        let r2 = build_azota_leaderboard_v2(&subs, &cfg2, None, None, None);
        assert_eq!(r2.entries[0].name, "Dũng");

        // 3. [latest_score, fastest_time]: Dũng's latest 10đ > Cường's latest 8đ => Dũng #1
        let cfg3 = LeaderboardConfig::from_ranking_criteria(
            vec![RankingCriterion::LatestScore, RankingCriterion::FastestTime],
            true,
        );
        let r3 = build_azota_leaderboard_v2(&subs, &cfg3, None, None, None);
        assert_eq!(r3.entries[0].name, "Dũng");
    }

    /// HOTFIX Mandatory Test Case 3: Legacy MongoDB Exam document WITHOUT `ranking_criteria`
    /// deserializes cleanly without error and defaults to `[highest_score, fastest_time]`.
    #[test]
    fn legacy_exam_without_ranking_criteria_deserializes_cleanly() {
        let legacy_json = serde_json::json!({
            "id": "exam-legacy-01",
            "title": "Đề thi cũ trước Hotfix",
            "description": "",
            "subject": "Toán",
            "grade": "Lớp 12",
            "creator_id": "teacher-1",
            "creator_name": "Thầy A",
            "share_code": "LEGACY01",
            "duration_minutes": 45,
            "shuffle_questions": false,
            "shuffle_options": false,
            "require_login": false,
            "show_result_immediately": true,
            "ask_class_name": true,
            "max_attempts": 0,
            "is_published": true,
            "questions": [],
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z"
        });
        let exam: Exam =
            serde_json::from_value(legacy_json).expect("legacy Exam without ranking_criteria MUST deserialize");
        assert_eq!(
            exam.effective_ranking_criteria(),
            vec![RankingCriterion::HighestScore, RankingCriterion::FastestTime]
        );
        assert_eq!(
            exam.effective_leaderboard_config().ranking_criteria,
            vec![RankingCriterion::HighestScore, RankingCriterion::FastestTime]
        );
    }

    #[test]
    fn competition_ranking_1_2_2_4_and_tie_breakers() {
        let subs = vec![
            make_sub("s1", Some("u1"), "An", "12A1", 950, 120_100, 1_000_200),
            make_sub("s2", Some("u2"), "Bình", "12A1", 900, 150_100, 2_000_100),
            make_sub("s3", Some("u3"), "Chi", "12A2", 900, 150_900, 2_000_800),
            make_sub("s4", Some("u4"), "Dũng", "12A2", 900, 151_000, 2_000_100),
            make_sub("s5", Some("u5"), "Em", "12A1", 900, 151_000, 2_002_000),
        ];

        let lb = build_azota_leaderboard(&subs, LeaderboardMode::BestAttempt, None, None, Some("u3"));
        assert_eq!(lb.entries.len(), 5);
        assert_eq!(lb.entries[0].rank, 1);
        assert_eq!(lb.entries[1].rank, 2);
        assert_eq!(lb.entries[2].rank, 2);
        assert_eq!(lb.entries[3].rank, 4);
        assert_eq!(lb.entries[4].rank, 5);
        assert_eq!(lb.viewer_rank, Some(2));
        assert!(lb.entries[2].is_viewer);

        let filtered =
            build_azota_leaderboard(&subs, LeaderboardMode::BestAttempt, Some("12A2"), None, None);
        assert_eq!(filtered.entries.len(), 2);
        assert_eq!(filtered.entries[0].name, "Chi");
        assert_eq!(filtered.entries[0].rank, 2);
        assert_eq!(filtered.entries[1].name, "Dũng");
        assert_eq!(filtered.entries[1].rank, 4);
    }

    #[test]
    fn leaderboard_modes_best_first_latest() {
        let subs = vec![
            make_sub("a1", Some("u1"), "An", "12A1", 700, 300_000, 1_000_000),
            make_sub("a2", Some("u1"), "An", "12A1", 950, 280_000, 2_000_000),
            make_sub("a3", Some("u1"), "An", "12A1", 800, 250_000, 3_000_000),
        ];

        let best = build_azota_leaderboard(&subs, LeaderboardMode::BestAttempt, None, None, None);
        assert_eq!(best.entries[0].submission_id, "a2");
        assert_eq!(best.entries[0].highest_score, 9.5);
        assert_eq!(best.entries[0].first_score, 7.0);
        assert_eq!(best.entries[0].latest_score, 8.0);
        assert_eq!(best.entries[0].attempt_count, 3);

        let first = build_azota_leaderboard(&subs, LeaderboardMode::FirstAttempt, None, None, None);
        assert_eq!(first.entries[0].submission_id, "a1");

        let latest =
            build_azota_leaderboard(&subs, LeaderboardMode::LatestAttempt, None, None, None);
        assert_eq!(latest.entries[0].submission_id, "a3");
    }

    #[test]
    fn multi_tier_priority_order_and_tie_breaker_switch() {
        // Legacy explicit priority_order without ranking_criteria still preserves 3-metric tie order
        let subs = vec![
            // An: first=6.0, highest=9.0 (200s, t=2000s), latest=8.0
            make_sub("a1", Some("u1"), "An", "12A1", 600, 300_000, 1_000_000),
            make_sub("a2", Some("u1"), "An", "12A1", 900, 200_000, 2_000_000),
            make_sub("a3", Some("u1"), "An", "12A1", 800, 210_000, 3_000_000),
            // Bình: first=7.5, highest=9.0 (260s, t=1500s), latest=7.0
            make_sub("b1", Some("u2"), "Bình", "12A1", 750, 290_000, 1_100_000),
            make_sub("b2", Some("u2"), "Bình", "12A1", 900, 260_000, 1_500_000),
            make_sub("b3", Some("u2"), "Bình", "12A1", 700, 270_000, 2_900_000),
        ];

        let cfg_hf = LeaderboardConfig {
            enabled: true,
            priority_order: vec![
                LeaderboardCriterion::Highest,
                LeaderboardCriterion::First,
                LeaderboardCriterion::Latest,
            ],
            tie_breaker: LeaderboardTieBreaker::DurationAsc,
            ranking_criteria: vec![],
        };
        let r1 = build_azota_leaderboard_v2(&subs, &cfg_hf, None, None, None);
        assert_eq!(r1.entries[0].name, "Bình");
        assert_eq!(r1.entries[1].name, "An");

        let cfg_hl = LeaderboardConfig {
            enabled: true,
            priority_order: vec![
                LeaderboardCriterion::Highest,
                LeaderboardCriterion::Latest,
                LeaderboardCriterion::First,
            ],
            tie_breaker: LeaderboardTieBreaker::DurationAsc,
            ranking_criteria: vec![],
        };
        let r2 = build_azota_leaderboard_v2(&subs, &cfg_hl, None, None, None);
        assert_eq!(r2.entries[0].name, "An");
        assert_eq!(r2.entries[1].name, "Bình");

        let tied = vec![
            make_sub("x1", Some("ux"), "Xuân", "12A1", 850, 100_000, 5_000_000),
            make_sub("y1", Some("uy"), "Yến", "12A1", 850, 200_000, 1_000_000),
        ];
        let dur_lb = build_azota_leaderboard_v2(&tied, &cfg_hf, None, None, None);
        assert_eq!(dur_lb.entries[0].name, "Xuân");

        let sub_cfg = LeaderboardConfig {
            tie_breaker: LeaderboardTieBreaker::SubmittedAsc,
            ..cfg_hf
        };
        let sub_lb = build_azota_leaderboard_v2(&tied, &sub_cfg, None, None, None);
        assert_eq!(sub_lb.entries[0].name, "Yến");
    }

    #[test]
    fn guest_grouping_uses_name_and_class_and_legacy_fallback_maps_priority() {
        let subs = vec![
            make_sub("g1", None, "Nguyễn Văn A", "10A1", 500, 120_000, 1_000_000),
            make_sub("g2", None, "nguyễn văn a", "10a1", 800, 110_000, 2_000_000),
        ];
        let cfg = LeaderboardConfig::from_legacy(LeaderboardMode::FirstAttempt, true);
        assert_eq!(
            cfg.priority_order,
            vec![
                LeaderboardCriterion::First,
                LeaderboardCriterion::Highest,
                LeaderboardCriterion::Latest
            ]
        );
        let lb = build_azota_leaderboard_v2(&subs, &cfg, None, None, None);
        assert_eq!(lb.entries.len(), 1);
        assert_eq!(lb.entries[0].first_score, 5.0);
        assert_eq!(lb.entries[0].highest_score, 8.0);
        assert_eq!(lb.entries[0].latest_score, 8.0);
        assert_eq!(lb.entries[0].score, 5.0); // primary = first
    }

    #[test]
    fn normalize_deduplicates_priority_order() {
        let cfg = LeaderboardConfig {
            enabled: true,
            priority_order: vec![LeaderboardCriterion::Latest, LeaderboardCriterion::Latest],
            tie_breaker: LeaderboardTieBreaker::DurationAsc,
            ranking_criteria: vec![],
        }
        .normalized();
        assert_eq!(
            cfg.priority_order,
            vec![
                LeaderboardCriterion::Latest,
                LeaderboardCriterion::Highest,
                LeaderboardCriterion::First
            ]
        );
    }

    #[test]
    fn v3_leaderboard_handles_1_2_2_4_ties_guest_flags_and_cursor_pagination() {
        let mut g_sub = make_sub("s-g", None, "Khách Minh", "12A1", 900, 120_000, 1_200_000);
        g_sub.guest_session_id = Some("gs_demo_1".into());
        let subs = vec![
            make_sub("s-1", Some("u1"), "An", "12A1", 1000, 100_000, 1_000_000),
            make_sub("s-2", Some("u2"), "Bình", "12A1", 900, 120_000, 1_200_000),
            g_sub,
            make_sub("s-4", Some("u4"), "Dũng", "12A2", 800, 90_000, 1_300_000),
        ];
        let cfg = LeaderboardConfig::default();

        let page1 =
            build_azota_leaderboard_v3(&subs, &cfg, None, None, None, Some("gs_demo_1"), None, Some(2));
        assert_eq!(page1.total_participants, 4);
        assert_eq!(page1.entries.len(), 2);
        assert!(page1.has_more);
        assert_eq!(page1.next_cursor.as_deref(), Some("2"));
        assert_eq!(page1.entries[0].rank, 1);
        assert_eq!(page1.entries[1].rank, 2);
        assert_eq!(page1.viewer_rank, Some(2));

        let page2 = build_azota_leaderboard_v3(
            &subs,
            &cfg,
            None,
            None,
            None,
            Some("gs_demo_1"),
            page1.next_cursor.as_deref(),
            Some(2),
        );
        assert_eq!(page2.entries.len(), 2);
        assert!(!page2.has_more);
        assert!(page2.next_cursor.is_none());
        assert_eq!(page2.entries[0].rank, 2);
        assert!(page2.entries[0].is_guest);
        assert_eq!(page2.entries[1].rank, 4);
        assert!(!page2.entries[1].is_guest);
    }
}
