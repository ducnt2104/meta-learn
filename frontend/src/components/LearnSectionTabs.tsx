import { Link, useLocation } from 'react-router-dom';
import { BookOpenCheck, Box, Compass, Presentation, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchRoute } from '@/lib/routePrefetch';
import { isTeacherOrAboveRole } from '@/types';

interface LearnSectionTabsProps {
  rightSlot?: React.ReactNode;
}

/**
 * Clean horizontally-scrollable 1-row section switcher for the Learning workspace:
 * - Góc Học Tập (Lộ trình & Bài học GDPT 2018) (`/learn`)
 * - Thư viện Mô phỏng 2D/3D (`/library`)
 * - Trợ lý Học thích ứng (`/learn?mode=adaptive`)
 * - Studio Bài giảng (`/lessons/studio`)
 * - Sổ tay câu sai (`/mistakes`)
 */
export function LearnSectionTabs({ rightSlot }: LearnSectionTabsProps) {
  const { pathname, search } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const isTeacher = isTeacherOrAboveRole(user?.role);
  const isAdaptiveTab =
    pathname === '/learn' && new URLSearchParams(search).get('mode') === 'adaptive';

  const tabs: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: string;
    hidden?: boolean;
  }> = [
    {
      to: '/learn',
      label: 'Góc Học Tập',
      icon: Compass,
      active:
        (pathname === '/learn' && !isAdaptiveTab) ||
        pathname.startsWith('/learn/lesson/'),
    },
    {
      to: '/library',
      label: 'Mô phỏng 2D/3D',
      icon: Box,
      active: pathname === '/library' || pathname.startsWith('/library/'),
    },
    {
      to: '/learn?mode=adaptive',
      label: 'Trợ lý Lộ trình',
      icon: Sparkles,
      active:
        isAdaptiveTab ||
        (pathname.startsWith('/learn/') && !pathname.startsWith('/learn/lesson/')),
    },
    {
      to: '/lessons/studio',
      label: 'Studio Bài giảng',
      icon: Presentation,
      active: pathname === '/lessons/studio' || pathname.startsWith('/lessons/studio/'),
      badge: isTeacher ? 'Giáo viên' : undefined,
      hidden: !isAuthenticated,
    },
    {
      to: '/mistakes',
      label: 'Sổ tay câu sai',
      icon: BookOpenCheck,
      active: pathname === '/mistakes' || pathname.startsWith('/mistakes/'),
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
      <div className="relative max-w-full flex-1">
        <nav
          aria-label="Điều hướng khu vực Học tập"
          className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold sm:flex-wrap"
        >
          {tabs
            .filter((t) => !t.hidden)
            .map((t) => {
              const Icon = t.icon;
              return (
                <Link
                  key={t.to}
                  to={t.to}
                  onPointerEnter={() => prefetchRoute(t.to.split('?')[0])}
                  onTouchStart={() => prefetchRoute(t.to.split('?')[0])}
                  onFocus={() => prefetchRoute(t.to.split('?')[0])}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-colors md:min-h-[38px] ${
                    t.active
                      ? 'bg-accent-600 text-white shadow-sm'
                      : 'text-ink-secondary hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t.label}</span>
                  {t.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        t.active
                          ? 'bg-white/20 text-white'
                          : 'bg-accent-500/15 text-accent-700 dark:text-accent-300'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </Link>
              );
            })}
        </nav>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1.5 right-1.5 w-6 rounded-r-xl bg-gradient-to-l from-surface-muted to-transparent sm:hidden"
        />
      </div>
      {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
    </div>
  );
}
