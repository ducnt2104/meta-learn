import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BellDot,
  CheckCheck,
  Coins,
  Gift,
  GraduationCap,
  Inbox,
  Lock,
  LogIn,
  Mail,
  MailOpen,
  MessageCircle,
  RefreshCw,
  Trophy,
  Users,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { EmptyState, LoadingSpinner } from '@/components/EmptyState';
import {
  CommunityNavTabs,
  resolveCommunityTopGroup,
  type CommunityTabId,
} from '@/components/community/CommunityNavTabs';
import { CommunityDiscoverPanel } from '@/components/community/CommunityDiscoverPanel';
import { CommunityRequestsPanel } from '@/components/community/CommunityRequestsPanel';
import { FriendsAndWeeklyPanel } from '@/components/social/FriendsAndWeeklyPanel';
import { LeaderboardHubPanel } from '@/components/social/LeaderboardHubPanel';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useNotifications } from '@/contexts/NotificationContext';
import { useToast } from '@/contexts/ToastContext';
import { claimAllMail, claimMail, getInbox, markMailRead } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { MailRewards, UserMailView } from '@/types';

const LazyClassroomPage = lazy(() =>
  import('@/pages/ClassroomPage').then((m) => ({ default: m.ClassroomPage }))
);
const LazyChatPage = lazy(() =>
  import('@/pages/ChatPage').then((m) => ({ default: m.ChatPage }))
);
const LazyPrivateGroupsPage = lazy(() =>
  import('@/pages/PrivateGroupsPage').then((m) => ({ default: m.PrivateGroupsPage }))
);

function hasMailRewards(rewards?: MailRewards | null): boolean {
  if (!rewards) return false;
  return Boolean(
    (rewards.mlc && rewards.mlc > 0) ||
      (rewards.exp && rewards.exp > 0) ||
      (rewards.ai_boost && rewards.ai_boost > 0) ||
      (rewards.title && rewards.title.trim()) ||
      (Array.isArray(rewards.items) && rewards.items.length > 0)
  );
}

function parseCommunityTab(raw: string | null, isAuthenticated: boolean): CommunityTabId {
  if (
    raw === 'groups' ||
    raw === 'classes' ||
    raw === 'chat' ||
    raw === 'requests' ||
    raw === 'discover' ||
    raw === 'inbox' ||
    raw === 'spaces' ||
    raw === 'messages' ||
    raw === 'friends' ||
    raw === 'weekly'
  ) {
    return raw;
  }
  return isAuthenticated ? 'classes' : 'discover';
}

function EmbeddedSystemInboxPanel({ onUnreadChange }: { onUnreadChange: (count: number) => void }) {
  const { refreshWallet, triggerTaskCelebration } = useEconomy();
  const toast = useToast();
  const [items, setItems] = useState<UserMailView[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimingAll, setClaimingAll] = useState(false);

  const loadMail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInbox();
      const list = Array.isArray(res?.items) ? res.items : [];
      setItems(list);
      const pending = list.filter(
        (m) => !m.is_read || (!m.is_claimed && hasMailRewards(m.rewards))
      ).length;
      onUnreadChange(pending);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    void loadMail();
  }, [loadMail]);

  const unclaimedCount = items.filter((m) => !m.is_claimed && hasMailRewards(m.rewards)).length;

  const handleClaim = async (mail: UserMailView) => {
    if (claimingId) return;
    setClaimingId(mail.id);
    try {
      await claimMail(mail.id);
      triggerTaskCelebration();
      await refreshWallet();
      toast.success('Đã nhận quà từ Hòm thư!');
      await loadMail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể nhận quà lúc này.');
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimAll = async () => {
    if (claimingAll || unclaimedCount === 0) return;
    setClaimingAll(true);
    try {
      await claimAllMail();
      triggerTaskCelebration();
      await refreshWallet();
      toast.success('Đã nhận toàn bộ quà đính kèm trong Hòm thư!');
      await loadMail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể nhận tất cả quà lúc này.');
    } finally {
      setClaimingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">
          Thông báo hệ thống, quà sự kiện và phần thưởng từ giáo viên.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {unclaimedCount > 0 && (
            <button
              type="button"
              disabled={claimingAll}
              onClick={() => void handleClaimAll()}
              className="btn-accent min-h-[36px] px-3 py-1.5 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              {claimingAll ? 'Đang nhận...' : `Nhận hết (${unclaimedCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadMail()}
            className="btn-secondary min-h-[36px] px-3 py-1.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Làm mới
          </button>
          <Link to="/inbox" className="btn-ghost min-h-[36px] px-3 py-1.5 text-xs text-accent-600">
            Mở toàn trang →
          </Link>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Đang tải Hòm thư hệ thống..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Hòm thư hệ thống đang trống"
          description="Mọi thông báo quan trọng và quà thưởng từ sự kiện sẽ xuất hiện tại đây."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((mail) => {
            const pendingGift = !mail.is_claimed && hasMailRewards(mail.rewards);
            return (
              <article
                key={mail.id}
                onClick={() => {
                  if (!mail.is_read) {
                    setItems((prev) =>
                      prev.map((x) => (x.id === mail.id ? { ...x, is_read: true } : x))
                    );
                    void markMailRead(mail.id).catch(() => {});
                  }
                }}
                className="card flex flex-wrap items-start justify-between gap-3 p-4 transition-colors hover:border-line-strong"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {mail.is_read ? (
                      <MailOpen className="h-4 w-4 shrink-0 text-ink-muted" />
                    ) : (
                      <Mail className="h-4 w-4 shrink-0 text-accent-600" />
                    )}
                    <h3
                      className={`text-sm ${
                        mail.is_read ? 'font-medium text-ink-secondary' : 'font-bold text-ink'
                      }`}
                    >
                      {mail.title}
                    </h3>
                    {pendingGift && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        <Gift className="h-3 w-3" /> Có quà
                      </span>
                    )}
                  </div>
                  <p className="line-clamp-2 text-xs text-ink-muted">{mail.body}</p>
                  <p className="text-[11px] text-ink-muted">{formatDateTime(mail.created_at)}</p>
                </div>

                {pendingGift && (
                  <div className="flex shrink-0 items-center gap-2">
                    {Boolean(mail.rewards?.mlc && mail.rewards.mlc > 0) && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2 py-1 font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                        <Coins className="h-3.5 w-3.5" />+{mail.rewards!.mlc}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={claimingId === mail.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleClaim(mail);
                      }}
                      className="btn-accent min-h-[36px] px-3 py-1.5 text-xs"
                    >
                      {claimingId === mail.id ? 'Đang nhận...' : 'Nhận quà'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CommunityHubPage() {
  const { isAuthenticated } = useAuth();
  const { pendingCommunityRequestCount } = useNotifications();
  const [searchParams, setSearchParams] = useSearchParams();
  const [unreadMailCount, setUnreadMailCount] = useState(0);

  const rawTabParam = searchParams.get('tab');
  const isLeaderboardView = rawTabParam === 'leaderboard' || rawTabParam === 'leaderboards';
  const activeTab = parseCommunityTab(rawTabParam, isAuthenticated);
  const topGroup = resolveCommunityTopGroup(activeTab);

  // Sub-view inside `Lớp học & Nhóm` and `Hòm thư & Tin nhắn`
  const spacesSub: 'classes' | 'groups' = activeTab === 'groups' ? 'groups' : 'classes';
  const messagesSub: 'chat' | 'friends' | 'inbox' | 'requests' =
    activeTab === 'inbox'
      ? 'inbox'
      : activeTab === 'requests'
      ? 'requests'
      : activeTab === 'friends' || activeTab === 'weekly'
      ? 'friends'
      : 'chat';

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadMailCount(0);
      return;
    }
    let alive = true;
    void getInbox()
      .then((res) => {
        if (!alive) return;
        const list = Array.isArray(res?.items) ? res.items : [];
        const pending = list.filter(
          (m) => !m.is_read || (!m.is_claimed && hasMailRewards(m.rewards))
        ).length;
        setUnreadMailCount(pending);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isAuthenticated]);

  const handleSelectTab = (next: CommunityTabId) => {
    const nextParams = new URLSearchParams();
    nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: false });
  };

  const renderAuthGate = (title: string, description: string) => (
    <div className="card flex flex-col items-center justify-center gap-3 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-600/15 text-accent-600">
        <LogIn className="h-6 w-6" />
      </div>
      <h2 className="text-base font-bold text-ink">{title}</h2>
      <p className="max-w-md text-xs text-ink-muted">{description}</p>
      <div className="flex gap-2 pt-1">
        <Link to="/login" className="btn-accent text-xs">
          Đăng nhập
        </Link>
        <Link to="/register" className="btn-secondary text-xs">
          Đăng ký tài khoản
        </Link>
      </div>
    </div>
  );

  return (
    <Layout>
      <div className="space-y-5">
        <header className="space-y-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <Users className="h-6 w-6 text-accent-600" />
              Cộng đồng học tập
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Quản lý lớp học & nhóm kín, khám phá không gian công khai và trao đổi tin nhắn, hòm thư tập trung tại một nơi.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <CommunityNavTabs
              activeTab={activeTab}
              onSelectTab={handleSelectTab}
              unreadMailCount={unreadMailCount}
            />
            <button
              type="button"
              onClick={() => {
                const nextParams = new URLSearchParams();
                nextParams.set('tab', 'leaderboard');
                setSearchParams(nextParams, { replace: false });
              }}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl border px-4 text-xs font-bold transition-all ${
                isLeaderboardView
                  ? 'border-amber-500 bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm'
                  : 'border-line bg-surface text-ink hover:border-amber-400/60 hover:bg-surface-muted'
              }`}
            >
              <Trophy className="h-4 w-4 shrink-0" />
              <span>Bảng Xếp Hạng Đa Hạng Mục</span>
            </button>
          </div>
        </header>

        {/* MULTI-CATEGORY LEADERBOARD HUB (?tab=leaderboard / /leaderboards) */}
        {isLeaderboardView ? (
          <LeaderboardHubPanel />
        ) : topGroup === 'spaces' && (
          <div className="space-y-4">
            <div className="sticky top-[var(--header-height)] z-20 -mx-4 border-b border-line bg-surface px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              <div className="inline-flex rounded-xl border border-line bg-surface-muted p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSelectTab('classes')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    spacesSub === 'classes'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5 text-accent-600" />
                  Lớp học
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('groups')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    spacesSub === 'groups'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5 text-accent-600" />
                  Nhóm kín
                </button>
              </div>
            </div>

            {spacesSub === 'classes' ? (
              isAuthenticated ? (
                <Suspense fallback={<LoadingSpinner label="Đang mở không gian lớp học..." />}>
                  <LazyClassroomPage embedded />
                </Suspense>
              ) : (
                renderAuthGate(
                  'Đăng nhập để xem Lớp học của bạn',
                  'Tham gia lớp học, làm bài tập được giao và theo dõi bảng điểm sau khi đăng nhập.'
                )
              )
            ) : isAuthenticated ? (
              <Suspense fallback={<LoadingSpinner label="Đang mở không gian Nhóm kín..." />}>
                <LazyPrivateGroupsPage embedded />
              </Suspense>
            ) : (
              renderAuthGate(
                'Đăng nhập để tham gia Nhóm kín',
                'Tạo tổ chuyên môn ra đề bí mật cho Giáo viên hoặc nhóm học tập Pomodoro cùng bạn bè.'
              )
            )}
          </div>
        )}

        {/* GROUP 2: KHÁM PHÁ */}
        {!isLeaderboardView && topGroup === 'discover' && (
          <CommunityDiscoverPanel onJumpToRequests={() => handleSelectTab('requests')} />
        )}

        {/* GROUP 3: HÒM THƯ & TIN NHẮN */}
        {!isLeaderboardView && topGroup === 'messages' && (
          <div className="space-y-4">
            <div className="sticky top-[var(--header-height)] z-20 -mx-4 border-b border-line bg-surface px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface-muted p-1 text-xs font-semibold sm:w-fit">
                <button
                  type="button"
                  onClick={() => handleSelectTab('chat')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    messagesSub === 'chat'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5 text-accent-600" />
                  Nhắn tin
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('friends')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    messagesSub === 'friends'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 text-accent-600" />
                  Bạn bè & BXH Tuần
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('inbox')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    messagesSub === 'inbox'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Inbox className="h-3.5 w-3.5 text-accent-600" />
                  Hòm thư hệ thống
                  {unreadMailCount > 0 && (
                    <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {unreadMailCount > 99 ? '99+' : unreadMailCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('requests')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    messagesSub === 'requests'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <BellDot className="h-3.5 w-3.5 text-accent-600" />
                  Lời mời & Yêu cầu
                  {pendingCommunityRequestCount > 0 && (
                    <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {pendingCommunityRequestCount > 99 ? '99+' : pendingCommunityRequestCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {!isAuthenticated ? (
              renderAuthGate(
                'Đăng nhập để xem Tin nhắn & Hòm thư',
                'Trao đổi bài học trực tuyến, nhận quà từ hòm thư hệ thống và xác nhận lời mời lớp học.'
              )
            ) : messagesSub === 'chat' ? (
              <Suspense fallback={<LoadingSpinner label="Đang mở phòng trò chuyện..." />}>
                <LazyChatPage embedded />
              </Suspense>
            ) : messagesSub === 'friends' ? (
              <FriendsAndWeeklyPanel initialView={activeTab === 'weekly' ? 'weekly' : 'friends'} />
            ) : messagesSub === 'inbox' ? (
              <EmbeddedSystemInboxPanel onUnreadChange={setUnreadMailCount} />
            ) : (
              <CommunityRequestsPanel />
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
