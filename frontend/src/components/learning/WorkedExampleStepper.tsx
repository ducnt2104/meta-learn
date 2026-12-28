import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import type { WorkedExample } from '@/curriculum/types';

export const WorkedExampleStepper: React.FC<{ example: WorkedExample; index: number }> = ({
  example,
  index,
}) => {
  const [revealedCount, setRevealedCount] = useState(0);
  const [showHintIdx, setShowHintIdx] = useState<number | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  const totalSteps = example.steps.length;
  const allRevealed = revealedCount >= totalSteps;

  const revealNext = () => {
    if (revealedCount < totalSteps) {
      setRevealedCount((c) => c + 1);
      setShowHintIdx(null);
    } else {
      setShowAnswer(true);
    }
  };

  const revealAll = () => {
    setRevealedCount(totalSteps);
    setShowAnswer(true);
    setShowHintIdx(null);
  };

  const reset = () => {
    setRevealedCount(0);
    setShowAnswer(false);
    setShowHintIdx(null);
  };

  return (
    <article className="card space-y-4 border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-accent-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
            Ví dụ {index + 1}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              example.level === 'van_dung'
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {example.level === 'van_dung' ? 'Vận dụng' : 'Cơ bản'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {revealedCount > 0 && (
            <button
              type="button"
              onClick={reset}
              className="btn-ghost min-h-[36px] px-2.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Ẩn lại
            </button>
          )}
          <button
            type="button"
            onClick={allRevealed && showAnswer ? reset : revealAll}
            className="btn-secondary min-h-[36px] px-3 text-xs"
          >
            {allRevealed && showAnswer ? (
              <>
                <EyeOff className="h-3.5 w-3.5" /> Thu gọn
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" /> Xem toàn bộ lời giải
              </>
            )}
          </button>
        </div>
      </div>

      <div>
        <h3 className="text-base font-bold text-ink">
          <MathText text={example.title} />
        </h3>
        <div className="mt-2 overflow-x-auto rounded-xl border border-line bg-surface-muted/40 p-3.5 text-[15px] leading-[1.7] text-ink">
          <MathText text={example.problem} block />
        </div>
      </div>

      {/* Progressive Step List */}
      <div className="space-y-2.5">
        {example.steps.slice(0, revealedCount).map((step, idx) => (
          <div
            key={`${example.id}_step_${idx}`}
            className="rounded-xl border border-accent-500/25 bg-accent-500/5 p-3.5"
          >
            <p className="text-xs font-bold uppercase tracking-wide text-accent-700 dark:text-accent-300">
              Bước {idx + 1}/{totalSteps}: <MathText text={step.title} />
            </p>
            <div className="mt-1.5 overflow-x-auto text-[15px] leading-[1.7] text-ink">
              <MathText text={step.detail} block />
            </div>
          </div>
        ))}

        {/* Optional Hint for Next Unrevealed Step */}
        {!allRevealed && showHintIdx === revealedCount && example.steps[revealedCount] && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <p className="flex flex-wrap items-center gap-1.5 font-bold">
              <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                Gợi ý cho Bước {revealedCount + 1} (<MathText text={example.steps[revealedCount].title} />):
              </span>
            </p>
            <div className="mt-1 overflow-x-auto leading-relaxed">
              <MathText text={example.steps[revealedCount].hint} />
            </div>
          </div>
        )}

        {/* Final Answer Box */}
        {showAnswer && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> Kết luận & Đáp số
            </p>
            <div className="mt-1 overflow-x-auto text-[15px] font-semibold leading-[1.7] text-ink">
              <MathText text={example.finalAnswer} block />
            </div>
          </div>
        )}
      </div>

      {/* Progressive Controls */}
      {!(allRevealed && showAnswer) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={revealNext}
            className="btn-accent min-h-[44px] px-4 text-xs font-semibold md:min-h-[38px]"
          >
            <ChevronRight className="h-4 w-4" />
            {allRevealed
              ? 'Xem Đáp số cuối cùng'
              : `Xem từng bước gợi ý (${revealedCount + 1}/${totalSteps})`}
          </button>

          {!allRevealed && showHintIdx !== revealedCount && (
            <button
              type="button"
              onClick={() => setShowHintIdx(revealedCount)}
              className="btn-secondary min-h-[44px] px-3.5 text-xs md:min-h-[38px]"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
              Gợi ý bước tiếp theo
            </button>
          )}
        </div>
      )}
    </article>
  );
};
