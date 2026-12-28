import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Loader2,
  Send,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import { MarkdownRichBlock } from '@/components/MarkdownRichBlock';
import {
  streamExplainWrongAnswer,
  type ExplainWrongAnswerRequestV6,
} from '@/lib/apiV6ExamAi';

interface FollowUpTurn {
  id: string;
  question: string;
  answer: string;
  streaming: boolean;
  truncated?: boolean;
}

const QUICK_FOLLOWUP_CHIPS = [
  'Giải thích đơn giản hơn giúp mình',
  'Cho mình 1 ví dụ tương tự',
  'Mẹo làm nhanh câu dạng này',
];

export interface AiWrongExplainStreamPanelProps {
  requestPayload: ExplainWrongAnswerRequestV6;
  examCode?: string;
  guestToken?: string | null;
  buttonLabel?: string;
  compact?: boolean;
}

export function AiWrongExplainStreamPanel({
  requestPayload,
  examCode,
  guestToken,
  buttonLabel = 'AI Giải thích câu sai',
  compact = false,
}: AiWrongExplainStreamPanelProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [cachedHit, setCachedHit] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState('');

  const [followUps, setFollowUps] = useState<FollowUpTurn[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpStreaming, setFollowUpStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stopActiveStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setFollowUpStreaming(false);
    setFollowUps((prev) => prev.map((t) => (t.streaming ? { ...t, streaming: false } : t)));
  };

  const runPrimaryExplain = async (isContinuation = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setOpen(true);
    setError('');
    setStreaming(true);
    if (!isContinuation) {
      setText('');
      setCachedHit(false);
      setTruncated(false);
    }

    const baseText = isContinuation ? text : '';
    try {
      const meta = await streamExplainWrongAnswer(
        isContinuation
          ? {
              ...requestPayload,
              continue_from_truncated: true,
              existing_text: baseText,
            }
          : requestPayload,
        {
          onMeta: (m) => {
            if (m.cached) setCachedHit(true);
          },
          onDelta: (_delta, acc) => {
            setText(baseText ? `${baseText}${acc}` : acc);
          },
        },
        {
          signal: controller.signal,
          examCode,
          guestToken,
        }
      );
      if (meta.cached) setCachedHit(true);
      setTruncated(Boolean(meta.truncated));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(
        err instanceof Error
          ? err.message
          : 'Trợ giảng AI tạm bận, bạn vui lòng thử lại sau giây lát.'
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  };

  const handleTogglePrimary = () => {
    if (streaming) {
      stopActiveStream();
      return;
    }
    if (!text) {
      void runPrimaryExplain(false);
      return;
    }
    setOpen((v) => !v);
  };

  const handleSendFollowUp = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || followUpStreaming || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const turnId = `fu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setFollowUpInput('');
    setFollowUpStreaming(true);
    setFollowUps((prev) => [...prev, { id: turnId, question: q, answer: '', streaming: true }]);

    try {
      const meta = await streamExplainWrongAnswer(
        {
          ...requestPayload,
          follow_up: q,
          existing_text: text,
        },
        {
          onDelta: (_delta, acc) => {
            setFollowUps((prev) =>
              prev.map((t) => (t.id === turnId ? { ...t, answer: acc } : t))
            );
          },
        },
        {
          signal: controller.signal,
          examCode,
          guestToken,
        }
      );
      setFollowUps((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, streaming: false, truncated: Boolean(meta.truncated) } : t
        )
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const errMsg =
        err instanceof Error ? err.message : 'Không thể gửi câu hỏi lúc này, vui lòng thử lại.';
      setFollowUps((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, answer: errMsg, streaming: false } : t
        )
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setFollowUpStreaming(false);
    }
  };

  return (
    <div className="mt-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleTogglePrimary}
          className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          } ${
            streaming
              ? 'border-rose-500/50 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
              : 'border-accent-500/40 bg-accent-500/10 text-accent-700 hover:bg-accent-500/20 dark:text-accent-300'
          }`}
        >
          {streaming ? (
            <>
              <Square className="h-3 w-3 fill-current" />
              Dừng giải thích
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              {text ? (open ? 'Thu gọn giải thích AI' : 'Mở lại giải thích AI') : buttonLabel}
              {text &&
                (open ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                ))}
            </>
          )}
        </button>

        {streaming && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent-600 dark:text-accent-400">
            <Loader2 className="h-3 w-3 animate-spin" />
            Trợ giảng AI đang phân tích từng bước...
          </span>
        )}
      </div>

      {open && (
        <div className="mt-2.5 space-y-3 rounded-xl border border-accent-300/70 bg-accent-50/55 p-3.5 text-xs dark:border-accent-800/80 dark:bg-accent-950/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-accent-700 dark:text-accent-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Phân tích chi tiết từ Trợ giảng AI</span>
              {cachedHit && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Zap className="h-2.5 w-2.5" /> Tức thì
                </span>
              )}
              {streaming && (
                <span className="ml-1 inline-block h-2 w-2 animate-pulse rounded-full bg-accent-500" />
              )}
            </div>

            {(streaming || followUpStreaming) && (
              <button
                type="button"
                onClick={stopActiveStream}
                className="inline-flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
              >
                <Square className="h-2.5 w-2.5 fill-current" /> Dừng
              </button>
            )}
          </div>

          {error ? (
            <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 p-2.5 text-rose-700 dark:text-rose-300">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void runPrimaryExplain(false)}
                className="mt-1.5 font-semibold underline hover:no-underline"
              >
                Thử giải thích lại
              </button>
            </div>
          ) : text ? (
            <div className="reading-prose text-xs leading-relaxed text-ink">
              <MarkdownRichBlock markdown={text} />
            </div>
          ) : (
            <div className="flex items-center gap-2 py-2 text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-600" />
              Đang tổng hợp phân tích câu hỏi...
            </div>
          )}

          {/* Continue button if model hit max output length */}
          {truncated && !streaming && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-500/10 px-3 py-2">
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">
                Lời giải vẫn còn phần tiếp theo đầy đủ hơn.
              </span>
              <button
                type="button"
                onClick={() => void runPrimaryExplain(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-600"
              >
                Xem phần tiếp theo <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Follow-up Q&A turns */}
          {followUps.length > 0 && (
            <div className="space-y-2.5 border-t border-accent-300/40 pt-2.5 dark:border-accent-800/50">
              {followUps.map((turn) => (
                <div key={turn.id} className="space-y-1.5">
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-xl bg-accent-600 px-3 py-1.5 text-xs font-medium text-white">
                      {turn.question}
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface/90 p-3 text-xs text-ink">
                    {turn.answer ? (
                      <MarkdownRichBlock markdown={turn.answer} />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <Loader2 className="h-3 w-3 animate-spin" /> Trợ giảng đang trả lời...
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Follow-up Composer */}
          {text && !streaming && (
            <div className="space-y-2 border-t border-accent-300/40 pt-2.5 dark:border-accent-800/50">
              {followUps.length === 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_FOLLOWUP_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={followUpStreaming}
                      onClick={() => void handleSendFollowUp(chip)}
                      className="rounded-full border border-accent-400/40 bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent-500 hover:text-accent-600"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendFollowUp(followUpInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={followUpInput}
                  onChange={(e) => setFollowUpInput(e.target.value)}
                  disabled={followUpStreaming}
                  placeholder="Hỏi thêm trợ giảng AI về bước chưa hiểu..."
                  className="input min-h-[34px] flex-1 bg-surface py-1 text-xs"
                />
                <button
                  type="submit"
                  disabled={!followUpInput.trim() || followUpStreaming}
                  className="btn-accent min-h-[34px] shrink-0 px-3 py-1 text-xs"
                  aria-label="Gửi câu hỏi thêm"
                >
                  {followUpStreaming ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Hỏi
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
