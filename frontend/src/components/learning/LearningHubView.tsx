import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Atom,
  Bookmark,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Cpu,
  Dna,
  FlaskConical,
  GraduationCap,
  Languages,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Wrench,
} from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { MathText } from '@/components/MathText';
import {
  getCurriculumProgress,
  type CurriculumLessonProgressRecord,
  type LessonCompletionStatus,
} from '@/lib/apiV7Learning';
import {
  ALL_CURRICULUM_LESSONS,
  CURRICULUM_SUBJECTS,
  getCurriculumTreeForLessons,
  getLessonById,
  normalizeVietnameseText,
} from '@/curriculum';
import type {
  CurriculumGrade,
  CurriculumSubjectId,
  LearnWorkspaceMode,
  LessonLevel,
} from '@/curriculum/types';

type GradeFilterValue = 'all' | 'THCS' | 'THPT' | `${CurriculumGrade}`;
type ProgressFilterValue = 'all' | 'not_started' | 'in_progress' | 'completed' | 'bookmarked';

const STATUS_META: Record<
  LessonCompletionStatus,
  { label: string; dotCls: string; badgeCls: string }
> = {
  not_started: {
    label: 'Chưa học',
    dotCls: 'border-line-strong bg-surface text-ink-muted',
    badgeCls: 'bg-surface-muted text-ink-muted',
  },
  in_progress: {
    label: 'Đang học',
    dotCls: 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300',
    badgeCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  completed: {
    label: 'Hoàn thành',
    dotCls: 'border-emerald-500 bg-emerald-500 text-white',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  mastered: {
    label: 'Xuất sắc',
    dotCls: 'border-amber-500 bg-amber-500 text-white shadow-sm',
    badgeCls: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  },
};

const LEVEL_LABELS: Record<LessonLevel, string> = {
  co_ban: 'Cơ bản',
  nang_cao: 'Nâng cao',
  luyen_thi: 'Luyện thi',
};

function SubjectIcon({
  iconKey,
  className = 'h-4 w-4',
}: {
  iconKey?: string;
  className?: string;
}) {
  switch (iconKey) {
    case 'calculator':
      return <Calculator className={className} />;
    case 'atom':
      return <Atom className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'dna':
      return <Dna className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'languages':
      return <Languages className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

interface LearningHubViewProps {
  onOpenAdaptive?: () => void;
  onSwitchMode?: (mode: LearnWorkspaceMode) => void;
}

export const LearningHubView: React.FC<LearningHubViewProps> = ({
  onOpenAdaptive,
}) => {
  const [progressMap, setProgressMap] = useState<
    Record<string, CurriculumLessonProgressRecord>
  >({});
  const [resumeRec, setResumeRec] = useState<CurriculumLessonProgressRecord | null>(null);

  // Unified Single Control Bar state (4 clean controls: Search + Grade/Level + Subject + Progress)
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GradeFilterValue>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | CurriculumSubjectId>('all');
  const [progressFilter, setProgressFilter] = useState<ProgressFilterValue>('all');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeDropdownFilterCount =
    (gradeFilter !== 'all' ? 1 : 0) +
    (subjectFilter !== 'all' ? 1 : 0) +
    (progressFilter !== 'all' ? 1 : 0);

  // Accordion expand state keyed by `${grade}__${subjectId}`
  const [expandedPanels, setExpandedPanels] = useState<Record<string, boolean>>({});
  const [expandAllOverride, setExpandAllOverride] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    getCurriculumProgress()
      .then((res) => {
        if (!alive) return;
        setProgressMap(res.items || {});
        setResumeRec(res.resume_lesson || null);
      })
      .catch(() => {
        // Keep clean initial state
      });
    return () => {
      alive = false;
    };
  }, []);

  const resumeLesson = useMemo(
    () => (resumeRec ? getLessonById(resumeRec.lesson_id) : undefined),
    [resumeRec]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    gradeFilter !== 'all' ||
    subjectFilter !== 'all' ||
    progressFilter !== 'all';

  // Count lessons per subject for the currently selected Grade/Level so dropdown counts stay accurate
  const subjectCountsForGrade = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const l of ALL_CURRICULUM_LESSONS) {
      if (gradeFilter === 'THCS' && l.educationLevel !== 'THCS') continue;
      if (gradeFilter === 'THPT' && l.educationLevel !== 'THPT') continue;
      if (
        gradeFilter !== 'all' &&
        gradeFilter !== 'THCS' &&
        gradeFilter !== 'THPT' &&
        l.grade !== Number(gradeFilter)
      ) {
        continue;
      }
      counts[l.subject] = (counts[l.subject] ?? 0) + 1;
    }
    return counts;
  }, [gradeFilter]);

  // Fast Vietnamese diacritic-insensitive search + unified 4-facet filter
  const filteredLessons = useMemo(() => {
    const normQuery = normalizeVietnameseText(searchQuery);
    const queryTokens = normQuery ? normQuery.split(' ') : [];

    return ALL_CURRICULUM_LESSONS.filter((lesson) => {
      if (gradeFilter === 'THCS' && lesson.educationLevel !== 'THCS') return false;
      if (gradeFilter === 'THPT' && lesson.educationLevel !== 'THPT') return false;
      if (
        gradeFilter !== 'all' &&
        gradeFilter !== 'THCS' &&
        gradeFilter !== 'THPT' &&
        lesson.grade !== Number(gradeFilter)
      ) {
        return false;
      }

      if (subjectFilter !== 'all' && lesson.subject !== subjectFilter) return false;

      if (progressFilter !== 'all') {
        const rec = progressMap[lesson.id];
        const status: LessonCompletionStatus = rec?.status || 'not_started';
        if (progressFilter === 'not_started' && status !== 'not_started') return false;
        if (progressFilter === 'in_progress' && status !== 'in_progress') return false;
        if (progressFilter === 'completed' && status !== 'completed' && status !== 'mastered') {
          return false;
        }
        if (progressFilter === 'bookmarked' && !rec?.bookmarked) return false;
      }

      if (queryTokens.length === 0) return true;

      const haystack = normalizeVietnameseText(
        [
          lesson.title,
          lesson.subtitle,
          lesson.chapter,
          lesson.subjectLabel,
          `lop ${lesson.grade}`,
          lesson.educationLevel,
          ...lesson.tags,
          ...lesson.sections.map((s) => s.heading),
        ].join(' ')
      );
      return queryTokens.every((token) => haystack.includes(token));
    });
  }, [searchQuery, gradeFilter, subjectFilter, progressFilter, progressMap]);

  // Hierarchical Knowledge Tree: Level (THCS/THPT) -> Grade (6..12) -> Subject (8) -> Chapter -> Lessons
  const knowledgeTree = useMemo(
    () => getCurriculumTreeForLessons(filteredLessons),
    [filteredLessons]
  );

  // Determine the default first few open subject panels when browsing unfiltered
  const defaultOpenKeys = useMemo(() => {
    const keys = new Set<string>();
    let budget = 2;
    for (const lvl of knowledgeTree) {
      for (const gradeNode of lvl.grades) {
        for (const subjNode of gradeNode.subjects) {
          if (budget > 0) {
            keys.add(`${gradeNode.grade}__${subjNode.subject.id}`);
            budget -= 1;
          }
        }
      }
    }
    return keys;
  }, [knowledgeTree]);

  const totalSubjectPanels = useMemo(
    () =>
      knowledgeTree.reduce(
        (sum, lvl) =>
          sum + lvl.grades.reduce((gSum, g) => gSum + g.subjects.length, 0),
        0
      ),
    [knowledgeTree]
  );

  const isPanelExpanded = (panelKey: string): boolean => {
    if (expandAllOverride !== null) return expandAllOverride;
    if (hasActiveFilters) return true;
    if (panelKey in expandedPanels) return expandedPanels[panelKey];
    return defaultOpenKeys.has(panelKey);
  };

  const togglePanel = (panelKey: string) => {
    const current = isPanelExpanded(panelKey);
    setExpandAllOverride(null);
    setExpandedPanels((prev) => ({ ...prev, [panelKey]: !current }));
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setGradeFilter('all');
    setSubjectFilter('all');
    setProgressFilter('all');
    setExpandAllOverride(null);
  };

  const progressSummary = useMemo(() => {
    const total = ALL_CURRICULUM_LESSONS.length;
    let completed = 0;
    let mastered = 0;
    for (const l of ALL_CURRICULUM_LESSONS) {
      const st = progressMap[l.id]?.status;
      if (st === 'mastered') {
        mastered += 1;
        completed += 1;
      } else if (st === 'completed') {
        completed += 1;
      }
    }
    return { total, completed, mastered };
  }, [progressMap]);

  return (
    <div className="min-w-0 space-y-5">
      {/* Compact Header (Single Focus, Zero Scattered Stat Clutter) */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            <Compass className="h-6 w-6 shrink-0 text-accent-600" />
            <span>Học lý thuyết & Tương tác</span>
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Cây kiến thức GDPT 2018 từ Lớp 6 đến Lớp 12 gồm {CURRICULUM_SUBJECTS.length} môn học, gắn liền mô phỏng trực quan và bài tập tự kiểm tra.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="font-mono tabular-nums">
              {progressSummary.completed}/{progressSummary.total}
            </span>
            <span className="text-ink-muted">bài hoàn thành</span>
            {progressSummary.mastered > 0 && (
              <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <Star className="h-3 w-3" /> {progressSummary.mastered}
              </span>
            )}
          </span>
          {onOpenAdaptive && (
            <button
              type="button"
              onClick={onOpenAdaptive}
              className="btn-secondary min-h-[40px] px-3 text-xs font-semibold"
            >
              Chẩn đoán 5 phút
            </button>
          )}
        </div>
      </div>

      {/* HERO RESUME CARD — ONLY rendered when user has real progress */}
      {resumeLesson && resumeRec && (
        <section className="rounded-2xl border border-accent-500/35 bg-gradient-to-r from-accent-600/10 via-sky-500/5 to-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                <Play className="h-3 w-3" /> Tiếp tục bài đang dở
              </span>
              <h2 className="truncate text-base font-extrabold text-ink sm:text-lg">
                <MathText text={resumeLesson.title} />
              </h2>
              <p className="text-xs text-ink-secondary">
                {resumeLesson.subjectLabel} · Lớp {resumeLesson.grade} · {resumeLesson.chapter}
              </p>
              <div className="flex items-center gap-3 pt-0.5">
                <div className="h-1.5 w-44 max-w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-accent-600"
                    style={{ width: `${Math.max(8, resumeRec.progress_pct)}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-bold tabular-nums text-accent-700 dark:text-accent-300">
                  {resumeRec.progress_pct}%
                </span>
              </div>
            </div>

            <Link
              to={`/learn/lesson/${encodeURIComponent(resumeLesson.id)}${
                resumeRec.last_section_id
                  ? `?section=${encodeURIComponent(resumeRec.last_section_id)}`
                  : ''
              }`}
              className="btn-accent min-h-[44px] shrink-0 px-5 text-xs font-bold shadow-sm"
            >
              Học tiếp ngay <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      )}

      {/* ONE SINGLE UNCLUTTERED CONTROL BAR: Progressive Disclosure on Mobile, Full Grid on Desktop */}
      <section
        aria-label="Bộ lọc kiến thức"
        className="card space-y-2.5 p-3.5 sm:p-4"
      >
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.95fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
          {/* 1. Search + Mobile Progressive Disclosure Filter Toggle */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bài học, công thức..."
                aria-label="Tìm kiếm bài học"
                className="input min-h-[44px] w-full pl-9 text-xs md:min-h-[40px]"
              />
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              className={`btn-secondary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3 text-xs font-bold md:hidden ${
                mobileFiltersOpen || activeDropdownFilterCount > 0
                  ? 'border-accent-500 text-accent-700 dark:text-accent-300'
                  : ''
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Bộ lọc</span>
              {activeDropdownFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent-600 px-1 font-mono text-[10px] font-bold text-white">
                  {activeDropdownFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* 2. Level / Grade (6-12) */}
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value as GradeFilterValue)}
            aria-label="Lọc theo cấp học và khối lớp"
            className={`input min-h-[44px] w-full text-xs font-medium md:block md:min-h-[40px] ${
              mobileFiltersOpen ? 'block' : 'hidden'
            }`}
          >
            <option value="all">Tất cả lớp (Lớp 6–12)</option>
            <optgroup label="Trung học cơ sở (THCS)">
              <option value="THCS">Toàn bộ THCS (Lớp 6–9)</option>
              <option value="6">Lớp 6</option>
              <option value="7">Lớp 7</option>
              <option value="8">Lớp 8</option>
              <option value="9">Lớp 9</option>
            </optgroup>
            <optgroup label="Trung học phổ thông (THPT)">
              <option value="THPT">Toàn bộ THPT (Lớp 10–12)</option>
              <option value="10">Lớp 10</option>
              <option value="11">Lớp 11</option>
              <option value="12">Lớp 12</option>
            </optgroup>
          </select>

          {/* 3. Subject (All 8 subjects including Công nghệ) */}
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | CurriculumSubjectId)}
            aria-label="Lọc theo môn học"
            className={`input min-h-[44px] w-full text-xs font-medium md:block md:min-h-[40px] ${
              mobileFiltersOpen ? 'block' : 'hidden'
            }`}
          >
            <option value="all">Tất cả {CURRICULUM_SUBJECTS.length} môn học</option>
            {CURRICULUM_SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({subjectCountsForGrade[s.id] ?? 0})
              </option>
            ))}
          </select>

          {/* 4. Progress Status */}
          <select
            value={progressFilter}
            onChange={(e) => setProgressFilter(e.target.value as ProgressFilterValue)}
            aria-label="Lọc theo trạng thái học tập"
            className={`input min-h-[44px] w-full text-xs font-medium md:block md:min-h-[40px] ${
              mobileFiltersOpen ? 'block' : 'hidden'
            }`}
          >
            <option value="all">Mọi trạng thái học</option>
            <option value="not_started">Chưa học</option>
            <option value="in_progress">Đang học dở</option>
            <option value="completed">Đã hoàn thành</option>
            <option value="bookmarked">Bài đã đánh dấu</option>
          </select>
        </div>

        {/* Minimal inline summary & quick actions inside the same bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 text-[11px] text-ink-muted">
          <span>
            Đang hiển thị{' '}
            <strong className="font-mono text-ink tabular-nums">{filteredLessons.length}</strong> /{' '}
            <span className="font-mono tabular-nums">{ALL_CURRICULUM_LESSONS.length}</span> bài học
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {totalSubjectPanels > 1 && (
              <button
                type="button"
                onClick={() =>
                  setExpandAllOverride((prev) => (prev === true ? false : true))
                }
                className="font-semibold text-accent-600 hover:underline dark:text-accent-400"
              >
                {expandAllOverride === true ? 'Thu gọn danh mục' : 'Mở rộng tất cả'}
              </button>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 font-semibold text-ink-secondary hover:text-ink"
              >
                <RotateCcw className="h-3 w-3" /> Xóa bộ lọc
              </button>
            )}
          </div>
        </div>
      </section>

      {/* CLEAN KNOWLEDGE TREE: Cấp (THCS/THPT) -> Lớp (6..12) -> Môn học (8) -> Chương -> Bài học */}
      {knowledgeTree.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Không có bài học nào khớp bộ lọc"
          description="Thử xóa từ khóa hoặc chuyển khối lớp / môn học về 'Tất cả' để khám phá trọn bộ cây kiến thức."
          action={
            <button
              type="button"
              onClick={resetAllFilters}
              className="btn-secondary text-xs"
            >
              Đặt lại bộ lọc
            </button>
          }
        />
      ) : (
        <div className="space-y-7">
          {knowledgeTree.map((levelNode) => (
            <section key={levelNode.educationLevel} className="space-y-4">
              {/* Level Divider Header (THCS G6-9 / THPT G10-12) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-600/15 text-accent-700 dark:text-accent-300">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-extrabold text-ink sm:text-lg">
                    {levelNode.label}
                  </h2>
                </div>
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary">
                  {levelNode.grades.length} khối lớp · {levelNode.totalLessons} bài
                </span>
              </div>

              {/* Grades inside Level */}
              <div className="space-y-5">
                {levelNode.grades.map((gradeNode) => (
                  <div key={gradeNode.grade} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-accent-700 dark:text-accent-300">
                        <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-md bg-accent-600 px-1.5 font-mono text-xs font-bold text-white">
                          {gradeNode.grade}
                        </span>
                        <span>Lớp {gradeNode.grade}</span>
                      </h3>
                      <span className="text-xs text-ink-muted">
                        {gradeNode.subjects.length} môn · {gradeNode.totalLessons} bài học
                      </span>
                    </div>

                    {/* Subjects inside Grade */}
                    <div className="grid grid-cols-1 gap-3">
                      {gradeNode.subjects.map((subjectNode) => {
                        const panelKey = `${gradeNode.grade}__${subjectNode.subject.id}`;
                        const expanded = isPanelExpanded(panelKey);
                        const subjectCompleted = subjectNode.chapters.reduce(
                          (acc, chap) =>
                            acc +
                            chap.lessons.filter((l) => {
                              const st = progressMap[l.id]?.status;
                              return st === 'completed' || st === 'mastered';
                            }).length,
                          0
                        );

                        return (
                          <div
                            key={panelKey}
                            className="card min-w-0 overflow-hidden transition-colors"
                          >
                            {/* Subject Accordion Header */}
                            <button
                              type="button"
                              onClick={() => togglePanel(panelKey)}
                              aria-expanded={expanded}
                              className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/40"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                                  style={{ backgroundColor: subjectNode.subject.accentColor }}
                                >
                                  <SubjectIcon
                                    iconKey={subjectNode.subject.icon}
                                    className="h-4 w-4"
                                  />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-extrabold text-ink sm:text-base">
                                    {subjectNode.subject.label}{' '}
                                    <span className="font-semibold text-ink-muted">
                                      · Lớp {gradeNode.grade}
                                    </span>
                                  </p>
                                  <p className="text-xs text-ink-muted">
                                    {subjectNode.chapters.length} chuyên đề ·{' '}
                                    {subjectNode.totalLessons} bài học
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2.5">
                                <span className="hidden rounded-full bg-surface-muted px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-secondary sm:inline-flex">
                                  {subjectCompleted}/{subjectNode.totalLessons} xong
                                </span>
                                {expanded ? (
                                  <ChevronDown className="h-4 w-4 text-ink-muted" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-ink-muted" />
                                )}
                              </div>
                            </button>

                            {/* Chapters -> Lessons Tree */}
                            {expanded && (
                              <div className="space-y-4 border-t border-line bg-surface-muted/15 px-4 py-4 sm:px-5">
                                {subjectNode.chapters.map((chapNode) => (
                                  <div
                                    key={`${panelKey}__${chapNode.chapter}`}
                                    className="space-y-2.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <h4 className="min-w-0 text-xs font-extrabold uppercase tracking-wide text-ink-secondary">
                                        <MathText text={chapNode.chapter} />
                                      </h4>
                                      <span className="font-mono text-[11px] text-ink-muted">
                                        {chapNode.lessons.length} bài
                                      </span>
                                    </div>

                                    <div className="relative space-y-2.5 pl-5 before:absolute before:bottom-4 before:left-2 before:top-4 before:w-0.5 before:bg-line">
                                      {chapNode.lessons.map((lesson, idx) => {
                                        const rec = progressMap[lesson.id];
                                        const status: LessonCompletionStatus =
                                          rec?.status || 'not_started';
                                        const stMeta = STATUS_META[status];
                                        const hasLab =
                                          lesson.relatedLabIds.length > 0 ||
                                          lesson.sections.some((s) => Boolean(s.embeddedLabId));

                                        return (
                                          <Link
                                            key={lesson.id}
                                            to={`/learn/lesson/${encodeURIComponent(lesson.id)}`}
                                            className="group relative flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3.5 transition-colors hover:border-accent-500 hover:shadow-sm"
                                          >
                                            {/* Tree Node Dot */}
                                            <span
                                              className={`absolute -left-5 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[9px] font-extrabold ${stMeta.dotCls}`}
                                            >
                                              {status === 'mastered' ? (
                                                <Star className="h-2.5 w-2.5" />
                                              ) : status === 'completed' ? (
                                                <CheckCircle2 className="h-2.5 w-2.5" />
                                              ) : (
                                                idx + 1
                                              )}
                                            </span>

                                            <div className="min-w-0 flex-1 space-y-1">
                                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                <span
                                                  className={`rounded-full px-2 py-0.5 font-bold ${stMeta.badgeCls}`}
                                                >
                                                  {stMeta.label}
                                                </span>
                                                <span className="rounded-full bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                                                  {LEVEL_LABELS[lesson.level]}
                                                </span>
                                                {hasLab && (
                                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                                    <FlaskConical className="h-3 w-3" /> Mô phỏng
                                                  </span>
                                                )}
                                                {rec?.bookmarked && (
                                                  <Bookmark className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                                                )}
                                              </div>
                                              <p className="break-words text-sm font-bold text-ink group-hover:text-accent-600">
                                                <MathText text={lesson.title} />
                                              </p>
                                              <p className="line-clamp-2 text-xs text-ink-muted">
                                                <MathText text={lesson.subtitle} />
                                              </p>
                                            </div>

                                            <div className="flex shrink-0 items-center gap-2.5 text-xs">
                                              <span className="inline-flex items-center gap-1 text-ink-muted">
                                                <Clock className="h-3.5 w-3.5" />{' '}
                                                {lesson.estimatedMinutes}p
                                              </span>
                                              <span className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-accent-600/10 px-3 py-1.5 font-semibold text-accent-700 transition-colors group-hover:bg-accent-600 group-hover:text-white dark:text-accent-300">
                                                {status === 'in_progress'
                                                  ? 'Học tiếp'
                                                  : status === 'completed' ||
                                                    status === 'mastered'
                                                  ? 'Ôn lại'
                                                  : 'Vào học'}
                                                <ArrowRight className="h-3.5 w-3.5" />
                                              </span>
                                            </div>
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
