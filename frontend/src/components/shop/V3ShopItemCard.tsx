import React from 'react';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Eye,
  EyeOff,
  Lock,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  type AnimatedThemeItem,
  type AnyV3ExtensionItem,
  type BannerItem,
  type BgmPackItem,
  type ChatBubbleItem,
  type StickerPackItem,
} from '@/catalog';
import { getRarityMeta } from '@/catalog/types';
import { computeUpgradeTierCost } from '@/catalog/shopTaxonomy';
import { TIER_VISUAL_UNLOCKS_VI } from '@/catalog/curatedV8Catalog';
import { getTierDisplayMetaV7 } from '@/lib/apiV7ShopSocial';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { playSfx } from '@/effects/soundEngine';
import { useInViewport } from '@/hooks/useInViewport';
import { formatNumber } from '@/lib/format';

export interface V3ShopItemCardProps {
  item: AnyV3ExtensionItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  isPlayingBgm?: boolean;
  reduceMotion?: boolean;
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
  onBuy: (item: AnyV3ExtensionItem) => void;
  onEquip: (item: AnyV3ExtensionItem) => void;
  onPreview: (item: AnyV3ExtensionItem) => void;
  onUpgradeTier?: (item: AnyV3ExtensionItem) => void;
}

function extractV3Colors(item: AnyV3ExtensionItem): [string, string, string] {
  if (item.category === 'banners') {
    const b = item as BannerItem;
    return b.config.colors;
  }
  if (item.category === 'chat_bubbles') {
    const cb = item as ChatBubbleItem;
    return [cb.config.bgGradient[0], cb.config.bgGradient[1], cb.config.borderColor];
  }
  if (item.category === 'bgm_packs') {
    const bgm = item as BgmPackItem;
    return ['#0B1120', bgm.config?.accentColor || '#6366F1', '#38BDF8'];
  }
  if (item.category === 'animated_themes') {
    const anim = item as AnimatedThemeItem;
    return anim.config?.palette || ['#6366F1', '#0EA5E9', '#EC4899'];
  }
  if (item.category === 'pets') {
    return [item.config.primaryColor, item.config.accentColor, item.config.secondaryColor];
  }
  const sp = item as StickerPackItem;
  return [sp.config.themeColor || '#4F46E5', '#0EA5E9', '#F59E0B'];
}

export const V3ShopItemCard: React.FC<V3ShopItemCardProps> = React.memo(
  ({
    item,
    owned,
    equipped,
    isPreviewing,
    isPlayingBgm = false,
    reduceMotion = false,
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
    onUpgradeTier,
  }) => {
    const [compareNextTier, setCompareNextTier] = React.useState(false);
    const { ref, inView } = useInViewport<HTMLElement>();
    const rarityMeta = getRarityMeta(item.rarity);
    const isAudioItem = item.category === 'bgm_packs';
    const allowMotion = inView && !reduceMotion && graphicsTier >= 3;
    const colors = extractV3Colors(item);
    const upgradeCost =
      owned &&
      onUpgradeTier &&
      (item.category === 'banners' ||
        item.category === 'animated_themes' ||
        item.category === 'pets' ||
        item.category === 'chat_bubbles')
        ? computeUpgradeTierCost(cosmeticTier, item.rarity)
        : null;
    const displayedTier = compareNextTier && upgradeCost ? upgradeCost.toTier : cosmeticTier;

    const tierMeta = getTierDisplayMetaV7(cosmeticTier);
    const tierCardClass = cosmeticTier >= 2 ? tierMeta.cardClass : '';

    const bgmMeta = item.category === 'bgm_packs' ? (item as BgmPackItem).config : null;
    const stickers = item.category === 'stickers' ? (item as StickerPackItem).config.stickers : undefined;

    return (
      <article
        ref={ref}
        onMouseEnter={() => playSfx('hover')}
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
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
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
            {item.price === 0 && (
              <span className="rounded-full bg-status-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-status-success">
                Miễn phí
              </span>
            )}
          </div>

          <div className="relative">
            <CategoryPreviewRenderer
              itemId={item.id}
              name={item.name}
              category={item.category}
              rarity={item.rarity}
              colors={colors}
              tier={displayedTier}
              active={allowMotion}
              reduceMotion={reduceMotion}
              graphicsTier={graphicsTier}
              currentUserAvatarId={currentUserAvatarId}
              currentUserCustomAvatarUrl={currentUserCustomAvatarUrl}
              currentUserDisplayName={currentUserDisplayName}
              bpm={bgmMeta?.bpm}
              isPlayingAudio={isPlayingBgm}
              stickers={stickers}
            />
            {upgradeCost && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCompareNextTier((v) => !v);
                }}
                title={TIER_VISUAL_UNLOCKS_VI[upgradeCost.toTier]?.summary}
                className={`absolute left-2 top-2 z-20 rounded-full px-2 py-0.5 text-[9.5px] font-bold shadow transition-colors ${
                  compareNextTier
                    ? 'bg-fuchsia-600 text-white'
                    : 'bg-black/65 text-white/95 hover:bg-black/80'
                }`}
              >
                {compareNextTier ? `Xem Bậc ${upgradeCost.toTier}` : `So sánh Bậc ${upgradeCost.toTier}`}
              </button>
            )}
            {!owned && item.price > 0 && (
              <span className="pointer-events-none absolute right-2 top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white">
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

        <div className="relative z-10 mt-3 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPreview(item)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                isPreviewing || isPlayingBgm
                  ? 'border-accent-500 bg-accent-600/15 text-accent-600'
                  : 'border-line bg-surface-muted/70 text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              {isAudioItem ? (
                isPlayingBgm ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Nghe thử</span>
                  </>
                )
              ) : isPreviewing ? (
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

            {equipped ? (
              <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2.5 text-xs font-bold text-status-success">
                <Check className="h-3.5 w-3.5" />
                Đang dùng
              </span>
            ) : owned ? (
              <button
                type="button"
                onClick={() => onEquip(item)}
                className="btn-secondary min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
              >
                Trang bị
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onBuy(item)}
                className="btn-accent min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
              >
                <Coins className="h-3.5 w-3.5" />
                <span className="tabular-nums">{formatNumber(item.price)} MLC</span>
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

V3ShopItemCard.displayName = 'V3ShopItemCard';

export default V3ShopItemCard;
