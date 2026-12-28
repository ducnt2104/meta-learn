import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Activity, Dna, Microscope, Pause, Play, RefreshCw, RotateCcw } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { simComputeSync } from '@/labs-catalog/wasmBridge';
import {
  attachWebGLContextLossGuard,
  useCanvasViewport,
  type CanvasFrameInfo,
} from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { clamp, safeDiv, safeMod } from '../labMath';
import { renderWasmScene2D, type WasmScene2D } from '../wasmCanvasPresenter';

type BioAnatomyMode = 'cell' | 'dna' | 'mitosis' | 'circulation';

interface OrganelleSpec {
  id: string;
  name: string;
  desc: string;
  pos: [number, number, number];
  color: string;
  radius: number;
  prokaryote?: boolean;
}

interface RawBioCellPayload {
  organelles: Array<{
    id: string;
    name: string;
    function_vi: string;
    pos: [number, number, number];
    color: string;
    radius: number;
  }>;
}

const mapOrganelles = (mode: string, prokaryote?: boolean): OrganelleSpec[] => {
  const raw = JSON.parse(getWasmSync().lab_bio_anatomy_json(mode, 0)) as RawBioCellPayload;
  return (raw.organelles || []).map((o) => ({
    id: o.id,
    name: o.name,
    desc: o.function_vi,
    pos: o.pos,
    color: o.color,
    radius: o.radius,
    prokaryote,
  }));
};

const EUKARYOTE_ORGANELLES: OrganelleSpec[] = mapOrganelles('plant_cell');
const PROKARYOTE_ORGANELLES: OrganelleSpec[] = mapOrganelles('prokaryote', true);

const MITOSIS_PHASES = [0.05, 0.25, 0.45, 0.7, 0.95].map((p) => {
  const raw = JSON.parse(getWasmSync().lab_bio_anatomy_json('mitosis', p)) as {
    phase_key: string;
    phase_name: string;
    phase_desc: string;
  };
  return { key: raw.phase_key, name: raw.phase_name, desc: raw.phase_desc };
});

function pickParam(params: Record<string, number>, keys: string[], fallback: number): number {
  for (const k of keys) {
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return fallback;
}

function SceneDisposeGuard() {
  const { scene } = useThree();
  useEffect(() => {
    return () => {
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            const std = mat as THREE.MeshStandardMaterial;
            std.map?.dispose?.();
            mat.dispose();
          }
        }
      });
    };
  }, [scene]);
  return null;
}

function Cell3DScene({
  isProkaryote,
  selectedId,
  onSelect,
  autoSpin,
  reduceMotion,
}: {
  isProkaryote: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  autoSpin: boolean;
  reduceMotion: boolean;
}) {
  const grpRef = useRef<THREE.Group>(null);
  const items = isProkaryote ? PROKARYOTE_ORGANELLES : EUKARYOTE_ORGANELLES;

  useFrame((_, dt) => {
    if (grpRef.current && autoSpin && !reduceMotion) {
      grpRef.current.rotation.y += dt * 0.26;
    }
  });

  return (
    <group ref={grpRef}>
      {/* Plasma Membrane */}
      <mesh scale={isProkaryote ? [1.45, 0.85, 0.85] : [1, 1, 1]}>
        <sphereGeometry args={[2.0, 36, 36]} />
        <meshStandardMaterial
          color={isProkaryote ? '#06b6d4' : '#10b981'}
          transparent
          opacity={0.18}
          roughness={0.2}
          depthWrite={false}
        />
      </mesh>
      <mesh scale={isProkaryote ? [1.48, 0.88, 0.88] : [1.03, 1.03, 1.03]}>
        <sphereGeometry args={[2.0, 28, 28]} />
        <meshStandardMaterial color="#34d399" wireframe transparent opacity={0.14} />
      </mesh>

      {items.map((org) => {
        const isSel = selectedId === org.id;
        return (
          <group key={org.id} position={org.pos}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelect(org.id);
              }}
              scale={isSel ? [1.18, 1.18, 1.18] : [1, 1, 1]}
            >
              <sphereGeometry args={[org.radius, 24, 24]} />
              <meshStandardMaterial
                color={org.color}
                emissive={org.color}
                emissiveIntensity={isSel ? 0.55 : 0.16}
                roughness={0.3}
              />
            </mesh>
            {isSel && (
              <Html position={[0, org.radius + 0.22, 0]} center distanceFactor={9}>
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow whitespace-nowrap">
                  {org.name}
                </span>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

function Dna3DScene({
  unzipProgress,
  autoSpin,
  reduceMotion,
}: {
  unzipProgress: number;
  autoSpin: boolean;
  reduceMotion: boolean;
}) {
  const grpRef = useRef<THREE.Group>(null);
  const pairs = useMemo(() => {
    const seq = 'ATGCGATACGTCAGTA';
    const comp: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
    const col: Record<string, string> = { A: '#22c55e', T: '#ef4444', G: '#3b82f6', C: '#f59e0b' };
    return seq.split('').map((b, i) => ({
      i,
      b1: b,
      b2: comp[b] ?? 'A',
      c1: col[b] ?? '#22c55e',
      c2: col[comp[b] ?? 'A'] ?? '#ef4444',
    }));
  }, []);

  useFrame((_, dt) => {
    if (grpRef.current && autoSpin && !reduceMotion) {
      grpRef.current.rotation.y += dt * 0.45;
    }
  });

  const forkIndex = Math.round(unzipProgress * pairs.length);

  return (
    <group ref={grpRef}>
      {pairs.map((p) => {
        const y = (p.i - pairs.length / 2) * 0.34;
        const theta = p.i * 0.52;
        const unzipSpread = p.i < forkIndex ? (forkIndex - p.i) * 0.12 : 0;
        const r = 1.05 + unzipSpread;
        const x1 = Math.cos(theta) * r;
        const z1 = Math.sin(theta) * r;
        const x2 = -x1;
        const z2 = -z1;
        const midLen = Math.hypot(x2 - x1, z2 - z1);
        const angleY = Math.atan2(x2 - x1, z2 - z1);

        return (
          <group key={p.i} position={[0, y, 0]}>
            {/* Backbone phosphates */}
            <mesh position={[x1, 0, z1]}>
              <sphereGeometry args={[0.13, 14, 14]} />
              <meshStandardMaterial color="#38bdf8" roughness={0.3} />
            </mesh>
            <mesh position={[x2, 0, z2]}>
              <sphereGeometry args={[0.13, 14, 14]} />
              <meshStandardMaterial color="#a855f7" roughness={0.3} />
            </mesh>
            {/* Base rungs */}
            {p.i >= forkIndex ? (
              <group rotation={[0, angleY, 0]}>
                <mesh position={[0, 0, midLen * 0.24]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.05, 0.05, midLen * 0.46, 10]} />
                  <meshStandardMaterial color={p.c1} />
                </mesh>
                <mesh position={[0, 0, -midLen * 0.24]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.05, 0.05, midLen * 0.46, 10]} />
                  <meshStandardMaterial color={p.c2} />
                </mesh>
              </group>
            ) : (
              /* Newly transcribed mRNA glowing ribonucleotide along unzipped strand */
              <mesh position={[x1 * 0.62, 0, z1 * 0.62]}>
                <sphereGeometry args={[0.095, 12, 12]} />
                <meshStandardMaterial color="#facc15" emissive="#eab308" emissiveIntensity={0.6} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Helicase / RNA Polymerase Enzyme Ring at Fork */}
      {forkIndex > 0 && forkIndex < pairs.length && (
        <mesh position={[0, (forkIndex - pairs.length / 2) * 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.18, 0.12, 14, 32]} />
          <meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={0.5} transparent opacity={0.78} />
        </mesh>
      )}
    </group>
  );
}

export const BioCellAnatomy3DEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  setParam,
  reduceMotion,
  isDark,
  onEngineEvent,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion,
  graphicsTier,
}) => {
  const initialMode = useMemo<{ mode: BioAnatomyMode; prokaryote: boolean }>(() => {
    const s = `${item.scene} ${item.title}`.toLowerCase();
    if (s.includes('dna') || s.includes('adn') || s.includes('transcrip') || s.includes('phiên mã') || s.includes('dịch mã') || s.includes('nhân đôi')) {
      return { mode: 'dna', prokaryote: false };
    }
    if (s.includes('mitosis') || s.includes('meiosis') || s.includes('nguyên phân') || s.includes('giảm phân') || s.includes('chu kì tế bào')) {
      return { mode: 'mitosis', prokaryote: false };
    }
    if (s.includes('heart') || s.includes('circul') || s.includes('tuần hoàn') || s.includes('tim') || s.includes('hô hấp') || s.includes('thần kinh') || s.includes('organ')) {
      return { mode: 'circulation', prokaryote: false };
    }
    return { mode: 'cell', prokaryote: s.includes('prokaryot') || s.includes('nhân sơ') || s.includes('vi khuẩn') };
  }, [item.scene, item.title]);

  const [mode, setMode] = useState<BioAnatomyMode>(initialMode.mode);
  const [isProkaryote, setIsProkaryote] = useState(initialMode.prokaryote);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialMode.prokaryote ? 'nucleoid' : 'nucleus');
  const [playing, setPlaying] = useState(!reduceMotion);
  const [autoSpin, setAutoSpin] = useState(!reduceMotion);
  const [mitosisProgress, setMitosisProgress] = useState(0.45);
  const [unzipProgress, setUnzipProgress] = useState(0.42);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const mitosisProgRef = useRef(0.45);
  const frameCountRef = useRef(0);
  const contextCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      contextCleanupRef.current?.();
      contextCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    setMode(initialMode.mode);
    setIsProkaryote(initialMode.prokaryote);
    setSelectedOrgId(initialMode.prokaryote ? 'nucleoid' : 'nucleus');
  }, [initialMode]);

  const bpm = clamp(pickParam(params, ['heart_rate', 'bpm', 'pulse', 'f'], 72), 40, 180);
  const paramProgress = pickParam(params, ['progress', 'stage', 'phase', 'unzip', 't'], -1);

  const effectiveUnzip = paramProgress >= 0 ? clamp(paramProgress > 1 ? paramProgress / 100 : paramProgress, 0, 1) : unzipProgress;
  const effectiveMitosis = paramProgress >= 0 ? clamp(paramProgress > 4 ? paramProgress / 100 : paramProgress / 4, 0, 1) : mitosisProgress;

  useEffect(() => {
    mitosisProgRef.current = effectiveMitosis;
  }, [effectiveMitosis]);

  // WASM codon transcription summary for DNA mode
  const codonInfo = useMemo(() => {
    const res = simComputeSync<{
      dna_template_3_5: string;
      mrna_5_3: string;
      polypeptide: string[];
      gc_percent: number;
      hydrogen_bonds: number;
    }>('bio_dynamics', { mode: 'codon', dna_template: 'TACGGAACTTCGATC' });
    if (res && res.mrna_5_3) return res;
    return {
      dna_template_3_5: 'TACGGAACTTCGATC',
      mrna_5_3: 'AUGCCUUGAAGCUAG',
      polypeptide: ['Met (Start)', 'Pro'],
      gc_percent: 46.7,
      hydrogen_bonds: 37,
    };
  }, []);

  // 2D Canvas draw callback managed by useCanvasViewport (zero getBoundingClientRect in rAF)
  const draw2DFrame = useCallback(
    (ctx: CanvasRenderingContext2D, frame: CanvasFrameInfo) => {
      if (mode !== 'mitosis' && mode !== 'circulation') return;
      const W = Math.max(320, frame.width);
      const H = Math.max(300, frame.height);
      const timeSec = frame.time;
      const animateStep = frame.isAnimating && !reduceMotion;

      ctx.fillStyle = isDark ? '#020617' : '#f8fafc';
      ctx.fillRect(0, 0, W, H);

      if (mode === 'mitosis') {
        if (animateStep && playing && paramProgress < 0) {
          mitosisProgRef.current = safeMod(mitosisProgRef.current + frame.dt * 0.135, 1);
          frameCountRef.current += 1;
          if (frameCountRef.current % 8 === 0) {
            setMitosisProgress(mitosisProgRef.current);
          }
        }
        const localProg = mitosisProgRef.current;

        const cx = W * 0.5;
        const cy = H * 0.5;
        const stretch = localProg > 0.6 ? (localProg - 0.6) * 2.5 : 0;
        const pinch = localProg > 0.72 ? safeDiv(localProg - 0.72, 0.28, 0) : 0;
        const sep = Math.min(95, stretch * 95);

        // Cell membrane (pinching into two daughter cells)
        ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.18)';
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 3;

        if (pinch > 0.55) {
          [-sep * 0.85, sep * 0.85].forEach((dx) => {
            ctx.beginPath();
            ctx.arc(cx + dx, cy, 86, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        } else {
          ctx.beginPath();
          ctx.ellipse(cx, cy, 110 + sep * 0.7, Math.max(20, 92 - pinch * 18), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Centrosomes & Spindle fibers
        const poleOffset = 88 + sep * 0.65;
        const leftPoleX = cx - poleOffset;
        const rightPoleX = cx + poleOffset;

        if (localProg >= 0.18 && localProg <= 0.88) {
          ctx.strokeStyle = isDark ? 'rgba(250, 204, 21, 0.35)' : 'rgba(217, 119, 6, 0.35)';
          ctx.lineWidth = 1.3;
          for (let k = -3; k <= 3; k++) {
            ctx.beginPath();
            ctx.moveTo(leftPoleX, cy);
            ctx.quadraticCurveTo(cx, cy + k * 24, rightPoleX, cy);
            ctx.stroke();
          }
          [leftPoleX, rightPoleX].forEach((px) => {
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(px, cy, 6, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // Chromosomes (4 pairs)
        const colors = ['#f43f5e', '#38bdf8', '#a855f7', '#f59e0b'];
        for (let i = 0; i < 4; i++) {
          const yOff = (i - 1.5) * 32;
          ctx.strokeStyle = colors[i];
          ctx.lineWidth = 4.2;
          ctx.lineCap = 'round';

          if (localProg < 0.55) {
            const align = clamp(safeDiv(localProg - 0.15, 0.3, 0), 0, 1);
            const randX = Math.sin(i * 2.1) * 42 * (1 - align);
            const px = cx + randX;
            const py = cy + yOff * (0.6 + 0.4 * align);
            ctx.beginPath();
            ctx.moveTo(px - 9, py - 10);
            ctx.lineTo(px + 9, py + 10);
            ctx.moveTo(px + 9, py - 10);
            ctx.lineTo(px - 9, py + 10);
            ctx.stroke();
          } else {
            const pull = clamp(safeDiv(localProg - 0.55, 0.32, 0), 0, 1);
            const dx = 12 + pull * (poleOffset - 30);
            ctx.beginPath();
            ctx.moveTo(cx - dx + 8, cy + yOff - 8);
            ctx.lineTo(cx - dx, cy + yOff);
            ctx.lineTo(cx - dx + 8, cy + yOff + 8);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx + dx - 8, cy + yOff - 8);
            ctx.lineTo(cx + dx, cy + yOff);
            ctx.lineTo(cx + dx - 8, cy + yOff + 8);
            ctx.stroke();
          }
        }
        ctx.lineCap = 'butt';
      } else {
        const raw = getWasmSync().lab_bio_circulation_frame_json(
          JSON.stringify({
            width: W,
            height: H,
            time: animateStep ? timeSec : 0,
            is_dark: isDark,
            heart_rate_bpm: bpm,
          })
        );
        renderWasmScene2D(ctx, JSON.parse(raw) as WasmScene2D);
      }
    },
    [mode, isDark, reduceMotion, playing, paramProgress, bpm],
  );

  const effectivePlaying = shellPlaying !== undefined ? shellPlaying : playing;
  const effectiveAutoSpin = shellPlaying !== undefined ? shellPlaying : autoSpin;

  const is3D = mode === 'cell' || mode === 'dna';
  const viewport = useCanvasViewport({
    playing: !reduceMotion && (is3D ? effectiveAutoSpin && !contextLost : effectivePlaying),
    defaultWidth: 640,
    defaultHeight: 370,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
    onFrame: is3D ? undefined : draw2DFrame,
  });
  const effectiveReduce = reduceMotion || viewport.effectiveReducedMotion;

  useEffect(() => {
    if (resetVersion !== undefined && resetVersion > 0) {
      setContextLost(false);
      setCanvasKey((k) => k + 1);
      mitosisProgRef.current = 0.45;
      setMitosisProgress(0.45);
    }
  }, [resetVersion]);

  useEffect(() => {
    if (!is3D) {
      viewport.redraw();
    }
  }, [is3D, draw2DFrame, effectiveMitosis, viewport.redraw]);

  const handleLocalReset = () => {
    setMode(initialMode.mode);
    setIsProkaryote(initialMode.prokaryote);
    setSelectedOrgId(initialMode.prokaryote ? 'nucleoid' : 'nucleus');
    setPlaying(!effectiveReduce);
    setAutoSpin(!effectiveReduce);
    setMitosisProgress(0.45);
    setUnzipProgress(0.42);
    mitosisProgRef.current = 0.45;
    setContextLost(false);
    setCanvasKey((k) => k + 1);
    for (const p of item.preset_params) {
      setParam(p.key, p.default);
    }
    viewport.resetClock();
  };

  const activeOrganelles = isProkaryote ? PROKARYOTE_ORGANELLES : EUKARYOTE_ORGANELLES;
  const selectedOrg = activeOrganelles.find((o) => o.id === selectedOrgId) ?? activeOrganelles[0];
  const mitosisIdx = Math.min(MITOSIS_PHASES.length - 1, Math.floor(effectiveMitosis * MITOSIS_PHASES.length));

  return (
    <div
      className={`w-full rounded-2xl border overflow-hidden ${
        isDark ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* Top Mode Switcher */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs ${
          isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['cell', 'Tế bào 3D', Microscope],
              ['dna', 'Xoắn kép DNA 3D', Dna],
              ['mitosis', 'Phân bào', RefreshCw],
              ['circulation', 'Tuần hoàn & ECG', Activity],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                onEngineEvent?.('mode_changed', { mode: m });
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                mode === m
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : isDark
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mode === 'cell' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsProkaryote(false);
                  setSelectedOrgId('nucleus');
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold ${
                  !isProkaryote ? 'bg-sky-500 text-white' : isDark ? 'bg-slate-800' : 'bg-slate-200'
                }`}
              >
                Nhân thực
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsProkaryote(true);
                  setSelectedOrgId('nucleoid');
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold ${
                  isProkaryote ? 'bg-sky-500 text-white' : isDark ? 'bg-slate-800' : 'bg-slate-200'
                }`}
              >
                Nhân sơ
              </button>
            </div>
          )}

          {is3D ? (
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              disabled={effectiveReduce}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
              } disabled:opacity-40`}
            >
              {autoSpin && !effectiveReduce ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {autoSpin ? 'Dừng xoay' : 'Tự xoay'}
            </button>
          ) : (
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
            title="Đặt lại mô phỏng sinh học"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div ref={viewport.containerRef} className="relative h-[350px] sm:h-[390px] w-full touch-none">
        {is3D ? (
          contextLost ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-xs">
              <p className="font-semibold text-amber-400">
                Ngữ cảnh đồ họa 3D tạm thời bị gián đoạn.
              </p>
              <button
                type="button"
                onClick={() => {
                  setContextLost(false);
                  setCanvasKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-600"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Khởi động lại khung hình 3D
              </button>
            </div>
          ) : (
            <Canvas
              key={canvasKey}
              frameloop={viewport.frameloop}
              camera={{ position: [0, 0.8, 5.2], fov: 46 }}
              dpr={[1, viewport.dpr]}
              onCreated={({ gl }) => {
                contextCleanupRef.current?.();
                contextCleanupRef.current = attachWebGLContextLossGuard(
                  gl.domElement,
                  () => setContextLost(true),
                  () => setContextLost(false),
                );
              }}
            >
              <SceneDisposeGuard />
              <color attach="background" args={[isDark ? '#020617' : '#f1f5f9']} />
              <ambientLight intensity={0.75} />
              <directionalLight position={[5, 6, 6]} intensity={1.2} />
              <pointLight position={[-5, -4, -3]} intensity={0.55} color="#10b981" />
              {mode === 'cell' ? (
                <Cell3DScene
                  isProkaryote={isProkaryote}
                  selectedId={selectedOrgId}
                  onSelect={(id) => {
                    setSelectedOrgId(id);
                    onEngineEvent?.('organelle_selected', { id });
                  }}
                  autoSpin={effectiveAutoSpin}
                  reduceMotion={effectiveReduce}
                />
              ) : (
                <Dna3DScene
                  unzipProgress={effectiveUnzip}
                  autoSpin={effectiveAutoSpin}
                  reduceMotion={effectiveReduce}
                />
              )}
              <OrbitControls enableDamping={!effectiveReduce} minDistance={2.8} maxDistance={10} />
            </Canvas>
          )
        ) : (
          <canvas ref={viewport.canvasRef} className="w-full h-full block touch-none" />
        )}
      </div>

      {/* Bottom Interactive Inspector Strip */}
      <div
        className={`px-3 py-2.5 border-t text-xs ${
          isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}
      >
        {mode === 'cell' && selectedOrg && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {activeOrganelles.map((org) => (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => setSelectedOrgId(org.id)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                    selectedOrgId === org.id
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400 font-semibold'
                      : isDark
                        ? 'border-slate-700 text-slate-300'
                        : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {org.name}
                </button>
              ))}
            </div>
            <p className="text-[11px] opacity-85">
              <strong className="text-emerald-500">{selectedOrg.name}:</strong> {selectedOrg.desc}
            </p>
          </div>
        )}

        {mode === 'dna' && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <span className="font-semibold whitespace-nowrap">
                Tiến trình tháo xoắn / phiên mã: {Math.round(effectiveUnzip * 100)}%
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={effectiveUnzip}
                onChange={(e) => setUnzipProgress(Number(e.target.value))}
                className="flex-1 accent-emerald-500"
              />
            </div>
            <div className="flex flex-wrap gap-3 font-mono text-[11px]">
              <span>mRNA (5&apos;→3&apos;): <strong className="text-amber-400">{codonInfo.mrna_5_3}</strong></span>
              <span>GC%: <strong className="text-sky-400">{codonInfo.gc_percent}%</strong></span>
              <span>Liên kết H: <strong className="text-emerald-400">{codonInfo.hydrogen_bonds}</strong></span>
            </div>
          </div>
        )}

        {mode === 'mitosis' && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-emerald-500 whitespace-nowrap">
                {MITOSIS_PHASES[mitosisIdx].name}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={effectiveMitosis}
                onChange={(e) => {
                  setPlaying(false);
                  setMitosisProgress(Number(e.target.value));
                }}
                className="flex-1 accent-emerald-500"
              />
            </div>
            <p className="text-[11px] opacity-85">{MITOSIS_PHASES[mitosisIdx].desc}</p>
          </div>
        )}

        {mode === 'circulation' && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>
              <strong className="text-rose-400">Đỏ:</strong> Máu giàu O₂ (Động mạch chủ) ·{' '}
              <strong className="text-blue-400">Xanh:</strong> Máu giàu CO₂ (Động mạch phổi)
            </span>
            <span className="font-mono font-semibold text-emerald-400">
              Cung lượng tim ≈ {((bpm * 70) / 1000).toFixed(1)} L/phút
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default BioCellAnatomy3DEngine;
