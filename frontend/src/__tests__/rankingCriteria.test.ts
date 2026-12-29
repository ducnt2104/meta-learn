import { describe, expect, it } from 'vitest';
import {
  circledRankNum,
  DEFAULT_RANKING_CRITERIA,
  detectRankingPreset,
  formatRankingRuleSummary,
  normalizeRankingCriteria,
  rankingCriteriaToLegacyPriority,
  type RankingCriterion,
} from '@/types/v2';

describe('Dynamic Leaderboard Ranking Criteria helpers', () => {
  it('defaults to speed race preset [highest_score, fastest_time]', () => {
    expect(DEFAULT_RANKING_CRITERIA).toEqual(['highest_score', 'fastest_time']);
    expect(normalizeRankingCriteria([])).toEqual(['highest_score', 'fastest_time']);
    expect(normalizeRankingCriteria(undefined)).toEqual(['highest_score', 'fastest_time']);
    expect(detectRankingPreset(DEFAULT_RANKING_CRITERIA)).toBe('speed_race');
  });

  it('deduplicates and preserves exact teacher-selected order', () => {
    const raw: RankingCriterion[] = [
      'first_score',
      'fastest_time',
      'first_score',
      'fewest_attempts',
    ];
    expect(normalizeRankingCriteria(raw)).toEqual([
      'first_score',
      'fastest_time',
      'fewest_attempts',
    ]);
  });

  it('detects all 3 built-in presets and custom configurations accurately', () => {
    expect(detectRankingPreset(['highest_score', 'fastest_time'])).toBe('speed_race');
    expect(detectRankingPreset(['first_score', 'fastest_time'])).toBe('mock_exam_first');
    expect(detectRankingPreset(['highest_score', 'latest_score', 'fastest_time'])).toBe(
      'comprehensive'
    );
    expect(detectRankingPreset(['fastest_time', 'highest_score'])).toBe('custom');
    expect(detectRankingPreset(['highest_score', 'fewest_attempts'])).toBe('custom');
  });

  it('formats Vietnamese rule summary with circled priority badges', () => {
    expect(circledRankNum(0)).toBe('①');
    expect(circledRankNum(1)).toBe('②');
    expect(circledRankNum(2)).toBe('③');
    expect(formatRankingRuleSummary(['highest_score', 'fastest_time'])).toBe(
      '① Điểm cao nhất → ② Thời gian nhanh nhất'
    );
    expect(formatRankingRuleSummary(['first_score', 'fastest_time'])).toBe(
      '① Điểm lần đầu tiên → ② Thời gian nhanh nhất'
    );
  });

  it('syncs legacy priority order with primary selected score criterion first', () => {
    expect(rankingCriteriaToLegacyPriority(['first_score', 'fastest_time'])).toEqual([
      'first',
      'highest',
      'latest',
    ]);
    expect(rankingCriteriaToLegacyPriority(['latest_score', 'highest_score'])).toEqual([
      'latest',
      'highest',
      'first',
    ]);
  });
});
