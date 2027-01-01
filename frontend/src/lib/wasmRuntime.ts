import * as wasmMod from '@/wasm-pkg/wasm_core';

export type WasmCoreExports = typeof wasmMod;

let initialized = false;
let initPromise: Promise<WasmCoreExports> | null = null;
let backgroundWarmupStarted = false;
const readyListeners = new Set<(ready: boolean) => void>();

interface NodeProcessLike {
  versions?: { node?: string };
  getBuiltinModule?: (id: string) => unknown;
}

function notifyReady(): void {
  for (const fn of readyListeners) {
    try {
      fn(true);
    } catch {
      // isolate subscriber errors
    }
  }
}

function tryInitSyncInNode(): boolean {
  if (initialized) return true;
  const proc = (globalThis as unknown as { process?: NodeProcessLike }).process;
  if (!proc?.versions?.node || typeof proc.getBuiltinModule !== 'function') {
    return false;
  }
  try {
    const fs = proc.getBuiltinModule('node:fs') as
      | { readFileSync: (p: string) => Uint8Array }
      | undefined;
    const urlMod = proc.getBuiltinModule('node:url') as
      | { fileURLToPath: (u: URL) => string }
      | undefined;
    if (!fs || !urlMod) return false;
    const wasmUrl = new URL('../wasm-pkg/wasm_core_bg.wasm', import.meta.url);
    const bytes = fs.readFileSync(urlMod.fileURLToPath(wasmUrl));
    wasmMod.initSync({ module: bytes });
    initialized = true;
    notifyReady();
    return true;
  } catch (err) {
    console.warn('[MetaLearn WASM] Node initSync failed:', err);
    return false;
  }
}

/**
 * Returns initialized `wasm-core` exports synchronously.
 * Callers running during Frame-1 boot MUST check `isWasmMainReady()` first
 * and provide a fast pure-TS fallback while WASM streams in the background.
 */
export function getWasmSync(): WasmCoreExports {
  if (!initialized) {
    tryInitSyncInNode();
  }
  return wasmMod;
}

export function getWasmIfReady(): WasmCoreExports | null {
  return isWasmMainReady() ? wasmMod : null;
}

export function isWasmMainReady(): boolean {
  if (!initialized) {
    tryInitSyncInNode();
  }
  return initialized;
}

export function subscribeWasmMainReady(cb: (ready: boolean) => void): () => void {
  if (isWasmMainReady()) {
    try {
      cb(true);
    } catch {
      // ignore
    }
    return () => {};
  }
  readyListeners.add(cb);
  return () => {
    readyListeners.delete(cb);
  };
}

/**
 * Initializes the main-thread `wasm-core` instance via streaming instantiation in Browser
 * or `initSync` in Node/Vitest. Safe to call multiple times (idempotent singleton).
 */
export async function initWasmMain(): Promise<WasmCoreExports> {
  if (initialized) return wasmMod;
  if (tryInitSyncInNode()) return wasmMod;
  if (initPromise) return initPromise;

  initPromise = wasmMod
    .default()
    .then(() => {
      initialized = true;
      notifyReady();
      return wasmMod;
    })
    .catch((err) => {
      initPromise = null;
      throw err;
    });

  return initPromise;
}

/**
 * Schedules non-blocking background warmup for main-thread WASM after Frame-1 paint.
 * Safe to call repeatedly; runs at most once per page load and never throws.
 */
export function warmUpWasmMainBackground(): void {
  if (backgroundWarmupStarted || initialized) return;
  if (tryInitSyncInNode()) return;
  backgroundWarmupStarted = true;

  const run = () => {
    void initWasmMain().catch(() => {
      // Single quiet retry after transient network hiccup; JS fallback remains active.
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          void initWasmMain().catch(() => {});
        }, 1200);
      }
    });
  };

  if (typeof window === 'undefined') {
    run();
    return;
  }

  const idleWin = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  };
  if (typeof idleWin.requestIdleCallback === 'function') {
    idleWin.requestIdleCallback(run, { timeout: 600 });
  } else {
    window.setTimeout(run, 60);
  }
}
