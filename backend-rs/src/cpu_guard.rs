//! Render Free (`0.1 vCPU / 512 MB RAM`) CPU Concurrency Guard & Per-Request `Server-Timing` Tracker.
//!
//! 1. `run_cpu_heavy`: bounds CPU-intensive synchronous work (Argon2 hashing/verification,
//!    PDF/DOCX/XLSX parsing, print/export rendering) to at most `2` concurrent `spawn_blocking`
//!    slots via a global `tokio::sync::Semaphore`, ensuring Chat WebSockets and Exam Room
//!    endpoints NEVER stall behind heavy CPU jobs on a `0.1 vCPU` container.
//! 2. `with_db_timing` / `measure_db`: zero-allocation per-request task-local microsecond
//!    accumulator emitting lightweight `Server-Timing: db;dur=..., total;dur=...` headers.

use std::future::{Future, IntoFuture};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::Semaphore;

/// Hard concurrency cap for CPU-heavy blocking tasks on `0.1 vCPU` Render Free containers.
pub const MAX_CONCURRENT_HEAVY_CPU: usize = 2;

static HEAVY_CPU_SEMAPHORE: Semaphore = Semaphore::const_new(MAX_CONCURRENT_HEAVY_CPU);

tokio::task_local! {
    static REQ_DB_US: Arc<AtomicU64>;
}

/// Runs a CPU-heavy synchronous closure on Tokio's blocking pool while holding one of the
/// `MAX_CONCURRENT_HEAVY_CPU` semaphore permits so async I/O and WebSockets stay responsive.
pub async fn run_cpu_heavy<F, R>(job: F) -> Result<R, tokio::task::JoinError>
where
    F: FnOnce() -> R + Send + 'static,
    R: Send + 'static,
{
    let _permit = HEAVY_CPU_SEMAPHORE
        .acquire()
        .await
        .expect("HEAVY_CPU_SEMAPHORE is never closed");
    tokio::task::spawn_blocking(job).await
}

/// Executes an async HTTP handler inside a task-local DB timing scope and returns
/// `(response, db_duration_ms, total_duration_ms)`.
pub async fn with_db_timing<Fut, R>(fut: Fut) -> (R, f64, f64)
where
    Fut: Future<Output = R>,
{
    let counter = Arc::new(AtomicU64::new(0));
    let started = Instant::now();
    let result = REQ_DB_US.scope(counter.clone(), fut).await;
    let total_ms = (started.elapsed().as_micros() as f64) / 1000.0;
    let db_ms = (counter.load(Ordering::Relaxed) as f64) / 1000.0;
    (result, db_ms, total_ms)
}

/// Adds elapsed microseconds to the active HTTP request's `Server-Timing: db` bucket
/// AND records real MongoDB RTT into the global telemetry ring buffer.
#[inline]
pub fn record_db_us(elapsed_us: u64) {
    crate::telemetry::record_global_db_rtt_ms((elapsed_us as f64) / 1000.0);
    let _ = REQ_DB_US.try_with(|c| {
        c.fetch_add(elapsed_us, Ordering::Relaxed);
    });
}

/// Measures an async MongoDB call (including `mongodb::action::*` `IntoFuture` builders)
/// and records its latency into `Server-Timing: db` and global MongoDB RTT P50/P95.
#[inline]
pub async fn measure_db<Fut, R>(fut: Fut) -> R
where
    Fut: IntoFuture<Output = R>,
{
    let t0 = Instant::now();
    let out = fut.into_future().await;
    record_db_us(t0.elapsed().as_micros() as u64);
    out
}

/// Formats a compact RFC-compliant `Server-Timing` header value (`db;dur=1.2, total;dur=3.4`).
#[allow(dead_code)]
pub fn format_server_timing(db_ms: f64, total_ms: f64) -> String {
    format!("db;dur={:.1}, total;dur={:.1}", db_ms.max(0.0), total_ms.max(0.0))
}

/// Formats a full RFC-compliant `Server-Timing` header value including L1 cache outcome
/// and exact `db` vs `rust` compute breakdown
/// (`cache;desc=HIT|MISS|SWR|COALESCED, db;dur=..., rust;dur=..., total;dur=...`).
pub fn format_server_timing_full(cache_desc: Option<&str>, db_ms: f64, total_ms: f64) -> String {
    let db = db_ms.max(0.0);
    let total = total_ms.max(db);
    let rust = (total - db).max(0.0);
    match cache_desc.map(str::trim).filter(|s| !s.is_empty()) {
        Some(c) => format!(
            "cache;desc={c}, db;dur={db:.1}, rust;dur={rust:.1}, total;dur={total:.1}"
        ),
        None => format!("db;dur={db:.1}, rust;dur={rust:.1}, total;dur={total:.1}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;
    use std::time::Duration;

    #[tokio::test]
    async fn cpu_heavy_semaphore_enforces_max_two_concurrent_workers() {
        let active = Arc::new(AtomicUsize::new(0));
        let peak = Arc::new(AtomicUsize::new(0));
        let mut handles = Vec::new();
        for _ in 0..6 {
            let a = active.clone();
            let p = peak.clone();
            handles.push(tokio::spawn(async move {
                run_cpu_heavy(move || {
                    let cur = a.fetch_add(1, Ordering::SeqCst) + 1;
                    p.fetch_max(cur, Ordering::SeqCst);
                    std::thread::sleep(Duration::from_millis(20));
                    a.fetch_sub(1, Ordering::SeqCst);
                })
                .await
                .unwrap();
            }));
        }
        for h in handles {
            h.await.unwrap();
        }
        assert!(
            peak.load(Ordering::SeqCst) <= MAX_CONCURRENT_HEAVY_CPU,
            "Peak concurrent CPU-heavy jobs exceeded cap"
        );
    }

    #[tokio::test]
    async fn server_timing_accumulates_db_microseconds_per_request() {
        let (val, db_ms, total_ms) = with_db_timing(async {
            measure_db(async {
                tokio::time::sleep(Duration::from_millis(5)).await;
                42
            })
            .await
        })
        .await;
        assert_eq!(val, 42);
        assert!(db_ms >= 3.0);
        assert!(total_ms >= db_ms);
        let hdr = format_server_timing(db_ms, total_ms);
        assert!(hdr.starts_with("db;dur=") && hdr.contains("total;dur="));
    }
}
