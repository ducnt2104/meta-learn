import { Link } from 'react-router-dom';
import { Compass, GraduationCap, MessageCircle } from 'lucide-react';
import { useNotifications } from '@/contexts/NotificationContext';
import { prefetchRoute } from '@/lib/routePrefetch';

export type CommunityTabId =
  | 'spaces'
  | 'discover'
  | 'messages'
  // Legacy tab aliases preserved for deep-link & component compatibility
  | 'groups'
  | 'classes'
  | 'chat'
  | 'requests'
  | 'inbox'
  | 'friends'
  | 'weekly';

export type CommunityTopGroup = 'spaces' | 'discover' | 'messages';

export function resolveCommunityTopGroup(tab: CommunityTabId): CommunityTopGroup {
  if (tab === 'discover') return 'discover';
  if (
    tab === 'messages' ||
    tab === 'chat' ||
    tab === 'requests' ||
    tab === 'inbox' ||
    tab === 'friends' ||
    tab === 'weekly'
  ) {
    return 'messages';
  }
  return 'spaces';
}

export function CommunityNavTabs({
  activeTab,
  onSelectTab,
  unreadMailCount = 0,
}: {
  activeTab: CommunityTabId;
  onSelectTab?: (tab: CommunityTabId) => void;
  unreadMailCount?: number;
}) {
  const { pendingCommunityRequestCount } = useNotifications();
  const topActive = resolveCommunityTopGroup(activeTab);
  const messageBadge = pendingCommunityRequestCount + Math.max(0, unreadMailCount);

  const tabs: Array<{
    id: CommunityTopGroup;
    targetTab: CommunityTabId;
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'spaces',
      targetTab: 'classes',
      label: 'Lớp học & Nhóm',
      to: '/community?tab=classes',
      icon: GraduationCap,
    },
    {
      id: 'discover',
      targetTab: 'discover',
      label: 'Khám phá',
      to: '/community?tab=discover',
      icon: Compass,
    },
    {
      id: 'messages',
      targetTab: 'chat',
      label: 'Hòm thư & Tin nhắn',
      to: '/community?tab=chat',
      icon: MessageCircle,
      badge: messageBadge,
    },
  ];

  return (
    <nav
      aria-label="Điều hướng Cộng đồng"
      className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold scrollbar-none sm:flex-wrap"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = topActive === t.id;
        const cls = `inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 transition-colors ${
          active
            ? 'bg-accent-600 text-white shadow-sm'
            : 'text-ink-secondary hover:bg-surface hover:text-ink'
        }`;

        const inner = (
          <>
            <Icon className="h-4 w-4 shrink-0" />
            <span>{t.label}</span>
            {typeof t.badge === 'number' && t.badge > 0 && (
              <span
                className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  active ? 'bg-white text-rose-600' : 'bg-rose-600 text-white'
                }`}
              >
                {t.badge > 99 ? '99+' : t.badge}
              </span>
            )}
          </>
        );

        if (onSelectTab) {
          return (
            <button
              key={t.id}
              type="button"
              onPointerEnter={() => prefetchRoute(t.to)}
              onTouchStart={() => prefetchRoute(t.to)}
              onClick={() => onSelectTab(t.targetTab)}
              className={cls}
            >
              {inner}
            </button>
          );
        }

        return (
          <Link
            key={t.id}
            to={t.to}
            onPointerEnter={() => prefetchRoute(t.to)}
            onTouchStart={() => prefetchRoute(t.to)}
            className={cls}
          >
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}
