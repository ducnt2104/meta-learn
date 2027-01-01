/**
 * Deduplicated hover / focus route chunk + SWR API data prefetcher for lazy-loaded pages.
 * Respects Data Saver (Save-Data / 2G) and guarantees each route chunk is requested at most once,
 * while warming key SWR data payloads in parallel so route switches resolve near-instantly (< 50ms).
 */

import { api, getAuthToken } from '@/lib/api';
import { prefetchSwr, SWR_STALE_TIMES } from '@/lib/swrCache';

type RouteLoader = () => Promise<unknown>;

const ROUTE_LOADERS: Record<string, RouteLoader> = {
  '/': () => import('@/pages/LandingPage'),
  '/dashboard': () => import('@/pages/StudentDashboardPage'),
  '/teacher': () => import('@/pages/TeacherDashboardPage'),
  '/exams': () => import('@/pages/JoinExamPage'),
  '/join': () => import('@/pages/JoinExamPage'),
  '/exams/new': () => import('@/pages/ExamCreatorPage'),
  '/exams/create': () => import('@/pages/ExamCreatorPage'),
  '/library': () => import('@/pages/LibraryPage'),
  '/community': () => import('@/pages/CommunityHubPage'),
  '/groups': () => import('@/pages/PrivateGroupsPage'),
  '/classes': () => import('@/pages/ClassroomPage'),
  '/chat': () => import('@/pages/ChatPage'),
  '/admin': () => import('@/pages/AdminDashboardPage'),
  '/inbox': () => import('@/pages/InboxPage'),
  '/shop': () => import('@/pages/ShopPage'),
  '/events': () => import('@/pages/EventsPage'),
  '/duel': () => import('@/pages/DuelArenaPage'),
  '/profile': () => import('@/pages/PublicProfilePage'),
  '/learn': () => import('@/pages/LearnPage'),
  '/mistakes': () => import('@/pages/MistakeNotebookPage'),
  '/banks': () => import('@/pages/QuestionBankPage'),
  '/quests': () => import('@/pages/QuestsPage'),
  '/career': () => import('@/pages/CareerCompassPage'),
  '/settings': () => import('@/pages/SettingsPage'),
  '/lessons/studio': () => import('@/components/InteractiveLessonStudio'),
  '/guide': () => import('@/pages/GuidePage'),
};

export const ROUTE_PREFETCH_KEYS = Object.freeze(Object.keys(ROUTE_LOADERS));

const prefetchedPaths = new Set<string>();
const dataPrefetchTimestamps = new Map<string, number>();
const DATA_PREFETCH_MIN_INTERVAL_MS = 20_000;

interface NavigatorWithConnection extends Navigator {
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
}

function shouldSkipPrefetchForBandwidth(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as NavigatorWithConnection).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return true;
  return false;
}

/** Normalizes route path by stripping query strings, hash fragments, and trailing slashes. */
export function normalizePrefetchPath(to: string): string {
  const clean = (to || '').split(/[?#]/)[0].trim();
  if (!clean || clean === '/') return '/';
  return clean.endsWith('/') ? clean.slice(0, -1) : clean;
}

/**
 * Warms key SWR data payloads in the background when a user hovers/focuses a primary navigation link.
 * Safe no-op in offline / SSR / test environments.
 */
export function prefetchRouteData(to: string): boolean {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
  if (shouldSkipPrefetchForBandwidth()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const normalized = normalizePrefetchPath(to);
  const lastAt = dataPrefetchTimestamps.get(normalized) ?? 0;
  if (Date.now() - lastAt < DATA_PREFETCH_MIN_INTERVAL_MS) return false;

  const hasAuth = Boolean(getAuthToken());

  switch (normalized) {
    case '/shop':
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'shop:catalog:p1:limit24',
        () => api.get('/api/shop/catalog?page=1&limit=24'),
        SWR_STALE_TIMES.shopCatalog
      );
      prefetchSwr(
        'shop:combos',
        () => api.get('/api/shop/combos'),
        SWR_STALE_TIMES.shopCatalog
      );
      return true;
    case '/events':
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'events:active',
        () => api.get('/api/events'),
        SWR_STALE_TIMES.events
      );
      return true;
    case '/quests':
      if (!hasAuth) return false;
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr('quests:summary', () => api.get('/api/quests'), SWR_STALE_TIMES.quests);
      prefetchSwr(
        'quests:study-pass',
        () => api.get('/api/quests/study-pass'),
        SWR_STALE_TIMES.studyPass
      );
      prefetchSwr(
        'achievements:mine',
        () => api.get('/api/achievements/mine'),
        SWR_STALE_TIMES.achievements
      );
      return true;
    case '/community':
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'community:public-classes',
        () => api.get('/api/public/classes?page=1&limit=12'),
        SWR_STALE_TIMES.community
      );
      prefetchSwr(
        'community:public-rooms',
        () => api.get('/api/public/study-rooms?page=1&limit=12'),
        SWR_STALE_TIMES.community
      );
      return true;
    case '/chat':
      if (!hasAuth) return false;
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'chat:channels',
        () => api.get('/api/chat/channels'),
        SWR_STALE_TIMES.chatRooms
      );
      return true;
    case '/exams':
    case '/join':
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'exams:featured',
        () => api.get('/api/public/featured-exams'),
        SWR_STALE_TIMES.exams
      );
      return true;
    case '/career':
      if (!hasAuth) return false;
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'career:profile',
        () => api.get('/api/career/profile'),
        SWR_STALE_TIMES.quests
      );
      return true;
    case '/groups':
      if (!hasAuth) return false;
      dataPrefetchTimestamps.set(normalized, Date.now());
      prefetchSwr(
        'groups:mine',
        () => api.get('/api/groups'),
        SWR_STALE_TIMES.groups
      );
      return true;
    default:
      return false;
  }
}

/**
 * Triggers a deduplicated background dynamic import for a known lazy route
 * AND preloads its key SWR API data on hover/focus.
 * Returns `true` if a new chunk prefetch was kicked off, `false` if skipped or already prefetched.
 */
export function prefetchRoute(
  to: string,
  customLoaders: Record<string, RouteLoader> = ROUTE_LOADERS
): boolean {
  if (shouldSkipPrefetchForBandwidth()) return false;
  const normalized = normalizePrefetchPath(to);

  // When using default loaders, also opportunistically warm SWR API data (throttled per 20s)
  if (customLoaders === ROUTE_LOADERS) {
    prefetchRouteData(normalized);
  }

  if (prefetchedPaths.has(normalized)) return false;

  const loader = customLoaders[normalized];
  if (!loader) return false;

  prefetchedPaths.add(normalized);
  try {
    void Promise.resolve(loader()).catch(() => {
      // Allow retry if a transient network glitch aborted the chunk download
      prefetchedPaths.delete(normalized);
    });
    return true;
  } catch {
    prefetchedPaths.delete(normalized);
    return false;
  }
}

export function hasPrefetchedRoute(to: string): boolean {
  return prefetchedPaths.has(normalizePrefetchPath(to));
}

export function resetRoutePrefetchCache(): void {
  prefetchedPaths.clear();
  dataPrefetchTimestamps.clear();
}

/**
 * Returns mouse/pointer/touch/focus event handlers that preload BOTH the route JS chunk
 * and its key SWR API data smoothly across desktop hover, keyboard focus, and mobile tap intent.
 */
export function routePrefetchHandlers(to: string) {
  return {
    onMouseEnter: () => prefetchRoute(to),
    onPointerEnter: () => prefetchRoute(to),
    onTouchStart: () => prefetchRoute(to),
    onFocus: () => prefetchRoute(to),
  };
}
