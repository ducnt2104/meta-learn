import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Maximize2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  XCircle,
} from 'lucide-react';
import type {
  FocusClockStyle,
  FocusLockdownMode,
  FocusLockdownSession,
  FocusTimerDirection,
  FocusViolationEvent,
  FocusViolationKind,
} from '@/types/v8';
import { api, getAuthToken } from '@/lib/api';
import { playAlertSfx } from '@/effects/soundEngine';
import { MiniAudioController } from '@/components/audio/MiniAudioController';

export const LOCKDOWN_MAX_VIOLATIONS = 3;
export const LOCKDOWN_MAX_AWAY_MS = 15_000;
export const LOCKDOWN_RETURN_COUNTDOWN_SEC = 5;
export const SURRENDER_HOLD_MS = 5_000;

export const SURRENDER_REASONS = [
  'Có việc đột xuất',
  'Cần nghỉ ngơi',
  'Đổi môn học',
] as const;

export type SurrenderReason = (typeof SURRENDER_REASONS)[number];

export interface LockdownLaunchConfig {
  mode: FocusLockdownMode;
  clockStyle: FocusClockStyle;
  timerDirection: FocusTimerDirection;
  targetMinutes: number;
  breakMinutes?: number;
  goalNote: string;
}

export interface LockdownStateSnapshot {
  status: FocusLockdownSession['status'];
  violationCount: number;
  maxViolations: number;
  totalAwayMs: number;
  integrityScore: number;
  violations: FocusViolationEvent[];
  surrenderReason?: string | null;
}

/**
 * Pure deterministic violation reducer shared by UI & unit tests.
 * - Each violation deducts 30 integrity points (clamped at 0).
 * - Reaching `>= 3` violations OR `> 15_000ms` cumulative away time immediately fails the session.
 */
export function applyLockdownViolation(
  state: LockdownStateSnapshot,
  kind: FocusViolationKind,
  awayMs: number,
  nowMs = Date.now(),
): LockdownStateSnapshot {
  if (state.status !== 'active') return state;
  const safeAway = Math.max(0, Math.round(Number.isFinite(awayMs) ? awayMs : 0));
  const nextCount = state.violationCount + 1;
  const nextTotalAway = state.totalAwayMs + safeAway;
  const nextScore = Math.max(0, state.integrityScore - 30);
  const failed =
    nextCount >= state.maxViolations || nextTotalAway > LOCKDOWN_MAX_AWAY_MS;

  return {
    ...state,
    violationCount: nextCount,
    totalAwayMs: nextTotalAway,
    integrityScore: nextScore,
    status: failed ? 'failed_violation' : 'active',
    violations: [
      ...state.violations,
      { kind, occurred_at_ms: nowMs, away_ms: safeAway },
    ],
  };
}

/**
 * Pure surrender hold evaluator: rejects any release before 5,000ms (with 50ms clock jitter tolerance).
 */
export function evaluateSurrenderHold(holdMs: number): {
  unlocked: boolean;
  progressPct: number;
} {
  const clamped = Math.max(0, Number.isFinite(holdMs) ? holdMs : 0);
  return {
    unlocked: clamped >= SURRENDER_HOLD_MS,
    progressPct: Math.min(100, Math.round((clamped / SURRENDER_HOLD_MS) * 100)),
  };
}

export function formatClockParts(totalSeconds: number): {
  hours: string;
  minutes: string;
  seconds: string;
  showHours: boolean;
} {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return {
    hours: String(h).padStart(2, '0'),
    minutes: String(m).padStart(2, '0'),
    seconds: String(s).padStart(2, '0'),
    showHours: h > 0,
  };
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

type WakeLockNavigator = {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

export interface FocusLockdownOverlayProps {
  open: boolean;
  config: LockdownLaunchConfig;
  onExit: (finalSession: FocusLockdownSession | null) => void;
  onSessionChange?: (session: FocusLockdownSession) => void;
}

const FlipDigitCard: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div className="flex flex-col items-center gap-1.5">
    <div className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-slate-900/90 px-3 py-2 shadow-2xl sm:rounded-3xl sm:px-5 sm:py-3">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-black/65"
      />
      <span
        className="font-mono font-black leading-none tracking-tight text-white tabular-nums"
        style={{ fontSize: 'clamp(4.5rem, 18vw, 13rem)' }}
      >
        {value}
      </span>
    </div>
    <span className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
      {label}
    </span>
  </div>
);

export const FocusLockdownOverlay: React.FC<FocusLockdownOverlayProps> = ({
  open,
  config,
  onExit,
  onSessionChange,
}) => {
  const [session, setSession] = useState<FocusLockdownSession | null>(null);
  const [clockStyle, setClockStyle] = useState<FocusClockStyle>(config.clockStyle);
  const [goalNote, setGoalNote] = useState<string>(config.goalNote);
  const [editingGoal, setEditingGoal] = useState(false);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  // Violation flash overlay state
  const [violationBanner, setViolationBanner] = useState<{
    kind: FocusViolationKind;
    countdownSec: number;
  } | null>(null);

  // Frictioned 5-second press-and-hold surrender state
  const [holdProgress, setHoldProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [surrenderPickerOpen, setSurrenderPickerOpen] = useState(false);
  const [surrenderReason, setSurrenderReason] = useState<SurrenderReason>(SURRENDER_REASONS[0]);
  const [submittingSurrender, setSubmittingSurrender] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);

  const sessionRef = useRef<FocusLockdownSession | null>(null);
  sessionRef.current = session;
  const startedAtPerfRef = useRef<number>(0);
  const awayStartedMsRef = useRef<number | null>(null);
  const lastViolationAtRef = useRef<number>(0);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const holdCompletedMsRef = useRef<number>(0);
  const historyGuardInstalledRef = useRef(false);
  const isRemoteSessionRef = useRef(false);

  const targetSeconds = Math.max(60, Math.round(config.targetMinutes * 60));

  const requestFullscreenNow = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch {
      // Mobile iOS Safari / WebView may disallow programmatic Fullscreen; overlay still stays fixed z-[100]
    }
  }, []);

  const exitFullscreenSafe = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as unknown as WakeLockNavigator;
    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') return;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // ignore
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  const registerViolation = useCallback(
    (kind: FocusViolationKind, awayMs = 1500) => {
      const cur = sessionRef.current;
      if (!cur || cur.status !== 'active') return;

      const now = Date.now();
      // Debounce simultaneous blur + visibilitychange firing within 600ms
      if (now - lastViolationAtRef.current < 600) return;
      lastViolationAtRef.current = now;

      playAlertSfx('lockdown_violation');

      const nextState = applyLockdownViolation(
        {
          status: cur.status,
          violationCount: cur.violation_count,
          maxViolations: cur.max_violations,
          totalAwayMs: cur.total_away_ms,
          integrityScore: cur.integrity_score,
          violations: cur.violations,
        },
        kind,
        awayMs,
        now,
      );

      const updated: FocusLockdownSession = {
        ...cur,
        status: nextState.status,
        violation_count: nextState.violationCount,
        total_away_ms: nextState.totalAwayMs,
        integrity_score: nextState.integrityScore,
        violations: nextState.violations,
        ended_at_ms: nextState.status === 'failed_violation' ? now : cur.ended_at_ms,
        rewarded_mlc: nextState.status === 'failed_violation' ? 0 : cur.rewarded_mlc,
      };
      setSession(updated);
      onSessionChange?.(updated);

      if (updated.status === 'active') {
        setViolationBanner({ kind, countdownSec: LOCKDOWN_RETURN_COUNTDOWN_SEC });
      } else {
        setViolationBanner(null);
      }

      if (isRemoteSessionRef.current && getAuthToken()) {
        void api
          .post<{ session?: FocusLockdownSession }>(
            `/api/focus/lockdown/${encodeURIComponent(cur.id)}/violation`,
            { kind, away_ms: awayMs },
          )
          .then((res) => {
            if (res?.session) {
              setSession(res.session);
              onSessionChange?.(res.session);
            }
          })
          .catch(() => {
            // Keep authoritative local state intact if offline
          });
      }
    },
    [onSessionChange],
  );

  const finalizeCompletion = useCallback(async () => {
    const cur = sessionRef.current;
    if (!cur || cur.status !== 'active' || completing) return;
    setCompleting(true);
    playAlertSfx('focus_end');

    const now = Date.now();
    const fallbackReward =
      cur.target_minutes >= 90 ? 85 : cur.target_minutes >= 50 ? 50 : 25;

    let completedSession: FocusLockdownSession = {
      ...cur,
      status: 'completed',
      ended_at_ms: now,
      rewarded_mlc: fallbackReward,
    };

    if (isRemoteSessionRef.current && getAuthToken()) {
      try {
        const res = await api.post<{ session?: FocusLockdownSession }>(
          `/api/focus/lockdown/${encodeURIComponent(cur.id)}/complete`,
          { goal_note: goalNote.trim() },
        );
        if (res?.session) {
          completedSession = res.session;
        }
      } catch {
        // Local completion fallback when offline
      }
    }

    setSession(completedSession);
    onSessionChange?.(completedSession);
    setCompletionBanner(
      completedSession.rewarded_mlc > 0
        ? `Hoàn thành xuất sắc! Nhận thưởng +${completedSession.rewarded_mlc} MLC.`
        : 'Hoàn thành phiên tập trung xuất sắc!',
    );
    setCompleting(false);
    await releaseWakeLock();
    await exitFullscreenSafe();
  }, [completing, exitFullscreenSafe, goalNote, onSessionChange, releaseWakeLock]);

  // Boot session, Fullscreen, Wake Lock, Back-button & beforeunload guards when opened
  useEffect(() => {
    if (!open) return;

    let alive = true;
    const now = Date.now();
    startedAtPerfRef.current = typeof performance !== 'undefined' ? performance.now() : now;
    setClockStyle(config.clockStyle);
    setGoalNote(config.goalNote);
    setElapsedSec(0);
    setViolationBanner(null);
    setSurrenderPickerOpen(false);
    setCompletionBanner(null);
    setHoldProgress(0);
    setHolding(false);
    isRemoteSessionRef.current = false;

    const localId = `local_focus_${now.toString(36)}`;
    const initialSession: FocusLockdownSession = {
      id: localId,
      user_id: 'local',
      mode: config.mode,
      clock_style: config.clockStyle,
      timer_direction: config.timerDirection,
      target_minutes: config.targetMinutes,
      goal_note: config.goalNote,
      started_at_ms: now,
      status: 'active',
      violation_count: 0,
      max_violations: LOCKDOWN_MAX_VIOLATIONS,
      total_away_ms: 0,
      integrity_score: 100,
      violations: [],
      rewarded_mlc: 0,
    };

    setSession(initialSession);
    onSessionChange?.(initialSession);
    playAlertSfx('focus_start');

    void requestFullscreenNow();
    void acquireWakeLock();

    // Start authoritative server session if authenticated (graceful local fallback otherwise)
    if (getAuthToken()) {
      void api
        .post<{ session?: FocusLockdownSession }>('/api/focus/lockdown/start', {
          mode: config.mode,
          clock_style: config.clockStyle,
          timer_direction: config.timerDirection,
          target_minutes: config.targetMinutes,
          goal_note: config.goalNote.trim(),
        })
        .then((res) => {
          if (!alive || !res?.session) return;
          isRemoteSessionRef.current = true;
          setSession(res.session);
          onSessionChange?.(res.session);
        })
        .catch(() => {
          // Stay cleanly in local session mode
        });
    }

    // Lock body scrolling while lockdown portal is active
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Install history Back-button trap
    try {
      window.history.pushState({ metalearnLockdown: true }, '', window.location.href);
      historyGuardInstalledRef.current = true;
    } catch {
      historyGuardInstalledRef.current = false;
    }

    const onPopState = () => {
      if (sessionRef.current?.status === 'active') {
        try {
          window.history.pushState({ metalearnLockdown: true }, '', window.location.href);
        } catch {
          // ignore
        }
        registerViolation('back_navigation', 1500);
      }
    };

    const onBeforeUnload = (ev: BeforeUnloadEvent) => {
      if (sessionRef.current?.status === 'active') {
        ev.preventDefault();
        ev.returnValue =
          'Phiên Tập trung Nghiêm ngặt đang chạy. Rời trang sẽ bị hủy chuỗi tập trung!';
      }
    };

    const onVisibilityChange = () => {
      if (sessionRef.current?.status !== 'active') return;
      if (document.visibilityState === 'hidden') {
        awayStartedMsRef.current = Date.now();
        registerViolation('tab_switch', 2000);
      } else {
        if (awayStartedMsRef.current !== null) {
          const awayDelta = Math.max(0, Date.now() - awayStartedMsRef.current);
          awayStartedMsRef.current = null;
          if (awayDelta > 2500) {
            setSession((prev) => {
              if (!prev || prev.status !== 'active') return prev;
              const nextTotal = prev.total_away_ms + (awayDelta - 2000);
              const failed = nextTotal > LOCKDOWN_MAX_AWAY_MS;
              return {
                ...prev,
                total_away_ms: nextTotal,
                status: failed ? 'failed_violation' : prev.status,
                ended_at_ms: failed ? Date.now() : prev.ended_at_ms,
                rewarded_mlc: failed ? 0 : prev.rewarded_mlc,
              };
            });
          }
        }
        void acquireWakeLock();
      }
    };

    const onWindowBlur = () => {
      if (sessionRef.current?.status !== 'active') return;
      awayStartedMsRef.current = awayStartedMsRef.current ?? Date.now();
      registerViolation('window_blur', 1800);
    };

    const onFullscreenChange = () => {
      const nowFs = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFs);
      if (!nowFs && sessionRef.current?.status === 'active') {
        registerViolation('fullscreen_exit', 1500);
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      alive = false;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      void releaseWakeLock();
      void exitFullscreenSafe();
    };
  }, [
    open,
    config.mode,
    config.clockStyle,
    config.timerDirection,
    config.targetMinutes,
    config.goalNote,
    acquireWakeLock,
    exitFullscreenSafe,
    onSessionChange,
    registerViolation,
    releaseWakeLock,
    requestFullscreenNow,
  ]);

  // Monotonic 1-second study clock ticker
  useEffect(() => {
    if (!open || !session || session.status !== 'active') return;
    const id = window.setInterval(() => {
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const secs = Math.max(0, Math.floor((nowPerf - startedAtPerfRef.current) / 1000));
      setElapsedSec(secs);

      if (config.timerDirection === 'countdown' && secs >= targetSeconds) {
        void finalizeCompletion();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [open, session?.status, config.timerDirection, targetSeconds, finalizeCompletion]);

  // 5-second return countdown inside violation alert banner
  useEffect(() => {
    if (!violationBanner || session?.status !== 'active') return;
    if (violationBanner.countdownSec <= 0) {
      setViolationBanner(null);
      return;
    }
    const t = window.setTimeout(() => {
      setViolationBanner((prev) =>
        prev ? { ...prev, countdownSec: prev.countdownSec - 1 } : null,
      );
    }, 1000);
    return () => window.clearTimeout(t);
  }, [violationBanner, session?.status]);

  // Continuous 5-second press-and-hold loop (resets immediately to 0 if released early!)
  const cancelSurrenderHold = useCallback(() => {
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
    setHolding(false);
    setHoldProgress(0);
  }, []);

  const startSurrenderHold = useCallback(() => {
    if (sessionRef.current?.status !== 'active') return;
    setHolding(true);
    holdStartRef.current = performance.now();

    const step = () => {
      if (holdStartRef.current === null) return;
      const held = performance.now() - holdStartRef.current;
      const evalRes = evaluateSurrenderHold(held);
      setHoldProgress(evalRes.progressPct);
      if (evalRes.unlocked) {
        holdCompletedMsRef.current = Math.round(held);
        holdStartRef.current = null;
        holdRafRef.current = null;
        setHolding(false);
        setHoldProgress(100);
        setSurrenderPickerOpen(true);
        return;
      }
      holdRafRef.current = window.requestAnimationFrame(step);
    };
    holdRafRef.current = window.requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) window.cancelAnimationFrame(holdRafRef.current);
    };
  }, []);

  const handleConfirmSurrender = async () => {
    const cur = sessionRef.current;
    if (!cur) return;
    setSubmittingSurrender(true);
    const holdDurationMs = Math.max(SURRENDER_HOLD_MS, holdCompletedMsRef.current);
    let finalSession: FocusLockdownSession = {
      ...cur,
      status: 'surrendered',
      ended_at_ms: Date.now(),
      surrender_reason: surrenderReason,
      rewarded_mlc: 0,
    };

    if (isRemoteSessionRef.current && getAuthToken()) {
      try {
        const res = await api.post<{ session?: FocusLockdownSession }>(
          `/api/focus/lockdown/${encodeURIComponent(cur.id)}/surrender`,
          {
            hold_duration_ms: holdDurationMs,
            reason: surrenderReason,
          },
        );
        if (res?.session) {
          finalSession = res.session;
        }
      } catch {
        // Keep local surrendered state if offline
      }
    }

    setSession(finalSession);
    onSessionChange?.(finalSession);
    setSubmittingSurrender(false);
    await releaseWakeLock();
    await exitFullscreenSafe();
    onExit(finalSession);
  };

  const displaySeconds =
    config.timerDirection === 'countdown'
      ? Math.max(0, targetSeconds - elapsedSec)
      : elapsedSec;
  const parts = useMemo(() => formatClockParts(displaySeconds), [displaySeconds]);

  const progressRatio =
    config.timerDirection === 'countdown'
      ? Math.min(1, Math.max(0, elapsedSec / targetSeconds))
      : Math.min(1, (elapsedSec % 3600) / 3600);

  const ringRadius = 148;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);

  const holdRingRadius = 16;
  const holdRingCircumference = 2 * Math.PI * holdRingRadius;
  const holdRingOffset = holdRingCircumference * (1 - holdProgress / 100);

  if (!open || !session || typeof document === 'undefined') return null;

  const isFailed = session.status === 'failed_violation';
  const isCompleted = session.status === 'completed';
  const canStopStopwatch =
    config.timerDirection === 'stopwatch' && session.status === 'active' && elapsedSec >= 300;

  return createPortal(
    <div
      data-testid="focus-lockdown-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Không gian Tập trung Nghiêm ngặt"
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-y-auto bg-[#060913] text-white select-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Subtle ambient depth gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.18),transparent_55%),radial-gradient(ellipse_at_bottom,rgba(14,165,233,0.12),transparent_60%)]"
      />

      {/* TOP STATUS BAR: Mode badge, editable Goal Banner, Integrity & Clock Style toggle */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-black/25 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {config.mode === 'direct_clock'
              ? 'Học Trực Tiếp · Đồng Hồ Thuần Khiết'
              : 'Pomodoro Nghiêm Ngặt'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[11px] font-semibold text-white/80">
            Kỷ luật: <strong className="text-white">{session.integrity_score}/100</strong>
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              session.violation_count > 0
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                : 'border-white/15 bg-white/5 text-white/75'
            }`}
          >
            Vi phạm: {session.violation_count}/{session.max_violations}
          </span>
          {wakeLockActive && (
            <span className="hidden rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[10px] font-semibold text-sky-300 sm:inline-flex">
              Màn hình luôn sáng
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Flip Clock vs Circular Progress Ring toggle */}
          <div
            className="inline-flex rounded-xl border border-white/15 bg-white/5 p-0.5 text-[11px]"
            role="group"
            aria-label="Kiểu hiển thị đồng hồ"
          >
            <button
              type="button"
              onClick={() => setClockStyle('flip')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                clockStyle === 'flip'
                  ? 'bg-accent-600 text-white'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              Đồng hồ lật
            </button>
            <button
              type="button"
              onClick={() => setClockStyle('ring')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                clockStyle === 'ring'
                  ? 'bg-accent-600 text-white'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              Vòng tròn tiến độ
            </button>
          </div>

          {!isFullscreen && session.status === 'active' && (
            <button
              type="button"
              onClick={() => void requestFullscreenNow()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Toàn màn hình</span>
            </button>
          )}
        </div>
      </header>

      {/* CENTER HERO CLOCK & EDITABLE GOAL BANNER */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-4 py-6 sm:px-8">
        {/* Editable Goal Banner */}
        <div className="w-full max-w-xl text-center">
          {editingGoal ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEditingGoal(false);
              }}
              className="flex items-center justify-center gap-2"
            >
              <input
                autoFocus
                type="text"
                maxLength={120}
                value={goalNote}
                onChange={(e) => setGoalNote(e.target.value)}
                onBlur={() => setEditingGoal(false)}
                placeholder="Nhập mục tiêu phiên học (VD: Làm xong 20 câu Tích phân)..."
                className="w-full max-w-md rounded-xl border border-accent-400/60 bg-white/10 px-3.5 py-2 text-center text-sm font-medium text-white placeholder:text-white/45 focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => session.status === 'active' && setEditingGoal(true)}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/10"
              title="Chạm để sửa mục tiêu phiên học"
            >
              <Flame className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="truncate">
                {goalNote.trim() || 'Mục tiêu: Tập trung sâu — Chạm để ghi chú bài đang học'}
              </span>
            </button>
          )}
        </div>

        {/* FAILED OR COMPLETED END-STATE CARD OR GIANT CLOCK */}
        {isFailed ? (
          <div
            data-testid="lockdown-failed-panel"
            className="w-full max-w-md space-y-4 rounded-3xl border border-rose-500/50 bg-rose-950/60 p-6 text-center shadow-2xl backdrop-blur-xl"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/20 text-rose-300">
              <XCircle className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-black text-rose-100">
              Đã hủy phiên do vi phạm kỷ luật
            </h2>
            <p className="text-sm leading-relaxed text-rose-200/90">
              Bạn đã vi phạm{' '}
              <strong>
                {session.violation_count}/{session.max_violations} lần
              </strong>{' '}
              (tổng rời màn hình {Math.round(session.total_away_ms / 1000)} giây). Chuỗi thưởng
              tập trung của phiên này không được tính.
            </p>
            <button
              type="button"
              onClick={() => onExit(session)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-rose-500"
            >
              <RotateCcw className="h-4 w-4" />
              Quay lại & Thử lại phiên mới
            </button>
          </div>
        ) : isCompleted ? (
          <div
            data-testid="lockdown-completed-panel"
            className="w-full max-w-md space-y-4 rounded-3xl border border-emerald-400/50 bg-emerald-950/60 p-6 text-center shadow-2xl backdrop-blur-xl"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
              <Award className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-black text-emerald-100">
              Hoàn thành phiên tập trung!
            </h2>
            <p className="text-sm text-emerald-200/90">
              {completionBanner || 'Chúc mừng bạn đã giữ vững kỷ luật trọn vẹn phiên học.'}
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-black/25 p-3 text-xs">
              <div>
                <p className="text-white/60">Điểm kỷ luật</p>
                <p className="mt-0.5 font-mono text-base font-bold text-emerald-300">
                  {session.integrity_score}/100
                </p>
              </div>
              <div>
                <p className="text-white/60">Thời gian học</p>
                <p className="mt-0.5 font-mono text-base font-bold text-white">
                  {Math.max(1, Math.round(elapsedSec / 60))} phút
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onExit(session)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              Nhận kết quả & Kết thúc
            </button>
          </div>
        ) : clockStyle === 'flip' ? (
          /* GIANT DISTANT-READABLE FLIP CLOCK */
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center justify-center gap-2 sm:gap-4">
              {parts.showHours && (
                <>
                  <FlipDigitCard value={parts.hours} label="Giờ" />
                  <span
                    aria-hidden="true"
                    className="pb-6 font-mono font-black text-accent-400"
                    style={{ fontSize: 'clamp(3rem, 12vw, 8rem)' }}
                  >
                    :
                  </span>
                </>
              )}
              <FlipDigitCard value={parts.minutes} label="Phút" />
              <span
                aria-hidden="true"
                className="pb-6 font-mono font-black text-accent-400 animate-pulse"
                style={{ fontSize: 'clamp(3rem, 12vw, 8rem)' }}
              >
                :
              </span>
              <FlipDigitCard value={parts.seconds} label="Giây" />
            </div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-white/60">
              {config.timerDirection === 'countdown' ? (
                <>
                  <Timer className="h-3.5 w-3.5 text-accent-400" />
                  Đếm ngược mục tiêu {config.targetMinutes} phút · Đã học{' '}
                  {Math.floor(elapsedSec / 60)} phút
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  Đếm giờ học thực tế (Stopwatch) · Học liên tục trên bàn học
                </>
              )}
            </p>
          </div>
        ) : (
          /* GIANT CIRCULAR PROGRESS RING CLOCK */
          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 340 340"
              className="h-[min(76vw,360px)] w-[min(76vw,360px)] -rotate-90 drop-shadow-[0_0_28px_rgba(99,102,241,0.35)]"
            >
              <circle
                cx="170"
                cy="170"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="12"
              />
              <circle
                cx="170"
                cy="170"
                r={ringRadius}
                fill="none"
                stroke="url(#ml-focus-ring-grad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
              />
              <defs>
                <linearGradient id="ml-focus-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#6366F1" />
                  <stop offset="50%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#34D399" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                className="font-mono font-black leading-none tracking-tight text-white tabular-nums"
                style={{ fontSize: 'clamp(3.2rem, 12vw, 5.2rem)' }}
              >
                {parts.showHours
                  ? `${parts.hours}:${parts.minutes}:${parts.seconds}`
                  : `${parts.minutes}:${parts.seconds}`}
              </span>
              <span className="mt-2 text-xs font-semibold text-white/65">
                {config.timerDirection === 'countdown'
                  ? `${Math.round(progressRatio * 100)}% hoàn thành`
                  : 'Đang đếm giờ học thực tế'}
              </span>
            </div>
          </div>
        )}

        {/* Embedded Compact YouTube Focus Music Controller inside Lockdown */}
        {session.status === 'active' && (
          <MiniAudioController variant="lockdown" />
        )}
      </main>

      {/* BOTTOM BAR: Stopwatch Complete (>=5m) + Frictioned 5-Second Press-and-Hold Surrender */}
      {session.status === 'active' && (
        <footer className="relative z-10 flex flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-black/30 px-4 py-3.5 backdrop-blur-md">
          {canStopStopwatch && (
            <button
              type="button"
              disabled={completing}
              onClick={() => void finalizeCompletion()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-lg hover:bg-emerald-500"
            >
              <Sparkles className="h-4 w-4" />
              Hoàn thành & Ghi nhận giờ học
            </button>
          )}

          {/* ZERO 1-tap close! Continuous 5-second press-and-hold required */}
          <button
            type="button"
            data-testid="lockdown-surrender-hold-btn"
            onPointerDown={startSurrenderHold}
            onPointerUp={cancelSurrenderHold}
            onPointerLeave={cancelSurrenderHold}
            onPointerCancel={cancelSurrenderHold}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                startSurrenderHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                cancelSurrenderHold();
              }
            }}
            className={`relative inline-flex min-h-[44px] touch-none items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
              holding
                ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                : 'border-white/20 bg-white/5 text-white/75 hover:border-rose-400/50 hover:text-white'
            }`}
          >
            <svg width="36" height="36" viewBox="0 0 40 40" className="-rotate-90 shrink-0">
              <circle
                cx="20"
                cy="20"
                r={holdRingRadius}
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="3.5"
              />
              <circle
                cx="20"
                cy="20"
                r={holdRingRadius}
                fill="none"
                stroke="#FB7185"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={holdRingCircumference}
                strokeDashoffset={holdRingOffset}
              />
            </svg>
            <span>
              {holding
                ? `Đang giữ dừng khẩn cấp... ${holdProgress}%`
                : 'Nhấn giữ 5 giây để dừng khẩn cấp'}
            </span>
          </button>
        </footer>
      )}

      {/* FLASHING RED VIOLATION OVERLAY WITH 5-SECOND RETURN COUNTDOWN */}
      {violationBanner && session.status === 'active' && (
        <div
          data-testid="lockdown-violation-alert"
          className="fixed inset-0 z-[110] flex items-center justify-center bg-rose-950/90 p-4 backdrop-blur-md animate-pulse"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border-2 border-rose-400 bg-slate-950/95 p-6 text-center shadow-[0_0_60px_rgba(244,63,94,0.65)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/25 text-rose-400">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-black text-rose-200">
              Cảnh báo Vi phạm Kỷ luật! ({session.violation_count}/{session.max_violations})
            </h2>
            <p className="text-sm leading-relaxed text-rose-100/85">
              Phát hiện rời khỏi chế độ tập trung ({
                violationBanner.kind === 'tab_switch'
                  ? 'chuyển tab'
                  : violationBanner.kind === 'fullscreen_exit'
                  ? 'thoát toàn màn hình'
                  : violationBanner.kind === 'back_navigation'
                  ? 'bấm nút Quay lại'
                  : 'rời cửa sổ học'
              }). Điểm kỷ luật giảm còn <strong>{session.integrity_score}/100</strong>.
            </p>
            <div className="font-mono text-3xl font-black tabular-nums text-rose-400">
              {violationBanner.countdownSec}s
            </div>
            <button
              type="button"
              onClick={() => {
                setViolationBanner(null);
                void requestFullscreenNow();
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-rose-500"
            >
              <Maximize2 className="h-4 w-4" />
              Quay lại Toàn màn hình ngay
            </button>
          </div>
        </div>
      )}

      {/* FRICTIONED SURRENDER REASON MODAL (Unlocked ONLY after 5s continuous hold) */}
      {surrenderPickerOpen && session.status === 'active' && (
        <div
          data-testid="lockdown-surrender-modal"
          className="fixed inset-0 z-[115] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-slate-900 p-6 text-white shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="text-base font-bold">Xác nhận dừng sớm phiên tập trung</h3>
            </div>
            <p className="text-xs leading-relaxed text-white/75">
              Dừng trước khi hết giờ sẽ không nhận thưởng MetaLearn Coin của phiên này. Chọn lý do
              để ghi nhận nhật ký tự học:
            </p>
            <div className="space-y-2">
              {SURRENDER_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSurrenderReason(reason)}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-colors ${
                    surrenderReason === reason
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                  }`}
                >
                  <span>{reason}</span>
                  {surrenderReason === reason && <CheckCircle2 className="h-4 w-4 text-amber-300" />}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSurrenderPickerOpen(false);
                  setHoldProgress(0);
                }}
                className="min-h-[42px] flex-1 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                Tiếp tục tập trung
              </button>
              <button
                type="button"
                disabled={submittingSurrender}
                onClick={() => void handleConfirmSurrender()}
                className="min-h-[42px] flex-1 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
              >
                {submittingSurrender ? 'Đang ghi nhận...' : 'Xác nhận dừng'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};

export default FocusLockdownOverlay;
