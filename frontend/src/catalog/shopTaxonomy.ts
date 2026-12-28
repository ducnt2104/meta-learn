import type { Rarity, ShopCategoryId } from './types';
import type { V3ExtensionCategoryId } from './index';
import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export type MegaGroupId =
  | 'profile_identity'
  | 'effects_fx'
  | 'spaces_bg'
  | 'audio_focus'
  | 'social_chat'
  | 'treasures_utils';

export type ShopV5SectionId =
  | 'profile_prestige'
  | 'vip_fx_themes'
  | 'audio_bgm'
  | 'mld_vault';

export type StyleTagId =
  | 'galaxy'
  | 'classic'
  | 'cyberpunk'
  | 'nature'
  | 'minimal'
  | 'anime'
  | 'ocean'
  | 'fire'
  | 'crystal'
  | 'retro';

export type RenderEngineId =
  | 'svg'
  | 'canvas2d'
  | 'webgl2'
  | 'glb3d'
  | 'webaudio'
  | 'audio_stream';

export type ShopSubTabId =
  | ShopCategoryId
  | V3ExtensionCategoryId
  | 'themes'
  | 'mystery'
  | 'utilities'
  | 'giftcode'
  | 'audio_studio';

export interface MegaGroupMeta {
  id: MegaGroupId;
  label: string;
  shortLabel: string;
  description: string;
  defaultSubTab: ShopSubTabId;
  subTabs: ShopSubTabId[];
}

export interface ShopV5SectionMeta {
  id: ShopV5SectionId;
  label: string;
  shortLabel: string;
  description: string;
  categories: string[];
}

export const SHOP_V5_SECTIONS_FALLBACK: ShopV5SectionMeta[] = [
  {
    id: 'profile_prestige',
    label: 'Hồ sơ & Danh vọng',
    shortLabel: 'Hồ sơ',
    description: 'Ảnh đại diện, Khung đại diện, Ảnh bìa, Danh hiệu, Huy hiệu, Khung chat, Nhãn dán & Thú cưng.',
    categories: [
      'avatars',
      'avatar_frames',
      'banners',
      'titles',
      'badges',
      'chat_bubbles',
      'stickers',
      'pets',
    ],
  },
  {
    id: 'vip_fx_themes',
    label: 'Giao diện & Hiệu ứng VIP',
    shortLabel: 'Giao diện VIP',
    description:
      'Chủ đề ứng dụng, Hình nền động, Hiệu ứng nền, Hiệu ứng giao diện, Vệt con trỏ, Bấm chạm, Hoàn thành & Phòng thi.',
    categories: [
      'themes',
      'backgrounds',
      'animated_themes',
      'ui_effects',
      'cursor_trails',
      'click_effects',
      'task_effects',
      'exam_theme',
      'answer_effect',
      'transition_effect',
      'timer_skin',
      'celebration_effect',
    ],
  },
  {
    id: 'audio_bgm',
    label: 'Âm thanh & Nhạc nền',
    shortLabel: 'Âm thanh',
    description: '16 Nhạc nền học tập tập trung, 8 Gói âm thanh tương tác & Bộ trộn âm thanh 3 kênh.',
    categories: ['bgm_packs', 'sound_packs', 'audio_studio'],
  },
  {
    id: 'mld_vault',
    label: 'Kho Báu Kim Cương',
    shortLabel: 'Kho Báu MLD',
    description:
      'Vật phẩm Độc bản Thần thoại, Đá Nâng Bậc, Đặc quyền học tập & Phòng thi VIP, Rương kho báu & Mã quà tặng.',
    categories: ['mld_exclusive', 'upgrade_stones', 'vip_privileges', 'mystery', 'giftcode'],
  },
];

export function getShopV5Sections(): ShopV5SectionMeta[] {
  if (isWasmMainReady()) {
    try {
      const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const raw = wasm.shop_v5_sections_json?.();
      if (typeof raw === 'string' && raw.length > 2) {
        const parsed = JSON.parse(raw) as Array<Partial<ShopV5SectionMeta>>;
        if (Array.isArray(parsed) && parsed.length === 4) {
          return SHOP_V5_SECTIONS_FALLBACK.map((fb) => {
            const matched = parsed.find((p) => p.id === fb.id);
            return matched
              ? {
                  ...fb,
                  label: matched.label || fb.label,
                  shortLabel: matched.shortLabel || fb.shortLabel,
                  description: matched.description || fb.description,
                  categories:
                    Array.isArray(matched.categories) && matched.categories.length > 0
                      ? matched.categories
                      : fb.categories,
                }
              : fb;
          });
        }
      }
    } catch {
      // Fall through cleanly to JS fallback
    }
  }
  return SHOP_V5_SECTIONS_FALLBACK;
}

export const SHOP_V5_SECTIONS: ShopV5SectionMeta[] = SHOP_V5_SECTIONS_FALLBACK;

export interface UpgradeTierCost {
  fromTier: number;
  toTier: number;
  mlc: number;
  mld: number;
  label: string;
  badgeLabel: string;
}

export function computeUpgradeTierCost(currentTier: number, rarity: Rarity = 'epic'): UpgradeTierCost | null {
  const safeTier = Math.max(1, Math.floor(currentTier || 1));
  if (safeTier >= 4) return null;

  if (isWasmMainReady()) {
    try {
      const wasm = getWasmSync() as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
      const raw = wasm.shop_compute_upgrade_cost_json?.('cosmetic', safeTier, rarity);
      if (typeof raw === 'string' && raw.length > 2) {
        const parsed = JSON.parse(raw) as {
          can_upgrade?: boolean;
          next_tier?: number;
          cost_mlc?: number;
          cost_mld?: number;
          mlc_cost?: number;
          mld_cost?: number;
          mlc?: number;
          mld?: number;
        };
        if (parsed.can_upgrade === false) return null;
        const toTier = parsed.next_tier ?? safeTier + 1;
        const mlc = parsed.cost_mlc ?? parsed.mlc_cost ?? parsed.mlc ?? (toTier === 2 ? 350 : toTier === 3 ? 800 : 1800);
        const mld = parsed.cost_mld ?? parsed.mld_cost ?? parsed.mld ?? (toTier === 2 ? 2 : toTier === 3 ? 5 : 12);
        return {
          fromTier: safeTier,
          toTier,
          mlc,
          mld,
          badgeLabel: toTier === 4 ? 'Bậc 4 Tối Thượng' : `Bậc ${toTier}`,
          label:
            toTier === 4
              ? `Nâng Bậc 4 Tối Thượng · ${mlc.toLocaleString('vi-VN')} MLC + ${mld} MLD`
              : `Nâng Bậc ${toTier} · ${mlc.toLocaleString('vi-VN')} MLC + ${mld} MLD`,
        };
      }
    } catch {
      // Fall through cleanly to JS fallback
    }
  }

  if (safeTier === 1) {
    return {
      fromTier: 1,
      toTier: 2,
      mlc: 350,
      mld: 2,
      badgeLabel: 'Bậc 2',
      label: 'Nâng Bậc 2 · 350 MLC + 2 MLD',
    };
  }
  if (safeTier === 2) {
    return {
      fromTier: 2,
      toTier: 3,
      mlc: 800,
      mld: 5,
      badgeLabel: 'Bậc 3',
      label: 'Nâng Bậc 3 · 800 MLC + 5 MLD',
    };
  }
  return {
    fromTier: 3,
    toTier: 4,
    mlc: 1800,
    mld: 12,
    badgeLabel: 'Bậc 4 Tối Thượng',
    label: 'Nâng Bậc 4 Tối Thượng · 1.800 MLC + 12 MLD',
  };
}

export function normalizeCanonicalShopCategory(raw?: string | null): string {
  const c = (raw || '').trim().toLowerCase();
  if (c === 'avatar' || c === 'avatars') return 'avatars';
  if (c === 'avatar_frame' || c === 'avatar_frames') return 'avatar_frames';
  if (c === 'cover' || c === 'banner' || c === 'banners') return 'banners';
  if (c === 'title' || c === 'titles') return 'titles';
  if (c === 'badge' || c === 'badges') return 'badges';
  if (c === 'chat_frame' || c === 'chat_bubble' || c === 'chat_bubbles') return 'chat_bubbles';
  if (c === 'sticker' || c === 'stickers') return 'stickers';
  if (c === 'pet' || c === 'pets') return 'pets';
  if (c === 'bg_effect' || c === 'background' || c === 'backgrounds') return 'backgrounds';
  if (c === 'animated_theme' || c === 'animated_themes') return 'animated_themes';
  if (c === 'theme' || c === 'themes') return 'themes';
  if (c === 'border_effect' || c === 'ui_effect' || c === 'ui_effects') return 'ui_effects';
  if (c === 'cursor_trail' || c === 'cursor_trails') return 'cursor_trails';
  if (c === 'click_effect' || c === 'click_effects') return 'click_effects';
  if (c === 'task_effect' || c === 'task_effects') return 'task_effects';
  if (c === 'music_pack' || c === 'bgm_pack' || c === 'bgm_packs') return 'bgm_packs';
  if (c === 'sound_pack' || c === 'sound_packs') return 'sound_packs';
  if (c === 'voice_pack' || c === 'voice_packs') return 'voice_packs';
  if (c === 'limited_event' || c === 'limited') return 'limited';
  if (c === 'combo_pack' || c === 'combos') return 'combos';
  if (c === 'timer_style') return 'timer_skin';
  return c;
}

export function categoryToV5Section(category: string): ShopV5SectionId {
  const c = normalizeCanonicalShopCategory(category);
  if (
    c === 'avatars' ||
    c === 'avatar_frames' ||
    c === 'banners' ||
    c === 'titles' ||
    c === 'badges' ||
    c === 'chat_bubbles' ||
    c === 'stickers' ||
    c === 'pets'
  ) {
    return 'profile_prestige';
  }
  if (c === 'bgm_packs' || c === 'sound_packs' || c === 'voice_packs' || c === 'audio_studio') {
    return 'audio_bgm';
  }
  if (
    c === 'mld_exclusive' ||
    c === 'mld_vault_exclusive' ||
    c === 'upgrade_stones' ||
    c === 'evolution_stones' ||
    c === 'vip_privileges' ||
    c === 'study_perks' ||
    c === 'mld_perks' ||
    c === 'limited' ||
    c === 'mystery' ||
    c === 'utilities' ||
    c === 'giftcode'
  ) {
    return 'mld_vault';
  }
  return 'vip_fx_themes';
}

export const SHOP_MEGA_GROUPS: MegaGroupMeta[] = [
  {
    id: 'profile_identity',
    label: 'Hồ sơ & Danh xưng',
    shortLabel: 'Hồ sơ',
    description: 'Ảnh đại diện, khung viền, ảnh bìa, danh hiệu, huy hiệu và thú cưng đồng hành.',
    defaultSubTab: 'avatars',
    subTabs: ['avatars', 'avatar_frames', 'banners', 'titles', 'badges', 'pets'],
  },
  {
    id: 'effects_fx',
    label: 'Hiệu ứng & Tương tác',
    shortLabel: 'Hiệu ứng',
    description: 'Hiệu ứng giao diện, nền chủ đề động, vệt con trỏ, chạm tay và hoàn thành.',
    defaultSubTab: 'ui_effects',
    subTabs: ['ui_effects', 'animated_themes', 'cursor_trails', 'click_effects', 'task_effects'],
  },
  {
    id: 'spaces_bg',
    label: 'Không gian & Nền động',
    shortLabel: 'Không gian',
    description: 'Chủ đề giao diện sáng/tối theo mùa và hình nền chuyển động.',
    defaultSubTab: 'themes',
    subTabs: ['themes', 'backgrounds'],
  },
  {
    id: 'audio_focus',
    label: 'Âm thanh & Tập trung',
    shortLabel: 'Âm thanh',
    description: 'Nhạc nền tập trung, gói âm thanh tương tác và phòng hòa âm Ambient.',
    defaultSubTab: 'bgm_packs',
    subTabs: ['bgm_packs', 'sound_packs', 'audio_studio'],
  },
  {
    id: 'social_chat',
    label: 'Giao tiếp & Cộng đồng',
    shortLabel: 'Cộng đồng',
    description: 'Khung tin nhắn nổi bật và bộ nhãn dán học tập sinh động.',
    defaultSubTab: 'chat_bubbles',
    subTabs: ['chat_bubbles', 'stickers'],
  },
  {
    id: 'treasures_utils',
    label: 'Kho báu & Tiện ích',
    shortLabel: 'Kho báu',
    description: 'Rương kho báu bảo hiểm Pity, vật phẩm hỗ trợ và nhập Giftcode.',
    defaultSubTab: 'mystery',
    subTabs: ['mystery', 'utilities', 'giftcode'],
  },
];

export const SUB_TAB_TO_MEGA: Record<ShopSubTabId, MegaGroupId> = {
  avatars: 'profile_identity',
  avatar_frames: 'profile_identity',
  banners: 'profile_identity',
  titles: 'profile_identity',
  badges: 'profile_identity',
  pets: 'profile_identity',
  ui_effects: 'effects_fx',
  animated_themes: 'effects_fx',
  cursor_trails: 'effects_fx',
  click_effects: 'effects_fx',
  task_effects: 'effects_fx',
  themes: 'spaces_bg',
  backgrounds: 'spaces_bg',
  bgm_packs: 'audio_focus',
  sound_packs: 'audio_focus',
  audio_studio: 'audio_focus',
  chat_bubbles: 'social_chat',
  stickers: 'social_chat',
  mystery: 'treasures_utils',
  utilities: 'treasures_utils',
  giftcode: 'treasures_utils',
};

export const STYLE_TAG_LABELS: Record<StyleTagId, string> = {
  galaxy: 'Thiên hà',
  classic: 'Cổ điển',
  cyberpunk: 'Tương lai Neon',
  nature: 'Thiên nhiên',
  minimal: 'Tối giản',
  anime: 'Nghệ thuật',
  ocean: 'Đại dương',
  fire: 'Lửa & Năng lượng',
  crystal: 'Pha lê',
  retro: 'Hoài cổ',
};

export const STYLE_TAG_LIST: StyleTagId[] = [
  'galaxy',
  'classic',
  'cyberpunk',
  'nature',
  'minimal',
  'anime',
  'ocean',
  'fire',
  'crystal',
  'retro',
];

/** 100% plain Vietnamese visual experience labels — ZERO technical jargon. */
export const ENGINE_LABELS: Record<RenderEngineId, string> = {
  svg: 'Đồ họa sắc nét',
  canvas2d: 'Hiệu ứng động',
  webgl2: 'Ánh sáng đa tầng',
  glb3d: 'Hiệu ứng chiều sâu',
  webaudio: 'Âm thanh mượt',
  audio_stream: 'Nhạc nền tập trung',
};

function inferStyleTagFallback(raw: string): StyleTagId {
  const s = (raw || '').toLowerCase();
  if (s.includes('thiên hà') || s.includes('vũ trụ') || s.includes('galaxy') || s.includes('nebula') || s.includes('tinh vân') || s.includes('cực quang') || s.includes('aurora')) return 'galaxy';
  if (s.includes('cyber') || s.includes('neon') || s.includes('synth') || s.includes('holo')) return 'cyberpunk';
  if (s.includes('biển') || s.includes('ocean') || s.includes('đại dương') || s.includes('sóng')) return 'ocean';
  if (s.includes('lửa') || s.includes('phượng') || s.includes('phoenix') || s.includes('nhật thực') || s.includes('eclipse') || s.includes('fire')) return 'fire';
  if (s.includes('pha lê') || s.includes('kim cương') || s.includes('crystal') || s.includes('prism') || s.includes('băng')) return 'crystal';
  if (s.includes('sakura') || s.includes('rừng') || s.includes('hoa') || s.includes('cát tiên') || s.includes('thiên nhiên')) return 'nature';
  if (s.includes('retro') || s.includes('arcade') || s.includes('8-bit') || s.includes('pixel')) return 'retro';
  if (s.includes('zen') || s.includes('tối giản') || s.includes('minimal')) return 'minimal';
  if (s.includes('cổ điển') || s.includes('giấy') || s.includes('hoàng gia') || s.includes('classic')) return 'classic';
  return 'galaxy';
}

export function inferStyleTagFromText(raw: string): StyleTagId {
  if (isWasmMainReady()) {
    try {
      return (JSON.parse(getWasmSync().shop_taxonomy_op_json('infer_style', raw || '')) as { value: StyleTagId }).value;
    } catch {
      // fall through
    }
  }
  return inferStyleTagFallback(raw);
}

export function inferEngineForCategory(category: string): RenderEngineId {
  if (isWasmMainReady()) {
    try {
      return (JSON.parse(getWasmSync().shop_taxonomy_op_json('infer_engine', category || '')) as { value: RenderEngineId }).value;
    } catch {
      // fall through
    }
  }
  const c = (category || '').toLowerCase();
  if (c === 'bgm_packs') return 'audio_stream';
  if (c === 'sound_packs') return 'webaudio';
  if (c === 'animated_themes' || c === 'backgrounds') return 'canvas2d';
  return 'svg';
}

export function normalizeRarityId(raw: string | undefined | null): Rarity {
  const r = (raw || '').trim().toLowerCase();
  if (r === 'limited' || r === 'limited_event' || r === 'huu_han') return 'limited';
  if (r === 'supreme' || r === 'sss' || r === 'chi_ton') return 'supreme';
  if (r === 'mythic' || r === 'ss') return 'mythic';
  if (r === 'legendary' || r === 's') return 'legendary';
  if (r === 'epic' || r === 'sr') return 'epic';
  if (r === 'rare' || r === 'r') return 'rare';
  if (r === 'common' || r === 'c') return 'common';
  if (isWasmMainReady()) {
    try {
      return (JSON.parse(getWasmSync().shop_taxonomy_op_json('normalize_rarity', raw || '')) as { value: Rarity }).value;
    } catch {
      // fall through
    }
  }
  return 'common';
}

export type Phase2ExpansionItem = {
  id: string;
  name: string;
  description: string;
  category: ShopCategoryId | V3ExtensionCategoryId | 'themes' | string;
  mega_group: MegaGroupId;
  rarity: Rarity;
  price: number;
  price_mld?: number;
  style: StyleTagId;
  styles?: StyleTagId[];
  engine: RenderEngineId;
  colors: [string, string, string];
  icon?: string;
  model_glb?: string;
  wave?: OscillatorType;
  base_freq?: number;
  vfx_preset?: string;
  underlying_category?: string;
  stock_total?: number;
  stock_remaining?: number;
  sale_ends_at?: string | null;
};

export function resolveMegaGroupForCategory(category: string): MegaGroupId {
  if (isWasmMainReady()) {
    try {
      return (JSON.parse(getWasmSync().shop_taxonomy_op_json('resolve_mega', category || '')) as { value: MegaGroupId }).value;
    } catch {
      // fall through
    }
  }
  if (category in SUB_TAB_TO_MEGA) {
    return SUB_TAB_TO_MEGA[category as ShopSubTabId];
  }
  return 'spaces_bg';
}

export function getMegaGroupLabel(id: MegaGroupId): string {
  return SHOP_MEGA_GROUPS.find((g) => g.id === id)?.label ?? id;
}
