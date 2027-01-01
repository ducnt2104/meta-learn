import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getPublicSystemStatus, setMaintenanceMode } from '@/lib/api';
import { fetchAppBootstrap } from '@/lib/bootstrap';
import { formatDateTime } from '@/lib/format';
import { realtimeWs } from '@/lib/ws';
import { isAdminRole, type MaintenanceStatusState } from '@/types';

const SCOPE_LABELS: Record<string, string> = {
  all: 'Toàn hệ thống',
  global: 'Toàn hệ thống',
  exams: 'Phòng thi trực tuyến',
  shop: 'Cửa hàng vật phẩm',
  community: 'Cộng đồng & Nhóm học',
};

const RECHECK_INTERVAL_SEC = 15;

function formatRemainingCountdown(targetIso?: string | null, nowMs = Date.now()): string | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return null;
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

function normalizeMaintenancePayload(raw: Record<string, unknown>): MaintenanceStatusState {
  const nested =
    typeof raw.maintenance === 'object' && raw.maintenance !== null
      ? (raw.maintenance as Record<string, unknown>)
      : raw;
  const enabled = Boolean(
    nested.enabled ?? raw.maintenance_mode ?? raw.enabled ?? false
  );
  const reason =
    (typeof nested.reason === 'string' && nested.reason.trim()) ||
    (typeof nested.message === 'string' && nested.message.trim()) ||
    (typeof raw.maintenance_message === 'string' && raw.maintenance_message.trim()) ||
    '';
  return {
    enabled,
    scope: typeof nested.scope === 'string' ? nested.scope : typeof raw.scope === 'string' ? raw.scope : 'global',
    reason,
    message: reason,
    estimated_end_at:
      typeof nested.estimated_end_at === 'string'
        ? nested.estimated_end_at
        : typeof raw.estimated_end_at === 'string'
        ? raw.estimated_end_at
        : null,
    allow_active_exam_grace_minutes:
      typeof nested.allow_active_exam_grace_minutes === 'number'
        ? nested.allow_active_exam_grace_minutes
        : typeof raw.allow_active_exam_grace_minutes === 'number'
        ? raw.allow_active_exam_grace_minutes
        : 10,
  };
}

export const MaintenanceGate: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const { pathname } = useLocation();

  const [state, setState] = useState<MaintenanceStatusState>({
    enabled: false,
    scope: 'global',
    reason: '',
    estimated_end_at: null,
    allow_active_exam_grace_minutes: 10,
  });
  const [countdownWarning, setCountdownWarning] = useState<{
    minutes: number;
    reason: string;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [disablingAdmin, setDisablingAdmin] = useState(false);
  const [secondsToRecheck, setSecondsToRecheck] = useState(RECHECK_INTERVAL_SEC);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const mountedRef = useRef(true);

  const checkStatus = useCallback(async (manual = false) => {
    if (manual) setChecking(true);
    try {
      const res = await getPublicSystemStatus();
      if (!mountedRef.current) return;
      const next = normalizeMaintenancePayload(res as unknown as Record<string, unknown>);
      setState(next);
      setSecondsToRecheck(RECHECK_INTERVAL_SEC);
      if (manual && !next.enabled) {
        toast.success('Hệ thống đã hoạt động trở lại bình thường!');
      }
    } catch {
      // Keep current state when offline
    } finally {
      if (manual && mountedRef.current) setChecking(false);
    }
  }, [toast]);

  // Initial bootstrap + status check + WS + custom 503 event + SSE `/api/system/events`
  useEffect(() => {
    mountedRef.current = true;

    void fetchAppBootstrap()
      .then((boot) => {
        if (!mountedRef.current) return;
        if (boot) {
          setState(normalizeMaintenancePayload(boot as unknown as Record<string, unknown>));
          return;
        }
        return getPublicSystemStatus().then((res) => {
          if (!mountedRef.current) return;
          setState(normalizeMaintenancePayload(res as unknown as Record<string, unknown>));
        });
      })
      .catch((err) => {
        console.warn('[MaintenanceGate] Failed to check maintenance status:', err);
      });

    // 1. Intercept 503 SYSTEM_MAINTENANCE custom events from api.ts
    const onApiMaintenance = (ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || !mountedRef.current) return;
      setState(normalizeMaintenancePayload(detail));
    };
    window.addEventListener('metalearn:maintenance', onApiMaintenance);

    // 2. Listen to WebSocket broadcasts
    const unsubMaintWs = realtimeWs.on<Record<string, unknown>>('system:maintenance', (p) => {
      if (!p || !mountedRef.current) return;
      setState(normalizeMaintenancePayload(p));
    });
    const unsubMaintChangedWs = realtimeWs.on<Record<string, unknown>>(
      'system:maintenance_changed',
      (p) => {
        if (!p || !mountedRef.current) return;
        setState(normalizeMaintenancePayload(p));
      }
    );
    const unsubCountdownWs = realtimeWs.on<{
      minutes?: number;
      minutes_remaining?: number;
      reason?: string;
      message?: string;
    }>('system:maintenance_countdown', (p) => {
      if (!mountedRef.current) return;
      const mins =
        typeof p?.minutes_remaining === 'number'
          ? p.minutes_remaining
          : typeof p?.minutes === 'number'
          ? p.minutes
          : 5;
      const msg =
        p?.reason ||
        p?.message ||
        `Hệ thống sẽ bảo trì sau ${mins} phút. Thí sinh đang làm bài vui lòng nộp bài sớm!`;
      setCountdownWarning({ minutes: mins, reason: msg });
      toast.warning(msg);
    });

    // 3. Connect SSE `/api/system/events` with resilient exponential backoff reconnect
    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let backoffMs = 3000;

    const handleSseMaintenance = (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (!mountedRef.current) return;
        if (parsed.type === 'system:maintenance_countdown' || parsed.event === 'maintenance_countdown') {
          const mins = typeof parsed.minutes === 'number' ? parsed.minutes : 5;
          const msg =
            (typeof parsed.reason === 'string' && parsed.reason) ||
            (typeof parsed.message === 'string' && parsed.message) ||
            `Hệ thống sẽ bảo trì sau ${mins} phút. Học sinh vui lòng lưu và nộp bài thi đang làm!`;
          setCountdownWarning({ minutes: mins, reason: msg });
          toast.warning(msg);
          return;
        }
        if (
          parsed.enabled !== undefined ||
          parsed.maintenance_mode !== undefined ||
          parsed.maintenance !== undefined
        ) {
          setState(normalizeMaintenancePayload(parsed));
        }
      } catch {
        // ignore keepalive comments / malformed frames
      }
    };

    const connectSse = () => {
      if (!mountedRef.current || typeof EventSource === 'undefined') return;
      try {
        es = new EventSource('/api/system/events');
        es.onopen = () => {
          backoffMs = 3000;
        };
        es.onmessage = (ev) => handleSseMaintenance(ev.data);
        es.addEventListener('system:maintenance_changed', (ev) =>
          handleSseMaintenance((ev as MessageEvent).data)
        );
        es.addEventListener('system:maintenance', (ev) =>
          handleSseMaintenance((ev as MessageEvent).data)
        );
        es.addEventListener('maintenance', (ev) =>
          handleSseMaintenance((ev as MessageEvent).data)
        );
        es.addEventListener('system:maintenance_countdown', (ev) => {
          try {
            const parsed = JSON.parse((ev as MessageEvent).data) as {
              minutes?: number;
              minutes_remaining?: number;
              reason?: string;
              message?: string;
            };
            const mins =
              typeof parsed.minutes_remaining === 'number'
                ? parsed.minutes_remaining
                : typeof parsed.minutes === 'number'
                ? parsed.minutes
                : 5;
            const msg =
              parsed.reason ||
              parsed.message ||
              `Hệ thống sẽ bảo trì sau ${mins} phút. Học sinh vui lòng nộp bài thi đang làm!`;
            if (mountedRef.current) {
              setCountdownWarning({ minutes: mins, reason: msg });
              toast.warning(msg);
            }
          } catch {
            // ignore
          }
        });
        es.onerror = () => {
          try {
            es?.close();
          } catch {
            // ignore
          }
          es = null;
          if (!mountedRef.current) return;
          reconnectTimer = window.setTimeout(() => {
            backoffMs = Math.min(30_000, backoffMs * 2);
            connectSse();
          }, backoffMs);
        };
      } catch {
        // EventSource unavailable in environment
      }
    };

    connectSse();

    return () => {
      mountedRef.current = false;
      window.removeEventListener('metalearn:maintenance', onApiMaintenance);
      unsubMaintWs();
      unsubMaintChangedWs();
      unsubCountdownWs();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      try {
        es?.close();
      } catch {
        // ignore
      }
    };
  }, [toast]);

  // 1-second tick for countdown & 15s auto re-check while locked
  useEffect(() => {
    if (!state.enabled) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setSecondsToRecheck((prev) => {
        if (prev <= 1) {
          void checkStatus(false);
          return RECHECK_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.enabled, checkStatus]);

  const handleDisableMaintenance = async () => {
    setDisablingAdmin(true);
    try {
      await setMaintenanceMode({
        enabled: false,
        scope: 'all',
        reason: '',
      });
      setState((prev) => ({ ...prev, enabled: false }));
      setCountdownWarning(null);
      toast.success('Đã tắt chế độ bảo trì — toàn bộ người dùng có thể truy cập lại.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tắt chế độ bảo trì lúc này.');
    } finally {
      setDisablingAdmin(false);
    }
  };

  const userIsAdmin = isAdminRole(user?.role);
  const isLoginRoute = pathname === '/login';

  // Non-blocking 5-minute pre-maintenance countdown warning banner
  const warningBanner = countdownWarning && !state.enabled && (
    <div
      role="alert"
      className="no-print fixed inset-x-3 top-3 z-[190] mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-amber-400 bg-amber-50/95 px-4 py-3 text-xs text-amber-950 shadow-2xl backdrop-blur-md dark:border-amber-600 dark:bg-amber-950/95 dark:text-amber-100"
    >
      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          Cảnh báo bảo trì sau {countdownWarning.minutes} phút
        </p>
        <p className="mt-0.5 text-[11px] opacity-90">{countdownWarning.reason}</p>
      </div>
      <button
        type="button"
        onClick={() => setCountdownWarning(null)}
        className="rounded-lg p-1.5 opacity-75 hover:bg-black/10 hover:opacity-100"
        aria-label="Ẩn cảnh báo bảo trì"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  if (!state.enabled) {
    return warningBanner || null;
  }

  // Admin / Super Admin bypass: sleek compact top pill + 1-click disable button
  if (userIsAdmin) {
    return (
      <div
        role="status"
        className="no-print fixed left-1/2 top-2.5 z-[195] flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-rose-400/70 bg-rose-950/95 px-4 py-1.5 text-xs font-semibold text-rose-100 shadow-2xl backdrop-blur-md"
      >
        <ShieldCheck className="h-4 w-4 shrink-0 text-rose-400" />
        <span className="whitespace-nowrap">
          Hệ thống đang ở Chế độ Bảo trì — Chỉ Quản trị viên có quyền truy cập
        </span>
        <button
          type="button"
          disabled={disablingAdmin}
          onClick={() => void handleDisableMaintenance()}
          className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-emerald-600 disabled:opacity-60"
        >
          {disablingAdmin && <Loader2 className="h-3 w-3 animate-spin" />}
          Tắt bảo trì
        </button>
      </div>
    );
  }

  // Allow Admin Login on /login while showing subtle notice
  if (isLoginRoute) {
    return (
      <div
        role="status"
        className="no-print fixed inset-x-3 top-3 z-[195] mx-auto flex max-w-lg items-center justify-center gap-2 rounded-xl border border-amber-400/70 bg-amber-50/95 px-4 py-2 text-xs font-medium text-amber-900 shadow-lg dark:border-amber-700 dark:bg-amber-950/95 dark:text-amber-100"
      >
        <Wrench className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Hệ thống đang bảo trì. Vui lòng đăng nhập bằng tài khoản Quản trị viên để vận hành.
        </span>
      </div>
    );
  }

  // Hard Maintenance Lock Screen for Guest / Student / Teacher / Moderator
  const countdownText = formatRemainingCountdown(state.estimated_end_at, nowMs);
  const scopeLabel = SCOPE_LABELS[state.scope || 'global'] || 'Toàn hệ thống';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Hệ thống đang bảo trì nâng cấp"
      className="fixed inset-0 z-[200] flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-8 text-ink"
    >
      <div className="w-full max-w-lg space-y-6 rounded-3xl border border-line bg-surface p-6 text-center shadow-2xl sm:p-8">
        <div className="flex flex-col items-center gap-3">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/20 via-rose-500/15 to-indigo-500/20 ring-1 ring-amber-400/40">
            <BrandLogo className="h-9 w-9" />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-white shadow">
              <Wrench className="h-3.5 w-3.5" />
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/10 px-3 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Chế độ Bảo trì · {scopeLabel}
          </span>

          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Hệ thống đang bảo trì nâng cấp
          </h1>

          <p className="text-sm leading-relaxed text-ink-secondary">
            {state.reason ||
              'Đội ngũ kỹ thuật MetaLearn AI đang nâng cấp máy chủ để mang lại tốc độ mượt mà hơn. Toàn bộ dữ liệu học tập và điểm số của bạn đều được bảo toàn an toàn.'}
          </p>
        </div>

        {/* Live Countdown Timer */}
        {countdownText && (
          <div className="rounded-2xl border border-line bg-surface-muted/50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Dự kiến hoàn tất sau
            </p>
            <p className="mt-1 flex items-center justify-center gap-2 font-mono text-3xl font-extrabold tabular-nums text-accent-600">
              <Clock className="h-6 w-6" />
              {countdownText}
            </p>
            {state.estimated_end_at && (
              <p className="mt-1 text-[11px] text-ink-muted">
                Dự kiến mở lại lúc {formatDateTime(state.estimated_end_at)}
              </p>
            )}
          </div>
        )}

        {/* Auto 15s Re-Check Pill & Manual Refresh */}
        <div className="flex flex-col items-center gap-3 pt-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-muted/60 px-3.5 py-1.5 text-xs font-medium text-ink-secondary">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            <span>Tự động kiểm tra lại sau {secondsToRecheck} giây</span>
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={() => void checkStatus(true)}
            className="btn-accent min-h-[42px] px-6 text-xs font-bold"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Đang kiểm tra...' : 'Kiểm tra lại ngay'}
          </button>
        </div>

        {/* Subtle Admin Portal Footer */}
        <div className="border-t border-line pt-4">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-accent-600"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Cổng Quản trị viên
          </Link>
        </div>
      </div>
    </div>
  );
};

export default MaintenanceGate;
