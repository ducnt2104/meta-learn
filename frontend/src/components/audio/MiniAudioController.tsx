import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  CloudRain,
  Disc3,
  Headphones,
  Link2,
  ListPlus,
  Loader2,
  Mic,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Youtube,
} from 'lucide-react';
import {
  AMBIENT_LAYERS_META,
  getFocusBgmCatalog,
  resolveFocusBgmMeta,
} from '@/effects/bgmEngine';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { CustomAudioUriModal } from './CustomAudioUriModal';
import { CURATED_YOUTUBE_PRESETS, parseYouTubeUrl } from './YouTubePlayerBridge';

export interface MiniAudioControllerProps {
  variant?: 'hub' | 'topbar' | 'inline' | 'lockdown';
  onOpenFullPlayer?: () => void;
  className?: string;
}

function formatMiniTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const MINI_BAR_COUNT = 14;
const MINI_BAR_INDICES = Array.from({ length: MINI_BAR_COUNT }, (_, i) => i);

/**
 * Zero-re-render GPU spectrum visualizer bars reacting to real Web Audio FFT frequencies.
 */
const LiveSpectrumBars: React.FC<{
  isPlaying: boolean;
  accentColor?: string;
  compact?: boolean;
}> = ({ isPlaying, accentColor = '#6366F1', compact = false }) => {
  const audio = useAudioOptional();
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const barCount = compact ? 8 : MINI_BAR_COUNT;

  useEffect(() => {
    if (!audio) return;
    if (!isPlaying) {
      for (let i = 0; i < barCount; i += 1) {
        const el = barRefs.current[i];
        if (el) el.style.transform = 'scaleY(0.14)';
      }
      return;
    }
    return audio.subscribeSpectrum((bars) => {
      for (let i = 0; i < barCount; i += 1) {
        const el = barRefs.current[i];
        if (!el) continue;
        const level = Math.max(0.12, Math.min(1, (bars[i] ?? 0) * 1.15));
        el.style.transform = `scaleY(${level.toFixed(3)})`;
      }
    }, barCount);
  }, [audio, isPlaying, barCount]);

  return (
    <div
      className={`flex items-end gap-[2px] ${compact ? 'h-4' : 'h-6'}`}
      aria-hidden="true"
    >
      {MINI_BAR_INDICES.slice(0, barCount).map((idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className="h-full w-[3px] origin-bottom rounded-full transition-opacity duration-200 will-change-transform"
          style={{
            backgroundColor: accentColor,
            opacity: isPlaying ? 0.92 : 0.35,
            transform: 'scaleY(0.14)',
          }}
        />
      ))}
    </div>
  );
};

/**
 * Embeddable compact global audio controller (zero `fixed` overlap).
 * Includes Live Mini Audio Visualizer, "Giật nền theo nhạc" toggle, 4-channel mixer,
 * and quick Neural Voice selector.
 */
export const MiniAudioController: React.FC<MiniAudioControllerProps> = ({
  variant = 'hub',
  onOpenFullPlayer,
  className = '',
}) => {
  const audio = useAudioOptional();
  const { isOwned } = useEconomy();
  const [uriModalOpen, setUriModalOpen] = useState(false);
  const [showMixer, setShowMixer] = useState(variant === 'hub');
  const [quickYtUrl, setQuickYtUrl] = useState('');

  if (!audio) return null;

  const fullCatalog = getFocusBgmCatalog();
  const activeBgmMeta = resolveFocusBgmMeta(audio.activeBgmPackId);
  const ownedBgmPacks = fullCatalog.filter((p) => p.price === 0 || isOwned(p.id));
  const nowPlayingLabel =
    audio.sourceMode === 'youtube'
      ? audio.youtubeState.title || 'YouTube Học Tập'
      : audio.sourceMode === 'custom_uri' && audio.activeTrack
      ? audio.activeTrack.title
      : activeBgmMeta?.name ?? 'Nhạc nền tập trung';
  const activeAccent =
    audio.sourceMode === 'youtube' ? '#F43F5E' : activeBgmMeta?.accentColor ?? '#6366F1';

  if (variant === 'lockdown') {
    const coverUrl = audio.sourceMode === 'youtube' ? audio.youtubeState.thumbnailUrl : null;
    const duration = Math.max(0, audio.durationSec);
    const current = Math.min(audio.currentTimeSec, duration || audio.currentTimeSec);
    return (
      <div
        className={`w-full max-w-xl rounded-2xl border border-white/15 bg-white/10 p-3 text-xs text-white shadow-xl backdrop-blur-xl ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/25 bg-black/30">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt=""
                  className={`h-full w-full object-cover ${audio.isPlaying ? 'animate-spin' : ''}`}
                  style={audio.isPlaying ? { animationDuration: '9s' } : undefined}
                />
              ) : (
                <Disc3
                  className={`h-5 w-5 ${audio.isPlaying ? 'animate-spin' : ''}`}
                  style={{ color: activeAccent, animationDuration: '6s' }}
                />
              )}
              <span className="absolute h-2 w-2 rounded-full bg-slate-950" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">{nowPlayingLabel}</p>
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-white/70">
                <LiveSpectrumBars isPlaying={audio.isPlaying} accentColor={activeAccent} compact />
                <span className="font-mono tabular-nums">
                  {duration > 0
                    ? `${formatMiniTime(current)} / ${formatMiniTime(duration)}`
                    : audio.isPlaying
                    ? 'Đang phát nền'
                    : 'Chọn nhạc tập trung'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={audio.prevTrack}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Bài trước"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={audio.togglePlay}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-500 text-white shadow hover:bg-accent-400"
              aria-label={audio.isPlaying ? 'Tạm dừng nhạc' : 'Phát nhạc'}
            >
              {audio.isLoadingStream ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : audio.isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={audio.nextTrack}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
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
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                audio.repeatMode !== 'none'
                  ? 'bg-white/20 text-white'
                  : 'text-white/60 hover:bg-white/10'
              }`}
              aria-label="Chế độ lặp"
            >
              {audio.repeatMode === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
              aria-label={audio.bgmMuted ? 'Bật tiếng nhạc' : 'Tắt tiếng nhanh'}
            >
              {audio.bgmMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {duration > 0 && (
          <div className="mt-2 flex items-center gap-2 font-mono text-[10px] tabular-nums text-white/70">
            <span>{formatMiniTime(current)}</span>
            <input
              type="range"
              min={0}
              max={duration}
              step={1}
              value={current}
              onChange={(e) => audio.seekTo(Number(e.target.value))}
              aria-label="Tua thời gian nhạc"
              className="w-full accent-accent-400"
            />
            <span>{formatMiniTime(duration)}</span>
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {CURATED_YOUTUBE_PRESETS.slice(0, 4).map((preset) => {
            const active =
              audio.sourceMode === 'youtube' && audio.youtubeState.videoId === preset.videoId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  active && audio.isPlaying
                    ? audio.pauseAudio()
                    : void audio.playYouTubeUrl(preset.url, preset.title)
                }
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-rose-400 bg-rose-500/30 text-white'
                    : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
                }`}
              >
                {preset.title}
              </button>
            );
          })}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickYtUrl.trim()) return;
              if (parseYouTubeUrl(quickYtUrl).valid) {
                void audio.playYouTubeUrl(quickYtUrl);
                setQuickYtUrl('');
              }
            }}
            className="flex min-w-[180px] flex-1 items-center gap-1"
          >
            <input
              value={quickYtUrl}
              onChange={(e) => setQuickYtUrl(e.target.value)}
              placeholder="Dán link YouTube..."
              className="h-7 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-2 text-[11px] text-white placeholder:text-white/45 focus:border-accent-400 focus:outline-none"
            />
            <button
              type="submit"
              className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-white/15 px-2 text-[10px] font-bold text-white hover:bg-white/25"
            >
              Phát
            </button>
            <button
              type="button"
              onClick={() => {
                if (!quickYtUrl.trim()) return;
                if (parseYouTubeUrl(quickYtUrl).valid) {
                  audio.enqueueYouTubeUrl(quickYtUrl);
                  setQuickYtUrl('');
                }
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              aria-label="Thêm link YouTube vào hàng đợi"
              title="Thêm vào hàng đợi"
            >
              <ListPlus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (variant === 'topbar') {
    return (
      <>
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-muted/75 px-2 py-1 text-xs ${className}`}
        >
          <button
            type="button"
            onClick={audio.togglePlay}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-600 text-white hover:bg-accent-700"
            aria-label={audio.isPlaying ? 'Tạm dừng nhạc nền' : 'Phát nhạc nền'}
          >
            {audio.isLoadingStream ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : audio.isPlaying ? (
              <Pause className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3" />
            )}
          </button>
          <LiveSpectrumBars isPlaying={audio.isPlaying} accentColor={activeAccent} compact />
          <button
            type="button"
            onClick={() => (onOpenFullPlayer ? onOpenFullPlayer() : setUriModalOpen(true))}
            className="max-w-[120px] truncate pr-1 text-[11px] font-medium text-ink hover:text-accent-600"
            title={nowPlayingLabel}
          >
            {nowPlayingLabel}
          </button>
          <button
            type="button"
            onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
            className="rounded-full p-1 text-ink-muted hover:bg-surface hover:text-ink"
            aria-label={audio.bgmMuted ? 'Bật tiếng nhạc nền' : 'Tắt tiếng nhạc nền'}
          >
            {audio.bgmMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-status-danger" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
        <CustomAudioUriModal open={uriModalOpen} onClose={() => setUriModalOpen(false)} />
      </>
    );
  }

  return (
    <>
      <div className={`space-y-3 text-xs ${className}`}>
        {/* Now Playing Strip + Live Mini Audio Visualizer */}
        <div className="space-y-2 rounded-xl border border-line bg-surface-muted/60 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={audio.togglePlay}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-600 text-white hover:bg-accent-700"
                aria-label={audio.isPlaying ? 'Tạm dừng' : 'Phát'}
              >
                {audio.isLoadingStream ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : audio.isPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{nowPlayingLabel}</p>
                <p className="text-[10px] text-ink-muted">
                  {audio.sourceMode === 'youtube'
                    ? 'YouTube Học Tập'
                    : audio.sourceMode === 'custom_uri'
                    ? 'Danh sách phát cá nhân'
                    : 'Nhạc nền Tập trung'}
                  {audio.isPlaying ? ' · Đang phát' : ' · Tạm dừng'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {audio.sourceMode === 'custom_uri' && (
                <>
                  <button
                    type="button"
                    onClick={audio.prevTrack}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                    aria-label="Bài trước"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={audio.nextTrack}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                    aria-label="Bài kế tiếp"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setUriModalOpen(true)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-accent-600"
                title="Thêm liên kết nhạc cá nhân"
                aria-label="Thêm liên kết nhạc cá nhân"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowMixer((s) => !s)}
                className={`rounded-lg p-1.5 ${
                  showMixer
                    ? 'bg-accent-600/15 text-accent-600'
                    : 'text-ink-muted hover:bg-surface hover:text-ink'
                }`}
                title="Bộ chỉnh âm lượng 4 kênh"
                aria-label="Bộ chỉnh âm lượng"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Live Frequency Visualizer + Beat-Sync Toggle Switch */}
          <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2">
            <div className="flex items-center gap-2">
              <LiveSpectrumBars isPlaying={audio.isPlaying} accentColor={activeAccent} />
              <span className="text-[10px] font-medium text-ink-muted">
                {audio.isPlaying ? 'Sóng âm thực' : 'Chờ phát nhạc'}
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={audio.beatSyncEnabled}
              onClick={audio.toggleBeatSync}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                audio.beatSyncEnabled
                  ? 'border-accent-500/60 bg-accent-600/15 text-accent-600 dark:text-accent-400'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
              title="Bật hoặc tắt hiệu ứng nền và hào quang nhịp theo nhạc để bảo vệ mắt"
            >
              <Activity className="h-3 w-3" />
              <span>Giật nền theo nhạc</span>
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  audio.beatSyncEnabled ? 'bg-emerald-500' : 'bg-ink-muted/40'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Stream Error Fallback */}
        {audio.errorMessage && (
          <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{audio.errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={audio.fallbackToBgm}
              className="rounded-md bg-surface px-2 py-1 text-[10px] font-semibold text-ink shadow-sm hover:bg-surface-muted"
            >
              Chuyển sang Nhạc nền tích hợp
            </button>
          </div>
        )}

        {/* Quick Owned Focus BGM Picker */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {ownedBgmPacks.slice(0, 10).map((pack) => {
            const active =
              audio.sourceMode === 'bgm' && audio.activeBgmPackId === pack.id && audio.isPlaying;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => (active ? audio.pauseAudio() : audio.playBgm(pack.id))}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-accent-500 bg-accent-600 text-white'
                    : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                <Music2 className="h-3 w-3" />
                <span>{pack.name}</span>
              </button>
            );
          })}
        </div>

        {/* 5 Independent Volume Sliders + Quick Ambient Layers + YouTube + Voice */}
        {showMixer && (
          <div className="space-y-2 rounded-xl border border-line bg-surface-muted/40 p-2.5">
            {/* Master Volume */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => audio.setMasterMuted(!audio.masterMuted)}
                className="flex w-20 shrink-0 items-center gap-1 text-[11px] font-semibold text-ink hover:text-accent-600"
              >
                {audio.masterMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-status-danger" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-accent-600" />
                )}
                <span>Tổng</span>
              </button>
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
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.masterMuted ? '0%' : `${Math.round(audio.masterVolume * 100)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
                className="flex w-20 shrink-0 items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
              >
                {audio.bgmMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-status-danger" />
                ) : (
                  <Music2 className="h-3.5 w-3.5 text-accent-600" />
                )}
                <span>Nhạc nền</span>
              </button>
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
                aria-label="Âm lượng nhạc nền"
                className="w-full accent-accent-600"
              />
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.bgmMuted ? '0%' : `${Math.round(audio.bgmVolume * 100)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => audio.setSfxMuted(!audio.sfxMuted)}
                className="flex w-20 shrink-0 items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
              >
                {audio.sfxMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-status-danger" />
                ) : (
                  <Headphones className="h-3.5 w-3.5 text-emerald-500" />
                )}
                <span>Hiệu ứng</span>
              </button>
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
                aria-label="Âm lượng hiệu ứng tương tác"
                className="w-full accent-emerald-600"
              />
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.sfxMuted ? '0%' : `${Math.round(audio.sfxVolume * 100)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => audio.setAmbientMuted(!audio.ambientMuted)}
                className="flex w-20 shrink-0 items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
              >
                {audio.ambientMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-status-danger" />
                ) : (
                  <CloudRain className="h-3.5 w-3.5 text-sky-500" />
                )}
                <span>Môi trường</span>
              </button>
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
                aria-label="Âm lượng không gian môi trường"
                className="w-full accent-sky-600"
              />
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.ambientMuted ? '0%' : `${Math.round(audio.ambientVolume * 100)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => audio.setPomodoroBellMuted(!audio.pomodoroBellMuted)}
                className="flex w-20 shrink-0 items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
              >
                {audio.pomodoroBellMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-status-danger" />
                ) : (
                  <Bell className="h-3.5 w-3.5 text-amber-500" />
                )}
                <span>Chuông</span>
              </button>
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
                aria-label="Âm lượng chuông Pomodoro"
                className="w-full accent-amber-500"
              />
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-ink-muted">
                {audio.pomodoroBellMuted ? '0%' : `${Math.round(audio.pomodoroBellVolume * 100)}%`}
              </span>
            </div>

            {/* Quick Multi-Layer Ambient Pills */}
            <div className="flex flex-wrap gap-1 border-t border-line/70 pt-2">
              {AMBIENT_LAYERS_META.map((layer) => {
                const on = audio.ambientLayers[layer.id]?.enabled;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => audio.setAmbientLayerEnabled(layer.id, !on)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      on
                        ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                        : 'border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {layer.label}
                  </button>
                );
              })}
            </div>

            {/* Quick YouTube Input + Preset */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickYtUrl.trim()) return;
                if (parseYouTubeUrl(quickYtUrl).valid) {
                  void audio.playYouTubeUrl(quickYtUrl);
                  setQuickYtUrl('');
                }
              }}
              className="flex items-center gap-1.5 border-t border-line/70 pt-2"
            >
              <Youtube className="h-3.5 w-3.5 shrink-0 text-rose-500" />
              <input
                value={quickYtUrl}
                onChange={(e) => setQuickYtUrl(e.target.value)}
                placeholder="Dán link YouTube..."
                className="input min-w-0 flex-1 py-1 text-[11px]"
              />
              <button
                type="submit"
                className="btn-secondary shrink-0 px-2 py-1 text-[10px] font-semibold"
              >
                Phát
              </button>
              <button
                type="button"
                onClick={() =>
                  void audio.playYouTubeUrl(
                    CURATED_YOUTUBE_PRESETS[0].url,
                    CURATED_YOUTUBE_PRESETS[0].title,
                  )
                }
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:text-rose-300"
                title="Bật nhanh nhạc Lo-fi YouTube"
              >
                Lo-fi YT
              </button>
            </form>

            {/* Compact Voice Selector */}
            <div className="flex items-center gap-1.5 border-t border-line/70 pt-2">
              <select
                value={audio.voicePackId}
                onChange={(e) => audio.setVoicePackId(e.target.value)}
                aria-label="Chọn giọng đọc tự nhiên"
                className="input min-w-0 flex-1 py-1 text-[11px]"
              >
                {audio.availableVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void audio.previewVoice(audio.voicePackId)}
                disabled={audio.voiceLoading}
                className="btn-secondary shrink-0 px-2 py-1 text-[10px] font-semibold"
                title="Nghe thử giọng đọc đang chọn"
              >
                {audio.voiceLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Mic className="h-3 w-3 text-violet-500" />
                )}
                <span>Thử</span>
              </button>
            </div>
          </div>
        )}

        {onOpenFullPlayer && (
          <button
            type="button"
            onClick={onOpenFullPlayer}
            className="btn-secondary w-full py-1.5 text-[11px] font-semibold"
          >
            Mở Trung tâm Âm thanh & Giọng đọc
          </button>
        )}
      </div>

      <CustomAudioUriModal open={uriModalOpen} onClose={() => setUriModalOpen(false)} />
    </>
  );
};

export default MiniAudioController;
