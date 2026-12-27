import React from 'react';
import { Check, Coins, Eye, EyeOff, Lock, Music2, Pause, Play, Sparkles } from 'lucide-react';
import {
  RARITY_META,
  type AnimatedThemeItem,
  type AnyV3ExtensionItem,
  type BannerItem,
  type BgmPackItem,
  type ChatBubbleItem,
  type StickerPackItem,
  type StudyPetItem,
} from '@/catalog';
import { StudyPetRenderer } from '@/effects/StudyPetRenderer';
import { useInViewport } from '@/hooks/useInViewport';
import { getWasmSync } from '@/lib/wasmRuntime';

export interface V3ShopItemCardProps {
  item: AnyV3ExtensionItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  isPlayingBgm?: boolean;
  reduceMotion?: boolean;
  onBuy: (item: AnyV3ExtensionItem) => void;
  onEquip: (item: AnyV3ExtensionItem) => void;
  onPreview: (item: AnyV3ExtensionItem) => void;
}

const V3VisualStage: React.FC<{
  item: AnyV3ExtensionItem;
  isPlayingBgm?: boolean;
  allowMotion: boolean;
}> = ({ item, isPlayingBgm, allowMotion }) => {
  if (item.category === 'stickers') {
    const sp = item as StickerPackItem;
    return (
      <div className="grid h-24 w-full grid-cols-3 gap-1.5 rounded-xl border border-line bg-surface-muted/40 p-2">
        {sp.config.stickers.slice(0, 6).map((st) => (
          <div key={st.code} className="flex items-center justify-center gap-1 rounded-lg px-1 text-center text-sm font-semibold" style={{ backgroundColor: st.bg, color: st.accent }} title={st.label}>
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
  const stage = JSON.parse(
    getWasmSync().v3_shop_stage_style_json(JSON.stringify(item), Boolean(isPlayingBgm))
  ) as {
    background?: string;
    color?: string;
    accent?: string;
    animated?: boolean;
    borderColor?: string;
    boxShadow?: string | null;
    bpm?: number;
    barsPx?: number[];
  };

  if (item.category === 'banners') {
    return (
      <div className="relative flex h-24 w-full flex-col justify-between overflow-hidden rounded-xl border border-black/15 p-3" style={{ background: stage.background, color: stage.color }}>
        <div className="flex items-center justify-between text-[10px] font-bold opacity-90">
          <span>Ảnh bìa hồ sơ</span>
          {stage.animated && <span className="rounded-full bg-black/55 px-1.5 py-0.5 text-[9px]">Chuyển động</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="h-7 w-7 rounded-full border-2 border-white/70 shadow" style={{ backgroundColor: stage.accent }} />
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
            background: stage.background,
            borderColor: stage.borderColor,
            color: stage.color,
            boxShadow: stage.boxShadow || undefined,
          }}
        >
          Chúc bạn ôn thi đạt điểm cao nhé! ✨
        </div>
      </div>
    );
  }
  if (item.category === 'bgm_packs') {
    return (
      <div className="relative flex h-24 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-line p-3" style={{ background: stage.background }}>
        <div className="flex h-7 items-end gap-1">
          {(stage.barsPx || [12, 23, 17, 26, 14, 21, 13]).map((h, i) => (
            <span key={i} className={`w-1.5 rounded-full transition-all ${isPlayingBgm && allowMotion ? 'animate-pulse' : ''}`} style={{ height: `${h}px`, backgroundColor: stage.accent }} />
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-secondary">
          <Music2 className="h-3.5 w-3.5" style={{ color: stage.accent }} />
          {stage.bpm ?? 82} BPM · Vòng lặp mượt
        </span>
      </div>
    );
  }
  return (
    <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-black/15 p-3" style={{ background: stage.background }}>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
        <Sparkles className="h-3.5 w-3.5 text-amber-300" />
        Hiệu ứng nền mượt mà
      </span>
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
  onBuy,
  onEquip,
  onPreview,
}) => {
  const { ref, inView } = useInViewport<HTMLElement>();
  const rarityMeta = RARITY_META[item.rarity];
  const isAudioItem = item.category === 'bgm_packs';
  const allowMotion = inView && !reduceMotion;

  return (
    <article
      ref={ref}
      className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${
        isPreviewing
          ? 'ring-2 ring-accent-500 shadow-lg'
          : equipped
          ? 'ring-2 ring-status-success/80'
          : 'hover:border-line-strong'
      }`}
      style={{
        borderColor: isPreviewing ? undefined : rarityMeta.borderColor,
        boxShadow:
          item.rarity === 'mythic' || item.rarity === 'legendary'
            ? `0 0 20px -6px ${rarityMeta.glowColor}`
            : undefined,
      }}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
          >
            {rarityMeta.label}
          </span>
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

        <V3VisualStage item={item} isPlayingBgm={isPlayingBgm} allowMotion={allowMotion} />

        <div>
          <h3 className="truncate text-sm font-bold text-ink" title={item.name}>
            {item.name}
          </h3>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
            {item.description}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5">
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
              <span>Dùng thử</span>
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
            Trang bị
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onBuy(item)}
            className="btn-accent min-h-[38px] flex-1 px-3 py-1.5 text-xs font-semibold"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>{item.price.toLocaleString('vi-VN')} MLC</span>
          </button>
        )}
      </div>
    </article>
  );
};

export default V3ShopItemCard;
