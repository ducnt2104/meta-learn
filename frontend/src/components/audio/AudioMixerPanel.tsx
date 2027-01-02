import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bookmark,
  CloudRain,
  Coffee,
  Flame,
  Headphones,
  ListPlus,
  Loader2,
  Music2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Save,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Youtube,
} from 'lucide-react';
import { useAudioOptional } from '@/contexts/AudioContext';
import { AMBIENT_LAYERS_META, type AmbientLayerId } from '@/effects/bgmEngine';
import { CURATED_YOUTUBE_PRESETS, parseYouTubeUrl } from './YouTubePlayerBridge';

export interface AudioMixerPanelProps {
  compact?: boolean;
  className?: string;
}

function AmbientLayerIcon({ id }: { id: AmbientLayerId }) {
  switch (id) {
    case 'rain':
      return <CloudRain className="h-3.5 w-3.5 text-sky-500" />;
    case 'cafe':
      return <Coffee className="h-3.5 w-3.5 text-amber-500" />;
    case 'waves':
      return <Waves className="h-3.5 w-3.5 text-cyan-500" />;
    case 'campfire':
      return <Flame className="h-3.5 w-3.5 text-orange-500" />;
    case 'whitenoise':
    default:
      return <Radio className="h-3.5 w-3.5 text-slate-400" />;
  }
}

/**
 * Audio Mixer v2 Panel (100% Plain Vietnamese UX, Mobile-First):
 * - 5 Independent Mixer Channels: Âm lượng tổng, Nhạc nền, Môi trường (5 lớp trộn song song),
 *   Hiệu ứng giao diện/Nâng cấp/Mở rương, và Chuông Pomodoro
 * - Integrated YouTube IFrame Player (single video & playlist URL + curated Vietnamese/Lo-fi focus presets)
 * - Personal Mixer Presets (save / apply / delete)
 */
export const AudioMixerPanel: React.FC<AudioMixerPanelProps> = ({
  compact = false,
  className = '',
}) => {
  const audio = useAudioOptional();
  const [ytInput, setYtInput] = useState('');
  const [ytError, setYtError] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [presetMsg, setPresetMsg] = useState<string | null>(null);

  if (!audio) return null;

  const activeAmbientCount = AMBIENT_LAYERS_META.filter(
    (layer) => audio.ambientLayers[layer.id]?.enabled,
  ).length;

  const handleYouTubeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setYtError(null);
    const parsed = parseYouTubeUrl(ytInput);
    if (!parsed.valid) {
      setYtError(parsed.error || 'Đường dẫn YouTube chưa hợp lệ.');
      return;
    }
    const res = await audio.playYouTubeUrl(ytInput);
    if (!res.ok) {
      setYtError(res.error || 'Không thể phát video YouTube này.');
    } else {
      setYtInput('');
    }
  };

  const handleYouTubeEnqueue = () => {
    setYtError(null);
    const parsed = parseYouTubeUrl(ytInput);
    if (!parsed.valid) {
      setYtError(parsed.error || 'Đường dẫn YouTube chưa hợp lệ.');
      return;
    }
    const res = audio.enqueueYouTubeUrl(ytInput);
    if (!res.ok) {
      setYtError(res.error || 'Không thể thêm vào hàng đợi.');
    } else {
      setYtInput('');
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const res = audio.saveAudioPreset(presetName);
    if (!res.ok) {
      setPresetMsg(res.error || 'Không thể lưu cấu hình.');
      return;
    }
    setPresetName('');
    setPresetMsg('Đã lưu bộ trộn âm thanh cá nhân!');
    window.setTimeout(() => setPresetMsg(null), 2600);
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* 1. 5 Independent Master Channels */}
      <section className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Sliders className="h-4 w-4 text-accent-600" />
              Bộ trộn âm thanh 4 kênh độc lập
            </h3>
            <p className="text-xs text-ink-muted">
              Cân chỉnh riêng Âm lượng tổng, Hiệu ứng tương tác, Cảnh báo kỷ luật và Nhạc nền — lưu tự động theo thiết bị.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => audio.setMasterMuted(!audio.masterMuted)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                audio.masterMuted
                  ? 'border-status-danger bg-status-danger/15 text-status-danger'
                  : 'border-line bg-surface text-ink-secondary hover:text-ink'
              }`}
            >
              {audio.masterMuted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span>{audio.masterMuted ? 'Đã tắt toàn bộ âm thanh' : 'Tắt toàn bộ âm thanh'}</span>
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={audio.beatSyncEnabled}
              onClick={audio.toggleBeatSync}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                audio.beatSyncEnabled
                  ? 'border-accent-500 bg-accent-600/15 text-accent-600 dark:text-accent-400'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Hiệu ứng theo nhạc</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  audio.beatSyncEnabled ? 'bg-emerald-500' : 'bg-ink-muted/40'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => audio.playAlertSfx('lockdown_violation')}
              className="btn-secondary min-h-[36px] px-2.5 py-1 text-[11px] font-semibold"
              title="Nghe thử âm thanh cảnh báo kỷ luật"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
              Thử cảnh báo
            </button>
            <button
              type="button"
              onClick={() => audio.playPomodoroBell('end')}
              className="btn-secondary min-h-[36px] px-2.5 py-1 text-[11px] font-semibold"
              title="Nghe thử tiếng chuông báo hết phiên tập trung"
            >
              <Bell className="h-3.5 w-3.5 text-amber-500" />
              Thử chuông
            </button>
            <button
              type="button"
              onClick={() => audio.playSfx('upgrade_tier_7')}
              className="btn-secondary min-h-[36px] px-2.5 py-1 text-[11px] font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              Thử hiệu ứng
            </button>
          </div>
        </div>

        <div
          className={`grid gap-3 ${
            compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
          }`}
        >
          {/* Channel 1: Master */}
          <div className="space-y-2 rounded-xl border border-accent-500/30 bg-accent-600/5 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Volume2 className="h-4 w-4 text-accent-600" />
                Âm lượng tổng
              </span>
              <button
                type="button"
                onClick={() => audio.setMasterMuted(!audio.masterMuted)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface hover:text-ink"
                aria-label={audio.masterMuted ? 'Bật âm lượng tổng' : 'Tắt âm lượng tổng'}
              >
                {audio.masterMuted ? (
                  <VolumeX className="h-4 w-4 text-status-danger" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.masterMuted ? 0 : audio.masterVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (audio.masterMuted && v > 0) audio.setMasterMuted(false);
                audio.setMasterVolume(v);
              }}
              aria-label="Âm lượng tổng"
              className="w-full accent-accent-600"
            />
            <p className="text-right font-mono text-[11px] font-bold tabular-nums text-accent-600 dark:text-accent-400">
              {audio.masterMuted ? 'Tắt toàn bộ' : `${Math.round(audio.masterVolume * 100)}%`}
            </p>
          </div>

          {/* Channel 2: BGM / YouTube / MP3 */}
          <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Music2 className="h-4 w-4 text-indigo-500" />
                Nhạc nền
              </span>
              <button
                type="button"
                onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface hover:text-ink"
                aria-label={audio.bgmMuted ? 'Bật nhạc nền' : 'Tắt nhạc nền'}
              >
                {audio.bgmMuted ? (
                  <VolumeX className="h-4 w-4 text-status-danger" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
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
              className="w-full accent-indigo-600"
            />
            <p className="text-right font-mono text-[11px] font-semibold tabular-nums text-ink-muted">
              {audio.bgmMuted ? 'Tắt tiếng' : `${Math.round(audio.bgmVolume * 100)}%`}
            </p>
          </div>

          {/* Channel 3: Ambient Master */}
          <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <CloudRain className="h-4 w-4 text-sky-500" />
                Môi trường
              </span>
              <button
                type="button"
                onClick={() => audio.setAmbientMuted(!audio.ambientMuted)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface hover:text-ink"
                aria-label={audio.ambientMuted ? 'Bật âm thanh môi trường' : 'Tắt âm thanh môi trường'}
              >
                {audio.ambientMuted ? (
                  <VolumeX className="h-4 w-4 text-status-danger" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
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
                audio.setAmbientVolume(v);
              }}
              aria-label="Âm lượng Môi trường"
              className="w-full accent-sky-600"
            />
            <p className="text-right font-mono text-[11px] font-semibold tabular-nums text-ink-muted">
              {audio.ambientMuted
                ? 'Tắt tiếng'
                : `${Math.round(audio.ambientVolume * 100)}% · ${activeAmbientCount} lớp`}
            </p>
          </div>

          {/* Channel 4: SFX */}
          <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Headphones className="h-4 w-4 text-emerald-500" />
                Hiệu ứng tương tác
              </span>
              <button
                type="button"
                onClick={() => audio.setSfxMuted(!audio.sfxMuted)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface hover:text-ink"
                aria-label={audio.sfxMuted ? 'Bật hiệu ứng tương tác' : 'Tắt hiệu ứng tương tác'}
              >
                {audio.sfxMuted ? (
                  <VolumeX className="h-4 w-4 text-status-danger" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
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
              aria-label="Âm lượng Hiệu ứng tương tác"
              className="w-full accent-emerald-600"
            />
            <p className="text-right font-mono text-[11px] font-semibold tabular-nums text-ink-muted">
              {audio.sfxMuted ? 'Tắt tiếng' : `${Math.round(audio.sfxVolume * 100)}%`}
            </p>
          </div>

          {/* Channel 5: Discipline Alerts & Pomodoro Bell */}
          <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Bell className="h-4 w-4 text-amber-500" />
                Cảnh báo kỷ luật
              </span>
              <button
                type="button"
                onClick={() => audio.setPomodoroBellMuted(!audio.pomodoroBellMuted)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface hover:text-ink"
                aria-label={audio.pomodoroBellMuted ? 'Bật cảnh báo kỷ luật' : 'Tắt cảnh báo kỷ luật'}
              >
                {audio.pomodoroBellMuted ? (
                  <VolumeX className="h-4 w-4 text-status-danger" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.pomodoroBellMuted ? 0 : audio.pomodoroBellVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (audio.pomodoroBellMuted && v > 0) audio.setPomodoroBellMuted(false);
                audio.setPomodoroBellVolume(v);
              }}
              aria-label="Âm lượng Cảnh báo kỷ luật"
              className="w-full accent-amber-500"
            />
            <p className="text-right font-mono text-[11px] font-semibold tabular-nums text-ink-muted">
              {audio.pomodoroBellMuted
                ? 'Tắt tiếng'
                : `${Math.round(audio.pomodoroBellVolume * 100)}%`}
            </p>
          </div>
        </div>

        {/* Multi-Layer Simultaneous Ambient Mixer */}
        <div className="space-y-2.5 border-t border-line pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">
              Trộn nhiều lớp âm thanh môi trường cùng lúc
            </span>
            <span className="text-[11px] text-ink-muted">
              Bật song song Mưa rơi + Quán cà phê + Lửa trại... hòa cùng nhạc YouTube hoặc nhạc nền
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {AMBIENT_LAYERS_META.map((layer) => {
              const st = audio.ambientLayers[layer.id];
              return (
                <div
                  key={layer.id}
                  className={`space-y-2 rounded-xl border p-2.5 transition-all ${
                    st.enabled
                      ? 'border-sky-500/60 bg-sky-500/10'
                      : 'border-line bg-surface hover:bg-surface-muted/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => audio.setAmbientLayerEnabled(layer.id, !st.enabled)}
                    className="flex w-full items-center justify-between gap-1.5 text-left"
                    title={layer.description}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <AmbientLayerIcon id={layer.id} />
                      <span>{layer.label}</span>
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        st.enabled
                          ? 'bg-sky-500 text-white'
                          : 'bg-surface-muted text-ink-muted'
                      }`}
                    >
                      {st.enabled ? 'Bật' : 'Tắt'}
                    </span>
                  </button>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={st.enabled ? st.volume : 0}
                      onChange={(e) => audio.setAmbientLayerVolume(layer.id, Number(e.target.value))}
                      aria-label={`Âm lượng lớp ${layer.label}`}
                      className="w-full accent-sky-500"
                    />
                    <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                      {st.enabled ? `${Math.round(st.volume * 100)}%` : '0%'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. YouTube Music & Study Playlist Player */}
      <section className="card space-y-3.5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Youtube className="h-4 w-4 text-rose-500" />
              Trình phát Nhạc Học Tập YouTube
            </h3>
            <p className="text-xs text-ink-muted">
              Dán đường dẫn video hoặc danh sách phát YouTube yêu thích — tự phát nền và trộn mượt với tiếng mưa / quán cà phê.
            </p>
          </div>
          {audio.sourceMode === 'youtube' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-300">
              {audio.youtubeState.isBuffering ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : audio.youtubeState.isPlaying ? (
                <Play className="h-3 w-3" />
              ) : (
                <Pause className="h-3 w-3" />
              )}
              <span className="max-w-[180px] truncate">
                {audio.youtubeState.title || 'Đang dùng YouTube'}
              </span>
            </span>
          )}
        </div>

        <form onSubmit={handleYouTubeSubmit} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={ytInput}
            onChange={(e) => {
              setYtInput(e.target.value);
              setYtError(null);
            }}
            placeholder="Dán link YouTube (watch?v=..., youtu.be/..., hoặc playlist list=...)..."
            className="input min-w-0 flex-1 py-2 text-xs"
          />
          <div className="flex shrink-0 gap-2">
            <button
              type="submit"
              className="btn-accent min-h-[40px] flex-1 px-4 text-xs font-bold sm:flex-none"
            >
              <Play className="h-3.5 w-3.5" />
              Phát ngay
            </button>
            <button
              type="button"
              onClick={handleYouTubeEnqueue}
              className="btn-secondary min-h-[40px] px-3 text-xs font-semibold"
              title="Thêm vào hàng đợi phát"
            >
              <ListPlus className="h-3.5 w-3.5" />
              Hàng đợi
            </button>
          </div>
        </form>
        {ytError && <p className="text-xs font-medium text-status-danger">{ytError}</p>}

        {/* Transport & Repeat bar when YouTube is active */}
        {audio.sourceMode === 'youtube' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={audio.prevTrack}
                className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface"
                aria-label="Bài trước"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={audio.togglePlay}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-700"
                aria-label={audio.isPlaying ? 'Tạm dừng' : 'Phát'}
              >
                {audio.isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={audio.nextTrack}
                className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface"
                aria-label="Bài sau"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  audio.setRepeatMode(
                    audio.repeatMode === 'all' ? 'one' : audio.repeatMode === 'one' ? 'none' : 'all',
                  )
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                  audio.repeatMode !== 'none'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    : 'text-ink-muted hover:bg-surface'
                }`}
                aria-label="Đổi chế độ lặp"
              >
                {audio.repeatMode === 'one' ? (
                  <Repeat1 className="h-3.5 w-3.5" />
                ) : (
                  <Repeat className="h-3.5 w-3.5" />
                )}
                <span>
                  {audio.repeatMode === 'one'
                    ? 'Lặp 1 bài'
                    : audio.repeatMode === 'all'
                    ? 'Lặp danh sách'
                    : 'Không lặp'}
                </span>
              </button>
            </div>
            <span className="truncate text-[11px] font-medium text-ink-secondary">
              {audio.youtubeState.title || 'Trình Phát Nhạc Tập Trung'}
            </span>
          </div>
        )}

        {/* Persistent Focus Queue */}
        {audio.youtubeQueue.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-line bg-surface-muted/35 p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-ink">
                Hàng đợi phát ({audio.youtubeQueue.length})
              </span>
              <button
                type="button"
                onClick={audio.clearYouTubeQueue}
                className="text-ink-muted hover:text-status-danger"
              >
                Xóa tất cả
              </button>
            </div>
            <ul className="max-h-36 space-y-1 overflow-y-auto">
              {audio.youtubeQueue.map((item, idx) => {
                const isCur = audio.sourceMode === 'youtube' && audio.youtubeQueueIndex === idx;
                return (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs ${
                      isCur ? 'bg-rose-500/15 font-semibold text-rose-700 dark:text-rose-300' : 'hover:bg-surface'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void audio.playYouTubeQueueIndex(idx)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="font-mono text-[10px] text-ink-muted">{idx + 1}.</span>
                      <span className="truncate">{item.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => audio.removeYouTubeQueueItem(item.id)}
                      className="rounded p-1 text-ink-muted hover:text-status-danger"
                      aria-label={`Xóa ${item.title}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Curated Vietnamese & Lo-fi Study Presets */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-ink-secondary">
            Gợi ý nhanh cho phiên tập trung:
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CURATED_YOUTUBE_PRESETS.map((preset) => {
              const isCurrent =
                audio.sourceMode === 'youtube' && audio.youtubeState.videoId === preset.videoId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    if (isCurrent && audio.isPlaying) {
                      audio.pauseAudio();
                    } else {
                      void audio.playYouTubeUrl(preset.url, preset.title);
                    }
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                    isCurrent
                      ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500'
                      : 'border-line bg-surface hover:bg-surface-muted/60'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">{preset.title}</p>
                    <p className="truncate text-[10px] text-ink-muted">{preset.subtitle}</p>
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-500">
                    {isCurrent && audio.isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Save & Load Personal Audio Presets */}
      <section className="card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Bookmark className="h-4 w-4 text-amber-500" />
              Cấu hình Âm thanh đã lưu ({audio.mixerPresets.length})
            </h3>
            <p className="text-xs text-ink-muted">
              Lưu lại bộ phối âm yêu thích (ví dụ: "Ôn Toán đêm mưa", "Thi thử yên tĩnh") để bật lại chỉ với 1 chạm.
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePreset} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Đặt tên cấu hình hiện tại..."
            className="input max-w-sm py-1.5 text-xs"
          />
          <button type="submit" className="btn-secondary min-h-[38px] px-3.5 text-xs font-semibold">
            <Save className="h-3.5 w-3.5" />
            Lưu cấu hình này
          </button>
        </form>
        {presetMsg && <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{presetMsg}</p>}

        {audio.mixerPresets.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {audio.mixerPresets.map((preset) => (
              <div
                key={preset.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-muted/50 px-3 py-1.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => audio.applyAudioPreset(preset.id)}
                  className="font-semibold text-ink hover:text-accent-600"
                >
                  {preset.name}
                </button>
                <button
                  type="button"
                  onClick={() => audio.deleteAudioPreset(preset.id)}
                  className="rounded p-0.5 text-ink-muted hover:bg-status-danger/10 hover:text-status-danger"
                  aria-label={`Xóa cấu hình ${preset.name}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default AudioMixerPanel;
