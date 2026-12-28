import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import {
  completeCurriculumLesson,
  type CompleteCurriculumLessonResponse,
  type CurriculumLessonProgressRecord,
} from '@/lib/apiV7Learning';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import type { ActiveRecallCard, CheckpointQuestion } from '@/curriculum/types';

function normalizeShortAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ');
}

function evaluateCheckpointQuestion(
  q: CheckpointQuestion,
  singleAns: number | undefined,
  tfAns: Record<number, boolean> | undefined,
  shortAns: string | undefined,
  matchAns: Record<number, number> | undefined
): boolean {
  if (q.kind === 'single_choice') {
    return singleAns === q.answerIndex;
  }
  if (q.kind === 'true_false_4') {
    if (!tfAns) return false;
    return q.statements.every((st, idx) => tfAns[idx] === st.isTrue);
  }
  if (q.kind === 'short_answer') {
    const val = normalizeShortAnswer(shortAns || '');
    if (!val) return false;
    return q.acceptedAnswers.some((acc) => normalizeShortAnswer(acc) === val);
  }
  if (q.kind === 'matching') {
    if (!matchAns) return false;
    return q.pairs.every((_, idx) => matchAns[idx] === idx);
  }
  return false;
}

interface InteractiveCheckpointDeckProps {
  lessonId: string;
  checkpoints: CheckpointQuestion[];
  flashcards: ActiveRecallCard[];
  onProgressUpdated?: (rec: CurriculumLessonProgressRecord) => void;
}

export const InteractiveCheckpointDeck: React.FC<InteractiveCheckpointDeckProps> = ({
  lessonId,
  checkpoints,
  flashcards,
  onProgressUpdated,
}) => {
  const { syncNow } = useEconomy();
  const toast = useToast();

  // Checkpoint answer state
  const [singleAnswers, setSingleAnswers] = useState<Record<string, number>>({});
  const [tfAnswers, setTfAnswers] = useState<Record<string, Record<number, boolean>>>({});
  const [shortAnswers, setShortAnswers] = useState<Record<string, string>>({});
  const [matchAnswers, setMatchAnswers] = useState<Record<string, Record<number, number>>>({});
  const [matchPickLeft, setMatchPickLeft] = useState<Record<string, number | null>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CompleteCurriculumLessonResponse | null>(null);

  // Active Recall Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [rememberedIds, setRememberedIds] = useState<string[]>([]);
  const [reviewIds, setReviewIds] = useState<string[]>([]);

  const matchingShuffledRight = useMemo(() => {
    const map: Record<string, Array<{ idx: number; text: string }>> = {};
    for (const q of checkpoints) {
      if (q.kind === 'matching') {
        const arr = q.pairs.map((p, idx) => ({ idx, text: p.right }));
        map[q.id] = arr.length > 1 ? [...arr.slice(1), arr[0]] : arr;
      }
    }
    return map;
  }, [checkpoints]);

  const handleSubmitCheckpoints = async () => {
    const total = Math.max(1, checkpoints.length);
    let correct = 0;
    for (const q of checkpoints) {
      if (
        evaluateCheckpointQuestion(
          q,
          singleAnswers[q.id],
          tfAnswers[q.id],
          shortAnswers[q.id],
          matchAnswers[q.id]
        )
      ) {
        correct += 1;
      }
    }
    const scorePct = Math.round((correct / total) * 100);
    setSubmitted(true);
    setSubmitting(true);

    try {
      const res = await completeCurriculumLesson(lessonId, {
        score_pct: scorePct,
        correct_count: correct,
        total_count: total,
      });
      setResult(res);
      if (res.progress) {
        onProgressUpdated?.(res.progress);
      }
      if (res.passed) {
        await syncNow();
        if (res.mlc_awarded > 0 || res.xp_awarded > 0) {
          toast.success(
            `Hoàn thành bài học (${scorePct}%)! Thưởng lần đầu: +${res.mlc_awarded} MLC · +${res.xp_awarded} XP!`
          );
        } else if (res.already_rewarded) {
          toast.info(
            `Bạn đạt ${scorePct}%! Phần thưởng hoàn thành lần đầu của bài này đã được nhận trước đó.`
          );
        } else if (res.message) {
          toast.success(res.message);
        }
      } else {
        toast.warning(
          `Bạn đúng ${correct}/${total} câu (${scorePct}%). Đạt từ 70% trở lên để hoàn thành bài học nhé!`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể lưu kết quả kiểm tra lúc này.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetCheckpoints = () => {
    setSingleAnswers({});
    setTfAnswers({});
    setShortAnswers({});
    setMatchAnswers({});
    setMatchPickLeft({});
    setSubmitted(false);
    setResult(null);
  };

  const currentCard = flashcards[Math.min(cardIdx, Math.max(0, flashcards.length - 1))];

  const markFlashcard = (status: 'remembered' | 'review') => {
    if (!currentCard) return;
    if (status === 'remembered') {
      setRememberedIds((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
      setReviewIds((prev) => prev.filter((id) => id !== currentCard.id));
    } else {
      setReviewIds((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
      setRememberedIds((prev) => prev.filter((id) => id !== currentCard.id));
    }
    setFlipped(false);
    setCardIdx((i) => (i + 1 < flashcards.length ? i + 1 : 0));
  };

  return (
    <div className="space-y-8">
      {/* PART A: INTERACTIVE CHECKPOINTS */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <Trophy className="h-5 w-5 text-amber-500" />
              Trạm Kiểm Tra Nhanh ({checkpoints.length} câu)
            </h2>
            <p className="text-xs text-ink-muted">
              Đạt từ <strong>70% trở lên</strong> để đánh dấu Hoàn thành bài học và nhận thưởng lần đầu (+45 MLC · +60 XP).
            </p>
          </div>
          {submitted && (
            <button
              type="button"
              onClick={resetCheckpoints}
              className="btn-secondary min-h-[40px] px-3 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Làm lại trạm kiểm tra
            </button>
          )}
        </div>

        <div className="space-y-4">
          {checkpoints.map((q, qIdx) => {
            const isCorrect =
              submitted &&
              evaluateCheckpointQuestion(
                q,
                singleAnswers[q.id],
                tfAnswers[q.id],
                shortAnswers[q.id],
                matchAnswers[q.id]
              );

            return (
              <div
                key={q.id}
                className={`card space-y-3 p-4 sm:p-5 ${
                  submitted
                    ? isCorrect
                      ? 'border-emerald-500/50 bg-emerald-500/5'
                      : 'border-rose-500/45 bg-rose-500/5'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-surface-muted px-2.5 py-0.5 font-mono text-[11px] font-bold text-ink">
                    Câu {qIdx + 1} ·{' '}
                    {q.kind === 'single_choice'
                      ? 'Trắc nghiệm'
                      : q.kind === 'true_false_4'
                      ? 'Đúng / Sai (4 ý)'
                      : q.kind === 'short_answer'
                      ? 'Trả lời ngắn'
                      : 'Ghép cặp'}
                  </span>
                  {submitted && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        isCorrect ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" /> Chính xác
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4" /> Chưa chính xác
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto text-[15px] font-semibold leading-[1.65] text-ink">
                  <MathText text={q.question} block />
                </div>

                {/* 1. Single Choice */}
                {q.kind === 'single_choice' && (
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = singleAnswers[q.id] === optIdx;
                      const isRightOpt = optIdx === q.answerIndex;
                      const explanation = q.optionExplanations[optIdx];
                      return (
                        <div key={optIdx} className="space-y-1">
                          <button
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setSingleAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`flex min-h-[46px] w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                              submitted
                                ? isRightOpt
                                  ? 'border-emerald-500 bg-emerald-500/15 text-ink'
                                  : picked
                                  ? 'border-rose-500 bg-rose-500/15 text-ink'
                                  : 'border-line bg-surface opacity-75'
                                : picked
                                ? 'border-accent-600 bg-accent-500/15 text-ink'
                                : 'border-line bg-surface hover:border-line-strong'
                            }`}
                          >
                            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-muted font-mono text-xs font-bold text-ink">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span className="min-w-0 flex-1 overflow-x-auto">
                              <MathText text={opt} />
                            </span>
                          </button>
                          {submitted && explanation && (
                            <p
                              className={`rounded-lg px-3 py-1.5 text-xs leading-relaxed ${
                                isRightOpt
                                  ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                  : 'bg-surface-muted/60 text-ink-muted'
                              }`}
                            >
                              <strong>{isRightOpt ? 'Vì sao đúng: ' : 'Phân tích: '}</strong>
                              <MathText text={explanation} />
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 2. True/False 4-Statement (GDPT 2018 Format) */}
                {q.kind === 'true_false_4' && (
                  <div className="space-y-2.5">
                    {q.statements.map((st, sIdx) => {
                      const val = tfAnswers[q.id]?.[sIdx];
                      const right = submitted && val === st.isTrue;
                      return (
                        <div
                          key={sIdx}
                          className="space-y-2 rounded-xl border border-line bg-surface p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 overflow-x-auto text-sm text-ink">
                              <strong className="mr-1.5 font-mono text-accent-600">{st.label})</strong>
                              <MathText text={st.text} />
                            </div>
                            <div className="flex shrink-0 gap-1.5">
                              {([true, false] as const).map((boolVal) => {
                                const selected = val === boolVal;
                                return (
                                  <button
                                    key={String(boolVal)}
                                    type="button"
                                    disabled={submitted}
                                    onClick={() =>
                                      setTfAnswers((prev) => ({
                                        ...prev,
                                        [q.id]: { ...(prev[q.id] || {}), [sIdx]: boolVal },
                                      }))
                                    }
                                    className={`min-h-[40px] min-w-[60px] rounded-lg border px-3 text-xs font-bold transition-colors ${
                                      selected
                                        ? 'border-accent-600 bg-accent-600 text-white'
                                        : 'border-line bg-surface-muted/40 text-ink-secondary hover:border-line-strong'
                                    }`}
                                  >
                                    {boolVal ? 'Đúng' : 'Sai'}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          {submitted && (
                            <p
                              className={`rounded-lg px-2.5 py-1.5 text-xs ${
                                right
                                  ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                  : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'
                              }`}
                            >
                              <strong>Đáp án: {st.isTrue ? 'Đúng' : 'Sai'}.</strong>{' '}
                              <MathText text={st.explanation} />
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 3. Short Answer */}
                {q.kind === 'short_answer' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        disabled={submitted}
                        value={shortAnswers[q.id] || ''}
                        onChange={(e) =>
                          setShortAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Nhập đáp số của bạn..."
                        className="input min-h-[44px] max-w-xs font-mono text-sm"
                      />
                      {q.unit && (
                        <span className="rounded-lg bg-surface-muted px-2.5 py-1.5 font-mono text-xs font-semibold text-ink-secondary">
                          {q.unit}
                        </span>
                      )}
                    </div>
                    {submitted && (
                      <div className="rounded-xl bg-surface-muted/60 p-3 text-xs text-ink-secondary">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          Đáp án chấp nhận: {q.acceptedAnswers.join(' / ')}
                          {q.unit ? ` ${q.unit}` : ''}
                        </p>
                        <div className="mt-1">
                          <MathText text={q.explanation} />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Matching */}
                {q.kind === 'matching' && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-ink-muted">
                      Chọn 1 mục cột trái rồi bấm mục tương ứng ở cột phải để ghép đôi.
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        {q.pairs.map((p, idx) => {
                          const assigned = matchAnswers[q.id]?.[idx];
                          const isPick = matchPickLeft[q.id] === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={submitted}
                              onClick={() =>
                                setMatchPickLeft((prev) => ({ ...prev, [q.id]: idx }))
                              }
                              className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs ${
                                isPick
                                  ? 'border-accent-600 bg-accent-500/15'
                                  : 'border-line bg-surface'
                              }`}
                            >
                              <span className="font-semibold text-ink">
                                <MathText text={p.left} />
                              </span>
                              {assigned !== undefined && (
                                <span className="rounded-full bg-accent-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                  #{assigned + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="space-y-1.5">
                        {(matchingShuffledRight[q.id] || []).map((r) => (
                          <button
                            key={r.idx}
                            type="button"
                            disabled={submitted}
                            onClick={() => {
                              const leftIdx = matchPickLeft[q.id];
                              if (leftIdx === null || leftIdx === undefined) return;
                              setMatchAnswers((prev) => ({
                                ...prev,
                                [q.id]: { ...(prev[q.id] || {}), [leftIdx]: r.idx },
                              }));
                              setMatchPickLeft((prev) => ({ ...prev, [q.id]: null }));
                            }}
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-xs hover:border-accent-500"
                          >
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-muted">
                              #{r.idx + 1}
                            </span>
                            <span className="text-ink-secondary">
                              <MathText text={r.text} />
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                    {submitted && (
                      <div className="rounded-xl bg-surface-muted/60 p-3 text-xs text-ink-secondary">
                        <MathText text={q.explanation} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Submit / Result Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted/40 p-4">
          {result ? (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold ${
                  result.passed
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                <Award className="h-4 w-4" />
                Kết quả: {result.score_pct}% ({result.status === 'mastered' ? 'Đạt Xuất sắc' : result.passed ? 'Hoàn thành' : 'Chưa đạt 70%'})
              </span>
              {(result.mlc_awarded > 0 || result.xp_awarded > 0) && (
                <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600 dark:text-amber-400">
                  <Coins className="h-3.5 w-3.5" /> +{result.mlc_awarded} MLC · +{result.xp_awarded} XP
                </span>
              )}
              {result.already_rewarded && (
                <span className="text-ink-muted">
                  (Thưởng hoàn thành lần đầu đã được ghi nhận trước đó)
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Hoàn tất các câu hỏi phía trên rồi bấm kiểm tra để xem phân tích chi tiết từng đáp án.
            </p>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmitCheckpoints()}
            className="btn-accent min-h-[44px] px-5 text-xs font-bold"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {submitted ? 'Chấm lại kết quả' : 'Nộp Trạm kiểm tra'}
          </button>
        </div>
      </div>

      {/* PART B: ACTIVE RECALL FLASHCARDS */}
      {flashcards.length > 0 && currentCard && (
        <div className="card space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-ink">
                <Layers className="h-4 w-4 text-accent-600" />
                Thẻ Ghi Nhớ Chủ Động ({cardIdx + 1}/{flashcards.length})
              </h3>
              <p className="text-xs text-ink-muted">
                Nhấn vào thẻ để lật mặt sau kiểm tra trí nhớ công thức & bẫy đề thi.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                Đã nhớ: {rememberedIds.length}
              </span>
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-800 dark:text-amber-300">
                Cần ôn lại: {reviewIds.length}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flex min-h-[170px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-accent-500/40 bg-gradient-to-br from-accent-500/5 to-transparent p-6 text-center transition-all hover:border-accent-500"
          >
            <span className="mb-2 rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              {flipped ? 'Mặt sau · Đáp án & Bản chất' : currentCard.tag || 'Mặt trước · Gợi nhớ'}
            </span>
            <div className="max-w-xl overflow-x-auto text-base font-semibold leading-relaxed text-ink">
              <MathText text={flipped ? currentCard.back : currentCard.front} block />
            </div>
            <span className="mt-3 text-[11px] text-accent-600">
              {flipped ? 'Nhấn để quay lại mặt trước' : 'Nhấn để lật xem giải thích'}
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => markFlashcard('review')}
                className="btn-secondary min-h-[44px] px-4 text-xs font-semibold text-amber-700 dark:text-amber-300 md:min-h-[38px]"
              >
                Cần ôn lại
              </button>
              <button
                type="button"
                onClick={() => markFlashcard('remembered')}
                className="btn-accent min-h-[44px] px-4 text-xs font-semibold md:min-h-[38px]"
              >
                <CheckCircle2 className="h-4 w-4" /> Đã nhớ vững
              </button>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIdx((i) => (i - 1 + flashcards.length) % flashcards.length);
                }}
                className="btn-ghost min-h-[40px] px-3 text-xs"
              >
                Thẻ trước
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIdx((i) => (i + 1) % flashcards.length);
                }}
                className="btn-ghost min-h-[40px] px-3 text-xs"
              >
                Thẻ sau
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
