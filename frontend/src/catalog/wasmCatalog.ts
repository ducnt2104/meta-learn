import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';
import type {
  AnyShopItem,
  AvatarFrameItem,
  AvatarItem,
  BackgroundItem,
  BackgroundMode,
  BadgeItem,
  ClickEffectItem,
  CursorTrailItem,
  Rarity,
  SoundPackItem,
  TaskEffectItem,
  TitleItem,
  UiEffectItem,
} from './types';
import type { Phase2ExpansionItem } from './shopTaxonomy';

export type BannerStyle =
  | 'sunrise_mesh'
  | 'paper_grid'
  | 'ocean_waves'
  | 'warm_library'
  | 'sakura_drift'
  | 'aurora_ribbons'
  | 'cyber_grid'
  | 'forest_canopy'
  | 'nebula_stars'
  | 'solar_eclipse'
  | 'phoenix_embers'
  | 'cosmic_prism';

export interface BannerConfig {
  style: BannerStyle;
  colors: [string, string, string];
  accent: string;
  textColor: string;
  animated: boolean;
  speed: number;
}

export interface BannerItem {
  id: string;
  name: string;
  description: string;
  category: 'banners';
  rarity: Rarity;
  price: number;
  config: BannerConfig;
}

export type ChatBubbleStyle =
  | 'clean'
  | 'paper'
  | 'mint'
  | 'pastel'
  | 'glass_ice'
  | 'neon_border'
  | 'sakura'
  | 'synthwave'
  | 'aurora'
  | 'royal_gold'
  | 'galaxy'
  | 'mythic_prism';

export interface ChatBubbleConfig {
  style: ChatBubbleStyle;
  bgGradient: [string, string];
  borderColor: string;
  textColor: string;
  glowColor?: string;
  animatedBorder: boolean;
}

export interface ChatBubbleItem {
  id: string;
  name: string;
  description: string;
  category: 'chat_bubbles';
  rarity: Rarity;
  price: number;
  config: ChatBubbleConfig;
}

export interface StickerEntry {
  code: string;
  label: string;
  glyph: string;
  bg: string;
  accent: string;
}

export interface StickerPackConfig {
  themeColor: string;
  stickers: StickerEntry[];
}

export interface StickerPackItem {
  id: string;
  name: string;
  description: string;
  category: 'stickers';
  rarity: Rarity;
  price: number;
  config: StickerPackConfig;
}

export type PetSpecies =
  | 'owl'
  | 'cat'
  | 'squirrel'
  | 'arctic_fox'
  | 'crystal_turtle'
  | 'mini_bot'
  | 'star_unicorn'
  | 'phoenix'
  | 'jade_dragon'
  | 'cosmic_spirit';

export interface PetEvolutionStage {
  stage: 1 | 2 | 3 | 4;
  label: string;
  minXp: number;
  scale: number;
  auraGlow: boolean;
  titleSuffix: string;
}

export interface StudyPetConfig {
  species: PetSpecies;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  eyeColor: string;
  studyQuirk: string;
  stages: [PetEvolutionStage, PetEvolutionStage, PetEvolutionStage, PetEvolutionStage];
}

export interface StudyPetItem {
  id: string;
  name: string;
  description: string;
  category: 'pets';
  rarity: Rarity;
  price: number;
  config: StudyPetConfig;
}

export type BgmEngineMode =
  | 'rain'
  | 'forest'
  | 'lofi'
  | 'ocean'
  | 'cafe'
  | 'piano'
  | 'zen_chime'
  | 'dan_tranh'
  | 'synthwave'
  | 'aurora_pad'
  | 'deep_space'
  | 'cosmic_symphony';

export interface BgmPackConfig {
  mode: BgmEngineMode;
  bpm: number;
  rootFreq: number;
  scaleRatios: number[];
  noiseType: 'none' | 'pink' | 'brown' | 'ocean';
  filterFreq: number;
  padWave: OscillatorType;
  accentColor: string;
}

export interface BgmPackItem {
  id: string;
  name: string;
  description: string;
  category: 'bgm_packs';
  rarity: Rarity;
  price: number;
  config: BgmPackConfig;
}

export interface AnimatedThemeConfig {
  mode: BackgroundMode;
  palette: [string, string, string];
  density: number;
  speed: number;
  opacity: number;
  reducedMotionFallback: string;
}

export interface AnimatedThemeItem {
  id: string;
  name: string;
  description: string;
  category: 'animated_themes';
  rarity: Rarity;
  price: number;
  config: AnimatedThemeConfig;
}

export interface ExamShopCatalogEntry {
  id: string;
  category: string;
  name: string;
  description: string;
  price_mlc: number;
  rarity: Rarity;
  skin_key: string;
  preview_colors: string[];
  sort_order: number;
  is_active: boolean;
}

export interface WasmShopSummaryItem {
  index: number;
  id: string;
  name: string;
  description: string;
  category: string;
  main_tab: string;
  mega_group: string;
  bundle: string;
  rarity: Rarity;
  price: number;
  style: string;
  styles: string[];
  engine: string;
  colors: string[];
  is_free: boolean;
  skin_key?: string;
  is_dark?: boolean;
  sort_order: number;
}

interface RawBundlesPayload {
  core: AnyShopItem[];
  v3: Array<
    BannerItem | ChatBubbleItem | StickerPackItem | StudyPetItem | BgmPackItem | AnimatedThemeItem
  >;
  phase2: Phase2ExpansionItem[];
  exam: ExamShopCatalogEntry[];
  canonical_theme_backdrop_presets: Record<string, AnimatedThemeConfig>;
}

function createEmptyFallbackBundles(): RawBundlesPayload {
  return {
    core: [],
    v3: [],
    phase2: [],
    exam: [],
    canonical_theme_backdrop_presets: {},
  };
}

function loadRawBundlesSafe(): RawBundlesPayload {
  if (!isWasmMainReady()) return createEmptyFallbackBundles();
  try {
    return JSON.parse(getWasmSync().shop_export_full_bundles_json()) as RawBundlesPayload;
  } catch (err) {
    console.warn('[MetaLearn] Shop catalog fallback active:', err);
    return createEmptyFallbackBundles();
  }
}

const BUNDLES: RawBundlesPayload = loadRawBundlesSafe();

let cachedSummary: WasmShopSummaryItem[] | null = null;
export function getShopSummaryCatalog(): WasmShopSummaryItem[] {
  if (!cachedSummary) {
    if (!isWasmMainReady()) return [];
    try {
      cachedSummary = JSON.parse(
        getWasmSync().shop_get_catalog_summary_json()
      ) as WasmShopSummaryItem[];
    } catch {
      return [];
    }
  }
  return cachedSummary;
}

export const TITLES_CATALOG = BUNDLES.core.filter((i): i is TitleItem => i.category === 'titles');
export const BADGES_CATALOG = BUNDLES.core.filter((i): i is BadgeItem => i.category === 'badges');
export const UI_EFFECTS_CATALOG = BUNDLES.core.filter(
  (i): i is UiEffectItem => i.category === 'ui_effects'
);
export const SOUND_PACKS_CATALOG = BUNDLES.core.filter(
  (i): i is SoundPackItem => i.category === 'sound_packs'
);
export const BACKGROUNDS_CATALOG = BUNDLES.core.filter(
  (i): i is BackgroundItem => i.category === 'backgrounds'
);
export const TASK_EFFECTS_CATALOG = BUNDLES.core.filter(
  (i): i is TaskEffectItem => i.category === 'task_effects'
);
export const CURSOR_TRAILS_CATALOG = BUNDLES.core.filter(
  (i): i is CursorTrailItem => i.category === 'cursor_trails'
);
export const CLICK_EFFECTS_CATALOG = BUNDLES.core.filter(
  (i): i is ClickEffectItem => i.category === 'click_effects'
);
export const AVATARS_CATALOG = BUNDLES.core.filter(
  (i): i is AvatarItem => i.category === 'avatars'
);
export const AVATAR_FRAMES_CATALOG = BUNDLES.core.filter(
  (i): i is AvatarFrameItem => i.category === 'avatar_frames'
);

export const BANNERS_CATALOG = BUNDLES.v3.filter(
  (i): i is BannerItem => i.category === 'banners'
);
export const CHAT_BUBBLES_CATALOG = BUNDLES.v3.filter(
  (i): i is ChatBubbleItem => i.category === 'chat_bubbles'
);
export const STICKERS_CATALOG = BUNDLES.v3.filter(
  (i): i is StickerPackItem => i.category === 'stickers'
);
export const PETS_CATALOG = BUNDLES.v3.filter((i): i is StudyPetItem => i.category === 'pets');
export const BGM_PACKS_CATALOG = BUNDLES.v3.filter(
  (i): i is BgmPackItem => i.category === 'bgm_packs'
);
export const ANIMATED_THEMES_CATALOG = BUNDLES.v3.filter(
  (i): i is AnimatedThemeItem => i.category === 'animated_themes'
);
export const CANONICAL_THEME_BACKDROP_PRESETS: Record<string, AnimatedThemeConfig> =
  BUNDLES.canonical_theme_backdrop_presets;
export const PHASE2_EXPANSION_ITEMS: Phase2ExpansionItem[] = BUNDLES.phase2;
export const EXAM_SHOP_CATALOG: ExamShopCatalogEntry[] = BUNDLES.exam;

export function resolvePetEvolutionStage(xp: number, pet: StudyPetItem): PetEvolutionStage {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  let current = pet.config.stages[0];
  for (const st of pet.config.stages) {
    if (safeXp >= st.minXp) current = st;
  }
  return current;
}
