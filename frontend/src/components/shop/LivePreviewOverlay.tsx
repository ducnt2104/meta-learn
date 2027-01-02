import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Gem,
  MousePointerClick,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getRarityMeta, type Rarity } from '@/catalog/types';
import { computeUpgradeTierCost } from '@/catalog/shopTaxonomy';
import { useAuth } from '@/contexts/AuthContext';
import { useEconomy } from '@/contexts/EconomyContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import { useTheme } from '@/contexts/ThemeContext';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { resolveItemVisualStyle, type VisualShapeKind } from '@/effects/canvasEngine';
import { playSfx, previewSoundPack } from '@/effects/soundEngine';
import { focusBgmEngine } from '@/effects/bgmEngine';
import { formatNumber } from '@/lib/format';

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
  onTryOnStudio?: () => void;
}

const PREVIEW_DURATION_SEC = 10;

interface StageParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  rot: number;
  vRot: number;
  color: string;
  shape: VisualShapeKind;
}

interface StageRipple {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  secondary: string;
  shape: VisualShapeKind;
}

function drawPreviewStar4(ctx: CanvasRenderingContext2D, r: number): void {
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

function drawPreviewHex(ctx: CanvasRenderingContext2D, r: number): void {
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

export const LivePreviewOverlay: React.FC<LivePreviewOverlayProps> = ({
  open,
  item,
  onClose,
  onBuy,
  onEquip,
  onUpgradeTier,
  onTryOnStudio,
}) => {
  const { user } = useAuth();
  const { wallet } = useEconomy();
  const { tier: graphicsTier } = useGraphics();
  const { effectiveReducedMotion } = useTheme();
  const [secondsLeft, setSecondsLeft] = useState<number>(PREVIEW_DURATION_SEC);
  const [paused, setPaused] = useState(false);
  const [selectedTier, setSelectedTier] = useState<number>(1);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerStateRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    lastEmitMs: number;
    pendingClicks: Array<{ x: number; y: number }>;
  }>({ active: false, x: 0, y: 0, lastEmitMs: 0, pendingClicks: [] });

  const isInteractiveCanvasCat = Boolean(
    item &&
      (item.category === 'cursor_trails' ||
        item.category === 'click_effects' ||
        item.category === 'task_effects' ||
        item.category === 'backgrounds' ||
        item.category === 'animated_themes')
  );

  useEffect(() => {
    if (!open || !item) return;
    setSecondsLeft(PREVIEW_DURATION_SEC);
    setPaused(false);
    setSelectedTier(Math.max(1, Math.min(4, item.currentTier || 1)));
    pointerStateRef.current = { active: false, x: 0, y: 0, lastEmitMs: 0, pendingClicks: [] };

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

  // Interactive Stage Simulation Canvas (inside preview box — tracks mouse/touch + auto demo)
  useEffect(() => {
    if (!open || !item) return;
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const visual = resolveItemVisualStyle(item.id, selectedTier, item.colors);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = canvas.clientWidth || 540;
    let h = canvas.clientHeight || 220;

    const resize = () => {
      w = Math.max(240, canvas.clientWidth || 540);
      h = Math.max(180, canvas.clientHeight || 220);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const POOL_N = 56;
    const RIPPLE_N = 8;
    const particles: StageParticle[] = Array.from({ length: POOL_N }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      life: 0,
      maxLife: 0.6,
      rot: 0,
      vRot: 0,
      color: visual.palette[0],
      shape: visual.shape,
    }));
    const ripples: StageRipple[] = Array.from({ length: RIPPLE_N }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 4,
      maxRadius: 48,
      life: 0,
      maxLife: 0.5,
      color: visual.palette[0],
      secondary: visual.palette[1],
      shape: visual.shape,
    }));

    let pCur = 0;
    let rCur = 0;
    const spawnTrail = (x: number, y: number, vx = 0, vy = 0) => {
      const count = selectedTier >= 3 ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        const p = particles[pCur];
        pCur = (pCur + 1) % POOL_N;
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 6;
        p.y = y + (Math.random() - 0.5) * 6;
        p.vx = vx * 0.25 + (Math.random() - 0.5) * (20 + selectedTier * 8);
        p.vy = vy * 0.25 + (Math.random() - 0.5) * (20 + selectedTier * 8);
        p.size = visual.size * (0.85 + Math.random() * 0.4);
        p.life = 0;
        p.maxLife = 0.52 + selectedTier * 0.1;
        p.rot = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 5;
        p.color = visual.palette[(pCur + i) % visual.palette.length];
        p.shape = visual.shape;
      }
    };

    const spawnBurst = (x: number, y: number, strong = false) => {
      const r = ripples[rCur];
      rCur = (rCur + 1) % RIPPLE_N;
      r.active = true;
      r.x = x;
      r.y = y;
      r.radius = 6;
      r.maxRadius = (strong ? 56 : 38) + selectedTier * 14;
      r.life = 0;
      r.maxLife = strong ? 0.6 : 0.48;
      r.color = visual.palette[0];
      r.secondary = visual.palette[1];
      r.shape = visual.shape === 'hex' ? 'hex' : 'ring';

      const n = strong ? 14 + selectedTier * 3 : 8 + selectedTier * 2;
      for (let i = 0; i < n; i += 1) {
        const p = particles[pCur];
        pCur = (pCur + 1) % POOL_N;
        const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.3;
        const spd = (strong ? 85 : 58) + Math.random() * (45 + selectedTier * 16);
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * spd;
        p.vy = Math.sin(angle) * spd;
        p.size = visual.size * (0.75 + Math.random() * 0.45);
        p.life = 0;
        p.maxLife = 0.55 + Math.random() * 0.2;
        p.rot = angle;
        p.vRot = (Math.random() - 0.5) * 6;
        p.color = visual.palette[i % visual.palette.length];
        p.shape = visual.shape === 'ring' ? 'sparkle' : visual.shape;
      }
    };

    let rafId = 0;
    let lastTs = performance.now();
    let tElapsed = 0;
    let lastAutoEmit = 0;
    let lastAutoClick = 0;

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000));
      lastTs = ts;
      tElapsed += dt;

      ctx.clearRect(0, 0, w, h);

      // Process real user clicks inside preview stage
      const ptr = pointerStateRef.current;
      while (ptr.pendingClicks.length > 0) {
        const click = ptr.pendingClicks.shift();
        if (click) spawnBurst(click.x, click.y, item.category === 'task_effects');
      }

      // Live pointer or smooth figure-8 auto-demo so users see effects immediately
      const demoX = w * 0.5 + Math.cos(tElapsed * 1.9) * (w * 0.31);
      const demoY = h * 0.5 + Math.sin(tElapsed * 3.8) * (h * 0.26);
      const curX = ptr.active ? ptr.x : demoX;
      const curY = ptr.active ? ptr.y : demoY;

      if (item.category === 'cursor_trails' || item.category === 'backgrounds' || item.category === 'animated_themes') {
        if (ts - lastAutoEmit >= (ptr.active ? 18 : 26)) {
          lastAutoEmit = ts;
          spawnTrail(
            item.category === 'cursor_trails' ? curX : Math.random() * w,
            item.category === 'cursor_trails' ? curY : Math.random() * h,
            ptr.active ? 0 : -Math.sin(tElapsed * 1.9) * 35,
            ptr.active ? 0 : Math.cos(tElapsed * 3.8) * 28,
          );
        }
      }

      if (item.category === 'click_effects' || item.category === 'task_effects') {
        if (!ptr.active && ts - lastAutoClick >= (item.category === 'task_effects' ? 1300 : 950)) {
          lastAutoClick = ts;
          spawnBurst(demoX, demoY, item.category === 'task_effects');
        }
      } else if (!isInteractiveCanvasCat && ts - lastAutoEmit >= 85) {
        lastAutoEmit = ts;
        spawnTrail(Math.random() * w, Math.random() * h, 0, -18);
      }

      // Draw expanding ripples
      for (const r of ripples) {
        if (!r.active) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.active = false;
          continue;
        }
        const prog = r.life / r.maxLife;
        r.radius = 6 + (r.maxRadius - 6) * (1 - Math.pow(1 - prog, 3));
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.globalAlpha = Math.max(0, (1 - prog) * 0.9);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.2, (2.2 + selectedTier * 0.4) * (1 - prog * 0.5));
        if (r.shape === 'hex') {
          drawPreviewHex(ctx, r.radius);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, r.radius, 0, Math.PI * 2);
          ctx.stroke();
          if (r.radius > 12) {
            ctx.globalAlpha = Math.max(0, (1 - prog) * 0.45);
            ctx.strokeStyle = r.secondary;
            ctx.beginPath();
            ctx.arc(0, 0, r.radius * 0.62, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Draw pooled particles
      for (const p of particles) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        const prog = p.life / p.maxLife;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        const alpha = Math.max(0, 1 - prog);
        const radius = Math.max(1, p.size * (p.shape === 'jelly' ? 1 + prog * 0.25 : 1 - prog * 0.4));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;

        if (p.shape === 'jelly') {
          ctx.globalAlpha = alpha * 0.5;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 1.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha * 0.92;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (p.shape === 'sparkle') {
          drawPreviewStar4(ctx, radius * 1.35);
        } else if (p.shape === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, radius * 1.5, radius * 0.65, 0, 0, Math.PI * 2);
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
          drawPreviewHex(ctx, radius * 1.3);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw crisp cursor indicator dot when previewing cursor_trails in auto mode
      if (item.category === 'cursor_trails' && !ptr.active) {
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = visual.palette[0];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    window.addEventListener('resize', resize, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open, item, selectedTier, isInteractiveCanvasCat]);

  if (!open || !item || typeof document === 'undefined') return null;

  const rarityMeta = getRarityMeta(item.rarity);
  const pct = Math.max(0, Math.min(1, secondsLeft / PREVIEW_DURATION_SEC));
  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - pct);
  const upgradeCostForSelected =
    selectedTier > 1 ? computeUpgradeTierCost(selectedTier - 1, item.rarity) : null;

  const priceDisplay =
    item.priceMld && item.priceMld > 0 && item.priceMlc > 0
      ? `${formatNumber(item.priceMlc)} MLC + ${formatNumber(item.priceMld)} MLD`
      : item.priceMld && item.priceMld > 0
      ? `${formatNumber(item.priceMld)} MLD`
      : item.priceMlc > 0
      ? `${formatNumber(item.priceMlc)} MLC`
      : 'Miễn phí';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Xem thử trực tiếp: ${item.name}`}
      className="no-print fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/80 p-4"
      onClick={onClose}
    >
      <div
        className={`relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border bg-surface text-ink shadow-2xl ${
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
        {/* Top Bar with Countdown Ring */}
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
              title="Xem lại"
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

        {/* Center Interactive Simulation Stage */}
        <div className="space-y-4 p-5">
          <div
            className="relative h-56 w-full cursor-crosshair select-none overflow-hidden rounded-2xl border border-line bg-zinc-950 shadow-inner"
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              pointerStateRef.current.active = true;
              pointerStateRef.current.x = e.clientX - rect.left;
              pointerStateRef.current.y = e.clientY - rect.top;
            }}
            onPointerLeave={() => {
              pointerStateRef.current.active = false;
            }}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;
              pointerStateRef.current.active = true;
              pointerStateRef.current.x = x;
              pointerStateRef.current.y = y;
              pointerStateRef.current.pendingClicks.push({ x, y });
              setSecondsLeft(PREVIEW_DURATION_SEC);
            }}
          >
            {!isInteractiveCanvasCat && (
              <div className="flex h-full w-full items-center justify-center p-2">
                <CategoryPreviewRenderer
                  itemId={item.id}
                  name={item.name}
                  category={item.category}
                  rarity={item.rarity}
                  colors={item.colors}
                  tier={selectedTier}
                  active={!effectiveReducedMotion}
                  reduceMotion={effectiveReducedMotion}
                  graphicsTier={graphicsTier}
                  currentUserAvatarId={wallet.equipped.avatar}
                  currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
                  currentUserDisplayName={user?.full_name || user?.username}
                  isPlayingAudio={item.isBgm}
                  size="modal"
                  badgeLabel={
                    item.isBgm
                      ? 'Đang phát thử nhạc nền'
                      : item.isSfx
                      ? 'Gói âm thanh tương tác'
                      : selectedTier >= 4
                      ? 'Hào quang Tối Thượng'
                      : 'Xem thử trực tiếp'
                  }
                  className="h-full border-0"
                />
              </div>
            )}

            {isInteractiveCanvasCat && (
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 25% 25%, ${item.colors[0]}33, transparent 58%), radial-gradient(circle at 78% 72%, ${item.colors[1]}28, transparent 58%), #090d1a`,
                }}
              />
            )}

            {/* Live Interactive Canvas Simulation Layer */}
            <canvas
              ref={stageCanvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {isInteractiveCanvasCat && (
              <div className="pointer-events-none absolute bottom-2.5 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-medium text-white/90">
                <MousePointerClick className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {item.category === 'cursor_trails'
                    ? 'Di chuột hoặc chạm lướt trong khung để thử vệt con trỏ'
                    : item.category === 'click_effects'
                    ? 'Chạm / bấm bất kỳ điểm nào trong khung để thử sóng chạm'
                    : 'Chạm vào khung để kích hoạt hiệu ứng trực tiếp'}
                </span>
              </div>
            )}

            {(item.isBgm || item.isSfx) && (
              <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">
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
                  Chi phí nâng: {formatNumber(upgradeCostForSelected.mlc)} MLC +{' '}
                  {formatNumber(upgradeCostForSelected.mld)} MLD
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                { tier: 1, label: 'Bậc 1 · Cơ bản' },
                { tier: 2, label: 'Bậc 2 · Tinh Anh' },
                { tier: 3, label: 'Bậc 3 · Hiếm' },
                { tier: 4, label: 'Bậc 4 · Sử Thi' },
                { tier: 5, label: 'Bậc 5 · Huyền Thoại' },
                { tier: 6, label: 'Bậc 6 · Thần Thoại' },
                { tier: 7, label: 'Bậc 7 · Siêu Việt' },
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
            {onTryOnStudio && (
              <button
                type="button"
                onClick={() => {
                  onTryOnStudio();
                  onClose();
                }}
                className="btn-secondary min-h-[42px] px-3.5 text-xs font-bold"
              >
                <Sparkles className="h-4 w-4 text-fuchsia-500" />
                Thử phối đồ
              </button>
            )}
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

            {item.owned && item.supportsTierUpgrade && (item.currentTier || 1) < 7 && onUpgradeTier ? (
              <button
                type="button"
                onClick={() => onUpgradeTier((item.currentTier || 1) + 1)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 px-4 text-xs font-bold text-fuchsia-700 hover:bg-fuchsia-500/25 dark:text-fuchsia-300"
              >
                <ArrowUpCircle className="h-4 w-4" />
                {computeUpgradeTierCost(item.currentTier || 1, item.rarity)?.label || 'Nâng Bậc'}
              </button>
            ) : null}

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
                {Number(item.priceMld) > 0 ? (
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
