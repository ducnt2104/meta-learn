//! Community & Realtime Chat State Machine, Deep-Link Share Parser, Slow-Mode & Error Mapping,
//! RBAC Hierarchy Moderation Guard, and Sticker Display Resolver
//! (1:1 parity with `frontend/src/lib/communityHelpers.ts`).

use crate::shop::catalog_phase2::parse_phase2_catalog;
use crate::shop::catalog_v3::parse_v3_catalog;
use crate::shop::index_engine::infer_style_tag;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::cell::RefCell;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ResolvedSticker {
    pub id: String,
    #[serde(rename = "packId")]
    pub pack_id: String,
    #[serde(rename = "packName")]
    pub pack_name: String,
    pub glyph: String,
    pub label: String,
    pub bg: String,
    pub accent: String,
}

#[derive(Debug, Clone)]
struct LegacyStickerEntry {
    code: String,
    label: String,
    glyph: String,
    bg: String,
    accent: String,
}

#[derive(Debug, Clone)]
struct LegacyStickerPack {
    id: String,
    name: String,
    stickers: Vec<LegacyStickerEntry>,
}

#[derive(Debug, Clone)]
struct Phase2PackMeta {
    name: String,
    style: String,
    colors: [String; 3],
}

struct StickerCatalogCache {
    legacy_packs: Vec<LegacyStickerPack>,
    phase2_by_id: HashMap<String, Phase2PackMeta>,
}

impl StickerCatalogCache {
    fn build() -> Self {
        let v3_items = parse_v3_catalog();
        let mut legacy_packs = Vec::new();
        for item in v3_items {
            if item.category != "stickers" {
                continue;
            }
            let mut entries = Vec::new();
            if let Some(arr) = item
                .config
                .get("stickers")
                .and_then(Value::as_array)
            {
                for st in arr {
                    let code = st
                        .get("code")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();
                    if code.is_empty() {
                        continue;
                    }
                    entries.push(LegacyStickerEntry {
                        code,
                        label: st
                            .get("label")
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .to_string(),
                        glyph: st
                            .get("glyph")
                            .and_then(Value::as_str)
                            .unwrap_or("✨")
                            .to_string(),
                        bg: st
                            .get("bg")
                            .and_then(Value::as_str)
                            .unwrap_or("#EEF2FF")
                            .to_string(),
                        accent: st
                            .get("accent")
                            .and_then(Value::as_str)
                            .unwrap_or("#4F46E5")
                            .to_string(),
                    });
                }
            }
            legacy_packs.push(LegacyStickerPack {
                id: item.id,
                name: item.name,
                stickers: entries,
            });
        }

        let p2_items = parse_phase2_catalog();
        let mut phase2_by_id = HashMap::with_capacity(p2_items.len() + 16);
        for item in p2_items {
            let meta = Phase2PackMeta {
                name: item.name,
                style: item.style,
                colors: item.colors,
            };
            if let Some(bare) = item.id.strip_prefix("theme:") {
                phase2_by_id.insert(bare.to_string(), meta.clone());
            } else if item.category == "themes" {
                phase2_by_id.insert(format!("theme:{}", item.id), meta.clone());
            }
            phase2_by_id.insert(item.id, meta);
        }

        StickerCatalogCache {
            legacy_packs,
            phase2_by_id,
        }
    }
}

thread_local! {
    static STICKER_CACHE: RefCell<Option<StickerCatalogCache>> = const { RefCell::new(None) };
}

fn with_sticker_cache<R>(f: impl FnOnce(&StickerCatalogCache) -> R) -> R {
    STICKER_CACHE.with(|cell| {
        let mut opt = cell.borrow_mut();
        if opt.is_none() {
            *opt = Some(StickerCatalogCache::build());
        }
        f(opt.as_ref().expect("StickerCatalogCache initialized"))
    })
}

/// Exact-name confirmation guard for destructive Disband actions (Class & Chat Room).
pub fn matches_exact_disband_name_impl(input: &str, target: &str) -> bool {
    let cleaned_target = target.trim();
    if cleaned_target.is_empty() {
        return false;
    }
    input.trim() == cleaned_target
}

/// Normalizes backend join_mode aliases (`AUTO_JOIN` <-> `OPEN`, `APPROVAL_REQUIRED` <-> `APPROVAL`, `INVITE_ONLY`).
pub fn normalize_join_mode_impl(mode: &str) -> &'static str {
    let upper = mode.trim().to_ascii_uppercase();
    match upper.as_str() {
        "APPROVAL" | "APPROVAL_REQUIRED" => "APPROVAL",
        "INVITE_ONLY" => "INVITE_ONLY",
        _ => "OPEN",
    }
}

pub fn join_mode_label_impl(mode: &str) -> &'static str {
    match normalize_join_mode_impl(mode) {
        "APPROVAL" => "Cần duyệt",
        "INVITE_ONLY" => "Chỉ theo lời mời",
        _ => "Mở tự do",
    }
}

pub fn encode_uri_component(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'!' | b'~' | b'*' | b'\'' | b'(' | b')') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

pub fn decode_uri_component(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
        } else if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hi = (bytes[i + 1] as char).to_digit(16);
            let lo = (bytes[i + 2] as char).to_digit(16);
            if let (Some(h), Some(l)) = (hi, lo) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
            out.push(bytes[i]);
            i += 1;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Normalizes shared resource URLs, fixing legacy `/library?open=` links to `/library?lab=`.
pub fn normalize_share_card_url_impl(kind: &str, id: &str, raw_url: &str) -> String {
    let clean_id = id.trim();
    let trimmed_url = raw_url.trim();
    let clean_kind = kind.trim();

    if clean_kind == "lab" {
        if trimmed_url.starts_with("/library") {
            if let Some(idx) = trimmed_url.find("?open=") {
                let mut rewritten = String::with_capacity(trimmed_url.len());
                rewritten.push_str(&trimmed_url[..idx]);
                rewritten.push_str("?lab=");
                rewritten.push_str(&trimmed_url[idx + 6..]);
                return rewritten;
            }
            if let Some(idx) = trimmed_url.find("&open=") {
                let mut rewritten = String::with_capacity(trimmed_url.len());
                rewritten.push_str(&trimmed_url[..idx]);
                rewritten.push_str("&lab=");
                rewritten.push_str(&trimmed_url[idx + 6..]);
                return rewritten;
            }
            return trimmed_url.to_string();
        }
        return format!("/library?lab={}", encode_uri_component(clean_id));
    }

    if clean_kind == "exam" {
        if trimmed_url.starts_with("/exam/") {
            return trimmed_url.to_string();
        }
        return format!("/exam/{}", encode_uri_component(clean_id));
    }

    if clean_kind == "lesson" {
        if trimmed_url.starts_with("/learn/") {
            return trimmed_url.to_string();
        }
        return format!("/learn/{}", encode_uri_component(clean_id));
    }

    if trimmed_url.is_empty() {
        "/".to_string()
    } else {
        trimmed_url.to_string()
    }
}

fn parse_query_params(query_string: &str) -> HashMap<String, String> {
    let trimmed = query_string.trim();
    let qs = match trimmed.find('?') {
        Some(idx) => &trimmed[idx + 1..],
        None => trimmed,
    };
    let qs = match qs.find('#') {
        Some(idx) => &qs[..idx],
        None => qs,
    };
    let mut map = HashMap::new();
    for pair in qs.split('&') {
        if pair.is_empty() {
            continue;
        }
        let (k, v) = match pair.find('=') {
            Some(eq) => (&pair[..eq], &pair[eq + 1..]),
            None => (pair, ""),
        };
        let key = decode_uri_component(k);
        if !key.is_empty() && !map.contains_key(&key) {
            map.insert(key, decode_uri_component(v));
        }
    }
    map
}

/// Parses deep-link query params for `/chat` returning `"null"` or `{ kind, id, title, subtitle?, url }`.
pub fn parse_chat_share_deeplink_json_impl(query_string: &str) -> String {
    let params = parse_query_params(query_string);
    let share_kind = params
        .get("share_kind")
        .map(|s| s.trim())
        .unwrap_or("");
    let share_id = params.get("share_id").map(|s| s.trim()).unwrap_or("");
    let share_title = params
        .get("share_title")
        .map(|s| s.trim())
        .unwrap_or("");
    let share_url = params.get("share_url").map(|s| s.trim()).unwrap_or("");
    let share_subtitle = params
        .get("share_subtitle")
        .map(|s| s.trim())
        .unwrap_or("");

    if !share_kind.is_empty() && !share_id.is_empty() {
        let title = if share_title.is_empty() {
            share_id
        } else {
            share_title
        };
        let url = normalize_share_card_url_impl(share_kind, share_id, share_url);
        let mut obj = Map::new();
        obj.insert("kind".to_string(), Value::String(share_kind.to_string()));
        obj.insert("id".to_string(), Value::String(share_id.to_string()));
        obj.insert("title".to_string(), Value::String(title.to_string()));
        if !share_subtitle.is_empty() {
            obj.insert(
                "subtitle".to_string(),
                Value::String(share_subtitle.to_string()),
            );
        }
        obj.insert("url".to_string(), Value::String(url));
        return Value::Object(obj).to_string();
    }

    let legacy_lab = params.get("share_lab").map(|s| s.trim()).unwrap_or("");
    if !legacy_lab.is_empty() {
        let title = if share_title.is_empty() {
            legacy_lab
        } else {
            share_title
        };
        let url = normalize_share_card_url_impl("lab", legacy_lab, share_url);
        return json!({
            "kind": "lab",
            "id": legacy_lab,
            "title": title,
            "url": url
        })
        .to_string();
    }

    "null".to_string()
}

pub fn compute_slow_mode_remaining_impl(until_ms: f64, now_ms: f64) -> u32 {
    if !until_ms.is_finite() || !now_ms.is_finite() {
        return 0;
    }
    let diff = until_ms - now_ms;
    if diff <= 0.0 {
        return 0;
    }
    (diff / 1000.0).ceil().max(0.0) as u32
}

pub fn format_chat_error_impl(code: &str, fallback: &str, retry_after_sec: f64) -> String {
    let upper = code.trim().to_ascii_uppercase();
    let trimmed_fb = fallback.trim();
    match upper.as_str() {
        "ROOM_DISBANDED" => {
            "Nhóm / phòng này đã bị giải tán và không còn nhận tin nhắn mới.".to_string()
        }
        "BANNED" => "Bạn đã bị chặn khỏi phòng trò chuyện này.".to_string(),
        "ROOM_LOCKED" => {
            "Phòng đang ở chế độ Chỉ đọc (chỉ Chủ phòng và Phó quản trị được gửi tin).".to_string()
        }
        "SLOW_MODE" => {
            if retry_after_sec.is_finite() && retry_after_sec > 0.0 {
                format!(
                    "Chế độ chậm đang bật — vui lòng chờ {} giây rồi gửi lại.",
                    retry_after_sec.ceil() as u64
                )
            } else {
                "Chế độ chậm đang bật — vui lòng chờ vài giây trước khi gửi tin tiếp theo."
                    .to_string()
            }
        }
        "RESTRICTED" => {
            if !trimmed_fb.is_empty() {
                trimmed_fb.to_string()
            } else {
                "Tài khoản của bạn đang bị hạn chế quyền gửi nội dung trong phòng này.".to_string()
            }
        }
        _ => {
            if !trimmed_fb.is_empty() {
                trimmed_fb.to_string()
            } else {
                "Không thể gửi tin nhắn lúc này.".to_string()
            }
        }
    }
}

fn get_msg_client_id(msg: &Map<String, Value>) -> String {
    msg.get("clientMsgId")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            msg.get("client_msg_id")
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
        })
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

fn get_msg_id(msg: &Map<String, Value>) -> String {
    msg.get("id")
        .and_then(Value::as_str)
        .map(|s| s.to_string())
        .unwrap_or_default()
}

fn clear_delivery_error_fields(msg: &mut Map<String, Value>) {
    msg.remove("_errorCode");
    msg.remove("_errorMessage");
    msg.remove("_retryAfterSec");
}

/// Reconciles optimistic chat messages across `"append"`, `"ack"`, `"incoming"`, `"fail"`, `"retry"`,
/// preserving all arbitrary JSON fields on `ChatMessageItem`.
pub fn reconcile_chat_messages_json_impl(
    action: &str,
    list_json: &str,
    payload_json: &str,
) -> String {
    let parsed_list: Vec<Value> = serde_json::from_str(list_json).unwrap_or_default();
    let mut list: Vec<Map<String, Value>> = parsed_list
        .into_iter()
        .filter_map(|v| v.as_object().cloned())
        .collect();

    let payload_val: Value = serde_json::from_str(payload_json)
        .unwrap_or_else(|_| Value::String(payload_json.trim().to_string()));

    match action.trim() {
        "append" => {
            let opt_map = payload_val
                .as_object()
                .and_then(|o| {
                    if o.contains_key("id")
                        || o.contains_key("content")
                        || o.contains_key("clientMsgId")
                        || o.contains_key("client_msg_id")
                    {
                        Some(o.clone())
                    } else {
                        o.get("optimistic")
                            .or_else(|| o.get("message"))
                            .and_then(Value::as_object)
                            .cloned()
                    }
                });
            if let Some(mut optimistic) = opt_map {
                let cid = get_msg_client_id(&optimistic);
                let oid = get_msg_id(&optimistic);
                let duplicate = !cid.is_empty()
                    && list
                        .iter()
                        .any(|m| get_msg_client_id(m) == cid || (!oid.is_empty() && get_msg_id(m) == oid));
                if !duplicate {
                    optimistic.insert(
                        "_deliveryStatus".to_string(),
                        Value::String("sending".to_string()),
                    );
                    list.push(optimistic);
                }
            }
        }
        "ack" => {
            if let Some(p_obj) = payload_val.as_object() {
                let client_msg_id = get_msg_client_id(p_obj);
                let ack_obj = p_obj
                    .get("ack")
                    .and_then(Value::as_object)
                    .unwrap_or(p_obj);
                let ack_msg = ack_obj.get("message").and_then(Value::as_object);
                let server_id = ack_msg
                    .and_then(|m| m.get("id"))
                    .and_then(Value::as_str)
                    .or_else(|| ack_obj.get("id").and_then(Value::as_str))
                    .map(|s| s.to_string())
                    .filter(|s| !s.is_empty());

                let already_has_server_id = server_id
                    .as_ref()
                    .map(|sid| list.iter().any(|m| get_msg_id(m) == *sid))
                    .unwrap_or(false);

                if already_has_server_id {
                    let sid = server_id.unwrap_or_default();
                    list.retain(|m| {
                        if get_msg_id(m) == sid {
                            return true;
                        }
                        get_msg_client_id(m) != client_msg_id
                    });
                } else {
                    let mut matched = false;
                    let ack_created_at = ack_msg
                        .and_then(|m| m.get("created_at_ms"))
                        .cloned()
                        .or_else(|| ack_obj.get("createdAtMs").cloned())
                        .or_else(|| ack_obj.get("created_at_ms").cloned());

                    for m in &mut list {
                        if !client_msg_id.is_empty()
                            && (get_msg_client_id(m) == client_msg_id
                                || get_msg_id(m) == client_msg_id)
                        {
                            matched = true;
                            let prev_id = get_msg_id(m);
                            let prev_created = m.get("created_at_ms").cloned();
                            if let Some(am) = ack_msg {
                                for (k, v) in am {
                                    m.insert(k.clone(), v.clone());
                                }
                            }
                            let final_id = server_id.clone().unwrap_or(prev_id);
                            if !final_id.is_empty() {
                                m.insert("id".to_string(), Value::String(final_id));
                            }
                            if let Some(ts) = ack_created_at.clone().or(prev_created) {
                                m.insert("created_at_ms".to_string(), ts);
                            }
                            m.insert(
                                "clientMsgId".to_string(),
                                Value::String(client_msg_id.clone()),
                            );
                            m.insert(
                                "client_msg_id".to_string(),
                                Value::String(client_msg_id.clone()),
                            );
                            m.insert(
                                "_deliveryStatus".to_string(),
                                Value::String("sent".to_string()),
                            );
                            clear_delivery_error_fields(m);
                        }
                    }

                    if !matched {
                        if let Some(am) = ack_msg {
                            let mut appended = am.clone();
                            if !client_msg_id.is_empty() {
                                appended.insert(
                                    "clientMsgId".to_string(),
                                    Value::String(client_msg_id.clone()),
                                );
                                appended.insert(
                                    "client_msg_id".to_string(),
                                    Value::String(client_msg_id),
                                );
                            }
                            appended.insert(
                                "_deliveryStatus".to_string(),
                                Value::String("sent".to_string()),
                            );
                            clear_delivery_error_fields(&mut appended);
                            list.push(appended);
                        }
                    }
                }
            }
        }
        "incoming" => {
            let inc_opt = payload_val.as_object().and_then(|o| {
                if o.contains_key("id") || o.contains_key("content") {
                    Some(o.clone())
                } else {
                    o.get("incoming")
                        .or_else(|| o.get("message"))
                        .and_then(Value::as_object)
                        .cloned()
                }
            });
            if let Some(incoming) = inc_opt {
                let inc_id = get_msg_id(&incoming);
                let inc_cid = get_msg_client_id(&incoming);
                let existing_idx = list.iter().position(|m| {
                    (!inc_id.is_empty() && get_msg_id(m) == inc_id)
                        || (!inc_cid.is_empty()
                            && (get_msg_client_id(m) == inc_cid || get_msg_id(m) == inc_cid))
                });

                if let Some(idx) = existing_idx {
                    let existing = &mut list[idx];
                    for (k, v) in incoming {
                        existing.insert(k, v);
                    }
                    existing.insert(
                        "_deliveryStatus".to_string(),
                        Value::String("sent".to_string()),
                    );
                    clear_delivery_error_fields(existing);
                } else {
                    let mut next_msg = incoming;
                    next_msg.insert(
                        "_deliveryStatus".to_string(),
                        Value::String("sent".to_string()),
                    );
                    clear_delivery_error_fields(&mut next_msg);
                    list.push(next_msg);
                }
            }
        }
        "fail" => {
            if let Some(p_obj) = payload_val.as_object() {
                let client_msg_id = get_msg_client_id(p_obj);
                let fail_obj = p_obj
                    .get("failure")
                    .and_then(Value::as_object)
                    .unwrap_or(p_obj);
                let code_opt = fail_obj
                    .get("code")
                    .and_then(Value::as_str)
                    .map(|s| s.to_string());
                let message_str = fail_obj
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let retry_opt = fail_obj
                    .get("retryAfterSec")
                    .and_then(Value::as_f64)
                    .filter(|v| v.is_finite());

                let formatted_err = format_chat_error_impl(
                    code_opt.as_deref().unwrap_or(""),
                    message_str,
                    retry_opt.unwrap_or(0.0),
                );

                for m in &mut list {
                    if !client_msg_id.is_empty()
                        && (get_msg_client_id(m) == client_msg_id
                            || get_msg_id(m) == client_msg_id)
                    {
                        m.insert(
                            "_deliveryStatus".to_string(),
                            Value::String("failed".to_string()),
                        );
                        match &code_opt {
                            Some(c) => {
                                m.insert("_errorCode".to_string(), Value::String(c.clone()));
                            }
                            None => {
                                m.remove("_errorCode");
                            }
                        }
                        m.insert(
                            "_errorMessage".to_string(),
                            Value::String(formatted_err.clone()),
                        );
                        match retry_opt {
                            Some(r) => {
                                m.insert("_retryAfterSec".to_string(), json!(r));
                            }
                            None => {
                                m.remove("_retryAfterSec");
                            }
                        }
                    }
                }
            }
        }
        "retry" => {
            let client_msg_id = match &payload_val {
                Value::String(s) => s.trim().to_string(),
                Value::Object(o) => get_msg_client_id(o),
                _ => String::new(),
            };
            if !client_msg_id.is_empty() {
                for m in &mut list {
                    if get_msg_client_id(m) == client_msg_id || get_msg_id(m) == client_msg_id {
                        m.insert(
                            "_deliveryStatus".to_string(),
                            Value::String("sending".to_string()),
                        );
                        clear_delivery_error_fields(m);
                    }
                }
            }
        }
        _ => {}
    }

    let out_values: Vec<Value> = list.into_iter().map(Value::Object).collect();
    serde_json::to_string(&out_values).unwrap_or_else(|_| "[]".to_string())
}

/// Pure RBAC hierarchy guard matching Phase 3 Backend:
/// - Self-moderation is always forbidden
/// - Nobody can moderate `OWNER`
/// - `ADMIN` and `OWNER` can moderate `MODERATOR` and `MEMBER`
/// - `MODERATOR` can only moderate `MEMBER`
pub fn can_moderate_target_impl(actor_role: &str, target_role: &str, is_self: bool) -> bool {
    if is_self {
        return false;
    }
    let actor = actor_role.trim();
    let target = target_role.trim();
    if target == "OWNER" {
        return false;
    }
    if actor == "ADMIN" || actor == "OWNER" {
        return target == "MODERATOR" || target == "MEMBER";
    }
    if actor == "MODERATOR" {
        return target == "MEMBER";
    }
    false
}

fn phase2_style_palette(style: &str) -> [&'static str; 3] {
    match style {
        "galaxy" => ["#312E81", "#7C3AED", "#22D3EE"],
        "classic" => ["#1E3A8A", "#D97706", "#FDE68A"],
        "cyberpunk" => ["#090D1F", "#EC4899", "#00F5D4"],
        "nature" => ["#064E3B", "#10B981", "#A3E635"],
        "minimal" => ["#334155", "#64748B", "#E2E8F0"],
        "anime" => ["#831843", "#F472B6", "#38BDF8"],
        "ocean" => ["#0C4A6E", "#0EA5E9", "#2DD4BF"],
        "fire" => ["#7F1D1D", "#EF4444", "#FACC15"],
        "crystal" => ["#164E63", "#67E8F9", "#C084FC"],
        "retro" => ["#3B0764", "#F97316", "#FDE047"],
        _ => ["#1E3A8A", "#D97706", "#FDE68A"],
    }
}

fn phase2_sticker_glyphs(style: &str) -> [&'static str; 6] {
    match style {
        "galaxy" => ["🌌", "🚀", "🪐", "✨", "☄️", "🔭"],
        "classic" => ["📜", "🏆", "🎓", "✒️", "📚", "🦉"],
        "cyberpunk" => ["🤖", "⚡", "💻", "🛸", "🔋", "🌐"],
        "nature" => ["🌿", "🌸", "🍀", "🦋", "🌳", "☀️"],
        "minimal" => ["💡", "✅", "🎯", "📌", "📝", "👏"],
        "anime" => ["🌟", "🔥", "💫", "🎀", "😺", "🎉"],
        "ocean" => ["🌊", "🐬", "🐚", "⚓", "🧊", "🐋"],
        "fire" => ["🔥", "⚔️", "👑", "🐉", "💥", "🥇"],
        "crystal" => ["💎", "❄️", "🔮", "✨", "💠", "👑"],
        "retro" => ["🕹️", "👾", "📼", "🎸", "🌈", "⭐"],
        _ => ["📜", "🏆", "🎓", "✒️", "📚", "🦉"],
    }
}

const PHASE2_STICKER_LABELS: [&str; 6] = [
    "Tuyệt vời!",
    "Cố lên nhé!",
    "Hiểu rồi!",
    "Đỉnh cao!",
    "Tập trung!",
    "Chúc mừng!",
];

fn resolve_phase2_pack_meta(pack_id: &str, cache: &StickerCatalogCache) -> Phase2PackMeta {
    if let Some(found) = cache.phase2_by_id.get(pack_id) {
        return found.clone();
    }
    let style = infer_style_tag(&pack_id.replace('_', " ")).to_string();
    let without_theme = pack_id.strip_prefix("theme:").unwrap_or(pack_id);
    let after_p2 = match without_theme.find("_p2_") {
        Some(idx) => &without_theme[idx + 4..],
        None => without_theme,
    };
    let without_digits = match after_p2.rfind('_') {
        Some(idx)
            if !after_p2[idx + 1..].is_empty()
                && after_p2[idx + 1..].bytes().all(|b| b.is_ascii_digit()) =>
        {
            &after_p2[..idx]
        }
        _ => after_p2,
    };
    let name: String = without_digits
        .split('_')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ");
    let palette = phase2_style_palette(&style);
    Phase2PackMeta {
        name: if name.is_empty() {
            pack_id.to_string()
        } else {
            name
        },
        style,
        colors: [
            palette[0].to_string(),
            palette[1].to_string(),
            palette[2].to_string(),
        ],
    }
}

pub fn resolve_sticker_display(sticker_id: &str) -> Option<ResolvedSticker> {
    let raw = sticker_id.trim();
    if raw.is_empty() {
        return None;
    }

    let (pack_part, code_part) = match raw.find(':') {
        Some(colon_idx) if colon_idx > 0 => (&raw[..colon_idx], &raw[colon_idx + 1..]),
        _ => ("", raw),
    };

    with_sticker_cache(|cache| {
        // 1. Legacy v3 catalog packs (`packId:code`, bare `code`, or bare `packId`)
        for pack in &cache.legacy_packs {
            if !pack_part.is_empty() && pack.id != pack_part {
                continue;
            }
            if raw == pack.id {
                if let Some(first) = pack.stickers.first() {
                    return Some(ResolvedSticker {
                        id: format!("{}:{}", pack.id, first.code),
                        pack_id: pack.id.clone(),
                        pack_name: pack.name.clone(),
                        glyph: first.glyph.clone(),
                        label: first.label.clone(),
                        bg: first.bg.clone(),
                        accent: first.accent.clone(),
                    });
                }
            }
            if let Some(found) = pack.stickers.iter().find(|s| s.code == code_part) {
                return Some(ResolvedSticker {
                    id: format!("{}:{}", pack.id, found.code),
                    pack_id: pack.id.clone(),
                    pack_name: pack.name.clone(),
                    glyph: found.glyph.clone(),
                    label: found.label.clone(),
                    bg: found.bg.clone(),
                    accent: found.accent.clone(),
                });
            }
        }

        // 2. Phase 2 expansion sticker packs (`stk_p2_*` or `stk_p2_*:1..6`)
        let p2_pack_id = if !pack_part.is_empty() {
            pack_part
        } else {
            raw
        };
        if p2_pack_id.contains("_p2_") {
            let meta = resolve_phase2_pack_meta(p2_pack_id, cache);
            let glyphs = phase2_sticker_glyphs(&meta.style);
            let parsed_idx = code_part
                .parse::<usize>()
                .ok()
                .filter(|&n| (1..=6).contains(&n))
                .unwrap_or(1);
            let zero_idx = parsed_idx - 1;
            return Some(ResolvedSticker {
                id: format!("{}:{}", p2_pack_id, parsed_idx),
                pack_id: p2_pack_id.to_string(),
                pack_name: meta.name.clone(),
                glyph: glyphs[zero_idx].to_string(),
                label: PHASE2_STICKER_LABELS
                    .get(zero_idx)
                    .copied()
                    .unwrap_or(meta.name.as_str())
                    .to_string(),
                bg: format!("{}22", meta.colors[0]),
                accent: meta.colors[1].clone(),
            });
        }

        // 3. Safe generic fallback
        Some(ResolvedSticker {
            id: raw.to_string(),
            pack_id: if pack_part.is_empty() {
                "sticker".to_string()
            } else {
                pack_part.to_string()
            },
            pack_name: "Nhãn dán".to_string(),
            glyph: "✨".to_string(),
            label: code_part.replace('_', " "),
            bg: "#EEF2FF".to_string(),
            accent: "#4F46E5".to_string(),
        })
    })
}

pub fn resolve_sticker_display_json_impl(sticker_id: &str) -> String {
    match resolve_sticker_display(sticker_id) {
        Some(st) => serde_json::to_string(&st).unwrap_or_else(|_| "null".to_string()),
        None => "null".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_disband_join_mode_and_share_urls() {
        assert!(matches_exact_disband_name_impl("  Lớp Toán 12A1 ", "Lớp Toán 12A1"));
        assert!(!matches_exact_disband_name_impl("Lớp Toán 12a1", "Lớp Toán 12A1"));
        assert!(!matches_exact_disband_name_impl("", ""));

        assert_eq!(normalize_join_mode_impl("approval_required"), "APPROVAL");
        assert_eq!(normalize_join_mode_impl("INVITE_ONLY"), "INVITE_ONLY");
        assert_eq!(normalize_join_mode_impl("auto_join"), "OPEN");
        assert_eq!(join_mode_label_impl("APPROVAL_REQUIRED"), "Cần duyệt");
        assert_eq!(join_mode_label_impl("INVITE_ONLY"), "Chỉ theo lời mời");
        assert_eq!(join_mode_label_impl("OPEN"), "Mở tự do");

        assert_eq!(
            normalize_share_card_url_impl("lab", "vat-li-song", "/library?open=vat-li-song"),
            "/library?lab=vat-li-song"
        );
        assert_eq!(
            normalize_share_card_url_impl("lab", "vat-li-song", ""),
            "/library?lab=vat-li-song"
        );

        let dl: Value = serde_json::from_str(&parse_chat_share_deeplink_json_impl(
            "?share_kind=lab&share_id=optics-12&share_title=Quang+h%C3%ACnh&share_url=%2Flibrary%3Fopen%3Doptics-12",
        ))
        .unwrap();
        assert_eq!(dl["kind"], "lab");
        assert_eq!(dl["id"], "optics-12");
        assert_eq!(dl["title"], "Quang hình");
        assert_eq!(dl["url"], "/library?lab=optics-12");
        assert_eq!(parse_chat_share_deeplink_json_impl(""), "null");
    }

    #[test]
    fn verify_chat_reconcile_rbac_and_sticker_resolver() {
        assert_eq!(compute_slow_mode_remaining_impl(10_500.0, 10_000.0), 1);
        assert_eq!(compute_slow_mode_remaining_impl(9_000.0, 10_000.0), 0);
        assert!(format_chat_error_impl("SLOW_MODE", "", 4.2).contains("5 giây"));

        // Optimistic append -> fail -> retry -> incoming echo -> ack deduplication
        let list0 = "[]";
        let list1 = reconcile_chat_messages_json_impl(
            "append",
            list0,
            r#"{"id":"tmp-1","clientMsgId":"cid-1","content":"Xin chào","extraField":42}"#,
        );
        let arr1: Vec<Value> = serde_json::from_str(&list1).unwrap();
        assert_eq!(arr1.len(), 1);
        assert_eq!(arr1[0]["_deliveryStatus"], "sending");
        assert_eq!(arr1[0]["extraField"], 42);

        let list2 = reconcile_chat_messages_json_impl(
            "fail",
            &list1,
            r#"{"clientMsgId":"cid-1","failure":{"code":"SLOW_MODE","retryAfterSec":3}}"#,
        );
        let arr2: Vec<Value> = serde_json::from_str(&list2).unwrap();
        assert_eq!(arr2[0]["_deliveryStatus"], "failed");
        assert_eq!(arr2[0]["_errorCode"], "SLOW_MODE");

        let list3 = reconcile_chat_messages_json_impl(
            "retry",
            &list2,
            r#"{"clientMsgId":"cid-1"}"#,
        );
        let arr3: Vec<Value> = serde_json::from_str(&list3).unwrap();
        assert_eq!(arr3[0]["_deliveryStatus"], "sending");
        assert!(arr3[0].get("_errorCode").is_none());

        let list4 = reconcile_chat_messages_json_impl(
            "ack",
            &list3,
            r#"{"clientMsgId":"cid-1","ack":{"id":"srv-99","createdAtMs":1700000000}}"#,
        );
        let arr4: Vec<Value> = serde_json::from_str(&list4).unwrap();
        assert_eq!(arr4.len(), 1);
        assert_eq!(arr4[0]["id"], "srv-99");
        assert_eq!(arr4[0]["_deliveryStatus"], "sent");
        assert_eq!(arr4[0]["extraField"], 42);

        // RBAC checks
        assert!(!can_moderate_target_impl("OWNER", "MEMBER", true));
        assert!(!can_moderate_target_impl("ADMIN", "OWNER", false));
        assert!(!can_moderate_target_impl("MODERATOR", "MODERATOR", false));
        assert!(can_moderate_target_impl("MODERATOR", "MEMBER", false));
        assert!(can_moderate_target_impl("OWNER", "MODERATOR", false));

        // Sticker checks
        let s1: Value = serde_json::from_str(&resolve_sticker_display_json_impl(
            "sticker_hoc_tap_co_ban:ok_study",
        ))
        .unwrap();
        assert_eq!(s1["glyph"], "👍");
        assert_eq!(s1["label"], "Hiểu rồi!");
        assert_eq!(s1["packId"], "sticker_hoc_tap_co_ban");

        let s2: Value =
            serde_json::from_str(&resolve_sticker_display_json_impl("stk_p2_galaxy_01:2")).unwrap();
        assert_eq!(s2["packId"], "stk_p2_galaxy_01");
        assert_eq!(s2["id"], "stk_p2_galaxy_01:2");
        assert_eq!(s2["glyph"], "🚀");
        assert_eq!(s2["label"], "Cố lên nhé!");
    }
}
