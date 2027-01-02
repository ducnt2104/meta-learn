import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  SlidersHorizontal,
  Timer,
  TreePine,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CoStudyRoomModal } from '@/components/CoStudyRoomModal';
import type { CoStudyRoomV6 } from '@/lib/apiV6Admin';
import { api, getAuthToken } from '@/lib/api';
import { createId } from '@/lib/id';
import {
  clearOfflinePomodoroDraft,
  flushOfflinePomodoroSessions,
  loadOfflinePomodoroDraft,
  putOfflinePomodoroSession,
  saveOfflinePomodoroDraft,
} from '@/lib/indexedDb';
import { realtimeWs } from '@/lib/ws';
import { useToast } from '@/contexts/ToastContext';
import { awardMetaLearnCoin, useEconomy } from '@/contexts/EconomyContext';
import { useAudioOptional } from '@/contexts/AudioContext';
import { AMBIENT_MODES_META, getFocusBgmCatalog16, type AmbientDspMode } from '@/effects/bgmEngine';
import { playSfx } from '@/effects/soundEngine';
import { formatDurationSeconds } from '@/lib/format';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

type PopoverTabId = 'focus' | 'audio';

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
  activeTab: PopoverTabId;
  mode: 'focus' | 'break';
  secondsLeft: number;
  running: boolean;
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
  onToggleRunning: () => void;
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
  activeTab,
  mode,
  secondsLeft,
  running,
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
  onToggleRunning,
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

  if (activeTab === 'audio') {
    return (
      <div className="space-y-3">
        {audio ? (
          <>
            <button
              type="button"
              onClick={audio.togglePlay}
              className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold shadow-sm transition-colors ${
                audio.isPlaying
                  ? 'bg-accent-600 text-white hover:bg-accent-700'
                  : 'border border-accent-500/40 bg-accent-500/15 text-accent-700 hover:bg-accent-500/25 dark:text-accent-300'
              }`}
            >
              {audio.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{audio.isPlaying ? 'Tạm dừng Nhạc nền' : 'Phát Nhạc nền học tập'}</span>
            </button>

            <div className="space-y-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-ink-secondary">
                  Bản nhạc nền tập trung
                </label>
                <select
                  value={audio.activeBgmPackId}
                  onChange={(e) => audio.playBgm(e.target.value)}
                  aria-label="Chọn bản nhạc nền học tập"
                  className="input min-h-[40px] py-1.5 text-xs"
                >
                  {ownedBgm.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.moodLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-ink-secondary">
                  Âm thanh môi trường
                </label>
                <select
                  value={audio.ambientMode}
                  onChange={(e) => audio.setAmbientMode(e.target.value as AmbientDspMode)}
                  aria-label="Chọn tiếng ồn môi trường"
                  className="input min-h-[40px] py-1.5 text-xs"
                >
                  {AMBIENT_MODES_META.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 3 Independent Large Touch-Friendly Volume Sliders (min-h-[44px]) */}
            <div className="space-y-2 rounded-2xl border border-line bg-surface-muted/45 p-2.5">
              <p className="px-1 text-[11px] font-bold text-ink">Bộ trộn âm lượng 3 kênh</p>

              {/* Channel 1: Nhạc nền */}
              <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-line/70 bg-surface px-2.5">
                <button
                  type="button"
                  onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
                  aria-label={audio.bgmMuted ? 'Bật Nhạc nền' : 'Tắt tiếng Nhạc nền'}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    audio.bgmMuted
                      ? 'bg-status-danger/10 text-status-danger'
                      : 'bg-accent-600/15 text-accent-600'
                  }`}
                >
                  {audio.bgmMuted ? <VolumeX className="h-4 w-4" /> : <Music2 className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-ink">Nhạc nền</span>
                    <span className="font-mono font-bold tabular-nums text-ink-muted">
                      {audio.bgmMuted ? 'Tắt' : `${Math.round(audio.bgmVolume * 100)}%`}
                    </span>
                  </div>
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
                    aria-label="Âm lượng Nhạc nền"
                    className="mt-1 h-2 w-full cursor-pointer accent-accent-600"
                  />
                </div>
              </div>

              {/* Channel 2: Tương tác */}
              <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-line/70 bg-surface px-2.5">
                <button
                  type="button"
                  onClick={() => audio.setSfxMuted(!audio.sfxMuted)}
                  aria-label={audio.sfxMuted ? 'Bật Âm tương tác' : 'Tắt tiếng Âm tương tác'}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    audio.sfxMuted
                      ? 'bg-status-danger/10 text-status-danger'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {audio.sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-ink">Tương tác</span>
                    <span className="font-mono font-bold tabular-nums text-ink-muted">
                      {audio.sfxMuted ? 'Tắt' : `${Math.round(audio.sfxVolume * 100)}%`}
                    </span>
                  </div>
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
                    aria-label="Âm lượng Âm thanh tương tác"
                    className="mt-1 h-2 w-full cursor-pointer accent-emerald-600"
                  />
                </div>
              </div>

              {/* Channel 3: Môi trường */}
              <div className="flex min-h-[44px] items-center gap-2 rounded-xl border border-line/70 bg-surface px-2.5">
                <button
                  type="button"
                  onClick={() => audio.setAmbientMuted(!audio.ambientMuted)}
                  aria-label={audio.ambientMuted ? 'Bật Âm môi trường' : 'Tắt tiếng Âm môi trường'}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    audio.ambientMuted || audio.ambientMode === 'off'
                      ? 'bg-status-danger/10 text-status-danger'
                      : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  }`}
                >
                  {audio.ambientMuted || audio.ambientMode === 'off' ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <CloudRain className="h-4 w-4" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-ink">Môi trường</span>
                    <span className="font-mono font-bold tabular-nums text-ink-muted">
                      {audio.ambientMuted || audio.ambientMode === 'off'
                        ? 'Tắt'
                        : `${Math.round(audio.ambientVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audio.ambientMuted ? 0 : audio.ambientVolume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (audio.ambientMuted && v > 0) audio.setAmbientMuted(false);
                      if (audio.ambientMode === 'off' && v > 0) audio.setAmbientMode('rain');
                      audio.setAmbientVolume(v);
                    }}
                    aria-label="Âm lượng Tiếng ồn môi trường"
                    className="mt-1 h-2 w-full cursor-pointer accent-sky-600"
                  />
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-ink">Âm thanh nền tập trung</span>
              {track !== 'off' ? (
                <button
                  type="button"
                  onClick={() => onSelectTrack('off')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-status-danger/10 px-2.5 py-1 text-xs font-semibold text-status-danger hover:opacity-85"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  Tắt âm
                </button>
              ) : (
                <span className="text-[11px] text-ink-muted">Đang tắt</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {AMBIENT_TRACKS.map((opt) => {
                const Icon = opt.icon;
                const active = track === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectTrack(active ? 'off' : opt.id)}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-status-success bg-status-success/10 text-status-success'
                        : 'border-line text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-line bg-surface-muted/40 px-3">
              <Volume2 className="h-4 w-4 shrink-0 text-ink-muted" />
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-accent-600"
                aria-label="Âm lượng âm thanh nền"
              />
              <span className="w-9 text-right font-mono text-xs font-bold tabular-nums text-ink-muted">
                {Math.round(volume * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Tab 1: Tập trung & Phòng học
  return (
    <div className="space-y-3">
      {/* Live Pomodoro Clock Hero */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface-muted/50 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-2xl font-extrabold tabular-nums text-ink">
              {formatDurationSeconds(secondsLeft)}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                mode === 'focus'
                  ? 'bg-accent-600/15 text-accent-700 dark:text-accent-300'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {mode === 'focus' ? 'Tập trung' : 'Nghỉ ngơi'}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Chu kỳ hoàn thành: <strong className="font-mono tabular-nums text-ink">{cycles}</strong>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRunning}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent-600 px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-accent-700"
            aria-label={running ? 'Tạm dừng đồng hồ' : 'Bắt đầu đồng hồ'}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Tạm dừng' : 'Bắt đầu'}</span>
          </button>
          <button
            type="button"
            onClick={onResetTimer}
            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="Đặt lại đồng hồ"
            aria-label="Đặt lại đồng hồ"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Pomodoro Time Presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onApplyPreset(p)}
            className={`min-h-[36px] rounded-xl border py-1.5 font-mono text-xs font-bold tabular-nums transition-colors ${
              presetId === p.id
                ? 'border-accent-500 bg-accent-600 text-white shadow-sm'
                : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Session Goal Input + Tab Guard */}
      <div className="space-y-2">
        <input
          className="input min-h-[38px] py-1.5 text-xs"
          placeholder="Mục tiêu phiên học (VD: Ôn Chương 3 Giải tích)..."
          value={goalTopic}
          onChange={(e) => onGoalTopicChange(e.target.value)}
        />
        <label className="flex min-h-[38px] cursor-pointer items-center justify-between rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5 text-[11px] font-medium text-ink-secondary">
          <span>Nhắc nhẹ khi rời tab học</span>
          <input
            type="checkbox"
            checked={guardEnabled}
            onChange={(e) => onGuardEnabledChange(e.target.checked)}
            className="h-4 w-4 rounded accent-accent-600"
          />
        </label>
      </div>

      {/* Deep Focus + Strict Lockdown + Desk Clock */}
      <div className="space-y-1.5">
        {onToggleZen && (
          <button
            type="button"
            onClick={() => onToggleZen()}
            className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              zenMode
                ? 'border-accent-500 bg-accent-500/15 text-accent-700 dark:text-accent-300'
                : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
            }`}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            {zenMode ? 'Hiện lại thanh điều hướng' : 'Chế độ Tập trung sâu'}
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onLaunchStrictLockdown('pomodoro_strict')}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-accent-600 px-2.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-accent-700"
            title="Khóa toàn màn hình Pomodoro Nghiêm ngặt chống xao nhãng"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Nghiêm ngặt</span>
          </button>
          <button
            type="button"
            onClick={() => onLaunchStrictLockdown('direct_clock')}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-xs font-bold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300"
            title="Đồng hồ Học Trực Tiếp cỡ lớn để trên bàn học"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Đồng hồ bàn</span>
          </button>
        </div>
      </div>

      {/* Co-Study Room Cluster */}
      <div className="space-y-2 rounded-2xl border border-accent-500/30 bg-accent-500/5 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink">Phòng Học Chung</span>
          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            +30 MLC · +50 EXP Thú cưng
          </span>
        </div>
        {coStudyRoom ? (
          <div className="space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-lg bg-accent-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                MÃ: {coStudyRoom.room_code}
              </span>
              <span className="text-ink-muted">
                {coStudyRoom.participants.length} người đang học
              </span>
            </div>
            <p className="truncate text-[11px] text-ink-secondary">
              {coStudyRoom.participants.map((p) => p.full_name).join(', ')}
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onOpenCoStudyModal}
                className="btn-accent min-h-[36px] flex-1 px-2.5 text-xs font-semibold"
              >
                <Users className="h-3.5 w-3.5" /> Mở Phòng Học Chung
              </button>
              <button
                type="button"
                onClick={onLeaveCoStudyRoom}
                className="btn-ghost min-h-[36px] px-2.5 text-xs text-rose-600"
              >
                Rời phòng
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={6}
                value={coStudyJoinCode}
                onChange={(e) => onCoStudyJoinCodeChange(e.target.value.toUpperCase())}
                placeholder="Nhập mã 6 ký tự..."
                className="input min-h-[38px] flex-1 py-1 font-mono text-xs uppercase tracking-wider"
              />
              <button
                type="button"
                disabled={coStudyBusy || !coStudyJoinCode.trim()}
                onClick={onJoinCoStudyRoom}
                className="btn-secondary min-h-[38px] px-3 text-xs font-bold"
              >
                Vào
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={coStudyBusy}
                onClick={onCreateCoStudyRoom}
                className="btn-secondary min-h-[38px] px-2.5 text-[11px] font-semibold"
              >
                {coStudyBusy ? 'Đang tạo...' : 'Tạo nhanh phòng'}
              </button>
              <button
                type="button"
                onClick={onOpenCoStudyModal}
                className="btn-accent min-h-[38px] px-2.5 text-[11px] font-bold"
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Mở Phòng Học Chung</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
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
  const [popoverTab, setPopoverTab] = useState<PopoverTabId>('focus');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [popoverLayout, setPopoverLayout] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
    width: number;
  } | null>(null);
  const [sheetDragY, setSheetDragY] = useState<number>(0);
  const sheetTouchStartYRef = useRef<number | null>(null);
  const portalPanelRef = useRef<HTMLDivElement | null>(null);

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

  // Restore active offline Pomodoro draft on boot & flush any pending offline sessions
  useEffect(() => {
    let alive = true;
    void loadOfflinePomodoroDraft().then((draft) => {
      if (!alive || !draft) return;
      // Restore only if updated recently (within last 6 hours) and had progress
      if (Date.now() - draft.updatedAtMs > 6 * 3600 * 1000) {
        void clearOfflinePomodoroDraft();
        return;
      }
      if (draft.running && draft.endTimeMs && draft.endTimeMs > Date.now()) {
        const remain = Math.max(1, Math.ceil((draft.endTimeMs - Date.now()) / 1000));
        setMode(draft.mode);
        setPresetId(draft.presetId);
        setFocusMinutes(draft.focusMinutes);
        setBreakMinutes(draft.breakMinutes);
        if (draft.goalTopic) setGoalTopic(draft.goalTopic);
        secondsLeftRef.current = remain;
        setSecondsLeft(remain);
        setEffectiveFocusSec(draft.effectiveFocusSec || 0);
        setTotalElapsedSec(draft.totalElapsedSec || 0);
        sessionStartIsoRef.current = draft.startedAtIso || new Date().toISOString();
        endTimeRef.current = draft.endTimeMs;
        setRunning(true);
      }
    });

    const flushPending = () => {
      void flushOfflinePomodoroSessions({
        onSynced: (rec) => {
          if (rec.completed) {
            toast.success('Đã đồng bộ phiên tập trung ngoại tuyến và cộng phần thưởng!', {
              id: 'pomo-offline-synced',
            });
          }
        },
      });
    };

    flushPending();
    window.addEventListener('online', flushPending);
    return () => {
      alive = false;
      window.removeEventListener('online', flushPending);
    };
  }, [toast]);

  // Periodically snapshot active Pomodoro draft into offline vault while running
  useEffect(() => {
    if (!running) return;
    const snapNow = () => {
      void saveOfflinePomodoroDraft({
        mode,
        presetId,
        focusMinutes,
        breakMinutes,
        goalTopic,
        secondsLeft: secondsLeftRef.current,
        endTimeMs: endTimeRef.current,
        running: true,
        effectiveFocusSec: effectiveRef.current,
        totalElapsedSec: totalRef.current,
        startedAtIso: sessionStartIsoRef.current || new Date().toISOString(),
        updatedAtMs: Date.now(),
      });
    };
    snapNow();
    const t = window.setInterval(snapNow, 5_000);
    return () => window.clearInterval(t);
  }, [running, mode, presetId, focusMinutes, breakMinutes, goalTopic]);

  // Responsive viewport detection for Desktop Collision-Aware Popover vs Mobile Bottom Sheet
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    window.addEventListener('resize', sync, { passive: true });
    return () => {
      mq.removeEventListener?.('change', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);

  // Desktop Collision-Aware Positioning (never clips top/bottom/sides from 1366x650 to 4K)
  const updatePopoverPosition = useCallback(() => {
    if (typeof window === 'undefined' || isMobileViewport || !expanded || variant === 'embedded') {
      return;
    }
    const anchor = containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const panelWidth = Math.min(352, vw - margin * 2);

    let left = rect.right - panelWidth;
    if (variant === 'sidebar') {
      left = rect.right + 10;
      if (left + panelWidth > vw - margin) {
        left = rect.left;
      }
    } else if (variant === 'floating') {
      left = rect.left;
    }
    left = Math.max(margin, Math.min(left, vw - panelWidth - margin));

    const spaceBelow = Math.max(0, vh - rect.bottom - margin);
    const spaceAbove = Math.max(0, rect.top - margin);
    const openUpward =
      variant === 'sidebar' || variant === 'floating'
        ? spaceAbove >= 320 || spaceAbove > spaceBelow
        : spaceBelow < 360 && spaceAbove > spaceBelow;

    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(
      240,
      Math.min(Math.floor(vh * 0.82), 620, Math.floor(availableSpace - 16))
    );

    if (openUpward) {
      setPopoverLayout({
        left,
        bottom: Math.max(margin, vh - rect.top + 8),
        maxHeight,
        width: panelWidth,
      });
    } else {
      setPopoverLayout({
        left,
        top: Math.max(margin, rect.bottom + 8),
        maxHeight,
        width: panelWidth,
      });
    }
  }, [expanded, isMobileViewport, variant]);

  useEffect(() => {
    if (!expanded || variant === 'embedded') return;
    setSheetDragY(0);
    updatePopoverPosition();
    if (isMobileViewport) return;
    const onReflow = () => updatePopoverPosition();
    window.addEventListener('resize', onReflow, { passive: true });
    window.addEventListener('scroll', onReflow, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, { capture: true });
    };
  }, [expanded, isMobileViewport, variant, updatePopoverPosition]);

  const persistSession = useCallback(
    async (completed: boolean): Promise<boolean> => {
      const total = Math.max(1, totalRef.current);
      const eff = Math.min(total, effectiveRef.current);
      const events = distractionsRef.current;
      const startedAt = sessionStartIsoRef.current || new Date().toISOString();
      const endedAt = new Date().toISOString();
      const sessionId = createId('pomo');

      const record = {
        id: sessionId,
        topic: goalTopic.trim(),
        preset: presetId,
        planned_seconds: focusMinutes * 60,
        total_session_seconds: total,
        effective_focus_seconds: eff,
        distraction_count: events.length,
        distraction_seconds: events.reduce((a, e) => a + e.duration_seconds, 0),
        ambient_track: track,
        distraction_events: events,
        completed,
        duration_minutes: focusMinutes,
        room_code: coStudyRoom?.room_code,
        started_at: startedAt,
        ended_at: endedAt,
        created_at_ms: Date.now(),
        retry_count: 0,
      };

      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (!getAuthToken() || offlineNow) {
        await putOfflinePomodoroSession(record);
        if (completed && offlineNow) {
          toast.info(
            'Mạng đang chập chờn — phiên tập trung đã được lưu an toàn trên thiết bị và sẽ tự cộng thưởng khi có mạng trở lại.'
          );
        }
        return false;
      }

      try {
        await api.post('/api/focus/sessions', {
          topic: record.topic,
          preset: record.preset,
          planned_seconds: record.planned_seconds,
          total_session_seconds: record.total_session_seconds,
          effective_focus_seconds: record.effective_focus_seconds,
          distraction_count: record.distraction_count,
          distraction_seconds: record.distraction_seconds,
          strict_mode: false,
          broken_focus: false,
          ambient_track: record.ambient_track,
          distraction_events: record.distraction_events,
          completed: record.completed,
          started_at: record.started_at,
          ended_at: record.ended_at,
        });
        return true;
      } catch {
        await putOfflinePomodoroSession(record);
        if (completed) {
          toast.info(
            'Phiên tập trung đã được lưu an toàn trên thiết bị và sẽ tự đồng bộ khi có mạng trở lại.'
          );
        }
        return false;
      }
    },
    [goalTopic, presetId, focusMinutes, track, coStudyRoom?.room_code, toast]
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
      const target = e.target as Node;
      const inTrigger = Boolean(containerRef.current?.contains(target));
      const inPortal = Boolean(portalPanelRef.current?.contains(target));
      if (!inTrigger && !inPortal) {
        setExpanded(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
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
      void clearOfflinePomodoroDraft();
      void persistSession(true).then((sentOnline) => {
        if (!sentOnline) return;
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
        }
      });
      if (!getAuthToken()) {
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
      void persistSession(false);
    }
    void clearOfflinePomodoroDraft();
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

  const renderPanelBody = (tab: PopoverTabId) => (
    <StudyFocusPanelBody
      activeTab={tab}
      mode={mode}
      secondsLeft={secondsLeft}
      running={running}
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
      onToggleRunning={toggleRunning}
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

  const tabSwitcherEl = (
    <div
      role="tablist"
      aria-label="Phân khu Học tập trung và Âm thanh"
      className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-muted/70 p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={popoverTab === 'focus'}
        onClick={() => setPopoverTab('focus')}
        className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors ${
          popoverTab === 'focus'
            ? 'bg-accent-600 text-white shadow-sm'
            : 'text-ink-secondary hover:bg-surface hover:text-ink'
        }`}
      >
        <Timer className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Tập trung & Phòng học</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={popoverTab === 'audio'}
        onClick={() => setPopoverTab('audio')}
        className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors ${
          popoverTab === 'audio'
            ? 'bg-accent-600 text-white shadow-sm'
            : 'text-ink-secondary hover:bg-surface hover:text-ink'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Âm thanh 3 kênh</span>
      </button>
    </div>
  );

  const popoverPanel =
    expanded && typeof document !== 'undefined'
      ? createPortal(
          isMobileViewport ? (
            <div
              className="no-print fixed inset-0 z-[80] flex items-end bg-zinc-950/60"
              role="dialog"
              aria-modal="true"
              aria-label="Học chung, Tập trung và Âm thanh 3 kênh"
              onClick={() => setExpanded(false)}
            >
              <div
                ref={portalPanelRef}
                style={{
                  transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
                  transition: sheetTouchStartYRef.current === null ? 'transform 180ms ease-out' : 'none',
                }}
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] text-xs text-ink shadow-2xl"
              >
                {/* Swipe-down Drag Handle */}
                <div
                  onTouchStart={(e) => {
                    sheetTouchStartYRef.current = e.touches[0]?.clientY ?? null;
                  }}
                  onTouchMove={(e) => {
                    if (sheetTouchStartYRef.current === null) return;
                    const dy = (e.touches[0]?.clientY ?? 0) - sheetTouchStartYRef.current;
                    setSheetDragY(dy > 0 ? dy : 0);
                  }}
                  onTouchEnd={() => {
                    const shouldClose = sheetDragY > 72;
                    sheetTouchStartYRef.current = null;
                    setSheetDragY(0);
                    if (shouldClose) setExpanded(false);
                  }}
                  className="flex cursor-grab items-center justify-center pt-2.5 pb-1 active:cursor-grabbing"
                >
                  <span className="h-1.5 w-12 rounded-full bg-line-strong" />
                </div>

                {/* Sticky Drawer Header */}
                <div className="shrink-0 space-y-2.5 border-b border-line px-4 pb-3 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Timer className="h-4 w-4 shrink-0 text-accent-600" />
                      <span className="truncate text-sm font-bold text-ink">
                        Học chung & Tập trung
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpanded(false)}
                      aria-label="Đóng bảng học tập trung"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  {tabSwitcherEl}
                </div>

                {/* Scrollable Body */}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
                  {renderPanelBody(popoverTab)}
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={portalPanelRef}
              role="dialog"
              aria-label="Học chung, Tập trung và Âm thanh 3 kênh"
              style={{
                position: 'fixed',
                left: popoverLayout?.left ?? 16,
                top: popoverLayout?.top,
                bottom: popoverLayout?.bottom,
                width: popoverLayout?.width ?? 348,
                maxHeight: popoverLayout?.maxHeight ?? 580,
                zIndex: 80,
              }}
              className="no-print flex flex-col overflow-hidden rounded-2xl border border-line bg-surface text-xs text-ink shadow-2xl"
            >
              {/* Sticky Popover Header */}
              <div className="shrink-0 space-y-2.5 border-b border-line bg-surface px-3.5 pb-2.5 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Timer className="h-4 w-4 shrink-0 text-accent-600" />
                    <span className="truncate text-xs font-bold text-ink">
                      Học chung & Tập trung
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    aria-label="Đóng bảng học tập trung"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {tabSwitcherEl}
              </div>

              {/* Smooth Inner Scroll */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3.5">
                {renderPanelBody(popoverTab)}
              </div>
            </div>
          ),
          document.body
        )
      : null;

  if (variant === 'embedded') {
    return (
      <div
        ref={containerRef}
        data-tour-id="focus-study-bar"
        className={`space-y-3 text-xs ${className}`}
      >
        {tabSwitcherEl}
        {renderPanelBody(popoverTab)}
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
