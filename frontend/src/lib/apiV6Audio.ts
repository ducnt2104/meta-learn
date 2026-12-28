import { getAuthToken } from '@/lib/api';

export interface NeuralVoicePack {
  id: string;
  name: string;
  short_name: string;
  locale: string;
  gender: 'female' | 'male';
  edge_voice: string;
  base_pitch_hz: number;
  base_rate: number;
  free: boolean;
  shop_item_id: string;
  description: string;
  sample_text: string;
}

export const DEFAULT_NEURAL_VOICE_PACKS: ReadonlyArray<NeuralVoicePack> = [
  {
    id: 'voice_vi_hoaimy',
    name: 'Giọng Nữ truyền cảm (Hoài My)',
    short_name: 'Hoài My',
    locale: 'vi-VN',
    gender: 'female',
    edge_voice: 'vi-VN-HoaiMyNeural',
    base_pitch_hz: 0,
    base_rate: 1.0,
    free: true,
    shop_item_id: 'voice_vi_hoaimy',
    description: 'Giọng nữ tiếng Việt tự nhiên, ấm áp và rõ chữ cho mọi bài giảng và câu hỏi.',
    sample_text: 'Chào bạn! Hôm nay chúng ta cùng chinh phục mục tiêu học tập thật hiệu quả nhé.',
  },
  {
    id: 'voice_vi_namminh',
    name: 'Giọng Nam ấm áp (Nam Minh)',
    short_name: 'Nam Minh',
    locale: 'vi-VN',
    gender: 'male',
    edge_voice: 'vi-VN-NamMinhNeural',
    base_pitch_hz: 0,
    base_rate: 1.0,
    free: true,
    shop_item_id: 'voice_vi_namminh',
    description: 'Giọng nam tiếng Việt trầm ấm, điềm tĩnh, dễ nghe khi ôn luyện dài giờ.',
    sample_text: 'Xin chào! Hãy giữ tinh thần bình tĩnh và tập trung cho từng câu hỏi phía trước.',
  },
  {
    id: 'voice_vi_tutor',
    name: 'Giọng Trợ giảng năng động',
    short_name: 'Trợ giảng',
    locale: 'vi-VN',
    gender: 'female',
    edge_voice: 'vi-VN-HoaiMyNeural',
    base_pitch_hz: 6,
    base_rate: 1.05,
    free: false,
    shop_item_id: 'voice_vi_tutor',
    description: 'Giọng trợ giảng tươi sáng, nhịp điệu nhanh nhẹn tiếp thêm năng lượng học tập.',
    sample_text: 'Tuyệt vời! Bạn đang tiến bộ rất nhanh, cùng nhau giải câu tiếp theo nào!',
  },
  {
    id: 'voice_vi_calm',
    name: 'Giọng Đọc sâu thư viện',
    short_name: 'Thư viện',
    locale: 'vi-VN',
    gender: 'male',
    edge_voice: 'vi-VN-NamMinhNeural',
    base_pitch_hz: -4,
    base_rate: 0.95,
    free: false,
    shop_item_id: 'voice_vi_calm',
    description: 'Giọng đọc trầm lắng, khoan thai như không gian thư viện đêm yên tĩnh.',
    sample_text: 'Hãy hít thở sâu, lắng nghe từng ý chính và ghi nhớ kiến thức thật bền vững.',
  },
  {
    id: 'voice_en_aria',
    name: 'Giọng Anh-Mỹ chuẩn (Aria)',
    short_name: 'Aria (US)',
    locale: 'en-US',
    gender: 'female',
    edge_voice: 'en-US-AriaNeural',
    base_pitch_hz: 0,
    base_rate: 1.0,
    free: true,
    shop_item_id: 'voice_en_aria',
    description: 'Giọng nữ Anh-Mỹ tự nhiên, phát âm chuẩn cho luyện nghe và từ vựng tiếng Anh.',
    sample_text: 'Welcome back! Stay focused and enjoy every step of your learning journey.',
  },
  {
    id: 'voice_en_guy',
    name: 'Giọng Anh-Mỹ học thuật (Guy)',
    short_name: 'Guy (US)',
    locale: 'en-US',
    gender: 'male',
    edge_voice: 'en-US-GuyNeural',
    base_pitch_hz: 0,
    base_rate: 1.0,
    free: false,
    shop_item_id: 'voice_en_guy',
    description: 'Giọng nam Anh-Mỹ rõ ràng, phong thái học thuật chuyên nghiệp cho luyện thi.',
    sample_text: 'Mastering difficult concepts takes patience, curiosity, and consistent daily practice.',
  },
];

export interface TtsSynthesizeParams {
  text: string;
  voiceId: string;
  rate?: number;
  pitch?: number;
  lang?: string;
  signal?: AbortSignal;
}

export interface TtsSynthesizeResult {
  buffer: ArrayBuffer;
  cacheStatus: 'CLIENT_CACHE' | 'HIT' | 'MISS';
  cacheKey: string;
}

export class NeuralTtsError extends Error {
  status: number;
  offline: boolean;

  constructor(message: string, status = 0, offline = false) {
    super(message);
    this.name = 'NeuralTtsError';
    this.status = status;
    this.offline = offline;
  }
}

const TTS_CACHE_STORAGE_NAME = 'metalearn-neural-tts-v1';
const TTS_IDB_NAME = 'metalearn_neural_tts_cache_v1';
const TTS_IDB_STORE = 'audio_clips';
const MAX_MEM_ENTRIES = 48;
const MAX_PERSISTED_ENTRIES = 120;

// L0 RAM LRU cache for instant (<5ms) replays within the current tab
const memoryCache = new Map<string, ArrayBuffer>();

function putMemoryCache(key: string, buf: ArrayBuffer): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_MEM_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }
  memoryCache.set(key, buf);
}

/**
 * Deterministic 64-bit FNV-1a hex hash (synchronous, works in all HTTP/HTTPS/test environments).
 */
export function hashTtsText(text: string): string {
  const normalized = text.trim().replace(/\s+/g, ' ');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    h1 ^= code & 0xff;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (code >>> 8) ^ (code & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function clampVoiceRate(rate?: number): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return 1.0;
  return Math.max(0.75, Math.min(1.5, Math.round(rate * 100) / 100));
}

export function clampVoicePitch(pitch?: number): number {
  if (typeof pitch !== 'number' || !Number.isFinite(pitch)) return 0;
  return Math.max(-20, Math.min(20, Math.round(pitch)));
}

export function buildTtsClientCacheKey(
  voiceId: string,
  rate: number,
  pitch: number,
  text: string,
): string {
  const r = clampVoiceRate(rate).toFixed(2);
  const p = clampVoicePitch(pitch);
  return `${voiceId}:${r}:${p}:${hashTtsText(text)}`;
}

function cacheVirtualUrl(key: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://metalearn.local';
  return `${origin}/__tts_cache__/${encodeURIComponent(key)}.mp3`;
}

async function readFromCacheStorage(key: string): Promise<ArrayBuffer | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(TTS_CACHE_STORAGE_NAME);
    const resp = await cache.match(cacheVirtualUrl(key));
    if (!resp) return null;
    const buf = await resp.arrayBuffer();
    return buf.byteLength > 64 ? buf : null;
  } catch {
    return null;
  }
}

async function writeToCacheStorage(key: string, buf: ArrayBuffer): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(TTS_CACHE_STORAGE_NAME);
    const resp = new Response(buf.slice(0), {
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-TTS-Stored-At': String(Date.now()),
      },
    });
    await cache.put(cacheVirtualUrl(key), resp);

    // Prune oldest entries if exceeding cap
    const keys = await cache.keys();
    if (keys.length > MAX_PERSISTED_ENTRIES) {
      const excess = keys.length - MAX_PERSISTED_ENTRIES;
      for (let i = 0; i < excess; i += 1) {
        await cache.delete(keys[i]);
      }
    }
    return true;
  } catch {
    return false;
  }
}

function openTtsIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(TTS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TTS_IDB_STORE)) {
          const store = db.createObjectStore(TTS_IDB_STORE, { keyPath: 'key' });
          store.createIndex('ts', 'ts', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIndexedDb(key: string): Promise<ArrayBuffer | null> {
  const db = await openTtsIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TTS_IDB_STORE, 'readonly');
      const req = tx.objectStore(TTS_IDB_STORE).get(key);
      req.onsuccess = () => {
        const rec = req.result as { buf?: ArrayBuffer } | undefined;
        resolve(rec?.buf && rec.buf.byteLength > 64 ? rec.buf : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    } finally {
      db.close();
    }
  });
}

async function writeToIndexedDb(key: string, buf: ArrayBuffer): Promise<void> {
  const db = await openTtsIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(TTS_IDB_STORE, 'readwrite');
      const store = tx.objectStore(TTS_IDB_STORE);
      store.put({ key, buf: buf.slice(0), ts: Date.now() });
      const countReq = store.count();
      countReq.onsuccess = () => {
        if (countReq.result > MAX_PERSISTED_ENTRIES) {
          const idx = store.index('ts');
          let toDelete = countReq.result - MAX_PERSISTED_ENTRIES;
          idx.openCursor().onsuccess = (ev) => {
            const cursor = (ev.target as IDBRequest<IDBCursorWithValue | null>).result;
            if (cursor && toDelete > 0) {
              cursor.delete();
              toDelete -= 1;
              cursor.continue();
            }
          };
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    } finally {
      db.close();
    }
  });
}

async function getClientCachedAudio(key: string): Promise<ArrayBuffer | null> {
  const mem = memoryCache.get(key);
  if (mem && mem.byteLength > 64) {
    // Refresh LRU position
    memoryCache.delete(key);
    memoryCache.set(key, mem);
    return mem.slice(0);
  }

  const fromCache = await readFromCacheStorage(key);
  if (fromCache) {
    putMemoryCache(key, fromCache.slice(0));
    return fromCache;
  }

  const fromIdb = await readFromIndexedDb(key);
  if (fromIdb) {
    putMemoryCache(key, fromIdb.slice(0));
    return fromIdb;
  }
  return null;
}

async function saveClientCachedAudio(key: string, buf: ArrayBuffer): Promise<void> {
  putMemoryCache(key, buf.slice(0));
  const savedInCacheStorage = await writeToCacheStorage(key, buf);
  if (!savedInCacheStorage) {
    await writeToIndexedDb(key, buf);
  }
}

export async function clearTtsClientCache(): Promise<void> {
  memoryCache.clear();
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(TTS_CACHE_STORAGE_NAME);
    } catch {
      // ignore
    }
  }
  if (typeof indexedDB !== 'undefined') {
    try {
      indexedDB.deleteDatabase(TTS_IDB_NAME);
    } catch {
      // ignore
    }
  }
}

/**
 * Fetches available Neural Voice Packs from `GET /api/audio/voices` with safe instant fallback.
 */
export async function fetchNeuralVoices(signal?: AbortSignal): Promise<NeuralVoicePack[]> {
  try {
    const headers: Record<string, string> = {};
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch('/api/audio/voices', {
      method: 'GET',
      headers,
      signal,
    });
    if (!res.ok) {
      return [...DEFAULT_NEURAL_VOICE_PACKS];
    }
    const json = (await res.json()) as { voices?: NeuralVoicePack[] };
    if (Array.isArray(json.voices) && json.voices.length > 0) {
      return json.voices;
    }
    return [...DEFAULT_NEURAL_VOICE_PACKS];
  } catch {
    return [...DEFAULT_NEURAL_VOICE_PACKS];
  }
}

/**
 * Synthesizes natural speech MP3 via `POST /api/audio/tts` with persistent client Cache Storage / IndexedDB.
 * Repeated phrases play in < 50ms with zero server round-trip!
 */
export async function synthesizeNeuralTts(
  params: TtsSynthesizeParams,
): Promise<TtsSynthesizeResult> {
  const cleanText = params.text.trim();
  if (!cleanText) {
    throw new NeuralTtsError('Nội dung cần đọc không được để trống.', 400);
  }

  const rate = clampVoiceRate(params.rate);
  const pitch = clampVoicePitch(params.pitch);
  const voiceId = params.voiceId || 'voice_vi_hoaimy';
  const cacheKey = buildTtsClientCacheKey(voiceId, rate, pitch, cleanText);

  // 1. Client cache fast path (< 5ms RAM / < 50ms Cache Storage or IndexedDB)
  const cached = await getClientCachedAudio(cacheKey);
  if (cached) {
    return {
      buffer: cached,
      cacheStatus: 'CLIENT_CACHE',
      cacheKey,
    };
  }

  // 2. Fetch synthesized MP3 from backend Neural TTS service
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch('/api/audio/tts', {
      method: 'POST',
      headers,
      signal: params.signal,
      body: JSON.stringify({
        text: cleanText.slice(0, 1200),
        voice_id: voiceId,
        rate,
        pitch,
        lang: params.lang,
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new NeuralTtsError('Không thể kết nối máy chủ giọng đọc.', 0, true);
  }

  if (!res.ok) {
    throw new NeuralTtsError(
      'Dịch vụ giọng đọc trực tuyến đang tạm bận.',
      res.status,
      res.status >= 500 || res.status === 0,
    );
  }

  const buffer = await res.arrayBuffer();
  if (!buffer || buffer.byteLength <= 64) {
    throw new NeuralTtsError('Dữ liệu âm thanh giọng đọc không hợp lệ.', 502, true);
  }

  const serverCache = res.headers.get('X-TTS-Cache') === 'HIT' ? 'HIT' : 'MISS';
  void saveClientCachedAudio(cacheKey, buffer);

  return {
    buffer,
    cacheStatus: serverCache,
    cacheKey,
  };
}
