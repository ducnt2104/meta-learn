import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FlaskConical,
  GitBranch,
  List,
  Play,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { MathText } from '@/components/MathText';
import {
  getCurriculumProgress,
  type CurriculumLessonProgressRecord,
  type LessonCompletionStatus,
} from '@/lib/apiV7Learning';
import { shopFilterSortWasm } from '@/lib/wasm';
import {
  ALL_CURRICULUM_LESSONS,
  CURRICULUM_SUBJECTS,
  getLessonById,
} from '@/curriculum';
import type {
  CurriculumLesson,
  CurriculumSubjectId,
  LessonLevel,
} from '@/curriculum/types';

type ViewStyle = 'roadmap' | 'list';
type ContentKindFilter = 'all' | 'with_lab' | 'luyen_thi';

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
    label: 'Đạt Xuất sắc',
    dotCls: 'border-amber-500 bg-amber-500 text-white shadow-sm',
    badgeCls: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
  },
};

const LEVEL_LABELS: Record<LessonLevel, string> = {
  co_ban: 'Cơ bản',
  nang_cao: 'Nâng cao',
  luyen_thi: 'Luyện thi',
};

export const LearningHubView: React.FC<{ onOpenAdaptive?: () => void }> = ({
  onOpenAdaptive,
}) => {
  const [progressMap, setProgressMap] = useState<
    Record<string, CurriculumLessonProgressRecord>
  >({});
  const [resumeRec, setResumeRec] = useState<CurriculumLessonProgressRecord | null>(null);

  // Filters
  const [subject, setSubject] = useState<'all' | CurriculumSubjectId>('all');
  const [grade, setGrade] = useState<'all' | 'THCS' | '10' | '11' | '12'>('all');
  const [level, setLevel] = useState<'all' | LessonLevel>('all');
  const [kindFilter, setKindFilter] = useState<ContentKindFilter>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewStyle, setViewStyle] = useState<ViewStyle>('roadmap');

  useEffect(() => {
    let alive = true;
    getCurriculumProgress()
      .then((res) => {
        if (!alive) return;
        setProgressMap(res.items || {});
        setResumeRec(res.resume_lesson || null);
      })
      .catch(() => {
        // Keep clean empty state
      });
    return () => {
      alive = false;
    };
  }, []);

  const resumeLesson = useMemo(
    () => (resumeRec ? getLessonById(resumeRec.lesson_id) : undefined),
    [resumeRec]
  );

  // Ultra-fast WASM diacritic-insensitive search + multi-facet filter
  const filteredLessons = useMemo(() => {
    const preFiltered = ALL_CURRICULUM_LESSONS.filter((l) => {
      if (subject !== 'all' && l.subject !== subject) return false;
      if (grade === 'THCS' && l.educationLevel !== 'THCS') return false;
      if ((grade === '10' || grade === '11' || grade === '12') && l.grade !== Number(grade)) {
        return false;
      }
      if (level !== 'all' && l.level !== level) return false;
      if (
        kindFilter === 'with_lab' &&
        l.relatedLabIds.length === 0 &&
        !l.sections.some((s) => s.embeddedLabId)
      ) {
        return false;
      }
      if (kindFilter === 'luyen_thi' && l.level !== 'luyen_thi') return false;
      if (bookmarkedOnly && !progressMap[l.id]?.bookmarked) return false;
      return true;
    });

    const trimmedQuery = searchQuery.trim();
    if (trimmedQuery) {
      const wasmRes = shopFilterSortWasm(
        preFiltered.map((l) => ({
          id: l.id,
          name: l.title,
          description: `${l.subtitle} ${l.chapter} ${l.subjectLabel}`,
          tags: l.tags,
        })),
        trimmedQuery
      );
      const idOrder = new Map<string, number>();
      wasmRes.ids.forEach((id, idx) => idOrder.set(id, idx));
      return preFiltered
        .filter((l) => idOrder.has(l.id))
        .sort((a, b) => (idOrder.get(a.id) ?? 9999) - (idOrder.get(b.id) ?? 9999));
    }

    return preFiltered.sort(
      (a, b) =>
        a.subject.localeCompare(b.subject) ||
        a.grade - b.grade ||
        a.chapterOrder - b.chapterOrder ||
        a.lessonOrder - b.lessonOrder
    );
  }, [subject, grade, level, kindFilter, bookmarkedOnly, searchQuery, progressMap]);

  // Group into Subject -> Grade -> Chapter -> Lessons for Skill Tree / Roadmap view
  const roadmapGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        subjectLabel: string;
        grade: number;
        chapter: string;
        lessons: CurriculumLesson[];
      }
    >();
    for (const l of filteredLessons) {
      const key = `${l.subject}__${l.grade}__${l.chapter}`;
      const existing = map.get(key);
      if (existing) {
        existing.lessons.push(l);
      } else {
        map.set(key, {
          key,
          subjectLabel: l.subjectLabel,
          grade: l.grade,
          chapter: l.chapter,
          lessons: [l],
        });
      }
    }
    return Array.from(map.values());
  }, [filteredLessons]);

  const stats = useMemo(() => {
    const total = ALL_CURRICULUM_LESSONS.length;
    let completed = 0;
    let mastered = 0;
    let inProgress = 0;
    for (const l of ALL_CURRICULUM_LESSONS) {
      const st = progressMap[l.id]?.status;
      if (st === 'mastered') {
        mastered += 1;
        completed += 1;
      } else if (st === 'completed') {
        completed += 1;
      } else if (st === 'in_progress') {
        inProgress += 1;
      }
    }
    return { total, completed, mastered, inProgress };
  }, [progressMap]);

  return (
    <div className="space-y-6">
      {/* Header & Compact Progress Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-ink">
            <Compass className="h-6 w-6 text-accent-600" />
            Góc Học Tập · Chương trình GDPT 2018
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Hệ thống bài học tương tác 6 bước kèm mô phỏng 2D/3D, ví dụ giải từng bước và trạm kiểm tra hiểu bản chất.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="rounded-xl border border-line bg-surface px-3 py-2 text-center">
            <span className="block text-[10px] text-ink-muted">Đã hoàn thành</span>
            <strong className="font-mono text-sm font-extrabold text-emerald-600">
              {stats.completed}/{stats.total}
            </strong>
          </div>
          <div className="rounded-xl border border-line bg-surface px-3 py-2 text-center">
            <span className="block text-[10px] text-ink-muted">Đạt Xuất sắc</span>
            <strong className="font-mono text-sm font-extrabold text-amber-600">
              {stats.mastered}
            </strong>
          </div>
          {onOpenAdaptive && (
            <button
              type="button"
              onClick={onOpenAdaptive}
              className="btn-secondary min-h-[44px] px-3.5 text-xs font-semibold md:min-h-[40px]"
            >
              <Sparkles className="h-4 w-4 text-accent-600" /> Tạo lộ trình cá nhân AI
            </button>
          )}
        </div>
      </div>

      {/* HERO RESUME CARD — ONLY rendered when user has real progress (Zero Mock Data) */}
      {resumeLesson && resumeRec && (
        <section className="relative overflow-hidden rounded-2xl border border-accent-500/40 bg-gradient-to-r from-accent-600/15 via-sky-500/10 to-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                <Play className="h-3 w-3" /> Tiếp tục học ngay
              </span>
              <h2 className="truncate text-lg font-extrabold text-ink">
                <MathText text={resumeLesson.title} />
              </h2>
              <p className="text-xs text-ink-secondary">
                {resumeLesson.subjectLabel} · Lớp {resumeLesson.grade} · {resumeLesson.chapter}
              </p>
              <div className="flex items-center gap-3 pt-1">
                <div className="h-2 w-48 max-w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-accent-600"
                    style={{ width: `${Math.max(8, resumeRec.progress_pct)}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-bold text-accent-700 dark:text-accent-300">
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
              className="btn-accent min-h-[44px] px-5 text-xs font-bold shadow-sm"
            >
              Học tiếp từ mục đang dở <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      )}

      {/* Subject Pills Strip (Horizontally scrollable on Mobile, Zero Clipping) */}
      <div className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap">
        <button
          type="button"
          onClick={() => setSubject('all')}
          className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition-colors md:min-h-[38px] ${
            subject === 'all'
              ? 'border-accent-600 bg-accent-600 text-white'
              : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
          }`}
        >
          Tất cả ({ALL_CURRICULUM_LESSONS.length})
        </button>
        {CURRICULUM_SUBJECTS.map((s) => {
          const count = ALL_CURRICULUM_LESSONS.filter((l) => l.subject === s.id).length;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSubject(s.id)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition-colors md:min-h-[38px] ${
                subject === s.id
                  ? 'border-accent-600 bg-accent-600 text-white'
                  : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
              }`}
            >
              {s.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Smart Filter & Search Toolbar */}
      <div className="card space-y-3 p-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-ink-muted md:top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh tên bài, chương, công thức (gõ không dấu vẫn ra)..."
              className="input min-h-[44px] pl-9 text-xs md:min-h-[38px]"
            />
          </div>

          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value as typeof grade)}
            className="input min-h-[44px] w-auto text-xs md:min-h-[38px]"
            aria-label="Lọc theo khối lớp"
          >
            <option value="all">Mọi khối lớp</option>
            <option value="THCS">THCS (Lớp 8–9)</option>
            <option value="10">Lớp 10</option>
            <option value="11">Lớp 11</option>
            <option value="12">Lớp 12</option>
          </select>

          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as typeof level)}
            className="input min-h-[44px] w-auto text-xs md:min-h-[38px]"
            aria-label="Lọc theo mức độ"
          >
            <option value="all">Mọi mức độ</option>
            <option value="co_ban">Cơ bản</option>
            <option value="nang_cao">Nâng cao</option>
            <option value="luyen_thi">Luyện thi</option>
          </select>

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as ContentKindFilter)}
            className="input min-h-[44px] w-auto text-xs md:min-h-[38px]"
            aria-label="Lọc theo định dạng bài"
          >
            <option value="all">Tất cả bài học</option>
            <option value="with_lab">Có mô phỏng 2D/3D</option>
            <option value="luyen_thi">Tổng ôn trọng tâm</option>
          </select>

          <button
            type="button"
            onClick={() => setBookmarkedOnly((v) => !v)}
            className={`btn-secondary min-h-[44px] px-3 text-xs md:min-h-[38px] ${
              bookmarkedOnly ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300' : ''
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" /> Đã lưu
          </button>

          {/* Roadmap vs List Toggle */}
          <div className="inline-flex rounded-xl border border-line bg-surface-muted/60 p-0.5">
            <button
              type="button"
              onClick={() => setViewStyle('roadmap')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold md:min-h-[34px] ${
                viewStyle === 'roadmap' ? 'bg-surface text-accent-600 shadow-sm' : 'text-ink-muted'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" /> Lộ trình
            </button>
            <button
              type="button"
              onClick={() => setViewStyle('list')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold md:min-h-[34px] ${
                viewStyle === 'list' ? 'bg-surface text-accent-600 shadow-sm' : 'text-ink-muted'
              }`}
            >
              <List className="h-3.5 w-3.5" /> Danh sách
            </button>
          </div>
        </div>
      </div>

      {/* Results: Roadmap Skill Tree OR Compact List */}
      {filteredLessons.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Không có bài học nào khớp bộ lọc"
          description="Thử xóa bớt từ khóa hoặc chọn 'Tất cả' để khám phá trọn bộ bài học tương tác."
          action={
            <button
              type="button"
              onClick={() => {
                setSubject('all');
                setGrade('all');
                setLevel('all');
                setKindFilter('all');
                setBookmarkedOnly(false);
                setSearchQuery('');
              }}
              className="btn-secondary text-xs"
            >
              Đặt lại bộ lọc
            </button>
          }
        />
      ) : viewStyle === 'roadmap' ? (
        <div className="space-y-6">
          {roadmapGroups.map((group) => (
            <section key={group.key} className="card space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-accent-600">
                    <span>{group.subjectLabel}</span>
                    <span>·</span>
                    <span>Lớp {group.grade}</span>
                  </div>
                  <h2 className="mt-0.5 text-base font-extrabold text-ink">
                    <MathText text={group.chapter} />
                  </h2>
                </div>
                <span className="rounded-full bg-surface-muted px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-secondary">
                  {group.lessons.length} bài học
                </span>
              </div>

              {/* Connected Skill Tree Nodes */}
              <div className="relative space-y-3 pl-6 before:absolute before:bottom-5 before:left-2.5 before:top-5 before:w-0.5 before:bg-line">
                {group.lessons.map((lesson, idx) => {
                  const rec = progressMap[lesson.id];
                  const status: LessonCompletionStatus = rec?.status || 'not_started';
                  const stMeta = STATUS_META[status];
                  const hasLab =
                    lesson.relatedLabIds.length > 0 ||
                    lesson.sections.some((s) => Boolean(s.embeddedLabId));
                  return (
                    <Link
                      key={lesson.id}
                      to={`/learn/lesson/${encodeURIComponent(lesson.id)}`}
                      className="group relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/25 p-3.5 transition-all hover:border-accent-500 hover:bg-surface hover:shadow-sm sm:p-4"
                    >
                      {/* Skill Tree Node Marker */}
                      <span
                        className={`absolute -left-6 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[10px] font-extrabold ${stMeta.dotCls}`}
                      >
                        {status === 'mastered' ? (
                          <Star className="h-3 w-3" />
                        ) : status === 'completed' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          idx + 1
                        )}
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`rounded-full px-2 py-0.5 font-bold ${stMeta.badgeCls}`}>
                            {stMeta.label}
                          </span>
                          <span className="rounded-full bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                            {LEVEL_LABELS[lesson.level]}
                          </span>
                          {hasLab && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                              <FlaskConical className="h-3 w-3" /> Mô phỏng 2D/3D
                            </span>
                          )}
                          {rec?.bookmarked && (
                            <Bookmark className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-ink group-hover:text-accent-600 sm:text-base">
                          <MathText text={lesson.title} />
                        </h3>
                        <p className="line-clamp-2 text-xs text-ink-muted">
                          <MathText text={lesson.subtitle} />
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1 text-ink-muted">
                          <Clock className="h-3.5 w-3.5" /> {lesson.estimatedMinutes}p
                        </span>
                        <span className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-accent-600/10 px-3 py-1.5 font-semibold text-accent-700 transition-colors group-hover:bg-accent-600 group-hover:text-white dark:text-accent-300">
                          {status === 'in_progress'
                            ? 'Học tiếp'
                            : status === 'completed' || status === 'mastered'
                            ? 'Ôn lại'
                            : 'Vào học'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredLessons.map((lesson) => {
            const rec = progressMap[lesson.id];
            const status: LessonCompletionStatus = rec?.status || 'not_started';
            const stMeta = STATUS_META[status];
            return (
              <Link
                key={lesson.id}
                to={`/learn/lesson/${encodeURIComponent(lesson.id)}`}
                className="card group flex flex-col justify-between gap-3 p-4 transition-all hover:border-accent-500 hover:shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <span className="font-bold text-accent-600">
                      {lesson.subjectLabel} · Lớp {lesson.grade}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 font-bold ${stMeta.badgeCls}`}>
                      {stMeta.label}
                    </span>
                  </div>
                  <h3 className="line-clamp-2 text-sm font-bold text-ink group-hover:text-accent-600">
                    <MathText text={lesson.title} />
                  </h3>
                  <p className="line-clamp-2 text-xs text-ink-muted">
                    <MathText text={lesson.subtitle} />
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2.5 text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {lesson.estimatedMinutes} phút · {LEVEL_LABELS[lesson.level]}
                  </span>
                  {status === 'mastered' ? (
                    <Award className="h-4 w-4 text-amber-500" />
                  ) : (
                    <ArrowRight className="h-4 w-4 text-accent-600" />
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
