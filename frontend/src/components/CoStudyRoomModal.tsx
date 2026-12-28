import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Headphones,
  Loader2,
  LogOut,
  Music2,
  Pause,
  Play,
  Send,
  Sparkles,
  Timer,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AvatarRenderer } from '@/effects/AvatarRenderer';
import { StudyPetRenderer } from '@/effects/StudyPetRenderer';
import { AMBIENT_MODES_META, getFocusBgmCatalog16, type AmbientDspMode } from '@/effects/bgmEngine';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthToken } from '@/lib/api';
import {
  createCoStudyRoomV6,
  joinCoStudyRoomV6,
  listMyFriendsLite,
  listMyStudyGroups,
  sendCoStudyInviteToFriend,
  triggerGroupPomodoro,
  type CoStudyRoomV6,
  type FriendLiteItem,
  type StudyGroupPomodoroSummary,
} from '@/lib/apiV6Admin';
import { formatDurationSeconds } from '@/lib/format';
import { realtimeWs } from '@/lib/ws';

export interface CoStudyRoomModalProps {
  open: boolean;
  onClose: () => void;
  activeRoom: CoStudyRoomV6 | null;
  secondsLeft: number;
  running: boolean;
  mode: 'focus' | 'break';
  focusMinutes: number;
  goalTopic: string;
  onRoomJoined: (room: CoStudyRoomV6) => void;
  onLeaveRoom: () => void;
  onToggleRunning: () => void;
  onSyncFromGroupPomodoro?: (endsAtMs: number, topic: string) => void;
}

const DURATION_OPTIONS = [15, 25, 45, 50, 90];

export function CoStudyRoomModal({
  open,
  onClose,
  activeRoom,
  secondsLeft,
  running,
  mode,
  focusMinutes,
  goalTopic,
  onRoomJoined,
  onLeaveRoom,
  onToggleRunning,
  onSyncFromGroupPomodoro,
}: CoStudyRoomModalProps) {
  const { user } = useAuth();
  const { wallet, isOwned } = useEconomy();
  const audio = useAudioOptional();
  const toast = useToast();

  const [tab, setTab] = useState<'room' | 'groups' | 'invite'>('room');
  const [topicDraft, setTopicDraft] = useState(goalTopic || '');
  const [durationDraft, setDurationDraft] = useState(focusMinutes || 25);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const [groups, setGroups] = useState<StudyGroupPomodoroSummary[]>([]);
  const [friends, setFriends] = useState<FriendLiteItem[]>([]);
  const [loadingSocial, setLoadingSocial] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [livePresence, setLivePresence] = useState<Record<string, string>>({});

  const bgmTracks = useMemo(() => {
    const all = getFocusBgmCatalog16();
    return all.filter((b) => b.price === 0 || isOwned(b.id));
  }, [isOwned]);

  const loadGroupsAndFriends = useCallback(async () => {
    if (!getAuthToken()) return;
    setLoadingSocial(true);
    try {
      const [gRes, fRes] = await Promise.allSettled([listMyStudyGroups(), listMyFriendsLite()]);
      if (gRes.status === 'fulfilled') setGroups(gRes.value);
      if (fRes.status === 'fulfilled') setFriends(fRes.value);
    } finally {
      setLoadingSocial(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setTopicDraft((prev) => prev || goalTopic || '');
    void loadGroupsAndFriends();

    const unsubPresence = realtimeWs.on<{ user_id?: string; activity?: string }>(
      'presence:update',
      (payload) => {
        if (payload?.user_id && payload.activity) {
          setLivePresence((prev) => ({ ...prev, [payload.user_id!]: payload.activity! }));
        }
      }
    );

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsubPresence();
      window.removeEventListener('keydown', onKey);
    };
  }, [open, goalTopic, loadGroupsAndFriends, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const handleCreateRoom = async () => {
    if (!getAuthToken()) {
      toast.info('Vui lòng đăng nhập để tạo Phòng Học Chung.');
      return;
    }
    setBusy(true);
    try {
      const res = await createCoStudyRoomV6({
        title: topicDraft.trim() || undefined,
        duration_minutes: durationDraft,
      });
      onRoomJoined(res.room);
      navigator.clipboard?.writeText(res.room.room_code).catch(() => {});
      toast.success(`Đã mở Phòng Học Chung (${res.room.room_code}) — đã sao chép mã mời!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể tạo phòng lúc này.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    if (!getAuthToken()) {
      toast.info('Vui lòng đăng nhập để tham gia Phòng Học Chung.');
      return;
    }
    setBusy(true);
    try {
      const res = await joinCoStudyRoomV6(cleaned);
      onRoomJoined(res.room);
      setJoinCode('');
      toast.success(`Đã vào phòng "${res.room.title}" cùng ${res.room.participants.length} bạn!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tìm thấy mã phòng này.');
    } finally {
      setBusy(false);
    }
  };

  const handleGroupPomodoro = async (
    g: StudyGroupPomodoroSummary,
    action: 'start' | 'join'
  ) => {
    setBusy(true);
    try {
      const pomo = await triggerGroupPomodoro(g.id, {
        action,
        duration_minutes: durationDraft,
        topic: topicDraft.trim() || `Học tập trung cùng ${g.name}`,
      });
      const endsAt = pomo?.ends_at_ms || Date.now() + durationDraft * 60_000;
      onSyncFromGroupPomodoro?.(endsAt, pomo?.topic || g.name);
      toast.success(
        action === 'start'
          ? `Đã bật đồng hồ học chung cho nhóm "${g.name}"!`
          : `Đã đồng bộ phiên tập trung cùng nhóm "${g.name}"!`
      );
      void loadGroupsAndFriends();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đồng bộ đồng hồ nhóm.');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteFriend = async (f: FriendLiteItem) => {
    if (!activeRoom) {
      toast.info('Hãy tạo hoặc vào một Phòng Học Chung trước khi gửi lời mời.');
      return;
    }
    setInvitingId(f.user_id);
    try {
      await sendCoStudyInviteToFriend(
        f.user_id,
        activeRoom.room_code,
        activeRoom.title,
        activeRoom.duration_minutes
      );
      setInvitedIds((prev) => ({ ...prev, [f.user_id]: true }));
      toast.success(`Đã gửi lời mời học chung tới ${f.full_name}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gửi lời mời lúc này.');
    } finally {
      setInvitingId(null);
    }
  };

  const handleCopyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.room_code).catch(() => {});
    setCopied(true);
    toast.success(`Đã sao chép mã phòng ${activeRoom.room_code}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleToggleLofi = () => {
    if (!audio) return;
    if (audio.isPlaying) {
      audio.pauseAudio();
    } else {
      const lofiTrack =
        bgmTracks.find((b) => b.id.includes('lofi')) || bgmTracks[0];
      audio.playBgm(lofiTrack?.id || audio.activeBgmPackId);
    }
  };

  const activeParticipants = activeRoom?.participants || [];

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[96] flex items-end justify-center bg-zinc-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Phòng Học Chung Pomodoro"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-surface text-xs text-ink shadow-2xl sm:max-w-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-accent-600/10 via-surface to-emerald-500/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-600 text-white shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">Phòng Học Chung Pomodoro</h2>
              <p className="text-[11px] text-ink-muted">
                Đồng bộ đồng hồ tập trung, nhạc Lo-fi thư giãn và Linh thú học tập cùng bạn bè
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng Phòng Học Chung"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Synced Timer + Shared Lo-fi Control Strip */}
        <div className="grid gap-3 border-b border-line bg-surface-muted/35 px-5 py-3.5 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <Timer className={`h-5 w-5 ${running ? 'text-emerald-500' : 'text-accent-600'}`} />
              <div>
                <p className="font-mono text-xl font-extrabold tabular-nums text-ink">
                  {formatDurationSeconds(secondsLeft)}
                </p>
                <p className="text-[10px] font-semibold text-ink-muted">
                  {mode === 'focus' ? 'Đang tập trung sâu' : 'Đang nghỉ ngắn'}
                  {activeRoom ? ` · Mã ${activeRoom.room_code}` : ' · Học cá nhân'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleRunning}
              className="btn-accent h-9 px-3.5 text-xs font-semibold"
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? 'Tạm dừng' : 'Bắt đầu'}
            </button>
          </div>

          {audio && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                  <Headphones className="h-3.5 w-3.5 text-accent-600" />
                  Nhạc Lo-fi Học Chung
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <select
                    value={audio.activeBgmPackId}
                    onChange={(e) => audio.playBgm(e.target.value)}
                    aria-label="Chọn nhạc Lo-fi học chung"
                    className="input h-7 max-w-[155px] px-2 py-0.5 text-[10px]"
                  >
                    {bgmTracks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={audio.ambientMode}
                    onChange={(e) => audio.setAmbientMode(e.target.value as AmbientDspMode)}
                    aria-label="Âm thanh môi trường"
                    className="input h-7 max-w-[100px] px-1.5 py-0.5 text-[10px]"
                  >
                    {AMBIENT_MODES_META.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleLofi}
                className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition-colors ${
                  audio.isPlaying
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-line bg-surface-muted text-ink hover:bg-surface'
                }`}
              >
                {audio.isPlaying ? <Volume2 className="h-3.5 w-3.5" /> : <Music2 className="h-3.5 w-3.5" />}
                {audio.isPlaying ? 'Đang phát' : 'Bật Lo-fi'}
              </button>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 border-b border-line px-5 pt-3 pb-2">
          {(
            [
              { id: 'room', label: activeRoom ? `Phòng hiện tại (${activeParticipants.length})` : 'Tạo / Vào Phòng', icon: Sparkles },
              { id: 'groups', label: `Nhóm học của tôi (${groups.length})`, icon: Users },
              { id: 'invite', label: `Mời bạn bè (${friends.length})`, icon: UserPlus },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? 'bg-accent-600 text-white'
                    : 'bg-surface-muted/60 text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {tab === 'room' && (
            <>
              {activeRoom ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-50/40 p-4 dark:border-emerald-700/50 dark:bg-emerald-950/25">
                    <div>
                      <p className="text-sm font-bold text-ink">{activeRoom.title}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        Hoàn thành cùng nhau nhận thêm thưởng +30 MLC & +50 EXP Linh thú!
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-accent-600 px-3 py-1.5 font-mono text-xs font-bold text-white hover:bg-accent-700"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        MÃ: {activeRoom.room_code}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('invite')}
                        className="btn-secondary h-8 px-3 text-xs"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Mời bạn
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="btn-ghost h-8 px-2.5 text-xs text-rose-600"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Rời phòng
                      </button>
                    </div>
                  </div>

                  {/* Live Participants + Equipped Study Pets Grid */}
                  <div>
                    <h3 className="mb-2.5 text-xs font-bold text-ink">
                      Thành viên đang tập trung ({activeParticipants.length})
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {activeParticipants.map((p) => {
                        const isSelf = user?.id === p.user_id;
                        const petId = isSelf ? wallet.equipped.pet_id : p.pet_id;
                        const petXp = isSelf ? wallet.exp ?? 0 : p.pet_xp ?? 120;
                        const activity = livePresence[p.user_id] || p.status || 'pomodoro';
                        const statusText =
                          activity === 'pomodoro'
                            ? 'Đang tập trung'
                            : activity === 'break'
                            ? 'Nghỉ ngắn'
                            : 'Đang trực tuyến';
                        return (
                          <div
                            key={p.user_id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/35 p-3"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <AvatarRenderer
                                size={42}
                                avatarId={isSelf ? wallet.equipped.avatar : p.avatar}
                                frameId={isSelf ? wallet.equipped.avatar_frame : p.avatar_frame}
                                customAvatarUrl={isSelf ? wallet.equipped.custom_avatar_url : undefined}
                                alt={p.full_name}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-ink">
                                  {p.full_name} {isSelf ? '(Bạn)' : ''}
                                </p>
                                <p className="truncate text-[10px] text-ink-muted">@{p.username}</p>
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                  {statusText}
                                </span>
                              </div>
                            </div>
                            <StudyPetRenderer
                              petId={petId}
                              xp={petXp}
                              mood={running ? 'focused' : 'happy'}
                              size={56}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Create Co-Study Room */}
                  <div className="space-y-3 rounded-2xl border border-accent-500/35 bg-accent-500/5 p-4">
                    <h3 className="text-sm font-bold text-ink">Tạo phòng học mới</h3>
                    <div>
                      <label className="label">Chủ đề phiên tập trung</label>
                      <input
                        className="input text-xs"
                        value={topicDraft}
                        onChange={(e) => setTopicDraft(e.target.value)}
                        placeholder="VD: Ôn Toán Hình không gian, Luyện đề Tiếng Anh..."
                      />
                    </div>
                    <div>
                      <label className="label">Thời lượng (phút)</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {DURATION_OPTIONS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setDurationDraft(m)}
                            className={`rounded-lg border py-1.5 font-mono text-xs font-bold transition-colors ${
                              durationDraft === m
                                ? 'border-accent-500 bg-accent-600 text-white'
                                : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                            }`}
                          >
                            {m}p
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateRoom()}
                      className="btn-accent w-full justify-center py-2.5 text-xs font-semibold"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Mở phòng & Lấy mã mời
                    </button>
                  </div>

                  {/* Join by Room Code */}
                  <form
                    onSubmit={handleJoinByCode}
                    className="flex flex-col justify-between space-y-3 rounded-2xl border border-line bg-surface-muted/35 p-4"
                  >
                    <div className="space-y-3">
                      <h3 className="text-sm font-bold text-ink">Tham gia bằng mã phòng</h3>
                      <p className="text-[11px] text-ink-muted">
                        Nhập mã 6 ký tự từ bạn bè để đồng bộ ngay đồng hồ đếm ngược và học chung một không gian.
                      </p>
                      <input
                        className="input py-2.5 text-center font-mono text-base font-bold uppercase tracking-widest"
                        maxLength={8}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="VD: AB12CD"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy || joinCode.trim().length < 3}
                      className="btn-secondary w-full justify-center py-2.5 text-xs font-semibold"
                    >
                      Vào phòng học chung
                    </button>
                  </form>
                </div>
              )}
            </>
          )}

          {tab === 'groups' && (
            <div className="space-y-2.5">
              {loadingSocial ? (
                <p className="py-6 text-center text-ink-muted">Đang tải danh sách nhóm học...</p>
              ) : groups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line p-6 text-center text-ink-muted">
                  Bạn chưa tham gia Nhóm học tập nào. Hãy tạo nhóm ở mục Cộng đồng để học chung thường xuyên hơn!
                </div>
              ) : (
                groups.map((g) => {
                  const activePomo = g.pomodoro?.active;
                  return (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/30 p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-bold text-ink">{g.name}</p>
                          {activePomo && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Đang tập trung
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-ink-muted">
                          {g.subject || 'Học tập chung'} · {g.member_ids?.length || g.members?.length || 1} thành viên
                          {g.pomodoro?.topic ? ` · ${g.pomodoro.topic}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGroupPomodoro(g, activePomo ? 'join' : 'start')}
                        className="btn-accent h-8 px-3 text-xs font-semibold"
                      >
                        {activePomo ? 'Đồng bộ ngay' : `Bật ${durationDraft}p`}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'invite' && (
            <div className="space-y-2.5">
              {!activeRoom && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                  Hãy tạo hoặc vào một Phòng Học Chung ở tab đầu tiên để gửi lời mời kèm mã phòng cho bạn bè.
                </div>
              )}
              {loadingSocial ? (
                <p className="py-6 text-center text-ink-muted">Đang tải danh sách bạn bè...</p>
              ) : friends.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line p-6 text-center text-ink-muted">
                  Chưa có bạn bè trong danh sách. Hãy kết bạn trong Cộng đồng hoặc sao chép mã phòng gửi cho bạn học!
                </div>
              ) : (
                friends.map((f) => {
                  const invited = Boolean(invitedIds[f.user_id]);
                  const activity = livePresence[f.user_id] || f.activity || (f.online ? 'online' : 'offline');
                  return (
                    <div
                      key={f.user_id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/30 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AvatarRenderer
                          size={36}
                          avatarId={f.avatar}
                          frameId={f.avatar_frame}
                          alt={f.full_name}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-ink">{f.full_name}</p>
                          <p className="text-[10px] text-ink-muted">
                            @{f.username} ·{' '}
                            {activity === 'pomodoro'
                              ? 'Đang học Pomodoro'
                              : activity === 'in_exam'
                              ? 'Đang làm đề thi'
                              : f.online || activity === 'online'
                              ? 'Đang trực tuyến'
                              : 'Ngoại tuyến'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!activeRoom || invited || invitingId === f.user_id}
                        onClick={() => void handleInviteFriend(f)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold ${
                          invited
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'btn-accent'
                        }`}
                      >
                        {invitingId === f.user_id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : invited ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        {invited ? 'Đã mời' : 'Mời học'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
