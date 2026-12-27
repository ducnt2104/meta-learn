import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Gem,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { RARITY_META } from '@/catalog';
import { computeUpgradeTierCost } from '@/catalog/shopTaxonomy';
import type { Rarity } from '@/catalog/types';
import { VipArtworkPreview, detectVipArtworkKind } from '@/effects/Shop3DPreview';
import { playSfx, previewSoundPack } from '@/effects/soundEngine';
import { focusBgmEngine } from '@/effects/bgmEngine';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export interface LivePreviewItemSpec {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: Rarity;
  priceMlc: number;
  priceMld?: number;
  colors: [string, string, string];
  owned: boolean;
  equipped: boolean;
  currentTier?: number;
  supportsTierUpgrade?: boolean;
  isBgm?: boolean;
  isSfx?: boolean;
}

export interface LivePreviewOverlayProps {
  open: boolean;
  item: LivePreviewItemSpec | null;
  onClose: () => void;
  onBuy: () => void;
  onEquip: () => void;
  onUpgradeTier?: (targetTier: number) => void;
}

const PREVIEW_DURATION_SEC = 5;

interface SimpleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  phase: number;
}

export const LivePreviewOverlay: React.FC<LivePreviewOverlayProps> = ({
  open,
  item,
  onClose,
  onBuy,
  onEquip,
  onUpgradeTier,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(PREVIEW_DURATION_SEC);
  const [paused, setPaused] = useState(false);
  const [selectedTier, setSelectedTier] = useState<number>(1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    setSecondsLeft(PREVIEW_DURATION_SEC);
    setPaused(false);
    setSelectedTier(Math.max(1, Math.min(4, item.currentTier || 1)));

    // Live Audio Preview when inspecting BGM / SFX items
    let startedBgmPreview = false;
    const prevBgmId = focusBgmEngine.getActivePackId();
    const wasRunning = focusBgmEngine.isRunning();

    if (item.isBgm) {
      focusBgmEngine.start(item.id, 0.45);
      startedBgmPreview = true;
    } else if (item.isSfx) {
      previewSoundPack(item.id, 0.85);
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      if (startedBgmPreview) {
        if (wasRunning && prevBgmId && prevBgmId !== item.id) {
          focusBgmEngine.start(prevBgmId, 0.5);
        } else if (!wasRunning) {
          focusBgmEngine.stop(0.3);
        }
      }
    };
  }, [open, item, onClose]);

  // 5-second countdown timer
  useEffect(() => {
    if (!open || paused) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        const next = Math.max(0, Number((prev - 0.1).toFixed(1)));
        if (next <= 0) {
          window.setTimeout(() => onClose(), 80);
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [open, paused, onClose]);

  // Single-instance 60fps VIP Particle Canvas (WASM `vip_fx_step_particles_f32` guarded + clean JS fallback)
  useEffect(() => {
    if (!open || !item) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = window.innerWidth;
    let h = window.innerHeight;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = [
      item.colors[0] || '#6366F1',
      item.colors[1] || '#38BDF8',
      item.colors[2] || '#F59E0B',
      '#FFFFFF',
    ];
    const kind = detectVipArtworkKind(item.id, item.name);
    const count = 28 + selectedTier * 18;
    const particles: SimpleParticle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * (0.4 + selectedTier * 0.35),
      vy:
        kind === 'phoenix'
          ? -(0.6 + Math.random() * 1.4)
          : kind === 'sakura'
          ? 0.4 + Math.random() * 1.0
          : (Math.random() - 0.5) * (0.5 + selectedTier * 0.3),
      size: 1.8 + Math.random() * (2.6 + selectedTier * 0.9),
      alpha: 0.35 + Math.random() * 0.55,
      color: palette[idx % palette.length],
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dtMs = Math.min(50, Math.max(4, ts - lastTs));
      lastTs = ts;
      ctx.clearRect(0, 0, w, h);

      let drewFromWasm = false;
      if (isWasmMainReady()) {
        try {
          const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
          const stepped = wasm.vip_fx_step_particles_f32?.(dtMs, w, h, selectedTier);
          if (stepped instanceof Float32Array && stepped.length >= 6) {
            for (let i = 0; i + 5 < stepped.length; i += 6) {
              const px = stepped[i];
              const py = stepped[i + 1];
              const pr = Math.max(1, stepped[i + 2]);
              const pa = Math.max(0.05, Math.min(1, stepped[i + 3]));
              const colorIdx = Math.abs(Math.floor(stepped[i + 4])) % palette.length;
              ctx.save();
              ctx.globalAlpha = pa;
              ctx.fillStyle = palette[colorIdx];
              ctx.beginPath();
              ctx.arc(px, py, pr, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            drewFromWasm = true;
          }
        } catch {
          // fall through cleanly to JS particles
        }
      }

      if (!drewFromWasm) {
        const dtScale = dtMs / 16.67;
        for (const p of particles) {
          p.phase += 0.03 * dtScale;
          p.x += (p.vx + Math.sin(p.phase) * 0.25) * dtScale;
          p.y += p.vy * dtScale;
          if (p.x < -12) p.x = w + 12;
          if (p.x > w + 12) p.x = -12;
          if (p.y < -12) p.y = h + 12;
          if (p.y > h + 12) p.y = -12;

          ctx.save();
          ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(p.phase * 1.4));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open, item, selectedTier]);

  if (!open || !item || typeof document === 'undefined') return null;

  const rarityMeta = RARITY_META[item.rarity] ?? RARITY_META.common;
  const pct = Math.max(0, Math.min(1, secondsLeft / PREVIEW_DURATION_SEC));
  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - pct);
  const upgradeCostForSelected =
    selectedTier > 1 ? computeUpgradeTierCost(selectedTier - 1, item.rarity) : null;

  const priceDisplay =
    item.priceMld && item.priceMld > 0 && item.priceMlc > 0
      ? `${item.priceMlc.toLocaleString('vi-VN')} MLC + ${item.priceMld} MLD`
      : item.priceMld && item.priceMld > 0
      ? `${item.priceMld} MLD`
      : item.priceMlc > 0
      ? `${item.priceMlc.toLocaleString('vi-VN')} MLC`
      : 'Miễn phí';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Xem thử trực tiếp: ${item.name}`}
      className="no-print fixed inset-0 z-[120] flex items-center justify-center bg-zinc-950/85 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      {/* Single Active VIP Particle Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      />

      <div
        className={`relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border bg-surface/95 text-ink shadow-2xl ${
          selectedTier >= 4
            ? 'ml-tier-card-4 border-amber-400/70'
            : selectedTier === 3
            ? 'ml-tier-card-3 border-amber-500/60'
            : selectedTier === 2
            ? 'ml-tier-card-2 border-sky-400/60'
            : 'border-line'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar with 5-Second Countdown Ring */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
              <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90" aria-hidden="true">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="text-surface-muted"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke={selectedTier >= 4 ? '#F59E0B' : rarityMeta.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 100ms linear' }}
                />
              </svg>
              <span className="absolute font-mono text-xs font-extrabold tabular-nums text-ink">
                {Math.ceil(secondsLeft)}s
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
                >
                  {rarityMeta.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white ${
                    selectedTier >= 4
                      ? 'ml-tier-badge-4'
                      : selectedTier === 3
                      ? 'ml-tier-badge-3'
                      : selectedTier === 2
                      ? 'ml-tier-badge-2'
                      : 'bg-zinc-600'
                  }`}
                >
                  {selectedTier >= 4 ? 'Bậc 4 Tối Thượng' : `Bậc ${selectedTier}`}
                </span>
              </div>
              <h2 className="mt-0.5 truncate text-base font-extrabold text-ink">{item.name}</h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="btn-secondary h-9 px-2.5 text-xs"
              title={paused ? 'Tiếp tục đếm ngược' : 'Giữ xem lâu hơn'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{paused ? 'Tiếp' : 'Giữ'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSecondsLeft(PREVIEW_DURATION_SEC);
                setPaused(false);
                if (item.isSfx) previewSoundPack(item.id, 0.85);
              }}
              className="btn-secondary h-9 px-2.5 text-xs"
              title="Xem lại 5 giây"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted hover:text-ink"
              aria-label="Đóng xem thử"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center Visual / Audio Preview Stage */}
        <div className="space-y-4 p-5">
          <div className="relative h-52 w-full overflow-hidden rounded-2xl border border-white/20 shadow-inner">
            <VipArtworkPreview
              itemId={item.id}
              name={item.name}
              colors={item.colors}
              rarity={item.rarity}
              tier={selectedTier}
              active
              badgeText={
                item.isBgm
                  ? 'Đang phát thử nhạc nền'
                  : item.isSfx
                  ? 'Gói âm thanh tương tác'
                  : selectedTier >= 4
                  ? 'Hào quang Tối Thượng'
                  : 'Xem thử trực tiếp'
              }
            />
            {(item.isBgm || item.isSfx) && (
              <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">
                {item.isBgm ? (
                  <Music2 className="h-3.5 w-3.5 text-cyan-300" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span>{item.isBgm ? 'Đang phát thử âm thanh' : 'Bấm nút để nghe lại âm'}</span>
              </div>
            )}
          </div>

          <p className="text-xs leading-relaxed text-ink-secondary">{item.description}</p>

          {/* Tier Switcher (Bậc 1 / Bậc 2 / Bậc 3 / Bậc 4 Tối Thượng) */}
          <div className="space-y-2 rounded-2xl border border-line bg-surface-muted/45 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                Xem trước hiệu ứng theo Bậc nâng cấp
              </span>
              {upgradeCostForSelected && (
                <span className="font-mono text-[11px] font-bold text-fuchsia-600 dark:text-fuchsia-300">
                  Chi phí nâng: {upgradeCostForSelected.mlc.toLocaleString('vi-VN')} MLC +{' '}
                  {upgradeCostForSelected.mld} MLD
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                { tier: 1, label: 'Bậc 1 · Cơ bản' },
                { tier: 2, label: 'Bậc 2 · Tinh anh' },
                { tier: 3, label: 'Bậc 3 · Huyền ảo' },
                { tier: 4, label: 'Bậc 4 · Tối Thượng' },
              ].map((t) => {
                const active = selectedTier === t.tier;
                return (
                  <button
                    key={t.tier}
                    type="button"
                    onClick={() => {
                      setSelectedTier(t.tier);
                      setSecondsLeft(PREVIEW_DURATION_SEC);
                      if (t.tier === 2) playSfx('upgrade_t2');
                      else if (t.tier === 3) playSfx('upgrade_t3');
                      else if (t.tier === 4) playSfx('upgrade_t4');
                      else playSfx('tab_switch');
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-all ${
                      active
                        ? t.tier === 4
                          ? 'border-amber-400 bg-gradient-to-r from-amber-500 to-fuchsia-500 text-white shadow-sm'
                          : 'border-accent-500 bg-accent-600 text-white shadow-sm'
                        : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Click Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {item.isSfx && (
              <button
                type="button"
                onClick={() => previewSoundPack(item.id, 0.9)}
                className="btn-secondary min-h-[42px] px-4 text-xs font-semibold"
              >
                <Volume2 className="h-4 w-4 text-accent-600" />
                Nghe lại âm mẫu
              </button>
            )}

            {item.owned && item.supportsTierUpgrade && (item.currentTier || 1) < 4 && onUpgradeTier && (
              <button
                type="button"
                onClick={() => onUpgradeTier((item.currentTier || 1) + 1)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 px-4 text-xs font-bold text-fuchsia-700 hover:bg-fuchsia-500/25 dark:text-fuchsia-300"
              >
                <ArrowUpCircle className="h-4 w-4" />
                {computeUpgradeTierCost(item.currentTier || 1, item.rarity)?.label || 'Nâng Bậc'}
              </button>
            )}

            {item.equipped ? (
              <span className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-status-success/40 bg-status-success/10 px-5 text-xs font-bold text-status-success">
                <Check className="h-4 w-4" />
                Đang sử dụng
              </span>
            ) : item.owned ? (
              <button
                type="button"
                onClick={() => {
                  onEquip();
                  onClose();
                }}
                className="btn-accent min-h-[42px] px-5 text-xs font-bold"
              >
                <Sparkles className="h-4 w-4" />
                Trang bị ngay
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onBuy();
                  onClose();
                }}
                className="btn-accent min-h-[42px] px-5 text-xs font-bold"
              >
                {item.priceMld && item.priceMld > 0 ? (
                  <Gem className="h-4 w-4" />
                ) : (
                  <Coins className="h-4 w-4" />
                )}
                Mua ngay · {priceDisplay}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default LivePreviewOverlay;
