import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Lightbulb,
  List,
  Maximize2,
  Minimize2,
  NotebookPen,
  Sparkles,
  Sun,
  Trophy,
  Type,
  X,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { MathText } from '@/components/MathText';
import { EmptyState } from '@/components/EmptyState';
import { PedagogicalCalloutBlock } from '@/components/learning/PedagogicalCalloutBlock';
import { WorkedExampleStepper } from '@/components/learning/WorkedExampleStepper';
import {
  EmbeddedLessonInteractiveExercises,
  EmbeddedLessonLab,
  EmbeddedLessonWidget,
} from '@/components/learning/EmbeddedLessonWidgets';
import {
  InteractiveCheckpointDeck,
  getSavedLessonMistakes,
  removeSavedLessonMistake,
  type LessonCheckpointMistake,
} from '@/components/learning/InteractiveCheckpointDeck';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getMistakesV2 } from '@/lib/api';
import {
  getCurriculumProgress,
  saveCurriculumLessonState,
  type CurriculumLessonProgressRecord,
} from '@/lib/apiV7Learning';
import { ALL_CURRICULUM_LESSONS, getLessonById } from '@/curriculum';
import type { CurriculumLesson, LearnWorkspaceMode } from '@/curriculum/types';
import type { MistakeNotebookEntry } from '@/types/v2';

type ReaderFontSize = 'sm' | 'md' | 'lg';
type ReaderSurface = 'default' | 'sepia' | 'high-contrast';

const LEVEL_BADGE: Record<CurriculumLesson['level'], { label: string; cls: string }> = {
  co_ban: {
    label: 'Cơ bản',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  nang_cao: {
    label: 'Nâng cao',
    cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  luyen_thi: {
    label: 'Luyện thi',
    cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
};

function resolveInitialReaderMode(params: URLSearchParams): LearnWorkspaceMode {
  const modeParam = params.get('mode');
  if (
    modeParam === 'theory' ||
    modeParam === 'examples' ||
    modeParam === 'practice' ||
    modeParam === 'mistakes'
  ) {
    return modeParam;
  }
  const sectionParam = params.get('section');
  if (sectionParam === 'sec-examples') return 'examples';
  if (sectionParam === 'sec-checkpoints') return 'practice';
  if (sectionParam === 'sec-mistakes') return 'mistakes';
  return 'theory';
}

export const InteractiveLessonReader: React.FC = () => {
  const { lessonId } = useParams<{ lessonId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { isAuthenticated } = useAuth();

  const lesson = useMemo(
    () => (lessonId ? getLessonById(lessonId) : undefined),
    [lessonId]
  );

  const [readerMode, setReaderMode] = useState<LearnWorkspaceMode>(() =>
    resolveInitialReaderMode(searchParams)
  );
  const [progressRec, setProgressRec] = useState<CurriculumLessonProgressRecord | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('sec-warmup');
  const [scrollPct, setScrollPct] = useState<number>(0);

  // Mistakes & Formula Reference state
  const [lessonMistakes, setLessonMistakes] = useState<LessonCheckpointMistake[]>([]);
  const [subjectMistakes, setSubjectMistakes] = useState<MistakeNotebookEntry[]>([]);
  const [loadingSubjectMistakes, setLoadingSubjectMistakes] = useState(false);
  const [showFormulaCheatSheet, setShowFormulaCheatSheet] = useState(false);

  // Reader UX Controls
  const [focusMode, setFocusMode] = useState(false);
  const [fontSize, setFontSize] = useState<ReaderFontSize>('md');
  const [surface, setSurface] = useState<ReaderSurface>('default');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const noteSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPctRef = useRef<number>(0);
  const latestSectionRef = useRef<string>('sec-warmup');

  // Sync mode if URL query changes externally
  useEffect(() => {
    setReaderMode(resolveInitialReaderMode(searchParams));
  }, [searchParams]);

  // Extract lesson formula/tip callouts for Mode 2 quick reference & trap callouts for Mode 4
  const { formulaCallouts, trapCallouts } = useMemo(() => {
    if (!lesson) return { formulaCallouts: [], trapCallouts: [] };
    const formulas = [];
    const traps = [];
    for (const sec of lesson.sections) {
      for (const c of sec.callouts || []) {
        if (c.kind === 'formula' || c.kind === 'tip') formulas.push({ section: sec.heading, callout: c });
        if (c.kind === 'trap') traps.push({ section: sec.heading, callout: c });
      }
    }
    return { formulaCallouts: formulas, trapCallouts: traps };
  }, [lesson]);

  // Dynamic Table of Contents matching the active learning mode
  const tocItems = useMemo(() => {
    if (!lesson) return [];
    if (readerMode === 'examples') {
      return [
        ...(formulaCallouts.length > 0
          ? [{ id: 'sec-formula-ref', label: 'Tóm tắt công thức nhanh' }]
          : []),
        ...lesson.workedExamples.map((ex, idx) => ({
          id: `example-${ex.id}`,
          label: `Ví dụ ${idx + 1}. ${ex.title}`,
        })),
      ];
    }
    if (readerMode === 'practice') {
      return [
        { id: 'sec-practice-interactive', label: 'Thực hành kéo thả & hình khối' },
        { id: 'sec-checkpoints', label: `Trạm kiểm tra (${lesson.checkpoints.length} câu)` },
        { id: 'sec-practice-next', label: 'Bước tiếp theo' },
      ];
    }
    if (readerMode === 'mistakes') {
      return [
        { id: 'sec-lesson-mistakes', label: `Câu làm nhầm (${lessonMistakes.length})` },
        { id: 'sec-lesson-traps', label: `Bẫy đề thi cần tránh (${trapCallouts.length})` },
        { id: 'sec-notebook-mistakes', label: `Sổ tay môn ${lesson.subjectLabel}` },
        { id: 'sec-lesson-notes', label: 'Ghi chú & Trọng tâm' },
      ];
    }
    return [
      { id: 'sec-warmup', label: '1. Khởi động & Bản chất' },
      ...lesson.sections.map((s, idx) => ({
        id: s.id,
        label: `2.${idx + 1}. ${s.heading}`,
      })),
      { id: 'sec-interactive-practice', label: '3. Thực hành tương tác nhanh' },
      { id: 'sec-summary', label: '4. Ghi nhớ cốt lõi' },
    ];
  }, [lesson, readerMode, formulaCallouts.length, lessonMistakes.length, trapCallouts.length]);

  // Next / Previous lesson in same subject & grade
  const { prevLesson, nextLesson } = useMemo(() => {
    if (!lesson) return { prevLesson: null, nextLesson: null };
    const siblings = ALL_CURRICULUM_LESSONS.filter(
      (l) => l.subject === lesson.subject
    ).sort(
      (a, b) =>
        a.grade - b.grade ||
        a.chapterOrder - b.chapterOrder ||
        a.lessonOrder - b.lessonOrder
    );
    const idx = siblings.findIndex((l) => l.id === lesson.id);
    return {
      prevLesson: idx > 0 ? siblings[idx - 1] : null,
      nextLesson: idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null,
    };
  }, [lesson]);

  // Load saved progress, note, bookmark & saved lesson checkpoint mistakes
  useEffect(() => {
    if (!lesson) return;
    let alive = true;
    setLessonMistakes(getSavedLessonMistakes(lesson.id));

    getCurriculumProgress()
      .then((res) => {
        if (!alive) return;
        const rec = res.items[lesson.id] || null;
        setProgressRec(rec);
        setNoteDraft(rec?.note || '');
        const initialTarget = searchParams.get('section') || rec?.last_section_id;
        if (initialTarget && readerMode === 'theory') {
          window.setTimeout(() => {
            const el = document.getElementById(initialTarget);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 180);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      alive = false;
    };
  }, [lesson, searchParams, readerMode]);

  // Fetch related exam/manual mistakes from Sổ tay when entering Mode 4
  useEffect(() => {
    if (!lesson || !isAuthenticated || readerMode !== 'mistakes') return;
    let alive = true;
    setLoadingSubjectMistakes(true);
    getMistakesV2({ subject: lesson.subjectLabel, limit: 5 })
      .then((res) => {
        if (alive) setSubjectMistakes(res.items || []);
      })
      .catch(() => {
        if (alive) setSubjectMistakes([]);
      })
      .finally(() => {
        if (alive) setLoadingSubjectMistakes(false);
      });
    return () => {
      alive = false;
    };
  }, [lesson, isAuthenticated, readerMode]);

  // Broadcast live presence context
  useEffect(() => {
    if (!lesson || typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('metalearn:presence-context', {
        detail: {
          activityLabel: `Đang học bài ${lesson.title} · Góc Học Tập`,
          detail: `${lesson.subjectLabel} · Lớp ${lesson.grade}`,
        },
      })
    );
    return () => {
      window.dispatchEvent(new CustomEvent('metalearn:presence-context', { detail: null }));
    };
  }, [lesson]);

  // Sync Focus Reader Mode with Layout Zen Mode
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('metalearn:set-exam-focus', { detail: { active: focusMode } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('metalearn:set-exam-focus', { detail: { active: false } })
      );
    };
  }, [focusMode]);

  const scheduleStateSave = useCallback(
    (sectionId: string, pct: number) => {
      if (!lesson) return;
      latestSectionRef.current = sectionId;
      latestPctRef.current = Math.max(latestPctRef.current, pct);
      if (stateSaveTimerRef.current) clearTimeout(stateSaveTimerRef.current);
      stateSaveTimerRef.current = setTimeout(() => {
        void saveCurriculumLessonState(lesson.id, {
          last_section_id: latestSectionRef.current,
          progress_pct: latestPctRef.current,
        }).then((updated) => setProgressRec(updated));
      }, 1600);
    },
    [lesson]
  );

  // IntersectionObserver for Sticky TOC + reading progress bar
  useEffect(() => {
    if (!lesson || typeof window === 'undefined') return;
    const ids = tocItems.map((t) => t.id);

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (entry.isIntersecting) {
                  setActiveSectionId(entry.target.id);
                  if (readerMode === 'theory') {
                    const idx = ids.indexOf(entry.target.id);
                    const pct =
                      ids.length > 1
                        ? Math.min(95, Math.round(((idx + 1) / ids.length) * 90))
                        : 50;
                    scheduleStateSave(entry.target.id, pct);
                  }
                  break;
                }
              }
            },
            { rootMargin: '-18% 0px -65% 0px', threshold: 0.05 }
          )
        : null;

    if (observer) {
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      }
    }

    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100)));
      setScrollPct(pct);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (stateSaveTimerRef.current) clearTimeout(stateSaveTimerRef.current);
    };
  }, [lesson, tocItems, readerMode, scheduleStateSave]);

  const switchReaderMode = (nextMode: LearnWorkspaceMode) => {
    setReaderMode(nextMode);
    setMobileTocOpen(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('section');
    if (nextMode === 'theory') {
      nextParams.delete('mode');
    } else {
      nextParams.set('mode', nextMode);
    }
    setSearchParams(nextParams, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleBookmark = async () => {
    if (!lesson) return;
    const next = !progressRec?.bookmarked;
    const updated = await saveCurriculumLessonState(lesson.id, { bookmarked: next });
    setProgressRec(updated);
    toast.success(next ? 'Đã lưu bài học vào mục Yêu thích!' : 'Đã bỏ đánh dấu bài học.');
  };

  const handleNoteChange = (nextVal: string) => {
    setNoteDraft(nextVal);
    if (!lesson) return;
    setSavingNote(true);
    if (noteSaveTimerRef.current) clearTimeout(noteSaveTimerRef.current);
    noteSaveTimerRef.current = setTimeout(() => {
      void saveCurriculumLessonState(lesson.id, { note: nextVal })
        .then((updated) => setProgressRec(updated))
        .finally(() => setSavingNote(false));
    }, 900);
  };

  const handleDismissLessonMistake = (checkpointId: string) => {
    if (!lesson) return;
    removeSavedLessonMistake(lesson.id, checkpointId);
    setLessonMistakes((prev) => prev.filter((m) => m.checkpointId !== checkpointId));
    toast.success('Đã đánh dấu nắm vững câu này!');
  };

  const scrollToSection = (id: string) => {
    setMobileTocOpen(false);
    setActiveSectionId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (!lesson) {
    return (
      <Layout>
        <div className="py-10">
          <EmptyState
            icon={BookOpen}
            title="Không tìm thấy bài học này"
            description="Bài học có thể đã được di chuyển hoặc đường dẫn chưa chính xác."
            action={
              <Link to="/learn" className="btn-accent text-xs">
                Quay về Góc Học Tập
              </Link>
            }
          />
        </div>
      </Layout>
    );
  }

  const fontCls =
    fontSize === 'sm'
      ? 'text-[14px] leading-[1.68]'
      : fontSize === 'lg'
      ? 'text-[17px] leading-[1.78]'
      : 'text-[15.5px] leading-[1.72]';

  const surfaceCls =
    surface === 'sepia'
      ? 'rounded-3xl bg-[#faf4e8] text-[#2c241b] dark:bg-[#1f1c18] dark:text-[#ece5d8] p-4 sm:p-8 border border-amber-900/15'
      : surface === 'high-contrast'
      ? 'rounded-3xl bg-white text-slate-950 dark:bg-zinc-950 dark:text-zinc-50 p-4 sm:p-8 border border-line'
      : '';

  const levelMeta = LEVEL_BADGE[lesson.level] || LEVEL_BADGE.co_ban;

  const readerModePills: Array<{
    id: LearnWorkspaceMode;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'theory',
      label: 'Lý thuyết & Mô phỏng',
      shortLabel: 'Lý thuyết',
      icon: BookOpen,
    },
    {
      id: 'examples',
      label: 'Ví dụ giải nhanh',
      shortLabel: 'Ví dụ',
      icon: Lightbulb,
      badge: lesson.workedExamples.length,
    },
    {
      id: 'practice',
      label: 'Luyện tập & Flashcard',
      shortLabel: 'Luyện tập',
      icon: Trophy,
      badge: lesson.checkpoints.length,
    },
    {
      id: 'mistakes',
      label: 'Ôn lỗi sai',
      shortLabel: 'Lỗi sai',
      icon: BookOpenCheck,
      badge: lessonMistakes.length > 0 ? lessonMistakes.length : undefined,
    },
  ];

  return (
    <Layout>
      {/* Top Sticky Lesson Toolbar + Progress Bar */}
      <div className="sticky top-[var(--header-height)] z-20 -mx-4 mb-4 border-b border-line bg-surface px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/learn')}
              className="btn-ghost min-h-[40px] shrink-0 px-2 text-xs"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Góc Học Tập</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTocOpen(true)}
              className="btn-secondary min-h-[40px] shrink-0 px-2.5 text-xs lg:hidden"
            >
              <List className="h-4 w-4" /> Mục lục
            </button>
            <p className="min-w-0 truncate text-xs font-bold text-ink">
              <MathText text={lesson.title} />
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {/* Font Scale */}
            <div className="hidden items-center rounded-xl border border-line bg-surface-muted/60 p-0.5 sm:inline-flex">
              <Type className="mx-1.5 h-3.5 w-3.5 text-ink-muted" />
              {(
                [
                  { id: 'sm', label: 'Nhỏ' },
                  { id: 'md', label: 'Vừa' },
                  { id: 'lg', label: 'Lớn' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFontSize(f.id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    fontSize === f.id
                      ? 'bg-surface text-accent-600 shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Eye Comfort Surface */}
            <button
              type="button"
              onClick={() =>
                setSurface((s) =>
                  s === 'default' ? 'sepia' : s === 'sepia' ? 'high-contrast' : 'default'
                )
              }
              className="btn-secondary min-h-[40px] px-2.5 text-xs"
              title="Đổi nền đọc êm mắt (Mặc định / Giấy ấm / Tương phản cao)"
            >
              <Sun className="h-4 w-4 text-amber-500" />
              <span className="hidden md:inline">
                {surface === 'sepia'
                  ? 'Giấy ấm'
                  : surface === 'high-contrast'
                  ? 'Tương phản'
                  : 'Nền chuẩn'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className={`btn-secondary min-h-[40px] px-2.5 text-xs ${
                notesOpen ? 'border-accent-500 text-accent-600' : ''
              }`}
              title="Ghi chú cá nhân cho bài học"
            >
              <NotebookPen className="h-4 w-4" />
              <span className="hidden md:inline">Ghi chú</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleBookmark()}
              className="btn-secondary min-h-[40px] px-2.5 text-xs"
              aria-label={progressRec?.bookmarked ? 'Bỏ đánh dấu bài học' : 'Đánh dấu yêu thích'}
              title="Đánh dấu bài học yêu thích"
            >
              {progressRec?.bookmarked ? (
                <BookmarkCheck className="h-4 w-4 text-amber-500" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setFocusMode((f) => !f)}
              className={`btn-secondary min-h-[40px] px-2.5 text-xs ${
                focusMode
                  ? 'border-accent-500 bg-accent-500/15 text-accent-700 dark:text-accent-300'
                  : ''
              }`}
              title="Chế độ Tập trung (ẩn thanh bên)"
            >
              {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden md:inline">
                {focusMode ? 'Thoát tập trung' : 'Tập trung'}
              </span>
            </button>
          </div>
        </div>

        {/* Reading Progress Thin Line */}
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-accent-600 transition-all duration-200"
            style={{ width: `${Math.max(progressRec?.progress_pct ?? 0, scrollPct)}%` }}
          />
        </div>
      </div>

      {/* Main 2-Column Smart Layout (Sticky Left TOC + Breathable max-w-[780px] Center Column) */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 pb-14 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Desktop Sticky Left Table of Contents */}
        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-height)+68px)] space-y-4">
            <div className="card space-y-2.5 p-4 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Mục lục chế độ này
              </p>
              <nav className="space-y-1">
                {tocItems.map((item) => {
                  const active = activeSectionId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      className={`block w-full rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-accent-600 font-semibold text-white'
                          : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      <span className="line-clamp-2">
                        <MathText text={item.label} />
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {progressRec && (
              <div className="card space-y-1.5 p-3.5 text-xs">
                <p className="font-semibold text-ink">Trạng thái của bạn</p>
                <p className="text-[11px] text-ink-muted">
                  {progressRec.status === 'mastered'
                    ? 'Đạt Xuất sắc'
                    : progressRec.status === 'completed'
                    ? 'Đã hoàn thành'
                    : 'Đang học'}
                  {typeof progressRec.checkpoint_score_pct === 'number'
                    ? ` · Trạm kiểm tra ${progressRec.checkpoint_score_pct}%`
                    : ''}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Center Breathable Academic Reading Column */}
        <div className={`mx-auto min-w-0 w-full max-w-[780px] space-y-6 ${surfaceCls}`}>
          {/* Lesson Hero Header */}
          <header className="space-y-3 border-b border-line pb-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="badge-accent font-semibold">{lesson.subjectLabel}</span>
              <span className="badge-neutral">
                {lesson.educationLevel} · Lớp {lesson.grade}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${levelMeta.cls}`}>
                {levelMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 text-ink-muted">
                <Clock className="h-3.5 w-3.5" /> ~{lesson.estimatedMinutes} phút học
              </span>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent-600">
              <MathText text={lesson.chapter} />
            </p>
            <h1 className="break-words text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">
              <MathText text={lesson.title} />
            </h1>
            <p className="break-words text-sm leading-relaxed text-ink-secondary sm:text-base">
              <MathText text={lesson.subtitle} />
            </p>

            {/* 4-MODE SWITCHER PILL BAR (Zero Horizontal Overflow Grid) */}
            <nav
              aria-label="Chuyển chế độ học trong bài"
              className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-surface-muted/60 p-1.5 pt-1.5 sm:grid-cols-4"
            >
              {readerModePills.map((pill) => {
                const Icon = pill.icon;
                const active = readerMode === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => switchReaderMode(pill.id)}
                    className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors md:min-h-[38px] ${
                      active
                        ? 'bg-accent-600 text-white shadow-sm'
                        : 'text-ink-secondary hover:bg-surface hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden truncate sm:inline">{pill.label}</span>
                    <span className="truncate sm:hidden">{pill.shortLabel}</span>
                    {pill.badge !== undefined && pill.badge > 0 && (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : pill.id === 'mistakes'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-surface-muted text-ink-muted'
                        }`}
                      >
                        {pill.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </header>

          {/* Personal Notes Panel (Auto-saved) */}
          {notesOpen && (
            <section className="card space-y-2 border-accent-500/40 bg-accent-500/5 p-4 text-xs">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-bold text-ink">
                  <NotebookPen className="h-4 w-4 text-accent-600" /> Ghi chú cá nhân cho bài này
                </p>
                <span className="text-[11px] text-ink-muted">
                  {savingNote ? 'Đang tự động lưu...' : 'Đã lưu đồng bộ'}
                </span>
              </div>
              <textarea
                rows={4}
                className="input text-xs leading-relaxed"
                placeholder="Ghi lại công thức dễ quên, câu hỏi cần hỏi thầy cô hoặc mẹo tự rút ra..."
                value={noteDraft}
                onChange={(e) => handleNoteChange(e.target.value)}
              />
            </section>
          )}

          {/* ================================================================ */}
          {/* MODE 1: LÝ THUYẾT & MÔ PHỎNG                                      */}
          {/* ================================================================ */}
          {readerMode === 'theory' && (
            <div className="space-y-8">
              {/* STEP 1: WARMUP & REAL-WORLD CONTEXT */}
              <section
                id="sec-warmup"
                className="scroll-mt-32 space-y-3 rounded-2xl border border-accent-500/30 bg-gradient-to-br from-accent-500/10 via-sky-500/5 to-transparent p-5 sm:p-6"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-3 py-1 text-[11px] font-bold text-white">
                  <Sparkles className="h-3.5 w-3.5" /> Khởi động & Bản chất thực tế
                </span>
                <h2 className="text-lg font-bold text-ink">
                  <MathText text={lesson.warmup.hookQuestion} />
                </h2>
                <div className={`overflow-x-auto text-ink-secondary ${fontCls}`}>
                  <MathText text={lesson.warmup.realWorldContext} block />
                </div>
                <div className="rounded-xl border border-line bg-surface/90 px-4 py-3 text-xs font-medium text-ink">
                  <strong className="text-accent-600">Tóm nhanh 30 giây: </strong>
                  <MathText text={lesson.warmup.quickTakeaway} />
                </div>
              </section>

              {/* STEP 2 & 3: CORE SECTIONS + CALLOUTS + EMBEDDED LABS & WIDGETS */}
              {lesson.sections.map((section, idx) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-32 space-y-5 border-b border-line/70 pb-8"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-600 font-mono text-xs font-extrabold text-white">
                      {idx + 1}
                    </span>
                    <h2 className="min-w-0 break-words text-xl font-extrabold text-ink">
                      <MathText text={section.heading} />
                    </h2>
                  </div>

                  <div className={`overflow-x-auto space-y-3 text-ink-secondary ${fontCls}`}>
                    <MathText text={section.body} block />
                  </div>

                  {section.comparisonTable && (
                    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="border-b border-line bg-surface-muted/70 text-ink">
                          <tr>
                            {section.comparisonTable.headers.map((h, hIdx) => (
                              <th key={hIdx} className="px-3.5 py-2.5 font-bold">
                                <MathText text={h} />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {section.comparisonTable.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-surface-muted/30">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-3.5 py-2.5 text-ink-secondary">
                                  <MathText text={cell} />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {section.callouts && section.callouts.length > 0 && (
                    <div className="space-y-3">
                      {section.callouts.map((c, cIdx) => (
                        <PedagogicalCalloutBlock key={`${section.id}_co_${cIdx}`} callout={c} />
                      ))}
                    </div>
                  )}

                  {section.embeddedLabId && <EmbeddedLessonLab labId={section.embeddedLabId} />}

                  {section.embeddedWidget && <EmbeddedLessonWidget widget={section.embeddedWidget} />}
                </section>
              ))}

              {/* INTERACTIVE DRAG-DROP & SHAPE/GRAPH PRACTICE EMBEDDED IN EVERY LESSON */}
              <section id="sec-interactive-practice" className="scroll-mt-32">
                <EmbeddedLessonInteractiveExercises lesson={lesson} />
              </section>

              {/* KEY TAKEAWAYS & TRANSITION TO MODE 2 */}
              <section id="sec-summary" className="scroll-mt-32 space-y-5">
                <div className="card space-y-3 border-emerald-500/35 bg-emerald-500/5 p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Ghi nhớ cốt lõi sau phần lý thuyết
                  </h2>
                  <ul className="space-y-2 text-sm leading-relaxed text-ink-secondary">
                    {lesson.keyTakeaways.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 font-mono text-[10px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <span className="min-w-0 flex-1 overflow-x-auto">
                          <MathText text={item} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-500/35 bg-accent-500/10 p-5">
                  <div className="min-w-0 space-y-1">
                    <p className="text-base font-extrabold text-ink">
                      Đã nắm chắc lý thuyết? Hãy thử áp dụng vào ví dụ mẫu!
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {lesson.workedExamples.length} ví dụ giải từng bước kèm gợi ý tư duy đang chờ bạn.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {lesson.relatedLabIds.length > 0 && (
                      <Link
                        to={`/library?lab=${encodeURIComponent(lesson.relatedLabIds[0])}`}
                        className="btn-secondary min-h-[44px] px-4 text-xs font-semibold"
                      >
                        <FlaskConical className="h-4 w-4 text-emerald-600" />
                        Mở mô phỏng 2D/3D
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => switchReaderMode('examples')}
                      className="btn-accent min-h-[44px] px-5 text-xs font-bold shadow-sm"
                    >
                      Sang Ví dụ giải nhanh <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================ */}
          {/* MODE 2: VÍ DỤ GIẢI NHANH                                          */}
          {/* ================================================================ */}
          {readerMode === 'examples' && (
            <div className="space-y-6">
              {formulaCallouts.length > 0 && (
                <section id="sec-formula-ref" className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowFormulaCheatSheet((v) => !v)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-ink hover:bg-surface-muted/40"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-accent-600" />
                      Bảng công thức & mẹo giải nhanh của bài này ({formulaCallouts.length} mục)
                    </span>
                    {showFormulaCheatSheet ? (
                      <ChevronUp className="h-4 w-4 text-ink-muted" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-ink-muted" />
                    )}
                  </button>
                  {showFormulaCheatSheet && (
                    <div className="space-y-3 border-t border-line p-4">
                      {formulaCallouts.map((item, idx) => (
                        <PedagogicalCalloutBlock key={`fref_${idx}`} callout={item.callout} />
                      ))}
                    </div>
                  )}
                </section>
              )}

              <section className="space-y-4">
                <div>
                  <h2 className="text-xl font-extrabold text-ink">
                    Ví dụ mẫu & Tư duy giải nhanh ({lesson.workedExamples.length})
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Tự nháp hướng giải trước rồi mở từng gợi ý để rèn phản xạ làm bài thi độc lập.
                  </p>
                </div>
                <div className="space-y-4">
                  {lesson.workedExamples.map((ex, idx) => (
                    <div key={ex.id} id={`example-${ex.id}`} className="scroll-mt-32">
                      <WorkedExampleStepper example={ex} index={idx} />
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-500/35 bg-accent-500/10 p-5">
                <div className="min-w-0 space-y-1">
                  <p className="text-base font-extrabold text-ink">
                    Sẵn sàng kiểm tra nhanh hiểu bản chất?
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Chinh phục {lesson.checkpoints.length} câu Trạm kiểm tra & {lesson.flashcards.length} Thẻ ghi nhớ chủ động.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchReaderMode('practice')}
                  className="btn-accent min-h-[44px] px-5 text-xs font-bold shadow-sm"
                >
                  Sang Luyện tập & Flashcard <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* MODE 3: LUYỆN TẬP & FLASHCARD                                     */}
          {/* ================================================================ */}
          {readerMode === 'practice' && (
            <div className="space-y-6">
              <section id="sec-practice-interactive" className="scroll-mt-32">
                <EmbeddedLessonInteractiveExercises lesson={lesson} />
              </section>

              <section id="sec-checkpoints" className="scroll-mt-32">
                <InteractiveCheckpointDeck
                  lessonId={lesson.id}
                  lessonTitle={lesson.title}
                  subjectLabel={lesson.subjectLabel}
                  grade={lesson.grade}
                  checkpoints={lesson.checkpoints}
                  flashcards={lesson.flashcards}
                  onProgressUpdated={setProgressRec}
                  onMistakesUpdated={setLessonMistakes}
                />
              </section>

              <section
                id="sec-practice-next"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/40 p-5"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-extrabold text-ink">
                    Kiểm tra bẫy đề thi và các câu làm nhầm của bài này
                  </p>
                  <p className="text-xs text-ink-muted">
                    Chuyên đề luyện đề gợi ý: <strong>{lesson.practiceExamTopic}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => switchReaderMode('mistakes')}
                    className="btn-secondary min-h-[44px] px-4 text-xs font-semibold"
                  >
                    <BookOpenCheck className="h-4 w-4 text-accent-600" />
                    Mở mục Ôn lỗi sai
                  </button>
                  <Link
                    to={`/exams?q=${encodeURIComponent(lesson.practiceExamTopic)}`}
                    className="btn-accent min-h-[44px] px-5 text-xs font-bold shadow-sm"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    Luyện đề chuyên đề này
                  </Link>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================ */}
          {/* MODE 4: ÔN LỖI SAI & TRỌNG TÂM                                    */}
          {/* ================================================================ */}
          {readerMode === 'mistakes' && (
            <div className="space-y-7">
              {/* 4A: Missed checkpoints from this lesson */}
              <section id="sec-lesson-mistakes" className="scroll-mt-32 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-ink">
                      Câu từng làm nhầm trong bài này ({lessonMistakes.length})
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Mỗi câu trả lời sai ở Trạm kiểm tra được giữ lại tại đây để bạn đối chiếu lời giải trước khi làm lại.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchReaderMode('practice')}
                    className="btn-secondary min-h-[40px] px-3 text-xs font-semibold"
                  >
                    Làm lại Trạm kiểm tra
                  </button>
                </div>

                {lessonMistakes.length === 0 ? (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-xs text-ink-secondary">
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      Hiện chưa có câu làm nhầm nào trong bài này!
                    </p>
                    <p className="mt-1">
                      Hãy hoàn thành Trạm kiểm tra ở mục <strong>Luyện tập & Flashcard</strong> — bất kỳ câu nào làm nhầm sẽ tự động hiện ngay tại đây để bạn ôn kỹ.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lessonMistakes.map((m) => (
                      <article
                        key={m.key}
                        className="card space-y-2.5 border-rose-500/35 bg-rose-500/5 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 overflow-x-auto text-sm font-bold text-ink">
                            <MathText text={m.question} block />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDismissLessonMistake(m.checkpointId)}
                            className="btn-secondary min-h-[34px] shrink-0 px-2.5 text-[11px]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Đã hiểu
                          </button>
                        </div>
                        <div className="rounded-xl bg-surface p-3 text-xs">
                          <p className="font-bold text-emerald-700 dark:text-emerald-300">
                            Đáp án đúng: <MathText text={m.correctSummary} />
                          </p>
                          {m.explanation && (
                            <div className="mt-1.5 leading-relaxed text-ink-secondary">
                              <MathText text={m.explanation} />
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* 4B: High-risk Exam Traps from this lesson */}
              <section id="sec-lesson-traps" className="scroll-mt-32 space-y-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  Bẫy đề thi dễ mất điểm trong bài ({trapCallouts.length})
                </h2>
                {trapCallouts.length > 0 ? (
                  <div className="space-y-3">
                    {trapCallouts.map((item, idx) => (
                      <PedagogicalCalloutBlock key={`trap_${idx}`} callout={item.callout} />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">
                    Đọc kỹ phần Ghi nhớ cốt lõi bên dưới để tránh nhầm lẫn công thức và điều kiện áp dụng.
                  </p>
                )}
              </section>

              {/* 4C: Related mistakes from unified Sổ tay Lỗi sai */}
              <section id="sec-notebook-mistakes" className="scroll-mt-32 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-ink">
                      Sổ tay Lỗi sai môn {lesson.subjectLabel}
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Các câu sai từ bài thi và bài luyện đề cùng môn học cần ôn tập lại.
                    </p>
                  </div>
                  <Link to="/mistakes" className="btn-secondary min-h-[40px] px-3 text-xs font-semibold">
                    Mở toàn bộ Sổ tay <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {!isAuthenticated ? (
                  <div className="card p-4 text-xs text-ink-muted">
                    <Link to="/login" className="font-semibold text-accent-600 hover:underline">
                      Đăng nhập tài khoản
                    </Link>{' '}
                    để đồng bộ và xem trực tiếp các câu sai từ đề thi môn {lesson.subjectLabel} tại đây.
                  </div>
                ) : loadingSubjectMistakes ? (
                  <div className="card h-24 animate-pulse bg-surface-muted" />
                ) : subjectMistakes.length === 0 ? (
                  <div className="card p-4 text-xs text-ink-muted">
                    Chưa có câu sai nào được ghi nhận trong Sổ tay cho môn {lesson.subjectLabel}.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {subjectMistakes.map((entry) => (
                      <div key={entry.id} className="card space-y-1.5 p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-accent-600">
                            {entry.topic_tag || entry.chapter || entry.subject}
                          </span>
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            Sai {entry.wrong_count} lần
                          </span>
                        </div>
                        <div className="line-clamp-3 overflow-x-auto text-sm text-ink">
                          <MathText text={entry.question_snapshot?.content || entry.exam_title} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 4D: Personal Notes & Key Takeaways */}
              <section id="sec-lesson-notes" className="scroll-mt-32 space-y-4">
                <div className="card space-y-2.5 p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                      <NotebookPen className="h-4 w-4 text-accent-600" /> Ghi chú tự ôn cho bài này
                    </h3>
                    <span className="text-[11px] text-ink-muted">
                      {savingNote ? 'Đang tự động lưu...' : 'Tự động lưu'}
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    className="input text-xs leading-relaxed"
                    placeholder="Ghi nhanh lỗi mình hay mắc, công thức cần nhớ hoặc câu hỏi cho buổi học sau..."
                    value={noteDraft}
                    onChange={(e) => handleNoteChange(e.target.value)}
                  />
                </div>

                <div className="card space-y-3 border-emerald-500/35 bg-emerald-500/5 p-5">
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Trọng tâm cần thuộc trước khi làm đề
                  </h3>
                  <ul className="space-y-2 text-sm leading-relaxed text-ink-secondary">
                    {lesson.keyTakeaways.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 font-mono text-[10px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <span className="min-w-0 flex-1 overflow-x-auto">
                          <MathText text={item} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            </div>
          )}

          {/* Next / Previous Lesson Navigation (Always accessible at bottom) */}
          <div className="grid grid-cols-1 gap-3 border-t border-line pt-5 sm:grid-cols-2">
            {prevLesson ? (
              <Link
                to={`/learn/lesson/${encodeURIComponent(prevLesson.id)}`}
                className="card flex min-w-0 items-center gap-3 p-4 transition-colors hover:border-accent-500"
              >
                <ArrowLeft className="h-4 w-4 shrink-0 text-ink-muted" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase text-ink-muted">Bài trước</p>
                  <p className="truncate text-sm font-bold text-ink">
                    <MathText text={prevLesson.title} />
                  </p>
                </div>
              </Link>
            ) : (
              <div />
            )}
            {nextLesson && (
              <Link
                to={`/learn/lesson/${encodeURIComponent(nextLesson.id)}`}
                className="card flex min-w-0 items-center justify-between gap-3 p-4 text-right transition-colors hover:border-accent-500"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase text-ink-muted">Bài tiếp theo</p>
                  <p className="truncate text-sm font-bold text-ink">
                    <MathText text={nextLesson.title} />
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-accent-600" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Slide-Over TOC Drawer (< 1024px) */}
      {mobileTocOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-zinc-950/60 lg:hidden"
          onClick={() => setMobileTocOpen(false)}
        >
          <div
            className="max-h-[75vh] w-full space-y-3 overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-5 pb-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <p className="text-sm font-bold text-ink">Mục lục bài học</p>
              <button
                type="button"
                onClick={() => setMobileTocOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
                aria-label="Đóng mục lục"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1.5">
              {tocItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`flex min-h-[44px] w-full items-center rounded-xl px-3.5 py-2 text-left text-xs font-semibold ${
                    activeSectionId === item.id
                      ? 'bg-accent-600 text-white'
                      : 'bg-surface-muted/40 text-ink-secondary'
                  }`}
                >
                  <MathText text={item.label} />
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}
    </Layout>
  );
};
