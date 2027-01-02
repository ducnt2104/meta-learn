//! MetaLearn AI v5.0 Comprehensive Backend Verification Suite:
//! 1. Hard Maintenance Mode Middleware (503 for Guest/Student/Teacher/Moderator, 200 for Admin/SuperAdmin,
//!    always-allowed paths, active-exam grace window, scope filtering, SSE live hub & subscriber tracking).
//! 2. MLG -> MLD backward-compatible deserialization aliases & Zero-Data-Loss idempotent migration transforms.
//! 3. Evolution Tier 1 -> 4 Tối Thượng cost schedule, 400/402 rejections, 13 MLD Vault items,
//!    monthly `perk_streak_shield` 3/month cap, and live Admin `ShopItemOverrideDoc` merge.
//! 4. Per-(IP + User ID) Token-Bucket rate limiter blocking spam bursts on `/submit`, `/shop/purchase`,
//!    `/economy/upgrade-cosmetic`, `/giftcodes/redeem`, `/auth/login` with HTTP 429 + `Retry-After`.
//! 5. Live Telemetry P50/P95 calculation, RSS MB reader, sanitized GeminiPool snapshot, and AppCache hit-rate.
//! 6. Pure in-memory 50-question A50 exam grading benchmark (`< 5ms`) + compact v5 answer payload expansion.

use crate::auth::sign_jwt_with_version;
use crate::bounty::mld_reward_for_verified_exam_rank;
use crate::cache::AppCache;
use crate::catalog_registry;
use crate::chat_engine::ChatHotBuffer;
use crate::config::AppConfig;
use crate::db::DbManager;
use crate::email::EmailService;
use crate::gemini::GeminiPool;
use crate::maintenance::{
    maintenance_guard_middleware, MaintenanceConfig, MaintenanceHub,
};
use crate::migrations::{
    transform_reward_ledger_mlg_to_mld, transform_rewards_mlg_to_mld, transform_wallet_mlg_to_mld,
};
use crate::models::{
    now_iso, AttemptSnapshot, CognitiveLevel, ExamMode, ExamSection, QuestionSnapshot,
    QuestionType, ReviewPolicy, Role, ScoringRule, TrueFalseSubItem, User,
};
use crate::models_v3::{
    EquippedLoadout, ExamEquippedLoadout, ProfileSnapshotDoc, RewardBundle, RewardLedgerDoc,
    ShopItemOverrideDoc, UserWalletDoc,
};
use crate::rate_limit::{rate_limit_middleware, RateLimiter};
use crate::realtime::{ChatPersistHandle, RealtimeHub};
use crate::routes::admin_v2::AdminUserResourcesRequest;
use crate::routes::economy::{
    cosmetic_upgrade_cost, utc7_month_from_ms, validate_cosmetic_upgrade,
    validate_unified_shop_purchase_with_overrides, UnifiedPurchaseValidation,
};
use crate::routes::exams::expand_compact_answers;
use crate::scoring::grade_snapshot;
use crate::singleflight::Singleflight;
use crate::state::{AppState, ProctorHub};
use crate::telemetry::{
    compute_latency_snapshot, read_process_rss_mb, telemetry_middleware, TelemetryTracker,
};
use crate::worker::BgWorkerHandle;
use axum::body::{to_bytes, Body};
use axum::http::{header, Request, StatusCode};
use axum::middleware;
use axum::routing::{get, post};
use axum::{Json, Router};
use mongodb::bson::doc;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;
use tower::ServiceExt;

const TEST_JWT_SECRET: &str = "metalearn-v5-test-secret-super-secure-2026-key";

fn build_test_app_state() -> AppState {
    let mut cfg = AppConfig::from_env();
    cfg.jwt_secret = TEST_JWT_SECRET.to_string();
    cfg.mongodb_uri = None; // offline unit-test harness (never dials network)
    let cfg = Arc::new(cfg);

    let db = DbManager::new(cfg.clone());
    let gemini = Arc::new(GeminiPool::new_tiered(
        vec!["AIzaSyTestSecretKeyNeverLeak1234567890".to_string()],
        "gemini-2.5-flash".to_string(),
        "gemini-2.5-flash".to_string(),
        "gemini-2.5-pro".to_string(),
    ));
    let email = Arc::new(EmailService::new(cfg.clone()));
    let cache = Arc::new(AppCache::new());
    let proctor_hub = Arc::new(ProctorHub::new());
    let realtime = Arc::new(RealtimeHub::new());
    let chat_buffer = Arc::new(ChatHotBuffer::new());
    let (chat_persist, _cp_join) = ChatPersistHandle::spawn(db.clone(), realtime.clone());
    let otp_limiter = Arc::new(crate::rate_limit::OtpRateLimiter::new());
    let singleflight_text = Arc::new(Singleflight::<String>::new());
    let singleflight_lab = Arc::new(Singleflight::<(String, String)>::new());
    let (worker, _w_join) = BgWorkerHandle::spawn(db.clone(), cache.clone(), gemini.clone());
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
        user_locks: Arc::new(dashmap::DashMap::new()),
        audit_batcher: crate::audit_batcher::AuditBatcherHandle::noop_for_test(),
        cheat_log_batcher: crate::cheat_log_batcher::CheatLogBatcherHandle::noop_for_test(),
        focus_telemetry_batcher: crate::routes::speed_focus::FocusTelemetryBatcherHandle::noop_for_test(),
        started_at: Instant::now(),
    }
}

fn build_test_wallet(balance: i64, mld_balance: i64, owned: Vec<&str>) -> UserWalletDoc {
    UserWalletDoc {
        id: "w-v5".to_string(),
        user_id: "u-v5".to_string(),
        balance,
        total_earned: balance,
        mld_balance,
        mld_total_earned: mld_balance,
        exp: 500,
        daily_streak: 7,
        last_checkin_date: Some("2026-12-26".to_string()),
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
        daily_caps_date: "2026-12-26".to_string(),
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
        updated_at_ms: 1_766_700_000_000,
        created_at: now_iso(),
        updated_at: now_iso(),
    }
}

fn make_token(user_id: &str, role: Role, tv: u32) -> String {
    sign_jwt_with_version(user_id, user_id, role, tv, TEST_JWT_SECRET, 3600)
        .expect("sign test jwt")
}

// =========================================================================
// 1. HARD MAINTENANCE MIDDLEWARE & SSE HUB INTEGRATION TESTS
// =========================================================================

#[tokio::test]
async fn v5_hard_maintenance_middleware_blocks_non_admins_503_and_allows_admins_and_exempt_routes() {
    let state = build_test_app_state();
    let now_ms = chrono::Utc::now().timestamp_millis();

    state.maintenance.update(MaintenanceConfig {
        enabled: true,
        scope: "all".to_string(),
        reason: "Bảo trì nâng cấp máy chủ MetaLearn v5.0".to_string(),
        started_at: Some(now_iso()),
        started_at_ms: Some(now_ms),
        estimated_end_at: Some("2026-12-27T12:00:00Z".to_string()),
        estimated_end_at_ms: Some(now_ms + 1_800_000),
        scheduled_start_at: None,
        scheduled_start_at_ms: None,
        allow_active_exam_grace_minutes: 15,
        updated_by: Some("Super Admin".to_string()),
        updated_at: now_iso(),
    });

    let app = Router::new()
        .route("/healthz", get(|| async { Json(json!({ "status": "ok" })) }))
        .route("/api/system/status", get(|| async { Json(json!({ "ok": true })) }))
        .route("/api/auth/login", post(|| async { Json(json!({ "ok": true })) }))
        .route("/api/shop/catalog", get(|| async { Json(json!({ "items": [] })) }))
        .route("/api/exams", get(|| async { Json(json!({ "exams": [] })) }))
        .route("/api/public/exams/CODE1/submit", post(|| async { Json(json!({ "ok": true })) }))
        .route("/dashboard", get(|| async { "<html>SPA</html>" }))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            maintenance_guard_middleware,
        ))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            telemetry_middleware,
        ))
        .with_state(state.clone());

    // A. Always-allowed paths MUST succeed even for unauthenticated Guest
    for (method, uri) in [
        ("GET", "/healthz"),
        ("GET", "/api/system/status"),
        ("POST", "/api/auth/login"),
        ("GET", "/dashboard"),
    ] {
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .body(Body::empty())
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "Always-allowed path {uri} must return 200");
    }

    // B. Guest, Student, Teacher, Moderator MUST receive HTTP 503 + code == "SYSTEM_MAINTENANCE"
    let blocked_cases: Vec<(&str, Option<String>)> = vec![
        ("guest", None),
        ("student", Some(make_token("stu-1", Role::Student, 0))),
        ("teacher", Some(make_token("tch-1", Role::Teacher, 0))),
        ("moderator", Some(make_token("mod-1", Role::Moderator, 0))),
    ];
    for (label, tok_opt) in blocked_cases {
        let mut builder = Request::builder().method("GET").uri("/api/shop/catalog");
        if let Some(tok) = tok_opt {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {tok}"));
        }
        let resp = app.clone().oneshot(builder.body(Body::empty()).unwrap()).await.unwrap();
        assert_eq!(
            resp.status(),
            StatusCode::SERVICE_UNAVAILABLE,
            "Role {label} MUST be blocked with 503 during Hard Maintenance"
        );
        assert!(resp.headers().get(header::RETRY_AFTER).is_some());
        let bytes = to_bytes(resp.into_body(), 16 * 1024).await.unwrap();
        let body: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(body["code"], "SYSTEM_MAINTENANCE");
        assert_eq!(body["scope"], "all");
        assert_eq!(body["estimatedEndAt"], "2026-12-27T12:00:00Z");
        assert_eq!(body["allow_active_exam_grace_minutes"], 15);
    }

    // C. Admin and Super Admin MUST be allowed (HTTP 200)
    for (label, role) in [("admin", Role::Admin), ("super_admin", Role::SuperAdmin)] {
        let tok = make_token(label, role, 0);
        let req = Request::builder()
            .method("GET")
            .uri("/api/shop/catalog")
            .header(header::AUTHORIZATION, format!("Bearer {tok}"))
            .body(Body::empty())
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(
            resp.status(),
            StatusCode::OK,
            "Role {label} MUST bypass Hard Maintenance with 200"
        );
    }

    // D. Revoked Admin session cached in `user_sessions` (tv mismatch) MUST be rejected with 503!
    let revoked_admin_tok = make_token("revoked-admin", Role::Admin, 1);
    state
        .cache
        .user_sessions
        .insert(
            "revoked-admin".to_string(),
            User {
                id: "revoked-admin".to_string(),
                username: "revoked".to_string(),
                email: "revoked@example.com".to_string(),
                full_name: "Revoked Admin".to_string(),
                role: Role::Admin,
                password_hash: String::new(),
                is_active: true,
                email_verified: true,
                education_level: String::new(),
                grade_level: String::new(),
                school_name: None,
                muted_until_ms: None,
                dashboard_layout: Vec::new(),
                default_graphics_tier: None,
                token_version: 2, // bumped -> token with tv=1 is revoked!
                created_at: now_iso(),
                updated_at: now_iso(),
            },
        )
        .await;
    let revoked_resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/shop/catalog")
                .header(header::AUTHORIZATION, format!("Bearer {revoked_admin_tok}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(revoked_resp.status(), StatusCode::SERVICE_UNAVAILABLE);

    // E. Active-exam grace window allows student exam submit within 15 min, blocks after expiry!
    let stu_tok = make_token("stu-grace", Role::Student, 0);
    let grace_ok = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/public/exams/CODE1/submit")
                .header(header::AUTHORIZATION, format!("Bearer {stu_tok}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(grace_ok.status(), StatusCode::OK);

    // Move started_at_ms 20 minutes into the past -> grace window expired -> 503!
    let mut expired_cfg = state.maintenance.snapshot();
    expired_cfg.started_at_ms = Some(now_ms - 20 * 60_000);
    state.maintenance.update(expired_cfg);
    let grace_expired = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/public/exams/CODE1/submit")
                .header(header::AUTHORIZATION, format!("Bearer {stu_tok}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(grace_expired.status(), StatusCode::SERVICE_UNAVAILABLE);

    // F. Scoped maintenance ("shop") blocks `/api/shop/catalog` but allows `/api/exams`!
    let mut shop_scope_cfg = state.maintenance.snapshot();
    shop_scope_cfg.scope = "shop".to_string();
    state.maintenance.update(shop_scope_cfg);
    let exam_ok = app
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/exams")
                .header(header::AUTHORIZATION, format!("Bearer {stu_tok}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(exam_ok.status(), StatusCode::OK);
    let shop_blocked = app
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/shop/catalog")
                .header(header::AUTHORIZATION, format!("Bearer {stu_tok}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(shop_blocked.status(), StatusCode::SERVICE_UNAVAILABLE);

    // G. Live SSE Hub broadcasts events & tracks subscriber count cleanly via RAII Drop
    let hub = MaintenanceHub::new();
    assert_eq!(hub.online_sse_clients(), 0);
    {
        let (mut rx, _guard) = hub.subscribe();
        assert_eq!(hub.online_sse_clients(), 1);
        hub.broadcast_countdown(5, "all", "Bảo trì sau 5 phút", None, None);
        let ev = rx.recv().await.expect("must receive countdown SSE event");
        assert_eq!(ev.event_type, "system:maintenance_countdown");
        assert_eq!(ev.payload["minutes_remaining"], 5);
    }
    assert_eq!(hub.online_sse_clients(), 0);
}

// =========================================================================
// 2. MLG -> MLD DESERIALIZATION ALIASES & MIGRATION IDEMPOTENCY
// =========================================================================

#[test]
fn v5_mlg_to_mld_alias_deserialization_and_idempotent_migration_transforms() {
    // 1. Legacy JSON using old `mlg_*` keys MUST deserialize seamlessly into new `mld_*` structs
    let legacy_wallet: UserWalletDoc = serde_json::from_value(json!({
        "id": "w-legacy",
        "user_id": "u-legacy",
        "balance": 1200,
        "total_earned": 2000,
        "mlg_balance": 27,
        "mlg_total_earned": 45,
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-02T00:00:00Z"
    }))
    .expect("deserialize legacy mlg wallet");
    assert_eq!(legacy_wallet.mld_balance, 27);
    assert_eq!(legacy_wallet.mld_total_earned, 45);
    // Serialized JSON uses canonical `mld_balance` / `mld_total_earned`
    let ser_wallet = serde_json::to_value(&legacy_wallet).unwrap();
    assert_eq!(ser_wallet["mld_balance"], 27);
    assert_eq!(ser_wallet["mld_total_earned"], 45);

    let legacy_bundle: RewardBundle =
        serde_json::from_value(json!({ "mlc": 100, "mlg": 9 })).unwrap();
    assert_eq!(legacy_bundle.mld, 9);
    assert!(legacy_bundle.has_any());

    let legacy_ledger: RewardLedgerDoc = serde_json::from_value(json!({
        "id": "rl-1",
        "user_id": "u-1",
        "idempotency_key": "k-1",
        "currency": "MLG",
        "delta_mlc": 0,
        "delta_mlg": 5,
        "balance_mlc_after": 100,
        "balance_mlg_after": 15,
        "reason": "milestone",
        "created_at": "2026-01-01T00:00:00Z",
        "created_at_ms": 1_700_000_000_000_i64
    }))
    .unwrap();
    assert_eq!(legacy_ledger.delta_mld, 5);
    assert_eq!(legacy_ledger.balance_mld_after, 15);

    let legacy_snap: ProfileSnapshotDoc = serde_json::from_value(json!({
        "id": "s-1",
        "user_id": "u-1",
        "trigger": "admin",
        "full_name": "Test",
        "role": "STUDENT",
        "wallet_balance_mlc": 500,
        "wallet_balance_mlg": 12,
        "wallet_exp": 100,
        "daily_streak": 3,
        "wallet_version": 2,
        "created_at": "2026-01-01T00:00:00Z",
        "created_at_ms": 1_700_000_000_000_i64
    }))
    .unwrap();
    assert_eq!(legacy_snap.wallet_balance_mld, 12);

    let legacy_admin_req: AdminUserResourcesRequest = serde_json::from_value(json!({
        "mlg_mode": "add",
        "mlg_amount": 10,
        "reason": "Test legacy alias"
    }))
    .unwrap();
    assert_eq!(legacy_admin_req.mld_mode.as_deref(), Some("add"));
    assert_eq!(legacy_admin_req.mld_amount, Some(10));

    // 2. Migration transform copies `mlg_balance` -> `mld_balance`, NEVER decreases existing `mld_balance`, and is 100% idempotent
    let mut raw_wallet = doc! {
        "doc_kind": "wallet",
        "user_id": "u-mig",
        "mlg_balance": 18_i64,
        "mlg_total_earned": 30_i64,
    };
    let set1 = transform_wallet_mlg_to_mld(&raw_wallet).expect("first migration must produce update");
    assert_eq!(set1.get_i64("mld_balance").unwrap(), 18);
    assert_eq!(set1.get_i64("mld_total_earned").unwrap(), 30);
    // Apply & re-run -> idempotent no-op (`None`)
    for (k, v) in set1 {
        raw_wallet.insert(k, v);
    }
    assert!(transform_wallet_mlg_to_mld(&raw_wallet).is_none());

    // Higher existing `mld_balance` MUST NEVER be decreased by lower legacy `mlg_balance`
    let higher_mld_doc = doc! {
        "mlg_balance": 5_i64,
        "mlg_total_earned": 10_i64,
        "mld_balance": 50_i64,
        "mld_total_earned": 80_i64,
    };
    assert!(transform_wallet_mlg_to_mld(&higher_mld_doc).is_none());

    // Rewards & ledger migration transforms
    let mut mail_doc = doc! { "rewards": { "mlc": 200_i64, "mlg": 7_i64 } };
    let rset = transform_rewards_mlg_to_mld(&mail_doc).expect("mail rewards transform");
    assert_eq!(rset.get_i64("rewards.mld").unwrap(), 7);
    mail_doc.get_document_mut("rewards").unwrap().insert("mld", 7_i64);
    assert!(transform_rewards_mlg_to_mld(&mail_doc).is_none());

    let ldoc = doc! { "currency": "MLG", "delta_mlg": 3_i64, "balance_mlg_after": 9_i64 };
    let lset = transform_reward_ledger_mlg_to_mld(&ldoc).expect("ledger transform");
    assert_eq!(lset.get_str("currency").unwrap(), "MLD");
    assert_eq!(lset.get_i64("delta_mld").unwrap(), 3);
    assert_eq!(lset.get_i64("balance_mld_after").unwrap(), 9);
}

// =========================================================================
// 3. EVOLUTION TIER 1 -> 4, MLD VAULT, MONTHLY CAP & LIVE OVERRIDES
// =========================================================================

#[test]
fn v5_evolution_tier_1_to_4_and_mld_vault_and_monthly_shield_cap_and_overrides() {
    // Exact v9.0 Anti-Inflation Evolution Tier 1 -> 7 cost schedule
    assert_eq!(cosmetic_upgrade_cost(1).unwrap(), (2, 800, 0, "Bậc 2 · Tinh Anh"));
    assert_eq!(cosmetic_upgrade_cost(2).unwrap(), (3, 2400, 10, "Bậc 3 · Sử Thi"));
    assert_eq!(cosmetic_upgrade_cost(3).unwrap(), (4, 6500, 35, "Bậc 4 · Tối Thượng"));
    assert_eq!(cosmetic_upgrade_cost(4).unwrap(), (5, 16000, 95, "Bậc 5 · Huyền Thoại"));
    assert_eq!(cosmetic_upgrade_cost(5).unwrap(), (6, 38000, 240, "Bậc 6 · Thần Thoại"));
    assert_eq!(cosmetic_upgrade_cost(6).unwrap(), (7, 85000, 520, "Bậc 7 · Siêu Việt"));
    let max_err = cosmetic_upgrade_cost(7).unwrap_err();
    assert_eq!(max_err.code_str(), "MAX_TIER_REACHED");

    // Ownership, MLC, MLD, and Max-tier rejections
    let mut wallet = build_test_wallet(7000, 50, vec!["vault_quantum_prism_frame"]);
    assert_eq!(
        validate_cosmetic_upgrade(&wallet, "vault_phoenix_emperor")
            .unwrap_err()
            .code_str(),
        "ITEM_NOT_OWNED"
    );

    // Tier 1 -> 2 ok
    let (cur, next, c_mlc, c_mld, _) =
        validate_cosmetic_upgrade(&wallet, "vault_quantum_prism_frame").unwrap();
    assert_eq!((cur, next, c_mlc, c_mld), (1, 2, 800, 0));

    // Tier 3 -> 4 needs 6500 MLC + 35 MLD
    wallet.cosmetic_tiers.insert("vault_quantum_prism_frame".into(), 3);
    assert!(validate_cosmetic_upgrade(&wallet, "vault_quantum_prism_frame").is_ok());

    // Insufficient MLD -> 402 Payment Required (`INSUFFICIENT_MLD`)
    wallet.mld_balance = 34;
    let err_mld = validate_cosmetic_upgrade(&wallet, "vault_quantum_prism_frame").unwrap_err();
    assert_eq!(err_mld.code_str(), "INSUFFICIENT_MLD");
    assert_eq!(
        axum::response::IntoResponse::into_response(err_mld).status(),
        StatusCode::PAYMENT_REQUIRED
    );

    // Insufficient MLC -> 402 Payment Required (`INSUFFICIENT_COINS`)
    wallet.mld_balance = 50;
    wallet.balance = 6499;
    let err_mlc = validate_cosmetic_upgrade(&wallet, "vault_quantum_prism_frame").unwrap_err();
    assert_eq!(err_mlc.code_str(), "INSUFFICIENT_COINS");
    assert_eq!(
        axum::response::IntoResponse::into_response(err_mlc).status(),
        StatusCode::PAYMENT_REQUIRED
    );

    // Tier 7 already reached -> 400 MAX_TIER_REACHED
    wallet.balance = 99999;
    wallet.mld_balance = 999;
    wallet.cosmetic_tiers.insert("vault_quantum_prism_frame".into(), 7);
    assert_eq!(
        validate_cosmetic_upgrade(&wallet, "vault_quantum_prism_frame")
            .unwrap_err()
            .code_str(),
        "MAX_TIER_REACHED"
    );

    // Verify all 13 curated MLD Vault items exist & have `shop_section == "mld_vault"`
    let required_vault_ids = [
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
    ];
    for vid in required_vault_ids {
        let it = catalog_registry::lookup_item(vid)
            .unwrap_or_else(|| panic!("Missing required MLD Vault item: {vid}"));
        assert_eq!(catalog_registry::shop_section_for_item(it), "mld_vault");
        assert!(
            catalog_registry::price_mld_for_item(vid) > 0,
            "MLD Vault item {vid} must cost MLD"
        );
    }

    // Monthly cap (`max 3/month`) on `perk_streak_shield`
    let now_ms = 1_766_700_000_000_i64;
    let cur_month = utc7_month_from_ms(now_ms);
    let mut shield_wallet = build_test_wallet(0, 10, vec![]);
    shield_wallet.streak_shields_month_key = cur_month.clone();
    shield_wallet.streak_shields_bought_this_month = 2;
    assert!(matches!(
        validate_unified_shop_purchase_with_overrides(
            &shield_wallet,
            "perk_streak_shield",
            None,
            false,
            now_ms,
            &[],
        )
        .unwrap(),
        UnifiedPurchaseValidation::Proceed {
            authoritative_price: 0,
            authoritative_price_mld: 3,
            is_consumable: true,
            ..
        }
    ));
    shield_wallet.streak_shields_bought_this_month = 3;
    assert_eq!(
        validate_unified_shop_purchase_with_overrides(
            &shield_wallet,
            "perk_streak_shield",
            None,
            false,
            now_ms,
            &[],
        )
        .unwrap(),
        UnifiedPurchaseValidation::MonthlyLimitReached {
            item_id: "perk_streak_shield".to_string(),
            limit: 3,
        }
    );
    // Next month resets cap cleanly!
    shield_wallet.streak_shields_month_key = "2020-01".to_string();
    assert!(matches!(
        validate_unified_shop_purchase_with_overrides(
            &shield_wallet,
            "perk_streak_shield",
            None,
            false,
            now_ms,
            &[],
        )
        .unwrap(),
        UnifiedPurchaseValidation::Proceed { .. }
    ));

    // Live Admin Shop Override updates pricing & adds custom items seamlessly
    let custom_ov = ShopItemOverrideDoc {
        id: "custom_v5_diamond_halo".to_string(),
        name: "Hào Quang Kim Cương Custom".to_string(),
        description: "Vật phẩm sự kiện quản trị".to_string(),
        category: "avatar_frames".to_string(),
        shop_section: "mld_vault".to_string(),
        rarity: "mythic".to_string(),
        price_mlc: 500,
        price_mld: 4,
        is_active: true,
        is_custom: true,
        is_deleted: false,
        preview_colors: vec!["#38bdf8".to_string()],
        updated_by: "admin".to_string(),
        created_at: now_iso(),
        updated_at: now_iso(),
        updated_at_ms: now_ms,
    };
    let buyer = build_test_wallet(600, 5, vec![]);
    assert!(matches!(
        validate_unified_shop_purchase_with_overrides(
            &buyer,
            "custom_v5_diamond_halo",
            None,
            false,
            now_ms,
            &[custom_ov],
        )
        .unwrap(),
        UnifiedPurchaseValidation::Proceed {
            authoritative_price: 500,
            authoritative_price_mld: 4,
            item_kind: "custom",
            ..
        }
    ));

    // Top 1-3 MLD reward mapping
    assert_eq!(mld_reward_for_verified_exam_rank(1), 3);
    assert_eq!(mld_reward_for_verified_exam_rank(2), 2);
    assert_eq!(mld_reward_for_verified_exam_rank(3), 1);
    assert_eq!(mld_reward_for_verified_exam_rank(4), 0);
}

// =========================================================================
// 4. PER-(IP + USER ID) TOKEN-BUCKET RATE LIMITER (429 + RETRY-AFTER)
// =========================================================================

#[tokio::test]
async fn v5_per_ip_and_user_token_bucket_rate_limiter_blocks_spam_bursts_with_429_retry_after() {
    let limiter = RateLimiter::with_jwt_secret(TEST_JWT_SECRET.to_string());
    let app = Router::new()
        .route("/api/public/exams/DEMO/submit", post(|| async { StatusCode::OK }))
        .route("/api/shop/purchase", post(|| async { StatusCode::OK }))
        .route("/api/giftcodes/redeem", post(|| async { StatusCode::OK }))
        .layer(middleware::from_fn_with_state(limiter, rate_limit_middleware));

    let user_a = make_token("user-a", Role::Student, 0);
    let user_b = make_token("user-b", Role::Student, 0);

    // `/api/giftcodes/redeem` has capacity 5 per (IP + User ID)
    for i in 0..5 {
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/giftcodes/redeem")
                    .header("x-forwarded-for", "203.0.113.10")
                    .header(header::AUTHORIZATION, format!("Bearer {user_a}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "attempt {i} should pass");
    }
    // 6th rapid request from User A -> 429 Too Many Requests + Retry-After header!
    let blocked_a = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/giftcodes/redeem")
                .header("x-forwarded-for", "203.0.113.10")
                .header(header::AUTHORIZATION, format!("Bearer {user_a}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(blocked_a.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(blocked_a.headers().get(header::RETRY_AFTER).is_some());

    // User B behind the EXACT SAME school NAT IP is NOT blocked by User A!
    let ok_b = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/giftcodes/redeem")
                .header("x-forwarded-for", "203.0.113.10")
                .header(header::AUTHORIZATION, format!("Bearer {user_b}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ok_b.status(), StatusCode::OK);

    // `/submit` burst capacity 6 -> 7th blocked with 429 + Retry-After
    for _ in 0..6 {
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/public/exams/DEMO/submit")
                    .header("x-forwarded-for", "198.51.100.7")
                    .header(header::AUTHORIZATION, format!("Bearer {user_a}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }
    let blocked_submit = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/public/exams/DEMO/submit")
                .header("x-forwarded-for", "198.51.100.7")
                .header(header::AUTHORIZATION, format!("Bearer {user_a}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(blocked_submit.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(blocked_submit.headers().get(header::RETRY_AFTER).is_some());

    // `/shop/purchase` burst capacity 10 -> 11th blocked with 429 + Retry-After
    for _ in 0..10 {
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/shop/purchase")
                    .header("x-forwarded-for", "198.51.100.8")
                    .header(header::AUTHORIZATION, format!("Bearer {user_a}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }
    let blocked_shop = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/shop/purchase")
                .header("x-forwarded-for", "198.51.100.8")
                .header(header::AUTHORIZATION, format!("Bearer {user_a}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(blocked_shop.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(blocked_shop.headers().get(header::RETRY_AFTER).is_some());
}

// =========================================================================
// 5. TELEMETRY P50/P95, RSS MB, SANITIZED GEMINI POOL & CACHE HIT-RATE
// =========================================================================

#[test]
fn v5_telemetry_p50_p95_rss_gemini_sanitization_and_cache_hit_rate() {
    let mut vals: Vec<f64> = (1..=100).map(|v| v as f64).collect();
    let snap = compute_latency_snapshot(&mut vals);
    assert_eq!(snap.count, 100);
    assert_eq!(snap.p50_ms, 50.0);
    assert_eq!(snap.p95_ms, 95.0);
    assert_eq!(snap.max_ms, 100.0);
    assert_eq!(snap.avg_ms, 50.5);

    // Ring buffer wraps cleanly past 512 samples
    let tracker = TelemetryTracker::new();
    for i in 1..=600 {
        tracker.record_exam_submit_ms(i as f64);
    }
    let sub_snap = tracker.exam_submit_latency_snapshot();
    assert_eq!(sub_snap.count, 512);
    assert!(sub_snap.p95_ms >= 570.0 && sub_snap.p95_ms <= 600.0);
    assert_eq!(sub_snap.max_ms, 600.0);

    // Real OS RSS reader works on both Windows and Linux
    let rss = read_process_rss_mb();
    assert!(rss.is_finite() && rss > 0.0, "Expected positive RSS MB, got {rss}");

    // GeminiPool sanitized snapshot NEVER leaks raw key strings!
    let pool = GeminiPool::new_tiered(
        vec!["AIzaSySuperSecretRawKeyMaterial99999".to_string()],
        "gemini-2.5-flash".to_string(),
        "gemini-2.5-flash".to_string(),
        "gemini-2.5-pro".to_string(),
    );
    let gsnap = pool.status_snapshot();
    assert_eq!(gsnap.total, 1);
    assert_eq!(gsnap.healthy, 1);
    let serialized = serde_json::to_string(&gsnap).unwrap();
    assert!(!serialized.contains("AIzaSySuperSecretRawKeyMaterial99999"));

    // AppCache hit/miss accuracy
    let cache = AppCache::new();
    cache.record_hit();
    cache.record_hit();
    cache.record_hit();
    cache.record_miss();
    let st = cache.stats();
    assert_eq!(st.hits, 3);
    assert_eq!(st.misses, 1);
    assert_eq!(st.hit_rate, 0.75);
}

// =========================================================================
// 6. 50-QUESTION A50 IN-MEMORY GRADING BENCHMARK (< 5ms) + COMPACT ANSWERS
// =========================================================================

#[test]
fn v5_exam_grading_50_question_a50_benchmark_under_5ms_and_compact_payload() {
    let mut questions: Vec<QuestionSnapshot> = Vec::with_capacity(50);
    let mut compact_payload: Vec<(usize, Value)> = Vec::with_capacity(50);

    // 30 Part I MCQ questions (20 centi each = 6.00 pts)
    for i in 0..30usize {
        let correct_idx = i % 4;
        questions.push(QuestionSnapshot {
            id: format!("q_mcq_{i}"),
            question_type: QuestionType::McqSingle,
            section: ExamSection::PartI,
            cognitive_level: CognitiveLevel::Understand,
            topic_tag: "Giải tích".to_string(),
            chapter: "Chương 1".to_string(),
            difficulty: "medium".to_string(),
            content: format!("Câu trắc nghiệm số {i}"),
            options: vec!["A".into(), "B".into(), "C".into(), "D".into()],
            option_order: vec![0, 1, 2, 3],
            correct_index: correct_idx,
            pinned_option_indices: Vec::new(),
            true_false_items: Vec::new(),
            sub_item_order: Vec::new(),
            accepted_answers: Vec::new(),
            numeric_tolerance: Some(0.01),
            unit: None,
            sample_answer: None,
            rubric_criteria: Vec::new(),
            rounding_step_centi: Some(25),
            allow_essay_images: false,
            points_centi: 20,
            scoring_rule: ScoringRule::default(),
            explanation: String::new(),
            image_url: None,
            media_urls: Vec::new(),
            passage_id: None,
            hint: String::new(),
            mermaid_diagram: None,
            interactive_graph: None,
            media_blocks: Vec::new(),
            explanation_media_blocks: Vec::new(),
        });
        compact_payload.push((i, json!(correct_idx)));
    }

    // 10 Part II True/False groups (20 centi each = 2.00 pts)
    for j in 0..10usize {
        let idx = 30 + j;
        questions.push(QuestionSnapshot {
            id: format!("q_tf_{j}"),
            question_type: QuestionType::TrueFalseGroup,
            section: ExamSection::PartIi,
            cognitive_level: CognitiveLevel::Apply,
            topic_tag: "Hình học".to_string(),
            chapter: "Chương 2".to_string(),
            difficulty: "medium".to_string(),
            content: format!("Câu đúng/sai số {j}"),
            options: Vec::new(),
            option_order: Vec::new(),
            correct_index: 0,
            pinned_option_indices: Vec::new(),
            true_false_items: vec![
                TrueFalseSubItem { id: "a".into(), content: "Ý a".into(), is_true: true },
                TrueFalseSubItem { id: "b".into(), content: "Ý b".into(), is_true: false },
                TrueFalseSubItem { id: "c".into(), content: "Ý c".into(), is_true: true },
                TrueFalseSubItem { id: "d".into(), content: "Ý d".into(), is_true: false },
            ],
            sub_item_order: vec![0, 1, 2, 3],
            accepted_answers: Vec::new(),
            numeric_tolerance: Some(0.01),
            unit: None,
            sample_answer: None,
            rubric_criteria: Vec::new(),
            rounding_step_centi: Some(25),
            allow_essay_images: false,
            points_centi: 20,
            scoring_rule: ScoringRule::default(),
            explanation: String::new(),
            image_url: None,
            media_urls: Vec::new(),
            passage_id: None,
            hint: String::new(),
            mermaid_diagram: None,
            interactive_graph: None,
            media_blocks: Vec::new(),
            explanation_media_blocks: Vec::new(),
        });
        // Alternate between JSON object map and compact boolean array format
        if j % 2 == 0 {
            compact_payload.push((idx, json!({ "a": true, "b": false, "c": true, "d": false })));
        } else {
            compact_payload.push((idx, json!([true, false, true, false])));
        }
    }

    // 10 Part III Short Answer questions (20 centi each = 2.00 pts)
    for k in 0..10usize {
        let idx = 40 + k;
        let ans_val = format!("{}", (k + 1) * 5);
        questions.push(QuestionSnapshot {
            id: format!("q_sa_{k}"),
            question_type: QuestionType::ShortAnswer,
            section: ExamSection::PartIii,
            cognitive_level: CognitiveLevel::HighApply,
            topic_tag: "Xác suất".to_string(),
            chapter: "Chương 3".to_string(),
            difficulty: "hard".to_string(),
            content: format!("Câu trả lời ngắn số {k}"),
            options: Vec::new(),
            option_order: Vec::new(),
            correct_index: 0,
            pinned_option_indices: Vec::new(),
            true_false_items: Vec::new(),
            sub_item_order: Vec::new(),
            accepted_answers: vec![ans_val.clone()],
            numeric_tolerance: Some(0.01),
            unit: None,
            sample_answer: None,
            rubric_criteria: Vec::new(),
            rounding_step_centi: Some(25),
            allow_essay_images: false,
            points_centi: 20,
            scoring_rule: ScoringRule::default(),
            explanation: String::new(),
            image_url: None,
            media_urls: Vec::new(),
            passage_id: None,
            hint: String::new(),
            mermaid_diagram: None,
            interactive_graph: None,
            media_blocks: Vec::new(),
            explanation_media_blocks: Vec::new(),
        });
        compact_payload.push((idx, json!(ans_val)));
    }

    let snapshot = AttemptSnapshot {
        attempt_id: "att-a50-bench".to_string(),
        exam_id: "exam-a50-bench".to_string(),
        schema_version: 2,
        attempt_seed: "seed-a50".to_string(),
        sub_exam_code: None,
        exam_mode: ExamMode::Exam,
        review_policy: ReviewPolicy::ImmediateFull,
        available_to_ms: None,
        scoring_rule: ScoringRule::default(),
        section_scoring: None,
        section_order: vec![ExamSection::PartI, ExamSection::PartIi, ExamSection::PartIii],
        hide_group_titles: false,
        restart_numbering_per_part: false,
        total_score_centi: Some(1000),
        passages: Vec::new(),
        questions,
        created_at_ms: 1_766_700_000_000,
    };

    let t0 = Instant::now();
    let expanded = expand_compact_answers(&compact_payload, &snapshot.questions);
    let graded = grade_snapshot(&snapshot, &expanded, &HashMap::new(), false);
    let elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;

    assert_eq!(expanded.len(), 50);
    assert_eq!(graded.total_questions, 50);
    assert_eq!(graded.correct_count, 50);
    assert_eq!(graded.total_score_centi, 1000); // 10.00 / 10.00 exact!
    assert_eq!(graded.max_score_centi, 1000);
    assert!(
        elapsed_ms < 5.0,
        "In-memory 50-question A50 grading MUST finish in < 5ms, took {elapsed_ms:.3}ms"
    );
}

// =========================================================================
// 7. P0 HOTFIX REGRESSION TESTS: DUAL MLG+MLD COEXISTENCE & COMPACT SUBMIT
// =========================================================================

#[test]
fn p0_hotfix_coexisting_mlg_and_mld_keys_never_crash_serde_in_bson_or_json() {
    use mongodb::bson::{doc, from_document};

    // Real production Atlas state after v5.0 migration: BOTH `mlg_balance` AND `mld_balance` exist!
    let dual_wallet_bson = doc! {
        "id": "w-prod-1",
        "user_id": "u-prod-1",
        "balance": 30908_i32,
        "total_earned": 50000_i64,
        "mlg_balance": 1000_i64,
        "mld_balance": 1000_i64,
        "mlg_total_earned": 1200_i64,
        "mld_total_earned": 1200_i64,
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-12-27T00:00:00Z",
    };
    let w: UserWalletDoc = from_document(dual_wallet_bson)
        .expect("coexisting mlg_balance + mld_balance MUST deserialize without duplicate field error");
    assert_eq!(w.balance, 30908);
    assert_eq!(w.mld_balance, 1000);
    assert_eq!(w.mld_total_earned, 1200);

    // Post-spend state: mld_balance legitimately 0 while stale mlg_balance still 50 -> MUST stay 0!
    let spent_wallet: UserWalletDoc = from_document(doc! {
        "id": "w-spent",
        "user_id": "u-spent",
        "balance": 100_i64,
        "mlg_balance": 50_i64,
        "mld_balance": 0_i64,
    })
    .expect("spent wallet with stale mlg_balance must deserialize");
    assert_eq!(spent_wallet.mld_balance, 0);

    // RewardLedgerDoc with BOTH delta_mlg and delta_mld + Int32 numbers
    let dual_ledger: RewardLedgerDoc = from_document(doc! {
        "id": "rl-dual",
        "user_id": "u-prod-1",
        "idempotency_key": "k-dual",
        "currency": "MLG",
        "delta_mlc": 50_i32,
        "delta_mlg": 3_i32,
        "delta_mld": 3_i64,
        "balance_mlc_after": 30958_i64,
        "balance_mlg_after": 1003_i64,
        "balance_mld_after": 1003_i64,
        "reason": "EXAM_TOP_RANK_MLD",
        "created_at": "2026-12-27T00:00:00Z",
        "created_at_ms": 1_766_800_000_000_i64,
    })
    .expect("coexisting delta_mlg + delta_mld MUST deserialize cleanly");
    assert_eq!(dual_ledger.delta_mld, 3);
    assert_eq!(dual_ledger.balance_mld_after, 1003);
    assert_eq!(dual_ledger.currency, "MLD");

    // RewardBundle with BOTH mlg and mld
    let dual_bundle: RewardBundle = from_document(doc! {
        "mlc": 200_i64,
        "mlg": 5_i64,
        "mld": 5_i64,
    })
    .expect("coexisting mlg + mld on RewardBundle MUST deserialize cleanly");
    assert_eq!(dual_bundle.mlc, 200);
    assert_eq!(dual_bundle.mld, 5);

    // ProfileSnapshotDoc with BOTH wallet_balance_mlg and wallet_balance_mld
    let dual_snap: ProfileSnapshotDoc = from_document(doc! {
        "id": "snap-1",
        "user_id": "u-1",
        "wallet_balance_mlc": 100_i64,
        "wallet_balance_mlg": 7_i64,
        "wallet_balance_mld": 7_i64,
    })
    .expect("coexisting wallet_balance_mlg + wallet_balance_mld MUST deserialize cleanly");
    assert_eq!(dual_snap.wallet_balance_mld, 7);

    // ExamEquippedLoadout with BOTH canonical and alias keys
    let dual_loadout: ExamEquippedLoadout = serde_json::from_value(json!({
        "exam_theme": "exam_theme_galaxy",
        "theme": "exam_theme_default",
        "transition_effect": "trans_fx_smooth_slide",
        "transition": "trans_fx_default"
    }))
    .expect("coexisting exam_theme + theme MUST deserialize cleanly");
    assert_eq!(dual_loadout.exam_theme, "exam_theme_galaxy");
    assert_eq!(dual_loadout.transition_effect, "trans_fx_smooth_slide");
}

#[test]
fn p0_hotfix_submit_exam_request_accepts_both_object_map_and_tuple_array_compact_answers() {
    use crate::routes::exams::{
        expand_compact_answers_map, CompactAnswersInput, SubmitExamRequest,
    };

    // 1. Legacy/cached frontend payload sending compact_answers as JSON object map `{ "q1": 2 }`
    let req_map: SubmitExamRequest = serde_json::from_value(json!({
        "attempt_id": "att-map-1",
        "student_name": "Nguyễn Tiến Đức",
        "class_name": "12A1",
        "answers": [{ "question_id": "q1", "selected_index": 2 }],
        "compact_answers": { "q1": 2, "q2": { "a": true, "b": false } },
        "question_timings": [{ "question_id": "q1", "time_ms": 1500 }],
        "tab_switch_count": 1
    }))
    .expect("SubmitExamRequest MUST accept compact_answers as JSON object map");
    assert!(matches!(
        req_map.compact_answers,
        Some(CompactAnswersInput::Map(_))
    ));

    // 2. Canonical v5.0 frontend payload sending compact_answers as tuple array `[[0, 2]]`
    let req_tuples: SubmitExamRequest = serde_json::from_value(json!({
        "attempt_id": "att-tup-1",
        "answers": [],
        "compact_answers": [[0, 2]]
    }))
    .expect("SubmitExamRequest MUST accept compact_answers as tuple array");
    assert!(matches!(
        req_tuples.compact_answers,
        Some(CompactAnswersInput::Tuples(_))
    ));

    // 3. Expanding map compact answers produces accurate AnswerEntry items
    let snap_q = QuestionSnapshot {
        id: "q1".to_string(),
        question_type: QuestionType::McqSingle,
        section: ExamSection::PartI,
        cognitive_level: CognitiveLevel::Remember,
        topic_tag: "Tin học".to_string(),
        chapter: String::new(),
        difficulty: "easy".to_string(),
        content: "1+1?".to_string(),
        options: vec!["1".into(), "2".into(), "3".into(), "4".into()],
        option_order: vec![0, 1, 2, 3],
        correct_index: 1,
        pinned_option_indices: vec![],
        true_false_items: vec![],
        sub_item_order: vec![],
        accepted_answers: vec![],
        numeric_tolerance: None,
        unit: None,
        sample_answer: None,
        rubric_criteria: vec![],
        rounding_step_centi: None,
        allow_essay_images: false,
        points_centi: 100,
        scoring_rule: ScoringRule::default(),
        explanation: String::new(),
        hint: String::new(),
        image_url: None,
        media_urls: vec![],
        passage_id: None,
        mermaid_diagram: None,
        interactive_graph: None,
        media_blocks: vec![],
        explanation_media_blocks: vec![],
    };
    let mut map = HashMap::new();
    map.insert("q1".to_string(), json!(1));
    let expanded = expand_compact_answers_map(&map, &[snap_q]);
    assert_eq!(expanded.len(), 1);
    assert_eq!(expanded[0].selected_index, Some(1));
}
