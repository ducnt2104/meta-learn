import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { evaluateAdaptiveFpsGuardWasm } from '@/lib/wasm';
import type { GraphicsTier } from '@/types';

export const GRAPHICS_TIER_STORAGE_KEY = 'metalearn_graphics_tier';
export const GRAPHICS_TIER_MANUAL_KEY = 'metalearn_graphics_tier_manual';
export const ULTRA_SMOOTH_STORAGE_KEY = 'metalearn_ultra_smooth_mode';

export interface GraphicsTierSpec {
  tier: GraphicsTier;
  name: string;
  shortLabel: string;
  description: string;
  maxParticles: number;
  enableBlur: boolean;
  enableTransitions: boolean;
  enableConfetti: boolean;
  enableTopAura: boolean;
  enableCanvasAmbient: boolean;
  targetFps: number;
}

export const GRAPHICS_TIER_SPECS: Record<GraphicsTier, GraphicsTierSpec> = {
  1: {
    tier: 1,
    name: 'Thấp (Siêu nhẹ)',
    shortLabel: 'Thấp',
    description:
      'Tắt hoàn toàn kính mờ, đổ bóng động, hạt nền và chuyển động. Tối ưu cho điện thoại yếu hoặc tiết kiệm pin tối đa.',
    maxParticles: 0,
    enableBlur: false,
    enableTransitions: false,
    enableConfetti: false,
    enableTopAura: false,
    enableCanvasAmbient: false,
    targetFps: 30,
  },
  2: {
    tier: 2,
    name: 'Gọn nhẹ',
    shortLabel: 'Gọn nhẹ',
    description:
      'Giữ chuyển đổi nút gọn nhẹ 60FPS, tắt kính mờ nặng để điện thoại tầm trung lướt mượt và mát máy.',
    maxParticles: 0,
    enableBlur: false,
    enableTransitions: true,
    enableConfetti: false,
    enableTopAura: false,
    enableCanvasAmbient: false,
    targetFps: 60,
  },
  3: {
    tier: 3,
    name: 'Trung bình (Cân bằng)',
    shortLabel: 'Trung bình',
    description:
      'Chuyển động mượt mà, phản hồi chọn đáp án tinh tế, hình nền động ổn định và pháo giấy nhẹ khi nộp bài.',
    maxParticles: 45,
    enableBlur: false,
    enableTransitions: true,
    enableConfetti: true,
    enableTopAura: true,
    enableCanvasAmbient: true,
    targetFps: 60,
  },
  4: {
    tier: 4,
    name: 'Cao',
    shortLabel: 'Cao',
    description:
      'Hiệu ứng kính mờ chiều sâu, nền động mượt mà và khung ánh kim nổi bật cho Top 1–3.',
    maxParticles: 120,
    enableBlur: true,
    enableTransitions: true,
    enableConfetti: true,
    enableTopAura: true,
    enableCanvasAmbient: true,
    targetFps: 60,
  },
  5: {
    tier: 5,
    name: 'Siêu nét (Tối đa)',
    shortLabel: 'Siêu nét',
    description:
      'Đầy đủ hiệu ứng đồ họa cao cấp siêu mượt, hạt nền tự động tạm dừng khi chuyển tab và hào quang Siêu Việt rực rỡ.',
    maxParticles: 240,
    enableBlur: true,
    enableTransitions: true,
    enableConfetti: true,
    enableTopAura: true,
    enableCanvasAmbient: true,
    targetFps: 120,
  },
};

export interface HardwareProbeInput {
  prefersReducedMotion: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  webglRenderer: string | null;
  isCoarsePointer?: boolean;
  viewportWidth?: number;
}

export interface HardwareProbeResult {
  recommendedTier: GraphicsTier;
  reason: string;
  renderer: string | null;
  cores: number;
  memoryGb: number | null;
  reducedMotion: boolean;
  probeDurationMs: number;
}

const SOFTWARE_RENDERER_REGEX =
  /swiftshader|llvmpipe|software|microsoft basic render|mesa offscreen|lavapipe/i;

const HIGH_END_GPU_REGEX =
  /rtx|radeon rx|apple m[1-9]|apple gpu|geforce gtx 1[6-9]|geforce gtx 2|geforce gtx 3|geforce gtx 4|arc a\d|adreno 7|immortalis|mali-g7[1-9]/i;

/**
 * Pure deterministic hardware tier recommendation (<1ms).
 * Used both at runtime and in automated unit tests.
 */
export function evaluateHardwareGraphicsTier(input: HardwareProbeInput): {
  recommendedTier: GraphicsTier;
  reason: string;
} {
  if (input.prefersReducedMotion) {
    return {
      recommendedTier: 1,
      reason: 'Hệ thống đang bật chế độ giảm chuyển động — ưu tiên Mức 1 (Siêu nhẹ).',
    };
  }
  const renderer = (input.webglRenderer || '').trim();
  if (renderer && SOFTWARE_RENDERER_REGEX.test(renderer)) {
    return {
      recommendedTier: 2,
      reason: 'Thiết bị dùng đồ họa cơ bản — tự động chọn Mức 2 (Nhẹ) để giữ thao tác ổn định.',
    };
  }
  const cores = Number.isFinite(input.hardwareConcurrency) ? input.hardwareConcurrency : 4;
  const mem =
    typeof input.deviceMemoryGb === 'number' && Number.isFinite(input.deviceMemoryGb)
      ? input.deviceMemoryGb
      : null;
  const isMobileViewport =
    Boolean(input.isCoarsePointer) ||
    (typeof input.viewportWidth === 'number' && input.viewportWidth > 0 && input.viewportWidth < 768);

  if (cores <= 2 || (mem !== null && mem <= 2)) {
    return {
      recommendedTier: 1,
      reason: 'Thiết bị cấu hình gọn nhẹ — tự động chọn Mức 1 (Siêu nhẹ) để giữ mượt 60FPS.',
    };
  }

  if (isMobileViewport || cores <= 4 || (mem !== null && mem <= 4)) {
    return {
      recommendedTier: 2,
      reason:
        'Chế độ Mobile-Lite tự động (Mức 2): tắt kính mờ & hạt nền để điện thoại lướt mượt 60FPS và mát máy.',
    };
  }

  if (cores >= 8 && (mem === null || mem >= 8) && renderer && HIGH_END_GPU_REGEX.test(renderer)) {
    return {
      recommendedTier: 5,
      reason: 'Thiết bị đồ họa mạnh — sẵn sàng cho Mức 5 (Tối đa siêu mượt).',
    };
  }

  if (cores >= 6 && (mem === null || mem >= 6) && renderer) {
    return {
      recommendedTier: 4,
      reason: 'Thiết bị xử lý tốt — đề xuất Mức 4 (Cao).',
    };
  }

  return {
    recommendedTier: 3,
    reason: 'Cấu hình ổn định — đề xuất Mức 3 (Cân bằng).',
  };
}

function detectWebglRendererQuick(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const gl =
      (canvas.getContext('webgl2', {
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl', { powerPreference: 'low-power' }) as WebGLRenderingContext | null);
    if (!gl) return null;
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    return renderer.trim() || null;
  } catch {
    return null;
  }
}

export function runDeviceHardwareProbe(): HardwareProbeResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prefersReducedMotion = Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const cores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  const navMem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory)
      : null;
  const memoryGb = navMem !== null && Number.isFinite(navMem) ? navMem : null;
  const isCoarsePointer = Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches
  );
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const webglRenderer =
    prefersReducedMotion || isCoarsePointer || viewportWidth < 768
      ? null
      : detectWebglRendererQuick();

  const evaluated = evaluateHardwareGraphicsTier({
    prefersReducedMotion,
    hardwareConcurrency: cores,
    deviceMemoryGb: memoryGb,
    webglRenderer,
    isCoarsePointer,
    viewportWidth,
  });

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    recommendedTier: evaluated.recommendedTier,
    reason: evaluated.reason,
    renderer: webglRenderer,
    cores,
    memoryGb,
    reducedMotion: prefersReducedMotion,
    probeDurationMs: Math.max(0, Math.round((t1 - t0) * 10) / 10),
  };
}

function clampTier(val: unknown): GraphicsTier | null {
  const n = Number(val);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return null;
}

function readStoredTier(): { tier: GraphicsTier; isManual: boolean } {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = clampTier(localStorage.getItem(GRAPHICS_TIER_STORAGE_KEY));
      const manual = localStorage.getItem(GRAPHICS_TIER_MANUAL_KEY) === '1';
      if (saved) return { tier: saved, isManual: manual };
    }
  } catch {
    // ignore storage errors
  }
  const prefersReduce = Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const isMobileOrCoarse = Boolean(
    typeof window !== 'undefined' &&
      ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        window.innerWidth < 768)
  );
  const cores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  if (prefersReduce || cores <= 2) {
    return { tier: 1, isManual: false };
  }
  if (isMobileOrCoarse || cores <= 4) {
    return { tier: 2, isManual: false };
  }
  return { tier: 3, isManual: false };
}

function readStoredUltraSmooth(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(ULTRA_SMOOTH_STORAGE_KEY) === '1';
    }
  } catch {
    // ignore
  }
  return false;
}

interface GraphicsContextValue {
  tier: GraphicsTier;
  spec: GraphicsTierSpec;
  isManualDefault: boolean;
  probeResult: HardwareProbeResult | null;
  savingDefault: boolean;
  ultraSmoothMode: boolean;
  autoThrottled: boolean;
  setUltraSmoothMode: (enabled: boolean) => void;
  setTierPreview: (tier: GraphicsTier) => void;
  saveAsDefaultTier: (tier: GraphicsTier) => Promise<void>;
  reDetectDeviceTier: () => void;
}

const GraphicsContext = createContext<GraphicsContextValue | null>(null);

export function GraphicsProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, updateProfile } = useAuth();
  const [initial] = useState(readStoredTier);
  const [tier, setTier] = useState<GraphicsTier>(initial.tier);
  const [isManualDefault, setIsManualDefault] = useState<boolean>(initial.isManual);
  const [probeResult, setProbeResult] = useState<HardwareProbeResult | null>(null);
  const [savingDefault, setSavingDefault] = useState(false);
  const [ultraSmoothMode, setUltraSmoothModeState] = useState<boolean>(readStoredUltraSmooth);
  const [autoThrottled, setAutoThrottled] = useState<boolean>(false);
  const previousTierRef = useRef<GraphicsTier>(initial.tier);

  const effectiveTier: GraphicsTier = useMemo(() => {
    if (ultraSmoothMode) return 2;
    if (autoThrottled && tier > 2) return (tier - 1) as GraphicsTier;
    return tier;
  }, [ultraSmoothMode, autoThrottled, tier]);

  // Sync root attributes & CSS variables synchronously on change
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-graphics-tier', String(effectiveTier));
    root.setAttribute('data-ultra-smooth', ultraSmoothMode ? 'true' : 'false');
    const spec = GRAPHICS_TIER_SPECS[effectiveTier];
    root.style.setProperty('--ml-graphics-tier', String(effectiveTier));
    root.style.setProperty(
      '--ml-transition-ms',
      spec.enableTransitions ? (effectiveTier <= 2 ? '140ms' : '180ms') : '0ms'
    );
    root.style.setProperty('--ml-blur-strength', spec.enableBlur && !ultraSmoothMode ? '10px' : '0px');
  }, [effectiveTier, ultraSmoothMode]);

  // Lightweight Adaptive Performance Guard: rolling requestAnimationFrame delta monitor
  useEffect(() => {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
    if (ultraSmoothMode || tier <= 2) return;

    const prefersReduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    const cores =
      typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : 4;
    const navMem =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory)
        : 4;
    const memGb = Number.isFinite(navMem) && navMem > 0 ? navMem : 4;

    if (prefersReduced) {
      setAutoThrottled(true);
      return;
    }

    let rafId = 0;
    let active = true;
    let lastTs = performance.now();
    const frameDeltas: number[] = [];
    let samples = 0;
    const maxSamples = 90;

    const sampleFrame = (now: number) => {
      if (!active) return;
      if (document.hidden) {
        lastTs = now;
        rafId = requestAnimationFrame(sampleFrame);
        return;
      }
      const delta = now - lastTs;
      lastTs = now;
      samples += 1;

      if (delta > 1 && delta < 250) {
        frameDeltas.push(delta);
        if (frameDeltas.length > 24) frameDeltas.shift();
      }

      if (frameDeltas.length >= 12 && samples % 6 === 0) {
        try {
          const guard = evaluateAdaptiveFpsGuardWasm(
            frameDeltas,
            cores,
            memGb,
            prefersReduced,
            ultraSmoothMode
          );
          if (guard.should_downgrade) {
            setAutoThrottled(true);
            return;
          }
        } catch {
          // ignore if runtime not ready
        }
      }

      if (samples < maxSamples) {
        rafId = requestAnimationFrame(sampleFrame);
      }
    };

    const startTimer = window.setTimeout(() => {
      if (!active) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(sampleFrame);
    }, 900);

    return () => {
      active = false;
      window.clearTimeout(startTimer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [tier, ultraSmoothMode]);

  // Hydrate server-saved default tier on login if user hasn't set a manual local tier
  useEffect(() => {
    const serverTier = clampTier(user?.default_graphics_tier);
    if (serverTier && !isManualDefault) {
      setTier(serverTier);
      try {
        localStorage.setItem(GRAPHICS_TIER_STORAGE_KEY, String(serverTier));
      } catch {
        // ignore
      }
    }
  }, [user?.default_graphics_tier, isManualDefault]);

  // Non-blocking <300ms async hardware probe in requestIdleCallback on first visit
  useEffect(() => {
    let cancelled = false;
    const executeProbe = () => {
      if (cancelled) return;
      const result = runDeviceHardwareProbe();
      setProbeResult(result);
      if (!isManualDefault) {
        const stored = clampTier(
          typeof localStorage !== 'undefined' ? localStorage.getItem(GRAPHICS_TIER_STORAGE_KEY) : null
        );
        if (!stored) {
          setTier(result.recommendedTier);
          try {
            localStorage.setItem(GRAPHICS_TIER_STORAGE_KEY, String(result.recommendedTier));
          } catch {
            // ignore
          }
        }
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(executeProbe, { timeout: 240 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(executeProbe, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isManualDefault]);

  const setUltraSmoothMode = useCallback(
    (enabled: boolean) => {
      setUltraSmoothModeState(enabled);
      try {
        localStorage.setItem(ULTRA_SMOOTH_STORAGE_KEY, enabled ? '1' : '0');
      } catch {
        // ignore
      }
      if (enabled) {
        previousTierRef.current = tier;
      } else {
        setAutoThrottled(false);
        if (previousTierRef.current >= 1 && previousTierRef.current <= 5) {
          setTier(previousTierRef.current);
        }
      }
    },
    [tier]
  );

  const setTierPreview = useCallback((nextTier: GraphicsTier) => {
    setAutoThrottled(false);
    setTier(nextTier);
  }, []);

  const saveAsDefaultTier = useCallback(
    async (nextTier: GraphicsTier) => {
      setAutoThrottled(false);
      setTier(nextTier);
      setIsManualDefault(true);
      try {
        localStorage.setItem(GRAPHICS_TIER_STORAGE_KEY, String(nextTier));
        localStorage.setItem(GRAPHICS_TIER_MANUAL_KEY, '1');
      } catch {
        // ignore
      }
      if (isAuthenticated) {
        setSavingDefault(true);
        try {
          await updateProfile({ default_graphics_tier: nextTier });
        } catch {
          // Local storage remains authoritative even if offline
        } finally {
          setSavingDefault(false);
        }
      }
    },
    [isAuthenticated, updateProfile]
  );

  const reDetectDeviceTier = useCallback(() => {
    const result = runDeviceHardwareProbe();
    setProbeResult(result);
    setAutoThrottled(false);
    setTier(result.recommendedTier);
    setIsManualDefault(false);
    try {
      localStorage.setItem(GRAPHICS_TIER_STORAGE_KEY, String(result.recommendedTier));
      localStorage.removeItem(GRAPHICS_TIER_MANUAL_KEY);
    } catch {
      // ignore
    }
  }, []);

  const computedSpec = useMemo<GraphicsTierSpec>(() => {
    const base = GRAPHICS_TIER_SPECS[effectiveTier];
    if (!ultraSmoothMode && !autoThrottled) return base;
    return {
      ...base,
      maxParticles: ultraSmoothMode ? 0 : Math.min(base.maxParticles, 24),
      enableBlur: false,
      enableCanvasAmbient: false,
    };
  }, [effectiveTier, ultraSmoothMode, autoThrottled]);

  const value = useMemo<GraphicsContextValue>(
    () => ({
      tier: effectiveTier,
      spec: computedSpec,
      isManualDefault,
      probeResult,
      savingDefault,
      ultraSmoothMode,
      autoThrottled,
      setUltraSmoothMode,
      setTierPreview,
      saveAsDefaultTier,
      reDetectDeviceTier,
    }),
    [
      effectiveTier,
      computedSpec,
      isManualDefault,
      probeResult,
      savingDefault,
      ultraSmoothMode,
      autoThrottled,
      setUltraSmoothMode,
      setTierPreview,
      saveAsDefaultTier,
      reDetectDeviceTier,
    ]
  );

  return <GraphicsContext.Provider value={value}>{children}</GraphicsContext.Provider>;
}

export function useGraphics(): GraphicsContextValue {
  const ctx = useContext(GraphicsContext);
  if (!ctx) {
    return {
      tier: 3,
      spec: GRAPHICS_TIER_SPECS[3],
      isManualDefault: false,
      probeResult: null,
      savingDefault: false,
      ultraSmoothMode: false,
      autoThrottled: false,
      setUltraSmoothMode: () => {},
      setTierPreview: () => {},
      saveAsDefaultTier: async () => {},
      reDetectDeviceTier: () => {},
    };
  }
  return ctx;
}
