import type {
  BackgroundItem,
  BackgroundMode,
  ClickEffectBurst,
  ClickEffectItem,
  CursorTrailItem,
  CursorTrailStyle,
  Rarity,
  TaskEffectItem,
  TaskEffectPattern,
  UiEffectItem,
  UiEffectType,
} from './types';
import type { AnimatedThemeItem } from './wasmCatalog';

// =========================================================================
// MetaLearn AI v8.0 — Authoritative Pure-TS Rich Visual Shop Catalog
// Guarantees >= 24 genuinely distinct items per visual category immediately
// on Frame 1 (even before async WASM completes) & matches Track 1 Rust IDs!
// =========================================================================

export type BackgroundSceneId =
  | 'morning_mist'
  | 'forest_fireflies'
  | 'ocean_waves'
  | 'aurora_silk'
  | 'kyoto_sakura'
  | 'spiral_galaxy'
  | 'meteor_shower'
  | 'lotus_moonpond'
  | 'bamboo_mist'
  | 'candle_library'
  | 'alpine_snow'
  | 'coral_ocean'
  | 'phoenix_sunset'
  | 'lofi_rain_window'
  | 'amber_nebula'
  | 'golden_eclipse'
  | 'crystal_prism'
  | 'lightning_dragon'
  | 'black_dragon_sovereign'
  | 'ancient_starmap'
  | 'lavender_wind'
  | 'emerald_waterfall'
  | 'optical_horizon'
  | 'autumn_maple'
  | 'transcendent_cosmos';

export interface BackgroundV8Item extends BackgroundItem {
  scene: BackgroundSceneId;
}

function bg(
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  price: number,
  mode: BackgroundMode,
  scene: BackgroundSceneId,
  palette: [string, string, string],
  density = 0.8,
  speed = 0.9,
): BackgroundV8Item {
  return {
    id,
    name,
    description,
    category: 'backgrounds',
    rarity,
    price,
    scene,
    config: { mode, palette, density, speed, opacity: 0.78 },
  };
}

/**
 * 25 Genuinely Distinct Animated Backgrounds (`Hình nền động`) matching ALL Track 1 Rust Backend IDs.
 */
export const V8_BACKGROUNDS_CATALOG: readonly BackgroundV8Item[] = [
  bg('bg_luoi_suong_mai', 'Lưới Sương Mai', 'Làn sương sớm thanh khiết trôi nhẹ cùng ánh sáng bình minh học thuật.', 'common', 0, 'mesh', 'morning_mist', ['#E0F2FE', '#38BDF8', '#818CF8'], 0.65, 0.7),
  bg('bg_dom_dom_dai_ngan', 'Đom Đóm Đại Ngàn', 'Ánh đom đóm vàng ấm lập lòe giữa tán rừng đêm yên tĩnh giúp tập trung sâu.', 'common', 0, 'fireflies', 'forest_fireflies', ['#064E3B', '#FACC15', '#34D399'], 0.78, 0.75),
  bg('bg_song_bien_em_dem', 'Sóng Biển Êm Đềm', 'Những lớp sóng đại dương uốn lượn êm dịu phản chiếu ánh trăng bạc.', 'common', 0, 'waves', 'ocean_waves', ['#0369A1', '#38BDF8', '#99F6E4'], 0.85, 0.85),
  bg('bg_cuc_quang_bac_au', 'Cực Quang Bắc Âu', 'Dải lụa cực quang xanh ngọc và tím lam bồng bềnh giữa bầu trời phương Bắc.', 'rare', 240, 'aurora', 'aurora_silk', ['#064E3B', '#10B981', '#38BDF8'], 0.88, 0.82),
  bg('bg_vuon_anh_dao_kyoto', 'Vườn Anh Đào Kyoto', 'Cánh hoa anh đào hồng phấn chao nghiêng trong gió xuân thanh tịnh.', 'rare', 320, 'sakura', 'kyoto_sakura', ['#4A1D2F', '#F472B6', '#FDE2E4'], 0.82, 0.78),
  bg('bg_thien_ha_xoay_vo_tan', 'Thiên Hà Xoáy Vô Tận', 'Hai nhánh xoắn ốc ngân hà quay chậm với hàng trăm tinh tú rực rỡ.', 'legendary', 1380, 'nebula', 'spiral_galaxy', ['#07091C', '#6366F1', '#22D3EE'], 0.92, 0.85),
  bg('bg_mua_sao_bang_chi_ton', 'Mưa Sao Băng Chí Tôn', 'Những vệt sao băng rực sáng xẹt ngang bầu trời đêm đầy cảm hứng.', 'epic', 780, 'meteors', 'meteor_shower', ['#090D24', '#FACC15', '#38BDF8'], 0.88, 1.05),
  bg('bg_ho_sen_trang_ram', 'Hồ Sen Trăng Rằm', 'Gợn nước hồ sen đêm trăng tròn thanh bình tỏa hương sắc tĩnh lặng.', 'rare', 360, 'waves', 'lotus_moonpond', ['#0B1D2E', '#F472B6', '#FDE68A'], 0.76, 0.72),
  bg('bg_rung_truc_suong_mu', 'Rừng Trúc Sương Mù', 'Bóng trúc xanh ngọc ẩn hiện trong màn sương mờ và làn gió núi.', 'rare', 290, 'fireflies', 'bamboo_mist', ['#063B2C', '#10B981', '#A7F3D0'], 0.74, 0.7),
  bg('bg_thu_vien_anh_nen', 'Thư Viện Ánh Nến', 'Hạt bụi ánh sáng ấm áp lơ lửng quanh không gian đọc sách cổ điển.', 'rare', 340, 'embers', 'candle_library', ['#1C140E', '#F59E0B', '#FDE68A'], 0.72, 0.65),
  bg('bg_dinh_tuyet_ngan_ha', 'Đỉnh Tuyết Ngân Hà', 'Bông tuyết pha lê rơi nhẹ dưới nền trời đêm đầy sao trên đỉnh núi cao.', 'rare', 310, 'snow', 'alpine_snow', ['#0C1930', '#BAE6FD', '#FFFFFF'], 0.85, 0.76),
  bg('bg_dai_duong_san_ho', 'Đại Dương San Hô', 'Luồng ánh sáng khúc xạ lung linh và bong bóng ngọc lam dưới rạn san hô.', 'epic', 640, 'bubbles', 'coral_ocean', ['#062C43', '#06B6D4', '#FB7185'], 0.86, 0.82),
  bg('bg_hoang_hon_phuong_hoang', 'Hoàng Hôn Phượng Hoàng', 'Mây chiều rực lửa cam vàng cùng lông vũ ánh sáng bay lên trời cao.', 'epic', 860, 'embers', 'phoenix_sunset', ['#3B0A18', '#F97316', '#FDE047'], 0.9, 0.95),
  bg('bg_mua_pho_dem_lofi', 'Mưa Phố Đêm Lo-Fi', 'Mưa nghiêng qua ô cửa kính hòa quyện ánh đèn bokeh ấm áp dễ tập trung.', 'rare', 380, 'matrix', 'lofi_rain_window', ['#0E1324', '#38BDF8', '#F59E0B'], 0.84, 0.92),
  bg('bg_tinh_van_ho_phach', 'Tinh Vân Hổ Phách', 'Đám mây tinh vân vàng hổ phách và tím sẫm cuộn xoáy đầy chiều sâu.', 'epic', 920, 'nebula', 'amber_nebula', ['#1A0F1F', '#F59E0B', '#A855F7'], 0.88, 0.8),
  bg('bg_nhat_thuc_hoang_kim', 'Nhật Thực Hoàng Kim', 'Vầng nhật thực toàn phần tỏa hào quang vàng rực trên nền đá obsidian.', 'legendary', 1580, 'aurora', 'golden_eclipse', ['#08080C', '#D4AF37', '#FEF08A'], 0.92, 0.88),
  bg('bg_lang_kinh_pha_le', 'Lăng Kính Pha Lê', 'Các mặt cắt pha lê trong suốt khúc xạ ánh sáng cầu vồng mềm mại.', 'epic', 980, 'prism', 'crystal_prism', ['#0F172A', '#38BDF8', '#F472B6'], 0.85, 0.86),
  bg('bg_loi_dien_thanh_long', 'Lôi Điện Thanh Long', 'Hồ quang sét xanh lam mạnh mẽ bùng nổ khí thế chinh phục điểm tuyệt đối.', 'legendary', 1680, 'neural', 'lightning_dragon', ['#061326', '#06B6D4', '#A855F7'], 0.94, 1.1),
  bg('bg_hac_long_chi_ton', 'Hắc Long Chí Tôn', 'Làn sóng năng lượng Hắc Long obsidian kết hợp tàn lửa vàng hoàng kim.', 'supreme', 2650, 'embers', 'black_dragon_sovereign', ['#07070A', '#D4AF37', '#DC2626'], 0.98, 1.0),
  bg('bg_ban_do_sao_co', 'Bản Đồ Sao Cổ Đại', 'Mạng lưới chòm sao thiên văn kết nối bằng đường chỉ vàng chính xác.', 'epic', 740, 'neural', 'ancient_starmap', ['#0A1024', '#FBBF24', '#60A5FA'], 0.82, 0.72),
  bg('bg_doi_oai_huong_gio', 'Đồi Oải Hương Gió Mát', 'Làn sóng sắc tím oải hương uốn lượn nhẹ nhàng dưới nắng chiều dịu.', 'common', 180, 'waves', 'lavender_wind', ['#2E1065', '#A78BFA', '#F5D0FE'], 0.78, 0.76),
  bg('bg_thac_ngoc_luc_bao', 'Thác Ngọc Lục Bảo', 'Dòng thác ánh sáng ngọc lục bảo tuôn chảy kèm màn sương mát lành.', 'epic', 720, 'bubbles', 'emerald_waterfall', ['#022C22', '#10B981', '#5EEAD4'], 0.86, 0.9),
  bg('bg_chan_troi_quang_hoc', 'Chân Trời Quang Học', 'Dải quang phổ chuyển sắc mượt mà như bình minh trên đỉnh tầng bình lưu.', 'legendary', 1420, 'aurora', 'optical_horizon', ['#0B1026', '#EC4899', '#22D3EE'], 0.9, 0.88),
  bg('bg_rung_phong_mua_thu', 'Rừng Phong Mùa Thu', 'Lá phong đỏ cam chao lượn trong chiều thu vàng ấm áp đầy thi vị.', 'rare', 350, 'sakura', 'autumn_maple', ['#2A110C', '#EA580C', '#FBBF24'], 0.84, 0.8),
  bg('bg_vu_tru_sieu_viet_sss', 'Vũ Trụ Siêu Việt SSS', 'Kỳ quan vũ trụ đa tầng kết hợp thiên hà xoắn ốc, cực quang và mưa sao băng.', 'supreme', 2980, 'starfield', 'transcendent_cosmos', ['#050714', '#FACC15', '#38BDF8'], 1.0, 1.08),
];

export const LEGACY_BACKGROUND_ALIASES: Readonly<Record<string, string>> = {
  bg_dom_dom_cat_tien: 'bg_dom_dom_dai_ngan',
  bg_song_bien_em: 'bg_song_bien_em_dem',
  bg_hoa_anh_dao_kyoto: 'bg_vuon_anh_dao_kyoto',
  bg_thien_ha_xoay: 'bg_thien_ha_xoay_vo_tan',
  bg_song_bien_dem: 'bg_song_bien_em_dem',
  bg_hoa_anh_dao: 'bg_vuon_anh_dao_kyoto',
  bg_cuc_quang_bac_cuc: 'bg_cuc_quang_bac_au',
  bg_thu_vien_co_dien: 'bg_thu_vien_anh_nen',
  bg_hac_long_hoa_diem: 'bg_hac_long_chi_ton',
  bg_tinh_van_ngan_ha: 'bg_thien_ha_xoay_vo_tan',
  bg_rung_dom_dom: 'bg_dom_dom_dai_ngan',
  bg_hoang_hon_san_truong: 'bg_hoang_hon_phuong_hoang',
};

// =========================================================================
// 24+ Genuinely Distinct Animated Themes (`Hiệu ứng nền`)
// =========================================================================
function animTheme(
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  price: number,
  mode: BackgroundMode,
  palette: [string, string, string],
  density = 0.78,
  speed = 0.9,
): AnimatedThemeItem {
  return {
    id,
    name,
    description,
    category: 'animated_themes',
    rarity,
    price,
    config: {
      mode,
      palette,
      density,
      speed,
      opacity: 0.75,
      reducedMotionFallback: `linear-gradient(135deg, ${palette[0]}44, ${palette[1]}28, ${palette[2]}22)`,
    },
  };
}

export const V8_ANIMATED_THEMES_CATALOG: readonly AnimatedThemeItem[] = [
  animTheme('anim_theme_sao_dem_tinh_lang', 'Sao Đêm Tĩnh Lặng', 'Bầu trời sao lấp lánh nhẹ nhàng nâng cao sự tập trung ban đêm.', 'common', 0, 'starfield', ['#090E1E', '#93C5FD', '#E0F2FE'], 0.72, 0.7),
  animTheme('anim_theme_cuc_quang_song', 'Cực Quang Sóng', 'Dải sóng cực quang chuyển màu mượt mà không gây mỏi mắt.', 'rare', 360, 'aurora', ['#064E3B', '#10B981', '#38BDF8'], 0.82, 0.85),
  animTheme('anim_theme_hoa_anh_dao_bay', 'Hoa Anh Đào Bay', 'Cánh hoa anh đào lướt nhẹ theo gió tạo không gian học thư thái.', 'epic', 680, 'sakura', ['#4A1D2F', '#F472B6', '#FBCFE8'], 0.8, 0.8),
  animTheme('anim_theme_cyber_matrix', 'Dòng Chảy Mã Số Cyber', 'Dòng ký tự năng lượng xanh ngọc chuyển động tinh tế sau nền.', 'epic', 720, 'matrix', ['#041A18', '#10B981', '#06B6D4'], 0.84, 0.95),
  animTheme('anim_theme_tinh_van_xoay', 'Tinh Vân Xoay', 'Vòng xoáy tinh vân tím xanh đa tầng sâu lắng và kỳ ảo.', 'legendary', 1450, 'nebula', ['#0B0A22', '#6366F1', '#C084FC'], 0.9, 0.86),
  animTheme('anim_theme_luong_tu_da_chieu', 'Lượng Tử Đa Chiều', 'Mạng lượng tử phát sáng kết nối liên tục tạo cảm hứng khoa học.', 'mythic', 2400, 'neural', ['#071226', '#22D3EE', '#A855F7'], 0.95, 1.0),
  animTheme('v6_anim_hac_long_chi_ton', 'Lãnh Địa Hắc Long Chí Tôn', 'Hào quang rồng đen quyền uy kết hợp tia sáng hoàng kim rực rỡ.', 'supreme', 3600, 'embers', ['#07070A', '#D4AF37', '#DC2626'], 0.96, 1.02),
  animTheme('at_p2_ngan_ha_01', 'Chuyển Động Ngân Hà Sâu', 'Hạt ánh sao tầng sâu xoay nhịp nhàng quanh không gian làm bài.', 'common', 115, 'starfield', ['#0A0E24', '#6366F1', '#38BDF8'], 0.72, 0.75),
  animTheme('at_p2_muc_tau_02', 'Sóng Mực Cổ Điển', 'Gợn mực ánh vàng đồng dịu êm chuẩn phong cách học viện cổ điển.', 'common', 130, 'mesh', ['#1A1510', '#D97706', '#FDE68A'], 0.7, 0.68),
  animTheme('at_p2_laser_xanh_03', 'Quét Laser Xanh Điện', 'Ánh sáng lam điện chuyển động sắc nét đầy năng lượng công nghệ.', 'common', 145, 'prism', ['#071824', '#06B6D4', '#38BDF8'], 0.78, 0.92),
  animTheme('at_p2_thao_nguyen_04', 'Gió Thảo Nguyên Xanh', 'Sóng gió xanh mát mang cảm giác trong lành cho phiên học dài.', 'common', 160, 'fireflies', ['#063B27', '#22C55E', '#BEF264'], 0.74, 0.74),
  animTheme('at_p2_ngoc_trai_05', 'Ánh Ngọc Trai Tối Giản', 'Độ tương phản tinh khiết với vầng sáng ngọc trai nhẹ dịu.', 'common', 175, 'bubbles', ['#1E293B', '#E2E8F0', '#93C5FD'], 0.68, 0.66),
  animTheme('at_p2_anh_dao_06', 'Gió Xuân Anh Đào', 'Hạt phấn hoa hồng sáng nhẹ nhàng lướt ngang màn hình.', 'rare', 280, 'sakura', ['#3B1228', '#FB7185', '#FDE2E4'], 0.8, 0.8),
  animTheme('at_p2_vuc_tham_07', 'Thủy Triều Vực Thẳm', 'Sóng biển tầng sâu chuyển nhịp chậm giúp hạ nhiệt căng thẳng.', 'rare', 305, 'waves', ['#03192E', '#0284C7', '#2DD4BF'], 0.84, 0.82),
  animTheme('at_p2_mat_troi_moc_08', 'Bình Minh Rạng Đông', 'Tia sáng mặt trời mọc ấm áp tiếp năng lượng cho buổi học sớm.', 'rare', 330, 'aurora', ['#2C1110', '#FB923C', '#FDE047'], 0.82, 0.8),
  animTheme('at_p2_thach_anh_09', 'Lăng Kính Thạch Anh Tím', 'Phản chiếu ánh sáng thạch anh đa diện mềm mại.', 'rare', 355, 'prism', ['#1D1136', '#A855F7', '#38BDF8'], 0.84, 0.84),
  animTheme('at_p2_bang_tuyet_10', 'Tuyết Rơi Đêm Đông', 'Tinh thể tuyết lặng lẽ rơi giữa bầu trời đêm xanh thẫm.', 'rare', 380, 'snow', ['#0B172A', '#BAE6FD', '#F8FAFC'], 0.82, 0.76),
  animTheme('at_p2_sao_bang_11', 'Vệt Sao Băng Đêm', 'Những đường sao băng sáng nhẹ vẽ ngang chân trời học thuật.', 'epic', 620, 'meteors', ['#0B1026', '#FACC15', '#818CF8'], 0.88, 1.0),
  animTheme('at_p2_hoa_sen_12', 'Hồ Sen Ánh Bạc', 'Gợn nước tròn đồng tâm dịu mắt trên mặt hồ trăng sáng.', 'epic', 660, 'waves', ['#0D2130', '#F472B6', '#67E8F9'], 0.8, 0.75),
  animTheme('at_p2_phuong_hoang_13', 'Tàn Lửa Phượng Hoàng', 'Tàn lửa hoàng kim bay bổng khơi dậy tinh thần chinh phục.', 'epic', 740, 'embers', ['#2B0A10', '#F97316', '#FACC15'], 0.9, 0.94),
  animTheme('at_p2_to_ong_14', 'Mạng Lưới Tổ Ong Số', 'Lưới tổ ong phát sáng tinh gọn đậm chất khoa học kỹ thuật.', 'epic', 780, 'honeycomb', ['#081426', '#0EA5E9', '#6366F1'], 0.85, 0.86),
  animTheme('at_p2_hoang_kim_15', 'Vương Miện Hoàng Kim', 'Ánh bụi vàng sang trọng lơ lửng trên nền nhung đen cổ điển.', 'legendary', 1320, 'embers', ['#14100A', '#D4AF37', '#FEF08A'], 0.92, 0.88),
  animTheme('at_p2_sieu_tan_tinh_16', 'Siêu Tân Tinh Cầu Vồng', 'Ánh sáng đa sắc vũ trụ lan tỏa rực rỡ nhưng vẫn đảm bảo độ đọc.', 'legendary', 1520, 'nebula', ['#09071A', '#EC4899', '#22D3EE'], 0.94, 0.96),
  animTheme('at_p2_khoi_nguyen_17', 'Khởi Nguyên Vũ Trụ', 'Hào quang nguyên thủy kết hợp sao băng và tinh vân đa chiều.', 'mythic', 2250, 'starfield', ['#050814', '#FACC15', '#A855F7'], 0.98, 1.04),
];

// =========================================================================
// 24+ Genuinely Distinct UI Effects (`Hiệu ứng giao diện`) — matches Rust IDs
// =========================================================================
function uiFx(
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  price: number,
  effectType: UiEffectType,
  primary: string,
  secondary: string,
  glowAlpha = 0.45,
  borderWidth = 1.5,
  speed = 1.0,
): UiEffectItem {
  return {
    id,
    name,
    description,
    category: 'ui_effects',
    rarity,
    price,
    config: { effectType, primary, secondary, glowAlpha, borderWidth, speed },
  };
}

export const V8_UI_EFFECTS_CATALOG: readonly UiEffectItem[] = [
  uiFx('ui_tinh_gon_mac_dinh', 'Tinh Gọn Thanh Lịch', 'Khung thẻ sắc nét tối giản, tập trung tối đa vào nội dung bài học.', 'common', 0, 'magnetic-wave', '#3B82F6', '#93C5FD', 0.28, 1, 0.9),
  uiFx('ui_kinh_suong_mai', 'Kính Sương Mai', 'Hiệu ứng kính mờ sương mai nhẹ nhàng làm nổi bật từng khối kiến thức.', 'common', 0, 'glass-refract', '#38BDF8', '#E0F2FE', 0.35, 1, 0.9),
  uiFx('ui_vien_muc_co_dien', 'Viền Mực Học Thuật', 'Đường nét viền mực cổ điển đầy bản sắc sách giáo khoa tinh hoa.', 'common', 0, 'ink-frame', '#334155', '#94A3B8', 0.32, 1.5, 0.85),
  uiFx('ui_anh_xanh_bien', 'Ánh Xanh Đại Dương', 'Viền ánh lam đại dương dịu mát phản hồi khi di chuột.', 'common', 70, 'neon-edge', '#0EA5E9', '#38BDF8', 0.38, 1.2, 0.95),
  uiFx('ui_anh_la_cat_tien', 'Sắc Lá Cát Tiên', 'Vầng sáng xanh lục bảo tự nhiên mềm mại quanh các thẻ bài học.', 'common', 80, 'aurora-card', '#10B981', '#34D399', 0.36, 1.2, 0.9),
  uiFx('ui_ho_phach_am', 'Hổ Phách Ấm Áp', 'Hào quang hổ phách vàng ấm giảm chói khi ôn tập buổi tối.', 'common', 90, 'pulse-aura', '#F59E0B', '#FDE68A', 0.38, 1.2, 0.85),
  uiFx('ui_song_tu_nhe', 'Sóng Từ Thanh Nhẹ', 'Hiệu ứng nâng thẻ từ trường êm ái mỗi khi bạn đưa chuột qua.', 'common', 100, 'magnetic-wave', '#6366F1', '#818CF8', 0.4, 1.2, 1.0),
  uiFx('ui_nghieng_nhe_3d', 'Thẻ Nổi Khối 3D Nhẹ', 'Nghiêng phối cảnh 3D mượt mà tạo cảm giác tương tác vật lý.', 'common', 140, 'tilt-3d', '#0284C7', '#67E8F9', 0.4, 1.2, 1.0),
  uiFx('ui_bong_rgb_mem', 'Bóng Sắc Mềm Mại', 'Bóng đổ song sắc dịu nhẹ giúp giao diện giàu chiều sâu.', 'common', 160, 'rgb-shadow', '#6366F1', '#EC4899', 0.42, 1.2, 0.95),
  uiFx('ui_vien_neon_lam', 'Viền Neon Lam Điện', 'Viền ánh sáng neon lam điện sắc sảo dành cho giao diện tối.', 'rare', 240, 'neon-edge', '#06B6D4', '#3B82F6', 0.52, 1.5, 1.05),
  uiFx('ui_cuc_quang_the', 'Thẻ Cực Quang Mờ', 'Dải màu cực quang chuyển động uyển chuyển trên bề mặt thẻ.', 'rare', 260, 'aurora-card', '#10B981', '#38BDF8', 0.5, 1.4, 1.0),
  uiFx('ui_khung_hud_so', 'Khung Điều Khiển Số', 'Bốn góc đo đạc kiểu màn hình điều khiển khoa học công nghệ.', 'rare', 280, 'scifi-hud', '#22D3EE', '#6366F1', 0.52, 1.5, 1.1),
  uiFx('ui_anh_kim_tuyet', 'Ánh Kim Tuyến Bạc', 'Vệt ánh sáng kim loại bạc lướt qua các nút hành động chính.', 'rare', 300, 'glitter-sheen', '#CBD5E1', '#FFFFFF', 0.5, 1.4, 1.05),
  uiFx('ui_bong_rgb_song', 'Bóng Đổ Quang Phổ', 'Quầng bóng hai cực lam-tím sống động dưới mỗi thẻ nội dung.', 'rare', 320, 'rgb-shadow', '#38BDF8', '#A855F7', 0.54, 1.5, 1.1),
  uiFx('ui_kinh_bang_cuc', 'Kính Băng Bắc Cực', 'Bề mặt kính pha lê băng giá phản xạ ánh sáng thanh khiết.', 'rare', 400, 'glass-refract', '#67E8F9', '#BAE6FD', 0.54, 1.5, 1.0),
  uiFx('ui_quet_radar_xanh', 'Tia Quét Radar Xanh', 'Đường tia sáng quét nhịp nhàng qua bề mặt thẻ đầy công nghệ.', 'rare', 420, 'cyber-scan', '#00F5D4', '#06B6D4', 0.55, 1.5, 1.1),
  uiFx('ui_conic_cyberpunk', 'Viền Xoay Cyberpunk', 'Viền năng lượng hồng-lam tương phản mạnh phong cách tương lai.', 'epic', 650, 'conic-border', '#EC4899', '#00F5D4', 0.62, 1.8, 1.2),
  uiFx('ui_la_vang_hoang_gia', 'Lá Vàng Hoàng Gia', 'Ánh kim vàng hoàng gia lướt sáng sang trọng trên nút bấm & khung thẻ.', 'epic', 760, 'glitter-sheen', '#D4AF37', '#FEF08A', 0.62, 1.8, 1.15),
  uiFx('ui_lang_kinh_cau_vong', 'Lăng Kính Cầu Vồng', 'Lớp ánh sáng lăng kính đổi sắc mượt mà theo chuyển động.', 'epic', 820, 'prism-foil', '#06B6D4', '#F472B6', 0.64, 1.8, 1.15),
  uiFx('ui_quet_luong_tu', 'Tia Quét Lượng Tử', 'Sóng quét quang tử tím-lam sắc bén mang đậm chất học viện tương lai.', 'epic', 1000, 'cyber-scan', '#A855F7', '#38BDF8', 0.65, 1.8, 1.25),
  uiFx('ui_conic_thai_duong', 'Vòng Năng Lượng Mặt Trời', 'Hào quang mặt trời vàng rực bao bọc mọi khung học tập.', 'legendary', 1350, 'conic-border', '#F59E0B', '#F97316', 0.72, 2.0, 1.3),
  uiFx('ui_prism_bach_kim', 'Phản Quang Bạch Kim', 'Bề mặt bạch kim phản quang đa sắc đẳng cấp cao thủ.', 'legendary', 1450, 'prism-foil', '#E2E8F0', '#38BDF8', 0.72, 2.0, 1.25),
  uiFx('ui_nhip_tho_phuong_hoang', 'Nhịp Thở Phượng Hoàng', 'Hào quang phượng hoàng thở nhịp ấm áp quanh giao diện.', 'legendary', 2050, 'pulse-aura', '#EF4444', '#FACC15', 0.76, 2.0, 1.3),
  uiFx('ui_aurora_toi_thuong', 'Hào Quang MetaLearn Tối Thượng', 'Đỉnh cao hiệu ứng giao diện kết hợp viền quang phổ và hào quang siêu việt.', 'mythic', 2500, 'conic-border', '#FACC15', '#38BDF8', 0.85, 2.2, 1.4),
];

// =========================================================================
// 24+ Genuinely Distinct Cursor Trails (`Vệt con trỏ`) — matches Rust IDs
// =========================================================================
function trail(
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  price: number,
  style: CursorTrailStyle,
  colors: string[],
  size = 5,
  lifeMs = 520,
  gravity = 8,
  glow = 0.7,
): CursorTrailItem {
  return {
    id,
    name,
    description,
    category: 'cursor_trails',
    rarity,
    price,
    config: { style, colors, size, lifeMs, gravity, glow },
  };
}

export const V8_CURSOR_TRAILS_CATALOG: readonly CursorTrailItem[] = [
  trail('trail_bui_sao_xanh', 'Bụi Sao Thanh Lịch', 'Hạt bụi sao xanh lam lấp lánh nhẹ theo mỗi chuyển động con trỏ.', 'common', 0, 'dust', ['#38BDF8', '#818CF8', '#E0F2FE'], 4.5, 480, 4, 0.65),
  trail('trail_dai_lua_lam', 'Dải Lụa Lam Ngọc', 'Dải lụa ánh sáng mượt mà uốn lượn theo đường di chuột.', 'common', 0, 'ribbon', ['#0EA5E9', '#22D3EE', '#6366F1'], 5, 500, 0, 0.7),
  trail('trail_bong_bong_nhe', 'Bong Bóng Sương Mai', 'Những giọt bong bóng trong suốt bay lên nhẹ nhàng từ con trỏ.', 'common', 0, 'bubbles', ['#38BDF8', '#BAE6FD', '#FFFFFF'], 5.2, 560, -18, 0.55),
  trail('trail_canh_dao_nhe', 'Cánh Đào Bay Nhẹ', 'Cánh hoa anh đào xoay nhẹ rơi theo vệt tay di chuyển.', 'common', 60, 'petals', ['#F472B6', '#FBCFE8', '#FB7185'], 5.5, 620, 26, 0.5),
  trail('trail_muc_but_may', 'Nét Mực Bút Máy', 'Vệt mực xanh học thuật thanh thoát như nét bút trên trang giấy.', 'common', 70, 'ink', ['#1D4ED8', '#3B82F6', '#93C5FD'], 4.5, 460, 6, 0.4),
  trail('trail_la_rung_cat_tien', 'Hạt Nắng Rừng Xanh', 'Đốm sáng xanh lục ấm áp như ánh nắng xuyên qua tán lá.', 'common', 80, 'sparkles', ['#10B981', '#A3E635', '#FEF08A'], 4.8, 520, -4, 0.7),
  trail('trail_pixel_xanh_ngoc', 'Điểm Ảnh Cổ Điển', 'Những khối pixel xanh ngọc vui mắt mang cảm hứng trò chơi cổ điển.', 'common', 100, 'pixels', ['#14B8A6', '#22D3EE', '#A7F3D0'], 5, 480, 12, 0.55),
  trail('trail_tia_sang_vang', 'Tia Lấp Lánh Vàng', 'Ánh sao vàng mảnh lóe sáng mỗi khi bạn thao tác nhanh.', 'common', 110, 'sparkles', ['#F59E0B', '#FDE047', '#FEF9C3'], 5, 520, 4, 0.78),
  trail('trail_vong_song_bac', 'Vòng Sóng Bạc Mảnh', 'Những vòng tròn ánh bạc lan tỏa đều đặn dọc đường con trỏ.', 'common', 120, 'rings', ['#CBD5E1', '#94A3B8', '#F8FAFC'], 5.5, 540, 0, 0.6),
  trail('trail_sao_choi_xanh', 'Sao Chổi Lam Nhỏ', 'Đuôi sao chổi xanh dương sắc nét kéo dài theo vận tốc tay.', 'common', 130, 'comet', ['#2563EB', '#38BDF8', '#FFFFFF'], 5.4, 520, 2, 0.8),
  trail('trail_dai_lua_neon', 'Dải Lụa Neon Lam Hồng', 'Dải ánh sáng neon song sắc bùng nổ cá tính hiện đại.', 'rare', 230, 'ribbon', ['#EC4899', '#06B6D4', '#A855F7'], 5.8, 560, 0, 0.88),
  trail('trail_plasma_tim', 'Dòng Plasma Thạch Anh', 'Năng lượng plasma tím lam chuyển động liên hồi đầy mê hoặc.', 'rare', 250, 'plasma', ['#A855F7', '#C084FC', '#38BDF8'], 5.8, 580, 0, 0.85),
  trail('trail_sao_choi_vang', 'Sao Chổi Hoàng Kim', 'Ngôi sao chổi vàng rực để lại đuôi bụi sao lấp lánh.', 'rare', 270, 'comet', ['#F59E0B', '#FACC15', '#FFFFFF'], 6, 600, 4, 0.9),
  trail('trail_hoa_anh_dao_bay', 'Mưa Cánh Anh Đào', 'Cơn mưa cánh hoa anh đào hồng thắm xoay tròn theo con trỏ.', 'rare', 290, 'petals', ['#EC4899', '#F472B6', '#FDE2E4'], 6.2, 660, 28, 0.65),
  trail('trail_so_nhi_phan_cyber', 'Mã Nguồn Điện Quang', 'Chuỗi xung số điện quang sắc lẹm đậm chất kỹ sư tương lai.', 'rare', 330, 'binary', ['#00F5D4', '#10B981', '#38BDF8'], 5.2, 520, 14, 0.78),
  trail('trail_long_vu_phuong_hoang', 'Lông Vũ Phượng Hoàng', 'Lông vũ ánh lửa đỏ vàng bay bổng kiêu hãnh sau mỗi cú lia chuột.', 'rare', 410, 'feathers', ['#EF4444', '#F97316', '#FDE047'], 6.4, 680, 16, 0.85),
  trail('trail_lang_kinh_ruby', 'Mảnh Lăng Kính Ruby', 'Mảnh pha lê hồng ngọc sắc cạnh phản chiếu ánh sáng rực rỡ.', 'rare', 430, 'prism', ['#E11D48', '#FB7185', '#FDE047'], 6, 560, 10, 0.86),
  trail('trail_dai_lua_cuc_quang', 'Dải Lụa Cực Quang', 'Dải cực quang chuyển sắc mượt mà như bầu trời Bắc Cực.', 'epic', 650, 'ribbon', ['#10B981', '#38BDF8', '#A855F7'], 6.5, 640, 0, 0.92),
  trail('trail_plasma_cyberpunk', 'Dòng Plasma Cyberpunk', 'Tia plasma hồng-xanh tốc độ cao đầy uy lực công nghệ.', 'epic', 710, 'plasma', ['#F43F5E', '#00F5D4', '#6366F1'], 6.5, 600, 0, 0.94),
  trail('trail_sao_choi_tinh_van', 'Sao Chổi Tinh Vân', 'Vệt sao chổi ngân hà tím chàm kéo theo bụi tinh tú.', 'epic', 770, 'comet', ['#6366F1', '#C084FC', '#22D3EE'], 6.8, 660, 0, 0.95),
  trail('trail_vong_xoay_luong_tu', 'Vòng Sóng Lượng Tử', 'Chuỗi vòng lượng tử đồng tâm thu phóng nhịp nhàng.', 'epic', 1070, 'rings', ['#22D3EE', '#818CF8', '#E879F9'], 6.8, 620, 0, 0.92),
  trail('trail_lang_kinh_kim_cuong', 'Vệt Kim Cương Đa Diện', 'Mảnh kim cương phản quang cầu vồng sang trọng bậc nhất.', 'legendary', 1680, 'prism', ['#FACC15', '#38BDF8', '#EC4899'], 7.2, 680, 6, 0.98),
  trail('trail_dai_lua_vo_cuc', 'Dải Lụa Vô Cực', 'Dải năng lượng vô cực đổi sắc liên tục đầy huyền ảo.', 'mythic', 2250, 'ribbon', ['#FACC15', '#38BDF8', '#A855F7'], 7.5, 720, 0, 1.0),
  trail('trail_long_phuong_meta', 'Cánh Sáng MetaLearn Tối Thượng', 'Đôi cánh ánh sáng hoàng kim rực rỡ dành cho học giả Siêu Việt.', 'mythic', 2500, 'feathers', ['#D4AF37', '#FDE047', '#38BDF8'], 7.8, 760, 8, 1.0),
];

// =========================================================================
// 24+ Genuinely Distinct Click Effects (`Bấm chạm`) — matches Rust IDs
// =========================================================================
function clickFx(
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  price: number,
  burst: ClickEffectBurst,
  colors: string[],
  count = 10,
  radius = 44,
  lifeMs = 500,
): ClickEffectItem {
  return {
    id,
    name,
    description,
    category: 'click_effects',
    rarity,
    price,
    config: { burst, colors, count, radius, lifeMs },
  };
}

export const V8_CLICK_EFFECTS_CATALOG: readonly ClickEffectItem[] = [
  clickFx('click_vong_song_xanh', 'Sóng Chạm Thanh Lịch', 'Vòng sóng xanh lam lan nhẹ tạo phản hồi bấm chạm tinh tế.', 'common', 0, 'energy_ring', ['#38BDF8', '#6366F1', '#BAE6FD'], 8, 42, 460),
  clickFx('click_radar_nhe', 'Tín Hiệu Radar Nhẹ', 'Xung radar đồng tâm gọn gàng mỗi lần chạm màn hình.', 'common', 0, 'radar', ['#0EA5E9', '#22D3EE', '#93C5FD'], 8, 44, 480),
  clickFx('click_canh_hoa_dao', 'Cánh Hoa Nở Khẽ', 'Cánh hoa đào bung nở nhẹ nhàng quanh điểm chạm.', 'common', 0, 'petals', ['#F472B6', '#FBCFE8', '#FB7185'], 10, 46, 520),
  clickFx('click_giay_mau_vui', 'Pháo Giấy Tí Hon', 'Mảnh pháo giấy đa sắc bung vui mắt tạo hứng khởi học tập.', 'common', 60, 'confetti', ['#38BDF8', '#FACC15', '#F472B6'], 12, 48, 520),
  clickFx('click_song_am_bac_ha', 'Sóng Âm Bạc Hà', 'Vòng sóng âm màu xanh bạc hà dịu mát mỗi khi nhấn.', 'common', 70, 'soundwave', ['#10B981', '#5EEAD4', '#A7F3D0'], 9, 44, 480),
  clickFx('click_giot_muc_xanh', 'Giọt Mực Học Đường', 'Hiệu ứng chấm mực xanh tinh tế như nét chấm bút học thuật.', 'common', 80, 'ink_splash', ['#2563EB', '#60A5FA', '#BFDBFE'], 10, 40, 460),
  clickFx('click_trai_tim_hong', 'Nhịp Tim Dịu Dàng', 'Những tia sáng hồng ấm áp lan tỏa năng lượng tích cực.', 'common', 90, 'hearts', ['#FB7185', '#F472B6', '#FFE4E6'], 9, 46, 520),
  clickFx('click_pha_le_nho', 'Tia Pha Lê Mảnh', 'Mảnh pha lê trong suốt tỏa đều quanh điểm nhấn.', 'common', 100, 'crystal', ['#38BDF8', '#E0F2FE', '#818CF8'], 10, 48, 500),
  clickFx('click_sen_no_nhe', 'Búp Sen Khai Nở', 'Bông sen ánh ngọc nở khẽ rồi tan mượt sau mỗi chạm.', 'common', 110, 'lotus', ['#F472B6', '#FDE68A', '#34D399'], 10, 48, 540),
  clickFx('click_luc_giac_so', 'Xung Lục Giác Số', 'Vòng lục giác công nghệ bung mở sắc sảo tại điểm chạm.', 'common', 120, 'shock_hex', ['#06B6D4', '#3B82F6', '#A5F3FC'], 10, 48, 480),
  clickFx('click_tia_lua_nho', 'Tia Lửa Ấm Áp', 'Đốm lửa cam vàng bật sáng năng động theo mỗi cú chạm.', 'common', 130, 'fire_sparks', ['#F97316', '#FACC15', '#FEF08A'], 11, 46, 480),
  clickFx('click_tia_set_ngan', 'Tia Chớp Tức Thì', 'Tia chớp lam sáng lóe nhanh tạo cảm giác phản hồi tức thời.', 'common', 140, 'lightning', ['#38BDF8', '#818CF8', '#FFFFFF'], 10, 50, 440),
  clickFx('click_pha_le_thach_anh', 'Nổ Pha Lê Thạch Anh', 'Mảnh thạch anh tím-lam bung tỏa lấp lánh sắc nét.', 'rare', 230, 'crystal', ['#A855F7', '#38BDF8', '#F5D0FE'], 12, 54, 540),
  clickFx('click_set_neon_lam', 'Sét Neon Điện Quang', 'Tia sét điện quang xanh tím cực ngầu tại mọi điểm bấm.', 'rare', 250, 'lightning', ['#00F5D4', '#6366F1', '#EC4899'], 12, 56, 480),
  clickFx('click_hoa_anh_dao_ro', 'Bung Cánh Anh Đào', 'Chùm cánh hoa anh đào nở rộ theo vòng xoáy gió xuân.', 'rare', 270, 'petals', ['#EC4899', '#F9A8D4', '#FFFFFF'], 14, 56, 580),
  clickFx('click_luc_giac_cyber', 'Lục Giác Điện Tử', 'Lục giác kép neon phát xung công nghệ cao.', 'rare', 310, 'shock_hex', ['#EC4899', '#06B6D4', '#FDE047'], 12, 56, 520),
  clickFx('click_tia_lua_phuong_hoang', 'Tia Lửa Phượng Hoàng', 'Bùng phát tia lửa phượng hoàng vàng đỏ đầy nhiệt huyết.', 'rare', 350, 'fire_sparks', ['#DC2626', '#F97316', '#FDE047'], 14, 56, 540),
  clickFx('click_vong_cuc_quang', 'Vòng Năng Lượng Cực Quang', 'Vòng năng lượng cực quang xanh ngọc-tím tỏa sáng rực rỡ.', 'rare', 490, 'energy_ring', ['#10B981', '#38BDF8', '#A855F7'], 12, 58, 560),
  clickFx('click_nova_ngan_ha', 'Siêu Tân Tinh Tí Hon', 'Vụ nổ sao ngân hà thu nhỏ lóe sáng ngay đầu ngón tay.', 'epic', 660, 'nova', ['#6366F1', '#22D3EE', '#FACC15'], 15, 62, 580),
  clickFx('click_pha_le_cau_vong', 'Vỡ Pha Lê Cầu Vồng', 'Mảnh pha lê tán sắc cầu vồng tỏa đều 360 độ.', 'epic', 840, 'crystal', ['#F43F5E', '#FACC15', '#38BDF8'], 16, 62, 600),
  clickFx('click_hex_luong_tu', 'Xung Lục Giác Lượng Tử', 'Hai lớp lục giác lượng tử xoay ngược chiều khi chạm.', 'epic', 900, 'shock_hex', ['#22D3EE', '#A855F7', '#F472B6'], 14, 64, 560),
  clickFx('click_nova_hoang_kim', 'Vụ Nổ Hoàng Kim', 'Ánh nổ vàng hoàng kim uy quyền tôn vinh từng thao tác.', 'legendary', 1380, 'nova', ['#D4AF37', '#FDE047', '#F97316'], 18, 68, 620),
  clickFx('click_set_thien_ha', 'Thiên Lôi Ngân Hà', 'Tia lôi điện ngân hà phóng tỏa mạnh mẽ đầy ấn tượng.', 'legendary', 1480, 'lightning', ['#38BDF8', '#C084FC', '#FACC15'], 18, 70, 560),
  clickFx('click_meta_toi_thuong', 'Xung Chạm MetaLearn Tối Thượng', 'Siêu tân tinh quang phổ độc bản phát sáng đỉnh cao khi chạm.', 'mythic', 2500, 'nova', ['#FACC15', '#38BDF8', '#EC4899'], 22, 76, 680),
];

// =========================================================================
// 24+ Genuinely Distinct Task Completion Effects (`Hoàn thành bài thi`)
// =========================================================================
function taskFx(
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  price: number,
  pattern: TaskEffectPattern,
  colors: string[],
  count = 26,
  screenShake = false,
  durationMs = 1100,
): TaskEffectItem {
  return {
    id,
    name,
    description,
    category: 'task_effects',
    rarity,
    price,
    config: { pattern, colors, count, screenShake, durationMs },
  };
}

export const V8_TASK_EFFECTS_CATALOG: readonly TaskEffectItem[] = [
  taskFx('task_phao_giay_vui', 'Pháo Giấy Chiến Thắng', 'Mưa pháo giấy rực rỡ ăn mừng mỗi lần hoàn thành chặng học.', 'common', 0, 'confetti_cannon', ['#38BDF8', '#FACC15', '#EC4899'], 24, false, 1000),
  taskFx('task_sao_bung_no', 'Bùng Nổ Ánh Sao', 'Chùm ánh sao 4 cánh tỏa sáng chúc mừng kết quả ấn tượng.', 'common', 0, 'starburst', ['#6366F1', '#38BDF8', '#FEF08A'], 24, false, 1000),
  taskFx('task_song_xung_xanh', 'Sóng Lan Tỏa Xanh', 'Sóng năng lượng xanh ngọc lan tỏa dịu mắt toàn màn hình.', 'common', 0, 'shockwave', ['#0EA5E9', '#22D3EE', '#99F6E4'], 20, false, 950),
  taskFx('task_dai_ruy_bang_xuan', 'Dải Ruy Băng Lễ Hội', 'Dải ruy băng bay lượn tạo không khí lễ hội khi hoàn thành bài.', 'common', 70, 'ribbons', ['#F472B6', '#FACC15', '#34D399'], 24, false, 1050),
  taskFx('task_phao_hoa_nho', 'Pháo Hoa Đêm Hè', 'Chùm pháo hoa tươi sáng nở rộ giữa màn hình chúc mừng.', 'common', 80, 'fireworks', ['#F59E0B', '#38BDF8', '#F472B6'], 26, false, 1100),
  taskFx('task_mua_xu_dong', 'Cơn Mưa Xu Thưởng', 'Đồng xu ánh vàng tung bay hứng khởi khi nhận thưởng MLC.', 'common', 90, 'coin_rain', ['#FACC15', '#F59E0B', '#FEF08A'], 24, false, 1050),
  taskFx('task_buom_xanh_bay', 'Đàn Bướm Ngọc Bay', 'Những cánh bướm ánh ngọc tung bay nhẹ nhàng đầy thi vị.', 'common', 100, 'butterflies', ['#2DD4BF', '#38BDF8', '#A7F3D0'], 22, false, 1150),
  taskFx('task_tia_set_xanh', 'Tia Sét Phản Xạ', 'Ánh chớp xanh lam ăn mừng tốc độ giải đề thần tốc.', 'common', 110, 'lightning', ['#06B6D4', '#818CF8', '#FFFFFF'], 22, false, 900),
  taskFx('task_vong_ma_phap_lam', 'Vòng Tròn Tri Thức', 'Vòng tròn hình học phát sáng biểu trưng cho tri thức vững vàng.', 'common', 120, 'magic_circle', ['#3B82F6', '#38BDF8', '#E0F2FE'], 24, false, 1100),
  taskFx('task_long_vu_vang', 'Lông Vũ Ban Mai', 'Lông vũ ánh sáng vàng nhẹ rơi êm ái khi hoàn tất mục tiêu.', 'common', 160, 'phoenix_feathers', ['#FBBF24', '#FDE68A', '#FFFFFF'], 24, false, 1150),
  taskFx('task_phao_hoa_da_sac', 'Pháo Hoa Đa Sắc', 'Loạt pháo hoa đa tầng rực rỡ thắp sáng bảng điểm.', 'rare', 240, 'fireworks', ['#EC4899', '#38BDF8', '#FACC15'], 30, false, 1200),
  taskFx('task_set_dien_tim', 'Sấm Sét Điện Quang', 'Chùm sét điện quang tím lam khuấy động chiến thắng.', 'rare', 260, 'lightning', ['#A855F7', '#22D3EE', '#FFFFFF'], 28, true, 1050),
  taskFx('task_buom_anh_dao', 'Bướm Hoa Anh Đào', 'Đàn bướm sắc hồng anh đào bay lượn quanh kết quả xuất sắc.', 'rare', 280, 'butterflies', ['#F472B6', '#FBCFE8', '#FDE047'], 28, false, 1200),
  taskFx('task_mua_xu_hoang_kim', 'Mưa Xu Hoàng Kim', 'Cơn mưa đồng xu hoàng kim lấp lánh ăn mừng cột mốc lớn.', 'rare', 300, 'coin_rain', ['#D4AF37', '#FACC15', '#FEF08A'], 32, false, 1250),
  taskFx('task_vong_ma_phap_vang', 'Pháp Trận Hoàng Kim', 'Vòng tròn thiên văn hoàng kim xoay rực rỡ khi hoàn thành.', 'rare', 340, 'magic_circle', ['#F59E0B', '#FDE047', '#F97316'], 30, false, 1250),
  taskFx('task_xoay_ngan_ha', 'Vòng Xoáy Ngân Hà', 'Cơn lốc tinh tú ngân hà hội tụ và bung sáng tuyệt đẹp.', 'rare', 400, 'vortex', ['#6366F1', '#22D3EE', '#C084FC'], 32, false, 1250),
  taskFx('task_dai_phao_hoa_tet', 'Đại Pháo Hoa Giao Thừa', 'Màn pháo hoa vàng đỏ tưng bừng chúc mừng thành tích đỉnh cao.', 'epic', 660, 'fireworks', ['#EF4444', '#FACC15', '#F97316'], 36, true, 1350),
  taskFx('task_nhat_chem_luong_tu', 'Nhát Chém Lượng Tử', 'Tia sáng lượng tử xé màn đêm mở ra bảng điểm hoàn hảo.', 'epic', 900, 'energy_slash', ['#00F5D4', '#6366F1', '#EC4899'], 34, true, 1150),
  taskFx('task_phap_tran_thien_van', 'Pháp Trận Thiên Văn', 'Biểu đồ thiên văn đa vòng xoay rực sáng đầy uy lực học thuật.', 'epic', 960, 'magic_circle', ['#38BDF8', '#A855F7', '#FACC15'], 36, false, 1350),
  taskFx('task_phuong_hoang_tai_sinh', 'Phượng Hoàng Tái Sinh', 'Đôi cánh lửa và lông vũ phượng hoàng bùng cháy rực rỡ.', 'epic', 1020, 'phoenix_feathers', ['#DC2626', '#F97316', '#FDE047'], 38, true, 1350),
  taskFx('task_vo_kim_cuong_da_sac', 'Vỡ Kim Cương Đa Sắc', 'Vụ nổ lăng kính kim cương tỏa ánh sáng đa sắc tuyệt mỹ.', 'epic', 1200, 'prism_shatter', ['#38BDF8', '#EC4899', '#FACC15'], 38, false, 1300),
  taskFx('task_sieu_tan_tinh_hoang_kim', 'Siêu Tân Tinh Hoàng Kim', 'Vụ nổ siêu tân tinh ánh vàng lan tỏa hào quang thủ khoa.', 'legendary', 1480, 'starburst', ['#D4AF37', '#FDE047', '#38BDF8'], 42, true, 1450),
  taskFx('task_mua_sao_bang_thien_ha', 'Thác Sao Băng Thiên Hà', 'Cả bầu trời sao băng đổ xuống chúc mừng chiến thắng.', 'legendary', 1880, 'meteor_shower', ['#FACC15', '#38BDF8', '#C084FC'], 44, true, 1500),
  taskFx('task_khai_hoan_meta_toi_thuong', 'Khải Hoàn MetaLearn Tối Thượng', 'Đại tiệc ánh sáng Siêu Việt kết hợp sóng quang phổ và mưa tinh tú.', 'mythic', 2500, 'prism_shatter', ['#FACC15', '#38BDF8', '#EC4899'], 50, true, 1600),
];

export const V8_BACKGROUND_MAP: ReadonlyMap<string, BackgroundV8Item> = new Map(
  V8_BACKGROUNDS_CATALOG.map((item) => [item.id, item]),
);

export function resolveV8BackgroundById(rawId?: string | null): BackgroundV8Item | undefined {
  if (!rawId) return undefined;
  const key = rawId.trim().toLowerCase();
  if (!key || key === 'bg_none' || key === 'none') return undefined;
  const direct = V8_BACKGROUND_MAP.get(key);
  if (direct) return direct;
  const aliased = LEGACY_BACKGROUND_ALIASES[key];
  return aliased ? V8_BACKGROUND_MAP.get(aliased) : undefined;
}
