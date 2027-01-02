import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ChevronUp,
  ClipboardCheck,
  Compass,
  Flame,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  LogOut,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Target,
  TreePine,
  User as UserIcon,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BrandFooter } from './BrandFooter';
import { FeedbackWidget } from './FeedbackWidget';
import { SeasonalEffects } from './SeasonalEffects';
import { StudyFocusBar } from './StudyFocusBar';
import { NotificationBell } from './NotificationBell';
import { CoinWalletBadge } from './CoinWalletBadge';
import { SystemBroadcastBanner } from './SystemBroadcastBanner';
import { openHandbook } from './HandbookCornerWidget';

const LazyCommandPalette = lazy(() =>
  import('./CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const LazySettingsDrawer = lazy(() =>
  import('./SettingsDrawer').then((m) => ({ default: m.SettingsDrawer }))
);

import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useNotifications } from '@/contexts/NotificationContext';
import {
  CURATED_LEARNING_THEMES,
  isCuratedThemeActive,
  useTheme,
} from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { UserAvatarWithFrame, UserBadgeTitle } from '@/effects/AvatarRenderer';
import { getCuratedTitleById, getTitleById } from '@/catalog';
import { evaluateSetResonance } from '@/catalog/setResonance';
import { flushSubmissionQueue, subscribeQueueCount } from '@/lib/offlineQueue';
import { routePrefetchHandlers } from '@/lib/routePrefetch';
import { roleLabel } from '@/lib/format';
import { realtimeWs } from '@/lib/ws';
import {
  getPresenceSessionStartedMs,
  sendPresenceHeartbeat,
} from '@/lib/apiV7TeacherAdmin';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'metalearn_sidebar_collapsed';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function readSidebarCollapsed(storage?: StorageLike | null): boolean {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return false;
    const raw = store.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean, storage?: StorageLike | null): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    store.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export interface KeyEventTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

export function isEditableKeyboardTarget(target: KeyEventTargetLike | EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as KeyEventTargetLike;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce !== null && ce !== 'false') return true;
  }
  if (typeof el.closest === 'function') {
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
      return true;
    }
  }
  return false;
}

export function shouldToggleSidebarFromKeyEvent(ev: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  target?: EventTarget | KeyEventTargetLike | null;
}): boolean {
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey) return false;
  if (ev.key.toLowerCase() !== 'b') return false;
  if (isEditableKeyboardTarget(ev.target ?? null)) return false;
  return true;
}

function describeRouteActivity(pathname: string, search: string): {
  pageLabel: string;
  activityLabel: string;
} {
  if (pathname === '/') return { pageLabel: 'Trang chủ', activityLabel: 'Đang xem Trang chủ' };
  if (pathname.startsWith('/exam/')) {
    return { pageLabel: 'Phòng thi', activityLabel: 'Đang làm bài thi trực tuyến' };
  }
  if (
    pathname.startsWith('/exams/new') ||
    pathname.startsWith('/exams/create') ||
    pathname.includes('/edit')
  ) {
    return { pageLabel: 'Soạn đề thi', activityLabel: 'Đang biên tập đề thi' };
  }
  if (pathname.startsWith('/exams') || pathname.startsWith('/join')) {
    return { pageLabel: 'Phòng thi', activityLabel: 'Đang tìm đề thi để luyện tập' };
  }
  if (pathname.startsWith('/classes')) {
    return { pageLabel: 'Lớp học', activityLabel: 'Đang xem Lớp học & Bảng xếp hạng' };
  }
  if (pathname.startsWith('/shop')) {
    const params = new URLSearchParams(search);
    const tab = params.get('tab');
    if (tab === 'market')
      return { pageLabel: 'Chợ Trao Đổi', activityLabel: 'Đang xem Chợ Trao Đổi vật phẩm' };
    if (tab === 'compendium')
      return { pageLabel: 'Thư viện Vật phẩm', activityLabel: 'Đang xem Thư viện Vật phẩm' };
    if (tab === 'gacha')
      return { pageLabel: 'Vòng quay & Rương', activityLabel: 'Đang mở Rương & Vòng quay' };
    return { pageLabel: 'Cửa hàng', activityLabel: 'Đang xem Cửa hàng vật phẩm' };
  }
  if (pathname.startsWith('/events')) {
    return { pageLabel: 'Sự kiện & Minigame', activityLabel: 'Đang tham gia Sự kiện & Minigame' };
  }
  if (pathname.startsWith('/quests')) {
    return {
      pageLabel: 'Nhiệm vụ & Thẻ Học Tập',
      activityLabel: 'Đang xem Nhiệm vụ & Thẻ Học Tập',
    };
  }
  if (pathname.startsWith('/career')) {
    return {
      pageLabel: 'Định hướng nghề nghiệp',
      activityLabel: 'Đang khám phá La bàn Định hướng nghề nghiệp',
    };
  }
  if (pathname.startsWith('/community')) {
    return { pageLabel: 'Cộng đồng', activityLabel: 'Đang khám phá Cộng đồng & BXH' };
  }
  if (pathname.startsWith('/chat') || pathname.startsWith('/groups')) {
    return { pageLabel: 'Trò chuyện', activityLabel: 'Đang trao đổi trong phòng chat' };
  }
  if (pathname.startsWith('/learn/lesson/')) {
    return {
      pageLabel: 'Bài học tương tác',
      activityLabel: 'Đang học bài tương tác · Góc Học Tập',
    };
  }
  if (pathname.startsWith('/library')) {
    return { pageLabel: 'Mô phỏng 2D/3D', activityLabel: 'Đang thực hành Mô phỏng 2D/3D' };
  }
  if (pathname.startsWith('/learn') || pathname.startsWith('/lessons')) {
    return { pageLabel: 'Góc Học Tập', activityLabel: 'Đang học bài giảng & lộ trình' };
  }
  if (pathname.startsWith('/mistakes')) {
    return { pageLabel: 'Sổ tay câu sai', activityLabel: 'Đang ôn tập Sổ tay câu sai' };
  }
  if (pathname.startsWith('/duel')) {
    return { pageLabel: 'Đấu trường 1v1', activityLabel: 'Đang thi đấu trong Đấu trường' };
  }
  if (pathname.startsWith('/dashboard')) {
    return { pageLabel: 'Bảng điều khiển', activityLabel: 'Đang xem Tổng quan học tập' };
  }
  if (pathname.startsWith('/teacher')) {
    return { pageLabel: 'Góc Giảng dạy', activityLabel: 'Đang quản lý lớp & đề thi' };
  }
  if (pathname.startsWith('/admin')) {
    return { pageLabel: 'Trung tâm Quản trị', activityLabel: 'Đang giám sát hệ thống' };
  }
  if (pathname.startsWith('/profile') || pathname.startsWith('/u/')) {
    return { pageLabel: 'Hồ sơ cá nhân', activityLabel: 'Đang xem Hồ sơ học tập' };
  }
  if (pathname.startsWith('/settings')) {
    return { pageLabel: 'Cài đặt', activityLabel: 'Đang tùy chỉnh giao diện & cài đặt' };
  }
  return { pageLabel: pathname, activityLabel: 'Đang trực tuyến trên MetaLearn' };
}

interface PrimaryNavGroup {
  id: 'overview' | 'learn' | 'exam' | 'classes' | 'events' | 'settings';
  tourId:
    | 'nav-overview'
    | 'nav-learn'
    | 'nav-exam'
    | 'nav-classes'
    | 'nav-events'
    | 'nav-settings';
  to: string;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefixes: string[];
  badge?: number;
  highlight?: boolean;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, logout } = useAuth();
  const { activeTheme, activeThemeMeta, activeCustomThemeId, setThemeId } = useTheme();
  const { wallet, effectToggles, getItemTier } = useEconomy();
  const { pendingCommunityRequestCount, wsStatus } = useNotifications();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readSidebarCollapsed());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickThemeOpen, setQuickThemeOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileAccountSheetOpen, setMobileAccountSheetOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queuedCount, setQueuedCount] = useState(0);
  const isExamRoom = location.pathname.startsWith('/exam/');

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const quickThemeMenuRef = useRef<HTMLDivElement | null>(null);
  const desktopHeaderRef = useRef<HTMLElement | null>(null);
  const mobileHeaderRef = useRef<HTMLElement | null>(null);
  const customPresenceDetailRef = useRef<{
    activityLabel?: string;
    detail?: string;
  } | null>(null);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  }, []);

  // Sync CSS variable --header-height accurately across desktop/mobile & zen mode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const syncHeaderHeight = () => {
      const isDesktop = window.matchMedia('(min-width: 768px)').matches;
      const el = isDesktop ? desktopHeaderRef.current : mobileHeaderRef.current;
      const measured = el && el.offsetHeight > 0 ? el.offsetHeight : isDesktop ? 64 : 56;
      const hidden = zenMode && (isDesktop || isExamRoom);
      document.documentElement.style.setProperty(
        '--header-height',
        `${hidden ? 0 : measured}px`
      );
    };
    syncHeaderHeight();
    window.addEventListener('resize', syncHeaderHeight);
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeaderHeight) : null;
    if (ro) {
      if (desktopHeaderRef.current) ro.observe(desktopHeaderRef.current);
      if (mobileHeaderRef.current) ro.observe(mobileHeaderRef.current);
    }
    return () => {
      window.removeEventListener('resize', syncHeaderHeight);
      ro?.disconnect();
    };
  }, [zenMode, isExamRoom]);

  // Adaptive lightweight presence reporter:
  // - Never fires for unauthenticated guests
  // - Pauses automatically when tab is hidden or user is idle > 3 minutes
  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;
    const IDLE_THRESHOLD_MS = 3 * 60 * 1000;
    const startedAtMs = getPresenceSessionStartedMs();
    let lastInteractionMs = Date.now();

    const markActive = () => {
      lastInteractionMs = Date.now();
    };

    const reportNow = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastInteractionMs > IDLE_THRESHOLD_MS) return;
      const base = describeRouteActivity(location.pathname, location.search);
      const override = customPresenceDetailRef.current;
      const activityLabel = override?.activityLabel || base.activityLabel;
      const detail = override?.detail || undefined;
      const payload = {
        page: location.pathname,
        page_label: base.pageLabel,
        activity_label: activityLabel,
        detail,
        started_at_ms: startedAtMs,
      };
      if (realtimeWs.isConnected()) {
        realtimeWs.sendPresenceActivity(payload);
      }
      void sendPresenceHeartbeat(payload);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        lastInteractionMs = Date.now();
        reportNow();
      }
    };

    customPresenceDetailRef.current = null;
    reportNow();

    const onCustomPresence = (ev: Event) => {
      const ce = ev as CustomEvent<{ activityLabel?: string; detail?: string } | null>;
      if (!ce.detail) {
        customPresenceDetailRef.current = null;
      } else {
        customPresenceDetailRef.current = {
          activityLabel: ce.detail.activityLabel,
          detail: ce.detail.detail,
        };
      }
      reportNow();
    };

    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('scroll', markActive, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('metalearn:presence-context', onCustomPresence);
    const interval = window.setInterval(reportNow, 30_000);
    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('scroll', markActive);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('metalearn:presence-context', onCustomPresence);
      window.clearInterval(interval);
    };
  }, [location.pathname, location.search, isAuthenticated]);

  useEffect(() => {
    setProfileMenuOpen(false);
    setQuickThemeOpen(false);
    setMobileAccountSheetOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!quickThemeOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (quickThemeMenuRef.current && !quickThemeMenuRef.current.contains(e.target as Node)) {
        setQuickThemeOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickThemeOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [quickThemeOpen]);

  useEffect(() => {
    const onZen = () => setZenMode((z) => !z);
    const onExamFocus = (ev: Event) => {
      const custom = ev as CustomEvent<{ active?: boolean }>;
      if (typeof custom.detail?.active === 'boolean') {
        setZenMode(custom.detail.active);
      }
    };
    window.addEventListener('metalearn:toggle-zen', onZen);
    window.addEventListener('metalearn:set-exam-focus', onExamFocus);
    return () => {
      window.removeEventListener('metalearn:toggle-zen', onZen);
      window.removeEventListener('metalearn:set-exam-focus', onExamFocus);
    };
  }, []);

  // Global keyboard shortcuts: Ctrl+K (Search) and Ctrl+B (Toggle Sidebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (shouldToggleSidebarFromKeyEvent(e)) {
        e.preventDefault();
        toggleSidebarCollapsed();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebarCollapsed]);

  useEffect(() => {
    const unsub = subscribeQueueCount(setQueuedCount);
    const onOnline = () => {
      setIsOnline(true);
      flushSubmissionQueue().then((res) => {
        if (res.synced > 0) {
          toast.success(
            `Đã kết nối mạng — tự động nộp thành công ${res.synced} bài thi đang chờ.`
          );
        }
      });
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [toast]);

  const overviewPath = isAuthenticated ? '/dashboard' : '/';
  const isModOrAdmin =
    user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const equippedFrameId = wallet.equipped.avatar_frame;
  const equippedFrameTier = equippedFrameId ? getItemTier(equippedFrameId) : 1;
  const equippedBadgeTier = wallet.equipped.badge ? getItemTier(wallet.equipped.badge) : 1;
  const equippedTitleTier = wallet.equipped.title ? getItemTier(wallet.equipped.title) : 1;

  const primaryNav: PrimaryNavGroup[] = [
    {
      id: 'overview',
      tourId: 'nav-overview',
      to: overviewPath,
      label: 'Tổng quan',
      mobileLabel: 'Tổng quan',
      icon: LayoutDashboard,
      matchPrefixes: ['/dashboard', '/teacher', '/quests'],
    },
    {
      id: 'learn',
      tourId: 'nav-learn',
      to: '/learn',
      label: 'Học tập',
      mobileLabel: 'Học tập',
      icon: BookOpen,
      matchPrefixes: ['/learn', '/library', '/lessons/studio', '/mistakes'],
    },
    {
      id: 'exam',
      tourId: 'nav-exam',
      to: '/exams',
      label: 'Phòng thi',
      mobileLabel: 'Phòng thi',
      icon: ClipboardCheck,
      matchPrefixes: ['/exams', '/join', '/exam', '/banks'],
    },
    {
      id: 'classes',
      tourId: 'nav-classes',
      to: '/community',
      label: 'Cộng đồng',
      mobileLabel: 'Cộng đồng',
      icon: Users,
      matchPrefixes: ['/community', '/classes', '/groups', '/chat', '/inbox'],
      badge: isAuthenticated ? pendingCommunityRequestCount : 0,
    },
    {
      id: 'events',
      tourId: 'nav-events',
      to: '/events',
      label: 'Sự kiện',
      mobileLabel: 'Sự kiện',
      icon: Sparkles,
      matchPrefixes: ['/events'],
      highlight: true,
    },
    {
      id: 'settings',
      tourId: 'nav-settings',
      to: '/shop',
      label: 'Cửa hàng',
      mobileLabel: 'Cửa hàng',
      icon: ShoppingBag,
      matchPrefixes: ['/shop'],
    },
  ];

  // Mobile 5-item bottom bar stays clean & ergonomic; Sự kiện is accessible inside Mobile Account Sheet
  const mobileBottomNav = primaryNav.filter((g) => g.id !== 'events');

  const isGroupActive = (group: PrimaryNavGroup) => {
    if (group.id === 'overview' && location.pathname === '/' && !isAuthenticated) return true;
    return group.matchPrefixes.some(
      (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
    );
  };

  const handleLogout = () => {
    setProfileMenuOpen(false);
    setMobileAccountSheetOpen(false);
    logout();
    navigate('/');
  };

  const isSeasonalRibbon =
    activeTheme === 'tet' ||
    activeTheme === 'xmas' ||
    activeTheme === 'mid-autumn' ||
    activeTheme === 'sakura';

  const activeCuratedTheme = activeCustomThemeId
    ? null
    : CURATED_LEARNING_THEMES.find((t) => isCuratedThemeActive(activeTheme, t.id)) ?? null;

  const setResonance = evaluateSetResonance(wallet.equipped);
  const equippedTitleLabel = wallet.equipped.title
    ? getCuratedTitleById(wallet.equipped.title)?.name ??
      getTitleById(wallet.equipped.title)?.name ??
      null
    : null;

  return (
    <div className="app-shell flex min-h-screen w-full max-w-full overflow-x-clip bg-canvas text-ink">
      {/* Collapsible Desktop Sidebar (>= 768px): 240px expanded <-> 68px icon-only rail + Ctrl+B */}
      {!zenMode && (
        <aside
          data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}
          className={`no-print hidden shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 ease-out md:sticky md:top-0 md:z-30 md:flex md:h-screen ${
            sidebarCollapsed ? 'w-[68px] md:overflow-visible' : 'w-[240px] md:overflow-hidden'
          }`}
        >
          {isSeasonalRibbon && <div className="festive-ribbon no-print" aria-hidden="true" />}

          <div
            className={`flex h-[var(--header-height)] items-center border-b border-line bg-surface ${
              sidebarCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5'
            }`}
          >
            {!sidebarCollapsed && (
              <Link to="/" className="flex min-w-0 items-center gap-2.5">
                <BrandLogo className="h-7 w-7 shrink-0" />
                <span className="flex items-center gap-1 truncate text-sm font-semibold tracking-tight text-ink">
                  MetaLearn <span className="text-accent-600">AI</span>
                  {activeTheme === 'xmas' && (
                    <TreePine className="h-3.5 w-3.5 shrink-0 text-status-success" aria-hidden="true" />
                  )}
                  {activeTheme === 'tet' && (
                    <Flame className="h-3.5 w-3.5 shrink-0 text-secondary-500" aria-hidden="true" />
                  )}
                </span>
              </Link>
            )}

            <div className="flex shrink-0 items-center gap-1">
              {!sidebarCollapsed &&
                (() => {
                  const wsLive = !isAuthenticated || wsStatus === 'connected';
                  const isReconnecting = isOnline && isAuthenticated && !wsLive;
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                        !isOnline
                          ? 'bg-status-danger/10 text-status-danger'
                          : isReconnecting || queuedCount > 0
                          ? 'bg-status-warning/15 text-status-warning'
                          : 'bg-status-success/10 text-status-success'
                      }`}
                      title={
                        !isOnline
                          ? 'Đang ngoại tuyến — bài làm vẫn được tự động lưu nháp trên thiết bị'
                          : isReconnecting
                          ? 'Đang kết nối lại máy chủ...'
                          : queuedCount > 0
                          ? `${queuedCount} bài nộp đang chờ đồng bộ`
                          : 'Đang trực tuyến'
                      }
                    >
                      {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                      <span className="sr-only">
                        {!isOnline
                          ? 'Ngoại tuyến'
                          : isReconnecting
                          ? 'Đang kết nối lại...'
                          : queuedCount > 0
                          ? `Chờ ${queuedCount}`
                          : 'Trực tuyến'}
                      </span>
                    </span>
                  );
                })()}

              <button
                type="button"
                data-testid="sidebar-collapse-toggle"
                onClick={toggleSidebarCollapsed}
                aria-expanded={!sidebarCollapsed}
                aria-label={
                  sidebarCollapsed
                    ? 'Mở rộng thanh điều hướng (Ctrl+B)'
                    : 'Thu gọn thanh điều hướng (Ctrl+B)'
                }
                title={
                  sidebarCollapsed
                    ? 'Mở rộng thanh bên (Ctrl+B)'
                    : 'Thu gọn thanh bên (Ctrl+B)'
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-ink-muted transition-colors hover:border-line hover:bg-surface-muted hover:text-ink"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <nav
            className={`flex min-h-0 flex-1 flex-col gap-1.5 py-4 ${
              sidebarCollapsed ? 'overflow-visible px-2' : 'overflow-y-auto px-3'
            }`}
            aria-label="Điều hướng chính"
          >
            {primaryNav.map((group) => {
              const Icon = group.icon;
              const active = isGroupActive(group);
              return (
                <NavLink
                  key={group.id}
                  to={group.to}
                  data-tour-id={group.tourId}
                  title={sidebarCollapsed ? group.label : undefined}
                  aria-label={group.label}
                  {...routePrefetchHandlers(group.to)}
                  className={`group relative flex min-h-[44px] items-center rounded-xl text-sm font-medium transition-colors ${
                    sidebarCollapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3.5 py-2.5'
                  } ${
                    active
                      ? 'bg-accent-600 text-white shadow-sm'
                      : group.highlight
                      ? 'bg-status-warning/10 text-status-warning hover:bg-status-warning/15'
                      : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  <span
                    className={`flex min-w-0 items-center ${
                      sidebarCollapsed ? 'justify-center' : 'gap-3'
                    }`}
                  >
                    <span className="relative flex items-center justify-center">
                      <Icon className="h-4 w-4 shrink-0" />
                      {sidebarCollapsed && Boolean(group.badge && group.badge > 0) && (
                        <span className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-status-danger ring-2 ring-surface" />
                      )}
                    </span>
                    {!sidebarCollapsed && <span className="min-w-0 truncate">{group.label}</span>}
                  </span>

                  {!sidebarCollapsed && group.highlight && !active && (
                    <span className="rounded-full bg-status-warning/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-status-warning">
                      Mới
                    </span>
                  )}

                  {!sidebarCollapsed && Boolean(group.badge && group.badge > 0) && (
                    <span
                      className={`inline-flex min-w-[18px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        active ? 'bg-surface text-status-danger' : 'bg-status-danger text-white'
                      }`}
                    >
                      {group.badge! > 99 ? '99+' : group.badge}
                    </span>
                  )}

                  {/* Crisp hover/focus tooltip when collapsed to 68px icon rail */}
                  {sidebarCollapsed && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-line bg-surface-elevated px-2.5 py-1.5 text-xs font-semibold text-ink opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      {group.label}
                    </span>
                  )}
                </NavLink>
              );
            })}

            {isAuthenticated && (
              <div className="mt-2 space-y-1 border-t border-line pt-2.5">
                <NavLink
                  to="/career"
                  title={sidebarCollapsed ? 'Định hướng' : undefined}
                  aria-label="Định hướng nghề nghiệp"
                  {...routePrefetchHandlers('/career')}
                  className={({ isActive }) =>
                    `group relative flex min-h-[40px] items-center rounded-xl text-xs font-medium transition-colors ${
                      sidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3.5 py-2'
                    } ${
                      isActive
                        ? 'bg-accent-500/15 text-accent-600'
                        : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                    }`
                  }
                >
                  <Compass className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Định hướng nghề nghiệp</span>}
                  {sidebarCollapsed && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-line bg-surface-elevated px-2.5 py-1.5 text-xs font-semibold text-ink opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      Định hướng nghề nghiệp
                    </span>
                  )}
                </NavLink>
                <NavLink
                  to="/quests"
                  title={sidebarCollapsed ? 'Nhiệm vụ & Thẻ Học Tập' : undefined}
                  aria-label="Nhiệm vụ & Thẻ Học Tập"
                  {...routePrefetchHandlers('/quests')}
                  className={({ isActive }) =>
                    `group relative flex min-h-[40px] items-center rounded-xl text-xs font-medium transition-colors ${
                      sidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3.5 py-2'
                    } ${
                      isActive
                        ? 'bg-accent-500/15 text-accent-600'
                        : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                    }`
                  }
                >
                  <Target className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Nhiệm vụ & Thẻ Học Tập</span>}
                  {sidebarCollapsed && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-line bg-surface-elevated px-2.5 py-1.5 text-xs font-semibold text-ink opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      Nhiệm vụ & Thẻ Học Tập
                    </span>
                  )}
                </NavLink>
              </div>
            )}
          </nav>

          {/* Sidebar Footer: User Card with Equipped Frame, Tier, Badge & Title -> Popover Menu */}
          <div
            className={`shrink-0 border-t border-line ${sidebarCollapsed ? 'p-2' : 'p-3'}`}
            ref={profileMenuRef}
          >
            {isAuthenticated && user ? (
              <div className="relative">
                {profileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Menu tài khoản"
                    className={`absolute bottom-full z-[70] mb-2 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 text-xs shadow-2xl ${
                      sidebarCollapsed ? 'left-0 w-56' : 'left-0 right-0'
                    }`}
                  >
                    <Link
                      to="/profile"
                      role="menuitem"
                      {...routePrefetchHandlers('/profile')}
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-ink transition-colors hover:bg-surface-muted"
                    >
                      <UserIcon className="h-4 w-4 text-accent-600" />
                      <span>Hồ sơ cá nhân</span>
                    </Link>
                    <Link
                      to="/settings"
                      role="menuitem"
                      {...routePrefetchHandlers('/settings')}
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-ink transition-colors hover:bg-surface-muted"
                    >
                      <Settings className="h-4 w-4 text-ink-secondary" />
                      <span>Cài đặt</span>
                    </Link>
                    {isModOrAdmin && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        {...routePrefetchHandlers('/admin')}
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 font-medium text-ink transition-colors hover:bg-surface-muted"
                      >
                        <ShieldCheck className="h-4 w-4 text-accent-600" />
                        <span>Quản trị</span>
                      </Link>
                    )}
                    <div className="my-1 border-t border-line" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium text-status-danger transition-colors hover:bg-status-danger/10"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}

                <div className="group/profile relative">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    aria-expanded={profileMenuOpen}
                    aria-haspopup="menu"
                    style={
                      setResonance.active && setResonance.set
                        ? {
                            borderColor: `${setResonance.set.accentColor}88`,
                            boxShadow: `inset 0 0 0 1px ${setResonance.set.accentColor}30`,
                          }
                        : undefined
                    }
                    className={`flex w-full items-center rounded-xl border border-line bg-surface-muted/50 text-left transition-all hover:border-line-strong hover:bg-surface-muted ${
                      sidebarCollapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2'
                    }`}
                  >
                    <UserAvatarWithFrame
                      size={sidebarCollapsed ? 36 : 38}
                      avatarId={wallet.equipped.avatar}
                      frameId={equippedFrameId}
                      frameTier={equippedFrameTier}
                      tier={equippedFrameTier}
                      customAvatarUrl={wallet.equipped.custom_avatar_url}
                      showFrame={effectToggles.avatarFrames}
                      name={user.full_name || user.username}
                      alt={user.full_name || user.username}
                    />
                    {!sidebarCollapsed && (
                      <>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="truncate text-xs font-bold leading-snug text-ink">
                            {user.full_name || user.username}
                          </p>
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="inline-flex items-center rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
                              {roleLabel(user.role)}
                            </span>
                            {setResonance.active && setResonance.set && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold text-white"
                                style={{
                                  backgroundImage: `linear-gradient(90deg, ${setResonance.set.badgeGradient[0]}, ${setResonance.set.badgeGradient[1]})`,
                                }}
                              >
                                <Sparkles className="h-2.5 w-2.5" />
                                Bộ x{setResonance.matchedCount}
                              </span>
                            )}
                          </div>
                          {(wallet.equipped.badge || wallet.equipped.title) && (
                            <UserBadgeTitle
                              badgeId={wallet.equipped.badge}
                              titleId={wallet.equipped.title}
                              badgeTier={equippedBadgeTier}
                              titleTier={equippedTitleTier}
                              size="xs"
                              compact
                              className="max-w-full"
                            />
                          )}
                        </div>
                        <ChevronUp
                          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 ${
                            profileMenuOpen ? 'rotate-180 text-accent-600' : ''
                          }`}
                        />
                      </>
                    )}
                  </button>

                  {/* Rich Hover Tooltip Card: Full Name, Title, Role & Set Resonance Status */}
                  {!profileMenuOpen && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-0 z-[75] mb-2 w-60 rounded-2xl border border-line bg-surface-elevated p-3 text-xs text-ink opacity-0 shadow-xl transition-opacity duration-150 group-hover/profile:opacity-100 group-focus-within/profile:opacity-100"
                    >
                      <p className="break-words font-bold text-ink">
                        {user.full_name || user.username}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        @{user.username} · {roleLabel(user.role)}
                      </p>
                      {equippedTitleLabel && (
                        <p className="mt-1.5 text-[11px] font-semibold text-accent-600">
                          Danh hiệu: {equippedTitleLabel}
                        </p>
                      )}
                      <div className="mt-2 border-t border-line pt-2 text-[11px]">
                        {setResonance.active && setResonance.set ? (
                          <div className="space-y-0.5">
                            <p
                              className="flex items-center gap-1 font-bold"
                              style={{ color: setResonance.set.accentColor }}
                            >
                              <Sparkles className="h-3.5 w-3.5 shrink-0" />
                              {setResonance.set.name}
                            </p>
                            <p className="text-[10px] text-ink-muted">
                              Cộng hưởng {setResonance.matchedCount} món: {setResonance.matchedSlots.join(', ')}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[10px] text-ink-muted">
                            Cộng hưởng Bộ sưu tập: {setResonance.matchedCount}/{setResonance.requiredCount} món cùng bộ
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : sidebarCollapsed ? (
              <Link
                to="/login"
                title="Đăng nhập MetaLearn AI"
                aria-label="Đăng nhập"
                className="flex h-10 w-full items-center justify-center rounded-xl bg-accent-600 text-white transition-colors hover:bg-accent-700"
              >
                <LogIn className="h-4 w-4" />
              </Link>
            ) : (
              <div className="space-y-2 rounded-xl border border-line bg-surface-muted/50 p-2.5">
                <p className="text-[11px] font-semibold text-ink">Tài khoản MetaLearn AI</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <Link to="/login" className="btn-secondary min-h-[38px] px-2 py-1.5 text-xs">
                    <LogIn className="h-3.5 w-3.5" />
                    Đăng nhập
                  </Link>
                  <Link to="/register" className="btn-accent min-h-[38px] px-2 py-1.5 text-xs">
                    <UserPlus className="h-3.5 w-3.5" />
                    Đăng ký
                  </Link>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="print-shell-col flex min-w-0 flex-1 flex-col">
        {isSeasonalRibbon && <div className="festive-ribbon no-print" aria-hidden="true" />}

        {/* Desktop Topbar Header (>= 768px) — compact action cluster so "Giao diện" NEVER clips on 1280px–1366px */}
        {!zenMode && (
          <header
            ref={desktopHeaderRef}
            className="no-print sticky top-0 z-30 hidden h-[var(--header-height)] min-w-0 items-center justify-between gap-2.5 border-b border-line bg-surface px-4 lg:px-5 md:flex"
          >
            <button
              type="button"
              data-tour-id="header-search-btn"
              onClick={() => setPaletteOpen(true)}
              className="flex min-w-0 flex-1 max-w-[260px] xl:max-w-sm items-center justify-between rounded-xl border border-line bg-surface-muted/60 px-3 py-2 text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <span className="flex min-w-0 items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Tìm nhanh bài học, mã đề, cửa hàng...</span>
              </span>
              <kbd className="ml-2 shrink-0 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px]">
                Ctrl K
              </kbd>
            </button>

            <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
              {!isExamRoom && (
                <StudyFocusBar
                  variant="topbar-pill"
                  zenMode={zenMode}
                  onToggleZen={() => setZenMode((z) => !z)}
                />
              )}
              <CoinWalletBadge align="right" />
              <NotificationBell />

              {/* Quick 5-Theme Switcher Popover */}
              <div className="relative" ref={quickThemeMenuRef}>
                <button
                  type="button"
                  data-testid="topbar-quick-theme-btn"
                  onClick={() => setQuickThemeOpen((v) => !v)}
                  aria-expanded={quickThemeOpen}
                  aria-haspopup="menu"
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-muted hover:text-ink"
                  title="Đổi nhanh chủ đề học tập"
                  aria-label="Đổi nhanh chủ đề học tập"
                >
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line-strong"
                    style={{
                      background: `linear-gradient(135deg, ${
                        (activeCuratedTheme ? activeCuratedTheme.swatches[0] : activeThemeMeta.swatches[0])
                      } 50%, ${
                        (activeCuratedTheme ? activeCuratedTheme.swatches[2] : activeThemeMeta.swatches[2])
                      } 50%)`,
                    }}
                  />
                  <span className="hidden max-w-[140px] truncate xl:inline">
                    {activeCuratedTheme ? activeCuratedTheme.shortLabel : activeThemeMeta.shortLabel}
                  </span>
                </button>

                {quickThemeOpen && (
                  <div
                    role="menu"
                    aria-label="Chọn nhanh giao diện học tập"
                    className="absolute right-0 top-full z-[70] mt-2 w-72 overflow-hidden rounded-2xl border border-line bg-surface p-2 shadow-2xl"
                  >
                    <div className="flex items-center justify-between px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <Palette className="h-3.5 w-3.5 text-accent-600" />
                        Chủ đề học tập
                      </span>
                      <Link
                        to="/settings?tab=appearance"
                        onClick={() => setQuickThemeOpen(false)}
                        className="text-[11px] font-semibold text-accent-600 hover:underline"
                      >
                        Tất cả →
                      </Link>
                    </div>
                    <div className="mt-1 space-y-1">
                      {CURATED_LEARNING_THEMES.map((item) => {
                        const active = !activeCustomThemeId && isCuratedThemeActive(activeTheme, item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => {
                              setThemeId(item.id);
                              setQuickThemeOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                              active
                                ? 'bg-accent-500/15 font-semibold text-ink'
                                : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className="flex shrink-0 items-center gap-0.5">
                                {item.swatches.map((hex, i) => (
                                  <span
                                    key={i}
                                    className="h-3.5 w-3.5 rounded-full border border-line-strong"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                              <span className="truncate">{item.label}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 shrink-0 text-accent-600" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                data-tour-id="floating-handbook-btn"
                onClick={() => openHandbook()}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-muted hover:text-ink"
                title="Sổ tay hướng dẫn"
                aria-label="Mở Sổ tay hướng dẫn"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-tour-id="header-theme-btn"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-muted hover:text-ink"
                title="Cài đặt nhanh giao diện, hiệu năng & âm thanh"
                aria-label="Cài đặt nhanh giao diện, hiệu năng và âm thanh"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-accent-600" />
                <span className="hidden lg:inline">Giao diện</span>
              </button>
            </div>
          </header>
        )}

        {/* Mobile Topbar (< 768px) — safe-area aware for Messenger/Zalo WebViews, 0px overflow on 360–430px */}
        {!(zenMode && isExamRoom) && (
          <header
            ref={mobileHeaderRef}
            className="no-print sticky top-0 z-30 flex min-h-[var(--header-height)] items-center justify-between gap-2 border-b border-line bg-surface px-3 pt-[env(safe-area-inset-top)] sm:px-4 md:hidden"
          >
            <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2">
              <BrandLogo className="h-7 w-7 shrink-0" />
              <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-ink">
                MetaLearn <span className="text-accent-600">AI</span>
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-tour-id="header-search-btn"
                onClick={() => setPaletteOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted"
                aria-label="Tìm nhanh"
                title="Tìm nhanh (Ctrl + K)"
              >
                <Search className="h-4 w-4" />
              </button>
              {isAuthenticated && user ? (
                <button
                  type="button"
                  onClick={() => setMobileAccountSheetOpen(true)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface-muted/50"
                  aria-label="Mở menu tài khoản"
                >
                  <UserAvatarWithFrame
                    size={30}
                    avatarId={wallet.equipped.avatar}
                    frameId={equippedFrameId}
                    frameTier={equippedFrameTier}
                    tier={equippedFrameTier}
                    customAvatarUrl={wallet.equipped.custom_avatar_url}
                    showFrame={effectToggles.avatarFrames}
                    name={user.full_name || user.username}
                    alt={user.full_name || user.username}
                  />
                </button>
              ) : (
                <Link
                  to="/login"
                  className="btn-accent min-h-[40px] whitespace-nowrap px-3 py-1.5 text-xs font-semibold"
                >
                  Đăng nhập
                </Link>
              )}
            </div>
          </header>
        )}

        {/* Offline Queue Banner */}
        {(!isOnline || queuedCount > 0) && (
          <div className="no-print border-b border-status-danger/25 bg-status-danger/10 px-4 py-2">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-status-danger">
              <span>
                {!isOnline
                  ? 'Bạn đang ngoại tuyến — bài làm vẫn được tự động lưu nháp trên thiết bị này.'
                  : `Có ${queuedCount} bài nộp ngoại tuyến đang chờ đồng bộ lên máy chủ.`}
              </span>
              {isOnline && queuedCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    flushSubmissionQueue().then((r) =>
                      toast.success(`Đã đồng bộ ${r.synced} bài nộp.`)
                    )
                  }
                  className="rounded-md bg-status-danger px-2.5 py-1 text-xs font-medium text-white"
                >
                  Đồng bộ ngay
                </button>
              )}
            </div>
          </div>
        )}

        {/* Global Admin Broadcasts & Maintenance Status */}
        <SystemBroadcastBanner />

        <main className="relative z-10 mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 md:pb-8 lg:px-8">
          {children}
        </main>

        {!isExamRoom && <BrandFooter compact />}
      </div>

      {/* Mobile 5-Button Fixed Bottom Navigation Bar (< 768px, >= 44x44px tap targets) */}
      {!isExamRoom && !zenMode && (
        <nav
          aria-label="Điều hướng di động"
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <div className="grid h-16 grid-cols-5">
            {mobileBottomNav.map((group) => {
              const Icon = group.icon;
              const active = isGroupActive(group);
              return (
                <Link
                  key={group.id}
                  to={group.to}
                  data-tour-id={group.tourId}
                  {...routePrefetchHandlers(group.to)}
                  className={`relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors ${
                    active ? 'font-semibold text-accent-600' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <span
                      className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-accent-600"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative">
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {Boolean(group.badge && group.badge > 0) && (
                      <span className="absolute -right-2 -top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-status-danger px-1 text-[9px] font-bold text-white">
                        {group.badge! > 99 ? '99+' : group.badge}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{group.mobileLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Mobile Account & Quick-Theme Slide-Up Drawer */}
      {mobileAccountSheetOpen && isAuthenticated && user && (
        <div
          className="no-print fixed inset-0 z-40 flex items-end bg-black/50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Tài khoản của bạn"
          onClick={() => setMobileAccountSheetOpen(false)}
        >
          <div
            className="animate-sheet-up max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatarWithFrame
                  size={44}
                  avatarId={wallet.equipped.avatar}
                  frameId={equippedFrameId}
                  frameTier={equippedFrameTier}
                  tier={equippedFrameTier}
                  customAvatarUrl={wallet.equipped.custom_avatar_url}
                  showFrame={effectToggles.avatarFrames}
                  name={user.full_name || user.username}
                  alt={user.full_name || user.username}
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-sm font-bold text-ink">
                    {user.full_name || user.username}
                  </p>
                  <UserBadgeTitle
                    badgeId={wallet.equipped.badge}
                    titleId={wallet.equipped.title}
                    badgeTier={equippedBadgeTier}
                    titleTier={equippedTitleTier}
                    size="xs"
                    compact
                  />
                  <p className="truncate text-xs text-ink-muted">{roleLabel(user.role)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileAccountSheetOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
                aria-label="Đóng menu tài khoản"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mobile 1-Tap Curated Theme Switcher */}
            <div className="mb-3 border-b border-line pb-3">
              <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <Palette className="h-3.5 w-3.5 text-accent-600" />
                Đổi nhanh giao diện
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {CURATED_LEARNING_THEMES.map((item) => {
                  const active = !activeCustomThemeId && isCuratedThemeActive(activeTheme, item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setThemeId(item.id)}
                      className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border p-1.5 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-500/15 text-ink'
                          : 'border-line bg-surface-muted/40 text-ink-secondary'
                      }`}
                      aria-label={item.label}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-line-strong"
                        style={{
                          background: `linear-gradient(135deg, ${item.swatches[0]} 50%, ${item.swatches[2]} 50%)`,
                        }}
                      />
                      <span className="max-w-full truncate">{item.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1 text-sm">
              <Link
                to="/events"
                onClick={() => setMobileAccountSheetOpen(false)}
                className="flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-ink hover:bg-surface-muted"
              >
                <Sparkles className="h-4 w-4 text-status-warning" />
                <span>Sự kiện & Minigame</span>
              </Link>
              <Link
                to="/career"
                onClick={() => setMobileAccountSheetOpen(false)}
                className="flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-ink hover:bg-surface-muted"
              >
                <Compass className="h-4 w-4 text-accent-600" />
                <span>Định hướng nghề nghiệp</span>
              </Link>
              <Link
                to="/quests"
                onClick={() => setMobileAccountSheetOpen(false)}
                className="flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-ink hover:bg-surface-muted"
              >
                <Target className="h-4 w-4 text-accent-600" />
                <span>Nhiệm vụ & Thẻ Học Tập</span>
              </Link>
              <Link
                to="/profile"
                onClick={() => setMobileAccountSheetOpen(false)}
                className="flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-ink hover:bg-surface-muted"
              >
                <UserIcon className="h-4 w-4 text-accent-600" />
                <span>Hồ sơ cá nhân</span>
              </Link>
              <Link
                to="/settings"
                onClick={() => setMobileAccountSheetOpen(false)}
                className="flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-ink hover:bg-surface-muted"
              >
                <Settings className="h-4 w-4 text-ink-secondary" />
                <span>Cài đặt</span>
              </Link>
              {isModOrAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setMobileAccountSheetOpen(false)}
                  className="flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 font-medium text-ink hover:bg-surface-muted"
                >
                  <ShieldCheck className="h-4 w-4 text-accent-600" />
                  <span>Quản trị</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left font-medium text-status-danger hover:bg-status-danger/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <SeasonalEffects />

      {zenMode && (
        <div className="no-print fixed right-4 top-3 z-[80]">
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="btn-secondary rounded-full px-3 py-1.5 text-xs shadow-md"
          >
            Thoát chế độ tập trung
          </button>
        </div>
      )}

      <FeedbackWidget />
      {paletteOpen && (
        <Suspense fallback={null}>
          <LazyCommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </Suspense>
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
          <LazySettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
