import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Crown, FastForward, Gem, Sparkles, X } from 'lucide-react';
import {
  createParticleBurstEngineWasm,
  getV7TierLabel,
  type WasmParticleBurstEngineLike,
} from '@/lib/wasm';
import { formatNumber } from '@/lib/format';
import { playSfx, type SfxEventName } from './soundEngine';

export interface UpgradeCinemaProps {
  open: boolean;
  itemName: string;
  fromTier: number;
  toTier: number;
  costMlc: number;
  costMld: number;
  colors?: [string, string, string];
  onClose: () => void;
}

type CinemaPhase = 'vortex' | 'compress' | 'reveal';

const TIER_VISUALS: Record<
  number,
  { badgeClass: string; subtitle: string; palette: [string, string, string] }
> = {
  2: {
    badgeClass: 'ml-tier-badge-2 text-white',
    subtitle: 'Ánh kim tinh anh bừng sáng!',
    palette: ['#38BDF8', '#0EA5E9', '#6366F1'],
  },
  3: {
    badgeClass: 'ml-tier-badge-3 text-white',
    subtitle: 'Sức mạnh Sử Thi chính thức khai mở!',
    palette: ['#A855F7', '#EC4899', '#38BDF8'],
  },
  4: {
    badgeClass: 'ml-tier-badge-4 text-slate-950',
    subtitle: 'Đỉnh cao Tối Thượng hoàng kim rực rỡ!',
    palette: ['#F59E0B', '#FDE047', '#F97316'],
  },
  5: {
    badgeClass: 'ml-tier-badge-5 text-white',
    subtitle: 'Hào quang Huyền Thoại (S) giáng lâm!',
    palette: ['#F97316', '#FDE047', '#EF4444'],
  },
  6: {
    badgeClass: 'ml-tier-badge-6 text-white',
    subtitle: 'Quyền năng Thần Thoại (SS) vang dội!',
    palette: ['#E11D48', '#C084FC', '#38BDF8'],
  },
  7: {
    badgeClass: 'ml-tier-badge-7 text-slate-950',
    subtitle: 'Cảnh giới Siêu Việt (SSS) độc tôn!',
    palette: ['#FACC15', '#38BDF8', '#EC4899'],
  },
};

function readGraphicsTier(): number {
  if (typeof document === 'undefined') return 4;
  const raw = document.documentElement.dataset.graphicsTier;
  const parsed = raw ? Number(raw) : 4;
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 5 ? parsed : 4;
}

/**
 * Pure-JS fallback for ParticleBurstEngine when WASM is still initializing.
 */
class JsParticleBurstFallback implements WasmParticleBurstEngineLike {
  private particles: Array<{
    mode: 'vortex' | 'burst' | 'ring' | 'beam';
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    angle: number;
    radius: number;
    size: number;
    life: number;
    maxLife: number;
    rot: number;
    vRot: number;
    colorIdx: number;
    shapeIdx: number;
  }> = [];
  private cx = 640;
  private cy = 360;
  private tierScale = 1;

  public set_viewport(width: number, height: number): void {
    this.cx = width * 0.5;
    this.cy = height * 0.48;
  }

  public set_graphics_tier(tier: number): void {
    this.tierScale = tier <= 1 ? 0.25 : tier === 2 ? 0.45 : tier === 3 ? 0.72 : tier === 4 ? 1 : 1.25;
  }

  public clear(): void {
    this.particles = [];
  }

  public trigger_upgrade_vortex(_fromTier: number, toTier: number, costMlc: number, costMld: number): void {
    const n = Math.max(16, Math.round((30 + toTier * 8) * this.tierScale));
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const r = 160 + Math.random() * 180;
      const shapeIdx = i % 3 === 0 && costMlc > 0 ? 1 : i % 3 === 1 && costMld > 0 ? 2 : 3;
      this.particles.push({
        mode: 'vortex',
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        z: (Math.random() - 0.5) * 160,
        vx: 0,
        vy: 0,
        vz: 0,
        angle: a,
        radius: r,
        size: shapeIdx <= 2 ? 8 : 4.5,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.4,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 8,
        colorIdx: i % 3,
        shapeIdx,
      });
    }
  }

  public trigger_upgrade_burst(toTier: number): void {
    const rings = toTier >= 6 ? 3 : toTier >= 4 ? 2 : 1;
    for (let r = 0; r < rings; r += 1) {
      this.particles.push({
        mode: 'ring',
        x: 0,
        y: 0,
        z: 0,
        vx: 320 + toTier * 50 + r * 65,
        vy: 0,
        vz: 0,
        angle: 0,
        radius: 0,
        size: 16,
        life: 0,
        maxLife: 0.75 + r * 0.14,
        rot: 0,
        vRot: 0,
        colorIdx: r % 3,
        shapeIdx: 7,
      });
    }
    const n = Math.max(20, Math.round((48 + toTier * 22) * this.tierScale));
    for (let i = 0; i < n; i += 1) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(1 - 2 * Math.random());
      const spd = 160 + Math.random() * (220 + toTier * 40);
      this.particles.push({
        mode: 'burst',
        x: 0,
        y: 0,
        z: 0,
        vx: Math.sin(ph) * Math.cos(th) * spd,
        vy: Math.sin(ph) * Math.sin(th) * spd,
        vz: Math.cos(ph) * spd * 0.85,
        angle: 0,
        radius: 0,
        size: 4.5 + Math.random() * 5,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.5,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 10,
        colorIdx: i % 3,
        shapeIdx: i % 5 === 0 ? 3 : i % 5 === 1 ? 4 : i % 5 === 2 ? 5 : 0,
      });
    }
  }

  public trigger_chest_charge(): void {
    // unused in upgrade modal
  }

  public trigger_chest_burst(): void {
    // unused in upgrade modal
  }

  public step(dtSec: number): Float32Array {
    const dt = Math.max(0.001, Math.min(0.05, dtSec));
    const out: number[] = [];
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      if (p.mode === 'vortex') {
        const curR = p.radius * Math.max(0.02, 1 - t * t);
        p.angle += (4.5 + t * 8) * dt;
        p.x = Math.cos(p.angle) * curR;
        p.y = Math.sin(p.angle) * curR;
        p.rot += p.vRot * dt;
      } else if (p.mode === 'ring') {
        p.size += p.vx * (1 - t * 0.5) * dt;
      } else {
        const damp = Math.pow(0.945, dt * 60);
        p.vx *= damp;
        p.vy = p.vy * damp + 75 * dt;
        p.vz *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rot += p.vRot * dt;
      }
      const persp = Math.max(0.35, Math.min(2.4, 520 / Math.max(90, 520 + p.z)));
      const alpha = p.mode === 'ring' ? (1 - t) * (1 - t) * 0.9 : (1 - t) * (1 - t * 0.25);
      out.push(
        this.cx + p.x * persp,
        this.cy + p.y * persp,
        p.mode === 'ring' ? p.size : Math.max(1.2, p.size * persp * (1 - t * 0.35)),
        Math.max(0, Math.min(1, alpha)),
        p.rot,
        p.colorIdx,
        p.shapeIdx,
        1,
      );
    }
    return new Float32Array(out);
  }

  public active_count(): number {
    return this.particles.length;
  }

  public free(): void {
    this.particles = [];
  }
}

export function drawPackedBurstFrame(
  ctx: CanvasRenderingContext2D,
  buf: Float32Array,
  palette: [string, string, string],
): void {
  for (let i = 0; i + 7 < buf.length; i += 8) {
    if (buf[i + 7] < 0.5) continue;
    const x = buf[i];
    const y = buf[i + 1];
    const size = buf[i + 2];
    const alpha = buf[i + 3];
    const rot = buf[i + 4];
    const cIdx = Math.abs(Math.round(buf[i + 5])) % 3;
    const shape = Math.round(buf[i + 6]);
    if (alpha <= 0.01) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    if (shape === 7) {
      // Shockwave ring
      ctx.strokeStyle = palette[cIdx];
      ctx.lineWidth = Math.max(1.5, 5.5 * alpha);
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    ctx.rotate(rot);
    if (shape === 1) {
      // Gold MLC Coin
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3.5, size), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (shape === 2) {
      // MLD Diamond
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -size * 1.25);
      ctx.lineTo(size * 0.85, 0);
      ctx.lineTo(0, size * 1.25);
      ctx.lineTo(-size * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === 3) {
      // 4-point sparkle star
      ctx.fillStyle = cIdx === 0 ? '#FFFFFF' : palette[cIdx];
      ctx.beginPath();
      const inner = size * 0.32;
      for (let k = 0; k < 8; k += 1) {
        const r = k % 2 === 0 ? size * 1.35 : inner;
        const a = (Math.PI / 4) * k;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (shape === 4) {
      // Crystal shard
      ctx.fillStyle = palette[cIdx];
      ctx.beginPath();
      ctx.moveTo(0, -size * 1.4);
      ctx.lineTo(size * 0.65, 0);
      ctx.lineTo(0, size * 1.4);
      ctx.lineTo(-size * 0.65, 0);
      ctx.closePath();
      ctx.fill();
    } else if (shape === 5) {
      // 3D tumbling confetti ribbon
      ctx.fillStyle = palette[cIdx];
      ctx.fillRect(-size * 0.9, -size * 0.42, size * 1.8, size * 0.84);
    } else if (shape === 6) {
      // Vertical light pillar streak
      const g = ctx.createLinearGradient(0, -size * 7, 0, size * 7);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.5, palette[cIdx]);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(-size * 0.4, -size * 7, size * 0.8, size * 14);
    } else {
      // Glowing energy orb
      ctx.fillStyle = palette[cIdx];
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function tierUpgradeSfxEvent(toTier: number): SfxEventName {
  const clamped = Math.max(2, Math.min(7, Math.round(toTier)));
  return `upgrade_t${clamped}` as SfxEventName;
}

export const UpgradeCinemaModal: React.FC<UpgradeCinemaProps> = ({
  open,
  itemName,
  fromTier,
  toTier,
  costMlc,
  costMld,
  colors,
  onClose,
}) => {
  const safeToTier = Math.max(2, Math.min(7, Math.round(toTier || 2)));
  const safeFromTier = Math.max(1, Math.min(safeToTier - 1, Math.round(fromTier || 1)));
  const visual = TIER_VISUALS[safeToTier] ?? TIER_VISUALS[4];
  const palette = useMemo<[string, string, string]>(
    () => colors ?? visual.palette,
    [colors, visual.palette],
  );

  const [phase, setPhase] = useState<CinemaPhase>('vortex');
  const [flashAlpha, setFlashAlpha] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WasmParticleBurstEngineLike | null>(null);
  const burstTriggeredRef = useRef(false);

  const skipToReveal = () => {
    setPhase('reveal');
    setFlashAlpha(0);
    if (!burstTriggeredRef.current && engineRef.current) {
      burstTriggeredRef.current = true;
      engineRef.current.clear();
      engineRef.current.trigger_upgrade_burst(safeToTier);
      playSfx(tierUpgradeSfxEvent(safeToTier));
    }
  };

  useEffect(() => {
    if (!open) return;
    setPhase('vortex');
    setFlashAlpha(0);
    burstTriggeredRef.current = false;

    const gTier = readGraphicsTier();
    const engine = createParticleBurstEngineWasm(320) ?? new JsParticleBurstFallback();
    engine.set_graphics_tier(gTier);
    engineRef.current = engine;

    const canvas = canvasRef.current;
    const ctx = canvas
      ? canvas.getContext('2d', { alpha: true, desynchronized: true }) ??
        canvas.getContext('2d', { alpha: true })
      : null;

    let width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    let height = typeof window !== 'undefined' ? window.innerHeight : 720;
    const syncSize = () => {
      if (!canvas || !ctx || typeof window === 'undefined') return;
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, gTier <= 2 ? 1 : 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.set_viewport(width, height);
    };
    syncSize();
    window.addEventListener('resize', syncSize, { passive: true });

    // Start phase 1: swirling MLC + MLD energy pull
    engine.trigger_upgrade_vortex(safeFromTier, safeToTier, Math.max(0, costMlc), Math.max(0, costMld));
    playSfx('gacha_summon');

    const compressMs = gTier <= 1 ? 300 : 1050;
    const revealMs = gTier <= 1 ? 520 : 1450;

    const tCompress = window.setTimeout(() => {
      setPhase((cur) => (cur === 'reveal' ? cur : 'compress'));
      setFlashAlpha(0.75);
    }, compressMs);

    const tReveal = window.setTimeout(() => {
      setPhase('reveal');
      setFlashAlpha(0.95);
      if (!burstTriggeredRef.current) {
        burstTriggeredRef.current = true;
        engine.trigger_upgrade_burst(safeToTier);
        playSfx(tierUpgradeSfxEvent(safeToTier));
      }
      window.setTimeout(() => setFlashAlpha(0), 260);
    }, revealMs);

    let rafId = 0;
    let lastTs = performance.now();
    const render = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        const buf = engine.step(dt);
        if (buf.length >= 8) {
          drawPackedBurstFrame(ctx, buf, palette);
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ' || e.key === 'Enter') {
        if (phase !== 'reveal') skipToReveal();
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(tCompress);
      window.clearTimeout(tReveal);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('keydown', onKeyDown);
      engine.clear();
      engine.free?.();
      engineRef.current = null;
    };
  }, [open, safeFromTier, safeToTier, costMlc, costMld, palette]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Nâng cấp ${itemName} lên ${getV7TierLabel(safeToTier)}`}
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-slate-950/92 p-4 backdrop-blur-md"
    >
      {/* Fullscreen 2D/3D WASM Particle Shockwave Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      />

      {/* Compression white-gold flash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-white transition-opacity duration-300"
        style={{ opacity: flashAlpha }}
      />

      {/* Always-visible Skip / Close bar */}
      <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
        {phase !== 'reveal' && (
          <button
            type="button"
            onClick={skipToReveal}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur hover:bg-white/20"
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>Bỏ qua nhanh</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hoạt cảnh nâng cấp"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Central Stage */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Swirling / Radiating Emblem */}
        <div
          className={`relative mb-6 flex h-36 w-36 items-center justify-center rounded-3xl border-2 transition-all duration-500 ${
            phase === 'compress'
              ? 'scale-75 border-white shadow-[0_0_70px_rgba(255,255,255,0.95)]'
              : phase === 'reveal'
              ? 'scale-105 border-amber-300/80 shadow-[0_0_64px_rgba(250,204,21,0.6)]'
              : 'scale-95 border-white/30'
          }`}
          style={{
            background: `radial-gradient(circle at 30% 25%, ${palette[1]}80, ${palette[0]}dd 55%, #090d1a 100%)`,
          }}
        >
          {/* Orbiting aura ring */}
          <span
            aria-hidden="true"
            className="ml-vfx-orbit-slow pointer-events-none absolute -inset-4 rounded-full border border-dashed opacity-70"
            style={{ borderColor: palette[2] }}
          />
          {safeToTier >= 6 && (
            <span
              aria-hidden="true"
              className="ml-vfx-orbit-rev pointer-events-none absolute -inset-7 rounded-full border border-dotted opacity-60"
              style={{ borderColor: palette[0] }}
            />
          )}

          {safeToTier >= 5 ? (
            <Crown className="h-16 w-16 text-amber-200 drop-shadow-[0_0_20px_rgba(250,204,21,0.9)]" />
          ) : (
            <Sparkles className="h-14 w-14 text-white drop-shadow-[0_0_16px_rgba(255,255,255,0.85)]" />
          )}

          <span
            className={`absolute -bottom-3 rounded-full px-3 py-1 text-xs font-extrabold shadow-lg ${visual.badgeClass}`}
          >
            {phase === 'reveal' ? `Bậc ${safeToTier}` : `Bậc ${safeFromTier} → ${safeToTier}`}
          </span>
        </div>

        {/* Status Copy */}
        {phase !== 'reveal' ? (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
              {phase === 'compress' ? 'Đang hội tụ năng lượng tối đa...' : 'Đang hấp thụ tinh hoa nâng cấp...'}
            </p>
            <h2 className="text-xl font-extrabold text-white sm:text-2xl">{itemName}</h2>
            <div className="flex items-center justify-center gap-3 pt-1 text-xs font-semibold text-white/80">
              {costMlc > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-amber-200">
                  <Coins className="h-3.5 w-3.5" />-{formatNumber(costMlc)} MLC
                </span>
              )}
              {costMld > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-1 text-sky-200">
                  <Gem className="h-3.5 w-3.5" />-{formatNumber(costMld)} MLD
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="w-full space-y-4 rounded-2xl border border-white/15 bg-slate-900/75 p-5 shadow-2xl backdrop-blur">
            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold shadow ${visual.badgeClass}`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {getV7TierLabel(safeToTier)}
              </span>
              <h2 className="text-xl font-extrabold text-white sm:text-2xl">{itemName}</h2>
              <p className="text-sm font-medium text-amber-200/95">{visual.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
              <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1">
                Tiến hóa: <strong className="text-white">Bậc {safeFromTier} → Bậc {safeToTier}</strong>
              </span>
              {costMlc > 0 && (
                <span className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                  {formatNumber(costMlc)} MLC
                </span>
              )}
              {costMld > 0 && (
                <span className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-sky-200">
                  {formatNumber(costMld)} MLD
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:scale-[1.02]"
              >
                Tuyệt vời · Tiếp tục
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default UpgradeCinemaModal;
