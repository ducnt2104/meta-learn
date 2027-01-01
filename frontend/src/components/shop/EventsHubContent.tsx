import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Gem,
  Gift,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { dispatchTaskEffect } from '@/effects/canvasEngine';
import { playSfx } from '@/effects/soundEngine';
import {
  claimServerEventV6,
  fetchServerEventsV6,
  type ServerEventItem,
} from '@/lib/apiV6Shop';
import { formatNumber } from '@/lib/format';

const EVENT_THEME_GRADIENTS: Record<string, [string, string, string]> = {
  multiplier: ['#1E1B4B', '#4F46E5', '#22D3EE'],
  leaderboard_race: ['#451A03', '#D97706', '#FDE047'],
  exam_race: ['#451A03', '#D97706', '#FDE047'],
  limited_drop: ['#4C0519', '#E11D48', '#FB7185'],
  limited_vault: ['#4C0519', '#E11D48', '#FB7185'],
  seasonal_quest: ['#064E3B', '#10B981', '#6EE7B7'],
  reward_gift: ['#3B0764', '#A855F7', '#F472B6'],
};

const FALLBACK_EVENTS: ServerEventItem[] = [
  {
    id: 'evt_weekend_2x_mlc_mld',
    title: 'Cuối Tuần Nhân Đôi MLC & MLD',
    description:
      'Mọi bài luyện đề, chuỗi điểm danh và nhiệm vụ trong dịp cuối tuần đều được nhân đôi thưởng MLC và tăng tỷ lệ nhận Kim Cương Tri Thức (MLD).',
    event_type: 'multiplier',
    status: 'active',
    badge_label: 'Đang diễn ra · 2x Thưởng',
    mlc_multiplier: 2,
    mld_multiplier: 2,
    reward_mlc: 250,
    reward_mld: 2,
    ends_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    can_claim: true,
    claimed: false,
  },
  {
    id: 'evt_exam_leaderboard_sprint',
    title: 'Đua Top Luyện Đề Toàn Hệ Thống',
    description:
      'Hoàn thành đề thi đạt từ 8.0 điểm trở lên để tích điểm bảng vàng tuần — Top 10 nhận danh hiệu độc quyền và Kim Cương Tri Thức.',
    event_type: 'leaderboard_race',
    status: 'active',
    badge_label: 'Đua Top Đề Thi',
    reward_mlc: 500,
    reward_mld: 5,
    ends_at: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString(),
    can_claim: true,
    claimed: false,
    cta_href: '/community',
    cta_label: 'Vào kho đề thi',
  },
  {
    id: 'evt_limited_sss_vault',
    title: 'Kho Báu Hữu Hạn SSS · Mở Bán Đặc Biệt',
    description:
      '8 vật phẩm Chí Tôn (SSS) và Hữu Hạn được đánh số số lượng thật đang mở bán trong Cửa hàng — hết số lượng sẽ khóa vĩnh viễn.',
    event_type: 'limited_drop',
    status: 'active',
    badge_label: 'Hữu hạn · SSS',
    reward_mlc: 300,
    reward_mld: 3,
    ends_at: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
    can_claim: true,
    claimed: false,
    cta_href: '/shop?tab=limited',
    cta_label: 'Mở Kho Báu Hữu Hạn',
  },
  {
    id: 'evt_seasonal_study_milestone',
    title: 'Nhiệm Vụ Theo Mùa · Bứt Phá Mùa Thi',
    description:
      'Duy trì phiên tập trung Pomodoro và ôn lại các câu sai cùng trợ giảng AI mỗi ngày để nhận quà tặng mùa thi hấp dẫn.',
    event_type: 'seasonal_quest',
    status: 'active',
    badge_label: 'Nhiệm vụ mùa thi',
    reward_mlc: 400,
    reward_mld: 3,
    ends_at: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
    can_claim: true,
    claimed: false,
    cta_href: '/quests',
    cta_label: 'Xem Nhiệm vụ & Study Pass',
  },
];

function formatLiveCountdown(
  endsAt?: string | null,
  endsAtMs?: number | null,
  nowMs = Date.now()
): string {
  const target =
    typeof endsAtMs === 'number' && endsAtMs > 0
      ? endsAtMs
      : endsAt
      ? Date.parse(endsAt)
      : NaN;
  if (!Number.isFinite(target)) return 'Đang mở';
  const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (diffSec <= 0) return 'Đã kết thúc';
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (d > 0) {
    return `${d} ngày ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface EventsHubContentProps {
  compact?: boolean;
  onOpenLimitedShop?: () => void;
}

export const EventsHubContent: React.FC<EventsHubContentProps> = ({
  compact = false,
  onOpenLimitedShop,
}) => {
  const { isAuthenticated } = useAuth();
  const { applyWalletReconciliation, refreshWallet } = useEconomy();
  const toast = useToast();

  const [events, setEvents] = useState<ServerEventItem[]>([]);
  const [activeMultipliers, setActiveMultipliers] = useState<{ mlc: number; mld: number }>({
    mlc: 1,
    mld: 1,
  });
  const [loading, setLoading] = useState(true);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadEvents = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const res = await fetchServerEventsV6(force);
      if (res.events && res.events.length > 0) {
        setEvents(res.events);
        setActiveMultipliers({
          mlc: res.active_multipliers?.mlc ?? res.active_mlc_multiplier ?? 1,
          mld: res.active_multipliers?.mld ?? res.active_mld_multiplier ?? 1,
        });
        setOfflineFallback(false);
      } else {
        setEvents(FALLBACK_EVENTS);
        setActiveMultipliers({ mlc: 2, mld: 2 });
        setOfflineFallback(false);
      }
    } catch {
      setEvents(FALLBACK_EVENTS);
      setActiveMultipliers({ mlc: 2, mld: 2 });
      setOfflineFallback(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents(false);
  }, [loadEvents]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleClaimEvent = async (ev: ServerEventItem) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để nhận quà sự kiện.');
      return;
    }
    if (ev.claimed) return;
    setClaimingId(ev.id);
    try {
      const res = await claimServerEventV6(ev.id);
      const gainedMlc = res.reward_mlc ?? res.awarded_mlc ?? ev.reward_mlc ?? ev.reward?.mlc ?? 0;
      const gainedMld = res.reward_mld ?? res.awarded_mld ?? ev.reward_mld ?? ev.reward?.mld ?? 0;
      applyWalletReconciliation({
        wallet: res.wallet,
        balance: res.balance,
        mld_balance: res.mld_balance,
        owned_items: res.owned_items,
        inventoryDelta: [...(res.inventoryDelta || []), ...(res.reward_items || [])],
      });
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, claimed: true, can_claim: false } : item
        )
      );
      playSfx(gainedMld > 0 ? 'purchase_mld' : 'upgrade_t4');
      dispatchTaskEffect();
      toast.success(
        res.already_claimed
          ? 'Bạn đã nhận thưởng sự kiện này trước đó.'
          : `Nhận thưởng thành công: ${gainedMlc > 0 ? `+${formatNumber(gainedMlc)} MLC` : ''}${
              gainedMlc > 0 && gainedMld > 0 ? ' · ' : ''
            }${gainedMld > 0 ? `+${formatNumber(gainedMld)} MLD` : ''}!`
      );
      void refreshWallet();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể nhận thưởng sự kiện lúc này.');
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Multipliers Banner */}
      <section className="card relative overflow-hidden border-amber-500/40 bg-gradient-to-r from-indigo-950 via-purple-950 to-rose-950 p-5 text-white shadow-lg">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
                <Flame className="h-3.5 w-3.5" />
                Trung tâm Sự kiện Trực tiếp
              </span>
              {(activeMultipliers.mlc > 1 || activeMultipliers.mld > 1) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-400/50">
                  <Zap className="h-3.5 w-3.5" />
                  Đang nhân {activeMultipliers.mlc}x MLC · {activeMultipliers.mld}x MLD
                </span>
              )}
            </div>
            <h2 className={compact ? 'text-lg font-extrabold' : 'text-2xl font-extrabold'}>
              Săn thưởng 2x MLC/MLD, Đua Top Đề thi & Kho báu Hữu hạn SSS
            </h2>
            <p className="max-w-2xl text-xs text-white/80">
              Tham gia các sự kiện đang mở trên toàn hệ thống, nhận quà điểm danh sự kiện và săn vật phẩm giới hạn trước khi hết giờ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadEvents(true)}
              disabled={loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            {onOpenLimitedShop ? (
              <button
                type="button"
                onClick={onOpenLimitedShop}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-extrabold text-slate-950 shadow hover:bg-amber-300"
              >
                <Sparkles className="h-4 w-4" />
                Mở Kho Hữu Hạn SSS
              </button>
            ) : (
              <Link
                to="/shop?tab=limited"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-extrabold text-slate-950 shadow hover:bg-amber-300"
              >
                <Sparkles className="h-4 w-4" />
                Mở Kho Hữu Hạn SSS
              </Link>
            )}
          </div>
        </div>
      </section>

      {offlineFallback && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
          Đang hiển thị lịch sự kiện mặc định do kết nối máy chủ tạm gián đoạn. Bấm "Làm mới" để cập nhật ngay khi có mạng.
        </div>
      )}

      {loading && events.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="card h-56 animate-pulse bg-surface-muted/50 p-5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {events.map((ev) => {
            const kindKey = ev.event_type || ev.kind || 'multiplier';
            const colors = ev.banner_colors || EVENT_THEME_GRADIENTS[kindKey] || ['#1E1B4B', '#4F46E5', '#38BDF8'];
            const rewardMlc = ev.reward_mlc ?? ev.reward?.mlc ?? 0;
            const rewardMld = ev.reward_mld ?? ev.reward?.mld ?? 0;
            const countdown = formatLiveCountdown(ev.ends_at, ev.ends_at_ms, nowMs);
            const isEnded = ev.status === 'ended' || countdown === 'Đã kết thúc';
            const isUpcoming = ev.status === 'upcoming';
            const canClaim = !ev.claimed && !isEnded && !isUpcoming && (ev.can_claim !== false) && (rewardMlc > 0 || rewardMld > 0 || (ev.reward_items?.length ?? 0) > 0);
            const isClaiming = claimingId === ev.id;

            return (
              <article
                key={ev.id}
                className="card flex flex-col justify-between overflow-hidden p-0 transition-all hover:border-line-strong"
              >
                {/* Event Banner Header */}
                <div
                  className="relative p-4 text-white"
                  style={{
                    background: `radial-gradient(circle at 85% 20%, ${colors[2]}55, transparent 58%), linear-gradient(135deg, ${colors[0]}, ${colors[1]})`,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                      {kindKey === 'leaderboard_race' || kindKey === 'exam_race' ? (
                        <Trophy className="h-3 w-3" />
                      ) : kindKey === 'limited_drop' || kindKey === 'limited_vault' ? (
                        <Flame className="h-3 w-3" />
                      ) : kindKey === 'multiplier' ? (
                        <Zap className="h-3 w-3" />
                      ) : (
                        <Gift className="h-3 w-3" />
                      )}
                      {ev.badge_label || (isUpcoming ? 'Sắp diễn ra' : isEnded ? 'Đã kết thúc' : 'Đang diễn ra')}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                      <Clock className="h-3 w-3 text-cyan-300" />
                      {countdown}
                    </span>
                  </div>

                  <h3 className="mt-3 text-lg font-extrabold leading-snug drop-shadow">
                    {ev.title}
                  </h3>
                  {(ev.mlc_multiplier && ev.mlc_multiplier > 1) || (ev.mld_multiplier && ev.mld_multiplier > 1) ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {ev.mlc_multiplier && ev.mlc_multiplier > 1 && (
                        <span className="rounded-lg bg-amber-400/90 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                          ×{ev.mlc_multiplier} MLC
                        </span>
                      )}
                      {ev.mld_multiplier && ev.mld_multiplier > 1 && (
                        <span className="rounded-lg bg-cyan-300/90 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                          ×{ev.mld_multiplier} MLD
                        </span>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Event Details & Rewards */}
                <div className="flex flex-1 flex-col justify-between space-y-4 p-4">
                  <p className="text-xs leading-relaxed text-ink-secondary">{ev.description}</p>

                  {/* Reward Chips */}
                  <div className="flex flex-wrap items-center gap-2">
                    {rewardMlc > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                        <Coins className="h-3.5 w-3.5" />+{formatNumber(rewardMlc)} MLC
                      </span>
                    )}
                    {rewardMld > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-mono text-xs font-bold text-sky-700 dark:text-cyan-300">
                        <Gem className="h-3.5 w-3.5" />+{rewardMld} MLD
                      </span>
                    )}
                    {ev.reward_items && ev.reward_items.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1 text-xs font-bold text-fuchsia-700 dark:text-fuchsia-300">
                        <Gift className="h-3.5 w-3.5" />+{ev.reward_items.length} vật phẩm độc quyền
                      </span>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    {ev.starts_at && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(ev.starts_at).toLocaleDateString('vi-VN')}
                      </span>
                    )}

                    <div className="ml-auto flex items-center gap-2">
                      {ev.cta_href && (
                        <Link
                          to={ev.cta_href}
                          className="btn-secondary min-h-[38px] px-3 text-xs font-semibold"
                        >
                          {ev.cta_label || 'Tham gia'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}

                      {ev.claimed ? (
                        <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-status-success/40 bg-status-success/10 px-3.5 text-xs font-bold text-status-success">
                          <CheckCircle2 className="h-4 w-4" />
                          Đã nhận quà
                        </span>
                      ) : canClaim ? (
                        <button
                          type="button"
                          disabled={isClaiming}
                          onClick={() => void handleClaimEvent(ev)}
                          className="btn-accent min-h-[38px] px-4 text-xs font-bold"
                        >
                          {isClaiming ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Gift className="h-4 w-4" />
                          )}
                          Nhận thưởng sự kiện
                        </button>
                      ) : (
                        <span className="rounded-xl border border-line bg-surface-muted px-3 py-2 text-xs font-semibold text-ink-muted">
                          {isUpcoming ? 'Sắp mở thưởng' : 'Đã kết thúc'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default EventsHubContent;
