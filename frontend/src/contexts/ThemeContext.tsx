import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';
import {
  applyShopThemeCssVars,
  clearShopThemeCssVars,
  isShopCustomThemeId,
  resolveShopThemePalette,
  type ShopThemePaletteSpec,
} from '@/effects/shopThemePalettes';
import { api, getAuthToken } from '@/lib/api';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

/** 5 Curated v8 Learning Themes — always free, unmistakable palettes, zero dark-mode bleed. */
export type LearningThemeId =
  | 'midnight_focus'
  | 'academic_paper'
  | 'forest_calm'
  | 'warm_amber'
  | 'high_contrast';

export type LegacyCanonicalThemeId =
  | 'light'
  | 'dark'
  | 'paper'
  | 'high-contrast'
  | 'glass-ice'
  | 'cyberpunk'
  | 'synthwave'
  | 'bento-pastel'
  | 'nord'
  | 'tokyo-night'
  | 'dracula'
  | 'catppuccin'
  | 'cattien'
  | 'ocean'
  | 'nebula'
  | 'eclipse'
  | 'tet'
  | 'xmas'
  | 'mid-autumn'
  | 'sakura';

export type CanonicalThemeId = LegacyCanonicalThemeId | LearningThemeId;

/** Preserves `'festive'`, `'forest'`, and `'sunset'` legacy aliases transparently. */
export type ThemeId = CanonicalThemeId | 'festive' | 'forest' | 'sunset';
export type ThemeCategory = 'basic' | 'modern' | 'nature' | 'seasonal';
export type BorderRadiusMode = 'sharp' | 'rounded' | 'pill';
export type FestiveVariant = 'tet' | 'xmas';
export type FontScaleLevel = 'sm' | 'md' | 'lg' | 'xl';
export type FontFamilyOption = 'inter' | 'lexend' | 'serif' | 'mono';
export type PerformanceMode = 'high' | 'balanced' | 'eco';

export interface EffectBudget {
  maxParticles: number;
  enable3D: boolean;
  enableHeavyShaders: boolean;
  targetFps: number;
}

export interface PerformanceModeMeta {
  id: PerformanceMode;
  label: string;
  hint: string;
}

export const PERFORMANCE_MODE_OPTIONS: PerformanceModeMeta[] = [
  { id: 'high', label: 'Cao', hint: 'Đầy đủ hiệu ứng mượt mà và sinh động' },
  { id: 'balanced', label: 'Cân bằng', hint: 'Mượt mà, tối ưu hiệu năng & pin' },
  { id: 'eco', label: 'Tiết kiệm', hint: 'Giảm chuyển động, tắt hạt nặng' },
];

export const PERFORMANCE_MODE_KEY = 'metalearn_perf_mode';
export const THEME_SETTINGS_STORAGE_KEY = 'metalearn_settings';
export const LEGACY_THEME_STORAGE_KEY = 'metalearn_theme';

export function computeEffectBudget(
  mode: PerformanceMode,
  effectiveReducedMotion: boolean
): EffectBudget {
  if (isWasmMainReady()) {
    try {
      return JSON.parse(
        getWasmSync().compute_effect_budget_json(mode, effectiveReducedMotion)
      ) as EffectBudget;
    } catch {
      // fall through
    }
  }
  if (effectiveReducedMotion || mode === 'eco') {
    return { maxParticles: 0, enable3D: false, enableHeavyShaders: false, targetFps: 30 };
  }
  if (mode === 'high') {
    return { maxParticles: 160, enable3D: true, enableHeavyShaders: true, targetFps: 60 };
  }
  return { maxParticles: 48, enable3D: true, enableHeavyShaders: false, targetFps: 60 };
}

/** Backwards-compatible aliases */
export type ColorMode = 'light' | 'dark' | 'system';
export type ThemePack = 'default' | 'xmas' | 'tet';
export type LineHeightOption = 'compact' | 'normal' | 'relaxed';
export type ThemeMode = ThemeId;

export interface ThemeMeta {
  id: CanonicalThemeId;
  label: string;
  shortLabel: string;
  description: string;
  category: ThemeCategory;
  free: boolean;
  coinPrice: number;
  isDark: boolean;
  swatches: [string, string, string];
}

export interface CuratedLearningThemeMeta {
  id: LearningThemeId;
  aliases: readonly string[];
  backendSyncAlias: LegacyCanonicalThemeId;
  label: string;
  shortLabel: string;
  description: string;
  isDark: boolean;
  swatches: [string, string, string];
}

export const CURATED_LEARNING_THEMES: readonly CuratedLearningThemeMeta[] = [
  {
    id: 'midnight_focus',
    aliases: ['dark'],
    backendSyncAlias: 'dark',
    label: 'Tối Tập Trung',
    shortLabel: 'Tối Tập Trung',
    description: 'Nền đá obsidian sâu dịu mắt, điểm nhấn xanh chàm tập trung cao.',
    isDark: true,
    swatches: ['#0A0E17', '#121826', '#6366F1'],
  },
  {
    id: 'academic_paper',
    aliases: ['light'],
    backendSyncAlias: 'light',
    label: 'Sáng Giấy Học Thuật',
    shortLabel: 'Giấy Sáng',
    description: 'Nền giấy ngà ấm sáng thoáng, thẻ trắng sắc nét cùng xanh học thuật.',
    isDark: false,
    swatches: ['#FAF8F4', '#FFFFFF', '#2563EB'],
  },
  {
    id: 'forest_calm',
    aliases: ['forest'],
    backendSyncAlias: 'cattien',
    label: 'Rừng Sâu Dịu Mắt',
    shortLabel: 'Rừng Sâu',
    description: 'Xanh thông trầm tự nhiên giúp dịu mắt suốt phiên học dài.',
    isDark: true,
    swatches: ['#0D1914', '#14261E', '#10B981'],
  },
  {
    id: 'warm_amber',
    aliases: ['sunset'],
    backendSyncAlias: 'paper',
    label: 'Hoàng Hôn Ấm',
    shortLabel: 'Hoàng Hôn',
    description: 'Tông nâu hổ phách ấm áp hạn chế ánh sáng xanh khi đọc buổi tối.',
    isDark: true,
    swatches: ['#1A1310', '#261C17', '#F59E0B'],
  },
  {
    id: 'high_contrast',
    aliases: [],
    backendSyncAlias: 'high-contrast',
    label: 'Tương Phản Cao',
    shortLabel: 'Tương Phản',
    description: 'Nền đen tuyền, chữ trắng rõ nét với viền nổi bật chuẩn dễ đọc tối đa.',
    isDark: true,
    swatches: ['#000000', '#0D0D0D', '#38BDF8'],
  },
];

export const CURATED_LEARNING_THEME_IDS: ReadonlySet<LearningThemeId> = new Set(
  CURATED_LEARNING_THEMES.map((t) => t.id)
);

const CURATED_THEME_MAP: ReadonlyMap<LearningThemeId, CuratedLearningThemeMeta> = new Map(
  CURATED_LEARNING_THEMES.map((t) => [t.id, t])
);

const CURATED_ALIAS_TO_ID: Readonly<Record<string, LearningThemeId>> = {
  forest: 'forest_calm',
  sunset: 'warm_amber',
};

export function isCuratedLearningTheme(id?: string | null): id is LearningThemeId {
  if (!id) return false;
  const bare = normalizeThemeKey(id);
  return CURATED_LEARNING_THEME_IDS.has(bare as LearningThemeId);
}

export function isCuratedThemeActive(activeTheme: string, curatedId: LearningThemeId): boolean {
  if (activeTheme === curatedId) return true;
  const meta = CURATED_THEME_MAP.get(curatedId);
  return Boolean(meta && meta.aliases.includes(activeTheme));
}

export const THEME_CATEGORY_LABELS: Record<ThemeCategory, string> = {
  basic: 'Cơ bản',
  modern: 'Hiện đại',
  nature: 'Thiên nhiên & Nghệ thuật',
  seasonal: 'Theo Mùa & Lễ Hội',
};

export interface BorderRadiusMeta {
  id: BorderRadiusMode;
  label: string;
  hint: string;
}

export const BORDER_RADIUS_OPTIONS: BorderRadiusMeta[] = [
  { id: 'sharp', label: 'Sắc cạnh', hint: 'Góc vuông hiện đại (4px)' },
  { id: 'rounded', label: 'Bo chuẩn', hint: 'Cân bằng, dễ nhìn (12px)' },
  { id: 'pill', label: 'Bo mềm', hint: 'Mềm mại, thân thiện (24px)' },
];

/** Complete 20-item legacy + shop catalog (keeps 1:1 parity even without WASM). */
const COMPLETE_LEGACY_THEME_CATALOG: ThemeMeta[] = [
  {
    id: 'light',
    label: 'Sáng Giấy Học Thuật',
    shortLabel: 'Giấy Sáng',
    description: 'Nền giấy ngà sáng thoáng, sắc nét tối ưu cho học ban ngày.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#FAF8F4', '#FFFFFF', '#2563EB'],
  },
  {
    id: 'dark',
    label: 'Tối Tập Trung',
    shortLabel: 'Tối Tập Trung',
    description: 'Nền obsidian sâu dịu mắt, tối ưu tập trung cho phiên học ban đêm.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: true,
    swatches: ['#0A0E17', '#121826', '#6366F1'],
  },
  {
    id: 'paper',
    label: 'Giấy Đọc Sách',
    shortLabel: 'Giấy sách',
    description: 'Sắc giấy ngà ấm giảm ánh sáng xanh khi đọc tài liệu dài.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#F7F2E7', '#FFFDF8', '#9A3412'],
  },
  {
    id: 'high-contrast',
    label: 'Tương Phản Cao (Cổ điển)',
    shortLabel: 'Tương phản',
    description: 'Chuẩn dễ đọc tối đa với viền rõ và độ tương phản mạnh.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#FFFFFF', '#000000', '#002B99'],
  },
  {
    id: 'glass-ice',
    label: 'Băng Giá Thanh Khiết',
    shortLabel: 'Băng Giá',
    description: 'Sắc lam băng thanh khiết kết hợp không gian tươi mới.',
    category: 'modern',
    free: false,
    coinPrice: 250,
    isDark: false,
    swatches: ['#E8F3FC', '#F7FBFF', '#0284C7'],
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk Neon',
    shortLabel: 'Cyberpunk',
    description: 'Tương lai rực rỡ với hồng neon và xanh điện quang sắc nét.',
    category: 'modern',
    free: false,
    coinPrice: 450,
    isDark: true,
    swatches: ['#090614', '#DB2777', '#06B6D4'],
  },
  {
    id: 'synthwave',
    label: 'Synthwave 80s',
    shortLabel: 'Synthwave',
    description: 'Hoài niệm thập niên 80 với tím hoàng hôn và cam rực rỡ.',
    category: 'modern',
    free: false,
    coinPrice: 400,
    isDark: true,
    swatches: ['#140B29', '#C026D3', '#F97316'],
  },
  {
    id: 'bento-pastel',
    label: 'Bento Pastel',
    shortLabel: 'Bento Pastel',
    description: 'Sắc tím oải hương và bạc hà nhẹ nhàng đầy cảm hứng.',
    category: 'modern',
    free: false,
    coinPrice: 200,
    isDark: false,
    swatches: ['#FAF6FF', '#7C3AED', '#14B8A6'],
  },
  {
    id: 'nord',
    label: 'Nord Bắc Âu',
    shortLabel: 'Nord',
    description: 'Tông xám băng Bắc Âu tối giản, êm dịu cho học tập.',
    category: 'modern',
    free: false,
    coinPrice: 300,
    isDark: true,
    swatches: ['#2E3440', '#3B4252', '#88C0D0'],
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    shortLabel: 'Tokyo Night',
    description: 'Sắc đêm Tokyo hiện đại với lam sáng và tím dịu mắt.',
    category: 'modern',
    free: false,
    coinPrice: 350,
    isDark: true,
    swatches: ['#1A1B26', '#24283B', '#7AA2F7'],
  },
  {
    id: 'dracula',
    label: 'Dracula',
    shortLabel: 'Dracula',
    description: 'Bảng màu tối huyền thoại với tím hoa cà và hồng sắc nét.',
    category: 'modern',
    free: false,
    coinPrice: 350,
    isDark: true,
    swatches: ['#282A36', '#BD93F9', '#FF79C6'],
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin Mocha',
    shortLabel: 'Catppuccin',
    description: 'Tông tối pastel dịu ngọt, cân bằng hài hòa cho mắt.',
    category: 'modern',
    free: false,
    coinPrice: 350,
    isDark: true,
    swatches: ['#1E1E2E', '#CBA6F7', '#74C7EC'],
  },
  {
    id: 'cattien',
    label: 'Rừng Nhiệt Đới — Đại ngàn Cát Tiên',
    shortLabel: 'Cát Tiên',
    description: 'Xanh rừng ngọc & hổ phách ấm áp lấy cảm hứng từ thiên nhiên.',
    category: 'nature',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#F2F7F4', '#065F46', '#D97706'],
  },
  {
    id: 'ocean',
    label: 'Đại Dương Sâu',
    shortLabel: 'Đại Dương',
    description: 'Xanh lam học thuật mát mẻ giúp giữ tập trung cao độ.',
    category: 'nature',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#F1F7FC', '#0369A1', '#0D9488'],
  },
  {
    id: 'nebula',
    label: 'Vũ Trụ Tinh Vân',
    shortLabel: 'Tinh Vân',
    description: 'Chiều sâu ngân hà cùng dải tinh vân tím và ánh lam cực quang.',
    category: 'nature',
    free: false,
    coinPrice: 500,
    isDark: true,
    swatches: ['#0A0618', '#7C3AED', '#22D3EE'],
  },
  {
    id: 'eclipse',
    label: 'Nhật Thực Vàng Đen',
    shortLabel: 'Nhật Thực',
    description: 'Đen huyền bí kết hợp hào quang vàng kim sang trọng.',
    category: 'nature',
    free: false,
    coinPrice: 600,
    isDark: true,
    swatches: ['#08080A', '#D97706', '#FBBF24'],
  },
  {
    id: 'tet',
    label: 'Tết Nguyên Đán',
    shortLabel: 'Tết',
    description: 'Đỏ son may mắn và vàng mai rực rỡ chào đón năm mới.',
    category: 'seasonal',
    free: false,
    coinPrice: 300,
    isDark: false,
    swatches: ['#FFFAF3', '#B91C1C', '#F59E0B'],
  },
  {
    id: 'xmas',
    label: 'Giáng Sinh Tuyết Rơi',
    shortLabel: 'Giáng Sinh',
    description: 'Xanh thông mùa đông ấm cúng điểm sắc đỏ lễ hội.',
    category: 'seasonal',
    free: false,
    coinPrice: 300,
    isDark: false,
    swatches: ['#F3FAF6', '#166534', '#B91C1C'],
  },
  {
    id: 'mid-autumn',
    label: 'Trung Thu Đêm Trăng',
    shortLabel: 'Trung Thu',
    description: 'Bầu trời thu thẫm sâu rực ánh trăng rằm và đèn lồng vàng.',
    category: 'seasonal',
    free: false,
    coinPrice: 350,
    isDark: true,
    swatches: ['#0D1326', '#D97706', '#EF4444'],
  },
  {
    id: 'sakura',
    label: 'Hoa Anh Đào Mùa Xuân',
    shortLabel: 'Hoa Anh Đào',
    description: 'Hồng phấn thanh tao của sắc hoa anh đào đầu xuân.',
    category: 'seasonal',
    free: false,
    coinPrice: 300,
    isDark: false,
    swatches: ['#FFF5F8', '#DB2777', '#F472B6'],
  },
];

export const THEME_CATALOG: ThemeMeta[] = COMPLETE_LEGACY_THEME_CATALOG;

export const FREE_THEME_IDS: ReadonlySet<CanonicalThemeId> = new Set(
  THEME_CATALOG.filter((t) => t.free).map((t) => t.id)
);

export const DARK_THEME_IDS: ReadonlySet<CanonicalThemeId> = new Set(
  THEME_CATALOG.filter((t) => t.isDark).map((t) => t.id)
);

const LEGACY_CANONICAL_SET: ReadonlySet<string> = new Set(THEME_CATALOG.map((t) => t.id));
const THEME_META_BY_ID: ReadonlyMap<CanonicalThemeId, ThemeMeta> = new Map([
  ...THEME_CATALOG.map((t) => [t.id, t] as const),
  ...CURATED_LEARNING_THEMES.map(
    (t) =>
      [
        t.id,
        {
          id: t.id,
          label: t.label,
          shortLabel: t.shortLabel,
          description: t.description,
          category: 'basic' as ThemeCategory,
          free: true,
          coinPrice: 0,
          isDark: t.isDark,
          swatches: t.swatches,
        },
      ] as const
  ),
]);

export function isPhase2ThemeId(id?: string | null): boolean {
  if (!id) return false;
  const bare = id.startsWith('theme:') ? id.slice(6) : id;
  return bare.startsWith('theme_p2_') || isPhase2ItemId(bare);
}

export function isAnyCustomShopThemeId(id?: string | null): boolean {
  return isPhase2ThemeId(id) || isShopCustomThemeId(id);
}

function resolveAnyShopPalette(
  id: string,
  overrideColors?: [string, string, string],
): ShopThemePaletteSpec {
  if (isPhase2ThemeId(id) && !overrideColors) {
    const p2 = resolvePhase2VisualMeta(id);
    return resolveShopThemePalette(id, p2.colors);
  }
  return resolveShopThemePalette(id, overrideColors);
}

export const THEME_SELECTED_EVENT = 'metalearn:theme-selected';

function notifyThemeSelected(themeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(THEME_SELECTED_EVENT, { detail: { themeId } }));
  } catch {
    // ignore in non-DOM test envs
  }
}

export function normalizeThemeKey(id: string): string {
  return id.startsWith('theme:') ? id.slice(6) : id;
}

export function resolveCanonicalThemeId(
  theme: ThemeId | string | undefined,
  festiveVariant: FestiveVariant = 'tet'
): CanonicalThemeId {
  if (!theme) return 'light';
  const trimmed = String(theme).trim();
  if (!trimmed) return 'light';
  const bare = normalizeThemeKey(trimmed);

  if (bare === 'festive') return festiveVariant;
  if (CURATED_LEARNING_THEME_IDS.has(bare as LearningThemeId)) {
    return bare as LearningThemeId;
  }
  if (bare in CURATED_ALIAS_TO_ID) {
    return CURATED_ALIAS_TO_ID[bare];
  }
  if (LEGACY_CANONICAL_SET.has(bare)) {
    return bare as LegacyCanonicalThemeId;
  }
  if (isAnyCustomShopThemeId(bare)) {
    const pal = resolveAnyShopPalette(bare);
    return pal.isDark ? 'dark' : 'light';
  }
  return 'light';
}

export function isThemeDark(
  theme: ThemeId | string,
  highContrastDark = false,
  festiveVariant: FestiveVariant = 'tet'
): boolean {
  const canonical = resolveCanonicalThemeId(theme, festiveVariant);
  if (canonical === 'high-contrast') return Boolean(highContrastDark);
  const curated = CURATED_THEME_MAP.get(canonical as LearningThemeId);
  if (curated) return curated.isDark;
  return DARK_THEME_IDS.has(canonical);
}

export function getThemeMeta(
  theme: ThemeId | string,
  festiveVariant: FestiveVariant = 'tet'
): ThemeMeta {
  const canonical = resolveCanonicalThemeId(theme, festiveVariant);
  return THEME_META_BY_ID.get(canonical) || THEME_CATALOG[0];
}

export interface FontScaleMeta {
  id: FontScaleLevel;
  label: string;
  bodyPx: number;
  readingPx: number;
  hint: string;
}

export const FONT_SCALE_OPTIONS: FontScaleMeta[] = [
  { id: 'sm', label: 'Nhỏ', bodyPx: 15, readingPx: 16, hint: '15px / Đề 16px' },
  { id: 'md', label: 'Chuẩn', bodyPx: 16, readingPx: 17.5, hint: '16px / Đề 17.5px' },
  { id: 'lg', label: 'Lớn', bodyPx: 18, readingPx: 19.5, hint: '18px / Đề 19.5px' },
  { id: 'xl', label: 'Rất lớn', bodyPx: 20, readingPx: 22, hint: '20px / Đề 22px' },
];

export interface AppearanceSettings {
  theme: ThemeId;
  /** Optional Phase 2 expansion theme ID (`theme:theme_p2_*`) applied on top of its dark/light base. */
  customThemeId?: string | null;
  festiveVariant: FestiveVariant;
  highContrastDark: boolean;
  borderRadius: BorderRadiusMode;
  fontScale: FontScaleLevel;
  fontFamily: FontFamilyOption;
  reduceMotion: boolean;
  lowSpecMode: boolean;
  showFocusBar: boolean;
  /** v9.0 Live dynamic background visibility opacity (0.35 .. 1.0, default 0.82). */
  liveBgOpacity: number;
  /** v9.0 Glass surface readability opacity (0.55 .. 0.95, default 0.78). */
  glassScrimStrength: number;
  /** Backwards-compatible derived fields */
  colorMode: ColorMode;
  themePack: ThemePack;
  fontSize: number;
  lineHeight: LineHeightOption;
}

export interface ThemeContextValue {
  settings: AppearanceSettings;
  updateSettings: (partial: Partial<AppearanceSettings>) => void;
  resetSettings: () => void;
  /** Currently rendered theme on DOM (previewTheme when active, else persistedTheme). */
  activeTheme: CanonicalThemeId;
  activeThemeMeta: ThemeMeta;
  /** Owned/persisted theme stored in settings (never mutated by ephemeral preview). */
  persistedTheme: CanonicalThemeId;
  /** RAM-only temporary preview theme (never written to localStorage or API). */
  previewTheme: CanonicalThemeId | null;
  /** Active Phase 2 custom theme ID (preview if active, else persisted). */
  activeCustomThemeId: string | null;
  /** Persisted Phase 2 custom theme ID (never mutated by ephemeral preview). */
  persistedCustomThemeId: string | null;
  /** RAM-only temporary preview for Phase 2 custom themes (`theme:theme_p2_*`). */
  previewCustomThemeId: string | null;
  previewExpiresAt: number | null;
  previewExpiresAtMs: number | null;
  startThemePreview: (
    id: ThemeId | string,
    durationMs?: number,
    colors?: [string, string, string]
  ) => void;
  stopThemePreview: () => void;
  setThemeId: (id: ThemeId | string) => void;
  setBorderRadius: (radius: BorderRadiusMode) => void;
  /** Registers an ownership validator (provided by EconomyProvider) to guard persistence & boot. */
  registerOwnershipChecker: (checker: ((id: string) => boolean) | null) => void;
  reconcileThemeOwnership: (isOwnedFn: (id: string) => boolean) => void;
  /** Backwards-compatible helpers */
  theme: ThemeId;
  isDark: boolean;
  isSystemTheme: boolean;
  setColorMode: (mode: ColorMode) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  /** Unified performance mode & reduced-motion effect budgets */
  performanceMode: PerformanceMode;
  setPerformanceMode: (mode: PerformanceMode) => void;
  effectiveReducedMotion: boolean;
  effectBudget: EffectBudget;
  maxParticles: number;
  enable3D: boolean;
  enableHeavyShaders: boolean;
  targetFps: number;
}

const SETTINGS_KEY = THEME_SETTINGS_STORAGE_KEY;
const LEGACY_THEME_KEY = LEGACY_THEME_STORAGE_KEY;

const FONT_MAP: Record<FontFamilyOption, string> = {
  inter: "'Inter', 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif",
  lexend: "'Lexend', 'Be Vietnam Pro', 'Inter', system-ui, sans-serif",
  serif: "'Merriweather', 'Noto Serif', Georgia, serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
};

const SCALE_TO_PX: Record<FontScaleLevel, number> = {
  sm: 15,
  md: 16,
  lg: 18,
  xl: 20,
};

function pxToFontScale(px: number): FontScaleLevel {
  if (px <= 15) return 'sm';
  if (px <= 17) return 'md';
  if (px <= 19) return 'lg';
  return 'xl';
}

function getSystemPrefersDark(): boolean {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  } catch {
    return false;
  }
}

export function resolveSystemThemeId(prefersDark: boolean): 'light' | 'dark' {
  return prefersDark ? 'dark' : 'light';
}

function getSystemReduceMotion(): boolean {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

export function normalizeSettings(raw: Partial<AppearanceSettings>): AppearanceSettings {
  const prefersDark = getSystemPrefersDark();
  const sysReduce = getSystemReduceMotion();

  const rawThemeStr = typeof raw.theme === 'string' ? raw.theme.trim() : '';
  const rawThemePack = raw.themePack === 'tet' || raw.themePack === 'xmas' ? raw.themePack : undefined;
  const festiveVariant: FestiveVariant =
    raw.festiveVariant === 'xmas' || rawThemePack === 'xmas' || rawThemeStr === 'xmas'
      ? 'xmas'
      : 'tet';
  const rawCustomCandidate =
    typeof raw.customThemeId === 'string' && isAnyCustomShopThemeId(raw.customThemeId)
      ? raw.customThemeId
      : rawThemeStr && isAnyCustomShopThemeId(rawThemeStr)
      ? rawThemeStr
      : null;
  const customThemeId = rawCustomCandidate
    ? rawCustomCandidate.startsWith('theme:') || rawCustomCandidate.startsWith('lim_')
      ? rawCustomCandidate
      : `theme:${rawCustomCandidate}`
    : null;

  const wantsSystem =
    raw.colorMode === 'system' &&
    (!rawThemeStr || rawThemeStr === 'light' || rawThemeStr === 'dark') &&
    !customThemeId;

  let theme: CanonicalThemeId;
  if (wantsSystem) {
    theme = resolveSystemThemeId(prefersDark);
  } else if (rawThemeStr) {
    theme = resolveCanonicalThemeId(rawThemeStr, festiveVariant);
  } else if (rawThemePack) {
    theme = rawThemePack;
  } else if (raw.colorMode === 'dark') {
    theme = 'dark';
  } else if (raw.colorMode === 'light') {
    theme = 'light';
  } else {
    theme = resolveSystemThemeId(prefersDark);
  }

  const highContrastDark = Boolean(raw.highContrastDark);
  const darkActive = isThemeDark(theme, highContrastDark, festiveVariant);

  // CRITICAL FIX: Never silently fall back to `colorMode: 'system'` when an explicit theme was selected!
  const colorMode: ColorMode = wantsSystem
    ? 'system'
    : !rawThemeStr && !rawThemePack && raw.colorMode !== 'light' && raw.colorMode !== 'dark'
    ? 'system'
    : darkActive
    ? 'dark'
    : 'light';

  const fontScale: FontScaleLevel =
    raw.fontScale === 'sm' || raw.fontScale === 'md' || raw.fontScale === 'lg' || raw.fontScale === 'xl'
      ? raw.fontScale
      : typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize)
      ? pxToFontScale(raw.fontSize)
      : 'md';

  const lowSpecMode = Boolean(raw.lowSpecMode);
  const reduceMotion = lowSpecMode || (typeof raw.reduceMotion === 'boolean' ? raw.reduceMotion : sysReduce);
  const themePack: ThemePack = theme === 'tet' ? 'tet' : theme === 'xmas' ? 'xmas' : 'default';
  const liveBgOpacity =
    typeof raw.liveBgOpacity === 'number' && Number.isFinite(raw.liveBgOpacity)
      ? Math.max(0.35, Math.min(1, Math.round(raw.liveBgOpacity * 100) / 100))
      : 0.82;
  const glassScrimStrength =
    typeof raw.glassScrimStrength === 'number' && Number.isFinite(raw.glassScrimStrength)
      ? Math.max(0.55, Math.min(0.95, Math.round(raw.glassScrimStrength * 100) / 100))
      : 0.78;

  return {
    theme,
    customThemeId,
    festiveVariant: theme === 'xmas' ? 'xmas' : theme === 'tet' ? 'tet' : festiveVariant,
    highContrastDark,
    borderRadius:
      raw.borderRadius === 'sharp' || raw.borderRadius === 'pill' ? raw.borderRadius : 'rounded',
    fontScale,
    fontFamily:
      raw.fontFamily === 'lexend' || raw.fontFamily === 'serif' || raw.fontFamily === 'mono'
        ? raw.fontFamily
        : 'inter',
    reduceMotion,
    lowSpecMode,
    showFocusBar: Boolean(raw.showFocusBar),
    liveBgOpacity,
    glassScrimStrength,
    colorMode,
    themePack,
    fontSize: SCALE_TO_PX[fontScale],
    lineHeight:
      raw.lineHeight === 'compact' || raw.lineHeight === 'relaxed' ? raw.lineHeight : 'normal',
  };
}

function defaultSettings(): AppearanceSettings {
  return normalizeSettings({
    colorMode: 'system',
    theme: resolveSystemThemeId(getSystemPrefersDark()),
    festiveVariant: 'tet',
    highContrastDark: false,
    borderRadius: 'rounded',
    fontScale: 'md',
    fontFamily: 'inter',
    reduceMotion: getSystemReduceMotion(),
    lowSpecMode: false,
    showFocusBar: false,
  });
}

function isKnownThemeToken(token: string): boolean {
  const bare = normalizeThemeKey(token.trim());
  return (
    CURATED_LEARNING_THEME_IDS.has(bare as LearningThemeId) ||
    bare in CURATED_ALIAS_TO_ID ||
    LEGACY_CANONICAL_SET.has(bare) ||
    bare === 'festive'
  );
}

export function loadPersistedAppearanceSettings(): AppearanceSettings {
  try {
    if (typeof localStorage === 'undefined') return defaultSettings();
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return normalizeSettings(JSON.parse(raw) as Partial<AppearanceSettings>);
    }
    const legacy = localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy === 'system') {
      return defaultSettings();
    }
    if (legacy && isKnownThemeToken(legacy)) {
      return normalizeSettings({ theme: legacy as ThemeId });
    }
  } catch {
    // ignore storage errors
  }
  return defaultSettings();
}

export interface DomThemeTarget {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  classList: {
    toggle: (token: string, force?: boolean) => boolean | void;
    remove: (...tokens: string[]) => void;
  };
  style: {
    setProperty: (prop: string, value: string) => void;
    removeProperty: (prop: string) => void;
    colorScheme?: string;
  };
}

export interface ApplyThemeDomOptions {
  highContrastDark?: boolean;
  festiveVariant?: FestiveVariant;
  borderRadius?: BorderRadiusMode;
  fontScale?: FontScaleLevel;
  fontFamily?: FontFamilyOption;
  performanceMode?: PerformanceMode;
  lowSpecMode?: boolean;
  effectiveReducedMotion?: boolean;
  isPreview?: boolean;
  liveBgOpacity?: number;
  glassScrimStrength?: number;
  customPalette?: { id: string; colors: [string, string, string]; isDark: boolean } | null;
}

/**
 * Pure deterministic DOM theme applier used synchronously at boot, inside ThemeProvider,
 * and in unit tests. Guarantees `.dark` is REMOVED on bright themes (`academic_paper`, `light`, etc.)
 * and SET on dark themes (`midnight_focus`, `forest_calm`, `warm_amber`, `high_contrast`, etc.).
 */
export function applyThemeToDom(
  root: DomThemeTarget,
  theme: ThemeId | string,
  opts: ApplyThemeDomOptions = {}
): { activeTheme: CanonicalThemeId; isDark: boolean } {
  const festiveVariant = opts.festiveVariant ?? 'tet';
  const highContrastDark = Boolean(opts.highContrastDark);
  const customPalette = opts.customPalette ?? null;
  const shopPalette: ShopThemePaletteSpec | null = customPalette
    ? resolveAnyShopPalette(customPalette.id, customPalette.colors)
    : isAnyCustomShopThemeId(theme)
    ? resolveAnyShopPalette(String(theme))
    : null;

  const activeTheme: CanonicalThemeId = shopPalette
    ? shopPalette.isDark
      ? 'dark'
      : 'light'
    : resolveCanonicalThemeId(theme, festiveVariant);
  const dark = shopPalette
    ? shopPalette.isDark
    : isThemeDark(activeTheme, highContrastDark, festiveVariant);

  root.setAttribute('data-theme', activeTheme);
  root.classList.toggle('dark', dark);
  if ('colorScheme' in root.style) {
    root.style.colorScheme = dark ? 'dark' : 'light';
  } else {
    root.style.setProperty('color-scheme', dark ? 'dark' : 'light');
  }

  if (opts.borderRadius) {
    root.setAttribute('data-radius', opts.borderRadius);
  }
  if (opts.isPreview) {
    root.setAttribute('data-theme-preview', 'true');
  } else {
    root.removeAttribute('data-theme-preview');
  }

  if (shopPalette) {
    applyShopThemeCssVars(root, shopPalette);
    root.setAttribute('data-p2-theme', customPalette?.id ?? shopPalette.id);
    root.style.setProperty('--ml-p2-c0', shopPalette.swatches[0]);
    root.style.setProperty('--ml-p2-c1', shopPalette.swatches[1]);
    root.style.setProperty('--ml-p2-c2', shopPalette.swatches[2]);
  } else {
    clearShopThemeCssVars(root);
    root.removeAttribute('data-p2-theme');
    root.style.removeProperty('--ml-p2-c0');
    root.style.removeProperty('--ml-p2-c1');
    root.style.removeProperty('--ml-p2-c2');
  }

  if (activeTheme === 'tet' || activeTheme === 'xmas') {
    root.setAttribute('data-festive-variant', activeTheme);
    root.classList.toggle('theme-tet', activeTheme === 'tet');
    root.classList.toggle('theme-xmas', activeTheme === 'xmas');
  } else {
    root.removeAttribute('data-festive-variant');
    root.classList.remove('theme-tet', 'theme-xmas');
  }

  if (opts.fontScale) {
    root.setAttribute('data-font-scale', opts.fontScale);
  }
  if (opts.performanceMode) {
    root.setAttribute('data-perf-mode', opts.performanceMode);
  }
  if (typeof opts.lowSpecMode === 'boolean' || opts.performanceMode) {
    const low = Boolean(opts.lowSpecMode || opts.performanceMode === 'eco');
    root.setAttribute('data-low-spec', low ? 'true' : 'false');
  }
  if (typeof opts.effectiveReducedMotion === 'boolean') {
    root.setAttribute('data-reduce-motion', opts.effectiveReducedMotion ? 'true' : 'false');
  }
  if (typeof opts.liveBgOpacity === 'number' && Number.isFinite(opts.liveBgOpacity)) {
    root.style.setProperty('--ml-live-bg-opacity', String(Math.max(0.35, Math.min(1, opts.liveBgOpacity))));
  }
  if (typeof opts.glassScrimStrength === 'number' && Number.isFinite(opts.glassScrimStrength)) {
    const g = Math.max(0.55, Math.min(0.95, opts.glassScrimStrength));
    root.style.setProperty('--ml-glass-alpha', String(g));
    root.style.setProperty('--ml-sidebar-alpha', String(Math.min(0.95, Math.round((g + 0.04) * 100) / 100)));
    root.style.setProperty('--ml-scrim-alpha', String(Math.max(0.12, Math.round((g - 0.5) * 0.72 * 100) / 100)));
  }
  root.style.removeProperty('font-size');
  if (opts.fontFamily && FONT_MAP[opts.fontFamily]) {
    root.style.setProperty('--app-font-family', FONT_MAP[opts.fontFamily]);
  }

  if (typeof document !== 'undefined') {
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      const meta = getThemeMeta(activeTheme, festiveVariant);
      const colorHex = customPalette
        ? customPalette.colors[0]
        : activeTheme === 'high-contrast' && dark
        ? '#000000'
        : meta.swatches[0];
      metaThemeColor.setAttribute('content', colorHex);
    }
  }

  return { activeTheme, isDark: dark };
}

export function applyInitialPersistedThemeSync(): { activeTheme: CanonicalThemeId; isDark: boolean } | null {
  if (typeof document === 'undefined' || !document.documentElement) return null;
  const initial = loadPersistedAppearanceSettings();
  const isSystem = initial.colorMode === 'system' && !initial.customThemeId;
  const customSpec = initial.customThemeId ? resolveAnyShopPalette(initial.customThemeId) : null;
  const themeToApply = customSpec
    ? customSpec.isDark
      ? 'dark'
      : 'light'
    : isSystem
    ? resolveSystemThemeId(getSystemPrefersDark())
    : resolveCanonicalThemeId(initial.theme, initial.festiveVariant);
  return applyThemeToDom(document.documentElement, themeToApply, {
    highContrastDark: initial.highContrastDark,
    festiveVariant: initial.festiveVariant,
    borderRadius: initial.borderRadius,
    fontScale: initial.fontScale,
    fontFamily: initial.fontFamily,
    lowSpecMode: initial.lowSpecMode,
    effectiveReducedMotion: initial.reduceMotion || initial.lowSpecMode,
    liveBgOpacity: initial.liveBgOpacity,
    glassScrimStrength: initial.glassScrimStrength,
    customPalette: customSpec
      ? { id: initial.customThemeId!, colors: customSpec.swatches, isDark: customSpec.isDark }
      : null,
  });
}

function syncThemePreferenceToAccount(themeId: string): void {
  if (typeof window === 'undefined') return;
  if (!getAuthToken()) return;
  void api
    .patch('/api/auth/profile', { theme_preference: themeId })
    .catch(() => {
      // Non-blocking best-effort sync: localStorage remains authoritative offline or on older backends.
    });
}

function isValidPerformanceMode(v: unknown): v is PerformanceMode {
  return v === 'high' || v === 'balanced' || v === 'eco';
}

function loadInitialPerformanceMode(initialSettings: AppearanceSettings): {
  mode: PerformanceMode;
  explicit: boolean;
} {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(PERFORMANCE_MODE_KEY);
      if (isValidPerformanceMode(saved)) {
        return { mode: saved, explicit: true };
      }
    }
  } catch {
    // ignore storage errors
  }
  if (initialSettings.lowSpecMode || getSystemReduceMotion()) {
    return { mode: 'eco', explicit: false };
  }
  return { mode: 'balanced', explicit: false };
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const MAX_PREVIEW_DURATION_MS = 15_000;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [bootState] = useState(() => {
    const initialSettings = loadPersistedAppearanceSettings();
    return {
      initialSettings,
      perfInit: loadInitialPerformanceMode(initialSettings),
    };
  });
  const [settings, setSettings] = useState<AppearanceSettings>(bootState.initialSettings);
  const [performanceMode, setPerformanceModeState] = useState<PerformanceMode>(
    bootState.perfInit.mode
  );
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(getSystemReduceMotion);
  const [osPrefersDark, setOsPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const [previewTheme, setPreviewTheme] = useState<CanonicalThemeId | null>(null);
  const [previewCustomTheme, setPreviewCustomTheme] = useState<{
    id: string;
    colors: [string, string, string];
    isDark: boolean;
  } | null>(null);
  const [previewExpiresAtMs, setPreviewExpiresAtMs] = useState<number | null>(null);
  const [, setExpansionRev] = useState(0);

  const previewTimerRef = React.useRef<number | null>(null);
  const ownershipCheckerRef = React.useRef<((id: string) => boolean) | null>(null);
  const hasExplicitPerfChoiceRef = React.useRef<boolean>(bootState.perfInit.explicit);
  const performanceModeRef = React.useRef<PerformanceMode>(bootState.perfInit.mode);
  performanceModeRef.current = performanceMode;

  useEffect(() => subscribePhase2Expansion(() => setExpansionRev((r) => r + 1)), []);

  // React to live OS prefers-color-scheme changes ONLY while explicitly in `system` mode
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setOsPrefersDark(e.matches);
      setSettings((prev) => {
        if (prev.colorMode !== 'system' || prev.customThemeId) return prev;
        return normalizeSettings({
          ...prev,
          colorMode: 'system',
          theme: resolveSystemThemeId(e.matches),
        });
      });
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  // React to live OS prefers-reduced-motion changes when user has not overridden perf mode
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setOsReducedMotion(e.matches);
      if (!hasExplicitPerfChoiceRef.current) {
        setPerformanceModeState(e.matches ? 'eco' : 'balanced');
      }
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const effectiveReducedMotion = Boolean(
    settings.reduceMotion ||
      settings.lowSpecMode ||
      performanceMode === 'eco' ||
      (!hasExplicitPerfChoiceRef.current && osReducedMotion)
  );

  const effectBudget = useMemo<EffectBudget>(
    () => computeEffectBudget(performanceMode, effectiveReducedMotion),
    [performanceMode, effectiveReducedMotion]
  );

  const setPerformanceMode = useCallback((mode: PerformanceMode) => {
    hasExplicitPerfChoiceRef.current = true;
    setPerformanceModeState(mode);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PERFORMANCE_MODE_KEY, mode);
      }
    } catch {
      // ignore storage errors
    }
    setSettings((prev) =>
      normalizeSettings({
        ...prev,
        lowSpecMode: mode === 'eco',
        reduceMotion: mode === 'eco',
      })
    );
  }, []);

  const persistedCustomThemeId = settings.customThemeId ?? null;
  const activeCustomThemeId =
    previewCustomTheme?.id ?? (previewTheme ? null : persistedCustomThemeId);
  const activeCustomPalette = useMemo(() => {
    if (previewCustomTheme) return previewCustomTheme;
    if (!previewTheme && persistedCustomThemeId) {
      const pal = resolveAnyShopPalette(persistedCustomThemeId);
      return { id: persistedCustomThemeId, colors: pal.swatches, isDark: pal.isDark };
    }
    return null;
  }, [previewCustomTheme, previewTheme, persistedCustomThemeId]);

  const isSystemTheme = settings.colorMode === 'system' && !persistedCustomThemeId;
  const persistedTheme: CanonicalThemeId = isSystemTheme
    ? resolveSystemThemeId(osPrefersDark)
    : resolveCanonicalThemeId(settings.theme, settings.festiveVariant);
  const activeTheme: CanonicalThemeId = previewCustomTheme
    ? previewCustomTheme.isDark
      ? 'dark'
      : 'light'
    : previewTheme ??
      (activeCustomPalette ? (activeCustomPalette.isDark ? 'dark' : 'light') : persistedTheme);
  const activeThemeMeta = useMemo<ThemeMeta>(() => {
    if (activeCustomPalette) {
      const pal = resolveAnyShopPalette(activeCustomPalette.id, activeCustomPalette.colors);
      return {
        id: pal.isDark ? 'dark' : 'light',
        label: pal.label,
        shortLabel: pal.shortLabel,
        description: pal.description,
        category: 'modern',
        free: false,
        coinPrice: pal.priceMlc,
        isDark: pal.isDark,
        swatches: pal.swatches,
      };
    }
    return getThemeMeta(activeTheme, settings.festiveVariant);
  }, [activeCustomPalette, activeTheme, settings.festiveVariant]);
  const isDark = activeCustomPalette
    ? activeCustomPalette.isDark
    : isThemeDark(activeTheme, settings.highContrastDark, settings.festiveVariant);

  const clearPreviewTimer = useCallback(() => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  }, []);

  const stopThemePreview = useCallback(() => {
    clearPreviewTimer();
    setPreviewTheme(null);
    setPreviewCustomTheme(null);
    setPreviewExpiresAtMs(null);
  }, [clearPreviewTimer]);

  const startThemePreview = useCallback(
    (
      id: ThemeId | string,
      durationMs = MAX_PREVIEW_DURATION_MS,
      colors?: [string, string, string]
    ) => {
      clearPreviewTimer();
      const clampedMs = Math.max(1000, Math.min(durationMs, MAX_PREVIEW_DURATION_MS));
      if (isAnyCustomShopThemeId(id)) {
        const normalizedId =
          id.startsWith('theme:') || id.startsWith('lim_') ? id : `theme:${id}`;
        const pal = resolveAnyShopPalette(normalizedId, colors);
        setPreviewTheme(null);
        setPreviewCustomTheme({
          id: normalizedId,
          colors: colors ?? pal.swatches,
          isDark: pal.isDark,
        });
      } else {
        const canonical = resolveCanonicalThemeId(id, settings.festiveVariant);
        setPreviewCustomTheme(null);
        setPreviewTheme(canonical);
      }
      setPreviewExpiresAtMs(Date.now() + clampedMs);
      previewTimerRef.current = window.setTimeout(() => {
        previewTimerRef.current = null;
        setPreviewTheme(null);
        setPreviewCustomTheme(null);
        setPreviewExpiresAtMs(null);
      }, clampedMs);
    },
    [clearPreviewTimer, settings.festiveVariant]
  );

  useEffect(() => () => clearPreviewTimer(), [clearPreviewTimer]);

  const canPersistTheme = useCallback((id: string): boolean => {
    const bare = normalizeThemeKey(id);
    if (
      CURATED_LEARNING_THEME_IDS.has(bare as LearningThemeId) ||
      bare in CURATED_ALIAS_TO_ID ||
      FREE_THEME_IDS.has(bare as CanonicalThemeId)
    ) {
      return true;
    }
    const checker = ownershipCheckerRef.current;
    return checker ? checker(id) : true;
  }, []);

  const registerOwnershipChecker = useCallback(
    (checker: ((id: string) => boolean) | null) => {
      ownershipCheckerRef.current = checker;
    },
    []
  );

  const reconcileThemeOwnership = useCallback((isOwnedFn: (id: string) => boolean) => {
    setSettings((prev) => {
      if (prev.customThemeId) {
        if (isOwnedFn(prev.customThemeId)) return prev;
        return normalizeSettings({ ...prev, customThemeId: null, theme: 'light', colorMode: 'light' });
      }
      const current = resolveCanonicalThemeId(prev.theme, prev.festiveVariant);
      if (
        CURATED_LEARNING_THEME_IDS.has(current as LearningThemeId) ||
        FREE_THEME_IDS.has(current) ||
        isOwnedFn(current)
      ) {
        return prev;
      }
      return normalizeSettings({ ...prev, theme: 'light', colorMode: 'light' });
    });
  }, []);

  // Apply DOM presentation tokens (supports RAM-only previewTheme without touching storage)
  useEffect(() => {
    if (typeof document === 'undefined' || !document.documentElement) return;
    applyThemeToDom(document.documentElement, activeTheme, {
      highContrastDark: settings.highContrastDark,
      festiveVariant: settings.festiveVariant,
      borderRadius: settings.borderRadius,
      fontScale: settings.fontScale,
      fontFamily: settings.fontFamily,
      performanceMode,
      lowSpecMode: settings.lowSpecMode,
      effectiveReducedMotion,
      isPreview: Boolean(previewTheme || previewCustomTheme),
      liveBgOpacity: settings.liveBgOpacity,
      glassScrimStrength: settings.glassScrimStrength,
      customPalette: activeCustomPalette,
    });
  }, [
    settings,
    activeTheme,
    activeCustomPalette,
    previewTheme,
    previewCustomTheme,
    performanceMode,
    effectiveReducedMotion,
  ]);

  // Persist ONLY owned settings (NEVER previewTheme!)
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      if (isSystemTheme) {
        localStorage.setItem(LEGACY_THEME_KEY, 'system');
      } else {
        localStorage.setItem(LEGACY_THEME_KEY, persistedTheme);
      }
    } catch {
      // ignore quota errors
    }
  }, [settings, persistedTheme, isSystemTheme]);

  const updateSettings = useCallback(
    (partial: Partial<AppearanceSettings>) => {
      let nextPerfMode: PerformanceMode | null = null;
      if (partial.lowSpecMode === true) {
        nextPerfMode = 'eco';
      } else if (partial.lowSpecMode === false && performanceModeRef.current === 'eco') {
        nextPerfMode = 'balanced';
      }
      if (nextPerfMode !== null) {
        hasExplicitPerfChoiceRef.current = true;
        performanceModeRef.current = nextPerfMode;
        setPerformanceModeState(nextPerfMode);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(PERFORMANCE_MODE_KEY, nextPerfMode);
          }
        } catch {
          // ignore storage errors
        }
      }

      setSettings((prev) => {
        const next: Partial<AppearanceSettings> = { ...prev, ...partial };
        if (partial.theme === 'festive') {
          const variant = partial.festiveVariant ?? prev.festiveVariant;
          next.theme = variant === 'xmas' ? 'xmas' : 'tet';
          next.festiveVariant = variant;
        } else if (partial.themePack === 'tet' || partial.themePack === 'xmas') {
          next.theme = partial.themePack;
          next.festiveVariant = partial.themePack;
        } else if (
          partial.themePack === 'default' &&
          (prev.theme === 'tet' || prev.theme === 'xmas' || prev.theme === 'festive') &&
          !partial.theme
        ) {
          next.theme = 'light';
        }

        if (partial.colorMode === 'system' && !partial.theme) {
          next.theme = resolveSystemThemeId(getSystemPrefersDark());
          next.colorMode = 'system';
          next.customThemeId = null;
        } else if (partial.colorMode === 'dark' && !partial.theme) {
          next.theme = 'midnight_focus';
          next.colorMode = 'dark';
        } else if (partial.colorMode === 'light' && !partial.theme) {
          next.theme = 'academic_paper';
          next.colorMode = 'light';
        } else if (partial.theme && partial.colorMode !== 'system') {
          const resolved = resolveCanonicalThemeId(
            partial.theme,
            next.festiveVariant ?? prev.festiveVariant
          );
          next.colorMode = isThemeDark(
            resolved,
            Boolean(next.highContrastDark ?? prev.highContrastDark),
            next.festiveVariant ?? prev.festiveVariant
          )
            ? 'dark'
            : 'light';
        }

        if (next.theme) {
          const requested = resolveCanonicalThemeId(
            next.theme,
            next.festiveVariant ?? prev.festiveVariant
          );
          if (!canPersistTheme(requested)) {
            next.theme = prev.theme;
          }
        }

        if (typeof partial.fontSize === 'number' && !partial.fontScale) {
          next.fontScale = pxToFontScale(partial.fontSize);
        }
        if (partial.lowSpecMode === true) {
          next.reduceMotion = true;
        }
        return normalizeSettings(next);
      });
    },
    [canPersistTheme]
  );

  const resetSettings = useCallback(() => {
    stopThemePreview();
    hasExplicitPerfChoiceRef.current = false;
    try {
      localStorage.removeItem(PERFORMANCE_MODE_KEY);
    } catch {
      // ignore
    }
    setPerformanceModeState(getSystemReduceMotion() ? 'eco' : 'balanced');
    setSettings(defaultSettings());
  }, [stopThemePreview]);

  const setThemeId = useCallback(
    (id: ThemeId | string) => {
      stopThemePreview();
      let persistedChoice: string | null = null;

      setSettings((prev) => {
        if (isAnyCustomShopThemeId(id)) {
          const normalizedId =
            id.startsWith('theme:') || id.startsWith('lim_') ? id : `theme:${id}`;
          if (!canPersistTheme(normalizedId)) {
            return prev;
          }
          const pal = resolveAnyShopPalette(normalizedId);
          persistedChoice = normalizedId;
          const next = normalizeSettings({
            ...prev,
            theme: pal.isDark ? 'dark' : 'light',
            colorMode: pal.isDark ? 'dark' : 'light',
            customThemeId: normalizedId,
          });
          if (typeof document !== 'undefined' && document.documentElement) {
            applyThemeToDom(document.documentElement, normalizedId, {
              highContrastDark: next.highContrastDark,
              festiveVariant: next.festiveVariant,
              borderRadius: next.borderRadius,
              fontScale: next.fontScale,
              fontFamily: next.fontFamily,
              performanceMode: performanceModeRef.current,
              lowSpecMode: next.lowSpecMode,
              effectiveReducedMotion: next.reduceMotion || next.lowSpecMode,
              customPalette: { id: normalizedId, colors: pal.swatches, isDark: pal.isDark },
            });
          }
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
              localStorage.setItem(LEGACY_THEME_KEY, normalizedId);
            }
          } catch {
            // ignore storage quota errors
          }
          return next;
        }
        const requested = resolveCanonicalThemeId(
          id === 'festive' ? prev.festiveVariant : id,
          prev.festiveVariant
        );
        if (!canPersistTheme(requested)) {
          return prev;
        }
        persistedChoice = requested;
        const dark = isThemeDark(requested, prev.highContrastDark, prev.festiveVariant);
        const next = normalizeSettings({
          ...prev,
          theme: requested,
          colorMode: dark ? 'dark' : 'light',
          customThemeId: null,
        });
        // Apply immediately to DOM & localStorage so switching is 0ms with zero flicker
        if (typeof document !== 'undefined' && document.documentElement) {
          applyThemeToDom(document.documentElement, requested, {
            highContrastDark: next.highContrastDark,
            festiveVariant: next.festiveVariant,
            borderRadius: next.borderRadius,
            fontScale: next.fontScale,
            fontFamily: next.fontFamily,
            performanceMode: performanceModeRef.current,
            lowSpecMode: next.lowSpecMode,
            effectiveReducedMotion: next.reduceMotion || next.lowSpecMode,
            customPalette: null,
          });
        }
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
            localStorage.setItem(LEGACY_THEME_KEY, requested);
          }
        } catch {
          // ignore storage quota errors
        }
        return next;
      });

      if (persistedChoice) {
        notifyThemeSelected(persistedChoice);
        syncThemePreferenceToAccount(persistedChoice);
      }
    },
    [canPersistTheme, stopThemePreview]
  );

  const setColorMode = useCallback(
    (mode: ColorMode) => {
      stopThemePreview();
      setSettings((prev) => {
        if (mode === 'system') {
          return normalizeSettings({
            ...prev,
            colorMode: 'system',
            theme: resolveSystemThemeId(getSystemPrefersDark()),
            customThemeId: null,
          });
        }
        const target: LearningThemeId = mode === 'dark' ? 'midnight_focus' : 'academic_paper';
        syncThemePreferenceToAccount(target);
        return normalizeSettings({
          ...prev,
          colorMode: mode,
          theme: target,
          customThemeId: null,
        });
      });
    },
    [stopThemePreview]
  );

  const setBorderRadius = useCallback((radius: BorderRadiusMode) => {
    setSettings((prev) => normalizeSettings({ ...prev, borderRadius: radius }));
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeId(mode);
    },
    [setThemeId]
  );

  const toggleTheme = useCallback(() => {
    stopThemePreview();
    setSettings((prev) => {
      const currentlyDark = isThemeDark(prev.theme, prev.highContrastDark, prev.festiveVariant);
      const target: LearningThemeId = currentlyDark ? 'academic_paper' : 'midnight_focus';
      syncThemePreferenceToAccount(target);
      return normalizeSettings({
        ...prev,
        colorMode: currentlyDark ? 'light' : 'dark',
        theme: target,
        customThemeId: null,
      });
    });
  }, [stopThemePreview]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      settings,
      updateSettings,
      resetSettings,
      activeTheme,
      activeThemeMeta,
      persistedTheme,
      previewTheme,
      activeCustomThemeId,
      persistedCustomThemeId,
      previewCustomThemeId: previewCustomTheme?.id ?? null,
      previewExpiresAt: previewExpiresAtMs,
      previewExpiresAtMs,
      startThemePreview,
      stopThemePreview,
      setThemeId,
      setBorderRadius,
      registerOwnershipChecker,
      reconcileThemeOwnership,
      theme: activeTheme,
      isDark,
      isSystemTheme,
      setColorMode,
      toggleTheme,
      setTheme,
      performanceMode,
      setPerformanceMode,
      effectiveReducedMotion,
      effectBudget,
      maxParticles: effectBudget.maxParticles,
      enable3D: effectBudget.enable3D,
      enableHeavyShaders: effectBudget.enableHeavyShaders,
      targetFps: effectBudget.targetFps,
    }),
    [
      settings,
      updateSettings,
      resetSettings,
      activeTheme,
      activeThemeMeta,
      persistedTheme,
      previewTheme,
      activeCustomThemeId,
      persistedCustomThemeId,
      previewCustomTheme,
      previewExpiresAtMs,
      startThemePreview,
      stopThemePreview,
      setThemeId,
      setBorderRadius,
      registerOwnershipChecker,
      reconcileThemeOwnership,
      isDark,
      isSystemTheme,
      setColorMode,
      toggleTheme,
      setTheme,
      performanceMode,
      setPerformanceMode,
      effectiveReducedMotion,
      effectBudget,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
