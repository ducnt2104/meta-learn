import * as wasmMod from '@/wasm-pkg/wasm_core';

export type WasmCoreExports = typeof wasmMod;

let initialized = false;
let initPromise: Promise<WasmCoreExports> | null = null;

interface NodeProcessLike {
  versions?: { node?: string };
  getBuiltinModule?: (id: string) => unknown;
}

function tryInitSyncInNode(): boolean {
  if (initialized) return true;
  const proc = (globalThis as unknown as { process?: NodeProcessLike }).process;
  if (!proc?.versions?.node || typeof proc.getBuiltinModule !== 'function') {
    return false;
  }
  try {
    const fs = proc.getBuiltinModule('node:fs') as { readFileSync: (p: string) => Uint8Array } | undefined;
    const urlMod = proc.getBuiltinModule('node:url') as { fileURLToPath: (u: URL) => string } | undefined;
    if (!fs || !urlMod) return false;
    const wasmUrl = new URL('../wasm-pkg/wasm_core_bg.wasm', import.meta.url);
    const bytes = fs.readFileSync(urlMod.fileURLToPath(wasmUrl));
    wasmMod.initSync({ module: bytes });
    initialized = true;
    return true;
  } catch (err) {
    console.warn('[MetaLearn WASM] Node initSync failed:', err);
    return false;
  }
}

/**
 * Returns initialized `wasm-core` exports synchronously.
 * - In Node/Vitest: transparently runs `initSync` on first access (0ms async overhead).
 * - In Browser: `main.tsx` awaits `initWasmMain()` before importing `App.tsx`, so it is ready synchronously.
 */
export function getWasmSync(): WasmCoreExports {
  if (!initialized) {
    tryInitSyncInNode();
  }
  return wasmMod;
}

export function isWasmMainReady(): boolean {
  if (!initialized) {
    tryInitSyncInNode();
  }
  return initialized;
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
      return wasmMod;
    })
    .catch((err) => {
      initPromise = null;
      throw err;
    });

  return initPromise;
}
