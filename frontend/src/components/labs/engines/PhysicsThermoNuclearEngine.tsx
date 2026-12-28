import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Atom, Flame, Pause, Play, Radiation, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { safeDiv } from '../labMath';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type ThermoMode = 'gas_cycle' | 'radioactive_decay' | 'ideal_gas';

interface ThermoHud {
  efficiencyPct?: number;
  remaining?: number;
  remainingPct?: number;
  pressureKpa?: number;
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

function detectThermoMode(scene: string): ThermoMode {
  const s = scene.toLowerCase();
  if (s.includes('decay') || s.includes('half') || s.includes('radio') || s.includes('phong_xa') || s.includes('chu_ky')) return 'radioactive_decay';
  if (s.includes('gas') || s.includes('boyle') || s.includes('piston') || s.includes('khi_li_tuong')) return 'ideal_gas';
  return 'gas_cycle';
}

export const PhysicsThermoNuclearEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion = 0,
  graphicsTier,
}) => {
  const initialMode = useMemo(() => detectThermoMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<ThermoMode>(initialMode);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const playing = (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;
  const [hud, setHud] = useState<ThermoHud>({});
  const hudRef = useRef<ThermoHud>({});

  useEffect(() => { setMode(initialMode); }, [item.id, initialMode]);
  useEffect(() => { if (reduceMotion) setLocalPlaying(false); }, [reduceMotion]);

  const halfLife = Math.max(0.5, pickParam(params, ['half_life', 'T_c14', 'T', 't_half', 'chu_ky'], 5.0));
  const moles = Math.max(0.2, pickParam(params, ['moles', 'n_mol', 'n'], 1.0));
  const gamma = Math.max(1.15, Math.min(1.67, pickParam(params, ['gamma'], 1.4)));
  const tHot = Math.max(250, pickParam(params, ['t_hot_k', 't_hot', 'T_hot', 'T_K', 'T1', 'T'], 620));
  const tCold = Math.max(120, Math.min(tHot - 40, pickParam(params, ['t_cold_k', 't_cold', 'T_cold', 'T2'], 300)));
  const v1L = Math.max(0.5, pickParam(params, ['v1_l', 'V_L', 'v1', 'V1', 'V'], 2.0));

  const onFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      const rustMode = mode === 'gas_cycle' ? 'pv_cycle' : mode === 'radioactive_decay' ? 'nuclear_decay' : 'ideal_gas';
      const sceneJson = getWasmSync().lab_thermo_nuclear_frame_json(
        JSON.stringify({
          mode: rustMode,
          width: frame.width,
          height: frame.height,
          time: frame.time,
          is_dark: isDark,
          temp_k: tHot,
          volume_l: v1L,
          moles,
          t_hot: tHot,
          t_cold: tCold,
          gamma,
          half_life: halfLife,
          n0: 196,
        })
      );
      const rendered = renderWasmScene2D<ThermoHud>(ctx, sceneJson, frame.width, frame.height);
      if (rendered?.hud) hudRef.current = rendered.hud;
    },
    [mode, isDark, tHot, v1L, moles, tCold, gamma, halfLife]
  );

  const { containerRef, canvasRef, redraw, resetClock } = useCanvasViewport({
    playing,
    defaultWidth: 680,
    defaultHeight: 390,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame,
  });

  useEffect(() => {
    redraw();
    setHud({ ...hudRef.current });
  }, [onFrame, redraw]);

  const effPct = hud.efficiencyPct ?? Math.max(0, (1 - safeDiv(tCold, tHot, 0.5)) * 100);
  const lam = safeDiv(Math.LN2, halfLife, 0.14);

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => setMode('gas_cycle')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'gas_cycle' ? 'bg-amber-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
            <Flame className="h-3.5 w-3.5" /> Chu trình Carnot P–V
          </button>
          <button type="button" onClick={() => setMode('radioactive_decay')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'radioactive_decay' ? 'bg-emerald-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
            <Radiation className="h-3.5 w-3.5" /> Phóng xạ hạt nhân
          </button>
          <button type="button" onClick={() => setMode('ideal_gas')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'ideal_gas' ? 'bg-sky-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
            <Atom className="h-3.5 w-3.5" /> Khí lí tưởng pV=nRT
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setLocalPlaying((p) => !p)} className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-500">
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button type="button" onClick={resetClock} className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`} title="Chạy lại">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative h-[350px] w-full touch-none overflow-hidden rounded-xl border border-amber-500/20 sm:h-[400px]">
        <canvas ref={canvasRef} className="h-full w-full touch-none" />
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {mode === 'gas_cycle' ? (
          <>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Hiệu suất Carnot η</div><div className="font-mono font-bold">{formatLabNumber(effPct, 1)}%</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-rose-500/10 text-rose-300' : 'bg-rose-50 text-rose-800'}`}><div className="text-[10px] opacity-75">Nguồn nóng T₁</div><div className="font-mono font-bold">{Math.round(tHot)} K</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Nguồn lạnh T₂</div><div className="font-mono font-bold">{Math.round(tCold)} K</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Chỉ số đoạn nhiệt γ</div><div className="font-mono font-bold">{formatLabNumber(gamma, 2)}</div></div>
          </>
        ) : mode === 'radioactive_decay' ? (
          <>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Chu kỳ bán rã T</div><div className="font-mono font-bold">{formatLabNumber(halfLife, 2)} s</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Hằng số phóng xạ λ</div><div className="font-mono font-bold">{formatLabNumber(lam, 4)} s⁻¹</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Còn lại N(t)</div><div className="font-mono font-bold">{hud.remaining ?? 196} / 196</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Tỉ lệ còn lại</div><div className="font-mono font-bold">{formatLabNumber(hud.remainingPct ?? 100, 1)}%</div></div>
          </>
        ) : (
          <>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Áp suất P</div><div className="font-mono font-bold">{formatLabNumber(hud.pressureKpa ?? 101.3, 1)} kPa</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Nhiệt độ T</div><div className="font-mono font-bold">{Math.round(tHot)} K</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Thể tích V</div><div className="font-mono font-bold">{formatLabNumber(v1L, 2)} L</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Số mol n</div><div className="font-mono font-bold">{formatLabNumber(moles, 2)} mol</div></div>
          </>
        )}
      </div>
    </div>
  );
};

export default PhysicsThermoNuclearEngine;
