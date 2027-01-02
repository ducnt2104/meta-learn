import type { Rarity } from '@/catalog/types';

// =========================================================================
// MetaLearn AI v8.0 — Authoritative Shop Theme Semantic Palette Engine
// Fixes "Equip Shop Theme stayed white Giấy Sáng" root cause completely:
// - Covers ALL shop themes (v6, limited, p2, v7, v8, vault) with full WCAG RGB tokens
// - Deterministically derives high-contrast palettes from [c0, c1, c2] swatches
// - Writes ALL semantic CSS variables + `data-shop-theme` + `.dark` atomically
// =========================================================================

export interface ShopThemeRgbTokens {
  canvas: string;
  surface: string;
  surfaceMuted: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  accent50: string;
  accent100: string;
  accent200: string;
  accent300: string;
  accent400: string;
  accent500: string;
  accent600: string;
  accent700: string;
  accent800: string;
  accent900: string;
  accent950: string;
  secondary500: string;
  secondary600: string;
  bgPrimaryHex: string;
  bgSurfaceHex: string;
  textPrimaryHex: string;
  glowColor: string;
}

export interface ShopThemePaletteSpec {
  id: string;
  /** Canonical bare key without `theme:` prefix */
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  rarity: Rarity;
  priceMlc: number;
  priceMld?: number;
  isDark: boolean;
  swatches: [string, string, string];
  tokens: ShopThemeRgbTokens;
}

type RgbTuple = [number, number, number];

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function hexToRgbTuple(hex: string): RgbTuple {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [15, 23, 42];
}

function rgbTupleToTriplet(rgb: RgbTuple): string {
  return `${clampByte(rgb[0])} ${clampByte(rgb[1])} ${clampByte(rgb[2])}`;
}

function rgbTupleToHex(rgb: RgbTuple): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`.toUpperCase();
}

function mixRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    clampByte(a[0] + (b[0] - a[0]) * clamped),
    clampByte(a[1] + (b[1] - a[1]) * clamped),
    clampByte(a[2] + (b[2] - a[2]) * clamped),
  ];
}

function relativeLuminance(rgb: RgbTuple): number {
  const norm = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

function buildPaletteTokens(
  canvasHex: string,
  accentHex: string,
  secondaryHex: string,
  isDark: boolean,
  overrides?: {
    surfaceHex?: string;
    surfaceMutedHex?: string;
    surfaceElevatedHex?: string;
    borderHex?: string;
    borderStrongHex?: string;
    textHex?: string;
    textSecondaryHex?: string;
    textMutedHex?: string;
    accent600Hex?: string;
    glowColor?: string;
  },
): ShopThemeRgbTokens {
  const canvasRgb = hexToRgbTuple(canvasHex);
  const accentRgb = hexToRgbTuple(accentHex);
  const secRgb = hexToRgbTuple(secondaryHex);
  const white: RgbTuple = [255, 255, 255];
  const black: RgbTuple = [6, 8, 14];

  const surfaceRgb = overrides?.surfaceHex
    ? hexToRgbTuple(overrides.surfaceHex)
    : isDark
    ? mixRgb(canvasRgb, white, 0.055)
    : mixRgb(canvasRgb, white, 0.72);
  const surfaceMutedRgb = overrides?.surfaceMutedHex
    ? hexToRgbTuple(overrides.surfaceMutedHex)
    : isDark
    ? mixRgb(canvasRgb, white, 0.1)
    : mixRgb(canvasRgb, accentRgb, 0.08);
  const surfaceElevatedRgb = overrides?.surfaceElevatedHex
    ? hexToRgbTuple(overrides.surfaceElevatedHex)
    : isDark
    ? mixRgb(canvasRgb, white, 0.14)
    : white;
  const borderRgb = overrides?.borderHex
    ? hexToRgbTuple(overrides.borderHex)
    : isDark
    ? mixRgb(mixRgb(canvasRgb, white, 0.16), accentRgb, 0.24)
    : mixRgb(canvasRgb, accentRgb, 0.2);
  const borderStrongRgb = overrides?.borderStrongHex
    ? hexToRgbTuple(overrides.borderStrongHex)
    : isDark
    ? mixRgb(borderRgb, accentRgb, 0.38)
    : mixRgb(borderRgb, accentRgb, 0.35);

  const textRgb: RgbTuple = overrides?.textHex
    ? hexToRgbTuple(overrides.textHex)
    : isDark
    ? [246, 244, 238]
    : [24, 30, 44];
  const textSecondaryRgb: RgbTuple = overrides?.textSecondaryHex
    ? hexToRgbTuple(overrides.textSecondaryHex)
    : isDark
    ? [214, 212, 206]
    : [66, 75, 92];
  const textMutedRgb: RgbTuple = overrides?.textMutedHex
    ? hexToRgbTuple(overrides.textMutedHex)
    : isDark
    ? [156, 158, 168]
    : [104, 114, 130];
  const textInverseRgb: RgbTuple = isDark ? canvasRgb : white;

  const accent600Rgb = overrides?.accent600Hex
    ? hexToRgbTuple(overrides.accent600Hex)
    : isDark
    ? accentRgb
    : mixRgb(accentRgb, black, 0.16);
  const accent500Rgb = isDark ? mixRgb(accentRgb, white, 0.14) : accentRgb;

  return {
    canvas: rgbTupleToTriplet(canvasRgb),
    surface: rgbTupleToTriplet(surfaceRgb),
    surfaceMuted: rgbTupleToTriplet(surfaceMutedRgb),
    surfaceElevated: rgbTupleToTriplet(surfaceElevatedRgb),
    border: rgbTupleToTriplet(borderRgb),
    borderStrong: rgbTupleToTriplet(borderStrongRgb),
    text: rgbTupleToTriplet(textRgb),
    textSecondary: rgbTupleToTriplet(textSecondaryRgb),
    textMuted: rgbTupleToTriplet(textMutedRgb),
    textInverse: rgbTupleToTriplet(textInverseRgb),
    accent50: rgbTupleToTriplet(isDark ? mixRgb(canvasRgb, accentRgb, 0.14) : mixRgb(white, accentRgb, 0.08)),
    accent100: rgbTupleToTriplet(isDark ? mixRgb(canvasRgb, accentRgb, 0.22) : mixRgb(white, accentRgb, 0.16)),
    accent200: rgbTupleToTriplet(isDark ? mixRgb(canvasRgb, accentRgb, 0.34) : mixRgb(white, accentRgb, 0.3)),
    accent300: rgbTupleToTriplet(mixRgb(accentRgb, white, 0.45)),
    accent400: rgbTupleToTriplet(mixRgb(accentRgb, white, 0.22)),
    accent500: rgbTupleToTriplet(accent500Rgb),
    accent600: rgbTupleToTriplet(accent600Rgb),
    accent700: rgbTupleToTriplet(mixRgb(accent600Rgb, black, 0.18)),
    accent800: rgbTupleToTriplet(mixRgb(accent600Rgb, black, 0.34)),
    accent900: rgbTupleToTriplet(mixRgb(accent600Rgb, black, 0.5)),
    accent950: rgbTupleToTriplet(mixRgb(accent600Rgb, black, 0.68)),
    secondary500: rgbTupleToTriplet(secRgb),
    secondary600: rgbTupleToTriplet(mixRgb(secRgb, black, 0.18)),
    bgPrimaryHex: rgbTupleToHex(canvasRgb),
    bgSurfaceHex: rgbTupleToHex(surfaceRgb),
    textPrimaryHex: rgbTupleToHex(textRgb),
    glowColor: overrides?.glowColor ?? `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.42)`,
  };
}

function defineShopTheme(cfg: {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  rarity: Rarity;
  priceMlc: number;
  priceMld?: number;
  isDark: boolean;
  swatches: [string, string, string];
  overrides?: Parameters<typeof buildPaletteTokens>[4];
}): ShopThemePaletteSpec {
  const key = cfg.id.startsWith('theme:') ? cfg.id.slice(6) : cfg.id;
  return {
    id: cfg.id,
    key,
    label: cfg.label,
    shortLabel: cfg.shortLabel,
    description: cfg.description,
    rarity: cfg.rarity,
    priceMlc: cfg.priceMlc,
    priceMld: cfg.priceMld,
    isDark: cfg.isDark,
    swatches: cfg.swatches,
    tokens: buildPaletteTokens(
      cfg.swatches[0],
      cfg.swatches[1],
      cfg.swatches[2],
      cfg.isDark,
      cfg.overrides,
    ),
  };
}

/**
 * Hand-crafted Premium Shop Theme Catalog (aligned 1:1 with Rust Backend `catalog_v6_data.rs`
 * + Curated v8 Themes, adding 14+ distinct Shop Themes on top of the 20 canonical themes = 34+ total!).
 */
export const SHOP_THEME_CATALOG: readonly ShopThemePaletteSpec[] = [
  defineShopTheme({
    id: 'theme:v6_hac_long_chi_ton',
    label: 'Giao Diện Hắc Long Chí Tôn',
    shortLabel: 'Hắc Long Chí Tôn',
    description: 'Nền đá obsidian huyền bí #07070A điểm xuyết đường chỉ vàng kim hoàng gia #D4AF37 quyền uy.',
    rarity: 'supreme',
    priceMlc: 48000,
    priceMld: 250,
    isDark: true,
    swatches: ['#07070A', '#D4AF37', '#F59E0B'],
    overrides: {
      surfaceHex: '#101016',
      surfaceMutedHex: '#18161F',
      surfaceElevatedHex: '#201D28',
      borderHex: '#4A3C1E',
      borderStrongHex: '#8C6E2E',
      textHex: '#FAF6E8',
      textSecondaryHex: '#E5DCC2',
      textMutedHex: '#A79B7C',
      accent600Hex: '#D4AF37',
      glowColor: 'rgba(212, 175, 55, 0.54)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_ngan_ha_vo_cuc',
    label: 'Giao Diện Ngân Hà Vô Cực',
    shortLabel: 'Ngân Hà Vô Cực',
    description: 'Bảng màu tím chàm vũ trụ sâu lắng cùng viền sáng tinh tú cực quang.',
    rarity: 'supreme',
    priceMlc: 44000,
    priceMld: 220,
    isDark: true,
    swatches: ['#060818', '#6366F1', '#22D3EE'],
    overrides: {
      surfaceHex: '#0F142B',
      surfaceMutedHex: '#161D3D',
      surfaceElevatedHex: '#1E2752',
      borderHex: '#354387',
      borderStrongHex: '#5B6ED1',
      textHex: '#F1F5FF',
      textSecondaryHex: '#CBD8FF',
      textMutedHex: '#90A2D4',
      glowColor: 'rgba(99, 102, 241, 0.52)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_cyberpunk_2099',
    label: 'Giao Diện Cyberpunk 2099',
    shortLabel: 'Cyberpunk 2099',
    description: 'Độ tương phản sắc nét với điểm nhấn xanh điện quang và hồng neon tương lai.',
    rarity: 'supreme',
    priceMlc: 42000,
    priceMld: 210,
    isDark: true,
    swatches: ['#070512', '#EC4899', '#00F5D4'],
    overrides: {
      surfaceHex: '#120C24',
      surfaceMutedHex: '#1B1336',
      surfaceElevatedHex: '#261A4A',
      borderHex: '#5C2985',
      borderStrongHex: '#9E3AD4',
      textHex: '#FDF4FF',
      textSecondaryHex: '#E5CEF5',
      textMutedHex: '#A78CC7',
      glowColor: 'rgba(236, 72, 153, 0.52)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_thu_vien_hoang_gia',
    label: 'Giao Diện Thư Viện Hoàng Gia',
    shortLabel: 'Thư Viện Hoàng Gia',
    description: 'Tông gỗ trầm ấm và sắc vàng cổ điển quý phái bảo vệ mắt khi đọc lâu.',
    rarity: 'legendary',
    priceMlc: 6200,
    priceMld: 18,
    isDark: true,
    swatches: ['#15110E', '#D97706', '#FDE68A'],
    overrides: {
      surfaceHex: '#1F1915',
      surfaceMutedHex: '#2A221C',
      surfaceElevatedHex: '#352B23',
      borderHex: '#5C442E',
      borderStrongHex: '#8C6843',
      textHex: '#FBF5EA',
      textSecondaryHex: '#E4D5BE',
      textMutedHex: '#AD9980',
      glowColor: 'rgba(217, 119, 6, 0.46)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_anh_dao_mua_thi',
    label: 'Giao Diện Hoa Anh Đào Mùa Thi',
    shortLabel: 'Anh Đào Mùa Thi',
    description: 'Sắc hồng phấn trong trẻo mang lại cảm giác nhẹ nhàng, phấn khởi suốt mùa ôn thi.',
    rarity: 'epic',
    priceMlc: 780,
    isDark: false,
    swatches: ['#FFF5F8', '#DB2777', '#F472B6'],
    overrides: {
      surfaceHex: '#FFFFFF',
      surfaceMutedHex: '#FCE8F0',
      borderHex: '#F5C4D8',
      borderStrongHex: '#E895B8',
      textHex: '#3A1527',
      textSecondaryHex: '#6E2F4D',
      textMutedHex: '#9C5E7B',
      glowColor: 'rgba(219, 39, 119, 0.3)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_cuc_quang_bac_cuc',
    label: 'Giao Diện Cực Quang Bắc Cực',
    shortLabel: 'Cực Quang Bắc Cực',
    description: 'Sắc xanh ngọc lục bảo cực quang trong trẻo giúp đầu óc luôn tỉnh táo.',
    rarity: 'legendary',
    priceMlc: 1420,
    isDark: true,
    swatches: ['#05131F', '#10B981', '#38BDF8'],
    overrides: {
      surfaceHex: '#0B1F30',
      surfaceMutedHex: '#122C42',
      surfaceElevatedHex: '#193954',
      borderHex: '#1E4C63',
      borderStrongHex: '#2E7591',
      textHex: '#ECFEFF',
      textSecondaryHex: '#BCEEF5',
      textMutedHex: '#7CB3C4',
      glowColor: 'rgba(16, 185, 129, 0.42)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_dai_duong_sau_tham',
    label: 'Giao Diện Đại Dương Sâu Thẳm',
    shortLabel: 'Đại Dương Sâu',
    description: 'Xanh thẳm đại dương giảm mỏi mắt cho những buổi tối luyện đề dài.',
    rarity: 'epic',
    priceMlc: 760,
    isDark: true,
    swatches: ['#041527', '#0EA5E9', '#2DD4BF'],
    overrides: {
      surfaceHex: '#09223B',
      surfaceMutedHex: '#0F2E4F',
      surfaceElevatedHex: '#163D66',
      borderHex: '#1D4D7A',
      borderStrongHex: '#2D6EA6',
      textHex: '#F0F9FF',
      textSecondaryHex: '#BAE6FD',
      textMutedHex: '#7FB4D6',
      glowColor: 'rgba(14, 165, 233, 0.42)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_rung_suong_mai',
    label: 'Giao Diện Rừng Sương Mai',
    shortLabel: 'Rừng Sương Mai',
    description: 'Xanh lá sương mai dịu mát lấy cảm hứng từ thiên nhiên trong lành.',
    rarity: 'rare',
    priceMlc: 440,
    isDark: false,
    swatches: ['#F2FAF5', '#059669', '#84CC16'],
    overrides: {
      surfaceHex: '#FFFFFF',
      surfaceMutedHex: '#E4F4EA',
      borderHex: '#BFE4CE',
      borderStrongHex: '#8CCAA6',
      textHex: '#0E2E20',
      textSecondaryHex: '#295843',
      textMutedHex: '#56806D',
      glowColor: 'rgba(5, 150, 105, 0.28)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_lofi_90s',
    label: 'Giao Diện Hoài Niệm Lo-fi 90s',
    shortLabel: 'Lo-fi 90s',
    description: 'Gam màu ấm áp cổ điển đậm chất băng cassette và góc học tập thập niên 90.',
    rarity: 'rare',
    priceMlc: 420,
    isDark: true,
    swatches: ['#1B1523', '#F59E0B', '#FB7185'],
    overrides: {
      surfaceHex: '#261E31',
      surfaceMutedHex: '#332842',
      surfaceElevatedHex: '#413454',
      borderHex: '#54416B',
      borderStrongHex: '#7A5E96',
      textHex: '#FDF4E7',
      textSecondaryHex: '#E5D3C5',
      textMutedHex: '#AD999E',
      glowColor: 'rgba(245, 158, 11, 0.4)',
    },
  }),
  defineShopTheme({
    id: 'theme:v6_hoang_hon_hoc_duong',
    label: 'Giao Diện Hoàng Hôn Học Đường',
    shortLabel: 'Hoàng Hôn Lớp Học',
    description: 'Ánh cam tím dịu dàng gợi cảm hứng sáng tạo sau giờ tan trường.',
    rarity: 'epic',
    priceMlc: 740,
    isDark: true,
    swatches: ['#1A1026', '#FB7185', '#FDBA74'],
    overrides: {
      surfaceHex: '#261738',
      surfaceMutedHex: '#34204C',
      surfaceElevatedHex: '#442A63',
      borderHex: '#5E387A',
      borderStrongHex: '#8C52AD',
      textHex: '#FFF5F7',
      textSecondaryHex: '#F3D2DF',
      textMutedHex: '#BC99B4',
      glowColor: 'rgba(251, 113, 133, 0.42)',
    },
  }),
  defineShopTheme({
    id: 'lim_v6_theme_ngan_ha_khoi_nguyen',
    label: 'Chủ Đề Thiên Hà Khởi Nguyên',
    shortLabel: 'Thiên Hà Khởi Nguyên',
    description: 'Không gian vũ trụ khởi nguyên đen lam sâu với ánh sao kim cương sắc nét.',
    rarity: 'limited',
    priceMlc: 2600,
    priceMld: 22,
    isDark: true,
    swatches: ['#050816', '#6366F1', '#22D3EE'],
    overrides: {
      surfaceHex: '#0C1229',
      surfaceMutedHex: '#131C3E',
      surfaceElevatedHex: '#1B2754',
      borderHex: '#304080',
      borderStrongHex: '#4F64BF',
      textHex: '#F8FAFC',
      textSecondaryHex: '#CBD5E1',
      textMutedHex: '#94A3B8',
      glowColor: 'rgba(34, 211, 238, 0.48)',
    },
  }),
  defineShopTheme({
    id: 'theme:v8_thanh_long_ngoc',
    label: 'Giao Diện Thanh Long Ngọc Bích',
    shortLabel: 'Thanh Long Ngọc',
    description: 'Sắc ngọc bích thẫm phối ánh điện lam sang trọng cho tư duy đột phá.',
    rarity: 'mythic',
    priceMlc: 1850,
    priceMld: 6,
    isDark: true,
    swatches: ['#051614', '#14B8A6', '#38BDF8'],
    overrides: {
      surfaceHex: '#0A2421',
      surfaceMutedHex: '#11332F',
      borderHex: '#1E524B',
      borderStrongHex: '#2E7A70',
      glowColor: 'rgba(20, 184, 166, 0.44)',
    },
  }),
  defineShopTheme({
    id: 'theme:v8_phuong_hoang_binh_minh',
    label: 'Giao Diện Phượng Hoàng Bình Minh',
    shortLabel: 'Phượng Hoàng Lửa',
    description: 'Đỏ thẫm trầm ấm hòa quyện vàng cam phượng hoàng tiếp lửa ôn thi.',
    rarity: 'mythic',
    priceMlc: 1920,
    priceMld: 6,
    isDark: true,
    swatches: ['#180A0C', '#F97316', '#FACC15'],
    overrides: {
      surfaceHex: '#241013',
      surfaceMutedHex: '#33171C',
      borderHex: '#5C262B',
      borderStrongHex: '#8C3A40',
      glowColor: 'rgba(249, 115, 22, 0.46)',
    },
  }),
  defineShopTheme({
    id: 'theme:v8_thach_anh_kyoto',
    label: 'Giao Diện Thạch Anh Kyoto',
    shortLabel: 'Thạch Anh Kyoto',
    description: 'Tông giấy tím sương thanh nhã chống chói, hài hòa giữa cổ điển và hiện đại.',
    rarity: 'epic',
    priceMlc: 680,
    isDark: false,
    swatches: ['#F8F5FF', '#7C3AED', '#EC4899'],
    overrides: {
      surfaceHex: '#FFFFFF',
      surfaceMutedHex: '#EFE9FE',
      borderHex: '#D9CCF7',
      borderStrongHex: '#BBA3EE',
      textHex: '#251742',
      textSecondaryHex: '#4E387A',
      textMutedHex: '#7A68A3',
      glowColor: 'rgba(124, 58, 237, 0.28)',
    },
  }),
];

const PALETTE_BY_KEY = new Map<string, ShopThemePaletteSpec>();
const PALETTE_BY_LABEL = new Map<string, ShopThemePaletteSpec>();

function normalizeLookupKey(raw: string): string {
  return (raw || '').trim().toLowerCase().replace(/^theme:/, '');
}

for (const spec of SHOP_THEME_CATALOG) {
  PALETTE_BY_KEY.set(spec.key.toLowerCase(), spec);
  PALETTE_BY_KEY.set(spec.id.toLowerCase(), spec);
  PALETTE_BY_LABEL.set(spec.label.toLowerCase(), spec);
}

// Explicit aliases so v6_theme_* / theme_hac_long_* / Vietnamese names ALWAYS resolve cleanly!
const THEME_ALIASES: Readonly<Record<string, string>> = {
  v6_theme_hac_long_chi_ton: 'v6_hac_long_chi_ton',
  theme_hac_long_chi_ton: 'v6_hac_long_chi_ton',
  hac_long_chi_ton: 'v6_hac_long_chi_ton',
  v6_theme_ngan_ha_vo_cuc: 'v6_ngan_ha_vo_cuc',
  v6_theme_cyberpunk_2099: 'v6_cyberpunk_2099',
  v6_theme_thu_vien_hoang_gia: 'v6_thu_vien_hoang_gia',
  v6_theme_anh_dao_mua_thi: 'v6_anh_dao_mua_thi',
  v6_theme_cuc_quang_bac_cuc: 'v6_cuc_quang_bac_cuc',
  v6_theme_dai_duong_sau_tham: 'v6_dai_duong_sau_tham',
  v6_theme_rung_suong_mai: 'v6_rung_suong_mai',
  v6_theme_lofi_90s: 'v6_lofi_90s',
  v6_theme_hoang_hon_hoc_duong: 'v6_hoang_hon_hoc_duong',
  vault_aurora_sovereign: 'v6_cuc_quang_bac_cuc',
};

const BUILTIN_CANONICAL_KEYS: ReadonlySet<string> = new Set([
  'light',
  'dark',
  'paper',
  'high-contrast',
  'glass-ice',
  'cyberpunk',
  'synthwave',
  'bento-pastel',
  'nord',
  'tokyo-night',
  'dracula',
  'catppuccin',
  'cattien',
  'ocean',
  'nebula',
  'eclipse',
  'tet',
  'xmas',
  'mid-autumn',
  'sakura',
  'festive',
  'forest',
  'sunset',
  'midnight_focus',
  'academic_paper',
  'forest_calm',
  'warm_amber',
  'high_contrast',
]);

/**
 * Returns true if `id` refers to a Shop / Custom theme (v6, limited, p2, v7, v8, vault)
 * rather than one of the built-in CSS `[data-theme]` themes.
 */
export function isShopCustomThemeId(id?: string | null): boolean {
  if (!id) return false;
  const trimmed = String(id).trim();
  if (!trimmed) return false;
  const key = normalizeLookupKey(trimmed);
  if (BUILTIN_CANONICAL_KEYS.has(key)) return false;
  if (PALETTE_BY_KEY.has(key) || key in THEME_ALIASES) return true;
  return (
    key.startsWith('v6_') ||
    key.startsWith('lim_v6_theme_') ||
    key.startsWith('theme_p2_') ||
    key.startsWith('p2_theme_') ||
    key.startsWith('v7_thm_') ||
    key.startsWith('v7_theme_') ||
    key.startsWith('v8_theme_') ||
    key.startsWith('vault_') ||
    trimmed.toLowerCase().startsWith('theme:')
  );
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const DERIVED_SWATCH_POOL: ReadonlyArray<{ swatches: [string, string, string]; isDark: boolean }> = [
  { swatches: ['#080A14', '#6366F1', '#38BDF8'], isDark: true },
  { swatches: ['#0A0812', '#D4AF37', '#F59E0B'], isDark: true },
  { swatches: ['#07161C', '#14B8A6', '#22D3EE'], isDark: true },
  { swatches: ['#14091D', '#EC4899', '#A855F7'], isDark: true },
  { swatches: ['#160D09', '#F97316', '#FACC15'], isDark: true },
  { swatches: ['#F6F9FC', '#0284C7', '#38BDF8'], isDark: false },
];

/**
 * Resolves a complete high-contrast semantic RGB palette for ANY shop theme ID or name.
 * NEVER falls back to white `'light'` (`Giấy Sáng`) for a dark or named shop theme!
 */
export function resolveShopThemePalette(
  idOrName: string,
  fallbackColors?: [string, string, string],
  fallbackLabel?: string,
): ShopThemePaletteSpec {
  const raw = String(idOrName || '').trim();
  const key = normalizeLookupKey(raw);

  // 1. Exact ID or alias lookup
  const direct = PALETTE_BY_KEY.get(key) ?? PALETTE_BY_KEY.get(THEME_ALIASES[key] ?? '');
  if (direct) return direct;

  // 2. Label lookup (supports Vietnamese names such as "Giao Diện Hắc Long Chí Tôn")
  const byLabel = PALETTE_BY_LABEL.get(raw.toLowerCase());
  if (byLabel) return byLabel;

  // If caller explicitly passed custom swatches for an unrecognized ID, derive deterministically from those swatches
  if (!fallbackColors) {
    if (/hắc long|hac_long/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_hac_long_chi_ton')!;
    }
    if (/ngân hà|ngan_ha|galaxy|thiên hà/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_ngan_ha_vo_cuc')!;
    }
    if (/cyberpunk|2099|neon/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_cyberpunk_2099')!;
    }
    if (/thư viện|thu_vien|hoàng gia|hoang_gia/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_thu_vien_hoang_gia')!;
    }
    if (/cực quang|cuc_quang|aurora/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_cuc_quang_bac_cuc')!;
    }
    if (/đại dương|dai_duong|ocean|biển/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_dai_duong_sau_tham')!;
    }
    if (/anh đào|anh_dao|sakura/i.test(raw)) {
      return PALETTE_BY_KEY.get('v6_anh_dao_mua_thi')!;
    }
  }

  // 3. Deterministic derivation from provided [c0, c1, c2] swatches or hashed pool
  const seed = hashSeed(key || raw || 'shop_theme');
  const picked = DERIVED_SWATCH_POOL[seed % DERIVED_SWATCH_POOL.length];
  const swatches: [string, string, string] = fallbackColors ?? picked.swatches;
  const lum = relativeLuminance(hexToRgbTuple(swatches[0]));
  const isDark = fallbackColors ? lum < 0.36 : picked.isDark;
  const prettyName =
    fallbackLabel ||
    key
      .replace(/^(v6_|v7_|v8_|theme_p2_|p2_theme_|lim_v6_theme_)/, '')
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ') ||
    'Chủ Đề Đặc Biệt';

  return defineShopTheme({
    id: raw.startsWith('theme:') ? raw : `theme:${key}`,
    label: prettyName,
    shortLabel: prettyName.slice(0, 22),
    description: 'Chủ đề giao diện tinh chỉnh với bảng màu tương phản cao.',
    rarity: 'epic',
    priceMlc: 600,
    isDark,
    swatches,
  });
}

export interface CssVarTarget {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  style: {
    setProperty: (prop: string, value: string) => void;
    removeProperty: (prop: string) => void;
  };
}

const SHOP_THEME_COMPANION_BG: Readonly<Record<string, string>> = {
  v6_ngan_ha_vo_cuc: 'bg_vu_tru_sieu_viet_sss',
  v6_hac_long_chi_ton: 'bg_hac_long_chi_ton',
  v6_cyberpunk_2099: 'bg_chan_troi_quang_hoc',
  v6_thu_vien_hoang_gia: 'bg_thu_vien_anh_nen',
  v6_anh_dao_mua_thi: 'bg_vuon_anh_dao_kyoto',
  v6_cuc_quang_bac_cuc: 'bg_cuc_quang_bac_au',
  v6_dai_duong_sau_tham: 'bg_dai_duong_san_ho',
  v6_rung_suong_mai: 'bg_dom_dom_dai_ngan',
  v6_lofi_90s: 'bg_mua_pho_dem_lofi',
  v6_hoang_hon_hoc_duong: 'bg_hoang_hon_phuong_hoang',
  lim_v6_theme_ngan_ha_khoi_nguyen: 'bg_thien_ha_xoay_vo_tan',
  v8_thanh_long_ngoc: 'bg_loi_dien_thanh_long',
  v8_phuong_hoang_binh_minh: 'bg_hoang_hon_phuong_hoang',
  v8_thach_anh_kyoto: 'bg_doi_oai_huong_gio',
};

/**
 * Resolves the built-in companion ambient background for any premium/SSS Shop Theme
 * so equipping an SSS theme produces an immediate living visual transformation even
 * when the user has not separately equipped a background item.
 */
export function resolveCompanionBackgroundForShopTheme(themeId?: string | null): string | null {
  if (!themeId) return null;
  const key = normalizeLookupKey(themeId);
  const aliased = THEME_ALIASES[key] ?? key;
  return SHOP_THEME_COMPANION_BG[aliased] ?? null;
}

const MANAGED_SHOP_THEME_VARS: readonly string[] = [
  '--color-canvas',
  '--color-surface',
  '--color-surface-muted',
  '--color-surface-elevated',
  '--color-border',
  '--color-border-strong',
  '--color-text',
  '--color-text-secondary',
  '--color-text-muted',
  '--color-text-inverse',
  '--accent-50',
  '--accent-100',
  '--accent-200',
  '--accent-300',
  '--accent-400',
  '--accent-500',
  '--accent-600',
  '--accent-700',
  '--accent-800',
  '--accent-900',
  '--accent-950',
  '--secondary-500',
  '--secondary-600',
  '--bg-canvas',
  '--bg-primary',
  '--bg-surface',
  '--bg-elevated',
  '--text-primary',
  '--text-secondary',
  '--border-subtle',
  '--accent-primary',
  '--ml-theme-glow',
  '--bg-base',
  '--surface-glass',
  '--surface-card',
  '--border-accent',
  '--accent-glow',
  '--sidebar-tint',
];

export function applyShopThemeCssVars(root: CssVarTarget, palette: ShopThemePaletteSpec): void {
  const t = palette.tokens;
  root.setAttribute('data-shop-theme', palette.key);
  root.style.setProperty('--color-canvas', t.canvas);
  root.style.setProperty('--color-surface', t.surface);
  root.style.setProperty('--color-surface-muted', t.surfaceMuted);
  root.style.setProperty('--color-surface-elevated', t.surfaceElevated);
  root.style.setProperty('--color-border', t.border);
  root.style.setProperty('--color-border-strong', t.borderStrong);
  root.style.setProperty('--color-text', t.text);
  root.style.setProperty('--color-text-secondary', t.textSecondary);
  root.style.setProperty('--color-text-muted', t.textMuted);
  root.style.setProperty('--color-text-inverse', t.textInverse);
  root.style.setProperty('--accent-50', t.accent50);
  root.style.setProperty('--accent-100', t.accent100);
  root.style.setProperty('--accent-200', t.accent200);
  root.style.setProperty('--accent-300', t.accent300);
  root.style.setProperty('--accent-400', t.accent400);
  root.style.setProperty('--accent-500', t.accent500);
  root.style.setProperty('--accent-600', t.accent600);
  root.style.setProperty('--accent-700', t.accent700);
  root.style.setProperty('--accent-800', t.accent800);
  root.style.setProperty('--accent-900', t.accent900);
  root.style.setProperty('--accent-950', t.accent950);
  root.style.setProperty('--secondary-500', t.secondary500);
  root.style.setProperty('--secondary-600', t.secondary600);
  root.style.setProperty('--bg-canvas', t.bgPrimaryHex);
  root.style.setProperty('--bg-primary', t.bgPrimaryHex);
  root.style.setProperty('--bg-surface', t.bgSurfaceHex);
  root.style.setProperty('--bg-elevated', `rgb(${t.surfaceElevated})`);
  root.style.setProperty('--text-primary', t.textPrimaryHex);
  root.style.setProperty('--text-secondary', `rgb(${t.textSecondary})`);
  root.style.setProperty('--border-subtle', `rgb(${t.border})`);
  root.style.setProperty('--accent-primary', `rgb(${t.accent600})`);
  root.style.setProperty('--ml-theme-glow', t.glowColor);
  // v9.0 Extended Semantic Tokens (unified across root, cards, sidebar, scrollbars, and glow accents)
  root.style.setProperty('--bg-base', t.bgPrimaryHex);
  root.style.setProperty('--surface-glass', `rgb(${t.surface} / var(--ml-glass-alpha, 0.78))`);
  root.style.setProperty('--surface-card', `rgb(${t.surface} / var(--ml-glass-alpha, 0.82))`);
  root.style.setProperty('--border-accent', `rgb(${t.borderStrong})`);
  root.style.setProperty('--accent-glow', t.glowColor);
  root.style.setProperty('--sidebar-tint', `rgb(${t.surface} / var(--ml-sidebar-alpha, 0.82))`);
}

export function clearShopThemeCssVars(root: CssVarTarget): void {
  root.removeAttribute('data-shop-theme');
  for (const prop of MANAGED_SHOP_THEME_VARS) {
    root.style.removeProperty(prop);
  }
}
