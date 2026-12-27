//! Live Rust Runtime Telemetry (`telemetry`):
//! - Real OS RSS memory reader (`/proc/self/statm` on Linux Render containers; safe Win32 FFI on Windows)
//! - Lightweight fixed-size 512-sample ring buffers for exact live `P50` & `P95` latencies (general API + dedicated `exam_submit`)
//! - Atomic request / status counters & Axum `telemetry_middleware` with `Server-Timing` header propagation.

use crate::cpu_guard::{format_server_timing, with_db_timing};
use crate::state::AppState;
use axum::extract::{Request, State};
use axum::http::{header, HeaderValue};
use axum::middleware::Next;
use axum::response::Response;
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

const RING_CAPACITY: usize = 512;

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
    total_requests: AtomicU64,
    error_5xx_count: AtomicU64,
    rate_limited_429_count: AtomicU64,
    maintenance_blocked_503_count: AtomicU64,
}

impl TelemetryTracker {
    pub fn new() -> Self {
        Self {
            api_latency: LatencyRingBuffer::new(),
            exam_submit_latency: LatencyRingBuffer::new(),
            total_requests: AtomicU64::new(0),
            error_5xx_count: AtomicU64::new(0),
            rate_limited_429_count: AtomicU64::new(0),
            maintenance_blocked_503_count: AtomicU64::new(0),
        }
    }

    pub fn record_api_ms(&self, ms: f64) {
        self.api_latency.record(ms);
    }

    pub fn record_exam_submit_ms(&self, ms: f64) {
        self.exam_submit_latency.record(ms);
    }

    pub fn record_http_status(&self, status: u16) {
        self.total_requests.fetch_add(1, Ordering::Relaxed);
        if status == 429 {
            self.rate_limited_429_count.fetch_add(1, Ordering::Relaxed);
        } else if status == 503 {
            self.maintenance_blocked_503_count
                .fetch_add(1, Ordering::Relaxed);
        } else if status >= 500 {
            self.error_5xx_count.fetch_add(1, Ordering::Relaxed);
        }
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
            error_5xx_count: self.error_5xx_count.load(Ordering::Relaxed),
            rate_limited_429_count: self.rate_limited_429_count.load(Ordering::Relaxed),
            maintenance_blocked_503_count: self
                .maintenance_blocked_503_count
                .load(Ordering::Relaxed),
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
    pub error_5xx_count: u64,
    pub rate_limited_429_count: u64,
    pub maintenance_blocked_503_count: u64,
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

/// Axum middleware recording live API latency into `TelemetryTracker` and emitting `Server-Timing`.
pub async fn telemetry_middleware(
    State(state): State<AppState>,
    req: Request,
    next: Next,
) -> Response {
    let path = req.uri().path().to_string();
    let is_api = path.starts_with("/api/") || path == "/healthz";
    let skip_latency = is_long_lived_stream_path(&path);

    let (mut resp, db_ms, total_ms) = with_db_timing(next.run(req)).await;
    let status = resp.status().as_u16();
    state.telemetry.record_http_status(status);
    if is_api && !skip_latency {
        state.telemetry.record_api_ms(total_ms);
    }

    let base_timing = format_server_timing(db_ms, total_ms);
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
