import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  HardDriveDownload,
  HelpCircle,
  Layers,
  LineChart as LineChartIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Share2,
  Sliders,
  Sparkles,
  Timer,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthToken, saveLabProgress as saveLabProgressApi } from '@/lib/api';
import { getWasmSync } from '@/lib/wasmRuntime';
import { formatLabNumber } from '@/labs-catalog/expr';
import { clamp } from './labMath';
import {
  getLabProgress,
  removeSavedLabOffline,
  saveLabOffline,
  saveLabProgress,
} from '@/labs-catalog/offlineStore';
import {
  getLabSubjectMeta,
  LAB_DIFFICULTY_LABELS,
  LAB_ENGINE_LABELS,
  type LabCatalogItem,
} from '@/labs-catalog/types';
import type { UnifiedLabGroup } from '@/labs-catalog/unifiedLabs';
import { LAB_ENGINE_REGISTRY } from './engines';
import { VirtualMeasuringTools, type MeasuringToolId } from './VirtualMeasuringTools';

export interface LabWorkspaceShellProps {
  item: LabCatalogItem;
  unifiedGroup?: UnifiedLabGroup | null;
  onSelectMode?: (labId: string) => void;
  onSaveUnifiedOffline?: (group: UnifiedLabGroup) => Promise<void>;
  isOfflineSaved?: boolean;
  isInitiallyCompleted?: boolean;
  /** Compact inline mode for embedding inside Interactive Lesson Reader (Pillar 1–5 preserved). */
  embedded?: boolean;
  onOfflineChanged?: (labId: string, saved: boolean) => void;
  onCompletedChanged?: (labId: string) => void;
  onClose?: () => void;
}

const TIME_SCALE_OPTIONS: ReadonlyArray<0.25 | 0.5 | 1> = [0.25, 0.5, 1];

function substituteFormulaExpr(
  expr: string,
  params: Record<string, number>,
  specs: LabCatalogItem['preset_params']
): string {
  if (!expr) return '';
  const stepMap = new Map<string, number>();
  for (const s of specs) stepMap.set(s.key, s.step);
  return expr.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g, (token) => {
    if (token in params && Number.isFinite(params[token])) {
      const step = stepMap.get(token) ?? 0.1;
      const digits = step < 0.05 ? 2 : step < 1 ? 1 : 0;
      return formatLabNumber(params[token], digits);
    }
    return token;
  });
}

interface WorkspaceEvalResult {
  preset_scenarios: Array<{ id: string; label: string; values: Record<string, number> }>;
  completed_step_ids: string[];
  challenge_param_reached: boolean;
  live_readouts: Array<{ label: string; formatted: string; unit: string }>;
  chart_svg: string | null;
}

export const LabWorkspaceShell: React.FC<LabWorkspaceShellProps> = ({
  item,
  unifiedGroup = null,
  onSelectMode,
  onSaveUnifiedOffline,
  isOfflineSaved = false,
  isInitiallyCompleted = false,
  embedded = false,
  onOfflineChanged,
  onCompletedChanged,
  onClose,
}) => {
  const { isDark, settings, effectiveReducedMotion } = useTheme();
  const { tier: graphicsTier } = useGraphics();
  const audio = useAudioOptional();
  const { earnCoins, refreshWallet, triggerTaskCelebration } = useEconomy();
  const toast = useToast();
  const navigate = useNavigate();
  const shellRef = useRef<HTMLDivElement | null>(null);

  const defaultParams = useMemo(() => {
    const init: Record<string, number> = {};
    for (const p of item.preset_params) {
      init[p.key] = clamp(p.default, p.min, p.max);
    }
    return init;
  }, [item]);

  const paramBoundsMap = useMemo(() => {
    const map = new Map<string, { min: number; max: number }>();
    for (const p of item.preset_params) {
      map.set(p.key, { min: p.min, max: p.max });
    }
    return map;
  }, [item.preset_params]);

  const [params, setParams] = useState<Record<string, number>>(defaultParams);
  const [simPlaying, setSimPlaying] = useState(true);
  const [simTimeScale, setSimTimeScale] = useState<0.25 | 0.5 | 1>(1);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cssFullscreenFallback, setCssFullscreenFallback] = useState(false);
  const [simResetVersion, setSimResetVersion] = useState(0);
  const [manualStepIds, setManualStepIds] = useState<Set<string>>(new Set());
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizPassed, setQuizPassed] = useState(isInitiallyCompleted);
  const [savingOffline, setSavingOffline] = useState(false);
  const [savingGroupOffline, setSavingGroupOffline] = useState(false);
  const [activeSideTab, setActiveSideTab] = useState<'steps' | 'formulas' | 'quiz' | 'challenge'>('steps');
  const [activeTools, setActiveTools] = useState<Set<MeasuringToolId>>(new Set());

  // 1-Minute Quick Challenge State
  const [challengeStatus, setChallengeStatus] = useState<'idle' | 'running' | 'won' | 'timeout'>('idle');
  const [challengeSecLeft, setChallengeSecLeft] = useState(60);
  const [challengeAnswer, setChallengeAnswer] = useState<number | null>(null);
  const [challengeRewardMsg, setChallengeRewardMsg] = useState<string | null>(null);

  const manualStepList = useMemo(() => [...manualStepIds], [manualStepIds]);
  const workspaceEval = useMemo<WorkspaceEvalResult>(() => {
    try {
      return JSON.parse(
        getWasmSync().lab_workspace_eval_panel_json(
          JSON.stringify(item),
          JSON.stringify(params),
          JSON.stringify(manualStepList),
          isDark
        )
      ) as WorkspaceEvalResult;
    } catch {
      return {
        preset_scenarios: [],
        completed_step_ids: manualStepList,
        challenge_param_reached: true,
        live_readouts: [],
        chart_svg: null,
      };
    }
  }, [item, params, manualStepList, isDark]);

  const presetScenarios = workspaceEval.preset_scenarios;

  const toggleMeasuringTool = (tool: MeasuringToolId) => {
    setActiveTools((prev) => {
      const next = new Set(prev);
      if (next.has(tool)) next.delete(tool);
      else next.add(tool);
      return next;
    });
    audio?.playSfx('click');
  };

  // Challenge target step (first step with a numeric param check, if any)
  const challengeParamGoal = useMemo(
    () => item.guided_experiment_steps.find((s) => Boolean(s.check)) ?? null,
    [item.guided_experiment_steps]
  );
  const challengeParamReached = workspaceEval.challenge_param_reached;
  const challengeQuiz = item.interactive_micro_quiz[0] ?? null;

  useEffect(() => {
    setChallengeStatus('idle');
    setChallengeSecLeft(60);
    setChallengeAnswer(null);
    setChallengeRewardMsg(null);
  }, [item.id]);

  useEffect(() => {
    if (challengeStatus !== 'running') return;
    const timer = window.setInterval(() => {
      setChallengeSecLeft((sec) => {
        if (sec <= 1) {
          setChallengeStatus('timeout');
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challengeStatus]);

  const handleSubmitQuickChallenge = () => {
    if (challengeStatus !== 'running') return;
    if (!challengeParamReached) {
      toast.warning('Hãy chỉnh thông số trên mô phỏng đạt yêu cầu trước khi chốt đáp án!');
      return;
    }
    if (challengeQuiz && challengeAnswer !== challengeQuiz.answer_index) {
      audio?.playSfx('wrong');
      toast.error('Chưa chính xác! Hãy quan sát lại đồ thị/số liệu và chọn lại ngay trong thời gian còn lại.');
      return;
    }
    setChallengeStatus('won');
    audio?.playSfx('levelup');
    triggerTaskCelebration();
    const dayKey = new Date().toISOString().slice(0, 10);
    const earnRes = earnCoins('lab_challenge', {
      idempotencyKey: `lab_challenge:${item.id}:${dayKey}`,
      metadata: { target_id: item.id, lab_id: item.id, elapsed_sec: 60 - challengeSecLeft },
    });
    if (earnRes.awarded > 0) {
      setChallengeRewardMsg(`Hoàn thành trong ${60 - challengeSecLeft} giây! Nhận thưởng +${earnRes.awarded} MLC.`);
    } else {
      setChallengeRewardMsg(
        `Hoàn thành trong ${60 - challengeSecLeft} giây! (Đã đạt hạn mức thưởng cho bài này hôm nay theo quy tắc chống lạm phát).`
      );
    }
    onCompletedChanged?.(item.id);
  };

  // Reset state & load saved progress when item changes
  useEffect(() => {
    setParams(defaultParams);
    setSimPlaying(true);
    setSimResetVersion(0);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizPassed(isInitiallyCompleted);
    setManualStepIds(new Set());
    let alive = true;
    void getLabProgress(item.id).then((prog) => {
      if (!alive || !prog) return;
      setManualStepIds(new Set(prog.completedStepIds || []));
      if (prog.quizPassed) {
        setQuizPassed(true);
      }
    });
    return () => {
      alive = false;
    };
  }, [item.id, defaultParams, isInitiallyCompleted]);

  const setParam = useCallback(
    (key: string, value: number) => {
      const bounds = paramBoundsMap.get(key);
      const safeVal = bounds ? clamp(value, bounds.min, bounds.max) : Number.isFinite(value) ? value : 0;
      setParams((prev) => (prev[key] === safeVal ? prev : { ...prev, [key]: safeVal }));
    },
    [paramBoundsMap]
  );

  const resetParams = useCallback(() => {
    setParams(defaultParams);
    setSimPlaying(true);
    setSimTimeScale(1);
    setSimResetVersion((v) => v + 1);
    audio?.playSfx('click');
  }, [defaultParams, audio]);

  useEffect(() => {
    const onFsChange = () => {
      const activeEl = document.fullscreenElement;
      const inNativeFs = Boolean(activeEl && shellRef.current && activeEl === shellRef.current);
      if (!inNativeFs && !cssFullscreenFallback) {
        setIsFullscreen(false);
      } else if (inNativeFs) {
        setIsFullscreen(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cssFullscreenFallback) {
        setCssFullscreenFallback(false);
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [cssFullscreenFallback]);

  const toggleFullscreen = useCallback(async () => {
    audio?.playSfx('click');
    if (isFullscreen) {
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore exit failure and clear CSS fallback
        }
      }
      setCssFullscreenFallback(false);
      setIsFullscreen(false);
      return;
    }

    const node = shellRef.current;
    if (node && typeof node.requestFullscreen === 'function') {
      try {
        await node.requestFullscreen();
        setCssFullscreenFallback(false);
        setIsFullscreen(true);
        return;
      } catch {
        // Fallback to fixed overlay fullscreen on iOS / restricted browsers
      }
    }
    setCssFullscreenFallback(true);
    setIsFullscreen(true);
  }, [isFullscreen, audio]);

  // Combine manual ticks + automatic parameter-condition step checks (compiled by Rust core)
  const completedStepSet = useMemo(
    () => new Set<string>(workspaceEval.completed_step_ids),
    [workspaceEval.completed_step_ids]
  );

  // Persist step progress locally
  useEffect(() => {
    if (completedStepSet.size === 0 && !quizPassed) return;
    void saveLabProgress({
      labId: item.id,
      completedStepIds: [...completedStepSet],
      quizPassed,
      quizScore: quizPassed ? 100 : 0,
      updatedAtMs: Date.now(),
    });
  }, [item.id, completedStepSet, quizPassed]);

  const toggleManualStep = (stepId: string) => {
    setManualStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
    audio?.playSfx('click');
  };

  const liveReadouts = workspaceEval.live_readouts;
  const chartSvg = workspaceEval.chart_svg;

  const handleSubmitQuiz = async () => {
    const quizzes = item.interactive_micro_quiz;
    if (quizzes.length === 0) return;

    let correctCount = 0;
    for (const q of quizzes) {
      if (quizAnswers[q.id] === q.answer_index) {
        correctCount += 1;
      }
    }
    const allCorrect = correctCount === quizzes.length;
    setQuizSubmitted(true);

    if (allCorrect) {
      setQuizPassed(true);
      audio?.playSfx('correct');
      triggerTaskCelebration();
      await saveLabProgress({
        labId: item.id,
        completedStepIds: item.guided_experiment_steps.map((s) => s.id),
        quizPassed: true,
        quizScore: 100,
        updatedAtMs: Date.now(),
      });
      onCompletedChanged?.(item.id);

      if (getAuthToken()) {
        try {
          const res = await saveLabProgressApi({
            lab_id: item.id,
            subject: item.subject,
            completed_steps: item.guided_experiment_steps.map((_, idx) => idx),
            quiz_passed: true,
            quiz_score: correctCount,
            quiz_total: quizzes.length,
          });
          const mlc = res?.mlc_awarded ?? res?.awarded_mlc ?? res?.coins_awarded ?? 0;
          const exp = res?.exp_awarded ?? 0;
          if (res?.rewarded || mlc > 0 || exp > 0) {
            toast.success(
              `Hoàn thành thí nghiệm! Nhận thưởng +${mlc || 30} MLC${exp > 0 ? ` và +${exp} EXP` : ''}.`
            );
            await refreshWallet();
          } else if (res?.already_rewarded) {
            toast.success('Xuất sắc! Bạn đã ôn lại hoàn chỉnh bài kiểm tra của mô phỏng này.');
          } else {
            toast.success('Xuất sắc! Bạn đã hoàn thành bài kiểm tra nhanh của mô phỏng.');
          }
        } catch (err) {
          toast.error(
            err instanceof Error
              ? `Đã lưu tiến độ trên máy, nhưng chưa đồng bộ máy chủ: ${err.message}`
              : 'Đã lưu tiến độ trên thiết bị (chưa đồng bộ máy chủ).'
          );
        }
      } else {
        toast.success('Xuất sắc! Bạn đã vượt qua câu hỏi kiểm tra nhanh (đăng nhập để nhận thưởng MLC & EXP).');
      }
    } else {
      audio?.playSfx('wrong');
      toast.info(`Đúng ${correctCount}/${quizzes.length} câu — hãy xem giải thích và thử lại nhé!`);
    }
  };

  const handleToggleOffline = async () => {
    if (savingOffline) return;
    setSavingOffline(true);
    try {
      if (isOfflineSaved) {
        await removeSavedLabOffline(item.id);
        onOfflineChanged?.(item.id, false);
        toast.info('Đã gỡ mô phỏng khỏi bộ nhớ ngoại tuyến.');
      } else {
        await saveLabOffline(item);
        onOfflineChanged?.(item.id, true);
        audio?.playSfx('click');
        toast.success('Đã lưu mô phỏng trên thiết bị để dùng khi không có mạng!');
      }
    } finally {
      setSavingOffline(false);
    }
  };

  const handleShareToChat = async () => {
    const shareUrl = `/library?lab=${encodeURIComponent(item.id)}&subject=${encodeURIComponent(item.subject)}`;
    const shareParams = new URLSearchParams({
      share_kind: 'lab',
      share_id: item.id,
      share_title: item.title,
      share_url: shareUrl,
    });
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}${shareUrl}`);
      } catch {
        // clipboard may be blocked in non-HTTPS contexts; navigation still proceeds cleanly
      }
    }
    toast.success('Đang mở Phòng trò chuyện để chia sẻ thẻ mô phỏng...');
    navigate(`/chat?${shareParams.toString()}`);
  };

  const subjectMeta = getLabSubjectMeta(item.subject);
  const EngineComponent = LAB_ENGINE_REGISTRY[item.engine_type];
  const chartSpec = item.live_formulas_and_charts.chart;
  const stepCompletionPct = Math.round(
    (completedStepSet.size / Math.max(1, item.guided_experiment_steps.length)) * 100
  );

  const substitutedReadouts = useMemo(
    () =>
      item.live_formulas_and_charts.readouts.map((spec, idx) => ({
        label: spec.label,
        rawExpr: spec.expr,
        substitutedExpr: substituteFormulaExpr(spec.expr, params, item.preset_params),
        formatted: liveReadouts[idx]?.formatted ?? '—',
        unit: liveReadouts[idx]?.unit ?? spec.unit ?? '',
      })),
    [item.live_formulas_and_charts.readouts, item.preset_params, params, liveReadouts]
  );

  return (
    <div
      ref={shellRef}
      className={
        cssFullscreenFallback
          ? 'fixed inset-0 z-[75] overflow-y-auto bg-canvas p-3 sm:p-5 space-y-4'
          : isFullscreen
            ? 'h-full w-full overflow-y-auto bg-canvas p-3 sm:p-5 space-y-4'
            : 'space-y-4'
      }
    >
      {/* Unified Interactive Lab Mode Switcher (PhET / Desmos multi-mode workspace) */}
      {unifiedGroup && unifiedGroup.modes.length > 1 && onSelectMode && (
        <div className="card space-y-2.5 border-accent-500/35 bg-gradient-to-r from-accent-500/5 via-surface to-indigo-500/5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-600/15 text-accent-600">
                <Layers className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-ink">{unifiedGroup.title}</p>
                <p className="truncate text-[11px] text-ink-muted">
                  Chuyển mượt giữa {unifiedGroup.modes.length} chế độ bài học trên cùng không gian mô phỏng
                </p>
              </div>
            </div>
            {onSaveUnifiedOffline && (
              <button
                type="button"
                disabled={savingGroupOffline}
                onClick={async () => {
                  setSavingGroupOffline(true);
                  try {
                    await onSaveUnifiedOffline(unifiedGroup);
                  } finally {
                    setSavingGroupOffline(false);
                  }
                }}
                className="btn-secondary min-h-[32px] px-2.5 py-1 text-[11px] font-semibold"
              >
                <HardDriveDownload className="h-3.5 w-3.5 text-emerald-600" />
                {savingGroupOffline ? 'Đang tải...' : `Lưu trọn ${unifiedGroup.modes.length} chế độ ngoại tuyến`}
              </button>
            )}
          </div>
          <div
            role="tablist"
            aria-label="Chế độ bài học trong phòng thí nghiệm hợp nhất"
            className="flex flex-wrap items-center gap-1.5"
          >
            {unifiedGroup.modes.map((m) => {
              const active = m.labId === item.id;
              return (
                <button
                  key={m.labId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (!active) {
                      audio?.playSfx('click');
                      onSelectMode(m.labId);
                    }
                  }}
                  className={`min-h-[34px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                      : 'border-line bg-surface text-ink-secondary hover:border-accent-400 hover:text-ink'
                  }`}
                >
                  {m.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Header Toolbar */}
      <div className={`card flex flex-wrap items-start justify-between gap-3 ${embedded ? 'p-3' : 'p-4'}`}>
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span
              className="rounded-full px-2.5 py-0.5 text-white"
              style={{ backgroundColor: subjectMeta.color }}
            >
              {subjectMeta.label} · Lớp {item.grade}
            </span>
            {!embedded && <span className="badge-neutral">{item.chapter}</span>}
            <span className="badge-neutral">{LAB_ENGINE_LABELS[item.engine_type]}</span>
            {!embedded && <span className="badge-neutral">{LAB_DIFFICULTY_LABELS[item.difficulty]}</span>}
            {!embedded && (
              <span className="inline-flex items-center gap-1 text-ink-muted">
                <Clock className="h-3 w-3" /> {item.estimated_minutes} phút
              </span>
            )}
            {quizPassed && (
              <span className="badge-success">
                <Award className="h-3 w-3" /> Đã hoàn thành
              </span>
            )}
          </div>

          <h2 className={`${embedded ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'} font-extrabold tracking-tight text-ink`}>
            {item.title}
          </h2>
          {!embedded && <p className="text-xs text-ink-muted">{item.summary}</p>}
        </div>

        {/* Pillar 5 Unified Transport Toolbar: Play/Pause, Slow-Motion 0.25x/0.5x/1x, Annotations, Reset, Fullscreen */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSimPlaying((p) => !p);
              audio?.playSfx('click');
            }}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              simPlaying
                ? 'border-accent-500/40 bg-accent-600/15 text-accent-700 dark:text-accent-300'
                : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
            }`}
            title={simPlaying ? 'Tạm dừng mô phỏng' : 'Chạy tiếp mô phỏng'}
          >
            {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{simPlaying ? 'Tạm dừng' : 'Chạy'}</span>
          </button>

          {/* Slow-Motion Speed Selector */}
          <div
            role="group"
            aria-label="Tốc độ mô phỏng"
            className="inline-flex min-h-[36px] items-center rounded-xl border border-line bg-surface-muted/60 p-0.5 text-[11px] font-bold"
          >
            {TIME_SCALE_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => {
                  setSimTimeScale(spd);
                  audio?.playSfx('click');
                }}
                className={`rounded-lg px-2 py-1 font-mono transition-colors ${
                  simTimeScale === spd
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
                title={`Tốc độ mô phỏng ${spd}x`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Pillar 1: Live Annotations Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowAnnotations((v) => !v);
              audio?.playSfx('click');
            }}
            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              showAnnotations
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-line bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink'
            }`}
            title="Bật hoặc tắt nhãn bộ phận, lưới tọa độ và mũi tên vector lực/vận tốc"
          >
            {showAnnotations ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Nhãn & Vector</span>
          </button>

          <button
            type="button"
            onClick={resetParams}
            className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs font-semibold"
            title="Đặt lại tham số và đồng hồ mô phỏng"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Đặt lại</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="btn-secondary min-h-[36px] px-2.5 py-1.5 text-xs font-semibold"
            title={isFullscreen ? 'Thu gọn khỏi toàn màn hình' : 'Phóng to toàn màn hình'}
            aria-label={isFullscreen ? 'Thu gọn khỏi toàn màn hình' : 'Phóng to toàn màn hình'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}</span>
          </button>

          {!embedded && (
            <>
              <button
                type="button"
                disabled={savingOffline}
                onClick={() => void handleToggleOffline()}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isOfflineSaved
                    ? 'border-status-success/40 bg-status-success/10 text-status-success'
                    : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <HardDriveDownload className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{isOfflineSaved ? 'Đã lưu ngoại tuyến' : 'Lưu ngoại tuyến'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareToChat()}
                className="btn-secondary min-h-[36px] px-3 py-1.5 text-xs font-semibold"
              >
                <MessageSquare className="h-3.5 w-3.5 text-accent-600" />
                <span className="hidden lg:inline">Chia sẻ vào Chat</span>
              </button>
            </>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs"
              aria-label="Đóng phòng thí nghiệm"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Left Interactive Canvas + Sliders | Right Guided Steps, KaTeX, Chart, Quiz */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Interactive Visual Stage + Virtual Measuring Tools + Parametric Sliders */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <div className="card relative overflow-hidden p-3 sm:p-4">
            {/* Virtual Measuring Tools Quick Toggle Strip */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-[11px]">
              <span className="font-semibold text-ink-muted">Dụng cụ đo ảo trên màn hình:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ruler', label: 'Thước đo', icon: Ruler },
                    { id: 'protractor', label: 'Đo góc', icon: Compass },
                    { id: 'stopwatch', label: 'Bấm giờ', icon: Timer },
                    { id: 'meter', label: 'Đồng hồ đo', icon: Gauge },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const on = activeTools.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleMeasuringTool(t.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold transition-colors ${
                        on
                          ? 'border-accent-500 bg-accent-600/15 text-accent-700 dark:text-accent-300'
                          : 'border-line bg-surface-muted/50 text-ink-secondary hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative">
              <Suspense
                fallback={
                  <div className="flex h-[360px] flex-col items-center justify-center gap-2 rounded-xl bg-surface-muted/50 text-xs text-ink-muted">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-accent-600" />
                    <span>Đang khởi chạy mô phỏng 2D/3D...</span>
                  </div>
                }
              >
                <EngineComponent
                  key={`${item.id}-${simResetVersion}`}
                  item={item}
                  params={params}
                  setParam={setParam}
                  reduceMotion={effectiveReducedMotion || settings.lowSpecMode}
                  isDark={isDark}
                  playing={simPlaying}
                  timeScale={simTimeScale}
                  resetVersion={simResetVersion}
                  showAnnotations={showAnnotations}
                  graphicsTier={graphicsTier}
                />
              </Suspense>
              <VirtualMeasuringTools
                activeTools={activeTools}
                onCloseTool={(tool) => toggleMeasuringTool(tool)}
                liveReadouts={liveReadouts}
                subjectLabel={subjectMeta.shortLabel}
              />
            </div>
          </div>

          {/* Parametric Controls & Preset Scenarios */}
          <div className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                <Sliders className="h-3.5 w-3.5 text-accent-600" />
                Tham số & Kịch bản mẫu
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {presetScenarios.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setParams(sc.values);
                      audio?.playSfx('click');
                    }}
                    className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-semibold text-ink-secondary hover:border-accent-500 hover:text-accent-600"
                  >
                    {sc.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetParams}
                  className="text-[11px] font-semibold text-accent-600 hover:underline"
                >
                  Khôi phục mặc định
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {item.preset_params.map((spec) => {
                const currentVal = params[spec.key] ?? spec.default;
                if (spec.kind === 'select' && spec.options && spec.options.length > 0) {
                  return (
                    <label key={spec.key} className="space-y-1 text-xs">
                      <span className="font-semibold text-ink">{spec.label}</span>
                      <select
                        value={currentVal}
                        onChange={(e) => setParam(spec.key, Number(e.target.value))}
                        className="input py-1.5 text-xs"
                      >
                        {spec.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }

                if (spec.kind === 'toggle') {
                  return (
                    <label
                      key={spec.key}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-surface-muted/40 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-ink">{spec.label}</span>
                      <input
                        type="checkbox"
                        checked={currentVal >= 0.5}
                        onChange={(e) => setParam(spec.key, e.target.checked ? 1 : 0)}
                        className="h-4 w-4 accent-accent-600"
                      />
                    </label>
                  );
                }

                return (
                  <label
                    key={spec.key}
                    className="space-y-1.5 rounded-xl border border-line bg-surface-muted/30 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{spec.label}</span>
                      <span className="font-mono font-bold tabular-nums text-accent-600">
                        {formatLabNumber(currentVal, spec.step < 0.1 ? 2 : spec.step < 1 ? 1 : 0)}
                        {spec.unit ? ` ${spec.unit}` : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={spec.min}
                      max={spec.max}
                      step={spec.step}
                      value={currentVal}
                      onChange={(e) => setParam(spec.key, Number(e.target.value))}
                      className="w-full accent-accent-600 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Pillar 3: Parallel Dual-Coding Strip (Live Substituted Formula ↔ Readout KPIs ↔ Primary Formula) */}
          {(substitutedReadouts.length > 0 || item.live_formulas_and_charts.formulas.length > 0) && (
            <div className="card space-y-3 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                  <LineChartIcon className="h-3.5 w-3.5 text-emerald-500" />
                  Đo đạc song song & Thay số trực tiếp
                </h3>
                {activeSideTab !== 'formulas' && (
                  <button
                    type="button"
                    onClick={() => setActiveSideTab('formulas')}
                    className="text-[11px] font-semibold text-accent-600 hover:underline"
                  >
                    Xem đủ công thức & đồ thị →
                  </button>
                )}
              </div>

              {substitutedReadouts.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {substitutedReadouts.map((r) => (
                    <div
                      key={r.label}
                      className="rounded-xl border border-line bg-surface-muted/35 px-3 py-2"
                    >
                      <p className="text-[11px] font-medium text-ink-muted">{r.label}</p>
                      <p className="mt-0.5 font-mono text-base font-extrabold tabular-nums text-ink">
                        {r.formatted}
                        {r.unit && (
                          <span className="ml-1 text-xs font-semibold text-ink-secondary">{r.unit}</span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-ink-muted" title={`${r.rawExpr} → ${r.substitutedExpr}`}>
                        = {r.substitutedExpr}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {item.live_formulas_and_charts.formulas[0] && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
                  <span className="text-[11px] font-semibold text-ink-muted">
                    {item.live_formulas_and_charts.formulas[0].label}:
                  </span>
                  <div className="overflow-x-auto text-xs text-ink">
                    <MathText text={`$${item.live_formulas_and_charts.formulas[0].latex}$`} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side Panel: Guided Steps, KaTeX & Chart, Micro-Quiz, 1-Minute Challenge */}
        <div className="min-w-0 space-y-4 xl:col-span-5">
          {/* Compact 4-Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-muted/60 p-1 text-xs font-semibold sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveSideTab('steps')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 transition-colors ${
                activeSideTab === 'steps'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-accent-600" />
              <span className="truncate">
                Từng bước ({completedStepSet.size}/{item.guided_experiment_steps.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSideTab('formulas')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 transition-colors ${
                activeSideTab === 'formulas'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <LineChartIcon className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span className="truncate">Công thức</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSideTab('quiz')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 transition-colors ${
                activeSideTab === 'quiz'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="truncate">Kiểm tra</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSideTab('challenge')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 transition-colors ${
                activeSideTab === 'challenge'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Flame className="h-3.5 w-3.5 shrink-0 text-orange-500" />
              <span className="truncate">Thử thách 1p</span>
            </button>
          </div>

          {activeSideTab === 'steps' && (
            <div className="card space-y-3 p-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-ink">Hướng dẫn khám phá từng bước</h3>
                  <span className="font-mono text-[11px] font-bold text-accent-600">
                    {completedStepSet.size}/{item.guided_experiment_steps.length} ({stepCompletionPct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-accent-600 transition-all duration-300"
                    style={{ width: `${stepCompletionPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {item.guided_experiment_steps.map((st, idx) => {
                  const done = completedStepSet.has(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleManualStep(st.id)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                        done
                          ? 'border-status-success/40 bg-status-success/10'
                          : 'border-line bg-surface-muted/30 hover:bg-surface-muted/60'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                      )}
                      <div className="min-w-0 space-y-0.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className={`font-semibold ${done ? 'text-status-success' : 'text-ink'}`}>
                            Bước {idx + 1}: {st.instruction}
                          </p>
                          {st.check && !done && (
                            <span className="rounded bg-accent-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent-600">
                              Tự động kiểm tra
                            </span>
                          )}
                        </div>
                        {st.hint && <p className="text-[11px] text-ink-muted">Gợi ý: {st.hint}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setActiveSideTab('quiz')}
                className="btn-accent w-full justify-center py-2 text-xs font-bold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Làm câu hỏi kiểm tra nhanh để nhận thưởng MLC
              </button>
            </div>
          )}

          {activeSideTab === 'formulas' && (
            <div className="space-y-4">
              {/* Dual-Coding KaTeX Formulas + Live Substituted Expressions */}
              <div className="card space-y-2.5 p-4">
                <h3 className="text-sm font-bold text-ink">Công thức & Thay số trực tiếp</h3>
                <div className="space-y-2">
                  {item.live_formulas_and_charts.formulas.map((f, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-line bg-surface-muted/40 px-3 py-2.5"
                    >
                      <p className="mb-1 text-[11px] font-semibold text-ink-muted">{f.label}</p>
                      <div className="overflow-x-auto text-sm text-ink">
                        <MathText text={`$$${f.latex}$$`} />
                      </div>
                    </div>
                  ))}
                </div>

                {substitutedReadouts.length > 0 && (
                  <div className="space-y-1.5 border-t border-line pt-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                      Giá trị thay số theo thanh trượt hiện tại
                    </p>
                    {substitutedReadouts.map((r) => (
                      <div
                        key={r.label}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-ink">{r.label}:</span>{' '}
                          <span className="font-mono text-[11px] text-ink-muted">{r.substitutedExpr}</span>
                        </div>
                        <span className="font-mono font-extrabold text-accent-600">
                          = {r.formatted} {r.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Vector SVG Chart (zero heavy chart runtime) */}
              {chartSpec && chartSvg && (
                <div className="card space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-ink">
                      {chartSpec.title || `${chartSpec.y_label} theo ${chartSpec.x_label}`}
                    </h4>
                    <span className="text-[10px] text-ink-muted">Cập nhật trực tiếp</span>
                  </div>
                  <div
                    className="h-56 w-full"
                    dangerouslySetInnerHTML={{ __html: chartSvg }}
                  />
                </div>
              )}
            </div>
          )}

          {activeSideTab === 'quiz' && (
            <div className="card space-y-4 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Kiểm tra hiểu bài sau thí nghiệm</h3>
                {quizPassed && (
                  <span className="badge-success text-[11px]">
                    <Award className="h-3 w-3" /> Đạt 100%
                  </span>
                )}
              </div>

              {item.interactive_micro_quiz.map((q, qIdx) => {
                const chosen = quizAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="space-y-2.5 rounded-xl border border-line bg-surface-muted/30 p-3.5"
                  >
                    <p className="text-xs font-bold text-ink">
                      Câu {qIdx + 1}: <MathText text={q.question} />
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = chosen === oIdx;
                        const isRight = oIdx === q.answer_index;
                        let styleCls =
                          'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink';
                        if (quizSubmitted) {
                          if (isRight) {
                            styleCls =
                              'border-status-success bg-status-success/15 text-status-success font-semibold';
                          } else if (isSelected && !isRight) {
                            styleCls =
                              'border-status-danger bg-status-danger/15 text-status-danger font-semibold';
                          }
                        } else if (isSelected) {
                          styleCls =
                            'border-accent-500 bg-accent-600/15 text-accent-700 dark:text-accent-300 font-semibold';
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => {
                              setQuizSubmitted(false);
                              setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${styleCls}`}
                          >
                            <span>
                              <strong className="mr-1.5 font-mono">
                                {String.fromCharCode(65 + oIdx)}.
                              </strong>
                              <MathText text={opt} />
                            </span>
                            {quizSubmitted && isRight && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                            {quizSubmitted && isSelected && !isRight && (
                              <XCircle className="h-4 w-4 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <p className="rounded-lg bg-surface px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
                        <strong>Giải thích:</strong> <MathText text={q.explanation} />
                      </p>
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    Object.keys(quizAnswers).length < item.interactive_micro_quiz.length
                  }
                  onClick={() => void handleSubmitQuiz()}
                  className="btn-accent flex-1 justify-center py-2 text-xs font-bold"
                >
                  Kiểm tra đáp án & Lưu tiến độ
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareToChat()}
                  className="btn-secondary py-2 text-xs font-semibold"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Chia sẻ
                </button>
              </div>
            </div>
          )}

          {activeSideTab === 'challenge' && (
            <div className="card space-y-4 border-orange-500/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500">
                    <Trophy className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-ink">Thử thách nhanh 1 phút</h3>
                    <p className="text-[11px] text-ink-muted">
                      Thao tác trên mô hình & chốt đáp án trong 60 giây nhận thưởng MLC
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 font-mono text-xs font-extrabold tabular-nums ${
                    challengeStatus === 'running' && challengeSecLeft <= 15
                      ? 'bg-rose-500/15 text-rose-600'
                      : 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                  }`}
                >
                  00:{String(challengeSecLeft).padStart(2, '0')}
                </span>
              </div>

              {challengeStatus === 'idle' && (
                <div className="space-y-3 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs">
                  <p className="text-ink-secondary">
                    Khi bắt đầu, bạn có <strong>60 giây</strong> để thực hiện nhiệm vụ trực quan trên mô hình và trả lời câu hỏi kiểm chứng.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setChallengeSecLeft(60);
                      setChallengeAnswer(null);
                      setChallengeRewardMsg(null);
                      setChallengeStatus('running');
                      audio?.playSfx('click');
                    }}
                    className="btn-accent w-full justify-center py-2.5 text-xs font-bold"
                  >
                    <Flame className="h-4 w-4" /> Bắt đầu Thử thách 60 giây
                  </button>
                </div>
              )}

              {challengeStatus === 'running' && (
                <div className="space-y-3 text-xs">
                  {challengeParamGoal && (
                    <div
                      className={`flex items-start gap-2 rounded-xl border p-3 ${
                        challengeParamReached
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-orange-500/40 bg-orange-500/10 text-ink'
                      }`}
                    >
                      {challengeParamReached ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                      )}
                      <div>
                        <p className="font-bold">
                          Nhiệm vụ thao tác:{' '}
                          {challengeParamReached ? 'Đã đạt!' : 'Chỉnh trực tiếp trên mô phỏng'}
                        </p>
                        <p className="mt-0.5 text-[11px]">{challengeParamGoal.instruction}</p>
                      </div>
                    </div>
                  )}

                  {challengeQuiz && (
                    <div className="space-y-2 rounded-xl border border-line bg-surface-muted/35 p-3">
                      <p className="font-bold text-ink">
                        Câu hỏi chốt: <MathText text={challengeQuiz.question} />
                      </p>
                      <div className="space-y-1.5">
                        {challengeQuiz.options.map((opt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setChallengeAnswer(idx)}
                            className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                              challengeAnswer === idx
                                ? 'border-accent-600 bg-accent-600/15 font-semibold text-accent-700 dark:text-accent-300'
                                : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                            }`}
                          >
                            <span className="font-mono font-bold">{String.fromCharCode(65 + idx)}.</span>
                            <MathText text={opt} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(challengeQuiz && challengeAnswer === null)}
                    onClick={handleSubmitQuickChallenge}
                    className="btn-accent w-full justify-center py-2.5 text-xs font-bold"
                  >
                    <Sparkles className="h-4 w-4" /> Chốt kết quả & Nhận thưởng MLC
                  </button>
                </div>
              )}

              {challengeStatus === 'won' && (
                <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
                  <p className="flex items-center gap-2 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                    <Trophy className="h-5 w-5" /> Vượt qua thử thách xuất sắc!
                  </p>
                  {challengeRewardMsg && <p className="text-ink-secondary">{challengeRewardMsg}</p>}
                  <button
                    type="button"
                    onClick={() => {
                      setChallengeStatus('idle');
                      setChallengeSecLeft(60);
                    }}
                    className="btn-secondary w-full justify-center text-xs"
                  >
                    Chơi lại để luyện tốc độ
                  </button>
                </div>
              )}

              {challengeStatus === 'timeout' && (
                <div className="space-y-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs">
                  <p className="font-bold text-rose-700 dark:text-rose-300">
                    Hết 60 giây! Bạn hãy thử lại ngay nhé.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setChallengeSecLeft(60);
                      setChallengeAnswer(null);
                      setChallengeStatus('running');
                    }}
                    className="btn-accent w-full justify-center text-xs"
                  >
                    Thử lại 60 giây
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LabWorkspaceShell;
