import { getAuthToken } from './api';
import type { ChatChannel, SystemBroadcastItem, User, UserWallet } from '@/types';
import type { NotificationItem } from '@/contexts/NotificationContext';

export interface AppBootstrapResponse {
  authenticated: boolean;
  server_time_ms: number;
  maintenance_mode: boolean;
  maintenance_message: string;
  broadcasts: SystemBroadcastItem[];
  user: User | null;
  wallet: UserWallet | null;
  notifications: { unread_count: number; items: NotificationItem[] };
  inbox: { unread_count: number; unclaimed_count: number };
  pending_community_requests: number;
  pinned_channels: ChatChannel[];
  classes_summary: Array<{
    id: string;
    name: string;
    subject?: string;
    grade?: string;
    join_code?: string;
  }>;
}

const BOOTSTRAP_TTL_MS = 15_000;

let cachedBootstrap: AppBootstrapResponse | null = null;
let cachedTokenKey = '';
let cachedAtMs = 0;
let inFlightPromise: Promise<AppBootstrapResponse | null> | null = null;
let inFlightTokenKey = '';
let generation = 0;

function currentTokenKey(): string {
  return getAuthToken() || '';
}

function isCacheFresh(tokenKey: string): boolean {
  return (
    cachedBootstrap !== null &&
    cachedTokenKey === tokenKey &&
    Date.now() - cachedAtMs < BOOTSTRAP_TTL_MS
  );
}

/**
 * Returns the cached `/api/bootstrap` payload synchronously if it is still fresh
 * for the current auth session, or `null` otherwise.
 */
export function peekAppBootstrap(): AppBootstrapResponse | null {
  const tokenKey = currentTokenKey();
  return isCacheFresh(tokenKey) ? cachedBootstrap : null;
}

/**
 * Invalidates both the resolved bootstrap cache and any in-flight startup fetch.
 * Call whenever authentication state changes (login, register, logout).
 */
export function invalidateAppBootstrap(): void {
  generation += 1;
  cachedBootstrap = null;
  cachedTokenKey = '';
  cachedAtMs = 0;
  inFlightPromise = null;
  inFlightTokenKey = '';
}

/**
 * Deduplicated startup hydration hitting `GET /api/bootstrap`.
 * - Collapses concurrent F5 boot callers (Auth, Economy, Notifications, Broadcasts)
 *   into 1 single HTTP request.
 * - Shares the resolved payload for a short startup window so cascading React
 *   effects after `AuthContext` mounts also reuse the same response.
 * - Gracefully returns `null` on network/HTTP errors so contexts fall back cleanly
 *   to their legacy individual endpoints.
 */
export function fetchAppBootstrap(options?: {
  force?: boolean;
}): Promise<AppBootstrapResponse | null> {
  const force = Boolean(options?.force);
  const tokenKey = currentTokenKey();

  if (!force && isCacheFresh(tokenKey)) {
    return Promise.resolve(cachedBootstrap);
  }

  if (!force && inFlightPromise && inFlightTokenKey === tokenKey) {
    return inFlightPromise;
  }

  if (typeof fetch !== 'function') {
    return Promise.resolve(null);
  }

  const reqGen = generation;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (tokenKey) {
    headers.Authorization = `Bearer ${tokenKey}`;
  }

  let task: Promise<AppBootstrapResponse | null> | null = null;
  task = (async () => {
    try {
      const res = await fetch('/api/bootstrap', {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as unknown;
      if (!data || typeof data !== 'object') return null;

      const parsed = data as AppBootstrapResponse;
      if (reqGen === generation && currentTokenKey() === tokenKey) {
        cachedBootstrap = parsed;
        cachedTokenKey = tokenKey;
        cachedAtMs = Date.now();
      }
      return parsed;
    } catch {
      return null;
    } finally {
      if (inFlightPromise === task) {
        inFlightPromise = null;
        inFlightTokenKey = '';
      }
    }
  })();

  inFlightPromise = task;
  inFlightTokenKey = tokenKey;
  return task;
}
