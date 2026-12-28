import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Dna, Flame, Grid, Pause, Play, RotateCcw, Trees } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { simComputeSync } from '@/labs-catalog/wasmBridge';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeDiv } from '../labMath';
import { renderWasmScene2D, type WasmScene2D } from '../wasmCanvasPresenter';

type BioGenEcoMode = 'punnett' | 'hardy_weinberg' | 'ecosystem' | 'enzyme';

interface PunnettCell {
  genotype: string;
  phenotype: string;
}

interface PunnettResult {
  row_gametes: string[];
  col_gametes: string[];
  grid: PunnettCell[][];
  phenotype_ratios: Array<{ phenotype: string; count: number; percent: number }>;
}

function pickParam(params: Record<string, number>, keys: string[], fallback: number): number {
  for (const k of keys) {
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return fallback;
}

const PARENT_OPTIONS = ['AA', 'Aa', 'aa', 'AaBb', 'AABb', 'Aabb', 'aabb'];

export const BioGeneticsEcologyEngine: React.FC<LabEngineProps> = ({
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
  const initialMode: BioGenEcoMode = useMemo(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    if (s.includes('hardy') || s.includes('quần thể') || s.includes('tần số alen') || s.includes('tiến hóa')) {
      return 'hardy_weinberg';
    }
    if (s.includes('lotka') || s.includes('ecol') || s.includes('sinh thái') || s.includes('lưới thức ăn') || s.includes('logistic') || s.includes('vật ăn thịt')) {
      return 'ecosystem';
    }
    if (s.includes('enzyme') || s.includes('enzim') || s.includes('michaelis') || s.includes('quang hợp')) {
      return 'enzyme';
    }
    return 'punnett';
  }, [item.scene, item.title]);

  const [mode, setMode] = useState<BioGenEcoMode>(initialMode);
  const [parent1, setParent1] = useState('AaBb');
  const [parent2, setParent2] = useState('AaBb');
  const [highlightPheno, setHighlightPheno] = useState<string | null>(null);
  const [playing, setPlaying] = useState(!reduceMotion);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const pFreq = clamp(pickParam(params, ['p', 'p_al', 'pA', 'p_freq', 'allele_p', 'freq_A'], 0.6), 0.02, 0.98);
  const alpha = clamp(pickParam(params, ['alpha', 'r_gr', 'r_prey', 'birth_rate'], 1.1), 0.1, 5);
  const beta = clamp(pickParam(params, ['beta', 'predation', 'a'], 0.35), 0.02, 3);
  const delta = clamp(pickParam(params, ['delta', 'conversion', 'c'], 0.12), 0.02, 3);
  const gamma = clamp(pickParam(params, ['gamma', 'death_rate', 'd'], 0.42), 0.08, 5);
  const prey0 = clamp(pickParam(params, ['prey0', 'x0', 'N0_p', 'n_prey'], 12), 2, 120);
  const pred0 = clamp(pickParam(params, ['pred0', 'y0', 'n_pred'], 4), 1, 120);
  const vmax = clamp(pickParam(params, ['vmax', 'Vmax', 'v_max'], 100), 10, 500);
  const km = clamp(pickParam(params, ['km', 'Km', 'k_m'], 12), 1, 120);
  const inhConc = clamp(pickParam(params, ['inhibitor', 'I_conc', 'inhibitor_conc', 'I'], 8), 0, 100);

  const punnettData = useMemo<PunnettResult>(() => {
    const wasm = simComputeSync<PunnettResult>('bio_genetics', {
      mode: 'punnett',
      parent1,
      parent2,
    });
    return wasm ?? { row_gametes: [], col_gametes: [], grid: [], phenotype_ratios: [] };
  }, [parent1, parent2]);

  const drawFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      if (mode === 'punnett') return;
      const W = Math.max(320, frame.width);
      const H = Math.max(290, frame.height);

      if (mode === 'hardy_weinberg' || mode === 'ecosystem') {
        const raw = getWasmSync().lab_bio_genetics_frame_json(
          JSON.stringify({
            mode: mode === 'ecosystem' ? 'lotka_volterra' : 'hardy_weinberg',
            width: W,
            height: H,
            is_dark: isDark,
            allele_p: pFreq,
            alpha,
            beta,
            delta,
            gamma_pred: gamma,
            prey0,
            pred0,
          })
        );
        renderWasmScene2D(ctx, JSON.parse(raw) as WasmScene2D);
        return;
      }

      // Compact Michaelis-Menten Enzyme Kinetics chart
      ctx.fillStyle = isDark ? '#020617' : '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      const gx = 48;
      const gw = Math.max(80, W - 70);
      const gy = 36;
      const gh = Math.max(80, H - 78);
      const sMax = Math.max(1, km * 8);
      const kmApp = km * (1 + inhConc / 10);

      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.25)' : 'rgba(100,116,139,0.3)';
      ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
      ctx.font = '700 12px ui-sans-serif, system-ui';
      ctx.fillText('Động học Enzyme Michaelis-Menten: V = Vmax·[S]/(Km + [S])', gx, 22);

      const drawMM = (kVal: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) {
          const s = (sMax * i) / 80;
          const v = safeDiv(vmax * s, kVal + s, 0);
          const x = gx + safeDiv(s, sMax, 0) * gw;
          const y = gy + gh - clamp(safeDiv(v, vmax * 1.1, 0), 0, 1) * gh;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      drawMM(km, '#10b981');
      if (inhConc > 0) drawMM(kmApp, '#f59e0b');
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = '#10b981';
      ctx.fillText(`Không ức chế (Km=${km.toFixed(1)})`, gx + 8, H - 16);
      if (inhConc > 0) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillText(`Ức chế cạnh tranh (Km'=${kmApp.toFixed(1)})`, gx + 190, H - 16);
      }
    },
    [mode, isDark, pFreq, alpha, beta, delta, gamma, prey0, pred0, vmax, km, inhConc]
  );

  const viewport = useCanvasViewport({
    playing: mode === 'ecosystem' && (shellPlaying !== undefined ? shellPlaying : playing) && !reduceMotion,
    defaultWidth: 640,
    defaultHeight: 350,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: mode === 'punnett' ? undefined : drawFrame,
  });
  const effectiveReduce = reduceMotion || viewport.effectiveReducedMotion;

  useEffect(() => {
    if (mode !== 'punnett') viewport.redraw();
  }, [mode, drawFrame, viewport.redraw]);

  const handleLocalReset = () => {
    setMode(initialMode);
    setParent1('AaBb');
    setParent2('AaBb');
    setHighlightPheno(null);
    setPlaying(!effectiveReduce);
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
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['punnett', 'Bảng Punnett', Grid],
              ['hardy_weinberg', 'Hardy-Weinberg', Dna],
              ['ecosystem', 'Hệ sinh thái L-V', Trees],
              ['enzyme', 'Động học Enzyme', Flame],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
                mode === m
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : isDark
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mode === 'punnett' && (
            <div className="flex items-center gap-1.5">
              <select
                value={parent1}
                onChange={(e) => setParent1(e.target.value)}
                className={`px-2 py-1 rounded-lg border font-mono text-[11px] ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                }`}
              >
                {PARENT_OPTIONS.map((g) => (
                  <option key={g} value={g}>P₁: {g}</option>
                ))}
              </select>
              <span>×</span>
              <select
                value={parent2}
                onChange={(e) => setParent2(e.target.value)}
                className={`px-2 py-1 rounded-lg border font-mono text-[11px] ${
                  isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                }`}
              >
                {PARENT_OPTIONS.map((g) => (
                  <option key={g} value={g}>P₂: {g}</option>
                ))}
              </select>
            </div>
          )}

          {mode === 'ecosystem' && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              disabled={effectiveReduce}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              } disabled:opacity-40`}
            >
              {playing && !effectiveReduce ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Tạm dừng' : 'Chạy'}
            </button>
          )}

          <button
            type="button"
            onClick={handleLocalReset}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border ${
              isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
            }`}
            title="Đặt lại mô phỏng di truyền – sinh thái"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
          </button>
        </div>
      </div>

      {mode === 'punnett' ? (
        <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-7 overflow-x-auto">
            <table className="w-full border-collapse text-center font-mono text-xs">
              <thead>
                <tr>
                  <th className="p-2 text-[10px] opacity-60">P₁ \ P₂</th>
                  {punnettData.col_gametes.map((g, idx) => (
                    <th key={idx} className="p-2 font-bold text-sky-400">{g}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {punnettData.grid.map((row, rIdx) => (
                  <tr key={rIdx}>
                    <th className="p-2 font-bold text-emerald-400">{punnettData.row_gametes[rIdx]}</th>
                    {row.map((cell, cIdx) => {
                      const active = !highlightPheno || highlightPheno === cell.phenotype;
                      return (
                        <td
                          key={cIdx}
                          onMouseEnter={() => setHighlightPheno(cell.phenotype)}
                          onMouseLeave={() => setHighlightPheno(null)}
                          className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? isDark
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-slate-100'
                                : 'bg-emerald-50 border-emerald-300 text-slate-900'
                              : isDark
                                ? 'bg-slate-900/50 border-slate-800 opacity-35'
                                : 'bg-slate-50 border-slate-200 opacity-35'
                          }`}
                        >
                          <div className="font-bold text-sm">{cell.genotype}</div>
                          <div className="text-[10px] opacity-75">{cell.phenotype}</div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:col-span-5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wide opacity-75">Tỉ lệ kiểu hình đời con F₁</div>
            {punnettData.phenotype_ratios.map((pr, idx) => (
              <div
                key={pr.phenotype}
                onMouseEnter={() => setHighlightPheno(pr.phenotype)}
                onMouseLeave={() => setHighlightPheno(null)}
                className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                  highlightPheno === pr.phenotype
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : isDark
                      ? 'border-slate-800 bg-slate-900/60'
                      : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold mb-1">
                  <span>{pr.phenotype}</span>
                  <span className="font-mono">
                    {pr.count}/{punnettData.row_gametes.length * punnettData.col_gametes.length} ({pr.percent}%)
                  </span>
                </div>
                <div className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pr.percent}%`,
                      background: ['#10b981', '#38bdf8', '#f59e0b', '#ec4899'][idx % 4],
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div ref={viewport.containerRef} className="relative h-[330px] sm:h-[360px] w-full touch-none">
          <canvas ref={viewport.canvasRef} className="w-full h-full block touch-none" />
        </div>
      )}
    </div>
  );
};

export default BioGeneticsEcologyEngine;
