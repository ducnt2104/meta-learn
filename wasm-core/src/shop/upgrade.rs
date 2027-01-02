//! Shop v5.0 Evolution Upgrade Engine (Tier 1→4) & Curated MLD (Kim Cương Tri Thức) Vault Catalog.
//!
//! Evolution tiers:
//! - Tier 1: Bậc 1 Nguyên Bản
//! - Tier 2: Bậc 2 Ánh Kim       (350 MLC + 2 MLD)
//! - Tier 3: Bậc 3 Tương Tác VIP (800 MLC + 5 MLD)
//! - Tier 4: Bậc 4 Tối Thượng    (1800 MLC + 12 MLD)

use crate::shop::schema::{MldVaultItem, UpgradeCostResult};

pub const MAX_EVOLUTION_TIER: u8 = 7;

pub fn tier_label_vi(tier: u8) -> &'static str {
    match tier {
        0 | 1 => "Bậc 1 · Nguyên Bản",
        2 => "Bậc 2 · Tinh Anh",
        3 => "Bậc 3 · Sử Thi",
        4 => "Bậc 4 · Tối Thượng",
        5 => "Bậc 5 · Huyền Thoại",
        6 => "Bậc 6 · Thần Thoại",
        _ => "Bậc 7 · Siêu Việt",
    }
}

pub fn tier_perks_vi(next_tier: u8, rarity: &str) -> Vec<String> {
    let rarity_norm = rarity.trim().to_ascii_lowercase();
    let mut perks = match next_tier {
        1 => vec![
            "Hiển thị thiết kế nguyên bản sắc nét trên hồ sơ và phòng học.".to_string(),
        ],
        2 => vec![
            "Mở khóa khung ánh kim phản quang sang trọng quanh thẻ vật phẩm.".to_string(),
            "Tăng độ sắc nét hào quang nền và hiệu ứng chuyển sắc nhẹ.".to_string(),
            "Gắn huy hiệu tiến hóa Bậc II trên trang cá nhân.".to_string(),
        ],
        3 => vec![
            "Kích hoạt hạt ánh sao quỹ đạo phản hồi theo chuyển động con trỏ.".to_string(),
            "Nâng cấp âm thanh tương tác đa tầng tinh tế khi trang bị và sử dụng.".to_string(),
            "Gắn huy hiệu tiến hóa Bậc III Tương Tác VIP trên bảng xếp hạng.".to_string(),
        ],
        _ => vec![
            "Khai mở vương miện hào quang Tối Thượng đa tầng cực quang.".to_string(),
            "Kích hoạt hiệu ứng bùng nổ pha lê độc bản khi nộp bài và đạt mốc mới.".to_string(),
            "Khẳng định đẳng cấp Bậc IV Tối Thượng trên toàn bộ cộng đồng học tập.".to_string(),
        ],
    };

    if next_tier >= 3 && matches!(rarity_norm.as_str(), "legendary" | "mythic" | "unique") {
        perks.push("Cộng hưởng sắc thái Kim Cương Tri Thức dành riêng cho vật phẩm bậc cao.".to_string());
    }
    perks
}

fn is_non_upgradeable_consumable(item_id: &str) -> bool {
    let id = item_id.trim().to_ascii_lowercase();
    id.starts_with("stone_") || id.starts_with("perk_")
}

/// Computes exact Evolution Tier upgrade cost (`1 -> 4`) in MLC + MLD (Kim Cương Tri Thức).
pub fn compute_upgrade_cost(item_id: &str, current_tier: u8, rarity: &str) -> UpgradeCostResult {
    let clean_id = item_id.trim().to_string();
    let clean_rarity = match rarity.trim().to_ascii_lowercase().as_str() {
        "rare" => "rare",
        "epic" => "epic",
        "legendary" => "legendary",
        "mythic" | "unique" => "mythic",
        _ => "common",
    }
    .to_string();

    if is_non_upgradeable_consumable(&clean_id) {
        return UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity,
            can_upgrade: false,
            current_tier: 1,
            next_tier: 1,
            max_tier: 1,
            cost_mlc: 0,
            cost_mld: 0,
            tier_label: "Vật phẩm Đặc quyền / Nguyên liệu".to_string(),
            current_tier_label: "Bậc 1 Nguyên Bản".to_string(),
            next_tier_label: "Không cần tiến hóa".to_string(),
            stone_item_id: None,
            perks_vi: vec!["Vật phẩm kích hoạt trực tiếp hoặc dùng làm nguyên liệu tiến hóa.".to_string()],
        };
    }

    let clamped = current_tier.clamp(1, MAX_EVOLUTION_TIER);
    let current_label = tier_label_vi(clamped).to_string();

    match clamped {
        1 => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: true,
            current_tier: 1,
            next_tier: 2,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 800,
            cost_mld: 0,
            tier_label: tier_label_vi(2).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(2).to_string(),
            stone_item_id: Some("stone_tier2_spark".to_string()),
            perks_vi: tier_perks_vi(2, &clean_rarity),
        },
        2 => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: true,
            current_tier: 2,
            next_tier: 3,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 2400,
            cost_mld: 10,
            tier_label: tier_label_vi(3).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(3).to_string(),
            stone_item_id: Some("stone_tier3_astral".to_string()),
            perks_vi: tier_perks_vi(3, &clean_rarity),
        },
        3 => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: true,
            current_tier: 3,
            next_tier: 4,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 6500,
            cost_mld: 35,
            tier_label: tier_label_vi(4).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(4).to_string(),
            stone_item_id: Some("stone_tier4_sovereign".to_string()),
            perks_vi: tier_perks_vi(4, &clean_rarity),
        },
        4 => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: true,
            current_tier: 4,
            next_tier: 5,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 16000,
            cost_mld: 95,
            tier_label: tier_label_vi(5).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(5).to_string(),
            stone_item_id: Some("stone_tier4_sovereign".to_string()),
            perks_vi: tier_perks_vi(4, &clean_rarity),
        },
        5 => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: true,
            current_tier: 5,
            next_tier: 6,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 38000,
            cost_mld: 240,
            tier_label: tier_label_vi(6).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(6).to_string(),
            stone_item_id: Some("stone_tier4_sovereign".to_string()),
            perks_vi: tier_perks_vi(4, &clean_rarity),
        },
        6 => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: true,
            current_tier: 6,
            next_tier: 7,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 85000,
            cost_mld: 520,
            tier_label: tier_label_vi(7).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(7).to_string(),
            stone_item_id: Some("stone_tier4_sovereign".to_string()),
            perks_vi: tier_perks_vi(4, &clean_rarity),
        },
        _ => UpgradeCostResult {
            item_id: clean_id,
            rarity: clean_rarity.clone(),
            can_upgrade: false,
            current_tier: MAX_EVOLUTION_TIER,
            next_tier: MAX_EVOLUTION_TIER,
            max_tier: MAX_EVOLUTION_TIER,
            cost_mlc: 0,
            cost_mld: 0,
            tier_label: tier_label_vi(7).to_string(),
            current_tier_label: current_label,
            next_tier_label: tier_label_vi(7).to_string(),
            stone_item_id: None,
            perks_vi: vec!["Vật phẩm đã đạt đỉnh cao Bậc 7 · Siêu Việt (SSS).".to_string()],
        },
    }
}

pub fn shop_compute_upgrade_cost_json_impl(
    item_id: &str,
    current_tier: u8,
    rarity: &str,
) -> String {
    let res = compute_upgrade_cost(item_id, current_tier, rarity);
    serde_json::to_string(&res).unwrap_or_else(|_| "{}".to_string())
}

/// Curated MLD Vault (`shop_section = "mld_vault"`) exclusive catalog:
/// - `mld_vault_exclusive` (8 Mythic VIP Pro exclusives)
/// - `upgrade_stones` (3 Evolution Tier stones)
/// - `study_perks` (4 MLD study perks)
pub fn default_mld_vault_items() -> Vec<MldVaultItem> {
    vec![
        // ── Độc bản Kho Kim Cương Tri Thức (MLD Exclusives) ──────────────
        MldVaultItem {
            id: "vault_aurora_sovereign".into(),
            name: "Cực Quang Hoàng Gia Độc Bản".into(),
            description: "Chủ đề cực quang 3 tầng ánh sao phương Bắc độc quyền Kho Kim Cương Tri Thức (MLD).".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3200,
            price_mld: 12,
            style: "galaxy".into(),
            fx_preset: "aurora".into(),
            max_tier: 4,
            colors: vec!["#061326".into(), "#10B981".into(), "#38BDF8".into()],
            vip_badge: Some("VIP Pro Độc Bản".into()),
            engine: "canvas2d".into(),
            sort_order: 1001,
        },
        MldVaultItem {
            id: "vault_phoenix_emperor".into(),
            name: "Phượng Hoàng Đế Vương".into(),
            description: "Hào quang đôi cánh lửa hoàng kim cùng tàn tro ánh sáng thăng hoa mỗi khi chinh phục điểm cao.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3500,
            price_mld: 14,
            style: "fire".into(),
            fx_preset: "phoenix".into(),
            max_tier: 4,
            colors: vec!["#450A0A".into(), "#F97316".into(), "#FDE047".into()],
            vip_badge: Some("Thần Thoại MLD".into()),
            engine: "canvas2d".into(),
            sort_order: 1002,
        },
        MldVaultItem {
            id: "vault_quantum_prism_frame".into(),
            name: "Khung Lăng Kính Lượng Tử".into(),
            description: "Khung ảnh đại diện pha lê đa diện khúc xạ ánh sáng quang phổ bốn bậc tiến hóa.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3000,
            price_mld: 10,
            style: "crystal".into(),
            fx_preset: "crystal_prism".into(),
            max_tier: 4,
            colors: vec!["#164E63".into(), "#67E8F9".into(), "#C084FC".into()],
            vip_badge: Some("VIP Pro Độc Bản".into()),
            engine: "svg".into(),
            sort_order: 1003,
        },
        MldVaultItem {
            id: "vault_diamond_crown_title".into(),
            name: "Vương Miện Kim Cương Tri Thức".into(),
            description: "Danh hiệu tối thượng tỏa ánh kim cương rực rỡ khẳng định vị thế dẫn đầu trên bảng xếp hạng.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3200,
            price_mld: 11,
            style: "classic".into(),
            fx_preset: "solar_eclipse".into(),
            max_tier: 4,
            colors: vec!["#0F172A".into(), "#F59E0B".into(), "#FEF08A".into()],
            vip_badge: Some("Đỉnh Cao Học Giả".into()),
            engine: "svg".into(),
            sort_order: 1004,
        },
        MldVaultItem {
            id: "vault_nebula_soundscape".into(),
            name: "Hòa Âm Tinh Vân Vô Cực".into(),
            description: "Bản hòa âm không gian đa tầng độc quyền kết hợp chòm sao ánh sáng giúp tập trung sâu dài giờ.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3000,
            price_mld: 9,
            style: "galaxy".into(),
            fx_preset: "neural_constellation".into(),
            max_tier: 4,
            colors: vec!["#1E1B4B".into(), "#818CF8".into(), "#22D3EE".into()],
            vip_badge: Some("Âm Thanh Độc Bản".into()),
            engine: "audio_stream".into(),
            sort_order: 1005,
        },
        MldVaultItem {
            id: "vault_vip_diamond_sfx".into(),
            name: "Bộ Âm Thanh Kim Cương VIP".into(),
            description: "Bộ hiệu ứng âm thanh pha lê kim cương riêng biệt cho từng thao tác, nâng cấp và cột mốc vinh danh.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3000,
            price_mld: 8,
            style: "crystal".into(),
            fx_preset: "crystal_prism".into(),
            max_tier: 4,
            colors: vec!["#0F172A".into(), "#38BDF8".into(), "#E879F9".into()],
            vip_badge: Some("Âm Thanh Độc Bản".into()),
            engine: "webaudio".into(),
            sort_order: 1006,
        },
        MldVaultItem {
            id: "vault_solar_eclipse_aura".into(),
            name: "Hào Quang Nhật Thực Tối Thượng".into(),
            description: "Vầng nhật hoa vàng đen uy nghiêm kèm vòng quỹ đạo xoay mượt mà chuẩn VIP Pro.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3600,
            price_mld: 15,
            style: "fire".into(),
            fx_preset: "solar_eclipse".into(),
            max_tier: 4,
            colors: vec!["#09090B".into(), "#D97706".into(), "#FDE047".into()],
            vip_badge: Some("Tuyệt Tác MLD".into()),
            engine: "canvas2d".into(),
            sort_order: 1007,
        },
        MldVaultItem {
            id: "vault_biolum_abyss_theme".into(),
            name: "Đại Dương Phát Quang Độc Bản".into(),
            description: "Sóng biển sâu phát sáng dịu mắt cùng ánh san hô lam ngọc giảm căng thẳng khi luyện đề.".into(),
            category: "mld_vault_exclusive".into(),
            rarity: "mythic".into(),
            price_mlc: 3100,
            price_mld: 10,
            style: "ocean".into(),
            fx_preset: "biolum_ocean".into(),
            max_tier: 4,
            colors: vec!["#041B2D".into(), "#0EA5E9".into(), "#2DD4BF".into()],
            vip_badge: Some("VIP Pro Độc Bản".into()),
            engine: "canvas2d".into(),
            sort_order: 1008,
        },
        // ── Đá Tiến Hóa (Upgrade Stones) ─────────────────────────────────
        MldVaultItem {
            id: "stone_tier2_spark".into(),
            name: "Đá Ánh Kim Bậc 2".into(),
            description: "Tinh thể kích hoạt tiến hóa vật phẩm từ Bậc 1 Nguyên Bản lên Bậc 2 Ánh Kim.".into(),
            category: "upgrade_stones".into(),
            rarity: "rare".into(),
            price_mlc: 350,
            price_mld: 2,
            style: "crystal".into(),
            fx_preset: "crystal_prism".into(),
            max_tier: 1,
            colors: vec!["#1E3A8A".into(), "#F59E0B".into(), "#FEF08A".into()],
            vip_badge: Some("Tiến Hóa Bậc 2".into()),
            engine: "svg".into(),
            sort_order: 1020,
        },
        MldVaultItem {
            id: "stone_tier3_astral".into(),
            name: "Đá Tinh Tú Bậc 3".into(),
            description: "Tinh thể ánh sao nâng cấp vật phẩm từ Bậc 2 lên Bậc 3 Tương Tác VIP sống động.".into(),
            category: "upgrade_stones".into(),
            rarity: "epic".into(),
            price_mlc: 800,
            price_mld: 5,
            style: "galaxy".into(),
            fx_preset: "aurora".into(),
            max_tier: 1,
            colors: vec!["#312E81".into(), "#A855F7".into(), "#38BDF8".into()],
            vip_badge: Some("Tiến Hóa Bậc 3".into()),
            engine: "svg".into(),
            sort_order: 1021,
        },
        MldVaultItem {
            id: "stone_tier4_sovereign".into(),
            name: "Đá Tối Thượng Bậc 4".into(),
            description: "Tinh thể kim cương huyền thoại mở khóa hào quang vương miện Bậc 4 Tối Thượng.".into(),
            category: "upgrade_stones".into(),
            rarity: "mythic".into(),
            price_mlc: 1800,
            price_mld: 12,
            style: "fire".into(),
            fx_preset: "solar_eclipse".into(),
            max_tier: 1,
            colors: vec!["#3B0764".into(), "#EC4899".into(), "#FDE047".into()],
            vip_badge: Some("Tiến Hóa Bậc 4".into()),
            engine: "svg".into(),
            sort_order: 1022,
        },
        // ── Đặc Quyền Học Tập (Study Perks — MLD) ────────────────────────
        MldVaultItem {
            id: "perk_streak_shield".into(),
            name: "Khiên Bảo Vệ Chuỗi".into(),
            description: "Tự động bảo vệ chuỗi ngày học liên tiếp khi bạn bận việc đột xuất không kịp điểm danh.".into(),
            category: "study_perks".into(),
            rarity: "rare".into(),
            price_mlc: 0,
            price_mld: 3,
            style: "classic".into(),
            fx_preset: "parchment_seal".into(),
            max_tier: 1,
            colors: vec!["#0F766E".into(), "#14B8A6".into(), "#FEF08A".into()],
            vip_badge: Some("3 MLD".into()),
            engine: "svg".into(),
            sort_order: 1040,
        },
        MldVaultItem {
            id: "perk_custom_title_fx".into(),
            name: "Hiệu Ứng Chữ Danh Hiệu".into(),
            description: "Mở khóa ánh kim chuyển sắc và hào quang nổi bật riêng cho danh hiệu hiển thị trên hồ sơ.".into(),
            category: "study_perks".into(),
            rarity: "epic".into(),
            price_mlc: 0,
            price_mld: 5,
            style: "galaxy".into(),
            fx_preset: "aurora".into(),
            max_tier: 1,
            colors: vec!["#4C1D95".into(), "#EC4899".into(), "#38BDF8".into()],
            vip_badge: Some("5 MLD".into()),
            engine: "svg".into(),
            sort_order: 1041,
        },
        MldVaultItem {
            id: "perk_vip_costudy_room".into(),
            name: "Đặc Quyền Phòng Tự Học VIP".into(),
            description: "Mở khóa không gian tự học tập trung VIP với bảng nhịp học, nhạc nền sâu và hiệu ứng tĩnh tâm.".into(),
            category: "study_perks".into(),
            rarity: "legendary".into(),
            price_mlc: 0,
            price_mld: 8,
            style: "cyberpunk".into(),
            fx_preset: "neural_constellation".into(),
            max_tier: 1,
            colors: vec!["#090D1F".into(), "#6366F1".into(), "#22D3EE".into()],
            vip_badge: Some("8 MLD".into()),
            engine: "svg".into(),
            sort_order: 1042,
        },
        MldVaultItem {
            id: "perk_exam_room_custom".into(),
            name: "Tùy Biến Phòng Thi Riêng".into(),
            description: "Cho phép phối hợp tự do chủ đề, đồng hồ đếm ngược và hiệu ứng phản hồi riêng cho phòng thi.".into(),
            category: "study_perks".into(),
            rarity: "epic".into(),
            price_mlc: 0,
            price_mld: 6,
            style: "minimal".into(),
            fx_preset: "zen_balance".into(),
            max_tier: 1,
            colors: vec!["#1E293B".into(), "#0EA5E9".into(), "#A7F3D0".into()],
            vip_badge: Some("6 MLD".into()),
            engine: "svg".into(),
            sort_order: 1043,
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evolution_tier_progression_costs_and_vault_items() {
        let t1 = compute_upgrade_cost("ava_hoc_gia_tre", 1, "common");
        assert!(t1.can_upgrade);
        assert_eq!(t1.next_tier, 2);
        assert_eq!(t1.cost_mlc, 800);
        assert_eq!(t1.cost_mld, 0);

        let t2 = compute_upgrade_cost("ava_hoc_gia_tre", 2, "epic");
        assert!(t2.can_upgrade);
        assert_eq!(t2.next_tier, 3);
        assert_eq!(t2.cost_mlc, 2400);
        assert_eq!(t2.cost_mld, 10);

        let t3 = compute_upgrade_cost("ava_hoc_gia_tre", 3, "mythic");
        assert!(t3.can_upgrade);
        assert_eq!(t3.next_tier, 4);
        assert_eq!(t3.cost_mlc, 6500);
        assert_eq!(t3.cost_mld, 35);

        let t4 = compute_upgrade_cost("ava_hoc_gia_tre", 4, "mythic");
        assert!(t4.can_upgrade);
        assert_eq!(t4.next_tier, 5);
        assert_eq!(t4.cost_mlc, 16000);
        assert_eq!(t4.cost_mld, 95);

        let t5 = compute_upgrade_cost("ava_hoc_gia_tre", 5, "mythic");
        assert!(t5.can_upgrade);
        assert_eq!(t5.next_tier, 6);
        assert_eq!(t5.cost_mlc, 38000);
        assert_eq!(t5.cost_mld, 240);

        let t6 = compute_upgrade_cost("ava_hoc_gia_tre", 6, "mythic");
        assert!(t6.can_upgrade);
        assert_eq!(t6.next_tier, 7);
        assert_eq!(t6.cost_mlc, 85000);
        assert_eq!(t6.cost_mld, 520);

        let t7 = compute_upgrade_cost("ava_hoc_gia_tre", 7, "mythic");
        assert!(!t7.can_upgrade);
        assert_eq!(t7.cost_mlc, 0);
        assert_eq!(t7.cost_mld, 0);

        let vault = default_mld_vault_items();
        assert!(vault.len() >= 13);
        for required_id in [
            "vault_aurora_sovereign",
            "vault_phoenix_emperor",
            "vault_quantum_prism_frame",
            "vault_diamond_crown_title",
            "vault_nebula_soundscape",
            "vault_vip_diamond_sfx",
            "stone_tier2_spark",
            "stone_tier3_astral",
            "stone_tier4_sovereign",
            "perk_streak_shield",
            "perk_custom_title_fx",
            "perk_vip_costudy_room",
            "perk_exam_room_custom",
        ] {
            assert!(vault.iter().any(|x| x.id == required_id), "missing vault item {required_id}");
        }
    }
}
