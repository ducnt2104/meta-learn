/**
 * Hardware-Aware Transparent Local AI Engine.
 * Probes WebGPU, RAM (deviceMemory), CPU cores, and storage quota safely without crashing weak devices.
 * Provides 3 user-selectable execution modes (`auto` | `local` | `cloud`) and fast offline study helpers
 * with automatic graceful fallback to Cloud SSE endpoints.
 */

import { ocrFixStream } from './api';
import { getInstalledPackMeta } from './localAssetCache';
import { getWasmSync } from './wasmRuntime';
import type { CognitiveLevel } from '@/types';

export type LocalAiMode = 'auto' | 'local' | 'cloud';
export type HardwareTier = 'high' | 'standard' | 'light';
export type ExecutionRoute = 'tier0_local' | 'tier1_local_pack' | 'tier2_cloud_sse';

const MODE_STORAGE_KEY = 'ml_local_ai_mode_v1';

export interface DeviceHardwareProfile {
  hasWebGpu: boolean;
  gpuAdapterName: string | null;
  deviceMemoryGb: number | null;
  cpuCores: number;
  storageQuotaMb: number | null;
  tier: HardwareTier;
  summaryVi: string;
  recommendedMode: LocalAiMode;
}

interface NavigatorExtended {
  gpu?: {
    requestAdapter?: () => Promise<{ name?: string; info?: { description?: string; vendor?: string } } | null>;
  };
  deviceMemory?: number;
  hardwareConcurrency?: number;
  storage?: StorageManager;
}

let cachedModeMem: LocalAiMode = 'auto';

export function getLocalAiMode(): LocalAiMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(MODE_STORAGE_KEY);
      if (raw === 'auto' || raw === 'local' || raw === 'cloud') {
        cachedModeMem = raw;
        return raw;
      }
    }
  } catch {
    // ignore storage errors
  }
  return cachedModeMem;
}

export function setLocalAiMode(mode: LocalAiMode): void {
  cachedModeMem = mode;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MODE_STORAGE_KEY, mode);
    }
  } catch {
    // ignore
  }
}

/**
 * Safely probes device hardware capabilities (WebGPU, RAM, CPU cores, storage estimate).
 * Guaranteed never to throw on legacy browsers, restricted contexts, or low-RAM phones.
 */
export async function probeDeviceHardware(
  overrideNav?: Partial<{
    hasWebGpu: boolean;
    gpuAdapterName: string | null;
    deviceMemoryGb: number | null;
    cpuCores: number;
    storageQuotaMb: number | null;
  }>
): Promise<DeviceHardwareProfile> {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as NavigatorExtended;

  let hasWebGpu = overrideNav?.hasWebGpu ?? false;
  let gpuAdapterName: string | null = overrideNav?.gpuAdapterName ?? null;
  if (overrideNav?.hasWebGpu === undefined && nav.gpu?.requestAdapter) {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) {
        hasWebGpu = true;
        gpuAdapterName = adapter.info?.description || adapter.info?.vendor || adapter.name || 'GPU tăng tốc';
      }
    } catch {
      hasWebGpu = false;
    }
  }

  const deviceMemoryGb =
    overrideNav?.deviceMemoryGb !== undefined
      ? overrideNav.deviceMemoryGb
      : typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;

  const cpuCores =
    overrideNav?.cpuCores !== undefined
      ? overrideNav.cpuCores
      : typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : 4;

  let storageQuotaMb: number | null = overrideNav?.storageQuotaMb ?? null;
  if (storageQuotaMb === null && nav.storage?.estimate) {
    try {
      const est = await nav.storage.estimate();
      if (typeof est.quota === 'number' && est.quota > 0) {
        storageQuotaMb = Math.round(est.quota / (1024 * 1024));
      }
    } catch {
      storageQuotaMb = null;
    }
  }

  const hwRes = JSON.parse(
    getWasmSync().local_ai_hardware_and_route_json(
      'classify_hardware',
      JSON.stringify({
        has_web_gpu: hasWebGpu,
        device_memory_gb: deviceMemoryGb,
        cpu_cores: cpuCores,
      })
    )
  ) as { tier: HardwareTier; summaryVi: string; recommendedMode: LocalAiMode };

  return {
    hasWebGpu,
    gpuAdapterName,
    deviceMemoryGb,
    cpuCores,
    storageQuotaMb,
    tier: hwRes.tier,
    summaryVi: hwRes.summaryVi,
    recommendedMode: hwRes.recommendedMode,
  };
}

/**
 * Decides the safest execution route for a task based on user mode, hardware tier,
 * network connectivity, and whether optional local packs are installed.
 */
export function resolveExecutionRoute(
  task: 'parse' | 'ocr_fix' | 'deep_explain' | 'bloom_tag' | 'summary',
  hardware: Pick<DeviceHardwareProfile, 'tier'>,
  mode: LocalAiMode = getLocalAiMode(),
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true
): ExecutionRoute {
  const res = JSON.parse(
    getWasmSync().local_ai_hardware_and_route_json(
      'resolve_route',
      JSON.stringify({
        task,
        tier: hardware.tier,
        mode,
        is_online: isOnline,
        has_offline_pack: Boolean(getInstalledPackMeta('offline_study_pack')),
      })
    )
  ) as { route: ExecutionRoute };
  return res.route;
}

export function normalizeOcrTextLocal(rawText: string, subjectHint = ''): string {
  if (!rawText) return '';
  return getWasmSync().local_ai_normalize_ocr(rawText, subjectHint);
}

export function suggestBloomLevelLocal(
  content: string,
  questionType: string = 'MCQ_SINGLE'
): CognitiveLevel {
  return getWasmSync().local_ai_suggest_bloom(content || '', questionType) as CognitiveLevel;
}

export function generateStudySummaryLocal(text: string, maxPoints = 6): string[] {
  return JSON.parse(getWasmSync().local_ai_summary_json(text || '', maxPoints)) as string[];
}

export function generateFlashcardsLocal(
  questions: Array<{ content: string; options?: string[]; correct_index?: number | null; explanation?: string; accepted_answers?: string[] }>
): Array<{ front: string; back: string }> {
  return JSON.parse(
    getWasmSync().local_ai_flashcards_json(JSON.stringify(questions || []))
  ) as Array<{ front: string; back: string }>;
}

/**
 * Smart OCR text normalizer: runs instant local cleanup first, then optionally streams
 * Cloud SSE LaTeX/OCR repair when route resolves to `tier2_cloud_sse` (with safe fallback).
 */
export async function normalizeOcrTextSmart(
  rawText: string,
  options: {
    subject?: string;
    isTwoColumn?: boolean;
    deep?: boolean;
    hardware?: Pick<DeviceHardwareProfile, 'tier'>;
    mode?: LocalAiMode;
  } = {},
  onDelta?: (partialText: string) => void,
  signal?: AbortSignal
): Promise<{ text: string; route: ExecutionRoute }> {
  const localCleaned = normalizeOcrTextLocal(rawText, options.subject || '');
  const hw = options.hardware || { tier: 'standard' as HardwareTier };
  const route = resolveExecutionRoute('ocr_fix', hw, options.mode);

  if (route !== 'tier2_cloud_sse' || !localCleaned.trim()) {
    return { text: localCleaned, route };
  }

  let acc = '';
  let finalDoneText = '';
  try {
    await ocrFixStream(
      {
        text: localCleaned,
        subject: options.subject,
        is_two_column: options.isTwoColumn,
        deep: options.deep,
      },
      (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as { delta?: string; text?: string };
          if (ev.event === 'chunk' && typeof parsed.delta === 'string') {
            acc += parsed.delta;
            onDelta?.(acc);
          } else if (ev.event === 'done' && typeof parsed.text === 'string' && parsed.text.trim()) {
            finalDoneText = parsed.text.trim();
          }
        } catch {
          // ignore non-JSON frame
        }
      },
      signal
    );
    return { text: finalDoneText || acc || localCleaned, route: 'tier2_cloud_sse' };
  } catch {
    return { text: localCleaned, route: 'tier0_local' };
  }
}
