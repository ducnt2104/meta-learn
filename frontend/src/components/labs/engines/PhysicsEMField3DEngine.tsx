import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Atom, Magnet, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type { LabEngineProps } from '@/labs-catalog/types';
import { formatLabNumber } from '@/labs-catalog/expr';
import { attachWebGLContextLossGuard, useCanvasViewport } from '@/hooks/useCanvasViewport';
import { getWasmSync } from '@/lib/wasmRuntime';
import { safeDiv, sanitizeFinite } from '../labMath';

type EmMode = 'lorentz_3d' | 'biot_savart' | 'coulomb';

interface FieldArrow {
  pos: [number, number, number];
  dir: [number, number, number];
  mag: number;
}

interface WasmEmLattice {
  arrows?: FieldArrow[];
  trajectory?: Array<[number, number, number]>;
  cyclotronRadius?: number;
}

const UP = new THREE.Vector3(0, 1, 0);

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

function detectEmMode(scene: string): EmMode {
  const s = scene.toLowerCase();
  if (s.includes('coulomb') || s.includes('dipole') || s.includes('electric') || s.includes('dien_truong')) return 'coulomb';
  if (s.includes('biot') || s.includes('solenoid') || s.includes('loop') || s.includes('wire') || s.includes('ong_day') || s.includes('tu_truong'))
    return 'biot_savart';
  return 'lorentz_3d';
}

function fieldHeatColor(norm: number): string {
  const u = Math.max(0, Math.min(1, norm));
  if (u < 0.33) return '#38bdf8';
  if (u < 0.66) return '#10b981';
  if (u < 0.88) return '#f59e0b';
  return '#f43f5e';
}

function Arrow3D({
  origin,
  dir,
  length,
  color,
  radius = 0.025,
}: {
  origin: [number, number, number];
  dir: [number, number, number];
  length: number;
  color: string;
  radius?: number;
}) {
  const { pos, headPos, quat, shaftLen, headLen } = useMemo(() => {
    const v = new THREE.Vector3(...dir);
    if (v.lengthSq() < 1e-8) v.set(0, 1, 0);
    else v.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, v);
    const hLen = Math.min(0.24, length * 0.36);
    const sLen = Math.max(0.05, length - hLen);
    const o = new THREE.Vector3(...origin);
    const mid = o.clone().addScaledVector(v, sLen * 0.5);
    const head = o.clone().addScaledVector(v, sLen + hLen * 0.5);
    return { pos: mid, headPos: head, quat: q, shaftLen: sLen, headLen: hLen };
  }, [origin, dir, length]);

  return (
    <group>
      <mesh position={pos} quaternion={quat}>
        <cylinderGeometry args={[radius, radius, shaftLen, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} />
      </mesh>
      <mesh position={headPos} quaternion={quat}>
        <coneGeometry args={[radius * 2.6, headLen, 10]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
}

function EmScene3D({
  mode,
  arrows,
  trajectory,
  sourceKind,
  loopR,
  chargeQ,
  bVec,
  playing,
  autoSpin,
  timeScale = 1,
  showLabels = true,
  lowQual = false,
}: {
  mode: EmMode;
  arrows: FieldArrow[];
  trajectory: Array<[number, number, number]>;
  sourceKind: 'loop' | 'solenoid' | 'wire';
  loopR: number;
  chargeQ: number;
  bVec: [number, number, number];
  playing: boolean;
  autoSpin: boolean;
  timeScale?: number;
  showLabels?: boolean;
  lowQual?: boolean;
}) {
  const rootRef = useRef<THREE.Group | null>(null);
  const particleRef = useRef<THREE.Mesh | null>(null);
  const idxRef = useRef(0);

  useFrame((_, delta) => {
    const dt = delta * timeScale;
    if (autoSpin && rootRef.current) {
      rootRef.current.rotation.y += dt * 0.2;
    }
    if (mode === 'lorentz_3d' && particleRef.current && trajectory.length > 2) {
      if (playing) {
        idxRef.current = (idxRef.current + dt * 52) % (trajectory.length - 1);
      }
      const i0 = Math.floor(idxRef.current);
      const i1 = (i0 + 1) % trajectory.length;
      const f = idxRef.current - i0;
      const p0 = trajectory[i0];
      const p1 = trajectory[i1];
      particleRef.current.position.set(
        p0[0] + (p1[0] - p0[0]) * f,
        p0[1] + (p1[1] - p0[1]) * f,
        p0[2] + (p1[2] - p0[2]) * f
      );
    }
  });

  const maxMag = useMemo(() => Math.max(0.01, ...arrows.map((a) => a.mag)), [arrows]);

  const solenoidPts = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    const turns = 6;
    const total = 120;
    for (let i = 0; i <= total; i++) {
      const u = i / total;
      const ang = u * turns * Math.PI * 2;
      const z = -1.9 + u * 3.8;
      pts.push([loopR * Math.cos(ang), loopR * Math.sin(ang), z]);
    }
    return pts;
  }, [loopR]);

  return (
    <group ref={rootRef}>
      {/* Vector Field Lattice */}
      {showLabels &&
        (lowQual ? arrows.filter((_, idx) => idx % 2 === 0) : arrows).map((a, idx) => {
          const norm = Math.pow(a.mag / maxMag, 0.55);
          return (
            <Arrow3D
              key={idx}
              origin={a.pos}
              dir={a.dir}
              length={0.34 + norm * 0.42}
              color={fieldHeatColor(norm)}
              radius={0.022}
            />
          );
        })}

      {/* Lorentz Helical Trajectory & Glowing Charged Particle */}
      {mode === 'lorentz_3d' && trajectory.length > 1 && (
        <>
          <Line points={trajectory} color={chargeQ >= 0 ? '#fb7185' : '#38bdf8'} lineWidth={3.2} />
          <mesh ref={particleRef} position={trajectory[0]}>
            <sphereGeometry args={[0.16, 20, 16]} />
            <meshStandardMaterial
              color={chargeQ >= 0 ? '#f43f5e' : '#38bdf8'}
              emissive={chargeQ >= 0 ? '#f43f5e' : '#38bdf8'}
              emissiveIntensity={1.1}
            />
            <Html position={[0, 0.28, 0]} center>
              <span className="rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 shadow">
                {chargeQ >= 0 ? '+q' : '−q'}
              </span>
            </Html>
          </mesh>
          {/* Uniform B-field reference arrow */}
          <Arrow3D origin={[-2.4, -1.6, -2.0]} dir={bVec} length={1.2} color="#10b981" radius={0.036} />
        </>
      )}

      {/* Biot-Savart Source Geometry */}
      {mode === 'biot_savart' && (
        <>
          {sourceKind === 'loop' && (
            <mesh>
              <torusGeometry args={[loopR, 0.08, 16, 48]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.55} roughness={0.25} emissive="#d97706" emissiveIntensity={0.25} />
            </mesh>
          )}
          {sourceKind === 'wire' && (
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 5.2, 16]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.55} roughness={0.25} />
            </mesh>
          )}
          {sourceKind === 'solenoid' && <Line points={solenoidPts} color="#f59e0b" lineWidth={4} />}
        </>
      )}

      {/* Coulomb Dipole Charges */}
      {mode === 'coulomb' && (
        <>
          <mesh position={[-1.4, 0, 0]}>
            <sphereGeometry args={[0.28, 24, 18]} />
            <meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={0.7} />
            <Html position={[0, 0.42, 0]} center>
              <span className="rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">+q</span>
            </Html>
          </mesh>
          <mesh position={[1.4, 0, 0]}>
            <sphereGeometry args={[0.28, 24, 18]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.7} />
            <Html position={[0, 0.42, 0]} center>
              <span className="rounded bg-sky-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">−q</span>
            </Html>
          </mesh>
        </>
      )}
    </group>
  );
}

export const PhysicsEMField3DEngine: React.FC<LabEngineProps> = ({
  item,
  params,
  reduceMotion,
  isDark,
  playing: shellPlaying,
  timeScale = 1,
  resetVersion,
  showAnnotations,
  graphicsTier,
}) => {
  const initialMode = useMemo(() => detectEmMode(item.scene), [item.scene]);
  const [mode, setMode] = useState<EmMode>(initialMode);
  const [playing, setPlaying] = useState(!reduceMotion);
  const [autoSpin, setAutoSpin] = useState(!reduceMotion);
  const [camKey, setCamKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const cleanupGlRef = useRef<(() => void) | null>(null);

  const effectivePlaying = shellPlaying !== undefined ? shellPlaying : playing;
  const effectiveAutoSpin = shellPlaying !== undefined ? shellPlaying && autoSpin : autoSpin;

  const viewport = useCanvasViewport({
    playing: (effectivePlaying || effectiveAutoSpin) && !reduceMotion,
    defaultWidth: 680,
    defaultHeight: 420,
    graphicsTier,
    timeScale,
    resetKey: resetVersion,
  });

  useEffect(() => {
    if (resetVersion !== undefined && resetVersion > 0) {
      setContextLost(false);
      setCamKey((k) => k + 1);
    }
  }, [resetVersion]);

  useEffect(() => {
    return () => {
      cleanupGlRef.current?.();
      cleanupGlRef.current = null;
    };
  }, []);

  useEffect(() => {
    setMode(initialMode);
  }, [item.id, initialMode]);

  useEffect(() => {
    if (reduceMotion) {
      setPlaying(false);
      setAutoSpin(false);
    }
  }, [reduceMotion]);

  const sourceKind = useMemo<'loop' | 'solenoid' | 'wire'>(() => {
    const s = item.scene.toLowerCase();
    if (s.includes('solenoid') || s.includes('ong_day')) return 'solenoid';
    if (s.includes('wire') || s.includes('day_thang')) return 'wire';
    return 'loop';
  }, [item.scene]);

  const em = useMemo(() => {
    const q = pickParam(params, ['q', 'q1_uC', 'q2_uC', 'charge'], 1.5);
    const safeQ = Math.abs(q) < 0.1 ? 1 : q;
    const mass = Math.max(0.2, pickParam(params, ['mass', 'm'], 1.0));
    const vx0 = pickParam(params, ['vx0', 'v0', 'v', 'v_perp', 'v_km'], 2.2);
    const vz0 = pickParam(params, ['vz0', 'v_par', 'vz'], 0.65);
    const bz = pickParam(params, ['bz', 'B', 'B_T', 'b_field', 'magnetic'], 1.6);
    const safeBz = Math.abs(bz) < 0.15 ? 1.2 : bz;
    const ey = pickParam(params, ['ey', 'E', 'e_field'], 0);
    const currentA = pickParam(params, ['current_a', 'I', 'I_amp', 'i', 'current'], 6.0);
    const loopR = Math.max(0.6, Math.min(2.4, pickParam(params, ['radius', 'r', 'R', 'L_m'], 1.45)));

    const raw = JSON.parse(
      getWasmSync().em_field_3d_lattice_json(
        JSON.stringify({
          mode,
          charge_q: safeQ,
          mass_m: mass,
          b_field: safeBz,
          v_perp: vx0,
          v_para: vz0,
          current_i: currentA,
          loop_r: loopR,
        })
      )
    ) as WasmEmLattice;

    const arrows = Array.isArray(raw.arrows) ? raw.arrows : [];
    const trajectory = Array.isArray(raw.trajectory) ? raw.trajectory : [];
    const cyclotronR = sanitizeFinite(
      raw.cyclotronRadius ?? safeDiv(mass * Math.abs(vx0), Math.abs(safeQ * safeBz), 0),
      0
    );
    const cyclotronW = safeDiv(Math.abs(safeQ) * Math.abs(safeBz), mass, 0);
    const bCenterUt = sanitizeFinite(safeDiv(0.2 * Math.PI * currentA, loopR, 0), 0);

    return {
      safeQ,
      safeBz,
      vx0,
      currentA,
      loopR,
      arrows,
      trajectory,
      cyclotronR,
      cyclotronW,
      bCenterUt,
      lorentzF: Math.abs(safeQ * vx0 * safeBz),
    };
  }, [params, mode]);

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-3 ${isDark ? 'border-slate-800 bg-slate-950/70 text-slate-100' : 'border-slate-200 bg-white text-slate-900'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setMode('lorentz_3d')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              mode === 'lorentz_3d' ? 'bg-sky-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Atom className="h-3.5 w-3.5" /> Quỹ đạo Lorentz 3D
          </button>
          <button
            type="button"
            onClick={() => setMode('biot_savart')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              mode === 'biot_savart' ? 'bg-sky-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" /> Từ trường Biot–Savart
          </button>
          <button
            type="button"
            onClick={() => setMode('coulomb')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
              mode === 'coulomb' ? 'bg-sky-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Zap className="h-3.5 w-3.5" /> Điện trường lưỡng cực
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Dừng hạt' : 'Chạy'}
          </button>
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className={`rounded-lg px-2 py-1 text-xs font-medium ${autoSpin ? 'bg-indigo-500/20 text-indigo-400' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}
          >
            Xoay 3D
          </button>
          <button
            type="button"
            onClick={() => {
              setMode(initialMode);
              setPlaying(!reduceMotion);
              setAutoSpin(!reduceMotion);
              setContextLost(false);
              setCamKey((k) => k + 1);
            }}
            className={`rounded-lg p-1.5 text-xs ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}
            title="Đặt lại camera & trường 3D"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={viewport.containerRef}
        className="relative h-[360px] sm:h-[420px] w-full overflow-hidden rounded-xl border border-sky-500/20 touch-none"
      >
        {contextLost ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-950/90 p-4 text-center text-xs text-slate-300">
            <p className="font-semibold">Ngữ cảnh đồ họa 3D tạm gián đoạn</p>
            <button
              type="button"
              onClick={() => {
                setContextLost(false);
                setCamKey((k) => k + 1);
              }}
              className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
            >
              Khôi phục khung hình 3D
            </button>
          </div>
        ) : (
          <Canvas
            key={camKey}
            frameloop={viewport.frameloop}
            dpr={[1, viewport.dpr]}
            camera={{ position: [5.2, 3.8, 5.4], fov: 44 }}
            onCreated={({ gl, scene }) => {
              cleanupGlRef.current?.();
              const detachLoss = attachWebGLContextLossGuard(
                gl.domElement,
                () => setContextLost(true),
                () => setContextLost(false)
              );
              cleanupGlRef.current = () => {
                detachLoss();
                scene.traverse((obj) => {
                  const mesh = obj as THREE.Mesh;
                  if (mesh.geometry) mesh.geometry.dispose();
                  if (mesh.material) {
                    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                    mats.forEach((m) => {
                      const std = m as THREE.MeshStandardMaterial;
                      std.map?.dispose?.();
                      std.normalMap?.dispose?.();
                      std.roughnessMap?.dispose?.();
                      m.dispose();
                    });
                  }
                });
              };
            }}
          >
            <color attach="background" args={[isDark ? '#070d19' : '#eef2ff']} />
            <ambientLight intensity={0.75} />
            <directionalLight position={[6, 8, 6]} intensity={1.1} />
            <pointLight position={[-4, -4, 4]} intensity={0.6} color="#38bdf8" />
            <gridHelper
              args={[8, 10, isDark ? '#334155' : '#cbd5e1', isDark ? '#1e293b' : '#e2e8f0']}
              position={[0, -2.5, 0]}
            />
            <EmScene3D
              mode={mode}
              arrows={em.arrows}
              trajectory={em.trajectory}
              sourceKind={sourceKind}
              loopR={em.loopR}
              chargeQ={em.safeQ}
              bVec={[0, Math.sign(em.safeBz) || 1, 0]}
              playing={effectivePlaying && viewport.isAnimating}
              autoSpin={effectiveAutoSpin && viewport.isAnimating}
              timeScale={timeScale}
              showLabels={showAnnotations ?? true}
              lowQual={(graphicsTier ?? 4) <= 2}
            />
            <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={2.8} maxDistance={14} />
          </Canvas>
        )}
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-200">
          Kéo xoay trường 3D · Màu mũi tên biểu thị cường độ trường (Xanh → Vàng → Đỏ)
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-sky-500/10 text-sky-300' : 'bg-sky-50 text-sky-800'}`}>
          <div className="text-[10px] opacity-75">Bán kính Cyclotron R</div>
          <div className="font-mono font-bold">{formatLabNumber(em.cyclotronR, 3)} m</div>
        </div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-800'}`}>
          <div className="text-[10px] opacity-75">Lực Lorentz |F_L|</div>
          <div className="font-mono font-bold">{formatLabNumber(em.lorentzF, 2)} N</div>
        </div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-emerald-500/10 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}>
          <div className="text-[10px] opacity-75">Tần số góc ω_c</div>
          <div className="font-mono font-bold">{formatLabNumber(em.cyclotronW, 2)} rad/s</div>
        </div>
        <div className={`rounded-xl px-3 py-2 ${isDark ? 'bg-indigo-500/10 text-indigo-300' : 'bg-indigo-50 text-indigo-800'}`}>
          <div className="text-[10px] opacity-75">Cảm ứng từ tâm B₀</div>
          <div className="font-mono font-bold">{formatLabNumber(em.bCenterUt, 2)} µT</div>
        </div>
      </div>
    </div>
  );
};

export default PhysicsEMField3DEngine;
