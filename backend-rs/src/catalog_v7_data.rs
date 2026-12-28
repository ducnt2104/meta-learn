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
    pub description: &'static str,
    pub rarity: &'static str,
    pub price_mlc: i64,
    pub price_mld: i64,
    pub accent_colors: [&'static str; 3],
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

fn build_v7_items() -> Vec<V7ItemMeta> {
    let mut out = Vec::with_capacity(CORE_GROUPS.len() * MOTIFS_50.len() + 16);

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

    // Stackable Mystery Chests (stored cleanly in `wallet.inventory` with `quantity >= 1`)
    let chest_specs = [
        (
            "chest_tri_thuc_co_ban",
            "Rương Tri Thức Khởi Đầu",
            "rare",
            600,
            0,
            "Chứa vật phẩm hiếm, Xu thưởng hoặc Kim Cương Tri Thức. Tích trữ trong Kho đồ và mở tối đa 10 rương cùng lúc.",
            "chest_bronze",
            "chest",
        ),
        (
            "chest_tinh_anh_lam",
            "Rương Tinh Anh Lam Ngọc",
            "epic",
            1400,
            6,
            "Tỉ lệ cao mở ra khung ảnh, vệt con trỏ và danh hiệu Sử Thi – Huyền Thoại độc quyền từ Rương.",
            "chest_sapphire",
            "chest",
        ),
        (
            "chest_huyen_thoai_kim_cuong",
            "Rương Huyền Thoại Hoàng Kim",
            "legendary",
            3200,
            18,
            "Rương cao cấp bảo đảm vật phẩm Sử Thi trở lên, có cơ hội nhận vật phẩm Thần Thoại và gói Kim Cương lớn.",
            "chest_gold",
            "chest",
        ),
        (
            "chest_boss_raid_vu_tru",
            "Rương Chiến Lợi Phẩm Boss Toàn Server",
            "mythic",
            5000,
            25,
            "Phần thưởng danh giá khi cùng toàn server hạ gục Boss Kiến Thức.",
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
    map.get(lower.as_str()).and_then(|&i| items.get(i))
}

pub fn all_shop_bundles() -> &'static [ShopBundleDef] {
    V7_BUNDLES_CELL.get_or_init(|| {
        vec![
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

pub fn all_chest_defs() -> &'static [ChestDef] {
    V7_CHESTS_CELL.get_or_init(|| {
        vec![
            ChestDef {
                id: "chest_tri_thuc_co_ban",
                name: "Rương Tri Thức Khởi Đầu",
                description: "Mở nhận vật phẩm Hiếm/Sử Thi, Xu thưởng hoặc Kim Cương Tri Thức.",
                rarity: "rare",
                price_mlc: 600,
                price_mld: 0,
                accent_colors: ["#78350F", "#D97706", "#FDE68A"],
                drop_rates: vec![
                    GachaDropRateRow { rarity: "legendary", label: "Huyền Thoại", probability_pct: 4.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử Thi", probability_pct: 21.0 },
                    GachaDropRateRow { rarity: "rare", label: "Hiếm & Xu thưởng", probability_pct: 75.0 },
                ],
            },
            ChestDef {
                id: "chest_tinh_anh_lam",
                name: "Rương Tinh Anh Lam Ngọc",
                description: "Tỉ lệ cao nhận vật phẩm Sử Thi – Huyền Thoại độc quyền Rương Bí Mật.",
                rarity: "epic",
                price_mlc: 1400,
                price_mld: 6,
                accent_colors: ["#1E3A8A", "#2563EB", "#38BDF8"],
                drop_rates: vec![
                    GachaDropRateRow { rarity: "mythic", label: "Thần Thoại", probability_pct: 3.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền Thoại", probability_pct: 17.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử Thi", probability_pct: 45.0 },
                    GachaDropRateRow { rarity: "rare", label: "Hiếm", probability_pct: 35.0 },
                ],
            },
            ChestDef {
                id: "chest_huyen_thoai_kim_cuong",
                name: "Rương Huyền Thoại Hoàng Kim",
                description: "Bảo đảm vật phẩm Sử Thi trở lên, cơ hội mở vật phẩm Thần Thoại & Kim Cương lớn.",
                rarity: "legendary",
                price_mlc: 3200,
                price_mld: 18,
                accent_colors: ["#713F12", "#F59E0B", "#FEF08A"],
                drop_rates: vec![
                    GachaDropRateRow { rarity: "mythic", label: "Thần Thoại", probability_pct: 12.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền Thoại", probability_pct: 38.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử Thi", probability_pct: 50.0 },
                ],
            },
            ChestDef {
                id: "chest_boss_raid_vu_tru",
                name: "Rương Chiến Lợi Phẩm Boss Toàn Server",
                description: "Rương sự kiện đặc biệt nhận từ Săn Boss Kiến Thức Toàn Server.",
                rarity: "mythic",
                price_mlc: 0,
                price_mld: 0,
                accent_colors: ["#4C1D95", "#9333EA", "#F472B6"],
                drop_rates: vec![
                    GachaDropRateRow { rarity: "mythic", label: "Thần Thoại", probability_pct: 18.0 },
                    GachaDropRateRow { rarity: "legendary", label: "Huyền Thoại", probability_pct: 42.0 },
                    GachaDropRateRow { rarity: "epic", label: "Sử Thi", probability_pct: 40.0 },
                ],
            },
        ]
    })
}

pub fn lookup_chest_def(chest_id: &str) -> Option<&'static ChestDef> {
    let low = chest_id.trim().to_ascii_lowercase();
    all_chest_defs().iter().find(|c| c.id == low)
}

pub fn lookup_gacha_banner(banner_id: &str) -> Option<&'static GachaBannerDef> {
    let low = banner_id.trim().to_ascii_lowercase();
    all_gacha_banners().iter().find(|b| b.id == low)
}

pub fn lookup_shop_bundle(bundle_id: &str) -> Option<&'static ShopBundleDef> {
    let low = bundle_id.trim().to_ascii_lowercase();
    all_shop_bundles().iter().find(|b| b.id == low)
}
