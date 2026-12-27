import { getWasmSync } from '@/lib/wasmRuntime';

export function evalLabExpr(expr: string | number, vars: Record<string, number>): number {
  if (typeof expr === 'number') return expr;
  const trimmed = expr.trim();
  if (!trimmed) return Number.NaN;
  const val = getWasmSync().labs_eval_expr(trimmed, JSON.stringify(vars || {}));
  return Number.isFinite(val) ? val : Number.NaN;
}

export function formatLabNumber(val: number, precision = 2): string {
  if (!Number.isFinite(val)) return '—';
  if (Math.abs(val) >= 1e5 || (Math.abs(val) > 0 && Math.abs(val) < 1e-3)) {
    return val.toExponential(Math.max(1, precision));
  }
  const rounded = Number(val.toFixed(precision));
  return Object.is(rounded, -0) ? '0' : rounded.toString();
}
