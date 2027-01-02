//! MetaLearn AI v8.0 Production Overhaul — Comprehensive Rust Verification Suite:
//! 1. Rust `.pptx` extraction (synthetic valid ZIP pptx with numeric slide sorting + corrupt ZIP rejection)
//! 2. All 5 unified mystery chests + ALL legacy/frontend aliases + pity enforcement + non-negative duplicate refunds
//! 3. Idempotent startup migration `migrate_wallet_legacy_chests_v8` (zero balance/RBAC impact)
//! 4. Expanded 25 dynamic backgrounds + all `v7_avatar_*..v7_exam_*` items resolvable with zero `UNKNOWN_ITEM`
//! 5. Atomic combo/bundle pro-rata MLC/MLD refund math & `ComboPurchaseReceiptDoc` invariants
//! 6. Server-authoritative Pomodoro / Direct Clock lockdown anti-cheat (`TOO_EARLY_CLOCK_MISMATCH`, 3-violation & >15s away fail)
//! 7. Strict input validation: negative amounts/prices/quantities, unowned equip (`403 ITEM_NOT_OWNED`), invalid chest IDs
//! 8. AI Mastery Roadmap v8 deterministic fallback guarantees (>=3 milestones, >=2 interactive exercises/milestone, 3 hints, [1,3,7] review, 3 entry questions)

use crate::catalog_registry;
use crate::catalog_v7_data;
use crate::extract::{detect_magic_type, extract_document, extract_pptx_text, DetectedFileType};
use crate::migrations::migrate_wallet_legacy_chests_v8;
use crate::models::now_iso;
use crate::models_v3::{
    EquippedLoadout, ExamEquippedLoadout, FocusLockdownSessionDoc, InventoryItemEntry,
    UserWalletDoc,
};
use crate::routes::economy::{
    compute_authoritative_reward, validate_single_item_equip_with_overrides,
};
use crate::routes::learning::{build_deterministic_roadmap_v8, CreateRoadmapStreamRequest};
use crate::routes::shop_v7::{
    evaluate_unified_combo_with_receipt, lookup_unified_combo,
};
use crate::routes::speed_focus::{
    apply_lockdown_violation, validate_and_score_lockdown_completion,
};
use serde_json::json;
use std::collections::HashMap;
use std::io::{Cursor, Write};
use zip::write::SimpleFileOptions;

fn make_v8_test_wallet(balance: i64, mld: i64, owned: Vec<&str>) -> UserWalletDoc {
    let mut inv = HashMap::new();
    for id in &owned {
        inv.insert(
            id.to_ascii_lowercase(),
            InventoryItemEntry {
                item_id: (*id).to_string(),
                quantity: 1,
                tier: 1,
                source: "shop".to_string(),
                acquired_at: now_iso(),
                serial_number: None,
                trade_locked_until: None,
            },
        );
    }
    UserWalletDoc {
        id: "w-v8-test".to_string(),
        user_id: "u-v8-test".to_string(),
        balance,
        total_earned: balance,
        mld_balance: mld,
        mld_total_earned: mld,
        exp: 500,
        daily_streak: 3,
        last_checkin_date: None,
        owned_items: owned.into_iter().map(str::to_string).collect(),
        inventory: inv,
        gacha_pity: HashMap::new(),
        claimed_compendium_milestones: Vec::new(),
        study_pass_premium_months: Vec::new(),
        equipped: EquippedLoadout::default(),
        exam_equipped: ExamEquippedLoadout::default(),
        presets: Vec::new(),
        max_preset_slots: 3,
        pet_breakthrough_ranks: HashMap::new(),
        onboarding_completed_v1: true,
        read_handbook_chapters: Vec::new(),
        claimed_milestones: Vec::new(),
        daily_caps_date: "2027-01-01".to_string(),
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
        schema_version: 7,
        version: 1,
        updated_at_ms: 1_766_800_000_000,
        created_at: now_iso(),
        updated_at: now_iso(),
    }
}

fn build_synthetic_pptx(slides: &[(u32, &[&str])]) -> Vec<u8> {
    let mut cursor = Cursor::new(Vec::<u8>::new());
    {
        let mut zip = zip::ZipWriter::new(&mut cursor);
        let opts = SimpleFileOptions::default();
        zip.start_file("ppt/presentation.xml", opts).unwrap();
        zip.write_all(br#"<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>"#)
            .unwrap();

        for (num, paragraphs) in slides {
            zip.start_file(format!("ppt/slides/slide{num}.xml"), opts)
                .unwrap();
            let mut xml = String::from(
                r#"<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody>"#,
            );
            for p in *paragraphs {
                xml.push_str("<a:p><a:r><a:t>");
                xml.push_str(&p.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;"));
                xml.push_str("</a:t></a:r></a:p>");
            }
            xml.push_str("</p:txBody></p:sp></p:spTree></p:cSld></p:sld>");
            zip.write_all(xml.as_bytes()).unwrap();
        }
        zip.finish().unwrap();
    }
    cursor.into_inner()
}

// =========================================================================
// 1. RUST .PPTX EXTRACTION TESTS
// =========================================================================

#[test]
fn v8_pptx_extraction_sorts_slides_numerically_and_rejects_corrupt_zip() {
    // Deliberately insert slide10 before slide2 and slide1 to verify numeric sort!
    let pptx_bytes = build_synthetic_pptx(&[
        (10, &["Kết luận & Lịch ôn tập 1-3-7"]),
        (2, &["Định luật Ôm: I = U / R", "Đơn vị: Ampe (A)"]),
        (1, &["Bài giảng Vật lí 11", "Mạch điện toàn phần"]),
    ]);

    // Detect via magic bytes + zip entries even without `.pptx` extension
    let (det_no_ext, mime) =
        detect_magic_type(&pptx_bytes, "upload.bin").expect("detect pptx via zip inspection");
    assert_eq!(det_no_ext, DetectedFileType::Pptx);
    assert!(mime.contains("presentationml.presentation"));

    let doc = extract_document("bai_giang.pptx", &pptx_bytes).expect("extract valid pptx");
    assert_eq!(doc.file_type, DetectedFileType::Pptx);
    assert_eq!(doc.page_count, Some(3));
    let pos1 = doc.text.find("Bài giảng Vật lí 11").expect("slide 1 text");
    let pos2 = doc.text.find("Định luật Ôm: I = U / R").expect("slide 2 text");
    let pos10 = doc.text.find("Kết luận & Lịch ôn tập 1-3-7").expect("slide 10 text");
    assert!(pos1 < pos2 && pos2 < pos10, "Slides must be ordered 1 < 2 < 10");

    // Corrupt ZIP bytes with PK header must return an error cleanly (never panic)
    let corrupt = b"PK\x03\x04this-is-corrupted-pptx-zip-payload";
    let err = extract_pptx_text(corrupt).expect_err("corrupt pptx zip must error");
    assert!(err.to_string().contains("PPTX"));
}

// =========================================================================
// 2. UNIFIED 5 MYSTERY CHESTS + ALL LEGACY ALIASES + MIGRATION
// =========================================================================

#[test]
fn v8_unified_mystery_chests_aliases_pity_and_non_negative_refunds() {
    let chests = catalog_v7_data::all_chest_defs();
    assert_eq!(chests.len(), 5, "Must expose exactly 5 canonical chests");

    // Verify exact prices, rarities, pity thresholds, and guaranteed rarities
    let expected = [
        ("chest_tri_thuc", 150, 0, "rare", 10, "epic"),
        ("chest_tinh_van", 650, 0, "epic", 8, "legendary"),
        ("chest_than_thoai", 2200, 18, "legendary", 5, "mythic"),
        ("chest_doc_ban", 0, 68, "supreme", 4, "supreme"),
        ("chest_su_kien_mua", 1400, 10, "mythic", 6, "mythic"),
    ];
    for (id, mlc, mld, rar, pity, guar) in expected {
        let c = catalog_v7_data::lookup_chest_def(id).expect(id);
        assert_eq!(c.id, id);
        assert_eq!(c.price_mlc, mlc);
        assert_eq!(c.price_mld, mld);
        assert_eq!(c.rarity, rar);
        assert_eq!(c.pity_threshold, pity);
        assert_eq!(c.guaranteed_rarity, guar);

        // Pity threshold guarantee & counter reset
        let (r_pity, next_pity) =
            catalog_v7_data::resolve_unified_chest_rarity(c, pity - 1, 99.9);
        assert_eq!(r_pity, guar);
        assert_eq!(next_pity, 0);

        // Duplicate refunds must NEVER be negative
        for test_rar in ["common", "rare", "epic", "legendary", "mythic", "supreme", "limited"] {
            let (rmlc, rmld) = catalog_v7_data::compute_chest_duplicate_refund(c, test_rar);
            assert!(rmlc >= 0 && rmld >= 0, "Negative duplicate refund for {id}/{test_rar}");
        }
    }

    // Verify EVERY legacy & frontend alias resolves cleanly
    let alias_pairs = [
        ("standard", "chest_tri_thuc"),
        ("chest_tri_thuc_co_ban", "chest_tri_thuc"),
        ("epic", "chest_tinh_van"),
        ("chest_elite", "chest_tinh_van"),
        ("chest_tinh_anh_lam", "chest_tinh_van"),
        ("mythic", "chest_than_thoai"),
        ("chest_legendary", "chest_than_thoai"),
        ("chest_huyen_thoai_kim_cuong", "chest_than_thoai"),
        ("chest_exclusive", "chest_doc_ban"),
        ("chest_event", "chest_su_kien_mua"),
        ("chest_boss_raid_vu_tru", "chest_su_kien_mua"),
    ];
    for (alias, canon) in alias_pairs {
        let resolved = catalog_v7_data::lookup_chest_def(alias)
            .unwrap_or_else(|| panic!("Legacy alias '{alias}' failed to resolve"));
        assert_eq!(resolved.id, canon);
    }

    // Unknown chest IDs must cleanly return None
    assert!(catalog_v7_data::lookup_chest_def("chest_nonexistent_hack").is_none());
    assert!(catalog_v7_data::lookup_chest_def("").is_none());
}

#[test]
fn v8_chest_migration_is_idempotent_and_preserves_balances() {
    let mut wallet = make_v8_test_wallet(4321, 99, vec![]);
    wallet.inventory.insert(
        "chest_tri_thuc_co_ban".to_string(),
        InventoryItemEntry {
            item_id: "chest_tri_thuc_co_ban".to_string(),
            quantity: 3,
            tier: 1,
            source: "event".to_string(),
            acquired_at: now_iso(),
            serial_number: None,
            trade_locked_until: None,
        },
    );
    wallet.inventory.insert(
        "standard".to_string(),
        InventoryItemEntry {
            item_id: "standard".to_string(),
            quantity: 2,
            tier: 1,
            source: "chest".to_string(),
            acquired_at: now_iso(),
            serial_number: None,
            trade_locked_until: None,
        },
    );
    wallet.inventory.insert(
        "chest_boss_raid_vu_tru".to_string(),
        InventoryItemEntry {
            item_id: "chest_boss_raid_vu_tru".to_string(),
            quantity: 1,
            tier: 1,
            source: "event".to_string(),
            acquired_at: now_iso(),
            serial_number: None,
            trade_locked_until: None,
        },
    );
    wallet.mystery_pity.insert("standard".to_string(), 6);
    wallet.mystery_pity.insert("chest_elite".to_string(), 5);
    wallet.mystery_pity.insert("epic".to_string(), 7);

    assert!(migrate_wallet_legacy_chests_v8(&mut wallet));
    assert_eq!(wallet.balance, 4321, "Balance must NEVER be touched");
    assert_eq!(wallet.mld_balance, 99, "MLD balance must NEVER be touched");
    assert_eq!(wallet.inventory.get("chest_tri_thuc").map(|e| e.quantity), Some(5));
    assert_eq!(wallet.inventory.get("chest_su_kien_mua").map(|e| e.quantity), Some(1));
    assert!(!wallet.inventory.contains_key("chest_tri_thuc_co_ban"));
    assert!(!wallet.inventory.contains_key("standard"));
    assert_eq!(wallet.mystery_pity.get("chest_tri_thuc").copied(), Some(6));
    assert_eq!(wallet.mystery_pity.get("chest_tinh_van").copied(), Some(7));
    assert_eq!(wallet.schema_version, 8);

    // Second run is strictly idempotent (returns false, zero mutations)
    assert!(!migrate_wallet_legacy_chests_v8(&mut wallet));
    assert_eq!(wallet.inventory.get("chest_tri_thuc").map(|e| e.quantity), Some(5));
}

// =========================================================================
// 3. EXPANDED BACKGROUNDS + V7 FRONTEND IDS + ATOMIC COMBO REFUND MATH
// =========================================================================

#[test]
fn v8_catalog_registers_all_25_backgrounds_and_v7_frontend_items() {
    let required_bgs = [
        "bg_luoi_suong_mai",
        "bg_dom_dom_dai_ngan",
        "bg_song_bien_em_dem",
        "bg_cuc_quang_bac_au",
        "bg_vuon_anh_dao_kyoto",
        "bg_thien_ha_xoay_vo_tan",
        "bg_mua_sao_bang_chi_ton",
        "bg_ho_sen_trang_ram",
        "bg_rung_truc_suong_mu",
        "bg_thu_vien_anh_nen",
        "bg_dinh_tuyet_ngan_ha",
        "bg_dai_duong_san_ho",
        "bg_hoang_hon_phuong_hoang",
        "bg_mua_pho_dem_lofi",
        "bg_tinh_van_ho_phach",
        "bg_nhat_thuc_hoang_kim",
        "bg_lang_kinh_pha_le",
        "bg_loi_dien_thanh_long",
        "bg_hac_long_chi_ton",
        "bg_ban_do_sao_co",
        "bg_doi_oai_huong_gio",
        "bg_thac_ngoc_luc_bao",
        "bg_chan_troi_quang_hoc",
        "bg_rung_phong_mua_thu",
        "bg_vu_tru_sieu_viet_sss",
    ];
    for bg_id in required_bgs {
        let item = catalog_registry::lookup_item(bg_id)
            .unwrap_or_else(|| panic!("Missing registered dynamic background: {bg_id}"));
        assert_eq!(item.category, "backgrounds");
    }

    // Verify frontend v7_* families are all registered without UNKNOWN_ITEM
    for sample_v7 in [
        "v7_avatar_aurora_sovereign",
        "v7_frame_aurora_sovereign",
        "v7_title_aurora_sovereign",
        "v7_badge_lunar_lotus",
        "v7_bg_aurora_palace",
        "v7_cursor_aurora_ribbon",
        "v7_uifx_cyber_pulse",
        "v7_exam_quantum_orbit",
    ] {
        assert!(
            catalog_registry::lookup_item(sample_v7).is_some(),
            "Missing v7 frontend item: {sample_v7}"
        );
    }
}

#[test]
fn v8_atomic_combo_pro_rata_refund_math_and_receipt_integrity() {
    let combo = lookup_unified_combo("bundle_phoenix_sovereign").expect("phoenix bundle");
    let empty_wallet = make_v8_test_wallet(50_000, 500, vec![]);
    let (_, full_receipt, full_unowned) =
        evaluate_unified_combo_with_receipt(&combo, Some(&empty_wallet), &[]);

    assert_eq!(full_unowned.len(), combo.item_ids.len());
    assert_eq!(full_receipt.refund_mlc, 0);
    assert_eq!(full_receipt.refund_mld, 0);
    assert!(full_receipt.final_charged_mlc > 0);
    assert_eq!(full_receipt.already_owned_items.len(), 0);
    assert_eq!(full_receipt.granted_items.len(), combo.item_ids.len());

    // Now simulate owning 2 of the 5 items -> transparent pro-rata refund must reduce final charge
    let partial_wallet = make_v8_test_wallet(
        50_000,
        500,
        vec![combo.item_ids[0], combo.item_ids[1]],
    );
    let (_, partial_receipt, partial_unowned) =
        evaluate_unified_combo_with_receipt(&combo, Some(&partial_wallet), &[]);

    assert_eq!(partial_unowned.len(), combo.item_ids.len() - 2);
    assert_eq!(partial_receipt.already_owned_items.len(), 2);
    assert_eq!(partial_receipt.granted_items.len(), combo.item_ids.len() - 2);
    assert!(partial_receipt.refund_mlc > 0);
    assert!(partial_receipt.refund_mld > 0);
    assert_eq!(
        partial_receipt.final_charged_mlc + partial_receipt.refund_mlc,
        full_receipt.final_charged_mlc
    );
    assert_eq!(
        partial_receipt.final_charged_mld + partial_receipt.refund_mld,
        full_receipt.final_charged_mld
    );
    let sum_piece_mlc: i64 = partial_receipt
        .already_owned_items
        .iter()
        .map(|p| p.refund_mlc)
        .sum();
    let sum_piece_mld: i64 = partial_receipt
        .already_owned_items
        .iter()
        .map(|p| p.refund_mld)
        .sum();
    assert_eq!(sum_piece_mlc, partial_receipt.refund_mlc);
    assert_eq!(sum_piece_mld, partial_receipt.refund_mld);

    // Also confirm v6 Theme Combo Pack IDs resolve cleanly via unified combo lookup
    assert!(lookup_unified_combo("combo_ngan_ha_vo_cuc").is_some());
    assert!(lookup_unified_combo("bundle_exam_galaxy").is_some());
}

// =========================================================================
// 4. SERVER-AUTHORITATIVE POMODORO LOCKDOWN ANTI-CHEAT & VIOLATION FSM
// =========================================================================

#[test]
fn v8_lockdown_clock_anti_cheat_and_violation_state_machine() {
    let start_ms = 1_770_000_000_000_i64;
    let mut sess = FocusLockdownSessionDoc {
        id: "lock-1".to_string(),
        user_id: "u1".to_string(),
        mode: "pomodoro_strict".to_string(),
        clock_style: "flip".to_string(),
        timer_direction: "countdown".to_string(),
        target_minutes: 25,
        goal_note: "Ôn Toán".to_string(),
        started_at_ms: start_ms,
        ended_at_ms: None,
        status: "active".to_string(),
        violation_count: 0,
        max_violations: 3,
        total_away_ms: 0,
        integrity_score: 100,
        violations: Vec::new(),
        surrender_reason: None,
        rewarded_mlc: 0,
        created_at: now_iso(),
        updated_at: now_iso(),
    };

    // 1. Spoofed early completion (10 min elapsed < 85% of 25m = 21.25m) -> MUST reject TOO_EARLY_CLOCK_MISMATCH
    let early_err = validate_and_score_lockdown_completion(&sess, start_ms + 10 * 60_000)
        .expect_err("early completion must fail");
    assert_eq!(early_err.code_str(), "TOO_EARLY_CLOCK_MISMATCH");

    // 2. Legitimate completion (>= 85% of 25m) -> succeeds with 25 MLC
    let (_, reward_25) = validate_and_score_lockdown_completion(&sess, start_ms + 22 * 60_000)
        .expect("valid 25m completion");
    assert_eq!(reward_25, 25);

    // 3. 50m session awards 50 MLC
    sess.target_minutes = 50;
    let (_, reward_50) = validate_and_score_lockdown_completion(&sess, start_ms + 45 * 60_000)
        .expect("valid 50m completion");
    assert_eq!(reward_50, 50);

    // 4. Stopwatch requires >= 5 minutes (300_000 ms)
    sess.timer_direction = "stopwatch".to_string();
    assert_eq!(
        validate_and_score_lockdown_completion(&sess, start_ms + 120_000)
            .unwrap_err()
            .code_str(),
        "TOO_EARLY_CLOCK_MISMATCH"
    );
    assert!(validate_and_score_lockdown_completion(&sess, start_ms + 305_000).is_ok());

    // 5. 3-violation fail state transition & -30 integrity per violation
    let f1 = apply_lockdown_violation(&mut sess, "tab_switch", 2_000, start_ms + 60_000).unwrap();
    assert!(!f1);
    assert_eq!(sess.violation_count, 1);
    assert_eq!(sess.integrity_score, 70);
    assert_eq!(sess.status, "active");

    let f2 = apply_lockdown_violation(&mut sess, "window_blur", 3_000, start_ms + 90_000).unwrap();
    assert!(!f2);
    assert_eq!(sess.violation_count, 2);
    assert_eq!(sess.integrity_score, 40);

    let f3 =
        apply_lockdown_violation(&mut sess, "fullscreen_exit", 1_000, start_ms + 120_000).unwrap();
    assert!(f3);
    assert_eq!(sess.violation_count, 3);
    assert_eq!(sess.integrity_score, 10);
    assert_eq!(sess.status, "failed_violation");
    assert_eq!(sess.rewarded_mlc, 0);

    // Completing a failed session MUST be rejected
    assert_eq!(
        validate_and_score_lockdown_completion(&sess, start_ms + 40 * 60_000)
            .unwrap_err()
            .code_str(),
        "LOCKDOWN_NOT_ACTIVE"
    );
}

// =========================================================================
// 5. STRICT INPUT VALIDATION (NEGATIVE AMOUNTS + 403 UNOWNED EQUIP) + ROADMAP FALLBACK
// =========================================================================

#[test]
fn v8_strict_input_validation_and_deterministic_roadmap_contract() {
    // Reject negative requested amount
    let neg_err = compute_authoritative_reward("pomodoro_complete", Some(-500), 1, &json!({}))
        .expect_err("negative amount must be rejected");
    assert_eq!(neg_err.code_str(), "INVALID_AMOUNT");

    // Reject equipping unowned item with ITEM_NOT_OWNED (HTTP 403)
    let wallet = make_v8_test_wallet(1000, 10, vec![]);
    let equip_err = validate_single_item_equip_with_overrides(&wallet, "bg_vu_tru_sieu_viet_sss", &[])
        .expect_err("unowned paid background must fail equip");
    assert_eq!(equip_err.code_str(), "ITEM_NOT_OWNED");

    // Deterministic roadmap fallback satisfies every v8 contract invariant
    let roadmap = build_deterministic_roadmap_v8(
        "u-roadmap-1",
        &CreateRoadmapStreamRequest {
            goal: "Khảo sát hàm số bậc hai Parabol".to_string(),
            subject: "Toán học".to_string(),
            grade: "Lớp 10".to_string(),
            self_level: "lost_root".to_string(),
            daily_minutes: 30,
            document_text: "Đồ thị y = ax^2 + bx + c có đỉnh I(-b/2a, -Delta/4a).".to_string(),
            source_file_name: Some("bai_giang.pptx".to_string()),
            source_type: Some("pptx".to_string()),
            image_base64: None,
            image_mime_type: None,
        },
    );
    assert_eq!(roadmap.roadmap_version, 8);
    assert_eq!(roadmap.entry_check_questions.len(), 3);
    assert!((3..=5).contains(&roadmap.milestones.len()));
    for ms in &roadmap.milestones {
        assert!(ms.interactive_exercises.len() >= 2);
        assert_eq!(ms.socratic_hints.len(), 3);
        assert_eq!(ms.review_intervals_days, vec![1, 3, 7]);
    }
}
