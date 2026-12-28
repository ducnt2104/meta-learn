import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Beaker, Flame, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeDiv, sanitizeFinite } from '../labMath';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type ChemMode = 'titration' | 'kinetics';
type IndicatorKind = 'phenolphthalein' | 'bromothymol' | 'methyl_red' | 'universal';

interface ChemHud {
  currentPh?: number;
  vEq?: number;
  vMax?: number;
  indicatorLabel?: string;
  convertedPct?: number;
}

function pickParam(params: Record<string, number>, keys: string[], fallback: number): number {
  for (const k of keys) {
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return fallback;
}

export const ChemTitrationKineticsEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  setParam,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion = 0,
  graphicsTier,
  onEngineEvent,
}) => {
  const initialMode: ChemMode = useMemo(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    return /kinetics|equilibrium|collision|tốc độ|cân bằng|động học|nhiệt độ|xúc tác/.test(s)
      ? 'kinetics'
      : 'titration';
  }, [item.scene, item.title]);

  const [mode, setMode] = useState<ChemMode>(initialMode);
  const [indicator, setIndicator] = useState<IndicatorKind>('phenolphthalein');
  const [playing, setPlaying] = useState(false);
  const [kineticsPlaying, setKineticsPlaying] = useState(!reduceMotion);
  const [localVb, setLocalVb] = useState(10);
  const [hud, setHud] = useState<ChemHud>({});
  const hudRef = useRef<ChemHud>({});

  useEffect(() => { setMode(initialMode); }, [initialMode]);

  const vbParamKey = useMemo(
    () => ['v_base', 'V_b', 'V_add', 'vb', 'base_vol', 'v_naoh', 'vol_base', 'v_b', 'v_burette'].find((k) => k in params) ?? null,
    [params]
  );

  const acidM = clamp(pickParam(params, ['acid_m', 'C_a', 'C_mol', 'C1', 'ca', 'c_acid', 'c_a', 'conc_a'], 0.1), 0.001, 10);
  const acidVol = clamp(pickParam(params, ['acid_vol', 'V_a', 'V1', 'acid_vol_ml', 'va', 'v_acid', 'v_a'], 25), 1, 500);
  const baseM = clamp(pickParam(params, ['base_m', 'C_b', 'cb', 'c_base', 'c_b', 'conc_b'], 0.1), 0.001, 10);
  const isStrongAcid = (item.scene || '').toLowerCase().includes('strong') || pickParam(params, ['is_strong', 'acid_strong'], 0) >= 0.5;
  const pka = clamp(pickParam(params, ['pka', 'pKa', 'pKa_c'], isStrongAcid ? -3 : 4.76), -6, 14);
  const vEq = clamp(safeDiv(acidM * acidVol, baseM, 25), 0.1, 1000);
  const vMax = Math.max(50, Math.ceil(vEq * 2));
  const vBase = clamp(vbParamKey ? sanitizeFinite(params[vbParamKey], 10) : localVb, 0, vMax);
  const tempK = pickParam(params, ['temp_k', 'T_K', 'T2', 'T1', 'T', 'temp'], pickParam(params, ['temp_c', 'T_c', 't_c'], 25) + 273.15);
  const tempNorm = tempK > 180 ? tempK : tempK + 273.15;
  const eaKj = pickParam(params, ['ea', 'Ea_no', 'Ea_cat', 'ea_kj', 'activation_energy'], 48);
  const hasCatalyst = pickParam(params, ['catalyst', 'xuc_tac'], 0) >= 0.5;
  const concFactor = clamp(pickParam(params, ['conc', 'cA', 'cA0', 'c0', 'a0', 'a0_m', 'c_a', 'P_atm', 'pressure'], 1.0), 0.3, 2.5);

  const updateVb = useCallback(
    (next: number) => {
      const clamped = Number(clamp(next, 0, vMax).toFixed(2));
      if (vbParamKey) setParam(vbParamKey, clamped);
      else setLocalVb(clamped);
    },
    [vbParamKey, setParam, vMax]
  );

  useEffect(() => {
    if (mode !== 'titration' || !playing || reduceMotion) return;
    const id = window.setInterval(() => {
      const next = vBase + 0.35;
      if (next >= vMax) {
        updateVb(vMax);
        setPlaying(false);
        onEngineEvent?.('sim_completed', { ph: hudRef.current.currentPh ?? 12 });
      } else {
        updateVb(next);
      }
    }, 90);
    return () => window.clearInterval(id);
  }, [mode, playing, reduceMotion, vBase, vMax, updateVb, onEngineEvent]);

  const drawFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      const sceneJson = getWasmSync().lab_chem_titration_frame_json(
        JSON.stringify({
          mode,
          width: frame.width,
          height: frame.height,
          time: frame.time,
          is_dark: isDark,
          playing: mode === 'titration' ? playing : kineticsPlaying,
          indicator,
          acid_m: acidM,
          acid_vol: acidVol,
          base_m: baseM,
          v_base: vBase,
          pka,
          is_strong_acid: isStrongAcid,
          temp_k: tempNorm,
          ea_kj: eaKj,
          has_catalyst: hasCatalyst,
          conc_factor: concFactor,
        })
      );
      const rendered = renderWasmScene2D<ChemHud>(ctx, sceneJson, frame.width, frame.height);
      if (rendered?.hud) hudRef.current = rendered.hud;
    },
    [mode, isDark, playing, kineticsPlaying, indicator, acidM, acidVol, baseM, vBase, pka, isStrongAcid, tempNorm, eaKj, hasCatalyst, concFactor]
  );

  const viewport = useCanvasViewport({
    playing: !reduceMotion && shellPlaying !== false && (mode === 'titration' ? playing : kineticsPlaying),
    defaultWidth: 640,
    defaultHeight: 360,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: drawFrame,
  });

  useEffect(() => {
    viewport.redraw();
    setHud({ ...hudRef.current });
  }, [drawFrame, viewport.redraw]);

  const handleLocalReset = () => {
    setPlaying(false);
    setKineticsPlaying(!reduceMotion && !viewport.effectiveReducedMotion);
    setIndicator('phenolphthalein');
    setLocalVb(0);
    for (const p of item.preset_params) setParam(p.key, p.default);
    if (vbParamKey) setParam(vbParamKey, 0);
    viewport.resetClock();
  };

  return (
    <div className={`w-full overflow-hidden rounded-2xl border ${isDark ? 'border-slate-800 bg-slate-950 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs ${isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-slate-50'}`}>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setMode('titration')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${mode === 'titration' ? 'bg-amber-500 font-semibold text-slate-950' : isDark ? 'bg-slate-800 text-slate-300' : 'border border-slate-200 bg-white text-slate-700'}`}>
            <Beaker className="h-3.5 w-3.5" /> Chuẩn độ pH
          </button>
          <button type="button" onClick={() => setMode('kinetics')} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${mode === 'kinetics' ? 'bg-amber-500 font-semibold text-slate-950' : isDark ? 'bg-slate-800 text-slate-300' : 'border border-slate-200 bg-white text-slate-700'}`}>
            <Flame className="h-3.5 w-3.5" /> Va chạm & Động học
          </button>
        </div>

        {mode === 'titration' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <select value={indicator} onChange={(e) => setIndicator(e.target.value as IndicatorKind)} className={`rounded-lg border px-2 py-1 text-[11px] ${isDark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-300 bg-white text-slate-800'}`}>
              <option value="phenolphthalein">Phenolphthalein (8.2–10)</option>
              <option value="bromothymol">Bromothymol Blue (6.0–7.6)</option>
              <option value="methyl_red">Methyl Red (4.4–6.2)</option>
              <option value="universal">Chỉ thị vạn năng (0–14)</option>
            </select>
            <button type="button" onClick={() => setPlaying((p) => !p)} className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 font-semibold text-white hover:bg-sky-600">
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Khóa van' : 'Nhỏ giọt'}
            </button>
            <button type="button" onClick={() => updateVb(vBase + 1)} className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
              <Plus className="h-3 w-3" /> 1mL
            </button>
            <button type="button" onClick={handleLocalReset} className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
              <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-emerald-400">Hiệu suất tạo C: {Math.round(hud.convertedPct ?? 0)}%</span>
            <button type="button" onClick={() => setKineticsPlaying((p) => !p)} disabled={reduceMotion || viewport.effectiveReducedMotion} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 disabled:opacity-40 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
              {kineticsPlaying && !reduceMotion && !viewport.effectiveReducedMotion ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {kineticsPlaying ? 'Tạm dừng' : 'Chạy'}
            </button>
            <button type="button" onClick={handleLocalReset} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
              <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
            </button>
          </div>
        )}
      </div>

      <div ref={viewport.containerRef} className="relative h-[340px] w-full sm:h-[380px] touch-none">
        <canvas ref={viewport.canvasRef} className="block h-full w-full touch-none" />
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2 text-xs ${isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50'}`}>
        {mode === 'titration' ? (
          <>
            <div className="flex min-w-[200px] flex-1 items-center gap-2">
              <span className="whitespace-nowrap font-semibold">V(NaOH): {vBase.toFixed(1)} mL</span>
              <input type="range" min={0} max={vMax} step={0.2} value={vBase} onChange={(e) => updateVb(Number(e.target.value))} className="flex-1 accent-sky-500" />
            </div>
            <span className="font-medium">
              pH = <strong>{(hud.currentPh ?? 7).toFixed(2)}</strong> · {hud.indicatorLabel ?? 'Đang theo dõi chỉ thị'}
            </span>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>Phản ứng va chạm: <strong className="text-sky-400">A</strong> + <strong className="text-amber-400">B</strong> ⇌ <strong className="text-emerald-400">2C</strong></span>
            <span className="opacity-80">{hasCatalyst ? 'Đã thêm xúc tác (giảm Ea 38%)' : 'Tăng nhiệt độ T hoặc nồng độ để tăng tần suất va chạm hiệu quả'}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChemTitrationKineticsEngine;
