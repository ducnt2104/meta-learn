/**
 * Deterministic fixed-timestep & finite-safe mathematics utilities for Interactive 2D/3D Labs.
 * Guarantees zero NaN / ±Infinity propagation on extreme or malformed slider inputs.
 */

export function isFiniteNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function sanitizeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Eliminates `-0` and sub-epsilon floating noise so `-0.00` never leaks into HUDs or labels.
 */
export function cleanZero(n: number, eps = 1e-9): number {
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n) < eps ? 0 : n;
}

/**
 * Magnetic world-X coordinate snapping for interactive math graph probes & vertex handles.
 * - When `freeDrag` (Shift held) is true: preserves continuous `0.01` precision.
 * - Otherwise applies priority magnetic snapping:
 *   (1) nearest detected root/extremum within `span * 0.018`
 *   (2) nearest integer within `span * 0.016`
 *   (3) nearest `0.5` within `span * 0.010`
 *   (4) `0.1` step quantization
 */
export function snapWorldX(
  rawX: number,
  span: number,
  specialXs?: readonly number[],
  freeDrag = false
): number {
  const x = sanitizeFinite(rawX, 0);
  if (freeDrag) {
    return cleanZero(Number(x.toFixed(2)));
  }

  const safeSpan = Math.max(1e-6, Math.abs(sanitizeFinite(span, 8)));

  // Priority 1: nearest detected root / extremum
  if (specialXs && specialXs.length > 0) {
    const specialTol = safeSpan * 0.018;
    let bestSpecial: number | null = null;
    let bestDist = Infinity;
    for (const sp of specialXs) {
      if (!Number.isFinite(sp)) continue;
      const dist = Math.abs(x - sp);
      if (dist <= specialTol && dist < bestDist) {
        bestDist = dist;
        bestSpecial = sp;
      }
    }
    if (bestSpecial !== null) {
      return cleanZero(bestSpecial);
    }
  }

  // Priority 2: nearest integer
  const nearestInt = Math.round(x);
  if (Math.abs(x - nearestInt) <= safeSpan * 0.016) {
    return cleanZero(nearestInt);
  }

  // Priority 3: nearest 0.5
  const nearestHalf = Math.round(x * 2) / 2;
  if (Math.abs(x - nearestHalf) <= safeSpan * 0.01) {
    return cleanZero(nearestHalf);
  }

  // Priority 4: 0.1 step quantization
  return cleanZero(Math.round(x * 10) / 10);
}

/**
 * High-accuracy central-difference derivative (`h = 1e-6` default) with one-sided fallback.
 */
export function centralDiffDerivative(
  fn: (x: number) => number,
  x0: number,
  h = 1e-6
): number {
  if (!Number.isFinite(x0)) return 0;
  const step = Math.max(1e-8, Math.abs(sanitizeFinite(h, 1e-6)));
  const yp = fn(x0 + step);
  const ym = fn(x0 - step);
  if (Number.isFinite(yp) && Number.isFinite(ym)) {
    return cleanZero((yp - ym) / (2 * step));
  }
  const y0 = fn(x0);
  if (Number.isFinite(yp) && Number.isFinite(y0)) {
    return cleanZero((yp - y0) / step);
  }
  if (Number.isFinite(ym) && Number.isFinite(y0)) {
    return cleanZero((y0 - ym) / step);
  }
  return 0;
}

export interface FunctionExtremum {
  kind: 'max' | 'min';
  x: number;
  y: number;
}

export interface FunctionRootsAndExtrema {
  roots: number[];
  extrema: FunctionExtremum[];
}

function bisectRootTs(
  loIn: number,
  hiIn: number,
  floIn: number,
  fn: (x: number) => number
): number {
  let lo = loIn;
  let hi = hiIn;
  let flo = floIn;
  for (let i = 0; i < 32; i++) {
    const mid = 0.5 * (lo + hi);
    const fm = fn(mid);
    if (!Number.isFinite(fm)) break;
    if (Math.abs(fm) < 1e-13) return mid;
    if (flo * fm <= 0) {
      hi = mid;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return 0.5 * (lo + hi);
}

function refineAbsMinTs(
  aIn: number,
  bIn: number,
  fn: (x: number) => number
): { x: number; y: number } {
  let a = Math.min(aIn, bIn);
  let b = Math.max(aIn, bIn);
  const invPhi = 0.6180339887498949;
  const invPhi2 = 0.3819660112501051;

  let bestX = 0.5 * (a + b);
  let bestY = fn(bestX);
  for (const cand of [a, b]) {
    const y = fn(cand);
    if (Number.isFinite(y) && (!Number.isFinite(bestY) || Math.abs(y) < Math.abs(bestY))) {
      bestX = cand;
      bestY = y;
    }
  }
  if (Math.abs(b - a) < 1e-12) return { x: bestX, y: bestY };

  let c = a + invPhi2 * (b - a);
  let d = a + invPhi * (b - a);
  let fc = fn(c);
  let fd = fn(d);

  if (Number.isFinite(fc) && Number.isFinite(fd)) {
    for (let i = 0; i < 40; i++) {
      if (Math.abs(fc) <= Math.abs(fd)) {
        b = d;
        d = c;
        fd = fc;
        c = a + invPhi2 * (b - a);
        fc = fn(c);
        if (!Number.isFinite(fc)) break;
      } else {
        a = c;
        c = d;
        fc = fd;
        d = a + invPhi * (b - a);
        fd = fn(d);
        if (!Number.isFinite(fd)) break;
      }
    }
    const mid = 0.5 * (a + b);
    const fmid = fn(mid);
    if (Number.isFinite(fmid) && (!Number.isFinite(bestY) || Math.abs(fmid) < Math.abs(bestY))) {
      bestX = mid;
      bestY = fmid;
    }
  }
  return { x: bestX, y: bestY };
}

/**
 * Pure TypeScript parity analyzer for 2D math functions:
 * - Plateau-aware local extrema with golden-section refinement
 * - Sign-change roots (bisection), right-endpoint check, AND even-multiplicity tangent roots (`x^2`, `-x^2`, `(x-1)^2`, `x^4`, `1 - cos(x)`)
 * - Sorted, deduplicated within `0.05`, and sanitized via `cleanZero`
 */
export function findFunctionRootsAndExtrema(
  fn: (x: number) => number,
  xMin: number,
  xMax: number,
  samples = 240
): FunctionRootsAndExtrema {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax - xMin < 1e-6) {
    return { roots: [], extrema: [] };
  }
  const n = Math.max(24, Math.min(1000, Math.floor(samples)));
  const xs = new Array<number>(n);
  const ys = new Array<number>(n);
  const finiteYs: number[] = [];

  for (let i = 0; i < n; i++) {
    const x = xMin + ((xMax - xMin) * i) / (n - 1);
    const y = fn(x);
    xs[i] = x;
    ys[i] = Number.isFinite(y) && Math.abs(y) < 1e4 ? y : Number.NaN;
    if (Number.isFinite(ys[i])) finiteYs.push(ys[i]);
  }

  let ySpan = 10;
  if (finiteYs.length > 4) {
    finiteYs.sort((a, b) => a - b);
    const lo = finiteYs[Math.floor(finiteYs.length * 0.04)];
    const hi = finiteYs[Math.min(finiteYs.length - 1, Math.floor(finiteYs.length * 0.96))];
    ySpan = Math.max(1, hi - lo);
  }

  const jumpLimit = ySpan * 0.7;
  const dx = (xMax - xMin) / (n - 1);
  const tangentRootTol = 1e-3 * (1 + ySpan * 1e-2);
  const flatEps = 1e-9 * (1 + ySpan);
  const invPhi = 0.6180339887498949;
  const invPhi2 = 0.3819660112501051;

  // 1. Plateau-aware local extrema + golden-section refinement
  const extremaRaw: Array<{ kind: 'max' | 'min'; x: number; y: number }> = [];
  let idx = 1;
  while (idx + 1 < n && extremaRaw.length < 8) {
    const yCur = ys[idx];
    if (!Number.isFinite(yCur)) {
      idx += 1;
      continue;
    }
    let end = idx;
    while (end + 1 < n - 1 && Number.isFinite(ys[end + 1]) && Math.abs(ys[end + 1] - yCur) <= flatEps) {
      end += 1;
    }
    const yBefore = ys[idx - 1];
    const yAfter = ys[end + 1];
    if (
      Number.isFinite(yBefore) &&
      Number.isFinite(yAfter) &&
      Math.abs(yCur - yBefore) < jumpLimit &&
      Math.abs(yCur - yAfter) < jumpLimit
    ) {
      const isMax = yCur > yBefore + flatEps && yCur > yAfter + flatEps;
      const isMin = yCur < yBefore - flatEps && yCur < yAfter - flatEps;
      if (isMax || isMin) {
        let a = xs[idx - 1];
        let b = xs[end + 1];
        let c = a + invPhi2 * (b - a);
        let d = a + invPhi * (b - a);
        let fc = fn(c);
        let fd = fn(d);
        let ok = Number.isFinite(fc) && Number.isFinite(fd);
        if (ok) {
          for (let step = 0; step < 32; step++) {
            const pickLeft = isMin ? fc < fd : fc > fd;
            if (pickLeft) {
              b = d;
              d = c;
              fd = fc;
              c = a + invPhi2 * (b - a);
              fc = fn(c);
              if (!Number.isFinite(fc)) {
                ok = false;
                break;
              }
            } else {
              a = c;
              c = d;
              fc = fd;
              d = a + invPhi * (b - a);
              fd = fn(d);
              if (!Number.isFinite(fd)) {
                ok = false;
                break;
              }
            }
          }
        }
        if (ok) {
          const xStar = cleanZero(0.5 * (a + b));
          const yStar = fn(xStar);
          if (
            Number.isFinite(yStar) &&
            Math.abs(yStar - yBefore) < jumpLimit &&
            Math.abs(yStar - yAfter) < jumpLimit
          ) {
            const prev = extremaRaw[extremaRaw.length - 1];
            if (!prev || Math.abs(prev.x - xStar) > 0.04) {
              extremaRaw.push({ kind: isMax ? 'max' : 'min', x: xStar, y: cleanZero(yStar) });
            }
          }
        }
      }
    }
    idx = end + 1;
  }

  // 2. Collect root candidates
  const rawRoots: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    if (Number.isFinite(y0) && Number.isFinite(y1) && Math.abs(y1 - y0) < jumpLimit) {
      if (y0 * y1 < 0) {
        rawRoots.push(bisectRootTs(xs[i], xs[i + 1], y0, fn));
      } else if (Math.abs(y0) < 1e-4) {
        const leftOk = i === 0 || !Number.isFinite(ys[i - 1]) || Math.abs(y0) <= Math.abs(ys[i - 1]) + 1e-12;
        const rightOk = Math.abs(y0) <= Math.abs(y1) + 1e-12;
        if (leftOk && rightOk) {
          const leftX = i > 0 ? xs[i - 1] : xs[i];
          const refined = refineAbsMinTs(leftX, xs[i + 1], fn);
          rawRoots.push(Number.isFinite(refined.y) && Math.abs(refined.y) <= Math.abs(y0) ? refined.x : xs[i]);
        }
      }
    }
  }

  // Right endpoint check (x = xMax)
  const yLast = ys[n - 1];
  const yPrev = ys[n - 2];
  if (
    Number.isFinite(yLast) &&
    Math.abs(yLast) < 1e-4 &&
    (!Number.isFinite(yPrev) || Math.abs(yLast) <= Math.abs(yPrev) + 1e-12)
  ) {
    const refined = refineAbsMinTs(xs[n - 2], xs[n - 1], fn);
    if (Number.isFinite(refined.y) && Math.abs(refined.y) <= Math.abs(yLast) && Math.abs(refined.y) < 1e-4) {
      rawRoots.push(refined.x);
    } else {
      rawRoots.push(xs[n - 1]);
    }
  }

  // Tangent / even-multiplicity roots from local extrema
  for (const e of extremaRaw) {
    const yAtE = fn(e.x);
    const nearZero =
      (Number.isFinite(yAtE) && Math.abs(yAtE) <= tangentRootTol) || Math.abs(e.y) <= tangentRootTol;
    if (nearZero) {
      const lo = Math.max(xMin, e.x - dx * 1.5);
      const hi = Math.min(xMax, e.x + dx * 1.5);
      const refined = refineAbsMinTs(lo, hi, fn);
      if (Number.isFinite(refined.y) && Math.abs(refined.y) <= tangentRootTol) {
        rawRoots.push(cleanZero(refined.x));
      } else if (Number.isFinite(yAtE) && Math.abs(yAtE) <= tangentRootTol) {
        rawRoots.push(cleanZero(e.x));
      }
    }
  }

  // Sort & deduplicate within 0.05 (keeping lowest |f(r)|)
  rawRoots.sort((a, b) => a - b);
  const dedupRoots: number[] = [];
  for (const r of rawRoots) {
    const rc = cleanZero(r);
    if (dedupRoots.length > 0) {
      const last = dedupRoots[dedupRoots.length - 1];
      if (Math.abs(rc - last) <= 0.05) {
        const fNew = Math.abs(fn(rc));
        const fOld = Math.abs(fn(last));
        if (Number.isFinite(fNew) && (!Number.isFinite(fOld) || fNew < fOld)) {
          dedupRoots[dedupRoots.length - 1] = rc;
        }
        continue;
      }
    }
    if (dedupRoots.length < 12) {
      dedupRoots.push(rc);
    }
  }

  return {
    roots: dedupRoots.map((r) => cleanZero(Number(r.toFixed(2)))),
    extrema: extremaRaw.map((e) => ({
      kind: e.kind,
      x: cleanZero(Number(e.x.toFixed(2))),
      y: cleanZero(Number(e.y.toFixed(2))),
    })),
  };
}

export function clamp(value: number, min: number, max: number): number {
  const safeMin = sanitizeFinite(min, 0);
  const safeMax = sanitizeFinite(max, safeMin);
  const lo = Math.min(safeMin, safeMax);
  const hi = Math.max(safeMin, safeMax);
  if (!Number.isFinite(value)) return lo;
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}

export function safeDiv(
  num: number,
  den: number,
  fallback = 0,
  minAbsDen = 1e-9
): number {
  if (!Number.isFinite(num) || !Number.isFinite(den)) return fallback;
  if (Math.abs(den) < minAbsDen) return fallback;
  const out = num / den;
  return Number.isFinite(out) ? out : fallback;
}

export function safeSqrt(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return Math.sqrt(x);
}

export function safeLog(x: number, fallback = 0, minX = 1e-12): number {
  if (!Number.isFinite(x)) return fallback;
  const clamped = Math.max(minX, x);
  const out = Math.log(clamped);
  return Number.isFinite(out) ? out : fallback;
}

export function safeLog10(x: number, fallback = 0, minX = 1e-12): number {
  if (!Number.isFinite(x)) return fallback;
  const clamped = Math.max(minX, x);
  const out = Math.log10(clamped);
  return Number.isFinite(out) ? out : fallback;
}

export function safeAcos(x: number): number {
  return Math.acos(clamp(x, -1, 1));
}

export function safeAsin(x: number): number {
  return Math.asin(clamp(x, -1, 1));
}

export function safeTanDeg(deg: number, maxAbs = 1e4): number {
  if (!Number.isFinite(deg)) return 0;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  if (Math.abs(cos) < 1e-6) {
    const sinSign = Math.sin(rad) >= 0 ? 1 : -1;
    return sinSign * Math.abs(maxAbs);
  }
  const raw = Math.sin(rad) / cos;
  return clamp(raw, -Math.abs(maxAbs), Math.abs(maxAbs));
}

export function safeMod(x: number, period: number, fallback = 0): number {
  if (!Number.isFinite(x) || !Number.isFinite(period) || Math.abs(period) < 1e-9) {
    return fallback;
  }
  const p = Math.abs(period);
  const r = ((x % p) + p) % p;
  return Number.isFinite(r) ? r : fallback;
}

export type OdeDerivFn = (
  state: readonly number[],
  tOffset: number
) => readonly number[];

/**
 * 4th-order Runge-Kutta (RK4) fixed-step ODE integrator.
 * Preserves energy & phase accuracy far better than 1st-order Euler while sanitizing non-finite values.
 */
export function rk4Step(
  state: readonly number[],
  dt: number,
  derivFn: OdeDerivFn
): number[] {
  const n = state.length;
  const safeState = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    safeState[i] = sanitizeFinite(state[i], 0);
  }
  const h = sanitizeFinite(dt, 0);
  if (h === 0 || n === 0) return safeState;

  const k1 = derivFn(safeState, 0);

  const s2 = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    s2[i] = safeState[i] + 0.5 * h * sanitizeFinite(k1[i], 0);
  }
  const k2 = derivFn(s2, 0.5 * h);

  const s3 = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    s3[i] = safeState[i] + 0.5 * h * sanitizeFinite(k2[i], 0);
  }
  const k3 = derivFn(s3, 0.5 * h);

  const s4 = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    s4[i] = safeState[i] + h * sanitizeFinite(k3[i], 0);
  }
  const k4 = derivFn(s4, h);

  const next = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const val =
      safeState[i] +
      (h / 6) *
        (sanitizeFinite(k1[i], 0) +
          2 * sanitizeFinite(k2[i], 0) +
          2 * sanitizeFinite(k3[i], 0) +
          sanitizeFinite(k4[i], 0));
    next[i] = sanitizeFinite(val, safeState[i]);
  }
  return next;
}

export interface FixedTimestepOptions {
  fixedDt?: number;
  maxFrameDt?: number;
  maxSubSteps?: number;
}

/**
 * Deterministic fixed-timestep accumulator:
 * - Clamps raw frame delta to `<= maxFrameDt` (default 0.05s) preventing tab-switch explosion
 * - Steps simulation in exact `fixedDt` (default 1/60s) increments
 */
export class FixedTimestepStepper {
  readonly fixedDt: number;
  readonly maxFrameDt: number;
  readonly maxSubSteps: number;
  private accumulator = 0;
  private elapsed = 0;

  constructor(options: FixedTimestepOptions = {}) {
    this.fixedDt = clamp(options.fixedDt ?? 1 / 60, 1 / 240, 0.1);
    this.maxFrameDt = clamp(options.maxFrameDt ?? 0.05, this.fixedDt, 0.25);
    this.maxSubSteps = Math.max(1, Math.min(20, Math.floor(options.maxSubSteps ?? 6)));
  }

  get simTime(): number {
    return this.elapsed;
  }

  reset(initialTime = 0): void {
    this.accumulator = 0;
    this.elapsed = sanitizeFinite(initialTime, 0);
  }

  advance(
    rawFrameDtSec: number,
    onStep: (dt: number, simTime: number) => void
  ): number {
    const clampedFrame = clamp(sanitizeFinite(rawFrameDtSec, 0), 0, this.maxFrameDt);
    this.accumulator += clampedFrame;
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < this.maxSubSteps) {
      this.elapsed += this.fixedDt;
      this.accumulator -= this.fixedDt;
      onStep(this.fixedDt, this.elapsed);
      steps += 1;
    }
    if (steps === this.maxSubSteps && this.accumulator > this.fixedDt) {
      this.accumulator = 0;
    }
    return steps;
  }
}
