/**
 * Local-First Stale-While-Revalidate (SWR) Cache with Persistent IndexedDB (`kv_swr_cache`)
 * and HTTP ETag (`If-None-Match` / 304 Not Modified) revalidation.
 *
 * Delivers instant 0ms transitions from L1 memory / L2 sessionStorage / L3 IndexedDB
 * while syncing updates silently in the background.
 */

import {
  deleteSwrIdbByPrefix,
  getSwrIdbRecord,
  putSwrIdbRecord,
} from '@/lib/indexedDb';

interface CacheRecord<T> {
  data: T;
  fetchedAt: number;
  staleTimeMs: number;
  etag?: string | null;
}

const memoryCache = new Map<string, CacheRecord<unknown>>();
const inflightMap = new Map<string, Promise<unknown>>();
const keyListeners = new Map<string, Set<(data: unknown) => void>>();

const STORAGE_PREFIX = 'ml_swr_v3:';

/** Tuned per-resource SWR freshness windows (30s–120s) eliminating redundant refetch waterfalls on route transitions. */
export const SWR_STALE_TIMES = Object.freeze({
  shopCatalog: 90_000,
  events: 30_000,
  quests: 45_000,
  studyPass: 45_000,
  achievements: 60_000,
  community: 45_000,
  chatRooms: 30_000,
  publicProfile: 60_000,
  leaderboard: 30_000,
  exams: 60_000,
  groups: 45_000,
});

function notifySwrListeners<T>(key: string, data: T): void {
  const listeners = keyListeners.get(key);
  if (!listeners || listeners.size === 0) return;
  for (const fn of listeners) {
    try {
      fn(data);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribeSwrKey<T>(key: string, listener: (data: T) => void): () => void {
  let set = keyListeners.get(key);
  if (!set) {
    set = new Set();
    keyListeners.set(key, set);
  }
  const wrapped = listener as (data: unknown) => void;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
    if (set && set.size === 0) {
      keyListeners.delete(key);
    }
  };
}

export function isSwrInflight(key: string): boolean {
  return inflightMap.has(key);
}

function readPersisted<T>(key: string): CacheRecord<T> | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheRecord<T>;
    if (parsed && typeof parsed.fetchedAt === 'number' && 'data' in parsed) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writePersisted<T>(key: string, rec: CacheRecord<T>): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const json = JSON.stringify(rec);
    if (json.length < 180_000) {
      sessionStorage.setItem(STORAGE_PREFIX + key, json);
    }
  } catch {
    // ignore quota errors
  }
}

export function getSwrCached<T>(key: string): { data: T; isStale: boolean; etag?: string | null } | null {
  let rec = memoryCache.get(key) as CacheRecord<T> | undefined;
  if (!rec) {
    const persisted = readPersisted<T>(key);
    if (persisted) {
      memoryCache.set(key, persisted);
      rec = persisted;
    }
  }
  if (!rec) return null;
  const age = Date.now() - rec.fetchedAt;
  return {
    data: rec.data,
    isStale: age > rec.staleTimeMs,
    etag: rec.etag ?? null,
  };
}

export function setSwrCached<T>(
  key: string,
  data: T,
  staleTimeMs = 60_000,
  options?: { persistIdb?: boolean; etag?: string | null }
): void {
  const rec: CacheRecord<T> = {
    data,
    fetchedAt: Date.now(),
    staleTimeMs,
    etag: options?.etag ?? null,
  };
  memoryCache.set(key, rec);
  writePersisted(key, rec);
  notifySwrListeners(key, data);
  if (options?.persistIdb) {
    void putSwrIdbRecord({
      key,
      data,
      fetchedAt: rec.fetchedAt,
      staleTimeMs,
      etag: rec.etag,
    });
  }
}

/**
 * Optimistically patches an existing cached value in-place (L1 RAM + sessionStorage + optional IDB)
 * without triggering a full refetch flicker. Returns the patched value or `null` if key wasn't cached.
 */
export function patchSwrCached<T>(
  key: string,
  updater: (prev: T) => T,
  options?: { persistIdb?: boolean; staleTimeMs?: number }
): T | null {
  const existing = getSwrCached<T>(key);
  if (!existing) return null;
  const next = updater(existing.data);
  const prevRec = memoryCache.get(key) as CacheRecord<T> | undefined;
  const staleTimeMs = options?.staleTimeMs ?? prevRec?.staleTimeMs ?? 60_000;
  setSwrCached(key, next, staleTimeMs, {
    persistIdb: options?.persistIdb,
    etag: existing.etag ?? null,
  });
  return next;
}

export function clearAllSwrCache(): void {
  memoryCache.clear();
  inflightMap.clear();
  if (typeof sessionStorage !== 'undefined') {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const sk = sessionStorage.key(i);
        if (sk && sk.startsWith(STORAGE_PREFIX)) {
          sessionStorage.removeItem(sk);
        }
      }
    } catch {
      // ignore
    }
  }
}

export async function getPersistentSwrCached<T>(
  key: string
): Promise<{ data: T; isStale: boolean; etag?: string | null } | null> {
  const syncHit = getSwrCached<T>(key);
  if (syncHit) return syncHit;

  const idbRec = await getSwrIdbRecord<T>(key);
  if (!idbRec) return null;

  const rec: CacheRecord<T> = {
    data: idbRec.data,
    fetchedAt: idbRec.fetchedAt,
    staleTimeMs: idbRec.staleTimeMs,
    etag: idbRec.etag ?? null,
  };
  memoryCache.set(key, rec);
  writePersisted(key, rec);
  return {
    data: rec.data,
    isStale: Date.now() - rec.fetchedAt > rec.staleTimeMs,
    etag: rec.etag ?? null,
  };
}

export function invalidateSwrCache(prefix: string): void {
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const sk = sessionStorage.key(i);
        if (sk && sk.startsWith(STORAGE_PREFIX + prefix)) {
          sessionStorage.removeItem(sk);
        }
      }
    } catch {
      // ignore
    }
  }
  void deleteSwrIdbByPrefix(prefix);
}

/**
 * Deduplicated Stale-While-Revalidate fetcher.
 * Returns cached data immediately if fresh, or triggers background revalidation if stale.
 */
export async function fetchWithSwr<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: {
    staleTimeMs?: number;
    onRevalidated?: (fresh: T) => void;
    force?: boolean;
    persistIdb?: boolean;
  }
): Promise<T> {
  const staleTimeMs = options?.staleTimeMs ?? 60_000;
  const persistIdb = Boolean(options?.persistIdb);
  const cached = !options?.force
    ? persistIdb
      ? await getPersistentSwrCached<T>(key)
      : getSwrCached<T>(key)
    : null;

  const triggerFetch = (): Promise<T> => {
    const existing = inflightMap.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const p = fetcher()
      .then((fresh) => {
        setSwrCached(key, fresh, staleTimeMs, { persistIdb });
        options?.onRevalidated?.(fresh);
        return fresh;
      })
      .finally(() => {
        inflightMap.delete(key);
      });
    inflightMap.set(key, p);
    return p;
  };

  if (cached) {
    if (cached.isStale) {
      void triggerFetch().catch(() => {});
    }
    return cached.data;
  }

  return triggerFetch();
}

export interface EtagFetcherResult<T> {
  notModified: boolean;
  data?: T;
  etag?: string | null;
}

/**
 * Persistent IndexedDB SWR fetcher with HTTP `If-None-Match` ETag support.
 * Serves cached data immediately on hit and silently revalidates with `etag` in background.
 */
export async function fetchWithSwrEtag<T>(
  key: string,
  fetcher: (etag: string | null) => Promise<EtagFetcherResult<T>>,
  options?: {
    staleTimeMs?: number;
    onRevalidated?: (fresh: T) => void;
    force?: boolean;
  }
): Promise<T> {
  const staleTimeMs = options?.staleTimeMs ?? 120_000;
  const cached = !options?.force ? await getPersistentSwrCached<T>(key) : null;

  const triggerFetch = (etag: string | null, fallbackData?: T): Promise<T> => {
    const existing = inflightMap.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const p = fetcher(etag)
      .then((res) => {
        if (res.notModified && fallbackData !== undefined) {
          setSwrCached(key, fallbackData, staleTimeMs, {
            persistIdb: true,
            etag: res.etag ?? etag,
          });
          return fallbackData;
        }
        if (res.data !== undefined) {
          setSwrCached(key, res.data, staleTimeMs, {
            persistIdb: true,
            etag: res.etag ?? null,
          });
          options?.onRevalidated?.(res.data);
          return res.data;
        }
        if (fallbackData !== undefined) return fallbackData;
        throw new Error('Không có dữ liệu phản hồi.');
      })
      .finally(() => {
        inflightMap.delete(key);
      });
    inflightMap.set(key, p);
    return p;
  };

  if (cached) {
    if (cached.isStale || options?.force) {
      void triggerFetch(cached.etag ?? null, cached.data).catch(() => {});
    }
    return cached.data;
  }

  return triggerFetch(null);
}

/** Hover-intent prefetch helper (safe no-op on error). */
export function prefetchSwr<T>(
  key: string,
  fetcher: () => Promise<T>,
  staleTimeMs = 60_000,
  persistIdb = false
): void {
  const cached = getSwrCached<T>(key);
  if (cached && !cached.isStale) return;
  void fetchWithSwr(key, fetcher, { staleTimeMs, persistIdb }).catch(() => {});
}
