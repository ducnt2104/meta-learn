import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen,
  BookOpenCheck,
  Box,
  Layers,
  Lightbulb,
  Presentation,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchRoute } from '@/lib/routePrefetch';
import { isTeacherOrAboveRole } from '@/types';

interface LearnSectionTabsProps {
  rightSlot?: React.ReactNode;
}

/**
 * Unified 4-Mode Learning Workspace switcher + quick shortcuts to Virtual Labs & Lesson Studio:
 *   1. Lý thuyết & Tương tác (`/learn`)
 *   2. Ví dụ & Giải nhanh (`/learn?tab=examples`)
 *   3. Luyện tập & Ghi nhớ (`/learn?tab=practice`, also honors legacy `/learn?mode=adaptive`)
 *   4. Sổ tay Lỗi sai (`/learn?tab=mistakes`, also highlights on `/mistakes`)
 * Plus compact direct links to Mô phỏng 2D/3D (`/library`) & Studio Bài giảng (`/lessons/studio`).
 */
export function LearnSectionTabs({ rightSlot }: LearnSectionTabsProps) {
  const { pathname, search } = useLocation();
  const { isAuthenticated, user } = useAuth();
  const isTeacher = isTeacherOrAboveRole(user?.role);

  const params = new URLSearchParams(search);
  const tabParam = params.get('tab');
  const modeParam = params.get('mode');

  const isExamplesMode = pathname === '/learn' && tabParam === 'examples';
  const isPracticeMode =
    (pathname === '/learn' &&
      (tabParam === 'practice' || tabParam === 'adaptive' || modeParam === 'adaptive')) ||
    (pathname.startsWith('/learn/') && !pathname.startsWith('/learn/lesson/'));
  const isMistakesMode =
    (pathname === '/learn' && tabParam === 'mistakes') ||
    pathname === '/mistakes' ||
    pathname.startsWith('/mistakes/');
  const isTheoryMode =
    (pathname === '/learn' && !isExamplesMode && !isPracticeMode && !isMistakesMode) ||
    pathname.startsWith('/learn/lesson/');

  const modeTabs: Array<{
    to: string;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
  }> = [
    {
      to: '/learn',
      label: 'Lý thuyết & Tương tác',
      shortLabel: 'Lý thuyết',
      icon: BookOpen,
      active: isTheoryMode,
    },
    {
      to: '/learn?tab=examples',
      label: 'Ví dụ & Giải nhanh',
      shortLabel: 'Ví dụ mẫu',
      icon: Lightbulb,
      active: isExamplesMode,
    },
    {
      to: '/learn?tab=practice',
      label: 'Luyện tập & Ghi nhớ',
      shortLabel: 'Luyện tập',
      icon: Layers,
      active: isPracticeMode,
    },
    {
      to: '/learn?tab=mistakes',
      label: 'Sổ tay Lỗi sai',
      shortLabel: 'Lỗi sai',
      icon: BookOpenCheck,
      active: isMistakesMode,
    },
  ];

  const utilityLinks: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: string;
    hidden?: boolean;
  }> = [
    {
      to: '/library',
      label: 'Mô phỏng 2D/3D',
      icon: Box,
      active: pathname === '/library' || pathname.startsWith('/library/'),
    },
    {
      to: '/lessons/studio',
      label: 'Studio Bài giảng',
      icon: Presentation,
      active: pathname === '/lessons/studio' || pathname.startsWith('/lessons/studio/'),
      badge: isTeacher ? 'Giáo viên' : undefined,
      hidden: !isAuthenticated,
    },
  ];

  return (
    <div className="flex min-w-0 max-w-full flex-col gap-2.5 border-b border-line pb-3 md:flex-row md:items-center md:justify-between">
      {/* Primary 4 Learning Modes — dedicated full-width horizontal scroll rail on mobile so labels NEVER squash */}
      <div className="relative w-full min-w-0 max-w-full md:w-auto md:flex-1">
        <nav
          aria-label="4 chế độ học tập"
          className="no-scrollbar flex w-full max-w-full flex-nowrap items-center gap-1 overflow-x-auto whitespace-nowrap snap-x snap-mandatory rounded-2xl border border-line bg-surface-muted/60 p-1 text-xs font-semibold md:w-fit md:flex-wrap"
        >
          {modeTabs.map((t) => {
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                onPointerEnter={() => prefetchRoute(t.to.split('?')[0])}
                onTouchStart={() => prefetchRoute(t.to.split('?')[0])}
                onFocus={() => prefetchRoute(t.to.split('?')[0])}
                className={`inline-flex min-h-[44px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 transition-colors md:min-h-[36px] ${
                  t.active
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 right-1 w-6 rounded-r-xl bg-gradient-to-l from-surface-muted to-transparent md:hidden"
        />
      </div>

      {/* Compact Secondary Learning Tools (cleanly below primary mode rail on mobile, right-aligned on desktop) */}
      <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 md:w-auto md:shrink-0">
        {utilityLinks
          .filter((item) => !item.hidden)
          .map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onPointerEnter={() => prefetchRoute(item.to)}
                onTouchStart={() => prefetchRoute(item.to)}
                onFocus={() => prefetchRoute(item.to)}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors md:min-h-[36px] ${
                  item.active
                    ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      item.active
                        ? 'bg-white/20 text-white'
                        : 'bg-accent-500/15 text-accent-700 dark:text-accent-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        {rightSlot}
      </div>
    </div>
  );
}
