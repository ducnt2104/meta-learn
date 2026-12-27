//! Ultra-Fast In-Memory Chat Ring Buffer (`chat_engine`).
//!
//! Eliminates 5-second room-open latency on Render `0.1 vCPU` + Atlas M0 by keeping the latest
//! `80` messages of every active chat channel in RAM (`DashMap` + `VecDeque`), bounded strictly
//! under a hard `16 MB` memory ceiling (`<= 20 MB` target) with deterministic LRU room eviction.
//!
//! Capabilities:
//! - `< 1ms` room open (`get_latest`) with zero MongoDB queries once warmed
//! - Instant `after_id` / `after_ms` delta catch-up (`get_after`) after temporary WebSocket disconnects
//! - Live in-memory reaction & delete synchronization (`update_reactions`, `mark_deleted`)
//! - Hard byte & room ceiling guarantees RSS never grows unbounded under sustained message floods.

use dashmap::DashMap;
use serde_json::Value;
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, RwLock};

/// Latest messages kept hot per active room.
pub const ROOM_RING_CAPACITY: usize = 80;
/// Hard global memory cap for the entire chat buffer (`16 MB <= 20 MB`).
pub const MAX_CHAT_BUFFER_BYTES: usize = 16 * 1024 * 1024;
/// Maximum number of hot rooms retained concurrently before LRU eviction.
pub const MAX_HOT_ROOMS: usize = 256;

#[derive(Debug, Clone)]
pub struct CachedChatMsg {
    pub id: String,
    pub created_at_ms: i64,
    pub view: Arc<Value>,
    pub approx_bytes: usize,
}

impl CachedChatMsg {
    pub fn from_view(view: Value) -> Self {
        let id = view
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let created_at_ms = view
            .get("created_at_ms")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let approx_bytes = estimate_view_bytes(&view);
        Self {
            id,
            created_at_ms,
            view: Arc::new(view),
            approx_bytes,
        }
    }
}

fn estimate_view_bytes(v: &Value) -> usize {
    // Fast O(1) structural byte estimate (avoids re-serializing JSON just to measure RAM)
    let content_len = v
        .get("content")
        .and_then(Value::as_str)
        .map(|s| s.len())
        .unwrap_or(0);
    let extra = if v.get("share_card").is_some_and(|x| !x.is_null()) {
        512
    } else {
        0
    } + if v.get("attachments").and_then(Value::as_array).is_some_and(|a| !a.is_empty()) {
        384
    } else {
        0
    };
    640 + content_len * 2 + extra
}

struct RoomRingBuffer {
    messages: VecDeque<CachedChatMsg>,
    warmed: bool,
    approx_bytes: usize,
    last_access_ms: i64,
}

impl RoomRingBuffer {
    fn new(now_ms: i64) -> Self {
        Self {
            messages: VecDeque::with_capacity(ROOM_RING_CAPACITY),
            warmed: false,
            approx_bytes: 0,
            last_access_ms: now_ms,
        }
    }
}

pub struct ChatHotBuffer {
    rooms: DashMap<String, Arc<RwLock<RoomRingBuffer>>>,
    total_bytes: AtomicUsize,
    max_bytes: usize,
    max_rooms: usize,
}

impl ChatHotBuffer {
    pub fn new() -> Self {
        Self::with_limits(MAX_CHAT_BUFFER_BYTES, MAX_HOT_ROOMS)
    }

    pub fn with_limits(max_bytes: usize, max_rooms: usize) -> Self {
        Self {
            rooms: DashMap::new(),
            total_bytes: AtomicUsize::new(0),
            max_bytes: max_bytes.max(16 * 1024),
            max_rooms: max_rooms.max(4),
        }
    }

    #[allow(dead_code)]
    pub fn approx_total_bytes(&self) -> usize {
        self.total_bytes.load(Ordering::Relaxed)
    }

    #[allow(dead_code)]
    pub fn room_count(&self) -> usize {
        self.rooms.len()
    }

    pub fn is_warmed(&self, channel_id: &str) -> bool {
        let Some(entry) = self.rooms.get(channel_id) else {
            return false;
        };
        entry
            .read()
            .map(|g| g.warmed)
            .unwrap_or(false)
    }

    /// Hydrates a cold room from an ordered (oldest -> newest) slice loaded from MongoDB.
    pub fn seed_room(&self, channel_id: &str, ordered_views: Vec<Value>) {
        let now_ms = chrono::Utc::now().timestamp_millis();
        let room_arc = self
            .rooms
            .entry(channel_id.to_string())
            .or_insert_with(|| Arc::new(RwLock::new(RoomRingBuffer::new(now_ms))))
            .clone();

        let mut delta_added: usize = 0;
        let mut delta_removed: usize = 0;

        if let Ok(mut guard) = room_arc.write() {
            delta_removed += guard.approx_bytes;
            guard.messages.clear();
            guard.approx_bytes = 0;
            let start = ordered_views.len().saturating_sub(ROOM_RING_CAPACITY);
            for v in ordered_views.into_iter().skip(start) {
                let item = CachedChatMsg::from_view(v);
                guard.approx_bytes += item.approx_bytes;
                delta_added += item.approx_bytes;
                guard.messages.push_back(item);
            }
            guard.warmed = true;
            guard.last_access_ms = now_ms;
        }

        self.adjust_total_bytes(delta_added, delta_removed);
        self.evict_if_needed(channel_id);
    }

    /// Appends a newly broadcast message directly to the room ring buffer (0 DB wait).
    pub fn push_message(&self, channel_id: &str, view: Value) {
        let now_ms = chrono::Utc::now().timestamp_millis();
        let item = CachedChatMsg::from_view(view);
        let room_arc = self
            .rooms
            .entry(channel_id.to_string())
            .or_insert_with(|| Arc::new(RwLock::new(RoomRingBuffer::new(now_ms))))
            .clone();

        let mut added = 0usize;
        let mut removed = 0usize;

        if let Ok(mut guard) = room_arc.write() {
            guard.last_access_ms = now_ms;
            // Deduplicate if the same message ID is pushed twice
            if guard.messages.iter().any(|m| m.id == item.id) {
                return;
            }
            if guard.messages.len() >= ROOM_RING_CAPACITY {
                if let Some(oldest) = guard.messages.pop_front() {
                    guard.approx_bytes = guard.approx_bytes.saturating_sub(oldest.approx_bytes);
                    removed += oldest.approx_bytes;
                }
            }
            added += item.approx_bytes;
            guard.approx_bytes += item.approx_bytes;
            guard.messages.push_back(item);
        }

        self.adjust_total_bytes(added, removed);
        self.evict_if_needed(channel_id);
    }

    /// Returns `(ordered_views, oldest_id_in_buffer, has_full_ring)` when room is warmed in RAM.
    pub fn get_latest(&self, channel_id: &str, limit: usize) -> Option<(Vec<Value>, Option<String>, bool)> {
        let room_arc = self.rooms.get(channel_id)?.clone();
        let now_ms = chrono::Utc::now().timestamp_millis();
        let mut guard = room_arc.write().ok()?;
        if !guard.warmed {
            return None;
        }
        guard.last_access_ms = now_ms;
        let total = guard.messages.len();
        let take = limit.min(total);
        let skip = total.saturating_sub(take);
        let views: Vec<Value> = guard
            .messages
            .iter()
            .skip(skip)
            .map(|m| (*m.view).clone())
            .collect();
        let oldest_id = views
            .first()
            .and_then(|v| v.get("id"))
            .and_then(Value::as_str)
            .map(str::to_string);
        let might_have_more = total >= ROOM_RING_CAPACITY || skip > 0;
        Some((views, oldest_id, might_have_more))
    }

    /// Returns missed messages strictly newer than `(after_id, after_ms)` directly from RAM.
    /// Returns `None` if the room is cold or the requested cursor fell off the ring buffer tail.
    pub fn get_after(
        &self,
        channel_id: &str,
        after_id: Option<&str>,
        after_ms: Option<i64>,
    ) -> Option<Vec<Value>> {
        let room_arc = self.rooms.get(channel_id)?.clone();
        let now_ms = chrono::Utc::now().timestamp_millis();
        let mut guard = room_arc.write().ok()?;
        if !guard.warmed {
            return None;
        }
        guard.last_access_ms = now_ms;

        if let Some(aid) = after_id.map(str::trim).filter(|s| !s.is_empty()) {
            if let Some(pos) = guard.messages.iter().position(|m| m.id == aid) {
                let missed: Vec<Value> = guard
                    .messages
                    .iter()
                    .skip(pos + 1)
                    .map(|m| (*m.view).clone())
                    .collect();
                return Some(missed);
            }
        }

        if let Some(ams) = after_ms.filter(|&v| v > 0) {
            // Only answer from RAM if our ring buffer covers back to `ams` (or room has < ROOM_RING_CAPACITY total)
            let earliest_ms = guard
                .messages
                .front()
                .map(|m| m.created_at_ms)
                .unwrap_or(i64::MAX);
            if guard.messages.len() < ROOM_RING_CAPACITY || earliest_ms <= ams {
                let missed: Vec<Value> = guard
                    .messages
                    .iter()
                    .filter(|m| m.created_at_ms > ams)
                    .map(|m| (*m.view).clone())
                    .collect();
                return Some(missed);
            }
        }

        None
    }

    pub fn update_reactions(
        &self,
        channel_id: &str,
        message_id: &str,
        reactions: &HashMap<String, Vec<String>>,
    ) {
        let Some(room_arc) = self.rooms.get(channel_id).map(|e| e.clone()) else {
            return;
        };
        if let Ok(mut guard) = room_arc.write() {
            for msg in &mut guard.messages {
                if msg.id == message_id {
                    let mut cloned = (*msg.view).clone();
                    if let Some(obj) = cloned.as_object_mut() {
                        obj.insert(
                            "reactions".to_string(),
                            serde_json::to_value(reactions).unwrap_or(Value::Object(Default::default())),
                        );
                    }
                    msg.view = Arc::new(cloned);
                    break;
                }
            }
        };
    }

    pub fn mark_deleted(&self, channel_id: &str, message_id: &str) {
        let Some(room_arc) = self.rooms.get(channel_id).map(|e| e.clone()) else {
            return;
        };
        let mut removed = 0usize;
        if let Ok(mut guard) = room_arc.write() {
            if let Some(pos) = guard.messages.iter().position(|m| m.id == message_id) {
                if let Some(old) = guard.messages.remove(pos) {
                    guard.approx_bytes = guard.approx_bytes.saturating_sub(old.approx_bytes);
                    removed = old.approx_bytes;
                }
            }
        }
        if removed > 0 {
            self.adjust_total_bytes(0, removed);
        }
    }

    pub fn invalidate_room(&self, channel_id: &str) {
        if let Some((_, room_arc)) = self.rooms.remove(channel_id) {
            if let Ok(guard) = room_arc.read() {
                self.adjust_total_bytes(0, guard.approx_bytes);
            }
        }
    }

    fn adjust_total_bytes(&self, added: usize, removed: usize) {
        if added >= removed {
            self.total_bytes
                .fetch_add(added - removed, Ordering::Relaxed);
        } else {
            let diff = removed - added;
            let mut cur = self.total_bytes.load(Ordering::Relaxed);
            while let Err(next) = self.total_bytes.compare_exchange_weak(
                cur,
                cur.saturating_sub(diff),
                Ordering::Relaxed,
                Ordering::Relaxed,
            ) {
                cur = next;
            }
        }
    }

    /// Evicts oldest-accessed inactive rooms whenever memory or room count crosses budget.
    fn evict_if_needed(&self, protect_channel: &str) {
        while self.total_bytes.load(Ordering::Relaxed) > self.max_bytes
            || self.rooms.len() > self.max_rooms
        {
            let mut victim: Option<(String, i64)> = None;
            for entry in self.rooms.iter() {
                if entry.key() == protect_channel {
                    continue;
                }
                let ts = entry
                    .value()
                    .read()
                    .map(|g| g.last_access_ms)
                    .unwrap_or(0);
                match &victim {
                    None => victim = Some((entry.key().clone(), ts)),
                    Some((_, min_ts)) if ts < *min_ts => victim = Some((entry.key().clone(), ts)),
                    _ => {}
                }
            }
            let Some((victim_key, _)) = victim else {
                break;
            };
            self.invalidate_room(&victim_key);
        }
    }
}

impl Default for ChatHotBuffer {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn ring_buffer_caps_per_room_at_80_and_enforces_hard_ram_ceiling_under_5000_messages() {
        // Tiny 128 KB cap + max 12 rooms to stress-test eviction deterministically
        let buf = ChatHotBuffer::with_limits(128 * 1024, 12);
        for room_idx in 0..40 {
            let cid = format!("room_{room_idx}");
            buf.seed_room(&cid, vec![]);
            for msg_idx in 0..130 {
                buf.push_message(
                    &cid,
                    json!({
                        "id": format!("m_{room_idx}_{msg_idx}"),
                        "channel_id": cid,
                        "content": format!("Tin nhắn kiểm thử số {msg_idx} trong phòng {room_idx}"),
                        "created_at_ms": (room_idx * 1000 + msg_idx) as i64,
                    }),
                );
            }
        }
        assert!(
            buf.room_count() <= 12,
            "Room count {} exceeded max_rooms 12",
            buf.room_count()
        );
        assert!(
            buf.approx_total_bytes() <= 160 * 1024,
            "Total bytes {} grew unbounded",
            buf.approx_total_bytes()
        );
        // Latest room keeps strictly the most recent 80 messages
        let (latest, _, _) = buf.get_latest("room_39", 100).unwrap();
        assert_eq!(latest.len(), ROOM_RING_CAPACITY);
        assert_eq!(latest.first().unwrap()["id"], "m_39_50");
        assert_eq!(latest.last().unwrap()["id"], "m_39_129");
    }

    #[test]
    fn after_id_delta_sync_and_live_mutations_work_in_ram() {
        let buf = ChatHotBuffer::new();
        buf.seed_room(
            "ch_general",
            vec![
                json!({ "id": "m1", "content": "Chào bạn", "created_at_ms": 1000, "reactions": {} }),
                json!({ "id": "m2", "content": "Học tốt nhé", "created_at_ms": 2000, "reactions": {} }),
            ],
        );
        buf.push_message(
            "ch_general",
            json!({ "id": "m3", "content": "Câu 5 giải thế nào?", "created_at_ms": 3000, "reactions": {} }),
        );

        let missed = buf.get_after("ch_general", Some("m1"), None).unwrap();
        assert_eq!(missed.len(), 2);
        assert_eq!(missed[0]["id"], "m2");
        assert_eq!(missed[1]["id"], "m3");

        let mut reacts = HashMap::new();
        reacts.insert("🔥".to_string(), vec!["u1".to_string()]);
        buf.update_reactions("ch_general", "m3", &reacts);
        let (latest, _, _) = buf.get_latest("ch_general", 10).unwrap();
        assert_eq!(latest[2]["reactions"]["🔥"][0], "u1");

        buf.mark_deleted("ch_general", "m2");
        let (after_del, _, _) = buf.get_latest("ch_general", 10).unwrap();
        assert_eq!(after_del.len(), 2);
        assert_eq!(after_del[0]["id"], "m1");
        assert_eq!(after_del[1]["id"], "m3");
    }
}
