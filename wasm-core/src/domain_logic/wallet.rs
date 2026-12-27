//! Local-First Economy Wallet Patch Merger, UTC+7 Date & Streak Arithmetic,
//! and Preset Loadout Sanitizer (1:1 parity with `frontend/src/contexts/EconomyContext.tsx`).

use crate::domain_logic::theme_meta::{
    is_free_theme_id, is_phase2_theme_id, resolve_canonical_theme_id_impl, THEME_CATALOG,
};
use crate::shop::catalog_core::parse_core_catalog;
use serde_json::{json, Map, Value};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

pub const MAX_LOADOUT_PRESETS: usize = 12;

pub const CORE_EQUIP_SLOTS: [(&str, &str); 10] = [
    ("titles", "title"),
    ("badges", "badge"),
    ("ui_effects", "ui_effect"),
    ("sound_packs", "sound_pack"),
    ("backgrounds", "background"),
    ("task_effects", "task_effect"),
    ("cursor_trails", "cursor_trail"),
    ("click_effects", "click_effect"),
    ("avatars", "avatar"),
    ("avatar_frames", "avatar_frame"),
];

pub const V3_SINGLE_SLOTS: [&str; 5] = [
    "banner",
    "chat_bubble",
    "pet_id",
    "bgm_pack",
    "animated_theme",
];

struct StarterCatalogCache {
    free_starter_ids: HashSet<String>,
    default_equipped: HashMap<&'static str, String>,
    free_theme_keys: Vec<String>,
}

impl StarterCatalogCache {
    fn build() -> Self {
        let core_items = parse_core_catalog();
        let mut free_starter_ids = HashSet::with_capacity(64);
        let mut default_equipped = HashMap::with_capacity(10);

        for item in &core_items {
            if item.price == 0 {
                free_starter_ids.insert(item.id.clone());
            }
            for &(cat, slot) in &CORE_EQUIP_SLOTS {
                if item.category == cat && !default_equipped.contains_key(slot) {
                    default_equipped.insert(slot, item.id.clone());
                }
            }
        }

        let free_theme_keys = THEME_CATALOG
            .iter()
            .filter(|t| t.free)
            .map(|t| format!("theme:{}", t.id))
            .collect();

        StarterCatalogCache {
            free_starter_ids,
            default_equipped,
            free_theme_keys,
        }
    }
}

thread_local! {
    static STARTER_CACHE: RefCell<Option<StarterCatalogCache>> = const { RefCell::new(None) };
}

fn with_starter_cache<R>(f: impl FnOnce(&StarterCatalogCache) -> R) -> R {
    STARTER_CACHE.with(|cell| {
        let mut opt = cell.borrow_mut();
        if opt.is_none() {
            *opt = Some(StarterCatalogCache::build());
        }
        f(opt.as_ref().expect("StarterCatalogCache initialized"))
    })
}

/// Howard Hinnant's civil-from-days algorithm converting days since 1970-01-01 to `(year, month, day)`.
fn civil_from_days(z_days: i64) -> (i64, u32, u32) {
    let z = z_days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365; // [0, 399]
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]
    let d = doy - (153 * mp + 2) / 5 + 1; // [1, 31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 }; // [1, 12]
    let year = if m <= 2 { y + 1 } else { y };
    (year, m as u32, d as u32)
}

/// Howard Hinnant's days-from-civil algorithm converting `(year, month, day)` to days since 1970-01-01.
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let y = year - if month <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400; // [0, 399]
    let doy = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// Formats a UTC millisecond timestamp as Vietnam Standard Time (UTC+7) `YYYY-MM-DD`.
pub fn utc7_date_string_impl(ts_ms: f64) -> String {
    let safe_ms = if ts_ms.is_finite() {
        ts_ms.floor() as i64
    } else {
        0
    };
    let shifted_ms = safe_ms.saturating_add(7 * 3600 * 1000);
    let days = shifted_ms.div_euclid(86_400_000);
    let (y, m, d) = civil_from_days(days);
    format!("{:04}-{:02}-{:02}", y, m, d)
}

fn parse_ymd_days(ymd: &str) -> Option<i64> {
    let parts: Vec<&str> = ymd.trim().split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let y = parts[0].parse::<i64>().ok()?;
    let m = parts[1].parse::<i64>().ok()?;
    let d = parts[2].parse::<i64>().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some(days_from_civil(y, m, d))
}

fn diff_days_ymd(a_ymd: &str, b_ymd: &str) -> i64 {
    match (parse_ymd_days(a_ymd), parse_ymd_days(b_ymd)) {
        (Some(a), Some(b)) => a - b,
        _ => 999,
    }
}

pub fn compute_next_streak_impl(last_ymd: &str, current_streak: i32, today_ymd: &str) -> Value {
    let trimmed_last = last_ymd.trim();
    if trimmed_last.is_empty() {
        return json!({
            "nextStreak": 1,
            "alreadyCheckedIn": false
        });
    }
    let diff = diff_days_ymd(today_ymd, trimmed_last);
    if diff == 0 {
        return json!({
            "nextStreak": current_streak.max(1),
            "alreadyCheckedIn": true
        });
    }
    if diff == 1 {
        return json!({
            "nextStreak": (current_streak + 1).max(1),
            "alreadyCheckedIn": false
        });
    }
    if diff < 0 {
        return json!({
            "nextStreak": current_streak.max(1),
            "alreadyCheckedIn": true
        });
    }
    json!({
        "nextStreak": 1,
        "alreadyCheckedIn": false
    })
}

pub fn compute_next_streak_json_impl(
    last_ymd: &str,
    current_streak: i32,
    today_ymd: &str,
) -> String {
    compute_next_streak_impl(last_ymd, current_streak, today_ymd).to_string()
}

fn finite_nonneg_i64(val: Option<&Value>, fallback: i64) -> i64 {
    match val.and_then(Value::as_f64) {
        Some(n) if n.is_finite() => (n.round() as i64).max(0),
        _ => fallback.max(0),
    }
}

fn collect_unique_strings(iter: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for s in iter {
        let trimmed = s.trim();
        if !trimmed.is_empty() && seen.insert(trimmed.to_string()) {
            out.push(trimmed.to_string());
        }
    }
    out
}

fn extract_str_vec(val: Option<&Value>) -> Vec<String> {
    val.and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

fn build_default_equipped_map(cache: &StarterCatalogCache) -> Map<String, Value> {
    let mut eq = Map::new();
    for &(_cat, slot) in &CORE_EQUIP_SLOTS {
        let def_val = cache
            .default_equipped
            .get(slot)
            .cloned()
            .map(Value::String)
            .unwrap_or(Value::Null);
        eq.insert(slot.to_string(), def_val);
    }
    eq.insert("theme".to_string(), Value::String("light".to_string()));
    eq.insert("custom_avatar_url".to_string(), Value::Null);
    eq.insert("banner".to_string(), Value::Null);
    eq.insert("chat_bubble".to_string(), Value::Null);
    eq.insert("stickers".to_string(), Value::Array(Vec::new()));
    eq.insert("pet_id".to_string(), Value::Null);
    eq.insert("bgm_pack".to_string(), Value::Null);
    eq.insert("animated_theme".to_string(), Value::Null);
    eq
}

fn normalize_exam_equipped(
    prev_exam: Option<&Map<String, Value>>,
    inc_exam: Option<&Map<String, Value>>,
) -> Option<Value> {
    if prev_exam.is_none() && inc_exam.is_none() {
        return None;
    }
    let mut out = prev_exam.cloned().unwrap_or_default();
    if let Some(inc) = inc_exam {
        for (k, v) in inc {
            out.insert(k.clone(), v.clone());
        }
    }

    let pick_str = |m: Option<&Map<String, Value>>, key: &str| -> Option<String> {
        m.and_then(|o| o.get(key))
            .and_then(Value::as_str)
            .map(|s| s.to_string())
    };

    // If incoming explicitly sets timer_skin or timer_style to null and neither is a non-null string
    let explicit_null = inc_exam
        .map(|inc| {
            (inc.get("timer_skin").map(Value::is_null).unwrap_or(false)
                && inc.get("timer_style").and_then(Value::as_str).is_none())
                || (inc.get("timer_style").map(Value::is_null).unwrap_or(false)
                    && inc.get("timer_skin").and_then(Value::as_str).is_none())
        })
        .unwrap_or(false);

    let timer_val = if explicit_null {
        Value::Null
    } else {
        pick_str(inc_exam, "timer_skin")
            .or_else(|| pick_str(inc_exam, "timer_style"))
            .or_else(|| pick_str(prev_exam, "timer_skin"))
            .or_else(|| pick_str(prev_exam, "timer_style"))
            .map(Value::String)
            .unwrap_or(Value::Null)
    };

    for key in [
        "exam_theme",
        "answer_effect",
        "transition_effect",
        "celebration_effect",
    ] {
        if !out.contains_key(key) {
            out.insert(key.to_string(), Value::Null);
        }
    }
    out.insert("timer_skin".to_string(), timer_val.clone());
    out.insert("timer_style".to_string(), timer_val);
    Some(Value::Object(out))
}

fn normalize_full_wallet(
    raw_map: &Map<String, Value>,
    prev_map: Option<&Map<String, Value>>,
    cache: &StarterCatalogCache,
) -> Value {
    let mut out = Map::new();
    if let Some(prev) = prev_map {
        for (k, v) in prev {
            out.insert(k.clone(), v.clone());
        }
    }
    for (k, v) in raw_map {
        if k != "patch_only" && k != "items_granted" {
            out.insert(k.clone(), v.clone());
        }
    }

    let base_eq = build_default_equipped_map(cache);
    let prev_eq = prev_map
        .and_then(|p| p.get("equipped"))
        .and_then(Value::as_object);
    let raw_eq = raw_map.get("equipped").and_then(Value::as_object);

    let mut eq = base_eq.clone();
    if let Some(peq) = prev_eq {
        for (k, v) in peq {
            eq.insert(k.clone(), v.clone());
        }
    }
    if let Some(req) = raw_eq {
        for &(_cat, slot) in &CORE_EQUIP_SLOTS {
            if let Some(v) = req.get(slot) {
                eq.insert(slot.to_string(), v.clone());
            }
        }
        if let Some(v) = req.get("theme") {
            eq.insert("theme".to_string(), v.clone());
        }
        // Preserve existing custom_avatar_url when omitted (or null while top-level or prev had a value and incoming didn't explicitly clear)
        match req.get("custom_avatar_url") {
            Some(Value::String(s)) => {
                eq.insert("custom_avatar_url".to_string(), Value::String(s.clone()));
            }
            Some(Value::Null) => {
                if let Some(Value::String(top_s)) = raw_map.get("custom_avatar_url") {
                    eq.insert(
                        "custom_avatar_url".to_string(),
                        Value::String(top_s.clone()),
                    );
                } else {
                    eq.insert("custom_avatar_url".to_string(), Value::Null);
                }
            }
            _ => {
                if let Some(Value::String(top_s)) = raw_map.get("custom_avatar_url") {
                    eq.insert(
                        "custom_avatar_url".to_string(),
                        Value::String(top_s.clone()),
                    );
                } else if let Some(prev_url) = prev_eq.and_then(|p| p.get("custom_avatar_url")) {
                    eq.insert("custom_avatar_url".to_string(), prev_url.clone());
                }
            }
        }

        for slot in V3_SINGLE_SLOTS {
            if let Some(v) = req.get(slot) {
                eq.insert(slot.to_string(), v.clone());
            }
        }
        if let Some(stickers_val) = req.get("stickers") {
            let stickers = extract_str_vec(Some(stickers_val))
                .into_iter()
                .map(Value::String)
                .collect();
            eq.insert("stickers".to_string(), Value::Array(stickers));
        }
    }

    let mut owned_vec = cache.free_theme_keys.clone();
    owned_vec.extend(extract_str_vec(prev_map.and_then(|p| p.get("owned_items"))));
    owned_vec.extend(extract_str_vec(raw_map.get("owned_items")));
    owned_vec.extend(extract_str_vec(raw_map.get("items_granted")));
    let owned_items: Vec<Value> = collect_unique_strings(owned_vec)
        .into_iter()
        .map(Value::String)
        .collect();

    let presets: Vec<Value> = match raw_map.get("presets").and_then(Value::as_array) {
        Some(arr) => arr.iter().take(MAX_LOADOUT_PRESETS).cloned().collect(),
        None => prev_map
            .and_then(|p| p.get("presets"))
            .and_then(Value::as_array)
            .map(|arr| arr.iter().take(MAX_LOADOUT_PRESETS).cloned().collect())
            .unwrap_or_default(),
    };

    let read_chapters: Vec<Value> = collect_unique_strings(
        extract_str_vec(prev_map.and_then(|p| p.get("read_handbook_chapters")))
            .into_iter()
            .chain(extract_str_vec(raw_map.get("read_handbook_chapters"))),
    )
    .into_iter()
    .map(Value::String)
    .collect();

    let claimed_milestones: Vec<Value> = collect_unique_strings(
        extract_str_vec(prev_map.and_then(|p| p.get("claimed_milestones")))
            .into_iter()
            .chain(extract_str_vec(raw_map.get("claimed_milestones"))),
    )
    .into_iter()
    .map(Value::String)
    .collect();

    let daily_caps_date = raw_map
        .get("daily_caps_date")
        .and_then(Value::as_str)
        .or_else(|| {
            prev_map
                .and_then(|p| p.get("daily_caps_date"))
                .and_then(Value::as_str)
        })
        .unwrap_or("")
        .to_string();

    let daily_caps_used = raw_map
        .get("daily_caps_used")
        .and_then(Value::as_object)
        .cloned()
        .or_else(|| {
            prev_map
                .and_then(|p| p.get("daily_caps_used"))
                .and_then(Value::as_object)
                .cloned()
        })
        .unwrap_or_default();

    let daily_target_counts = raw_map
        .get("daily_target_counts")
        .and_then(Value::as_object)
        .cloned()
        .or_else(|| {
            prev_map
                .and_then(|p| p.get("daily_target_counts"))
                .and_then(Value::as_object)
                .cloned()
        })
        .unwrap_or_default();

    let cosmetic_tiers = raw_map
        .get("cosmetic_tiers")
        .and_then(Value::as_object)
        .cloned()
        .or_else(|| {
            prev_map
                .and_then(|p| p.get("cosmetic_tiers"))
                .and_then(Value::as_object)
                .cloned()
        })
        .unwrap_or_default();

    out.insert(
        "balance".to_string(),
        json!(finite_nonneg_i64(raw_map.get("balance"), 0)),
    );
    out.insert(
        "total_earned".to_string(),
        json!(finite_nonneg_i64(raw_map.get("total_earned"), 0)),
    );
    out.insert(
        "mld_balance".to_string(),
        json!(finite_nonneg_i64(
            raw_map
                .get("mld_balance")
                .or_else(|| raw_map.get("mlg_balance"))
                .or_else(|| raw_map.get("mld"))
                .or_else(|| raw_map.get("mlg")),
            0
        )),
    );
    out.insert(
        "mld_total_earned".to_string(),
        json!(finite_nonneg_i64(
            raw_map
                .get("mld_total_earned")
                .or_else(|| raw_map.get("mlg_total_earned")),
            0
        )),
    );
    out.insert(
        "exp".to_string(),
        json!(finite_nonneg_i64(raw_map.get("exp"), 0)),
    );
    out.insert(
        "daily_streak".to_string(),
        json!(finite_nonneg_i64(
            raw_map.get("daily_streak"),
            finite_nonneg_i64(prev_map.and_then(|p| p.get("daily_streak")), 0)
        )),
    );
    let last_checkin = raw_map
        .get("last_checkin_date")
        .cloned()
        .or_else(|| prev_map.and_then(|p| p.get("last_checkin_date")).cloned())
        .unwrap_or(Value::Null);
    out.insert("last_checkin_date".to_string(), last_checkin);
    out.insert("owned_items".to_string(), Value::Array(owned_items));
    out.insert("equipped".to_string(), Value::Object(eq));

    if let Some(exam_eq) = normalize_exam_equipped(
        prev_map
            .and_then(|p| p.get("exam_equipped"))
            .and_then(Value::as_object),
        raw_map.get("exam_equipped").and_then(Value::as_object),
    ) {
        out.insert("exam_equipped".to_string(), exam_eq);
    }

    out.insert("presets".to_string(), Value::Array(presets));
    let onboarding = raw_map
        .get("onboarding_completed_v1")
        .and_then(Value::as_bool)
        .or_else(|| {
            prev_map
                .and_then(|p| p.get("onboarding_completed_v1"))
                .and_then(Value::as_bool)
        })
        .unwrap_or(false);
    out.insert("onboarding_completed_v1".to_string(), json!(onboarding));
    out.insert(
        "read_handbook_chapters".to_string(),
        Value::Array(read_chapters),
    );
    out.insert(
        "claimed_milestones".to_string(),
        Value::Array(claimed_milestones),
    );
    if !daily_caps_date.is_empty() {
        out.insert("daily_caps_date".to_string(), json!(daily_caps_date));
    }
    out.insert("daily_caps_used".to_string(), Value::Object(daily_caps_used));
    out.insert(
        "daily_mlc_earned".to_string(),
        json!(finite_nonneg_i64(raw_map.get("daily_mlc_earned"), 0)),
    );
    out.insert(
        "daily_target_counts".to_string(),
        Value::Object(daily_target_counts),
    );
    out.insert("cosmetic_tiers".to_string(), Value::Object(cosmetic_tiers));
    out.insert(
        "arena_tickets".to_string(),
        json!(finite_nonneg_i64(raw_map.get("arena_tickets"), 0)),
    );
    out.insert(
        "streak_freezes".to_string(),
        json!(finite_nonneg_i64(raw_map.get("streak_freezes"), 0)),
    );
    out.insert(
        "ai_pro_credits".to_string(),
        json!(finite_nonneg_i64(raw_map.get("ai_pro_credits"), 0)),
    );
    out.insert(
        "schema_version".to_string(),
        json!(finite_nonneg_i64(raw_map.get("schema_version"), 3).max(1)),
    );
    out.insert(
        "version".to_string(),
        json!(finite_nonneg_i64(raw_map.get("version"), 1).max(1)),
    );
    out.insert(
        "updated_at_ms".to_string(),
        json!(finite_nonneg_i64(
            raw_map.get("updated_at_ms"),
            finite_nonneg_i64(prev_map.and_then(|p| p.get("updated_at_ms")), 0)
        )),
    );

    Value::Object(out)
}

/// Safely merges a partial WebSocket/API wallet patch or full wallet payload onto `prev_json`
/// without EVER wiping `equipped`, `custom_avatar_url`, `presets`, `daily_streak`, or `owned_items`.
pub fn merge_wallet_patch_json_impl(prev_json: &str, incoming_json: &str) -> String {
    let prev_val: Value = serde_json::from_str(prev_json).unwrap_or_else(|_| json!({}));
    let inc_val: Value = serde_json::from_str(incoming_json).unwrap_or_else(|_| json!({}));

    let prev_map = prev_val.as_object().cloned().unwrap_or_default();
    let inc_map = match inc_val.as_object() {
        Some(m) => m,
        None => {
            return serde_json::to_string(&prev_val).unwrap_or_else(|_| "{}".to_string());
        }
    };

    with_starter_cache(|cache| {
        let patch_only = inc_map
            .get("patch_only")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let has_owned_array = inc_map
            .get("owned_items")
            .map(Value::is_array)
            .unwrap_or(false);
        let has_equipped_obj = inc_map
            .get("equipped")
            .map(Value::is_object)
            .unwrap_or(false);

        let is_partial_patch = patch_only || !has_owned_array || !has_equipped_obj;

        if !is_partial_patch {
            let full = normalize_full_wallet(inc_map, Some(&prev_map), cache);
            return serde_json::to_string(&full).unwrap_or_else(|_| "{}".to_string());
        }

        // Partial patch path: strictly preserve prev.equipped, prev.presets, prev.daily_streak, prev.owned_items
        let mut out = prev_map.clone();
        if !out.contains_key("equipped") {
            out.insert(
                "equipped".to_string(),
                Value::Object(build_default_equipped_map(cache)),
            );
        }
        if !out.contains_key("presets") {
            out.insert("presets".to_string(), Value::Array(Vec::new()));
        }

        let prev_balance = finite_nonneg_i64(prev_map.get("balance"), 0);
        let prev_mld_balance = finite_nonneg_i64(
            prev_map
                .get("mld_balance")
                .or_else(|| prev_map.get("mlg_balance"))
                .or_else(|| prev_map.get("mld"))
                .or_else(|| prev_map.get("mlg")),
            0,
        );
        let prev_total_earned = finite_nonneg_i64(prev_map.get("total_earned"), 0);
        let prev_mld_total = finite_nonneg_i64(
            prev_map
                .get("mld_total_earned")
                .or_else(|| prev_map.get("mlg_total_earned")),
            0,
        );
        let prev_exp = finite_nonneg_i64(prev_map.get("exp"), 0);
        let prev_streak = finite_nonneg_i64(prev_map.get("daily_streak"), 0);
        let prev_freezes = finite_nonneg_i64(prev_map.get("streak_freezes"), 0);
        let prev_ai_credits = finite_nonneg_i64(prev_map.get("ai_pro_credits"), 0);
        let prev_tickets = finite_nonneg_i64(prev_map.get("arena_tickets"), 0);
        let prev_daily_mlc = finite_nonneg_i64(prev_map.get("daily_mlc_earned"), 0);
        let prev_version = finite_nonneg_i64(prev_map.get("version"), 1).max(1);
        let prev_updated = finite_nonneg_i64(prev_map.get("updated_at_ms"), 0);

        out.remove("mlg_balance");
        out.remove("mlg_total_earned");
        out.insert(
            "balance".to_string(),
            json!(finite_nonneg_i64(inc_map.get("balance"), prev_balance)),
        );
        out.insert(
            "mld_balance".to_string(),
            json!(finite_nonneg_i64(
                inc_map
                    .get("mld_balance")
                    .or_else(|| inc_map.get("mlg_balance"))
                    .or_else(|| inc_map.get("mld"))
                    .or_else(|| inc_map.get("mlg")),
                prev_mld_balance
            )),
        );
        out.insert(
            "total_earned".to_string(),
            json!(prev_total_earned.max(finite_nonneg_i64(
                inc_map.get("total_earned"),
                prev_total_earned
            ))),
        );
        out.insert(
            "mld_total_earned".to_string(),
            json!(prev_mld_total.max(finite_nonneg_i64(
                inc_map
                    .get("mld_total_earned")
                    .or_else(|| inc_map.get("mlg_total_earned")),
                prev_mld_total
            ))),
        );
        out.insert(
            "exp".to_string(),
            json!(finite_nonneg_i64(inc_map.get("exp"), prev_exp)),
        );
        out.insert(
            "daily_streak".to_string(),
            json!(finite_nonneg_i64(inc_map.get("daily_streak"), prev_streak)),
        );
        out.insert(
            "streak_freezes".to_string(),
            json!(finite_nonneg_i64(
                inc_map.get("streak_freezes"),
                prev_freezes
            )),
        );
        out.insert(
            "ai_pro_credits".to_string(),
            json!(finite_nonneg_i64(
                inc_map.get("ai_pro_credits"),
                prev_ai_credits
            )),
        );
        out.insert(
            "arena_tickets".to_string(),
            json!(finite_nonneg_i64(inc_map.get("arena_tickets"), prev_tickets)),
        );
        out.insert(
            "daily_mlc_earned".to_string(),
            json!(finite_nonneg_i64(
                inc_map.get("daily_mlc_earned"),
                prev_daily_mlc
            )),
        );

        let mut merged_owned = extract_str_vec(prev_map.get("owned_items"));
        merged_owned.extend(extract_str_vec(inc_map.get("items_granted")));
        merged_owned.extend(extract_str_vec(inc_map.get("owned_items")));
        out.insert(
            "owned_items".to_string(),
            Value::Array(
                collect_unique_strings(merged_owned)
                    .into_iter()
                    .map(Value::String)
                    .collect(),
            ),
        );

        if let Some(inc_tiers) = inc_map.get("cosmetic_tiers").and_then(Value::as_object) {
            let mut tiers = prev_map
                .get("cosmetic_tiers")
                .and_then(Value::as_object)
                .cloned()
                .unwrap_or_default();
            for (k, v) in inc_tiers {
                tiers.insert(k.clone(), v.clone());
            }
            out.insert("cosmetic_tiers".to_string(), Value::Object(tiers));
        }

        if inc_map.get("claimed_milestones").map(Value::is_array).unwrap_or(false) {
            let mut ms = extract_str_vec(prev_map.get("claimed_milestones"));
            ms.extend(extract_str_vec(inc_map.get("claimed_milestones")));
            out.insert(
                "claimed_milestones".to_string(),
                Value::Array(
                    collect_unique_strings(ms)
                        .into_iter()
                        .map(Value::String)
                        .collect(),
                ),
            );
        }

        if let Some(inc_caps) = inc_map.get("daily_caps_used").and_then(Value::as_object) {
            let mut caps = prev_map
                .get("daily_caps_used")
                .and_then(Value::as_object)
                .cloned()
                .unwrap_or_default();
            for (k, v) in inc_caps {
                caps.insert(k.clone(), v.clone());
            }
            out.insert("daily_caps_used".to_string(), Value::Object(caps));
        }

        if inc_map
            .get("read_handbook_chapters")
            .map(Value::is_array)
            .unwrap_or(false)
        {
            let mut ch = extract_str_vec(prev_map.get("read_handbook_chapters"));
            ch.extend(extract_str_vec(inc_map.get("read_handbook_chapters")));
            out.insert(
                "read_handbook_chapters".to_string(),
                Value::Array(
                    collect_unique_strings(ch)
                        .into_iter()
                        .map(Value::String)
                        .collect(),
                ),
            );
        }

        if inc_map.get("exam_equipped").map(Value::is_object).unwrap_or(false) {
            if let Some(exam_eq) = normalize_exam_equipped(
                prev_map.get("exam_equipped").and_then(Value::as_object),
                inc_map.get("exam_equipped").and_then(Value::as_object),
            ) {
                out.insert("exam_equipped".to_string(), exam_eq);
            }
        }

        out.insert(
            "version".to_string(),
            json!(prev_version.max(finite_nonneg_i64(inc_map.get("version"), prev_version))),
        );
        out.insert(
            "updated_at_ms".to_string(),
            json!(prev_updated.max(finite_nonneg_i64(
                inc_map.get("updated_at_ms"),
                prev_updated
            ))),
        );

        serde_json::to_string(&Value::Object(out)).unwrap_or_else(|_| "{}".to_string())
    })
}

fn is_item_owned(item_id: &str, owned_set: &HashSet<String>, cache: &StarterCatalogCache) -> bool {
    if item_id.is_empty() {
        return false;
    }
    if cache.free_starter_ids.contains(item_id) {
        return true;
    }
    if let Some(bare) = item_id.strip_prefix("theme:") {
        if is_free_theme_id(bare) {
            return true;
        }
        return owned_set.contains(item_id) || owned_set.contains(bare);
    }
    if is_free_theme_id(item_id) {
        return true;
    }
    owned_set.contains(item_id)
}

fn is_theme_owned(theme_id: &str, owned_set: &HashSet<String>) -> bool {
    if theme_id.is_empty() {
        return false;
    }
    let bare = theme_id.strip_prefix("theme:").unwrap_or(theme_id);
    if is_phase2_theme_id(theme_id) {
        return owned_set.contains(&format!("theme:{}", bare)) || owned_set.contains(bare);
    }
    let canonical = resolve_canonical_theme_id_impl(theme_id, "tet", false);
    if is_free_theme_id(&canonical) {
        return true;
    }
    owned_set.contains(&format!("theme:{}", canonical)) || owned_set.contains(&canonical)
}

/// Sanitizes a saved preset loadout against `owned_ids_json` and free starter/theme rules,
/// matching `EconomyContext.tsx::buildSanitizedPresetLoadout` 100%.
pub fn sanitize_preset_loadout_json_impl(
    current_json: &str,
    preset_json: &str,
    owned_ids_json: &str,
) -> String {
    let current_val: Value = serde_json::from_str(current_json).unwrap_or_else(|_| json!({}));
    let preset_val: Value = serde_json::from_str(preset_json).unwrap_or_else(|_| json!({}));
    let owned_val: Value = serde_json::from_str(owned_ids_json).unwrap_or_else(|_| json!([]));

    let mut sanitized = current_val.as_object().cloned().unwrap_or_default();
    let preset_map = match preset_val.as_object() {
        Some(m) => m,
        None => {
            return serde_json::to_string(&Value::Object(sanitized))
                .unwrap_or_else(|_| "{}".to_string());
        }
    };

    let owned_set: HashSet<String> = owned_val
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();

    with_starter_cache(|cache| {
        // 1. 10 core shop equip slots
        for &(_cat, slot) in &CORE_EQUIP_SLOTS {
            match preset_map.get(slot) {
                None | Some(Value::Null) => {
                    sanitized.insert(slot.to_string(), Value::Null);
                }
                Some(Value::String(val)) => {
                    if is_item_owned(val, &owned_set, cache) {
                        sanitized.insert(slot.to_string(), Value::String(val.clone()));
                    }
                }
                _ => {}
            }
        }

        // 2. Theme slot (canonical + Phase 2 `theme:theme_p2_*`)
        if let Some(Value::String(raw_theme)) = preset_map.get("theme") {
            if !raw_theme.is_empty() && is_theme_owned(raw_theme, &owned_set) {
                if is_phase2_theme_id(raw_theme) {
                    let normalized = if raw_theme.starts_with("theme:") {
                        raw_theme.clone()
                    } else {
                        format!("theme:{}", raw_theme)
                    };
                    sanitized.insert("theme".to_string(), Value::String(normalized));
                } else {
                    let canonical = resolve_canonical_theme_id_impl(raw_theme, "tet", false);
                    sanitized.insert("theme".to_string(), Value::String(canonical));
                }
            }
        }

        // 3. custom_avatar_url when explicitly present in preset
        if let Some(custom_url) = preset_map.get("custom_avatar_url") {
            sanitized.insert("custom_avatar_url".to_string(), custom_url.clone());
        }

        // 4. v3/v4 single slots
        for slot in V3_SINGLE_SLOTS {
            match preset_map.get(slot) {
                None | Some(Value::Null) => {
                    sanitized.insert(slot.to_string(), Value::Null);
                }
                Some(Value::String(val)) => {
                    if is_item_owned(val, &owned_set, cache) {
                        sanitized.insert(slot.to_string(), Value::String(val.clone()));
                    }
                }
                _ => {}
            }
        }

        // 5. stickers array (deduplicated, owned only)
        if let Some(Value::Array(arr)) = preset_map.get("stickers") {
            let mut seen = HashSet::new();
            let mut clean_stickers = Vec::new();
            for v in arr {
                if let Some(id) = v.as_str() {
                    if !id.is_empty()
                        && is_item_owned(id, &owned_set, cache)
                        && seen.insert(id.to_string())
                    {
                        clean_stickers.push(Value::String(id.to_string()));
                    }
                }
            }
            sanitized.insert("stickers".to_string(), Value::Array(clean_stickers));
        }

        serde_json::to_string(&Value::Object(sanitized)).unwrap_or_else(|_| "{}".to_string())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_utc7_date_and_streak_math() {
        // 2026-12-26T17:00:00Z == 2026-12-27T00:00:00+07:00
        let ts_ms = 1_798_304_400_000.0;
        assert_eq!(utc7_date_string_impl(ts_ms), "2026-12-27");
        // 7 hours earlier -> 2026-12-26
        assert_eq!(
            utc7_date_string_impl(ts_ms - 7.0 * 3600.0 * 1000.0),
            "2026-12-26"
        );

        let first: Value =
            serde_json::from_str(&compute_next_streak_json_impl("", 0, "2026-12-26")).unwrap();
        assert_eq!(first, json!({ "nextStreak": 1, "alreadyCheckedIn": false }));

        let same_day: Value =
            serde_json::from_str(&compute_next_streak_json_impl("2026-12-26", 5, "2026-12-26"))
                .unwrap();
        assert_eq!(
            same_day,
            json!({ "nextStreak": 5, "alreadyCheckedIn": true })
        );

        let consecutive: Value =
            serde_json::from_str(&compute_next_streak_json_impl("2026-12-25", 5, "2026-12-26"))
                .unwrap();
        assert_eq!(
            consecutive,
            json!({ "nextStreak": 6, "alreadyCheckedIn": false })
        );

        let broken: Value =
            serde_json::from_str(&compute_next_streak_json_impl("2026-12-20", 9, "2026-12-26"))
                .unwrap();
        assert_eq!(
            broken,
            json!({ "nextStreak": 1, "alreadyCheckedIn": false })
        );
    }

    #[test]
    fn verify_merge_wallet_patch_never_wipes_equipped_or_presets() {
        let prev = json!({
            "balance": 500,
            "total_earned": 1200,
            "mlg_balance": 10,
            "exp": 2400,
            "daily_streak": 12,
            "owned_items": ["ava_p2_ngan_ha_01", "theme:cyberpunk"],
            "equipped": {
                "avatar": "ava_p2_ngan_ha_01",
                "theme": "cyberpunk",
                "custom_avatar_url": "/api/media/u123.webp",
                "pet_id": "pet_rong_ngoc_bich",
                "stickers": ["sticker_hoc_tap_co_ban"]
            },
            "presets": [{ "id": "p1", "name": "Bộ Đêm", "equipped": { "theme": "cyberpunk" } }],
            "claimed_milestones": ["streak_3"],
            "version": 4,
            "updated_at_ms": 1000
        });

        // 1. WebSocket partial reward push (`patch_only: true`)
        let patch = json!({
            "patch_only": true,
            "balance": 580,
            "total_earned": 1280,
            "exp": 2500,
            "items_granted": ["badge_de_vuong_tri_thuc"],
            "claimed_milestones": ["streak_7"],
            "exam_equipped": { "timer_skin": "timer_skin_neon_ring" },
            "version": 5
        });

        let merged_str = merge_wallet_patch_json_impl(&prev.to_string(), &patch.to_string());
        let merged: Value = serde_json::from_str(&merged_str).unwrap();

        assert_eq!(merged["balance"], 580);
        assert_eq!(merged["mld_balance"], 10);
        assert!(merged.get("mlg_balance").is_none());
        assert_eq!(merged["total_earned"], 1280);
        assert_eq!(merged["exp"], 2500);
        assert_eq!(merged["daily_streak"], 12);
        assert_eq!(merged["equipped"]["avatar"], "ava_p2_ngan_ha_01");
        assert_eq!(
            merged["equipped"]["custom_avatar_url"],
            "/api/media/u123.webp"
        );
        assert_eq!(merged["equipped"]["pet_id"], "pet_rong_ngoc_bich");
        assert_eq!(merged["presets"].as_array().unwrap().len(), 1);
        assert!(merged["owned_items"]
            .as_array()
            .unwrap()
            .contains(&json!("badge_de_vuong_tri_thuc")));
        assert!(merged["claimed_milestones"]
            .as_array()
            .unwrap()
            .contains(&json!("streak_7")));
        assert_eq!(
            merged["exam_equipped"]["timer_style"],
            "timer_skin_neon_ring"
        );

        // 2. Full payload omitting custom_avatar_url and presets still preserves them
        let full_inc = json!({
            "balance": 600,
            "total_earned": 1300,
            "exp": 2600,
            "owned_items": ["ava_p2_ngan_ha_01", "theme:cyberpunk"],
            "equipped": {
                "avatar": "ava_p2_ngan_ha_01",
                "theme": "cyberpunk"
            }
        });
        let full_merged: Value = serde_json::from_str(&merge_wallet_patch_json_impl(
            &merged_str,
            &full_inc.to_string(),
        ))
        .unwrap();
        assert_eq!(full_merged["balance"], 600);
        assert_eq!(
            full_merged["equipped"]["custom_avatar_url"],
            "/api/media/u123.webp"
        );
        assert_eq!(full_merged["presets"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn verify_sanitize_preset_loadout_matches_phase2_shop_profile_test() {
        let owned = json!([
            "ava_p2_ngan_ha_01",
            "frame_p2_mat_meo_19",
            "theme:theme_p2_bot_bien_17",
            "ban_p2_ngan_ha_01",
            "bub_p2_ngan_ha_01",
            "pet_p2_vuc_tham_07",
            "bgm_p2_ngan_ha_01",
            "anim_p2_ngan_ha_01",
            "stk_p2_ngan_ha_01"
        ]);
        let current = json!({
            "avatar": "avatar_hoc_gia_lam",
            "theme": "light",
            "banner": null,
            "chat_bubble": null,
            "pet_id": null,
            "bgm_pack": null,
            "animated_theme": null,
            "stickers": []
        });
        let preset = json!({
            "avatar": "ava_p2_ngan_ha_01",
            "avatar_frame": "frame_p2_mat_meo_19",
            "theme": "theme:theme_p2_bot_bien_17",
            "banner": "ban_p2_ngan_ha_01",
            "chat_bubble": "bub_p2_ngan_ha_01",
            "pet_id": "pet_p2_vuc_tham_07",
            "bgm_pack": "bgm_p2_ngan_ha_01",
            "animated_theme": "anim_p2_ngan_ha_01",
            "stickers": ["stk_p2_ngan_ha_01", "unowned_sticker_99"],
            "badge": "unowned_badge_99"
        });

        let result: Value = serde_json::from_str(&sanitize_preset_loadout_json_impl(
            &current.to_string(),
            &preset.to_string(),
            &owned.to_string(),
        ))
        .unwrap();

        assert_eq!(result["avatar"], "ava_p2_ngan_ha_01");
        assert_eq!(result["avatar_frame"], "frame_p2_mat_meo_19");
        assert_eq!(result["theme"], "theme:theme_p2_bot_bien_17");
        assert_eq!(result["banner"], "ban_p2_ngan_ha_01");
        assert_eq!(result["chat_bubble"], "bub_p2_ngan_ha_01");
        assert_eq!(result["pet_id"], "pet_p2_vuc_tham_07");
        assert_eq!(result["bgm_pack"], "bgm_p2_ngan_ha_01");
        assert_eq!(result["animated_theme"], "anim_p2_ngan_ha_01");
        assert_eq!(result["stickers"], json!(["stk_p2_ngan_ha_01"]));
        // Unowned badge was absent in current, so key must remain omitted (undefined in JS)!
        assert!(result.get("badge").is_none());

        // Free starter item & free theme should be allowed without explicit owned_ids entry
        let free_preset = json!({
            "title": "title_hoc_gia_tre",
            "theme": "ocean"
        });
        let free_res: Value = serde_json::from_str(&sanitize_preset_loadout_json_impl(
            &current.to_string(),
            &free_preset.to_string(),
            "[]",
        ))
        .unwrap();
        assert_eq!(free_res["title"], "title_hoc_gia_tre");
        assert_eq!(free_res["theme"], "ocean");
    }
}
