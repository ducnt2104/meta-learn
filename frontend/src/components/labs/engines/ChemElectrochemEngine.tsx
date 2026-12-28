import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BatteryCharging, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { simComputeSync } from '@/labs-catalog/wasmBridge';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp } from '../labMath';
import { renderWasmScene2D, type WasmScene2D } from '../wasmCanvasPresenter';

type ElectroMode = 'galvanic' | 'electrolysis';

interface CoupleSpec {
  id: string;
  metal: string;
  ion: string;
  e0: number;
  n: number;
}

const COUPLES: CoupleSpec[] = [
  { id: 'Mg2+/Mg', metal: 'Mg', ion: 'Mg²⁺', e0: -2.37, n: 2 },
  { id: 'Zn2+/Zn', metal: 'Zn', ion: 'Zn²⁺', e0: -0.76, n: 2 },
  { id: 'Fe2+/Fe', metal: 'Fe', ion: 'Fe²⁺', e0: -0.44, n: 2 },
  { id: 'Cu2+/Cu', metal: 'Cu', ion: 'Cu²⁺', e0: 0.34, n: 2 },
  { id: 'Ag+/Ag', metal: 'Ag', ion: 'Ag⁺', e0: 0.8, n: 1 },
];

function pickParam(params: Record<string, number>, keys: string[], fallback: number): number {
  for (const k of keys) {
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return fallback;
}

export const ChemElectrochemEngine: React.FC<LabEngineProps> = ({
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
  const initialMode: ElectroMode = useMemo(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    if (s.includes('electrolysis') || s.includes('faraday') || s.includes('điện phân') || s.includes('mạ điện')) {
      return 'electrolysis';
    }
    return 'galvanic';
  }, [item.scene, item.title]);

  const [mode, setMode] = useState<ElectroMode>(initialMode);
  const [anodeIdx, setAnodeIdx] = useState(1);
  const [cathodeIdx, setCathodeIdx] = useState(3);
  const [running, setRunning] = useState(!reduceMotion);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const anode = COUPLES[anodeIdx] ?? COUPLES[1];
  const cathode = COUPLES[cathodeIdx] ?? COUPLES[3];

  const concAnode = clamp(pickParam(params, ['conc_anode', 'conc_anode_m', 'c_zn', 'c_anode', 'c1'], 1.0), 1e-6, 10);
  const concCathode = clamp(pickParam(params, ['conc_cathode', 'conc_cathode_m', 'c_cu', 'c_cathode', 'c2'], 1.0), 1e-6, 10);
  const tempRaw = pickParam(params, ['temp_k', 'T', 'temp_c'], 298.15);
  const tempK = clamp(tempRaw > 180 ? tempRaw : tempRaw + 273.15, 100, 1200);

  const currentA = clamp(pickParam(params, ['current', 'current_a', 'I_amp', 'I_kA', 'I_prot', 'I', 'amperage'], 2.5), 0.1, 100);
  const timeS = clamp(pickParam(params, ['time', 'time_s', 't_sec', 't_min', 't_hr', 't', 'duration'], 1800), 1, 86400);
  const molarMass = clamp(pickParam(params, ['molar_mass', 'A_mol', 'A', 'M'], 63.55), 1, 300);
  const nElec = Math.max(1, Math.round(clamp(pickParam(params, ['n_electrons', 'n_el', 'n_e', 'n_val', 'n', 'valence'], 2), 1, 8)));

  const galvanicData = useMemo(() => {
    const wasm = simComputeSync<{
      e0_cell_v: number;
      e_cell_v: number;
      delta_g_kj: number;
      spontaneous: boolean;
    }>('chem_electrochem', {
      mode: 'nernst_cell',
      anode: anode.id,
      cathode: cathode.id,
      conc_anode_m: concAnode,
      conc_cathode_m: concCathode,
      temp_k: tempK,
    });
    return wasm ?? { e0_cell_v: 0, e_cell_v: 0, delta_g_kj: 0, spontaneous: false };
  }, [anode, cathode, concAnode, concCathode, tempK]);

  const faradayData = useMemo(() => {
    const wasm = simComputeSync<{
      charge_c: number;
      mass_deposited_g: number;
      gas_vol_dkc_l: number;
    }>('chem_electrochem', {
      mode: 'faraday',
      current_a: currentA,
      time_s: timeS,
      molar_mass: molarMass,
      n_electrons: nElec,
    });
    return wasm ?? { charge_c: 0, mass_deposited_g: 0, gas_vol_dkc_l: 0 };
  }, [currentA, timeS, molarMass, nElec]);

  const drawFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      const W = Math.max(320, frame.width);
      const H = Math.max(300, frame.height);

      if (mode === 'galvanic') {
        const raw = getWasmSync().lab_electrochem_frame_json(
          JSON.stringify({
            width: W,
            height: H,
            time: frame.time,
            is_dark: isDark,
            e0_anode: anode.e0,
            e0_cathode: cathode.e0,
            conc_anode: concAnode,
            conc_cathode: concCathode,
            n_electrons: anode.n,
            temp_k: tempK,
          })
        );
        renderWasmScene2D(ctx, JSON.parse(raw) as WasmScene2D);
        return;
      }

      // Compact Faraday electrolysis tank
      const phase = frame.time * 2.1;
      const textMain = isDark ? '#e2e8f0' : '#0f172a';
      const glassStroke = isDark ? '#64748b' : '#475569';
      ctx.fillStyle = isDark ? '#020617' : '#f8fafc';
      ctx.fillRect(0, 0, W, H);

      const tankW = Math.min(360, W * 0.72);
      const tankH = 175;
      const tx = (W - tankW) * 0.5;
      const ty = H - tankH - 42;
      const leftEx = tx + tankW * 0.25;
      const rightEx = tx + tankW * 0.75;
      const px = W * 0.5;
      const py = 34;

      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(px - 68, py - 20, 136, 40, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = textMain;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`DC  I = ${currentA.toFixed(1)} A`, px, py + 4);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px - 68, py);
      ctx.lineTo(leftEx, py);
      ctx.lineTo(leftEx, ty + 20);
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(px + 68, py);
      ctx.lineTo(rightEx, py);
      ctx.lineTo(rightEx, ty + 20);
      ctx.stroke();

      ctx.fillStyle = 'rgba(14, 165, 233, 0.26)';
      ctx.fillRect(tx + 2, ty + 38, tankW - 4, tankH - 40);

      const plateThick = Math.min(14, faradayData.mass_deposited_g * 2.4 + 2);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(leftEx - 10, ty + 16, 20, 128);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(leftEx - 10 - plateThick * 0.5, ty + 40, plateThick * 0.5, 104);
      ctx.fillRect(leftEx + 10, ty + 40, plateThick * 0.5, 104);
      ctx.fillStyle = '#334155';
      ctx.fillRect(rightEx - 10, ty + 16, 20, 128);

      for (let i = 0; i < 6; i++) {
        const u = (i / 6 + phase * 0.16 * (currentA / 2.5)) % 1;
        const cy = ty + 54 + (i % 3) * 34;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(rightEx - 26 - u * (rightEx - leftEx - 52), cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(leftEx + 26 + u * (rightEx - leftEx - 52), cy + 14, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let b = 0; b < 8; b++) {
        const u = (b / 8 + phase * 0.32 * (currentA / 2)) % 1;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rightEx + ((b % 3) - 1) * 14, ty + 142 - u * 102, 3.2 + (b % 2), 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = glassStroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx, ty + tankH);
      ctx.lineTo(tx + tankW, ty + tankH);
      ctx.lineTo(tx + tankW, ty);
      ctx.stroke();

      ctx.fillStyle = textMain;
      ctx.font = '700 12px ui-sans-serif, system-ui';
      ctx.fillText(`Cathode (−): Mạ (${faradayData.mass_deposited_g} g)`, leftEx, ty + tankH + 20);
      ctx.fillText(`Anode (+): Khí (${faradayData.gas_vol_dkc_l} L)`, rightEx, ty + tankH + 20);
      ctx.textAlign = 'left';
    },
    [mode, isDark, anode, cathode, concAnode, concCathode, tempK, faradayData, currentA]
  );

  const effectiveRunning = (shellPlaying !== undefined ? shellPlaying : running) && !reduceMotion;

  const viewport = useCanvasViewport({
    playing: effectiveRunning,
    defaultWidth: 640,
    defaultHeight: 360,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: drawFrame,
  });

  useEffect(() => {
    viewport.redraw();
  }, [drawFrame, viewport.redraw]);

  const handleLocalReset = () => {
    setMode(initialMode);
    setAnodeIdx(1);
    setCathodeIdx(3);
    setRunning(!reduceMotion && !viewport.effectiveReducedMotion);
    for (const p of item.preset_params) setParam(p.key, p.default);
    viewport.resetClock();
  };

  return (
    <div
      className={`w-full rounded-2xl border overflow-hidden ${
        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('galvanic')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
              mode === 'galvanic'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : isDark
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <BatteryCharging className="w-3.5 h-3.5" /> Pin Galvani (Daniell)
          </button>
          <button
            type="button"
            onClick={() => setMode('electrolysis')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
              mode === 'electrolysis'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : isDark
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> Bình điện phân (Faraday)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mode === 'galvanic' && (
            <>
              <select
                value={anodeIdx}
                onChange={(e) => setAnodeIdx(Number(e.target.value))}
                className={`px-2 py-1 rounded-lg border text-[11px] ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                }`}
              >
                {COUPLES.map((c, idx) => (
                  <option key={c.id} value={idx}>Anode: {c.id} ({c.e0}V)</option>
                ))}
              </select>
              <select
                value={cathodeIdx}
                onChange={(e) => setCathodeIdx(Number(e.target.value))}
                className={`px-2 py-1 rounded-lg border text-[11px] ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                }`}
              >
                {COUPLES.map((c, idx) => (
                  <option key={c.id} value={idx}>Cathode: {c.id} ({c.e0}V)</option>
                ))}
              </select>
            </>
          )}
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            disabled={reduceMotion || viewport.effectiveReducedMotion}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
            } disabled:opacity-40`}
          >
            {running && !reduceMotion && !viewport.effectiveReducedMotion ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {running ? 'Tạm dừng' : 'Chạy dòng e⁻'}
          </button>
          <button
            type="button"
            onClick={handleLocalReset}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
            }`}
            title="Đặt lại mạch điện hóa"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
          </button>
        </div>
      </div>

      <div ref={viewport.containerRef} className="relative h-[340px] sm:h-[380px] w-full touch-none">
        <canvas ref={viewport.canvasRef} className="w-full h-full block touch-none" />
      </div>

      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t text-xs font-mono ${
          isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        {mode === 'galvanic' ? (
          <>
            <span>E°_pin = {galvanicData.e0_cell_v} V</span>
            <span className="font-bold text-sky-500">E_Nernst = {galvanicData.e_cell_v} V</span>
            <span className={galvanicData.spontaneous ? 'text-emerald-400' : 'text-rose-400'}>
              ΔG = {galvanicData.delta_g_kj} kJ/mol ({galvanicData.spontaneous ? 'Tự diễn biến' : 'Cần cấp điện'})
            </span>
          </>
        ) : (
          <>
            <span>Q = I·t = {faradayData.charge_c} C</span>
            <span className="font-bold text-amber-500">m = {faradayData.mass_deposited_g} g</span>
            <span className="text-sky-400">V_khí (đkc) = {faradayData.gas_vol_dkc_l} L</span>
          </>
        )}
      </div>
    </div>
  );
};

export default ChemElectrochemEngine;
