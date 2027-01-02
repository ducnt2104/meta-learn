//! Write-Behind Async Audit & Telemetry Batcher (Phase 2 Performance).
//!
//! Buffers audit & lightweight telemetry log entries in a bounded `tokio::sync::mpsc` channel
//! (capacity `2048`) and flushes them in batches every `15` seconds via MongoDB `insert_many`
//! using `fast_log_write_concern()`, so audit & telemetry persistence NEVER blocks HTTP API latency.

use crate::db::DbManager;
use crate::db_collections::ConsolidatedDbExt;
use crate::models_v3::AdminAuditLogDoc;
use mongodb::bson::Document;
use std::time::Duration;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

pub const AUDIT_BATCH_CHANNEL_CAPACITY: usize = 2048;
const AUDIT_FLUSH_INTERVAL_SECS: u64 = 15;
const AUDIT_MAX_BATCH_SIZE: usize = 64;

#[derive(Debug, Clone)]
#[allow(clippy::large_enum_variant)]
pub enum AuditBatchEvent {
    AdminAudit(AdminAuditLogDoc),
    TelemetrySample(Document),
}

#[derive(Clone)]
pub struct AuditBatcherHandle {
    tx: mpsc::Sender<AuditBatchEvent>,
}

impl AuditBatcherHandle {
    pub fn spawn(db: DbManager) -> (Self, JoinHandle<()>) {
        let (tx, mut rx) = mpsc::channel::<AuditBatchEvent>(AUDIT_BATCH_CHANNEL_CAPACITY);
        let join = tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(AUDIT_FLUSH_INTERVAL_SECS));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            let mut pending_audits: Vec<AdminAuditLogDoc> = Vec::with_capacity(AUDIT_MAX_BATCH_SIZE);
            let mut pending_telemetry: Vec<Document> = Vec::with_capacity(AUDIT_MAX_BATCH_SIZE);

            loop {
                tokio::select! {
                    _ = interval.tick() => {
                        flush_batches(&db, &mut pending_audits, &mut pending_telemetry).await;
                    }
                    maybe_ev = rx.recv() => {
                        let Some(ev) = maybe_ev else {
                            break;
                        };
                        match ev {
                            AuditBatchEvent::AdminAudit(a) => pending_audits.push(a),
                            AuditBatchEvent::TelemetrySample(t) => pending_telemetry.push(t),
                        }
                        if pending_audits.len() >= AUDIT_MAX_BATCH_SIZE
                            || pending_telemetry.len() >= AUDIT_MAX_BATCH_SIZE
                        {
                            flush_batches(&db, &mut pending_audits, &mut pending_telemetry).await;
                        }
                    }
                }
            }
            // Final graceful flush on shutdown
            flush_batches(&db, &mut pending_audits, &mut pending_telemetry).await;
        });

        (Self { tx }, join)
    }

    /// Creates a detached no-op/in-memory handle suitable for unit tests without MongoDB.
    #[cfg(test)]
    pub fn noop_for_test() -> Self {
        let (tx, mut rx) = mpsc::channel::<AuditBatchEvent>(64);
        tokio::spawn(async move { while rx.recv().await.is_some() {} });
        Self { tx }
    }

    /// Non-blocking enqueue of an `AdminAuditLogDoc`. Never awaits network I/O on the request thread.
    pub fn record_admin_audit(&self, entry: AdminAuditLogDoc) {
        if let Err(err) = self.tx.try_send(AuditBatchEvent::AdminAudit(entry)) {
            tracing::warn!("Audit batcher queue saturated; dropping non-critical telemetry/audit buffer overflow: {err}");
        }
    }

    /// Non-blocking enqueue of a lightweight telemetry document sample.
    #[allow(dead_code)]
    pub fn record_telemetry(&self, sample: Document) {
        let _ = self.tx.try_send(AuditBatchEvent::TelemetrySample(sample));
    }
}

async fn flush_batches(
    db_mgr: &DbManager,
    audits: &mut Vec<AdminAuditLogDoc>,
    telemetry: &mut Vec<Document>,
) {
    if audits.is_empty() && telemetry.is_empty() {
        return;
    }
    let Ok(db) = db_mgr.get().await else {
        // Keep bounded memory if DB is temporarily unreachable
        if audits.len() > 256 {
            audits.drain(0..audits.len() - 256);
        }
        if telemetry.len() > 256 {
            telemetry.drain(0..telemetry.len() - 256);
        }
        return;
    };

    let wc = crate::db::fast_log_write_concern();

    if !audits.is_empty() {
        let batch = std::mem::take(audits);
        let col = db.col::<AdminAuditLogDoc>("admin_audit_logs");
        if let Err(e) = col
            .insert_many(&batch)
            .ordered(false)
            .write_concern(wc.clone())
            .await
        {
            // Fall back to individual inserts so one duplicate key doesn't lose the batch
            tracing::warn!(count = batch.len(), error = %e, "Batch admin_audit_logs insert failed; falling back");
            for item in batch {
                let _ = col.insert_one(&item).write_concern(wc.clone()).await;
            }
        }
    }

    if !telemetry.is_empty() {
        let batch = std::mem::take(telemetry);
        let col = db.col::<Document>("telemetry_samples");
        let _ = col
            .insert_many(&batch)
            .ordered(false)
            .write_concern(wc)
            .await;
    }
}
