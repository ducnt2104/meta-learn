import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpCircle,
  Backpack,
  BookmarkPlus,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Crown,
  Eye,
  EyeOff,
  Gem,
  Gift,
  History,
  Layers,
  Loader2,
  Lock,
  Music2,
  Palette,
  Pencil,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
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
  CATALOG_BY_CATEGORY,
  CATEGORY_META,
  RARITY_META,
  V3_CATALOG_BY_CATEGORY,
  type AnyV3ExtensionItem,
  type V3ExtensionCategoryId,
} from '@/catalog';
import {
  SHOP_V5_SECTIONS,
  categoryToV5Section,
  computeUpgradeTierCost,
  inferStyleTagFromText,
  type Phase2ExpansionItem,
  type ShopV5SectionId,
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
  LivePreviewOverlay,
  type LivePreviewItemSpec,
} from '@/components/shop/LivePreviewOverlay';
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
import { VipArtworkPreview } from '@/effects/Shop3DPreview';
import { getFocusBgmCatalog16, type FocusBgmTrackMeta } from '@/effects/bgmEngine';
import {
  SFX_PACKS_CATALOG_8,
  playSfx,
  previewCustomSynthVoice,
  previewSoundPack,
  type SfxPackMeta,
} from '@/effects/soundEngine';
import { dispatchTaskEffect } from '@/effects/canvasEngine';
import { useInViewport } from '@/hooks/useInViewport';
import { formatExactNumber } from '@/lib/format';
import { shopFilterIndicesWorker } from '@/lib/wasm';
import {
  api,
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
type ExtrasDrawerTab = 'mystery' | 'utilities' | 'giftcode';

const MAX_SHOP_PRESETS = MAX_NEW_LOADOUT_PRESETS;
const SHOP_PAGE_SIZE = 24;

const RARITY_VI_LABEL: Record<Rarity, string> = {
  common: 'Phổ thông',
  rare: 'Hiếm',
  epic: 'Sử thi',
  legendary: 'Huyền thoại',
  mythic: 'Thần thoại',
};

const RARITY_ORDER: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
  mythic: 4,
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
    { id: 'bgm_packs', label: 'Nhạc nền học tập (16)' },
    { id: 'sound_packs', label: 'Gói âm thanh tương tác (8)' },
    { id: 'audio_studio', label: 'Bộ trộn âm thanh' },
  ],
  mld_vault: [
    { id: 'all', label: 'Tất cả Kho Báu' },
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
    };

function normalizeRarity(raw?: string): Rarity {
  if (raw === 'rare' || raw === 'epic' || raw === 'legendary' || raw === 'mythic') return raw;
  return 'common';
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
): { section: ShopV5SectionId; subChip: string; inventoryMode: boolean } {
  const t = (rawTab || rawMega || '').trim().toLowerCase();
  if (!t || t === 'profile_prestige' || t === 'profile') {
    return { section: 'profile_prestige', subChip: 'all', inventoryMode: false };
  }
  if (t === 'inventory' || t === 'bag') {
    return { section: 'profile_prestige', subChip: 'all', inventoryMode: true };
  }
  if (t === 'vip_fx_themes' || t === 'space_audio') {
    return { section: 'vip_fx_themes', subChip: 'all', inventoryMode: false };
  }
  if (t === 'exam_room') {
    return { section: 'vip_fx_themes', subChip: 'exam_room_all', inventoryMode: false };
  }
  if (t === 'audio_bgm' || t === 'audio_focus') {
    return { section: 'audio_bgm', subChip: 'all', inventoryMode: false };
  }
  if (t === 'bgm_packs' || t === 'sound_packs' || t === 'audio_studio') {
    return { section: 'audio_bgm', subChip: t, inventoryMode: false };
  }
  if (
    t === 'mld_vault' ||
    t === 'mld_exclusive' ||
    t === 'upgrade_stones' ||
    t === 'vip_privileges' ||
    t === 'mystery' ||
    t === 'giftcode'
  ) {
    return {
      section: 'mld_vault',
      subChip: t === 'mld_vault' ? 'all' : t,
      inventoryMode: false,
    };
  }
  if (t === 'utilities') {
    return { section: 'mld_vault', subChip: 'vip_privileges', inventoryMode: false };
  }
  if (SUB_CHIPS_BY_SECTION.profile_prestige.some((c) => c.id === t)) {
    return { section: 'profile_prestige', subChip: t, inventoryMode: false };
  }
  if (SUB_CHIPS_BY_SECTION.vip_fx_themes.some((c) => c.id === t)) {
    return { section: 'vip_fx_themes', subChip: t, inventoryMode: false };
  }
  return { section: 'profile_prestige', subChip: 'all', inventoryMode: false };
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
  if (mlc > 0 && mld > 0) return `${mlc.toLocaleString('vi-VN')} MLC + ${mld} MLD`;
  if (mld > 0) return `${mld.toLocaleString('vi-VN')} MLD`;
  if (mlc > 0) return `${mlc.toLocaleString('vi-VN')} MLC`;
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
}> = ({ item, owned, equipped, busy, onPreview, onBuy, onEquip }) => {
  const rarity = normalizeRarity(item.rarity);
  const rarityMeta = RARITY_META[rarity];
  const colors: [string, string, string] = [
    item.preview_colors?.[0] || '#0F172A',
    item.preview_colors?.[1] || '#4F46E5',
    item.preview_colors?.[2] || '#38BDF8',
  ];
  const [c0, c1, c2] = colors;
  const isTimer = item.category === 'timer_skin' || item.category === 'timer_style';
  const isTheme = item.category === 'exam_theme';
  const isHighRarity = rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';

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
                <span className="tabular-nums">{item.price_mlc.toLocaleString('vi-VN')} MLC</span>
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
      className={`card ml-virtual-card flex flex-col justify-between p-3.5 transition-colors ${tierCardClass} ${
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

        <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-muted/40">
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
            <div className="px-2">
              <TitleRenderer titleId={item.id} size="md" />
            </div>
          ) : item.category === 'sound_packs' ? (
            <div className="flex flex-col items-center gap-1.5 text-center">
              <Volume2 className="h-7 w-7 text-accent-600" />
              <span className="text-[11px] font-semibold text-ink-secondary">
                Âm thanh tương tác
              </span>
            </div>
          ) : (
            <VipArtworkPreview
              itemId={item.id}
              name={item.name}
              colors={colors}
              rarity={item.rarity}
              tier={cosmeticTier}
              active={inView && !reduceMotion}
              reduceMotion={reduceMotion}
              badgeText={
                item.category === 'ui_effects'
                  ? 'Hiệu ứng giao diện'
                  : item.category === 'cursor_trails'
                  ? 'Vệt con trỏ'
                  : item.category === 'click_effects'
                  ? 'Bấm chạm'
                  : item.category === 'task_effects'
                  ? 'Ăn mừng'
                  : 'Hình nền động'
              }
            />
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
              <span className="tabular-nums">{item.price.toLocaleString('vi-VN')} MLC</span>
            </button>
          )}
        </div>
        {upgradeCost && onUpgradeTier && (
          <button
            type="button"
            disabled={upgradingTier}
            onClick={onUpgradeTier}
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

  const initialNav = useMemo(
    () => resolveInitialNavigation(urlTabParam, urlMegaParam),
    [urlTabParam, urlMegaParam]
  );

  const [activeSection, setActiveSection] = useState<ShopV5SectionId>(initialNav.section);
  const [subChip, setSubChip] = useState<string>(initialNav.subChip);
  const [inventoryOnly, setInventoryOnly] = useState<boolean>(initialNav.inventoryMode);

  useEffect(() => {
    setActiveSection(initialNav.section);
    setSubChip(initialNav.subChip);
    setInventoryOnly(initialNav.inventoryMode);
  }, [initialNav]);

  // Unified Exam Room Shop State (SWR + IndexedDB + ETag)
  const [examItems, setExamItems] = useState<ExamShopItem[]>(FALLBACK_EXAM_ITEMS);
  const [examOwnedIds, setExamOwnedIds] = useState<string[]>(['exam_theme_default']);
  const [examEquipped, setExamEquipped] = useState<ExamEquippedLoadout>(
    () => wallet.exam_equipped || {}
  );
  const [busyExamItemId, setBusyExamItemId] = useState<string | null>(null);
  const [livePreviewExamItem, setLivePreviewExamItem] = useState<ExamShopItem | null>(null);

  // Full-Screen 5-Second Live Preview Overlay
  const [livePreviewSpec, setLivePreviewSpec] = useState<{
    entry: UnifiedEntry;
    spec: LivePreviewItemSpec;
  } | null>(null);

  // Weekly Rotation + Expansion Items
  const [rotation, setRotation] = useState<ShopRotationData | null>(null);
  const [rotationCollapsed, setRotationCollapsed] = useState(false);
  const [expansionItems, setExpansionItems] = useState<Phase2ExpansionItem[]>([]);
  const [upgradingItemId, setUpgradingItemId] = useState<string | null>(null);
  const [buyingVaultId, setBuyingVaultId] = useState<string | null>(null);

  // Slide-over Drawers (MLC Ledger & Quick Extras)
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerKind, setLedgerKind] = useState('');
  const [ledgerItems, setLedgerItems] = useState<MlcLedgerItem[]>([]);
  const [ledgerCursor, setLedgerCursor] = useState<string | null>(null);
  const [ledgerHasMore, setLedgerHasMore] = useState(false);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const [extrasDrawerOpen, setExtrasDrawerOpen] = useState(false);
  const [extrasTab, setExtrasTab] = useState<ExtrasDrawerTab>('mystery');

  // Filter Bar + Mobile Filter Bottom Sheet + 250ms Debounced Search + True Server Pagination (limit=24)
  const [searchQuery, setSearchQuery] = useState(() => urlQueryParam);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(() => urlQueryParam);
  const [rarityFilter, setRarityFilter] = useState<'all' | Rarity>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<ShopOwnershipFilter>('all');
  const [sortBy, setSortBy] = useState<ShopSortOption>('popular');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [serverPageIds, setServerPageIds] = useState<string[] | null>(null);
  const [serverTotalCount, setServerTotalCount] = useState<number | null>(null);
  const [serverHasMore, setServerHasMore] = useState<boolean>(false);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [buyingStreakFreeze, setBuyingStreakFreeze] = useState<boolean>(false);

  // 250ms debounce for Vietnamese diacritic-insensitive search
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // Reset pagination to page 1 whenever section, tab, filter, or debounced search changes
  useEffect(() => {
    setCurrentPage(1);
    setServerPageIds(null);
  }, [activeSection, subChip, inventoryOnly, rarityFilter, ownershipFilter, sortBy, debouncedSearchQuery]);

  // Server-Side Pagination fetch (`limit=24` per page) for non-inventory catalog browsing
  useEffect(() => {
    if (
      inventoryOnly ||
      subChip === 'audio_studio' ||
      subChip === 'mystery' ||
      subChip === 'giftcode'
    ) {
      setServerPageIds(null);
      setServerTotalCount(null);
      setServerHasMore(false);
      return;
    }

    let alive = true;
    const params = new URLSearchParams();
    params.set('shop_section', activeSection);
    if (subChip !== 'all' && subChip !== 'exam_room_all') {
      params.set('category', subChip);
    } else if (subChip === 'exam_room_all') {
      params.set('tab', 'exam_room');
    }
    if (rarityFilter !== 'all') params.set('rarity', rarityFilter);
    if (ownershipFilter !== 'all') params.set('status', ownershipFilter);
    if (debouncedSearchQuery.trim()) params.set('q', debouncedSearchQuery.trim());
    if (sortBy !== 'popular') params.set('sort', sortBy);
    params.set('page', String(currentPage));
    params.set('limit', String(SHOP_PAGE_SIZE));

    setLoadingPage(true);
    void api
      .get<{
        items?: Array<{ id?: string }>;
        exam_items?: Array<{ id?: string }>;
        filtered_count?: number;
        total?: number;
        has_more?: boolean;
      }>(`/api/shop/catalog?${params.toString()}`)
      .then((res) => {
        if (!alive || !res) return;
        const pageIds: string[] = [];
        if (subChip === 'exam_room_all' || EXAM_CATEGORIES_SET.has(subChip)) {
          for (const ex of res.exam_items || []) {
            if (ex?.id) pageIds.push(ex.id);
          }
        } else {
          for (const it of res.items || []) {
            if (it?.id) pageIds.push(it.id);
          }
        }
        if (pageIds.length > 0) {
          setServerPageIds((prev) =>
            currentPage <= 1 ? pageIds : Array.from(new Set([...(prev || []), ...pageIds]))
          );
          const totalSrv =
            typeof res.filtered_count === 'number'
              ? res.filtered_count
              : typeof res.total === 'number'
              ? res.total
              : pageIds.length;
          setServerTotalCount(totalSrv);
          setServerHasMore(
            typeof res.has_more === 'boolean'
              ? res.has_more
              : currentPage * SHOP_PAGE_SIZE < totalSrv
          );
        } else {
          if (currentPage <= 1) setServerPageIds(null);
          setServerHasMore(false);
        }
      })
      .catch(() => {
        if (alive && currentPage <= 1) setServerPageIds(null);
      })
      .finally(() => {
        if (alive) setLoadingPage(false);
      });

    return () => {
      alive = false;
    };
  }, [
    activeSection,
    subChip,
    inventoryOnly,
    rarityFilter,
    ownershipFilter,
    sortBy,
    debouncedSearchQuery,
    currentPage,
  ]);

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
  const [previewAnimatedId, setPreviewAnimatedId] = useState<string | null>(null);

  // Saved Loadout Presets inside Inventory toggle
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

  const handleSelectSection = (next: ShopV5SectionId) => {
    playSfx('tab_switch');
    setInventoryOnly(false);
    setActiveSection(next);
    setSubChip('all');
    setCurrentPage(1);
    if (typeof window !== 'undefined' && window.scrollY > 240) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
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

  const handleToggleInventory = () => {
    playSfx('tab_switch');
    setInventoryOnly((prev) => {
      const next = !prev;
      setSearchParams(
        (sp) => {
          const params = new URLSearchParams(sp);
          params.set('tab', next ? 'inventory' : activeSection);
          return params;
        },
        { replace: true }
      );
      return next;
    });
  };

  const handleSelectSubChip = (chipId: string) => {
    playSfx('tab_switch');
    setSubChip(chipId);
    setCurrentPage(1);
    if (typeof window !== 'undefined' && window.scrollY > 240) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set('tab', chipId === 'all' ? activeSection : chipId);
        params.delete('mega');
        return params;
      },
      { replace: true }
    );
  };

  // Build strict 4-section unified catalog with zero cross-shop leakage & deduped "Không Gian ..." clones
  const allUnifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const out: UnifiedEntry[] = [];
    const seenIds = new Set<string>();
    const seenBgNames = new Set<string>();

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

    // 2. Canonical App Themes -> vip_fx_themes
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

    // 3. Expanded 16 BGM Focus Soundscapes -> audio_bgm
    for (const bgm of getFocusBgmCatalog16()) {
      if (seenIds.has(bgm.id)) continue;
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

    // 4. Expanded 8 Interactive SFX Packs -> audio_bgm
    for (const sfx of SFX_PACKS_CATALOG_8) {
      if (seenIds.has(sfx.id)) continue;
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

    // 5. Core catalog items (strict section routing)
    for (const cat of Object.keys(CATALOG_BY_CATEGORY) as ShopCategoryId[]) {
      for (const c of CATALOG_BY_CATEGORY[cat]) {
        if (seenIds.has(c.id)) continue;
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

    // 6. V3 extension items (banners, chat_bubbles, stickers, pets, bgm_packs, animated_themes)
    for (const cat of Object.keys(V3_CATALOG_BY_CATEGORY) as V3ExtensionCategoryId[]) {
      for (const v of V3_CATALOG_BY_CATEGORY[cat]) {
        if (seenIds.has(v.id)) continue;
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

    // 7. Phase 2 Expansion items — deduplicate leaked "Không Gian ..." clones in backgrounds/animated_themes!
    for (const ex of expansionItems) {
      if (seenIds.has(ex.id)) continue;
      if (isLeakedKhongGianClone(ex.name, ex.category)) continue;
      if (ex.category === 'backgrounds' || ex.category === 'animated_themes') {
        const nk = normalizeVnSearch(ex.name);
        if (seenBgNames.has(nk)) continue;
        seenBgNames.add(nk);
      }
      seenIds.add(ex.id);
      out.push({
        kind: 'expansion',
        id: ex.id,
        section: categoryToV5Section(ex.category),
        category: ex.category,
        name: ex.name,
        description: ex.description,
        rarity: ex.rarity,
        price: ex.price,
        priceMld: ex.price_mld,
        style: ex.style,
        colors: ex.colors,
        item: ex,
      });
    }

    // 8. MLD Vault Exclusive Catalog -> mld_vault
    for (const mv of MLD_VAULT_CATALOG) {
      if (seenIds.has(mv.id)) continue;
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
      if (entry.kind === 'mld_vault') return isOwned(entry.id);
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
      if (entry.kind === 'bgm16') return wallet.equipped.bgm_pack === entry.id;
      if (entry.kind === 'sfx8') return wallet.equipped.sound_pack === entry.id;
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
    [checkExamEquipped, persistedCustomThemeId, persistedTheme, isEquipped, wallet.equipped]
  );

  // Strict 4-section filtering + 250ms debounced Vietnamese diacritic-insensitive search + sort
  const filteredItems = useMemo<UnifiedEntry[]>(() => {
    if (!inventoryOnly && (subChip === 'audio_studio' || subChip === 'mystery' || subChip === 'giftcode')) {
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
      if (sortBy === 'newest') return RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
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
    inventoryOnly,
    activeSection,
    subChip,
    rarityFilter,
    ownershipFilter,
    sortBy,
    debouncedSearchQuery,
    checkEntryOwned,
    checkEntryEquipped,
  ]);

  // Strict Paginated Slice (`limit=24` per page): NEVER mounts 482–1,052 cards into the DOM!
  const visiblePaginatedItems = useMemo<UnifiedEntry[]>(() => {
    const cap = currentPage * SHOP_PAGE_SIZE;
    if (serverPageIds && serverPageIds.length > 0 && !inventoryOnly) {
      const byId = new Map<string, UnifiedEntry>();
      for (const e of filteredItems) byId.set(e.id, e);
      const ordered: UnifiedEntry[] = [];
      for (const id of serverPageIds) {
        const hit = byId.get(id);
        if (hit) ordered.push(hit);
      }
      if (ordered.length > 0) {
        return ordered.slice(0, cap);
      }
    }
    return filteredItems.slice(0, cap);
  }, [filteredItems, serverPageIds, currentPage, inventoryOnly]);

  const totalMatchingCount =
    !inventoryOnly && serverTotalCount !== null && serverPageIds && serverPageIds.length > 0
      ? Math.max(serverTotalCount, visiblePaginatedItems.length)
      : filteredItems.length;

  const hasMoreItems =
    visiblePaginatedItems.length < filteredItems.length ||
    (!inventoryOnly && serverHasMore);

  const handleBuyStreakFreezeMlc = useCallback(async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để mua Khiên Bảo Vệ Streak.');
      return;
    }
    if (wallet.balance < 180) {
      toast.warning(
        `Bạn cần thêm ${(180 - wallet.balance).toLocaleString('vi-VN')} MLC để mua Khiên Bảo Vệ Streak.`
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
        toast.error(`Cần ${item.price_mlc.toLocaleString('vi-VN')} MLC để đổi "${item.name}".`);
        return;
      }
      setBuyingVaultId(item.id);
      try {
        await api.post('/api/shop/purchase', {
          idempotency_key: `mld_${item.id}_${Date.now()}`,
          item_id: item.id,
        });
        playSfx('purchase_mld');
        dispatchTaskEffect();
        await refreshWallet();
        toast.success(`Đã mở khóa "${item.name}" từ Kho Báu Kim Cương!`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa thể đổi vật phẩm MLD lúc này.');
      } finally {
        setBuyingVaultId(null);
      }
    },
    [isAuthenticated, wallet.mld_balance, wallet.mlg_balance, wallet.balance, refreshWallet, toast]
  );

  // Equip Handler for Unified Entries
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
      } else if (entry.kind === 'bgm16') {
        ok = equipV3Slot('bgm_pack', entry.id);
        if (ok) audio?.playBgm(entry.id);
      } else if (entry.kind === 'sfx8') {
        ok = equipItem('sound_packs', entry.id);
        if (ok) previewSoundPack(entry.id, 0.75);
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
        if (ok) audio?.playBgm(entry.id);
      } else if (entry.category === 'stickers') {
        const cur = Array.isArray(wallet.equipped.stickers) ? wallet.equipped.stickers : [];
        const next = cur.includes(entry.id)
          ? cur.filter((x) => x !== entry.id)
          : [...cur, entry.id];
        ok = setEquippedStickers(next);
      } else if (entry.category === 'animated_themes') {
        ok = equipV3Slot('animated_theme', entry.id);
      } else if (entry.category in CATEGORY_META) {
        ok = equipItem(entry.category as ShopCategoryId, entry.id);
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

  // Buy Handler for Unified Entries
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
      const res = purchaseItem(entry.id, entry.category as ShopCategoryId, entry.price);
      if (res.purchased) {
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

  // 5-Second Interactive Full-Screen Live Preview Trigger
  const handleOpenLivePreview = useCallback(
    (entry: UnifiedEntry) => {
      if (entry.kind === 'exam') {
        setLivePreviewExamItem(entry.item);
        return;
      }
      const owned = checkEntryOwned(entry);
      const equipped = checkEntryEquipped(entry);
      const currentTier = wallet.cosmetic_tiers?.[entry.id] ?? 1;
      const supportsTierUpgrade =
        entry.category === 'avatar_frames' ||
        entry.category === 'ui_effects' ||
        entry.category === 'backgrounds' ||
        entry.category === 'animated_themes' ||
        entry.category === 'banners' ||
        entry.category === 'titles';

      setLivePreviewSpec({
        entry,
        spec: {
          id: entry.id,
          name: entry.name,
          description: entry.description,
          category: entry.category,
          rarity: entry.rarity,
          priceMlc: entry.price,
          priceMld: entry.priceMld,
          colors: entry.colors,
          owned,
          equipped,
          currentTier,
          supportsTierUpgrade,
          isBgm: entry.category === 'bgm_packs',
          isSfx: entry.category === 'sound_packs',
        },
      });
    },
    [checkEntryOwned, checkEntryEquipped, wallet.cosmetic_tiers]
  );

  // Tier 1 -> Tier 4 Tối Thượng Upgrade Handler
  const handleUpgradeCosmetic = useCallback(
    async (itemId: string, itemName: string) => {
      if (upgradingItemId) return;
      const curTier = wallet.cosmetic_tiers?.[itemId] ?? 1;
      const nextTier = Math.min(4, curTier + 1);
      setUpgradingItemId(itemId);
      try {
        const res = await upgradeCosmeticTier(itemId, nextTier);
        const achievedTier = res.tier || nextTier;
        if (achievedTier >= 4) playSfx('upgrade_t4');
        else if (achievedTier === 3) playSfx('upgrade_t3');
        else playSfx('upgrade_t2');
        dispatchTaskEffect();
        await refreshWallet();
        toast.success(
          achievedTier >= 4
            ? `Đột phá thành công! "${itemName}" đạt Bậc 4 Tối Thượng!`
            : `Đã nâng cấp "${itemName}" lên Bậc ${achievedTier}!`
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Chưa đủ MLC hoặc MLD để nâng cấp bậc.');
      } finally {
        setUpgradingItemId(null);
      }
    },
    [upgradingItemId, wallet.cosmetic_tiers, refreshWallet, toast]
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

  const ownedTotalCount = useMemo(
    () => allUnifiedEntries.filter((e) => checkEntryOwned(e)).length,
    [allUnifiedEntries, checkEntryOwned]
  );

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
    const cosmeticTier = wallet.cosmetic_tiers?.[entry.id] ?? 1;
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

    if (entry.kind === 'bgm16') {
      const b = entry.item;
      const rarityMeta = RARITY_META[b.rarity] ?? RARITY_META.common;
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
                {RARITY_VI_LABEL[b.rarity]}
              </span>
              <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                {b.moodLabel}
              </span>
            </div>

            <div
              className="relative flex h-24 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-white/15 p-3"
              style={{
                background: `radial-gradient(circle at 30% 25%, ${b.accentColor}55, transparent 65%), linear-gradient(135deg, #0b1120, ${b.accentColor}33)`,
              }}
            >
              <div className="flex h-7 items-end gap-1" aria-hidden="true">
                {[12, 24, 16, 26, 18, 22, 14].map((h, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full transition-all ${
                      playingThis && !effectiveReducedMotion ? 'animate-pulse' : ''
                    }`}
                    style={{ height: `${h}px`, backgroundColor: b.accentColor }}
                  />
                ))}
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                <Music2 className="h-3 w-3 text-cyan-300" />
                {b.bpm} BPM · Nhạc nền tập trung
              </span>
            </div>

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={b.name}>
                {b.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {b.description}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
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
                <span className="tabular-nums">{b.price.toLocaleString('vi-VN')} MLC</span>
              </button>
            )}
          </div>
        </article>
      );
    }

    if (entry.kind === 'sfx8') {
      const s = entry.item;
      const rarityMeta = RARITY_META[s.rarity] ?? RARITY_META.common;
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
                {RARITY_VI_LABEL[s.rarity]}
              </span>
              <span className="rounded-full border border-line bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                Âm thanh mượt
              </span>
            </div>

            <div
              className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-white/15 p-3"
              style={{
                background: `radial-gradient(circle at 30% 25%, ${s.accentColor}50, transparent 62%), linear-gradient(135deg, #0f172a, ${s.accentColor}30)`,
              }}
            >
              <Volume2 className="h-7 w-7 text-white drop-shadow" />
              <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                Gói âm thanh tương tác
              </span>
            </div>

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={s.name}>
                {s.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {s.description}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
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
                <span className="tabular-nums">{s.price.toLocaleString('vi-VN')} MLC</span>
              </button>
            )}
          </div>
        </article>
      );
    }

    if (entry.kind === 'mld_vault') {
      const mv = entry.item;
      const rarityMeta = RARITY_META[mv.rarity] ?? RARITY_META.mythic;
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
                {RARITY_VI_LABEL[mv.rarity]}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-cyan-300">
                <Gem className="h-3 w-3" />
                {mv.badgeLabel}
              </span>
            </div>

            <div className="relative h-24 w-full overflow-hidden rounded-xl border border-white/20">
              <VipArtworkPreview
                itemId={mv.id}
                name={mv.name}
                colors={mv.colors}
                rarity={mv.rarity}
                tier={mv.rarity === 'mythic' ? 4 : 3}
                active={!effectiveReducedMotion}
                reduceMotion={effectiveReducedMotion}
                badgeText="Kho Báu MLD"
              />
            </div>

            <div>
              <h3 className="truncate text-sm font-bold text-ink" title={mv.name}>
                {mv.name}
              </h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                {mv.description}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5">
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
          cosmeticTier={cosmeticTier}
          upgradingTier={upgradingItemId === entry.id}
          heroAvatarId={wallet.equipped.avatar}
          onBuy={() => handleBuyEntry(entry)}
          onEquip={() => handleEquipEntry(entry)}
          onPreview={() => handleOpenLivePreview(entry)}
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
          cosmeticTier={cosmeticTier}
          upgradingTier={upgradingItemId === entry.id}
          isPlayingBgm={
            entry.category === 'bgm_packs' &&
            audio?.sourceMode === 'bgm' &&
            audio.activeBgmPackId === entry.id &&
            audio.isPlaying
          }
          onBuy={() => handleBuyEntry(entry)}
          onEquip={() => handleEquipEntry(entry)}
          onPreview={() => handleOpenLivePreview(entry)}
          onUpgradeTier={() => void handleUpgradeCosmetic(entry.id, entry.name)}
        />
      );
    }

    if (entry.kind === 'theme') {
      const t = entry.item;
      const isHigh = entry.rarity === 'epic' || entry.rarity === 'legendary' || entry.rarity === 'mythic';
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
            <div className="relative h-24 w-full overflow-hidden rounded-xl border border-black/15">
              {isHigh ? (
                <VipArtworkPreview
                  itemId={t.id}
                  name={t.label}
                  colors={entry.colors}
                  rarity={entry.rarity}
                  badgeText={t.isDark ? 'Chủ đề tối VIP' : 'Chủ đề sáng VIP'}
                />
              ) : (
                <div
                  className="flex h-full w-full items-end justify-between p-2.5"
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
                </div>
              )}
              {!owned && (
                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white">
                  <Lock className="h-3 w-3" />
                </span>
              )}
            </div>
            <div>
              <h3 className="truncate text-sm font-bold text-ink">{t.label}</h3>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{t.description}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1.5">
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
                <span className="tabular-nums">{t.coinPrice.toLocaleString('vi-VN')} MLC</span>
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
        cosmeticTier={cosmeticTier}
        upgradingTier={upgradingItemId === entry.id}
        onHoverStart={(id) => setHoveredId(id)}
        onHoverEnd={() => setHoveredId((cur) => (cur === entry.id ? null : cur))}
        onBuy={() => handleBuyEntry(entry)}
        onEquip={() => handleEquipEntry(entry)}
        onPreview={() => handleOpenLivePreview(entry)}
        onUpgradeTier={() => void handleUpgradeCosmetic(entry.id, entry.name)}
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
                          Mua · {rotItem.rotation_price_mlc.toLocaleString('vi-VN')} MLC
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Strict 4-Section Navigation Tabs + Crisp "Túi đồ của tôi" Quick-Toggle Right Beside */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            data-tour-id="shop-categories"
            role="tablist"
            aria-label="4 khu vực Cửa hàng"
            className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface-muted/60 p-1.5 text-xs font-semibold scrollbar-none"
          >
            {SHOP_V5_SECTIONS.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const active = !inventoryOnly && activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectSection(sec.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-all ${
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
          </div>

          <button
            type="button"
            onClick={handleToggleInventory}
            aria-pressed={inventoryOnly}
            className={`inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-2xl border px-4 py-2 text-xs font-bold transition-all ${
              inventoryOnly
                ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                : 'border-line bg-surface text-ink hover:border-accent-500/60 hover:bg-surface-muted'
            }`}
          >
            <Backpack className="h-4 w-4 shrink-0" />
            <span>Túi đồ của tôi</span>
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                inventoryOnly ? 'bg-white/20 text-white' : 'bg-surface-muted text-ink-secondary'
              }`}
            >
              {ownedTotalCount}
            </span>
          </button>
        </div>

        {/* Sticky Solid Filter Bar — strictly below Header (top-[var(--header-height)] z-20) */}
        <section className="ml-shop-sticky-bar sticky top-[var(--header-height)] z-20 -mx-2 mb-5 space-y-2.5 px-3 py-2.5">
          <div className="flex items-center gap-2">
            {/* Search Input */}
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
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
                  onClick={() => setSearchQuery('')}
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

            {/* Desktop Compact Pill Selectors */}
            <div className="hidden items-center gap-1.5 md:flex">
              <select
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value as 'all' | Rarity)}
                aria-label="Lọc độ hiếm"
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
              >
                <option value="all">Độ hiếm: Tất cả</option>
                <option value="common">Phổ thông</option>
                <option value="rare">Hiếm</option>
                <option value="epic">Sử thi</option>
                <option value="legendary">Huyền thoại</option>
                <option value="mythic">Thần thoại</option>
              </select>

              {!inventoryOnly && (
                <select
                  value={ownershipFilter}
                  onChange={(e) => setOwnershipFilter(e.target.value as ShopOwnershipFilter)}
                  aria-label="Lọc trạng thái"
                  className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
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
                className="h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink focus:border-accent-500 focus:outline-none"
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

          {/* Horizontal Sub-Category Chip Strip with Smooth Chevron Buttons (< >) — ZERO Native Scrollbar! */}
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

              <span className="hidden shrink-0 pl-1 text-[11px] font-medium text-ink-muted sm:inline">
                {visiblePaginatedItems.length}/{totalMatchingCount} mục
              </span>
            </div>
          )}
        </section>

        {/* Saved Loadout Presets Bar inside `Túi đồ của tôi` */}
        {inventoryOnly && (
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

        {/* Active Content: Audio Studio / Mystery / Giftcode / Virtualized Grid */}
        {!inventoryOnly && subChip === 'audio_studio' ? (
          <GlobalAudioPlayer onNavigateToShopBgm={() => handleSelectSubChip('bgm_packs')} />
        ) : !inventoryOnly && subChip === 'mystery' ? (
          <ShopExtrasPanel mode="mystery" />
        ) : !inventoryOnly && subChip === 'giftcode' ? (
          <ShopExtrasPanel mode="giftcode" />
        ) : (
          <div className="space-y-4">
            {!inventoryOnly && activeSection === 'profile_prestige' && subChip === 'pets' && (
              <StudyPetWidget variant="full" />
            )}

            {!inventoryOnly && activeSection === 'audio_bgm' && subChip === 'all' && (
              <div className="card flex flex-wrap items-center justify-between gap-3 border-accent-400/40 bg-accent-500/5 p-3.5">
                <div className="flex items-center gap-2.5">
                  <Music2 className="h-5 w-5 text-accent-600" />
                  <div>
                    <p className="text-xs font-bold text-ink">
                      16 Nhạc nền học tập · 8 Gói âm thanh tương tác · Bộ trộn 3 kênh độc lập
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Chỉnh riêng Nhạc nền (BGM), Âm thanh tương tác (SFX) & Tiếng ồn môi trường (Ambient).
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
                      Kho Báu Kim Cương (MLD Vault)
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Vật phẩm Độc bản Thần thoại, Đá Nâng Bậc 2→4 Tối Thượng & Đặc quyền Phòng tự học VIP.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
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

            {/* Prominent Streak Freeze Utility Card (MLC Sink: 180 MLC) */}
            {!inventoryOnly && (activeSection === 'profile_prestige' || activeSection === 'mld_vault') && subChip === 'all' && (
              <div className="card flex flex-wrap items-center justify-between gap-3 border-emerald-500/35 bg-emerald-500/5 p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">
                      Khiên Bảo Vệ Streak · Hiện có{' '}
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
              <div className="w-full space-y-5 pt-1">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {visiblePaginatedItems.map((entry) => (
                    <div key={entry.id} className="ml-virtual-card">
                      {renderUnifiedCard(entry)}
                    </div>
                  ))}
                </div>

                {/* Server-Side Pagination / Load More Controls (24 items/page) */}
                <div className="flex flex-col items-center justify-center gap-2 pt-2">
                  <p className="text-xs text-ink-muted">
                    Đang hiển thị{' '}
                    <strong className="font-mono text-ink">{visiblePaginatedItems.length}</strong> /{' '}
                    <strong className="font-mono text-ink">{totalMatchingCount}</strong> vật phẩm
                    {loadingPage ? ' · Đang tải...' : ''}
                  </p>
                  {hasMoreItems && (
                    <button
                      type="button"
                      disabled={loadingPage}
                      onClick={() => setCurrentPage((p) => p + 1)}
                      className="btn-secondary min-h-[44px] px-6 text-xs font-bold"
                    >
                      {loadingPage ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                      Tải thêm {Math.min(SHOP_PAGE_SIZE, Math.max(1, totalMatchingCount - visiblePaginatedItems.length))} vật phẩm
                    </button>
                  )}
                </div>
              </div>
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
        onUpgradeTier={
          livePreviewSpec
            ? () => void handleUpgradeCosmetic(livePreviewSpec.entry.id, livePreviewSpec.entry.name)
            : undefined
        }
      />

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
                                  {new Date(entry.created_at_ms || entry.created_at).toLocaleString(
                                    'vi-VN'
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
                                {entry.delta_mlc.toLocaleString('vi-VN')} MLC
                              </p>
                              <p className="text-[10px] text-ink-muted">
                                Còn: {entry.balance_after.toLocaleString('vi-VN')} MLC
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
