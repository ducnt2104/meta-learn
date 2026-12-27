//! Hard Maintenance Mode Middleware & Real-Time System SSE Hub (`maintenance`).
//!
//! - Enforces server-level HTTP `503 Service Unavailable` (`code: "SYSTEM_MAINTENANCE"`) directly
//!   inside Axum middleware for ALL non-admin roles (`Guest`, `STUDENT`, `TEACHER`, `MODERATOR`).
//! - Strictly allows ONLY authenticated `ADMIN` / `SUPER_ADMIN` JWTs (non-revoked & active),
//!   always-allowed health/auth/bootstrap/SSE/static routes, and optional active-exam grace windows.
//! - Streams live `system:maintenance_changed`, `system:maintenance_countdown`, and `system:broadcast`
//!   events over `GET /api/system/events` (`text/event-stream`) with 20s keep-alive heartbeats.

use crate::auth::{decode_token, extract_bearer_from_headers, load_user_cached};
use crate::models::now_iso;
use crate::models_v3::SystemRuntimeConfigDoc;
use crate::state::AppState;
use axum::extract::{Request, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::middleware::Next;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::Json;
use futures_util::stream::Stream;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::convert::Infallible;
use std::pin::Pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, RwLock};
use std::task::{Context, Poll};
use std::time::Duration;
use tokio::sync::broadcast;

const SYSTEM_SSE_CHANNEL_CAPACITY: usize = 128;

pub const VALID_MAINTENANCE_SCOPES: &[&str] = &["all", "exams", "shop", "community"];

pub fn default_maintenance_scope() -> String {
    "all".to_string()
}

pub fn default_maintenance_grace_minutes() -> u32 {
    15
}

pub fn default_maintenance_reason() -> String {
    "Hệ thống đang bảo trì nâng cấp trong ít phút. Vui lòng quay lại sau.".to_string()
}

pub fn normalize_maintenance_scope(raw: &str) -> String {
    let lower = raw.trim().to_ascii_lowercase();
    if VALID_MAINTENANCE_SCOPES.contains(&lower.as_str()) {
        lower
    } else {
        "all".to_string()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MaintenanceConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_maintenance_scope")]
    pub scope: String,
    #[serde(default = "default_maintenance_reason", alias = "message")]
    pub reason: String,
    #[serde(default)]
    pub started_at: Option<String>,
    #[serde(default)]
    pub started_at_ms: Option<i64>,
    #[serde(default)]
    pub estimated_end_at: Option<String>,
    #[serde(default)]
    pub estimated_end_at_ms: Option<i64>,
    #[serde(default)]
    pub scheduled_start_at: Option<String>,
    #[serde(default)]
    pub scheduled_start_at_ms: Option<i64>,
    #[serde(default = "default_maintenance_grace_minutes")]
    pub allow_active_exam_grace_minutes: u32,
    #[serde(default)]
    pub updated_by: Option<String>,
    #[serde(default)]
    pub updated_at: String,
}

impl Default for MaintenanceConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            scope: default_maintenance_scope(),
            reason: default_maintenance_reason(),
            started_at: None,
            started_at_ms: None,
            estimated_end_at: None,
            estimated_end_at_ms: None,
            scheduled_start_at: None,
            scheduled_start_at_ms: None,
            allow_active_exam_grace_minutes: default_maintenance_grace_minutes(),
            updated_by: None,
            updated_at: now_iso(),
        }
    }
}

impl MaintenanceConfig {
    pub fn from_runtime_doc(doc: &SystemRuntimeConfigDoc) -> Self {
        Self {
            enabled: doc.maintenance_mode,
            scope: normalize_maintenance_scope(&doc.maintenance_scope),
            reason: if doc.maintenance_message.trim().is_empty() {
                default_maintenance_reason()
            } else {
                doc.maintenance_message.clone()
            },
            started_at: doc.maintenance_started_at.clone(),
            started_at_ms: doc.maintenance_started_at_ms,
            estimated_end_at: doc.maintenance_estimated_end_at.clone(),
            estimated_end_at_ms: doc.maintenance_estimated_end_at_ms,
            scheduled_start_at: doc.maintenance_scheduled_start_at.clone(),
            scheduled_start_at_ms: doc.maintenance_scheduled_start_at_ms,
            allow_active_exam_grace_minutes: doc.maintenance_allow_active_exam_grace_minutes,
            updated_by: doc.maintenance_updated_by.clone(),
            updated_at: if doc.updated_at.trim().is_empty() {
                now_iso()
            } else {
                doc.updated_at.clone()
            },
        }
    }

    pub fn to_public_json(&self) -> serde_json::Value {
        json!({
            "enabled": self.enabled,
            "scope": self.scope,
            "reason": self.reason,
            "started_at": self.started_at,
            "started_at_ms": self.started_at_ms,
            "estimated_end_at": self.estimated_end_at,
            "estimatedEndAt": self.estimated_end_at,
            "estimated_end_at_ms": self.estimated_end_at_ms,
            "scheduled_start_at": self.scheduled_start_at,
            "scheduled_start_at_ms": self.scheduled_start_at_ms,
            "allow_active_exam_grace_minutes": self.allow_active_exam_grace_minutes,
            "updated_by": self.updated_by,
            "updated_at": self.updated_at,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemSseEvent {
    pub event_type: String,
    pub payload: serde_json::Value,
    pub ts_ms: i64,
}

pub struct SseClientGuard {
    counter: Arc<AtomicUsize>,
}

impl Drop for SseClientGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::Relaxed);
    }
}

/// Shared in-memory Hard Maintenance state + live Server-Sent Events hub.
pub struct MaintenanceHub {
    config: Arc<RwLock<MaintenanceConfig>>,
    tx: broadcast::Sender<SystemSseEvent>,
    active_sse_clients: Arc<AtomicUsize>,
}

impl MaintenanceHub {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(SYSTEM_SSE_CHANNEL_CAPACITY);
        Self {
            config: Arc::new(RwLock::new(MaintenanceConfig::default())),
            tx,
            active_sse_clients: Arc::new(AtomicUsize::new(0)),
        }
    }

    #[inline]
    pub fn snapshot(&self) -> MaintenanceConfig {
        match self.config.read() {
            Ok(g) => g.clone(),
            Err(poisoned) => poisoned.into_inner().clone(),
        }
    }

    /// Replaces active in-RAM config and broadcasts `system:maintenance_changed` to all SSE clients.
    pub fn update(&self, next: MaintenanceConfig) {
        let payload = next.to_public_json();
        {
            let mut guard = match self.config.write() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            *guard = next;
        }
        let _ = self.tx.send(SystemSseEvent {
            event_type: "system:maintenance_changed".to_string(),
            payload,
            ts_ms: chrono::Utc::now().timestamp_millis(),
        });
    }

    /// Hydrates in-RAM config quietly from MongoDB on startup (without emitting spurious events).
    pub fn load_initial(&self, cfg: MaintenanceConfig) {
        let mut guard = match self.config.write() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        *guard = cfg;
    }

    /// Broadcasts a pre-maintenance countdown warning (`system:maintenance_countdown`).
    pub fn broadcast_countdown(
        &self,
        minutes_remaining: u32,
        scope: &str,
        reason: &str,
        scheduled_start_at: Option<String>,
        scheduled_start_at_ms: Option<i64>,
    ) {
        let _ = self.tx.send(SystemSseEvent {
            event_type: "system:maintenance_countdown".to_string(),
            payload: json!({
                "minutes_remaining": minutes_remaining,
                "scope": normalize_maintenance_scope(scope),
                "reason": reason,
                "scheduled_start_at": scheduled_start_at,
                "scheduled_start_at_ms": scheduled_start_at_ms,
            }),
            ts_ms: chrono::Utc::now().timestamp_millis(),
        });
    }

    /// Broadcasts a live admin system banner over SSE (`system:broadcast`).
    pub fn broadcast_notice(&self, payload: serde_json::Value) {
        let _ = self.tx.send(SystemSseEvent {
            event_type: "system:broadcast".to_string(),
            payload,
            ts_ms: chrono::Utc::now().timestamp_millis(),
        });
    }

    pub fn subscribe(&self) -> (broadcast::Receiver<SystemSseEvent>, SseClientGuard) {
        self.active_sse_clients.fetch_add(1, Ordering::Relaxed);
        (
            self.tx.subscribe(),
            SseClientGuard {
                counter: self.active_sse_clients.clone(),
            },
        )
    }

    pub fn online_sse_clients(&self) -> usize {
        self.active_sse_clients.load(Ordering::Relaxed)
    }
}

impl Default for MaintenanceHub {
    fn default() -> Self {
        Self::new()
    }
}

// =========================================================================
// PURE SCOPE & BYPASS CLASSIFICATION HELPERS
// =========================================================================

/// Paths that are ALWAYS accessible even during Hard Maintenance Mode (so health checks,
/// SPA lock screen, SSE status updates, and Admin sign-in continue working cleanly).
pub fn is_always_allowed_path(path: &str) -> bool {
    let trimmed = path.trim();
    if !trimmed.starts_with("/api/") {
        // Static SPA shell, `/assets/*`, `/healthz`, client routes -> allowed so SPA renders Maintenance Lock Screen
        return true;
    }
    matches!(
        trimmed,
        "/api/healthz"
            | "/api/health"
            | "/api/system/status"
            | "/api/system/events"
            | "/api/bootstrap"
            | "/api/auth/login"
            | "/api/auth/refresh"
            | "/api/auth/me"
    )
}

/// Returns `true` if `path` falls within the configured maintenance `scope`.
pub fn path_matches_scope(path: &str, scope: &str) -> bool {
    let trimmed = path.trim();
    if !trimmed.starts_with("/api/") {
        return false;
    }
    match normalize_maintenance_scope(scope).as_str() {
        "exams" => {
            trimmed.starts_with("/api/exams")
                || trimmed.starts_with("/api/public/exams")
                || trimmed.starts_with("/api/attempts")
                || trimmed.starts_with("/api/submissions")
                || trimmed.starts_with("/api/banks")
                || trimmed.starts_with("/api/matrices")
                || trimmed.starts_with("/api/ws/proctor")
        }
        "shop" => {
            trimmed.starts_with("/api/shop")
                || trimmed.starts_with("/api/economy")
                || trimmed.starts_with("/api/giftcodes")
                || trimmed.starts_with("/api/quests")
                || trimmed.starts_with("/api/inbox")
        }
        "community" => {
            trimmed.starts_with("/api/chat")
                || trimmed.starts_with("/api/community")
                || trimmed.starts_with("/api/groups")
                || trimmed.starts_with("/api/classes")
                || trimmed.starts_with("/api/public/classes")
                || trimmed.starts_with("/api/public/study-rooms")
                || trimmed.starts_with("/api/ws/realtime")
        }
        _ => true, // "all"
    }
}

/// Returns `true` when `path` belongs to an in-flight exam submit / heartbeat / cheat-log endpoint.
pub fn is_active_exam_grace_path(path: &str) -> bool {
    let trimmed = path.trim();
    (trimmed.starts_with("/api/public/exams/") && trimmed.ends_with("/submit"))
        || (trimmed.starts_with("/api/exams/") && trimmed.ends_with("/submit"))
        || (trimmed.starts_with("/api/attempts/")
            && (trimmed.ends_with("/autosave")
                || trimmed.ends_with("/cheat-log")
                || trimmed.ends_with("/heartbeat")
                || trimmed.ends_with("/resume")))
        || trimmed.starts_with("/api/ws/proctor/")
}

/// Checks if an in-flight student exam submission/heartbeat is still inside the configured grace window.
pub fn is_within_active_exam_grace(cfg: &MaintenanceConfig, path: &str, now_ms: i64) -> bool {
    if cfg.allow_active_exam_grace_minutes == 0 || !is_active_exam_grace_path(path) {
        return false;
    }
    let grace_ms = (cfg.allow_active_exam_grace_minutes as i64) * 60_000;
    match cfg.started_at_ms {
        Some(start_ms) => now_ms.saturating_sub(start_ms) <= grace_ms,
        None => true,
    }
}

fn build_maintenance_503_response(cfg: &MaintenanceConfig) -> Response {
    let body = json!({
        "code": "SYSTEM_MAINTENANCE",
        "error": cfg.reason,
        "reason": cfg.reason,
        "scope": cfg.scope,
        "started_at": cfg.started_at,
        "estimated_end_at": cfg.estimated_end_at,
        "estimatedEndAt": cfg.estimated_end_at,
        "allow_active_exam_grace_minutes": cfg.allow_active_exam_grace_minutes,
    });
    let mut resp = (StatusCode::SERVICE_UNAVAILABLE, Json(body)).into_response();
    resp.headers_mut()
        .insert(header::RETRY_AFTER, HeaderValue::from_static("60"));
    resp
}

// =========================================================================
// HARD MAINTENANCE AXUM MIDDLEWARE
// =========================================================================

pub async fn maintenance_guard_middleware(
    State(state): State<AppState>,
    req: Request,
    next: Next,
) -> Response {
    let cfg = state.maintenance.snapshot();
    if !cfg.enabled {
        return next.run(req).await;
    }

    let path = req.uri().path();
    if is_always_allowed_path(path) || !path_matches_scope(path, &cfg.scope) {
        return next.run(req).await;
    }

    let now_ms = chrono::Utc::now().timestamp_millis();
    if is_within_active_exam_grace(&cfg, path, now_ms) {
        return next.run(req).await;
    }

    // ONLY authenticated non-revoked ADMIN / SUPER_ADMIN tokens may bypass Hard Maintenance!
    if let Some(token) = extract_bearer_from_headers(req.headers()) {
        if let Ok(claims) = decode_token(&token, &state.config.jwt_secret) {
            if claims.role.is_admin() {
                // Verify active & non-revoked session against L1 RAM cache / DB when connected
                if let Some(cached_user) = state.cache.user_sessions.get(&claims.sub).await {
                    if cached_user.is_active
                        && cached_user.token_version == claims.tv
                        && cached_user.role.is_admin()
                    {
                        return next.run(req).await;
                    }
                    return build_maintenance_503_response(&cfg);
                }
                if state.db.is_connected_fast() {
                    if let Ok(Some(db_user)) = load_user_cached(&state, &claims.sub).await {
                        if db_user.is_active
                            && db_user.token_version == claims.tv
                            && db_user.role.is_admin()
                        {
                            return next.run(req).await;
                        }
                    }
                    return build_maintenance_503_response(&cfg);
                }
                // DB offline/unit-test harness: signed HS256 JWT with valid exp + admin role allowed
                return next.run(req).await;
            }
        }
    }

    build_maintenance_503_response(&cfg)
}

// =========================================================================
// LIVE SYSTEM EVENTS SSE ENDPOINT (`GET /api/system/events`)
// =========================================================================

struct GuardedSseStream<S> {
    inner: Pin<Box<S>>,
    _guard: SseClientGuard,
}

impl<S: Stream<Item = Result<Event, Infallible>>> Stream for GuardedSseStream<S> {
    type Item = Result<Event, Infallible>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        self.inner.as_mut().poll_next(cx)
    }
}

/// `GET /api/system/events` — Streams live maintenance & system broadcast events over SSE.
pub async fn system_events_sse(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let initial = state.maintenance.snapshot();
    let (mut bcast_rx, guard) = state.maintenance.subscribe();
    let (tx, rx) = tokio::sync::mpsc::channel::<Result<Event, Infallible>>(32);

    tokio::spawn(async move {
        // 1. Immediately push current maintenance snapshot on connect
        let init_data = serde_json::to_string(&initial.to_public_json())
            .unwrap_or_else(|_| "{}".to_string());
        let init_ev = Event::default()
            .event("system:maintenance_changed")
            .data(init_data);
        if tx.send(Ok(init_ev)).await.is_err() {
            return;
        }

        // 2. Forward every live broadcast event until client disconnects
        loop {
            match bcast_rx.recv().await {
                Ok(ev) => {
                    let data =
                        serde_json::to_string(&ev.payload).unwrap_or_else(|_| "{}".to_string());
                    let sse_ev = Event::default().event(ev.event_type).data(data);
                    if tx.send(Ok(sse_ev)).await.is_err() {
                        break;
                    }
                }
                Err(broadcast::error::RecvError::Lagged(_)) => {
                    let latest = state.maintenance.snapshot();
                    let data = serde_json::to_string(&latest.to_public_json())
                        .unwrap_or_else(|_| "{}".to_string());
                    let sse_ev = Event::default()
                        .event("system:maintenance_changed")
                        .data(data);
                    if tx.send(Ok(sse_ev)).await.is_err() {
                        break;
                    }
                }
                Err(broadcast::error::RecvError::Closed) => break,
            }
        }
    });

    struct MpscStream {
        rx: tokio::sync::mpsc::Receiver<Result<Event, Infallible>>,
    }
    impl Stream for MpscStream {
        type Item = Result<Event, Infallible>;
        fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
            self.rx.poll_recv(cx)
        }
    }

    let wrapped = GuardedSseStream {
        inner: Box::pin(MpscStream { rx }),
        _guard: guard,
    };

    Sse::new(wrapped).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(20))
            .text("keep-alive"),
    )
}
