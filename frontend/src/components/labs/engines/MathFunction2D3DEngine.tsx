import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Eye, Grid, Hand, Pause, Play, RotateCcw, TrendingUp } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { evalLabExpr, formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { cleanZero, safeDiv, snapWorldX } from '../labMath';
import { analyzeQuadratic, quadraticCoeffsFromVertex } from '../pureMathPhysicsEngine';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

interface MathFnHud {
  viewMode?: string;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  padL?: number;
  padR?: number;
  padT?: number;
  padB?: number;
  x0?: number;
  y0?: number | null;
  slope?: number;
  roots?: number[];
  extrema?: Array<{ kind: string; x: number; y: number }>;
  vertexScreen?: [number, number] | null;
  zMin?: number;
  zMax?: number;
  grid?: string;
}

function defaultExpr2D(scene: string): string {
  const s = scene.toLowerCase();
  if (s.includes('parabola') || s.includes('quad') || s.includes('bac_hai')) return 'a*x^2 + b*x + c';
  if (s.includes('trig') || s.includes('sin') || s.includes('wave') || s.includes('luong_giac')) return 'a*sin(b*x + c) + d';
  if (s.includes('cos')) return 'a*cos(b*x + c) + d';
  if (s.includes('exp') || s.includes('mu')) return 'a*exp(b*x) + c';
  if (s.includes('log') || s.includes('ln')) return 'a*ln(max(0.05, x - b)) + c';
  if (s.includes('rational') || s.includes('phan_thuc') || s.includes('tiem_can')) return '(a*x + b)/(c*x + d)';
  if (s.includes('abs') || s.includes('tuyet_doi')) return 'a*abs(x - b) + c';
  if (s.includes('biquad') || s.includes('trung_phuong')) return 'a*x^4 + b*x^2 + c';
  return 'a*x^3 + b*x^2 + c*x + d';
}

function defaultExpr3D(scene: string): string {
  const s = scene.toLowerCase();
  if (s.includes('saddle') || s.includes('yen_ngua')) return '0.25*(a*x^2 - b*y^2)';
  if (s.includes('paraboloid') || s.includes('elliptic')) return '0.18*(a*x^2 + b*y^2) - 1.2';
  if (s.includes('gaussian') || s.includes('bell')) return '2.2*a*exp(-0.22*(x^2 + y^2))';
  return 'a*sin(sqrt(x^2 + y^2) * max(0.3, abs(k))) * cos(0.35*b*x) + 0.25*c';
}

export const MathFunction2D3DEngine: React.FC<LabEngineProps> = ({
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
  onEngineEvent,
}) => {
  const initial3D = useMemo(() => {
    const s = item.scene.toLowerCase();
    return s.includes('3d') || s.includes('surface') || s.includes('saddle') || s.includes('paraboloid');
  }, [item.scene]);

  const [viewMode, setViewMode] = useState<'2d' | '3d'>(initial3D ? '3d' : '2d');
  const [showDerivative, setShowDerivative] = useState(showAnnotations);
  const [xrayMode, setXrayMode] = useState(true);
  const [hasDraggedOnce, setHasDraggedOnce] = useState(false);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const playing = (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;
  const [zoom, setZoom] = useState(1);
  const [localX0, setLocalX0] = useState(1);
  const [orbit, setOrbit] = useState({ yaw: 0.72, pitch: 0.56 });
  const [hud, setHud] = useState<MathFnHud>({});

  const draggingRef = useRef<{ active: boolean; target: 'probe' | 'vertex' | 'orbit'; lastX: number; lastY: number }>({
    active: false,
    target: 'probe',
    lastX: 0,
    lastY: 0,
  });
  const phaseRef = useRef(0);
  const hudRef = useRef<MathFnHud>({});

  const isQuadraticVertexDraggable = useMemo(() => {
    const keys = new Set(item.preset_params.map((p) => p.key));
    const hint = `${item.scene} ${item.id}`.toLowerCase();
    return (
      keys.has('a') &&
      keys.has('b') &&
      keys.has('c') &&
      (hint.includes('parabol') || hint.includes('quad') || hint.includes('tam-thuc') || hint.includes('bac-hai'))
    );
  }, [item.preset_params, item.scene, item.id]);

  const quadInfo = useMemo(
    () => (isQuadraticVertexDraggable ? analyzeQuadratic(params.a ?? 1, params.b ?? 0, params.c ?? 0) : null),
    [isQuadraticVertexDraggable, params.a, params.b, params.c]
  );

  useEffect(() => { setViewMode(initial3D ? '3d' : '2d'); }, [item.id, initial3D]);
  useEffect(() => { setShowDerivative(showAnnotations); }, [showAnnotations]);
  useEffect(() => { if (reduceMotion) setLocalPlaying(false); }, [reduceMotion]);

  const x0ParamKey = useMemo(
    () => item.preset_params.find((p) => ['x0', 'x_0', 't0', 'point'].includes(p.key.toLowerCase()))?.key ?? null,
    [item.preset_params]
  );
  const activeX0 = x0ParamKey && Number.isFinite(params[x0ParamKey]) ? params[x0ParamKey] : localX0;

  const resolvedExpr2D = useMemo(() => {
    const seriesExpr = item.live_formulas_and_charts.chart?.series?.[0]?.expr;
    if (seriesExpr?.trim() && Number.isFinite(evalLabExpr(seriesExpr, { ...params, x: 0.73 }))) {
      return seriesExpr;
    }
    return defaultExpr2D(item.scene);
  }, [item.live_formulas_and_charts.chart, item.scene, params]);

  const domain2D = useMemo(() => {
    const chart = item.live_formulas_and_charts.chart;
    let xMin = -6;
    let xMax = 6;
    if (chart?.x_min !== undefined) {
      const v = evalLabExpr(chart.x_min, params);
      if (Number.isFinite(v)) xMin = v;
    }
    if (chart?.x_max !== undefined) {
      const v = evalLabExpr(chart.x_max, params);
      if (Number.isFinite(v)) xMax = v;
    }
    if (xMax - xMin < 1e-3) { xMin = -6; xMax = 6; }
    const mid = 0.5 * (xMin + xMax);
    const half = (0.5 * (xMax - xMin)) / zoom;
    return { xMin: mid - half, xMax: mid + half };
  }, [item.live_formulas_and_charts.chart, params, zoom]);

  const drawFrame = (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
    if (frame.isAnimating) phaseRef.current += frame.dt;
    const sceneJson = getWasmSync().lab_math_fn_2d3d_frame_json(
      JSON.stringify({
        view_mode: viewMode,
        expr: resolvedExpr2D,
        expr_3d: defaultExpr3D(item.scene),
        params,
        width: frame.width,
        height: frame.height,
        x_min: domain2D.xMin,
        x_max: domain2D.xMax,
        x0: activeX0,
        show_derivative: showDerivative,
        xray_mode: xrayMode,
        is_dark: isDark,
        is_quadratic_draggable: isQuadraticVertexDraggable,
        yaw: orbit.yaw + (viewMode === '3d' && playing ? phaseRef.current * 0.35 : 0),
        pitch: orbit.pitch,
        phase: phaseRef.current,
      })
    );
    const rendered = renderWasmScene2D<MathFnHud>(ctx, sceneJson, frame.width, frame.height);
    if (rendered?.hud) {
      hudRef.current = rendered.hud;
    }
  };

  const viewport = useCanvasViewport({
    playing,
    defaultWidth: 680,
    defaultHeight: 400,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: drawFrame,
  });

  useEffect(() => {
    viewport.redraw();
    setHud({ ...hudRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, isDark, domain2D, resolvedExpr2D, params, showDerivative, xrayMode, activeX0, orbit, isQuadraticVertexDraggable]);

  const mapPointerToWorld2D = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const padL = hudRef.current.padL ?? 42;
    const padR = hudRef.current.padR ?? 18;
    const padT = hudRef.current.padT ?? 18;
    const padB = hudRef.current.padB ?? 30;
    const yMin = hudRef.current.yMin ?? -5;
    const yMax = hudRef.current.yMax ?? 5;
    const fracX = Math.max(0, Math.min(1, safeDiv(e.clientX - rect.left - padL, rect.width - padL - padR, 0.5)));
    const fracY = Math.max(0, Math.min(1, safeDiv(e.clientY - rect.top - padT, rect.height - padT - padB, 0.5)));
    return {
      wx: domain2D.xMin + fracX * (domain2D.xMax - domain2D.xMin),
      wy: yMax - fracY * (yMax - yMin),
      px: e.clientX - rect.left,
      py: e.clientY - rect.top,
    };
  };

  const getSpecialXs = (): number[] => {
    const out: number[] = [];
    if (hudRef.current.roots) {
      for (const r of hudRef.current.roots) {
        if (Number.isFinite(r)) out.push(r);
      }
    }
    if (hudRef.current.extrema) {
      for (const ex of hudRef.current.extrema) {
        if (Number.isFinite(ex.x)) out.push(ex.x);
      }
    }
    return out;
  };

  const applyProbeDrag = (rawX: number, freeDrag: boolean) => {
    const spanX = domain2D.xMax - domain2D.xMin;
    const snapped = snapWorldX(rawX, spanX, getSpecialXs(), freeDrag);
    const clamped = cleanZero(Math.max(domain2D.xMin, Math.min(domain2D.xMax, snapped)));
    setLocalX0(clamped);
    if (x0ParamKey) {
      const spec = item.preset_params.find((p) => p.key === x0ParamKey);
      const bounded = spec ? Math.max(spec.min, Math.min(spec.max, clamped)) : clamped;
      setParam(x0ParamKey, cleanZero(Number(bounded.toFixed(2))));
    }
  };

  const applyVertexDrag = (wx: number, wy: number, freeDrag = false) => {
    const spanX = domain2D.xMax - domain2D.xMin;
    const yMin = hudRef.current.yMin ?? -5;
    const yMax = hudRef.current.yMax ?? 5;
    const spanY = Math.max(1e-3, yMax - yMin);
    const sx = snapWorldX(wx, spanX, [0], freeDrag);
    const sy = snapWorldX(wy, spanY, [0], freeDrag);
    const aVal = Math.abs(params.a ?? 1) < 0.2 ? 1 : (params.a ?? 1);
    const { b, c } = quadraticCoeffsFromVertex(aVal, sx, sy);
    setParam('b', cleanZero(Number(b.toFixed(2))));
    setParam('c', cleanZero(Number(c.toFixed(2))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setHasDraggedOnce(true);
    if (viewMode === '3d') {
      draggingRef.current = { active: true, target: 'orbit', lastX: e.clientX, lastY: e.clientY };
      return;
    }
    const { wx, wy, px, py } = mapPointerToWorld2D(e);
    const vs = hudRef.current.vertexScreen;
    const target: 'probe' | 'vertex' =
      quadInfo?.valid && vs && Math.hypot(px - vs[0], py - vs[1]) <= 28 ? 'vertex' : 'probe';
    draggingRef.current = { active: true, target, lastX: e.clientX, lastY: e.clientY };
    if (target === 'vertex') applyVertexDrag(wx, wy, e.shiftKey);
    else applyProbeDrag(wx, e.shiftKey);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.lastX;
    const dy = e.clientY - draggingRef.current.lastY;
    draggingRef.current.lastX = e.clientX;
    draggingRef.current.lastY = e.clientY;
    if (viewMode === '3d') {
      setOrbit((prev) => ({ yaw: prev.yaw + dx * 0.01, pitch: Math.max(-1.25, Math.min(1.25, prev.pitch + dy * 0.01)) }));
    } else if (draggingRef.current.target === 'vertex') {
      const { wx, wy } = mapPointerToWorld2D(e);
      applyVertexDrag(wx, wy, e.shiftKey);
    } else {
      const { wx } = mapPointerToWorld2D(e);
      applyProbeDrag(wx, e.shiftKey);
    }
  };

  const roots = hud.roots ?? [];
  const extremaCount = hud.extrema?.length ?? 0;

  return (
    <div className={`min-w-0 max-w-full flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['2d', '3d'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewMode === m ? 'bg-indigo-600 text-white shadow-sm' : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {m === '2d' ? <TrendingUp className="h-3.5 w-3.5" /> : <Box className="h-3.5 w-3.5" />}
              {m === '2d' ? 'Đồ thị 2D' : 'Mặt cong 3D'}
            </button>
          ))}
          {viewMode === '2d' && (
            <>
              <button type="button" onClick={() => setShowDerivative((v) => !v)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${showDerivative ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/40' : isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
                <Grid className="h-3.5 w-3.5" /> f&apos;(x)
              </button>
              <button type="button" onClick={() => setXrayMode((v) => !v)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${xrayMode ? 'bg-orange-500/20 text-orange-500 ring-1 ring-orange-500/40' : isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
                <Eye className="h-3.5 w-3.5" /> X-Ray chú thích
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))} className={`rounded-lg px-2 py-1 text-xs font-bold ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>−</button>
          <span className="font-mono text-[11px] opacity-75">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))} className={`rounded-lg px-2 py-1 text-xs font-bold ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>+</button>
          <button type="button" onClick={() => { setLocalPlaying((p) => !p); onEngineEvent?.('toggle_play', { playing: !playing }); }} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button type="button" onClick={() => { phaseRef.current = 0; setZoom(1); setOrbit({ yaw: 0.72, pitch: 0.56 }); setLocalX0(1); viewport.resetClock(); }} className={`inline-flex items-center rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`} title="Đặt lại góc nhìn">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={viewport.containerRef} className="relative h-[360px] w-full overflow-hidden rounded-xl border border-indigo-500/20 sm:h-[410px]">
        <canvas
          ref={viewport.canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => { draggingRef.current.active = false; }}
          onPointerCancel={() => { draggingRef.current.active = false; }}
          className="h-full w-full cursor-crosshair touch-none"
        />
        {!hasDraggedOnce && viewMode === '2d' && (
          <div className="pointer-events-none absolute right-2 top-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 truncate rounded-full border border-orange-400/70 bg-orange-500/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg">
            <Hand className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {quadInfo?.valid ? 'Thử kéo đỉnh màu cam trên đồ thị!' : 'Thử kéo điểm màu cam trên đồ thị!'}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200">
          {viewMode === '2d'
            ? quadInfo?.valid
              ? 'Kéo đỉnh màu cam để dời Parabol · Kéo chỗ khác để dời tiếp điểm x₀ (giữ Shift: tự do)'
              : 'Kéo trên đồ thị để dời tiếp điểm x₀ (tự hút lưới · giữ Shift: kéo tự do)'
            : 'Kéo chuột / chạm để xoay mặt cong z = f(x, y)'}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {viewMode === '2d' ? (
          <>
            <span className={`rounded-lg px-2.5 py-1 font-mono font-semibold ${isDark ? 'bg-slate-900 text-sky-300 ring-1 ring-sky-500/30' : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'}`}>
              x₀ = {formatLabNumber(cleanZero(hud.x0 ?? activeX0), 2)}
            </span>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-indigo-300' : 'bg-indigo-50 text-indigo-700'}`}>
              f(x₀) = {typeof hud.y0 === 'number' ? formatLabNumber(cleanZero(hud.y0), 3) : '—'}
            </span>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-amber-300' : 'bg-amber-50 text-amber-700'}`}>
              f&apos;(x₀) = {formatLabNumber(cleanZero(hud.slope ?? 0), 3)}
            </span>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
              Nghiệm: {roots.length > 0 ? roots.map((r) => formatLabNumber(cleanZero(r), 2)).join(', ') : '—'}
            </span>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-rose-300' : 'bg-rose-50 text-rose-700'}`}>
              Cực trị: {extremaCount} điểm
              {extremaCount > 0 && hud.extrema
                ? ` (${hud.extrema
                    .slice(0, 2)
                    .map(
                      (e) =>
                        `${e.kind === 'min' ? 'CT' : 'CĐ'}(${formatLabNumber(cleanZero(e.x), 2)}; ${formatLabNumber(cleanZero(e.y), 2)})`
                    )
                    .join(', ')})`
                : ''}
            </span>
          </>
        ) : (
          <>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-sky-300' : 'bg-sky-50 text-sky-700'}`}>z_min = {formatLabNumber(cleanZero(hud.zMin ?? -1), 2)}</span>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-rose-300' : 'bg-rose-50 text-rose-700'}`}>z_max = {formatLabNumber(cleanZero(hud.zMax ?? 1), 2)}</span>
            <span className={`rounded-lg px-2.5 py-1 font-mono ${isDark ? 'bg-slate-900 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>Lưới {hud.grid ?? '26×26'}</span>
          </>
        )}
      </div>
    </div>
  );
};

export default MathFunction2D3DEngine;
