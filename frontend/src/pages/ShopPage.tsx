import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpCircle,
  Backpack,
  BookOpen,
  Box,
  CalendarCheck2,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Gem,
  Gift,
  History,
  Loader2,
  Lock,
  Mic,
  Music2,
  Package,
  Palette,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  TrendingDown,
  TrendingUp,
  UserCircle2,
  Volume2,
  X,
} from 'lucide-react';
import {
  CATALOG_BY_CATEGORY,
  CATEGORY_META,
  CURATED_V8_ALL_ITEMS,
  V3_CATALOG_BY_CATEGORY,
  V6_LIMITED_SHOWCASE,
  V6_VOICE_PACKS,
  V8_ANIMATED_THEMES_CATALOG,
  V8_BACKGROUNDS_CATALOG,
  V8_CLICK_EFFECTS_CATALOG,
  V8_CURSOR_TRAILS_CATALOG,
  V8_TASK_EFFECTS_CATALOG,
  V8_UI_EFFECTS_CATALOG,
  isCuratedStorefrontItem,
  resolveCuratedItemId,
  subscribeCatalogHydration,
  type AnyV3ExtensionItem,
  type LimitedShopShowcaseItem,
  type V3ExtensionCategoryId,
  type VoicePackCatalogItem,
} from '@/catalog';
import {
  SHOP_V5_SECTIONS,
  categoryToV5Section,
  computeUpgradeTierCost,
  inferStyleTagFromText,
  normalizeCanonicalShopCategory,
  normalizeRarityId,
  type Phase2ExpansionItem,
  type ShopV5SectionId,
  type StyleTagId,
} from '@/catalog/shopTaxonomy';
import { loadPhase2ExpansionItems } from '@/catalog/phase2ExpansionLoader';
import { V7_LEAN_SHOP_ITEMS } from '@/catalog/v7CatalogData';
import { getRarityMeta, type AnyShopItem, type Rarity, type ShopCategoryId } from '@/catalog/types';
import {
  safeNormalizeShopItem,
  sanitizeShopDescription,
} from '@/catalog/safeItemMapper';
import {
  V9_AVATARS_CATALOG,
  V9_PETS_CATALOG,
  V9_PET_PRICE_MLD_MAP,
  V9_STICKERS_CATALOG,
} from '@/catalog/v9CuratedCatalog';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Layout } from '@/components/Layout';
import { GlobalAudioPlayer } from '@/components/audio/GlobalAudioPlayer';
import { ComboPacksPanel } from '@/components/shop/ComboPacksPanel';
import { CompendiumPanel } from '@/components/shop/CompendiumPanel';
import { DirectUpgradeModal } from '@/components/shop/DirectUpgradeModal';
import { EventsHubContent } from '@/components/shop/EventsHubContent';
import { GachaAndChestsPanel } from '@/components/shop/GachaAndChestsPanel';
import { LiveTryOnStudioModal } from '@/components/shop/LiveTryOnStudioModal';
import { MarketplacePanel } from '@/components/shop/MarketplacePanel';
import { ShopExtrasPanel } from '@/components/shop/ShopExtrasPanel';
import {
  ShopPaginationBar,
  computeAntiOrphanPagination,
} from '@/components/shop/ShopPaginationBar';
import { ShopPresetsBar } from '@/components/shop/ShopPresetsBar';
import { StudyPetWidget } from '@/components/shop/StudyPetWidget';
import { V3ShopItemCard } from '@/components/shop/V3ShopItemCard';
import { Phase2ExpansionCard } from '@/components/shop/Phase2ExpansionCard';
import { ExamThemeLivePreviewModal } from '@/components/shop/ExamThemeLivePreviewModal';
import {
  LivePreviewOverlay,
  type LivePreviewItemSpec,
} from '@/components/shop/LivePreviewOverlay';
import {
  ShopFilterBottomSheet,
  type ShopOwnershipFilter,
  type ShopSortOption,
} from '@/components/shop/ShopFilterBottomSheet';
import { subscribeWasmMainReady } from '@/lib/wasmRuntime';
import type { LiveTryOnLoadout } from '@/types/v9';
import { useAudioOptional } from '@/contexts/AudioContext';
import { useAuth } from '@/contexts/AuthContext';
import { MAX_NEW_LOADOUT_PRESETS, useEconomy } from '@/contexts/EconomyContext';
import { useGraphics } from '@/contexts/GraphicsContext';
import { THEME_CATALOG, useTheme, type ThemeMeta } from '@/contexts/ThemeContext';
import { SHOP_THEME_CATALOG } from '@/effects/shopThemePalettes';
import { getTierBadgeClasses, getTierCardClasses, resolveTierVisualSpec } from '@/effects/tierEvolutionEngine';
import { useToast } from '@/contexts/ToastContext';
import { CategoryPreviewRenderer } from '@/effects/CategoryPreviewRenderer';
import { UpgradeCinemaModal } from '@/effects/UpgradeCinemaModal';
import { VipArtworkPreview } from '@/effects/Shop3DPreview';
import { getFocusBgmCatalog, type FocusBgmTrackMeta } from '@/effects/bgmEngine';
import {
  SFX_PACKS_CATALOG_8,
  playSfx,
  previewCustomSynthVoice,
  previewSoundPack,
  type SfxPackMeta,
} from '@/effects/soundEngine';
import { dispatchTaskEffect } from '@/effects/canvasEngine';
import { useInViewport } from '@/hooks/useInViewport';
import { formatDateTime, formatExactNumber, formatNumber } from '@/lib/format';
import { shopBatchCostWasm, shopFilterIndicesWorker } from '@/lib/wasm';
import {
  batchBuyShopV7,
  batchUpgradeShopV7,
  canonicalizeItemId,
  getTierDisplayMetaV7,
} from '@/lib/apiV7ShopSocial';
import {
  api,
  equipExamShopItem,
  getMlcLedger,
  getUnifiedShopCatalogWithEtag,
  getWeeklyShopRotation,
  purchaseExamShopItem,
} from '@/lib/api';
import {
  fetchShopCatalogV6,
  getCachedShopCatalogPage,
  prefetchShopCatalogPage,
  type ShopCatalogServerItem,
  type ShopCurrencyFilter,
} from '@/lib/apiV6Shop';
import { fetchWithSwrEtag, invalidateSwrCache } from '@/lib/swrCache';
import {
  EXAM_THEME_PRESETS,
  type ExamEquippedLoadout,
  type ExamShopItem,
  type MlcLedgerItem,
} from '@/types';

type ShopRotationData = Awaited<ReturnType<typeof getWeeklyShopRotation>>;
type ExtrasDrawerTab = 'mystery' | 'utilities' | 'giftcode';
type ShopViewMode = 'catalog' | 'combos' | 'gacha' | 'chests' | 'compendium' | 'market' | 'events' | 'inventory';

const MAX_SHOP_PRESETS = MAX_NEW_LOADOUT_PRESETS;
const SHOP_PAGE_SIZE = 24;

const RARITY_VI_LABEL: Record<Rarity, string> = {
  common: 'C · Phổ thông',
  rare: 'R · Hiếm',
  epic: 'SR · Sử thi',
  legendary: 'S · Huyền thoại',
  mythic: 'SS · Thần thoại',
  supreme: 'SSS · Chí tôn',
  limited: 'Hữu hạn · Độc bản',
};

const RARITY_ORDER: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
  mythic: 4,
  supreme: 5,
  limited: 6,
};

const SECTION_ICONS: Record<ShopV5SectionId, React.ComponentType<{ className?: string }>> = {
  profile_prestige: UserCircle2,
  vip_fx_themes: Palette,
  audio_bgm: Music2,
  mld_vault: Gem,
};

const SUB_CHIPS_BY_SECTION: Record<ShopV5SectionId, Array<{ id: string; label: string }>> = {
  profile_prestige: [
    { id: 'all', label: 'Tất cả' },
    { id: 'avatars', label: 'Ảnh đại diện' },
    { id: 'avatar_frames', label: 'Khung đại diện' },
    { id: 'banners', label: 'Ảnh bìa' },
    { id: 'titles', label: 'Danh hiệu' },
    { id: 'badges', label: 'Huy hiệu' },
    { id: 'chat_bubbles', label: 'Khung chat' },
    { id: 'stickers', label: 'Nhãn dán' },
    { id: 'pets', label: 'Thú cưng' },
  ],
  vip_fx_themes: [
    { id: 'all', label: 'Tất cả' },
    { id: 'themes', label: 'Chủ đề ứng dụng' },
    { id: 'backgrounds', label: 'Hình nền động' },
    { id: 'animated_themes', label: 'Hiệu ứng nền' },
    { id: 'ui_effects', label: 'Hiệu ứng giao diện' },
    { id: 'cursor_trails', label: 'Vệt con trỏ' },
    { id: 'click_effects', label: 'Bấm chạm' },
    { id: 'task_effects', label: 'Hoàn thành bài thi' },
    { id: 'exam_room_all', label: 'Phòng thi (Tất cả)' },
    { id: 'exam_theme', label: 'Chủ đề phòng thi' },
    { id: 'answer_effect', label: 'Phản hồi đáp án' },
    { id: 'transition_effect', label: 'Chuyển câu' },
    { id: 'timer_skin', label: 'Đồng hồ' },
    { id: 'celebration_effect', label: 'Ăn mừng nộp bài' },
  ],
  audio_bgm: [
    { id: 'all', label: 'Tất cả' },
    { id: 'bgm_packs', label: 'Nhạc nền học tập' },
    { id: 'voice_packs', label: 'Giọng đọc trợ giảng (6)' },
    { id: 'sound_packs', label: 'Gói âm thanh tương tác' },
    { id: 'audio_studio', label: 'Bộ trộn âm thanh' },
  ],
  mld_vault: [
    { id: 'all', label: 'Tất cả Kho Báu' },
    { id: 'limited', label: 'Hữu hạn · SSS' },
    { id: 'mld_exclusive', label: 'Độc bản Thần thoại' },
    { id: 'upgrade_stones', label: 'Đá Nâng Bậc' },
    { id: 'vip_privileges', label: 'Đặc quyền VIP' },
    { id: 'mystery', label: 'Rương kho báu' },
    { id: 'giftcode', label: 'Mã quà tặng' },
  ],
};

interface MldVaultItemSpec {
  id: string;
  name: string;
  description: string;
  category: 'mld_exclusive' | 'upgrade_stones' | 'vip_privileges';
  rarity: Rarity;
  price_mlc: number;
  price_mld: number;
  colors: [string, string, string];
  badgeLabel: string;
  utilityId?: string;
}

const MLD_VAULT_CATALOG: MldVaultItemSpec[] = [
  {
    id: 'vault_aurora_sovereign',
    name: 'Cực Quang Đế Vương',
    description:
      'Chủ đề động Cực Quang Đế Vương độc quyền Kho MLD với dải ánh sáng bắc cực nhiều tầng.',
    category: 'mld_exclusive',
    rarity: 'mythic',
    price_mlc: 1200,
    price_mld: 15,
    colors: ['#061326', '#10B981', '#38BDF8'],
    badgeLabel: 'Độc bản Thần thoại',
  },
  {
    id: 'vault_phoenix_emperor',
    name: 'Phượng Hoàng Hoàng Đế',
    description:
      'Ảnh đại diện Phượng Hoàng Hoàng Đế rực cháy hào quang Kim Cương Tri Thức.',
    category: 'mld_exclusive',
    rarity: 'mythic',
    price_mlc: 1000,
    price_mld: 12,
    colors: ['#450A0A', '#F97316', '#FDE047'],
    badgeLabel: 'Độc bản Thần thoại',
  },
  {
    id: 'vault_quantum_prism_frame',
    name: 'Khung Lăng Kính Lượng Tử',
    description:
      'Khung đại diện đa diện phản quang lượng tử phát sáng trên hồ sơ và phòng chat.',
    category: 'mld_exclusive',
    rarity: 'mythic',
    price_mlc: 900,
    price_mld: 10,
    colors: ['#164E63', '#67E8F9', '#C084FC'],
    badgeLabel: 'Độc bản Thần thoại',
  },
  {
    id: 'vault_diamond_crown_title',
    name: 'Vương Miện Kim Cương',
    description:
      'Danh hiệu Vương Miện Kim Cương tôn vinh học giả dẫn đầu bảng xếp hạng.',
    category: 'mld_exclusive',
    rarity: 'mythic',
    price_mlc: 800,
    price_mld: 8,
    colors: ['#0F172A', '#F59E0B', '#FEF08A'],
    badgeLabel: 'Độc bản Thần thoại',
  },
  {
    id: 'vault_nebula_soundscape',
    name: 'Không Gian Âm Thanh Tinh Vân',
    description:
      'Bộ nhạc nền tập trung sâu sóng não không gian tinh vân dành riêng cho phiên học dài.',
    category: 'mld_exclusive',
    rarity: 'mythic',
    price_mlc: 700,
    price_mld: 8,
    colors: ['#1E1B4B', '#818CF8', '#22D3EE'],
    badgeLabel: 'Âm Thanh Độc Bản',
  },
  {
    id: 'vault_vip_diamond_sfx',
    name: 'Thanh Âm Kim Cương VIP',
    description:
      'Bộ hiệu ứng âm thanh phản hồi pha lê – kim cương trong trẻo cho mọi thao tác.',
    category: 'mld_exclusive',
    rarity: 'mythic',
    price_mlc: 600,
    price_mld: 6,
    colors: ['#0F172A', '#38BDF8', '#E879F9'],
    badgeLabel: 'Âm Thanh VIP',
  },
  {
    id: 'stone_tier2_spark',
    name: 'Đá Tiến Hóa Bậc 2 — Tia Chớp',
    description:
      'Tinh thể kích hoạt tiến hóa vật phẩm từ Bậc 1 lên Bậc 2 Ánh Kim.',
    category: 'upgrade_stones',
    rarity: 'rare',
    price_mlc: 250,
    price_mld: 2,
    colors: ['#0284C7', '#38BDF8', '#E0F2FE'],
    badgeLabel: 'Đá Nâng Bậc 2',
  },
  {
    id: 'stone_tier3_astral',
    name: 'Đá Tiến Hóa Bậc 3 — Tinh Tú',
    description:
      'Tinh thể tím ánh kim mở khóa hào quang Bậc 3 Tương Tác VIP đa tầng.',
    category: 'upgrade_stones',
    rarity: 'epic',
    price_mlc: 600,
    price_mld: 5,
    colors: ['#7C3AED', '#C084FC', '#F472B6'],
    badgeLabel: 'Đá Nâng Bậc 3',
  },
  {
    id: 'stone_tier4_sovereign',
    name: 'Đá Tiến Hóa Bậc 4 — Tối Thượng',
    description:
      'Tinh thể tối thượng mở khóa hào quang Bậc 4 Tối Thượng cho vật phẩm hiếm.',
    category: 'upgrade_stones',
    rarity: 'mythic',
    price_mlc: 1400,
    price_mld: 12,
    colors: ['#F59E0B', '#38BDF8', '#EC4899'],
    badgeLabel: 'Đá Bậc 4 Tối Thượng',
  },
  {
    id: 'perk_streak_shield',
    name: 'Khiên Bảo Vệ Chuỗi Kim Cương',
    description:
      'Tự động bảo vệ chuỗi ngày học liên tiếp khi lỡ quên điểm danh (tối đa 3 khiên/tháng).',
    category: 'vip_privileges',
    rarity: 'epic',
    price_mlc: 0,
    price_mld: 3,
    colors: ['#059669', '#34D399', '#A7F3D0'],
    badgeLabel: 'Khiên Bảo Vệ Chuỗi',
  },
  {
    id: 'perk_custom_title_fx',
    name: 'Đặc Quyền Hào Quang Danh Hiệu',
    description:
      'Mở khóa hiệu ứng chữ phát sáng chuyển sắc cho danh hiệu trên Hồ sơ & Bảng xếp hạng.',
    category: 'vip_privileges',
    rarity: 'legendary',
    price_mlc: 400,
    price_mld: 6,
    colors: ['#D97706', '#FBBF24', '#F472B6'],
    badgeLabel: 'Hiệu ứng Danh hiệu',
  },
  {
    id: 'perk_vip_costudy_room',
    name: 'Đặc Quyền Phòng Học Chung VIP',
    description:
      'Mở khóa quyền tạo phòng học nhóm Pomodoro VIP với giao diện và âm thanh nâng cao.',
    category: 'vip_privileges',
    rarity: 'legendary',
    price_mlc: 500,
    price_mld: 8,
    colors: ['#4F46E5', '#06B6D4', '#A855F7'],
    badgeLabel: 'Phòng Học Chung VIP',
  },
  {
    id: 'perk_exam_room_custom',
    name: 'Đặc Quyền Tùy Biến Phòng Thi Cao Cấp',
    description:
      'Mở khóa bộ phối màu và hiệu ứng phòng thi cá nhân hóa nâng cao khi luyện đề.',
    category: 'vip_privileges',
    rarity: 'legendary',
    price_mlc: 500,
    price_mld: 8,
    colors: ['#0F172A', '#EC4899', '#38BDF8'],
    badgeLabel: 'Phòng Thi Cao Cấp',
  },
];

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
  answer_effect: 'Phản hồi đáp án',
  transition_effect: 'Chuyển câu',
  timer_skin: 'Đồng hồ phòng thi',
  timer_style: 'Đồng hồ phòng thi',
  celebration_effect: 'Ăn mừng nộp bài',
};

const EXAM_CATEGORIES_SET = new Set([
  'exam_theme',
  'answer_effect',
  'transition_effect',
  'timer_skin',
  'timer_style',
  'celebration_effect',
]);

type UnifiedEntry =
  | {
      kind: 'exam';
      id: string;
      section: ShopV5SectionId;
      category: string;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: ExamShopItem;
    }
  | {
      kind: 'core';
      id: string;
      section: ShopV5SectionId;
      category: ShopCategoryId;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: AnyShopItem;
    }
  | {
      kind: 'v3';
      id: string;
      section: ShopV5SectionId;
      category: V3ExtensionCategoryId;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: AnyV3ExtensionItem;
    }
  | {
      kind: 'theme';
      id: string;
      section: ShopV5SectionId;
      category: 'themes';
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: ThemeMeta;
    }
  | {
      kind: 'expansion';
      id: string;
      section: ShopV5SectionId;
      category: string;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: Phase2ExpansionItem;
    }
  | {
      kind: 'bgm16';
      id: string;
      section: 'audio_bgm';
      category: 'bgm_packs';
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: FocusBgmTrackMeta;
    }
  | {
      kind: 'sfx8';
      id: string;
      section: 'audio_bgm';
      category: 'sound_packs';
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: SfxPackMeta;
    }
  | {
      kind: 'mld_vault';
      id: string;
      section: 'mld_vault';
      category: MldVaultItemSpec['category'];
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: MldVaultItemSpec;
    }
  | {
      kind: 'voice_pack';
      id: string;
      section: 'audio_bgm';
      category: 'voice_packs';
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: VoicePackCatalogItem;
    }
  | {
      kind: 'limited';
      id: string;
      section: 'mld_vault';
      category: 'limited';
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: LimitedShopShowcaseItem;
    }
  | {
      kind: 'server_v6';
      id: string;
      section: ShopV5SectionId;
      category: string;
      name: string;
      description: string;
      rarity: Rarity;
      price: number;
      priceMld?: number;
      style: StyleTagId;
      colors: [string, string, string];
      item: ShopCatalogServerItem;
    };

function normalizeRarity(raw?: string): Rarity {
  return normalizeRarityId(raw);
}

function normalizeVnSearch(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function resolveInitialNavigation(
  rawTab: string | null,
  rawMega: string | null
): { section: ShopV5SectionId; subChip: string; viewMode: ShopViewMode } {
  const t = normalizeCanonicalShopCategory(rawTab || rawMega || '');
  if (!t || t === 'profile_prestige' || t === 'profile') {
    return { section: 'profile_prestige', subChip: 'all', viewMode: 'catalog' };
  }
  if (t === 'inventory' || t === 'bag') {
    return { section: 'profile_prestige', subChip: 'all', viewMode: 'inventory' };
  }
  if (t === 'combos' || t === 'bundles') {
    return { section: 'vip_fx_themes', subChip: 'all', viewMode: 'combos' };
  }
  if (t === 'gacha' || t === 'summon') {
    return { section: 'mld_vault', subChip: 'all', viewMode: 'gacha' };
  }
  if (t === 'chests' || t === 'mystery') {
    return { section: 'mld_vault', subChip: 'all', viewMode: 'chests' };
  }
  if (t === 'compendium' || t === 'collection' || t === 'library_items') {
    return { section: 'profile_prestige', subChip: 'all', viewMode: 'compendium' };
  }
  if (t === 'market' || t === 'marketplace' || t === 'p2p' || t === 'trade') {
    return { section: 'mld_vault', subChip: 'all', viewMode: 'market' };
  }
  if (t === 'events') {
    return { section: 'mld_vault', subChip: 'all', viewMode: 'events' };
  }
  if (t === 'vip_fx_themes' || t === 'space_audio') {
    return { section: 'vip_fx_themes', subChip: 'all', viewMode: 'catalog' };
  }
  if (t === 'exam_room') {
    return { section: 'vip_fx_themes', subChip: 'exam_room_all', viewMode: 'catalog' };
  }
  if (t === 'audio_bgm' || t === 'audio_focus') {
    return { section: 'audio_bgm', subChip: 'all', viewMode: 'catalog' };
  }
  if (t === 'bgm_packs' || t === 'sound_packs' || t === 'voice_packs' || t === 'audio_studio') {
    return { section: 'audio_bgm', subChip: t, viewMode: 'catalog' };
  }
  if (
    t === 'mld_vault' ||
    t === 'limited' ||
    t === 'mld_exclusive' ||
    t === 'upgrade_stones' ||
    t === 'vip_privileges' ||
    t === 'mystery' ||
    t === 'giftcode'
  ) {
    return {
      section: 'mld_vault',
      subChip: t === 'mld_vault' ? 'all' : t,
      viewMode: 'catalog',
    };
  }
  if (t === 'utilities') {
    return { section: 'mld_vault', subChip: 'vip_privileges', viewMode: 'catalog' };
  }
  if (SUB_CHIPS_BY_SECTION.profile_prestige.some((c) => c.id === t)) {
    return { section: 'profile_prestige', subChip: t, viewMode: 'catalog' };
  }
  if (SUB_CHIPS_BY_SECTION.vip_fx_themes.some((c) => c.id === t)) {
    return { section: 'vip_fx_themes', subChip: t, viewMode: 'catalog' };
  }
  return { section: 'profile_prestige', subChip: 'all', viewMode: 'catalog' };
}

function isLeakedKhongGianClone(name: string, category: string): boolean {
  if (category !== 'backgrounds' && category !== 'animated_themes') return false;
  const norm = normalizeVnSearch(name);
  return norm.startsWith('khong gian ');
}

function extractCoreColors(item: AnyShopItem): [string, string, string] {
  const cfg = item.config as unknown as Record<string, unknown>;
  if (Array.isArray(cfg.palette) && cfg.palette.length >= 3) {
    return [String(cfg.palette[0]), String(cfg.palette[1]), String(cfg.palette[2])];
  }
  if (Array.isArray(cfg.colors) && cfg.colors.length >= 2) {
    return [
      String(cfg.colors[0]),
      String(cfg.colors[1]),
      String(cfg.colors[2] || cfg.colors[0]),
    ];
  }
  if (typeof cfg.primary === 'string') {
    return [
      cfg.primary,
      typeof cfg.secondary === 'string' ? cfg.secondary : '#38BDF8',
      typeof cfg.accent === 'string' ? cfg.accent : '#F59E0B',
    ];
  }
  return ['#4F46E5', '#0EA5E9', '#F59E0B'];
}

function formatPriceLabel(priceMlc: number, priceMld?: number): string {
  const mlc = Math.max(0, Math.round(priceMlc || 0));
  const mld = Math.max(0, Math.round(priceMld || 0));
  if (mlc > 0 && mld > 0) return `${formatNumber(mlc)} MLC + ${formatNumber(mld)} MLD`;
  if (mld > 0) return `${formatNumber(mld)} MLD`;
  if (mlc > 0) return `${formatNumber(mlc)} MLC`;
  return 'Miễn phí';
}

const ExamRoomShopCard: React.FC<{
  item: ExamShopItem;
  owned: boolean;
  equipped: boolean;
  busy: boolean;
  onPreview: () => void;
  onBuy: () => void;
  onEquip: () => void;
}> = React.memo(({ item, owned, equipped, busy, onPreview, onBuy, onEquip }) => {
  const rarity = normalizeRarity(item.rarity);
  const rarityMeta = getRarityMeta(rarity);
  const colors: [string, string, string] = [
    item.preview_colors?.[0] || '#0F172A',
    item.preview_colors?.[1] || '#4F46E5',
    item.preview_colors?.[2] || '#38BDF8',
  ];
  const [c0, c1, c2] = colors;
  const isTimer = item.category === 'timer_skin' || item.category === 'timer_style';
  const isTheme = item.category === 'exam_theme';
  const isHighRarity =
    rarity === 'epic' ||
    rarity === 'legendary' ||
    rarity === 'mythic' ||
    rarity === 'supreme' ||
    rarity === 'limited';

  return (
    <article
      onMouseEnter={() => playSfx('hover')}
      className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-colors ${
        equipped ? 'ring-2 ring-status-success/80' : 'hover:border-line-strong'
      }`}
      style={{
        borderColor: equipped ? undefined : rarityMeta.borderColor,
        boxShadow: isHighRarity ? `0 0 18px -8px ${rarityMeta.glowColor}` : undefined,
      }}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: rarityMeta.color }} />
            {RARITY_VI_LABEL[rarity]}
          </span>
          <span className="truncate text-[10px] font-medium text-ink-muted">
            {EXAM_CAT_LABEL[item.category] || 'Phòng thi'}
          </span>
        </div>

        {/* Visual Mini-Exam Preview Stage — Rich layered SVG on Epic/Legendary/Mythic */}
        <div className="relative h-24 w-full overflow-hidden rounded-xl border border-black/15">
          {isHighRarity && isTheme ? (
            <div className="relative h-full w-full">
              <VipArtworkPreview
                itemId={item.id}
                name={item.name}
                colors={colors}
                rarity={rarity}
                badgeText="Chủ đề VIP"
              />
              <div className="pointer-events-none absolute inset-x-2.5 top-2 flex items-center justify-between">
                <span className="h-2 w-14 rounded-full bg-white/80" />
                <span
                  className="rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold text-white shadow"
                  style={{ backgroundColor: c2 }}
                >
                  45:00
                </span>
              </div>
            </div>
          ) : isTheme ? (
            <div
              className="flex h-full w-full flex-col justify-between p-2.5"
              style={{
                background: `linear-gradient(135deg, ${c0} 0%, ${c1} 58%, ${c2} 100%)`,
              }}
            >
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
            </div>
          ) : isTimer ? (
            <div
              className="flex h-full w-full items-center justify-center"
              style={{
                background: `radial-gradient(circle at 25% 25%, ${c0}40, transparent 60%), linear-gradient(135deg, ${c0}22, ${c1}35)`,
              }}
            >
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1 font-mono text-sm font-bold shadow-sm"
                style={{ backgroundColor: c0, color: c1, borderColor: c1 }}
              >
                <Clock className="h-3.5 w-3.5" />
                44:59
              </span>
            </div>
          ) : (
            <div className="relative h-full w-full">
              <VipArtworkPreview
                itemId={item.id}
                name={item.name}
                colors={colors}
                rarity={rarity}
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="inline-flex items-center gap-1 rounded-xl border border-white/40 bg-black/55 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  {item.category === 'answer_effect'
                    ? 'A · Phản hồi chọn'
                    : item.category === 'transition_effect'
                    ? 'Câu 1 → Câu 2'
                    : 'Nộp bài · 10đ'}
                </span>
              </div>
            </div>
          )}

          {!owned && item.price_mlc > 0 && (
            <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white">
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

      <div className="relative z-10 mt-3 flex items-center gap-1.5">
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
                <span className="tabular-nums">{formatNumber(item.price_mlc)} MLC</span>
              </>
            )}
          </button>
        )}
      </div>
    </article>
  );
});

const CoreShopCard: React.FC<{
  item: AnyShopItem;
  owned: boolean;
  equipped: boolean;
  isPreviewing: boolean;
  reduceMotion: boolean;
  graphicsTier?: number;
  cosmeticTier?: number;
  upgradingTier?: boolean;
  heroAvatarId?: string | null;
  heroCustomAvatarUrl?: string | null;
  heroDisplayName?: string | null;
  onBuy: () => void;
  onEquip: () => void;
  onPreview: () => void;
  onPlayAudio?: () => void;
  onUpgradeTier?: () => void;
}> = React.memo(({
  item,
  owned,
  equipped,
  isPreviewing,
  reduceMotion,
  graphicsTier = 4,
  cosmeticTier = 1,
  upgradingTier = false,
  heroAvatarId,
  heroCustomAvatarUrl,
  heroDisplayName,
  onBuy,
  onEquip,
  onPreview,
  onPlayAudio,
  onUpgradeTier,
}) => {
  const { ref, inView } = useInViewport<HTMLElement>();
  const rarityMeta = getRarityMeta(item.rarity);
  const isAudio = item.category === 'sound_packs';
  const colors = extractCoreColors(item);
  const upgradeCost =
    owned &&
    (item.category === 'avatar_frames' ||
      item.category === 'ui_effects' ||
      item.category === 'backgrounds' ||
      item.category === 'titles') &&
    Boolean(onUpgradeTier)
      ? computeUpgradeTierCost(cosmeticTier, item.rarity)
      : null;

  const tierSpec = resolveTierVisualSpec(item.id, cosmeticTier);
  const tierCardClass = getTierCardClasses(tierSpec.tier);

  return (
    <article
      ref={ref}
      onMouseEnter={() => playSfx('hover')}
      className={`card ml-shop-card-anchor ml-virtual-card relative flex flex-col justify-between p-3.5 transition-colors ${tierCardClass} ${
        !inView ? 'ml-offscreen-paused' : ''
      } ${
        isPreviewing
          ? 'ring-2 ring-accent-500 shadow-md'
          : equipped
          ? 'ring-2 ring-status-success/80'
          : 'hover:border-line-strong'
      }`}
      style={{ borderColor: isPreviewing ? undefined : rarityMeta.borderColor }}
    >
      <div className="relative z-10 space-y-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
            >
              {RARITY_VI_LABEL[item.rarity]}
            </span>
            {owned && cosmeticTier >= 2 ? (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${getTierBadgeClasses(tierSpec.tier)}`}>
                {tierSpec.badgeText}
              </span>
            ) : null}
          </div>
          {item.price === 0 && (
            <span className="rounded-full bg-status-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-status-success">
              Miễn phí
            </span>
          )}
        </div>

        <CategoryPreviewRenderer
          itemId={item.id}
          name={item.name}
          category={item.category}
          rarity={item.rarity}
          colors={colors}
          tier={cosmeticTier}
          active={inView && !reduceMotion}
          reduceMotion={reduceMotion}
          graphicsTier={graphicsTier}
          currentUserAvatarId={heroAvatarId}
          currentUserCustomAvatarUrl={heroCustomAvatarUrl}
          currentUserDisplayName={heroDisplayName}
          onPlayAudioSample={isAudio ? onPlayAudio : undefined}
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

      <div className="relative z-10 mt-3 space-y-1.5">
        <div className="flex items-center gap-1.5">
          {isAudio && onPlayAudio ? (
            <button
              type="button"
              onClick={onPlayAudio}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Volume2 className="h-3.5 w-3.5 text-accent-600" />
              <span>Nghe thử</span>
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
              <span className="tabular-nums">{formatNumber(item.price)} MLC</span>
            </button>
          )}
        </div>
        {upgradeCost && onUpgradeTier && (
          <TwoTierUpgradeButton
            upgradeCost={upgradeCost}
            upgrading={Boolean(upgradingTier)}
            onClick={onUpgradeTier}
          />
        )}
      </div>
    </article>
  );
});

function formatRemainingCountdown(saleEndsAt?: string | null, nowMs = Date.now()): string | null {
  if (!saleEndsAt) return null;
  const endMs = Date.parse(saleEndsAt);
  if (!Number.isFinite(endMs)) return null;
  const diffSec = Math.max(0, Math.floor((endMs - nowMs) / 1000));
  if (diffSec <= 0) return 'Đã kết thúc';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `Còn ${days} ngày ${hours}g ${mins}p`;
  if (hours > 0) return `Còn ${hours}g ${mins}p ${secs}s`;
  return `Còn ${mins}p ${secs}s`;
}

function buildTryOnPatchForEntry(entry: UnifiedEntry): Partial<LiveTryOnLoadout> {
  switch (entry.category) {
    case 'avatars':
      return { avatarId: entry.id };
    case 'avatar_frames':
      return { avatarFrameId: entry.id };
    case 'banners':
      return { bannerId: entry.id };
    case 'titles':
      return { titleId: entry.id };
    case 'badges':
      return { badgeId: entry.id };
    case 'themes':
      return { themeId: entry.id };
    case 'backgrounds':
      return { backgroundId: entry.id };
    case 'pets':
      return { petId: entry.id };
    default:
      return {};
  }
}

const TwoTierUpgradeButton: React.FC<{
  upgradeCost: NonNullable<ReturnType<typeof computeUpgradeTierCost>>;
  upgrading: boolean;
  onClick: () => void;
}> = ({ upgradeCost, upgrading, onClick }) => {
  const shortTierName =
    upgradeCost.badgeLabel.split('·')[1]?.trim() || `Bậc ${upgradeCost.toTier}`;
  return (
    <button
      type="button"
      disabled={upgrading}
      onClick={onClick}
      className="flex min-h-[46px] w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1.5 text-center transition-colors hover:bg-fuchsia-500/20 disabled:opacity-50"
    >
      <span className="inline-flex items-center gap-1 text-[11px] font-bold leading-tight text-fuchsia-700 dark:text-fuchsia-300">
        {upgrading ? (
          <Sparkles className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : (
          <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>
          {upgrading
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
};

export function ShopPage() {
  const { isAuthenticated, user } = useAuth();
  const audio = useAudioOptional();
  const toast = useToast();
  const { tier: graphicsTier } = useGraphics();
  const {
    effectiveReducedMotion,
    persistedTheme,
    persistedCustomThemeId,
    previewTheme,
    previewCustomThemeId,
    stopThemePreview,
  } = useTheme();
  const {
    wallet,
    checkedInToday,
    nextCheckinReward,
    dailyCheckin,
    isOwned,
    getItemQuantity,
    getItemTier,
    isThemeOwned,
    isEquipped,
    purchaseItem,
    purchaseTheme,
    upgradeCosmeticItem,
    applyWalletReconciliation,
    equipItem,
    equipV3Slot,
    setEquippedStickers,
    syncPresetsFromServer,
    savePreset,
    renamePreset,
    applyPreset,
    deletePreset,
    setPreviewOverride,
    updateExamEquipped,
    refreshWallet,
    syncNow,
  } = useEconomy();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTabParam = searchParams.get('tab');
  const urlMegaParam = searchParams.get('mega');
  const urlQueryParam = searchParams.get('q') || '';
  const urlRarityParam = searchParams.get('rarity');
  const urlStatusParam = searchParams.get('status');
  const urlCurrencyParam = searchParams.get('currency');
  const urlSortParam = searchParams.get('sort');
  const urlPageParam = Number.parseInt(searchParams.get('page') || '1', 10);

  const initialNav = useMemo(
    () => resolveInitialNavigation(urlTabParam, urlMegaParam),
    [urlTabParam, urlMegaParam]
  );

  const [activeSection, setActiveSection] = useState<ShopV5SectionId>(initialNav.section);
  const [subChip, setSubChip] = useState<string>(initialNav.subChip);
  const [viewMode, setViewMode] = useState<ShopViewMode>(initialNav.viewMode);
  const inventoryOnly = viewMode === 'inventory';

  useEffect(() => {
    setActiveSection(initialNav.section);
    setSubChip(initialNav.subChip);
    setViewMode(initialNav.viewMode);
  }, [initialNav]);

  // Unified Exam Room Shop State (SWR + ETag)
  const [examItems, setExamItems] = useState<ExamShopItem[]>(FALLBACK_EXAM_ITEMS);
  const [examOwnedIds, setExamOwnedIds] = useState<string[]>(['exam_theme_default']);
  const [examEquipped, setExamEquipped] = useState<ExamEquippedLoadout>(
    () => wallet.exam_equipped || {}
  );
  const [busyExamItemId, setBusyExamItemId] = useState<string | null>(null);
  const [livePreviewExamItem, setLivePreviewExamItem] = useState<ExamShopItem | null>(null);

  // Full-Screen Live Preview Overlay + Live Try-On Studio + WASM Catalog Hydration Rev + Live Countdown Clock
  const [livePreviewSpec, setLivePreviewSpec] = useState<{
    entry: UnifiedEntry;
    spec: LivePreviewItemSpec;
  } | null>(null);
  const [tryOnOpen, setTryOnOpen] = useState(false);
  const [tryOnInitialPatch, setTryOnInitialPatch] = useState<Partial<LiveTryOnLoadout> | null>(null);
  const [catalogHydrationRev, setCatalogHydrationRev] = useState(0);
  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());

  useEffect(() => {
    const unsubWasm = subscribeWasmMainReady(() => setCatalogHydrationRev((r) => r + 1));
    const unsubCat = subscribeCatalogHydration(() => setCatalogHydrationRev((r) => r + 1));
    return () => {
      unsubWasm();
      unsubCat();
    };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setCountdownNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  // Weekly Rotation + Expansion Items + Live Server v6 Catalog Hydrations
  const [rotation, setRotation] = useState<ShopRotationData | null>(null);
  const [rotationCollapsed, setRotationCollapsed] = useState(false);
  const [expansionItems, setExpansionItems] = useState<Phase2ExpansionItem[]>([]);
  const [serverV6Items, setServerV6Items] = useState<ShopCatalogServerItem[]>([]);
  const [liveStockMap, setLiveStockMap] = useState<
    Record<string, { stock_remaining?: number | null; stock_total?: number | null; sale_ends_at?: string | null }>
  >({});
  const [upgradingItemId, setUpgradingItemId] = useState<string | null>(null);
  const [buyingVaultId, setBuyingVaultId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);

  // Slide-over Drawers (MLC Ledger & Quick Extras)
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerKind, setLedgerKind] = useState('');
  const [ledgerItems, setLedgerItems] = useState<MlcLedgerItem[]>([]);
  const [ledgerCursor, setLedgerCursor] = useState<string | null>(null);
  const [ledgerHasMore, setLedgerHasMore] = useState(false);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const [extrasDrawerOpen, setExtrasDrawerOpen] = useState(false);
  const [extrasTab, setExtrasTab] = useState<ExtrasDrawerTab>('mystery');

  // Filter Bar + Mobile Filter Bottom Sheet + 250ms Debounced Search + Scientific Pagination (24 items/page)
  const [searchQuery, setSearchQuery] = useState(() => urlQueryParam);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(() => urlQueryParam);
  const [rarityFilter, setRarityFilter] = useState<'all' | Rarity>(() => {
    if (!urlRarityParam || urlRarityParam === 'all') return 'all';
    return normalizeRarity(urlRarityParam);
  });
  const [ownershipFilter, setOwnershipFilter] = useState<ShopOwnershipFilter>(() => {
    if (urlStatusParam === 'owned' || urlStatusParam === 'unowned' || urlStatusParam === 'equipped') {
      return urlStatusParam;
    }
    return 'all';
  });
  const [currencyFilter, setCurrencyFilter] = useState<ShopCurrencyFilter>(() => {
    if (urlCurrencyParam === 'mlc' || urlCurrencyParam === 'mld' || urlCurrencyParam === 'free') {
      return urlCurrencyParam;
    }
    return 'all';
  });
  const [sortBy, setSortBy] = useState<ShopSortOption>(() => {
    if (urlSortParam === 'price_asc' || urlSortParam === 'price_desc' || urlSortParam === 'newest') {
      return urlSortParam;
    }
    return 'popular';
  });
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(() =>
    Number.isFinite(urlPageParam) && urlPageParam >= 1 ? urlPageParam : 1
  );
  const [serverPageIds, setServerPageIds] = useState<string[] | null>(null);
  const [serverTotalCount, setServerTotalCount] = useState<number | null>(null);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [buyingStreakFreeze, setBuyingStreakFreeze] = useState<boolean>(false);

  const syncQueryParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('mega');
          for (const [k, v] of Object.entries(patch)) {
            if (!v || v === 'all' || (k === 'page' && v === '1') || (k === 'sort' && v === 'popular')) {
              next.delete(k);
            } else {
              next.set(k, v);
            }
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // 250ms debounce for Vietnamese diacritic-insensitive search + URL sync
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
      syncQueryParams({ q: searchQuery.trim() || null });
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchQuery, syncQueryParams]);

  // Build current catalog query descriptor for SWR fetch & <20ms page+1 prefetch
  const catalogQueryParams = useMemo(
    () => ({
      page: currentPage,
      limit: SHOP_PAGE_SIZE,
      section: activeSection,
      category: subChip,
      rarity: rarityFilter,
      status: ownershipFilter,
      currency: currencyFilter,
      q: debouncedSearchQuery.trim(),
      sort: sortBy,
    }),
    [
      currentPage,
      activeSection,
      subChip,
      rarityFilter,
      ownershipFilter,
      currencyFilter,
      debouncedSearchQuery,
      sortBy,
    ]
  );

  // SWR Server-Side Pagination fetch (`limit=24` per page) + background prefetch of `page + 1`!
  useEffect(() => {
    if (
      viewMode !== 'catalog' ||
      subChip === 'audio_studio' ||
      subChip === 'mystery' ||
      subChip === 'giftcode'
    ) {
      setServerPageIds(null);
      setServerTotalCount(null);
      return;
    }

    let alive = true;
    const applyCatalogResponse = (res: Awaited<ReturnType<typeof fetchShopCatalogV6>>) => {
      const sourceList =
        subChip === 'exam_room_all' || EXAM_CATEGORIES_SET.has(subChip)
          ? res.exam_items || res.items || []
          : res.items || [];

      const pageIds = sourceList.map((it) => it?.id).filter((id): id is string => Boolean(id));
      if (sourceList.length > 0) {
        setServerV6Items((prev) => {
          const map = new Map<string, ShopCatalogServerItem>();
          for (const existing of prev) map.set(existing.id, existing);
          for (const incoming of sourceList) {
            if (incoming?.id) map.set(incoming.id, incoming);
          }
          return Array.from(map.values());
        });

        const stockUpdates: Record<
          string,
          { stock_remaining?: number | null; stock_total?: number | null; sale_ends_at?: string | null }
        > = {};
        for (const it of sourceList) {
          if (it?.id && (typeof it.stock_remaining === 'number' || it.sale_ends_at)) {
            stockUpdates[it.id] = {
              stock_remaining: it.stock_remaining,
              stock_total: it.stock_total,
              sale_ends_at: it.sale_ends_at,
            };
          }
        }
        if (Object.keys(stockUpdates).length > 0) {
          setLiveStockMap((prev) => ({ ...prev, ...stockUpdates }));
        }
      }

      if (pageIds.length > 0) {
        setServerPageIds(pageIds);
        const totalSrv =
          typeof res.filtered_count === 'number'
            ? res.filtered_count
            : typeof res.total === 'number'
            ? res.total
            : pageIds.length;
        setServerTotalCount(totalSrv);
        if (currentPage * SHOP_PAGE_SIZE < totalSrv) {
          prefetchShopCatalogPage(catalogQueryParams);
        }
      } else {
        setServerPageIds(null);
        setServerTotalCount(null);
      }
    };

    // Instant <20ms hit from SWR cache if page was prefetched!
    const cachedHit = getCachedShopCatalogPage(catalogQueryParams);
    if (cachedHit) {
      applyCatalogResponse(cachedHit);
      setLoadingPage(false);
    } else {
      setLoadingPage(true);
    }

    void fetchShopCatalogV6(catalogQueryParams)
      .then((res) => {
        if (!alive || !res) return;
        applyCatalogResponse(res);
      })
      .catch(() => {
        if (alive && !cachedHit) {
          setServerPageIds(null);
          setServerTotalCount(null);
        }
      })
      .finally(() => {
        if (alive) setLoadingPage(false);
      });

    return () => {
      alive = false;
    };
  }, [viewMode, subChip, currentPage, catalogQueryParams]);

  // Warm off-main-thread Rust WASM search worker in background when searching
  useEffect(() => {
    const q = debouncedSearchQuery.trim();
    if (!q) return;
    void shopFilterIndicesWorker({
      mainTab: activeSection,
      subCat: subChip,
      rarity: rarityFilter,
      status: ownershipFilter,
      sort: sortBy,
      query: q,
    }).catch(() => {});
  }, [activeSection, subChip, rarityFilter, ownershipFilter, sortBy, debouncedSearchQuery]);

  // Horizontal Primary Tab Bar & Sticky Filter Bar Measure (P0.2 Fix: zero clipping & zero card overlap!)
  const primaryTabStripRef = useRef<HTMLDivElement | null>(null);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);
  const stickyFilterRef = useRef<HTMLElement | null>(null);

  const updatePrimaryTabArrows = useCallback(() => {
    const el = primaryTabStripRef.current;
    if (!el) return;
    setCanScrollTabsLeft(el.scrollLeft > 4);
    setCanScrollTabsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updatePrimaryTabArrows();
    const el = primaryTabStripRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updatePrimaryTabArrows);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updatePrimaryTabArrows]);

  useEffect(() => {
    const el = stickyFilterRef.current;
    if (!el || typeof document === 'undefined') return;
    const syncHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 40) {
        document.documentElement.style.setProperty('--shop-filter-height', `${h}px`);
      }
    };
    syncHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode, inventoryOnly, activeSection]);

  // Direct Upgrade Modal + Worker B's UpgradeCinemaModal + Batch Selection Mode
  const [directUpgradeTarget, setDirectUpgradeTarget] = useState<{
    id: string;
    name: string;
    category?: string;
    tier: number;
    colors?: [string, string, string];
  } | null>(null);
  const [cinemaState, setCinemaState] = useState<{
    open: boolean;
    itemName: string;
    fromTier: number;
    toTier: number;
    costMlc: number;
    costMld: number;
    colors?: [string, string, string];
  }>({ open: false, itemName: '', fromTier: 1, toTier: 2, costMlc: 0, costMld: 0 });
  const [batchMode, setBatchMode] = useState(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);

  const toggleBatchSelect = useCallback((id: string) => {
    setBatchSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  // Horizontal Sub-Chip Scroll Arrows (zero ugly native scrollbar!)
  const chipStripRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateChipArrows = useCallback(() => {
    const el = chipStripRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateChipArrows();
    const el = chipStripRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateChipArrows);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeSection, inventoryOnly, updateChipArrows]);

  const scrollChipsBy = (delta: number) => {
    chipStripRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  // Live previews for non-exam items
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);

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
    stopThemePreview();
  }, [setPreviewOverride, stopThemePreview]);

  useEffect(() => {
    return () => {
      setPreviewOverride(null);
      stopThemePreview();
    };
  }, [setPreviewOverride, stopThemePreview]);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.floor(nextPage));
      setCurrentPage(clamped);
      syncQueryParams({ page: String(clamped) });
      if (typeof window !== 'undefined' && window.scrollY > 220) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [syncQueryParams]
  );

  const handleSelectSection = (next: ShopV5SectionId) => {
    playSfx('tab_switch');
    setViewMode('catalog');
    setActiveSection(next);
    setSubChip('all');
    setCurrentPage(1);
    if (typeof window !== 'undefined' && window.scrollY > 240) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    syncQueryParams({ tab: next, page: '1' });
  };

  const handleSelectViewMode = (nextMode: ShopViewMode) => {
    playSfx('tab_switch');
    setViewMode(nextMode);
    setCurrentPage(1);
    const tabVal =
      nextMode === 'inventory'
        ? 'inventory'
        : nextMode === 'combos'
        ? 'combos'
        : nextMode === 'gacha'
        ? 'gacha'
        : nextMode === 'chests'
        ? 'chests'
        : nextMode === 'compendium'
        ? 'compendium'
        : nextMode === 'market'
        ? 'market'
        : nextMode === 'events'
        ? 'events'
        : activeSection;
    syncQueryParams({ tab: tabVal, page: '1' });
  };

  const handleToggleInventory = () => {
    handleSelectViewMode(viewMode === 'inventory' ? 'catalog' : 'inventory');
  };

  const handleSelectSubChip = (chipId: string) => {
    playSfx('tab_switch');
    setViewMode('catalog');
    setSubChip(chipId);
    setCurrentPage(1);
    if (typeof window !== 'undefined' && window.scrollY > 240) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    syncQueryParams({ tab: chipId === 'all' ? activeSection : chipId, page: '1' });
  };

  // Build curated v8 4-section unified storefront (ZERO AI-slop clones, ZERO repetitive no-op items!)
  const allUnifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const out: UnifiedEntry[] = [];
    const seenIds = new Set<string>();
    const seenBgNames = new Set<string>();

    // 0. Curated v8 High-Craft Collection + v9 Synchronous Avatars, Stickers & Pets (NEVER empty before WASM boots)
    for (const av of V9_AVATARS_CATALOG) {
      if (seenIds.has(av.id)) continue;
      seenIds.add(av.id);
      out.push({
        kind: 'server_v6',
        id: av.id,
        section: 'profile_prestige',
        category: 'avatars',
        name: av.name,
        description: sanitizeShopDescription(av.description, av.name, 'avatars'),
        rarity: av.rarity,
        price: av.price,
        priceMld: av.price_mld,
        style: inferStyleTagFromText(`${av.name} ${av.description}`),
        colors: av.colors,
        item: {
          id: av.id,
          name: av.name,
          description: sanitizeShopDescription(av.description, av.name, 'avatars'),
          category: 'avatars',
          rarity: av.rarity,
          price: av.price,
          price_mlc: av.price,
          price_mld: av.price_mld ?? 0,
          colors: av.colors,
          free: av.price === 0 && !av.price_mld,
        },
      });
    }

    for (const pet of V9_PETS_CATALOG) {
      if (seenIds.has(pet.id)) continue;
      seenIds.add(pet.id);
      const petMld = V9_PET_PRICE_MLD_MAP[pet.id] ?? 0;
      out.push({
        kind: 'v3',
        id: pet.id,
        section: 'profile_prestige',
        category: 'pets',
        name: pet.name,
        description: sanitizeShopDescription(pet.description, pet.name, 'pets'),
        rarity: pet.rarity,
        price: pet.price,
        priceMld: petMld > 0 ? petMld : undefined,
        style: inferStyleTagFromText(`${pet.name} ${pet.description}`),
        colors: [pet.config.primaryColor, pet.config.accentColor, pet.config.secondaryColor],
        item: pet,
      });
    }

    for (const sp of V9_STICKERS_CATALOG) {
      if (seenIds.has(sp.id)) continue;
      seenIds.add(sp.id);
      out.push({
        kind: 'v3',
        id: sp.id,
        section: 'profile_prestige',
        category: 'stickers',
        name: sp.name,
        description: sanitizeShopDescription(sp.description, sp.name, 'stickers'),
        rarity: sp.rarity,
        price: sp.price,
        style: inferStyleTagFromText(`${sp.name} ${sp.description}`),
        colors: [sp.config.themeColor || '#4F46E5', '#0EA5E9', '#F59E0B'],
        item: sp,
      });
    }

    for (const lim of V6_LIMITED_SHOWCASE) {
      if (!lim?.id || seenIds.has(lim.id)) continue;
      seenIds.add(lim.id);
      const liveOverride = liveStockMap[lim.id];
      out.push({
        kind: 'limited',
        id: lim.id,
        section: 'mld_vault',
        category: 'limited',
        name: lim.name,
        description: sanitizeShopDescription(lim.description, lim.name, 'limited'),
        rarity: lim.rarity,
        price: lim.price,
        priceMld: lim.price_mld,
        style: inferStyleTagFromText(`${lim.name} ${lim.description}`),
        colors: lim.colors,
        item: {
          ...lim,
          stock_remaining: liveOverride?.stock_remaining ?? lim.stock_remaining,
          stock_total: liveOverride?.stock_total ?? lim.stock_total,
          sale_ends_at: liveOverride?.sale_ends_at ?? lim.sale_ends_at,
        },
      });
    }

    for (const curated of CURATED_V8_ALL_ITEMS) {
      if (seenIds.has(curated.id)) continue;
      seenIds.add(curated.id);
      const colors: [string, string, string] =
        curated.category === 'chat_bubbles'
          ? [curated.bgGradient[0], curated.bgGradient[1], curated.borderColor]
          : curated.colors;
      out.push({
        kind: 'server_v6',
        id: curated.id,
        section: categoryToV5Section(curated.category),
        category: curated.category,
        name: curated.name,
        description: curated.description,
        rarity: curated.rarity,
        price: curated.price,
        priceMld: curated.priceMld,
        style: inferStyleTagFromText(`${curated.name} ${curated.description}`),
        colors,
        item: {
          id: curated.id,
          name: curated.name,
          description: curated.description,
          category: curated.category,
          rarity: curated.rarity,
          price: curated.price,
          price_mlc: curated.price,
          price_mld: curated.priceMld ?? 0,
          colors,
          free: curated.price === 0 && !curated.priceMld,
        },
      });
    }

    // 1. Exam Room items -> vip_fx_themes
    for (const ex of examItems) {
      if (seenIds.has(ex.id)) continue;
      seenIds.add(ex.id);
      const normCat = ex.category === 'timer_style' ? 'timer_skin' : ex.category;
      const c = ex.preview_colors || ['#0F172A', '#4F46E5', '#38BDF8'];
      out.push({
        kind: 'exam',
        id: ex.id,
        section: 'vip_fx_themes',
        category: normCat,
        name: ex.name,
        description: ex.description,
        rarity: normalizeRarity(ex.rarity),
        price: ex.price_mlc,
        style: inferStyleTagFromText(`${ex.name} ${ex.description}`),
        colors: [c[0] || '#0F172A', c[1] || '#4F46E5', c[2] || '#38BDF8'],
        item: ex,
      });
    }

    // 2. Canonical App Themes + Premium Shop Themes (34+ unique themes) -> vip_fx_themes
    for (const t of THEME_CATALOG) {
      if (seenIds.has(t.id)) continue;
      seenIds.add(t.id);
      out.push({
        kind: 'theme',
        id: t.id,
        section: 'vip_fx_themes',
        category: 'themes',
        name: t.label,
        description: t.description,
        rarity:
          t.coinPrice >= 500
            ? 'legendary'
            : t.coinPrice >= 350
            ? 'epic'
            : t.free
            ? 'common'
            : 'rare',
        price: t.coinPrice,
        style: inferStyleTagFromText(`${t.label} ${t.description}`),
        colors: [
          t.swatches[0] || '#0F172A',
          t.swatches[1] || '#4F46E5',
          t.swatches[2] || '#38BDF8',
        ],
        item: t,
      });
    }

    for (const st of SHOP_THEME_CATALOG) {
      if (seenIds.has(st.id)) continue;
      seenIds.add(st.id);
      out.push({
        kind: 'server_v6',
        id: st.id,
        section: 'vip_fx_themes',
        category: 'themes',
        name: st.label,
        description: st.description,
        rarity: st.rarity,
        price: st.priceMlc,
        priceMld: st.priceMld,
        style: inferStyleTagFromText(`${st.label} ${st.description}`),
        colors: st.swatches,
        item: {
          id: st.id,
          name: st.label,
          description: st.description,
          category: 'themes',
          rarity: st.rarity,
          price: st.priceMlc,
          price_mlc: st.priceMlc,
          price_mld: st.priceMld ?? 0,
          colors: st.swatches,
          free: st.priceMlc === 0 && !st.priceMld,
        },
      });
    }

    // 3. Curated BGM Focus Soundscapes -> audio_bgm
    for (const bgm of getFocusBgmCatalog()) {
      if (seenIds.has(bgm.id) || !isCuratedStorefrontItem(bgm.id, 'bgm_packs')) continue;
      seenIds.add(bgm.id);
      out.push({
        kind: 'bgm16',
        id: bgm.id,
        section: 'audio_bgm',
        category: 'bgm_packs',
        name: bgm.name,
        description: bgm.description,
        rarity: bgm.rarity,
        price: bgm.price,
        style: inferStyleTagFromText(`${bgm.name} ${bgm.description}`),
        colors: ['#0B1120', bgm.accentColor, '#38BDF8'],
        item: bgm,
      });
    }

    // 4. Curated Interactive SFX Packs -> audio_bgm
    for (const sfx of SFX_PACKS_CATALOG_8) {
      if (seenIds.has(sfx.id) || !isCuratedStorefrontItem(sfx.id, 'sound_packs')) continue;
      seenIds.add(sfx.id);
      out.push({
        kind: 'sfx8',
        id: sfx.id,
        section: 'audio_bgm',
        category: 'sound_packs',
        name: sfx.name,
        description: sfx.description,
        rarity: sfx.rarity,
        price: sfx.price,
        style: inferStyleTagFromText(`${sfx.name} ${sfx.description}`),
        colors: ['#0F172A', sfx.accentColor, '#A855F7'],
        item: sfx,
      });
    }

    // 4B. Curated v8 Expanded Visual Catalog (25 Backgrounds + 24 Animated Themes + 24 UI FX + 24 Cursor Trails + 24 Click FX + 24 Task FX)
    const v8CoreVisualLists = [
      ...V8_BACKGROUNDS_CATALOG,
      ...V8_UI_EFFECTS_CATALOG,
      ...V8_CURSOR_TRAILS_CATALOG,
      ...V8_CLICK_EFFECTS_CATALOG,
      ...V8_TASK_EFFECTS_CATALOG,
    ];
    for (const c of v8CoreVisualLists) {
      if (seenIds.has(c.id)) continue;
      if (c.category === 'backgrounds') {
        const nk = normalizeVnSearch(c.name);
        if (seenBgNames.has(nk)) continue;
        seenBgNames.add(nk);
      }
      seenIds.add(c.id);
      out.push({
        kind: 'core',
        id: c.id,
        section: categoryToV5Section(c.category),
        category: c.category,
        name: c.name,
        description: c.description,
        rarity: c.rarity,
        price: c.price,
        style: inferStyleTagFromText(`${c.name} ${c.description}`),
        colors: extractCoreColors(c),
        item: c,
      });
    }
    for (const v of V8_ANIMATED_THEMES_CATALOG) {
      if (seenIds.has(v.id)) continue;
      const nk = normalizeVnSearch(v.name);
      if (seenBgNames.has(nk)) continue;
      seenBgNames.add(nk);
      seenIds.add(v.id);
      const colArr = v.config.palette;
      out.push({
        kind: 'v3',
        id: v.id,
        section: categoryToV5Section(v.category),
        category: v.category,
        name: v.name,
        description: v.description,
        rarity: v.rarity,
        price: v.price,
        style: inferStyleTagFromText(`${v.name} ${v.description}`),
        colors: [
          String(colArr[0] || '#4F46E5'),
          String(colArr[1] || '#0EA5E9'),
          String(colArr[2] || '#EC4899'),
        ],
        item: v,
      });
    }

    // 5. Core catalog items (strictly curated — prunes legacy clones replaced by v8 curated collection)
    for (const cat of Object.keys(CATALOG_BY_CATEGORY) as ShopCategoryId[]) {
      for (const c of CATALOG_BY_CATEGORY[cat]) {
        if (seenIds.has(c.id)) continue;
        if (!isCuratedStorefrontItem(c.id, c.category)) continue;
        if (isLeakedKhongGianClone(c.name, c.category)) continue;
        if (c.category === 'backgrounds') {
          const nk = normalizeVnSearch(c.name);
          if (seenBgNames.has(nk)) continue;
          seenBgNames.add(nk);
        }
        seenIds.add(c.id);
        out.push({
          kind: 'core',
          id: c.id,
          section: categoryToV5Section(c.category),
          category: c.category,
          name: c.name,
          description: c.description,
          rarity: c.rarity,
          price: c.price,
          style: inferStyleTagFromText(`${c.name} ${c.description}`),
          colors: extractCoreColors(c),
          item: c,
        });
      }
    }

    // 6. V3 extension items (curated pets, stickers, animated themes — legacy banners/bubbles replaced by v8)
    for (const cat of Object.keys(V3_CATALOG_BY_CATEGORY) as V3ExtensionCategoryId[]) {
      for (const v of V3_CATALOG_BY_CATEGORY[cat]) {
        if (seenIds.has(v.id)) continue;
        if (!isCuratedStorefrontItem(v.id, v.category)) continue;
        if (isLeakedKhongGianClone(v.name, v.category)) continue;
        if (v.category === 'animated_themes') {
          const nk = normalizeVnSearch(v.name);
          if (seenBgNames.has(nk)) continue;
          seenBgNames.add(nk);
        }
        seenIds.add(v.id);
        const rawCfg = v.config as unknown as Record<string, unknown>;
        const colArr = Array.isArray(rawCfg.colors)
          ? rawCfg.colors
          : Array.isArray(rawCfg.palette)
          ? rawCfg.palette
          : ['#4F46E5', '#0EA5E9', '#EC4899'];
        out.push({
          kind: 'v3',
          id: v.id,
          section: categoryToV5Section(v.category),
          category: v.category,
          name: v.name,
          description: v.description,
          rarity: v.rarity,
          price: v.price,
          style: inferStyleTagFromText(`${v.name} ${v.description}`),
          colors: [
            String(colArr[0] || '#4F46E5'),
            String(colArr[1] || '#0EA5E9'),
            String(colArr[2] || '#EC4899'),
          ],
          item: v,
        });
      }
    }

    // 7. MLD Vault Utilities & Upgrade Stones -> mld_vault (only functional / non-duplicate items)
    for (const mv of MLD_VAULT_CATALOG) {
      if (seenIds.has(mv.id)) continue;
      if (mv.category === 'mld_exclusive' && !isCuratedStorefrontItem(mv.id, mv.category)) continue;
      seenIds.add(mv.id);
      out.push({
        kind: 'mld_vault',
        id: mv.id,
        section: 'mld_vault',
        category: mv.category,
        name: mv.name,
        description: mv.description,
        rarity: mv.rarity,
        price: mv.price_mlc,
        priceMld: mv.price_mld,
        style: inferStyleTagFromText(`${mv.name} ${mv.description}`),
        colors: mv.colors,
        item: mv,
      });
    }

    // 8. Neural Voice Packs (6 voices) -> audio_bgm
    for (const vp of V6_VOICE_PACKS) {
      if (seenIds.has(vp.id)) continue;
      seenIds.add(vp.id);
      out.push({
        kind: 'voice_pack',
        id: vp.id,
        section: 'audio_bgm',
        category: 'voice_packs',
        name: vp.name,
        description: vp.description,
        rarity: vp.rarity,
        price: vp.price,
        priceMld: vp.price_mld,
        style: inferStyleTagFromText(`${vp.name} ${vp.persona}`),
        colors: vp.colors,
        item: vp,
      });
    }

    // 9. Server-curated live Admin / Limited items (filtered & normalized safely via Zod safeNormalizeShopItem)
    for (const srv of serverV6Items) {
      const safe = safeNormalizeShopItem(srv);
      if (!safe || seenIds.has(safe.id)) continue;
      const normCat = normalizeCanonicalShopCategory(safe.category || 'backgrounds');
      if (!isCuratedStorefrontItem(safe.id, normCat)) continue;
      if (isLeakedKhongGianClone(safe.name, normCat)) continue;
      seenIds.add(safe.id);
      const cleanDesc = sanitizeShopDescription(safe.description, safe.name, normCat);
      const liveOverride = liveStockMap[safe.id];
      out.push({
        kind: 'server_v6',
        id: safe.id,
        section: categoryToV5Section(normCat),
        category: normCat,
        name: safe.name,
        description: cleanDesc,
        rarity: safe.rarity,
        price: safe.price,
        priceMld: safe.price_mld > 0 ? safe.price_mld : undefined,
        style: inferStyleTagFromText(`${safe.name} ${cleanDesc}`),
        colors: safe.colors,
        item: {
          ...srv,
          id: safe.id,
          name: safe.name,
          description: cleanDesc,
          category: normCat,
          rarity: safe.rarity,
          price: safe.price,
          price_mlc: safe.price,
          price_mld: safe.price_mld,
          colors: safe.colors,
          stock_remaining: liveOverride?.stock_remaining ?? srv.stock_remaining,
          stock_total: liveOverride?.stock_total ?? srv.stock_total,
          sale_ends_at: liveOverride?.sale_ends_at ?? srv.sale_ends_at,
        },
      });
    }

    return out;
  }, [examItems, serverV6Items, liveStockMap, catalogHydrationRev]);

  const checkExamOwned = useCallback(
    (item: ExamShopItem): boolean => {
      if (item.price_mlc <= 0 || item.owned) return true;
      const canon = canonicalizeItemId(item.id);
      const invEntry = wallet.inventory?.[canon];
      if (invEntry && invEntry.quantity >= 1) return true;
      if (invEntry && invEntry.quantity <= 0) return false;
      return (
        examOwnedIds.some((id) => canonicalizeItemId(id) === canon) ||
        isOwned(item.id)
      );
    },
    [examOwnedIds, wallet.inventory, isOwned]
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
      if (entry.kind === 'voice_pack') return entry.item.free || entry.price === 0 || isOwned(entry.id);
      if (entry.kind === 'mld_vault' || entry.kind === 'limited') return isOwned(entry.id);
      if (entry.kind === 'server_v6') {
        return Boolean(entry.item.free || entry.item.owned || (entry.price === 0 && !entry.priceMld)) || isOwned(entry.id);
      }
      return (entry.price === 0 && !entry.priceMld) || isOwned(entry.id);
    },
    [checkExamOwned, isThemeOwned, isOwned]
  );

  const checkEntryEquipped = useCallback(
    (entry: UnifiedEntry): boolean => {
      if (entry.kind === 'exam') return checkExamEquipped(entry.item);
      if (entry.kind === 'voice_pack') {
        const activeVoice = (audio as unknown as { voicePackId?: string } | null)?.voicePackId;
        return activeVoice === entry.id;
      }
      if (entry.kind === 'theme') {
        return !persistedCustomThemeId && persistedTheme === entry.item.id;
      }
      if (entry.category === 'themes') {
        const bare = entry.id.startsWith('theme:') ? entry.id.slice(6) : entry.id;
        const normalized = entry.id.startsWith('lim_') ? entry.id : `theme:${bare}`;
        return (
          persistedCustomThemeId === normalized ||
          persistedCustomThemeId === entry.id ||
          wallet.equipped.theme === normalized ||
          wallet.equipped.theme === entry.id ||
          wallet.equipped.theme === bare
        );
      }
      if (entry.kind === 'bgm16') return wallet.equipped.bgm_pack === entry.id;
      if (entry.kind === 'sfx8') return wallet.equipped.sound_pack === entry.id;
      if (entry.kind === 'core') return isEquipped(entry.item.category, entry.id);
      const effectiveCat =
        entry.kind === 'limited'
          ? entry.item.underlying_category
          : entry.kind === 'server_v6' && (entry.item.underlying_category || entry.item.equip_slot)
          ? normalizeCanonicalShopCategory(entry.item.underlying_category || entry.item.equip_slot)
          : entry.category;
      if (effectiveCat === 'banners') {
        return resolveCuratedItemId(wallet.equipped.banner, 'banners') === resolveCuratedItemId(entry.id, 'banners');
      }
      if (effectiveCat === 'chat_bubbles') {
        return resolveCuratedItemId(wallet.equipped.chat_bubble, 'chat_bubbles') === resolveCuratedItemId(entry.id, 'chat_bubbles');
      }
      if (effectiveCat === 'pets') return wallet.equipped.pet_id === entry.id;
      if (effectiveCat === 'bgm_packs') return wallet.equipped.bgm_pack === entry.id;
      if (effectiveCat === 'stickers') {
        return Array.isArray(wallet.equipped.stickers) && wallet.equipped.stickers.includes(entry.id);
      }
      if (effectiveCat === 'animated_themes') return wallet.equipped.animated_theme === entry.id;
      if (effectiveCat === 'backgrounds') return wallet.equipped.background === entry.id;
      if (effectiveCat === 'avatar_frames') {
        return resolveCuratedItemId(wallet.equipped.avatar_frame, 'avatar_frames') === resolveCuratedItemId(entry.id, 'avatar_frames');
      }
      if (effectiveCat === 'titles') {
        return resolveCuratedItemId(wallet.equipped.title, 'titles') === resolveCuratedItemId(entry.id, 'titles');
      }
      if (effectiveCat === 'badges') {
        return resolveCuratedItemId(wallet.equipped.badge, 'badges') === resolveCuratedItemId(entry.id, 'badges');
      }
      if (effectiveCat in CATEGORY_META) {
        const slot = CATEGORY_META[effectiveCat as ShopCategoryId].equipSlot;
        return wallet.equipped[slot] === entry.id;
      }
      return false;
    },
    [audio, checkExamEquipped, persistedCustomThemeId, persistedTheme, isEquipped, wallet.equipped]
  );

  // Strict 4-section filtering + 250ms debounced Vietnamese diacritic-insensitive search + currency + sort
  const filteredItems = useMemo<UnifiedEntry[]>(() => {
    if (
      viewMode === 'combos' ||
      viewMode === 'gacha' ||
      viewMode === 'chests' ||
      viewMode === 'compendium' ||
      viewMode === 'market' ||
      viewMode === 'events' ||
      (!inventoryOnly && (subChip === 'audio_studio' || subChip === 'mystery' || subChip === 'giftcode'))
    ) {
      return [];
    }
    const qNorm = normalizeVnSearch(debouncedSearchQuery);

    const matched = allUnifiedEntries.filter((entry) => {
      const owned = checkEntryOwned(entry);
      const equipped = checkEntryEquipped(entry);

      if (inventoryOnly) {
        if (!owned) return false;
      } else {
        // Strict 4-section isolation — ZERO cross-section leakage!
        if (entry.section !== activeSection) return false;
        if (subChip !== 'all') {
          if (subChip === 'exam_room_all') {
            if (!EXAM_CATEGORIES_SET.has(entry.category)) return false;
          } else if (entry.category !== subChip) {
            return false;
          }
        }
        if (ownershipFilter === 'owned' && !owned) return false;
        if (ownershipFilter === 'unowned' && owned) return false;
        if (ownershipFilter === 'equipped' && !equipped) return false;
      }

      if (rarityFilter !== 'all' && entry.rarity !== rarityFilter) return false;

      if (currencyFilter === 'free') {
        if (entry.price > 0 || (entry.priceMld && entry.priceMld > 0)) return false;
      } else if (currencyFilter === 'mld') {
        if (!entry.priceMld || entry.priceMld <= 0) return false;
      } else if (currencyFilter === 'mlc') {
        if (entry.price <= 0 || (entry.priceMld && entry.priceMld > 0)) return false;
      }

      if (qNorm) {
        const hay = normalizeVnSearch(`${entry.name} ${entry.description} ${entry.category}`);
        if (!hay.includes(qNorm)) return false;
      }

      return true;
    });

    matched.sort((a, b) => {
      const aPrice = a.price + (a.priceMld || 0) * 120;
      const bPrice = b.price + (b.priceMld || 0) * 120;
      if (sortBy === 'price_asc') return aPrice - bPrice;
      if (sortBy === 'price_desc') return bPrice - aPrice;
      if (sortBy === 'newest') return (RARITY_ORDER[b.rarity] ?? 0) - (RARITY_ORDER[a.rarity] ?? 0);
      if (inventoryOnly) {
        const ae = checkEntryEquipped(a) ? 1 : 0;
        const be = checkEntryEquipped(b) ? 1 : 0;
        if (ae !== be) return be - ae;
      }
      return 0;
    });

    return matched;
  }, [
    allUnifiedEntries,
    viewMode,
    inventoryOnly,
    activeSection,
    subChip,
    rarityFilter,
    ownershipFilter,
    currencyFilter,
    sortBy,
    debouncedSearchQuery,
    checkEntryOwned,
    checkEntryEquipped,
  ]);

  const totalMatchingCount = filteredItems.length;

  // Anti-Orphan Tail Coalescing (24 items/page; folds 1–2 orphan tail items into preceding page)
  const paginationMeta = useMemo(
    () => computeAntiOrphanPagination(totalMatchingCount, SHOP_PAGE_SIZE, currentPage),
    [totalMatchingCount, currentPage]
  );
  const totalPages = paginationMeta.totalPages;
  const safeCurrentPage = paginationMeta.currentPage;

  const visiblePaginatedItems = useMemo<UnifiedEntry[]>(() => {
    return filteredItems.slice(paginationMeta.sliceStart, paginationMeta.sliceEnd);
  }, [filteredItems, paginationMeta.sliceStart, paginationMeta.sliceEnd]);

  const handleBuyStreakFreezeMlc = useCallback(async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua Khiên Bảo Vệ Streak.');
      return;
    }
    if (wallet.balance < 180) {
      toast.warning(
        `Bạn cần thêm ${formatNumber(180 - wallet.balance)} MLC để mua Khiên Bảo Vệ Streak.`
      );
      return;
    }
    setBuyingStreakFreeze(true);
    try {
      await api.post('/api/economy/utility', {
        utility_id: 'streak_freeze',
        idempotency_key: `streak_freeze_${Date.now()}`,
      });
      playSfx('purchase_mlc');
      await refreshWallet();
      toast.success('Đã mua 1 Khiên Bảo Vệ Streak (tự động giữ chuỗi học khi bận)!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể mua Khiên Bảo Vệ Streak lúc này.');
    } finally {
      setBuyingStreakFreeze(false);
    }
  }, [isAuthenticated, wallet.balance, refreshWallet, toast]);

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
        playSfx('purchase_mlc');
        void syncNow();
        toast.success(`Đã mở khóa "${item.name}"!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa thể mua vật phẩm lúc này.');
      } finally {
        setBusyExamItemId(null);
      }
    },
    [isAuthenticated, examOwnedIds, examEquipped, updateExamEquipped, syncNow, toast]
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
        playSfx('click');
        toast.success(`Đã trang bị "${item.name}" cho phòng thi của bạn!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không thể trang bị vật phẩm lúc này.');
      } finally {
        setBusyExamItemId(null);
      }
    },
    [isAuthenticated, updateExamEquipped, toast]
  );

  // Buy / Equip Handlers for MLD Vault items
  const handleBuyMldVaultItem = useCallback(
    async (item: MldVaultItemSpec) => {
      if (!isAuthenticated) {
        toast.info('Vui lòng đăng nhập để đổi vật phẩm Kho Báu Kim Cương (MLD).');
        return;
      }
      const userMld = wallet.mld_balance ?? wallet.mlg_balance ?? 0;
      if (item.price_mld > userMld) {
        toast.error(
          `Cần ${item.price_mld} MLD (hiện có ${userMld} MLD). Bấm vào biểu tượng 💎 trên thanh đầu trang để xem cách kiếm MLD!`
        );
        return;
      }
      if (item.price_mlc > wallet.balance) {
        toast.error(`Cần ${formatNumber(item.price_mlc)} MLC để đổi "${item.name}".`);
        return;
      }
      setBuyingVaultId(item.id);
      try {
        const res = await api.post<import('@/lib/apiV6Shop').AtomicEconomyMutationResponse>(
          '/api/shop/purchase',
          {
            idempotency_key: `mld_${item.id}_${Date.now()}`,
            item_id: item.id,
          }
        );
        applyWalletReconciliation({
          ...res,
          inventoryDelta: Array.from(new Set([item.id, ...(res?.inventoryDelta || [])])),
        });
        playSfx('purchase_mld');
        dispatchTaskEffect();
        toast.success(`Đã mở khóa "${item.name}" từ Kho Báu Kim Cương!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa thể đổi vật phẩm MLD lúc này.');
      } finally {
        setBuyingVaultId(null);
      }
    },
    [
      isAuthenticated,
      wallet.mld_balance,
      wallet.mlg_balance,
      wallet.balance,
      applyWalletReconciliation,
      toast,
    ]
  );

  // Neural Voice Pack Preview via AudioContext
  const handlePreviewVoice = useCallback(
    (vp: VoicePackCatalogItem) => {
      setPlayingVoiceId(vp.id);
      const audioExt = audio as unknown as {
        previewVoice?: (voiceId: string) => Promise<void> | void;
        speakVoice?: (text: string, opts?: string | Record<string, unknown>) => boolean;
      } | null;

      if (audioExt?.previewVoice) {
        void Promise.resolve(audioExt.previewVoice(vp.id)).finally(() => {
          window.setTimeout(() => setPlayingVoiceId((cur) => (cur === vp.id ? null : cur)), 2800);
        });
      } else if (audioExt?.speakVoice) {
        audioExt.speakVoice(vp.sampleLine, vp.languageLabel === 'Tiếng Anh' ? 'en-US' : 'vi-VN');
        window.setTimeout(() => setPlayingVoiceId((cur) => (cur === vp.id ? null : cur)), 2800);
      } else {
        previewSoundPack('sfx_crystal_chime', 0.65);
        window.setTimeout(() => setPlayingVoiceId((cur) => (cur === vp.id ? null : cur)), 1200);
      }
    },
    [audio]
  );

  // Equip Handler for Unified Entries
  const handleEquipEntry = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        void handleEquipExamItem(entry.item);
        return;
      }
      if (entry.kind === 'voice_pack') {
        const audioExt = audio as unknown as { setVoicePackId?: (id: string) => void } | null;
        audioExt?.setVoicePackId?.(entry.id);
        playSfx('click');
        toast.success(`Đã chọn "${entry.name}" làm giọng đọc mặc định!`);
        return;
      }
      const effectiveCat =
        entry.kind === 'limited'
          ? entry.item.underlying_category
          : entry.kind === 'server_v6' && (entry.item.underlying_category || entry.item.equip_slot)
          ? normalizeCanonicalShopCategory(entry.item.underlying_category || entry.item.equip_slot)
          : entry.category;

      let ok = false;
      if (entry.kind === 'theme') {
        stopThemePreview();
        ok = equipItem('themes', entry.item.id);
      } else if (effectiveCat === 'themes') {
        stopThemePreview();
        ok = equipItem('themes', entry.id);
      } else if (entry.kind === 'bgm16') {
        ok = equipV3Slot('bgm_pack', entry.id);
        if (ok) audio?.playBgm(entry.id);
      } else if (entry.kind === 'sfx8') {
        ok = equipItem('sound_packs', entry.id);
        if (ok) previewSoundPack(entry.id, 0.75);
      } else if (entry.kind === 'core') {
        ok = equipItem(entry.item.category, entry.id);
      } else if (effectiveCat === 'banners') {
        ok = equipV3Slot('banner', entry.id);
      } else if (effectiveCat === 'chat_bubbles') {
        ok = equipV3Slot('chat_bubble', entry.id);
      } else if (effectiveCat === 'pets') {
        ok = equipV3Slot('pet_id', entry.id);
      } else if (effectiveCat === 'bgm_packs') {
        ok = equipV3Slot('bgm_pack', entry.id);
        if (ok) audio?.playBgm(entry.id);
      } else if (effectiveCat === 'stickers') {
        const cur = Array.isArray(wallet.equipped.stickers) ? wallet.equipped.stickers : [];
        const next = cur.includes(entry.id)
          ? cur.filter((x) => x !== entry.id)
          : [...cur, entry.id];
        ok = setEquippedStickers(next);
      } else if (effectiveCat === 'animated_themes') {
        ok = equipV3Slot('animated_theme', entry.id);
      } else if (effectiveCat in CATEGORY_META) {
        ok = equipItem(effectiveCat as ShopCategoryId, entry.id);
      }
      if (ok) {
        if (previewItemId === entry.id) clearAllPreviews();
        playSfx('click');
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

  // Buy Handler for Unified Entries (Optimistic + Immediate Server Persistence!)
  const handleBuyEntry = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        void handleBuyExamItem(entry.item);
        return;
      }
      if (entry.kind === 'mld_vault') {
        void handleBuyMldVaultItem(entry.item);
        return;
      }
      if (entry.kind === 'theme') {
        const res = purchaseTheme(entry.item.id, entry.price);
        if (res.purchased) {
          playSfx('purchase_mlc');
          handleEquipEntry(entry);
        }
        return;
      }
      if (entry.category === 'themes') {
        const res = purchaseTheme(entry.id, entry.price);
        if (res.purchased) {
          playSfx('purchase_mlc');
          handleEquipEntry(entry);
        }
        return;
      }
      const res = purchaseItem(entry.id, entry.category, entry.price, {
        priceMld: entry.priceMld,
      });
      if (res.purchased) {
        if (entry.kind === 'limited') {
          setLiveStockMap((prev) => {
            const cur = prev[entry.id]?.stock_remaining ?? entry.item.stock_remaining;
            return {
              ...prev,
              [entry.id]: {
                ...prev[entry.id],
                stock_remaining: Math.max(0, cur - 1),
                stock_total: entry.item.stock_total,
                sale_ends_at: entry.item.sale_ends_at,
              },
            };
          });
        }
        playSfx(entry.priceMld && entry.priceMld > 0 ? 'purchase_mld' : 'purchase_mlc');
        toast.success(`Đã mở khóa "${entry.name}"!`, {
          action: { label: 'Trang bị ngay', onClick: () => handleEquipEntry(entry) },
        });
      }
    },
    [
      handleBuyExamItem,
      handleBuyMldVaultItem,
      purchaseTheme,
      purchaseItem,
      handleEquipEntry,
      toast,
    ]
  );

  // Live Preview Trigger
  const handleOpenLivePreview = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        setLivePreviewExamItem(entry.item);
        return;
      }
      const owned = checkEntryOwned(entry);
      const equipped = checkEntryEquipped(entry);
      const currentTier = wallet.cosmetic_tiers?.[entry.id] ?? 1;
      const effectiveCat =
        entry.kind === 'limited'
          ? entry.item.underlying_category
          : entry.kind === 'server_v6' && (entry.item.underlying_category || entry.item.equip_slot)
          ? normalizeCanonicalShopCategory(entry.item.underlying_category || entry.item.equip_slot)
          : entry.category;
      const supportsTierUpgrade =
        effectiveCat === 'avatar_frames' ||
        effectiveCat === 'ui_effects' ||
        effectiveCat === 'backgrounds' ||
        effectiveCat === 'animated_themes' ||
        effectiveCat === 'banners' ||
        effectiveCat === 'titles' ||
        entry.rarity === 'supreme' ||
        entry.rarity === 'limited';

      setLivePreviewSpec({
        entry,
        spec: {
          id: entry.id,
          name: entry.name,
          description: entry.description,
          category: effectiveCat,
          rarity: entry.rarity,
          priceMlc: entry.price,
          priceMld: entry.priceMld,
          colors: entry.colors,
          owned,
          equipped,
          currentTier,
          supportsTierUpgrade,
          isBgm: effectiveCat === 'bgm_packs',
          isSfx: effectiveCat === 'sound_packs',
        },
      });
    },
    [checkEntryOwned, checkEntryEquipped, wallet.cosmetic_tiers]
  );

  // Phase 4: Open Direct 7-Tier Upgrade Modal (1->7) with live Before/After preview
  const handleUpgradeCosmetic = useCallback(
    async (
      itemId: string,
      itemName: string,
      colors?: [string, string, string],
      category?: string
    ) => {
      if (upgradingItemId) return;
      const cleanId = itemId.trim();
      const curTier = getItemTier(cleanId);
      if (curTier >= 7) {
        toast.info(`"${itemName}" đã đạt bậc tối đa Bậc 7 · Siêu Việt (SSS)!`);
        return;
      }
      setDirectUpgradeTarget({ id: cleanId, name: itemName, category, tier: curTier, colors });
    },
    [upgradingItemId, getItemTier, toast]
  );

  // Batch Buy & Batch Upgrade computed summary (WASM-accelerated cost calculator)
  const batchEntries = useMemo(
    () => allUnifiedEntries.filter((e) => batchSelectedIds.includes(e.id)),
    [allUnifiedEntries, batchSelectedIds]
  );
  const batchUnowned = useMemo(
    () => batchEntries.filter((e) => !checkEntryOwned(e)),
    [batchEntries, checkEntryOwned]
  );
  const batchOwnedUpgradeable = useMemo(
    () => batchEntries.filter((e) => checkEntryOwned(e) && getItemTier(e.id) < 7),
    [batchEntries, checkEntryOwned, getItemTier]
  );
  const batchCostSummary = useMemo(() => {
    const buys = batchUnowned.map((e) => ({
      item_id: e.id,
      quantity: 1,
      unit_mlc: e.price,
      unit_mld: e.priceMld ?? 0,
    }));
    const upgrades = batchOwnedUpgradeable.map((e) => {
      const cur = getItemTier(e.id);
      return { item_id: e.id, from_tier: cur, to_tier: Math.min(7, cur + 1) };
    });
    return shopBatchCostWasm({
      buys,
      upgrades,
      balance_mlc: wallet.balance ?? 0,
      balance_mld: wallet.mld_balance ?? wallet.mlg_balance ?? 0,
    });
  }, [batchUnowned, batchOwnedUpgradeable, getItemTier, wallet.balance, wallet.mld_balance, wallet.mlg_balance]);

  const handleExecuteBatchBuy = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua hàng loạt.');
      return;
    }
    if (batchUnowned.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      const res = await batchBuyShopV7(batchUnowned.map((e) => ({ item_id: e.id, quantity: 1 })));
      applyWalletReconciliation({
        ...res,
        inventoryDelta: [...(res.inventoryDelta || []), ...batchUnowned.map((e) => e.id)],
      });
      playSfx('purchase_mlc');
      dispatchTaskEffect();
      toast.success(`Đã mua thành công ${batchUnowned.length} vật phẩm trong giỏ hàng loạt!`);
      setBatchSelectedIds([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể hoàn tất mua hàng loạt.');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleExecuteBatchUpgrade = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để nâng cấp hàng loạt.');
      return;
    }
    if (batchOwnedUpgradeable.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      const res = await batchUpgradeShopV7(batchOwnedUpgradeable.map((e) => e.id));
      applyWalletReconciliation(res);
      playSfx('upgrade_t4');
      dispatchTaskEffect();
      toast.success(`Đã nâng cấp hàng loạt ${batchOwnedUpgradeable.length} vật phẩm lên bậc kế tiếp!`);
      setBatchSelectedIds([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chưa thể nâng cấp hàng loạt.');
    } finally {
      setBatchBusy(false);
    }
  };

  const activeFilterCount =
    (rarityFilter !== 'all' ? 1 : 0) +
    (ownershipFilter !== 'all' ? 1 : 0) +
    (currencyFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'popular' ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery('');
    setRarityFilter('all');
    setOwnershipFilter('all');
    setCurrencyFilter('all');
    setSortBy('popular');
    setCurrentPage(1);
    syncQueryParams({
      q: null,
      rarity: null,
      status: null,
      currency: null,
      sort: null,
      page: '1',
    });
  };

  const ownedTotalCount = useMemo(
    () => allUnifiedEntries.filter((e) => checkEntryOwned(e)).length,
    [allUnifiedEntries, checkEntryOwned]
  );

  const heroDisplayName = user?.full_name || user?.username || 'Bạn';

  const renderUnifiedCard = (entry: UnifiedEntry) => {
    const owned = checkEntryOwned(entry);
    const equipped = checkEntryEquipped(entry);
    const cosmeticTier = getItemTier(entry.id);
    const quantity = getItemQuantity(entry.id);
    const isBatchSelected = batchSelectedIds.includes(entry.id);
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

    if (entry.kind === 'voice_pack') {
      const vp = entry.item;
      const rarityMeta = getRarityMeta(vp.rarity);
      return (
        <article
          key={vp.id}
          onMouseEnter={() => playSfx('hover')}
          className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${
            equipped ? 'ring-2 ring-status-success/80' : 'hover:border-line-strong'
          }`}
          style={{ borderColor: rarityMeta.borderColor }}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
              >
                {rarityMeta.label}
              </span>
              <span className="rounded-full border border-line bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                {vp.languageLabel}
              </span>
            </div>

            <CategoryPreviewRenderer
              itemId={vp.id}
              name={vp.name}
              category="voice_packs"
              rarity={vp.rarity}
              colors={vp.colors}
              active={!effectiveReducedMotion}
              reduceMotion={effectiveReducedMotion}
              graphicsTier={graphicsTier}
              voicePersona={vp.persona}
              voiceLanguage={vp.languageLabel}
              isPlayingAudio={playingVoiceId === vp.id}
              onPlayVoiceSample={() => handlePreviewVoice(vp)}
            />

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={vp.name}>
                {vp.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {vp.description}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePreviewVoice(vp)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Mic className="h-3.5 w-3.5 text-cyan-500" />
              <span>Nghe thử giọng</span>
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
                Chọn giọng
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleBuyEntry(entry)}
                className="btn-accent min-h-[38px] flex-1 text-xs font-semibold"
              >
                {vp.price_mld ? <Gem className="h-3.5 w-3.5" /> : <Coins className="h-3.5 w-3.5" />}
                <span className="truncate tabular-nums">
                  {formatPriceLabel(vp.price, vp.price_mld)}
                </span>
              </button>
            )}
          </div>
        </article>
      );
    }

    if (entry.kind === 'limited' || entry.kind === 'server_v6') {
      const rarityMeta = getRarityMeta(entry.rarity);
      const isLim = entry.kind === 'limited';
      const stockRemaining = isLim ? entry.item.stock_remaining : entry.item.stock_remaining;
      const stockTotal = isLim ? entry.item.stock_total : entry.item.stock_total;
      const saleEndsAt = isLim ? entry.item.sale_ends_at : entry.item.sale_ends_at;
      const underlyingCat = isLim
        ? entry.item.underlying_category
        : entry.item.underlying_category || entry.item.equip_slot;
      const vfxPreset = isLim ? entry.item.vfx_preset : entry.item.vfx_preset;
      const isSoldOut = typeof stockRemaining === 'number' && stockRemaining <= 0;
      const upgradeCost =
        owned && cosmeticTier < 7 ? computeUpgradeTierCost(cosmeticTier, entry.rarity) : null;
      const tierSpec = resolveTierVisualSpec(entry.id, cosmeticTier);
      const rarityBadgeCls =
        entry.rarity === 'supreme'
          ? 'ml-rarity-badge-sss'
          : entry.rarity === 'limited'
          ? 'ml-rarity-badge-limited'
          : '';

      return (
        <article
          key={entry.id}
          onMouseEnter={() => playSfx('hover')}
          className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${
            cosmeticTier >= 2
              ? getTierCardClasses(tierSpec.tier)
              : entry.rarity === 'supreme'
              ? 'ml-rarity-card-supreme'
              : entry.rarity === 'limited'
              ? 'ml-rarity-card-limited'
              : ''
          } ${equipped ? 'ring-2 ring-status-success/80' : 'hover:border-line-strong'}`}
          style={{ borderColor: rarityMeta.borderColor }}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${rarityBadgeCls}`}
                style={
                  rarityBadgeCls
                    ? undefined
                    : { backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }
                }
              >
                {rarityMeta.label}
              </span>
              {owned && cosmeticTier >= 2 ? (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${getTierBadgeClasses(tierSpec.tier)}`}>
                  {tierSpec.badgeText}
                </span>
              ) : null}
            </div>

            <CategoryPreviewRenderer
              itemId={entry.id}
              name={entry.name}
              category={entry.category}
              underlyingCategory={underlyingCat}
              rarity={entry.rarity}
              colors={entry.colors}
              vfxPreset={vfxPreset}
              tier={cosmeticTier}
              active={!effectiveReducedMotion}
              reduceMotion={effectiveReducedMotion}
              graphicsTier={graphicsTier}
              currentUserAvatarId={wallet.equipped.avatar}
              currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
              currentUserDisplayName={heroDisplayName}
              stockRemaining={stockRemaining}
              stockTotal={stockTotal}
              saleEndsAt={saleEndsAt}
            />

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={entry.name}>
                {entry.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {entry.description}
              </p>
            </div>

            {/* Live Limited Stock Progress Bar & Countdown */}
            {(typeof stockRemaining === 'number' || saleEndsAt) && (() => {
              const safeTotal =
                typeof stockTotal === 'number' && stockTotal > 0
                  ? stockTotal
                  : typeof stockRemaining === 'number'
                  ? Math.max(stockRemaining, 1)
                  : 0;
              const stockPct =
                safeTotal > 0 && typeof stockRemaining === 'number'
                  ? Math.max(0, Math.min(100, Math.round((stockRemaining / safeTotal) * 100)))
                  : null;
              const countdownText = formatRemainingCountdown(saleEndsAt, countdownNowMs);
              const barColor =
                stockPct !== null && stockPct <= 20
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                  : stockPct !== null && stockPct <= 50
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                  : 'bg-gradient-to-r from-emerald-500 to-cyan-400';

              return (
                <div className="space-y-1.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-2 text-[10.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-1 font-mono tabular-nums">
                    {typeof stockRemaining === 'number' && safeTotal > 0 && (
                      <span className="font-bold text-ink">
                        Còn{' '}
                        <strong className={stockRemaining <= 5 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}>
                          {formatNumber(stockRemaining)}
                        </strong>
                        /{formatNumber(safeTotal)} bản
                      </span>
                    )}
                    {countdownText && (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                        <Clock className="h-3 w-3 shrink-0" />
                        {countdownText}
                      </span>
                    )}
                  </div>
                  {stockPct !== null && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.max(4, stockPct)}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="relative z-10 mt-3 space-y-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenLivePreview(entry)}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
              >
                <Eye className="h-3.5 w-3.5 shrink-0 text-accent-600" />
                <span>Xem thử</span>
              </button>
              {equipped ? (
                <span className="inline-flex min-h-[38px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2 text-xs font-bold text-status-success">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Đang dùng</span>
                </span>
              ) : owned ? (
                <button
                  type="button"
                  onClick={() => handleEquipEntry(entry)}
                  className="btn-secondary min-h-[38px] min-w-0 flex-1 px-2 text-xs font-semibold"
                >
                  <span className="truncate">Trang bị</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSoldOut}
                  title={formatPriceLabel(entry.price, entry.priceMld)}
                  onClick={() => handleBuyEntry(entry)}
                  className="btn-accent min-h-[38px] min-w-0 flex-1 overflow-hidden px-2 text-[11px] font-bold disabled:opacity-50"
                >
                  {isSoldOut ? (
                    <span className="truncate">Đã hết bản</span>
                  ) : (
                    <>
                      {Number(entry.priceMld) > 0 ? (
                        <Gem className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Coins className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate tabular-nums">
                        {formatPriceLabel(entry.price, entry.priceMld)}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
            {upgradeCost && (
              <TwoTierUpgradeButton
                upgradeCost={upgradeCost}
                upgrading={upgradingItemId === entry.id}
                onClick={() =>
                  void handleUpgradeCosmetic(entry.id, entry.name, entry.colors, entry.category)
                }
              />
            )}
          </div>
        </article>
      );
    }

    if (entry.kind === 'bgm16') {
      const b = entry.item;
      const rarityMeta = getRarityMeta(b.rarity);
      const playingThis =
        audio?.sourceMode === 'bgm' && audio.activeBgmPackId === b.id && audio.isPlaying;
      return (
        <article
          key={b.id}
          onMouseEnter={() => playSfx('hover')}
          className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${
            playingThis
              ? 'ring-2 ring-accent-500 shadow-md'
              : equipped
              ? 'ring-2 ring-status-success/80'
              : 'hover:border-line-strong'
          }`}
          style={{ borderColor: rarityMeta.borderColor }}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
              >
                {rarityMeta.label}
              </span>
              <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                {b.moodLabel}
              </span>
            </div>

            <CategoryPreviewRenderer
              itemId={b.id}
              name={b.name}
              category="bgm_packs"
              rarity={b.rarity}
              colors={['#0B1120', b.accentColor, '#38BDF8']}
              bpm={b.bpm}
              moodLabel={b.moodLabel}
              active={!effectiveReducedMotion}
              reduceMotion={effectiveReducedMotion}
              graphicsTier={graphicsTier}
              isPlayingAudio={playingThis}
              onPlayAudioSample={() => audio?.playBgm(b.id)}
            />

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={b.name}>
                {b.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {b.description}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenLivePreview(entry)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Play className="h-3.5 w-3.5 text-accent-600" />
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
                <span className="tabular-nums">{formatNumber(b.price)} MLC</span>
              </button>
            )}
          </div>
        </article>
      );
    }

    if (entry.kind === 'sfx8') {
      const s = entry.item;
      const rarityMeta = getRarityMeta(s.rarity);
      return (
        <article
          key={s.id}
          onMouseEnter={() => playSfx('hover')}
          className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${
            equipped ? 'ring-2 ring-status-success/80' : 'hover:border-line-strong'
          }`}
          style={{ borderColor: rarityMeta.borderColor }}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
              >
                {rarityMeta.label}
              </span>
              <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                Âm thanh mượt
              </span>
            </div>

            <CategoryPreviewRenderer
              itemId={s.id}
              name={s.name}
              category="sound_packs"
              rarity={s.rarity}
              colors={['#0F172A', s.accentColor, '#A855F7']}
              active={!effectiveReducedMotion}
              reduceMotion={effectiveReducedMotion}
              graphicsTier={graphicsTier}
              onPlayAudioSample={() => previewSoundPack(s.id, 0.8)}
            />

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={s.name}>
                {s.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {s.description}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenLivePreview(entry)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Volume2 className="h-3.5 w-3.5 text-accent-600" />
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
                <span className="tabular-nums">{formatNumber(s.price)} MLC</span>
              </button>
            )}
          </div>
        </article>
      );
    }

    if (entry.kind === 'mld_vault') {
      const mv = entry.item;
      const rarityMeta = getRarityMeta(mv.rarity);
      const busy = buyingVaultId === mv.id;
      return (
        <article
          key={mv.id}
          onMouseEnter={() => playSfx('hover')}
          className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-all ${
            mv.rarity === 'mythic' ? 'ml-tier-card-4' : 'ml-tier-card-3'
          }`}
          style={{ borderColor: rarityMeta.borderColor }}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: rarityMeta.bgTint, color: rarityMeta.color }}
              >
                {rarityMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-cyan-300">
                <Gem className="h-3 w-3" />
                {mv.badgeLabel}
              </span>
            </div>

            <CategoryPreviewRenderer
              itemId={mv.id}
              name={mv.name}
              category={mv.category}
              rarity={mv.rarity}
              colors={mv.colors}
              tier={mv.rarity === 'mythic' ? 4 : 3}
              active={!effectiveReducedMotion}
              reduceMotion={effectiveReducedMotion}
              graphicsTier={graphicsTier}
              currentUserAvatarId={wallet.equipped.avatar}
              currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
              currentUserDisplayName={heroDisplayName}
              badgeLabel={mv.badgeLabel}
            />

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={mv.name}>
                {mv.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {mv.description}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenLivePreview(entry)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-line bg-surface-muted/70 px-2.5 text-[11px] font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink"
            >
              <Eye className="h-3.5 w-3.5 text-sky-500" />
              <span>Xem thử</span>
            </button>

            {owned && !mv.utilityId ? (
              <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-status-success/35 bg-status-success/10 px-2.5 text-xs font-bold text-status-success">
                <Check className="h-3.5 w-3.5" />
                Đã sở hữu
              </span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBuyMldVaultItem(mv)}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-fuchsia-500 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <Gem className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate tabular-nums">
                      {formatPriceLabel(mv.price_mlc, mv.price_mld)}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </article>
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
          graphicsTier={graphicsTier}
          cosmeticTier={cosmeticTier}
          upgradingTier={upgradingItemId === entry.id}
          heroAvatarId={wallet.equipped.avatar}
          heroCustomAvatarUrl={wallet.equipped.custom_avatar_url}
          heroDisplayName={heroDisplayName}
          onBuy={() => handleBuyEntry(entry)}
          onEquip={() => handleEquipEntry(entry)}
          onPreview={() => handleOpenLivePreview(entry)}
          onUpgradeTier={() => void handleUpgradeCosmetic(entry.id, entry.name, entry.colors, entry.category)}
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
          graphicsTier={graphicsTier}
          cosmeticTier={cosmeticTier}
          quantity={quantity}
          upgradingTier={upgradingItemId === entry.id}
          batchMode={batchMode}
          batchSelected={isBatchSelected}
          onToggleBatchSelect={() => toggleBatchSelect(entry.id)}
          currentUserAvatarId={wallet.equipped.avatar}
          currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
          currentUserDisplayName={heroDisplayName}
          isPlayingBgm={
            entry.category === 'bgm_packs' &&
            audio?.sourceMode === 'bgm' &&
            audio.activeBgmPackId === entry.id &&
            audio.isPlaying
          }
          onBuy={() => handleBuyEntry(entry)}
          onEquip={() => handleEquipEntry(entry)}
          onPreview={() => handleOpenLivePreview(entry)}
          onUpgradeTier={() => void handleUpgradeCosmetic(entry.id, entry.name, entry.colors, entry.category)}
        />
      );
    }

    if (entry.kind === 'theme') {
      const t = entry.item;
      return (
        <article
          key={t.id}
          onMouseEnter={() => playSfx('hover')}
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
            <div className="relative">
              <CategoryPreviewRenderer
                itemId={t.id}
                name={t.label}
                category="themes"
                rarity={entry.rarity}
                colors={entry.colors}
                active={!effectiveReducedMotion}
                reduceMotion={effectiveReducedMotion}
                graphicsTier={graphicsTier}
                badgeLabel={t.isDark ? 'Chủ đề tối' : 'Chủ đề sáng'}
              />
              {!owned && (
                <span className="pointer-events-none absolute right-2 top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white">
                  <Lock className="h-3 w-3" />
                </span>
              )}
            </div>
            <div>
              <h3 className="truncate text-sm font-bold text-ink">{t.label}</h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{t.description}</p>
            </div>
          </div>
          <div className="relative z-10 mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenLivePreview(entry)}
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
                <span className="tabular-nums">{formatNumber(t.coinPrice)} MLC</span>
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
        graphicsTier={graphicsTier}
        allowHeavyPreview={hoveredId === entry.id || previewItemId === entry.id}
        cosmeticTier={cosmeticTier}
        quantity={quantity}
        upgradingTier={upgradingItemId === entry.id}
        batchMode={batchMode}
        batchSelected={isBatchSelected}
        onToggleBatchSelect={() => toggleBatchSelect(entry.id)}
        currentUserAvatarId={wallet.equipped.avatar}
        currentUserCustomAvatarUrl={wallet.equipped.custom_avatar_url}
        currentUserDisplayName={heroDisplayName}
        onHoverStart={(id) => setHoveredId(id)}
        onHoverEnd={() => setHoveredId((cur) => (cur === entry.id ? null : cur))}
        onBuy={() => handleBuyEntry(entry)}
        onEquip={() => handleEquipEntry(entry)}
        onPreview={() => handleOpenLivePreview(entry)}
        onUpgradeTier={() => void handleUpgradeCosmetic(entry.id, entry.name, entry.colors)}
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
        {/* Clean Minimal Shop Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <ShoppingBag className="h-6 w-6 text-accent-600" />
              Cửa hàng
            </h1>
            <span className="badge-neutral text-[11px] tabular-nums">
              {formatExactNumber(allUnifiedEntries.length)} vật phẩm
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTryOnInitialPatch(null);
                setTryOnOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              ✨ Phòng Thử Đồ
            </button>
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
              onClick={() => {
                setExtrasTab('mystery');
                setExtrasDrawerOpen(true);
              }}
              className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs font-semibold"
            >
              <Gift className="h-3.5 w-3.5 text-amber-500" />
              Rương & Mã quà tặng
            </button>
          </div>
        </header>

        {/* Prominent 3-5 Bộ Setup (Preset Loadouts) Strip right in Shop Header */}
        <ShopPresetsBar
          presets={wallet.presets}
          maxPresets={Math.max(3, Math.min(MAX_SHOP_PRESETS, (wallet as unknown as { max_presets?: number })?.max_presets ?? 3))}
          onSavePreset={savePreset}
          onApplyPreset={applyPreset}
          onRenamePreset={renamePreset}
          onDeletePreset={deletePreset}
        />

        {/* Compact Weekly Rotation Strip */}
        {rotation && rotation.items.length > 0 && (
          <section className="card border-amber-500/30 bg-gradient-to-r from-amber-500/5 via-surface to-fuchsia-500/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                <p className="truncate text-xs font-bold text-ink">
                  Xoay vòng Tuần · Làm mới{' '}
                  {new Date(rotation.resets_at_ms).toLocaleDateString('vi-VN')}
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
                  const rotMld = rotItem.mld_cost ?? rotItem.mlg_cost ?? 0;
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
                      className="flex min-w-[238px] shrink-0 items-center justify-between gap-2.5 rounded-xl border border-line bg-surface p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="inline-block rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          {discountPct > 0 ? `-${discountPct}% · ` : ''}
                          {rotItem.limited_tag}
                        </span>
                        <p className="mt-0.5 truncate font-bold text-ink">{rotItem.name}</p>
                        <p className="font-mono text-[11px] font-semibold text-amber-600">
                          {formatPriceLabel(rotItem.rotation_price_mlc, rotMld)}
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
                              playSfx('purchase_mlc');
                              toast.success(`Đã sở hữu "${rotItem.name}"!`);
                            }
                          }}
                          className="btn-accent min-h-[32px] shrink-0 px-2.5 py-1 text-[11px]"
                        >
                          Mua · {formatNumber(rotItem.rotation_price_mlc)} MLC
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* P0.2 Full-Width Horizontal Scrollable Navigation Strip — ZERO Tab Clipping ("Kho Báu Kin..." Fixed!) */}
        <div className="relative flex w-full items-center gap-1.5">
          {canScrollTabsLeft && (
            <button
              type="button"
              onClick={() => primaryTabStripRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
              aria-label="Cuộn khu vực sang trái"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary shadow-sm hover:bg-surface-muted hover:text-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}

          <div
            ref={primaryTabStripRef}
            onScroll={updatePrimaryTabArrows}
            data-tour-id="shop-categories"
            role="tablist"
            aria-label="Khu vực Cửa hàng v7"
            className="flex w-full min-w-0 items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold no-scrollbar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'combos'}
              onClick={() => handleSelectViewMode('combos')}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-all ${
                viewMode === 'combos'
                  ? 'bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white shadow-sm'
                  : 'text-ink-secondary hover:bg-surface hover:text-ink'
              }`}
            >
              <Package className="h-4 w-4 shrink-0" />
              <span>Bộ Chủ Đề</span>
            </button>

            {SHOP_V5_SECTIONS.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const active = viewMode === 'catalog' && activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectSection(sec.id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-all ${
                    active
                      ? sec.id === 'mld_vault'
                        ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-sm'
                        : 'bg-accent-600 text-white shadow-sm'
                      : 'text-ink-secondary hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{sec.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'compendium'}
              onClick={() => handleSelectViewMode('compendium')}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-all ${
                viewMode === 'compendium'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-ink-secondary hover:bg-surface hover:text-ink'
              }`}
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>Bộ sưu tập</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inventoryOnly}
              onClick={handleToggleInventory}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 transition-all ${
                inventoryOnly
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-ink-secondary hover:bg-surface hover:text-ink'
              }`}
            >
              <Backpack className="h-4 w-4 shrink-0" />
              <span>Túi đồ</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                  inventoryOnly ? 'bg-white/20 text-white' : 'bg-surface text-ink-secondary'
                }`}
              >
                {ownedTotalCount}
              </span>
            </button>
          </div>

          {canScrollTabsRight && (
            <button
              type="button"
              onClick={() => primaryTabStripRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
              aria-label="Cuộn khu vực sang phải"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary shadow-sm hover:bg-surface-muted hover:text-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* P0.2 Sticky Solid Filter Bar — Zero Negative Margins, Zero Card Overlap! */}
        {(viewMode === 'catalog' || viewMode === 'inventory') && (
        <section
          ref={stickyFilterRef}
          className="ml-shop-sticky-bar sticky top-[calc(var(--header-height,64px)+6px)] mb-6 space-y-2.5 p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBatchMode((v) => !v);
                setBatchSelectedIds([]);
              }}
              aria-pressed={batchMode}
              className={`hidden min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors md:inline-flex ${
                batchMode
                  ? 'border-fuchsia-500 bg-fuchsia-600 text-white'
                  : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <CheckSquare className="h-4 w-4" />
              <span>{batchMode ? `Đang chọn (${batchSelectedIds.length})` : 'Chọn hàng loạt'}</span>
            </button>
            {/* Search Input */}
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={
                  inventoryOnly
                    ? 'Tìm nhanh vật phẩm trong túi đồ của bạn...'
                    : 'Tìm nhanh vật phẩm (không cần dấu)...'
                }
                className="input min-h-[42px] pl-9 pr-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Bottom Sheet Button */}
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

            {/* Desktop Compact Pill Selectors (7 AAA Rarity Tiers + Status + Currency + Sort) */}
            <div className="hidden items-center gap-1.5 md:flex">
              <select
                value={rarityFilter}
                onChange={(e) => {
                  const val = e.target.value as 'all' | Rarity;
                  setRarityFilter(val);
                  setCurrentPage(1);
                  syncQueryParams({ rarity: val, page: '1' });
                }}
                aria-label="Lọc độ hiếm"
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
              >
                <option value="all">Độ hiếm: Tất cả</option>
                <option value="common">C · Phổ thông</option>
                <option value="rare">R · Hiếm</option>
                <option value="epic">SR · Sử thi</option>
                <option value="legendary">S · Huyền thoại</option>
                <option value="mythic">SS · Thần thoại</option>
                <option value="supreme">SSS · Chí tôn</option>
                <option value="limited">Hữu hạn · Độc bản</option>
              </select>

              {!inventoryOnly && (
                <select
                  value={ownershipFilter}
                  onChange={(e) => {
                    const val = e.target.value as ShopOwnershipFilter;
                    setOwnershipFilter(val);
                    setCurrentPage(1);
                    syncQueryParams({ status: val, page: '1' });
                  }}
                  aria-label="Lọc trạng thái"
                  className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
                >
                  <option value="all">Trạng thái: Tất cả</option>
                  <option value="unowned">Chưa sở hữu</option>
                  <option value="owned">Đã sở hữu</option>
                  <option value="equipped">Đang dùng</option>
                </select>
              )}

              <select
                value={currencyFilter}
                onChange={(e) => {
                  const val = e.target.value as ShopCurrencyFilter;
                  setCurrencyFilter(val);
                  setCurrentPage(1);
                  syncQueryParams({ currency: val, page: '1' });
                }}
                aria-label="Lọc tiền tệ"
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
              >
                <option value="all">Tiền tệ: Tất cả</option>
                <option value="mlc">Chỉ MLC</option>
                <option value="mld">Có MLD</option>
                <option value="free">Miễn phí</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => {
                  const val = e.target.value as ShopSortOption;
                  setSortBy(val);
                  setCurrentPage(1);
                  syncQueryParams({ sort: val, page: '1' });
                }}
                aria-label="Sắp xếp"
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
              >
                <option value="popular">Sắp xếp: Nổi bật</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
                <option value="newest">Độ hiếm cao nhất</option>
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

          {/* Horizontal Sub-Category Chip Strip with Smooth Chevron Buttons (< >) */}
          {!inventoryOnly && (
            <div className="relative flex items-center gap-1.5">
              {canScrollLeft && (
                <button
                  type="button"
                  onClick={() => scrollChipsBy(-220)}
                  aria-label="Cuộn danh mục sang trái"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary shadow-sm hover:bg-surface-muted hover:text-ink"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}

              <div
                ref={chipStripRef}
                onScroll={updateChipArrows}
                className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-none"
              >
                {SUB_CHIPS_BY_SECTION[activeSection].map((chip) => {
                  const active = subChip === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => handleSelectSubChip(chip.id)}
                      className={`inline-flex min-h-[34px] shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-accent-600 bg-accent-600 text-white shadow-sm'
                          : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      {chip.id === 'audio_studio' && <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />}
                      {chip.id === 'voice_packs' && <Mic className="mr-1.5 h-3.5 w-3.5" />}
                      {chip.id === 'limited' && <Flame className="mr-1.5 h-3.5 w-3.5 text-rose-500" />}
                      {chip.id === 'mld_exclusive' && <Crown className="mr-1.5 h-3.5 w-3.5" />}
                      {chip.id === 'vip_privileges' && <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {canScrollRight && (
                <button
                  type="button"
                  onClick={() => scrollChipsBy(220)}
                  aria-label="Cuộn danh mục sang phải"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary shadow-sm hover:bg-surface-muted hover:text-ink"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}

              <span className="hidden shrink-0 pl-1 text-[11px] font-medium text-ink-muted sm:inline tabular-nums">
                Trang {safeCurrentPage}/{totalPages} · {totalMatchingCount} mục
              </span>
            </div>
          )}
        </section>
        )}

        {/* Active Content: Bundles / Gacha & Chests / Compendium / P2P Market / Events / Audio Studio / Paginated Grid */}
        {viewMode === 'combos' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <ComboPacksPanel />
          </ErrorBoundary>
        ) : viewMode === 'gacha' || viewMode === 'chests' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <GachaAndChestsPanel initialSubView={viewMode === 'chests' ? 'chests' : 'gacha'} />
          </ErrorBoundary>
        ) : viewMode === 'compendium' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <CompendiumPanel />
          </ErrorBoundary>
        ) : viewMode === 'market' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <MarketplacePanel />
          </ErrorBoundary>
        ) : viewMode === 'events' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <EventsHubContent
              compact
              onOpenLimitedShop={() => {
                setViewMode('catalog');
                setActiveSection('mld_vault');
                setSubChip('limited');
                setCurrentPage(1);
                syncQueryParams({ tab: 'limited', page: '1' });
              }}
            />
          </ErrorBoundary>
        ) : !inventoryOnly && subChip === 'audio_studio' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <GlobalAudioPlayer onNavigateToShopBgm={() => handleSelectSubChip('bgm_packs')} />
          </ErrorBoundary>
        ) : !inventoryOnly && subChip === 'mystery' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <ShopExtrasPanel mode="mystery" />
          </ErrorBoundary>
        ) : !inventoryOnly && subChip === 'giftcode' ? (
          <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
            <ShopExtrasPanel mode="giftcode" />
          </ErrorBoundary>
        ) : (
          <div className="space-y-4">
            {!inventoryOnly && activeSection === 'profile_prestige' && subChip === 'pets' && (
              <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
                <StudyPetWidget variant="full" />
              </ErrorBoundary>
            )}

            {!inventoryOnly && activeSection === 'audio_bgm' && subChip === 'all' && (
              <div className="card flex flex-wrap items-center justify-between gap-3 border-accent-400/40 bg-accent-500/5 p-3.5">
                <div className="flex items-center gap-2.5">
                  <Music2 className="h-5 w-5 text-accent-600" />
                  <div>
                    <p className="text-xs font-bold text-ink">
                      Nhạc nền tập trung · Giọng đọc trợ giảng tự nhiên · Gói âm thanh tương tác
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Chỉnh riêng Nhạc nền, Âm tương tác, Tiếng ồn môi trường & bật chế độ đồng bộ nhịp nhạc.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectSubChip('audio_studio')}
                  className="btn-accent min-h-[36px] px-3.5 text-xs font-semibold"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Mở Bộ trộn âm thanh
                </button>
              </div>
            )}

            {!inventoryOnly && activeSection === 'mld_vault' && subChip === 'all' && (
              <div className="card flex flex-wrap items-center justify-between gap-3 border-sky-400/40 bg-gradient-to-r from-sky-500/10 via-indigo-500/10 to-fuchsia-500/10 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-600 dark:text-cyan-300">
                    <Gem className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-sm font-extrabold text-ink">
                      Kho Báu Kim Cương (MLD) & Vật Phẩm Hữu Hạn SSS
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Vật phẩm Chí tôn giới hạn số lượng, Đá Nâng Bậc 2→4 Tối Thượng & Đặc quyền Phòng tự học VIP.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectSubChip('limited')}
                    className="btn-accent min-h-[36px] px-3 text-xs font-semibold"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Hữu hạn · SSS
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSubChip('mystery')}
                    className="btn-secondary min-h-[36px] px-3 text-xs font-semibold"
                  >
                    <Gift className="h-3.5 w-3.5 text-amber-500" />
                    Rương kho báu
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSubChip('giftcode')}
                    className="btn-secondary min-h-[36px] px-3 text-xs font-semibold"
                  >
                    Mã quà tặng
                  </button>
                </div>
              </div>
            )}

            {/* Prominent Streak Freeze Utility Card (180 MLC) */}
            {!inventoryOnly && (activeSection === 'profile_prestige' || activeSection === 'mld_vault') && subChip === 'all' && (
              <div className="card flex flex-wrap items-center justify-between gap-3 border-emerald-500/35 bg-emerald-500/5 p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">
                      Khiên Bảo Vệ Chuỗi · Hiện có{' '}
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        {wallet.streak_freezes ?? 0}
                      </span>{' '}
                      khiên
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Tự động giữ chuỗi ngày học liên tiếp khi bạn bận 1 ngày không kịp điểm danh.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={buyingStreakFreeze}
                  onClick={() => void handleBuyStreakFreezeMlc()}
                  className="btn-accent min-h-[38px] shrink-0 px-3.5 text-xs font-semibold"
                >
                  <Coins className="h-3.5 w-3.5" />
                  {buyingStreakFreeze ? 'Đang mua...' : 'Mua ngay · 180 MLC'}
                </button>
              </div>
            )}

            {visiblePaginatedItems.length === 0 ? (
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
              <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
                <div className="w-full min-w-0 space-y-5 pt-2">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                    {visiblePaginatedItems.map((entry) => (
                      <div key={entry.id} className="ml-shop-card-anchor ml-virtual-card min-w-0">
                        {renderUnifiedCard(entry)}
                      </div>
                    ))}
                  </div>

                  {/* Anti-Orphan Scientific Pagination Bar (24 items/page) */}
                  <ShopPaginationBar
                    currentPage={safeCurrentPage}
                    totalPages={totalPages}
                    totalItems={totalMatchingCount}
                    pageSize={SHOP_PAGE_SIZE}
                    displayStart={paginationMeta.displayStart}
                    displayEnd={paginationMeta.displayEnd}
                    loading={loadingPage}
                    onPageChange={handlePageChange}
                    onPrefetchPage={(targetPage) =>
                      prefetchShopCatalogPage({
                        ...catalogQueryParams,
                        page: Math.max(1, targetPage - 1),
                      })
                    }
                  />
                </div>
              </ErrorBoundary>
            )}
          </div>
        )}
      </div>

      {/* Live Preview Stop Bar (legacy quick preview fallback) */}
      {previewItemId && (
        <div
          role="region"
          aria-label="Thanh xem thử trực tiếp"
          className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-accent-500/60 bg-surface px-4 py-2.5 shadow-2xl md:bottom-5"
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

      {/* Batch Buy / Batch Upgrade Floating Bar */}
      {batchMode && batchSelectedIds.length > 0 && (
        <div
          style={{ zIndex: 'var(--z-modal, 50)' }}
          className="fixed inset-x-3 bottom-4 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-fuchsia-500/60 bg-surface px-4 py-3 shadow-2xl"
        >
          <div className="space-y-0.5 text-xs">
            <p className="font-extrabold text-ink">
              Đã chọn {batchSelectedIds.length} vật phẩm
            </p>
            <p className="font-mono text-[11px] text-ink-muted">
              Tổng dự kiến: {formatNumber(batchCostSummary.total_mlc)} MLC
              {batchCostSummary.total_mld > 0 ? ` + ${batchCostSummary.total_mld} MLD` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {batchUnowned.length > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleExecuteBatchBuy()}
                className="btn-accent min-h-[42px] px-4 text-xs font-bold"
              >
                {batchBusy ? 'Đang mua...' : `Mua hàng loạt (${batchUnowned.length})`}
              </button>
            )}
            {batchOwnedUpgradeable.length > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleExecuteBatchUpgrade()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-fuchsia-600 px-4 text-xs font-bold text-white hover:bg-fuchsia-700 disabled:opacity-50"
              >
                <ArrowUpCircle className="h-4 w-4" />
                Nâng cấp hàng loạt ({batchOwnedUpgradeable.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setBatchSelectedIds([])}
              className="btn-secondary min-h-[42px] px-3 text-xs"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Direct 7-Tier Upgrade Modal -> Live Before/After Preview + UpgradeCinemaModal */}
      <DirectUpgradeModal
        open={Boolean(directUpgradeTarget)}
        itemId={directUpgradeTarget?.id || ''}
        itemName={directUpgradeTarget?.name || ''}
        category={directUpgradeTarget?.category}
        currentTier={directUpgradeTarget?.tier || 1}
        colors={directUpgradeTarget?.colors}
        onClose={() => setDirectUpgradeTarget(null)}
        onSuccess={(res) => {
          setCinemaState({
            open: true,
            itemName: res.itemName,
            fromTier: res.fromTier,
            toTier: res.toTier,
            costMlc: res.costMlc,
            costMld: res.costMld,
            colors: res.colors,
          });
        }}
      />

      <UpgradeCinemaModal
        open={cinemaState.open}
        itemName={cinemaState.itemName}
        fromTier={cinemaState.fromTier}
        toTier={cinemaState.toTier}
        costMlc={cinemaState.costMlc}
        costMld={cinemaState.costMld}
        colors={cinemaState.colors}
        onClose={() => setCinemaState((prev) => ({ ...prev, open: false }))}
      />

      {/* 5-Second Full-Screen Interactive Live Preview Overlay */}
      <LivePreviewOverlay
        open={Boolean(livePreviewSpec)}
        item={livePreviewSpec?.spec ?? null}
        onClose={() => setLivePreviewSpec(null)}
        onBuy={() => {
          if (livePreviewSpec) handleBuyEntry(livePreviewSpec.entry);
        }}
        onEquip={() => {
          if (livePreviewSpec) handleEquipEntry(livePreviewSpec.entry);
        }}
        onTryOnStudio={
          livePreviewSpec
            ? () => {
                setTryOnInitialPatch(buildTryOnPatchForEntry(livePreviewSpec.entry));
                setTryOnOpen(true);
              }
            : undefined
        }
        onUpgradeTier={
          livePreviewSpec
            ? () =>
                void handleUpgradeCosmetic(
                  livePreviewSpec.entry.id,
                  livePreviewSpec.entry.name,
                  livePreviewSpec.entry.colors,
                  livePreviewSpec.entry.category
                )
            : undefined
        }
      />

      {/* Live Try-On Studio Modal */}
      <ErrorBoundary compact fallbackTitle="Khu vực này đang tạm gián đoạn hiển thị">
        <LiveTryOnStudioModal
          open={tryOnOpen}
          initialPatch={tryOnInitialPatch}
          onClose={() => setTryOnOpen(false)}
        />
      </ErrorBoundary>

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
        onRarityChange={(val) => {
          setRarityFilter(val);
          setCurrentPage(1);
          syncQueryParams({ rarity: val, page: '1' });
        }}
        ownershipFilter={ownershipFilter}
        onOwnershipChange={(val) => {
          setOwnershipFilter(val);
          setCurrentPage(1);
          syncQueryParams({ status: val, page: '1' });
        }}
        currencyFilter={currencyFilter}
        onCurrencyChange={(val) => {
          setCurrencyFilter(val);
          setCurrentPage(1);
          syncQueryParams({ currency: val, page: '1' });
        }}
        sortBy={sortBy}
        onSortChange={(val) => {
          setSortBy(val);
          setCurrentPage(1);
          syncQueryParams({ sort: val, page: '1' });
        }}
        onReset={resetFilters}
      />

      {/* Slide-Over Drawer: Sổ cái MLC */}
      {ledgerOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex justify-end bg-zinc-950/50"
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
                <p className="text-xs text-ink-muted">
                  Lịch sử thu chi MLC minh bạch theo thời gian
                </p>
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
                                  {formatDateTime(
                                    entry.created_at ||
                                      (entry.created_at_ms
                                        ? new Date(entry.created_at_ms).toISOString()
                                        : null)
                                  )}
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
                                {formatNumber(entry.delta_mlc)} MLC
                              </p>
                              <p className="text-[10px] text-ink-muted">
                                Còn: {formatNumber(entry.balance_after)} MLC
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
          className="no-print fixed inset-0 z-40 flex justify-end bg-zinc-950/50"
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
                <p className="text-xs text-ink-muted">
                  Mở rương kho báu, dùng tiện ích học tập và nhập mã quà tặng
                </p>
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
