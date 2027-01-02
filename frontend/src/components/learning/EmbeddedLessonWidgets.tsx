import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { MathText } from '@/components/MathText';
import { LabWorkspaceShell } from '@/components/labs/LabWorkspaceShell';
import { loadLabById } from '@/labs-catalog/manifest';
import type { LabCatalogItem } from '@/labs-catalog/types';
import type { CurriculumLesson, LessonSectionBlock } from '@/curriculum/types';
import {
  InteractiveBlockV2,
  buildFallbackLessonExercises,
  type InteractiveGradeResult,
} from './InteractiveBlockV2';

// =========================================================================
// 1. EMBEDDED 2D/3D INTERACTIVE LAB LOADER
// =========================================================================

export const EmbeddedLessonLab: React.FC<{ labId: string }> = ({ labId }) => {
  const [lab, setLab] = useState<LabCatalogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setFailed(false);
    loadLabById(labId)
      .then((item) => {
        if (!alive) return;
        if (item) {
          setLab(item);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (alive) setFailed(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [labId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface-muted/40 py-10 text-xs text-ink-muted">
        <Loader2 className="h-4 w-4 animate-spin text-accent-600" />
        Đang tải mô phỏng tương tác 2D/3D...
      </div>
    );
  }

  if (failed || !lab) {
    return null;
  }

  return (
    <div className="min-w-0 max-w-full space-y-2 overflow-hidden rounded-2xl border border-accent-500/30 bg-surface p-3 sm:p-4">
      <div className="flex items-center gap-2 text-xs font-bold text-accent-700 dark:text-accent-300">
        <FlaskConical className="h-4 w-4 shrink-0" />
        <span>Mô phỏng thực hành trực tiếp ngay trong bài học</span>
      </div>
      <LabWorkspaceShell item={lab} isOfflineSaved={false} embedded />
    </div>
  );
};

// =========================================================================
// 2. SAFE MATH EXPRESSION EVALUATOR FOR FUNCTION PLOTTER WIDGET
// =========================================================================

function evaluateMathExpr(rawExpr: string, x: number, a: number, b: number, c: number): number {
  const cleaned = rawExpr
    .replace(/\s+/g, '')
    .replace(/y=/gi, '')
    .replace(/\^/g, '**')
    .replace(/(\d)([xabc(])/gi, '$1*$2')
    .replace(/([xabc)])(\d)/gi, '$1*$2')
    .replace(/([xabc)])([xabc(])/gi, '$1*$2')
    .replace(/\bsin\(/gi, 'Math.sin(')
    .replace(/\bcos\(/gi, 'Math.cos(')
    .replace(/\btan\(/gi, 'Math.tan(')
    .replace(/\babs\(/gi, 'Math.abs(')
    .replace(/\bsqrt\(/gi, 'Math.sqrt(')
    .replace(/\blog\(/gi, 'Math.log(')
    .replace(/\bexp\(/gi, 'Math.exp(')
    .replace(/\bpi\b/gi, 'Math.PI');

  if (!/^[0-9xabc+\-*/().,MathsincoabsqrtlgexpPI\s]+$/.test(cleaned)) {
    return NaN;
  }
  try {
    const fn = new Function('x', 'a', 'b', 'c', `return (${cleaned});`) as (
      x: number,
      a: number,
      b: number,
      c: number
    ) => number;
    const val = fn(x, a, b, c);
    return typeof val === 'number' && Number.isFinite(val) ? val : NaN;
  } catch {
    return NaN;
  }
}

const FunctionPlotterWidget: React.FC<{
  title: string;
  defaultExpr: string;
  note: string;
}> = ({ title, defaultExpr, note }) => {
  const [expr, setExpr] = useState(defaultExpr);
  const [a, setA] = useState(1);
  const [b, setB] = useState(0);
  const [c, setC] = useState(0);

  const pathData = useMemo(() => {
    const pts: string[] = [];
    const w = 420;
    const h = 220;
    const xMin = -6;
    const xMax = 6;
    const yMin = -6;
    const yMax = 6;
    let penDown = false;
    for (let i = 0; i <= 180; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / 180;
      const y = evaluateMathExpr(expr, x, a, b, c);
      if (!Number.isFinite(y) || Math.abs(y) > 40) {
        penDown = false;
        continue;
      }
      const px = ((x - xMin) / (xMax - xMin)) * w;
      const py = h - ((y - yMin) / (yMax - yMin)) * h;
      pts.push(`${penDown ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`);
      penDown = true;
    }
    return pts.join(' ');
  }, [expr, a, b, c]);

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold text-ink">{title}</h4>
        <input
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          className="input h-9 w-full max-w-[240px] font-mono text-xs"
          aria-label="Biểu thức hàm số"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface p-2">
        <svg viewBox="0 0 420 220" className="h-52 w-full touch-none" role="img" aria-label={title}>
          {/* Grid */}
          {Array.from({ length: 13 }).map((_, idx) => {
            const x = (idx / 12) * 420;
            const y = (idx / 12) * 220;
            return (
              <g key={idx}>
                <line x1={x} y1={0} x2={x} y2={220} stroke="currentColor" className="text-line/60" strokeWidth={idx === 6 ? 1.5 : 0.6} />
                <line x1={0} y1={y} x2={420} y2={y} stroke="currentColor" className="text-line/60" strokeWidth={idx === 6 ? 1.5 : 0.6} />
              </g>
            );
          })}
          {pathData && (
            <path d={pathData} fill="none" stroke="#4f46e5" strokeWidth={2.5} strokeLinecap="round" />
          )}
        </svg>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {[
          { label: 'Tham số a', val: a, set: setA },
          { label: 'Tham số b', val: b, set: setB },
          { label: 'Tham số c', val: c, set: setC },
        ].map((ctrl) => (
          <label key={ctrl.label} className="space-y-1 rounded-xl border border-line bg-surface p-2">
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-ink-muted">{ctrl.label}</span>
              <strong className="text-ink">{ctrl.val.toFixed(1)}</strong>
            </div>
            <input
              type="range"
              min={-4}
              max={4}
              step={0.5}
              value={ctrl.val}
              onChange={(e) => ctrl.set(Number(e.target.value))}
              className="w-full accent-accent-600"
            />
          </label>
        ))}
      </div>
      <p className="text-[11px] text-ink-muted">
        <MathText text={note} />
      </p>
    </div>
  );
};

// =========================================================================
// 3. CHEMICAL EQUATION BALANCER WIDGET
// =========================================================================

const ChemBalancerWidget: React.FC<{
  title: string;
  reactants: string[];
  products: string[];
  solution: number[];
  explanation: string;
}> = ({ title, reactants, products, solution, explanation }) => {
  const totalSlots = reactants.length + products.length;
  const [coeffs, setCoeffs] = useState<number[]>(() => Array(totalSlots).fill(1));
  const [checked, setChecked] = useState(false);

  const isExactOrMultiple = useMemo(() => {
    if (coeffs.length !== solution.length || solution.length === 0) return false;
    const ratio = coeffs[0] / (solution[0] || 1);
    if (ratio <= 0 || !Number.isInteger(ratio)) return false;
    return solution.every((s, idx) => coeffs[idx] === s * ratio);
  }, [coeffs, solution]);

  const updateCoeff = (idx: number, delta: number) => {
    setChecked(false);
    setCoeffs((prev) =>
      prev.map((v, i) => (i === idx ? Math.max(1, Math.min(20, v + delta)) : v))
    );
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold text-ink">{title}</h4>
        <button
          type="button"
          onClick={() => {
            setCoeffs(Array(totalSlots).fill(1));
            setChecked(false);
          }}
          className="btn-ghost min-h-[34px] px-2 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-surface p-4">
        {reactants.map((formula, idx) => (
          <React.Fragment key={`r_${idx}`}>
            {idx > 0 && <span className="font-bold text-ink-muted">+</span>}
            <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-muted/40 px-2 py-1.5">
              <button
                type="button"
                onClick={() => updateCoeff(idx, -1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface font-bold text-ink hover:bg-surface-muted"
                aria-label="Giảm hệ số"
              >
                −
              </button>
              <span className="w-6 text-center font-mono text-sm font-extrabold text-accent-600">
                {coeffs[idx]}
              </span>
              <button
                type="button"
                onClick={() => updateCoeff(idx, 1)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface font-bold text-ink hover:bg-surface-muted"
                aria-label="Tăng hệ số"
              >
                +
              </button>
              <span className="ml-1 text-sm font-bold text-ink">
                <MathText text={formula} />
              </span>
            </div>
          </React.Fragment>
        ))}

        <span className="px-1 text-base font-extrabold text-accent-600">→</span>

        {products.map((formula, pIdx) => {
          const idx = reactants.length + pIdx;
          return (
            <React.Fragment key={`p_${pIdx}`}>
              {pIdx > 0 && <span className="font-bold text-ink-muted">+</span>}
              <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-muted/40 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => updateCoeff(idx, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface font-bold text-ink hover:bg-surface-muted"
                  aria-label="Giảm hệ số"
                >
                  −
                </button>
                <span className="w-6 text-center font-mono text-sm font-extrabold text-accent-600">
                  {coeffs[idx]}
                </span>
                <button
                  type="button"
                  onClick={() => updateCoeff(idx, 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface font-bold text-ink hover:bg-surface-muted"
                  aria-label="Tăng hệ số"
                >
                  +
                </button>
                <span className="ml-1 text-sm font-bold text-ink">
                  <MathText text={formula} />
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setChecked(true)}
          className="btn-accent min-h-[44px] px-4 text-xs font-semibold md:min-h-[36px]"
        >
          Kiểm tra cân bằng phương trình
        </button>
        <button
          type="button"
          onClick={() => {
            setCoeffs([...solution]);
            setChecked(true);
          }}
          className="btn-secondary min-h-[44px] px-3 text-xs md:min-h-[36px]"
        >
          Xem hệ số tối giản
        </button>
      </div>

      {checked && (
        <div
          className={`rounded-xl border p-3 ${
            isExactOrMultiple
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
          }`}
        >
          <p className="flex items-center gap-1.5 font-bold">
            {isExactOrMultiple ? (
              <>
                <CheckCircle2 className="h-4 w-4" /> Phương trình đã cân bằng chính xác!
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4" /> Số nguyên tử hai vế chưa bằng nhau, hãy điều chỉnh lại hệ số nhé!
              </>
            )}
          </p>
          <div className="mt-1 leading-relaxed">
            <MathText text={explanation} />
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 4. ALGORITHM STEP TRACER WIDGET
// =========================================================================

interface TraceFrame {
  arr: number[];
  highlight: number[];
  message: string;
}

function buildAlgoFrames(
  algorithm: 'binary_search' | 'bubble_sort' | 'bfs' | 'dp_fib',
  initialData: number[],
  target?: number
): TraceFrame[] {
  const frames: TraceFrame[] = [];
  if (algorithm === 'binary_search') {
    const sorted = [...initialData].sort((a, b) => a - b);
    const tgt = target ?? sorted[Math.floor(sorted.length * 0.7)] ?? 0;
    let lo = 0;
    let hi = sorted.length - 1;
    frames.push({
      arr: sorted,
      highlight: [lo, hi],
      message: `Khởi tạo đoạn tìm kiếm [${lo}..${hi}] cho giá trị mục tiêu ${tgt}.`,
    });
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (sorted[mid] === tgt) {
        frames.push({
          arr: sorted,
          highlight: [mid],
          message: `Kiểm tra phần tử giữa mid = ${mid} (giá trị ${sorted[mid]}) → Tìm thấy mục tiêu ${tgt}!`,
        });
        break;
      }
      if (sorted[mid] < tgt) {
        frames.push({
          arr: sorted,
          highlight: [mid],
          message: `a[${mid}] = ${sorted[mid]} < ${tgt} → Loại nửa trái, dịch left = ${mid + 1}.`,
        });
        lo = mid + 1;
      } else {
        frames.push({
          arr: sorted,
          highlight: [mid],
          message: `a[${mid}] = ${sorted[mid]} > ${tgt} → Loại nửa phải, dịch right = ${mid - 1}.`,
        });
        hi = mid - 1;
      }
    }
    return frames;
  }

  if (algorithm === 'bubble_sort') {
    const arr = [...initialData];
    frames.push({ arr: [...arr], highlight: [], message: 'Mảng ban đầu trước khi sắp xếp nổi bọt.' });
    for (let i = 0; i < arr.length - 1; i += 1) {
      for (let j = 0; j < arr.length - i - 1; j += 1) {
        if (arr[j] > arr[j + 1]) {
          [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
          frames.push({
            arr: [...arr],
            highlight: [j, j + 1],
            message: `Hoán đổi vị trí ${j} và ${j + 1} vì phần tử trước lớn hơn phần tử sau.`,
          });
        }
        if (frames.length >= 16) break;
      }
      if (frames.length >= 16) break;
    }
    frames.push({ arr: [...arr], highlight: [], message: 'Hoàn tất sắp xếp theo thứ tự tăng dần.' });
    return frames;
  }

  if (algorithm === 'dp_fib') {
    const n = Math.max(4, Math.min(10, initialData[0] || 7));
    const dp = [0, 1];
    frames.push({ arr: [...dp], highlight: [0, 1], message: 'Khởi tạo bài toán cơ sở F(0) = 0, F(1) = 1.' });
    for (let i = 2; i <= n; i += 1) {
      dp.push(dp[i - 1] + dp[i - 2]);
      frames.push({
        arr: [...dp],
        highlight: [i - 2, i - 1, i],
        message: `Tính F(${i}) = F(${i - 1}) + F(${i - 2}) = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}.`,
      });
    }
    return frames;
  }

  // BFS visit order over linear/level nodes
  const nodes = initialData.length > 0 ? initialData : [1, 2, 3, 4, 5, 6];
  nodes.forEach((node, idx) => {
    frames.push({
      arr: nodes,
      highlight: Array.from({ length: idx + 1 }, (_, k) => k),
      message: `Hàng đợi BFS duyệt đỉnh ${node} (bước ${idx + 1}/${nodes.length}), đưa các đỉnh kề chưa thăm vào cuối hàng đợi.`,
    });
  });
  return frames;
}

const AlgoTracerWidget: React.FC<{
  title: string;
  algorithm: 'binary_search' | 'bubble_sort' | 'bfs' | 'dp_fib';
  initialData: number[];
  target?: number;
}> = ({ title, algorithm, initialData, target }) => {
  const frames = useMemo(
    () => buildAlgoFrames(algorithm, initialData, target),
    [algorithm, initialData, target]
  );
  const [stepIdx, setStepIdx] = useState(0);
  const current = frames[Math.min(stepIdx, frames.length - 1)] || {
    arr: initialData,
    highlight: [],
    message: '',
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold text-ink">{title}</h4>
        <span className="font-mono text-[11px] text-ink-muted">
          Bước {stepIdx + 1} / {frames.length}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-surface p-4">
        {current.arr.map((val, idx) => {
          const active = current.highlight.includes(idx);
          return (
            <div
              key={idx}
              className={`flex min-w-[44px] flex-col items-center rounded-xl border px-2.5 py-2 transition-all ${
                active
                  ? 'scale-105 border-accent-600 bg-accent-600 text-white shadow-sm'
                  : 'border-line bg-surface-muted/50 text-ink'
              }`}
            >
              <span className="font-mono text-sm font-extrabold">{val}</span>
              <span className={`font-mono text-[9px] ${active ? 'text-white/80' : 'text-ink-muted'}`}>
                [{idx}]
              </span>
            </div>
          );
        })}
      </div>

      <p className="rounded-xl border border-accent-500/25 bg-accent-500/5 px-3 py-2 text-xs font-medium text-ink">
        {current.message}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={stepIdx <= 0}
          onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
          className="btn-secondary min-h-[40px] px-3 text-xs"
        >
          Bước trước
        </button>
        <button
          type="button"
          disabled={stepIdx >= frames.length - 1}
          onClick={() => setStepIdx((s) => Math.min(frames.length - 1, s + 1))}
          className="btn-accent min-h-[40px] px-3.5 text-xs"
        >
          <Play className="h-3.5 w-3.5" /> Bước tiếp theo
        </button>
        <button
          type="button"
          onClick={() => setStepIdx(0)}
          className="btn-ghost min-h-[40px] px-2.5 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Chạy lại
        </button>
      </div>
    </div>
  );
};

// =========================================================================
// 5. CONCEPT MATCHER, SEQUENCE ORDER & CLOZE FILL WIDGETS
// =========================================================================

const ConceptMatcherWidget: React.FC<{
  title: string;
  pairs: Array<{ left: string; right: string }>;
}> = ({ title, pairs }) => {
  const shuffledRight = useMemo(() => {
    const arr = pairs.map((p, idx) => ({ idx, text: p.right }));
    // Deterministic rotate so right column is not trivially aligned
    return arr.length > 1 ? [...arr.slice(1), arr[0]] : arr;
  }, [pairs]);

  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);

  const handleRightPick = (rightOrigIdx: number) => {
    if (selectedLeft === null) return;
    setMatched((prev) => ({ ...prev, [selectedLeft]: rightOrigIdx }));
    setSelectedLeft(null);
    setChecked(false);
  };

  const correctCount = pairs.filter((_, idx) => matched[idx] === idx).length;

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold text-ink">{title}</h4>
        <button
          type="button"
          onClick={() => {
            setMatched({});
            setSelectedLeft(null);
            setChecked(false);
          }}
          className="btn-ghost min-h-[34px] px-2 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Làm lại
        </button>
      </div>
      <p className="text-[11px] text-ink-muted">
        Chọn 1 thẻ ở cột trái rồi nhấn thẻ tương ứng ở cột phải để ghép cặp.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          {pairs.map((p, idx) => {
            const isSelected = selectedLeft === idx;
            const assigned = matched[idx];
            const isCorrect = checked && assigned === idx;
            const isWrong = checked && assigned !== undefined && assigned !== idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedLeft(idx)}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                  isCorrect
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : isWrong
                    ? 'border-rose-500 bg-rose-500/10'
                    : isSelected
                    ? 'border-accent-600 bg-accent-500/15 ring-1 ring-accent-500'
                    : 'border-line bg-surface hover:border-line-strong'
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

        <div className="space-y-2">
          {shuffledRight.map((r) => (
            <button
              key={r.idx}
              type="button"
              onClick={() => handleRightPick(r.idx)}
              className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                selectedLeft !== null
                  ? 'border-accent-400/60 bg-surface hover:border-accent-600 hover:bg-accent-500/10'
                  : 'border-line bg-surface'
              }`}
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setChecked(true)}
          className="btn-accent min-h-[40px] px-4 text-xs"
        >
          Kiểm tra ghép cặp
        </button>
        {checked && (
          <span
            className={`font-bold ${
              correctCount === pairs.length ? 'text-emerald-600' : 'text-amber-600'
            }`}
          >
            Đúng {correctCount}/{pairs.length} cặp
          </span>
        )}
      </div>
    </div>
  );
};

const SequenceOrderWidget: React.FC<{
  title: string;
  prompt: string;
  correctOrder: string[];
}> = ({ title, prompt, correctOrder }) => {
  const [items, setItems] = useState<string[]>(() =>
    correctOrder.length > 1 ? [...correctOrder.slice(1), correctOrder[0]] : [...correctOrder]
  );
  const [checked, setChecked] = useState(false);

  const move = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= items.length) return;
    setChecked(false);
    setItems((prev) => {
      const copy = [...prev];
      [copy[idx], copy[next]] = [copy[next], copy[idx]];
      return copy;
    });
  };

  const isCorrect = items.every((val, idx) => val === correctOrder[idx]);

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs">
      <h4 className="font-bold text-ink">{title}</h4>
      <p className="text-ink-secondary">
        <MathText text={prompt} />
      </p>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div
            key={`${item}_${idx}`}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
              checked
                ? item === correctOrder[idx]
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-rose-500 bg-rose-500/10'
                : 'border-line bg-surface'
            }`}
          >
            <span className="flex items-center gap-2 font-medium text-ink">
              <span className="font-mono text-[11px] font-bold text-accent-600">{idx + 1}.</span>
              <MathText text={item} />
            </span>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => move(idx, -1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-muted text-ink disabled:opacity-40"
                aria-label="Di chuyển lên"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === items.length - 1}
                onClick={() => move(idx, 1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-muted text-ink disabled:opacity-40"
                aria-label="Di chuyển xuống"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setChecked(true)}
          className="btn-accent min-h-[40px] px-4 text-xs"
        >
          Kiểm tra thứ tự
        </button>
        {checked && (
          <span className={`font-bold ${isCorrect ? 'text-emerald-600' : 'text-rose-600'}`}>
            {isCorrect ? 'Chính xác tuyệt đối!' : 'Một vài bước chưa đúng thứ tự — hãy sắp xếp lại.'}
          </span>
        )}
      </div>
    </div>
  );
};

const ClozeFillWidget: React.FC<{
  title: string;
  template: string;
  blanks: Array<{ id: string; answer: string; hint: string }>;
}> = ({ title, template, blanks }) => {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);

  const isBlankRight = (b: { id: string; answer: string }) => {
    const val = (inputs[b.id] || '').trim().toLowerCase();
    return val === b.answer.trim().toLowerCase();
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-muted/30 p-4 text-xs">
      <h4 className="flex items-center gap-1.5 font-bold text-ink">
        <Sparkles className="h-3.5 w-3.5 text-accent-600" />
        {title}
      </h4>
      <div className="rounded-xl border border-line bg-surface p-3.5 text-sm leading-relaxed text-ink">
        <MathText text={template} />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {blanks.map((b, idx) => {
          const ok = checked && isBlankRight(b);
          const bad = checked && !isBlankRight(b);
          return (
            <div key={b.id} className="space-y-1">
              <label className="block text-[11px] font-semibold text-ink-secondary">
                Chỗ trống #{idx + 1} · Gợi ý: {b.hint}
              </label>
              <input
                value={inputs[b.id] || ''}
                onChange={(e) => {
                  setChecked(false);
                  setInputs((prev) => ({ ...prev, [b.id]: e.target.value }));
                }}
                placeholder="Nhập đáp án..."
                className={`input min-h-[40px] text-xs ${
                  ok ? 'border-emerald-500' : bad ? 'border-rose-500' : ''
                }`}
              />
              {bad && (
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Đáp án chuẩn: {b.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setChecked(true)}
        className="btn-accent min-h-[40px] px-4 text-xs"
      >
        Kiểm tra điền khuyết
      </button>
    </div>
  );
};

// =========================================================================
// 6. UNIFIED WIDGET DISPATCHER
// =========================================================================

export const EmbeddedLessonWidget: React.FC<{
  widget: NonNullable<LessonSectionBlock['embeddedWidget']>;
}> = ({ widget }) => {
  switch (widget.kind) {
    case 'function_plotter':
      return (
        <FunctionPlotterWidget
          title={widget.title}
          defaultExpr={widget.defaultExpr}
          note={widget.note}
        />
      );
    case 'chem_balancer':
      return (
        <ChemBalancerWidget
          title={widget.title}
          reactants={widget.reactants}
          products={widget.products}
          solution={widget.solution}
          explanation={widget.explanation}
        />
      );
    case 'algo_tracer':
      return (
        <AlgoTracerWidget
          title={widget.title}
          algorithm={widget.algorithm}
          initialData={widget.initialData}
          target={widget.target}
        />
      );
    case 'concept_matcher':
      return <ConceptMatcherWidget title={widget.title} pairs={widget.pairs} />;
    case 'sequence_order':
      return (
        <SequenceOrderWidget
          title={widget.title}
          prompt={widget.prompt}
          correctOrder={widget.correctOrder}
        />
      );
    case 'cloze_fill':
      return (
        <ClozeFillWidget
          title={widget.title}
          template={widget.template}
          blanks={widget.blanks}
        />
      );
    default:
      return null;
  }
};

// =========================================================================
// 7. EMBEDDED INTERACTIVE BLOCK V2 DECK FOR EVERY GDPT 2018 LESSON
// =========================================================================

export const EmbeddedLessonInteractiveExercises: React.FC<{
  lesson: CurriculumLesson;
}> = ({ lesson }) => {
  const exercises = useMemo(() => buildFallbackLessonExercises(lesson), [lesson]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [passedMap, setPassedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveIdx(0);
    setPassedMap({});
  }, [lesson.id]);

  if (exercises.length === 0) return null;

  const activeSpec = exercises[activeIdx] || exercises[0];
  const completedCount = exercises.filter((ex) => passedMap[ex.id]).length;

  const handleGraded = (exId: string, result: InteractiveGradeResult) => {
    if (result.passed) {
      setPassedMap((prev) => ({ ...prev, [exId]: true }));
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-accent-500/30 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-700 dark:text-accent-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            Thực hành tương tác ngay trong bài học
          </span>
          <p className="text-xs text-ink-muted">
            Chạm kéo thả phân loại kiến thức và tương tác hình khối / quy trình để nhớ sâu ngay lập tức.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {completedCount}/{exercises.length} đạt
        </span>
      </div>

      {/* Exercise Switcher Tabs */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {exercises.map((ex, idx) => {
          const isCurrent = idx === activeIdx;
          const isPassed = Boolean(passedMap[ex.id]);
          const shortType =
            ex.kind === 'drag_match_buckets'
              ? 'Kéo thả phân loại'
              : ex.kind === 'geometry_graph_sandbox'
              ? 'Tương tác hình & đồ thị'
              : 'Lắp ghép & sắp xếp';
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition-colors ${
                isCurrent
                  ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                  : isPassed
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-line bg-surface-muted/50 text-ink-secondary hover:border-accent-500 hover:text-ink'
              }`}
            >
              <span className="truncate">
                Bài {idx + 1}: {shortType}
              </span>
              {isPassed && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            </button>
          );
        })}
      </div>

      <InteractiveBlockV2
        key={activeSpec.id}
        spec={activeSpec}
        subjectLabel={lesson.subjectLabel}
        topicLabel={lesson.title}
        onGraded={(res) => handleGraded(activeSpec.id, res)}
      />
    </div>
  );
};

export { InteractiveBlockV2 as EmbeddedInteractiveBlockV2 };
