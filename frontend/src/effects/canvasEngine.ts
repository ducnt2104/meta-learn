import type { EffectIntensity } from '../catalog/types';
import { getWasmSync, isWasmMainReady } from '../lib/wasmRuntime';

export type DeviceTier = 'low' | 'mid' | 'high';

export interface DevicePerformanceProfile {
  tier: DeviceTier;
  recommendedIntensity: EffectIntensity;
  maxDpr: number;
  particleScale: number;
  reducedMotion: boolean;
  isSmallTouch: boolean;
}

export interface CanvasEngineConfig {
  backgroundId?: string | null;
  animatedThemeId?: string | null;
  cursorTrailId?: string | null;
  clickEffectId?: string | null;
  taskEffectId?: string | null;
  enableBackground: boolean;
  enableCursorTrail: boolean;
  enableClickEffect: boolean;
  enableTaskEffect: boolean;
  intensity: EffectIntensity;
  lowSpecMode: boolean;
  paused?: boolean;
}

export const TASK_EFFECT_EVENT = 'metalearn:task-effect';
export const COIN_FLY_EVENT = 'metalearn:coin-fly';

export function detectDeviceTier(): DevicePerformanceProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      tier: 'mid',
      recommendedIntensity: 'normal',
      maxDpr: 1.5,
      particleScale: 0.7,
      reducedMotion: false,
      isSmallTouch: false,
    };
  }
  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const coarsePointer = Boolean(
    window.matchMedia && window.matchMedia('(pointer: coarse)').matches,
  );
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4;
  const dpr = window.devicePixelRatio || 1;
  const touchPts = coarsePointer ? Math.max(1, navigator.maxTouchPoints || 1) : 0;
  const minPx = Math.min(window.innerWidth || 1024, window.innerHeight || 768);

  if (isWasmMainReady()) {
    try {
      const raw = JSON.parse(
        getWasmSync().detect_device_tier_json(cores, memory, dpr, touchPts, reducedMotion, minPx),
      ) as {
        tier: 'low' | 'medium' | 'high';
        recommendedIntensity: EffectIntensity;
        maxDpr?: number;
        dprCap?: number;
        particleScale: number;
        reducedMotion: boolean;
        isSmallTouch: boolean;
      };
      return {
        tier: raw.tier === 'medium' ? 'mid' : raw.tier,
        recommendedIntensity: raw.recommendedIntensity,
        maxDpr: raw.maxDpr ?? raw.dprCap ?? 1.5,
        particleScale: raw.particleScale,
        reducedMotion: raw.reducedMotion,
        isSmallTouch: raw.isSmallTouch,
      };
    } catch {
      // fall through to JS fallback
    }
  }
  const isSmallTouch = coarsePointer && minPx < 768;
  const low = reducedMotion || cores <= 4 || memory <= 4 || isSmallTouch;
  return {
    tier: low ? 'low' : cores >= 8 && memory >= 8 ? 'high' : 'mid',
    recommendedIntensity: reducedMotion ? 'off' : low ? 'low' : 'normal',
    maxDpr: Math.min(dpr, low ? 1.25 : 2),
    particleScale: reducedMotion ? 0 : low ? 0.45 : 0.8,
    reducedMotion,
    isSmallTouch,
  };
}

function rgbStr(packed: number): string {
  const n = packed | 0;
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
}

function strokeHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function fillStar4(ctx: CanvasRenderingContext2D, r: number): void {
  const inner = r * 0.32;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : inner;
    const a = (Math.PI / 4) * i;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

class UnifiedCanvasEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTs = 0;
  private paused = false;
  private lastPointerX = -9999;
  private lastPointerY = -9999;
  private lastTrailEmitMs = 0;
  private boundListeners = false;
  private profile: DevicePerformanceProfile = detectDeviceTier();
  private config: CanvasEngineConfig = {
    backgroundId: null,
    animatedThemeId: null,
    cursorTrailId: null,
    clickEffectId: null,
    taskEffectId: null,
    enableBackground: true,
    enableCursorTrail: true,
    enableClickEffect: true,
    enableTaskEffect: true,
    intensity: 'normal',
    lowSpecMode: false,
  };

  public attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.profile = detectDeviceTier();
    this.handleResize();
    this.syncRustConfig();
    this.bindGlobalListeners();
    this.ensureLoopState();
  }

  public detach(): void {
    this.stopLoop();
    this.unbindGlobalListeners();
    try {
      getWasmSync().canvas_fx_clear();
    } catch {
      // ignore teardown errors
    }
    this.canvas = null;
    this.ctx = null;
  }

  public updateConfig(next: CanvasEngineConfig): void {
    this.config = { ...next };
    this.handleResize();
    this.syncRustConfig();
    this.ensureLoopState();
  }

  private syncRustConfig(): void {
    try {
      getWasmSync().canvas_fx_configure(
        JSON.stringify({
          ...this.config,
          width: this.width || 1280,
          height: this.height || 720,
          tier_scale: this.profile.particleScale,
          reducedMotion: this.profile.reducedMotion,
        }),
      );
    } catch {
      // ignore if engine not ready
    }
  }

  private isEngineAllowed(): boolean {
    return !this.profile.reducedMotion && this.config.intensity !== 'off' && !this.config.paused;
  }

  private ensureLoopState(): void {
    if (!this.canvas || !this.ctx || !this.isEngineAllowed() || this.paused) {
      this.stopLoop();
      if (this.ctx && this.width > 0 && this.height > 0) {
        this.ctx.clearRect(0, 0, this.width, this.height);
      }
      return;
    }
    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private handleResize = (): void => {
    if (!this.canvas || !this.ctx || typeof window === 'undefined') return;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const rawDpr = window.devicePixelRatio || 1;
    this.dpr = Math.min(rawDpr, this.config.lowSpecMode ? 1.25 : this.profile.maxDpr);
    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.syncRustConfig();
  };

  private handleVisibility = (): void => {
    if (typeof document === 'undefined') return;
    this.paused = document.hidden;
    if (this.paused) this.stopLoop();
    else this.ensureLoopState();
  };

  private handleFxPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    this.paused = paused || (typeof document !== 'undefined' && document.hidden);
    if (this.paused) this.stopLoop();
    else this.ensureLoopState();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.config.enableCursorTrail || !this.config.cursorTrailId || !this.isEngineAllowed()) return;
    if (e.pointerType === 'touch') return;
    const now = performance.now();
    if (now - this.lastTrailEmitMs < 14) return;
    const dx = this.lastPointerX > -9000 ? e.clientX - this.lastPointerX : 0;
    const dy = this.lastPointerY > -9000 ? e.clientY - this.lastPointerY : 0;
    if (dx * dx + dy * dy < 10) return;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.lastTrailEmitMs = now;
    try {
      getWasmSync().canvas_fx_emit_trail(e.clientX, e.clientY, dx * 0.2, dy * 0.2);
      this.ensureLoopState();
    } catch {
      // ignore
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.config.enableClickEffect || !this.config.clickEffectId || !this.isEngineAllowed()) return;
    try {
      getWasmSync().canvas_fx_emit_click(e.clientX, e.clientY);
      this.ensureLoopState();
    } catch {
      // ignore
    }
  };

  private bindGlobalListeners(): void {
    if (typeof window === 'undefined' || this.boundListeners) return;
    this.boundListeners = true;
    window.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('metalearn:fx-pause', this.handleFxPause);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
  }

  private unbindGlobalListeners(): void {
    if (typeof window === 'undefined' || !this.boundListeners) return;
    this.boundListeners = false;
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('metalearn:fx-pause', this.handleFxPause);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerdown', this.handlePointerDown);
  }

  public triggerTaskEffect(effectIdOverride?: string, originX?: number, originY?: number): void {
    if (!this.config.enableTaskEffect || !this.isEngineAllowed()) return;
    try {
      getWasmSync().canvas_fx_trigger_task(
        effectIdOverride || '',
        originX !== undefined ? originX : -1,
        originY !== undefined ? originY : -1,
      );
      this.ensureLoopState();
    } catch {
      // ignore
    }
  }

  public triggerCoinFly(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    amount = 15,
  ): void {
    if (!this.isEngineAllowed()) return;
    try {
      getWasmSync().canvas_fx_trigger_coin_fly(fromX, fromY, toX, toY, Math.max(1, Math.min(28, amount)));
      this.ensureLoopState();
    } catch {
      // ignore
    }
  }

  private tick = (ts: number): void => {
    this.rafId = null;
    if (!this.ctx || !this.isEngineAllowed() || this.paused) return;
    const dtSec = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    let buf: Float32Array;
    try {
      buf = getWasmSync().canvas_fx_step_f32(dtSec);
    } catch {
      return;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (buf.length < 8) return;

    const cmdCount = buf[0] | 0;
    const bgModeId = buf[1] | 0;
    const activeParticles = buf[7] | 0;

    for (let i = 0; i < cmdCount; i += 1) {
      const o = (i + 1) * 8;
      if (o + 7 >= buf.length) break;
      const kind = buf[o] | 0;
      const x = buf[o + 1];
      const y = buf[o + 2];
      const a3 = buf[o + 3];
      const a4 = buf[o + 4];
      const alpha = buf[o + 5];
      if (alpha <= 0.01) continue;
      const col = rgbStr(buf[o + 6]);
      const extra = buf[o + 7];

      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);

      if (kind === 1) {
        const shape = extra | 0;
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        if (shape === 0) {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.8, a3), 0, Math.PI * 2);
          ctx.fill();
        } else if (shape === 1) {
          ctx.translate(x, y);
          ctx.rotate(a4);
          fillStar4(ctx, Math.max(1.2, a3));
        } else if (shape === 2 || shape === 7) {
          ctx.lineWidth = shape === 2 ? 1.8 : 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(a3, a4);
          ctx.stroke();
        } else if (shape === 3) {
          ctx.lineWidth = 1.2;
          strokeHex(ctx, x, y, Math.max(4, a3));
        } else if (shape === 4) {
          ctx.translate(x, y);
          ctx.rotate(a4);
          ctx.beginPath();
          ctx.ellipse(0, 0, a3, a3 * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (shape === 5) {
          ctx.font = `${Math.max(10, Math.round(a3))}px ui-monospace, monospace`;
          ctx.fillText(String.fromCharCode((a4 | 0) || 48), x, y);
        } else if (shape === 6) {
          const grad = ctx.createLinearGradient(0, y - a3, this.width, y + a3);
          grad.addColorStop(0, col);
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.fillRect(0, y - a3 * 0.5, this.width, a3);
        } else if (shape === 8) {
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(2, a3), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.translate(x, y);
          ctx.rotate(a4);
          ctx.beginPath();
          ctx.moveTo(0, -a3);
          ctx.lineTo(a3 * 0.86, a3 * 0.5);
          ctx.lineTo(-a3 * 0.86, a3 * 0.5);
          ctx.closePath();
          ctx.fill();
        }
      } else if (kind === 2) {
        const lw = Math.max(1, Math.floor(extra) / 100);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(a3, a4);
        ctx.stroke();
      } else if (kind === 3) {
        const shape = Math.floor(extra);
        const r = Math.max(1, a3);
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        ctx.translate(x, y);
        ctx.rotate(a4);
        if (shape === 1 || shape === 15) {
          ctx.lineWidth = shape === 15 ? 2.4 : 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        } else if (shape === 2) {
          fillStar4(ctx, r);
        } else if (shape === 4 || shape === 14) {
          ctx.fillRect(-r, -r * 0.55, r * 2, r * 1.1);
        } else if (shape === 9) {
          ctx.lineWidth = 1.5;
          strokeHex(ctx, 0, 0, r);
        } else if (shape === 13) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = '#FACC15';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#B45309';
          ctx.stroke();
        } else if (shape === 3 || shape === 7 || shape === 16) {
          ctx.beginPath();
          ctx.ellipse(0, 0, r, r * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (shape === 5) {
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.65, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.65, 0);
          ctx.closePath();
          ctx.fill();
        } else if (shape === 8) {
          ctx.font = `${Math.max(9, Math.round(r * 1.8))}px ui-monospace, monospace`;
          ctx.fillText(Math.abs(a4) > 1.5 ? '1' : '0', 0, 0);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (bgModeId > 0 || activeParticles > 0 || cmdCount > 0) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };
}

export const canvasEngine = new UnifiedCanvasEngine();

export function dispatchTaskEffect(effectId?: string, originX?: number, originY?: number): void {
  canvasEngine.triggerTaskEffect(effectId, originX, originY);
}

export function dispatchCoinFly(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  amount = 15,
): void {
  canvasEngine.triggerCoinFly(fromX, fromY, toX, toY, amount);
}
