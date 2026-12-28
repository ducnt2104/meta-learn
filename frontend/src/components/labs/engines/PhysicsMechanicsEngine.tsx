import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Gauge, Pause, Play, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeDiv } from '../labMath';
import { renderWasmScene2D, type WasmScene2D } from '../wasmCanvasPresenter';

type MechMode =
  | 'projectile'
  | 'inclined_plane'
  | 'pendulum'
  | 'double_pendulum'
  | 'spring'
  | 'collision_2d';

interface MechHud {
  ke?: number;
  pe?: number;
  total?: number;
  t?: number;
}

function hasAnyParam(params: Record<string, number>, keys: string[]): boolean {
  const lowerKeys = new Set(Object.keys(params).map((k) => k.toLowerCase()));
  return keys.some((k) => lowerKeys.has(k.toLowerCase()));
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

function detectMechMode(scene: string, itemId = '', params?: Record<string, number>): MechMode {
  const s = `${scene} ${itemId}`.toLowerCase();
  if (
    s.includes('inclined') ||
    s.includes('mat-phang-nghieng') ||
    (params && hasAnyParam(params, ['slope', 'mu_f']))
  ) {
    return 'inclined_plane';
  }
  if (s.includes('double') || s.includes('con-lac-kep')) return 'double_pendulum';
  if (s.includes('pendulum') || s.includes('con_lac_don') || s.includes('con-lac-don')) {
    return 'pendulum';
  }
  if (
    s.includes('spring') ||
    s.includes('harmonic') ||
    s.includes('lo_xo') ||
    s.includes('dao_dong') ||
    s.includes('dao-dong') ||
    s.includes('cong-huong')
  ) {
    return 'spring';
  }
  if (
    s.includes('collision') ||
    s.includes('va_cham') ||
    s.includes('va-cham') ||
    s.includes('momentum') ||
    s.includes('dong_luong')
  ) {
    return 'collision_2d';
  }
  return 'projectile';
}

export const PhysicsMechanicsEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale: shellTimeScale,
  resetVersion = 0,
  showAnnotations = true,
  graphicsTier,
}) => {
  const initialMode = useMemo(
    () => detectMechMode(item.scene, item.id, params),
    [item.scene, item.id],
  );
  const [mode, setMode] = useState<MechMode>(initialMode);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const [localTimeScale, setLocalTimeScale] = useState<number>(shellTimeScale ?? 1);
  const [energyView, setEnergyView] = useState({ ke: 0, pe: 0, total: 1, t: 0 });

  const simTimeRef = useRef(0);
  const hudTickRef = useRef(0);
  const lastHudRef = useRef({ t: -1, ke: -1, pe: -1 });

  const effectivePlaying =
    (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;
  const effectiveTimeScale = shellTimeScale ?? localTimeScale;

  useEffect(() => {
    setMode(initialMode);
    simTimeRef.current = 0;
  }, [item.id, initialMode]);

  useEffect(() => {
    if (resetVersion > 0) {
      simTimeRef.current = 0;
    }
  }, [resetVersion]);

  useEffect(() => {
    if (reduceMotion) setLocalPlaying(false);
  }, [reduceMotion]);

  const p = useMemo(() => {
    const g = Math.max(1, pickParam(params, ['g', 'gravity'], 9.8));
    const mass = Math.max(0.1, pickParam(params, ['mass', 'm', 'm1'], 1.5));
    const v0 = Math.max(1, pickParam(params, ['v0', 'v', 'speed', 'velocity', 'v1x'], 20));
    const y0 = Math.max(0, pickParam(params, ['y0', 'h0', 'height', 'h'], 0));

    // P0 SCIENTIFIC FIX: Horizontal projectile (h0 > 0 with no angle param) MUST launch at 0 deg!
    const hasAngleParam = hasAnyParam(params, ['angle_deg', 'angle', 'alpha', 'theta', 'goc']);
    const defaultAngle = !hasAngleParam && y0 > 0 ? 0 : 45;
    const rawAngle = pickParam(params, ['angle_deg', 'angle', 'alpha', 'theta', 'goc'], defaultAngle);
    const minAngle = y0 > 0 ? 0 : 5;
    const angleDeg = clamp(rawAngle, minAngle, 85);

    // Air drag coefficient k (s^-1)
    const drag = Math.max(0, pickParam(params, ['drag', 'drag_k', 'k_drag'], 0));

    // Inclined plane slope & kinetic friction coefficient
    const slopeDeg = clamp(pickParam(params, ['slope', 'slope_deg', 'alpha_slope'], 30), 5, 65);
    const muF = clamp(pickParam(params, ['mu_f', 'mu', 'friction'], 0.2), 0, 1.2);

    // Pendulum & Double Pendulum lengths + initial angles (case-insensitive L1, L2, th1, th2)
    const length = Math.max(0.2, pickParam(params, ['length', 'L1', 'l1', 'L', 'l'], 1.2));
    const length2 = Math.max(0.2, pickParam(params, ['L2', 'l2', 'length2'], 1.0));
    const theta0Deg = pickParam(
      params,
      ['th1', 'theta1_deg', 'theta0_deg', 'theta0', 'alpha0', 'angle'],
      mode === 'double_pendulum' ? 110 : 40,
    );
    const theta2Deg = pickParam(params, ['th2', 'theta2_deg', 'theta2'], 130);

    // Spring & Forced/Damped Resonance (f0, f_drv, zeta)
    const f0 = Math.max(0, pickParam(params, ['f0', 'f_0'], 0));
    const fDrv = Math.max(0, pickParam(params, ['f_drv', 'f_drive', 'f_ext'], 0));
    const zeta = Math.max(0, pickParam(params, ['zeta', 'damping_ratio'], 0.15));
    const damping = Math.max(
      0,
      pickParam(params, ['damping', 'c', 'b', 'ma_sat'], mode === 'spring' ? 0.08 : 0.02),
    );
    const springK = Math.max(1, pickParam(params, ['k', 'spring_k', 'do_cung'], 40));
    const x0 = pickParam(params, ['x0', 'A', 'amp', 'amplitude'], 0.15);

    // 1D/2D Collision (elastic & inelastic)
    const m2 = Math.max(0.2, pickParam(params, ['m2'], 2.5));
    const v1x = pickParam(params, ['v1x', 'v1', 'v0'], 6.0);
    const v2x = pickParam(params, ['v2x', 'v2'], 0.0);
    const isInelastic = item.id.includes('va-cham-mem');
    const restitution = clamp(
      pickParam(params, ['restitution', 'e', 'cor'], isInelastic ? 0.0 : 1.0),
      0,
      1,
    );

    return {
      g,
      mass,
      v0,
      angleDeg,
      y0,
      drag,
      slopeDeg,
      muF,
      length,
      length2,
      theta0Deg,
      theta2Deg,
      f0,
      fDrv,
      zeta,
      damping,
      springK,
      x0,
      m2,
      v1x,
      v2x,
      restitution,
    };
  }, [params, mode, item.id]);

  const onFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      if (frame.isAnimating) {
        simTimeRef.current = (simTimeRef.current + frame.dt) % 60;
      }

      const raw = getWasmSync().lab_mechanics_frame_json(
        JSON.stringify({
          mode,
          width: frame.width,
          height: frame.height,
          time: simTimeRef.current,
          is_dark: isDark,
          show_annotations: showAnnotations,
          g: p.g,
          mass: p.mass,
          v0: p.v0,
          angle_deg: p.angleDeg,
          y0: p.y0,
          drag: p.drag,
          slope_deg: p.slopeDeg,
          mu_f: p.muF,
          length: p.length,
          length2: p.length2,
          theta0_deg: p.theta0Deg,
          theta2_deg: p.theta2Deg,
          f0: p.f0,
          f_drv: p.fDrv,
          zeta: p.zeta,
          damping: p.damping,
          spring_k: p.springK,
          x0: p.x0,
          m2: p.m2,
          v1x: p.v1x,
          v2x: p.v2x,
          restitution: p.restitution,
        }),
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
    [mode, isDark, showAnnotations, p],
  );

  const { containerRef, canvasRef, redraw, resetClock } = useCanvasViewport({
    playing: effectivePlaying,
    defaultWidth: 680,
    defaultHeight: 380,
    graphicsTier,
    timeScale: effectiveTimeScale,
    resetKey: resetVersion,
    onFrame,
  });

  useEffect(() => {
    redraw();
  }, [mode, isDark, showAnnotations, p, redraw]);

  const kePct = clamp(safeDiv(energyView.ke, energyView.total, 0) * 100, 0, 100);
  const pePct = clamp(safeDiv(energyView.pe, energyView.total, 0) * 100, 0, 100);
  const totPct = clamp(safeDiv(energyView.ke + energyView.pe, energyView.total, 0) * 100, 0, 100);

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border p-3 ${
        isDark
          ? 'border-slate-800 bg-slate-950/70 text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'projectile', label: 'Ném ngang / xiên' },
              { id: 'inclined_plane', label: 'Mặt phẳng nghiêng' },
              { id: 'pendulum', label: 'Con lắc đơn' },
              { id: 'double_pendulum', label: 'Con lắc kép' },
              { id: 'spring', label: 'Lò xo / Cộng hưởng' },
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
            onClick={() =>
              setLocalTimeScale((s) => (s === 0.25 ? 0.5 : s === 0.5 ? 1 : 0.25))
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${
              isDark ? 'bg-slate-800' : 'bg-slate-100'
            }`}
            title="Chỉnh tốc độ quay chậm"
          >
            <Gauge className="h-3 w-3" /> {effectiveTimeScale}×
          </button>
          <button
            type="button"
            onClick={() => setLocalPlaying((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500"
          >
            {effectivePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {effectivePlaying ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button
            type="button"
            onClick={() => {
              simTimeRef.current = 0;
              setLocalTimeScale(1);
              setLocalPlaying(!reduceMotion);
              resetClock();
            }}
            className={`rounded-lg p-1.5 text-xs ${
              isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'
            }`}
            title="Chạy lại từ t = 0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative h-[340px] w-full touch-none overflow-hidden rounded-xl border border-sky-500/20 sm:h-[385px]"
      >
        <canvas ref={canvasRef} className="h-full w-full touch-none" />
        <div className="pointer-events-none absolute right-2 top-2 rounded-lg bg-slate-900/90 px-2.5 py-1 font-mono text-[11px] text-sky-300">
          t = {formatLabNumber(energyView.t, 2)} s
        </div>
      </div>

      <div
        className={`grid grid-cols-1 gap-2 rounded-xl p-2.5 text-xs sm:grid-cols-3 ${
          isDark ? 'bg-slate-900/90' : 'bg-slate-50'
        }`}
      >
        <div>
          <div className="mb-1 flex justify-between font-mono text-[11px]">
            <span className="font-semibold text-emerald-500">Động năng Wđ</span>
            <span>{formatLabNumber(energyView.ke, 2)} J</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/30">
            <div
              className="h-full rounded-full bg-emerald-500 transition-transform duration-75"
              style={{ width: `${kePct}%` }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between font-mono text-[11px]">
            <span className="font-semibold text-sky-500">Thế năng Wt</span>
            <span>{formatLabNumber(energyView.pe, 2)} J</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/30">
            <div
              className="h-full rounded-full bg-sky-500 transition-transform duration-75"
              style={{ width: `${pePct}%` }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between font-mono text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
              <Flame className="h-3 w-3" /> Cơ năng W
            </span>
            <span>{formatLabNumber(energyView.ke + energyView.pe, 2)} J</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/30">
            <div
              className="h-full rounded-full bg-amber-500 transition-transform duration-75"
              style={{ width: `${totPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PhysicsMechanicsEngine;
