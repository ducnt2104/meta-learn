import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  Ban,
  BookOpenCheck,
  Calendar,
  Check,
  Clock,
  Edit3,
  Flame,
  FlaskConical,
  Gift,
  GraduationCap,
  Lock,
  MessageCircle,
  Save,
  Settings,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { LoadingSpinner } from '@/components/EmptyState';
import { ChatGiftMlcModal } from '@/components/chat/ChatModals';
import { StudyPetWidget } from '@/components/shop/StudyPetWidget';
import { presenceLabelVi } from '@/components/social/FriendsAndWeeklyPanel';
import { AvatarRenderer, BadgeRenderer, TitleRenderer } from '@/effects/AvatarRenderer';
import { CATALOG_BY_CATEGORY, getBannerById } from '@/catalog';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';
import { getPublicProfileV6, type PublicProfileV6 } from '@/lib/apiV6ExamAi';
import {
  computeRpgLevel,
  formatCompactNumber,
  formatDateShort,
  formatExactNumber,
  roleLabel,
} from '@/lib/format';
import type { PublicProfileActivityDay } from '@/types';

type ProfileExtended = PublicProfileV6;

function build180DayGrid(raw: PublicProfileActivityDay[]): PublicProfileActivityDay[] {
  const map = new Map<string, PublicProfileActivityDay>();
  for (const d of raw) {
    if (d?.date) map.set(d.date, d);
  }
  const out: PublicProfileActivityDay[] = [];
  const today = new Date();
  for (let i = 179; i >= 0; i--) {
    const dt = new Date(today.getTime() - i * 86_400_000);
    const ymd = dt.toISOString().slice(0, 10);
    const hit = map.get(ymd);
    const count = hit?.count ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      hit?.level !== undefined
        ? hit.level
        : count === 0
        ? 0
        : count <= 1
        ? 1
        : count <= 3
        ? 2
        : count <= 6
        ? 3
        : 4;
    out.push({ date: ymd, count, level });
  }
  return out;
}

const HEATMAP_CELL_CLASS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-surface-muted border border-line/60',
  1: 'bg-emerald-200 dark:bg-emerald-900/70',
  2: 'bg-emerald-400 dark:bg-emerald-700',
  3: 'bg-emerald-500 dark:bg-emerald-500',
  4: 'bg-emerald-700 dark:bg-emerald-300',
};

export function PublicProfilePage() {
  const { id, userId, username } = useParams<{ id?: string; userId?: string; username?: string }>();
  const { user, isAuthenticated } = useAuth();
  const { wallet, effectToggles, isOwned } = useEconomy();
  const navigate = useNavigate();
  const toast = useToast();

  const resolvedUserId = id || userId;
  const targetKey = username || resolvedUserId || user?.id || '';

  const [profile, setProfile] = useState<ProfileExtended | null>(null);
  const [loading, setLoading] = useState(true);
  const [giftOpen, setGiftOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [privacyDraft, setPrivacyDraft] = useState<'public' | 'friends' | 'private'>('public');
  const [badgesDraft, setBadgesDraft] = useState<string[]>([]);
  const [savingBio, setSavingBio] = useState(false);
  const [, setExpansionRev] = useState(0);

  useEffect(() => subscribePhase2Expansion(() => setExpansionRev((r) => r + 1)), []);

  const isSelf = Boolean(
    user?.id &&
      (profile?.id === user.id ||
        (!username && !resolvedUserId) ||
        resolvedUserId === user.id ||
        (username && username.toLowerCase() === user.username.toLowerCase()))
  );

  const loadProfile = useCallback(async () => {
    if (!targetKey) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await getPublicProfileV6(targetKey);
      setProfile(res);
      setBioDraft(res.bio || '');
      const priv = res.privacy_mode || res.profile_privacy;
      setPrivacyDraft(
        priv === 'friends' || priv === 'friends_only'
          ? 'friends'
          : priv === 'private' || priv === 'hide_stats'
          ? 'private'
          : 'public'
      );
      setBadgesDraft(Array.isArray(res.showcased_badges) ? res.showcased_badges.slice(0, 5) : []);
    } catch {
      if (isSelf && user) {
        const selfExp = Math.max(0, Number(wallet.exp ?? 0));
        const lvl = computeRpgLevel(selfExp);
        setProfile({
          id: user.id,
          username: user.username,
          full_name: user.full_name,
          role: user.role,
          education_level: user.education_level,
          grade_level: user.grade_level,
          school_name: user.school_name,
          bio: '',
          profile_privacy: 'public',
          can_view_details: true,
          showcased_badges: [],
          elo_rating: 1000,
          online: true,
          presence_status: 'online',
          level: lvl.level,
          xp: lvl.exp,
          daily_streak: wallet.daily_streak || 0,
          total_exams_completed: 0,
          total_labs_completed: 0,
          total_mistakes_mastered: 0,
          equipped: wallet.equipped,
          activity_heatmap: [],
          joined_at: user.created_at,
        });
      } else {
        toast.error('Không tìm thấy hồ sơ người dùng này.');
        setProfile(null);
      }
    } finally {
      setLoading(false);
    }
  }, [targetKey, isSelf, user, wallet, toast]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const heatmapDays = useMemo(
    () => build180DayGrid(profile?.activity_heatmap || []),
    [profile?.activity_heatmap]
  );

  const totalActiveDays = useMemo(
    () => heatmapDays.filter((d) => d.count > 0).length,
    [heatmapDays]
  );

  const levelInfo = useMemo(() => computeRpgLevel(profile?.xp ?? 0), [profile?.xp]);

  const ownedBadges = useMemo(
    () => (CATALOG_BY_CATEGORY.badges || []).filter((b) => b.price === 0 || isOwned(b.id)),
    [isOwned]
  );

  const handleSaveBioAndPrivacy = async () => {
    setSavingBio(true);
    try {
      await api.patch('/api/auth/profile', {
        bio: bioDraft.trim(),
        profile_privacy: privacyDraft,
        showcased_badges: badgesDraft.slice(0, 5),
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              bio: bioDraft.trim(),
              profile_privacy: privacyDraft,
              showcased_badges: badgesDraft.slice(0, 5),
            }
          : prev
      );
      setEditingBio(false);
      toast.success('Đã cập nhật giới thiệu, quyền riêng tư & huy hiệu nổi bật!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
    } finally {
      setSavingBio(false);
    }
  };

  const handleFriendAction = async (
    action: 'request' | 'accept' | 'cancel' | 'unfriend' | 'block'
  ) => {
    if (!profile) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để kết bạn và tương tác.');
      navigate('/login');
      return;
    }
    setBusyAction(true);
    try {
      if (action === 'request') {
        const res = await api.post<{ status: string; friendship_id?: string; message?: string }>(
          '/api/friends/request',
          { target_user_id: profile.id }
        );
        setProfile((p) =>
          p ? { ...p, friendship_status: res.status || 'pending_sent', friendship_id: res.friendship_id } : p
        );
        toast.success(res.message || 'Đã gửi lời mời kết bạn!');
      } else if (action === 'accept' && profile.friendship_id) {
        await api.post(`/api/friends/${encodeURIComponent(profile.friendship_id)}/respond`, {
          action: 'accept',
        });
        setProfile((p) => (p ? { ...p, friendship_status: 'accepted' } : p));
        toast.success('Đã chấp nhận kết bạn!');
      } else if (action === 'cancel' && profile.friendship_id) {
        await api.post(`/api/friends/${encodeURIComponent(profile.friendship_id)}/respond`, {
          action: 'cancel',
        });
        setProfile((p) => (p ? { ...p, friendship_status: 'none', friendship_id: null } : p));
        toast.info('Đã hủy lời mời kết bạn.');
      } else if (action === 'unfriend') {
        await api.delete(`/api/friends/${encodeURIComponent(profile.id)}`);
        setProfile((p) => (p ? { ...p, friendship_status: 'none', friendship_id: null } : p));
        toast.info('Đã hủy kết bạn.');
      } else if (action === 'block') {
        await api.post('/api/friends/block', { target_user_id: profile.id });
        setProfile((p) => (p ? { ...p, friendship_status: 'blocked' } : p));
        toast.warning('Đã chặn người dùng này.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thực hiện thao tác lúc này.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleChallengeDuel = async () => {
    if (!profile) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để thách đấu 1v1.');
      navigate('/login');
      return;
    }
    setBusyAction(true);
    try {
      const res = await api.post<{ duel: { room_code: string } }>('/api/duels', {
        opponent_user_id: profile.id,
      });
      toast.success(`Đã tạo phòng Thách đấu 1v1 (${res.duel.room_code}) và gửi lời mời!`);
      navigate(`/duel/${res.duel.room_code}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo phòng thách đấu.');
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <LoadingSpinner label="Đang tải hồ sơ học tập..." />
      </Layout>
    );
  }

  if (!profile) {
    return (
      <Layout>
        <div className="card mx-auto max-w-lg p-8 text-center">
          <p className="text-base font-bold text-ink">Không tìm thấy hồ sơ</p>
          <p className="mt-1 text-xs text-ink-muted">
            Tài khoản có thể đã bị ẩn hoặc đường dẫn không hợp lệ.
          </p>
          <Link to="/dashboard" className="btn-accent mt-4 inline-flex text-xs">
            Về Tổng quan
          </Link>
        </div>
      </Layout>
    );
  }

  const equippedBannerId = profile.equipped?.banner;
  const legacyBanner = equippedBannerId ? getBannerById(equippedBannerId) : undefined;
  const p2Banner =
    !legacyBanner && equippedBannerId && isPhase2ItemId(equippedBannerId)
      ? resolvePhase2VisualMeta(equippedBannerId)
      : undefined;
  const bannerName = legacyBanner?.name ?? p2Banner?.name;
  const bannerStyle: React.CSSProperties = legacyBanner
    ? {
        backgroundImage: `linear-gradient(125deg, ${legacyBanner.config.colors[0]}, ${legacyBanner.config.colors[1]}, ${legacyBanner.config.colors[2]})`,
        color: legacyBanner.config.textColor,
      }
    : p2Banner
    ? {
        backgroundImage: `linear-gradient(125deg, ${p2Banner.colors[0]}, ${p2Banner.colors[1]}, ${p2Banner.colors[2]})`,
        color: '#FFFFFF',
      }
    : {
        backgroundImage: 'linear-gradient(125deg, #1E3A8A, #4F46E5, #0EA5E9)',
        color: '#FFFFFF',
      };

  const resolvedPetId =
    profile.pet_id ?? profile.pet ?? profile.pet_state?.pet_id ?? profile.equipped?.pet_id;
  const resolvedPetBuffs = profile.petBuffs ?? profile.pet_buffs ?? null;
  const presence = presenceLabelVi(profile.presence_status, profile.online);
  const displayedBadges = Array.from(
    new Set([
      ...(profile.equipped?.badge ? [profile.equipped.badge] : []),
      ...(profile.showcased_badges || []),
    ])
  ).slice(0, 5);
  const canViewDetails = profile.can_view_details !== false;

  return (
    <Layout>
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Hero Banner Card */}
        <section className="card overflow-hidden">
          <div style={bannerStyle} className="relative h-32 px-5 py-4 sm:h-40 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">
                <span className={`h-2 w-2 rounded-full ${presence.dotCls}`} />
                {presence.label}
              </span>
              {bannerName && (
                <span className="rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {bannerName}
                </span>
              )}
            </div>
          </div>

          <div className="relative bg-surface px-5 pb-6 pt-3 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
                <div className="-mt-14 shrink-0 self-start rounded-full border-4 border-surface bg-surface p-0.5 shadow-lg sm:-mt-16">
                  <AvatarRenderer
                    size={88}
                    avatarId={profile.equipped?.avatar}
                    frameId={profile.equipped?.avatar_frame}
                    customAvatarUrl={profile.equipped?.custom_avatar_url}
                    showFrame={effectToggles.avatarFrames}
                    alt={profile.full_name || profile.username}
                  />
                </div>

                <div className="min-w-0 space-y-1.5 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="break-words text-xl font-bold leading-tight text-ink sm:text-2xl">
                      {profile.full_name || profile.username}
                    </h1>
                    {profile.equipped?.badge && (
                      <span className="inline-flex shrink-0 items-center" title="Huy hiệu chính">
                        <BadgeRenderer badgeId={profile.equipped.badge} size={22} />
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                    <span className="font-mono font-medium text-ink-secondary">
                      @{profile.username}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{roleLabel(profile.role)}</span>
                    {profile.grade_level && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3.5 w-3.5" />
                          {profile.grade_level}
                        </span>
                      </>
                    )}
                    {profile.school_name && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{profile.school_name}</span>
                      </>
                    )}
                  </div>

                  {profile.equipped?.title && (
                    <div className="pt-0.5">
                      <TitleRenderer titleId={profile.equipped.title} size="sm" />
                    </div>
                  )}

                  {profile.bio && (
                    <p className="max-w-xl pt-1 text-xs leading-relaxed text-ink-secondary">
                      {profile.bio}
                    </p>
                  )}

                  {/* Showcased Badges (3-5) */}
                  {displayedBadges.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                        Huy hiệu nổi bật:
                      </span>
                      {displayedBadges.map((bid) => (
                        <span
                          key={bid}
                          className="inline-flex items-center rounded-lg border border-line bg-surface-muted/50 px-1.5 py-0.5"
                          title={bid}
                        >
                          <BadgeRenderer badgeId={bid} size={18} />
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2 sm:pt-1">
                {isSelf ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditingBio((v) => !v)}
                      className="btn-secondary min-h-[38px] text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Bio & Riêng tư
                    </button>
                    <Link to="/shop" className="btn-accent min-h-[38px] text-xs">
                      <Sparkles className="h-3.5 w-3.5" /> Tùy biến hồ sơ
                    </Link>
                    <Link to="/settings?tab=profile" className="btn-secondary min-h-[38px] text-xs">
                      <Settings className="h-3.5 w-3.5" /> Cài đặt
                    </Link>
                  </>
                ) : (
                  <>
                    {profile.friendship_status === 'accepted' ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFriendAction('unfriend')}
                        className="btn-secondary min-h-[38px] text-xs text-emerald-600 dark:text-emerald-400"
                        title="Bấm để hủy kết bạn"
                      >
                        <UserCheck className="h-3.5 w-3.5" /> Bạn bè
                      </button>
                    ) : profile.friendship_status === 'pending_sent' ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFriendAction('cancel')}
                        className="btn-secondary min-h-[38px] text-xs"
                      >
                        <Clock className="h-3.5 w-3.5" /> Hủy lời mời
                      </button>
                    ) : profile.friendship_status === 'pending_received' ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFriendAction('accept')}
                        className="btn-accent min-h-[38px] text-xs"
                      >
                        <Check className="h-3.5 w-3.5" /> Chấp nhận kết bạn
                      </button>
                    ) : profile.friendship_status !== 'blocked' ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFriendAction('request')}
                        className="btn-accent min-h-[38px] text-xs"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Kết bạn
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => navigate(`/chat?dm=${encodeURIComponent(profile.id)}`)}
                      className="btn-secondary min-h-[38px] text-xs"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-accent-600" /> Nhắn tin
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleChallengeDuel()}
                      className="btn-secondary min-h-[38px] text-xs"
                    >
                      <Swords className="h-3.5 w-3.5 text-fuchsia-600" /> Thách đấu 1v1
                    </button>
                    <button
                      type="button"
                      onClick={() => setGiftOpen(true)}
                      className="btn-secondary min-h-[38px] text-xs"
                    >
                      <Gift className="h-3.5 w-3.5 text-amber-500" /> Lì xì MLC
                    </button>
                    {profile.friendship_status !== 'blocked' && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleFriendAction('block')}
                        title="Chặn người dùng"
                        className="btn-ghost min-h-[38px] px-2.5 text-xs text-rose-600"
                      >
                        <Ban className="h-3.5 w-3.5" /> Chặn
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Inline Bio, Privacy & Showcased Badges Editor for Self */}
            {isSelf && editingBio && (
              <div className="mt-4 space-y-3 rounded-2xl border border-accent-500/35 bg-surface-muted/40 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-ink">Chỉnh sửa Bio, Quyền riêng tư & 5 Huy hiệu nổi bật</p>
                  <button
                    type="button"
                    onClick={() => setEditingBio(false)}
                    className="rounded p-1 text-ink-muted hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  placeholder="Viết giới thiệu ngắn về mục tiêu học tập, môn yêu thích..."
                  className="input text-xs"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-ink-secondary">
                    <Shield className="h-3.5 w-3.5 text-accent-600" /> Quyền riêng tư thống kê:
                  </span>
                  {(
                    [
                      { id: 'public', label: 'Công khai' },
                      { id: 'friends', label: 'Chỉ bạn bè' },
                      { id: 'private', label: 'Riêng tư' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrivacyDraft(opt.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        privacyDraft === opt.id
                          ? 'border-accent-600 bg-accent-600 text-white'
                          : 'border-line bg-surface text-ink-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {ownedBadges.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-ink-secondary">
                      Chọn tối đa 5 huy hiệu nổi bật ({badgesDraft.length}/5):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ownedBadges.slice(0, 16).map((b) => {
                        const selected = badgesDraft.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              setBadgesDraft((prev) =>
                                prev.includes(b.id)
                                  ? prev.filter((x) => x !== b.id)
                                  : prev.length < 5
                                  ? [...prev, b.id]
                                  : prev
                              )
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                              selected
                                ? 'border-accent-500 bg-accent-500/15 text-ink'
                                : 'border-line bg-surface text-ink-muted'
                            }`}
                          >
                            <BadgeRenderer badgeId={b.id} size={16} />
                            <span>{b.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingBio}
                    onClick={() => void handleSaveBioAndPrivacy()}
                    className="btn-accent min-h-[38px] px-4 text-xs font-bold"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingBio ? 'Đang lưu...' : 'Lưu hồ sơ'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {!canViewDetails ? (
          <div className="card space-y-2 p-8 text-center">
            <Lock className="mx-auto h-8 w-8 text-ink-muted" />
            <p className="text-sm font-bold text-ink">Hồ sơ chi tiết đang ở chế độ riêng tư</p>
            <p className="text-xs text-ink-muted">
              {profile.profile_privacy === 'friends' || profile.privacy_mode === 'friends_only'
                ? 'Hãy kết bạn để xem thống kê học tập và biểu đồ chăm chỉ của người dùng này.'
                : 'Người dùng này đang ẩn thống kê học tập chi tiết.'}
            </p>
          </div>
        ) : (
          <>
            {/* Stats + Study Pet */}
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
              <section className="grid grid-cols-2 gap-3">
                <div className="card p-4">
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                    <Flame className="h-4 w-4 text-orange-500" /> Chuỗi ngày học
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {profile.daily_streak || 0} ngày
                  </p>
                </div>

                <div className="card space-y-1.5 p-4">
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                    <Trophy className="h-4 w-4 text-amber-500" /> Cấp độ & XH Tuần
                  </p>
                  <div className="flex items-baseline justify-between">
                    <p className="font-mono text-2xl font-bold tabular-nums text-accent-600">
                      Lv.{levelInfo.level}
                    </p>
                    {profile.weekly_rank ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        Top #{profile.weekly_rank}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] font-medium tabular-nums text-ink-muted">
                    {formatCompactNumber(levelInfo.exp)} EXP · {levelInfo.progressPct.toFixed(0)}%
                  </p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-accent-600 transition-all duration-300"
                      style={{ width: `${levelInfo.progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="card p-4">
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                    <Award className="h-4 w-4 text-emerald-500" /> Đề & Điểm TB
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {formatCompactNumber(profile.total_exams_completed ?? 0)} đề
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Điểm TB:{' '}
                    <strong className="font-mono text-ink">
                      {(profile.avg_score ?? 0).toFixed(2)}
                    </strong>
                  </p>
                </div>

                <div className="card p-4">
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                    <Swords className="h-4 w-4 text-fuchsia-500" /> Elo 1v1 & Lab
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {profile.elo_rating ?? 1000}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {profile.duel_wins ?? 0}T / {profile.duel_losses ?? 0}B ·{' '}
                    <FlaskConical className="inline h-3 w-3 text-sky-500" />{' '}
                    {formatCompactNumber(profile.total_labs_completed ?? 0)} Lab
                  </p>
                </div>
              </section>

              <StudyPetWidget
                variant="card"
                readOnly={!isSelf}
                externalPetId={resolvedPetId}
                externalPetState={profile.pet_state}
                externalBuffs={resolvedPetBuffs}
                externalStreak={profile.daily_streak || 0}
                onOpenPetShop={isSelf ? () => navigate('/shop?tab=pets') : undefined}
              />
            </div>

            {/* Real Achievements Showcase */}
            {profile.achievements && profile.achievements.length > 0 && (
              <section className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    Thành tựu học tập ({profile.achievements.filter((a) => a.unlocked).length}/
                    {profile.achievements.length})
                  </h2>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {profile.achievements.map((ach) => {
                    const pct = Math.min(
                      100,
                      Math.round((ach.progress / Math.max(1, ach.target)) * 100)
                    );
                    return (
                      <div
                        key={ach.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          ach.unlocked
                            ? 'border-amber-400/50 bg-amber-50/45 dark:border-amber-800/60 dark:bg-amber-950/25'
                            : 'border-line bg-surface-muted/35 opacity-80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-ink">{ach.title}</p>
                          {ach.unlocked ? (
                            <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Đạt
                            </span>
                          ) : (
                            <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                              {ach.progress}/{ach.target}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                          {ach.description}
                        </p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className={`h-full rounded-full ${
                              ach.unlocked ? 'bg-amber-500' : 'bg-accent-500/60'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 180-Day GitHub-style Study Activity Heatmap */}
            <section className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                    <Calendar className="h-4 w-4 text-emerald-600" />
                    Biểu đồ nhiệt chăm chỉ (180 ngày gần nhất)
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {totalActiveDays} ngày có hoạt động luyện đề, học Pomodoro hoặc thực hành mô phỏng.
                    {profile.joined_at ? ` · Tham gia từ ${formatDateShort(profile.joined_at)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-ink-muted">
                  <span>Ít</span>
                  {([0, 1, 2, 3, 4] as const).map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-3 w-3 rounded-[3px] ${HEATMAP_CELL_CLASS[lvl]}`}
                    />
                  ))}
                  <span>Nhiều</span>
                </div>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="grid min-w-[540px] grid-flow-col grid-rows-7 gap-1">
                  {heatmapDays.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.count} hoạt động học tập`}
                      className={`h-3.5 w-3.5 rounded-[3px] transition-transform hover:scale-125 ${
                        HEATMAP_CELL_CLASS[day.level ?? 0]
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpenCheck className="h-3.5 w-3.5 text-accent-600" />
                  Mỗi ngày ôn luyện đều giúp giữ chuỗi và nâng cấp Thú cưng (Lv.1 → Lv.50).
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-secondary">
                  <Star className="h-3.5 w-3.5 text-amber-500" />
                  Link công khai: /u/{profile.username}
                </span>
              </div>
            </section>
          </>
        )}
      </div>

      {!isSelf && (
        <ChatGiftMlcModal
          open={giftOpen}
          recipientId={profile.id}
          recipientName={profile.full_name || profile.username}
          onClose={() => setGiftOpen(false)}
        />
      )}
    </Layout>
  );
}
