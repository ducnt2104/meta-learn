/// <reference lib="webworker" />

import * as wasmMod from '../wasm-pkg/wasm_core';

type WasmModule = typeof wasmMod;

interface WorkerRequest {
  id: number;
  fn: string;
  args: unknown[];
  binary?: boolean | 'f32' | 'u8' | 'u32' | 'raw' | 'number' | 'void';
}

let ready = false;
let initPromise: Promise<'wasm' | 'js'> | null = null;

async function ensureInit(): Promise<'wasm' | 'js'> {
  if (ready) return 'wasm';
  if (initPromise) return initPromise;
  initPromise = wasmMod
    .default()
    .then(() => {
      ready = true;
      return 'wasm' as const;
    })
    .catch(() => {
      initPromise = null;
      return 'js' as const;
    });
  return initPromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, fn, args, binary } = event.data;
  try {
    const mode = await ensureInit();
    if (fn === '__init__') {
      self.postMessage({ id, ok: true, mode, data: { mode } });
      return;
    }

    if (mode !== 'wasm') {
      self.postMessage({ id, ok: false, mode: 'js', error: 'WASM_UNAVAILABLE' });
      return;
    }

    const wasmFn = (wasmMod as unknown as Record<string, unknown>)[fn];
    if (typeof wasmFn !== 'function') {
      self.postMessage({ id, ok: false, mode: 'wasm', error: `UNKNOWN_FN:${fn}` });
      return;
    }

    if (binary === 'u32') {
      const rawOut = (wasmFn as (...a: unknown[]) => Uint32Array | ArrayLike<number>)(...args);
      const u32 =
        rawOut instanceof Uint32Array ? new Uint32Array(rawOut) : Uint32Array.from(rawOut || []);
      self.postMessage({ id, ok: true, mode: 'wasm', data: u32 }, [u32.buffer]);
      return;
    }

    if (binary === 'u8') {
      const rawOut = (wasmFn as (...a: unknown[]) => Uint8Array | ArrayLike<number>)(...args);
      const u8 =
        rawOut instanceof Uint8Array ? new Uint8Array(rawOut) : Uint8Array.from(rawOut || []);
      self.postMessage({ id, ok: true, mode: 'wasm', data: u8 }, [u8.buffer]);
      return;
    }

    if (binary === true || binary === 'f32') {
      const rawOut = (wasmFn as (...a: unknown[]) => Float32Array | ArrayLike<number>)(...args);
      const f32 =
        rawOut instanceof Float32Array ? new Float32Array(rawOut) : Float32Array.from(rawOut || []);
      self.postMessage({ id, ok: true, mode: 'wasm', data: f32 }, [f32.buffer]);
      return;
    }

    if (binary === 'raw' || binary === 'number') {
      const rawOut = (wasmFn as (...a: unknown[]) => unknown)(...args);
      self.postMessage({ id, ok: true, mode: 'wasm', data: rawOut });
      return;
    }

    if (binary === 'void') {
      (wasmFn as (...a: unknown[]) => void)(...args);
      self.postMessage({ id, ok: true, mode: 'wasm', data: null });
      return;
    }

    const resultStr = (wasmFn as (...a: unknown[]) => string)(...args);
    self.postMessage({ id, ok: true, mode: 'wasm', data: JSON.parse(resultStr) });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      mode: ready ? 'wasm' : 'js',
      error: err instanceof Error ? err.message : 'WORKER_ERROR',
    });
  }
};

export type { WasmModule };
