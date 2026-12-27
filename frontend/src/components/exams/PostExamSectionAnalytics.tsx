import { useMemo } from 'react';
import { BarChart3, BookmarkPlus, Loader2 } from 'lucide-react';
import { getWasmSync } from '@/lib/wasmRuntime';
import type { Question, SubmissionDetail } from '@/types';
import type { ExamSection } from '@/types/v2';
import { SECTION_SHORT_LABELS } from '@/types/v2';

interface PostExamSectionAnalyticsProps {
  details: SubmissionDetail[];
  questions: Question[];
  timingsMs: Record<string, number>;
  wrongCount: number;
  canSaveMistakes: boolean;
  savingAllMistakes: boolean;
  onSaveAllWrong: () => void;
}

const ORDERED_PARTS: ExamSection[] = ['PART_I', 'PART_II', 'PART_III', 'PART_IV'];

function inferSection(d: SubmissionDetail, q?: Question): ExamSection {
  if (d.section) return d.section;
  if (q?.section) return q.section;
  const qt = d.question_type || q?.question_type || 'MCQ_SINGLE';
  if (qt === 'TRUE_FALSE_GROUP') return 'PART_II';
  if (qt === 'SHORT_ANSWER') return 'PART_III';
  if (qt === 'ESSAY') return 'PART_IV';
  return 'PART_I';
}

export function PostExamSectionAnalytics({
  details,
  questions,
  timingsMs,
  wrongCount,
  canSaveMistakes,
  savingAllMistakes,
  onSaveAllWrong,
}: PostExamSectionAnalyticsProps) {
  const sectionsPayload = useMemo(() => {
    const qMap = new Map<string, Question>();
    for (const q of questions) qMap.set(q.id, q);
    const grouped = new Map<
      ExamSection,
      { total: number; correct: number; totalMs: number; timedCount: number }
    >();
    for (const sec of ORDERED_PARTS) {
      grouped.set(sec, { total: 0, correct: 0, totalMs: 0, timedCount: 0 });
    }
    for (const d of details) {
      const sec = inferSection(d, qMap.get(d.question_id));
      const b = grouped.get(sec)!;
      b.total += 1;
      if (d.is_correct) b.correct += 1;
      const ms = d.time_spent_ms ?? timingsMs[d.question_id] ?? 0;
      if (ms > 0) {
        b.totalMs += ms;
        b.timedCount += 1;
      }
    }
    return ORDERED_PARTS.map((sec) => {
      const b = grouped.get(sec)!;
      const avgSec = b.timedCount > 0 ? Math.round((b.totalMs / b.timedCount / 1000) * 10) / 10 : 0;
      return {
        section: sec,
        label: avgSec > 0 ? `${SECTION_SHORT_LABELS[sec]} (${avgSec}s/câu)` : SECTION_SHORT_LABELS[sec],
        correct_count: b.correct,
        total_count: b.total,
        awarded_points: b.correct,
        max_points: b.total,
      };
    }).filter((row) => row.total_count > 0);
  }, [details, questions, timingsMs]);

  if (sectionsPayload.length === 0) return null;
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const svgHtml = getWasmSync().post_exam_section_svg_wasm(JSON.stringify(sectionsPayload), isDark);

  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
            <BarChart3 className="h-4 w-4 text-accent-600" />
            Phân tích tốc độ & độ chính xác theo từng Phần
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            So sánh tỉ lệ làm đúng (%) và thời gian trung bình mỗi câu ở từng phần thi.
          </p>
        </div>

        {wrongCount > 0 && canSaveMistakes && (
          <button
            type="button"
            disabled={savingAllMistakes}
            onClick={onSaveAllWrong}
            className="btn-accent text-xs"
          >
            {savingAllMistakes ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" />
            )}
            Lưu tất cả câu sai vào Sổ câu sai ({wrongCount})
          </button>
        )}
      </div>

      <div
        className="overflow-x-auto rounded-xl border border-line bg-surface-muted/35 p-3 [&_svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svgHtml }}
      />
    </section>
  );
}
