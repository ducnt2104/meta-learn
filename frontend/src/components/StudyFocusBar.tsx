import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Lock,
  Maximize2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  TreePine,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoStudyRoomModal } from '@/components/CoStudyRoomModal';
import type { CoStudyRoomV6 } from '@/lib/apiV6Admin';
import { api, getAuthToken } from '@/lib/api';
import { realtimeWs } from '@/lib/ws';
import { useToast } from '@/contexts/ToastContext';
import { awardMetaLearnCoin, useEconomy } from '@/contexts/EconomyContext';
import { useAudioOptional } from '@/contexts/AudioContext';
import { AMBIENT_MODES_META, getFocusBgmCatalog16, type AmbientDspMode } from '@/effects/bgmEngine';
import { playSfx } from '@/effects/soundEngine';
import { formatDurationSeconds } from '@/lib/format';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

type AmbientTrack = 'off' | 'rain' | 'forest' | 'lofi';

interface DistractionEvent {
  reason: 'tab_switch' | 'window_blur' | 'afk';
  started_at: string;
  duration_seconds: number;
}

interface FocusPreset {
  id: string;
  label: string;
  focus: number;
  brk: number;
}

const PRESETS: FocusPreset[] = [
  { id: '15/3', label: '15/3', focus: 15, brk: 3 },
  { id: '25/5', label: '25/5', focus: 25, brk: 5 },
  { id: '50/10', label: '50/10', focus: 50, brk: 10 },
  { id: '90/20', label: '90/20', focus: 90, brk: 20 },
];

const AMBIENT_TRACKS: Array<{
  id: Exclude<AmbientTrack, 'off'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'rain', label: 'Mưa nhẹ', icon: CloudRain },
  { id: 'forest', label: 'Rừng đêm', icon: TreePine },
  { id: 'lofi', label: 'Lo-fi không lời', icon: Music2 },
];

const STORAGE_KEY = 'metalearn_focus_bar_v2';

function playChime(ctx: AudioContext, f1: number, f2: number, vol = 0.12, dur = 0.75) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f1, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(f2, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.05);
  } catch {
    // ignore audio errors
  }
}

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export interface StudyFocusBarProps {
  variant?: 'sidebar' | 'floating' | 'embedded' | 'topbar' | 'topbar-pill';
  onToggleZen?: () => void;
  zenMode?: boolean;
  /** When `variant="floating"`, keeps mobile clear of bottom navigation unless explicitly opted in. */
  showOnMobile?: boolean;
  className?: string;
}

interface StudyFocusPanelBodyProps {
  cycles: number;
  goalTopic: string;
  presetId: string;
  guardEnabled: boolean;
  track: AmbientTrack;
  volume: number;
  zenMode: boolean;
  coStudyRoom: CoStudyRoomV6 | null;
  coStudyJoinCode: string;
  coStudyBusy: boolean;
  onCoStudyJoinCodeChange: (val: string) => void;
  onCreateCoStudyRoom: () => void;
  onJoinCoStudyRoom: () => void;
  onLeaveCoStudyRoom: () => void;
  onOpenCoStudyModal: () => void;
  onResetTimer: () => void;
  onGoalTopicChange: (val: string) => void;
  onApplyPreset: (p: FocusPreset) => void;
  onGuardEnabledChange: (checked: boolean) => void;
  onToggleZen?: () => void;
  onSelectTrack: (track: AmbientTrack) => void;
  onVolumeChange: (val: number) => void;
  onLaunchStrictLockdown: (mode: 'pomodoro_strict' | 'direct_clock') => void;
}

const StudyFocusPanelBody = memo(function StudyFocusPanelBody({
  cycles,
  goalTopic,
  presetId,
  guardEnabled,
  track,
  volume,
  zenMode,
  coStudyRoom,
  coStudyJoinCode,
  coStudyBusy,
  onCoStudyJoinCodeChange,
  onCreateCoStudyRoom,
  onJoinCoStudyRoom,
  onLeaveCoStudyRoom,
  onOpenCoStudyModal,
  onResetTimer,
  onGoalTopicChange,
  onApplyPreset,
  onGuardEnabledChange,
  onToggleZen,
  onSelectTrack,
  onVolumeChange,
  onLaunchStrictLockdown,
}: StudyFocusPanelBodyProps) {
  const audio = useAudioOptional();
  const { isOwned } = useEconomy();
  const bgmList = getFocusBgmCatalog16();
  const ownedBgm = bgmList.filter((b) => b.price === 0 || isOwned(b.id));

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-ink">Chế độ Học tập trung</p>
          <p className="text-[11px] text-ink-muted">
            Chu kỳ xong: <strong className="font-mono tabular-nums text-ink">{cycles}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={onResetTimer}
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
          title="Đặt lại đồng hồ"
          aria-label="Đặt lại đồng hồ"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      <input
        className="input py-1.5 text-xs"
        placeholder="Mục tiêu phiên học (tùy chọn)..."
        value={goalTopic}
        onChange={(e) => onGoalTopicChange(e.target.value)}
      />

      {/* Pomodoro presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onApplyPreset(p)}
            className={`rounded-lg border py-1.5 font-mono text-[11px] font-semibold transition-colors ${
              presetId === p.id
                ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950/60 dark:text-accent-300'
                : 'border-line text-ink-secondary hover:bg-surface-muted'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <label className="flex cursor-pointer items-center justify-between rounded-lg border border-line bg-surface-muted/40 px-2.5 py-2 text-[11px] text-ink-secondary">
        <span>Nhắc nhẹ khi rời tab học</span>
        <input
          type="checkbox"
          checked={guardEnabled}
          onChange={(e) => onGuardEnabledChange(e.target.checked)}
          className="h-3.5 w-3.5 rounded accent-accent-600"
        />
      </label>

      {/* 1-Tap Launchers for Strict Pomodoro Lockdown & Direct Study Clock */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onLaunchStrictLockdown('pomodoro_strict')}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-accent-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition-colors hover:bg-accent-700"
          title="Khóa toàn màn hình Pomodoro Nghiêm ngặt chống xao nhãng"
        >
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Nghiêm ngặt</span>
        </button>
        <button
          type="button"
          onClick={() => onLaunchStrictLockdown('direct_clock')}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300"
          title="Đồng hồ Học Trực Tiếp cỡ lớn để trên bàn học"
        >
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Đồng hồ bàn</span>
        </button>
      </div>

      {/* Pomodoro Co-Study Room (Solo or Friends Group) */}
      <div className="space-y-2 rounded-xl border border-accent-500/30 bg-accent-500/5 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-ink">Phòng Học Chung Pomodoro</span>
          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            +30 MLC · +50 EXP Linh thú
          </span>
        </div>
        {coStudyRoom ? (
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded bg-accent-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                MÃ: {coStudyRoom.room_code}
              </span>
              <span className="text-ink-muted">
                {coStudyRoom.participants.length} người đang học
              </span>
            </div>
            <p className="truncate text-[10px] text-ink-secondary">
              {coStudyRoom.participants.map((p) => p.full_name).join(', ')}
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onOpenCoStudyModal}
                className="btn-accent h-7 flex-1 px-2 text-[10px]"
              >
                <Users className="h-3 w-3" /> Mở phòng lớn
              </button>
              <button
                type="button"
                onClick={onLeaveCoStudyRoom}
                className="btn-ghost h-7 px-2 text-[10px] text-rose-600"
              >
                Rời phòng
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onOpenCoStudyModal}
              className="btn-accent h-8 w-full px-2.5 text-[11px] font-semibold"
            >
              <Users className="h-3.5 w-3.5" /> Mở Phòng Học Chung & Mời bạn bè
            </button>
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={8}
                value={coStudyJoinCode}
                onChange={(e) => onCoStudyJoinCodeChange(e.target.value.toUpperCase())}
                placeholder="Nhập mã 6 ký tự..."
                className="input h-8 flex-1 py-1 font-mono text-[11px] uppercase"
              />
              <button
                type="button"
                disabled={coStudyBusy || !coStudyJoinCode.trim()}
                onClick={onJoinCoStudyRoom}
                className="btn-secondary h-8 px-2.5 text-[11px] font-semibold"
              >
                Vào
              </button>
            </div>
            <button
              type="button"
              disabled={coStudyBusy}
              onClick={onCreateCoStudyRoom}
              className="btn-ghost h-7 w-full text-[10px] text-accent-700 dark:text-accent-300"
            >
              {coStudyBusy ? 'Đang tạo nhanh...' : 'Tạo nhanh phòng ngay tại đây'}
            </button>
          </div>
        )}
      </div>

      {onToggleZen && (
        <button
          type="button"
          onClick={() => onToggleZen()}
          className={`flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-semibold transition-colors ${
            zenMode
              ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950/60 dark:text-accent-300'
              : 'border-line text-ink-secondary hover:bg-surface-muted'
          }`}
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {zenMode ? 'Hiện lại thanh điều hướng' : 'Chế độ Tập trung sâu'}
        </button>
      )}

      {/* Quick BGM Selector + 3-Slider Mixer (BGM / SFX / Ambient) */}
      {audio ? (
        <div className="space-y-2.5 border-t border-line pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-semibold text-ink">
              <Music2 className="h-3.5 w-3.5 text-accent-600" />
              Nhạc nền & Bộ trộn 3 kênh
            </span>
            <button
              type="button"
              onClick={audio.togglePlay}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                audio.isPlaying
                  ? 'bg-accent-600 text-white'
                  : 'border border-line bg-surface-muted text-ink-secondary hover:text-ink'
              }`}
            >
              {audio.isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {audio.isPlaying ? 'Đang phát' : 'Phát BGM'}
            </button>
          </div>

          <select
            value={audio.activeBgmPackId}
            onChange={(e) => audio.playBgm(e.target.value)}
            aria-label="Chọn bản nhạc nền học tập"
            className="input py-1.5 text-[11px]"
          >
            {ownedBgm.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.moodLabel})
              </option>
            ))}
          </select>

          <select
            value={audio.ambientMode}
            onChange={(e) => audio.setAmbientMode(e.target.value as AmbientDspMode)}
            aria-label="Chọn tiếng ồn môi trường"
            className="input py-1.5 text-[11px]"
          >
            {AMBIENT_MODES_META.map((m) => (
              <option key={m.id} value={m.id}>
                Môi trường: {m.label}
              </option>
            ))}
          </select>

          {/* 3 Independent Sliders */}
          <div className="space-y-1.5 rounded-xl border border-line bg-surface-muted/40 p-2">
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[10px] font-semibold text-ink-secondary">
                Nhạc nền
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.bgmMuted ? 0 : audio.bgmVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (audio.bgmMuted && v > 0) audio.setBgmMuted(false);
                  audio.setBgmVolume(v);
                }}
                aria-label="Âm lượng Nhạc nền (BGM)"
                className="w-full accent-accent-600"
              />
              <span className="w-7 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.bgmMuted ? '0%' : `${Math.round(audio.bgmVolume * 100)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[10px] font-semibold text-ink-secondary">
                Tương tác
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.sfxMuted ? 0 : audio.sfxVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (audio.sfxMuted && v > 0) audio.setSfxMuted(false);
                  audio.setSfxVolume(v);
                }}
                aria-label="Âm lượng Âm thanh tương tác (SFX)"
                className="w-full accent-emerald-600"
              />
              <span className="w-7 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.sfxMuted ? '0%' : `${Math.round(audio.sfxVolume * 100)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[10px] font-semibold text-ink-secondary">
                Môi trường
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.ambientMuted ? 0 : audio.ambientVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (audio.ambientMuted && v > 0) audio.setAmbientMuted(false);
                  audio.setAmbientVolume(v);
                }}
                aria-label="Âm lượng Tiếng ồn môi trường (Ambient)"
                className="w-full accent-sky-600"
              />
              <span className="w-7 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.ambientMuted || audio.ambientMode === 'off'
                  ? '0%'
                  : `${Math.round(audio.ambientVolume * 100)}%`}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2 border-t border-line pt-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ink">Âm thanh nền</span>
            {track !== 'off' ? (
              <button
                type="button"
                onClick={() => onSelectTrack('off')}
                className="inline-flex items-center gap-1 rounded-md bg-status-danger/10 px-2 py-0.5 text-[11px] font-semibold text-status-danger hover:opacity-85"
              >
                <VolumeX className="h-3 w-3" />
                Tắt âm
              </button>
            ) : (
              <span className="text-[11px] text-ink-muted">Đang tắt</span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {AMBIENT_TRACKS.map((opt) => {
              const Icon = opt.icon;
              const active = track === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectTrack(active ? 'off' : opt.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-1.5 py-2 text-center text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-status-success bg-status-success/10 text-status-success'
                      : 'border-line text-ink-secondary hover:bg-surface-muted'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="leading-tight">{opt.label}</span>
                </button>
              );
            })}
          </div>
          {track !== 'off' && (
            <div className="flex items-center gap-2 pt-0.5">
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="w-full accent-accent-600"
                aria-label="Âm lượng âm thanh nền"
              />
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {Math.round(volume * 100)}%
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
});

export const StudyFocusBar = memo(function StudyFocusBar({
  variant = 'floating',
  onToggleZen,
  zenMode = false,
  showOnMobile = false,
  className = '',
}: StudyFocusBarProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const saved = useRef(loadSavedState()).current;

  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>(saved?.mode === 'break' ? 'break' : 'focus');
  const [presetId, setPresetId] = useState<string>(saved?.presetId || '25/5');
  const [focusMinutes, setFocusMinutes] = useState<number>(saved?.focusMinutes || 25);
  const [breakMinutes, setBreakMinutes] = useState<number>(saved?.breakMinutes || 5);
  const [goalTopic, setGoalTopic] = useState<string>(saved?.goalTopic || '');
  const [secondsLeft, setSecondsLeft] = useState<number>(saved?.secondsLeft || 25 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [cycles, setCycles] = useState<number>(saved?.cycles || 0);
  const [guardEnabled, setGuardEnabled] = useState<boolean>(saved?.guardEnabled ?? false);
  const [effectiveFocusSec, setEffectiveFocusSec] = useState<number>(0);
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(0);
  const [distractions, setDistractions] = useState<DistractionEvent[]>([]);
  const [coStudyRoom, setCoStudyRoom] = useState<CoStudyRoomV6 | null>(null);
  const [coStudyJoinCode, setCoStudyJoinCode] = useState<string>('');
  const [coStudyBusy, setCoStudyBusy] = useState<boolean>(false);
  const [coStudyModalOpen, setCoStudyModalOpen] = useState<boolean>(false);

  // Broadcast real presence activity (`pomodoro` vs `online`) over WebSocket
  useEffect(() => {
    if (!getAuthToken()) return;
    realtimeWs.send({
      type: 'presence:activity',
      activity: running && mode === 'focus' ? 'pomodoro' : 'online',
    });
  }, [running, mode]);

  // Listen for live Co-Study room participant updates
  useEffect(() => {
    const unsub = realtimeWs.on<{ room?: CoStudyRoomV6 }>('costudy:update', (payload) => {
      if (payload?.room && coStudyRoom && payload.room.room_code === coStudyRoom.room_code) {
        setCoStudyRoom(payload.room);
      }
    });
    return unsub;
  }, [coStudyRoom]);

  const handleCreateCoStudyRoom = useCallback(async () => {
    if (!getAuthToken()) {
      toast.info('Vui lòng đăng nhập để tạo Phòng Học Chung Pomodoro.');
      return;
    }
    setCoStudyBusy(true);
    try {
      const res = await api.post<{ room: CoStudyRoomV6 }>('/api/focus/rooms', {
        title: goalTopic.trim() || undefined,
        duration_minutes: focusMinutes,
      });
      setCoStudyRoom(res.room);
      setMode('focus');
      const sec = res.room.duration_minutes * 60;
      secondsLeftRef.current = sec;
      setSecondsLeft(sec);
      endTimeRef.current = res.room.ends_at_ms;
      setRunning(true);
      navigator.clipboard?.writeText(res.room.room_code).catch(() => {});
      toast.success(`Đã tạo Phòng Học Chung (${res.room.room_code}) — đã sao chép mã mời!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo phòng học chung.');
    } finally {
      setCoStudyBusy(false);
    }
  }, [focusMinutes, goalTopic, toast]);

  const handleJoinCoStudyRoom = useCallback(async () => {
    const code = coStudyJoinCode.trim().toUpperCase();
    if (!code) return;
    if (!getAuthToken()) {
      toast.info('Vui lòng đăng nhập để tham gia Phòng Học Chung.');
      return;
    }
    setCoStudyBusy(true);
    try {
      const res = await api.post<{ room: CoStudyRoomV6 }>(
        `/api/focus/rooms/${encodeURIComponent(code)}/join`,
        {}
      );
      setCoStudyRoom(res.room);
      setCoStudyJoinCode('');
      setMode('focus');
      const remain = Math.max(60, Math.ceil((res.room.ends_at_ms - Date.now()) / 1000));
      secondsLeftRef.current = remain;
      setSecondsLeft(remain);
      endTimeRef.current = Date.now() + remain * 1000;
      setRunning(true);
      toast.success(`Đã vào Phòng Học Chung ${res.room.room_code} cùng ${res.room.participants.length} bạn!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tìm thấy mã phòng Pomodoro này.');
    } finally {
      setCoStudyBusy(false);
    }
  }, [coStudyJoinCode, toast]);

  // Strictly OFF by default — user explicitly opts in
  const [track, setTrack] = useState<AmbientTrack>('off');
  const [volume, setVolume] = useState<number>(0.35);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const stopFnsRef = useRef<Array<() => void>>([]);
  const endTimeRef = useRef<number | null>(null);
  const sessionStartIsoRef = useRef<string>('');
  const awayStartedMsRef = useRef<number | null>(null);
  const isDistractedNowRef = useRef<boolean>(false);
  const effectiveRef = useRef<number>(0);
  const totalRef = useRef<number>(0);
  const distractionsRef = useRef<DistractionEvent[]>([]);
  const secondsLeftRef = useRef<number>(secondsLeft);
  const containerRef = useRef<HTMLDivElement | null>(null);

  effectiveRef.current = effectiveFocusSec;
  totalRef.current = totalElapsedSec;
  distractionsRef.current = distractions;
  secondsLeftRef.current = secondsLeft;

  const persistLocalPrefs = useCallback(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode,
          presetId,
          focusMinutes,
          breakMinutes,
          goalTopic,
          secondsLeft: secondsLeftRef.current,
          cycles,
          guardEnabled,
        })
      );
    } catch {
      // ignore
    }
  }, [mode, presetId, focusMinutes, breakMinutes, goalTopic, cycles, guardEnabled]);

  // Persist settings on meaningful changes or pause (never hammer localStorage every 1s tick)
  useEffect(() => {
    persistLocalPrefs();
  }, [persistLocalPrefs, running]);

  useEffect(() => {
    if (!running) {
      persistLocalPrefs();
    }
  }, [running, secondsLeft, persistLocalPrefs]);

  useEffect(() => {
    const onHide = () => persistLocalPrefs();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      persistLocalPrefs();
    };
  }, [persistLocalPrefs]);

  const stopAmbientAudio = useCallback(() => {
    for (const fn of stopFnsRef.current) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    stopFnsRef.current = [];
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      masterGainRef.current = null;
    }
  }, []);

  useEffect(() => () => stopAmbientAudio(), [stopAmbientAudio]);

  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(volume * 0.25, audioCtxRef.current.currentTime, 0.08);
    }
  }, [volume]);

  const playAlertChime = useCallback((isWarning = false) => {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const live = audioCtxRef.current;
      if (live && live.state !== 'closed') {
        live.resume?.().catch(() => {});
        playChime(live, isWarning ? 392 : 523.25, isWarning ? 293.66 : 659.25);
      } else {
        const ctx = new AudioCtx();
        ctx.resume?.().catch(() => {});
        playChime(ctx, isWarning ? 392 : 523.25, isWarning ? 293.66 : 659.25);
        window.setTimeout(() => ctx.close().catch(() => {}), 950);
      }
    } catch {
      // ignore
    }
  }, []);

  const selectTrack = useCallback(
    (next: AmbientTrack) => {
      stopAmbientAudio();
      setTrack(next);
      if (next === 'off') return;
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        ctx.resume?.().catch(() => {});
        const master = ctx.createGain();
        master.gain.value = volume * 0.25;
        master.connect(ctx.destination);
        audioCtxRef.current = ctx;
        masterGainRef.current = master;

        if (next === 'rain') {
          const sampleRate = ctx.sampleRate;
          const length = sampleRate * 3;
          const buffer = ctx.createBuffer(1, length, sampleRate);
          const channel = buffer.getChannelData(0);
          if (isWasmMainReady()) {
            try {
              channel.set(
                getWasmSync().audio_generate_noise_bed_f32('rain_soft', length, sampleRate, 13n),
              );
            } catch {
              let last = 0;
              for (let i = 0; i < length; i += 1) {
                last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
                channel[i] = last * 2.2;
              }
            }
          } else {
            let last = 0;
            for (let i = 0; i < length; i += 1) {
              last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
              channel[i] = last * 2.2;
            }
          }
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 780;
          src.connect(filter);
          filter.connect(master);
          src.start();
          stopFnsRef.current.push(() => {
            src.stop();
            src.disconnect();
            filter.disconnect();
          });
        } else if (next === 'forest') {
          const sampleRate = ctx.sampleRate;
          const length = sampleRate * 4;
          const buffer = ctx.createBuffer(1, length, sampleRate);
          const channel = buffer.getChannelData(0);
          if (isWasmMainReady()) {
            try {
              channel.set(
                getWasmSync().audio_generate_noise_bed_f32('forest_breeze', length, sampleRate, 29n),
              );
            } catch {
              let last = 0;
              for (let i = 0; i < length; i += 1) {
                last = (last + 0.025 * (Math.random() * 2 - 1)) / 1.025;
                channel[i] = last * 1.9;
              }
            }
          } else {
            let last = 0;
            for (let i = 0; i < length; i += 1) {
              last = (last + 0.025 * (Math.random() * 2 - 1)) / 1.025;
              channel[i] = last * 1.9;
            }
          }
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = 340;
          filter.Q.value = 0.7;
          src.connect(filter);
          filter.connect(master);
          src.start();

          // Soft night chime pulse every few seconds
          const chirpTimer = window.setInterval(() => {
            if (ctx.state !== 'running') return;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = 2850 + Math.random() * 240;
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(0.014, now + 0.05);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
            osc.connect(g);
            g.connect(master);
            osc.start(now);
            osc.stop(now + 0.25);
          }, 2600);

          stopFnsRef.current.push(() => {
            window.clearInterval(chirpTimer);
            src.stop();
            src.disconnect();
            filter.disconnect();
          });
        } else {
          // Lo-fi instrumental warm chords
          const chords = [
            [261.63, 329.63, 392.0, 493.88],
            [220.0, 261.63, 329.63, 392.0],
            [174.61, 220.0, 261.63, 329.63],
            [196.0, 246.94, 293.66, 392.0],
          ];
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 460;
          filter.connect(master);
          let idx = 0;
          let voices: Array<{ osc: OscillatorNode; g: GainNode }> = [];
          const playChord = () => {
            const now = ctx.currentTime;
            voices.forEach(({ osc, g }) => {
              try {
                g.gain.setTargetAtTime(0.0001, now, 0.05);
                osc.stop(now + 0.25);
              } catch {
                // ignore
              }
            });
            voices = [];
            chords[idx++ % chords.length].forEach((f, i) => {
              const osc = ctx.createOscillator();
              const g = ctx.createGain();
              osc.type = i === 0 ? 'sine' : 'triangle';
              osc.frequency.value = f * 0.5;
              g.gain.setValueAtTime(0.001, now);
              g.gain.linearRampToValueAtTime(0.095, now + 0.75);
              g.gain.exponentialRampToValueAtTime(0.035, now + 3.6);
              osc.connect(g);
              g.connect(filter);
              osc.start();
              voices.push({ osc, g });
            });
          };
          playChord();
          const timer = window.setInterval(playChord, 3900);
          stopFnsRef.current.push(() => {
            window.clearInterval(timer);
            voices.forEach(({ osc, g }) => {
              try {
                osc.stop();
                osc.disconnect();
                g.disconnect();
              } catch {
                // ignore
              }
            });
            filter.disconnect();
          });
        }
      } catch {
        setTrack('off');
      }
    },
    [stopAmbientAudio, volume]
  );

  const persistSession = useCallback(
    (completed: boolean) => {
      if (!getAuthToken()) return;
      const total = Math.max(1, totalRef.current);
      const eff = Math.min(total, effectiveRef.current);
      const events = distractionsRef.current;
      api
        .post('/api/focus/sessions', {
          topic: goalTopic.trim(),
          preset: presetId,
          planned_seconds: focusMinutes * 60,
          total_session_seconds: total,
          effective_focus_seconds: eff,
          distraction_count: events.length,
          distraction_seconds: events.reduce((a, e) => a + e.duration_seconds, 0),
          strict_mode: false,
          broken_focus: false,
          ambient_track: track,
          distraction_events: events,
          completed,
          started_at: sessionStartIsoRef.current || new Date().toISOString(),
          ended_at: new Date().toISOString(),
        })
        .catch(() => {});
    },
    [goalTopic, presetId, focusMinutes, track]
  );

  useEffect(() => {
    const onQuickStart = (ev: Event) => {
      const detail = (ev as CustomEvent<{ minutes?: number; brk?: number }>).detail;
      const mins = detail?.minutes || 25;
      const brk = detail?.brk || 5;
      setMode('focus');
      setFocusMinutes(mins);
      setBreakMinutes(brk);
      setPresetId(`${mins}/${brk}`);
      setSecondsLeft(mins * 60);
      setEffectiveFocusSec(0);
      setTotalElapsedSec(0);
      setDistractions([]);
      sessionStartIsoRef.current = new Date().toISOString();
      endTimeRef.current = Date.now() + mins * 60 * 1000;
      setRunning(true);
      setExpanded(true);
      toast.info(`Đã bắt đầu phiên tập trung ${mins} phút.`);
    };
    window.addEventListener('metalearn:start-pomodoro', onQuickStart);
    return () => window.removeEventListener('metalearn:start-pomodoro', onQuickStart);
  }, [toast]);

  useEffect(() => {
    if (!expanded || variant === 'embedded') return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [expanded, variant]);

  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return;
    }
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + secondsLeftRef.current * 1000;
    }
    if (!sessionStartIsoRef.current) {
      sessionStartIsoRef.current = new Date().toISOString();
    }

    const onVis = () => {
      if (!guardEnabled || mode !== 'focus') return;
      if (document.hidden) {
        awayStartedMsRef.current = Date.now();
        isDistractedNowRef.current = true;
      } else if (awayStartedMsRef.current !== null) {
        const awaySec = (Date.now() - awayStartedMsRef.current) / 1000;
        awayStartedMsRef.current = null;
        isDistractedNowRef.current = false;
        if (awaySec >= 5) {
          setDistractions((prev) => [
            ...prev,
            {
              reason: 'tab_switch',
              started_at: new Date(Date.now() - awaySec * 1000).toISOString(),
              duration_seconds: Math.round(awaySec),
            },
          ]);
          playAlertChime(true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);

    const t = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      secondsLeftRef.current = remaining;
      setSecondsLeft(remaining);
      if (mode === 'focus') {
        setTotalElapsedSec((prev) => prev + 1);
        if (!isDistractedNowRef.current) {
          setEffectiveFocusSec((prev) => prev + 1);
        }
      }
    }, 1000);

    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [running, mode, guardEnabled, playAlertChime]);

  useEffect(() => {
    if (!running || secondsLeft > 0) return;
    playSfx('pomodoro_end');
    playAlertChime(false);
    if (mode === 'focus') {
      persistSession(true);
      if (getAuthToken()) {
        void api
          .post<{ awarded_mlc?: number; pet_xp_gain?: number }>('/api/focus/complete', {
            duration_minutes: focusMinutes,
            room_code: coStudyRoom?.room_code,
            topic: goalTopic.trim() || undefined,
          })
          .then((res) => {
            const mlc = res?.awarded_mlc ?? 25;
            const petXp = res?.pet_xp_gain ?? 50;
            toast.success(
              `Hoàn thành Pomodoro! Nhận +${mlc} MLC & +${petXp} EXP Thú cưng!`
            );
          })
          .catch(() => {
            awardMetaLearnCoin({
              reason: 'pomodoro_complete',
              idempotencyKey: `pomo_${sessionStartIsoRef.current || Date.now()}_${focusMinutes}`,
              label: 'Hoàn thành phiên tập trung Pomodoro (+25 MLC)',
            });
          });
      } else {
        awardMetaLearnCoin({
          reason: 'pomodoro_complete',
          idempotencyKey: `pomo_${sessionStartIsoRef.current || Date.now()}_${focusMinutes}`,
          label: 'Hoàn thành phiên tập trung Pomodoro (+25 MLC)',
        });
      }
      setCycles((c) => c + 1);
      const nextSec = breakMinutes * 60;
      endTimeRef.current = Date.now() + nextSec * 1000;
      setMode('break');
      setSecondsLeft(nextSec);
    } else {
      const nextSec = focusMinutes * 60;
      endTimeRef.current = Date.now() + nextSec * 1000;
      setEffectiveFocusSec(0);
      setTotalElapsedSec(0);
      setDistractions([]);
      sessionStartIsoRef.current = new Date().toISOString();
      setMode('focus');
      setSecondsLeft(nextSec);
    }
  }, [running, secondsLeft, mode, focusMinutes, breakMinutes, persistSession, playAlertChime, toast]);

  const applyPreset = useCallback((p: FocusPreset) => {
    endTimeRef.current = null;
    setRunning(false);
    setPresetId(p.id);
    setFocusMinutes(p.focus);
    setBreakMinutes(p.brk);
    setMode('focus');
    secondsLeftRef.current = p.focus * 60;
    setSecondsLeft(p.focus * 60);
    setEffectiveFocusSec(0);
    setTotalElapsedSec(0);
    setDistractions([]);
  }, []);

  const toggleRunning = useCallback(() => {
    setRunning((prev) => {
      if (!prev) {
        const curSec = secondsLeftRef.current;
        const base = curSec > 0 ? curSec : (mode === 'focus' ? focusMinutes : breakMinutes) * 60;
        if (curSec <= 0) {
          secondsLeftRef.current = base;
          setSecondsLeft(base);
        }
        if (totalRef.current === 0) sessionStartIsoRef.current = new Date().toISOString();
        endTimeRef.current = Date.now() + base * 1000;
        playSfx('pomodoro_start');
        return true;
      }
      endTimeRef.current = null;
      return false;
    });
  }, [mode, focusMinutes, breakMinutes]);

  const resetTimer = useCallback(() => {
    if (totalRef.current >= 60 && mode === 'focus') {
      persistSession(false);
    }
    endTimeRef.current = null;
    setRunning(false);
    setEffectiveFocusSec(0);
    setTotalElapsedSec(0);
    setDistractions([]);
    const nextSec = (mode === 'focus' ? focusMinutes : breakMinutes) * 60;
    secondsLeftRef.current = nextSec;
    setSecondsLeft(nextSec);
  }, [mode, focusMinutes, breakMinutes, persistSession]);

  const handleSyncCoStudyRoom = useCallback((room: CoStudyRoomV6) => {
    setCoStudyRoom(room);
    setMode('focus');
    const remain = Math.max(60, Math.ceil((room.ends_at_ms - Date.now()) / 1000));
    secondsLeftRef.current = remain;
    setSecondsLeft(remain);
    endTimeRef.current = Date.now() + remain * 1000;
    setRunning(true);
  }, []);

  const handleSyncGroupPomodoro = useCallback((endsAtMs: number, topic: string) => {
    setMode('focus');
    if (topic) setGoalTopic(topic);
    const remain = Math.max(60, Math.ceil((endsAtMs - Date.now()) / 1000));
    secondsLeftRef.current = remain;
    setSecondsLeft(remain);
    endTimeRef.current = Date.now() + remain * 1000;
    setRunning(true);
  }, []);

  const panelBody = (
    <StudyFocusPanelBody
      cycles={cycles}
      goalTopic={goalTopic}
      presetId={presetId}
      guardEnabled={guardEnabled}
      track={track}
      volume={volume}
      zenMode={zenMode}
      coStudyRoom={coStudyRoom}
      coStudyJoinCode={coStudyJoinCode}
      coStudyBusy={coStudyBusy}
      onCoStudyJoinCodeChange={setCoStudyJoinCode}
      onCreateCoStudyRoom={() => void handleCreateCoStudyRoom()}
      onJoinCoStudyRoom={() => void handleJoinCoStudyRoom()}
      onLeaveCoStudyRoom={() => setCoStudyRoom(null)}
      onOpenCoStudyModal={() => {
        setExpanded(false);
        setCoStudyModalOpen(true);
      }}
      onResetTimer={resetTimer}
      onGoalTopicChange={setGoalTopic}
      onApplyPreset={applyPreset}
      onGuardEnabledChange={setGuardEnabled}
      onToggleZen={onToggleZen}
      onSelectTrack={selectTrack}
      onVolumeChange={setVolume}
      onLaunchStrictLockdown={(targetMode) => {
        setExpanded(false);
        const params = new URLSearchParams({
          mode: targetMode,
          minutes: String(focusMinutes),
          autostart: '1',
        });
        if (goalTopic.trim()) params.set('goal', goalTopic.trim());
        navigate(`/focus?${params.toString()}`);
      }}
    />
  );

  const coStudyModalEl = (
    <CoStudyRoomModal
      open={coStudyModalOpen}
      onClose={() => setCoStudyModalOpen(false)}
      activeRoom={coStudyRoom}
      secondsLeft={secondsLeft}
      running={running}
      mode={mode}
      focusMinutes={focusMinutes}
      goalTopic={goalTopic}
      onRoomJoined={handleSyncCoStudyRoom}
      onLeaveRoom={() => setCoStudyRoom(null)}
      onToggleRunning={toggleRunning}
      onSyncFromGroupPomodoro={handleSyncGroupPomodoro}
    />
  );

  const popoverPanel = expanded && (
    <div
      className={`card w-72 max-w-[calc(100vw-24px)] space-y-3 p-4 text-xs shadow-2xl ${
        variant === 'sidebar'
          ? 'absolute bottom-0 left-full z-[70] ml-2'
          : variant === 'topbar' || variant === 'topbar-pill'
          ? 'absolute right-0 top-full z-[70] mt-2'
          : 'absolute bottom-full left-0 z-[70] mb-2'
      }`}
    >
      {panelBody}
    </div>
  );

  if (variant === 'embedded') {
    return (
      <div
        ref={containerRef}
        data-tour-id="focus-study-bar"
        className={`space-y-3 text-xs ${className}`}
      >
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-accent-600" />
            <span className="font-mono text-base font-bold tabular-nums text-ink">
              {formatDurationSeconds(secondsLeft)}
            </span>
            <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
              {mode === 'focus' ? 'Tập trung' : 'Nghỉ ngơi'}
            </span>
          </div>
          <button
            type="button"
            onClick={toggleRunning}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent-600 px-3 text-xs font-semibold text-white hover:bg-accent-700"
            aria-label={running ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Tạm dừng' : 'Bắt đầu'}</span>
          </button>
        </div>
        {panelBody}
        {coStudyModalEl}
      </div>
    );
  }

  if (variant === 'topbar' || variant === 'topbar-pill') {
    return (
      <div ref={containerRef} data-tour-id="focus-study-bar" className={`relative ${className}`}>
        <div
          className={`flex items-center gap-1 rounded-full border bg-surface px-1.5 py-1 transition-colors ${
            running
              ? 'border-accent-500/70 bg-accent-50/60 dark:bg-accent-950/35'
              : 'border-line hover:border-line-strong'
          }`}
        >
          <button
            type="button"
            onClick={toggleRunning}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-600 text-white hover:bg-accent-700"
            title={running ? 'Tạm dừng đồng hồ tập trung' : 'Bắt đầu đồng hồ tập trung'}
            aria-label={running ? 'Tạm dừng đồng hồ tập trung' : 'Bắt đầu đồng hồ tập trung'}
          >
            {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="flex min-h-[26px] items-center gap-1 px-1 text-xs font-medium text-ink"
            aria-expanded={expanded}
            title="Đồng hồ tập trung Pomodoro & Âm thanh nền"
          >
            <Timer className="h-3.5 w-3.5 text-accent-600" />
            <span className="font-mono font-semibold tabular-nums">{formatDurationSeconds(secondsLeft)}</span>
            {track !== 'off' && <Volume2 className="h-3 w-3 text-status-success" />}
            {expanded ? (
              <ChevronUp className="h-3 w-3 text-ink-muted" />
            ) : (
              <ChevronDown className="h-3 w-3 text-ink-muted" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setCoStudyModalOpen(true)}
            className="flex h-6 items-center gap-1 rounded-full bg-accent-500/15 px-2 text-[10px] font-bold text-accent-700 hover:bg-accent-500/25 dark:text-accent-300"
            title="Mở Phòng Học Chung cùng bạn bè"
            aria-label="Mở Phòng Học Chung"
          >
            <Users className="h-3 w-3" />
            {coStudyRoom ? (
              <span className="font-mono">{coStudyRoom.participants.length}</span>
            ) : (
              <span className="hidden xl:inline">Học chung</span>
            )}
          </button>
        </div>
        {popoverPanel}
        {coStudyModalEl}
      </div>
    );
  }

  if (variant === 'sidebar') {
    return (
      <div ref={containerRef} data-tour-id="focus-study-bar" className={`relative mb-2 ${className}`}>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/60 px-2.5 py-1.5">
          <button
            type="button"
            onClick={toggleRunning}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-600 text-white hover:bg-accent-700"
            title={running ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
            aria-label={running ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="flex min-w-0 flex-1 items-center justify-between gap-1 text-xs font-medium text-ink"
            aria-expanded={expanded}
          >
            <span className="flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-accent-600" />
              <span className="font-mono font-semibold tabular-nums">{formatDurationSeconds(secondsLeft)}</span>
              <span className="text-[10px] text-ink-muted">{mode === 'focus' ? 'Học' : 'Nghỉ'}</span>
            </span>
            <span className="flex items-center gap-1">
              {track !== 'off' && <Volume2 className="h-3 w-3 text-status-success" />}
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-ink-muted" />
              )}
            </span>
          </button>
        </div>
        {popoverPanel}
        {coStudyModalEl}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-tour-id="focus-study-bar"
      className={`no-print fixed bottom-20 left-3 z-30 w-fit max-w-[calc(100vw-6rem)] lg:bottom-5 lg:left-5 ${
        showOnMobile ? 'block' : 'hidden lg:block'
      } ${className}`}
      data-no-print="true"
    >
      {popoverPanel}
      {coStudyModalEl}
      <div className="flex items-center gap-2 rounded-full border border-line bg-surface/95 px-2.5 py-1.5 shadow-md">
        <button
          type="button"
          onClick={toggleRunning}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-600 text-white hover:bg-accent-700"
          aria-label={running ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex items-center gap-1.5 pr-1 text-xs font-medium text-ink"
          aria-expanded={expanded}
        >
          <Timer className="h-3.5 w-3.5 text-accent-600" />
          <span className="font-mono font-semibold tabular-nums">{formatDurationSeconds(secondsLeft)}</span>
          {track !== 'off' && <Volume2 className="h-3 w-3 text-status-success" />}
          {expanded ? <ChevronDown className="h-3.5 w-3.5 text-ink-muted" /> : <ChevronUp className="h-3.5 w-3.5 text-ink-muted" />}
        </button>
      </div>
    </div>
  );
});
