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
  isCatalogHydratedFromWasm,
  resolvePetEvolutionStage,
  subscribeCatalogHydration,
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
  subscribeCatalogHydration,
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

export const ALL_SHOP_ITEMS: AnyShopItem[] = [];

const _SHOP_ITEM_MAP = new Map<string, AnyShopItem>();
export const SHOP_ITEM_MAP: ReadonlyMap<string, AnyShopItem> = _SHOP_ITEM_MAP;

const TITLE_MAP = new Map<string, TitleItem>();
const BADGE_MAP = new Map<string, BadgeItem>();
const UI_EFFECT_MAP = new Map<string, UiEffectItem>();
const SOUND_PACK_MAP = new Map<string, SoundPackItem>();
const BACKGROUND_MAP = new Map<string, BackgroundItem>();
const TASK_EFFECT_MAP = new Map<string, TaskEffectItem>();
const CURSOR_TRAIL_MAP = new Map<string, CursorTrailItem>();
const CLICK_EFFECT_MAP = new Map<string, ClickEffectItem>();
const AVATAR_MAP = new Map<string, AvatarItem>();
const AVATAR_FRAME_MAP = new Map<string, AvatarFrameItem>();

const V8_UI_EFFECT_MAP = new Map<string, UiEffectItem>(V8_UI_EFFECTS_CATALOG.map((i) => [i.id, i]));
const V8_TASK_EFFECT_MAP = new Map<string, TaskEffectItem>(
  V8_TASK_EFFECTS_CATALOG.map((i) => [i.id, i]),
);
const V8_CURSOR_TRAIL_MAP = new Map<string, CursorTrailItem>(
  V8_CURSOR_TRAILS_CATALOG.map((i) => [i.id, i]),
);
const V8_CLICK_EFFECT_MAP = new Map<string, ClickEffectItem>(
  V8_CLICK_EFFECTS_CATALOG.map((i) => [i.id, i]),
);
const V8_ANIMATED_THEME_MAP = new Map<string, AnimatedThemeItem>(
  V8_ANIMATED_THEMES_CATALOG.map((i) => [i.id, i]),
);

export const FREE_STARTER_ITEM_IDS: string[] = [];

export const DEFAULT_EQUIPPED_IDS: Record<EquipSlotKey, string> = {
  title: TITLES_CATALOG[0]?.id ?? 'v8_title_hoc_gia_tre',
  badge: BADGES_CATALOG[0]?.id ?? 'v8_badge_khoi_hanh',
  ui_effect: UI_EFFECTS_CATALOG[0]?.id ?? 'ui_tinh_gon_mac_dinh',
  sound_pack: SOUND_PACKS_CATALOG[0]?.id ?? 'sound_phim_co_blue',
  background: BACKGROUNDS_CATALOG[0]?.id ?? 'bg_luoi_suong_mai',
  task_effect: TASK_EFFECTS_CATALOG[0]?.id ?? 'task_phao_giay_vui',
  cursor_trail: CURSOR_TRAILS_CATALOG[0]?.id ?? 'trail_bui_sao_xanh',
  click_effect: CLICK_EFFECTS_CATALOG[0]?.id ?? 'click_vong_song_xanh',
  avatar: AVATARS_CATALOG[0]?.id ?? 'avatar_hoc_gia_lam_ngoc',
  avatar_frame: AVATAR_FRAMES_CATALOG[0]?.id ?? 'v8_frame_vong_bac_toi_gian',
};

export const CATALOG_STATS: {
  totalItems: number;
  freeCount: number;
  byCategory: Record<ShopCategoryId, number>;
  byRarity: Record<Rarity, number>;
} = {
  totalItems: 0,
  freeCount: 0,
  byCategory: {
    titles: 0,
    badges: 0,
    ui_effects: 0,
    sound_packs: 0,
    backgrounds: 0,
    task_effects: 0,
    cursor_trails: 0,
    click_effects: 0,
    avatars: 0,
    avatar_frames: 0,
  },
  byRarity: {
    common: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
    mythic: 0,
    supreme: 0,
    limited: 0,
  },
};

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

export const ALL_V3_EXTENSION_ITEMS: AnyV3ExtensionItem[] = [];
export const ALL_CATALOG_ITEMS: AnyCatalogItem[] = [];
export const V3_FREE_STARTER_ITEM_IDS: string[] = [];
export const ALL_FREE_STARTER_ITEM_IDS: string[] = [];

const BANNER_MAP = new Map<string, BannerItem>();
const CHAT_BUBBLE_MAP = new Map<string, ChatBubbleItem>();
const STICKER_PACK_MAP = new Map<string, StickerPackItem>();
const PET_MAP = new Map<string, StudyPetItem>();
const BGM_PACK_MAP = new Map<string, BgmPackItem>();
const ANIMATED_THEME_MAP = new Map<string, AnimatedThemeItem>();
const ALL_CATALOG_ITEM_MAP = new Map<string, AnyCatalogItem>();

function replaceMap<T extends { id: string }>(map: Map<string, T>, items: readonly T[]): void {
  map.clear();
  for (const item of items) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }
}

function replaceArrayInPlace<T>(target: T[], next: readonly T[]): void {
  target.length = 0;
  for (const item of next) {
    target.push(item);
  }
}

function rebuildCatalogIndices(): void {
  const nextShopItems: AnyShopItem[] = [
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
  replaceArrayInPlace(ALL_SHOP_ITEMS, nextShopItems);
  replaceMap(_SHOP_ITEM_MAP, ALL_SHOP_ITEMS);

  replaceMap(TITLE_MAP, TITLES_CATALOG);
  replaceMap(BADGE_MAP, BADGES_CATALOG);
  replaceMap(UI_EFFECT_MAP, UI_EFFECTS_CATALOG);
  replaceMap(SOUND_PACK_MAP, SOUND_PACKS_CATALOG);
  replaceMap(BACKGROUND_MAP, BACKGROUNDS_CATALOG);
  replaceMap(TASK_EFFECT_MAP, TASK_EFFECTS_CATALOG);
  replaceMap(CURSOR_TRAIL_MAP, CURSOR_TRAILS_CATALOG);
  replaceMap(CLICK_EFFECT_MAP, CLICK_EFFECTS_CATALOG);
  replaceMap(AVATAR_MAP, AVATARS_CATALOG);
  replaceMap(AVATAR_FRAME_MAP, AVATAR_FRAMES_CATALOG);

  const nextV3Items: AnyV3ExtensionItem[] = [
    ...BANNERS_CATALOG,
    ...CHAT_BUBBLES_CATALOG,
    ...STICKERS_CATALOG,
    ...PETS_CATALOG,
    ...BGM_PACKS_CATALOG,
    ...ANIMATED_THEMES_CATALOG,
  ];
  replaceArrayInPlace(ALL_V3_EXTENSION_ITEMS, nextV3Items);
  replaceArrayInPlace(ALL_CATALOG_ITEMS, [...ALL_SHOP_ITEMS, ...ALL_V3_EXTENSION_ITEMS]);

  replaceMap(BANNER_MAP, BANNERS_CATALOG);
  replaceMap(CHAT_BUBBLE_MAP, CHAT_BUBBLES_CATALOG);
  replaceMap(STICKER_PACK_MAP, STICKERS_CATALOG);
  replaceMap(PET_MAP, PETS_CATALOG);
  replaceMap(BGM_PACK_MAP, BGM_PACKS_CATALOG);
  replaceMap(ANIMATED_THEME_MAP, ANIMATED_THEMES_CATALOG);
  replaceMap(ALL_CATALOG_ITEM_MAP, ALL_CATALOG_ITEMS);

  const freeCore = Array.from(
    new Set([
      ...ALL_SHOP_ITEMS.filter((i) => i.price === 0).map((i) => i.id),
      ...V8_BACKGROUNDS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
      ...V8_ANIMATED_THEMES_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
      ...V8_UI_EFFECTS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
      ...V8_CURSOR_TRAILS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
      ...V8_CLICK_EFFECTS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
      ...V8_TASK_EFFECTS_CATALOG.filter((i) => i.price === 0).map((i) => i.id),
    ]),
  );
  const freeV3 = Array.from(
    new Set(ALL_V3_EXTENSION_ITEMS.filter((i) => i.price === 0).map((i) => i.id)),
  );
  replaceArrayInPlace(FREE_STARTER_ITEM_IDS, freeCore);
  replaceArrayInPlace(V3_FREE_STARTER_ITEM_IDS, freeV3);
  replaceArrayInPlace(ALL_FREE_STARTER_ITEM_IDS, Array.from(new Set([...freeCore, ...freeV3])));

  if (SOUND_PACKS_CATALOG[0]?.id) {
    DEFAULT_EQUIPPED_IDS.sound_pack = SOUND_PACKS_CATALOG[0].id;
  }

  CATALOG_STATS.byCategory = {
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
  CATALOG_STATS.byRarity = {
    common: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
    mythic: 0,
    supreme: 0,
    limited: 0,
  };
  for (const item of ALL_SHOP_ITEMS) {
    CATALOG_STATS.byRarity[item.rarity] = (CATALOG_STATS.byRarity[item.rarity] ?? 0) + 1;
  }
  CATALOG_STATS.totalItems = ALL_SHOP_ITEMS.length;
  CATALOG_STATS.freeCount = FREE_STARTER_ITEM_IDS.length;
}

// Build immediately at Frame 1 AND refresh automatically whenever async WASM hydrates!
rebuildCatalogIndices();
subscribeCatalogHydration(rebuildCatalogIndices);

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

export {
  PET_BREAKTHROUGH_COSTS,
  PRESET_SLOT_UNLOCK_COSTS_MLD,
  V9_AVATARS_CATALOG,
  V9_PETS_CATALOG,
  V9_PET_PRICE_MLD_MAP,
  V9_RARITY_PRICE_CURVE,
  V9_STICKERS_CATALOG,
  type V9PriceBracket,
} from './v9CuratedCatalog';

export {
  DEFAULT_PET_STAGES,
  FALLBACK_STUDY_PET,
  isGenericFallbackDescription,
  normalizeSafeRarity,
  safeNormalizeShopItem,
  safeResolvePetSpec,
  sanitizeShopDescription,
  type NormalizedSafeShopItem,
} from './safeItemMapper';

export {
  COLLECTION_RESONANCE_SETS,
  evaluateSetResonance,
  type ResonanceEquippedInput,
} from './setResonance';
