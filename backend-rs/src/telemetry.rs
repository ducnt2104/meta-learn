//! Live Rust Runtime Telemetry (`telemetry`):
//! - Real OS RSS memory reader (`/proc/self/statm` on Linux Render containers; safe Win32 FFI on Windows)
//! - Lightweight fixed-size 512-sample ring buffers for exact live `P50` & `P95` latencies (general API + dedicated `exam_submit`)
//! - Atomic request / status counters & Axum `telemetry_middleware` with `Server-Timing` header propagation.

use crate::cpu_guard::{format_server_timing_full, with_db_timing};
use crate::state::AppState;
use axum::extract::{Request, State};
use axum::http::{header, HeaderValue};
use axum::middleware::Next;
use axum::response::Response;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicI64, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Instant;
use tokio::sync::broadcast;

const RING_CAPACITY: usize = 512;
const ENDPOINT_RING_CAPACITY: usize = 128;
const MAX_TRACKED_ENDPOINTS: usize = 96;
const HISTORY_RING_CAPACITY: usize = 60;
const RATE_WINDOW_SECS: usize = 60;
const AUDIT_RING_CAPACITY: usize = 64;
const AUDIT_BROADCAST_CAPACITY: usize = 128;

static GLOBAL_DB_RTT: OnceLock<LatencyRingBuffer> = OnceLock::new();

fn global_db_rtt_ring() -> &'static LatencyRingBuffer {
    GLOBAL_DB_RTT.get_or_init(LatencyRingBuffer::new)
}

/// Records one real MongoDB round-trip latency (milliseconds) into the bounded global ring buffer.
#[inline]
pub fn record_global_db_rtt_ms(ms: f64) {
    global_db_rtt_ring().record(ms);
}

/// Snapshot of real MongoDB round-trip latency (`P50 / P95 / max / avg / count`).
pub fn global_db_rtt_snapshot() -> LatencySnapshot {
    global_db_rtt_ring().snapshot()
}

/// Real time-series telemetry point stored in the bounded 60-point server Ring Buffer for SVG Sparklines.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelemetryHistoryPoint {
    pub ts_ms: i64,
    pub rss_mb: f64,
    pub api_p95_ms: f64,
    pub submit_p95_ms: f64,
    pub cache_hit_rate_pct: f64,
}

/// Per-endpoint real latency, DB vs Rust compute breakdown & cache hit metrics for the Top 5 Slow Endpoints diagnostic panel.
#[derive(Debug, Clone, Serialize)]
pub struct SlowEndpointMetric {
    pub endpoint: String,
    pub count: u64,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub avg_ms: f64,
    pub avg_db_ms: f64,
    pub avg_rust_compute_ms: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cache_hit_rate_pct: Option<f64>,
}

struct EndpointStats {
    buf: [f64; ENDPOINT_RING_CAPACITY],
    db_buf: [f64; ENDPOINT_RING_CAPACITY],
    len: usize,
    cursor: usize,
    total_count: u64,
    cache_hits: u64,
    cache_total: u64,
    last_seen_ms: i64,
}

impl EndpointStats {
    fn new() -> Self {
        Self {
            buf: [0.0; ENDPOINT_RING_CAPACITY],
            db_buf: [0.0; ENDPOINT_RING_CAPACITY],
            len: 0,
            cursor: 0,
            total_count: 0,
            cache_hits: 0,
            cache_total: 0,
            last_seen_ms: 0,
        }
    }

    fn record(&mut self, ms: f64, db_ms: f64, cache_status: Option<&str>, now_ms: i64) {
        self.buf[self.cursor] = ms;
        self.db_buf[self.cursor] = db_ms.max(0.0).min(ms.max(0.0));
        self.cursor = (self.cursor + 1) % ENDPOINT_RING_CAPACITY;
        if self.len < ENDPOINT_RING_CAPACITY {
            self.len += 1;
        }
        self.total_count = self.total_count.saturating_add(1);
        self.last_seen_ms = now_ms;
        if let Some(st) = cache_status {
            let up = st.trim().to_ascii_uppercase();
            if matches!(up.as_str(), "HIT" | "SWR" | "COALESCED") {
                self.cache_hits = self.cache_hits.saturating_add(1);
                self.cache_total = self.cache_total.saturating_add(1);
            } else if matches!(up.as_str(), "MISS" | "BYPASS") {
                self.cache_total = self.cache_total.saturating_add(1);
            }
        }
    }

    fn to_metric(&self, endpoint: String) -> SlowEndpointMetric {
        let mut samples = self.buf[..self.len].to_vec();
        let snap = compute_latency_snapshot(&mut samples);
        let avg_db_ms = if self.len > 0 {
            let sum_db: f64 = self.db_buf[..self.len].iter().copied().sum();
            ((sum_db / self.len as f64) * 10.0).round() / 10.0
        } else {
            0.0
        };
        let avg_rust_compute_ms = (((snap.avg_ms - avg_db_ms).max(0.0)) * 10.0).round() / 10.0;
        let cache_hit_rate_pct = if self.cache_total > 0 {
            Some((((self.cache_hits as f64) / (self.cache_total as f64)) * 1000.0).round() / 10.0)
        } else {
            None
        };
        SlowEndpointMetric {
            endpoint,
            count: self.total_count,
            p50_ms: snap.p50_ms,
            p95_ms: snap.p95_ms,
            avg_ms: snap.avg_ms,
            avg_db_ms,
            avg_rust_compute_ms,
            cache_hit_rate_pct,
        }
    }
}

/// Normalizes dynamic path segments (UUIDs, ObjectIds, share codes, usernames, numeric IDs)
/// so endpoint telemetry stays strictly bounded (`<= 96` templates) with zero cardinality blow-up.
pub fn normalize_endpoint_path(method: &str, raw_path: &str) -> String {
    let mut parts: Vec<&str> = Vec::with_capacity(8);
    let segments: Vec<&str> = raw_path.split('/').filter(|s| !s.is_empty()).collect();
    for (idx, seg) in segments.iter().enumerate() {
        let prev = if idx > 0 { Some(segments[idx - 1]) } else { None };
        let is_dynamic_after = matches!(
            prev,
            Some(
                "exams"
                    | "attempts"
                    | "submissions"
                    | "users"
                    | "classes"
                    | "groups"
                    | "channels"
                    | "messages"
                    | "dm"
                    | "events"
                    | "inbox"
                    | "quests"
                    | "rooms"
                    | "banks"
                    | "matrices"
                    | "decks"
                    | "paths"
                    | "library"
                    | "items"
                    | "giftcodes"
                    | "snapshots"
                    | "presets"
                    | "combos"
                    | "trades"
                    | "listings"
                    | "keys"
                    | "u"
                    | "media"
            )
        );
        let is_static_keyword = matches!(
            *seg,
            "featured"
                | "public"
                | "stats"
                | "health"
                | "me"
                | "login"
                | "logout"
                | "refresh"
                | "register"
                | "catalog"
                | "wallet"
                | "manifest"
                | "hub"
                | "global"
                | "mine"
                | "study-pass"
                | "check-code"
                | "search-students"
                | "join"
                | "bulk"
                | "flush"
                | "telemetry"
                | "online-inspector"
                | "submit"
                | "start"
                | "take"
                | "review"
                | "leaderboard"
                | "analytics"
                | "audit-logs"
                | "claim"
                | "claim-all"
                | "active"
                | "heartbeat"
                | "profile"
                | "public-profile"
        );
        let looks_like_id = seg.len() >= 16
            || seg.chars().all(|c| c.is_ascii_digit())
            || (seg.len() >= 6
                && seg.chars().any(|c| c.is_ascii_digit())
                && seg.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));

        if !is_static_keyword && (is_dynamic_after || looks_like_id) {
            parts.push(":id");
        } else {
            parts.push(seg);
        }
    }
    format!("{} /{}", method, parts.join("/"))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiveAuditEntry {
    pub id: String,
    pub actor_id: String,
    pub actor_name: String,
    pub action: String,
    pub target_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_id: Option<String>,
    pub reason: String,
    pub created_at: String,
    pub created_at_ms: i64,
}

struct CpuSampleState {
    last_wall: Instant,
    last_cpu_secs: f64,
    last_pct: f64,
    initialized: bool,
}

impl CpuSampleState {
    fn new() -> Self {
        let cpu = read_raw_process_cpu_secs();
        Self {
            last_wall: Instant::now(),
            last_cpu_secs: cpu,
            last_pct: 0.0,
            initialized: cpu > 0.0,
        }
    }

    fn sample_pct(&mut self) -> f64 {
        let now = Instant::now();
        let wall_secs = now.duration_since(self.last_wall).as_secs_f64();
        if wall_secs < 0.25 {
            return self.last_pct;
        }
        let cur_cpu = read_raw_process_cpu_secs();
        let num_cpus = std::thread::available_parallelism()
            .map(|n| n.get() as f64)
            .unwrap_or(1.0)
            .max(1.0);
        let pct = if self.initialized && cur_cpu >= self.last_cpu_secs {
            let delta_cpu = cur_cpu - self.last_cpu_secs;
            ((delta_cpu / (wall_secs * num_cpus)) * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        };
        let rounded = (pct * 10.0).round() / 10.0;
        self.last_wall = now;
        self.last_cpu_secs = cur_cpu;
        self.last_pct = rounded;
        self.initialized = true;
        rounded
    }
}

/// Reads cumulative process CPU time (user + kernel) in seconds using real OS APIs.
fn read_raw_process_cpu_secs() -> f64 {
    #[cfg(target_os = "linux")]
    {
        if let Ok(content) = std::fs::read_to_string("/proc/self/stat") {
            if let Some(rparen) = content.rfind(')') {
                let after = content[rparen + 1..].trim();
                let parts: Vec<&str> = after.split_whitespace().collect();
                // After `(comm)`, index 0 is field 3 (`state`), so field 14 (`utime`) is index 11
                // and field 15 (`stime`) is index 12.
                if parts.len() > 12 {
                    let utime = parts[11].parse::<u64>().unwrap_or(0);
                    let stime = parts[12].parse::<u64>().unwrap_or(0);
                    return (utime.saturating_add(stime)) as f64 / 100.0;
                }
            }
        }
        0.0
    }

    #[cfg(target_os = "windows")]
    {
        #[repr(C)]
        #[derive(Default)]
        struct FileTime {
            dw_low_date_time: u32,
            dw_high_date_time: u32,
        }

        #[link(name = "kernel32")]
        extern "system" {
            fn GetCurrentProcess() -> *mut core::ffi::c_void;
            fn GetProcessTimes(
                h_process: *mut core::ffi::c_void,
                lp_creation_time: *mut FileTime,
                lp_exit_time: *mut FileTime,
                lp_kernel_time: *mut FileTime,
                lp_user_time: *mut FileTime,
            ) -> i32;
        }

        let mut creation = FileTime::default();
        let mut exit = FileTime::default();
        let mut kernel = FileTime::default();
        let mut user = FileTime::default();
        // SAFETY: Valid current process handle and properly initialized out structs.
        let ok = unsafe {
            let h = GetCurrentProcess();
            GetProcessTimes(h, &mut creation, &mut exit, &mut kernel, &mut user)
        };
        if ok != 0 {
            let to_u64 = |ft: &FileTime| {
                ((ft.dw_high_date_time as u64) << 32) | (ft.dw_low_date_time as u64)
            };
            let total_100ns = to_u64(&kernel).saturating_add(to_u64(&user));
            total_100ns as f64 / 10_000_000.0
        } else {
            0.0
        }
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        0.0
    }
}

/// Lock-free 60-second sliding ring buffer measuring exact live REQ/s.
struct RequestRateRing {
    bucket_sec: [AtomicU64; RATE_WINDOW_SECS],
    bucket_count: [AtomicU64; RATE_WINDOW_SECS],
}

impl RequestRateRing {
    fn new() -> Self {
        Self {
            bucket_sec: std::array::from_fn(|_| AtomicU64::new(0)),
            bucket_count: std::array::from_fn(|_| AtomicU64::new(0)),
        }
    }

    fn current_epoch_sec() -> u64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    }

    fn record_at(&self, epoch_sec: u64) {
        let idx = (epoch_sec as usize) % RATE_WINDOW_SECS;
        let prev_sec = self.bucket_sec[idx].load(Ordering::Relaxed);
        if prev_sec != epoch_sec {
            self.bucket_sec[idx].store(epoch_sec, Ordering::Relaxed);
            self.bucket_count[idx].store(1, Ordering::Relaxed);
        } else {
            self.bucket_count[idx].fetch_add(1, Ordering::Relaxed);
        }
    }

    fn record_now(&self) {
        self.record_at(Self::current_epoch_sec());
    }

    fn snapshot_at(&self, now_sec: u64, uptime_secs: u64) -> (u64, f64) {
        let cutoff = now_sec.saturating_sub(RATE_WINDOW_SECS as u64 - 1);
        let mut total = 0u64;
        for i in 0..RATE_WINDOW_SECS {
            let sec = self.bucket_sec[i].load(Ordering::Relaxed);
            if sec >= cutoff && sec <= now_sec {
                total = total.saturating_add(self.bucket_count[i].load(Ordering::Relaxed));
            }
        }
        let denom = uptime_secs.clamp(1, RATE_WINDOW_SECS as u64) as f64;
        let rps = ((total as f64 / denom) * 100.0).round() / 100.0;
        (total, rps)
    }

    fn snapshot(&self, uptime_secs: u64) -> (u64, f64) {
        self.snapshot_at(Self::current_epoch_sec(), uptime_secs)
    }
}

struct InFlightGuard<'a> {
    gauge: &'a AtomicU64,
}

impl<'a> InFlightGuard<'a> {
    fn enter(gauge: &'a AtomicU64) -> Self {
        gauge.fetch_add(1, Ordering::Relaxed);
        Self { gauge }
    }
}

impl Drop for InFlightGuard<'_> {
    fn drop(&mut self) {
        let _ = self
            .gauge
            .try_update(Ordering::Relaxed, Ordering::Relaxed, |cur| {
                Some(cur.saturating_sub(1))
            });
    }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct LatencySnapshot {
    pub count: usize,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub max_ms: f64,
    pub avg_ms: f64,
}

struct RingInner {
    buf: [f64; RING_CAPACITY],
    len: usize,
    cursor: usize,
}

impl RingInner {
    fn new() -> Self {
        Self {
            buf: [0.0; RING_CAPACITY],
            len: 0,
            cursor: 0,
        }
    }
}

/// Fixed-memory 512-sample rolling latency tracker (zero heap reallocation on hot path).
pub struct LatencyRingBuffer {
    inner: Mutex<RingInner>,
}

impl LatencyRingBuffer {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(RingInner::new()),
        }
    }

    pub fn record(&self, ms: f64) {
        if !ms.is_finite() || ms < 0.0 {
            return;
        }
        let mut guard = match self.inner.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let idx = guard.cursor;
        guard.buf[idx] = ms;
        guard.cursor = (idx + 1) % RING_CAPACITY;
        if guard.len < RING_CAPACITY {
            guard.len += 1;
        }
    }

    pub fn snapshot(&self) -> LatencySnapshot {
        let mut samples = {
            let guard = match self.inner.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            if guard.len == 0 {
                return LatencySnapshot {
                    count: 0,
                    p50_ms: 0.0,
                    p95_ms: 0.0,
                    max_ms: 0.0,
                    avg_ms: 0.0,
                };
            }
            guard.buf[..guard.len].to_vec()
        };

        compute_latency_snapshot(&mut samples)
    }
}

impl Default for LatencyRingBuffer {
    fn default() -> Self {
        Self::new()
    }
}

/// Pure P50/P95/max/avg calculator using nearest-rank percentile on finite millisecond samples.
pub fn compute_latency_snapshot(samples: &mut [f64]) -> LatencySnapshot {
    if samples.is_empty() {
        return LatencySnapshot {
            count: 0,
            p50_ms: 0.0,
            p95_ms: 0.0,
            max_ms: 0.0,
            avg_ms: 0.0,
        };
    }
    samples.sort_by(|a, b| a.total_cmp(b));
    let n = samples.len();
    let sum: f64 = samples.iter().copied().sum();
    let avg = sum / (n as f64);
    let p50_idx = (((n as f64) * 0.50).ceil() as usize).saturating_sub(1).min(n - 1);
    let p95_idx = (((n as f64) * 0.95).ceil() as usize).saturating_sub(1).min(n - 1);
    let max_val = samples[n - 1];

    let round2 = |v: f64| (v * 100.0).round() / 100.0;
    LatencySnapshot {
        count: n,
        p50_ms: round2(samples[p50_idx]),
        p95_ms: round2(samples[p95_idx]),
        max_ms: round2(max_val),
        avg_ms: round2(avg),
    }
}

pub struct TelemetryTracker {
    api_latency: LatencyRingBuffer,
    exam_submit_latency: LatencyRingBuffer,
    rate_ring: RequestRateRing,
    in_flight_requests: AtomicU64,
    total_requests: AtomicU64,
    error_4xx_count: AtomicU64,
    error_5xx_count: AtomicU64,
    rate_limited_429_count: AtomicU64,
    maintenance_blocked_503_count: AtomicU64,
    active_admin_ws_clients: AtomicUsize,
    last_history_sample_ms: AtomicI64,
    history_ring: Mutex<VecDeque<TelemetryHistoryPoint>>,
    endpoint_stats: Mutex<HashMap<String, EndpointStats>>,
    cpu_sampler: Mutex<CpuSampleState>,
    recent_audits: Mutex<VecDeque<LiveAuditEntry>>,
    audit_tx: broadcast::Sender<LiveAuditEntry>,
}

impl TelemetryTracker {
    pub fn new() -> Self {
        let (audit_tx, _) = broadcast::channel(AUDIT_BROADCAST_CAPACITY);
        Self {
            api_latency: LatencyRingBuffer::new(),
            exam_submit_latency: LatencyRingBuffer::new(),
            rate_ring: RequestRateRing::new(),
            in_flight_requests: AtomicU64::new(0),
            total_requests: AtomicU64::new(0),
            error_4xx_count: AtomicU64::new(0),
            error_5xx_count: AtomicU64::new(0),
            rate_limited_429_count: AtomicU64::new(0),
            maintenance_blocked_503_count: AtomicU64::new(0),
            active_admin_ws_clients: AtomicUsize::new(0),
            last_history_sample_ms: AtomicI64::new(0),
            history_ring: Mutex::new(VecDeque::with_capacity(HISTORY_RING_CAPACITY)),
            endpoint_stats: Mutex::new(HashMap::with_capacity(MAX_TRACKED_ENDPOINTS)),
            cpu_sampler: Mutex::new(CpuSampleState::new()),
            recent_audits: Mutex::new(VecDeque::with_capacity(AUDIT_RING_CAPACITY)),
            audit_tx,
        }
    }

    pub fn inc_admin_ws(&self) -> usize {
        self.active_admin_ws_clients.fetch_add(1, Ordering::Relaxed) + 1
    }

    pub fn dec_admin_ws(&self) -> usize {
        let prev = self.active_admin_ws_clients.load(Ordering::Relaxed);
        let _ = self
            .active_admin_ws_clients
            .try_update(Ordering::Relaxed, Ordering::Relaxed, |v| {
                Some(v.saturating_sub(1))
            });
        prev.saturating_sub(1)
    }

    pub fn active_admin_ws_count(&self) -> usize {
        self.active_admin_ws_clients.load(Ordering::Relaxed)
    }

    /// Records a real telemetry point into the bounded 60-sample Sparkline Ring Buffer
    /// (throttled to at most 1 sample every 1800ms so concurrent admin viewers never duplicate ticks).
    pub fn record_history_point(&self, point: TelemetryHistoryPoint) {
        let prev = self.last_history_sample_ms.load(Ordering::Relaxed);
        if point.ts_ms.saturating_sub(prev) < 1800 {
            return;
        }
        if self
            .last_history_sample_ms
            .compare_exchange(prev, point.ts_ms, Ordering::AcqRel, Ordering::Relaxed)
            .is_err()
        {
            return;
        }
        let mut guard = match self.history_ring.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if guard.len() >= HISTORY_RING_CAPACITY {
            guard.pop_front();
        }
        guard.push_back(point);
    }

    pub fn history_snapshot(&self) -> Vec<TelemetryHistoryPoint> {
        let guard = match self.history_ring.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        guard.iter().cloned().collect()
    }

    /// Records bounded per-endpoint latency and cache hit statistics (`<= 96` normalized endpoints).
    #[allow(dead_code)]
    pub fn record_endpoint(&self, method: &str, raw_path: &str, ms: f64, cache_status: Option<&str>) {
        self.record_endpoint_with_breakdown(method, raw_path, ms, 0.0, cache_status);
    }

    /// Records bounded per-endpoint latency with exact `db_ms` vs `rust_compute_ms` breakdown.
    pub fn record_endpoint_with_breakdown(
        &self,
        method: &str,
        raw_path: &str,
        ms: f64,
        db_ms: f64,
        cache_status: Option<&str>,
    ) {
        if !ms.is_finite() || ms < 0.0 {
            return;
        }
        let key = normalize_endpoint_path(method, raw_path);
        let now_ms = chrono::Utc::now().timestamp_millis();
        let mut guard = match self.endpoint_stats.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if !guard.contains_key(&key) && guard.len() >= MAX_TRACKED_ENDPOINTS {
            // Evict least-recently-seen endpoint so memory stays strictly bounded forever
            if let Some(oldest_key) = guard
                .iter()
                .min_by_key(|(_, st)| st.last_seen_ms)
                .map(|(k, _)| k.clone())
            {
                guard.remove(&oldest_key);
            }
        }
        guard
            .entry(key)
            .or_insert_with(EndpointStats::new)
            .record(ms, db_ms, cache_status, now_ms);
    }

    /// Returns Top `limit` slowest endpoints sorted by P95 descending (real measurements only).
    pub fn top_slow_endpoints(&self, limit: usize) -> Vec<SlowEndpointMetric> {
        let guard = match self.endpoint_stats.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let mut list: Vec<SlowEndpointMetric> = guard
            .iter()
            .filter(|(_, st)| st.len > 0)
            .map(|(k, st)| st.to_metric(k.clone()))
            .collect();
        list.sort_by(|a, b| {
            b.p95_ms
                .total_cmp(&a.p95_ms)
                .then_with(|| b.count.cmp(&a.count))
        });
        list.truncate(limit.clamp(1, 20));
        list
    }

    pub fn record_api_ms(&self, ms: f64) {
        self.api_latency.record(ms);
    }

    pub fn record_exam_submit_ms(&self, ms: f64) {
        self.exam_submit_latency.record(ms);
    }

    pub fn record_http_status(&self, status: u16) {
        self.rate_ring.record_now();
        self.total_requests.fetch_add(1, Ordering::Relaxed);
        if status == 429 {
            self.rate_limited_429_count.fetch_add(1, Ordering::Relaxed);
            self.error_4xx_count.fetch_add(1, Ordering::Relaxed);
        } else if status == 503 {
            self.maintenance_blocked_503_count
                .fetch_add(1, Ordering::Relaxed);
            self.error_5xx_count.fetch_add(1, Ordering::Relaxed);
        } else if status >= 500 {
            self.error_5xx_count.fetch_add(1, Ordering::Relaxed);
        } else if status >= 400 {
            self.error_4xx_count.fetch_add(1, Ordering::Relaxed);
        }
    }

    pub fn read_process_cpu_pct(&self) -> f64 {
        let mut guard = match self.cpu_sampler.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        guard.sample_pct()
    }

    /// Server error rate percentage (`5xx / total_requests * 100.0`, rounded to 2 decimals).
    pub fn error_rate_pct(&self) -> f64 {
        let total = self.total_requests.load(Ordering::Relaxed);
        if total == 0 {
            return 0.0;
        }
        let errs = self.error_5xx_count.load(Ordering::Relaxed);
        (((errs as f64) / (total as f64)) * 10_000.0).round() / 100.0
    }

    /// Pushes a live admin audit log into the bounded 64-entry ring buffer and broadcasts to live WS listeners.
    pub fn push_audit_log(&self, entry: LiveAuditEntry) {
        {
            let mut guard = match self.recent_audits.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            if guard.len() >= AUDIT_RING_CAPACITY {
                guard.pop_back();
            }
            guard.push_front(entry.clone());
        }
        let _ = self.audit_tx.send(entry);
    }

    pub fn recent_audit_logs(&self, limit: usize) -> Vec<LiveAuditEntry> {
        let guard = match self.recent_audits.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        guard.iter().take(limit.min(AUDIT_RING_CAPACITY)).cloned().collect()
    }

    pub fn subscribe_audit_logs(&self) -> broadcast::Receiver<LiveAuditEntry> {
        self.audit_tx.subscribe()
    }

    pub fn in_flight_requests(&self) -> u64 {
        self.in_flight_requests.load(Ordering::Relaxed)
    }

    pub fn request_rate_60s(&self, uptime_secs: u64) -> (u64, f64) {
        self.rate_ring.snapshot(uptime_secs)
    }

    pub fn api_latency_snapshot(&self) -> LatencySnapshot {
        self.api_latency.snapshot()
    }

    pub fn exam_submit_latency_snapshot(&self) -> LatencySnapshot {
        self.exam_submit_latency.snapshot()
    }

    pub fn counters(&self) -> TelemetryCounters {
        TelemetryCounters {
            total_requests: self.total_requests.load(Ordering::Relaxed),
            error_4xx_count: self.error_4xx_count.load(Ordering::Relaxed),
            error_5xx_count: self.error_5xx_count.load(Ordering::Relaxed),
            rate_limited_429_count: self.rate_limited_429_count.load(Ordering::Relaxed),
            maintenance_blocked_503_count: self
                .maintenance_blocked_503_count
                .load(Ordering::Relaxed),
            in_flight_requests: self.in_flight_requests.load(Ordering::Relaxed),
        }
    }
}

impl Default for TelemetryTracker {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TelemetryCounters {
    pub total_requests: u64,
    pub error_4xx_count: u64,
    pub error_5xx_count: u64,
    pub rate_limited_429_count: u64,
    pub maintenance_blocked_503_count: u64,
    pub in_flight_requests: u64,
}

/// Reads real resident set size (RSS) of the current Rust process in MiB.
/// - Linux (Render Docker): parses `/proc/self/statm` resident page count × 4096 bytes.
/// - Windows (Dev/CI): calls Win32 `K32GetProcessMemoryInfo` via `kernel32` (zero external crate bloat).
pub fn read_process_rss_mb() -> f64 {
    #[cfg(target_os = "linux")]
    {
        if let Ok(content) = std::fs::read_to_string("/proc/self/statm") {
            let mut parts = content.split_whitespace();
            let _total_pages = parts.next();
            if let Some(rss_pages_str) = parts.next() {
                if let Ok(rss_pages) = rss_pages_str.parse::<u64>() {
                    let bytes = rss_pages.saturating_mul(4096);
                    return ((bytes as f64 / (1024.0 * 1024.0)) * 100.0).round() / 100.0;
                }
            }
        }
        0.0
    }

    #[cfg(target_os = "windows")]
    {
        #[repr(C)]
        struct ProcessMemoryCounters {
            cb: u32,
            page_fault_count: u32,
            peak_working_set_size: usize,
            working_set_size: usize,
            quota_peak_paged_pool_usage: usize,
            quota_paged_pool_usage: usize,
            quota_peak_non_paged_pool_usage: usize,
            quota_non_paged_pool_usage: usize,
            pagefile_usage: usize,
            peak_pagefile_usage: usize,
        }

        #[link(name = "kernel32")]
        extern "system" {
            fn GetCurrentProcess() -> *mut core::ffi::c_void;
            fn K32GetProcessMemoryInfo(
                process: *mut core::ffi::c_void,
                ppsmem_counters: *mut ProcessMemoryCounters,
                cb: u32,
            ) -> i32;
        }

        let mut counters = ProcessMemoryCounters {
            cb: std::mem::size_of::<ProcessMemoryCounters>() as u32,
            page_fault_count: 0,
            peak_working_set_size: 0,
            working_set_size: 0,
            quota_peak_paged_pool_usage: 0,
            quota_paged_pool_usage: 0,
            quota_peak_non_paged_pool_usage: 0,
            quota_non_paged_pool_usage: 0,
            pagefile_usage: 0,
            peak_pagefile_usage: 0,
        };
        // SAFETY: Valid process handle and properly sized `ProcessMemoryCounters` buffer.
        let ok = unsafe {
            let h = GetCurrentProcess();
            K32GetProcessMemoryInfo(h, &mut counters, counters.cb)
        };
        if ok != 0 {
            let mb = counters.working_set_size as f64 / (1024.0 * 1024.0);
            ((mb * 100.0).round()) / 100.0
        } else {
            0.0
        }
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        0.0
    }
}

fn is_long_lived_stream_path(path: &str) -> bool {
    path == "/api/system/events"
        || path.ends_with("/stream")
        || path.starts_with("/api/ws/")
        || path == "/ws/chat"
}

/// Axum middleware recording live API latency (`Instant::now()`), 60s sliding REQ/s,
/// `in_flight_requests` gauge, `Server-Timing`, and injecting `debug_detail` ONLY for `SUPER_ADMIN`.
pub async fn telemetry_middleware(
    State(state): State<AppState>,
    req: Request,
    next: Next,
) -> Response {
    let method = req.method().as_str().to_string();
    let path = req.uri().path().to_string();
    let is_api = path.starts_with("/api/") || path == "/healthz";
    let skip_latency = is_long_lived_stream_path(&path);

    // Inspect bearer token cheaply so 5xx DB errors can include `debug_detail` strictly for SUPER_ADMIN
    let is_super_admin_req = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .and_then(|tok| crate::auth::verify_jwt(tok.trim(), &state.config.jwt_secret).ok())
        .is_some_and(|claims| claims.role == crate::models::Role::SuperAdmin);

    let _in_flight = InFlightGuard::enter(&state.telemetry.in_flight_requests);
    let started = std::time::Instant::now();
    let (mut resp, db_ms, wrapped_total_ms) = with_db_timing(next.run(req)).await;
    let total_ms = wrapped_total_ms.max(started.elapsed().as_secs_f64() * 1000.0);
    let status = resp.status().as_u16();
    let cache_status_hdr = resp
        .headers()
        .get("x-cache")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    state.telemetry.record_http_status(status);
    if is_api && !skip_latency {
        state.telemetry.record_api_ms(total_ms);
        state.telemetry.record_endpoint_with_breakdown(
            &method,
            &path,
            total_ms,
            db_ms,
            cache_status_hdr.as_deref(),
        );
    }

    // For SUPER_ADMIN callers hitting a 500 error with InternalDebugDetail, append `debug_detail` in JSON
    if is_super_admin_req && status >= 500 {
        if let Some(detail) = resp.extensions().get::<crate::error::InternalDebugDetail>().cloned() {
            let (parts, body) = resp.into_parts();
            if let Ok(bytes) = axum::body::to_bytes(body, 64 * 1024).await {
                if let Ok(mut json_val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                    if let Some(obj) = json_val.as_object_mut() {
                        obj.insert("debug_detail".to_string(), serde_json::Value::String(detail.0));
                    }
                    if let Ok(new_bytes) = serde_json::to_vec(&json_val) {
                        let mut rebuilt = Response::from_parts(parts, axum::body::Body::from(new_bytes));
                        rebuilt.headers_mut().remove(header::CONTENT_LENGTH);
                        resp = rebuilt;
                    } else {
                        resp = Response::from_parts(parts, axum::body::Body::from(bytes));
                    }
                } else {
                    resp = Response::from_parts(parts, axum::body::Body::from(bytes));
                }
            } else {
                resp = Response::from_parts(parts, axum::body::Body::empty());
            }
        }
    }

    let base_timing = format_server_timing_full(cache_status_hdr.as_deref(), db_ms, total_ms);
    let timing_name = header::HeaderName::from_static("server-timing");
    let merged_val = match resp
        .headers()
        .get(&timing_name)
        .and_then(|v| v.to_str().ok())
        .filter(|s| !s.trim().is_empty())
    {
        Some(existing) => format!("{existing}, {base_timing}"),
        None => base_timing,
    };
    if let Ok(hv) = HeaderValue::from_str(&merged_val) {
        resp.headers_mut().insert(timing_name, hv);
    }
    resp
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn telemetry_tracks_latency_error_rate_cpu_and_audit_ring() {
        let tracker = TelemetryTracker::new();
        for ms in [10.0, 20.0, 30.0, 40.0, 100.0] {
            tracker.record_api_ms(ms);
        }
        let snap = tracker.api_latency_snapshot();
        assert_eq!(snap.count, 5);
        assert_eq!(snap.p50_ms, 30.0);
        assert_eq!(snap.p95_ms, 100.0);
        assert_eq!(snap.max_ms, 100.0);

        tracker.record_http_status(200);
        tracker.record_http_status(200);
        tracker.record_http_status(200);
        tracker.record_http_status(500);
        assert_eq!(tracker.error_rate_pct(), 25.0);

        let cpu = tracker.read_process_cpu_pct();
        assert!(cpu.is_finite() && (0.0..=100.0).contains(&cpu));

        let mut rx = tracker.subscribe_audit_logs();
        for i in 0..(AUDIT_RING_CAPACITY + 5) {
            tracker.push_audit_log(LiveAuditEntry {
                id: format!("a-{i}"),
                actor_id: "admin-1".into(),
                actor_name: "Admin".into(),
                action: "TEST_ACTION".into(),
                target_type: "system".into(),
                target_id: None,
                reason: "unit test".into(),
                created_at: "2026-12-28T00:00:00Z".into(),
                created_at_ms: i as i64,
            });
        }
        let recent = tracker.recent_audit_logs(100);
        assert_eq!(recent.len(), AUDIT_RING_CAPACITY);
        assert_eq!(recent[0].id, format!("a-{}", AUDIT_RING_CAPACITY + 4));
        assert!(rx.try_recv().is_ok());
    }

    /// Definition-of-Done Test (c): Sparkline 60-point ring buffer & endpoint tracker stay strictly bounded.
    #[test]
    fn telemetry_ring_buffers_enforce_hard_bounds_and_rank_slow_endpoints() {
        let tracker = TelemetryTracker::new();
        for i in 0..100_i64 {
            tracker.record_history_point(TelemetryHistoryPoint {
                ts_ms: 1_700_000_000_000 + i * 2_000,
                rss_mb: 90.0 + (i as f64) * 0.1,
                api_p95_ms: 45.0,
                submit_p95_ms: 180.0,
                cache_hit_rate_pct: 95.2,
            });
        }
        let hist = tracker.history_snapshot();
        assert_eq!(hist.len(), HISTORY_RING_CAPACITY);
        assert_eq!(hist.last().unwrap().ts_ms, 1_700_000_000_000 + 99 * 2_000);

        // Insert 150 distinct paths -> bounded strictly at MAX_TRACKED_ENDPOINTS (96)
        for i in 0..150 {
            tracker.record_endpoint("GET", &format!("/api/custom-route-{i}"), 15.0 + i as f64, Some("HIT"));
        }
        tracker.record_endpoint("POST", "/api/public/exams/TOAN12A/submit", 240.0, Some("MISS"));
        tracker.record_endpoint("POST", "/api/public/exams/LY11B99/submit", 280.0, Some("MISS"));
        tracker.record_endpoint("GET", "/api/shop/catalog", 2.0, Some("HIT"));

        let map_len = tracker.endpoint_stats.lock().unwrap().len();
        assert!(map_len <= MAX_TRACKED_ENDPOINTS);

        let top5 = tracker.top_slow_endpoints(5);
        assert!(!top5.is_empty());
        assert_eq!(top5[0].endpoint, "POST /api/public/exams/:id/submit");
        assert_eq!(top5[0].count, 2);
        assert!(top5[0].p95_ms >= 240.0);
    }
}
