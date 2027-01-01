import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Sliders } from 'lucide-react';
import type { InteractiveGraphSpec } from '@/types/v2';
import { formatLabNumber } from '@/labs-catalog/expr';
import {
  centralDiffDerivative,
  cleanZero,
  findFunctionRootsAndExtrema,
  snapWorldX,
} from '@/components/labs/labMath';

interface InteractiveGraphBlockProps {
  spec: InteractiveGraphSpec;
  className?: string;
}

/**
 * Safe expression evaluator for mathematical functions f(x, params...)
 * WITHOUT using arbitrary eval or window access.
 * Handles unary minus before exponentiation (e.g. `-x^2` -> `-(x**2)`).
 */
export function compileMathFn(
  expr: string,
  paramNames: string[]
): ((x: number, params: Record<string, number>) => number) | null {
  const cleaned = expr
    .trim()
    .replace(/\^/g, '**')
    .replace(/(\d)(x)/gi, '$1*$2')
    .replace(/\bpi\b/gi, 'Math.PI')
    .replace(/\be\b/gi, 'Math.E')
    .replace(/\b(sin|cos|tan|abs|sqrt|log|exp|floor|ceil|pow|min|max)\s*\(/gi, 'Math.$1(')
    .replace(
      /(^|[(,+\-*/[\s])-\s*((?:Math\.[a-zA-Z]+\([^()]*\)|[a-zA-Z_]\w*|\d+(?:\.\d+)?|\([^()]+\))\s*\*\*\s*(?:[+-]?\s*(?:[a-zA-Z_]\w*|\d+(?:\.\d+)?|\([^()]+\))))/g,
      '$1-($2)'
    );

  // Strict allowlist: digits, operators, x, param names, Math.* functions, whitespace, parens, comma, dot
  const stripped = cleaned.replace(/Math\.(PI|E|sin|cos|tan|abs|sqrt|log|exp|floor|ceil|pow|min|max)/g, '');
  let check = stripped;
  for (const name of [...paramNames, 'x']) {
    if (/^[a-zA-Z]\w*$/.test(name)) {
      check = check.replace(new RegExp(`\\b${name}\\b`, 'g'), '');
    }
  }
  if (!/^[0-9+\-*/().,\s]*$/.test(check)) {
    return null;
  }

  try {
    const args = ['x', ...paramNames];
    // eslint-disable-next-line no-new-func
    const fn = new Function(...args, `try { const v = (${cleaned}); return Number.isFinite(v) ? v : NaN; } catch { return NaN; }`);
    return (x, params) => fn(x, ...paramNames.map((n) => params[n] ?? 0)) as number;
  } catch {
    return null;
  }
}

interface JxgPointLike {
  X: () => number;
  setPositionDirectly?: (method: number, coords: [number, number]) => void;
  setAttribute?: (attrs: Record<string, unknown>) => void;
  on?: (ev: string, handler: () => void) => void;
}

/**
 * Lazy-loaded JSXGraph interactive function plotter with real-time parameter sliders,
 * magnetic grid snap probe x₀, tangent-root detection, and clean `-0.00 -> 0` readouts.
 */
export function InteractiveGraphBlock({ spec, className = '' }: InteractiveGraphBlockProps) {
  const rawId = useId();
  const boxId = `jxg_${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const boardRef = useRef<unknown>(null);
  const coordsByUserRef = useRef<number>(1);
  const probePointRef = useRef<JxgPointLike | null>(null);
  const rootPointsRef = useRef<JxgPointLike[]>([]);
  const paramsRef = useRef<Record<string, number>>({});
  const shiftKeyRef = useRef(false);

  const [xMin, xMax] = spec.x_range?.length === 2 ? spec.x_range : [-6, 6];
  const [yMin, yMax] = spec.y_range?.length === 2 ? spec.y_range : [-6, 6];
  const xSpan = Math.max(1e-3, xMax - xMin);

  const defaultProbeX = useMemo(() => {
    if (xMin <= 0 && xMax >= 0) return 0;
    return cleanZero(Number((0.5 * (xMin + xMax)).toFixed(1)));
  }, [xMin, xMax]);

  const [paramValues, setParamValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const p of spec.parameters || []) init[p.name] = cleanZero(p.initial);
    return init;
  });
  const [probeX, setProbeX] = useState<number>(defaultProbeX);
  const [error, setError] = useState<string | null>(null);

  const probeXRef = useRef<number>(probeX);
  paramsRef.current = paramValues;
  probeXRef.current = probeX;

  const compiledFn = useMemo(
    () =>
      compileMathFn(
        spec.expression,
        (spec.parameters || []).map((p) => p.name)
      ),
    [spec.expression, spec.parameters]
  );

  const analysis = useMemo(() => {
    if (!compiledFn) {
      return { roots: [] as number[], extrema: [] as Array<{ kind: 'max' | 'min'; x: number; y: number }> };
    }
    return findFunctionRootsAndExtrema((x) => compiledFn(x, paramValues), xMin, xMax);
  }, [compiledFn, paramValues, xMin, xMax]);

  const specialXsRef = useRef<number[]>([]);
  specialXsRef.current = useMemo(
    () => [...analysis.roots, ...analysis.extrema.map((e) => e.x)],
    [analysis]
  );

  const probeY = useMemo(() => {
    if (!compiledFn) return Number.NaN;
    const raw = compiledFn(probeX, paramValues);
    return Number.isFinite(raw) ? cleanZero(raw) : Number.NaN;
  }, [compiledFn, probeX, paramValues]);

  const probeSlope = useMemo(() => {
    if (!compiledFn) return 0;
    return centralDiffDerivative((x) => compiledFn(x, paramValues), probeX, 1e-6);
  }, [compiledFn, probeX, paramValues]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Shift') shiftKeyRef.current = true;
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.key === 'Shift') shiftKeyRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const JXG = (await import('jsxgraph')).default ?? (await import('jsxgraph'));
        if (disposed) return;

        if (!compiledFn) {
          setError('Biểu thức đồ thị không hợp lệ hoặc chứa ký tự không được hỗ trợ.');
          return;
        }
        coordsByUserRef.current = JXG.COORDS_BY_USER ?? 1;

        const board = JXG.JSXGraph.initBoard(boxId, {
          boundingbox: [xMin, yMax, xMax, yMin],
          axis: true,
          showCopyright: false,
          showNavigation: true,
          pan: { enabled: true },
          zoom: { wheel: true, needShift: false },
          grid: true,
        });
        boardRef.current = board;

        board.create(
          'functiongraph',
          [(x: number) => compiledFn(x, paramsRef.current), xMin - 2, xMax + 2],
          { strokeColor: '#4f46e5', strokeWidth: 2.5 }
        );

        // Tangent line segment around probe x0
        board.create(
          'functiongraph',
          [
            (x: number) => {
              const x0 = probeXRef.current;
              const y0 = compiledFn(x0, paramsRef.current);
              if (!Number.isFinite(y0)) return Number.NaN;
              const slope = centralDiffDerivative((t) => compiledFn(t, paramsRef.current), x0, 1e-6);
              return y0 + slope * (x - x0);
            },
            () => probeXRef.current - xSpan * 0.18,
            () => probeXRef.current + xSpan * 0.18,
          ],
          { strokeColor: '#f43f5e', strokeWidth: 1.8, dash: 2, highlight: false }
        );

        // Pool of up to 12 root markers (including even-multiplicity tangent roots)
        const pool: JxgPointLike[] = [];
        for (let i = 0; i < 12; i++) {
          const rp = board.create('point', [0, 0], {
            name: '',
            fixed: true,
            visible: false,
            size: 3.5,
            fillColor: '#10b981',
            strokeColor: '#ffffff',
            strokeWidth: 1.5,
            showInfobox: false,
          }) as unknown as JxgPointLike;
          pool.push(rp);
        }
        rootPointsRef.current = pool;

        for (const pt of spec.points || []) {
          board.create('point', [cleanZero(pt.x), cleanZero(pt.y)], {
            name: pt.label,
            fixed: true,
            size: 3,
            color: '#e11d48',
          });
        }

        // Interactive draggable probe M(x0; y0) with magnetic snapping
        const initY = compiledFn(probeXRef.current, paramsRef.current);
        const probePt = board.create(
          'point',
          [probeXRef.current, Number.isFinite(initY) ? cleanZero(initY) : 0],
          {
            name: () => {
              const cx = cleanZero(probeXRef.current);
              const rawY = compiledFn(cx, paramsRef.current);
              const cy = Number.isFinite(rawY) ? formatLabNumber(cleanZero(rawY), 2) : '—';
              return `M(${formatLabNumber(cx, 2)}; ${cy})`;
            },
            size: 4.5,
            fillColor: '#f43f5e',
            strokeColor: '#ffffff',
            strokeWidth: 2,
            showInfobox: false,
            label: {
              offset: [10, 12],
              fontSize: 11,
              cssStyle: 'font-family: ui-monospace, monospace; font-weight: 700; color: #be123c;',
            },
          }
        ) as unknown as JxgPointLike;
        probePointRef.current = probePt;

        probePt.on?.('drag', () => {
          const rawX = probePt.X();
          const snapped = snapWorldX(rawX, xSpan, specialXsRef.current, shiftKeyRef.current);
          const clamped = cleanZero(Math.max(xMin, Math.min(xMax, snapped)));
          const ny = compiledFn(clamped, paramsRef.current);
          probeXRef.current = clamped;
          if (Number.isFinite(ny)) {
            probePt.setPositionDirectly?.(coordsByUserRef.current, [clamped, cleanZero(ny)]);
          }
          setProbeX(clamped);
        });

        setError(null);
      } catch {
        if (!disposed) setError('Không thể khởi tạo thư viện đồ thị tương tác JSXGraph.');
      }
    })();

    return () => {
      disposed = true;
      const b = boardRef.current as { freeBoard?: () => void } | null;
      if (b) {
        import('jsxgraph')
          .then((mod) => {
            const JXG = mod.default ?? mod;
            JXG.JSXGraph.freeBoard(b as never);
          })
          .catch(() => {});
      }
      boardRef.current = null;
      probePointRef.current = null;
      rootPointsRef.current = [];
    };
  }, [boxId, compiledFn, spec.points, xMax, xMin, xSpan, yMax, yMin]);

  useEffect(() => {
    const b = boardRef.current as { update?: () => void } | null;
    if (!b?.update) return;

    if (probePointRef.current && compiledFn) {
      const cy = compiledFn(probeX, paramValues);
      if (Number.isFinite(cy)) {
        probePointRef.current.setPositionDirectly?.(coordsByUserRef.current, [
          cleanZero(probeX),
          cleanZero(cy),
        ]);
      }
    }

    const roots = analysis.roots;
    rootPointsRef.current.forEach((rp, idx) => {
      if (idx < roots.length) {
        rp.setPositionDirectly?.(coordsByUserRef.current, [cleanZero(roots[idx]), 0]);
        rp.setAttribute?.({ visible: true });
      } else {
        rp.setAttribute?.({ visible: false });
      }
    });

    b.update();
  }, [analysis.roots, compiledFn, paramValues, probeX]);

  return (
    <div
      className={`rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950 ${className}`}
      onPointerDownCapture={(e) => {
        shiftKeyRef.current = e.shiftKey;
      }}
      onPointerMoveCapture={(e) => {
        shiftKeyRef.current = e.shiftKey;
      }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
          {spec.title || `Đồ thị tương tác: y = ${spec.expression}`}
        </span>
        <span className="font-mono text-[11px] text-accent-600 dark:text-accent-400">
          y = {spec.expression}
        </span>
      </div>

      {error ? (
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          {error}
        </p>
      ) : (
        <div
          id={boxId}
          className="mx-auto h-64 w-full rounded-lg border border-zinc-100 bg-white dark:border-zinc-800"
        />
      )}

      {!error && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg bg-sky-50 px-2.5 py-1 font-mono font-semibold text-sky-700 ring-1 ring-sky-200 dark:bg-slate-900 dark:text-sky-300 dark:ring-sky-500/30">
            x₀ = {formatLabNumber(cleanZero(probeX), 2)}
          </span>
          <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-indigo-700 dark:bg-slate-900 dark:text-indigo-300">
            f(x₀) = {Number.isFinite(probeY) ? formatLabNumber(cleanZero(probeY), 3) : '—'}
          </span>
          <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-mono text-amber-700 dark:bg-slate-900 dark:text-amber-300">
            f&apos;(x₀) = {formatLabNumber(cleanZero(probeSlope), 3)}
          </span>
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-emerald-700 dark:bg-slate-900 dark:text-emerald-300">
            Nghiệm: {analysis.roots.length > 0 ? analysis.roots.map((r) => formatLabNumber(cleanZero(r), 2)).join(', ') : '—'}
          </span>
          {analysis.extrema.length > 0 && (
            <span className="rounded-lg bg-rose-50 px-2.5 py-1 font-mono text-rose-700 dark:bg-slate-900 dark:text-rose-300">
              Cực trị:{' '}
              {analysis.extrema
                .slice(0, 2)
                .map((e) => `${e.kind === 'min' ? 'CT' : 'CĐ'}(${formatLabNumber(cleanZero(e.x), 2)}; ${formatLabNumber(cleanZero(e.y), 2)})`)
                .join(', ')}
            </span>
          )}
        </div>
      )}

      {!error && (
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-xs">
            <Sliders className="h-3.5 w-3.5 shrink-0 text-rose-500" />
            <span className="w-20 font-mono font-semibold">
              x₀ = {formatLabNumber(cleanZero(probeX), 2)}
            </span>
            <input
              type="range"
              min={xMin}
              max={xMax}
              step={0.1}
              value={cleanZero(probeX)}
              onChange={(e) => {
                const raw = Number(e.target.value);
                const snapped = snapWorldX(raw, xSpan, specialXsRef.current, shiftKeyRef.current);
                setProbeX(cleanZero(Math.max(xMin, Math.min(xMax, snapped))));
              }}
              className="flex-1 accent-rose-500"
            />
          </label>
          {(spec.parameters || []).map((p) => {
            const val = cleanZero(paramValues[p.name] ?? p.initial);
            return (
              <label key={p.name} className="flex items-center gap-2 text-xs">
                <Sliders className="h-3.5 w-3.5 shrink-0 text-accent-600 dark:text-accent-400" />
                <span className="w-20 font-mono font-semibold">
                  {p.name} = {formatLabNumber(val, 2)}
                </span>
                <input
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={val}
                  onChange={(e) =>
                    setParamValues((prev) => ({
                      ...prev,
                      [p.name]: cleanZero(Number(e.target.value)),
                    }))
                  }
                  className="flex-1 accent-accent-600"
                />
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default InteractiveGraphBlock;
