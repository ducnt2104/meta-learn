import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Check,
  Clock,
  Crown,
  ExternalLink,
  Flame,
  Loader2,
  Lock,
  MessageCircle,
  Sparkles,
  Star,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { AvatarRenderer, BadgeRenderer, TitleRenderer } from '@/effects/AvatarRenderer';
import { StudyPetWidget } from '@/components/shop/StudyPetWidget';
import { getBannerById } from '@/catalog';
import { isPhase2ItemId, resolvePhase2VisualMeta } from '@/catalog/phase2ExpansionLoader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';
import { getPublicProfileV6, type PublicProfileV6 } from '@/lib/apiV6ExamAi';
import { computeRpgLevel, formatCompactNumber, roleLabel } from '@/lib/format';
import { presenceLabelVi } from '@/components/social/FriendsAndWeeklyPanel';

export interface QuickProfileDrawerProps {
  open: boolean;
  userIdOrUsername: string | null;
  onClose: () => void;
  onOpenDmChannel?: (channelId: string) => void;
}

export function QuickProfileDrawer({
  open,
  userIdOrUsername,
  onClose,
  onOpenDmChannel,
}: QuickProfileDrawerProps) {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [profile, setProfile] = useState<PublicProfileV6 | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !userIdOrUsername) {
      setProfile(null);
      setError('');
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    void getPublicProfileV6(userIdOrUsername)
      .then((res) => {
        if (alive) setProfile(res);
      })
      .catch(() => {
        if (alive) setError('Không thể tải hồ sơ người dùng này lúc này.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, userIdOrUsername]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !userIdOrUsername || typeof document === 'undefined') return null;

  const isSelf = Boolean(user?.id && profile?.id === user.id);
  const canViewDetails = profile?.can_view_details !== false;
  const levelInfo = computeRpgLevel(profile?.xp ?? 0);
  const pres = presenceLabelVi(profile?.presence_status, profile?.online);

  const bannerId = profile?.equipped?.banner;
  const legacyBanner = bannerId ? getBannerById(bannerId) : undefined;
  const p2Banner =
    !legacyBanner && bannerId && isPhase2ItemId(bannerId)
      ? resolvePhase2VisualMeta(bannerId)
      : undefined;
  const bannerStyle: React.CSSProperties = legacyBanner
    ? {
        backgroundImage: `linear-gradient(125deg, ${legacyBanner.config.colors[0]}, ${legacyBanner.config.colors[1]}, ${legacyBanner.config.colors[2]})`,
      }
    : p2Banner
    ? {
        backgroundImage: `linear-gradient(125deg, ${p2Banner.colors[0]}, ${p2Banner.colors[1]}, ${p2Banner.colors[2]})`,
      }
    : {
        backgroundImage: 'linear-gradient(125deg, #1E3A8A, #4F46E5, #0EA5E9)',
      };

  const handleFriendAction = async (action: 'request' | 'accept') => {
    if (!profile) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để kết bạn.');
      onClose();
      navigate('/login');
      return;
    }
    setBusyAction(action);
    try {
      if (action === 'request') {
        const res = await api.post<{ status: string; friendship_id?: string; message?: string }>(
          '/api/friends/request',
          { target_user_id: profile.id }
        );
        setProfile((p) =>
          p
            ? {
                ...p,
                friendship_status: res.status || 'pending_sent',
                friendship_id: res.friendship_id,
              }
            : p
        );
        toast.success(res.message || 'Đã gửi lời mời kết bạn!');
      } else if (action === 'accept' && profile.friendship_id) {
        await api.post(`/api/friends/${encodeURIComponent(profile.friendship_id)}/respond`, {
          action: 'accept',
        });
        setProfile((p) => (p ? { ...p, friendship_status: 'accepted' } : p));
        toast.success(`Đã kết bạn với ${profile.full_name}!`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể thực hiện thao tác lúc này.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartDm = async () => {
    if (!profile) return;
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để nhắn tin.');
      onClose();
      navigate('/login');
      return;
    }
    setBusyAction('dm');
    try {
      const res = await api.post<{ channel?: { id: string }; id?: string }>(
        `/api/chat/dm/${encodeURIComponent(profile.id)}`,
        {}
      );
      const cid = res.channel?.id || res.id;
      onClose();
      if (cid && onOpenDmChannel) {
        onOpenDmChannel(cid);
      } else if (cid) {
        navigate(`/chat?channel=${encodeURIComponent(cid)}`);
      } else {
        navigate(`/community?tab=chat&dm=${encodeURIComponent(profile.id)}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể mở cuộc trò chuyện lúc này.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleViewFullProfile = () => {
    if (!profile) return;
    onClose();
    if (profile.username) {
      navigate(`/u/${encodeURIComponent(profile.username)}`);
    } else {
      navigate(`/profile/${encodeURIComponent(profile.id)}`);
    }
  };

  const unlockedAchievements = (profile?.achievements || []).filter((a) => a.unlocked);
  const resolvedPetId = profile?.equipped?.pet_id || profile?.pet_id || profile?.pet || null;

  return createPortal(
    <div
      className="fixed inset-0 z-[98] flex justify-end bg-zinc-950/55 backdrop-blur-[2px] transition-opacity"
      role="dialog"
      aria-modal="true"
      aria-label="Hồ sơ nhanh thành viên"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-line bg-surface shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Hồ sơ thành viên
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng hồ sơ nhanh"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-20 text-xs text-ink-muted">
              <Loader2 className="h-6 w-6 animate-spin text-accent-600" />
              <span>Đang tải hồ sơ trực tiếp...</span>
            </div>
          ) : error || !profile ? (
            <div className="p-6 text-center text-xs text-ink-muted">
              <p className="font-semibold text-ink">{error || 'Không tìm thấy người dùng.'}</p>
            </div>
          ) : (
            <div className="space-y-4 pb-6">
              {/* Animated Cover Banner */}
              <div className="relative h-32 w-full overflow-hidden" style={bannerStyle}>
                <div
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.45), transparent 55%), radial-gradient(circle at 80% 80%, rgba(255,255,255,0.28), transparent 50%)',
                  }}
                />
                <div className="absolute right-3 top-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm`}
                  >
                    <span className={`h-2 w-2 rounded-full ${pres.dotCls}`} />
                    {profile.presence_label || pres.label}
                  </span>
                </div>
              </div>

              {/* Avatar + Identity */}
              <div className="px-5">
                <div className="-mt-12 flex items-end justify-between gap-3">
                  <div className="rounded-full bg-surface p-1 shadow-lg">
                    <AvatarRenderer
                      size={74}
                      avatarId={profile.equipped?.avatar}
                      frameId={profile.equipped?.avatar_frame}
                      customAvatarUrl={profile.equipped?.custom_avatar_url}
                      showFrame
                      alt={profile.full_name}
                    />
                  </div>
                  <span className="rounded-full bg-accent-600/15 px-2.5 py-1 font-mono text-xs font-bold text-accent-600 dark:text-accent-400">
                    Lv.{levelInfo.level}
                  </span>
                </div>

                <div className="mt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-ink">{profile.full_name}</h3>
                    {profile.equipped?.badge && (
                      <BadgeRenderer badgeId={profile.equipped.badge} size={18} />
                    )}
                  </div>
                  <p className="text-xs text-ink-muted">
                    @{profile.username} · {roleLabel(profile.role)}
                    {profile.grade_level ? ` · Lớp ${profile.grade_level}` : ''}
                    {profile.school_name ? ` · ${profile.school_name}` : ''}
                  </p>
                  {profile.equipped?.title && (
                    <div className="mt-1.5">
                      <TitleRenderer titleId={profile.equipped.title} size="sm" />
                    </div>
                  )}
                  {profile.bio && (
                    <p className="mt-2 rounded-xl border border-line bg-surface-muted/40 px-3 py-2 text-xs text-ink-secondary">
                      {profile.bio}
                    </p>
                  )}
                </div>

                {/* Primary Actions */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {!isSelf && (
                    <>
                      {profile.friendship_status === 'accepted' ? (
                        <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          <UserCheck className="h-3.5 w-3.5" /> Bạn bè
                        </span>
                      ) : profile.friendship_status === 'pending_sent' ? (
                        <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-surface-muted px-3 text-xs font-medium text-ink-muted">
                          <Clock className="h-3.5 w-3.5" /> Đã gửi lời mời
                        </span>
                      ) : profile.friendship_status === 'pending_received' ? (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleFriendAction('accept')}
                          className="btn-accent min-h-[36px] flex-1 px-3 text-xs"
                        >
                          <Check className="h-3.5 w-3.5" /> Chấp nhận kết bạn
                        </button>
                      ) : profile.friendship_status !== 'blocked' ? (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleFriendAction('request')}
                          className="btn-accent min-h-[36px] flex-1 px-3 text-xs"
                        >
                          {busyAction === 'request' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="h-3.5 w-3.5" />
                          )}
                          Kết bạn
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleStartDm()}
                        className="btn-secondary min-h-[36px] flex-1 px-3 text-xs"
                      >
                        {busyAction === 'dm' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MessageCircle className="h-3.5 w-3.5 text-accent-600" />
                        )}
                        Nhắn tin
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={handleViewFullProfile}
                    className="btn-secondary min-h-[36px] w-full px-3 text-xs font-semibold"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Xem trang cá nhân đầy đủ
                  </button>
                </div>

                {/* Showcased Badges */}
                {profile.showcased_badges && profile.showcased_badges.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    {profile.showcased_badges.slice(0, 5).map((bid) => (
                      <div
                        key={bid}
                        className="inline-flex items-center rounded-lg border border-line bg-surface-muted/40 p-1.5"
                      >
                        <BadgeRenderer badgeId={bid} size={20} />
                      </div>
                    ))}
                  </div>
                )}

                {/* Stats & Achievements (respecting Privacy) */}
                {!canViewDetails ? (
                  <div className="mt-4 rounded-2xl border border-line bg-surface-muted/40 p-5 text-center">
                    <Lock className="mx-auto h-6 w-6 text-ink-muted" />
                    <p className="mt-2 text-xs font-semibold text-ink">
                      Thống kê học tập đang ở chế độ riêng tư
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {profile.privacy_mode === 'friends_only' ||
                      profile.profile_privacy === 'friends'
                        ? 'Kết bạn để xem thành tích và biểu đồ học tập.'
                        : 'Người dùng đã ẩn thống kê học tập chi tiết.'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
                        <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                          <Flame className="h-3.5 w-3.5 text-orange-500" /> Chuỗi ngày học
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-ink">
                          {profile.daily_streak || 0} ngày
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
                        <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                          <Award className="h-3.5 w-3.5 text-emerald-500" /> Đề đã làm
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-ink">
                          {formatCompactNumber(profile.total_exams_completed ?? 0)} đề
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
                        <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                          <Star className="h-3.5 w-3.5 text-amber-500" /> Điểm trung bình
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-ink">
                          {(profile.avg_score ?? 0).toFixed(2)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-surface-muted/35 p-3">
                        <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                          <Swords className="h-3.5 w-3.5 text-fuchsia-500" /> Điểm Elo 1v1
                        </p>
                        <p className="mt-1 font-mono text-lg font-bold text-ink">
                          {profile.elo_rating ?? 1000}
                        </p>
                      </div>
                    </div>

                    {/* Study Pet Mini Preview */}
                    {resolvedPetId && (
                      <StudyPetWidget
                        variant="card"
                        readOnly
                        externalPetId={resolvedPetId}
                        externalPetState={profile.pet_state}
                        externalStreak={profile.daily_streak || 0}
                      />
                    )}

                    {/* Achievements */}
                    {unlockedAchievements.length > 0 && (
                      <div className="space-y-2">
                        <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                          <Trophy className="h-3.5 w-3.5 text-amber-500" />
                          Thành tựu đã mở khóa ({unlockedAchievements.length})
                        </p>
                        <div className="grid gap-1.5">
                          {unlockedAchievements.slice(0, 6).map((ach) => (
                            <div
                              key={ach.id}
                              className="flex items-center gap-2.5 rounded-xl border border-amber-400/35 bg-amber-50/40 px-3 py-2 text-xs dark:border-amber-800/40 dark:bg-amber-950/20"
                            >
                              {ach.icon === 'crown' ? (
                                <Crown className="h-4 w-4 shrink-0 text-amber-500" />
                              ) : (
                                <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                              )}
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-ink">{ach.title}</p>
                                <p className="truncate text-[11px] text-ink-muted">
                                  {ach.description}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}
