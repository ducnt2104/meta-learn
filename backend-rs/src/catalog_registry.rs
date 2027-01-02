//! Authoritative server-side MetaLearn AI v3.0 Shop & Theme Catalog Registry.
//! Single source of truth for item ownership checks (403 ITEM_NOT_OWNED) and server-side purchase pricing.

use crate::catalog_phase2_data::PHASE2_EXPANSION_ITEMS;
use crate::catalog_v6_data;
use crate::catalog_v7_data;
use crate::matching::normalize_vn;
use crate::models_v3::{canonicalize_inventory_id, ShopItemOverrideDoc, ShopLimitedStockDoc, UserWalletDoc};
use crate::pagination::compute_total_pages;
use serde::Serialize;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

pub const CATALOG_VERSION: &str = "9.0.0";

/// Curated MetaLearn v9.0 High-Craft Collection:
/// 28 genuinely distinct Avatar Frames + 24 Titles + 14 Badges + 10 Chat Frames + 24 Banners + 23 Dynamic Backgrounds.
/// Zero repetitive clones, zero no-op items, progressive anti-inflation MLC + MLD pricing.
#[derive(Debug, Clone, Copy)]
pub struct CuratedV8ItemSpec {
    pub item: CatalogItem,
    pub price_mld: i64,
    #[allow(dead_code)]
    pub visual_style_key: &'static str,
}

#[allow(clippy::too_many_arguments)]
const fn v8_item(
    id: &'static str,
    name: &'static str,
    category: &'static str,
    rarity: &'static str,
    price: i64,
    price_mld: i64,
    mega_group: &'static str,
    styles: &'static [&'static str],
    description: &'static str,
    visual_style_key: &'static str,
) -> CuratedV8ItemSpec {
    CuratedV8ItemSpec {
        item: CatalogItem {
            id,
            name,
            category,
            rarity,
            price,
            free: price == 0 && price_mld == 0,
            mega_group,
            engine: "svg",
            styles,
            description,
            glb_path: None,
        },
        price_mld,
        visual_style_key,
    }
}

pub const CURATED_V8_ITEMS: &[CuratedV8ItemSpec] = &[
    // --- 20 Genuinely Distinct Avatar Frames (20 unique geometries) ---
    v8_item("v8_frame_vong_bac_toi_gian", "Vòng Bạc Tối Giản", "avatar_frames", "common", 0, 0, "profile_identity", &["minimal", "classic"], "Vòng hợp kim bạc chải xước tinh tế với 4 điểm chuẩn kiến trúc sắc nét.", "brushed_silver_ring"),
    v8_item("v8_frame_khung_kinh_mo_bac_cuc", "Khung Kính Mờ Bắc Cực", "avatar_frames", "common", 0, 0, "profile_identity", &["crystal", "minimal"], "Lớp viền kính băng trong mờ với ánh khúc xạ lạnh dịu mắt.", "arctic_frosted_glass"),
    v8_item("v8_frame_luc_giac_pha_le_bang", "Lục Giác Pha Lê Băng", "avatar_frames", "common", 120, 0, "profile_identity", &["crystal", "ocean"], "Khung lục giác cắt giác pha lê sắc sảo với tinh thể băng ở 6 đỉnh.", "ice_crystal_hex"),
    v8_item("v8_frame_khung_sach_co_dien", "Khung Sách Cổ Điển", "avatar_frames", "common", 160, 0, "profile_identity", &["classic"], "Viền hoa văn gáy sách đồng cổ cùng 4 góc chạm khắc thư viện học thuật.", "classic_bookplate"),
    v8_item("v8_frame_khien_kim_loai_hoang_gia", "Khiên Kim Loại Hoàng Gia", "avatar_frames", "rare", 360, 0, "profile_identity", &["classic"], "Khung huy hiệu vát cạnh kim loại hoàng kim cùng đinh tán danh dự.", "royal_metal_shield"),
    v8_item("v8_frame_song_bien_luu_ly", "Sóng Biển Lưu Ly", "avatar_frames", "rare", 390, 0, "profile_identity", &["ocean"], "Làn sóng lưu ly uốn lượn mềm mại điểm xuyết bọt sóng ngọc trai.", "lapis_ocean_waves"),
    v8_item("v8_frame_bat_giac_obsidian", "Bát Giác Obsidian", "avatar_frames", "rare", 420, 0, "profile_identity", &["minimal", "galaxy"], "Hình khối bát giác đá hắc diện sắc cạnh với đường chỉ ánh tím khảm tinh gọn.", "obsidian_octagon"),
    v8_item("v8_frame_khung_mach_dien_tinh_gon", "Khung Mạch Điện Tinh Gọn", "avatar_frames", "rare", 450, 0, "profile_identity", &["cyberpunk", "minimal"], "Đường dẫn vi mạch mạ vàng và nút tín hiệu công nghệ cân xứng 45 độ.", "precision_circuit_pcb"),
    v8_item("v8_frame_dai_sen_bach_ngoc", "Đài Sen Bạch Ngọc", "avatar_frames", "rare", 480, 0, "profile_identity", &["nature", "crystal"], "Cánh sen bạch ngọc chạm khắc thanh tao nâng đỡ vòng tròn chân dung.", "white_jade_lotus"),
    v8_item("v8_frame_vong_thien_van_quy_dao", "Vòng Thiên Văn Quỹ Đạo", "avatar_frames", "epic", 780, 0, "profile_identity", &["galaxy", "classic"], "Hỗn thiên nghi bằng đồng và tinh cầu chuyển động theo quỹ đạo nghiêng.", "orbital_astrolabe"),
    v8_item("v8_frame_nguyet_que_hoc_thuat_vang", "Nguyệt Quế Học Thuật Vàng", "avatar_frames", "epic", 860, 0, "profile_identity", &["classic", "nature"], "Đôi nhành nguyệt quế lá vàng rèn thủ công biểu trưng cho vinh danh thủ khoa.", "golden_laurel_wreath"),
    v8_item("v8_frame_lang_kinh_thach_anh", "Lăng Kính Thạch Anh", "avatar_frames", "epic", 890, 0, "profile_identity", &["crystal", "galaxy"], "Mặt cắt thạch anh đa diện phản chiếu ánh sáng tán sắc tinh khiết.", "quartz_prism_facets"),
    v8_item("v8_frame_canh_buom_ngoc_lam", "Cánh Bướm Ngọc Lam", "avatar_frames", "epic", 920, 0, "profile_identity", &["nature", "ocean"], "Đôi cánh bướm kính màu ngọc lam đối xứng khẽ rung nhẹ đầy nghệ thuật.", "turquoise_butterfly_wings"),
    v8_item("v8_frame_quang_cuc_quang_tinh", "Quầng Cực Quang Tĩnh", "avatar_frames", "epic", 960, 0, "profile_identity", &["galaxy", "nature"], "Dải lụa cực quang phương Bắc chuyển sắc êm dịu giữa xanh lục và tím lam.", "still_aurora_halo"),
    v8_item("v8_frame_tinh_van_ho_phach", "Tinh Vân Hổ Phách", "avatar_frames", "legendary", 5800, 16, "profile_identity", &["fire", "galaxy"], "Dòng bụi sao hổ phách ấm áp xoay nhẹ cùng cặp sao đôi rực sáng.", "amber_nebula_swirl"),
    v8_item("v8_frame_khung_sao_choi", "Khung Sao Chổi", "avatar_frames", "legendary", 6200, 18, "profile_identity", &["galaxy", "ocean"], "Ngôi sao chổi dẫn đầu vệt bụi tinh tú lướt gọn quanh quỹ đạo tròn.", "comet_arc_trail"),
    v8_item("v8_frame_vuong_mien_tinh_tu", "Vương Miện Tinh Tú", "avatar_frames", "legendary", 7200, 24, "profile_identity", &["classic", "crystal"], "Vương miện năm đỉnh đính sao tinh xảo tỏa ánh sáng bạch kim thanh lịch.", "starlight_crown"),
    v8_item("v8_frame_vong_dong_ho_co_khi", "Vòng Đồng Hồ Cơ Khí", "avatar_frames", "legendary", 7800, 26, "profile_identity", &["retro", "classic"], "Mặt số đồng hồ cơ khí với 12 vạch chia giờ và bánh răng đồng chuyển động mượt.", "mechanical_clockwork"),
    v8_item("v8_frame_nhat_thuc_vang_den", "Nhật Thực Vàng Đen", "avatar_frames", "mythic", 16500, 72, "profile_identity", &["fire", "classic"], "Vầng nhật thực hắc diện sắc nét bừng sáng điểm nhẫn kim cương hoàng kim.", "black_gold_eclipse"),
    v8_item("v8_frame_thien_ha_nguyen_ban", "Thiên Hà Nguyên Bản", "avatar_frames", "supreme", 45000, 220, "profile_identity", &["galaxy", "crystal"], "Hai nhánh xoắn ốc thiên hà đồng tâm cùng quỹ đạo tinh tú nguyên bản đẳng cấp.", "primordial_galaxy"),
    // --- 8 New MetaLearn v9.0 Bespoke Sculpted Avatar Frames (Total 28) ---
    v8_item("v9_frame_canh_pha_le_bang", "Cánh Pha Lê Băng", "avatar_frames", "rare", 680, 0, "profile_identity", &["crystal", "ocean"], "Đôi cánh tinh thể băng giá cắt giác đối xứng tỏa sương lạnh thanh khiết phương Bắc.", "crystal_ice_wings"),
    v8_item("v9_frame_vong_rune_co_ngu", "Vòng Cổ Ngữ Học Thuật", "avatar_frames", "epic", 1850, 0, "profile_identity", &["classic", "galaxy"], "Hai vòng cổ ngữ xoay ngược chiều khắc ký tự thiên văn cổ điển đầy huyền bí.", "counter_rune_rings"),
    v8_item("v9_frame_da_giac_hud", "Đa Giác HUD Chiến Thuật", "avatar_frames", "epic", 2150, 0, "profile_identity", &["cyberpunk", "minimal"], "Khung đa giác định vị quang học tương lai với vạch khóa mục tiêu xanh điện quang.", "tactical_hud_polygon"),
    v8_item("v9_frame_canh_anh_dao_roi", "Vòng Hoa Anh Đào Rơi", "avatar_frames", "epic", 2450, 0, "profile_identity", &["anime", "nature"], "Nhành anh đào thanh tú uốn quanh chân dung cùng cánh hoa hồng phấn thả trôi nhẹ.", "falling_sakura_wreath"),
    v8_item("v9_frame_ngon_lua_phuong_hoang", "Ngọn Lửa Phượng Hoàng", "avatar_frames", "legendary", 6800, 22, "profile_identity", &["fire", "classic"], "Đôi cánh lửa hoàng kim ôm lấy khung chân dung và bừng sáng ấn ký mặt trời ở đỉnh.", "phoenix_flame_crest"),
    v8_item("v9_frame_song_long_chau_nhat", "Song Long Chầu Nhật", "avatar_frames", "mythic", 16800, 75, "profile_identity", &["fire", "classic"], "Hai linh long đá hắc diện nạm vàng hoàng kim uốn lượn hướng về vầng thái dương rực rỡ.", "twin_dragon_sun"),
    v8_item("v9_frame_vuong_mien_thien_ha", "Vương Miện Thiên Hà", "avatar_frames", "supreme", 42000, 210, "profile_identity", &["galaxy", "crystal"], "Vương miện tinh tú đa tầng bao bọc bởi vòng xoắn ngân hà tím lam lấp lánh vô cực.", "galaxy_emperor_crown"),
    v8_item("v9_frame_lang_kinh_luong_tu", "Lăng Kính Lượng Tử SSS", "avatar_frames", "supreme", 52000, 265, "profile_identity", &["crystal", "cyberpunk"], "Khối lăng kính đa chiều tán sắc quang phổ cầu vồng cùng nút năng lượng lượng tử siêu việt.", "quantum_prism_sovereign"),

    // --- 14 Genuinely Distinct Titles ---
    v8_item("v8_title_hoc_gia_tre", "Học Giả Trẻ", "titles", "common", 0, 0, "profile_identity", &["minimal"], "Danh hiệu khởi đầu tinh gọn cho mọi thành viên bắt đầu hành trình học tập.", "editorial_slate"),
    v8_item("v8_title_nguoi_ham_hoc", "Người Ham Học", "titles", "common", 0, 0, "profile_identity", &["classic"], "Sắc giấy ngà cổ điển tôn vinh thói quen đọc và ghi chép bền bỉ mỗi ngày.", "parchment_ink"),
    v8_item("v8_title_ngon_den_dem", "Ngọn Đèn Thư Viện", "titles", "common", 120, 0, "profile_identity", &["classic", "fire"], "Ánh hổ phách ấm áp dành cho những giờ tự học tập trung sâu buổi tối.", "warm_amber_plate"),
    v8_item("v8_title_ky_su_tu_duy", "Kiến Trúc Sư Tư Duy", "titles", "rare", 340, 0, "profile_identity", &["minimal", "ocean"], "Phong cách bản vẽ xanh cobalt sắc sảo cho người yêu toán học và logic.", "cobalt_blueprint"),
    v8_item("v8_title_bac_thay_tap_trung", "Bậc Thầy Tập Trung", "titles", "rare", 380, 0, "profile_identity", &["nature"], "Tông ngọc bích tĩnh lặng ghi dấu kỷ luật phiên học không xao nhãng.", "jade_zen_pill"),
    v8_item("v8_title_chien_binh_on_thi", "Chiến Binh Phòng Thi", "titles", "rare", 420, 0, "profile_identity", &["fire"], "Sắc thép đỏ trầm vững vàng của thí sinh chinh phục hàng chục đề thi chuẩn.", "crimson_steel"),
    v8_item("v8_title_nha_thien_van", "Nhà Thiên Văn Trẻ", "titles", "epic", 760, 0, "profile_identity", &["galaxy"], "Ánh sao đêm chàm sâu lấp lánh bên tên người dùng tại lớp học và hồ sơ.", "indigo_starlight"),
    v8_item("v8_title_nguyet_que_bac", "Nguyệt Quế Học Thuật", "titles", "epic", 840, 0, "profile_identity", &["classic", "minimal"], "Thẻ kim loại bạc chải xước với vệt ánh sáng trượt mượt đầy uy tín.", "brushed_silver"),
    v8_item("v8_title_cuc_quang_phuong_bac", "Cực Quang Phương Bắc", "titles", "epic", 920, 0, "profile_identity", &["galaxy", "nature"], "Dải chuyển sắc ngọc lam — tím oải hương dịu mắt lấy cảm hứng từ cực quang.", "aurora_ribbon"),
    v8_item("v8_title_thu_khoa_tien_phong", "Thủ Khoa Tiên Phong", "titles", "legendary", 5800, 16, "profile_identity", &["classic"], "Ánh vàng hoàng kim sắc nét tôn vinh người dẫn đầu trên bảng xếp hạng.", "gilded_gold"),
    v8_item("v8_title_phuong_hoang_tri_thuc", "Phượng Hoàng Tri Thức", "titles", "legendary", 6900, 22, "profile_identity", &["fire"], "Sắc cam hổ phách và vàng rực tỏa khí chất bứt phá bền bỉ sau mỗi kỳ thi.", "solar_ember"),
    v8_item("v8_title_kien_truc_su_luong_tu", "Bậc Thầy Lượng Tử", "titles", "mythic", 15800, 68, "profile_identity", &["crystal", "cyberpunk"], "Hiệu ứng lăng kính ánh sáng thanh thoát cho học giả yêu khoa học hiện đại.", "quantum_prism"),
    v8_item("v8_title_vuong_mien_kim_cuong", "Vương Miện Kim Cương", "titles", "mythic", 18500, 84, "profile_identity", &["crystal", "classic"], "Ánh phản xạ kim cương bạch kim tinh khiết dành riêng cho bộ sưu tập đỉnh cao.", "diamond_foil"),
    v8_item("v8_title_huyen_thoai_metalearn", "Huyền Thoại MetaLearn", "titles", "supreme", 46000, 230, "profile_identity", &["classic", "fire"], "Danh xưng tối thượng đen-vàng nhật thực khắc dấu ấn riêng trên toàn hệ thống.", "sovereign_eclipse"),
    // --- 10 New MetaLearn v9.0 Prestige Titles (Total 24) ---
    v8_item("v9_title_nguoi_san_tri_thuc", "Người Săn Tri Thức", "titles", "common", 160, 0, "profile_identity", &["minimal", "ocean"], "Danh hiệu sắc lam mực dành cho học giả miệt mài khám phá đề mới mỗi ngày.", "knowledge_hunter"),
    v8_item("v9_title_nhip_hoc_ben_bi", "Nhịp Học Bền Bỉ", "titles", "common", 210, 0, "profile_identity", &["nature", "minimal"], "Sắc xanh ngọc dịu tôn vinh chuỗi ngày học đều đặn không bỏ lỡ phiên nào.", "steady_rhythm"),
    v8_item("v9_title_hoa_si_tu_duy", "Họa Sĩ Tư Duy", "titles", "rare", 540, 0, "profile_identity", &["anime", "galaxy"], "Chuyển sắc tím hồng nghệ thuật cho người biến sơ đồ kiến thức thành kiệt tác.", "mind_painter"),
    v8_item("v9_title_kiem_khach_logic", "Kiếm Khách Logic", "titles", "rare", 680, 0, "profile_identity", &["cyberpunk", "ocean"], "Sắc lam thép sắc bén ghi dấu tốc độ suy luận và phá giải câu vận dụng cao.", "logic_blade"),
    v8_item("v9_title_su_gia_anh_dao", "Sứ Giả Anh Đào", "titles", "epic", 1850, 0, "profile_identity", &["anime", "nature"], "Sắc hồng đào tinh khôi mang lại cảm hứng tươi mới xuyên suốt mùa thi.", "sakura_envoy"),
    v8_item("v9_title_thuyen_truong_sao", "Thuyền Trưởng Tinh Tú", "titles", "epic", 2350, 0, "profile_identity", &["galaxy", "classic"], "Dải chàm ngân hà điểm ánh vàng thiên văn cho người dẫn dắt nhóm học bứt phá.", "star_captain"),
    v8_item("v9_title_hoang_kim_hiep_si", "Hoàng Kim Hiệp Sĩ", "titles", "legendary", 6400, 18, "profile_identity", &["classic", "fire"], "Ánh giáp vàng rèn tinh xảo biểu tượng cho bản lĩnh vững vàng ở mọi bảng xếp hạng.", "golden_paladin"),
    v8_item("v9_title_chien_than_phong_thi", "Chiến Thần Phòng Thi", "titles", "legendary", 7800, 26, "profile_identity", &["fire", "classic"], "Sắc đỏ ruby cháy sáng cùng ánh vàng vinh quang dành cho cao thủ bách chiến bách thắng.", "exam_warlord"),
    v8_item("v9_title_long_vuong_tri_tue", "Long Vương Trí Tuệ", "titles", "mythic", 17500, 80, "profile_identity", &["nature", "classic"], "Khí thế rồng ngọc kết hợp vàng hoàng kim tỏa hào quang uy nghi bậc thần thoại.", "wisdom_dragon_lord"),
    v8_item("v9_title_thuc_the_sieu_viet", "Thực Thể Siêu Việt SSS", "titles", "supreme", 48000, 245, "profile_identity", &["galaxy", "crystal"], "Danh hiệu chí tôn đa sắc lăng kính với đôi cánh tinh tú dành cho đỉnh cao MetaLearn.", "transcendent_entity"),

    // --- 14 Genuinely Distinct Badges ---
    v8_item("v8_badge_khoi_hanh", "La Bàn Khởi Hành", "badges", "common", 0, 0, "profile_identity", &["minimal", "ocean"], "Biểu trưng la bàn định hướng mục tiêu học tập rõ ràng ngay từ ngày đầu.", "compass_rose"),
    v8_item("v8_badge_la_mam", "Lá Mầm Hiếu Học", "badges", "common", 0, 0, "profile_identity", &["nature"], "Chiếc lá xanh non biểu tượng cho tri thức nảy mầm từng ngày.", "botanical_sprout"),
    v8_item("v8_badge_long_vu", "Bút Lông Ghi Chép", "badges", "common", 110, 0, "profile_identity", &["classic"], "Ngòi bút lông cổ điển dành cho học giả chăm chút từng trang sổ tay.", "academic_quill"),
    v8_item("v8_badge_banh_rang", "Bánh Răng Logic", "badges", "rare", 320, 0, "profile_identity", &["minimal", "cyberpunk"], "Cặp bánh răng ăn khớp tượng trưng cho tư duy phân tích chuẩn xác.", "logic_gears"),
    v8_item("v8_badge_cu_meo", "Cú Mèo Thông Thái", "badges", "rare", 360, 0, "profile_identity", &["classic", "galaxy"], "Phù hiệu cú mèo hình học biểu tượng cho sự sáng suốt và bền bỉ.", "sage_owl"),
    v8_item("v8_badge_pha_le_nguyen_tu", "Quỹ Đạo Nguyên Tử", "badges", "rare", 400, 0, "profile_identity", &["crystal", "ocean"], "Ba vòng quỹ đạo electron trong khối lục giác pha lê khoa học.", "atomic_orbit"),
    v8_item("v8_badge_hoa_sen_ngoc", "Liên Hoa Bạch Ngọc", "badges", "epic", 740, 0, "profile_identity", &["nature", "crystal"], "Đóa sen chạm ngọc tĩnh tại giữ tâm trí vững vàng trước mọi kỳ thi.", "jade_lotus"),
    v8_item("v8_badge_khien_luc_bao", "Khiên Ngọc Lục Bảo", "badges", "epic", 820, 0, "profile_identity", &["nature", "classic"], "Chiếc khiên ngọc lục bảo đa giác bảo vệ chuỗi học tập bất bại.", "emerald_shield"),
    v8_item("v8_badge_lang_kinh_sang_tao", "Lăng Kính Sáng Tạo", "badges", "epic", 890, 0, "profile_identity", &["crystal", "galaxy"], "Lăng kính tam giác tách chùm ánh sáng tri thức thành nhiều góc nhìn sắc bén.", "optical_prism"),
    v8_item("v8_badge_nguyet_que_vang", "Nguyệt Quế Hoàng Kim", "badges", "legendary", 5600, 16, "profile_identity", &["classic"], "Vòng nguyệt quế vàng ôm lấy ngọn đuốc học thuật rực sáng.", "golden_laurel"),
    v8_item("v8_badge_tinh_cau_ngan_ha", "Tinh Cầu Ngân Hà", "badges", "legendary", 6400, 20, "profile_identity", &["galaxy"], "Hành tinh có vành đai nghiêng đặt trong tấm khiên lam ngọc sâu thẳm.", "ringed_planet"),
    v8_item("v8_badge_canh_phuong_hoang", "Cánh Phượng Hoàng Kim", "badges", "mythic", 15200, 65, "profile_identity", &["fire", "classic"], "Đôi cánh phượng hoàng chạm vàng biểu tượng cho tinh thần vươn lên mạnh mẽ.", "phoenix_wings"),
    v8_item("v8_badge_an_chuong_thoi_gian", "Đồng Hồ Thiên Văn", "badges", "mythic", 17800, 78, "profile_identity", &["retro", "classic"], "Đồng hồ cát khắc vàng lồng trong ấn chương bát giác tinh xảo.", "astral_hourglass"),
    v8_item("v8_badge_vuong_quyen_tri_thuc", "Vương Quyền Tri Thức", "badges", "supreme", 42000, 210, "profile_identity", &["classic", "crystal"], "Vương miện kim cương đa tầng dành cho học giả chinh phục đỉnh cao.", "sovereign_crown"),

    // --- 10 Genuinely Distinct Chat Frames ---
    v8_item("v8_bubble_tinh_gian_lam", "Tinh Giản Lam Ngọc", "chat_bubbles", "common", 0, 0, "social_chat", &["minimal", "ocean"], "Khung tin nhắn xanh lam tinh gọn, độ tương phản chuẩn và dễ đọc mọi lúc.", "clean_slate"),
    v8_item("v8_bubble_giay_hoc_thuat", "Giấy Học Thuật Ấm", "chat_bubbles", "common", 0, 0, "social_chat", &["classic"], "Chất giấy ngà kẻ dòng nhẹ với viền mực cổ điển sang trọng.", "ruled_paper"),
    v8_item("v8_bubble_bac_ha_suong", "Bạc Hà Sương Mai", "chat_bubbles", "common", 140, 0, "social_chat", &["nature"], "Tông xanh ngọc dịu mát điểm nhấn góc lá thanh thoát cho nhóm học.", "mint_botanical"),
    v8_item("v8_bubble_kinh_bang_bac_cuc", "Kính Băng Bắc Cực", "chat_bubbles", "rare", 360, 0, "social_chat", &["crystal", "ocean"], "Mặt kính mờ ánh băng cùng đường phản sáng tinh khiết phía mép trên.", "arctic_glass"),
    v8_item("v8_bubble_mach_dien_so", "Mạch Điện Tinh Gọn", "chat_bubbles", "rare", 420, 0, "social_chat", &["cyberpunk", "minimal"], "Nền tối hắc diện đi kèm ngoặc góc kỹ thuật ánh lam chính xác.", "circuit_hud"),
    v8_item("v8_bubble_hoa_dao_kyoto", "Sắc Đào Kyoto", "chat_bubbles", "epic", 740, 0, "social_chat", &["anime", "nature"], "Bề mặt lụa hồng trầm điểm cánh anh đào tinh tế cho phòng trò chuyện.", "sakura_silk"),
    v8_item("v8_bubble_cuc_quang_ngoc", "Cực Quang Ngọc Bích", "chat_bubbles", "epic", 860, 0, "social_chat", &["galaxy", "nature"], "Dải cực quang xanh lục và chàm lam trượt nhẹ dọc viền khung tin nhắn.", "aurora_ribbon"),
    v8_item("v8_bubble_hoang_gia_vang", "Hoàng Gia Ánh Kim", "chat_bubbles", "legendary", 5600, 16, "social_chat", &["classic"], "Khung satin nâu trầm viền chỉ vàng kép chạm góc cổ điển đẳng cấp.", "royal_gilded"),
    v8_item("v8_bubble_tinh_van_sau", "Tinh Vân Ngân Hà", "chat_bubbles", "mythic", 15000, 64, "social_chat", &["galaxy"], "Bầu trời tinh vân sâu thẳm điểm những đốm sao nhỏ sắc nét.", "cosmic_starfield"),
    v8_item("v8_bubble_nhat_thuc_chi_ton", "Nhật Thực Chí Tôn", "chat_bubbles", "supreme", 39000, 195, "social_chat", &["fire", "classic"], "Nền obsidian sâu thẳm cùng ánh quét vàng nhật thực sắc sảo.", "eclipse_foil"),

    // --- 24 Genuinely Distinct Profile Banners (10 v8 + 14 v9 Multi-Layer Animated) ---
    v8_item("v8_banner_binh_minh_hoc_thuat", "Bình Minh Học Thuật", "banners", "common", 0, 0, "profile_identity", &["classic", "minimal"], "Đường chân trời bình minh ấm áp với các cung mặt trời hình học thanh lịch.", "academic_dawn"),
    v8_item("v8_banner_giay_luoi_toi_gian", "Bản Vẽ Kiến Trúc", "banners", "common", 0, 0, "profile_identity", &["minimal", "ocean"], "Nền giấy thiết kế kẻ lưới mảnh cùng đường compa toán học tối giản.", "blueprint_draft"),
    v8_item("v8_banner_song_bien_luu_ly", "Sóng Biển Lưu Ly", "banners", "common", 160, 0, "profile_identity", &["ocean"], "Lớp sóng đại dương lưu ly nhiều tầng ánh trăng thanh bình.", "lapis_waves"),
    v8_item("v8_banner_thu_vien_co_dien", "Thư Viện Ánh Nến", "banners", "rare", 380, 0, "profile_identity", &["classic"], "Khung vòm thư viện cổ điển ngập tràn ánh sáng hổ phách ấm cúng.", "candlelit_library"),
    v8_item("v8_banner_rung_thong_suong", "Rừng Thông Sương Sớm", "banners", "rare", 420, 0, "profile_identity", &["nature"], "Dãy núi rừng thông nhiều tầng trong sương sớm cùng ánh đom đóm dịu.", "misty_pine_ridge"),
    v8_item("v8_banner_vuon_anh_dao", "Vườn Anh Đào Mùa Thi", "banners", "epic", 780, 0, "profile_identity", &["anime", "nature"], "Bầu trời hoàng hôn tím hồng điểm cành hoa anh đào và cánh hoa bay nhẹ.", "kyoto_sakura"),
    v8_item("v8_banner_cuc_quang_bac_cuc", "Cực Quang Bắc Cực", "banners", "epic", 920, 0, "profile_identity", &["galaxy", "nature"], "Dải cực quang uốn lượn mềm mại phía trên rặng núi tuyết phương Bắc.", "polar_aurora"),
    v8_item("v8_banner_tram_thien_van", "Đài Thiên Văn Hoàng Kim", "banners", "legendary", 6200, 18, "profile_identity", &["galaxy", "classic"], "Vòng thiên cầu hoàng kim, bản đồ chòm sao và quỹ đạo hành tinh cổ điển.", "gilded_observatory"),
    v8_item("v8_banner_nhat_thuc_hoang_kim", "Nhật Thực Hoàng Kim", "banners", "mythic", 16500, 72, "profile_identity", &["fire", "classic"], "Vầng nhật thực toàn phần tỏa hào quang vàng rực trên nền trời obsidian.", "solar_eclipse_horizon"),
    v8_item("v8_banner_thien_ha_nguyen_ban", "Thiên Hà Nguyên Bản", "banners", "supreme", 46000, 235, "profile_identity", &["galaxy", "crystal"], "Toàn cảnh dải ngân hà xoắn ốc đa tầng kết hợp quỹ đạo tinh tú và sao băng.", "primordial_galaxy_vista"),
    // --- 14 New MetaLearn v9.0 Multi-Layer Animated Profile Banners ---
    v8_item("v9_banner_may_troi_binh_minh", "Mây Trôi Bình Minh", "banners", "common", 180, 0, "profile_identity", &["classic", "nature"], "Lớp mây hồng phấn và ánh nắng sớm lững lờ trôi ngang chân trời học thuật.", "dawn_clouds_drift"),
    v8_item("v9_banner_suoi_nguon_ngoc", "Suối Nguồn Ngọc Bích", "banners", "common", 220, 0, "profile_identity", &["nature", "ocean"], "Dòng suối pha lê xanh ngọc trong vắt gợn sóng nhẹ qua những phiến đá mịn.", "jade_crystal_spring"),
    v8_item("v9_banner_pho_dem_lofi", "Phố Đêm Lo-Fi Ấm Áp", "banners", "rare", 520, 0, "profile_identity", &["retro", "minimal"], "Ánh đèn cửa sổ ấm áp trên con phố đêm mưa bụi tạo không gian ôn bài sâu lắng.", "lofi_night_street"),
    v8_item("v9_banner_ho_sen_anh_trang", "Hồ Sen Ánh Trăng", "banners", "rare", 580, 0, "profile_identity", &["nature", "classic"], "Ánh trăng rằm phản chiếu xuống mặt hồ sen thanh tịnh cùng đom đóm lấp lánh.", "moonlit_lotus_lake"),
    v8_item("v9_banner_rung_phong_thu", "Rừng Phong Mùa Thu", "banners", "rare", 640, 0, "profile_identity", &["nature", "classic"], "Tán lá phong đỏ hổ phách chao nghiêng theo gió chiều thu vàng rực rỡ.", "autumn_maple_woods"),
    v8_item("v9_banner_song_nang_luong_neon", "Sóng Năng Lượng Neon", "banners", "epic", 1850, 0, "profile_identity", &["cyberpunk", "galaxy"], "Dải sóng điện quang hồng neon và xanh cyan cuộn trào đậm chất Cyberpunk 2099.", "neon_energy_waves"),
    v8_item("v9_banner_thac_ngoc_luc_bao", "Thác Ngọc Lục Bảo", "banners", "epic", 2050, 0, "profile_identity", &["nature", "ocean"], "Dòng thác ngọc lục bảo nhiều tầng đổ xuống màn sương sáng mát lành.", "emerald_cascade"),
    v8_item("v9_banner_doi_oai_huong", "Đồi Oải Hương Gió Mát", "banners", "epic", 2250, 0, "profile_identity", &["nature", "anime"], "Sóng hoa oải hương tím dịu uốn lượn dưới bầu trời hoàng hôn thanh bình.", "lavender_breeze_ridge"),
    v8_item("v9_banner_mua_sao_bang_chi_ton", "Mưa Sao Băng Chí Tôn", "banners", "legendary", 6200, 18, "profile_identity", &["galaxy", "classic"], "Những vệt sao băng hoàng kim băng chéo bầu trời đêm rực sáng trên hồ sơ.", "sovereign_meteor_rain"),
    v8_item("v9_banner_dai_duong_san_ho", "Đại Dương San Hô Sâu", "banners", "legendary", 6900, 22, "profile_identity", &["ocean", "nature"], "Rạn san hô phát quang huyền ảo cùng tia sáng khúc xạ và bọt biển lung linh.", "bioluminescent_coral"),
    v8_item("v9_banner_phuong_hoang_tai_sinh", "Phượng Hoàng Tái Sinh", "banners", "mythic", 16200, 70, "profile_identity", &["fire", "classic"], "Đôi cánh phượng hoàng lửa vươn cao giữa bầu trời hoàng hôn và tàn lửa hoàng kim.", "phoenix_rebirth_sky"),
    v8_item("v9_banner_chan_troi_luong_tu", "Chân Trời Lượng Tử", "banners", "mythic", 18900, 86, "profile_identity", &["cyberpunk", "crystal"], "Lưới chân trời lượng tử đa chiều tỏa ánh cầu vồng khoa học công nghệ tương lai.", "quantum_horizon_grid"),
    v8_item("v9_banner_lanh_dia_hac_long", "Lãnh Địa Hắc Long SSS", "banners", "supreme", 42000, 210, "profile_identity", &["fire", "classic"], "Đỉnh núi đá hắc diện phủ mây vàng hoàng kim cùng hào quang Hắc Long uy nghiêm.", "obsidian_dragon_domain"),
    v8_item("v9_banner_vu_tru_sieu_viet", "Vũ Trụ Siêu Việt SSS", "banners", "supreme", 54000, 280, "profile_identity", &["galaxy", "crystal"], "Tuyệt tác thiên hà xoắn ốc, cực quang đa sắc và mưa sao băng ở đẳng cấp tối thượng.", "transcendent_cosmos_vista"),

    // --- 23 Additional Signature Dynamic Backgrounds (total 25 with `bg_luoi_suong_mai` & `bg_cuc_quang_bac_au`) ---
    v8_item("bg_dom_dom_dai_ngan", "Đom Đóm Đại Ngàn", "backgrounds", "common", 0, 0, "spaces_bg", &["nature"], "Đàn đom đóm ánh vàng dịu nhẹ bay lượn trong rừng đêm yên tĩnh.", "forest_fireflies"),
    v8_item("bg_song_bien_em_dem", "Sóng Biển Êm Đềm", "backgrounds", "common", 0, 0, "spaces_bg", &["ocean"], "Những dải sóng biển xanh ngọc gợn nhẹ mang lại cảm giác thư thái khi tự học.", "calm_ocean_waves"),
    v8_item("bg_vuon_anh_dao_kyoto", "Vườn Anh Đào Kyoto", "backgrounds", "rare", 520, 0, "spaces_bg", &["anime", "nature"], "Cánh hoa anh đào hồng phấn thả trôi nhẹ nhàng trên nền hoàng hôn Kyoto.", "kyoto_sakura_garden"),
    v8_item("bg_thien_ha_xoay_vo_tan", "Thiên Hà Xoáy Vô Tận", "backgrounds", "legendary", 5800, 16, "spaces_bg", &["galaxy"], "Nhánh xoắn ốc thiên hà xoay mượt mà cùng hàng nghìn tinh tú xa xăm.", "spiral_galaxy_endless"),
    v8_item("bg_mua_sao_bang_chi_ton", "Mưa Sao Băng Chí Tôn", "backgrounds", "legendary", 6400, 20, "spaces_bg", &["galaxy", "classic"], "Những vệt sao băng hoàng kim rực sáng băng qua bầu trời đêm sâu thẳm.", "sovereign_meteor_shower"),
    v8_item("bg_ho_sen_trang_ram", "Hồ Sen Trăng Rằm", "backgrounds", "rare", 560, 0, "spaces_bg", &["nature", "classic"], "Mặt hồ sen thanh tịnh phản chiếu ánh trăng rằm dịu mắt cho phiên ôn tập tối.", "moonlit_lotus_pond"),
    v8_item("bg_rung_truc_suong_mu", "Rừng Trúc Sương Mù", "backgrounds", "rare", 600, 0, "spaces_bg", &["nature", "minimal"], "Rừng trúc xanh thẫm ẩn hiện trong làn sương sớm tĩnh lặng.", "misty_bamboo_grove"),
    v8_item("bg_thu_vien_anh_nen", "Thư Viện Ánh Nến", "backgrounds", "rare", 640, 0, "spaces_bg", &["classic"], "Không gian thư viện học thuật cổ điển ấm áp ánh nến và hạt bụi vàng.", "candlelit_library_bg"),
    v8_item("bg_dinh_tuyet_ngan_ha", "Đỉnh Tuyết Ngân Hà", "backgrounds", "epic", 1750, 0, "spaces_bg", &["crystal", "galaxy"], "Đỉnh núi tuyết phủ sương dưới bầu trời ngân hà trong vắt.", "snowpeak_milkyway"),
    v8_item("bg_dai_duong_san_ho", "Đại Dương San Hô", "backgrounds", "epic", 1900, 0, "spaces_bg", &["ocean", "nature"], "Rạn san hô phát quang xanh lam dịu nhẹ cùng bọt khí chuyển động chậm.", "coral_reef_ocean"),
    v8_item("bg_hoang_hon_phuong_hoang", "Hoàng Hôn Phượng Hoàng", "backgrounds", "epic", 2100, 0, "spaces_bg", &["fire"], "Ánh hoàng hôn cam đỏ rực rỡ với đốm tàn lửa bay lên đầy cảm hứng.", "phoenix_sunset"),
    v8_item("bg_mua_pho_dem_lofi", "Mưa Phố Đêm Lo-fi", "backgrounds", "epic", 2250, 0, "spaces_bg", &["retro", "minimal"], "Hạt mưa lướt nhẹ trên khung cửa kính nhìn ra phố đêm ánh đèn ấm áp.", "lofi_rainy_night"),
    v8_item("bg_tinh_van_ho_phach", "Tinh Vân Hổ Phách", "backgrounds", "legendary", 6000, 18, "spaces_bg", &["fire", "galaxy"], "Đám mây tinh vân hổ phách cuộn xoáy ấm áp cùng cụm sao đôi.", "amber_nebula_bg"),
    v8_item("bg_nhat_thuc_hoang_kim", "Nhật Thực Hoàng Kim", "backgrounds", "mythic", 16500, 74, "spaces_bg", &["fire", "classic"], "Vầng nhật thực toàn phần tỏa hào quang vàng rực trên nền trời obsidian.", "golden_eclipse_bg"),
    v8_item("bg_lang_kinh_pha_le", "Lăng Kính Pha Lê", "backgrounds", "epic", 2400, 0, "spaces_bg", &["crystal"], "Các mặt cắt pha lê khúc xạ ánh sáng sắc nét chuyển động chậm.", "crystal_prism_bg"),
    v8_item("bg_loi_dien_thanh_long", "Lôi Điện Thanh Long", "backgrounds", "legendary", 6800, 22, "spaces_bg", &["cyberpunk", "ocean"], "Tia lôi điện ngọc bích uốn lượn uy nghiêm xuyên qua tầng mây đêm.", "azure_dragon_lightning"),
    v8_item("bg_hac_long_chi_ton", "Hắc Long Chí Tôn", "backgrounds", "mythic", 19500, 92, "spaces_bg", &["fire", "galaxy"], "Lãnh địa Hắc Long huyền bí với đường ánh kim và mây tro rực sáng.", "obsidian_dragon_realm"),
    v8_item("bg_ban_do_sao_co", "Bản Đồ Sao Cổ", "backgrounds", "rare", 680, 0, "spaces_bg", &["classic", "galaxy"], "Bản đồ thiên văn cổ khắc đường chòm sao và quỹ đạo hoàng kim tinh tế.", "ancient_star_chart"),
    v8_item("bg_doi_oai_huong_gio", "Đồi Oải Hương Gió", "backgrounds", "rare", 620, 0, "spaces_bg", &["nature", "anime"], "Đồi hoa oải hương tím dịu đung đưa theo làn gió hoàng hôn.", "lavender_breeze_hills"),
    v8_item("bg_thac_ngoc_luc_bao", "Thác Ngọc Lục Bảo", "backgrounds", "epic", 2050, 0, "spaces_bg", &["nature", "ocean"], "Dòng thác xanh ngọc bích đổ xuống màn sương mờ tươi mát.", "emerald_waterfall"),
    v8_item("bg_chan_troi_quang_hoc", "Chân Trời Quang Học", "backgrounds", "epic", 2450, 0, "spaces_bg", &["cyberpunk", "crystal"], "Lưới chân trời quang học tinh gọn phản chiếu dải ánh sáng lam tím.", "optical_horizon"),
    v8_item("bg_rung_phong_mua_thu", "Rừng Phong Mùa Thu", "backgrounds", "rare", 660, 0, "spaces_bg", &["nature", "classic"], "Lá phong đỏ cam chầm chậm rơi giữa khu rừng thu nắng nhẹ.", "autumn_maple_forest"),
    v8_item("bg_vu_tru_sieu_viet_sss", "Vũ Trụ Siêu Việt SSS", "backgrounds", "supreme", 48000, 250, "spaces_bg", &["galaxy", "crystal"], "Không gian vũ trụ đa chiều siêu việt kết hợp tinh vân, sao băng và vòng quang phổ.", "transcendent_universe_sss"),
];

/// MetaLearn v9.0 Expanded Curated Storefront Catalog (24 Bespoke Avatars + 16 Dark Sticker Packs + 16 Study Pets).
/// Overrides matching legacy IDs with progressive anti-inflation prices + rich unique descriptions while appending all new v9 IDs.
pub const CURATED_V9_EXPANDED_ITEMS: &[CuratedV8ItemSpec] = &[
    // --- 24 Bespoke Avatars ---
    v8_item("avatar_hoc_gia_lam_ngoc", "Học Giả Thư Viện Lam Ngọc", "avatars", "common", 0, 0, "profile_identity", &["classic", "minimal"], "Chân dung học giả đeo kính tròn cổ điển bên đèn bàn ấm và trang sổ ghi chép.", "scholar_glasses"),
    v8_item("avatar_chibi_nang_dong", "Chibi Năng Động Mùa Thi", "avatars", "common", 0, 0, "profile_identity", &["anime"], "Nhân vật chibi đeo băng đô quyết tâm với đôi mắt sao lấp lánh tràn năng lượng.", "chibi_headband"),
    v8_item("avatar_pha_le_toi_gian", "Lăng Kính Tối Giản Bắc Âu", "avatars", "common", 150, 0, "profile_identity", &["minimal", "crystal"], "Biểu tượng chân dung cắt giác pha lê hiện đại dành cho người yêu phong cách gọn gàng.", "minimal_prism"),
    v8_item("avatar_cu_meo_tri_thuc", "Cú Mèo Học Thuật Đeo Kính", "avatars", "common", 180, 0, "profile_identity", &["classic", "nature"], "Linh vật cú mèo đội mũ tốt nghiệp xanh navy biểu trưng cho sự sáng suốt bền bỉ.", "owl_scholar"),
    v8_item("avatar_meo_tra_sua_chibi", "Mèo Chibi Đọc Sách Đêm", "avatars", "common", 220, 0, "profile_identity", &["anime", "classic"], "Chú mèo tai cụp ôm quyển sổ công thức cùng ánh đèn vàng ấm áp dễ thương.", "cat_reader"),
    v8_item("avatar_mac_khach_thu_phap", "Mặc Khách Thư Pháp Cổ Phong", "avatars", "rare", 480, 0, "profile_identity", &["classic"], "Chân dung thi sĩ mặc áo dài mực tàu bên nhành trúc xanh và ấn triện son đỏ.", "ancient_calligrapher"),
    v8_item("avatar_nu_sinh_anh_dao", "Thiếu Nữ Anh Đào Kyoto", "avatars", "rare", 540, 0, "profile_identity", &["anime", "nature"], "Gương mặt thanh tú điểm kẹp hoa anh đào hồng phấn giữa làn gió mùa ôn thi.", "sakura_student"),
    v8_item("avatar_cao_tuyet_bac_cuc", "Tiểu Cáo Tuyết Băng Giá", "avatars", "rare", 620, 0, "profile_identity", &["crystal", "nature"], "Linh vật cáo tuyết tai nhọn đeo khăn choàng ngọc lam toát lên sự điềm tĩnh.", "arctic_fox_mascot"),
    v8_item("avatar_nha_hoa_hoc_tre", "Nhà Giả Kim Phòng Thí Nghiệm", "avatars", "rare", 680, 0, "profile_identity", &["classic", "nature"], "Học giả đeo kính bảo hộ khoa học bên bình cầu phát sáng lục bảo rực rỡ.", "alchemist_lab"),
    v8_item("avatar_phi_hanh_gia_tre", "Phi Hành Gia Khám Phá Sao", "avatars", "rare", 750, 0, "profile_identity", &["galaxy", "ocean"], "Mũ phi hành gia phản chiếu cả bầu trời sao và quỹ đạo hành tinh xa xăm.", "astro_helmet"),
    v8_item("avatar_cyber_hacker_lam", "Kỹ Sư Cyber Kính Quang Học", "avatars", "epic", 1650, 0, "profile_identity", &["cyberpunk"], "Phong cách tương lai với kính HUD điện quang xanh lam và tai nghe ánh neon.", "cyber_visor"),
    v8_item("avatar_hoc_gia_thien_van", "Nhà Thiên Văn Đài Tinh Tú", "avatars", "epic", 1850, 0, "profile_identity", &["galaxy", "classic"], "Áo choàng chàm sâu thêu chòm sao vàng cùng vòng thiên cầu xoay nhẹ sau lưng.", "astronomer_mage"),
    v8_item("avatar_linh_vat_rong_con", "Tiểu Long Ngọc Bích", "avatars", "epic", 2100, 0, "profile_identity", &["nature", "classic"], "Linh vật rồng con phương Đông ngậm viên ngọc trí tuệ ánh sáng lục bảo.", "jade_dragon_cub"),
    v8_item("avatar_kiem_khach_co_phong", "Kiếm Khách Bạch Ngọc Cổ Phong", "avatars", "epic", 2250, 0, "profile_identity", &["classic", "crystal"], "Khí chất thư sinh cổ phong đội nón lụa trắng cùng ánh trăng bạc thanh tao.", "jade_swordsman"),
    v8_item("avatar_nu_chien_binh_toan", "Nữ Chiến Binh Hình Học", "avatars", "epic", 2450, 0, "profile_identity", &["minimal", "crystal"], "Chân dung sắc sảo đội vương miện đa diện bạc giữa các đường tọa độ phát sáng.", "geometry_valkyrie"),
    v8_item("avatar_thuy_thu_dai_duong", "Thuyền Trưởng Đại Dương Sâu", "avatars", "epic", 2650, 0, "profile_identity", &["ocean", "classic"], "Đội mũ thuyền trưởng viền vàng đồng cùng chiếc la bàn ánh xanh lưu ly.", "ocean_captain"),
    v8_item("avatar_cyber_samurai", "Chiến Binh Cyber Samurai 2099", "avatars", "legendary", 5800, 18, "profile_identity", &["cyberpunk"], "Mặt nạ chiến giáp ánh hồng neon và đường kiếm năng lượng cắt ngang đêm số.", "cyber_samurai"),
    v8_item("avatar_hoc_gia_hoang_gia", "Đại Học Sĩ Hoàng Gia", "avatars", "legendary", 6800, 22, "profile_identity", &["classic"], "Lễ phục nhung đỏ thẫm nạm chỉ vàng hoàng kim cùng huy chương thủ khoa tối cao.", "royal_grand_scholar"),
    v8_item("avatar_su_gia_cuc_quang", "Sứ Giả Cực Quang Phương Bắc", "avatars", "legendary", 7600, 28, "profile_identity", &["galaxy", "nature"], "Tóc ánh bạc lấp lánh giữa dải lụa cực quang xanh lục và chàm tím mê hoặc.", "aurora_herald"),
    v8_item("avatar_ho_ly_tinh_tu", "Cửu Vĩ Hồ Ly Ánh Trăng", "avatars", "legendary", 8400, 32, "profile_identity", &["classic", "galaxy"], "Mặt nạ hồ ly cổ phong viền vàng kim tỏa vầng sáng huyền ảo giữa đêm trăng.", "celestial_kitsune"),
    v8_item("avatar_than_thoai_phuong_hoang", "Phượng Hoàng Lửa Thần Thoại", "avatars", "mythic", 16500, 72, "profile_identity", &["fire", "classic"], "Hóa thân phượng hoàng lửa tái sinh với đôi cánh rực rỡ và ấn ký mặt trời.", "phoenix_sovereign"),
    v8_item("avatar_ky_su_luong_tu_ss", "Kiến Trúc Sư Lượng Tử SS", "avatars", "mythic", 19800, 92, "profile_identity", &["cyberpunk", "crystal"], "Chân dung ánh sáng đa chiều bao quanh bởi quỹ đạo nguyên tử và tinh thể holographic.", "quantum_architect"),
    v8_item("avatar_hac_long_chi_ton_sss", "Hắc Long Chí Tôn SSS", "avatars", "supreme", 42000, 210, "profile_identity", &["fire", "classic"], "Chiến giáp đá hắc diện khắc ấn rồng vàng hoàng kim biểu trưng cho vị thế dẫn đầu.", "obsidian_dragon_emperor"),
    v8_item("avatar_thuong_ton_vu_tru", "Thượng Tôn Vũ Trụ SSS", "avatars", "supreme", 54000, 280, "profile_identity", &["galaxy", "crystal"], "Chân dung tinh linh thiên hà với vương miện tinh tú và hào quang lăng kính vô cực.", "cosmic_sovereign"),

    // --- 16 Dark / Glassmorphic Sticker Packs ---
    v8_item("sticker_hoc_tap_co_ban", "Nhãn Học Tập Cơ Bản", "stickers", "common", 0, 0, "social_chat", &["minimal"], "Bộ nhãn dán thân thiện cho giờ ôn bài, hỏi đáp công thức và khích lệ bạn học.", "sticker_study_basic"),
    v8_item("sticker_cam_xuc_vui", "Biểu Cảm Khích Lệ", "stickers", "common", 0, 0, "social_chat", &["nature"], "Lan tỏa tinh thần tích cực và sẻ chia trong lớp học và phòng tự học chung.", "sticker_cheerful"),
    v8_item("sticker_toan_ly_hoa", "Khoa Học Tự Nhiên", "stickers", "common", 180, 0, "social_chat", &["ocean", "minimal"], "Nhãn dán hình học, nguyên tử và phản ứng hóa học cho hội yêu Toán – Lý – Hóa.", "sticker_stem"),
    v8_item("sticker_tra_sua_giai_lao", "Trà Sữa & Giải Lao", "stickers", "common", 220, 0, "social_chat", &["retro", "anime"], "Những khoảnh khắc thư giãn nạp năng lượng giữa các phiên Pomodoro căng thẳng.", "sticker_boba_break"),
    v8_item("sticker_meo_on_thi", "Mèo Chăm Ôn Thi", "stickers", "rare", 520, 0, "social_chat", &["anime", "classic"], "Chú mèo thư viện tinh nghịch tiếp thêm động lực cho từng buổi giải đề.", "sticker_study_cat"),
    v8_item("sticker_cu_dem_tri_thuc", "Cú Đêm Tri Thức", "stickers", "rare", 580, 0, "social_chat", &["galaxy", "classic"], "Dành cho những phiên tự học yên tĩnh bên ánh đèn vàng cùng hội bạn đêm khuya.", "sticker_night_owl"),
    v8_item("sticker_hoi_ban_phong_hoc", "Hội Bạn Phòng Học Chung", "stickers", "rare", 640, 0, "social_chat", &["ocean", "nature"], "Gọi nhau vào phòng Pomodoro, nhắc giờ nghỉ và ăn mừng hoàn thành mục tiêu nhóm.", "sticker_costudy_squad"),
    v8_item("sticker_tham_tu_sua_sai", "Thám Tử Sửa Lỗi Sai", "stickers", "rare", 720, 0, "social_chat", &["classic", "cyberpunk"], "Biến mỗi câu làm sai thành điểm cộng nhớ lâu với phong cách thám tử tinh anh.", "sticker_bug_detective"),
    v8_item("sticker_cyber_bot", "Trợ Lý Cyber Bot", "stickers", "epic", 1750, 0, "social_chat", &["cyberpunk"], "Nhãn dán công nghệ neon năng động dành riêng cho cộng đồng yêu lập trình và AI.", "sticker_cyber_bot"),
    v8_item("sticker_le_hoi_viet", "Sắc Màu Lễ Hội Việt", "stickers", "epic", 1950, 0, "social_chat", &["fire", "classic"], "Đèn lồng, hoa mai, pháo hoa mang không khí rộn ràng ấm áp vào mọi phòng trò chuyện.", "sticker_vn_festival"),
    v8_item("sticker_tinh_linh_cuc_quang", "Tinh Linh Cực Quang", "stickers", "epic", 2250, 0, "social_chat", &["galaxy", "nature"], "Dải sắc xanh lục bảo và tím lam phương Bắc phát sáng dịu dàng khi gửi tin nhắn.", "sticker_aurora_spirit"),
    v8_item("sticker_anh_dao_mua_thi", "Cánh Đào Mùa Thi", "stickers", "epic", 2450, 0, "social_chat", &["anime", "nature"], "Sắc hoa anh đào dịu nhẹ kèm lời chúc thi cử đỗ đạt cho mùa kiểm tra học kỳ.", "sticker_sakura_exam"),
    v8_item("sticker_chien_binh_diem_10", "Chiến Binh Điểm 10", "stickers", "legendary", 5800, 16, "social_chat", &["fire", "classic"], "Tôn vinh bản lĩnh vượt đề khó và tinh thần bứt phá dẫn đầu bảng xếp hạng.", "sticker_perfect_ten"),
    v8_item("sticker_rong_vang_hoc_gia", "Rồng Vàng Học Giả", "stickers", "legendary", 6900, 24, "social_chat", &["fire", "classic"], "Biểu tượng rồng vàng uy nghiêm mang khí thế bách chiến bách thắng mỗi kỳ thi.", "sticker_golden_dragon"),
    v8_item("sticker_phuong_hoang_but_pha", "Phượng Hoàng Bứt Phá", "stickers", "mythic", 15500, 68, "social_chat", &["fire", "galaxy"], "Bộ nhãn thần thoại ánh lửa hoàng kim thắp sáng động lực sau mọi thử thách.", "sticker_phoenix_rise"),
    v8_item("sticker_vu_tru_sieu_viet", "Vũ Trụ Siêu Việt SSS", "stickers", "supreme", 38000, 190, "social_chat", &["galaxy", "crystal"], "Bộ nhãn chí tôn ánh sao đa sắc dành riêng cho nhà sưu tầm huyền thoại.", "sticker_cosmic_sss"),

    // --- 16 Expressive Animated Study Pets ---
    v8_item("pet_cu_tri_thuc", "Cú Tri Thức", "pets", "common", 0, 0, "profile_identity", &["classic"], "Chú cú tinh anh thích lắng nghe bạn ôn bài và gật gù mỗi khi bạn giải đúng câu khó.", "pet_owl"),
    v8_item("pet_meo_sach", "Mèo Thư Viện", "pets", "common", 0, 0, "profile_identity", &["classic", "anime"], "Chú mèo vàng ấm áp cuộn tròn bên góc bàn học, cổ vũ nhịp ôn luyện đều đặn mỗi ngày.", "pet_cat"),
    v8_item("pet_soc_ghi_chep", "Sóc Ghi Chép", "pets", "common", 220, 0, "profile_identity", &["nature"], "Nhanh nhẹn, chăm chỉ gom góp từng mảnh kiến thức nhỏ thành kho báu ôn thi lớn.", "pet_squirrel"),
    v8_item("pet_tho_ngoc_trang", "Thỏ Ngọc Cung Trăng", "pets", "common", 240, 0, "profile_identity", &["anime", "galaxy"], "Đôi tai dài khẽ rung theo nhịp nhạc nền, mang lại cảm giác bình yên lúc ôn bài tối.", "pet_moon_bunny"),
    v8_item("pet_cao_bac_cuc", "Cáo Tuyết Bắc Cực", "pets", "rare", 540, 0, "profile_identity", &["crystal", "ocean"], "Bộ lông trắng muốt ánh lam mang lại sự điềm tĩnh sắc bén giữa giờ kiểm tra.", "pet_arctic_fox"),
    v8_item("pet_rua_pha_le", "Rùa Pha Lê", "pets", "rare", 620, 0, "profile_identity", &["crystal", "nature"], "Biểu tượng của sự bền bỉ và kỷ luật, từng bước chắc chắn chinh phục mục tiêu dài hạn.", "pet_crystal_turtle"),
    v8_item("pet_hai_cau_bang", "Hải Cẩu Băng Giá", "pets", "rare", 720, 0, "profile_identity", &["ocean", "crystal"], "Chú hải cẩu tròn trịa vui tính vỗ tay nhiệt tình mỗi khi bạn hoàn thành bài luyện tập.", "pet_frost_seal"),
    v8_item("pet_tieu_ho_ly_dao", "Tiểu Hồ Ly Anh Đào", "pets", "rare", 840, 0, "profile_identity", &["anime", "nature"], "Chú hồ ly nhỏ điểm hoa đào trên trán, mang lại sự phấn khởi suốt mùa ôn thi.", "pet_sakura_fox"),
    v8_item("pet_robot_mini", "Bot Trợ Giảng Mini", "pets", "epic", 1850, 0, "profile_identity", &["cyberpunk"], "Người bạn công nghệ vui tính phát tín hiệu đèn radar cổ vũ mỗi khi bạn tăng tốc.", "pet_mini_bot"),
    v8_item("pet_ky_lan_sao", "Kỳ Lân Ánh Sao", "pets", "epic", 2250, 0, "profile_identity", &["galaxy", "crystal"], "Mỗi bước nhảy tung vệt bụi sao lấp lánh khơi mở cảm hứng sáng tạo không ngừng.", "pet_star_unicorn"),
    v8_item("pet_su_tu_hoang_kim", "Sư Tử Hoàng Kim", "pets", "epic", 2680, 0, "profile_identity", &["fire", "classic"], "Tiểu sư tử bờm vàng oai phong tiếp thêm bản lĩnh trước những kỳ thi quan trọng.", "pet_golden_lion"),
    v8_item("pet_ca_voi_tinh_van", "Cá Voi Tinh Vân", "pets", "legendary", 6400, 20, "profile_identity", &["galaxy", "ocean"], "Chú cá voi bay lượn nhẹ nhàng giữa làn sao lam tím giúp tâm trí hoàn toàn thư thái.", "pet_nebula_whale"),
    v8_item("pet_phuong_hoang_lua", "Phượng Hoàng Lửa", "pets", "legendary", 7500, 26, "profile_identity", &["fire"], "Linh điểu tái sinh mạnh mẽ từ mỗi câu làm sai trong sổ tay ôn tập của bạn.", "pet_phoenix"),
    v8_item("pet_rong_ngoc_bich", "Rồng Ngọc Bích", "pets", "mythic", 16500, 75, "profile_identity", &["nature", "classic"], "Linh thú phương Đông uy nghi mang vầng sáng ngọc lục bảo và ánh vàng hoàng kim.", "pet_jade_dragon"),
    v8_item("pet_linh_thu_thien_ha", "Linh Thú Thiên Hà", "pets", "mythic", 21500, 98, "profile_identity", &["galaxy", "crystal"], "Sinh vật ánh sao thần thoại tiến hóa với vành tinh cầu xoay quanh thân hình.", "pet_cosmic_spirit"),
    v8_item("pet_hac_long_chi_ton", "Hắc Long Chí Tôn SSS", "pets", "supreme", 46000, 230, "profile_identity", &["fire", "classic"], "Linh thú tối thượng giáp đá obsidian khắc chỉ vàng rồng, đồng hành cùng bậc thủ khoa.", "pet_obsidian_dragon"),
];

pub fn lookup_curated_v8_spec(item_id: &str) -> Option<&'static CuratedV8ItemSpec> {
    let trimmed = item_id.trim();
    CURATED_V8_ITEMS
        .iter()
        .find(|s| s.item.id.eq_ignore_ascii_case(trimmed))
        .or_else(|| {
            CURATED_V9_EXPANDED_ITEMS
                .iter()
                .find(|s| s.item.id.eq_ignore_ascii_case(trimmed))
        })
}

pub fn lookup_curated_v9_expanded_spec(item_id: &str) -> Option<&'static CuratedV8ItemSpec> {
    let trimmed = item_id.trim();
    CURATED_V9_EXPANDED_ITEMS
        .iter()
        .find(|s| s.item.id.eq_ignore_ascii_case(trimmed))
}

/// Deterministic explicit legacy -> curated v8 migration pairs (100% synchronized with frontend).
pub const LEGACY_ITEM_MIGRATION_MAP: &[(&str, &str)] = &[
    // Frames
    ("frame_vong_lam_tinh_gon", "v8_frame_vong_bac_toi_gian"),
    ("frame_vong_bac_co_dien", "v8_frame_vong_bac_toi_gian"),
    ("frame_la_cat_tien", "v8_frame_dai_sen_bach_ngoc"),
    ("frame_anh_dao_nhe", "v8_frame_canh_buom_ngoc_lam"),
    ("frame_hoa_anh_dao_kyoto", "v8_frame_canh_buom_ngoc_lam"),
    ("frame_vong_hoa_mai_tet", "v8_frame_nguyet_que_hoc_thuat_vang"),
    ("frame_nhip_tho_ho_phach", "v8_frame_tinh_van_ho_phach"),
    ("frame_hat_quy_dao_xanh", "v8_frame_vong_thien_van_quy_dao"),
    ("frame_luc_giac_bang", "v8_frame_luc_giac_pha_le_bang"),
    ("frame_dai_cuc_quang_nhe", "v8_frame_quang_cuc_quang_tinh"),
    ("frame_cuc_quang_bac_cuc", "v8_frame_quang_cuc_quang_tinh"),
    ("frame_cuc_quang_tim_ngoc", "v8_frame_quang_cuc_quang_tinh"),
    ("frame_cuc_quang_khoi_nguyen", "v8_frame_quang_cuc_quang_tinh"),
    ("frame_nhip_tho_oai_huong", "v8_frame_khung_kinh_mo_bac_cuc"),
    ("frame_tia_dien_nho", "v8_frame_khung_mach_dien_tinh_gon"),
    ("frame_ho_quang_dien", "v8_frame_khung_mach_dien_tinh_gon"),
    ("frame_ho_quang_luong_tu", "v8_frame_khung_mach_dien_tinh_gon"),
    ("frame_vong_nang_luong_neon", "v8_frame_khung_mach_dien_tinh_gon"),
    ("frame_hologram_cyber", "v8_frame_khung_mach_dien_tinh_gon"),
    ("frame_hologram_ma_tran", "v8_frame_bat_giac_obsidian"),
    ("frame_hologram_sieu_viet", "v8_frame_lang_kinh_thach_anh"),
    ("frame_hanh_tinh_nho", "v8_frame_vong_thien_van_quy_dao"),
    ("frame_he_mat_troi", "v8_frame_vong_thien_van_quy_dao"),
    ("frame_hanh_tinh_ngan_ha", "v8_frame_vong_thien_van_quy_dao"),
    ("frame_he_tinh_tu_vu_tru", "v8_frame_thien_ha_nguyen_ban"),
    ("frame_tinh_van_cham", "v8_frame_tinh_van_ho_phach"),
    ("frame_tinh_van_tim_hong", "v8_frame_tinh_van_ho_phach"),
    ("frame_tinh_van_ngan_ha", "v8_frame_thien_ha_nguyen_ban"),
    ("frame_thien_ha_xoay_vinh_cuu", "v8_frame_thien_ha_nguyen_ban"),
    ("frame_anh_lua_am", "v8_frame_tinh_van_ho_phach"),
    ("frame_vuong_mien_lua_do", "v8_frame_vuong_mien_tinh_tu"),
    ("frame_lua_thai_duong", "v8_frame_nhat_thuc_vang_den"),
    ("frame_vong_thai_duong_than", "v8_frame_nhat_thuc_vang_den"),
    ("frame_hoang_kim_dong", "v8_frame_khung_sach_co_dien"),
    ("frame_hoang_gia_bac_vang", "v8_frame_khien_kim_loai_hoang_gia"),
    ("frame_hoang_kim_de_vuong", "v8_frame_khien_kim_loai_hoang_gia"),
    ("frame_hoang_de_thien_dinh", "v8_frame_vuong_mien_tinh_tu"),
    ("frame_ao_anh_lam", "v8_frame_khung_kinh_mo_bac_cuc"),
    ("frame_canh_may_trang", "v8_frame_canh_buom_ngoc_lam"),
    ("frame_canh_thien_thanh", "v8_frame_canh_buom_ngoc_lam"),
    ("frame_canh_phuong_hoang", "v8_frame_tinh_van_ho_phach"),
    ("frame_canh_thien_than_hoang_kim", "v8_frame_nguyet_que_hoc_thuat_vang"),
    ("frame_canh_vo_cuc", "v8_frame_thien_ha_nguyen_ban"),
    ("frame_quy_dao_sao_vang", "v8_frame_khung_sao_choi"),
    ("frame_quy_dao_kim_cuong", "v8_frame_khung_sao_choi"),
    ("frame_pha_le_thach_anh", "v8_frame_lang_kinh_thach_anh"),
    ("frame_pha_le_cau_vong", "v8_frame_lang_kinh_thach_anh"),
    ("frame_kim_cuong_bach_kim", "v8_frame_lang_kinh_thach_anh"),
    ("frame_nhip_tho_ngoc_bich", "v8_frame_song_bien_luu_ly"),
    ("frame_loi_dinh_toan_nang", "v8_frame_bat_giac_obsidian"),
    ("frame_phuong_hoang_thien_ha", "v8_frame_nhat_thuc_vang_den"),
    ("frame_meta_toi_thuong", "v8_frame_thien_ha_nguyen_ban"),
    ("vault_quantum_prism_frame", "v8_frame_lang_kinh_thach_anh"),
    ("lim_v6_frame_hac_long_chi_ton", "v8_frame_nhat_thuc_vang_den"),
    ("v6_frame_ngan_ha_vo_cuc", "v8_frame_thien_ha_nguyen_ban"),
    // Titles
    ("title_hoc_gia_tre", "v8_title_hoc_gia_tre"),
    ("title_nguoi_ham_hoc", "v8_title_nguoi_ham_hoc"),
    ("title_khoi_dau_moi", "v8_title_hoc_gia_tre"),
    ("title_ngon_den_dem", "v8_title_ngon_den_dem"),
    ("title_kien_truc_su_tu_duy", "v8_title_ky_su_tu_duy"),
    ("title_bac_thay_pomodoro", "v8_title_bac_thay_tap_trung"),
    ("title_chien_binh_on_thi", "v8_title_chien_binh_on_thi"),
    ("title_thien_van_gia", "v8_title_nha_thien_van"),
    ("title_hoang_gia_hoc_thuat", "v8_title_nguyet_que_bac"),
    ("title_cuc_quang_bac_cuc", "v8_title_cuc_quang_phuong_bac"),
    ("title_phuong_hoang_tri_thuc", "v8_title_phuong_hoang_tri_thuc"),
    ("title_huyen_thoai_meta", "v8_title_huyen_thoai_metalearn"),
    ("title_ma_tran_luong_tu", "v8_title_kien_truc_su_luong_tu"),
    ("title_hoang_de_kim_cuong", "v8_title_vuong_mien_kim_cuong"),
    ("vault_diamond_crown_title", "v8_title_vuong_mien_kim_cuong"),
    ("lim_v6_title_chi_ton_hoc_gia", "v8_title_huyen_thoai_metalearn"),
    // Badges
    ("badge_khoi_hanh", "v8_badge_khoi_hanh"),
    ("badge_khoi_dau", "v8_badge_khoi_hanh"),
    ("badge_mam_xanh", "v8_badge_la_mam"),
    ("badge_tia_sang", "v8_badge_khoi_hanh"),
    ("badge_la_ban_so", "v8_badge_khoi_hanh"),
    ("badge_long_vu_bac", "v8_badge_long_vu"),
    ("badge_banh_rang_logic", "v8_badge_banh_rang"),
    ("badge_cu_meo_thong_thai", "v8_badge_cu_meo"),
    ("badge_pha_le_nguyen_tu", "v8_badge_pha_le_nguyen_tu"),
    ("badge_hoa_sen_tinh_lang", "v8_badge_hoa_sen_ngoc"),
    ("badge_khien_ngoc_luc_bao", "v8_badge_khien_luc_bao"),
    ("badge_lang_kinh_sang_tao", "v8_badge_lang_kinh_sang_tao"),
    ("badge_vuong_mien_vang", "v8_badge_nguyet_que_vang"),
    ("badge_tinh_cau_ngan_ha", "v8_badge_tinh_cau_ngan_ha"),
    ("badge_canh_phuong_thien_ha", "v8_badge_canh_phuong_hoang"),
    ("badge_vong_thoi_gian", "v8_badge_an_chuong_thoi_gian"),
    ("badge_vuong_quyen_vo_cuc", "v8_badge_vuong_quyen_tri_thuc"),
    ("badge_an_ky_meta_toi_thuong", "v8_badge_vuong_quyen_tri_thuc"),
    ("lim_v6_badge_vuong_mien_sao_bang", "v8_badge_vuong_quyen_tri_thuc"),
    // Chat Frames
    ("bubble_tinh_gian_xanh", "v8_bubble_tinh_gian_lam"),
    ("bubble_giay_kraft_am", "v8_bubble_giay_hoc_thuat"),
    ("bubble_bac_ha_mat", "v8_bubble_bac_ha_suong"),
    ("bubble_pastel_oai_huong", "v8_bubble_hoa_dao_kyoto"),
    ("bubble_kinh_bang_gia", "v8_bubble_kinh_bang_bac_cuc"),
    ("bubble_vien_neon_xanh", "v8_bubble_mach_dien_so"),
    ("bubble_hoa_dao_xuan", "v8_bubble_hoa_dao_kyoto"),
    ("bubble_synthwave_hoang_hon", "v8_bubble_tinh_van_sau"),
    ("bubble_cuc_quang_ngoc", "v8_bubble_cuc_quang_ngoc"),
    ("bubble_hoang_gia_vang", "v8_bubble_hoang_gia_vang"),
    ("bubble_ngan_ha_tim", "v8_bubble_tinh_van_sau"),
    ("bubble_lang_kinh_than_thoai", "v8_bubble_nhat_thuc_chi_ton"),
    ("lim_v6_bubble_lang_kinh_vo_cuc", "v8_bubble_nhat_thuc_chi_ton"),
    // Profile Banners
    ("banner_binh_minh_hoc_thuat", "v8_banner_binh_minh_hoc_thuat"),
    ("banner_giay_note_toi_gian", "v8_banner_giay_luoi_toi_gian"),
    ("banner_song_bien_xanh", "v8_banner_song_bien_luu_ly"),
    ("banner_thu_vien_co_dien", "v8_banner_thu_vien_co_dien"),
    ("banner_mua_hoa_anh_dao", "v8_banner_vuon_anh_dao"),
    ("banner_cuc_quang_phuong_bac", "v8_banner_cuc_quang_bac_cuc"),
    ("banner_luoi_cyber_neon", "v8_banner_giay_luoi_toi_gian"),
    ("banner_dai_ngan_cat_tien", "v8_banner_rung_thong_suong"),
    ("banner_tinh_van_ngan_ha", "v8_banner_thien_ha_nguyen_ban"),
    ("banner_nhat_thuc_hoang_kim", "v8_banner_nhat_thuc_hoang_kim"),
    ("banner_phuong_hoang_tri_thuc", "v8_banner_nhat_thuc_hoang_kim"),
    ("banner_thien_ha_vo_cuc", "v8_banner_thien_ha_nguyen_ban"),
    ("lim_v6_banner_phuong_hoang_tai_sinh", "v8_banner_nhat_thuc_hoang_kim"),
];

fn fnv1a_hash(s: &str) -> usize {
    let mut h: u32 = 2166136261;
    for b in s.as_bytes() {
        h ^= *b as u32;
        h = h.wrapping_mul(16777619);
    }
    h as usize
}

/// Maps any consolidated/retired legacy item ID into its deterministic curated v8 equivalent.
/// Returns `Some(target_v8_id)` if the item is a retired legacy/p2/v6/v7 cosmetic in the 5 overhauled categories;
/// returns `None` if it is already a curated v8 item or belongs to a non-consolidated category.
pub fn resolve_legacy_v8_migration(raw_id: &str) -> Option<&'static str> {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lookup_curated_v8_spec(&lower).is_some() {
        return None;
    }
    for &(legacy, target) in LEGACY_ITEM_MIGRATION_MAP {
        if legacy.eq_ignore_ascii_case(&lower) {
            return Some(target);
        }
    }

    // Semantic fallback for remaining legacy / p2 / v6 / v7 clones in the 5 consolidated visual categories
    if lower.starts_with("frame_")
        || lower.starts_with("v6_frame_")
        || lower.starts_with("v7_frm_")
        || lower.starts_with("v7_frame_")
    {
        let pool: Vec<&'static str> = CURATED_V8_ITEMS
            .iter()
            .filter(|s| s.item.category == "avatar_frames")
            .map(|s| s.item.id)
            .collect();
        return Some(pool[fnv1a_hash(&lower) % pool.len()]);
    }
    if lower.starts_with("title_")
        || lower.starts_with("v6_title_")
        || lower.starts_with("v7_ttl_")
        || lower.starts_with("v7_title_")
    {
        let pool: Vec<&'static str> = CURATED_V8_ITEMS
            .iter()
            .filter(|s| s.item.category == "titles")
            .map(|s| s.item.id)
            .collect();
        return Some(pool[fnv1a_hash(&lower) % pool.len()]);
    }
    if lower.starts_with("badge_")
        || lower.starts_with("v6_badge_")
        || lower.starts_with("v7_bdg_")
        || lower.starts_with("v7_badge_")
    {
        let pool: Vec<&'static str> = CURATED_V8_ITEMS
            .iter()
            .filter(|s| s.item.category == "badges")
            .map(|s| s.item.id)
            .collect();
        return Some(pool[fnv1a_hash(&lower) % pool.len()]);
    }
    if lower.starts_with("bubble_")
        || lower.starts_with("bub_p2_")
        || lower.starts_with("v6_bub_")
        || lower.starts_with("v7_bbl_")
    {
        let pool: Vec<&'static str> = CURATED_V8_ITEMS
            .iter()
            .filter(|s| s.item.category == "chat_bubbles")
            .map(|s| s.item.id)
            .collect();
        return Some(pool[fnv1a_hash(&lower) % pool.len()]);
    }
    if lower.starts_with("banner_")
        || lower.starts_with("ban_p2_")
        || lower.starts_with("v6_ban_")
        || lower.starts_with("v7_bnr_")
    {
        let pool: Vec<&'static str> = CURATED_V8_ITEMS
            .iter()
            .filter(|s| s.item.category == "banners")
            .map(|s| s.item.id)
            .collect();
        return Some(pool[fnv1a_hash(&lower) % pool.len()]);
    }
    None
}

/// Returns `true` if the item belongs to the active curated v8 storefront
/// (used by Shop storefront filtering while keeping legacy IDs resolvable in `lookup_item`).
#[allow(dead_code)]
pub fn is_curated_v8_storefront_item(it: &CatalogItem) -> bool {
    if lookup_curated_v8_spec(it.id).is_some() {
        return true;
    }
    if matches!(
        it.category,
        "avatar_frames" | "titles" | "badges" | "chat_bubbles" | "banners"
    ) {
        return false;
    }
    !it.id.contains("_p2_") && !it.id.starts_with("v7_") && !it.id.starts_with("v6_")
}

#[allow(dead_code)]
pub const VALID_SHOP_SECTIONS: &[&str] = &[
    "profile_prestige",
    "vip_fx_themes",
    "audio_bgm",
    "mld_vault",
    "limited",
    "combos",
];

#[derive(Debug, Clone, Copy)]
pub struct MldVaultSpec {
    pub item: CatalogItem,
    pub price_mld: i64,
    pub is_consumable: bool,
    pub monthly_limit: Option<u32>,
}

/// Curated MetaLearn v5.0 MLD Vault items (13 signature items purchasable with MLC + MLD).
pub const MLD_VAULT_SPECS: &[MldVaultSpec] = &[
    MldVaultSpec {
        item: CatalogItem {
            id: "vault_aurora_sovereign",
            name: "Cực Quang Đế Vương",
            category: "animated_themes",
            rarity: "mythic",
            price: 1200,
            free: false,
            mega_group: "effects_fx",
            engine: "webgl2",
            styles: &["galaxy", "crystal"],
            description: "Chủ đề động Cực Quang Đế Vương độc quyền Kho MLD với dải ánh sáng bắc cực nhiều tầng.",
            glb_path: None,
        },
        price_mld: 15,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "vault_phoenix_emperor",
            name: "Phượng Hoàng Hoàng Đế",
            category: "avatars",
            rarity: "mythic",
            price: 1000,
            free: false,
            mega_group: "profile_identity",
            engine: "svg",
            styles: &["fire", "classic"],
            description: "Ảnh đại diện Phượng Hoàng Hoàng Đế rực cháy hào quang Kim Cương Tri Thức.",
            glb_path: None,
        },
        price_mld: 12,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "vault_quantum_prism_frame",
            name: "Khung Lăng Kính Lượng Tử",
            category: "avatar_frames",
            rarity: "mythic",
            price: 900,
            free: false,
            mega_group: "profile_identity",
            engine: "glb3d",
            styles: &["cyberpunk", "crystal"],
            description: "Khung đại diện đa diện phản quang lượng tử phát sáng trên hồ sơ và phòng chat.",
            glb_path: None,
        },
        price_mld: 10,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "vault_diamond_crown_title",
            name: "Vương Miện Kim Cương",
            category: "titles",
            rarity: "mythic",
            price: 800,
            free: false,
            mega_group: "profile_identity",
            engine: "svg",
            styles: &["crystal", "classic"],
            description: "Danh hiệu Vương Miện Kim Cương tôn vinh học giả dẫn đầu bảng xếp hạng.",
            glb_path: None,
        },
        price_mld: 8,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "vault_nebula_soundscape",
            name: "Không Gian Âm Thanh Tinh Vân",
            category: "bgm_packs",
            rarity: "mythic",
            price: 700,
            free: false,
            mega_group: "audio_focus",
            engine: "webaudio",
            styles: &["galaxy", "minimal"],
            description: "Bộ nhạc nền tập trung sâu sóng não không gian tinh vân dành riêng cho phiên học dài.",
            glb_path: None,
        },
        price_mld: 8,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "vault_vip_diamond_sfx",
            name: "Thanh Âm Kim Cương VIP",
            category: "sound_packs",
            rarity: "mythic",
            price: 600,
            free: false,
            mega_group: "audio_focus",
            engine: "webaudio",
            styles: &["crystal", "cyberpunk"],
            description: "Bộ hiệu ứng âm thanh phản hồi pha lê – kim cương trong trẻo cho mọi thao tác.",
            glb_path: None,
        },
        price_mld: 6,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "stone_tier2_spark",
            name: "Đá Tiến Hóa Bậc 2 — Tia Chớp",
            category: "evolution_stones",
            rarity: "rare",
            price: 250,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["cyberpunk", "crystal"],
            description: "Tinh thể kích hoạt tiến hóa vật phẩm từ Bậc 1 lên Bậc 2 Tinh Anh.",
            glb_path: None,
        },
        price_mld: 2,
        is_consumable: true,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "stone_tier3_astral",
            name: "Đá Tiến Hóa Bậc 3 — Tinh Tú",
            category: "evolution_stones",
            rarity: "epic",
            price: 600,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["galaxy", "crystal"],
            description: "Tinh thể kích hoạt tiến hóa vật phẩm từ Bậc 2 lên Bậc 3 Huyền Thoại.",
            glb_path: None,
        },
        price_mld: 5,
        is_consumable: true,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "stone_tier4_sovereign",
            name: "Đá Tiến Hóa Bậc 4 — Tối Thượng",
            category: "evolution_stones",
            rarity: "mythic",
            price: 1400,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["fire", "crystal"],
            description: "Tinh thể tối thượng mở khóa hào quang Bậc 4 Tối Thượng cho vật phẩm hiếm.",
            glb_path: None,
        },
        price_mld: 12,
        is_consumable: true,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_streak_shield",
            name: "Khiên Bảo Vệ Chuỗi Kim Cương",
            category: "mld_perks",
            rarity: "epic",
            price: 0,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["crystal", "classic"],
            description: "Tự động bảo vệ chuỗi ngày học liên tiếp khi lỡ quên điểm danh (tối đa 3 khiên/tháng).",
            glb_path: None,
        },
        price_mld: 3,
        is_consumable: true,
        monthly_limit: Some(3),
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_custom_title_fx",
            name: "Đặc Quyền Hào Quang Danh Hiệu",
            category: "mld_perks",
            rarity: "legendary",
            price: 400,
            free: false,
            mega_group: "treasures_utils",
            engine: "canvas2d",
            styles: &["galaxy", "crystal"],
            description: "Mở khóa hiệu ứng chữ phát sáng chuyển sắc cho danh hiệu trên Hồ sơ & Bảng xếp hạng.",
            glb_path: None,
        },
        price_mld: 6,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_vip_costudy_room",
            name: "Đặc Quyền Phòng Học Chung VIP",
            category: "mld_perks",
            rarity: "legendary",
            price: 500,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["classic", "nature"],
            description: "Mở khóa quyền tạo phòng học nhóm Pomodoro VIP với giao diện và âm thanh nâng cao.",
            glb_path: None,
        },
        price_mld: 8,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_exam_room_custom",
            name: "Đặc Quyền Tùy Biến Phòng Thi Cao Cấp",
            category: "mld_perks",
            rarity: "legendary",
            price: 500,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["cyberpunk", "classic"],
            description: "Mở khóa bộ phối màu và hiệu ứng phòng thi cá nhân hóa nâng cao khi luyện đề.",
            glb_path: None,
        },
        price_mld: 8,
        is_consumable: false,
        monthly_limit: None,
    },
    // --- MetaLearn v9.0 High-Impact MLD Sinks ---
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_streak_shield_mld",
            name: "Khiên Bảo Vệ Chuỗi Tri Thức (MLD)",
            category: "mld_perks",
            rarity: "epic",
            price: 0,
            free: false,
            mega_group: "treasures_utils",
            engine: "svg",
            styles: &["crystal", "classic"],
            description: "Khiên kim cương tự động giữ trọn chuỗi ngày học liên tiếp khi bận lịch thi (tối đa 5 khiên/tháng).",
            glb_path: None,
        },
        price_mld: 25,
        is_consumable: true,
        monthly_limit: Some(5),
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_costudy_aura_nebula",
            name: "Hào Quang Phòng Học Tinh Vân",
            category: "mld_perks",
            rarity: "legendary",
            price: 3500,
            free: false,
            mega_group: "treasures_utils",
            engine: "canvas2d",
            styles: &["galaxy", "crystal"],
            description: "Tỏa vầng sáng tinh vân lam tím quanh tên bạn và cả phòng học chung Pomodoro trực tuyến.",
            glb_path: None,
        },
        price_mld: 45,
        is_consumable: false,
        monthly_limit: None,
    },
    MldVaultSpec {
        item: CatalogItem {
            id: "perk_costudy_aura_phoenix",
            name: "Hào Quang Phòng Học Phượng Hoàng",
            category: "mld_perks",
            rarity: "mythic",
            price: 9500,
            free: false,
            mega_group: "treasures_utils",
            engine: "canvas2d",
            styles: &["fire", "classic"],
            description: "Khơi dậy hào quang lửa hoàng kim truyền cảm hứng tập trung cao độ cho toàn bộ phòng học chung.",
            glb_path: None,
        },
        price_mld: 110,
        is_consumable: false,
        monthly_limit: None,
    },
];

pub fn lookup_mld_vault_spec(item_id: &str) -> Option<&'static MldVaultSpec> {
    let trimmed = item_id.trim();
    MLD_VAULT_SPECS
        .iter()
        .find(|s| s.item.id.eq_ignore_ascii_case(trimmed))
}

pub fn price_mld_for_item(item_id: &str) -> i64 {
    if let Some(v8) = lookup_curated_v8_spec(item_id) {
        return v8.price_mld;
    }
    if let Some(s) = lookup_mld_vault_spec(item_id) {
        return s.price_mld;
    }
    if let Some(v6) = catalog_v6_data::lookup_v6_meta(item_id) {
        return v6.price_mld;
    }
    if let Some(v7) = catalog_v7_data::lookup_v7_meta(item_id) {
        return v7.price_mld;
    }
    0
}

/// v7.0 Rebalanced direct-MLD alternative purchase price for items normally priced in MLC.
/// Allows players with MLD to purchase eligible shop items directly with MLD (`1 MLD ≈ 90 MLC` for premium cosmetics).
pub fn direct_mld_price_for_item(item_id: &str, price_mlc: i64, base_price_mld: i64) -> i64 {
    if base_price_mld > 0 && price_mlc <= 0 {
        return base_price_mld;
    }
    if base_price_mld > 0 {
        return base_price_mld + ((price_mlc + 99) / 100).max(1);
    }
    if price_mlc <= 0 {
        return 0;
    }
    let _ = item_id;
    ((price_mlc + 89) / 90).max(2)
}

/// Returns the acquisition source channel for any catalog item:
/// `"shop" | "bundle" | "event" | "quest" | "achievement" | "pass" | "chest" | "gacha" | "limited" | "teacher"`.
pub fn acquisition_source_for_item(item_id: &str) -> &'static str {
    if let Some(v7) = catalog_v7_data::lookup_v7_meta(item_id) {
        return v7.acquisition_source;
    }
    if is_limited_item(item_id) {
        return "limited";
    }
    "shop"
}

/// Returns `true` if the item is directly purchasable in the main Shop (keeps Shop lean;
/// Gacha/Chest/Event/Quest/Achievement/Pass/Teacher exclusives live in their own hubs + Compendium!).
pub fn is_shop_direct_purchasable(item_id: &str) -> bool {
    matches!(
        acquisition_source_for_item(item_id),
        "shop" | "limited" | "bundle"
    )
}

pub fn equip_slot_for_item(it: &CatalogItem) -> &'static str {
    if let Some(meta) = catalog_v6_data::lookup_v6_meta(it.id) {
        if let Some(slot) = meta.equip_slot {
            return slot;
        }
    }
    it.category
}

pub fn is_limited_item(item_id: &str) -> bool {
    catalog_v6_data::lookup_v6_meta(item_id)
        .is_some_and(|m| m.stock_total.is_some() || m.item.rarity == "limited")
}

/// Maps any canonical category or v6 alias into its primary canonical category key.
pub fn canonical_category(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "avatar" | "avatars" => "avatars",
        "avatar_frame" | "avatar_frames" | "frame" | "frames" => "avatar_frames",
        "cover" | "covers" | "banner" | "banners" => "banners",
        "title" | "titles" => "titles",
        "badge" | "badges" => "badges",
        "chat_frame" | "chat_frames" | "chat_bubble" | "chat_bubbles" => "chat_bubbles",
        "sticker" | "stickers" => "stickers",
        "pet" | "pets" => "pets",
        "bg_effect" | "animated_theme" | "animated_themes" => "animated_themes",
        "background" | "backgrounds" => "backgrounds",
        "theme" | "themes" => "themes",
        "exam_theme" | "exam_themes" => "exam_theme",
        "border_effect" | "ui_effect" | "ui_effects" => "ui_effects",
        "cursor_trail" | "cursor_trails" => "cursor_trails",
        "click_effect" | "click_effects" => "click_effects",
        "task_effect" | "task_effects" => "task_effects",
        "combo_pack" | "combo_packs" | "combo" | "combos" => "combos",
        "music_pack" | "music_packs" | "bgm_pack" | "bgm_packs" => "bgm_packs",
        "sound_pack" | "sound_packs" => "sound_packs",
        "voice_pack" | "voice_packs" => "voice_packs",
        "limited_event" | "limited_events" | "limited" => "limited",
        "evolution_stone" | "evolution_stones" => "evolution_stones",
        "mld_perk" | "mld_perks" => "mld_perks",
        _ => "other",
    }
}

pub fn rarity_code(rarity: &str) -> &'static str {
    match rarity.trim().to_ascii_lowercase().as_str() {
        "common" | "c" => "C",
        "rare" | "r" => "R",
        "epic" | "sr" => "SR",
        "legendary" | "s" => "S",
        "mythic" | "unique" | "ss" => "SS",
        "supreme" | "sss" => "SSS",
        "limited" | "limited_event" => "LIMITED",
        _ => "C",
    }
}

pub fn is_consumable_item(item_id: &str) -> bool {
    lookup_mld_vault_spec(item_id)
        .map(|s| s.is_consumable)
        .unwrap_or(false)
}

pub fn monthly_limit_for_item(item_id: &str) -> Option<u32> {
    lookup_mld_vault_spec(item_id).and_then(|s| s.monthly_limit)
}

/// Maps any catalog item strictly onto one of the canonical v6.0 shop sections:
/// `profile_prestige | vip_fx_themes | audio_bgm | mld_vault | limited`.
pub fn shop_section_for_item(it: &CatalogItem) -> &'static str {
    if it.category == "limited" || it.rarity == "limited" {
        return "limited";
    }
    if lookup_mld_vault_spec(it.id).is_some()
        || matches!(it.category, "evolution_stones" | "mld_perks")
    {
        return "mld_vault";
    }
    match it.category {
        "bgm_packs" | "sound_packs" | "voice_packs" => "audio_bgm",
        "themes" | "animated_themes" | "backgrounds" | "exam_theme" | "ui_effects" | "cursor_trails"
        | "click_effects" | "task_effects" => "vip_fx_themes",
        _ => "profile_prestige",
    }
}

pub fn normalize_shop_section(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "profile_prestige" | "profile" => "profile_prestige",
        "vip_fx_themes" | "fx" | "themes" | "effects" => "vip_fx_themes",
        "audio_bgm" | "audio" | "bgm" | "voice" | "voice_packs" => "audio_bgm",
        "mld_vault" | "vault" | "mld" => "mld_vault",
        "limited" | "limited_event" | "limited_events" => "limited",
        "combos" | "combo_pack" | "combo_packs" => "combos",
        _ => "profile_prestige",
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct CatalogItem {
    pub id: &'static str,
    pub name: &'static str,
    pub category: &'static str,
    pub rarity: &'static str,
    pub price: i64,
    pub free: bool,
    pub mega_group: &'static str,
    pub engine: &'static str,
    pub styles: &'static [&'static str],
    pub description: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub glb_path: Option<&'static str>,
}

pub fn mega_group_for_category(cat: &str) -> &'static str {
    match canonical_category(cat) {
        "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "pets" | "limited" => {
            "profile_identity"
        }
        "ui_effects" | "animated_themes" | "cursor_trails" | "click_effects" | "task_effects" => {
            "effects_fx"
        }
        "themes" | "backgrounds" | "exam_theme" => "spaces_bg",
        "bgm_packs" | "sound_packs" | "voice_packs" => "audio_focus",
        "chat_bubbles" | "stickers" => "social_chat",
        _ => "treasures_utils",
    }
}

fn default_engine_for_item(cat: &str, rarity: &str) -> &'static str {
    match cat {
        "pets" | "badges" => "glb3d",
        "avatar_frames" if rarity == "mythic" => "glb3d",
        "animated_themes" | "backgrounds" => "webgl2",
        "bgm_packs" | "sound_packs" => "webaudio",
        "ui_effects" | "cursor_trails" | "click_effects" | "task_effects" | "banners" | "avatar_frames" => "canvas2d",
        _ => "svg",
    }
}

fn infer_legacy_styles(id: &str, name: &str) -> &'static [&'static str] {
    let s = format!("{} {}", id, name).to_lowercase();
    if s.contains("cyber") || s.contains("neon") || s.contains("matrix") || s.contains("quantum") || s.contains("luong_tu") || s.contains("hud") {
        &["cyberpunk"]
    } else if s.contains("thien_ha") || s.contains("tinh_van") || s.contains("vu_tru") || s.contains("ngan_ha") || s.contains("galaxy") || s.contains("nebula") || s.contains("sao") || s.contains("eclipse") {
        &["galaxy"]
    } else if s.contains("dai_ngan") || s.contains("cat_tien") || s.contains("rung") || s.contains("sen") || s.contains("la_") || s.contains("thien_nhien") {
        &["nature"]
    } else if s.contains("bien") || s.contains("ocean") || s.contains("song") || s.contains("nuoc") || s.contains("bang") || s.contains("nord") {
        &["ocean"]
    } else if s.contains("lua") || s.contains("phuong_hoang") || s.contains("thai_duong") || s.contains("mat_troi") || s.contains("ruby") || s.contains("ho_phach") {
        &["fire"]
    } else if s.contains("pha_le") || s.contains("kim_cuong") || s.contains("thach_anh") || s.contains("ngoc") || s.contains("glass") {
        &["crystal"]
    } else if s.contains("anh_dao") || s.contains("sakura") || s.contains("pastel") || s.contains("dao") {
        &["anime"]
    } else if s.contains("synth") || s.contains("retro") || s.contains("dracula") || s.contains("tokyo") || s.contains("tet") || s.contains("trung_thu") {
        &["retro"]
    } else if s.contains("hoang_gia") || s.contains("co_dien") || s.contains("paper") || s.contains("hoc_thuat") || s.contains("vang") {
        &["classic"]
    } else {
        &["minimal"]
    }
}

const fn item(
    id: &'static str,
    name: &'static str,
    category: &'static str,
    rarity: &'static str,
    price: i64,
) -> CatalogItem {
    CatalogItem {
        id,
        name,
        category,
        rarity,
        price,
        free: price == 0,
        mega_group: "",
        engine: "",
        styles: &[],
        description: "",
        glb_path: None,
    }
}

const LEGACY_CATALOG_ITEMS: &[CatalogItem] = &[
    item("title_hoc_gia_tre", "Học Giả Trẻ", "titles", "common", 0),
    item("title_nguoi_ham_hoc", "Người Ham Học", "titles", "common", 0),
    item("title_khoi_dau_moi", "Khởi Đầu Mới", "titles", "common", 0),
    item("title_ban_doc_cham", "Bạn Đọc Chăm Chỉ", "titles", "common", 60),
    item("title_tay_ghi_chep", "Tay Ghi Chép Chuẩn", "titles", "common", 70),
    item("title_mam_xanh_tri_thuc", "Mầm Xanh Tri Thức", "titles", "common", 80),
    item("title_buoc_chan_ben_bi", "Bước Chân Bền Bỉ", "titles", "common", 90),
    item("title_nguoi_giai_do", "Người Giải Đố", "titles", "common", 100),
    item("title_tam_tri_tinh_anh", "Tâm Trí Tinh Anh", "titles", "common", 110),
    item("title_ngon_den_dem", "Ngọn Đèn Đêm Khuya", "titles", "common", 120),
    item("title_chuyen_gia_ghi_nho", "Chuyên Gia Ghi Nhớ", "titles", "common", 130),
    item("title_ban_dong_hanh", "Bạn Đồng Hành Tận Tâm", "titles", "common", 140),
    item("title_chu_ky_tap_trung", "Chu Kỳ Tập Trung", "titles", "common", 150),
    item("title_hoc_vien_guong_mau", "Học Viên Gương Mẫu", "titles", "common", 160),
    item("title_nguoi_san_y_tuong", "Người Săn Ý Tưởng", "titles", "common", 170),
    item("title_canh_chim_nho", "Cánh Chim Phương Bắc", "titles", "common", 180),
    item("title_thuyen_truong_tri_thuc", "Thuyền Trưởng Tri Thức", "titles", "rare", 220),
    item("title_nha_tham_hiem_so", "Nhà Thám Hiểm Số", "titles", "rare", 240),
    item("title_ky_si_toan_hoc", "Kỵ Sĩ Toán Học", "titles", "rare", 260),
    item("title_phap_su_hoa_hoc", "Pháp Sư Hóa Học", "titles", "rare", 280),
    item("title_su_gia_van_chuong", "Sứ Giả Văn Chương", "titles", "rare", 300),
    item("title_nha_khoa_hoc_tre", "Nhà Khoa Học Trẻ", "titles", "rare", 320),
    item("title_ngon_lua_dam_me", "Ngọn Lửa Đam Mê", "titles", "rare", 340),
    item("title_bac_thay_pomodoro", "Bậc Thầy Nhịp Tập Trung", "titles", "rare", 360),
    item("title_chien_binh_on_thi", "Chiến Binh Ôn Thi", "titles", "rare", 380),
    item("title_ki_su_thuat_toan", "Kỹ Sư Thuật Toán", "titles", "rare", 400),
    item("title_thien_van_gia", "Nhà Thiên Văn Học", "titles", "rare", 420),
    item("title_nguoi_giu_chuoi", "Người Giữ Chuỗi Bất Bại", "titles", "rare", 440),
    item("title_ngoi_sao_dang_len", "Ngôi Sao Đang Lên", "titles", "rare", 460),
    item("title_su_than_bang_tuyet", "Sứ Thần Băng Tuyết", "titles", "rare", 480),
    item("title_kien_truc_su_tu_duy", "Kiến Trúc Sư Tư Duy", "titles", "epic", 600),
    item("title_chu_nhan_ao_anh", "Chủ Nhân Ảo Ảnh Số", "titles", "epic", 650),
    item("title_cuc_quang_bac_cuc", "Cực Quang Phương Bắc", "titles", "epic", 700),
    item("title_phuong_hoang_tri_thuc", "Phượng Hoàng Tri Thức", "titles", "epic", 750),
    item("title_hoang_gia_hoc_thuat", "Hoàng Gia Học Thuật", "titles", "epic", 800),
    item("title_hiep_si_neon", "Hiệp Sĩ Ánh Neon", "titles", "epic", 850),
    item("title_kiem_khach_logic", "Kiếm Khách Logic", "titles", "epic", 900),
    item("title_nghe_si_sang_tao", "Nghệ Sĩ Sáng Tạo", "titles", "epic", 950),
    item("title_thoi_khac_bang_gia", "Thời Khắc Băng Giá", "titles", "epic", 1000),
    item("title_dan_duong_dai_ngan", "Người Dẫn Đường Đại Ngàn", "titles", "epic", 1050),
    item("title_huyen_thoai_meta", "Huyền Thoại MetaLearn", "titles", "legendary", 1250),
    item("title_chua_te_tinh_van", "Chúa Tể Tinh Vân", "titles", "legendary", 1350),
    item("title_mat_troi_bat_diet", "Mặt Trời Bất Diệt", "titles", "legendary", 1450),
    item("title_ma_tran_luong_tu", "Bậc Thầy Lượng Tử", "titles", "legendary", 1550),
    item("title_hoang_de_kim_cuong", "Hoàng Đế Kim Cương", "titles", "legendary", 1650),
    item("title_anh_sang_nguyen_thuy", "Ánh Sáng Nguyên Thủy", "titles", "legendary", 1750),
    item("title_long_vuong_tri_tue", "Long Vương Trí Tuệ", "titles", "legendary", 1850),
    item("title_thien_than_anh_sao", "Thiên Thần Ánh Sao", "titles", "legendary", 1950),
    item("title_thuong_ton_vu_tru", "Thượng Tôn Vũ Trụ", "titles", "mythic", 2200),
    item("title_nguoi_dinh_nghia_ky_nguyen", "Người Định Nghĩa Kỷ Nguyên", "titles", "mythic", 2300),
    item("title_thuc_the_sieu_viet", "Thực Thể Siêu Việt", "titles", "mythic", 2400),
    item("title_vi_than_tri_thuc", "Vị Thần Tri Thức", "titles", "mythic", 2500),
    item("badge_khoi_hanh", "Huy Hiệu Khởi Hành", "badges", "common", 0),
    item("badge_mam_xanh", "Lá Mầm Hiếu Học", "badges", "common", 0),
    item("badge_tia_sang", "Tia Sáng Đầu Tiên", "badges", "common", 0),
    item("badge_la_ban_so", "La Bàn Định Hướng", "badges", "common", 60),
    item("badge_ngon_lua_nho", "Ngọn Lửa Bền Bỉ", "badges", "common", 70),
    item("badge_long_vu_bac", "Lông Vũ Ghi Chép", "badges", "common", 80),
    item("badge_mat_trang_dem", "Vầng Trăng Yên Tĩnh", "badges", "common", 90),
    item("badge_banh_rang_logic", "Bánh Răng Logic", "badges", "common", 100),
    item("badge_binh_thi_nghiem", "Bình Thí Nghiệm Xanh", "badges", "common", 110),
    item("badge_con_song_tri_thuc", "Con Sóng Tri Thức", "badges", "common", 120),
    item("badge_not_nhac_tap_trung", "Nốt Nhạc Tập Trung", "badges", "common", 130),
    item("badge_hoa_sen_tinh_lang", "Hoa Sen Tĩnh Lặng", "badges", "common", 140),
    item("badge_mo_neo_vung_chai", "Mỏ Neo Vững Chãi", "badges", "common", 150),
    item("badge_cu_meo_thong_thai", "Cú Mèo Thông Thái", "badges", "common", 160),
    item("badge_tia_chop_nhanh", "Tia Chớp Phản Xạ", "badges", "common", 170),
    item("badge_vong_nguyet_que_dong", "Nguyệt Quế Đồng", "badges", "common", 180),
    item("badge_pha_le_nguyen_tu", "Pha Lê Nguyên Tử", "badges", "rare", 220),
    item("badge_khien_ngoc_luc_bao", "Khiên Ngọc Lục Bảo", "badges", "rare", 240),
    item("badge_ngoi_sao_hanh_tinh", "Ngôi Sao Hành Tinh", "badges", "rare", 260),
    item("badge_huy_chuong_thai_duong", "Huy Chương Thái Dương", "badges", "rare", 280),
    item("badge_kiem_tri_thuc", "Thanh Kiếm Tư Duy", "badges", "rare", 300),
    item("badge_lang_kinh_sang_tao", "Lăng Kính Sáng Tạo", "badges", "rare", 320),
    item("badge_con_mat_tinh_tuong", "Con Mắt Tinh Tường", "badges", "rare", 340),
    item("badge_kim_cuong_lam", "Kim Cương Lam Ngọc", "badges", "rare", 360),
    item("badge_vuong_mien_bac", "Vương Miện Bạc", "badges", "rare", 380),
    item("badge_dai_bang_lua", "Cánh Lửa Tiên Phong", "badges", "rare", 400),
    item("badge_dai_bang_nguyet_que", "Dải Ruy Băng Danh Dự", "badges", "rare", 420),
    item("badge_vong_vo_cuc", "Vòng Tròn Vô Cực", "badges", "rare", 440),
    item("badge_sam_set_neon", "Sấm Sét Điện Quang", "badges", "rare", 460),
    item("badge_sen_ngoc_hoang", "Sen Ngọc Hoàng Hôn", "badges", "rare", 480),
    item("badge_vuong_mien_vang", "Vương Miện Hoàng Kim", "badges", "epic", 620),
    item("badge_rong_ngoc_bich", "Long Ấn Ngọc Bích", "badges", "epic", 680),
    item("badge_phuong_hoang_kim", "Phượng Hoàng Kim Quang", "badges", "epic", 740),
    item("badge_tinh_cau_ngan_ha", "Tinh Cầu Ngân Hà", "badges", "epic", 800),
    item("badge_khien_anh_trang", "Khiên Nguyệt Thực", "badges", "epic", 860),
    item("badge_pha_le_cuc_quang", "Pha Lê Cực Quang", "badges", "epic", 920),
    item("badge_sao_bang_hong_ngoc", "Sao Băng Hồng Ngọc", "badges", "epic", 980),
    item("badge_nguyet_que_bach_kim", "Nguyệt Quế Bạch Kim", "badges", "epic", 1040),
    item("badge_an_chuong_luong_tu", "Ấn Chương Lượng Tử", "badges", "epic", 1100),
    item("badge_huy_hieu_thien_nhien", "Ấn Ký Đại Ngàn", "badges", "epic", 1160),
    item("badge_de_vuong_tri_thuc", "Đế Vương Tri Thức", "badges", "legendary", 1300),
    item("badge_thanh_long_hoang_kim", "Thanh Long Hoàng Kim", "badges", "legendary", 1400),
    item("badge_trai_tim_thien_ha", "Trái Tim Thiên Hà", "badges", "legendary", 1500),
    item("badge_kim_cuong_thien_dinh", "Kim Cương Thiên Đỉnh", "badges", "legendary", 1600),
    item("badge_khien_thai_duong", "Khiên Thái Dương Thần", "badges", "legendary", 1700),
    item("badge_mat_than_tri_tue", "Mắt Thần Trí Tuệ", "badges", "legendary", 1800),
    item("badge_canh_phuong_thien_ha", "Cánh Phượng Thiên Hà", "badges", "legendary", 1900),
    item("badge_vong_thoi_gian", "Vòng Xoáy Thời Gian", "badges", "legendary", 2000),
    item("badge_vuong_quyen_vo_cuc", "Vương Quyền Vô Cực", "badges", "mythic", 2200),
    item("badge_pha_le_khoi_nguyen", "Pha Lê Khởi Nguyên", "badges", "mythic", 2300),
    item("badge_long_phuong_hoa_hop", "Long Phượng Hòa Hợp", "badges", "mythic", 2400),
    item("badge_an_ky_meta_toi_thuong", "Ấn Ký MetaLearn Tối Thượng", "badges", "mythic", 2500),
    item("ui_tinh_gon_mac_dinh", "Tinh Gọn Thanh Lịch", "ui_effects", "common", 0),
    item("ui_kinh_suong_mai", "Kính Sương Mai", "ui_effects", "common", 0),
    item("ui_vien_muc_co_dien", "Viền Mực Học Thuật", "ui_effects", "common", 0),
    item("ui_anh_xanh_bien", "Ánh Xanh Đại Dương", "ui_effects", "common", 70),
    item("ui_anh_la_cat_tien", "Sắc Lá Cát Tiên", "ui_effects", "common", 80),
    item("ui_ho_phach_am", "Hổ Phách Ấm Áp", "ui_effects", "common", 90),
    item("ui_song_tu_nhe", "Sóng Từ Thanh Nhẹ", "ui_effects", "common", 100),
    item("ui_anh_bac_toi_gian", "Ánh Bạc Tối Giản", "ui_effects", "common", 110),
    item("ui_hoa_dao_diu", "Sắc Đào Dịu Nhẹ", "ui_effects", "common", 120),
    item("ui_muc_tram_lang", "Mực Trầm Lắng", "ui_effects", "common", 130),
    item("ui_nghieng_nhe_3d", "Thẻ Nổi Khối Nhẹ", "ui_effects", "common", 140),
    item("ui_cham_xanh_ngoc", "Chàm Xanh Ngọc", "ui_effects", "common", 150),
    item("ui_bong_rgb_mem", "Bóng Sắc Mềm Mại", "ui_effects", "common", 160),
    item("ui_kinh_thach_anh", "Kính Thạch Anh Tím", "ui_effects", "common", 170),
    item("ui_vien_xoay_cham", "Viền Xoay Sắc Lam", "ui_effects", "common", 180),
    item("ui_tia_quet_tinh_te", "Tia Quét Tinh Tế", "ui_effects", "common", 190),
    item("ui_vien_neon_lam", "Viền Neon Lam Điện", "ui_effects", "rare", 240),
    item("ui_cuc_quang_the", "Thẻ Cực Quang Mờ", "ui_effects", "rare", 260),
    item("ui_khung_hud_so", "Khung Điều Khiển Số", "ui_effects", "rare", 280),
    item("ui_anh_kim_tuyet", "Ánh Kim Tuyến Bạc", "ui_effects", "rare", 300),
    item("ui_bong_rgb_song", "Bóng Đổ Quang Phổ", "ui_effects", "rare", 320),
    item("ui_la_bac_lang_kinh", "Lá Bạc Lăng Kính", "ui_effects", "rare", 340),
    item("ui_song_tu_luc_bao", "Sóng Từ Lục Bảo", "ui_effects", "rare", 360),
    item("ui_vien_xoay_tim_hong", "Viền Xoay Tím Hồng", "ui_effects", "rare", 380),
    item("ui_kinh_bang_cuc", "Kính Băng Bắc Cực", "ui_effects", "rare", 400),
    item("ui_quet_radar_xanh", "Tia Quét Radar Xanh", "ui_effects", "rare", 420),
    item("ui_thuy_mac_hoang_kim", "Thủy Mặc Hoàng Kim", "ui_effects", "rare", 440),
    item("ui_the_3d_thach_anh", "Khối 3D Thạch Anh", "ui_effects", "rare", 460),
    item("ui_nhip_tim_ruby", "Nhịp Tim Hồng Ngọc", "ui_effects", "rare", 480),
    item("ui_neon_hoa_anh_dao", "Neon Hoa Anh Đào", "ui_effects", "rare", 500),
    item("ui_conic_cyberpunk", "Viền Xoay Cyberpunk", "ui_effects", "epic", 650),
    item("ui_hud_phi_thuyen", "Giao Diện Phi Thuyền", "ui_effects", "epic", 700),
    item("ui_la_vang_hoang_gia", "Lá Vàng Hoàng Gia", "ui_effects", "epic", 760),
    item("ui_lang_kinh_cau_vong", "Lăng Kính Cầu Vồng", "ui_effects", "epic", 820),
    item("ui_cuc_quang_tinh_van", "Cực Quang Tinh Vân", "ui_effects", "epic", 880),
    item("ui_bong_rgb_sieu_thuc", "Bóng Đổ Siêu Thực", "ui_effects", "epic", 940),
    item("ui_quet_luong_tu", "Tia Quét Lượng Tử", "ui_effects", "epic", 1000),
    item("ui_kinh_pha_le_ngoc", "Kính Pha Lê Ngọc Bích", "ui_effects", "epic", 1060),
    item("ui_song_tu_thai_duong", "Sóng Từ Thái Dương", "ui_effects", "epic", 1120),
    item("ui_noi_khoi_kim_cuong", "Nổi Khối Kim Cương", "ui_effects", "epic", 1180),
    item("ui_conic_thai_duong", "Vòng Năng Lượng Mặt Trời", "ui_effects", "legendary", 1350),
    item("ui_prism_bach_kim", "Phản Quang Bạch Kim", "ui_effects", "legendary", 1450),
    item("ui_hud_trung_tam_chi_huy", "Trung Tâm Chỉ Huy Vũ Trụ", "ui_effects", "legendary", 1550),
    item("ui_neon_song_tinh_tu", "Neon Sóng Tinh Tú", "ui_effects", "legendary", 1650),
    item("ui_aurora_hoang_hon", "Cực Quang Hoàng Hôn", "ui_effects", "legendary", 1750),
    item("ui_anh_kim_long_hoang", "Ánh Kim Long Hoàng", "ui_effects", "legendary", 1850),
    item("ui_rgb_ngan_ha", "Quầng Sáng Ngân Hà", "ui_effects", "legendary", 1950),
    item("ui_nhip_tho_phuong_hoang", "Nhịp Thở Phượng Hoàng", "ui_effects", "legendary", 2050),
    item("ui_conic_vo_cuc", "Viền Xoay Vô Cực", "ui_effects", "mythic", 2250),
    item("ui_prism_thien_ha", "Lăng Kính Thiên Hà", "ui_effects", "mythic", 2350),
    item("ui_cyber_sieu_viet", "Quét Ánh Sáng Siêu Việt", "ui_effects", "mythic", 2450),
    item("ui_aurora_toi_thuong", "Hào Quang MetaLearn Tối Thượng", "ui_effects", "mythic", 2500),
    item("sound_phim_co_blue", "Phím Cơ Blue Switch", "sound_packs", "common", 0),
    item("sound_giot_nuoc_trong", "Giọt Nước Trong Veo", "sound_packs", "common", 0),
    item("sound_piano_hoc_thuat", "Piano Học Thuật", "sound_packs", "common", 0),
    item("sound_phim_co_red", "Phím Cơ Red Switch", "sound_packs", "common", 60),
    item("sound_phim_co_brown", "Phím Cơ Brown Switch", "sound_packs", "common", 70),
    item("sound_phim_topre_thock", "Phím Topre Trầm Ấm", "sound_packs", "common", 80),
    item("sound_lofi_pop_nhe", "Lo-Fi Pop Thư Giãn", "sound_packs", "common", 90),
    item("sound_marimba_go", "Marimba Gỗ Ấm", "sound_packs", "common", 100),
    item("sound_chuong_gio_tre", "Chuông Gió Tre Làng", "sound_packs", "common", 110),
    item("sound_kalimba_go_rung", "Kalimba Rừng Xanh", "sound_packs", "common", 120),
    item("sound_suoi_chay_nhe", "Suối Nguồn Róc Rách", "sound_packs", "common", 130),
    item("sound_but_bi_click", "Cò Bút Bi Tách Tách", "sound_packs", "common", 140),
    item("sound_sao_truc_chieu", "Sáo Trúc Chiều Quê", "sound_packs", "common", 150),
    item("sound_bong_bong_xanh", "Bong Bóng Vỡ Nhẹ", "sound_packs", "common", 160),
    item("sound_dan_harp_sang", "Đàn Hạc Ban Mai", "sound_packs", "common", 170),
    item("sound_chuong_thuy_tinh_nho", "Chuông Thủy Tinh Nhỏ", "sound_packs", "common", 180),
    item("sound_pha_le_tinh_khiet", "Pha Lê Tinh Khiết", "sound_packs", "rare", 230),
    item("sound_chiptune_8bit", "Chiptune 8-Bit Cổ Điển", "sound_packs", "rare", 250),
    item("sound_arcade_xu_vang", "Arcade Xu Vàng", "sound_packs", "rare", 270),
    item("sound_koto_nhat_ban", "Đàn Koto Nhật Bản", "sound_packs", "rare", 290),
    item("sound_scifi_bang_dieu_khien", "Bảng Điều Khiển Khoa Học", "sound_packs", "rare", 310),
    item("sound_trong_taiko", "Trống Taiko Hào Hùng", "sound_packs", "rare", 330),
    item("sound_chuong_gio_bac", "Chuông Gió Bạc Lấp Lánh", "sound_packs", "rare", 350),
    item("sound_piano_hoa_tau", "Đại Dương Cầm Hòa Tấu", "sound_packs", "rare", 370),
    item("sound_synth_lofi_mua", "Synth Lo-Fi Đêm Mưa", "sound_packs", "rare", 390),
    item("sound_phim_co_holy_panda", "Phím Cơ Holy Panda", "sound_packs", "rare", 410),
    item("sound_laser_nhanh", "Tia Laser Tương Lai", "sound_packs", "rare", 430),
    item("sound_phao_hoa_tet", "Pháo Hoa Đêm Hội", "sound_packs", "rare", 450),
    item("sound_marimba_nhiet_doi", "Marimba Nhiệt Đới", "sound_packs", "rare", 470),
    item("sound_dan_tranh_que", "Đàn Tranh Cổ Điển", "sound_packs", "rare", 490),
    item("sound_cyberpunk_neon_synth", "Cyberpunk Neon Synth", "sound_packs", "epic", 640),
    item("sound_pha_le_cuc_quang", "Pha Lê Cực Quang", "sound_packs", "epic", 700),
    item("sound_chiptune_16bit_hero", "Chiptune 16-Bit Anh Hùng", "sound_packs", "epic", 760),
    item("sound_kalimba_tinh_van", "Kalimba Tinh Vân", "sound_packs", "epic", 820),
    item("sound_scifi_luong_tu", "Cộng Hưởng Lượng Tử", "sound_packs", "epic", 880),
    item("sound_chuong_chua_tinh_tam", "Chuông Đồng Tĩnh Tâm", "sound_packs", "epic", 940),
    item("sound_harp_thien_duong", "Đàn Hạc Thiên Đường", "sound_packs", "epic", 1000),
    item("sound_laser_plasma", "Súng Plasma Điện Quang", "sound_packs", "epic", 1060),
    item("sound_phim_co_gasket_custom", "Bàn Phím Custom Gasket", "sound_packs", "epic", 1120),
    item("sound_nuoc_pha_le_ngam", "Suối Pha Lê Hang Ngọc", "sound_packs", "epic", 1180),
    item("sound_vu_tru_ngan_ha", "Hòa Âm Ngân Hà", "sound_packs", "legendary", 1350),
    item("sound_kim_cuong_hoang_gia", "Chuông Kim Cương Hoàng Gia", "sound_packs", "legendary", 1450),
    item("sound_synthwave_80s", "Synthwave Thập Niên 80", "sound_packs", "legendary", 1550),
    item("sound_phao_hoa_giao_thua", "Đại Tiệc Pháo Hoa", "sound_packs", "legendary", 1650),
    item("sound_trong_chien_thang", "Khải Hoàn Ca Trống Hội", "sound_packs", "legendary", 1750),
    item("sound_sao_ngoc_tien_canh", "Sáo Ngọc Tiên Cảnh", "sound_packs", "legendary", 1850),
    item("sound_arcade_sieu_cap", "Arcade Siêu Cấp Vàng", "sound_packs", "legendary", 1950),
    item("sound_piano_anh_sao", "Dương Cầm Ánh Sao", "sound_packs", "legendary", 2050),
    item("sound_giao_huong_thien_ha", "Giao Hưởng Thiên Hà", "sound_packs", "mythic", 2250),
    item("sound_anh_sang_khoi_nguyen", "Âm Vang Khởi Nguyên", "sound_packs", "mythic", 2350),
    item("sound_luong_tu_sieu_viet", "Cộng Hưởng Siêu Việt", "sound_packs", "mythic", 2450),
    item("sound_meta_toi_thuong", "Thanh Âm MetaLearn Tối Thượng", "sound_packs", "mythic", 2500),
    item("bg_luoi_suong_mai", "Lưới Sương Mai", "backgrounds", "common", 0),
    item("bg_dom_dom_cat_tien", "Đom Đóm Đại Ngàn", "backgrounds", "common", 0),
    item("bg_song_bien_em", "Sóng Biển Êm Đềm", "backgrounds", "common", 0),
    item("bg_bong_bong_xanh", "Bong Bóng Đại Dương", "backgrounds", "common", 70),
    item("bg_tuyet_dau_mua", "Tuyết Đầu Mùa", "backgrounds", "common", 80),
    item("bg_hoa_dao_xuan", "Cánh Đào Mùa Xuân", "backgrounds", "common", 90),
    item("bg_luoi_ho_phach", "Nắng Chiều Hổ Phách", "backgrounds", "common", 100),
    item("bg_sao_dem_yen", "Bầu Trời Sao Yên Bình", "backgrounds", "common", 110),
    item("bg_to_ong_toi_gian", "Lưới Tổ Ong Học Thuật", "backgrounds", "common", 120),
    item("bg_tan_lua_am", "Tàn Lửa Ấm Áp", "backgrounds", "common", 130),
    item("bg_song_bac_ha", "Sóng Bạc Hà Mát Lành", "backgrounds", "common", 140),
    item("bg_luoi_oai_huong", "Sắc Oải Hương Dịu", "backgrounds", "common", 150),
    item("bg_bong_bong_hong", "Bong Bóng Sắc Đào", "backgrounds", "common", 160),
    item("bg_mang_no_ron_nho", "Mạng Kết Nối Tri Thức", "backgrounds", "common", 170),
    item("bg_lang_kinh_suong", "Lăng Kính Sương Mờ", "backgrounds", "common", 180),
    item("bg_dom_dom_vang", "Đom Đóm Đêm Hè", "backgrounds", "common", 190),
    item("bg_cuc_quang_bac_au", "Cực Quang Bắc Âu", "backgrounds", "rare", 240),
    item("bg_mua_sao_bang_lam", "Mưa Sao Băng Lam", "backgrounds", "rare", 260),
    item("bg_ma_tran_xanh", "Dòng Chảy Mã Số", "backgrounds", "rare", 280),
    item("bg_luoi_synth_tim", "Lưới Synthwave Cổ Điển", "backgrounds", "rare", 300),
    item("bg_hoa_anh_dao_kyoto", "Vườn Anh Đào Kyoto", "backgrounds", "rare", 320),
    item("bg_tuyet_giang_sinh", "Đêm Tuyết Giáng Sinh", "backgrounds", "rare", 340),
    item("bg_tinh_van_cham", "Tinh Vân Chàm Sâu", "backgrounds", "rare", 360),
    item("bg_mang_tri_tue_ai", "Mạng Lưới Trí Tuệ", "backgrounds", "rare", 380),
    item("bg_to_ong_neon", "Tổ Ong Ánh Điện", "backgrounds", "rare", 400),
    item("bg_tan_lua_phuong_hoang", "Tàn Lửa Phượng Hoàng", "backgrounds", "rare", 420),
    item("bg_sao_vu_tru_sau", "Hành Trình Không Gian", "backgrounds", "rare", 440),
    item("bg_song_hoang_hon", "Sóng Biển Hoàng Hôn", "backgrounds", "rare", 460),
    item("bg_lang_kinh_thach_anh", "Lăng Kính Thạch Anh", "backgrounds", "rare", 480),
    item("bg_dom_dom_ngoc", "Rừng Đom Đóm Ngọc Bích", "backgrounds", "rare", 500),
    item("bg_cuc_quang_tim_ngoc", "Cực Quang Tím Ngọc", "backgrounds", "epic", 660),
    item("bg_mua_sao_bang_vang", "Mưa Sao Băng Hoàng Kim", "backgrounds", "epic", 720),
    item("bg_ma_tran_cyber", "Ma Trận Điện Quang", "backgrounds", "epic", 780),
    item("bg_luoi_cyberpunk_neon", "Đường Chân Trời Cyberpunk", "backgrounds", "epic", 840),
    item("bg_tinh_van_hong_ngoc", "Tinh Vân Hồng Ngọc", "backgrounds", "epic", 900),
    item("bg_mang_luong_tu", "Mạng Sóng Lượng Tử", "backgrounds", "epic", 960),
    item("bg_to_ong_hoang_kim", "Tổ Ong Hoàng Kim", "backgrounds", "epic", 1020),
    item("bg_lang_kinh_cau_vong", "Lăng Kính Cầu Vồng", "backgrounds", "epic", 1080),
    item("bg_bong_bong_ngan_ha", "Bong Bóng Ngân Hà", "backgrounds", "epic", 1140),
    item("bg_hoa_mai_tet_viet", "Mưa Hoa Mai Ngày Tết", "backgrounds", "epic", 1200),
    item("bg_thien_ha_xoay", "Thiên Hà Xoáy Vô Tận", "backgrounds", "legendary", 1380),
    item("bg_cuc_quang_hoang_gia", "Cực Quang Hoàng Gia", "backgrounds", "legendary", 1480),
    item("bg_bao_sao_bang", "Đại Mưa Sao Băng", "backgrounds", "legendary", 1580),
    item("bg_hoa_lua_thai_duong", "Bão Lửa Thái Dương", "backgrounds", "legendary", 1680),
    item("bg_sieu_luoi_tuong_lai", "Siêu Lưới Tương Lai", "backgrounds", "legendary", 1780),
    item("bg_sao_sieu_toc", "Bước Nhảy Ánh Sáng", "backgrounds", "legendary", 1880),
    item("bg_song_anh_trang", "Sóng Bạc Đêm Trăng", "backgrounds", "legendary", 1980),
    item("bg_ma_tran_hoang_kim", "Ma Trận Hoàng Kim", "backgrounds", "legendary", 2080),
    item("bg_vu_tru_khoi_nguyen", "Vũ Trụ Khởi Nguyên", "backgrounds", "mythic", 2250),
    item("bg_cuc_quang_vo_cuc", "Cực Quang Vô Cực", "backgrounds", "mythic", 2350),
    item("bg_lang_kinh_thien_ha", "Lăng Kính Thiên Hà", "backgrounds", "mythic", 2450),
    item("bg_tri_tue_toi_thuong", "Mạng Trí Tuệ Tối Thượng", "backgrounds", "mythic", 2500),
    item("task_phao_giay_vui", "Pháo Giấy Chiến Thắng", "task_effects", "common", 0),
    item("task_sao_bung_no", "Bùng Nổ Ánh Sao", "task_effects", "common", 0),
    item("task_song_xung_xanh", "Sóng Lan Tỏa Xanh", "task_effects", "common", 0),
    item("task_dai_ruy_bang_xuan", "Dải Ruy Băng Lễ Hội", "task_effects", "common", 70),
    item("task_phao_hoa_nho", "Pháo Hoa Đêm Hè", "task_effects", "common", 80),
    item("task_mua_xu_dong", "Cơn Mưa Xu Thưởng", "task_effects", "common", 90),
    item("task_buom_xanh_bay", "Đàn Bướm Ngọc Bay", "task_effects", "common", 100),
    item("task_tia_set_xanh", "Tia Sét Phản Xạ", "task_effects", "common", 110),
    item("task_vong_ma_phap_lam", "Vòng Tròn Tri Thức", "task_effects", "common", 120),
    item("task_phao_giay_pastel", "Pháo Giấy Pastel", "task_effects", "common", 130),
    item("task_xoay_la_xanh", "Lốc Xoáy Lá Xanh", "task_effects", "common", 140),
    item("task_vet_chem_lam", "Vệt Sáng Khai Mở", "task_effects", "common", 150),
    item("task_long_vu_vang", "Lông Vũ Ban Mai", "task_effects", "common", 160),
    item("task_sao_bang_nho", "Mưa Sao Băng Nhẹ", "task_effects", "common", 170),
    item("task_vo_pha_le_xanh", "Vỡ Pha Lê Lam", "task_effects", "common", 180),
    item("task_song_xung_ngoc", "Sóng Xung Ngọc Bích", "task_effects", "common", 190),
    item("task_phao_hoa_da_sac", "Pháo Hoa Đa Sắc", "task_effects", "rare", 240),
    item("task_set_dien_tim", "Sấm Sét Điện Quang", "task_effects", "rare", 260),
    item("task_buom_anh_dao", "Bướm Hoa Anh Đào", "task_effects", "rare", 280),
    item("task_mua_xu_hoang_kim", "Mưa Xu Hoàng Kim", "task_effects", "rare", 300),
    item("task_chem_nang_luong_neon", "Nhát Chém Neon", "task_effects", "rare", 320),
    item("task_vong_ma_phap_vang", "Pháp Trận Hoàng Kim", "task_effects", "rare", 340),
    item("task_phao_giay_vang_bac", "Pháo Giấy Vàng Bạc", "task_effects", "rare", 360),
    item("task_long_phuong_do", "Lông Phượng Hoàng Lửa", "task_effects", "rare", 380),
    item("task_xoay_ngan_ha", "Vòng Xoáy Ngân Hà", "task_effects", "rare", 400),
    item("task_ruy_bang_cau_vong", "Ruy Băng Cầu Vồng", "task_effects", "rare", 420),
    item("task_mua_sao_bang_ngoc", "Mưa Sao Băng Ngọc Bích", "task_effects", "rare", 440),
    item("task_vo_lang_kinh_tim", "Vỡ Lăng Kính Thạch Anh", "task_effects", "rare", 460),
    item("task_sao_sieu_tan_tinh", "Siêu Tân Tinh Lam", "task_effects", "rare", 480),
    item("task_song_xung_hong_ngoc", "Sóng Xung Hồng Ngọc", "task_effects", "rare", 500),
    item("task_dai_phao_hoa_tet", "Đại Pháo Hoa Giao Thừa", "task_effects", "epic", 660),
    item("task_loi_dinh_chien_than", "Lôi Đình Chiến Thần", "task_effects", "epic", 720),
    item("task_vu_dieu_buom_cuc_quang", "Vũ Điệu Bướm Cực Quang", "task_effects", "epic", 780),
    item("task_kho_bau_xu_vang", "Bùng Nổ Kho Báu Xu", "task_effects", "epic", 840),
    item("task_nhat_chem_luong_tu", "Nhát Chém Lượng Tử", "task_effects", "epic", 900),
    item("task_phap_tran_thien_van", "Pháp Trận Thiên Văn", "task_effects", "epic", 960),
    item("task_phuong_hoang_tai_sinh", "Phượng Hoàng Tái Sinh", "task_effects", "epic", 1020),
    item("task_con_loc_cuc_quang", "Cơn Lốc Cực Quang", "task_effects", "epic", 1080),
    item("task_mua_thien_thach_tim", "Mưa Thiên Thạch Tím", "task_effects", "epic", 1140),
    item("task_vo_kim_cuong_da_sac", "Vỡ Kim Cương Đa Sắc", "task_effects", "epic", 1200),
    item("task_le_hoi_anh_sang", "Đại Lễ Hội Ánh Sáng", "task_effects", "legendary", 1380),
    item("task_sieu_tan_tinh_hoang_kim", "Siêu Tân Tinh Hoàng Kim", "task_effects", "legendary", 1480),
    item("task_thien_loi_cuong_bao", "Thiên Lôi Cuồng Bạo", "task_effects", "legendary", 1580),
    item("task_long_khai_thien_ha", "Nhát Chém Long Vương", "task_effects", "legendary", 1680),
    item("task_phap_tran_de_vuong", "Pháp Trận Đế Vương", "task_effects", "legendary", 1780),
    item("task_mua_sao_bang_thien_ha", "Thác Sao Băng Thiên Hà", "task_effects", "legendary", 1880),
    item("task_xoay_lo_den_anh_sao", "Vòng Xoáy Vũ Trụ", "task_effects", "legendary", 1980),
    item("task_hoan_ca_kim_tuyen", "Hoan Ca Kim Tuyến Đỉnh Cao", "task_effects", "legendary", 2080),
    item("task_khai_nguyen_vu_tru", "Vụ Nổ Khởi Nguyên", "task_effects", "mythic", 2250),
    item("task_phuong_hoang_thien_ha", "Phượng Hoàng Thiên Hà", "task_effects", "mythic", 2350),
    item("task_lang_kinh_vo_cuc", "Vỡ Lăng Kính Vô Cực", "task_effects", "mythic", 2450),
    item("task_khai_hoan_meta_toi_thuong", "Khải Hoàn MetaLearn Tối Thượng", "task_effects", "mythic", 2500),
    item("trail_bui_sao_xanh", "Bụi Sao Thanh Lịch", "cursor_trails", "common", 0),
    item("trail_dai_lua_lam", "Dải Lụa Lam Ngọc", "cursor_trails", "common", 0),
    item("trail_bong_bong_nhe", "Bong Bóng Sương Mai", "cursor_trails", "common", 0),
    item("trail_canh_dao_nhe", "Cánh Đào Bay Nhẹ", "cursor_trails", "common", 60),
    item("trail_muc_but_may", "Nét Mực Bút Máy", "cursor_trails", "common", 70),
    item("trail_la_rung_cat_tien", "Hạt Nắng Rừng Xanh", "cursor_trails", "common", 80),
    item("trail_khoi_trang_em", "Làn Khói Mây Nhẹ", "cursor_trails", "common", 90),
    item("trail_pixel_xanh_ngoc", "Điểm Ảnh Cổ Điển", "cursor_trails", "common", 100),
    item("trail_tia_sang_vang", "Tia Lấp Lánh Vàng", "cursor_trails", "common", 110),
    item("trail_vong_song_bac", "Vòng Sóng Bạc Mảnh", "cursor_trails", "common", 120),
    item("trail_sao_choi_xanh", "Sao Chổi Lam Nhỏ", "cursor_trails", "common", 130),
    item("trail_long_vu_trang", "Lông Vũ Mây Trắng", "cursor_trails", "common", 140),
    item("trail_so_nhi_phan_xanh", "Chuỗi Nhị Phân Xanh", "cursor_trails", "common", 150),
    item("trail_bong_bong_dao", "Bong Bóng Hồng Đào", "cursor_trails", "common", 160),
    item("trail_muc_thu_phap", "Mực Thư Pháp Đen Vàng", "cursor_trails", "common", 170),
    item("trail_lang_kinh_suong", "Lăng Kính Sương Bạc", "cursor_trails", "common", 180),
    item("trail_dai_lua_neon", "Dải Lụa Neon Lam Hồng", "cursor_trails", "rare", 230),
    item("trail_plasma_tim", "Dòng Plasma Thạch Anh", "cursor_trails", "rare", 250),
    item("trail_sao_choi_vang", "Sao Chổi Hoàng Kim", "cursor_trails", "rare", 270),
    item("trail_hoa_anh_dao_bay", "Mưa Cánh Anh Đào", "cursor_trails", "rare", 290),
    item("trail_pixel_arcade", "Điểm Ảnh Arcade 8-Bit", "cursor_trails", "rare", 310),
    item("trail_so_nhi_phan_cyber", "Mã Nguồn Điện Quang", "cursor_trails", "rare", 330),
    item("trail_bui_tien_ngoc", "Bụi Tiên Lục Bảo", "cursor_trails", "rare", 350),
    item("trail_khoi_tim_huyen_bi", "Làn Khói Tím Huyền Bí", "cursor_trails", "rare", 370),
    item("trail_vong_nang_luong", "Vòng Năng Lượng Xanh", "cursor_trails", "rare", 390),
    item("trail_long_vu_phuong_hoang", "Lông Vũ Phượng Hoàng", "cursor_trails", "rare", 410),
    item("trail_lang_kinh_ruby", "Mảnh Lăng Kính Ruby", "cursor_trails", "rare", 430),
    item("trail_bong_bong_cau_vong", "Bong Bóng Xà Phòng", "cursor_trails", "rare", 450),
    item("trail_muc_ngan_ha", "Mực Ngân Hà Lấp Lánh", "cursor_trails", "rare", 470),
    item("trail_bui_tuyet_bang", "Bụi Tinh Thể Băng", "cursor_trails", "rare", 490),
    item("trail_dai_lua_cuc_quang", "Dải Lụa Cực Quang", "cursor_trails", "epic", 650),
    item("trail_plasma_cyberpunk", "Dòng Plasma Cyberpunk", "cursor_trails", "epic", 710),
    item("trail_sao_choi_tinh_van", "Sao Chổi Tinh Vân", "cursor_trails", "epic", 770),
    item("trail_canh_mai_hoang_kim", "Cánh Mai Vàng May Mắn", "cursor_trails", "epic", 830),
    item("trail_lang_kinh_cuc_quang", "Lăng Kính Cực Quang", "cursor_trails", "epic", 890),
    item("trail_sao_lap_lanh_hoang_gia", "Bụi Sao Hoàng Gia", "cursor_trails", "epic", 950),
    item("trail_long_vu_thien_than", "Lông Vũ Thiên Thần", "cursor_trails", "epic", 1010),
    item("trail_vong_xoay_luong_tu", "Vòng Sóng Lượng Tử", "cursor_trails", "epic", 1070),
    item("trail_khoi_lua_rong", "Khói Lửa Long Vương", "cursor_trails", "epic", 1130),
    item("trail_pixel_hoang_kim", "Điểm Ảnh Hoàng Kim", "cursor_trails", "epic", 1190),
    item("trail_sao_bang_thien_ha", "Sao Chổi Thiên Hà", "cursor_trails", "legendary", 1380),
    item("trail_dai_lua_thai_duong", "Dải Lụa Thái Dương", "cursor_trails", "legendary", 1480),
    item("trail_plasma_sieu_toc", "Tia Plasma Siêu Tốc", "cursor_trails", "legendary", 1580),
    item("trail_lang_kinh_kim_cuong", "Vệt Kim Cương Đa Diện", "cursor_trails", "legendary", 1680),
    item("trail_bui_sao_de_vuong", "Bụi Sao Đế Vương", "cursor_trails", "legendary", 1780),
    item("trail_long_vu_cuc_quang", "Lông Vũ Cực Quang", "cursor_trails", "legendary", 1880),
    item("trail_nhi_phan_hoang_kim", "Dòng Mã Hoàng Kim", "cursor_trails", "legendary", 1980),
    item("trail_bong_bong_tinh_cau", "Tinh Cầu Vũ Trụ", "cursor_trails", "legendary", 2080),
    item("trail_dai_lua_vo_cuc", "Dải Lụa Vô Cực", "cursor_trails", "mythic", 2250),
    item("trail_plasma_khoi_nguyen", "Dòng Chảy Khởi Nguyên", "cursor_trails", "mythic", 2350),
    item("trail_sao_thien_ha_toi_thuong", "Mưa Sao Thần Thoại", "cursor_trails", "mythic", 2450),
    item("trail_long_phuong_meta", "Cánh Sáng MetaLearn Tối Thượng", "cursor_trails", "mythic", 2500),
    item("click_vong_song_xanh", "Sóng Chạm Thanh Lịch", "click_effects", "common", 0),
    item("click_radar_nhe", "Tín Hiệu Radar Nhẹ", "click_effects", "common", 0),
    item("click_canh_hoa_dao", "Cánh Hoa Nở Khẽ", "click_effects", "common", 0),
    item("click_giay_mau_vui", "Pháo Giấy Tí Hon", "click_effects", "common", 60),
    item("click_song_am_bac_ha", "Sóng Âm Bạc Hà", "click_effects", "common", 70),
    item("click_giot_muc_xanh", "Giọt Mực Học Đường", "click_effects", "common", 80),
    item("click_trai_tim_hong", "Nhịp Tim Dịu Dàng", "click_effects", "common", 90),
    item("click_pha_le_nho", "Tia Pha Lê Mảnh", "click_effects", "common", 100),
    item("click_sen_no_nhe", "Búp Sen Khai Nở", "click_effects", "common", 110),
    item("click_luc_giac_so", "Xung Lục Giác Số", "click_effects", "common", 120),
    item("click_tia_lua_nho", "Tia Lửa Ấm Áp", "click_effects", "common", 130),
    item("click_tia_set_ngan", "Tia Chớp Tức Thì", "click_effects", "common", 140),
    item("click_nhieu_so_nhe", "Nhiễu Số Tinh Tế", "click_effects", "common", 150),
    item("click_nova_xanh_ngoc", "Điểm Sáng Ngọc Bích", "click_effects", "common", 160),
    item("click_vong_ho_phach", "Vòng Hổ Phách Ấm", "click_effects", "common", 170),
    item("click_radar_cat_tien", "Radar Rừng Xanh", "click_effects", "common", 180),
    item("click_pha_le_thach_anh", "Nổ Pha Lê Thạch Anh", "click_effects", "rare", 230),
    item("click_set_neon_lam", "Sét Neon Điện Quang", "click_effects", "rare", 250),
    item("click_hoa_anh_dao_ro", "Bung Cánh Anh Đào", "click_effects", "rare", 270),
    item("click_sen_ngoc_hoang_hon", "Hoa Sen Hoàng Hôn", "click_effects", "rare", 290),
    item("click_luc_giac_cyber", "Lục Giác Điện Tử", "click_effects", "rare", 310),
    item("click_trai_tim_ruby", "Bùng Nổ Trái Tim Ruby", "click_effects", "rare", 330),
    item("click_tia_lua_phuong_hoang", "Tia Lửa Phượng Hoàng", "click_effects", "rare", 350),
    item("click_song_am_synth", "Sóng Âm Synthwave", "click_effects", "rare", 370),
    item("click_glitch_neon", "Xung Glitch Neon", "click_effects", "rare", 390),
    item("click_nova_thai_duong", "Chớp Thái Dương", "click_effects", "rare", 410),
    item("click_giay_mau_hoang_kim", "Kim Tuyến Vàng Bạc", "click_effects", "rare", 430),
    item("click_muc_thuy_mac", "Loang Mực Thủy Mặc", "click_effects", "rare", 450),
    item("click_radar_tinh_van", "Radar Tinh Vân", "click_effects", "rare", 470),
    item("click_vong_cuc_quang", "Vòng Năng Lượng Cực Quang", "click_effects", "rare", 490),
    item("click_nova_ngan_ha", "Siêu Tân Tinh Tí Hon", "click_effects", "epic", 660),
    item("click_set_loi_dinh", "Lôi Đình Tức Thời", "click_effects", "epic", 720),
    item("click_sen_pha_le_ngoc", "Sen Pha Lê Ngọc Bích", "click_effects", "epic", 780),
    item("click_pha_le_cau_vong", "Vỡ Pha Lê Cầu Vồng", "click_effects", "epic", 840),
    item("click_hex_luong_tu", "Xung Lục Giác Lượng Tử", "click_effects", "epic", 900),
    item("click_canh_mai_vang", "Bung Hoa Mai Tết", "click_effects", "epic", 960),
    item("click_glitch_luong_tu", "Đứt Gãy Lượng Tử", "click_effects", "epic", 1020),
    item("click_lua_long_vuong", "Tia Lửa Long Vương", "click_effects", "epic", 1080),
    item("click_song_am_cuc_quang", "Sóng Âm Cực Quang", "click_effects", "epic", 1140),
    item("click_muc_tinh_tu", "Giọt Mực Tinh Tú", "click_effects", "epic", 1200),
    item("click_nova_hoang_kim", "Vụ Nổ Hoàng Kim", "click_effects", "legendary", 1380),
    item("click_set_thien_ha", "Thiên Lôi Ngân Hà", "click_effects", "legendary", 1480),
    item("click_kim_cuong_thien_dinh", "Bung Kim Cương Thiên Đỉnh", "click_effects", "legendary", 1580),
    item("click_sen_hoang_gia", "Liên Hoa Hoàng Gia", "click_effects", "legendary", 1680),
    item("click_vong_thai_duong", "Vòng Năng Lượng Thái Dương", "click_effects", "legendary", 1780),
    item("click_radar_vu_tru", "Quét Radar Vũ Trụ", "click_effects", "legendary", 1880),
    item("click_trai_tim_thien_than", "Trái Tim Ánh Sao", "click_effects", "legendary", 1980),
    item("click_phao_giay_de_vuong", "Pháo Giấy Đế Vương", "click_effects", "legendary", 2080),
    item("click_nova_khoi_nguyen", "Chạm Khởi Nguyên Vũ Trụ", "click_effects", "mythic", 2250),
    item("click_hex_vo_cuc", "Ấn Lục Giác Vô Cực", "click_effects", "mythic", 2350),
    item("click_pha_le_thien_ha", "Lăng Kính Thiên Hà", "click_effects", "mythic", 2450),
    item("click_meta_toi_thuong", "Xung Chạm MetaLearn Tối Thượng", "click_effects", "mythic", 2500),
    item("avatar_hoc_gia_lam", "Học Giả Sắc Lam", "avatars", "common", 0),
    item("avatar_chibi_nang_dong", "Chibi Năng Động", "avatars", "common", 0),
    item("avatar_hinh_hoc_tinh_te", "Pha Lê Tối Giản", "avatars", "common", 0),
    item("avatar_hoc_gia_tra_sua", "Thư Sinh Ấm Áp", "avatars", "common", 70),
    item("avatar_chibi_hoa_dao", "Chibi Hoa Đào", "avatars", "common", 80),
    item("avatar_linh_vat_cu_meo", "Cú Mèo Tri Thức", "avatars", "common", 90),
    item("avatar_linh_vat_cao_xanh", "Cáo Nhỏ Nhanh Nhạy", "avatars", "common", 100),
    item("avatar_pixel_tan_binh", "Tân Binh Pixel", "avatars", "common", 110),
    item("avatar_hinh_hoc_ho_phach", "Khối Lăng Kính Vàng", "avatars", "common", 120),
    item("avatar_phi_hanh_gia_tap_su", "Phi Hành Gia Tập Sự", "avatars", "common", 130),
    item("avatar_chibi_bac_ha", "Chibi Bạc Hà", "avatars", "common", 140),
    item("avatar_hoc_gia_van_hoc", "Nhà Văn Trẻ", "avatars", "common", 150),
    item("avatar_pixel_lap_trinh", "Lập Trình Viên Pixel", "avatars", "common", 160),
    item("avatar_linh_vat_meo_may", "Mèo Trắng Thư Viện", "avatars", "common", 170),
    item("avatar_neon_song_lam", "Trừu Tượng Sóng Lam", "avatars", "common", 180),
    item("avatar_mecha_trinh_sat", "Robot Trinh Sát Nhỏ", "avatars", "common", 190),
    item("avatar_cyber_hacker_lam", "Hacker Ánh Lam", "avatars", "rare", 240),
    item("avatar_phi_hanh_gia_ngan_ha", "Phi Hành Gia Ngân Hà", "avatars", "rare", 260),
    item("avatar_chibi_phap_su", "Chibi Pháp Sư Nhỏ", "avatars", "rare", 280),
    item("avatar_mecha_ho_ve", "Mecha Hộ Vệ Lam", "avatars", "rare", 300),
    item("avatar_linh_vat_rong_con", "Tiểu Long Ngọc Bích", "avatars", "rare", 320),
    item("avatar_hoc_gia_thien_van", "Nhà Thiên Văn Trẻ", "avatars", "rare", 340),
    item("avatar_pixel_hiep_si", "Hiệp Sĩ Pixel", "avatars", "rare", 360),
    item("avatar_neon_hoa_sen", "Sen Neon Nghệ Thuật", "avatars", "rare", 380),
    item("avatar_hinh_hoc_kim_cuong", "Đa Diện Kim Cương", "avatars", "rare", 400),
    item("avatar_cyber_nhac_si", "DJ Cyberpunk Đêm", "avatars", "rare", 420),
    item("avatar_linh_vat_tho_trang", "Thỏ Ngọc Đêm Trăng", "avatars", "rare", 440),
    item("avatar_than_thoai_tien_phong", "Kỵ Sĩ Nguyệt Quế", "avatars", "rare", 460),
    item("avatar_mecha_anh_duong", "Chiến Cơ Thái Dương", "avatars", "rare", 480),
    item("avatar_phi_hanh_gia_anh_dao", "Phi Hành Gia Anh Đào", "avatars", "rare", 500),
    item("avatar_cyber_samurai", "Kiếm Khách Cyberpunk", "avatars", "epic", 660),
    item("avatar_than_thoai_phuong_hoang", "Sứ Giả Phượng Hoàng", "avatars", "epic", 720),
    item("avatar_mecha_luong_tu", "Mecha Lượng Tử", "avatars", "epic", 780),
    item("avatar_phi_hanh_gia_hoang_kim", "Chỉ Huy Vũ Trụ Vàng", "avatars", "epic", 840),
    item("avatar_chibi_hoang_tu", "Hoàng Tử Chibi", "avatars", "epic", 900),
    item("avatar_neon_cuc_quang", "Thực Thể Cực Quang", "avatars", "epic", 960),
    item("avatar_linh_vat_ky_lan", "Kỳ Lân Ánh Sao", "avatars", "epic", 1020),
    item("avatar_hoc_gia_hoang_gia", "Đại Học Giả Hoàng Gia", "avatars", "epic", 1080),
    item("avatar_pixel_phap_su_sao", "Pháp Sư Sao Pixel", "avatars", "epic", 1140),
    item("avatar_hinh_hoc_ngan_ha", "Lõi Tinh Vân Đa Giác", "avatars", "epic", 1200),
    item("avatar_long_vuong_hoang_kim", "Long Vương Hoàng Kim", "avatars", "legendary", 1380),
    item("avatar_thien_than_anh_sang", "Thiên Thần Ánh Sáng", "avatars", "legendary", 1480),
    item("avatar_cyber_nu_hoang", "Nữ Hoàng Điện Quang", "avatars", "legendary", 1580),
    item("avatar_mecha_sieu_chien_binh", "Siêu Chiến Cơ Thiên Hà", "avatars", "legendary", 1680),
    item("avatar_du_hanh_thoi_gian", "Người Du Hành Thời Gian", "avatars", "legendary", 1780),
    item("avatar_linh_vat_phuong_hoang", "Linh Điểu Bất Tử", "avatars", "legendary", 1880),
    item("avatar_neon_than_so", "Tinh Linh Quang Phổ", "avatars", "legendary", 1980),
    item("avatar_hoc_gia_huyen_thoai", "Hiền Triết Huyền Thoại", "avatars", "legendary", 2080),
    item("avatar_thuong_ton_vu_tru", "Thượng Tôn Vũ Trụ", "avatars", "mythic", 2250),
    item("avatar_kien_truc_su_vo_cuc", "Kiến Trúc Sư Vô Cực", "avatars", "mythic", 2350),
    item("avatar_tinh_the_khoi_nguyen", "Tinh Thể Khởi Nguyên", "avatars", "mythic", 2450),
    item("avatar_hoang_gia_meta_toi_thuong", "Biểu Tượng MetaLearn Tối Thượng", "avatars", "mythic", 2500),
    item("frame_vong_lam_tinh_gon", "Vòng Lam Tinh Gọn", "avatar_frames", "common", 0),
    item("frame_la_cat_tien", "Hào Quang Rừng Xanh", "avatar_frames", "common", 0),
    item("frame_anh_dao_nhe", "Vòng Hoa Anh Đào Nhẹ", "avatar_frames", "common", 0),
    item("frame_nhip_tho_ho_phach", "Nhịp Thở Hổ Phách", "avatar_frames", "common", 60),
    item("frame_vong_bac_co_dien", "Vòng Bạc Cổ Điển", "avatar_frames", "common", 70),
    item("frame_hat_quy_dao_xanh", "Hạt Quỹ Đạo Xanh", "avatar_frames", "common", 80),
    item("frame_luc_giac_bang", "Khung Lục Giác Băng", "avatar_frames", "common", 90),
    item("frame_dai_cuc_quang_nhe", "Dải Cực Quang Dịu", "avatar_frames", "common", 100),
    item("frame_nhip_tho_oai_huong", "Nhịp Thở Oải Hương", "avatar_frames", "common", 110),
    item("frame_tia_dien_nho", "Tia Điện Nhỏ Lam", "avatar_frames", "common", 120),
    item("frame_hanh_tinh_nho", "Quỹ Đạo Hành Tinh Nhỏ", "avatar_frames", "common", 130),
    item("frame_tinh_van_cham", "Vầng Tinh Vân Chàm", "avatar_frames", "common", 140),
    item("frame_anh_lua_am", "Vương Miện Lửa Nhỏ", "avatar_frames", "common", 150),
    item("frame_hoang_kim_dong", "Viền Đồng Hoàng Gia", "avatar_frames", "common", 160),
    item("frame_ao_anh_lam", "Ảo Ảnh Lam Nhẹ", "avatar_frames", "common", 170),
    item("frame_canh_may_trang", "Đôi Cánh Mây Trắng", "avatar_frames", "common", 180),
    item("frame_vong_nang_luong_neon", "Vòng Năng Lượng Neon", "avatar_frames", "rare", 240),
    item("frame_canh_thien_thanh", "Đôi Cánh Thiên Thanh", "avatar_frames", "rare", 260),
    item("frame_tinh_van_tim_hong", "Hào Quang Tinh Vân", "avatar_frames", "rare", 280),
    item("frame_quy_dao_sao_vang", "Quỹ Đạo Sao Vàng", "avatar_frames", "rare", 300),
    item("frame_hologram_cyber", "Hologram Điện Quang", "avatar_frames", "rare", 320),
    item("frame_hoang_gia_bac_vang", "Khung Hoàng Gia Bạc Vàng", "avatar_frames", "rare", 340),
    item("frame_he_mat_troi", "Hệ Hành Tinh Xoay", "avatar_frames", "rare", 360),
    item("frame_ho_quang_dien", "Hồ Quang Điện Sét", "avatar_frames", "rare", 380),
    item("frame_pha_le_thach_anh", "Lục Giác Thạch Anh", "avatar_frames", "rare", 400),
    item("frame_hoa_anh_dao_kyoto", "Vòng Hoa Anh Đào Kyoto", "avatar_frames", "rare", 420),
    item("frame_vuong_mien_lua_do", "Vương Miện Lửa Đỏ", "avatar_frames", "rare", 440),
    item("frame_cuc_quang_bac_cuc", "Dải Cực Quang Bắc Cực", "avatar_frames", "rare", 460),
    item("frame_nhip_tho_ngoc_bich", "Nhịp Thở Ngọc Bích", "avatar_frames", "rare", 480),
    item("frame_vong_hoa_mai_tet", "Vòng Hoa Mai Mùa Xuân", "avatar_frames", "rare", 500),
    item("frame_canh_phuong_hoang", "Đôi Cánh Phượng Hoàng", "avatar_frames", "epic", 660),
    item("frame_tinh_van_ngan_ha", "Hào Quang Ngân Hà", "avatar_frames", "epic", 720),
    item("frame_ho_quang_luong_tu", "Hồ Quang Lượng Tử", "avatar_frames", "epic", 780),
    item("frame_hoang_kim_de_vuong", "Khung Hoàng Kim Đế Vương", "avatar_frames", "epic", 840),
    item("frame_hanh_tinh_ngan_ha", "Quỹ Đạo Ngân Hà", "avatar_frames", "epic", 900),
    item("frame_pha_le_cau_vong", "Lục Giác Cầu Vồng", "avatar_frames", "epic", 960),
    item("frame_hologram_ma_tran", "Hologram Siêu Tốc", "avatar_frames", "epic", 1020),
    item("frame_quy_dao_kim_cuong", "Quỹ Đạo Kim Cương", "avatar_frames", "epic", 1080),
    item("frame_lua_thai_duong", "Vương Miện Thái Dương", "avatar_frames", "epic", 1140),
    item("frame_cuc_quang_tim_ngoc", "Dải Cực Quang Tím Ngọc", "avatar_frames", "epic", 1200),
    item("frame_canh_thien_than_hoang_kim", "Đôi Cánh Hoàng Kim", "avatar_frames", "legendary", 1380),
    item("frame_vong_thai_duong_than", "Vòng Năng Lượng Mặt Trời", "avatar_frames", "legendary", 1480),
    item("frame_thien_ha_xoay_vinh_cuu", "Tinh Vân Vĩnh Cửu", "avatar_frames", "legendary", 1580),
    item("frame_loi_dinh_toan_nang", "Vòng Lôi Đình Toàn Năng", "avatar_frames", "legendary", 1680),
    item("frame_hoang_de_thien_dinh", "Khung Hoàng Đế Thiên Đỉnh", "avatar_frames", "legendary", 1780),
    item("frame_he_tinh_tu_vu_tru", "Hệ Tinh Tú Vũ Trụ", "avatar_frames", "legendary", 1880),
    item("frame_kim_cuong_bach_kim", "Khung Kim Cương Bạch Kim", "avatar_frames", "legendary", 1980),
    item("frame_phuong_hoang_thien_ha", "Vương Miện Phượng Hoàng", "avatar_frames", "legendary", 2080),
    item("frame_canh_vo_cuc", "Đôi Cánh Vô Cực", "avatar_frames", "mythic", 2250),
    item("frame_cuc_quang_khoi_nguyen", "Vầng Cực Quang Khởi Nguyên", "avatar_frames", "mythic", 2350),
    item("frame_hologram_sieu_viet", "Khung Quang Học Siêu Việt", "avatar_frames", "mythic", 2450),
    item("frame_meta_toi_thuong", "Hào Quang MetaLearn Tối Thượng", "avatar_frames", "mythic", 2500),
    item("theme:light", "Sáng Tinh Khiết", "themes", "common", 0),
    item("theme:dark", "Tối OLED", "themes", "common", 0),
    item("theme:paper", "Giấy Đọc Sách", "themes", "common", 0),
    item("theme:high-contrast", "Tương Phản Cao", "themes", "common", 0),
    item("theme:cattien", "Rừng Nhiệt Đới — Đại ngàn Cát Tiên", "themes", "common", 0),
    item("theme:ocean", "Đại Dương Sâu", "themes", "common", 0),
    item("theme:bento-pastel", "Bento Pastel", "themes", "rare", 200),
    item("theme:glass-ice", "Glassmorphism Băng Giá", "themes", "rare", 250),
    item("theme:nord", "Nord Bắc Âu", "themes", "rare", 300),
    item("theme:tet", "Tết Nguyên Đán", "themes", "rare", 300),
    item("theme:xmas", "Giáng Sinh Tuyết Rơi", "themes", "rare", 300),
    item("theme:sakura", "Hoa Anh Đào Mùa Xuân", "themes", "rare", 300),
    item("theme:tokyo-night", "Tokyo Night", "themes", "epic", 350),
    item("theme:dracula", "Dracula", "themes", "epic", 350),
    item("theme:catppuccin", "Catppuccin Mocha", "themes", "epic", 350),
    item("theme:mid-autumn", "Trung Thu Đêm Trăng", "themes", "epic", 350),
    item("theme:synthwave", "Synthwave 80s", "themes", "epic", 400),
    item("theme:cyberpunk", "Cyberpunk Neon", "themes", "legendary", 450),
    item("theme:nebula", "Vũ Trụ Tinh Vân", "themes", "legendary", 500),
    item("theme:eclipse", "Nhật Thực Vàng Đen", "themes", "mythic", 600),
    item("banner_binh_minh_hoc_thuat", "Bình Minh Học Thuật", "banners", "common", 0),
    item("banner_giay_note_toi_gian", "Giấy Ghi Chú Tối Giản", "banners", "common", 0),
    item("banner_song_bien_xanh", "Sóng Biển Xanh", "banners", "common", 120),
    item("banner_thu_vien_co_dien", "Thư Viện Cổ Điển", "banners", "common", 150),
    item("banner_mua_hoa_anh_dao", "Mưa Hoa Anh Đào", "banners", "rare", 280),
    item("banner_cuc_quang_phuong_bac", "Cực Quang Phương Bắc", "banners", "rare", 320),
    item("banner_luoi_cyber_neon", "Lưới Cyber Neon", "banners", "rare", 360),
    item("banner_dai_ngan_cat_tien", "Đại Ngàn Cát Tiên", "banners", "epic", 650),
    item("banner_tinh_van_ngan_ha", "Tinh Vân Ngân Hà", "banners", "epic", 780),
    item("banner_nhat_thuc_hoang_kim", "Nhật Thực Hoàng Kim", "banners", "legendary", 1350),
    item("banner_phuong_hoang_tri_thuc", "Phượng Hoàng Tri Thức", "banners", "legendary", 1600),
    item("banner_thien_ha_vo_cuc", "Thiên Hà Vô Cực", "banners", "mythic", 2400),
    item("bubble_tinh_gian_xanh", "Tinh Giản Xanh", "chat_bubbles", "common", 0),
    item("bubble_giay_kraft_am", "Giấy Kraft Ấm", "chat_bubbles", "common", 0),
    item("bubble_bac_ha_mat", "Bạc Hà Mát", "chat_bubbles", "common", 100),
    item("bubble_pastel_oai_huong", "Pastel Oải Hương", "chat_bubbles", "common", 140),
    item("bubble_kinh_bang_gia", "Kính Băng Giá", "chat_bubbles", "rare", 260),
    item("bubble_vien_neon_xanh", "Viền Neon Xanh", "chat_bubbles", "rare", 320),
    item("bubble_hoa_dao_xuan", "Hoa Đào Xuân", "chat_bubbles", "rare", 350),
    item("bubble_synthwave_hoang_hon", "Synthwave Hoàng Hôn", "chat_bubbles", "epic", 620),
    item("bubble_cuc_quang_ngoc", "Cực Quang Ngọc", "chat_bubbles", "epic", 740),
    item("bubble_hoang_gia_vang", "Hoàng Gia Vàng", "chat_bubbles", "legendary", 1250),
    item("bubble_ngan_ha_tim", "Ngân Hà Tím", "chat_bubbles", "legendary", 1500),
    item("bubble_lang_kinh_than_thoai", "Lăng Kính Thần Thoại", "chat_bubbles", "mythic", 2200),
    item("sticker_hoc_tap_co_ban", "Học Tập Cơ Bản", "stickers", "common", 0),
    item("sticker_cam_xuc_vui", "Cảm Xúc Vui", "stickers", "common", 0),
    item("sticker_toan_ly_hoa", "Toán Lý Hóa", "stickers", "common", 150),
    item("sticker_meo_on_thi", "Mèo Ôn Thi", "stickers", "rare", 300),
    item("sticker_cu_dem_tri_thuc", "Cú Đêm Tri Thức", "stickers", "rare", 340),
    item("sticker_cyber_bot", "Cyber Bot", "stickers", "epic", 640),
    item("sticker_le_hoi_viet", "Lễ Hội Việt", "stickers", "epic", 720),
    item("sticker_chien_binh_diem_10", "Chiến Binh Điểm 10", "stickers", "legendary", 1300),
    item("sticker_rong_vang_hoc_gia", "Rồng Vàng Học Giả", "stickers", "legendary", 1550),
    item("sticker_vu_tru_sieu_viet", "Vũ Trụ Siêu Việt", "stickers", "mythic", 2300),
    item("pet_cu_tri_thuc", "Cú Tri Thức", "pets", "common", 0),
    item("pet_meo_sach", "Mèo Sách", "pets", "common", 0),
    item("pet_soc_ghi_chep", "Sóc Ghi Chép", "pets", "common", 180),
    item("pet_cao_bac_cuc", "Cáo Bắc Cực", "pets", "rare", 380),
    item("pet_rua_pha_le", "Rùa Pha Lê", "pets", "rare", 420),
    item("pet_robot_mini", "Robot Mini", "pets", "epic", 780),
    item("pet_ky_lan_sao", "Kỳ Lân Sao", "pets", "epic", 880),
    item("pet_phuong_hoang_lua", "Phượng Hoàng Lửa", "pets", "legendary", 1500),
    item("pet_rong_ngoc_bich", "Rồng Ngọc Bích", "pets", "legendary", 1800),
    item("pet_linh_thu_thien_ha", "Linh Thú Thiên Hà", "pets", "mythic", 2500),
    item("bgm_mua_nhe_cua_so", "Mưa Nhẹ Cửa Sổ", "bgm_packs", "common", 0),
    item("bgm_rung_dem_yen_tinh", "Rừng Đêm Yên Tĩnh", "bgm_packs", "common", 0),
    item("bgm_lofi_hoc_tap", "Lo-Fi Học Tập", "bgm_packs", "common", 0),
    item("bgm_tieng_song_bien", "Tiếng Sóng Biển", "bgm_packs", "common", 120),
    item("bgm_quan_ca_phe_am", "Quán Cà Phê Ấm", "bgm_packs", "common", 160),
    item("bgm_piano_mua_thu", "Piano Mùa Thu", "bgm_packs", "rare", 300),
    item("bgm_chuong_gio_thien", "Chuông Gió Thiền", "bgm_packs", "rare", 340),
    item("bgm_dan_tranh_tinh_tam", "Đàn Tranh Tĩnh Tâm", "bgm_packs", "rare", 380),
    item("bgm_synthwave_dem_khuya", "Synthwave Đêm Khuya", "bgm_packs", "epic", 680),
    item("bgm_cuc_quang_bac_au", "Cực Quang Bắc Âu", "bgm_packs", "epic", 760),
    item("bgm_khong_gian_vu_tru", "Không Gian Vũ Trụ", "bgm_packs", "legendary", 1400),
    item("bgm_giao_huong_vo_cuc", "Giao Hưởng Vô Cực", "bgm_packs", "mythic", 2200),
    item("anim_theme_sao_dem_tinh_lang", "Sao Đêm Tĩnh Lặng", "animated_themes", "common", 0),
    item("anim_theme_cuc_quang_song", "Cực Quang Sóng", "animated_themes", "rare", 360),
    item("anim_theme_hoa_anh_dao_bay", "Hoa Anh Đào Bay", "animated_themes", "epic", 680),
    item("anim_theme_cyber_matrix", "Cyber Matrix", "animated_themes", "epic", 720),
    item("anim_theme_tinh_van_xoay", "Tinh Vân Xoay", "animated_themes", "legendary", 1450),
    item("anim_theme_luong_tu_da_chieu", "Lượng Tử Đa Chiều", "animated_themes", "mythic", 2400),
];

/// v5.0 Expanded 16-BGM + 8-SFX audio catalog items (registered server-side so purchase & equip pass authoritative validation).
const V5_AUDIO_CATALOG_ITEMS: &[CatalogItem] = &[
    // 16 v5 WASM Focus BGM soundscapes
    item("bgm_lofi_midnight", "Lo-fi Đêm Khuya", "bgm_packs", "common", 0),
    item("bgm_piano_rain", "Piano Mưa Rơi", "bgm_packs", "common", 120),
    item("bgm_classic_library", "Thư Viện Cổ Điển", "bgm_packs", "common", 160),
    item("bgm_nebula_space", "Không Gian Tinh Vân", "bgm_packs", "epic", 980),
    item("bgm_synthwave_focus", "Synthwave Tập Trung", "bgm_packs", "rare", 480),
    item("bgm_tropical_rainforest", "Rừng Mưa Nhiệt Đới", "bgm_packs", "common", 150),
    item("bgm_warm_cafe", "Quán Cà Phê Ấm Áp", "bgm_packs", "common", 180),
    item("bgm_sunrise_ocean", "Sóng Biển Bình Minh", "bgm_packs", "common", 140),
    item("bgm_exam_epic_pulse", "Nhịp Tim Phòng Thi", "bgm_packs", "rare", 540),
    item("bgm_alpha_theta_zen", "Thiền Sóng Alpha & Theta", "bgm_packs", "epic", 1050),
    item("bgm_winter_fireplace", "Lò Sưởi Mùa Đông", "bgm_packs", "rare", 420),
    item("bgm_victory_aura", "Hào Quang Chiến Thắng", "bgm_packs", "legendary", 1750),
    item("bgm_cyber_pulse", "Mạch Xung Tương Lai", "bgm_packs", "epic", 1120),
    item("bgm_bamboo_flute", "Sáo Trúc Thanh Tịnh", "bgm_packs", "rare", 460),
    item("bgm_crystal_chimes", "Chuông Pha Lê Tinh Khiết", "bgm_packs", "legendary", 2100),
    item("bgm_stellar_ambient", "Du Hành Ngân Hà", "bgm_packs", "mythic", 3200),
    // Legacy/fallback BGM aliases
    item("bgm_mua_dem_thu_vien", "Mưa Đêm Thư Viện", "bgm_packs", "common", 0),
    item("bgm_piano_co_dien", "Piano Cổ Điển Tập Trung", "bgm_packs", "common", 0),
    item("bgm_song_bien_binh_minh", "Sóng Biển Bình Minh", "bgm_packs", "common", 0),
    item("bgm_lo_suoi_mua_dong", "Lò Sưởi Mùa Đông", "bgm_packs", "rare", 180),
    item("bgm_rung_nhiet_doi", "Rừng Nhiệt Đới Sương Mai", "bgm_packs", "rare", 180),
    item("bgm_cafe_sai_gon", "Góc Cà Phê Sài Gòn", "bgm_packs", "rare", 220),
    item("bgm_thien_zen_chuong_gio", "Thiền Zen & Chuông Gió", "bgm_packs", "epic", 320),
    item("bgm_song_alpha_tap_trung", "Sóng Alpha Tập Trung Sâu", "bgm_packs", "epic", 360),
    item("bgm_song_theta_ghi_nho", "Sóng Theta Ghi Nhớ Nhanh", "bgm_packs", "epic", 380),
    item("bgm_cuc_quang_bac_cuc", "Cực Quang Bắc Cực", "bgm_packs", "legendary", 550),
    item("bgm_vu_tru_tinh_van", "Vũ Trụ Tinh Vân", "bgm_packs", "legendary", 620),
    item("bgm_tieng_on_nau_tinh_lang", "Tiếng Ồn Nâu Tĩnh Lặng", "bgm_packs", "rare", 160),
    item("bgm_giao_huong_thien_ha", "Giao Hưởng Thiên Hà", "bgm_packs", "mythic", 900),
    // 8 v5 WASM Interactive SFX packs + frontend fallback IDs
    item("sfx_classic_soft", "Cổ Điển Êm Ái", "sound_packs", "common", 0),
    item("sfx_crystal_chime", "Chuông Pha Lê", "sound_packs", "rare", 420),
    item("sfx_cyber_click", "Nhịp Xung Tương Lai", "sound_packs", "rare", 520),
    item("sfx_piano_touch", "Phím Dương Cầm", "sound_packs", "epic", 920),
    item("sfx_wooden_zen", "Gỗ Thiền Tĩnh Lặng", "sound_packs", "epic", 1080),
    item("sfx_cosmic_spark", "Tia Sáng Vũ Trụ", "sound_packs", "legendary", 1750),
    item("sfx_royal_fanfare", "Khải Hoàn Hoàng Gia", "sound_packs", "legendary", 2150),
    item("sfx_vip_diamond", "Kim Cương VIP Độc Bản", "sound_packs", "mythic", 3100),
    item("sound_phim_co_blue", "Phím Cơ Clicky Blue", "sound_packs", "common", 0),
    item("sound_thuy_tinh_pha_le", "Thủy Tinh Pha Lê", "sound_packs", "common", 0),
    item("sound_giot_nuoc_tinh_khiet", "Giọt Nước Tinh Khiết", "sound_packs", "rare", 160),
    item("sound_piano_hoc_thuat", "Piano Học Thuật", "sound_packs", "rare", 220),
    item("sound_chuong_gio_nhat", "Chuông Gió Nhật Bản", "sound_packs", "epic", 320),
    item("sound_arcade_8bit", "Retro 8-Bit Arcade", "sound_packs", "epic", 340),
    item("sound_scifi_holo", "Tương Lai Holo Sci-Fi", "sound_packs", "legendary", 520),
    item("sound_vu_tru_thien_ha", "Vũ Trụ Thiên Hà VIP", "sound_packs", "mythic", 850),
];

struct CatalogIndex {
    all_items: Vec<CatalogItem>,
    by_key: HashMap<String, usize>,
    free_keys: HashSet<String>,
}

static CATALOG_INDEX: OnceLock<CatalogIndex> = OnceLock::new();

fn index() -> &'static CatalogIndex {
    CATALOG_INDEX.get_or_init(|| {
        let v6_count = catalog_v6_data::V6_EXPANSION_ITEMS.len()
            + catalog_v6_data::V6_VOICE_PACKS.len()
            + catalog_v6_data::V6_LIMITED_ITEMS.len();
        let total = CURATED_V8_ITEMS.len()
            + CURATED_V9_EXPANDED_ITEMS.len()
            + LEGACY_CATALOG_ITEMS.len()
            + PHASE2_EXPANSION_ITEMS.len()
            + MLD_VAULT_SPECS.len()
            + V5_AUDIO_CATALOG_ITEMS.len()
            + v6_count;
        let mut all_items = Vec::with_capacity(total);
        let mut seen_ids: HashSet<&'static str> = HashSet::with_capacity(total);

        for leg in LEGACY_CATALOG_ITEMS {
            if !seen_ids.insert(leg.id) {
                continue;
            }
            if let Some(v9) = lookup_curated_v9_expanded_spec(leg.id) {
                all_items.push(v9.item);
                continue;
            }
            all_items.push(CatalogItem {
                id: leg.id,
                name: leg.name,
                category: leg.category,
                rarity: leg.rarity,
                price: leg.price,
                free: leg.free,
                mega_group: mega_group_for_category(leg.category),
                engine: default_engine_for_item(leg.category, leg.rarity),
                styles: infer_legacy_styles(leg.id, leg.name),
                description: "",
                glb_path: None,
            });
        }
        // Exclude legacy overlapping `"Không Gian ..."` (`bg_p2_*`) duplicates to prevent cross-shop leakage
        for p2 in PHASE2_EXPANSION_ITEMS {
            if p2.category == "backgrounds"
                && (p2.id.starts_with("bg_p2_") || p2.name.starts_with("Không Gian "))
            {
                continue;
            }
            if !seen_ids.insert(p2.id) {
                continue;
            }
            all_items.push(*p2);
        }
        for spec in MLD_VAULT_SPECS {
            if !seen_ids.insert(spec.item.id) {
                continue;
            }
            all_items.push(spec.item);
        }
        for aud in V5_AUDIO_CATALOG_ITEMS {
            if !seen_ids.insert(aud.id) {
                continue;
            }
            all_items.push(CatalogItem {
                id: aud.id,
                name: aud.name,
                category: aud.category,
                rarity: aud.rarity,
                price: aud.price,
                free: aud.free,
                mega_group: mega_group_for_category(aud.category),
                engine: default_engine_for_item(aud.category, aud.rarity),
                styles: infer_legacy_styles(aud.id, aud.name),
                description: "",
                glb_path: None,
            });
        }
        for v6 in catalog_v6_data::all_v6_metas() {
            if !seen_ids.insert(v6.item.id) {
                continue;
            }
            all_items.push(v6.item);
        }
        for v7 in catalog_v7_data::all_v7_metas() {
            if !seen_ids.insert(v7.item.id) {
                continue;
            }
            all_items.push(v7.item);
        }
        // Append curated v8 + v9 signature collections after legacy/v6/v7 so existing index ordering stays backward-compatible
        // and `sort="newest"` surfaces curated v9/v8 items first!
        for v8 in CURATED_V8_ITEMS {
            if !seen_ids.insert(v8.item.id) {
                continue;
            }
            all_items.push(v8.item);
        }
        for v9 in CURATED_V9_EXPANDED_ITEMS {
            if !seen_ids.insert(v9.item.id) {
                continue;
            }
            all_items.push(v9.item);
        }

        let mut by_key = HashMap::with_capacity(all_items.len() + 256);
        let mut free_keys = HashSet::new();
        for (idx, it) in all_items.iter().enumerate() {
            by_key.insert(it.id.to_string(), idx);
            by_key.insert(it.id.to_ascii_lowercase(), idx);
            if it.free {
                free_keys.insert(it.id.to_string());
                free_keys.insert(it.id.to_ascii_lowercase());
            }
            if let Some(bare) = it.id.strip_prefix("theme:") {
                by_key.insert(bare.to_string(), idx);
                by_key.insert(bare.to_ascii_lowercase(), idx);
                if it.free {
                    free_keys.insert(bare.to_string());
                    free_keys.insert(bare.to_ascii_lowercase());
                }
            } else if it.category == "animated_themes" {
                let prefixed = format!("theme:{}", it.id);
                by_key.insert(prefixed.clone(), idx);
                by_key.insert(prefixed.to_ascii_lowercase(), idx);
                if it.free {
                    free_keys.insert(prefixed.clone());
                    free_keys.insert(prefixed.to_ascii_lowercase());
                }
            }
        }
        // Legacy festive alias maps to theme:tet (paid, never free)
        if let Some(&tet_idx) = by_key.get("theme:tet") {
            by_key.insert("festive".to_string(), tet_idx);
            by_key.insert("theme:festive".to_string(), tet_idx);
        }
        // Register legacy Mystery Chest aliases pointing directly to the 5 canonical chests
        for (alias, canon) in [
            ("chest_tri_thuc_co_ban", "chest_tri_thuc"),
            ("chest_elite", "chest_tinh_van"),
            ("chest_tinh_anh_lam", "chest_tinh_van"),
            ("chest_legendary", "chest_than_thoai"),
            ("chest_huyen_thoai_kim_cuong", "chest_than_thoai"),
            ("chest_exclusive", "chest_doc_ban"),
            ("chest_event", "chest_su_kien_mua"),
            ("chest_boss_raid_vu_tru", "chest_su_kien_mua"),
        ] {
            if let Some(&cidx) = by_key.get(canon) {
                by_key.entry(alias.to_string()).or_insert(cidx);
            }
        }
        CatalogIndex {
            all_items,
            by_key,
            free_keys,
        }
    })
}

/// Returns all authoritative catalog items (602 legacy + 478 Phase 2 expansion = 1,080 distinct items).
pub fn all_items() -> &'static [CatalogItem] {
    &index().all_items
}

/// Looks up an item in the authoritative catalog (handles both bare theme IDs and `theme:<id>`).
pub fn lookup_item(raw_id: &str) -> Option<&'static CatalogItem> {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return None;
    }
    let idx = index();
    if let Some(&i) = idx.by_key.get(trimmed) {
        return idx.all_items.get(i);
    }
    let lower = trimmed.to_ascii_lowercase();
    idx.by_key.get(&lower).and_then(|&i| idx.all_items.get(i))
}

pub fn is_free_item(raw_id: &str) -> bool {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return true;
    }
    let idx = index();
    if idx.free_keys.contains(trimmed) {
        return true;
    }
    let lower = trimmed.to_ascii_lowercase();
    idx.free_keys.contains(&lower)
}

/// Returns all canonical ownership keys stored in `wallet.owned_items` when acquiring an item.
pub fn canonical_ownership_keys(it: &CatalogItem) -> Vec<String> {
    if let Some(bare) = it.id.strip_prefix("theme:") {
        vec![bare.to_string(), it.id.to_string()]
    } else if it.category == "themes" || it.category == "animated_themes" {
        vec![it.id.to_string(), format!("theme:{}", it.id)]
    } else {
        vec![it.id.to_string()]
    }
}

/// Checks whether a requested shop category (canonical name OR v6 alias) matches an item's category.
pub fn category_str_matches(item_category: &str, requested_category: &str) -> bool {
    let req = requested_category.trim().to_ascii_lowercase();
    if req.is_empty() || req == "all" {
        return true;
    }
    let item_low = item_category.trim().to_ascii_lowercase();
    if item_low == req {
        return true;
    }
    // Broad v6 macro aliases
    if req == "bg_effect" {
        return matches!(item_low.as_str(), "animated_themes" | "backgrounds" | "themes");
    }
    if req == "border_effect" {
        return matches!(
            item_low.as_str(),
            "ui_effects" | "cursor_trails" | "click_effects" | "task_effects"
        );
    }
    let item_canon = canonical_category(&item_low);
    let req_canon = canonical_category(&req);
    item_canon != "other" && item_canon == req_canon
}

/// Checks whether a requested shop category matches the catalog item's authoritative category.
pub fn category_matches(it: &CatalogItem, requested_category: &str) -> bool {
    if category_str_matches(it.category, requested_category) {
        return true;
    }
    // Limited items also match their underlying equip_slot when validating purchase/equip!
    let slot = equip_slot_for_item(it);
    if slot != it.category && category_str_matches(slot, requested_category) {
        return true;
    }
    false
}

fn id_matches_normalized(candidate: &str, target: &str) -> bool {
    let c = candidate.trim();
    let t = target.trim();
    if c.is_empty() || t.is_empty() {
        return false;
    }
    if c.eq_ignore_ascii_case(t) {
        return true;
    }
    let c_bare = c.strip_prefix("theme:").unwrap_or(c);
    let t_bare = t.strip_prefix("theme:").unwrap_or(t);
    c_bare.eq_ignore_ascii_case(t_bare)
}

/// Collects every currently equipped cosmetic ID on a wallet (both main `equipped` & `exam_equipped`).
pub fn wallet_equipped_ids_all(wallet: &UserWalletDoc) -> Vec<&str> {
    let eq = &wallet.equipped;
    let ex = &wallet.exam_equipped;
    let mut out = Vec::with_capacity(24 + eq.stickers.len());
    for s in [
        eq.title.as_str(),
        eq.badge.as_str(),
        eq.ui_effect.as_str(),
        eq.sound_pack.as_str(),
        eq.background.as_str(),
        eq.task_effect.as_str(),
        eq.cursor_trail.as_str(),
        eq.click_effect.as_str(),
        eq.avatar.as_str(),
        eq.avatar_frame.as_str(),
        eq.theme.as_str(),
        eq.animated_theme.as_str(),
        eq.banner.as_str(),
        eq.chat_bubble.as_str(),
        eq.pet_id.as_str(),
        eq.bgm_pack.as_str(),
        eq.voice_pack.as_str(),
        ex.exam_theme.as_str(),
        ex.answer_effect.as_str(),
        ex.transition_effect.as_str(),
        ex.timer_skin.as_str(),
        ex.celebration_effect.as_str(),
    ] {
        let tr = s.trim();
        if !tr.is_empty() {
            out.push(tr);
        }
    }
    for st in &eq.stickers {
        let tr = st.trim();
        if !tr.is_empty() {
            out.push(tr);
        }
    }
    out
}

/// P0.1 Unified Canonical Ownership Check (`has_ownership`):
/// Returns `true` if:
/// (a) `wallet.inventory[canonical].quantity >= 1` (Single Source of Truth!), OR
/// (b) `wallet.owned_items` matches `item_id`, canonical alias, `skin_key`, `theme:`-prefixed/unprefixed (case-insensitive), OR
/// (c) item is free (`free == true`, or active Admin override has `price_mlc == 0 && price_mld == 0`, or free Exam Room item), OR
/// (d) item is already equipped in `wallet.equipped` or `wallet.exam_equipped` (backward compatibility!).
pub fn has_ownership(
    wallet: &UserWalletDoc,
    raw_id: &str,
    active_overrides: &[ShopItemOverrideDoc],
) -> bool {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return true;
    }

    let canon = canonicalize_inventory_id(trimmed);

    // (a) Single Source of Truth `wallet.inventory` check (canonical + raw lowercase)
    if !canon.is_empty()
        && wallet
            .inventory
            .get(&canon)
            .map(|e| e.quantity >= 1)
            .unwrap_or(false)
    {
        return true;
    }
    if wallet
        .inventory
        .iter()
        .any(|(k, e)| e.quantity >= 1 && (id_matches_normalized(k, trimmed) || id_matches_normalized(&e.item_id, trimmed)))
    {
        return true;
    }

    // Check active live override first for dynamic free pricing
    if let Some(ov) = active_overrides.iter().find(|ov| {
        ov.is_active
            && !ov.is_deleted
            && (id_matches_normalized(&ov.id, trimmed)
                || (!canon.is_empty() && id_matches_normalized(&ov.id, &canon)))
    }) {
        if ov.price_mlc <= 0 && ov.price_mld <= 0 {
            return true;
        }
    }

    // (c) Static catalog free or Exam Room free / owned (unified with bounty::is_exam_shop_item_owned_wallet!)
    if is_free_item(trimmed) {
        return true;
    }
    if let Some(ex) = crate::bounty::lookup_exam_shop_item(trimmed)
        .or_else(|| crate::bounty::lookup_exam_shop_item(&canon))
    {
        if crate::bounty::is_exam_shop_item_owned_wallet(wallet, ex, active_overrides) {
            return true;
        }
    }

    // (b) Owned items check (case-insensitive, theme:-prefixed/unprefixed, canonical lookup)
    if wallet
        .owned_items
        .iter()
        .any(|o| id_matches_normalized(o, trimmed) || (!canon.is_empty() && canonicalize_inventory_id(o) == canon))
    {
        return true;
    }
    if let Some(it) = lookup_item(trimmed).or_else(|| lookup_item(&canon)) {
        if it.free && price_mld_for_item(it.id) == 0 {
            return true;
        }
        let keys = canonical_ownership_keys(it);
        if keys.iter().any(|k| {
            let ck = canonicalize_inventory_id(k);
            wallet.inventory.get(&ck).map(|e| e.quantity >= 1).unwrap_or(false)
                || wallet.owned_items.iter().any(|o| id_matches_normalized(o, k))
        }) {
            return true;
        }
        // (d) Already equipped backward compatibility (against canonical IDs)
        let equipped_all = wallet_equipped_ids_all(wallet);
        if keys
            .iter()
            .any(|k| equipped_all.iter().any(|eq| id_matches_normalized(eq, k)))
        {
            return true;
        }
    }

    // (d) Already equipped direct check (covers custom / exam items / teacher badges)
    let equipped_all = wallet_equipped_ids_all(wallet);
    equipped_all
        .iter()
        .any(|eq| id_matches_normalized(eq, trimmed) || (!canon.is_empty() && canonicalize_inventory_id(eq) == canon))
}

/// Returns whether `wallet.owned_items` explicitly contains any canonical key for `raw_id`.
pub fn wallet_explicitly_lists_item(owned_items: &[String], raw_id: &str) -> bool {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return true;
    }
    if owned_items.iter().any(|o| id_matches_normalized(o, trimmed)) {
        return true;
    }
    if let Some(it) = lookup_item(trimmed) {
        let keys = canonical_ownership_keys(it);
        return keys
            .iter()
            .any(|k| owned_items.iter().any(|o| id_matches_normalized(o, k)));
    }
    false
}

/// Returns canonical keys to `$addToSet` into `wallet.owned_items` for any item ID.
pub fn canonical_keys_for_raw_id(raw_id: &str) -> Vec<String> {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    if let Some(it) = lookup_item(trimmed) {
        return canonical_ownership_keys(it);
    }
    if let Some(ex) = crate::bounty::lookup_exam_shop_item(trimmed) {
        return vec![ex.id.clone()];
    }
    vec![trimmed.to_string()]
}

/// Authoritative ownership check used by `PUT /api/economy/equip`, presets, and `sync-outbox`.
/// Empty strings (clearing a slot) and free starter items are always permitted.
/// Paid or unknown items MUST exist in `wallet.owned_items`.
pub fn is_item_owned(owned_items: &[String], raw_id: &str) -> bool {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() || is_free_item(trimmed) {
        return true;
    }
    wallet_explicitly_lists_item(owned_items, trimmed)
}

/// Returns all free starter item IDs (themes + cosmetics) for new wallet initialization.
pub fn starter_free_item_ids() -> Vec<String> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for it in all_items() {
        if it.free && seen.insert(it.id) {
            out.push(it.id.to_string());
        }
    }
    out
}

#[derive(Debug, Clone, Default)]
pub struct CatalogFilterOptions<'a> {
    pub tab: Option<&'a str>,
    pub shop_section: Option<&'a str>,
    pub mega_group: Option<&'a str>,
    pub category: Option<&'a str>,
    pub rarity: Option<&'a str>,
    pub style: Option<&'a str>,
    pub status: Option<&'a str>,
    pub currency: Option<&'a str>,
    pub query: Option<&'a str>,
    pub sort: Option<&'a str>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
    pub owned_items: Option<&'a [String]>,
    pub equipped_ids: Option<&'a HashSet<String>>,
    pub limited_stocks: Option<&'a HashMap<String, ShopLimitedStockDoc>>,
}

/// Owned, live-override-aware view of a catalog entry (merges static catalog + Admin live overrides + live limited stock).
#[derive(Debug, Clone, Serialize)]
pub struct MergedCatalogItem {
    pub id: String,
    pub name: String,
    pub category: String,
    pub canonical_category: String,
    pub rarity: String,
    pub rarity_code: String,
    pub price: i64,
    pub price_mlc: i64,
    pub price_mld: i64,
    pub direct_price_mld: i64,
    pub acquisition_source: String,
    pub free: bool,
    pub mega_group: String,
    pub shop_section: String,
    pub engine: String,
    pub vfx_preset: String,
    pub styles: Vec<String>,
    pub description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub glb_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub equip_slot: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stock_total: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stock_remaining: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sale_ends_at: Option<String>,
    pub is_consumable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub monthly_limit: Option<u32>,
    #[serde(default)]
    pub is_custom: bool,
    #[serde(default)]
    pub preview_colors: Vec<String>,
}

/// Builds the full merged list of active catalog items after applying live Admin `ShopItemOverrideDoc`s.
#[allow(dead_code)]
pub fn build_merged_catalog_items(overrides: &[ShopItemOverrideDoc]) -> Vec<MergedCatalogItem> {
    build_merged_catalog_items_with_stock(overrides, None)
}

pub fn build_merged_catalog_items_with_stock(
    overrides: &[ShopItemOverrideDoc],
    limited_stocks: Option<&HashMap<String, ShopLimitedStockDoc>>,
) -> Vec<MergedCatalogItem> {
    let override_map: HashMap<&str, &ShopItemOverrideDoc> = overrides
        .iter()
        .map(|ov| (ov.id.as_str(), ov))
        .collect();

    let static_items = all_items();
    let mut out = Vec::with_capacity(static_items.len() + overrides.len());
    let mut seen_ids: HashSet<String> = HashSet::with_capacity(static_items.len() + overrides.len());

    for it in static_items {
        seen_ids.insert(it.id.to_string());
        let base_mld = price_mld_for_item(it.id);
        let base_section = shop_section_for_item(it);
        let consumable = is_consumable_item(it.id);
        let monthly_limit = monthly_limit_for_item(it.id);
        let v6_meta = catalog_v6_data::lookup_v6_meta(it.id);
        let equip_slot = v6_meta.and_then(|m| m.equip_slot).map(str::to_string);
        let live_stock = limited_stocks.and_then(|map| map.get(it.id));
        let acq_src = acquisition_source_for_item(it.id).to_string();
        let stock_total = live_stock
            .map(|s| s.stock_total)
            .or_else(|| v6_meta.and_then(|m| m.stock_total));
        let stock_remaining = live_stock
            .map(|s| s.stock_remaining)
            .or(stock_total);
        let sale_ends_at = live_stock
            .map(|s| s.sale_ends_at.clone())
            .filter(|s| !s.is_empty());

        if let Some(ov) = override_map.get(it.id) {
            if !ov.is_active || ov.is_deleted {
                continue;
            }
            let p_mlc = ov.price_mlc.max(0);
            let p_mld = ov.price_mld.max(0);
            let cat = if ov.category.trim().is_empty() {
                it.category.to_string()
            } else {
                ov.category.clone()
            };
            let rar = if ov.rarity.trim().is_empty() {
                it.rarity.to_string()
            } else {
                ov.rarity.clone()
            };
            let sec = if ov.shop_section.trim().is_empty() {
                base_section.to_string()
            } else {
                normalize_shop_section(&ov.shop_section).to_string()
            };
            let vfx_preset = catalog_v6_data::resolve_vfx_preset(it.id, &cat, &rar, it.styles);
            out.push(MergedCatalogItem {
                id: it.id.to_string(),
                name: if ov.name.trim().is_empty() {
                    it.name.to_string()
                } else {
                    ov.name.clone()
                },
                canonical_category: canonical_category(&cat).to_string(),
                category: cat,
                rarity_code: rarity_code(&rar).to_string(),
                rarity: rar,
                price: p_mlc,
                price_mlc: p_mlc,
                price_mld: p_mld,
                direct_price_mld: direct_mld_price_for_item(it.id, p_mlc, p_mld),
                acquisition_source: acq_src.clone(),
                free: p_mlc == 0 && p_mld == 0,
                mega_group: it.mega_group.to_string(),
                shop_section: sec,
                engine: it.engine.to_string(),
                vfx_preset,
                styles: it.styles.iter().map(|s| (*s).to_string()).collect(),
                description: if ov.description.trim().is_empty() {
                    it.description.to_string()
                } else {
                    ov.description.clone()
                },
                glb_path: it.glb_path.map(str::to_string),
                equip_slot,
                stock_total,
                stock_remaining,
                sale_ends_at,
                is_consumable: consumable,
                monthly_limit,
                is_custom: false,
                preview_colors: ov.preview_colors.clone(),
            });
        } else {
            let vfx_preset =
                catalog_v6_data::resolve_vfx_preset(it.id, it.category, it.rarity, it.styles);
            out.push(MergedCatalogItem {
                id: it.id.to_string(),
                name: it.name.to_string(),
                canonical_category: canonical_category(it.category).to_string(),
                category: it.category.to_string(),
                rarity_code: rarity_code(it.rarity).to_string(),
                rarity: it.rarity.to_string(),
                price: it.price,
                price_mlc: it.price,
                price_mld: base_mld,
                direct_price_mld: direct_mld_price_for_item(it.id, it.price, base_mld),
                acquisition_source: acq_src.clone(),
                free: it.free && base_mld == 0,
                mega_group: it.mega_group.to_string(),
                shop_section: base_section.to_string(),
                engine: it.engine.to_string(),
                vfx_preset,
                styles: it.styles.iter().map(|s| (*s).to_string()).collect(),
                description: it.description.to_string(),
                glb_path: it.glb_path.map(str::to_string),
                equip_slot,
                stock_total,
                stock_remaining,
                sale_ends_at,
                is_consumable: consumable,
                monthly_limit,
                is_custom: false,
                preview_colors: Vec::new(),
            });
        }
    }

    // Append active custom Admin-created items that are not in the static catalog
    for ov in overrides {
        if !ov.is_active || ov.is_deleted || seen_ids.contains(&ov.id) {
            continue;
        }
        let p_mlc = ov.price_mlc.max(0);
        let p_mld = ov.price_mld.max(0);
        let cat = if ov.category.trim().is_empty() {
            "titles".to_string()
        } else {
            ov.category.trim().to_ascii_lowercase()
        };
        let rar = if ov.rarity.trim().is_empty() {
            "rare".to_string()
        } else {
            ov.rarity.clone()
        };
        let sec = normalize_shop_section(&ov.shop_section).to_string();
        let vfx_preset = catalog_v6_data::resolve_vfx_preset(&ov.id, &cat, &rar, &["crystal"]);
        out.push(MergedCatalogItem {
            id: ov.id.clone(),
            name: ov.name.clone(),
            canonical_category: canonical_category(&cat).to_string(),
            category: cat.clone(),
            rarity_code: rarity_code(&rar).to_string(),
            rarity: rar.clone(),
            price: p_mlc,
            price_mlc: p_mlc,
            price_mld: p_mld,
            direct_price_mld: direct_mld_price_for_item(&ov.id, p_mlc, p_mld),
            acquisition_source: "shop".to_string(),
            free: p_mlc == 0 && p_mld == 0,
            mega_group: mega_group_for_category(&cat).to_string(),
            shop_section: sec,
            engine: default_engine_for_item(&cat, &rar).to_string(),
            vfx_preset,
            styles: vec!["crystal".to_string()],
            description: ov.description.clone(),
            glb_path: None,
            equip_slot: None,
            stock_total: None,
            stock_remaining: None,
            sale_ends_at: None,
            is_consumable: false,
            monthly_limit: None,
            is_custom: true,
            preview_colors: ov.preview_colors.clone(),
        });
    }

    out
}

/// Maps a Shop `mega_group` to its unified MetaLearn Shop v4 top-level tab (`profile` vs `space_audio`).
pub fn tab_for_mega_group(mega_group: &str) -> &'static str {
    match mega_group {
        "profile_identity" | "social_chat" => "profile",
        "spaces_bg" | "effects_fx" | "audio_focus" => "space_audio",
        _ => "space_audio",
    }
}

#[allow(dead_code)]
pub fn item_matches_tab(it: &CatalogItem, tab: &str, owned_items: Option<&[String]>) -> bool {
    match tab {
        "profile" => tab_for_mega_group(it.mega_group) == "profile",
        "space_audio" => tab_for_mega_group(it.mega_group) == "space_audio",
        "inventory" => owned_items
            .map(|own| is_item_owned(own, it.id))
            .unwrap_or(it.free),
        "exam_room" => false,
        _ => true,
    }
}

/// Computes unified tab counts `{ exam_room, profile, space_audio, inventory }` across all 1,080 Shop items + 21 Exam Room items.
pub fn compute_shop_tab_counts(
    owned_items: Option<&[String]>,
    exam_items: &[crate::models_v3::ExamShopItemDoc],
) -> serde_json::Value {
    let items = all_items();
    let mut profile = 0usize;
    let mut space_audio = 0usize;
    let mut inventory = 0usize;

    for it in items {
        if tab_for_mega_group(it.mega_group) == "profile" {
            profile += 1;
        } else {
            space_audio += 1;
        }
        let owned = owned_items
            .map(|own| is_item_owned(own, it.id))
            .unwrap_or(it.free);
        if owned {
            inventory += 1;
        }
    }

    for ex in exam_items {
        let owned = ex.price_mlc == 0
            || owned_items
                .map(|own| own.iter().any(|o| o == &ex.id))
                .unwrap_or(false);
        if owned {
            inventory += 1;
        }
    }

    json!({
        "exam_room": exam_items.len(),
        "profile": profile,
        "space_audio": space_audio,
        "inventory": inventory,
    })
}

fn rarity_rank(rarity: &str) -> u8 {
    match rarity.trim().to_ascii_lowercase().as_str() {
        "common" | "c" => 1,
        "rare" | "r" => 2,
        "epic" | "sr" => 3,
        "legendary" | "s" => 4,
        "mythic" | "unique" | "ss" => 5,
        "supreme" | "sss" => 6,
        "limited" | "limited_event" => 7,
        _ => 0,
    }
}

pub fn rarity_matches(item_rarity: &str, requested: &str) -> bool {
    let req = requested.trim().to_ascii_lowercase();
    let item = item_rarity.trim().to_ascii_lowercase();
    match req.as_str() {
        "c" | "common" => item == "common",
        "r" | "rare" => item == "rare",
        "sr" | "epic" => item == "epic",
        "s" | "legendary" => item == "legendary",
        "ss" | "mythic" | "unique" => item == "mythic" || item == "unique",
        "sss" | "supreme" => item == "supreme",
        "limited" | "limited_event" | "huu_han" => item == "limited",
        _ => item == req,
    }
}

/// Builds the JSON payload for `GET /api/economy/catalog` (backward-compatible unpaginated default).
#[allow(dead_code)]
pub fn build_catalog_payload(category_filter: Option<&str>) -> serde_json::Value {
    build_catalog_payload_filtered(&CatalogFilterOptions {
        category: category_filter,
        ..Default::default()
    })
}

/// Builds the JSON payload for `GET /api/economy/catalog` with mega group, shop_section, category, rarity,
/// style, ownership status, VN diacritic-insensitive search, sorting, facets, and pagination.
/// Preserves legacy unpaginated behavior when `page` and `limit` are both omitted.
pub fn build_catalog_payload_filtered(opts: &CatalogFilterOptions<'_>) -> serde_json::Value {
    build_catalog_payload_with_overrides(opts, &[])
}

pub fn build_catalog_payload_with_overrides(
    opts: &CatalogFilterOptions<'_>,
    overrides: &[ShopItemOverrideDoc],
) -> serde_json::Value {
    let items = build_merged_catalog_items_with_stock(overrides, opts.limited_stocks);
    let tab_norm = opts
        .tab
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let section_norm = opts
        .shop_section
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let mega_norm = opts
        .mega_group
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let filter_norm = opts
        .category
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let rarity_norm = opts
        .rarity
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let style_norm = opts
        .style
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let status_norm = opts
        .status
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let currency_norm = opts
        .currency
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let query_norm = opts
        .query
        .map(normalize_vn)
        .filter(|s| !s.is_empty());

    let is_owned_merged = |it: &MergedCatalogItem, owned: Option<&[String]>| -> bool {
        if it.free {
            return true;
        }
        owned
            .map(|own| is_item_owned(own, &it.id))
            .unwrap_or(false)
    };
    let is_eq_merged = |it: &MergedCatalogItem, eq: Option<&HashSet<String>>| -> bool {
        eq.map(|set| {
            set.iter().any(|s| id_matches_normalized(s, &it.id))
        })
        .unwrap_or(false)
    };

    let mut filtered: Vec<(usize, &MergedCatalogItem)> = items
        .iter()
        .enumerate()
        .filter(|(_, it)| match tab_norm.as_deref() {
            None => true,
            Some("profile") => tab_for_mega_group(&it.mega_group) == "profile",
            Some("space_audio") => tab_for_mega_group(&it.mega_group) == "space_audio",
            Some("mld_vault") => it.shop_section == "mld_vault",
            Some("limited") | Some("limited_event") => {
                it.category == "limited" || it.rarity == "limited"
            }
            Some("inventory") => is_owned_merged(it, opts.owned_items),
            Some("exam_room") => false,
            Some(other) => category_str_matches(&it.category, other),
        })
        .filter(|(_, it)| match section_norm.as_deref() {
            None => true,
            Some(sec) => it.shop_section.eq_ignore_ascii_case(normalize_shop_section(sec)),
        })
        .filter(|(_, it)| match mega_norm.as_deref() {
            None => true,
            Some(mg) => it.mega_group.eq_ignore_ascii_case(mg),
        })
        .filter(|(_, it)| match filter_norm.as_deref() {
            None => true,
            Some(cat) => category_str_matches(&it.category, cat),
        })
        .filter(|(_, it)| match rarity_norm.as_deref() {
            None => true,
            Some(r) => rarity_matches(&it.rarity, r),
        })
        .filter(|(_, it)| match style_norm.as_deref() {
            None => true,
            Some(st) => it.styles.iter().any(|s| s.eq_ignore_ascii_case(st)),
        })
        .filter(|(_, it)| match status_norm.as_deref() {
            None => true,
            Some("owned") => is_owned_merged(it, opts.owned_items),
            Some("unowned") => !is_owned_merged(it, opts.owned_items),
            Some("equipped") => is_eq_merged(it, opts.equipped_ids),
            _ => true,
        })
        .filter(|(_, it)| match currency_norm.as_deref() {
            None => true,
            Some("free") => it.free || (it.price_mlc == 0 && it.price_mld == 0),
            Some("mld") => it.price_mld > 0,
            Some("mlc") => it.price_mlc > 0 && it.price_mld == 0,
            _ => true,
        })
        .filter(|(_, it)| match query_norm.as_deref() {
            None => true,
            Some(q) => {
                let name_norm = normalize_vn(&it.name);
                let desc_norm = if it.description.is_empty() {
                    String::new()
                } else {
                    normalize_vn(&it.description)
                };
                let id_norm = it.id.to_ascii_lowercase();
                name_norm.contains(q)
                    || id_norm.contains(q)
                    || desc_norm.contains(q)
                    || it.category.contains(q)
                    || it.canonical_category.contains(q)
                    || it.shop_section.contains(q)
                    || it.rarity.contains(q)
                    || it.rarity_code.to_ascii_lowercase().contains(q)
                    || it.vfx_preset.to_ascii_lowercase().contains(q)
                    || it.styles.iter().any(|s| s.contains(q))
            }
        })
        .collect();

    if let Some(sort_mode) = opts.sort.map(|s| s.trim().to_ascii_lowercase()) {
        match sort_mode.as_str() {
            "price_asc" => filtered.sort_by(|(_, a), (_, b)| {
                a.price_mlc
                    .cmp(&b.price_mlc)
                    .then_with(|| a.price_mld.cmp(&b.price_mld))
                    .then_with(|| a.id.cmp(&b.id))
            }),
            "price_desc" => filtered.sort_by(|(_, a), (_, b)| {
                b.price_mlc
                    .cmp(&a.price_mlc)
                    .then_with(|| b.price_mld.cmp(&a.price_mld))
                    .then_with(|| a.id.cmp(&b.id))
            }),
            "rarity_desc" | "popular" => filtered.sort_by(|(_, a), (_, b)| {
                rarity_rank(&b.rarity)
                    .cmp(&rarity_rank(&a.rarity))
                    .then_with(|| b.price_mld.cmp(&a.price_mld))
                    .then_with(|| b.price_mlc.cmp(&a.price_mlc))
            }),
            "rarity_asc" => filtered.sort_by(|(_, a), (_, b)| {
                rarity_rank(&a.rarity)
                    .cmp(&rarity_rank(&b.rarity))
                    .then_with(|| a.price_mlc.cmp(&b.price_mlc))
            }),
            "newest" => filtered.sort_by(|(ia, _), (ib, _)| ib.cmp(ia)),
            "name_asc" | "name" => filtered.sort_by(|(_, a), (_, b)| a.name.cmp(&b.name)),
            _ => {}
        }
    }

    let total = filtered.len() as u64;
    let is_paginated = opts.page.is_some() || opts.limit.is_some();
    let (page, limit, total_pages, page_items): (u64, u64, u64, Vec<&MergedCatalogItem>) =
        if is_paginated {
            let p = opts.page.unwrap_or(1).max(1);
            let l = opts.limit.unwrap_or(24).clamp(1, 100);
            let tp = compute_total_pages(total, l);
            let start = ((p - 1).saturating_mul(l)) as usize;
            let slice = if start < filtered.len() {
                filtered[start..(start + l as usize).min(filtered.len())]
                    .iter()
                    .map(|(_, it)| *it)
                    .collect()
            } else {
                Vec::new()
            };
            (p, l, tp, slice)
        } else {
            let eff_limit = total.max(1);
            let tp = if total == 0 { 0 } else { 1 };
            (
                1,
                eff_limit,
                tp,
                filtered.into_iter().map(|(_, it)| it).collect(),
            )
        };
    let has_more = page < total_pages;

    let free_items: Vec<&str> = items
        .iter()
        .filter(|it| it.free)
        .map(|it| it.id.as_str())
        .collect();

    let mut category_counts: HashMap<String, usize> = HashMap::new();
    let mut mega_counts: HashMap<String, usize> = HashMap::new();
    let mut section_counts: HashMap<String, usize> = HashMap::new();
    let mut rarity_counts: HashMap<String, usize> = HashMap::new();
    for it in &items {
        *category_counts.entry(it.category.clone()).or_insert(0) += 1;
        *mega_counts.entry(it.mega_group.clone()).or_insert(0) += 1;
        *section_counts.entry(it.shop_section.clone()).or_insert(0) += 1;
        *rarity_counts.entry(it.rarity.clone()).or_insert(0) += 1;
    }

    json!({
        "version": CATALOG_VERSION,
        "total_items": items.len(),
        "legacy_items": LEGACY_CATALOG_ITEMS.len(),
        "combos_count": catalog_v6_data::COMBO_PACKS.len(),
        "filtered_count": total,
        "total": total,
        "page": page,
        "limit": limit,
        "totalPages": total_pages,
        "total_pages": total_pages,
        "hasMore": has_more,
        "has_more": has_more,
        "categories": category_counts,
        "category_counts": category_counts,
        "mega_counts": mega_counts,
        "section_counts": section_counts,
        "rarity_counts": rarity_counts,
        "free_items": free_items,
        "items": page_items,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_has_unique_ids_and_preserves_all_602_legacy_items() {
        let all = all_items();
        let mut ids = HashSet::new();
        for it in all {
            assert!(ids.insert(it.id), "duplicate catalog id: {}", it.id);
            assert!(it.price >= 0, "negative price for {}", it.id);
            let mld_price = price_mld_for_item(it.id);
            assert_eq!(it.free, it.price == 0 && mld_price == 0);
            assert!(!it.mega_group.is_empty(), "missing mega_group: {}", it.id);
            assert!(!it.engine.is_empty(), "missing engine: {}", it.id);
        }
        assert_eq!(LEGACY_CATALOG_ITEMS.len(), 602);
        assert!(all.len() >= 1050, "expected >=1050 items, got {}", all.len());
        // Verify all 602 legacy IDs remain resolvable via lookup_item
        for leg in LEGACY_CATALOG_ITEMS {
            assert!(lookup_item(leg.id).is_some(), "missing legacy item: {}", leg.id);
        }
        assert!(is_free_item("light"));
        assert!(is_free_item("theme:light"));
        assert!(is_free_item("title_hoc_gia_tre"));
        assert!(is_free_item("pet_cu_tri_thuc"));
        assert!(is_free_item("anim_theme_sao_dem_tinh_lang"));
        assert!(!is_free_item("cyberpunk"));
        assert!(!is_free_item("theme:cyberpunk"));
        assert!(!is_free_item("title_vi_than_tri_thuc"));
        assert!(!is_free_item("pet_linh_thu_thien_ha"));
        assert_eq!(lookup_item("cyberpunk").unwrap().price, 450);
        assert_eq!(lookup_item("theme:cyberpunk").unwrap().price, 450);
        assert_eq!(lookup_item("title_vi_than_tri_thuc").unwrap().price, 2500);
        assert_eq!(lookup_item("pet_linh_thu_thien_ha").unwrap().price, 21500);
        assert_eq!(price_mld_for_item("pet_linh_thu_thien_ha"), 98);
        assert_eq!(
            lookup_item("anim_theme_luong_tu_da_chieu").unwrap().price,
            2400
        );
    }

    #[test]
    fn ownership_check_blocks_unowned_and_accepts_owned_or_free() {
        let owned = vec![
            "theme:cyberpunk".to_string(),
            "title_hiep_si_neon".to_string(),
            "pet_cao_bac_cuc".to_string(),
        ];
        assert!(is_item_owned(&owned, ""));
        assert!(is_item_owned(&owned, "light"));
        assert!(is_item_owned(&owned, "cyberpunk"));
        assert!(is_item_owned(&owned, "theme:cyberpunk"));
        assert!(is_item_owned(&owned, "title_hiep_si_neon"));
        assert!(is_item_owned(&owned, "pet_cao_bac_cuc"));
        assert!(is_item_owned(&owned, "pet_cu_tri_thuc"));

        assert!(!is_item_owned(&owned, "eclipse"));
        assert!(!is_item_owned(&owned, "theme:eclipse"));
        assert!(!is_item_owned(&owned, "title_vi_than_tri_thuc"));
        assert!(!is_item_owned(&owned, "pet_linh_thu_thien_ha"));
        assert!(!is_item_owned(&owned, "unknown_hacked_theme"));
    }

    #[test]
    fn catalog_pagination_facets_style_status_and_legacy_compat() {
        let total_expected = all_items().len() as u64;
        // Legacy unpaginated returns all items
        let legacy = build_catalog_payload(None);
        assert_eq!(legacy["items"].as_array().unwrap().len() as u64, total_expected);
        assert_eq!(legacy["total"], total_expected);
        assert_eq!(legacy["totalPages"], 1);
        assert!(legacy["mega_counts"]["profile_identity"].as_u64().unwrap() > 100);
        assert!(legacy["category_counts"]["pets"].as_u64().unwrap() >= 20);

        // Paginated returns exact slice + totalPages
        let paged = build_catalog_payload_filtered(&CatalogFilterOptions {
            page: Some(2),
            limit: Some(24),
            ..Default::default()
        });
        assert_eq!(paged["items"].as_array().unwrap().len(), 24);
        assert_eq!(paged["page"], 2);
        assert_eq!(paged["limit"], 24);
        assert_eq!(paged["total"], total_expected);
        let expected_pages = compute_total_pages(total_expected, 24);
        assert_eq!(paged["totalPages"], expected_pages);
        assert_eq!(paged["total_pages"], expected_pages);
        assert_eq!(paged["hasMore"], true);

        // mega_group + style + newest sort + rarity alias ("unique" -> "mythic")
        let unique_galaxy = build_catalog_payload_filtered(&CatalogFilterOptions {
            mega_group: Some("profile_identity"),
            style: Some("galaxy"),
            rarity: Some("unique"),
            sort: Some("newest"),
            page: Some(1),
            limit: Some(20),
            ..Default::default()
        });
        assert!(unique_galaxy["total"].as_u64().unwrap() >= 1);

        // Owned status filter respects wallet owned_items + free items
        let own = vec!["title_hiep_si_neon".to_string()];
        let eq: HashSet<String> = ["title_hiep_si_neon".to_string()].into_iter().collect();
        let equipped_only = build_catalog_payload_filtered(&CatalogFilterOptions {
            status: Some("equipped"),
            owned_items: Some(&own),
            equipped_ids: Some(&eq),
            page: Some(1),
            limit: Some(10),
            ..Default::default()
        });
        assert_eq!(equipped_only["total"], 1);
        assert_eq!(equipped_only["items"][0]["id"], "title_hiep_si_neon");

        // Diacritic-insensitive Vietnamese search + rarity filter
        let searched = build_catalog_payload_filtered(&CatalogFilterOptions {
            query: Some("hoc gia tre"),
            rarity: Some("common"),
            page: Some(1),
            limit: Some(10),
            ..Default::default()
        });
        assert!(searched["total"].as_u64().unwrap() >= 1);
        assert_eq!(searched["items"][0]["id"], "title_hoc_gia_tre");
    }

    #[test]
    fn v6_catalog_categories_have_at_least_50_items_plus_voices_limited_and_12_combos() {
        let payload = build_catalog_payload(None);
        let counts = payload["category_counts"].as_object().unwrap();

        let categories_requiring_50 = [
            "avatars",
            "avatar_frames",
            "banners",
            "titles",
            "badges",
            "chat_bubbles",
            "stickers",
            "pets",
            "backgrounds",
            "animated_themes",
            "themes",
            "ui_effects",
            "cursor_trails",
            "click_effects",
            "task_effects",
            "bgm_packs",
        ];
        for cat in categories_requiring_50 {
            let n = counts.get(cat).and_then(|v| v.as_u64()).unwrap_or(0);
            assert!(n >= 50, "Category '{cat}' must have >= 50 items, got {n}");
        }

        // 6 Neural voice packs + 8 Limited SSS items + 12 Theme Combo Packs
        assert_eq!(counts.get("voice_packs").and_then(|v| v.as_u64()).unwrap_or(0), 6);
        assert_eq!(counts.get("limited").and_then(|v| v.as_u64()).unwrap_or(0), 8);
        assert_eq!(catalog_v6_data::COMBO_PACKS.len(), 12);

        // Every single item referenced inside all 12 Combo Packs must resolve in authoritative catalog
        for combo in catalog_v6_data::COMBO_PACKS {
            for item_id in combo.slots.all_item_ids() {
                assert!(
                    lookup_item(item_id).is_some(),
                    "Combo '{}' references unknown item '{}'",
                    combo.id,
                    item_id
                );
            }
        }

        // Extended rarity short codes (C/R/SR/S/SS/SSS/LIMITED) & category aliases work cleanly
        assert!(rarity_matches("supreme", "SSS"));
        assert!(rarity_matches("limited", "LIMITED"));
        assert!(rarity_matches("mythic", "SS"));
        assert!(rarity_matches("legendary", "S"));
        assert!(rarity_matches("epic", "SR"));
        assert!(rarity_matches("rare", "R"));
        assert!(rarity_matches("common", "C"));

        let sss_only = build_catalog_payload_filtered(&CatalogFilterOptions {
            rarity: Some("SSS"),
            page: Some(1),
            limit: Some(24),
            ..Default::default()
        });
        assert!(sss_only["total"].as_u64().unwrap() >= 30);

        let voices_via_alias = build_catalog_payload_filtered(&CatalogFilterOptions {
            category: Some("voice_pack"),
            page: Some(1),
            limit: Some(24),
            ..Default::default()
        });
        assert_eq!(voices_via_alias["total"], 6);

        let covers_via_alias = build_catalog_payload_filtered(&CatalogFilterOptions {
            category: Some("cover"),
            page: Some(1),
            limit: Some(24),
            ..Default::default()
        });
        assert!(covers_via_alias["total"].as_u64().unwrap() >= 50);

        // Zero category leakage between `animated_themes` and static `themes`!
        let anim_only = build_catalog_payload_filtered(&CatalogFilterOptions {
            category: Some("animated_themes"),
            page: Some(1),
            limit: Some(24),
            ..Default::default()
        });
        assert!(anim_only["total"].as_u64().unwrap() >= 50);
        for it in anim_only["items"].as_array().unwrap() {
            assert_eq!(
                it["category"], "animated_themes",
                "animated_themes filter leaked non-animated item: {}",
                it["id"]
            );
        }
        let static_themes_only = build_catalog_payload_filtered(&CatalogFilterOptions {
            category: Some("themes"),
            page: Some(1),
            limit: Some(24),
            ..Default::default()
        });
        assert!(static_themes_only["total"].as_u64().unwrap() >= 50);
        for it in static_themes_only["items"].as_array().unwrap() {
            assert_eq!(
                it["category"], "themes",
                "themes filter leaked non-theme item: {}",
                it["id"]
            );
        }

        let free_only = build_catalog_payload_filtered(&CatalogFilterOptions {
            currency: Some("free"),
            page: Some(1),
            limit: Some(24),
            ..Default::default()
        });
        assert!(free_only["total"].as_u64().unwrap() >= 10);
        for it in free_only["items"].as_array().unwrap() {
            assert_eq!(it["price_mlc"], 0);
            assert_eq!(it["price_mld"], 0);
        }

        // Zero forbidden technical jargon in v6 names/descriptions
        for v6 in catalog_v6_data::all_v6_metas() {
            for bad in ["Canvas 2D", "MongoDB", "WASM", "JWT", "ObjectId"] {
                assert!(!v6.item.name.contains(bad), "Forbidden term in {}", v6.item.id);
                assert!(
                    !v6.item.description.contains(bad),
                    "Forbidden term in desc of {}",
                    v6.item.id
                );
            }
        }
    }

    #[test]
    fn v6_has_ownership_handles_aliases_free_overrides_and_already_equipped() {
        let mut wallet = UserWalletDoc {
            id: "w-own".into(),
            user_id: "u-own".into(),
            balance: 0,
            total_earned: 0,
            mld_balance: 0,
            mld_total_earned: 0,
            exp: 0,
            daily_streak: 0,
            last_checkin_date: None,
            owned_items: vec!["theme:CYBERPUNK".into(), "title_hiep_si_neon".into()],
            inventory: HashMap::new(),
            gacha_pity: HashMap::new(),
            claimed_compendium_milestones: Vec::new(),
            study_pass_premium_months: Vec::new(),
            equipped: crate::models_v3::EquippedLoadout {
                avatar_frame: "v6_frame_ngan_ha_vo_cuc".into(), // already equipped, missing from owned_items!
                ..Default::default()
            },
            exam_equipped: crate::models_v3::ExamEquippedLoadout {
                exam_theme: "exam_theme_galaxy".into(),
                ..Default::default()
            },
            presets: vec![],
            max_preset_slots: 3,
            pet_breakthrough_ranks: HashMap::new(),
            onboarding_completed_v1: true,
            read_handbook_chapters: vec![],
            claimed_milestones: vec![],
            daily_caps_date: String::new(),
            daily_caps_used: HashMap::new(),
            daily_mlc_earned: 0,
            daily_target_counts: HashMap::new(),
            cosmetic_tiers: HashMap::new(),
            streak_shields_month_key: String::new(),
            streak_shields_bought_this_month: 0,
            arena_tickets: 0,
            mystery_pity: HashMap::new(),
            streak_freezes: 0,
            double_mlc_until_ms: None,
            ai_pro_credits: 0,
            extra_playlist_slots: 0,
            daily_gift_sent_date: String::new(),
            daily_gift_sent_mlc: 0,
            pet_state: None,
            audio_prefs: None,
            bio: String::new(),
            profile_privacy: "public".into(),
            showcased_badges: vec![],
            elo_rating: 1000,
            duel_wins: 0,
            duel_losses: 0,
            duel_reward_date: String::new(),
            duel_reward_wins_today: 0,
            focus_reward_date: String::new(),
            focus_reward_count_today: 0,
            schema_version: 5,
            version: 1,
            updated_at_ms: 0,
            created_at: String::new(),
            updated_at: String::new(),
        };

        // Case-insensitive & theme:-prefix normalized ownership
        assert!(has_ownership(&wallet, "cyberpunk", &[]));
        assert!(has_ownership(&wallet, "THEME:cyberpunk", &[]));
        assert!(has_ownership(&wallet, "TITLE_HIEP_SI_NEON", &[]));
        // Free item
        assert!(has_ownership(&wallet, "voice_vi_hoaimy", &[]));
        // Already equipped in wallet.equipped or wallet.exam_equipped (P0.2 backward compat!)
        assert!(has_ownership(&wallet, "v6_frame_ngan_ha_vo_cuc", &[]));
        assert!(has_ownership(&wallet, "exam_theme_galaxy", &[]));
        // Unowned paid item -> false
        assert!(!has_ownership(&wallet, "v6_pet_hac_long_chi_ton", &[]));

        // Active Admin override making paid item free -> true!
        let free_ov = ShopItemOverrideDoc {
            id: "v6_pet_hac_long_chi_ton".into(),
            name: "Hắc Long Free".into(),
            description: String::new(),
            category: "pets".into(),
            shop_section: "profile_prestige".into(),
            rarity: "supreme".into(),
            price_mlc: 0,
            price_mld: 0,
            is_active: true,
            is_custom: false,
            is_deleted: false,
            preview_colors: vec![],
            updated_by: "admin".into(),
            created_at: String::new(),
            updated_at: String::new(),
            updated_at_ms: 0,
        };
        assert!(has_ownership(&wallet, "v6_pet_hac_long_chi_ton", &[free_ov]));
        wallet.equipped.avatar_frame.clear();
        assert!(!has_ownership(&wallet, "v6_frame_ngan_ha_vo_cuc", &[]));
    }

    #[test]
    fn v8_curated_catalog_counts_unique_visual_styles_and_zero_duplicates() {
        let mut ids = HashSet::new();
        let mut frame_styles = HashSet::new();
        let mut title_styles = HashSet::new();
        let mut badge_styles = HashSet::new();
        let mut bubble_styles = HashSet::new();
        let mut banner_styles = HashSet::new();
        let mut bg_styles = HashSet::new();

        for spec in CURATED_V8_ITEMS {
            assert!(ids.insert(spec.item.id), "duplicate curated v8 id: {}", spec.item.id);
            assert!(lookup_item(spec.item.id).is_some(), "curated v8 item not indexed: {}", spec.item.id);
            assert!(!spec.visual_style_key.is_empty());
            match spec.item.category {
                "avatar_frames" => {
                    assert!(frame_styles.insert(spec.visual_style_key), "duplicate frame style: {}", spec.visual_style_key);
                }
                "titles" => {
                    assert!(title_styles.insert(spec.visual_style_key), "duplicate title style: {}", spec.visual_style_key);
                }
                "badges" => {
                    assert!(badge_styles.insert(spec.visual_style_key), "duplicate badge style: {}", spec.visual_style_key);
                }
                "chat_bubbles" => {
                    assert!(bubble_styles.insert(spec.visual_style_key), "duplicate chat frame style: {}", spec.visual_style_key);
                }
                "banners" => {
                    assert!(banner_styles.insert(spec.visual_style_key), "duplicate banner style: {}", spec.visual_style_key);
                }
                "backgrounds" => {
                    assert!(bg_styles.insert(spec.visual_style_key), "duplicate background style: {}", spec.visual_style_key);
                }
                other => panic!("unexpected curated category: {other}"),
            }
        }

        // v8/v9 signature dynamic backgrounds: 23 curated + 2 legacy (`bg_luoi_suong_mai`, `bg_cuc_quang_bac_au`) = 25
        assert_eq!(bg_styles.len(), 23);

        // Required curated v9 counts: 28 frames, 24 titles, 14 badges, 10 chat frames, 24 banners
        assert_eq!(frame_styles.len(), 28);
        assert_eq!(title_styles.len(), 24);
        assert_eq!(badge_styles.len(), 14);
        assert_eq!(bubble_styles.len(), 10);
        assert_eq!(banner_styles.len(), 24);

        // Expanded v9 catalog counts: 24 bespoke avatars, 16 dark sticker packs, 16 study pets
        let v9_avatars = CURATED_V9_EXPANDED_ITEMS.iter().filter(|s| s.item.category == "avatars").count();
        let v9_stickers = CURATED_V9_EXPANDED_ITEMS.iter().filter(|s| s.item.category == "stickers").count();
        let v9_pets = CURATED_V9_EXPANDED_ITEMS.iter().filter(|s| s.item.category == "pets").count();
        assert_eq!(v9_avatars, 24);
        assert_eq!(v9_stickers, 16);
        assert_eq!(v9_pets, 16);
        for spec in CURATED_V9_EXPANDED_ITEMS {
            assert!(lookup_item(spec.item.id).is_some(), "v9 item not indexed: {}", spec.item.id);
            assert!(!spec.item.description.trim().is_empty(), "empty desc for {}", spec.item.id);
        }

        // Every explicit legacy migration entry maps to a valid curated v8 item
        for &(legacy, target) in LEGACY_ITEM_MIGRATION_MAP {
            assert!(
                lookup_curated_v8_spec(target).is_some(),
                "migration target '{target}' for '{legacy}' is missing from CURATED_V8_ITEMS"
            );
            assert_eq!(resolve_legacy_v8_migration(legacy), Some(target));
        }

        // Curated v8 storefront filter keeps curated items and prunes legacy/p2/v6/v7 clones
        assert!(is_curated_v8_storefront_item(&CURATED_V8_ITEMS[0].item));
        assert!(!is_curated_v8_storefront_item(lookup_item("frame_vong_nang_luong_neon").unwrap()));
        // Curated v8 items do not re-migrate
        assert_eq!(resolve_legacy_v8_migration("v8_frame_nhat_thuc_vang_den"), None);
        // Arbitrary Phase-2 / v6 / v7 clones deterministically resolve into valid curated v8 IDs
        let p2_target = resolve_legacy_v8_migration("frame_p2_ngan_ha_01").expect("p2 frame migrates");
        assert!(lookup_curated_v8_spec(p2_target).is_some());
    }
}
