import React, { useMemo, useState } from 'react';
import {
  Award,
  BookmarkPlus,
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
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useToast } from '@/contexts/ToastContext';
import { saveManualMistake } from '@/lib/api';
import {
  completeCurriculumLesson,
  type CompleteCurriculumLessonResponse,
  type CurriculumLessonProgressRecord,
} from '@/lib/apiV7Learning';
import type { ActiveRecallCard, CheckpointQuestion } from '@/curriculum/types';

export interface ShuffledSingleChoice {
  options: string[];
  optionExplanations: string[];
  answerIndex: number;
  /** Maps displayed option index -> original option index */
  displayToOriginal: number[];
}

export interface LessonCheckpointMistake {
  key: string;
  lessonId: string;
  lessonTitle: string;
  subjectLabel: string;
  grade: number;
  checkpointId: string;
  kind: CheckpointQuestion['kind'];
  question: string;
  correctSummary: string;
  explanation: string;
  recordedAt: string;
}

const LESSON_MISTAKES_STORAGE_KEY = 'metalearn_lesson_mistakes_v1';

function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically shuffle `single_choice` options & aligned `optionExplanations`
 * using a stable seed from `lessonId + checkpoint.id` to eliminate option-A position bias.
 */
export function shuffleSingleChoiceDeterministic(
  lessonId: string,
  checkpoint: Extract<CheckpointQuestion, { kind: 'single_choice' }>
): ShuffledSingleChoice {
  const count = checkpoint.options.length;
  const indices = Array.from({ length: count }, (_, idx) => idx);
  if (count > 1) {
    const rng = createSeededRng(hashSeed(`${lessonId}::${checkpoint.id}`));
    for (let i = count - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
  }

  const options = indices.map((origIdx) => checkpoint.options[origIdx]);
  const optionExplanations = indices.map(
    (origIdx) => checkpoint.optionExplanations[origIdx] ?? ''
  );
  const mappedAnswer = indices.indexOf(checkpoint.answerIndex);

  return {
    options,
    optionExplanations,
    answerIndex: mappedAnswer >= 0 ? mappedAnswer : 0,
    displayToOriginal: indices,
  };
}

function shuffleMatchingRightDeterministic(
  lessonId: string,
  checkpoint: Extract<CheckpointQuestion, { kind: 'matching' }>
): Array<{ idx: number; text: string }> {
  const arr = checkpoint.pairs.map((p, idx) => ({ idx, text: p.right }));
  if (arr.length <= 1) return arr;

  const rng = createSeededRng(hashSeed(`${lessonId}::${checkpoint.id}::matching`));
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }

  // Ensure matching column is never presented in identical unshuffled order
  if (arr.every((item, i) => item.idx === i)) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

export function getSavedLessonMistakes(lessonId?: string): LessonCheckpointMistake[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LESSON_MISTAKES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter(
      (x): x is LessonCheckpointMistake =>
        Boolean(x && typeof x === 'object' && typeof (x as LessonCheckpointMistake).lessonId === 'string')
    );
    return lessonId ? items.filter((item) => item.lessonId === lessonId) : items;
  } catch {
    return [];
  }
}

export function saveLessonCheckpointMistakes(
  lessonId: string,
  mistakesForLesson: LessonCheckpointMistake[]
): LessonCheckpointMistake[] {
  if (typeof window === 'undefined') return mistakesForLesson;
  try {
    const existing = getSavedLessonMistakes().filter((item) => item.lessonId !== lessonId);
    const next = [...mistakesForLesson, ...existing].slice(0, 120);
    window.localStorage.setItem(LESSON_MISTAKES_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return mistakesForLesson;
  }
}

export function removeSavedLessonMistake(lessonId: string, checkpointId: string): LessonCheckpointMistake[] {
  if (typeof window === 'undefined') return [];
  try {
    const next = getSavedLessonMistakes().filter(
      (item) => !(item.lessonId === lessonId && item.checkpointId === checkpointId)
    );
    window.localStorage.setItem(LESSON_MISTAKES_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

function normalizeShortAnswer(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ');
}

function evaluateCheckpointQuestion(
  q: CheckpointQuestion,
  shuffledSingle: ShuffledSingleChoice | undefined,
  singleAns: number | undefined,
  tfAns: Record<number, boolean> | undefined,
  shortAns: string | undefined,
  matchAns: Record<number, number> | undefined
): boolean {
  if (q.kind === 'single_choice') {
    const expectedIdx = shuffledSingle ? shuffledSingle.answerIndex : q.answerIndex;
    return singleAns === expectedIdx;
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

function summarizeCheckpointCorrection(
  q: CheckpointQuestion,
  shuffledSingle: ShuffledSingleChoice | undefined
): { correctSummary: string; explanation: string } {
  if (q.kind === 'single_choice') {
    const opts = shuffledSingle ? shuffledSingle.options : q.options;
    const exps = shuffledSingle ? shuffledSingle.optionExplanations : q.optionExplanations;
    const ansIdx = shuffledSingle ? shuffledSingle.answerIndex : q.answerIndex;
    return {
      correctSummary: opts[ansIdx] || '',
      explanation: exps[ansIdx] || '',
    };
  }
  if (q.kind === 'true_false_4') {
    return {
      correctSummary: q.statements
        .map((st) => `${st.label}) ${st.isTrue ? 'Đúng' : 'Sai'}`)
        .join(' · '),
      explanation: q.statements.map((st) => `${st.label}) ${st.explanation}`).join(' '),
    };
  }
  if (q.kind === 'short_answer') {
    return {
      correctSummary: `${q.acceptedAnswers.join(' / ')}${q.unit ? ` ${q.unit}` : ''}`,
      explanation: q.explanation,
    };
  }
  return {
    correctSummary: q.pairs.map((p) => `${p.left} → ${p.right}`).join('; '),
    explanation: q.explanation,
  };
}

interface InteractiveCheckpointDeckProps {
  lessonId: string;
  lessonTitle?: string;
  subjectLabel?: string;
  grade?: number;
  checkpoints: CheckpointQuestion[];
  flashcards: ActiveRecallCard[];
  onProgressUpdated?: (rec: CurriculumLessonProgressRecord) => void;
  onMistakesUpdated?: (mistakes: LessonCheckpointMistake[]) => void;
}

export const InteractiveCheckpointDeck: React.FC<InteractiveCheckpointDeckProps> = ({
  lessonId,
  lessonTitle = '',
  subjectLabel = 'Tự học',
  grade = 10,
  checkpoints,
  flashcards,
  onProgressUpdated,
  onMistakesUpdated,
}) => {
  const { isAuthenticated } = useAuth();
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
  const [savingMistakeId, setSavingMistakeId] = useState<string | null>(null);
  const [savedToCloudIds, setSavedToCloudIds] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<CompleteCurriculumLessonResponse | null>(null);

  // Active Recall Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [rememberedIds, setRememberedIds] = useState<string[]>([]);
  const [reviewIds, setReviewIds] = useState<string[]>([]);

  // Deterministically shuffle single_choice options & aligned explanations per lessonId + checkpoint.id
  const shuffledSingleMap = useMemo(() => {
    const map: Record<string, ShuffledSingleChoice> = {};
    for (const q of checkpoints) {
      if (q.kind === 'single_choice') {
        map[q.id] = shuffleSingleChoiceDeterministic(lessonId, q);
      }
    }
    return map;
  }, [lessonId, checkpoints]);

  const matchingShuffledRight = useMemo(() => {
    const map: Record<string, Array<{ idx: number; text: string }>> = {};
    for (const q of checkpoints) {
      if (q.kind === 'matching') {
        map[q.id] = shuffleMatchingRightDeterministic(lessonId, q);
      }
    }
    return map;
  }, [lessonId, checkpoints]);

  const handleSubmitCheckpoints = async () => {
    const total = Math.max(1, checkpoints.length);
    let correct = 0;
    const missedItems: LessonCheckpointMistake[] = [];

    for (const q of checkpoints) {
      const ok = evaluateCheckpointQuestion(
        q,
        shuffledSingleMap[q.id],
        singleAnswers[q.id],
        tfAnswers[q.id],
        shortAnswers[q.id],
        matchAnswers[q.id]
      );
      if (ok) {
        correct += 1;
      } else {
        const summary = summarizeCheckpointCorrection(q, shuffledSingleMap[q.id]);
        missedItems.push({
          key: `${lessonId}::${q.id}`,
          lessonId,
          lessonTitle: lessonTitle || lessonId,
          subjectLabel,
          grade,
          checkpointId: q.id,
          kind: q.kind,
          question: q.question,
          correctSummary: summary.correctSummary,
          explanation: summary.explanation,
          recordedAt: new Date().toISOString(),
        });
      }
    }

    saveLessonCheckpointMistakes(lessonId, missedItems);
    onMistakesUpdated?.(missedItems);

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

  const handleSyncSingleMistakeToNotebook = async (q: CheckpointQuestion) => {
    if (!isAuthenticated) {
      toast.info('Câu sai đã được lưu trong mục Ôn lỗi sai của bài học. Đăng nhập để đồng bộ lên Sổ tay chung.');
      return;
    }
    setSavingMistakeId(q.id);
    try {
      const summary = summarizeCheckpointCorrection(q, shuffledSingleMap[q.id]);
      await saveManualMistake({
        subject: subjectLabel,
        topic: lessonTitle || 'Bài học Góc Học Tập',
        topic_tag: `Lớp ${grade}`,
        question_content: q.question,
        correct_answer_display: summary.correctSummary,
        explanation_snapshot: summary.explanation,
      });
      setSavedToCloudIds((prev) => ({ ...prev, [q.id]: true }));
      toast.success('Đã lưu câu này vào Sổ tay Lỗi sai để nhắc ôn định kỳ!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể lưu vào Sổ tay Lỗi sai lúc này.');
    } finally {
      setSavingMistakeId(null);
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
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
              <span>Trạm Kiểm Tra Nhanh ({checkpoints.length} câu)</span>
            </h2>
            <p className="text-xs text-ink-muted">
              Đạt từ <strong>70% trở lên</strong> để hoàn thành bài học và nhận thưởng lần đầu (+45 MLC · +60 XP). Các câu làm nhầm sẽ tự động hiện trong mục Ôn lỗi sai.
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
            const shuffledSingle = q.kind === 'single_choice' ? shuffledSingleMap[q.id] : undefined;
            const isCorrect =
              submitted &&
              evaluateCheckpointQuestion(
                q,
                shuffledSingle,
                singleAnswers[q.id],
                tfAnswers[q.id],
                shortAnswers[q.id],
                matchAnswers[q.id]
              );

            return (
              <div
                key={q.id}
                className={`card min-w-0 space-y-3 p-4 sm:p-5 ${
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
                    <div className="flex flex-wrap items-center gap-2">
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
                      {!isCorrect && (
                        <button
                          type="button"
                          disabled={savingMistakeId === q.id || savedToCloudIds[q.id]}
                          onClick={() => void handleSyncSingleMistakeToNotebook(q)}
                          className="btn-secondary min-h-[32px] px-2.5 text-[11px]"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5 text-accent-600" />
                          {savedToCloudIds[q.id]
                            ? 'Đã lưu Sổ tay'
                            : savingMistakeId === q.id
                            ? 'Đang lưu...'
                            : 'Lưu Sổ tay lỗi sai'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto text-[15px] font-semibold leading-[1.65] text-ink">
                  <MathText text={q.question} block />
                </div>

                {/* 1. Single Choice (Deterministically Shuffled) */}
                {q.kind === 'single_choice' && shuffledSingle && (
                  <div className="space-y-2">
                    {shuffledSingle.options.map((opt, optIdx) => {
                      const picked = singleAnswers[q.id] === optIdx;
                      const isRightOpt = optIdx === shuffledSingle.answerIndex;
                      const explanation = shuffledSingle.optionExplanations[optIdx];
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
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="min-w-0 space-y-1.5">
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
                              <span className="min-w-0 flex-1 font-semibold text-ink">
                                <MathText text={p.left} />
                              </span>
                              {assigned !== undefined && (
                                <span className="shrink-0 rounded-full bg-accent-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                  #{assigned + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="min-w-0 space-y-1.5">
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
                            <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-muted">
                              #{r.idx + 1}
                            </span>
                            <span className="min-w-0 flex-1 text-ink-secondary">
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
                Kết quả: {result.score_pct}% (
                {result.status === 'mastered'
                  ? 'Đạt Xuất sắc'
                  : result.passed
                  ? 'Hoàn thành'
                  : 'Chưa đạt 70%'}
                )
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
            <div className="flex flex-wrap gap-2">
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
