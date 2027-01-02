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
} from 'lucide-react';
import { getRarityMeta } from '@/catalog/types';
import {
  ENGINE_LABELS,
  STYLE_TAG_LABELS,
  computeUpgradeTierCost,
  type Phase2ExpansionItem,
} from '@/catalog/shopTaxonomy';
import { getTierDisplayMetaV7 } from '@/lib/apiV7ShopSocial';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { playSfx } from '@/effects/soundEngine';
import { useInViewport } from '@/hooks/useInViewport';
import { formatNumber } from '@/lib/format';

export interface Phase2ExpansionCardProps {
  item: Phase2ExpansionItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  reduceMotion: boolean;
  allowHeavyPreview: boolean;
  graphicsTier?: number;
  cosmeticTier?: number;
  quantity?: number;
  upgradingTier?: boolean;
  batchMode?: boolean;
  batchSelected?: boolean;
  onToggleBatchSelect?: () => void;
  currentUserAvatarId?: string | null;
  currentUserCustomAvatarUrl?: string | null;
  currentUserDisplayName?: string | null;
  onBuy: (item: Phase2ExpansionItem) => void;
  onEquip: (item: Phase2ExpansionItem) => void;
  onPreview: (item: Phase2ExpansionItem) => void;
  onPlayAudio?: (item: Phase2ExpansionItem) => void;
  onUpgradeTier?: (item: Phase2ExpansionItem) => void;
  onHoverStart?: (itemId: string) => void;
  onHoverEnd?: () => void;
}

/**
 * High-FPS viewport-gated Shop v6 expansion card:
 * - Strict Category Preview Renderer (1:1 circular avatars & frames around user avatar, 16:9 banners, etc.)
 * - Zero technical jargon (100% natural Vietnamese labels).
 * - Supports all 7 AAA rarity tiers (C/R/SR/S/SS/SSS/LIMITED) & Tier 1->4 upgrades.
 */
export const Phase2ExpansionCard: React.FC<Phase2ExpansionCardProps> = React.memo(
  ({
    item,
    owned,
    equipped,
    isPreviewing,
    reduceMotion,
    allowHeavyPreview,
    graphicsTier = 4,
    cosmeticTier = 1,
    quantity = 1,
    upgradingTier = false,
    batchMode = false,
    batchSelected = false,
    onToggleBatchSelect,
    currentUserAvatarId,
    currentUserCustomAvatarUrl,
    currentUserDisplayName,
    onBuy,
    onEquip,
    onPreview,
    onPlayAudio,
    onUpgradeTier,
    onHoverStart,
    onHoverEnd,
  }) => {
    const { ref, inView } = useInViewport<HTMLElement>();
    const rarityMeta = getRarityMeta(item.rarity);
    const isAudio =
      item.category === 'sound_packs' ||
      item.category === 'bgm_packs' ||
      item.category === 'voice_packs';
    const liveAnim = inView && !reduceMotion && graphicsTier >= 3 && (isPreviewing || allowHeavyPreview || cosmeticTier >= 2);
    const upgradeCost =
      owned &&
      onUpgradeTier &&
      (item.category === 'avatar_frames' ||
        item.category === 'ui_effects' ||
        item.category === 'animated_themes' ||
        item.category === 'backgrounds' ||
        item.category === 'titles' ||
        item.category === 'banners' ||
        item.rarity === 'epic' ||
        item.rarity === 'legendary' ||
        item.rarity === 'mythic' ||
        item.rarity === 'supreme' ||
        item.rarity === 'limited')
        ? computeUpgradeTierCost(cosmeticTier, item.rarity)
        : null;

    const tierMeta = getTierDisplayMetaV7(cosmeticTier);
    const tierCardClass =
      cosmeticTier >= 2
        ? tierMeta.cardClass
        : item.rarity === 'supreme'
        ? 'ml-rarity-card-supreme'
        : item.rarity === 'limited'
        ? 'ml-rarity-card-limited'
        : '';

    const rarityBadgeExtraClass =
      item.rarity === 'supreme'
        ? 'ml-rarity-badge-sss'
        : item.rarity === 'limited'
        ? 'ml-rarity-badge-limited'
        : '';

    const isSoldOut = typeof item.stock_remaining === 'number' && item.stock_remaining <= 0;

    return (
      <article
        ref={ref}
        onMouseEnter={() => {
          playSfx('hover');
          onHoverStart?.(item.id);
        }}
        onMouseLeave={() => onHoverEnd?.()}
        className={`card ml-shop-card-anchor ml-virtual-card relative flex flex-col justify-between p-3.5 transition-all ${tierCardClass} ${
          !inView ? 'ml-offscreen-paused' : ''
        } ${
          batchSelected
            ? 'ring-2 ring-fuchsia-500 shadow-lg'
            : isPreviewing
            ? 'ring-2 ring-accent-500 shadow-lg'
            : equipped
            ? 'ring-2 ring-status-success/80'
            : 'hover:border-line-strong'
        }`}
        style={{
          borderColor: isPreviewing ? undefined : rarityMeta.borderColor,
        }}
      >
        <div className="relative z-10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex flex-wrap items-center gap-1">
              {batchMode && onToggleBatchSelect && (
                <button
                  type="button"
                  onClick={onToggleBatchSelect}
                  aria-pressed={batchSelected}
                  className={`flex h-6 w-6 items-center justify-center rounded-lg border text-[11px] font-bold transition-colors ${
                    batchSelected
                      ? 'border-fuchsia-500 bg-fuchsia-600 text-white'
                      : 'border-line bg-surface text-ink-muted hover:border-fuchsia-400'
                  }`}
                  title="Chọn cho thao tác hàng loạt"
                >
                  {batchSelected ? <Check className="h-3.5 w-3.5" /> : null}
                </button>
              )}
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${rarityBadgeExtraClass}`}
                style={
                  rarityBadgeExtraClass
                    ? undefined
                    : { backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }
                }
              >
                {rarityMeta.label}
              </span>
              {owned && cosmeticTier >= 2 && (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${tierMeta.badgeClass}`}>
                  {tierMeta.name}
                </span>
              )}
              {owned && quantity > 1 && (
                <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink">
                  x{quantity}
                </span>
              )}
            </div>
            <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
              {STYLE_TAG_LABELS[item.style] ?? ENGINE_LABELS[item.engine] ?? 'Phong cách'}
            </span>
          </div>

          {/* P0.1 Strict Category Preview Stage */}
          <div className="relative">
            <CategoryPreviewRenderer
              itemId={item.id}
              name={item.name}
              category={item.category}
              underlyingCategory={item.underlying_category}
              rarity={item.rarity}
              colors={item.colors}
              vfxPreset={item.vfx_preset}
              tier={cosmeticTier}
              active={liveAnim}
              reduceMotion={reduceMotion}
              graphicsTier={graphicsTier}
              currentUserAvatarId={currentUserAvatarId}
              currentUserCustomAvatarUrl={currentUserCustomAvatarUrl}
              currentUserDisplayName={currentUserDisplayName}
              stockRemaining={item.stock_remaining}
              stockTotal={item.stock_total}
              saleEndsAt={item.sale_ends_at}
              badgeLabel={ENGINE_LABELS[item.engine]}
              onPlayAudioSample={isAudio && onPlayAudio ? () => onPlayAudio(item) : undefined}
            />
            {!owned && (item.price > 0 || Number(item.price_mld) > 0) ? (
              <span className="pointer-events-none absolute right-2 top-2 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white">
                <Lock className="h-3 w-3" />
              </span>
            ) : null}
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

        <div className="relative z-10 mt-3 space-y-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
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
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                  isPreviewing
                    ? 'border-accent-500 bg-accent-600/15 text-accent-600'
                    : 'border-line bg-surface-muted/70 text-ink-secondary hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {isPreviewing ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    <span>Đang thử</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span>Xem thử</span>
                  </>
                )}
              </button>
            )}

            {equipped ? (
              <span className="inline-flex min-h-[38px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2 text-xs font-bold text-status-success">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Đang dùng</span>
              </span>
            ) : owned ? (
              <button
                type="button"
                onClick={() => onEquip(item)}
                className="btn-secondary min-h-[38px] min-w-0 flex-1 px-2 py-1.5 text-xs font-semibold"
              >
                <span className="truncate">Trang bị</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSoldOut}
                onClick={() => onBuy(item)}
                title={
                  Number(item.price_mld) > 0
                    ? item.price > 0
                      ? `${formatNumber(item.price)} MLC + ${formatNumber(Number(item.price_mld))} MLD`
                      : `${formatNumber(Number(item.price_mld))} MLD`
                    : `${formatNumber(item.price)} MLC`
                }
                className="btn-accent min-h-[38px] min-w-0 flex-1 overflow-hidden px-2 py-1.5 text-[11px] font-semibold disabled:opacity-50"
              >
                {isSoldOut ? (
                  <span className="truncate">Đã hết bản</span>
                ) : Number(item.price_mld) > 0 ? (
                  <>
                    <Gem className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate tabular-nums">
                      {item.price > 0
                        ? `${formatNumber(item.price)} + ${formatNumber(Number(item.price_mld))} MLD`
                        : `${formatNumber(Number(item.price_mld))} MLD`}
                    </span>
                  </>
                ) : item.price === 0 ? (
                  <span className="truncate">Nhận miễn phí</span>
                ) : (
                  <>
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate tabular-nums">{formatNumber(item.price)} MLC</span>
                  </>
                )}
              </button>
            )}
          </div>

          {upgradeCost && onUpgradeTier && (() => {
            const shortTierName =
              upgradeCost.badgeLabel.split('·')[1]?.trim() || `Bậc ${upgradeCost.toTier}`;
            return (
              <button
                type="button"
                disabled={upgradingTier}
                onClick={() => onUpgradeTier(item)}
                className="flex min-h-[46px] w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1.5 text-center transition-colors hover:bg-fuchsia-500/20 disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-1 text-[11px] font-bold leading-tight text-fuchsia-700 dark:text-fuchsia-300">
                  {upgradingTier ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {upgradingTier
                      ? 'Đang nâng bậc...'
                      : `Nâng Bậc ${upgradeCost.toTier} · ${shortTierName}`}
                  </span>
                </span>
                <span className="flex flex-wrap items-center justify-center gap-1 font-mono text-[10px] font-bold tabular-nums">
                  <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                    🪙 {formatNumber(upgradeCost.mlc)} MLC
                  </span>
                  {upgradeCost.mld > 0 && (
                    <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-sky-700 dark:text-cyan-300">
                      💎 {formatNumber(upgradeCost.mld)} MLD
                    </span>
                  )}
                </span>
              </button>
            );
          })()}
        </div>
      </article>
    );
  }
);

Phase2ExpansionCard.displayName = 'Phase2ExpansionCard';

export default Phase2ExpansionCard;
