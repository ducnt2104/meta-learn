import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  Clock,
  Crown,
  Flame,
  Loader2,
  MessageCircle,
  Search,
  Swords,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AvatarRenderer, TitleRenderer } from '@/effects/AvatarRenderer';
import { QuickProfileDrawer } from '@/components/social/QuickProfileDrawer';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';
import { realtimeWs } from '@/lib/ws';

export interface FriendCardItem {
  id: string;
  user_id: string;
  friendship_id?: string | null;
  username: string;
  full_name: string;
  role?: string;
  grade_level?: string;
  school_name?: string | null;
  online: boolean;
  presence_status: 'online' | 'in_exam' | 'pomodoro' | 'offline' | string;
  friendship_status: 'none' | 'pending_sent' | 'pending_received' | 'accepted' | 'blocked' | string;
  level: number;
  daily_streak: number;
  elo_rating: number;
  equipped?: {
    avatar?: string | null;
    avatar_frame?: string | null;
    title?: string | null;
    custom_avatar_url?: string | null;
  } | null;
}

export interface WeeklyLeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  full_name: string;
  weekly_score: number;
  exams_completed: number;
  focus_minutes: number;
  elo_rating: number;
  daily_streak: number;
  reward_preview?: string;
  equipped?: {
    avatar?: string | null;
    avatar_frame?: string | null;
    title?: string | null;
    custom_avatar_url?: string | null;
  } | null;
}

export function presenceLabelVi(status?: string, online?: boolean): {
  label: string;
  dotCls: string;
  pillCls: string;
} {
  if (status === 'in_exam') {
    return {
      label: 'Đang làm đề thi',
      dotCls: 'bg-amber-400',
      pillCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    };
  }
  if (status === 'pomodoro') {
    return {
      label: 'Đang học Pomodoro',
      dotCls: 'bg-sky-400',
      pillCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    };
  }
  if (status === 'online' || online) {
    return {
      label: 'Đang online',
      dotCls: 'bg-emerald-400',
      pillCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    };
  }
  return {
    label: 'Ngoại tuyến',
    dotCls: 'bg-zinc-400',
    pillCls: 'bg-surface-muted text-ink-muted',
  };
}

export function FriendsAndWeeklyPanel({
  initialView = 'friends',
}: {
  initialView?: 'friends' | 'weekly';
}) {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [view, setView] = useState<'friends' | 'weekly'>(initialView);
  const [friends, setFriends] = useState<FriendCardItem[]>([]);
  const [incoming, setIncoming] = useState<FriendCardItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendCardItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FriendCardItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [weeklyEntries, setWeeklyEntries] = useState<WeeklyLeaderboardEntry[]>([]);
  const [weeklyKey, setWeeklyKey] = useState('');
  const [myWeeklyRank, setMyWeeklyRank] = useState<number | null>(null);
  const [loadingWeekly, setLoadingWeekly] = useState(false);
  const [quickProfileKey, setQuickProfileKey] = useState<string | null>(null);

  const loadFriendsData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingFriends(true);
    try {
      const [frRes, reqRes] = await Promise.all([
        api.get<{ friends: FriendCardItem[] }>('/api/friends'),
        api.get<{ incoming: FriendCardItem[]; outgoing: FriendCardItem[] }>('/api/friends/requests'),
      ]);
      setFriends(frRes.friends || []);
      setIncoming(reqRes.incoming || []);
      setOutgoing(reqRes.outgoing || []);
    } catch {
      // keep existing
    } finally {
      setLoadingFriends(false);
    }
  }, [isAuthenticated]);

  const loadWeeklyLeaderboard = useCallback(async () => {
    setLoadingWeekly(true);
    try {
      const res = await api.get<{
        week_key: string;
        entries: WeeklyLeaderboardEntry[];
        my_rank: number | null;
      }>('/api/leaderboard/weekly');
      setWeeklyKey(res.week_key || '');
      setWeeklyEntries(res.entries || []);
      setMyWeeklyRank(res.my_rank ?? null);
    } catch {
      // keep existing
    } finally {
      setLoadingWeekly(false);
    }
  }, []);

  useEffect(() => {
    void loadFriendsData();
    void loadWeeklyLeaderboard();
  }, [loadFriendsData, loadWeeklyLeaderboard]);

  // Live presence updates via WebSocket
  useEffect(() => {
    const unsub = realtimeWs.on<{ user_id?: string; online?: boolean; activity?: string }>(
      'presence:update',
      (p) => {
        if (!p?.user_id) return;
        const patch = (list: FriendCardItem[]) =>
          list.map((item) =>
            item.id === p.user_id
              ? {
                  ...item,
                  online: Boolean(p.online),
                  presence_status: p.activity || (p.online ? 'online' : 'offline'),
                }
              : item
          );
        setFriends(patch);
        setSearchResults(patch);
      }
    );
    return unsub;
  }, []);

  // Debounced Vietnamese accent-insensitive friend search
  useEffect(() => {
    if (!isAuthenticated) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      setSearching(true);
      void api
        .get<{ users: FriendCardItem[] }>(`/api/friends/search?q=${encodeURIComponent(q)}&limit=15`)
        .then((res) => setSearchResults(res.users || []))
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchQuery, isAuthenticated]);

  const handleSendRequest = async (target: FriendCardItem) => {
    setBusyId(target.id);
    try {
      const res = await api.post<{ status: string; message?: string }>('/api/friends/request', {
        target_user_id: target.id,
      });
      toast.success(res.message || `Đã gửi lời mời kết bạn tới ${target.full_name}.`);
      setSearchResults((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, friendship_status: res.status || 'pending_sent' } : u))
      );
      void loadFriendsData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gửi lời mời kết bạn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRespond = async (
    friendshipId: string,
    action: 'accept' | 'reject' | 'cancel'
  ) => {
    setBusyId(friendshipId);
    try {
      const res = await api.post<{ message?: string }>(
        `/api/friends/${encodeURIComponent(friendshipId)}/respond`,
        { action }
      );
      toast.success(res.message || 'Đã cập nhật lời mời kết bạn.');
      void loadFriendsData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xử lý lời mời lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfriend = async (friend: FriendCardItem) => {
    setBusyId(friend.id);
    try {
      await api.delete(`/api/friends/${encodeURIComponent(friend.id)}`);
      toast.info(`Đã hủy kết bạn với ${friend.full_name}.`);
      void loadFriendsData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy kết bạn.');
    } finally {
      setBusyId(null);
    }
  };

  const handleChallengeDuel = async (target: FriendCardItem) => {
    setBusyId(target.id);
    try {
      const res = await api.post<{ duel: { room_code: string } }>('/api/duels', {
        opponent_user_id: target.id,
      });
      toast.success(`Đã tạo phòng Thách đấu 1v1 (${res.duel.room_code}) và gửi lời mời!`);
      navigate(`/duel/${res.duel.room_code}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo phòng thách đấu.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-line bg-surface-muted p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setView('friends')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
              view === 'friends' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Users className="h-3.5 w-3.5 text-accent-600" />
            Bạn bè ({friends.length})
            {incoming.length > 0 && (
              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] text-white">
                {incoming.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setView('weekly')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
              view === 'weekly' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            BXH Tuần
          </button>
        </div>

        <Link to="/duel" className="btn-accent min-h-[40px] px-3.5 text-xs font-bold">
          <Swords className="h-4 w-4" />
          Đấu trường 1v1
        </Link>
      </div>

      {view === 'friends' ? (
        <div className="space-y-4">
          {/* Friend Discovery Search */}
          <div className="card space-y-3 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bạn theo tên hoặc @username (không cần dấu)..."
                className="input min-h-[44px] pl-9 pr-9 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {searching && (
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tìm kiếm bạn học...
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="divide-y divide-line rounded-xl border border-line">
                {searchResults.map((u) => {
                  const pres = presenceLabelVi(u.presence_status, u.online);
                  return (
                    <div
                      key={u.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => setQuickProfileKey(u.username || u.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left hover:opacity-90"
                      >
                        <AvatarRenderer
                          size={40}
                          avatarId={u.equipped?.avatar}
                          frameId={u.equipped?.avatar_frame}
                          customAvatarUrl={u.equipped?.custom_avatar_url}
                          alt={u.full_name}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-ink">{u.full_name}</p>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${pres.pillCls}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${pres.dotCls}`} />
                              {pres.label}
                            </span>
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            @{u.username} · Lv.{u.level} · Elo {u.elo_rating}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {u.friendship_status === 'accepted' ? (
                          <span className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            <UserCheck className="h-3.5 w-3.5" /> Bạn bè
                          </span>
                        ) : u.friendship_status === 'pending_sent' ? (
                          <span className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-surface-muted px-2.5 text-xs font-medium text-ink-muted">
                            <Clock className="h-3.5 w-3.5" /> Đã gửi lời mời
                          </span>
                        ) : u.friendship_status === 'pending_received' && u.friendship_id ? (
                          <button
                            type="button"
                            disabled={busyId === u.friendship_id}
                            onClick={() => void handleRespond(u.friendship_id!, 'accept')}
                            className="btn-accent min-h-[36px] px-3 text-xs"
                          >
                            <Check className="h-3.5 w-3.5" /> Chấp nhận
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => void handleSendRequest(u)}
                            className="btn-accent min-h-[36px] px-3 text-xs"
                          >
                            <UserPlus className="h-3.5 w-3.5" /> Kết bạn
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Incoming Friend Requests */}
          {incoming.length > 0 && (
            <div className="card space-y-2.5 border-accent-500/40 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-accent-600">
                Lời mời kết bạn chờ xác nhận ({incoming.length})
              </h3>
              <div className="space-y-2">
                {incoming.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 p-2.5"
                  >
                    <Link
                      to={`/u/${encodeURIComponent(req.username)}`}
                      className="flex min-w-0 items-center gap-2.5"
                    >
                      <AvatarRenderer
                        size={36}
                        avatarId={req.equipped?.avatar}
                        frameId={req.equipped?.avatar_frame}
                        customAvatarUrl={req.equipped?.custom_avatar_url}
                        alt={req.full_name}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{req.full_name}</p>
                        <p className="text-xs text-ink-muted">@{req.username} · Lv.{req.level}</p>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === req.friendship_id}
                        onClick={() => req.friendship_id && void handleRespond(req.friendship_id, 'accept')}
                        className="btn-accent min-h-[36px] px-3 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" /> Chấp nhận
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.friendship_id}
                        onClick={() => req.friendship_id && void handleRespond(req.friendship_id, 'reject')}
                        className="btn-secondary min-h-[36px] px-3 text-xs"
                      >
                        Từ chối
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Outgoing Friend Requests */}
          {outgoing.length > 0 && (
            <div className="card space-y-2 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Lời mời bạn đã gửi ({outgoing.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                {outgoing.map((req) => (
                  <div
                    key={req.id}
                    className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5 text-xs"
                  >
                    <Link to={`/u/${encodeURIComponent(req.username)}`} className="font-semibold text-ink hover:text-accent-600">
                      {req.full_name} (@{req.username})
                    </Link>
                    {req.friendship_id && (
                      <button
                        type="button"
                        onClick={() => void handleRespond(req.friendship_id!, 'cancel')}
                        className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/10"
                      >
                        Hủy
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Friends List */}
          <div className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">Danh sách bạn bè ({friends.length})</h3>
              {loadingFriends && <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />}
            </div>

            {friends.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted">
                Chưa có bạn bè nào. Hãy tìm kiếm bằng tên hoặc @username ở trên để kết bạn và cùng học Pomodoro / Thách đấu 1v1!
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {friends.map((fr) => {
                  const pres = presenceLabelVi(fr.presence_status, fr.online);
                  return (
                    <div
                      key={fr.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface-muted/35 p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => setQuickProfileKey(fr.username || fr.id)}
                        className="flex items-center gap-3 text-left hover:opacity-90"
                      >
                        <AvatarRenderer
                          size={44}
                          avatarId={fr.equipped?.avatar}
                          frameId={fr.equipped?.avatar_frame}
                          customAvatarUrl={fr.equipped?.custom_avatar_url}
                          alt={fr.full_name}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-ink">{fr.full_name}</p>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${pres.pillCls}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${pres.dotCls}`} />
                              {pres.label}
                            </span>
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            @{fr.username} · Lv.{fr.level} · <Flame className="inline h-3 w-3 text-orange-500" /> {fr.daily_streak}d · Elo {fr.elo_rating}
                          </p>
                          {fr.equipped?.title && (
                            <div className="mt-0.5">
                              <TitleRenderer titleId={fr.equipped.title} size="xs" />
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/community?tab=chat&dm=${encodeURIComponent(fr.id)}`)}
                          className="btn-secondary min-h-[36px] flex-1 px-2.5 text-xs"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-accent-600" /> Nhắn tin
                        </button>
                        <button
                          type="button"
                          disabled={busyId === fr.id}
                          onClick={() => void handleChallengeDuel(fr)}
                          className="btn-accent min-h-[36px] flex-1 px-2.5 text-xs"
                        >
                          <Swords className="h-3.5 w-3.5" /> Thách đấu 1v1
                        </button>
                        <button
                          type="button"
                          disabled={busyId === fr.id}
                          onClick={() => void handleUnfriend(fr)}
                          title="Hủy kết bạn"
                          aria-label={`Hủy kết bạn với ${fr.full_name}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-ink-muted hover:border-rose-500/40 hover:text-rose-600"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Weekly Leaderboard Panel */
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                <Crown className="h-5 w-5 text-amber-500" />
                Bảng Xếp Hạng Tuần {weeklyKey ? `(${weeklyKey})` : ''}
              </h3>
              <p className="text-xs text-ink-muted">
                Top 3 cuối tuần tự động nhận thưởng Kim Cương Tri Thức (+5 / +3 / +2 MLD) & Huy hiệu vinh danh.
              </p>
            </div>
            {myWeeklyRank && (
              <span className="rounded-full bg-accent-600/15 px-3 py-1 text-xs font-bold text-accent-600">
                Hạng của bạn: #{myWeeklyRank}
              </span>
            )}
          </div>

          {loadingWeekly && weeklyEntries.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang tải bảng xếp hạng tuần...
            </div>
          ) : weeklyEntries.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-muted">
              Chưa có dữ liệu thi đấu trong tuần mới — hãy là người đầu tiên làm đề hoặc chạy Pomodoro để lên Top 1!
            </p>
          ) : (
            <div className="divide-y divide-line rounded-2xl border border-line">
              {weeklyEntries.map((row) => {
                const isMe = user?.id === row.user_id;
                const rankCls =
                  row.rank === 1
                    ? 'ml-rank-top1'
                    : row.rank === 2
                    ? 'ml-rank-top2'
                    : row.rank === 3
                    ? 'ml-rank-top3'
                    : '';
                return (
                  <button
                    key={row.user_id}
                    type="button"
                    onClick={() => setQuickProfileKey(row.username || row.user_id)}
                    className={`flex w-full flex-wrap items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-surface-muted/50 ${rankCls} ${
                      isMe ? 'ring-1 ring-inset ring-accent-500/60' : ''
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
                            ? 'bg-orange-600 text-white'
                            : 'bg-surface-muted text-ink-secondary'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <AvatarRenderer
                        size={38}
                        avatarId={row.equipped?.avatar}
                        frameId={row.equipped?.avatar_frame}
                        customAvatarUrl={row.equipped?.custom_avatar_url}
                        alt={row.full_name}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {row.full_name}{' '}
                          {isMe && <span className="text-xs font-semibold text-accent-600">(Bạn)</span>}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          @{row.username} · {row.exams_completed} đề · {row.focus_minutes}p Pomodoro · Elo {row.elo_rating}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm font-extrabold tabular-nums text-accent-600">
                        {row.weekly_score.toLocaleString('vi-VN')} điểm
                      </p>
                      {row.reward_preview && (
                        <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                          {row.reward_preview}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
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
}
