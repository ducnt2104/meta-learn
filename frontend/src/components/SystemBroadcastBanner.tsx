import React, { useEffect, useState } from 'react';
import { AlertTriangle, Megaphone, Sparkles, X } from 'lucide-react';
import { getPublicSystemStatus } from '@/lib/api';
import { fetchAppBootstrap } from '@/lib/bootstrap';
import { realtimeWs } from '@/lib/ws';
import type { SystemBroadcastItem } from '@/types';

const DISMISSED_BROADCASTS_KEY = 'metalearn_dismissed_broadcasts_v1';

function readDismissedBroadcastIds(): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(DISMISSED_BROADCASTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch (err) {
    console.warn('[SystemBroadcastBanner] Could not read dismissed broadcasts:', err);
    return new Set();
  }
}

function writeDismissedBroadcastIds(ids: Set<string>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(DISMISSED_BROADCASTS_KEY, JSON.stringify([...ids].slice(-50)));
  } catch (err) {
    console.warn('[SystemBroadcastBanner] Could not persist dismissed broadcasts:', err);
  }
}

export const SystemBroadcastBanner: React.FC = () => {
  const [broadcasts, setBroadcasts] = useState<SystemBroadcastItem[]>([]);
  const [maintenance, setMaintenance] = useState<{ enabled: boolean; message: string }>({
    enabled: false,
    message: '',
  });
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => readDismissedBroadcastIds());

  const handleDismiss = (id: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeDismissedBroadcastIds(next);
      return next;
    });
  };

  useEffect(() => {
    let alive = true;
    void fetchAppBootstrap()
      .then((boot) => {
        if (!alive) return;
        if (boot) {
          setMaintenance({
            enabled: Boolean(boot.maintenance_mode),
            message: boot.maintenance_message || '',
          });
          setBroadcasts(Array.isArray(boot.broadcasts) ? boot.broadcasts : []);
          return;
        }
        return getPublicSystemStatus().then((res) => {
          if (!alive) return;
          setMaintenance({
            enabled: Boolean(res.maintenance_mode),
            message: res.maintenance_message || '',
          });
          setBroadcasts(Array.isArray(res.broadcasts) ? res.broadcasts : []);
        });
      })
      .catch(() => {});

    const unsubBc = realtimeWs.on<{ broadcast?: SystemBroadcastItem }>('system:broadcast', (p) => {
      if (p?.broadcast) {
        setBroadcasts((prev) => [p.broadcast!, ...prev.filter((b) => b.id !== p.broadcast!.id)]);
      }
    });
    const unsubMaint = realtimeWs.on<{ maintenance_mode?: boolean; message?: string }>(
      'system:maintenance',
      (p) => {
        setMaintenance({
          enabled: Boolean(p?.maintenance_mode),
          message: p?.message || '',
        });
      }
    );
    return () => {
      alive = false;
      unsubBc();
      unsubMaint();
    };
  }, []);

  const visibleBroadcasts = broadcasts.filter((b) => b.is_active && !dismissedIds.has(b.id));
  if (visibleBroadcasts.length === 0) return null;

  return (
    <div className="space-y-1.5 px-3 pt-2 sm:px-6">
      {visibleBroadcasts.slice(0, 1).map((b) => {
        const tone =
          b.level === 'maintenance'
            ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200'
            : b.level === 'event'
            ? 'border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-200'
            : 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200';
        const Icon =
          b.level === 'maintenance'
            ? AlertTriangle
            : b.level === 'event'
            ? Sparkles
            : Megaphone;
        return (
          <div
            key={b.id}
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs ${tone}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="font-bold">{b.title}: </span>
              <span>{b.message}</span>
            </div>
            <button
              type="button"
              onClick={() => handleDismiss(b.id)}
              className="rounded p-1 opacity-70 hover:opacity-100"
              aria-label="Ẩn thông báo"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
