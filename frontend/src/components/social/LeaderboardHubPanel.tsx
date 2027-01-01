import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Crown,
  Flame,
  GraduationCap,
  Heart,
  Loader2,
  Medal,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { UserAvatarWithFrame, UserBadgeTitle } from '@/effects/AvatarRenderer';
import { QuickProfileDrawer } from '@/components/social/QuickProfileDrawer';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import {
  fetchLeaderboardHubV7,
  resolveRankEffectTier,
  type LeaderboardCategoryV7,
  type LeaderboardHubEntryV7,
  type LeaderboardHubResponseV7,
} from '@/lib/apiV7ShopSocial';

interface SimpleClassOption {
  id: string;
  name: string;
}

const HUB_TABS: ReadonlyArray<{
  id: LeaderboardCategoryV7;
  label: string;
  metricUnit: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'study', label: 'Học tập tổng', metricUnit: 'điểm học tập', icon: Trophy },
  { id: 'class', label: 'Lớp học', metricUnit: 'điểm lớp', icon: GraduationCap },
  { id: 'exam', label: 'Điểm thi', metricUnit: 'điểm thi', icon: Award },
  { id: 'streak', label: 'Chuỗi chuyên cần', metricUnit: 'ngày liên tiếp', icon: Flame },
  { id: 'collection', label: 'Bộ sưu tập', metricUnit: '% sưu tầm', icon: Sparkles },
  { id: 'event', label: 'Sự kiện', metricUnit: 'điểm sự kiện', icon: BookOpen },
  { id: 'affinity', label: 'Cặp đôi Thiện cảm', metricUnit: 'điểm thiện cảm', icon: Heart },
];

export const LeaderboardHubPanel: React.FC<{ initialCategory?: LeaderboardCategoryV7 }> = ({
  initialCategory = 'study',
}) => {
  const { user, isAuthenticated } = useAuth();
  const [category, setCategory] = useState<LeaderboardCategoryV7>(initialCategory);
  const [classes, setClasses] = useState<SimpleClassOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [data, setData] = useState<LeaderboardHubResponseV7 | null>(null);
  const [loading, setLoading] = useState(true);
  const [quickProfileKey, setQuickProfileKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    void api
      .get<{ items?: SimpleClassOption[]; classes?: SimpleClassOption[] } | SimpleClassOption[]>(
        '/api/classes'
      )
      .then((res) => {
        const list = Array.isArray(res)
          ? res
          : Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.classes)
          ? res.classes
          : [];
        setClasses(list);
        if (list.length > 0 && !selectedClassId) {
          setSelectedClassId(list[0].id);
        }
      })
      .catch(() => {});
  }, [isAuthenticated, selectedClassId]);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLeaderboardHubV7({
        category,
        scope: category === 'class' ? 'class' : 'public',
        classId: category === 'class' ? selectedClassId || undefined : undefined,
      });
      setData(res);
    } catch {
      // Fallback to weekly leaderboard for study tab if hub endpoint returns transient error
      if (category === 'study') {
        try {
          const w = await api.get<{
            entries?: Array<{
              rank: number;
              user_id: string;
              username: string;
              full_name: string;
              weekly_score: number;
              daily_streak: number;
              equipped?: LeaderboardHubEntryV7['equipped'];
            }>;
            my_rank?: number | null;
          }>('/api/leaderboard/weekly');
          const mapped: LeaderboardHubEntryV7[] = (Array.isArray(w?.entries) ? w.entries : []).map((e, idx) => ({
            rank: typeof e?.rank === 'number' && Number.isFinite(e.rank) ? e.rank : idx + 1,
            user_id: e?.user_id || `weekly-${idx + 1}`,
            username: e?.username || '',
            display_name: e?.full_name || e?.username || 'Thành viên MetaLearn',
            score: typeof e?.weekly_score === 'number' && Number.isFinite(e.weekly_score) ? e.weekly_score : 0,
            daily_streak: typeof e?.daily_streak === 'number' && Number.isFinite(e.daily_streak) ? e.daily_streak : 0,
            equipped: e?.equipped ?? null,
            rank_effect_tier: resolveRankEffectTier(e?.rank ?? idx + 1),
            is_me: Boolean(user?.id && e?.user_id === user.id),
          }));
          setData({
            category: 'study',
            scope: 'public',
            entries: mapped,
            my_rank: w.my_rank ?? null,
            my_entry: mapped.find((m) => m.is_me) ?? null,
          });
        } catch {
          setData({ category, scope: 'public', entries: [], my_rank: null });
        }
      } else {
        setData({ category, scope: category === 'class' ? 'class' : 'public', entries: [], my_rank: null });
      }
    } finally {
      setLoading(false);
    }
  }, [category, selectedClassId, user?.id]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const entries = Array.isArray(data?.entries) ? data.entries : [];
  const top3 = entries.slice(0, 3);
  const currentTabMeta = HUB_TABS.find((t) => t.id === category) || HUB_TABS[0];

  const myEntry =
    data?.my_entry ??
    entries.find((e) => e.is_me || (user?.id && e.user_id === user.id)) ??
    null;
  const myRank = data?.my_rank ?? myEntry?.rank ?? null;

  return (
    <div className="space-y-5">
      {/* Header + Refresh */}
      <div className="card flex flex-wrap items-center justify-between gap-3 border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-indigo-500/10 to-fuchsia-500/10 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-300">
            <Crown className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-ink sm:text-lg">
              Trung Tâm Bảng Xếp Hạng Đa Hạng Mục
            </h2>
            <p className="text-xs text-ink-muted">
              Vinh danh Top 1 / Top 2 / Top 3 / Top 10 với vương miện động, khung hào quang & tên phát sáng tự động!
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadLeaderboard()}
          className="btn-secondary min-h-[42px] px-3.5 text-xs font-semibold"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Cập nhật
        </button>
      </div>

      {/* Horizontal Scrollable 7-Category Tabs (Zero Clipping) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {HUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = category === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition-all ${
                active
                  ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                  : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Class Selector when viewing Lớp học tab */}
      {category === 'class' && (
        <div className="card flex flex-wrap items-center justify-between gap-2 p-3.5 text-xs">
          <span className="font-bold text-ink">Chọn lớp học để xem bảng xếp hạng:</span>
          {classes.length > 0 ? (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-[42px] min-w-[200px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-ink-muted">Bạn chưa tham gia lớp học nào.</span>
          )}
        </div>
      )}

      {/* Content */}
      {loading && entries.length === 0 ? (
        <div className="card flex items-center justify-center py-14 text-xs text-ink-muted">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-accent-600" />
          Đang tổng hợp bảng xếp hạng {currentTabMeta.label}...
        </div>
      ) : entries.length === 0 ? (
        <div className="card p-10 text-center">
          <Trophy className="mx-auto h-10 w-10 text-ink-muted" />
          <p className="mt-2 text-sm font-bold text-ink">
            Chưa có dữ liệu cho hạng mục {currentTabMeta.label}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Hoàn thành bài học, làm đề thi hoặc tham gia sự kiện để ghi danh lên bảng vàng ngay hôm nay!
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          {top3.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {top3.map((row) => {
                const eff = resolveRankEffectTier(row.rank, row.rank_effect_tier);
                const frameCls =
                  eff === 'top1'
                    ? 'ml-rank-frame-top1 bg-gradient-to-b from-amber-500/15 via-surface to-surface'
                    : eff === 'top2'
                    ? 'ml-rank-frame-top2 bg-gradient-to-b from-slate-400/15 via-surface to-surface'
                    : 'ml-rank-frame-top3 bg-gradient-to-b from-orange-500/15 via-surface to-surface';
                const nameCls =
                  eff === 'top1'
                    ? 'ml-rank-name-top1'
                    : eff === 'top2'
                    ? 'ml-rank-name-top2'
                    : 'ml-rank-name-top3';

                return (
                  <button
                    key={`${row.user_id}-${row.rank}`}
                    type="button"
                    onClick={() => setQuickProfileKey(row.username || row.user_id)}
                    className={`card flex flex-col items-center gap-2 border-2 p-4 text-center transition-transform hover:-translate-y-0.5 ${frameCls}`}
                  >
                    <div className="flex items-center gap-1 rounded-full bg-black/10 px-2.5 py-0.5 text-xs font-extrabold dark:bg-white/10">
                      {row.rank === 1 ? (
                        <Crown className="h-4 w-4 animate-bounce text-amber-500" />
                      ) : (
                        <Medal
                          className={`h-4 w-4 ${row.rank === 2 ? 'text-slate-400' : 'text-orange-500'}`}
                        />
                      )}
                      <span>Hạng #{row.rank}</span>
                    </div>

                    <div className={`rounded-full p-0.5 border-2 ${frameCls}`}>
                      <UserAvatarWithFrame
                        size={56}
                        avatarId={row.equipped?.avatar}
                        frameId={row.equipped?.avatar_frame}
                        customAvatarUrl={row.equipped?.custom_avatar_url}
                        name={row.display_name}
                        alt={row.display_name}
                      />
                    </div>

                    <div className="min-w-0 max-w-full">
                      <p className={`truncate text-sm font-extrabold ${nameCls}`}>
                        {row.display_name}
                        {category === 'affinity' && row.partner_name ? ` ♥ ${row.partner_name}` : ''}
                      </p>
                      {((row.equipped as { badge?: string | null } | null)?.badge || row.equipped?.title) && (
                        <div className="mt-0.5 flex justify-center">
                          <UserBadgeTitle
                            badgeId={(row.equipped as { badge?: string | null } | null)?.badge}
                            titleId={row.equipped?.title}
                            size="xs"
                          />
                        </div>
                      )}
                    </div>

                    <p className="font-mono text-base font-extrabold text-accent-600">
                      {formatNumber(row?.score)}{' '}
                      <span className="text-[11px] font-semibold text-ink-muted">
                        {row?.metric_label || currentTabMeta.metricUnit}
                      </span>
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Full Ranked List */}
          <div className="card divide-y divide-line overflow-hidden">
            {entries.map((row) => {
              const eff = resolveRankEffectTier(row.rank, row.rank_effect_tier);
              const isMe = Boolean(row.is_me || (user?.id && row.user_id === user.id));
              const nameCls =
                eff === 'top1'
                  ? 'ml-rank-name-top1'
                  : eff === 'top2'
                  ? 'ml-rank-name-top2'
                  : eff === 'top3'
                  ? 'ml-rank-name-top3'
                  : eff === 'top10'
                  ? 'ml-rank-name-top10'
                  : 'text-ink';

              return (
                <button
                  key={`${row.user_id}-${row.rank}-row`}
                  type="button"
                  onClick={() => setQuickProfileKey(row.username || row.user_id)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/50 ${
                    isMe ? 'bg-accent-500/10' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-xs font-extrabold ${
                        row.rank === 1
                          ? 'bg-amber-500 text-white'
                          : row.rank === 2
                          ? 'bg-slate-400 text-white'
                          : row.rank === 3
                          ? 'bg-orange-500 text-white'
                          : row.rank <= 10
                          ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                          : 'bg-surface-muted text-ink-secondary'
                      }`}
                    >
                      #{row.rank}
                    </span>

                    <div
                      className={`shrink-0 rounded-full ${
                        eff === 'top1'
                          ? 'ml-rank-frame-top1 border'
                          : eff === 'top2'
                          ? 'ml-rank-frame-top2 border'
                          : eff === 'top3'
                          ? 'ml-rank-frame-top3 border'
                          : eff === 'top10'
                          ? 'ml-rank-frame-top10 border'
                          : ''
                      }`}
                    >
                      <UserAvatarWithFrame
                        size={38}
                        avatarId={row.equipped?.avatar}
                        frameId={row.equipped?.avatar_frame}
                        customAvatarUrl={row.equipped?.custom_avatar_url}
                        name={row.display_name}
                        alt={row.display_name}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {row.rank === 1 && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                        <p className={`truncate text-sm font-extrabold ${nameCls}`}>
                          {row.display_name}
                          {category === 'affinity' && row.partner_name ? ` ♥ ${row.partner_name}` : ''}
                        </p>
                        {isMe && (
                          <span className="rounded-full bg-accent-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Bạn
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-ink-muted">
                        {row.secondary_metric ||
                          (row.class_name ? `Lớp ${row.class_name}` : row.username ? `@${row.username}` : 'Thành viên MetaLearn')}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-extrabold tabular-nums text-accent-600">
                      {formatNumber(row?.score)}
                    </p>
                    <p className="text-[10px] text-ink-muted">
                      {row?.metric_label || currentTabMeta.metricUnit}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Pinned "Hạng của bạn" Footer Bar */}
      {isAuthenticated && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-500/50 bg-surface/95 px-4 py-3 shadow-xl backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-600 font-mono text-xs font-extrabold text-white">
              {myRank ? `#${myRank}` : '—'}
            </span>
            <div>
              <p className="text-xs font-extrabold text-ink">
                Hạng của bạn ({currentTabMeta.label})
              </p>
              <p className="text-[11px] text-ink-muted">
                {myRank
                  ? myRank <= 10
                    ? `Xuất sắc! Bạn đang kích hoạt hào quang Top ${myRank <= 3 ? myRank : 10}!`
                    : `Tiếp tục tích lũy để vươn vào Top 10 danh giá!`
                  : 'Hoàn thành thêm hoạt động để ghi tên vào bảng xếp hạng này.'}
              </p>
            </div>
          </div>
          {myEntry && (
            <p className="font-mono text-sm font-extrabold text-accent-600">
              {formatNumber(myEntry?.score)} {myEntry?.metric_label || currentTabMeta.metricUnit}
            </p>
          )}
        </div>
      )}

      <QuickProfileDrawer
        open={Boolean(quickProfileKey)}
        userIdOrUsername={quickProfileKey}
        onClose={() => setQuickProfileKey(null)}
      />
    </div>
  );
};

export default LeaderboardHubPanel;
