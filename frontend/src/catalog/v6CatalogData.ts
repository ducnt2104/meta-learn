import type { Rarity } from './types';

export interface ThemeComboPackItemRef {
  slot: 'background' | 'avatar_frame' | 'banner' | 'title' | 'chat_bubble' | 'bgm_pack' | 'theme';
  slotLabel: string;
  itemId: string;
  itemName: string;
}

export interface ThemeComboPack {
  id: string;
  name: string;
  tagline: string;
  description: string;
  rarity: Rarity;
  price_mlc: number;
  price_mld: number;
  original_price_mlc: number;
  discount_percent: number;
  colors: [string, string, string];
  vfx_preset: string;
  beat_sync_ready: boolean;
  items: ThemeComboPackItemRef[];
  /** Flat item ID list used for ownership detection and 1-click bundle equip */
  item_ids: string[];
}

export interface VoicePackCatalogItem {
  id: string;
  name: string;
  persona: string;
  languageLabel: string;
  description: string;
  sampleLine: string;
  rarity: Rarity;
  price: number;
  price_mld?: number;
  colors: [string, string, string];
  free: boolean;
}

export interface LimitedShopShowcaseItem {
  id: string;
  name: string;
  description: string;
  category: 'limited';
  underlying_category:
    | 'avatars'
    | 'avatar_frames'
    | 'banners'
    | 'titles'
    | 'badges'
    | 'backgrounds'
    | 'animated_themes'
    | 'chat_bubbles'
    | 'pets'
    | 'ui_effects';
  rarity: 'supreme' | 'limited';
  price: number;
  price_mld: number;
  colors: [string, string, string];
  vfx_preset: string;
  stock_total: number;
  stock_remaining: number;
  sale_ends_at: string;
}

export const V6_VOICE_PACKS: VoicePackCatalogItem[] = [
  {
    id: 'voice_vi_hoaimy',
    name: 'Giọng Nữ truyền cảm (Hoài My)',
    persona: 'Nữ miền Bắc · Tự nhiên',
    languageLabel: 'Tiếng Việt',
    description: 'Giọng đọc truyền cảm, nhịp độ rõ ràng cho bài giảng, đọc đề và giải thích AI.',
    sampleLine: 'Xin chào! Cùng MetaLearn AI chinh phục mục tiêu học tập hôm nay nhé.',
    rarity: 'common',
    price: 0,
    colors: ['#0EA5E9', '#6366F1', '#38BDF8'],
    free: true,
  },
  {
    id: 'voice_vi_namminh',
    name: 'Giọng Nam ấm áp (Nam Minh)',
    persona: 'Nam trầm ấm · Dễ nghe',
    languageLabel: 'Tiếng Việt',
    description: 'Âm sắc ấm áp, điềm tĩnh giúp tập trung sâu khi ôn tập môn tự nhiên và xã hội.',
    sampleLine: 'Chào bạn, hãy hít thở sâu và bắt đầu phiên tập trung thật hiệu quả nào.',
    rarity: 'common',
    price: 0,
    colors: ['#1E3A8A', '#0284C7', '#67E8F9'],
    free: true,
  },
  {
    id: 'voice_vi_tutor',
    name: 'Giọng Trợ giảng năng động',
    persona: 'Trợ giảng nhiệt huyết · Tươi sáng',
    languageLabel: 'Tiếng Việt',
    description: 'Nhịp điệu năng động, nhấn nhá sinh động truyền năng lượng tích cực mỗi khi chữa bài sai.',
    sampleLine: 'Tuyệt vời lắm! Hãy chú ý bước biến đổi mấu chốt này để đạt điểm tối đa nhé!',
    rarity: 'epic',
    price: 320,
    colors: ['#7C3AED', '#EC4899', '#F472B6'],
    free: false,
  },
  {
    id: 'voice_vi_calm',
    name: 'Giọng Đọc sâu thư viện',
    persona: 'Trầm tĩnh · Thư thái',
    languageLabel: 'Tiếng Việt',
    description: 'Tiết tấu chậm rãi, êm dịu như không gian thư viện đêm giúp ghi nhớ kiến thức bền lâu.',
    sampleLine: 'Từng kiến thức nhỏ tích lũy mỗi ngày sẽ tạo nên bước nhảy vọt lớn trong kỳ thi.',
    rarity: 'legendary',
    price: 480,
    price_mld: 2,
    colors: ['#0F766E', '#14B8A6', '#99F6E4'],
    free: false,
  },
  {
    id: 'voice_en_aria',
    name: 'Giọng Anh-Mỹ chuẩn (Aria)',
    persona: 'Bản xứ Anh-Mỹ · Sắc nét',
    languageLabel: 'Tiếng Anh',
    description: 'Phát âm Anh-Mỹ tự nhiên chuẩn xác, lý tưởng cho luyện nghe, từ vựng và phát âm IELTS.',
    sampleLine: 'Welcome back! Let us master new vocabulary and sharpen your listening skills today.',
    rarity: 'common',
    price: 0,
    colors: ['#2563EB', '#38BDF8', '#93C5FD'],
    free: true,
  },
  {
    id: 'voice_en_guy',
    name: 'Giọng Anh-Mỹ học thuật (Guy)',
    persona: 'Giảng viên học thuật · Chuẩn mực',
    languageLabel: 'Tiếng Anh',
    description: 'Giọng nam bản xứ mạch lạc phong cách bài giảng đại học cho luyện đề tiếng Anh nâng cao.',
    sampleLine: 'Focus on the core reasoning behind each answer choice to build lasting mastery.',
    rarity: 'epic',
    price: 360,
    colors: ['#312E81', '#818CF8', '#C084FC'],
    free: false,
  },
];

export const V6_THEME_COMBO_PACKS: ThemeComboPack[] = [
  {
    id: 'combo_ngan_ha_vo_cuc',
    name: 'Ngân Hà Vô Cực',
    tagline: 'Du hành giữa biển tinh vân & ánh sao đa tầng',
    description:
      'Trọn bộ không gian vũ trụ đồng bộ từ nền tinh vân, khung hành tinh xoay, ảnh bìa dải ngân hà đến nhạc nền tập trung sâu.',
    rarity: 'supreme',
    price_mlc: 1450,
    price_mld: 6,
    original_price_mlc: 2250,
    discount_percent: 35,
    colors: ['#0F172A', '#6366F1', '#22D3EE'],
    vfx_preset: 'nebula_swirl',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_tinh_van_ngan_ha', itemName: 'Tinh Vân Ngân Hà' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_hanh_tinh_xoay', itemName: 'Khung Hành Tinh Xoay' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_tinh_van_vu_tru', itemName: 'Ảnh Bìa Tinh Vân' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_nha_du_hanh_sao', itemName: 'Nhà Du Hành Sao' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_ngan_ha_tim', itemName: 'Khung Chat Ngân Hà' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_deep_space_focus', itemName: 'Không Gian Vũ Trụ Sâu' },
    ],
    item_ids: [
      'bg_tinh_van_ngan_ha',
      'frame_hanh_tinh_xoay',
      'banner_tinh_van_vu_tru',
      'title_nha_du_hanh_sao',
      'bubble_ngan_ha_tim',
      'bgm_deep_space_focus',
    ],
  },
  {
    id: 'combo_cyberpunk_tokyo_2099',
    name: 'Cyberpunk Tokyo 2099',
    tagline: 'Ánh đèn Neon tương lai & nhịp điện tử sắc bén',
    description:
      'Gói phong cách đô thị tương lai đầy năng lượng với lưới ánh sáng Neon, khung nhiễu ánh sáng, danh hiệu công nghệ và nhạc Synthwave.',
    rarity: 'mythic',
    price_mlc: 1280,
    price_mld: 4,
    original_price_mlc: 1950,
    discount_percent: 34,
    colors: ['#09061A', '#EC4899', '#00F5D4'],
    vfx_preset: 'cyberpunk_glitch',
    beat_sync_ready: true,
    items: [
      { slot: 'theme', slotLabel: 'Chủ đề ứng dụng', itemId: 'theme:cyberpunk', itemName: 'Chủ đề Cyberpunk Neon' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_cyber_holo', itemName: 'Khung Tương Lai Neon' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_luoi_tuong_lai', itemName: 'Lưới Tương Lai 2099' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_chien_binh_so', itemName: 'Chiến Binh Công Nghệ' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_neon_synth', itemName: 'Khung Chat Neon' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_synthwave_night', itemName: 'Đêm Synthwave Tập Trung' },
    ],
    item_ids: [
      'theme:cyberpunk',
      'frame_cyber_holo',
      'banner_luoi_tuong_lai',
      'title_chien_binh_so',
      'bubble_neon_synth',
      'bgm_synthwave_night',
    ],
  },
  {
    id: 'combo_thu_vien_hoang_gia',
    name: 'Thư Viện Hoàng Gia',
    tagline: 'Sang trọng cổ điển, vàng kim & tiếng đàn dương cầm',
    description:
      'Không gian học thuật quyền quý với họa tiết ánh vàng, khung vương miện cổ điển, ảnh bìa thư viện cổ và giai điệu Piano êm ái.',
    rarity: 'legendary',
    price_mlc: 980,
    price_mld: 2,
    original_price_mlc: 1480,
    discount_percent: 34,
    colors: ['#1E1B18', '#D97706', '#FDE68A'],
    vfx_preset: 'royal_filigree',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_thu_vien_co_dien', itemName: 'Thư Viện Ánh Nến' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_hoang_kim', itemName: 'Khung Vàng Hoàng Gia' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_thu_vien_am_ap', itemName: 'Bìa Thư Viện Cổ Điển' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_hoc_gia_hoang_gia', itemName: 'Học Giả Hoàng Gia' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_hoang_kim', itemName: 'Khung Chat Hoàng Kim' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_piano_co_dien', itemName: 'Piano Thư Viện Cổ' },
    ],
    item_ids: [
      'bg_thu_vien_co_dien',
      'frame_hoang_kim',
      'banner_thu_vien_am_ap',
      'title_hoc_gia_hoang_gia',
      'bubble_hoang_kim',
      'bgm_piano_co_dien',
    ],
  },
  {
    id: 'combo_hoa_anh_dao_mua_thi',
    name: 'Hoa Anh Đào Mùa Thi',
    tagline: 'Cánh hoa rơi nhẹ nhàng, thanh tịnh & tràn đầy hy vọng',
    description:
      'Mang sắc xuân dịu ngọt vào bàn học với cánh anh đào bay lả tả, khung hoa hồng phấn, khung chat ngọt ngào và âm thanh gió xuân.',
    rarity: 'legendary',
    price_mlc: 920,
    price_mld: 2,
    original_price_mlc: 1380,
    discount_percent: 33,
    colors: ['#4A1D2F', '#F472B6', '#FDE2E4'],
    vfx_preset: 'sakura_petals',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_hoa_anh_dao', itemName: 'Mưa Hoa Anh Đào' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_vong_anh_dao', itemName: 'Vòng Hoa Anh Đào' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_sac_xuan_sakura', itemName: 'Sắc Xuân Anh Đào' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_mua_thi_ruc_ro', itemName: 'Mùa Thi Rực Rỡ' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_anh_dao_phan', itemName: 'Khung Chat Anh Đào' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_sakura_breeze', itemName: 'Gió Xuân Anh Đào' },
    ],
    item_ids: [
      'bg_hoa_anh_dao',
      'frame_vong_anh_dao',
      'banner_sac_xuan_sakura',
      'title_mua_thi_ruc_ro',
      'bubble_anh_dao_phan',
      'bgm_sakura_breeze',
    ],
  },
  {
    id: 'combo_hac_long_chi_ton',
    name: 'Hắc Long Chí Tôn',
    tagline: 'Uy quyền tối thượng với tàn lửa đỏ rực & sấm sét đen',
    description:
      'Bộ sưu tập Chí tôn uy nghi dành cho cao thủ đứng đầu bảng vàng — kết hợp hào quang Hắc Long, khung sấm sét và khí thế hùng tráng.',
    rarity: 'supreme',
    price_mlc: 1680,
    price_mld: 8,
    original_price_mlc: 2600,
    discount_percent: 35,
    colors: ['#12080E', '#DC2626', '#FACC15'],
    vfx_preset: 'dragon_ember',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_hac_long_hoa_diem', itemName: 'Hắc Long Hỏa Diệm' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_hac_long_chi_ton', itemName: 'Khung Hắc Long' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_long_van_hoang_kim', itemName: 'Long Vân Hoàng Kim' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_ba_chu_bang_vang', itemName: 'Bá Chủ Bảng Vàng' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_hac_long_lua', itemName: 'Khung Chat Long Hỏa' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_epic_exam_march', itemName: 'Hành Khúc Chinh Phục' },
    ],
    item_ids: [
      'bg_hac_long_hoa_diem',
      'frame_hac_long_chi_ton',
      'banner_long_van_hoang_kim',
      'title_ba_chu_bang_vang',
      'bubble_hac_long_lua',
      'bgm_epic_exam_march',
    ],
  },
  {
    id: 'combo_cuc_quang_bac_cuc',
    name: 'Cực Quang Bắc Cực',
    tagline: 'Dải lụa ánh sáng xanh ngọc bồng bềnh giữa trời đêm',
    description:
      'Tái hiện vẻ đẹp kỳ diệu của bầu trời Bắc Cực với dải cực quang chuyển sắc mượt mà, khung băng tinh khiết và âm thanh không gian dịu mát.',
    rarity: 'mythic',
    price_mlc: 1180,
    price_mld: 4,
    original_price_mlc: 1800,
    discount_percent: 34,
    colors: ['#061326', '#10B981', '#38BDF8'],
    vfx_preset: 'aurora_ribbons',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_cuc_quang_bac_cuc', itemName: 'Cực Quang Phương Bắc' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_cuc_quang_ngoc', itemName: 'Khung Cực Quang Ngọc' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_dai_cuc_quang', itemName: 'Dải Lụa Cực Quang' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_nguoi_san_cuc_quang', itemName: 'Người Săn Cực Quang' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_cuc_quang', itemName: 'Khung Chat Cực Quang' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_aurora_pad', itemName: 'Khúc Hát Cực Quang' },
    ],
    item_ids: [
      'bg_cuc_quang_bac_cuc',
      'frame_cuc_quang_ngoc',
      'banner_dai_cuc_quang',
      'title_nguoi_san_cuc_quang',
      'bubble_cuc_quang',
      'bgm_aurora_pad',
    ],
  },
  {
    id: 'combo_dai_duong_sau_tham',
    name: 'Đại Dương Sâu Thẳm',
    tagline: 'Sóng nước trong veo, ánh sáng khúc xạ & bình yên sâu lắng',
    description:
      'Đắm chìm trong đại dương xanh thẳm giúp hạ nhiệt căng thẳng trước kỳ thi, đồng bộ hiệu ứng sóng nước, khung san hô ánh sáng và tiếng sóng vỗ.',
    rarity: 'epic',
    price_mlc: 780,
    price_mld: 0,
    original_price_mlc: 1180,
    discount_percent: 34,
    colors: ['#06203A', '#0EA5E9', '#2DD4BF'],
    vfx_preset: 'ocean_caustics',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_song_bien_dem', itemName: 'Đại Dương Ánh Sáng' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_song_thuy_trieu', itemName: 'Khung Sóng Thủy Triều' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_bien_xanh_vo_tan', itemName: 'Biển Xanh Vô Tận' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_thuy_thu_tri_thuc', itemName: 'Thủy Thủ Tri Thức' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_pha_le_bien', itemName: 'Khung Chat Biển Sâu' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_ocean_calm', itemName: 'Sóng Biển Dịu Êm' },
    ],
    item_ids: [
      'bg_song_bien_dem',
      'frame_song_thuy_trieu',
      'banner_bien_xanh_vo_tan',
      'title_thuy_thu_tri_thuc',
      'bubble_pha_le_bien',
      'bgm_ocean_calm',
    ],
  },
  {
    id: 'combo_rung_suong_mai',
    name: 'Rừng Sương Mai',
    tagline: 'Sương sớm tinh khôi, đom đóm xanh & cảm hứng tự nhiên',
    description:
      'Tái tạo hơi thở khu rừng ban mai trong lành với đom đóm lấp lánh, khung lá ngọc và âm thanh thiên nhiên giúp học lâu không mỏi mắt.',
    rarity: 'epic',
    price_mlc: 740,
    price_mld: 0,
    original_price_mlc: 1120,
    discount_percent: 34,
    colors: ['#064E3B', '#10B981', '#A3E635'],
    vfx_preset: 'firefly_meadow',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_rung_dom_dom', itemName: 'Rừng Đom Đóm Mai' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_la_ngoc_rung', itemName: 'Khung Lá Ngọc' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_tan_rung_xanh', itemName: 'Tán Rừng Sương Mai' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_nguoi_giu_rung_xanh', itemName: 'Người Giữ Khu Vườn' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_bac_ha_mat', itemName: 'Khung Chat Bạc Hà' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_forest_morning', itemName: 'Rừng Sớm Ban Mai' },
    ],
    item_ids: [
      'bg_rung_dom_dom',
      'frame_la_ngoc_rung',
      'banner_tan_rung_xanh',
      'title_nguoi_giu_rung_xanh',
      'bubble_bac_ha_mat',
      'bgm_forest_morning',
    ],
  },
  {
    id: 'combo_lua_phuong_hoang',
    name: 'Lửa Phượng Hoàng',
    tagline: 'Bùng cháy ý chí tái sinh & đôi cánh hoàng kim rực rỡ',
    description:
      'Thắp sáng ngọn lửa quyết tâm với đôi cánh phượng hoàng chuyển động quanh avatar, tàn lửa bay bổng và hào quang rực cháy trên mọi bảng xếp hạng.',
    rarity: 'mythic',
    price_mlc: 1320,
    price_mld: 5,
    original_price_mlc: 2020,
    discount_percent: 35,
    colors: ['#450A0A', '#F97316', '#FDE047'],
    vfx_preset: 'phoenix_flames',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_tan_lua_phuong_hoang', itemName: 'Tàn Lửa Phượng Hoàng' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_canh_phuong_hoang', itemName: 'Đôi Cánh Phượng Hoàng' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_phuong_hoang_tai_sinh', itemName: 'Phượng Hoàng Tái Sinh' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_ngon_lua_bat_diet', itemName: 'Ngọn Lửa Bất Diệt' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_hoa_diem_vang', itemName: 'Khung Chat Hỏa Diệm' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_phoenix_rise', itemName: 'Khúc Nhạc Phượng Hoàng' },
    ],
    item_ids: [
      'bg_tan_lua_phuong_hoang',
      'frame_canh_phuong_hoang',
      'banner_phuong_hoang_tai_sinh',
      'title_ngon_lua_bat_diet',
      'bubble_hoa_diem_vang',
      'bgm_phoenix_rise',
    ],
  },
  {
    id: 'combo_lang_kinh_luong_tu',
    name: 'Lăng Kính Lượng Tử',
    tagline: 'Tán sắc cầu vồng pha lê & ánh sáng đa chiều sắc nét',
    description:
      'Gói phong cách khoa học đỉnh cao lấy cảm hứng từ lăng kính ánh sáng — tạo nên hiệu ứng cầu vồng pha lê sang trọng cho toàn bộ hồ sơ.',
    rarity: 'supreme',
    price_mlc: 1520,
    price_mld: 6,
    original_price_mlc: 2350,
    discount_percent: 35,
    colors: ['#164E63', '#67E8F9', '#C084FC'],
    vfx_preset: 'rainbow_prism',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_lang_kinh_anh_sang', itemName: 'Lăng Kính Ánh Sáng' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_lang_kinh_pha_le', itemName: 'Khung Lăng Kính Pha Lê' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_tan_sac_luong_tu', itemName: 'Tán Sắc Lượng Tử' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_kien_truc_su_anh_sang', itemName: 'Kiến Trúc Sư Ánh Sáng' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_lang_kinh_cau_vong', itemName: 'Khung Chat Cầu Vồng' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_crystal_alpha', itemName: 'Sóng Alpha Pha Lê' },
    ],
    item_ids: [
      'bg_lang_kinh_anh_sang',
      'frame_lang_kinh_pha_le',
      'banner_tan_sac_luong_tu',
      'title_kien_truc_su_anh_sang',
      'bubble_lang_kinh_cau_vong',
      'bgm_crystal_alpha',
    ],
  },
  {
    id: 'combo_hoai_niem_lofi_90s',
    name: 'Hoài Niệm Lo-fi 90s',
    tagline: 'Đĩa than cổ điển, quán cà phê mưa rơi & nhịp Lo-fi ấm',
    description:
      'Gói phong cách Lo-fi cực chill dành cho những đêm ôn bài dài: sắc tím cam hoài niệm, khung đĩa nhựa quay và tiếng mưa rơi bên cửa sổ.',
    rarity: 'legendary',
    price_mlc: 860,
    price_mld: 0,
    original_price_mlc: 1290,
    discount_percent: 33,
    colors: ['#2E1065', '#F97316', '#FDE047'],
    vfx_preset: 'vintage_vinyl',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_lofi_cua_so_mua', itemName: 'Cửa Sổ Mưa 90s' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_dia_than_lofi', itemName: 'Khung Đĩa Than Lo-fi' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_quan_cafe_dem', itemName: 'Góc Cà Phê Đêm' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_tin_do_lofi', itemName: 'Tín Đồ Lo-fi Chill' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_retro_am', itemName: 'Khung Chat Hoài Cổ' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_lofi_hoc_tap', itemName: 'Lo-fi Học Tập Cổ Điển' },
    ],
    item_ids: [
      'bg_lofi_cua_so_mua',
      'frame_dia_than_lofi',
      'banner_quan_cafe_dem',
      'title_tin_do_lofi',
      'bubble_retro_am',
      'bgm_lofi_hoc_tap',
    ],
  },
  {
    id: 'combo_hoang_hon_hoc_duong',
    name: 'Hoàng Hôn Học Đường',
    tagline: 'Ánh chiều tà ấm áp trên khung cửa lớp học tuổi thanh xuân',
    description:
      'Lưu giữ bầu không khí chiều tan trường ấm áp đầy cảm hứng với dải mây cam tím, khung ánh dương dịu nhẹ và bản nhạc học đường trong trẻo.',
    rarity: 'epic',
    price_mlc: 720,
    price_mld: 0,
    original_price_mlc: 1080,
    discount_percent: 33,
    colors: ['#4C1D95', '#FB7185', '#FDBA74'],
    vfx_preset: 'sunset_clouds',
    beat_sync_ready: true,
    items: [
      { slot: 'background', slotLabel: 'Hình nền động', itemId: 'bg_hoang_hon_san_truong', itemName: 'Hoàng Hôn Sân Trường' },
      { slot: 'avatar_frame', slotLabel: 'Khung đại diện', itemId: 'frame_anh_chieu_ta', itemName: 'Khung Ánh Chiều Tà' },
      { slot: 'banner', slotLabel: 'Ảnh bìa hồ sơ', itemId: 'banner_thanh_xuan_ruc_ro', itemName: 'Thanh Xuân Rực Rỡ' },
      { slot: 'title', slotLabel: 'Danh hiệu', itemId: 'title_hoc_sinh_uu_tu', itemName: 'Học Sinh Ưu Tú' },
      { slot: 'chat_bubble', slotLabel: 'Khung tin nhắn', itemId: 'bubble_hoang_hon_cam', itemName: 'Khung Chat Hoàng Hôn' },
      { slot: 'bgm_pack', slotLabel: 'Nhạc nền đồng bộ nhịp', itemId: 'bgm_sunset_acoustic', itemName: 'Acoustic Chiều Tan Trường' },
    ],
    item_ids: [
      'bg_hoang_hon_san_truong',
      'frame_anh_chieu_ta',
      'banner_thanh_xuan_ruc_ro',
      'title_hoc_sinh_uu_tu',
      'bubble_hoang_hon_cam',
      'bgm_sunset_acoustic',
    ],
  },
];

const DEFAULT_LIMITED_END = new Date(Date.now() + 72 * 3600 * 1000).toISOString();

export const V6_LIMITED_SHOWCASE: LimitedShopShowcaseItem[] = [
  {
    id: 'lim_v6_frame_hac_long_chi_ton',
    name: 'Khung Hắc Long Chí Tôn',
    description:
      'Phiên bản hữu hạn với hào quang Hắc Long uốn lượn và tia sét hoàng kim quanh ảnh đại diện.',
    category: 'limited',
    underlying_category: 'avatar_frames',
    rarity: 'limited',
    price: 2200,
    price_mld: 18,
    colors: ['#12080E', '#DC2626', '#FACC15'],
    vfx_preset: 'dragon_ember',
    stock_total: 50,
    stock_remaining: 50,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_theme_ngan_ha_khoi_nguyen',
    name: 'Chủ Đề Thiên Hà Khởi Nguyên',
    description:
      'Không gian vũ trụ khởi nguyên với vòng xoáy tinh vân đa tầng và dải sao băng cực hiếm.',
    category: 'limited',
    underlying_category: 'animated_themes',
    rarity: 'limited',
    price: 2600,
    price_mld: 22,
    colors: ['#050816', '#6366F1', '#22D3EE'],
    vfx_preset: 'nebula_swirl',
    stock_total: 40,
    stock_remaining: 40,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_banner_phuong_hoang_tai_sinh',
    name: 'Ảnh Bìa Phượng Hoàng Tái Sinh',
    description:
      'Ảnh bìa toàn cảnh đôi cánh Phượng Hoàng rực lửa với tro tàn ánh vàng bay lượn.',
    category: 'limited',
    underlying_category: 'banners',
    rarity: 'limited',
    price: 1900,
    price_mld: 15,
    colors: ['#450A0A', '#F97316', '#FDE047'],
    vfx_preset: 'phoenix_flames',
    stock_total: 60,
    stock_remaining: 60,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_title_chi_ton_hoc_gia',
    name: 'Danh Hiệu Chí Tôn Khai Kỷ',
    description:
      'Danh hiệu phát sáng ánh kim cương tối thượng chỉ mở bán hữu hạn theo mùa giải.',
    category: 'limited',
    underlying_category: 'titles',
    rarity: 'limited',
    price: 1800,
    price_mld: 14,
    colors: ['#F59E0B', '#EC4899', '#38BDF8'],
    vfx_preset: 'shooting_stars',
    stock_total: 75,
    stock_remaining: 75,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_pet_rong_thien_ha_omega',
    name: 'Linh Thú Rồng Thiên Hà Omega',
    description:
      'Linh thú đồng hành cấp Chí Tôn mang vầng hào quang tinh tú và biểu cảm khích lệ khi học.',
    category: 'limited',
    underlying_category: 'pets',
    rarity: 'limited',
    price: 2800,
    price_mld: 25,
    colors: ['#1E1B4B', '#F97316', '#FEF08A'],
    vfx_preset: 'celestial_wings',
    stock_total: 30,
    stock_remaining: 30,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_bubble_lang_kinh_vo_cuc',
    name: 'Khung Chat Lăng Kính Vô Cực',
    description:
      'Bong bóng tin nhắn tán sắc cầu vồng pha lê nổi bật trong mọi phòng học và trò chuyện.',
    category: 'limited',
    underlying_category: 'chat_bubbles',
    rarity: 'limited',
    price: 1600,
    price_mld: 12,
    colors: ['#164E63', '#67E8F9', '#C084FC'],
    vfx_preset: 'rainbow_prism',
    stock_total: 80,
    stock_remaining: 80,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_badge_vuong_mien_sao_bang',
    name: 'Huy Hiệu Vương Miện Sao Băng',
    description:
      'Huy hiệu vương miện đính đá sao băng lấp lánh tôn vinh những học giả xuất sắc nhất.',
    category: 'limited',
    underlying_category: 'badges',
    rarity: 'limited',
    price: 1500,
    price_mld: 10,
    colors: ['#06B6D4', '#A855F7', '#FACC15'],
    vfx_preset: 'royal_filigree',
    stock_total: 100,
    stock_remaining: 100,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
  {
    id: 'lim_v6_avatar_thien_su_anh_sang',
    name: 'Chân Dung Thiên Sứ Ánh Sáng',
    description:
      'Chân dung nghệ thuật tỏa ánh hào quang tinh khiết với vòng sáng thiên sứ chuyển động mượt.',
    category: 'limited',
    underlying_category: 'avatars',
    rarity: 'limited',
    price: 2000,
    price_mld: 16,
    colors: ['#1E1B4B', '#38BDF8', '#FEF08A'],
    vfx_preset: 'supernova_halo',
    stock_total: 60,
    stock_remaining: 60,
    sale_ends_at: DEFAULT_LIMITED_END,
  },
];
