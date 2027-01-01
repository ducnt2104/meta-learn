import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Layers, Pause, Play, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { evalLabExpr, formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { cleanZero, findFunctionRootsAndExtrema, snapWorldX } from '../labMath';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type IntegralMethod = 'left' | 'midpoint' | 'right' | 'trapezoid' | 'simpson';

interface CalcHud {
  x0?: number;
  fx0?: number;
  df1?: number;
  df2?: number;
  left?: number;
  right?: number;
  midpoint?: number;
  trapezoid?: number;
  simpson?: number;
  vxMin?: number;
  vxMax?: number;
  padL?: number;
  padR?: number;
}

const METHOD_LABELS: Record<IntegralMethod, string> = {
  left: 'Riemann Trái',
  midpoint: 'Trung điểm',
  right: 'Riemann Phải',
  trapezoid: 'Hình thang',
  simpson: 'Simpson',
};

function pickParam(params: Record<string, number>, keys: string[], fallback: number): number {
  for (const k of keys) {
    if (k in params && Number.isFinite(params[k])) return params[k];
  }
  const lower = Object.entries(params).map(([k, v]) => [k.toLowerCase(), v] as const);
  for (const k of keys) {
    const f = lower.find(([lk]) => lk === k.toLowerCase());
    if (f && Number.isFinite(f[1])) return f[1];
  }
  return fallback;
}

function defaultCalcExpr(scene: string): string {
  const s = scene.toLowerCase();
  if (s.includes('sin') || s.includes('trig')) return 'a*sin(b*x) + 1.4';
  if (s.includes('exp') || s.includes('growth')) return '0.4*a*exp(0.5*x)';
  if (s.includes('quad') || s.includes('parabola')) return 'a*x^2 + b*x + c';
  if (s.includes('area') || s.includes('riemann') || s.includes('integral')) return '0.25*x^3 - 0.8*x + 2.2';
  return '0.35*x^3 - 1.5*x + 1';
}

export const MathCalculusEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  setParam,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion = 0,
  showAnnotations = true,
  graphicsTier,
}) => {
  const initialMethod = useMemo<IntegralMethod>(() => {
    const s = item.scene.toLowerCase();
    if (s.includes('simpson')) return 'simpson';
    if (s.includes('trap')) return 'trapezoid';
    if (s.includes('left')) return 'left';
    if (s.includes('right')) return 'right';
    return 'midpoint';
  }, [item.scene]);

  const [method, setMethod] = useState<IntegralMethod>(initialMethod);
  const [showDeriv, setShowDeriv] = useState(showAnnotations);
  const [playing, setPlaying] = useState(false);
  const [localX0, setLocalX0] = useState(1.0);
  const [hud, setHud] = useState<CalcHud>({});

  const dragRef = useRef(false);
  const sweepRef = useRef(0);
  const hudRef = useRef<CalcHud>({});

  useEffect(() => { setMethod(initialMethod); }, [item.id, initialMethod]);
  useEffect(() => { setShowDeriv(showAnnotations); }, [showAnnotations]);
  useEffect(() => { if (reduceMotion || shellPlaying === false) setPlaying(false); }, [reduceMotion, shellPlaying]);

  const x0Spec = useMemo(
    () => item.preset_params.find((p) => ['x0', 'x_0', 't0', 'point'].includes(p.key.toLowerCase())),
    [item.preset_params]
  );

  const aBound = pickParam(params, ['a_bound', 'a_lo', 'x_lo', 'x_min', 'lower', 'a_int', 'a'], -2);
  const bBoundRaw = pickParam(params, ['b_bound', 'b_hi', 'b_up', 'b_lim', 'x_hi', 'x_max', 'upper', 'b_int', 'b'], 2.5);
  const bBound = Math.abs(bBoundRaw - aBound) < 0.25 ? aBound + 3 : bBoundRaw;
  const xLoBound = Math.min(aBound, bBound);
  const xHiBound = Math.max(aBound, bBound);
  const subN = Math.round(Math.max(2, Math.min(60, pickParam(params, ['subintervals', 'n_rect', 'n_even', 'n', 'bars', 'steps', 'k'], 12))));
  const x0 = x0Spec && Number.isFinite(params[x0Spec.key]) ? params[x0Spec.key] : localX0;

  const resolvedExpr = useMemo(() => {
    const chartExpr = item.live_formulas_and_charts.chart?.series?.[0]?.expr;
    if (chartExpr?.trim() && Number.isFinite(evalLabExpr(chartExpr, { ...params, x: 0.65 }))) {
      return chartExpr;
    }
    return defaultCalcExpr(item.scene);
  }, [item.live_formulas_and_charts.chart, item.scene, params]);

  const viewPad = Math.max(1.2, (xHiBound - xLoBound) * 0.25);
  const viewMin = xLoBound - viewPad;
  const viewMax = xHiBound + viewPad;

  const curveAnalysis = useMemo(
    () =>
      findFunctionRootsAndExtrema(
        (xVal) => evalLabExpr(resolvedExpr, { a: 1, b: 1, c: 0, d: 0, k: 1, ...params, x: xVal }),
        viewMin,
        viewMax
      ),
    [resolvedExpr, params, viewMin, viewMax]
  );

  const specialXs = useMemo(
    () => [
      ...curveAnalysis.roots,
      ...curveAnalysis.extrema.map((e) => e.x),
      xLoBound,
      xHiBound,
    ],
    [curveAnalysis, xLoBound, xHiBound]
  );

  const renderFrame = (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
    if (frame.isAnimating) sweepRef.current += frame.dt;
    const activeX = playing
      ? xLoBound + (0.5 + 0.5 * Math.sin(sweepRef.current * 0.8)) * (xHiBound - xLoBound)
      : x0;
    const sceneJson = getWasmSync().lab_calculus_frame_json(
      JSON.stringify({
        expr: resolvedExpr,
        params,
        method,
        width: frame.width,
        height: frame.height,
        is_dark: isDark,
        show_deriv: showDeriv,
        a_bound: xLoBound,
        b_bound: xHiBound,
        subintervals: subN,
        x0: activeX,
      })
    );
    const rendered = renderWasmScene2D<CalcHud>(ctx, sceneJson, frame.width, frame.height);
    if (rendered?.hud) hudRef.current = rendered.hud;
  };

  const viewport = useCanvasViewport({
    playing: playing && !reduceMotion,
    defaultWidth: 680,
    defaultHeight: 390,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: renderFrame,
  });

  useEffect(() => {
    viewport.redraw();
    setHud({ ...hudRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedExpr, params, method, showDeriv, isDark, x0, xLoBound, xHiBound, subN]);

  const scrubFromClientX = (clientX: number, target: HTMLCanvasElement, freeDrag = false) => {
    const rect = target.getBoundingClientRect();
    const padL = hudRef.current.padL ?? 38;
    const padR = hudRef.current.padR ?? 16;
    const vxMin = hudRef.current.vxMin ?? viewMin;
    const vxMax = hudRef.current.vxMax ?? viewMax;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)));
    const rawX = vxMin + frac * (vxMax - vxMin);
    const snapped = snapWorldX(rawX, vxMax - vxMin, specialXs, freeDrag);
    const newX = cleanZero(Math.max(vxMin, Math.min(vxMax, snapped)));
    setLocalX0(newX);
    if (x0Spec) {
      const clamped = cleanZero(Math.max(x0Spec.min, Math.min(x0Spec.max, newX)));
      setParam(x0Spec.key, cleanZero(Number(clamped.toFixed(2))));
    }
  };

  const displayX0 = cleanZero(hud.x0 ?? x0);
  const displayFx0 = cleanZero(
    hud.fx0 ?? evalLabExpr(resolvedExpr, { a: 1, b: 1, c: 0, d: 0, k: 1, ...params, x: displayX0 })
  );
  const activeIntegral = cleanZero(hud[method] ?? hud.midpoint ?? 0);
  const simpVal = cleanZero(hud.simpson ?? activeIntegral);

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(Object.keys(METHOD_LABELS) as IntegralMethod[]).map((m) => (
            <button key={m} type="button" onClick={() => setMethod(m)} className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${method === m ? 'bg-sky-600 text-white shadow-sm' : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {METHOD_LABELS[m]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setShowDeriv((v) => !v)} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${showDeriv ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/40' : isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
            <Activity className="h-3.5 w-3.5" /> f&apos;(x)
          </button>
          <button type="button" onClick={() => setPlaying((p) => !p)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Dừng quét' : 'Quét x₀'}
          </button>
          <button type="button" onClick={() => { setPlaying(false); sweepRef.current = 0; setLocalX0(1); viewport.resetClock(); }} className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`} title="Đặt lại">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={viewport.containerRef} className="relative h-[350px] w-full overflow-hidden rounded-xl border border-sky-500/20 sm:h-[400px]">
        <canvas
          ref={viewport.canvasRef}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragRef.current = true; setPlaying(false); scrubFromClientX(e.clientX, e.currentTarget, e.shiftKey); }}
          onPointerMove={(e) => { if (dragRef.current) scrubFromClientX(e.clientX, e.currentTarget, e.shiftKey); }}
          onPointerUp={() => { dragRef.current = false; }}
          onPointerCancel={() => { dragRef.current = false; }}
          className="h-full w-full cursor-ew-resize touch-none"
        />
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200">
          <Layers className="mr-1 inline h-3 w-3 text-sky-400" />
          Kéo ngang để dịch tiếp điểm x₀ (tự hút lưới · giữ Shift: tự do) · n = {subN} phân khoảng
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-lg px-2.5 py-1 font-mono font-semibold ${isDark ? 'bg-slate-900 text-sky-300 ring-1 ring-sky-500/30' : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'}`}>
          x₀ = {formatLabNumber(displayX0, 2)}
        </span>
        <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-indigo-300' : 'bg-indigo-50 text-indigo-700'}`}>
          f(x₀) = {formatLabNumber(displayFx0, 3)}
        </span>
        <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
          Nghiệm: {curveAnalysis.roots.length > 0 ? curveAnalysis.roots.map((r) => formatLabNumber(cleanZero(r), 2)).join(', ') : '—'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Đạo hàm f&apos;(x₀)</div><div className="font-mono font-bold">{formatLabNumber(cleanZero(hud.df1 ?? 0), 4)}</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Đạo hàm cấp 2 f&apos;&apos;(x₀)</div><div className="font-mono font-bold">{formatLabNumber(cleanZero(hud.df2 ?? 0), 4)}</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Tích phân ({METHOD_LABELS[method]})</div><div className="font-mono font-bold">{formatLabNumber(activeIntegral, 4)}</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Simpson / Sai số</div><div className="font-mono font-bold">{formatLabNumber(simpVal, 4)} (±{formatLabNumber(cleanZero(Math.abs(activeIntegral - simpVal)), 4)})</div></div>
      </div>
    </div>
  );
};

export default MathCalculusEngine;
