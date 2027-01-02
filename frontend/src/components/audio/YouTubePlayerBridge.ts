/**
 * Clean YouTube IFrame Player API Wrapper (`YouTubePlayerBridge.ts`).
 *
 * - Parses single YouTube URLs (`youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`, `music.youtube.com/watch?v=`)
 *   AND playlist URLs (`list=...`).
 * - Loads `https://www.youtube.com/iframe_api` lazily on first YouTube playback request (zero startup cost).
 * - Supports Play/Pause, Seek Scrubber, Volume/Mute, Prev/Next across Queue & Playlists, Repeat 1/All/None,
 *   Queue enqueue/remove/select, and 1-tap Vietnamese focus presets.
 */

export interface ParsedYouTubeSource {
  valid: boolean;
  videoId?: string;
  playlistId?: string;
  canonicalUrl?: string;
  kind?: 'video' | 'playlist';
  error?: string;
}

export interface YouTubeQueueItem {
  id: string;
  url: string;
  title: string;
  videoId: string | null;
  playlistId: string | null;
  thumbnailUrl: string | null;
  addedAt: string;
}

export interface YouTubePlayerStateSnapshot {
  ready: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  title: string;
  videoId: string | null;
  playlistId: string | null;
  url: string | null;
  thumbnailUrl: string | null;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  repeatMode: 'none' | 'one' | 'all';
  queue: YouTubeQueueItem[];
  queueIndex: number;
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

export function getYouTubeThumbnailUrl(videoId?: string | null): string | null {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export const CURATED_YOUTUBE_PRESETS: ReadonlyArray<CuratedYouTubePreset> = [
  {
    id: 'yt_lofi_hoc_bai',
    title: 'Lo-fi Học Bài',
    subtitle: 'Nhịp Lo-fi êm ái giúp tập trung sâu suốt buổi ôn thi',
    category: 'lofi',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    videoId: 'jfKfPfyJRdk',
  },
  {
    id: 'yt_piano_khong_loi',
    title: 'Piano Không Lời',
    subtitle: 'Dương cầm nhẹ nhàng giúp ghi nhớ và đọc hiểu bền bỉ',
    category: 'piano',
    url: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
    videoId: '5qap5aO4i9A',
  },
  {
    id: 'yt_tieng_mua_thu_vien',
    title: 'Tiếng Mưa Thư Viện',
    subtitle: 'Tiếng mưa rơi thư viện hòa piano sâu lắng không xao nhãng',
    category: 'piano',
    url: 'https://www.youtube.com/watch?v=7NOSDKb0HlU',
    videoId: '7NOSDKb0HlU',
  },
  {
    id: 'yt_acoustic_tinh_tam',
    title: 'Acoustic Tĩnh Tâm',
    subtitle: 'Giai điệu acoustic không lời êm dịu cho giờ tự học tại nhà',
    category: 'vn_instrumental',
    url: 'https://www.youtube.com/watch?v=lTRiuFIWV54',
    videoId: 'lTRiuFIWV54',
  },
  {
    id: 'yt_synthwave_focus',
    title: 'Synthwave Luyện Đề Đêm',
    subtitle: 'Nhịp điện tử mượt mà truyền năng lượng cho phiên luyện đề',
    category: 'focus',
    url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    videoId: '4xDzrJKXOOY',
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
      (document.head ?? document.documentElement)?.appendChild(script);
    }
  });

  return ytApiPromise;
}

export type YouTubeStateListener = (snapshot: YouTubePlayerStateSnapshot) => void;

const YT_QUEUE_STORAGE_KEY = 'metalearn_youtube_queue_v8';

function loadPersistedQueue(): YouTubeQueueItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(YT_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is YouTubeQueueItem =>
          Boolean(x && typeof x === 'object' && typeof (x as YouTubeQueueItem).url === 'string'),
      )
      .slice(0, 40);
  } catch {
    return [];
  }
}

function persistQueue(queue: YouTubeQueueItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(YT_QUEUE_STORAGE_KEY, JSON.stringify(queue.slice(0, 40)));
    }
  } catch {
    // ignore storage quota errors
  }
}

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
    thumbnailUrl: null,
    currentTimeSec: 0,
    durationSec: 0,
    volume: 55,
    muted: false,
    repeatMode: 'all',
    queue: loadPersistedQueue(),
    queueIndex: -1,
    errorMessage: null,
  };

  public subscribe(listener: YouTubeStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): YouTubePlayerStateSnapshot {
    return {
      ...this.state,
      queue: [...this.state.queue],
    };
  }

  private emit(): void {
    const snap = this.getState();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  private ensureHostElement(): HTMLDivElement | null {
    if (typeof document === 'undefined' || !document.body) return null;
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
        const nextThumb = getYouTubeThumbnailUrl(nextVid) ?? this.state.thumbnailUrl;

        // Keep active queue item title synced with real YouTube metadata
        let queueUpdated = false;
        let nextQueue = this.state.queue;
        if (
          this.state.queueIndex >= 0 &&
          this.state.queueIndex < nextQueue.length &&
          nextTitle &&
          nextQueue[this.state.queueIndex].title !== nextTitle
        ) {
          nextQueue = nextQueue.map((item, idx) =>
            idx === this.state.queueIndex
              ? { ...item, title: nextTitle, videoId: nextVid ?? item.videoId, thumbnailUrl: nextThumb ?? item.thumbnailUrl }
              : item,
          );
          persistQueue(nextQueue);
          queueUpdated = true;
        }

        if (
          queueUpdated ||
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
            thumbnailUrl: nextThumb,
            queue: nextQueue,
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

  /**
   * Adds any valid YouTube video or playlist URL to the persistent focus queue.
   */
  public enqueueUrl(
    rawUrl: string,
    titleHint?: string,
  ): { ok: boolean; item?: YouTubeQueueItem; error?: string } {
    const parsed = parseYouTubeUrl(rawUrl);
    if (!parsed.valid || !parsed.canonicalUrl) {
      return { ok: false, error: parsed.error || 'Đường dẫn YouTube không hợp lệ.' };
    }

    const presetMatch = CURATED_YOUTUBE_PRESETS.find(
      (p) => p.videoId && p.videoId === parsed.videoId,
    );
    const title =
      titleHint?.trim() ||
      presetMatch?.title ||
      (parsed.playlistId ? `Danh sách phát YouTube (${parsed.playlistId.slice(0, 8)})` : `Video YouTube (${parsed.videoId})`);

    const existingIdx = this.state.queue.findIndex(
      (q) =>
        q.url === parsed.canonicalUrl ||
        (parsed.videoId && q.videoId === parsed.videoId && q.playlistId === (parsed.playlistId ?? null)),
    );
    if (existingIdx >= 0) {
      return { ok: true, item: this.state.queue[existingIdx] };
    }

    const item: YouTubeQueueItem = {
      id: `ytq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      url: parsed.canonicalUrl,
      title,
      videoId: parsed.videoId ?? null,
      playlistId: parsed.playlistId ?? null,
      thumbnailUrl: getYouTubeThumbnailUrl(parsed.videoId),
      addedAt: new Date().toISOString(),
    };

    const nextQueue = [...this.state.queue, item].slice(-40);
    persistQueue(nextQueue);
    this.state = {
      ...this.state,
      queue: nextQueue,
    };
    this.emit();
    return { ok: true, item };
  }

  public removeFromQueue(id: string): void {
    const idx = this.state.queue.findIndex((q) => q.id === id);
    if (idx < 0) return;
    const nextQueue = this.state.queue.filter((q) => q.id !== id);
    let nextIdx = this.state.queueIndex;
    if (idx < nextIdx) nextIdx -= 1;
    else if (idx === nextIdx) nextIdx = Math.min(nextIdx, nextQueue.length - 1);
    persistQueue(nextQueue);
    this.state = {
      ...this.state,
      queue: nextQueue,
      queueIndex: nextQueue.length === 0 ? -1 : nextIdx,
    };
    this.emit();
  }

  public clearQueue(): void {
    persistQueue([]);
    this.state = {
      ...this.state,
      queue: [],
      queueIndex: -1,
    };
    this.emit();
  }

  public async playQueueIndex(index: number): Promise<{ ok: boolean; error?: string }> {
    const item = this.state.queue[index];
    if (!item) return { ok: false, error: 'Không tìm thấy bài trong hàng đợi.' };
    this.state = { ...this.state, queueIndex: index };
    this.emit();
    return this.playUrl(item.url, item.title);
  }

  public async playUrl(
    rawUrl: string,
    titleHint?: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const parsed = parseYouTubeUrl(rawUrl);
    if (!parsed.valid) {
      this.state = {
        ...this.state,
        errorMessage: parsed.error || 'Đường dẫn YouTube không hợp lệ.',
      };
      this.emit();
      return { ok: false, error: this.state.errorMessage || undefined };
    }

    // Automatically ensure the active video/playlist exists in the queue for smooth Prev/Next
    const enq = this.enqueueUrl(rawUrl, titleHint);
    const activeIdx = enq.item
      ? this.state.queue.findIndex((q) => q.id === enq.item!.id)
      : this.state.queueIndex;

    const resolvedThumb = getYouTubeThumbnailUrl(parsed.videoId);
    this.state = {
      ...this.state,
      isBuffering: true,
      errorMessage: null,
      videoId: parsed.videoId ?? null,
      playlistId: parsed.playlistId ?? null,
      url: parsed.canonicalUrl ?? rawUrl,
      thumbnailUrl: resolvedThumb,
      title: titleHint?.trim() || enq.item?.title || this.state.title || 'Đang tải YouTube...',
      currentTimeSec: 0,
      durationSec: 0,
      queueIndex: activeIdx,
    };
    this.emit();

    const yt = await loadYouTubeIframeApi();
    if (!yt) {
      const err =
        'Không thể kết nối trình phát YouTube (mạng bị chặn hoặc ngoại tuyến). Bạn có thể chuyển sang Nhạc nền tích hợp.';
      this.state = { ...this.state, isBuffering: false, isPlaying: false, errorMessage: err };
      this.emit();
      return { ok: false, error: err };
    }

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
                // ignore autoplay block; user can tap play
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
                const nextVid = data?.video_id || this.state.videoId;
                this.state = {
                  ...this.state,
                  isPlaying: true,
                  isBuffering: false,
                  errorMessage: null,
                  title: data?.title?.trim() || this.state.title || 'YouTube Học Tập',
                  videoId: nextVid,
                  thumbnailUrl: getYouTubeThumbnailUrl(nextVid) ?? this.state.thumbnailUrl,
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
                if (this.repeatMode === 'one') {
                  try {
                    this.player?.seekTo(0, true);
                    this.player?.playVideo();
                  } catch {
                    this.state = { ...this.state, isPlaying: false };
                    this.emit();
                  }
                } else if (this.state.queue.length > 1) {
                  const hasNext = this.state.queueIndex + 1 < this.state.queue.length;
                  if (hasNext) {
                    void this.playQueueIndex(this.state.queueIndex + 1);
                  } else if (this.repeatMode === 'all') {
                    void this.playQueueIndex(0);
                  } else {
                    this.state = { ...this.state, isPlaying: false, isBuffering: false };
                    this.emit();
                  }
                } else if (this.repeatMode === 'all' && !this.state.playlistId) {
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
    if (this.state.playlistId && this.state.queue.length <= 1) {
      try {
        this.player?.nextVideo();
        return;
      } catch {
        // fall through
      }
    }
    if (this.state.queue.length > 1) {
      const nextIdx = (this.state.queueIndex + 1) % this.state.queue.length;
      void this.playQueueIndex(nextIdx);
      return;
    }
    try {
      this.player?.nextVideo();
    } catch {
      // ignore
    }
  }

  public prev(): void {
    if (this.state.playlistId && this.state.queue.length <= 1) {
      try {
        this.player?.previousVideo();
        return;
      } catch {
        // fall through
      }
    }
    if (this.state.queue.length > 1) {
      const prevIdx =
        this.state.queueIndex > 0 ? this.state.queueIndex - 1 : this.state.queue.length - 1;
      void this.playQueueIndex(prevIdx);
      return;
    }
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
    this.state = { ...this.state, repeatMode: mode };
    try {
      this.player?.setLoop(mode === 'all');
    } catch {
      // ignore
    }
    this.emit();
  }

  public setVolume01(vol01: number, muted: boolean): void {
    const pct = Math.max(
      0,
      Math.min(100, Math.round((Number.isFinite(vol01) ? vol01 : 0.5) * 100)),
    );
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
