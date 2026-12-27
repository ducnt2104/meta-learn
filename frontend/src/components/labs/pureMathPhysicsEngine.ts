import { getWasmSync } from '@/lib/wasmRuntime';

export interface QuadraticAnalysis {
  valid: boolean;
  a: number;
  b: number;
  c: number;
  discriminant: number;
  vertexX: number;
  vertexY: number;
  axisOfSymmetry: number;
  opensUp: boolean;
  roots: number[];
  signSummary: string;
}

function solve<T>(op: string, params: Record<string, unknown>): T {
  return JSON.parse(getWasmSync().labs_math_physics_solve_json(op, JSON.stringify(params))) as T;
}

export function analyzeQuadratic(a: number, b: number, c: number): QuadraticAnalysis {
  return solve<QuadraticAnalysis>('quadratic', { a, b, c });
}

export function quadraticCoeffsFromVertex(
  a: number,
  vertexX: number,
  vertexY: number
): { b: number; c: number } {
  const res = solve<{ b: number; c: number }>('quadratic_from_vertex', { a, vertexX, vertexY });
  return { b: res.b, c: res.c };
}

export function numericalDerivative(fn: (x: number) => number, x: number, h = 1e-4): number {
  const step = Math.max(1e-6, Math.abs(h));
  const fPlus = fn(x + step);
  const fMinus = fn(x - step);
  if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) return Number.NaN;
  return (fPlus - fMinus) / (2 * step);
}

export interface CubicAnalysis {
  valid: boolean;
  inflectionX: number;
  inflectionY: number;
  extrema: Array<{ kind: 'max' | 'min'; x: number; y: number }>;
}

export function analyzeCubic(a: number, b: number, c: number, d: number): CubicAnalysis {
  return solve<CubicAnalysis>('cubic', { a, b, c, d });
}

export interface ProjectileResult {
  vx: number;
  vy: number;
  flightTime: number;
  maxHeight: number;
  range: number;
  positionAt: (t: number) => { x: number; y: number; vx: number; vy: number };
}

export function computeProjectileMotion(
  v0: number,
  angleDeg: number,
  g = 9.81,
  h0 = 0
): ProjectileResult {
  const res = solve<{ vx: number; vy: number; flightTime: number; maxHeight: number; range: number }>(
    'projectile',
    { v0, angleDeg, g, h0 }
  );
  const safeG = Math.max(0.1, g);
  const safeH0 = Math.max(0, h0);
  return {
    ...res,
    positionAt: (t: number) => {
      const tc = Math.max(0, Math.min(t, res.flightTime));
      return {
        x: res.vx * tc,
        y: Math.max(0, safeH0 + res.vy * tc - 0.5 * safeG * tc * tc),
        vx: res.vx,
        vy: res.vy - safeG * tc,
      };
    },
  };
}

export interface HarmonicOscillatorState {
  omega: number;
  period: number;
  frequency: number;
  x: number;
  v: number;
  a: number;
  kineticEnergy: number;
  potentialEnergy: number;
  totalEnergy: number;
}

export function computeSpringHarmonic(
  massKg: number,
  stiffnessK: number,
  amplitudeM: number,
  phaseRad: number,
  tSec: number
): HarmonicOscillatorState {
  return solve<HarmonicOscillatorState>('spring_harmonic', {
    massKg,
    stiffnessK,
    amplitudeM,
    phaseRad,
    tSec,
  });
}

export interface OhmsCircuitResult {
  rTotal: number;
  currentTotal: number;
  powerTotal: number;
  v1: number;
  v2: number;
  i1: number;
  i2: number;
}

export function computeOhmsCircuit(
  voltageV: number,
  r1Ohm: number,
  r2Ohm: number,
  mode: 'series' | 'parallel'
): OhmsCircuitResult {
  return solve<OhmsCircuitResult>('ohms_circuit', { voltageV, r1Ohm, r2Ohm, mode });
}

export interface ThinLensResult {
  dPrimeCm: number | null;
  magnification: number | null;
  isReal: boolean;
  isInverted: boolean;
  atFocus: boolean;
}

export function computeThinLens(focalLengthCm: number, objectDistCm: number): ThinLensResult {
  return solve<ThinLensResult>('thin_lens', { focalLengthCm, objectDistCm });
}

export type PureSolidKind = 'cube' | 'pyramid' | 'prism' | 'cylinder' | 'cone' | 'sphere';

export function computeSolidGeometry(
  kind: PureSolidKind,
  radiusOrSide: number,
  height = radiusOrSide
): { volume: number; surfaceArea: number } {
  const res = solve<{ volume: number; surfaceArea: number }>('solid_geometry', {
    kind,
    radiusOrSide,
    height,
  });
  return { volume: res.volume, surfaceArea: res.surfaceArea };
}
