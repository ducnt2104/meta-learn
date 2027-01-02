import React, { Suspense, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Home,
  ImagePlus,
  Infinity as InfinityIcon,
  Lightbulb,
  Loader2,
  Lock,
  Maximize2,
  PenTool,
  RotateCw,
  Save,
  Send,
  ShieldAlert,
  Sigma,
  Sparkles,
  Trash2,
  Trophy,
  WifiOff,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { MathText } from '@/components/MathText';
import { MarkdownRichBlock } from '@/components/MarkdownRichBlock';
import { RichQuestionContent } from '@/components/RichQuestionContent';
import { QuestionMediaBlocksRenderer } from '@/components/exams/QuestionMediaBlocksRenderer';
import { A50AnswerSheet, isQuestionAnswered } from '@/components/A50AnswerSheet';
import { A50ShortAnswerInput } from '@/components/A50ShortAnswerInput';
import { LeaderboardPanel } from '@/components/LeaderboardPanel';
import {
  PreExamThemePicker,
  buildInitialExamPresentation,
  type ActiveExamPresentation,
} from '@/components/exams/PreExamThemePicker';
import { DiagnosticGapReportCard } from '@/components/exams/DiagnosticGapReportCard';
import { PostExamSectionAnalytics } from '@/components/exams/PostExamSectionAnalytics';
import { AiWrongExplainStreamPanel } from '@/components/exams/AiWrongExplainStreamPanel';
import { formatBountyPrizeSummary, optionIndexToLetter } from '@/lib/apiV6ExamAi';
import { EmptyState, LoadingSpinner } from '@/components/EmptyState';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useAuth } from '@/contexts/AuthContext';
import { awardMetaLearnCoin, useEconomy } from '@/contexts/EconomyContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { playSfx } from '@/effects/soundEngine';
import {
  api,
  ApiError,
  buildExamGuestHeaders,
  buildProctorWsUrl,
  createRemedialExamFromSubmission,
  explainQuestion,
  explainQuestionStream,
  getSocraticHint,
  loadGuestExamToken,
  saveGuestExamToken,
  syncSubmissionMistakes,
} from '@/lib/api';
import { primeExamPrefetchCache, readExamFromInstantCache } from '@/lib/examPrefetch';
import {
  shouldIgnoreExamShortcut,
  shouldRequireExamLogin,
  shouldShowRequiredClassField,
} from '@/lib/examShortcuts';
import {
  appendPendingCheatLogToSession,
  deleteExamDraft,
  deleteExamSessionSnapshot,
  getQuestionFlags,
  loadExamDraft,
  loadExamSessionSnapshot,
  saveExamDraft,
  saveExamSessionSnapshot,
  saveLocalSubmission,
  setQuestionFlag,
} from '@/lib/indexedDb';
import { createId } from '@/lib/id';
import { enqueueOfflineSubmission } from '@/lib/offlineQueue';
import { flushExamSessionOutbox } from '@/lib/outboxSync';
import { realtimeWs } from '@/lib/ws';
import { formatDurationSeconds, formatScore, optionLetter } from '@/lib/format';
import { compileExamThemeTokensWasm, examMonotonicTimerSyncWasm } from '@/lib/wasm';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';
import type {
  AntiCheatConfigV8,
  ExamPassageGroup,
  ExamSectionDef,
  ExamSessionSnapshot,
  ExamStartResponse,
  ExplainQuestionPayload,
  PendingCheatLogEvent,
  PublicExamResponse,
  Question,
  ReadingPassage,
  SubmissionDetail,
  SubmissionResult,
} from '@/types';
import type { AttemptAnswerState, ExamSection, TrueFalseSubItem } from '@/types/v2';
import { formatCenti, SECTION_LABELS } from '@/types/v2';

const LazyFormulaPad = React.lazy(() => import('@/components/MathLiveInput'));
const LazyScratchpad = React.lazy(() => import('@/components/ScratchpadCanvas'));

type RoomPhase = 'lobby' | 'taking' | 'submitted';
type ReviewFilter = 'all' | 'wrong' | 'correct';

interface PracticeFeedback {
  is_correct: boolean;
  awarded_points_centi: number;
  max_points_centi: number;
  hint?: string;
  explanation?: string;
}

interface SocraticState {
  hints: Array<{ step: number; text: string }>;
  loading: boolean;
  hasNext: boolean;
}

const EMPTY_ANSWERS: AttemptAnswerState = {
  mcq: {},
  tf: {},
  short: {},
  essayText: {},
  essayMedia: {},
};

const CONFETTI_PIECES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  x: (i % 2 === 0 ? 1 : -1) * (24 + ((i * 37) % 160)),
  y: -(55 + ((i * 29) % 110)),
  rotate: ((i * 73) % 360) - 180,
  color: ['#10b981', '#4f46e5', '#f59e0b', '#0ea5e9', '#ec4899'][i % 5],
  delay: (i % 6) * 0.04,
}));

/**
 * Sanitizes an exam route code parameter by safely URI-decoding, stripping any leaked
 * query strings (e.g. `?fbclid=...`), fragments (`#...`), slashes, and surrounding whitespace.
 */
export function sanitizeExamShareCode(raw: string): string {
  const input = String(raw || '');
  let decoded = input;
  try {
    decoded = decodeURIComponent(input);
  } catch {
    decoded = input;
  }
  const withoutQuery = decoded.split(/[?#]/)[0] || '';
  return withoutQuery.replace(/^\/+|\/+$/g, '').trim();
}

function buildAnswerPayload(state: AttemptAnswerState, questions: Question[]) {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(
        getWasmSync().exam_build_answer_payload_json(JSON.stringify(state), JSON.stringify(questions))
      ) as Array<{
        question_id: string;
        selected_index: number | null;
        tf_answers?: Record<string, boolean>;
        short_answer?: string;
        essay_text?: string;
        essay_media_ids?: string[];
      }>;
    } catch {
      // fall through to JS fallback
    }
  }
  return questions.map((q) => ({
    question_id: q.id,
    selected_index: typeof state.mcq[q.id] === 'number' ? state.mcq[q.id] : null,
    tf_answers: state.tf[q.id],
    short_answer: state.short[q.id],
    essay_text: state.essayText[q.id],
    essay_media_ids: (state.essayMedia[q.id] || []).map((m) => m.id),
  }));
}

function isUnlimitedExam(durationMinutes?: number | null, expiresAtMs?: number | null): boolean {
  if (durationMinutes === 0) return true;
  if (expiresAtMs === null || expiresAtMs === undefined || expiresAtMs <= 0) return true;
  return false;
}

function canViewFullReview(result: SubmissionResult): boolean {
  if (isWasmMainReady()) {
    try {
      return getWasmSync().exam_can_view_full_review_wasm(JSON.stringify(result));
    } catch {
      // fall through
    }
  }
  const access = String(result.review_access || '').toUpperCase();
  return access === 'FULL' || access === 'FULL_REVIEW' || access === 'IMMEDIATE';
}

function extractSseDelta(raw: string): { chunk: string; full?: string; done?: boolean } {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(getWasmSync().exam_extract_sse_delta_json(raw || '')) as {
        chunk: string;
        full?: string;
        done?: boolean;
      };
    } catch {
      // fall through
    }
  }
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '[DONE]') return { chunk: '', done: trimmed === '[DONE]' };
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof obj.delta === 'string') return { chunk: obj.delta };
    if (typeof obj.chunk === 'string') return { chunk: obj.chunk };
    if (typeof obj.explanation_markdown === 'string') return { chunk: '', full: obj.explanation_markdown };
    if (typeof obj.explanation === 'string') return { chunk: '', full: obj.explanation };
    return { chunk: '' };
  } catch {
    return { chunk: trimmed };
  }
}

interface ExamTimerAnchor {
  serverNowMs: number;
  expiresAtMs: number;
  perfAnchorMs: number;
}

interface ExamTimerDisplayProps {
  isUnlimitedTime: boolean;
  startedAtClientMs: number;
  expiresAtClientMs: number | null;
  timerAnchor: ExamTimerAnchor | null;
  initialRemainingSec: number;
  initialElapsedSec: number;
  remainingSecRef: React.MutableRefObject<number>;
  elapsedSecRef: React.MutableRefObject<number>;
  onHeartbeat: (patch: { remaining_sec?: number; elapsed_sec?: number }) => void;
  onExpire: () => void;
}

/**
 * Isolated leaf timer component so 1Hz/2Hz monotonic countdown ticks NEVER re-render
 * the parent ExamRoomPage or its question tree. Only fires parent callbacks once per
 * 15-second heartbeat bucket and once upon expiration.
 */
const ExamTimerDisplay = memo(function ExamTimerDisplay({
  isUnlimitedTime,
  startedAtClientMs,
  expiresAtClientMs,
  timerAnchor,
  initialRemainingSec,
  initialElapsedSec,
  remainingSecRef,
  elapsedSecRef,
  onHeartbeat,
  onExpire,
}: ExamTimerDisplayProps) {
  const [displaySec, setDisplaySec] = useState<number>(
    isUnlimitedTime ? initialElapsedSec : initialRemainingSec
  );
  const expiredFiredRef = useRef(false);
  const fiveMinWarnedRef = useRef(initialRemainingSec <= 300);

  useEffect(() => {
    setDisplaySec(isUnlimitedTime ? initialElapsedSec : initialRemainingSec);
    fiveMinWarnedRef.current = initialRemainingSec <= 300;
  }, [isUnlimitedTime, initialElapsedSec, initialRemainingSec, expiresAtClientMs]);

  useEffect(() => {
    const HEARTBEAT_INTERVAL_SEC = 15;
    let lastHeartbeatBucket = -1;

    if (isUnlimitedTime) {
      const tickElapsed = () => {
        const nextElapsed = Math.max(0, Math.floor((Date.now() - startedAtClientMs) / 1000));
        elapsedSecRef.current = nextElapsed;
        setDisplaySec(nextElapsed);
        const bucket = Math.floor(nextElapsed / HEARTBEAT_INTERVAL_SEC);
        if (bucket !== lastHeartbeatBucket) {
          lastHeartbeatBucket = bucket;
          onHeartbeat({ elapsed_sec: nextElapsed });
        }
      };
      tickElapsed();
      const t = window.setInterval(tickElapsed, 1000);
      return () => window.clearInterval(t);
    }

    if (!expiresAtClientMs) return;

    expiredFiredRef.current = false;
    const tick = () => {
      let left: number;
      if (timerAnchor && typeof performance !== 'undefined') {
        const synced = examMonotonicTimerSyncWasm(
          timerAnchor.serverNowMs,
          timerAnchor.expiresAtMs,
          timerAnchor.perfAnchorMs,
          performance.now()
        );
        left = synced.remaining_seconds;
      } else {
        left = Math.max(0, Math.ceil((expiresAtClientMs - Date.now()) / 1000));
      }
      remainingSecRef.current = left;
      setDisplaySec(left);
      if (left <= 300 && left > 0 && !fiveMinWarnedRef.current) {
        fiveMinWarnedRef.current = true;
        playSfx('exam_5min_warning');
      }
      const bucket = Math.floor(left / HEARTBEAT_INTERVAL_SEC);
      if (bucket !== lastHeartbeatBucket) {
        lastHeartbeatBucket = bucket;
        onHeartbeat({ remaining_sec: left });
      }
      if (left <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        onExpire();
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [
    isUnlimitedTime,
    startedAtClientMs,
    expiresAtClientMs,
    timerAnchor,
    remainingSecRef,
    elapsedSecRef,
    onHeartbeat,
    onExpire,
  ]);

  if (isUnlimitedTime) {
    return (
      <div
        className="exam-timer-pill flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-3 py-1.5 text-xs font-semibold text-ink"
        title="Đề thi không giới hạn thời gian"
      >
        <InfinityIcon className="h-4 w-4 text-accent-600 dark:text-accent-400" />
        <span className="hidden sm:inline">Không giới hạn</span>
        <span className="font-mono tabular-nums text-ink-secondary">
          {formatDurationSeconds(displaySec)}
        </span>
      </div>
    );
  }

  const urgent = displaySec <= 120;
  return (
    <div
      className={`exam-timer-pill flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
        urgent
          ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
          : 'border-line bg-surface-muted text-ink'
      }`}
    >
      <Clock className="h-4 w-4" />
      {formatDurationSeconds(displaySec)}
    </div>
  );
});

export function ExamRoomPage() {
  const { shareCode = '' } = useParams<{ shareCode: string }>();
  const navigate = useNavigate();
  const examCode = useMemo(() => sanitizeExamShareCode(shareCode), [shareCode]);
  const encodedCode = encodeURIComponent(examCode);

  // Strip noisy Messenger/social tracking parameters (?fbclid=..., ?utm_*) cleanly without reload
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    try {
      const url = new URL(window.location.href);
      let mutated = false;
      for (const key of Array.from(url.searchParams.keys())) {
        if (/^(fbclid|gclid|igshid|utm_.+)$/i.test(key)) {
          url.searchParams.delete(key);
          mutated = true;
        }
      }
      if (mutated) {
        const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState(window.history.state, '', cleanUrl);
      }
    } catch {
      // ignore history errors
    }
  }, [examCode]);

  const { user, isAuthenticated } = useAuth();
  const { settings } = useTheme();
  const { tier: graphicsTier, spec: graphicsSpec, ultraSmoothMode } = useGraphics();
  const { wallet, syncNow } = useEconomy();
  const toast = useToast();

  const [phase, setPhase] = useState<RoomPhase>('lobby');

  // Broadcast live rich presence (`in_exam` vs `online`) to friends while taking an exam
  useEffect(() => {
    if (!isAuthenticated) return;
    realtimeWs.send({
      type: 'presence:activity',
      activity: phase === 'taking' ? 'in_exam' : 'online',
    });
    return () => {
      realtimeWs.send({ type: 'presence:activity', activity: 'online' });
    };
  }, [isAuthenticated, phase]);
  const [loading, setLoading] = useState(true);
  const [exam, setExam] = useState<PublicExamResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [focusMode, setFocusMode] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ml_exam_focus_mode') === '1';
    } catch {
      return false;
    }
  });
  const [guestInviteDismissed, setGuestInviteDismissed] = useState(false);
  const [visibleQuestionWindow, setVisibleQuestionWindow] = useState<number>(50);
  const localDraftDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [presentation, setPresentation] = useState<ActiveExamPresentation>(() =>
    buildInitialExamPresentation(null, true, wallet.exam_equipped)
  );
  const presentationInitializedRef = useRef(false);

  // Initialize / reconcile presentation when exam metadata or student's equipped loadout loads
  useEffect(() => {
    if (!exam) return;
    if (!presentationInitializedRef.current) {
      presentationInitializedRef.current = true;
      setPresentation(
        buildInitialExamPresentation(
          exam.exam_theme_id,
          exam.allow_student_theme,
          wallet.exam_equipped
        )
      );
      return;
    }
    if (exam.allow_student_theme === false) {
      setPresentation(
        buildInitialExamPresentation(exam.exam_theme_id, false, wallet.exam_equipped)
      );
    }
  }, [exam, wallet.exam_equipped]);

  const activeExamSkin = wallet.exam_equipped?.exam_theme || '';

  const compiledExamTheme = useMemo(
    () =>
      compileExamThemeTokensWasm(
        {
          exam_theme: presentation.themeId,
          answer_effect: presentation.answerFx,
          transition_effect: presentation.transitionFx,
          timer_skin: presentation.timerSkin,
          celebration_effect: presentation.celebrationFx,
        },
        graphicsTier,
        ultraSmoothMode
      ),
    [presentation, graphicsTier, ultraSmoothMode]
  );

  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem('ml_exam_focus_mode', next ? '1' : '0');
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent('metalearn:set-exam-focus', { detail: { active: next } }));
      return next;
    });
  }, []);

  useEffect(() => {
    if (phase === 'taking' && focusMode) {
      window.dispatchEvent(new CustomEvent('metalearn:set-exam-focus', { detail: { active: true } }));
    } else if (phase !== 'taking') {
      window.dispatchEvent(new CustomEvent('metalearn:set-exam-focus', { detail: { active: false } }));
    }
    return () => {
      window.dispatchEvent(new CustomEvent('metalearn:set-exam-focus', { detail: { active: false } }));
    };
  }, [phase, focusMode]);

  // Lobby state
  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [roomToken, setRoomToken] = useState<string | null>(null);
  const [openCountdownSec, setOpenCountdownSec] = useState<number>(0);
  const [starting, setStarting] = useState(false);

  // Active attempt state
  const [attemptId, setAttemptId] = useState('');
  const [attemptSessionToken, setAttemptSessionToken] = useState<string>('');
  const attemptSessionTokenRef = useRef<string>('');
  const [sessionConflictMsg, setSessionConflictMsg] = useState<string | null>(null);
  const [subExamCode, setSubExamCode] = useState<string | null>(null);
  const [sectionOrder, setSectionOrder] = useState<ExamSection[]>([
    'PART_I',
    'PART_II',
    'PART_III',
    'PART_IV',
  ]);
  const [customSections, setCustomSections] = useState<ExamSectionDef[]>([]);
  const [passageGroups, setPassageGroups] = useState<ExamPassageGroup[]>([]);
  const [hideGroupTitles, setHideGroupTitles] = useState(false);
  const [restartNumberingPerPart, setRestartNumberingPerPart] = useState(false);
  const [totalScoreCenti, setTotalScoreCenti] = useState<number | null>(null);
  const [examMode, setExamMode] = useState<'EXAM' | 'PRACTICE'>('EXAM');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [passages, setPassages] = useState<ReadingPassage[]>([]);
  const [answerState, setAnswerState] = useState<AttemptAnswerState>(EMPTY_ANSWERS);
  const [timingsMs, setTimingsMs] = useState<Record<string, number>>({});
  const [tabSwitches, setTabSwitches] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [antiCheatWarning, setAntiCheatWarning] = useState<string | null>(null);
  const [isUnlimitedTime, setIsUnlimitedTime] = useState(false);
  const [expiresAtClientMs, setExpiresAtClientMs] = useState<number | null>(null);
  const [timerConfig, setTimerConfig] = useState<{
    startedAtClientMs: number;
    initialRemainingSec: number;
    initialElapsedSec: number;
    anchor: ExamTimerAnchor | null;
  }>(() => ({
    startedAtClientMs: Date.now(),
    initialRemainingSec: 0,
    initialElapsedSec: 0,
    anchor: null,
  }));
  const remainingSecRef = useRef(0);
  const elapsedSecRef = useRef(0);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const restoredToastAttemptRef = useRef<string | null>(null);
  const lastServerAutosaveAtRef = useRef<number>(0);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [formulaPadOpen, setFormulaPadOpen] = useState<Record<string, boolean>>({});
  const [uploadingEssayImg, setUploadingEssayImg] = useState<string | null>(null);
  const [practiceFeedback, setPracticeFeedback] = useState<Record<string, PracticeFeedback>>({});
  const [socraticHints, setSocraticHints] = useState<Record<string, SocraticState>>({});
  const [flaggedMap, setFlaggedMap] = useState<Record<string, boolean>>({});
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  const autoSubmitRef = useRef(false);
  const startedAtClientRef = useRef<number>(Date.now());
  const timerAnchorRef = useRef<{
    serverNowMs: number;
    expiresAtMs: number;
    perfAnchorMs: number;
  } | null>(null);
  const focusedStartRef = useRef<{ qId: string | null; at: number }>({ qId: null, at: Date.now() });
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const proctorWsRef = useRef<WebSocket | null>(null);
  const latestAnsweredRef = useRef(0);
  const latestViolationsRef = useRef(0);
  const practiceStreakRef = useRef(0);
  const practiceCorrectIdsRef = useRef<Set<string>>(new Set());
  const pendingCheatLogsRef = useRef<PendingCheatLogEvent[]>([]);
  const dirtySyncRef = useRef(false);
  const snapshotRefs = useRef({
    exam: null as PublicExamResponse | null,
    attemptId: '',
    questions: [] as Question[],
    passages: [] as ReadingPassage[],
    studentName: '',
    className: '',
    subExamCode: null as string | null,
    sectionOrder: ['PART_I', 'PART_II', 'PART_III', 'PART_IV'] as ExamSection[],
    hideGroupTitles: false,
    restartNumberingPerPart: false,
    totalScoreCenti: null as number | null,
    examMode: 'EXAM' as 'EXAM' | 'PRACTICE',
    isUnlimitedTime: false,
    expiresAtClientMs: null as number | null,
    answerState: EMPTY_ANSWERS,
    flaggedMap: {} as Record<string, boolean>,
    timingsMs: {} as Record<string, number>,
    tabSwitches: 0,
  });
  snapshotRefs.current = {
    exam,
    attemptId,
    questions,
    passages,
    studentName,
    className,
    subExamCode,
    sectionOrder,
    hideGroupTitles,
    restartNumberingPerPart,
    totalScoreCenti,
    examMode,
    isUnlimitedTime,
    expiresAtClientMs,
    answerState,
    flaggedMap,
    timingsMs,
    tabSwitches,
  };

  const persistSessionSnapshot = useCallback(
    (overrides?: Partial<ExamSessionSnapshot>, opts?: { silent?: boolean }) => {
      const s = snapshotRefs.current;
      const resolvedExam = overrides?.exam_meta ?? s.exam;
      const resolvedAttemptId = overrides?.attempt_id ?? s.attemptId;
      if (!examCode || !resolvedExam || !resolvedAttemptId) return;
      if (overrides?.dirty_sync !== undefined) {
        dirtySyncRef.current = overrides.dirty_sync;
      }
      if (overrides?.pending_cheat_logs !== undefined) {
        pendingCheatLogsRef.current = overrides.pending_cheat_logs;
      }
      const snap: ExamSessionSnapshot = {
        share_code: examCode,
        attempt_id: resolvedAttemptId,
        exam_meta: resolvedExam,
        questions: overrides?.questions ?? s.questions,
        passages: overrides?.passages ?? s.passages,
        student_name: overrides?.student_name ?? s.studentName,
        class_name: overrides?.class_name ?? s.className,
        sub_exam_code: overrides?.sub_exam_code !== undefined ? overrides.sub_exam_code : s.subExamCode,
        section_order: overrides?.section_order ?? s.sectionOrder,
        hide_group_titles: overrides?.hide_group_titles ?? s.hideGroupTitles,
        restart_numbering_per_part:
          overrides?.restart_numbering_per_part ?? s.restartNumberingPerPart,
        total_score_centi:
          overrides?.total_score_centi !== undefined ? overrides.total_score_centi : s.totalScoreCenti,
        exam_mode: overrides?.exam_mode ?? s.examMode,
        is_unlimited_time: overrides?.is_unlimited_time ?? s.isUnlimitedTime,
        started_at_ms: overrides?.started_at_ms ?? startedAtClientRef.current,
        ends_at_ms: overrides?.ends_at_ms !== undefined ? overrides.ends_at_ms : s.expiresAtClientMs,
        remaining_sec: overrides?.remaining_sec ?? remainingSecRef.current,
        elapsed_sec: overrides?.elapsed_sec ?? elapsedSecRef.current,
        answers: overrides?.answers ?? s.answerState,
        question_flags: overrides?.question_flags ?? s.flaggedMap,
        timings_ms: overrides?.timings_ms ?? s.timingsMs,
        tab_switch_count: overrides?.tab_switch_count ?? s.tabSwitches,
        pending_cheat_logs: pendingCheatLogsRef.current,
        dirty_sync: dirtySyncRef.current,
        updated_at_ms: Date.now(),
      };
      void saveExamSessionSnapshot(snap).then(() => {
        if (!opts?.silent) setLastSavedAt(Date.now());
      });
    },
    [examCode]
  );

  const flushExamOutboxAndReconcileRefs = useCallback(async () => {
    const res = await flushExamSessionOutbox(examCode);
    const refreshed = await loadExamSessionSnapshot(examCode);
    pendingCheatLogsRef.current = refreshed?.pending_cheat_logs ?? [];
    dirtySyncRef.current = Boolean(refreshed?.dirty_sync);
    return res;
  }, [examCode]);

  // Track online/offline transitions & auto-flush local exam session outbox on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void flushExamOutboxAndReconcileRefs().then((res) => {
        if (res.syncedSessions > 0 || res.syncedCheatLogs > 0 || res.syncedSubmissions > 0) {
          toast.success('Đã có mạng trở lại — tự động đồng bộ bài làm thành công.');
        }
      });
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushExamOutboxAndReconcileRefs, toast]);

  // Result state
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [submittedTab, setSubmittedTab] = useState<'overview' | 'leaderboard'>('overview');
  const [arenaLeaderboardOpen, setArenaLeaderboardOpen] = useState(false);
  const [creatingRemedial, setCreatingRemedial] = useState(false);
  const [syncedMistakeIndices, setSyncedMistakeIndices] = useState<Record<number, boolean>>({});
  const [syncingAllMistakes, setSyncingAllMistakes] = useState(false);
  const [syncingSingleMistakeIdx, setSyncingSingleMistakeIdx] = useState<number | null>(null);
  const [queuedOfflineMeta, setQueuedOfflineMeta] = useState<{
    origBytes: number;
    compBytes: number;
  } | null>(null);
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [streamingIds, setStreamingIds] = useState<Record<string, boolean>>({});
  const explainAbortRef = useRef<Record<string, AbortController>>({});

  const draftKey = attemptId ? `${examCode}:${attemptId}` : examCode;

  // Cleanup active SSE streams on unmount
  useEffect(() => {
    const controllers = explainAbortRef.current;
    return () => {
      for (const ctrl of Object.values(controllers)) {
        ctrl.abort();
      }
    };
  }, []);

  useEffect(() => {
    if (!examCode) return;
    getQuestionFlags(examCode).then(setFlaggedMap).catch(() => {});
  }, [examCode]);

  useEffect(() => {
    if (user?.full_name && !studentName) {
      setStudentName(user.full_name);
    }
  }, [user, studentName]);

  // Track time spent per focused question
  const flushFocusedTiming = useCallback(() => {
    const cur = focusedStartRef.current;
    if (!cur.qId) return;
    const delta = Math.max(0, Date.now() - cur.at);
    if (delta > 150) {
      const targetId = cur.qId;
      setTimingsMs((prev) => ({
        ...prev,
        [targetId]: (prev[targetId] || 0) + delta,
      }));
    }
    focusedStartRef.current = { qId: cur.qId, at: Date.now() };
  }, []);

  useEffect(() => {
    if (phase !== 'taking' || questions.length === 0) return;
    flushFocusedTiming();
    focusedStartRef.current = { qId: questions[focusedIdx]?.id || null, at: Date.now() };
  }, [phase, focusedIdx, questions, flushFocusedTiming]);

  const notifySessionRestoredOnce = useCallback(
    (resumedAttemptId: string, offlineMode: boolean) => {
      const guardKey = `${examCode}:${resumedAttemptId}:${offlineMode ? 'offline' : 'online'}`;
      if (restoredToastAttemptRef.current === guardKey) return;
      restoredToastAttemptRef.current = guardKey;
      toast.info(
        offlineMode
          ? 'Đang làm bài ngoại tuyến — đã khôi phục đầy đủ bài làm và thời gian còn lại trên máy.'
          : 'Đã khôi phục phiên làm bài trước đó.',
        { id: `exam-session-restored-${resumedAttemptId}` }
      );
    },
    [examCode, toast]
  );

  // Reset restore-toast guard only when navigating to a different exam code
  useEffect(() => {
    restoredToastAttemptRef.current = null;
    setSubmitError(null);
  }, [examCode]);

  // Load exam metadata & bulletproof online/offline attempt resume
  useEffect(() => {
    if (!examCode) return;
    let active = true;

    const restoreFromLocalSnapshot = (snap: ExamSessionSnapshot, offlineMode: boolean) => {
      const now = Date.now();
      const computedRem = snap.is_unlimited_time
        ? 0
        : snap.ends_at_ms
        ? Math.max(0, Math.ceil((snap.ends_at_ms - now) / 1000))
        : Math.max(0, snap.remaining_sec);
      if (!snap.is_unlimited_time && computedRem <= 0) {
        return false;
      }
      setExam(snap.exam_meta);
      setAttemptId(snap.attempt_id);
      sessionStorage.setItem(`ml_active_attempt_${examCode}`, snap.attempt_id);
      setStudentName(snap.student_name || '');
      setClassName(snap.class_name || '');
      setSubExamCode(snap.sub_exam_code || null);
      setSectionOrder(
        snap.section_order && snap.section_order.length > 0
          ? snap.section_order
          : ['PART_I', 'PART_II', 'PART_III', 'PART_IV']
      );
      setHideGroupTitles(Boolean(snap.hide_group_titles));
      setRestartNumberingPerPart(Boolean(snap.restart_numbering_per_part));
      setTotalScoreCenti(snap.total_score_centi ?? null);
      setExamMode(snap.exam_mode || 'EXAM');
      setQuestions(snap.questions || []);
      setPassages(snap.passages || snap.exam_meta?.passages || []);
      setIsUnlimitedTime(snap.is_unlimited_time);
      startedAtClientRef.current = snap.started_at_ms || now;
      if (snap.is_unlimited_time) {
        const initElapsed = Math.max(
          snap.elapsed_sec || 0,
          Math.floor((now - startedAtClientRef.current) / 1000)
        );
        timerAnchorRef.current = null;
        remainingSecRef.current = 0;
        elapsedSecRef.current = initElapsed;
        setExpiresAtClientMs(null);
        setTimerConfig({
          startedAtClientMs: startedAtClientRef.current,
          initialRemainingSec: 0,
          initialElapsedSec: initElapsed,
          anchor: null,
        });
      } else {
        const nextEnd = snap.ends_at_ms || now + computedRem * 1000;
        timerAnchorRef.current = null;
        remainingSecRef.current = computedRem;
        elapsedSecRef.current = 0;
        setExpiresAtClientMs(nextEnd);
        setTimerConfig({
          startedAtClientMs: startedAtClientRef.current,
          initialRemainingSec: computedRem,
          initialElapsedSec: 0,
          anchor: null,
        });
      }
      setAnswerState(snap.answers || EMPTY_ANSWERS);
      setFlaggedMap((prev) => ({ ...prev, ...(snap.question_flags || {}) }));
      setTimingsMs(snap.timings_ms || {});
      setTabSwitches(snap.tab_switch_count || 0);
      pendingCheatLogsRef.current = snap.pending_cheat_logs || [];
      dirtySyncRef.current = Boolean(snap.dirty_sync);
      setLastSavedAt(snap.updated_at_ms || now);
      setPhase('taking');
      notifySessionRestoredOnce(snap.attempt_id, offlineMode);
      return true;
    };

    (async () => {
      setLoading(true);
      setLoadError('');
      setLoadErrorStatus(null);
      const localSnap = await loadExamSessionSnapshot(examCode);

      // Fast path when reloading mid-exam while completely offline
      if (typeof navigator !== 'undefined' && !navigator.onLine && localSnap) {
        if (active && restoreFromLocalSnapshot(localSnap, true)) {
          setLoading(false);
          return;
        }
      }

      const cachedExam = await readExamFromInstantCache(examCode);
      if (active && cachedExam && cachedExam.id) {
        setExam(cachedExam);
        setPassages(cachedExam.passages || []);
        setExamMode(cachedExam.exam_mode || 'EXAM');
        setLoading(false);
      }

      try {
        const res = await api.get<PublicExamResponse>(`/api/public/exams/${encodedCode}`);
        if (!active) return;
        primeExamPrefetchCache(examCode, res);
        setExam(res);
        setPassages(res.passages || []);
        setExamMode(res.exam_mode || 'EXAM');

        const savedAttemptId =
          sessionStorage.getItem(`ml_active_attempt_${examCode}`) || localSnap?.attempt_id || '';
        const savedGuestToken = loadGuestExamToken(examCode) || loadGuestExamToken(res.id);
        if (savedAttemptId) {
          try {
            const resumed = await api.get<
              ExamStartResponse & {
                attempt_session_token?: string;
                sections?: ExamSectionDef[];
                passage_groups?: ExamPassageGroup[];
                draft_answers?: Array<{
                  question_id: string;
                  selected_index?: number | null;
                  tf_answers?: Record<string, boolean>;
                  short_answer?: string;
                  essay_text?: string;
                  essay_media_ids?: string[];
                }>;
                cheat_violation_count?: number;
                draft_updated_at_ms?: number | null;
              }
            >(`/api/attempts/${savedAttemptId}/resume`, {
              headers: buildExamGuestHeaders(savedGuestToken),
            });
            if (!active) return;

            const unlimited = isUnlimitedExam(
              resumed.duration_minutes ?? res.duration_minutes,
              resumed.expires_at_ms
            );
            const deltaMs = unlimited ? 1 : resumed.expires_at_ms - resumed.server_time_ms;

            if (unlimited || deltaMs > 0) {
              setAttemptId(resumed.attempt_id);
              if (resumed.attempt_session_token) {
                setAttemptSessionToken(resumed.attempt_session_token);
                attemptSessionTokenRef.current = resumed.attempt_session_token;
                sessionStorage.setItem(
                  `ml_attempt_session_tok_${examCode}`,
                  resumed.attempt_session_token
                );
              }
              setSessionConflictMsg(null);
              sessionStorage.setItem(`ml_active_attempt_${examCode}`, resumed.attempt_id);
              setSubExamCode(resumed.sub_exam_code || null);
              setSectionOrder(
                resumed.section_order && resumed.section_order.length > 0
                  ? resumed.section_order
                  : ['PART_I', 'PART_II', 'PART_III', 'PART_IV']
              );
              setCustomSections(Array.isArray(resumed.sections) ? resumed.sections : []);
              setPassageGroups(Array.isArray(resumed.passage_groups) ? resumed.passage_groups : []);
              setHideGroupTitles(Boolean(resumed.hide_group_titles));
              setRestartNumberingPerPart(Boolean(resumed.restart_numbering_per_part));
              setTotalScoreCenti(resumed.total_score_centi ?? null);
              setExamMode(resumed.exam_mode || 'EXAM');
              setQuestions(resumed.questions || []);
              setPassages(resumed.passages || res.passages || localSnap?.passages || []);
              setIsUnlimitedTime(unlimited);
              const endsAt = unlimited ? null : Date.now() + deltaMs;
              const remSec = unlimited ? 0 : Math.ceil(deltaMs / 1000);
              if (unlimited) {
                setExpiresAtClientMs(null);
                const initElapsed = Math.max(
                  0,
                  Math.floor(((resumed.server_time_ms || Date.now()) - (resumed.started_at_ms || Date.now())) / 1000)
                );
                startedAtClientRef.current = Date.now() - initElapsed * 1000;
                timerAnchorRef.current = null;
                remainingSecRef.current = 0;
                elapsedSecRef.current = initElapsed;
                setTimerConfig({
                  startedAtClientMs: startedAtClientRef.current,
                  initialRemainingSec: 0,
                  initialElapsedSec: initElapsed,
                  anchor: null,
                });
              } else {
                const sNow = resumed.server_time_ms || Date.now();
                const anchor: ExamTimerAnchor = {
                  serverNowMs: sNow,
                  expiresAtMs: resumed.expires_at_ms,
                  perfAnchorMs: typeof performance !== 'undefined' ? performance.now() : 0,
                };
                timerAnchorRef.current = anchor;
                remainingSecRef.current = remSec;
                elapsedSecRef.current = 0;
                setExpiresAtClientMs(endsAt);
                setTimerConfig({
                  startedAtClientMs: startedAtClientRef.current,
                  initialRemainingSec: remSec,
                  initialElapsedSec: 0,
                  anchor,
                });
              }
              setTabSwitches(
                Math.max(resumed.cheat_violation_count || 0, localSnap?.tab_switch_count || 0)
              );

              const restored: AttemptAnswerState = {
                mcq: {},
                tf: {},
                short: {},
                essayText: {},
                essayMedia: {},
              };
              for (const d of resumed.draft_answers || []) {
                if (typeof d.selected_index === 'number') restored.mcq[d.question_id] = d.selected_index;
                if (d.tf_answers) restored.tf[d.question_id] = d.tf_answers;
                if (d.short_answer) restored.short[d.question_id] = d.short_answer;
                if (d.essay_text) restored.essayText[d.question_id] = d.essay_text;
                if (d.essay_media_ids?.length) {
                  restored.essayMedia[d.question_id] = d.essay_media_ids.map((id) => ({
                    id,
                    url: `/api/media/${id}`,
                  }));
                }
              }
              const resumedDraftAt = resumed.draft_updated_at_ms ?? 0;
              if (localSnap && localSnap.attempt_id === resumed.attempt_id && localSnap.updated_at_ms > resumedDraftAt) {
                restored.mcq = { ...restored.mcq, ...(localSnap.answers?.mcq || {}) };
                restored.tf = { ...restored.tf, ...(localSnap.answers?.tf || {}) };
                restored.short = { ...restored.short, ...(localSnap.answers?.short || {}) };
                restored.essayText = { ...restored.essayText, ...(localSnap.answers?.essayText || {}) };
                restored.essayMedia = { ...restored.essayMedia, ...(localSnap.answers?.essayMedia || {}) };
                setFlaggedMap((prev) => ({ ...prev, ...(localSnap.question_flags || {}) }));
                setTimingsMs((prev) => ({ ...prev, ...(localSnap.timings_ms || {}) }));
                pendingCheatLogsRef.current = localSnap.pending_cheat_logs || [];
                dirtySyncRef.current = Boolean(localSnap.dirty_sync);
              }
              const localDraft = await loadExamDraft(`${examCode}:${resumed.attempt_id}`);
              if (localDraft && localDraft.updated_at > resumedDraftAt) {
                restored.mcq = { ...restored.mcq, ...(localDraft.answers || {}) };
                restored.tf = { ...restored.tf, ...(localDraft.tf_answers || {}) };
                restored.short = { ...restored.short, ...(localDraft.short_answers || {}) };
                restored.essayText = { ...restored.essayText, ...(localDraft.essay_texts || {}) };
                restored.essayMedia = { ...restored.essayMedia, ...(localDraft.essay_media || {}) };
              }
              setAnswerState(restored);
              setPhase('taking');
              if (localSnap?.dirty_sync || (localSnap?.pending_cheat_logs?.length || 0) > 0) {
                void flushExamOutboxAndReconcileRefs();
              }
              notifySessionRestoredOnce(resumed.attempt_id, false);
              return;
            }
          } catch (resumeErr) {
            const isNetFail =
              (resumeErr instanceof ApiError && (resumeErr.status === 0 || resumeErr.status >= 502)) ||
              !navigator.onLine;
            if (isNetFail && localSnap && restoreFromLocalSnapshot(localSnap, true)) {
              return;
            }
            sessionStorage.removeItem(`ml_active_attempt_${examCode}`);
            if (resumeErr instanceof ApiError && resumeErr.status >= 400 && resumeErr.status < 500) {
              await deleteExamSessionSnapshot(examCode);
            }
          }
        }
      } catch (err) {
        const errStatus = err instanceof ApiError ? err.status : null;
        const isNetFail =
          (err instanceof ApiError && (err.status === 0 || err.status >= 502)) ||
          (typeof navigator !== 'undefined' && !navigator.onLine);
        if (active && isNetFail && localSnap && restoreFromLocalSnapshot(localSnap, true)) {
          return;
        }
        if (active) {
          setLoadErrorStatus(errStatus);
          if (isNetFail) {
            setLoadError(
              'Máy chủ đang khởi động hoặc kết nối tạm gián đoạn. Vui lòng chờ vài giây rồi bấm Thử tải lại.'
            );
          } else {
            setLoadError(err instanceof Error ? err.message : 'Không tìm thấy đề thi với mã này.');
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [examCode, encodedCode, retryNonce, notifySessionRestoredOnce, flushExamOutboxAndReconcileRefs]);

  // Countdown until exam opens if `available_from` is in the future
  useEffect(() => {
    if (phase !== 'lobby' || !exam?.available_from) {
      setOpenCountdownSec(0);
      return;
    }
    const openMs = new Date(exam.available_from).getTime();
    if (Number.isNaN(openMs)) return;
    const tick = () => {
      const serverOffset = exam.server_time_ms ? exam.server_time_ms - Date.now() : 0;
      const left = Math.max(0, Math.ceil((openMs - (Date.now() + serverOffset)) / 1000));
      setOpenCountdownSec(left);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [phase, exam]);

  // Helper to safely push live proctor WS event
  const sendProctorEvent = useCallback((payload: Record<string, unknown>) => {
    try {
      const ws = proctorWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    } catch {
      // Ignore WebSocket errors silently
    }
  }, []);

  // Keep latest counts in refs for WS heartbeats
  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q, answerState)).length,
    [questions, answerState]
  );

  useEffect(() => {
    latestAnsweredRef.current = answeredCount;
    if (phase === 'taking' && attemptId) {
      sendProctorEvent({
        type: 'progress',
        attempt_id: attemptId,
        student_name: studentName.trim(),
        class_name: className.trim(),
        answered_count: answeredCount,
        total_questions: questions.length,
        violation_count: latestViolationsRef.current,
        timestamp_ms: Date.now(),
      });
    }
  }, [answeredCount, phase, attemptId, studentName, className, questions.length, sendProctorEvent]);

  useEffect(() => {
    latestViolationsRef.current = tabSwitches;
  }, [tabSwitches]);

  // WebSocket Live Proctor Connection while taking exam
  useEffect(() => {
    if (phase !== 'taking' || !exam?.id || !attemptId) return;
    let closedByCleanup = false;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(
        buildProctorWsUrl(exam.id, {
          role: 'student',
          attemptId,
          studentName: studentName.trim() || 'Thí sinh',
        })
      );
      proctorWsRef.current = ws;
      ws.onopen = () => {
        if (closedByCleanup) return;
        sendProctorEvent({
          type: 'join',
          attempt_id: attemptId,
          student_name: studentName.trim() || 'Thí sinh',
          class_name: className.trim(),
          answered_count: latestAnsweredRef.current,
          total_questions: questions.length,
          violation_count: latestViolationsRef.current,
          timestamp_ms: Date.now(),
        });
      };
      ws.onerror = () => {
        // Silently ignore if proctor WS is unavailable
      };
    } catch {
      proctorWsRef.current = null;
    }

    const heartbeat = setInterval(() => {
      sendProctorEvent({
        type: 'progress',
        attempt_id: attemptId,
        student_name: studentName.trim() || 'Thí sinh',
        class_name: className.trim(),
        answered_count: latestAnsweredRef.current,
        total_questions: questions.length,
        violation_count: latestViolationsRef.current,
        timestamp_ms: Date.now(),
      });
    }, 15000);

    return () => {
      closedByCleanup = true;
      clearInterval(heartbeat);
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'leave',
                attempt_id: attemptId,
                student_name: studentName.trim(),
                timestamp_ms: Date.now(),
              })
            );
          }
          ws.close();
        } catch {
          // ignore
        }
      }
      proctorWsRef.current = null;
    };
  }, [phase, exam?.id, attemptId, studentName, className, questions.length, sendProctorEvent]);

  // Debounced 450ms local draft save (localStorage/IndexedDB) + throttled 18s server autosave
  // Prevents spamming `/autosave` on every single option click while keeping zero-loss local drafts!
  const SERVER_AUTOSAVE_MIN_INTERVAL_MS = 18_000;
  const SERVER_AUTOSAVE_DEBOUNCE_MS = 3_000;

  const flushServerAutosaveNow = useCallback(
    (stateToSync: AttemptAnswerState, switchesToSync: number) => {
      const s = snapshotRefs.current;
      if (!s.attemptId || !dirtySyncRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const guestToken =
        loadGuestExamToken(examCode) || (s.exam?.id ? loadGuestExamToken(s.exam.id) : null);
      const sessTok =
        attemptSessionTokenRef.current ||
        sessionStorage.getItem(`ml_attempt_session_tok_${examCode}`) ||
        '';
      const saveHeaders: Record<string, string> = {
        ...buildExamGuestHeaders(guestToken),
      };
      if (sessTok) saveHeaders['X-Attempt-Session-Token'] = sessTok;
      lastServerAutosaveAtRef.current = Date.now();
      api
        .post(
          `/api/attempts/${s.attemptId}/autosave`,
          {
            attempt_session_token: sessTok || undefined,
            answers: buildAnswerPayload(stateToSync, s.questions),
            question_timings: Object.entries(s.timingsMs).map(([question_id, time_ms]) => ({
              question_id,
              time_ms,
            })),
            tab_switch_count: switchesToSync,
          },
          { headers: saveHeaders }
        )
        .then(() => {
          persistSessionSnapshot({ answers: stateToSync, dirty_sync: false }, { silent: true });
        })
        .catch((err) => {
          if (err instanceof ApiError && (err.status === 409 || err.code === 'SESSION_CONFLICT')) {
            const msg =
              'Phát hiện bạn đang mở bài thi này ở tab hoặc thiết bị khác. Phiên hiện tại đã bị tạm khóa lưu tự động — hãy tải lại trang để tiếp tục ở phiên hợp lệ.';
            setSessionConflictMsg(msg);
            toast.error(msg, { id: 'exam-session-conflict', durationMs: 9000 });
          }
          // Keep dirty_sync = true so next periodic sync or reconnect retries cleanly
        });
    },
    [examCode, persistSessionSnapshot]
  );

  const scheduleAutosave = useCallback(
    (nextState: AttemptAnswerState, nextSwitches = tabSwitches) => {
      if (!attemptId) return;
      setSubmitError(null);
      dirtySyncRef.current = true;
      if (localDraftDebounceRef.current) clearTimeout(localDraftDebounceRef.current);
      localDraftDebounceRef.current = setTimeout(() => {
        saveExamDraft({
          share_code: draftKey,
          attempt_id: attemptId,
          student_name: studentName,
          class_name: className,
          answers: nextState.mcq,
          tf_answers: nextState.tf,
          short_answers: nextState.short,
          essay_texts: nextState.essayText,
          essay_media: nextState.essayMedia,
          question_timings: timingsMs,
          tab_switch_count: nextSwitches,
          updated_at: Date.now(),
        }).then(() => setLastSavedAt(Date.now()));

        persistSessionSnapshot({
          answers: nextState,
          tab_switch_count: nextSwitches,
          dirty_sync: true,
        });
      }, 450);

      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const elapsedSinceLastSync = Date.now() - lastServerAutosaveAtRef.current;
      const delayMs =
        elapsedSinceLastSync >= SERVER_AUTOSAVE_MIN_INTERVAL_MS
          ? SERVER_AUTOSAVE_DEBOUNCE_MS
          : Math.max(
              SERVER_AUTOSAVE_DEBOUNCE_MS,
              SERVER_AUTOSAVE_MIN_INTERVAL_MS - elapsedSinceLastSync
            );
      autosaveTimerRef.current = setTimeout(() => {
        flushServerAutosaveNow(nextState, nextSwitches);
      }, delayMs);
    },
    [
      attemptId,
      draftKey,
      studentName,
      className,
      timingsMs,
      tabSwitches,
      persistSessionSnapshot,
      flushServerAutosaveNow,
    ]
  );

  // Guaranteed 5-second IndexedDB auto-save draft + background sync (zero answer loss on offline/F5!)
  useEffect(() => {
    if (phase !== 'taking' || !attemptId) return;
    const persistDraftTick = () => {
      const s = snapshotRefs.current;
      if (!s.attemptId) return;
      void saveExamDraft({
        share_code: draftKey,
        attempt_id: s.attemptId,
        student_name: s.studentName,
        class_name: s.className,
        answers: s.answerState.mcq,
        tf_answers: s.answerState.tf,
        short_answers: s.answerState.short,
        essay_texts: s.answerState.essayText,
        essay_media: s.answerState.essayMedia,
        question_timings: s.timingsMs,
        tab_switch_count: s.tabSwitches,
        updated_at: Date.now(),
      }).then(() => setLastSavedAt(Date.now()));

      persistSessionSnapshot(
        {
          answers: s.answerState,
          tab_switch_count: s.tabSwitches,
          dirty_sync: dirtySyncRef.current,
        },
        { silent: true }
      );

      if (
        dirtySyncRef.current &&
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        Date.now() - lastServerAutosaveAtRef.current >= SERVER_AUTOSAVE_MIN_INTERVAL_MS
      ) {
        flushServerAutosaveNow(s.answerState, s.tabSwitches);
      }
    };

    const intervalId = window.setInterval(persistDraftTick, 5_000);
    const onReconnect = () => {
      const s = snapshotRefs.current;
      if (s.attemptId && dirtySyncRef.current) {
        flushServerAutosaveNow(s.answerState, s.tabSwitches);
      }
    };
    window.addEventListener('online', onReconnect);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', onReconnect);
    };
  }, [phase, attemptId, draftKey, persistSessionSnapshot, flushServerAutosaveNow]);

  // Global keyboard shortcuts during exam taking (`1`-`4` select option A-D, `ArrowLeft`/`ArrowRight` navigate)
  // Strictly ignores focused inputs, textareas, selects, math-fields, and contenteditable elements!
  useEffect(() => {
    if (phase !== 'taking' || questions.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreExamShortcut(e.target, e)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = Math.min(questions.length - 1, focusedIdx + 1);
        setFocusedIdx(nextIdx);
        if (nextIdx >= visibleQuestionWindow) setVisibleQuestionWindow(nextIdx + 25);
        document.getElementById(`exam-q-${nextIdx}`)?.scrollIntoView({
          behavior: graphicsSpec.enableTransitions ? 'smooth' : 'auto',
          block: 'center',
        });
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevIdx = Math.max(0, focusedIdx - 1);
        setFocusedIdx(prevIdx);
        document.getElementById(`exam-q-${prevIdx}`)?.scrollIntoView({
          behavior: graphicsSpec.enableTransitions ? 'smooth' : 'auto',
          block: 'center',
        });
        return;
      }
      if (e.key >= '1' && e.key <= '4') {
        const currentQ = questions[focusedIdx];
        if (!currentQ || (currentQ.question_type || 'MCQ_SINGLE') !== 'MCQ_SINGLE') return;
        const dispIdx = Number(e.key) - 1;
        if (dispIdx >= (currentQ.options?.length || 0)) return;
        e.preventDefault();
        const origIdx = currentQ.option_order?.[dispIdx] ?? dispIdx;
        playSfx('answer_select');
        setAnswerState((prev) => {
          const next = { ...prev, mcq: { ...prev.mcq, [currentQ.id]: origIdx } };
          scheduleAutosave(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, questions, focusedIdx, visibleQuestionWindow, graphicsSpec.enableTransitions, scheduleAutosave]);

  // Periodic 20s background server sync ONLY when there are unsynced local changes (zero idle spam!)
  useEffect(() => {
    if (phase !== 'taking' || !attemptId) return;
    const interval = window.setInterval(() => {
      if (!dirtySyncRef.current) return;
      const s = snapshotRefs.current;
      flushServerAutosaveNow(s.answerState, s.tabSwitches);
    }, 20_000);
    return () => {
      window.clearInterval(interval);
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      if (localDraftDebounceRef.current) clearTimeout(localDraftDebounceRef.current);
    };
  }, [phase, attemptId, flushServerAutosaveNow]);

  const handleSubmitExam = useCallback(
    async (isAuto = false) => {
      if (submittingRef.current || submitting || phase !== 'taking') return;
      submittingRef.current = true;
      flushFocusedTiming();
      setSubmitting(true);
      setSubmitError(null);
      setConfirmSubmitOpen(false);
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);

      // Pause ambient & particle FX momentarily during submit for peak main-thread responsiveness
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('metalearn:fx-pause', { detail: { paused: true } }));
      }

      const elapsed = Math.max(1, Math.round((Date.now() - startedAtClientRef.current) / 1000));
      const fullAnswers = buildAnswerPayload(answerState, questions);
      const qIndexById = new Map<string, number>();
      questions.forEach((q, idx) => qIndexById.set(q.id, idx));
      // Valid v5.0 compact tuple array `[[question_index, value], ...]` (matches Rust backend contract!)
      const compactAnswers: Array<[number, unknown]> = [];
      for (const a of fullAnswers) {
        const idx = qIndexById.get(a.question_id);
        if (idx === undefined) continue;
        if (typeof a.selected_index === 'number') {
          compactAnswers.push([idx, a.selected_index]);
        } else if (a.tf_answers && Object.keys(a.tf_answers).length > 0) {
          compactAnswers.push([idx, a.tf_answers]);
        } else if (a.short_answer) {
          compactAnswers.push([idx, a.short_answer]);
        } else if (a.essay_text) {
          compactAnswers.push([idx, a.essay_text]);
        }
      }
      const activeSessionTok =
        attemptSessionTokenRef.current ||
        attemptSessionToken ||
        sessionStorage.getItem(`ml_attempt_session_tok_${examCode}`) ||
        '';
      const payload = {
        attempt_id: attemptId,
        attempt_session_token: activeSessionTok || undefined,
        student_name: studentName.trim(),
        class_name: className.trim(),
        answers: fullAnswers,
        compact_answers: compactAnswers,
        question_timings: Object.entries(timingsMs).map(([question_id, time_ms]) => ({
          question_id,
          time_ms,
        })),
        tab_switch_count: tabSwitches,
      };

      try {
        const guestToken =
          loadGuestExamToken(examCode) || (exam?.id ? loadGuestExamToken(exam.id) : null);
        const submitHeaders: Record<string, string> = {
          ...buildExamGuestHeaders(guestToken),
        };
        if (activeSessionTok) {
          submitHeaders['X-Attempt-Session-Token'] = activeSessionTok;
        }

        // Automatic Exponential Backoff retry (up to 3 attempts) on transient network / 5xx errors
        const MAX_SUBMIT_ATTEMPTS = 3;
        let res: SubmissionResult | null = null;
        let lastErr: unknown = null;
        for (let attemptNo = 1; attemptNo <= MAX_SUBMIT_ATTEMPTS; attemptNo += 1) {
          try {
            res = await api.post<SubmissionResult>(
              `/api/public/exams/${encodedCode}/submit`,
              payload,
              { headers: submitHeaders, timeoutMs: 20_000 }
            );
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
            const errName = err instanceof Error ? err.name : '';
            const retryable =
              (err instanceof ApiError && (err.status === 0 || err.status === 408 || err.status >= 500)) ||
              errName === 'AbortError' ||
              errName === 'TimeoutError' ||
              (typeof navigator !== 'undefined' && !navigator.onLine);
            if (!retryable || attemptNo >= MAX_SUBMIT_ATTEMPTS) {
              break;
            }
            const backoffMs = 800 * Math.pow(2, attemptNo - 1);
            await new Promise((resolve) => setTimeout(resolve, backoffMs));
          }
        }
        if (!res) {
          throw lastErr ?? new Error('Không thể nộp bài lúc này. Vui lòng thử lại.');
        }

        sendProctorEvent({
          type: 'submit',
          attempt_id: attemptId,
          student_name: studentName.trim(),
          answered_count: latestAnsweredRef.current,
          total_questions: questions.length,
          violation_count: tabSwitches,
          timestamp_ms: Date.now(),
        });
        setResult(res);
        setReviewFilter('all');
        setSyncedMistakeIndices({});
        setGuestInviteDismissed(false);
        setQueuedOfflineMeta(null);
        setSubmitError(null);
        setPhase('submitted');
        if (
          (typeof res.score === 'number' && res.score >= 8.0) ||
          res.mlc_reward?.reached_rank === 1
        ) {
          playSfx('high_score_top1');
        } else {
          playSfx('exam_submit');
        }
        if (isAuthenticated && (res.mlc_reward?.total_awarded_mlc || 0) > 0) {
          void syncNow();
        }
        sessionStorage.removeItem(`ml_active_attempt_${examCode}`);
        await deleteExamDraft(draftKey);
        await deleteExamSessionSnapshot(examCode);
        await saveLocalSubmission({
          id: res.submission_id || res.id || `${examCode}_${Date.now()}`,
          exam_id: exam?.id || '',
          exam_title: exam?.title || '',
          share_code: examCode,
          student_name: studentName.trim(),
          class_name: className.trim(),
          score: res.score ?? null,
          correct_count: res.correct_count ?? 0,
          total_questions: res.total_questions || questions.length,
          time_spent_seconds: res.time_spent_seconds ?? elapsed,
          tab_switch_count: tabSwitches,
          submitted_at: new Date().toISOString(),
        });
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        toast.success(
          isAuto
            ? 'Đã hết thời gian hoặc vượt giới hạn giám sát — bài làm đã được nộp tự động.'
            : res.message || 'Nộp bài thành công!',
          { id: 'exam-submit-success' }
        );
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        const isNetFail =
          (err instanceof ApiError &&
            (err.status === 0 || err.status === 408 || err.status >= 500)) ||
          errName === 'AbortError' ||
          errName === 'TimeoutError' ||
          (typeof navigator !== 'undefined' && !navigator.onLine);
        if (isNetFail) {
          const queued = await enqueueOfflineSubmission(examCode, studentName.trim(), payload);
          await deleteExamSessionSnapshot(examCode);
          pendingCheatLogsRef.current = [];
          dirtySyncRef.current = false;
          setQueuedOfflineMeta({
            origBytes: queued.original_bytes,
            compBytes: queued.compressed_bytes,
          });
          setResult({
            id: queued.id,
            exam_id: exam?.id || '',
            student_name: studentName.trim(),
            class_name: className.trim(),
            score: null,
            total_questions: questions.length,
            time_spent_seconds: elapsed,
            tab_switch_count: tabSwitches,
            review_access: 'DISABLED',
          });
          setPhase('submitted');
          playSfx('exam_submit');
          toast.warning(
            'Mạng đang chập chờn — bài làm của bạn đã được lưu an toàn trên thiết bị và sẽ tự động nộp khi có mạng trở lại.',
            { id: 'exam-submit-offline' }
          );
        } else {
          if (err instanceof ApiError && (err.status === 409 || err.code === 'SESSION_CONFLICT')) {
            const conflictMsg =
              err.message ||
              'Phiên làm bài này đã bị thay thế bởi tab hoặc thiết bị khác. Hãy tải lại trang để khôi phục phiên hợp lệ trước khi nộp bài.';
            setSessionConflictMsg(conflictMsg);
            setSubmitError(conflictMsg);
            toast.error(conflictMsg, { id: 'exam-submit-session-conflict', durationMs: 9000 });
          } else {
            const reason =
              err instanceof Error && err.message.trim()
                ? err.message.trim()
                : 'Lỗi nộp bài — bản nháp vẫn được giữ an toàn.';
            setSubmitError(reason);
            toast.error(reason, { id: 'exam-submit-error', durationMs: 6500 });
          }
        }
      } finally {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('metalearn:fx-pause', { detail: { paused: false } }));
        }
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [
      submitting,
      phase,
      flushFocusedTiming,
      attemptId,
      studentName,
      className,
      answerState,
      questions,
      timingsMs,
      tabSwitches,
      encodedCode,
      examCode,
      draftKey,
      exam,
      isAuthenticated,
      syncNow,
      sendProctorEvent,
      toast,
    ]
  );

  const handleTimerHeartbeat = useCallback(
    (patch: { remaining_sec?: number; elapsed_sec?: number }) => {
      persistSessionSnapshot(patch, { silent: true });
    },
    [persistSessionSnapshot]
  );

  const handleTimerExpire = useCallback(() => {
    if (!autoSubmitRef.current) {
      autoSubmitRef.current = true;
      void handleSubmitExam(true);
    }
  }, [handleSubmitExam]);

  // Flush local session snapshot on pagehide / beforeunload (ticking itself is isolated in ExamTimerDisplay)
  useEffect(() => {
    if (phase !== 'taking') return;
    autoSubmitRef.current = false;
    const flushOnLeave = () => {
      persistSessionSnapshot(undefined, { silent: true });
    };
    window.addEventListener('pagehide', flushOnLeave);
    window.addEventListener('beforeunload', flushOnLeave);
    return () => {
      window.removeEventListener('pagehide', flushOnLeave);
      window.removeEventListener('beforeunload', flushOnLeave);
    };
  }, [phase, persistSessionSnapshot]);

  // Track fullscreen status for Proctoring Lite entry CTA
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  // Anti-cheat monitoring (Configurable Environment Guard: Fullscreen, Tab/Blur, Copy/Paste/Drag, DevTools/Screenshot shortcuts)
  useEffect(() => {
    if (phase !== 'taking' || !attemptId || examMode === 'PRACTICE') return;
    const cfg = exam?.anti_cheat_config as AntiCheatConfigV8 | undefined;
    if (cfg && !cfg.enabled) return;

    const recordViolation = (event_type: string, detail: string) => {
      setTabSwitches((prev) => {
        const nextCount = prev + 1;
        sendProctorEvent({
          type: 'violation',
          attempt_id: attemptId,
          student_name: studentName.trim(),
          detail,
          violation_count: nextCount,
          timestamp_ms: Date.now(),
        });
        return nextCount;
      });
      setAntiCheatWarning(`Cảnh báo giám sát: ${detail}. Hệ thống đã ghi nhận gửi giáo viên.`);
      const cheatEvt: PendingCheatLogEvent = {
        id: createId('cheat'),
        event_type,
        detail,
        timestamp_ms: Date.now(),
        retry_count: 0,
      };
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        pendingCheatLogsRef.current = [...pendingCheatLogsRef.current, cheatEvt];
        void appendPendingCheatLogToSession(examCode, cheatEvt);
        return;
      }
      const guestToken =
        loadGuestExamToken(examCode) || (exam?.id ? loadGuestExamToken(exam.id) : null);
      api
        .post<{ violation_count: number; should_auto_submit: boolean }>(
          `/api/attempts/${attemptId}/cheat-log`,
          { event_type, detail },
          { headers: buildExamGuestHeaders(guestToken) }
        )
        .then((res) => {
          setTabSwitches(res.violation_count);
          if (res.should_auto_submit && !autoSubmitRef.current) {
            autoSubmitRef.current = true;
            handleSubmitExam(true);
          }
        })
        .catch(() => {
          pendingCheatLogsRef.current = [...pendingCheatLogsRef.current, cheatEvt];
          void appendPendingCheatLogToSession(examCode, cheatEvt);
        });
    };

    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const onVis = () => {
      if (document.hidden && (cfg?.track_tab_switch ?? true)) {
        recordViolation('visibility_hidden', 'Chuyển tab hoặc ẩn trình duyệt');
      }
    };
    const onBlur = () => {
      if (cfg?.track_blur) {
        recordViolation('window_blur', 'Rời tiêu điểm cửa sổ làm bài');
      }
    };
    const onFs = () => {
      if (!document.fullscreenElement && cfg?.require_fullscreen) {
        recordViolation('fullscreen_exit', 'Thoát chế độ toàn màn hình');
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      if (cfg?.block_copy_context && !isEditableTarget(e.target)) {
        e.preventDefault();
        recordViolation('copy_attempt', 'Cố sao chép nội dung đề thi');
      }
    };
    const onCut = (e: ClipboardEvent) => {
      if (cfg?.block_copy_context && !isEditableTarget(e.target)) {
        e.preventDefault();
        recordViolation('copy_attempt', 'Cố cắt nội dung đề thi');
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (cfg?.block_copy_context) {
        e.preventDefault();
        recordViolation('paste_attempt', 'Cố dán nội dung từ bên ngoài vào phòng thi');
      }
    };
    const onDragStart = (e: DragEvent) => {
      if (cfg?.block_copy_context && !isEditableTarget(e.target)) {
        e.preventDefault();
        recordViolation('drag_attempt', 'Cố kéo chọn nội dung đề thi');
      }
    };
    const onCtx = (e: MouseEvent) => {
      if (cfg?.block_copy_context) {
        e.preventDefault();
      }
    };
    const onGuardKeyDown = (e: KeyboardEvent) => {
      if (cfg?.detect_devtools_shortcuts === false) return;
      const key = e.key || '';
      const upper = key.toUpperCase();
      const isDevToolsCombo =
        key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C'].includes(upper)) ||
        ((e.ctrlKey || e.metaKey) && upper === 'U');
      const isScreenshotKey =
        key === 'PrintScreen' || (e.metaKey && e.shiftKey && ['S', '3', '4'].includes(upper));
      if (isDevToolsCombo) {
        e.preventDefault();
        recordViolation('devtools_shortcut', 'Nhấn tổ hợp phím mở công cụ kiểm tra trình duyệt');
      } else if (isScreenshotKey) {
        e.preventDefault();
        recordViolation('screenshot_attempt', 'Nhấn phím chụp ảnh màn hình trong giờ thi');
      }
    };

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    document.addEventListener('dragstart', onDragStart);
    document.addEventListener('contextmenu', onCtx);
    window.addEventListener('keydown', onGuardKeyDown, true);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('dragstart', onDragStart);
      document.removeEventListener('contextmenu', onCtx);
      window.removeEventListener('keydown', onGuardKeyDown, true);
    };
  }, [phase, attemptId, exam, examMode, studentName, sendProctorEvent, handleSubmitExam]);

  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    if (!studentName.trim()) {
      toast.warning('Vui lòng nhập họ và tên.');
      return;
    }
    if (shouldShowRequiredClassField(exam) && !className.trim()) {
      toast.warning('Vui lòng nhập tên lớp trước khi bắt đầu làm bài.');
      return;
    }
    setStarting(true);
    try {
      let token = roomToken;
      if (exam.has_password && !token) {
        if (!passwordInput.trim()) {
          toast.warning('Đề thi yêu cầu mật khẩu phòng thi.');
          setStarting(false);
          return;
        }
        const pwRes = await api.post<{ room_token: string }>(
          `/api/public/exams/${encodedCode}/verify-password`,
          { password: passwordInput.trim() }
        );
        token = pwRes.room_token;
        setRoomToken(token);
      }

      const existingGuestTok =
        loadGuestExamToken(examCode) || (exam.id ? loadGuestExamToken(exam.id) : null);
      const headers: Record<string, string> = {
        ...buildExamGuestHeaders(existingGuestTok),
      };
      if (token) headers['X-Exam-Room-Token'] = token;

      const res = await api.post<
        ExamStartResponse & {
          attempt_session_token?: string;
          sections?: ExamSectionDef[];
          passage_groups?: ExamPassageGroup[];
        }
      >(
        `/api/public/exams/${encodedCode}/start`,
        {
          student_name: studentName.trim(),
          class_name: className.trim(),
          room_token: token,
        },
        { headers }
      );

      if (res.guest_session_id) {
        saveGuestExamToken(examCode, res.guest_session_id);
        if (exam.id) saveGuestExamToken(exam.id, res.guest_session_id);
      }

      const unlimited = isUnlimitedExam(
        res.duration_minutes ?? exam.duration_minutes,
        res.expires_at_ms
      );

      setAttemptId(res.attempt_id);
      if (res.attempt_session_token) {
        setAttemptSessionToken(res.attempt_session_token);
        attemptSessionTokenRef.current = res.attempt_session_token;
        sessionStorage.setItem(
          `ml_attempt_session_tok_${examCode}`,
          res.attempt_session_token
        );
      }
      setSessionConflictMsg(null);
      sessionStorage.setItem(`ml_active_attempt_${examCode}`, res.attempt_id);
      setSubExamCode(res.sub_exam_code || null);
      setSectionOrder(
        res.section_order && res.section_order.length > 0
          ? res.section_order
          : ['PART_I', 'PART_II', 'PART_III', 'PART_IV']
      );
      setCustomSections(Array.isArray(res.sections) ? res.sections : []);
      setPassageGroups(Array.isArray(res.passage_groups) ? res.passage_groups : []);
      setHideGroupTitles(Boolean(res.hide_group_titles));
      setRestartNumberingPerPart(Boolean(res.restart_numbering_per_part));
      setTotalScoreCenti(res.total_score_centi ?? null);
      setExamMode(res.exam_mode || exam.exam_mode || 'EXAM');
      const startedQuestions = res.questions || [];
      const startedPassages = res.passages || exam.passages || [];
      setQuestions(startedQuestions);
      setPassages(startedPassages);
      setIsUnlimitedTime(unlimited);
      const startedNow = Date.now();
      startedAtClientRef.current = startedNow;
      elapsedSecRef.current = 0;

      let initialEndsAt: number | null = null;
      let initialRemSec = 0;
      if (unlimited) {
        timerAnchorRef.current = null;
        remainingSecRef.current = 0;
        setExpiresAtClientMs(null);
        setTimerConfig({
          startedAtClientMs: startedNow,
          initialRemainingSec: 0,
          initialElapsedSec: 0,
          anchor: null,
        });
      } else {
        const sNow = res.server_time_ms || startedNow;
        const serverDeltaMs = res.expires_at_ms - sNow;
        const anchor: ExamTimerAnchor = {
          serverNowMs: sNow,
          expiresAtMs: res.expires_at_ms,
          perfAnchorMs: typeof performance !== 'undefined' ? performance.now() : 0,
        };
        timerAnchorRef.current = anchor;
        initialEndsAt = startedNow + Math.max(1000, serverDeltaMs);
        initialRemSec = Math.max(1, Math.ceil(serverDeltaMs / 1000));
        remainingSecRef.current = initialRemSec;
        setExpiresAtClientMs(initialEndsAt);
        setTimerConfig({
          startedAtClientMs: startedNow,
          initialRemainingSec: initialRemSec,
          initialElapsedSec: 0,
          anchor,
        });
      }

      let initialAnswers: AttemptAnswerState = EMPTY_ANSWERS;
      setAnswerState(EMPTY_ANSWERS);
      setTabSwitches(0);
      pendingCheatLogsRef.current = [];
      dirtySyncRef.current = false;
      setSocraticHints({});
      setPracticeFeedback({});
      practiceStreakRef.current = 0;
      practiceCorrectIdsRef.current.clear();

      const localDraft = await loadExamDraft(`${examCode}:${res.attempt_id}`);
      if (localDraft) {
        initialAnswers = {
          mcq: localDraft.answers || {},
          tf: localDraft.tf_answers || {},
          short: localDraft.short_answers || {},
          essayText: localDraft.essay_texts || {},
          essayMedia: localDraft.essay_media || {},
        };
        setAnswerState(initialAnswers);
      }

      persistSessionSnapshot({
        exam_meta: exam,
        attempt_id: res.attempt_id,
        questions: startedQuestions,
        passages: startedPassages,
        student_name: studentName.trim(),
        class_name: className.trim(),
        sub_exam_code: res.sub_exam_code || null,
        section_order:
          res.section_order && res.section_order.length > 0
            ? res.section_order
            : ['PART_I', 'PART_II', 'PART_III', 'PART_IV'],
        hide_group_titles: Boolean(res.hide_group_titles),
        restart_numbering_per_part: Boolean(res.restart_numbering_per_part),
        total_score_centi: res.total_score_centi ?? null,
        exam_mode: res.exam_mode || exam.exam_mode || 'EXAM',
        is_unlimited_time: unlimited,
        started_at_ms: startedNow,
        ends_at_ms: initialEndsAt,
        remaining_sec: initialRemSec,
        elapsed_sec: 0,
        answers: initialAnswers,
        question_flags: flaggedMap,
        timings_ms: {},
        tab_switch_count: 0,
        pending_cheat_logs: [],
        dirty_sync: false,
      });

      if (exam.anti_cheat_config?.require_fullscreen && res.exam_mode !== 'PRACTICE') {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
      setPhase('taking');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể bắt đầu làm bài.');
    } finally {
      setStarting(false);
    }
  };

  const toggleFlag = (qId: string) => {
    const nextVal = !flaggedMap[qId];
    const nextMap = { ...flaggedMap, [qId]: nextVal };
    setFlaggedMap(nextMap);
    setQuestionFlag(examCode, qId, nextVal).catch(() => {});
    persistSessionSnapshot({ question_flags: nextMap });
  };

  const handleUploadEssayImage = async (qId: string, file: File) => {
    setUploadingEssayImg(qId);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post<{ id: string; url: string }>('/api/media/upload', fd);
      setAnswerState((prev) => {
        const next: AttemptAnswerState = {
          ...prev,
          essayMedia: {
            ...prev.essayMedia,
            [qId]: [...(prev.essayMedia[qId] || []), { id: res.id, url: res.url, file_name: file.name }],
          },
        };
        scheduleAutosave(next);
        return next;
      });
      toast.success('Đã tải ảnh chụp bài làm!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi tải ảnh bài làm.');
    } finally {
      setUploadingEssayImg(null);
    }
  };

  const handleCheckPractice = async (q: Question) => {
    if (!attemptId) return;
    try {
      const guestToken =
        loadGuestExamToken(examCode) || (exam?.id ? loadGuestExamToken(exam.id) : null);
      const res = await api.post<PracticeFeedback>(
        `/api/attempts/${attemptId}/check-question`,
        {
          question_id: q.id,
          selected_index: answerState.mcq[q.id] ?? null,
          tf_answers: answerState.tf[q.id] || {},
          short_answer: answerState.short[q.id] || '',
        },
        { headers: buildExamGuestHeaders(guestToken) }
      );
      setPracticeFeedback((prev) => ({ ...prev, [q.id]: res }));
      if (res.is_correct) {
        if (!practiceCorrectIdsRef.current.has(q.id)) {
          practiceCorrectIdsRef.current.add(q.id);
          practiceStreakRef.current += 1;
          if (practiceStreakRef.current % 3 === 0) {
            awardMetaLearnCoin({
              reason: 'practice_combo',
              idempotencyKey: `practice_combo_${attemptId}_${practiceStreakRef.current}`,
              label: `Chuỗi ${practiceStreakRef.current} câu đúng liên tiếp (+15 MLC)`,
            });
          }
        }
      } else {
        practiceStreakRef.current = 0;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không kiểm tra được câu hỏi.');
    }
  };

  const handleSocraticHint = async (q: Question) => {
    const current = socraticHints[q.id];
    const nextStep = ((current?.hints.length || 0) + 1) as 1 | 2 | 3;
    if (nextStep > 3 || current?.loading) return;

    setSocraticHints((prev) => ({
      ...prev,
      [q.id]: {
        hints: prev[q.id]?.hints || [],
        loading: true,
        hasNext: prev[q.id]?.hasNext ?? true,
      },
    }));

    try {
      const res = await getSocraticHint({
        question_content: q.content,
        options: q.options && q.options.length > 0 ? q.options : undefined,
        subject: exam?.subject || '',
        grade_level: exam?.grade_level || exam?.grade || '',
        hint_step: nextStep,
      });
      setSocraticHints((prev) => ({
        ...prev,
        [q.id]: {
          hints: [...(prev[q.id]?.hints || []), { step: res.step || nextStep, text: res.hint }],
          loading: false,
          hasNext: Boolean(res.has_next_step) && nextStep < 3,
        },
      }));
    } catch (err) {
      setSocraticHints((prev) => ({
        ...prev,
        [q.id]: {
          hints: prev[q.id]?.hints || [],
          loading: false,
          hasNext: prev[q.id]?.hasNext ?? true,
        },
      }));
      toast.error(err instanceof Error ? err.message : 'Không lấy được gợi ý lúc này.');
    }
  };

  // Opt-in AI Explanation via SSE Stream with non-stream fallback (ALL 4 question types)
  const handleExplainQuestion = async (
    detail: SubmissionDetail,
    mergedContent: string,
    mergedOptions: string[],
    mergedStatements: TrueFalseSubItem[]
  ) => {
    const qid = detail.question_id;
    if (streamingIds[qid]) {
      explainAbortRef.current[qid]?.abort();
      setStreamingIds((p) => ({ ...p, [qid]: false }));
      return;
    }

    const qt = detail.question_type || 'MCQ_SINGLE';
    const selectedStatements = detail.tf_answers || detail.selected_statements || null;
    const shortAns = detail.user_short_answer ?? detail.short_answer ?? null;
    const acceptedList = detail.accepted_answers || [];
    const essayTxt = detail.essay_text ?? null;
    const sampleAns = detail.sample_answer ?? null;

    const userAnswer =
      qt === 'MCQ_SINGLE'
        ? detail.selected_index !== null && detail.selected_index !== undefined
          ? `${optionLetter(detail.selected_index)}. ${mergedOptions[detail.selected_index] || ''}`
          : '(Chưa chọn)'
        : qt === 'TRUE_FALSE_GROUP'
        ? JSON.stringify(selectedStatements || {})
        : qt === 'SHORT_ANSWER'
        ? shortAns || '(Trống)'
        : essayTxt || '(Bài tự luận)';

    const correctAnswer =
      qt === 'MCQ_SINGLE'
        ? detail.correct_index !== null && detail.correct_index !== undefined
          ? `${optionLetter(detail.correct_index)}. ${mergedOptions[detail.correct_index] || ''}`
          : undefined
        : qt === 'TRUE_FALSE_GROUP'
        ? JSON.stringify(
            detail.tf_correct_map ||
              detail.correct_statements ||
              Object.fromEntries(mergedStatements.map((s) => [s.id, s.is_true]))
          )
        : qt === 'SHORT_ANSWER'
        ? acceptedList.join(' | ')
        : sampleAns || undefined;

    const payload: ExplainQuestionPayload = {
      exam_id: exam?.id,
      submission_id: result?.submission_id || result?.id,
      question_id: qid,
      question_content: mergedContent,
      question_type: qt,
      options: mergedOptions.length > 0 ? mergedOptions : undefined,
      statements: mergedStatements.length > 0 ? mergedStatements : undefined,
      selected_index: detail.selected_index ?? null,
      correct_index: detail.correct_index ?? null,
      selected_statements: selectedStatements,
      tf_answers: selectedStatements,
      user_short_answer: shortAns,
      accepted_answers: acceptedList.length > 0 ? acceptedList : undefined,
      essay_text: essayTxt,
      sample_answer: sampleAns,
      user_answer: userAnswer,
      correct_answer: correctAnswer,
      subject: exam?.subject || '',
      grade_level: exam?.grade_level || exam?.grade || '',
    };

    const controller = new AbortController();
    explainAbortRef.current[qid] = controller;
    setStreamingIds((p) => ({ ...p, [qid]: true }));
    setAiExplanations((p) => ({ ...p, [qid]: '' }));

    let receivedAny = false;
    const guestToken =
      loadGuestExamToken(examCode) || (exam?.id ? loadGuestExamToken(exam.id) : null);
    try {
      await explainQuestionStream(
        payload,
        (ev) => {
          const parsed = extractSseDelta(ev.data);
          if (parsed.full) {
            receivedAny = true;
            setAiExplanations((prev) => ({ ...prev, [qid]: parsed.full || '' }));
          } else if (parsed.chunk) {
            receivedAny = true;
            setAiExplanations((prev) => ({ ...prev, [qid]: (prev[qid] || '') + parsed.chunk }));
          }
        },
        controller.signal,
        { guestToken }
      );

      if (!receivedAny && !controller.signal.aborted) {
        const fallback = await explainQuestion(payload, { guestToken });
        const text =
          fallback.explanation ||
          fallback.explanation_markdown ||
          'Chưa có nội dung giải thích.';
        setAiExplanations((prev) => ({ ...prev, [qid]: text }));
      }
    } catch (streamErr) {
      if (controller.signal.aborted) return;
      try {
        const guestToken =
          loadGuestExamToken(examCode) || (exam?.id ? loadGuestExamToken(exam.id) : null);
        const fallback = await explainQuestion(payload, { guestToken });
        const text =
          fallback.explanation ||
          fallback.explanation_markdown ||
          'Chưa có nội dung giải thích.';
        setAiExplanations((prev) => ({ ...prev, [qid]: text }));
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : streamErr instanceof Error
            ? streamErr.message
            : 'Không thể kết nối AI giải thích.'
        );
      }
    } finally {
      setStreamingIds((p) => ({ ...p, [qid]: false }));
      delete explainAbortRef.current[qid];
    }
  };

  if (loading) {
    return (
      <Layout>
        <LoadingSpinner label="Đang tải phòng thi..." />
      </Layout>
    );
  }

  if (loadError || !exam) {
    const isServerWaking = loadErrorStatus === 0 || (loadErrorStatus !== null && loadErrorStatus >= 502);
    return (
      <Layout>
        <EmptyState
          icon={AlertTriangle}
          title={isServerWaking ? 'Máy chủ đang khởi động lại' : 'Không thể truy cập phòng thi'}
          description={
            loadError ||
            (examCode
              ? `Không tìm thấy đề thi với mã "${examCode}" hoặc đề đã bị đóng.`
              : 'Mã đề không tồn tại hoặc đã bị đóng.')
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="btn-accent"
              >
                <RotateCw className="h-4 w-4" /> Thử tải lại đề
              </button>
              <Link to="/join" className="btn-primary">
                <ArrowLeft className="h-4 w-4" /> Nhập mã khác
              </Link>
              <Link to="/" className="btn-secondary">
                <Home className="h-4 w-4" /> Về trang chủ
              </Link>
            </div>
          }
        />
      </Layout>
    );
  }

  // ==================== LOBBY ====================
  if (phase === 'lobby') {
    const loginRequired = shouldRequireExamLogin(exam, isAuthenticated);
    const requireClass = shouldShowRequiredClassField(exam);
    const isEnded = exam.available_to ? Date.now() > new Date(exam.available_to).getTime() : false;
    const durationVal = exam.duration_minutes ?? 45;
    const lobbyBountyPill = formatBountyPrizeSummary(exam.bounty_pool);

    return (
      <Layout>
        <div className="mx-auto max-w-2xl space-y-6 py-4">
          <div className="card p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge-accent font-mono">Mã đề: {exam.share_code}</span>
              <span className={exam.exam_mode === 'PRACTICE' ? 'badge-success' : 'badge-neutral'}>
                {exam.exam_mode === 'PRACTICE' ? 'Chế độ Luyện tập' : 'Chế độ Phòng thi'}
              </span>
              {exam.subject && <span className="badge-neutral">{exam.subject}</span>}
              <span className="badge-neutral">{exam.question_count} câu hỏi</span>
              {exam.sub_exam_enabled && (
                <span className="badge-accent">
                  Đề con ngẫu nhiên · {exam.sub_exam_total_score ?? 10} điểm
                </span>
              )}
              <span className="badge-neutral">
                {durationVal === 0 ? 'Không giới hạn thời gian' : `${durationVal} phút`}
              </span>
              <span className="badge-neutral">
                {(exam.max_attempts ?? 0) === 0
                  ? 'Không giới hạn lượt'
                  : `Tối đa ${exam.max_attempts} lượt`}
              </span>
              {exam.has_password && (
                <span className="badge-warning">
                  <Lock className="h-3 w-3" /> Có mật khẩu
                </span>
              )}
              {lobbyBountyPill && (
                <span
                  title={lobbyBountyPill.detail}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    lobbyBountyPill.active
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-line bg-surface-muted text-ink-muted'
                  }`}
                >
                  <Coins className="h-3 w-3 text-amber-500" />
                  {lobbyBountyPill.label}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-semibold text-ink">{exam.title}</h1>
            {exam.description && (
              <p className="reading-prose mt-2 text-ink-secondary">{exam.description}</p>
            )}

            {openCountdownSec > 0 ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center dark:border-amber-900/60 dark:bg-amber-950/35">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  Đề thi chưa đến giờ mở — còn lại:
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-900 dark:text-amber-100">
                  {formatDurationSeconds(openCountdownSec)}
                </p>
              </div>
            ) : isEnded ? (
              <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-200">
                Đề thi đã kết thúc khung thời gian mở bài.
              </div>
            ) : loginRequired ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/40">
                <p className="text-sm font-medium text-ink">
                  Vui lòng đăng nhập tài khoản học tập để bắt đầu làm bài và lưu kết quả.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    to="/login"
                    state={{ from: `/exam/${encodedCode}` }}
                    className="btn-primary text-xs"
                  >
                    Đăng nhập để làm bài
                  </Link>
                  <Link
                    to="/register"
                    state={{ from: `/exam/${encodedCode}` }}
                    className="btn-secondary text-xs"
                  >
                    Đăng ký tài khoản mới
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleStartExam} className="mt-6 space-y-4">
                <div>
                  <label className="label">Họ và tên</label>
                  <input
                    className="input"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Nhập họ và tên của bạn"
                    required
                  />
                </div>
                {requireClass && (
                  <div>
                    <label className="label">Lớp (bắt buộc)</label>
                    <input
                      className="input"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="Ví dụ: 12A1"
                      required
                    />
                  </div>
                )}
                {exam.has_password && (
                  <div>
                    <label className="label flex items-center gap-1">
                      <Lock className="h-3.5 w-3.5 text-amber-500" /> Mật khẩu vào phòng thi
                    </label>
                    <input
                      type="password"
                      className="input"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Nhập mật khẩu do giáo viên cung cấp..."
                      required
                    />
                  </div>
                )}

                <PreExamThemePicker
                  teacherThemeId={exam.exam_theme_id}
                  allowStudentTheme={exam.allow_student_theme !== false}
                  value={presentation}
                  onChange={setPresentation}
                />

                <button type="submit" disabled={starting} className="btn-accent w-full py-2.5">
                  {starting ? 'Đang khởi tạo phòng thi...' : 'Bắt đầu làm bài ngay'}
                </button>
              </form>
            )}
          </div>

          {submittedTab === 'overview' && exam.leaderboard_public && (
            <LeaderboardPanel
              shareCode={exam.share_code}
              examId={exam.id}
              initialMode={exam.leaderboard_mode}
              bountyPool={exam.bounty_pool}
            />
          )}
        </div>
      </Layout>
    );
  }

  // ==================== SUBMITTED (INSTANT SCORE + ANSWER DIFF) ====================
  if (phase === 'submitted' && result) {
    const access = String(result.review_access || '').toUpperCase();
    const canShowScore = access !== 'DISABLED' && result.score !== null && result.score !== undefined;
    const rawDetails =
      result.details && result.details.length > 0
        ? result.details
        : result.question_results || [];
    const canShowFull = canViewFullReview(result) && rawDetails.length > 0;

    const questionById = new Map<string, Question>();
    for (const q of questions) questionById.set(q.id, q);

    const maxScoreNum = (result.max_score_centi ?? 1000) / 100;
    const scorePct =
      canShowScore && maxScoreNum > 0
        ? Math.min(100, Math.round(((result.score || 0) / maxScoreNum) * 100))
        : 0;
    const showCelebration =
      canShowScore &&
      scorePct >= 80 &&
      graphicsSpec.enableConfetti &&
      !settings.lowSpecMode &&
      !settings.reduceMotion;

    const correctTotal = rawDetails.filter((d) => d.is_correct).length;
    const wrongTotal = rawDetails.filter(
      (d) => !d.is_correct && d.question_type !== 'ESSAY'
    ).length;
    const essayTotal = rawDetails.filter((d) => d.question_type === 'ESSAY').length;

    const filteredDetails = rawDetails.filter((d) => {
      if (reviewFilter === 'correct') return d.is_correct;
      if (reviewFilter === 'wrong') return !d.is_correct;
      return true;
    });

    const submissionServerId = !queuedOfflineMeta ? result.submission_id || result.id : '';

    const handleSyncAllWrongToNotebook = async () => {
      if (!isAuthenticated) {
        toast.info('Vui lòng đăng nhập để lưu câu sai vào Sổ tay câu sai.');
        return;
      }
      if (!submissionServerId) {
        toast.info('Bài nộp ngoại tuyến sẽ đồng bộ câu sai sau khi có kết nối mạng.');
        return;
      }
      setSyncingAllMistakes(true);
      try {
        const res = await syncSubmissionMistakes(submissionServerId);
        const nextMap: Record<number, boolean> = { ...syncedMistakeIndices };
        rawDetails.forEach((item, idx) => {
          if (!item.is_correct && item.question_type !== 'ESSAY') {
            nextMap[idx] = true;
          }
        });
        setSyncedMistakeIndices(nextMap);
        toast.success(
          `Đã lưu ${res.added_count} câu sai mới vào Sổ tay (${res.existing_count} câu đã có sẵn).`
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không thể lưu câu sai vào Sổ tay.');
      } finally {
        setSyncingAllMistakes(false);
      }
    };

    const handleSyncSingleWrong = async (questionIdx: number) => {
      if (!isAuthenticated) {
        toast.info('Vui lòng đăng nhập để lưu câu sai vào Sổ tay.');
        return;
      }
      if (!submissionServerId) {
        toast.info('Cần kết nối mạng để đồng bộ câu sai lên Sổ tay.');
        return;
      }
      setSyncingSingleMistakeIdx(questionIdx);
      try {
        const res = await syncSubmissionMistakes(submissionServerId, [questionIdx]);
        setSyncedMistakeIndices((prev) => ({ ...prev, [questionIdx]: true }));
        toast.success(
          res.added_count > 0
            ? 'Đã lưu câu sai vào Sổ tay ôn tập ngắt quãng!'
            : 'Câu này đã có sẵn trong Sổ tay câu sai của bạn.'
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không thể lưu câu sai lúc này.');
      } finally {
        setSyncingSingleMistakeIdx(null);
      }
    };

    const handleReviewWrongOnly = async () => {
      if (isAuthenticated && submissionServerId) {
        setSyncingAllMistakes(true);
        try {
          await syncSubmissionMistakes(submissionServerId);
        } catch {
          // still open spaced repetition view
        } finally {
          setSyncingAllMistakes(false);
        }
        navigate('/exams?tab=history&spaced=1');
        return;
      }
      setReviewFilter('wrong');
    };

    return (
      <Layout>
        <div
          className="exam-room-shell mx-auto max-w-3xl space-y-6"
          data-exam-theme={presentation.themeSkinKey}
          data-celebration-fx={presentation.celebrationFx}
        >
          {/* Score Hero Card */}
          <div
            data-celebration-fx={presentation.celebrationFx}
            className="card exam-celebration-hero relative overflow-hidden p-6 text-center sm:p-8"
          >
            {showCelebration && (
              <div className="pointer-events-none absolute inset-x-0 top-12 flex justify-center" aria-hidden="true">
                {CONFETTI_PIECES.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ opacity: 1, x: 0, y: 0, scale: 0.7, rotate: 0 }}
                    animate={{ opacity: 0, x: p.x, y: p.y, scale: 1.1, rotate: p.rotate }}
                    transition={{ duration: 1.25, delay: p.delay, ease: 'easeOut' }}
                    className="absolute h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: p.color }}
                  />
                ))}
              </div>
            )}

            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold text-ink">
              {showCelebration ? 'Xuất sắc! Đã hoàn thành bài thi' : 'Đã nộp bài thành công!'}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {result.message || `Thí sinh: ${studentName}`}
            </p>

            {/* Authoritative Server MLC Reward Outcome (Logged-in Accounts) */}
            {isAuthenticated && result.mlc_reward && (
              <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50/75 px-4 py-2 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-200">
                <Coins className="h-4 w-4 shrink-0 text-amber-500" />
                {result.mlc_reward.total_awarded_mlc > 0 ? (
                  <span>
                    Nhận <strong className="font-mono">+{result.mlc_reward.total_awarded_mlc} MLC</strong>
                    {result.mlc_reward.top1_bounty_mlc > 0 && (
                      <> (gồm <strong className="font-mono">+{result.mlc_reward.top1_bounty_mlc} MLC</strong> thưởng chạm Top 1!)</>
                    )}
                    {' '}· Hạn mức còn lại hôm nay:{' '}
                    <span className="font-mono font-semibold">{result.mlc_reward.daily_remaining} MLC</span>
                  </span>
                ) : result.mlc_reward.reason === 'DAILY_CAP_REACHED' ? (
                  <span>Bạn đã đạt trần thưởng {result.mlc_reward.daily_cap} MLC hôm nay — kết quả điểm vẫn được lưu đầy đủ.</span>
                ) : result.mlc_reward.reason === 'NO_PERSONAL_BEST_IMPROVEMENT' ? (
                  <span>Phá kỷ lục cá nhân trên đề này ở lần sau để nhận thêm phần MLC chênh lệch!</span>
                ) : (
                  <span>Kết quả bài thi đã được ghi nhận an toàn.</span>
                )}
              </div>
            )}

            {/* Non-blocking Dismissible Login Invite for Unauthenticated Submissions */}
            {!isAuthenticated && !guestInviteDismissed && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-300/60 bg-accent-50/70 px-4 py-3 text-left text-xs dark:border-accent-800/60 dark:bg-accent-950/35">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    Đăng nhập để lưu lịch sử làm bài vĩnh viễn và nhận thưởng MLC!
                  </p>
                  <p className="mt-0.5 text-ink-muted">
                    Kết quả lượt thi này đã được ghi nhận lên bảng xếp hạng. Tạo tài khoản miễn phí để lưu sổ câu sai và tích xu mua giao diện.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Link
                    to="/login"
                    state={{ from: `/exam/${encodedCode}` }}
                    className="btn-accent px-3 py-1.5 text-xs"
                  >
                    Đăng nhập ngay
                  </Link>
                  <button
                    type="button"
                    onClick={() => setGuestInviteDismissed(true)}
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                    aria-label="Đóng gợi ý đăng nhập"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {queuedOfflineMeta && (
              <div className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <WifiOff className="h-4 w-4 shrink-0" />
                Mạng đang chập chờn — bài làm của bạn đã được lưu an toàn trên thiết bị và sẽ tự động nộp khi có mạng trở lại.
              </div>
            )}

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface-muted/60 p-4">
                <p className="text-xs font-medium text-ink-muted">Tổng điểm</p>
                <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-accent-600 dark:text-accent-400">
                  {canShowScore
                    ? `${formatScore(result.score || 0)}/${formatCenti(result.max_score_centi ?? 1000)}`
                    : 'Đang ẩn'}
                </p>
                {canShowScore && maxScoreNum > 0 && (
                  <p className="mt-1 text-xs font-semibold text-ink-secondary">Đạt {scorePct}%</p>
                )}
              </div>

              <div className="rounded-xl border border-line bg-surface-muted/60 p-4">
                <p className="text-xs font-medium text-ink-muted">Kết quả đúng / sai</p>
                {rawDetails.length > 0 && access !== 'DISABLED' ? (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <span className="badge-success font-mono font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {correctTotal} đúng
                    </span>
                    <span className="badge-danger font-mono font-semibold">
                      <XCircle className="h-3.5 w-3.5" /> {wrongTotal} sai
                    </span>
                    {essayTotal > 0 && (
                      <span className="badge-neutral font-mono">{essayTotal} tự luận</span>
                    )}
                  </div>
                ) : (
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {result.correct_count ?? '—'}/{result.total_questions}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-line bg-surface-muted/60 p-4">
                <p className="text-xs font-medium text-ink-muted">Thời gian & Trạng thái</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                  {formatDurationSeconds(result.time_spent_seconds || 0)}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-accent-600 dark:text-accent-400">
                  {result.status === 'PENDING_MANUAL_REVIEW'
                    ? 'Chờ giáo viên chấm tự luận'
                    : result.status === 'GRADING_AI'
                    ? 'Đang chấm bài'
                    : 'Đã chấm hoàn tất'}
                </p>
              </div>
            </div>

            {/* Visual Accuracy Bar */}
            {rawDetails.length > 0 && access !== 'DISABLED' && (
              <div className="mt-4 space-y-1.5 text-left">
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Tỉ lệ hoàn thành chính xác</span>
                  <span className="font-mono font-semibold text-ink">
                    {correctTotal}/{rawDetails.length} câu
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="bg-emerald-500 transition-all"
                    style={{ width: `${(correctTotal / rawDetails.length) * 100}%` }}
                  />
                  <div
                    className="bg-rose-500 transition-all"
                    style={{ width: `${(wrongTotal / rawDetails.length) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {access !== 'DISABLED' && result.section_scores && result.section_scores.length > 0 && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {result.section_scores.map((ss) => (
                  <div
                    key={ss.section}
                    className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-xs"
                  >
                    <span className="text-ink-secondary">{ss.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-ink">
                      {formatCenti(ss.score_centi)}/{formatCenti(ss.max_score_centi)}đ
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {wrongTotal > 0 && isAuthenticated && submissionServerId && (
                <button
                  type="button"
                  disabled={creatingRemedial}
                  onClick={() => {
                    if (!submissionServerId) return;
                    setCreatingRemedial(true);
                    void createRemedialExamFromSubmission(submissionServerId)
                      .then((res) => {
                        const code = res.share_code || res.exam_id;
                        toast.success(
                          `Đã tạo bộ đề ôn tập ${res.question_count} câu sai dành riêng cho bạn!`
                        );
                        if (code) {
                          navigate(`/exam/${encodeURIComponent(code)}`);
                        }
                      })
                      .catch((err) => {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : 'Không thể tạo bộ đề ôn câu sai lúc này.'
                        );
                      })
                      .finally(() => setCreatingRemedial(false));
                  }}
                  className="btn-accent text-xs font-semibold"
                >
                  {creatingRemedial ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Ôn lại các câu sai bằng AI
                </button>
              )}
              {wrongTotal > 0 && isAuthenticated && submissionServerId && (
                <button
                  type="button"
                  disabled={syncingAllMistakes}
                  onClick={() => void handleSyncAllWrongToNotebook()}
                  className="btn-secondary text-xs"
                >
                  {syncingAllMistakes ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5 text-accent-600" />
                  )}
                  Lưu tất cả câu sai vào Sổ tay
                </button>
              )}
              {wrongTotal > 0 && (
                <button
                  type="button"
                  disabled={syncingAllMistakes}
                  onClick={() => void handleReviewWrongOnly()}
                  className="btn-secondary text-xs"
                >
                  <Brain className="h-3.5 w-3.5" />
                  Ôn lại chỉ các câu sai
                </button>
              )}
              <Link to="/mistakes" className="btn-secondary text-xs">
                Xem Sổ tay câu sai
              </Link>
              <Link to="/exams" className="btn-primary text-xs">
                Làm đề khác
              </Link>
            </div>
          </div>

          {/* Post-Submit Navigation Tabs (Overview & Analysis vs Live Arena Leaderboard) */}
          {exam.leaderboard_public && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-line bg-surface-muted p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSubmittedTab('overview')}
                  className={`rounded-lg px-3.5 py-1.5 transition-colors ${
                    submittedTab === 'overview'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Phân tích & Chi tiết bài làm
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedTab('leaderboard')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors ${
                    submittedTab === 'leaderboard'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-500" />
                  Bảng xếp hạng Đấu trường
                </button>
              </div>
            </div>
          )}

          {/* Topic Strength / Weakness Breakdown */}
          {submittedTab === 'overview' && access !== 'DISABLED' && rawDetails.length > 0 && (() => {
            const bucketMap = new Map<string, { label: string; correct: number; total: number }>();
            for (const item of rawDetails) {
              const srcQ = questionById.get(item.question_id);
              const rawTag = (item.topic_tag || srcQ?.topic_tag || srcQ?.chapter || '').trim();
              const label = rawTag || SECTION_LABELS[item.section || srcQ?.section || 'PART_I'] || 'Kiến thức chung';
              const entry = bucketMap.get(label) || { label, correct: 0, total: 0 };
              entry.total += 1;
              if (item.is_correct) entry.correct += 1;
              bucketMap.set(label, entry);
            }
            const topicRows = Array.from(bucketMap.values())
              .map((r) => ({ ...r, pct: Math.round((r.correct / Math.max(1, r.total)) * 100) }))
              .sort((a, b) => a.pct - b.pct);
            if (topicRows.length === 0) return null;
            return (
              <section className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink">
                      Phân tích Điểm mạnh & Điểm yếu theo chuyên đề
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Xếp hạng từ chuyên đề cần củng cố ưu tiên đến chuyên đề bạn nắm vững nhất.
                    </p>
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {topicRows.map((row) => {
                    const tier =
                      row.pct >= 80
                        ? { label: 'Điểm mạnh', bar: 'bg-emerald-500', pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' }
                        : row.pct >= 50
                        ? { label: 'Cần củng cố', bar: 'bg-amber-500', pill: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' }
                        : { label: 'Ưu tiên ôn lại', bar: 'bg-rose-500', pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
                    return (
                      <div key={row.label} className="rounded-xl border border-line bg-surface-muted/35 p-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-ink">{row.label}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${tier.pill}`}>
                            {tier.label} · {row.pct}%
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                            <div className={`h-full rounded-full ${tier.bar}`} style={{ width: `${row.pct}%` }} />
                          </div>
                          <span className="font-mono text-[11px] text-ink-muted">
                            {row.correct}/{row.total}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {submittedTab === 'leaderboard' && exam.leaderboard_public && (
            <LeaderboardPanel
              shareCode={exam.share_code}
              examId={exam.id}
              initialMode={exam.leaderboard_mode}
              bountyPool={exam.bounty_pool}
            />
          )}

          {/* Instant Lightweight SVG Speed & Accuracy Analytics by Part (I-IV) + 1-Click Save Mistakes */}
          {submittedTab === 'overview' && access !== 'DISABLED' && rawDetails.length > 0 && (
            <PostExamSectionAnalytics
              details={rawDetails}
              questions={questions}
              timingsMs={timingsMs}
              wrongCount={wrongTotal}
              canSaveMistakes={isAuthenticated && Boolean(submissionServerId)}
              savingAllMistakes={syncingAllMistakes}
              onSaveAllWrong={() => void handleSyncAllWrongToNotebook()}
            />
          )}

          {/* Post-Exam Diagnostic Gap Analysis & 1-Click Practice */}
          {submittedTab === 'overview' && access !== 'DISABLED' && (
            <DiagnosticGapReportCard
              report={result.diagnostic_report}
              fallbackItems={rawDetails.map((d, idx) => {
                const srcQ = questionById.get(d.question_id);
                return {
                  question_id: d.question_id,
                  question_index: idx,
                  is_correct: d.is_correct,
                  question_type: d.question_type || srcQ?.question_type,
                  topic_tag: d.topic_tag || srcQ?.topic_tag,
                  cognitive_level: d.cognitive_level || srcQ?.cognitive_level,
                  time_spent_ms: d.time_spent_ms ?? timingsMs[d.question_id],
                };
              })}
              timingsMs={timingsMs}
              totalDurationMs={(result.time_spent_seconds || 0) * 1000}
              submissionId={submissionServerId || null}
              canCreateRemedial={isAuthenticated && Boolean(submissionServerId)}
            />
          )}

          {/* Instant Per-Question Answer Diff */}
          {submittedTab === 'overview' && canShowFull && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    So sánh đáp án chi tiết ({rawDetails.length} câu)
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Nhấn &ldquo;Hỏi AI giải thích câu này&rdquo; bên dưới từng câu nếu cần phân tích sâu.
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-line bg-surface p-1 text-xs">
                  {(
                    [
                      { id: 'all', label: `Tất cả (${rawDetails.length})` },
                      { id: 'wrong', label: `Câu sai (${rawDetails.length - correctTotal})` },
                      { id: 'correct', label: `Câu đúng (${correctTotal})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        reviewFilter === f.id
                          ? 'bg-accent-600 text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDetails.map((d) => {
                const origIdx = rawDetails.findIndex((x) => x.question_id === d.question_id);
                const matchedQ = questionById.get(d.question_id);
                const qt = d.question_type || matchedQ?.question_type || 'MCQ_SINGLE';
                const mergedContent = d.content || matchedQ?.content || '';
                const mergedOptions =
                  d.options && d.options.length > 0 ? d.options : matchedQ?.options || [];
                const mergedStatements: TrueFalseSubItem[] =
                  (d.true_false_items && d.true_false_items.length > 0 && d.true_false_items) ||
                  (d.statements && d.statements.length > 0 && d.statements) ||
                  matchedQ?.true_false_items ||
                  [];
                const studentShort = d.user_short_answer ?? d.short_answer ?? '';
                const acceptedList = d.accepted_answers || [];
                const isSurveyQuestion = d.max_points_centi === 0;
                const isStreaming = Boolean(streamingIds[d.question_id]);

                return (
                  <div
                    key={d.question_id}
                    className={`card space-y-3.5 p-5 ${
                      d.is_correct
                        ? 'border-l-4 border-l-emerald-500'
                        : qt === 'ESSAY'
                        ? 'border-l-4 border-l-accent-500'
                        : 'border-l-4 border-l-rose-500'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-6 items-center rounded-md bg-ink px-2 font-mono text-xs font-semibold text-ink-inverse">
                          Câu {origIdx + 1}
                        </span>
                        <span className="badge-neutral text-[11px]">
                          {qt === 'MCQ_SINGLE'
                            ? 'Trắc nghiệm'
                            : qt === 'TRUE_FALSE_GROUP'
                            ? 'Đúng / Sai'
                            : qt === 'SHORT_ANSWER'
                            ? 'Trả lời ngắn'
                            : 'Tự luận'}
                        </span>
                        {isSurveyQuestion && (
                          <span className="badge-neutral text-[11px]">
                            Câu khảo sát (không tính điểm)
                          </span>
                        )}
                      </div>

                      <span className={d.is_correct ? 'badge-success' : 'badge-danger'}>
                        {d.is_correct ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {isSurveyQuestion
                          ? d.is_correct
                            ? 'Đúng'
                            : 'Chưa đúng'
                          : `${formatCenti(d.awarded_points_centi ?? 0)}/${formatCenti(d.max_points_centi ?? 25)}đ`}
                      </span>
                    </div>

                    <RichQuestionContent
                      content={mergedContent}
                      imageUrl={d.image_url || matchedQ?.image_url}
                      mermaidDiagram={d.mermaid_diagram || matchedQ?.mermaid_diagram}
                      interactiveGraph={d.interactive_graph || matchedQ?.interactive_graph}
                      mediaBlocks={d.media_blocks || matchedQ?.media_blocks}
                      examSafe={false}
                      className="exam-question-stem font-medium text-ink"
                    />

                    {/* TYPE 1: MCQ_SINGLE Full Option Comparison */}
                    {qt === 'MCQ_SINGLE' && (
                      <div className="space-y-2">
                        {d.selected_index === null || d.selected_index === undefined ? (
                          <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                            Bạn chưa chọn phương án cho câu hỏi này.
                          </p>
                        ) : null}
                        <div className="grid gap-2 sm:grid-cols-2">
                          {mergedOptions.map((optText, oi) => {
                            const isCorrectOpt = d.correct_index === oi;
                            const isSelectedOpt = d.selected_index === oi;
                            const isWrongPick = isSelectedOpt && !isCorrectOpt;

                            let boxCls = 'border-line bg-surface text-ink-secondary';
                            let letterCls = 'border-line-strong bg-surface-muted text-ink-secondary';

                            if (isCorrectOpt) {
                              boxCls =
                                'border-emerald-500 bg-emerald-50/90 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/45 dark:text-emerald-100';
                              letterCls = 'border-emerald-600 bg-emerald-600 text-white';
                            } else if (isWrongPick) {
                              boxCls =
                                'border-rose-500 bg-rose-50/90 text-rose-950 dark:border-rose-600 dark:bg-rose-950/45 dark:text-rose-100';
                              letterCls = 'border-rose-600 bg-rose-600 text-white';
                            }

                            return (
                              <div
                                key={oi}
                                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${boxCls}`}
                              >
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${letterCls}`}
                                >
                                  {optionLetter(oi)}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <MathText text={optText} />
                                  <div className="mt-1 flex flex-wrap gap-1.5">
                                    {isCorrectOpt && isSelectedOpt && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                        <CheckCircle2 className="h-3 w-3" /> Bạn chọn đúng
                                      </span>
                                    )}
                                    {isCorrectOpt && !isSelectedOpt && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                        <CheckCircle2 className="h-3 w-3" /> Đáp án đúng
                                      </span>
                                    )}
                                    {isWrongPick && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                        <XCircle className="h-3 w-3" /> Bạn đã chọn
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* TYPE 2: TRUE_FALSE_GROUP a/b/c/d Diff */}
                    {qt === 'TRUE_FALSE_GROUP' && mergedStatements.length > 0 && (
                      <div className="space-y-2 text-sm">
                        {mergedStatements.map((it, si) => {
                          const selectedMap = d.tf_answers || d.selected_statements || {};
                          const correctMap = d.tf_correct_map || d.correct_statements || {};
                          const userAns = selectedMap[it.id];
                          const expected =
                            typeof correctMap[it.id] === 'boolean'
                              ? correctMap[it.id]
                              : it.is_true;
                          const ok = userAns !== undefined && userAns === expected;
                          return (
                            <div
                              key={it.id}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                                ok
                                  ? 'border-emerald-400 bg-emerald-50/75 dark:border-emerald-800 dark:bg-emerald-950/35'
                                  : 'border-rose-400 bg-rose-50/75 dark:border-rose-800 dark:bg-rose-950/35'
                              }`}
                            >
                              <div className="min-w-0 flex-1 text-ink">
                                <strong className="mr-1.5 font-mono">
                                  {String.fromCharCode(97 + si)})
                                </strong>
                                <MathText text={it.content} />
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5 font-mono text-xs">
                                <span
                                  className={`rounded-md px-2 py-0.5 font-semibold ${
                                    ok
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-rose-600 text-white'
                                  }`}
                                >
                                  Bạn chọn: {userAns === undefined ? 'Trống' : userAns ? 'Đúng' : 'Sai'}
                                </span>
                                <span className="rounded-md border border-emerald-500/50 bg-surface px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                  Đáp án: {expected ? 'Đúng' : 'Sai'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* TYPE 3: SHORT_ANSWER 4-Box A50 Comparison */}
                    {qt === 'SHORT_ANSWER' && (
                      <div className="grid gap-4 rounded-xl border border-line bg-surface-muted/40 p-4 sm:grid-cols-2">
                        <div>
                          <A50ShortAnswerInput
                            label="Bài làm của bạn"
                            value={studentShort}
                            readOnly
                            preview
                            showValidation={false}
                            size="sm"
                            status={d.is_correct ? 'correct' : 'wrong'}
                          />
                          {!studentShort && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                              Chưa điền đáp án
                            </p>
                          )}
                        </div>
                        <div>
                          <A50ShortAnswerInput
                            label="Đáp án đúng"
                            value={acceptedList[0] || ''}
                            readOnly
                            preview
                            showValidation={false}
                            size="sm"
                            status="correct"
                          />
                          {acceptedList.length > 1 && (
                            <p className="mt-1.5 text-xs text-ink-muted">
                              Các đáp án tương đương:{' '}
                              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                {acceptedList.join(' | ')}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TYPE 4: ESSAY Student Answer + Rubric */}
                    {qt === 'ESSAY' && (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-line bg-surface-muted/40 p-3.5 text-sm">
                          <p className="mb-1 text-xs font-semibold text-ink-muted">Bài làm của bạn:</p>
                          {d.essay_text ? (
                            <MathText text={d.essay_text} block className="reading-prose text-ink" />
                          ) : (
                            <p className="text-xs italic text-ink-muted">(Không có nội dung văn bản)</p>
                          )}
                          {d.essay_media_ids && d.essay_media_ids.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              {d.essay_media_ids.map((mid) => (
                                <a key={mid} href={`/api/media/${mid}`} target="_blank" rel="noreferrer">
                                  <img
                                    src={`/api/media/${mid}`}
                                    alt="Ảnh bài tự luận"
                                    className="h-24 rounded-lg border border-line object-cover"
                                  />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>

                        {d.essay_grading && (
                          <div className="space-y-2 rounded-xl border border-accent-300/60 bg-accent-50/40 p-4 text-xs dark:border-accent-800 dark:bg-accent-950/25">
                            <p className="font-semibold text-ink">
                              Kết quả đánh giá tự luận ({d.essay_grading.status} · {d.essay_grading.graded_by})
                            </p>
                            {d.essay_grading.notice && (
                              <p className="text-amber-700 dark:text-amber-300">{d.essay_grading.notice}</p>
                            )}
                            {d.essay_grading.criteria_breakdown.map((c, ci) => (
                              <div
                                key={ci}
                                className="flex justify-between gap-2 border-t border-line pt-1.5 text-ink-secondary"
                              >
                                <span>
                                  {c.description} — {c.comment}
                                </span>
                                <span className="font-mono font-semibold text-ink">
                                  {formatCenti(c.awarded_centi)}/{formatCenti(c.max_centi)}
                                </span>
                              </div>
                            ))}
                            {d.essay_grading.strengths.length > 0 && (
                              <p className="text-ink-secondary">
                                <strong>Điểm mạnh:</strong> {d.essay_grading.strengths.join('; ')}
                              </p>
                            )}
                            {d.essay_grading.mistakes.length > 0 && (
                              <p className="text-ink-secondary">
                                <strong>Lỗi cần sửa:</strong> {d.essay_grading.mistakes.join('; ')}
                              </p>
                            )}
                            {d.essay_grading.improvement_suggestions.length > 0 && (
                              <p className="text-ink-secondary">
                                <strong>Gợi ý cải thiện:</strong>{' '}
                                {d.essay_grading.improvement_suggestions.join('; ')}
                              </p>
                            )}
                            {d.essay_grading.teacher_comment && (
                              <p className="text-ink">
                                <strong>Nhận xét giáo viên:</strong> {d.essay_grading.teacher_comment}
                              </p>
                            )}
                          </div>
                        )}

                        {d.sample_answer && (
                          <div className="rounded-xl border border-emerald-300/60 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/25">
                            <strong className="text-emerald-800 dark:text-emerald-300">Đáp án mẫu:</strong>
                            <MathText text={d.sample_answer} block className="mt-1 text-ink" />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Teacher Explanation (if provided) */}
                    {(d.explanation || (d.explanation_media_blocks && d.explanation_media_blocks.length > 0)) && (
                      <div className="space-y-2.5 rounded-xl border border-line bg-surface-muted/60 p-3.5 text-sm">
                        {d.explanation && (
                          <div>
                            <strong className="text-ink">Lời giải chi tiết:</strong>{' '}
                            <MathText text={d.explanation} className="reading-prose text-ink-secondary" />
                          </div>
                        )}
                        {d.explanation_media_blocks && d.explanation_media_blocks.length > 0 && (
                          <QuestionMediaBlocksRenderer
                            blocks={d.explanation_media_blocks}
                            examSafe={false}
                          />
                        )}
                      </div>
                    )}

                    {/* OPT-IN ON-DEMAND AI EXPLANATION (v6 SSE Streaming + Stop + Continuation + Follow-up) */}
                    <div className="pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!d.is_correct && qt !== 'ESSAY' && isAuthenticated && submissionServerId && (
                          <button
                            type="button"
                            disabled={
                              Boolean(syncedMistakeIndices[origIdx]) ||
                              syncingSingleMistakeIdx === origIdx
                            }
                            onClick={() => void handleSyncSingleWrong(origIdx)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                              syncedMistakeIndices[origIdx]
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-line bg-surface text-ink-secondary hover:border-accent-500 hover:text-accent-600'
                            }`}
                          >
                            <BookmarkPlus className="h-3.5 w-3.5" />
                            {syncedMistakeIndices[origIdx]
                              ? 'Đã lưu vào Sổ tay'
                              : syncingSingleMistakeIdx === origIdx
                              ? 'Đang lưu...'
                              : 'Lưu câu sai vào Sổ tay'}
                          </button>
                        )}
                        {d.is_correct && (
                          <button
                            type="button"
                            onClick={() =>
                              handleExplainQuestion(d, mergedContent, mergedOptions, mergedStatements)
                            }
                            className="btn-secondary px-3 py-1.5 text-xs"
                          >
                            {isStreaming ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-600" />
                                Đang giải thích... (nhấn để dừng)
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3.5 w-3.5 text-accent-600 dark:text-accent-400" />
                                Hỏi AI giải thích thêm
                              </>
                            )}
                          </button>
                        )}
                        <Link
                          to="/shop?tab=utilities"
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-muted/50 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent-500 hover:text-accent-600"
                          title="Mở khóa thêm lượt giải thích AI Pro bằng MLC"
                        >
                          <Zap className="h-3 w-3 text-amber-500" />
                          AI Pro
                        </Link>
                      </div>

                      {!d.is_correct && (
                        <AiWrongExplainStreamPanel
                          examCode={exam.share_code}
                          buttonLabel="AI Giải thích câu sai"
                          requestPayload={{
                            exam_id: exam.id,
                            question_id: d.question_id,
                            wrong_option_id:
                              qt === 'MCQ_SINGLE'
                                ? typeof d.selected_index === 'number'
                                  ? `opt_${d.selected_index}`
                                  : 'unanswered'
                                : d.short_answer || 'wrong',
                            subject: exam.subject || '',
                            question_content: mergedContent,
                            question_type: qt,
                            options: mergedOptions,
                            selected_index: d.selected_index ?? null,
                            correct_index: d.correct_index ?? null,
                            selected_display_label:
                              typeof d.selected_index === 'number'
                                ? optionIndexToLetter(d.selected_index)
                                : null,
                            correct_display_label:
                              typeof d.correct_index === 'number'
                                ? optionIndexToLetter(d.correct_index)
                                : null,
                            true_false_items: mergedStatements,
                            tf_answers: d.tf_answers,
                            short_answer: d.short_answer,
                            accepted_answers: d.accepted_answers,
                            essay_text: d.essay_text,
                            sample_answer: d.sample_answer,
                          }}
                        />
                      )}

                      {d.is_correct && aiExplanations[d.question_id] !== undefined && (
                        <div className="mt-3 rounded-xl border border-accent-300/70 bg-accent-50/60 p-4 dark:border-accent-800 dark:bg-accent-950/35">
                          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-accent-700 dark:text-accent-300">
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Giải thích từ trợ lý AI</span>
                            {isStreaming && (
                              <span className="ml-1 inline-block h-2 w-2 animate-pulse rounded-full bg-accent-500" />
                            )}
                          </div>
                          {aiExplanations[d.question_id] ? (
                            <MarkdownRichBlock markdown={aiExplanations[d.question_id]} />
                          ) : (
                            <p className="text-xs text-ink-muted">Đang phân tích câu hỏi...</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {submittedTab === 'overview' && exam.leaderboard_public && (
            <LeaderboardPanel
              shareCode={exam.share_code}
              examId={exam.id}
              initialMode={exam.leaderboard_mode}
              bountyPool={exam.bounty_pool}
            />
          )}
        </div>
      </Layout>
    );
  }

  // ==================== TAKING EXAM ====================
  const defaultSections: ExamSection[] = ['PART_I', 'PART_II', 'PART_III', 'PART_IV'];
  const sections: ExamSection[] = [
    ...(sectionOrder.length > 0 ? sectionOrder : defaultSections),
  ];
  for (const s of defaultSections) {
    if (!sections.includes(s)) sections.push(s);
  }
  const getDisplayNum = (localIdx: number, globalIdx: number) =>
    restartNumberingPerPart ? localIdx + 1 : globalIdx + 1;

  const jumpToQuestion = (idx: number) => {
    setFocusedIdx(idx);
    if (idx >= visibleQuestionWindow) {
      setVisibleQuestionWindow(idx + 30);
    }
    setSheetOpen(false);
    setTimeout(() => {
      document.getElementById(`exam-q-${idx}`)?.scrollIntoView({
        behavior: graphicsSpec.enableTransitions ? 'smooth' : 'auto',
        block: 'center',
      });
    }, 10);
  };

  return (
    <Layout>
      <div
        className={`exam-room-shell space-y-5 pb-20 lg:pb-0 ${focusMode ? 'mx-auto max-w-6xl px-2 pt-2' : ''}`}
        style={compiledExamTheme.css_vars as React.CSSProperties}
        data-exam-theme={compiledExamTheme.skin_key}
        data-answer-fx={compiledExamTheme.answer_fx}
        data-transition-fx={compiledExamTheme.transition_fx}
        data-timer-skin={compiledExamTheme.timer_skin}
        data-exam-skin={activeExamSkin || compiledExamTheme.data_exam_skin || undefined}
      >
        {/* Sticky Top Control Bar */}
        <div className="card sticky top-2 z-30 flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-sm">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-ink">
              {exam.title}
              {subExamCode && (
                <span className="ml-2 font-mono text-xs text-accent-600 dark:text-accent-400">
                  Mã đề {subExamCode}
                </span>
              )}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="tabular-nums">
                Đã làm: <strong className="text-ink">{answeredCount}/{questions.length}</strong>
              </span>
              {totalScoreCenti !== null && totalScoreCenti > 0 && (
                <span className="font-mono">
                  Tổng: <strong className="text-ink">{formatCenti(totalScoreCenti)}đ</strong>
                </span>
              )}
              {(() => {
                const pill = formatBountyPrizeSummary(exam.bounty_pool);
                if (!pill || !pill.active) return null;
                return (
                  <span
                    title={pill.detail}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300"
                  >
                    <Coins className="h-3 w-3 text-amber-500" />
                    {pill.label}
                  </span>
                );
              })()}
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  <WifiOff className="h-3 w-3 shrink-0" /> Mạng đang chập chờn — bài làm của bạn đã được lưu an toàn trên thiết bị và sẽ tự động nộp khi có mạng trở lại.
                </span>
              ) : lastSavedAt ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Save className="h-3 w-3" /> Đã lưu nháp tự động
                </span>
              ) : null}
              {examMode !== 'PRACTICE' && exam.anti_cheat_config?.enabled !== false && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    tabSwitches > 0
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  }`}
                  title="Hệ thống giám sát minh bạch ghi nhận chuyển tab, rời cửa sổ hoặc thoát toàn màn hình"
                >
                  <ShieldAlert className="h-3 w-3 shrink-0" />
                  Giám sát: {tabSwitches}
                  {exam.anti_cheat_config?.max_violations &&
                  exam.anti_cheat_config.max_violations > 0
                    ? `/${exam.anti_cheat_config.max_violations}`
                    : ''}{' '}
                  cảnh báo
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleFocusMode}
              className={`px-2.5 py-1.5 text-xs ${
                focusMode ? 'btn-accent' : 'btn-secondary'
              }`}
              title={
                focusMode
                  ? 'Thoát chế độ thi tập trung'
                  : 'Ẩn thanh bên và mở rộng không gian đề thi'
              }
            >
              {focusMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {focusMode ? 'Thoát tập trung' : 'Tập trung'}
              </span>
            </button>
            {exam.leaderboard_public && (
              <button
                type="button"
                onClick={() => setArenaLeaderboardOpen((v) => !v)}
                className={`px-2.5 py-1.5 text-xs ${
                  arenaLeaderboardOpen ? 'btn-accent' : 'btn-secondary'
                }`}
                title="Xem Bảng xếp hạng Đấu trường trực tiếp"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span className="hidden md:inline">BXH</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setScratchpadOpen(true)}
              className="btn-secondary px-2.5 py-1.5 text-xs"
              title="Mở bảng nháp vẽ tay"
            >
              <PenTool className="h-3.5 w-3.5" /> Nháp
            </button>
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  document.exitFullscreen?.().catch(() => {});
                } else {
                  document.documentElement.requestFullscreen?.().catch(() => {});
                }
              }}
              className={`px-2.5 py-1.5 text-xs ${
                examMode !== 'PRACTICE' && !isFullscreen
                  ? 'btn-secondary inline-flex'
                  : 'btn-ghost hidden sm:inline-flex'
              }`}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Vào chế độ toàn màn hình'}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              {examMode !== 'PRACTICE' && !isFullscreen && (
                <span className="hidden sm:inline">Toàn màn hình</span>
              )}
            </button>

            <ExamTimerDisplay
              isUnlimitedTime={isUnlimitedTime}
              startedAtClientMs={timerConfig.startedAtClientMs}
              expiresAtClientMs={expiresAtClientMs}
              timerAnchor={timerConfig.anchor}
              initialRemainingSec={timerConfig.initialRemainingSec}
              initialElapsedSec={timerConfig.initialElapsedSec}
              remainingSecRef={remainingSecRef}
              elapsedSecRef={elapsedSecRef}
              onHeartbeat={handleTimerHeartbeat}
              onExpire={handleTimerExpire}
            />

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              disabled={submitting}
              className="btn-accent text-xs"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang nộp bài...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" /> Nộp bài
                </>
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Live Arena Leaderboard Panel during Exam Taking */}
        {arenaLeaderboardOpen && exam.leaderboard_public && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setArenaLeaderboardOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              Ẩn BXH
            </button>
            <LeaderboardPanel
              shareCode={exam.share_code}
              examId={exam.id}
              initialMode={exam.leaderboard_mode}
              bountyPool={exam.bounty_pool}
            />
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              Không thể nộp bài: {submitError} (bài làm của bạn vẫn được lưu an toàn).
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitExam(false)}
                className="btn-accent min-h-[28px] px-3 py-1 text-xs font-semibold"
              >
                Thử nộp lại
              </button>
              <button
                type="button"
                onClick={() => setSubmitError(null)}
                className="shrink-0 font-semibold underline"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        {examMode !== 'PRACTICE' &&
          exam.anti_cheat_config?.enabled !== false &&
          exam.anti_cheat_config?.require_fullscreen &&
          !isFullscreen && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-300 bg-accent-50/70 px-4 py-2.5 text-xs text-accent-900 dark:border-accent-800 dark:bg-accent-950/40 dark:text-accent-200">
              <span className="inline-flex items-center gap-2 font-medium">
                <Maximize2 className="h-4 w-4 shrink-0" />
                Bài thi chính thức yêu cầu chế độ Toàn màn hình để hạn chế xao nhãng.
              </span>
              <button
                type="button"
                onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
                className="btn-accent min-h-[30px] px-3 py-1 text-xs font-semibold"
              >
                Vào Toàn màn hình
              </button>
            </div>
          )}

        {sessionConflictMsg && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-100">
            <span className="font-semibold">{sessionConflictMsg}</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Tải lại để đồng bộ phiên
            </button>
          </div>
        )}

        {antiCheatWarning && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <span>
              {antiCheatWarning}
              {exam.anti_cheat_config?.max_violations
                ? ` (${tabSwitches}/${exam.anti_cheat_config.max_violations} lần)`
                : ` (Đã ghi nhận ${tabSwitches} lần)`}
            </span>
            <button
              type="button"
              onClick={() => setAntiCheatWarning(null)}
              className="shrink-0 font-semibold underline"
            >
              Đã hiểu
            </button>
          </div>
        )}

        <div className="relative grid gap-6 lg:grid-cols-[1fr_270px]">
          {/* Subtle diagonal identity watermark overlay (configurable per-exam, never blocks clicks) */}
          {examMode !== 'PRACTICE' &&
            exam.anti_cheat_config?.enabled !== false &&
            (exam.anti_cheat_config as AntiCheatConfigV8 | undefined)?.show_watermark !== false && (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-[15] grid grid-cols-2 gap-12 overflow-hidden opacity-[0.045] select-none sm:grid-cols-3"
              >
                {Array.from({ length: 12 }).map((_, wi) => (
                  <div
                    key={wi}
                    className="flex items-center justify-center -rotate-24 font-mono text-xs font-bold whitespace-nowrap text-ink"
                  >
                    {studentName || user?.full_name || 'Thí sinh'} ·{' '}
                    {(user?.id || attemptId || examCode).slice(0, 8).toUpperCase()}
                  </div>
                ))}
              </div>
            )}

          <div
            className={`relative z-[16] space-y-6 ${
              examMode !== 'PRACTICE' &&
              exam.anti_cheat_config?.enabled !== false &&
              exam.anti_cheat_config?.block_copy_context !== false
                ? 'select-none [&_input]:select-text [&_textarea]:select-text'
                : ''
            }`}
          >
            {(() => {
              const hasRichSections =
                customSections.length > 0 &&
                customSections.some((s) =>
                  s.question_ids.some((qid) => questions.some((q) => q.id === qid))
                );
              const renderGroups: Array<{
                key: string;
                title: string;
                description?: string;
                allItems: Array<{ q: Question; idx: number }>;
              }> = hasRichSections
                ? customSections
                    .map((s) => ({
                      key: s.id,
                      title: s.title,
                      description: s.description,
                      allItems: questions
                        .map((q, idx) => ({ q, idx }))
                        .filter(
                          ({ q }) =>
                            s.question_ids.includes(q.id) ||
                            (q as Question & { section_id?: string | null }).section_id === s.id
                        ),
                    }))
                    .filter((g) => g.allItems.length > 0)
                : sections
                    .map((sec) => ({
                      key: sec,
                      title: SECTION_LABELS[sec],
                      description: undefined,
                      allItems: questions
                        .map((q, idx) => ({ q, idx }))
                        .filter(({ q }) => (q.section || 'PART_I') === sec),
                    }))
                    .filter((g) => g.allItems.length > 0);

              return renderGroups.map((group) => {
                const allSectionItems = group.allItems;
                const items =
                  questions.length >= 50
                    ? allSectionItems.filter(
                        ({ idx }) => idx < visibleQuestionWindow || Math.abs(idx - focusedIdx) <= 8
                      )
                    : allSectionItems;
                if (items.length === 0) return null;
                return (
                  <section key={group.key} className="space-y-4">
                    {!hideGroupTitles && (
                      <div className="rounded-xl border border-accent-200 bg-accent-50/70 px-4 py-2.5 text-sm font-semibold text-accent-900 dark:border-accent-900/60 dark:bg-accent-950/35 dark:text-accent-200">
                        <div>
                          {group.title} ({allSectionItems.length} câu)
                        </div>
                        {group.description && (
                          <p className="mt-0.5 text-xs font-normal text-ink-muted">
                            {group.description}
                          </p>
                        )}
                      </div>
                    )}

                    {items.map(({ q, idx }, localIdx) => {
                      const qt = q.question_type || 'MCQ_SINGLE';
                      const fb = practiceFeedback[q.id];
                      const soc = socraticHints[q.id];
                      const nextHintStep = (soc?.hints.length || 0) + 1;
                      const prevPassageId = localIdx > 0 ? items[localIdx - 1]?.q.passage_id : null;
                      const pgObj =
                        q.passage_id && q.passage_id !== prevPassageId
                          ? passageGroups.find((p) => p.id === q.passage_id) || null
                          : null;
                      const passageObj =
                        q.passage_id && q.passage_id !== prevPassageId
                          ? passages.find((p) => p.id === q.passage_id) ||
                            (pgObj
                              ? {
                                  id: pgObj.id,
                                  title: pgObj.title,
                                  content: pgObj.passage_content,
                                  media_urls: pgObj.media_urls,
                                }
                              : null)
                          : null;
                      const passageRangeLabel = (() => {
                        if (!passageObj) return '';
                        const linkedNums = items
                          .map((entry, li) =>
                            entry.q.passage_id === passageObj.id
                              ? getDisplayNum(li, entry.idx)
                              : null
                          )
                          .filter((n): n is number => n !== null);
                        if (linkedNums.length <= 1) return '';
                        return `Câu ${linkedNums[0]} – ${linkedNums[linkedNums.length - 1]}`;
                      })();

                    return (
                      <React.Fragment key={q.id}>
                        {passageObj && (
                          <div className="rounded-2xl border border-accent-300/60 bg-accent-50/40 p-4 sm:p-5 dark:border-accent-800/60 dark:bg-accent-950/25">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-semibold text-accent-800 dark:text-accent-300">
                                <BookOpen className="h-4 w-4 shrink-0" />
                                <span>{passageObj.title || 'Ngữ liệu đọc hiểu'}</span>
                              </div>
                              {passageRangeLabel && (
                                <span className="badge-accent font-mono text-[11px]">
                                  {passageRangeLabel}
                                </span>
                              )}
                            </div>
                            <div className="reading-prose text-sm leading-relaxed text-ink">
                              <MathText text={passageObj.content} block />
                            </div>
                            {Array.isArray(passageObj.media_urls) &&
                              passageObj.media_urls.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                  {passageObj.media_urls.map((url, mi) => (
                                    <img
                                      key={mi}
                                      src={url}
                                      alt={`Hình minh họa ngữ liệu ${mi + 1}`}
                                      className="max-h-64 rounded-lg border border-line object-contain"
                                    />
                                  ))}
                                </div>
                              )}
                          </div>
                        )}
                        <div
                          id={`exam-q-${idx}`}
                          onClick={() => setFocusedIdx(idx)}
                          className={`card exam-q-card scroll-mt-24 space-y-4 p-5 ${
                            idx === focusedIdx ? 'exam-q-focused border-accent-500' : ''
                          }`}
                        >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex h-6 items-center rounded-md bg-ink px-2 font-mono text-xs font-semibold text-ink-inverse">
                              Câu {getDisplayNum(localIdx, idx)}
                            </span>
                            {q.points_centi === 0 ? (
                              <span className="badge-neutral text-[11px]">
                                Câu khảo sát (không tính điểm)
                              </span>
                            ) : typeof q.points_centi === 'number' && q.points_centi > 0 ? (
                              <span className="font-mono text-xs text-ink-muted">
                                ({formatCenti(q.points_centi)}đ)
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {examMode === 'PRACTICE' && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSocraticHint(q);
                                  }}
                                  disabled={soc?.loading || (soc && !soc.hasNext) || nextHintStep > 3}
                                  className="btn-secondary px-2.5 py-1 text-xs"
                                >
                                  <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                                  {soc?.loading
                                    ? 'Đang suy nghĩ...'
                                    : nextHintStep > 3 || (soc && !soc.hasNext)
                                    ? 'Đã đủ gợi ý'
                                    : `💡 Gợi ý từng bước (${nextHintStep}/3)`}
                                </button>
                                {qt !== 'ESSAY' && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCheckPractice(q);
                                    }}
                                    className="btn-secondary px-2.5 py-1 text-xs"
                                  >
                                    Kiểm tra
                                  </button>
                                )}
                              </>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFlag(q.id);
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${
                                flaggedMap[q.id]
                                  ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'border-line text-ink-muted hover:text-ink'
                              }`}
                            >
                              <Bookmark className="h-3 w-3" />{' '}
                              {flaggedMap[q.id] ? 'Đã gắn cờ' : 'Gắn cờ'}
                            </button>
                          </div>
                        </div>

                        <RichQuestionContent
                          content={q.content}
                          imageUrl={q.image_url}
                          mermaidDiagram={q.mermaid_diagram}
                          interactiveGraph={q.interactive_graph}
                          mediaBlocks={q.media_blocks}
                          examSafe={true}
                          className="exam-question-stem font-medium text-ink"
                        />

                        {/* PART I: MCQ */}
                        {qt === 'MCQ_SINGLE' && (
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {q.options.map((optText, dispIdx) => {
                              const origIdx = q.option_order?.[dispIdx] ?? dispIdx;
                              const selected = answerState.mcq[q.id] === origIdx;
                              return (
                                <button
                                  key={`${q.id}-${dispIdx}`}
                                  type="button"
                                  onClick={() => {
                                    playSfx('answer_select');
                                    setAnswerState((prev) => {
                                      const next = {
                                        ...prev,
                                        mcq: { ...prev.mcq, [q.id]: origIdx },
                                      };
                                      scheduleAutosave(next);
                                      return next;
                                    });
                                  }}
                                  className={`flex min-h-[50px] items-start gap-2.5 rounded-xl border px-4 py-3 text-left text-base transition-colors ${
                                    selected
                                      ? `${graphicsTier >= 2 ? 'exam-opt-selected-fx ' : ''}border-accent-500 bg-accent-50 text-ink dark:border-accent-500 dark:bg-accent-950/45`
                                      : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                                  }`}
                                >
                                  <span
                                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-semibold ${
                                      selected
                                        ? 'border-accent-600 bg-accent-600 text-white'
                                        : 'border-line-strong bg-surface-muted text-ink'
                                    }`}
                                  >
                                    {optionLetter(dispIdx)}
                                  </span>
                                  <MathText text={optText} className="min-w-0 flex-1" />
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* PART II: TRUE/FALSE */}
                        {qt === 'TRUE_FALSE_GROUP' && (
                          <div className="space-y-2">
                            {(q.true_false_items || []).map((it, si) => {
                              const val = answerState.tf[q.id]?.[it.id];
                              return (
                                <div
                                  key={it.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base"
                                >
                                  <div className="min-w-0 flex-1 text-ink">
                                    <span className="mr-1.5 font-mono font-bold">
                                      {String.fromCharCode(97 + si)})
                                    </span>
                                    <MathText text={it.content} />
                                  </div>
                                  <div className="flex shrink-0 gap-1.5">
                                    {[
                                      {
                                        v: true,
                                        label: 'Đúng',
                                        activeCls: 'border-emerald-600 bg-emerald-600 text-white',
                                      },
                                      {
                                        v: false,
                                        label: 'Sai',
                                        activeCls: 'border-rose-600 bg-rose-600 text-white',
                                      },
                                    ].map((opt) => (
                                      <button
                                        key={String(opt.v)}
                                        type="button"
                                        onClick={() => {
                                          playSfx('answer_select');
                                          setAnswerState((prev) => {
                                            const next: AttemptAnswerState = {
                                              ...prev,
                                              tf: {
                                                ...prev.tf,
                                                [q.id]: {
                                                  ...(prev.tf[q.id] || {}),
                                                  [it.id]: opt.v,
                                                },
                                              },
                                            };
                                            scheduleAutosave(next);
                                            return next;
                                          });
                                        }}
                                        className={`min-h-[40px] min-w-[64px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                          val === opt.v
                                            ? opt.activeCls
                                            : 'border-line-strong bg-surface text-ink-secondary hover:bg-surface-muted'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* PART III: STRICT A50 4-BOX SHORT ANSWER */}
                        {qt === 'SHORT_ANSWER' && (
                          <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
                            <A50ShortAnswerInput
                              label="Điền đáp án trả lời ngắn (tối đa 4 ký tự)"
                              value={answerState.short[q.id] || ''}
                              unit={q.unit}
                              onChange={(val) => {
                                setAnswerState((prev) => {
                                  const next = {
                                    ...prev,
                                    short: { ...prev.short, [q.id]: val },
                                  };
                                  scheduleAutosave(next);
                                  return next;
                                });
                              }}
                            />
                          </div>
                        )}

                        {/* PART IV: ESSAY */}
                        {qt === 'ESSAY' && (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs text-ink-muted">
                                Hỗ trợ công thức toán (`$...$`) hoặc tải ảnh chụp bài viết tay
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setFormulaPadOpen((p) => ({ ...p, [q.id]: !p[q.id] }))
                                }
                                className="btn-ghost px-2 py-1 text-xs"
                              >
                                <Sigma className="h-3.5 w-3.5" /> Chèn công thức toán
                              </button>
                            </div>
                            {formulaPadOpen[q.id] && (
                              <Suspense
                                fallback={
                                  <p className="text-xs text-ink-muted">Đang mở bàn phím công thức...</p>
                                }
                              >
                                <LazyFormulaPad
                                  value=""
                                  onChange={(latex) => {
                                    if (!latex) return;
                                    setAnswerState((prev) => {
                                      const cur = prev.essayText[q.id] || '';
                                      const next = {
                                        ...prev,
                                        essayText: { ...prev.essayText, [q.id]: `${cur} $${latex}$` },
                                      };
                                      scheduleAutosave(next);
                                      return next;
                                    });
                                  }}
                                />
                              </Suspense>
                            )}
                            <textarea
                              className="input min-h-[130px] text-sm leading-relaxed"
                              placeholder="Trình bày lời giải chi tiết..."
                              value={answerState.essayText[q.id] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAnswerState((prev) => {
                                  const next = {
                                    ...prev,
                                    essayText: { ...prev.essayText, [q.id]: val },
                                  };
                                  scheduleAutosave(next);
                                  return next;
                                });
                              }}
                            />
                            {q.allow_essay_images !== false && (
                              <div className="space-y-2">
                                <label className="btn-secondary inline-flex cursor-pointer text-xs">
                                  <ImagePlus className="h-3.5 w-3.5" />
                                  {uploadingEssayImg === q.id
                                    ? 'Đang tải ảnh...'
                                    : 'Tải ảnh bài làm viết tay'}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handleUploadEssayImage(q.id, f);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {(answerState.essayMedia[q.id] || []).length > 0 && (
                                  <div className="flex flex-wrap gap-2">
                                    {(answerState.essayMedia[q.id] || []).map((img) => (
                                      <div key={img.id} className="relative">
                                        <img
                                          src={img.url}
                                          alt="Bài viết tay"
                                          className="h-20 w-20 rounded-lg border border-line object-cover"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAnswerState((prev) => {
                                              const next = {
                                                ...prev,
                                                essayMedia: {
                                                  ...prev.essayMedia,
                                                  [q.id]: (prev.essayMedia[q.id] || []).filter(
                                                    (x) => x.id !== img.id
                                                  ),
                                                },
                                              };
                                              scheduleAutosave(next);
                                              return next;
                                            });
                                          }}
                                          className="absolute -right-1.5 -top-1.5 rounded-full bg-rose-600 p-0.5 text-white"
                                          aria-label="Xóa ảnh"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Practice Socratic Hints */}
                        {soc && soc.hints.length > 0 && (
                          <div className="space-y-2 rounded-xl border border-amber-300/70 bg-amber-50/70 p-3.5 text-sm dark:border-amber-800 dark:bg-amber-950/30">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                              <Lightbulb className="h-3.5 w-3.5" /> Gợi ý tư duy từng bước
                            </p>
                            {soc.hints.map((h) => (
                              <div key={h.step} className="border-t border-amber-200/70 pt-2 first:border-t-0 first:pt-0 dark:border-amber-900/50">
                                <span className="mr-1.5 font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
                                  Bước {h.step}:
                                </span>
                                <MathText text={h.text} className="text-ink" />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Practice Check Feedback */}
                        {fb && (
                          <div
                            className={`rounded-xl border p-3.5 text-sm ${
                              fb.is_correct
                                ? 'border-emerald-300 bg-emerald-50/75 dark:border-emerald-800 dark:bg-emerald-950/30'
                                : 'border-amber-300 bg-amber-50/75 dark:border-amber-800 dark:bg-amber-950/30'
                            }`}
                          >
                            <p className="font-semibold text-ink">
                              {fb.is_correct ? 'Chính xác!' : 'Chưa đúng tối đa'} (
                              {formatCenti(fb.awarded_points_centi)}/{formatCenti(fb.max_points_centi)}đ)
                            </p>
                            {fb.hint && (
                              <p className="mt-1 text-ink-secondary">
                                <strong>Gợi ý:</strong> <MathText text={fb.hint} />
                              </p>
                            )}
                            {fb.explanation && (
                              <p className="mt-1 text-ink-secondary">
                                <strong>Giải thích:</strong> <MathText text={fb.explanation} />
                              </p>
                            )}
                          </div>
                        )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </section>
              );
              });
            })()}
            {questions.length >= 50 && visibleQuestionWindow < questions.length && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                <span className="text-ink-muted">
                  Đang hiển thị tối ưu {Math.min(visibleQuestionWindow, questions.length)}/{questions.length} câu hỏi
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleQuestionWindow((w) => Math.min(questions.length, w + 40))}
                  className="btn-secondary text-xs"
                >
                  Hiển thị thêm 40 câu
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleQuestionWindow(questions.length)}
                  className="btn-ghost text-xs"
                >
                  Hiển thị toàn bộ
                </button>
              </div>
            )}
          </div>

          <aside className="hidden lg:block">
            <div className="card sticky top-20 p-4">
              <A50AnswerSheet
                questions={questions}
                answerState={answerState}
                flaggedMap={flaggedMap}
                focusedIdx={focusedIdx}
                sectionOrder={sections}
                hideGroupTitles={hideGroupTitles}
                restartNumberingPerPart={restartNumberingPerPart}
                onJump={jumpToQuestion}
                onSubmit={() => setConfirmSubmitOpen(true)}
                submitting={submitting}
              />
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Bottom Sheet */}
      <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div
          className={`overflow-hidden rounded-t-2xl border-t border-line bg-surface shadow-2xl ${
            sheetOpen ? 'max-h-[75vh]' : 'max-h-[54px]'
          }`}
        >
          <button
            type="button"
            onClick={() => setSheetOpen((o) => !o)}
            className="flex w-full items-center justify-between px-4 py-3 text-xs font-medium text-ink"
          >
            <span>
              Phiếu trả lời: <strong>{answeredCount}/{questions.length}</strong>
            </span>
            {sheetOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {sheetOpen && (
            <div className="px-4 pb-5">
              <A50AnswerSheet
                questions={questions}
                answerState={answerState}
                flaggedMap={flaggedMap}
                focusedIdx={focusedIdx}
                sectionOrder={sections}
                hideGroupTitles={hideGroupTitles}
                restartNumberingPerPart={restartNumberingPerPart}
                onJump={jumpToQuestion}
                onSubmit={() => {
                  setSheetOpen(false);
                  setConfirmSubmitOpen(true);
                }}
                submitting={submitting}
              />
            </div>
          )}
        </div>
      </div>

      <Suspense fallback={null}>
        <LazyScratchpad open={scratchpadOpen} onClose={() => setScratchpadOpen(false)} />
      </Suspense>

      <ConfirmModal
        open={confirmSubmitOpen}
        destructive={false}
        title="Xác nhận nộp bài thi?"
        description={`Bạn đã hoàn thành ${answeredCount}/${questions.length} câu hỏi. Chắc chắn muốn nộp bài ngay?`}
        confirmLabel="Nộp bài ngay"
        loading={submitting}
        onConfirm={() => handleSubmitExam(false)}
        onClose={() => setConfirmSubmitOpen(false)}
      />
    </Layout>
  );
}
