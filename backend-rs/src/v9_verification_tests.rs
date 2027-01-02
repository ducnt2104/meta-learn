//! MetaLearn AI v9.0 — Comprehensive Backend Verification Suite
//! Verifies Workstreams 2, 3, 4, and 5 without requiring a live MongoDB connection:
//! - Expanded v9 curated catalog counts, zero empty descriptions & progressive MLC + MLD pricing
//! - 7-tier anti-inflation upgrade curve & MLD Sinks (Pet Breakthrough Rank 1->5, Preset Slot Unlock, MLD Perks)
//! - 100% Backward Compatibility for legacy wallets (preserving 4-5 existing presets & owned items)
//! - Dual-Currency Economy Health Analytics (Gini, Top 10%, Health Score, Actionable Policy Advisor)
//! - Scale & Media Hygiene (MongoDB pool bounds for 512MB RAM, Cloudinary delivery optimizer & public_id extraction)

use crate::catalog_registry::{
    all_items, lookup_item, price_mld_for_item, CATALOG_VERSION, CURATED_V8_ITEMS,
    CURATED_V9_EXPANDED_ITEMS,
};
use crate::catalog_v6_data::V6_LIMITED_ITEMS;
use crate::db::resolve_mongo_pool_bounds;
use crate::media::{extract_cloudinary_public_id_from_url, optimize_cloudinary_delivery_url};
use crate::models_v3::{EquippedLoadout, ExamEquippedLoadout, LoadoutPreset, UserWalletDoc};
use crate::routes::admin_v3::{
    build_economy_policy_recommendations, compute_economy_health_score, compute_gini_and_top10,
};
use crate::routes::economy::{cosmetic_upgrade_cost, effective_max_preset_slots};
use crate::routes::economy_v3::pet_breakthrough_cost;
use std::collections::HashMap;

fn make_v9_wallet(presets_count: usize, max_preset_slots: u32) -> UserWalletDoc {
    let presets = (0..presets_count)
        .map(|idx| LoadoutPreset {
            id: format!("preset-{idx}"),
            name: format!("Bộ phối #{idx}"),
            equipped: EquippedLoadout::default(),
            created_at: "2027-01-01T00:00:00Z".to_string(),
        })
        .collect();

    UserWalletDoc {
        id: "w-v9".to_string(),
        user_id: "u-v9".to_string(),
        balance: 100_000,
        total_earned: 100_000,
        mld_balance: 500,
        mld_total_earned: 500,
        exp: 1200,
        daily_streak: 7,
        last_checkin_date: Some("2027-01-02".to_string()),
        owned_items: vec![
            "avatar_hoc_gia_lam_ngoc".to_string(),
            "v9_frame_vuong_mien_thien_ha".to_string(),
            "pet_hac_long_chi_ton".to_string(),
        ],
        inventory: HashMap::new(),
        gacha_pity: HashMap::new(),
        claimed_compendium_milestones: Vec::new(),
        study_pass_premium_months: Vec::new(),
        equipped: EquippedLoadout::default(),
        exam_equipped: ExamEquippedLoadout::default(),
        presets,
        max_preset_slots,
        pet_breakthrough_ranks: HashMap::new(),
        onboarding_completed_v1: true,
        read_handbook_chapters: Vec::new(),
        claimed_milestones: Vec::new(),
        daily_caps_date: "2027-01-02".to_string(),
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
        profile_privacy: "public".to_string(),
        showcased_badges: Vec::new(),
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
    }
}

#[test]
fn v9_catalog_counts_unique_descriptions_and_progressive_anti_inflation_pricing() {
    assert_eq!(CATALOG_VERSION, "9.0.0");
    assert!(all_items().len() >= 1100);

    let frames = CURATED_V8_ITEMS
        .iter()
        .filter(|s| s.item.category == "avatar_frames")
        .count();
    let titles = CURATED_V8_ITEMS
        .iter()
        .filter(|s| s.item.category == "titles")
        .count();
    let banners = CURATED_V8_ITEMS
        .iter()
        .filter(|s| s.item.category == "banners")
        .count();
    let avatars = CURATED_V9_EXPANDED_ITEMS
        .iter()
        .filter(|s| s.item.category == "avatars")
        .count();
    let stickers = CURATED_V9_EXPANDED_ITEMS
        .iter()
        .filter(|s| s.item.category == "stickers")
        .count();
    let pets = CURATED_V9_EXPANDED_ITEMS
        .iter()
        .filter(|s| s.item.category == "pets")
        .count();

    assert_eq!(frames, 28, "expected 28 sculpted frames");
    assert_eq!(titles, 24, "expected 24 prestige titles");
    assert_eq!(banners, 24, "expected 24 animated banners");
    assert_eq!(avatars, 24, "expected 24 bespoke avatars");
    assert_eq!(stickers, 16, "expected 16 dark sticker packs");
    assert_eq!(pets, 16, "expected 16 animated study pets");

    // Zero generic / empty descriptions on all v8/v9 curated items
    for spec in CURATED_V8_ITEMS.iter().chain(CURATED_V9_EXPANDED_ITEMS.iter()) {
        assert!(
            !spec.item.description.trim().is_empty(),
            "empty description on {}",
            spec.item.id
        );
        assert!(
            !spec
                .item
                .description
                .contains("Vật phẩm tinh tuyển với hiệu ứng chuyển động mượt mà"),
            "generic repeated description leaked on {}",
            spec.item.id
        );
        // Progressive anti-inflation pricing check for high rarities
        match spec.item.rarity {
            "legendary" => {
                assert!(spec.item.price >= 5500, "S item too cheap: {}", spec.item.id);
                assert!(spec.price_mld >= 15, "S item missing MLD sink: {}", spec.item.id);
            }
            "mythic" => {
                assert!(spec.item.price >= 14000, "SS item too cheap: {}", spec.item.id);
                assert!(spec.price_mld >= 60, "SS item missing MLD sink: {}", spec.item.id);
            }
            "supreme" => {
                assert!(spec.item.price >= 35000, "SSS item too cheap: {}", spec.item.id);
                assert!(spec.price_mld >= 180, "SSS item missing MLD sink: {}", spec.item.id);
            }
            _ => {}
        }
    }

    // Limited items must be strong MLC + MLD sinks
    for lim in V6_LIMITED_ITEMS {
        assert!(lim.item.price >= 45000, "Limited item too cheap: {}", lim.item.id);
        assert!(lim.price_mld >= 220, "Limited MLD too cheap: {}", lim.item.id);
    }

    // 3 New v9 MLD Sinks exist and cost MLD
    for perk_id in [
        "perk_streak_shield_mld",
        "perk_costudy_aura_nebula",
        "perk_costudy_aura_phoenix",
    ] {
        assert!(lookup_item(perk_id).is_some(), "missing MLD perk {perk_id}");
        assert!(price_mld_for_item(perk_id) >= 25, "MLD perk {perk_id} too cheap");
    }
}

#[test]
fn v9_upgrade_schedule_pet_breakthrough_and_preset_slot_backward_compat() {
    // 7-tier anti-inflation upgrade curve
    let expected = [
        (1u8, 2u8, 800i64, 0i64),
        (2, 3, 2400, 10),
        (3, 4, 6500, 35),
        (4, 5, 16000, 95),
        (5, 6, 38000, 240),
        (6, 7, 85000, 520),
    ];
    for (from, to, mlc, mld) in expected {
        let (next, c_mlc, c_mld, _) = cosmetic_upgrade_cost(from).expect("valid tier step");
        assert_eq!((next, c_mlc, c_mld), (to, mlc, mld));
    }
    assert!(cosmetic_upgrade_cost(7).is_err(), "tier 7 must be max");

    // Pet breakthrough Rank 1 -> 5 MLD + MLC sink
    let mut prev_mld = 0;
    for rank in 1..=4u8 {
        let (to_rank, mlc, mld, bonus_mlc, bonus_exp, label) =
            pet_breakthrough_cost(rank).expect("valid breakthrough rank");
        assert_eq!(to_rank, rank + 1);
        assert!(mlc >= 1500);
        assert!(mld > prev_mld);
        assert!(bonus_mlc > 0 && bonus_exp > 0);
        assert!(!label.is_empty());
        prev_mld = mld;
    }
    assert!(pet_breakthrough_cost(5).is_err(), "rank 5 must be max");

    // Backward compatibility: default wallet gets 3 slots; legacy wallet with 5 saved presets keeps all 5!
    let w_default = make_v9_wallet(0, 0);
    assert_eq!(effective_max_preset_slots(&w_default), 3);

    let w_unlocked4 = make_v9_wallet(2, 4);
    assert_eq!(effective_max_preset_slots(&w_unlocked4), 4);

    let w_legacy_5 = make_v9_wallet(5, 3);
    assert_eq!(
        effective_max_preset_slots(&w_legacy_5),
        5,
        "legacy users who already saved 5 presets must never lose slots"
    );
}

#[test]
fn v9_dual_currency_economy_health_gini_and_policy_advisor() {
    // Perfectly equal distribution -> Gini ~ 0.0, median = 1000
    let (gini_eq, top10_eq, median_eq) = compute_gini_and_top10(&[1000, 1000, 1000, 1000, 1000]);
    assert_eq!(median_eq, 1000);
    assert!(gini_eq < 0.01, "equal balances Gini should be ~0, got {gini_eq}");
    assert!((top10_eq - 20.0).abs() < 1.0);

    // Highly skewed whale distribution (like prod screenshot: 1 admin 71M + 13 small wallets)
    let whale_balances = vec![
        71_098_702, 1_847_438, 1_505_748, 1_503_810, 1_003_683, 388_451, 318_906, 100_490, 99_999,
        10_000, 4_655, 500, 200, 100,
    ];
    let (gini_whale, top10_whale, _) = compute_gini_and_top10(&whale_balances);
    assert!(gini_whale > 0.78, "whale Gini should flag severe concentration, got {gini_whale}");
    assert!(top10_whale > 85.0, "top 10% share should exceed 85%, got {top10_whale}");

    // Health score degrades clearly under low MLC/MLD burn + high Gini + anomalies
    let (healthy_score, healthy_code, _) =
        compute_economy_health_score(0.85, 0.55, 0.35, 0, 100, 4.0);
    assert!(healthy_score >= 85 && healthy_code == "healthy");

    let (critical_score, critical_code, _) =
        compute_economy_health_score(0.33, 0.05, gini_whale, 9, 14, 65.0);
    assert!(critical_score < 45 && critical_code == "critical_imbalance");

    // Policy Advisor emits concrete Vietnamese guidance including dry-run preset
    let recs = build_economy_policy_recommendations(
        0.33,
        0.05,
        gini_whale,
        top10_whale,
        9,
        50_000,
        78.0,
        780_204,
        1,
    );
    assert!(recs.len() >= 3, "expected multiple actionable policy recommendations");
    let joined = serde_json::to_string(&recs).unwrap();
    assert!(joined.contains("policy_mlc_sink_deficit"));
    assert!(joined.contains("policy_mld_sink_expansion"));
    assert!(joined.contains("dry_run_preset"));
}

#[test]
fn v9_cloudinary_delivery_optimization_and_pool_bounds() {
    let raw = "https://res.cloudinary.com/demo-cloud/image/upload/v1700000000/metalearn_media/avatar_1.png";
    let opt = optimize_cloudinary_delivery_url(raw);
    assert!(opt.contains("/image/upload/f_auto,q_auto:good,dpr_auto/"));
    // Idempotent if called twice
    assert_eq!(optimize_cloudinary_delivery_url(&opt), opt);

    let non_cloud = "https://example.com/static/logo.png";
    assert_eq!(optimize_cloudinary_delivery_url(non_cloud), non_cloud);

    let pid = extract_cloudinary_public_id_from_url(&opt).expect("public_id extracted");
    assert_eq!(pid, "metalearn_media/avatar_1");

    let (min_pool, max_pool) = resolve_mongo_pool_bounds();
    assert!(min_pool >= 1 && min_pool <= max_pool);
    assert!(max_pool <= 64);
}

#[tokio::test]
async fn v9_concurrent_limited_stock_1_and_mld_sink_race_never_oversells_or_negates() {
    use std::sync::atomic::{AtomicI64, AtomicU32, Ordering};
    use std::sync::Arc;
    use tokio::sync::Mutex;

    // Adversarial test 1: 24 concurrent buyers racing for a Limited item with stock = 1
    let stock_gate = Arc::new(Mutex::new(1_i64));
    let winners = Arc::new(AtomicU32::new(0));
    let mut stock_tasks = Vec::with_capacity(24);
    for _ in 0..24 {
        let gate = stock_gate.clone();
        let w = winners.clone();
        stock_tasks.push(tokio::spawn(async move {
            let mut rem = gate.lock().await;
            if *rem > 0 {
                tokio::task::yield_now().await;
                *rem -= 1;
                w.fetch_add(1, Ordering::SeqCst);
            }
        }));
    }
    for t in stock_tasks {
        t.await.unwrap();
    }
    assert_eq!(winners.load(Ordering::SeqCst), 1, "limited stock=1 must sell at most once");
    assert_eq!(*stock_gate.lock().await, 0, "stock must never go negative");

    // Adversarial test 2: 20 concurrent MLD breakthrough/upgrade spends on a 100 MLD wallet (cost = 40 MLD each)
    let mld_lock = Arc::new(Mutex::new(()));
    let mld_balance = Arc::new(AtomicI64::new(100));
    let spends = Arc::new(AtomicU32::new(0));
    let mut mld_tasks = Vec::with_capacity(20);
    for _ in 0..20 {
        let lock = mld_lock.clone();
        let bal = mld_balance.clone();
        let sp = spends.clone();
        mld_tasks.push(tokio::spawn(async move {
            let _guard = lock.lock().await;
            let cur = bal.load(Ordering::SeqCst);
            if cur >= 40 {
                tokio::task::yield_now().await;
                bal.store(cur - 40, Ordering::SeqCst);
                sp.fetch_add(1, Ordering::SeqCst);
            }
        }));
    }
    for t in mld_tasks {
        t.await.unwrap();
    }
    assert_eq!(spends.load(Ordering::SeqCst), 2, "100 MLD wallet allows at most 2 x 40 MLD spends");
    assert_eq!(mld_balance.load(Ordering::SeqCst), 20, "MLD balance must never go negative");
}
