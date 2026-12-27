import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Gauge, Pause, Play, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeDiv } from '../labMath';
import { renderWasmScene2D, type WasmScene2D } from '../wasmCanvasPresenter';

type MechMode = 'projectile' | 'pendulum' | 'double_pendulum' | 'spring' | 'collision_2d';

interface MechHud {
  ke?: number;
  pe?: number;
  total?: number;
  t?: number;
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

function detectMechMode(scene: string): MechMode {
  const s = scene.toLowerCase();
  if (s.includes('double')) return 'double_pendulum';
  if (s.includes('pendulum') || s.includes('con_lac_don')) return 'pendulum';
  if (s.includes('spring') || s.includes('harmonic') || s.includes('lo_xo') || s.includes('dao_dong')) return 'spring';
  if (s.includes('collision') || s.includes('va_cham') || s.includes('momentum') || s.includes('dong_luong')) return 'collision_2d';
  return 'projectile';
}

export const PhysicsMechanicsEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  reduceMotion,
  isDark,
}) => {
  const initialMode = useMemo(() => detectMechMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<MechMode>(initialMode);
  const [playing, setPlaying] = useState(!reduceMotion);
  const [timeScale, setTimeScale] = useState(1);
  const [energyView, setEnergyView] = useState({ ke: 0, pe: 0, total: 1, t: 0 });

  const simTimeRef = useRef(0);
  const hudTickRef = useRef(0);
  const lastHudRef = useRef({ t: -1, ke: -1, pe: -1 });

  useEffect(() => {
    setMode(initialMode);
    simTimeRef.current = 0;
  }, [item.id, initialMode]);

  useEffect(() => {
    if (reduceMotion) setPlaying(false);
  }, [reduceMotion]);

  const p = useMemo(() => {
    const g = Math.max(1, pickParam(params, ['g', 'gravity'], 9.81));
    const mass = Math.max(0.1, pickParam(params, ['mass', 'm', 'm1'], 1.5));
    const v0 = Math.max(1, pickParam(params, ['v0', 'v', 'speed', 'velocity', 'v1x'], 22));
    const angleDeg = Math.max(5, Math.min(85, pickParam(params, ['angle_deg', 'angle', 'alpha', 'theta', 'goc'], 45)));
    const y0 = Math.max(0, pickParam(params, ['y0', 'h0', 'height', 'h'], 0));
    const length = Math.max(0.3, pickParam(params, ['length', 'l', 'L', 'l1'], 1.6));
    const theta0Deg = pickParam(params, ['theta0_deg', 'theta0', 'theta1_deg', 'alpha0', 'angle'], mode === 'double_pendulum' ? 115 : 40);
    const damping = Math.max(0, pickParam(params, ['damping', 'c', 'b', 'ma_sat'], mode === 'spring' ? 0.35 : 0.04));
    const springK = Math.max(1, pickParam(params, ['k', 'spring_k', 'do_cung'], 24));
    const x0 = pickParam(params, ['x0', 'A', 'amp', 'amplitude'], 1.6);
    const m2 = Math.max(0.2, pickParam(params, ['m2'], 2.5));
    const v1x = pickParam(params, ['v1x', 'v1', 'v0'], 5.0);
    const v2x = pickParam(params, ['v2x', 'v2'], -2.0);
    const restitution = Math.max(0, Math.min(1, pickParam(params, ['restitution', 'e', 'cor'], 0.95)));
    return { g, mass, v0, angleDeg, y0, length, theta0Deg, damping, springK, x0, m2, v1x, v2x, restitution };
  }, [params, mode]);

  const onFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      if (frame.isAnimating) {
        simTimeRef.current = (simTimeRef.current + frame.dt * timeScale) % 60;
      }

      const raw = getWasmSync().lab_mechanics_frame_json(
        JSON.stringify({
          mode,
          width: frame.width,
          height: frame.height,
          time: simTimeRef.current,
          is_dark: isDark,
          g: p.g,
          mass: p.mass,
          v0: p.v0,
          angle_deg: p.angleDeg,
          y0: p.y0,
          length: p.length,
          theta0_deg: p.theta0Deg,
          damping: p.damping,
          spring_k: p.springK,
          x0: p.x0,
          m2: p.m2,
          v1x: p.v1x,
          v2x: p.v2x,
          restitution: p.restitution,
        })
      );
      const scene = JSON.parse(raw) as WasmScene2D & { hud?: MechHud };
      renderWasmScene2D(ctx, scene);

      const hud = scene.hud;
      if (hud) {
        const ke = Number(hud.ke ?? 0);
        const pe = Number(hud.pe ?? 0);
        const total = Math.max(0.1, Number(hud.total ?? ke + pe));
        const t = Number(hud.t ?? simTimeRef.current);
        hudTickRef.current += 1;
        if (
          (!frame.isAnimating || hudTickRef.current % 6 === 0) &&
          (Math.abs(t - lastHudRef.current.t) > 1e-3 ||
            Math.abs(ke - lastHudRef.current.ke) > 1e-2 ||
            Math.abs(pe - lastHudRef.current.pe) > 1e-2)
        ) {
          lastHudRef.current = { t, ke, pe };
          setEnergyView({ ke, pe, total, t });
        }
      }
    },
    [mode, timeScale, isDark, p]
  );

  const { containerRef, canvasRef, redraw, resetClock } = useCanvasViewport({
    playing: playing && !reduceMotion,
    defaultWidth: 680,
    defaultHeight: 380,
    onFrame,
  });

  useEffect(() => {
    redraw();
  }, [mode, isDark, p, redraw]);

  const kePct = clamp(safeDiv(energyView.ke, energyView.total, 0) * 100, 0, 100);
  const pePct = clamp(safeDiv(energyView.pe, energyView.total, 0) * 100, 0, 100);
  const totPct = clamp(safeDiv(energyView.ke + energyView.pe, energyView.total, 0) * 100, 0, 100);

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'projectile', label: 'Ném xiên' },
              { id: 'pendulum', label: 'Con lắc đơn' },
              { id: 'double_pendulum', label: 'Con lắc kép' },
              { id: 'spring', label: 'Con lắc lò xo' },
              { id: 'collision_2d', label: 'Va chạm' },
            ] as Array<{ id: MechMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                simTimeRef.current = 0;
                resetClock();
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === m.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : isDark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTimeScale((s) => (s === 0.5 ? 1 : s === 1 ? 1.5 : 0.5))}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}
          >
            <Gauge className="h-3 w-3" /> {timeScale}×
          </button>
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button
            type="button"
            onClick={() => {
              simTimeRef.current = 0;
              setTimeScale(1);
              setPlaying(!reduceMotion);
              resetClock();
            }}
            className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}
            title="Chạy lại từ t = 0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative h-[340px] sm:h-[385px] w-full overflow-hidden rounded-xl border border-sky-500/20">
        <canvas ref={canvasRef} className="h-full w-full" />
        <div className="pointer-events-none absolute right-2 top-2 rounded-lg bg-slate-900/90 px-2.5 py-1 font-mono text-[11px] text-sky-300">
          t = {formatLabNumber(energyView.t, 2)} s
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-2 rounded-xl p-2.5 sm:grid-cols-3 text-xs ${isDark ? 'bg-slate-900/90' : 'bg-slate-50'}`}>
        <div>
          <div className="mb-1 flex justify-between font-mono text-[11px]">
            <span className="text-emerald-500 font-semibold">Động năng Wđ</span>
            <span>{formatLabNumber(energyView.ke, 2)} J</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/30">
            <div className="h-full rounded-full bg-emerald-500 transition-transform duration-75" style={{ width: `${kePct}%` }} />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between font-mono text-[11px]">
            <span className="text-sky-500 font-semibold">Thế năng Wt</span>
            <span>{formatLabNumber(energyView.pe, 2)} J</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/30">
            <div className="h-full rounded-full bg-sky-500 transition-transform duration-75" style={{ width: `${pePct}%` }} />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between font-mono text-[11px]">
            <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
              <Flame className="h-3 w-3" /> Cơ năng W
            </span>
            <span>{formatLabNumber(energyView.ke + energyView.pe, 2)} J</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/30">
            <div className="h-full rounded-full bg-amber-500 transition-transform duration-75" style={{ width: `${totPct}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PhysicsMechanicsEngine;
