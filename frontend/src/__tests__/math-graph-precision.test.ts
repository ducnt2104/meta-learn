import { describe, expect, it } from 'vitest';
import {
  centralDiffDerivative,
  cleanZero,
  findFunctionRootsAndExtrema,
  snapWorldX,
} from '@/components/labs/labMath';
import { compileMathFn } from '@/components/InteractiveGraphBlock';
import { getWasmSync } from '@/lib/wasmRuntime';

describe('Wave 2B — Math Graph Precision, Magnetic Snap & Tangent Roots', () => {
  describe('cleanZero', () => {
    it('eliminates -0, -0.00, and sub-epsilon noise while preserving regular numbers', () => {
      const z1 = cleanZero(-0);
      expect(Object.is(z1, 0)).toBe(true);
      expect(Object.is(z1, -0)).toBe(false);

      const z2 = cleanZero(-1e-12);
      expect(Object.is(z2, 0)).toBe(true);

      const z3 = cleanZero(Number((-0.001).toFixed(2)));
      expect(Object.is(z3, 0)).toBe(true);

      expect(cleanZero(0)).toBe(0);
      expect(cleanZero(Number.NaN)).toBe(0);
      expect(cleanZero(Number.POSITIVE_INFINITY)).toBe(0);
      expect(cleanZero(2.5)).toBe(2.5);
      expect(cleanZero(-2.5)).toBe(-2.5);
    });
  });

  describe('snapWorldX magnetic grid & priority snapping', () => {
    it('snaps near 2.0 (including 1.98 on [-4, 4]) cleanly to 2.0', () => {
      expect(snapWorldX(1.98, 8)).toBe(2);
      expect(snapWorldX(2.04, 8)).toBe(2);
      expect(snapWorldX(2.0, 8)).toBe(2);
      expect(snapWorldX(1.981, 8, [0])).toBe(2);
    });

    it('snaps near 0 to positive zero (never -0)', () => {
      const s = snapWorldX(-0.05, 8);
      expect(Object.is(s, 0)).toBe(true);
    });

    it('prioritizes detected roots/extrema (span * 0.018) over integer/half/0.1 steps', () => {
      // On span = 8, special tol = 0.144, int tol = 0.128, half tol = 0.08
      expect(snapWorldX(1.48, 8, [1.41])).toBe(1.41);
      expect(snapWorldX(1.96, 8, [1.92])).toBe(1.92);
    });

    it('snaps to nearest 0.5 within span * 0.010 and quantizes elsewhere to 0.1', () => {
      // Span = 8 -> half tol = 0.08
      expect(snapWorldX(1.53, 8)).toBe(1.5);
      expect(snapWorldX(1.45, 8)).toBe(1.5);
      // Outside integer (0.128) & half (0.08) tolerances -> 0.1 step
      expect(snapWorldX(1.24, 8)).toBe(1.2);
      expect(snapWorldX(1.33, 8)).toBe(1.3);
    });

    it('preserves continuous 0.01 precision when Shift freeDrag is active', () => {
      expect(snapWorldX(1.98, 8, [0, 2], true)).toBe(1.98);
      expect(snapWorldX(1.984, 8, [2], true)).toBe(1.98);
      const negZeroFree = snapWorldX(-0.001, 8, [], true);
      expect(Object.is(negZeroFree, 0)).toBe(true);
    });
  });

  describe('Pure TS tangent-root & derivative analyzer (InteractiveGraphBlock & MathCalculusEngine)', () => {
    it('detects even-multiplicity tangent roots for x^2, -x^2, (x-1)^2, x^4, and 1 - cos(x)', () => {
      const sq = findFunctionRootsAndExtrema((x) => x * x, -4, 4);
      expect(sq.roots).toEqual([0]);
      expect(Object.is(sq.roots[0], 0)).toBe(true);
      expect(sq.extrema).toHaveLength(1);
      expect(sq.extrema[0]).toEqual({ kind: 'min', x: 0, y: 0 });
      expect(centralDiffDerivative((x) => x * x, 2.0)).toBeCloseTo(4.0, 6);

      const negSq = findFunctionRootsAndExtrema((x) => -x * x, -4, 4);
      expect(negSq.roots).toEqual([0]);
      expect(negSq.extrema[0]).toEqual({ kind: 'max', x: 0, y: 0 });

      const shifted = findFunctionRootsAndExtrema((x) => (x - 1) ** 2, -4, 4);
      expect(shifted.roots).toEqual([1]);

      const quartic = findFunctionRootsAndExtrema((x) => x ** 4, -4, 4);
      expect(quartic.roots).toEqual([0]);

      const trig = findFunctionRootsAndExtrema((x) => 1 - Math.cos(x), -4, 4);
      expect(trig.roots).toEqual([0]);

      // Right-endpoint root check
      const endpoints = findFunctionRootsAndExtrema((x) => x * x - 4, -2, 2);
      expect(endpoints.roots).toEqual([-2, 2]);
    });

    it('compiles unary minus exponentiation expressions cleanly in InteractiveGraphBlock', () => {
      const fnNegSq = compileMathFn('-x^2', []);
      expect(fnNegSq).not.toBeNull();
      expect(fnNegSq!(2, {})).toBe(-4);
      expect(fnNegSq!(0, {})).toBe(-0);

      const fnCos = compileMathFn('1 - cos(x)', []);
      expect(fnCos).not.toBeNull();
      expect(fnCos!(0, {})).toBeCloseTo(0, 10);
    });
  });

  describe('Rebuilt WASM math_fn_scene integration', () => {
    it('reports exact root 0, x0=2, f(2)=4, f\'(2)=4 and on-canvas M(2; 4) tag for f(x) = x^2', () => {
      const raw = getWasmSync().lab_math_fn_2d3d_frame_json(
        JSON.stringify({
          view_mode: '2d',
          expr: 'a * x^2',
          params: { a: 1 },
          x_min: -4,
          x_max: 4,
          x0: 2.0,
        })
      );
      const parsed = JSON.parse(raw) as {
        cmds: Array<{ op: string; text?: string }>;
        hud: {
          x0: number;
          y0: number;
          slope: number;
          roots: number[];
          extrema: Array<{ kind: string; x: number; y: number }>;
        };
      };

      expect(parsed.hud.roots).toHaveLength(1);
      expect(parsed.hud.roots[0]).toBeCloseTo(0, 4);
      expect(Object.is(parsed.hud.roots[0], -0)).toBe(false);
      expect(parsed.hud.x0).toBe(2);
      expect(parsed.hud.y0).toBe(4);
      expect(parsed.hud.slope).toBe(4);
      expect(parsed.hud.extrema).toHaveLength(1);
      expect(parsed.hud.extrema[0]).toEqual({ kind: 'min', x: 0, y: 0 });
      expect(parsed.cmds.some((c) => c.op === 'text' && c.text === 'M(2; 4)')).toBe(true);
    });

    it('detects tangent roots in WASM for -x^2, (x-1)^2, x^4, and 1 - cos(x)', () => {
      const cases: Array<{ expr: string; expectedRoot: number }> = [
        { expr: '-x^2', expectedRoot: 0 },
        { expr: '(x - 1)^2', expectedRoot: 1 },
        { expr: 'x^4', expectedRoot: 0 },
        { expr: '1 - cos(x)', expectedRoot: 0 },
      ];
      for (const tc of cases) {
        const parsed = JSON.parse(
          getWasmSync().lab_math_fn_2d3d_frame_json(
            JSON.stringify({
              view_mode: '2d',
              expr: tc.expr,
              x_min: -4,
              x_max: 4,
              x0: 0,
            })
          )
        ) as { hud: { roots: number[] } };
        expect(parsed.hud.roots, `${tc.expr} root count`).toHaveLength(1);
        expect(parsed.hud.roots[0], `${tc.expr} root value`).toBeCloseTo(tc.expectedRoot, 2);
      }
    });
  });
});
