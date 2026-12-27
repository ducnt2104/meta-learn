import {
  getAnimatedThemeById,
  getBackgroundById,
  getClickEffectById,
  getCursorTrailById,
  getTaskEffectById,
} from '../catalog';
import { isPhase2ItemId, resolvePhase2VisualMeta } from '../catalog/phase2ExpansionLoader';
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
  cosmeticTiers?: Record<string, number>;
  graphicsTier?: number;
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

/**
 * Fixed Object Pool caps — strict zero-GC budget so mobile Android/iOS stays locked at 60FPS.
 */
const MAX_BG_PARTICLES = 32;
const MAX_FX_PARTICLES = 60;
const MAX_RIPPLES = 12;
const MAX_BG_OPACITY = 0.28; // Hard safety cap <= 0.30 so background NEVER washes out cards/text

export type VisualShapeKind =
  | 'orb'
  | 'jelly'
  | 'sparkle'
  | 'petal'
  | 'shard'
  | 'ring'
  | 'hex'
  | 'coin';

export interface ResolvedItemVisual {
  palette: [string, string, string];
  shape: VisualShapeKind;
  tier: number;
  glow: boolean;
  speed: number;
  size: number;
  bgMode: 'stars' | 'aurora' | 'sakura' | 'embers' | 'bubbles' | 'grid';
}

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
        maxDpr: Math.min(1.5, raw.maxDpr ?? raw.dprCap ?? 1.5),
        particleScale: raw.particleScale,
        reducedMotion: raw.reducedMotion,
        isSmallTouch: raw.isSmallTouch,
      };
    } catch {
      // fall through
    }
  }
  const isSmallTouch = coarsePointer || minPx < 768;
  const low = reducedMotion || cores <= 4 || memory <= 4 || isSmallTouch;
  return {
    tier: low ? 'low' : cores >= 8 && memory >= 8 ? 'high' : 'mid',
    recommendedIntensity: reducedMotion ? 'off' : low ? 'low' : 'normal',
    maxDpr: Math.min(dpr, low ? 1.25 : 1.5),
    particleScale: reducedMotion ? 0 : low ? 0.45 : 0.8,
    reducedMotion,
    isSmallTouch,
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Resolves exact palette, particle geometry & tier boost for ANY catalog item ID
 * (core catalog, V3 extension, Phase 2 expansion, or custom).
 */
export function resolveItemVisualStyle(
  itemId?: string | null,
  explicitTier = 1,
  fallbackColors?: [string, string, string],
): ResolvedItemVisual {
  const tier = Math.max(1, Math.min(4, Math.round(explicitTier || 1)));
  if (!itemId) {
    return {
      palette: fallbackColors ?? ['#6366F1', '#38BDF8', '#A855F7'],
      shape: 'orb',
      tier,
      glow: tier >= 2,
      speed: 1,
      size: 4 + tier * 0.9,
      bgMode: 'stars',
    };
  }

  let palette: [string, string, string] = fallbackColors ?? ['#6366F1', '#38BDF8', '#A855F7'];
  let nameHint = itemId.toLowerCase();

  const cursorItem = getCursorTrailById(itemId);
  if (cursorItem) {
    const cfg = cursorItem.config as unknown as Record<string, unknown>;
    const c = Array.isArray(cfg.colors) ? cfg.colors.map(String) : [];
    palette = [c[0] || palette[0], c[1] || palette[1], c[2] || palette[2]];
    nameHint = `${itemId} ${cursorItem.name} ${String(cfg.trailType ?? cfg.kind ?? cfg.style ?? '')}`.toLowerCase();
  } else {
    const clickItem = getClickEffectById(itemId);
    if (clickItem) {
      const cfg = clickItem.config as unknown as Record<string, unknown>;
      const c = Array.isArray(cfg.colors) ? cfg.colors.map(String) : [];
      palette = [c[0] || palette[0], c[1] || palette[1], c[2] || palette[2]];
      nameHint = `${itemId} ${clickItem.name} ${String(cfg.clickType ?? cfg.kind ?? cfg.style ?? '')}`.toLowerCase();
    } else {
      const taskItem = getTaskEffectById(itemId);
      if (taskItem) {
        const cfg = taskItem.config as unknown as Record<string, unknown>;
        const c = Array.isArray(cfg.colors) ? cfg.colors.map(String) : [];
        palette = [c[0] || palette[0], c[1] || palette[1], c[2] || palette[2]];
        nameHint = `${itemId} ${taskItem.name} ${String(cfg.taskType ?? cfg.kind ?? cfg.style ?? '')}`.toLowerCase();
      } else {
        const bgItem = getBackgroundById(itemId);
        if (bgItem) {
          const cfg = bgItem.config as unknown as Record<string, unknown>;
          const c = Array.isArray(cfg.colors)
            ? cfg.colors.map(String)
            : Array.isArray(cfg.palette)
            ? cfg.palette.map(String)
            : [];
          palette = [c[0] || palette[0], c[1] || palette[1], c[2] || palette[2]];
          nameHint = `${itemId} ${bgItem.name} ${String(cfg.bgType ?? cfg.mode ?? cfg.kind ?? '')}`.toLowerCase();
        } else {
          const animItem = getAnimatedThemeById(itemId);
          if (animItem) {
            const c = animItem.config.palette;
            palette = [c[0] || palette[0], c[1] || palette[1], c[2] || palette[2]];
            nameHint = `${itemId} ${animItem.name} ${animItem.config.mode}`.toLowerCase();
          } else if (isPhase2ItemId(itemId)) {
            const meta = resolvePhase2VisualMeta(itemId);
            palette = meta.colors;
            nameHint = `${itemId} ${meta.style}`.toLowerCase();
          }
        }
      }
    }
  }

  // Match distinctive shapes & background styles directly to Vietnamese & English item names
  let shape: VisualShapeKind = 'orb';
  let bgMode: ResolvedItemVisual['bgMode'] = 'stars';

  if (/thach|jelly|sua|bubble|nuoc|ocean|bien|song_cham|nang_luong|pulse|ripple/.test(nameHint)) {
    shape = /thach|jelly|sua|bubble/.test(nameHint) ? 'jelly' : 'ring';
    bgMode = 'bubbles';
  } else if (/lan_tinh|star|sao|spark|tinh_tu|galaxy|vu_tru|ngan_ha|cosmic|meteor/.test(nameHint)) {
    shape = 'sparkle';
    bgMode = 'stars';
  } else if (/la_xanh|sakura|hoa|petal|leaf|nature|thien_nhien|rung|xuan/.test(nameHint)) {
    shape = 'petal';
    bgMode = 'sakura';
  } else if (/cam_thach|pha_le|kim_cuong|crystal|prism|diamond|shard|bang|ice/.test(nameHint)) {
    shape = 'shard';
    bgMode = 'aurora';
  } else if (/cyber|neon|matrix|hex|luong_tu|quantum|dien|laser|synth/.test(nameHint)) {
    shape = 'hex';
    bgMode = 'grid';
  } else if (/lo_ren|lua|fire|ember|phuong_hoang|phoenix|flame|nham/.test(nameHint)) {
    shape = 'sparkle';
    bgMode = 'embers';
  } else {
    const pick = hashSeed(itemId) % 5;
    shape = (['orb', 'sparkle', 'jelly', 'shard', 'hex'] as VisualShapeKind[])[pick];
    bgMode = (['stars', 'aurora', 'bubbles', 'sakura', 'grid'] as ResolvedItemVisual['bgMode'][])[pick];
  }

  return {
    palette,
    shape,
    tier,
    glow: tier >= 2 || /neon|lan_tinh|cyber|lua|aurora|hoa|sua/.test(nameHint),
    speed: 0.9 + tier * 0.14,
    size: 3.6 + tier * 1.15,
    bgMode,
  };
}

interface PooledBgParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  colorIdx: number;
  alpha: number;
}

interface PooledFxParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  color: string;
  shape: VisualShapeKind;
  glow: boolean;
  // Optional homing target for coin-fly animations
  targetX: number;
  targetY: number;
  homing: boolean;
}

interface PooledRipple {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  lineWidth: number;
  life: number;
  maxLife: number;
  color: string;
  secondary: string;
  shape: VisualShapeKind;
}

function drawStar4(ctx: CanvasRenderingContext2D, r: number): void {
  const inner = r * 0.34;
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

function drawHexStroke(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawParticleShape(
  ctx: CanvasRenderingContext2D,
  p: PooledFxParticle,
  alpha: number,
  radius: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.fillStyle = p.color;
  ctx.strokeStyle = p.color;

  if (p.shape === 'jelly') {
    // Soft translucent jelly bubble with bright specular highlight
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.15, 0, Math.PI * 2);
    ctx.globalAlpha = alpha * 0.48;
    ctx.fill();
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = alpha * 0.72;
    ctx.beginPath();
    ctx.arc(-radius * 0.32, -radius * 0.32, Math.max(1, radius * 0.3), 0, Math.PI * 2);
    ctx.fill();
  } else if (p.shape === 'sparkle') {
    drawStar4(ctx, radius * 1.35);
    if (p.glow) {
      ctx.globalAlpha = alpha * 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.85, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.shape === 'petal') {
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.45, radius * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.shape === 'shard') {
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.35);
    ctx.lineTo(radius * 0.8, 0);
    ctx.lineTo(0, radius * 1.35);
    ctx.lineTo(-radius * 0.8, 0);
    ctx.closePath();
    ctx.fill();
  } else if (p.shape === 'hex') {
    ctx.lineWidth = 1.5;
    drawHexStroke(ctx, radius * 1.25);
  } else if (p.shape === 'coin') {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, radius), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    if (p.glow) {
      ctx.globalAlpha = alpha * 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawRippleShape(ctx: CanvasRenderingContext2D, r: PooledRipple, t: number): void {
  const alpha = Math.max(0, (1 - t) * 0.88);
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = r.color;
  ctx.lineWidth = Math.max(1, r.lineWidth * (1 - t * 0.55));

  if (r.shape === 'hex') {
    drawHexStroke(ctx, r.radius);
    if (r.radius > 14) {
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = r.secondary;
      drawHexStroke(ctx, r.radius * 0.65);
    }
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary concentric energy ring
    if (r.radius > 10) {
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = r.secondary;
      ctx.lineWidth = Math.max(0.8, r.lineWidth * 0.65);
      ctx.beginPath();
      ctx.arc(0, 0, r.radius * 0.64, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Single Unified Canvas Engine:
 * - Strictly AT MOST ONE `requestAnimationFrame` loop across the entire app
 * - Pre-allocated fixed Object Pools (<=32 background + <=60 interactive particles + <=12 ripples)
 * - Strictly separates `bgCanvas` (z-0, opacity <= 0.28) and `fxCanvas` (z-[45], cursor & clicks)
 * - Native Canvas 2D renderer — silky 60FPS on Desktop & Mobile (mouse + touch) with zero GC churn
 */
class UnifiedCanvasEngine {
  private bgCanvas: HTMLCanvasElement | null = null;
  private bgCtx: CanvasRenderingContext2D | null = null;
  private fxCanvas: HTMLCanvasElement | null = null;
  private fxCtx: CanvasRenderingContext2D | null = null;

  private width = 0;
  private height = 0;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsedSec = 0;
  private paused = false;
  private boundListeners = false;

  private lastPointerX = -9999;
  private lastPointerY = -9999;
  private lastTrailEmitMs = 0;
  private fxCursor = 0;
  private rippleCursor = 0;

  private profile: DevicePerformanceProfile = detectDeviceTier();
  private config: CanvasEngineConfig = {
    backgroundId: null,
    animatedThemeId: null,
    cursorTrailId: null,
    clickEffectId: null,
    taskEffectId: null,
    cosmeticTiers: {},
    graphicsTier: 3,
    enableBackground: true,
    enableCursorTrail: true,
    enableClickEffect: true,
    enableTaskEffect: true,
    intensity: 'normal',
    lowSpecMode: false,
  };

  private bgVisual: ResolvedItemVisual | null = null;
  private cursorVisual: ResolvedItemVisual | null = null;
  private clickVisual: ResolvedItemVisual | null = null;
  private taskVisual: ResolvedItemVisual | null = null;

  private readonly bgPool: PooledBgParticle[] = Array.from({ length: MAX_BG_PARTICLES }, (_, i) => ({
    x: (i * 97) % 1280,
    y: (i * 61) % 720,
    vx: ((i % 7) - 3) * 6,
    vy: 8 + (i % 5) * 4,
    size: 1.5 + (i % 4) * 0.9,
    phase: i * 0.7,
    colorIdx: i % 3,
    alpha: 0.35 + (i % 4) * 0.12,
  }));

  private readonly fxPool: PooledFxParticle[] = Array.from({ length: MAX_FX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gravity: 0,
    drag: 0.94,
    size: 4,
    life: 0,
    maxLife: 0.5,
    rotation: 0,
    vRot: 0,
    color: '#6366F1',
    shape: 'orb',
    glow: false,
    targetX: 0,
    targetY: 0,
    homing: false,
  }));

  private readonly ripplePool: PooledRipple[] = Array.from({ length: MAX_RIPPLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 4,
    maxRadius: 48,
    lineWidth: 2,
    life: 0,
    maxLife: 0.45,
    color: '#38BDF8',
    secondary: '#6366F1',
    shape: 'ring',
  }));

  public attachLayers(
    bgCanvas: HTMLCanvasElement | null,
    fxCanvas: HTMLCanvasElement | null,
  ): void {
    this.bgCanvas = bgCanvas;
    this.bgCtx = bgCanvas ? bgCanvas.getContext('2d', { alpha: true }) : null;
    this.fxCanvas = fxCanvas;
    this.fxCtx = fxCanvas ? fxCanvas.getContext('2d', { alpha: true }) : null;
    this.profile = detectDeviceTier();
    this.handleResize();
    this.seedBgPositions();
    this.bindGlobalListeners();
    this.ensureLoopState();
  }

  /** Legacy single-canvas attach shim (attaches as foreground fx layer). */
  public attach(canvas: HTMLCanvasElement): void {
    this.attachLayers(null, canvas);
  }

  public detach(): void {
    this.stopLoop();
    this.unbindGlobalListeners();
    this.clearPools();
    this.bgCanvas = null;
    this.bgCtx = null;
    this.fxCanvas = null;
    this.fxCtx = null;
  }

  public updateConfig(next: CanvasEngineConfig): void {
    this.config = { ...next };
    const tiers = next.cosmeticTiers ?? {};
    const bgId = next.animatedThemeId || next.backgroundId || null;
    this.bgVisual = bgId ? resolveItemVisualStyle(bgId, tiers[bgId] ?? 1) : null;
    this.cursorVisual = next.cursorTrailId
      ? resolveItemVisualStyle(next.cursorTrailId, tiers[next.cursorTrailId] ?? 1)
      : null;
    this.clickVisual = next.clickEffectId
      ? resolveItemVisualStyle(next.clickEffectId, tiers[next.clickEffectId] ?? 1)
      : null;
    this.taskVisual = next.taskEffectId
      ? resolveItemVisualStyle(next.taskEffectId, tiers[next.taskEffectId] ?? 1)
      : null;
    this.handleResize();
    this.ensureLoopState();
  }

  private clearPools(): void {
    for (let i = 0; i < MAX_FX_PARTICLES; i += 1) {
      this.fxPool[i].active = false;
    }
    for (let i = 0; i < MAX_RIPPLES; i += 1) {
      this.ripplePool[i].active = false;
    }
  }

  private seedBgPositions(): void {
    const w = Math.max(320, this.width || 1280);
    const h = Math.max(320, this.height || 720);
    for (let i = 0; i < MAX_BG_PARTICLES; i += 1) {
      const p = this.bgPool[i];
      p.x = ((i * 197 + 43) % 1000) * (w / 1000);
      p.y = ((i * 313 + 71) % 1000) * (h / 1000);
    }
  }

  private isEngineAllowed(): boolean {
    const gTier = this.config.graphicsTier ?? 3;
    return (
      !this.profile.reducedMotion &&
      !this.config.lowSpecMode &&
      gTier >= 2 &&
      this.config.intensity !== 'off' &&
      !this.config.paused
    );
  }

  private isBgActive(): boolean {
    const gTier = this.config.graphicsTier ?? 3;
    return (
      Boolean(this.bgCtx && this.bgVisual) &&
      this.config.enableBackground &&
      gTier >= 3 &&
      !this.profile.isSmallTouch
    );
  }

  private hasLiveFx(): boolean {
    for (let i = 0; i < MAX_FX_PARTICLES; i += 1) {
      if (this.fxPool[i].active) return true;
    }
    for (let i = 0; i < MAX_RIPPLES; i += 1) {
      if (this.ripplePool[i].active) return true;
    }
    return false;
  }

  private ensureLoopState(): void {
    if ((!this.bgCtx && !this.fxCtx) || !this.isEngineAllowed() || this.paused) {
      this.stopLoop();
      this.clearCanvases();
      return;
    }
    if (!this.isBgActive() && !this.hasLiveFx()) {
      this.stopLoop();
      this.clearCanvases();
      return;
    }
    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private clearCanvases(): void {
    if (this.bgCtx && this.width > 0 && this.height > 0) {
      this.bgCtx.clearRect(0, 0, this.width, this.height);
    }
    if (this.fxCtx && this.width > 0 && this.height > 0) {
      this.fxCtx.clearRect(0, 0, this.width, this.height);
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private resizeCanvas(canvas: HTMLCanvasElement | null, ctx: CanvasRenderingContext2D | null): void {
    if (!canvas || !ctx) return;
    canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
    canvas.style.width = `${this.width}px`;
    canvas.style.height = `${this.height}px`;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private handleResize = (): void => {
    if (typeof window === 'undefined') return;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const rawDpr = window.devicePixelRatio || 1;
    const gTier = this.config.graphicsTier ?? 3;
    this.dpr = Math.min(rawDpr, gTier <= 2 ? 1.0 : this.profile.maxDpr);
    this.resizeCanvas(this.bgCanvas, this.bgCtx);
    this.resizeCanvas(this.fxCanvas, this.fxCtx);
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

  private allocFxParticle(): PooledFxParticle {
    const p = this.fxPool[this.fxCursor];
    this.fxCursor = (this.fxCursor + 1) % MAX_FX_PARTICLES;
    return p;
  }

  private allocRipple(): PooledRipple {
    const r = this.ripplePool[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % MAX_RIPPLES;
    return r;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.config.enableCursorTrail || !this.cursorVisual || !this.isEngineAllowed()) return;
    const gTier = this.config.graphicsTier ?? 3;
    // Keep touch trails responsive & light (throttle slightly higher on coarse pointers)
    const minIntervalMs = e.pointerType === 'touch' ? 32 : gTier <= 2 ? 28 : 16;
    const now = performance.now();
    if (now - this.lastTrailEmitMs < minIntervalMs) return;

    const dx = this.lastPointerX > -9000 ? e.clientX - this.lastPointerX : 0;
    const dy = this.lastPointerY > -9000 ? e.clientY - this.lastPointerY : 0;
    if (dx * dx + dy * dy < 16) return;

    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.lastTrailEmitMs = now;

    const vis = this.cursorVisual;
    const emitCount = gTier <= 2 ? 1 : vis.tier >= 3 ? 2 : 1;

    for (let i = 0; i < emitCount; i += 1) {
      const p = this.allocFxParticle();
      const spread = 14 + vis.tier * 6;
      p.active = true;
      p.x = e.clientX + (Math.random() - 0.5) * 6;
      p.y = e.clientY + (Math.random() - 0.5) * 6;
      p.vx = dx * 0.45 + (Math.random() - 0.5) * spread;
      p.vy = dy * 0.45 + (Math.random() - 0.5) * spread - (vis.shape === 'jelly' ? 12 : 4);
      p.gravity = vis.shape === 'petal' ? 28 : vis.shape === 'jelly' ? -18 : 6;
      p.drag = 0.92;
      p.size = vis.size * (0.75 + Math.random() * 0.45);
      p.life = 0;
      p.maxLife = 0.42 + vis.tier * 0.08;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 4.5;
      p.color = vis.palette[(this.fxCursor + i) % vis.palette.length];
      p.shape = vis.shape;
      p.glow = vis.glow;
      p.homing = false;
    }

    this.ensureLoopState();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.config.enableClickEffect || !this.clickVisual || !this.isEngineAllowed()) return;
    const gTier = this.config.graphicsTier ?? 3;
    const vis = this.clickVisual;

    // Expanding ripple ring centered on click / tap
    const ripple = this.allocRipple();
    ripple.active = true;
    ripple.x = e.clientX;
    ripple.y = e.clientY;
    ripple.radius = 6;
    ripple.maxRadius = 32 + vis.tier * 12;
    ripple.lineWidth = 1.8 + vis.tier * 0.45;
    ripple.life = 0;
    ripple.maxLife = 0.42 + vis.tier * 0.05;
    ripple.color = vis.palette[0];
    ripple.secondary = vis.palette[1];
    ripple.shape = vis.shape === 'hex' ? 'hex' : 'ring';

    // Crisp radial burst from pooled particles
    const count = gTier <= 2 ? 5 : Math.min(14, 6 + vis.tier * 2);
    for (let i = 0; i < count; i += 1) {
      const p = this.allocFxParticle();
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 65 + Math.random() * (65 + vis.tier * 18);
      p.active = true;
      p.x = e.clientX;
      p.y = e.clientY;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.gravity = vis.shape === 'petal' ? 55 : 22;
      p.drag = 0.9;
      p.size = vis.size * (0.7 + Math.random() * 0.45);
      p.life = 0;
      p.maxLife = 0.48 + Math.random() * 0.18;
      p.rotation = angle;
      p.vRot = (Math.random() - 0.5) * 6;
      p.color = vis.palette[i % vis.palette.length];
      p.shape = vis.shape === 'ring' ? 'sparkle' : vis.shape;
      p.glow = vis.glow;
      p.homing = false;
    }

    this.ensureLoopState();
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
    const vis = effectIdOverride
      ? resolveItemVisualStyle(effectIdOverride, this.config.cosmeticTiers?.[effectIdOverride] ?? 2)
      : this.taskVisual ?? resolveItemVisualStyle('task_default', 2, ['#F59E0B', '#6366F1', '#10B981']);
    const cx = originX ?? this.width * 0.5;
    const cy = originY ?? this.height * 0.38;

    const ripple = this.allocRipple();
    ripple.active = true;
    ripple.x = cx;
    ripple.y = cy;
    ripple.radius = 10;
    ripple.maxRadius = 96;
    ripple.lineWidth = 2.6;
    ripple.life = 0;
    ripple.maxLife = 0.65;
    ripple.color = vis.palette[0];
    ripple.secondary = vis.palette[1];
    ripple.shape = 'ring';

    const burstCount = (this.config.graphicsTier ?? 3) <= 2 ? 10 : 22;
    for (let i = 0; i < burstCount; i += 1) {
      const p = this.allocFxParticle();
      const angle = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.25;
      const spd = 90 + Math.random() * 140;
      p.active = true;
      p.x = cx;
      p.y = cy;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 65;
      p.gravity = 190;
      p.drag = 0.94;
      p.size = 4.2 + Math.random() * 3.2;
      p.life = 0;
      p.maxLife = 0.85 + Math.random() * 0.35;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 8;
      p.color = vis.palette[i % vis.palette.length];
      p.shape = i % 2 === 0 ? 'sparkle' : vis.shape;
      p.glow = true;
      p.homing = false;
    }

    this.ensureLoopState();
  }

  public triggerCoinFly(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    amount = 15,
  ): void {
    if (!this.isEngineAllowed()) return;
    const coins = Math.max(3, Math.min(10, Math.ceil(amount / 15)));
    for (let i = 0; i < coins; i += 1) {
      const p = this.allocFxParticle();
      p.active = true;
      p.x = fromX + (Math.random() - 0.5) * 28;
      p.y = fromY + (Math.random() - 0.5) * 20;
      p.vx = (Math.random() - 0.5) * 80;
      p.vy = -50 - Math.random() * 50;
      p.gravity = 0;
      p.drag = 0.92;
      p.size = 5.5;
      p.life = 0;
      p.maxLife = 0.72 + i * 0.05;
      p.rotation = 0;
      p.vRot = 4;
      p.color = '#FACC15';
      p.shape = 'coin';
      p.glow = false;
      p.targetX = toX;
      p.targetY = toY;
      p.homing = true;
    }
    this.ensureLoopState();
  }

  private renderBackgroundLayer(dtSec: number): void {
    if (!this.bgCtx) return;
    const ctx = this.bgCtx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.isBgActive() || !this.bgVisual) return;

    const vis = this.bgVisual;
    const intensityScale =
      this.config.intensity === 'low' ? 0.55 : this.config.intensity === 'max' ? 1.0 : 0.8;
    const maxAlpha = Math.min(MAX_BG_OPACITY, 0.24 * intensityScale);
    const activeBgCount =
      (this.config.graphicsTier ?? 3) >= 5
        ? MAX_BG_PARTICLES
        : (this.config.graphicsTier ?? 3) === 4
        ? 24
        : 16;

    // Soft non-glaring ambient wash (always capped <= 0.14 alpha at z-0 behind UI)
    if (vis.bgMode === 'aurora' || vis.bgMode === 'grid') {
      const shift = Math.sin(this.elapsedSec * 0.35) * 0.12;
      const grad = ctx.createLinearGradient(
        0,
        this.height * (0.2 + shift),
        this.width,
        this.height * (0.8 - shift),
      );
      grad.addColorStop(0, vis.palette[0]);
      grad.addColorStop(0.5, vis.palette[1]);
      grad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalAlpha = maxAlpha * 0.35;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    for (let i = 0; i < activeBgCount; i += 1) {
      const p = this.bgPool[i];
      p.phase += dtSec * (0.9 + (i % 3) * 0.3);
      if (vis.bgMode === 'embers' || vis.bgMode === 'bubbles') {
        p.y -= (14 + (i % 4) * 6) * dtSec * vis.speed;
        p.x += Math.sin(p.phase) * 14 * dtSec;
      } else if (vis.bgMode === 'sakura') {
        p.y += (16 + (i % 4) * 6) * dtSec * vis.speed;
        p.x += Math.cos(p.phase) * 18 * dtSec;
      } else {
        p.x += p.vx * dtSec * 0.5;
        p.y += p.vy * dtSec * 0.45;
      }

      if (p.x < -16) p.x = this.width + 16;
      if (p.x > this.width + 16) p.x = -16;
      if (p.y < -16) p.y = this.height + 16;
      if (p.y > this.height + 16) p.y = -16;

      const twinkle = 0.55 + 0.45 * Math.sin(p.phase * 1.6);
      const a = Math.min(MAX_BG_OPACITY, p.alpha * maxAlpha * twinkle * 2.2);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = vis.palette[p.colorIdx];
      ctx.strokeStyle = vis.palette[p.colorIdx];
      if (vis.bgMode === 'sakura') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.phase * 0.6);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.9, p.size * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (vis.bgMode === 'bubbles') {
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderForegroundLayer(dtSec: number): boolean {
    if (!this.fxCtx) return false;
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, this.width, this.height);
    let anyActive = false;

    for (let i = 0; i < MAX_RIPPLES; i += 1) {
      const r = this.ripplePool[i];
      if (!r.active) continue;
      r.life += dtSec;
      if (r.life >= r.maxLife) {
        r.active = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      r.radius = 6 + (r.maxRadius - 6) * eased;
      drawRippleShape(ctx, r, t);
      anyActive = true;
    }

    for (let i = 0; i < MAX_FX_PARTICLES; i += 1) {
      const p = this.fxPool[i];
      if (!p.active) continue;
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      const t = p.life / p.maxLife;
      if (p.homing) {
        const pull = 1 - Math.pow(0.06, dtSec);
        p.x += (p.targetX - p.x) * pull + p.vx * dtSec * (1 - t);
        p.y += (p.targetY - p.y) * pull + p.vy * dtSec * (1 - t);
      } else {
        const damp = Math.pow(p.drag, dtSec * 60);
        p.vx *= damp;
        p.vy = p.vy * damp + p.gravity * dtSec;
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
      }
      p.rotation += p.vRot * dtSec;
      const alpha = Math.max(0, (1 - t) * (1 - t * 0.25));
      const radius = Math.max(0.8, p.size * (p.shape === 'jelly' ? 1 + t * 0.25 : 1 - t * 0.45));
      drawParticleShape(ctx, p, alpha, radius);
      anyActive = true;
    }

    return anyActive;
  }

  private tick = (ts: number): void => {
    this.rafId = null;
    if (!this.isEngineAllowed() || this.paused) return;
    const dtSec = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.elapsedSec += dtSec;

    this.renderBackgroundLayer(dtSec);
    const hasFx = this.renderForegroundLayer(dtSec);

    if (this.isBgActive() || hasFx) {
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
