import React from 'react';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Eye,
  EyeOff,
  Gem,
  Lock,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { RARITY_META } from '@/catalog';
import {
  ENGINE_LABELS,
  STYLE_TAG_LABELS,
  computeUpgradeTierCost,
  type Phase2ExpansionItem,
} from '@/catalog/shopTaxonomy';
import { Shop3DPreview, VipArtworkPreview } from '@/effects/Shop3DPreview';
import { playSfx } from '@/effects/soundEngine';
import { useInViewport } from '@/hooks/useInViewport';

export interface Phase2ExpansionCardProps {
  item: Phase2ExpansionItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  reduceMotion: boolean;
  allowHeavyPreview: boolean;
  cosmeticTier?: number;
  upgradingTier?: boolean;
  onBuy: (item: Phase2ExpansionItem) => void;
  onEquip: (item: Phase2ExpansionItem) => void;
  onPreview: (item: Phase2ExpansionItem) => void;
  onPlayAudio?: (item: Phase2ExpansionItem) => void;
  onUpgradeTier?: (item: Phase2ExpansionItem) => void;
  onHoverStart?: (itemId: string) => void;
  onHoverEnd?: () => void;
}

/**
 * High-FPS viewport-gated Shop v5 expansion card:
 * - Zero technical engine jargon (100% plain Vietnamese labels).
 * - Explicit MLC / MLD currency units on 100% of Buy & Upgrade buttons.
 * - GPU-only multi-layer SVG/CSS artwork (zero per-card <canvas> loops).
 */
export const Phase2ExpansionCard: React.FC<Phase2ExpansionCardProps> = ({
  item,
  owned,
  equipped,
  isPreviewing,
  reduceMotion,
  allowHeavyPreview,
  cosmeticTier = 1,
  upgradingTier = false,
  onBuy,
  onEquip,
  onPreview,
  onPlayAudio,
  onUpgradeTier,
  onHoverStart,
  onHoverEnd,
}) => {
  const { ref, inView } = useInViewport<HTMLElement>();
  const rarityMeta = RARITY_META[item.rarity] ?? RARITY_META.common;
  const [c0, c1, c2] = item.colors;
  const isAudio = item.category === 'sound_packs' || item.category === 'bgm_packs';
  const is3D = item.engine === 'glb3d' || item.engine === 'webgl2';
  const liveAnim = inView && !reduceMotion && (isPreviewing || allowHeavyPreview);
  const upgradeCost =
    owned &&
    onUpgradeTier &&
    (item.category === 'avatar_frames' ||
      item.category === 'ui_effects' ||
      item.category === 'animated_themes' ||
      item.category === 'backgrounds' ||
      item.rarity === 'epic' ||
      item.rarity === 'legendary' ||
      item.rarity === 'mythic')
      ? computeUpgradeTierCost(cosmeticTier, item.rarity)
      : null;

  const tierCardClass =
    cosmeticTier >= 4
      ? 'ml-tier-card-4'
      : cosmeticTier === 3
      ? 'ml-tier-card-3'
      : cosmeticTier === 2
      ? 'ml-tier-card-2'
      : '';

  return (
    <article
      ref={ref}
      onMouseEnter={() => {
        playSfx('hover');
        onHoverStart?.(item.id);
      }}
      onMouseLeave={() => onHoverEnd?.()}
      className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${tierCardClass} ${
        isPreviewing
          ? 'ring-2 ring-accent-500 shadow-lg'
          : equipped
          ? 'ring-2 ring-status-success/80'
          : 'hover:border-line-strong'
      }`}
      style={{
        borderColor: isPreviewing ? undefined : rarityMeta.borderColor,
      }}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
            >
              {rarityMeta.label}
            </span>
            {owned && cosmeticTier >= 2 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold text-white ${
                  cosmeticTier >= 4
                    ? 'ml-tier-badge-4'
                    : cosmeticTier === 3
                    ? 'ml-tier-badge-3'
                    : 'ml-tier-badge-2'
                }`}
              >
                {cosmeticTier >= 4 ? 'Bậc 4 VIP' : `Bậc ${cosmeticTier}`}
              </span>
            )}
          </div>
          <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
            {STYLE_TAG_LABELS[item.style] ?? item.style}
          </span>
        </div>

        {/* Rich Multi-Layer GPU-Only Preview Stage */}
        <div className="relative h-24 w-full overflow-hidden rounded-xl border border-black/15">
          {is3D ? (
            <Shop3DPreview
              itemId={item.id}
              name={item.name}
              colors={item.colors}
              rarity={item.rarity}
              tier={cosmeticTier}
              modelGlbUrl={item.model_glb}
              active={liveAnim}
              reduceMotion={reduceMotion}
              badgeText={ENGINE_LABELS[item.engine]}
            />
          ) : isAudio ? (
            <div
              className="flex h-full w-full flex-col items-center justify-center gap-2 p-2.5"
              style={{
                background: `radial-gradient(circle at 28% 30%, ${c1}55, transparent 62%), linear-gradient(135deg, ${c0}dd, #0b1120)`,
              }}
            >
              <div className="flex h-8 items-end gap-1" aria-hidden="true">
                {[0.4, 0.85, 0.55, 1, 0.65, 0.9, 0.45].map((h, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full transition-all ${liveAnim ? 'animate-pulse' : ''}`}
                    style={{
                      height: `${Math.round(h * 26)}px`,
                      backgroundColor: idx % 2 === 0 ? c1 : c2,
                    }}
                  />
                ))}
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white">
                <Volume2 className="h-3 w-3 text-cyan-300" />
                {ENGINE_LABELS[item.engine]}
              </span>
            </div>
          ) : item.category === 'chat_bubbles' ? (
            <div
              className="flex h-full w-full items-center justify-center p-3"
              style={{ background: `linear-gradient(135deg, ${c0}22, ${c1}18)` }}
            >
              <div
                className="max-w-[92%] rounded-2xl rounded-bl-sm border-2 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm"
                style={{
                  background: `linear-gradient(135deg, ${c0}, ${c1})`,
                  borderColor: c2,
                }}
              >
                Cùng chinh phục điểm 10!
              </div>
            </div>
          ) : (
            <VipArtworkPreview
              itemId={item.id}
              name={item.name}
              colors={item.colors}
              rarity={item.rarity}
              tier={cosmeticTier}
              active={liveAnim}
              reduceMotion={reduceMotion}
              badgeText={ENGINE_LABELS[item.engine]}
            />
          )}

          {!owned && (item.price > 0 || (item.price_mld && item.price_mld > 0)) && (
            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white">
              <Lock className="h-3 w-3" />
            </span>
          )}
        </div>

        <div>
          <h3 className="truncate text-sm font-bold text-ink" title={item.name}>
            {item.name}
          </h3>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
            {item.description}
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex items-center gap-1.5">
          {isAudio && onPlayAudio ? (
            <button
              type="button"
              onClick={() => onPlayAudio(item)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Play className="h-3.5 w-3.5 text-accent-600" />
              <span>Nghe thử</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onPreview(item)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                isPreviewing
                  ? 'border-accent-500 bg-accent-600/15 text-accent-600'
                  : 'border-line bg-surface-muted/70 text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              {isPreviewing ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Đang thử</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Xem thử</span>
                </>
              )}
            </button>
          )}

          {equipped ? (
            <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2.5 text-xs font-bold text-status-success">
              <Check className="h-3.5 w-3.5" />
              Đang dùng
            </span>
          ) : owned || (item.price === 0 && !item.price_mld) ? (
            <button
              type="button"
              onClick={() => onEquip(item)}
              className="btn-secondary min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent-600" />
              <span>Trang bị</span>
            </button>
          ) : item.price_mld && item.price_mld > 0 ? (
            <button
              type="button"
              onClick={() => onBuy(item)}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110"
            >
              <Gem className="h-3.5 w-3.5" />
              <span className="tabular-nums">{item.price_mld.toLocaleString('vi-VN')} MLD</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBuy(item)}
              className="btn-accent min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
            >
              <Coins className="h-3.5 w-3.5" />
              <span className="tabular-nums">{item.price.toLocaleString('vi-VN')} MLC</span>
            </button>
          )}
        </div>

        {upgradeCost && onUpgradeTier && (
          <button
            type="button"
            disabled={upgradingTier}
            onClick={() => onUpgradeTier(item)}
            className="inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 text-[10.5px] font-semibold text-fuchsia-700 transition-colors hover:bg-fuchsia-500/20 disabled:opacity-50 dark:text-fuchsia-300"
          >
            <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{upgradingTier ? 'Đang nâng cấp...' : upgradeCost.label}</span>
          </button>
        )}
      </div>
    </article>
  );
};
