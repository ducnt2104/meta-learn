import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Coins,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  Medal,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { UserAvatarWithFrame, UserBadgeTitle } from '@/effects/AvatarRenderer';
import { useEconomy } from '@/contexts/EconomyContext';
import { RankingConfigEditor } from '@/components/exams/RankingConfigEditor';
import { useGraphics } from '@/contexts/GraphicsContext';
import { useToast } from '@/contexts/ToastContext';
import {
  api,
  buildExamGuestHeaders,
  loadGuestExamToken,
  patchExamRankingConfig,
} from '@/lib/api';
import { formatDurationSeconds, formatNumber, formatScore } from '@/lib/format';
import type { ExamBountyPool } from '@/types';
import type {
  ExamLeaderboardEntry,
  ExamLeaderboardResponse,
  LeaderboardMode,
  RankingCriterion,
} from '@/types/v2';
import {
  circledRankNum,
  DEFAULT_RANKING_CRITERIA,
  detectRankingPreset,
  formatRankingRuleSummary,
  LEADERBOARD_MODE_LABELS,
  normalizeRankingCriteria,
  RANKING_CRITERION_META,
  RANKING_PRESETS,
} from '@/types/v2';

interface LeaderboardPanelProps {
  shareCode: string;
  examId?: string;
  initialMode?: LeaderboardMode;
  allowModeSwitch?: boolean;
  canManageRanking?: boolean;
  bountyPool?: ExamBountyPool | null;
}

type MetricColumnKey =
  | 'highest_score'
  | 'latest_score'
  | 'first_score'
  | 'fastest_time'
  | 'fewest_attempts'
  | 'earliest_submit';

const BASE_METRIC_COLUMNS: MetricColumnKey[] = [
  'highest_score',
  'latest_score',
  'first_score',
  'fastest_time',
  'fewest_attempts',
];

function formatGapSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}p ${rem}s` : `${m}p`;
}

function formatSubmitTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function getScoreForCriterion(row: ExamLeaderboardEntry, crit: RankingCriterion): number {
  if (crit === 'first_score') return row.first_score ?? row.score;
  if (crit === 'latest_score') return row.latest_score ?? row.score;
  return row.highest_score ?? row.score;
}

function getDurationForCriterion(row: ExamLeaderboardEntry, crit: RankingCriterion): number {
  if (crit === 'first_score') return row.first_duration_seconds ?? row.time_spent_seconds;
  if (crit === 'latest_score') return row.latest_duration_seconds ?? row.time_spent_seconds;
  if (crit === 'highest_score') return row.highest_duration_seconds ?? row.time_spent_seconds;
  return row.time_spent_seconds;
}

function getPrimaryScoreCriterion(criteria: RankingCriterion[]): RankingCriterion {
  return (
    criteria.find(
      (c) => c === 'highest_score' || c === 'latest_score' || c === 'first_score'
    ) || 'highest_score'
  );
}

function buildChaseGapText(row: ExamLeaderboardEntry): {
  short: string;
  tone: 'speed' | 'score';
  title: string;
} | null {
  if (row.rank <= 1 || !row.chasing_rank) return null;
  const aboveRank = row.chasing_rank;
  const scoreGap = row.gap_to_above_score_centi ?? null;
  const secGap = row.gap_to_above_seconds ?? null;

  if (scoreGap === 0 && secGap !== null && secGap > 0) {
    const top1Extra =
      aboveRank > 1 && row.gap_to_top1_seconds && row.gap_to_top1_seconds > 0
        ? ` · Chậm hơn #1: +${formatGapSeconds(row.gap_to_top1_seconds)}`
        : '';
    return {
      short: `Chậm hơn #${aboveRank}: +${formatGapSeconds(secGap)}`,
      tone: 'speed',
      title: `Đồng điểm với hạng #${aboveRank}, chỉ chậm hơn ${formatGapSeconds(secGap)}${top1Extra}. Thi nhanh hơn để vượt!`,
    };
  }
  if (scoreGap !== null && scoreGap > 0) {
    const pts = formatScore(scoreGap / 100);
    const top1Extra =
      aboveRank > 1 && row.gap_to_top1_score_centi && row.gap_to_top1_score_centi > 0
        ? ` · Kém #1: -${formatScore(row.gap_to_top1_score_centi / 100)}đ`
        : '';
    return {
      short: `Kém #${aboveRank}: -${pts}đ`,
      tone: 'score',
      title: `Kém hạng #${aboveRank} đúng ${pts} điểm${top1Extra}.`,
    };
  }
  if (secGap !== null && secGap > 0) {
    return {
      short: `Chậm hơn #${aboveRank}: +${formatGapSeconds(secGap)}`,
      tone: 'speed',
      title: `Chậm hơn hạng #${aboveRank} ${formatGapSeconds(secGap)}.`,
    };
  }
  return null;
}

export function LeaderboardPanel({
  shareCode,
  examId,
  initialMode,
  allowModeSwitch = true,
  canManageRanking,
  bountyPool,
}: LeaderboardPanelProps) {
  const { tier } = useGraphics();
  const { wallet } = useEconomy();
  const toast = useToast();
  const [data, setData] = useState<ExamLeaderboardResponse | null>(null);
  const [entries, setEntries] = useState<ExamLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [overrideMode, setOverrideMode] = useState<LeaderboardMode | ''>('');
  const [classFilter, setClassFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showInactiveCols, setShowInactiveCols] = useState(false);

  // Teacher/Admin live ranking editor state
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [draftCriteria, setDraftCriteria] = useState<RankingCriterion[]>(DEFAULT_RANKING_CRITERIA);
  const [savingRanking, setSavingRanking] = useState(false);

  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const fetchPage = useCallback(
    async (cursor?: string | null) => {
      if (!shareCode) return;
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError('');
      }
      try {
        const qs = new URLSearchParams();
        if (overrideMode) qs.set('mode', overrideMode);
        if (classFilter) qs.set('class', classFilter);
        if (search.trim()) qs.set('q', search.trim());
        qs.set('limit', '100');
        if (cursor) qs.set('cursor', cursor);

        const guestToken = loadGuestExamToken(shareCode);
        const res = await api.get<ExamLeaderboardResponse>(
          `/api/public/exams/${encodeURIComponent(shareCode)}/leaderboard?${qs.toString()}`,
          { headers: buildExamGuestHeaders(guestToken) }
        );
        const safeEntries = Array.isArray(res?.entries) ? res.entries : [];
        setData(res ? { ...res, entries: safeEntries, available_classes: Array.isArray(res.available_classes) ? res.available_classes : [] } : null);
        setEntries((prev) => (cursor ? [...prev, ...safeEntries] : safeEntries));
        if (!cursor && res.ranking_criteria?.length) {
          setDraftCriteria(normalizeRankingCriteria(res.ranking_criteria));
        }
      } catch (err) {
        if (!cursor) {
          setError(err instanceof Error ? err.message : 'Không tải được bảng xếp hạng.');
          setData(null);
          setEntries([]);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [shareCode, overrideMode, classFilter, search]
  );

  useEffect(() => {
    const t = setTimeout(() => void fetchPage(null), 160);
    return () => clearTimeout(t);
  }, [fetchPage]);

  const activeCriteria = useMemo(
    () => normalizeRankingCriteria(data?.ranking_criteria),
    [data?.ranking_criteria]
  );
  const activePreset = useMemo(() => detectRankingPreset(activeCriteria), [activeCriteria]);
  const activeIndexMap = useMemo(() => {
    const m = new Map<MetricColumnKey, number>();
    activeCriteria.forEach((c, idx) => m.set(c, idx));
    return m;
  }, [activeCriteria]);

  const canManage = Boolean(canManageRanking ?? data?.can_manage_ranking);
  const targetExamId = examId || data?.exam_id || shareCode;
  const primaryScoreCrit = getPrimaryScoreCriterion(activeCriteria);

  // Columns: active criteria FIRST in exact priority order, followed optionally by dimmed inactive reference columns
  const { visibleColumns, inactiveCount } = useMemo(() => {
    const orderedActive: MetricColumnKey[] = [...activeCriteria];
    const inactivePool: MetricColumnKey[] = BASE_METRIC_COLUMNS.filter(
      (c) => !activeIndexMap.has(c)
    );
    const cols = showInactiveCols ? [...orderedActive, ...inactivePool] : orderedActive;
    return {
      visibleColumns: cols,
      inactiveCount: inactivePool.length,
    };
  }, [activeCriteria, activeIndexMap, showInactiveCols]);

  const totalTableCols = 3 + visibleColumns.length + 2; // Rank + Name + Class + metrics + Status + Alerts

  const handleApplyRankingConfig = async (nextCriteria: RankingCriterion[]) => {
    const clean = normalizeRankingCriteria(nextCriteria);
    if (!targetExamId) return;
    setSavingRanking(true);
    try {
      const res = await patchExamRankingConfig(targetExamId, {
        ranking_criteria: clean,
        class: classFilter || undefined,
        q: search.trim() || undefined,
        limit: 100,
      });
      setOverrideMode('');
      setDraftCriteria(normalizeRankingCriteria(res.ranking_criteria));
      if (res.leaderboard) {
        setData(res.leaderboard);
        setEntries(res.leaderboard.entries || []);
      } else {
        await fetchPage(null);
      }
      toast.success(`Đã cập nhật luật đua Top: ${formatRankingRuleSummary(clean)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không lưu được luật xếp hạng.');
    } finally {
      setSavingRanking(false);
    }
  };

  const viewerRow = useMemo(() => entries.find((e) => e.is_viewer) || null, [entries]);
  const viewerChase = useMemo(() => (viewerRow ? buildChaseGapText(viewerRow) : null), [viewerRow]);

  const useVirtual = entries.length > 20;

  const rowVirtualizer = useVirtualizer({
    count: useVirtual ? entries.length : 0,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const renderRankBadge = (rank: number) => {
    if (rank === 1) {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
            tier === 1
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              : 'bg-amber-500/20 text-amber-600 ring-1 ring-amber-400/60 dark:text-amber-300'
          }`}
        >
          {tier >= 2 ? <Crown className="h-3.5 w-3.5 text-amber-500" /> : null}
          #1
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
            tier === 1
              ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
              : 'bg-slate-400/20 text-slate-600 ring-1 ring-slate-400/50 dark:text-slate-300'
          }`}
        >
          {tier >= 2 ? <Medal className="h-3.5 w-3.5 text-slate-400" /> : null}
          #2
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
            tier === 1
              ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
              : 'bg-orange-500/20 text-orange-600 ring-1 ring-orange-400/50 dark:text-orange-300'
          }`}
        >
          {tier >= 2 ? <Medal className="h-3.5 w-3.5 text-orange-500" /> : null}
          #3
        </span>
      );
    }
    return <span className="font-mono font-bold tabular-nums text-ink">#{rank}</span>;
  };

  const getRowClassName = (row: ExamLeaderboardEntry) => {
    const base = row.is_viewer ? 'bg-accent-50/50 font-semibold dark:bg-accent-950/30' : '';
    if (tier === 1) return base;
    if (row.rank === 1) return `ml-rank-top1 ${base}`;
    if (row.rank === 2) return `ml-rank-top2 ${base}`;
    if (row.rank === 3) return `ml-rank-top3 ${base}`;
    return base;
  };

  const renderMetricCell = (row: ExamLeaderboardEntry, col: MetricColumnKey) => {
    const activeIdx = activeIndexMap.get(col);
    const isActive = activeIdx !== undefined;
    const isPrimary = activeIdx === 0;
    const isSecondaryPriority = activeIdx === 1;

    const cellTone = isPrimary
      ? 'bg-accent-50/65 font-bold text-accent-700 dark:bg-accent-950/45 dark:text-accent-300'
      : isSecondaryPriority
        ? 'bg-emerald-50/40 font-semibold text-ink dark:bg-emerald-950/20'
        : isActive
          ? 'font-medium text-ink-secondary'
          : 'text-ink-muted opacity-45';

    if (col === 'highest_score' || col === 'latest_score' || col === 'first_score') {
      const val = getScoreForCriterion(row, col);
      const dur = getDurationForCriterion(row, col);
      return (
        <td
          key={col}
          className={`px-2.5 py-2.5 text-right font-mono tabular-nums ${cellTone}`}
          title={`${RANKING_CRITERION_META[col].label}: ${formatScore(val)} · Thời gian lượt này: ${formatDurationSeconds(dur)}${!isActive ? ' (Không dùng để xếp hạng)' : ''}`}
        >
          {formatScore(val)}
          {isPrimary && (
            <span className="text-[10px] font-normal text-ink-muted">
              /{formatScore((row.max_score_centi || 1000) / 100)}
            </span>
          )}
        </td>
      );
    }

    if (col === 'fastest_time') {
      return (
        <td
          key={col}
          className={`px-2.5 py-2.5 text-right font-mono tabular-nums ${cellTone}`}
          title={`Thời gian khớp tiêu chí điểm ưu tiên: ${formatDurationSeconds(row.time_spent_seconds)}`}
        >
          {formatDurationSeconds(row.time_spent_seconds)}
        </td>
      );
    }

    if (col === 'fewest_attempts') {
      return (
        <td
          key={col}
          className={`px-2.5 py-2.5 text-right font-mono tabular-nums ${cellTone}`}
          title={`Tổng số lượt làm bài: ${row.attempt_count || 1}`}
        >
          {row.attempt_count || 1}
        </td>
      );
    }

    // earliest_submit
    return (
      <td
        key={col}
        className={`px-2.5 py-2.5 text-right font-mono tabular-nums ${cellTone}`}
        title={row.submitted_at}
      >
        {formatSubmitTimeShort(row.submitted_at)}
      </td>
    );
  };

  const renderRowCells = (row: ExamLeaderboardEntry) => {
    const rankNameCls =
      tier >= 2
        ? row.rank === 1
          ? 'ml-rank-name-top1 font-extrabold'
          : row.rank === 2
            ? 'ml-rank-name-top2 font-bold'
            : row.rank === 3
              ? 'ml-rank-name-top3 font-bold'
              : row.rank <= 10
                ? 'ml-rank-name-top10 font-semibold'
                : 'font-medium'
        : 'font-medium';

    const chase = buildChaseGapText(row);

    return (
      <>
        <td className="py-2.5 pr-3 align-middle">{renderRankBadge(row.rank)}</td>
        <td className="py-2.5 pr-3 align-middle text-ink">
          <div className="flex items-center gap-2">
            {row.is_viewer && (
              <UserAvatarWithFrame
                size={28}
                avatarId={wallet.equipped?.avatar}
                frameId={wallet.equipped?.avatar_frame}
                customAvatarUrl={wallet.equipped?.custom_avatar_url}
                name={row.name}
                alt={row.name}
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1">
                <span className={rankNameCls}>{row.name}</span>
                {row.is_viewer && <span className="badge-accent py-0 text-[10px]">Bạn</span>}
                {row.is_viewer && (wallet.equipped?.badge || wallet.equipped?.title) && (
                  <UserBadgeTitle
                    badgeId={wallet.equipped?.badge}
                    titleId={wallet.equipped?.title}
                    size="xs"
                    compact
                  />
                )}
                {row.is_guest && (
                  <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                    Khách
                  </span>
                )}
                {row.sub_exam_code && (
                  <span className="font-mono text-[10px] text-ink-muted">#{row.sub_exam_code}</span>
                )}
              </div>
              {chase && (
                <div className="mt-0.5">
                  <span
                    title={chase.title}
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                      chase.tone === 'speed'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-surface-muted text-ink-muted'
                    }`}
                  >
                    {chase.tone === 'speed' ? <Zap className="h-2.5 w-2.5" /> : null}
                    {chase.short}
                  </span>
                </div>
              )}
            </div>
          </div>
        </td>
        <td className="py-2.5 pr-3 align-middle text-ink-muted">{row.class_name || '—'}</td>
        {visibleColumns.map((col) => renderMetricCell(row, col))}
        <td className="px-2 py-2.5 text-right align-middle">
          {row.status === 'PENDING_MANUAL_REVIEW' ? (
            <span className="badge-warning text-[10px]">Chờ chấm</span>
          ) : row.status === 'GRADING_AI' || row.status === 'PENDING_AI' ? (
            <span className="badge-accent text-[10px]">Đang chấm</span>
          ) : (
            <span className="badge-success text-[10px]">Đã chấm</span>
          )}
        </td>
        <td className="py-2.5 pl-2 text-right align-middle">
          {row.tab_switch_count > 0 ? (
            <span className="badge-warning font-mono text-[10px]">
              <ShieldAlert className="h-3 w-3" /> {row.tab_switch_count}
            </span>
          ) : (
            <span className="font-mono text-emerald-600 dark:text-emerald-400">0</span>
          )}
        </td>
      </>
    );
  };

  return (
    <div className="card space-y-4 p-5">
      {/* Bounty Pool Banner */}
      {bountyPool && (bountyPool.enabled || (bountyPool.total_funded ?? 0) > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-50/75 px-3.5 py-2.5 text-xs dark:border-amber-700/60 dark:bg-amber-950/35">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Coins className="h-4 w-4 shrink-0 text-amber-500" />
            <span>
              <strong>Quỹ thưởng đề thi:</strong>{' '}
              <span className="font-mono font-bold">
                {formatNumber(bountyPool.remaining_balance)} /{' '}
                {formatNumber(bountyPool.total_funded)} MLC
              </span>
              {(bountyPool.top1_milestone_reward ?? 0) > 0 && bountyPool.status === 'ACTIVE' && (
                <>
                  {' '}
                  · Chạm Top 1 nhận ngay{' '}
                  <strong className="font-mono">
                    +{formatNumber(bountyPool.top1_milestone_reward)} MLC
                  </strong>
                </>
              )}
            </span>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              bountyPool.status === 'ACTIVE'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-surface-muted text-ink-muted'
            }`}
          >
            {bountyPool.status === 'ACTIVE'
              ? 'Đang mở thưởng'
              : bountyPool.status === 'SETTLED'
                ? 'Đã chốt thưởng'
                : 'Đã hoàn quỹ'}
          </span>
        </div>
      )}

      {/* Header + Live Rule Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">Bảng xếp hạng đua Top</h2>
              {data?.total_participants ? (
                <span className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary">
                  {data.total_participants} thí sinh
                </span>
              ) : null}
              {data?.viewer_rank ? (
                <span className="badge-accent py-0.5 font-mono text-[11px]">
                  Hạng của bạn: #{data.viewer_rank}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-ink-secondary">
              <span className="font-semibold text-ink">Luật đua Top:</span>{' '}
              <span className="font-bold text-accent-700 dark:text-accent-300">
                {formatRankingRuleSummary(activeCriteria)}
              </span>
            </p>
          </div>
        </div>

        {/* Viewer preview selector (only when not managing directly) + Secondary columns toggle */}
        <div className="flex flex-wrap items-center gap-1.5">
          {inactiveCount > 0 && (
            <button
              type="button"
              onClick={() => setShowInactiveCols((v) => !v)}
              className="btn-ghost hidden items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-ink-muted hover:text-ink md:inline-flex"
              title="Hiện hoặc ẩn các cột không tham gia tính thứ hạng"
            >
              {showInactiveCols ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" /> Ẩn {inactiveCount} cột phụ
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" /> Hiện {inactiveCount} cột phụ
                </>
              )}
            </button>
          )}
          {allowModeSwitch && !canManage && (
            <div className="flex items-center gap-1">
              <select
                className="input w-auto py-1.5 text-xs"
                value={overrideMode}
                onChange={(e) => setOverrideMode(e.target.value as LeaderboardMode | '')}
                title="Xem thử bảng xếp hạng theo tiêu chí khác"
              >
                <option value="">
                  Theo luật GV
                  {initialMode ? ` (${LEADERBOARD_MODE_LABELS[initialMode]})` : ''}
                </option>
                {(['BEST_ATTEMPT', 'FIRST_ATTEMPT', 'LATEST_ATTEMPT'] as LeaderboardMode[]).map(
                  (m) => (
                    <option key={m} value={m}>
                      Xem thử: {LEADERBOARD_MODE_LABELS[m]}
                    </option>
                  )
                )}
              </select>
              {overrideMode && (
                <button
                  type="button"
                  onClick={() => setOverrideMode('')}
                  className="btn-ghost p-1.5 text-ink-muted"
                  title="Quay về luật xếp hạng của giáo viên"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Teacher / Admin Instant Live Ranking Controls */}
      {canManage && (
        <div className="space-y-2.5 rounded-xl border border-accent-500/25 bg-accent-500/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink-secondary">
              Đổi luật xếp hạng trực tiếp (GV/Admin):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {RANKING_PRESETS.map((preset) => {
                const isSelected = activePreset === preset.id && !overrideMode;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={savingRanking}
                    onClick={() => void handleApplyRankingConfig(preset.criteria)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      isSelected
                        ? 'border-accent-500 bg-accent-600 text-white shadow-sm'
                        : 'border-line bg-surface text-ink-secondary hover:border-accent-400 hover:text-ink'
                    }`}
                    title={preset.description}
                  >
                    {preset.id === 'speed_race' ? (
                      <Flame className="h-3 w-3" />
                    ) : preset.id === 'mock_exam_first' ? (
                      <Target className="h-3 w-3" />
                    ) : (
                      <Trophy className="h-3 w-3" />
                    )}
                    <span>{preset.name}</span>
                  </button>
                );
              })}
              <button
                type="button"
                disabled={savingRanking}
                onClick={() => {
                  setDraftCriteria(activeCriteria);
                  setCustomEditorOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  customEditorOpen || activePreset === 'custom'
                    ? 'border-violet-500 bg-violet-600 text-white'
                    : 'border-line bg-surface text-ink-secondary hover:border-violet-400 hover:text-ink'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>Tùy chỉnh</span>
              </button>
              {savingRanking && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-600" />}
            </div>
          </div>

          {customEditorOpen && (
            <RankingConfigEditor
              compact
              criteria={draftCriteria}
              onChange={setDraftCriteria}
              saving={savingRanking}
              onQuickPreset={(next) => void handleApplyRankingConfig(next)}
              onApply={(next) => {
                void handleApplyRankingConfig(next).then(() => setCustomEditorOpen(false));
              }}
            />
          )}
        </div>
      )}

      {/* Competitive Viewer Motivation Strip */}
      {viewerRow && viewerChase && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            viewerChase.tone === 'speed'
              ? 'border-amber-400/50 bg-amber-50/75 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-200'
              : 'border-accent-400/40 bg-accent-50/60 text-ink dark:border-accent-700/50 dark:bg-accent-950/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {viewerChase.tone === 'speed' ? (
              <Flame className="h-4 w-4 shrink-0 text-amber-500" />
            ) : (
              <Target className="h-4 w-4 shrink-0 text-accent-500" />
            )}
            <span>
              <strong>Hạng #{viewerRow.rank}</strong> — {viewerChase.title}
            </span>
          </div>
          {viewerRow.chasing_rank === 1 && viewerChase.tone === 'speed' && (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold">
              Cơ hội soán Top 1!
            </span>
          )}
        </div>
      )}

      {/* Search & Class Filter */}
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
          <input
            className="input py-1.5 pl-8 text-xs"
            placeholder="Tìm theo tên thí sinh hoặc lớp..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {(data?.available_classes || []).length > 0 && (
          <select
            className="input w-auto py-1.5 text-xs"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="">Tất cả lớp</option>
            {data!.available_classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <p className="py-6 text-center text-xs text-ink-muted">Đang tải bảng xếp hạng...</p>
      ) : error ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          {error}
        </p>
      ) : entries.length === 0 ? (
        <p className="py-6 text-center text-xs text-ink-muted">
          Chưa có thí sinh phù hợp trên bảng xếp hạng.
        </p>
      ) : (
        <>
          {/* Mobile Card View (< 768px) — Zero Horizontal Overflow */}
          <div className="space-y-2 md:hidden">
            {entries.map((row) => {
              const primaryScore = getScoreForCriterion(row, primaryScoreCrit);
              const chase = buildChaseGapText(row);
              return (
                <div
                  key={`mob-${row.submission_id}-${row.rank}`}
                  className={`space-y-1.5 rounded-xl border border-line p-3 ${getRowClassName(row)}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {renderRankBadge(row.rank)}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          {row.name} {row.is_viewer ? '(Bạn)' : ''}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {row.class_name || 'Tự do'} ·{' '}
                          {formatDurationSeconds(row.time_spent_seconds)} · {row.attempt_count ?? 1}{' '}
                          lượt
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono">
                      <p className="text-sm font-extrabold text-accent-600 dark:text-accent-400">
                        {formatScore(primaryScore)}
                      </p>
                      <p className="text-[10px] text-ink-muted">
                        {RANKING_CRITERION_META[primaryScoreCrit].shortLabel}
                      </p>
                    </div>
                  </div>
                  {chase && (
                    <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          chase.tone === 'speed'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-surface-muted text-ink-muted'
                        }`}
                      >
                        {chase.tone === 'speed' ? <Zap className="h-2.5 w-2.5" /> : null}
                        {chase.short}
                      </span>
                      <span className="font-mono text-[10px] text-ink-muted">
                        Cao nhất {formatScore(row.highest_score)} · Đầu {formatScore(row.first_score)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Dynamic Table */}
          <div
            ref={scrollParentRef}
            className={`hidden overflow-x-auto md:block ${useVirtual ? 'max-h-[480px] overflow-y-auto' : ''}`}
          >
            <table className="w-full text-left text-xs">
              <thead className={useVirtual ? 'sticky top-0 z-10 bg-surface' : ''}>
                <tr className="border-b border-line text-ink-muted">
                  <th className="pb-2.5 pr-3">Hạng</th>
                  <th className="pb-2.5 pr-3">Thí sinh</th>
                  <th className="pb-2.5 pr-3">Lớp</th>
                  {visibleColumns.map((col) => {
                    const activeIdx = activeIndexMap.get(col);
                    const isActive = activeIdx !== undefined;
                    const isPrimary = activeIdx === 0;
                    const isSecondary = activeIdx === 1;
                    const meta = RANKING_CRITERION_META[col];
                    return (
                      <th
                        key={col}
                        className={`whitespace-nowrap px-2.5 pb-2.5 text-right ${
                          isPrimary
                            ? 'rounded-t-lg bg-accent-50/80 text-accent-700 dark:bg-accent-950/50 dark:text-accent-300'
                            : isSecondary
                              ? 'rounded-t-lg bg-emerald-50/50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : isActive
                                ? 'text-ink-secondary'
                                : 'italic opacity-45'
                        }`}
                        title={
                          isActive
                            ? `Ưu tiên ${circledRankNum(activeIdx)}: ${meta.label} (${meta.directionLabel})`
                            : `${meta.label} (đang tắt — chỉ hiển thị tham khảo)`
                        }
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          {isActive && (
                            <span
                              className={`font-mono text-xs font-extrabold ${
                                isPrimary
                                  ? 'text-accent-600 dark:text-accent-300'
                                  : isSecondary
                                    ? 'text-emerald-600 dark:text-emerald-300'
                                    : 'text-ink-secondary'
                              }`}
                            >
                              {circledRankNum(activeIdx)}
                            </span>
                          )}
                          <span>{meta.shortLabel}</span>
                        </span>
                      </th>
                    );
                  })}
                  <th className="whitespace-nowrap px-2 pb-2.5 text-right">Trạng thái</th>
                  <th className="whitespace-nowrap pb-2.5 pl-2 text-right">Cảnh báo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {useVirtual ? (
                  <>
                    {rowVirtualizer.getVirtualItems().length > 0 &&
                      rowVirtualizer.getVirtualItems()[0].start > 0 && (
                        <tr>
                          <td
                            colSpan={totalTableCols}
                            style={{ height: rowVirtualizer.getVirtualItems()[0].start }}
                          />
                        </tr>
                      )}
                    {rowVirtualizer.getVirtualItems().map((vRow) => {
                      const row = entries[vRow.index];
                      if (!row) return null;
                      return (
                        <tr
                          key={`${row.submission_id}-${row.rank}-${vRow.index}`}
                          className={getRowClassName(row)}
                        >
                          {renderRowCells(row)}
                        </tr>
                      );
                    })}
                    {rowVirtualizer.getVirtualItems().length > 0 && (
                      <tr>
                        <td
                          colSpan={totalTableCols}
                          style={{
                            height: Math.max(
                              0,
                              rowVirtualizer.getTotalSize() -
                                rowVirtualizer.getVirtualItems()[
                                  rowVirtualizer.getVirtualItems().length - 1
                                ].end
                            ),
                          }}
                        />
                      </tr>
                    )}
                  </>
                ) : (
                  entries.map((row) => (
                    <tr
                      key={`${row.submission_id}-${row.rank}`}
                      className={getRowClassName(row)}
                    >
                      {renderRowCells(row)}
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {data?.has_more && data.next_cursor && (
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void fetchPage(data.next_cursor)}
                  className="btn-secondary text-xs"
                >
                  {loadingMore ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Tải thêm thí sinh ({entries.length}/{data.total_participants})
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
