import React from 'react';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Eye,
  EyeOff,
  Lock,
  Music2,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  RARITY_META,
  type AnimatedThemeItem,
  type AnyV3ExtensionItem,
  type BannerItem,
  type BgmPackItem,
  type StickerPackItem,
} from '@/catalog';
import { computeUpgradeTierCost } from '@/catalog/shopTaxonomy';
import { VipArtworkPreview } from '@/effects/Shop3DPreview';
import { StudyPetRenderer } from '@/effects/StudyPetRenderer';
import { playSfx } from '@/effects/soundEngine';
import { useInViewport } from '@/hooks/useInViewport';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export interface V3ShopItemCardProps {
  item: AnyV3ExtensionItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  isPlayingBgm?: boolean;
  reduceMotion?: boolean;
  cosmeticTier?: number;
  upgradingTier?: boolean;
  onBuy: (item: AnyV3ExtensionItem) => void;
  onEquip: (item: AnyV3ExtensionItem) => void;
  onPreview: (item: AnyV3ExtensionItem) => void;
  onUpgradeTier?: (item: AnyV3ExtensionItem) => void;
}

const V3VisualStage: React.FC<{
  item: AnyV3ExtensionItem;
  isPlayingBgm?: boolean;
  allowMotion: boolean;
  cosmeticTier: number;
}> = ({ item, isPlayingBgm, allowMotion, cosmeticTier }) => {
  if (item.category === 'stickers') {
    const sp = item as StickerPackItem;
    return (
      <div className="grid h-24 w-full grid-cols-3 gap-1.5 rounded-xl border border-line bg-surface-muted/40 p-2">
        {sp.config.stickers.slice(0, 6).map((st) => (
          <div
            key={st.code}
            className="flex items-center justify-center gap-1 rounded-lg px-1 text-center text-sm font-semibold"
            style={{ backgroundColor: st.bg, color: st.accent }}
            title={st.label}
          >
            <span>{st.glyph}</span>
          </div>
        ))}
      </div>
    );
  }
  if (item.category === 'pets') {
    return (
      <div className="flex h-24 w-full items-center justify-center rounded-xl border border-line bg-surface-muted/40 p-2">
        <StudyPetRenderer petId={item.id} xp={600} mood="happy" size={80} reduceMotion={!allowMotion} />
      </div>
    );
  }

  let stage: {
    background?: string;
    color?: string;
    accent?: string;
    animated?: boolean;
    borderColor?: string;
    boxShadow?: string | null;
    bpm?: number;
    barsPx?: number[];
  } = {};

  if (isWasmMainReady()) {
    try {
      stage = JSON.parse(
        getWasmSync().v3_shop_stage_style_json(JSON.stringify(item), Boolean(isPlayingBgm))
      );
    } catch {
      // fall through cleanly
    }
  }

  if (item.category === 'banners') {
    const b = item as BannerItem;
    const isHigh = item.rarity === 'epic' || item.rarity === 'legendary' || item.rarity === 'mythic';
    if (isHigh) {
      return (
        <div className="relative h-24 w-full overflow-hidden rounded-xl border border-black/15">
          <VipArtworkPreview
            itemId={item.id}
            name={item.name}
            colors={b.config.colors}
            rarity={item.rarity}
            tier={cosmeticTier}
            active={allowMotion}
            reduceMotion={!allowMotion}
            badgeText={b.config.animated ? 'Ảnh bìa động' : 'Ảnh bìa VIP'}
          />
        </div>
      );
    }
    return (
      <div
        className="relative flex h-24 w-full flex-col justify-between overflow-hidden rounded-xl border border-black/15 p-3"
        style={{
          background:
            stage.background ||
            `linear-gradient(135deg, ${b.config.colors[0]}, ${b.config.colors[1]}, ${b.config.colors[2]})`,
          color: stage.color || b.config.textColor || '#fff',
        }}
      >
        <div className="flex items-center justify-between text-[10px] font-bold opacity-90">
          <span>Ảnh bìa hồ sơ</span>
          {(stage.animated || b.config.animated) && (
            <span className="rounded-full bg-black/55 px-1.5 py-0.5 text-[9px]">Chuyển động</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span
            className="h-7 w-7 rounded-full border-2 border-white/70 shadow"
            style={{ backgroundColor: stage.accent || b.config.accent }}
          />
          <div className="space-y-1">
            <span className="block h-2 w-20 rounded-full bg-white/85" />
            <span className="block h-1.5 w-12 rounded-full bg-white/50" />
          </div>
        </div>
      </div>
    );
  }
  if (item.category === 'chat_bubbles') {
    return (
      <div className="flex h-24 w-full items-center justify-center rounded-xl border border-line bg-surface-muted/50 p-3">
        <div
          className="max-w-[90%] rounded-2xl rounded-bl-sm border-2 px-3 py-2 text-xs font-semibold shadow-sm"
          style={{
            background: stage.background || 'linear-gradient(135deg, #4f46e5, #0ea5e9)',
            borderColor: stage.borderColor || '#38bdf8',
            color: stage.color || '#ffffff',
            boxShadow: stage.boxShadow || undefined,
          }}
        >
          Chúc bạn ôn thi đạt điểm cao nhé! ✨
        </div>
      </div>
    );
  }
  if (item.category === 'bgm_packs') {
    const bgm = item as BgmPackItem;
    const accent = stage.accent || bgm.config?.accentColor || '#6366F1';
    return (
      <div
        className="relative flex h-24 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-line p-3"
        style={{
          background:
            stage.background ||
            `radial-gradient(circle at 25% 25%, ${accent}33, transparent 60%), linear-gradient(135deg, #0b1120, ${accent}22)`,
        }}
      >
        <div className="flex h-7 items-end gap-1">
          {(stage.barsPx || [12, 23, 17, 26, 14, 21, 13]).map((h, i) => (
            <span
              key={i}
              className={`w-1.5 rounded-full transition-all ${
                isPlayingBgm && allowMotion ? 'animate-pulse' : ''
              }`}
              style={{ height: `${h}px`, backgroundColor: accent }}
            />
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/90">
          <Music2 className="h-3.5 w-3.5" style={{ color: accent }} />
          {stage.bpm ?? bgm.config?.bpm ?? 78} BPM · Nhạc nền tập trung
        </span>
      </div>
    );
  }
  const anim = item as AnimatedThemeItem;
  return (
    <div className="relative h-24 w-full overflow-hidden rounded-xl border border-black/15">
      <VipArtworkPreview
        itemId={item.id}
        name={item.name}
        colors={anim.config?.palette || ['#6366F1', '#0EA5E9', '#EC4899']}
        rarity={item.rarity}
        tier={cosmeticTier}
        active={allowMotion}
        reduceMotion={!allowMotion}
        badgeText="Hiệu ứng nền mượt"
      />
    </div>
  );
};

export const V3ShopItemCard: React.FC<V3ShopItemCardProps> = ({
  item,
  owned,
  equipped,
  isPreviewing,
  isPlayingBgm = false,
  reduceMotion = false,
  cosmeticTier = 1,
  upgradingTier = false,
  onBuy,
  onEquip,
  onPreview,
  onUpgradeTier,
}) => {
  const { ref, inView } = useInViewport<HTMLElement>();
  const rarityMeta = RARITY_META[item.rarity];
  const isAudioItem = item.category === 'bgm_packs';
  const allowMotion = inView && !reduceMotion;
  const upgradeCost =
    owned &&
    onUpgradeTier &&
    (item.category === 'banners' || item.category === 'animated_themes' || item.category === 'pets')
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
      onMouseEnter={() => playSfx('hover')}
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
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-1.5">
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
          {item.price === 0 ? (
            <span className="rounded-full bg-status-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-status-success">
              Miễn phí
            </span>
          ) : !owned ? (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-ink-muted">
              <Lock className="h-3 w-3" />
              Chưa mở
            </span>
          ) : null}
        </div>

        <V3VisualStage
          item={item}
          isPlayingBgm={isPlayingBgm}
          allowMotion={allowMotion}
          cosmeticTier={cosmeticTier}
        />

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
            <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-3 text-xs font-bold text-status-success">
              <Check className="h-3.5 w-3.5" />
              Đang dùng
            </span>
          ) : owned ? (
            <button
              type="button"
              onClick={() => onEquip(item)}
              className="btn-secondary min-h-[38px] flex-1 px-3 py-1.5 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent-600" />
              Trang bị
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBuy(item)}
              className="btn-accent min-h-[38px] flex-1 px-3 py-1.5 text-xs font-semibold"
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

export default V3ShopItemCard;
