import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Flame,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import {
  ALL_RANKING_CRITERIA,
  circledRankNum,
  detectRankingPreset,
  formatRankingRuleSummary,
  normalizeRankingCriteria,
  RANKING_CRITERION_META,
  RANKING_PRESETS,
  type RankingCriterion,
  type RankingPresetId,
} from '@/types/v2';

interface RankingConfigEditorProps {
  criteria: RankingCriterion[];
  onChange: (next: RankingCriterion[]) => void;
  enabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  /** Compact inline mode for LeaderboardPanel toolbar */
  compact?: boolean;
  /** Optional save button handler for inline live updates */
  onApply?: (criteria: RankingCriterion[]) => void;
  saving?: boolean;
  /** Optional instant-save when clicking a Quick Preset (used in LeaderboardPanel) */
  onQuickPreset?: (criteria: RankingCriterion[]) => void;
}

function getPresetIcon(id: Exclude<RankingPresetId, 'custom'>) {
  if (id === 'speed_race') return <Flame className="h-3.5 w-3.5 text-amber-500" />;
  if (id === 'mock_exam_first') return <Target className="h-3.5 w-3.5 text-sky-500" />;
  return <Trophy className="h-3.5 w-3.5 text-emerald-500" />;
}

export function RankingConfigEditor({
  criteria,
  onChange,
  enabled,
  onEnabledChange,
  compact = false,
  onApply,
  saving = false,
  onQuickPreset,
}: RankingConfigEditorProps) {
  const active = normalizeRankingCriteria(criteria);
  const currentPreset = detectRankingPreset(active);
  const [customExpanded, setCustomExpanded] = useState(
    !compact || currentPreset === 'custom'
  );

  const inactive = ALL_RANKING_CRITERIA.filter((c) => !active.includes(c));

  const handleSelectPreset = (presetCriteria: RankingCriterion[]) => {
    const next = [...presetCriteria];
    onChange(next);
    if (onQuickPreset) {
      onQuickPreset(next);
    }
  };

  const handleToggleCriterion = (crit: RankingCriterion) => {
    if (active.includes(crit)) {
      // Must keep at least 1 active criterion
      if (active.length <= 1) return;
      onChange(active.filter((c) => c !== crit));
    } else {
      onChange([...active, crit]);
    }
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= active.length) return;
    const next = [...active];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  return (
    <div
      className={`rounded-xl border border-line bg-surface-muted/40 text-xs ${
        compact ? 'space-y-3 p-3.5' : 'space-y-3.5 p-4'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-semibold text-ink">
              Luật xếp hạng Bảng điểm (Tiêu chí động · Đua Top 1)
            </p>
            <p className="text-[11px] text-ink-muted">
              Bật/tắt tự do và sắp xếp thứ tự ưu tiên ①, ②, ③... (chỉ tính các tiêu chí đang bật).
            </p>
          </div>
        </div>
        {typeof enabled === 'boolean' && onEnabledChange && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => onEnabledChange(e.target.checked)}
            />
            <span className="font-medium text-ink">Công khai bảng xếp hạng</span>
          </label>
        )}
      </div>

      {/* Quick Presets (3 built-in + 1 Custom button) */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {RANKING_PRESETS.map((preset) => {
          const isSelected = currentPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={saving}
              onClick={() => handleSelectPreset(preset.criteria)}
              className={`group flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition ${
                isSelected
                  ? 'border-accent-500 bg-accent-50/80 ring-1 ring-accent-500/30 dark:border-accent-500/80 dark:bg-accent-950/40'
                  : 'border-line bg-surface hover:border-accent-300 hover:bg-surface-muted/60'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  {getPresetIcon(preset.id)}
                  <span>{preset.name}</span>
                </span>
                {preset.badge ? (
                  <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                    {preset.badge}
                  </span>
                ) : isSelected ? (
                  <Check className="h-3.5 w-3.5 text-accent-600" />
                ) : null}
              </div>
              <p className="text-[10px] leading-snug text-ink-muted">{preset.description}</p>
              <p className="mt-0.5 font-mono text-[10px] font-medium text-accent-700 dark:text-accent-300">
                {preset.criteria
                  .map((c, idx) => `${circledRankNum(idx)} ${RANKING_CRITERION_META[c].shortLabel}`)
                  .join(' → ')}
              </p>
            </button>
          );
        })}

        {/* Preset 4: Custom */}
        <button
          type="button"
          onClick={() => setCustomExpanded((prev) => !prev)}
          className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition ${
            currentPreset === 'custom' || customExpanded
              ? 'border-violet-500/70 bg-violet-50/60 dark:border-violet-500/60 dark:bg-violet-950/30'
              : 'border-line bg-surface hover:border-violet-300'
          }`}
        >
          <div className="flex w-full items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <SlidersHorizontal className="h-3.5 w-3.5 text-violet-500" />
              <span>Tùy chỉnh tự do</span>
            </span>
            {currentPreset === 'custom' && (
              <span className="rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 dark:text-violet-300">
                Đang dùng
              </span>
            )}
          </div>
          <p className="text-[10px] leading-snug text-ink-muted">
            Tự bật/tắt từng tiêu chí và đổi thứ tự ưu tiên bằng mũi tên Lên/Xuống.
          </p>
          <p className="mt-0.5 text-[10px] font-medium text-violet-600 dark:text-violet-300">
            {customExpanded ? 'Ẩn danh sách chi tiết ▲' : 'Mở tùy chỉnh tiêu chí ▼'}
          </p>
        </button>
      </div>

      {/* Live Rule Summary Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-500/25 bg-accent-500/10 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent-600 dark:text-accent-400" />
          <span className="font-semibold text-ink-secondary">Luật đang chọn:</span>
          <span className="font-bold text-accent-700 dark:text-accent-300">
            {formatRankingRuleSummary(active)}
          </span>
        </div>
        {!active.includes('earliest_submit') && (
          <span className="text-[10px] text-ink-muted">
            (Mặc định nộp sớm hơn xếp trên nếu hòa tất cả)
          </span>
        )}
      </div>

      {/* Reorderable Active Criteria + Inactive Toggle Chips */}
      {customExpanded && (
        <div className="grid gap-3 md:grid-cols-[1.55fr_1fr]">
          {/* Active ordered criteria */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-ink-secondary">
              Tiêu chí ĐANG BẬT ({active.length} tiêu chí · kéo mũi tên để đổi ưu tiên)
            </p>
            {active.map((crit, idx) => {
              const meta = RANKING_CRITERION_META[crit];
              const isPrimary = idx === 0;
              const isOnlyOne = active.length <= 1;
              return (
                <div
                  key={crit}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                    isPrimary
                      ? 'border-accent-400 bg-accent-50/75 dark:border-accent-700 dark:bg-accent-950/40'
                      : 'border-line bg-surface'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                        isPrimary
                          ? 'bg-accent-600 text-white'
                          : 'bg-surface-muted text-ink-secondary'
                      }`}
                    >
                      {circledRankNum(idx)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-ink">{meta.label}</span>
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[9px] text-ink-muted">
                          {meta.directionLabel}
                        </span>
                      </div>
                      <p className="truncate text-[10px] text-ink-muted" title={meta.description}>
                        {meta.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0 || saving}
                      className="rounded border border-line p-1 text-ink-secondary hover:bg-surface-muted disabled:opacity-30"
                      title="Tăng ưu tiên"
                      aria-label={`Tăng ưu tiên ${meta.label}`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === active.length - 1 || saving}
                      className="rounded border border-line p-1 text-ink-secondary hover:bg-surface-muted disabled:opacity-30"
                      title="Giảm ưu tiên"
                      aria-label={`Giảm ưu tiên ${meta.label}`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCriterion(crit)}
                      disabled={isOnlyOne || saving}
                      className="rounded border border-line p-1 text-rose-500 hover:border-rose-300 hover:bg-rose-500/10 disabled:opacity-30"
                      title={
                        isOnlyOne
                          ? 'Phải giữ ít nhất 1 tiêu chí xếp hạng'
                          : `Tắt tiêu chí ${meta.label}`
                      }
                      aria-label={`Tắt ${meta.label}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Inactive criteria that can be toggled on */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-ink-secondary">
              Tiêu chí ĐANG TẮT ({inactive.length}) — bấm để bật thêm
            </p>
            {inactive.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line bg-surface/50 p-3 text-[11px] text-ink-muted">
                Tất cả 6 tiêu chí đã được bật.
              </div>
            ) : (
              <div className="space-y-1.5">
                {inactive.map((crit) => {
                  const meta = RANKING_CRITERION_META[crit];
                  return (
                    <button
                      key={crit}
                      type="button"
                      disabled={saving}
                      onClick={() => handleToggleCriterion(crit)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-dashed border-line bg-surface/60 px-2.5 py-2 text-left opacity-80 transition hover:border-accent-400 hover:bg-surface hover:opacity-100"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-ink-secondary">{meta.label}</span>
                          <span className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[9px] text-ink-muted">
                            {meta.directionLabel}
                          </span>
                        </div>
                        <p className="truncate text-[10px] text-ink-muted">{meta.description}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-accent-500/40 bg-accent-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent-700 dark:text-accent-300">
                        <Plus className="h-3 w-3" /> Bật
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional inline Apply button (for LeaderboardPanel live mode) */}
      {onApply && (
        <div className="flex items-center justify-end gap-2 border-t border-line pt-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => onApply(active)}
            className="btn-primary py-1.5 text-xs"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Lưu & Xếp hạng lại ngay
          </button>
        </div>
      )}
    </div>
  );
}
