#![recursion_limit = "256"]

#[cfg(target_os = "linux")]
#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

mod access;
mod adaptive_mastery_engine;
mod ai_cache;
mod ai_grading;
mod analytics;
mod audit_batcher;
mod auth;
mod bounty;
mod cache;
mod catalog_phase2_data;
mod catalog_registry;
mod catalog_v6_data;
mod catalog_v7_data;
mod chat_engine;
mod cheat_log_batcher;
mod classroom_insights_engine;
mod config;
mod cpu_guard;
mod curriculum_knowledge_graph;
mod db;
mod db_collections;
mod diagnostic_engine;
mod diagnostic_report_html;
mod docx_parser;
mod economy_tx;
mod email;
mod error;
mod exam_quality_audit;
mod exam_template_generator;
mod export_engine;
mod extract;
mod gemini;
mod http_cache;
mod labs;
mod leaderboard;
mod maintenance;
mod matching;
mod matrix;
mod media;
mod migrations;
mod models;
mod models_v2;
mod models_v25;
mod models_v3;
mod pagination;
mod proctor_integrity_engine;
mod psychometrics_export;
mod rate_limit;
mod realtime;
mod rich_content;
mod routes;
mod school_report_html;
mod scoring;
mod seed;
mod seed_labs;
mod singleflight;
mod state;
mod submit_pipeline;
mod telemetry;
mod tts;
#[cfg(test)]
mod perf_upgrade_tests;
#[cfg(test)]
mod v4_verification_tests;
#[cfg(test)]
mod v5_verification_tests;
#[cfg(test)]
mod v7_verification_tests;
#[cfg(test)]
mod v8_verification_tests;
#[cfg(test)]
mod v9_verification_tests;
mod worker;

use crate::audit_batcher::AuditBatcherHandle;
use crate::cache::AppCache;
use crate::chat_engine::ChatHotBuffer;
use crate::cheat_log_batcher::CheatLogBatcherHandle;
use crate::config::AppConfig;
use crate::db::DbManager;
use crate::email::EmailService;
use crate::error::AppError;
use crate::gemini::GeminiPool;
use crate::maintenance::{maintenance_guard_middleware, system_events_sse, MaintenanceConfig, MaintenanceHub};
use crate::rate_limit::{rate_limit_middleware, OtpRateLimiter, RateLimiter};
use crate::realtime::{ChatPersistHandle, RealtimeHub};
use crate::singleflight::Singleflight;
use crate::state::{AppState, ProctorHub};
use crate::submit_pipeline::SubmitPipelineHandle;
use crate::telemetry::{telemetry_middleware, TelemetryTracker};
use crate::worker::BgWorkerHandle;
use axum::extract::{DefaultBodyLimit, Request};
use axum::http::{header, HeaderValue, Method};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{any, delete, get, patch, post, put};
use axum::Router;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Instant;
use tower_http::compression::predicate::SizeAbove;
use tower_http::compression::{CompressionLayer, CompressionLevel};
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;
use tracing_subscriber::EnvFilter;

/// Resolves Tokio worker thread count (2..=6 based on host CPUs, overridable via `TOKIO_WORKER_THREADS`)
/// to handle 50+ CCU smoothly while keeping thread stack RSS low.
pub fn resolve_tokio_worker_threads() -> usize {
    if let Ok(raw) = std::env::var("TOKIO_WORKER_THREADS") {
        if let Ok(n) = raw.trim().parse::<usize>() {
            return n.clamp(2, 6);
        }
    }
    std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(2)
        .clamp(2, 6)
}

fn main() {
    let workers = resolve_tokio_worker_threads();
    let blocking = (workers * 2).clamp(4, 12);
    // 4 MiB worker stack avoids Windows/debug large async state-machine overflows
    // while keeping total RSS across 2..6 workers under 24 MiB virtual (lazy-committed pages).
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(workers)
        .max_blocking_threads(blocking)
        .thread_stack_size(4 * 1024 * 1024)
        .enable_all()
        .build()
        .expect("Failed to build Tokio runtime");
    runtime.block_on(async_main());
}

async fn async_main() {
    dotenvy::dotenv().ok();

    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,metalearn_backend=info,tower_http=info"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let cfg = Arc::new(AppConfig::from_env());
    if cfg.jwt_ephemeral {
        tracing::warn!(
            "JWT_SECRET is unset or too short (<16 chars); using ephemeral CSPRNG secret for this process."
        );
    }
    if cfg.gemini_api_keys.is_empty() {
        tracing::warn!(
            "GEMINI_API_KEYS is empty; AI routes will transparently fall back to deterministic curated templates until keys are added via env or Admin panel."
        );
    } else {
        tracing::info!(count = cfg.gemini_api_keys.len(), model = %cfg.gemini_model, "Loaded Gemini API key pool");
    }

    let db = DbManager::new(cfg.clone());
    let db_ok = db.connect_initial().await;
    if !db_ok {
        tracing::warn!("Starting HTTP server without active MongoDB connection (health endpoint reports db_connected: false).");
    }
    db.spawn_health_monitor();

    let gemini = Arc::new(GeminiPool::new_with_fallbacks(
        cfg.gemini_api_keys.clone(),
        cfg.gemini_model.clone(),
        cfg.gemini_fast_model.clone(),
        cfg.gemini_deep_model.clone(),
        cfg.gemini_fallback_models.clone(),
    ));
    let email = Arc::new(EmailService::new(cfg.clone()));
    if !cfg.has_email_transport() {
        tracing::warn!(
            "Neither RESEND_API_KEY nor SMTP_HOST/SMTP_USER/SMTP_PASS is configured; Email OTP routes will return 503 until configured."
        );
    }
    let cache = Arc::new(AppCache::new());
    let proctor_hub = Arc::new(ProctorHub::new());
    let realtime = Arc::new(RealtimeHub::new());
    let chat_buffer = Arc::new(ChatHotBuffer::new());
    let (chat_persist, chat_persist_join) = ChatPersistHandle::spawn(db.clone(), realtime.clone());
    let otp_limiter = Arc::new(OtpRateLimiter::new());
    let singleflight_text = Arc::new(Singleflight::<String>::new());
    let singleflight_lab = Arc::new(Singleflight::<(String, String)>::new());
    let singleflight_submit = Arc::new(Singleflight::<axum::body::Bytes>::new());
    let (submit_pipeline, submit_rx) = SubmitPipelineHandle::channel();
    let (worker, worker_join) = BgWorkerHandle::spawn(db.clone(), cache.clone(), gemini.clone());
    let (audit_batcher, audit_batcher_join) = AuditBatcherHandle::spawn(db.clone());
    let (cheat_log_batcher, cheat_log_batcher_join) = CheatLogBatcherHandle::spawn(db.clone());
    let (focus_telemetry_batcher, focus_telemetry_batcher_join) =
        routes::speed_focus::FocusTelemetryBatcherHandle::spawn(db.clone());
    let maintenance = Arc::new(MaintenanceHub::new());
    let telemetry = Arc::new(TelemetryTracker::new());

    let state = AppState {
        config: cfg.clone(),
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
        singleflight_submit,
        submit_pipeline: submit_pipeline.clone(),
        worker,
        maintenance,
        telemetry,
        user_locks: Arc::new(dashmap::DashMap::new()),
        audit_batcher,
        cheat_log_batcher,
        focus_telemetry_batcher,
        started_at: Instant::now(),
    };

    let submit_pipeline_join = submit_pipeline.spawn_consumer(submit_rx, state.clone());

    // Hydrate Hard Maintenance state from MongoDB -> RAM MaintenanceHub on startup
    if let Ok(database) = state.db.get().await {
        let runtime_cfg = routes::admin_v3::load_runtime_config(&state, &database).await;
        state
            .maintenance
            .load_initial(MaintenanceConfig::from_runtime_doc(&runtime_cfg));
        if runtime_cfg.maintenance_mode {
            tracing::warn!(
                scope = %runtime_cfg.maintenance_scope,
                "Loaded active Hard Maintenance Mode from MongoDB"
            );
        }
    }

    bounty::spawn_bounty_settlement_sweeper(state.clone());

    let cors = build_cors(&cfg.cors_origin);
    let limiter = RateLimiter::with_jwt_secret(cfg.jwt_secret.clone());

    let api_router = Router::new()
        // Health & Single-Request Startup Bootstrap
        .route("/healthz", get(routes::health::healthz_fast))
        .route("/api/healthz", get(routes::health::healthz_fast))
        .route("/api/health", get(routes::health::health_check))
        .route("/api/bootstrap", get(routes::bootstrap::get_app_bootstrap))
        // Auth (Real Email OTP + Profile)
        .route("/api/auth/request-otp", post(routes::auth::request_otp))
        .route("/api/auth/register", post(routes::auth::register))
        .route("/api/auth/reset-password", post(routes::auth::reset_password))
        .route("/api/auth/login", post(routes::auth::login))
        .route("/api/auth/refresh", post(routes::auth::refresh_session))
        .route("/api/auth/logout", post(routes::auth::logout))
        .route("/api/auth/me", get(routes::auth::me))
        .route("/api/auth/profile", patch(routes::auth::update_profile))
        .route("/api/auth/dashboard-layout", put(routes::profile_radar::update_dashboard_layout))
        .route("/api/auth/change-password", post(routes::auth::change_password))
        .route("/api/users/{id}/public-profile", get(routes::profile_radar::get_public_profile))
        // Feedback (Đội ngũ DNT)
        .route("/api/feedback", post(routes::feedback::create_feedback))
        .route("/api/admin/feedback", get(routes::feedback::list_admin_feedback))
        .route("/api/admin/feedback/{id}", patch(routes::feedback::update_admin_feedback))
        // Admin
        .route("/api/admin/stats", get(routes::admin::get_stats))
        .route("/api/admin/users", get(routes::admin::list_users).post(routes::admin::create_user))
        .route("/api/admin/users/bulk", post(routes::admin::bulk_create_users))
        .route(
            "/api/admin/users/{id}",
            patch(routes::admin::update_user).delete(routes::admin::delete_user),
        )
        .route("/api/admin/users/{id}/reset-password", post(routes::admin::reset_user_password))
        .route("/api/admin/keys", get(routes::admin::list_keys).post(routes::admin::add_key))
        .route("/api/admin/keys/{id}", delete(routes::admin::delete_key))
        .route("/api/admin/keys/{id}/test", post(routes::admin::test_key))
        .route("/api/admin/keys/{id}/reset", post(routes::admin::reset_key))
        .route(
            "/api/admin/gemini/config",
            get(routes::admin::get_gemini_config).put(routes::admin::update_gemini_config),
        )
        .route("/api/admin/gemini/test", post(routes::admin::test_gemini_gateway))
        // Admin Panel v2 (Giftcodes, User Resources, Mail Broadcast, Audit Logs)
        .route(
            "/api/admin/giftcodes",
            get(routes::admin_v2::list_giftcodes).post(routes::admin_v2::create_giftcodes),
        )
        .route(
            "/api/admin/giftcodes/batch",
            post(routes::admin_v2::create_giftcodes),
        )
        .route(
            "/api/admin/giftcodes/{id}",
            patch(routes::admin_v2::update_giftcode).delete(routes::admin_v2::delete_giftcode),
        )
        .route(
            "/api/admin/giftcodes/{id}/redemptions",
            get(routes::admin_v2::list_giftcode_redemptions),
        )
        .route(
            "/api/admin/users/{id}/resources",
            post(routes::admin_v2::adjust_user_resources),
        )
        .route("/api/admin/mail/send", post(routes::admin_v2::send_admin_mail))
        .route("/api/admin/mail/sent", get(routes::admin_v2::list_sent_mails))
        .route("/api/admin/audit-logs", get(routes::admin_v2::list_audit_logs))
        .route(
            "/api/admin/audit-logs/export.csv",
            get(routes::admin_v2::export_audit_logs_csv),
        )
        // Admin Center v3/v5 Ultra (Telemetry, Cache Flush, Live Shop CRUD, Moderation, Security, Economy, Hard Maintenance & SSE)
        .route("/api/system/status", get(routes::admin_v3::get_public_system_status))
        .route("/api/system/events", get(system_events_sse))
        .route("/api/admin/telemetry", get(routes::admin_v3::get_admin_telemetry))
        .route("/api/ws/admin/telemetry", get(routes::admin_v3::admin_telemetry_ws))
        .route(
            "/api/admin/events",
            get(routes::events::list_admin_events).post(routes::events::create_admin_event),
        )
        .route(
            "/api/admin/events/{id}",
            patch(routes::events::update_admin_event).delete(routes::events::delete_admin_event),
        )
        .route("/api/events", get(routes::events::list_events))
        .route("/api/events/{id}/claim", post(routes::events::claim_event_reward))
        .route("/api/admin/cache/flush", post(routes::admin_v3::flush_l1_cache))
        .route(
            "/api/admin/shop/items",
            get(routes::admin_v3::list_admin_shop_items)
                .post(routes::admin_v3::create_admin_shop_item),
        )
        .route(
            "/api/admin/shop/items/{id}",
            patch(routes::admin_v3::patch_admin_shop_item)
                .delete(routes::admin_v3::delete_admin_shop_item),
        )
        .route(
            "/api/admin/moderation/messages/{id}/delete",
            post(routes::admin_v3::mod_delete_message),
        )
        .route(
            "/api/admin/moderation/messages/bulk-delete",
            post(routes::admin_v3::mod_bulk_delete_messages),
        )
        .route("/api/admin/moderation/mute", post(routes::admin_v3::mod_mute_user))
        .route(
            "/api/admin/moderation/rooms/{id}/action",
            post(routes::admin_v3::mod_room_action),
        )
        .route(
            "/api/admin/moderation/reports",
            get(routes::admin_v3::list_moderation_reports),
        )
        .route(
            "/api/admin/moderation/reports/{id}/resolve",
            post(routes::admin_v3::resolve_moderation_report),
        )
        .route(
            "/api/admin/moderation/filter-config",
            get(routes::admin_v3::get_moderation_filter_config)
                .put(routes::admin_v3::update_moderation_filter_config),
        )
        .route(
            "/api/admin/users/{id}/revoke-sessions",
            post(routes::admin_v3::revoke_user_sessions),
        )
        .route(
            "/api/admin/users/{id}/wallet-ledger",
            get(routes::admin_v3::get_user_wallet_and_ledger),
        )
        .route(
            "/api/admin/users/{id}/snapshots",
            get(routes::admin_v3::list_user_snapshots),
        )
        .route(
            "/api/admin/users/{id}/snapshots/{snap_id}/restore",
            post(routes::admin_v3::restore_user_snapshot),
        )
        .route(
            "/api/admin/economy/health",
            get(routes::admin_v3::get_economy_health),
        )
        .route(
            "/api/admin/economy/rebase",
            post(routes::admin_v3::rebase_economy),
        )
        .route(
            "/api/admin/storage/cleanup-base64",
            post(routes::admin_v3::cleanup_base64_media),
        )
        .route(
            "/api/admin/broadcasts",
            get(routes::admin_v3::list_admin_broadcasts)
                .post(routes::admin_v3::create_broadcast),
        )
        .route(
            "/api/admin/broadcasts/{id}",
            delete(routes::admin_v3::delete_broadcast),
        )
        .route(
            "/api/admin/maintenance",
            put(routes::admin_v3::set_maintenance_mode),
        )
        .route(
            "/api/admin/maintenance/warning",
            post(routes::admin_v3::broadcast_maintenance_warning),
        )
        .route("/api/admin/content", get(routes::admin_v3::list_admin_content))
        .route(
            "/api/admin/content/{kind}/{id}",
            patch(routes::admin_v3::patch_admin_content),
        )
        // Private Groups (Pillar 5: Teacher Exam Studio Vault & Student Study Groups)
        .route(
            "/api/groups",
            get(routes::groups::list_my_groups).post(routes::groups::create_group),
        )
        .route("/api/groups/join", post(routes::groups::join_group_by_code))
        .route("/api/groups/{id}", get(routes::groups::get_group_detail))
        .route(
            "/api/groups/{id}/settings",
            patch(routes::groups::update_group_settings),
        )
        .route(
            "/api/groups/{id}/members/{user_id}",
            post(routes::groups::manage_group_member),
        )
        .route(
            "/api/groups/{id}/drafts",
            get(routes::groups::list_group_exam_drafts)
                .post(routes::groups::create_group_exam_draft),
        )
        .route(
            "/api/groups/{id}/drafts/{draft_id}",
            patch(routes::groups::update_group_exam_draft),
        )
        .route(
            "/api/groups/{id}/drafts/{draft_id}/comments",
            post(routes::groups::add_group_draft_comment),
        )
        .route(
            "/api/groups/{id}/drafts/{draft_id}/status",
            post(routes::groups::transition_group_draft_status),
        )
        .route(
            "/api/groups/{id}/messages",
            get(routes::groups::list_group_messages)
                .post(routes::groups::post_group_message),
        )
        .route(
            "/api/groups/{id}/messages/{msg_id}/pin",
            post(routes::groups::pin_group_message),
        )
        .route(
            "/api/groups/{id}/pomodoro",
            post(routes::groups::group_pomodoro_action),
        )
        .route(
            "/api/groups/{id}/mini-quizzes",
            get(routes::groups::list_group_mini_quizzes)
                .post(routes::groups::create_group_mini_quiz),
        )
        .route(
            "/api/groups/{id}/mini-quizzes/{quiz_id}/submit",
            post(routes::groups::submit_group_mini_quiz),
        )
        .route(
            "/api/groups/{id}/leaderboard",
            get(routes::groups::get_group_leaderboard),
        )
        .route(
            "/api/groups/{id}/contribute",
            post(routes::groups::contribute_group_space),
        )
        // Teacher scoped console (admin-like tools strictly for own classes/exams/students)
        .route("/api/teacher/stats", get(routes::teacher::get_teacher_stats))
        .route("/api/teacher/students", get(routes::teacher::list_my_students))
        .route(
            "/api/teacher/students/{student_id}",
            patch(routes::teacher::update_my_student),
        )
        .route(
            "/api/teacher/students/{student_id}/reset-password",
            post(routes::teacher::reset_my_student_password),
        )
        .route(
            "/api/teacher/classes/{class_id}/students",
            post(routes::teacher::create_class_student),
        )
        .route(
            "/api/teacher/classes/{class_id}/students/bulk",
            post(routes::teacher::bulk_create_class_students),
        )
        // Teacher: classes & question bank (static routes BEFORE {id} params!)
        .route("/api/classes", get(routes::teacher::list_classes).post(routes::teacher::create_class))
        .route("/api/classes/join", post(routes::teacher::join_class))
        .route("/api/classes/check-code", get(routes::classroom::check_class_code))
        .route("/api/classes/search-students", get(routes::classroom::search_students))
        .route(
            "/api/classes/{id}",
            get(routes::teacher::get_class)
                .patch(routes::teacher::update_class)
                .delete(routes::teacher::delete_class),
        )
        .route(
            "/api/classes/{id}/add-student",
            post(routes::classroom::add_student_by_identifier),
        )
        .route(
            "/api/classes/{id}/students",
            post(routes::classroom::add_student_by_identifier),
        )
        .route(
            "/api/classes/{id}/disband",
            post(routes::community::disband_class),
        )
        .route(
            "/api/classes/{id}/gradebook-report",
            get(routes::reports_v4::get_class_gradebook_report),
        )
        // Phase 3 Public Community Hub & Two-Way Consent State Machine
        .route("/api/public/classes", get(routes::community::list_public_classes))
        .route("/api/public/study-rooms", get(routes::chat::list_public_study_rooms))
        .route("/api/community/invites", post(routes::community::create_invite))
        .route(
            "/api/community/join-requests",
            post(routes::community::create_join_request),
        )
        .route("/api/community/requests", get(routes::community::list_requests))
        .route(
            "/api/community/requests/{id}/respond",
            post(routes::community::respond_request),
        )
        .route(
            "/api/classes/{id}/students/import-file",
            post(routes::classroom::import_students_file),
        )
        .route(
            "/api/classes/{id}/students/{student_id}",
            delete(routes::teacher::remove_student),
        )
        .route(
            "/api/classes/{id}/students/{student_id}/reset-password",
            post(routes::teacher::reset_student_password),
        )
        .route(
            "/api/classes/{id}/students/{student_id}/unban",
            post(routes::classroom::unban_student),
        )
        .route(
            "/api/question-bank",
            get(routes::teacher::list_question_bank).post(routes::teacher::create_question_bank_item),
        )
        .route(
            "/api/question-bank/{id}",
            patch(routes::teacher::update_question_bank_item)
                .delete(routes::teacher::delete_question_bank_item),
        )
        // Exams (static routes BEFORE {id} params!)
        .route("/api/exams", get(routes::exams::list_exams).post(routes::exams::create_exam))
        .route("/api/exams/mine", get(routes::exam_studio::list_my_exams_studio))
        .route("/api/exams/assigned", get(routes::exam_studio::list_assigned_exams))
        .route("/api/exams/check-code", get(routes::exams::check_exam_code))
        .route(
            "/api/exams/starter-blueprint",
            get(routes::reports_v4::get_starter_exam_blueprint),
        )
        .route("/api/exams/templates/{format}", get(routes::exams::download_exam_template))
        .route("/api/exams/parse-file", post(routes::exams::parse_exam_file))
        .route("/api/exams/parse-file-v2", post(routes::v2::parse_exam_file_v2))
        .route(
            "/api/exams/parse-file-v2/stream",
            post(routes::ai_stream::parse_exam_file_v2_stream),
        )
        .route("/api/exams/generate-ai", post(routes::exams::generate_exam_ai))
        .route("/api/exams/ai-enrich", post(routes::v2::ai_enrich_exam))
        .route(
            "/api/exams/ai-enrich/stream",
            post(routes::ai_stream::ai_enrich_exam_stream),
        )
        .route(
            "/api/exams/media/upload",
            post(routes::v2::upload_exam_media),
        )
        .route(
            "/api/exams/{id}",
            get(routes::exams::get_exam)
                .patch(routes::exams::update_exam)
                .put(routes::exams::update_exam)
                .delete(routes::exams::delete_exam),
        )
        .route("/api/exams/{id}/duplicate", post(routes::exams::duplicate_exam))
        .route("/api/exams/{id}/visibility", patch(routes::exam_studio::update_exam_visibility))
        .route("/api/exams/{id}/restore", post(routes::exam_studio::restore_exam))
        .route("/api/exams/{id}/bookmark", post(routes::exam_studio::toggle_exam_bookmark))
        .route("/api/exams/{id}/rate", post(routes::exam_studio::rate_exam))
        .route("/api/exams/{id}/redraw-fixed-subexam", post(routes::exams::redraw_fixed_sub_exam))
        .route("/api/exams/{id}/leaderboard", get(routes::exams::get_leaderboard))
        .route("/api/exams/{id}/analytics", get(routes::exams::get_analytics))
        .route(
            "/api/exams/{id}/ranking-config",
            patch(routes::exams::patch_exam_ranking_config),
        )
        .route("/api/exams/{id}/export-csv", get(routes::exams::export_csv))
        .route("/api/exams/{id}/export-print", get(routes::exams::export_exam_print))
        .route("/api/exams/{id}/printable-html", get(routes::reports_v4::get_exam_printable_html))
        .route("/api/exams/{id}/theme-preview", get(routes::reports_v4::get_exam_theme_preview))
        .route("/api/exams/{id}/psychometrics", get(routes::reports_v4::get_exam_psychometrics))
        .route("/api/exams/{id}/gradebook.csv", get(routes::reports_v4::get_exam_gradebook_csv))
        .route("/api/exams/{id}/export-variants", get(routes::exams::export_exam_variants))
        .route("/api/exams/{id}/proctor-logs", get(routes::exams::get_exam_proctor_logs))
        .route(
            "/api/exams/{id}/create-remedial-exam",
            post(routes::exams::create_remedial_exam_from_analytics),
        )
        .route(
            "/api/exams/{id}/bounty/fund",
            post(bounty::fund_exam_bounty_endpoint),
        )
        .route(
            "/api/exams/{id}/bounty/settle",
            post(bounty::settle_exam_bounty_endpoint),
        )
        .route(
            "/api/exams/{id}/bounty/refund",
            post(bounty::refund_exam_bounty_endpoint),
        )
        .route("/api/ws/proctor/{exam_id}", get(routes::exams::proctor_ws_handler))
        .route("/api/public/featured-exams", get(routes::exams::featured_exams))
        .route("/api/public/exams", get(routes::exam_studio::list_public_exams))
        .route("/api/public/exams/{share_code}/preview", get(routes::exam_studio::get_public_exam_preview))
        .route("/api/public/exams/{share_code}", get(routes::exams::get_public_exam))
        .route("/api/public/exams/{share_code}/start", post(routes::exams::start_public_exam))
        .route("/api/public/exams/{share_code}/submit", post(routes::exams::submit_public_exam))
        .route("/api/public/exams/{share_code}/verify-password", post(routes::v2::verify_exam_password_endpoint))
        .route("/api/public/exams/{share_code}/leaderboard", get(routes::v2::get_public_leaderboard))
        // Exam Engine v2 routes
        .route("/api/exams/{id}/take", get(routes::v2::get_exam_take))
        .route("/api/exams/{id}/start", post(routes::v2::start_exam_by_id))
        .route("/api/exams/{id}/sub-exams", get(routes::v2::list_sub_exams))
        .route("/api/attempts/{attempt_id}/autosave", post(routes::v2::autosave_attempt))
        .route("/api/attempts/{attempt_id}/resume", get(routes::v2::resume_attempt))
        .route("/api/attempts/{attempt_id}/cheat-log", post(routes::v2::log_cheat_event))
        .route("/api/attempts/{attempt_id}/check-question", post(routes::v2::check_practice_question))
        .route("/api/submissions/{id}/review", get(routes::v2::get_submission_review))
        .route(
            "/api/submissions/{id}/diagnostic",
            get(routes::reports_v4::get_submission_diagnostic),
        )
        .route(
            "/api/submissions/{id}/diagnostic-html",
            get(routes::reports_v4::get_submission_diagnostic_html),
        )
        .route(
            "/api/submissions/{id}/sync-mistakes",
            post(routes::exam_studio::sync_submission_mistakes),
        )
        .route(
            "/api/submissions/{id}/create-remedial-exam",
            post(routes::v2::create_remedial_exam_from_submission),
        )
        .route(
            "/api/submissions/{id}/questions/{qid}/override",
            post(routes::v2::override_essay_grade),
        )
        .route("/api/media/upload", post(routes::v2::upload_media))
        // Structured Question Banks & Public Community Discovery (static BEFORE {id}!)
        .route("/api/banks", get(routes::v2::list_banks).post(routes::v2::create_bank))
        .route("/api/banks/check-slug", get(routes::v2::check_bank_slug))
        .route(
            "/api/banks/{id}",
            get(routes::v2::get_bank)
                .patch(routes::v2::update_bank)
                .delete(routes::v2::delete_bank),
        )
        .route("/api/banks/{id}/questions", get(routes::v2::list_bank_questions))
        .route("/api/banks/{id}/import-questions", post(routes::v2::import_questions_to_bank))
        .route("/api/public/banks", get(routes::v2::list_public_banks))
        .route("/api/public/banks/{slug}", get(routes::v2::get_public_bank_by_slug))
        .route("/api/public/banks/{slug}/clone", post(routes::v2::clone_public_bank_by_slug))
        // Exam Matrices, Public Community Discovery & Sub-Exams
        .route("/api/matrices", get(routes::v2::list_matrices).post(routes::v2::create_matrix))
        .route(
            "/api/matrices/{id}",
            get(routes::v2::get_matrix_by_id)
                .patch(routes::v2::update_matrix)
                .delete(routes::v2::delete_matrix),
        )
        .route("/api/matrices/{id}/generate-sub-exams", post(routes::v2::generate_sub_exams_endpoint))
        .route("/api/public/matrices", get(routes::v2::list_public_matrices))
        .route("/api/public/matrices/{slug}", get(routes::v2::get_public_matrix_by_slug))
        .route("/api/public/matrices/{slug}/clone", post(routes::v2::clone_public_matrix_by_slug))
        .route(
            "/api/public/matrices/{slug}/create-exam",
            post(routes::v2::create_exam_from_public_matrix),
        )
        // Mistake Notebook v2 & Public Mistake Decks (static BEFORE {id}!)
        .route(
            "/api/mistakes",
            get(routes::v2::list_mistakes).post(routes::v2::create_manual_mistake),
        )
        .route(
            "/api/mistakes/spaced-session",
            get(routes::exam_studio::get_mistakes_spaced_session),
        )
        .route("/api/mistakes/create-review-exam", post(routes::v2::create_mistake_review_exam))
        .route("/api/mistakes/share-deck", post(routes::v2::share_mistake_deck))
        .route("/api/mistakes/{id}/toggle-mastered", post(routes::v2::toggle_mistake_mastered))
        .route("/api/mistakes/{id}/review", post(routes::v2::review_mistake_sm2))
        .route("/api/public/mistake-decks", get(routes::v2::list_public_mistake_decks))
        .route(
            "/api/public/mistake-decks/{slug}",
            get(routes::v2::get_public_mistake_deck_by_slug),
        )
        .route(
            "/api/public/mistakes/{slug}",
            get(routes::v2::get_public_mistake_deck_by_slug),
        )
        // Submissions & On-Demand AI Explanation (Normal + SSE Stream)
        .route("/api/submissions/mine", get(routes::exams::my_submissions))
        .route("/api/submissions/me", get(routes::exams::my_submissions))
        .route("/api/ai/explain-question", post(routes::exams::explain_question))
        .route(
            "/api/ai/explain-question/stream",
            post(routes::exams::explain_question_stream),
        )
        .route(
            "/api/ai/explain-wrong/stream",
            post(routes::ai_stream::explain_wrong_answer_stream),
        )
        .route(
            "/api/ai/hint/stream",
            post(routes::ai_stream::socratic_hint_stream),
        )
        .route(
            "/api/ai/ocr-fix/stream",
            post(routes::ai_stream::ocr_fix_stream),
        )
        // Shared Virtual Lab Library (Upgrade Module 2)
        .route(
            "/api/library",
            get(routes::library::list_library).post(routes::library::create_library_item),
        )
        .route(
            "/api/library/manifest",
            get(routes::library::list_library_manifest),
        )
        .route(
            "/api/library/match",
            get(routes::library::match_library),
        )
        .route(
            "/api/library/progress",
            post(routes::profile_radar::save_lab_progress),
        )
        .route(
            "/api/library/progress/mine",
            get(routes::profile_radar::get_my_lab_progress),
        )
        .route(
            "/api/library/{id}",
            get(routes::library::get_library_item)
                .patch(routes::library::update_library_item)
                .delete(routes::library::delete_library_item),
        )
        .route(
            "/api/library/{id}/verify",
            post(routes::library::verify_library_item),
        )
        .route(
            "/api/library/{id}/hide",
            post(routes::library::hide_library_item),
        )
        .route(
            "/api/library/{id}/upvote",
            post(routes::library::upvote_library_item),
        )
        .route(
            "/api/library/{id}/flag",
            post(routes::library::flag_library_item),
        )
        .route(
            "/api/library/{id}/record-use",
            post(routes::library::record_library_item_use),
        )
        // Wave 2 Interactive Curriculum Progress, Notes, Bookmarks & Anti-Farm Completion
        .route(
            "/api/learning/curriculum/progress",
            get(routes::learning::get_curriculum_progress),
        )
        .route(
            "/api/learning/curriculum/{lesson_id}/state",
            put(routes::learning::save_curriculum_lesson_state),
        )
        .route(
            "/api/learning/curriculum/{lesson_id}/complete",
            post(routes::learning::complete_curriculum_lesson),
        )
        // Learning paths
        .route(
            "/api/learning/extract-document",
            post(routes::learning::extract_learning_document),
        )
        .route(
            "/api/learning/onboarding-diagnostic",
            post(routes::learning::onboarding_diagnostic),
        )
        .route(
            "/api/learning/onboarding-diagnostic/stream",
            post(routes::speed_focus::onboarding_diagnostic_stream),
        )
        .route(
            "/api/learning/warmup",
            post(routes::speed_focus::warmup_learning),
        )
        .route(
            "/api/learning/diagnostic/{path_id}/explain-batch",
            post(routes::speed_focus::explain_diagnostic_batch),
        )
        .route(
            "/api/learning/paths/{path_id}/prefetch-module/{idx}",
            post(routes::speed_focus::prefetch_module),
        )
        // v8.0 AI Mastery Roadmaps SSE Pipeline (static routes BEFORE {id} params!)
        .route(
            "/api/learning/roadmaps",
            get(routes::learning::list_roadmaps_v8),
        )
        .route(
            "/api/learning/roadmaps/stream",
            post(routes::learning::stream_create_roadmap_v8),
        )
        .route(
            "/api/learning/roadmaps/{id}",
            get(routes::learning::get_roadmap_v8),
        )
        .route(
            "/api/learning/roadmaps/{id}/milestones/{milestone_id}/complete",
            post(routes::learning::complete_roadmap_milestone_v8),
        )
        .route(
            "/api/learning/roadmaps/{id}/milestones/{milestone_id}/more-exercises",
            post(routes::learning::generate_more_roadmap_exercises_v8),
        )
        // Deep Focus Pomodoro Sessions, Server-Authoritative Lockdown & Real Analytics Overview + SM-2
        .route(
            "/api/focus/lockdown/start",
            post(routes::speed_focus::start_focus_lockdown),
        )
        .route(
            "/api/focus/lockdown/{id}/violation",
            post(routes::speed_focus::record_focus_lockdown_violation),
        )
        .route(
            "/api/focus/lockdown/{id}/surrender",
            post(routes::speed_focus::surrender_focus_lockdown),
        )
        .route(
            "/api/focus/lockdown/{id}/complete",
            post(routes::speed_focus::complete_focus_lockdown),
        )
        .route(
            "/api/focus/lockdown/{id}/heartbeat",
            post(routes::speed_focus::focus_lockdown_heartbeat),
        )
        .route(
            "/api/focus/sessions",
            post(routes::speed_focus::save_focus_session),
        )
        .route(
            "/api/focus/sessions/mine",
            get(routes::speed_focus::list_my_focus_sessions),
        )
        // Pomodoro Co-Study Rooms & Reward Completion
        .route("/api/focus/rooms", post(routes::duel::create_costudy_room))
        .route("/api/focus/rooms/{code}", get(routes::duel::get_costudy_room))
        .route("/api/focus/rooms/{code}/join", post(routes::duel::join_costudy_room))
        .route("/api/focus/complete", post(routes::duel::complete_pomodoro_session))
        // 1v1 Live Quiz Duel & Weekly Leaderboard
        .route("/api/duels", post(routes::duel::create_duel))
        .route("/api/duels/active", get(routes::duel::list_active_duels))
        .route("/api/duels/{code}", get(routes::duel::get_duel))
        .route("/api/duels/{code}/join", post(routes::duel::join_duel))
        .route("/api/duels/{code}/answer", post(routes::duel::submit_duel_answer))
        .route("/api/leaderboard/weekly", get(routes::duel::get_weekly_leaderboard))
        .route(
            "/api/leaderboards/hub",
            get(routes::v7_social_events::get_leaderboards_hub),
        )
        // Social Friendships, Discovery, Affinity, Relationships & Nicknames
        .route("/api/friends", get(routes::friends::list_friends))
        .route(
            "/api/friends/affinity",
            get(routes::v7_social_events::get_friends_affinity),
        )
        .route("/api/friends/requests", get(routes::friends::list_friend_requests))
        .route("/api/friends/search", get(routes::friends::search_friends))
        .route("/api/friends/request", post(routes::friends::send_friend_request))
        .route(
            "/api/friends/{user_id}/relationship",
            post(routes::v7_social_events::set_friend_relationship),
        )
        .route(
            "/api/friends/{user_id}/relationship/respond",
            post(routes::v7_social_events::respond_friend_relationship),
        )
        .route(
            "/api/friends/{user_id}/nickname",
            put(routes::v7_social_events::set_friend_nickname),
        )
        .route("/api/friends/{id}/respond", post(routes::friends::respond_friend_request))
        .route("/api/friends/block", post(routes::friends::block_user))
        .route("/api/friends/block/{user_id}", delete(routes::friends::unblock_user))
        .route("/api/friends/{user_id}", delete(routes::friends::unfriend_user))
        .route(
            "/api/users/by-username/{username}/public-profile",
            get(routes::profile_radar::get_public_profile_by_username),
        )
        .route(
            "/api/analytics/overview",
            get(routes::speed_focus::get_analytics_overview),
        )
        .route(
            "/api/analytics/knowledge-radar",
            get(routes::profile_radar::get_knowledge_radar),
        )
        // Wave 4 Track 4A: Personalized Competency Graph + Career Compass (RIASEC + Cached Gemini Advisor)
        .route(
            "/api/career/profile",
            get(routes::career::get_career_profile),
        )
        .route(
            "/api/career/riasec",
            post(routes::career::save_career_riasec),
        )
        .route(
            "/api/career/advisor",
            post(routes::career::generate_career_advisor),
        )
        .route(
            "/api/analytics/sm2/{id}/review",
            post(routes::speed_focus::review_sm2_item),
        )
        // Classroom LMS v2.5
        .route(
            "/api/classes/{id}/settings",
            patch(routes::classroom::update_class_settings),
        )
        .route(
            "/api/classes/{id}/regenerate-code",
            post(routes::classroom::regenerate_join_code),
        )
        .route(
            "/api/classes/{id}/members",
            get(routes::classroom::get_class_members),
        )
        .route(
            "/api/classes/{id}/pending/{student_id}/approve",
            post(routes::classroom::approve_pending_student),
        )
        .route(
            "/api/classes/{id}/pending/{student_id}/reject",
            post(routes::classroom::reject_pending_student),
        )
        .route(
            "/api/classes/{id}/students/{student_id}/ban",
            post(routes::classroom::ban_student),
        )
        .route(
            "/api/classes/{id}/posts",
            get(routes::classroom::list_class_posts).post(routes::classroom::create_class_post),
        )
        .route(
            "/api/classes/{id}/posts/{post_id}",
            delete(routes::classroom::delete_class_post),
        )
        .route(
            "/api/classes/{id}/posts/{post_id}/pin",
            post(routes::classroom::toggle_pin_post),
        )
        .route(
            "/api/classes/{id}/posts/{post_id}/ack",
            post(routes::classroom::ack_class_post),
        )
        .route(
            "/api/classes/{id}/posts/{post_id}/ack-status",
            get(routes::classroom::get_post_ack_status),
        )
        .route(
            "/api/classes/{id}/posts/{post_id}/comments",
            post(routes::classroom::add_post_comment),
        )
        .route(
            "/api/classes/{id}/assignments",
            get(routes::classroom::list_assignments).post(routes::classroom::create_assignment),
        )
        .route(
            "/api/classes/{id}/assignments/{assignment_id}",
            delete(routes::classroom::delete_assignment),
        )
        .route(
            "/api/classes/{id}/assignments/{assignment_id}/submit",
            post(routes::classroom::submit_assignment),
        )
        .route(
            "/api/classes/{id}/assignments/{assignment_id}/submissions",
            get(routes::classroom::list_assignment_submissions),
        )
        .route(
            "/api/classes/{id}/assignments/{assignment_id}/submissions/{sub_id}/grade",
            post(routes::classroom::grade_assignment_submission),
        )
        .route(
            "/api/classes/{id}/assignments/{assignment_id}/remind",
            post(routes::classroom::remind_unsubmitted),
        )
        .route(
            "/api/classes/{id}/gradebook",
            get(routes::classroom::get_class_gradebook),
        )
        .route(
            "/api/classes/{id}/leaderboard",
            get(routes::classroom::get_class_leaderboard),
        )
        // Teacher Badge Studio v7
        .route(
            "/api/teacher/badges",
            get(routes::v7_social_events::list_teacher_badges)
                .post(routes::v7_social_events::create_teacher_badge),
        )
        .route(
            "/api/teacher/badges/{id}",
            delete(routes::v7_social_events::delete_teacher_badge),
        )
        // Class & Community Funds + Chat Room Skins + Group Buffs
        .route(
            "/api/funds/{scope}/{target_id}",
            get(routes::v7_social_events::get_group_fund_endpoint),
        )
        .route(
            "/api/funds/{scope}/{target_id}/contribute",
            post(routes::v7_social_events::contribute_group_fund_endpoint),
        )
        .route(
            "/api/funds/{scope}/{target_id}/unlock-skin",
            post(routes::v7_social_events::unlock_group_fund_skin_endpoint),
        )
        .route(
            "/api/funds/{scope}/{target_id}/activate-buff",
            post(routes::v7_social_events::activate_group_fund_buff_endpoint),
        )
        // Events & Interactive Minigames Hub v7
        .route(
            "/api/events/hub",
            get(routes::v7_social_events::get_events_hub),
        )
        .route(
            "/api/events/minigames/speed-blitz/submit",
            post(routes::v7_social_events::submit_speed_blitz),
        )
        .route(
            "/api/events/boss-raid",
            get(routes::v7_social_events::get_boss_raid_endpoint),
        )
        .route(
            "/api/events/boss-raid/attack",
            post(routes::v7_social_events::attack_boss_raid_endpoint),
        )
        .route(
            "/api/events/streak-survival/checkin",
            post(routes::v7_social_events::checkin_streak_survival),
        )
        // Real-Time Presence Heartbeat (Members + Guests) & Admin v3 Online Inspector + Room Governance
        .route(
            "/api/presence/heartbeat",
            post(routes::v7_social_events::presence_heartbeat),
        )
        .route(
            "/api/admin/v3/online-inspector",
            get(routes::v7_social_events::get_admin_online_inspector),
        )
        .route(
            "/api/admin/v3/moderation/rooms",
            get(routes::v7_social_events::list_admin_moderation_rooms),
        )
        .route(
            "/api/admin/v3/moderation/rooms/{scope}/{id}/action",
            post(routes::v7_social_events::perform_admin_room_moderation_v7),
        )
        // Notifications Center
        .route(
            "/api/notifications",
            get(routes::classroom::list_notifications),
        )
        .route(
            "/api/notifications/{id}/read",
            post(routes::classroom::mark_notification_read),
        )
        .route(
            "/api/notifications/read-all",
            post(routes::classroom::mark_all_notifications_read),
        )
        // Interactive Lesson Studio v2.0
        .route(
            "/api/lessons",
            get(routes::classroom::list_lessons).post(routes::classroom::create_lesson),
        )
        .route(
            "/api/lessons/{id}",
            get(routes::classroom::get_lesson)
                .patch(routes::classroom::update_lesson)
                .delete(routes::classroom::delete_lesson),
        )
        .route(
            "/api/lessons/{id}/assign",
            post(routes::classroom::assign_lesson_to_classes),
        )
        .route(
            "/api/lessons/{id}/publish-library",
            post(routes::classroom::publish_lesson_to_library),
        )
        // Bank & Exam Clone / Fork
        .route(
            "/api/banks/{id}/clone",
            post(routes::classroom::clone_bank),
        )
        .route(
            "/api/exams/{id}/clone-public",
            post(routes::classroom::clone_public_exam),
        )
        // Knowledge Flywheel, JSON Mindmap, Socratic Hint & Photo-to-Study
        .route(
            "/api/learning/socratic-hint",
            post(routes::learning::socratic_hint),
        )
        .route(
            "/api/learning/readiness-report",
            get(routes::reports_v4::get_student_readiness_report),
        )
        .route(
            "/api/learning/knowledge-graph",
            get(routes::reports_v4::get_curriculum_knowledge_graph),
        )
        .route(
            "/api/exams/{id}/quality-audit",
            get(routes::reports_v4::get_exam_quality_audit),
        )
        .route(
            "/api/exams/{id}/integrity-report",
            get(routes::reports_v4::get_exam_integrity_report),
        )
        .route(
            "/api/matrices/{id}/blueprint-audit",
            get(routes::reports_v4::get_matrix_blueprint_audit),
        )
        .route(
            "/api/classes/{id}/learning-insights",
            get(routes::reports_v4::get_class_learning_insights),
        )
        .route(
            "/api/classes/{id}/summary-sheet.html",
            get(routes::reports_v4::get_class_summary_sheet_html),
        )
        .route(
            "/api/learning/photo-to-study",
            post(routes::learning::photo_to_study),
        )
        .route(
            "/api/learning/diagnostic/{path_id}/submit",
            post(routes::learning::submit_diagnostic),
        )
        .route(
            "/api/learning/paths",
            get(routes::learning::list_paths),
        )
        .route(
            "/api/learning/paths/{path_id}",
            get(routes::learning::get_path).delete(routes::learning::delete_path),
        )
        .route(
            "/api/learning/paths/{path_id}/generate-modules/stream",
            post(routes::learning::generate_modules_stream),
        )
        .route(
            "/api/learning/paths/{path_id}/modules/{module_id}/mindmap",
            post(routes::learning::generate_module_mindmap),
        )
        .route(
            "/api/learning/paths/{path_id}/modules/{module_id}/generate-lab",
            post(routes::learning::generate_virtual_lab),
        )
        .route(
            "/api/learning/paths/{path_id}/modules/{module_id}/regenerate-lesson",
            post(routes::learning::regenerate_lesson_module),
        )
        .route(
            "/api/learning/paths/{path_id}/modules/{module_id}/complete",
            post(routes::learning::complete_module),
        )
        // MetaLearn Coin Economy & Outbox Sync v3.0 Ultra + Unified Shop v4/v6/v7 Single Source of Truth
        .route("/api/shop/catalog", get(routes::economy::get_unified_shop_catalog))
        .route("/api/shop/combos", get(routes::economy::list_shop_combos))
        .route("/api/shop/purchase", post(routes::economy::unified_shop_purchase))
        .route("/api/shop/equip", put(routes::economy::unified_shop_equip))
        .route("/api/shop/batch-buy", post(routes::shop_v7::shop_batch_buy))
        .route("/api/shop/batch-upgrade", post(routes::shop_v7::shop_batch_upgrade))
        .route("/api/shop/upgrade-direct", post(routes::shop_v7::shop_upgrade_direct))
        .route("/api/shop/bundles", get(routes::shop_v7::list_shop_bundles_v7))
        .route(
            "/api/shop/bundles/equip",
            post(routes::shop_v7::equip_shop_bundle_v7),
        )
        .route(
            "/api/shop/bundles/{id}/buy",
            post(routes::shop_v7::buy_shop_bundle_v7),
        )
        .route("/api/shop/compendium", get(routes::shop_v7::get_shop_compendium))
        .route(
            "/api/shop/compendium/claim",
            post(routes::shop_v7::claim_compendium_milestone),
        )
        .route("/api/shop/gacha", get(routes::shop_v7::get_gacha_info))
        .route("/api/shop/gacha/roll", post(routes::shop_v7::roll_gacha_v7))
        .route("/api/shop/chests/buy", post(routes::shop_v7::buy_mystery_chest_v7))
        .route("/api/shop/chests/open", post(routes::shop_v7::open_mystery_chest_v7))
        // P2P Marketplace & 1-1 Atomic Escrow Trade v7
        .route(
            "/api/market/listings",
            get(routes::shop_v7::list_market_listings)
                .post(routes::shop_v7::create_market_listing),
        )
        .route(
            "/api/market/listings/{id}/buy",
            post(routes::shop_v7::buy_market_listing),
        )
        .route(
            "/api/market/listings/{id}",
            delete(routes::shop_v7::cancel_market_listing),
        )
        .route("/api/market/trades", get(routes::shop_v7::list_p2p_trades))
        .route(
            "/api/market/trades/offer",
            post(routes::shop_v7::create_p2p_trade_offer),
        )
        .route(
            "/api/market/trades/{id}/accept",
            post(routes::shop_v7::accept_p2p_trade_offer),
        )
        .route(
            "/api/market/trades/{id}/cancel",
            post(routes::shop_v7::cancel_p2p_trade_offer),
        )
        .route(
            "/api/economy/combos/{id}/purchase",
            post(routes::economy::purchase_shop_combo),
        )
        .route(
            "/api/economy/combos/{id}/apply",
            post(routes::economy::apply_shop_combo),
        )
        .route("/api/economy/catalog", get(routes::economy::get_catalog))
        .route("/api/economy/info", get(routes::economy::get_economy_info))
        .route("/api/economy/rotation", get(routes::economy::get_weekly_rotation))
        .route(
            "/api/economy/upgrade-cosmetic",
            post(routes::economy::upgrade_cosmetic_tier),
        )
        .route("/api/economy/wallet", get(routes::economy::get_wallet))
        .route("/api/economy/earn", post(routes::economy::earn_coins))
        .route("/api/economy/checkin", post(routes::economy::daily_checkin))
        .route("/api/economy/purchase", post(routes::economy::purchase_item))
        .route("/api/economy/equip", put(routes::economy::equip_loadout))
        .route(
            "/api/economy/presets",
            get(routes::economy::list_presets).post(routes::economy::create_preset),
        )
        .route(
            "/api/economy/presets/unlock-slot",
            post(routes::economy::unlock_preset_slot),
        )
        .route(
            "/api/economy/presets/{id}",
            put(routes::economy::update_preset).delete(routes::economy::delete_preset),
        )
        .route(
            "/api/economy/presets/{id}/equip",
            post(routes::economy::equip_preset_by_id),
        )
        .route("/api/economy/ledger", get(routes::economy::list_ledger))
        .route("/api/economy/mlc-ledger", get(bounty::list_mlc_ledger))
        .route("/api/economy/exam-shop", get(bounty::get_exam_shop))
        .route(
            "/api/economy/exam-shop/purchase",
            post(bounty::purchase_exam_shop_item),
        )
        .route(
            "/api/economy/exam-shop/equip",
            put(bounty::equip_exam_shop_item),
        )
        .route("/api/economy/sync-outbox", post(routes::economy::sync_outbox))
        .route("/api/economy/mystery-box", post(routes::economy_v3::open_mystery_box))
        .route("/api/economy/mystery-box/open", post(routes::economy_v3::open_mystery_box))
        .route("/api/economy/utility", post(routes::economy_v3::buy_utility))
        .route("/api/economy/utilities/buy", post(routes::economy_v3::buy_utility))
        .route("/api/economy/gift-mlc", post(routes::economy_v3::gift_mlc))
        .route("/api/economy/gift", post(routes::economy_v3::gift_mlc))
        .route("/api/economy/pet", put(routes::economy_v3::update_pet))
        .route("/api/economy/pet/feed", post(routes::economy_v3::feed_pet))
        .route(
            "/api/economy/pet/breakthrough",
            post(routes::economy_v3::pet_breakthrough),
        )
        .route("/api/economy/audio-prefs", put(routes::economy_v3::save_audio_prefs))
        // User Inbox Center & Giftcode Redemption
        .route("/api/inbox", get(routes::inbox::list_inbox))
        .route("/api/inbox/claim-all", post(routes::inbox::claim_all_mails))
        .route("/api/inbox/{id}", delete(routes::inbox::delete_mail))
        .route("/api/inbox/{id}/read", post(routes::inbox::mark_mail_read))
        .route("/api/inbox/{id}/claim", post(routes::inbox::claim_mail))
        .route("/api/giftcodes/redeem", post(routes::inbox::redeem_giftcode))
        // Daily/Weekly Quest Engine & Unified Motivation Loop
        .route("/api/search/global", get(routes::search::global_search))
        .route("/api/quests", get(routes::quests::get_quests))
        .route("/api/quests/study-pass", get(routes::quests::get_study_pass))
        .route(
            "/api/quests/study-pass/activate-premium",
            post(routes::quests::activate_study_pass_premium),
        )
        .route(
            "/api/quests/study-pass/claim",
            post(routes::quests::claim_study_pass_tier),
        )
        .route("/api/achievements/mine", get(routes::quests::get_my_achievements))
        .route(
            "/api/quests/motivation-summary",
            get(routes::quests::get_motivation_summary),
        )
        .route("/api/quests/track", post(routes::quests::track_quest))
        .route("/api/quests/claim-all", post(routes::quests::claim_all_quests))
        .route("/api/quests/{id}/claim", post(routes::quests::claim_quest))
        .route(
            "/api/quests/milestone/{pct}/claim",
            post(routes::quests::claim_daily_milestone),
        )
        .route(
            "/api/quests/milestones/{pct}/claim",
            post(routes::quests::claim_daily_milestone),
        )
        // Unified Realtime WebSocket & Chat Engine
        .route("/api/ws/realtime", get(routes::chat::realtime_ws_handler))
        .route("/ws/chat", get(routes::chat::realtime_ws_handler))
        .route("/api/chat/channels", get(routes::chat::list_channels))
        .route("/api/chat/rooms", post(routes::chat::create_room))
        .route(
            "/api/chat/channels/{id}/messages",
            get(routes::chat::list_messages).post(routes::chat::post_message),
        )
        .route(
            "/api/chat/channels/{id}/sync",
            get(routes::chat::sync_messages),
        )
        .route(
            "/api/chat/channels/{id}/read",
            post(routes::chat::mark_channel_read),
        )
        .route(
            "/api/chat/channels/{id}/settings",
            patch(routes::chat::update_room_settings),
        )
        .route(
            "/api/chat/channels/{id}/members",
            get(routes::chat::list_room_members),
        )
        .route(
            "/api/chat/channels/{id}/members/role",
            post(routes::chat::update_room_member_role),
        )
        .route(
            "/api/chat/channels/{id}/members/restrict",
            post(routes::chat::restrict_room_member),
        )
        .route(
            "/api/chat/channels/{id}/members/kick",
            post(routes::chat::kick_room_member),
        )
        .route(
            "/api/chat/channels/{id}/members/ban",
            post(routes::chat::ban_room_member),
        )
        .route(
            "/api/chat/channels/{id}/disband",
            post(routes::chat::disband_room),
        )
        .route(
            "/api/chat/channels/{id}/audit-logs",
            get(routes::chat::list_room_audit_logs),
        )
        .route("/api/chat/messages/{id}", delete(routes::chat::delete_message))
        .route("/api/chat/messages/{id}/react", post(routes::chat::react_message))
        .route("/api/chat/dm/{user_id}", post(routes::chat::open_dm_channel))
        .route("/api/chat/users/search", get(routes::chat::search_chat_users))
        .route("/api/chat/report", post(routes::chat::report_message))
        .route("/api/chat/mute", post(routes::chat::mute_chat_user))
        // SSRF-Safe Custom Audio URI Resolver, Range Proxy & Neural TTS Engine
        .route("/api/audio/resolve", post(routes::audio::resolve_audio_uri))
        .route("/api/audio/proxy", get(routes::audio::proxy_audio_stream))
        .route("/api/audio/voices", get(routes::audio::list_tts_voices))
        .route("/api/audio/tts", post(routes::audio::synthesize_tts))
        // Return JSON 404 for unknown /api/* routes instead of SPA index.html
        .route("/api/{*rest}", any(api_not_found))
        // Dynamic JSON compression: Brotli (Fastest) + Gzip (Fastest) strictly for JSON `/api/*` payloads > 1KB.
        // Binary media (`/api/media/{id}`) and pre-compressed static files bypass `CompressionLayer` (0% wasted CPU).
        .layer(
            CompressionLayer::new()
                .br(true)
                .gzip(true)
                .quality(CompressionLevel::Fastest)
                .compress_when(SizeAbove::new(1024)),
        );

    // Mount `/api/media/{id}` OUTSIDE `CompressionLayer` so images / 302 Cloudinary redirects are NEVER re-compressed.
    let api_router = Router::new()
        .route("/api/media/{id}", get(routes::v2::get_media))
        .merge(api_router)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            maintenance_guard_middleware,
        ))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            telemetry_middleware,
        ))
        .layer(middleware::from_fn_with_state(limiter, rate_limit_middleware));

    let static_dir = cfg.static_dir.clone();
    let index_html = static_dir.join("index.html");
    tracing::info!(static_dir = %static_dir.display(), "Serving pre-compressed SPA static assets");

    // Serve build-time pre-compressed `.br` and `.gz` static files directly with 0% compression CPU.
    // CRITICAL: `/assets/*` and missing static files (`.js`, `.css`, `.wasm`, etc.) MUST return HTTP 404
    // and NEVER fall through to `index.html` (which causes MIME errors and Service Worker cache poisoning).
    let assets_service = ServeDir::new(static_dir.join("assets"))
        .precompressed_br()
        .precompressed_gzip();
    let spa = ServeDir::new(&static_dir)
        .precompressed_br()
        .precompressed_gzip()
        .fallback(
            ServeFile::new(index_html)
                .precompressed_br()
                .precompressed_gzip(),
        );
    let spa_with_cache = Router::new()
        .nest_service("/assets", assets_service)
        .fallback_service(spa)
        .layer(middleware::from_fn(static_cache_headers_middleware));

    let app = api_router
        .fallback_service(spa_with_cache)
        .layer(middleware::from_fn(security_headers_middleware))
        .layer(DefaultBodyLimit::max(25 * 1024 * 1024))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state.clone());

    let addr = SocketAddr::from(([0, 0, 0, 0], cfg.port));
    tracing::info!(%addr, "MetaLearn AI backend listening");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");

    // Non-blocking startup L1 cache warming AFTER port bind so cold users never hit cold misses!
    tokio::spawn(warm_hot_caches(state.clone()));

    // Periodic 60s bounded RAM hygiene sweeper (prunes expired presence, slow-mode maps, idle proctor rooms)
    {
        let hygiene_state = state.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(std::time::Duration::from_secs(60));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                interval.tick().await;
                let now_ms = chrono::Utc::now().timestamp_millis();
                hygiene_state.realtime.prune_stale_state(now_ms);
                hygiene_state
                    .proctor_hub
                    .prune_stale_participants(now_ms, 10 * 60 * 1000);
                hygiene_state
                    .cheat_log_batcher
                    .prune_stale_recent(now_ms, 2 * 60 * 60 * 1000);
            }
        });
    }

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .expect("HTTP server exited with error");

    // Drop state (and background/submit/cheat-log/chat/audit senders) so workers drain cleanly to MongoDB before exit.
    drop(state);
    let _ = tokio::time::timeout(std::time::Duration::from_secs(10), submit_pipeline_join).await;
    let _ = tokio::time::timeout(std::time::Duration::from_secs(8), cheat_log_batcher_join).await;
    let _ = tokio::time::timeout(std::time::Duration::from_secs(5), worker_join).await;
    let _ = tokio::time::timeout(std::time::Duration::from_secs(5), chat_persist_join).await;
    let _ = tokio::time::timeout(std::time::Duration::from_secs(5), audit_batcher_join).await;
    let _ = tokio::time::timeout(
        std::time::Duration::from_secs(5),
        focus_telemetry_batcher_join,
    )
    .await;
    tracing::info!("MetaLearn AI backend shutdown complete");
}

/// Asynchronous Startup Cache Warming (`warm_hot_caches`):
/// Runs strictly AFTER TCP bind succeeds so first users experience sub-5ms L1 cache HITs
/// across system config, shop catalog overrides/stocks, featured exams, hot exam answer keys,
/// library manifest, and study leaderboard.
async fn warm_hot_caches(state: AppState) {
    let Ok(db) = state.db.get().await else {
        return;
    };
    let t0 = Instant::now();

    let (
        _,
        _,
        _,
        _,
        featured_res,
        public_catalog_res,
        lib_res,
        lb_res,
        recent_exams_res,
    ) = tokio::join!(
        routes::admin_v3::load_runtime_config(&state, &db),
        routes::bootstrap::load_active_broadcasts_cached(&state, &db),
        routes::admin_v3::load_shop_overrides_cached(&state, &db),
        routes::economy::load_limited_stocks_map_cached(&state, &db),
        routes::exams::load_featured_exams_metas(&db),
        routes::exam_studio::load_public_exam_catalog_swr(&state, &db),
        routes::library::load_library_manifest_projected(&state),
        routes::v7_social_events::build_leaderboards_hub_payload(&db, "study", "public", None),
        async {
            use crate::db_collections::ConsolidatedDbExt;
            use futures_util::TryStreamExt;
            use mongodb::bson::doc;
            match crate::cpu_guard::measure_db(
                db.col::<crate::models::Exam>("exams")
                    .find(doc! {
                        "is_published": true,
                        "deleted_at": null,
                    })
                    .sort(doc! { "updated_at": -1 })
                    .limit(10),
            )
            .await
            {
                Ok(cur) => cur.try_collect::<Vec<crate::models::Exam>>().await.unwrap_or_default(),
                Err(_) => Vec::new(),
            }
        }
    );

    if let Ok(metas) = featured_res {
        state
            .cache
            .featured_exams
            .insert("default".to_string(), metas.clone())
            .await;
        if let Ok(entry) = crate::cache::PreSerializedEntry::from_json_value(
            &metas,
            crate::cache::CacheNamespace::Exams,
            std::time::Duration::from_secs(45),
            std::time::Duration::from_secs(300),
        ) {
            let key = state
                .cache
                .build_http_key(crate::cache::CacheNamespace::Exams, "featured_exams:default");
            state.cache.http_bytes.insert(key, entry).await;
        }
    }
    if let Ok((catalog, _)) = public_catalog_res {
        let default_q = routes::exam_studio::PublicExamsQuery::default();
        let canonical_key = routes::exam_studio::build_public_exams_canonical_key(&default_q);
        let resp_json = routes::exam_studio::query_public_exams_in_ram(
            &catalog,
            &default_q,
            &std::collections::HashSet::new(),
        );
        if let Ok(entry) = crate::cache::PreSerializedEntry::from_json_value(
            &resp_json,
            crate::cache::CacheNamespace::Exams,
            std::time::Duration::from_secs(60),
            std::time::Duration::from_secs(300),
        ) {
            let key = state
                .cache
                .build_http_key(crate::cache::CacheNamespace::Exams, &canonical_key);
            state.cache.http_bytes.insert(key, entry).await;
        }
    }
    if let Ok((manifest, _)) = lib_res {
        let visible: Vec<_> = manifest.into_iter().filter(|it| !it.is_hidden).collect();
        if let Ok(entry) = crate::cache::PreSerializedEntry::from_json_value(
            &visible,
            crate::cache::CacheNamespace::Lessons,
            std::time::Duration::from_secs(60),
            std::time::Duration::from_secs(300),
        ) {
            let key = state
                .cache
                .build_http_key(crate::cache::CacheNamespace::Lessons, "library_manifest:public");
            state.cache.http_bytes.insert(key, entry).await;
        }
    }
    if let Ok(lb_val) = lb_res {
        state
            .cache
            .leaderboards_hub_cache
            .insert("hub:study:public:all".to_string(), lb_val)
            .await;
    }

    let mut warmed_exams = 0usize;
    for exam in recent_exams_res {
        let code_norm = crate::auth::normalize_custom_code(&exam.share_code)
            .unwrap_or_else(|_| exam.share_code.to_ascii_lowercase());
        state.cache.put_exam_cached(&code_norm, &exam).await;
        warmed_exams += 1;
    }

    tracing::info!(
        elapsed_ms = t0.elapsed().as_millis(),
        warmed_exams,
        cache_bytes_used = state.cache.bytes_used(),
        "Startup L1 hot caches warmed successfully"
    );
}

async fn api_not_found() -> AppError {
    AppError::not_found("Không tìm thấy endpoint API yêu cầu.")
}

pub const SECURITY_CSP_HEADER: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com https://s.ytimg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'";

/// Production security response headers middleware applied to every API & SPA response.
pub async fn security_headers_middleware(req: Request, next: Next) -> Response {
    let mut resp = next.run(req).await;
    let headers = resp.headers_mut();
    headers
        .entry(header::X_CONTENT_TYPE_OPTIONS)
        .or_insert_with(|| HeaderValue::from_static("nosniff"));
    headers
        .entry(header::X_FRAME_OPTIONS)
        .or_insert_with(|| HeaderValue::from_static("DENY"));
    headers
        .entry(header::REFERRER_POLICY)
        .or_insert_with(|| HeaderValue::from_static("strict-origin-when-cross-origin"));
    headers
        .entry(header::CONTENT_SECURITY_POLICY)
        .or_insert_with(|| HeaderValue::from_static(SECURITY_CSP_HEADER));
    resp
}

pub const STATIC_IMMUTABLE_CACHE_CONTROL: &str = "public, max-age=31536000, immutable";
pub const STATIC_NO_CACHE_CONTROL: &str = "no-cache";

/// Returns `true` when the request path points to a WebAssembly binary (`.wasm`).
pub fn is_wasm_asset_path(path: &str) -> bool {
    path.trim().to_ascii_lowercase().ends_with(".wasm")
}

/// Returns `true` when the request path points to a JS/ES module file (`.js` / `.mjs`).
pub fn is_js_asset_path(path: &str) -> bool {
    let lower = path.trim().to_ascii_lowercase();
    lower.ends_with(".js") || lower.ends_with(".mjs")
}

/// Returns `true` when a path explicitly targets a static asset file that must NEVER receive an HTML SPA fallback.
pub fn is_strict_static_asset_path(path: &str) -> bool {
    let lower = path.trim().to_ascii_lowercase();
    if lower.starts_with("/assets/") {
        return true;
    }
    let last_segment = lower.rsplit('/').next().unwrap_or("");
    if last_segment.is_empty() || !last_segment.contains('.') {
        return false;
    }
    if matches!(lower.as_str(), "/index.html") || lower.ends_with(".html") || lower.ends_with(".htm") {
        return false;
    }
    matches!(
        last_segment.rsplit('.').next().unwrap_or(""),
        "js" | "mjs"
            | "css"
            | "wasm"
            | "map"
            | "svg"
            | "png"
            | "jpg"
            | "jpeg"
            | "webp"
            | "avif"
            | "gif"
            | "ico"
            | "woff"
            | "woff2"
            | "ttf"
            | "otf"
            | "json"
            | "webmanifest"
            | "txt"
            | "xml"
    )
}

/// Classifies the HTTP `Cache-Control` header for static SPA assets & client-side fallback routes:
/// - `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`, and extensionless non-`/api/*` SPA routes -> `no-cache`
/// - `/assets/*` and immutable static extensions (`.wasm`, `.woff2`, `.avif`, `.webp`, `.png`, `.svg`) -> `public, max-age=31536000, immutable`
pub fn classify_static_cache_control(path: &str) -> Option<&'static str> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Some(STATIC_NO_CACHE_CONTROL);
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower == "/api" || lower.starts_with("/api/") {
        return None;
    }

    // Never immutably cache HTML shell, service worker, or web manifest
    if matches!(
        lower.as_str(),
        "/" | "/index.html" | "/sw.js" | "/manifest.webmanifest"
    ) || lower.ends_with("/index.html")
        || lower.ends_with("/sw.js")
        || lower.ends_with("/manifest.webmanifest")
    {
        return Some(STATIC_NO_CACHE_CONTROL);
    }

    if lower.starts_with("/assets/")
        || lower.ends_with(".wasm")
        || lower.ends_with(".woff2")
        || lower.ends_with(".avif")
        || lower.ends_with(".webp")
        || lower.ends_with(".png")
        || lower.ends_with(".svg")
    {
        return Some(STATIC_IMMUTABLE_CACHE_CONTROL);
    }

    // SPA client route without static file extension (e.g. `/shop`, `/exam/ABC123`) -> `no-cache`
    let last_segment = lower.rsplit('/').next().unwrap_or("");
    if !last_segment.contains('.') {
        return Some(STATIC_NO_CACHE_CONTROL);
    }

    None
}

async fn static_cache_headers_middleware(req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    let mut resp = next.run(req).await;

    if resp.status().is_success() {
        let is_html_body = resp
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|ct| ct.to_ascii_lowercase().starts_with("text/html"));

        // Never let SPA index.html swallow a missing static asset (e.g. /assets/*.js or /*.wasm)
        if is_html_body && is_strict_static_asset_path(&path) {
            return axum::response::IntoResponse::into_response((
                axum::http::StatusCode::NOT_FOUND,
                [(header::CACHE_CONTROL, HeaderValue::from_static(STATIC_NO_CACHE_CONTROL))],
                "Static asset not found",
            ));
        }

        if let Some(cache_ctrl) = classify_static_cache_control(&path) {
            resp.headers_mut().insert(
                header::CACHE_CONTROL,
                HeaderValue::from_static(cache_ctrl),
            );
        }
        if is_wasm_asset_path(&path) && !is_html_body {
            resp.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/wasm"),
            );
        } else if is_js_asset_path(&path) && !is_html_body {
            resp.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/javascript; charset=utf-8"),
            );
        }
    }

    resp
}

fn build_cors(origin_cfg: &str) -> CorsLayer {
    let base = CorsLayer::new()
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            header::IF_NONE_MATCH,
            header::HeaderName::from_static("x-exam-room-token"),
            header::HeaderName::from_static("x-exam-guest-token"),
        ])
        .expose_headers([
            header::ETAG,
            header::CACHE_CONTROL,
            header::HeaderName::from_static("server-timing"),
            header::HeaderName::from_static("x-cache"),
            header::HeaderName::from_static("x-total-count"),
            header::HeaderName::from_static("x-next-cursor"),
        ]);

    if origin_cfg.trim() == "*" {
        base.allow_origin(Any)
    } else {
        let origins: Vec<HeaderValue> = origin_cfg
            .split(',')
            .filter_map(|s| HeaderValue::from_str(s.trim()).ok())
            .collect();
        if origins.is_empty() {
            base.allow_origin(Any)
        } else {
            base.allow_origin(origins).allow_credentials(true)
        }
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("Shutdown signal received; draining connections");
}

#[cfg(test)]
mod static_asset_cache_tests {
    use super::*;
    use axum::body::Body;
    use axum::http::StatusCode;
    use tower::ServiceExt;

    #[test]
    fn static_cache_control_classification_matches_spa_and_immutable_rules() {
        // Hashed JS & WASM assets -> 1-year immutable
        assert_eq!(
            classify_static_cache_control("/assets/app-123.js"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/assets/wasm_core_bg-abc.wasm"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );
        assert!(is_wasm_asset_path("/assets/wasm_core_bg-abc.wasm"));
        assert_eq!(
            classify_static_cache_control("/fonts/inter-var.woff2"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/icons/logo.svg"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/images/banner.avif"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/images/hero.webp"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/icons/badge.png"),
            Some(STATIC_IMMUTABLE_CACHE_CONTROL)
        );

        // HTML entry, service worker, manifest, and SPA fallback routes -> no-cache
        assert_eq!(
            classify_static_cache_control("/"),
            Some(STATIC_NO_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/index.html"),
            Some(STATIC_NO_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/sw.js"),
            Some(STATIC_NO_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/manifest.webmanifest"),
            Some(STATIC_NO_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/shop"),
            Some(STATIC_NO_CACHE_CONTROL)
        );
        assert_eq!(
            classify_static_cache_control("/exam/TOAN12"),
            Some(STATIC_NO_CACHE_CONTROL)
        );
        // API paths are never classified as static
        assert_eq!(classify_static_cache_control("/api/shop/catalog"), None);
    }

    #[tokio::test]
    async fn static_middleware_sets_immutable_cache_and_wasm_content_type() {
        let app = Router::new()
            .route(
                "/assets/wasm_core_bg-abc.wasm",
                get(|| async {
                    (
                        [(header::CONTENT_TYPE, "application/octet-stream")],
                        b"\0asm\x01\0\0\0".as_slice(),
                    )
                }),
            )
            .route("/index.html", get(|| async { "<!doctype html>" }))
            .route("/sw.js", get(|| async { "// sw" }))
            .layer(middleware::from_fn(static_cache_headers_middleware));

        let wasm_resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/assets/wasm_core_bg-abc.wasm")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(wasm_resp.status(), StatusCode::OK);
        assert_eq!(
            wasm_resp.headers().get(header::CACHE_CONTROL).unwrap(),
            STATIC_IMMUTABLE_CACHE_CONTROL
        );
        assert_eq!(
            wasm_resp.headers().get(header::CONTENT_TYPE).unwrap(),
            "application/wasm"
        );

        let idx_resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/index.html")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            idx_resp.headers().get(header::CACHE_CONTROL).unwrap(),
            STATIC_NO_CACHE_CONTROL
        );

        let sw_resp = app
            .oneshot(
                Request::builder()
                    .uri("/sw.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            sw_resp.headers().get(header::CACHE_CONTROL).unwrap(),
            STATIC_NO_CACHE_CONTROL
        );
    }

    #[tokio::test]
    async fn static_middleware_never_serves_html_for_missing_assets_and_sets_js_mime() {
        assert!(is_strict_static_asset_path("/assets/index-abc.js"));
        assert!(is_strict_static_asset_path("/assets/missing.js"));
        assert!(is_strict_static_asset_path("/assets/wasm_core_bg.wasm"));
        assert!(is_strict_static_asset_path("/foo.wasm"));
        assert!(!is_strict_static_asset_path("/"));
        assert!(!is_strict_static_asset_path("/index.html"));
        assert!(!is_strict_static_asset_path("/exam/T7VVZ8FH"));
        assert!(!is_strict_static_asset_path("/exam/r9hxx9"));

        let app = Router::new()
            .route(
                "/assets/index-ok.js",
                get(|| async {
                    (
                        [(header::CONTENT_TYPE, "text/plain")],
                        "console.log('ok');",
                    )
                }),
            )
            // Simulate a leaked SPA HTML fallback hitting a missing asset path
            .route(
                "/assets/missing-chunk.js",
                get(|| async {
                    (
                        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
                        "<!doctype html><html></html>",
                    )
                }),
            )
            .route(
                "/exam/T7VVZ8FH",
                get(|| async {
                    (
                        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
                        "<!doctype html><html></html>",
                    )
                }),
            )
            .layer(middleware::from_fn(static_cache_headers_middleware));

        let ok_js = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/assets/index-ok.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(ok_js.status(), StatusCode::OK);
        assert_eq!(
            ok_js.headers().get(header::CONTENT_TYPE).unwrap(),
            "application/javascript; charset=utf-8"
        );
        assert_eq!(
            ok_js.headers().get(header::CACHE_CONTROL).unwrap(),
            STATIC_IMMUTABLE_CACHE_CONTROL
        );

        let missing_js = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/assets/missing-chunk.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(missing_js.status(), StatusCode::NOT_FOUND);

        let exam_spa = app
            .oneshot(
                Request::builder()
                    .uri("/exam/T7VVZ8FH?fbclid=test123")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(exam_spa.status(), StatusCode::OK);
        assert_eq!(
            exam_spa.headers().get(header::CACHE_CONTROL).unwrap(),
            STATIC_NO_CACHE_CONTROL
        );
    }

    #[tokio::test]
    async fn v6_security_headers_middleware_and_runtime_pool_scaling() {
        let app = Router::new()
            .route("/api/ping", get(|| async { "pong" }))
            .layer(middleware::from_fn(security_headers_middleware));

        let resp = app
            .oneshot(
                Request::builder()
                    .uri("/api/ping")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        assert_eq!(
            resp.headers().get(header::X_CONTENT_TYPE_OPTIONS).unwrap(),
            "nosniff"
        );
        assert_eq!(resp.headers().get(header::X_FRAME_OPTIONS).unwrap(), "DENY");
        assert_eq!(
            resp.headers().get(header::REFERRER_POLICY).unwrap(),
            "strict-origin-when-cross-origin"
        );
        let csp = resp
            .headers()
            .get(header::CONTENT_SECURITY_POLICY)
            .unwrap()
            .to_str()
            .unwrap();
        assert!(csp.contains("default-src 'self'"));
        assert!(csp.contains("frame-ancestors 'none'"));

        let workers = resolve_tokio_worker_threads();
        assert!((2..=6).contains(&workers));

        let (min_pool, max_pool) = crate::db::resolve_mongo_pool_bounds();
        assert!(min_pool >= 1 && max_pool >= min_pool);
    }
}
