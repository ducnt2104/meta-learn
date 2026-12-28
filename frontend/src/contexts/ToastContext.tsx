import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { createId } from '@/lib/id';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastOptions {
  /** Optional stable deduplication ID; active toasts with the same ID are refreshed in place. */
  id?: string;
  action?: ToastAction;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  dedupKey: string;
  message: string;
  variant: ToastVariant;
  action?: ToastAction;
  batchCount?: number;
}

interface ToastContextValue {
  toast: {
    success: (message: string, options?: ToastOptions) => void;
    error: (message: string, options?: ToastOptions) => void;
    warning: (message: string, options?: ToastOptions) => void;
    info: (message: string, options?: ToastOptions) => void;
  };
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_CONCURRENT_TOASTS = 2;
const UNLOCK_BATCH_WINDOW_MS = 2_000;
const SWIPE_DISMISS_PX = 42;

/**
 * Normalizes noisy/repeated messages (e.g., different MLC shortfall numbers or timeouts)
 * to a single smart deduplication key so users NEVER see 4-5 stacked warning boxes.
 */
function resolveSmartDedupKey(variant: ToastVariant, message: string, explicitId?: string): string {
  if (explicitId) return `id:${explicitId}`;
  const lower = message.toLowerCase();
  if (lower.includes('bạn cần thêm') && (lower.includes('mlc') || lower.includes('mld'))) {
    return 'smart:insufficient_funds';
  }
  if (lower.includes('quá thời gian phản hồi')) {
    return 'smart:server_timeout';
  }
  if (lower.includes('đã khôi phục phiên làm bài trước đó')) {
    return 'smart:exam_restore';
  }
  if (lower.includes('lỗi thao tác cơ sở dữ liệu')) {
    return 'smart:db_error';
  }
  if (lower.startsWith('đã trang bị ')) {
    return 'smart:item_equipped';
  }
  return `${variant}:${message}`;
}

function isUnlockSuccessMessage(variant: ToastVariant, message: string): boolean {
  if (variant !== 'success') return false;
  return /^đã mở khóa\b/i.test(message.trim());
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const unlockBatchRef = useRef<{ count: number; lastAtMs: number; toastId: string | null }>({
    count: 0,
    lastAtMs: 0,
    toastId: null,
  });
  const swipeStartRef = useRef<Map<string, { x: number; moved: boolean }>>(new Map());
  const [dragOffsets, setDragOffsets] = useState<Record<string, number>>({});

  const clearTimer = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
  }, []);

  const remove = useCallback(
    (id: string) => {
      clearTimer(id);
      if (unlockBatchRef.current.toastId === id) {
        unlockBatchRef.current = { count: 0, lastAtMs: 0, toastId: null };
      }
      setDragOffsets((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setItems((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, delayMs: number) => {
      clearTimer(id);
      timersRef.current.set(
        id,
        setTimeout(() => remove(id), delayMs)
      );
    },
    [clearTimer, remove]
  );

  const push = useCallback(
    (variant: ToastVariant, message: string, options?: ToastOptions) => {
      const normalizedMsg = message.trim();
      if (!normalizedMsg) return;

      const defaultDelay = variant === 'error' || variant === 'warning' ? 4000 : 2500;
      const delay = options?.durationMs ?? defaultDelay;
      const nowMs = Date.now();

      // Smart 2-second batching for consecutive item unlocks ("Đã mở khóa X vật phẩm mới [Xem kho]")
      if (isUnlockSuccessMessage(variant, normalizedMsg)) {
        const batch = unlockBatchRef.current;
        const withinWindow = nowMs - batch.lastAtMs <= UNLOCK_BATCH_WINDOW_MS && batch.count >= 1;
        const nextCount = withinWindow ? batch.count + 1 : 1;
        const batchToastId = withinWindow && batch.toastId ? batch.toastId : 'toast_unlock_batch';
        unlockBatchRef.current = { count: nextCount, lastAtMs: nowMs, toastId: batchToastId };

        const batchMsg =
          nextCount > 1 ? `Đã mở khóa ${nextCount} vật phẩm mới` : normalizedMsg;
        const batchAction: ToastAction | undefined =
          nextCount > 1
            ? {
                label: 'Xem kho',
                onClick: () => {
                  if (typeof window !== 'undefined') {
                    window.location.assign('/shop?tab=inventory');
                  }
                },
              }
            : options?.action;

        setItems((prev) => {
          const existingIdx = prev.findIndex((i) => i.dedupKey === 'smart:unlock_batch');
          scheduleDismiss(batchToastId, Math.max(delay, 3200));
          const nextItem: ToastItem = {
            id: batchToastId,
            dedupKey: 'smart:unlock_batch',
            message: batchMsg,
            variant: 'success',
            action: batchAction,
            batchCount: nextCount,
          };
          if (existingIdx >= 0) {
            const copy = [...prev];
            copy[existingIdx] = nextItem;
            return copy;
          }
          // Enforce MAX 2 concurrent toasts (evict oldest)
          const trimmed = prev.slice(-(MAX_CONCURRENT_TOASTS - 1));
          for (const evicted of prev.slice(0, Math.max(0, prev.length - (MAX_CONCURRENT_TOASTS - 1)))) {
            clearTimer(evicted.id);
          }
          return [...trimmed, nextItem];
        });
        return;
      }

      const dedupKey = resolveSmartDedupKey(variant, normalizedMsg, options?.id);
      const stableId = options?.id ? `toast_${options.id}` : createId('toast');

      setItems((prev) => {
        const matchIdx = prev.findIndex((item) => item.dedupKey === dedupKey);
        if (matchIdx >= 0) {
          const existing = prev[matchIdx];
          scheduleDismiss(existing.id, delay);
          const updated: ToastItem = {
            ...existing,
            message: normalizedMsg,
            variant,
            action: options?.action ?? existing.action,
          };
          const next = [...prev];
          next[matchIdx] = updated;
          return next;
        }

        // Enforce MAX 2 concurrent toasts (newest evicts oldest)
        const overflowCount = Math.max(0, prev.length - (MAX_CONCURRENT_TOASTS - 1));
        if (overflowCount > 0) {
          for (const evicted of prev.slice(0, overflowCount)) {
            clearTimer(evicted.id);
          }
        }
        const kept = prev.slice(overflowCount);
        scheduleDismiss(stableId, delay);
        return [
          ...kept,
          { id: stableId, dedupKey, message: normalizedMsg, variant, action: options?.action },
        ];
      });
    },
    [clearTimer, scheduleDismiss]
  );

  // Referentially stable `toast` object & context value
  const toast = useMemo(
    () => ({
      success: (m: string, o?: ToastOptions) => push('success', m, o),
      error: (m: string, o?: ToastOptions) => push('error', m, o),
      warning: (m: string, o?: ToastOptions) => push('warning', m, o),
      info: (m: string, o?: ToastOptions) => push('info', m, o),
    }),
    [push]
  );

  const contextValue = useMemo<ToastContextValue>(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {/* Non-blocking Toast Stack (z-toast 70): bottom-right on desktop, safe bottom pill on mobile — NEVER covers sticky filter/search bar */}
      <div
        aria-live="polite"
        style={{ zIndex: 'var(--z-toast, 70)' }}
        className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] left-1/2 flex w-[calc(100vw-24px)] max-w-sm -translate-x-1/2 flex-col items-center gap-2 md:bottom-5 md:left-auto md:right-5 md:w-auto md:max-w-md md:translate-x-0 md:items-end"
      >
        {items.map((item) => {
          const Icon =
            item.variant === 'success'
              ? CheckCircle2
              : item.variant === 'error'
              ? XCircle
              : item.variant === 'warning'
              ? AlertTriangle
              : Info;
          const pillTone =
            item.variant === 'success'
              ? 'border-emerald-500/40 bg-surface text-ink'
              : item.variant === 'error'
              ? 'border-rose-500/45 bg-surface text-ink'
              : item.variant === 'warning'
              ? 'border-amber-500/45 bg-surface text-ink'
              : 'border-accent-500/40 bg-surface text-ink';
          const iconCls =
            item.variant === 'success'
              ? 'text-emerald-600 dark:text-emerald-400'
              : item.variant === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : item.variant === 'warning'
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-accent-600 dark:text-accent-400';

          const dx = dragOffsets[item.id] ?? 0;

          return (
            <div
              key={item.id}
              role="status"
              style={
                dx !== 0
                  ? { transform: `translate3d(${dx}px, 0, 0)`, opacity: Math.max(0.25, 1 - Math.abs(dx) / 140) }
                  : undefined
              }
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                swipeStartRef.current.set(item.id, { x: e.clientX, moved: false });
              }}
              onPointerMove={(e) => {
                const start = swipeStartRef.current.get(item.id);
                if (!start) return;
                const deltaX = e.clientX - start.x;
                if (Math.abs(deltaX) > 6) start.moved = true;
                if (start.moved) {
                  setDragOffsets((prev) => ({ ...prev, [item.id]: deltaX }));
                }
              }}
              onPointerUp={(e) => {
                const start = swipeStartRef.current.get(item.id);
                swipeStartRef.current.delete(item.id);
                if (!start) return;
                const deltaX = e.clientX - start.x;
                if (Math.abs(deltaX) >= SWIPE_DISMISS_PX || !start.moved) {
                  remove(item.id);
                } else {
                  setDragOffsets((prev) => {
                    const next = { ...prev };
                    delete next[item.id];
                    return next;
                  });
                }
              }}
              onPointerCancel={() => {
                swipeStartRef.current.delete(item.id);
                setDragOffsets((prev) => {
                  const next = { ...prev };
                  delete next[item.id];
                  return next;
                });
              }}
              className={`pointer-events-auto flex w-fit max-w-full cursor-pointer select-none items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium shadow-md animate-fade-in ${pillTone}`}
              title="Chạm hoặc vuốt ngang để đóng"
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${iconCls}`} />
              <span className="min-w-0 truncate">{item.message}</span>
              {item.action && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    item.action?.onClick();
                    remove(item.id);
                  }}
                  className="shrink-0 rounded-full bg-accent-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-accent-700"
                >
                  {item.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  remove(item.id);
                }}
                className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
                aria-label="Đóng thông báo"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue['toast'] {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx.toast;
}
