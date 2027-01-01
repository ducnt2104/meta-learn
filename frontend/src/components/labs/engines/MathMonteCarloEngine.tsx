import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Dices, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { formatNumber } from '@/lib/format';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp } from '../labMath';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type McMode = 'pi_circle' | 'buffon' | 'clt' | 'binomial';

interface McHud {
  total?: number;
  hits?: number;
  estimate?: number;
  extra?: string;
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

function detectMcMode(scene: string): McMode {
  const s = scene.toLowerCase();
  if (s.includes('buffon') || s.includes('needle') || s.includes('kim')) return 'buffon';
  if (s.includes('clt') || s.includes('central') || s.includes('dice') || s.includes('gioi_han')) return 'clt';
  if (s.includes('binom') || s.includes('normal') || s.includes('poisson') || s.includes('dist') || s.includes('nhi_thuc') || s.includes('chuan')) return 'binomial';
  return 'pi_circle';
}

export const MathMonteCarloEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion = 0,
  graphicsTier,
  onEngineEvent,
}) => {
  const initialMode = useMemo(() => detectMcMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<McMode>(initialMode);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const playing = (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;
  const [speed, setSpeed] = useState(12);
  const [sampleCount, setSampleCount] = useState(240);
  const [seed, setSeed] = useState(1);
  const [stats, setStats] = useState({ total: 240, hits: 0, estimate: 3.14, extra: '' });

  const sampleRef = useRef(240);
  sampleRef.current = sampleCount;
  const hudRef = useRef<McHud>({});
  const tickRef = useRef(0);

  useEffect(() => { setMode(initialMode); }, [item.id, initialMode]);
  useEffect(() => { if (reduceMotion) setLocalPlaying(false); }, [reduceMotion]);

  const needleLen = clamp(pickParam(params, ['needle_len', 'L_ndl', 'l', 'L', 'length'], 0.8), 0.2, 1.0);
  const lineSpacing = Math.max(needleLen, clamp(pickParam(params, ['line_spacing', 'D_gap', 'd', 'D', 'spacing'], 1.0), 0.2, 5.0));
  const cltSampleSize = Math.round(clamp(pickParam(params, ['sample_size', 'n_samp', 'n', 'k', 'm'], 12), 1, 64));
  const binomN = Math.round(clamp(pickParam(params, ['n', 'n_tr', 'n_trials', 'trials_n', 'steps'], 16), 4, 40));
  const binomP = clamp(pickParam(params, ['p', 'p_suc', 'p_true', 'prob', 'probability'], 0.5), 0, 1);

  const renderFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      if (frame.isAnimating) {
        tickRef.current += 1;
        if (tickRef.current % 3 === 0 && sampleRef.current < 4000) {
          sampleRef.current = Math.min(4000, sampleRef.current + speed);
        }
      }
      const sceneJson = getWasmSync().lab_monte_carlo_frame_json(
        JSON.stringify({
          mode,
          width: frame.width,
          height: frame.height,
          is_dark: isDark,
          total_samples: sampleRef.current,
          seed,
          needle_len: needleLen,
          line_spacing: lineSpacing,
          clt_sample_size: cltSampleSize,
          binom_n: binomN,
          binom_p: binomP,
        })
      );
      const rendered = renderWasmScene2D<McHud>(ctx, sceneJson, frame.width, frame.height);
      if (rendered?.hud) {
        hudRef.current = rendered.hud;
        if (tickRef.current % 12 === 0 || !frame.isAnimating) {
          setStats({
            total: rendered.hud.total ?? sampleRef.current,
            hits: rendered.hud.hits ?? 0,
            estimate: rendered.hud.estimate ?? 0,
            extra: rendered.hud.extra ?? '',
          });
        }
      }
    },
    [mode, isDark, seed, speed, needleLen, lineSpacing, cltSampleSize, binomN, binomP]
  );

  const viewport = useCanvasViewport({
    playing,
    defaultWidth: 680,
    defaultHeight: 380,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: renderFrame,
  });

  useEffect(() => {
    viewport.redraw();
  }, [renderFrame, sampleCount, viewport.redraw]);

  const resetSim = () => {
    sampleRef.current = 120;
    setSampleCount(120);
    setSeed((s) => s + 1);
    viewport.resetClock();
  };

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'pi_circle', label: 'Ước lượng π' },
              { id: 'buffon', label: 'Kim Buffon' },
              { id: 'clt', label: 'Giới hạn trung tâm' },
              { id: 'binomial', label: 'Nhị thức – Chuẩn' },
            ] as Array<{ id: McMode; label: string }>
          ).map((m) => (
            <button key={m.id} type="button" onClick={() => setMode(m.id)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${mode === m.id ? 'bg-indigo-600 text-white shadow-sm' : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {m.id === 'clt' || m.id === 'binomial' ? <BarChart3 className="h-3 w-3" /> : <Dices className="h-3 w-3" />}
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setSpeed((s) => (s === 6 ? 18 : s === 18 ? 45 : 6))} className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>
            {speed === 6 ? '1×' : speed === 18 ? '3×' : '8×'}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = Math.min(4000, sampleRef.current + 150);
              sampleRef.current = next;
              setSampleCount(next);
              onEngineEvent?.('mc_step', { mode, total: next });
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}
          >
            <Plus className="h-3 w-3" /> 150
          </button>
          <button type="button" onClick={() => setLocalPlaying((p) => !p)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500">
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Tạm dừng' : 'Chạy'}
          </button>
          <button type="button" onClick={resetSim} className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`} title="Chạy lại">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={viewport.containerRef} className="relative h-[340px] w-full touch-none overflow-hidden rounded-xl border border-indigo-500/20 sm:h-[390px]">
        <canvas ref={viewport.canvasRef} className="h-full w-full touch-none" />
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-slate-900 text-slate-200' : 'bg-slate-50 text-slate-800'}`}><div className="text-[10px] opacity-70">Số phép thử N</div><div className="font-mono font-bold">{formatNumber(stats.total)}</div></div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">{mode === 'pi_circle' || mode === 'buffon' ? 'Ước lượng π̂' : 'Kỳ vọng / Trung bình'}</div><div className="font-mono font-bold">{formatLabNumber(stats.estimate, 5)}</div></div>
        <div className={`col-span-2 rounded-xl px-3 py-2 sm:col-span-1 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Thống kê</div><div className="font-mono font-bold">{stats.extra}</div></div>
      </div>
    </div>
  );
};

export default MathMonteCarloEngine;
