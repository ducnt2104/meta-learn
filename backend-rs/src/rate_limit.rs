use crate::auth::{decode_token, extract_bearer_from_headers};
use crate::error::AppError;
use axum::extract::Request;
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use dashmap::DashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const PRUNE_INTERVAL_SECS: u64 = 60;
const STALE_BUCKET_SECS: u64 = 300;

#[derive(Clone)]
struct Bucket {
    tokens: f64,
    last_refill: Instant,
}

fn current_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Lock-free sharded per-(IP + User ID) token-bucket rate limiter backed by `DashMap`,
/// with periodic stale-entry pruning & bounded memory cap (zero memory leaks).
#[derive(Clone)]
pub struct RateLimiter {
    buckets: Arc<DashMap<String, Bucket>>,
    max_entries: usize,
    jwt_secret: Arc<String>,
    last_prune_epoch_sec: Arc<AtomicU64>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self::with_jwt_secret(String::new())
    }

    pub fn with_jwt_secret(jwt_secret: String) -> Self {
        Self {
            buckets: Arc::new(DashMap::new()),
            max_entries: 8192,
            jwt_secret: Arc::new(jwt_secret),
            last_prune_epoch_sec: Arc::new(AtomicU64::new(current_epoch_secs())),
        }
    }

    /// Periodically prunes expired buckets and enforces hard memory cap without wiping active throttled abusers.
    pub fn prune_if_needed(&self, now: Instant) {
        let now_sec = current_epoch_secs();
        let last_prune = self.last_prune_epoch_sec.load(Ordering::Relaxed);
        let over_cap = self.buckets.len() > self.max_entries;
        let due_periodic =
            now_sec.saturating_sub(last_prune) >= PRUNE_INTERVAL_SECS && self.buckets.len() > 256;

        if !over_cap && !due_periodic {
            return;
        }
        if !over_cap
            && self
                .last_prune_epoch_sec
                .compare_exchange(last_prune, now_sec, Ordering::Relaxed, Ordering::Relaxed)
                .is_err()
        {
            return;
        }
        if over_cap {
            self.last_prune_epoch_sec.store(now_sec, Ordering::Relaxed);
        }

        let cutoff = Duration::from_secs(STALE_BUCKET_SECS);
        self.buckets
            .retain(|_, b| now.duration_since(b.last_refill) < cutoff);

        // If still over hard cap under DDoS flood, evict the oldest half instead of wiping all keys
        if self.buckets.len() > self.max_entries {
            let mut entries: Vec<(String, Instant)> = self
                .buckets
                .iter()
                .map(|e| (e.key().clone(), e.value().last_refill))
                .collect();
            entries.sort_by_key(|(_, ts)| *ts);
            let remove_count = entries.len().saturating_sub(self.max_entries / 2);
            for (k, _) in entries.into_iter().take(remove_count) {
                self.buckets.remove(&k);
            }
        }
    }

    /// Returns `Ok(())` if allowed, or `Err(retry_after_secs)` if rate-limited.
    pub fn check_with_retry_after(
        &self,
        key: &str,
        capacity: f64,
        refill_per_sec: f64,
    ) -> Result<(), u64> {
        let now = Instant::now();
        self.prune_if_needed(now);

        let mut bucket = self.buckets.entry(key.to_string()).or_insert(Bucket {
            tokens: capacity,
            last_refill: now,
        });

        let elapsed = now.duration_since(bucket.last_refill).as_secs_f64();
        bucket.tokens = (bucket.tokens + elapsed * refill_per_sec).min(capacity);
        bucket.last_refill = now;

        if bucket.tokens >= 1.0 {
            bucket.tokens -= 1.0;
            Ok(())
        } else {
            let deficit = (1.0 - bucket.tokens).max(0.01);
            let wait_secs = if refill_per_sec > 0.0 {
                (deficit / refill_per_sec).ceil().max(1.0) as u64
            } else {
                60
            };
            Err(wait_secs)
        }
    }

    /// Returns true if allowed, false if rate-limited.
    #[allow(dead_code)]
    pub fn check(&self, key: &str, capacity: f64, refill_per_sec: f64) -> bool {
        self.check_with_retry_after(key, capacity, refill_per_sec)
            .is_ok()
    }

    /// Builds a composite per-(IP + User ID) rate limit key (uses verified JWT subject when present).
    pub fn build_actor_key(&self, bucket_name: &str, ip: &str, user_id: Option<&str>) -> String {
        match user_id.map(str::trim).filter(|s| !s.is_empty()) {
            Some(uid) => format!("{bucket_name}:{ip}:u:{uid}"),
            None => format!("{bucket_name}:{ip}:anon"),
        }
    }
}

impl Default for RateLimiter {
    fn default() -> Self {
        Self::new()
    }
}

/// Sliding-window OTP rate limiter enforcing per-email 60s cooldown and 5/hour cap per email & IP.
pub struct OtpRateLimiter {
    email_hits: DashMap<String, Vec<Instant>>,
    ip_hits: DashMap<String, Vec<Instant>>,
    max_entries: usize,
}

impl OtpRateLimiter {
    pub fn new() -> Self {
        Self {
            email_hits: DashMap::new(),
            ip_hits: DashMap::new(),
            max_entries: 4096,
        }
    }

    /// Checks 60s email cooldown and hourly quota for both email and IP.
    /// Returns `Err((retry_after_secs, reason_vi))` when blocked.
    pub fn check_allowed(
        &self,
        email: &str,
        ip: &str,
        cooldown_secs: u64,
        max_per_hour: usize,
    ) -> Result<(), (u64, String)> {
        let now = Instant::now();
        let hour = Duration::from_secs(3600);
        let cooldown = Duration::from_secs(cooldown_secs);

        if let Some(mut hits) = self.email_hits.get_mut(email) {
            hits.retain(|t| now.duration_since(*t) < hour);
            if let Some(last) = hits.last() {
                let elapsed = now.duration_since(*last);
                if elapsed < cooldown {
                    let wait = (cooldown - elapsed).as_secs().max(1);
                    return Err((
                        wait,
                        format!("Vui lòng chờ {wait} giây trước khi yêu cầu gửi lại mã OTP."),
                    ));
                }
            }
            if hits.len() >= max_per_hour {
                return Err((
                    300,
                    "Email này đã vượt quá giới hạn 5 lần yêu cầu mã OTP mỗi giờ. Vui lòng thử lại sau."
                        .to_string(),
                ));
            }
        }

        if let Some(mut hits) = self.ip_hits.get_mut(ip) {
            hits.retain(|t| now.duration_since(*t) < hour);
            if hits.len() >= max_per_hour {
                return Err((
                    300,
                    "Địa chỉ mạng của bạn đã vượt quá giới hạn 5 lần yêu cầu mã OTP mỗi giờ. Vui lòng thử lại sau."
                        .to_string(),
                ));
            }
        }

        Ok(())
    }

    pub fn record_sent(&self, email: &str, ip: &str) {
        let now = Instant::now();
        let hour = Duration::from_secs(3600);

        if self.email_hits.len() > self.max_entries {
            self.email_hits.retain(|_, hits| {
                hits.retain(|t| now.duration_since(*t) < hour);
                !hits.is_empty()
            });
            if self.email_hits.len() > self.max_entries {
                let mut oldest: Vec<(String, Instant)> = self
                    .email_hits
                    .iter()
                    .map(|e| (e.key().clone(), e.value().last().copied().unwrap_or(now)))
                    .collect();
                oldest.sort_by_key(|(_, ts)| *ts);
                for (k, _) in oldest.into_iter().take(self.max_entries / 2) {
                    self.email_hits.remove(&k);
                }
            }
        }
        if self.ip_hits.len() > self.max_entries {
            self.ip_hits.retain(|_, hits| {
                hits.retain(|t| now.duration_since(*t) < hour);
                !hits.is_empty()
            });
            if self.ip_hits.len() > self.max_entries {
                let mut oldest: Vec<(String, Instant)> = self
                    .ip_hits
                    .iter()
                    .map(|e| (e.key().clone(), e.value().last().copied().unwrap_or(now)))
                    .collect();
                oldest.sort_by_key(|(_, ts)| *ts);
                for (k, _) in oldest.into_iter().take(self.max_entries / 2) {
                    self.ip_hits.remove(&k);
                }
            }
        }

        let mut eh = self.email_hits.entry(email.to_string()).or_default();
        eh.retain(|t| now.duration_since(*t) < hour);
        eh.push(now);

        let mut ih = self.ip_hits.entry(ip.to_string()).or_default();
        ih.retain(|t| now.duration_since(*t) < hour);
        ih.push(now);
    }
}

impl Default for OtpRateLimiter {
    fn default() -> Self {
        Self::new()
    }
}

/// Validates and normalizes a raw IP header token (`IPv4`, `IPv6`, or `IP:port`),
/// rejecting arbitrary spoofed strings to prevent key-space poisoning and injection.
pub fn parse_valid_client_ip(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return None;
    }
    if let Ok(ip) = trimmed.parse::<IpAddr>() {
        return Some(ip.to_string());
    }
    if let Ok(sa) = trimmed.parse::<SocketAddr>() {
        return Some(sa.ip().to_string());
    }
    let unbracketed = trimmed.trim_start_matches('[').trim_end_matches(']');
    if let Ok(ip) = unbracketed.parse::<IpAddr>() {
        return Some(ip.to_string());
    }
    None
}

fn client_ip(req: &Request) -> String {
    if let Some(cf) = req
        .headers()
        .get("cf-connecting-ip")
        .and_then(|v| v.to_str().ok())
        .and_then(parse_valid_client_ip)
    {
        return cf;
    }
    if let Some(xri) = req
        .headers()
        .get("x-real-ip")
        .and_then(|v| v.to_str().ok())
        .and_then(parse_valid_client_ip)
    {
        return xri;
    }
    if let Some(xff) = req.headers().get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        for part in xff.split(',').take(8) {
            if let Some(valid) = parse_valid_client_ip(part) {
                return valid;
            }
        }
    }
    if let Some(connect_info) = req
        .extensions()
        .get::<axum::extract::ConnectInfo<SocketAddr>>()
    {
        return connect_info.0.ip().to_string();
    }
    "unknown".to_string()
}

/// Pure route-to-bucket classifier for middleware and unit tests.
/// Returns `Some((bucket_name, capacity, refill_per_sec))`.
pub fn classify_rate_limit_rule(method: &str, path: &str) -> Option<(&'static str, f64, f64)> {
    // Explicit tight per-(IP + User ID) Token-Bucket limits on high-sensitivity endpoints
    if method == "POST" && path == "/api/auth/login" {
        Some(("auth_login", 8.0, 0.2))
    } else if method == "POST" && path == "/api/auth/register" {
        Some(("auth_register", 6.0, 0.1))
    } else if method == "POST" && path == "/api/auth/refresh" {
        Some(("auth_refresh", 20.0, 0.5))
    } else if method == "POST" && path.starts_with("/api/auth/") {
        Some(("auth", 20.0, 0.5))
    } else if method == "POST"
        && ((path.starts_with("/api/public/exams/") && path.ends_with("/submit"))
            || (path.starts_with("/api/exams/") && path.ends_with("/submit")))
    {
        Some(("exam_submit", 6.0, 0.25))
    } else if method == "POST" && path == "/api/giftcodes/redeem" {
        Some(("giftcode_redeem", 5.0, 0.1))
    } else if method == "POST"
        && (path == "/api/economy/upgrade-cosmetic"
            || path == "/api/shop/upgrade-direct"
            || path == "/api/shop/batch-upgrade")
    {
        Some(("cosmetic_upgrade", 8.0, 0.333))
    } else if method == "POST"
        && (path == "/api/shop/purchase"
            || path == "/api/shop/batch-buy"
            || path == "/api/shop/gacha/roll"
            || path == "/api/shop/chests/buy"
            || path == "/api/shop/chests/open"
            || (path.starts_with("/api/shop/bundles/") && path.ends_with("/buy"))
            || path == "/api/economy/purchase"
            || path == "/api/economy/exam-shop/purchase"
            || (path.starts_with("/api/economy/combos/")
                && (path.ends_with("/purchase") || path.ends_with("/apply"))))
    {
        Some(("shop_purchase", 10.0, 0.5))
    } else if matches!(method, "POST" | "DELETE") && path.starts_with("/api/market/") {
        Some(("market_trade", 10.0, 0.4))
    } else if method == "POST" && path.starts_with("/api/funds/") {
        Some(("fund_action", 10.0, 0.4))
    } else if method == "POST"
        && (path.starts_with("/api/events/")
            && (path.ends_with("/claim")
                || path.ends_with("/submit")
                || path.ends_with("/attack")
                || path.ends_with("/checkin")))
    {
        Some(("event_claim", 10.0, 0.4))
    } else if method == "POST" && path == "/api/audio/tts" {
        Some(("tts", 25.0, 1.5))
    } else if method == "POST"
        && (path.starts_with("/api/ai/")
            || path == "/api/exams/generate-ai"
            || path.starts_with("/api/exams/ai-enrich")
            || path == "/api/exams/parse-file-v2/stream"
            || path.starts_with("/api/learning/onboarding-diagnostic")
            || path == "/api/learning/photo-to-study"
            || path == "/api/learning/socratic-hint"
            || (path.starts_with("/api/learning/paths/")
                && (path.ends_with("/generate-lab")
                    || path.ends_with("/generate-modules/stream")
                    || path.ends_with("/mindmap"))))
    {
        Some(("ai", 12.0, 0.333))
    } else if matches!(method, "POST" | "PATCH" | "DELETE")
        && ((path.starts_with("/api/chat/channels/")
            && (path.ends_with("/messages")
                || path.ends_with("/settings")
                || path.ends_with("/disband")
                || path.contains("/members/")))
            || path.starts_with("/api/chat/messages/")
            || path.starts_with("/api/chat/dm/")
            || path.starts_with("/api/chat/rooms")
            || path == "/api/chat/report"
            || path == "/api/chat/mute")
    {
        Some(("chat_write", 12.0, 1.5))
    } else if matches!(method, "POST" | "DELETE")
        && (path.starts_with("/api/friends") || path.starts_with("/api/focus/rooms"))
    {
        Some(("social_write", 20.0, 1.0))
    } else if matches!(method, "POST" | "PATCH" | "DELETE")
        && (path == "/api/classes"
            || path == "/api/classes/join"
            || path.starts_with("/api/community/")
            || (path.starts_with("/api/classes/")
                && (method == "DELETE"
                    || path.ends_with("/add-student")
                    || path.ends_with("/students")
                    || path.ends_with("/students/import-file")
                    || path.ends_with("/ban")
                    || path.ends_with("/approve")
                    || path.ends_with("/reject")
                    || path.ends_with("/disband")
                    || path.contains("/invite")
                    || path.contains("/request"))))
    {
        Some(("class_action", 15.0, 0.5))
    } else if matches!(method, "POST" | "PUT" | "PATCH" | "DELETE") && path.starts_with("/api/admin/")
    {
        Some(("admin_write", 30.0, 2.0))
    } else if method == "GET" && path == "/api/ws/admin/telemetry" {
        Some(("admin_ws", 10.0, 0.5))
    } else if method == "GET" && path.starts_with("/api/admin/") {
        Some(("admin_read", 90.0, 5.0))
    } else if matches!(method, "POST" | "PUT")
        && (path.starts_with("/api/economy/mystery-box")
            || path.starts_with("/api/economy/utility")
            || path.starts_with("/api/economy/utilities/")
            || path.starts_with("/api/economy/gift")
            || path == "/api/economy/earn"
            || path == "/api/economy/sync-outbox"
            || path.starts_with("/api/quests/")
            || (path.starts_with("/api/inbox/") && path.contains("/claim")))
    {
        Some(("shop_action", 25.0, 1.5))
    } else if method == "GET"
        && path.starts_with("/api/exams/")
        && path.ends_with("/export-variants")
    {
        Some(("export", 15.0, 0.5))
    } else if method == "POST" && path == "/api/exams/media/upload" {
        Some(("media_upload", 30.0, 2.0))
    } else if matches!(method, "POST" | "PUT" | "PATCH" | "DELETE")
        && (path == "/api/exams"
            || (path.starts_with("/api/exams/")
                && (path.ends_with("/duplicate")
                    || path.ends_with("/bookmark")
                    || path.ends_with("/rate")
                    || path.ends_with("/visibility")
                    || path.ends_with("/restore")
                    || path.ends_with("/create-remedial-exam")
                    || matches!(method, "PUT" | "PATCH" | "DELETE")))
            || (path.starts_with("/api/submissions/")
                && (path.ends_with("/sync-mistakes") || path.ends_with("/create-remedial-exam")))
            || (path.starts_with("/api/mistakes/") && path.ends_with("/review")))
    {
        Some(("exam_write", 20.0, 1.0))
    } else if method == "POST" && path == "/api/feedback" {
        Some(("feedback", 6.0, 0.1))
    } else if method == "GET"
        && (path.starts_with("/api/public/")
            || path.starts_with("/api/search/")
            || path == "/api/quests/motivation-summary"
            || path == "/api/chat/users/search"
            || path == "/api/classes/search-students")
    {
        Some(("discovery", 60.0, 3.0))
    } else if path.starts_with("/api/learning/") || (method == "POST" && path == "/api/library/progress") {
        Some(("learning", 40.0, 2.0))
    } else {
        None
    }
}

fn extract_actor_user_id(req: &Request, jwt_secret: &str) -> Option<String> {
    if jwt_secret.is_empty() {
        return None;
    }
    let token = extract_bearer_from_headers(req.headers())?;
    decode_token(&token, jwt_secret).ok().map(|c| c.sub)
}

/// Middleware protecting sensitive endpoints with per-(IP + User ID) Token-Bucket limits & `Retry-After`.
pub async fn rate_limit_middleware(
    axum::extract::State(limiter): axum::extract::State<RateLimiter>,
    req: Request,
    next: Next,
) -> Response {
    let path = req.uri().path().to_string();
    let method = req.method().as_str();

    if let Some((bucket_name, capacity, refill)) = classify_rate_limit_rule(method, &path) {
        let ip = client_ip(&req);
        let user_id = extract_actor_user_id(&req, &limiter.jwt_secret);
        let key = limiter.build_actor_key(bucket_name, &ip, user_id.as_deref());
        if let Err(retry_after) = limiter.check_with_retry_after(&key, capacity, refill) {
            return AppError::rate_limited_with_retry(
                retry_after,
                format!("Bạn thao tác quá nhanh. Vui lòng chờ {retry_after} giây rồi thử lại."),
            )
            .into_response();
        }
    }

    next.run(req).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_bucket_blocks_after_capacity() {
        let limiter = RateLimiter::new();
        assert!(limiter.check("auth:1.2.3.4", 2.0, 0.01));
        assert!(limiter.check("auth:1.2.3.4", 2.0, 0.01));
        assert!(!limiter.check("auth:1.2.3.4", 2.0, 0.01));
        assert!(limiter.check("auth:5.6.7.8", 2.0, 0.01));
    }

    #[test]
    fn dashmap_rate_limiter_is_thread_safe_and_classifies_phase1_routes() {
        let limiter = RateLimiter::new();
        let handles: Vec<_> = (0..8)
            .map(|t| {
                let lim = limiter.clone();
                std::thread::spawn(move || {
                    let mut allowed = 0usize;
                    for _ in 0..5 {
                        if lim.check("shared:10.0.0.1", 10.0, 0.0) {
                            allowed += 1;
                        }
                        assert!(lim.check(&format!("isolated:{t}"), 10.0, 0.0));
                    }
                    allowed
                })
            })
            .collect();
        let total_allowed: usize = handles.into_iter().map(|h| h.join().unwrap()).sum();
        assert_eq!(total_allowed, 10);

        assert_eq!(
            classify_rate_limit_rule("POST", "/api/chat/channels/c1/messages").map(|r| r.0),
            Some("chat_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/classes/c1/add-student").map(|r| r.0),
            Some("class_action")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/economy/purchase").map(|r| r.0),
            Some("shop_purchase")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/shop/purchase").map(|r| r.0),
            Some("shop_purchase")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/economy/upgrade-cosmetic").map(|r| r.0),
            Some("cosmetic_upgrade")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/giftcodes/redeem").map(|r| r.0),
            Some("giftcode_redeem")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/auth/login").map(|r| r.0),
            Some("auth_login")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/exams").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/public/exams").map(|r| r.0),
            Some("discovery")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/search/global").map(|r| r.0),
            Some("discovery")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/public/classes").map(|r| r.0),
            Some("discovery")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/public/study-rooms").map(|r| r.0),
            Some("discovery")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/community/invites").map(|r| r.0),
            Some("class_action")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/community/join-requests").map(|r| r.0),
            Some("class_action")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/chat/rooms").map(|r| r.0),
            Some("chat_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/chat/channels/g1/members/ban").map(|r| r.0),
            Some("chat_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/exams/e1/bookmark").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/exams/e1/rate").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("PATCH", "/api/exams/e1/visibility").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/exams/e1/restore").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/submissions/s1/sync-mistakes").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/public/exams/e1/preview").map(|r| r.0),
            Some("discovery")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/quests/motivation-summary").map(|r| r.0),
            Some("discovery")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/quests/claim-all").map(|r| r.0),
            Some("shop_action")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/admin/users/u1/resources").map(|r| r.0),
            Some("admin_write")
        );
        assert_eq!(
            classify_rate_limit_rule("DELETE", "/api/classes/c1").map(|r| r.0),
            Some("class_action")
        );
        // Phase 2B SSE AI Streaming routes all hit the strict "ai" rate-limit bucket
        for ai_path in [
            "/api/ai/explain-question/stream",
            "/api/ai/hint/stream",
            "/api/ai/ocr-fix/stream",
            "/api/exams/ai-enrich/stream",
            "/api/exams/parse-file-v2/stream",
        ] {
            assert_eq!(
                classify_rate_limit_rule("POST", ai_path).map(|r| r.0),
                Some("ai"),
                "Expected 'ai' bucket for {ai_path}"
            );
        }
        assert_eq!(
            classify_rate_limit_rule("DELETE", "/api/chat/messages/m1").map(|r| r.0),
            Some("chat_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/exams/media/upload").map(|r| r.0),
            Some("media_upload")
        );
        assert_eq!(
            classify_rate_limit_rule("PUT", "/api/exams/e1").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("PATCH", "/api/exams/e1").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/exams/e1/export-variants").map(|r| r.0),
            Some("export")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/exams/e1/create-remedial-exam").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/submissions/s1/create-remedial-exam").map(|r| r.0),
            Some("exam_write")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/library/progress").map(|r| r.0),
            Some("learning")
        );
    }

    #[test]
    fn otp_rate_limiter_enforces_cooldown_and_hourly_cap() {
        let otp = OtpRateLimiter::new();
        assert!(otp.check_allowed("a@b.com", "1.1.1.1", 60, 5).is_ok());
        otp.record_sent("a@b.com", "1.1.1.1");
        // Immediately hits 60s cooldown for same email
        assert!(otp.check_allowed("a@b.com", "1.1.1.1", 60, 5).is_err());

        // Different emails from same IP hit 5/hour IP cap
        for i in 0..4 {
            let em = format!("u{i}@b.com");
            assert!(otp.check_allowed(&em, "1.1.1.1", 60, 5).is_ok());
            otp.record_sent(&em, "1.1.1.1");
        }
        assert!(otp.check_allowed("u99@b.com", "1.1.1.1", 60, 5).is_err());
        // Different IP still allowed
        assert!(otp.check_allowed("u99@b.com", "2.2.2.2", 60, 5).is_ok());
    }

    #[test]
    fn v6_rate_limit_rules_and_safe_ip_validation() {
        assert_eq!(parse_valid_client_ip("203.0.113.42"), Some("203.0.113.42".to_string()));
        assert_eq!(parse_valid_client_ip("203.0.113.42:54321"), Some("203.0.113.42".to_string()));
        assert_eq!(parse_valid_client_ip("[2001:db8::1]:443"), Some("2001:db8::1".to_string()));
        assert_eq!(parse_valid_client_ip("evil-spoofed-header\r\nX: 1"), None);

        assert_eq!(
            classify_rate_limit_rule("POST", "/api/ai/explain-wrong/stream").map(|r| r.0),
            Some("ai")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/economy/combos/galaxy/purchase").map(|r| r.0),
            Some("shop_purchase")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/events/ev1/claim").map(|r| r.0),
            Some("event_claim")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/quests/study-pass/claim").map(|r| r.0),
            Some("shop_action")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/admin/events").map(|r| r.0),
            Some("admin_write")
        );
        assert_eq!(
            classify_rate_limit_rule("GET", "/api/ws/admin/telemetry").map(|r| r.0),
            Some("admin_ws")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/audio/tts").map(|r| r.0),
            Some("tts")
        );
        assert_eq!(
            classify_rate_limit_rule("POST", "/api/auth/refresh").map(|r| r.0),
            Some("auth_refresh")
        );
    }
}
