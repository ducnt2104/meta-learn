import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { useCanvasViewport, type CanvasFrameInfo } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, sanitizeFinite } from './labMath';
import { LabQuickQuizCard, type QuickQuizQuestion } from './LabQuickQuizCard';
import { renderWasmScene2D } from './wasmCanvasPresenter';

type SimMode = 'circuit' | 'oscillation' | 'optics' | 'projectile' | 'wave';

interface PhysHud {
  rEq: number;
  totalI: number;
  i1: number;
  i2: number;
  power: number;
  imgAtInf: boolean;
  imgDist: number;
  magnification: number;
  flightTime: number;
  maxHeight: number;
  rangeDist: number;
  oscPeriod: number;
  oscVmax: number;
  waveSpeed: number;
  wavePeriod: number;
}

const PHYSICS_QUIZ: QuickQuizQuestion[] = [
  {
    id: 'phys-legacy-q1',
    question: 'Khi mắc song song hai điện trở $R_1 = 6\\,\\Omega$ và $R_2 = 12\\,\\Omega$ vào nguồn $U = 12\\,\\text{V}$, điện trở tương đương $R_{\\text{tđ}}$ bằng bao nhiêu?',
    options: ['$18\\,\\Omega$', '$9\\,\\Omega$', '$4\\,\\Omega$', '$3\\,\\Omega$'],
    answerIndex: 2,
    explanation: 'Với mạch song song: $R_{\\text{tđ}} = \\frac{R_1 R_2}{R_1 + R_2} = \\frac{6 \\cdot 12}{6 + 12} = 4\\,\\Omega$.',
  },
  {
    id: 'phys-legacy-q2',
    question: 'Trong chuyển động ném xiên (bỏ qua sức cản không khí), góc ném $\\alpha$ nào cho tầm xa $L$ lớn nhất với cùng vận tốc ban đầu $v_0$?',
    options: ['$30^\\circ$', '$45^\\circ$', '$60^\\circ$', '$75^\\circ$'],
    answerIndex: 1,
    explanation: 'Tầm xa $L = \\frac{v_0^2 \\sin(2\\alpha)}{g}$ đạt cực đại khi $\\sin(2\\alpha) = 1 \\Leftrightarrow \\alpha = 45^\\circ$.',
  },
  {
    id: 'phys-legacy-q3',
    question: 'Một sóng cơ có bước sóng $\\lambda = 1.4\\,\\text{m}$ và tần số $f = 2.0\\,\\text{Hz}$. Tốc độ truyền sóng $v$ bằng bao nhiêu?',
    options: ['$0.7\\,\\text{m/s}$', '$1.4\\,\\text{m/s}$', '$2.8\\,\\text{m/s}$', '$3.4\\,\\text{m/s}$'],
    answerIndex: 2,
    explanation: 'Áp dụng công thức truyền sóng $v = \\lambda \\cdot f = 1.4 \\times 2.0 = 2.8\\,\\text{m/s}$.',
  },
];

export default function PhysicsInteractiveLab() {
  const [mode, setMode] = useState<SimMode>('circuit');
  const [paused, setPaused] = useState(false);
  const [topology, setTopology] = useState<'series' | 'parallel'>('parallel');
  const [voltage, setVoltage] = useState(12);
  const [r1, setR1] = useState(6);
  const [r2, setR2] = useState(12);
  const [amp, setAmp] = useState(4);
  const [omega, setOmega] = useState(2);
  const [phase, setPhase] = useState(0);
  const [lensType, setLensType] = useState<'converging' | 'diverging'>('converging');
  const [focal, setFocal] = useState(120);
  const [objDist, setObjDist] = useState(210);
  const [v0, setV0] = useState(22);
  const [launchDeg, setLaunchDeg] = useState(45);
  const [gravity, setGravity] = useState(9.8);
  const [waveAmp, setWaveAmp] = useState(42);
  const [waveFreq, setWaveFreq] = useState(1.2);
  const [wavelength, setWavelength] = useState(140);

  const safeR1 = Math.max(0.5, sanitizeFinite(r1, 6));
  const safeR2 = Math.max(0.5, sanitizeFinite(r2, 12));
  const safeVoltage = clamp(sanitizeFinite(voltage, 12), 0, 120);
  const safeFocal = Math.max(20, sanitizeFinite(focal, 120));
  const safeObjDist = Math.max(10, sanitizeFinite(objDist, 210));
  const safeV0 = clamp(sanitizeFinite(v0, 22), 1, 100);
  const safeLaunchDeg = clamp(sanitizeFinite(launchDeg, 45), 5, 89);
  const safeGravity = Math.max(0.5, sanitizeFinite(gravity, 9.8));
  const safeOmega = Math.max(0.1, sanitizeFinite(omega, 2));
  const safeWaveFreq = Math.max(0.1, sanitizeFinite(waveFreq, 1.2));
  const safeWavelength = Math.max(20, sanitizeFinite(wavelength, 140));

  const reqPayload = useMemo(
    () => ({
      mode,
      topology,
      voltage: safeVoltage,
      r1: safeR1,
      r2: safeR2,
      amp,
      omega: safeOmega,
      phase,
      lens_type: lensType,
      focal: safeFocal,
      obj_dist: safeObjDist,
      v0: safeV0,
      launch_deg: safeLaunchDeg,
      gravity: safeGravity,
      wave_amp: waveAmp,
      wave_freq: safeWaveFreq,
      wavelength: safeWavelength,
    }),
    [
      mode,
      topology,
      safeVoltage,
      safeR1,
      safeR2,
      amp,
      safeOmega,
      phase,
      lensType,
      safeFocal,
      safeObjDist,
      safeV0,
      safeLaunchDeg,
      safeGravity,
      waveAmp,
      safeWaveFreq,
      safeWavelength,
    ]
  );

  const hud = useMemo<PhysHud>(() => {
    const parsed = JSON.parse(
      getWasmSync().lab_phys_interactive_frame_json(JSON.stringify({ ...reqPayload, time: 0 }))
    ) as { hud?: PhysHud };
    return (
      parsed.hud ?? {
        rEq: 4,
        totalI: 3,
        i1: 2,
        i2: 1,
        power: 36,
        imgAtInf: false,
        imgDist: 280,
        magnification: -1.33,
        flightTime: 3.17,
        maxHeight: 12.35,
        rangeDist: 49.39,
        oscPeriod: 3.14,
        oscVmax: 8,
        waveSpeed: 1.68,
        wavePeriod: 0.83,
      }
    );
  }, [reqPayload]);

  const reqRef = useRef(reqPayload);
  reqRef.current = reqPayload;

  const drawFrame = useCallback((ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
    const sceneJson = getWasmSync().lab_phys_interactive_frame_json(
      JSON.stringify({ ...reqRef.current, time: frame.time })
    );
    renderWasmScene2D(ctx, sceneJson, frame.width, frame.height);
  }, []);

  const isAnimatedMode = mode !== 'optics';
  const viewport = useCanvasViewport({
    playing: isAnimatedMode && !paused,
    defaultWidth: 640,
    defaultHeight: 270,
    onFrame: drawFrame,
  });

  useEffect(() => {
    viewport.redraw();
  }, [reqPayload, viewport.redraw]);

  const handleReset = () => {
    setPaused(false);
    if (mode === 'circuit') {
      setTopology('parallel');
      setVoltage(12);
      setR1(6);
      setR2(12);
    } else if (mode === 'oscillation') {
      setAmp(4);
      setOmega(2);
      setPhase(0);
    } else if (mode === 'optics') {
      setLensType('converging');
      setFocal(120);
      setObjDist(210);
    } else if (mode === 'projectile') {
      setV0(22);
      setLaunchDeg(45);
      setGravity(9.8);
    } else {
      setWaveAmp(42);
      setWaveFreq(1.2);
      setWavelength(140);
    }
    viewport.resetClock();
  };

  const presets = useMemo(() => {
    if (mode === 'circuit') {
      return [
        { label: 'Song song 12V (6Ω || 12Ω)', apply: () => { setTopology('parallel'); setVoltage(12); setR1(6); setR2(12); } },
        { label: 'Nối tiếp phân áp 24V', apply: () => { setTopology('series'); setVoltage(24); setR1(8); setR2(16); } },
        { label: 'Dòng lớn (R nhỏ)', apply: () => { setTopology('parallel'); setVoltage(18); setR1(3); setR2(6); } },
      ];
    }
    if (mode === 'oscillation') {
      return [
        { label: 'Chuẩn (A=4, ω=2)', apply: () => { setAmp(4); setOmega(2); setPhase(0); } },
        { label: 'Tần số cao (ω=4.5)', apply: () => { setAmp(5); setOmega(4.5); setPhase(1.6); } },
      ];
    }
    if (mode === 'optics') {
      return [
        { label: 'Vật ngoài 2f (Ảnh thật)', apply: () => { setLensType('converging'); setFocal(90); setObjDist(240); } },
        { label: 'Kính lúp d < f (Ảnh ảo)', apply: () => { setLensType('converging'); setFocal(130); setObjDist(75); } },
        { label: 'Thấu kính phân kỳ', apply: () => { setLensType('diverging'); setFocal(110); setObjDist(180); } },
      ];
    }
    if (mode === 'projectile') {
      return [
        { label: 'Tầm xa cực đại 45°', apply: () => { setV0(24); setLaunchDeg(45); setGravity(9.8); } },
        { label: 'Mặt Trăng (g=1.62)', apply: () => { setV0(14); setLaunchDeg(45); setGravity(1.62); } },
        { label: 'Góc cao 72°', apply: () => { setV0(28); setLaunchDeg(72); setGravity(9.8); } },
      ];
    }
    return [
      { label: 'Sóng chuẩn (λ=1.4m)', apply: () => { setWaveAmp(42); setWaveFreq(1.2); setWavelength(140); } },
      { label: 'Tần số cao (f=2.8Hz)', apply: () => { setWaveAmp(52); setWaveFreq(2.8); setWavelength(100); } },
    ];
  }, [mode]);

  const activeFormula =
    mode === 'circuit'
      ? topology === 'series'
        ? '$$R_{\\text{tđ}} = R_1 + R_2, \\quad I = \\frac{U}{R_{\\text{tđ}}}, \\quad P = U \\cdot I$$'
        : '$$R_{\\text{tđ}} = \\frac{R_1 R_2}{R_1 + R_2}, \\quad I = I_1 + I_2 = \\frac{U}{R_1} + \\frac{U}{R_2}$$'
      : mode === 'oscillation'
      ? '$$x(t) = A\\cos(\\omega t + \\varphi), \\quad T = \\frac{2\\pi}{\\omega}, \\quad v_{\\max} = \\omega A$$'
      : mode === 'optics'
      ? '$$\\frac{1}{f} = \\frac{1}{d} + \\frac{1}{d\'}, \\quad k = -\\frac{d\'}{d}$$'
      : mode === 'projectile'
      ? '$$H = \\frac{v_0^2 \\sin^2\\alpha}{2g}, \\quad L = \\frac{v_0^2 \\sin(2\\alpha)}{g}, \\quad T = \\frac{2v_0 \\sin\\alpha}{g}$$'
      : '$$u(x,t) = A\\cos\\!\\left(2\\pi\\left(ft - \\frac{x}{\\lambda}\\right)\\right), \\quad v = \\lambda f, \\quad T = \\frac{1}{f}$$';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-surface-muted p-1 text-xs font-medium">
          {(
            [
              ['circuit', 'Mạch điện Ôm'],
              ['oscillation', 'Dao động lò xo'],
              ['optics', 'Thấu kính mỏng'],
              ['projectile', 'Ném xiên'],
              ['wave', 'Sóng cơ'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setMode(id)} className={`rounded-lg px-3 py-1.5 transition-colors ${mode === id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {isAnimatedMode && (
            <button type="button" disabled={viewport.effectiveReducedMotion} onClick={() => setPaused((p) => !p)} className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs disabled:opacity-45">
              {paused || viewport.effectiveReducedMotion ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused || viewport.effectiveReducedMotion ? 'Tiếp tục' : 'Tạm dừng'}
            </button>
          )}
          <button type="button" onClick={handleReset} className="btn-secondary min-h-[32px] px-2.5 py-1 text-xs" title="Đặt lại tham số & đồng hồ mô phỏng">
            <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-ink-muted">
          <Sparkles className="h-3.5 w-3.5 text-accent-500" /> Kịch bản mẫu:
        </span>
        {presets.map((p) => (
          <button key={p.label} type="button" onClick={p.apply} className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-accent-500 hover:bg-surface-muted hover:text-ink">
            {p.label}
          </button>
        ))}
      </div>

      <div ref={viewport.containerRef} className="relative h-[260px] w-full overflow-hidden rounded-xl border border-line bg-zinc-950 sm:h-[300px]">
        <canvas ref={viewport.canvasRef} className="block h-full w-full" />
      </div>

      {mode === 'circuit' && (
        <div className="grid gap-3 rounded-xl border border-line bg-surface-muted/60 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <span className="font-medium text-ink">Cách mắc</span>
            <div className="flex gap-1">
              {(['series', 'parallel'] as const).map((tp) => (
                <button key={tp} type="button" onClick={() => setTopology(tp)} className={`rounded border px-2 py-1 ${topology === tp ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950 dark:text-accent-300' : 'border-line bg-surface'}`}>
                  {tp === 'series' ? 'Nối tiếp' : 'Song song'}
                </button>
              ))}
            </div>
          </div>
          <label>U = <strong>{safeVoltage} V</strong><input type="range" min={3} max={24} value={safeVoltage} onChange={(e) => setVoltage(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>R₁ = <strong>{safeR1} Ω</strong><input type="range" min={2} max={30} value={safeR1} onChange={(e) => setR1(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>R₂ = <strong>{safeR2} Ω</strong><input type="range" min={2} max={30} value={safeR2} onChange={(e) => setR2(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <div className="flex flex-wrap gap-4 border-t border-line pt-2.5 font-mono sm:col-span-2 lg:col-span-4">
            <span>R_tđ = <strong>{hud.rEq.toFixed(2)} Ω</strong></span>
            <span>I = <strong>{hud.totalI.toFixed(2)} A</strong></span>
            <span>I₁ = <strong>{hud.i1.toFixed(2)} A</strong></span>
            <span>I₂ = <strong>{hud.i2.toFixed(2)} A</strong></span>
            <span>P = <strong>{hud.power.toFixed(2)} W</strong></span>
          </div>
        </div>
      )}

      {mode === 'oscillation' && (
        <div className="grid gap-3 rounded-xl border border-line bg-surface-muted/60 p-4 text-xs sm:grid-cols-3">
          <label>Biên độ A = <strong>{amp} cm</strong><input type="range" min={1} max={6} step={0.5} value={amp} onChange={(e) => setAmp(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>Tần số góc ω = <strong>{safeOmega} rad/s</strong><input type="range" min={0.5} max={5} step={0.5} value={safeOmega} onChange={(e) => setOmega(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>Pha ban đầu φ = <strong>{phase.toFixed(1)} rad</strong><input type="range" min={-3.1} max={3.1} step={0.1} value={phase} onChange={(e) => setPhase(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <div className="flex flex-wrap gap-4 border-t border-line pt-2 font-mono sm:col-span-3">
            <span>Chu kỳ T = <strong>{hud.oscPeriod.toFixed(2)} s</strong></span>
            <span>Vận tốc cực đại v_max = <strong>{hud.oscVmax.toFixed(2)} cm/s</strong></span>
          </div>
        </div>
      )}

      {mode === 'optics' && (
        <div className="grid gap-3 rounded-xl border border-line bg-surface-muted/60 p-4 text-xs sm:grid-cols-3">
          <div className="flex items-center gap-1">
            {(['converging', 'diverging'] as const).map((lt) => (
              <button key={lt} type="button" onClick={() => setLensType(lt)} className={`rounded border px-2 py-1 ${lensType === lt ? 'border-accent-500 bg-accent-50 text-accent-700 dark:bg-accent-950 dark:text-accent-300' : 'border-line bg-surface'}`}>
                {lt === 'converging' ? 'Hội tụ' : 'Phân kỳ'}
              </button>
            ))}
          </div>
          <label>Tiêu cự |f| = <strong>{safeFocal} px</strong><input type="range" min={60} max={180} value={safeFocal} onChange={(e) => setFocal(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>Khoảng cách vật d = <strong>{safeObjDist} px</strong><input type="range" min={40} max={280} value={safeObjDist} onChange={(e) => setObjDist(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <p className="border-t border-line pt-2 font-mono sm:col-span-3">
            1/f = 1/d + 1/d&apos; → d&apos; = <strong>{hud.imgAtInf ? '∞ (tia ló song song)' : `${hud.imgDist.toFixed(1)} px`}</strong> • k = <strong>{hud.imgAtInf ? '∞' : hud.magnification.toFixed(2)}</strong> • Ảnh {hud.imgAtInf ? 'ở vô cực' : hud.imgDist > 0 ? 'THẬT, ngược chiều' : 'ẢO, cùng chiều'}
          </p>
        </div>
      )}

      {mode === 'projectile' && (
        <div className="grid gap-3 rounded-xl border border-line bg-surface-muted/60 p-4 text-xs sm:grid-cols-3">
          <label>Vận tốc ban đầu v₀ = <strong>{safeV0} m/s</strong><input type="range" min={8} max={40} step={1} value={safeV0} onChange={(e) => setV0(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>Góc ném α = <strong>{safeLaunchDeg}°</strong><input type="range" min={15} max={85} step={1} value={safeLaunchDeg} onChange={(e) => setLaunchDeg(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>
            Gia tốc trọng trường g = <strong>{safeGravity} m/s²</strong>
            <select value={safeGravity} onChange={(e) => setGravity(Number(e.target.value))} className="input mt-1 py-1 text-xs">
              <option value={9.8}>Trái Đất (9.8 m/s²)</option>
              <option value={10}>Chuẩn làm tròn (10 m/s²)</option>
              <option value={1.62}>Mặt Trăng (1.62 m/s²)</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-4 border-t border-line pt-2 font-mono sm:col-span-3">
            <span>Tầm xa L = <strong>{hud.rangeDist.toFixed(2)} m</strong></span>
            <span>Độ cao cực đại H = <strong>{hud.maxHeight.toFixed(2)} m</strong></span>
            <span>Thời gian bay T = <strong>{hud.flightTime.toFixed(2)} s</strong></span>
          </div>
        </div>
      )}

      {mode === 'wave' && (
        <div className="grid gap-3 rounded-xl border border-line bg-surface-muted/60 p-4 text-xs sm:grid-cols-3">
          <label>Biên độ sóng A = <strong>{waveAmp} px</strong><input type="range" min={14} max={75} step={1} value={waveAmp} onChange={(e) => setWaveAmp(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>Tần số f = <strong>{safeWaveFreq.toFixed(1)} Hz</strong><input type="range" min={0.4} max={3.5} step={0.1} value={safeWaveFreq} onChange={(e) => setWaveFreq(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <label>Bước sóng λ = <strong>{(safeWavelength / 100).toFixed(2)} m</strong><input type="range" min={60} max={260} step={5} value={safeWavelength} onChange={(e) => setWavelength(Number(e.target.value))} className="mt-1 w-full accent-accent-600" /></label>
          <div className="flex flex-wrap gap-4 border-t border-line pt-2 font-mono sm:col-span-3">
            <span>Tốc độ truyền sóng v = λ·f = <strong>{hud.waveSpeed.toFixed(2)} m/s</strong></span>
            <span>Chu kỳ T = 1/f = <strong>{hud.wavePeriod.toFixed(2)} s</strong></span>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-line bg-surface p-3.5 text-xs">
        <p className="mb-1.5 font-semibold text-ink-muted">Công thức vật lí trực tiếp</p>
        <div className="overflow-x-auto text-sm text-ink">
          <MathText text={activeFormula} />
        </div>
      </div>

      <LabQuickQuizCard
        labId="legacy-physics"
        subject="vat_li"
        title="Kiểm tra nhanh Phòng thí nghiệm Vật lí (+30 MLC · +40 EXP)"
        questions={PHYSICS_QUIZ}
      />
    </div>
  );
}
