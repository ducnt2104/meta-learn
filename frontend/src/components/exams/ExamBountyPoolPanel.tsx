import { useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Coins,
  Gem,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { settleExamBounty } from '@/lib/api';
import {
  refundExamBounty,
  type ExamBountyPoolV6,
  type ExamBountyRewardMode,
} from '@/lib/apiV6ExamAi';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';

interface ExamBountyPoolPanelProps {
  examId?: string;
  value: ExamBountyPoolV6;
  lockedFunded: number;
  lockedFundedMld?: number;
  onChange: (next: ExamBountyPoolV6) => void;
  onSettled?: () => void;
}

export const DEFAULT_EXAM_BOUNTY_POOL: ExamBountyPoolV6 = {
  enabled: false,
  total_funded: 0,
  remaining_balance: 0,
  total_funded_mld: 0,
  remaining_balance_mld: 0,
  status: 'NONE',
  reward_mode: 'top_rank',
  reward_mlc_per_winner: 50,
  reward_mld_per_winner: 0,
  min_score_percent: 80,
  max_winners: 20,
  winners_paid: 0,
  top1_milestone_reward: 0,
  top1_milestone_reward_mld: 0,
  one_time_per_user: true,
  jackpot_splits_pct: [100, 0, 0],
};

const SPLIT_PRESETS: Array<{ label: string; splits: [number, number, number] }> = [
  { label: '100% cho Top 1', splits: [100, 0, 0] },
  { label: '60 / 25 / 15%', splits: [60, 25, 15] },
  { label: '50 / 30 / 20%', splits: [50, 30, 20] },
];

const REWARD_MODE_OPTIONS: Array<{
  id: ExamBountyRewardMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'top_rank',
    label: 'Đua Top 1–2–3',
    desc: 'Chia quỹ chung cuộc cho các hạng cao nhất khi đóng đề',
  },
  {
    id: 'score_threshold',
    label: 'Đạt mốc điểm',
    desc: 'Trao thưởng ngay cho thí sinh đạt từ mốc điểm mục tiêu trở lên',
  },
  {
    id: 'completion',
    label: 'Hoàn thành đề',
    desc: 'Trao thưởng khuyến khích cho những thí sinh đầu tiên hoàn thành bài',
  },
];

export function ExamBountyPoolPanel({
  examId,
  value,
  lockedFunded,
  lockedFundedMld = 0,
  onChange,
  onSettled,
}: ExamBountyPoolPanelProps) {
  const { wallet, syncNow } = useEconomy();
  const toast = useToast();
  const [settling, setSettling] = useState(false);
  const [refunding, setRefunding] = useState(false);

  const rewardMode: ExamBountyRewardMode =
    value.reward_mode === 'completion' || value.reward_mode === 'score_threshold'
      ? value.reward_mode
      : 'top_rank';
  const isSettled =
    value.status === 'SETTLED' || value.status === 'SETTLING' || value.status === 'REFUNDED';
  const hasLockedEscrow = lockedFunded > 0 || lockedFundedMld > 0;

  const totalMlc = Math.max(0, Math.floor(Number(value.total_funded || 0)));
  const totalMld = Math.max(0, Math.floor(Number(value.total_funded_mld || 0)));
  const remMlc = Math.max(0, Math.floor(Number(value.remaining_balance || 0)));
  const remMld = Math.max(0, Math.floor(Number(value.remaining_balance_mld || 0)));

  const additionalMlcNeeded = Math.max(0, totalMlc - lockedFunded);
  const additionalMldNeeded = Math.max(0, totalMld - lockedFundedMld);

  const walletMlc = Math.max(0, Number(wallet.balance || 0));
  const walletMld = Math.max(0, Number(wallet.mld_balance || 0));

  const insufficientMlc = value.enabled && additionalMlcNeeded > walletMlc;
  const insufficientMld = value.enabled && additionalMldNeeded > walletMld;
  const splitSum =
    (value.jackpot_splits_pct[0] || 0) +
    (value.jackpot_splits_pct[1] || 0) +
    (value.jackpot_splits_pct[2] || 0);

  const updatePerWinnerConfig = (patch: Partial<ExamBountyPoolV6>) => {
    const next = { ...value, ...patch };
    const mode = next.reward_mode || 'top_rank';
    if (mode === 'completion' || mode === 'score_threshold') {
      const winners = Math.max(1, Math.floor(Number(next.max_winners || 1)));
      const perMlc = Math.max(0, Math.floor(Number(next.reward_mlc_per_winner || 0)));
      const perMld = Math.max(0, Math.floor(Number(next.reward_mld_per_winner || 0)));
      next.max_winners = winners;
      next.reward_mlc_per_winner = perMlc;
      next.reward_mld_per_winner = perMld;
      next.total_funded = Math.max(lockedFunded, perMlc * winners);
      next.total_funded_mld = Math.max(lockedFundedMld, perMld * winners);
    }
    onChange(next);
  };

  const updateSplit = (idx: 0 | 1 | 2, raw: number) => {
    const next: [number, number, number] = [...value.jackpot_splits_pct] as [
      number,
      number,
      number,
    ];
    next[idx] = Math.max(0, Math.min(100, Math.round(raw || 0)));
    onChange({ ...value, jackpot_splits_pct: next });
  };

  const handleSettleNow = async () => {
    if (!examId) return;
    setSettling(true);
    try {
      const res = await settleExamBounty(examId, true);
      await syncNow();
      if (res.already_settled) {
        toast.info('Quỹ thưởng đề thi này đã được quyết toán trước đó.');
      } else if (res.refunded_to_creator_mlc > 0) {
        toast.success(
          `Đã đóng đề và hoàn trả ${res.refunded_to_creator_mlc.toLocaleString('vi-VN')} MLC về ví của bạn.`
        );
      } else {
        toast.success(
          `Đã đóng đề & giải ngân ${res.total_disbursed_mlc.toLocaleString('vi-VN')} MLC cho Top xuất sắc nhất!`
        );
      }
      onChange({
        ...value,
        status: 'SETTLED',
        remaining_balance: 0,
        remaining_balance_mld: 0,
        settlement_summary: res.payouts,
      });
      onSettled?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể chốt thưởng lúc này.');
    } finally {
      setSettling(false);
    }
  };

  const handleRefundRemaining = async () => {
    if (!examId) return;
    setRefunding(true);
    try {
      const res = await refundExamBounty(examId);
      await syncNow();
      const parts: string[] = [];
      if (res.refunded_mlc > 0) parts.push(`${res.refunded_mlc.toLocaleString('vi-VN')} MLC`);
      if (res.refunded_mld > 0) parts.push(`${res.refunded_mld.toLocaleString('vi-VN')} MLD`);
      toast.success(
        parts.length > 0
          ? `Đã thu hồi quỹ dư thành công: +${parts.join(' và ')} đã hoàn về ví của bạn!`
          : 'Quỹ dư đã được hoàn tất về ví của bạn.'
      );
      onChange({
        ...value,
        ...(res.bounty_pool || {}),
        status: res.bounty_pool?.status || 'REFUNDED',
        remaining_balance: 0,
        remaining_balance_mld: 0,
      });
      onSettled?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thu hồi quỹ dư lúc này.');
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-400/45 bg-amber-50/40 p-4 text-xs dark:border-amber-800/60 dark:bg-amber-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-semibold text-ink">
          <Coins className="h-4 w-4 text-amber-500" />
          <span>Quỹ thưởng MLC & Kim cương MLD (Tùy chọn)</span>
          {value.status === 'ACTIVE' && (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              Đang hoạt động · Còn {remMlc.toLocaleString('vi-VN')} MLC
              {remMld > 0 ? ` + ${remMld.toLocaleString('vi-VN')} MLD` : ''}
            </span>
          )}
          {value.status === 'SETTLED' && (
            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-ink-muted">
              Đã quyết toán
            </span>
          )}
          {value.status === 'REFUNDED' && (
            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
              Đã thu hồi quỹ dư
            </span>
          )}
        </div>

        {!isSettled && (
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-ink">
            <input
              type="checkbox"
              checked={value.enabled}
              disabled={hasLockedEscrow}
              onChange={(e) => {
                const enabled = e.target.checked;
                onChange({
                  ...value,
                  enabled,
                  total_funded: enabled
                    ? Math.max(lockedFunded, value.total_funded || 500)
                    : lockedFunded,
                  total_funded_mld: enabled
                    ? Math.max(lockedFundedMld, value.total_funded_mld || 0)
                    : lockedFundedMld,
                });
              }}
              className="h-4 w-4 accent-amber-500"
            />
            <span>{hasLockedEscrow ? 'Đã khóa quỹ thưởng' : 'Bật Quỹ thưởng cho đề thi'}</span>
          </label>
        )}
      </div>

      {/* Live Teacher Dual-Currency Wallet Balance Strip */}
      <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300/40 bg-surface/80 px-3 py-2 text-[11px] dark:border-amber-800/40">
        <span className="text-ink-muted">Số dư ví hiện tại của bạn:</span>
        <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600 dark:text-amber-400">
          <Coins className="h-3.5 w-3.5" /> {walletMlc.toLocaleString('vi-VN')} MLC
        </span>
        <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-600 dark:text-sky-400">
          <Gem className="h-3.5 w-3.5" /> {walletMld.toLocaleString('vi-VN')} MLD
        </span>
      </div>

      {(value.enabled || hasLockedEscrow) && (
        <div className="mt-3.5 space-y-3.5 border-t border-amber-300/40 pt-3.5 dark:border-amber-800/40">
          {/* Reward Distribution Mode Selector */}
          <div className="space-y-1.5">
            <label className="block font-semibold text-ink">Hình thức trao thưởng</label>
            <div className="grid gap-2 sm:grid-cols-3">
              {REWARD_MODE_OPTIONS.map((m) => {
                const active = rewardMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isSettled || hasLockedEscrow}
                    onClick={() => updatePerWinnerConfig({ reward_mode: m.id })}
                    className={`rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/15 text-ink'
                        : 'border-line bg-surface text-ink-secondary hover:border-amber-400/60'
                    }`}
                  >
                    <p className="font-bold text-ink">{m.label}</p>
                    <p className="mt-0.5 text-[10px] leading-snug text-ink-muted">{m.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode-specific configuration */}
          {rewardMode === 'top_rank' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 font-semibold text-ink">
                    <Coins className="h-3.5 w-3.5 text-amber-500" /> Tổng quỹ MLC nạp
                  </label>
                  <input
                    type="number"
                    min={lockedFunded}
                    step={50}
                    disabled={isSettled}
                    className={`input py-1.5 font-mono text-xs ${
                      insufficientMlc ? 'border-rose-500' : ''
                    }`}
                    value={totalMlc}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        total_funded: Math.max(lockedFunded, Math.floor(Number(e.target.value) || 0)),
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-semibold text-ink">
                    <Gem className="h-3.5 w-3.5 text-sky-500" /> Tổng quỹ Kim cương MLD nạp
                  </label>
                  <input
                    type="number"
                    min={lockedFundedMld}
                    step={1}
                    disabled={isSettled}
                    className={`input py-1.5 font-mono text-xs ${
                      insufficientMld ? 'border-rose-500' : ''
                    }`}
                    value={totalMld}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        total_funded_mld: Math.max(
                          lockedFundedMld,
                          Math.floor(Number(e.target.value) || 0)
                        ),
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-ink">
                    Thưởng mốc chạm Top 1 tức thì (MLC)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={totalMlc}
                    step={10}
                    disabled={isSettled}
                    className="input py-1.5 font-mono text-xs"
                    value={value.top1_milestone_reward || 0}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        top1_milestone_reward: Math.max(
                          0,
                          Math.min(totalMlc, Math.floor(Number(e.target.value) || 0))
                        ),
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-ink">
                    Thưởng mốc chạm Top 1 tức thì (MLD)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={totalMld}
                    step={1}
                    disabled={isSettled}
                    className="input py-1.5 font-mono text-xs"
                    value={value.top1_milestone_reward_mld || 0}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        top1_milestone_reward_mld: Math.max(
                          0,
                          Math.min(totalMld, Math.floor(Number(e.target.value) || 0))
                        ),
                      })
                    }
                  />
                </div>
              </div>

              {/* Final Jackpot Splits */}
              <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-ink">
                    <Trophy className="h-3.5 w-3.5 text-amber-500" />
                    Tỷ lệ chia thưởng Chung cuộc Top 1 / 2 / 3 (%)
                  </span>
                  {!isSettled && (
                    <div className="flex flex-wrap gap-1">
                      {SPLIT_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => onChange({ ...value, jackpot_splits_pct: p.splits })}
                          className="rounded-md border border-line bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-secondary hover:border-amber-500 hover:text-ink"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['Top 1 (%)', 'Top 2 (%)', 'Top 3 (%)'] as const).map((lbl, idx) => (
                    <div key={lbl}>
                      <label className="mb-0.5 block text-[11px] text-ink-muted">{lbl}</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={isSettled}
                        className="input py-1 font-mono text-xs"
                        value={value.jackpot_splits_pct[idx as 0 | 1 | 2]}
                        onChange={(e) => updateSplit(idx as 0 | 1 | 2, Number(e.target.value))}
                      />
                    </div>
                  ))}
                </div>
                {splitSum !== 100 && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    Tổng tỷ lệ hiện là {splitSum}% — phải đúng bằng 100%.
                  </p>
                )}
              </div>
            </>
          ) : (
            /* Completion / Score Threshold Dual-Currency Per-Winner Config */
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 font-semibold text-ink">
                  <Coins className="h-3.5 w-3.5 text-amber-500" /> Thưởng mỗi suất (MLC)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10}
                  disabled={isSettled}
                  className="input py-1.5 font-mono text-xs"
                  value={value.reward_mlc_per_winner ?? 0}
                  onChange={(e) =>
                    updatePerWinnerConfig({
                      reward_mlc_per_winner: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-semibold text-ink">
                  <Gem className="h-3.5 w-3.5 text-sky-500" /> Thưởng mỗi suất (MLD)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={isSettled}
                  className="input py-1.5 font-mono text-xs"
                  value={value.reward_mld_per_winner ?? 0}
                  onChange={(e) =>
                    updatePerWinnerConfig({
                      reward_mld_per_winner: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                    })
                  }
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 font-semibold text-ink">
                  <Users className="h-3.5 w-3.5 text-accent-600" /> Số suất tối đa
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  step={1}
                  disabled={isSettled}
                  className="input py-1.5 font-mono text-xs"
                  value={value.max_winners ?? 20}
                  onChange={(e) =>
                    updatePerWinnerConfig({
                      max_winners: Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 1))),
                    })
                  }
                />
                {Boolean(value.winners_paid && value.winners_paid > 0) && (
                  <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                    Đã trao {value.winners_paid}/{value.max_winners || 0} suất thưởng.
                  </p>
                )}
              </div>
              {rewardMode === 'score_threshold' && (
                <div>
                  <label className="mb-1 flex items-center gap-1 font-semibold text-ink">
                    <Target className="h-3.5 w-3.5 text-emerald-600" /> Mốc điểm đạt thưởng (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    step={5}
                    disabled={isSettled}
                    className="input py-1.5 font-mono text-xs"
                    value={value.min_score_percent ?? 80}
                    onChange={(e) =>
                      updatePerWinnerConfig({
                        min_score_percent: Math.max(10, Math.min(100, Number(e.target.value) || 80)),
                      })
                    }
                  />
                  <p className="mt-1 text-[10px] text-ink-muted">
                    Tương đương từ {((value.min_score_percent ?? 80) / 10).toFixed(1)} / 10 điểm trở lên.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Clear Pre-Save Deduction Summary */}
          {!isSettled && (
            <div
              className={`space-y-1.5 rounded-xl border p-3 ${
                insufficientMlc || insufficientMld
                  ? 'border-rose-500/50 bg-rose-500/10'
                  : 'border-emerald-500/35 bg-surface'
              }`}
            >
              <p className="flex items-center gap-1.5 font-semibold text-ink">
                {insufficientMlc || insufficientMld ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                )}
                Tóm tắt khấu trừ ký quỹ trước khi lưu đề
              </p>
              <div className="grid gap-1 text-[11px] sm:grid-cols-3">
                <div>
                  <span className="text-ink-muted">Tổng quỹ đề thi: </span>
                  <strong className="font-mono text-ink">
                    {totalMlc.toLocaleString('vi-VN')} MLC
                    {totalMld > 0 ? ` + ${totalMld.toLocaleString('vi-VN')} MLD` : ''}
                  </strong>
                </div>
                <div>
                  <span className="text-ink-muted">Sẽ trừ thêm từ ví: </span>
                  <strong className="font-mono text-amber-700 dark:text-amber-300">
                    -{additionalMlcNeeded.toLocaleString('vi-VN')} MLC
                    {additionalMldNeeded > 0
                      ? ` · -${additionalMldNeeded.toLocaleString('vi-VN')} MLD`
                      : ''}
                  </strong>
                </div>
                <div>
                  <span className="text-ink-muted">Số dư còn lại sau lưu: </span>
                  <strong
                    className={`font-mono ${
                      insufficientMlc || insufficientMld
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {(walletMlc - additionalMlcNeeded).toLocaleString('vi-VN')} MLC ·{' '}
                    {(walletMld - additionalMldNeeded).toLocaleString('vi-VN')} MLD
                  </strong>
                </div>
              </div>
              {hasLockedEscrow && (
                <p className="flex items-center gap-1 text-[10px] text-ink-muted">
                  <Lock className="h-3 w-3" /> Đã ký quỹ sẵn {lockedFunded.toLocaleString('vi-VN')} MLC
                  {lockedFundedMld > 0 ? ` + ${lockedFundedMld.toLocaleString('vi-VN')} MLD` : ''} (bạn chỉ có thể nạp thêm hoặc bấm &ldquo;Thu hồi quỹ dư&rdquo;).
                </p>
              )}
              {(insufficientMlc || insufficientMld) && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  Số dư ví chưa đủ cho mức quỹ thưởng này — hãy giảm mức thưởng hoặc nạp thêm trước khi lưu.
                </p>
              )}
            </div>
          )}

          {/* Active Exam Escrow Actions: Refund Remaining Pool + Settle Top Rank */}
          {examId && value.status === 'ACTIVE' && (remMlc > 0 || remMld > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-amber-400/50 bg-amber-500/10 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">Quản lý quỹ đang mở</p>
                <p className="text-[11px] text-ink-muted">
                  Quỹ còn dư{' '}
                  <strong className="font-mono text-ink">
                    {remMlc.toLocaleString('vi-VN')} MLC
                    {remMld > 0 ? ` + ${remMld.toLocaleString('vi-VN')} MLD` : ''}
                  </strong>
                  . Bạn có thể thu hồi toàn bộ phần chưa trao về ví hoặc đóng đề chốt thưởng Top.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={refunding || settling}
                  onClick={() => void handleRefundRemaining()}
                  className="btn-secondary min-h-[34px] px-3 text-xs font-semibold"
                >
                  {refunding ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5 text-sky-600" />
                  )}
                  Thu hồi quỹ dư
                </button>
                {rewardMode === 'top_rank' && (
                  <button
                    type="button"
                    disabled={settling || refunding}
                    onClick={() => void handleSettleNow()}
                    className="btn-accent min-h-[34px] px-3 text-xs"
                  >
                    {settling ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Award className="h-3.5 w-3.5" />
                    )}
                    Đóng đề & Chốt thưởng
                  </button>
                )}
              </div>
            </div>
          )}

          {value.settlement_summary && value.settlement_summary.length > 0 && (
            <div className="space-y-1 rounded-lg border border-line bg-surface p-3">
              <p className="flex items-center gap-1 font-semibold text-ink">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Lịch sử chi thưởng quỹ
              </p>
              {value.settlement_summary.map((rec) => (
                <div
                  key={rec.idempotency_key}
                  className="flex items-center justify-between border-t border-line/60 pt-1 text-[11px]"
                >
                  <span className="text-ink-secondary">
                    {rec.rank > 0 ? `Hạng #${rec.rank}` : 'Hoàn quỹ'} ·{' '}
                    <strong className="text-ink">{rec.display_name}</strong>
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {rec.amount_mlc > 0 ? `+${rec.amount_mlc.toLocaleString('vi-VN')} MLC` : ''}
                    {rec.amount_mld && rec.amount_mld > 0
                      ? `${rec.amount_mlc > 0 ? ' · ' : ''}+${rec.amount_mld.toLocaleString('vi-VN')} MLD`
                      : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
