//! Unified Real-time WebSocket Hub (`GET /api/ws/realtime?token=...` & `/ws/chat?token=...`).
//! Manages per-user push channels, chat room subscriptions, typing indicators, online presence,
//! and a bounded non-blocking async MongoDB persistence channel for chat messages.

use crate::db::DbManager;
use crate::db_collections::ConsolidatedDbExt;
use crate::models_v3::{ChatChannelDoc, ChatMessageDoc};
use dashmap::DashMap;
use mongodb::bson::doc;
use mongodb::options::{Acknowledgment, WriteConcern};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{broadcast, mpsc};
use tokio::task::JoinHandle;

const USER_CHANNEL_CAPACITY: usize = 128;
const ROOM_CHANNEL_CAPACITY: usize = 256;
pub const CHAT_PERSIST_QUEUE_CAPACITY: usize = 2048;
const CHANNEL_PREVIEW_FLUSH_SECS: u64 = 3;

#[derive(Debug, Clone)]
#[allow(clippy::large_enum_variant)]
pub enum ChatPersistJob {
    #[allow(dead_code)]
    SaveMessage {
        msg: ChatMessageDoc,
        preview: String,
        quest_user_id: String,
    },
    UpdatePreviewAndQuest {
        channel_id: String,
        created_at_ms: i64,
        preview: String,
        quest_user_id: String,
    },
}

/// Bounded async MongoDB persistence handle so WS/REST chat broadcasts never block on Atlas latency.
/// Uses `WriteConcern::w(1)` for fast fire-and-forget message inserts and debounces `chat_channels`
/// `last_message_preview` updates in 3-second batches to slash MongoDB Atlas M0 write IOPS.
#[derive(Clone)]
pub struct ChatPersistHandle {
    tx: mpsc::Sender<ChatPersistJob>,
    pending_previews: Arc<DashMap<String, (String, i64)>>,
}

impl ChatPersistHandle {
    pub fn spawn(db: DbManager, realtime: Arc<RealtimeHub>) -> (Self, JoinHandle<()>) {
        let (tx, mut rx) = mpsc::channel::<ChatPersistJob>(CHAT_PERSIST_QUEUE_CAPACITY);
        let pending_previews: Arc<DashMap<String, (String, i64)>> = Arc::new(DashMap::new());
        let previews_task = pending_previews.clone();
        let db_flush = db.clone();

        let join = tokio::spawn(async move {
            let mut flush_tick = tokio::time::interval(Duration::from_secs(CHANNEL_PREVIEW_FLUSH_SECS));
            flush_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                tokio::select! {
                    _ = flush_tick.tick() => {
                        flush_debounced_channel_previews(&db_flush, &previews_task).await;
                    }
                    maybe_job = rx.recv() => {
                        let Some(job) = maybe_job else {
                            break;
                        };
                        match job {
                            ChatPersistJob::SaveMessage {
                                msg,
                                preview,
                                quest_user_id,
                            } => {
                                persist_chat_message(&db, &realtime, &previews_task, msg, preview, quest_user_id).await;
                            }
                            ChatPersistJob::UpdatePreviewAndQuest {
                                channel_id,
                                created_at_ms,
                                preview,
                                quest_user_id,
                            } => {
                                previews_task.insert(channel_id, (preview, created_at_ms));
                                if let Ok(database) = db.get().await {
                                    let _ = crate::routes::quests::record_quest_action(
                                        &database,
                                        &realtime,
                                        &quest_user_id,
                                        "social_interact",
                                        1,
                                    )
                                    .await;
                                }
                            }
                        }
                    }
                }
            }
            // Final flush before graceful shutdown
            flush_debounced_channel_previews(&db_flush, &previews_task).await;
        });
        (Self { tx, pending_previews }, join)
    }

    /// Enqueues a chat message for non-blocking persistence; falls back to spawning a task if queue is saturated
    /// so broadcast never blocks and messages are never silently dropped.
    pub fn enqueue(&self, job: ChatPersistJob, db: DbManager, realtime: Arc<RealtimeHub>) {
        if let Err(err) = self.tx.try_send(job) {
            tracing::warn!("Chat persist queue saturated; spilling to fallback async task");
            let spilled = err.into_inner();
            let previews = self.pending_previews.clone();
            tokio::spawn(async move {
                match spilled {
                    ChatPersistJob::SaveMessage {
                        msg,
                        preview,
                        quest_user_id,
                    } => {
                        persist_chat_message(&db, &realtime, &previews, msg, preview, quest_user_id).await;
                    }
                    ChatPersistJob::UpdatePreviewAndQuest {
                        channel_id,
                        created_at_ms,
                        preview,
                        quest_user_id,
                    } => {
                        previews.insert(channel_id, (preview, created_at_ms));
                        if let Ok(database) = db.get().await {
                            let _ = crate::routes::quests::record_quest_action(
                                &database,
                                &realtime,
                                &quest_user_id,
                                "social_interact",
                                1,
                            )
                            .await;
                        }
                    }
                }
            });
        }
    }
}

async fn flush_debounced_channel_previews(
    db_mgr: &DbManager,
    pending: &DashMap<String, (String, i64)>,
) {
    if pending.is_empty() {
        return;
    }
    let Ok(database) = db_mgr.get().await else {
        return;
    };
    let keys: Vec<String> = pending.iter().map(|e| e.key().clone()).collect();
    let wc = WriteConcern::builder()
        .w(Acknowledgment::Nodes(1))
        .build();
    let col = database.col::<ChatChannelDoc>("chat_channels");
    for channel_id in keys {
        if let Some((_, (preview, ts_ms))) = pending.remove(&channel_id) {
            let _ = col
                .update_one(
                    doc! { "id": &channel_id },
                    doc! {
                        "$set": {
                            "last_message_preview": &preview,
                            "last_message_at_ms": ts_ms,
                        }
                    },
                )
                .write_concern(wc.clone())
                .await;
        }
    }
}

async fn persist_chat_message(
    db_mgr: &DbManager,
    realtime: &Arc<RealtimeHub>,
    pending_previews: &DashMap<String, (String, i64)>,
    msg: ChatMessageDoc,
    preview: String,
    quest_user_id: String,
) {
    let Ok(database) = db_mgr.get().await else {
        tracing::warn!(msg_id = %msg.id, "Skipping chat persist: MongoDB unavailable");
        return;
    };
    let wc = WriteConcern::builder()
        .w(Acknowledgment::Nodes(1))
        .build();
    if let Err(err) = database
        .col::<ChatMessageDoc>("chat_messages")
        .insert_one(&msg)
        .write_concern(wc)
        .await
    {
        tracing::error!(error = %err, msg_id = %msg.id, "Failed to persist chat message");
        return;
    }
    // Coalesce/debounce channel preview updates (flushed every 3s in batch)
    pending_previews.insert(msg.channel_id.clone(), (preview, msg.created_at_ms));
    let _ = crate::routes::quests::record_quest_action(
        &database,
        realtime,
        &quest_user_id,
        "social_interact",
        1,
    )
    .await;
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealtimeEvent {
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub channel_id: Option<String>,
    pub payload: Value,
    pub ts_ms: i64,
}

impl RealtimeEvent {
    pub fn new(event_type: impl Into<String>, channel_id: Option<String>, payload: Value) -> Self {
        Self {
            event_type: event_type.into(),
            channel_id,
            payload,
            ts_ms: chrono::Utc::now().timestamp_millis(),
        }
    }
}

/// Rich live presence session entry (supports both logged-in members and unauthenticated guests).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PresenceSession {
    pub session_id: String,
    pub user_id: Option<String>,
    pub display_name: String,
    pub username: Option<String>,
    pub role: String,
    /// `"member" | "guest"`
    pub kind: String,
    pub page: String,
    pub page_label: String,
    pub activity_label: String,
    pub detail: Option<String>,
    pub started_at_ms: i64,
    pub last_seen_ms: i64,
}

pub const PRESENCE_EXPIRY_MS: i64 = 45_000;
const MAX_PRESENCE_SESSIONS: usize = 4096;

pub struct RealtimeHub {
    users: DashMap<String, broadcast::Sender<RealtimeEvent>>,
    rooms: DashMap<String, broadcast::Sender<RealtimeEvent>>,
    presence_counts: DashMap<String, AtomicUsize>,
    presence_activities: DashMap<String, String>,
    /// Rich live presence map keyed by `"u:<user_id>"` (member) or `"g:<guest_sid>"` (guest).
    presence_sessions: DashMap<String, PresenceSession>,
    slow_mode_last_sent: DashMap<(String, String), i64>,
    global_tx: broadcast::Sender<RealtimeEvent>,
}

impl RealtimeHub {
    pub fn new() -> Self {
        let (global_tx, _) = broadcast::channel(ROOM_CHANNEL_CAPACITY);
        Self {
            users: DashMap::new(),
            rooms: DashMap::new(),
            presence_counts: DashMap::new(),
            presence_activities: DashMap::new(),
            presence_sessions: DashMap::new(),
            slow_mode_last_sent: DashMap::new(),
            global_tx,
        }
    }

    /// Upserts a live presence session (member or guest) and prunes sessions stale > 45s.
    pub fn upsert_presence_session(&self, mut session: PresenceSession) {
        let now_ms = chrono::Utc::now().timestamp_millis();
        session.last_seen_ms = now_ms;
        if session.started_at_ms <= 0 || session.started_at_ms > now_ms {
            session.started_at_ms = now_ms;
        }
        let key = if let Some(ref uid) = session.user_id {
            format!("u:{uid}")
        } else {
            format!("g:{}", session.session_id)
        };
        if let Some(existing) = self.presence_sessions.get(&key) {
            // Preserve earliest valid start time for accurate session duration
            if existing.started_at_ms > 0 && existing.started_at_ms < session.started_at_ms {
                session.started_at_ms = existing.started_at_ms;
            }
        }
        if self.presence_sessions.len() >= MAX_PRESENCE_SESSIONS {
            self.prune_expired_presence(now_ms);
        }
        self.presence_sessions.insert(key, session);
    }

    pub fn prune_expired_presence(&self, now_ms: i64) {
        let cutoff = now_ms.saturating_sub(PRESENCE_EXPIRY_MS);
        self.presence_sessions.retain(|_, s| s.last_seen_ms >= cutoff);
    }

    /// Periodic memory-leak guard: prunes expired presence sessions, stale slow-mode entries (>5m),
    /// orphan activity flags, and closed user/room broadcast channels with 0 active receivers.
    pub fn prune_stale_state(&self, now_ms: i64) {
        self.prune_expired_presence(now_ms);
        let slow_cutoff = now_ms.saturating_sub(5 * 60 * 1000);
        self.slow_mode_last_sent.retain(|_, &mut ts| ts >= slow_cutoff);
        if self.slow_mode_last_sent.len() > 4096 {
            self.slow_mode_last_sent.clear();
        }
        self.users.retain(|_, tx| tx.receiver_count() > 0);
        self.rooms.retain(|_, tx| tx.receiver_count() > 0);
        if self.presence_activities.len() > MAX_PRESENCE_SESSIONS {
            self.presence_activities.retain(|uid, _| self.presence_counts.contains_key(uid));
        }
    }

    /// Returns `(members_count, guests_count, sessions_sorted)` for Admin Online Inspector.
    pub fn snapshot_online_inspector(&self) -> (usize, usize, Vec<serde_json::Value>, i64) {
        let now_ms = chrono::Utc::now().timestamp_millis();
        self.prune_expired_presence(now_ms);

        let mut sessions: Vec<PresenceSession> = self
            .presence_sessions
            .iter()
            .map(|e| e.value().clone())
            .collect();

        // Also include any WS-connected users that haven't sent an HTTP heartbeat yet
        let tracked_uids: HashSet<String> = sessions
            .iter()
            .filter_map(|s| s.user_id.clone())
            .collect();
        for uid in self.online_user_ids() {
            if !tracked_uids.contains(&uid) {
                let act = self.get_activity(&uid);
                let act_label = match act.as_str() {
                    "in_exam" => "Đang làm bài thi",
                    "pomodoro" => "Đang tập trung Pomodoro",
                    _ => "Đang trực tuyến",
                };
                sessions.push(PresenceSession {
                    session_id: format!("ws_{uid}"),
                    user_id: Some(uid.clone()),
                    display_name: "Thành viên đang trực tuyến".to_string(),
                    username: None,
                    role: "STUDENT".to_string(),
                    kind: "member".to_string(),
                    page: "/".to_string(),
                    page_label: "Trang chủ".to_string(),
                    activity_label: act_label.to_string(),
                    detail: None,
                    started_at_ms: now_ms,
                    last_seen_ms: now_ms,
                });
            }
        }

        // Members first, then most recently active
        sessions.sort_by(|a, b| {
            let am = a.kind == "member";
            let bm = b.kind == "member";
            bm.cmp(&am).then_with(|| b.last_seen_ms.cmp(&a.last_seen_ms))
        });

        let mut members_count = 0usize;
        let mut guests_count = 0usize;
        let out: Vec<serde_json::Value> = sessions
            .into_iter()
            .map(|s| {
                if s.kind == "member" {
                    members_count += 1;
                } else {
                    guests_count += 1;
                }
                let online_seconds = now_ms.saturating_sub(s.started_at_ms).max(0) / 1000;
                serde_json::json!({
                    "session_id": s.session_id,
                    "user_id": s.user_id,
                    "display_name": s.display_name,
                    "username": s.username,
                    "role": s.role,
                    "kind": s.kind,
                    "page": s.page,
                    "page_label": s.page_label,
                    "activity_label": s.activity_label,
                    "detail": s.detail,
                    "started_at_ms": s.started_at_ms,
                    "last_seen_ms": s.last_seen_ms,
                    "online_seconds": online_seconds,
                })
            })
            .collect();

        (members_count, guests_count, out, now_ms)
    }

    /// Checks whether `(channel_id, user_id)` is still within the room's slow-mode window.
    /// Returns `Err(retry_after_sec)` if blocked.
    pub fn check_slow_mode(
        &self,
        channel_id: &str,
        user_id: &str,
        slow_mode_sec: u32,
        now_ms: i64,
    ) -> Result<(), u64> {
        if slow_mode_sec == 0 {
            return Ok(());
        }
        let window_ms = (slow_mode_sec as i64) * 1000;
        let key = (channel_id.to_string(), user_id.to_string());
        if let Some(last_ms) = self.slow_mode_last_sent.get(&key).map(|v| *v) {
            let elapsed = now_ms.saturating_sub(last_ms);
            if elapsed < window_ms {
                let remaining_ms = window_ms - elapsed;
                let retry_after = ((remaining_ms + 999) / 1000).max(1) as u64;
                return Err(retry_after);
            }
        }
        Ok(())
    }

    /// Records the timestamp of an accepted message for per-room slow-mode throttling.
    pub fn record_slow_mode(&self, channel_id: &str, user_id: &str, now_ms: i64) {
        if self.slow_mode_last_sent.len() > 16_384 {
            let cutoff = now_ms - 5 * 60 * 1000;
            self.slow_mode_last_sent.retain(|_, ts| *ts >= cutoff);
            if self.slow_mode_last_sent.len() > 16_384 {
                self.slow_mode_last_sent.clear();
            }
        }
        self.slow_mode_last_sent
            .insert((channel_id.to_string(), user_id.to_string()), now_ms);
    }

    pub fn subscribe_global(&self) -> broadcast::Receiver<RealtimeEvent> {
        self.global_tx.subscribe()
    }

    pub fn broadcast_global(&self, event: RealtimeEvent) {
        let _ = self.global_tx.send(event);
    }

    pub fn subscribe_user(&self, user_id: &str) -> broadcast::Receiver<RealtimeEvent> {
        let entry = self
            .users
            .entry(user_id.to_string())
            .or_insert_with(|| broadcast::channel(USER_CHANNEL_CAPACITY).0);
        entry.subscribe()
    }

    pub fn push_user(&self, user_id: &str, event: RealtimeEvent) {
        if let Some(tx) = self.users.get(user_id) {
            let _ = tx.send(event);
        }
    }

    pub fn push_users(&self, user_ids: &[String], event: RealtimeEvent) {
        let mut seen = HashSet::new();
        for uid in user_ids {
            if seen.insert(uid.as_str()) {
                self.push_user(uid, event.clone());
            }
        }
    }

    pub fn subscribe_room(&self, channel_id: &str) -> broadcast::Receiver<RealtimeEvent> {
        let entry = self
            .rooms
            .entry(channel_id.to_string())
            .or_insert_with(|| broadcast::channel(ROOM_CHANNEL_CAPACITY).0);
        entry.subscribe()
    }

    pub fn publish_room(&self, channel_id: &str, event: RealtimeEvent) {
        if let Some(tx) = self.rooms.get(channel_id) {
            let _ = tx.send(event);
        }
    }

    pub fn mark_online(&self, user_id: &str) -> usize {
        let prev = self
            .presence_counts
            .entry(user_id.to_string())
            .or_insert_with(|| AtomicUsize::new(0))
            .fetch_add(1, Ordering::Relaxed);
        let online_total = self.online_user_ids().len();
        if prev == 0 {
            self.presence_activities
                .entry(user_id.to_string())
                .or_insert_with(|| "online".to_string());
            self.broadcast_global(RealtimeEvent::new(
                "presence:update",
                None,
                serde_json::json!({
                    "user_id": user_id,
                    "online": true,
                    "activity": self.get_activity(user_id),
                    "online_count": online_total,
                }),
            ));
        }
        online_total
    }

    /// Updates a live user's rich presence activity (`"online" | "in_exam" | "pomodoro"`).
    pub fn set_activity(&self, user_id: &str, activity: &str) {
        let normalized = match activity.trim().to_ascii_lowercase().as_str() {
            "in_exam" | "exam" => "in_exam",
            "pomodoro" | "focus" | "costudy" => "pomodoro",
            "duel" | "in_duel" => "in_exam",
            _ => "online",
        };
        if !self.is_online(user_id) {
            return;
        }
        self.presence_activities
            .insert(user_id.to_string(), normalized.to_string());
        self.broadcast_global(RealtimeEvent::new(
            "presence:update",
            None,
            serde_json::json!({
                "user_id": user_id,
                "online": true,
                "activity": normalized,
                "online_count": self.online_user_ids().len(),
            }),
        ));
    }

    pub fn get_activity(&self, user_id: &str) -> String {
        if !self.is_online(user_id) {
            return "offline".to_string();
        }
        self.presence_activities
            .get(user_id)
            .map(|v| v.value().clone())
            .unwrap_or_else(|| "online".to_string())
    }

    pub fn mark_offline(&self, user_id: &str) {
        let mut went_offline = false;
        if let Some(cnt) = self.presence_counts.get(user_id) {
            let prev = cnt.fetch_sub(1, Ordering::Relaxed);
            if prev <= 1 {
                went_offline = true;
            }
        }
        if went_offline {
            self.presence_counts.remove(user_id);
            self.presence_activities.remove(user_id);
            let online_total = self.online_user_ids().len();
            self.broadcast_global(RealtimeEvent::new(
                "presence:update",
                None,
                serde_json::json!({
                    "user_id": user_id,
                    "online": false,
                    "activity": "offline",
                    "online_count": online_total,
                }),
            ));
            // Cleanup empty user broadcast channel
            let should_clean = self
                .users
                .get(user_id)
                .map(|tx| tx.receiver_count() == 0)
                .unwrap_or(false);
            if should_clean {
                self.users.remove(user_id);
            }
        }
    }

    pub fn online_user_ids(&self) -> Vec<String> {
        self.presence_counts
            .iter()
            .filter(|e| e.value().load(Ordering::Relaxed) > 0)
            .map(|e| e.key().clone())
            .collect()
    }

    pub fn is_online(&self, user_id: &str) -> bool {
        self.presence_counts
            .get(user_id)
            .map(|e| e.value().load(Ordering::Relaxed) > 0)
            .unwrap_or(false)
    }

    pub fn cleanup_room_if_empty(&self, channel_id: &str) {
        let empty = self
            .rooms
            .get(channel_id)
            .map(|tx| tx.receiver_count() == 0)
            .unwrap_or(false);
        if empty {
            self.rooms.remove(channel_id);
        }
    }
}

impl Default for RealtimeHub {
    fn default() -> Self {
        Self::new()
    }
}
