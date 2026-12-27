import { getWasmSync } from './wasmRuntime';

function fillRandomBytes(buf: Uint8Array): void {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
    return;
  }
  for (let i = 0; i < buf.length; i += 1) {
    buf[i] = Math.floor(Math.random() * 256);
  }
}

export function generateUuidV7(nowMs?: number): string {
  const bytes = new Uint8Array(16);
  fillRandomBytes(bytes);
  const ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  return getWasmSync().uuidv7_generate_wasm(ts, bytes);
}

export function extractUuidV7TimestampMs(uuid: string): number | null {
  if (typeof uuid !== 'string') return null;
  const ts = getWasmSync().uuidv7_extract_ts_wasm(uuid);
  return ts < 0 ? null : ts;
}

export function isValidUuidV7(uuid: string): boolean {
  return typeof uuid === 'string' && getWasmSync().uuidv7_is_valid_wasm(uuid);
}

export function _resetUuidV7StateForTests(): void {
  getWasmSync().uuidv7_reset_state_wasm();
}
