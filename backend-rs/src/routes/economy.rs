use crate::db_collections::ConsolidatedDbExt;
use crate::auth::{AuthUser, OptionalAuthUser};
use crate::bounty;
use crate::catalog_registry::{self, CatalogFilterOptions};
use crate::catalog_v6_data::{self, ThemeComboPack, COMBO_PACKS};
use crate::economy_tx::{
    build_wallet_ws_patch, capture_profile_snapshot, refresh_wallet_hot,
    run_mlc_transaction_with_wallet_cached, sync_wallet_caches_after_mutation, MlcTxSpec,
};
use crate::error::{AppError, AppResult};
use crate::http_cache::{json_response_with_etag, CachePolicy};
use crate::models::now_iso;
use crate::models_v3::{
    CanonicalExamLoadout, CoinLedgerEntry, EquippedLoadout, ExamEquippedLoadout, ExamShopItemDoc,
    LoadoutPreset, RewardLedgerDoc, ShopItemOverrideDoc, ShopLimitedStockDoc, SyncOutboxMutation,
    UserWalletDoc,
};
use crate::pagination::compute_total_pages;
use crate::routes::profile_radar::{apply_bonus_pct_i64, compute_pet_buffs_for_wallet};
use crate::state::AppState;
use axum::body::Bytes;
use axum::extract::{Path, Query, State};
use axum::http::HeaderMap;
use axum::response::Response;
use axum::Json;
use dashmap::DashMap;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, to_bson};
use mongodb::options::ReturnDocument;
use mongodb::Database;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;
use uuid::Uuid;

// =========================================================================
// CONSTANTS & ANTI-ABUSE GUARDRAILS
// =========================================================================

pub const EARN_COOLDOWN_MS: i64 = 2_000;
pub const MAX_IDEMPOTENCY_KEY_LEN: usize = 128;
pub const MAX_ITEM_ID_LEN: usize = 128;
pub const MAX_PURCHASE_PRICE: i64 = 10_000;
pub const MAX_PRESETS: usize = 12;
pub const MAX_NEW_PRESETS: usize = 5;
pub const MAX_STICKERS: usize = 16;
pub const MAX_HANDBOOK_CHAPTERS: usize = 64;
pub const MAX_CUSTOM_AVATAR_BYTES: usize = 256 * 1024; // 256 KB
pub const MAX_METADATA_BYTES: usize = 4_096;
pub const MAX_OUTBOX_BATCH: usize = 50;
pub const DAILY_CHECKIN_BASE_MLC: f64 = 20.0;
/// Daily repeatable MLC faucet ceiling (anti-inflation guardrail).
pub const DAILY_REPEATABLE_MLC_CAP: i64 = 600;
/// Canonical value anchor displayed transparently in Economy Info Modal.
pub const MLC_VALUE_BENCHMARK_VI: &str =
    "100 MLC ≈ 1 bài luyện tập/đề thi đạt chuẩn hoặc 1 phiên học tập trung 25 phút";

/// Diminishing returns multiplier when repeating the exact same exam or simulation within the same UTC+7 day:
/// 1st time today -> 100% (1.0), 2nd time today -> 25% (0.25), 3rd+ time today -> 0% (0.0).
pub fn diminishing_return_factor(prior_same_target_today: u32) -> f64 {
    match prior_same_target_today {
        0 => 1.0,
        1 => 0.25,
        _ => 0.0,
    }
}

/// Applies diminishing returns + daily repeatable MLC cap cleanly. Returns `(awarded_mlc, factor, capped_by_daily_limit)`.
pub fn compute_anti_inflation_award(
    base_amount: i64,
    prior_same_target_today: u32,
    daily_mlc_earned_so_far: i64,
    daily_cap: i64,
    is_repeatable: bool,
) -> (i64, f64, bool) {
    let factor = diminishing_return_factor(prior_same_target_today);
    let after_dim = ((base_amount as f64) * factor).round() as i64;
    if after_dim <= 0 {
        return (0, factor, false);
    }
    if !is_repeatable {
        return (after_dim, factor, false);
    }
    let remaining = (daily_cap - daily_mlc_earned_so_far).max(0);
    if remaining <= 0 {
        return (0, factor, true);
    }
    let final_amt = after_dim.min(remaining);
    (final_amt, factor, final_amt < after_dim)
}

/// Rare Kim Cương Tri Thức (MLD) milestone award on major streak milestones (non-farmable).
pub fn mld_for_streak_milestone(streak: u32) -> i64 {
    match streak {
        7 => 3,
        14 => 6,
        30 => 15,
        s if s > 30 && s % 30 == 0 => 15,
        _ => 0,
    }
}

/// Rare Kim Cương Tri Thức (MLD) award for major achievement milestones.
pub fn mld_for_achievement_milestone(milestone_id: &str) -> i64 {
    match milestone_id.trim() {
        "streak_7" | "exams_10" | "modules_10" | "handbook_all" => 2,
        "streak_14" | "exams_25" | "modules_25" | "focus_50" => 4,
        "streak_30" | "collector_30" | "earned_5000" => 8,
        _ => 0,
    }
}

/// Returns current Vietnam Standard Time (UTC+7) `YYYY-MM` month key for monthly perk caps.
pub fn utc7_month_from_ms(ts_ms: i64) -> String {
    let offset = chrono::FixedOffset::east_opt(7 * 3600).expect("valid UTC+7 offset");
    let dt = chrono::DateTime::from_timestamp_millis(ts_ms)
        .unwrap_or_else(chrono::Utc::now)
        .with_timezone(&offset);
    dt.format("%Y-%m").to_string()
}

pub const MAX_STREAK_SHIELDS_PER_MONTH: u32 = 3;

fn extract_diminishing_target_key(reason: &str, metadata: &serde_json::Value) -> Option<String> {
    if !matches!(
        reason,
        "exam_submit" | "exam_high_score" | "complete_module" | "lab_challenge"
    ) {
        return None;
    }
    let raw_id = metadata
        .get("target_id")
        .or_else(|| metadata.get("exam_id"))
        .or_else(|| metadata.get("lab_id"))
        .or_else(|| metadata.get("module_id"))
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())?;
    let safe_id: String = raw_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(64)
        .collect();
    if safe_id.is_empty() {
        None
    } else {
        Some(format!("{reason}:{safe_id}"))
    }
}

const VALID_SHOP_CATEGORIES: &[&str] = &[
    "titles",
    "title",
    "badges",
    "badge",
    "ui_effects",
    "border_effect",
    "sound_packs",
    "sound_pack",
    "backgrounds",
    "background",
    "bg_effect",
    "task_effects",
    "cursor_trails",
    "click_effects",
    "avatars",
    "avatar",
    "avatar_frames",
    "avatar_frame",
    "theme",
    "themes",
    "animated_themes",
    "banners",
    "banner",
    "cover",
    "covers",
    "chat_bubbles",
    "chat_frame",
    "stickers",
    "sticker",
    "pets",
    "pet",
    "bgm_packs",
    "music_pack",
    "voice_packs",
    "voice_pack",
    "limited",
    "limited_event",
    "combos",
    "combo_pack",
    "evolution_stones",
    "mld_perks",
];

const ALLOWED_AVATAR_DATA_PREFIXES: &[&str] = &[
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/webp;base64,",
    "data:image/gif;base64,",
];

static EARN_COOLDOWN_MAP: OnceLock<DashMap<(String, String), i64>> = OnceLock::new();

fn cooldown_map() -> &'static DashMap<(String, String), i64> {
    EARN_COOLDOWN_MAP.get_or_init(DashMap::new)
}

// =========================================================================
// PURE AUTHORITATIVE ECONOMY & ANTI-ABUSE HELPERS
// =========================================================================

/// Daily streak multiplier curve:
/// - `1..=2` -> `1.0`
/// - `3..=4` -> `1.2`
/// - `5..=6` -> `1.5`
/// - `7..=13` -> `2.0`
/// - `14+` -> `2.5`
pub fn compute_streak_multiplier(streak: u32) -> f64 {
    match streak {
        0..=2 => 1.0,
        3..=4 => 1.2,
        5..=6 => 1.5,
        7..=13 => 2.0,
        _ => 2.5,
    }
}

/// Authoritative reward rule table matching all 12 canonical reasons in Contract v3.0.
/// Returns `Some((base_amount, max_per_day_or_lifetime, is_lifetime_cap))`.
pub fn reward_rule(reason: &str) -> Option<(i64, u32, bool)> {
    match reason.trim() {
        "onboarding_complete" => Some((100, 1, true)),
        "handbook_chapter_first" => Some((40, 1, true)),
        "handbook_chapter_read" => Some((15, 5, true)),
        "daily_checkin" => Some((20, 1, false)),
        "complete_module" => Some((50, 10, false)),
        "exam_submit" => Some((30, 10, false)),
        "exam_high_score" => Some((40, 10, false)),
        "practice_combo" => Some((15, 15, false)),
        "mistake_review" => Some((15, 20, false)),
        "pomodoro_complete" => Some((25, 12, false)),
        "create_content" => Some((35, 6, false)),
        "lab_challenge" => Some((25, 10, false)),
        "milestone_claim" => Some((50, 50, true)),
        _ => None,
    }
}

/// Canonical fixed milestone tiers for well-known milestones; custom milestone IDs must fall within 50..=300 MLC.
pub fn canonical_milestone_amount(milestone_id: &str) -> Option<i64> {
    match milestone_id.trim() {
        "streak_3" | "first_purchase" | "earned_500" | "first_exam" | "first_module" => Some(50),
        "modules_5" | "exams_5" | "focus_5" | "mistakes_5" => Some(75),
        "streak_7" | "collector_5" | "mistakes_10" | "earned_1000" => Some(100),
        "modules_10" | "exams_10" | "focus_20" | "handbook_all" | "earned_2000" => Some(150),
        "streak_14" | "collector_15" | "mistakes_25" => Some(200),
        "modules_25" | "exams_25" | "focus_50" => Some(250),
        "streak_30" | "collector_30" | "earned_5000" => Some(300),
        _ => None,
    }
}

/// Computes authoritative server-side reward amount and multiplier, rejecting unknown reasons,
/// negative amounts, low scores on `exam_high_score`, or forged out-of-range milestone amounts.
/// Always ignores forged excessive client amounts on standard reasons.
pub fn compute_authoritative_reward(
    reason: &str,
    requested_amount: Option<i64>,
    streak: u32,
    metadata: &serde_json::Value,
) -> AppResult<(i64, f64, Option<String>)> {
    let trimmed_reason = reason.trim();
    let (base_amount, _, _) = reward_rule(trimmed_reason).ok_or_else(|| {
        AppError::validation(
            "UNKNOWN_REWARD_REASON",
            "Lý do nhận MetaLearn Coin không hợp lệ.",
        )
    })?;

    if let Some(req_amt) = requested_amount {
        if req_amt < 0 {
            return Err(AppError::validation(
                "INVALID_AMOUNT",
                "Số lượng MetaLearn Coin yêu cầu không hợp lệ.",
            ));
        }
    }

    if trimmed_reason == "daily_checkin" {
        let mult = compute_streak_multiplier(streak.max(1));
        let awarded = (DAILY_CHECKIN_BASE_MLC * mult).round() as i64;
        return Ok((awarded, mult, None));
    }

    if trimmed_reason == "exam_high_score" {
        if let Some(pct) = metadata.get("score_percent").and_then(|v| v.as_f64()) {
            if pct < 80.0 {
                return Err(AppError::validation(
                    "SCORE_TOO_LOW",
                    "Cần đạt từ 80% điểm trở lên để nhận thưởng điểm cao.",
                ));
            }
        } else if let (Some(score), Some(max_score)) = (
            metadata.get("score").and_then(|v| v.as_f64()),
            metadata.get("max_score").and_then(|v| v.as_f64()),
        ) {
            if max_score > 0.0 && (score / max_score) * 100.0 < 80.0 {
                return Err(AppError::validation(
                    "SCORE_TOO_LOW",
                    "Cần đạt từ 80% điểm trở lên để nhận thưởng điểm cao.",
                ));
            }
        }
        return Ok((base_amount, 1.0, None));
    }

    if trimmed_reason == "milestone_claim" {
        let milestone_id = metadata
            .get("milestone_id")
            .or_else(|| metadata.get("id"))
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.len() <= 64 && !s.chars().any(char::is_control))
            .map(str::to_string)
            .ok_or_else(|| {
                AppError::validation(
                    "MISSING_MILESTONE_ID",
                    "Thiếu mã mốc thành tích (milestone_id) hợp lệ.",
                )
            })?;

        let amount = if let Some(canonical) = canonical_milestone_amount(&milestone_id) {
            canonical
        } else if let Some(req_amt) = requested_amount {
            if !(50..=300).contains(&req_amt) {
                return Err(AppError::validation(
                    "FORGED_AMOUNT",
                    "Giá trị mốc thành tích phải nằm trong khung cố định 50–300 MLC.",
                ));
            }
            // Snap to fixed 25 MLC milestone tiers in [50, 300]
            ((req_amt / 25) * 25).clamp(50, 300)
        } else {
            50
        };
        return Ok((amount, 1.0, Some(milestone_id)));
    }

    // All standard reasons: strictly award server base_amount, ignoring any forged client amount.
    Ok((base_amount, 1.0, None))
}

/// Converts a UTC millisecond timestamp into a Vietnam Standard Time (UTC+7) `YYYY-MM-DD` date string.
pub fn utc7_date_from_ms(ts_ms: i64) -> String {
    let offset = chrono::FixedOffset::east_opt(7 * 3600).expect("valid UTC+7 offset");
    let dt = chrono::DateTime::from_timestamp_millis(ts_ms)
        .unwrap_or_else(chrono::Utc::now)
        .with_timezone(&offset);
    dt.format("%Y-%m-%d").to_string()
}

pub fn today_utc7() -> String {
    utc7_date_from_ms(chrono::Utc::now().timestamp_millis())
}

/// Computes `(next_streak, already_checked_in)` from `last_checkin_date` and UTC+7 `today`.
pub fn compute_next_streak(
    last_checkin_date: Option<&str>,
    current_streak: u32,
    today: &str,
) -> (u32, bool) {
    let Ok(today_date) = chrono::NaiveDate::parse_from_str(today.trim(), "%Y-%m-%d") else {
        return (1, false);
    };
    let Some(last_str) = last_checkin_date.map(str::trim).filter(|s| !s.is_empty()) else {
        return (1, false);
    };
    let Ok(last_date) = chrono::NaiveDate::parse_from_str(last_str, "%Y-%m-%d") else {
        return (1, false);
    };

    let diff_days = (today_date - last_date).num_days();
    if diff_days == 0 {
        (current_streak.max(1), true)
    } else if diff_days == 1 {
        (current_streak.saturating_add(1).max(1), false)
    } else if diff_days < 0 {
        // Guard against clock skew / future stored date
        (current_streak.max(1), true)
    } else {
        (1, false)
    }
}

/// Pure cooldown check helper: ensures at least `cooldown_ms` elapsed between awards for the same reason.
pub fn check_cooldown_ms(last_award_ms: Option<i64>, event_ms: i64, cooldown_ms: i64) -> bool {
    match last_award_ms {
        None => true,
        Some(prev) => (event_ms - prev).abs() >= cooldown_ms,
    }
}

/// Resets `daily_caps_used`, `daily_mlc_earned` and `daily_target_counts` cleanly when UTC+7 date changes.
/// Returns `true` if reset occurred.
pub fn reset_daily_caps_if_new_day(wallet: &mut UserWalletDoc, today: &str) -> bool {
    if wallet.daily_caps_date != today {
        wallet.daily_caps_date = today.to_string();
        wallet.daily_caps_used.clear();
        wallet.daily_mlc_earned = 0;
        wallet.daily_target_counts.clear();
        true
    } else {
        false
    }
}

pub fn starter_owned_items() -> Vec<String> {
    catalog_registry::starter_free_item_ids()
}

/// Normalizes any item identifier for canonical ownership comparison:
/// trims whitespace, lowercases, strips `theme:` prefix, maps Exam Room `skin_key` aliases,
/// and normalizes `-` to `_` so legacy/slug/case variants always match identically.
pub fn canonical_item_norm_key(raw: &str) -> String {
    let cid = crate::models_v3::canonicalize_inventory_id(raw);
    if cid.is_empty() {
        return String::new();
    }
    cid.replace('-', "_")
}

/// Resolves any raw item ID (trimmed, case/prefix/alias-insensitive) to its authoritative
/// catalog or Exam Room canonical ID when known, otherwise returns the trimmed raw ID.
pub fn resolve_canonical_item_id(raw_id: &str) -> String {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let cid = crate::models_v3::canonicalize_inventory_id(trimmed);
    let norm = canonical_item_norm_key(trimmed);
    if let Some(ex) = bounty::lookup_exam_shop_item(trimmed)
        .or_else(|| bounty::lookup_exam_shop_item(&cid))
        .or_else(|| bounty::lookup_exam_shop_item(&norm))
    {
        return ex.id.clone();
    }
    if let Some(it) = catalog_registry::lookup_item(trimmed)
        .or_else(|| catalog_registry::lookup_item(&cid))
        .or_else(|| catalog_registry::lookup_item(&norm))
    {
        return it.id.to_string();
    }
    trimmed.to_string()
}

fn loadout_contains_norm_key(eq: &EquippedLoadout, target_keys: &[String]) -> bool {
    let slots = [
        eq.title.as_str(),
        eq.badge.as_str(),
        eq.ui_effect.as_str(),
        eq.sound_pack.as_str(),
        eq.background.as_str(),
        eq.task_effect.as_str(),
        eq.cursor_trail.as_str(),
        eq.click_effect.as_str(),
        eq.avatar.as_str(),
        eq.avatar_frame.as_str(),
        eq.theme.as_str(),
        eq.animated_theme.as_str(),
        eq.banner.as_str(),
        eq.chat_bubble.as_str(),
        eq.pet_id.as_str(),
        eq.bgm_pack.as_str(),
        eq.voice_pack.as_str(),
    ];
    for s in slots {
        let k = canonical_item_norm_key(s);
        if !k.is_empty() && target_keys.iter().any(|tk| tk == &k) {
            return true;
        }
    }
    for st in &eq.stickers {
        let k = canonical_item_norm_key(st);
        if !k.is_empty() && target_keys.iter().any(|tk| tk == &k) {
            return true;
        }
    }
    false
}

/// ONE authoritative canonical normalized ownership check across the entire Shop/Upgrade/Equip stack:
/// checks `inventory` (quantity >= 1), legacy `owned_items`, `cosmetic_tiers` (tier >= 1),
/// currently equipped slots (`equipped`, `exam_equipped`, `pet_state`, saved `presets`),
/// free starter catalog items, free Exam Room items, and active 0-price Admin overrides —
/// immune to whitespace, case, `theme:` prefix, `-` vs `_`, and Exam Room `skin_key` mismatches.
pub fn wallet_owns_item(
    wallet: &UserWalletDoc,
    raw_id: &str,
    active_overrides: &[ShopItemOverrideDoc],
) -> bool {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return true;
    }
    if catalog_registry::has_ownership(wallet, trimmed, active_overrides) {
        return true;
    }

    let cid = crate::models_v3::canonicalize_inventory_id(trimmed);
    let target_norm = canonical_item_norm_key(trimmed);
    if target_norm.is_empty() {
        return true;
    }

    let mut target_keys: Vec<String> = vec![target_norm.clone()];
    let mut push_key = |raw: &str| {
        let nk = canonical_item_norm_key(raw);
        if !nk.is_empty() && !target_keys.iter().any(|x| x == &nk) {
            target_keys.push(nk);
        }
    };

    if let Some(ex) = bounty::lookup_exam_shop_item(trimmed)
        .or_else(|| bounty::lookup_exam_shop_item(&cid))
        .or_else(|| bounty::lookup_exam_shop_item(&target_norm))
    {
        if bounty::is_exam_shop_item_owned_wallet(wallet, ex, active_overrides) {
            return true;
        }
        push_key(&ex.id);
        push_key(&ex.skin_key);
    }

    if let Some(it) = catalog_registry::lookup_item(trimmed)
        .or_else(|| catalog_registry::lookup_item(&cid))
        .or_else(|| catalog_registry::lookup_item(&target_norm))
    {
        if it.free && catalog_registry::price_mld_for_item(it.id) == 0 {
            return true;
        }
        for k in catalog_registry::canonical_ownership_keys(it) {
            push_key(&k);
        }
    }

    // Active 0-price Admin override check (normalized)
    if active_overrides.iter().any(|ov| {
        ov.is_active
            && !ov.is_deleted
            && ov.price_mlc <= 0
            && ov.price_mld <= 0
            && target_keys
                .iter()
                .any(|tk| tk == &canonical_item_norm_key(&ov.id))
    }) {
        return true;
    }

    // 1. Canonical `wallet.inventory` (quantity >= 1)
    if wallet.inventory.iter().any(|(k, e)| {
        e.quantity >= 1
            && (target_keys.iter().any(|tk| tk == &canonical_item_norm_key(k))
                || target_keys
                    .iter()
                    .any(|tk| tk == &canonical_item_norm_key(&e.item_id)))
    }) {
        return true;
    }

    // 2. Legacy `wallet.owned_items`
    if wallet
        .owned_items
        .iter()
        .any(|o| target_keys.iter().any(|tk| tk == &canonical_item_norm_key(o)))
    {
        return true;
    }

    // 3. Previously evolved items tracked in `wallet.cosmetic_tiers` (tier >= 1)
    if wallet
        .cosmetic_tiers
        .iter()
        .any(|(k, &tier)| tier >= 1 && target_keys.iter().any(|tk| tk == &canonical_item_norm_key(k)))
    {
        return true;
    }

    // 4. Currently equipped slots (`equipped`, `exam_equipped`, `pet_state`, saved `presets`)
    if loadout_contains_norm_key(&wallet.equipped, &target_keys) {
        return true;
    }
    for ex_slot in [
        wallet.exam_equipped.exam_theme.as_str(),
        wallet.exam_equipped.answer_effect.as_str(),
        wallet.exam_equipped.transition_effect.as_str(),
        wallet.exam_equipped.timer_skin.as_str(),
        wallet.exam_equipped.celebration_effect.as_str(),
    ] {
        let k = canonical_item_norm_key(ex_slot);
        if !k.is_empty() && target_keys.iter().any(|tk| tk == &k) {
            return true;
        }
    }
    if let Some(ref pet) = wallet.pet_state {
        let pk = canonical_item_norm_key(&pet.pet_id);
        if !pk.is_empty() && target_keys.iter().any(|tk| tk == &pk) {
            return true;
        }
    }
    if wallet
        .presets
        .iter()
        .any(|p| loadout_contains_norm_key(&p.equipped, &target_keys))
    {
        return true;
    }

    false
}

/// Auto-migrates legacy `owned_items`, `cosmetic_tiers`, `equipped`, `exam_equipped`,
/// and `inventory` into a synchronized v7/v8 canonical representation on read (100% zero data loss):
/// - Any retired legacy cosmetic in the 5 consolidated visual categories maps deterministically via
///   `catalog_registry::resolve_legacy_v8_migration`, preserving the HIGHEST `cosmetic_tier`!
/// - If the user already owns the mapped curated v8 target from another legacy item, their fair
///   `MLC`/`MLD` value is refunded atomically once (guarded by `claimed_milestones` marker `v8_migrated_refund:<legacy>`).
/// - Existing v7 non-consolidated wallets remain 100% backward compatible and idempotent.
///
/// Returns `true` if any drift or migration occurred in memory.
pub fn sync_wallet_ownership_on_read(wallet: &mut UserWalletDoc) -> bool {
    let mut migrated_v8 = false;

    // Step 1: Deterministic legacy -> curated v8 migration preserving max tier + fair one-time duplicate refund
    let mut existing_targets: HashSet<String> = HashSet::new();
    for raw in &wallet.owned_items {
        let cid = crate::models_v3::canonicalize_inventory_id(raw);
        if catalog_registry::lookup_curated_v8_spec(&cid).is_some() {
            existing_targets.insert(cid);
        }
    }
    for (k, entry) in &wallet.inventory {
        if entry.quantity == 0 {
            continue;
        }
        let cid = crate::models_v3::canonicalize_inventory_id(if entry.item_id.trim().is_empty() {
            k
        } else {
            &entry.item_id
        });
        if catalog_registry::lookup_curated_v8_spec(&cid).is_some() {
            existing_targets.insert(cid);
        }
    }

    let mut legacy_candidates: Vec<String> = Vec::new();
    for raw in &wallet.owned_items {
        let cid = crate::models_v3::canonicalize_inventory_id(raw);
        if catalog_registry::resolve_legacy_v8_migration(&cid).is_some()
            && !legacy_candidates.iter().any(|x| x == &cid)
        {
            legacy_candidates.push(cid);
        }
    }
    for (k, entry) in &wallet.inventory {
        if entry.quantity == 0 {
            continue;
        }
        let cid = crate::models_v3::canonicalize_inventory_id(if entry.item_id.trim().is_empty() {
            k
        } else {
            &entry.item_id
        });
        if catalog_registry::resolve_legacy_v8_migration(&cid).is_some()
            && !legacy_candidates.iter().any(|x| x == &cid)
        {
            legacy_candidates.push(cid);
        }
    }
    for eq_id in catalog_registry::wallet_equipped_ids_all(wallet) {
        let cid = crate::models_v3::canonicalize_inventory_id(eq_id);
        if catalog_registry::resolve_legacy_v8_migration(&cid).is_some()
            && !legacy_candidates.iter().any(|x| x == &cid)
        {
            legacy_candidates.push(cid);
        }
    }

    for legacy_id in &legacy_candidates {
        let Some(target_v8) = catalog_registry::resolve_legacy_v8_migration(legacy_id) else {
            continue;
        };
        let target_key = target_v8.to_string();
        let legacy_tier = wallet
            .cosmetic_tiers
            .get(legacy_id)
            .copied()
            .or_else(|| wallet.inventory.get(legacy_id).map(|e| e.tier))
            .unwrap_or(1)
            .clamp(1, V7_MAX_COSMETIC_TIER);
        let target_cur_tier = wallet
            .cosmetic_tiers
            .get(&target_key)
            .copied()
            .or_else(|| wallet.inventory.get(&target_key).map(|e| e.tier))
            .unwrap_or(1)
            .clamp(1, V7_MAX_COSMETIC_TIER);
        let preserved_max_tier = legacy_tier.max(target_cur_tier);

        // Preserve the legacy ID in `owned_items` too so legacy audit/preset checks never lose track of it
        if !wallet
            .owned_items
            .iter()
            .any(|o| crate::models_v3::canonicalize_inventory_id(o) == *legacy_id)
        {
            wallet.owned_items.push(legacy_id.clone());
            migrated_v8 = true;
        }

        // If user already owns the mapped curated target AND hasn't been refunded for this consolidated legacy item yet,
        // credit fair MLC/MLD value atomically once (never refund free starter items, and never refund the first legacy item
        // that originally created the target — mark it as migrated so subsequent reads stay idempotent!).
        let refund_marker = format!("v8_migrated_refund:{legacy_id}");
        let claimed_marker = format!("v8_migrated_source:{legacy_id}");
        if !wallet.claimed_milestones.iter().any(|m| m == &claimed_marker) {
            if existing_targets.contains(&target_key)
                && !wallet.claimed_milestones.iter().any(|m| m == &refund_marker)
            {
                if let Some(leg_item) = catalog_registry::lookup_item(legacy_id) {
                    let refund_mlc = leg_item.price.max(0);
                    let refund_mld = catalog_registry::price_mld_for_item(leg_item.id).max(0);
                    if refund_mlc > 0 || refund_mld > 0 {
                        wallet.balance = wallet.balance.saturating_add(refund_mlc);
                        wallet.mld_balance = wallet.mld_balance.saturating_add(refund_mld);
                        wallet.claimed_milestones.push(refund_marker);
                    }
                }
            }
            wallet.claimed_milestones.push(claimed_marker);
            migrated_v8 = true;
        }

        if !wallet
            .owned_items
            .iter()
            .any(|o| crate::models_v3::canonicalize_inventory_id(o) == target_key)
        {
            wallet.owned_items.push(target_key.clone());
            migrated_v8 = true;
        }
        existing_targets.insert(target_key.clone());

        if preserved_max_tier > 1
            && wallet.cosmetic_tiers.get(&target_key).copied().unwrap_or(1) < preserved_max_tier
        {
            wallet
                .cosmetic_tiers
                .insert(target_key.clone(), preserved_max_tier);
            migrated_v8 = true;
        }
    }

    // Migrate equipped slots seamlessly so old profiles & chats upgrade to curated v8 IDs automatically
    let migrate_slot = |slot: &mut String, changed: &mut bool| {
        if let Some(target_v8) = catalog_registry::resolve_legacy_v8_migration(slot) {
            if !slot.eq_ignore_ascii_case(target_v8) {
                *slot = target_v8.to_string();
                *changed = true;
            }
        }
    };
    migrate_slot(&mut wallet.equipped.avatar_frame, &mut migrated_v8);
    migrate_slot(&mut wallet.equipped.title, &mut migrated_v8);
    migrate_slot(&mut wallet.equipped.badge, &mut migrated_v8);
    migrate_slot(&mut wallet.equipped.chat_bubble, &mut migrated_v8);
    migrate_slot(&mut wallet.equipped.banner, &mut migrated_v8);

    let mut needs_sync = migrated_v8 || wallet.schema_version < 7;

    if !needs_sync {
        for raw in &wallet.owned_items {
            let cid = crate::models_v3::canonicalize_inventory_id(raw);
            if !cid.is_empty()
                && !wallet
                    .inventory
                    .get(&cid)
                    .map(|e| e.quantity >= 1)
                    .unwrap_or(false)
            {
                needs_sync = true;
                break;
            }
        }
    }
    if !needs_sync {
        for (k, entry) in &wallet.inventory {
            if entry.quantity == 0 {
                continue;
            }
            let cid = crate::models_v3::canonicalize_inventory_id(if entry.item_id.trim().is_empty() {
                k
            } else {
                &entry.item_id
            });
            if !cid.is_empty()
                && (!wallet.inventory.contains_key(&cid)
                    || !wallet
                        .owned_items
                        .iter()
                        .any(|o| crate::models_v3::canonicalize_inventory_id(o) == cid))
            {
                needs_sync = true;
                break;
            }
        }
    }
    if !needs_sync {
        for (raw, &tier) in &wallet.cosmetic_tiers {
            let cid = crate::models_v3::canonicalize_inventory_id(raw);
            let clamped = tier.clamp(1, V7_MAX_COSMETIC_TIER);
            if !cid.is_empty()
                && wallet
                    .inventory
                    .get(&cid)
                    .map(|e| e.quantity < 1 || e.tier < clamped)
                    .unwrap_or(true)
            {
                needs_sync = true;
                break;
            }
        }
    }
    if !needs_sync {
        for eq_id in catalog_registry::wallet_equipped_ids_all(wallet) {
            let cid = crate::models_v3::canonicalize_inventory_id(eq_id);
            if !cid.is_empty()
                && !wallet
                    .inventory
                    .get(&cid)
                    .map(|e| e.quantity >= 1)
                    .unwrap_or(false)
            {
                needs_sync = true;
                break;
            }
        }
    }

    if needs_sync {
        crate::models_v3::normalize_v7_wallet_inventory(wallet);
        wallet.schema_version = 7;
        true
    } else {
        false
    }
}

pub fn validate_idempotency_key(raw: &str) -> AppResult<String> {
    let key = raw.trim();
    if key.is_empty()
        || key.len() > MAX_IDEMPOTENCY_KEY_LEN
        || key.chars().any(char::is_control)
    {
        return Err(AppError::validation(
            "INVALID_IDEMPOTENCY_KEY",
            "Khóa chống trùng lặp (idempotency_key) không hợp lệ (1–128 ký tự).",
        ));
    }
    Ok(key.to_string())
}

pub fn validate_metadata(metadata: &serde_json::Value) -> AppResult<()> {
    let serialized = serde_json::to_vec(metadata).map_err(|_| {
        AppError::validation("INVALID_METADATA", "Dữ liệu metadata không hợp lệ.")
    })?;
    if serialized.len() > MAX_METADATA_BYTES {
        return Err(AppError::validation(
            "INVALID_METADATA",
            "Dữ liệu metadata vượt quá giới hạn kích thước cho phép.",
        ));
    }
    Ok(())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PurchaseValidation {
    Proceed {
        item_keys: Vec<String>,
        authoritative_price: i64,
    },
    AlreadyOwned,
    InsufficientCoins {
        balance: i64,
        price: i64,
    },
}

/// Validates purchase against the authoritative server-side shop catalog.
/// Always uses server-side catalog price (prevents client-side price spoofing).
pub fn validate_purchase(
    wallet: &UserWalletDoc,
    item_id: &str,
    category: &str,
    client_price: i64,
) -> AppResult<PurchaseValidation> {
    let clean_item = item_id.trim();
    if clean_item.is_empty()
        || clean_item.len() > MAX_ITEM_ID_LEN
        || clean_item.chars().any(char::is_control)
    {
        return Err(AppError::validation(
            "INVALID_ITEM_ID",
            "Mã vật phẩm không hợp lệ.",
        ));
    }

    let clean_cat = category.trim().to_ascii_lowercase();
    if !VALID_SHOP_CATEGORIES.contains(&clean_cat.as_str()) {
        return Err(AppError::validation(
            "INVALID_CATEGORY",
            "Danh mục vật phẩm không hợp lệ.",
        ));
    }

    if !(0..=MAX_PURCHASE_PRICE).contains(&client_price) {
        return Err(AppError::validation(
            "INVALID_PRICE",
            "Giá vật phẩm không hợp lệ (chỉ chấp nhận 0–10.000 MLC).",
        ));
    }

    let catalog_item = catalog_registry::lookup_item(clean_item).ok_or_else(|| {
        AppError::validation(
            "UNKNOWN_ITEM",
            format!("Vật phẩm '{clean_item}' không tồn tại trong danh mục cửa hàng."),
        )
    })?;

    if !catalog_registry::category_matches(catalog_item, &clean_cat) {
        return Err(AppError::validation(
            "INVALID_CATEGORY",
            "Danh mục vật phẩm không khớp với danh mục trên máy chủ.",
        ));
    }

    let authoritative_price = catalog_item.price;
    let item_keys = catalog_registry::canonical_ownership_keys(catalog_item);

    if catalog_item.free || catalog_registry::is_item_owned(&wallet.owned_items, catalog_item.id) {
        return Ok(PurchaseValidation::AlreadyOwned);
    }

    if wallet.balance < authoritative_price {
        return Ok(PurchaseValidation::InsufficientCoins {
            balance: wallet.balance,
            price: authoritative_price,
        });
    }

    Ok(PurchaseValidation::Proceed {
        item_keys,
        authoritative_price,
    })
}

/// Verifies that EVERY non-empty equipped slot (including stickers) is either a free starter
/// or present in `wallet.owned_items`. Returns HTTP 403 `ITEM_NOT_OWNED` with `item_id` on violation.
pub fn validate_loadout_ownership(
    wallet: &UserWalletDoc,
    loadout: &EquippedLoadout,
) -> AppResult<()> {
    let single_slots: [&str; 17] = [
        &loadout.theme,
        &loadout.animated_theme,
        &loadout.title,
        &loadout.badge,
        &loadout.ui_effect,
        &loadout.sound_pack,
        &loadout.background,
        &loadout.task_effect,
        &loadout.cursor_trail,
        &loadout.click_effect,
        &loadout.avatar,
        &loadout.avatar_frame,
        &loadout.banner,
        &loadout.chat_bubble,
        &loadout.pet_id,
        &loadout.bgm_pack,
        &loadout.voice_pack,
    ];

    for slot_id in single_slots {
        let trimmed = slot_id.trim();
        if !trimmed.is_empty() && !wallet_owns_item(wallet, trimmed, &[]) {
            return Err(AppError::item_not_owned(
                trimmed.to_string(),
                format!("Bạn chưa sở hữu vật phẩm '{trimmed}' nên không thể trang bị."),
            ));
        }
    }

    for sticker_id in &loadout.stickers {
        let trimmed = sticker_id.trim();
        if !trimmed.is_empty() && !wallet_owns_item(wallet, trimmed, &[]) {
            return Err(AppError::item_not_owned(
                trimmed.to_string(),
                format!("Bạn chưa sở hữu bộ nhãn dán '{trimmed}' nên không thể trang bị."),
            ));
        }
    }

    Ok(())
}

/// Conflict-safe Last-Write-Wins check for offline outbox `equip` mutations.
/// Returns `true` if the incoming update should overwrite `equipped`/`presets`, `false` if stale.
pub fn should_apply_equip_update(
    server_updated_at_ms: i64,
    client_updated_at_ms: Option<i64>,
) -> bool {
    match client_updated_at_ms {
        None => true,
        Some(client_ms) => client_ms >= server_updated_at_ms,
    }
}

/// P0.1 Root-Cause Fix: Explicit online equip (`PUT /api/shop/equip`, `PUT /api/economy/equip`)
/// MUST NEVER be silently dropped by client-vs-server clock skew right after an upgrade or purchase!
/// Offline outbox replays still respect `should_apply_equip_update` LWW ordering.
pub fn should_apply_equip_update_with_mode(
    server_updated_at_ms: i64,
    client_updated_at_ms: Option<i64>,
    is_explicit_online: bool,
) -> bool {
    if is_explicit_online {
        true
    } else {
        should_apply_equip_update(server_updated_at_ms, client_updated_at_ms)
    }
}

/// Validates `custom_avatar_url`: accepts empty (clears avatar), safe `/api/media/...` paths,
/// or raster base64 data URLs (`png`, `jpeg`, `jpg`, `webp`, `gif`) up to 256 KB.
/// Blocks SVG data URLs, path traversal, and external/script schemes.
pub fn validate_custom_avatar_url(raw: &str) -> AppResult<Option<String>> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().any(char::is_control) {
        return Err(AppError::validation(
            "INVALID_AVATAR_URL",
            "URL ảnh đại diện chứa ký tự không hợp lệ.",
        ));
    }
    if trimmed.starts_with("/api/media/") {
        if trimmed.len() > 512
            || trimmed.contains("..")
            || trimmed.contains('\\')
            || trimmed.chars().any(char::is_whitespace)
        {
            return Err(AppError::validation(
                "INVALID_AVATAR_URL",
                "Đường dẫn ảnh đại diện không hợp lệ.",
            ));
        }
        return Ok(Some(trimmed.to_string()));
    }

    let lower_prefix: String = trimmed.chars().take(32).collect::<String>().to_ascii_lowercase();
    if let Some(prefix) = ALLOWED_AVATAR_DATA_PREFIXES
        .iter()
        .find(|p| lower_prefix.starts_with(**p))
    {
        if trimmed.len() > MAX_CUSTOM_AVATAR_BYTES {
            return Err(AppError::validation(
                "AVATAR_TOO_LARGE",
                "Ảnh đại diện vượt quá giới hạn tối đa 256KB.",
            ));
        }
        let b64_part = &trimmed[prefix.len()..];
        if b64_part.is_empty()
            || !b64_part
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'='))
        {
            return Err(AppError::validation(
                "INVALID_AVATAR_URL",
                "Dữ liệu ảnh base64 không hợp lệ.",
            ));
        }
        return Ok(Some(trimmed.to_string()));
    }

    Err(AppError::validation(
        "INVALID_AVATAR_URL",
        "Ảnh đại diện chỉ hỗ trợ đường dẫn /api/media/... hoặc dữ liệu ảnh PNG/JPG/WebP/GIF tối đa 256KB.",
    ))
}

fn clean_id_field(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_ITEM_ID_LEN)
        .collect()
}

pub fn sanitize_equipped_loadout(input: &EquippedLoadout) -> AppResult<EquippedLoadout> {
    let custom_avatar_url = match input.custom_avatar_url.as_deref() {
        Some(url) => validate_custom_avatar_url(url)?,
        None => None,
    };
    let mut stickers = Vec::with_capacity(input.stickers.len().min(MAX_STICKERS));
    let mut seen_stickers = HashSet::new();
    for raw in &input.stickers {
        if stickers.len() >= MAX_STICKERS {
            break;
        }
        let cleaned = clean_id_field(raw);
        if !cleaned.is_empty() && seen_stickers.insert(cleaned.clone()) {
            stickers.push(cleaned);
        }
    }
    Ok(EquippedLoadout {
        title: clean_id_field(&input.title),
        badge: clean_id_field(&input.badge),
        ui_effect: clean_id_field(&input.ui_effect),
        sound_pack: clean_id_field(&input.sound_pack),
        background: clean_id_field(&input.background),
        task_effect: clean_id_field(&input.task_effect),
        cursor_trail: clean_id_field(&input.cursor_trail),
        click_effect: clean_id_field(&input.click_effect),
        avatar: clean_id_field(&input.avatar),
        avatar_frame: clean_id_field(&input.avatar_frame),
        theme: clean_id_field(&input.theme),
        animated_theme: clean_id_field(&input.animated_theme),
        banner: clean_id_field(&input.banner),
        chat_bubble: clean_id_field(&input.chat_bubble),
        stickers,
        pet_id: clean_id_field(&input.pet_id),
        bgm_pack: clean_id_field(&input.bgm_pack),
        voice_pack: clean_id_field(&input.voice_pack),
        custom_avatar_url,
    })
}

pub fn sanitize_presets(presets: Vec<LoadoutPreset>) -> AppResult<Vec<LoadoutPreset>> {
    let mut out = Vec::with_capacity(presets.len().min(MAX_PRESETS));
    let mut seen_ids = HashSet::new();
    let fallback_now = now_iso();

    for preset in presets.into_iter().take(MAX_PRESETS) {
        let id_clean = clean_id_field(&preset.id);
        let id = if id_clean.is_empty() || !seen_ids.insert(id_clean.clone()) {
            let gen = Uuid::new_v4().to_string();
            seen_ids.insert(gen.clone());
            gen
        } else {
            id_clean
        };
        let name: String = preset
            .name
            .trim()
            .chars()
            .filter(|c| !c.is_control())
            .take(80)
            .collect();
        let final_name = if name.is_empty() {
            format!("Bộ phối #{}", out.len() + 1)
        } else {
            name
        };
        let equipped = sanitize_equipped_loadout(&preset.equipped)?;
        let created_at = if preset.created_at.trim().is_empty() {
            fallback_now.clone()
        } else {
            preset.created_at.trim().chars().take(64).collect()
        };
        out.push(LoadoutPreset {
            id,
            name: final_name,
            equipped,
            created_at,
        });
    }
    Ok(out)
}

pub fn merge_handbook_chapters(existing: &[String], incoming: &[String]) -> Vec<String> {
    let mut merged = Vec::with_capacity(existing.len().saturating_add(incoming.len()).min(MAX_HANDBOOK_CHAPTERS));
    let mut seen = HashSet::new();
    for raw in existing.iter().chain(incoming.iter()) {
        let clean = clean_id_field(raw);
        if !clean.is_empty() && seen.insert(clean.clone()) {
            merged.push(clean);
            if merged.len() >= MAX_HANDBOOK_CHAPTERS {
                break;
            }
        }
    }
    merged
}

fn is_duplicate_key_error(err: &mongodb::error::Error) -> bool {
    let msg = err.to_string();
    msg.contains("E11000") || msg.contains("duplicate key")
}

fn app_error_parts(err: &AppError) -> (&'static str, String, Option<String>) {
    match err {
        AppError::BadRequest { code, message, .. }
        | AppError::PaymentRequired { code, message }
        | AppError::Unauthorized { code, message }
        | AppError::Forbidden { code, message }
        | AppError::NotFound { code, message }
        | AppError::Conflict { code, message }
        | AppError::Gone { code, message }
        | AppError::TooManyRequests { code, message, .. }
        | AppError::ServiceUnavailable { code, message }
        | AppError::Internal { code, message, .. } => (*code, message.clone(), None),
        AppError::SlowMode { message, .. } => ("SLOW_MODE", message.clone(), None),
        AppError::ItemNotOwned { item_id, message } => {
            ("ITEM_NOT_OWNED", message.clone(), Some(item_id.clone()))
        }
    }
}

// =========================================================================
// REQUEST / RESPONSE DTOs
// =========================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct EarnRequest {
    #[serde(default)]
    pub idempotency_key: String,
    pub reason: String,
    #[serde(default)]
    pub amount: Option<i64>,
    #[serde(default)]
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct EarnResponse {
    pub awarded: i64,
    pub awarded_mld: i64,
    pub balance: i64,
    pub mld_balance: i64,
    pub total_earned: i64,
    pub duplicate: bool,
    pub diminishing_factor: f64,
    pub daily_cap_reached: bool,
    pub daily_mlc_remaining: i64,
    pub streak_multiplier: f64,
    pub ledger_entry: Option<CoinLedgerEntry>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct CheckinRequest {
    #[serde(default)]
    #[allow(dead_code)]
    pub idempotency_key: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CheckinResponse {
    pub awarded: i64,
    pub awarded_mld: i64,
    pub balance: i64,
    pub mld_balance: i64,
    pub daily_streak: u32,
    pub streak_multiplier: f64,
    pub already_checked_in: bool,
    pub checkin_date: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PurchaseRequest {
    #[serde(default)]
    pub idempotency_key: String,
    pub item_id: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub price: i64,
    #[serde(default)]
    pub use_weekly_rotation: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct PurchaseResponse {
    pub purchased: bool,
    pub balance: i64,
    pub owned_items: Vec<String>,
    pub duplicate: bool,
    pub already_owned: bool,
    pub ledger_entry: Option<CoinLedgerEntry>,
}

fn deserialize_double_option<'de, D>(deserializer: D) -> Result<Option<Option<String>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(Some(Option::deserialize(deserializer)?))
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ExamLoadoutPatch {
    #[serde(default, alias = "theme")]
    pub exam_theme: Option<String>,
    #[serde(default)]
    pub answer_effect: Option<String>,
    #[serde(default, alias = "transition")]
    pub transition_effect: Option<String>,
    #[serde(default, alias = "timer_style")]
    pub timer_skin: Option<String>,
    #[serde(default, alias = "celebration")]
    pub celebration_effect: Option<String>,
}

impl ExamLoadoutPatch {
    pub fn has_any(&self) -> bool {
        self.exam_theme.is_some()
            || self.answer_effect.is_some()
            || self.transition_effect.is_some()
            || self.timer_skin.is_some()
            || self.celebration_effect.is_some()
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct EquipRequest {
    #[serde(default)]
    pub equipped: Option<EquippedLoadout>,
    #[serde(default, alias = "exam_equipped")]
    pub equipped_exam_loadout: Option<ExamLoadoutPatch>,
    #[serde(default)]
    pub presets: Option<Vec<LoadoutPreset>>,
    #[serde(default)]
    pub onboarding_completed_v1: Option<bool>,
    #[serde(default)]
    pub read_handbook_chapters: Option<Vec<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub custom_avatar_url: Option<Option<String>>,
    #[serde(default)]
    pub updated_at_ms: Option<i64>,
    #[serde(default)]
    pub explicit_clear: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EquipResponse {
    pub ok: bool,
    pub applied: bool,
    pub conflict_resolved: bool,
    pub wallet: UserWalletDoc,
    pub equipped_exam_loadout: CanonicalExamLoadout,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LedgerQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LedgerListResponse {
    pub items: Vec<CoinLedgerEntry>,
    pub total: u64,
    pub page: u64,
    pub limit: u64,
    #[serde(rename = "totalPages")]
    pub total_pages_camel: u64,
    pub total_pages: u64,
    #[serde(rename = "hasMore")]
    pub has_more_camel: bool,
    pub has_more: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SyncOutboxRequest {
    #[serde(default)]
    pub mutations: Vec<SyncOutboxMutation>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct CatalogQuery {
    #[serde(alias = "megaGroup")]
    pub mega_group: Option<String>,
    pub category: Option<String>,
    pub rarity: Option<String>,
    pub style: Option<String>,
    pub status: Option<String>,
    pub currency: Option<String>,
    pub q: Option<String>,
    pub sort: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OutboxMutationError {
    pub id: String,
    pub kind: String,
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub item_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SyncOutboxResponse {
    pub applied_ids: Vec<String>,
    pub skipped_ids: Vec<String>,
    pub errors: Vec<OutboxMutationError>,
    pub wallet: UserWalletDoc,
}

// =========================================================================
// WALLET INITIALIZATION & DAILY CAP ROLLOVER
// =========================================================================

/// Lightweight read-only lookup of a user's `ExamEquippedLoadout` (no wallet creation write side-effects).
/// Safely returns `ExamEquippedLoadout::default()` if the user does not have a wallet document yet.
pub async fn load_user_exam_loadout_readonly(db: &Database, user_id: &str) -> ExamEquippedLoadout {
    db.col::<UserWalletDoc>("user_wallets")
        .find_one(doc! { "user_id": user_id })
        .await
        .ok()
        .flatten()
        .map(|w| w.exam_equipped)
        .unwrap_or_default()
}

pub async fn get_or_init_wallet(db: &Database, user_id: &str) -> AppResult<UserWalletDoc> {
    let col = db.col::<UserWalletDoc>("user_wallets");
    let today = today_utc7();
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let mut wallet = if let Some(existing) = col.find_one(doc! { "user_id": user_id }).await? {
        existing
    } else {
        let mut fresh = UserWalletDoc {
            id: Uuid::new_v4().to_string(),
            user_id: user_id.to_string(),
            balance: 0,
            total_earned: 0,
            mld_balance: 0,
            mld_total_earned: 0,
            exp: 0,
            daily_streak: 0,
            last_checkin_date: None,
            owned_items: starter_owned_items(),
            inventory: HashMap::new(),
            gacha_pity: HashMap::new(),
            claimed_compendium_milestones: Vec::new(),
            study_pass_premium_months: Vec::new(),
            equipped: EquippedLoadout::default(),
            exam_equipped: Default::default(),
            presets: Vec::new(),
            max_preset_slots: 3,
            pet_breakthrough_ranks: HashMap::new(),
            onboarding_completed_v1: false,
            read_handbook_chapters: Vec::new(),
            claimed_milestones: Vec::new(),
            daily_caps_date: today.clone(),
            daily_caps_used: HashMap::new(),
            daily_mlc_earned: 0,
            daily_target_counts: HashMap::new(),
            cosmetic_tiers: HashMap::new(),
            streak_shields_month_key: String::new(),
            streak_shields_bought_this_month: 0,
            arena_tickets: 0,
            mystery_pity: HashMap::new(),
            streak_freezes: 0,
            double_mlc_until_ms: None,
            ai_pro_credits: 0,
            extra_playlist_slots: 0,
            daily_gift_sent_date: String::new(),
            daily_gift_sent_mlc: 0,
            pet_state: None,
            audio_prefs: None,
            bio: String::new(),
            profile_privacy: "public".to_string(),
            showcased_badges: Vec::new(),
            elo_rating: 1000,
            duel_wins: 0,
            duel_losses: 0,
            duel_reward_date: String::new(),
            duel_reward_wins_today: 0,
            focus_reward_date: String::new(),
            focus_reward_count_today: 0,
            schema_version: 7,
            version: 1,
            updated_at_ms: now_ms,
            created_at: now.clone(),
            updated_at: now.clone(),
        };
        crate::models_v3::normalize_v7_wallet_inventory(&mut fresh);

        match col.insert_one(&fresh).await {
            Ok(_) => fresh,
            Err(e) if is_duplicate_key_error(&e) => col
                .find_one(doc! { "user_id": user_id })
                .await?
                .ok_or_else(|| AppError::internal("Không thể khởi tạo ví MetaLearn Coin."))?,
            Err(e) => return Err(AppError::from(e)),
        }
    };

    // Auto-migrate-on-read: reconcile any drift between `owned_items`, `inventory`, `cosmetic_tiers`, & `equipped`
    // plus lossless legacy -> curated v8 migration & one-time duplicate refund!
    if sync_wallet_ownership_on_read(&mut wallet) {
        if let (Ok(inv_b), Ok(own_b), Ok(tier_b), Ok(eq_b), Ok(milestones_b)) = (
            to_bson(&wallet.inventory),
            to_bson(&wallet.owned_items),
            to_bson(&wallet.cosmetic_tiers),
            to_bson(&wallet.equipped),
            to_bson(&wallet.claimed_milestones),
        ) {
            let _ = col
                .update_one(
                    doc! { "user_id": user_id },
                    doc! {
                        "$set": {
                            "inventory": inv_b,
                            "owned_items": own_b,
                            "cosmetic_tiers": tier_b,
                            "equipped": eq_b,
                            "balance": wallet.balance,
                            "mld_balance": wallet.mld_balance,
                            "claimed_milestones": milestones_b,
                            "schema_version": 7_i32,
                        }
                    },
                )
                .await;
        }
    }

    if reset_daily_caps_if_new_day(&mut wallet, &today) {
        // Guarded update so concurrent post-midnight requests never overwrite a peer's increment
        let _ = col
            .update_one(
                doc! {
                    "user_id": user_id,
                    "daily_caps_date": { "$ne": &today },
                },
                doc! {
                    "$set": {
                        "daily_caps_date": &today,
                        "daily_caps_used": doc! {},
                        "daily_mlc_earned": 0_i64,
                        "daily_target_counts": doc! {},
                        "updated_at": &now,
                        "updated_at_ms": now_ms,
                    }
                },
            )
            .await;

        if let Some(refreshed) = col.find_one(doc! { "user_id": user_id }).await? {
            wallet = refreshed;
        }
    }

    Ok(wallet)
}

// =========================================================================
// CORE INTERNAL OPERATIONS (SHARED BY DIRECT ROUTES & OUTBOX SYNC)
// =========================================================================

async fn process_earn(
    db: &Database,
    user_id: &str,
    req: &EarnRequest,
    event_ms_override: Option<i64>,
) -> AppResult<EarnResponse> {
    let idempotency_key = validate_idempotency_key(&req.idempotency_key)?;
    let reason = req.reason.trim().to_string();
    let (_, max_cap, is_lifetime_cap) = reward_rule(&reason).ok_or_else(|| {
        AppError::validation(
            "UNKNOWN_REWARD_REASON",
            "Lý do nhận MetaLearn Coin không hợp lệ.",
        )
    })?;
    validate_metadata(&req.metadata)?;

    // Route daily_checkin through canonical checkin logic so users cannot double-claim via /earn
    if reason == "daily_checkin" {
        let checkin = process_checkin(db, user_id).await?;
        let wallet = get_or_init_wallet(db, user_id).await?;
        let ledger_entry = db
            .col::<CoinLedgerEntry>("coin_ledger")
            .find_one(doc! {
                "user_id": user_id,
                "idempotency_key": format!("checkin:{}", checkin.checkin_date),
            })
            .await?;
        return Ok(EarnResponse {
            awarded: checkin.awarded,
            awarded_mld: checkin.awarded_mld,
            balance: wallet.balance,
            mld_balance: wallet.mld_balance,
            total_earned: wallet.total_earned,
            duplicate: checkin.already_checked_in,
            diminishing_factor: 1.0,
            daily_cap_reached: false,
            daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - wallet.daily_mlc_earned).max(0),
            streak_multiplier: checkin.streak_multiplier,
            ledger_entry,
        });
    }

    let wallet = get_or_init_wallet(db, user_id).await?;
    let ledger_col = db.col::<CoinLedgerEntry>("coin_ledger");
    let reward_ledger_col = db.col::<RewardLedgerDoc>("reward_ledger");
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");

    // 1. Idempotency check
    if let Some(existing) = ledger_col
        .find_one(doc! {
            "user_id": user_id,
            "idempotency_key": &idempotency_key,
        })
        .await?
    {
        return Ok(EarnResponse {
            awarded: 0,
            awarded_mld: 0,
            balance: wallet.balance,
            mld_balance: wallet.mld_balance,
            total_earned: wallet.total_earned,
            duplicate: true,
            diminishing_factor: 1.0,
            daily_cap_reached: false,
            daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - wallet.daily_mlc_earned).max(0),
            streak_multiplier: 1.0,
            ledger_entry: Some(existing),
        });
    }

    // 2. Authoritative amount & rule validation (+ Pet MLC buff + Anti-Inflation Diminishing Returns & Daily Cap!)
    let (base_awarded, streak_multiplier, milestone_id) =
        compute_authoritative_reward(&reason, req.amount, wallet.daily_streak, &req.metadata)?;
    let pet_buffs = compute_pet_buffs_for_wallet(Some(&wallet));
    let candidate_award = apply_bonus_pct_i64(base_awarded, pet_buffs.mlc_bonus_pct);

    let dim_target_key = extract_diminishing_target_key(&reason, &req.metadata);
    let prior_same_target = dim_target_key
        .as_deref()
        .and_then(|k| wallet.daily_target_counts.get(k).copied())
        .unwrap_or(0);
    let is_repeatable = !is_lifetime_cap && reason != "daily_checkin";
    let (awarded, diminishing_factor, capped_by_daily) = compute_anti_inflation_award(
        candidate_award,
        prior_same_target,
        wallet.daily_mlc_earned,
        DAILY_REPEATABLE_MLC_CAP,
        is_repeatable,
    );
    let awarded_mld = milestone_id
        .as_deref()
        .map(mld_for_achievement_milestone)
        .unwrap_or(0);

    if awarded == 0 && awarded_mld == 0 {
        return Ok(EarnResponse {
            awarded: 0,
            awarded_mld: 0,
            balance: wallet.balance,
            mld_balance: wallet.mld_balance,
            total_earned: wallet.total_earned,
            duplicate: false,
            diminishing_factor,
            daily_cap_reached: capped_by_daily,
            daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - wallet.daily_mlc_earned).max(0),
            streak_multiplier,
            ledger_entry: None,
        });
    }

    // 3. Anti-spam cooldown check (2s between identical reason awards)
    let now_ms = chrono::Utc::now().timestamp_millis();
    let event_ms = match event_ms_override {
        Some(ts) if ts > 0 && ts <= now_ms + 60_000 => ts,
        _ => now_ms,
    };
    let cooldown_key = (user_id.to_string(), reason.clone());
    let prev_ms = cooldown_map().get(&cooldown_key).map(|v| *v);
    if !check_cooldown_ms(prev_ms, event_ms, EARN_COOLDOWN_MS) {
        return Err(AppError::rate_limited(
            "Bạn nhận thưởng quá nhanh. Vui lòng chờ vài giây rồi thử lại.",
        ));
    }

    // 4. Cap checks (lifetime vs daily)
    let today = wallet.daily_caps_date.clone();
    let chapter_id = req
        .metadata
        .get("chapter_id")
        .and_then(|v| v.as_str())
        .map(clean_id_field)
        .filter(|s| !s.is_empty());

    if is_lifetime_cap {
        if let Some(ref mid) = milestone_id {
            if wallet.claimed_milestones.iter().any(|m| m == mid) {
                return Ok(EarnResponse {
                    awarded: 0,
                    awarded_mld: 0,
                    balance: wallet.balance,
                    mld_balance: wallet.mld_balance,
                    total_earned: wallet.total_earned,
                    duplicate: true,
                    diminishing_factor: 1.0,
                    daily_cap_reached: false,
                    daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - wallet.daily_mlc_earned).max(0),
                    streak_multiplier: 1.0,
                    ledger_entry: None,
                });
            }
            if wallet.claimed_milestones.len() >= max_cap as usize {
                return Err(AppError::validation(
                    "CAP_REACHED",
                    "Bạn đã đạt giới hạn tối đa mốc thành tích.",
                ));
            }
        } else {
            if reason == "handbook_chapter_read" {
                if let Some(ref ch_id) = chapter_id {
                    let already_rewarded_chapter = ledger_col
                        .find_one(doc! {
                            "user_id": user_id,
                            "reason": "handbook_chapter_read",
                            "metadata.chapter_id": ch_id,
                            "amount": { "$gt": 0_i64 },
                        })
                        .await?
                        .is_some();
                    if already_rewarded_chapter {
                        return Ok(EarnResponse {
                            awarded: 0,
                            awarded_mld: 0,
                            balance: wallet.balance,
                            mld_balance: wallet.mld_balance,
                            total_earned: wallet.total_earned,
                            duplicate: true,
                            diminishing_factor: 1.0,
                            daily_cap_reached: false,
                            daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - wallet.daily_mlc_earned).max(0),
                            streak_multiplier: 1.0,
                            ledger_entry: None,
                        });
                    }
                }
            }

            let prior_count = ledger_col
                .count_documents(doc! {
                    "user_id": user_id,
                    "reason": &reason,
                    "amount": { "$gt": 0_i64 },
                })
                .await?;
            if prior_count >= max_cap as u64 {
                return Err(AppError::validation(
                    "CAP_REACHED",
                    "Bạn đã đạt giới hạn nhận thưởng cho mục này.",
                ));
            }
        }
    } else {
        let used_today = wallet.daily_caps_used.get(&reason).copied().unwrap_or(0);
        if used_today >= max_cap {
            return Err(AppError::validation(
                "DAILY_CAP_REACHED",
                "Bạn đã đạt giới hạn nhận MetaLearn Coin hôm nay cho hoạt động này.",
            ));
        }
    }

    // 5. Insert ledger entry first — unique index (user_id, idempotency_key) acts as atomic lock!
    let now = now_iso();
    let mut entry = CoinLedgerEntry {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        idempotency_key: idempotency_key.clone(),
        reason: reason.clone(),
        amount: awarded,
        balance_after: wallet.balance.saturating_add(awarded),
        metadata: req.metadata.clone(),
        created_at: now.clone(),
        created_at_ms: now_ms,
    };

    if let Err(err) = ledger_col.insert_one(&entry).await {
        if is_duplicate_key_error(&err) {
            let existing = ledger_col
                .find_one(doc! {
                    "user_id": user_id,
                    "idempotency_key": &idempotency_key,
                })
                .await?;
            let current = get_or_init_wallet(db, user_id).await?;
            return Ok(EarnResponse {
                awarded: 0,
                awarded_mld: 0,
                balance: current.balance,
                mld_balance: current.mld_balance,
                total_earned: current.total_earned,
                duplicate: true,
                diminishing_factor: 1.0,
                daily_cap_reached: false,
                daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - current.daily_mlc_earned).max(0),
                streak_multiplier: 1.0,
                ledger_entry: existing,
            });
        }
        return Err(AppError::from(err));
    }

    // Race-safe post-insert verification for lifetime caps (prevents concurrent multi-key bypass)
    if is_lifetime_cap && milestone_id.is_none() {
        let after_count = ledger_col
            .count_documents(doc! {
                "user_id": user_id,
                "reason": &reason,
                "amount": { "$gt": 0_i64 },
            })
            .await?;
        if after_count > max_cap as u64 {
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            return Err(AppError::validation(
                "CAP_REACHED",
                "Bạn đã đạt giới hạn nhận thưởng cho mục này.",
            ));
        }
    }

    // 6. Atomic conditional wallet update
    let cap_field = format!("daily_caps_used.{reason}");
    let mut filter = doc! { "user_id": user_id };
    if !is_lifetime_cap {
        filter.insert("daily_caps_date", &today);
        filter.insert(
            "$or",
            vec![
                doc! { &cap_field: { "$exists": false } },
                doc! { &cap_field: { "$lt": max_cap as i64 } },
            ],
        );
    }
    if let Some(ref mid) = milestone_id {
        filter.insert("claimed_milestones", doc! { "$ne": mid });
    }

    let mut inc_doc = doc! {
        "balance": awarded,
        "total_earned": awarded,
        "version": 1_i64,
    };
    if awarded_mld > 0 {
        inc_doc.insert("mld_balance", awarded_mld);
        inc_doc.insert("mld_total_earned", awarded_mld);
    }
    if is_repeatable {
        inc_doc.insert("daily_mlc_earned", awarded);
    }
    if let Some(ref target_k) = dim_target_key {
        inc_doc.insert(format!("daily_target_counts.{target_k}"), 1_i32);
    }
    if !is_lifetime_cap {
        inc_doc.insert(&cap_field, 1_i32);
    }

    let mut set_doc = doc! {
        "updated_at": &now,
        "updated_at_ms": now_ms,
    };
    if reason == "onboarding_complete" {
        set_doc.insert("onboarding_completed_v1", true);
    }

    let mut add_to_set = doc! {};
    if let Some(ref mid) = milestone_id {
        add_to_set.insert("claimed_milestones", mid);
    }
    if matches!(
        reason.as_str(),
        "handbook_chapter_first" | "handbook_chapter_read"
    ) {
        if let Some(ref ch_id) = chapter_id {
            add_to_set.insert("read_handbook_chapters", ch_id);
        }
    }

    let mut update_doc = doc! {
        "$inc": inc_doc,
        "$set": set_doc,
    };
    if !add_to_set.is_empty() {
        update_doc.insert("$addToSet", add_to_set);
    }

    let updated = wallets_col
        .find_one_and_update(filter, update_doc)
        .return_document(ReturnDocument::After)
        .await;

    let updated_wallet = match updated {
        Ok(Some(w)) => w,
        Ok(None) => {
            // Compensation: remove uncommitted ledger entry
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            if milestone_id.is_some() {
                let current = get_or_init_wallet(db, user_id).await?;
                return Ok(EarnResponse {
                    awarded: 0,
                    awarded_mld: 0,
                    balance: current.balance,
                    mld_balance: current.mld_balance,
                    total_earned: current.total_earned,
                    duplicate: true,
                    diminishing_factor: 1.0,
                    daily_cap_reached: false,
                    daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - current.daily_mlc_earned).max(0),
                    streak_multiplier: 1.0,
                    ledger_entry: None,
                });
            }
            return Err(AppError::validation(
                "DAILY_CAP_REACHED",
                "Bạn đã đạt giới hạn nhận MetaLearn Coin hôm nay cho hoạt động này.",
            ));
        }
        Err(e) => {
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            return Err(AppError::from(e));
        }
    };

    if updated_wallet.balance != entry.balance_after {
        entry.balance_after = updated_wallet.balance;
        let _ = ledger_col
            .update_one(
                doc! { "id": &entry.id },
                doc! { "$set": { "balance_after": updated_wallet.balance } },
            )
            .await;
    }

    // Record in authoritative `reward_ledger` with unique idempotency_key
    let reward_doc = RewardLedgerDoc {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        idempotency_key: format!("earn:{user_id}:{idempotency_key}"),
        currency: if awarded_mld > 0 {
            "DUAL".to_string()
        } else {
            "MLC".to_string()
        },
        delta_mlc: awarded,
        delta_mld: awarded_mld,
        delta_exp: 0,
        balance_mlc_after: updated_wallet.balance,
        balance_mld_after: updated_wallet.mld_balance,
        reason: reason.clone(),
        flow_type: "faucet".to_string(),
        diminishing_factor,
        metadata: req.metadata.clone(),
        created_at: now.clone(),
        created_at_ms: now_ms,
    };
    let _ = reward_ledger_col.insert_one(&reward_doc).await;

    // Record successful award timestamp for anti-spam cooldown (keep map bounded)
    let map = cooldown_map();
    if map.len() > 8192 {
        map.clear();
    }
    map.insert(cooldown_key, event_ms);

    Ok(EarnResponse {
        awarded,
        awarded_mld,
        balance: updated_wallet.balance,
        mld_balance: updated_wallet.mld_balance,
        total_earned: updated_wallet.total_earned,
        duplicate: false,
        diminishing_factor,
        daily_cap_reached: capped_by_daily,
        daily_mlc_remaining: (DAILY_REPEATABLE_MLC_CAP - updated_wallet.daily_mlc_earned).max(0),
        streak_multiplier,
        ledger_entry: Some(entry),
    })
}

async fn process_checkin(db: &Database, user_id: &str) -> AppResult<CheckinResponse> {
    let wallet = get_or_init_wallet(db, user_id).await?;
    let today = today_utc7();
    let (next_streak, already_checked_in) =
        compute_next_streak(wallet.last_checkin_date.as_deref(), wallet.daily_streak, &today);

    if already_checked_in {
        return Ok(CheckinResponse {
            awarded: 0,
            awarded_mld: 0,
            balance: wallet.balance,
            mld_balance: wallet.mld_balance,
            daily_streak: wallet.daily_streak.max(1),
            streak_multiplier: compute_streak_multiplier(wallet.daily_streak.max(1)),
            already_checked_in: true,
            checkin_date: today,
        });
    }

    let mult = compute_streak_multiplier(next_streak);
    let awarded = (DAILY_CHECKIN_BASE_MLC * mult).round() as i64;
    let awarded_mld = mld_for_streak_milestone(next_streak);
    let idempotency_key = format!("checkin:{today}");
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let ledger_col = db.col::<CoinLedgerEntry>("coin_ledger");
    let reward_ledger_col = db.col::<RewardLedgerDoc>("reward_ledger");
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");

    let mut entry = CoinLedgerEntry {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        idempotency_key: idempotency_key.clone(),
        reason: "daily_checkin".to_string(),
        amount: awarded,
        balance_after: wallet.balance.saturating_add(awarded),
        metadata: json!({
            "checkin_date": &today,
            "daily_streak": next_streak,
            "streak_multiplier": mult,
            "awarded_mld": awarded_mld,
        }),
        created_at: now.clone(),
        created_at_ms: now_ms,
    };

    if let Err(err) = ledger_col.insert_one(&entry).await {
        if is_duplicate_key_error(&err) {
            let current = get_or_init_wallet(db, user_id).await?;
            return Ok(CheckinResponse {
                awarded: 0,
                awarded_mld: 0,
                balance: current.balance,
                mld_balance: current.mld_balance,
                daily_streak: current.daily_streak.max(1),
                streak_multiplier: compute_streak_multiplier(current.daily_streak.max(1)),
                already_checked_in: true,
                checkin_date: today,
            });
        }
        return Err(AppError::from(err));
    }

    let mut checkin_inc = doc! {
        "balance": awarded,
        "total_earned": awarded,
        "version": 1_i64,
        "daily_caps_used.daily_checkin": 1_i32,
    };
    if awarded_mld > 0 {
        checkin_inc.insert("mld_balance", awarded_mld);
        checkin_inc.insert("mld_total_earned", awarded_mld);
    }

    let updated = wallets_col
        .find_one_and_update(
            doc! {
                "user_id": user_id,
                "last_checkin_date": { "$ne": &today },
            },
            doc! {
                "$inc": checkin_inc,
                "$set": {
                    "daily_streak": next_streak as i64,
                    "last_checkin_date": &today,
                    "daily_caps_date": &today,
                    "updated_at": &now,
                    "updated_at_ms": now_ms,
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await;

    let updated_wallet = match updated {
        Ok(Some(w)) => w,
        Ok(None) => {
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            let current = get_or_init_wallet(db, user_id).await?;
            return Ok(CheckinResponse {
                awarded: 0,
                awarded_mld: 0,
                balance: current.balance,
                mld_balance: current.mld_balance,
                daily_streak: current.daily_streak.max(1),
                streak_multiplier: compute_streak_multiplier(current.daily_streak.max(1)),
                already_checked_in: true,
                checkin_date: today,
            });
        }
        Err(e) => {
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            return Err(AppError::from(e));
        }
    };

    if updated_wallet.balance != entry.balance_after {
        entry.balance_after = updated_wallet.balance;
        let _ = ledger_col
            .update_one(
                doc! { "id": &entry.id },
                doc! { "$set": { "balance_after": updated_wallet.balance } },
            )
            .await;
    }

    let _ = reward_ledger_col
        .insert_one(RewardLedgerDoc {
            id: Uuid::new_v4().to_string(),
            user_id: user_id.to_string(),
            idempotency_key: format!("checkin:{user_id}:{today}"),
            currency: if awarded_mld > 0 {
                "DUAL".to_string()
            } else {
                "MLC".to_string()
            },
            delta_mlc: awarded,
            delta_mld: awarded_mld,
            delta_exp: 0,
            balance_mlc_after: updated_wallet.balance,
            balance_mld_after: updated_wallet.mld_balance,
            reason: "daily_checkin".to_string(),
            flow_type: "faucet".to_string(),
            diminishing_factor: 1.0,
            metadata: entry.metadata.clone(),
            created_at: now,
            created_at_ms: now_ms,
        })
        .await;

    Ok(CheckinResponse {
        awarded,
        awarded_mld,
        balance: updated_wallet.balance,
        mld_balance: updated_wallet.mld_balance,
        daily_streak: next_streak,
        streak_multiplier: mult,
        already_checked_in: false,
        checkin_date: today,
    })
}

async fn process_purchase(
    db: &Database,
    user_id: &str,
    req: &PurchaseRequest,
) -> AppResult<PurchaseResponse> {
    let idempotency_key = validate_idempotency_key(&req.idempotency_key)?;
    let wallet = get_or_init_wallet(db, user_id).await?;
    let ledger_col = db.col::<CoinLedgerEntry>("coin_ledger");
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");

    // 1. Idempotency check
    if let Some(existing) = ledger_col
        .find_one(doc! {
            "user_id": user_id,
            "idempotency_key": &idempotency_key,
        })
        .await?
    {
        return Ok(PurchaseResponse {
            purchased: false,
            balance: wallet.balance,
            owned_items: wallet.owned_items,
            duplicate: true,
            already_owned: true,
            ledger_entry: Some(existing),
        });
    }

    // 2. Validate item, category, authoritative catalog price, ownership, and balance
    let (item_keys, authoritative_price) =
        match validate_purchase(&wallet, &req.item_id, &req.category, req.price)? {
            PurchaseValidation::AlreadyOwned => {
                return Ok(PurchaseResponse {
                    purchased: false,
                    balance: wallet.balance,
                    owned_items: wallet.owned_items,
                    duplicate: true,
                    already_owned: true,
                    ledger_entry: None,
                });
            }
            PurchaseValidation::InsufficientCoins { balance, price } => {
                return Err(AppError::validation(
                    "INSUFFICIENT_COINS",
                    format!(
                        "Số dư MetaLearn Coin không đủ (cần {price} MLC, hiện có {balance} MLC)."
                    ),
                ));
            }
            PurchaseValidation::Proceed {
                item_keys,
                authoritative_price,
            } => (item_keys, authoritative_price),
        };

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let clean_item = req.item_id.trim().to_string();
    let clean_cat = req.category.trim().to_ascii_lowercase();

    // 3. Reserve idempotency_key in ledger first (always using server-side authoritative_price!)
    let mut entry = CoinLedgerEntry {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        idempotency_key: idempotency_key.clone(),
        reason: "shop_purchase".to_string(),
        amount: -authoritative_price,
        balance_after: wallet.balance.saturating_sub(authoritative_price),
        metadata: json!({
            "item_id": &clean_item,
            "category": &clean_cat,
            "price": authoritative_price,
            "item_keys": &item_keys,
        }),
        created_at: now.clone(),
        created_at_ms: now_ms,
    };

    if let Err(err) = ledger_col.insert_one(&entry).await {
        if is_duplicate_key_error(&err) {
            let existing = ledger_col
                .find_one(doc! {
                    "user_id": user_id,
                    "idempotency_key": &idempotency_key,
                })
                .await?;
            let current = get_or_init_wallet(db, user_id).await?;
            return Ok(PurchaseResponse {
                purchased: false,
                balance: current.balance,
                owned_items: current.owned_items,
                duplicate: true,
                already_owned: true,
                ledger_entry: existing,
            });
        }
        return Err(AppError::from(err));
    }

    // 4. Atomic conditional deduction + ownership add (guarantees balance never goes negative!)
    let updated = wallets_col
        .find_one_and_update(
            doc! {
                "user_id": user_id,
                "balance": { "$gte": authoritative_price },
                "owned_items": { "$nin": &item_keys },
            },
            doc! {
                "$inc": {
                    "balance": -authoritative_price,
                    "version": 1_i64,
                },
                "$addToSet": {
                    "owned_items": { "$each": &item_keys },
                },
                "$set": {
                    "updated_at": &now,
                    "updated_at_ms": now_ms,
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await;

    let updated_wallet = match updated {
        Ok(Some(w)) => w,
        Ok(None) => {
            // Compensate ledger reservation
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            let current = get_or_init_wallet(db, user_id).await?;
            let now_owned = item_keys
                .iter()
                .any(|k| current.owned_items.iter().any(|o| o == k));
            if now_owned {
                return Ok(PurchaseResponse {
                    purchased: false,
                    balance: current.balance,
                    owned_items: current.owned_items,
                    duplicate: true,
                    already_owned: true,
                    ledger_entry: None,
                });
            }
            return Err(AppError::validation(
                "INSUFFICIENT_COINS",
                format!(
                    "Số dư MetaLearn Coin không đủ (cần {} MLC, hiện có {} MLC).",
                    authoritative_price, current.balance
                ),
            ));
        }
        Err(e) => {
            let _ = ledger_col.delete_one(doc! { "id": &entry.id }).await;
            return Err(AppError::from(e));
        }
    };

    if updated_wallet.balance != entry.balance_after {
        entry.balance_after = updated_wallet.balance;
        let _ = ledger_col
            .update_one(
                doc! { "id": &entry.id },
                doc! { "$set": { "balance_after": updated_wallet.balance } },
            )
            .await;
    }

    let _ = db
        .col::<RewardLedgerDoc>("reward_ledger")
        .insert_one(RewardLedgerDoc {
            id: Uuid::new_v4().to_string(),
            user_id: user_id.to_string(),
            idempotency_key: format!("purchase:{user_id}:{idempotency_key}"),
            currency: "MLC".to_string(),
            delta_mlc: -authoritative_price,
            delta_mld: 0,
            delta_exp: 0,
            balance_mlc_after: updated_wallet.balance,
            balance_mld_after: updated_wallet.mld_balance,
            reason: "shop_purchase".to_string(),
            flow_type: "sink".to_string(),
            diminishing_factor: 1.0,
            metadata: entry.metadata.clone(),
            created_at: now,
            created_at_ms: now_ms,
        })
        .await;

    Ok(PurchaseResponse {
        purchased: true,
        balance: updated_wallet.balance,
        owned_items: updated_wallet.owned_items,
        duplicate: false,
        already_owned: false,
        ledger_entry: Some(entry),
    })
}

async fn process_equip(
    db: &Database,
    user_id: &str,
    req: EquipRequest,
    is_explicit_online: bool,
    active_overrides: &[ShopItemOverrideDoc],
) -> AppResult<EquipResponse> {
    let wallet = get_or_init_wallet(db, user_id).await?;
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");

    // Validate custom_avatar_url override up front so bad payloads are always rejected
    let custom_avatar_override = match req.custom_avatar_url {
        Some(Some(ref url)) => Some(validate_custom_avatar_url(url)?),
        Some(None) => Some(None),
        None => None,
    };

    let sanitized_equipped = match req.equipped {
        Some(ref eq) => {
            let mut clean = sanitize_equipped_loadout(eq)?;
            if let Some(ref avatar_opt) = custom_avatar_override {
                clean.custom_avatar_url = avatar_opt.clone();
            }
            validate_loadout_ownership(&wallet, &clean)?;
            Some(clean)
        }
        None => custom_avatar_override.map(|avatar_opt| {
            let mut clean = wallet.equipped.clone();
            clean.custom_avatar_url = avatar_opt;
            clean
        }),
    };

    let sanitized_presets = match req.presets {
        Some(presets) => {
            let clean_presets = sanitize_presets(presets)?;
            for preset in &clean_presets {
                validate_loadout_ownership(&wallet, &preset.equipped)?;
            }
            Some(clean_presets)
        }
        None => None,
    };

    let sanitized_exam_loadout = match req.equipped_exam_loadout {
        Some(ref patch) if patch.has_any() => {
            Some(validate_exam_loadout_ownership_with_overrides(&wallet, patch, active_overrides)?)
        }
        _ => None,
    };

    let apply_lww = should_apply_equip_update_with_mode(
        wallet.updated_at_ms,
        req.updated_at_ms,
        is_explicit_online,
    );

    // Monotonic progress fields always merge safely (never regress onboarding or lose read chapters)
    let next_onboarding =
        wallet.onboarding_completed_v1 || req.onboarding_completed_v1.unwrap_or(false);
    let onboarding_changed = next_onboarding != wallet.onboarding_completed_v1;

    let merged_chapters = req
        .read_handbook_chapters
        .as_deref()
        .map(|inc| merge_handbook_chapters(&wallet.read_handbook_chapters, inc));
    let chapters_changed = merged_chapters
        .as_ref()
        .map(|m| m != &wallet.read_handbook_chapters)
        .unwrap_or(false);

    if !apply_lww && !onboarding_changed && !chapters_changed {
        let canonical = wallet.exam_equipped.to_canonical();
        return Ok(EquipResponse {
            ok: true,
            applied: false,
            conflict_resolved: true,
            wallet,
            equipped_exam_loadout: canonical,
        });
    }

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let stored_updated_ms = now_ms.max(wallet.updated_at_ms);

    let mut set_doc = doc! {
        "updated_at": &now,
        "updated_at_ms": stored_updated_ms,
    };

    if apply_lww {
        // Guard against accidental blank loadout wipe (root cause hardening!)
        let incoming_is_blank = sanitized_equipped
            .as_ref()
            .map(|eq| collect_equipped_ids(eq).is_empty() && eq.custom_avatar_url.is_none())
            .unwrap_or(false);
        let server_has_loadout =
            !collect_equipped_ids(&wallet.equipped).is_empty() || wallet.equipped.custom_avatar_url.is_some();
        let explicit_clear = req.explicit_clear.unwrap_or(false);

        if server_has_loadout && (sanitized_equipped.is_some() || sanitized_presets.is_some()) {
            let db_bg = db.clone();
            let uid_bg = user_id.to_string();
            tokio::spawn(async move {
                let _ = capture_profile_snapshot(&db_bg, &uid_bg, "equip_change", Some(uid_bg.clone())).await;
            });
        }

        if let Some(eq) = sanitized_equipped {
            if !(incoming_is_blank && server_has_loadout && !explicit_clear) {
                set_doc.insert(
                    "equipped",
                    to_bson(&eq)
                        .map_err(|_| AppError::internal("Không thể mã hóa cấu hình trang bị."))?,
                );
            }
        }
        if let Some(ex_eq) = sanitized_exam_loadout {
            set_doc.insert(
                "exam_equipped",
                to_bson(&ex_eq)
                    .map_err(|_| AppError::internal("Không thể mã hóa cấu hình phòng thi."))?,
            );
        }
        if let Some(presets) = sanitized_presets {
            if !(presets.is_empty() && !wallet.presets.is_empty() && !explicit_clear) {
                set_doc.insert(
                    "presets",
                    to_bson(&presets)
                        .map_err(|_| AppError::internal("Không thể mã hóa danh sách bộ phối."))?,
                );
            }
        }
    }

    if onboarding_changed {
        set_doc.insert("onboarding_completed_v1", true);
    }
    if let Some(chapters) = merged_chapters {
        if chapters_changed {
            set_doc.insert("read_handbook_chapters", chapters);
        }
    }

    let updated_wallet = wallets_col
        .find_one_and_update(
            doc! { "user_id": user_id },
            doc! {
                "$set": set_doc,
                "$inc": { "version": 1_i64 },
            },
        )
        .return_document(ReturnDocument::After)
        .await
        .map_err(|e| AppError::db_op_full("/api/economy/equip", "user_wallets", "find_one_and_update", e))?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví MetaLearn Coin."))?;

    let canonical = updated_wallet.exam_equipped.to_canonical();
    Ok(EquipResponse {
        ok: true,
        applied: apply_lww,
        conflict_resolved: !apply_lww,
        wallet: updated_wallet,
        equipped_exam_loadout: canonical,
    })
}

// =========================================================================
// HTTP ROUTE HANDLERS (8 CANONICAL /api/economy/* ENDPOINTS)
// =========================================================================

/// `GET /api/economy/catalog` — Authoritative server-side shop & theme catalog (1,080 items, Moka cached + ETag 304).
/// Per-user `status` filters (`owned|unowned|equipped`) bypass public cache and emit `private, no-cache`.
pub async fn get_catalog(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: HeaderMap,
    Query(q): Query<CatalogQuery>,
) -> AppResult<Response> {
    let status_norm = q
        .status
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let is_personalized = matches!(
        status_norm.as_deref(),
        Some("owned") | Some("unowned") | Some("equipped")
    );

    if is_personalized {
        let (owned_items, equipped_ids) = if let Some(ref user) = opt_auth.0 {
            let db = state.db.get().await?;
            let wallet = get_or_init_wallet(&db, &user.id).await?;
            let eq = collect_equipped_ids(&wallet.equipped);
            (wallet.owned_items, eq)
        } else {
            (Vec::new(), HashSet::new())
        };
        let payload = catalog_registry::build_catalog_payload_filtered(&CatalogFilterOptions {
            tab: None,
            shop_section: None,
            mega_group: q.mega_group.as_deref(),
            category: q.category.as_deref(),
            rarity: q.rarity.as_deref(),
            style: q.style.as_deref(),
            status: status_norm.as_deref(),
            currency: q.currency.as_deref(),
            query: q.q.as_deref(),
            sort: q.sort.as_deref(),
            page: q.page,
            limit: q.limit,
            owned_items: Some(&owned_items),
            equipped_ids: Some(&equipped_ids),
            limited_stocks: None,
        });
        return Ok(json_response_with_etag(
            &headers,
            &payload,
            CachePolicy::PRIVATE_REVALIDATE,
            Some("BYPASS"),
        ));
    }

    let mg_key = q
        .mega_group
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let cat_key = q
        .category
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "all".to_string());
    let rarity_key = q
        .rarity
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let style_key = q
        .style
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let q_key = q
        .q
        .as_deref()
        .map(crate::matching::normalize_vn)
        .unwrap_or_default();
    let sort_key = q
        .sort
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let cur_key = q
        .currency
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let cache_key = format!(
        "v6cat|mg={mg_key}|c={cat_key}|r={rarity_key}|st={style_key}|cur={cur_key}|q={q_key}|s={sort_key}|p={:?}|l={:?}",
        q.page, q.limit
    );
    let (payload, hit) = if let Some(cached) = state.cache.shop_catalog.get(&cache_key).await {
        state.cache.record_hit();
        (cached, true)
    } else {
        state.cache.record_miss();
        let built = catalog_registry::build_catalog_payload_filtered(&CatalogFilterOptions {
            tab: None,
            shop_section: None,
            mega_group: q.mega_group.as_deref(),
            category: q.category.as_deref(),
            rarity: q.rarity.as_deref(),
            style: q.style.as_deref(),
            status: None,
            currency: q.currency.as_deref(),
            query: q.q.as_deref(),
            sort: q.sort.as_deref(),
            page: q.page,
            limit: q.limit,
            owned_items: None,
            equipped_ids: None,
            limited_stocks: None,
        });
        state.cache.shop_catalog.insert(cache_key, built.clone()).await;
        (built, false)
    };
    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PUBLIC_CATALOG,
        Some(if hit { "HIT" } else { "MISS" }),
    ))
}

fn collect_equipped_ids(eq: &EquippedLoadout) -> HashSet<String> {
    let mut set = HashSet::new();
    for s in [
        &eq.title,
        &eq.badge,
        &eq.ui_effect,
        &eq.sound_pack,
        &eq.background,
        &eq.task_effect,
        &eq.cursor_trail,
        &eq.click_effect,
        &eq.avatar,
        &eq.avatar_frame,
        &eq.theme,
        &eq.animated_theme,
        &eq.banner,
        &eq.chat_bubble,
        &eq.pet_id,
        &eq.bgm_pack,
        &eq.voice_pack,
    ] {
        if !s.trim().is_empty() {
            set.insert(s.trim().to_string());
        }
    }
    for st in &eq.stickers {
        if !st.trim().is_empty() {
            set.insert(st.trim().to_string());
        }
    }
    set
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpsertPresetRequest {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub equipped: Option<EquippedLoadout>,
}

/// Computes effective preset slot capacity (3 free default; unlockable up to 5 with MLD;
/// preserves backward compatibility if an existing user already owns 4 or 5 presets).
pub fn effective_max_preset_slots(wallet: &UserWalletDoc) -> usize {
    (wallet.max_preset_slots as usize)
        .max(3)
        .max(wallet.presets.len())
        .min(MAX_NEW_PRESETS)
}

/// MLD cost to unlock the next Loadout Preset Slot (`3 -> 4`: 45 MLD, `4 -> 5`: 95 MLD).
pub fn preset_slot_unlock_cost_mld(current_max_slots: usize) -> AppResult<(usize, i64)> {
    match current_max_slots.max(3) {
        3 => Ok((4, 45)),
        4 => Ok((5, 95)),
        _ => Err(AppError::validation(
            "MAX_PRESET_SLOTS_UNLOCKED",
            "Bạn đã mở khóa tối đa 5 vị trí Bộ trang bị nhanh.",
        )),
    }
}

/// `GET /api/economy/presets`
pub async fn list_presets(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let legacy_count = wallet.presets.len();
    let max_slots = effective_max_preset_slots(&wallet);
    let next_unlock_cost_mld = preset_slot_unlock_cost_mld(max_slots).ok().map(|(_, c)| c);
    Ok(Json(json!({
        "presets": wallet.presets,
        "max_presets": max_slots,
        "maxPresets": max_slots,
        "hard_cap_presets": MAX_NEW_PRESETS,
        "next_unlock_cost_mld": next_unlock_cost_mld,
        "legacy_count": legacy_count,
    })))
}

/// `POST /api/economy/presets/unlock-slot` — Atomic MLD Sink to expand Loadout Preset Slots (3 -> 4: 45 MLD, 4 -> 5: 95 MLD).
pub async fn unlock_preset_slot(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let current_slots = effective_max_preset_slots(&wallet);
    let (next_slots, cost_mld) = preset_slot_unlock_cost_mld(current_slots)?;

    if wallet.mld_balance < cost_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức không đủ để mở khóa vị trí thứ {next_slots} (cần {cost_mld} MLD, hiện có {} MLD).",
                wallet.mld_balance
            ),
        ));
    }

    let idemp = format!("preset_slot_unlock:{}:s{}", auth.user.id, next_slots);
    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "preset_slot_unlock".to_string(),
            delta_mld: -cost_mld,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "from_slots": current_slots,
                "to_slots": next_slots,
                "title_vi": format!("Mở khóa vị trí Bộ trang bị nhanh thứ {next_slots}"),
            }),
            ..Default::default()
        },
    )
    .await?;

    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "max_preset_slots": next_slots as i64,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .unwrap_or(outcome.wallet);

    state.cache.put_wallet_hot(&updated).await;
    if !outcome.duplicate {
        state.cache.invalidate_admin_caches().await;
        state.realtime.push_user(
            &auth.user.id,
            crate::realtime::RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&updated, "preset_slot_unlock", &[]),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "max_presets": effective_max_preset_slots(&updated),
        "maxPresets": effective_max_preset_slots(&updated),
        "cost_mld": if outcome.duplicate { 0 } else { cost_mld },
        "mld_balance": updated.mld_balance,
        "wallet": updated,
    })))
}

/// `POST /api/economy/presets` — Save current (or provided) loadout as a named preset (cap `effective_max_preset_slots`).
pub async fn create_preset(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UpsertPresetRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let max_slots = effective_max_preset_slots(&wallet);
    if wallet.presets.len() >= max_slots {
        let hint = if max_slots < MAX_NEW_PRESETS {
            format!("Bạn đang có {max_slots}/{MAX_NEW_PRESETS} vị trí Bộ trang bị. Hãy mở thêm vị trí bằng MLD hoặc xóa bớt bộ cũ.")
        } else {
            format!("Bạn chỉ có thể lưu tối đa {MAX_NEW_PRESETS} bộ phối. Hãy cập nhật hoặc xóa bớt một bộ cũ.")
        };
        return Err(AppError::validation("MAX_PRESETS_REACHED", hint));
    }
    let clean_eq = sanitize_equipped_loadout(req.equipped.as_ref().unwrap_or(&wallet.equipped))?;
    validate_loadout_ownership(&wallet, &clean_eq)?;
    let name: String = req
        .name
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(80)
        .collect();
    let preset = LoadoutPreset {
        id: Uuid::new_v4().to_string(),
        name: if name.is_empty() {
            format!("Bộ phối #{}", wallet.presets.len() + 1)
        } else {
            name
        },
        equipped: clean_eq,
        created_at: now_iso(),
    };
    let bson_preset = to_bson(&preset)
        .map_err(|_| AppError::internal("Không thể mã hóa bộ phối."))?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$push": { "presets": bson_preset },
                "$set": { "updated_at": now_iso(), "updated_at_ms": now_ms },
                "$inc": { "version": 1_i64 },
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví."))?;

    Ok(Json(json!({
        "ok": true,
        "preset": preset,
        "presets": updated.presets,
        "max_presets": effective_max_preset_slots(&updated),
    })))
}

/// `PUT /api/economy/presets/{id}` — Rename or overwrite an existing loadout preset.
pub async fn update_preset(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(preset_id): Path<String>,
    Json(req): Json<UpsertPresetRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let mut wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let Some(pos) = wallet.presets.iter().position(|p| p.id == preset_id.trim()) else {
        return Err(AppError::not_found("Không tìm thấy bộ phối này."));
    };
    if let Some(ref incoming_eq) = req.equipped {
        let clean_eq = sanitize_equipped_loadout(incoming_eq)?;
        validate_loadout_ownership(&wallet, &clean_eq)?;
        wallet.presets[pos].equipped = clean_eq;
    }
    let name: String = req
        .name
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(80)
        .collect();
    if !name.is_empty() {
        wallet.presets[pos].name = name;
    }
    let saved = wallet.presets[pos].clone();
    let bson_presets = to_bson(&wallet.presets)
        .map_err(|_| AppError::internal("Không thể mã hóa danh sách bộ phối."))?;
    db.col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "presets": bson_presets,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                },
                "$inc": { "version": 1_i64 },
            },
        )
        .await?;

    Ok(Json(json!({
        "ok": true,
        "preset": saved,
        "presets": wallet.presets,
    })))
}

/// `DELETE /api/economy/presets/{id}`
pub async fn delete_preset(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(preset_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let pid = preset_id.trim();
    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$pull": { "presets": { "id": pid } },
                "$set": {
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                },
                "$inc": { "version": 1_i64 },
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví."))?;

    Ok(Json(json!({
        "ok": true,
        "presets": updated.presets,
    })))
}

/// `POST /api/economy/presets/{id}/equip` — 1-click apply saved loadout preset.
pub async fn equip_preset_by_id(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(preset_id): Path<String>,
) -> AppResult<Json<EquipResponse>> {
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let preset = wallet
        .presets
        .iter()
        .find(|p| p.id == preset_id.trim())
        .ok_or_else(|| AppError::not_found("Không tìm thấy bộ phối này."))?
        .clone();
    validate_loadout_ownership(&wallet, &preset.equipped)?;
    let bson_eq = to_bson(&preset.equipped)
        .map_err(|_| AppError::internal("Không thể mã hóa cấu hình trang bị."))?;
    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "equipped": bson_eq,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                },
                "$inc": { "version": 1_i64 },
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví."))?;

    let canonical = updated.exam_equipped.to_canonical();
    Ok(Json(EquipResponse {
        ok: true,
        applied: true,
        conflict_resolved: false,
        wallet: updated,
        equipped_exam_loadout: canonical,
    }))
}

#[derive(Serialize)]
struct WalletWithExamLoadoutResponse {
    #[serde(flatten)]
    wallet: UserWalletDoc,
    equipped_exam_loadout: CanonicalExamLoadout,
}

/// `GET /api/economy/wallet` (L1 Moka `wallet_hot_cache` write-through + Weak ETag + `private, no-cache`)
pub async fn get_wallet(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let equipped_exam_loadout = wallet.exam_equipped.to_canonical();
    let payload = WalletWithExamLoadoutResponse {
        wallet,
        equipped_exam_loadout,
    };
    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PRIVATE_REVALIDATE,
        None,
    ))
}

/// `POST /api/economy/earn`
pub async fn earn_coins(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<EarnRequest>,
) -> AppResult<Json<EarnResponse>> {
    let db = state.db.get().await?;
    let resp = process_earn(&db, &auth.user.id, &req, None).await?;
    if !resp.duplicate && resp.awarded > 0 {
        state.cache.wallet_hot_cache.invalidate(&auth.user.id).await;
        state.cache.invalidate_bootstrap(&auth.user.id).await;
    }
    Ok(Json(resp))
}

/// `POST /api/economy/checkin`
pub async fn daily_checkin(
    State(state): State<AppState>,
    auth: AuthUser,
    body: Bytes,
) -> AppResult<Json<CheckinResponse>> {
    if !body.is_empty() {
        let _req: CheckinRequest = serde_json::from_slice(&body).map_err(|_| {
            AppError::validation("INVALID_PAYLOAD", "Dữ liệu điểm danh không hợp lệ.")
        })?;
    }
    let db = state.db.get().await?;
    let resp = process_checkin(&db, &auth.user.id).await?;
    if !resp.already_checked_in {
        state.cache.wallet_hot_cache.invalidate(&auth.user.id).await;
        state.cache.invalidate_bootstrap(&auth.user.id).await;
        let _ = crate::routes::quests::record_quest_action(
            &db,
            &state.realtime,
            &auth.user.id,
            "checkin",
            1,
        )
        .await;
    }
    Ok(Json(resp))
}

/// `POST /api/economy/purchase` — Unified v7 atomic purchase handling MLC, MLD, direct MLD, and Limited stock decrement with rollback.
pub async fn purchase_item(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<PurchaseRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let unified = UnifiedShopPurchaseRequest {
        item_id: req.item_id,
        category: (!req.category.trim().is_empty()).then_some(req.category),
        price: Some(req.price),
        idempotency_key: (!req.idempotency_key.trim().is_empty()).then_some(req.idempotency_key),
        use_weekly_rotation: req.use_weekly_rotation,
        currency: None,
    };
    unified_shop_purchase(State(state), auth, Json(unified)).await
}

/// `PUT /api/economy/equip` — Explicit online equip (immune to client-vs-server clock skew!).
pub async fn equip_loadout(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<EquipRequest>,
) -> AppResult<Json<EquipResponse>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
    let resp = process_equip(&db, &auth.user.id, req, true, &overrides).await?;
    state.cache.invalidate_user(&auth.user.id).await;
    state.cache.put_wallet_hot(&resp.wallet).await;
    Ok(Json(resp))
}

/// `GET /api/economy/ledger?page=1&limit=25`
pub async fn list_ledger(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(q): Query<LedgerQuery>,
) -> AppResult<Json<LedgerListResponse>> {
    let db = state.db.get().await?;
    let col = db.col::<CoinLedgerEntry>("coin_ledger");

    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(25).clamp(1, 100);
    let skip = (page - 1) * limit;
    let filter = doc! { "user_id": &auth.user.id };

    let (total_res, cursor_res) = tokio::join!(
        col.count_documents(filter.clone()),
        col.find(filter)
            .sort(doc! { "created_at_ms": -1 })
            .skip(skip)
            .limit(limit as i64)
    );

    let items = cursor_res?.try_collect::<Vec<CoinLedgerEntry>>().await?;
    let total = total_res?;
    let total_pages = compute_total_pages(total, limit);
    let has_more = page < total_pages;
    Ok(Json(LedgerListResponse {
        items,
        total,
        page,
        limit,
        total_pages_camel: total_pages,
        total_pages,
        has_more_camel: has_more,
        has_more,
    }))
}

/// `POST /api/economy/sync-outbox`
pub async fn sync_outbox(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<SyncOutboxRequest>,
) -> AppResult<Json<SyncOutboxResponse>> {
    let db = state.db.get().await?;
    let user_id = &auth.user.id;

    let mut applied_ids = Vec::new();
    let mut skipped_ids = Vec::new();
    let mut errors = Vec::new();

    for mutation in req.mutations.into_iter().take(MAX_OUTBOX_BATCH) {
        let mut_id = mutation.id.trim().to_string();
        let kind = mutation.kind.trim().to_ascii_lowercase();

        if mut_id.is_empty() || mut_id.len() > MAX_IDEMPOTENCY_KEY_LEN {
            errors.push(OutboxMutationError {
                id: mut_id,
                kind,
                code: "INVALID_MUTATION_ID".to_string(),
                message: "Mã đồng bộ outbox không hợp lệ.".to_string(),
                item_id: None,
            });
            continue;
        }

        match kind.as_str() {
            "earn" => match serde_json::from_value::<EarnRequest>(mutation.payload) {
                Ok(mut earn_req) => {
                    if earn_req.idempotency_key.trim().is_empty() {
                        earn_req.idempotency_key = mut_id.clone();
                    }
                    let ev_ms = (mutation.created_at_ms > 0).then_some(mutation.created_at_ms);
                    match process_earn(&db, user_id, &earn_req, ev_ms).await {
                        Ok(res) => {
                            if res.duplicate || res.awarded == 0 {
                                skipped_ids.push(mut_id);
                            } else {
                                applied_ids.push(mut_id);
                            }
                        }
                        Err(err) => {
                            let (code, message, item_id) = app_error_parts(&err);
                            if matches!(code, "CAP_REACHED" | "DAILY_CAP_REACHED") {
                                skipped_ids.push(mut_id);
                            } else {
                                errors.push(OutboxMutationError {
                                    id: mut_id,
                                    kind,
                                    code: code.to_string(),
                                    message,
                                    item_id,
                                });
                            }
                        }
                    }
                }
                Err(_) => {
                    errors.push(OutboxMutationError {
                        id: mut_id,
                        kind,
                        code: "INVALID_PAYLOAD".to_string(),
                        message: "Payload earn trong outbox không đúng định dạng.".to_string(),
                        item_id: None,
                    });
                }
            },
            "checkin" => match process_checkin(&db, user_id).await {
                Ok(res) => {
                    if res.already_checked_in {
                        skipped_ids.push(mut_id);
                    } else {
                        let _ = crate::routes::quests::record_quest_action(
                            &db,
                            &state.realtime,
                            user_id,
                            "checkin",
                            1,
                        )
                        .await;
                        applied_ids.push(mut_id);
                    }
                }
                Err(err) => {
                    let (code, message, item_id) = app_error_parts(&err);
                    errors.push(OutboxMutationError {
                        id: mut_id,
                        kind,
                        code: code.to_string(),
                        message,
                        item_id,
                    });
                }
            },
            "purchase" => match serde_json::from_value::<PurchaseRequest>(mutation.payload) {
                Ok(mut purchase_req) => {
                    if purchase_req.idempotency_key.trim().is_empty() {
                        purchase_req.idempotency_key = mut_id.clone();
                    }
                    match process_purchase(&db, user_id, &purchase_req).await {
                        Ok(res) => {
                            if res.purchased {
                                applied_ids.push(mut_id);
                            } else {
                                skipped_ids.push(mut_id);
                            }
                        }
                        Err(err) => {
                            let (code, message, item_id) = app_error_parts(&err);
                            errors.push(OutboxMutationError {
                                id: mut_id,
                                kind,
                                code: code.to_string(),
                                message,
                                item_id,
                            });
                        }
                    }
                }
                Err(_) => {
                    errors.push(OutboxMutationError {
                        id: mut_id,
                        kind,
                        code: "INVALID_PAYLOAD".to_string(),
                        message: "Payload purchase trong outbox không đúng định dạng.".to_string(),
                        item_id: None,
                    });
                }
            },
            "equip" => match serde_json::from_value::<EquipRequest>(mutation.payload) {
                Ok(mut equip_req) => {
                    if equip_req.updated_at_ms.is_none() && mutation.created_at_ms > 0 {
                        equip_req.updated_at_ms = Some(mutation.created_at_ms);
                    }
                    match process_equip(&db, user_id, equip_req, false, &[]).await {
                        Ok(res) => {
                            if res.applied {
                                applied_ids.push(mut_id);
                            } else {
                                skipped_ids.push(mut_id);
                            }
                        }
                        Err(err) => {
                            let (code, message, item_id) = app_error_parts(&err);
                            errors.push(OutboxMutationError {
                                id: mut_id,
                                kind,
                                code: code.to_string(),
                                message,
                                item_id,
                            });
                        }
                    }
                }
                Err(_) => {
                    errors.push(OutboxMutationError {
                        id: mut_id,
                        kind,
                        code: "INVALID_PAYLOAD".to_string(),
                        message: "Payload equip trong outbox không đúng định dạng.".to_string(),
                        item_id: None,
                    });
                }
            },
            _ => {
                errors.push(OutboxMutationError {
                    id: mut_id,
                    kind,
                    code: "UNKNOWN_MUTATION_KIND".to_string(),
                    message: "Loại thao tác outbox không được hỗ trợ.".to_string(),
                    item_id: None,
                });
            }
        }
    }

    let wallet = get_or_init_wallet(&db, user_id).await?;
    sync_wallet_caches_after_mutation(&state, &wallet).await;
    Ok(Json(SyncOutboxResponse {
        applied_ids,
        skipped_ids,
        errors,
        wallet,
    }))
}

// =========================================================================
// v3.0 ULTRA PILLAR 3: ECONOMY TRANSPARENCY INFO, ROTATING SHOP & COSMETIC TIERS
// =========================================================================

/// `GET /api/economy/info` — Dual-Currency Transparency Modal data + personal `reward_ledger`.
pub async fn get_economy_info(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: HeaderMap,
) -> AppResult<Response> {
    let db = state.db.get().await?;
    let mut user_status = serde_json::Value::Null;
    let mut recent_ledger: Vec<RewardLedgerDoc> = Vec::new();

    if let Some(ref user) = opt_auth.0 {
        let wallet = get_or_init_wallet(&db, &user.id).await?;
        let remaining_mlc = (DAILY_REPEATABLE_MLC_CAP - wallet.daily_mlc_earned).max(0);
        user_status = json!({
            "mlc_balance": wallet.balance,
            "mld_balance": wallet.mld_balance,
            "total_earned_mlc": wallet.total_earned,
            "total_earned_mld": wallet.mld_total_earned,
            "daily_mlc_earned": wallet.daily_mlc_earned,
            "daily_mlc_cap": DAILY_REPEATABLE_MLC_CAP,
            "daily_mlc_remaining": remaining_mlc,
            "daily_streak": wallet.daily_streak,
            "streak_freezes": wallet.streak_freezes,
            "streak_shields_bought_this_month": wallet.streak_shields_bought_this_month,
            "streak_shields_monthly_cap": MAX_STREAK_SHIELDS_PER_MONTH,
            "arena_tickets": wallet.arena_tickets,
            "cosmetic_tiers": wallet.cosmetic_tiers,
        });
        if let Ok(cur) = db
            .col::<RewardLedgerDoc>("reward_ledger")
            .find(doc! { "user_id": &user.id })
            .sort(doc! { "created_at_ms": -1 })
            .limit(40)
            .await
        {
            recent_ledger = cur.try_collect::<Vec<_>>().await.unwrap_or_default();
        }
    }

    let payload = json!({
        "benchmark": MLC_VALUE_BENCHMARK_VI,
        "currencies": [
            {
                "code": "MLC",
                "name": "Xu Học tập (MetaLearn Coin)",
                "description": "Đồng tiền chính kiếm được từ nỗ lực học tập hằng ngày. 100 MLC tương đương 1 bài luyện tập/đề thi đạt chuẩn hoặc 1 phiên học tập trung 25 phút.",
                "daily_cap": DAILY_REPEATABLE_MLC_CAP,
                "sources": [
                    { "label": "Điểm danh hằng ngày (nhân chuỗi ×1.0 → ×2.5)", "amount": "20 – 50 MLC/ngày" },
                    { "label": "Hoàn thành bài thi / bài luyện tập", "amount": "30 MLC (+40 MLC nếu ≥ 80%)" },
                    { "label": "Hoàn thành bài học / mô phỏng 2D-3D", "amount": "25 – 50 MLC" },
                    { "label": "Phiên tập trung Pomodoro 25 phút", "amount": "25 MLC" },
                    { "label": "Ôn tập câu sai theo lịch ngắt quãng", "amount": "15 MLC" },
                    { "label": "Nhiệm vụ ngày & tuần", "amount": "20 – 160 MLC" }
                ],
                "uses": [
                    "Mở khóa ảnh đại diện, khung, chủ đề giao diện, thú cưng & âm thanh tại Cửa hàng",
                    "Mua vật phẩm xoay vòng giới hạn theo tuần",
                    "Nâng cấp bậc hiệu ứng & khung đại diện (Bậc 1 → 2 → 3 → 4 Tối Thượng)",
                    "Vé vào Đấu trường Học thuật tuần (150 MLC) & Bảo vệ chuỗi ngày học (180 MLC)",
                    "Đóng góp nâng cấp không gian Nhóm học tập riêng"
                ]
            },
            {
                "code": "MLD",
                "name": "Kim Cương Tri Thức (MLD)",
                "description": "Đồng tiền hiếm KHÔNG thể cày lặp vô hạn; ghi nhận các cột mốc học thuật xuất sắc, Top 1–3 đề thi và chuỗi tập trung bền bỉ.",
                "daily_cap": null,
                "sources": [
                    { "label": "Top 1 / 2 / 3 BXH Đề thi hợp lệ", "amount": "+3 / +2 / +1 MLD" },
                    { "label": "Đạt mốc chuỗi 7 / 14 / 30 ngày học liên tiếp", "amount": "+3 / +6 / +15 MLD" },
                    { "label": "Chuỗi tập trung Pomodoro & Cột mốc Sổ tay câu sai", "amount": "+1 – +12 MLD" },
                    { "label": "Hoàn thành 100% nhiệm vụ ngày & nhiệm vụ tuần", "amount": "+1 – +2 MLD" },
                    { "label": "Thưởng sự kiện từ Giáo viên / Quản trị viên", "amount": "Theo sự kiện" }
                ],
                "uses": [
                    "Tiến hóa bậc hiệu ứng / khung đại diện (Bậc 1 → 2 → 3 → 4 Tối Thượng)",
                    "Mở khóa 13 vật phẩm & đặc quyền độc quyền trong Kho Kim Cương (MLD Vault)",
                    "Mua Đá Tiến Hóa & Khiên Bảo Vệ Chuỗi Kim Cương (tối đa 3/tháng)",
                    "Khẳng định đẳng cấp trên Hồ sơ & Bảng xếp hạng"
                ]
            }
        ],
        "anti_inflation": {
            "daily_repeatable_mlc_cap": DAILY_REPEATABLE_MLC_CAP,
            "diminishing_returns": [
                { "attempt": 1, "percent": 100, "label": "Lần đầu trong ngày: nhận đủ 100% thưởng" },
                { "attempt": 2, "percent": 25, "label": "Lần thứ 2 cùng bài/mô phỏng: giảm còn 25%" },
                { "attempt": 3, "percent": 0, "label": "Từ lần thứ 3 trở đi trong ngày: 0% (vẫn ghi nhận tiến bộ học tập)" }
            ]
        },
        "user_status": user_status,
        "recent_ledger": recent_ledger,
    });

    Ok(json_response_with_etag(
        &headers,
        &payload,
        if opt_auth.0.is_some() {
            CachePolicy::PRIVATE_REVALIDATE
        } else {
            CachePolicy::PUBLIC_CATALOG
        },
        None,
    ))
}

/// Builds deterministic weekly rotating shop payload (15% MLC discount) for a given epoch-ms.
pub fn build_weekly_rotation_payload(now_ms: i64) -> serde_json::Value {
    let (_, week_key, _, next_week_ms) = crate::routes::quests::current_utc7_periods(now_ms);
    let rare_pool: Vec<&catalog_registry::CatalogItem> = catalog_registry::all_items()
        .iter()
        .filter(|it| !it.free && matches!(it.rarity, "epic" | "legendary" | "mythic"))
        .collect();
    let week_seed: usize = week_key
        .bytes()
        .fold(0usize, |acc, b| acc.wrapping_mul(31).wrapping_add(b as usize));
    let mut featured = Vec::new();
    if !rare_pool.is_empty() {
        for slot in 0..6usize {
            let idx = (week_seed + slot * 17) % rare_pool.len();
            let it = rare_pool[idx];
            let mld_bonus_cost = match it.rarity {
                "mythic" => 5,
                "legendary" => 3,
                _ => 1,
            };
            featured.push(json!({
                "id": it.id,
                "name": it.name,
                "category": it.category,
                "rarity": it.rarity,
                "original_price_mlc": it.price,
                "rotation_price_mlc": ((it.price as f64) * 0.85).round() as i64,
                "discount_pct": 15,
                "mld_cost": mld_bonus_cost,
                "limited_tag": format!("Xoay vòng tuần {week_key}"),
            }));
        }
    }

    json!({
        "week_key": week_key,
        "resets_at_ms": next_week_ms,
        "discount_pct": 15,
        "items": featured,
    })
}

/// Returns the discounted `-15%` MLC price if `item_id` is currently featured in this week's rotation.
pub fn lookup_weekly_rotation_price(item_id: &str, now_ms: i64) -> Option<i64> {
    let rot = build_weekly_rotation_payload(now_ms);
    let items = rot.get("items")?.as_array()?;
    let target = item_id.trim();
    for entry in items {
        let id = entry.get("id").and_then(|v| v.as_str()).unwrap_or("");
        if id.eq_ignore_ascii_case(target)
            || id
                .strip_prefix("theme:")
                .is_some_and(|bare| bare.eq_ignore_ascii_case(target))
        {
            return entry.get("rotation_price_mlc").and_then(|v| v.as_i64());
        }
    }
    None
}

/// `GET /api/economy/rotation` — Weekly Rotating Limited Shop (Hard Sink, deterministic per ISO week).
pub async fn get_weekly_rotation(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> AppResult<Response> {
    let now_ms = chrono::Utc::now().timestamp_millis();
    let (_, week_key, _, _) = crate::routes::quests::current_utc7_periods(now_ms);
    let cache_key = format!("rotation:{week_key}");
    if let Some(cached) = state.cache.economy_config.get(&cache_key).await {
        state.cache.record_hit();
        return Ok(json_response_with_etag(
            &headers,
            &cached,
            CachePolicy::PUBLIC_CATALOG,
            Some("HIT"),
        ));
    }
    state.cache.record_miss();

    let payload = build_weekly_rotation_payload(now_ms);
    state
        .cache
        .economy_config
        .insert(cache_key, payload.clone())
        .await;
    Ok(json_response_with_etag(
        &headers,
        &payload,
        CachePolicy::PUBLIC_CATALOG,
        Some("MISS"),
    ))
}

// =========================================================================
// UNIFIED SHOP v4 SINGLE SOURCE OF TRUTH (/api/shop/catalog, /purchase, /equip)
// =========================================================================

#[derive(Debug, Clone, Deserialize, Default)]
pub struct UnifiedShopCatalogQuery {
    pub tab: Option<String>,
    #[serde(alias = "shopSection", alias = "section")]
    pub shop_section: Option<String>,
    #[serde(alias = "megaGroup")]
    pub mega_group: Option<String>,
    pub category: Option<String>,
    pub rarity: Option<String>,
    pub style: Option<String>,
    pub status: Option<String>,
    pub currency: Option<String>,
    pub q: Option<String>,
    pub sort: Option<String>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
    #[serde(default)]
    pub all: Option<bool>,
}

fn filter_exam_items_for_unified_catalog(
    all_exam_items: &[ExamShopItemDoc],
    q: &UnifiedShopCatalogQuery,
    owned_set: Option<&HashSet<String>>,
    exam_equipped: Option<&ExamEquippedLoadout>,
) -> Vec<ExamShopItemDoc> {
    let tab_norm = q
        .tab
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let cat_norm = q
        .category
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let rarity_norm = q
        .rarity
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let status_norm = q
        .status
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let query_norm = q
        .q
        .as_deref()
        .map(crate::matching::normalize_vn)
        .filter(|s| !s.is_empty());

    // Only apply sub-filters to exam_items when the caller specifically queries `tab=exam_room`
    // (otherwise return all 21 exam room items so a unified `/api/shop/catalog` call receives the full Exam Room set).
    if tab_norm.as_deref() != Some("exam_room") {
        return all_exam_items.to_vec();
    }

    let mut filtered: Vec<ExamShopItemDoc> = all_exam_items
        .iter()
        .filter(|it| match cat_norm.as_deref() {
            None => true,
            Some(c) => bounty::exam_shop_category_matches(it, c),
        })
        .filter(|it| match rarity_norm.as_deref() {
            None => true,
            Some("unique") | Some("mythic") => {
                it.rarity.eq_ignore_ascii_case("mythic") || it.rarity.eq_ignore_ascii_case("unique")
            }
            Some(r) => it.rarity.eq_ignore_ascii_case(r),
        })
        .filter(|it| match status_norm.as_deref() {
            None => true,
            Some("owned") => {
                it.price_mlc == 0 || owned_set.map(|s| s.contains(&it.id)).unwrap_or(false)
            }
            Some("unowned") => {
                it.price_mlc > 0 && !owned_set.map(|s| s.contains(&it.id)).unwrap_or(false)
            }
            Some("equipped") => exam_equipped
                .map(|eq| match it.category.as_str() {
                    "exam_theme" => {
                        eq.exam_theme == it.id || (eq.exam_theme.is_empty() && it.price_mlc == 0)
                    }
                    "answer_effect" => {
                        eq.answer_effect == it.id
                            || (eq.answer_effect.is_empty() && it.price_mlc == 0)
                    }
                    "transition_effect" => {
                        eq.transition_effect == it.id
                            || (eq.transition_effect.is_empty() && it.price_mlc == 0)
                    }
                    "timer_skin" => {
                        eq.timer_skin == it.id || (eq.timer_skin.is_empty() && it.price_mlc == 0)
                    }
                    "celebration_effect" => {
                        eq.celebration_effect == it.id
                            || (eq.celebration_effect.is_empty() && it.price_mlc == 0)
                    }
                    _ => false,
                })
                .unwrap_or(false),
            _ => true,
        })
        .filter(|it| match query_norm.as_deref() {
            None => true,
            Some(qn) => {
                let name_norm = crate::matching::normalize_vn(&it.name);
                let desc_norm = crate::matching::normalize_vn(&bounty::sanitize_exam_shop_description(
                    &it.id,
                    &it.description,
                ));
                let id_norm = it.id.to_ascii_lowercase();
                name_norm.contains(qn)
                    || desc_norm.contains(qn)
                    || id_norm.contains(qn)
                    || it.skin_key.to_ascii_lowercase().contains(qn)
                    || it.category.to_ascii_lowercase().contains(qn)
            }
        })
        .cloned()
        .collect();

    if let Some(sort_mode) = q.sort.as_deref().map(|s| s.trim().to_ascii_lowercase()) {
        match sort_mode.as_str() {
            "price_asc" => filtered.sort_by(|a, b| a.price_mlc.cmp(&b.price_mlc).then_with(|| a.sort_order.cmp(&b.sort_order))),
            "price_desc" => filtered.sort_by(|a, b| b.price_mlc.cmp(&a.price_mlc).then_with(|| a.sort_order.cmp(&b.sort_order))),
            "name_asc" | "name" => filtered.sort_by(|a, b| a.name.cmp(&b.name)),
            _ => {}
        }
    }

    filtered
}

/// Pure unified catalog builder for `GET /api/shop/catalog` (Shop + MLD Vault + Exam Room + Admin live overrides).
#[allow(dead_code)]
pub fn build_unified_shop_catalog_payload(
    q: &UnifiedShopCatalogQuery,
    all_exam_items: &[ExamShopItemDoc],
    wallet: Option<&UserWalletDoc>,
    now_ms: i64,
) -> serde_json::Value {
    build_unified_shop_catalog_payload_with_overrides(q, all_exam_items, &[], wallet, now_ms)
}

pub fn build_unified_shop_catalog_payload_with_overrides(
    q: &UnifiedShopCatalogQuery,
    all_exam_items: &[ExamShopItemDoc],
    overrides: &[ShopItemOverrideDoc],
    wallet: Option<&UserWalletDoc>,
    now_ms: i64,
) -> serde_json::Value {
    build_unified_shop_catalog_payload_full(q, all_exam_items, overrides, None, wallet, now_ms)
}

pub fn build_unified_shop_catalog_payload_full(
    q: &UnifiedShopCatalogQuery,
    all_exam_items: &[ExamShopItemDoc],
    overrides: &[ShopItemOverrideDoc],
    limited_stocks: Option<&HashMap<String, ShopLimitedStockDoc>>,
    wallet: Option<&UserWalletDoc>,
    now_ms: i64,
) -> serde_json::Value {
    let owned_slice = wallet.map(|w| w.owned_items.as_slice());
    let owned_set: Option<HashSet<String>> =
        wallet.map(|w| w.owned_items.iter().cloned().collect());
    let equipped_ids: Option<HashSet<String>> = wallet.map(|w| collect_equipped_ids(&w.equipped));
    let exam_equipped_ref = wallet.map(|w| &w.exam_equipped);

    let mut base = catalog_registry::build_catalog_payload_with_overrides(
        &CatalogFilterOptions {
            tab: q.tab.as_deref(),
            shop_section: q.shop_section.as_deref(),
            mega_group: q.mega_group.as_deref(),
            category: q.category.as_deref(),
            rarity: q.rarity.as_deref(),
            style: q.style.as_deref(),
            status: q.status.as_deref(),
            currency: q.currency.as_deref(),
            query: q.q.as_deref(),
            sort: q.sort.as_deref(),
            page: q.page,
            limit: q.limit,
            owned_items: owned_slice,
            equipped_ids: equipped_ids.as_ref(),
            limited_stocks,
        },
        overrides,
    );

    let filtered_exam = filter_exam_items_for_unified_catalog(
        all_exam_items,
        q,
        owned_set.as_ref(),
        exam_equipped_ref,
    );
    let exam_items_json =
        bounty::build_exam_shop_items_json(&filtered_exam, owned_set.as_ref(), exam_equipped_ref);

    let weekly_rotation = build_weekly_rotation_payload(now_ms);
    let tab_counts = catalog_registry::compute_shop_tab_counts(owned_slice, all_exam_items);
    let shop_items_count = base
        .get("total_items")
        .and_then(|v| v.as_u64())
        .map(|v| v as usize)
        .unwrap_or_else(|| catalog_registry::all_items().len());
    let exam_items_count = all_exam_items.len();
    let combined_total_items = shop_items_count + exam_items_count;

    if let Some(obj) = base.as_object_mut() {
        obj.insert("total_items".to_string(), json!(combined_total_items));
        obj.insert("total_catalog_count".to_string(), json!(combined_total_items));
        obj.insert("shop_items_count".to_string(), json!(shop_items_count));
        obj.insert("exam_items_count".to_string(), json!(exam_items_count));
        obj.insert("exam_items".to_string(), json!(exam_items_json));
        obj.insert("weekly_rotation".to_string(), weekly_rotation);
        obj.insert("tab_counts".to_string(), tab_counts);

        if q.tab
            .as_deref()
            .is_some_and(|t| t.trim().eq_ignore_ascii_case("exam_room"))
        {
            let ex_len = filtered_exam.len() as u64;
            obj.insert("filtered_count".to_string(), json!(ex_len));
            obj.insert("total".to_string(), json!(ex_len));
        }

        if let Some(w) = wallet {
            obj.insert("owned_items".to_string(), json!(w.owned_items));
            obj.insert("equipped".to_string(), json!(w.equipped));
            obj.insert("exam_equipped".to_string(), json!(w.exam_equipped));
            obj.insert(
                "equipped_exam_loadout".to_string(),
                json!(w.exam_equipped.to_canonical()),
            );
            obj.insert("balance".to_string(), json!(w.balance));
            obj.insert("mld_balance".to_string(), json!(w.mld_balance));
            obj.insert("cosmetic_tiers".to_string(), json!(w.cosmetic_tiers));
            obj.insert(
                "streak_shields_bought_this_month".to_string(),
                json!(w.streak_shields_bought_this_month),
            );
            obj.insert(
                "streak_shields_monthly_cap".to_string(),
                json!(MAX_STREAK_SHIELDS_PER_MONTH),
            );
        }
    }

    base
}

/// Loads live Limited Shop stock counters from MongoDB `shop_limited_stock`.
pub async fn load_limited_stocks_map(db: &Database) -> HashMap<String, ShopLimitedStockDoc> {
    let mut map = HashMap::new();
    if let Ok(mut cur) = crate::cpu_guard::measure_db(
        db.collection::<ShopLimitedStockDoc>("shop_limited_stock")
            .find(doc! {}),
    )
    .await
    {
        while let Ok(Some(stock)) = cur.try_next().await {
            map.insert(stock.item_id.clone(), stock);
        }
    }
    map
}

/// L1 cached + Singleflight coalesced Limited Shop stocks (`0 ms` DB when warm!).
pub async fn load_limited_stocks_map_cached(
    state: &AppState,
    db: &Database,
) -> std::sync::Arc<HashMap<String, ShopLimitedStockDoc>> {
    let db_c = db.clone();
    state
        .cache
        .get_or_load_coalesced(
            &state.cache.shop_limited_stocks,
            "all".to_string(),
            move || async move {
                Ok::<std::sync::Arc<HashMap<String, ShopLimitedStockDoc>>, String>(
                    std::sync::Arc::new(load_limited_stocks_map(&db_c).await),
                )
            },
        )
        .await
        .map(|(v, _)| v)
        .unwrap_or_else(|_| std::sync::Arc::new(HashMap::new()))
}

/// `GET /api/shop/catalog` — Unified Shop & Exam Room Single Source of Truth
/// (L1 Byte-Weighted SWR `Arc<Bytes>` + Coalesced Overrides/Stocks + Hot Wallet + Weak ETag 304).
pub async fn get_unified_shop_catalog(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
    headers: HeaderMap,
    Query(mut q): Query<UnifiedShopCatalogQuery>,
) -> AppResult<Response> {
    // Default pagination to 24 items/page unless `all=true` is explicitly requested
    if !q.all.unwrap_or(false) {
        if q.page.is_none() && q.limit.is_none() {
            q.page = Some(1);
            q.limit = Some(24);
        } else if q.page.is_some() && q.limit.is_none() {
            q.limit = Some(24);
        } else if q.page.is_none() && q.limit.is_some() {
            q.page = Some(1);
        }
    }

    let now_ms = chrono::Utc::now().timestamp_millis();
    let all_exam_items = bounty::all_exam_shop_items();
    let (overrides, limited_stocks) = match state.db.get().await {
        Ok(db) => {
            let (ov, stocks) = tokio::join!(
                crate::routes::admin_v3::load_shop_overrides_cached(&state, &db),
                load_limited_stocks_map_cached(&state, &db)
            );
            (ov, stocks)
        }
        Err(_) => (
            std::sync::Arc::new(Vec::new()),
            std::sync::Arc::new(HashMap::new()),
        ),
    };

    if let Some(ref user) = opt_auth.0 {
        let db = state.db.get().await?;
        let wallet_warm = state.cache.wallet_hot_cache.contains_key(&user.id);
        let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &user.id).await?;
        let payload = build_unified_shop_catalog_payload_full(
            &q,
            all_exam_items,
            &overrides,
            Some(limited_stocks.as_ref()),
            Some(&wallet),
            now_ms,
        );
        return Ok(json_response_with_etag(
            &headers,
            &payload,
            CachePolicy::PRIVATE_REVALIDATE,
            Some(if wallet_warm { "HIT" } else { "MISS" }),
        ));
    }

    let (_, week_key, _, _) = crate::routes::quests::current_utc7_periods(now_ms);
    let tab_key = q
        .tab
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let sec_key = q
        .shop_section
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let mg_key = q
        .mega_group
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let cat_key = q
        .category
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let rarity_key = q
        .rarity
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let style_key = q
        .style
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let status_key = q
        .status
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let cur_key = q
        .currency
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let q_key = q
        .q
        .as_deref()
        .map(crate::matching::normalize_vn)
        .unwrap_or_default();
    let sort_key = q
        .sort
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default();
    let stock_sig: u64 = limited_stocks
        .values()
        .map(|s| s.stock_remaining as u64)
        .sum();
    let cache_key = format!(
        "v6shop|wk={week_key}|ov={}|stk={stock_sig}|t={tab_key}|sec={sec_key}|mg={mg_key}|c={cat_key}|r={rarity_key}|st={style_key}|s={status_key}|cur={cur_key}|q={q_key}|o={sort_key}|p={:?}|l={:?}",
        overrides.len(), q.page, q.limit
    );

    let soft = std::time::Duration::from_secs(60);
    let hard = std::time::Duration::from_secs(300);
    let q_clone = q.clone();
    let ov_clone = overrides.clone();
    let stk_clone = limited_stocks.clone();

    let (entry, outcome) = state
        .cache
        .get_or_load_swr_bytes(
            crate::cache::CacheNamespace::Shop,
            &cache_key,
            soft,
            hard,
            move || {
                let q_i = q_clone.clone();
                let ov_i = ov_clone.clone();
                let stk_i = stk_clone.clone();
                async move {
                    let exam_items = bounty::all_exam_shop_items();
                    let built = build_unified_shop_catalog_payload_full(
                        &q_i,
                        exam_items,
                        &ov_i,
                        Some(stk_i.as_ref()),
                        None,
                        chrono::Utc::now().timestamp_millis(),
                    );
                    crate::cache::PreSerializedEntry::from_json_value(
                        &built,
                        crate::cache::CacheNamespace::Shop,
                        soft,
                        hard,
                    )
                    .map_err(|e| AppError::internal(format!("Shop catalog serialize error: {e}")))
                }
            },
        )
        .await
        .map_err(|_| AppError::internal("Không thể tải danh mục cửa hàng."))?;

    Ok(crate::http_cache::bytes_response_with_etag(
        &headers,
        entry.body,
        &entry.etag,
        CachePolicy::PUBLIC_CATALOG,
        Some(outcome.header_str()),
    ))
}

#[derive(Debug, Clone, Deserialize)]
pub struct UnifiedShopPurchaseRequest {
    pub item_id: String,
    #[serde(default)]
    pub category: Option<String>,
    /// Ignored by server (price is ALWAYS resolved from server-side registry + live overrides).
    #[serde(default)]
    #[allow(dead_code)]
    pub price: Option<i64>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
    #[serde(default)]
    pub use_weekly_rotation: bool,
    /// Optional v7 direct-currency override: `"mld"` pays directly in Kim Cương Tri Thức (MLD) instead of MLC!
    #[serde(default)]
    pub currency: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UnifiedPurchaseValidation {
    Proceed {
        item_id: String,
        item_name: String,
        item_kind: &'static str,
        category: String,
        item_keys: Vec<String>,
        authoritative_price: i64,
        authoritative_price_mld: i64,
        is_consumable: bool,
    },
    AlreadyOwned {
        item_id: String,
        item_kind: &'static str,
    },
    InsufficientCoins {
        balance: i64,
        price: i64,
    },
    InsufficientMld {
        mld_balance: i64,
        price_mld: i64,
    },
    MonthlyLimitReached {
        item_id: String,
        limit: u32,
    },
}

/// Validates a unified purchase request against Exam Room Shop, Main Shop + MLD Vault, and live Admin overrides.
/// Strictly uses server-side dual-currency pricing (`price_mlc` + `price_mld`) and enforces monthly caps!
#[allow(dead_code)]
pub fn validate_unified_shop_purchase(
    wallet: &UserWalletDoc,
    item_id: &str,
    requested_category: Option<&str>,
    use_weekly_rotation: bool,
    now_ms: i64,
) -> AppResult<UnifiedPurchaseValidation> {
    validate_unified_shop_purchase_with_overrides(
        wallet,
        item_id,
        requested_category,
        use_weekly_rotation,
        now_ms,
        &[],
    )
}

pub fn validate_unified_shop_purchase_with_overrides(
    wallet: &UserWalletDoc,
    item_id: &str,
    requested_category: Option<&str>,
    use_weekly_rotation: bool,
    now_ms: i64,
    overrides: &[ShopItemOverrideDoc],
) -> AppResult<UnifiedPurchaseValidation> {
    let clean_item = item_id.trim();
    if clean_item.is_empty()
        || clean_item.len() > MAX_ITEM_ID_LEN
        || clean_item.chars().any(char::is_control)
    {
        return Err(AppError::validation(
            "INVALID_ITEM_ID",
            "Mã vật phẩm không hợp lệ.",
        ));
    }

    let live_override = overrides
        .iter()
        .find(|ov| ov.id.eq_ignore_ascii_case(clean_item));
    if let Some(ov) = live_override {
        if !ov.is_active || ov.is_deleted {
            return Err(AppError::validation(
                "ITEM_UNAVAILABLE",
                "Vật phẩm này hiện đã ngừng mở bán.",
            ));
        }
    }

    // 1. Check authoritative Exam Room Shop registry first
    if let Some(exam_item) = bounty::lookup_exam_shop_item(clean_item) {
        if let Some(req_cat) = requested_category.map(str::trim).filter(|s| !s.is_empty()) {
            if !bounty::exam_shop_category_matches(exam_item, req_cat) {
                return Err(AppError::validation(
                    "INVALID_CATEGORY",
                    "Danh mục vật phẩm phòng thi không khớp với danh mục trên máy chủ.",
                ));
            }
        }
        if bounty::is_exam_shop_item_owned_wallet(wallet, exam_item, overrides) {
            return Ok(UnifiedPurchaseValidation::AlreadyOwned {
                item_id: exam_item.id.clone(),
                item_kind: "exam_room",
            });
        }
        let price_mlc = live_override
            .map(|ov| ov.price_mlc.max(0))
            .unwrap_or(exam_item.price_mlc);
        let price_mld = live_override.map(|ov| ov.price_mld.max(0)).unwrap_or(0);
        if wallet.balance < price_mlc {
            return Ok(UnifiedPurchaseValidation::InsufficientCoins {
                balance: wallet.balance,
                price: price_mlc,
            });
        }
        if wallet.mld_balance < price_mld {
            return Ok(UnifiedPurchaseValidation::InsufficientMld {
                mld_balance: wallet.mld_balance,
                price_mld,
            });
        }
        return Ok(UnifiedPurchaseValidation::Proceed {
            item_id: exam_item.id.clone(),
            item_name: live_override
                .filter(|ov| !ov.name.trim().is_empty())
                .map(|ov| ov.name.clone())
                .unwrap_or_else(|| exam_item.name.clone()),
            item_kind: "exam_room",
            category: exam_item.category.clone(),
            item_keys: vec![exam_item.id.clone()],
            authoritative_price: price_mlc,
            authoritative_price_mld: price_mld,
            is_consumable: false,
        });
    }

    // 2. Check authoritative Main Shop + MLD Vault Catalog (or custom Admin-created override item)
    if let Some(catalog_item) = catalog_registry::lookup_item(clean_item) {
        if let Some(req_cat) = requested_category.map(str::trim).filter(|s| !s.is_empty()) {
            if !catalog_registry::category_matches(catalog_item, req_cat) {
                return Err(AppError::validation(
                    "INVALID_CATEGORY",
                    "Danh mục vật phẩm không khớp với danh mục trên máy chủ.",
                ));
            }
        }

        let is_consumable = catalog_registry::is_consumable_item(catalog_item.id);
        let base_price_mld = catalog_registry::price_mld_for_item(catalog_item.id);

        // Monthly cap check for `perk_streak_shield` (max 3/month UTC+7)
        if let Some(limit) = catalog_registry::monthly_limit_for_item(catalog_item.id) {
            let month_key = utc7_month_from_ms(now_ms);
            let bought = if wallet.streak_shields_month_key == month_key {
                wallet.streak_shields_bought_this_month
            } else {
                0
            };
            if bought >= limit {
                return Ok(UnifiedPurchaseValidation::MonthlyLimitReached {
                    item_id: catalog_item.id.to_string(),
                    limit,
                });
            }
        }

        if !is_consumable
            && ((catalog_item.free && base_price_mld == 0 && live_override.is_none())
                || wallet_owns_item(wallet, catalog_item.id, overrides))
        {
            return Ok(UnifiedPurchaseValidation::AlreadyOwned {
                item_id: catalog_item.id.to_string(),
                item_kind: "shop",
            });
        }

        let base_mlc = live_override
            .map(|ov| ov.price_mlc.max(0))
            .unwrap_or(catalog_item.price);
        let authoritative_price = if use_weekly_rotation && live_override.is_none() {
            lookup_weekly_rotation_price(catalog_item.id, now_ms).unwrap_or(base_mlc)
        } else {
            base_mlc
        };
        let authoritative_price_mld = live_override
            .map(|ov| ov.price_mld.max(0))
            .unwrap_or(base_price_mld);

        if wallet.balance < authoritative_price {
            return Ok(UnifiedPurchaseValidation::InsufficientCoins {
                balance: wallet.balance,
                price: authoritative_price,
            });
        }
        if wallet.mld_balance < authoritative_price_mld {
            return Ok(UnifiedPurchaseValidation::InsufficientMld {
                mld_balance: wallet.mld_balance,
                price_mld: authoritative_price_mld,
            });
        }

        return Ok(UnifiedPurchaseValidation::Proceed {
            item_id: catalog_item.id.to_string(),
            item_name: live_override
                .filter(|ov| !ov.name.trim().is_empty())
                .map(|ov| ov.name.clone())
                .unwrap_or_else(|| catalog_item.name.to_string()),
            item_kind: if catalog_registry::shop_section_for_item(catalog_item) == "mld_vault" {
                "mld_vault"
            } else {
                "shop"
            },
            category: catalog_item.category.to_string(),
            item_keys: if is_consumable {
                Vec::new()
            } else {
                catalog_registry::canonical_ownership_keys(catalog_item)
            },
            authoritative_price,
            authoritative_price_mld,
            is_consumable,
        });
    }

    // 3. Check custom live Admin-created item in `shop_item_overrides`
    if let Some(ov) = live_override {
        if wallet_owns_item(wallet, &ov.id, overrides) {
            return Ok(UnifiedPurchaseValidation::AlreadyOwned {
                item_id: ov.id.clone(),
                item_kind: "custom",
            });
        }
        let price_mlc = ov.price_mlc.max(0);
        let price_mld = ov.price_mld.max(0);
        if wallet.balance < price_mlc {
            return Ok(UnifiedPurchaseValidation::InsufficientCoins {
                balance: wallet.balance,
                price: price_mlc,
            });
        }
        if wallet.mld_balance < price_mld {
            return Ok(UnifiedPurchaseValidation::InsufficientMld {
                mld_balance: wallet.mld_balance,
                price_mld,
            });
        }
        return Ok(UnifiedPurchaseValidation::Proceed {
            item_id: ov.id.clone(),
            item_name: ov.name.clone(),
            item_kind: "custom",
            category: ov.category.clone(),
            item_keys: vec![ov.id.clone()],
            authoritative_price: price_mlc,
            authoritative_price_mld: price_mld,
            is_consumable: false,
        });
    }

    Err(AppError::validation(
        "UNKNOWN_ITEM",
        format!("Vật phẩm '{clean_item}' không tồn tại trong danh mục cửa hàng."),
    ))
}

/// `POST /api/shop/purchase` — Unified dual-currency (MLC + MLD + direct MLD) atomic purchase with Per-User Mutex & L1 write-through.
pub async fn unified_shop_purchase(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UnifiedShopPurchaseRequest>,
) -> AppResult<Json<serde_json::Value>> {
    if let Some(client_price) = req.price {
        if client_price < 0 {
            return Err(AppError::validation(
                "INVALID_PRICE",
                "Giá vật phẩm yêu cầu không được phép âm.",
            ));
        }
    }
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let mut wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let now_ms = chrono::Utc::now().timestamp_millis();
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
    let pay_direct_mld = req
        .currency
        .as_deref()
        .map(|c| c.trim().eq_ignore_ascii_case("mld"))
        .unwrap_or(false);

    let mut validation = validate_unified_shop_purchase_with_overrides(
        &wallet,
        &req.item_id,
        req.category.as_deref(),
        req.use_weekly_rotation,
        now_ms,
        &overrides,
    )?;
    if matches!(
        validation,
        UnifiedPurchaseValidation::InsufficientCoins { .. }
            | UnifiedPurchaseValidation::InsufficientMld { .. }
    ) {
        wallet = refresh_wallet_hot(&state, &db, &auth.user.id).await?;
        validation = validate_unified_shop_purchase_with_overrides(
            &wallet,
            &req.item_id,
            req.category.as_deref(),
            req.use_weekly_rotation,
            now_ms,
            &overrides,
        )?;
    }

    let (
        item_id,
        item_name,
        item_kind,
        category,
        item_keys,
        mut authoritative_price,
        mut authoritative_price_mld,
        is_consumable,
    ) = match validation {
        UnifiedPurchaseValidation::AlreadyOwned { item_id, item_kind } => {
            let canonical = wallet.exam_equipped.to_canonical();
            return Ok(Json(json!({
                "ok": true,
                "purchased": false,
                "already_owned": true,
                "duplicate": true,
                "item_id": item_id,
                "item_kind": item_kind,
                "price_paid_mlc": 0,
                "price_paid_mld": 0,
                "balance": wallet.balance,
                "mld_balance": wallet.mld_balance,
                "owned_items": wallet.owned_items,
                "inventory": wallet.inventory,
                "inventoryDelta": Vec::<String>::new(),
                "equipped": wallet.equipped,
                "exam_equipped": wallet.exam_equipped,
                "equipped_exam_loadout": canonical,
                "cosmetic_tiers": wallet.cosmetic_tiers,
                "wallet": wallet,
            })));
        }
        UnifiedPurchaseValidation::InsufficientCoins { balance, price } => {
            if pay_direct_mld {
                // Re-resolve direct MLD price when caller explicitly pays in MLD
                let direct_mld = catalog_registry::direct_mld_price_for_item(&req.item_id, price, 0);
                if wallet.mld_balance < direct_mld {
                    return Err(AppError::payment_required(
                        "INSUFFICIENT_MLD",
                        format!(
                            "Số dư Kim Cương Tri Thức không đủ để mua trực tiếp (cần {direct_mld} MLD, hiện có {} MLD).",
                            wallet.mld_balance
                        ),
                    ));
                }
                let clean = req.item_id.trim();
                let (nm, kind, cat, keys) = if let Some(ex) = bounty::lookup_exam_shop_item(clean) {
                    (ex.name.clone(), "exam_room", ex.category.clone(), vec![ex.id.clone()])
                } else if let Some(it) = catalog_registry::lookup_item(clean) {
                    (
                        it.name.to_string(),
                        "shop",
                        it.category.to_string(),
                        catalog_registry::canonical_ownership_keys(it),
                    )
                } else {
                    return Err(AppError::validation("UNKNOWN_ITEM", "Vật phẩm không tồn tại."));
                };
                (clean.to_string(), nm, kind, cat, keys, 0_i64, direct_mld, false)
            } else {
                return Err(AppError::validation(
                    "INSUFFICIENT_COINS",
                    format!(
                        "Số dư MetaLearn Coin không đủ (cần {price} MLC, hiện có {balance} MLC)."
                    ),
                ));
            }
        }
        UnifiedPurchaseValidation::InsufficientMld {
            mld_balance,
            price_mld,
        } => {
            return Err(AppError::payment_required(
                "INSUFFICIENT_MLD",
                format!(
                    "Số dư Kim Cương Tri Thức không đủ (cần {price_mld} MLD, hiện có {mld_balance} MLD)."
                ),
            ));
        }
        UnifiedPurchaseValidation::MonthlyLimitReached { limit, .. } => {
            return Err(AppError::validation(
                "MONTHLY_LIMIT_REACHED",
                format!("Bạn đã đạt giới hạn mua tối đa {limit} Khiên Bảo Vệ Chuỗi trong tháng này."),
            ));
        }
        UnifiedPurchaseValidation::Proceed {
            item_id,
            item_name,
            item_kind,
            category,
            item_keys,
            authoritative_price,
            authoritative_price_mld,
            is_consumable,
        } => (
            item_id,
            item_name,
            item_kind,
            category,
            item_keys,
            authoritative_price,
            authoritative_price_mld,
            is_consumable,
        ),
    };

    if pay_direct_mld && authoritative_price > 0 {
        let direct_mld = catalog_registry::direct_mld_price_for_item(
            &item_id,
            authoritative_price,
            authoritative_price_mld,
        );
        if wallet.mld_balance < direct_mld {
            return Err(AppError::payment_required(
                "INSUFFICIENT_MLD",
                format!(
                    "Số dư Kim Cương Tri Thức không đủ để mua trực tiếp (cần {direct_mld} MLD, hiện có {} MLD).",
                    wallet.mld_balance
                ),
            ));
        }
        authoritative_price = 0;
        authoritative_price_mld = direct_mld;
    }

    let idemp = match req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(raw) => validate_idempotency_key(raw)?,
        None => {
            if is_consumable {
                format!("shop_buy:{}:{}:{}", auth.user.id, item_id, Uuid::new_v4())
            } else {
                format!("shop_buy:{}:{}", auth.user.id, item_id)
            }
        }
    };

    let title_vi = if item_kind == "exam_room" {
        format!("Mua giao diện phòng thi \"{item_name}\"")
    } else if item_kind == "mld_vault" {
        format!("Đổi vật phẩm Kho Kim Cương \"{item_name}\"")
    } else {
        format!("Mua vật phẩm cửa hàng \"{item_name}\"")
    };

    let is_limited = catalog_registry::is_limited_item(&item_id);
    let mut limited_reserved_remaining: Option<u32> = None;
    if is_limited {
        let stock_col = db.collection::<ShopLimitedStockDoc>("shop_limited_stock");
        let reserved_stock = stock_col
            .find_one_and_update(
                doc! {
                    "item_id": &item_id,
                    "stock_remaining": { "$gt": 0_i64 },
                    "$or": [
                        { "sale_ends_at_ms": { "$lte": 0_i64 } },
                        { "sale_ends_at_ms": { "$gt": now_ms } },
                    ]
                },
                doc! {
                    "$inc": { "stock_remaining": -1_i64 },
                    "$set": { "updated_at": now_iso() }
                },
            )
            .return_document(ReturnDocument::After)
            .await?;
        match reserved_stock {
            Some(doc_after) => {
                limited_reserved_remaining = Some(doc_after.stock_remaining);
            }
            None => {
                return Err(AppError::conflict_code(
                    "OUT_OF_STOCK",
                    "Vật phẩm hữu hạn này đã hết số lượng mở bán hoặc đã kết thúc thời gian sự kiện.",
                ));
            }
        }
    }

    let is_streak_shield = item_id.eq_ignore_ascii_case("perk_streak_shield")
        || item_id.eq_ignore_ascii_case("perk_streak_shield_mld");
    let month_key = utc7_month_from_ms(now_ms);
    if is_streak_shield {
        // Atomic monthly cap reservation (`max 3/month`) before debiting MLD!
        let wallets_col = db.col::<UserWalletDoc>("user_wallets");
        let next_count = if wallet.streak_shields_month_key == month_key {
            wallet.streak_shields_bought_this_month + 1
        } else {
            1
        };
        let reserved = wallets_col
            .find_one_and_update(
                doc! {
                    "user_id": &auth.user.id,
                    "$or": [
                        { "streak_shields_month_key": { "$ne": &month_key } },
                        { "streak_shields_bought_this_month": { "$lt": MAX_STREAK_SHIELDS_PER_MONTH as i64 } },
                    ]
                },
                doc! {
                    "$set": {
                        "streak_shields_month_key": &month_key,
                        "streak_shields_bought_this_month": next_count as i64,
                    }
                },
            )
            .await?;
        if reserved.is_none() {
            return Err(AppError::validation(
                "MONTHLY_LIMIT_REACHED",
                format!(
                    "Bạn đã đạt giới hạn mua tối đa {} Khiên Bảo Vệ Chuỗi trong tháng này.",
                    MAX_STREAK_SHIELDS_PER_MONTH
                ),
            ));
        }
    }

    let tx_res = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "SHOP_PURCHASE".to_string(),
            delta_mlc: -authoritative_price,
            delta_mld: -authoritative_price_mld,
            delta_streak_freezes: if is_streak_shield { 1 } else { 0 },
            grant_items: item_keys.clone(),
            require_unowned_grant_items: !is_consumable && !item_keys.is_empty(),
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "item_id": &item_id,
                "item_kind": item_kind,
                "category": &category,
                "price_mlc": authoritative_price,
                "price_mld": authoritative_price_mld,
                "item_keys": &item_keys,
                "is_consumable": is_consumable,
                "is_limited": is_limited,
                "title_vi": title_vi,
            }),
            ..Default::default()
        },
    )
    .await;

    let outcome = match tx_res {
        Ok(o) => {
            if is_limited && o.duplicate {
                // Roll back reserved limited stock on idempotent duplicate!
                let _ = db
                    .collection::<ShopLimitedStockDoc>("shop_limited_stock")
                    .update_one(
                        doc! { "item_id": &item_id },
                        doc! { "$inc": { "stock_remaining": 1_i64 }, "$set": { "updated_at": now_iso() } },
                    )
                    .await;
                limited_reserved_remaining = limited_reserved_remaining.map(|r| r.saturating_add(1));
            }
            o
        }
        Err(err) => {
            if is_limited {
                // Atomic rollback of limited stock when wallet debit fails!
                let _ = db
                    .collection::<ShopLimitedStockDoc>("shop_limited_stock")
                    .update_one(
                        doc! { "item_id": &item_id },
                        doc! { "$inc": { "stock_remaining": 1_i64 }, "$set": { "updated_at": now_iso() } },
                    )
                    .await;
            }
            if is_streak_shield {
                // Compensate monthly shield counter on transaction failure
                let _ = db
                    .col::<UserWalletDoc>("user_wallets")
                    .update_one(
                        doc! {
                            "user_id": &auth.user.id,
                            "streak_shields_month_key": &month_key,
                            "streak_shields_bought_this_month": { "$gt": 0_i64 }
                        },
                        doc! { "$inc": { "streak_shields_bought_this_month": -1_i64 } },
                    )
                    .await;
            }
            return Err(err);
        }
    };

    if !outcome.duplicate {
        if is_limited {
            state.cache.invalidate_shop_limited_stocks().await;
        }
        let ws_patch = build_wallet_ws_patch(&outcome.wallet, "shop_purchase", &item_keys);
        state.realtime.push_user(
            &auth.user.id,
            crate::realtime::RealtimeEvent::new("wallet:updated", None, ws_patch),
        );
    }

    let inventory_delta = if outcome.duplicate {
        Vec::new()
    } else {
        item_keys.clone()
    };
    let canonical = outcome.wallet.exam_equipped.to_canonical();
    Ok(Json(json!({
        "ok": true,
        "purchased": !outcome.duplicate,
        "already_owned": outcome.duplicate,
        "duplicate": outcome.duplicate,
        "item_id": item_id,
        "item_kind": item_kind,
        "price_paid_mlc": if outcome.duplicate { 0 } else { authoritative_price },
        "price_paid_mld": if outcome.duplicate { 0 } else { authoritative_price_mld },
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "streak_freezes": outcome.wallet.streak_freezes,
        "streak_shields_bought_this_month": outcome.wallet.streak_shields_bought_this_month,
        "owned_items": outcome.wallet.owned_items,
        "inventoryDelta": inventory_delta,
        "equipped": outcome.wallet.equipped,
        "exam_equipped": outcome.wallet.exam_equipped,
        "equipped_exam_loadout": canonical,
        "cosmetic_tiers": outcome.wallet.cosmetic_tiers,
        "stock_remaining": limited_reserved_remaining,
        "wallet": outcome.wallet,
    })))
}

/// Validates and merges an incoming `ExamLoadoutPatch` against unified ownership (`inventory`, `owned_items`, free/overrides, equipped).
/// Strictly rejects any unowned paid or unknown Exam Room item with HTTP `403 ITEM_NOT_OWNED`.
#[allow(dead_code)]
pub fn validate_exam_loadout_ownership(
    wallet: &UserWalletDoc,
    patch: &ExamLoadoutPatch,
) -> AppResult<ExamEquippedLoadout> {
    validate_exam_loadout_ownership_with_overrides(wallet, patch, &[])
}

pub fn validate_exam_loadout_ownership_with_overrides(
    wallet: &UserWalletDoc,
    patch: &ExamLoadoutPatch,
    overrides: &[ShopItemOverrideDoc],
) -> AppResult<ExamEquippedLoadout> {
    let mut next = wallet.exam_equipped.clone();

    let resolve_slot = |category: &str, raw_opt: &Option<String>, current: &str| -> AppResult<String> {
        let Some(raw) = raw_opt.as_deref() else {
            return Ok(current.to_string());
        };
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Ok(String::new());
        }
        if let Some(it) = bounty::lookup_exam_shop_item_for_slot(category, trimmed) {
            if !wallet_owns_item(wallet, &it.id, overrides) {
                return Err(AppError::item_not_owned(
                    it.id.clone(),
                    format!(
                        "Bạn chưa sở hữu vật phẩm phòng thi '{}' nên không thể trang bị.",
                        it.name
                    ),
                ));
            }
            return Ok(it.id.clone());
        }
        // Check if caller passed an exam item belonging to a DIFFERENT category
        if let Some(other) = bounty::lookup_exam_shop_item(trimmed) {
            return Err(AppError::validation(
                "INVALID_CATEGORY",
                format!(
                    "Vật phẩm '{}' thuộc danh mục '{}', không thể gắn vào ô '{}'.",
                    other.id, other.category, category
                ),
            ));
        }
        // Unknown / forged item ID is strictly blocked with 403 ITEM_NOT_OWNED
        Err(AppError::item_not_owned(
            trimmed.to_string(),
            format!("Bạn chưa sở hữu vật phẩm phòng thi '{trimmed}' nên không thể trang bị."),
        ))
    };

    next.exam_theme = resolve_slot("exam_theme", &patch.exam_theme, &next.exam_theme)?;
    next.answer_effect = resolve_slot("answer_effect", &patch.answer_effect, &next.answer_effect)?;
    next.transition_effect = resolve_slot(
        "transition_effect",
        &patch.transition_effect,
        &next.transition_effect,
    )?;
    next.timer_skin = resolve_slot("timer_skin", &patch.timer_skin, &next.timer_skin)?;
    next.celebration_effect = resolve_slot(
        "celebration_effect",
        &patch.celebration_effect,
        &next.celebration_effect,
    )?;

    Ok(next)
}

/// Validates a 1-click single-item equip across both Exam Room and Main Shop catalogs.
/// Strictly returns `403 ITEM_NOT_OWNED` if the item is paid/unknown and not owned.
#[allow(dead_code)]
pub fn validate_single_item_equip(
    wallet: &UserWalletDoc,
    raw_item_id: &str,
) -> AppResult<(Option<EquippedLoadout>, Option<ExamEquippedLoadout>)> {
    validate_single_item_equip_with_overrides(wallet, raw_item_id, &[])
}

pub fn validate_single_item_equip_with_overrides(
    wallet: &UserWalletDoc,
    raw_item_id: &str,
    overrides: &[ShopItemOverrideDoc],
) -> AppResult<(Option<EquippedLoadout>, Option<ExamEquippedLoadout>)> {
    let trimmed = raw_item_id.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_ITEM_ID_LEN || trimmed.chars().any(char::is_control) {
        return Err(AppError::validation(
            "INVALID_ITEM_ID",
            "Mã vật phẩm cần trang bị không hợp lệ.",
        ));
    }

    // 1. Exam Room item? (Checks canonical ID AND `skin_key` aliases via unified ownership!)
    let canon_exam = crate::models_v3::canonicalize_inventory_id(trimmed);
    if let Some(exam_item) = bounty::lookup_exam_shop_item(trimmed)
        .or_else(|| bounty::lookup_exam_shop_item(&canon_exam))
    {
        if !wallet_owns_item(wallet, &exam_item.id, overrides) {
            return Err(AppError::item_not_owned(
                exam_item.id.clone(),
                format!(
                    "Bạn chưa sở hữu vật phẩm phòng thi '{}' nên không thể trang bị.",
                    exam_item.name
                ),
            ));
        }
        let mut next_exam = wallet.exam_equipped.clone();
        match exam_item.category.as_str() {
            "exam_theme" => next_exam.exam_theme = exam_item.id.clone(),
            "answer_effect" => next_exam.answer_effect = exam_item.id.clone(),
            "transition_effect" => next_exam.transition_effect = exam_item.id.clone(),
            "timer_skin" => next_exam.timer_skin = exam_item.id.clone(),
            "celebration_effect" => next_exam.celebration_effect = exam_item.id.clone(),
            _ => {
                return Err(AppError::validation(
                    "INVALID_CATEGORY",
                    "Danh mục phòng thi không hợp lệ.",
                ));
            }
        }
        return Ok((None, Some(next_exam)));
    }

    // 2. Main Shop Catalog item (or Teacher Custom Badge `teacher_badge:*`)?
    if trimmed.starts_with("teacher_badge:") {
        if !wallet_owns_item(wallet, trimmed, overrides) {
            return Err(AppError::item_not_owned(
                trimmed.to_string(),
                "Bạn chưa nhận được phù hiệu này từ giáo viên.",
            ));
        }
        let mut next_eq = wallet.equipped.clone();
        next_eq.badge = trimmed.to_string();
        return Ok((Some(next_eq), None));
    }

    if let Some(cat_item) = catalog_registry::lookup_item(trimmed) {
        if !wallet_owns_item(wallet, cat_item.id, overrides) {
            return Err(AppError::item_not_owned(
                cat_item.id.to_string(),
                format!(
                    "Bạn chưa sở hữu vật phẩm '{}' nên không thể trang bị.",
                    cat_item.name
                ),
            ));
        }
        let mut next_eq = wallet.equipped.clone();
        let val = cat_item
            .id
            .strip_prefix("theme:")
            .unwrap_or(cat_item.id)
            .to_string();
        let slot_cat = catalog_registry::equip_slot_for_item(cat_item);
        match slot_cat {
            "titles" => next_eq.title = val,
            "badges" => next_eq.badge = val,
            "ui_effects" => next_eq.ui_effect = val,
            "sound_packs" => next_eq.sound_pack = val,
            "backgrounds" => next_eq.background = val,
            "task_effects" => next_eq.task_effect = val,
            "cursor_trails" => next_eq.cursor_trail = val,
            "click_effects" => next_eq.click_effect = val,
            "avatars" => next_eq.avatar = val,
            "avatar_frames" => next_eq.avatar_frame = val,
            "themes" => next_eq.theme = val,
            "animated_themes" => next_eq.animated_theme = val,
            "banners" => next_eq.banner = val,
            "chat_bubbles" => next_eq.chat_bubble = val,
            "pets" => next_eq.pet_id = val,
            "bgm_packs" => next_eq.bgm_pack = val,
            "voice_packs" => next_eq.voice_pack = val,
            "stickers" => {
                if !next_eq.stickers.iter().any(|s| s == &val) && next_eq.stickers.len() < MAX_STICKERS
                {
                    next_eq.stickers.push(val);
                }
            }
            _ => {
                return Err(AppError::validation(
                    "INVALID_CATEGORY",
                    "Danh mục vật phẩm không hỗ trợ trang bị trực tiếp.",
                ));
            }
        }
        return Ok((Some(next_eq), None));
    }

    Err(AppError::item_not_owned(
        trimmed.to_string(),
        format!("Bạn chưa sở hữu vật phẩm '{trimmed}' nên không thể trang bị."),
    ))
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct UnifiedShopEquipRequest {
    #[serde(default)]
    pub item_id: Option<String>,
    #[serde(default)]
    pub equipped: Option<EquippedLoadout>,
    #[serde(default, alias = "exam_equipped")]
    pub equipped_exam_loadout: Option<ExamLoadoutPatch>,
    #[serde(default)]
    pub presets: Option<Vec<LoadoutPreset>>,
    #[serde(default)]
    pub onboarding_completed_v1: Option<bool>,
    #[serde(default)]
    pub read_handbook_chapters: Option<Vec<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub custom_avatar_url: Option<Option<String>>,
    #[serde(default)]
    pub updated_at_ms: Option<i64>,
    #[serde(default)]
    pub explicit_clear: Option<bool>,
}

/// `PUT /api/shop/equip` — Unified equip for both profile/space/audio (`equipped`) and Exam Room (`equipped_exam_loadout`).
/// Strictly enforces unified ownership lock (`403 ITEM_NOT_OWNED`) and NEVER drops explicit equip due to clock skew!
pub async fn unified_shop_equip(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UnifiedShopEquipRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let mut wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    let mut effective_equipped = req.equipped;
    let mut effective_exam_patch = req.equipped_exam_loadout;

    if let Some(ref single_id) = req.item_id {
        if !single_id.trim().is_empty() {
            let (eq_opt, ex_opt) = match validate_single_item_equip_with_overrides(
                &wallet, single_id, &overrides,
            ) {
                Ok(pair) => pair,
                Err(_) => {
                    wallet = refresh_wallet_hot(&state, &db, &auth.user.id).await?;
                    validate_single_item_equip_with_overrides(&wallet, single_id, &overrides)?
                }
            };
            if let Some(eq) = eq_opt {
                if effective_equipped.is_none() {
                    effective_equipped = Some(eq);
                }
            }
            if let Some(ex) = ex_opt {
                let patch = effective_exam_patch.get_or_insert_with(ExamLoadoutPatch::default);
                if patch.exam_theme.is_none() && ex.exam_theme != wallet.exam_equipped.exam_theme {
                    patch.exam_theme = Some(ex.exam_theme);
                }
                if patch.answer_effect.is_none()
                    && ex.answer_effect != wallet.exam_equipped.answer_effect
                {
                    patch.answer_effect = Some(ex.answer_effect);
                }
                if patch.transition_effect.is_none()
                    && ex.transition_effect != wallet.exam_equipped.transition_effect
                {
                    patch.transition_effect = Some(ex.transition_effect);
                }
                if patch.timer_skin.is_none() && ex.timer_skin != wallet.exam_equipped.timer_skin {
                    patch.timer_skin = Some(ex.timer_skin);
                }
                if patch.celebration_effect.is_none()
                    && ex.celebration_effect != wallet.exam_equipped.celebration_effect
                {
                    patch.celebration_effect = Some(ex.celebration_effect);
                }
            }
        }
    }

    let equip_req = EquipRequest {
        equipped: effective_equipped,
        equipped_exam_loadout: effective_exam_patch,
        presets: req.presets,
        onboarding_completed_v1: req.onboarding_completed_v1,
        read_handbook_chapters: req.read_handbook_chapters,
        custom_avatar_url: req.custom_avatar_url,
        updated_at_ms: req.updated_at_ms,
        explicit_clear: req.explicit_clear,
    };

    let resp = process_equip(&db, &auth.user.id, equip_req, true, &overrides).await?;
    state.cache.invalidate_user(&auth.user.id).await;
    state.cache.put_wallet_hot(&resp.wallet).await;
    Ok(Json(json!({
        "ok": resp.ok,
        "applied": resp.applied,
        "conflict_resolved": resp.conflict_resolved,
        "balance": resp.wallet.balance,
        "mld_balance": resp.wallet.mld_balance,
        "equipped": resp.wallet.equipped,
        "exam_equipped": resp.wallet.exam_equipped,
        "equipped_exam_loadout": resp.equipped_exam_loadout,
        "inventory": resp.wallet.inventory,
        "cosmetic_tiers": resp.wallet.cosmetic_tiers,
        "wallet": resp.wallet,
    })))
}

#[derive(Deserialize)]
pub struct UpgradeCosmeticRequest {
    pub item_id: String,
    /// Optional v7 target tier (`2..=7`); defaults to `current_tier + 1`.
    #[serde(default)]
    pub target_tier: Option<u8>,
    #[serde(default)]
    #[allow(dead_code)]
    pub idempotency_key: Option<String>,
}

pub const V7_MAX_COSMETIC_TIER: u8 = 7;

/// Pure v9.0 Anti-Inflation Evolution Tier 1 -> 7 Siêu Việt (SSS) cost schedule:
/// - `1 -> 2`: `800 MLC + 0 MLD` ("Bậc 2 · Tinh Anh")
/// - `2 -> 3`: `2400 MLC + 10 MLD` ("Bậc 3 · Sử Thi")
/// - `3 -> 4`: `6500 MLC + 35 MLD` ("Bậc 4 · Tối Thượng")
/// - `4 -> 5`: `16000 MLC + 95 MLD` ("Bậc 5 · Huyền Thoại")
/// - `5 -> 6`: `38000 MLC + 240 MLD` ("Bậc 6 · Thần Thoại")
/// - `6 -> 7`: `85000 MLC + 520 MLD` ("Bậc 7 · Siêu Việt")
/// - `>= 7`: rejected with `400 MAX_TIER_REACHED`.
pub fn cosmetic_upgrade_cost(current_tier: u8) -> AppResult<(u8, i64, i64, &'static str)> {
    let cur = current_tier.max(1);
    match cur {
        1 => Ok((2, 800, 0, "Bậc 2 · Tinh Anh")),
        2 => Ok((3, 2400, 10, "Bậc 3 · Sử Thi")),
        3 => Ok((4, 6500, 35, "Bậc 4 · Tối Thượng")),
        4 => Ok((5, 16000, 95, "Bậc 5 · Huyền Thoại")),
        5 => Ok((6, 38000, 240, "Bậc 6 · Thần Thoại")),
        6 => Ok((7, 85000, 520, "Bậc 7 · Siêu Việt")),
        _ => Err(AppError::validation(
            "MAX_TIER_REACHED",
            "Vật phẩm này đã đạt bậc tiến hóa Siêu Việt tối đa (Bậc 7 · SSS).",
        )),
    }
}

/// Computes exact cumulative MLC & MLD cost for a direct single-tx jump `current_tier -> target_tier` (`2..=7`).
pub fn cosmetic_upgrade_direct_cost(
    current_tier: u8,
    target_tier: u8,
) -> AppResult<(u8, i64, i64, &'static str)> {
    let cur = current_tier.max(1);
    if cur >= V7_MAX_COSMETIC_TIER {
        return Err(AppError::validation(
            "MAX_TIER_REACHED",
            "Vật phẩm này đã đạt bậc tiến hóa Siêu Việt tối đa (Bậc 7 · SSS).",
        ));
    }
    if target_tier <= cur || target_tier > V7_MAX_COSMETIC_TIER {
        return Err(AppError::validation(
            "INVALID_TARGET_TIER",
            format!(
                "Bậc mục tiêu phải lớn hơn bậc hiện tại ({cur}) và tối đa là Bậc {V7_MAX_COSMETIC_TIER}."
            ),
        ));
    }
    let mut total_mlc = 0_i64;
    let mut total_mld = 0_i64;
    let mut final_label = "Bậc 2 · Tinh Anh";
    for step in cur..target_tier {
        let (_, step_mlc, step_mld, lbl) = cosmetic_upgrade_cost(step)?;
        total_mlc = total_mlc.saturating_add(step_mlc);
        total_mld = total_mld.saturating_add(step_mld);
        final_label = lbl;
    }
    Ok((target_tier, total_mlc, total_mld, final_label))
}

/// Resolves current cosmetic tier (1..=7) across `wallet.inventory` and `wallet.cosmetic_tiers`
/// using canonical normalized key matching (immune to case/trim/prefix/hyphen drift).
pub fn current_cosmetic_tier(wallet: &UserWalletDoc, raw_id: &str) -> u8 {
    let trimmed = raw_id.trim();
    let canon = crate::models_v3::canonicalize_inventory_id(trimmed);
    let norm = canonical_item_norm_key(trimmed);
    let mut best = wallet.inventory.get(&canon).map(|e| e.tier).unwrap_or(1);
    if !norm.is_empty() {
        for (k, entry) in &wallet.inventory {
            if canonical_item_norm_key(k) == norm || canonical_item_norm_key(&entry.item_id) == norm
            {
                best = best.max(entry.tier);
            }
        }
        for (k, &tier) in &wallet.cosmetic_tiers {
            if k == trimmed || k == &canon || canonical_item_norm_key(k) == norm {
                best = best.max(tier);
            }
        }
    }
    best.clamp(1, V7_MAX_COSMETIC_TIER)
}

/// Validates ownership (`has_ownership`), current tier (< 7), and dual-currency balance (`balance >= cost_mlc && mld_balance >= cost_mld`).
#[allow(dead_code)]
pub fn validate_cosmetic_upgrade(
    wallet: &UserWalletDoc,
    item_id: &str,
) -> AppResult<(u8, u8, i64, i64, &'static str)> {
    validate_cosmetic_upgrade_target(wallet, item_id, None, &[])
}

/// Server-authoritative deterministic idempotency key for a cosmetic tier transition.
/// NEVER trusts arbitrary client-supplied keys so concurrent requests with distinct client keys
/// can NEVER double-charge the same tier upgrade!
pub fn canonical_upgrade_idempotency_key(user_id: &str, item_id: &str, next_tier: u8) -> String {
    format!(
        "upgrade:{}:{}:t{}",
        user_id.trim(),
        crate::models_v3::canonicalize_inventory_id(item_id),
        next_tier
    )
}

#[allow(dead_code)]
pub fn validate_cosmetic_upgrade_with_overrides(
    wallet: &UserWalletDoc,
    item_id: &str,
    overrides: &[ShopItemOverrideDoc],
) -> AppResult<(u8, u8, i64, i64, &'static str)> {
    validate_cosmetic_upgrade_target(wallet, item_id, None, overrides)
}

pub fn validate_cosmetic_upgrade_target(
    wallet: &UserWalletDoc,
    item_id: &str,
    target_tier: Option<u8>,
    overrides: &[ShopItemOverrideDoc],
) -> AppResult<(u8, u8, i64, i64, &'static str)> {
    let trimmed = item_id.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_ITEM_ID_LEN {
        return Err(AppError::validation("INVALID_ITEM_ID", "Mã vật phẩm không hợp lệ."));
    }
    if !wallet_owns_item(wallet, trimmed, overrides) {
        return Err(AppError::validation(
            "ITEM_NOT_OWNED",
            "Bạn cần sở hữu vật phẩm này trước khi tiến hóa bậc hiệu ứng.",
        ));
    }
    let current_tier = current_cosmetic_tier(wallet, trimmed);
    let desired_tier = target_tier.unwrap_or_else(|| current_tier.saturating_add(1));
    let (next_tier, cost_mlc, cost_mld, label) = if target_tier.is_some() {
        cosmetic_upgrade_direct_cost(current_tier, desired_tier)?
    } else {
        cosmetic_upgrade_cost(current_tier)?
    };
    if wallet.balance < cost_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MetaLearn Coin không đủ để tiến hóa {label} (cần {cost_mlc} MLC, hiện có {} MLC).",
                wallet.balance
            ),
        ));
    }
    if wallet.mld_balance < cost_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức (MLD) không đủ để tiến hóa {label} (cần {cost_mld} MLD, hiện có {} MLD).",
                wallet.mld_balance
            ),
        ));
    }
    Ok((current_tier, next_tier, cost_mlc, cost_mld, label))
}

/// `POST /api/economy/upgrade-cosmetic` & `POST /api/shop/upgrade-direct` —
/// Hard Sink: evolves an owned/free/equipped cosmetic Tier 1 -> 2..=7 in 1 single atomic DB update.
/// Auto-heals stale L1 cache by refreshing from MongoDB before rejecting, preserves `equipped`/`exam_equipped`,
/// and writes through immediately to all L1 caches!
pub async fn upgrade_cosmetic_tier(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UpgradeCosmeticRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let raw_item_id = req.item_id.trim();
    let canonical_id = resolve_canonical_item_id(raw_item_id);
    let item_id = if canonical_id.is_empty() {
        raw_item_id
    } else {
        canonical_id.as_str()
    };

    let db = state.db.get().await?;
    let mut wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    // Self-heal stale L1 wallet cache (e.g. items granted via giftcode/admin/exam-shop/inbox/outbox):
    // bypass L1 cache and re-read MongoDB once (with auto-migrate-on-read) before ever rejecting!
    let (current_tier, next_tier, cost_mlc, cost_mld, tier_label) =
        match validate_cosmetic_upgrade_target(&wallet, item_id, req.target_tier, &overrides) {
            Ok(valid) => valid,
            Err(_) => {
                wallet = refresh_wallet_hot(&state, &db, &auth.user.id).await?;
                validate_cosmetic_upgrade_target(&wallet, item_id, req.target_tier, &overrides)?
            }
        };

    // P0.1: If item is owned via free/equipped/legacy/preset and missing from `owned_items`, atomically `$addToSet` it!
    let backfill_keys =
        if !catalog_registry::wallet_explicitly_lists_item(&wallet.owned_items, item_id) {
            catalog_registry::canonical_keys_for_raw_id(item_id)
        } else {
            Vec::new()
        };

    // ALWAYS use server-derived deterministic idempotency key (prevents concurrent race with distinct client keys!)
    let idemp = canonical_upgrade_idempotency_key(&auth.user.id, item_id, next_tier);

    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "cosmetic_upgrade".to_string(),
            delta_mlc: -cost_mlc,
            delta_mld: -cost_mld,
            cosmetic_tier_upgrade: Some((item_id.to_string(), next_tier)),
            grant_items: backfill_keys.clone(),
            require_unowned_grant_items: false,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "item_id": item_id,
                "from_tier": current_tier,
                "to_tier": next_tier,
                "tier_label": tier_label,
                "title_vi": format!("Tiến hóa vật phẩm \"{item_id}\" lên {tier_label}"),
            }),
            ..Default::default()
        },
    )
    .await?;

    let updated = outcome.wallet;
    let effective_tier = current_cosmetic_tier(&updated, item_id);
    if !outcome.duplicate {
        state.cache.invalidate_admin_caches().await;
        state.realtime.push_user(
            &auth.user.id,
            crate::realtime::RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&updated, "cosmetic_upgrade", &backfill_keys),
            ),
        );
    }

    let delta = if outcome.duplicate {
        Vec::new()
    } else {
        backfill_keys
    };

    Ok(Json(json!({
        "ok": true,
        "upgraded": !outcome.duplicate,
        "duplicate": outcome.duplicate,
        "item_id": item_id,
        "from_tier": current_tier,
        "to_tier": effective_tier,
        "tier": effective_tier,
        "tier_label": tier_label,
        "cost_mlc": if outcome.duplicate { 0 } else { cost_mlc },
        "cost_mld": if outcome.duplicate { 0 } else { cost_mld },
        "balance": updated.balance,
        "mld_balance": updated.mld_balance,
        "owned_items": updated.owned_items,
        "inventory": updated.inventory,
        "inventoryDelta": delta,
        "equipped": updated.equipped,
        "exam_equipped": updated.exam_equipped,
        "cosmetic_tiers": updated.cosmetic_tiers,
        "wallet": updated,
    })))
}

// =========================================================================
// v6.0 THEME COMBO PACKS (/api/shop/combos, /purchase, /apply)
// =========================================================================

pub fn compute_combo_pricing(
    combo: &ThemeComboPack,
    wallet: Option<&UserWalletDoc>,
    overrides: &[ShopItemOverrideDoc],
) -> (i64, i64, i64, i64, Vec<String>, usize, usize) {
    let slot_ids = combo.slots.all_item_ids();
    let total_count = slot_ids.len();
    let mut original_mlc = 0_i64;
    let mut unowned_orig_mlc = 0_i64;
    let mut unowned_ids: Vec<String> = Vec::new();
    let mut owned_count = 0usize;

    for id in &slot_ids {
        let item_mlc = overrides
            .iter()
            .find(|ov| ov.is_active && !ov.is_deleted && ov.id.eq_ignore_ascii_case(id))
            .map(|ov| ov.price_mlc.max(0))
            .or_else(|| catalog_registry::lookup_item(id).map(|it| it.price))
            .unwrap_or(0);
        original_mlc += item_mlc;
        let owned = wallet
            .map(|w| wallet_owns_item(w, id, overrides))
            .unwrap_or(false);
        if owned {
            owned_count += 1;
        } else {
            unowned_orig_mlc += item_mlc;
            unowned_ids.push((*id).to_string());
        }
    }

    let discount_factor = (100_i64 - combo.discount_percent.min(80) as i64).max(20);
    let full_bundle_mlc = ((original_mlc * discount_factor) / 1000) * 10;
    let effective_mlc = if unowned_ids.is_empty() {
        0
    } else if owned_count == 0 {
        full_bundle_mlc
    } else {
        (((unowned_orig_mlc * discount_factor) / 1000) * 10).max(10)
    };

    let full_bundle_mld = combo.bundle_price_mld.max(0);
    let effective_mld = if unowned_ids.is_empty() || full_bundle_mld == 0 {
        0
    } else if owned_count == 0 || total_count == 0 {
        full_bundle_mld
    } else {
        let ratio = (unowned_ids.len() as f64) / (total_count as f64);
        ((full_bundle_mld as f64) * ratio).ceil() as i64
    };

    (
        original_mlc,
        full_bundle_mlc,
        effective_mlc,
        effective_mld,
        unowned_ids,
        owned_count,
        total_count,
    )
}

pub fn build_combo_dto(
    combo: &ThemeComboPack,
    wallet: Option<&UserWalletDoc>,
    overrides: &[ShopItemOverrideDoc],
) -> serde_json::Value {
    let (original_mlc, bundle_mlc, effective_mlc, effective_mld, _unowned, owned_count, total_count) =
        compute_combo_pricing(combo, wallet, overrides);

    let items_detail: Vec<serde_json::Value> = combo
        .slots
        .all_item_ids()
        .into_iter()
        .map(|id| {
            let cat_it = catalog_registry::lookup_item(id);
            let owned = wallet
                .map(|w| catalog_registry::has_ownership(w, id, overrides))
                .unwrap_or(false);
            json!({
                "id": id,
                "name": cat_it.map(|i| i.name).unwrap_or(id),
                "category": cat_it.map(|i| i.category).unwrap_or("other"),
                "rarity": cat_it.map(|i| i.rarity).unwrap_or(combo.rarity),
                "rarity_code": cat_it.map(|i| catalog_registry::rarity_code(i.rarity)).unwrap_or("S"),
                "price_mlc": cat_it.map(|i| i.price).unwrap_or(0),
                "price_mld": catalog_registry::price_mld_for_item(id),
                "vfx_preset": cat_it.map(|i| catalog_v6_data::resolve_vfx_preset(i.id, i.category, i.rarity, i.styles)).unwrap_or_else(|| combo.vfx_preset.to_string()),
                "owned": owned,
            })
        })
        .collect();

    json!({
        "id": combo.id,
        "name": combo.name,
        "tagline": combo.tagline,
        "description": combo.description,
        "rarity": combo.rarity,
        "rarity_code": catalog_registry::rarity_code(combo.rarity),
        "vfx_preset": combo.vfx_preset,
        "beat_sync_preset": combo.beat_sync_preset,
        "accent_colors": combo.accent_colors,
        "discount_percent": combo.discount_percent,
        "original_price_mlc": original_mlc,
        "bundle_price_mlc": bundle_mlc,
        "bundle_price_mld": combo.bundle_price_mld,
        "effective_price_mlc": effective_mlc,
        "effective_price_mld": effective_mld,
        "owned_count": owned_count,
        "total_count": total_count,
        "all_owned": total_count > 0 && owned_count >= total_count,
        "slots": combo.slots,
        "items": items_detail,
    })
}

/// `GET /api/shop/combos` — Lists all 12 curated v6 Theme Combo Packs with live ownership & pro-rated pricing.
pub async fn list_shop_combos(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let (overrides, wallet) = match state.db.get().await {
        Ok(db) => {
            let ov = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
            let w = if let Some(ref user) = opt_auth.0 {
                get_or_init_wallet(&db, &user.id).await.ok()
            } else {
                None
            };
            (ov, w)
        }
        Err(_) => (std::sync::Arc::new(Vec::new()), None),
    };

    let items: Vec<serde_json::Value> = COMBO_PACKS
        .iter()
        .map(|c| build_combo_dto(c, wallet.as_ref(), &overrides))
        .collect();

    Ok(Json(json!({
        "items": items,
        "total": COMBO_PACKS.len(),
    })))
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ComboPurchaseRequest {
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/economy/combos/{id}/purchase` — Atomically purchases all unowned items in any v6 Combo Pack or v7 Bundle
/// under `state.lock_user()`, computes transparent pro-rata refund, and returns `ComboPurchaseReceiptDoc`.
pub async fn purchase_shop_combo(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(combo_id): Path<String>,
    body: Bytes,
) -> AppResult<Json<serde_json::Value>> {
    let req: ComboPurchaseRequest = if body.is_empty() {
        ComboPurchaseRequest::default()
    } else {
        serde_json::from_slice(&body).unwrap_or_default()
    };
    let combo = crate::routes::shop_v7::lookup_unified_combo(&combo_id).ok_or_else(|| {
        AppError::not_found("Không tìm thấy gói Combo giao diện yêu cầu.")
    })?;

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    let (_, receipt, unowned_ids) =
        crate::routes::shop_v7::evaluate_unified_combo_with_receipt(&combo, Some(&wallet), &overrides);
    let eff_mlc = receipt.final_charged_mlc;
    let eff_mld = receipt.final_charged_mld;

    if unowned_ids.is_empty() {
        return Ok(Json(json!({
            "ok": true,
            "purchased": false,
            "already_owned": true,
            "combo_id": combo.id,
            "price_paid_mlc": 0,
            "price_paid_mld": 0,
            "granted_items": Vec::<String>::new(),
            "receipt": receipt,
            "balance": wallet.balance,
            "mld_balance": wallet.mld_balance,
            "owned_items": wallet.owned_items,
            "inventory": wallet.inventory,
            "inventoryDelta": Vec::<String>::new(),
            "equipped": wallet.equipped,
            "exam_equipped": wallet.exam_equipped,
            "cosmetic_tiers": wallet.cosmetic_tiers,
            "wallet": wallet,
        })));
    }

    if wallet.balance < eff_mlc {
        return Err(AppError::validation(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MetaLearn Coin không đủ để mua gói \"{}\" (cần {eff_mlc} MLC, hiện có {} MLC).",
                combo.name, wallet.balance
            ),
        ));
    }
    if wallet.mld_balance < eff_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức không đủ để mua gói \"{}\" (cần {eff_mld} MLD, hiện có {} MLD).",
                combo.name, wallet.mld_balance
            ),
        ));
    }

    let mut grant_keys: Vec<String> = Vec::new();
    let mut inv_grants: Vec<(String, u32, String)> = Vec::new();
    for id in &unowned_ids {
        inv_grants.push((id.clone(), 1, "bundle".to_string()));
        for k in catalog_registry::canonical_keys_for_raw_id(id) {
            if !grant_keys.contains(&k) {
                grant_keys.push(k);
            }
        }
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| format!("combo_buy:{}:{}:{}", auth.user.id, combo.id, unowned_ids.len()));

    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "COMBO_PURCHASE".to_string(),
            delta_mlc: -eff_mlc,
            delta_mld: -eff_mld,
            grant_items: grant_keys.clone(),
            inventory_grants: inv_grants,
            require_unowned_grant_items: false,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "combo_id": combo.id,
                "combo_name": combo.name,
                "granted_items": &unowned_ids,
                "price_mlc": eff_mlc,
                "price_mld": eff_mld,
                "refund_mlc": receipt.refund_mlc,
                "refund_mld": receipt.refund_mld,
                "title_vi": format!("Mua gói Combo \"{}\"", combo.name),
            }),
            ..Default::default()
        },
    )
    .await?;

    let updated = outcome.wallet;
    if !outcome.duplicate {
        let ws_patch = build_wallet_ws_patch(&updated, "combo_purchase", &grant_keys);
        state.realtime.push_user(
            &auth.user.id,
            crate::realtime::RealtimeEvent::new("wallet:updated", None, ws_patch),
        );
    }

    let delta = if outcome.duplicate { Vec::new() } else { grant_keys };
    Ok(Json(json!({
        "ok": true,
        "purchased": !outcome.duplicate,
        "already_owned": outcome.duplicate,
        "combo_id": combo.id,
        "price_paid_mlc": if outcome.duplicate { 0 } else { eff_mlc },
        "price_paid_mld": if outcome.duplicate { 0 } else { eff_mld },
        "granted_items": unowned_ids,
        "receipt": receipt,
        "balance": updated.balance,
        "mld_balance": updated.mld_balance,
        "owned_items": updated.owned_items,
        "inventory": updated.inventory,
        "inventoryDelta": delta,
        "equipped": updated.equipped,
        "exam_equipped": updated.exam_equipped,
        "cosmetic_tiers": updated.cosmetic_tiers,
        "wallet": updated,
    })))
}

/// Pure helper applying owned slots of a `ThemeComboPack` onto a wallet's `EquippedLoadout`
/// WITHOUT wiping any unrelated slots.
pub fn apply_combo_to_loadout(
    wallet: &UserWalletDoc,
    combo: &ThemeComboPack,
    overrides: &[ShopItemOverrideDoc],
) -> (EquippedLoadout, Vec<String>, Vec<String>) {
    let mut next = wallet.equipped.clone();
    let mut applied_slots: Vec<String> = Vec::new();
    let mut skipped_unowned: Vec<String> = Vec::new();

    let s = combo.slots;
    let mut try_slot = |slot_name: &str, item_id: &str, target: &mut String| {
        if item_id.is_empty() {
            return;
        }
        if wallet_owns_item(wallet, item_id, overrides) {
            *target = item_id.strip_prefix("theme:").unwrap_or(item_id).to_string();
            applied_slots.push(slot_name.to_string());
        } else {
            skipped_unowned.push(item_id.to_string());
        }
    };

    try_slot("animated_theme", s.animated_theme, &mut next.animated_theme);
    try_slot("theme", s.theme, &mut next.theme);
    try_slot("avatar_frame", s.avatar_frame, &mut next.avatar_frame);
    try_slot("banner", s.banner, &mut next.banner);
    try_slot("title", s.title, &mut next.title);
    try_slot("chat_bubble", s.chat_bubble, &mut next.chat_bubble);
    try_slot("bgm_pack", s.bgm_pack, &mut next.bgm_pack);
    try_slot("badge", s.badge, &mut next.badge);
    try_slot("pet_id", s.pet_id, &mut next.pet_id);

    (next, applied_slots, skipped_unowned)
}

/// `POST /api/economy/combos/{id}/apply` — 1-click equips all owned items in a combo WITHOUT wiping unrelated slots.
pub async fn apply_shop_combo(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(combo_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let combo = catalog_v6_data::lookup_combo_pack(&combo_id).ok_or_else(|| {
        AppError::not_found("Không tìm thấy gói Combo giao diện yêu cầu.")
    })?;

    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    let (next_equipped, applied_slots, skipped_unowned) =
        apply_combo_to_loadout(&wallet, combo, &overrides);

    if applied_slots.is_empty() {
        return Err(AppError::item_not_owned(
            combo.id.to_string(),
            format!(
                "Bạn chưa sở hữu vật phẩm nào trong gói \"{}\". Hãy mở khóa gói trước khi áp dụng.",
                combo.name
            ),
        ));
    }

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let bson_eq = to_bson(&next_equipped)
        .map_err(|_| AppError::internal("Không thể mã hóa cấu hình trang bị."))?;

    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "equipped": bson_eq,
                    "updated_at": &now,
                    "updated_at_ms": now_ms.max(wallet.updated_at_ms),
                },
                "$inc": { "version": 1_i64 }
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví người dùng."))?;

    sync_wallet_caches_after_mutation(&state, &updated).await;
    state.realtime.push_user(
        &auth.user.id,
        crate::realtime::RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&updated, "combo_apply", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "combo_id": combo.id,
        "applied_slots": applied_slots,
        "skipped_unowned": skipped_unowned,
        "equipped": updated.equipped,
        "wallet": updated,
    })))
}

// =========================================================================
// COMPREHENSIVE UNIT TESTS
// =========================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::StatusCode;
    use axum::response::IntoResponse;
    use mongodb::bson::{from_document, to_document};

    fn sample_wallet(balance: i64, owned: Vec<&str>) -> UserWalletDoc {
        UserWalletDoc {
            id: "w-1".to_string(),
            user_id: "u-1".to_string(),
            balance,
            total_earned: balance,
            mld_balance: 0,
            mld_total_earned: 0,
            exp: 0,
            daily_streak: 2,
            last_checkin_date: Some("2026-12-23".to_string()),
            owned_items: owned.into_iter().map(str::to_string).collect(),
            inventory: HashMap::new(),
            gacha_pity: HashMap::new(),
            claimed_compendium_milestones: Vec::new(),
            study_pass_premium_months: Vec::new(),
            equipped: EquippedLoadout::default(),
            exam_equipped: Default::default(),
            presets: Vec::new(),
            max_preset_slots: 3,
            pet_breakthrough_ranks: HashMap::new(),
            onboarding_completed_v1: false,
            read_handbook_chapters: vec!["ch_intro".to_string()],
            claimed_milestones: Vec::new(),
            daily_caps_date: "2026-12-23".to_string(),
            daily_caps_used: HashMap::new(),
            daily_mlc_earned: 0,
            daily_target_counts: HashMap::new(),
            cosmetic_tiers: HashMap::new(),
            streak_shields_month_key: String::new(),
            streak_shields_bought_this_month: 0,
            arena_tickets: 0,
            mystery_pity: HashMap::new(),
            streak_freezes: 0,
            double_mlc_until_ms: None,
            ai_pro_credits: 0,
            extra_playlist_slots: 0,
            daily_gift_sent_date: String::new(),
            daily_gift_sent_mlc: 0,
            pet_state: None,
            audio_prefs: None,
            bio: String::new(),
            profile_privacy: "public".to_string(),
            showcased_badges: Vec::new(),
            elo_rating: 1000,
            duel_wins: 0,
            duel_losses: 0,
            duel_reward_date: String::new(),
            duel_reward_wins_today: 0,
            focus_reward_date: String::new(),
            focus_reward_count_today: 0,
            schema_version: 5,
            version: 3,
            updated_at_ms: 1_700_000_000_000,
            created_at: "2026-12-20T00:00:00Z".to_string(),
            updated_at: "2026-12-23T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn streak_multiplier_curve_matches_contract() {
        assert_eq!(compute_streak_multiplier(0), 1.0);
        assert_eq!(compute_streak_multiplier(1), 1.0);
        assert_eq!(compute_streak_multiplier(2), 1.0);
        assert_eq!(compute_streak_multiplier(3), 1.2);
        assert_eq!(compute_streak_multiplier(4), 1.2);
        assert_eq!(compute_streak_multiplier(5), 1.5);
        assert_eq!(compute_streak_multiplier(6), 1.5);
        assert_eq!(compute_streak_multiplier(7), 2.0);
        assert_eq!(compute_streak_multiplier(13), 2.0);
        assert_eq!(compute_streak_multiplier(14), 2.5);
        assert_eq!(compute_streak_multiplier(99), 2.5);

        // Verify exact MLC payout per tier: 20, 24, 30, 40, 50
        let payouts: Vec<i64> = [1, 3, 5, 7, 14]
            .into_iter()
            .map(|s| (DAILY_CHECKIN_BASE_MLC * compute_streak_multiplier(s)).round() as i64)
            .collect();
        assert_eq!(payouts, vec![20, 24, 30, 40, 50]);
    }

    #[test]
    fn reward_rules_cover_all_12_reasons_and_reject_unknown() {
        let expected = [
            ("onboarding_complete", (100, 1, true)),
            ("handbook_chapter_first", (40, 1, true)),
            ("handbook_chapter_read", (15, 5, true)),
            ("daily_checkin", (20, 1, false)),
            ("complete_module", (50, 10, false)),
            ("exam_submit", (30, 10, false)),
            ("exam_high_score", (40, 10, false)),
            ("practice_combo", (15, 15, false)),
            ("mistake_review", (15, 20, false)),
            ("pomodoro_complete", (25, 12, false)),
            ("create_content", (35, 6, false)),
            ("milestone_claim", (50, 50, true)),
        ];
        assert_eq!(expected.len(), 12);
        for (reason, rule) in expected {
            assert_eq!(reward_rule(reason), Some(rule), "mismatch for {reason}");
        }
        assert_eq!(reward_rule("unknown_cheat"), None);
        assert_eq!(reward_rule(""), None);
        assert_eq!(reward_rule("admin_infinite_coins"), None);
    }

    #[test]
    fn anti_abuse_amount_clamping_and_milestone_tiers() {
        // Forged huge client amount on standard reason MUST be ignored -> exact server base_amount
        let (awarded, mult, mid) =
            compute_authoritative_reward("complete_module", Some(999_999), 10, &json!({}))
                .expect("standard reward");
        assert_eq!(awarded, 50);
        assert_eq!(mult, 1.0);
        assert!(mid.is_none());

        // Negative client amount rejected
        assert!(compute_authoritative_reward("exam_submit", Some(-10), 1, &json!({})).is_err());

        // Unknown reason rejected
        assert!(compute_authoritative_reward("hack_coins", Some(100), 1, &json!({})).is_err());

        // exam_high_score enforces >= 80% when score_percent is supplied
        assert!(compute_authoritative_reward(
            "exam_high_score",
            Some(500),
            1,
            &json!({ "score_percent": 79.5 })
        )
        .is_err());
        let (high_amt, _, _) = compute_authoritative_reward(
            "exam_high_score",
            Some(500),
            1,
            &json!({ "score_percent": 85.0 }),
        )
        .expect("high score >= 80%");
        assert_eq!(high_amt, 40);

        // milestone_claim requires milestone_id, rejects forged >300 or <50, enforces canonical tiers
        assert!(compute_authoritative_reward("milestone_claim", Some(100), 1, &json!({})).is_err());
        assert!(compute_authoritative_reward(
            "milestone_claim",
            Some(9999),
            1,
            &json!({ "milestone_id": "custom_ms" })
        )
        .is_err());
        assert!(compute_authoritative_reward(
            "milestone_claim",
            Some(25),
            1,
            &json!({ "milestone_id": "custom_ms" })
        )
        .is_err());

        // Canonical milestone ignores forged client amount
        let (ms_amt, _, ms_id) = compute_authoritative_reward(
            "milestone_claim",
            Some(300),
            1,
            &json!({ "milestone_id": "streak_7" }),
        )
        .expect("canonical streak_7");
        assert_eq!(ms_amt, 100);
        assert_eq!(ms_id.as_deref(), Some("streak_7"));

        // Custom milestone within 50..=300 snaps cleanly to fixed 25-MLC tiers
        let (custom_amt, _, _) = compute_authoritative_reward(
            "milestone_claim",
            Some(160),
            1,
            &json!({ "milestone_id": "custom_badge_master" }),
        )
        .expect("custom tier");
        assert_eq!(custom_amt, 150);
    }

    #[test]
    fn utc7_date_and_streak_continuity_and_reset_logic() {
        // 2026-12-23T16:59:59Z is 23:59:59 UTC+7 -> 2026-12-23
        let before_vn_midnight = chrono::DateTime::parse_from_rfc3339("2026-12-23T16:59:59Z")
            .unwrap()
            .timestamp_millis();
        // 2026-12-23T17:00:00Z is 00:00:00 UTC+7 -> 2026-12-24
        let at_vn_midnight = chrono::DateTime::parse_from_rfc3339("2026-12-23T17:00:00Z")
            .unwrap()
            .timestamp_millis();
        assert_eq!(utc7_date_from_ms(before_vn_midnight), "2026-12-23");
        assert_eq!(utc7_date_from_ms(at_vn_midnight), "2026-12-24");

        // First-ever check-in
        assert_eq!(compute_next_streak(None, 0, "2026-12-24"), (1, false));
        // Same day -> already checked in, streak preserved
        assert_eq!(
            compute_next_streak(Some("2026-12-24"), 6, "2026-12-24"),
            (6, true)
        );
        // Consecutive day across year boundary -> increments streak
        assert_eq!(
            compute_next_streak(Some("2026-12-31"), 13, "2027-01-01"),
            (14, false)
        );
        // Consecutive day across leap-year Feb 29 -> increments streak
        assert_eq!(
            compute_next_streak(Some("2024-02-28"), 4, "2024-02-29"),
            (5, false)
        );
        // Missed 1 day -> resets streak to 1
        assert_eq!(
            compute_next_streak(Some("2026-12-22"), 12, "2026-12-24"),
            (1, false)
        );
        // Future clock skew -> guarded as already checked in
        assert_eq!(
            compute_next_streak(Some("2026-12-25"), 5, "2026-12-24"),
            (5, true)
        );
    }

    #[test]
    fn purchase_validation_insufficient_coins_duplicate_and_theme_keys() {
        let wallet = sample_wallet(500, vec!["theme:light", "title_ban_doc_cham"]);

        // Insufficient coins against authoritative catalog price (title_huyen_thoai_meta = 1250 MLC)
        // Even if client tries to spoof price = 0, server uses authoritative 1250 MLC!
        assert_eq!(
            validate_purchase(&wallet, "title_huyen_thoai_meta", "titles", 0).unwrap(),
            PurchaseValidation::InsufficientCoins {
                balance: 500,
                price: 1250
            }
        );

        // Duplicate item purchase
        assert_eq!(
            validate_purchase(&wallet, "title_ban_doc_cham", "titles", 60).unwrap(),
            PurchaseValidation::AlreadyOwned
        );

        // Free starter item is already owned
        assert_eq!(
            validate_purchase(&wallet, "light", "theme", 0).unwrap(),
            PurchaseValidation::AlreadyOwned
        );

        // Valid theme purchase adds both bare and theme:<id> AND uses server price 450 (ignores spoofed 10)
        assert_eq!(
            validate_purchase(&wallet, "cyberpunk", "theme", 10).unwrap(),
            PurchaseValidation::Proceed {
                item_keys: vec!["cyberpunk".to_string(), "theme:cyberpunk".to_string()],
                authoritative_price: 450,
            }
        );

        // New v3.0/v9.0 shop categories (pets, banners, animated_themes)
        // v9 anti-inflation raised pet_cao_bac_cuc to 540 MLC -> 500 MLC wallet is rejected, 600 MLC wallet proceeds
        assert_eq!(
            validate_purchase(&wallet, "pet_cao_bac_cuc", "pets", 380).unwrap(),
            PurchaseValidation::InsufficientCoins {
                balance: 500,
                price: 540,
            }
        );
        let wallet_600 = sample_wallet(600, vec![]);
        assert_eq!(
            validate_purchase(&wallet_600, "pet_cao_bac_cuc", "pets", 380).unwrap(),
            PurchaseValidation::Proceed {
                item_keys: vec!["pet_cao_bac_cuc".to_string()],
                authoritative_price: 540,
            }
        );
        assert_eq!(
            validate_purchase(&wallet, "anim_theme_cuc_quang_song", "animated_themes", 0)
                .unwrap(),
            PurchaseValidation::Proceed {
                item_keys: vec![
                    "anim_theme_cuc_quang_song".to_string(),
                    "theme:anim_theme_cuc_quang_song".to_string()
                ],
                authoritative_price: 360,
            }
        );

        // Unknown item, invalid price bounds, mismatched category & unknown category rejected
        assert!(validate_purchase(&wallet, "fake_hacked_item", "titles", 0).is_err());
        assert!(validate_purchase(&wallet, "badge_la_ban_so", "titles", 60).is_err());
        assert!(validate_purchase(&wallet, "badge_la_ban_so", "badges", -5).is_err());
        assert!(validate_purchase(&wallet, "badge_la_ban_so", "badges", 10_001).is_err());
        assert!(validate_purchase(&wallet, "x", "nonexistent_cat", 50).is_err());
    }

    #[test]
    fn equip_ownership_lock_rejects_unowned_with_403_item_not_owned() {
        let wallet = sample_wallet(
            0,
            vec!["theme:light", "theme:nord", "title_ban_doc_cham", "pet_cao_bac_cuc"],
        );

        // Free starters + owned items are allowed
        let allowed = EquippedLoadout {
            theme: "nord".to_string(),
            animated_theme: "anim_theme_sao_dem_tinh_lang".to_string(),
            title: "title_ban_doc_cham".to_string(),
            badge: "badge_khoi_hanh".to_string(),
            banner: "banner_binh_minh_hoc_thuat".to_string(),
            chat_bubble: "bubble_tinh_gian_xanh".to_string(),
            stickers: vec!["sticker_hoc_tap_co_ban".to_string()],
            pet_id: "pet_cao_bac_cuc".to_string(),
            bgm_pack: "bgm_lofi_hoc_tap".to_string(),
            ..Default::default()
        };
        assert!(validate_loadout_ownership(&wallet, &allowed).is_ok());

        // Unowned paid theme MUST return 403 ITEM_NOT_OWNED with exact item_id
        let unowned_theme = EquippedLoadout {
            theme: "cyberpunk".to_string(),
            ..Default::default()
        };
        let err = validate_loadout_ownership(&wallet, &unowned_theme).unwrap_err();
        let resp = err.into_response();
        assert_eq!(resp.status(), StatusCode::FORBIDDEN);
        let (code, _, item_id) = app_error_parts(
            &validate_loadout_ownership(&wallet, &unowned_theme).unwrap_err(),
        );
        assert_eq!(code, "ITEM_NOT_OWNED");
        assert_eq!(item_id.as_deref(), Some("cyberpunk"));

        // Unowned Mythic pet MUST be rejected
        let unowned_pet = EquippedLoadout {
            pet_id: "pet_linh_thu_thien_ha".to_string(),
            ..Default::default()
        };
        let (code_pet, _, item_pet) =
            app_error_parts(&validate_loadout_ownership(&wallet, &unowned_pet).unwrap_err());
        assert_eq!(code_pet, "ITEM_NOT_OWNED");
        assert_eq!(item_pet.as_deref(), Some("pet_linh_thu_thien_ha"));

        // Unowned sticker MUST be rejected
        let unowned_sticker = EquippedLoadout {
            stickers: vec![
                "sticker_hoc_tap_co_ban".to_string(),
                "sticker_vu_tru_sieu_viet".to_string(),
            ],
            ..Default::default()
        };
        let (code_st, _, item_st) =
            app_error_parts(&validate_loadout_ownership(&wallet, &unowned_sticker).unwrap_err());
        assert_eq!(code_st, "ITEM_NOT_OWNED");
        assert_eq!(item_st.as_deref(), Some("sticker_vu_tru_sieu_viet"));
    }

    #[test]
    fn outbox_conflict_resolution_presets_and_avatar_validation() {
        let server_ts = 1_700_000_005_000_i64;
        // Stale offline equip MUST NOT overwrite newer server state
        assert!(!should_apply_equip_update(server_ts, Some(server_ts - 1)));
        // Equal or newer timestamp applies
        assert!(should_apply_equip_update(server_ts, Some(server_ts)));
        assert!(should_apply_equip_update(server_ts, Some(server_ts + 500)));
        // Live update without client timestamp applies
        assert!(should_apply_equip_update(server_ts, None));

        // Preset cap strictly enforced at 12
        let raw_presets: Vec<LoadoutPreset> = (0..18)
            .map(|i| LoadoutPreset {
                id: format!("p-{i}"),
                name: format!("Preset {i}"),
                equipped: EquippedLoadout::default(),
                created_at: String::new(),
            })
            .collect();
        let clean_presets = sanitize_presets(raw_presets).expect("presets");
        assert_eq!(clean_presets.len(), MAX_PRESETS);

        // Monotonic handbook chapter union deduplicates without losing existing chapters
        let merged = merge_handbook_chapters(
            &["ch1".to_string(), "ch2".to_string()],
            &["ch2".to_string(), "ch3".to_string()],
        );
        assert_eq!(merged, vec!["ch1", "ch2", "ch3"]);

        // Avatar URL security validation
        assert_eq!(
            validate_custom_avatar_url("/api/media/abc-123").unwrap(),
            Some("/api/media/abc-123".to_string())
        );
        assert_eq!(
            validate_custom_avatar_url("data:image/png;base64,iVBORw0KGgo=").unwrap(),
            Some("data:image/png;base64,iVBORw0KGgo=".to_string())
        );
        assert_eq!(validate_custom_avatar_url("   ").unwrap(), None);
        // Reject SVG XSS, external URLs, path traversal, and >256KB payloads
        assert!(validate_custom_avatar_url("data:image/svg+xml;base64,PHN2Zz4=").is_err());
        assert!(validate_custom_avatar_url("javascript:alert(1)").is_err());
        assert!(validate_custom_avatar_url("https://evil.example/a.png").is_err());
        assert!(validate_custom_avatar_url("/api/media/../../etc/passwd").is_err());
        let oversized = format!("data:image/png;base64,{}", "A".repeat(MAX_CUSTOM_AVATAR_BYTES));
        assert!(validate_custom_avatar_url(&oversized).is_err());
    }

    #[test]
    fn earn_cooldown_and_daily_cap_rollover_work_accurately() {
        // Spam click 500ms after previous award blocked; >= 2000ms allowed
        assert!(check_cooldown_ms(None, 10_000, EARN_COOLDOWN_MS));
        assert!(!check_cooldown_ms(Some(10_000), 10_500, EARN_COOLDOWN_MS));
        assert!(!check_cooldown_ms(Some(10_000), 11_999, EARN_COOLDOWN_MS));
        assert!(check_cooldown_ms(Some(10_000), 12_000, EARN_COOLDOWN_MS));

        // Daily cap reset on UTC+7 date rollover
        let mut wallet = sample_wallet(100, vec!["theme:light"]);
        wallet.daily_caps_used.insert("complete_module".to_string(), 10);
        assert!(!reset_daily_caps_if_new_day(&mut wallet, "2026-12-23"));
        assert_eq!(wallet.daily_caps_used.get("complete_module"), Some(&10));

        assert!(reset_daily_caps_if_new_day(&mut wallet, "2026-12-24"));
        assert_eq!(wallet.daily_caps_date, "2026-12-24");
        assert!(wallet.daily_caps_used.is_empty());
    }

    #[test]
    fn models_v3_json_null_defaults_and_bson_roundtrip() {
        // EquippedLoadout tolerates null and missing JSON fields cleanly
        let eq: EquippedLoadout = serde_json::from_value(json!({
            "title": "title_hoc_gia",
            "badge": null,
            "theme": "cyberpunk"
        }))
        .expect("deserialize EquippedLoadout with null");
        assert_eq!(eq.title, "title_hoc_gia");
        assert_eq!(eq.badge, "");
        assert_eq!(eq.theme, "cyberpunk");
        assert_eq!(eq.custom_avatar_url, None);

        // UserWalletDoc & CoinLedgerEntry BSON roundtrip
        let wallet = sample_wallet(250, vec!["theme:light", "theme:cyberpunk"]);
        let w_doc = to_document(&wallet).expect("wallet to bson");
        let w_back: UserWalletDoc = from_document(w_doc).expect("wallet from bson");
        assert_eq!(w_back.balance, 250);
        assert_eq!(w_back.owned_items.len(), 2);

        let entry = CoinLedgerEntry {
            id: "led-1".to_string(),
            user_id: "u-1".to_string(),
            idempotency_key: "checkin:2026-12-24".to_string(),
            reason: "daily_checkin".to_string(),
            amount: 40,
            balance_after: 290,
            metadata: json!({ "daily_streak": 7, "streak_multiplier": 2.0 }),
            created_at: "2026-12-24T00:00:00Z".to_string(),
            created_at_ms: 1_700_000_000_000,
        };
        let e_doc = to_document(&entry).expect("ledger to bson");
        let e_back: CoinLedgerEntry = from_document(e_doc).expect("ledger from bson");
        assert_eq!(e_back.amount, 40);
        assert_eq!(e_back.metadata["daily_streak"], 7);
    }

    #[test]
    fn anti_inflation_diminishing_returns_and_daily_cap_enforced() {
        // 1st attempt on same exam today -> 100%
        let (a1, f1, cap1) = compute_anti_inflation_award(100, 0, 0, 600, true);
        assert_eq!((a1, f1, cap1), (100, 1.0, false));

        // 2nd attempt on same exam today -> 25%
        let (a2, f2, cap2) = compute_anti_inflation_award(100, 1, 100, 600, true);
        assert_eq!((a2, f2, cap2), (25, 0.25, false));

        // 3rd+ attempt on same exam today -> 0%
        let (a3, f3, cap3) = compute_anti_inflation_award(100, 2, 125, 600, true);
        assert_eq!((a3, f3, cap3), (0, 0.0, false));

        // Daily cap clamps partial remaining balance cleanly
        let (a_clamp, _, cap_partial) = compute_anti_inflation_award(100, 0, 570, 600, true);
        assert_eq!((a_clamp, cap_partial), (30, true));

        // Daily cap already full -> 0 MLC
        let (a_full, _, cap_full) = compute_anti_inflation_award(100, 0, 600, 600, true);
        assert_eq!((a_full, cap_full), (0, true));

        // MLD rare currency only on major milestones
        assert_eq!(mld_for_streak_milestone(1), 0);
        assert_eq!(mld_for_streak_milestone(7), 3);
        assert_eq!(mld_for_streak_milestone(30), 15);
    }

    #[test]
    fn unified_shop_purchase_enforces_insufficient_coins_duplicate_and_server_price() {
        let now_ms = 1_766_700_000_000_i64;
        let wallet = sample_wallet(300, vec!["exam_theme_pastel", "theme:nord"]);

        // 1. Insufficient MLC for Exam Room item (`exam_theme_galaxy` costs 1500 MLC)
        assert_eq!(
            validate_unified_shop_purchase(&wallet, "exam_theme_galaxy", None, false, now_ms)
                .unwrap(),
            UnifiedPurchaseValidation::InsufficientCoins {
                balance: 300,
                price: 1500
            }
        );

        // 2. Insufficient MLC for Main Shop item (`cyberpunk` costs 450 MLC)
        assert_eq!(
            validate_unified_shop_purchase(&wallet, "cyberpunk", Some("theme"), false, now_ms)
                .unwrap(),
            UnifiedPurchaseValidation::InsufficientCoins {
                balance: 300,
                price: 450
            }
        );

        // 3. Duplicate / already owned (exam room & shop & free item) -> idempotent AlreadyOwned
        assert_eq!(
            validate_unified_shop_purchase(&wallet, "exam_theme_pastel", None, false, now_ms)
                .unwrap(),
            UnifiedPurchaseValidation::AlreadyOwned {
                item_id: "exam_theme_pastel".to_string(),
                item_kind: "exam_room",
            }
        );
        assert_eq!(
            validate_unified_shop_purchase(&wallet, "exam_theme_default", None, false, now_ms)
                .unwrap(),
            UnifiedPurchaseValidation::AlreadyOwned {
                item_id: "exam_theme_default".to_string(),
                item_kind: "exam_room",
            }
        );
        assert_eq!(
            validate_unified_shop_purchase(&wallet, "nord", None, false, now_ms).unwrap(),
            UnifiedPurchaseValidation::AlreadyOwned {
                item_id: "theme:nord".to_string(),
                item_kind: "shop",
            }
        );

        // 4. Valid Exam Room item purchase within balance (`trans_fx_smooth_slide` = 160 MLC)
        assert_eq!(
            validate_unified_shop_purchase(&wallet, "trans_fx_smooth_slide", None, false, now_ms)
                .unwrap(),
            UnifiedPurchaseValidation::Proceed {
                item_id: "trans_fx_smooth_slide".to_string(),
                item_name: "Trượt Mượt Lụa".to_string(),
                item_kind: "exam_room",
                category: "transition_effect".to_string(),
                item_keys: vec!["trans_fx_smooth_slide".to_string()],
                authoritative_price: 160,
                authoritative_price_mld: 0,
                is_consumable: false,
            }
        );
    }

    #[test]
    fn unified_shop_equip_rejects_unowned_exam_and_shop_items_with_403_item_not_owned() {
        let wallet = sample_wallet(0, vec!["exam_theme_minimal_zen", "ans_fx_ripple", "theme:nord"]);

        // Free & owned Exam Room items succeed (supports both canonical IDs and skin slugs!)
        let patch_ok: ExamLoadoutPatch = serde_json::from_value(json!({
            "theme": "minimal-zen",
            "answer_effect": "ans_fx_ripple",
            "transition": "default",
            "timer_style": "timer_skin_default",
            "celebration": "celeb_fx_default"
        }))
        .unwrap();
        let resolved = validate_exam_loadout_ownership(&wallet, &patch_ok).expect("owned + free ok");
        assert_eq!(resolved.exam_theme, "exam_theme_minimal_zen");
        assert_eq!(resolved.answer_effect, "ans_fx_ripple");
        assert_eq!(resolved.transition_effect, "trans_fx_default");
        assert_eq!(resolved.timer_skin, "timer_skin_default");
        assert_eq!(resolved.celebration_effect, "celeb_fx_default");

        // Unowned paid Exam Room theme MUST return 403 ITEM_NOT_OWNED
        let patch_unowned: ExamLoadoutPatch = serde_json::from_value(json!({
            "theme": "exam_theme_galaxy"
        }))
        .unwrap();
        let err = validate_exam_loadout_ownership(&wallet, &patch_unowned).unwrap_err();
        let (code, _, item_id) = app_error_parts(&err);
        assert_eq!(code, "ITEM_NOT_OWNED");
        assert_eq!(item_id.as_deref(), Some("exam_theme_galaxy"));
        assert_eq!(err.into_response().status(), StatusCode::FORBIDDEN);

        // Single-item equip rejects unowned Exam Room & Shop items with 403 ITEM_NOT_OWNED
        let err_single_exam = validate_single_item_equip(&wallet, "celeb_fx_aurora").unwrap_err();
        assert_eq!(err_single_exam.code_str(), "ITEM_NOT_OWNED");
        assert_eq!(err_single_exam.into_response().status(), StatusCode::FORBIDDEN);

        let err_single_shop = validate_single_item_equip(&wallet, "cyberpunk").unwrap_err();
        assert_eq!(err_single_shop.code_str(), "ITEM_NOT_OWNED");
        assert_eq!(err_single_shop.into_response().status(), StatusCode::FORBIDDEN);

        // Single-item equip allows owned Shop item
        let (eq_opt, ex_opt) = validate_single_item_equip(&wallet, "nord").expect("owned nord");
        assert_eq!(eq_opt.unwrap().theme, "nord");
        assert!(ex_opt.is_none());
    }

    #[test]
    fn unified_shop_catalog_builds_complete_payload_and_returns_weak_etag_304() {
        let now_ms = 1_766_700_000_000_i64;
        let all_exam = bounty::all_exam_shop_items();
        let wallet = sample_wallet(850, vec!["exam_theme_pastel", "theme:cyberpunk"]);

        let q = UnifiedShopCatalogQuery {
            page: Some(1),
            limit: Some(12),
            ..Default::default()
        };
        let payload = build_unified_shop_catalog_payload(&q, all_exam, Some(&wallet), now_ms);

        // Combined 1,080 Shop items + 21 Exam Room items = 1,101
        assert_eq!(
            payload["total_items"].as_u64().unwrap() as usize,
            catalog_registry::all_items().len() + 21
        );
        assert_eq!(payload["exam_items"].as_array().unwrap().len(), 21);
        assert_eq!(payload["items"].as_array().unwrap().len(), 12);
        assert_eq!(payload["weekly_rotation"]["discount_pct"], 15);
        assert_eq!(payload["tab_counts"]["exam_room"], 21);
        assert!(payload["tab_counts"]["profile"].as_u64().unwrap() > 0);
        assert!(payload["tab_counts"]["space_audio"].as_u64().unwrap() > 0);
        assert!(payload["tab_counts"]["inventory"].as_u64().unwrap() > 0);
        assert_eq!(payload["balance"], 850);
        assert_eq!(
            payload["equipped_exam_loadout"]["theme"],
            "exam_theme_default"
        );

        // Weak ETag generation + 304 Not Modified on matching If-None-Match
        let empty_headers = HeaderMap::new();
        let resp_200 = json_response_with_etag(
            &empty_headers,
            &payload,
            CachePolicy::PUBLIC_CATALOG,
            Some("MISS"),
        );
        assert_eq!(resp_200.status(), StatusCode::OK);
        let etag = resp_200
            .headers()
            .get(axum::http::header::ETAG)
            .unwrap()
            .to_str()
            .unwrap()
            .to_string();
        assert!(etag.starts_with("W/\""));

        let mut req_headers = HeaderMap::new();
        req_headers.insert(
            axum::http::header::IF_NONE_MATCH,
            axum::http::HeaderValue::from_str(&etag).unwrap(),
        );
        let resp_304 = json_response_with_etag(
            &req_headers,
            &payload,
            CachePolicy::PUBLIC_CATALOG,
            Some("HIT"),
        );
        assert_eq!(resp_304.status(), StatusCode::NOT_MODIFIED);
    }

    #[test]
    fn v6_p02_upgrade_accepts_equipped_or_free_and_combo_apply_preserves_unrelated_slots() {
        // 1. P0.2: Item already equipped in `wallet.equipped` (even if absent from `owned_items`) MUST pass upgrade validation!
        let mut wallet = sample_wallet(3000, vec![]);
        wallet.mld_balance = 20;
        wallet.equipped.avatar_frame = "v6_frame_ngan_ha_vo_cuc".to_string();
        wallet.equipped.avatar = "v6_ava_chi_ton_ngan_ha".to_string();
        wallet.equipped.custom_avatar_url = Some("/api/media/user_custom.png".to_string());
        wallet.equipped.stickers = vec!["sticker_hoc_tap_co_ban".to_string()];
        wallet.equipped.voice_pack = "voice_vi_hoaimy".to_string();

        let (cur, next, c_mlc, c_mld, _) =
            validate_cosmetic_upgrade(&wallet, "v6_frame_ngan_ha_vo_cuc")
                .expect("equipped item must pass P0.2 upgrade check");
        assert_eq!((cur, next, c_mlc, c_mld), (1, 2, 800, 0));

        // Free item absent from owned_items also passes upgrade check
        assert!(validate_cosmetic_upgrade(&wallet, "title_hoc_gia_tre").is_ok());
        // Paid unowned unequipped item still rejected
        assert_eq!(
            validate_cosmetic_upgrade(&wallet, "v6_pet_hac_long_chi_ton")
                .unwrap_err()
                .code_str(),
            "ITEM_NOT_OWNED"
        );

        // 2. Equipping voice_packs & limited items maps to exact target slots!
        let mut voice_wallet = sample_wallet(0, vec!["lim_v6_frame_hac_long_chi_ton"]);
        let (eq_voice, _) = validate_single_item_equip(&voice_wallet, "voice_vi_hoaimy")
            .expect("free voice pack equips");
        assert_eq!(eq_voice.unwrap().voice_pack, "voice_vi_hoaimy");

        let (eq_lim, _) =
            validate_single_item_equip(&voice_wallet, "lim_v6_frame_hac_long_chi_ton")
                .expect("owned limited frame equips into avatar_frame slot");
        assert_eq!(eq_lim.unwrap().avatar_frame, "lim_v6_frame_hac_long_chi_ton");
        voice_wallet.owned_items.clear();
        assert!(validate_single_item_equip(&voice_wallet, "lim_v6_frame_hac_long_chi_ton").is_err());

        // 3. Theme Combo Pack pricing & 1-click Apply preserves unrelated slots!
        let combo = catalog_v6_data::lookup_combo_pack("combo_ngan_ha_vo_cuc").unwrap();
        let (orig_mlc, bundle_mlc, eff_mlc, eff_mld, unowned, owned_cnt, tot_cnt) =
            compute_combo_pricing(combo, Some(&wallet), &[]);
        assert!(orig_mlc > bundle_mlc && bundle_mlc > 0);
        assert_eq!(owned_cnt, 1); // wallet has v6_frame_ngan_ha_vo_cuc equipped!
        assert_eq!(unowned.len(), tot_cnt - 1);
        assert!(eff_mlc < bundle_mlc && eff_mlc > 0);
        assert!(eff_mld <= combo.bundle_price_mld);

        // Grant all items in combo and verify 1-click apply keeps unrelated slots intact
        for id in combo.slots.all_item_ids() {
            wallet.owned_items.push(id.to_string());
        }
        let (_, _, eff_after, eff_mld_after, unowned_after, _, _) =
            compute_combo_pricing(combo, Some(&wallet), &[]);
        assert_eq!((eff_after, eff_mld_after, unowned_after.len()), (0, 0, 0));

        let (next_eq, applied, skipped) = apply_combo_to_loadout(&wallet, combo, &[]);
        assert!(skipped.is_empty());
        assert_eq!(applied.len(), 9);
        assert_eq!(next_eq.animated_theme, "v6_anim_ngan_ha_vo_cuc");
        assert_eq!(next_eq.theme, "v6_ngan_ha_vo_cuc");
        assert_eq!(next_eq.avatar_frame, "v6_frame_ngan_ha_vo_cuc");
        assert_eq!(next_eq.banner, "v6_ban_ngan_ha_vo_cuc");
        assert_eq!(next_eq.title, "v6_title_chu_te_ngan_ha");
        assert_eq!(next_eq.chat_bubble, "v6_bub_ngan_ha_vo_cuc");
        assert_eq!(next_eq.bgm_pack, "v6_bgm_ngan_ha_vo_cuc");
        assert_eq!(next_eq.badge, "v6_badge_ngan_ha_chi_ton");
        assert_eq!(next_eq.pet_id, "v6_pet_thien_nga_ngan_ha");
        // Unrelated slots MUST be 100% preserved!
        assert_eq!(next_eq.avatar, "v6_ava_chi_ton_ngan_ha");
        assert_eq!(
            next_eq.custom_avatar_url.as_deref(),
            Some("/api/media/user_custom.png")
        );
        assert_eq!(next_eq.stickers, vec!["sticker_hoc_tap_co_ban"]);
        assert_eq!(next_eq.voice_pack, "voice_vi_hoaimy");

        // 4. Server-authoritative upgrade idempotency key is deterministic regardless of case/client key
        assert_eq!(
            canonical_upgrade_idempotency_key("u-1", "Avatar_Hoc_Gia_Lam", 2),
            "upgrade:u-1:avatar_hoc_gia_lam:t2"
        );
        assert_eq!(
            canonical_upgrade_idempotency_key("u-1", "avatar_hoc_gia_lam", 2),
            "upgrade:u-1:avatar_hoc_gia_lam:t2"
        );
    }

    #[test]
    fn v8_canonical_ownership_and_auto_migrate_on_read() {
        let mut wallet = sample_wallet(
            100_000,
            vec![
                "  Theme:Cyberpunk ",
                "FRAME_VONG_NANG_LUONG_NEON",
                "exam-theme-galaxy",
            ],
        );
        wallet.mld_balance = 1_000;
        wallet.schema_version = 6;
        // Item tracked only via cosmetic_tiers
        wallet
            .cosmetic_tiers
            .insert("bg_tinh_van_ngan_ha".to_string(), 2);
        // Item tracked only via equipped
        wallet.equipped.title = "title_hoc_gia_hoang_gia".to_string();
        // Item tracked only via saved preset
        wallet.presets.push(LoadoutPreset {
            id: "preset-1".to_string(),
            name: "Preset 1".to_string(),
            equipped: EquippedLoadout {
                banner: "banner_cuc_quang_phuong_bac".to_string(),
                ..Default::default()
            },
            created_at: "2026-12-01T00:00:00Z".to_string(),
        });

        // Normalized ownership passes across legacy/case/trim/hyphen/prefix/tier/equipped/preset/free items
        assert!(wallet_owns_item(&wallet, "cyberpunk", &[]));
        assert!(wallet_owns_item(&wallet, "theme:cyberpunk", &[]));
        assert!(wallet_owns_item(&wallet, "frame_vong_nang_luong_neon", &[]));
        assert!(wallet_owns_item(&wallet, "  Frame_Vong_Nang_Luong_Neon  ", &[]));
        assert!(wallet_owns_item(&wallet, "exam_theme_galaxy", &[]));
        assert!(wallet_owns_item(&wallet, "galaxy", &[]));
        assert!(wallet_owns_item(&wallet, "bg_tinh_van_ngan_ha", &[]));
        assert!(wallet_owns_item(&wallet, "title_hoc_gia_hoang_gia", &[]));
        assert!(wallet_owns_item(&wallet, "banner_cuc_quang_phuong_bac", &[]));
        assert!(wallet_owns_item(&wallet, "title_hoc_gia_tre", &[])); // free starter

        // Genuinely unowned paid item is strictly rejected
        assert!(!wallet_owns_item(&wallet, "v6_pet_hac_long_chi_ton", &[]));

        // Auto-migrate-on-read syncs inventory + owned_items + cosmetic_tiers without losing any item
        assert!(sync_wallet_ownership_on_read(&mut wallet));
        assert_eq!(wallet.schema_version, 7);
        assert!(wallet.inventory.contains_key("cyberpunk"));
        assert!(wallet.inventory.contains_key("frame_vong_nang_luong_neon"));
        assert!(wallet.inventory.contains_key("exam_theme_galaxy"));
        assert_eq!(
            wallet.inventory.get("bg_tinh_van_ngan_ha").map(|e| e.tier),
            Some(2)
        );
        assert!(wallet.inventory.contains_key("title_hoc_gia_hoang_gia"));
        // Calling a second time is idempotent
        assert!(!sync_wallet_ownership_on_read(&mut wallet));
    }

    #[test]
    fn v8_direct_multi_tier_upgrade_cost_validation_and_rejections() {
        // 1. Exact cumulative Tier 1 -> Tier 7 cost matches v9.0 UI (148.700 MLC + 900 MLD)
        let (target_t, cost_mlc, cost_mld, label) =
            cosmetic_upgrade_direct_cost(1, 7).expect("1->7 direct cost");
        assert_eq!(target_t, 7);
        assert_eq!(cost_mlc, 800 + 2400 + 6500 + 16000 + 38000 + 85000);
        assert_eq!(cost_mlc, 148_700);
        assert_eq!(cost_mld, 0 + 10 + 35 + 95 + 240 + 520);
        assert_eq!(cost_mld, 900);
        assert!(label.contains("Bậc 7"));

        // 2. Owned item (mixed case / whitespace) validates straight to Tier 7 cleanly
        let mut rich_wallet = sample_wallet(71_154_738, vec!["  FRAME_HOANG_KIM_DE_VUONG "]);
        rich_wallet.mld_balance = 714_831;
        let (cur, next, mlc, mld, _) = validate_cosmetic_upgrade_target(
            &rich_wallet,
            "frame_hoang_kim_de_vuong",
            Some(7),
            &[],
        )
        .expect("owned item with ample balance must pass 1->7 direct upgrade");
        assert_eq!((cur, next, mlc, mld), (1, 7, 148_700, 900));

        // 3. Partial jump Tier 2 -> Tier 5
        rich_wallet
            .cosmetic_tiers
            .insert("frame_hoang_kim_de_vuong".to_string(), 2);
        let (cur2, next2, mlc2, mld2, _) = validate_cosmetic_upgrade_target(
            &rich_wallet,
            "frame_hoang_kim_de_vuong",
            Some(5),
            &[],
        )
        .expect("2->5 direct upgrade");
        assert_eq!((cur2, next2, mlc2, mld2), (2, 5, 2400 + 6500 + 16000, 10 + 35 + 95));

        // 4. Rejects genuinely unowned item with ITEM_NOT_OWNED
        let err_unowned = validate_cosmetic_upgrade_target(
            &rich_wallet,
            "frame_canh_vo_cuc",
            Some(7),
            &[],
        )
        .unwrap_err();
        assert_eq!(err_unowned.code_str(), "ITEM_NOT_OWNED");

        // 5. Rejects insufficient MLC with INSUFFICIENT_COINS
        let mut low_mlc = sample_wallet(1_000, vec!["frame_hoang_kim_de_vuong"]);
        low_mlc.mld_balance = 1_000;
        let err_mlc = validate_cosmetic_upgrade_target(
            &low_mlc,
            "frame_hoang_kim_de_vuong",
            Some(7),
            &[],
        )
        .unwrap_err();
        assert_eq!(err_mlc.code_str(), "INSUFFICIENT_COINS");

        // 6. Rejects insufficient MLD with INSUFFICIENT_MLD
        let mut low_mld = sample_wallet(200_000, vec!["frame_hoang_kim_de_vuong"]);
        low_mld.mld_balance = 10;
        let err_mld = validate_cosmetic_upgrade_target(
            &low_mld,
            "frame_hoang_kim_de_vuong",
            Some(7),
            &[],
        )
        .unwrap_err();
        assert_eq!(err_mld.code_str(), "INSUFFICIENT_MLD");

        // 7. Rejects invalid target tier (<= current or > 7) and already-maxed item
        assert_eq!(
            validate_cosmetic_upgrade_target(
                &rich_wallet,
                "frame_hoang_kim_de_vuong",
                Some(2),
                &[]
            )
            .unwrap_err()
            .code_str(),
            "INVALID_TARGET_TIER"
        );
        rich_wallet
            .cosmetic_tiers
            .insert("frame_hoang_kim_de_vuong".to_string(), 7);
        assert_eq!(
            validate_cosmetic_upgrade_target(
                &rich_wallet,
                "frame_hoang_kim_de_vuong",
                Some(7),
                &[]
            )
            .unwrap_err()
            .code_str(),
            "MAX_TIER_REACHED"
        );
    }

    #[test]
    fn v8_lossless_legacy_migration_preserves_max_tier_and_refunds_duplicates_once() {
        let mut wallet = sample_wallet(
            1_000,
            vec![
                "frame_vong_nang_luong_neon", // 240 MLC -> v8_frame_khung_mach_dien_tinh_gon
                "frame_ho_quang_luong_tu",    // 780 MLC -> v8_frame_khung_mach_dien_tinh_gon (duplicate target!)
                "title_hoang_gia_hoc_thuat",  // 800 MLC -> v8_title_nguyet_que_bac
            ],
        );
        wallet.cosmetic_tiers.insert("frame_vong_nang_luong_neon".into(), 2);
        wallet.cosmetic_tiers.insert("frame_ho_quang_luong_tu".into(), 5);
        wallet.equipped.avatar_frame = "frame_ho_quang_luong_tu".into();
        wallet.equipped.title = "title_hoang_gia_hoc_thuat".into();

        // First read migrates legacy items -> curated v8, keeps MAX tier (5), updates equipped slots, and refunds duplicate (780 MLC) once!
        assert!(sync_wallet_ownership_on_read(&mut wallet));
        assert_eq!(wallet.equipped.avatar_frame, "v8_frame_khung_mach_dien_tinh_gon");
        assert_eq!(wallet.equipped.title, "v8_title_nguyet_que_bac");
        assert!(wallet_owns_item(&wallet, "v8_frame_khung_mach_dien_tinh_gon", &[]));
        assert!(wallet_owns_item(&wallet, "v8_title_nguyet_que_bac", &[]));
        assert_eq!(
            wallet.cosmetic_tiers.get("v8_frame_khung_mach_dien_tinh_gon").copied(),
            Some(5),
            "must preserve highest cosmetic_tier across merged legacy items"
        );
        assert_eq!(
            wallet.inventory.get("v8_frame_khung_mach_dien_tinh_gon").map(|e| e.tier),
            Some(5)
        );
        assert_eq!(
            wallet.balance,
            1_000 + 780,
            "duplicate mapped legacy item must refund fair MLC value once"
        );

        // Second call is strictly idempotent (zero double refund!)
        assert!(!sync_wallet_ownership_on_read(&mut wallet));
        assert_eq!(wallet.balance, 1_000 + 780);

        // Third call also strictly idempotent!
        assert!(!sync_wallet_ownership_on_read(&mut wallet));
        assert_eq!(wallet.balance, 1_000 + 780);
    }
}
