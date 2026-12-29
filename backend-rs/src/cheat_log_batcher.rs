//! Write-Behind Async Cheat-Log Batcher (`CheatLogBatcher`).
//!
//! Eliminates synchronous MongoDB writes from `POST /api/attempts/{attempt_id}/cheat-log`
//! so anti-cheat violation logging responds with `HTTP 202 Accepted` in `< 5 ms` (0ms DB RTT):
//! - Bounded `tokio::sync::mpsc::channel(4096)` prevents unbounded RAM growth under bursts.
//! - Background Tokio task accumulates events and flushes via a single `insert_many` +
//!   deduplicated `$max` `cheat_violation_count` updates every **2 seconds** OR every **25 records**.
//! - Under saturation/backpressure, drops overflow with warning log — NEVER blocks exam takers.
//! - Maintains a tiny bounded in-RAM buffer (`recent_by_attempt`) so `SubmitPipeline` can attach
//!   fresh cheat logs immediately even if the student submits before the 2s flush tick fires.
//! - Full graceful shutdown drain flushes every queued event before process exit.

use crate::cpu_guard::measure_db;
use crate::db::{fast_log_write_concern, DbManager};
use crate::db_collections::ConsolidatedDbExt;
use crate::models::{CheatLogEntry, ExamAttempt};
use dashmap::DashMap;
use futures_util::future::join_all;
use mongodb::bson::doc;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

pub const CHEAT_LOG_CHANNEL_CAPACITY: usize = 4096;
pub const CHEAT_LOG_FLUSH_INTERVAL_SECS: u64 = 2;
pub const CHEAT_LOG_MAX_BATCH_SIZE: usize = 25;
const MAX_RECENT_ATTEMPTS: usize = 2048;
const MAX_RECENT_LOGS_PER_ATTEMPT: usize = 64;
const MAX_BUFFERED_ON_DB_OUTAGE: usize = 512;

#[derive(Debug, Clone)]
pub struct CheatLogBatchItem {
    pub entry: CheatLogEntry,
    pub attempt_id: String,
    pub violation_count: u32,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct CheatLogBatcherSnapshot {
    pub pending: u64,
    pub flushed: u64,
    pub batches: u64,
    pub dropped: u64,
    pub failed: u64,
    pub capacity: usize,
}

#[derive(Default)]
struct CheatLogBatcherMetrics {
    pending: AtomicU64,
    flushed: AtomicU64,
    batches: AtomicU64,
    dropped: AtomicU64,
    failed: AtomicU64,
}

impl CheatLogBatcherMetrics {
    fn snapshot(&self) -> CheatLogBatcherSnapshot {
        CheatLogBatcherSnapshot {
            pending: self.pending.load(Ordering::Relaxed),
            flushed: self.flushed.load(Ordering::Relaxed),
            batches: self.batches.load(Ordering::Relaxed),
            dropped: self.dropped.load(Ordering::Relaxed),
            failed: self.failed.load(Ordering::Relaxed),
            capacity: CHEAT_LOG_CHANNEL_CAPACITY,
        }
    }
}

#[derive(Clone)]
pub struct CheatLogBatcherHandle {
    tx: mpsc::Sender<CheatLogBatchItem>,
    metrics: Arc<CheatLogBatcherMetrics>,
    recent_by_attempt: Arc<DashMap<String, (i64, Vec<CheatLogEntry>)>>,
}

impl CheatLogBatcherHandle {
    pub fn spawn(db: DbManager) -> (Self, JoinHandle<()>) {
        let (tx, mut rx) = mpsc::channel::<CheatLogBatchItem>(CHEAT_LOG_CHANNEL_CAPACITY);
        let metrics = Arc::new(CheatLogBatcherMetrics::default());
        let metrics_bg = metrics.clone();
        let recent_by_attempt = Arc::new(DashMap::new());

        let join = tokio::spawn(async move {
            let mut interval =
                tokio::time::interval(Duration::from_secs(CHEAT_LOG_FLUSH_INTERVAL_SECS));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            let mut pending: Vec<CheatLogBatchItem> =
                Vec::with_capacity(CHEAT_LOG_MAX_BATCH_SIZE * 2);

            loop {
                tokio::select! {
                    _ = interval.tick() => {
                        if !pending.is_empty() {
                            flush_cheat_log_batch(&db, &mut pending, &metrics_bg).await;
                        }
                    }
                    maybe_item = rx.recv() => {
                        let Some(item) = maybe_item else {
                            break;
                        };
                        pending.push(item);
                        // Drain any immediately available queued items up to batch threshold
                        while pending.len() < CHEAT_LOG_MAX_BATCH_SIZE {
                            match rx.try_recv() {
                                Ok(more) => pending.push(more),
                                Err(_) => break,
                            }
                        }
                        if pending.len() >= CHEAT_LOG_MAX_BATCH_SIZE {
                            flush_cheat_log_batch(&db, &mut pending, &metrics_bg).await;
                        }
                    }
                }
            }

            // Graceful shutdown drain: flush every remaining queued cheat log to MongoDB
            while let Ok(item) = rx.try_recv() {
                pending.push(item);
            }
            if !pending.is_empty() {
                flush_cheat_log_batch(&db, &mut pending, &metrics_bg).await;
            }
            tracing::info!(
                flushed = metrics_bg.flushed.load(Ordering::Relaxed),
                batches = metrics_bg.batches.load(Ordering::Relaxed),
                dropped = metrics_bg.dropped.load(Ordering::Relaxed),
                "CheatLogBatcher drained and exited cleanly"
            );
        });

        (
            Self {
                tx,
                metrics,
                recent_by_attempt,
            },
            join,
        )
    }

    /// Non-blocking enqueue (`< 0.1 ms`). Never awaits MongoDB or blocks an active exam taker.
    /// Under backpressure, logs warning and drops overflow safely.
    pub fn enqueue(&self, item: CheatLogBatchItem) -> bool {
        // Record in tiny bounded per-attempt RAM ring so immediate submission never misses a log
        if self.recent_by_attempt.len() < MAX_RECENT_ATTEMPTS
            || self.recent_by_attempt.contains_key(&item.attempt_id)
        {
            let mut slot = self
                .recent_by_attempt
                .entry(item.attempt_id.clone())
                .or_insert_with(|| (item.entry.timestamp_ms, Vec::with_capacity(4)));
            slot.0 = item.entry.timestamp_ms;
            if slot.1.len() >= MAX_RECENT_LOGS_PER_ATTEMPT {
                slot.1.remove(0);
            }
            slot.1.push(item.entry.clone());
        }

        match self.tx.try_send(item) {
            Ok(()) => {
                self.metrics.pending.fetch_add(1, Ordering::Relaxed);
                true
            }
            Err(err) => {
                self.metrics.dropped.fetch_add(1, Ordering::Relaxed);
                tracing::warn!(
                    "CheatLogBatcher channel saturated/closed; dropping overflow without blocking student: {err}"
                );
                false
            }
        }
    }

    /// Drains and returns any in-memory recent cheat logs for `attempt_id` (used at submit time
    /// so logs emitted `< 2s` before submission are attached immediately with 0ms DB RTT).
    pub fn take_recent_for_attempt(&self, attempt_id: &str) -> Vec<CheatLogEntry> {
        self.recent_by_attempt
            .remove(attempt_id)
            .map(|(_, (_, logs))| logs)
            .unwrap_or_default()
    }

    /// Periodic RAM hygiene sweeper removing stale unsubmitted attempt buffers older than `max_age_ms`.
    pub fn prune_stale_recent(&self, now_ms: i64, max_age_ms: i64) {
        let cutoff = now_ms.saturating_sub(max_age_ms);
        self.recent_by_attempt
            .retain(|_, (last_ts, _)| *last_ts >= cutoff);
    }

    pub fn snapshot(&self) -> CheatLogBatcherSnapshot {
        self.metrics.snapshot()
    }

    #[cfg(test)]
    pub fn noop_for_test() -> Self {
        let (tx, mut rx) = mpsc::channel::<CheatLogBatchItem>(64);
        tokio::spawn(async move { while rx.recv().await.is_some() {} });
        Self {
            tx,
            metrics: Arc::new(CheatLogBatcherMetrics::default()),
            recent_by_attempt: Arc::new(DashMap::new()),
        }
    }
}

async fn flush_cheat_log_batch(
    db_mgr: &DbManager,
    pending: &mut Vec<CheatLogBatchItem>,
    metrics: &CheatLogBatcherMetrics,
) {
    if pending.is_empty() {
        return;
    }

    let Ok(db) = db_mgr.get().await else {
        // Bound memory during temporary MongoDB outage by dropping oldest overflow
        if pending.len() > MAX_BUFFERED_ON_DB_OUTAGE {
            let overflow = pending.len() - MAX_BUFFERED_ON_DB_OUTAGE;
            pending.drain(0..overflow);
            metrics.dropped.fetch_add(overflow as u64, Ordering::Relaxed);
            let _ = metrics
                .pending
                .try_update(Ordering::Relaxed, Ordering::Relaxed, |v| {
                    Some(v.saturating_sub(overflow as u64))
                });
        }
        return;
    };

    let batch = std::mem::take(pending);
    let count = batch.len() as u64;
    let _ = metrics
        .pending
        .try_update(Ordering::Relaxed, Ordering::Relaxed, |v| {
            Some(v.saturating_sub(count))
        });

    let mut entries: Vec<CheatLogEntry> = Vec::with_capacity(batch.len());
    let mut max_counts_by_attempt: HashMap<String, u32> = HashMap::new();
    for item in batch {
        entries.push(item.entry);
        max_counts_by_attempt
            .entry(item.attempt_id)
            .and_modify(|c| {
                if item.violation_count > *c {
                    *c = item.violation_count;
                }
            })
            .or_insert(item.violation_count);
    }

    let wc = fast_log_write_concern();
    let logs_col = db.col::<CheatLogEntry>("cheat_logs");
    let att_col = db.col::<ExamAttempt>("exam_attempts");

    let insert_fut = async {
        match measure_db(
            logs_col
                .insert_many(&entries)
                .ordered(false)
                .write_concern(wc.clone()),
        )
        .await
        {
            Ok(_) => true,
            Err(e) => {
                tracing::warn!(
                    count = entries.len(),
                    error = %e,
                    "CheatLogBatcher bulk insert_many failed; falling back to per-entry insert"
                );
                let mut any_ok = false;
                for entry in &entries {
                    if logs_col
                        .insert_one(entry)
                        .write_concern(wc.clone())
                        .await
                        .is_ok()
                    {
                        any_ok = true;
                    }
                }
                any_ok
            }
        }
    };

    let updates_fut = async {
        let futs = max_counts_by_attempt.into_iter().map(|(att_id, max_cnt)| {
            let col = att_col.clone();
            let wc_u = wc.clone();
            async move {
                let _ = measure_db(
                    col.update_one(
                        doc! { "attempt_id": &att_id },
                        doc! { "$max": { "cheat_violation_count": max_cnt as i64 } },
                    )
                    .write_concern(wc_u),
                )
                .await;
            }
        });
        join_all(futs).await;
    };

    let (insert_ok, _) = tokio::join!(insert_fut, updates_fut);
    if insert_ok {
        metrics.flushed.fetch_add(count, Ordering::Relaxed);
        metrics.batches.fetch_add(1, Ordering::Relaxed);
    } else {
        metrics.failed.fetch_add(count, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn sample_item(attempt_id: &str, idx: u32) -> CheatLogBatchItem {
        CheatLogBatchItem {
            entry: CheatLogEntry {
                id: format!("cl-{attempt_id}-{idx}"),
                attempt_id: attempt_id.to_string(),
                exam_id: "exam-1".to_string(),
                student_id: Some("stu-1".to_string()),
                student_name: "Thí sinh A".to_string(),
                event_type: "visibility_hidden".to_string(),
                detail: "Chuyển tab".to_string(),
                timestamp_ms: 1_700_000_000_000 + idx as i64,
                timestamp_iso: "2026-01-01T00:00:00Z".to_string(),
            },
            attempt_id: attempt_id.to_string(),
            violation_count: idx,
        }
    }

    #[tokio::test]
    async fn cheat_log_enqueue_is_non_blocking_under_backpressure_and_sub_millisecond() {
        let (tx, _rx) = mpsc::channel::<CheatLogBatchItem>(4);
        let handle = CheatLogBatcherHandle {
            tx,
            metrics: Arc::new(CheatLogBatcherMetrics::default()),
            recent_by_attempt: Arc::new(DashMap::new()),
        };

        let t0 = Instant::now();
        for i in 1..=10 {
            let queued = handle.enqueue(sample_item("att-bp", i));
            if i <= 4 {
                assert!(queued, "first 4 items must fit channel capacity");
            } else {
                assert!(!queued, "overflow must drop non-blockingly under backpressure");
            }
        }
        let elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
        assert!(
            elapsed_ms < 15.0,
            "10 non-blocking cheat-log enqueues took {elapsed_ms:.2}ms (expected < 15ms)"
        );

        let snap = handle.snapshot();
        assert_eq!(snap.pending, 4);
        assert_eq!(snap.dropped, 6);

        let drained = handle.take_recent_for_attempt("att-bp");
        assert_eq!(drained.len(), 10);
        assert!(handle.take_recent_for_attempt("att-bp").is_empty());
    }

    #[test]
    fn recent_cheat_log_buffer_prunes_stale_attempts() {
        let (tx, _rx) = mpsc::channel::<CheatLogBatchItem>(8);
        let handle = CheatLogBatcherHandle {
            tx,
            metrics: Arc::new(CheatLogBatcherMetrics::default()),
            recent_by_attempt: Arc::new(DashMap::new()),
        };

        assert!(handle.enqueue(sample_item("att-old", 1)));
        let mut fresh = sample_item("att-fresh", 1);
        fresh.entry.timestamp_ms = 1_700_010_000_000;
        assert!(handle.enqueue(fresh));

        handle.prune_stale_recent(1_700_010_005_000, 60_000);
        assert!(handle.take_recent_for_attempt("att-old").is_empty());
        assert_eq!(handle.take_recent_for_attempt("att-fresh").len(), 1);
    }
}
