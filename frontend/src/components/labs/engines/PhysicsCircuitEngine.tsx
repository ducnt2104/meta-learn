import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type CircuitMode = 'ac_rlc' | 'dc_ohm';

interface CircuitHud {
  z?: number;
  iRms?: number;
  power?: number;
  pf?: number;
  f0?: number;
  phaseDeg?: number;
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

function detectCircuitMode(scene: string): CircuitMode {
  const s = scene.toLowerCase();
  return s.includes('dc') || s.includes('ohm') || s.includes('divider') || s.includes('kirchhoff') || s.includes('mot_chieu')
    ? 'dc_ohm'
    : 'ac_rlc';
}

export const PhysicsCircuitEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion = 0,
  graphicsTier,
}) => {
  const initialMode = useMemo(() => detectCircuitMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<CircuitMode>(initialMode);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const [hud, setHud] = useState<CircuitHud>({});
  const hudRef = useRef<CircuitHud>({});
  const playing = (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;

  useEffect(() => { setMode(initialMode); }, [item.id, initialMode]);
  useEffect(() => { if (reduceMotion) setLocalPlaying(false); }, [reduceMotion]);

  const spec = useMemo(() => {
    const r = Math.max(0.5, pickParam(params, ['r_ohm', 'r', 'R', 'r1', 'R1', 'R_k', 'R_line', 'resistance'], mode === 'dc_ohm' ? 20 : 80));
    const r2 = Math.max(0.2, pickParam(params, ['r2', 'R2', 'r_int', 'r_in', 'r_load'], 40));
    const lRaw = pickParam(params, ['l_henry', 'L_mH', 'l', 'L', 'inductance'], 0.22);
    const lHenry = lRaw > 5 ? lRaw * 1e-3 : Math.max(1e-4, lRaw);
    const cRaw = pickParam(params, ['c_farad', 'C_uF', 'c_uf', 'c', 'C', 'capacitance'], 35);
    const cFarad = cRaw > 0.05 ? cRaw * 1e-6 : Math.max(1e-9, cRaw);
    const vRms = Math.max(1, pickParam(params, ['v_rms', 'U_rms', 'U_kv', 'u', 'U', 'v', 'V', 'emf', 'E'], mode === 'dc_ohm' ? 12 : 220));
    const freq = Math.max(5, pickParam(params, ['freq_hz', 'f', 'freq', 'f0', 'frequency'], 50));
    return { r, r2, lHenry, cFarad, vRms, freq };
  }, [params, mode]);

  const onFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      const sceneJson = getWasmSync().lab_circuit_frame_json(
        JSON.stringify({
          mode,
          width: frame.width,
          height: frame.height,
          time: frame.time,
          is_dark: isDark,
          r_ohm: spec.r,
          r2_ohm: spec.r2,
          l_henry: spec.lHenry,
          c_farad: spec.cFarad,
          v_rms: spec.vRms,
          freq_hz: spec.freq,
        })
      );
      const rendered = renderWasmScene2D<CircuitHud>(ctx, sceneJson, frame.width, frame.height);
      if (rendered?.hud) hudRef.current = rendered.hud;
    },
    [mode, isDark, spec]
  );

  const { containerRef, canvasRef, redraw, resetClock } = useCanvasViewport({
    playing,
    defaultWidth: 680,
    defaultHeight: 420,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame,
  });

  useEffect(() => {
    redraw();
    setHud({ ...hudRef.current });
  }, [onFrame, redraw]);

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setMode('ac_rlc')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'ac_rlc' ? 'bg-sky-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
            <Activity className="h-3.5 w-3.5" /> Mạch xoay chiều RLC
          </button>
          <button type="button" onClick={() => setMode('dc_ohm')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'dc_ohm' ? 'bg-sky-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
            <Zap className="h-3.5 w-3.5" /> Mạch 1 chiều DC
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setLocalPlaying((p) => !p)} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500">
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button type="button" onClick={resetClock} className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`} title="Đặt lại pha">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative h-[380px] w-full touch-none overflow-hidden rounded-xl border border-sky-500/20 sm:h-[430px]">
        <canvas ref={canvasRef} className="h-full w-full touch-none" />
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Tổng trở Z</div><div className="font-mono font-bold">{formatLabNumber(hud.z ?? 0, 2)} Ω</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Dòng hiệu dụng I</div><div className="font-mono font-bold">{formatLabNumber(hud.iRms ?? 0, 3)} A</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Công suất P / cos φ</div><div className="font-mono font-bold">{formatLabNumber(hud.power ?? 0, 1)} W ({formatLabNumber(hud.pf ?? 1, 2)})</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">{mode === 'ac_rlc' ? 'Tần số cộng hưởng f₀' : 'Điện trở tương đương'}</div><div className="font-mono font-bold">{mode === 'ac_rlc' ? `${formatLabNumber(hud.f0 ?? 0, 1)} Hz` : `${formatLabNumber(hud.z ?? 0, 1)} Ω`}</div></div>
      </div>
    </div>
  );
};

export default PhysicsCircuitEngine;
