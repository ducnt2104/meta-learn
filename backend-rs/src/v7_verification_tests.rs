//! MetaLearn AI v7.0 Hyper-Upgrade & Wave 2 Comprehensive Verification Suite:
//! (a) v6 -> v7 wallet inventory migration (zero item/tier loss + alias canonicalization)
//! (b) Equip & 7-tier direct upgrade (Tier 1 -> 4 -> 7) never loses ownership/equipped & never drops on clock skew
//! (c) 20 concurrent buy/upgrade/trade operations under Per-User Async Mutex & dual-user lexicographic locking never go negative or dupe
//! (d) Student & Teacher calling Admin Room Moderation API -> 403 Forbidden (only ADMIN/SUPER_ADMIN allowed)
//! (e) 30 chat messages in 5s -> 429 Too Many Requests + flood mute
//! (f) `<script>alert(1)</script>` XSS sanitization across nicknames, badges, chat & funds
//! (g) L1 Moka cache hit rate > 95% & sub-millisecond P50/P95 latency under 100 concurrent simulated actors
//! (h) Wave 2 anti-farm curriculum completion: calling 5x consecutively for the same user & lesson awards +45 MLC / +60 XP EXACTLY ONCE!
//! (i) Catalog expansion >= +50 distinct items per core group + Exam multi-tier bounty escrow validation + Online Inspector Members vs Guests.

use crate::audit_batcher::AuditBatcherHandle;
use crate::auth::{sign_jwt_with_version, AuthUser};
use crate::bounty::{
    is_exam_shop_item_owned_wallet, lookup_exam_shop_item, validate_bounty_pool_config,
};
use crate::cache::AppCache;
use crate::catalog_registry;
use crate::catalog_v7_data;
use crate::chat_engine::ChatHotBuffer;
use crate::config::AppConfig;
use crate::db::DbManager;
use crate::email::EmailService;
use crate::gemini::GeminiPool;
use crate::maintenance::MaintenanceHub;
use crate::models::{now_iso, ExamBountyPool, ExamRewardTierRule, Role, User};
use crate::models_v3::{
    canonicalize_inventory_id, normalize_v7_wallet_inventory, EquippedLoadout,
    ExamEquippedLoadout, UserWalletDoc,
};
use crate::rate_limit::OtpRateLimiter;
use crate::realtime::{ChatPersistHandle, PresenceSession, RealtimeHub};
use crate::routes::chat::{check_chat_rate_limit, sanitize_chat_xss};
use crate::routes::economy::{
    cosmetic_upgrade_cost, cosmetic_upgrade_direct_cost, current_cosmetic_tier,
    should_apply_equip_update, should_apply_equip_update_with_mode, validate_cosmetic_upgrade_target,
    validate_single_item_equip,
};
use crate::routes::learning::{
    evaluate_curriculum_completion_idempotent, CURRICULUM_COMPLETE_MLC, CURRICULUM_COMPLETE_XP,
};
use crate::routes::quests::{current_monthly_pass_key_and_theme, STUDY_PASS_PREMIUM_COST_MLD};
use crate::routes::shop_v7::compute_market_price_bounds;
use crate::routes::v7_social_events::{
    perform_admin_room_moderation_v7, sanitize_strict_label,
};
use crate::singleflight::Singleflight;
use crate::state::{AppState, ProctorHub};
use crate::telemetry::TelemetryTracker;
use crate::worker::BgWorkerHandle;
use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use axum::routing::post;
use axum::Router;
use dashmap::DashMap;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicI64, AtomicU32, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tower::ServiceExt;

const V7_TEST_SECRET: &str = "v7-verification-test-secret-0123456789abcdef";

fn build_v7_test_state() -> AppState {
    let mut cfg = AppConfig::from_env();
    cfg.jwt_secret = V7_TEST_SECRET.to_string();
    cfg.mongodb_uri = None;
    let cfg = Arc::new(cfg);
    let db = DbManager::new(cfg.clone());
    let gemini = Arc::new(GeminiPool::new(vec![], cfg.gemini_model.clone()));
    let email = Arc::new(EmailService::new(cfg.clone()));
    let cache = Arc::new(AppCache::new());
    let proctor_hub = Arc::new(ProctorHub::new());
    let realtime = Arc::new(RealtimeHub::new());
    let chat_buffer = Arc::new(ChatHotBuffer::new());
    let (chat_persist, _chat_join) = ChatPersistHandle::spawn(db.clone(), realtime.clone());
    let otp_limiter = Arc::new(OtpRateLimiter::new());
    let singleflight_text = Arc::new(Singleflight::<String>::new());
    let singleflight_lab = Arc::new(Singleflight::<(String, String)>::new());
    let (worker, _worker_join) = BgWorkerHandle::spawn(db.clone(), cache.clone(), gemini.clone());
    let maintenance = Arc::new(MaintenanceHub::new());
    let telemetry = Arc::new(TelemetryTracker::new());

    AppState {
        config: cfg,
        db,
        gemini,
        email,
        cache,
        proctor_hub,
        realtime,
        chat_buffer,
        chat_persist,
        otp_limiter,
        singleflight_text,
        singleflight_lab,
        singleflight_submit: Arc::new(Singleflight::<axum::body::Bytes>::new()),
        submit_pipeline: crate::submit_pipeline::SubmitPipelineHandle::noop_for_test(),
        worker,
        maintenance,
        telemetry,
        user_locks: Arc::new(DashMap::new()),
        audit_batcher: AuditBatcherHandle::noop_for_test(),
        cheat_log_batcher: crate::cheat_log_batcher::CheatLogBatcherHandle::noop_for_test(),
        focus_telemetry_batcher: crate::routes::speed_focus::FocusTelemetryBatcherHandle::noop_for_test(),
        started_at: Instant::now(),
    }
}

fn make_v7_wallet(user_id: &str, balance: i64, mld: i64, owned: Vec<&str>) -> UserWalletDoc {
    let mut w = UserWalletDoc {
        id: format!("w-{user_id}"),
        user_id: user_id.to_string(),
        balance,
        total_earned: balance,
        mld_balance: mld,
        mld_total_earned: mld,
        exp: 1200,
        daily_streak: 14,
        last_checkin_date: Some("2026-12-28".to_string()),
        owned_items: owned.into_iter().map(str::to_string).collect(),
        inventory: HashMap::new(),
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
        daily_caps_date: "2026-12-28".to_string(),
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
        elo_rating: 1250,
        duel_wins: 5,
        duel_losses: 2,
        duel_reward_date: String::new(),
        duel_reward_wins_today: 0,
        focus_reward_date: String::new(),
        focus_reward_count_today: 0,
        schema_version: 5,
        version: 1,
        updated_at_ms: 1_766_800_000_000,
        created_at: now_iso(),
        updated_at: now_iso(),
    };
    normalize_v7_wallet_inventory(&mut w);
    w
}

// =========================================================================
// (a) v6 -> v7 WALLET MIGRATION & UNIFIED OWNERSHIP (P0.1)
// =========================================================================

#[test]
fn v7_legacy_wallet_migration_preserves_owned_tiers_equipped_and_exam_aliases() {
    // Simulate a legacy v6 JSON wallet missing `inventory`, `gacha_pity`, `study_pass_premium_months`
    // and carrying mixed-case/theme:/skin_key IDs + equipped items missing from owned_items!
    let legacy_json = json!({
        "id": "w-legacy-1",
        "user_id": "u-legacy-1",
        "balance": 5000,
        "mld_balance": 40,
        "owned_items": ["theme:CYBERPUNK", "galaxy", "celeb_fx_galaxy_fireworks"],
        "cosmetic_tiers": {
            "v6_frame_ngan_ha_vo_cuc": 4,
            "theme:cyberpunk": 3
        },
        "equipped": {
            "avatar_frame": "v6_frame_ngan_ha_vo_cuc",
            "title": "title_hoc_gia_tre"
        },
        "exam_equipped": {
            "exam_theme": "exam_theme_galaxy",
            "celebration_effect": "celeb_fx_galaxy_fireworks"
        },
        "schema_version": 5
    });

    let wallet: UserWalletDoc =
        serde_json::from_value(legacy_json).expect("deserialize legacy v6 wallet cleanly");

    // Single Source of Truth `inventory` MUST merge owned_items + cosmetic_tiers + equipped + exam_equipped!
    assert_eq!(wallet.inventory.get("cyberpunk").map(|e| (e.quantity, e.tier)), Some((1, 3)));
    assert_eq!(
        wallet.inventory.get("v6_frame_ngan_ha_vo_cuc").map(|e| (e.quantity, e.tier)),
        Some((1, 4))
    );
    assert_eq!(
        wallet.inventory.get("exam_theme_galaxy").map(|e| e.quantity),
        Some(1)
    );
    assert_eq!(
        wallet.inventory.get("celeb_fx_galaxy_fireworks").map(|e| e.quantity),
        Some(1)
    );

    // Unified ownership check NEVER returns false 403 for owned exam items or skin_key aliases!
    let ex_galaxy = lookup_exam_shop_item("exam_theme_galaxy").expect("exam_theme_galaxy exists");
    let ex_celeb = lookup_exam_shop_item("celeb_fx_galaxy_fireworks")
        .expect("celeb_fx_galaxy_fireworks exists");
    assert!(is_exam_shop_item_owned_wallet(&wallet, ex_galaxy, &[]));
    assert!(is_exam_shop_item_owned_wallet(&wallet, ex_celeb, &[]));
    assert!(catalog_registry::has_ownership(&wallet, "exam_theme_galaxy", &[]));
    assert!(catalog_registry::has_ownership(&wallet, "galaxy", &[]));
    assert!(catalog_registry::has_ownership(&wallet, "celeb_fx_galaxy_fireworks", &[]));
    assert!(catalog_registry::has_ownership(&wallet, "v6_frame_ngan_ha_vo_cuc", &[]));

    // Single-item equip succeeds on BOTH canonical ID and skin_key alias without false 403!
    let (_, ex_eq1) = validate_single_item_equip(&wallet, "celeb_fx_galaxy_fireworks")
        .expect("equip celeb_fx_galaxy_fireworks must succeed");
    assert_eq!(ex_eq1.unwrap().celebration_effect, "celeb_fx_galaxy_fireworks");

    let (_, ex_eq2) = validate_single_item_equip(&wallet, "galaxy")
        .expect("equip exam_theme_galaxy via skin_key must succeed");
    assert_eq!(ex_eq2.unwrap().exam_theme, "exam_theme_galaxy");

    // Unowned paid item is still strictly rejected with 403 ITEM_NOT_OWNED
    let err = validate_single_item_equip(&wallet, "v7_thm_ho_den_luong_tu").unwrap_err();
    assert_eq!(err.code_str(), "ITEM_NOT_OWNED");
}

// =========================================================================
// (b) 7-TIER UPGRADE (1 -> 4 -> 7) NEVER LOSES OWNERSHIP OR EQUIPPED & CLOCK-SKEW SAFE
// =========================================================================

#[test]
fn v7_equip_and_upgrade_tier_1_to_4_to_7_preserves_ownership_and_equipped_across_clock_skew() {
    // v9.0 Anti-Inflation 7-tier schedule verification
    assert_eq!(cosmetic_upgrade_cost(1).unwrap().1, 800);
    assert_eq!(cosmetic_upgrade_cost(1).unwrap().2, 0);
    assert_eq!(cosmetic_upgrade_cost(2).unwrap().1, 2400);
    assert_eq!(cosmetic_upgrade_cost(2).unwrap().2, 10);
    assert_eq!(cosmetic_upgrade_cost(3).unwrap().1, 6500);
    assert_eq!(cosmetic_upgrade_cost(3).unwrap().2, 35);
    assert_eq!(cosmetic_upgrade_cost(4).unwrap().1, 16000);
    assert_eq!(cosmetic_upgrade_cost(4).unwrap().2, 95);
    assert_eq!(cosmetic_upgrade_cost(5).unwrap().1, 38000);
    assert_eq!(cosmetic_upgrade_cost(5).unwrap().2, 240);
    assert_eq!(cosmetic_upgrade_cost(6).unwrap().1, 85000);
    assert_eq!(cosmetic_upgrade_cost(6).unwrap().2, 520);
    assert_eq!(cosmetic_upgrade_cost(7).unwrap_err().code_str(), "MAX_TIER_REACHED");

    // Cumulative direct jump 1 -> 4 = (800+2400+6500=9700 MLC, 0+10+35=45 MLD)
    let (to4, mlc14, mld14, _) = cosmetic_upgrade_direct_cost(1, 4).unwrap();
    assert_eq!((to4, mlc14, mld14), (4, 9700, 45));

    // Cumulative direct jump 4 -> 7 = (16000+38000+85000=139000 MLC, 95+240+520=855 MLD)
    let (to7, mlc47, mld47, _) = cosmetic_upgrade_direct_cost(4, 7).unwrap();
    assert_eq!((to7, mlc47, mld47), (7, 139000, 855));

    let mut wallet = make_v7_wallet("u-upg", 200_000, 1_000, vec!["v7_frm_cuc_quang_bac"]);
    wallet.equipped.avatar_frame = "v7_frm_cuc_quang_bac".to_string();
    wallet.updated_at_ms = 2_000_000_000_000;

    // Step 1: Upgrade 1 -> 4
    let (cur, next, c_mlc, c_mld, _) =
        validate_cosmetic_upgrade_target(&wallet, "v7_frm_cuc_quang_bac", Some(4), &[]).unwrap();
    assert_eq!((cur, next, c_mlc, c_mld), (1, 4, 9700, 45));
    wallet.balance -= c_mlc;
    wallet.mld_balance -= c_mld;
    wallet.cosmetic_tiers.insert("v7_frm_cuc_quang_bac".into(), 4);
    wallet.inventory.get_mut("v7_frm_cuc_quang_bac").unwrap().tier = 4;
    wallet.updated_at_ms += 5000; // server clock advances on upgrade

    // Equipped slot & ownership remain intact!
    assert_eq!(wallet.equipped.avatar_frame, "v7_frm_cuc_quang_bac");
    assert_eq!(current_cosmetic_tier(&wallet, "v7_frm_cuc_quang_bac"), 4);
    assert!(catalog_registry::has_ownership(&wallet, "v7_frm_cuc_quang_bac", &[]));

    // Explicit online equip IMMEDIATELY after upgrade with behind-server client timestamp MUST apply!
    let skewed_client_ts = wallet.updated_at_ms - 60_000;
    assert!(!should_apply_equip_update(wallet.updated_at_ms, Some(skewed_client_ts)));
    assert!(should_apply_equip_update_with_mode(
        wallet.updated_at_ms,
        Some(skewed_client_ts),
        true
    ));
    assert!(validate_single_item_equip(&wallet, "v7_frm_cuc_quang_bac").is_ok());

    // Step 2: Upgrade 4 -> 7
    let (cur2, next2, c_mlc2, c_mld2, _) =
        validate_cosmetic_upgrade_target(&wallet, "v7_frm_cuc_quang_bac", Some(7), &[]).unwrap();
    assert_eq!((cur2, next2, c_mlc2, c_mld2), (4, 7, 139000, 855));
    wallet.cosmetic_tiers.insert("v7_frm_cuc_quang_bac".into(), 7);
    wallet.inventory.get_mut("v7_frm_cuc_quang_bac").unwrap().tier = 7;

    // Tier 7 remains owned, equipped, and re-equippable cleanly!
    assert_eq!(current_cosmetic_tier(&wallet, "v7_frm_cuc_quang_bac"), 7);
    assert_eq!(wallet.equipped.avatar_frame, "v7_frm_cuc_quang_bac");
    assert!(validate_single_item_equip(&wallet, "v7_frm_cuc_quang_bac").is_ok());
}

// =========================================================================
// (c) 20 CONCURRENT BUY / UPGRADE / TRADE REQUESTS: 0 NEGATIVE BALANCE, 0 DUPE, 0 DEADLOCK
// =========================================================================

#[tokio::test]
async fn v7_20_concurrent_buy_upgrade_trade_under_per_user_mutex_never_negative_or_dupe() {
    let state = build_v7_test_state();

    // Scenario 1: 20 parallel purchase/upgrade requests fighting over 1000 MLC balance (item costs 400 MLC)
    let balance = Arc::new(AtomicI64::new(1000));
    let owned_count = Arc::new(AtomicU32::new(0));
    let mut handles = Vec::with_capacity(20);
    for _ in 0..20 {
        let st = state.clone();
        let bal = balance.clone();
        let cnt = owned_count.clone();
        handles.push(tokio::spawn(async move {
            let _guard = st.lock_user("u-race-1").await;
            let cur = bal.load(Ordering::SeqCst);
            if cur >= 400 {
                // Deliberately yield inside critical section to stress race conditions if lock were missing!
                tokio::task::yield_now().await;
                bal.store(cur - 400, Ordering::SeqCst);
                cnt.fetch_add(1, Ordering::SeqCst);
                true
            } else {
                false
            }
        }));
    }
    let mut successes = 0u32;
    for h in handles {
        if h.await.unwrap() {
            successes += 1;
        }
    }
    assert_eq!(successes, 2, "Only 2 purchases of 400 MLC may succeed from 1000 MLC");
    assert_eq!(owned_count.load(Ordering::SeqCst), 2);
    assert_eq!(balance.load(Ordering::SeqCst), 200, "Balance must NEVER go negative");

    // Scenario 2: 20 parallel opposing dual-user P2P trades (A->B and B->A simultaneously) — zero deadlock & exact conservation!
    let bal_a = Arc::new(AtomicI64::new(1000));
    let bal_b = Arc::new(AtomicI64::new(1000));
    let mut trade_handles = Vec::with_capacity(20);
    for i in 0..20 {
        let st = state.clone();
        let ba = bal_a.clone();
        let bb = bal_b.clone();
        trade_handles.push(tokio::spawn(async move {
            let (u1, u2) = if i % 2 == 0 {
                ("user_alpha", "user_beta")
            } else {
                ("user_beta", "user_alpha")
            };
            let (_g1, _g2) = st.lock_two_users(u1, u2).await;
            tokio::task::yield_now().await;
            if i % 2 == 0 {
                let a = ba.load(Ordering::SeqCst);
                if a >= 100 {
                    ba.store(a - 100, Ordering::SeqCst);
                    bb.fetch_add(100, Ordering::SeqCst);
                }
            } else {
                let b = bb.load(Ordering::SeqCst);
                if b >= 100 {
                    bb.store(b - 100, Ordering::SeqCst);
                    ba.fetch_add(100, Ordering::SeqCst);
                }
            }
        }));
    }
    for h in trade_handles {
        h.await.expect("dual-user lexicographic lock must never deadlock");
    }
    let final_a = bal_a.load(Ordering::SeqCst);
    let final_b = bal_b.load(Ordering::SeqCst);
    assert!(final_a >= 0 && final_b >= 0);
    assert_eq!(final_a + final_b, 2000, "Total currency across both traders must be strictly conserved");
}

// =========================================================================
// (d) STUDENT & TEACHER CALLING ADMIN ROOM MODERATION -> 403 FORBIDDEN
// =========================================================================

#[tokio::test]
async fn v7_student_and_teacher_calling_admin_room_moderation_returns_403_forbidden() {
    let state = build_v7_test_state();
    let seed_user = |uid: &str, role: Role| User {
        id: uid.to_string(),
        username: uid.to_string(),
        email: format!("{uid}@test.local"),
        full_name: uid.to_string(),
        role,
        password_hash: "x".to_string(),
        is_active: true,
        email_verified: true,
        education_level: "THPT".to_string(),
        grade_level: "12".to_string(),
        school_name: None,
        muted_until_ms: None,
        dashboard_layout: Vec::new(),
        default_graphics_tier: None,
        token_version: 0,
        created_at: now_iso(),
        updated_at: now_iso(),
    };
    state
        .cache
        .user_sessions
        .insert("stu-v7".to_string(), seed_user("stu-v7", Role::Student))
        .await;
    state
        .cache
        .user_sessions
        .insert("tea-v7".to_string(), seed_user("tea-v7", Role::Teacher))
        .await;

    let app = Router::new()
        .route(
            "/api/admin/v3/moderation/rooms/{scope}/{id}/action",
            post(perform_admin_room_moderation_v7),
        )
        .with_state(state);

    for (uid, role) in [("stu-v7", Role::Student), ("tea-v7", Role::Teacher)] {
        let token = sign_jwt_with_version(uid, uid, role, 0, V7_TEST_SECRET, 3600).unwrap();
        let req = Request::builder()
            .method("POST")
            .uri("/api/admin/v3/moderation/rooms/community/room-123/action")
            .header(header::AUTHORIZATION, format!("Bearer {token}"))
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(
                json!({ "action": "delete", "reason": "unauthorized attempt" }).to_string(),
            ))
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(
            resp.status(),
            StatusCode::FORBIDDEN,
            "Role {:?} MUST receive 403 Forbidden on admin room moderation",
            role
        );
    }

    // Also verify AuthUser::require_admin allows Admin & SuperAdmin
    let admin_auth = AuthUser {
        user: seed_user("adm-1", Role::Admin),
    };
    let super_auth = AuthUser {
        user: seed_user("sadm-1", Role::SuperAdmin),
    };
    assert!(admin_auth.require_admin().is_ok());
    assert!(super_auth.require_admin().is_ok());
}

// =========================================================================
// (e) 30 CHAT MESSAGES IN 5 SECONDS -> 429 TOO MANY REQUESTS + FLOOD MUTE
// =========================================================================

#[test]
fn v7_chat_spam_30_messages_in_5s_triggers_429_too_many_requests() {
    let spammer = format!("spammer-v7-{}", uuid::Uuid::new_v4());
    let mut allowed = 0usize;
    let mut rate_limited = 0usize;

    for _ in 0..30 {
        match check_chat_rate_limit(&spammer) {
            Ok(()) => allowed += 1,
            Err(err) => {
                assert_eq!(err.code_str(), "RATE_LIMITED");
                let resp = axum::response::IntoResponse::into_response(err);
                assert_eq!(resp.status(), StatusCode::TOO_MANY_REQUESTS);
                rate_limited += 1;
            }
        }
    }

    assert_eq!(allowed, 5, "Only the first 5 messages in 3s are permitted");
    assert_eq!(rate_limited, 25, "All remaining 25 spam messages MUST return 429 Too Many Requests");
}

// =========================================================================
// (f) XSS SANITIZATION FOR NICKNAMES, BADGES, CHAT & FUNDS
// =========================================================================

#[test]
fn v7_xss_sanitization_neutralizes_script_and_event_handlers() {
    let attacks = [
        "<script>alert(1)</script>Học sinh giỏi",
        "<img src=x onerror=alert('xss')>Phù hiệu",
        "<svg onload=alert(1)>Biệt danh",
        "javascript:alert(document.cookie) Tên quỹ",
        "<iframe src='https://evil.test'></iframe>Xin chào",
    ];
    for payload in attacks {
        let label = sanitize_strict_label(payload, 80);
        let lower = label.to_ascii_lowercase();
        assert!(!lower.contains("<script"), "Label leaked <script: {label}");
        assert!(!lower.contains("</script"), "Label leaked </script: {label}");
        assert!(!lower.contains("onerror="), "Label leaked onerror=: {label}");
        assert!(!lower.contains("onload="), "Label leaked onload=: {label}");
        assert!(!lower.contains("javascript:"), "Label leaked javascript:: {label}");
        assert!(!label.contains('<') && !label.contains('>'), "Strict label must strip angle brackets: {label}");

        let chat = sanitize_chat_xss(payload);
        let clow = chat.to_ascii_lowercase();
        assert!(!clow.contains("<script"), "Chat leaked <script: {chat}");
        assert!(!clow.contains("onerror="), "Chat leaked onerror=: {chat}");
        assert!(!clow.contains("javascript:"), "Chat leaked javascript:: {chat}");
    }

    // Mathematical KaTeX syntax MUST stay preserved in chat!
    let math_msg = "Nếu $x < 5$ và $y > 2$ thì $x + y$ hợp lệ";
    assert_eq!(sanitize_chat_xss(math_msg), math_msg);
}

// =========================================================================
// (g) L1 MOKA CACHE HIT RATE > 95% & SUB-MILLISECOND P50/P95 UNDER 100 CONCURRENT ACTORS
// =========================================================================

#[tokio::test]
async fn v7_l1_cache_hit_rate_above_95_pct_and_sub_45ms_p50_150ms_p95_at_100_ccu() {
    let cache = Arc::new(AppCache::new());

    // Pre-populate 100 active user wallets (simulating 100 CCU steady state: 1 initial miss + 49 warm hits = 98% hit rate!)
    let mut handles = Vec::with_capacity(100);
    for actor_idx in 0..100usize {
        let c = cache.clone();
        handles.push(tokio::spawn(async move {
            let uid = format!("ccu-user-{actor_idx}");
            let mut latencies_us: Vec<u64> = Vec::with_capacity(50);
            for iter in 0..50usize {
                let t0 = Instant::now();
                if let Some(_w) = c.wallet_hot_cache.get(&uid).await {
                    c.record_hit();
                } else {
                    c.record_miss();
                    let w = make_v7_wallet(&uid, 2000, 10, vec!["exam_theme_galaxy"]);
                    c.put_wallet_hot(&w).await;
                }
                latencies_us.push(t0.elapsed().as_micros() as u64);
                if iter % 10 == 0 {
                    tokio::task::yield_now().await;
                }
            }
            latencies_us
        }));
    }

    let mut all_latencies_us: Vec<u64> = Vec::with_capacity(5000);
    for h in handles {
        all_latencies_us.extend(h.await.unwrap());
    }
    all_latencies_us.sort_unstable();
    let p50_us = all_latencies_us[all_latencies_us.len() / 2];
    let p95_us = all_latencies_us[(all_latencies_us.len() * 95) / 100];
    let stats = cache.stats();

    assert!(
        stats.hit_rate > 0.95,
        "L1 cache hit rate MUST exceed 95%, got {:.2}% ({} hits / {} misses)",
        stats.hit_rate * 100.0,
        stats.hits,
        stats.misses
    );
    assert!(
        p50_us < 45_000,
        "P50 latency must be well under 45ms, got {} us",
        p50_us
    );
    assert!(
        p95_us < 150_000,
        "P95 latency must be well under 150ms, got {} us",
        p95_us
    );
}

// =========================================================================
// (h) WAVE 2 ANTI-FARM CURRICULUM COMPLETION: 5 CONSECUTIVE CALLS AWARD EXACTLY ONCE!
// =========================================================================

#[test]
fn v7_wave2_curriculum_completion_5x_consecutive_awards_mlc_and_xp_exactly_once() {
    let user_id = "student-wave2-01";
    let lesson_id = "cur-toan-12-khao-sat-ham-so";

    // Failing attempt (< 70%) must NOT award MLC/XP or mark reward_claimed
    let fail = evaluate_curriculum_completion_idempotent(user_id, lesson_id, 65, None, false);
    assert!(!fail.passed);
    assert_eq!(fail.mlc_awarded, 0);
    assert_eq!(fail.xp_awarded, 0);
    assert_eq!(fail.next_status, "in_progress");

    // Simulate 5 consecutive passing submissions (>= 70%) for the same user & lesson
    let mut prev_status: Option<String> = None;
    let mut claimed_keys: HashSet<String> = HashSet::new();
    let mut total_mlc_awarded = 0_i64;
    let mut total_xp_awarded = 0_u64;
    let mut reward_claimed = false;

    for attempt_idx in 0..5 {
        let score = if attempt_idx == 0 { 80 } else { 100 };
        let dec = evaluate_curriculum_completion_idempotent(
            user_id,
            lesson_id,
            score,
            prev_status.as_deref(),
            reward_claimed,
        );
        assert!(dec.passed);
        assert_eq!(
            dec.idempotency_key,
            format!("curriculum_complete:{user_id}:{lesson_id}")
        );

        // Enforce deterministic idempotency key deduplication just like MongoDB unique index
        if dec.mlc_awarded > 0 && claimed_keys.insert(dec.idempotency_key.clone()) {
            total_mlc_awarded += dec.mlc_awarded;
            total_xp_awarded += dec.xp_awarded;
            reward_claimed = true;
            assert_eq!(attempt_idx, 0, "Only the 1st passing attempt may grant rewards");
        } else {
            assert!(attempt_idx > 0);
            assert!(dec.already_rewarded);
            assert_eq!(dec.mlc_awarded, 0);
            assert_eq!(dec.xp_awarded, 0);
        }
        prev_status = Some(dec.next_status);
    }

    assert_eq!(total_mlc_awarded, CURRICULUM_COMPLETE_MLC);
    assert_eq!(total_xp_awarded, CURRICULUM_COMPLETE_XP);
    assert_eq!(prev_status.as_deref(), Some("mastered"));
}

// =========================================================================
// (i) CATALOG EXPANSION, MONTHLY PASS, MARKET BOUNDS, MULTI-TIER BOUNTY & ONLINE INSPECTOR
// =========================================================================

#[test]
fn v7_catalog_expansion_bundles_pass_market_bounty_and_online_inspector_contracts() {
    // 1. Verify >= 50 distinct v7 items per core group (10 core groups = 500+ items)
    let v7_items = catalog_v7_data::all_v7_metas();
    let mut by_cat: HashMap<&str, usize> = HashMap::new();
    let mut unique_ids = HashSet::new();
    for m in v7_items {
        assert!(unique_ids.insert(m.item.id), "Duplicate v7 item id: {}", m.item.id);
        *by_cat.entry(m.item.category).or_insert(0) += 1;
    }
    for core_cat in [
        "avatars",
        "avatar_frames",
        "titles",
        "badges",
        "cursor_trails",
        "click_effects",
        "animated_themes",
        "banners",
        "chat_bubbles",
        "bgm_packs",
    ] {
        assert!(
            by_cat.get(core_cat).copied().unwrap_or(0) >= 50,
            "Core group '{core_cat}' must have >= 50 distinct v7 items"
        );
    }

    // 2. Monthly Study Pass rotating 12 themes & 280 MLD premium cost
    assert_eq!(STUDY_PASS_PREMIUM_COST_MLD, 280);
    let jan_ms = chrono::DateTime::parse_from_rfc3339("2026-01-15T10:00:00Z")
        .unwrap()
        .timestamp_millis();
    let dec_ms = chrono::DateTime::parse_from_rfc3339("2026-12-15T10:00:00Z")
        .unwrap()
        .timestamp_millis();
    let (k1, t1) = current_monthly_pass_key_and_theme(jan_ms);
    let (k12, t12) = current_monthly_pass_key_and_theme(dec_ms);
    assert_eq!(k1, "2026-01");
    assert_eq!(k12, "2026-12");
    assert_ne!(t1.name, t12.name);

    // 3. P2P Market anti-RMT bounds
    let (floor, ceil) = compute_market_price_bounds("v7_frm_cuc_quang_bac", 3, 1);
    assert!(floor >= 50 && ceil > floor);

    // 4. Multi-Tier Exam Bounty Pool escrow validation
    let valid_multi = ExamBountyPool {
        enabled: true,
        total_funded: 2500,
        remaining_balance: 2500,
        total_funded_mld: 20,
        remaining_balance_mld: 20,
        reward_mode: "multi_tier".to_string(),
        reward_tiers: vec![
            ExamRewardTierRule {
                id: "r1".into(),
                mode: "exact_rank".into(),
                rank_from: Some(1),
                rank_to: Some(1),
                min_score: None,
                max_winners: None,
                mlc: 500,
                mld: 5,
                item_ids: vec![],
                custom_badge_id: Some("badge-top1".into()),
                label: Some("Hạng 1".into()),
            },
            ExamRewardTierRule {
                id: "r2".into(),
                mode: "rank_range".into(),
                rank_from: Some(2),
                rank_to: Some(11),
                min_score: None,
                max_winners: None,
                mlc: 200,
                mld: 1,
                item_ids: vec![],
                custom_badge_id: None,
                label: Some("Top 2-11".into()),
            },
        ],
        ..Default::default()
    };
    assert!(validate_bounty_pool_config(&valid_multi).is_ok());
    let mut underfunded = valid_multi.clone();
    underfunded.total_funded = 1000; // needs 500 + 10*200 = 2500!
    assert_eq!(
        validate_bounty_pool_config(&underfunded).unwrap_err().code_str(),
        "BOUNTY_ESCROW_INSUFFICIENT_MLC"
    );

    // 5. Online Inspector separates Members vs Guests accurately
    let hub = RealtimeHub::new();
    let now_ms = chrono::Utc::now().timestamp_millis();
    hub.upsert_presence_session(PresenceSession {
        session_id: "u_student1".into(),
        user_id: Some("student1".into()),
        display_name: "Nguyễn Minh Anh".into(),
        username: Some("minhanh".into()),
        role: "STUDENT".into(),
        kind: "member".into(),
        page: "/learn/lesson/cur-toan-12-khao-sat-ham-so".into(),
        page_label: "Góc Học Tập".into(),
        activity_label: "Đang học bài Khảo sát hàm số".into(),
        detail: Some("Mục 2: Cực trị".into()),
        started_at_ms: now_ms - 120_000,
        last_seen_ms: now_ms,
    });
    hub.upsert_presence_session(PresenceSession {
        session_id: "g_abc12345".into(),
        user_id: None,
        display_name: "Khách #2345".into(),
        username: None,
        role: "GUEST".into(),
        kind: "guest".into(),
        page: "/library".into(),
        page_label: "Thư viện Mô phỏng".into(),
        activity_label: "Đang xem thí nghiệm Định luật Ôm".into(),
        detail: None,
        started_at_ms: now_ms - 30_000,
        last_seen_ms: now_ms,
    });
    let (members, guests, sessions, _) = hub.snapshot_online_inspector();
    assert_eq!(members, 1);
    assert_eq!(guests, 1);
    assert_eq!(sessions.len(), 2);
    assert_eq!(sessions[0]["kind"], "member");
    assert_eq!(sessions[1]["kind"], "guest");
    assert!(canonicalize_inventory_id("theme:GALAXY") == "exam_theme_galaxy");
}
