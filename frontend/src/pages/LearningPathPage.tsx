import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  CalendarClock,
  CheckCircle2,
  Clock,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  Loader2,
  Lock,
  Network,
  PlusCircle,
  Printer,
  RefreshCw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { MathText } from '@/components/MathText';
import { InteractiveMindmap, parseLegacyDiagramToTree } from '@/components/InteractiveMindmap';
import { ModuleBlockRenderer, MarkdownRichBlock } from '@/components/MarkdownRichBlock';
import { VirtualLabSandbox } from '@/components/VirtualLabSandbox';
import {
  InteractiveBlockV2,
  type InteractiveGradeResult,
} from '@/components/learning/InteractiveBlockV2';
import { EmptyState, LoadingSpinner } from '@/components/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { awardMetaLearnCoin } from '@/contexts/EconomyContext';
import { playSfx } from '@/effects/soundEngine';
import {
  api,
  ApiError,
  generateModuleMindmap,
  generateModulesStream,
  getSocraticHint,
} from '@/lib/api';
import {
  completeRoadmapMilestoneV8,
  generateMoreMilestoneExercisesV8,
  getLearningRoadmapV8,
  getLocalRoadmapV8,
  saveLocalRoadmapV8,
} from '@/lib/apiV7Learning';
import { getLocalLearningPath, saveLocalLearningPath } from '@/lib/indexedDb';
import { formatScore, optionLetter } from '@/lib/format';
import type {
  DiagnosticLayerItem,
  LearningModule,
  LearningPath,
  LearningRoadmapV8,
  LibraryItem,
  LibraryMatchItem,
  LibraryMatchResponse,
  MindmapNode,
  Question,
  RoadmapMilestoneV8,
  SelfLevelV8,
} from '@/types';

function LayerCard({
  title,
  subtitle,
  icon: Icon,
  tone,
  items,
  emptyText,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'emerald' | 'amber' | 'rose' | 'violet';
  items: DiagnosticLayerItem[];
  emptyText: string;
}) {
  const toneStyles = {
    emerald: {
      border: 'border-emerald-200 dark:border-emerald-900/60',
      badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
    amber: {
      border: 'border-amber-200 dark:border-amber-900/60',
      badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    },
    rose: {
      border: 'border-rose-200 dark:border-rose-900/60',
      badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    },
    violet: {
      border: 'border-sky-200 dark:border-sky-900/60',
      badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    },
  }[tone];

  return (
    <div className={`print-avoid-break rounded-xl border bg-surface p-4 ${toneStyles.border}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneStyles.badge}`}>
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            <p className="text-[11px] text-ink-muted">{subtitle}</p>
          </div>
        </div>
        <span className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${toneStyles.badge}`}>
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs italic text-ink-muted">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="rounded-lg border border-line bg-surface-muted/50 p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold text-ink">{item.concept || item.topic || 'Kiến thức'}</span>
                {typeof item.time_ms === 'number' && item.time_ms > 0 && (
                  <span className="font-mono text-[11px] text-ink-muted">
                    {(item.time_ms / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
              <p className="mt-0.5 leading-relaxed text-ink-secondary">
                <MathText text={item.detail || item.description || ''} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ROADMAP_LEVEL_LABELS: Record<SelfLevelV8, string> = {
  lost_root: 'Mất gốc',
  medium: 'Trung bình',
  advanced: 'Khá Giỏi',
};

function formatIntervalDate(baseIso: string | null | undefined, addDays: number): string {
  const baseMs = baseIso ? Date.parse(baseIso) : NaN;
  if (!Number.isFinite(baseMs)) {
    return `Sau ${addDays} ngày kể từ khi xong`;
  }
  const target = new Date(baseMs + addDays * 86_400_000);
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function RoadmapV8Workspace({
  roadmap,
  onUpdateRoadmap,
  isAuthenticated,
  onRequireLogin,
}: {
  roadmap: LearningRoadmapV8;
  onUpdateRoadmap: (next: LearningRoadmapV8) => void;
  isAuthenticated: boolean;
  onRequireLogin: (actionLabel: string) => boolean;
}) {
  const toast = useToast();

  const [activeMsId, setActiveMsId] = useState<string>(() => {
    const skippedSet = new Set(roadmap.skipped_milestone_ids || []);
    const firstPending = roadmap.milestones.find((m) => !m.completed && !skippedSet.has(m.id));
    return firstPending?.id || roadmap.milestones[0]?.id || '';
  });

  // Optional 3-question entry check state
  const [entryOpen, setEntryOpen] = useState<boolean>(
    () =>
      roadmap.entry_check_questions.length > 0 &&
      !roadmap.entry_check_completed &&
      roadmap.milestones.every((m) => !m.completed)
  );
  const [entryAnswers, setEntryAnswers] = useState<Record<string, number>>({});
  const [entryEvaluated, setEntryEvaluated] = useState<{
    correct: number;
    total: number;
    skippedIds: string[];
  } | null>(null);

  // Per-milestone progressive 3-step Socratic hints reveal count
  const [revealedHintsByMs, setRevealedHintsByMs] = useState<Record<string, number>>({});
  const [extraHintsByMs, setExtraHintsByMs] = useState<Record<string, string[]>>({});
  const [loadingExtraHint, setLoadingExtraHint] = useState(false);

  // Per-milestone graded exercise scores
  const [exerciseScores, setExerciseScores] = useState<Record<string, Record<string, number>>>({});
  const [completingMsId, setCompletingMsId] = useState<string | null>(null);
  const [generatingMoreMsId, setGeneratingMoreMsId] = useState<string | null>(null);

  useEffect(() => {
    if (!roadmap.milestones.some((m) => m.id === activeMsId)) {
      setActiveMsId(roadmap.milestones[0]?.id || '');
    }
  }, [roadmap.milestones, activeMsId]);

  const activeMs: RoadmapMilestoneV8 | null =
    roadmap.milestones.find((m) => m.id === activeMsId) || roadmap.milestones[0] || null;
  const completedCount = roadmap.milestones.filter((m) => m.completed).length;
  const progressPct =
    roadmap.milestones.length > 0
      ? Math.round((completedCount / roadmap.milestones.length) * 100)
      : 0;
  const skippedSet = new Set([
    ...(roadmap.skipped_milestone_ids || []),
    ...(entryEvaluated?.skippedIds || []),
  ]);

  const handleEvaluateEntryCheck = () => {
    const qs = roadmap.entry_check_questions.slice(0, 3);
    if (qs.length === 0) return;
    let correct = 0;
    qs.forEach((q) => {
      const chosen = entryAnswers[q.id];
      const expected = typeof q.correct_index === 'number' ? q.correct_index : 0;
      if (chosen === expected) correct += 1;
    });

    const skippedIds: string[] = [];
    if (correct >= Math.max(2, Math.ceil(qs.length * 0.67)) && roadmap.milestones.length > 1) {
      skippedIds.push(roadmap.milestones[0].id);
    }

    setEntryEvaluated({ correct, total: qs.length, skippedIds });
    const updated: LearningRoadmapV8 = {
      ...roadmap,
      entry_check_completed: true,
      skipped_milestone_ids: Array.from(
        new Set([...(roadmap.skipped_milestone_ids || []), ...skippedIds])
      ),
    };
    saveLocalRoadmapV8(updated);
    onUpdateRoadmap(updated);

    if (skippedIds.length > 0 && roadmap.milestones[1]) {
      setActiveMsId(roadmap.milestones[1].id);
      toast.success(
        `Bạn đúng ${correct}/${qs.length} câu! Bạn đã vững nền tảng — có thể nhảy thẳng vào Chặng 2.`
      );
    } else {
      toast.info(`Bạn đúng ${correct}/${qs.length} câu. Bắt đầu từ Chặng 1 để củng cố chắc gốc nhé!`);
    }
  };

  const handleRecordExerciseGrade = (msId: string, exId: string, res: InteractiveGradeResult) => {
    setExerciseScores((prev) => ({
      ...prev,
      [msId]: { ...(prev[msId] || {}), [exId]: res.scorePct },
    }));
  };

  const handleCompleteMilestone = async (ms: RoadmapMilestoneV8) => {
    const scoresMap = exerciseScores[ms.id] || {};
    const scoreValues = Object.values(scoresMap);
    const computedScore =
      scoreValues.length > 0
        ? Math.round(scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length)
        : 90;

    setCompletingMsId(ms.id);
    try {
      if (isAuthenticated) {
        const res = await completeRoadmapMilestoneV8(roadmap.id, ms.id, computedScore);
        if (res.roadmap) {
          onUpdateRoadmap(res.roadmap);
        } else {
          const nowIso = new Date().toISOString();
          const nextReviewIso =
            res.next_review_at || new Date(Date.now() + 86_400_000).toISOString();
          const patched: LearningRoadmapV8 = {
            ...roadmap,
            next_review_at: nextReviewIso,
            updated_at: nowIso,
            milestones: roadmap.milestones.map((item) =>
              item.id === ms.id
                ? {
                    ...item,
                    completed: true,
                    mastered_score: Math.max(item.mastered_score ?? 0, computedScore),
                    completed_at: item.completed_at || nowIso,
                  }
                : item
            ),
          };
          saveLocalRoadmapV8(patched);
          onUpdateRoadmap(patched);
        }
      } else {
        const nowIso = new Date().toISOString();
        const patched: LearningRoadmapV8 = {
          ...roadmap,
          next_review_at: new Date(Date.now() + 86_400_000).toISOString(),
          updated_at: nowIso,
          milestones: roadmap.milestones.map((item) =>
            item.id === ms.id
              ? {
                  ...item,
                  completed: true,
                  mastered_score: Math.max(item.mastered_score ?? 0, computedScore),
                  completed_at: item.completed_at || nowIso,
                }
              : item
          ),
        };
        saveLocalRoadmapV8(patched);
        onUpdateRoadmap(patched);
      }

      try {
        playSfx('correct');
      } catch {
        // ignore audio errors
      }
      awardMetaLearnCoin({
        reason: 'complete_module',
        idempotencyKey: `roadmap_v8_${roadmap.id}_${ms.id}`,
        label: `Hoàn thành ${ms.title}`,
      });
      toast.success('Xuất sắc! Chặng học đã hoàn thành và lịch ôn 1–3–7 ngày đã được kích hoạt.');

      const curIdx = roadmap.milestones.findIndex((m) => m.id === ms.id);
      const nextMs = roadmap.milestones[curIdx + 1];
      if (nextMs) {
        setActiveMsId(nextMs.id);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Chưa thể lưu trạng thái chặng học lúc này.'
      );
    } finally {
      setCompletingMsId(null);
    }
  };

  const handleGenerateMoreExercises = async (ms: RoadmapMilestoneV8) => {
    if (!onRequireLogin('tạo thêm bài thực hành tương tác')) return;
    setGeneratingMoreMsId(ms.id);
    try {
      const res = await generateMoreMilestoneExercisesV8(roadmap.id, ms.id);
      if (res.roadmap) {
        onUpdateRoadmap(res.roadmap);
      } else if (res.milestone) {
        const nextRm: LearningRoadmapV8 = {
          ...roadmap,
          updated_at: new Date().toISOString(),
          milestones: roadmap.milestones.map((m) => (m.id === ms.id ? res.milestone! : m)),
        };
        saveLocalRoadmapV8(nextRm);
        onUpdateRoadmap(nextRm);
      } else if (res.added_exercises && res.added_exercises.length > 0) {
        const nextRm: LearningRoadmapV8 = {
          ...roadmap,
          updated_at: new Date().toISOString(),
          milestones: roadmap.milestones.map((m) =>
            m.id === ms.id
              ? {
                  ...m,
                  interactive_exercises: [...m.interactive_exercises, ...res.added_exercises!],
                }
              : m
          ),
        };
        saveLocalRoadmapV8(nextRm);
        onUpdateRoadmap(nextRm);
      }
      toast.success('Đã tạo thêm bài tập thực hành tương tác mới cho chặng này!');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Chưa thể tạo thêm bài tập lúc này. Vui lòng thử lại sau giây lát.'
      );
    } finally {
      setGeneratingMoreMsId(null);
    }
  };

  const handleAskLiveHint = async (ms: RoadmapMilestoneV8, step: 1 | 2 | 3) => {
    setLoadingExtraHint(true);
    try {
      const res = await getSocraticHint({
        question_content: `${ms.title}: ${ms.summary_markdown.slice(0, 320)}`,
        subject: roadmap.subject,
        grade_level: roadmap.grade,
        hint_step: step,
      });
      if (res?.hint) {
        setExtraHintsByMs((prev) => ({
          ...prev,
          [ms.id]: [...(prev[ms.id] || []), res.hint],
        }));
      }
    } catch {
      toast.error('Gia sư gợi ý đang bận một chút, bạn thử lại sau vài giây nhé.');
    } finally {
      setLoadingExtraHint(false);
    }
  };

  const activeHints = activeMs
    ? [
        ...(activeMs.socratic_hints || []),
        ...(extraHintsByMs[activeMs.id] || []),
      ]
    : [];
  const defaultThreeHints =
    activeHints.length >= 3
      ? activeHints.slice(0, 3)
      : [
          ...activeHints,
          ...[
            `Nấc 1 — Xác định khái niệm gốc của "${activeMs?.title || 'chặng này'}" và gạch chân các đại lượng quan trọng.`,
            'Nấc 2 — Liên kết công thức trọng tâm với bài tập kéo thả hoặc điểm điều khiển trên đồ thị để tự kiểm chứng trực quan.',
            'Nấc 3 — Tự nhẩm lại quy trình 3 bước không nhìn tài liệu trước khi bấm hoàn thành chặng.',
          ].slice(activeHints.length),
        ];

  const revealedCount = activeMs ? revealedHintsByMs[activeMs.id] || 0 : 0;

  return (
    <Layout>
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        {/* TOP HEADER */}
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-accent-500/30 bg-gradient-to-br from-accent-600/10 via-sky-500/5 to-surface p-5 sm:p-6">
          <div className="min-w-0 flex-1 space-y-2">
            <Link
              to="/learn"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Quay về Góc Học Tập
            </Link>
            <h1 className="break-words text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              {roadmap.title}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="badge-accent font-bold">{roadmap.subject}</span>
              <span className="badge-neutral">{roadmap.grade}</span>
              <span className="badge-neutral">{ROADMAP_LEVEL_LABELS[roadmap.self_level]}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-ink-secondary">
                <Clock className="h-3.5 w-3.5 text-accent-600" /> {roadmap.daily_minutes} phút/ngày
              </span>
              {roadmap.source_file_name && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  Từ tệp: {roadmap.source_file_name}
                </span>
              )}
            </div>
          </div>

          <div className="w-full space-y-1.5 rounded-2xl border border-line bg-surface p-3.5 sm:w-64">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-ink">Tiến độ lộ trình</span>
              <span className="font-mono font-extrabold text-accent-700 dark:text-accent-300">
                {completedCount}/{roadmap.milestones.length} chặng ({progressPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-accent-600 transition-all"
                style={{ width: `${Math.max(progressPct, 6)}%` }}
              />
            </div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CalendarClock className="h-3.5 w-3.5" /> Lịch ôn nhắc lại 1–3–7 ngày
            </p>
          </div>
        </header>

        {/* OPTIONAL QUICK 3-QUESTION ENTRY CHECK */}
        {roadmap.entry_check_questions.length > 0 && (
          <section className="card overflow-hidden border-amber-500/35">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500/10 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                  <Zap className="h-4 w-4 shrink-0 text-amber-500" />
                  Kiểm tra đầu vào nhanh — bỏ qua phần đã biết
                </h2>
                <p className="text-xs text-ink-secondary">
                  Chỉ 3 câu trắc nghiệm nhanh (~60 giây) để hệ thống gợi ý bỏ qua chặng cơ bản nếu bạn đã vững.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryOpen((v) => !v)}
                className="btn-secondary min-h-[38px] px-3 text-xs font-semibold"
              >
                {entryOpen ? 'Thu gọn' : 'Mở kiểm tra nhanh'}
              </button>
            </div>

            {entryOpen && (
              <div className="space-y-4 p-4 sm:p-5">
                {roadmap.entry_check_questions.slice(0, 3).map((q, qIdx) => {
                  const chosen = entryAnswers[q.id];
                  return (
                    <div key={q.id || qIdx} className="space-y-2.5 rounded-xl border border-line p-3.5">
                      <div className="text-sm font-bold text-ink">
                        <span className="mr-1.5 font-mono text-xs text-accent-600">
                          Câu {qIdx + 1}.
                        </span>
                        <MathText text={q.content} />
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {(q.options || []).map((opt, oi) => {
                          const isChosen = chosen === oi;
                          const isRight = entryEvaluated && q.correct_index === oi;
                          const isWrong = entryEvaluated && isChosen && q.correct_index !== oi;
                          return (
                            <button
                              key={oi}
                              type="button"
                              onClick={() =>
                                setEntryAnswers((prev) => ({ ...prev, [q.id]: oi }))
                              }
                              className={`flex min-h-[42px] items-start gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                isRight
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                                  : isWrong
                                  ? 'border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200'
                                  : isChosen
                                  ? 'border-accent-600 bg-accent-600/15 text-ink'
                                  : 'border-line bg-surface text-ink-secondary hover:border-accent-500'
                              }`}
                            >
                              <span className="font-mono font-bold">{optionLetter(oi)}.</span>
                              <span className="min-w-0 flex-1">
                                <MathText text={opt} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEntryOpen(false)}
                    className="btn-ghost min-h-[40px] px-3 text-xs font-semibold text-ink-muted"
                  >
                    Bỏ qua, học từ Chặng 1
                  </button>
                  <button
                    type="button"
                    onClick={handleEvaluateEntryCheck}
                    className="btn-accent min-h-[42px] px-5 text-xs font-bold"
                  >
                    Chấm nhanh & Tối ưu lộ trình
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* MAIN 2-COLUMN WORKSPACE: MILESTONE STEPPER + ACTIVE MICRO-LEARNING STAGE */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
          {/* Milestone Stepper */}
          <aside className="space-y-2.5">
            <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Các chặng học ngắn ({roadmap.milestones.length})
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {roadmap.milestones.map((ms, idx) => {
                const isActive = activeMs?.id === ms.id;
                const isSkipped = skippedSet.has(ms.id);
                return (
                  <button
                    key={ms.id}
                    type="button"
                    onClick={() => setActiveMsId(ms.id)}
                    className={`flex min-h-[58px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                      isActive
                        ? 'border-accent-600 bg-accent-600/10 shadow-sm'
                        : ms.completed
                        ? 'border-emerald-500/35 bg-emerald-500/5 hover:border-emerald-500'
                        : 'border-line bg-surface hover:border-accent-500'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-extrabold ${
                        ms.completed
                          ? 'bg-emerald-600 text-white'
                          : isActive
                          ? 'bg-accent-600 text-white'
                          : 'bg-surface-muted text-ink-secondary'
                      }`}
                    >
                      {ms.completed ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="line-clamp-2 text-xs font-extrabold text-ink">{ms.title}</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                        <span>~{ms.duration_minutes} phút</span>
                        <span>· {ms.interactive_exercises.length} bài tương tác</span>
                        {isSkipped && !ms.completed && (
                          <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                            Đã vững
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Milestone Workspace */}
          {activeMs && (
            <div className="min-w-0 space-y-6">
              {/* 1. TÓM TẮT TRỰC QUAN DỄ HIỂU + CÔNG THỨC TRỌNG TÂM */}
              <section className="card space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-4">
                  <div className="min-w-0 space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600/15 px-2.5 py-0.5 text-[11px] font-bold text-accent-700 dark:text-accent-300">
                      Chặng {activeMs.order}/{roadmap.milestones.length} · ~{activeMs.duration_minutes} phút
                    </span>
                    <h2 className="text-lg font-extrabold text-ink sm:text-xl">
                      {activeMs.title}
                    </h2>
                  </div>
                  {activeMs.completed && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Đã hoàn thành
                      {typeof activeMs.mastered_score === 'number'
                        ? ` (${activeMs.mastered_score}%)`
                        : ''}
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                    <BookOpen className="h-4 w-4 text-accent-600" />
                    Tóm tắt trực quan dễ hiểu
                  </h3>
                  <div className="reading-prose text-sm leading-relaxed text-ink-secondary">
                    <MarkdownRichBlock markdown={activeMs.summary_markdown} />
                  </div>
                </div>

                {activeMs.key_formulas.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-accent-500/25 bg-accent-500/5 p-4">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-accent-700 dark:text-accent-300">
                      Công thức & Ghi nhớ cốt lõi
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeMs.key_formulas.map((formula, fIdx) => (
                        <div
                          key={fIdx}
                          className="rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink shadow-sm"
                        >
                          <MathText text={formula} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* 2. BÀI TẬP TƯƠNG TÁC TRỰC TIẾP (InteractiveBlockV2) */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
                      <Sparkles className="h-4 w-4 text-accent-600" />
                      Thực hành tương tác ({activeMs.interactive_exercises.length} bài)
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Kéo thả, lắp ghép công thức hoặc biến đổi hình trực quan — chấm điểm ngay lập tức.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={generatingMoreMsId === activeMs.id}
                    onClick={() => void handleGenerateMoreExercises(activeMs)}
                    className="btn-secondary min-h-[42px] px-4 text-xs font-bold"
                  >
                    {generatingMoreMsId === activeMs.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-accent-600" />
                        Đang tạo thêm bài...
                      </>
                    ) : (
                      <>
                        <PlusCircle className="h-4 w-4 text-accent-600" />
                        Tạo thêm bài thực hành tương tác
                      </>
                    )}
                  </button>
                </div>

                {activeMs.interactive_exercises.length === 0 ? (
                  <div className="card p-5 text-center text-xs text-ink-muted">
                    Nhấn <strong>&ldquo;Tạo thêm bài thực hành tương tác&rdquo;</strong> để sinh bộ bài kéo thả & đồ thị cho chặng này.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeMs.interactive_exercises.map((ex) => (
                      <InteractiveBlockV2
                        key={ex.id}
                        spec={ex}
                        subjectLabel={roadmap.subject}
                        topicLabel={`${roadmap.title} — ${activeMs.title}`}
                        onGraded={(res) => handleRecordExerciseGrade(activeMs.id, ex.id, res)}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* 3. GIA SƯ GỢI Ý TỪNG BƯỚC (3 NẤC) */}
              <section className="card space-y-3 border-amber-500/30 bg-amber-500/5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                      <Lightbulb className="h-4 w-4 text-amber-500" />
                      Gia sư gợi ý từng bước (3 nấc)
                    </h3>
                    <p className="text-xs text-ink-secondary">
                      Mở từng nấc khi bạn bị bí ý — luôn dẫn dắt tư duy thay vì đưa đáp án ngay.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {revealedCount < 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedHintsByMs((prev) => ({
                            ...prev,
                            [activeMs.id]: Math.min(3, (prev[activeMs.id] || 0) + 1),
                          }))
                        }
                        className="btn-secondary min-h-[38px] px-3.5 text-xs font-bold"
                      >
                        Mở gợi ý nấc {revealedCount + 1}/3
                      </button>
                    )}
                    {revealedCount >= 3 && isAuthenticated && (
                      <button
                        type="button"
                        disabled={loadingExtraHint}
                        onClick={() => void handleAskLiveHint(activeMs, 3)}
                        className="btn-ghost min-h-[38px] px-3 text-xs font-semibold text-amber-800 dark:text-amber-300"
                      >
                        {loadingExtraHint ? 'Đang suy nghĩ...' : 'Hỏi thêm gợi ý chuyên sâu'}
                      </button>
                    )}
                  </div>
                </div>

                {revealedCount > 0 && (
                  <div className="space-y-2">
                    {defaultThreeHints.slice(0, revealedCount).map((hint, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-amber-500/25 bg-surface p-3 text-xs leading-relaxed text-ink"
                      >
                        <strong className="mr-1.5 font-mono text-amber-700 dark:text-amber-300">
                          Nấc {idx + 1}:
                        </strong>
                        <MathText text={hint} />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 4. LỊCH ÔN NHẮC LẠI 1–3–7 NGÀY + HOÀN THÀNH CHẶNG */}
              <section className="card space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                      <CalendarClock className="h-4 w-4 text-emerald-600" />
                      Lịch ôn nhắc lại 1–3–7 ngày
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Ôn ngắn 3 phút đúng nhịp ngắt quãng giúp trí nhớ dài hạn bền gấp 3 lần.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {(activeMs.review_intervals_days?.length
                    ? activeMs.review_intervals_days
                    : [1, 3, 7]
                  ).map((day, idx) => (
                    <div
                      key={`${day}_${idx}`}
                      className="rounded-xl border border-line bg-surface-muted/40 p-3 text-center"
                    >
                      <p className="font-mono text-xs font-extrabold text-accent-700 dark:text-accent-300">
                        Lần {idx + 1} · +{day} ngày
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-ink-secondary">
                        {formatIntervalDate(activeMs.completed_at, day)}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <span className="text-xs text-ink-muted">
                    Hoàn thành chặng để lưu tiến độ và nhận thưởng Xu học tập.
                  </span>
                  <button
                    type="button"
                    disabled={completingMsId === activeMs.id}
                    onClick={() => void handleCompleteMilestone(activeMs)}
                    className="btn-accent min-h-[44px] w-full px-6 text-xs font-bold shadow-sm sm:w-auto"
                  >
                    {completingMsId === activeMs.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Đang lưu tiến độ...
                      </>
                    ) : activeMs.completed ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Cập nhật hoàn thành chặng
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Hoàn thành chặng & Sang chặng tiếp{' '}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

export function LearningPathPage() {
  const { pathId } = useParams<{ pathId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const navState = (location.state || {}) as { autoStream?: boolean; anonymousAuthor?: boolean };

  const [roadmapV8, setRoadmapV8] = useState<LearningRoadmapV8 | null>(null);
  const [path, setPath] = useState<LearningPath | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [activeModId, setActiveModId] = useState<string | null>(null);
  const [generatingLabId, setGeneratingLabId] = useState<string | null>(null);
  const [regeneratingLessonId, setRegeneratingLessonId] = useState<string | null>(null);
  const [regeneratingMindmapId, setRegeneratingMindmapId] = useState<string | null>(null);
  const [anonymousShare, setAnonymousShare] = useState<boolean>(Boolean(navState.anonymousAuthor));

  // Knowledge Flywheel SSE Streaming state
  const [streamingModules, setStreamingModules] = useState(false);
  const [streamLibraryHit, setStreamLibraryHit] = useState<{
    title?: string;
    content_markdown?: string;
    mindmap_tree?: MindmapNode | null;
  } | null>(null);
  const [streamProgress, setStreamProgress] = useState<{
    message: string;
    charsReceived: number;
    completedModules: number;
  } | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  const [relatedMatches, setRelatedMatches] = useState<LibraryMatchItem[]>([]);
  const [previewAsset, setPreviewAsset] = useState<LibraryItem | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [miniAnswers, setMiniAnswers] = useState<Record<string, Record<string, number>>>({});
  const [miniSubmitted, setMiniSubmitted] = useState<Record<string, boolean>>({});
  const [completingModId, setCompletingModId] = useState<string | null>(null);
  const [sprintMode, setSprintMode] = useState(false);
  const [hintMap, setHintMap] = useState<Record<string, { hints: string[]; step: number; hasNext: boolean }>>({});
  const [hintLoadingId, setHintLoadingId] = useState<string | null>(null);
  const labMatchReqRef = useRef(0);

  useEffect(() => () => streamAbortRef.current?.abort(), []);

  const requireSignedIn = useCallback(
    (actionLabel: string): boolean => {
      if (isAuthenticated) return true;
      toast.info(`Vui lòng đăng nhập tài khoản để ${actionLabel}.`);
      navigate('/login', { state: { from: location.pathname } });
      return false;
    },
    [isAuthenticated, toast, navigate, location.pathname]
  );

  useEffect(() => {
    if (!isAuthenticated || !path?.id || !activeModId || !path.modules?.length) return;
    const idx = path.modules.findIndex((m) => m.id === activeModId);
    if (idx >= 0 && idx + 1 < path.modules.length) {
      api
        .post(`/api/learning/paths/${path.id}/prefetch-module/${idx + 1}`)
        .catch((err) => {
          console.warn('Background module prefetch skipped:', err);
        });
    }
  }, [isAuthenticated, path?.id, activeModId, path?.modules]);

  useEffect(() => {
    if (!previewAsset) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewAsset(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewAsset]);

  useEffect(() => {
    const printingPreviewLesson = Boolean(previewAsset && previewAsset.asset_type === 'LESSON');
    document.documentElement.classList.toggle('print-modal-active', printingPreviewLesson);
    return () => {
      document.documentElement.classList.remove('print-modal-active');
    };
  }, [previewAsset]);

  const handleStreamEnrichModules = useCallback(
    async (targetPathId: string) => {
      if (!requireSignedIn('biên soạn và cập nhật bài học AI')) return;
      streamAbortRef.current?.abort();
      const ctrl = new AbortController();
      streamAbortRef.current = ctrl;

      setStreamingModules(true);
      setStreamLibraryHit(null);
      setStreamProgress({
        message: 'Đang tra cứu kiến thức nền từ Thư viện & khởi tạo luồng AI cá nhân hóa...',
        charsReceived: 0,
        completedModules: 0,
      });

      try {
        await generateModulesStream(
          targetPathId,
          {
            anonymous_author: anonymousShare,
          },
          (ev) => {
            let parsed: Record<string, unknown> = {};
            try {
              parsed = JSON.parse(ev.data) as Record<string, unknown>;
            } catch {
              parsed = {};
            }

            if (ev.event === 'library_hit') {
              setStreamLibraryHit({
                title: typeof parsed.title === 'string' ? parsed.title : 'Kiến thức cốt lõi từ Thư viện',
                content_markdown:
                  typeof parsed.content_markdown === 'string'
                    ? parsed.content_markdown
                    : typeof parsed.summary === 'string'
                    ? parsed.summary
                    : '',
                mindmap_tree: (parsed.mindmap_tree as MindmapNode | undefined) || null,
              });
              setStreamProgress((prev) => ({
                message: 'Đã mở tức thì kiến thức cốt lõi — đang biên soạn ví dụ & câu hỏi bổ sung theo trình độ...',
                charsReceived: prev?.charsReceived || 0,
                completedModules: prev?.completedModules || 0,
              }));
            } else if (ev.event === 'module_chunk') {
              const msg =
                typeof parsed.message === 'string' && parsed.message.trim()
                  ? parsed.message.trim()
                  : 'AI đang biên soạn bài giảng, công thức và sơ đồ tư duy cá nhân hóa...';
              const chars =
                typeof parsed.chars_received === 'number'
                  ? parsed.chars_received
                  : 0;
              setStreamProgress((prev) => ({
                message: msg,
                charsReceived: Math.max(prev?.charsReceived || 0, chars),
                completedModules: prev?.completedModules || 0,
              }));
            } else if (ev.event === 'module_done') {
              const mod = (parsed.module || parsed) as LearningModule;
              if (mod && mod.id && mod.title) {
                setPath((prev) => {
                  if (!prev) return prev;
                  const exists = prev.modules.some((m) => m.id === mod.id);
                  const nextModules = exists
                    ? prev.modules.map((m) => (m.id === mod.id ? { ...m, ...mod } : m))
                    : [...prev.modules, mod];
                  const nextPath = { ...prev, modules: nextModules };
                  saveLocalLearningPath(nextPath).catch((err) => {
                    console.warn('Could not save learning path locally:', err);
                  });
                  return nextPath;
                });
                setActiveModId((cur) => cur || mod.id);
                setStreamProgress((prev) => ({
                  message: `Đã hoàn thiện module "${mod.title}"`,
                  charsReceived: prev?.charsReceived || 0,
                  completedModules: (prev?.completedModules || 0) + 1,
                }));
              }
            } else if (ev.event === 'complete') {
              const fullPath = parsed.path as LearningPath | undefined;
              if (fullPath && fullPath.id) {
                setPath(fullPath);
                saveLocalLearningPath(fullPath).catch((err) => {
                  console.warn('Could not cache completed learning path:', err);
                });
                if (!activeModId && fullPath.modules?.length) {
                  setActiveModId(fullPath.modules[0].id);
                }
              }
              setStreamProgress(null);
              setStreamingModules(false);
            }
          },
          ctrl.signal
        );
        // Refresh path after stream ends
        const fresh = await api.get<LearningPath>(`/api/learning/paths/${targetPathId}`).catch(() => null);
        if (fresh && fresh.id) {
          setPath(fresh);
          await saveLocalLearningPath(fresh);
          if (fresh.modules?.length) {
            setActiveModId((cur) => cur || fresh.modules[0].id);
          }
        }
        toast.success('Đã hoàn tất bổ sung kiến thức chuyên sâu cho lộ trình!');
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          toast.error(err instanceof Error ? err.message : 'Không thể phát luồng bài học lúc này.');
        }
      } finally {
        setStreamProgress(null);
        setStreamingModules(false);
      }
    },
    [anonymousShare, toast, activeModId, requireSignedIn]
  );

  useEffect(() => {
    if (!pathId) return;
    let active = true;
    (async () => {
      setLoading(true);
      setAuthRequired(false);
      setRoadmapV8(null);

      // 1. Try loading MetaLearn v8 AI Mastery Roadmap first (local cache + cloud endpoint)
      const localV8 = getLocalRoadmapV8(pathId);
      if (isAuthenticated) {
        try {
          const remoteV8 = await getLearningRoadmapV8(pathId);
          if (active && remoteV8 && Array.isArray(remoteV8.milestones)) {
            setRoadmapV8(remoteV8);
            setPath(null);
            setLoading(false);
            return;
          }
        } catch {
          // Not a v8 roadmap on server (or legacy path ID) — check local v8 cache before legacy fallback
        }
      }
      if (active && localV8 && Array.isArray(localV8.milestones)) {
        setRoadmapV8(localV8);
        setPath(null);
        setLoading(false);
        return;
      }

      // 2. Seamless fallback to legacy LearningPath
      const local = await getLocalLearningPath(pathId);
      let loaded: LearningPath | null = local;
      let needsLogin = false;

      if (!isAuthenticated) {
        needsLogin = !loaded;
      } else {
        try {
          const remote = await api.get<LearningPath>(`/api/learning/paths/${pathId}`);
          if (remote && remote.id) {
            loaded = remote;
            await saveLocalLearningPath(remote);
          }
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            needsLogin = !loaded;
          }
        }
      }

      if (active) {
        setAuthRequired(needsLogin);
        setPath(loaded);
        setRelatedMatches((loaded?.related_library_assets || []).filter((m) => m.score >= 50));
        const isModDone = (m: LearningModule) => Boolean(m.completed || m.status === 'completed');
        const firstUnlocked =
          loaded?.modules?.find((m) => !isModDone(m)) || loaded?.modules?.[0] || null;
        setActiveModId(firstUnlocked?.id || null);
        setLoading(false);

        if (isAuthenticated && loaded && (!loaded.modules || loaded.modules.length === 0)) {
          handleStreamEnrichModules(loaded.id);
        }
      }
    })();
    return () => {
      active = false;
      labMatchReqRef.current += 1;
    };
  }, [pathId, isAuthenticated, handleStreamEnrichModules]);

  const handleGenerateMindmap = async (mod: LearningModule) => {
    if (!path || !requireSignedIn('tạo sơ đồ tư duy AI')) return;
    setRegeneratingMindmapId(mod.id);
    try {
      const res = await generateModuleMindmap(path.id, mod.id);
      if (res?.mindmap_tree) {
        const updatedPath: LearningPath = {
          ...path,
          modules: path.modules.map((m) =>
            m.id === mod.id ? { ...m, mindmap_tree: res.mindmap_tree } : m
          ),
        };
        setPath(updatedPath);
        await saveLocalLearningPath(updatedPath);
        toast.success('Đã tạo sơ đồ tư duy mới cho module!');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể tạo lại sơ đồ tư duy lúc này.');
    } finally {
      setRegeneratingMindmapId(null);
    }
  };

  const handleSocraticMiniHint = async (q: Question) => {
    const existing = hintMap[q.id];
    const nextStep = Math.min(3, (existing?.step || 0) + 1) as 1 | 2 | 3;
    setHintLoadingId(q.id);
    try {
      const res = await getSocraticHint({
        question_content: q.content,
        options: q.options,
        subject: path?.subject || path?.topic,
        grade_level: user?.grade_level || path?.grade_level,
        hint_step: nextStep,
      });
      setHintMap((prev) => ({
        ...prev,
        [q.id]: {
          hints: [...(prev[q.id]?.hints || []), res.hint],
          step: res.step,
          hasNext: res.has_next_step,
        },
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lấy gợi ý lúc này.');
    } finally {
      setHintLoadingId(null);
    }
  };

  const handleGenerateLab = async (mod: LearningModule, forceRegenerate = false) => {
    if (!path || !requireSignedIn('tạo mô phỏng tương tác')) return;
    const reqToken = ++labMatchReqRef.current;
    setGeneratingLabId(mod.id);
    setRelatedMatches([]);

    api
      .get<LibraryMatchResponse>(
        `/api/library/match?q=${encodeURIComponent(`${path.topic} ${mod.title}`)}&asset_type=INTERACTIVE_LAB`,
        { skipAuth: true }
      )
      .then((m) => {
        if (labMatchReqRef.current !== reqToken) return;
        const filtered = Array.isArray(m?.matches) ? m.matches.filter((item) => item.score >= 50) : [];
        if (filtered.length > 0) setRelatedMatches(filtered.slice(0, 3));
      })
      .catch((err) => {
        console.warn('Related library match lookup skipped:', err);
      });

    try {
      const res = await api.post<{
        html?: string;
        virtual_lab_html?: string;
        source?: string;
        title?: string;
        reused_from_library?: boolean;
        library_asset_id?: string | null;
        match_score?: number | null;
        badge?: string | null;
        related_library_assets?: LibraryMatchItem[];
        path?: LearningPath;
      }>(`/api/learning/paths/${path.id}/modules/${mod.id}/generate-lab`, {
        force_regenerate: forceRegenerate,
      });

      const serverRelated = Array.isArray(res.related_library_assets)
        ? res.related_library_assets.filter((item) => item.score >= 50)
        : [];
      if (serverRelated.length > 0) {
        labMatchReqRef.current += 1;
        setRelatedMatches(serverRelated.slice(0, 3));
      }

      let updatedPath: LearningPath;
      if (res.path) {
        updatedPath = res.path;
      } else {
        const isLabReused = Boolean(res.reused_from_library || res.source === 'library_reuse');
        updatedPath = {
          ...path,
          modules: path.modules.map((m) =>
            m.id === mod.id
              ? {
                  ...m,
                  virtual_lab_html: res.virtual_lab_html || res.html || '',
                  virtual_lab_source: res.source || 'ai',
                  virtual_lab_title: res.title || `Mô phỏng: ${mod.title}`,
                  lab_reused_from_library: isLabReused,
                  lab_library_asset_id: isLabReused ? (res.library_asset_id ?? m.lab_library_asset_id) : null,
                  lab_match_score: isLabReused ? (res.match_score ?? m.lab_match_score) : null,
                  lab_badge: isLabReused ? (res.badge ?? m.lab_badge) : null,
                }
              : m
          ),
        };
      }
      setPath(updatedPath);
      await saveLocalLearningPath(updatedPath);
      toast.success(
        res.source === 'library_reuse' || res.reused_from_library
          ? 'Đã mở tức thì mô phỏng từ Thư viện Tri thức!'
          : 'Đã dựng xong mô phỏng tương tác cho module!'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo mô phỏng tương tác');
    } finally {
      labMatchReqRef.current += 1;
      setGeneratingLabId(null);
    }
  };

  const handleRegenerateLesson = async (mod: LearningModule) => {
    if (!path || !requireSignedIn('tạo lại bài giảng AI')) return;
    setRegeneratingLessonId(mod.id);
    try {
      const updatedPath = await api.post<LearningPath>(
        `/api/learning/paths/${path.id}/modules/${mod.id}/regenerate-lesson`,
        { force_regenerate: true, anonymous_author: anonymousShare }
      );
      setPath(updatedPath);
      await saveLocalLearningPath(updatedPath);
      toast.success('AI đã viết lại phiên bản bài giảng mới theo góc nhìn khác!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể tạo phiên bản AI mới lúc này.');
    } finally {
      setRegeneratingLessonId(null);
    }
  };

  const openQuickPreview = async (item: LibraryMatchItem) => {
    setPreviewLoading(true);
    setPreviewAsset({
      id: item.id,
      slug: item.slug,
      title: item.title,
      asset_type: item.asset_type,
      subject: item.subject,
      grade_level: item.grade_level,
      is_verified: item.is_verified,
    });
    try {
      const full = await api.get<LibraryItem>(`/api/library/${encodeURIComponent(item.slug || item.id)}`, {
        skipAuth: true,
      });
      setPreviewAsset(full);
    } catch {
      toast.error('Không thể tải nhanh tài nguyên từ Thư viện.');
      setPreviewAsset(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCompleteModule = async (mod: LearningModule) => {
    if (!path || !requireSignedIn('lưu tiến độ hoàn thành bài học')) return;
    const modAns = miniAnswers[mod.id] || {};
    const questions = mod.mini_check || [];
    if (questions.length > 0 && Object.keys(modAns).length < questions.length) {
      toast.warning('Hãy trả lời hết câu hỏi kiểm tra nhanh để mở khóa module tiếp theo.');
      return;
    }

    setCompletingModId(mod.id);
    setMiniSubmitted((prev) => ({ ...prev, [mod.id]: true }));

    try {
      const res = await api.post<LearningPath & { path?: LearningPath; score?: number }>(
        `/api/learning/paths/${path.id}/modules/${mod.id}/complete`,
        {
          anonymous_author: anonymousShare,
          mini_check_answers: questions.map((q) => ({
            question_id: q.id,
            selected_index: modAns[q.id] ?? null,
          })),
        }
      );

      let updatedPath: LearningPath;
      if (res.path) {
        updatedPath = res.path;
      } else if (Array.isArray(res.modules) && res.modules.length > 0) {
        updatedPath = res as LearningPath;
      } else {
        const modIdx = path.modules.findIndex((m) => m.id === mod.id);
        updatedPath = {
          ...path,
          modules: path.modules.map((m, idx) => {
            if (m.id === mod.id) {
              return { ...m, status: 'completed', completed_at: new Date().toISOString(), mini_check_score: res.score ?? 10 };
            }
            if (idx === modIdx + 1 && m.status === 'locked') {
              return { ...m, status: 'unlocked' };
            }
            return m;
          }),
        };
      }
      setPath(updatedPath);
      await saveLocalLearningPath(updatedPath);
      awardMetaLearnCoin({
        reason: 'complete_module',
        idempotencyKey: `mod_${path.id}_${mod.id}`,
        label: 'Hoàn thành bài học (+50 MLC)',
      });
      toast.success('Đã hoàn thành module! Module kế tiếp đã được mở khóa.');
      const nextMod = updatedPath.modules.find((_, i) => i > updatedPath.modules.findIndex((x) => x.id === mod.id));
      if (nextMod) setActiveModId(nextMod.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hoàn tất module');
    } finally {
      setCompletingModId(null);
    }
  };

  if (loading) {
    return (
      <Layout>
        <LoadingSpinner label="Đang tải lộ trình cá nhân hóa..." />
      </Layout>
    );
  }

  if (roadmapV8) {
    return (
      <RoadmapV8Workspace
        roadmap={roadmapV8}
        onUpdateRoadmap={setRoadmapV8}
        isAuthenticated={isAuthenticated}
        onRequireLogin={requireSignedIn}
      />
    );
  }

  if (!path) {
    if (authRequired || !isAuthenticated) {
      return (
        <Layout>
          <EmptyState
            icon={Lock}
            title="Đăng nhập để xem lộ trình học"
            description="Lộ trình học cá nhân hóa được bảo vệ theo tài khoản của bạn. Vui lòng đăng nhập để tiếp tục."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link
                  to="/login"
                  state={{ from: location.pathname }}
                  className="btn-accent"
                >
                  Đăng nhập để tiếp tục
                </Link>
                <Link to="/learn" className="btn-secondary">
                  <ArrowLeft className="h-4 w-4" /> Quay lại Học thích ứng
                </Link>
              </div>
            }
          />
        </Layout>
      );
    }
    return (
      <Layout>
        <EmptyState
          icon={Brain}
          title="Không tìm thấy lộ trình học"
          description="Lộ trình có thể đã bị xóa hoặc thuộc tài khoản khác."
          action={
            <Link to="/learn" className="btn-primary">
              <ArrowLeft className="h-4 w-4" /> Tạo lộ trình mới
            </Link>
          }
        />
      </Layout>
    );
  }

  const isModuleDone = (m: LearningModule) => Boolean(m.completed || m.status === 'completed');
  const isModuleLocked = (m: LearningModule, idx: number) => {
    if (m.status === 'unlocked' || m.status === 'completed' || m.completed) return false;
    if (m.status === 'locked') return true;
    return idx > 0 && !isModuleDone(path.modules[idx - 1]);
  };

  const report = path.diagnostic_report;
  const activeMod = path.modules.find((m) => m.id === activeModId) || path.modules[0] || null;
  const completedCount = path.modules.filter(isModuleDone).length;
  const progressPct = path.modules.length > 0 ? Math.round((completedCount / path.modules.length) * 100) : path.progress_percent || 0;
  const reportScore = report?.mastery_score ?? report?.score ?? 0;
  const visibleRelatedMatches = relatedMatches.filter((m) => m.score >= 50);
  const isPreviewLesson = previewAsset?.asset_type === 'LESSON';

  const resolvedMindmap: MindmapNode | null = activeMod
    ? activeMod.mindmap_tree ||
      (activeMod.visual_mermaid || activeMod.mermaid_diagram
        ? parseLegacyDiagramToTree((activeMod.visual_mermaid || activeMod.mermaid_diagram)!)
        : null)
    : null;

  return (
    <Layout>
      <div className="learning-path-body space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link to="/learn" className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" /> Tất cả lộ trình
            </Link>
            <h1 className="text-2xl font-bold text-ink">{path.topic}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="badge-neutral">{path.self_level || path.current_level || 'Cơ bản'}</span>
              <span className="badge-accent">{path.goal || path.learning_goal || 'Hiểu bản chất'}</span>
              <span className="badge-success tabular-nums">
                {completedCount}/{path.modules.length} module ({progressPct}%)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleStreamEnrichModules(path.id)}
              disabled={streamingModules}
              className="btn-accent px-3 py-1.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {streamingModules ? 'Đang tạo & bổ sung AI...' : 'Tạo / Bổ sung học liệu AI'}
            </button>
            {user && (
              <Link to="/lessons/studio" className="btn-secondary px-3 py-1.5 text-xs">
                <BookOpen className="h-3.5 w-3.5 text-accent-600" /> Studio Bài giảng
              </Link>
            )}
            {report && (
              <button type="button" onClick={() => window.print()} className="btn-secondary px-3 py-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" /> In / Lưu PDF ôn tập
              </button>
            )}
            {report && (
              <div className="card px-4 py-2.5 text-right">
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">Điểm chẩn đoán đầu vào</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-ink">
                  {formatScore(reportScore)}/10
                </p>
                <p className="text-xs text-ink-muted">
                  Đúng {report.correct_count}/{report.total_questions} câu
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Privacy Toggle Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-muted/40 px-4 py-2.5 text-xs text-ink-secondary">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={anonymousShare}
              onChange={(e) => setAnonymousShare(e.target.checked)}
            />
            <span>Ẩn danh tác giả khi tự động chia sẻ lên Thư viện chung</span>
          </label>
          <span className="text-ink-muted">Kiến thức chất lượng được đồng bộ giúp học sinh cùng khóa học nhanh hơn.</span>
        </div>

        {/* Live Knowledge Flywheel SSE Panel */}
        {(streamingModules || streamLibraryHit || streamProgress) && (
          <section className="card space-y-4 border-accent-300 p-5 dark:border-accent-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className={`h-4 w-4 text-accent-600 ${streamingModules ? 'animate-pulse' : ''}`} />
                <h2 className="text-sm font-semibold text-ink">
                  {streamingModules
                    ? 'Đang mở kiến thức cốt lõi & biên soạn phần bổ sung theo trình độ của bạn...'
                    : 'Đã hoàn tất tổng hợp bổ sung AI'}
                </h2>
              </div>
              {!streamingModules && (
                <button
                  type="button"
                  onClick={() => {
                    setStreamLibraryHit(null);
                    setStreamProgress(null);
                  }}
                  className="btn-ghost px-2 py-1 text-xs"
                >
                  Đóng khung xem nhanh
                </button>
              )}
            </div>

            {streamLibraryHit && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                <span className="badge-success">
                  <Zap className="h-3 w-3" /> Kiến thức nền sẵn sàng tức thì từ Thư viện
                </span>
                {streamLibraryHit.title && <h3 className="text-base font-bold text-ink">{streamLibraryHit.title}</h3>}
                {streamLibraryHit.mindmap_tree && (
                  <InteractiveMindmap data={streamLibraryHit.mindmap_tree} title={streamLibraryHit.title} height={320} />
                )}
                {streamLibraryHit.content_markdown && <MarkdownRichBlock markdown={streamLibraryHit.content_markdown} />}
              </div>
            )}

            {streamingModules && streamProgress && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-200 bg-accent-50/40 px-4 py-3 text-xs dark:border-accent-900/60 dark:bg-accent-950/25">
                <div className="flex items-center gap-2.5 text-ink">
                  <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-accent-300 border-t-accent-600" />
                  <span className="font-medium">{streamProgress.message}</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
                  {streamProgress.completedModules > 0 && (
                    <span className="badge-success">+{streamProgress.completedModules} module đã sẵn sàng</span>
                  )}
                  {streamProgress.charsReceived > 0 && (
                    <span>Đã nhận {streamProgress.charsReceived} ký tự</span>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4-Layer Diagnostic Capability Map */}
        {report && (
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-ink">Báo cáo chẩn đoán năng lực 4 lớp</h2>
              {report.summary && (
                <p className="reading-prose mt-1 text-ink-secondary">
                  <MathText text={report.summary} />
                </p>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <LayerCard
                title="1. Kiến thức nền (Đã vững)"
                subtitle="Phần bạn đã hiểu đúng và phản xạ ổn định"
                icon={CheckCircle2}
                tone="emerald"
                items={report.foundations || []}
                emptyText="Chưa ghi nhận kiến thức nền vững ở lượt chẩn đoán này."
              />
              <LayerCard
                title="2. Lỗ hổng kiến thức"
                subtitle="Kiến thức chưa nắm hoặc bỏ trống câu hỏi"
                icon={HelpCircle}
                tone="amber"
                items={report.gaps || []}
                emptyText="Tuyệt vời! Không phát hiện lỗ hổng nghiêm trọng."
              />
              <LayerCard
                title="3. Kiến thức sai / Hiểu nhầm"
                subtitle="Lý do bạn chọn nhầm phương án nhiễu"
                icon={AlertTriangle}
                tone="rose"
                items={report.misconceptions || []}
                emptyText="Không phát hiện hiểu nhầm đặc trưng."
              />
              <LayerCard
                title="4. Cảnh báo đoán mò"
                subtitle="Phản xạ quá nhanh (< 3s) dù chọn đúng hay sai"
                icon={Zap}
                tone="violet"
                items={report.guesses || []}
                emptyText="Thời gian làm bài hợp lý, không phát hiện dấu hiệu đoán mò."
              />
            </div>
          </section>
        )}

        {/* Personalized Modules */}
        <section className="grid gap-6 lg:grid-cols-[280px_1fr] print:block">
          {/* Module stepper sidebar */}
          <div className="no-print space-y-2">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
              Lộ trình từng bước
            </h2>
            {path.modules.map((mod, idx) => {
              const isSelected = activeMod?.id === mod.id;
              const isLocked = isModuleLocked(mod, idx);
              const isDone = isModuleDone(mod);

              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => !isLocked && setActiveModId(mod.id)}
                  disabled={isLocked}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'border-accent-500 bg-accent-50/70 dark:border-accent-600 dark:bg-accent-950/40'
                      : isLocked
                      ? 'cursor-not-allowed border-line bg-surface-muted/50 opacity-60'
                      : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isLocked
                        ? 'bg-surface-muted text-ink-muted'
                        : 'bg-ink text-ink-inverse'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : isLocked ? <Lock className="h-3 w-3" /> : idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{mod.title}</p>
                    <p className="text-[11px] text-ink-muted">
                      {isDone
                        ? 'Đã hoàn thành'
                        : isLocked
                        ? 'Chưa mở khóa'
                        : mod.estimated_minutes
                        ? `~${mod.estimated_minutes} phút`
                        : 'Sẵn sàng học'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Module Detail */}
          {activeMod && (
            <div className="space-y-6">
              <div className={`card space-y-5 p-5 sm:p-6 ${sprintMode ? 'ring-2 ring-amber-400/60' : ''}`}>
                <div className="border-b border-line pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge-accent font-mono">
                      Module {path.modules.findIndex((m) => m.id === activeMod.id) + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSprintMode((s) => !s)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        sprintMode
                          ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'border-line text-ink-muted hover:bg-surface-muted'
                      }`}
                    >
                      {sprintMode ? 'Học nhanh 3–5p (Đang bật)' : 'Chế độ học nhanh 3–5p'}
                    </button>
                    {(activeMod.reused_from_library || activeMod.lesson_source === 'library_reuse') && (
                      <span className="badge-success">
                        <Zap className="h-3 w-3" />
                        Tải tức thì từ Thư viện
                      </span>
                    )}
                    {isModuleDone(activeMod) && (
                      <span className="badge-success">
                        <CheckCircle2 className="h-3 w-3" /> Đã hoàn thành
                      </span>
                    )}
                    <div className="no-print ml-auto flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRegenerateLesson(activeMod)}
                        disabled={regeneratingLessonId === activeMod.id}
                        className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {regeneratingLessonId === activeMod.id ? 'Đang viết lại...' : 'Viết lại góc nhìn mới'}
                      </button>
                      <button type="button" onClick={() => window.print()} className="btn-ghost px-2.5 py-1 text-xs">
                        <Printer className="h-3.5 w-3.5" /> In / Lưu PDF
                      </button>
                    </div>
                  </div>
                  <h2 className="mt-2 text-xl font-bold text-ink">{activeMod.title}</h2>
                  {(activeMod.objective || activeMod.summary) && (
                    <p className="reading-prose mt-1 text-ink-secondary">
                      <MathText text={activeMod.objective || activeMod.summary} />
                    </p>
                  )}
                </div>

                {/* Multimodal Blocks */}
                {activeMod.blocks && activeMod.blocks.length > 0 && (
                  <div className="space-y-4">
                    {activeMod.blocks.map((blk, i) => (
                      <ModuleBlockRenderer key={i} block={blk} />
                    ))}
                  </div>
                )}

                {activeMod.key_formulas && activeMod.key_formulas.length > 0 && (
                  <div className="print-avoid-break rounded-2xl border-l-4 border-l-accent-600 border-y border-r border-accent-500/30 bg-accent-500/5 p-4 sm:p-5">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-accent-700 dark:text-accent-300">
                      Định nghĩa & Công thức trọng tâm
                    </p>
                    <div className="space-y-2 overflow-x-auto text-[15px] leading-[1.72]">
                      {activeMod.key_formulas.map((f, fi) => (
                        <MathText key={fi} text={f.includes('$') ? f : `$$${f}$$`} block className="reading-prose" />
                      ))}
                    </div>
                  </div>
                )}

                {activeMod.content_markdown && (
                  <div className="overflow-x-auto text-[15.5px] leading-[1.72]">
                    <MarkdownRichBlock markdown={activeMod.content_markdown} />
                  </div>
                )}

                {/* Interactive JSON-Tree Mindmap Section */}
                <div className="space-y-3 border-t border-line pt-5">
                  <div className="no-print flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
                      <Network className="h-4 w-4 text-accent-600" />
                      Sơ đồ tư duy tương tác
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleGenerateMindmap(activeMod)}
                      disabled={regeneratingMindmapId === activeMod.id}
                      className="btn-secondary min-h-[34px] px-3 py-1 text-xs"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${regeneratingMindmapId === activeMod.id ? 'animate-spin' : ''}`} />
                      {regeneratingMindmapId === activeMod.id ? 'Đang tạo sơ đồ...' : 'Tạo lại sơ đồ tư duy'}
                    </button>
                  </div>

                  {resolvedMindmap ? (
                    <InteractiveMindmap data={resolvedMindmap} title={activeMod.title} height={400} />
                  ) : (
                    <div className="no-print rounded-xl border border-dashed border-line-strong bg-surface-muted/40 p-6 text-center text-xs text-ink-muted">
                      Module này chưa có sơ đồ tư duy. Nhấn <strong>&ldquo;Tạo lại sơ đồ tư duy&rdquo;</strong> để AI tóm lược thành cây kiến thức tương tác.
                    </div>
                  )}
                </div>

                {activeMod.visual_svg && (
                  <ModuleBlockRenderer block={{ type: 'svg', title: 'Hình minh họa trực quan', content: activeMod.visual_svg }} />
                )}

                {/* Virtual Lab Section */}
                <div className="border-t border-line pt-5">
                  <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
                        <FlaskConical className="h-4 w-4 text-accent-600" />
                        Mô phỏng trực quan tương tác
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Kéo thả tham số trực tiếp để kiểm chứng quy luật bài học.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleGenerateLab(activeMod, false)}
                        disabled={generatingLabId === activeMod.id}
                        className="btn-accent text-xs"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        {generatingLabId === activeMod.id
                          ? 'Đang tạo mô phỏng...'
                          : activeMod.virtual_lab_html
                          ? 'Tải lại mô phỏng'
                          : 'Mở mô phỏng tương tác'}
                      </button>
                      {activeMod.virtual_lab_html && (
                        <button
                          type="button"
                          onClick={() => handleGenerateLab(activeMod, true)}
                          disabled={generatingLabId === activeMod.id}
                          className="btn-secondary text-xs"
                        >
                          <Sparkles className="h-3.5 w-3.5" /> Tạo phiên bản mới
                        </button>
                      )}
                    </div>
                  </div>

                  {visibleRelatedMatches.length > 0 && (
                    <div className="no-print mb-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
                      <p className="mb-1.5 font-semibold text-amber-900 dark:text-amber-200">
                        Mô phỏng & bài giảng liên quan trong Thư viện:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {visibleRelatedMatches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => openQuickPreview(m)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-surface px-2.5 py-1 font-medium text-ink hover:bg-amber-100 dark:border-amber-800"
                          >
                            <FlaskConical className="h-3 w-3" />
                            <span>{m.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeMod.virtual_lab_html ? (
                    <VirtualLabSandbox
                      html={activeMod.virtual_lab_html}
                      title={activeMod.virtual_lab_title || activeMod.title}
                      source={activeMod.virtual_lab_source}
                      loading={generatingLabId === activeMod.id}
                    />
                  ) : (
                    <div className="no-print rounded-xl border border-dashed border-line-strong bg-surface-muted/40 p-6 text-center text-xs text-ink-muted">
                      Nhấn <strong>&ldquo;Mở mô phỏng tương tác&rdquo;</strong> để trải nghiệm thí nghiệm trực quan cho module này.
                    </div>
                  )}
                </div>
              </div>

              {/* Mini-Check Quiz with Socratic Hints */}
              <div className="card space-y-5 p-5 sm:p-6">
                <div>
                  <h3 className="text-base font-semibold text-ink">Kiểm tra nhanh (Mini-Check)</h3>
                  <p className="text-xs text-ink-muted">
                    Hoàn thành các câu hỏi bên dưới để xác nhận hiểu bài và mở khóa module tiếp theo.
                  </p>
                </div>

                {activeMod.mini_check && activeMod.mini_check.length > 0 ? (
                  <div className="space-y-4">
                    {activeMod.mini_check.map((q, qi) => {
                      const selected = miniAnswers[activeMod.id]?.[q.id];
                      const showFeedback = Boolean(miniSubmitted[activeMod.id] || isModuleDone(activeMod));
                      const qHint = hintMap[q.id];
                      return (
                        <div key={q.id} className="print-avoid-break rounded-xl border border-line p-4">
                          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                            <div className="reading-prose font-medium text-ink">
                              <span className="mr-1.5 font-mono text-xs text-ink-muted">Câu {qi + 1}.</span>
                              <MathText text={q.content} />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSocraticMiniHint(q)}
                              disabled={hintLoadingId === q.id || (qHint && !qHint.hasNext)}
                              className="no-print btn-secondary min-h-[32px] shrink-0 px-2.5 py-1 text-xs"
                            >
                              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                              {hintLoadingId === q.id
                                ? 'Đang gợi ý...'
                                : qHint
                                ? qHint.hasNext
                                  ? `💡 Gợi ý bước ${qHint.step + 1}`
                                  : 'Đủ 3 gợi ý'
                                : '💡 Gợi ý từng bước'}
                            </button>
                          </div>

                          {qHint && qHint.hints.length > 0 && (
                            <div className="mb-3 space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm dark:border-amber-900/60 dark:bg-amber-950/30">
                              {qHint.hints.map((h, hi) => (
                                <p key={hi} className="text-ink">
                                  <strong className="font-mono text-xs text-amber-700 dark:text-amber-400">Gợi ý {hi + 1}: </strong>
                                  <MathText text={h} />
                                </p>
                              ))}
                            </div>
                          )}

                          <div className="grid gap-2 sm:grid-cols-2">
                            {q.options.map((opt, oi) => {
                              const isChosen = selected === oi;
                              const isCorrect = q.correct_index === oi;
                              let cls = 'border-line bg-surface text-ink-secondary hover:bg-surface-muted';
                              if (showFeedback && isCorrect) {
                                cls = 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200';
                              } else if (showFeedback && isChosen && !isCorrect) {
                                cls = 'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-200';
                              } else if (isChosen) {
                                cls = 'border-accent-500 bg-accent-50 text-accent-900 dark:border-accent-600 dark:bg-accent-950/50 dark:text-accent-100';
                              }
                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() =>
                                    setMiniAnswers((prev) => ({
                                      ...prev,
                                      [activeMod.id]: { ...(prev[activeMod.id] || {}), [q.id]: oi },
                                    }))
                                  }
                                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${cls}`}
                                >
                                  <span className="font-mono font-semibold">{optionLetter(oi)}.</span>
                                  <MathText text={opt} className="min-w-0 flex-1" />
                                </button>
                              );
                            })}
                          </div>
                          {showFeedback && q.explanation && (
                            <p className="mt-2.5 text-sm text-ink-secondary">
                              <strong className="font-semibold text-ink">Giải thích:</strong> <MathText text={q.explanation} />
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">Module này không yêu cầu câu hỏi kiểm tra nhanh.</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCompleteModule(activeMod)}
                    disabled={completingModId === activeMod.id}
                    className="btn-primary min-h-[44px] md:min-h-[38px]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {completingModId === activeMod.id
                      ? 'Đang lưu...'
                      : isModuleDone(activeMod)
                      ? 'Cập nhật hoàn thành'
                      : 'Hoàn thành & Mở khóa bài tiếp theo'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Inline Quick Preview Modal */}
      {previewAsset && (
        <div
          className={`${isPreviewLesson ? 'print-modal-overlay' : 'no-print'} fixed inset-0 z-[85] flex items-center justify-center bg-zinc-950/65 p-3 sm:p-6`}
          onClick={() => setPreviewAsset(null)}
          role="dialog"
          aria-modal="true"
          aria-label={previewAsset.title}
        >
          <div
            className="print-modal-dialog flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0 pr-3">
                <h3 className="truncate text-sm font-semibold text-ink">{previewAsset.title}</h3>
                <p className="text-[11px] text-ink-muted">
                  {previewAsset.subject}
                  {previewAsset.grade_level ? ` • ${previewAsset.grade_level}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isPreviewLesson && !previewLoading && (
                  <button type="button" onClick={() => window.print()} className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs">
                    <Printer className="h-3.5 w-3.5" /> In / Lưu PDF
                  </button>
                )}
                <Link
                  to={`/library?lab=${encodeURIComponent(previewAsset.slug || previewAsset.id)}`}
                  className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs"
                >
                  Mở trong Thư viện
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewAsset(null)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
                  aria-label="Đóng xem nhanh"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="print-modal-body flex-1 overflow-auto p-4">
              {previewLoading ? (
                <div className="h-[360px] animate-pulse rounded-xl bg-surface-muted" />
              ) : isPreviewLesson ? (
                <MarkdownRichBlock markdown={previewAsset.content_markdown || ''} />
              ) : (
                <VirtualLabSandbox
                  html={previewAsset.lab_html_code || previewAsset.html_content || ''}
                  title={previewAsset.title}
                  source={previewAsset.is_verified ? 'verified' : 'library_reuse'}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
