/**
 * Synchronous low-latency bridge from 2D/3D Lab Engines & Library Search to `wasm-core`
 * (`sim_compute`, `sim_eval_f32`, `search_index_build`, `search_index_query`).
 * Uses `getWasmSync()` directly (initialized before React mount in `main.tsx` and
 * synchronously in Node/Vitest via `wasmRuntime.ts`).
 */
import { getWasmSync, initWasmMain } from '@/lib/wasmRuntime';

export async function ensureLabWasmLoaded() {
  return initWasmMain();
}

export function simEvalF32Sync(
  engineId: string,
  params: Record<string, unknown>,
): Float32Array | null {
  try {
    const out = getWasmSync().sim_eval_f32(engineId, JSON.stringify(params));
    return out && out.length > 0 ? out : null;
  } catch {
    return null;
  }
}

export function simComputeSync<T = Record<string, unknown>>(
  engineId: string,
  params: Record<string, unknown>,
): T | null {
  try {
    const raw = getWasmSync().sim_compute(engineId, JSON.stringify(params));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T & { error?: string };
    if (parsed && typeof parsed === 'object' && 'error' in parsed && parsed.error) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function buildLabsWasmSearchIndex(docs: unknown[]): Promise<boolean> {
  try {
    const mod = await initWasmMain();
    mod.search_index_build('labs_v3', JSON.stringify(docs));
    return true;
  } catch {
    return false;
  }
}

export function queryLabsWasmSearchIndex(
  query: string,
  filters: { subject?: string; grade?: string; engine_type?: string; difficulty?: string },
  limit = 500,
): { ids: string[]; elapsedUs: number } | null {
  try {
    const raw = getWasmSync().search_index_query('labs_v3', query, JSON.stringify(filters), limit);
    const parsed = JSON.parse(raw) as {
      results?: Array<{ id: string }>;
      elapsed_us?: number;
    };
    if (!Array.isArray(parsed.results)) return null;
    return {
      ids: parsed.results.map((r) => r.id),
      elapsedUs: parsed.elapsed_us ?? 0,
    };
  } catch {
    return null;
  }
}
