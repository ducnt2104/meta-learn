import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, FastForward, Gem, Gift, LockOpen, Sparkles, X } from 'lucide-react';
import {
  createParticleBurstEngineWasm,
  type WasmParticleBurstEngineLike,
} from '@/lib/wasm';
import { formatNumber } from '@/lib/format';
import { playSfx } from './soundEngine';
import { drawPackedBurstFrame } from './UpgradeCinemaModal';

export interface ChestRewardEntry {
  item_id?: string;
  name: string;
  rarity: string;
  quantity?: number;
  mlc?: number;
  mld?: number;
}

export interface ChestRevealProps {
  open: boolean;
  chestName: string;
  rewards: Array<ChestRewardEntry>;
  onClose: () => void;
}

type ChestPhase = 'shake' | 'pillar' | 'revealed';

interface RarityVisualTheme {
  rank: number;
  label: string;
  pillarBg: string;
  borderClass: string;
  badgeClass: string;
  palette: [string, string, string];
}

function resolveRarityTheme(rarity: string): RarityVisualTheme {
  switch ((rarity || '').trim().toLowerCase()) {
    case 'limited':
    case 'exclusive':
      return {
        rank: 6,
        label: 'Độc Bản Hữu Hạn',
        pillarBg: 'linear-gradient(180deg, transparent, #FACC15, #EC4899, #38BDF8, transparent)',
        borderClass: 'border-rose-400/80 shadow-[0_0_26px_rgba(244,63,94,0.55)]',
        badgeClass: 'ml-rarity-badge-limited',
        palette: ['#F43F5E', '#FACC15', '#38BDF8'],
      };
    case 'supreme':
    case 'sss':
      return {
        rank: 5,
        label: 'Siêu Việt (SSS)',
        pillarBg: 'linear-gradient(180deg, transparent, #FACC15, #38BDF8, #C084FC, #EC4899, transparent)',
        borderClass: 'border-amber-300/90 shadow-[0_0_28px_rgba(250,204,21,0.6)]',
        badgeClass: 'ml-rarity-badge-sss',
        palette: ['#FACC15', '#38BDF8', '#EC4899'],
      };
    case 'mythic':
    case 'ss':
    case 'unique':
      return {
        rank: 4,
        label: 'Thần Thoại (SS)',
        pillarBg: 'linear-gradient(180deg, transparent, #EF4444, #FB7185, #F97316, transparent)',
        borderClass: 'border-rose-500/80 shadow-[0_0_24px_rgba(239,68,68,0.52)]',
        badgeClass: 'bg-gradient-to-r from-rose-600 to-orange-500 text-white',
        palette: ['#EF4444', '#FB7185', '#FDE047'],
      };
    case 'legendary':
    case 's':
      return {
        rank: 3,
        label: 'Huyền Thoại (S)',
        pillarBg: 'linear-gradient(180deg, transparent, #F59E0B, #FDE047, #F97316, transparent)',
        borderClass: 'border-amber-400/80 shadow-[0_0_22px_rgba(245,158,11,0.5)]',
        badgeClass: 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950',
        palette: ['#F59E0B', '#FDE047', '#FB923C'],
      };
    case 'epic':
      return {
        rank: 2,
        label: 'Sử Thi',
        pillarBg: 'linear-gradient(180deg, transparent, #9333EA, #C084FC, #EC4899, transparent)',
        borderClass: 'border-purple-400/75 shadow-[0_0_18px_rgba(168,85,247,0.45)]',
        badgeClass: 'bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white',
        palette: ['#A855F7', '#C084FC', '#EC4899'],
      };
    case 'rare':
      return {
        rank: 1,
        label: 'Tinh Anh',
        pillarBg: 'linear-gradient(180deg, transparent, #0284C7, #38BDF8, #818CF8, transparent)',
        borderClass: 'border-sky-400/70 shadow-[0_0_16px_rgba(56,189,248,0.4)]',
        badgeClass: 'bg-sky-600 text-white',
        palette: ['#0EA5E9', '#38BDF8', '#818CF8'],
      };
    default:
      return {
        rank: 1,
        label: 'Phổ Thông',
        pillarBg: 'linear-gradient(180deg, transparent, #38BDF8, #94A3B8, transparent)',
        borderClass: 'border-slate-400/60',
        badgeClass: 'bg-slate-600 text-white',
        palette: ['#38BDF8', '#94A3B8', '#E2E8F0'],
      };
  }
}

function readGraphicsTier(): number {
  if (typeof document === 'undefined') return 4;
  const raw = document.documentElement.dataset.graphicsTier;
  const parsed = raw ? Number(raw) : 4;
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 5 ? parsed : 4;
}

class JsChestBurstFallback implements WasmParticleBurstEngineLike {
  private items: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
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
  private scale = 1;

  public set_viewport(w: number, h: number): void {
    this.cx = w * 0.5;
    this.cy = h * 0.48;
  }

  public set_graphics_tier(tier: number): void {
    this.scale = tier <= 1 ? 0.25 : tier === 2 ? 0.5 : tier === 3 ? 0.75 : 1;
  }

  public clear(): void {
    this.items = [];
  }

  public trigger_upgrade_vortex(): void {}
  public trigger_upgrade_burst(): void {}

  public trigger_chest_charge(rarityRank: number): void {
    const n = Math.max(8, Math.round((16 + rarityRank * 6) * this.scale));
    for (let i = 0; i < n; i += 1) {
      this.items.push({
        x: (Math.random() - 0.5) * 140,
        y: 35 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 35,
        vy: -(110 + Math.random() * 150),
        size: 3.5 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.45,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 6,
        colorIdx: i % 3,
        shapeIdx: i % 2 === 0 ? 3 : 0,
      });
    }
  }

  public trigger_chest_burst(rarityRank: number): void {
    const n = Math.max(18, Math.round((48 + rarityRank * 18) * this.scale));
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 160 + Math.random() * 240;
      this.items.push({
        x: 0,
        y: 0,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 140,
        size: 4.5 + Math.random() * 5,
        life: 0,
        maxLife: 1.2 + Math.random() * 0.7,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 10,
        colorIdx: i % 3,
        shapeIdx: i % 4 === 0 ? 5 : i % 4 === 1 ? 3 : i % 4 === 2 ? 4 : 1,
      });
    }
  }

  public step(dtSec: number): Float32Array {
    const dt = Math.max(0.001, Math.min(0.05, dtSec));
    const out: number[] = [];
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.items.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vx *= Math.pow(0.955, dt * 60);
      p.vy = p.vy * Math.pow(0.955, dt * 60) + 210 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      out.push(
        this.cx + p.x,
        this.cy + p.y,
        Math.max(1.2, p.size * (1 - t * 0.35)),
        Math.max(0, 1 - t),
        p.rot,
        p.colorIdx,
        p.shapeIdx,
        1,
      );
    }
    return new Float32Array(out);
  }

  public active_count(): number {
    return this.items.length;
  }

  public free(): void {
    this.items = [];
  }
}

export const ChestRevealModal: React.FC<ChestRevealProps> = ({
  open,
  chestName,
  rewards,
  onClose,
}) => {
  const bestTheme = useMemo<RarityVisualTheme>(() => {
    let top = resolveRarityTheme('rare');
    for (const r of rewards) {
      const candidate = resolveRarityTheme(r.rarity);
      if (candidate.rank > top.rank) top = candidate;
    }
    return top;
  }, [rewards]);

  const [phase, setPhase] = useState<ChestPhase>('shake');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WasmParticleBurstEngineLike | null>(null);
  const revealedRef = useRef(false);

  const triggerRevealNow = () => {
    setPhase('revealed');
    if (!revealedRef.current && engineRef.current) {
      revealedRef.current = true;
      engineRef.current.trigger_chest_burst(bestTheme.rank);
      playSfx(bestTheme.rank >= 4 ? 'unlock_s_ss_sss' : 'chest_reveal');
    }
  };

  useEffect(() => {
    if (!open) return;
    setPhase('shake');
    revealedRef.current = false;

    const gTier = readGraphicsTier();
    const engine = createParticleBurstEngineWasm(300) ?? new JsChestBurstFallback();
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

    // Phase 1: Shaking chest + charging embers
    engine.trigger_chest_charge(bestTheme.rank);
    playSfx('chest_shake');

    const pillarMs = gTier <= 1 ? 260 : 850;
    const revealMs = gTier <= 1 ? 480 : 1450;

    const tPillar = window.setTimeout(() => {
      setPhase((cur) => (cur === 'revealed' ? cur : 'pillar'));
      playSfx('chest_unlock');
      engine.trigger_chest_charge(bestTheme.rank);
    }, pillarMs);

    const tReveal = window.setTimeout(() => {
      triggerRevealNow();
    }, revealMs);

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        const buf = engine.step(dt);
        if (buf.length >= 8) {
          drawPackedBurstFrame(ctx, buf, bestTheme.palette);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(tPillar);
      window.clearTimeout(tReveal);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('keydown', onKeyDown);
      engine.clear();
      engine.free?.();
      engineRef.current = null;
    };
  }, [open, bestTheme]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mở ${chestName}`}
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/92 p-4 backdrop-blur-md"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      />

      {/* Vertical Rarity Light Pillar during unlock */}
      {phase !== 'shake' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-y-0 left-1/2 w-40 -translate-x-1/2 opacity-55 blur-xl transition-all duration-500 sm:w-56"
          style={{ background: bestTheme.pillarBg }}
        />
      )}

      {/* Top Skip / Close Bar */}
      <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
        {phase !== 'revealed' && (
          <button
            type="button"
            onClick={triggerRevealNow}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white backdrop-blur hover:bg-white/20"
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>Bỏ qua nhanh</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ mở rương"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Stage Content */}
      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center text-center">
        {phase !== 'revealed' ? (
          <div className="flex flex-col items-center space-y-5">
            <div
              className={`relative flex h-36 w-36 items-center justify-center rounded-3xl border-2 transition-all duration-300 ${
                phase === 'shake'
                  ? 'animate-bounce border-amber-400/75 bg-gradient-to-br from-amber-500/30 via-slate-900 to-indigo-950 shadow-[0_0_45px_rgba(245,158,11,0.45)]'
                  : 'scale-110 border-white bg-gradient-to-br from-white/30 via-amber-400/35 to-slate-900 shadow-[0_0_80px_rgba(255,255,255,0.85)]'
              }`}
            >
              {phase === 'shake' ? (
                <Gift className="h-16 w-16 text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.8)]" />
              ) : (
                <LockOpen className="h-16 w-16 text-white drop-shadow-[0_0_24px_rgba(255,255,255,0.95)]" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                {phase === 'shake' ? 'Đang mở khóa rương báu...' : `Bùng nổ hào quang ${bestTheme.label}!`}
              </p>
              <h2 className="text-xl font-extrabold text-white sm:text-2xl">{chestName}</h2>
            </div>
          </div>
        ) : (
          <div className="w-full space-y-5 rounded-3xl border border-white/15 bg-slate-900/85 p-5 shadow-2xl backdrop-blur sm:p-6">
            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold ${bestTheme.badgeClass}`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {chestName} · {bestTheme.label}
              </span>
              <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                Chúc mừng bạn nhận được {rewards.length} phần thưởng!
              </h2>
            </div>

            <div
              className={`grid gap-3 ${
                rewards.length === 1
                  ? 'mx-auto max-w-xs grid-cols-1'
                  : rewards.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {rewards.map((reward, idx) => {
                const theme = resolveRarityTheme(reward.rarity);
                return (
                  <div
                    key={`${reward.item_id ?? reward.name}-${idx}`}
                    className={`ml-mystery-reveal-3d relative flex flex-col items-center justify-between gap-2 rounded-2xl border bg-slate-950/85 p-3.5 text-center ${theme.borderClass}`}
                    style={{ animationDelay: `${Math.min(idx, 9) * 65}ms` }}
                  >
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${theme.badgeClass}`}
                    >
                      {theme.label}
                    </span>

                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/5">
                      {reward.mld && reward.mld > 0 && !reward.item_id ? (
                        <Gem className="h-6 w-6 text-sky-400" />
                      ) : reward.mlc && reward.mlc > 0 && !reward.item_id ? (
                        <Coins className="h-6 w-6 text-amber-400" />
                      ) : (
                        <Sparkles className="h-6 w-6 text-amber-300" />
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="line-clamp-2 text-xs font-bold text-white sm:text-sm">
                        {reward.name}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-semibold">
                        {reward.quantity && reward.quantity > 1 && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                            x{reward.quantity}
                          </span>
                        )}
                        {reward.mlc && reward.mlc > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{formatNumber(reward.mlc)} MLC
                          </span>
                        )}
                        {reward.mld && reward.mld > 0 && (
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-200">
                            +{formatNumber(reward.mld)} MLD
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:scale-[1.01]"
            >
              Nhận toàn bộ vào Kho đồ
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChestRevealModal;
