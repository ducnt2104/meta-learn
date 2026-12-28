import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Pause, Play, RotateCcw, Sparkles, Waves } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeAsin, safeDiv, safeSqrt } from '../labMath';
import { renderWasmScene2D } from '../wasmCanvasPresenter';

type OpticsMode = 'snell' | 'thin_lens' | 'young' | 'wave_2d';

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

function detectOpticsMode(scene: string): OpticsMode {
  const s = scene.toLowerCase();
  if (s.includes('snell') || s.includes('refract') || s.includes('tir') || s.includes('khuc_xa') || s.includes('phan_xa')) return 'snell';
  if (s.includes('lens') || s.includes('thau_kinh') || s.includes('mirror') || s.includes('guong')) return 'thin_lens';
  if (s.includes('wave') || s.includes('ripple') || s.includes('song_2d') || s.includes('giao_thoa_song')) return 'wave_2d';
  return 'young';
}

export const PhysicsOpticsWavesEngine: React.FC<LabEngineProps> = ({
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
  const initialMode = useMemo(() => detectOpticsMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<OpticsMode>(initialMode);
  const [localPlaying, setLocalPlaying] = useState(!reduceMotion);
  const playing = (shellPlaying !== undefined ? shellPlaying : localPlaying) && !reduceMotion;
  const [localAngle, setLocalAngle] = useState(42);
  const [localObjDist, setLocalObjDist] = useState(28);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);
  const draggingRef = useRef(false);

  useEffect(() => { setMode(initialMode); }, [item.id, initialMode]);
  useEffect(() => { if (reduceMotion) setLocalPlaying(false); }, [reduceMotion]);

  const angleSpec = item.preset_params.find((p) => ['incident_deg', 'inc_deg', 'i_deg', 'angle', 'i', 'theta_i'].includes(p.key.toLowerCase()));
  const distSpec = item.preset_params.find((p) => ['obj_dist', 'd', 'd_obj', 'd_near', 'u'].includes(p.key.toLowerCase()));
  const angleKey = angleSpec?.key;
  const distKey = distSpec?.key;

  const opt = useMemo(() => {
    const n1 = Math.max(1.0, pickParam(params, ['n1', 'n_1'], 1.5));
    const n2 = Math.max(1.0, pickParam(params, ['n2', 'n_2'], 1.0));
    const incDeg = clamp(angleKey && Number.isFinite(params[angleKey]) ? params[angleKey] : localAngle, 1, 89);
    const incRad = (incDeg * Math.PI) / 180;
    const sinT = safeDiv(n1, n2, 1) * Math.sin(incRad);
    const isTir = Math.abs(sinT) > 1;
    const refrDeg = isTir ? null : (safeAsin(sinT) * 180) / Math.PI;
    const critDeg = n1 > n2 ? (safeAsin(safeDiv(n2, n1, 1)) * 180) / Math.PI : null;
    let reflectance = 1;
    if (!isTir) {
      const cosI = Math.cos(incRad);
      const cosT = safeSqrt(1 - sinT * sinT);
      const rs = safeDiv(n1 * cosI - n2 * cosT, n1 * cosI + n2 * cosT, 0) ** 2;
      const rp = safeDiv(n1 * cosT - n2 * cosI, n1 * cosT + n2 * cosI, 0) ** 2;
      reflectance = clamp(0.5 * (rs + rp), 0, 1);
    }
    const focal = pickParam(params, ['focal_len', 'f', 'f_abs', 'F', 'tieu_cu'], item.scene.toLowerCase().includes('diverg') ? -15 : 15);
    const safeF = Math.abs(focal) < 1 ? (focal >= 0 ? 1 : -1) : focal;
    const dObj = Math.max(2, distKey && Number.isFinite(params[distKey]) ? params[distKey] : localObjDist);
    const hObj = Math.max(2, pickParam(params, ['obj_height', 'h', 'AB'], 6));
    const denom = dObj - safeF;
    const dImg = Math.abs(denom) < 0.2 ? Infinity : safeDiv(dObj * safeF, denom, Infinity);
    const mag = Number.isFinite(dImg) ? safeDiv(-dImg, dObj, 0) : Infinity;
    const lambdaRaw = pickParam(params, ['wavelength_nm', 'lam_nm', 'lambda', 'lambda_nm', 'buoc_song'], 550);
    const lambdaNm = lambdaRaw < 10 ? clamp(lambdaRaw * 1000, 380, 780) : clamp(lambdaRaw, 380, 780);
    const slitSep = Math.max(0.15, pickParam(params, ['slit_sep_mm', 'a_mm', 'a', 'd_slit'], 1.0));
    const screenD = Math.max(0.4, pickParam(params, ['screen_dist_m', 'D_m', 'D'], 2.0));
    const slitW = Math.max(0.02, Math.min(slitSep * 0.7, pickParam(params, ['slit_width_mm', 'b', 'b_mm'], 0.16)));
    const fringeMm = safeDiv(lambdaNm * 1e-6 * screenD * 1000, slitSep, 0.5);
    const waveLen = Math.max(0.4, pickParam(params, ['wavelength', 'lambda_wave', 'lam', 'lambda'], 1.6));
    const srcSep = Math.max(0.6, pickParam(params, ['source_sep', 'd_src', 'S1S2', 'sep', 'a'], 4.2));
    const phaseDiff = pickParam(params, ['phase_diff_rad', 'delta_phi', 'phi'], 0);
    return { n1, n2, incDeg, isTir, refrDeg, critDeg, reflectance, safeF, dObj, hObj, dImg, mag, lambdaNm, slitSep, screenD, slitW, fringeMm, waveLen, srcSep, phaseDiff };
  }, [params, item.scene, angleKey, distKey, localAngle, localObjDist]);

  const onFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      if (frame.isAnimating) timeRef.current += frame.dt;
      if (mode === 'wave_2d') {
        const gw = 160;
        const gh = 96;
        const rgba = getWasmSync().lab_optics_wave2d_rgba(gw, gh, opt.waveLen, opt.srcSep, opt.phaseDiff, timeRef.current, isDark);
        if (!offscreenRef.current) offscreenRef.current = document.createElement('canvas');
        const off = offscreenRef.current;
        off.width = gw;
        off.height = gh;
        const octx = off.getContext('2d');
        if (octx) {
          octx.putImageData(new ImageData(new Uint8ClampedArray(rgba), gw, gh), 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(off, 0, 0, frame.width, frame.height);
        }
        return;
      }
      const sceneJson = getWasmSync().lab_optics_waves_frame_json(
        JSON.stringify({
          mode,
          width: frame.width,
          height: frame.height,
          time: timeRef.current,
          is_dark: isDark,
          n1: opt.n1,
          n2: opt.n2,
          incident_deg: opt.incDeg,
          focal_len: opt.safeF,
          obj_dist: opt.dObj,
          obj_height: opt.hObj,
          wavelength_nm: opt.lambdaNm,
          slit_sep_mm: opt.slitSep,
          screen_dist_m: opt.screenD,
          slit_width_mm: opt.slitW,
        })
      );
      renderWasmScene2D(ctx, sceneJson, frame.width, frame.height);
    },
    [mode, opt, isDark]
  );

  const { containerRef, canvasRef, redraw, resetClock } = useCanvasViewport({
    playing: playing && mode !== 'thin_lens',
    defaultWidth: 680,
    defaultHeight: 390,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame,
  });

  useEffect(() => { redraw(); }, [mode, opt, isDark, redraw]);

  const handleDrag = (clientX: number, clientY: number, el: HTMLCanvasElement) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (mode === 'snell') {
      const deg = clamp(Math.round((Math.atan2(Math.max(1, rect.width * 0.5 - (clientX - rect.left)), Math.max(8, rect.height * 0.5 - (clientY - rect.top))) * 180) / Math.PI), 2, 88);
      setLocalAngle(deg);
      if (angleKey) setParam(angleKey, deg);
    } else if (mode === 'thin_lens') {
      const span = Math.max(55, Math.abs(opt.safeF) * 3.2, opt.dObj * 1.45);
      const pxPerCm = safeDiv(rect.width * 0.44, span, 1);
      const dCm = clamp(Number(safeDiv(rect.width * 0.5 - (clientX - rect.left), pxPerCm, 28).toFixed(1)), 4, 90);
      setLocalObjDist(dCm);
      if (distKey) setParam(distKey, dCm);
    }
  };

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'snell', label: 'Khúc xạ Snell / TIR' },
              { id: 'thin_lens', label: 'Thấu kính mỏng' },
              { id: 'young', label: 'Giao thoa Young' },
              { id: 'wave_2d', label: 'Sóng nước 2D' },
            ] as Array<{ id: OpticsMode; label: string }>
          ).map((m) => (
            <button key={m.id} type="button" onClick={() => setMode(m.id)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === m.id ? 'bg-sky-600 text-white shadow-sm' : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {m.id === 'wave_2d' ? <Waves className="h-3 w-3" /> : m.id === 'thin_lens' ? <Eye className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {mode !== 'thin_lens' && (
            <button type="button" onClick={() => setLocalPlaying((p) => !p)} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500">
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Tạm dừng' : 'Chạy sóng'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const defAngle = angleSpec ? angleSpec.default : 42;
              const defDist = distSpec ? distSpec.default : 28;
              setLocalAngle(defAngle);
              setLocalObjDist(defDist);
              if (angleKey) setParam(angleKey, defAngle);
              if (distKey) setParam(distKey, defDist);
              timeRef.current = 0;
              resetClock();
            }}
            className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}
            title="Đặt lại thí nghiệm quang học"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative h-[350px] w-full overflow-hidden rounded-xl border border-sky-500/20 sm:h-[400px]">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); draggingRef.current = true; handleDrag(e.clientX, e.clientY, e.currentTarget); }}
          onPointerMove={(e) => { if (draggingRef.current) handleDrag(e.clientX, e.clientY, e.currentTarget); }}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerCancel={() => { draggingRef.current = false; }}
          className={`h-full w-full touch-none ${mode === 'snell' || mode === 'thin_lens' ? 'cursor-pointer' : ''}`}
        />
        {(mode === 'snell' || mode === 'thin_lens') && (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200">
            {mode === 'snell' ? 'Kéo nguồn tia laser để đổi góc tới i' : 'Kéo vật sáng AB ngang dọc trục chính'}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {mode === 'snell' && (
          <>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-rose-500/10 text-rose-300' : 'bg-rose-50 text-rose-800'}`}><div className="text-[10px] opacity-75">Góc tới i</div><div className="font-mono font-bold">{formatLabNumber(opt.incDeg, 1)}°</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Góc khúc xạ r</div><div className="font-mono font-bold">{opt.isTir ? 'Phản xạ toàn phần' : `${formatLabNumber(opt.refrDeg ?? 0, 1)}°`}</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Góc giới hạn i_gh</div><div className="font-mono font-bold">{opt.critDeg !== null ? `${formatLabNumber(opt.critDeg, 1)}°` : 'Không có'}</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Phản xạ Fresnel</div><div className="font-mono font-bold">{formatLabNumber(opt.reflectance * 100, 1)}%</div></div>
          </>
        )}
        {mode === 'thin_lens' && (
          <>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">Tiêu cự f</div><div className="font-mono font-bold">{formatLabNumber(opt.safeF, 1)} cm</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">Khoảng cách vật d</div><div className="font-mono font-bold">{formatLabNumber(opt.dObj, 1)} cm</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">Vị trí ảnh d&apos;</div><div className="font-mono font-bold">{Number.isFinite(opt.dImg) ? `${formatLabNumber(opt.dImg, 1)} cm` : 'Ở vô cực'}</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">Độ phóng đại k</div><div className="font-mono font-bold">{Number.isFinite(opt.mag) ? `${formatLabNumber(opt.mag, 2)} (${opt.dImg > 0 ? 'Ảnh thật' : 'Ảnh ảo'})` : '∞'}</div></div>
          </>
        )}
        {(mode === 'young' || mode === 'wave_2d') && (
          <>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}><div className="text-[10px] opacity-75">{mode === 'young' ? 'Bước sóng λ' : 'Bước sóng mặt nước'}</div><div className="font-mono font-bold">{mode === 'young' ? `${Math.round(opt.lambdaNm)} nm` : `${formatLabNumber(opt.waveLen, 2)} cm`}</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}><div className="text-[10px] opacity-75">{mode === 'young' ? 'Khoảng vân i' : 'Khoảng cách S₁S₂'}</div><div className="font-mono font-bold">{mode === 'young' ? `${formatLabNumber(opt.fringeMm, 3)} mm` : `${formatLabNumber(opt.srcSep, 2)} cm`}</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}><div className="text-[10px] opacity-75">{mode === 'young' ? 'Khoảng cách 2 khe a' : 'Độ lệch pha Δφ'}</div><div className="font-mono font-bold">{mode === 'young' ? `${formatLabNumber(opt.slitSep, 2)} mm` : `${formatLabNumber(opt.phaseDiff, 2)} rad`}</div></div>
            <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}><div className="text-[10px] opacity-75">{mode === 'young' ? 'Khoảng cách màn D' : 'Số cực đại trên S₁S₂'}</div><div className="font-mono font-bold">{mode === 'young' ? `${formatLabNumber(opt.screenD, 2)} m` : `${2 * Math.floor(safeDiv(opt.srcSep, opt.waveLen, 0)) + 1} vân`}</div></div>
          </>
        )}
      </div>
    </div>
  );
};

export default PhysicsOpticsWavesEngine;
