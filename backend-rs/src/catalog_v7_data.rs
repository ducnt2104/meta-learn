//! MetaLearn AI v7.0 Hyper-Upgrade Catalog Expansion, Curated Bundles, Gacha Banners & Mystery Chests.
//!
//! Adds **+50 distinct items per core group** (10 core groups = 500 distinct v7 items) tagged with
//! `acquisition_source`: `"shop" | "bundle" | "event" | "quest" | "achievement" | "pass" | "chest" | "gacha" | "limited" | "teacher"`
//! so the Shop stays lean while the Compendium, Gacha, Chests, Monthly Pass, Achievements & Events shine.
//! Zero legacy/v6 item IDs are modified or removed.

use crate::catalog_registry::CatalogItem;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::OnceLock;

#[derive(Debug, Clone, Copy)]
pub struct V7ItemMeta {
    pub item: CatalogItem,
    pub price_mld: i64,
    /// `"shop" | "bundle" | "event" | "quest" | "achievement" | "pass" | "chest" | "gacha" | "limited" | "teacher"`
    pub acquisition_source: &'static str,
    #[allow(dead_code)]
    pub vfx_preset: &'static str,
    pub stackable: bool,
    pub tradeable: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ShopBundleDef {
    pub id: &'static str,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub description: &'static str,
    pub kind: &'static str, // "exam_bundle" | "theme_bundle" | "complete_suite"
    pub rarity: &'static str,
    pub discount_percent: u8,
    pub bonus_mld_price: i64,
    pub accent_colors: [&'static str; 3],
    pub item_ids: Vec<&'static str>,
}

#[derive(Debug, Clone, Serialize)]
pub struct GachaDropRateRow {
    pub rarity: &'static str,
    pub label: &'static str,
    pub probability_pct: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct GachaBannerDef {
    pub id: &'static str,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub description: &'static str,
    pub cost_single_mlc: i64,
    pub cost_single_mld: i64,
    pub cost_ten_mlc: i64,
    pub cost_ten_mld: i64,
    pub pity_epic_threshold: u32,
    pub pity_mythic_threshold: u32,
    pub accent_gradient: &'static str,
    pub featured_item_ids: Vec<&'static str>,
    pub drop_rates: Vec<GachaDropRateRow>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChestDef {
    pub id: &'static str,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub description: &'static str,
    pub rarity: &'static str,
    pub price_mlc: i64,
    pub price_mld: i64,
    pub pity_threshold: u32,
    pub guaranteed_rarity: &'static str,
    pub guaranteed_label: &'static str,
    pub accent_colors: [&'static str; 3],
    pub guarantees: &'static str,
    pub tradeable_pool: bool,
    pub drop_rates: Vec<GachaDropRateRow>,
}

fn leak_str(s: String) -> &'static str {
    Box::leak(s.into_boxed_str())
}

struct GroupSpec {
    prefix: &'static str,
    category: &'static str,
    mega_group: &'static str,
    engine: &'static str,
    vi_noun: &'static str,
    base_mlc: i64,
    base_mld: i64,
    styles: &'static [&'static str],
}

const CORE_GROUPS: &[GroupSpec] = &[
    GroupSpec {
        prefix: "v7_avt",
        category: "avatars",
        mega_group: "profile_identity",
        engine: "svg",
        vi_noun: "Ảnh đại diện",
        base_mlc: 450,
        base_mld: 4,
        styles: &["crystal", "galaxy"],
    },
    GroupSpec {
        prefix: "v7_frm",
        category: "avatar_frames",
        mega_group: "profile_identity",
        engine: "vfx",
        vi_noun: "Khung đại diện",
        base_mlc: 520,
        base_mld: 5,
        styles: &["cyberpunk", "crystal"],
    },
    GroupSpec {
        prefix: "v7_ttl",
        category: "titles",
        mega_group: "profile_identity",
        engine: "svg",
        vi_noun: "Danh hiệu",
        base_mlc: 400,
        base_mld: 4,
        styles: &["classic", "fire"],
    },
    GroupSpec {
        prefix: "v7_bdg",
        category: "badges",
        mega_group: "profile_identity",
        engine: "svg",
        vi_noun: "Huy hiệu",
        base_mlc: 380,
        base_mld: 3,
        styles: &["classic", "crystal"],
    },
    GroupSpec {
        prefix: "v7_trl",
        category: "cursor_trails",
        mega_group: "effects_fx",
        engine: "vfx",
        vi_noun: "Vệt con trỏ",
        base_mlc: 480,
        base_mld: 4,
        styles: &["galaxy", "cyberpunk"],
    },
    GroupSpec {
        prefix: "v7_clk",
        category: "click_effects",
        mega_group: "effects_fx",
        engine: "vfx",
        vi_noun: "Hiệu ứng nhấn chuột",
        base_mlc: 440,
        base_mld: 4,
        styles: &["cyberpunk", "fire"],
    },
    GroupSpec {
        prefix: "v7_thm",
        category: "animated_themes",
        mega_group: "effects_fx",
        engine: "webgl2",
        vi_noun: "Giao diện động",
        base_mlc: 900,
        base_mld: 9,
        styles: &["galaxy", "crystal"],
    },
    GroupSpec {
        prefix: "v7_bnr",
        category: "banners",
        mega_group: "profile_identity",
        engine: "vfx",
        vi_noun: "Ảnh bìa hồ sơ",
        base_mlc: 560,
        base_mld: 5,
        styles: &["galaxy", "classic"],
    },
    GroupSpec {
        prefix: "v7_bbl",
        category: "chat_bubbles",
        mega_group: "profile_identity",
        engine: "vfx",
        vi_noun: "Khung tin nhắn",
        base_mlc: 420,
        base_mld: 4,
        styles: &["minimal", "cyberpunk"],
    },
    GroupSpec {
        prefix: "v7_aud",
        category: "bgm_packs",
        mega_group: "audio_focus",
        engine: "webaudio",
        vi_noun: "Bộ nhạc tập trung",
        base_mlc: 500,
        base_mld: 5,
        styles: &["minimal", "galaxy"],
    },
];

/// 50 curated Vietnamese poetic themes used to synthesize 50 distinct, non-repetitive items per core group.
const MOTIFS_50: &[(&str, &str, &str, &str, &str)] = &[
    // (slug, Vietnamese name, rarity, acquisition_source, vfx_preset)
    ("cuc_quang_bac", "Cực Quang Phương Bắc", "epic", "shop", "aurora_borealis"),
    ("tinh_van_lam", "Tinh Vân Lam Ngọc", "rare", "shop", "nebula_sapphire"),
    ("anh_trang_bac", "Ánh Trăng Bạc", "common", "shop", "silver_moonlight"),
    ("suong_mai_xanh", "Sương Mai Thanh Khiết", "common", "shop", "morning_dew"),
    ("hoang_hon_cam", "Hoàng Hôn Đỏ Rực", "rare", "shop", "crimson_sunset"),
    ("binh_minh_vang", "Bình Minh Ánh Vàng", "rare", "shop", "golden_dawn"),
    ("mua_sao_bang", "Mưa Sao Băng", "epic", "shop", "meteor_shower"),
    ("pha_le_tuyet", "Pha Lê Băng Tuyết", "rare", "shop", "frost_crystal"),
    ("ngoc_luc_bao", "Ngọc Lục Bảo Cổ", "epic", "shop", "ancient_emerald"),
    ("thach_anh_tim", "Thạch Anh Tím Huyền", "rare", "shop", "amethyst_pulse"),
    ("thien_ha_xoay", "Thiên Hà Xoắn Ốc", "legendary", "bundle", "spiral_galaxy"),
    ("phuong_hoang_lua", "Phượng Hoàng Hỏa Vũ", "legendary", "bundle", "phoenix_blaze"),
    ("bach_ho_suong", "Bạch Hổ Sương Mù", "epic", "bundle", "white_tiger_mist"),
    ("thanh_long_van", "Thanh Long Cưỡi Mây", "legendary", "bundle", "azure_dragon"),
    ("huyen_vu_thuy", "Huyền Vũ Đại Dương", "epic", "bundle", "abyss_turtle"),
    ("chu_tuoc_quang", "Chu Tước Rực Nắng", "epic", "bundle", "vermilion_flare"),
    ("nhat_thuc_toan_phan", "Nhật Thực Toàn Phần", "mythic", "gacha", "total_eclipse"),
    ("nguyet_thuc_huyet", "Nguyệt Thực Huyết Nguyệt", "legendary", "gacha", "blood_moon"),
    ("sao_choi_halley", "Sao Chổi Ngân Hà", "epic", "gacha", "halley_comet"),
    ("ho_den_luong_tu", "Hố Đen Lượng Tử", "mythic", "gacha", "quantum_singularity"),
    ("sieu_tan_tinh", "Siêu Tân Tinh Bùng Nổ", "mythic", "gacha", "supernova_burst"),
    ("anh_sang_da_chieu", "Ánh Sáng Đa Chiều", "legendary", "gacha", "prismatic_rift"),
    ("khe_nut_thoi_gian", "Khe Nứt Thời Gian", "mythic", "gacha", "chrono_fracture"),
    ("bao_dien_tu", "Bão Điện Từ Vũ Trụ", "epic", "gacha", "solar_storm"),
    ("ruong_co_tich", "Kho Báu Cổ Tích", "rare", "chest", "storybook_gold"),
    ("ngoc_trai_bien_sau", "Ngọc Trai Biển Sâu", "epic", "chest", "deep_pearl"),
    ("ho_phach_co_dai", "Hổ Phách Cổ Đại", "rare", "chest", "amber_relic"),
    ("kim_cuong_thien_thach", "Kim Cương Thiên Thạch", "legendary", "chest", "meteor_diamond"),
    ("sa_mac_ao_anh", "Sa Mạc Ảo Ảnh", "rare", "chest", "mirage_dunes"),
    ("rung_phat_quang", "Rừng Nấm Phát Quang", "epic", "chest", "biolum_forest"),
    ("le_hoi_den_long", "Lễ Hội Đèn Lồng", "epic", "event", "lantern_festival"),
    ("phao_hoa_dem_he", "Pháo Hoa Đêm Hè", "legendary", "event", "summer_fireworks"),
    ("hoa_anh_dao_bay", "Mưa Hoa Anh Đào", "epic", "event", "sakura_drift"),
    ("tuyet_roi_giang_sinh", "Tuyết Rơi Đêm Đông", "epic", "event", "winter_snowfall"),
    ("trang_ram_trung_thu", "Trăng Rằm Trung Thu", "legendary", "event", "midautumn_moon"),
    ("chien_dich_boss_vu_tru", "Dấu Ấn Diệt Boss", "legendary", "event", "boss_slayer"),
    ("hoc_gia_cham_chi", "Dấu Ấn Chăm Chỉ", "rare", "quest", "diligent_spark"),
    ("ky_luat_vang", "Kỷ Luật Ánh Vàng", "epic", "quest", "golden_discipline"),
    ("nguoi_canh_gac_chuoi", "Người Canh Giữ Chuỗi", "epic", "quest", "streak_warden"),
    ("tinh_than_tap_trung", "Tâm Điểm Tập Trung", "rare", "quest", "focus_zenith"),
    ("vuong_mien_thu_khoa", "Vương Miện Thủ Khoa", "legendary", "achievement", "valedictorian_crown"),
    ("tri_tue_vo_han", "Trí Tuệ Vô Hạn", "mythic", "achievement", "infinite_wisdom"),
    ("ban_linh_chien_than", "Bản Lĩnh Chiến Thần", "legendary", "achievement", "arena_champion"),
    ("ket_noi_tri_ky", "Sợi Dây Tri Kỷ", "epic", "achievement", "soul_bond"),
    ("ve_hoc_tap_mua_xuan", "Sắc Xuân Học Đường", "epic", "pass", "spring_pass"),
    ("ve_hoc_tap_mua_he", "Sóng Biển Mùa Hè", "epic", "pass", "summer_pass"),
    ("ve_hoc_tap_mua_thu", "Lá Phong Mùa Thu", "legendary", "pass", "autumn_pass"),
    ("ve_hoc_tap_mua_dong", "Băng Đăng Mùa Đông", "legendary", "pass", "winter_pass"),
    ("gioi_han_hoang_gia", "Ấn Ký Hoàng Gia Độc Bản", "limited", "limited", "royal_monarch"),
    ("vinh_danh_thay_co", "Vinh Danh Xuất Sắc", "legendary", "teacher", "teacher_honor"),
];

static V7_ITEMS_CELL: OnceLock<Vec<V7ItemMeta>> = OnceLock::new();
static V7_BY_ID_CELL: OnceLock<HashMap<&'static str, usize>> = OnceLock::new();
static V7_BUNDLES_CELL: OnceLock<Vec<ShopBundleDef>> = OnceLock::new();
static V7_GACHA_CELL: OnceLock<Vec<GachaBannerDef>> = OnceLock::new();
static V7_CHESTS_CELL: OnceLock<Vec<ChestDef>> = OnceLock::new();

/// Frontend-synchronized v7 series catalog (`v7_avatar_*`, `v7_frame_*`, `v7_title_*`, `v7_badge_*`,
/// `v7_bg_*`, `v7_cursor_*`, `v7_uifx_*`, `v7_exam_*`) — 50 series × 8 groups = 400 items.
struct FrontendV7GroupSpec {
    id_prefix: &'static str,
    category: &'static str,
    mega_group: &'static str,
    engine: &'static str,
    vi_prefix: &'static str,
    mlc_mult_pct: i64,
    mld_mult_pct: i64,
    styles: &'static [&'static str],
}

const FRONTEND_V7_GROUPS: &[FrontendV7GroupSpec] = &[
    FrontendV7GroupSpec {
        id_prefix: "v7_avatar",
        category: "avatars",
        mega_group: "profile_identity",
        engine: "svg",
        vi_prefix: "Ảnh Đại Diện",
        mlc_mult_pct: 100,
        mld_mult_pct: 100,
        styles: &["crystal", "galaxy"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_frame",
        category: "avatar_frames",
        mega_group: "profile_identity",
        engine: "vfx",
        vi_prefix: "Khung Đại Diện",
        mlc_mult_pct: 115,
        mld_mult_pct: 110,
        styles: &["cyberpunk", "crystal"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_title",
        category: "titles",
        mega_group: "profile_identity",
        engine: "svg",
        vi_prefix: "Danh Hiệu",
        mlc_mult_pct: 95,
        mld_mult_pct: 90,
        styles: &["classic", "fire"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_badge",
        category: "badges",
        mega_group: "profile_identity",
        engine: "svg",
        vi_prefix: "Huy Hiệu",
        mlc_mult_pct: 85,
        mld_mult_pct: 80,
        styles: &["classic", "crystal"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_bg",
        category: "backgrounds",
        mega_group: "spaces_bg",
        engine: "webgl2",
        vi_prefix: "Nền Động",
        mlc_mult_pct: 125,
        mld_mult_pct: 115,
        styles: &["galaxy", "crystal"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_cursor",
        category: "cursor_trails",
        mega_group: "effects_fx",
        engine: "vfx",
        vi_prefix: "Vệt Con Trỏ",
        mlc_mult_pct: 110,
        mld_mult_pct: 100,
        styles: &["galaxy", "cyberpunk"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_uifx",
        category: "ui_effects",
        mega_group: "effects_fx",
        engine: "vfx",
        vi_prefix: "Hiệu Ứng Viền",
        mlc_mult_pct: 105,
        mld_mult_pct: 100,
        styles: &["cyberpunk", "crystal"],
    },
    FrontendV7GroupSpec {
        id_prefix: "v7_exam",
        category: "exam_theme",
        mega_group: "spaces_bg",
        engine: "vfx",
        vi_prefix: "Phòng Thi",
        mlc_mult_pct: 120,
        mld_mult_pct: 105,
        styles: &["classic", "galaxy"],
    },
];

/// Exact 50 series synchronized with `frontend/src/catalog/v7CatalogData.ts::V7_SERIES_THEMES`.
const FRONTEND_V7_SERIES_50: &[(&str, &str, &str, &str, bool, i64, i64)] = &[
    // (slug, vi_name, rarity, source, tradeable, price_mlc, price_mld)
    ("aurora_sovereign", "Cực Quang Đế Vương", "supreme", "bundle", true, 3600, 42),
    ("solar_phoenix", "Phượng Hoàng Thái Dương", "mythic", "gacha", true, 0, 55),
    ("lunar_lotus", "Liên Hoa Nguyệt Ảnh", "legendary", "shop", true, 2400, 24),
    ("obsidian_prism", "Lăng Kính Hắc Diện", "epic", "shop", false, 1450, 0),
    ("emerald_sage", "Hiền Giả Lục Bảo", "rare", "shop", false, 880, 0),
    ("cyber_pulse", "Xung Nhịp Tương Lai", "legendary", "shop", true, 2600, 26),
    ("starlight_oracle", "Tiên Tri Tinh Tú", "mythic", "chest", true, 0, 48),
    ("frost_monarch", "Băng Hoàng Tuyết Sương", "legendary", "pass", true, 1800, 0),
    ("amber_scholar", "Học Giả Hổ Phách", "rare", "quest", false, 700, 0),
    ("crimson_thunder", "Lôi Đình Chu Tước", "mythic", "event", true, 2400, 0),
    ("jade_dragon", "Thanh Long Ngọc Bích", "supreme", "limited", true, 0, 95),
    ("sakura_mist", "Sương Mai Anh Đào", "epic", "shop", false, 1350, 0),
    ("velvet_cosmos", "Nhung Huyền Vũ Trụ", "legendary", "gacha", true, 0, 36),
    ("golden_laurel", "Nguyệt Quế Hoàng Kim", "legendary", "achievement", false, 1800, 0),
    ("neon_arcade", "Ký Ức Phố Neon", "epic", "shop", false, 1500, 0),
    ("bamboo_zen", "Trúc Xanh Thiền Định", "common", "shop", false, 480, 0),
    ("coral_lagoon", "Vịnh San Hô Ánh Biển", "rare", "shop", false, 920, 0),
    ("cobalt_sentinel", "Vệ Binh Lam Ngọc", "epic", "chest", true, 0, 18),
    ("celestial_harp", "Thiên Cầm Ngân Hà", "mythic", "gacha", true, 0, 52),
    ("ivory_library", "Thư Viện Ngà Cổ", "rare", "shop", false, 820, 0),
    ("nova_catalyst", "Siêu Tân Tinh Bùng Nổ", "supreme", "limited", true, 0, 110),
    ("misty_pine", "Thông Reo Đỉnh Sương", "common", "shop", false, 520, 0),
    ("violet_eclipse", "Nhật Thực Tử Đằng", "legendary", "event", true, 1900, 0),
    ("sunlit_orchard", "Vườn Nắng Ban Mai", "common", "quest", false, 420, 0),
    ("platinum_crown", "Vương Miện Bạch Kim", "mythic", "teacher", false, 2600, 0),
    ("abyssal_comet", "Sao Chổi Thâm Hải", "epic", "chest", true, 0, 20),
    ("ruby_vanguard", "Tiên Phong Hồng Ngọc", "legendary", "shop", true, 2500, 25),
    ("cloud_artisan", "Nghệ Nhân Tầng Mây", "rare", "pass", false, 850, 0),
    ("bronze_compass", "La Bàn Đồng Cổ", "common", "shop", false, 560, 0),
    ("prism_seraph", "Thiên Sứ Quang Phổ", "supreme", "gacha", true, 0, 88),
    ("indigo_origami", "Hạc Giấy Chàm Biếc", "rare", "shop", false, 790, 0),
    ("wildfire_spark", "Đốm Lửa Đồng Thảo", "epic", "event", true, 1400, 0),
    ("mint_breeze", "Làn Gió Bạc Hà", "common", "shop", false, 450, 0),
    ("amethyst_quill", "Bút Lông Thạch Anh Tím", "epic", "achievement", false, 1300, 0),
    ("glacier_echo", "Vọng Âm Sông Băng", "legendary", "chest", true, 0, 30),
    ("terracotta_dawn", "Bình Minh Đất Nung", "rare", "shop", false, 840, 0),
    ("quantum_orbit", "Quỹ Đạo Lượng Tử", "mythic", "shop", true, 4200, 58),
    ("petal_lantern", "Đèn Lồng Hoa Đăng", "epic", "pass", true, 1350, 0),
    ("silver_astrolabe", "Thiên Cầu Bạc Cổ", "legendary", "achievement", false, 1850, 0),
    ("opal_horizon", "Chân Trời Ngọc Mắt Mèo", "mythic", "limited", true, 0, 78),
    ("citrus_pulse", "Nhịp Đập Cam Tươi", "common", "shop", false, 490, 0),
    ("midnight_velvet", "Dạ Khúc Nửa Đêm", "rare", "shop", false, 960, 0),
    ("saffron_temple", "Cổ Tự Nghệ Vàng", "epic", "chest", true, 0, 16),
    ("azure_griffin", "Điểu Sư Thanh Thiên", "legendary", "gacha", true, 0, 34),
    ("rosewood_sonata", "Khúc Nhạc Gỗ Hồng", "epic", "shop", false, 1420, 0),
    ("zenith_halo", "Vầng Hào Quang Thiên Đỉnh", "supreme", "event", true, 3200, 0),
    ("olive_harbor", "Bến Cảng Ô Liu", "common", "quest", false, 460, 0),
    ("topaz_mentor", "Dẫn Lối Hoàng Ngọc", "legendary", "teacher", false, 1950, 0),
    ("nebula_voyager", "Lữ Khách Tinh Vân", "mythic", "pass", true, 2400, 0),
    ("crystal_citadel", "Thành Quách Pha Lê", "supreme", "limited", true, 0, 120),
];

fn build_v7_items() -> Vec<V7ItemMeta> {
    let mut out = Vec::with_capacity(
        CORE_GROUPS.len() * MOTIFS_50.len()
            + FRONTEND_V7_GROUPS.len() * FRONTEND_V7_SERIES_50.len()
            + 16,
    );

    for grp in CORE_GROUPS {
        for (idx, &(motif_slug, motif_name, rarity, source, vfx_preset)) in MOTIFS_50.iter().enumerate() {
            let id = leak_str(format!("{}_{}", grp.prefix, motif_slug));
            let name = leak_str(format!("{} {}", grp.vi_noun, motif_name));
            let desc = leak_str(format!(
                "{} mang phong cách {} với hiệu ứng nổi bật theo bậc tiến hóa 1–7.",
                grp.vi_noun, motif_name
            ));

            // Rebalanced v7 MLC + MLD pricing tiers (rarer items require meaningful MLD + MLC)
            let (mlc_mult, mld_mult) = match rarity {
                "common" => (1, 0),
                "rare" => (2, 1),
                "epic" => (4, 2),
                "legendary" => (8, 5),
                "mythic" => (14, 10),
                "limited" => (18, 15),
                _ => (2, 1),
            };
            let price = if source == "shop" || source == "bundle" || source == "limited" {
                (grp.base_mlc * mlc_mult + (idx as i64 % 5) * 40).max(200)
            } else {
                // Non-shop items still carry reference valuation for Compendium & P2P Market floor/ceiling!
                (grp.base_mlc * mlc_mult).max(300)
            };
            let price_mld = if mld_mult == 0 {
                0
            } else {
                (grp.base_mld * mld_mult).max(2)
            };
            let tradeable = matches!(
                source,
                "gacha" | "chest" | "event" | "limited" | "pass" | "shop" | "bundle"
            );

            out.push(V7ItemMeta {
                item: CatalogItem {
                    id,
                    name,
                    category: grp.category,
                    rarity,
                    price,
                    free: false,
                    mega_group: grp.mega_group,
                    engine: grp.engine,
                    styles: grp.styles,
                    description: desc,
                    glb_path: None,
                },
                price_mld,
                acquisition_source: source,
                vfx_preset,
                stackable: false,
                tradeable,
            });
        }
    }

    // Register all 400 frontend-synchronized `v7_avatar_*`..`v7_exam_*` items so zero UNKNOWN_ITEM occurs
    for grp in FRONTEND_V7_GROUPS {
        for &(slug, vi_name, rarity, source, tradeable, base_mlc, base_mld) in FRONTEND_V7_SERIES_50 {
            let id = leak_str(format!("{}_{}", grp.id_prefix, slug));
            let name = leak_str(format!("{} {}", grp.vi_prefix, vi_name));
            let desc = leak_str(format!(
                "{} chủ đề {} với hiệu ứng tiến hóa sắc nét từ Bậc 1 đến Bậc 7.",
                grp.vi_prefix, vi_name
            ));
            let price = if base_mlc > 0 {
                (((base_mlc * grp.mlc_mult_pct) / 1000) * 10).max(100)
            } else {
                0
            };
            let price_mld = if base_mld > 0 {
                ((base_mld * grp.mld_mult_pct + 50) / 100).max(1)
            } else {
                0
            };
            out.push(V7ItemMeta {
                item: CatalogItem {
                    id,
                    name,
                    category: grp.category,
                    rarity,
                    price,
                    free: price == 0 && price_mld == 0,
                    mega_group: grp.mega_group,
                    engine: grp.engine,
                    styles: grp.styles,
                    description: desc,
                    glb_path: None,
                },
                price_mld,
                acquisition_source: source,
                vfx_preset: slug,
                stackable: false,
                tradeable,
            });
        }
    }

    // Signature pieces referenced by `bundle_collector_aurora_sovereign`
    let aurora_extras = [
        (
            "v7_cursor_aurora_ribbon",
            "Vệt Con Trỏ Dải Cực Quang",
            "cursor_trails",
            "effects_fx",
            "vfx",
            "supreme",
            1600_i64,
            18_i64,
            "Dải cực quang chuyển sắc mượt mà 60FPS đi kèm Bộ Chủ Đề Cực Quang Đế Vương.",
            "aurora_sovereign",
        ),
        (
            "v7_bg_aurora_palace",
            "Nền Cung Điện Cực Quang",
            "backgrounds",
            "spaces_bg",
            "webgl2",
            "supreme",
            2000_i64,
            22_i64,
            "Không gian cung điện băng tinh cực quang rực rỡ đi kèm Bộ Chủ Đề Cực Quang Đế Vương.",
            "aurora_sovereign",
        ),
    ];
    for (id, name, cat, mg, eng, rar, mlc, mld, desc, preset) in aurora_extras {
        out.push(V7ItemMeta {
            item: CatalogItem {
                id,
                name,
                category: cat,
                rarity: rar,
                price: mlc,
                free: false,
                mega_group: mg,
                engine: eng,
                styles: &["crystal", "galaxy"],
                description: desc,
                glb_path: None,
            },
            price_mld: mld,
            acquisition_source: "bundle",
            vfx_preset: preset,
            stackable: false,
            tradeable: true,
        });
    }

    // 5 Canonical Stackable Mystery Chests (synchronized with `frontend/src/types/v8.ts`)
    let chest_specs = [
        (
            "chest_tri_thuc",
            "Rương Tri Thức",
            "rare",
            150_i64,
            0_i64,
            "Cơ hội nhận danh hiệu, huy hiệu, khung chat, nhãn dán và hiệu ứng tương tác học tập.",
            "chest_sapphire",
            "chest",
        ),
        (
            "chest_tinh_van",
            "Rương Tinh Vân",
            "epic",
            650_i64,
            0_i64,
            "Tập trung vật phẩm từ Hiếm trở lên cùng cơ hội mở khóa hình nền động và thú cưng học tập.",
            "chest_nebula",
            "chest",
        ),
        (
            "chest_than_thoai",
            "Rương Thần Thoại",
            "legendary",
            2200_i64,
            18_i64,
            "Mở khóa bộ sưu tập Huyền thoại, Thần thoại cao cấp và có cơ hội chạm mốc Siêu Việt SSS.",
            "chest_gold",
            "chest",
        ),
        (
            "chest_doc_ban",
            "Rương Độc Bản",
            "supreme",
            0_i64,
            68_i64,
            "Mở bằng MLD, chứa các tuyệt phẩm Độc Bản giao dịch được với tỷ lệ Siêu Việt SSS cao nhất.",
            "chest_supreme",
            "chest",
        ),
        (
            "chest_su_kien_mua",
            "Rương Sự Kiện Mùa",
            "mythic",
            1400_i64,
            10_i64,
            "Chứa danh hiệu, huy hiệu và hiệu ứng độc quyền mùa lễ hội không mở bán thường xuyên.",
            "chest_cosmic",
            "event",
        ),
    ];

    for (id, name, rarity, price, price_mld, desc, vfx, source) in chest_specs {
        out.push(V7ItemMeta {
            item: CatalogItem {
                id,
                name,
                category: "chests",
                rarity,
                price,
                free: false,
                mega_group: "treasures_utils",
                engine: "vfx",
                styles: &["crystal", "galaxy"],
                description: desc,
                glb_path: None,
            },
            price_mld,
            acquisition_source: source,
            vfx_preset: vfx,
            stackable: true,
            tradeable: true,
        });
    }

    out
}

pub fn all_v7_metas() -> &'static [V7ItemMeta] {
    V7_ITEMS_CELL.get_or_init(build_v7_items)
}

pub fn lookup_v7_meta(raw_id: &str) -> Option<&'static V7ItemMeta> {
    let items = all_v7_metas();
    let map = V7_BY_ID_CELL.get_or_init(|| {
        let mut m = HashMap::with_capacity(items.len());
        for (i, meta) in items.iter().enumerate() {
            m.insert(meta.item.id, i);
        }
        m
    });
    let lower = raw_id.trim().to_ascii_lowercase();
    if let Some(&i) = map.get(lower.as_str()) {
        return items.get(i);
    }
    if let Some(canon_chest) = canonicalize_chest_id(&lower) {
        return map.get(canon_chest).and_then(|&i| items.get(i));
    }
    None
}

pub fn all_shop_bundles() -> &'static [ShopBundleDef] {
    V7_BUNDLES_CELL.get_or_init(|| {
        vec![
            ShopBundleDef {
                id: "bundle_exam_galaxy",
                name: "Bộ Phòng Thi Vũ Trụ Galaxy",
                subtitle: "Đắm chìm giữa tinh vân sâu thẳm và pháo hoa ngân hà",
                description: "Gói hoàn chỉnh gồm Nền phòng thi Vũ trụ Galaxy, Đồng hồ Vòng sáng Neon, Hiệu ứng chọn Ánh sao và Pháo hoa Ngân hà khi nộp bài.",
                kind: "exam_bundle",
                rarity: "mythic",
                discount_percent: 30,
                bonus_mld_price: 28,
                accent_colors: ["#07091A", "#6366F1", "#22D3EE"],
                item_ids: vec![
                    "exam_theme_galaxy",
                    "ans_fx_starlight",
                    "timer_skin_neon_ring",
                    "celeb_fx_galaxy_fireworks",
                ],
            },
            ShopBundleDef {
                id: "bundle_exam_cyberpunk",
                name: "Bộ Phòng Thi Cyberpunk Neon",
                subtitle: "Tương phản cực sắc nét với viền lam-hồng tương lai",
                description: "Trang bị trọn bộ phong cách công nghệ tương lai: Nền Cyberpunk Neon, Chọn đáp án Xung Neon, Chuyển câu Tiêu điểm và Chúc mừng Cực Quang.",
                kind: "exam_bundle",
                rarity: "legendary",
                discount_percent: 29,
                bonus_mld_price: 20,
                accent_colors: ["#090614", "#EC4899", "#06B6D4"],
                item_ids: vec![
                    "exam_theme_cyberpunk_neon",
                    "ans_fx_neon_pulse",
                    "trans_fx_spotlight",
                    "celeb_fx_aurora",
                ],
            },
            ShopBundleDef {
                id: "bundle_exam_classic_paper",
                name: "Bộ Phòng Thi Giấy Cổ Điển",
                subtitle: "Thanh lịch, tập trung cao độ, chống mỏi mắt thi dài",
                description: "Thiết kế giấy ngà học thuật kết hợp Đồng hồ Lật Số, Hiệu ứng Gợn sóng dịu mắt và Pháo giấy Hoàng kim.",
                kind: "exam_bundle",
                rarity: "epic",
                discount_percent: 30,
                bonus_mld_price: 0,
                accent_colors: ["#F7F1E3", "#9A3412", "#D97706"],
                item_ids: vec![
                    "exam_theme_classic_paper",
                    "ans_fx_ripple",
                    "timer_skin_flip",
                    "celeb_fx_gold_confetti",
                ],
            },
            ShopBundleDef {
                id: "bundle_exam_minimal_zen",
                name: "Bộ Phòng Thi Thiền Định Zen",
                subtitle: "Tối giản tinh tế, giữ nhịp thở bình tĩnh trước đề khó",
                description: "Giảm tối đa nhiễu thị giác với tông xanh ngọc tĩnh lặng, chuyển câu lướt êm và đồng hồ tối giản.",
                kind: "exam_bundle",
                rarity: "rare",
                discount_percent: 30,
                bonus_mld_price: 0,
                accent_colors: ["#F5F5F0", "#0F766E", "#14B8A6"],
                item_ids: vec![
                    "exam_theme_minimal_zen",
                    "trans_fx_smooth_slide",
                    "timer_skin_minimal",
                ],
            },
            ShopBundleDef {
                id: "bundle_exam_pastel",
                name: "Bộ Phòng Thi Pastel Dịu Mắt",
                subtitle: "Tông oải hương và bạc hà giải tỏa căng thẳng phòng thi",
                description: "Kết hợp phòng thi Pastel oải hương, gợn sóng nhẹ nhàng và chúc mừng cực quang thanh thoát.",
                kind: "exam_bundle",
                rarity: "rare",
                discount_percent: 29,
                bonus_mld_price: 0,
                accent_colors: ["#FAF5FF", "#9333EA", "#38BDF8"],
                item_ids: vec![
                    "exam_theme_pastel",
                    "ans_fx_ripple",
                    "celeb_fx_aurora",
                ],
            },
            ShopBundleDef {
                id: "bundle_collector_aurora_sovereign",
                name: "Bộ Chủ Đề Cực Quang Đế Vương",
                subtitle: "Đẳng cấp toàn diện từ Hồ sơ, Vệt con trỏ đến Nền động",
                description: "Bộ sưu tập đồng bộ ánh sáng Cực Quang Bắc Cực dành cho học giả chinh phục đỉnh cao bảng xếp hạng.",
                kind: "complete_suite",
                rarity: "supreme",
                discount_percent: 33,
                bonus_mld_price: 55,
                accent_colors: ["#06B6D4", "#8B5CF6", "#FACC15"],
                item_ids: vec![
                    "v7_frame_aurora_sovereign",
                    "v7_cursor_aurora_ribbon",
                    "v7_bg_aurora_palace",
                    "v7_title_aurora_sovereign",
                ],
            },
            ShopBundleDef {
                id: "bundle_exam_galaxy_suite",
                name: "Bộ Phòng Thi Thiên Hà Toàn Diện",
                subtitle: "Phòng thi + Hiệu ứng + Chủ đề hồ sơ đồng bộ",
                description: "Sở hữu trọn bộ giao diện Phòng thi Thiên Hà, pháo hoa ăn mừng ngân hà cùng vệt con trỏ và khung đại diện đồng bộ. Tự động trừ giá các món bạn đã sở hữu!",
                kind: "exam_bundle",
                rarity: "legendary",
                discount_percent: 25,
                bonus_mld_price: 8,
                accent_colors: ["#1E1B4B", "#6366F1", "#38BDF8"],
                item_ids: vec![
                    "exam_theme_galaxy",
                    "celeb_fx_galaxy_fireworks",
                    "v7_frm_thien_ha_xoay",
                    "v7_trl_thien_ha_xoay",
                    "v7_thm_thien_ha_xoay",
                ],
            },
            ShopBundleDef {
                id: "bundle_exam_cyberpunk_suite",
                name: "Bộ Phòng Thi Ánh Sáng Neon",
                subtitle: "Phong cách hiện đại tốc độ cao",
                description: "Combo đồng bộ phòng thi phong cách ánh sáng neon cùng hiệu ứng nhấn chuột, khung tin nhắn và ảnh đại diện nổi bật.",
                kind: "exam_bundle",
                rarity: "epic",
                discount_percent: 20,
                bonus_mld_price: 5,
                accent_colors: ["#0F172A", "#EC4899", "#22D3EE"],
                item_ids: vec![
                    "exam_theme_cyberpunk_neon",
                    "v7_avt_bach_ho_suong",
                    "v7_clk_bach_ho_suong",
                    "v7_bbl_bach_ho_suong",
                ],
            },
            ShopBundleDef {
                id: "bundle_phoenix_sovereign",
                name: "Bộ Chủ Đề Phượng Hoàng Hỏa Vũ",
                subtitle: "Hào quang rực lửa đẳng cấp Thủ khoa",
                description: "Trọn bộ ảnh đại diện, khung hiệu ứng, danh hiệu, vệt con trỏ và giao diện động Phượng Hoàng Hỏa Vũ.",
                kind: "theme_bundle",
                rarity: "legendary",
                discount_percent: 28,
                bonus_mld_price: 12,
                accent_colors: ["#7C2D12", "#EA580C", "#FACC15"],
                item_ids: vec![
                    "v7_avt_phuong_hoang_lua",
                    "v7_frm_phuong_hoang_lua",
                    "v7_ttl_phuong_hoang_lua",
                    "v7_trl_phuong_hoang_lua",
                    "v7_thm_phuong_hoang_lua",
                ],
            },
            ShopBundleDef {
                id: "bundle_azure_dragon",
                name: "Bộ Chủ Đề Thanh Long Cưỡi Mây",
                subtitle: "Khí chất thanh tao & uy nghiêm",
                description: "Bộ sưu tập Thanh Long hoàn chỉnh từ hồ sơ cá nhân, ảnh bìa, khung chat tới bộ nhạc tập trung sâu.",
                kind: "complete_suite",
                rarity: "legendary",
                discount_percent: 25,
                bonus_mld_price: 10,
                accent_colors: ["#064E3B", "#10B981", "#38BDF8"],
                item_ids: vec![
                    "v7_avt_thanh_long_van",
                    "v7_frm_thanh_long_van",
                    "v7_bnr_thanh_long_van",
                    "v7_bbl_thanh_long_van",
                    "v7_aud_thanh_long_van",
                ],
            },
            ShopBundleDef {
                id: "bundle_ocean_guardian",
                name: "Bộ Chủ Đề Huyền Vũ Đại Dương",
                subtitle: "Bình tĩnh & tập trung tuyệt đối",
                description: "Mang hơi thở đại dương sâu thẳm vào không gian học tập với âm thanh êm dịu và hiệu ứng gợn sóng.",
                kind: "theme_bundle",
                rarity: "epic",
                discount_percent: 22,
                bonus_mld_price: 6,
                accent_colors: ["#0C4A6E", "#0284C7", "#67E8F9"],
                item_ids: vec![
                    "v7_avt_huyen_vu_thuy",
                    "v7_frm_huyen_vu_thuy",
                    "v7_trl_huyen_vu_thuy",
                    "v7_aud_huyen_vu_thuy",
                ],
            },
            ShopBundleDef {
                id: "bundle_vermilion_dawn",
                name: "Bộ Chủ Đề Chu Tước Rực Nắng",
                subtitle: "Năng lượng bứt phá mùa thi",
                description: "Bộ vật phẩm sắc đỏ hoàng kim tiếp thêm động lực cho mỗi phiên ôn luyện và thi thử.",
                kind: "theme_bundle",
                rarity: "epic",
                discount_percent: 22,
                bonus_mld_price: 6,
                accent_colors: ["#7F1D1D", "#EF4444", "#F59E0B"],
                item_ids: vec![
                    "v7_avt_chu_tuoc_quang",
                    "v7_bdg_chu_tuoc_quang",
                    "v7_clk_chu_tuoc_quang",
                    "v7_bnr_chu_tuoc_quang",
                ],
            },
        ]
    })
}

pub fn all_gacha_banners() -> &'static [GachaBannerDef] {
    V7_GACHA_CELL.get_or_init(|| {
        vec![
            GachaBannerDef {
                id: "banner_cosmic_eclipse",
                name: "Vòng Quay Nhật Thực Vũ Trụ",
                subtitle: "Tỉ lệ công khai · Bảo hiểm chắc chắn ra Thần Thoại sau 50 lượt",
                description: "Triệu hồi các vật phẩm độc quyền vũ trụ (Nhật Thực Toàn Phần, Hố Đen Lượng Tử, Siêu Tân Tinh, Khe Nứt Thời Gian). Mỗi 10 lượt bảo đảm tối thiểu 1 vật phẩm Sử Thi trở lên!",
                cost_single_mlc: 450,
                cost_single_mld: 4,
                cost_ten_mlc: 4000,
                cost_ten_mld: 36,
                pity_epic_threshold: 10,
                pity_mythic_threshold: 50,
                accent_gradient: "linear-gradient(135deg, #1E1B4B, #4338CA, #A855F7)",
                featured_item_ids: vec![
                    "v7_thm_nhat_thuc_toan_phan",
                    "v7_frm_ho_den_luong_tu",
                    "v7_trl_sieu_tan_tinh",
                    "v7_avt_khe_nut_thoi_gian",
                    "v7_bnr_nguyet_thuc_huyet",
                ],
                drop_rates: vec![
                    GachaDropRateRow { rarity: "mythic", label: "Thần Thoại (SSS)", probability_pct: 2.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền Thoại (S)", probability_pct: 8.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử Thi", probability_pct: 22.0 },
                    GachaDropRateRow { rarity: "rare", label: "Tinh Anh / Hiếm", probability_pct: 68.0 },
                ],
            },
            GachaBannerDef {
                id: "banner_prismatic_scholar",
                name: "Vòng Quay Ánh Sáng Đa Chiều",
                subtitle: "Tập trung Hiệu ứng Con trỏ, Nhấn chuột & Âm thanh VIP",
                description: "Săn các hiệu ứng tương tác lộng lẫy cùng gói âm thanh cao cấp, hoàn trả Xu thưởng nếu trùng vật phẩm đã sở hữu.",
                cost_single_mlc: 350,
                cost_single_mld: 3,
                cost_ten_mlc: 3150,
                cost_ten_mld: 27,
                pity_epic_threshold: 10,
                pity_mythic_threshold: 45,
                accent_gradient: "linear-gradient(135deg, #064E3B, #0EA5E9, #8B5CF6)",
                featured_item_ids: vec![
                    "v7_clk_anh_sang_da_chieu",
                    "v7_trl_sao_choi_halley",
                    "v7_aud_bao_dien_tu",
                    "v7_bbl_nhat_thuc_toan_phan",
                ],
                drop_rates: vec![
                    GachaDropRateRow { rarity: "mythic", label: "Thần Thoại (SSS)", probability_pct: 2.5 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền Thoại (S)", probability_pct: 9.5 },
                    GachaDropRateRow { rarity: "epic", label: "Sử Thi", probability_pct: 25.0 },
                    GachaDropRateRow { rarity: "rare", label: "Tinh Anh / Hiếm", probability_pct: 63.0 },
                ],
            },
        ]
    })
}

/// Maps ANY legacy or frontend chest ID to one of the 5 canonical v8.0 chest IDs.
pub fn canonicalize_chest_id(raw_id: &str) -> Option<&'static str> {
    match raw_id.trim().to_ascii_lowercase().as_str() {
        "standard" | "chest_tri_thuc" | "chest_tri_thuc_co_ban" => Some("chest_tri_thuc"),
        "epic" | "chest_elite" | "chest_tinh_van" | "chest_tinh_anh_lam" => Some("chest_tinh_van"),
        "mythic" | "chest_legendary" | "chest_than_thoai" | "chest_huyen_thoai_kim_cuong" => {
            Some("chest_than_thoai")
        }
        "chest_exclusive" | "chest_doc_ban" => Some("chest_doc_ban"),
        "chest_event" | "chest_su_kien_mua" | "chest_boss_raid_vu_tru" => Some("chest_su_kien_mua"),
        _ => None,
    }
}

/// 5 Canonical Mystery Chests — 100% synchronized with `frontend/src/types/v8.ts::UNIFIED_MYSTERY_CHESTS`.
pub fn all_chest_defs() -> &'static [ChestDef] {
    V7_CHESTS_CELL.get_or_init(|| {
        vec![
            ChestDef {
                id: "chest_tri_thuc",
                name: "Rương Tri Thức",
                subtitle: "Mở nhanh hằng ngày bằng MLC",
                description: "Cơ hội nhận danh hiệu, huy hiệu, khung chat, nhãn dán và hiệu ứng tương tác học tập.",
                rarity: "rare",
                price_mlc: 150,
                price_mld: 0,
                pity_threshold: 10,
                guaranteed_rarity: "epic",
                guaranteed_label: "Sử thi (SR)",
                accent_colors: ["#0369A1", "#0EA5E9", "#38BDF8"],
                guarantees: "Bảo hiểm trúng hiếm: Tối đa 10 lượt chắc chắn nhận Sử thi (SR) trở lên",
                tradeable_pool: false,
                drop_rates: vec![
                    GachaDropRateRow { rarity: "common", label: "Phổ thông (C)", probability_pct: 55.0 },
                    GachaDropRateRow { rarity: "rare", label: "Hiếm (R)", probability_pct: 30.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử thi (SR)", probability_pct: 12.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền thoại (S)", probability_pct: 3.0 },
                ],
            },
            ChestDef {
                id: "chest_tinh_van",
                name: "Rương Tinh Vân",
                subtitle: "Tập trung vật phẩm Hiếm, nền động & hiệu ứng",
                description: "Tập trung vật phẩm từ Hiếm trở lên cùng cơ hội mở khóa hình nền động và thú cưng học tập.",
                rarity: "epic",
                price_mlc: 650,
                price_mld: 0,
                pity_threshold: 8,
                guaranteed_rarity: "legendary",
                guaranteed_label: "Huyền thoại (S)",
                accent_colors: ["#6D28D9", "#A855F7", "#38BDF8"],
                guarantees: "Bảo hiểm trúng hiếm: Tối đa 8 lượt chắc chắn nhận Huyền thoại (S) trở lên",
                tradeable_pool: false,
                drop_rates: vec![
                    GachaDropRateRow { rarity: "rare", label: "Hiếm (R)", probability_pct: 48.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử thi (SR)", probability_pct: 34.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền thoại (S)", probability_pct: 14.0 },
                    GachaDropRateRow { rarity: "mythic", label: "Thần thoại (SS)", probability_pct: 4.0 },
                ],
            },
            ChestDef {
                id: "chest_than_thoai",
                name: "Rương Thần Thoại",
                subtitle: "Bộ sưu tập Huyền Thoại, Thần Thoại & cơ hội SSS",
                description: "Mở khóa bộ sưu tập Huyền thoại, Thần thoại cao cấp và có cơ hội chạm mốc Siêu Việt SSS.",
                rarity: "legendary",
                price_mlc: 2200,
                price_mld: 18,
                pity_threshold: 5,
                guaranteed_rarity: "mythic",
                guaranteed_label: "Thần thoại (SS)",
                accent_colors: ["#B45309", "#F59E0B", "#FDE047"],
                guarantees: "Bảo hiểm trúng hiếm: Tối đa 5 lượt chắc chắn nhận Thần thoại (SS) trở lên",
                tradeable_pool: false,
                drop_rates: vec![
                    GachaDropRateRow { rarity: "epic", label: "Sử thi (SR)", probability_pct: 45.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền thoại (S)", probability_pct: 35.0 },
                    GachaDropRateRow { rarity: "mythic", label: "Thần thoại (SS)", probability_pct: 17.0 },
                    GachaDropRateRow { rarity: "supreme", label: "Siêu Việt (SSS)", probability_pct: 3.0 },
                ],
            },
            ChestDef {
                id: "chest_doc_ban",
                name: "Rương Độc Bản",
                subtitle: "Kho báu Kim Cương MLD cấp cao",
                description: "Mở bằng MLD, chứa các tuyệt phẩm Độc Bản giao dịch được với tỷ lệ Siêu Việt SSS cao nhất.",
                rarity: "supreme",
                price_mlc: 0,
                price_mld: 68,
                pity_threshold: 4,
                guaranteed_rarity: "supreme",
                guaranteed_label: "Siêu Việt (SSS)",
                accent_colors: ["#BE123C", "#EC4899", "#FACC15"],
                guarantees: "Bảo hiểm trúng hiếm: Tối đa 4 lượt chắc chắn nhận Siêu Việt (SSS) hoặc Hữu hạn",
                tradeable_pool: true,
                drop_rates: vec![
                    GachaDropRateRow { rarity: "epic", label: "Sử thi (SR)", probability_pct: 20.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền thoại (S)", probability_pct: 42.0 },
                    GachaDropRateRow { rarity: "mythic", label: "Thần thoại (SS)", probability_pct: 24.0 },
                    GachaDropRateRow { rarity: "supreme", label: "Siêu Việt (SSS)", probability_pct: 10.0 },
                    GachaDropRateRow { rarity: "limited", label: "Độc Bản Hữu Hạn", probability_pct: 4.0 },
                ],
            },
            ChestDef {
                id: "chest_su_kien_mua",
                name: "Rương Sự Kiện Mùa",
                subtitle: "Vật phẩm độc quyền theo sự kiện đang diễn ra",
                description: "Chứa danh hiệu, huy hiệu và hiệu ứng độc quyền mùa lễ hội không mở bán thường xuyên.",
                rarity: "mythic",
                price_mlc: 1400,
                price_mld: 10,
                pity_threshold: 6,
                guaranteed_rarity: "mythic",
                guaranteed_label: "Thần thoại (SS)",
                accent_colors: ["#4338CA", "#8B5CF6", "#22D3EE"],
                guarantees: "Bảo hiểm trúng hiếm: Tối đa 6 lượt chắc chắn nhận Thần thoại (SS) trở lên",
                tradeable_pool: false,
                drop_rates: vec![
                    GachaDropRateRow { rarity: "rare", label: "Hiếm (R)", probability_pct: 30.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử thi (SR)", probability_pct: 40.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền thoại (S)", probability_pct: 20.0 },
                    GachaDropRateRow { rarity: "mythic", label: "Thần thoại (SS)", probability_pct: 8.0 },
                    GachaDropRateRow { rarity: "limited", label: "Độc Bản Sự Kiện", probability_pct: 2.0 },
                ],
            },
        ]
    })
}

pub fn lookup_chest_def(chest_id: &str) -> Option<&'static ChestDef> {
    let canon = canonicalize_chest_id(chest_id)?;
    all_chest_defs().iter().find(|c| c.id == canon)
}

fn chest_rarity_rank(r: &str) -> u8 {
    match r {
        "common" => 1,
        "rare" => 2,
        "epic" => 3,
        "legendary" => 4,
        "mythic" => 5,
        "supreme" => 6,
        "limited" => 7,
        _ => 1,
    }
}

/// Pure deterministic server-side pity + weighted drop-rate resolver for all 5 canonical chests.
/// Evaluates highest-rarity buckets first (`roll_0_to_100` in `[0.0, 100.0)`), enforces
/// `pity_threshold`, and resets pity to `0` whenever `rolled_rarity >= guaranteed_rarity`.
pub fn resolve_unified_chest_rarity(
    chest: &ChestDef,
    current_pity: u32,
    roll_0_to_100: f64,
) -> (&'static str, u32) {
    let next_attempt = current_pity.saturating_add(1);
    if next_attempt >= chest.pity_threshold {
        return (chest.guaranteed_rarity, 0);
    }

    let safe_roll = if roll_0_to_100.is_finite() {
        roll_0_to_100.clamp(0.0, 99.9999)
    } else {
        50.0
    };

    // Walk drop_rates from rarest -> most common so low rolls hit high rarities deterministically
    let mut rows: Vec<&GachaDropRateRow> = chest.drop_rates.iter().collect();
    rows.sort_by_key(|r| std::cmp::Reverse(chest_rarity_rank(r.rarity)));

    let mut cumulative = 0.0_f64;
    let mut rolled = rows.last().map(|r| r.rarity).unwrap_or("common");
    for row in &rows {
        cumulative += row.probability_pct.max(0.0);
        if safe_roll < cumulative {
            rolled = row.rarity;
            break;
        }
    }

    let hit_guarantee = chest_rarity_rank(rolled) >= chest_rarity_rank(chest.guaranteed_rarity);
    let next_pity = if hit_guarantee { 0 } else { next_attempt };
    (rolled, next_pity)
}

/// Computes an honest, strictly non-negative `(refund_mlc, refund_mld)` duplicate compensation.
pub fn compute_chest_duplicate_refund(chest: &ChestDef, rolled_rarity: &str) -> (i64, i64) {
    let rarity_floor_mlc: i64 = match rolled_rarity {
        "limited" | "supreme" => 900,
        "mythic" => 650,
        "legendary" => 400,
        "epic" => 220,
        "rare" => 110,
        _ => 60,
    };
    let price_share_mlc = if chest.price_mlc > 0 {
        ((chest.price_mlc as f64) * 0.4).round() as i64
    } else {
        0
    };
    let refund_mlc = if chest.price_mlc > 0 {
        price_share_mlc.max(60)
    } else {
        rarity_floor_mlc
    }
    .max(0);

    let refund_mld = if chest.price_mld > 0 {
        let share = ((chest.price_mld as f64) * 0.35).round() as i64;
        let rarity_bonus = match rolled_rarity {
            "limited" | "supreme" => 12,
            "mythic" => 8,
            "legendary" => 4,
            "epic" => 2,
            _ => 0,
        };
        share.max(rarity_bonus).max(1)
    } else {
        match rolled_rarity {
            "limited" | "supreme" => 6,
            "mythic" => 4,
            "legendary" => 2,
            _ => 0,
        }
    }
    .max(0);

    (refund_mlc, refund_mld)
}

pub fn lookup_gacha_banner(banner_id: &str) -> Option<&'static GachaBannerDef> {
    let low = banner_id.trim().to_ascii_lowercase();
    all_gacha_banners().iter().find(|b| b.id == low)
}

pub fn lookup_shop_bundle(bundle_id: &str) -> Option<&'static ShopBundleDef> {
    let low = bundle_id.trim().to_ascii_lowercase();
    all_shop_bundles().iter().find(|b| b.id == low)
}
