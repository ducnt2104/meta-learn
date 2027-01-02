// =========================================================================
// MetaLearn AI v9.0 — Thematic Collection Set Resonance Engine
// Equipping >= 3 items from the same thematic collection activates a proud
// harmonious aura & badge across Profile, Sidebar, and Live Try-On Studio.
// =========================================================================

import type { SetResonanceResult, SetResonanceThemeSpec } from '@/types/v9';

export const COLLECTION_RESONANCE_SETS: readonly SetResonanceThemeSpec[] = [
  {
    id: 'set_thien_ha_nguyen_ban',
    name: 'Bộ Thiên Hà Nguyên Bản',
    tagline: 'Cộng hưởng tinh tú & dải ngân hà đa tầng',
    accentColor: '#6366F1',
    glowColor: 'rgba(99, 102, 241, 0.55)',
    badgeGradient: ['#4F46E5', '#22D3EE'],
    keywords: ['thien_ha', 'ngan_ha', 'vu_tru', 'tinh_tu', 'tinh_van', 'thien_van', 'galaxy', 'cosmic'],
    itemIds: [
      'avatar_thuong_ton_vu_tru',
      'avatar_hoc_gia_thien_van',
      'v8_frame_thien_ha_nguyen_ban',
      'v9_frame_vuong_mien_thien_ha',
      'v8_banner_thien_ha_nguyen_ban',
      'v8_title_nha_thien_van',
      'v8_badge_tinh_cau_ngan_ha',
      'v8_bubble_tinh_van_sau',
      'theme:v6_ngan_ha_vo_cuc',
      'bg_vu_tru_sieu_viet_sss',
      'bg_thien_ha_xoay_vo_tan',
      'pet_linh_thu_thien_ha',
      'pet_ca_voi_tinh_van',
    ],
  },
  {
    id: 'set_hac_long_chi_ton',
    name: 'Bộ Hắc Long Chí Tôn',
    tagline: 'Khí chất đá hắc diện & vàng hoàng kim quyền uy',
    accentColor: '#D4AF37',
    glowColor: 'rgba(212, 175, 55, 0.55)',
    badgeGradient: ['#B45309', '#FACC15'],
    keywords: ['hac_long', 'nhat_thuc', 'chi_ton', 'obsidian', 'song_long', 'huyen_thoai'],
    itemIds: [
      'avatar_hac_long_chi_ton_sss',
      'v8_frame_nhat_thuc_vang_den',
      'v9_frame_song_long_chau_nhat',
      'v8_banner_nhat_thuc_hoang_kim',
      'v9_banner_lanh_dia_hac_long',
      'v8_title_huyen_thoai_metalearn',
      'v8_bubble_nhat_thuc_chi_ton',
      'theme:v6_hac_long_chi_ton',
      'bg_hac_long_chi_ton',
      'bg_nhat_thuc_hoang_kim',
      'pet_hac_long_chi_ton',
    ],
  },
  {
    id: 'set_cuc_quang_bac_cuc',
    name: 'Bộ Cực Quang Phương Bắc',
    tagline: 'Ánh sáng phương Bắc êm dịu và pha lê băng tinh khiết',
    accentColor: '#14B8A6',
    glowColor: 'rgba(20, 184, 166, 0.52)',
    badgeGradient: ['#0D9488', '#38BDF8'],
    keywords: ['cuc_quang', 'bac_cuc', 'pha_le', 'bang', 'aurora', 'tuyet'],
    itemIds: [
      'avatar_su_gia_cuc_quang',
      'avatar_cao_tuyet_bac_cuc',
      'v8_frame_quang_cuc_quang_tinh',
      'v9_frame_canh_pha_le_bang',
      'v8_banner_cuc_quang_bac_cuc',
      'v8_title_cuc_quang_phuong_bac',
      'v8_bubble_cuc_quang_ngoc',
      'theme:v6_cuc_quang_bac_cuc',
      'bg_cuc_quang_bac_au',
      'pet_cao_bac_cuc',
      'pet_rua_pha_le',
    ],
  },
  {
    id: 'set_cyberpunk_2099',
    name: 'Bộ Cyberpunk 2099',
    tagline: 'Năng lượng neon điện quang & giao diện chiến thuật tương lai',
    accentColor: '#EC4899',
    glowColor: 'rgba(236, 72, 153, 0.52)',
    badgeGradient: ['#DB2777', '#06B6D4'],
    keywords: ['cyber', 'neon', 'luong_tu', 'mach_dien', 'hud', 'synth', 'robot'],
    itemIds: [
      'avatar_cyber_samurai',
      'avatar_cyber_hacker_lam',
      'avatar_ky_su_luong_tu_ss',
      'v8_frame_khung_mach_dien_tinh_gon',
      'v9_frame_da_giac_hud',
      'v9_frame_lang_kinh_luong_tu',
      'v9_banner_song_nang_luong_neon',
      'v8_title_kien_truc_su_luong_tu',
      'v8_bubble_mach_dien_so',
      'theme:v6_cyberpunk_2099',
      'theme:cyberpunk',
      'bg_chan_troi_quang_hoc',
      'pet_robot_mini',
    ],
  },
  {
    id: 'set_phuong_hoang_tri_thuc',
    name: 'Bộ Phượng Hoàng Tri Thức',
    tagline: 'Ý chí bứt phá & ngọn lửa tái sinh rực rỡ',
    accentColor: '#F97316',
    glowColor: 'rgba(249, 115, 22, 0.54)',
    badgeGradient: ['#DC2626', '#F59E0B'],
    keywords: ['phuong_hoang', 'lua', 'ho_phach', 'thai_duong', 'phoenix', 'hoang_hon'],
    itemIds: [
      'avatar_than_thoai_phuong_hoang',
      'v9_frame_ngon_lua_phuong_hoang',
      'v8_frame_tinh_van_ho_phach',
      'v9_banner_phuong_hoang_tai_sinh',
      'v8_title_phuong_hoang_tri_thuc',
      'v8_badge_canh_phuong_hoang',
      'bg_hoang_hon_phuong_hoang',
      'bg_tinh_van_ho_phach',
      'pet_phuong_hoang_lua',
    ],
  },
  {
    id: 'set_hoc_gia_hoang_gia',
    name: 'Bộ Học Giả Hoàng Gia',
    tagline: 'Đẳng cấp thư viện cổ điển & vinh danh thủ khoa',
    accentColor: '#EAB308',
    glowColor: 'rgba(234, 179, 8, 0.5)',
    badgeGradient: ['#92400E', '#FACC15'],
    keywords: ['hoang_gia', 'thu_vien', 'thu_khoa', 'nguyet_que', 'sach', 'vuong_mien', 'royal'],
    itemIds: [
      'avatar_hoc_gia_hoang_gia',
      'v8_frame_khien_kim_loai_hoang_gia',
      'v8_frame_nguyet_que_hoc_thuat_vang',
      'v8_banner_thu_vien_co_dien',
      'v8_banner_tram_thien_van',
      'v8_title_thu_khoa_tien_phong',
      'v8_title_vuong_mien_kim_cuong',
      'v8_badge_nguyet_que_vang',
      'v8_badge_vuong_quyen_tri_thuc',
      'v8_bubble_hoang_gia_vang',
      'theme:v6_thu_vien_hoang_gia',
      'bg_thu_vien_anh_nen',
      'pet_su_tu_hoang_kim',
    ],
  },
];

export interface ResonanceEquippedInput {
  avatar?: string | null;
  avatar_frame?: string | null;
  banner?: string | null;
  title?: string | null;
  badge?: string | null;
  chat_bubble?: string | null;
  theme?: string | null;
  background?: string | null;
  pet_id?: string | null;
}

const SLOT_LABELS_VI: Record<keyof ResonanceEquippedInput, string> = {
  avatar: 'Ảnh đại diện',
  avatar_frame: 'Khung đại diện',
  banner: 'Ảnh bìa',
  title: 'Danh hiệu',
  badge: 'Huy hiệu',
  chat_bubble: 'Khung chat',
  theme: 'Chủ đề',
  background: 'Hình nền động',
  pet_id: 'Thú cưng',
};

export function evaluateSetResonance(equipped: ResonanceEquippedInput | null | undefined): SetResonanceResult {
  if (!equipped) {
    return { active: false, set: null, matchedCount: 0, requiredCount: 3, totalSetSlots: 6, matchedSlots: [] };
  }

  const slotEntries = (Object.keys(SLOT_LABELS_VI) as Array<keyof ResonanceEquippedInput>)
    .map((slot) => ({ slot, raw: (equipped[slot] || '').trim().toLowerCase() }))
    .filter((e) => e.raw.length > 0 && e.raw !== 'none' && e.raw !== 'frame_none' && e.raw !== 'bg_none');

  let bestSet: SetResonanceThemeSpec | null = null;
  let bestSlots: string[] = [];

  for (const spec of COLLECTION_RESONANCE_SETS) {
    const idSet = new Set(spec.itemIds.map((x) => x.toLowerCase()));
    const matched: string[] = [];
    for (const entry of slotEntries) {
      const bare = entry.raw.replace(/^theme:/, '');
      const isDirect = idSet.has(entry.raw) || idSet.has(`theme:${bare}`) || idSet.has(bare);
      const isKeyword = !isDirect && spec.keywords.some((kw) => entry.raw.includes(kw));
      if (isDirect || isKeyword) {
        matched.push(SLOT_LABELS_VI[entry.slot]);
      }
    }
    if (matched.length > bestSlots.length) {
      bestSet = spec;
      bestSlots = matched;
    }
  }

  return {
    active: bestSlots.length >= 3 && bestSet !== null,
    set: bestSlots.length >= 3 ? bestSet : null,
    matchedCount: bestSlots.length,
    requiredCount: 3,
    totalSetSlots: 6,
    matchedSlots: bestSlots,
  };
}
