import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowUpCircle,
  Backpack,
  BookmarkPlus,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Gift,
  History,
  Layers,
  Loader2,
  Lock,
  Music2,
  Palette,
  Pencil,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCircle2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALL_SHOP_ITEMS,
  ALL_V3_EXTENSION_ITEMS,
  CATALOG_BY_CATEGORY,
  CATEGORY_META,
  RARITY_META,
  V3_CATALOG_BY_CATEGORY,
  V3_CATEGORY_META,
  type AnyV3ExtensionItem,
  type V3ExtensionCategoryId,
} from '@/catalog';
import {
  STYLE_TAG_LABELS,
  inferStyleTagFromText,
  type Phase2ExpansionItem,
  type StyleTagId,
} from '@/catalog/shopTaxonomy';
import { loadPhase2ExpansionItems } from '@/catalog/phase2ExpansionLoader';
import type { AnyShopItem, Rarity, ShopCategoryId } from '@/catalog/types';
import { Layout } from '@/components/Layout';
import { GlobalAudioPlayer } from '@/components/audio/GlobalAudioPlayer';
import { ShopExtrasPanel } from '@/components/shop/ShopExtrasPanel';
import { StudyPetWidget } from '@/components/shop/StudyPetWidget';
import { V3ShopItemCard } from '@/components/shop/V3ShopItemCard';
import { Phase2ExpansionCard } from '@/components/shop/Phase2ExpansionCard';
import { ExamThemeLivePreviewModal } from '@/components/shop/ExamThemeLivePreviewModal';
import {
  ShopFilterBottomSheet,
  type ShopOwnershipFilter,
  type ShopSortOption,
} from '@/components/shop/ShopFilterBottomSheet';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useAuth } from '@/contexts/AuthContext';
import { MAX_NEW_LOADOUT_PRESETS, useEconomy } from '@/contexts/EconomyContext';
import { THEME_CATALOG, useTheme, type ThemeMeta } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { AvatarRenderer, BadgeRenderer, TitleRenderer } from '@/effects/AvatarRenderer';
import { previewCustomSynthVoice, previewSoundPack } from '@/effects/soundEngine';
import { dispatchTaskEffect } from '@/effects/canvasEngine';
import { AnimatedThemeCanvas } from '@/effects/AnimatedThemeCanvas';
import { useInViewport } from '@/hooks/useInViewport';
import { getShopSummaryCatalog } from '@/catalog/wasmCatalog';
import { formatExactNumber } from '@/lib/format';
import { shopFilterIndicesSync, shopFilterIndicesWorker } from '@/lib/wasm';
import { getWasmSync } from '@/lib/wasmRuntime';
import {
  equipExamShopItem,
  getMlcLedger,
  getUnifiedShopCatalogWithEtag,
  getWeeklyShopRotation,
  purchaseExamShopItem,
  upgradeCosmeticTier,
} from '@/lib/api';
import { fetchWithSwrEtag, invalidateSwrCache } from '@/lib/swrCache';
import {
  EXAM_THEME_PRESETS,
  type ExamEquippedLoadout,
  type ExamShopItem,
  type MlcLedgerItem,
} from '@/types';

type ShopRotationData = Awaited<ReturnType<typeof getWeeklyShopRotation>>;

type MainShopTab = 'exam_room' | 'profile' | 'space_audio' | 'inventory';
type ExtrasDrawerTab = 'mystery' | 'utilities' | 'giftcode';

const MAX_SHOP_PRESETS = MAX_NEW_LOADOUT_PRESETS;

const RARITY_VI_LABEL: Record<Rarity, string> = {
  common: 'Phổ thông',
  rare: 'Hiếm',
  epic: 'Sử thi',
  legendary: 'Huyền thoại',
  mythic: 'Thần thoại',
};

const MAIN_TABS: Array<{
  id: MainShopTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'exam_room', label: 'Phòng thi', icon: ClipboardCheck },
  { id: 'profile', label: 'Hồ sơ', icon: UserCircle2 },
  { id: 'space_audio', label: 'Không gian & Âm thanh', icon: Palette },
  { id: 'inventory', label: 'Túi đồ của tôi', icon: Backpack },
];

const SUB_CHIPS_BY_MAIN: Record<MainShopTab, Array<{ id: string; label: string }>> = {
  exam_room: [
    { id: 'all', label: 'Tất cả' },
    { id: 'exam_theme', label: 'Chủ đề phòng thi' },
    { id: 'answer_effect', label: 'Chọn đáp án' },
    { id: 'transition_effect', label: 'Chuyển câu' },
    { id: 'timer_skin', label: 'Đồng hồ đếm ngược' },
    { id: 'celebration_effect', label: 'Ăn mừng nộp bài' },
  ],
  profile: [
    { id: 'all', label: 'Tất cả' },
    { id: 'avatars', label: 'Ảnh đại diện' },
    { id: 'avatar_frames', label: 'Khung đại diện' },
    { id: 'banners', label: 'Ảnh bìa' },
    { id: 'titles', label: 'Danh hiệu' },
    { id: 'badges', label: 'Huy hiệu' },
    { id: 'chat_bubbles', label: 'Khung chat' },
    { id: 'stickers', label: 'Nhãn dán' },
  ],
  space_audio: [
    { id: 'all', label: 'Tất cả' },
    { id: 'themes', label: 'Chủ đề ứng dụng' },
    { id: 'backgrounds', label: 'Hình nền động' },
    { id: 'animated_themes', label: 'Hiệu ứng nền' },
    { id: 'ui_effects', label: 'Hiệu ứng giao diện' },
    { id: 'cursor_trails', label: 'Vệt con trỏ' },
    { id: 'click_effects', label: 'Bấm chạm' },
    { id: 'task_effects', label: 'Hoàn thành' },
    { id: 'bgm_packs', label: 'Nhạc nền' },
    { id: 'sound_packs', label: 'Âm thanh' },
    { id: 'pets', label: 'Thú cưng' },
    { id: 'audio_studio', label: 'Phòng âm thanh' },
  ],
  inventory: [
    { id: 'all', label: 'Tất cả đã sở hữu' },
    { id: 'exam_room', label: 'Phòng thi' },
    { id: 'profile', label: 'Hồ sơ' },
    { id: 'space_audio', label: 'Không gian & Âm thanh' },
  ],
};

const LEDGER_FILTERS = [
  { id: '', label: 'Tất cả' },
  { id: 'EXAM_SCORE_REWARD', label: 'Thưởng điểm thi' },
  { id: 'BOUNTY_TOP1_MILESTONE', label: 'Thưởng Top 1' },
  { id: 'BOUNTY_FINAL_JACKPOT', label: 'Thưởng chung cuộc' },
  { id: 'SHOP_PURCHASE', label: 'Mua vật phẩm' },
] as const;

const FALLBACK_EXAM_ITEMS: ExamShopItem[] = EXAM_THEME_PRESETS.map((t, idx) => ({
  id: t.id,
  category: 'exam_theme',
  name: t.name,
  description: t.description,
  price_mlc: t.priceMlc,
  rarity: t.rarity,
  preview_colors: [...t.colors],
  preview_tokens: [...t.colors],
  skin_key: t.skinKey,
  css_key: t.skinKey,
  owned: t.priceMlc === 0,
  sort_order: idx + 1,
}));

const EXAM_CAT_LABEL: Record<string, string> = {
  exam_theme: 'Chủ đề phòng thi',
  answer_effect: 'Hiệu ứng chọn đáp án',
  transition_effect: 'Hiệu ứng chuyển câu',
  timer_skin: 'Đồng hồ đếm ngược',
  timer_style: 'Đồng hồ đếm ngược',
  celebration_effect: 'Ăn mừng nộp bài',
};

type UnifiedEntry =
  | {
      kind: 'exam';
      id: string;
      mainTab: 'exam_room';
      category: string;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      style: StyleTagId;
      item: ExamShopItem;
    }
  | {
      kind: 'core';
      id: string;
      mainTab: 'profile' | 'space_audio';
      category: ShopCategoryId;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      style: StyleTagId;
      item: AnyShopItem;
    }
  | {
      kind: 'v3';
      id: string;
      mainTab: 'profile' | 'space_audio';
      category: V3ExtensionCategoryId;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      style: StyleTagId;
      item: AnyV3ExtensionItem;
    }
  | {
      kind: 'theme';
      id: string;
      mainTab: 'space_audio';
      category: 'themes';
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      style: StyleTagId;
      item: ThemeMeta;
    }
  | {
      kind: 'expansion';
      id: string;
      mainTab: 'profile' | 'space_audio';
      category: string;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      style: StyleTagId;
      item: Phase2ExpansionItem;
    };

function normalizeRarity(raw?: string): Rarity {
  if (raw === 'rare' || raw === 'epic' || raw === 'legendary' || raw === 'mythic') return raw;
  return 'common';
}

function resolveTabFromParams(
  rawTab: string | null,
  rawMega: string | null
): { mainTab: MainShopTab; subChip: string; openExtras: ExtrasDrawerTab | null } {
  return JSON.parse(
    getWasmSync().shop_resolve_tab_params_json(rawTab || '', rawMega || '')
  ) as { mainTab: MainShopTab; subChip: string; openExtras: ExtrasDrawerTab | null };
}

function categoryToMainTab(cat: string): 'profile' | 'space_audio' {
  if (
    cat === 'avatars' ||
    cat === 'avatar_frames' ||
    cat === 'banners' ||
    cat === 'titles' ||
    cat === 'badges' ||
    cat === 'chat_bubbles' ||
    cat === 'stickers'
  ) {
    return 'profile';
  }
  return 'space_audio';
}

const ExamRoomShopCard: React.FC<{
  item: ExamShopItem;
  owned: boolean;
  equipped: boolean;
  busy: boolean;
  onPreview: () => void;
  onBuy: () => void;
  onEquip: () => void;
}> = ({ item, owned, equipped, busy, onPreview, onBuy, onEquip }) => {
  const rarity = normalizeRarity(item.rarity);
  const rarityMeta = RARITY_META[rarity];
  const colors =
    item.preview_colors && item.preview_colors.length >= 2
      ? item.preview_colors
      : ['#F8FAFC', '#FFFFFF', '#4F46E5'];
  const c0 = colors[0] || '#F8FAFC';
  const c1 = colors[1] || '#FFFFFF';
  const c2 = colors[2] || c1;
  const isTimer = item.category === 'timer_skin' || item.category === 'timer_style';
  const isTheme = item.category === 'exam_theme';

  return (
    <article
      className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-colors ${
        equipped ? 'ring-2 ring-status-success/80' : 'hover:border-line-strong'
      }`}
      style={{ borderColor: equipped ? undefined : rarityMeta.borderColor }}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: rarityMeta.color }}
            />
            {RARITY_VI_LABEL[rarity]}
          </span>
          <span className="truncate text-[10px] font-medium text-ink-muted">
            {EXAM_CAT_LABEL[item.category] || 'Phòng thi'}
          </span>
        </div>

        {/* Visual Mini-Exam Preview Stage */}
        <div
          className="relative flex h-24 w-full flex-col justify-between overflow-hidden rounded-xl border border-black/10 p-2.5"
          style={{
            background: isTheme
              ? `linear-gradient(135deg, ${c0} 0%, ${c1} 58%, ${c2} 100%)`
              : `radial-gradient(circle at 25% 25%, ${c0}40, transparent 60%), linear-gradient(135deg, ${c0}22, ${c1}35)`,
          }}
        >
          {isTheme ? (
            <>
              <div className="flex items-center justify-between">
                <span className="h-2 w-16 rounded-full bg-white/75" />
                <span
                  className="rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold text-white"
                  style={{ backgroundColor: c2 }}
                >
                  45:00
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <span className="h-4 rounded-md border border-white/50 bg-white/35" />
                <span
                  className="h-4 rounded-md border border-white/80"
                  style={{ backgroundColor: `${c2}cc` }}
                />
              </div>
            </>
          ) : isTimer ? (
            <div className="flex h-full items-center justify-center">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1 font-mono text-sm font-bold shadow-sm"
                style={{ backgroundColor: c0, color: c1, borderColor: c1 }}
              >
                <Clock className="h-3.5 w-3.5" />
                44:59
              </span>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-xl border-2 px-3 py-1.5 text-[11px] font-bold shadow-sm"
                style={{
                  borderColor: c0,
                  backgroundColor: `${c0}22`,
                  color: c0,
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {item.category === 'answer_effect'
                  ? 'A · Đáp án chọn'
                  : item.category === 'transition_effect'
                  ? 'Câu 1 → Câu 2'
                  : 'Nộp bài · 10đ'}
              </span>
            </div>
          )}

          {!owned && item.price_mlc > 0 && (
            <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white">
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

      <div className="mt-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPreview}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
        >
          <Eye className="h-3.5 w-3.5 text-accent-600" />
          <span>Xem thử</span>
        </button>

        {equipped ? (
          <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2.5 text-xs font-bold text-status-success">
            <Check className="h-3.5 w-3.5" />
            Đang dùng
          </span>
        ) : owned ? (
          <button
            type="button"
            disabled={busy}
            onClick={onEquip}
            className="btn-secondary min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Trang bị'}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={onBuy}
            className="btn-accent min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <>
                <Coins className="h-3.5 w-3.5" />
                <span className="tabular-nums">{item.price_mlc.toLocaleString('vi-VN')}</span>
              </>
            )}
          </button>
        )}
      </div>
    </article>
  );
};

const CoreShopCard: React.FC<{
  item: AnyShopItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  reduceMotion: boolean;
  cosmeticTier?: number;
  upgradingTier?: boolean;
  heroAvatarId?: string | null;
  onBuy: () => void;
  onEquip: () => void;
  onPreview: () => void;
  onPlayAudio?: () => void;
  onUpgradeTier?: () => void;
}> = ({
  item,
  owned,
  equipped,
  isPreviewing,
  reduceMotion,
  cosmeticTier = 1,
  upgradingTier = false,
  heroAvatarId,
  onBuy,
  onEquip,
  onPreview,
  onPlayAudio,
  onUpgradeTier,
}) => {
  const { ref, inView } = useInViewport<HTMLElement>();
  const rarityMeta = RARITY_META[item.rarity];
  const isAudio = item.category === 'sound_packs';
  const canUpgradeTier =
    owned &&
    (item.category === 'avatar_frames' || item.category === 'ui_effects') &&
    cosmeticTier < 3 &&
    Boolean(onUpgradeTier);

  return (
    <article
      ref={ref}
      className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-colors ${
        isPreviewing
          ? 'ring-2 ring-accent-500 shadow-md'
          : equipped
          ? 'ring-2 ring-status-success/80'
          : 'hover:border-line-strong'
      }`}
      style={{ borderColor: isPreviewing ? undefined : rarityMeta.borderColor }}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
            >
              {RARITY_VI_LABEL[item.rarity]}
            </span>
            {owned && cosmeticTier >= 2 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold text-white ${
                  cosmeticTier >= 3 ? 'ml-tier-badge-3' : 'ml-tier-badge-2'
                }`}
              >
                Bậc {cosmeticTier}
              </span>
            )}
          </div>
          {item.price === 0 && (
            <span className="rounded-full bg-status-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-status-success">
              Miễn phí
            </span>
          )}
        </div>

        <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-muted/40 p-2">
          {item.category === 'avatars' ? (
            <AvatarRenderer avatarId={item.id} size={74} showFrame={false} alt={item.name} />
          ) : item.category === 'avatar_frames' ? (
            <AvatarRenderer
              avatarId={heroAvatarId}
              frameId={item.id}
              size={74}
              showFrame={inView && !reduceMotion}
              alt={item.name}
            />
          ) : item.category === 'badges' ? (
            <BadgeRenderer badgeId={item.id} size={56} />
          ) : item.category === 'titles' ? (
            <TitleRenderer titleId={item.id} size="md" />
          ) : item.category === 'sound_packs' ? (
            <div className="flex flex-col items-center gap-1.5 text-center">
              <Volume2 className="h-7 w-7 text-accent-600" />
              <span className="text-[11px] font-semibold text-ink-secondary">Âm thanh tương tác</span>
            </div>
          ) : item.category === 'backgrounds' && 'palette' in item.config ? (
            <div
              className="h-full w-full rounded-lg"
              style={{
                background: `linear-gradient(135deg, ${item.config.palette[0]}, ${item.config.palette[1]}, ${item.config.palette[2]})`,
              }}
            />
          ) : 'colors' in item.config && Array.isArray(item.config.colors) ? (
            <div
              className="flex h-full w-full items-center justify-center rounded-lg"
              style={{
                background: `radial-gradient(circle at 35% 35%, ${item.config.colors[0]}88, transparent 60%), linear-gradient(135deg, #0b1120, ${item.config.colors[1] || item.config.colors[0]}55)`,
              }}
            >
              <Sparkles className="h-6 w-6 text-white/90" />
            </div>
          ) : 'primary' in item.config ? (
            <div
              className="flex h-full w-full items-center justify-center rounded-lg border-2"
              style={{
                borderColor: String(item.config.primary),
                background: `linear-gradient(135deg, ${String(item.config.primary)}22, ${String(item.config.secondary || item.config.primary)}22)`,
              }}
            >
              <span
                className="rounded-md px-2.5 py-1 text-[10px] font-bold text-white"
                style={{ backgroundColor: String(item.config.primary) }}
              >
                Phong cách nút
              </span>
            </div>
          ) : (
            <Sparkles className="h-7 w-7 text-accent-600" />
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
              onClick={onPlayAudio}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Volume2 className="h-3.5 w-3.5 text-accent-600" />
              <span>Nghe</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPreview}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                isPreviewing
                  ? 'border-accent-500 bg-accent-600/15 text-accent-600'
                  : 'border-line bg-surface-muted/70 text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              {isPreviewing ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{isPreviewing ? 'Đang thử' : 'Xem thử'}</span>
            </button>
          )}

          {equipped ? (
            <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2.5 text-xs font-bold text-status-success">
              <Check className="h-3.5 w-3.5" />
              Đang dùng
            </span>
          ) : owned ? (
            <button
              type="button"
              onClick={onEquip}
              className="btn-secondary min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
            >
              Trang bị
            </button>
          ) : (
            <button
              type="button"
              onClick={onBuy}
              className="btn-accent min-h-[38px] flex-1 px-2.5 py-1.5 text-xs font-semibold"
            >
              <Coins className="h-3.5 w-3.5" />
              <span className="tabular-nums">{item.price.toLocaleString('vi-VN')}</span>
            </button>
          )}
        </div>
        {canUpgradeTier && (
          <button
            type="button"
            disabled={upgradingTier}
            onClick={onUpgradeTier}
            className="inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-2 text-[11px] font-semibold text-fuchsia-700 transition-colors hover:bg-fuchsia-500/20 disabled:opacity-50 dark:text-fuchsia-300"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            {upgradingTier
              ? 'Đang nâng cấp...'
              : cosmeticTier === 1
              ? 'Nâng Bậc 2 · 350 MLC + 3 MLG'
              : 'Nâng Bậc 3 · 900 MLC + 8 MLG'}
          </button>
        )}
      </div>
    </article>
  );
};

export function ShopPage() {
  const { isAuthenticated } = useAuth();
  const audio = useAudioOptional();
  const toast = useToast();
  const {
    effectiveReducedMotion,
    persistedTheme,
    persistedCustomThemeId,
    previewTheme,
    previewCustomThemeId,
    startThemePreview,
    stopThemePreview,
  } = useTheme();
  const {
    wallet,
    checkedInToday,
    nextCheckinReward,
    dailyCheckin,
    isOwned,
    isThemeOwned,
    isEquipped,
    purchaseItem,
    purchaseTheme,
    equipItem,
    equipV3Slot,
    setEquippedStickers,
    syncPresetsFromServer,
    savePreset,
    renamePreset,
    applyPreset,
    deletePreset,
    setPreviewOverride,
    effectIntensity,
    updateExamEquipped,
    refreshWallet,
    syncNow,
  } = useEconomy();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTabParam = searchParams.get('tab');
  const urlMegaParam = searchParams.get('mega');
  const urlQueryParam = searchParams.get('q') || '';

  const resolvedUrl = useMemo(
    () => resolveTabFromParams(urlTabParam, urlMegaParam),
    [urlTabParam, urlMegaParam]
  );

  const [mainTab, setMainTab] = useState<MainShopTab>(resolvedUrl.mainTab);
  const [subChip, setSubChip] = useState<string>(resolvedUrl.subChip);

  // Sync tab changes triggered externally via URL deep links
  useEffect(() => {
    setMainTab(resolvedUrl.mainTab);
    setSubChip(resolvedUrl.subChip);
    if (resolvedUrl.openExtras) {
      setExtrasTab(resolvedUrl.openExtras);
      setExtrasDrawerOpen(true);
    }
  }, [resolvedUrl]);

  // Unified Exam Room Shop State (SWR + IndexedDB + ETag)
  const [examItems, setExamItems] = useState<ExamShopItem[]>(FALLBACK_EXAM_ITEMS);
  const [examOwnedIds, setExamOwnedIds] = useState<string[]>(['exam_theme_default']);
  const [examEquipped, setExamEquipped] = useState<ExamEquippedLoadout>(
    () => wallet.exam_equipped || {}
  );
  const [busyExamItemId, setBusyExamItemId] = useState<string | null>(null);
  const [livePreviewExamItem, setLivePreviewExamItem] = useState<ExamShopItem | null>(null);

  // Weekly Rotation + Expansion Items
  const [rotation, setRotation] = useState<ShopRotationData | null>(null);
  const [rotationCollapsed, setRotationCollapsed] = useState(false);
  const [expansionItems, setExpansionItems] = useState<Phase2ExpansionItem[]>([]);
  const [upgradingItemId, setUpgradingItemId] = useState<string | null>(null);

  // Slide-over Drawers (MLC Ledger & Mystery/Utilities/Giftcode)
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerKind, setLedgerKind] = useState('');
  const [ledgerItems, setLedgerItems] = useState<MlcLedgerItem[]>([]);
  const [ledgerCursor, setLedgerCursor] = useState<string | null>(null);
  const [ledgerHasMore, setLedgerHasMore] = useState(false);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const [extrasDrawerOpen, setExtrasDrawerOpen] = useState(false);
  const [extrasTab, setExtrasTab] = useState<ExtrasDrawerTab>('mystery');

  // Filter Bar + Mobile Filter Bottom Sheet
  const [searchQuery, setSearchQuery] = useState(() => urlQueryParam);
  const [rarityFilter, setRarityFilter] = useState<'all' | Rarity>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<ShopOwnershipFilter>('all');
  const [sortBy, setSortBy] = useState<ShopSortOption>('popular');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [workerIndices, setWorkerIndices] = useState<Uint32Array | null>(null);

  // Live previews for non-exam items
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [previewAnimatedId, setPreviewAnimatedId] = useState<string | null>(null);

  // Saved Loadout Presets inside Inventory tab
  const [presetName, setPresetName] = useState('');
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Sync ?q= from global search
  const prevUrlQueryRef = useRef(urlQueryParam);
  useEffect(() => {
    if (urlQueryParam !== prevUrlQueryRef.current) {
      prevUrlQueryRef.current = urlQueryParam;
      setSearchQuery(urlQueryParam);
    }
  }, [urlQueryParam]);

  // Initial SWR + ETag catalog load + Phase 2 lazy catalog + Weekly rotation
  useEffect(() => {
    let alive = true;

    void fetchWithSwrEtag(
      'shop:unified:catalog',
      (etag) => getUnifiedShopCatalogWithEtag(etag),
      {
        staleTimeMs: 120_000,
        onRevalidated: (fresh) => {
          if (!alive) return;
          if (fresh.items.length > 0) setExamItems(fresh.items);
          setExamOwnedIds(fresh.owned_items || []);
          setExamEquipped(fresh.exam_equipped || {});
          updateExamEquipped(fresh.exam_equipped || {}, { ownedItems: fresh.owned_items });
        },
      }
    )
      .then((res) => {
        if (!alive) return;
        if (res.items.length > 0) setExamItems(res.items);
        setExamOwnedIds(res.owned_items || []);
        setExamEquipped(res.exam_equipped || {});
        updateExamEquipped(res.exam_equipped || {}, { ownedItems: res.owned_items });
      })
      .catch(() => {});

    void loadPhase2ExpansionItems().then((list) => {
      if (alive) setExpansionItems(list);
    });
    void getWeeklyShopRotation()
      .then((rot) => {
        if (alive) setRotation(rot);
      })
      .catch(() => {});
    void syncPresetsFromServer();

    return () => {
      alive = false;
    };
  }, [syncPresetsFromServer, updateExamEquipped]);

  // Load MLC Ledger when drawer opens
  const loadLedger = useCallback(
    async (cursor?: string | null) => {
      if (!isAuthenticated) return;
      setLoadingLedger(true);
      try {
        const res = await getMlcLedger({
          cursor: cursor || undefined,
          limit: 20,
          kind: ledgerKind || undefined,
        });
        setLedgerItems((prev) => (cursor ? [...prev, ...(res.items || [])] : res.items || []));
        setLedgerCursor(res.next_cursor || null);
        setLedgerHasMore(Boolean(res.has_more));
      } catch {
        // ignore offline
      } finally {
        setLoadingLedger(false);
      }
    },
    [isAuthenticated, ledgerKind]
  );

  useEffect(() => {
    if (ledgerOpen) {
      void loadLedger(null);
    }
  }, [ledgerOpen, loadLedger]);

  const clearAllPreviews = useCallback(() => {
    setPreviewOverride(null);
    setPreviewItemId(null);
    setPreviewAnimatedId(null);
    stopThemePreview();
  }, [setPreviewOverride, stopThemePreview]);

  useEffect(() => {
    return () => {
      setPreviewOverride(null);
      setPreviewAnimatedId(null);
      stopThemePreview();
    };
  }, [setPreviewOverride, stopThemePreview]);

  const handleSelectMainTab = (next: MainShopTab) => {
    setMainTab(next);
    setSubChip('all');
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set('tab', next);
        params.delete('mega');
        params.delete('page');
        return params;
      },
      { replace: true }
    );
  };

  const handleSelectSubChip = (chipId: string) => {
    setSubChip(chipId);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (chipId === 'all') {
          params.set('tab', mainTab);
        } else if (mainTab === 'inventory') {
          params.set('tab', 'inventory');
        } else {
          params.set('tab', chipId);
        }
        params.delete('mega');
        return params;
      },
      { replace: true }
    );
  };

  // Build unified catalog entries across all 4 categories
  const allUnifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const out: UnifiedEntry[] = [];
    const seen = new Set<string>();

    // 1. Exam Room items
    for (const ex of examItems) {
      if (seen.has(ex.id)) continue;
      seen.add(ex.id);
      const normCat = ex.category === 'timer_style' ? 'timer_skin' : ex.category;
      out.push({
        kind: 'exam',
        id: ex.id,
        mainTab: 'exam_room',
        category: normCat,
        name: ex.name,
        description: ex.description,
        rarity: normalizeRarity(ex.rarity),
        price: ex.price_mlc,
        style: inferStyleTagFromText(`${ex.name} ${ex.description}`),
        item: ex,
      });
    }

    // 2. App Themes
    for (const t of THEME_CATALOG) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      out.push({
        kind: 'theme',
        id: t.id,
        mainTab: 'space_audio',
        category: 'themes',
        name: t.label,
        description: t.description,
        rarity:
          t.coinPrice >= 500 ? 'legendary' : t.coinPrice >= 350 ? 'epic' : t.free ? 'common' : 'rare',
        price: t.coinPrice,
        style: inferStyleTagFromText(`${t.label} ${t.description}`),
        item: t,
      });
    }

    // 3. Core catalog items
    for (const cat of Object.keys(CATALOG_BY_CATEGORY) as ShopCategoryId[]) {
      for (const c of CATALOG_BY_CATEGORY[cat]) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        out.push({
          kind: 'core',
          id: c.id,
          mainTab: categoryToMainTab(c.category),
          category: c.category,
          name: c.name,
          description: c.description,
          rarity: c.rarity,
          price: c.price,
          style: inferStyleTagFromText(`${c.name} ${c.description}`),
          item: c,
        });
      }
    }

    // 4. V3 extension items
    for (const cat of Object.keys(V3_CATALOG_BY_CATEGORY) as V3ExtensionCategoryId[]) {
      for (const v of V3_CATALOG_BY_CATEGORY[cat]) {
        if (seen.has(v.id)) continue;
        seen.add(v.id);
        out.push({
          kind: 'v3',
          id: v.id,
          mainTab: categoryToMainTab(v.category),
          category: v.category,
          name: v.name,
          description: v.description,
          rarity: v.rarity,
          price: v.price,
          style: inferStyleTagFromText(`${v.name} ${v.description}`),
          item: v,
        });
      }
    }

    // 5. Phase 2 Expansion items
    for (const ex of expansionItems) {
      if (seen.has(ex.id)) continue;
      seen.add(ex.id);
      out.push({
        kind: 'expansion',
        id: ex.id,
        mainTab: categoryToMainTab(ex.category),
        category: ex.category,
        name: ex.name,
        description: ex.description,
        rarity: ex.rarity,
        price: ex.price,
        style: ex.style,
        item: ex,
      });
    }

    return out;
  }, [examItems, expansionItems]);

  const checkExamOwned = useCallback(
    (item: ExamShopItem): boolean => {
      if (item.price_mlc <= 0 || item.owned) return true;
      return examOwnedIds.includes(item.id) || (wallet.owned_items || []).includes(item.id);
    },
    [examOwnedIds, wallet.owned_items]
  );

  const checkExamEquipped = useCallback(
    (item: ExamShopItem): boolean => {
      const cat = item.category === 'timer_style' ? 'timer_skin' : item.category;
      const eq = examEquipped;
      const map: Record<string, string | null | undefined> = {
        exam_theme: eq.exam_theme || wallet.exam_equipped?.exam_theme,
        answer_effect: eq.answer_effect || wallet.exam_equipped?.answer_effect,
        transition_effect: eq.transition_effect || wallet.exam_equipped?.transition_effect,
        timer_skin:
          eq.timer_skin ??
          eq.timer_style ??
          wallet.exam_equipped?.timer_skin ??
          wallet.exam_equipped?.timer_style,
        celebration_effect: eq.celebration_effect || wallet.exam_equipped?.celebration_effect,
      };
      const val = map[cat];
      if (!val && item.price_mlc <= 0) return true;
      return val === item.id;
    },
    [examEquipped, wallet.exam_equipped]
  );

  const checkEntryOwned = useCallback(
    (entry: UnifiedEntry): boolean => {
      if (entry.kind === 'exam') return checkExamOwned(entry.item);
      if (entry.kind === 'theme') return isThemeOwned(entry.item.id);
      if (entry.category === 'themes') return entry.price === 0 || isThemeOwned(entry.id);
      return entry.price === 0 || isOwned(entry.id);
    },
    [checkExamOwned, isThemeOwned, isOwned]
  );

  const checkEntryEquipped = useCallback(
    (entry: UnifiedEntry): boolean => {
      if (entry.kind === 'exam') return checkExamEquipped(entry.item);
      if (entry.kind === 'theme') {
        return !persistedCustomThemeId && persistedTheme === entry.item.id;
      }
      if (entry.category === 'themes') {
        const bare = entry.id.startsWith('theme:') ? entry.id.slice(6) : entry.id;
        const normalized = `theme:${bare}`;
        return (
          persistedCustomThemeId === normalized ||
          wallet.equipped.theme === normalized ||
          wallet.equipped.theme === bare
        );
      }
      if (entry.kind === 'core') return isEquipped(entry.item.category, entry.id);
      if (entry.category === 'banners') return wallet.equipped.banner === entry.id;
      if (entry.category === 'chat_bubbles') return wallet.equipped.chat_bubble === entry.id;
      if (entry.category === 'pets') return wallet.equipped.pet_id === entry.id;
      if (entry.category === 'bgm_packs') return wallet.equipped.bgm_pack === entry.id;
      if (entry.category === 'stickers') {
        return Array.isArray(wallet.equipped.stickers) && wallet.equipped.stickers.includes(entry.id);
      }
      if (entry.category === 'animated_themes') return wallet.equipped.animated_theme === entry.id;
      if (entry.category === 'backgrounds') return wallet.equipped.background === entry.id;
      if (entry.category in CATEGORY_META) {
        const slot = CATEGORY_META[entry.category as ShopCategoryId].equipSlot;
        return wallet.equipped[slot] === entry.id;
      }
      return false;
    },
    [
      checkExamEquipped,
      persistedCustomThemeId,
      persistedTheme,
      isEquipped,
      wallet.equipped,
    ]
  );

  const wasmSummary = useMemo(() => getShopSummaryCatalog(), []);
  const entryById = useMemo(() => {
    const map = new Map<string, UnifiedEntry>();
    for (const e of allUnifiedEntries) map.set(e.id, e);
    return map;
  }, [allUnifiedEntries]);

  const ownedIdsForWasm = useMemo(() => {
    const set = new Set<string>(['exam_theme_default']);
    for (const id of wallet.owned_items || []) set.add(id);
    for (const id of examOwnedIds) set.add(id);
    for (const t of THEME_CATALOG) {
      if (isThemeOwned(t.id)) {
        set.add(t.id);
        set.add(`theme:${t.id}`);
      }
    }
    return Array.from(set);
  }, [wallet.owned_items, examOwnedIds, isThemeOwned]);

  const equippedIdsForWasm = useMemo(() => {
    const set = new Set<string>();
    const eq = wallet.equipped;
    for (const val of Object.values(eq)) {
      if (typeof val === 'string' && val) set.add(val);
      else if (Array.isArray(val)) val.forEach((s) => typeof s === 'string' && s && set.add(s));
    }
    const exEq = { ...(wallet.exam_equipped || {}), ...(examEquipped || {}) };
    for (const val of Object.values(exEq)) {
      if (typeof val === 'string' && val) set.add(val);
    }
    if (persistedCustomThemeId) set.add(persistedCustomThemeId);
    else if (persistedTheme) {
      set.add(persistedTheme);
      set.add(`theme:${persistedTheme}`);
    }
    return Array.from(set);
  }, [wallet.equipped, wallet.exam_equipped, examEquipped, persistedCustomThemeId, persistedTheme]);

  // Off-main-thread TypedArray (Uint32Array) Vietnamese filter & sort worker (< 0.5ms over 1,101 items)
  useEffect(() => {
    if (subChip === 'audio_studio') {
      setWorkerIndices(new Uint32Array(0));
      return;
    }
    let alive = true;
    void shopFilterIndicesWorker({
      mainTab,
      subCat: subChip,
      rarity: rarityFilter,
      status: ownershipFilter,
      sort: sortBy,
      query: searchQuery.trim(),
      ownedIds: ownedIdsForWasm,
      equippedIds: equippedIdsForWasm,
    }).then((indices) => {
      if (alive) setWorkerIndices(indices);
    });
    return () => {
      alive = false;
    };
  }, [
    mainTab,
    subChip,
    rarityFilter,
    ownershipFilter,
    sortBy,
    searchQuery,
    ownedIdsForWasm,
    equippedIdsForWasm,
  ]);

  const filteredItems = useMemo<UnifiedEntry[]>(() => {
    if (subChip === 'audio_studio') return [];
    const activeIndices =
      workerIndices ??
      shopFilterIndicesSync({
        mainTab,
        subCat: subChip,
        rarity: rarityFilter,
        status: ownershipFilter,
        sort: sortBy,
        query: searchQuery.trim(),
        ownedIds: ownedIdsForWasm,
        equippedIds: equippedIdsForWasm,
      });

    const out: UnifiedEntry[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < activeIndices.length; i += 1) {
      const sum = wasmSummary[activeIndices[i]];
      if (!sum) continue;
      const entry = entryById.get(sum.id);
      if (entry && !seen.has(entry.id)) {
        seen.add(entry.id);
        out.push(entry);
      }
    }
    return out;
  }, [
    subChip,
    workerIndices,
    mainTab,
    rarityFilter,
    ownershipFilter,
    sortBy,
    searchQuery,
    ownedIdsForWasm,
    equippedIdsForWasm,
    wasmSummary,
    entryById,
  ]);

  // Responsive Virtual Grid (ResizeObserver + useWindowVirtualizer — max ~12–20 cards in DOM!)
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [cols, setCols] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth < 520) return 1;
    if (window.innerWidth < 960) return 2;
    if (window.innerWidth < 1240) return 3;
    return 4;
  });

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width || 0;
      if (w < 520) setCols(1);
      else if (w < 780) setCols(2);
      else if (w < 1040) setCols(3);
      else setCols(4);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const virtualRows = useMemo(() => {
    const rows: UnifiedEntry[][] = [];
    for (let i = 0; i < filteredItems.length; i += cols) {
      rows.push(filteredItems.slice(i, i + cols));
    }
    return rows;
  }, [filteredItems, cols]);

  const rowVirtualizer = useWindowVirtualizer({
    count: virtualRows.length,
    estimateSize: () => 284,
    overscan: 3,
    scrollMargin: gridContainerRef.current?.offsetTop ?? 0,
  });

  // Buy & Equip Handlers for Exam Room Items
  const handleBuyExamItem = useCallback(
    async (item: ExamShopItem) => {
      if (!isAuthenticated) {
        toast.info('Vui lòng đăng nhập để mở khóa vật phẩm phòng thi bằng MLC.');
        return;
      }
      setBusyExamItemId(item.id);
      try {
        const res = await purchaseExamShopItem(item.id);
        const nextOwned = Array.from(
          new Set([...examOwnedIds, item.id, ...(res.owned_items || [])])
        );
        setExamOwnedIds(nextOwned);
        if (res.exam_equipped) setExamEquipped(res.exam_equipped);
        updateExamEquipped(res.exam_equipped || examEquipped, {
          ownedItems: nextOwned,
          balance: res.balance,
        });
        invalidateSwrCache('shop:unified:catalog');
        audio?.playSfx('unlock');
        void syncNow();
        toast.success(`Đã mở khóa "${item.name}"!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa thể mua vật phẩm lúc này.');
      } finally {
        setBusyExamItemId(null);
      }
    },
    [isAuthenticated, examOwnedIds, examEquipped, updateExamEquipped, audio, syncNow, toast]
  );

  const handleEquipExamItem = useCallback(
    async (item: ExamShopItem) => {
      if (!isAuthenticated) {
        toast.info('Vui lòng đăng nhập để trang bị giao diện phòng thi.');
        return;
      }
      setBusyExamItemId(item.id);
      try {
        const res = await equipExamShopItem(item.id, item.category);
        if (res.exam_equipped) {
          setExamEquipped(res.exam_equipped);
          updateExamEquipped(res.exam_equipped);
        }
        invalidateSwrCache('shop:unified:catalog');
        audio?.playSfx('click');
        toast.success(`Đã trang bị "${item.name}" cho phòng thi của bạn!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không thể trang bị vật phẩm lúc này.');
      } finally {
        setBusyExamItemId(null);
      }
    },
    [isAuthenticated, updateExamEquipped, audio, toast]
  );

  // Buy / Equip / Preview Handlers for Profile & Space/Audio items
  const handleEquipEntry = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        void handleEquipExamItem(entry.item);
        return;
      }
      let ok = false;
      if (entry.kind === 'theme') {
        stopThemePreview();
        ok = equipItem('themes', entry.item.id);
      } else if (entry.category === 'themes') {
        stopThemePreview();
        ok = equipItem('themes', entry.id);
      } else if (entry.kind === 'core') {
        ok = equipItem(entry.item.category, entry.id);
      } else if (entry.category === 'banners') {
        ok = equipV3Slot('banner', entry.id);
      } else if (entry.category === 'chat_bubbles') {
        ok = equipV3Slot('chat_bubble', entry.id);
      } else if (entry.category === 'pets') {
        ok = equipV3Slot('pet_id', entry.id);
      } else if (entry.category === 'bgm_packs') {
        ok = equipV3Slot('bgm_pack', entry.id);
        if (ok && entry.kind === 'v3') audio?.playBgm(entry.id);
      } else if (entry.category === 'stickers') {
        const cur = Array.isArray(wallet.equipped.stickers) ? wallet.equipped.stickers : [];
        const next = cur.includes(entry.id) ? cur.filter((x) => x !== entry.id) : [...cur, entry.id];
        ok = setEquippedStickers(next);
      } else if (entry.category === 'animated_themes') {
        ok = equipV3Slot('animated_theme', entry.id);
      } else if (entry.category in CATEGORY_META) {
        ok = equipItem(entry.category as ShopCategoryId, entry.id);
      }
      if (ok) {
        if (previewItemId === entry.id) clearAllPreviews();
        audio?.playSfx('click');
        toast.success(`Đã trang bị "${entry.name}".`);
      }
    },
    [
      handleEquipExamItem,
      stopThemePreview,
      equipItem,
      equipV3Slot,
      setEquippedStickers,
      wallet.equipped.stickers,
      previewItemId,
      clearAllPreviews,
      audio,
      toast,
    ]
  );

  const handleBuyEntry = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        void handleBuyExamItem(entry.item);
        return;
      }
      if (entry.kind === 'theme') {
        const res = purchaseTheme(entry.item.id, entry.price);
        if (res.purchased) handleEquipEntry(entry);
        return;
      }
      if (entry.category === 'themes') {
        const res = purchaseTheme(entry.id, entry.price);
        if (res.purchased) handleEquipEntry(entry);
        return;
      }
      const res = purchaseItem(entry.id, entry.category as ShopCategoryId, entry.price);
      if (res.purchased) {
        audio?.playSfx('unlock');
        toast.success(`Đã mở khóa "${entry.name}"!`, {
          action: { label: 'Trang bị ngay', onClick: () => handleEquipEntry(entry) },
        });
      }
    },
    [handleBuyExamItem, purchaseTheme, purchaseItem, handleEquipEntry, audio, toast]
  );

  const handlePreviewEntry = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        setLivePreviewExamItem(entry.item);
        return;
      }
      if (entry.kind === 'v3' && entry.category === 'bgm_packs') {
        const playingThis =
          audio?.sourceMode === 'bgm' && audio.activeBgmPackId === entry.id && audio.isPlaying;
        if (playingThis) audio?.pauseAudio();
        else audio?.playBgm(entry.id);
        return;
      }
      if (previewItemId === entry.id && entry.category !== 'task_effects') {
        clearAllPreviews();
        return;
      }
      stopThemePreview();
      setPreviewOverride(null);
      setPreviewAnimatedId(null);

      if (entry.kind === 'theme') {
        startThemePreview(entry.item.id, 15_000);
      } else if (entry.kind === 'expansion' && entry.category === 'themes') {
        startThemePreview(entry.id, 15_000, entry.item.colors);
      } else if (entry.category === 'task_effects') {
        dispatchTaskEffect(entry.id);
      } else if (entry.category === 'backgrounds') {
        setPreviewOverride({ backgroundId: entry.id });
      } else if (entry.category === 'cursor_trails') {
        setPreviewOverride({ cursorTrailId: entry.id });
      } else if (entry.category === 'click_effects') {
        setPreviewOverride({ clickEffectId: entry.id });
      } else if (entry.category === 'ui_effects') {
        setPreviewOverride({ uiEffectId: entry.id });
      } else if (entry.category === 'animated_themes') {
        setPreviewAnimatedId(entry.id);
      }
      setPreviewItemId(entry.id);
    },
    [audio, previewItemId, clearAllPreviews, stopThemePreview, setPreviewOverride, startThemePreview]
  );

  const handleUpgradeCosmetic = useCallback(
    async (itemId: string, itemName: string) => {
      if (upgradingItemId) return;
      setUpgradingItemId(itemId);
      try {
        const res = await upgradeCosmeticTier(itemId);
        audio?.playSfx('levelup');
        dispatchTaskEffect();
        await refreshWallet();
        toast.success(`Đã nâng cấp "${itemName}" lên Bậc ${res.tier}!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa đủ MLC/MLG để nâng cấp bậc.');
      } finally {
        setUpgradingItemId(null);
      }
    },
    [upgradingItemId, audio, refreshWallet, toast]
  );

  const activeFilterCount =
    (rarityFilter !== 'all' ? 1 : 0) +
    (ownershipFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'popular' ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery('');
    setRarityFilter('all');
    setOwnershipFilter('all');
    setSortBy('popular');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('q');
        next.delete('mega');
        return next;
      },
      { replace: true }
    );
  };

  const totalCatalogCount =
    examItems.length +
    ALL_SHOP_ITEMS.length +
    ALL_V3_EXTENSION_ITEMS.length +
    THEME_CATALOG.length +
    expansionItems.length;

  const visiblePresets = wallet.presets.slice(0, MAX_SHOP_PRESETS);

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = presetName.trim();
    if (!name) return;
    const saved = await savePreset(name);
    if (saved) setPresetName('');
  };

  const handleRenamePreset = async (id: string) => {
    const nextName = renameDraft.trim();
    setRenamingPresetId(null);
    if (!nextName) return;
    await renamePreset(id, nextName);
  };

  const renderUnifiedCard = (entry: UnifiedEntry) => {
    const owned = checkEntryOwned(entry);
    const equipped = checkEntryEquipped(entry);
    const isPreviewing =
      previewItemId === entry.id ||
      (entry.kind === 'theme' && previewTheme === entry.item.id) ||
      (entry.category === 'themes' && previewCustomThemeId === entry.id);

    if (entry.kind === 'exam') {
      return (
        <ExamRoomShopCard
          key={entry.id}
          item={entry.item}
          owned={owned}
          equipped={equipped}
          busy={busyExamItemId === entry.id}
          onPreview={() => setLivePreviewExamItem(entry.item)}
          onBuy={() => void handleBuyExamItem(entry.item)}
          onEquip={() => void handleEquipExamItem(entry.item)}
        />
      );
    }

    if (entry.kind === 'core') {
      return (
        <CoreShopCard
          key={entry.id}
          item={entry.item}
          owned={owned}
          equipped={equipped}
          isPreviewing={isPreviewing}
          reduceMotion={effectiveReducedMotion}
          cosmeticTier={wallet.cosmetic_tiers?.[entry.id] ?? 1}
          upgradingTier={upgradingItemId === entry.id}
          heroAvatarId={wallet.equipped.avatar}
          onBuy={() => handleBuyEntry(entry)}
          onEquip={() => handleEquipEntry(entry)}
          onPreview={() => handlePreviewEntry(entry)}
          onUpgradeTier={() => void handleUpgradeCosmetic(entry.id, entry.name)}
          onPlayAudio={
            entry.category === 'sound_packs' ? () => previewSoundPack(entry.id) : undefined
          }
        />
      );
    }

    if (entry.kind === 'v3') {
      return (
        <V3ShopItemCard
          key={entry.id}
          item={entry.item}
          owned={owned}
          equipped={equipped}
          isPreviewing={isPreviewing}
          reduceMotion={effectiveReducedMotion}
          isPlayingBgm={
            entry.category === 'bgm_packs' &&
            audio?.sourceMode === 'bgm' &&
            audio.activeBgmPackId === entry.id &&
            audio.isPlaying
          }
          onBuy={() => handleBuyEntry(entry)}
          onEquip={() => handleEquipEntry(entry)}
          onPreview={() => handlePreviewEntry(entry)}
        />
      );
    }

    if (entry.kind === 'theme') {
      const t = entry.item;
      return (
        <article
          key={t.id}
          className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-colors ${
            isPreviewing
              ? 'ring-2 ring-accent-500 shadow-md'
              : equipped
              ? 'ring-2 ring-status-success/80'
              : 'hover:border-line-strong'
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="badge-neutral text-[10px]">
                {t.isDark ? 'Nền tối' : 'Nền sáng'}
              </span>
              {t.free && (
                <span className="rounded-full bg-status-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-status-success">
                  Miễn phí
                </span>
              )}
            </div>
            <div
              className="relative flex h-24 items-end justify-between rounded-xl border border-black/10 p-2.5"
              style={{
                background: `linear-gradient(135deg, ${t.swatches[0]}, ${t.swatches[1]} 55%, ${t.swatches[2]})`,
              }}
            >
              <div className="flex gap-1">
                {t.swatches.map((hex, idx) => (
                  <span
                    key={idx}
                    className="h-4 w-4 rounded-full border border-white/70"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              {!owned && <Lock className="h-4 w-4 text-white drop-shadow" />}
            </div>
            <div>
              <h3 className="truncate text-sm font-bold text-ink">{t.label}</h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{t.description}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePreviewEntry(entry)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted"
            >
              {isPreviewing ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{isPreviewing ? 'Đang thử' : 'Xem thử'}</span>
            </button>
            {equipped ? (
              <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2.5 text-xs font-bold text-status-success">
                <Check className="h-3.5 w-3.5" />
                Đang dùng
              </span>
            ) : owned ? (
              <button
                type="button"
                onClick={() => handleEquipEntry(entry)}
                className="btn-secondary min-h-[38px] flex-1 text-xs font-semibold"
              >
                Trang bị
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleBuyEntry(entry)}
                className="btn-accent min-h-[38px] flex-1 text-xs font-semibold"
              >
                <Coins className="h-3.5 w-3.5" />
                {t.coinPrice.toLocaleString('vi-VN')}
              </button>
            )}
          </div>
        </article>
      );
    }

    return (
      <Phase2ExpansionCard
        key={entry.id}
        item={entry.item}
        owned={owned}
        equipped={equipped}
        isPreviewing={isPreviewing}
        reduceMotion={effectiveReducedMotion}
        allowHeavyPreview={hoveredId === entry.id || previewItemId === entry.id}
        onHoverStart={(id) => setHoveredId(id)}
        onHoverEnd={() => setHoveredId((cur) => (cur === entry.id ? null : cur))}
        onBuy={() => handleBuyEntry(entry)}
        onEquip={() => handleEquipEntry(entry)}
        onPreview={() => handlePreviewEntry(entry)}
        onPlayAudio={
          entry.category === 'sound_packs' || entry.category === 'bgm_packs'
            ? (it) => previewCustomSynthVoice(it.wave ?? 'sine', it.base_freq ?? 440)
            : undefined
        }
      />
    );
  };

  return (
    <Layout>
      <div className="space-y-4 pb-10">
        {/* Clean Minimal Shop Header — NO duplicate MLC balance (Topbar owns CoinWalletBadge) */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <ShoppingBag className="h-6 w-6 text-accent-600" />
              Cửa hàng
            </h1>
            <span className="badge-neutral text-[11px] tabular-nums">
              {formatExactNumber(totalCatalogCount)} vật phẩm
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!checkedInToday && (
              <button
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  dailyCheckin({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
                }}
                className="btn-accent min-h-[38px] px-3 py-1.5 text-xs font-semibold"
              >
                <CalendarCheck2 className="h-3.5 w-3.5" />
                Điểm danh +{nextCheckinReward} MLC
              </button>
            )}
            <button
              type="button"
              onClick={() => setLedgerOpen(true)}
              className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs font-semibold"
            >
              <History className="h-3.5 w-3.5 text-accent-600" />
              Sổ cái MLC
            </button>
            <button
              type="button"
              onClick={() => setExtrasDrawerOpen(true)}
              className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs font-semibold"
            >
              <Gift className="h-3.5 w-3.5 text-amber-500" />
              Rương & Mã quà tặng
            </button>
          </div>
        </header>

        {/* Compact Weekly Rotation Strip (Horizontal 1-Row + Collapse Toggle) */}
        {rotation && rotation.items.length > 0 && (
          <section className="card border-amber-500/30 bg-gradient-to-r from-amber-500/5 via-surface to-fuchsia-500/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                <p className="truncate text-xs font-bold text-ink">
                  Xoay vòng Tuần · Làm mới {new Date(rotation.resets_at_ms).toLocaleDateString('vi-VN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRotationCollapsed((c) => !c)}
                className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted"
              >
                {rotationCollapsed ? (
                  <>
                    Mở rộng <ChevronDown className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Thu gọn <ChevronUp className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>

            {!rotationCollapsed && (
              <div className="mt-2.5 flex items-stretch gap-2.5 overflow-x-auto pb-0.5 scrollbar-none">
                {rotation.items.slice(0, 6).map((rotItem) => {
                  const ownedRot = isOwned(rotItem.id);
                  const discountPct =
                    rotItem.original_price_mlc > 0
                      ? Math.max(
                          0,
                          Math.round(
                            ((rotItem.original_price_mlc - rotItem.rotation_price_mlc) /
                              rotItem.original_price_mlc) *
                              100
                          )
                        )
                      : 0;
                  return (
                    <div
                      key={rotItem.id}
                      className="flex min-w-[220px] shrink-0 items-center justify-between gap-2.5 rounded-xl border border-line bg-surface p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="inline-block rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          {discountPct > 0 ? `-${discountPct}% · ` : ''}
                          {rotItem.limited_tag}
                        </span>
                        <p className="mt-0.5 truncate font-bold text-ink">{rotItem.name}</p>
                        <p className="font-mono text-[11px] font-semibold text-amber-600">
                          {rotItem.rotation_price_mlc.toLocaleString('vi-VN')} MLC
                        </p>
                      </div>
                      {ownedRot ? (
                        <span className="shrink-0 rounded-lg bg-status-success/10 px-2 py-1 text-[10px] font-bold text-status-success">
                          Đã có
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const res = purchaseItem(
                              rotItem.id,
                              rotItem.category as ShopCategoryId,
                              rotItem.rotation_price_mlc
                            );
                            if (res.purchased) {
                              audio?.playSfx('unlock');
                              toast.success(`Đã sở hữu "${rotItem.name}"!`);
                            }
                          }}
                          className="btn-accent min-h-[32px] shrink-0 px-2.5 py-1 text-[11px]"
                        >
                          Mua
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 4 Clean Main Category Tabs (`data-tour-id="shop-categories"`) */}
        <div
          data-tour-id="shop-categories"
          role="tablist"
          aria-label="Danh mục Cửa hàng"
          className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold scrollbar-none sm:flex-wrap"
        >
          {MAIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = mainTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectMainTab(tab.id)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 transition-colors ${
                  active
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sticky 1-Row Filter Bar (Desktop) + Search & Filter Sheet Trigger (Mobile) */}
        <section className="sticky top-14 z-20 space-y-2 rounded-2xl border border-line bg-surface/95 p-3 shadow-sm">
          <div className="flex items-center gap-2">
            {/* Search Input */}
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh vật phẩm (không cần dấu)..."
                className="input min-h-[42px] pl-9 pr-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Bottom Sheet Button (< 768px) */}
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="btn-secondary relative min-h-[42px] shrink-0 px-3 text-xs font-semibold md:hidden"
            >
              <SlidersHorizontal className="h-4 w-4 text-accent-600" />
              <span>Bộ lọc</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent-600 px-1 font-mono text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Desktop Compact Pill Selectors (>= 768px) */}
            <div className="hidden items-center gap-1.5 md:flex">
              <select
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value as 'all' | Rarity)}
                aria-label="Lọc độ hiếm"
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface-muted/60 px-3 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
              >
                <option value="all">Độ hiếm: Tất cả</option>
                <option value="common">Phổ thông</option>
                <option value="rare">Hiếm</option>
                <option value="epic">Sử thi</option>
                <option value="legendary">Huyền thoại</option>
                <option value="mythic">Thần thoại</option>
              </select>

              {mainTab !== 'inventory' && (
                <select
                  value={ownershipFilter}
                  onChange={(e) => setOwnershipFilter(e.target.value as ShopOwnershipFilter)}
                  aria-label="Lọc trạng thái"
                  className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface-muted/60 px-3 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
                >
                  <option value="all">Trạng thái: Tất cả</option>
                  <option value="unowned">Chưa sở hữu</option>
                  <option value="owned">Đã sở hữu</option>
                  <option value="equipped">Đang dùng</option>
                </select>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ShopSortOption)}
                aria-label="Sắp xếp"
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface-muted/60 px-3 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
              >
                <option value="popular">Sắp xếp: Nổi bật</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
                <option value="newest">Mới nhất</option>
              </select>

              {(activeFilterCount > 0 || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink"
                  title="Đặt lại bộ lọc"
                  aria-label="Đặt lại bộ lọc"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Single Horizontal Sub-Category Chip Row */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {SUB_CHIPS_BY_MAIN[mainTab].map((chip) => {
              const active = subChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handleSelectSubChip(chip.id)}
                  className={`inline-flex min-h-[34px] shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-accent-600 bg-accent-50 text-accent-700 dark:bg-accent-950/60 dark:text-accent-300'
                      : 'border-line bg-surface-muted/40 text-ink-secondary hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  {chip.id === 'audio_studio' && <Music2 className="mr-1 h-3.5 w-3.5" />}
                  {chip.label}
                </button>
              );
            })}
            <span className="ml-auto hidden shrink-0 pl-2 text-[11px] font-medium text-ink-muted sm:inline">
              {filteredItems.length} mục
            </span>
          </div>
        </section>

        {/* Saved Loadout Presets Bar inside `Túi đồ của tôi` */}
        {mainTab === 'inventory' && (
          <section className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <Layers className="h-4 w-4 text-accent-600" />
                Bộ phối lưu sẵn ({visiblePresets.length}/{MAX_SHOP_PRESETS})
              </h2>
              <form onSubmit={(e) => void handleSavePreset(e)} className="flex min-w-0 gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  maxLength={40}
                  placeholder="Tên bộ phối hiện tại..."
                  className="input min-h-[36px] w-48 text-xs"
                />
                <button
                  type="submit"
                  disabled={!presetName.trim() || visiblePresets.length >= MAX_SHOP_PRESETS}
                  className="btn-accent min-h-[36px] shrink-0 px-3 text-xs font-semibold"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Lưu bộ
                </button>
              </form>
            </div>

            {visiblePresets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {visiblePresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-muted/45 px-2.5 py-1.5 text-xs"
                  >
                    {renamingPresetId === preset.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenamePreset(preset.id);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="input h-7 w-32 px-2 text-xs"
                        />
                        <button type="submit" className="btn-accent h-7 px-2 text-[11px]">
                          Lưu
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void applyPreset(preset.id)}
                          className="font-semibold text-ink hover:text-accent-600"
                        >
                          {preset.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingPresetId(preset.id);
                            setRenameDraft(preset.name);
                          }}
                          className="rounded p-1 text-ink-muted hover:text-ink"
                          aria-label={`Đổi tên ${preset.name}`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePreset(preset.id)}
                          className="rounded p-1 text-ink-muted hover:text-status-danger"
                          aria-label={`Xóa ${preset.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Active Content: Audio Studio / Pets Banner / Virtualized Grid */}
        {subChip === 'audio_studio' ? (
          <GlobalAudioPlayer onNavigateToShopBgm={() => handleSelectSubChip('bgm_packs')} />
        ) : (
          <div className="space-y-4">
            {subChip === 'pets' && <StudyPetWidget variant="full" />}

            {filteredItems.length === 0 ? (
              <div className="card space-y-2 p-10 text-center">
                <ShoppingBag className="mx-auto h-10 w-10 text-ink-muted" />
                <p className="text-sm font-semibold text-ink">
                  Không tìm thấy vật phẩm phù hợp với bộ lọc
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-secondary mx-auto text-xs"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div ref={gridContainerRef} className="w-full">
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: '100%',
                    position: 'relative',
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((vRow) => {
                    const rowEntries = virtualRows[vRow.index] || [];
                    return (
                      <div
                        key={vRow.key}
                        data-index={vRow.index}
                        ref={rowVirtualizer.measureElement}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          transform: `translateY(${vRow.start - rowVirtualizer.options.scrollMargin}px)`,
                          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        }}
                        className="grid gap-4 pb-4"
                      >
                        {rowEntries.map((entry) => renderUnifiedCard(entry))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Preview Stop Bar */}
      {previewItemId && (
        <div
          role="region"
          aria-label="Thanh xem thử trực tiếp"
          className="fixed inset-x-3 bottom-20 z-[75] mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-accent-500/60 bg-surface/95 px-4 py-2.5 shadow-2xl md:bottom-5"
        >
          <p className="truncate text-xs font-semibold text-ink">
            Đang xem thử trực tiếp (không tốn MLC)
          </p>
          <button
            type="button"
            onClick={clearAllPreviews}
            className="btn-secondary min-h-[34px] px-3 text-xs"
          >
            <X className="h-3.5 w-3.5" />
            Dừng xem thử
          </button>
        </div>
      )}

      {previewAnimatedId && (
        <AnimatedThemeCanvas
          animatedThemeId={previewAnimatedId}
          reduceMotion={effectiveReducedMotion}
          lowSpecMode={effectiveReducedMotion}
          intensity={effectIntensity}
        />
      )}

      {/* Interactive Exam Theme Live Preview Modal */}
      <ExamThemeLivePreviewModal
        open={Boolean(livePreviewExamItem)}
        item={livePreviewExamItem}
        equipped={examEquipped}
        owned={livePreviewExamItem ? checkExamOwned(livePreviewExamItem) : false}
        isEquipped={livePreviewExamItem ? checkExamEquipped(livePreviewExamItem) : false}
        busy={Boolean(livePreviewExamItem && busyExamItemId === livePreviewExamItem.id)}
        onClose={() => setLivePreviewExamItem(null)}
        onBuy={(it) => void handleBuyExamItem(it)}
        onEquip={(it) => void handleEquipExamItem(it)}
      />

      {/* Mobile Filter Bottom Sheet */}
      <ShopFilterBottomSheet
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        rarityFilter={rarityFilter}
        onRarityChange={setRarityFilter}
        ownershipFilter={ownershipFilter}
        onOwnershipChange={setOwnershipFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onReset={resetFilters}
      />

      {/* Slide-Over Drawer: Sổ cái MLC */}
      {ledgerOpen && (
        <div
          className="no-print fixed inset-0 z-[90] flex justify-end bg-zinc-950/50"
          role="dialog"
          aria-modal="true"
          aria-label="Sổ cái MLC"
          onClick={() => setLedgerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-line bg-surface text-ink shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                  <History className="h-4 w-4 text-accent-600" />
                  Sổ cái MLC
                </h2>
                <p className="text-xs text-ink-muted">Lịch sử thu chi MLC minh bạch theo thời gian</p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
                aria-label="Đóng sổ cái MLC"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {!isAuthenticated ? (
                <p className="rounded-xl border border-dashed border-line py-8 text-center text-xs text-ink-muted">
                  Đăng nhập để xem lịch sử giao dịch MLC của tài khoản bạn.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {LEDGER_FILTERS.map((f) => (
                      <button
                        key={f.id || 'all'}
                        type="button"
                        onClick={() => setLedgerKind(f.id)}
                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          ledgerKind === f.id
                            ? 'border-accent-600 bg-accent-600 text-white'
                            : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {loadingLedger && ledgerItems.length === 0 ? (
                    <div className="flex items-center justify-center py-10 text-xs text-ink-muted">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang tải sổ cái...
                    </div>
                  ) : ledgerItems.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line py-8 text-center text-xs text-ink-muted">
                      Chưa có giao dịch MLC nào khớp bộ lọc.
                    </p>
                  ) : (
                    <div className="divide-y divide-line rounded-xl border border-line bg-surface">
                      {ledgerItems.map((entry) => {
                        const positive = entry.delta_mlc >= 0;
                        return (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                                  positive
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {positive ? (
                                  <TrendingUp className="h-3.5 w-3.5" />
                                ) : (
                                  <TrendingDown className="h-3.5 w-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-ink">{entry.title_vi}</p>
                                <p className="text-[10px] text-ink-muted">
                                  {new Date(entry.created_at_ms || entry.created_at).toLocaleString('vi-VN')}
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono">
                              <p
                                className={`font-bold ${
                                  positive
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {positive ? '+' : ''}
                                {entry.delta_mlc.toLocaleString('vi-VN')} MLC
                              </p>
                              <p className="text-[10px] text-ink-muted">
                                Còn: {entry.balance_after.toLocaleString('vi-VN')}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {ledgerHasMore && ledgerCursor && (
                    <button
                      type="button"
                      disabled={loadingLedger}
                      onClick={() => void loadLedger(ledgerCursor)}
                      className="btn-secondary w-full text-xs"
                    >
                      {loadingLedger ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Tải thêm giao dịch cũ hơn
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer: Rương & Mã quà tặng */}
      {extrasDrawerOpen && (
        <div
          className="no-print fixed inset-0 z-[90] flex justify-end bg-zinc-950/50"
          role="dialog"
          aria-modal="true"
          aria-label="Rương và Mã quà tặng"
          onClick={() => setExtrasDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col border-l border-line bg-surface text-ink shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                  <Gift className="h-4 w-4 text-amber-500" />
                  Rương & Mã quà tặng
                </h2>
                <p className="text-xs text-ink-muted">Mở rương kho báu, dùng tiện ích học tập và nhập mã quà tặng</p>
              </div>
              <button
                type="button"
                onClick={() => setExtrasDrawerOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-muted"
                aria-label="Đóng Rương và Mã quà tặng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-line px-4 py-2.5">
              <div className="inline-flex rounded-xl border border-line bg-surface-muted/60 p-1 text-xs font-semibold">
                {(
                  [
                    { id: 'mystery', label: 'Rương kho báu' },
                    { id: 'utilities', label: 'Tiện ích hỗ trợ' },
                    { id: 'giftcode', label: 'Nhập mã quà tặng' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setExtrasTab(t.id)}
                    className={`min-h-[34px] rounded-lg px-3 py-1 transition-colors ${
                      extrasTab === t.id
                        ? 'bg-surface text-ink shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <ShopExtrasPanel mode={extrasTab} />
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

export default ShopPage;
