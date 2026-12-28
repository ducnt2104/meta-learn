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
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { playSfx } from '@/effects/soundEngine';
import { useInViewport } from '@/hooks/useInViewport';

export interface V3ShopItemCardProps {
  item: AnyV3ExtensionItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  isPlayingBgm?: boolean;
  reduceMotion?: boolean;
  graphicsTier?: number;
  cosmeticTier?: number;
  upgradingTier?: boolean;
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
    upgradingTier = false,
    currentUserAvatarId,
    currentUserCustomAvatarUrl,
    currentUserDisplayName,
    onBuy,
    onEquip,
    onPreview,
    onUpgradeTier,
  }) => {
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

    const tierCardClass =
      cosmeticTier >= 4
        ? 'ml-tier-card-4 ml-card-3d-tilt'
        : cosmeticTier === 3
        ? 'ml-tier-card-3 ml-card-3d-tilt'
        : cosmeticTier === 2
        ? 'ml-tier-card-2'
        : '';

    const bgmMeta = item.category === 'bgm_packs' ? (item as BgmPackItem).config : null;
    const stickers = item.category === 'stickers' ? (item as StickerPackItem).config.stickers : undefined;

    return (
      <article
        ref={ref}
        onMouseEnter={() => playSfx('hover')}
        className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${tierCardClass} ${
          !inView ? 'ml-offscreen-paused' : ''
        } ${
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
                  {cosmeticTier >= 4 ? 'Bậc 4 Tối Thượng' : `Bậc ${cosmeticTier}`}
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
              tier={cosmeticTier}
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

        <div className="mt-3 space-y-1.5">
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
                <span className="tabular-nums">{item.price.toLocaleString('vi-VN')} MLC</span>
              </button>
            )}
          </div>

          {upgradeCost && onUpgradeTier && (
            <button
              type="button"
              disabled={upgradingTier}
              onClick={() => onUpgradeTier(item)}
              className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 text-[11px] font-bold text-fuchsia-700 transition-colors hover:bg-fuchsia-500/20 disabled:opacity-50 dark:text-fuchsia-300"
            >
              {upgradingTier ? (
                <Sparkles className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{upgradeCost.label}</span>
            </button>
          )}
        </div>
      </article>
    );
  }
);

V3ShopItemCard.displayName = 'V3ShopItemCard';

export default V3ShopItemCard;
