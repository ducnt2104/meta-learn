import { Link, useLocation } from 'react-router-dom';
import { BookOpenCheck, Box, Presentation, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchRoute } from '@/lib/routePrefetch';
import { isTeacherOrAboveRole } from '@/types';

interface LearnSectionTabsProps {
  rightSlot?: React.ReactNode;
}

/**
 * Unified 1-row horizontal section switcher for the Learning workspace:
 * - Học thích ứng AI (`/learn`)
 * - Mô phỏng 2D/3D (`/library`)
 * - Studio Bài giảng (`/lessons/studio`) — authenticated users (highlighted for Teachers/Admins)
 * - Sổ tay câu sai (`/mistakes`) — single consolidated home for wrong-question review
 */
export function LearnSectionTabs({ rightSlot }: LearnSectionTabsProps) {
  const { pathname } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const isTeacher = isTeacherOrAboveRole(user?.role);

  const tabs: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    match: (p: string) => boolean;
    badge?: string;
    hidden?: boolean;
  }> = [
    {
      to: '/learn',
      label: 'Học thích ứng AI',
      icon: Sparkles,
      match: (p) => p === '/learn' || p.startsWith('/learn/'),
    },
    {
      to: '/library',
      label: 'Mô phỏng 2D/3D',
      icon: Box,
      match: (p) => p === '/library' || p.startsWith('/library/'),
    },
    {
      to: '/lessons/studio',
      label: 'Studio Bài giảng',
      icon: Presentation,
      match: (p) => p === '/lessons/studio' || p.startsWith('/lessons/studio/'),
      badge: isTeacher ? 'Giáo viên' : undefined,
      hidden: !isAuthenticated,
    },
    {
      to: '/mistakes',
      label: 'Sổ tay câu sai',
      icon: BookOpenCheck,
      match: (p) => p === '/mistakes' || p.startsWith('/mistakes/'),
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
      <nav
        aria-label="Điều hướng khu vực Học tập"
        className="flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold scrollbar-none sm:flex-wrap"
      >
        {tabs
          .filter((t) => !t.hidden)
          .map((t) => {
            const Icon = t.icon;
            const active = t.match(pathname);
            return (
              <Link
                key={t.to}
                to={t.to}
                onPointerEnter={() => prefetchRoute(t.to)}
                onTouchStart={() => prefetchRoute(t.to)}
                onFocus={() => prefetchRoute(t.to)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-colors ${
                  active
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{t.label}</span>
                {t.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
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
      {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
    </div>
  );
}
