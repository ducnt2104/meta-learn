import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Disc3,
  Link2,
  ListMusic,
  ListPlus,
  Loader2,
  Lock,
  Mic,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import { RARITY_META } from '@/catalog';
import {
  AMBIENT_MODES_META,
  BGM_GENRE_META,
  getFocusBgmCatalog,
  resolveFocusBgmMeta,
  type BgmGenre,
  type BgmRarity,
} from '@/effects/bgmEngine';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { AudioMixerPanel } from './AudioMixerPanel';
import { CustomAudioUriModal } from './CustomAudioUriModal';
import { CURATED_YOUTUBE_PRESETS, parseYouTubeUrl } from './YouTubePlayerBridge';

export interface GlobalAudioPlayerProps {
  /** Compact layout suitable for Settings tabs or embedded drawers. */
  compact?: boolean;
  /** When `floating`, renders the non-blocking global Focus Music Pill + glassmorphism dock mounted outside `<Routes>`. */
  mode?: 'embedded' | 'floating';
  onNavigateToShopBgm?: () => void;
  className?: string;
}

const FULL_VIS_BAR_COUNT = 24;
const FULL_VIS_INDICES = Array.from({ length: FULL_VIS_BAR_COUNT }, (_, i) => i);
const VOICE_RATE_PRESETS = [0.85, 1.0, 1.15, 1.3];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getTrackRarityStyle(rarity: BgmRarity): {
  label: string;
  color: string;
  bgTint: string;
} {
  const fromCatalog = (
    RARITY_META as Record<string, { label: string; color: string; bgTint: string } | undefined>
  )[rarity];
  if (fromCatalog) return fromCatalog;
  if (rarity === 'supreme') {
    return { label: 'Chí tôn', color: '#FACC15', bgTint: 'rgba(250, 204, 21, 0.16)' };
  }
  if (rarity === 'limited') {
    return { label: 'Hữu hạn', color: '#FB7185', bgTint: 'rgba(251, 113, 133, 0.16)' };
  }
  return RARITY_META.common;
}

/**
 * Full embeddable Audio Control Center:
 * - 4 independent volume sliders (Nhạc nền, Hiệu ứng, Môi trường, Giọng đọc)
 * - Natural Voice Studio (6 voice packs, instant preview, 0.75x - 1.5x speed)
 * - Beat-Sync toggle ("Giật nền theo nhạc") + real-time frequency visualizer
 * - 36+ Focus BGM tracks with genre filter & search
 * - Personal Custom Audio Playlists
 */
export const GlobalAudioPlayer: React.FC<GlobalAudioPlayerProps> = ({
  compact = false,
  mode = 'embedded',
  onNavigateToShopBgm,
  className = '',
}) => {
  if (mode === 'floating') {
    return <FloatingFocusMusicDock className={className} />;
  }
  return (
    <EmbeddedGlobalAudioCenter
      compact={compact}
      onNavigateToShopBgm={onNavigateToShopBgm}
      className={className}
    />
  );
};

/**
 * Persistent global Focus Music dock mounted outside `<Routes>` in `App.tsx`.
 * Keeps YouTube & BGM playing seamlessly across route changes, Pomodoro Lockdown, and Direct Study Clock.
 * Renders a compact non-blocking glassmorphism mini pill clearing mobile bottom nav via
 * `bottom-[calc(4.75rem+env(safe-area-inset-bottom))]` and expands into a rich vinyl + equalizer player.
 */
const FloatingFocusMusicDock: React.FC<{ className?: string }> = ({ className = '' }) => {
  const audio = useAudioOptional();
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [ytInput, setYtInput] = useState('');
  const [ytErr, setYtErr] = useState<string | null>(null);
  const [showQueue, setShowQueue] = useState(false);

  // Re-surface pill whenever playback starts
  useEffect(() => {
    if (audio?.isPlaying) setDismissed(false);
  }, [audio?.isPlaying]);

  if (!audio) return null;

  const hasActiveMedia =
    audio.isPlaying ||
    audio.isLoadingStream ||
    audio.sourceMode === 'youtube' ||
    audio.youtubeQueue.length > 0;

  // Stay unobtrusive until user plays music or opens from trigger
  if (!hasActiveMedia || dismissed) return null;

  const activeBgmMeta = resolveFocusBgmMeta(audio.activeBgmPackId);
  const nowTitle =
    audio.sourceMode === 'youtube'
      ? audio.youtubeState.title || 'Nhạc Tập Trung YouTube'
      : audio.sourceMode === 'custom_uri' && audio.activeTrack
      ? audio.activeTrack.title
      : activeBgmMeta?.name ?? 'Nhạc nền tập trung';
  const coverUrl = audio.sourceMode === 'youtube' ? audio.youtubeState.thumbnailUrl : null;
  const accent = audio.sourceMode === 'youtube' ? '#F43F5E' : activeBgmMeta?.accentColor ?? '#6366F1';
  const duration = Math.max(0, audio.durationSec);
  const current = Math.min(audio.currentTimeSec, duration || audio.currentTimeSec);

  const handleYtPlay = async (e: React.FormEvent) => {
    e.preventDefault();
    setYtErr(null);
    const parsed = parseYouTubeUrl(ytInput);
    if (!parsed.valid) {
      setYtErr(parsed.error || 'Link YouTube chưa hợp lệ.');
      return;
    }
    const res = await audio.playYouTubeUrl(ytInput);
    if (!res.ok) setYtErr(res.error || 'Không thể phát link YouTube này.');
    else setYtInput('');
  };

  const handleYtQueue = () => {
    setYtErr(null);
    const parsed = parseYouTubeUrl(ytInput);
    if (!parsed.valid) {
      setYtErr(parsed.error || 'Link YouTube chưa hợp lệ.');
      return;
    }
    const res = audio.enqueueYouTubeUrl(ytInput);
    if (!res.ok) setYtErr(res.error || 'Không thể thêm vào hàng đợi.');
    else setYtInput('');
  };

  const cycleRepeat = () => {
    audio.setRepeatMode(
      audio.repeatMode === 'all' ? 'one' : audio.repeatMode === 'one' ? 'none' : 'all',
    );
  };

  return (
    <div
      data-testid="global-focus-music-dock"
      data-no-print="true"
      className={`no-print fixed left-3 z-[65] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 md:left-5 ${className}`}
    >
      {!expanded ? (
        <div className="flex max-w-[min(22rem,calc(100vw-1.5rem))] items-center gap-2 rounded-full border border-line-strong/80 bg-surface/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
          {/* Rotating Vinyl / Cover Disc */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-muted shadow-inner"
            aria-label="Mở Trình Phát Nhạc Tập Trung"
          >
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
                style={{ color: accent, animationDuration: '6s' }}
              />
            )}
            <span className="absolute h-2 w-2 rounded-full bg-surface ring-1 ring-line" />
          </button>

          {/* Track info + animated equalizer */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-ink">{nowTitle}</p>
              <p className="flex items-center gap-1.5 text-[10px] text-ink-muted">
                <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
                  {[0.55, 1, 0.72, 0.9].map((h, i) => (
                    <span
                      key={i}
                      className={`w-[2px] rounded-full ${audio.isPlaying ? 'animate-pulse' : ''}`}
                      style={{
                        height: audio.isPlaying ? `${Math.round(h * 100)}%` : '30%',
                        backgroundColor: accent,
                        animationDelay: `${i * 140}ms`,
                      }}
                    />
                  ))}
                </span>
                <span className="truncate font-mono tabular-nums">
                  {duration > 0
                    ? `${formatTime(current)} / ${formatTime(duration)}`
                    : audio.isPlaying
                    ? 'Đang phát'
                    : 'Tạm dừng'}
                </span>
              </p>
            </div>
          </button>

          {/* Quick Play/Pause + Mute + Close */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={audio.togglePlay}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-600 text-white shadow hover:bg-accent-700"
              aria-label={audio.isPlaying ? 'Tạm dừng nhạc' : 'Phát nhạc'}
            >
              {audio.isLoadingStream ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : audio.isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
              aria-label={audio.bgmMuted ? 'Bật tiếng nhạc' : 'Tắt tiếng nhanh'}
            >
              {audio.bgmMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-status-danger" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
            {!audio.isPlaying && (
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
                aria-label="Ẩn trình phát nhỏ"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Expanded Glassmorphism Trình Phát Nhạc Tập Trung Card */
        <div className="w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line-strong/80 bg-surface/95 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-muted/50 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Music2 className="h-4 w-4 shrink-0 text-accent-600" />
              <span className="truncate text-xs font-bold text-ink">
                Trình Phát Nhạc Tập Trung
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowQueue((v) => !v)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  showQueue
                    ? 'bg-accent-600 text-white'
                    : 'text-ink-muted hover:bg-surface hover:text-ink'
                }`}
              >
                Hàng đợi ({audio.youtubeQueue.length})
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink"
                aria-label="Thu gọn trình phát nhạc"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3 p-3.5 text-xs">
            {/* Vinyl Disc + Title + Equalizer */}
            <div className="flex items-center gap-3">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-accent-500/40 bg-surface-muted shadow-md">
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt=""
                    className={`h-full w-full object-cover ${audio.isPlaying ? 'animate-spin' : ''}`}
                    style={audio.isPlaying ? { animationDuration: '10s' } : undefined}
                  />
                ) : (
                  <Disc3
                    className={`h-8 w-8 ${audio.isPlaying ? 'animate-spin' : ''}`}
                    style={{ color: accent, animationDuration: '6s' }}
                  />
                )}
                <span className="absolute h-3 w-3 rounded-full bg-surface ring-2 ring-line" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-ink">{nowTitle}</p>
                <p className="truncate text-[11px] text-ink-muted">
                  {audio.sourceMode === 'youtube'
                    ? 'YouTube Học Tập · Chạy nền xuyên trang'
                    : activeBgmMeta?.moodLabel || 'Nhạc nền Tập trung'}
                </p>
                <div className="mt-1.5 flex h-3 items-end gap-0.5" aria-hidden="true">
                  {[0.45, 0.9, 0.6, 1, 0.5, 0.85, 0.7, 0.95, 0.55, 0.8].map((h, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all ${audio.isPlaying ? 'animate-pulse' : ''}`}
                      style={{
                        height: audio.isPlaying ? `${Math.round(h * 100)}%` : '22%',
                        backgroundColor: accent,
                        animationDelay: `${i * 95}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Seek Scrubber */}
            {duration > 0 && (
              <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-ink-muted">
                <span>{formatTime(current)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={1}
                  value={current}
                  onChange={(e) => audio.seekTo(Number(e.target.value))}
                  aria-label="Thanh tua thời gian"
                  className="w-full accent-accent-600"
                />
                <span>{formatTime(duration)}</span>
              </div>
            )}

            {/* Transport Controls + Volume */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={audio.prevTrack}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-muted"
                  aria-label="Bài trước"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={audio.togglePlay}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-600 text-white shadow-md hover:bg-accent-700"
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
                <button
                  type="button"
                  onClick={audio.nextTrack}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-muted"
                  aria-label="Bài sau"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    audio.repeatMode !== 'none'
                      ? 'bg-accent-600/15 text-accent-600'
                      : 'text-ink-muted hover:bg-surface-muted'
                  }`}
                  title={
                    audio.repeatMode === 'one'
                      ? 'Lặp 1 bài'
                      : audio.repeatMode === 'all'
                      ? 'Lặp danh sách'
                      : 'Không lặp'
                  }
                  aria-label="Đổi chế độ lặp"
                >
                  {audio.repeatMode === 'one' ? (
                    <Repeat1 className="h-4 w-4" />
                  ) : (
                    <Repeat className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => audio.setBgmMuted(!audio.bgmMuted)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
                  aria-label={audio.bgmMuted ? 'Bật tiếng' : 'Tắt tiếng nhanh'}
                >
                  {audio.bgmMuted ? (
                    <VolumeX className="h-4 w-4 text-status-danger" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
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
                  className="w-20 accent-accent-600"
                />
              </div>
            </div>

            {/* 1-Tap Vietnamese Focus Presets */}
            <div className="flex flex-wrap gap-1.5">
              {CURATED_YOUTUBE_PRESETS.slice(0, 4).map((preset) => {
                const isCur =
                  audio.sourceMode === 'youtube' && audio.youtubeState.videoId === preset.videoId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      isCur && audio.isPlaying
                        ? audio.pauseAudio()
                        : void audio.playYouTubeUrl(preset.url, preset.title)
                    }
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      isCur
                        ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        : 'border-line bg-surface-muted/50 text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {preset.title}
                  </button>
                );
              })}
            </div>

            {/* Paste YouTube URL or Playlist to play / enqueue */}
            <form onSubmit={handleYtPlay} className="flex items-center gap-1.5">
              <Youtube className="h-4 w-4 shrink-0 text-rose-500" />
              <input
                type="text"
                value={ytInput}
                onChange={(e) => {
                  setYtInput(e.target.value);
                  setYtErr(null);
                }}
                placeholder="Dán link video / playlist YouTube..."
                className="input min-w-0 flex-1 py-1.5 text-[11px]"
              />
              <button
                type="submit"
                className="btn-accent h-8 shrink-0 px-2.5 text-[11px] font-semibold"
              >
                Phát
              </button>
              <button
                type="button"
                onClick={handleYtQueue}
                className="btn-secondary flex h-8 w-8 shrink-0 items-center justify-center p-0"
                title="Thêm vào hàng đợi"
                aria-label="Thêm vào hàng đợi"
              >
                <ListPlus className="h-3.5 w-3.5" />
              </button>
            </form>
            {ytErr && <p className="text-[11px] text-status-danger">{ytErr}</p>}

            {/* Queue Drawer */}
            {showQueue && (
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-line bg-surface-muted/40 p-2">
                {audio.youtubeQueue.length === 0 ? (
                  <p className="py-2 text-center text-[11px] text-ink-muted">
                    Hàng đợi đang trống — dán link YouTube để thêm bài.
                  </p>
                ) : (
                  audio.youtubeQueue.map((item, idx) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] ${
                        audio.youtubeQueueIndex === idx
                          ? 'bg-accent-600/15 font-semibold text-accent-600 dark:text-accent-300'
                          : 'text-ink-secondary hover:bg-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void audio.playYouTubeQueueIndex(idx)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        {idx + 1}. {item.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => audio.removeYouTubeQueueItem(item.id)}
                        className="text-ink-muted hover:text-status-danger"
                        aria-label={`Xóa ${item.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const EmbeddedGlobalAudioCenter: React.FC<Omit<GlobalAudioPlayerProps, 'mode'>> = ({
  compact = false,
  onNavigateToShopBgm,
  className = '',
}) => {
  const audio = useAudioOptional();
  const { isOwned } = useEconomy();
  const [uriModalOpen, setUriModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistErr, setPlaylistErr] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<BgmGenre | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const visBarRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    if (!audio) return;
    if (!audio.isPlaying) {
      for (let i = 0; i < FULL_VIS_BAR_COUNT; i += 1) {
        const el = visBarRefs.current[i];
        if (el) el.style.transform = 'scaleY(0.12)';
      }
      return;
    }
    return audio.subscribeSpectrum((bars) => {
      for (let i = 0; i < FULL_VIS_BAR_COUNT; i += 1) {
        const el = visBarRefs.current[i];
        if (!el) continue;
        const level = Math.max(0.1, Math.min(1, (bars[i] ?? 0) * 1.15));
        el.style.transform = `scaleY(${level.toFixed(3)})`;
      }
    }, FULL_VIS_BAR_COUNT);
  }, [audio, audio?.isPlaying]);

  useEffect(() => {
    if (!audio?.voiceSpeaking && !audio?.voiceLoading) {
      setPreviewingVoiceId(null);
    }
  }, [audio?.voiceSpeaking, audio?.voiceLoading]);

  const bgmCatalog = useMemo(() => getFocusBgmCatalog(), []);

  const filteredBgmCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bgmCatalog.filter((track) => {
      if (selectedGenre !== 'all' && track.genre !== selectedGenre) return false;
      if (!q) return true;
      return (
        track.name.toLowerCase().includes(q) ||
        track.description.toLowerCase().includes(q) ||
        track.moodLabel.toLowerCase().includes(q)
      );
    });
  }, [bgmCatalog, selectedGenre, searchQuery]);

  if (!audio) {
    return (
      <div className="rounded-xl border border-line bg-surface-muted/40 p-4 text-xs text-ink-muted">
        Trình phát âm thanh đang khởi tạo...
      </div>
    );
  }

  const activePlaylist =
    audio.playlists.find((p) => p.id === audio.activePlaylistId) ?? audio.playlists[0];
  const activeBgmMeta = resolveFocusBgmMeta(audio.activeBgmPackId);

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const res = audio.createPlaylist(newPlaylistName);
    if (!res.ok) {
      setPlaylistErr(res.error || 'Không thể tạo danh sách phát.');
      return;
    }
    setNewPlaylistName('');
    setPlaylistErr(null);
  };

  const handlePreviewVoice = async (voiceId: string) => {
    if (previewingVoiceId === voiceId && audio.voiceSpeaking) {
      audio.stopVoice();
      setPreviewingVoiceId(null);
      return;
    }
    setPreviewingVoiceId(voiceId);
    await audio.previewVoice(voiceId);
  };

  return (
    <div className={`space-y-5 ${className}`}>
      {/* 1. Audio Mixer v2 (5 Channels + Multi-Layer Ambient + YouTube IFrame Player + Presets) */}
      <AudioMixerPanel compact={compact} />

      {/* 1B. Legacy Single-Track Ambient DSP Quick Selector + Voice Level */}
      <section className="card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className="h-4 w-4 text-violet-500" />
            <span className="text-xs font-bold text-ink">Âm lượng Giọng đọc & Sóng tập trung</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => audio.setVoiceMuted(!audio.voiceMuted)}
              className="rounded-lg p-1 text-ink-muted hover:bg-surface hover:text-ink"
              aria-label={audio.voiceMuted ? 'Bật giọng đọc' : 'Tắt giọng đọc'}
            >
              {audio.voiceMuted ? (
                <VolumeX className="h-4 w-4 text-status-danger" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.voiceMuted ? 0 : audio.voiceVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (audio.voiceMuted && v > 0) audio.setVoiceMuted(false);
                audio.setVoiceVolume(v);
              }}
              aria-label="Âm lượng Giọng đọc tự nhiên"
              className="w-28 accent-violet-600"
            />
            <span className="w-10 text-right font-mono text-[11px] font-semibold tabular-nums text-ink-muted">
              {audio.voiceMuted ? 'Tắt' : `${Math.round(audio.voiceVolume * 100)}%`}
            </span>
          </div>
        </div>

        {/* Ambient Soundscape Quick Selector (Alpha/Theta waves & single-mode beds) */}
        <div className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">
              Sóng tập trung & Không gian nhanh
            </span>
            <span className="text-[11px] text-ink-muted">
              Bật thêm sóng Alpha / Theta khi đọc hiểu hoặc ghi nhớ
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {AMBIENT_MODES_META.map((m) => {
              const selected = audio.ambientMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => audio.setAmbientMode(m.id)}
                  title={m.description}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Natural Voice Studio Selector */}
      <section className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Mic className="h-4 w-4 text-violet-500" />
              Phòng Giọng Đọc Tự Nhiên ({audio.availableVoices.length} giọng đọc)
            </h3>
            <p className="text-xs text-ink-muted">
              Giọng đọc truyền cảm, lưu đệm thông minh giúp phát lại tức thì cho phát âm và giải thích bài học.
            </p>
          </div>

          {/* Voice Rate Controls (0.75x - 1.5x) */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-muted/40 px-3 py-1.5">
            <span className="text-[11px] font-semibold text-ink-secondary">Tốc độ đọc:</span>
            <input
              type="range"
              min={0.75}
              max={1.5}
              step={0.05}
              value={audio.voiceRate}
              onChange={(e) => audio.setVoiceRate(Number(e.target.value))}
              aria-label="Tốc độ giọng đọc"
              className="w-24 accent-violet-600"
            />
            <span className="w-10 font-mono text-[11px] font-bold tabular-nums text-violet-600 dark:text-violet-400">
              {audio.voiceRate.toFixed(2)}x
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {VOICE_RATE_PRESETS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => audio.setVoiceRate(r)}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    Math.abs(audio.voiceRate - r) < 0.02
                      ? 'bg-violet-600 text-white'
                      : 'bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`grid gap-2.5 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {audio.availableVoices.map((voice) => {
            const owned = voice.free || isOwned(voice.shop_item_id);
            const selected = audio.voicePackId === voice.id;
            const isPreviewing = previewingVoiceId === voice.id && (audio.voiceLoading || audio.voiceSpeaking);
            const isVi = voice.locale.toLowerCase().startsWith('vi');

            return (
              <div
                key={voice.id}
                className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 transition-all ${
                  selected
                    ? 'border-violet-500 bg-violet-500/10 ring-1 ring-violet-500'
                    : owned
                    ? 'border-line bg-surface hover:bg-surface-muted/50'
                    : 'border-dashed border-line bg-surface-muted/30'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-ink">{voice.name}</span>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        isVi
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      }`}
                    >
                      {isVi ? 'Tiếng Việt' : 'Anh-Mỹ'}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-ink-muted">{voice.description}</p>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePreviewVoice(voice.id)}
                    className="btn-secondary px-2.5 py-1 text-[11px] font-semibold"
                  >
                    {isPreviewing && audio.voiceLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : isPreviewing && audio.voiceSpeaking ? (
                      <Square className="h-3 w-3 text-rose-500" />
                    ) : (
                      <Play className="h-3 w-3 text-violet-500" />
                    )}
                    <span>{isPreviewing && audio.voiceSpeaking ? 'Dừng nghe' : 'Nghe thử'}</span>
                  </button>

                  {owned ? (
                    <button
                      type="button"
                      onClick={() => audio.setVoicePackId(voice.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        selected
                          ? 'bg-violet-600 text-white'
                          : 'border border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                      <span>{selected ? 'Đang dùng' : 'Chọn giọng'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateToShopBgm?.()}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                    >
                      <Lock className="h-3 w-3" />
                      <span>Mở ở Cửa hàng</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Active Transport Deck + Real-time Frequency Visualizer */}
      <section className="card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-accent-600">
              {audio.sourceMode === 'youtube'
                ? 'Đang phát từ YouTube Học Tập'
                : audio.sourceMode === 'custom_uri'
                ? 'Đang phát từ Danh sách phát cá nhân'
                : 'Nhạc nền Tập trung'}
            </span>
            <h4 className="truncate text-base font-bold text-ink">
              {audio.sourceMode === 'youtube'
                ? audio.youtubeState.title || 'Nhạc YouTube Tập Trung'
                : audio.sourceMode === 'custom_uri' && audio.activeTrack
                ? audio.activeTrack.title
                : activeBgmMeta?.name}
            </h4>
            <p className="text-xs text-ink-muted">
              {audio.sourceMode === 'youtube'
                ? audio.youtubeState.url || 'Trình phát YouTube tích hợp'
                : audio.sourceMode === 'custom_uri' && audio.activeTrack
                ? audio.activeTrack.artist || audio.activeTrack.url
                : `${activeBgmMeta?.description} · ${activeBgmMeta?.bpm ?? 72} nhịp/phút`}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {(audio.sourceMode === 'custom_uri' || audio.sourceMode === 'youtube') && (
              <>
                {audio.sourceMode === 'custom_uri' && (
                  <button
                    type="button"
                    onClick={audio.toggleShuffle}
                    className={`rounded-lg p-2 ${
                      audio.shuffle
                        ? 'bg-accent-600/15 text-accent-600'
                        : 'text-ink-muted hover:bg-surface-muted'
                    }`}
                    aria-label="Phát ngẫu nhiên"
                  >
                    <Shuffle className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={audio.prevTrack}
                  className="rounded-lg p-2 text-ink-secondary hover:bg-surface-muted"
                  aria-label="Bài trước"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={audio.togglePlay}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-600 text-white shadow-md hover:bg-accent-700"
              aria-label={audio.isPlaying ? 'Tạm dừng' : 'Phát'}
            >
              {audio.isLoadingStream ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : audio.isPlaying ? (
                <Pause className="h-5 w-5" />
              ) : (
                <Play className="h-5 w-5" />
              )}
            </button>

            {(audio.sourceMode === 'custom_uri' || audio.sourceMode === 'youtube') && (
              <>
                <button
                  type="button"
                  onClick={audio.nextTrack}
                  className="rounded-lg p-2 text-ink-secondary hover:bg-surface-muted"
                  aria-label="Bài tiếp theo"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    audio.setRepeatMode(
                      audio.repeatMode === 'all'
                        ? 'one'
                        : audio.repeatMode === 'one'
                        ? 'none'
                        : 'all',
                    )
                  }
                  className={`rounded-lg p-2 ${
                    audio.repeatMode !== 'none'
                      ? 'bg-accent-600/15 text-accent-600'
                      : 'text-ink-muted hover:bg-surface-muted'
                  }`}
                  aria-label="Chế độ lặp"
                >
                  {audio.repeatMode === 'one' ? (
                    <Repeat1 className="h-4 w-4" />
                  ) : (
                    <Repeat className="h-4 w-4" />
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live 24-Bar Audio Frequency Visualizer Strip */}
        <div
          className="flex h-10 items-end justify-between gap-1 rounded-xl border border-line/70 bg-surface-muted/40 px-3 py-1.5"
          aria-hidden="true"
        >
          {FULL_VIS_INDICES.map((idx) => (
            <span
              key={idx}
              ref={(el) => {
                visBarRefs.current[idx] = el;
              }}
              className="h-full flex-1 origin-bottom rounded-full will-change-transform"
              style={{
                backgroundColor: activeBgmMeta?.accentColor ?? '#6366F1',
                opacity: audio.isPlaying ? 0.88 : 0.28,
                transform: 'scaleY(0.12)',
              }}
            />
          ))}
        </div>

        {/* Seek scrubber for Custom Streams & YouTube */}
        {(audio.sourceMode === 'custom_uri' || audio.sourceMode === 'youtube') &&
          audio.durationSec > 0 && (
          <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums text-ink-muted">
            <span>{formatTime(audio.currentTimeSec)}</span>
            <input
              type="range"
              min={0}
              max={audio.durationSec}
              step={1}
              value={Math.min(audio.currentTimeSec, audio.durationSec)}
              onChange={(e) => audio.seekTo(Number(e.target.value))}
              className="w-full accent-accent-600"
              aria-label="Tua thời gian phát"
            />
            <span>{formatTime(audio.durationSec)}</span>
          </div>
        )}

        {audio.errorMessage && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {audio.errorMessage}
            </span>
            <button
              type="button"
              onClick={audio.fallbackToBgm}
              className="rounded-lg bg-surface px-3 py-1 text-xs font-semibold text-ink shadow-sm hover:bg-surface-muted"
            >
              Phát Nhạc nền tích hợp
            </button>
          </div>
        )}
      </section>

      {/* 4. Built-in Focus BGM Library (36+ Curated Tracks) */}
      <section className="card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Kho Nhạc nền Tập trung ({bgmCatalog.length} bản nhạc)
            </h3>
            <p className="text-xs text-ink-muted">
              Chuyển bài mượt mà 1,5 giây, phối âm nổi sâu lắng tối ưu cho ôn tập và phòng thi thử.
            </p>
          </div>
          {onNavigateToShopBgm && (
            <button type="button" onClick={onNavigateToShopBgm} className="btn-secondary text-xs">
              Mở khóa thêm gói nhạc
            </button>
          )}
        </div>

        {/* Genre Filter Pills + Search */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {BGM_GENRE_META.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGenre(g.id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  selectedGenre === g.id
                    ? 'border-accent-500 bg-accent-600 text-white'
                    : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bản nhạc..."
              className="input w-full py-1.5 pl-8 text-xs"
            />
          </div>
        </div>

        <div className={`grid gap-2.5 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {filteredBgmCatalog.map((pack) => {
            const owned = pack.price === 0 || isOwned(pack.id);
            const active =
              audio.sourceMode === 'bgm' && audio.activeBgmPackId === pack.id && audio.isPlaying;
            const rarity = getTrackRarityStyle(pack.rarity);
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => {
                  if (!owned) {
                    if (onNavigateToShopBgm) onNavigateToShopBgm();
                    return;
                  }
                  if (active) audio.pauseAudio();
                  else audio.playBgm(pack.id);
                }}
                className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-accent-500 bg-accent-600/10 ring-1 ring-accent-500'
                    : owned
                    ? 'border-line bg-surface hover:bg-surface-muted/60'
                    : 'border-dashed border-line bg-surface-muted/30 opacity-85 hover:opacity-100'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: pack.accentColor }}
                    />
                    <span className="truncate text-xs font-bold text-ink">{pack.name}</span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-ink-muted">{pack.description}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: rarity.bgTint, color: rarity.color }}
                    >
                      {rarity.label}
                    </span>
                    <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-muted">
                      {pack.moodLabel}
                    </span>
                    <span className="font-mono text-[10px] text-ink-muted">{pack.bpm} BPM</span>
                  </div>
                </div>

                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface">
                  {!owned ? (
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                  ) : active ? (
                    <Pause className="h-3.5 w-3.5 text-accent-600" />
                  ) : (
                    <Play className="h-3.5 w-3.5 text-ink-secondary" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. Personal Custom Audio Playlists */}
      <section className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <ListMusic className="h-4 w-4 text-accent-600" />
              Danh sách phát cá nhân
            </h3>
            <p className="text-xs text-ink-muted">
              Đã tạo {audio.playlists.length}/{audio.maxPlaylists} danh sách phát · Tự động giữ nhạc khi chuyển trang.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUriModalOpen(true)}
            className="btn-accent text-xs font-semibold"
          >
            <Link2 className="h-3.5 w-3.5" />
            Thêm liên kết nhạc
          </button>
        </div>

        {/* Playlist Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {audio.playlists.map((pl) => {
            const selected = pl.id === activePlaylist?.id;
            return (
              <div
                key={pl.id}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  selected
                    ? 'border-accent-500 bg-accent-600 text-white'
                    : 'border-line bg-surface-muted/50 text-ink-secondary hover:text-ink'
                }`}
              >
                <button type="button" onClick={() => audio.setActivePlaylistId(pl.id)}>
                  {pl.name} ({pl.tracks.length})
                </button>
                {audio.playlists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => audio.deletePlaylist(pl.id)}
                    className={`ml-1 rounded p-0.5 ${selected ? 'hover:bg-white/20' : 'hover:bg-surface'}`}
                    aria-label={`Xóa danh sách phát ${pl.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Create new playlist */}
        <form onSubmit={handleCreatePlaylist} className="flex flex-wrap gap-2">
          <input
            value={newPlaylistName}
            onChange={(e) => {
              setNewPlaylistName(e.target.value);
              setPlaylistErr(null);
            }}
            placeholder="Tên danh sách phát mới..."
            className="input max-w-xs py-1.5 text-xs"
          />
          <button type="submit" className="btn-secondary py-1.5 text-xs font-semibold">
            <Plus className="h-3.5 w-3.5" />
            Tạo danh sách
          </button>
        </form>
        {playlistErr && <p className="text-xs text-status-danger">{playlistErr}</p>}

        {/* Tracks in selected playlist */}
        {activePlaylist && activePlaylist.tracks.length === 0 ? (
          <div className="space-y-2 rounded-xl border border-dashed border-line bg-surface-muted/30 p-6 text-center text-xs text-ink-muted">
            <p>Chưa có bản nhạc nào trong "{activePlaylist.name}".</p>
            <button
              type="button"
              onClick={() => setUriModalOpen(true)}
              className="btn-secondary mx-auto text-xs"
            >
              <Link2 className="h-3.5 w-3.5" />
              Thêm liên kết âm thanh đầu tiên
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {activePlaylist?.tracks.map((tr) => {
              const isCurrent =
                audio.sourceMode === 'custom_uri' && audio.activeTrackId === tr.id;
              return (
                <li
                  key={tr.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs ${
                    isCurrent ? 'bg-accent-600/10' : 'hover:bg-surface-muted/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isCurrent && audio.isPlaying) {
                        audio.pauseAudio();
                      } else {
                        void audio.playTrack(activePlaylist.id, tr.id);
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-600/15 text-accent-600">
                      {isCurrent && audio.isPlaying ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{tr.title}</p>
                      <p className="truncate text-[10px] text-ink-muted">
                        {tr.artist || tr.url}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => audio.removeTrackFromPlaylist(activePlaylist.id, tr.id)}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-status-danger/10 hover:text-status-danger"
                    aria-label={`Xóa ${tr.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <CustomAudioUriModal
        open={uriModalOpen}
        onClose={() => setUriModalOpen(false)}
        defaultPlaylistId={activePlaylist?.id}
      />
    </div>
  );
};

export default GlobalAudioPlayer;
