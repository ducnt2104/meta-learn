import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FlaskConical,
  List,
  Maximize2,
  Minimize2,
  NotebookPen,
  Sparkles,
  Sun,
  Type,
  X,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { MathText } from '@/components/MathText';
import { EmptyState } from '@/components/EmptyState';
import { PedagogicalCalloutBlock } from '@/components/learning/PedagogicalCalloutBlock';
import { WorkedExampleStepper } from '@/components/learning/WorkedExampleStepper';
import {
  EmbeddedLessonLab,
  EmbeddedLessonWidget,
} from '@/components/learning/EmbeddedLessonWidgets';
import { InteractiveCheckpointDeck } from '@/components/learning/InteractiveCheckpointDeck';
import {
  getCurriculumProgress,
  saveCurriculumLessonState,
  type CurriculumLessonProgressRecord,
} from '@/lib/apiV7Learning';
import { useToast } from '@/contexts/ToastContext';
import {
  ALL_CURRICULUM_LESSONS,
  getLessonById,
} from '@/curriculum';
import type { CurriculumLesson } from '@/curriculum/types';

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

export const InteractiveLessonReader: React.FC = () => {
  const { lessonId } = useParams<{ lessonId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const lesson = useMemo(
    () => (lessonId ? getLessonById(lessonId) : undefined),
    [lessonId]
  );

  const [progressRec, setProgressRec] = useState<CurriculumLessonProgressRecord | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('sec-warmup');
  const [scrollPct, setScrollPct] = useState<number>(0);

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

  // Build full Table of Contents items
  const tocItems = useMemo(() => {
    if (!lesson) return [];
    return [
      { id: 'sec-warmup', label: '1. Khởi động & Bản chất' },
      ...lesson.sections.map((s, idx) => ({
        id: s.id,
        label: `2.${idx + 1}. ${s.heading}`,
      })),
      { id: 'sec-examples', label: `3. Ví dụ mẫu (${lesson.workedExamples.length})` },
      { id: 'sec-checkpoints', label: `4. Trạm kiểm tra & Ghi nhớ` },
      { id: 'sec-summary', label: '5. Tổng kết & Luyện đề' },
    ];
  }, [lesson]);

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

  // Load saved progress, note & bookmark from real MongoDB (or guest local fallback)
  useEffect(() => {
    if (!lesson) return;
    let alive = true;
    getCurriculumProgress()
      .then((res) => {
        if (!alive) return;
        const rec = res.items[lesson.id] || null;
        setProgressRec(rec);
        setNoteDraft(rec?.note || '');
        const initialTarget = searchParams.get('section') || rec?.last_section_id;
        if (initialTarget) {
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
  }, [lesson, searchParams]);

  // Broadcast live presence context for Admin Real-Time Inspector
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
                  const idx = ids.indexOf(entry.target.id);
                  const pct =
                    ids.length > 1
                      ? Math.min(95, Math.round(((idx + 1) / ids.length) * 90))
                      : 50;
                  scheduleStateSave(entry.target.id, pct);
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
  }, [lesson, tocItems, scheduleStateSave]);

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

  return (
    <Layout>
      {/* Top Sticky Progress Bar */}
      <div
        className="sticky top-[var(--header-height)] z-20 -mx-4 mb-4 border-b border-line bg-surface/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      >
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

          <div className="flex shrink-0 items-center gap-1.5">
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
                {surface === 'sepia' ? 'Giấy ấm' : surface === 'high-contrast' ? 'Tương phản' : 'Nền chuẩn'}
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
                focusMode ? 'border-accent-500 bg-accent-500/15 text-accent-700 dark:text-accent-300' : ''
              }`}
              title="Chế độ Tập trung (ẩn thanh bên)"
            >
              {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden md:inline">{focusMode ? 'Thoát tập trung' : 'Tập trung'}</span>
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
                Mục lục bài học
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
                    ? '⭐ Đạt Xuất sắc'
                    : progressRec.status === 'completed'
                    ? '✅ Đã hoàn thành'
                    : '📖 Đang học'}
                  {typeof progressRec.checkpoint_score_pct === 'number'
                    ? ` · Trạm kiểm tra ${progressRec.checkpoint_score_pct}%`
                    : ''}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Center Breathable Academic Reading Column */}
        <div className={`mx-auto min-w-0 w-full max-w-[780px] space-y-8 ${surfaceCls}`}>
          {/* Lesson Hero Header */}
          <header className="space-y-3 border-b border-line pb-6">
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

          {/* STEP 1: WARMUP & REAL-WORLD CONTEXT */}
          <section id="sec-warmup" className="scroll-mt-32 space-y-3 rounded-2xl border border-accent-500/30 bg-gradient-to-br from-accent-500/10 via-sky-500/5 to-transparent p-5 sm:p-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-3 py-1 text-[11px] font-bold text-white">
              <Sparkles className="h-3.5 w-3.5" /> Bước 1 · Khởi động & Bản chất thực tế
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

          {/* STEP 4: WORKED EXAMPLES */}
          <section id="sec-examples" className="scroll-mt-32 space-y-4 border-b border-line/70 pb-8">
            <div>
              <h2 className="text-xl font-extrabold text-ink">
                Ví dụ mẫu Giải từng bước ({lesson.workedExamples.length})
              </h2>
              <p className="text-xs text-ink-muted">
                Tự suy nghĩ hướng làm trước rồi mở dần từng bước gợi ý để rèn tư duy độc lập.
              </p>
            </div>
            <div className="space-y-4">
              {lesson.workedExamples.map((ex, idx) => (
                <WorkedExampleStepper key={ex.id} example={ex} index={idx} />
              ))}
            </div>
          </section>

          {/* STEP 5: CHECKPOINTS & ACTIVE RECALL FLASHCARDS */}
          <section id="sec-checkpoints" className="scroll-mt-32 border-b border-line/70 pb-8">
            <InteractiveCheckpointDeck
              lessonId={lesson.id}
              checkpoints={lesson.checkpoints}
              flashcards={lesson.flashcards}
              onProgressUpdated={setProgressRec}
            />
          </section>

          {/* STEP 6: SUMMARY & PRACTICE EXAM CTA */}
          <section id="sec-summary" className="scroll-mt-32 space-y-5">
            <div className="card space-y-3 border-emerald-500/35 bg-emerald-500/5 p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Ghi nhớ cốt lõi sau bài học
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

            {/* Bottom Practice Exam & Related Labs CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-500/35 bg-accent-500/10 p-5">
              <div className="space-y-1">
                <p className="text-base font-extrabold text-ink">
                  Sẵn sàng củng cố kiến thức bằng đề luyện tập?
                </p>
                <p className="text-xs text-ink-secondary">
                  Chuyên đề đề xuất: <strong>{lesson.practiceExamTopic}</strong>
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
                <Link
                  to={`/exams?q=${encodeURIComponent(lesson.practiceExamTopic)}`}
                  className="btn-accent min-h-[44px] px-5 text-xs font-bold shadow-sm"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  Luyện đề chuyên đề này ngay
                </Link>
              </div>
            </div>

            {/* Next / Previous Lesson Navigation */}
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              {prevLesson ? (
                <Link
                  to={`/learn/lesson/${encodeURIComponent(prevLesson.id)}`}
                  className="card flex items-center gap-3 p-4 transition-colors hover:border-accent-500"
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
                  className="card flex items-center justify-between gap-3 p-4 text-right transition-colors hover:border-accent-500"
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
          </section>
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
