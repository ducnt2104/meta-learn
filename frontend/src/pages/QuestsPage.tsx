import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  Gem,
  Gift,
  Lock,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Star,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { MotivationLoopCard } from '@/components/MotivationLoopCard';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { playSfx, type SfxEventName } from '@/effects/soundEngine';
import { claimAllQuests, claimQuest, claimQuestMilestone, getQuests } from '@/lib/api';
import {
  getMyAchievements,
  type AchievementItemV6,
} from '@/lib/apiV6Admin';
import {
  activateStudyPassPremiumV7,
  claimStudyPassV7,
  fetchStudyPassV7,
  type StudyPassResponseV7,
  type StudyPassTierV7,
} from '@/lib/apiV7ShopSocial';
import { resolveMonthlyPassTheme } from '@/catalog/v7CatalogData';
import { realtimeWs } from '@/lib/ws';
import type { QuestItem, QuestMilestoneChest, QuestsResponse } from '@/types';

type QuestTab = 'daily' | 'weekly' | 'study_pass' | 'achievements';

function getNextGmt7ResetMs(mode: 'daily' | 'weekly'): number {
  const offset = 7 * 3600 * 1000;
  const nowShifted = new Date(Date.now() + offset);
  const y = nowShifted.getUTCFullYear();
  const m = nowShifted.getUTCMonth();
  const d = nowShifted.getUTCDate();
  if (mode === 'daily') {
    return Date.UTC(y, m, d + 1, 0, 0, 0) - offset;
  }
  const dayOfWeek = nowShifted.getUTCDay(); // 0=Sun, 1=Mon
  const daysUntilMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
  return Date.UTC(y, m, d + daysUntilMonday, 0, 0, 0) - offset;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diff / 86400);
  const hrs = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0 ? `${days}n ${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

const DEFAULT_MILESTONES: QuestMilestoneChest[] = [
  { percent: 25, reward_mlc: 25, unlocked: false, claimed: false },
  { percent: 50, reward_mlc: 40, unlocked: false, claimed: false },
  { percent: 75, reward_mlc: 60, unlocked: false, claimed: false },
  { percent: 100, reward_mlc: 100, unlocked: false, claimed: false },
];

type AchievementBranch = 'all' | 'study' | 'exam' | 'collection' | 'social' | 'event';

const ACHIEVEMENT_BRANCHES: ReadonlyArray<{ id: AchievementBranch; label: string }> = [
  { id: 'all', label: 'Tất cả (5 nhánh)' },
  { id: 'study', label: 'Học tập' },
  { id: 'exam', label: 'Thi cử' },
  { id: 'collection', label: 'Sưu tầm' },
  { id: 'social', label: 'Xã hội' },
  { id: 'event', label: 'Sự kiện' },
];

const ACHIEVEMENT_CATEGORY_LABELS: Record<string, string> = {
  study: 'Học tập',
  streak: 'Học tập · Chuỗi ngày',
  focus: 'Học tập · Tập trung',
  exam: 'Thi cử',
  collection: 'Sưu tầm',
  shop: 'Sưu tầm Cửa hàng',
  social: 'Xã hội',
  event: 'Sự kiện',
};

function mapAchievementToBranch(cat?: string): AchievementBranch {
  const c = (cat || '').toLowerCase();
  if (c === 'exam' || c.includes('thi')) return 'exam';
  if (c === 'shop' || c === 'collection' || c.includes('collect')) return 'collection';
  if (c === 'social' || c.includes('friend') || c.includes('affinity')) return 'social';
  if (c === 'event' || c.includes('boss') || c.includes('raid')) return 'event';
  return 'study';
}

export function QuestsPage() {
  const { wallet, refreshWallet, triggerTaskCelebration, applyWalletReconciliation } = useEconomy();
  const toast = useToast();

  const [tab, setTab] = useState<QuestTab>('daily');
  const [achBranch, setAchBranch] = useState<AchievementBranch>('all');
  const [data, setData] = useState<QuestsResponse | null>(null);
  const [studyPass, setStudyPass] = useState<StudyPassResponseV7 | null>(null);
  const [achievements, setAchievements] = useState<AchievementItemV6[]>([]);
  const [achSummary, setAchSummary] = useState<{
    unlocked_count: number;
    total_count: number;
    total_mlc_earned: number;
    total_mld_earned: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimingAll, setClaimingAll] = useState(false);
  const [claimingChest, setClaimingChest] = useState<number | null>(null);
  const [claimingTierKey, setClaimingTierKey] = useState<string | null>(null);
  const [activatingPremium, setActivatingPremium] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadAll = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const [qRes, spRes, achRes] = await Promise.allSettled([
          getQuests(),
          fetchStudyPassV7(),
          getMyAchievements(),
        ]);
        if (qRes.status === 'fulfilled') {
          setData(qRes.value);
        } else if (!quiet) {
          toast.error('Không tải được bảng Nhiệm vụ lúc này.');
        }

        if (spRes.status === 'fulfilled') {
          setStudyPass(spRes.value);
        }

        if (achRes.status === 'fulfilled') {
          setAchievements(achRes.value.items || []);
          setAchSummary(achRes.value.summary || null);
          if (Array.isArray(achRes.value.newly_unlocked) && achRes.value.newly_unlocked.length > 0) {
            void refreshWallet();
            triggerTaskCelebration();
            playSfx('level_up' as SfxEventName);
            for (const unlocked of achRes.value.newly_unlocked) {
              toast.success(
                `Mở khóa Thành tích "${unlocked.title}"! Nhận +${unlocked.reward_mlc} MLC${
                  unlocked.reward_mld > 0 ? ` & +${unlocked.reward_mld} MLD` : ''
                }${unlocked.reward_item_name ? ` · ${unlocked.reward_item_name}` : ''}!`
              );
            }
          }
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [refreshWallet, toast, triggerTaskCelebration]
  );

  useEffect(() => {
    void loadAll(false);
    const unsubQuest = realtimeWs.on('quest:updated', () => {
      void loadAll(true);
    });
    const unsubAch = realtimeWs.on('achievement:unlocked' as never, () => {
      void loadAll(true);
    });
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      unsubQuest();
      unsubAch();
      window.clearInterval(tick);
    };
  }, [loadAll]);

  const dailyList = data?.daily || [];
  const weeklyList = data?.weekly || [];
  const milestones = data?.milestones?.length ? data.milestones : DEFAULT_MILESTONES;

  const dailyPct = useMemo(() => {
    if (typeof data?.daily_progress_percent === 'number') return data.daily_progress_percent;
    if (dailyList.length === 0) return 0;
    const done = dailyList.filter((q) => q.completed || q.progress >= q.target).length;
    return Math.round((done / dailyList.length) * 100);
  }, [data?.daily_progress_percent, dailyList]);

  const claimableCount = useMemo(() => {
    const all = [...dailyList, ...weeklyList];
    return all.filter((q) => !q.claimed && (q.completed || q.progress >= q.target)).length;
  }, [dailyList, weeklyList]);

  const handleClaimQuest = async (q: QuestItem) => {
    if (claimingId || q.claimed) return;
    setClaimingId(q.id);
    try {
      const res = await claimQuest(q.id);
      void refreshWallet();
      triggerTaskCelebration();
      playSfx('gift_open' as SfxEventName);
      toast.success(`Đã nhận +${res.awarded_mlc ?? q.reward_mlc} MLC từ "${q.title}"!`);
      await loadAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể nhận thưởng nhiệm vụ này.');
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimAll = async () => {
    if (claimingAll || claimableCount === 0) return;
    setClaimingAll(true);
    try {
      const res = await claimAllQuests();
      void refreshWallet();
      triggerTaskCelebration();
      playSfx('gift_open' as SfxEventName);
      toast.success(
        `Đã nhận toàn bộ thưởng (+${(res.total_mlc ?? 0).toLocaleString('vi-VN')} MLC)!`
      );
      await loadAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể nhận tất cả lúc này.');
    } finally {
      setClaimingAll(false);
    }
  };

  const handleClaimMilestone = async (chest: QuestMilestoneChest) => {
    if (claimingChest !== null || chest.claimed || !chest.unlocked) return;
    setClaimingChest(chest.percent);
    try {
      const res = await claimQuestMilestone(chest.percent);
      void refreshWallet();
      triggerTaskCelebration();
      playSfx('gift_open' as SfxEventName);
      toast.success(
        `Mở rương mốc ${chest.percent}% thành công (+${res.awarded_mlc ?? chest.reward_mlc} MLC)!`
      );
      await loadAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể mở rương mốc này.');
    } finally {
      setClaimingChest(null);
    }
  };

  const handleClaimStudyPassTier = async (
    tierItem: StudyPassTierV7,
    track: 'free' | 'premium' = 'free'
  ) => {
    const key = `${tierItem.tier}:${track}`;
    if (claimingTierKey !== null) return;
    if (track === 'free' && !tierItem.claimable) return;
    if (track === 'premium' && (!studyPass?.is_premium || !tierItem.unlocked || tierItem.premium_claimed)) return;

    setClaimingTierKey(key);
    try {
      const res = await claimStudyPassV7(tierItem.tier, track);
      applyWalletReconciliation(res);
      void refreshWallet();
      triggerTaskCelebration();
      playSfx(tierItem.highlight || track === 'premium' ? ('level_up' as SfxEventName) : ('gift_open' as SfxEventName));
      toast.success(
        `Nhận quà Study Pass ${track === 'premium' ? 'Cao Cấp' : 'Miễn Phí'} Cấp ${tierItem.tier}${
          res.awarded_mlc ? ` (+${res.awarded_mlc} MLC)` : ''
        }${res.awarded_mld ? ` (+${res.awarded_mld} MLD)` : ''}${
          res.reward_item_name ? ` · ${res.reward_item_name}` : ''
        }!`
      );
      await loadAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể nhận mốc Study Pass này.');
    } finally {
      setClaimingTierKey(null);
    }
  };

  const handleActivatePremiumPass = async () => {
    if (activatingPremium || studyPass?.is_premium) return;
    const priceMld = studyPass?.premium_price_mld ?? 280;
    const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
    if (userMld < priceMld) {
      toast.warning(`Bạn cần ${priceMld} MLD (hiện có ${userMld} MLD) để kích hoạt Gói Cao Cấp tháng này.`);
      return;
    }
    setActivatingPremium(true);
    try {
      const res = await activateStudyPassPremiumV7();
      applyWalletReconciliation(res);
      void refreshWallet();
      triggerTaskCelebration();
      playSfx('level_up' as SfxEventName);
      toast.success(
        res.message || 'Kích hoạt Study Pass Gói Cao Cấp thành công! Toàn bộ lộ trình Cao Cấp đã mở khóa.'
      );
      await loadAll(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể kích hoạt Gói Cao Cấp lúc này.');
    } finally {
      setActivatingPremium(false);
    }
  };

  const monthlyTheme = useMemo(
    () => resolveMonthlyPassTheme(studyPass?.month_key),
    [studyPass?.month_key]
  );
  const currentMonthKey =
    studyPass?.month_key ||
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const passClaimableBadge = useMemo(
    () =>
      (studyPass?.tiers || []).reduce(
        (acc, t) =>
          acc +
          (t.claimable ? 1 : 0) +
          (studyPass?.is_premium && t.unlocked && !t.premium_claimed ? 1 : 0),
        0
      ),
    [studyPass]
  );
  const filteredAchievements = useMemo(
    () =>
      achBranch === 'all'
        ? achievements
        : achievements.filter((a) => mapAchievementToBranch(a.category) === achBranch),
    [achievements, achBranch]
  );

  const dailyResetTarget = data?.daily_reset_at_ms || getNextGmt7ResetMs('daily');
  const weeklyResetTarget = data?.weekly_reset_at_ms || getNextGmt7ResetMs('weekly');

  const activeQuestList = tab === 'daily' ? dailyList : weeklyList;
  const passProgressPct = studyPass
    ? Math.min(100, Math.round((studyPass.total_xp / Math.max(1, studyPass.max_xp)) * 100))
    : 0;

  return (
    <Layout>
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <Target className="h-6 w-6 text-accent-600" />
              Nhiệm vụ, Study Pass & Thành tích
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Hoàn thành mục tiêu học tập hằng ngày, mở rương mốc điểm, chinh phục 10 cấp Study Pass và mở khóa Thành tích tự động.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={claimingAll || claimableCount === 0}
              onClick={() => void handleClaimAll()}
              className="btn-accent text-xs"
              title="Nhận toàn bộ nhiệm vụ đã hoàn thành — phần thưởng MLC & EXP tự động cộng thêm % từ Thú cưng học tập đang trang bị"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {claimingAll ? 'Đang nhận...' : `Nhận tất cả (${claimableCount})`}
            </button>
            <button
              type="button"
              onClick={() => void loadAll(false)}
              className="btn-secondary min-h-[36px] px-2.5 text-xs"
              aria-label="Làm mới nhiệm vụ"
              title="Đồng bộ tiến độ mới nhất"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Compact Unified Motivation Loop */}
        <MotivationLoopCard compact />

        {/* Daily Progress & 4 Milestone Chests (25 / 50 / 75 / 100%) */}
        <section className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-ink">
                Tiến độ nhiệm vụ ngày: <span className="font-mono text-accent-600">{dailyPct}%</span>
              </h2>
              <p className="text-xs text-ink-muted">
                Đạt mốc 25%, 50%, 75% và 100% để mở rương thưởng thêm mỗi ngày (mốc 100% thưởng thêm +2 Kim Cương Tri Thức MLD).
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-muted/60 px-2.5 py-1 font-mono text-ink-secondary"
                title="Nhiệm vụ hằng ngày tự động làm mới vào 00:00 (GMT+7)"
              >
                <Clock className="h-3.5 w-3.5 text-accent-600" />
                Làm mới ngày: {formatCountdown(dailyResetTarget, nowMs)}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-muted/60 px-2.5 py-1 font-mono text-ink-secondary"
                title="Nhiệm vụ hằng tuần tự động làm mới vào 00:00 Thứ Hai (GMT+7)"
              >
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                Làm mới tuần: {formatCountdown(weeklyResetTarget, nowMs)}
              </span>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-500 to-amber-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, dailyPct))}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {milestones.map((chest) => {
              const unlocked = chest.unlocked || dailyPct >= chest.percent;
              const canClaim = unlocked && !chest.claimed;
              return (
                <button
                  key={chest.percent}
                  type="button"
                  disabled={!canClaim || claimingChest === chest.percent}
                  onClick={() => void handleClaimMilestone(chest)}
                  title={
                    chest.claimed
                      ? `Bạn đã mở Rương mốc ${chest.percent}% hôm nay`
                      : canClaim
                      ? `Bấm để mở Rương mốc ${chest.percent}% (+${chest.reward_mlc} MLC + % Thú cưng)`
                      : `Hoàn thành ${chest.percent}% nhiệm vụ ngày để mở khóa Rương +${chest.reward_mlc} MLC`
                  }
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition-all ${
                    chest.claimed
                      ? 'border-emerald-300/60 bg-emerald-50/45 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/25 dark:text-emerald-300'
                      : canClaim
                      ? 'border-amber-400 bg-amber-50/75 text-amber-900 shadow-sm hover:scale-[1.02] dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-200'
                      : 'border-line bg-surface-muted/40 text-ink-muted'
                  }`}
                >
                  <Gift
                    className={`h-6 w-6 ${
                      canClaim
                        ? 'animate-bounce text-amber-500'
                        : chest.claimed
                        ? 'text-emerald-600'
                        : 'opacity-50'
                    }`}
                  />
                  <span className="font-mono text-xs font-bold">Mốc {chest.percent}%</span>
                  <span className="font-mono text-[11px] font-semibold">
                    {chest.claimed
                      ? 'Đã mở'
                      : canClaim
                      ? chest.percent >= 100
                        ? `Mở +${chest.reward_mlc} MLC · +2 MLD`
                        : `Mở +${chest.reward_mlc} MLC`
                      : chest.percent >= 100
                      ? `+${chest.reward_mlc} MLC · +2 MLD`
                      : `+${chest.reward_mlc} MLC`}
                  </span>
                  {chest.percent >= 100 && !chest.claimed && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-600 dark:text-cyan-300">
                      <Gem className="h-2.5 w-2.5" /> Thưởng MLD
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 4 Tabs: Hằng ngày, Hằng tuần, Study Pass (10 cấp), Thành tích */}
        <div className="flex flex-wrap gap-1.5 border-b border-line pb-2">
          {(
            [
              { id: 'daily', label: `Hằng ngày (${dailyList.length})`, icon: Sparkles, badge: 0 },
              { id: 'weekly', label: `Hằng tuần (${weeklyList.length})`, icon: Trophy, badge: 0 },
              {
                id: 'study_pass',
                label: `Study Pass (${studyPass?.current_tier ?? 0}/${studyPass?.max_tier ?? 10})`,
                icon: Crown,
                badge: passClaimableBadge,
              },
              {
                id: 'achievements',
                label: `Thành tích (${achSummary?.unlocked_count ?? 0}/${achSummary?.total_count ?? achievements.length})`,
                icon: Award,
                badge: 0,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'bg-surface-muted/60 text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {t.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      tab === t.id ? 'bg-white text-accent-700' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card h-20 animate-pulse bg-surface-muted/60" />
            ))}
          </div>
        ) : tab === 'study_pass' ? (
          <section className="space-y-4">
            {/* Monthly Study Pass v7 Hero Card (Auto-Rotating YYYY-MM Theme + 280 MLD Premium Activation) */}
            <div
              className="relative overflow-hidden rounded-2xl border border-amber-400/40 p-5 text-white shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${monthlyTheme.colors[0]}, #0f172a 55%, ${monthlyTheme.colors[1]})`,
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                      <Crown className="h-3.5 w-3.5" /> Tháng {currentMonthKey} ·{' '}
                      {studyPass?.season_name || monthlyTheme.name}
                    </span>
                    {studyPass?.is_premium && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/25 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-200">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Đã kích hoạt Gói Cao Cấp
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-xl font-extrabold">
                    Study Pass Tháng — Cấp {studyPass?.current_tier ?? 0} / {studyPass?.max_tier ?? 10}
                  </h2>
                  <p className="mt-1 text-xs text-slate-200/90">
                    {studyPass?.theme_subtitle || monthlyTheme.subtitle} · Quà độc quyền tháng:{' '}
                    <strong className="text-amber-300">{monthlyTheme.exclusiveItemName}</strong>
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
                    <p className="text-[11px] text-amber-200">Tổng điểm Study Pass</p>
                    <p className="font-mono text-lg font-extrabold tabular-nums">
                      {(studyPass?.total_xp ?? 0).toLocaleString('vi-VN')} / {(studyPass?.max_xp ?? 3500).toLocaleString('vi-VN')} XP
                    </p>
                  </div>

                  {!studyPass?.is_premium && (
                    <button
                      type="button"
                      disabled={activatingPremium}
                      onClick={() => void handleActivatePremiumPass()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-sky-300 px-4 text-xs font-extrabold text-slate-950 shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-50"
                    >
                      <Gem className="h-4 w-4" />
                      {activatingPremium
                        ? 'Đang kích hoạt...'
                        : `Kích hoạt Gói Cao Cấp (${studyPass?.premium_price_mld ?? 280} MLD)`}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-all duration-500"
                  style={{ width: `${passProgressPct}%` }}
                />
              </div>

              {studyPass?.sources && (
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-200">
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    Pomodoro hoàn thành: <strong className="font-mono">{studyPass.sources.pomodoro_completed}</strong> (+40 XP/phiên)
                  </span>
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    Đề thi đã nộp: <strong className="font-mono">{studyPass.sources.exams_submitted}</strong> (+60 XP/đề)
                  </span>
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    Chuỗi ngày học: <strong className="font-mono">{studyPass.sources.daily_streak}</strong> ngày (+25 XP/ngày)
                  </span>
                </div>
              )}
            </div>

            {/* Dual-Track Tiers: Free Track & Premium Track */}
            <div className="space-y-3">
              {(studyPass?.tiers || []).map((t) => {
                const premMlc = t.premium_reward_mlc ?? Math.round(t.reward_mlc * 2);
                const premMld = t.premium_reward_mld ?? (t.tier >= 5 ? t.tier * 4 : t.tier * 2);
                const premItemName =
                  t.premium_reward_item_name ||
                  (t.tier === (studyPass?.max_tier ?? 10) ? monthlyTheme.exclusiveItemName : undefined);
                const premUnlocked = Boolean(studyPass?.is_premium && t.unlocked);
                const premClaimable = Boolean(premUnlocked && !t.premium_claimed);

                return (
                  <div
                    key={t.tier}
                    className={`card grid gap-3 p-4 md:grid-cols-[auto_1fr_1fr] ${
                      t.highlight ? 'border-amber-400/60' : ''
                    } ${!t.unlocked ? 'opacity-85' : ''}`}
                  >
                    {/* Tier Badge */}
                    <div className="flex items-center gap-3 md:w-40 md:flex-col md:items-start md:justify-center">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-extrabold ${
                          t.unlocked ? 'bg-amber-500 text-white shadow-sm' : 'bg-surface-muted text-ink-muted'
                        }`}
                      >
                        Cấp {t.tier}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{t.title}</p>
                        <p className="font-mono text-[11px] text-ink-muted">
                          {t.xp_required.toLocaleString('vi-VN')} XP
                        </p>
                      </div>
                    </div>

                    {/* Free Track */}
                    <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-line bg-surface-muted/35 p-3">
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wide text-ink-muted">
                          Lộ trình Miễn Phí
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                            <Coins className="h-3 w-3" />+{t.reward_mlc} MLC
                          </span>
                          {t.reward_mld > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 font-mono font-bold text-sky-700 dark:text-cyan-300">
                              <Gem className="h-3 w-3" />+{t.reward_mld} MLD
                            </span>
                          )}
                          {t.reward_item_name && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 font-semibold text-violet-700 dark:text-violet-300">
                              <Sparkles className="h-3 w-3" /> {t.reward_item_name}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        {t.claimed ? (
                          <span className="badge-success px-3 py-1 text-xs">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Đã nhận
                          </span>
                        ) : t.claimable ? (
                          <button
                            type="button"
                            disabled={claimingTierKey === `${t.tier}:free`}
                            onClick={() => void handleClaimStudyPassTier(t, 'free')}
                            className="btn-accent min-h-[38px] px-3.5 text-xs font-bold"
                          >
                            <Gift className="h-3.5 w-3.5" /> Nhận Miễn Phí
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                            <Lock className="h-3 w-3" /> Thiếu{' '}
                            {Math.max(0, t.xp_required - (studyPass?.total_xp ?? 0)).toLocaleString('vi-VN')} XP
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Premium Track */}
                    <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-amber-400/50 bg-gradient-to-br from-amber-500/10 via-surface to-sky-500/10 p-3">
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                          <Crown className="h-3 w-3" /> Lộ trình Cao Cấp
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                            <Coins className="h-3 w-3" />+{premMlc} MLC
                          </span>
                          {premMld > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-0.5 font-mono font-bold text-sky-700 dark:text-cyan-300">
                              <Gem className="h-3 w-3" />+{premMld} MLD
                            </span>
                          )}
                          {premItemName && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/20 px-2 py-0.5 font-bold text-fuchsia-700 dark:text-fuchsia-300">
                              <Star className="h-3 w-3" /> {premItemName}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        {t.premium_claimed ? (
                          <span className="badge-success px-3 py-1 text-xs">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Đã nhận Cao Cấp
                          </span>
                        ) : premClaimable ? (
                          <button
                            type="button"
                            disabled={claimingTierKey === `${t.tier}:premium`}
                            onClick={() => void handleClaimStudyPassTier(t, 'premium')}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 px-3.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110"
                          >
                            <Crown className="h-3.5 w-3.5" /> Nhận Cao Cấp
                          </button>
                        ) : !studyPass?.is_premium ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <Lock className="h-3 w-3" /> Cần Gói Cao Cấp
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                            <Lock className="h-3 w-3" /> Chưa đạt cấp
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : tab === 'achievements' ? (
          <section className="space-y-4">
            {/* 5-Branch Achievement Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {ACHIEVEMENT_BRANCHES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setAchBranch(b.id)}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                    achBranch === b.id
                      ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                      : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {achSummary && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="card p-3.5">
                  <p className="text-[11px] text-ink-muted">Thành tích đã mở</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-ink">
                    {achSummary.unlocked_count} / {achSummary.total_count}
                  </p>
                </div>
                <div className="card p-3.5">
                  <p className="text-[11px] text-ink-muted">MLC đã thưởng</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-amber-600">
                    +{achSummary.total_mlc_earned.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="card p-3.5">
                  <p className="text-[11px] text-ink-muted">MLD đã thưởng</p>
                  <p className="mt-1 font-mono text-lg font-extrabold text-sky-600 dark:text-cyan-400">
                    +{achSummary.total_mld_earned}
                  </p>
                </div>
                <div className="card p-3.5">
                  <p className="text-[11px] text-ink-muted">Cơ chế trao thưởng</p>
                  <p className="mt-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    Tự động cộng ngay khi đạt mốc
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              {filteredAchievements.map((a) => {
                const pct = Math.min(100, Math.round((a.progress / Math.max(1, a.target)) * 100));
                return (
                  <div
                    key={a.id}
                    className={`card space-y-2.5 p-4 ${
                      a.unlocked
                        ? 'border-emerald-400/50 bg-emerald-50/30 dark:border-emerald-700/50 dark:bg-emerald-950/20'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                          {ACHIEVEMENT_CATEGORY_LABELS[a.category] || 'Thành tích'}
                        </span>
                        <h3 className="text-sm font-bold text-ink">{a.title}</h3>
                        <p className="mt-0.5 text-xs text-ink-muted">{a.description}</p>
                      </div>
                      {a.unlocked ? (
                        <span className="badge-success shrink-0 px-2.5 py-1 text-[11px]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Đã mở
                        </span>
                      ) : (
                        <span className="badge-neutral shrink-0 font-mono text-[11px]">
                          {a.progress}/{a.target}
                        </span>
                      )}
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className={`h-full rounded-full transition-all ${
                          a.unlocked ? 'bg-emerald-500' : 'bg-accent-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                        <Coins className="h-3 w-3" />+{a.reward_mlc} MLC
                      </span>
                      {a.reward_mld > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 font-mono font-bold text-sky-700 dark:text-cyan-300">
                          <Gem className="h-3 w-3" />+{a.reward_mld} MLD
                        </span>
                      )}
                      {a.reward_item_name && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 font-semibold text-violet-700 dark:text-violet-300">
                          <Award className="h-3 w-3" />
                          {a.reward_item_name}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : activeQuestList.length === 0 ? (
          <div className="card p-8 text-center text-xs text-ink-muted">
            Chưa có nhiệm vụ nào trong mục này.
          </div>
        ) : (
          <div className="space-y-3">
            {activeQuestList.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              const done = q.completed || q.progress >= q.target;
              const canClaim = done && !q.claimed;
              return (
                <div
                  key={q.id}
                  className="card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-ink">{q.title}</h3>
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300"
                        title="Xu Học tập (MLC) dùng để mua vật phẩm, chăm sóc Thú cưng và mở tiện ích — tự động cộng thêm % từ Thú cưng"
                      >
                        <Coins className="h-3 w-3" />+{q.reward_mlc} MLC
                      </span>
                      {Boolean((q as QuestItem & { reward_mld?: number }).reward_mld) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-sky-700 dark:text-cyan-300">
                          <Gem className="h-3 w-3" />+{(q as QuestItem & { reward_mld?: number }).reward_mld} MLD
                        </span>
                      )}
                      {Boolean(q.reward_exp && q.reward_exp > 0) && (
                        <span
                          className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                          title="Điểm kinh nghiệm (EXP) tăng Cấp độ học tập và tiến hóa Thú cưng"
                        >
                          +{q.reward_exp} EXP
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">{q.description}</p>
                    <div className="flex items-center gap-2.5 pt-0.5">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full rounded-full transition-all ${
                            done ? 'bg-emerald-500' : 'bg-accent-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-ink-secondary">
                        {Math.min(q.progress, q.target)} / {q.target}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {q.claimed ? (
                      <span className="badge-success px-3 py-1.5 text-xs">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Đã nhận
                      </span>
                    ) : canClaim ? (
                      <button
                        type="button"
                        disabled={claimingId === q.id}
                        onClick={() => void handleClaimQuest(q)}
                        className="btn-accent min-h-[38px] px-4 text-xs font-semibold"
                      >
                        <Gift className="h-3.5 w-3.5" />
                        {claimingId === q.id ? 'Đang nhận...' : 'Nhận thưởng'}
                      </button>
                    ) : q.action_link ? (
                      <Link to={q.action_link} className="btn-secondary min-h-[38px] px-3.5 text-xs">
                        Thực hiện →
                      </Link>
                    ) : (
                      <span className="badge-neutral text-xs">Đang tiến hành</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Quick Link Strip to Shop MLC Utilities & Mystery Box */}
        <section className="card flex flex-wrap items-center justify-between gap-4 border-accent-300/50 bg-accent-50/35 p-4 dark:border-accent-800/50 dark:bg-accent-950/20">
          <div className="flex items-start gap-2.5">
            <Zap className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" />
            <div>
              <p className="text-sm font-bold text-ink">Tiện ích MLC & Rương Kho báu</p>
              <p className="text-xs text-ink-muted">
                Dùng MLC mở khóa Bảo vệ Chuỗi ngày, Nhân đôi thưởng 24h, gói trợ giảng AI hoặc thử vận may tại Rương Kho báu.
              </p>
            </div>
          </div>
          <Link to="/shop?tab=utilities" className="btn-accent text-xs">
            <ShoppingBag className="h-3.5 w-3.5" />
            Mở Tiện ích Cửa hàng
          </Link>
        </section>
      </div>
    </Layout>
  );
}
