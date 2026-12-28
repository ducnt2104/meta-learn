/**
 * Clean YouTube IFrame Player API Wrapper (`YouTubePlayerBridge.ts`).
 *
 * - Parses single YouTube URLs (`youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`, `music.youtube.com/watch?v=`)
 *   AND playlist URLs (`list=...`).
 * - Loads `https://www.youtube.com/iframe_api` lazily on first YouTube playback request (zero startup cost).
 * - Supports play/pause, next/prev, seek, repeat, volume (0..100), curated Lo-fi/Focus Vietnamese & instrumental presets,
 *   and graceful error/offline fallback without throwing in headless or blocked environments.
 */

export interface ParsedYouTubeSource {
  valid: boolean;
  videoId?: string;
  playlistId?: string;
  canonicalUrl?: string;
  kind?: 'video' | 'playlist';
  error?: string;
}

export interface YouTubePlayerStateSnapshot {
  ready: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  title: string;
  videoId: string | null;
  playlistId: string | null;
  url: string | null;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  errorMessage: string | null;
}

export interface CuratedYouTubePreset {
  id: string;
  title: string;
  subtitle: string;
  category: 'lofi' | 'piano' | 'vn_instrumental' | 'focus';
  url: string;
  videoId: string;
  playlistId?: string;
}

export const CURATED_YOUTUBE_PRESETS: ReadonlyArray<CuratedYouTubePreset> = [
  {
    id: 'yt_lofi_girl_study',
    title: 'Lo-fi Chill Học Bài & Ôn Thi',
    subtitle: 'Nhạc Lo-fi không lời nhẹ nhàng tập trung cao độ',
    category: 'lofi',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    videoId: 'jfKfPfyJRdk',
  },
  {
    id: 'yt_synthwave_focus',
    title: 'Synthwave Luyện Đề Đêm Khuya',
    subtitle: 'Nhịp điện tử mượt mà truyền năng lượng bền bỉ',
    category: 'focus',
    url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    videoId: '4xDzrJKXOOY',
  },
  {
    id: 'yt_piano_ghibli',
    title: 'Piano Không Lời Êm Dịu (Study Piano)',
    subtitle: 'Dương cầm nhẹ nhàng giúp ghi nhớ và đọc hiểu sâu',
    category: 'piano',
    url: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
    videoId: '5qap5aO4i9A',
  },
  {
    id: 'yt_vn_chill_acoustic',
    title: 'Nhạc Không Lời Việt Nam Thư Giãn',
    subtitle: 'Giai điệu acoustic & sáo trúc êm ái cho giờ tự học',
    category: 'vn_instrumental',
    url: 'https://www.youtube.com/watch?v=lTRiuFIWV54',
    videoId: 'lTRiuFIWV54',
  },
  {
    id: 'yt_deep_rain_piano',
    title: 'Piano Mưa Rơi Thư Viện',
    subtitle: 'Hòa tấu piano sâu lắng kết hợp tiếng mưa đêm',
    category: 'piano',
    url: 'https://www.youtube.com/watch?v=7NOSDKb0HlU',
    videoId: '7NOSDKb0HlU',
  },
];

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

/**
 * Parses and validates any YouTube video or playlist URL.
 */
export function parseYouTubeUrl(raw: string): ParsedYouTubeSource {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Vui lòng nhập đường dẫn YouTube hợp lệ.' };
  }

  // Allow direct 11-char video ID paste
  if (VIDEO_ID_RE.test(trimmed)) {
    return {
      valid: true,
      videoId: trimmed,
      canonicalUrl: `https://www.youtube.com/watch?v=${trimmed}`,
      kind: 'video',
    };
  }

  let parsed: URL;
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withScheme);
  } catch {
    return { valid: false, error: 'Định dạng đường dẫn YouTube chưa đúng.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const isYouTubeHost =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';

  if (!isYouTubeHost) {
    return {
      valid: false,
      error: 'Chỉ hỗ trợ liên kết từ YouTube (youtube.com, youtu.be, music.youtube.com).',
    };
  }

  const listParam = parsed.searchParams.get('list')?.trim() || '';
  const playlistId = PLAYLIST_ID_RE.test(listParam) ? listParam : undefined;
  let videoId: string | undefined;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    if (VIDEO_ID_RE.test(seg)) videoId = seg;
  } else {
    const vParam = parsed.searchParams.get('v')?.trim() || '';
    if (VIDEO_ID_RE.test(vParam)) {
      videoId = vParam;
    } else {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if ((segs[0] === 'shorts' || segs[0] === 'embed' || segs[0] === 'live') && segs[1]) {
        if (VIDEO_ID_RE.test(segs[1])) videoId = segs[1];
      }
    }
  }

  if (!videoId && !playlistId) {
    return {
      valid: false,
      error: 'Không tìm thấy mã video hoặc danh sách phát trong đường dẫn YouTube này.',
    };
  }

  const canonicalUrl = playlistId
    ? videoId
      ? `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`
      : `https://www.youtube.com/playlist?list=${playlistId}`
    : `https://www.youtube.com/watch?v=${videoId}`;

  return {
    valid: true,
    videoId,
    playlistId,
    canonicalUrl,
    kind: playlistId ? 'playlist' : 'video',
  };
}

interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  nextVideo(): void;
  previousVideo(): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  setLoop(loopPlaylists: boolean): void;
  loadVideoById(videoId: string): void;
  loadPlaylist(opts: { listType: 'playlist'; list: string; index?: number }): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoData?(): { title?: string; video_id?: string };
  destroy(): void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (ev: { data: number }) => void;
        onError?: (ev: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
}

type WindowWithYT = Window &
  typeof globalThis & {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  };

let ytApiPromise: Promise<YTGlobal | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const w = window as WindowWithYT;
  if (w.YT && typeof w.YT.Player === 'function') {
    return Promise.resolve(w.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTGlobal | null>((resolve) => {
    const timeoutId = window.setTimeout(() => {
      resolve(null);
    }, 9000);

    const finish = () => {
      window.clearTimeout(timeoutId);
      resolve(w.YT && typeof w.YT.Player === 'function' ? w.YT : null);
    };

    const prevCb = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      if (typeof prevCb === 'function') {
        try {
          prevCb();
        } catch {
          // ignore previous listener error
        }
      }
      finish();
    };

    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export type YouTubeStateListener = (snapshot: YouTubePlayerStateSnapshot) => void;

export class YouTubePlayerBridge {
  private player: YTPlayerInstance | null = null;
  private hostEl: HTMLDivElement | null = null;
  private pollTimer: number | null = null;
  private listeners = new Set<YouTubeStateListener>();
  private repeatMode: 'none' | 'one' | 'all' = 'all';

  private state: YouTubePlayerStateSnapshot = {
    ready: false,
    isPlaying: false,
    isBuffering: false,
    title: '',
    videoId: null,
    playlistId: null,
    url: null,
    currentTimeSec: 0,
    durationSec: 0,
    volume: 55,
    muted: false,
    errorMessage: null,
  };

  public subscribe(listener: YouTubeStateListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): YouTubePlayerStateSnapshot {
    return { ...this.state };
  }

  private emit(): void {
    const snap = { ...this.state };
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  private ensureHostElement(): HTMLDivElement | null {
    if (typeof document === 'undefined') return null;
    if (this.hostEl && document.body.contains(this.hostEl)) return this.hostEl;
    const container = document.createElement('div');
    container.id = 'metalearn-youtube-audio-host';
    container.setAttribute('aria-hidden', 'true');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.bottom = '0';
    container.style.width = '200px';
    container.style.height = '200px';
    container.style.opacity = '0.001';
    container.style.pointerEvents = 'none';
    const target = document.createElement('div');
    container.appendChild(target);
    document.body.appendChild(container);
    this.hostEl = container;
    return container;
  }

  private startPolling(): void {
    if (typeof window === 'undefined' || this.pollTimer !== null) return;
    this.pollTimer = window.setInterval(() => {
      if (!this.player) return;
      try {
        const cur = Number(this.player.getCurrentTime?.() ?? 0);
        const dur = Number(this.player.getDuration?.() ?? 0);
        const data = this.player.getVideoData?.();
        const nextTitle = data?.title?.trim() || this.state.title;
        const nextVid = data?.video_id || this.state.videoId;
        if (
          Math.abs(cur - this.state.currentTimeSec) >= 0.4 ||
          Math.abs(dur - this.state.durationSec) >= 0.5 ||
          nextTitle !== this.state.title ||
          nextVid !== this.state.videoId
        ) {
          this.state = {
            ...this.state,
            currentTimeSec: Number.isFinite(cur) ? cur : 0,
            durationSec: Number.isFinite(dur) ? dur : 0,
            title: nextTitle,
            videoId: nextVid,
          };
          this.emit();
        }
      } catch {
        // ignore transient iframe readiness read errors
      }
    }, 600);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public async playUrl(
    rawUrl: string,
    titleHint?: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const parsed = parseYouTubeUrl(rawUrl);
    if (!parsed.valid) {
      this.state = { ...this.state, errorMessage: parsed.error || 'Đường dẫn YouTube không hợp lệ.' };
      this.emit();
      return { ok: false, error: this.state.errorMessage || undefined };
    }

    this.state = {
      ...this.state,
      isBuffering: true,
      errorMessage: null,
      videoId: parsed.videoId ?? null,
      playlistId: parsed.playlistId ?? null,
      url: parsed.canonicalUrl ?? rawUrl,
      title: titleHint?.trim() || this.state.title || 'Đang tải YouTube...',
      currentTimeSec: 0,
      durationSec: 0,
    };
    this.emit();

    const yt = await loadYouTubeIframeApi();
    if (!yt) {
      const err = 'Không thể kết nối trình phát YouTube (mạng bị chặn hoặc ngoại tuyến). Bạn có thể chuyển sang Nhạc nền tích hợp.';
      this.state = { ...this.state, isBuffering: false, isPlaying: false, errorMessage: err };
      this.emit();
      return { ok: false, error: err };
    }

    // Reuse existing player if already created and ready
    if (this.player && this.state.ready) {
      try {
        if (parsed.playlistId) {
          this.player.loadPlaylist({ listType: 'playlist', list: parsed.playlistId, index: 0 });
          this.player.setLoop(this.repeatMode === 'all');
        } else if (parsed.videoId) {
          this.player.loadVideoById(parsed.videoId);
        }
        this.applyVolumeToPlayer();
        this.player.playVideo();
        this.startPolling();
        return { ok: true };
      } catch {
        this.destroyPlayerOnly();
      }
    }

    const host = this.ensureHostElement();
    if (!host || !host.firstElementChild) {
      const err = 'Trình duyệt hiện tại không hỗ trợ nhúng trình phát YouTube.';
      this.state = { ...this.state, isBuffering: false, isPlaying: false, errorMessage: err };
      this.emit();
      return { ok: false, error: err };
    }

    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      let settled = false;
      const done = (ok: boolean, error?: string) => {
        if (settled) return;
        settled = true;
        resolve({ ok, error });
      };

      const playerVars: Record<string, string | number> = {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
      };
      if (parsed.playlistId) {
        playerVars.listType = 'playlist';
        playerVars.list = parsed.playlistId;
      }

      try {
        const inner = document.createElement('div');
        host.innerHTML = '';
        host.appendChild(inner);

        this.player = new yt.Player(inner, {
          height: '200',
          width: '200',
          videoId: parsed.videoId,
          playerVars,
          events: {
            onReady: () => {
              this.state = { ...this.state, ready: true, errorMessage: null };
              this.applyVolumeToPlayer();
              try {
                if (parsed.playlistId) {
                  this.player?.setLoop(this.repeatMode === 'all');
                }
                this.player?.playVideo();
              } catch {
                // ignore autoplay block; user can click play
              }
              this.startPolling();
              this.emit();
              done(true);
            },
            onStateChange: (ev) => {
              // YT states: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              const code = ev.data;
              const data = this.player?.getVideoData?.();
              if (code === 1) {
                this.state = {
                  ...this.state,
                  isPlaying: true,
                  isBuffering: false,
                  errorMessage: null,
                  title: data?.title?.trim() || this.state.title || 'YouTube Học Tập',
                  videoId: data?.video_id || this.state.videoId,
                };
                this.startPolling();
                this.emit();
              } else if (code === 2) {
                this.state = { ...this.state, isPlaying: false, isBuffering: false };
                this.emit();
              } else if (code === 3) {
                this.state = { ...this.state, isBuffering: true };
                this.emit();
              } else if (code === 0) {
                if (this.repeatMode === 'one' || (this.repeatMode === 'all' && !this.state.playlistId)) {
                  try {
                    this.player?.seekTo(0, true);
                    this.player?.playVideo();
                  } catch {
                    this.state = { ...this.state, isPlaying: false };
                    this.emit();
                  }
                } else {
                  this.state = { ...this.state, isPlaying: false, isBuffering: false };
                  this.emit();
                }
              }
            },
            onError: (ev) => {
              const code = ev.data;
              const msg =
                code === 101 || code === 150
                  ? 'Chủ sở hữu video YouTube này không cho phép phát nhúng. Hãy chọn video khác hoặc danh sách gợi ý!'
                  : code === 100
                  ? 'Video YouTube không tồn tại hoặc đã chuyển sang chế độ riêng tư.'
                  : 'Không thể phát video YouTube này lúc này. Bạn có thể chọn bản nhạc khác hoặc dùng Nhạc nền tích hợp.';
              this.state = {
                ...this.state,
                isPlaying: false,
                isBuffering: false,
                errorMessage: msg,
              };
              this.emit();
              done(false, msg);
            },
          },
        });
      } catch {
        const err = 'Không thể khởi tạo trình phát YouTube trong môi trường hiện tại.';
        this.state = { ...this.state, isBuffering: false, isPlaying: false, errorMessage: err };
        this.emit();
        done(false, err);
      }
    });
  }

  public play(): void {
    try {
      this.player?.playVideo();
      this.startPolling();
    } catch {
      // ignore
    }
  }

  public pause(): void {
    try {
      this.player?.pauseVideo();
    } catch {
      // ignore
    }
    if (this.state.isPlaying || this.state.isBuffering) {
      this.state = { ...this.state, isPlaying: false, isBuffering: false };
      this.emit();
    }
  }

  public next(): void {
    try {
      this.player?.nextVideo();
    } catch {
      // ignore
    }
  }

  public prev(): void {
    try {
      this.player?.previousVideo();
    } catch {
      // ignore
    }
  }

  public seekTo(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const clamped = Math.max(0, seconds);
    try {
      this.player?.seekTo(clamped, true);
      this.state = { ...this.state, currentTimeSec: clamped };
      this.emit();
    } catch {
      // ignore
    }
  }

  public setRepeatMode(mode: 'none' | 'one' | 'all'): void {
    this.repeatMode = mode;
    try {
      this.player?.setLoop(mode === 'all');
    } catch {
      // ignore
    }
  }

  public setVolume01(vol01: number, muted: boolean): void {
    const pct = Math.max(0, Math.min(100, Math.round((Number.isFinite(vol01) ? vol01 : 0.5) * 100)));
    this.state = { ...this.state, volume: pct, muted: Boolean(muted) };
    this.applyVolumeToPlayer();
  }

  private applyVolumeToPlayer(): void {
    if (!this.player) return;
    try {
      this.player.setVolume(this.state.muted ? 0 : this.state.volume);
      if (this.state.muted) this.player.mute();
      else this.player.unMute();
    } catch {
      // ignore
    }
  }

  private destroyPlayerOnly(): void {
    this.stopPolling();
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // ignore
      }
      this.player = null;
    }
    this.state = { ...this.state, ready: false, isPlaying: false, isBuffering: false };
  }

  public dispose(): void {
    this.destroyPlayerOnly();
    if (this.hostEl && this.hostEl.parentNode) {
      this.hostEl.parentNode.removeChild(this.hostEl);
      this.hostEl = null;
    }
    this.listeners.clear();
  }
}

export const youtubePlayerBridge = new YouTubePlayerBridge();
