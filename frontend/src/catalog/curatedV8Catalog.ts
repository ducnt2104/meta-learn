import type { Rarity } from './types';

// =========================================================================
// MetaLearn AI v8.0 — Curated High-Craft Shop Catalog & Legacy Migration Map
// Zero AI-slop clones · Every single item has a bespoke silhouette, finish,
// and unmistakable visual progression from Tier 1 to Tier 7.
// =========================================================================

export type CuratedFrameGeometry =
  | 'brushed_silver_ring'
  | 'ice_crystal_hex'
  | 'royal_metal_shield'
  | 'orbital_astrolabe'
  | 'golden_laurel_wreath'
  | 'arctic_frosted_glass'
  | 'obsidian_octagon'
  | 'turquoise_butterfly_wings'
  | 'amber_nebula_swirl'
  | 'black_gold_eclipse'
  | 'white_jade_lotus'
  | 'precision_circuit_pcb'
  | 'starlight_crown'
  | 'lapis_ocean_waves'
  | 'quartz_prism_facets'
  | 'classic_bookplate'
  | 'still_aurora_halo'
  | 'comet_arc_trail'
  | 'mechanical_clockwork'
  | 'primordial_galaxy';

export type CuratedFrameMotion =
  | 'sheen'
  | 'crystal_glint'
  | 'crest_shimmer'
  | 'astrolabe_orbit'
  | 'laurel_breathe'
  | 'frost_mist'
  | 'bevel_pulse'
  | 'wing_flutter'
  | 'nebula_drift'
  | 'eclipse_flare'
  | 'lotus_glow'
  | 'circuit_trace'
  | 'crown_sparkle'
  | 'wave_tide'
  | 'prism_refract'
  | 'filigree_sheen'
  | 'aurora_glide'
  | 'comet_sweep'
  | 'clockwork_tick'
  | 'galaxy_spiral';

export interface CuratedAvatarFrameSpec {
  id: string;
  name: string;
  description: string;
  category: 'avatar_frames';
  rarity: Rarity;
  price: number;
  priceMld?: number;
  geometry: CuratedFrameGeometry;
  material: string;
  motion: CuratedFrameMotion;
  colors: [string, string, string];
  accent: string;
}

export type CuratedTitlePillStyle =
  | 'editorial_slate'
  | 'parchment_ink'
  | 'warm_amber_plate'
  | 'cobalt_blueprint'
  | 'jade_zen_pill'
  | 'crimson_steel'
  | 'indigo_starlight'
  | 'brushed_silver'
  | 'aurora_ribbon'
  | 'gilded_gold'
  | 'solar_ember'
  | 'quantum_prism'
  | 'diamond_foil'
  | 'sovereign_eclipse';

export interface CuratedTitleSpec {
  id: string;
  name: string;
  description: string;
  category: 'titles';
  rarity: Rarity;
  price: number;
  priceMld?: number;
  pillStyle: CuratedTitlePillStyle;
  glyph: string;
  colors: [string, string, string];
  textColor: string;
  glowColor: string;
}

export type CuratedBadgeEmblemId =
  | 'compass_rose'
  | 'botanical_sprout'
  | 'academic_quill'
  | 'logic_gears'
  | 'sage_owl'
  | 'atomic_orbit'
  | 'jade_lotus'
  | 'emerald_shield'
  | 'optical_prism'
  | 'golden_laurel'
  | 'ringed_planet'
  | 'phoenix_wings'
  | 'astral_hourglass'
  | 'sovereign_crown';

export interface CuratedBadgeSpec {
  id: string;
  name: string;
  description: string;
  category: 'badges';
  rarity: Rarity;
  price: number;
  priceMld?: number;
  emblemId: CuratedBadgeEmblemId;
  colors: [string, string, string];
  accent: string;
}

export type CuratedChatSurfaceStyle =
  | 'clean_slate'
  | 'ruled_paper'
  | 'mint_botanical'
  | 'arctic_glass'
  | 'circuit_hud'
  | 'sakura_silk'
  | 'aurora_ribbon'
  | 'royal_gilded'
  | 'cosmic_starfield'
  | 'eclipse_foil';

export interface CuratedChatBubbleSpec {
  id: string;
  name: string;
  description: string;
  category: 'chat_bubbles';
  rarity: Rarity;
  price: number;
  priceMld?: number;
  surfaceStyle: CuratedChatSurfaceStyle;
  bgGradient: [string, string];
  borderColor: string;
  textColor: string;
  accentColor: string;
  glowColor?: string;
}

export type CuratedBannerSceneId =
  | 'academic_dawn'
  | 'blueprint_draft'
  | 'lapis_waves'
  | 'candlelit_library'
  | 'misty_pine_ridge'
  | 'kyoto_sakura'
  | 'polar_aurora'
  | 'gilded_observatory'
  | 'solar_eclipse_horizon'
  | 'primordial_galaxy_vista';

export interface CuratedBannerSpec {
  id: string;
  name: string;
  description: string;
  category: 'banners';
  rarity: Rarity;
  price: number;
  priceMld?: number;
  sceneId: CuratedBannerSceneId;
  colors: [string, string, string];
  accent: string;
  textColor: string;
}

// =========================================================================
// 1. 20 GENUINELY DISTINCT AVATAR FRAMES (20 Unique SVG Geometries)
// =========================================================================

export const CURATED_V8_AVATAR_FRAMES: readonly CuratedAvatarFrameSpec[] = [
  {
    id: 'v8_frame_vong_bac_toi_gian',
    name: 'Vòng Bạc Tối Giản',
    description: 'Vòng hợp kim bạc chải xước tinh tế với 4 điểm chuẩn kiến trúc sắc nét.',
    category: 'avatar_frames',
    rarity: 'common',
    price: 0,
    geometry: 'brushed_silver_ring',
    material: 'Bạc chải xước',
    motion: 'sheen',
    colors: ['#475569', '#CBD5E1', '#F8FAFC'],
    accent: '#E2E8F0',
  },
  {
    id: 'v8_frame_khung_kinh_mo_bac_cuc',
    name: 'Khung Kính Mờ Bắc Cực',
    description: 'Lớp viền kính băng trong mờ với ánh khúc xạ lạnh dịu mắt.',
    category: 'avatar_frames',
    rarity: 'common',
    price: 0,
    geometry: 'arctic_frosted_glass',
    material: 'Kính băng mờ',
    motion: 'frost_mist',
    colors: ['#0C4A6E', '#7DD3FC', '#E0F2FE'],
    accent: '#BAE6FD',
  },
  {
    id: 'v8_frame_luc_giac_pha_le_bang',
    name: 'Lục Giác Pha Lê Băng',
    description: 'Khung lục giác cắt giác pha lê sắc sảo với tinh thể băng ở 6 đỉnh.',
    category: 'avatar_frames',
    rarity: 'common',
    price: 120,
    geometry: 'ice_crystal_hex',
    material: 'Pha lê băng',
    motion: 'crystal_glint',
    colors: ['#0369A1', '#38BDF8', '#E0F2FE'],
    accent: '#7DD3FC',
  },
  {
    id: 'v8_frame_khung_sach_co_dien',
    name: 'Khung Sách Cổ Điển',
    description: 'Viền hoa văn gáy sách đồng cổ cùng 4 góc chạm khắc thư viện học thuật.',
    category: 'avatar_frames',
    rarity: 'common',
    price: 160,
    geometry: 'classic_bookplate',
    material: 'Đồng thư viện',
    motion: 'filigree_sheen',
    colors: ['#78350F', '#D97706', '#FEF3C7'],
    accent: '#FDE68A',
  },
  {
    id: 'v8_frame_khien_kim_loai_hoang_gia',
    name: 'Khiên Kim Loại Hoàng Gia',
    description: 'Khung huy hiệu vát cạnh kim loại hoàng kim cùng đinh tán danh dự.',
    category: 'avatar_frames',
    rarity: 'rare',
    price: 360,
    geometry: 'royal_metal_shield',
    material: 'Kim loại hoàng kim',
    motion: 'crest_shimmer',
    colors: ['#1E3A8A', '#F59E0B', '#FEF08A'],
    accent: '#FBBF24',
  },
  {
    id: 'v8_frame_song_bien_luu_ly',
    name: 'Sóng Biển Lưu Ly',
    description: 'Làn sóng lưu ly uốn lượn mềm mại điểm xuyết bọt sóng ngọc trai.',
    category: 'avatar_frames',
    rarity: 'rare',
    price: 390,
    geometry: 'lapis_ocean_waves',
    material: 'Men lưu ly',
    motion: 'wave_tide',
    colors: ['#0F172A', '#0284C7', '#5EEAD4'],
    accent: '#38BDF8',
  },
  {
    id: 'v8_frame_bat_giac_obsidian',
    name: 'Bát Giác Obsidian',
    description: 'Hình khối bát giác đá hắc diện sắc cạnh với đường chỉ ánh tím khảm tinh gọn.',
    category: 'avatar_frames',
    rarity: 'rare',
    price: 420,
    geometry: 'obsidian_octagon',
    material: 'Đá hắc diện',
    motion: 'bevel_pulse',
    colors: ['#0F172A', '#4F46E5', '#C084FC'],
    accent: '#A78BFA',
  },
  {
    id: 'v8_frame_khung_mach_dien_tinh_gon',
    name: 'Khung Mạch Điện Tinh Gọn',
    description: 'Đường dẫn vi mạch mạ vàng và nút tín hiệu công nghệ cân xứng 45 độ.',
    category: 'avatar_frames',
    rarity: 'rare',
    price: 450,
    geometry: 'precision_circuit_pcb',
    material: 'Mạch vàng công nghệ',
    motion: 'circuit_trace',
    colors: ['#064E3B', '#10B981', '#FDE047'],
    accent: '#34D399',
  },
  {
    id: 'v8_frame_dai_sen_bach_ngoc',
    name: 'Đài Sen Bạch Ngọc',
    description: 'Cánh sen bạch ngọc chạm khắc thanh tao nâng đỡ vòng tròn chân dung.',
    category: 'avatar_frames',
    rarity: 'rare',
    price: 480,
    geometry: 'white_jade_lotus',
    material: 'Bạch ngọc sứ',
    motion: 'lotus_glow',
    colors: ['#115E59', '#99F6E4', '#FFF1F2'],
    accent: '#F9A8D4',
  },
  {
    id: 'v8_frame_vong_thien_van_quy_dao',
    name: 'Vòng Thiên Văn Quỹ Đạo',
    description: 'Hỗn thiên nghi bằng đồng và tinh cầu chuyển động theo quỹ đạo nghiêng.',
    category: 'avatar_frames',
    rarity: 'epic',
    price: 780,
    geometry: 'orbital_astrolabe',
    material: 'Đồng thiên văn',
    motion: 'astrolabe_orbit',
    colors: ['#1E1B4B', '#F59E0B', '#38BDF8'],
    accent: '#FDE047',
  },
  {
    id: 'v8_frame_nguyet_que_hoc_thuat_vang',
    name: 'Nguyệt Quế Học Thuật Vàng',
    description: 'Đôi nhành nguyệt quế lá vàng rèn thủ công biểu trưng cho vinh danh thủ khoa.',
    category: 'avatar_frames',
    rarity: 'epic',
    price: 860,
    geometry: 'golden_laurel_wreath',
    material: 'Vàng lá thủ công',
    motion: 'laurel_breathe',
    colors: ['#78350F', '#EAB308', '#FEF9C3'],
    accent: '#FACC15',
  },
  {
    id: 'v8_frame_lang_kinh_thach_anh',
    name: 'Lăng Kính Thạch Anh',
    description: 'Mặt cắt thạch anh đa diện phản chiếu ánh sáng tán sắc tinh khiết.',
    category: 'avatar_frames',
    rarity: 'epic',
    price: 890,
    geometry: 'quartz_prism_facets',
    material: 'Thạch anh tán sắc',
    motion: 'prism_refract',
    colors: ['#312E81', '#A855F7', '#67E8F9'],
    accent: '#E879F9',
  },
  {
    id: 'v8_frame_canh_buom_ngoc_lam',
    name: 'Cánh Bướm Ngọc Lam',
    description: 'Đôi cánh bướm kính màu ngọc lam đối xứng khẽ rung nhẹ đầy nghệ thuật.',
    category: 'avatar_frames',
    rarity: 'epic',
    price: 920,
    geometry: 'turquoise_butterfly_wings',
    material: 'Kính màu ngọc lam',
    motion: 'wing_flutter',
    colors: ['#0F766E', '#06B6D4', '#A5F3FC'],
    accent: '#2DD4BF',
  },
  {
    id: 'v8_frame_quang_cuc_quang_tinh',
    name: 'Quầng Cực Quang Tĩnh',
    description: 'Dải lụa cực quang phương Bắc chuyển sắc êm dịu giữa xanh lục và tím lam.',
    category: 'avatar_frames',
    rarity: 'epic',
    price: 960,
    geometry: 'still_aurora_halo',
    material: 'Quang phổ cực quang',
    motion: 'aurora_glide',
    colors: ['#064E3B', '#10B981', '#818CF8'],
    accent: '#34D399',
  },
  {
    id: 'v8_frame_tinh_van_ho_phach',
    name: 'Tinh Vân Hổ Phách',
    description: 'Dòng bụi sao hổ phách ấm áp xoay nhẹ cùng cặp sao đôi rực sáng.',
    category: 'avatar_frames',
    rarity: 'legendary',
    price: 1480,
    geometry: 'amber_nebula_swirl',
    material: 'Hổ phách tinh vân',
    motion: 'nebula_drift',
    colors: ['#451A03', '#F97316', '#FDE68A'],
    accent: '#FBBF24',
  },
  {
    id: 'v8_frame_khung_sao_choi',
    name: 'Khung Sao Chổi',
    description: 'Ngôi sao chổi dẫn đầu vệt bụi tinh tú lướt gọn quanh quỹ đạo tròn.',
    category: 'avatar_frames',
    rarity: 'legendary',
    price: 1550,
    geometry: 'comet_arc_trail',
    material: 'Tinh thể sao chổi',
    motion: 'comet_sweep',
    colors: ['#1E3A8A', '#38BDF8', '#FEF08A'],
    accent: '#7DD3FC',
  },
  {
    id: 'v8_frame_vuong_mien_tinh_tu',
    name: 'Vương Miện Tinh Tú',
    description: 'Vương miện năm đỉnh đính sao tinh xảo tỏa ánh sáng bạch kim thanh lịch.',
    category: 'avatar_frames',
    rarity: 'legendary',
    price: 1650,
    geometry: 'starlight_crown',
    material: 'Bạch kim & vàng sao',
    motion: 'crown_sparkle',
    colors: ['#1E1B4B', '#F59E0B', '#F8FAFC'],
    accent: '#FDE047',
  },
  {
    id: 'v8_frame_vong_dong_ho_co_khi',
    name: 'Vòng Đồng Hồ Cơ Khí',
    description: 'Mặt số đồng hồ cơ khí với 12 vạch chia giờ và bánh răng đồng chuyển động mượt.',
    category: 'avatar_frames',
    rarity: 'legendary',
    price: 1720,
    geometry: 'mechanical_clockwork',
    material: 'Đồng cơ khí Thụy Sĩ',
    motion: 'clockwork_tick',
    colors: ['#27272A', '#D97706', '#FDE68A'],
    accent: '#F59E0B',
  },
  {
    id: 'v8_frame_nhat_thuc_vang_den',
    name: 'Nhật Thực Vàng Đen',
    description: 'Vầng nhật thực hắc diện sắc nét bừng sáng điểm nhẫn kim cương hoàng kim.',
    category: 'avatar_frames',
    rarity: 'mythic',
    price: 2400,
    priceMld: 12,
    geometry: 'black_gold_eclipse',
    material: 'Hắc diện & vàng nhật thực',
    motion: 'eclipse_flare',
    colors: ['#09090B', '#F59E0B', '#FEF9C3'],
    accent: '#FACC15',
  },
  {
    id: 'v8_frame_thien_ha_nguyen_ban',
    name: 'Thiên Hà Nguyên Bản',
    description: 'Hai nhánh xoắn ốc thiên hà đồng tâm cùng quỹ đạo tinh tú nguyên bản đẳng cấp.',
    category: 'avatar_frames',
    rarity: 'supreme',
    price: 2800,
    priceMld: 18,
    geometry: 'primordial_galaxy',
    material: 'Tinh thể thiên hà',
    motion: 'galaxy_spiral',
    colors: ['#090D1F', '#6366F1', '#38BDF8'],
    accent: '#FACC15',
  },
];

// =========================================================================
// 2. 14 GENUINELY DISTINCT TITLES (Refined Typographic/Metallic Pills)
// =========================================================================

export const CURATED_V8_TITLES: readonly CuratedTitleSpec[] = [
  {
    id: 'v8_title_hoc_gia_tre',
    name: 'Học Giả Trẻ',
    description: 'Danh hiệu khởi đầu tinh gọn cho mọi thành viên bắt đầu hành trình học tập.',
    category: 'titles',
    rarity: 'common',
    price: 0,
    pillStyle: 'editorial_slate',
    glyph: '✦',
    colors: ['#334155', '#64748B', '#CBD5E1'],
    textColor: '#F8FAFC',
    glowColor: 'rgba(100, 116, 139, 0.35)',
  },
  {
    id: 'v8_title_nguoi_ham_hoc',
    name: 'Người Ham Học',
    description: 'Sắc giấy ngà cổ điển tôn vinh thói quen đọc và ghi chép bền bỉ mỗi ngày.',
    category: 'titles',
    rarity: 'common',
    price: 0,
    pillStyle: 'parchment_ink',
    glyph: '❖',
    colors: ['#78350F', '#B45309', '#FDE68A'],
    textColor: '#FEF3C7',
    glowColor: 'rgba(217, 119, 6, 0.35)',
  },
  {
    id: 'v8_title_ngon_den_dem',
    name: 'Ngọn Đèn Thư Viện',
    description: 'Ánh hổ phách ấm áp dành cho những giờ tự học tập trung sâu buổi tối.',
    category: 'titles',
    rarity: 'common',
    price: 120,
    pillStyle: 'warm_amber_plate',
    glyph: '◈',
    colors: ['#92400E', '#F59E0B', '#FEF08A'],
    textColor: '#FEF9C3',
    glowColor: 'rgba(245, 158, 11, 0.4)',
  },
  {
    id: 'v8_title_ky_su_tu_duy',
    name: 'Kiến Trúc Sư Tư Duy',
    description: 'Phong cách bản vẽ xanh cobalt sắc sảo cho người yêu toán học và logic.',
    category: 'titles',
    rarity: 'rare',
    price: 340,
    pillStyle: 'cobalt_blueprint',
    glyph: '⬡',
    colors: ['#1E3A8A', '#2563EB', '#7DD3FC'],
    textColor: '#E0F2FE',
    glowColor: 'rgba(37, 99, 235, 0.45)',
  },
  {
    id: 'v8_title_bac_thay_tap_trung',
    name: 'Bậc Thầy Tập Trung',
    description: 'Tông ngọc bích tĩnh lặng ghi dấu kỷ luật phiên học không xao nhãng.',
    category: 'titles',
    rarity: 'rare',
    price: 380,
    pillStyle: 'jade_zen_pill',
    glyph: '✧',
    colors: ['#064E3B', '#10B981', '#A7F3D0'],
    textColor: '#ECFDF5',
    glowColor: 'rgba(16, 185, 129, 0.45)',
  },
  {
    id: 'v8_title_chien_binh_on_thi',
    name: 'Chiến Binh Phòng Thi',
    description: 'Sắc thép đỏ trầm vững vàng của thí sinh chinh phục hàng chục đề thi chuẩn.',
    category: 'titles',
    rarity: 'rare',
    price: 420,
    pillStyle: 'crimson_steel',
    glyph: '⚔',
    colors: ['#7F1D1D', '#DC2626', '#FCA5A5'],
    textColor: '#FEF2F2',
    glowColor: 'rgba(220, 38, 38, 0.45)',
  },
  {
    id: 'v8_title_nha_thien_van',
    name: 'Nhà Thiên Văn Trẻ',
    description: 'Ánh sao đêm chàm sâu lấp lánh bên tên người dùng tại lớp học và hồ sơ.',
    category: 'titles',
    rarity: 'epic',
    price: 760,
    pillStyle: 'indigo_starlight',
    glyph: '⋆',
    colors: ['#1E1B4B', '#6366F1', '#38BDF8'],
    textColor: '#E0E7FF',
    glowColor: 'rgba(99, 102, 241, 0.5)',
  },
  {
    id: 'v8_title_nguyet_que_bac',
    name: 'Nguyệt Quế Học Thuật',
    description: 'Thẻ kim loại bạc chải xước với vệt ánh sáng trượt mượt đầy uy tín.',
    category: 'titles',
    rarity: 'epic',
    price: 840,
    pillStyle: 'brushed_silver',
    glyph: '❦',
    colors: ['#334155', '#E2E8F0', '#94A3B8'],
    textColor: '#F8FAFC',
    glowColor: 'rgba(203, 213, 225, 0.55)',
  },
  {
    id: 'v8_title_cuc_quang_phuong_bac',
    name: 'Cực Quang Phương Bắc',
    description: 'Dải chuyển sắc ngọc lam — tím oải hương dịu mắt lấy cảm hứng từ cực quang.',
    category: 'titles',
    rarity: 'epic',
    price: 920,
    pillStyle: 'aurora_ribbon',
    glyph: '≈',
    colors: ['#065F46', '#06B6D4', '#A78BFA'],
    textColor: '#ECFEFF',
    glowColor: 'rgba(6, 182, 212, 0.52)',
  },
  {
    id: 'v8_title_thu_khoa_tien_phong',
    name: 'Thủ Khoa Tiên Phong',
    description: 'Ánh vàng hoàng kim sắc nét tôn vinh người dẫn đầu trên bảng xếp hạng.',
    category: 'titles',
    rarity: 'legendary',
    price: 1480,
    pillStyle: 'gilded_gold',
    glyph: '♛',
    colors: ['#78350F', '#F59E0B', '#FEF08A'],
    textColor: '#FEF9C3',
    glowColor: 'rgba(245, 158, 11, 0.6)',
  },
  {
    id: 'v8_title_phuong_hoang_tri_thuc',
    name: 'Phượng Hoàng Tri Thức',
    description: 'Sắc cam hổ phách và vàng rực tỏa khí chất bứt phá bền bỉ sau mỗi kỳ thi.',
    category: 'titles',
    rarity: 'legendary',
    price: 1620,
    pillStyle: 'solar_ember',
    glyph: '✹',
    colors: ['#7C2D12', '#F97316', '#FDE047'],
    textColor: '#FFF7ED',
    glowColor: 'rgba(249, 115, 22, 0.58)',
  },
  {
    id: 'v8_title_kien_truc_su_luong_tu',
    name: 'Bậc Thầy Lượng Tử',
    description: 'Hiệu ứng lăng kính ánh sáng thanh thoát cho học giả yêu khoa học hiện đại.',
    category: 'titles',
    rarity: 'mythic',
    price: 2200,
    priceMld: 8,
    pillStyle: 'quantum_prism',
    glyph: '◇',
    colors: ['#0F172A', '#38BDF8', '#C084FC'],
    textColor: '#F0F9FF',
    glowColor: 'rgba(56, 189, 248, 0.6)',
  },
  {
    id: 'v8_title_vuong_mien_kim_cuong',
    name: 'Vương Miện Kim Cương',
    description: 'Ánh phản xạ kim cương bạch kim tinh khiết dành riêng cho bộ sưu tập đỉnh cao.',
    category: 'titles',
    rarity: 'mythic',
    price: 2450,
    priceMld: 12,
    pillStyle: 'diamond_foil',
    glyph: '◆',
    colors: ['#0F172A', '#E0F2FE', '#FACC15'],
    textColor: '#FFFFFF',
    glowColor: 'rgba(224, 242, 254, 0.65)',
  },
  {
    id: 'v8_title_huyen_thoai_metalearn',
    name: 'Huyền Thoại MetaLearn',
    description: 'Danh xưng tối thượng đen-vàng nhật thực khắc dấu ấn riêng trên toàn hệ thống.',
    category: 'titles',
    rarity: 'supreme',
    price: 2900,
    priceMld: 16,
    pillStyle: 'sovereign_eclipse',
    glyph: '♚',
    colors: ['#09090B', '#F59E0B', '#FEF9C3'],
    textColor: '#FEF08A',
    glowColor: 'rgba(250, 204, 21, 0.7)',
  },
];

// =========================================================================
// 3. 14 GENUINELY DISTINCT BADGES (14 Custom Vector Emblems)
// =========================================================================

export const CURATED_V8_BADGES: readonly CuratedBadgeSpec[] = [
  {
    id: 'v8_badge_khoi_hanh',
    name: 'La Bàn Khởi Hành',
    description: 'Biểu trưng la bàn định hướng mục tiêu học tập rõ ràng ngay từ ngày đầu.',
    category: 'badges',
    rarity: 'common',
    price: 0,
    emblemId: 'compass_rose',
    colors: ['#1E3A8A', '#3B82F6', '#DBEAFE'],
    accent: '#93C5FD',
  },
  {
    id: 'v8_badge_la_mam',
    name: 'Lá Mầm Hiếu Học',
    description: 'Chiếc lá xanh non biểu tượng cho tri thức nảy mầm từng ngày.',
    category: 'badges',
    rarity: 'common',
    price: 0,
    emblemId: 'botanical_sprout',
    colors: ['#064E3B', '#10B981', '#D1FAE5'],
    accent: '#6EE7B7',
  },
  {
    id: 'v8_badge_long_vu',
    name: 'Bút Lông Ghi Chép',
    description: 'Ngòi bút lông cổ điển dành cho học giả chăm chút từng trang sổ tay.',
    category: 'badges',
    rarity: 'common',
    price: 110,
    emblemId: 'academic_quill',
    colors: ['#78350F', '#D97706', '#FEF3C7'],
    accent: '#FDE68A',
  },
  {
    id: 'v8_badge_banh_rang',
    name: 'Bánh Răng Logic',
    description: 'Cặp bánh răng ăn khớp tượng trưng cho tư duy phân tích chuẩn xác.',
    category: 'badges',
    rarity: 'rare',
    price: 320,
    emblemId: 'logic_gears',
    colors: ['#1E293B', '#0EA5E9', '#E0F2FE'],
    accent: '#38BDF8',
  },
  {
    id: 'v8_badge_cu_meo',
    name: 'Cú Mèo Thông Thái',
    description: 'Phù hiệu cú mèo hình học biểu tượng cho sự sáng suốt và bền bỉ.',
    category: 'badges',
    rarity: 'rare',
    price: 360,
    emblemId: 'sage_owl',
    colors: ['#312E81', '#6366F1', '#FDE68A'],
    accent: '#FBBF24',
  },
  {
    id: 'v8_badge_pha_le_nguyen_tu',
    name: 'Quỹ Đạo Nguyên Tử',
    description: 'Ba vòng quỹ đạo electron trong khối lục giác pha lê khoa học.',
    category: 'badges',
    rarity: 'rare',
    price: 400,
    emblemId: 'atomic_orbit',
    colors: ['#0C4A6E', '#06B6D4', '#CFFAFE'],
    accent: '#22D3EE',
  },
  {
    id: 'v8_badge_hoa_sen_ngoc',
    name: 'Liên Hoa Bạch Ngọc',
    description: 'Đóa sen chạm ngọc tĩnh tại giữ tâm trí vững vàng trước mọi kỳ thi.',
    category: 'badges',
    rarity: 'epic',
    price: 740,
    emblemId: 'jade_lotus',
    colors: ['#115E59', '#2DD4BF', '#FFF1F2'],
    accent: '#F9A8D4',
  },
  {
    id: 'v8_badge_khien_luc_bao',
    name: 'Khiên Ngọc Lục Bảo',
    description: 'Chiếc khiên ngọc lục bảo đa giác bảo vệ chuỗi học tập bất bại.',
    category: 'badges',
    rarity: 'epic',
    price: 820,
    emblemId: 'emerald_shield',
    colors: ['#064E3B', '#059669', '#A7F3D0'],
    accent: '#FDE047',
  },
  {
    id: 'v8_badge_lang_kinh_sang_tao',
    name: 'Lăng Kính Sáng Tạo',
    description: 'Lăng kính tam giác tách chùm ánh sáng tri thức thành nhiều góc nhìn sắc bén.',
    category: 'badges',
    rarity: 'epic',
    price: 890,
    emblemId: 'optical_prism',
    colors: ['#3B0764', '#A855F7', '#38BDF8'],
    accent: '#F472B6',
  },
  {
    id: 'v8_badge_nguyet_que_vang',
    name: 'Nguyệt Quế Hoàng Kim',
    description: 'Vòng nguyệt quế vàng ôm lấy ngọn đuốc học thuật rực sáng.',
    category: 'badges',
    rarity: 'legendary',
    price: 1420,
    emblemId: 'golden_laurel',
    colors: ['#713F12', '#EAB308', '#FEF9C3'],
    accent: '#FACC15',
  },
  {
    id: 'v8_badge_tinh_cau_ngan_ha',
    name: 'Tinh Cầu Ngân Hà',
    description: 'Hành tinh có vành đai nghiêng đặt trong tấm khiên lam ngọc sâu thẳm.',
    category: 'badges',
    rarity: 'legendary',
    price: 1580,
    emblemId: 'ringed_planet',
    colors: ['#1E1B4B', '#4F46E5', '#67E8F9'],
    accent: '#FDE047',
  },
  {
    id: 'v8_badge_canh_phuong_hoang',
    name: 'Cánh Phượng Hoàng Kim',
    description: 'Đôi cánh phượng hoàng chạm vàng biểu tượng cho tinh thần vươn lên mạnh mẽ.',
    category: 'badges',
    rarity: 'mythic',
    price: 2150,
    priceMld: 8,
    emblemId: 'phoenix_wings',
    colors: ['#7F1D1D', '#F97316', '#FEF08A'],
    accent: '#FACC15',
  },
  {
    id: 'v8_badge_an_chuong_thoi_gian',
    name: 'Đồng Hồ Thiên Văn',
    description: 'Đồng hồ cát khắc vàng lồng trong ấn chương bát giác tinh xảo.',
    category: 'badges',
    rarity: 'mythic',
    price: 2350,
    priceMld: 10,
    emblemId: 'astral_hourglass',
    colors: ['#18181B', '#D97706', '#38BDF8'],
    accent: '#FDE68A',
  },
  {
    id: 'v8_badge_vuong_quyen_tri_thuc',
    name: 'Vương Quyền Tri Thức',
    description: 'Vương miện kim cương đa tầng dành cho học giả chinh phục đỉnh cao.',
    category: 'badges',
    rarity: 'supreme',
    price: 2800,
    priceMld: 15,
    emblemId: 'sovereign_crown',
    colors: ['#09090B', '#F59E0B', '#E0F2FE'],
    accent: '#FACC15',
  },
];

// =========================================================================
// 4. 10 GENUINELY DISTINCT CHAT FRAMES (Visible Surface Craft in ChatPage)
// =========================================================================

export const CURATED_V8_CHAT_BUBBLES: readonly CuratedChatBubbleSpec[] = [
  {
    id: 'v8_bubble_tinh_gian_lam',
    name: 'Tinh Giản Lam Ngọc',
    description: 'Khung tin nhắn xanh lam tinh gọn, độ tương phản chuẩn và dễ đọc mọi lúc.',
    category: 'chat_bubbles',
    rarity: 'common',
    price: 0,
    surfaceStyle: 'clean_slate',
    bgGradient: ['#1E3A8A', '#2563EB'],
    borderColor: '#60A5FA',
    textColor: '#FFFFFF',
    accentColor: '#93C5FD',
  },
  {
    id: 'v8_bubble_giay_hoc_thuat',
    name: 'Giấy Học Thuật Ấm',
    description: 'Chất giấy ngà kẻ dòng nhẹ với viền mực cổ điển sang trọng.',
    category: 'chat_bubbles',
    rarity: 'common',
    price: 0,
    surfaceStyle: 'ruled_paper',
    bgGradient: ['#FFFBEB', '#FEF3C7'],
    borderColor: '#D97706',
    textColor: '#292524',
    accentColor: '#B45309',
  },
  {
    id: 'v8_bubble_bac_ha_suong',
    name: 'Bạc Hà Sương Mai',
    description: 'Tông xanh ngọc dịu mát điểm nhấn góc lá thanh thoát cho nhóm học.',
    category: 'chat_bubbles',
    rarity: 'common',
    price: 140,
    surfaceStyle: 'mint_botanical',
    bgGradient: ['#065F46', '#0D9488'],
    borderColor: '#5EEAD4',
    textColor: '#F0FDFA',
    accentColor: '#99F6E4',
  },
  {
    id: 'v8_bubble_kinh_bang_bac_cuc',
    name: 'Kính Băng Bắc Cực',
    description: 'Mặt kính mờ ánh băng cùng đường phản sáng tinh khiết phía mép trên.',
    category: 'chat_bubbles',
    rarity: 'rare',
    price: 360,
    surfaceStyle: 'arctic_glass',
    bgGradient: ['#0C4A6E', '#0284C7'],
    borderColor: '#BAE6FD',
    textColor: '#F0F9FF',
    accentColor: '#7DD3FC',
    glowColor: 'rgba(56, 189, 248, 0.35)',
  },
  {
    id: 'v8_bubble_mach_dien_so',
    name: 'Mạch Điện Tinh Gọn',
    description: 'Nền tối hắc diện đi kèm ngoặc góc kỹ thuật ánh lam chính xác.',
    category: 'chat_bubbles',
    rarity: 'rare',
    price: 420,
    surfaceStyle: 'circuit_hud',
    bgGradient: ['#0F172A', '#1E293B'],
    borderColor: '#22D3EE',
    textColor: '#ECFEFF',
    accentColor: '#06B6D4',
    glowColor: 'rgba(34, 211, 238, 0.32)',
  },
  {
    id: 'v8_bubble_hoa_dao_kyoto',
    name: 'Sắc Đào Kyoto',
    description: 'Bề mặt lụa hồng trầm điểm cánh anh đào tinh tế cho phòng trò chuyện.',
    category: 'chat_bubbles',
    rarity: 'epic',
    price: 740,
    surfaceStyle: 'sakura_silk',
    bgGradient: ['#831843', '#BE185D'],
    borderColor: '#FBCFE8',
    textColor: '#FFF1F2',
    accentColor: '#F9A8D4',
    glowColor: 'rgba(244, 114, 182, 0.36)',
  },
  {
    id: 'v8_bubble_cuc_quang_ngoc',
    name: 'Cực Quang Ngọc Bích',
    description: 'Dải cực quang xanh lục và chàm lam trượt nhẹ dọc viền khung tin nhắn.',
    category: 'chat_bubbles',
    rarity: 'epic',
    price: 860,
    surfaceStyle: 'aurora_ribbon',
    bgGradient: ['#064E3B', '#1E3A8A'],
    borderColor: '#34D399',
    textColor: '#ECFDF5',
    accentColor: '#38BDF8',
    glowColor: 'rgba(16, 185, 129, 0.38)',
  },
  {
    id: 'v8_bubble_hoang_gia_vang',
    name: 'Hoàng Gia Ánh Kim',
    description: 'Khung satin nâu trầm viền chỉ vàng kép chạm góc cổ điển đẳng cấp.',
    category: 'chat_bubbles',
    rarity: 'legendary',
    price: 1380,
    surfaceStyle: 'royal_gilded',
    bgGradient: ['#291D0E', '#78350F'],
    borderColor: '#FBBF24',
    textColor: '#FEF9C3',
    accentColor: '#FDE047',
    glowColor: 'rgba(245, 158, 11, 0.42)',
  },
  {
    id: 'v8_bubble_tinh_van_sau',
    name: 'Tinh Vân Ngân Hà',
    description: 'Bầu trời tinh vân sâu thẳm điểm những đốm sao nhỏ sắc nét.',
    category: 'chat_bubbles',
    rarity: 'mythic',
    price: 2050,
    priceMld: 8,
    surfaceStyle: 'cosmic_starfield',
    bgGradient: ['#1E1B4B', '#4C1D95'],
    borderColor: '#A78BFA',
    textColor: '#F5F3FF',
    accentColor: '#38BDF8',
    glowColor: 'rgba(139, 92, 246, 0.45)',
  },
  {
    id: 'v8_bubble_nhat_thuc_chi_ton',
    name: 'Nhật Thực Chí Tôn',
    description: 'Nền obsidian sâu thẳm cùng ánh quét vàng nhật thực sắc sảo.',
    category: 'chat_bubbles',
    rarity: 'supreme',
    price: 2600,
    priceMld: 14,
    surfaceStyle: 'eclipse_foil',
    bgGradient: ['#09090B', '#27272A'],
    borderColor: '#FACC15',
    textColor: '#FEFCE8',
    accentColor: '#F59E0B',
    glowColor: 'rgba(250, 204, 21, 0.5)',
  },
];

// =========================================================================
// 5. 10 GENUINELY DISTINCT PROFILE BANNERS (10 Architectural SVG Scenes)
// =========================================================================

export const CURATED_V8_BANNERS: readonly CuratedBannerSpec[] = [
  {
    id: 'v8_banner_binh_minh_hoc_thuat',
    name: 'Bình Minh Học Thuật',
    description: 'Đường chân trời bình minh ấm áp với các cung mặt trời hình học thanh lịch.',
    category: 'banners',
    rarity: 'common',
    price: 0,
    sceneId: 'academic_dawn',
    colors: ['#1E3A8A', '#2563EB', '#F59E0B'],
    accent: '#FDE68A',
    textColor: '#FFFFFF',
  },
  {
    id: 'v8_banner_giay_luoi_toi_gian',
    name: 'Bản Vẽ Kiến Trúc',
    description: 'Nền giấy thiết kế kẻ lưới mảnh cùng đường compa toán học tối giản.',
    category: 'banners',
    rarity: 'common',
    price: 0,
    sceneId: 'blueprint_draft',
    colors: ['#0F172A', '#1E3A8A', '#38BDF8'],
    accent: '#BAE6FD',
    textColor: '#F8FAFC',
  },
  {
    id: 'v8_banner_song_bien_luu_ly',
    name: 'Sóng Biển Lưu Ly',
    description: 'Lớp sóng đại dương lưu ly nhiều tầng ánh trăng thanh bình.',
    category: 'banners',
    rarity: 'common',
    price: 160,
    sceneId: 'lapis_waves',
    colors: ['#082F49', '#0284C7', '#2DD4BF'],
    accent: '#99F6E4',
    textColor: '#FFFFFF',
  },
  {
    id: 'v8_banner_thu_vien_co_dien',
    name: 'Thư Viện Ánh Nến',
    description: 'Khung vòm thư viện cổ điển ngập tràn ánh sáng hổ phách ấm cúng.',
    category: 'banners',
    rarity: 'rare',
    price: 380,
    sceneId: 'candlelit_library',
    colors: ['#27170C', '#78350F', '#F59E0B'],
    accent: '#FDE68A',
    textColor: '#FEF3C7',
  },
  {
    id: 'v8_banner_rung_thong_suong',
    name: 'Rừng Thông Sương Sớm',
    description: 'Dãy núi rừng thông nhiều tầng trong sương sớm cùng ánh đom đóm dịu.',
    category: 'banners',
    rarity: 'rare',
    price: 420,
    sceneId: 'misty_pine_ridge',
    colors: ['#042F2E', '#065F46', '#34D399'],
    accent: '#A7F3D0',
    textColor: '#ECFDF5',
  },
  {
    id: 'v8_banner_vuon_anh_dao',
    name: 'Vườn Anh Đào Mùa Thi',
    description: 'Bầu trời hoàng hôn tím hồng điểm cành hoa anh đào và cánh hoa bay nhẹ.',
    category: 'banners',
    rarity: 'epic',
    price: 780,
    sceneId: 'kyoto_sakura',
    colors: ['#3B0764', '#9D174D', '#F9A8D4'],
    accent: '#FDE2E4',
    textColor: '#FFF1F2',
  },
  {
    id: 'v8_banner_cuc_quang_bac_cuc',
    name: 'Cực Quang Bắc Cực',
    description: 'Dải cực quang uốn lượn mềm mại phía trên rặng núi tuyết phương Bắc.',
    category: 'banners',
    rarity: 'epic',
    price: 920,
    sceneId: 'polar_aurora',
    colors: ['#041526', '#059669', '#38BDF8'],
    accent: '#6EE7B7',
    textColor: '#ECFEFF',
  },
  {
    id: 'v8_banner_tram_thien_van',
    name: 'Đài Thiên Văn Hoàng Kim',
    description: 'Vòng thiên cầu hoàng kim, bản đồ chòm sao và quỹ đạo hành tinh cổ điển.',
    category: 'banners',
    rarity: 'legendary',
    price: 1480,
    sceneId: 'gilded_observatory',
    colors: ['#0F172A', '#312E81', '#F59E0B'],
    accent: '#FDE047',
    textColor: '#FEF9C3',
  },
  {
    id: 'v8_banner_nhat_thuc_hoang_kim',
    name: 'Nhật Thực Hoàng Kim',
    description: 'Vầng nhật thực toàn phần tỏa hào quang vàng rực trên nền trời obsidian.',
    category: 'banners',
    rarity: 'mythic',
    price: 2150,
    priceMld: 10,
    sceneId: 'solar_eclipse_horizon',
    colors: ['#09090B', '#451A03', '#FACC15'],
    accent: '#FEF08A',
    textColor: '#FEFCE8',
  },
  {
    id: 'v8_banner_thien_ha_nguyen_ban',
    name: 'Thiên Hà Nguyên Bản',
    description: 'Toàn cảnh dải ngân hà xoắn ốc đa tầng kết hợp quỹ đạo tinh tú và sao băng.',
    category: 'banners',
    rarity: 'supreme',
    price: 2750,
    priceMld: 16,
    sceneId: 'primordial_galaxy_vista',
    colors: ['#050816', '#4F46E5', '#22D3EE'],
    accent: '#FACC15',
    textColor: '#F8FAFC',
  },
];

// =========================================================================
// 6. CURATED KEEP-LISTS FOR SUPPORTING CATEGORIES (Zero Clones / Zero No-Ops)
// =========================================================================

export const CURATED_AVATAR_KEEP_IDS: ReadonlySet<string> = new Set([
  'avatar_hoc_gia_lam',
  'avatar_chibi_nang_dong',
  'avatar_hinh_hoc_tinh_te',
  'avatar_linh_vat_cu_meo',
  'avatar_phi_hanh_gia_ngan_ha',
  'avatar_cyber_hacker_lam',
  'avatar_hoc_gia_thien_van',
  'avatar_linh_vat_rong_con',
  'avatar_cyber_samurai',
  'avatar_than_thoai_phuong_hoang',
  'avatar_hoc_gia_hoang_gia',
  'avatar_thuong_ton_vu_tru',
]);

export const CURATED_PET_KEEP_IDS: ReadonlySet<string> = new Set([
  'pet_cu_tri_thuc',
  'pet_meo_sach',
  'pet_soc_ghi_chep',
  'pet_cao_bac_cuc',
  'pet_rua_pha_le',
  'pet_robot_mini',
  'pet_phuong_hoang_lua',
  'pet_rong_ngoc_bich',
]);

export const CURATED_STICKER_KEEP_IDS: ReadonlySet<string> = new Set([
  'sticker_hoc_tap_co_ban',
  'sticker_cam_xuc_vui',
  'sticker_toan_ly_hoa',
  'sticker_meo_on_thi',
  'sticker_cu_dem_tri_thuc',
  'sticker_chien_binh_diem_10',
]);

export const CURATED_FX_KEEP_IDS: ReadonlySet<string> = new Set([
  // 6 curated UI effects
  'ui_tinh_gon_mac_dinh',
  'ui_kinh_suong_mai',
  'ui_vien_muc_co_dien',
  'ui_cuc_quang_the',
  'ui_la_vang_hoang_gia',
  'ui_prism_bach_kim',
  // 6 curated backgrounds
  'bg_luoi_suong_mai',
  'bg_dom_dom_cat_tien',
  'bg_song_bien_em',
  'bg_cuc_quang_bac_au',
  'bg_hoa_anh_dao_kyoto',
  'bg_thien_ha_xoay',
  // 6 curated animated themes
  'anim_theme_sao_dem_tinh_lang',
  'anim_theme_cuc_quang_song',
  'anim_theme_hoa_anh_dao_bay',
  'anim_theme_cyber_matrix',
  'anim_theme_tinh_van_xoay',
  'anim_theme_luong_tu_da_chieu',
  // 6 curated cursor trails
  'trail_bui_sao_xanh',
  'trail_dai_lua_lam',
  'trail_canh_dao_nhe',
  'trail_sao_choi_vang',
  'trail_dai_lua_cuc_quang',
  'trail_lang_kinh_kim_cuong',
  // 6 curated click effects
  'click_vong_song_xanh',
  'click_radar_nhe',
  'click_canh_hoa_dao',
  'click_pha_le_thach_anh',
  'click_vong_cuc_quang',
  'click_nova_hoang_kim',
  // 6 curated task effects
  'task_phao_giay_vui',
  'task_sao_bung_no',
  'task_song_xung_xanh',
  'task_mua_xu_hoang_kim',
  'task_phap_tran_thien_van',
  'task_sieu_tan_tinh_hoang_kim',
]);

// =========================================================================
// 7. DETERMINISTIC LEGACY -> CURATED v8 MIGRATION MAP (100% Zero Data Loss)
// Synchronized with backend `catalog_registry.rs::LEGACY_ITEM_MIGRATION_MAP`!
// =========================================================================

export const LEGACY_ITEM_MIGRATION_MAP: Readonly<Record<string, string>> = {
  // High-frequency legacy & v6/v7 avatar frames
  frame_vong_lam_tinh_gon: 'v8_frame_vong_bac_toi_gian',
  frame_vong_bac_co_dien: 'v8_frame_vong_bac_toi_gian',
  frame_la_cat_tien: 'v8_frame_dai_sen_bach_ngoc',
  frame_anh_dao_nhe: 'v8_frame_canh_buom_ngoc_lam',
  frame_hoa_anh_dao_kyoto: 'v8_frame_canh_buom_ngoc_lam',
  frame_vong_hoa_mai_tet: 'v8_frame_nguyet_que_hoc_thuat_vang',
  frame_nhip_tho_ho_phach: 'v8_frame_tinh_van_ho_phach',
  frame_hat_quy_dao_xanh: 'v8_frame_vong_thien_van_quy_dao',
  frame_luc_giac_bang: 'v8_frame_luc_giac_pha_le_bang',
  frame_dai_cuc_quang_nhe: 'v8_frame_quang_cuc_quang_tinh',
  frame_cuc_quang_bac_cuc: 'v8_frame_quang_cuc_quang_tinh',
  frame_cuc_quang_tim_ngoc: 'v8_frame_quang_cuc_quang_tinh',
  frame_cuc_quang_khoi_nguyen: 'v8_frame_quang_cuc_quang_tinh',
  frame_nhip_tho_oai_huong: 'v8_frame_khung_kinh_mo_bac_cuc',
  frame_tia_dien_nho: 'v8_frame_khung_mach_dien_tinh_gon',
  frame_ho_quang_dien: 'v8_frame_khung_mach_dien_tinh_gon',
  frame_ho_quang_luong_tu: 'v8_frame_khung_mach_dien_tinh_gon',
  frame_vong_nang_luong_neon: 'v8_frame_khung_mach_dien_tinh_gon',
  frame_hologram_cyber: 'v8_frame_khung_mach_dien_tinh_gon',
  frame_hologram_ma_tran: 'v8_frame_bat_giac_obsidian',
  frame_hologram_sieu_viet: 'v8_frame_lang_kinh_thach_anh',
  frame_hanh_tinh_nho: 'v8_frame_vong_thien_van_quy_dao',
  frame_he_mat_troi: 'v8_frame_vong_thien_van_quy_dao',
  frame_hanh_tinh_ngan_ha: 'v8_frame_vong_thien_van_quy_dao',
  frame_he_tinh_tu_vu_tru: 'v8_frame_thien_ha_nguyen_ban',
  frame_tinh_van_cham: 'v8_frame_tinh_van_ho_phach',
  frame_tinh_van_tim_hong: 'v8_frame_tinh_van_ho_phach',
  frame_tinh_van_ngan_ha: 'v8_frame_thien_ha_nguyen_ban',
  frame_thien_ha_xoay_vinh_cuu: 'v8_frame_thien_ha_nguyen_ban',
  frame_anh_lua_am: 'v8_frame_tinh_van_ho_phach',
  frame_vuong_mien_lua_do: 'v8_frame_vuong_mien_tinh_tu',
  frame_lua_thai_duong: 'v8_frame_nhat_thuc_vang_den',
  frame_vong_thai_duong_than: 'v8_frame_nhat_thuc_vang_den',
  frame_hoang_kim_dong: 'v8_frame_khung_sach_co_dien',
  frame_hoang_gia_bac_vang: 'v8_frame_khien_kim_loai_hoang_gia',
  frame_hoang_kim_de_vuong: 'v8_frame_khien_kim_loai_hoang_gia',
  frame_hoang_de_thien_dinh: 'v8_frame_vuong_mien_tinh_tu',
  frame_ao_anh_lam: 'v8_frame_khung_kinh_mo_bac_cuc',
  frame_canh_may_trang: 'v8_frame_canh_buom_ngoc_lam',
  frame_canh_thien_thanh: 'v8_frame_canh_buom_ngoc_lam',
  frame_canh_phuong_hoang: 'v8_frame_tinh_van_ho_phach',
  frame_canh_thien_than_hoang_kim: 'v8_frame_nguyet_que_hoc_thuat_vang',
  frame_canh_vo_cuc: 'v8_frame_thien_ha_nguyen_ban',
  frame_quy_dao_sao_vang: 'v8_frame_khung_sao_choi',
  frame_quy_dao_kim_cuong: 'v8_frame_khung_sao_choi',
  frame_pha_le_thach_anh: 'v8_frame_lang_kinh_thach_anh',
  frame_pha_le_cau_vong: 'v8_frame_lang_kinh_thach_anh',
  frame_kim_cuong_bach_kim: 'v8_frame_lang_kinh_thach_anh',
  frame_nhip_tho_ngoc_bich: 'v8_frame_song_bien_luu_ly',
  frame_loi_dinh_toan_nang: 'v8_frame_bat_giac_obsidian',
  frame_phuong_hoang_thien_ha: 'v8_frame_nhat_thuc_vang_den',
  frame_meta_toi_thuong: 'v8_frame_thien_ha_nguyen_ban',
  vault_quantum_prism_frame: 'v8_frame_lang_kinh_thach_anh',
  lim_v6_frame_hac_long_chi_ton: 'v8_frame_nhat_thuc_vang_den',
  v6_frame_ngan_ha_vo_cuc: 'v8_frame_thien_ha_nguyen_ban',

  // High-frequency legacy titles
  title_hoc_gia_tre: 'v8_title_hoc_gia_tre',
  title_nguoi_ham_hoc: 'v8_title_nguoi_ham_hoc',
  title_khoi_dau_moi: 'v8_title_hoc_gia_tre',
  title_ngon_den_dem: 'v8_title_ngon_den_dem',
  title_kien_truc_su_tu_duy: 'v8_title_ky_su_tu_duy',
  title_bac_thay_pomodoro: 'v8_title_bac_thay_tap_trung',
  title_chien_binh_on_thi: 'v8_title_chien_binh_on_thi',
  title_thien_van_gia: 'v8_title_nha_thien_van',
  title_hoang_gia_hoc_thuat: 'v8_title_nguyet_que_bac',
  title_cuc_quang_bac_cuc: 'v8_title_cuc_quang_phuong_bac',
  title_phuong_hoang_tri_thuc: 'v8_title_phuong_hoang_tri_thuc',
  title_huyen_thoai_meta: 'v8_title_huyen_thoai_metalearn',
  title_ma_tran_luong_tu: 'v8_title_kien_truc_su_luong_tu',
  title_hoang_de_kim_cuong: 'v8_title_vuong_mien_kim_cuong',
  vault_diamond_crown_title: 'v8_title_vuong_mien_kim_cuong',
  lim_v6_title_chi_ton_hoc_gia: 'v8_title_huyen_thoai_metalearn',

  // High-frequency legacy badges
  badge_khoi_hanh: 'v8_badge_khoi_hanh',
  badge_khoi_dau: 'v8_badge_khoi_hanh',
  badge_mam_xanh: 'v8_badge_la_mam',
  badge_tia_sang: 'v8_badge_khoi_hanh',
  badge_la_ban_so: 'v8_badge_khoi_hanh',
  badge_long_vu_bac: 'v8_badge_long_vu',
  badge_banh_rang_logic: 'v8_badge_banh_rang',
  badge_cu_meo_thong_thai: 'v8_badge_cu_meo',
  badge_pha_le_nguyen_tu: 'v8_badge_pha_le_nguyen_tu',
  badge_hoa_sen_tinh_lang: 'v8_badge_hoa_sen_ngoc',
  badge_khien_ngoc_luc_bao: 'v8_badge_khien_luc_bao',
  badge_lang_kinh_sang_tao: 'v8_badge_lang_kinh_sang_tao',
  badge_vuong_mien_vang: 'v8_badge_nguyet_que_vang',
  badge_tinh_cau_ngan_ha: 'v8_badge_tinh_cau_ngan_ha',
  badge_canh_phuong_thien_ha: 'v8_badge_canh_phuong_hoang',
  badge_vong_thoi_gian: 'v8_badge_an_chuong_thoi_gian',
  badge_vuong_quyen_vo_cuc: 'v8_badge_vuong_quyen_tri_thuc',
  badge_an_ky_meta_toi_thuong: 'v8_badge_vuong_quyen_tri_thuc',
  lim_v6_badge_vuong_mien_sao_bang: 'v8_badge_vuong_quyen_tri_thuc',

  // High-frequency legacy chat bubbles
  bubble_tinh_gian_xanh: 'v8_bubble_tinh_gian_lam',
  bubble_giay_kraft_am: 'v8_bubble_giay_hoc_thuat',
  bubble_bac_ha_mat: 'v8_bubble_bac_ha_suong',
  bubble_pastel_oai_huong: 'v8_bubble_hoa_dao_kyoto',
  bubble_kinh_bang_gia: 'v8_bubble_kinh_bang_bac_cuc',
  bubble_vien_neon_xanh: 'v8_bubble_mach_dien_so',
  bubble_hoa_dao_xuan: 'v8_bubble_hoa_dao_kyoto',
  bubble_synthwave_hoang_hon: 'v8_bubble_tinh_van_sau',
  bubble_cuc_quang_ngoc: 'v8_bubble_cuc_quang_ngoc',
  bubble_hoang_gia_vang: 'v8_bubble_hoang_gia_vang',
  bubble_ngan_ha_tim: 'v8_bubble_tinh_van_sau',
  bubble_lang_kinh_than_thoai: 'v8_bubble_nhat_thuc_chi_ton',
  lim_v6_bubble_lang_kinh_vo_cuc: 'v8_bubble_nhat_thuc_chi_ton',

  // High-frequency legacy banners
  banner_binh_minh_hoc_thuat: 'v8_banner_binh_minh_hoc_thuat',
  banner_giay_note_toi_gian: 'v8_banner_giay_luoi_toi_gian',
  banner_song_bien_xanh: 'v8_banner_song_bien_luu_ly',
  banner_thu_vien_co_dien: 'v8_banner_thu_vien_co_dien',
  banner_mua_hoa_anh_dao: 'v8_banner_vuon_anh_dao',
  banner_cuc_quang_phuong_bac: 'v8_banner_cuc_quang_bac_cuc',
  banner_luoi_cyber_neon: 'v8_banner_giay_luoi_toi_gian',
  banner_dai_ngan_cat_tien: 'v8_banner_rung_thong_suong',
  banner_tinh_van_ngan_ha: 'v8_banner_thien_ha_nguyen_ban',
  banner_nhat_thuc_hoang_kim: 'v8_banner_nhat_thuc_hoang_kim',
  banner_phuong_hoang_tri_thuc: 'v8_banner_nhat_thuc_hoang_kim',
  banner_thien_ha_vo_cuc: 'v8_banner_thien_ha_nguyen_ban',
  lim_v6_banner_phuong_hoang_tai_sinh: 'v8_banner_nhat_thuc_hoang_kim',
};

const CURATED_FRAME_MAP = new Map<string, CuratedAvatarFrameSpec>(
  CURATED_V8_AVATAR_FRAMES.map((item) => [item.id, item])
);
const CURATED_TITLE_MAP = new Map<string, CuratedTitleSpec>(
  CURATED_V8_TITLES.map((item) => [item.id, item])
);
const CURATED_BADGE_MAP = new Map<string, CuratedBadgeSpec>(
  CURATED_V8_BADGES.map((item) => [item.id, item])
);
const CURATED_BUBBLE_MAP = new Map<string, CuratedChatBubbleSpec>(
  CURATED_V8_CHAT_BUBBLES.map((item) => [item.id, item])
);
const CURATED_BANNER_MAP = new Map<string, CuratedBannerSpec>(
  CURATED_V8_BANNERS.map((item) => [item.id, item])
);

export type CuratedV8ItemSpec =
  | CuratedAvatarFrameSpec
  | CuratedTitleSpec
  | CuratedBadgeSpec
  | CuratedChatBubbleSpec
  | CuratedBannerSpec;

export const CURATED_V8_ALL_ITEMS: readonly CuratedV8ItemSpec[] = [
  ...CURATED_V8_AVATAR_FRAMES,
  ...CURATED_V8_TITLES,
  ...CURATED_V8_BADGES,
  ...CURATED_V8_CHAT_BUBBLES,
  ...CURATED_V8_BANNERS,
];

const CURATED_V8_ANY_MAP = new Map<string, CuratedV8ItemSpec>(
  CURATED_V8_ALL_ITEMS.map((i) => [i.id, i])
);

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickSemanticCuratedFrame(idLower: string): string {
  if (idLower.includes('bang') || idLower.includes('ice') || idLower.includes('tuyet') || idLower.includes('frost')) {
    return 'v8_frame_luc_giac_pha_le_bang';
  }
  if (idLower.includes('kinh_mo') || idLower.includes('bac_cuc') || idLower.includes('glass')) {
    return 'v8_frame_khung_kinh_mo_bac_cuc';
  }
  if (idLower.includes('nhat_thuc') || idLower.includes('eclipse') || idLower.includes('hac_long')) {
    return 'v8_frame_nhat_thuc_vang_den';
  }
  if (idLower.includes('nguyet_que') || idLower.includes('laurel')) {
    return 'v8_frame_nguyet_que_hoc_thuat_vang';
  }
  if (idLower.includes('hoang_gia') || idLower.includes('hoang_kim') || idLower.includes('khien') || idLower.includes('royal')) {
    return 'v8_frame_khien_kim_loai_hoang_gia';
  }
  if (idLower.includes('hanh_tinh') || idLower.includes('quy_dao') || idLower.includes('thien_van') || idLower.includes('orbit') || idLower.includes('astrolabe')) {
    return 'v8_frame_vong_thien_van_quy_dao';
  }
  if (idLower.includes('canh') || idLower.includes('buom') || idLower.includes('wing') || idLower.includes('anh_dao') || idLower.includes('sakura')) {
    return 'v8_frame_canh_buom_ngoc_lam';
  }
  if (idLower.includes('sen') || idLower.includes('lotus') || idLower.includes('ngoc_bich') || idLower.includes('rung') || idLower.includes('la_')) {
    return 'v8_frame_dai_sen_bach_ngoc';
  }
  if (idLower.includes('cyber') || idLower.includes('neon') || idLower.includes('mach') || idLower.includes('laser') || idLower.includes('dien') || idLower.includes('holo')) {
    return 'v8_frame_khung_mach_dien_tinh_gon';
  }
  if (idLower.includes('bien') || idLower.includes('ocean') || idLower.includes('song') || idLower.includes('nuoc') || idLower.includes('thuy')) {
    return 'v8_frame_song_bien_luu_ly';
  }
  if (idLower.includes('pha_le') || idLower.includes('lang_kinh') || idLower.includes('prism') || idLower.includes('thach_anh') || idLower.includes('kim_cuong')) {
    return 'v8_frame_lang_kinh_thach_anh';
  }
  if (idLower.includes('cuc_quang') || idLower.includes('aurora')) {
    return 'v8_frame_quang_cuc_quang_tinh';
  }
  if (idLower.includes('sao_choi') || idLower.includes('sao_bang') || idLower.includes('comet') || idLower.includes('meteor')) {
    return 'v8_frame_khung_sao_choi';
  }
  if (idLower.includes('vuong_mien') || idLower.includes('crown') || idLower.includes('tinh_tu') || idLower.includes('thien_dinh')) {
    return 'v8_frame_vuong_mien_tinh_tu';
  }
  if (idLower.includes('dong_ho') || idLower.includes('thoi_gian') || idLower.includes('retro') || idLower.includes('90s') || idLower.includes('cassette') || idLower.includes('lofi')) {
    return 'v8_frame_vong_dong_ho_co_khi';
  }
  if (idLower.includes('sach') || idLower.includes('co_dien') || idLower.includes('muc_tau') || idLower.includes('thu_vien')) {
    return 'v8_frame_khung_sach_co_dien';
  }
  if (idLower.includes('obsidian') || idLower.includes('bat_giac') || idLower.includes('ho_den') || idLower.includes('go_mun')) {
    return 'v8_frame_bat_giac_obsidian';
  }
  if (idLower.includes('ho_phach') || idLower.includes('lua') || idLower.includes('phuong_hoang') || idLower.includes('mat_troi') || idLower.includes('amber')) {
    return 'v8_frame_tinh_van_ho_phach';
  }
  if (idLower.includes('thien_ha') || idLower.includes('ngan_ha') || idLower.includes('vu_tru') || idLower.includes('vo_cuc') || idLower.includes('galaxy')) {
    return 'v8_frame_thien_ha_nguyen_ban';
  }
  const idx = deterministicHash(idLower) % CURATED_V8_AVATAR_FRAMES.length;
  return CURATED_V8_AVATAR_FRAMES[idx].id;
}

function pickSemanticCuratedTitle(idLower: string): string {
  if (idLower.includes('huyen_thoai') || idLower.includes('chi_ton') || idLower.includes('thuong_ton') || idLower.includes('toi_thuong')) {
    return 'v8_title_huyen_thoai_metalearn';
  }
  if (idLower.includes('kim_cuong') || idLower.includes('vuong_mien') || idLower.includes('diamond')) {
    return 'v8_title_vuong_mien_kim_cuong';
  }
  if (idLower.includes('luong_tu') || idLower.includes('quantum') || idLower.includes('cyber') || idLower.includes('neon')) {
    return 'v8_title_kien_truc_su_luong_tu';
  }
  if (idLower.includes('phuong_hoang') || idLower.includes('lua') || idLower.includes('mat_troi') || idLower.includes('phoenix')) {
    return 'v8_title_phuong_hoang_tri_thuc';
  }
  if (idLower.includes('thu_khoa') || idLower.includes('hoang_gia') || idLower.includes('de_vuong') || idLower.includes('vang')) {
    return 'v8_title_thu_khoa_tien_phong';
  }
  if (idLower.includes('cuc_quang') || idLower.includes('aurora')) {
    return 'v8_title_cuc_quang_phuong_bac';
  }
  if (idLower.includes('thien_van') || idLower.includes('tinh_van') || idLower.includes('sao') || idLower.includes('ngan_ha')) {
    return 'v8_title_nha_thien_van';
  }
  if (idLower.includes('chien_binh') || idLower.includes('on_thi') || idLower.includes('kiem')) {
    return 'v8_title_chien_binh_on_thi';
  }
  if (idLower.includes('tap_trung') || idLower.includes('pomodoro') || idLower.includes('zen') || idLower.includes('rung')) {
    return 'v8_title_bac_thay_tap_trung';
  }
  if (idLower.includes('toan') || idLower.includes('logic') || idLower.includes('thuat_toan') || idLower.includes('kien_truc')) {
    return 'v8_title_ky_su_tu_duy';
  }
  if (idLower.includes('dem') || idLower.includes('thu_vien') || idLower.includes('ho_phach')) {
    return 'v8_title_ngon_den_dem';
  }
  const idx = deterministicHash(idLower) % CURATED_V8_TITLES.length;
  return CURATED_V8_TITLES[idx].id;
}

function pickSemanticCuratedBadge(idLower: string): string {
  if (idLower.includes('vuong_quyen') || idLower.includes('vuong_mien') || idLower.includes('toi_thuong') || idLower.includes('de_vuong')) {
    return 'v8_badge_vuong_quyen_tri_thuc';
  }
  if (idLower.includes('thoi_gian') || idLower.includes('dong_ho') || idLower.includes('luong_tu')) {
    return 'v8_badge_an_chuong_thoi_gian';
  }
  if (idLower.includes('phuong_hoang') || idLower.includes('canh') || idLower.includes('lua') || idLower.includes('rong')) {
    return 'v8_badge_canh_phuong_hoang';
  }
  if (idLower.includes('tinh_cau') || idLower.includes('ngan_ha') || idLower.includes('sao') || idLower.includes('thien_ha')) {
    return 'v8_badge_tinh_cau_ngan_ha';
  }
  if (idLower.includes('nguyet_que') || idLower.includes('vang') || idLower.includes('hoang_kim')) {
    return 'v8_badge_nguyet_que_vang';
  }
  if (idLower.includes('lang_kinh') || idLower.includes('prism') || idLower.includes('kim_cuong') || idLower.includes('pha_le')) {
    return 'v8_badge_lang_kinh_sang_tao';
  }
  if (idLower.includes('khien') || idLower.includes('shield') || idLower.includes('luc_bao')) {
    return 'v8_badge_khien_luc_bao';
  }
  if (idLower.includes('sen') || idLower.includes('lotus')) {
    return 'v8_badge_hoa_sen_ngoc';
  }
  if (idLower.includes('nguyen_tu') || idLower.includes('atom') || idLower.includes('binh_thi_nghiem')) {
    return 'v8_badge_pha_le_nguyen_tu';
  }
  if (idLower.includes('cu_meo') || idLower.includes('owl')) {
    return 'v8_badge_cu_meo';
  }
  if (idLower.includes('banh_rang') || idLower.includes('logic') || idLower.includes('gear')) {
    return 'v8_badge_banh_rang';
  }
  if (idLower.includes('long_vu') || idLower.includes('but') || idLower.includes('quill')) {
    return 'v8_badge_long_vu';
  }
  if (idLower.includes('mam') || idLower.includes('la_') || idLower.includes('thien_nhien')) {
    return 'v8_badge_la_mam';
  }
  const idx = deterministicHash(idLower) % CURATED_V8_BADGES.length;
  return CURATED_V8_BADGES[idx].id;
}

function pickSemanticCuratedBubble(idLower: string): string {
  if (idLower.includes('nhat_thuc') || idLower.includes('chi_ton') || idLower.includes('vo_cuc') || idLower.includes('than_thoai')) {
    return 'v8_bubble_nhat_thuc_chi_ton';
  }
  if (idLower.includes('tinh_van') || idLower.includes('ngan_ha') || idLower.includes('galaxy') || idLower.includes('synth')) {
    return 'v8_bubble_tinh_van_sau';
  }
  if (idLower.includes('hoang_gia') || idLower.includes('vang') || idLower.includes('gold')) {
    return 'v8_bubble_hoang_gia_vang';
  }
  if (idLower.includes('cuc_quang') || idLower.includes('aurora')) {
    return 'v8_bubble_cuc_quang_ngoc';
  }
  if (idLower.includes('dao') || idLower.includes('sakura') || idLower.includes('pastel') || idLower.includes('hong')) {
    return 'v8_bubble_hoa_dao_kyoto';
  }
  if (idLower.includes('cyber') || idLower.includes('neon') || idLower.includes('mach') || idLower.includes('laser')) {
    return 'v8_bubble_mach_dien_so';
  }
  if (idLower.includes('bang') || idLower.includes('kinh') || idLower.includes('ice') || idLower.includes('pha_le')) {
    return 'v8_bubble_kinh_bang_bac_cuc';
  }
  if (idLower.includes('bac_ha') || idLower.includes('rung') || idLower.includes('la_') || idLower.includes('mint')) {
    return 'v8_bubble_bac_ha_suong';
  }
  if (idLower.includes('giay') || idLower.includes('kraft') || idLower.includes('co_dien')) {
    return 'v8_bubble_giay_hoc_thuat';
  }
  const idx = deterministicHash(idLower) % CURATED_V8_CHAT_BUBBLES.length;
  return CURATED_V8_CHAT_BUBBLES[idx].id;
}

function pickSemanticCuratedBanner(idLower: string): string {
  if (idLower.includes('thien_ha') || idLower.includes('ngan_ha') || idLower.includes('vu_tru') || idLower.includes('vo_cuc')) {
    return 'v8_banner_thien_ha_nguyen_ban';
  }
  if (idLower.includes('nhat_thuc') || idLower.includes('phuong_hoang') || idLower.includes('eclipse') || idLower.includes('lua')) {
    return 'v8_banner_nhat_thuc_hoang_kim';
  }
  if (idLower.includes('thien_van') || idLower.includes('hoang_gia') || idLower.includes('sao')) {
    return 'v8_banner_tram_thien_van';
  }
  if (idLower.includes('cuc_quang') || idLower.includes('aurora')) {
    return 'v8_banner_cuc_quang_bac_cuc';
  }
  if (idLower.includes('anh_dao') || idLower.includes('sakura') || idLower.includes('hoa')) {
    return 'v8_banner_vuon_anh_dao';
  }
  if (idLower.includes('rung') || idLower.includes('cat_tien') || idLower.includes('dai_ngan') || idLower.includes('thao_nguyen')) {
    return 'v8_banner_rung_thong_suong';
  }
  if (idLower.includes('thu_vien') || idLower.includes('co_dien') || idLower.includes('muc_tau') || idLower.includes('cafe')) {
    return 'v8_banner_thu_vien_co_dien';
  }
  if (idLower.includes('bien') || idLower.includes('song') || idLower.includes('ocean') || idLower.includes('vuc_tham')) {
    return 'v8_banner_song_bien_luu_ly';
  }
  if (idLower.includes('giay') || idLower.includes('luoi') || idLower.includes('cyber') || idLower.includes('neon')) {
    return 'v8_banner_giay_luoi_toi_gian';
  }
  const idx = deterministicHash(idLower) % CURATED_V8_BANNERS.length;
  return CURATED_V8_BANNERS[idx].id;
}

/**
 * Resolves any legacy, v6, v7, or Phase-2 item ID cleanly into its curated v8 storefront ID
 * so old profiles, chat history, leaderboards, and inventories never break or render blank.
 */
export function resolveCuratedItemId(
  rawId?: string | null,
  categoryHint?: 'avatar_frames' | 'titles' | 'badges' | 'chat_bubbles' | 'banners' | string
): string {
  const trimmed = (rawId || '').trim();
  if (!trimmed || trimmed === 'frame_none') return '';
  const lower = trimmed.toLowerCase();

  if (CURATED_V8_ANY_MAP.has(lower)) return lower;
  const direct = LEGACY_ITEM_MIGRATION_MAP[lower];
  if (direct) return direct;

  const isFrame =
    categoryHint === 'avatar_frames' ||
    lower.startsWith('frame_') ||
    lower.startsWith('v6_frame_') ||
    lower.startsWith('v7_frm_') ||
    lower.startsWith('v7_frame_') ||
    lower.includes('_frame_');
  if (isFrame) return pickSemanticCuratedFrame(lower);

  const isTitle =
    categoryHint === 'titles' ||
    lower.startsWith('title_') ||
    lower.startsWith('v6_title_') ||
    lower.startsWith('v7_ttl_') ||
    lower.startsWith('v7_title_') ||
    lower.includes('_title_');
  if (isTitle) return pickSemanticCuratedTitle(lower);

  const isBadge =
    categoryHint === 'badges' ||
    lower.startsWith('badge_') ||
    lower.startsWith('v6_badge_') ||
    lower.startsWith('v7_bdg_') ||
    lower.startsWith('v7_badge_') ||
    lower.includes('_badge_');
  if (isBadge) return pickSemanticCuratedBadge(lower);

  const isBubble =
    categoryHint === 'chat_bubbles' ||
    lower.startsWith('bubble_') ||
    lower.startsWith('v6_bub_') ||
    lower.startsWith('v7_bbl_') ||
    lower.startsWith('bub_p2_') ||
    lower.includes('_bubble_');
  if (isBubble) return pickSemanticCuratedBubble(lower);

  const isBanner =
    categoryHint === 'banners' ||
    lower.startsWith('banner_') ||
    lower.startsWith('ban_p2_') ||
    lower.startsWith('v6_ban_') ||
    lower.startsWith('v7_bnr_') ||
    lower.includes('_banner_');
  if (isBanner) return pickSemanticCuratedBanner(lower);

  return trimmed;
}

export function getCuratedFrameById(rawId?: string | null): CuratedAvatarFrameSpec | undefined {
  const resolved = resolveCuratedItemId(rawId, 'avatar_frames');
  return resolved ? CURATED_FRAME_MAP.get(resolved) : undefined;
}

export function getCuratedTitleById(rawId?: string | null): CuratedTitleSpec | undefined {
  const resolved = resolveCuratedItemId(rawId, 'titles');
  return resolved ? CURATED_TITLE_MAP.get(resolved) : undefined;
}

export function getCuratedBadgeById(rawId?: string | null): CuratedBadgeSpec | undefined {
  const resolved = resolveCuratedItemId(rawId, 'badges');
  return resolved ? CURATED_BADGE_MAP.get(resolved) : undefined;
}

export function getCuratedChatBubbleById(rawId?: string | null): CuratedChatBubbleSpec | undefined {
  const resolved = resolveCuratedItemId(rawId, 'chat_bubbles');
  return resolved ? CURATED_BUBBLE_MAP.get(resolved) : undefined;
}

export function getCuratedBannerById(rawId?: string | null): CuratedBannerSpec | undefined {
  const resolved = resolveCuratedItemId(rawId, 'banners');
  return resolved ? CURATED_BANNER_MAP.get(resolved) : undefined;
}

export function getCuratedV8ItemById(rawId?: string | null): CuratedV8ItemSpec | undefined {
  const resolved = resolveCuratedItemId(rawId);
  return resolved ? CURATED_V8_ANY_MAP.get(resolved) : undefined;
}

export function isCuratedV8CoreCategory(category?: string | null): boolean {
  return (
    category === 'avatar_frames' ||
    category === 'titles' ||
    category === 'badges' ||
    category === 'chat_bubbles' ||
    category === 'banners'
  );
}

/**
 * Checks whether an item belongs to the active curated v8 storefront
 * (eliminating all 137 repetitive clones, Phase-2 clones, and synthetic v6/v7 duplicates).
 */
export function isCuratedStorefrontItem(id: string, category: string): boolean {
  const normId = (id || '').trim().toLowerCase();
  if (!normId) return false;
  if (CURATED_V8_ANY_MAP.has(normId)) return true;

  // The 5 overhauled visual categories strictly show ONLY the curated v8 items in the active storefront!
  if (isCuratedV8CoreCategory(category)) {
    return false;
  }

  // Prune redundant legacy/p2/v6/v7 duplicates in supporting categories
  if (category === 'avatars') return CURATED_AVATAR_KEEP_IDS.has(normId);
  if (category === 'pets') return CURATED_PET_KEEP_IDS.has(normId);
  if (category === 'stickers') return CURATED_STICKER_KEEP_IDS.has(normId);
  if (
    category === 'ui_effects' ||
    category === 'backgrounds' ||
    category === 'animated_themes' ||
    category === 'cursor_trails' ||
    category === 'click_effects' ||
    category === 'task_effects'
  ) {
    return CURATED_FX_KEEP_IDS.has(normId);
  }

  // Keep functional utilities, evolution stones, exam room items, curated audio & canonical themes
  if (
    category === 'bgm_packs' ||
    category === 'sound_packs' ||
    category === 'voice_packs' ||
    category === 'themes' ||
    category === 'exam_theme' ||
    category === 'answer_effect' ||
    category === 'transition_effect' ||
    category === 'timer_skin' ||
    category === 'celebration_effect' ||
    category === 'upgrade_stones' ||
    category === 'evolution_stones' ||
    category === 'vip_privileges' ||
    category === 'mld_perks'
  ) {
    // Exclude synthetic Phase-2 / v7 clones in audio & themes
    return !normId.includes('_p2_') && !normId.startsWith('v7_') && !normId.startsWith('v6_');
  }

  return false;
}

export const TIER_VISUAL_UNLOCKS_VI: Readonly<Record<number, { title: string; summary: string }>> = {
  1: {
    title: 'Bậc 1 · Kiến Trúc Tinh Gọn',
    summary: 'Đường nét hình học nguyên bản, chất liệu sắc nét không nhiễu mắt.',
  },
  2: {
    title: 'Bậc 2 · Ánh Kim Chải Xước',
    summary: 'Mở khóa lớp ánh kim chải xước mượt 60FPS và viền vát nổi khối.',
  },
  3: {
    title: 'Bậc 3 · Quỹ Đạo Chuyển Động',
    summary: 'Thêm vòng quỹ đạo đồng tâm xoay mượt cùng điểm nhấn tinh tú đối xứng.',
  },
  4: {
    title: 'Bậc 4 · Hào Quang Vương Miện',
    summary: 'Bổ sung hào quang sắc nét, 4 điểm lấp lánh góc và ấn ký đỉnh khung.',
  },
  5: {
    title: 'Bậc 5 · Tinh Tú Huyền Thoại (S)',
    summary: 'Mở khóa quỹ đạo elip kép, vi hạt sao nổi và viền vàng tinh tú.',
  },
  6: {
    title: 'Bậc 6 · Quang Phổ Thần Thoại (SS)',
    summary: 'Thêm quỹ đạo vệ tinh xoay ngược chiều và phản quang đa sắc tinh tế.',
  },
  7: {
    title: 'Bậc 7 · Vương Quyền Siêu Việt (SSS)',
    summary: 'Đỉnh cao vương miện Siêu Việt, vòng tinh tú 6 điểm và ấn chương VII độc bản.',
  },
};
