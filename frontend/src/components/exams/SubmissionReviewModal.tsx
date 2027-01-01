import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  BookmarkPlus,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Shuffle,
  X,
  XCircle,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import { AiWrongExplainStreamPanel } from '@/components/exams/AiWrongExplainStreamPanel';
import { DiagnosticGapReportCard } from '@/components/exams/DiagnosticGapReportCard';
import { useToast } from '@/contexts/ToastContext';
import { syncSubmissionMistakes } from '@/lib/api';
import {
  getSubmissionReviewV6,
  optionIndexToLetter,
  type ExplainWrongAnswerRequestV6,
  type SubmissionReviewQuestionV6,
  type SubmissionReviewResponseV6,
} from '@/lib/apiV6ExamAi';
import { formatReviewAnswer } from '@/lib/examStudioHelpers';
import { formatDateTime, formatScore } from '@/lib/format';

type ReviewFilter = 'all' | 'wrong' | 'correct';
type VariantViewMode = 'shuffled' | 'original';

function buildOptionOrder(q: SubmissionReviewQuestionV6): number[] {
  const opts = q.options || [];
  if (
    Array.isArray(q.display_option_order) &&
    q.display_option_order.length === opts.length &&
    opts.length > 0
  ) {
    return q.display_option_order;
  }
  return opts.map((_, idx) => idx);
}

function buildExplainPayload(
  data: SubmissionReviewResponseV6,
  q: SubmissionReviewQuestionV6,
  viewMode: VariantViewMode
): ExplainWrongAnswerRequestV6 {
  const opts = q.options || [];
  const qt = q.question_type || 'MCQ_SINGLE';
  const order = buildOptionOrder(q);
  const renderedOpts =
    qt === 'MCQ_SINGLE' && viewMode === 'shuffled'
      ? order.map((origIdx) => opts[origIdx] ?? '')
      : opts;

  const selectedIdx =
    qt === 'MCQ_SINGLE'
      ? viewMode === 'shuffled'
        ? q.selected_display_index ?? q.selected_orig_index ?? null
        : q.selected_orig_index ?? null
      : null;
  const correctIdx =
    qt === 'MCQ_SINGLE'
      ? viewMode === 'shuffled'
        ? q.correct_display_index ?? q.correct_orig_index ?? null
        : q.correct_orig_index ?? null
      : null;

  const selectedLabel =
    viewMode === 'shuffled'
      ? q.selected_display_label ?? (selectedIdx !== null ? optionIndexToLetter(selectedIdx) : null)
      : q.selected_orig_label ?? (selectedIdx !== null ? optionIndexToLetter(selectedIdx) : null);
  const correctLabel =
    viewMode === 'shuffled'
      ? q.correct_display_label ?? (correctIdx !== null ? optionIndexToLetter(correctIdx) : null)
      : q.correct_orig_label ?? (correctIdx !== null ? optionIndexToLetter(correctIdx) : null);

  const userAnswerText =
    typeof q.user_answer === 'string'
      ? q.user_answer
      : formatReviewAnswer(q.user_answer, opts);
  const correctAnswerText =
    typeof q.correct_answer === 'string'
      ? q.correct_answer
      : formatReviewAnswer(q.correct_answer, opts);

  const wrongOptionId =
    qt === 'MCQ_SINGLE'
      ? q.selected_orig_index !== null && q.selected_orig_index !== undefined
        ? `opt_${q.selected_orig_index}`
        : 'unanswered'
      : userAnswerText || 'unanswered';

  return {
    exam_id: data.exam_id,
    question_id: q.question_id,
    wrong_option_id: wrongOptionId,
    subject: data.subject || '',
    question_content: q.content,
    question_type: qt,
    options: renderedOpts,
    selected_index: selectedIdx,
    correct_index: correctIdx,
    selected_display_label: selectedLabel,
    correct_display_label: correctLabel,
    true_false_items: q.true_false_items,
    tf_answers: q.tf_answers,
    short_answer: q.short_answer,
    accepted_answers: q.accepted_answers,
    essay_text: q.essay_text,
    sample_answer: q.sample_answer,
    user_answer: userAnswerText,
    correct_answer: correctAnswerText,
  };
}

export function SubmissionReviewModal({
  open,
  submissionId,
  onClose,
  onMistakesSynced,
}: {
  open: boolean;
  submissionId: string | null;
  onClose: () => void;
  onMistakesSynced?: () => void;
}) {
  const toast = useToast();
  const [data, setData] = useState<SubmissionReviewResponseV6 | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [viewMode, setViewMode] = useState<VariantViewMode>('shuffled');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingIdx, setSyncingIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !submissionId) {
      setData(null);
      setError('');
      setFilter('all');
      setViewMode('shuffled');
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    void getSubmissionReviewV6(submissionId)
      .then((res) => {
        if (alive) {
          setData(res);
          setViewMode('shuffled');
        }
      })
      .catch((err) => {
        if (alive) {
          setError(err instanceof Error ? err.message : 'Không tải được chi tiết bài làm.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, submissionId]);

  const isShuffled = useMemo(() => {
    if (!data) return false;
    if (data.variant_snapshot?.is_shuffled) return true;
    return (data.question_results || []).some((q) => {
      if (
        q.display_question_number &&
        q.orig_question_number &&
        q.display_question_number !== q.orig_question_number
      ) {
        return true;
      }
      if (
        Array.isArray(q.display_option_order) &&
        q.display_option_order.some((orig, disp) => orig !== disp)
      ) {
        return true;
      }
      return false;
    });
  }, [data]);

  const counts = useMemo(() => {
    const list = data?.question_results || [];
    const correct = list.filter((q) => q.is_correct).length;
    const wrong = list.length - correct;
    return { total: list.length, correct, wrong };
  }, [data]);

  const orderedAndFiltered = useMemo(() => {
    const list = [...(data?.question_results || [])];
    if (viewMode === 'original' && isShuffled) {
      const origOrder = data?.original_question_order || [];
      const posMap = new Map<string, number>();
      origOrder.forEach((qid, idx) => posMap.set(qid, idx));
      list.sort((a, b) => {
        const pa = posMap.get(a.question_id) ?? (a.orig_question_number ?? a.question_index + 1);
        const pb = posMap.get(b.question_id) ?? (b.orig_question_number ?? b.question_index + 1);
        return pa - pb;
      });
    } else {
      list.sort((a, b) => {
        const da = a.display_question_number ?? a.question_index + 1;
        const db = b.display_question_number ?? b.question_index + 1;
        return da - db;
      });
    }
    if (filter === 'wrong') return list.filter((q) => !q.is_correct);
    if (filter === 'correct') return list.filter((q) => q.is_correct);
    return list;
  }, [data, filter, viewMode, isShuffled]);

  if (!open || !submissionId || typeof document === 'undefined') return null;

  const handleSyncAllWrong = async () => {
    if (!data) return;
    setSyncingAll(true);
    try {
      const res = await syncSubmissionMistakes(data.submission_id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              question_results: prev.question_results.map((q) =>
                !q.is_correct ? { ...q, in_mistake_notebook: true } : q
              ),
            }
          : prev
      );
      toast.success(
        `Đã lưu ${res.added_count} câu sai mới vào Sổ tay (${res.existing_count} câu đã có sẵn).`
      );
      onMistakesSynced?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu câu sai vào Sổ tay.');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSyncSingle = async (questionIndex: number) => {
    if (!data) return;
    setSyncingIdx(questionIndex);
    try {
      const res = await syncSubmissionMistakes(data.submission_id, [questionIndex]);
      setData((prev) =>
        prev
          ? {
              ...prev,
              question_results: prev.question_results.map((q) =>
                q.question_index === questionIndex ? { ...q, in_mistake_notebook: true } : q
              ),
            }
          : prev
      );
      toast.success(
        res.added_count > 0
          ? 'Đã lưu câu này vào Sổ tay câu sai để ôn tập ngắt quãng!'
          : 'Câu này đã có sẵn trong Sổ tay câu sai của bạn.'
      );
      onMistakesSynced?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu câu sai.');
    } finally {
      setSyncingIdx(null);
    }
  };

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-zinc-950/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Xem lại bài làm và giải thích"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden text-xs shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-ink">
                {data?.exam_title || 'Xem lại bài làm'}
              </h2>
              {isShuffled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  <Shuffle className="h-3 w-3" /> Đề trộn ngẫu nhiên
                </span>
              )}
            </div>
            {data && (
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Điểm:{' '}
                <strong className="font-mono text-accent-600">
                  {data.score !== null && data.score !== undefined
                    ? `${formatScore(data.score)}/${formatScore(data.max_score || 10)}`
                    : 'Đang chấm'}
                </strong>{' '}
                · Đúng {data.correct_count}/{data.total_questions} · Nộp lúc{' '}
                {formatDateTime(data.submitted_at)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Đóng xem lại bài làm"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Shuffled vs Original Variant Toggle Bar */}
        {data && isShuffled && !data.answers_hidden && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-400/30 bg-indigo-50/50 px-5 py-2 dark:border-indigo-800/40 dark:bg-indigo-950/25">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200">
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Chế độ hiển thị thứ tự câu & đáp án:
            </span>
            <div className="inline-flex rounded-lg border border-indigo-300/60 bg-surface p-0.5 dark:border-indigo-700/60">
              <button
                type="button"
                onClick={() => setViewMode('shuffled')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  viewMode === 'shuffled'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Theo đề bạn đã làm (Đề đảo)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('original')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  viewMode === 'original'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Đối chiếu Đề gốc
              </button>
            </div>
          </div>
        )}

        {/* Filter + Bulk Sync Bar */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-muted/35 px-5 py-2.5">
            <div className="flex gap-1 rounded-lg bg-surface p-0.5">
              {(
                [
                  { id: 'all', label: `Tất cả (${counts.total})` },
                  { id: 'wrong', label: `Câu sai (${counts.wrong})` },
                  { id: 'correct', label: `Câu đúng (${counts.correct})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    filter === tab.id
                      ? 'bg-accent-600 text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {counts.wrong > 0 && (
              <button
                type="button"
                disabled={syncingAll}
                onClick={() => void handleSyncAllWrong()}
                className="btn-accent min-h-[32px] px-3 py-1 text-xs"
              >
                {syncingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" />
                )}
                Lưu tất cả câu sai vào Sổ tay
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-ink-muted">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-accent-600" />
              Đang tải chi tiết bài làm...
            </div>
          ) : error || !data ? (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
              {error || 'Không tìm thấy bài nộp này.'}
            </p>
          ) : orderedAndFiltered.length === 0 ? (
            <p className="py-10 text-center text-ink-muted">
              Không có câu hỏi nào trong nhóm lọc này.
            </p>
          ) : (
            <>
              {!data.answers_hidden && (
                <DiagnosticGapReportCard
                  report={data.diagnostic_report}
                  fallbackItems={data.question_results}
                  submissionId={data.submission_id}
                  onRemedialCreated={onClose}
                  compact
                />
              )}
              {orderedAndFiltered.map((q, listIdx) => {
                const qt = q.question_type || 'MCQ_SINGLE';
                const opts = q.options || [];
                const qPassages =
                  ((data as unknown as { passages?: Array<{ id: string; title?: string; content: string }> })
                    ?.passages) || [];
                const qPassageId = (q as unknown as { passage_id?: string | null }).passage_id || null;
                const prevPassageId =
                  listIdx > 0
                    ? (orderedAndFiltered[listIdx - 1] as unknown as { passage_id?: string | null })
                        .passage_id || null
                    : null;
                const reviewPassageObj =
                  qPassageId && qPassageId !== prevPassageId
                    ? qPassages.find((p) => p.id === qPassageId) || null
                    : null;
                const displayNum = q.display_question_number ?? q.question_index + 1;
                const origNum = q.orig_question_number ?? displayNum;
                const primaryNum = viewMode === 'original' && isShuffled ? origNum : displayNum;
                const optionOrder = buildOptionOrder(q);

                const selectedOrigIdx =
                  typeof q.selected_orig_index === 'number' ? q.selected_orig_index : null;
                const correctOrigIdx =
                  typeof q.correct_orig_index === 'number' ? q.correct_orig_index : null;
                const selectedDispLabel =
                  q.selected_display_label ??
                  (typeof q.selected_display_index === 'number'
                    ? optionIndexToLetter(q.selected_display_index)
                    : null);
                const correctDispLabel =
                  q.correct_display_label ??
                  (typeof q.correct_display_index === 'number'
                    ? optionIndexToLetter(q.correct_display_index)
                    : null);
                const selectedOrigLabel =
                  q.selected_orig_label ??
                  (selectedOrigIdx !== null ? optionIndexToLetter(selectedOrigIdx) : null);
                const correctOrigLabel =
                  q.correct_orig_label ??
                  (correctOrigIdx !== null ? optionIndexToLetter(correctOrigIdx) : null);

                const isMcqWithOpts = qt === 'MCQ_SINGLE' && opts.length > 0;
                const renderedOptions = isMcqWithOpts
                  ? viewMode === 'shuffled'
                    ? optionOrder.map((origIdx, dispIdx) => ({
                        origIdx,
                        dispIdx,
                        shownLetter: optionIndexToLetter(dispIdx),
                        text: opts[origIdx] ?? '',
                      }))
                    : opts.map((text, origIdx) => {
                        const dispIdx = optionOrder.indexOf(origIdx);
                        return {
                          origIdx,
                          dispIdx: dispIdx >= 0 ? dispIdx : origIdx,
                          shownLetter: optionIndexToLetter(origIdx),
                          text,
                        };
                      })
                  : [];

                const activeSelectedSummary = isMcqWithOpts
                  ? selectedOrigIdx !== null
                    ? `${
                        viewMode === 'shuffled'
                          ? selectedDispLabel || optionIndexToLetter(selectedOrigIdx)
                          : selectedOrigLabel || optionIndexToLetter(selectedOrigIdx)
                      }. ${opts[selectedOrigIdx] ?? ''}`
                    : 'Chưa chọn'
                  : formatReviewAnswer(q.user_answer, q.options);

                const activeCorrectSummary = isMcqWithOpts
                  ? correctOrigIdx !== null
                    ? `${
                        viewMode === 'shuffled'
                          ? correctDispLabel || optionIndexToLetter(correctOrigIdx)
                          : correctOrigLabel || optionIndexToLetter(correctOrigIdx)
                      }. ${opts[correctOrigIdx] ?? ''}`
                    : formatReviewAnswer(q.correct_answer, q.options)
                  : formatReviewAnswer(q.correct_answer, q.options);

                return (
                  <div key={`${q.question_id}-${q.question_index}`} className="space-y-2">
                    {reviewPassageObj && (
                      <div className="rounded-xl border border-indigo-300/60 bg-indigo-50/40 p-3.5 text-xs dark:border-indigo-800/50 dark:bg-indigo-950/25">
                        <p className="mb-1.5 font-semibold text-indigo-800 dark:text-indigo-200">
                          {reviewPassageObj.title || 'Ngữ liệu đọc hiểu'}
                        </p>
                        <MathText
                          text={reviewPassageObj.content}
                          block
                          className="text-xs leading-relaxed text-ink"
                        />
                      </div>
                    )}
                    <div
                      className={`rounded-xl border p-4 ${
                        q.is_correct
                          ? 'border-emerald-500/35 bg-emerald-500/5'
                          : 'border-rose-500/35 bg-rose-500/5'
                      }`}
                    >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-ink px-2 py-0.5 font-mono text-[11px] font-bold text-ink-inverse">
                          Câu {primaryNum}
                        </span>
                        {isShuffled && displayNum !== origNum && (
                          <span className="rounded-md border border-indigo-400/40 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                            {viewMode === 'shuffled'
                              ? `Đề gốc: Câu ${origNum}`
                              : `Đề đảo của bạn: Câu ${displayNum}`}
                          </span>
                        )}
                        <span className={q.is_correct ? 'badge-success' : 'badge-danger'}>
                          {q.is_correct ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Đúng
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3 w-3" /> Sai
                            </>
                          )}
                        </span>
                      </div>

                      {!q.is_correct && (
                        <button
                          type="button"
                          disabled={q.in_mistake_notebook || syncingIdx === q.question_index}
                          onClick={() => void handleSyncSingle(q.question_index)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            q.in_mistake_notebook
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-line bg-surface text-ink-secondary hover:border-accent-500 hover:text-accent-600'
                          }`}
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          {q.in_mistake_notebook
                            ? 'Đã lưu vào Sổ tay'
                            : syncingIdx === q.question_index
                            ? 'Đang lưu...'
                            : 'Lưu câu sai vào Sổ tay'}
                        </button>
                      )}
                    </div>

                    <MathText text={q.content} block className="text-sm font-medium text-ink" />

                    {/* MCQ Options rendered in exact shuffled order OR original order with explicit mapping pills */}
                    {isMcqWithOpts && !data.answers_hidden ? (
                      <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                        {renderedOptions.map((opt) => {
                          const isChosen = selectedOrigIdx === opt.origIdx;
                          const isCorrectOpt = correctOrigIdx === opt.origIdx;
                          const dispLetter = optionIndexToLetter(opt.dispIdx);
                          const cls = isCorrectOpt
                            ? 'border-emerald-500/60 bg-emerald-500/10 text-ink'
                            : isChosen
                            ? 'border-rose-500/60 bg-rose-500/10 text-ink'
                            : 'border-line bg-surface text-ink-secondary';

                          return (
                            <div
                              key={`${q.question_id}-${opt.origIdx}-${viewMode}`}
                              className={`rounded-lg border px-3 py-2 text-xs ${cls}`}
                            >
                              <div className="flex items-start gap-2">
                                <span
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                                    isCorrectOpt
                                      ? 'bg-emerald-600 text-white'
                                      : isChosen
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-surface-muted text-ink'
                                  }`}
                                >
                                  {opt.shownLetter}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <MathText text={opt.text} />
                                  {viewMode === 'original' && isShuffled && isChosen && (
                                    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                                      Bạn đã chọn đáp án này — hiển thị là {dispLetter} trong đề đảo của bạn
                                    </p>
                                  )}
                                  {viewMode === 'original' &&
                                    isShuffled &&
                                    isCorrectOpt &&
                                    !isChosen && (
                                      <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                        Đáp án đúng — hiển thị là {dispLetter} trong đề đảo của bạn
                                      </p>
                                    )}
                                  {viewMode === 'shuffled' && isChosen && (
                                    <p className="mt-1 text-[10px] font-semibold text-ink-muted">
                                      Bạn đã chọn phương án này
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        <div className="rounded-lg border border-line bg-surface px-3 py-2">
                          <p className="text-[10px] font-semibold uppercase text-ink-muted">
                            Bạn chọn
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-ink">
                            {activeSelectedSummary}
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-surface px-3 py-2">
                          <p className="text-[10px] font-semibold uppercase text-ink-muted">
                            Đáp án đúng
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {data.answers_hidden
                              ? 'Đang ẩn theo cài đặt đề thi'
                              : activeCorrectSummary}
                          </p>
                        </div>
                      </div>
                    )}

                    {q.explanation && !data.answers_hidden && (
                      <div className="mt-2.5 rounded-lg border border-line bg-surface/80 p-3 text-xs text-ink-secondary">
                        <strong className="text-ink">Giải thích đề thi:</strong>{' '}
                        <MathText text={q.explanation} />
                      </div>
                    )}

                    {/* Real-time SSE AI Wrong-Answer Explanation */}
                    {!data.answers_hidden && (
                      <AiWrongExplainStreamPanel
                        requestPayload={buildExplainPayload(data, q, viewMode)}
                        examCode={data.exam_code}
                        buttonLabel={q.is_correct ? 'Hỏi AI giải thích thêm' : 'AI Giải thích câu sai'}
                        compact
                      />
                    )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-muted/30 px-5 py-3">
            <button type="button" onClick={onClose} className="btn-secondary min-h-[34px] text-xs">
              Đóng
            </button>
            {data.exam_code && (
              <Link
                to={`/exam/${encodeURIComponent(data.exam_code)}`}
                onClick={onClose}
                className="btn-accent min-h-[34px] px-3.5 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Làm lại đề này
              </Link>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
