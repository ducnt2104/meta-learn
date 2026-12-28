import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Grid, Move3d, Pause, Play, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type LinAlgMode = 'matrix_2d' | 'vectors_2d' | 'vectors_3d';

interface LinAlgHud {
  det?: number;
  trace?: number;
  eigenReal?: boolean;
  eigVals?: [number, number];
  dot?: number;
  crossNorm?: number;
  angleDeg?: number;
  nu?: number;
  nv?: number;
}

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

function detectLinMode(scene: string): LinAlgMode {
  const s = scene.toLowerCase();
  if (s.includes('3d') || s.includes('cross') || s.includes('co_huong') || s.includes('oxyz')) return 'vectors_3d';
  if (s.includes('vector') || s.includes('vecto') || s.includes('dot') || s.includes('vo_huong') || s.includes('proj')) return 'vectors_2d';
  return 'matrix_2d';
}

export const MathVectorMatrixEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  setParam,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion = 0,
  graphicsTier,
}) => {
  const initialMode = useMemo(() => detectLinMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<LinAlgMode>(initialMode);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const playing = (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;
  const [morphT, setMorphT] = useState(1);
  const [orbit, setOrbit] = useState({ yaw: 0.68, pitch: 0.46 });
  const [dragVec, setDragVec] = useState<'u' | 'v' | null>(null);
  const [localU, setLocalU] = useState<[number, number]>([3, 1.5]);
  const [localV, setLocalV] = useState<[number, number]>([1, 3]);
  const [hud, setHud] = useState<LinAlgHud>({});

  const animRef = useRef(0);
  const orbitDragRef = useRef({ active: false, lx: 0, ly: 0 });
  const hudRef = useRef<LinAlgHud>({});

  useEffect(() => { setMode(initialMode); }, [item.id, initialMode]);
  useEffect(() => { if (reduceMotion) setLocalPlaying(false); }, [reduceMotion]);

  const hasAngleOnly = useMemo(
    () => ('theta' in params || 'angle' in params || 'rot_deg' in params || 'ang_deg' in params || 'alpha' in params) && !('a' in params) && !('m11' in params),
    [params]
  );
  const rotRad = (pickParam(params, ['rot_deg', 'ang_deg', 'theta', 'angle', 'alpha', 'goc'], 0) * Math.PI) / 180;
  const scaleK = pickParam(params, ['scale_k'], 1);
  const matA = hasAngleOnly ? Math.cos(rotRad) * scaleK : pickParam(params, ['a', 'm11', 'a11'], 1.4);
  const matB = hasAngleOnly ? -Math.sin(rotRad) * scaleK : pickParam(params, ['b', 'm12', 'a12', 'shear'], 0.6);
  const matC = hasAngleOnly ? Math.sin(rotRad) * scaleK : pickParam(params, ['c', 'm21', 'a21'], -0.2);
  const matD = hasAngleOnly ? Math.cos(rotRad) * scaleK : pickParam(params, ['d', 'm22', 'a22'], 1.2);

  const uxKey = item.preset_params.find((p) => ['ux', 'u1', 'ax', 'x1'].includes(p.key.toLowerCase()))?.key;
  const uyKey = item.preset_params.find((p) => ['uy', 'u2', 'ay', 'y1'].includes(p.key.toLowerCase()))?.key;
  const vxKey = item.preset_params.find((p) => ['vx', 'v1', 'bx', 'x2'].includes(p.key.toLowerCase()))?.key;
  const vyKey = item.preset_params.find((p) => ['vy', 'v2', 'by', 'y2'].includes(p.key.toLowerCase()))?.key;

  const ux = uxKey && Number.isFinite(params[uxKey]) ? params[uxKey] : localU[0];
  const uy = uyKey && Number.isFinite(params[uyKey]) ? params[uyKey] : localU[1];
  const uz = pickParam(params, ['uz', 'u3', 'az', 'z1'], 1.2);
  const vx = vxKey && Number.isFinite(params[vxKey]) ? params[vxKey] : localV[0];
  const vy = vyKey && Number.isFinite(params[vyKey]) ? params[vyKey] : localV[1];
  const vz = pickParam(params, ['vz', 'v3', 'bz', 'z2'], -0.8);

  const drawFrame = (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
    if (frame.isAnimating) animRef.current += frame.dt;
    const activeMorph = mode === 'matrix_2d' && playing ? 0.5 + 0.5 * Math.sin(animRef.current * 1.1) : morphT;
    const activeYaw = mode === 'vectors_3d' && playing ? orbit.yaw + animRef.current * 0.35 : orbit.yaw;
    const sceneJson = getWasmSync().lab_linalg_frame_json(
      JSON.stringify({
        mode,
        width: frame.width,
        height: frame.height,
        is_dark: isDark,
        morph_t: activeMorph,
        a: matA,
        b: matB,
        c: matC,
        d: matD,
        ux,
        uy,
        uz,
        vx,
        vy,
        vz,
        yaw: activeYaw,
        pitch: orbit.pitch,
      })
    );
    const rendered = renderWasmScene2D<LinAlgHud>(ctx, sceneJson, frame.width, frame.height);
    if (rendered?.hud) hudRef.current = rendered.hud;
  };

  const viewport = useCanvasViewport({
    playing: playing && mode !== 'vectors_2d',
    defaultWidth: 680,
    defaultHeight: 390,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: drawFrame,
  });

  useEffect(() => {
    viewport.redraw();
    setHud({ ...hudRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isDark, morphT, matA, matB, matC, matD, ux, uy, uz, vx, vy, vz, orbit]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (mode === 'vectors_3d') {
      orbitDragRef.current = { active: true, lx: e.clientX, ly: e.clientY };
    } else if (mode === 'vectors_2d') {
      const rect = e.currentTarget.getBoundingClientRect();
      const unit = Math.min(rect.width, rect.height) / 11;
      const mx = (e.clientX - rect.left - rect.width * 0.5) / unit;
      const my = (rect.height * 0.5 - (e.clientY - rect.top)) / unit;
      setDragVec(Math.hypot(mx - ux, my - uy) <= Math.hypot(mx - vx, my - vy) ? 'u' : 'v');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === 'vectors_3d' && orbitDragRef.current.active) {
      const dx = e.clientX - orbitDragRef.current.lx;
      const dy = e.clientY - orbitDragRef.current.ly;
      orbitDragRef.current.lx = e.clientX;
      orbitDragRef.current.ly = e.clientY;
      setOrbit((prev) => ({ yaw: prev.yaw + dx * 0.01, pitch: Math.max(-1.2, Math.min(1.2, prev.pitch + dy * 0.01)) }));
    } else if (mode === 'vectors_2d' && dragVec) {
      const rect = e.currentTarget.getBoundingClientRect();
      const unit = Math.min(rect.width, rect.height) / 11;
      const nx = Number(Math.max(-5, Math.min(5, (e.clientX - rect.left - rect.width * 0.5) / unit)).toFixed(1));
      const ny = Number(Math.max(-4.5, Math.min(4.5, (rect.height * 0.5 - (e.clientY - rect.top)) / unit)).toFixed(1));
      if (dragVec === 'u') {
        setLocalU([nx, ny]);
        if (uxKey) setParam(uxKey, nx);
        if (uyKey) setParam(uyKey, ny);
      } else {
        setLocalV([nx, ny]);
        if (vxKey) setParam(vxKey, nx);
        if (vyKey) setParam(vyKey, ny);
      }
    }
  };

  const det = hud.det ?? matA * matD - matB * matC;
  const trace = hud.trace ?? matA + matD;
  const disc = trace * trace - 4 * det;

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['matrix_2d', 'Biến đổi tuyến tính', Grid],
              ['vectors_2d', 'Vectơ 2D', Compass],
              ['vectors_3d', 'Tích có hướng 3D', Move3d],
            ] as const
          ).map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => setMode(id)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === id ? 'bg-indigo-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {mode !== 'vectors_2d' && (
            <button type="button" onClick={() => setLocalPlaying((p) => !p)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Tạm dừng' : 'Hoạt ảnh'}
            </button>
          )}
          <button type="button" onClick={() => { animRef.current = 0; setMorphT(1); setOrbit({ yaw: 0.68, pitch: 0.46 }); setLocalU([3, 1.5]); setLocalV([1, 3]); viewport.resetClock(); }} className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`} title="Đặt lại">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {mode === 'matrix_2d' && (
        <label className={`flex items-center gap-3 rounded-xl px-3 py-1.5 text-xs ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
          <span className="whitespace-nowrap font-medium">Tiến trình biến đổi I → A</span>
          <input type="range" min={0} max={1} step={0.02} value={morphT} onChange={(e) => { setLocalPlaying(false); setMorphT(Number(e.target.value)); }} className="w-full accent-indigo-500" />
          <span className="w-10 text-right font-mono">{Math.round(morphT * 100)}%</span>
        </label>
      )}

      <div ref={viewport.containerRef} className="relative h-[350px] w-full overflow-hidden rounded-xl border border-indigo-500/20 sm:h-[400px]">
        <canvas
          ref={viewport.canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => { orbitDragRef.current.active = false; setDragVec(null); }}
          onPointerCancel={() => { orbitDragRef.current.active = false; setDragVec(null); }}
          className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        />
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200">
          {mode === 'vectors_2d'
            ? 'Kéo đầu mũi tên u hoặc v trực tiếp trên hệ trục'
            : mode === 'vectors_3d'
              ? 'Kéo để xoay hệ trục Oxyz · Mũi tên vàng là u × v'
              : 'Lưới xanh đậm = không gian biến đổi · Đường đứt = phương vectơ riêng'}
        </div>
      </div>

      {mode === 'matrix_2d' ? (
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Định thức det(A)</div><div className="font-mono font-bold">{formatLabNumber(det, 3)}</div></div>
          <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Vết tr(A)</div><div className="font-mono font-bold">{formatLabNumber(trace, 3)}</div></div>
          <div className={`col-span-2 rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}>
            <div className="text-[10px] opacity-75">Trị riêng λ₁, λ₂</div>
            <div className="font-mono font-bold">
              {hud.eigenReal !== false && disc >= -1e-9
                ? `λ₁ = ${formatLabNumber(hud.eigVals?.[0] ?? 0, 2)}, λ₂ = ${formatLabNumber(hud.eigVals?.[1] ?? 0, 2)}`
                : `${formatLabNumber(0.5 * trace, 2)} ± ${formatLabNumber(0.5 * Math.sqrt(Math.max(0, -disc)), 2)}i`}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Tích vô hướng u · v</div><div className="font-mono font-bold">{formatLabNumber(hud.dot ?? 0, 3)}</div></div>
          <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Góc ∠(u, v)</div><div className="font-mono font-bold">{formatLabNumber(hud.angleDeg ?? 0, 1)}°</div></div>
          <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Diện tích |u × v|</div><div className="font-mono font-bold">{formatLabNumber(hud.crossNorm ?? 0, 3)}</div></div>
          <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Độ dài |u| ; |v|</div><div className="font-mono font-bold">{formatLabNumber(hud.nu ?? 0, 2)} ; {formatLabNumber(hud.nv ?? 0, 2)}</div></div>
        </div>
      )}
    </div>
  );
};

export default MathVectorMatrixEngine;
