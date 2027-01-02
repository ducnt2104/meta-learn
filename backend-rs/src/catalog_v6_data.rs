//! MetaLearn AI v6.0 Ultra — Additive Shop Catalog Expansion, 6 Neural Voice Packs,
//! 8 Limited SSS Items (with stock specs), and 12 Curated Theme Combo Packs.
//!
//! Zero legacy/Phase-2 IDs are ever modified or removed; all v6 items use unique `v6_*` / `voice_*` / `lim_v6_*` IDs
//! and carry rich procedural `vfx_preset` metadata with 100% clean Vietnamese copy.

use crate::catalog_registry::CatalogItem;
use serde::Serialize;

#[derive(Debug, Clone, Copy)]
pub struct V6ItemMeta {
    pub item: CatalogItem,
    pub price_mld: i64,
    pub vfx_preset: &'static str,
    /// For `limited` items, specifies which slot they equip into (e.g. "avatar_frames", "pets").
    pub equip_slot: Option<&'static str>,
    pub stock_total: Option<u32>,
    pub sale_duration_days: Option<i64>,
}

#[allow(clippy::too_many_arguments)]
const fn v6_item(
    id: &'static str,
    name: &'static str,
    category: &'static str,
    rarity: &'static str,
    price: i64,
    price_mld: i64,
    mega_group: &'static str,
    engine: &'static str,
    styles: &'static [&'static str],
    description: &'static str,
    vfx_preset: &'static str,
) -> V6ItemMeta {
    V6ItemMeta {
        item: CatalogItem {
            id,
            name,
            category,
            rarity,
            price,
            free: price == 0 && price_mld == 0,
            mega_group,
            engine,
            styles,
            description,
            glb_path: None,
        },
        price_mld,
        vfx_preset,
        equip_slot: None,
        stock_total: None,
        sale_duration_days: None,
    }
}

#[allow(clippy::too_many_arguments)]
const fn limited_item(
    id: &'static str,
    name: &'static str,
    equip_slot: &'static str,
    price: i64,
    price_mld: i64,
    stock_total: u32,
    sale_duration_days: i64,
    styles: &'static [&'static str],
    description: &'static str,
    vfx_preset: &'static str,
) -> V6ItemMeta {
    V6ItemMeta {
        item: CatalogItem {
            id,
            name,
            category: "limited",
            rarity: "limited",
            price,
            free: false,
            mega_group: "profile_identity",
            engine: "vfx",
            styles,
            description,
            glb_path: None,
        },
        price_mld,
        vfx_preset,
        equip_slot: Some(equip_slot),
        stock_total: Some(stock_total),
        sale_duration_days: Some(sale_duration_days),
    }
}

/// 6 Neural Voice Packs (exact IDs synchronized with `/api/audio/voices` & `/api/audio/tts`).
pub const V6_VOICE_PACKS: &[V6ItemMeta] = &[
    v6_item(
        "voice_vi_hoaimy",
        "Giọng Nữ Truyền Cảm (Hoài My)",
        "voice_packs",
        "common",
        0,
        0,
        "audio_focus",
        "webaudio",
        &["classic", "minimal"],
        "Giọng đọc nữ tiếng Việt tự nhiên, ấm áp và rõ ràng cho bài giảng và giải thích câu hỏi.",
        "voice_wave_rose",
    ),
    v6_item(
        "voice_vi_namminh",
        "Giọng Nam Ấm Áp (Nam Minh)",
        "voice_packs",
        "common",
        0,
        0,
        "audio_focus",
        "webaudio",
        &["classic", "minimal"],
        "Giọng đọc nam tiếng Việt trầm ấm, mạch lạc, phù hợp ôn luyện dài giờ.",
        "voice_wave_cobalt",
    ),
    v6_item(
        "voice_vi_calm",
        "Giọng Đọc Sâu Thư Viện",
        "voice_packs",
        "rare",
        420,
        0,
        "audio_focus",
        "webaudio",
        &["nature", "classic"],
        "Nhịp đọc chậm rãi, thư thái như không gian thư viện yên tĩnh giúp ghi nhớ kiến thức sâu.",
        "voice_wave_emerald",
    ),
    v6_item(
        "voice_vi_tutor",
        "Giọng Trợ Giảng Năng Động",
        "voice_packs",
        "epic",
        650,
        0,
        "audio_focus",
        "webaudio",
        &["anime", "fire"],
        "Giọng trợ giảng tươi vui, truyền năng lượng tích cực khi chữa đề và phân tích lỗi sai.",
        "voice_wave_amber",
    ),
    v6_item(
        "voice_en_aria",
        "Giọng Anh-Mỹ Chuẩn (Aria)",
        "voice_packs",
        "common",
        0,
        0,
        "audio_focus",
        "webaudio",
        &["minimal", "crystal"],
        "Phát âm tiếng Anh-Mỹ chuẩn tự nhiên cho môn Tiếng Anh, IELTS và thuật ngữ quốc tế.",
        "voice_wave_sky",
    ),
    v6_item(
        "voice_en_guy",
        "Giọng Anh-Mỹ Học Thuật (Guy)",
        "voice_packs",
        "legendary",
        980,
        0,
        "audio_focus",
        "webaudio",
        &["classic", "galaxy"],
        "Giọng nam Anh-Mỹ phong cách diễn giả học thuật, lý tưởng cho bài đọc hiểu chuyên sâu.",
        "voice_wave_violet",
    ),
];

/// 8 Limited SSS Items backed by real MongoDB atomic stock counters (`shop_limited_stock`).
/// v9.0 Anti-Inflation Pricing: prestige Limited items serve as high-impact MLC + MLD sinks.
pub const V6_LIMITED_ITEMS: &[V6ItemMeta] = &[
    limited_item(
        "lim_v6_frame_hac_long_chi_ton",
        "Khung Hắc Long Chí Tôn",
        "avatar_frames",
        52000,
        280,
        50,
        30,
        &["fire", "galaxy"],
        "Phiên bản hữu hạn với hào quang Hắc Long uốn lượn và tia sét hoàng kim quanh ảnh đại diện.",
        "dragon_obsidian_orbit",
    ),
    limited_item(
        "lim_v6_theme_ngan_ha_khoi_nguyen",
        "Chủ Đề Thiên Hà Khởi Nguyên",
        "animated_themes",
        62000,
        340,
        40,
        30,
        &["galaxy", "crystal"],
        "Không gian vũ trụ khởi nguyên với vòng xoáy tinh vân đa tầng và dải sao băng cực hiếm.",
        "cosmic_singularity_vortex",
    ),
    limited_item(
        "lim_v6_banner_phuong_hoang_tai_sinh",
        "Ảnh Bìa Phượng Hoàng Tái Sinh",
        "banners",
        48000,
        250,
        60,
        21,
        &["fire", "classic"],
        "Ảnh bìa toàn cảnh đôi cánh Phượng Hoàng rực lửa với tro tàn ánh vàng bay lượn.",
        "phoenix_ember_wings",
    ),
    limited_item(
        "lim_v6_title_chi_ton_hoc_gia",
        "Danh Hiệu Chí Tôn Khai Kỷ",
        "titles",
        46000,
        240,
        75,
        21,
        &["classic", "crystal"],
        "Danh hiệu phát sáng ánh kim cương tối thượng chỉ mở bán hữu hạn theo mùa giải.",
        "supreme_gold_shimmer",
    ),
    limited_item(
        "lim_v6_pet_rong_thien_ha_omega",
        "Linh Thú Rồng Thiên Hà Omega",
        "pets",
        68000,
        390,
        30,
        30,
        &["galaxy", "fire"],
        "Linh thú đồng hành cấp Chí Tôn mang vầng hào quang tinh tú và biểu cảm khích lệ khi học.",
        "celestial_dragon_aura",
    ),
    limited_item(
        "lim_v6_bubble_lang_kinh_vo_cuc",
        "Khung Chat Lăng Kính Vô Cực",
        "chat_bubbles",
        45000,
        220,
        80,
        21,
        &["crystal", "cyberpunk"],
        "Bong bóng tin nhắn tán sắc cầu vồng pha lê nổi bật trong mọi phòng học và trò chuyện.",
        "quantum_prism_refract",
    ),
    limited_item(
        "lim_v6_badge_vuong_mien_sao_bang",
        "Huy Hiệu Vương Miện Sao Băng",
        "badges",
        45000,
        220,
        100,
        14,
        &["galaxy", "classic"],
        "Huy hiệu vương miện đính đá sao băng lấp lánh tôn vinh những học giả xuất sắc nhất.",
        "meteor_crown_glint",
    ),
    limited_item(
        "lim_v6_avatar_thien_su_anh_sang",
        "Chân Dung Thiên Sứ Ánh Sáng",
        "avatars",
        50000,
        265,
        60,
        21,
        &["crystal", "anime"],
        "Chân dung nghệ thuật tỏa ánh hào quang tinh khiết với vòng sáng thiên sứ chuyển động mượt.",
        "seraphic_halo_pulse",
    ),
];

/// Additive v6.0 catalog expansion ensuring EVERY shop category has >= 50 items AND supreme (SSS) tiers.
pub const V6_EXPANSION_ITEMS: &[V6ItemMeta] = &[
    // ── ANIMATED THEMES (+24 -> 55 total) ───────────────────────────────────
    v6_item("v6_anim_ngan_ha_vo_cuc", "Ngân Hà Vô Cực", "animated_themes", "supreme", 45000, 225, "effects_fx", "vfx", &["galaxy"], "Dải ngân hà xoắn ốc đa tầng với ánh sao chuyển động theo nhịp nhạc.", "galaxy_spiral_pulse"),
    v6_item("v6_anim_cyberpunk_tokyo_2099", "Cyberpunk Tokyo 2099", "animated_themes", "supreme", 42000, 210, "effects_fx", "vfx", &["cyberpunk"], "Đô thị ánh sáng neon mưa đêm với dải phản chiếu tương lai sắc nét.", "cyber_neon_rain"),
    v6_item("v6_anim_hac_long_chi_ton", "Lãnh Địa Hắc Long Chí Tôn", "animated_themes", "supreme", 48000, 245, "effects_fx", "vfx", &["fire", "galaxy"], "Hào quang rồng đen quyền uy kết hợp tia sét hoàng kim rực rỡ.", "dragon_storm_aura"),
    v6_item("v6_anim_lang_kinh_luong_tu", "Lăng Kính Lượng Tử Vô Cực", "animated_themes", "supreme", 50000, 260, "effects_fx", "vfx", &["crystal", "cyberpunk"], "Mạng lưới ánh sáng lăng kính khúc xạ 7 sắc pha lê kỳ ảo.", "quantum_prism_field"),
    v6_item("v6_anim_thu_vien_hoang_gia", "Thư Viện Hoàng Gia Ánh Nến", "animated_themes", "legendary", 6400, 20, "effects_fx", "vfx", &["classic"], "Không gian thư viện cổ kính ấm áp với hạt bụi vàng lơ lửng dịu mắt.", "royal_candle_dust"),
    v6_item("v6_anim_anh_dao_mua_thi", "Mưa Hoa Anh Đào Mùa Thi", "animated_themes", "legendary", 6000, 18, "effects_fx", "vfx", &["anime"], "Cánh hoa anh đào rơi nhẹ nhàng trong gió xuân tiếp thêm cảm hứng ôn bài.", "sakura_petal_drift"),
    v6_item("v6_anim_cuc_quang_bac_cuc", "Cực Quang Bắc Cực Bất Tận", "animated_themes", "legendary", 6800, 22, "effects_fx", "vfx", &["ocean", "galaxy"], "Màn lụa cực quang xanh ngọc uốn lượn mềm mại trên bầu trời đêm.", "aurora_silk_wave"),
    v6_item("v6_anim_dai_duong_sau_tham", "Đại Dương Sâu Thẳm Phát Quang", "animated_themes", "legendary", 6200, 18, "effects_fx", "vfx", &["ocean"], "Dòng hải lưu dịu mát điểm xuyết sứa biển phát sáng đầy thư giãn.", "abyssal_bioluminescence"),
    v6_item("v6_anim_rung_suong_mai", "Rừng Sương Mai Đom Đóm", "animated_themes", "epic", 1950, 0, "effects_fx", "vfx", &["nature"], "Ánh nắng xuyên tán lá rừng xanh hòa cùng đom đóm lấp lánh sớm mai.", "forest_firefly_mist"),
    v6_item("v6_anim_lua_phuong_hoang", "Ngọn Lửa Phượng Hoàng Rực Cháy", "animated_themes", "mythic", 16800, 74, "effects_fx", "vfx", &["fire"], "Dòng nham thạch ánh vàng cam cuộn trào khơi dậy ý chí bứt phá.", "phoenix_flame_rise"),
    v6_item("v6_anim_lofi_90s_dem", "Cửa Sổ Hoài Niệm Lo-fi 90s", "animated_themes", "epic", 920, 0, "effects_fx", "vfx", &["retro"], "Ánh đèn vàng ấm bên cửa sổ mưa nhẹ đậm chất băng cát-xét thập niên 90.", "retro_vhs_rain"),
    v6_item("v6_anim_hoang_hon_hoc_duong", "Hoàng Hôn Sân Trường Mùa Hạ", "animated_themes", "epic", 880, 0, "effects_fx", "vfx", &["anime", "fire"], "Bầu trời cam tím dịu dàng cùng áng mây trôi trên mái trường thân quen.", "sunset_campus_clouds"),
    v6_item("v6_anim_tinh_van_hong_ngoc", "Tinh Vân Hồng Ngọc", "animated_themes", "epic", 820, 0, "effects_fx", "vfx", &["galaxy"], "Đám mây tinh vân sắc đỏ hồng lung linh giữa không gian tĩnh lặng.", "ruby_nebula_glow"),
    v6_item("v6_anim_pha_le_bang_ha", "Cung Điện Pha Lê Băng Hà", "animated_themes", "epic", 860, 0, "effects_fx", "vfx", &["crystal", "ocean"], "Tinh thể tuyết lấp lánh rơi chậm trên nền băng xanh thanh khiết.", "glacier_crystal_snow"),
    v6_item("v6_anim_may_trang_binh_minh", "Biển Mây Trắng Bình Minh", "animated_themes", "rare", 460, 0, "effects_fx", "vfx", &["minimal", "nature"], "Tầng mây bồng bềnh đón tia nắng đầu ngày mang lại sự tỉnh táo nhẹ nhàng.", "dawn_cloud_glide"),
    v6_item("v6_anim_mua_sao_bang_thang_8", "Mưa Sao Băng Tháng Tám", "animated_themes", "rare", 520, 0, "effects_fx", "vfx", &["galaxy"], "Những vệt sao băng lướt qua bầu trời đêm xanh thẳm đầy mơ mộng.", "perseid_meteor_shower"),
    v6_item("v6_anim_song_am_dien_tu", "Sóng Âm Điện Tử Synth", "animated_themes", "rare", 480, 0, "effects_fx", "vfx", &["cyberpunk", "retro"], "Đường chân trời lưới sáng nhịp nhàng đồng điệu cùng âm nhạc tập trung.", "synthwave_horizon_grid"),
    v6_item("v6_anim_vuon_thien_tre_xanh", "Vườn Thiền Rừng Trúc Xanh", "animated_themes", "rare", 440, 0, "effects_fx", "vfx", &["nature", "minimal"], "Lá trúc đung đưa trong gió nhẹ giúp tâm trí an tĩnh trước giờ thi.", "bamboo_zen_breeze"),
    v6_item("v6_anim_ho_sen_trang_ram", "Hồ Sen Đêm Trăng Rằm", "animated_themes", "epic", 790, 0, "effects_fx", "vfx", &["nature", "classic"], "Ánh trăng tròn phản chiếu mặt hồ sen gợn sóng êm đềm.", "moonlit_lotus_ripple"),
    v6_item("v6_anim_dong_ho_thien_van", "Đồng Hồ Thiên Văn Hoàng Kim", "animated_themes", "mythic", 2300, 5, "effects_fx", "vfx", &["classic", "galaxy"], "Vòng quỹ đạo hành tinh xoay chuyển chuẩn xác đầy khí chất bác học.", "astral_orrery_spin"),
    v6_item("v6_anim_la_thu_roi_nhe", "Con Đường Lá Thu Vàng", "animated_themes", "common", 210, 0, "effects_fx", "vfx", &["nature", "retro"], "Sắc lá phong vàng đỏ khẽ bay trong buổi chiều thu dịu mát.", "autumn_leaf_fall"),
    v6_item("v6_anim_giot_suong_tinh_khiet", "Giọt Sương Tinh Khiết", "animated_themes", "common", 180, 0, "effects_fx", "vfx", &["minimal", "ocean"], "Những gợn sóng tròn lan tỏa dịu mắt trên mặt nước trong suốt.", "pure_water_ripple"),
    v6_item("v6_anim_den_long_pho_co", "Đêm Đèn Lồng Phố Cổ", "animated_themes", "legendary", 1480, 0, "effects_fx", "vfx", &["fire", "classic"], "Ánh đèn lồng lung linh trôi trên dòng sông đêm đậm nét văn hóa Việt.", "lantern_river_float"),
    v6_item("v6_anim_thien_thach_kim_cuong", "Vành Đai Thiên Thạch Kim Cương", "animated_themes", "mythic", 2500, 6, "effects_fx", "vfx", &["crystal", "galaxy"], "Mưa tinh thể kim cương phản quang lấp lánh giữa quỹ đạo vũ trụ.", "diamond_asteroid_belt"),

    // ── BANNERS (+14 -> 56 total) ───────────────────────────────────────────
    v6_item("v6_ban_ngan_ha_vo_cuc", "Ảnh Bìa Ngân Hà Vô Cực", "banners", "supreme", 2900, 10, "profile_identity", "vfx", &["galaxy"], "Toàn cảnh ngân hà xoắn ốc rực sáng dành cho hồ sơ học giả dẫn đầu.", "banner_galaxy_sweep"),
    v6_item("v6_ban_cyberpunk_tokyo_2099", "Ảnh Bìa Cyberpunk Tokyo 2099", "banners", "supreme", 2800, 10, "profile_identity", "vfx", &["cyberpunk"], "Đường chân trời đô thị tương lai ánh neon xanh tím sống động.", "banner_cyber_scan"),
    v6_item("v6_ban_hac_long_chi_ton", "Ảnh Bìa Hắc Long Chí Tôn", "banners", "supreme", 3100, 12, "profile_identity", "vfx", &["fire", "galaxy"], "Khí thế Hắc Long tung cánh giữa sấm sét hoàng kim uy nghiêm.", "banner_obsidian_dragon"),
    v6_item("v6_ban_lang_kinh_luong_tu", "Ảnh Bìa Lăng Kính Lượng Tử", "banners", "supreme", 2950, 10, "profile_identity", "vfx", &["crystal", "cyberpunk"], "Khung cảnh tinh thể đa chiều phản xạ ánh sáng cầu vồng sắc sảo.", "banner_prism_refract"),
    v6_item("v6_ban_thu_vien_hoang_gia", "Ảnh Bìa Thư Viện Hoàng Gia", "banners", "legendary", 1450, 0, "profile_identity", "vfx", &["classic"], "Sảnh thư viện mái vòm cổ điển lấp lánh ánh đèn vàng sang trọng.", "banner_royal_gold"),
    v6_item("v6_ban_anh_dao_mua_thi", "Ảnh Bìa Hoa Anh Đào Mùa Thi", "banners", "epic", 820, 0, "profile_identity", "vfx", &["anime"], "Con đường rợp hoa anh đào mùa xuân dịu dàng và tràn đầy hy vọng.", "banner_sakura_breeze"),
    v6_item("v6_ban_cuc_quang_bac_cuc", "Ảnh Bìa Cực Quang Bắc Cực", "banners", "legendary", 1500, 0, "profile_identity", "vfx", &["ocean", "galaxy"], "Dải cực quang xanh lục trải dài trên dãy núi tuyết hùng vĩ.", "banner_aurora_curtain"),
    v6_item("v6_ban_dai_duong_sau_tham", "Ảnh Bìa Đại Dương Sâu Thẳm", "banners", "epic", 860, 0, "profile_identity", "vfx", &["ocean"], "Vương quốc san hô phát quang xanh thẳm dưới lòng đại dương yên bình.", "banner_deep_tide"),
    v6_item("v6_ban_rung_suong_mai", "Ảnh Bìa Rừng Sương Mai", "banners", "rare", 450, 0, "profile_identity", "vfx", &["nature"], "Rừng thông xanh mướt phủ sương trắng tinh khôi buổi sáng sớm.", "banner_forest_rays"),
    v6_item("v6_ban_lua_phuong_hoang", "Ảnh Bìa Lửa Phượng Hoàng", "banners", "mythic", 2200, 4, "profile_identity", "vfx", &["fire"], "Ánh lửa Phượng Hoàng rực cháy truyền cảm hứng chinh phục mọi đỉnh cao.", "banner_phoenix_blaze"),
    v6_item("v6_ban_lofi_90s", "Ảnh Bìa Hoài Niệm Lo-fi 90s", "banners", "rare", 420, 0, "profile_identity", "vfx", &["retro"], "Bàn học cạnh cửa sổ mưa rơi với máy cassette cổ điển đầy ấm áp.", "banner_retro_lofi"),
    v6_item("v6_ban_hoang_hon_hoc_duong", "Ảnh Bìa Hoàng Hôn Học Đường", "banners", "epic", 780, 0, "profile_identity", "vfx", &["anime", "fire"], "Sân trường rực nắng chiều vàng cam lưu giữ kỷ niệm tuổi học trò.", "banner_campus_sunset"),
    v6_item("v6_ban_dai_thien_van_co", "Ảnh Bìa Đài Thiên Văn Cổ", "banners", "rare", 480, 0, "profile_identity", "vfx", &["classic", "galaxy"], "Mái vòm đài thiên văn mở ra bầu trời ngàn sao lấp lánh.", "banner_star_observatory"),
    v6_item("v6_ban_pha_le_tuyet_son", "Ảnh Bìa Pha Lê Tuyết Sơn", "banners", "legendary", 1380, 0, "profile_identity", "vfx", &["crystal"], "Đỉnh núi pha lê băng giá phản chiếu ánh nắng rạng đông rực rỡ.", "banner_crystal_peak"),

    // ── CHAT BUBBLES (+12 -> 56 total) ──────────────────────────────────────
    v6_item("v6_bub_ngan_ha_vo_cuc", "Khung Chat Ngân Hà Vô Cực", "chat_bubbles", "supreme", 2400, 8, "social_chat", "vfx", &["galaxy"], "Bong bóng tin nhắn nền tinh vân sâu thẳm kèm viền ánh sao chuyển động.", "bubble_galaxy_trail"),
    v6_item("v6_bub_hac_long_chi_ton", "Khung Chat Hắc Long Chí Tôn", "chat_bubbles", "supreme", 2500, 9, "social_chat", "vfx", &["fire", "galaxy"], "Viền vảy rồng ánh vàng đen quyền lực nổi bật trong mọi phòng chat.", "bubble_obsidian_gold"),
    v6_item("v6_bub_lang_kinh_luong_tu", "Khung Chat Lăng Kính Lượng Tử", "chat_bubbles", "supreme", 2450, 8, "social_chat", "vfx", &["crystal", "cyberpunk"], "Khung tin nhắn pha lê phản chiếu cầu vồng mềm mại mỗi khi gửi tin.", "bubble_prism_sheen"),
    v6_item("v6_bub_cyberpunk_tokyo", "Khung Chat Cyberpunk Tokyo", "chat_bubbles", "legendary", 1320, 0, "social_chat", "vfx", &["cyberpunk"], "Đường viền neon hồng xanh sắc nét đậm chất thành phố tương lai.", "bubble_cyber_glitch"),
    v6_item("v6_bub_thu_vien_hoang_gia", "Khung Chat Thư Viện Hoàng Gia", "chat_bubbles", "legendary", 1280, 0, "social_chat", "vfx", &["classic"], "Giấy da hoàng gia bo góc ánh kim tạo cảm giác lịch lãm, học thuật.", "bubble_royal_parchment"),
    v6_item("v6_bub_anh_dao_mua_thi", "Khung Chat Hoa Anh Đào", "chat_bubbles", "epic", 720, 0, "social_chat", "vfx", &["anime"], "Sắc hồng phấn trong trẻo điểm xuyết cánh hoa anh đào nhỏ xinh.", "bubble_sakura_petal"),
    v6_item("v6_bub_cuc_quang_bac_cuc", "Khung Chat Cực Quang Bắc Cực", "chat_bubbles", "epic", 760, 0, "social_chat", "vfx", &["ocean", "galaxy"], "Ánh sáng xanh lam chuyển sắc dịu mắt như dải cực quang phương Bắc.", "bubble_aurora_flow"),
    v6_item("v6_bub_dai_duong_sau_tham", "Khung Chat Đại Dương Sâu", "chat_bubbles", "rare", 390, 0, "social_chat", "vfx", &["ocean"], "Hiệu ứng mặt nước xanh biếc gợn sóng nhẹ quanh nội dung tin nhắn.", "bubble_ocean_wave"),
    v6_item("v6_bub_rung_suong_mai", "Khung Chat Rừng Sương Mai", "chat_bubbles", "rare", 360, 0, "social_chat", "vfx", &["nature"], "Tông xanh ngọc tự nhiên tươi mát dễ đọc cho các nhóm học tập.", "bubble_forest_mist"),
    v6_item("v6_bub_lua_phuong_hoang", "Khung Chat Lửa Phượng Hoàng", "chat_bubbles", "mythic", 1950, 4, "social_chat", "vfx", &["fire"], "Hào quang lửa vàng cam rực rỡ truyền nhiệt huyết trong từng lời nhắn.", "bubble_phoenix_ember"),
    v6_item("v6_bub_lofi_90s", "Khung Chat Hoài Niệm 90s", "chat_bubbles", "rare", 380, 0, "social_chat", "vfx", &["retro"], "Phong cách khung cửa sổ cổ điển ấm áp gợi nhớ ký ức học trò.", "bubble_retro_cassette"),
    v6_item("v6_bub_hoang_hon_hoc_duong", "Khung Chat Hoàng Hôn Sân Trường", "chat_bubbles", "epic", 680, 0, "social_chat", "vfx", &["anime", "fire"], "Dải màu cam đào tím nhẹ nhàng như buổi tan trường lộng gió.", "bubble_sunset_glow"),

    // ── STICKERS (+14 -> 56 total) ──────────────────────────────────────────
    v6_item("v6_stk_thien_ha_chi_ton", "Bộ Nhãn Thiên Hà Chí Tôn", "stickers", "supreme", 2200, 7, "social_chat", "vfx", &["galaxy"], "Bộ 6 nhãn dán vũ trụ phát sáng chúc mừng điểm cao và khích lệ bạn bè.", "sticker_cosmic_spark"),
    v6_item("v6_stk_hac_long_chibi", "Bộ Nhãn Hắc Long Chibi", "stickers", "supreme", 2300, 8, "social_chat", "vfx", &["fire", "anime"], "Bộ nhãn dán Rồng Đen siêu ngầu phiên bản dễ thương động sinh động.", "sticker_dragon_bounce"),
    v6_item("v6_stk_lang_kinh_hoc_gia", "Bộ Nhãn Lăng Kính Học Giả", "stickers", "supreme", 2150, 7, "social_chat", "vfx", &["crystal"], "Bộ nhãn pha lê lấp lánh với biểu cảm học nhóm, cổ vũ và ăn mừng.", "sticker_prism_pop"),
    v6_item("v6_stk_hoa_anh_dao_cute", "Bộ Nhãn Hoa Anh Đào Mùa Thi", "stickers", "epic", 680, 0, "social_chat", "vfx", &["anime"], "Nhãn dán cổ vũ mùa thi phong cách hoa anh đào tươi sáng.", "sticker_sakura_float"),
    v6_item("v6_stk_cyber_mecha_duo", "Bộ Nhãn Cyber Mecha 2099", "stickers", "epic", 720, 0, "social_chat", "vfx", &["cyberpunk"], "Cặp đôi robot trợ giảng neon gửi lời chúc thi tốt siêu chất.", "sticker_neon_pulse"),
    v6_item("v6_stk_thu_vien_hoang_gia", "Bộ Nhãn Hoàng Gia Bác Học", "stickers", "legendary", 1250, 0, "social_chat", "vfx", &["classic"], "Con dấu sáp vàng, cúp vinh danh và bút lông hoàng gia quý phái.", "sticker_royal_seal"),
    v6_item("v6_stk_meo_lofi_chill", "Bộ Nhãn Mèo Lo-fi Học Bài", "stickers", "rare", 360, 0, "social_chat", "vfx", &["retro"], "Chú mèo đeo tai nghe ghi chép chăm chỉ cho phòng học nhóm.", "sticker_lofi_nod"),
    v6_item("v6_stk_shiba_vuot_vu_mon", "Bộ Nhãn Shiba Vượt Vũ Môn", "stickers", "rare", 380, 0, "social_chat", "vfx", &["anime"], "Chú cún Shiba đội băng rôn quyết tâm đạt điểm tuyệt đối.", "sticker_shiba_cheer"),
    v6_item("v6_stk_chim_canh_cut_bac_cuc", "Bộ Nhãn Chim Cánh Cụt Cực Quang", "stickers", "rare", 350, 0, "social_chat", "vfx", &["ocean"], "Những chú chim cánh cụt đáng yêu dưới ánh đèn cực quang.", "sticker_aurora_waddle"),
    v6_item("v6_stk_gau_truc_tap_trung", "Bộ Nhãn Gấu Trúc Tập Trung", "stickers", "common", 180, 0, "social_chat", "vfx", &["nature"], "Gấu trúc uống trà xanh nhắc bạn giữ nhịp Pomodoro đều đặn.", "sticker_panda_zen"),
    v6_item("v6_stk_sua_bien_phat_quang", "Bộ Nhãn Sứa Biển Đại Dương", "stickers", "epic", 640, 0, "social_chat", "vfx", &["ocean"], "Biểu cảm sứa biển trong suốt phát sáng cực dịu mắt.", "sticker_jelly_glow"),
    v6_item("v6_stk_phuong_hoang_chibi", "Bộ Nhãn Phượng Hoàng Bứt Phá", "stickers", "legendary", 1320, 0, "social_chat", "vfx", &["fire"], "Phượng Hoàng nhí bừng cháy động lực mỗi khi bạn phá kỷ lục.", "sticker_phoenix_flap"),
    v6_item("v6_stk_cu_dem_on_thi", "Bộ Nhãn Cú Đêm Chiến Đề", "stickers", "common", 190, 0, "social_chat", "vfx", &["classic"], "Cú thông thái đeo kính tròn đồng hành trong những buổi luyện đề.", "sticker_owl_blink"),
    v6_item("v6_stk_hoang_hon_tuoi_tre", "Bộ Nhãn Hoàng Hôn Học Đường", "stickers", "epic", 690, 0, "social_chat", "vfx", &["anime", "fire"], "Khoảnh khắc tan trường, đạp xe và cùng nhau chinh phục kỳ thi.", "sticker_sunset_wave"),

    // ── PETS (+30 -> 54 total) ──────────────────────────────────────────────
    v6_item("v6_pet_hac_long_chi_ton", "Hắc Long Chí Tôn", "pets", "supreme", 3600, 16, "profile_identity", "vfx", &["fire", "galaxy"], "Linh thú rồng đen hào quang vàng kim mang lại khí chất dẫn đầu.", "pet_obsidian_dragon"),
    v6_item("v6_pet_thien_nga_ngan_ha", "Thiên Nga Ngân Hà", "pets", "supreme", 3400, 14, "profile_identity", "vfx", &["galaxy", "crystal"], "Thiên nga kết tinh từ ánh sao dịu dàng vỗ cánh theo tiến độ học.", "pet_cosmic_swan"),
    v6_item("v6_pet_ky_lan_luong_tu", "Kỳ Lân Lượng Tử", "pets", "supreme", 3500, 15, "profile_identity", "vfx", &["crystal", "cyberpunk"], "Kỳ lân pha lê bảy sắc lan tỏa tia sáng cầu vồng mỗi khi bạn trả lời đúng.", "pet_quantum_unicorn"),
    v6_item("v6_pet_phuong_hoang_thai_duong", "Phượng Hoàng Thái Dương", "pets", "supreme", 3550, 15, "profile_identity", "vfx", &["fire"], "Linh điểu mặt trời rực sáng cổ vũ tinh thần bền bỉ không bỏ cuộc.", "pet_solar_phoenix"),
    v6_item("v6_pet_meo_cyber_2099", "Mèo Máy Cyberpunk 2099", "pets", "legendary", 1680, 0, "profile_identity", "vfx", &["cyberpunk"], "Chú mèo tương lai đeo kính neon quét mục tiêu ôn luyện siêu chuẩn.", "pet_cyber_cat"),
    v6_item("v6_pet_su_tu_hoang_gia", "Sư Tử Nhí Hoàng Gia", "pets", "legendary", 1620, 0, "profile_identity", "vfx", &["classic"], "Chú sư tử đội vương miện vàng nhỏ nhắn đầy bản lĩnh học thuật.", "pet_royal_lion"),
    v6_item("v6_pet_tho_anh_dao", "Thỏ Ngọc Hoa Anh Đào", "pets", "epic", 890, 0, "profile_identity", "vfx", &["anime"], "Chú thỏ trắng tai hồng tung cánh hoa anh đào mỗi khi hoàn thành mục tiêu.", "pet_sakura_bunny"),
    v6_item("v6_pet_soi_cuc_quang", "Sói Tuyết Cực Quang", "pets", "legendary", 1580, 0, "profile_identity", "vfx", &["ocean", "galaxy"], "Sói tuyết mắt xanh ngọc đồng hành bền bỉ trên hành trình giữ chuỗi.", "pet_aurora_wolf"),
    v6_item("v6_pet_ca_heo_pha_le", "Cá Heo Pha Lê Đại Dương", "pets", "epic", 920, 0, "profile_identity", "vfx", &["ocean", "crystal"], "Cá heo tinh thể lướt sóng êm ái mang lại sự thư thái khi tập trung.", "pet_crystal_dolphin"),
    v6_item("v6_pet_huou_sao_rung_xanh", "Hươu Sao Rừng Sương Mai", "pets", "epic", 860, 0, "profile_identity", "vfx", &["nature"], "Hươu sao mang sừng nở hoa phát sáng nhẹ giữa khu rừng yên bình.", "pet_forest_deer"),
    v6_item("v6_pet_meo_lofi_am_ap", "Mèo Mướp Lo-fi 90s", "pets", "rare", 460, 0, "profile_identity", "vfx", &["retro"], "Chú mèo mướp cuộn tròn bên bàn học gật gù theo giai điệu nhẹ nhàng.", "pet_lofi_tabby"),
    v6_item("v6_pet_shiba_hoang_hon", "Cún Shiba Hoàng Hôn", "pets", "rare", 480, 0, "profile_identity", "vfx", &["anime", "fire"], "Cún Shiba đeo khăn quàng đỏ luôn vui vẻ chào đón bạn mỗi ngày.", "pet_sunset_shiba"),
    v6_item("v6_pet_chim_xanh_tri_thuc", "Chim Xanh Hạnh Phúc", "pets", "common", 220, 0, "profile_identity", "vfx", &["nature", "minimal"], "Chú chim xanh nhỏ hót vang báo hiệu mỗi phiên học hoàn tất.", "pet_bluebird_hop"),
    v6_item("v6_pet_nhim_xanh_cham_chi", "Nhím Nhỏ Chăm Chỉ", "pets", "common", 240, 0, "profile_identity", "vfx", &["nature"], "Chú nhím con ôm cuốn sổ tay luôn nhắc bạn ôn lại câu từng sai.", "pet_hedgehog_note"),
    v6_item("v6_pet_gau_bac_cuc_nhi", "Gấu Bắc Cực Đeo Khăn", "pets", "rare", 420, 0, "profile_identity", "vfx", &["ocean"], "Chú gấu trắng ấm áp giữ bình tĩnh cho bạn trong giờ kiểm tra.", "pet_polar_cub"),
    v6_item("v6_pet_cao_chin_duoi_mini", "Cáo Lửa Tinh Tú", "pets", "mythic", 2350, 5, "profile_identity", "vfx", &["fire", "anime"], "Tiểu hồ ly ánh vàng rực rỡ biểu tượng của sự thông minh nhạy bén.", "pet_star_kitsune"),
    v6_item("v6_pet_bach_tuoc_thong_thai", "Bạch Tuộc Thông Thái", "pets", "rare", 440, 0, "profile_identity", "vfx", &["ocean"], "Bạch tuộc nhí cầm đồng hồ cát và bút chì đa nhiệm siêu đỉnh.", "pet_smart_octo"),
    v6_item("v6_pet_rua_thien_van", "Rùa Xanh Thiên Văn", "pets", "epic", 840, 0, "profile_identity", "vfx", &["galaxy", "nature"], "Chú rùa mang bản đồ chòm sao trên mai tiến bước chắc chắn mỗi ngày.", "pet_astral_turtle"),
    v6_item("v6_pet_chim_canh_cut_hoc_gia", "Chim Cánh Cụt Đeo Nơ", "pets", "common", 260, 0, "profile_identity", "vfx", &["classic", "ocean"], "Chú chim cánh cụt lịch lãm cổ vũ từng câu trắc nghiệm chính xác.", "pet_scholar_penguin"),
    v6_item("v6_pet_gau_truc_do", "Gấu Trúc Đỏ Tinh Nghịch", "pets", "rare", 490, 0, "profile_identity", "vfx", &["nature", "anime"], "Gấu trúc đỏ tràn đầy năng lượng giúp buổi học nhóm thêm vui.", "pet_red_panda"),
    v6_item("v6_pet_ong_vang_can_man", "Ong Vàng Cần Mẫn", "pets", "common", 200, 0, "profile_identity", "vfx", &["nature", "fire"], "Chú ong chăm chỉ thu thập từng điểm kiến thức mỗi ngày.", "pet_busy_bee"),
    v6_item("v6_pet_rong_tuyet_pha_le", "Rồng Tuyết Pha Lê", "pets", "mythic", 2480, 6, "profile_identity", "vfx", &["crystal", "ocean"], "Tiểu long băng giá trong suốt lấp lánh ánh xanh kim cương.", "pet_ice_dragon"),
    v6_item("v6_pet_ech_xanh_mua_ha", "Ếch Xanh Lá Sen", "pets", "common", 190, 0, "profile_identity", "vfx", &["nature"], "Chú ếch đội mũ lá sen thư thái bên khung cửa sổ mưa rơi.", "pet_lotus_frog"),
    v6_item("v6_pet_sao_bien_phat_sang", "Sao Biển Phát Sáng", "pets", "rare", 410, 0, "profile_identity", "vfx", &["ocean", "crystal"], "Sao biển ánh ngọc bích tỏa sáng dịu nhẹ bên góc màn hình.", "pet_glow_starfish"),
    v6_item("v6_pet_cu_meo_hoang_kim", "Cú Mèo Hoàng Kim", "pets", "legendary", 1520, 0, "profile_identity", "vfx", &["classic"], "Cú thông thái khoác bộ lông ánh vàng bảo hộ chuỗi học tập.", "pet_golden_owl"),
    v6_item("v6_pet_buom_tinh_van", "Bướm Tinh Vân Đa Sắc", "pets", "epic", 880, 0, "profile_identity", "vfx", &["galaxy", "anime"], "Đôi cánh bướm dệt từ ánh sao bay lượn nhẹ nhàng quanh hồ sơ.", "pet_nebula_butterfly"),
    v6_item("v6_pet_cho_corgi_khoa_hoc", "Corgi Nhà Khoa Học", "pets", "rare", 470, 0, "profile_identity", "vfx", &["classic", "anime"], "Chú cún Corgi mặc áo choàng trắng cực đáng yêu thích thí nghiệm.", "pet_science_corgi"),
    v6_item("v6_pet_meo_tam_the_may_man", "Mèo Tam Thể May Mắn", "pets", "epic", 820, 0, "profile_identity", "vfx", &["classic", "fire"], "Chú mèo vẫy tay mang lại sự tự tin và may mắn trước mỗi kỳ thi.", "pet_lucky_calico"),
    v6_item("v6_pet_chim_ruoi_ngoc_bich", "Chim Ruồi Ngọc Bích", "pets", "rare", 450, 0, "profile_identity", "vfx", &["nature", "crystal"], "Chim ruồi vỗ cánh nhanh nhẹn biểu trưng cho tốc độ tư duy sắc bén.", "pet_emerald_hummingbird"),
    v6_item("v6_pet_tinh_linh_anh_sang", "Tinh Linh Ánh Sáng Sớm Mai", "pets", "mythic", 2400, 5, "profile_identity", "vfx", &["crystal", "galaxy"], "Tinh linh nhỏ tỏa hào quang dịu êm soi sáng hành trình tri thức.", "pet_dawn_spirit"),

    // ── THEMES (+10 -> 54 total) ────────────────────────────────────────────
    v6_item("theme:v6_ngan_ha_vo_cuc", "Giao Diện Ngân Hà Vô Cực", "themes", "supreme", 44000, 220, "spaces_bg", "vfx", &["galaxy"], "Bảng màu tím chàm vũ trụ sâu lắng cùng viền sáng tinh tú và lớp kính mờ chiều sâu.", "theme_galaxy_supreme"),
    v6_item("theme:v6_cyberpunk_2099", "Giao Diện Cyberpunk 2099", "themes", "supreme", 42000, 210, "spaces_bg", "vfx", &["cyberpunk"], "Độ tương phản sắc nét với điểm nhấn xanh điện quang và hồng neon tương lai.", "theme_cyber_2099"),
    v6_item("theme:v6_hac_long_chi_ton", "Giao Diện Hắc Long Chí Tôn", "themes", "supreme", 48000, 250, "spaces_bg", "vfx", &["fire", "classic"], "Nền đá hắc diện huyền bí điểm xuyết đường chỉ vàng kim hoàng gia sang trọng.", "theme_obsidian_gold"),
    v6_item("theme:v6_thu_vien_hoang_gia", "Giao Diện Thư Viện Hoàng Gia", "themes", "legendary", 6200, 18, "spaces_bg", "vfx", &["classic"], "Tông gỗ trầm và giấy kem quý phái bảo vệ mắt khi đọc lâu.", "theme_royal_library"),
    v6_item("theme:v6_anh_dao_mua_thi", "Giao Diện Hoa Anh Đào Mùa Thi", "themes", "epic", 1950, 0, "spaces_bg", "vfx", &["anime"], "Sắc hồng trắng dịu ngọt mang lại cảm giác nhẹ nhàng, phấn khởi.", "theme_sakura_exam"),
    v6_item("theme:v6_cuc_quang_bac_cuc", "Giao Diện Cực Quang Bắc Cực", "themes", "legendary", 6600, 20, "spaces_bg", "vfx", &["ocean", "galaxy"], "Sắc xanh lam cực quang trong trẻo giúp đầu óc luôn tỉnh táo.", "theme_arctic_aurora"),
    v6_item("theme:v6_dai_duong_sau_tham", "Giao Diện Đại Dương Sâu Thẳm", "themes", "epic", 1850, 0, "spaces_bg", "vfx", &["ocean"], "Xanh thẳm đại dương giảm mỏi mắt cho những buổi tối ôn luyện.", "theme_deep_ocean"),
    v6_item("theme:v6_rung_suong_mai", "Giao Diện Rừng Sương Mai", "themes", "rare", 580, 0, "spaces_bg", "vfx", &["nature"], "Xanh lá dịu mát lấy cảm hứng từ thiên nhiên trong lành.", "theme_morning_forest"),
    v6_item("theme:v6_lofi_90s", "Giao Diện Hoài Niệm Lo-fi 90s", "themes", "rare", 540, 0, "spaces_bg", "vfx", &["retro"], "Gam màu ấm áp cổ điển đậm chất phim ảnh thập niên 90.", "theme_retro_90s"),
    v6_item("theme:v6_hoang_hon_hoc_duong", "Giao Diện Hoàng Hôn Học Đường", "themes", "epic", 1780, 0, "spaces_bg", "vfx", &["anime", "fire"], "Ánh cam tím dịu dàng gợi cảm hứng sáng tạo cuối ngày.", "theme_campus_sunset"),

    // ── SUPREME (SSS) SHOWCASE ACROSS ALL REMAINING CATEGORIES ──────────────
    // Avatars (+4 -> 89)
    v6_item("v6_ava_chi_ton_ngan_ha", "Chân Dung Chí Tôn Ngân Hà", "avatars", "supreme", 2900, 10, "profile_identity", "vfx", &["galaxy"], "Chân dung học giả vũ trụ với vòng sáng tinh vân huyền ảo.", "avatar_galaxy_halo"),
    v6_item("v6_ava_cyber_netrunner", "Chân Dung Chiến Binh Tokyo 2099", "avatars", "supreme", 2850, 10, "profile_identity", "vfx", &["cyberpunk"], "Chân dung tương lai đeo kính quang học phát sáng sắc nét.", "avatar_cyber_visor"),
    v6_item("v6_ava_hac_long_vuong", "Chân Dung Hắc Long Vương", "avatars", "supreme", 3100, 12, "profile_identity", "vfx", &["fire", "galaxy"], "Biểu tượng Hắc Long uy nghiêm rực sáng hào quang vàng đen.", "avatar_dragon_emblem"),
    v6_item("v6_ava_thien_tai_luong_tu", "Chân Dung Học Giả Lượng Tử", "avatars", "supreme", 2950, 10, "profile_identity", "vfx", &["crystal"], "Chân dung pha lê khúc xạ ánh sáng đa chiều cực kỳ nổi bật.", "avatar_quantum_prism"),

    // Avatar Frames (+4 -> 89)
    v6_item("v6_frame_ngan_ha_vo_cuc", "Khung Ngân Hà Vô Cực", "avatar_frames", "supreme", 3100, 12, "profile_identity", "vfx", &["galaxy"], "Vòng quỹ đạo hành tinh xoay tròn cùng sao băng quanh ảnh đại diện.", "frame_planetary_orbit"),
    v6_item("v6_frame_cyberpunk_2099", "Khung Cyberpunk Tokyo 2099", "avatar_frames", "supreme", 2950, 11, "profile_identity", "vfx", &["cyberpunk"], "Khung ánh sáng neon đa tầng nhấp nháy theo nhịp điệu hiện đại.", "frame_cyber_circuit"),
    v6_item("v6_frame_canh_phuong_hoang", "Khung Đôi Cánh Phượng Hoàng", "avatar_frames", "supreme", 3200, 12, "profile_identity", "vfx", &["fire"], "Đôi cánh lửa vàng ôm trọn khung tròn phát tán đốm sáng ấm áp.", "frame_phoenix_wings"),
    v6_item("v6_frame_lang_kinh_chi_ton", "Khung Lăng Kính Chí Tôn", "avatar_frames", "supreme", 3150, 12, "profile_identity", "vfx", &["crystal"], "Viền kim cương đa diện tỏa ánh cầu vồng lấp lánh mọi góc nhìn.", "frame_rainbow_prism"),

    // Titles (+4 -> 85)
    v6_item("v6_title_chu_te_ngan_ha", "Chủ Tể Ngân Hà Vô Cực", "titles", "supreme", 2800, 10, "profile_identity", "vfx", &["galaxy"], "Danh hiệu Chí Tôn chuyển sắc tím xanh tinh tú tỏa hạt sáng lấp lánh.", "title_galaxy_shimmer"),
    v6_item("v6_title_hac_long_chi_ton", "Hắc Long Chí Tôn", "titles", "supreme", 3000, 11, "profile_identity", "vfx", &["fire", "classic"], "Danh hiệu uy quyền với hiệu ứng chữ vàng đen rực lửa cao quý.", "title_obsidian_flame"),
    v6_item("v6_title_ki_si_tokyo_2099", "Kỵ Sĩ Tokyo 2099", "titles", "supreme", 2750, 9, "profile_identity", "vfx", &["cyberpunk"], "Danh hiệu tương lai ánh neon rực rỡ dành cho người dẫn đầu xu hướng.", "title_cyber_glitch"),
    v6_item("v6_title_lang_kinh_vo_song", "Học Giả Lăng Kính Vô Song", "titles", "supreme", 2850, 10, "profile_identity", "vfx", &["crystal"], "Danh hiệu ánh sáng cầu vồng pha lê nổi bật trên bảng xếp hạng.", "title_prism_radiance"),

    // Badges (+4 -> 86)
    v6_item("v6_badge_ngan_ha_chi_ton", "Huy Hiệu Tinh Tú Chí Tôn", "badges", "supreme", 2600, 9, "profile_identity", "vfx", &["galaxy"], "Huy hiệu thiên hà xoay nhẹ với ánh kim cương bốn cánh rực sáng.", "badge_galaxy_crest"),
    v6_item("v6_badge_an_rong_hoang_kim", "Huy Hiệu Ấn Rồng Hoàng Kim", "badges", "supreme", 2750, 10, "profile_identity", "vfx", &["fire", "classic"], "Khiên ấn rồng chạm nổi ánh vàng đồng lấp lánh đầy danh giá.", "badge_dragon_crest"),
    v6_item("v6_badge_cyber_core_2099", "Huy Hiệu Lõi Quang Tử 2099", "badges", "supreme", 2550, 8, "profile_identity", "vfx", &["cyberpunk"], "Lõi năng lượng neon phát xung sáng hiện đại trên hồ sơ cá nhân.", "badge_plasma_core"),
    v6_item("v6_badge_kim_cuong_tri_thuc", "Huy Hiệu Kim Cương Vô Cực", "badges", "supreme", 2700, 9, "profile_identity", "vfx", &["crystal"], "Biểu tượng viên kim cương đa sắc tượng trưng cho trí tuệ sáng ngời.", "badge_diamond_glint"),

    // Backgrounds (+4 -> 56)
    v6_item("v6_bg_vu_tru_vo_cuc", "Phông Nền Vũ Trụ Vô Cực", "backgrounds", "supreme", 2650, 8, "spaces_bg", "vfx", &["galaxy"], "Bầu trời ngân hà sâu thẳm nhiều lớp sao sáng chuyển động nhẹ.", "bg_deep_starfield"),
    v6_item("v6_bg_thanh_pho_neon_2099", "Phông Nền Đô Thị Neon 2099", "backgrounds", "supreme", 2600, 8, "spaces_bg", "vfx", &["cyberpunk"], "Ánh sáng phố đêm công nghệ tương lai tạo cảm hứng lập trình và tư duy.", "bg_cyber_skyline"),
    v6_item("v6_bg_cung_dien_hoang_gia", "Phông Nền Cung Điện Tri Thức", "backgrounds", "supreme", 2700, 9, "spaces_bg", "vfx", &["classic"], "Sảnh học thuật hoàng gia lộng lẫy với ánh sáng vàng ấm dịu mắt.", "bg_royal_hall"),
    v6_item("v6_bg_thien_duong_pha_le", "Phông Nền Thiên Đường Pha Lê", "backgrounds", "supreme", 2650, 8, "spaces_bg", "vfx", &["crystal"], "Tinh thể ánh sáng lung linh hòa quyện sắc xanh lam thanh khiết.", "bg_crystal_sanctuary"),

    // UI Effects (+4 -> 86)
    v6_item("v6_uifx_vien_sao_bang_sss", "Viền Hào Quang Sao Băng", "ui_effects", "supreme", 2500, 8, "effects_fx", "vfx", &["galaxy"], "Vệt sao băng lướt mượt quanh khung thẻ giao diện khi di chuột.", "uifx_meteor_border"),
    v6_item("v6_uifx_vien_set_plasma_sss", "Viền Sét Plasma Lượng Tử", "ui_effects", "supreme", 2600, 9, "effects_fx", "vfx", &["cyberpunk"], "Tia sáng plasma xanh tím bao quanh khung thẻ đầy uy lực.", "uifx_plasma_border"),
    v6_item("v6_uifx_vien_lua_phuong_hoang", "Viền Hào Quang Phượng Hoàng", "ui_effects", "supreme", 2550, 8, "effects_fx", "vfx", &["fire"], "Ánh lửa vàng hồng chuyển động nhẹ quanh các khối nội dung nổi bật.", "uifx_phoenix_border"),
    v6_item("v6_uifx_vien_lang_kinh_sss", "Viền Lăng Kính Cầu Vồng", "ui_effects", "supreme", 2500, 8, "effects_fx", "vfx", &["crystal"], "Ánh sáng cầu vồng pha lê lướt dọc cạnh thẻ sang trọng tinh tế.", "uifx_prism_border"),

    // Cursor Trails (+4 -> 84)
    v6_item("v6_cur_sao_bang_ngan_ha", "Vệt Chuột Sao Băng Ngân Hà", "cursor_trails", "supreme", 2300, 7, "effects_fx", "vfx", &["galaxy"], "Đuôi sao băng lấp lánh ánh tím xanh đi theo từng chuyển động con trỏ.", "cursor_meteor_dust"),
    v6_item("v6_cur_canh_hoa_anh_dao", "Vệt Chuột Cánh Hoa Anh Đào", "cursor_trails", "legendary", 1380, 0, "effects_fx", "vfx", &["anime"], "Cánh hoa đào nhỏ xinh tung bay nhẹ nhàng sau con trỏ chuột.", "cursor_sakura_petals"),
    v6_item("v6_cur_tia_set_cyber", "Vệt Chuột Tia Chớp Neon", "cursor_trails", "supreme", 2350, 7, "effects_fx", "vfx", &["cyberpunk"], "Tia sáng neon công nghệ tương lai sắc nét và mượt mà.", "cursor_neon_sparks"),
    v6_item("v6_cur_tinh_the_kim_cuong", "Vệt Chuột Tinh Thể Kim Cương", "cursor_trails", "supreme", 2400, 8, "effects_fx", "vfx", &["crystal"], "Bụi kim cương đa sắc tỏa sáng tinh tế mỗi khi bạn thao tác.", "cursor_diamond_shimmer"),

    // Click Effects (+4 -> 84)
    v6_item("v6_clk_vu_no_tinh_van", "Hiệu Ứng Nhấp Vụ Nổ Tinh Vân", "click_effects", "supreme", 2250, 7, "effects_fx", "vfx", &["galaxy"], "Vòng sóng tinh vân cùng chùm sao nhỏ bung nở khi chạm nút.", "click_nebula_burst"),
    v6_item("v6_clk_song_pha_le_sss", "Hiệu Ứng Nhấp Sóng Pha Lê", "click_effects", "supreme", 2200, 7, "effects_fx", "vfx", &["crystal"], "Vòng tròn ánh sáng cầu vồng lan tỏa trong trẻo đầy cảm giác.", "click_prism_ripple"),
    v6_item("v6_clk_lua_vang_phuong_hoang", "Hiệu Ứng Nhấp Tia Lửa Phượng Hoàng", "click_effects", "supreme", 2300, 7, "effects_fx", "vfx", &["fire"], "Đốm lửa vàng rực rỡ bùng lên đầy năng lượng mỗi cú nhấp chuột.", "click_phoenix_sparks"),
    v6_item("v6_clk_anh_dao_bung_no", "Hiệu Ứng Nhấp Hoa Anh Đào Nở", "click_effects", "legendary", 1320, 0, "effects_fx", "vfx", &["anime"], "Bông hoa anh đào khẽ bung nở mềm mại tại vị trí bạn vừa chọn.", "click_sakura_bloom"),

    // Task Effects (+4 -> 84)
    v6_item("v6_task_khai_hoan_ngan_ha", "Ăn Mừng Khải Hoàn Ngân Hà", "task_effects", "supreme", 2450, 8, "effects_fx", "vfx", &["galaxy"], "Mưa sao băng và ánh sáng ngân hà rực rỡ khi hoàn thành mục tiêu.", "task_galaxy_fanfare"),
    v6_item("v6_task_phun_lua_rong_vang", "Ăn Mừng Hắc Long Khải Hoàn", "task_effects", "supreme", 2550, 9, "effects_fx", "vfx", &["fire", "classic"], "Hào quang vàng kim rực sáng chúc mừng bạn chinh phục đề thi xuất sắc.", "task_dragon_triumph"),
    v6_item("v6_task_mua_pha_le_cau_vong", "Ăn Mừng Mưa Pha Lê Cầu Vồng", "task_effects", "supreme", 2400, 8, "effects_fx", "vfx", &["crystal"], "Hàng trăm mảnh pha lê lung linh rơi nhẹ khi bạn đạt điểm cao.", "task_prism_confetti"),
    v6_item("v6_task_hoa_anh_dao_chuc_mung", "Ăn Mừng Cơn Mưa Anh Đào", "task_effects", "legendary", 1400, 0, "effects_fx", "vfx", &["anime"], "Cơn gió mang đầy hoa anh đào chúc mừng mỗi khi bạn vượt mục tiêu.", "task_sakura_celebration"),

    // BGM Packs (+4 -> 72)
    v6_item("v6_bgm_ngan_ha_vo_cuc", "Bản Giao Hưởng Ngân Hà Vô Cực", "bgm_packs", "supreme", 2600, 8, "audio_focus", "webaudio", &["galaxy"], "Âm hưởng không gian sâu lắng hỗ trợ đồng bộ nhịp nền cực cuốn.", "bgm_cosmic_wave"),
    v6_item("v6_bgm_tokyo_neon_2099", "Giai Điệu Tokyo Neon 2099", "bgm_packs", "supreme", 2500, 8, "audio_focus", "webaudio", &["cyberpunk"], "Nhịp Synthwave mạnh mẽ giúp tăng tốc tư duy khi luyện đề tốc độ.", "bgm_cyber_bass"),
    v6_item("v6_bgm_hac_long_chien_ca", "Tráng Ca Hắc Long Chí Tôn", "bgm_packs", "supreme", 2700, 9, "audio_focus", "webaudio", &["fire", "classic"], "Hòa âm hào hùng truyền lửa quyết tâm trước những kỳ thi lớn.", "bgm_epic_pulse"),
    v6_item("v6_bgm_hoa_anh_dao_lofi", "Lo-fi Hoa Anh Đào Mùa Thi", "bgm_packs", "epic", 760, 0, "audio_focus", "webaudio", &["anime", "retro"], "Tiếng dương cầm hòa cùng nhịp trống nhẹ dịu êm suốt giờ ôn bài.", "bgm_sakura_chill"),
];

/// Slot specification bundled in a Theme Combo Pack.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct ComboSlotsSpec {
    pub animated_theme: &'static str,
    pub theme: &'static str,
    pub avatar_frame: &'static str,
    pub banner: &'static str,
    pub title: &'static str,
    pub chat_bubble: &'static str,
    pub bgm_pack: &'static str,
    pub badge: &'static str,
    pub pet_id: &'static str,
}

impl ComboSlotsSpec {
    pub fn all_item_ids(&self) -> Vec<&'static str> {
        let mut out = Vec::with_capacity(9);
        for id in [
            self.animated_theme,
            self.theme,
            self.avatar_frame,
            self.banner,
            self.title,
            self.chat_bubble,
            self.bgm_pack,
            self.badge,
            self.pet_id,
        ] {
            if !id.is_empty() && !out.contains(&id) {
                out.push(id);
            }
        }
        out
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct ThemeComboPack {
    pub id: &'static str,
    pub name: &'static str,
    pub tagline: &'static str,
    pub description: &'static str,
    pub rarity: &'static str,
    pub vfx_preset: &'static str,
    pub beat_sync_preset: &'static str,
    pub accent_colors: &'static [&'static str],
    pub discount_percent: u32,
    pub bundle_price_mld: i64,
    pub slots: ComboSlotsSpec,
}

/// 12 Curated Theme Combo Packs bundling background/theme, frame, banner, title, chat bubble, BGM, badge & pet
/// at discounted bundle pricing with 1-Click Apply!
pub const COMBO_PACKS: &[ThemeComboPack] = &[
    ThemeComboPack {
        id: "combo_ngan_ha_vo_cuc",
        name: "Ngân Hà Vô Cực",
        tagline: "Chinh phục vũ trụ tri thức không giới hạn",
        description: "Trọn bộ chủ đề động, khung quỹ đạo sao băng, ảnh bìa, danh hiệu, khung chat, huy hiệu, linh thú và bản giao hưởng Ngân Hà.",
        rarity: "supreme",
        vfx_preset: "galaxy_spiral_pulse",
        beat_sync_preset: "cosmic_deep_bass",
        accent_colors: &["#6366f1", "#a855f7", "#38bdf8"],
        discount_percent: 30,
        bundle_price_mld: 28,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_ngan_ha_vo_cuc",
            theme: "theme:v6_ngan_ha_vo_cuc",
            avatar_frame: "v6_frame_ngan_ha_vo_cuc",
            banner: "v6_ban_ngan_ha_vo_cuc",
            title: "v6_title_chu_te_ngan_ha",
            chat_bubble: "v6_bub_ngan_ha_vo_cuc",
            bgm_pack: "v6_bgm_ngan_ha_vo_cuc",
            badge: "v6_badge_ngan_ha_chi_ton",
            pet_id: "v6_pet_thien_nga_ngan_ha",
        },
    },
    ThemeComboPack {
        id: "combo_cyberpunk_tokyo_2099",
        name: "Cyberpunk Tokyo 2099",
        tagline: "Tốc độ tư duy ánh sáng đô thị tương lai",
        description: "Đắm chìm trong sắc neon hiện đại với khung mạch điện tử, mèo máy 2099, khung chat công nghệ và giai điệu Synthwave cuốn hút.",
        rarity: "supreme",
        vfx_preset: "cyber_neon_rain",
        beat_sync_preset: "synthwave_pulse",
        accent_colors: &["#ec4899", "#06b6d4", "#8b5cf6"],
        discount_percent: 30,
        bundle_price_mld: 25,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_cyberpunk_tokyo_2099",
            theme: "theme:v6_cyberpunk_2099",
            avatar_frame: "v6_frame_cyberpunk_2099",
            banner: "v6_ban_cyberpunk_tokyo_2099",
            title: "v6_title_ki_si_tokyo_2099",
            chat_bubble: "v6_bub_cyberpunk_tokyo",
            bgm_pack: "v6_bgm_tokyo_neon_2099",
            badge: "v6_badge_cyber_core_2099",
            pet_id: "v6_pet_meo_cyber_2099",
        },
    },
    ThemeComboPack {
        id: "combo_thu_vien_hoang_gia",
        name: "Thư Viện Hoàng Gia",
        tagline: "Đẳng cấp học thuật cổ điển và tĩnh tại",
        description: "Không gian thư viện ánh nến sang trọng, khung chat giấy da hoàng gia, sư tử nhí đội vương miện và âm nhạc thư viện cổ điển.",
        rarity: "legendary",
        vfx_preset: "royal_candle_dust",
        beat_sync_preset: "classical_warm",
        accent_colors: &["#d97706", "#f59e0b", "#78350f"],
        discount_percent: 28,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_thu_vien_hoang_gia",
            theme: "theme:v6_thu_vien_hoang_gia",
            avatar_frame: "frame_p2_an_trien_12",
            banner: "v6_ban_thu_vien_hoang_gia",
            title: "title_hoang_gia_hoc_thuat",
            chat_bubble: "v6_bub_thu_vien_hoang_gia",
            bgm_pack: "bgm_classic_library",
            badge: "v6_badge_an_rong_hoang_kim",
            pet_id: "v6_pet_su_tu_hoang_gia",
        },
    },
    ThemeComboPack {
        id: "combo_hoa_anh_dao_mua_thi",
        name: "Hoa Anh Đào Mùa Thi",
        tagline: "Dịu dàng sắc xuân, vững tâm vượt vũ môn",
        description: "Cơn mưa cánh hoa anh đào bay nhẹ kết hợp thỏ ngọc anh đào, khung chat hồng phấn và bản Lo-fi hoa anh đào cực êm ái.",
        rarity: "epic",
        vfx_preset: "sakura_petal_drift",
        beat_sync_preset: "sakura_soft_beat",
        accent_colors: &["#f472b6", "#fda4af", "#fbcfe8"],
        discount_percent: 25,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_anh_dao_mua_thi",
            theme: "theme:v6_anh_dao_mua_thi",
            avatar_frame: "frame_p2_anh_dao_06",
            banner: "v6_ban_anh_dao_mua_thi",
            title: "title_p2_anh_dao_06",
            chat_bubble: "v6_bub_anh_dao_mua_thi",
            bgm_pack: "v6_bgm_hoa_anh_dao_lofi",
            badge: "v6_badge_kim_cuong_tri_thuc",
            pet_id: "v6_pet_tho_anh_dao",
        },
    },
    ThemeComboPack {
        id: "combo_hac_long_chi_ton",
        name: "Hắc Long Chí Tôn",
        tagline: "Khí chất bá chủ dẫn đầu mọi bảng xếp hạng",
        description: "Trọn bộ siêu phẩm Chí Tôn gồm Lãnh Địa Hắc Long, Linh Thú Hắc Long, Danh Hiệu, Khung Chat vàng đen và Tráng Ca Hắc Long.",
        rarity: "supreme",
        vfx_preset: "dragon_storm_aura",
        beat_sync_preset: "epic_drum_pulse",
        accent_colors: &["#f59e0b", "#ef4444", "#18181b"],
        discount_percent: 32,
        bundle_price_mld: 32,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_hac_long_chi_ton",
            theme: "theme:v6_hac_long_chi_ton",
            avatar_frame: "v6_frame_canh_phuong_hoang",
            banner: "v6_ban_hac_long_chi_ton",
            title: "v6_title_hac_long_chi_ton",
            chat_bubble: "v6_bub_hac_long_chi_ton",
            bgm_pack: "v6_bgm_hac_long_chien_ca",
            badge: "v6_badge_an_rong_hoang_kim",
            pet_id: "v6_pet_hac_long_chi_ton",
        },
    },
    ThemeComboPack {
        id: "combo_cuc_quang_bac_cuc",
        name: "Cực Quang Bắc Cực",
        tagline: "Sảng khoái băng giá, tập trung tuyệt đối",
        description: "Dải lụa cực quang chuyển sắc huyền ảo đi cùng sói tuyết cực quang, ảnh bìa núi tuyết và âm thanh Bắc Âu trong trẻo.",
        rarity: "legendary",
        vfx_preset: "aurora_silk_wave",
        beat_sync_preset: "aurora_ambient",
        accent_colors: &["#10b981", "#06b6d4", "#6366f1"],
        discount_percent: 28,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_cuc_quang_bac_cuc",
            theme: "theme:v6_cuc_quang_bac_cuc",
            avatar_frame: "frame_p2_bang_tuyet_09",
            banner: "v6_ban_cuc_quang_bac_cuc",
            title: "title_cuc_quang_bac_cuc",
            chat_bubble: "v6_bub_cuc_quang_bac_cuc",
            bgm_pack: "bgm_cuc_quang_bac_au",
            badge: "v6_badge_ngan_ha_chi_ton",
            pet_id: "v6_pet_soi_cuc_quang",
        },
    },
    ThemeComboPack {
        id: "combo_dai_duong_sau_tham",
        name: "Đại Dương Sâu Thẳm",
        tagline: "Bình yên sâu lắng như lòng biển xanh",
        description: "Bộ sưu tập xanh thẳm đại dương với sinh vật phát quang, cá heo pha lê, khung chat gợn sóng và tiếng sóng biển dịu êm.",
        rarity: "epic",
        vfx_preset: "abyssal_bioluminescence",
        beat_sync_preset: "ocean_tide_flow",
        accent_colors: &["#0284c7", "#06b6d4", "#1e3a8a"],
        discount_percent: 25,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_dai_duong_sau_tham",
            theme: "theme:v6_dai_duong_sau_tham",
            avatar_frame: "frame_p2_bot_bien_17",
            banner: "v6_ban_dai_duong_sau_tham",
            title: "title_p2_vuc_tham_07",
            chat_bubble: "v6_bub_dai_duong_sau_tham",
            bgm_pack: "bgm_sunrise_ocean",
            badge: "v6_badge_kim_cuong_tri_thuc",
            pet_id: "v6_pet_ca_heo_pha_le",
        },
    },
    ThemeComboPack {
        id: "combo_rung_suong_mai",
        name: "Rừng Sương Mai",
        tagline: "Trong lành tự nhiên, bền bỉ suốt nhiều giờ",
        description: "Khung cảnh rừng xanh đom đóm nhẹ nhàng, hươu sao rừng sương mai, khung chat xanh ngọc và tiếng rừng mưa nhiệt đới thư giãn.",
        rarity: "epic",
        vfx_preset: "forest_firefly_mist",
        beat_sync_preset: "forest_zen",
        accent_colors: &["#16a34a", "#34d399", "#065f46"],
        discount_percent: 25,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_rung_suong_mai",
            theme: "theme:v6_rung_suong_mai",
            avatar_frame: "frame_p2_thao_nguyen_04",
            banner: "v6_ban_rung_suong_mai",
            title: "title_dan_duong_dai_ngan",
            chat_bubble: "v6_bub_rung_suong_mai",
            bgm_pack: "bgm_tropical_rainforest",
            badge: "v6_badge_kim_cuong_tri_thuc",
            pet_id: "v6_pet_huou_sao_rung_xanh",
        },
    },
    ThemeComboPack {
        id: "combo_lua_phuong_hoang",
        name: "Lửa Phượng Hoàng",
        tagline: "Bừng cháy khát vọng, bứt phá giới hạn",
        description: "Sức mạnh rực rỡ của Phượng Hoàng với đôi cánh lửa, khung chat tro tàn ánh vàng, linh thú Phượng Hoàng Thái Dương và nhạc hào quang.",
        rarity: "mythic",
        vfx_preset: "phoenix_flame_rise",
        beat_sync_preset: "phoenix_ignition",
        accent_colors: &["#f97316", "#ef4444", "#fbbf24"],
        discount_percent: 30,
        bundle_price_mld: 18,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_lua_phuong_hoang",
            theme: "theme:v6_hac_long_chi_ton",
            avatar_frame: "v6_frame_canh_phuong_hoang",
            banner: "v6_ban_lua_phuong_hoang",
            title: "title_phuong_hoang_tri_thuc",
            chat_bubble: "v6_bub_lua_phuong_hoang",
            bgm_pack: "bgm_victory_aura",
            badge: "v6_badge_an_rong_hoang_kim",
            pet_id: "v6_pet_phuong_hoang_thai_duong",
        },
    },
    ThemeComboPack {
        id: "combo_lang_kinh_luong_tu",
        name: "Lăng Kính Lượng Tử",
        tagline: "Tán sắc trí tuệ đa chiều tinh khiết",
        description: "Bộ sưu tập pha lê cầu vồng tối thượng gồm Khung Lăng Kính Chí Tôn, Kỳ Lân Lượng Tử, Khung Chat tán sắc và Chuông Pha Lê.",
        rarity: "supreme",
        vfx_preset: "quantum_prism_field",
        beat_sync_preset: "prism_harmonic",
        accent_colors: &["#38bdf8", "#c084fc", "#f472b6"],
        discount_percent: 30,
        bundle_price_mld: 26,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_lang_kinh_luong_tu",
            theme: "theme:v6_ngan_ha_vo_cuc",
            avatar_frame: "v6_frame_lang_kinh_chi_ton",
            banner: "v6_ban_lang_kinh_luong_tu",
            title: "v6_title_lang_kinh_vo_song",
            chat_bubble: "v6_bub_lang_kinh_luong_tu",
            bgm_pack: "bgm_crystal_chimes",
            badge: "v6_badge_kim_cuong_tri_thuc",
            pet_id: "v6_pet_ky_lan_luong_tu",
        },
    },
    ThemeComboPack {
        id: "combo_hoai_niem_lofi_90s",
        name: "Hoài Niệm Lo-fi 90s",
        tagline: "Góc bàn học ấm áp cùng nhịp trống Lo-fi",
        description: "Không gian băng cát-xét thập niên 90 dịu mắt đi kèm mèo mướp Lo-fi, khung chat cổ điển và bản nhạc Lo-fi Đêm Khuya quen thuộc.",
        rarity: "epic",
        vfx_preset: "retro_vhs_rain",
        beat_sync_preset: "lofi_vinyl_pulse",
        accent_colors: &["#fb923c", "#a855f7", "#fde68a"],
        discount_percent: 25,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_lofi_90s_dem",
            theme: "theme:v6_lofi_90s",
            avatar_frame: "frame_p2_ky_uc_90s_20",
            banner: "v6_ban_lofi_90s",
            title: "title_p2_ky_uc_90s_20",
            chat_bubble: "v6_bub_lofi_90s",
            bgm_pack: "bgm_lofi_midnight",
            badge: "v6_badge_cyber_core_2099",
            pet_id: "v6_pet_meo_lofi_am_ap",
        },
    },
    ThemeComboPack {
        id: "combo_hoang_hon_hoc_duong",
        name: "Hoàng Hôn Học Đường",
        tagline: "Lưu giữ ánh nắng chiều rực rỡ tuổi thanh xuân",
        description: "Khung trời hoàng hôn sân trường lãng mạn kết hợp cún Shiba Hoàng Hôn, khung chat cam đào và tiếng Piano Mùa Thu sâu lắng.",
        rarity: "epic",
        vfx_preset: "sunset_campus_clouds",
        beat_sync_preset: "sunset_warm_wave",
        accent_colors: &["#f97316", "#ec4899", "#fbbf24"],
        discount_percent: 25,
        bundle_price_mld: 0,
        slots: ComboSlotsSpec {
            animated_theme: "v6_anim_hoang_hon_hoc_duong",
            theme: "theme:v6_hoang_hon_hoc_duong",
            avatar_frame: "frame_p2_chang_vang_26",
            banner: "v6_ban_hoang_hon_hoc_duong",
            title: "title_ngoi_sao_dang_len",
            chat_bubble: "v6_bub_hoang_hon_hoc_duong",
            bgm_pack: "bgm_piano_mua_thu",
            badge: "v6_badge_ngan_ha_chi_ton",
            pet_id: "v6_pet_shiba_hoang_hon",
        },
    },
];

pub fn all_v6_metas() -> impl Iterator<Item = &'static V6ItemMeta> {
    V6_EXPANSION_ITEMS
        .iter()
        .chain(V6_VOICE_PACKS.iter())
        .chain(V6_LIMITED_ITEMS.iter())
}

pub fn lookup_v6_meta(item_id: &str) -> Option<&'static V6ItemMeta> {
    let trimmed = item_id.trim();
    all_v6_metas().find(|m| {
        m.item.id.eq_ignore_ascii_case(trimmed)
            || m.item
                .id
                .strip_prefix("theme:")
                .is_some_and(|bare| bare.eq_ignore_ascii_case(trimmed))
    })
}

pub fn lookup_combo_pack(combo_id: &str) -> Option<&'static ThemeComboPack> {
    let trimmed = combo_id.trim();
    COMBO_PACKS
        .iter()
        .find(|c| c.id.eq_ignore_ascii_case(trimmed))
}

/// Deterministic rich procedural `vfx_preset` key for any legacy, Phase 2, MLD Vault, or v6 catalog item.
pub fn resolve_vfx_preset(
    item_id: &str,
    category: &str,
    rarity: &str,
    styles: &[&str],
) -> String {
    if let Some(meta) = lookup_v6_meta(item_id) {
        return meta.vfx_preset.to_string();
    }
    let primary_style = styles.first().copied().unwrap_or("minimal");
    let hash: usize = item_id
        .bytes()
        .fold(17usize, |acc, b| acc.wrapping_mul(31).wrapping_add(b as usize));

    const PRESET_POOL: &[&str] = &[
        "galaxy_starfield",
        "cyber_neon_glitch",
        "sakura_petals",
        "aurora_ribbons",
        "phoenix_flames",
        "quantum_prism",
        "celestial_wings",
        "planetary_orbit",
        "plasma_halo",
        "rainbow_refract",
        "arcane_runes",
        "ocean_biolum",
        "forest_fireflies",
        "royal_gold_sheen",
        "retro_synth_grid",
        "crystal_shimmer",
        "meteor_sweep",
        "emerald_mist",
        "ruby_ember",
        "moonlit_ripple",
    ];
    let flavor = match primary_style {
        "galaxy" => ["galaxy_starfield", "planetary_orbit", "meteor_sweep", "celestial_wings"][hash % 4],
        "cyberpunk" => ["cyber_neon_glitch", "plasma_halo", "retro_synth_grid", "quantum_prism"][hash % 4],
        "anime" => ["sakura_petals", "celestial_wings", "rainbow_refract", "moonlit_ripple"][hash % 4],
        "fire" => ["phoenix_flames", "ruby_ember", "royal_gold_sheen", "plasma_halo"][hash % 4],
        "ocean" => ["ocean_biolum", "aurora_ribbons", "moonlit_ripple", "crystal_shimmer"][hash % 4],
        "nature" => ["forest_fireflies", "emerald_mist", "sakura_petals", "moonlit_ripple"][hash % 4],
        "crystal" => ["crystal_shimmer", "quantum_prism", "rainbow_refract", "aurora_ribbons"][hash % 4],
        "classic" => ["royal_gold_sheen", "arcane_runes", "celestial_wings", "meteor_sweep"][hash % 4],
        "retro" => ["retro_synth_grid", "ruby_ember", "royal_gold_sheen", "cyber_neon_glitch"][hash % 4],
        _ => PRESET_POOL[hash % PRESET_POOL.len()],
    };
    let tier_suffix = match rarity {
        "limited" | "supreme" => "sss",
        "mythic" | "unique" => "ss",
        "legendary" => "s",
        "epic" => "sr",
        "rare" => "r",
        _ => "c",
    };
    format!("{category}_{flavor}_{tier_suffix}")
}
