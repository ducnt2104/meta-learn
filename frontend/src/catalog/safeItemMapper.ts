// =========================================================================
// MetaLearn AI v9.0 — Defensive Shop & Study Pet Safe Item Mapper (Zod)
// Eliminates `Cannot read properties of undefined (reading 'id')` permanently
// across API payloads, uninitialized WASM states, empty arrays, and removed IDs.
// =========================================================================

import { z } from 'zod';
import type { Rarity } from './types';
import type { PetEvolutionStage, PetSpecies, StudyPetItem } from './wasmCatalog';

const GENERIC_DESCRIPTION_PATTERNS: readonly RegExp[] = [
  /^vật phẩm tinh tuyển với hiệu ứng chuyển động mượt mà\.?$/i,
  /^vật phẩm cửa hàng\.?$/i,
  /^mô tả đang cập nhật\.?$/i,
];

export function isGenericFallbackDescription(raw?: string | null): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length < 8) return true;
  return GENERIC_DESCRIPTION_PATTERNS.some((re) => re.test(trimmed));
}

export function sanitizeShopDescription(
  rawDesc: string | null | undefined,
  name: string,
  category: string,
): string {
  const trimmed = (rawDesc || '').trim();
  if (!isGenericFallbackDescription(trimmed)) {
    return trimmed;
  }
  const cleanName = (name || 'Vật phẩm đặc biệt').trim();
  switch (category) {
    case 'avatars':
      return `Chân dung nghệ thuật "${cleanName}" khắc họa cá tính học giả nổi bật trên hồ sơ và phòng học.`;
    case 'avatar_frames':
      return `Khung đại diện điêu khắc "${cleanName}" tôn lên thần thái riêng ở bảng xếp hạng và lớp học.`;
    case 'banners':
      return `Ảnh bìa chuyển động đa tầng "${cleanName}" mang chiều sâu sống động cho trang cá nhân.`;
    case 'titles':
      return `Danh hiệu danh giá "${cleanName}" tỏa sáng nổi bật cạnh tên bạn trên toàn nền tảng.`;
    case 'stickers':
      return `Bộ nhãn dán biểu cảm "${cleanName}" hòa sắc dịu mắt với giao diện tối cho nhóm học tập.`;
    case 'pets':
      return `Linh thú đồng hành "${cleanName}" tiếp thêm cảm hứng mỗi phiên học và tiến hóa theo tiến độ của bạn.`;
    case 'themes':
      return `Bảng màu chủ đề "${cleanName}" tinh chỉnh độ tương phản dễ đọc và sắc nhấn đồng bộ mọi khu vực.`;
    case 'backgrounds':
    case 'animated_themes':
      return `Không gian hình nền động "${cleanName}" chuyển động êm dịu phía sau mặt kính học tập.`;
    case 'sound_packs':
      return `Bộ âm thanh phản hồi "${cleanName}" tạo cảm giác chạm bấm rõ ràng và giàu cảm hứng khi làm bài.`;
    case 'bgm_packs':
      return `Giai điệu học tập "${cleanName}" giúp ổn định nhịp tập trung bền bỉ suốt buổi ôn luyện.`;
    default:
      return `Thiết kế "${cleanName}" được trau chuốt riêng cho hành trình chinh phục tri thức tại MetaLearn AI.`;
  }
}

export const DEFAULT_PET_STAGES: [
  PetEvolutionStage,
  PetEvolutionStage,
  PetEvolutionStage,
  PetEvolutionStage,
] = [
  { stage: 1, label: 'Trứng Tri Thức', minXp: 0, scale: 0.86, auraGlow: false, titleSuffix: 'Sơ Sinh' },
  { stage: 2, label: 'Bạn Nhỏ Tò Mò', minXp: 150, scale: 0.96, auraGlow: false, titleSuffix: 'Tập Sự' },
  { stage: 3, label: 'Học Giả Đồng Hành', minXp: 500, scale: 1.06, auraGlow: true, titleSuffix: 'Tinh Anh' },
  { stage: 4, label: 'Linh Thú Thức Tỉnh', minXp: 1200, scale: 1.15, auraGlow: true, titleSuffix: 'Huyền Thoại' },
];

export const FALLBACK_STUDY_PET: StudyPetItem = {
  id: 'pet_cu_tri_thuc',
  name: 'Cú Tri Thức',
  description: 'Chú cú tinh anh thích lắng nghe bạn ôn bài và ghi nhớ công thức.',
  category: 'pets',
  rarity: 'common',
  price: 0,
  config: {
    species: 'owl',
    primaryColor: '#6366F1',
    secondaryColor: '#E0E7FF',
    accentColor: '#F59E0B',
    eyeColor: '#1E1B4B',
    studyQuirk: 'Gật gù và chớp mắt vui vẻ mỗi khi bạn hoàn thành câu hỏi khó.',
    stages: DEFAULT_PET_STAGES,
  },
};

const VALID_RARITIES = new Set<Rarity>([
  'common',
  'rare',
  'epic',
  'legendary',
  'mythic',
  'supreme',
  'limited',
]);

const VALID_SPECIES = new Set<PetSpecies>([
  'owl',
  'cat',
  'squirrel',
  'arctic_fox',
  'crystal_turtle',
  'mini_bot',
  'star_unicorn',
  'phoenix',
  'jade_dragon',
  'cosmic_spirit',
]);

const RawShopItemSchema = z
  .object({
    id: z.string().trim().min(1),
    name: z.string().optional(),
    description: z.string().optional(),
    category: z.string().optional(),
    rarity: z.string().optional(),
    price: z.number().optional(),
    price_mlc: z.number().optional(),
    price_mld: z.number().optional(),
    colors: z.array(z.string()).optional(),
  })
  .passthrough();

export function normalizeSafeRarity(raw?: string | null): Rarity {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'sss' || clean === 'supreme' || clean === 'chi_ton') return 'supreme';
  if (clean === 'limited' || clean === 'huu_han') return 'limited';
  if (clean === 'ss' || clean === 'mythic' || clean === 'unique') return 'mythic';
  if (clean === 's' || clean === 'legendary') return 'legendary';
  if (clean === 'sr' || clean === 'epic') return 'epic';
  if (clean === 'r' || clean === 'rare') return 'rare';
  if (VALID_RARITIES.has(clean as Rarity)) return clean as Rarity;
  return 'common';
}

export interface NormalizedSafeShopItem {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: Rarity;
  price: number;
  price_mld: number;
  colors: [string, string, string];
  raw: Record<string, unknown>;
}

/**
 * Safely normalizes any unknown payload item (server API, local cache, or catalog).
 * Returns `null` for `null`/`undefined`/items missing a valid non-empty `id` instead of crashing.
 */
export function safeNormalizeShopItem(input: unknown): NormalizedSafeShopItem | null {
  if (!input || typeof input !== 'object') return null;
  const parsed = RawShopItemSchema.safeParse(input);
  if (!parsed.success) return null;
  const d = parsed.data;
  const category = (d.category || 'backgrounds').trim().toLowerCase();
  const name = (d.name || d.id).trim() || d.id;
  const rarity = normalizeSafeRarity(d.rarity);
  const price =
    typeof d.price_mlc === 'number' && Number.isFinite(d.price_mlc)
      ? Math.max(0, Math.round(d.price_mlc))
      : typeof d.price === 'number' && Number.isFinite(d.price)
      ? Math.max(0, Math.round(d.price))
      : 0;
  const priceMld =
    typeof d.price_mld === 'number' && Number.isFinite(d.price_mld)
      ? Math.max(0, Math.round(d.price_mld))
      : 0;
  const colors: [string, string, string] =
    Array.isArray(d.colors) && d.colors.length >= 3
      ? [String(d.colors[0] || '#1E1B4B'), String(d.colors[1] || '#6366F1'), String(d.colors[2] || '#38BDF8')]
      : ['#1E1B4B', '#6366F1', '#38BDF8'];

  return {
    id: d.id,
    name,
    description: sanitizeShopDescription(d.description, name, category),
    category,
    rarity,
    price,
    price_mld: priceMld,
    colors,
    raw: input as Record<string, unknown>,
  };
}

/**
 * Safely normalizes a Pet item or resolves any pet ID against a catalog list,
 * ALWAYS returning a complete, valid `StudyPetItem` with 4 evolution stages — NEVER `undefined`!
 */
export function safeResolvePetSpec(
  petId: string | null | undefined,
  catalogList?: ReadonlyArray<StudyPetItem | null | undefined>,
  fallbackOverride?: Partial<StudyPetItem>,
): StudyPetItem {
  const safeList = Array.isArray(catalogList)
    ? catalogList.filter((p): p is StudyPetItem => Boolean(p && typeof p.id === 'string' && p.id.trim().length > 0))
    : [];

  const cleanId = typeof petId === 'string' ? petId.trim() : '';
  const found =
    (cleanId ? safeList.find((p) => p.id.toLowerCase() === cleanId.toLowerCase()) : undefined) ??
    safeList[0];

  const source = found ?? (fallbackOverride?.id ? (fallbackOverride as StudyPetItem) : FALLBACK_STUDY_PET);
  const rawCfg = (source.config ?? {}) as Partial<StudyPetItem['config']>;
  const species: PetSpecies =
    rawCfg.species && VALID_SPECIES.has(rawCfg.species) ? rawCfg.species : 'owl';

  const stages =
    Array.isArray(rawCfg.stages) && rawCfg.stages.length === 4
      ? (rawCfg.stages as [PetEvolutionStage, PetEvolutionStage, PetEvolutionStage, PetEvolutionStage])
      : DEFAULT_PET_STAGES;

  return {
    id: source.id || FALLBACK_STUDY_PET.id,
    name: source.name || FALLBACK_STUDY_PET.name,
    description: sanitizeShopDescription(source.description, source.name || source.id, 'pets'),
    category: 'pets',
    rarity: normalizeSafeRarity(source.rarity),
    price: typeof source.price === 'number' && Number.isFinite(source.price) ? Math.max(0, source.price) : 0,
    config: {
      species,
      primaryColor: rawCfg.primaryColor || '#6366F1',
      secondaryColor: rawCfg.secondaryColor || '#E0E7FF',
      accentColor: rawCfg.accentColor || '#F59E0B',
      eyeColor: rawCfg.eyeColor || '#1E1B4B',
      studyQuirk: rawCfg.studyQuirk || 'Đồng hành cùng bạn chinh phục mục tiêu mỗi ngày.',
      stages,
    },
  };
}
