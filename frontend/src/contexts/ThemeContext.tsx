import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  isPhase2ItemId,
  resolvePhase2VisualMeta,
  subscribePhase2Expansion,
} from '@/catalog/phase2ExpansionLoader';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export type CanonicalThemeId =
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

/** Preserves `'festive'` legacy alias transparently mapped to `'tet'` or `'xmas'`. */
export type ThemeId = CanonicalThemeId | 'festive';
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
  { id: 'high', label: 'Cao', hint: 'Đầy đủ 3D, hạt & hiệu ứng 60FPS' },
  { id: 'balanced', label: 'Cân bằng', hint: 'Mượt mà, tối ưu GPU & pin' },
  { id: 'eco', label: 'Tiết kiệm', hint: 'Giảm chuyển động, tắt hạt nặng' },
];

export const PERFORMANCE_MODE_KEY = 'metalearn_perf_mode';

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

const FALLBACK_THEME_CATALOG: ThemeMeta[] = [
  {
    id: 'light',
    label: 'Sáng Hiện đại',
    shortLabel: 'Sáng',
    description: 'Giao diện sáng tinh gọn, tương phản cao.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#F8FAFC', '#FFFFFF', '#6366F1'],
  },
  {
    id: 'dark',
    label: 'Tối Sâu',
    shortLabel: 'Tối',
    description: 'Giao diện tối dịu mắt cho phiên học ban đêm.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: true,
    swatches: ['#05070D', '#0F172A', '#818CF8'],
  },
  {
    id: 'paper',
    label: 'Giấy Học Thuật',
    shortLabel: 'Giấy',
    description: 'Nền giấy ngà ấm áp dễ đọc đề dài.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#F7F2E7', '#FFFDF8', '#B45309'],
  },
  {
    id: 'high-contrast',
    label: 'Tương phản cao',
    shortLabel: 'Tương phản',
    description: 'Tăng cường độ rõ chữ và viền khung.',
    category: 'basic',
    free: true,
    coinPrice: 0,
    isDark: false,
    swatches: ['#FFFFFF', '#F4F4F5', '#1D4ED8'],
  },
];

function loadThemeCatalogSafe(): ThemeMeta[] {
  if (!isWasmMainReady()) return FALLBACK_THEME_CATALOG;
  try {
    const parsed = JSON.parse(getWasmSync().theme_catalog_json()) as ThemeMeta[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : FALLBACK_THEME_CATALOG;
  } catch {
    return FALLBACK_THEME_CATALOG;
  }
}

export const THEME_CATALOG: ThemeMeta[] = loadThemeCatalogSafe();

export const FREE_THEME_IDS: ReadonlySet<CanonicalThemeId> = new Set(
  THEME_CATALOG.filter((t) => t.free).map((t) => t.id)
);

export const DARK_THEME_IDS: ReadonlySet<CanonicalThemeId> = new Set(
  THEME_CATALOG.filter((t) => t.isDark).map((t) => t.id)
);

const CANONICAL_THEME_SET: ReadonlySet<string> = new Set(THEME_CATALOG.map((t) => t.id));
const THEME_META_BY_ID: ReadonlyMap<CanonicalThemeId, ThemeMeta> = new Map(
  THEME_CATALOG.map((t) => [t.id, t])
);

export function isPhase2ThemeId(id?: string | null): boolean {
  if (!id) return false;
  const bare = id.startsWith('theme:') ? id.slice(6) : id;
  return bare.startsWith('theme_p2_') || isPhase2ItemId(bare);
}

export function normalizeThemeKey(id: string): string {
  return id.startsWith('theme:') ? id.slice(6) : id;
}

export function resolveCanonicalThemeId(
  theme: ThemeId | string | undefined,
  festiveVariant: FestiveVariant = 'tet'
): CanonicalThemeId {
  const isP2Dark =
    typeof theme === 'string' && isPhase2ThemeId(theme)
      ? resolvePhase2VisualMeta(normalizeThemeKey(theme)).isDark
      : false;
  if (isWasmMainReady()) {
    try {
      return getWasmSync().resolve_canonical_theme_id_wasm(
        theme ?? '',
        festiveVariant,
        isP2Dark
      ) as CanonicalThemeId;
    } catch {
      // fall through
    }
  }
  if (!theme) return 'light';
  if (theme === 'festive') return festiveVariant;
  if (CANONICAL_THEME_SET.has(theme)) return theme as CanonicalThemeId;
  return isP2Dark ? 'dark' : 'light';
}

export function isThemeDark(theme: ThemeId, highContrastDark = false, festiveVariant: FestiveVariant = 'tet'): boolean {
  const canonical = resolveCanonicalThemeId(theme, festiveVariant);
  if (canonical === 'high-contrast') return Boolean(highContrastDark);
  return DARK_THEME_IDS.has(canonical);
}

export function getThemeMeta(theme: ThemeId, festiveVariant: FestiveVariant = 'tet'): ThemeMeta {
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
  startThemePreview: (id: ThemeId | string, durationMs?: number, colors?: [string, string, string]) => void;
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

const SETTINGS_KEY = 'metalearn_settings';
const LEGACY_THEME_KEY = 'metalearn_theme';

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
    return Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export function normalizeSettings(raw: Partial<AppearanceSettings>): AppearanceSettings {
  const prefersDark = getSystemPrefersDark();
  const sysReduce = getSystemReduceMotion();
  if (isWasmMainReady()) {
    try {
      return JSON.parse(
        getWasmSync().normalize_theme_settings_json(
          JSON.stringify({
            ...raw,
            _systemPrefersDark: prefersDark,
            _systemReduceMotion: sysReduce,
          })
        )
      ) as AppearanceSettings;
    } catch {
      // fall through to JS fallback
    }
  }
  const festiveVariant: FestiveVariant = raw.festiveVariant === 'xmas' ? 'xmas' : 'tet';
  const colorMode: ColorMode =
    raw.colorMode === 'light' || raw.colorMode === 'dark' || raw.colorMode === 'system'
      ? raw.colorMode
      : 'system';
  const fallbackTheme: CanonicalThemeId =
    colorMode === 'dark' || (colorMode === 'system' && prefersDark) ? 'dark' : 'light';
  const theme: ThemeId = raw.theme
    ? resolveCanonicalThemeId(raw.theme, festiveVariant)
    : fallbackTheme;
  const fontScale: FontScaleLevel =
    raw.fontScale === 'sm' || raw.fontScale === 'md' || raw.fontScale === 'lg' || raw.fontScale === 'xl'
      ? raw.fontScale
      : typeof raw.fontSize === 'number'
      ? pxToFontScale(raw.fontSize)
      : 'md';
  return {
    theme,
    customThemeId: raw.customThemeId ?? null,
    festiveVariant,
    highContrastDark: Boolean(raw.highContrastDark),
    borderRadius:
      raw.borderRadius === 'sharp' || raw.borderRadius === 'pill' ? raw.borderRadius : 'rounded',
    fontScale,
    fontFamily:
      raw.fontFamily === 'lexend' || raw.fontFamily === 'serif' || raw.fontFamily === 'mono'
        ? raw.fontFamily
        : 'inter',
    reduceMotion: typeof raw.reduceMotion === 'boolean' ? raw.reduceMotion : sysReduce,
    lowSpecMode: Boolean(raw.lowSpecMode),
    showFocusBar: Boolean(raw.showFocusBar),
    colorMode,
    themePack: raw.themePack === 'tet' || raw.themePack === 'xmas' ? raw.themePack : 'default',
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

function loadInitialSettings(): AppearanceSettings {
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
    if (legacy && (CANONICAL_THEME_SET.has(legacy) || legacy === 'festive')) {
      return normalizeSettings({ theme: legacy as ThemeId });
    }
  } catch {
    // ignore storage errors
  }
  return defaultSettings();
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
    const initialSettings = loadInitialSettings();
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

  // React to live OS prefers-color-scheme changes while in `system` mode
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
        reduceMotion: mode === 'eco' ? true : false,
      })
    );
  }, []);

  const persistedCustomThemeId = settings.customThemeId ?? null;
  const activeCustomThemeId = previewCustomTheme?.id ?? (previewTheme ? null : persistedCustomThemeId);
  const activeCustomPalette = useMemo(() => {
    if (previewCustomTheme) return previewCustomTheme;
    if (!previewTheme && persistedCustomThemeId) {
      const meta = resolvePhase2VisualMeta(persistedCustomThemeId);
      return { id: persistedCustomThemeId, colors: meta.colors, isDark: meta.isDark };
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
    : previewTheme ?? (activeCustomPalette ? (activeCustomPalette.isDark ? 'dark' : 'light') : persistedTheme);
  const activeThemeMeta = getThemeMeta(activeTheme, settings.festiveVariant);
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
    (id: ThemeId | string, durationMs = MAX_PREVIEW_DURATION_MS, colors?: [string, string, string]) => {
      clearPreviewTimer();
      const clampedMs = Math.max(1000, Math.min(durationMs, MAX_PREVIEW_DURATION_MS));
      if (isPhase2ThemeId(id)) {
        const normalizedId = id.startsWith('theme:') ? id : `theme:${id}`;
        const meta = resolvePhase2VisualMeta(normalizedId);
        setPreviewTheme(null);
        setPreviewCustomTheme({
          id: normalizedId,
          colors: colors ?? meta.colors,
          isDark: meta.isDark,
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
    if (FREE_THEME_IDS.has(bare as CanonicalThemeId)) return true;
    const checker = ownershipCheckerRef.current;
    return checker ? checker(id) : true;
  }, []);

  const registerOwnershipChecker = useCallback(
    (checker: ((id: string) => boolean) | null) => {
      ownershipCheckerRef.current = checker;
    },
    []
  );

  const reconcileThemeOwnership = useCallback(
    (isOwnedFn: (id: string) => boolean) => {
      setSettings((prev) => {
        if (prev.customThemeId) {
          if (isOwnedFn(prev.customThemeId)) return prev;
          return normalizeSettings({ ...prev, customThemeId: null, theme: 'light' });
        }
        const current = resolveCanonicalThemeId(prev.theme, prev.festiveVariant);
        if (FREE_THEME_IDS.has(current) || isOwnedFn(current)) {
          return prev;
        }
        return normalizeSettings({ ...prev, theme: 'light' });
      });
    },
    []
  );

  // Apply DOM presentation tokens (supports RAM-only previewTheme without touching storage)
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', activeTheme);
    root.setAttribute('data-radius', settings.borderRadius);
    if (previewTheme || previewCustomTheme) {
      root.setAttribute('data-theme-preview', 'true');
    } else {
      root.removeAttribute('data-theme-preview');
    }

    if (activeCustomPalette) {
      root.setAttribute('data-p2-theme', activeCustomPalette.id);
      root.style.setProperty('--ml-p2-c0', activeCustomPalette.colors[0]);
      root.style.setProperty('--ml-p2-c1', activeCustomPalette.colors[1]);
      root.style.setProperty('--ml-p2-c2', activeCustomPalette.colors[2]);
    } else {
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

    root.classList.toggle('dark', isDark);
    root.setAttribute('data-font-scale', settings.fontScale);
    root.setAttribute('data-perf-mode', performanceMode);
    root.setAttribute('data-low-spec', settings.lowSpecMode || performanceMode === 'eco' ? 'true' : 'false');
    root.setAttribute('data-reduce-motion', effectiveReducedMotion ? 'true' : 'false');
    root.style.removeProperty('font-size');
    root.style.setProperty('--app-font-family', FONT_MAP[settings.fontFamily]);

    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute(
        'content',
        activeCustomPalette ? activeCustomPalette.colors[0] : activeThemeMeta.swatches[0]
      );
    }
  }, [
    settings,
    activeTheme,
    activeThemeMeta,
    activeCustomPalette,
    isDark,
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
      // Perform performance-mode & storage side effects outside React's state updater (StrictMode-safe)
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
          next.theme = 'dark';
          next.colorMode = 'dark';
        } else if (partial.colorMode === 'light' && !partial.theme) {
          next.theme = 'light';
          next.colorMode = 'light';
        } else if (partial.theme && partial.colorMode !== 'system') {
          next.colorMode = undefined;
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
      setSettings((prev) => {
        if (isPhase2ThemeId(id)) {
          const normalizedId = id.startsWith('theme:') ? id : `theme:${id}`;
          if (!canPersistTheme(normalizedId)) {
            return prev;
          }
          const meta = resolvePhase2VisualMeta(normalizedId);
          return normalizeSettings({
            ...prev,
            theme: meta.isDark ? 'dark' : 'light',
            customThemeId: normalizedId,
          });
        }
        const requested = resolveCanonicalThemeId(
          id === 'festive' ? prev.festiveVariant : id,
          prev.festiveVariant
        );
        if (!canPersistTheme(requested)) {
          return prev;
        }
        return normalizeSettings({
          ...prev,
          theme: requested,
          colorMode: undefined,
          customThemeId: null,
        });
      });
    },
    [canPersistTheme]
  );

  const setColorMode = useCallback((mode: ColorMode) => {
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
      return normalizeSettings({
        ...prev,
        colorMode: mode,
        theme: mode === 'dark' ? 'dark' : 'light',
        customThemeId: null,
      });
    });
  }, [stopThemePreview]);

  const setBorderRadius = useCallback((radius: BorderRadiusMode) => {
    setSettings((prev) => normalizeSettings({ ...prev, borderRadius: radius }));
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setSettings((prev) => {
        const nextVariant = mode === 'tet' || mode === 'xmas' ? mode : prev.festiveVariant;
        const requested = resolveCanonicalThemeId(
          mode === 'festive' ? prev.festiveVariant : mode,
          nextVariant
        );
        if (!canPersistTheme(requested)) {
          return prev;
        }
        return normalizeSettings({
          ...prev,
          theme: requested,
          colorMode: undefined,
          festiveVariant: nextVariant,
        });
      });
    },
    [canPersistTheme]
  );

  const toggleTheme = useCallback(() => {
    stopThemePreview();
    setSettings((prev) => {
      const currentlyDark = isThemeDark(prev.theme, prev.highContrastDark, prev.festiveVariant);
      return normalizeSettings({
        ...prev,
        colorMode: currentlyDark ? 'light' : 'dark',
        theme: currentlyDark ? 'light' : 'dark',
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
