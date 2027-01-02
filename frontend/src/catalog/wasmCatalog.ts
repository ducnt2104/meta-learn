import { getWasmSync, isWasmMainReady, subscribeWasmMainReady } from '@/lib/wasmRuntime';
import type {
  AnyShopItem,
  AvatarAccessory,
  AvatarArchetype,
  AvatarEyeStyle,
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
  TitleStyle,
  UiEffectItem,
} from './types';
import type { Phase2ExpansionItem } from './shopTaxonomy';
import {
  CURATED_V8_AVATAR_FRAMES,
  CURATED_V8_BADGES,
  CURATED_V8_BANNERS,
  CURATED_V8_CHAT_BUBBLES,
  CURATED_V8_TITLES,
  type CuratedBannerSpec,
  type CuratedTitleSpec,
} from './curatedV8Catalog';
import {
  V8_ANIMATED_THEMES_CATALOG,
  V8_BACKGROUNDS_CATALOG,
  V8_CLICK_EFFECTS_CATALOG,
  V8_CURSOR_TRAILS_CATALOG,
  V8_TASK_EFFECTS_CATALOG,
  V8_UI_EFFECTS_CATALOG,
} from './v8VisualCatalog';
import {
  V9_AVATARS_CATALOG,
  V9_PETS_CATALOG,
  V9_STICKERS_CATALOG,
} from './v9CuratedCatalog';
import { DEFAULT_PET_STAGES } from './safeItemMapper';
import type { V9AvatarCatalogSpec } from '@/types/v9';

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
  price_mld?: number;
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
  price_mld?: number;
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
  price_mld?: number;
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
  price_mld?: number;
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

// =========================================================================
// Pure-TS Frame-1 Seed Adapters (NEVER empty when isWasmMainReady() === false!)
// =========================================================================

function mapArtStyleToArchetype(style: V9AvatarCatalogSpec['artStyle']): AvatarArchetype {
  switch (style) {
    case 'cyberpunk':
      return 'cyberpunk';
    case 'chibi':
      return 'chibi';
    case 'astronomy':
      return 'astronaut';
    case 'mascot':
      return 'mascot';
    case 'minimal':
      return 'geometric';
    case 'royal':
      return 'mythic';
    case 'ancient':
    case 'scholar':
    default:
      return 'scholar';
  }
}

function mapArtStyleToAccessory(style: V9AvatarCatalogSpec['artStyle']): AvatarAccessory {
  switch (style) {
    case 'cyberpunk':
      return 'visor';
    case 'royal':
      return 'crown';
    case 'astronomy':
      return 'halo';
    case 'scholar':
      return 'glasses';
    case 'ancient':
      return 'scarf';
    case 'chibi':
      return 'headphones';
    default:
      return 'none';
  }
}

function mapArtStyleToEye(style: V9AvatarCatalogSpec['artStyle']): AvatarEyeStyle {
  switch (style) {
    case 'cyberpunk':
      return 'visor_glow';
    case 'chibi':
      return 'star';
    case 'royal':
      return 'noble';
    case 'astronomy':
      return 'mystic';
    default:
      return 'bright';
  }
}

function seedV9Avatars(): AvatarItem[] {
  return V9_AVATARS_CATALOG.map((spec, idx) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: 'avatars',
    rarity: spec.rarity,
    price: spec.price,
    config: {
      archetype: mapArtStyleToArchetype(spec.artStyle),
      bgColors: [spec.colors[0], spec.colors[1]],
      skinOrCore: spec.colors[2],
      accent: spec.accent,
      hairOrCrown: spec.colors[1],
      accessory: mapArtStyleToAccessory(spec.artStyle),
      eyeStyle: mapArtStyleToEye(spec.artStyle),
      seed: idx + 1,
    },
  }));
}

function mapCuratedTitleStyle(spec: CuratedTitleSpec): TitleStyle {
  if (spec.rarity === 'supreme') return 'holographic';
  if (spec.rarity === 'mythic') return 'royal';
  if (spec.rarity === 'legendary') return 'fire';
  if (spec.pillStyle === 'aurora_ribbon') return 'aurora';
  if (spec.pillStyle === 'brushed_silver') return 'metallic';
  if (spec.pillStyle === 'cobalt_blueprint' || spec.pillStyle === 'logic_blade') return 'neon';
  return 'gradient';
}

function seedCuratedTitles(): TitleItem[] {
  return CURATED_V8_TITLES.map((spec) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: 'titles',
    rarity: spec.rarity,
    price: spec.price,
    config: {
      style: mapCuratedTitleStyle(spec),
      colors: [spec.colors[0], spec.colors[1], spec.colors[2]],
      glowColor: spec.glowColor,
      icon: spec.glyph,
      animSpeed: spec.rarity === 'supreme' ? 2.4 : spec.rarity === 'mythic' ? 3.0 : 3.8,
    },
  }));
}

function mapCuratedBannerStyle(spec: CuratedBannerSpec): BannerStyle {
  switch (spec.sceneId) {
    case 'blueprint_draft':
      return 'paper_grid';
    case 'lapis_waves':
    case 'jade_crystal_spring':
    case 'bioluminescent_coral':
    case 'emerald_cascade':
      return 'ocean_waves';
    case 'candlelit_library':
    case 'lofi_night_street':
      return 'warm_library';
    case 'kyoto_sakura':
    case 'autumn_maple_woods':
    case 'lavender_breeze_ridge':
      return 'sakura_drift';
    case 'polar_aurora':
      return 'aurora_ribbons';
    case 'neon_energy_waves':
    case 'quantum_horizon_grid':
      return 'cyber_grid';
    case 'misty_pine_ridge':
    case 'moonlit_lotus_lake':
      return 'forest_canopy';
    case 'gilded_observatory':
    case 'sovereign_meteor_rain':
      return 'nebula_stars';
    case 'solar_eclipse_horizon':
    case 'obsidian_dragon_domain':
      return 'solar_eclipse';
    case 'phoenix_rebirth_sky':
      return 'phoenix_embers';
    case 'primordial_galaxy_vista':
    case 'transcendent_cosmos_vista':
      return 'cosmic_prism';
    case 'academic_dawn':
    case 'dawn_clouds_drift':
    default:
      return 'sunrise_mesh';
  }
}

function seedCuratedBanners(): BannerItem[] {
  return CURATED_V8_BANNERS.map((spec) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: 'banners',
    rarity: spec.rarity,
    price: spec.price,
    price_mld: spec.priceMld,
    config: {
      style: mapCuratedBannerStyle(spec),
      colors: [spec.colors[0], spec.colors[1], spec.colors[2]],
      accent: spec.accent,
      textColor: spec.textColor,
      animated: true,
      speed: spec.rarity === 'supreme' ? 1.2 : 1.0,
    },
  }));
}

function seedCuratedFrames(): AvatarFrameItem[] {
  return CURATED_V8_AVATAR_FRAMES.map((spec) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: 'avatar_frames',
    rarity: spec.rarity,
    price: spec.price,
    config: {
      frameStyle: 'energy_ring',
      colors: [spec.colors[0], spec.colors[1], spec.colors[2]],
      speed: 1.0,
      glow: spec.rarity === 'supreme' || spec.rarity === 'mythic' ? 0.9 : 0.55,
    },
  }));
}

function seedCuratedBadges(): BadgeItem[] {
  return CURATED_V8_BADGES.map((spec) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: 'badges',
    rarity: spec.rarity,
    price: spec.price,
    config: {
      shape: 'shield',
      glyph: 'spark',
      primary: spec.colors[0],
      secondary: spec.colors[1],
      accent: spec.accent,
      shimmer: spec.rarity !== 'common',
    },
  }));
}

function seedCuratedChatBubbles(): ChatBubbleItem[] {
  return CURATED_V8_CHAT_BUBBLES.map((spec) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    category: 'chat_bubbles',
    rarity: spec.rarity,
    price: spec.price,
    price_mld: spec.priceMld,
    config: {
      style: 'clean',
      bgGradient: [spec.bgGradient[0], spec.bgGradient[1]],
      borderColor: spec.borderColor,
      textColor: spec.textColor,
      glowColor: spec.glowColor,
      animatedBorder: spec.rarity !== 'common',
    },
  }));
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

function mergeUniqueInPlace<T extends { id: string }>(target: T[], incoming: readonly T[]): boolean {
  if (!incoming || incoming.length === 0) return false;
  const existing = new Set<string>(target.map((item) => item.id));
  let mutated = false;
  for (const item of incoming) {
    if (!item || typeof item.id !== 'string' || !item.id) continue;
    if (!existing.has(item.id)) {
      existing.add(item.id);
      target.push(item);
      mutated = true;
    }
  }
  return mutated;
}

// =========================================================================
// Live Mutable Catalog Arrays — Hydrated Synchronously at Frame 1 + WASM Merge
// =========================================================================

export const TITLES_CATALOG: TitleItem[] = seedCuratedTitles();
export const BADGES_CATALOG: BadgeItem[] = seedCuratedBadges();
export const UI_EFFECTS_CATALOG: UiEffectItem[] = [...V8_UI_EFFECTS_CATALOG];
export const SOUND_PACKS_CATALOG: SoundPackItem[] = [];
export const BACKGROUNDS_CATALOG: BackgroundItem[] = [...V8_BACKGROUNDS_CATALOG];
export const TASK_EFFECTS_CATALOG: TaskEffectItem[] = [...V8_TASK_EFFECTS_CATALOG];
export const CURSOR_TRAILS_CATALOG: CursorTrailItem[] = [...V8_CURSOR_TRAILS_CATALOG];
export const CLICK_EFFECTS_CATALOG: ClickEffectItem[] = [...V8_CLICK_EFFECTS_CATALOG];
export const AVATARS_CATALOG: AvatarItem[] = seedV9Avatars();
export const AVATAR_FRAMES_CATALOG: AvatarFrameItem[] = seedCuratedFrames();

export const BANNERS_CATALOG: BannerItem[] = seedCuratedBanners();
export const CHAT_BUBBLES_CATALOG: ChatBubbleItem[] = seedCuratedChatBubbles();
export const STICKERS_CATALOG: StickerPackItem[] = V9_STICKERS_CATALOG.map((p) => ({
  ...p,
  config: {
    themeColor: p.config.themeColor,
    stickers: p.config.stickers.map((s) => ({ ...s })),
  },
}));
export const PETS_CATALOG: StudyPetItem[] = V9_PETS_CATALOG.map((p) => ({
  ...p,
  config: {
    ...p.config,
    stages: [...p.config.stages] as StudyPetConfig['stages'],
  },
}));
export const BGM_PACKS_CATALOG: BgmPackItem[] = [];
export const ANIMATED_THEMES_CATALOG: AnimatedThemeItem[] = [...V8_ANIMATED_THEMES_CATALOG];
export const CANONICAL_THEME_BACKDROP_PRESETS: Record<string, AnimatedThemeConfig> = {};
export const PHASE2_EXPANSION_ITEMS: Phase2ExpansionItem[] = [];
export const EXAM_SHOP_CATALOG: ExamShopCatalogEntry[] = [];

const hydrationListeners = new Set<() => void>();
let wasmHydrated = false;
let cachedSummary: WasmShopSummaryItem[] | null = null;

function notifyCatalogHydration(): void {
  for (const cb of hydrationListeners) {
    try {
      cb();
    } catch {
      // isolate subscriber errors
    }
  }
}

function hydrateFromWasmBundles(): boolean {
  if (wasmHydrated || !isWasmMainReady()) return false;
  const bundles = loadRawBundlesSafe();
  if (bundles.core.length === 0 && bundles.v3.length === 0) {
    return false;
  }

  let changed = false;
  changed =
    mergeUniqueInPlace(
      TITLES_CATALOG,
      bundles.core.filter((i): i is TitleItem => i.category === 'titles'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      BADGES_CATALOG,
      bundles.core.filter((i): i is BadgeItem => i.category === 'badges'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      UI_EFFECTS_CATALOG,
      bundles.core.filter((i): i is UiEffectItem => i.category === 'ui_effects'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      SOUND_PACKS_CATALOG,
      bundles.core.filter((i): i is SoundPackItem => i.category === 'sound_packs'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      BACKGROUNDS_CATALOG,
      bundles.core.filter((i): i is BackgroundItem => i.category === 'backgrounds'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      TASK_EFFECTS_CATALOG,
      bundles.core.filter((i): i is TaskEffectItem => i.category === 'task_effects'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      CURSOR_TRAILS_CATALOG,
      bundles.core.filter((i): i is CursorTrailItem => i.category === 'cursor_trails'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      CLICK_EFFECTS_CATALOG,
      bundles.core.filter((i): i is ClickEffectItem => i.category === 'click_effects'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      AVATARS_CATALOG,
      bundles.core.filter((i): i is AvatarItem => i.category === 'avatars'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      AVATAR_FRAMES_CATALOG,
      bundles.core.filter((i): i is AvatarFrameItem => i.category === 'avatar_frames'),
    ) || changed;

  changed =
    mergeUniqueInPlace(
      BANNERS_CATALOG,
      bundles.v3.filter((i): i is BannerItem => i.category === 'banners'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      CHAT_BUBBLES_CATALOG,
      bundles.v3.filter((i): i is ChatBubbleItem => i.category === 'chat_bubbles'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      STICKERS_CATALOG,
      bundles.v3.filter((i): i is StickerPackItem => i.category === 'stickers'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      PETS_CATALOG,
      bundles.v3.filter((i): i is StudyPetItem => i.category === 'pets'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      BGM_PACKS_CATALOG,
      bundles.v3.filter((i): i is BgmPackItem => i.category === 'bgm_packs'),
    ) || changed;
  changed =
    mergeUniqueInPlace(
      ANIMATED_THEMES_CATALOG,
      bundles.v3.filter((i): i is AnimatedThemeItem => i.category === 'animated_themes'),
    ) || changed;

  if (bundles.phase2.length > 0) {
    changed = mergeUniqueInPlace(PHASE2_EXPANSION_ITEMS, bundles.phase2) || changed;
  }
  if (bundles.exam.length > 0) {
    changed = mergeUniqueInPlace(EXAM_SHOP_CATALOG, bundles.exam) || changed;
  }
  for (const [k, v] of Object.entries(bundles.canonical_theme_backdrop_presets || {})) {
    if (!(k in CANONICAL_THEME_BACKDROP_PRESETS)) {
      CANONICAL_THEME_BACKDROP_PRESETS[k] = v;
      changed = true;
    }
  }

  wasmHydrated = true;
  cachedSummary = null;
  if (changed) {
    notifyCatalogHydration();
  }
  return changed;
}

// Hydrate synchronously right now if WASM is already ready (Node/Vitest or cached runtime),
// AND subscribe so real browsers automatically merge the full WASM catalog when streaming completes!
hydrateFromWasmBundles();
subscribeWasmMainReady((ready) => {
  if (ready) {
    hydrateFromWasmBundles();
  }
});

/**
 * Subscribe to catalog hydration events fired when async WASM bundles finish merging
 * into `TITLES_CATALOG`, `PETS_CATALOG`, `BGM_PACKS_CATALOG`, `SOUND_PACKS_CATALOG`, etc.
 */
export function subscribeCatalogHydration(cb: () => void): () => void {
  hydrationListeners.add(cb);
  return () => {
    hydrationListeners.delete(cb);
  };
}

export function isCatalogHydratedFromWasm(): boolean {
  return wasmHydrated;
}

export function getShopSummaryCatalog(): WasmShopSummaryItem[] {
  if (!cachedSummary) {
    if (!isWasmMainReady()) return [];
    try {
      cachedSummary = JSON.parse(
        getWasmSync().shop_get_catalog_summary_json(),
      ) as WasmShopSummaryItem[];
    } catch {
      return [];
    }
  }
  return cachedSummary;
}

export function resolvePetEvolutionStage(xp: number, pet?: StudyPetItem | null): PetEvolutionStage {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const stages =
    pet?.config?.stages && pet.config.stages.length > 0 ? pet.config.stages : DEFAULT_PET_STAGES;
  let current = stages[0];
  for (const st of stages) {
    if (safeXp >= st.minXp) current = st;
  }
  return current;
}
