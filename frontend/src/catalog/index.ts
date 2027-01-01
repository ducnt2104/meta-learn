export * from './types';
export {
  LEGACY_BACKGROUND_ALIASES,
  V8_ANIMATED_THEMES_CATALOG,
  V8_BACKGROUNDS_CATALOG,
  V8_BACKGROUND_MAP,
  V8_CLICK_EFFECTS_CATALOG,
  V8_CURSOR_TRAILS_CATALOG,
  V8_TASK_EFFECTS_CATALOG,
  V8_UI_EFFECTS_CATALOG,
  resolveV8BackgroundById,
  type BackgroundSceneId,
  type BackgroundV8Item,
} from './v8VisualCatalog';
import {
  V8_ANIMATED_THEMES_CATALOG,
  V8_BACKGROUNDS_CATALOG,
  V8_CLICK_EFFECTS_CATALOG,
  V8_CURSOR_TRAILS_CATALOG,
  V8_TASK_EFFECTS_CATALOG,
  V8_UI_EFFECTS_CATALOG,
  resolveV8BackgroundById,
} from './v8VisualCatalog';
export {
  ANIMATED_THEMES_CATALOG,
  AVATARS_CATALOG,
  AVATAR_FRAMES_CATALOG,
  BACKGROUNDS_CATALOG,
  BADGES_CATALOG,
  BANNERS_CATALOG,
  BGM_PACKS_CATALOG,
  CANONICAL_THEME_BACKDROP_PRESETS,
  CHAT_BUBBLES_CATALOG,
  CLICK_EFFECTS_CATALOG,
  CURSOR_TRAILS_CATALOG,
  EXAM_SHOP_CATALOG,
  PETS_CATALOG,
  PHASE2_EXPANSION_ITEMS,
  SOUND_PACKS_CATALOG,
  STICKERS_CATALOG,
  TASK_EFFECTS_CATALOG,
  TITLES_CATALOG,
  UI_EFFECTS_CATALOG,
  getShopSummaryCatalog,
  resolvePetEvolutionStage,
  type AnimatedThemeConfig,
  type AnimatedThemeItem,
  type BannerConfig,
  type BannerItem,
  type BannerStyle,
  type BgmEngineMode,
  type BgmPackConfig,
  type BgmPackItem,
  type ChatBubbleConfig,
  type ChatBubbleItem,
  type ChatBubbleStyle,
  type ExamShopCatalogEntry,
  type PetEvolutionStage,
  type PetSpecies,
  type StickerEntry,
  type StickerPackConfig,
  type StickerPackItem,
  type StudyPetConfig,
  type StudyPetItem,
  type WasmShopSummaryItem,
} from './wasmCatalog';

import type {
  AnyShopItem,
  AvatarFrameItem,
  AvatarItem,
  BackgroundItem,
  BadgeItem,
  ClickEffectItem,
  CursorTrailItem,
  EquipSlotKey,
  Rarity,
  ShopCategoryId,
  SoundPackItem,
  TaskEffectItem,
  TitleItem,
  UiEffectItem,
} from './types';
import {
  ANIMATED_THEMES_CATALOG,
  AVATARS_CATALOG,
  AVATAR_FRAMES_CATALOG,
  BACKGROUNDS_CATALOG,
  BADGES_CATALOG,
  BANNERS_CATALOG,
  BGM_PACKS_CATALOG,
  CHAT_BUBBLES_CATALOG,
  CLICK_EFFECTS_CATALOG,
  CURSOR_TRAILS_CATALOG,
  PETS_CATALOG,
  SOUND_PACKS_CATALOG,
  STICKERS_CATALOG,
  TASK_EFFECTS_CATALOG,
  TITLES_CATALOG,
  UI_EFFECTS_CATALOG,
  type AnimatedThemeItem,
  type BannerItem,
  type BgmPackItem,
  type ChatBubbleItem,
  type StickerPackItem,
  type StudyPetItem,
} from './wasmCatalog';

export interface CatalogByCategoryMap {
  titles: TitleItem[];
  badges: BadgeItem[];
  ui_effects: UiEffectItem[];
  sound_packs: SoundPackItem[];
  backgrounds: BackgroundItem[];
  task_effects: TaskEffectItem[];
  cursor_trails: CursorTrailItem[];
  click_effects: ClickEffectItem[];
  avatars: AvatarItem[];
  avatar_frames: AvatarFrameItem[];
}

export const CATALOG_BY_CATEGORY: CatalogByCategoryMap = {
  titles: TITLES_CATALOG,
  badges: BADGES_CATALOG,
  ui_effects: UI_EFFECTS_CATALOG,
  sound_packs: SOUND_PACKS_CATALOG,
  backgrounds: BACKGROUNDS_CATALOG,
  task_effects: TASK_EFFECTS_CATALOG,
  cursor_trails: CURSOR_TRAILS_CATALOG,
  click_effects: CLICK_EFFECTS_CATALOG,
  avatars: AVATARS_CATALOG,
  avatar_frames: AVATAR_FRAMES_CATALOG,
};

export const ALL_SHOP_ITEMS: AnyShopItem[] = [
  ...TITLES_CATALOG,
  ...BADGES_CATALOG,
  ...UI_EFFECTS_CATALOG,
  ...SOUND_PACKS_CATALOG,
  ...BACKGROUNDS_CATALOG,
  ...TASK_EFFECTS_CATALOG,
  ...CURSOR_TRAILS_CATALOG,
  ...CLICK_EFFECTS_CATALOG,
  ...AVATARS_CATALOG,
  ...AVATAR_FRAMES_CATALOG,
];

export const SHOP_ITEM_MAP: ReadonlyMap<string, AnyShopItem> = new Map(
  ALL_SHOP_ITEMS.map((item) => [item.id, item])
);

const TITLE_MAP = new Map<string, TitleItem>(TITLES_CATALOG.map((i) => [i.id, i]));
const BADGE_MAP = new Map<string, BadgeItem>(BADGES_CATALOG.map((i) => [i.id, i]));
const UI_EFFECT_MAP = new Map<string, UiEffectItem>(UI_EFFECTS_CATALOG.map((i) => [i.id, i]));
const SOUND_PACK_MAP = new Map<string, SoundPackItem>(SOUND_PACKS_CATALOG.map((i) => [i.id, i]));
const BACKGROUND_MAP = new Map<string, BackgroundItem>(BACKGROUNDS_CATALOG.map((i) => [i.id, i]));
const TASK_EFFECT_MAP = new Map<string, TaskEffectItem>(TASK_EFFECTS_CATALOG.map((i) => [i.id, i]));
const CURSOR_TRAIL_MAP = new Map<string, CursorTrailItem>(
  CURSOR_TRAILS_CATALOG.map((i) => [i.id, i])
);
const CLICK_EFFECT_MAP = new Map<string, ClickEffectItem>(
  CLICK_EFFECTS_CATALOG.map((i) => [i.id, i])
);
const AVATAR_MAP = new Map<string, AvatarItem>(AVATARS_CATALOG.map((i) => [i.id, i]));
const AVATAR_FRAME_MAP = new Map<string, AvatarFrameItem>(
  AVATAR_FRAMES_CATALOG.map((i) => [i.id, i])
);

const V8_UI_EFFECT_MAP = new Map<string, UiEffectItem>(V8_UI_EFFECTS_CATALOG.map((i) => [i.id, i]));
const V8_TASK_EFFECT_MAP = new Map<string, TaskEffectItem>(
  V8_TASK_EFFECTS_CATALOG.map((i) => [i.id, i])
);
const V8_CURSOR_TRAIL_MAP = new Map<string, CursorTrailItem>(
  V8_CURSOR_TRAILS_CATALOG.map((i) => [i.id, i])
);
const V8_CLICK_EFFECT_MAP = new Map<string, ClickEffectItem>(
  V8_CLICK_EFFECTS_CATALOG.map((i) => [i.id, i])
);
const V8_ANIMATED_THEME_MAP = new Map<string, AnimatedThemeItem>(
  V8_ANIMATED_THEMES_CATALOG.map((i) => [i.id, i])
);

export const getShopItemById = (id?: string | null) =>
  id
    ? SHOP_ITEM_MAP.get(id) ??
      resolveV8BackgroundById(id) ??
      V8_UI_EFFECT_MAP.get(id) ??
      V8_CURSOR_TRAIL_MAP.get(id) ??
      V8_CLICK_EFFECT_MAP.get(id) ??
      V8_TASK_EFFECT_MAP.get(id)
    : undefined;
export const getCategoryItems = <C extends ShopCategoryId>(category: C): CatalogByCategoryMap[C] =>
  CATALOG_BY_CATEGORY[category];
export const getTitleById = (id?: string | null) => (id ? TITLE_MAP.get(id) : undefined);
export const getBadgeById = (id?: string | null) => (id ? BADGE_MAP.get(id) : undefined);
export const getUiEffectById = (id?: string | null) =>
  id ? UI_EFFECT_MAP.get(id) ?? V8_UI_EFFECT_MAP.get(id) : undefined;
export const getSoundPackById = (id?: string | null) => (id ? SOUND_PACK_MAP.get(id) : undefined);
export const getBackgroundById = (id?: string | null) =>
  id ? BACKGROUND_MAP.get(id) ?? resolveV8BackgroundById(id) : undefined;
export const getTaskEffectById = (id?: string | null) =>
  id ? TASK_EFFECT_MAP.get(id) ?? V8_TASK_EFFECT_MAP.get(id) : undefined;
export const getCursorTrailById = (id?: string | null) =>
  id ? CURSOR_TRAIL_MAP.get(id) ?? V8_CURSOR_TRAIL_MAP.get(id) : undefined;
export const getClickEffectById = (id?: string | null) =>
  id ? CLICK_EFFECT_MAP.get(id) ?? V8_CLICK_EFFECT_MAP.get(id) : undefined;
export const getAvatarById = (id?: string | null) => (id ? AVATAR_MAP.get(id) : undefined);
export const getAvatarFrameById = (id?: string | null) =>
  id ? AVATAR_FRAME_MAP.get(id) : undefined;

export const FREE_STARTER_ITEM_IDS: string[] = Array.from(
  new Set([
    ...ALL_SHOP_ITEMS.filter((i) => i.price === 0).map((i) => i.id),
    ...V8_BACKGROUNDS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
    ...V8_ANIMATED_THEMES_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
    ...V8_UI_EFFECTS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
    ...V8_CURSOR_TRAILS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
    ...V8_CLICK_EFFECTS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
    ...V8_TASK_EFFECTS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
  ])
);

export const DEFAULT_EQUIPPED_IDS: Record<EquipSlotKey, string> = {
  title: TITLES_CATALOG[0]?.id ?? 'title_hoc_gia_tre',
  badge: BADGES_CATALOG[0]?.id ?? 'badge_khoi_dau',
  ui_effect: UI_EFFECTS_CATALOG[0]?.id ?? 'ui_none',
  sound_pack: SOUND_PACKS_CATALOG[0]?.id ?? 'sound_classic',
  background: BACKGROUNDS_CATALOG[0]?.id ?? 'bg_none',
  task_effect: TASK_EFFECTS_CATALOG[0]?.id ?? 'task_confetti_classic',
  cursor_trail: CURSOR_TRAILS_CATALOG[0]?.id ?? 'cursor_none',
  click_effect: CLICK_EFFECTS_CATALOG[0]?.id ?? 'click_ripple_soft',
  avatar: AVATARS_CATALOG[0]?.id ?? 'avatar_hoc_sinh_01',
  avatar_frame: AVATAR_FRAMES_CATALOG[0]?.id ?? 'frame_none',
};

export const CATALOG_STATS: {
  totalItems: number;
  freeCount: number;
  byCategory: Record<ShopCategoryId, number>;
  byRarity: Record<Rarity, number>;
} = (() => {
  const byCategory: Record<ShopCategoryId, number> = {
    titles: TITLES_CATALOG.length,
    badges: BADGES_CATALOG.length,
    ui_effects: UI_EFFECTS_CATALOG.length,
    sound_packs: SOUND_PACKS_CATALOG.length,
    backgrounds: BACKGROUNDS_CATALOG.length,
    task_effects: TASK_EFFECTS_CATALOG.length,
    cursor_trails: CURSOR_TRAILS_CATALOG.length,
    click_effects: CLICK_EFFECTS_CATALOG.length,
    avatars: AVATARS_CATALOG.length,
    avatar_frames: AVATAR_FRAMES_CATALOG.length,
  };
  const byRarity: Record<Rarity, number> = {
    common: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
    mythic: 0,
    supreme: 0,
    limited: 0,
  };
  for (const item of ALL_SHOP_ITEMS) byRarity[item.rarity] += 1;
  return {
    totalItems: ALL_SHOP_ITEMS.length,
    freeCount: FREE_STARTER_ITEM_IDS.length,
    byCategory,
    byRarity,
  };
})();

export type V3ExtensionCategoryId =
  | 'banners'
  | 'chat_bubbles'
  | 'stickers'
  | 'pets'
  | 'bgm_packs'
  | 'animated_themes';

export type ExtendedShopCategoryId = ShopCategoryId | V3ExtensionCategoryId;

export type AnyV3ExtensionItem =
  | BannerItem
  | ChatBubbleItem
  | StickerPackItem
  | StudyPetItem
  | BgmPackItem
  | AnimatedThemeItem;

export type AnyCatalogItem = AnyShopItem | AnyV3ExtensionItem;

export interface V3CategoryMeta {
  id: V3ExtensionCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  equipSlot: 'banner' | 'chat_bubble' | 'stickers' | 'pet_id' | 'bgm_pack' | 'theme';
  icon: string;
}

export const V3_CATEGORY_META: Record<V3ExtensionCategoryId, V3CategoryMeta> = {
  banners: {
    id: 'banners',
    label: 'Ảnh bìa hồ sơ',
    shortLabel: 'Ảnh bìa',
    description: 'Khung nền hồ sơ sinh động hiển thị trên trang cá nhân và thẻ thành viên.',
    equipSlot: 'banner',
    icon: 'Image',
  },
  chat_bubbles: {
    id: 'chat_bubbles',
    label: 'Khung tin nhắn',
    shortLabel: 'Khung chat',
    description: 'Tạo dấu ấn riêng cho tin nhắn của bạn trong lớp học và kênh cộng đồng.',
    equipSlot: 'chat_bubble',
    icon: 'MessageSquare',
  },
  stickers: {
    id: 'stickers',
    label: 'Bộ nhãn dán',
    shortLabel: 'Nhãn dán',
    description: 'Nhãn dán học tập và khích lệ sinh động cho các buổi trao đổi nhóm.',
    equipSlot: 'stickers',
    icon: 'Smile',
  },
  pets: {
    id: 'pets',
    label: 'Thú cưng học tập',
    shortLabel: 'Thú cưng',
    description: 'Người bạn đồng hành lớn lên và tiến hóa cùng điểm kinh nghiệm học tập của bạn.',
    equipSlot: 'pet_id',
    icon: 'Heart',
  },
  bgm_packs: {
    id: 'bgm_packs',
    label: 'Nhạc nền tập trung',
    shortLabel: 'Nhạc nền',
    description: 'Không gian âm thanh học tập êm dịu giúp duy trì sự tập trung bền bỉ.',
    equipSlot: 'bgm_pack',
    icon: 'Music2',
  },
  animated_themes: {
    id: 'animated_themes',
    label: 'Hiệu ứng nền chủ đề',
    shortLabel: 'Nền động',
    description: 'Lớp chuyển động mượt mà tôn vinh không gian chủ đề và tự tắt khi giảm chuyển động.',
    equipSlot: 'theme',
    icon: 'Sparkles',
  },
};

export const V3_SHOP_CATEGORY_LIST: V3CategoryMeta[] = [
  V3_CATEGORY_META.pets,
  V3_CATEGORY_META.bgm_packs,
  V3_CATEGORY_META.banners,
  V3_CATEGORY_META.chat_bubbles,
  V3_CATEGORY_META.stickers,
  V3_CATEGORY_META.animated_themes,
];

export interface V3CatalogByCategoryMap {
  banners: BannerItem[];
  chat_bubbles: ChatBubbleItem[];
  stickers: StickerPackItem[];
  pets: StudyPetItem[];
  bgm_packs: BgmPackItem[];
  animated_themes: AnimatedThemeItem[];
}

export const V3_CATALOG_BY_CATEGORY: V3CatalogByCategoryMap = {
  banners: BANNERS_CATALOG,
  chat_bubbles: CHAT_BUBBLES_CATALOG,
  stickers: STICKERS_CATALOG,
  pets: PETS_CATALOG,
  bgm_packs: BGM_PACKS_CATALOG,
  animated_themes: ANIMATED_THEMES_CATALOG,
};

export const ALL_V3_EXTENSION_ITEMS: AnyV3ExtensionItem[] = [
  ...BANNERS_CATALOG,
  ...CHAT_BUBBLES_CATALOG,
  ...STICKERS_CATALOG,
  ...PETS_CATALOG,
  ...BGM_PACKS_CATALOG,
  ...ANIMATED_THEMES_CATALOG,
];

export const ALL_CATALOG_ITEMS: AnyCatalogItem[] = [
  ...ALL_SHOP_ITEMS,
  ...ALL_V3_EXTENSION_ITEMS,
];

export const V3_FREE_STARTER_ITEM_IDS: string[] = ALL_V3_EXTENSION_ITEMS.filter(
  (i) => i.price === 0
).map((i) => i.id);

export const ALL_FREE_STARTER_ITEM_IDS: string[] = [
  ...FREE_STARTER_ITEM_IDS,
  ...V3_FREE_STARTER_ITEM_IDS,
];

const BANNER_MAP = new Map<string, BannerItem>(BANNERS_CATALOG.map((i) => [i.id, i]));
const CHAT_BUBBLE_MAP = new Map<string, ChatBubbleItem>(CHAT_BUBBLES_CATALOG.map((i) => [i.id, i]));
const STICKER_PACK_MAP = new Map<string, StickerPackItem>(STICKERS_CATALOG.map((i) => [i.id, i]));
const PET_MAP = new Map<string, StudyPetItem>(PETS_CATALOG.map((i) => [i.id, i]));
const BGM_PACK_MAP = new Map<string, BgmPackItem>(BGM_PACKS_CATALOG.map((i) => [i.id, i]));
const ANIMATED_THEME_MAP = new Map<string, AnimatedThemeItem>(
  ANIMATED_THEMES_CATALOG.map((i) => [i.id, i])
);
const ALL_CATALOG_ITEM_MAP = new Map<string, AnyCatalogItem>(
  ALL_CATALOG_ITEMS.map((i) => [i.id, i])
);

export const getBannerById = (id?: string | null) => (id ? BANNER_MAP.get(id) : undefined);
export const getChatBubbleById = (id?: string | null) =>
  id ? CHAT_BUBBLE_MAP.get(id) : undefined;
export const getStickerPackById = (id?: string | null) =>
  id ? STICKER_PACK_MAP.get(id) : undefined;
export const getPetById = (id?: string | null) => (id ? PET_MAP.get(id) : undefined);
export const getBgmPackById = (id?: string | null) => (id ? BGM_PACK_MAP.get(id) : undefined);
export const getAnimatedThemeById = (id?: string | null) =>
  id ? ANIMATED_THEME_MAP.get(id) ?? V8_ANIMATED_THEME_MAP.get(id) : undefined;
export const getAnyCatalogItemById = (id?: string | null) =>
  id
    ? ALL_CATALOG_ITEM_MAP.get(id) ??
      resolveV8BackgroundById(id) ??
      V8_ANIMATED_THEME_MAP.get(id) ??
      V8_UI_EFFECT_MAP.get(id) ??
      V8_CURSOR_TRAIL_MAP.get(id) ??
      V8_CLICK_EFFECT_MAP.get(id) ??
      V8_TASK_EFFECT_MAP.get(id)
    : undefined;

export {
  V6_LIMITED_SHOWCASE,
  V6_THEME_COMBO_PACKS,
  V6_VOICE_PACKS,
  type LimitedShopShowcaseItem,
  type ThemeComboPack,
  type VoicePackCatalogItem,
} from './v6CatalogData';

export {
  CURATED_AVATAR_KEEP_IDS,
  CURATED_FX_KEEP_IDS,
  CURATED_PET_KEEP_IDS,
  CURATED_STICKER_KEEP_IDS,
  CURATED_V8_ALL_ITEMS,
  CURATED_V8_AVATAR_FRAMES,
  CURATED_V8_BADGES,
  CURATED_V8_BANNERS,
  CURATED_V8_CHAT_BUBBLES,
  CURATED_V8_TITLES,
  LEGACY_ITEM_MIGRATION_MAP,
  TIER_VISUAL_UNLOCKS_VI,
  getCuratedBadgeById,
  getCuratedBannerById,
  getCuratedChatBubbleById,
  getCuratedFrameById,
  getCuratedTitleById,
  getCuratedV8ItemById,
  isCuratedStorefrontItem,
  isCuratedV8CoreCategory,
  resolveCuratedItemId,
  type CuratedAvatarFrameSpec,
  type CuratedBadgeEmblemId,
  type CuratedBadgeSpec,
  type CuratedBannerSceneId,
  type CuratedBannerSpec,
  type CuratedChatBubbleSpec,
  type CuratedChatSurfaceStyle,
  type CuratedFrameGeometry,
  type CuratedFrameMotion,
  type CuratedTitlePillStyle,
  type CuratedTitleSpec,
  type CuratedV8ItemSpec,
} from './curatedV8Catalog';
