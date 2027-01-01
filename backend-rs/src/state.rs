use crate::audit_batcher::AuditBatcherHandle;
use crate::cache::AppCache;
use crate::chat_engine::ChatHotBuffer;
use crate::cheat_log_batcher::CheatLogBatcherHandle;
use crate::config::AppConfig;
use crate::db::DbManager;
use crate::email::EmailService;
use crate::gemini::GeminiPool;
use crate::maintenance::MaintenanceHub;
use crate::models::{LiveParticipant, ProctorEvent};
use crate::rate_limit::OtpRateLimiter;
use crate::realtime::{ChatPersistHandle, RealtimeHub};
use crate::routes::speed_focus::FocusTelemetryBatcherHandle;
use crate::singleflight::Singleflight;
use crate::submit_pipeline::SubmitPipelineHandle;
use crate::telemetry::TelemetryTracker;
use crate::worker::BgWorkerHandle;
use axum::body::Bytes;
use dashmap::DashMap;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::{broadcast, Mutex, OwnedMutexGuard};

const PROCTOR_CHANNEL_CAPACITY: usize = 256;

pub struct ProctorRoom {
    pub tx: broadcast::Sender<ProctorEvent>,
    pub participants: DashMap<String, LiveParticipant>,
}

/// Real-time Live Proctor Hub managing per-exam WebSocket rooms & active student roster.
pub struct ProctorHub {
    rooms: DashMap<String, Arc<ProctorRoom>>,
}

#[allow(dead_code)]
impl ProctorHub {
    pub fn new() -> Self {
        Self {
            rooms: DashMap::new(),
        }
    }

    pub fn get_or_create_room(&self, exam_id: &str) -> Arc<ProctorRoom> {
        self.rooms
            .entry(exam_id.to_string())
            .or_insert_with(|| {
                let (tx, _) = broadcast::channel(PROCTOR_CHANNEL_CAPACITY);
                Arc::new(ProctorRoom {
                    tx,
                    participants: DashMap::new(),
                })
            })
            .clone()
    }

    pub fn subscribe(&self, exam_id: &str) -> broadcast::Receiver<ProctorEvent> {
        self.get_or_create_room(exam_id).tx.subscribe()
    }

    pub fn publish(&self, exam_id: &str, event: ProctorEvent) {
        if let Some(room) = self.rooms.get(exam_id) {
            let _ = room.tx.send(event);
        }
    }

    pub fn upsert_participant(&self, exam_id: &str, participant: LiveParticipant) {
        let room = self.get_or_create_room(exam_id);
        room.participants
            .insert(participant.attempt_id.clone(), participant);
    }

    /// Updates participant violation state and broadcasts a `violation` `ProctorEvent`
    /// when a cheat event arrives over REST (`POST /api/attempts/{id}/cheat-log`),
    /// ensuring live teacher monitors receive offline-flushed or WS-dropped violations.
    #[allow(clippy::too_many_arguments)]
    pub fn record_rest_violation(
        &self,
        exam_id: &str,
        attempt_id: &str,
        student_id: Option<String>,
        student_name: String,
        class_name: String,
        violation_count: u32,
        event_type: &str,
        detail: &str,
        timestamp_ms: i64,
    ) {
        let Some(room) = self.rooms.get(exam_id) else {
            return;
        };
        let mut participant = room
            .participants
            .get(attempt_id)
            .map(|p| p.value().clone())
            .unwrap_or_else(|| LiveParticipant {
                attempt_id: attempt_id.to_string(),
                exam_id: exam_id.to_string(),
                student_id: student_id.clone(),
                student_name: student_name.clone(),
                class_name,
                status: "away".to_string(),
                answered_count: 0,
                total_questions: 0,
                violation_count,
                last_event: Some(event_type.to_string()),
                joined_at_ms: timestamp_ms,
                last_seen_ms: timestamp_ms,
            });
        participant.violation_count = participant.violation_count.max(violation_count);
        participant.last_event = Some(event_type.to_string());
        participant.last_seen_ms = timestamp_ms;
        if matches!(event_type, "visibility_hidden" | "window_blur" | "fullscreen_exit") {
            participant.status = "away".to_string();
        }
        room.participants
            .insert(attempt_id.to_string(), participant.clone());

        let detail_summary = if detail.trim().is_empty() {
            event_type.to_string()
        } else {
            format!("{event_type}: {}", detail.trim())
        };
        let _ = room.tx.send(ProctorEvent {
            event_type: "violation".to_string(),
            exam_id: exam_id.to_string(),
            attempt_id: Some(attempt_id.to_string()),
            student_name: Some(participant.student_name.clone()),
            detail: Some(detail_summary),
            participant: Some(participant),
            participants: None,
            timestamp_ms,
        });
    }

    pub fn remove_participant(&self, exam_id: &str, attempt_id: &str) {
        if let Some(room) = self.rooms.get(exam_id) {
            room.participants.remove(attempt_id);
        }
        self.cleanup_if_empty(exam_id);
    }

    pub fn list_participants(&self, exam_id: &str) -> Vec<LiveParticipant> {
        let Some(room) = self.rooms.get(exam_id) else {
            return Vec::new();
        };
        room.participants
            .iter()
            .map(|entry| entry.value().clone())
            .collect()
    }

    pub fn cleanup_if_empty(&self, exam_id: &str) {
        let should_remove = self
            .rooms
            .get(exam_id)
            .map(|r| r.tx.receiver_count() == 0 && r.participants.is_empty())
            .unwrap_or(false);
        if should_remove {
            self.rooms.remove(exam_id);
        }
    }

    /// Prunes disconnected/stale proctor participants older than `max_idle_ms` and removes empty rooms
    /// to prevent memory growth during long uptime.
    pub fn prune_stale_participants(&self, now_ms: i64, max_idle_ms: i64) {
        let cutoff = now_ms.saturating_sub(max_idle_ms);
        let mut empty_rooms: Vec<String> = Vec::new();
        for room_ref in self.rooms.iter() {
            let room = room_ref.value();
            room.participants.retain(|_, p| p.last_seen_ms >= cutoff);
            if room.tx.receiver_count() == 0 && room.participants.is_empty() {
                empty_rooms.push(room_ref.key().clone());
            }
        }
        for key in empty_rooms {
            self.rooms.remove(&key);
        }
    }

    /// Approximate count of currently active live proctor participants across all exam rooms (0 DB I/O).
    pub fn active_participant_count(&self) -> usize {
        self.rooms.iter().map(|r| r.value().participants.len()).sum()
    }
}

impl Default for ProctorHub {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<AppConfig>,
    pub db: DbManager,
    pub gemini: Arc<GeminiPool>,
    pub email: Arc<EmailService>,
    pub cache: Arc<AppCache>,
    #[allow(dead_code)]
    pub proctor_hub: Arc<ProctorHub>,
    pub realtime: Arc<RealtimeHub>,
    pub chat_buffer: Arc<ChatHotBuffer>,
    pub chat_persist: ChatPersistHandle,
    pub otp_limiter: Arc<OtpRateLimiter>,
    pub singleflight_text: Arc<Singleflight<String>>,
    pub singleflight_lab: Arc<Singleflight<(String, String)>>,
    pub singleflight_submit: Arc<Singleflight<Bytes>>,
    pub submit_pipeline: SubmitPipelineHandle,
    pub worker: BgWorkerHandle,
    pub maintenance: Arc<MaintenanceHub>,
    pub telemetry: Arc<TelemetryTracker>,
    /// Per-user async mutex map (`user_id -> Arc<Mutex<()>>`) guaranteeing 100% dupe-proof
    /// serialized economy/trade/upgrade/fund mutations (dual-user lexicographic locking prevents deadlock).
    pub user_locks: Arc<DashMap<String, Arc<Mutex<()>>>>,
    /// Non-blocking write-behind async audit & telemetry batcher (bounded 2048, flushed every 2s).
    pub audit_batcher: AuditBatcherHandle,
    /// Non-blocking write-behind async cheat-log batcher (bounded 4096, flushed every 2s or 25 records).
    pub cheat_log_batcher: CheatLogBatcherHandle,
    /// Non-blocking write-behind async focus telemetry batcher (flushed every 3s via `fast_log_write_concern()`).
    pub focus_telemetry_batcher: FocusTelemetryBatcherHandle,
    pub started_at: Instant,
}

impl AppState {
    pub fn uptime_seconds(&self) -> u64 {
        self.started_at.elapsed().as_secs()
    }

    fn get_or_create_user_mutex(&self, user_id: &str) -> Arc<Mutex<()>> {
        if self.user_locks.len() > 8_192 {
            // Prune uncontended idle mutexes to keep RAM bounded
            self.user_locks.retain(|_, m| Arc::strong_count(m) > 1);
        }
        self.user_locks
            .entry(user_id.trim().to_string())
            .or_insert_with(|| Arc::new(Mutex::new(())))
            .clone()
    }

    /// Acquires the exclusive per-user async mutex guard for atomic economy/inventory mutations.
    pub async fn lock_user(&self, user_id: &str) -> OwnedMutexGuard<()> {
        let mutex = self.get_or_create_user_mutex(user_id);
        mutex.lock_owned().await
    }

    /// Acquires exclusive locks for two distinct users in strict lexicographic order `(min, max)`
    /// to eliminate deadlocks during P2P trades & transfers.
    pub async fn lock_two_users(
        &self,
        user_a: &str,
        user_b: &str,
    ) -> (OwnedMutexGuard<()>, Option<OwnedMutexGuard<()>>) {
        let a = user_a.trim();
        let b = user_b.trim();
        if a == b {
            return (self.lock_user(a).await, None);
        }
        let (first, second) = if a < b { (a, b) } else { (b, a) };
        let g1 = self.lock_user(first).await;
        let g2 = self.lock_user(second).await;
        (g1, Some(g2))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn proctor_hub_broadcasts_rest_violation_to_live_teacher_monitor() {
        let hub = ProctorHub::new();
        let mut rx = hub.subscribe("exam-proctor-1");

        hub.record_rest_violation(
            "exam-proctor-1",
            "att-1",
            Some("stu-1".into()),
            "Nguyễn Văn A".into(),
            "12A1".into(),
            3,
            "visibility_hidden",
            "Chuyển sang tab khác",
            1_700_000_000_000,
        );

        let ev = rx.recv().await.expect("live teacher must receive REST violation");
        assert_eq!(ev.event_type, "violation");
        assert_eq!(ev.exam_id, "exam-proctor-1");
        assert_eq!(ev.attempt_id.as_deref(), Some("att-1"));
        assert_eq!(ev.student_name.as_deref(), Some("Nguyễn Văn A"));
        assert!(ev.detail.as_deref().unwrap_or("").contains("visibility_hidden"));
        let p = ev.participant.expect("participant snapshot attached");
        assert_eq!(p.violation_count, 3);
        assert_eq!(p.status, "away");
    }
}
