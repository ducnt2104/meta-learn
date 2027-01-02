use serde::{Deserialize, Serialize};
use std::collections::HashMap;

fn deserialize_null_default<'de, D, T>(deserializer: D) -> Result<T, D::Error>
where
    T: Default + Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    let opt = Option::deserialize(deserializer)?;
    Ok(opt.unwrap_or_default())
}

fn deserialize_opt_i64_flex<'de, D>(deserializer: D) -> Result<Option<i64>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    struct OptI64Visitor;
    impl<'de> serde::de::Visitor<'de> for OptI64Visitor {
        type Value = Option<i64>;

        fn expecting(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str("an integer, float, numeric string, or null")
        }

        fn visit_none<E>(self) -> Result<Self::Value, E> {
            Ok(None)
        }
        fn visit_unit<E>(self) -> Result<Self::Value, E> {
            Ok(None)
        }
        fn visit_some<D2>(self, d: D2) -> Result<Self::Value, D2::Error>
        where
            D2: serde::Deserializer<'de>,
        {
            d.deserialize_any(self)
        }
        fn visit_i64<E>(self, v: i64) -> Result<Self::Value, E> {
            Ok(Some(v))
        }
        fn visit_i32<E>(self, v: i32) -> Result<Self::Value, E> {
            Ok(Some(v as i64))
        }
        fn visit_u64<E>(self, v: u64) -> Result<Self::Value, E> {
            Ok(Some(v.min(i64::MAX as u64) as i64))
        }
        fn visit_f64<E>(self, v: f64) -> Result<Self::Value, E> {
            Ok(if v.is_finite() { Some(v.round() as i64) } else { Some(0) })
        }
        fn visit_str<E>(self, v: &str) -> Result<Self::Value, E> {
            let t = v.trim();
            if t.is_empty() {
                return Ok(None);
            }
            Ok(t.parse::<i64>()
                .ok()
                .or_else(|| t.parse::<f64>().ok().filter(|n| n.is_finite()).map(|n| n.round() as i64)))
        }
    }
    deserializer.deserialize_any(OptI64Visitor)
}

fn deserialize_i64_flex<'de, D>(deserializer: D) -> Result<i64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(deserialize_opt_i64_flex(deserializer)?.unwrap_or(0))
}

fn deserialize_u64_flex<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(deserialize_opt_i64_flex(deserializer)?.unwrap_or(0).max(0) as u64)
}

fn deserialize_u32_flex<'de, D>(deserializer: D) -> Result<u32, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(deserialize_opt_i64_flex(deserializer)?
        .unwrap_or(0)
        .clamp(0, u32::MAX as i64) as u32)
}

fn deserialize_f64_flex_one<'de, D>(deserializer: D) -> Result<f64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let val = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match val {
        Some(serde_json::Value::Number(n)) => n.as_f64().filter(|v| v.is_finite()).unwrap_or(1.0),
        Some(serde_json::Value::String(s)) => s.trim().parse::<f64>().ok().filter(|v| v.is_finite()).unwrap_or(1.0),
        _ => 1.0,
    })
}

fn first_non_empty(primary: Option<String>, fallback: Option<String>) -> String {
    if let Some(p) = primary {
        if !p.trim().is_empty() {
            return p;
        }
    }
    fallback.unwrap_or_default()
}

// =========================================================================
// METALEARN AI v3.0 ULTRA — ECONOMY, WALLET, LEDGER & OUTBOX MODELS
// =========================================================================

#[derive(Debug, Clone, Default, Deserialize)]
struct ExamEquippedLoadoutRaw {
    #[serde(default)]
    exam_theme: Option<String>,
    #[serde(default)]
    theme: Option<String>,
    #[serde(default)]
    answer_effect: Option<String>,
    #[serde(default)]
    transition_effect: Option<String>,
    #[serde(default)]
    transition: Option<String>,
    #[serde(default)]
    timer_skin: Option<String>,
    #[serde(default)]
    timer_style: Option<String>,
    #[serde(default)]
    celebration_effect: Option<String>,
    #[serde(default)]
    celebration: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "ExamEquippedLoadoutRaw")]
pub struct ExamEquippedLoadout {
    pub exam_theme: String,
    pub answer_effect: String,
    pub transition_effect: String,
    pub timer_skin: String,
    pub celebration_effect: String,
}

impl From<ExamEquippedLoadoutRaw> for ExamEquippedLoadout {
    fn from(raw: ExamEquippedLoadoutRaw) -> Self {
        Self {
            exam_theme: first_non_empty(raw.exam_theme, raw.theme),
            answer_effect: raw.answer_effect.unwrap_or_default(),
            transition_effect: first_non_empty(raw.transition_effect, raw.transition),
            timer_skin: first_non_empty(raw.timer_skin, raw.timer_style),
            celebration_effect: first_non_empty(raw.celebration_effect, raw.celebration),
        }
    }
}

/// Canonical client-facing Exam Room Loadout DTO (`equipped_exam_loadout`), exposed alongside
/// legacy `exam_equipped` in `/api/economy/wallet`, `/api/economy/exam-shop`, `/api/shop/catalog`, and `/api/auth/me`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CanonicalExamLoadout {
    pub theme: String,
    pub answer_effect: String,
    pub transition: String,
    pub timer_style: String,
    pub celebration: String,
}

impl ExamEquippedLoadout {
    pub fn to_canonical(&self) -> CanonicalExamLoadout {
        fn resolve_or(val: &str, default_id: &str) -> String {
            let trimmed = val.trim();
            if trimmed.is_empty() {
                default_id.to_string()
            } else {
                trimmed.to_string()
            }
        }
        CanonicalExamLoadout {
            theme: resolve_or(&self.exam_theme, "exam_theme_default"),
            answer_effect: resolve_or(&self.answer_effect, "ans_fx_default"),
            transition: resolve_or(&self.transition_effect, "trans_fx_default"),
            timer_style: resolve_or(&self.timer_skin, "timer_skin_default"),
            celebration: resolve_or(&self.celebration_effect, "celeb_fx_default"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamShopItemDoc {
    pub id: String,
    /// "exam_theme" | "answer_effect" | "transition_effect" | "timer_skin" | "celebration_effect"
    pub category: String,
    pub name: String,
    pub description: String,
    pub price_mlc: i64,
    pub rarity: String,
    pub skin_key: String,
    #[serde(default)]
    pub preview_colors: Vec<String>,
    #[serde(default)]
    pub sort_order: i32,
    #[serde(default = "default_true_v3")]
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MlcLedgerDoc {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub idempotency_key: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub user_id: String,
    #[serde(default)]
    pub exam_id: Option<String>,
    /// "EXAM_SCORE_REWARD" | "BOUNTY_FUND_ESCROW" | "BOUNTY_TOP1_MILESTONE" | "BOUNTY_FINAL_JACKPOT" | "BOUNTY_REFUND" | "SHOP_PURCHASE" | "OTHER"
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub tx_type: String,
    /// "CREDIT" | "DEBIT"
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub direction: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub amount: i64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub balance_after: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub title_vi: String,
    #[serde(default)]
    pub metadata: serde_json::Value,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub created_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BountyClaimDoc {
    pub id: String,
    pub exam_id: String,
    pub user_id: String,
    /// "TOP1_MILESTONE" | "FINAL_JACKPOT"
    pub claim_type: String,
    pub amount_mlc: i64,
    pub submission_id: Option<String>,
    pub idempotency_key: String,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamRewardRecordDoc {
    pub id: String,
    pub exam_id: String,
    pub user_id: String,
    pub best_score_centi: i64,
    pub best_mlc_unlocked: i64,
    pub attempts_rewarded: u32,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct EquippedLoadout {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub title: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub badge: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub ui_effect: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub sound_pack: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub background: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub task_effect: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub cursor_trail: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub click_effect: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub avatar: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub avatar_frame: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub theme: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub animated_theme: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub banner: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub chat_bubble: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub stickers: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub pet_id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub bgm_pack: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub voice_pack: String,
    #[serde(default)]
    pub custom_avatar_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LoadoutPreset {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub equipped: EquippedLoadout,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct StudyPetState {
    #[serde(default)]
    pub pet_id: String,
    #[serde(default)]
    pub custom_name: String,
    #[serde(default)]
    pub xp: u64,
    #[serde(default)]
    pub stage: u8,
    #[serde(default)]
    pub last_fed_ms: i64,
    #[serde(default)]
    pub mood: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AudioTrackPref {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub artist: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub source_kind: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AudioPlaylistPref {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub tracks: Vec<AudioTrackPref>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AudioPrefsDoc {
    #[serde(default)]
    pub bgm_volume: f64,
    #[serde(default)]
    pub sfx_volume: f64,
    #[serde(default)]
    pub voice_volume: f64,
    #[serde(default)]
    pub bgm_muted: bool,
    #[serde(default)]
    pub sfx_muted: bool,
    #[serde(default)]
    pub voice_muted: bool,
    #[serde(default)]
    pub active_bgm_pack: String,
    #[serde(default)]
    pub max_playlists: u32,
    #[serde(default)]
    pub playlists: Vec<AudioPlaylistPref>,
}

fn default_inventory_qty() -> u32 {
    1
}

fn default_inventory_tier() -> u8 {
    1
}

fn default_inventory_source() -> String {
    "migration".to_string()
}

/// v7.0 Single Source of Truth inventory item entry stored in `UserWalletDoc.inventory`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct InventoryItemEntry {
    pub item_id: String,
    #[serde(default = "default_inventory_qty", deserialize_with = "deserialize_u32_flex")]
    pub quantity: u32,
    #[serde(default = "default_inventory_tier")]
    pub tier: u8,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub acquired_at: String,
    #[serde(default = "default_inventory_source", deserialize_with = "deserialize_null_default")]
    pub source: String,
    #[serde(default)]
    pub trade_locked_until: Option<String>,
    #[serde(default)]
    pub serial_number: Option<u32>,
}

/// Canonicalizes any raw item ID (trim, lowercase, strips legacy `theme:` prefix, maps exam `skin_key` aliases).
pub fn canonicalize_inventory_id(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let lower = trimmed.to_ascii_lowercase();
    let bare = lower.strip_prefix("theme:").unwrap_or(&lower).trim();
    if bare.is_empty() {
        return String::new();
    }
    // Map known Exam Room short `skin_key` aliases cleanly to canonical exam item IDs
    match bare {
        "galaxy" | "exam-theme-galaxy" => "exam_theme_galaxy".to_string(),
        "cyberpunk-neon" | "exam-theme-cyberpunk-neon" => "exam_theme_cyberpunk_neon".to_string(),
        "classic-paper" | "exam-theme-classic-paper" => "exam_theme_classic_paper".to_string(),
        "minimal-zen" | "exam-theme-minimal-zen" => "exam_theme_minimal_zen".to_string(),
        "pastel" | "exam-theme-pastel" => "exam_theme_pastel".to_string(),
        "galaxy-fireworks" | "celeb-fx-galaxy-fireworks" => "celeb_fx_galaxy_fireworks".to_string(),
        other => other.to_string(),
    }
}

/// Merges `owned_items`, `cosmetic_tiers`, `equipped`, `exam_equipped`, and existing `inventory`
/// into a canonical, 100% backward-compatible `inventory` map and keeps `owned_items` + `cosmetic_tiers` synced.
pub fn normalize_v7_wallet_inventory(wallet: &mut UserWalletDoc) {
    let fallback_ts = if wallet.updated_at.trim().is_empty() {
        if wallet.created_at.trim().is_empty() {
            crate::models::now_iso()
        } else {
            wallet.created_at.clone()
        }
    } else {
        wallet.updated_at.clone()
    };

    let mut canonical_inv: HashMap<String, InventoryItemEntry> = HashMap::new();

    // 1. Ingest existing `inventory` entries (canonicalizing keys)
    for (k, mut entry) in std::mem::take(&mut wallet.inventory) {
        let cid = canonicalize_inventory_id(if entry.item_id.trim().is_empty() { &k } else { &entry.item_id });
        if cid.is_empty() {
            continue;
        }
        entry.item_id = cid.clone();
        entry.tier = entry.tier.clamp(1, 7);
        if entry.quantity == 0 {
            continue;
        }
        if entry.acquired_at.trim().is_empty() {
            entry.acquired_at = fallback_ts.clone();
        }
        if entry.source.trim().is_empty() {
            entry.source = "migration".to_string();
        }
        canonical_inv
            .entry(cid)
            .and_modify(|cur| {
                cur.quantity = cur.quantity.max(entry.quantity);
                cur.tier = cur.tier.max(entry.tier);
                if cur.serial_number.is_none() {
                    cur.serial_number = entry.serial_number;
                }
            })
            .or_insert(entry);
    }

    // Helper closure to ensure an item exists in `canonical_inv`
    let mut ensure_present = |raw_id: &str, tier_hint: u8, source: &str| {
        let cid = canonicalize_inventory_id(raw_id);
        if cid.is_empty() {
            return;
        }
        let clamped_tier = tier_hint.clamp(1, 7);
        canonical_inv
            .entry(cid.clone())
            .and_modify(|cur| {
                cur.quantity = cur.quantity.max(1);
                cur.tier = cur.tier.max(clamped_tier);
            })
            .or_insert_with(|| InventoryItemEntry {
                item_id: cid,
                quantity: 1,
                tier: clamped_tier,
                acquired_at: fallback_ts.clone(),
                source: source.to_string(),
                trade_locked_until: None,
                serial_number: None,
            });
    };

    // 2. Merge legacy `owned_items`
    for raw in &wallet.owned_items {
        ensure_present(raw, 1, "migration");
    }

    // 3. Merge legacy `cosmetic_tiers`
    for (raw, &tier) in &wallet.cosmetic_tiers {
        ensure_present(raw, tier, "migration");
    }

    // 4. Merge currently equipped items (`equipped` + `exam_equipped`) so upgraded/equipped items are never lost
    let eq = &wallet.equipped;
    let ex = &wallet.exam_equipped;
    let equipped_refs: Vec<String> = [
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
        &ex.exam_theme,
        &ex.answer_effect,
        &ex.transition_effect,
        &ex.timer_skin,
        &ex.celebration_effect,
    ]
    .iter()
    .map(|s| s.trim().to_string())
    .chain(eq.stickers.iter().map(|s| s.trim().to_string()))
    .filter(|s| !s.is_empty())
    .collect();

    for raw in &equipped_refs {
        ensure_present(raw, 1, "migration");
    }

    // 5. Sync `owned_items` and `cosmetic_tiers` back from `canonical_inv` (100% backward compatibility without duplicating theme: aliases)
    let mut owned_seen_canon: std::collections::HashSet<String> = wallet
        .owned_items
        .iter()
        .map(|s| canonicalize_inventory_id(s))
        .filter(|s| !s.is_empty())
        .collect();
    for (cid, entry) in &canonical_inv {
        if entry.quantity >= 1 && owned_seen_canon.insert(cid.clone()) {
            wallet.owned_items.push(cid.clone());
        }
        if entry.tier > 1 {
            let cur = wallet.cosmetic_tiers.get(cid).copied().unwrap_or(1);
            if entry.tier > cur {
                wallet.cosmetic_tiers.insert(cid.clone(), entry.tier);
            }
        }
    }
    // Also clamp any existing cosmetic_tiers to 1..=7
    for t in wallet.cosmetic_tiers.values_mut() {
        *t = (*t).clamp(1, 7);
    }

    wallet.inventory = canonical_inv;
}

/// Dual-key tolerant raw deserializer for `UserWalletDoc`: accepts legacy `mlg_*` alone,
/// canonical `mld_*` alone, OR both simultaneously without ever throwing serde `duplicate field`.
#[derive(Debug, Clone, Deserialize)]
struct UserWalletDocRaw {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    user_id: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    balance: i64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    total_earned: i64,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    mld_balance: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    mlg_balance: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    mld_total_earned: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    mlg_total_earned: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_u64_flex")]
    exp: u64,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    daily_streak: u32,
    #[serde(default)]
    last_checkin_date: Option<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    owned_items: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    inventory: HashMap<String, InventoryItemEntry>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    gacha_pity: HashMap<String, u32>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    claimed_compendium_milestones: Vec<u32>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    study_pass_premium_months: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    equipped: EquippedLoadout,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    exam_equipped: ExamEquippedLoadout,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    presets: Vec<LoadoutPreset>,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    max_preset_slots: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pet_breakthrough_ranks: HashMap<String, u8>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    onboarding_completed_v1: bool,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    read_handbook_chapters: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    claimed_milestones: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    daily_caps_date: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    daily_caps_used: HashMap<String, u32>,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    daily_mlc_earned: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    daily_target_counts: HashMap<String, u32>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    cosmetic_tiers: HashMap<String, u8>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    streak_shields_month_key: String,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    streak_shields_bought_this_month: u32,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    arena_tickets: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    mystery_pity: HashMap<String, u32>,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    streak_freezes: u32,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    double_mlc_until_ms: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    ai_pro_credits: u32,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    extra_playlist_slots: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    daily_gift_sent_date: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    daily_gift_sent_mlc: i64,
    #[serde(default)]
    pet_state: Option<StudyPetState>,
    #[serde(default)]
    audio_prefs: Option<AudioPrefsDoc>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    bio: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    profile_privacy: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    showcased_badges: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    elo_rating: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    duel_wins: u32,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    duel_losses: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    duel_reward_date: String,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    duel_reward_wins_today: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    focus_reward_date: String,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    focus_reward_count_today: u32,
    #[serde(default = "default_wallet_schema_version", deserialize_with = "deserialize_u32_flex")]
    schema_version: u32,
    #[serde(default, deserialize_with = "deserialize_u64_flex")]
    version: u64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    updated_at_ms: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    created_at: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(from = "UserWalletDocRaw")]
pub struct UserWalletDoc {
    pub id: String,
    pub user_id: String,
    pub balance: i64,
    pub total_earned: i64,
    /// v5.0 Dual-Currency: Kim Cương Tri Thức (MLD — rare achievement diamond, non-farmable).
    pub mld_balance: i64,
    pub mld_total_earned: i64,
    pub exp: u64,
    pub daily_streak: u32,
    pub last_checkin_date: Option<String>,
    pub owned_items: Vec<String>,
    /// v7.0 Single Source of Truth inventory map (`canonical_item_id -> InventoryItemEntry`).
    #[serde(default)]
    pub inventory: HashMap<String, InventoryItemEntry>,
    /// v7.0 Per-banner Gacha Pity counter (`banner_id -> rolls_since_mythic`).
    #[serde(default)]
    pub gacha_pity: HashMap<String, u32>,
    /// v7.0 Claimed Compendium collection percentage milestones (e.g. `[10, 25, 50, 75, 100]`).
    #[serde(default)]
    pub claimed_compendium_milestones: Vec<u32>,
    /// v7.0 Activated Premium Monthly Study Pass months (`YYYY-MM` in UTC+7).
    #[serde(default)]
    pub study_pass_premium_months: Vec<String>,
    pub equipped: EquippedLoadout,
    pub exam_equipped: ExamEquippedLoadout,
    pub presets: Vec<LoadoutPreset>,
    /// v9.0 Preset slot capacity (3 free by default; unlock slot 4 & 5 via MLD sink, max 5).
    #[serde(default = "default_max_preset_slots")]
    pub max_preset_slots: u32,
    /// v9.0 Per-pet breakthrough ranks (`pet_id -> 1..=5`) unlocked via MLD + MLC sink.
    #[serde(default)]
    pub pet_breakthrough_ranks: HashMap<String, u8>,
    pub onboarding_completed_v1: bool,
    pub read_handbook_chapters: Vec<String>,
    pub claimed_milestones: Vec<String>,
    pub daily_caps_date: String,
    pub daily_caps_used: HashMap<String, u32>,
    /// Anti-inflation daily repeatable MLC counter (UTC+7 day).
    pub daily_mlc_earned: i64,
    /// Anti-inflation per-target repeat counts for diminishing returns (100% -> 25% -> 0% today).
    pub daily_target_counts: HashMap<String, u32>,
    /// Hard-sink upgraded cosmetic tiers (`item_id -> tier 1..=4`).
    pub cosmetic_tiers: HashMap<String, u8>,
    /// Monthly cap tracker for `perk_streak_shield` (max 3/month, UTC+7 `YYYY-MM`).
    pub streak_shields_month_key: String,
    pub streak_shields_bought_this_month: u32,
    /// Hard-sink weekly academic arena tickets.
    pub arena_tickets: u32,
    // v3.0 Deep Economy, Mystery Box Pity, Utilities, Pet & Audio Persistence
    pub mystery_pity: HashMap<String, u32>,
    pub streak_freezes: u32,
    pub double_mlc_until_ms: Option<i64>,
    pub ai_pro_credits: u32,
    pub extra_playlist_slots: u32,
    pub daily_gift_sent_date: String,
    pub daily_gift_sent_mlc: i64,
    pub pet_state: Option<StudyPetState>,
    pub audio_prefs: Option<AudioPrefsDoc>,
    pub bio: String,
    pub profile_privacy: String,
    pub showcased_badges: Vec<String>,
    pub elo_rating: i32,
    pub duel_wins: u32,
    pub duel_losses: u32,
    pub duel_reward_date: String,
    pub duel_reward_wins_today: u32,
    pub focus_reward_date: String,
    pub focus_reward_count_today: u32,
    pub schema_version: u32,
    pub version: u64,
    pub updated_at_ms: i64,
    pub created_at: String,
    pub updated_at: String,
}

impl From<UserWalletDocRaw> for UserWalletDoc {
    fn from(r: UserWalletDocRaw) -> Self {
        let mut wallet = Self {
            id: r.id,
            user_id: r.user_id,
            balance: r.balance,
            total_earned: r.total_earned,
            mld_balance: r.mld_balance.or(r.mlg_balance).unwrap_or(0),
            mld_total_earned: r.mld_total_earned.or(r.mlg_total_earned).unwrap_or(0),
            exp: r.exp,
            daily_streak: r.daily_streak,
            last_checkin_date: r.last_checkin_date,
            owned_items: r.owned_items,
            inventory: r.inventory,
            gacha_pity: r.gacha_pity,
            claimed_compendium_milestones: r.claimed_compendium_milestones,
            study_pass_premium_months: r.study_pass_premium_months,
            equipped: r.equipped,
            exam_equipped: r.exam_equipped,
            max_preset_slots: (r.max_preset_slots as usize)
                .max(3)
                .max(r.presets.len())
                .min(5) as u32,
            presets: r.presets,
            pet_breakthrough_ranks: r.pet_breakthrough_ranks,
            onboarding_completed_v1: r.onboarding_completed_v1,
            read_handbook_chapters: r.read_handbook_chapters,
            claimed_milestones: r.claimed_milestones,
            daily_caps_date: r.daily_caps_date,
            daily_caps_used: r.daily_caps_used,
            daily_mlc_earned: r.daily_mlc_earned,
            daily_target_counts: r.daily_target_counts,
            cosmetic_tiers: r.cosmetic_tiers,
            streak_shields_month_key: r.streak_shields_month_key,
            streak_shields_bought_this_month: r.streak_shields_bought_this_month,
            arena_tickets: r.arena_tickets,
            mystery_pity: r.mystery_pity,
            streak_freezes: r.streak_freezes,
            double_mlc_until_ms: r.double_mlc_until_ms,
            ai_pro_credits: r.ai_pro_credits,
            extra_playlist_slots: r.extra_playlist_slots,
            daily_gift_sent_date: r.daily_gift_sent_date,
            daily_gift_sent_mlc: r.daily_gift_sent_mlc,
            pet_state: r.pet_state,
            audio_prefs: r.audio_prefs,
            bio: r.bio,
            profile_privacy: if r.profile_privacy.trim().is_empty() {
                "public".to_string()
            } else {
                r.profile_privacy
            },
            showcased_badges: r.showcased_badges,
            elo_rating: r
                .elo_rating
                .map(|v| v.clamp(600, 5000) as i32)
                .unwrap_or(1000),
            duel_wins: r.duel_wins,
            duel_losses: r.duel_losses,
            duel_reward_date: r.duel_reward_date,
            duel_reward_wins_today: r.duel_reward_wins_today,
            focus_reward_date: r.focus_reward_date,
            focus_reward_count_today: r.focus_reward_count_today,
            schema_version: if r.schema_version == 0 {
                default_wallet_schema_version()
            } else {
                r.schema_version
            },
            version: r.version,
            updated_at_ms: r.updated_at_ms,
            created_at: r.created_at,
            updated_at: r.updated_at,
        };
        normalize_v7_wallet_inventory(&mut wallet);
        wallet
    }
}

pub fn default_wallet_schema_version() -> u32 {
    3
}

pub fn default_max_preset_slots() -> u32 {
    3
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoinLedgerEntry {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub user_id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub idempotency_key: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub reason: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub amount: i64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub balance_after: i64,
    #[serde(default)]
    pub metadata: serde_json::Value,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub created_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncOutboxMutation {
    /// Client-generated UUIDv7 mutation identifier (also usable as idempotency key).
    pub id: String,
    /// One of: "earn" | "checkin" | "purchase" | "equip"
    pub kind: String,
    #[serde(default)]
    pub payload: serde_json::Value,
    #[serde(default)]
    pub created_at_ms: i64,
}

// =========================================================================
// v3.0 REWARD BUNDLE, MAIL/INBOX, GIFTCODE, ADMIN AUDIT, QUESTS, CHAT, LABS
// =========================================================================

#[derive(Debug, Clone, Default, Deserialize)]
struct RewardBundleRaw {
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    mlc: i64,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    mld: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    mlg: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    items: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_u64_flex")]
    exp: u64,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    ai_boost: u32,
    #[serde(default)]
    title: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(from = "RewardBundleRaw")]
pub struct RewardBundle {
    pub mlc: i64,
    pub mld: i64,
    pub items: Vec<String>,
    pub exp: u64,
    pub ai_boost: u32,
    pub title: Option<String>,
}

impl From<RewardBundleRaw> for RewardBundle {
    fn from(r: RewardBundleRaw) -> Self {
        Self {
            mlc: r.mlc,
            mld: r.mld.or(r.mlg).unwrap_or(0),
            items: r.items,
            exp: r.exp,
            ai_boost: r.ai_boost,
            title: r.title,
        }
    }
}

impl RewardBundle {
    pub fn has_any(&self) -> bool {
        self.mlc > 0
            || self.mld > 0
            || !self.items.is_empty()
            || self.exp > 0
            || self.ai_boost > 0
            || self.title.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false)
    }

    pub fn all_grant_items(&self) -> Vec<String> {
        let mut out = self.items.clone();
        if let Some(t) = self.title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            if !out.iter().any(|x| x == t) {
                out.push(t.to_string());
            }
        }
        out
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MailDoc {
    pub id: String,
    /// "users" | "classroom" | "global"
    pub scope: String,
    #[serde(default)]
    pub target_user_ids: Vec<String>,
    #[serde(default)]
    pub classroom_id: Option<String>,
    pub sender_id: String,
    pub sender_name: String,
    pub title: String,
    pub body: String,
    #[serde(default)]
    pub rewards: RewardBundle,
    #[serde(default)]
    pub expires_at_ms: Option<i64>,
    #[serde(default)]
    pub claim_count: u64,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserMailClaimDoc {
    pub id: String,
    pub user_id: String,
    pub mail_id: String,
    #[serde(default)]
    pub read_at: Option<String>,
    #[serde(default)]
    pub claimed_at: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GiftcodeDoc {
    pub id: String,
    pub code: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub rewards: RewardBundle,
    #[serde(default = "default_gift_max_uses")]
    pub max_uses: u32,
    #[serde(default = "default_gift_max_per_user")]
    pub max_per_user: u32,
    #[serde(default)]
    pub used_count: u32,
    #[serde(default)]
    pub starts_at_ms: Option<i64>,
    #[serde(default)]
    pub expires_at_ms: Option<i64>,
    #[serde(default = "default_true_v3")]
    pub is_active: bool,
    pub created_by: String,
    pub created_at: String,
    pub updated_at: String,
}

fn default_gift_max_uses() -> u32 {
    100
}

fn default_gift_max_per_user() -> u32 {
    1
}

fn default_true_v3() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GiftcodeRedemptionDoc {
    pub id: String,
    pub giftcode_id: String,
    pub code: String,
    pub user_id: String,
    pub user_name: String,
    #[serde(default)]
    pub rewards: RewardBundle,
    pub redeemed_at: String,
    pub redeemed_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminAuditLogDoc {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub actor_id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub actor_name: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub action: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub target_type: String,
    #[serde(default)]
    pub target_id: Option<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub reason: String,
    #[serde(default)]
    pub before: Option<serde_json::Value>,
    #[serde(default)]
    pub after: Option<serde_json::Value>,
    #[serde(default)]
    pub details: serde_json::Value,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub created_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MlcTransactionDoc {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub user_id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub idempotency_key: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub kind: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub amount: i64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub balance_after: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub items_granted: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub items_revoked: Vec<String>,
    #[serde(default)]
    pub metadata: serde_json::Value,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub created_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserQuestProgressDoc {
    pub id: String,
    pub user_id: String,
    /// Daily period key `YYYY-MM-DD` (UTC+7) or weekly key `YYYY-Www` (Monday UTC+7)
    pub period_key: String,
    /// "daily" | "weekly"
    pub cadence: String,
    #[serde(default)]
    pub progress: HashMap<String, u32>,
    #[serde(default)]
    pub claimed_quest_ids: Vec<String>,
    #[serde(default)]
    pub claimed_milestones: Vec<u32>,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

fn default_room_join_mode() -> String {
    "OPEN".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RoomBanEntry {
    pub user_id: String,
    #[serde(default)]
    pub reason: String,
    pub banned_by: String,
    pub banned_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatChannelDoc {
    pub id: String,
    /// "community" | "subject" | "classroom" | "dm" | "group" | "study_room"
    pub kind: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub subject: Option<String>,
    #[serde(default)]
    pub grade: Option<String>,
    #[serde(default)]
    pub classroom_id: Option<String>,
    #[serde(default)]
    pub owner_id: Option<String>,
    #[serde(default)]
    pub moderator_ids: Vec<String>,
    #[serde(default)]
    pub member_ids: Vec<String>,
    #[serde(default)]
    pub banned_users: Vec<RoomBanEntry>,
    #[serde(default)]
    pub is_public: bool,
    /// "OPEN" | "APPROVAL" | "INVITE_ONLY"
    #[serde(default = "default_room_join_mode")]
    pub join_mode: String,
    #[serde(default)]
    pub is_locked: bool,
    /// Allowed values: 0 | 5 | 15 | 60
    #[serde(default)]
    pub slow_mode_sec: u32,
    #[serde(default)]
    pub is_disbanded: bool,
    #[serde(default)]
    pub disbanded_at: Option<String>,
    #[serde(default)]
    pub last_message_preview: Option<String>,
    #[serde(default)]
    pub last_message_at_ms: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ChatSenderCosmetics {
    #[serde(default)]
    pub avatar: String,
    #[serde(default)]
    pub avatar_frame: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub badge: String,
    #[serde(default)]
    pub chat_bubble: String,
    #[serde(default)]
    pub custom_avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatAttachment {
    /// "share_card" | "katex" | "lucky_mlc" | "sticker" | "image"
    pub kind: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub ref_id: Option<String>,
    #[serde(default)]
    pub data: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessageDoc {
    pub id: String,
    pub channel_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_msg_id: Option<String>,
    pub sender_id: String,
    #[serde(default)]
    pub sender_username: String,
    pub sender_name: String,
    #[serde(default)]
    pub sender_role: String,
    #[serde(default)]
    pub sender_cosmetics: ChatSenderCosmetics,
    pub content: String,
    #[serde(default)]
    pub sticker_id: Option<String>,
    #[serde(default)]
    pub share_card: Option<serde_json::Value>,
    #[serde(default)]
    pub lucky_mlc: Option<serde_json::Value>,
    #[serde(default)]
    pub attachments: Vec<ChatAttachment>,
    #[serde(default)]
    pub reactions: HashMap<String, Vec<String>>,
    #[serde(default)]
    pub read_by: Vec<String>,
    #[serde(default)]
    pub deleted: bool,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMuteDoc {
    pub id: String,
    pub user_id: String,
    #[serde(default)]
    pub channel_id: Option<String>,
    pub muted_until_ms: i64,
    #[serde(default = "default_true_v3")]
    pub mute_chat: bool,
    #[serde(default)]
    pub ban_images: bool,
    #[serde(default)]
    pub ban_links: bool,
    #[serde(default)]
    pub ban_exam_share: bool,
    #[serde(default)]
    pub is_permanent: bool,
    #[serde(default)]
    pub duration_preset: Option<String>,
    #[serde(default)]
    pub reason: String,
    pub muted_by: String,
    pub created_at: String,
}

fn default_report_status() -> String {
    "open".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatReportDoc {
    pub id: String,
    pub message_id: String,
    pub channel_id: String,
    pub reporter_id: String,
    pub reporter_name: String,
    pub reason: String,
    #[serde(default = "default_report_status")]
    pub status: String,
    #[serde(default)]
    pub message_preview: Option<String>,
    #[serde(default)]
    pub sender_id: Option<String>,
    #[serde(default)]
    pub sender_name: Option<String>,
    #[serde(default)]
    pub resolved_by: Option<String>,
    #[serde(default)]
    pub resolution_action: Option<String>,
    #[serde(default)]
    pub resolution_note: Option<String>,
    #[serde(default)]
    pub resolved_at: Option<String>,
    pub created_at: String,
    #[serde(default)]
    pub created_at_ms: i64,
}

/// Phase 3 Two-Way Consent State Machine document stored in `membership_requests`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MembershipRequestDoc {
    pub id: String,
    /// "CLASS" | "CHAT_ROOM"
    pub target_kind: String,
    pub target_id: String,
    pub target_name: String,
    pub inviter_id: String,
    pub inviter_name: String,
    pub user_id: String,
    pub user_name: String,
    /// "INVITE" | "REQUEST"
    pub direction: String,
    /// "PENDING_INVITEE" | "PENDING_APPROVAL" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "REVOKED"
    pub status: String,
    #[serde(default)]
    pub message: Option<String>,
    #[serde(default)]
    pub decided_by: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
    pub expires_at_ms: i64,
}

/// Phase 3 Creator/Moderator RBAC audit log stored in `room_audit_logs`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoomAuditLogDoc {
    pub id: String,
    pub channel_id: String,
    #[serde(default)]
    pub target_kind: String,
    pub actor_id: String,
    pub actor_name: String,
    pub action: String,
    #[serde(default)]
    pub target_user_id: Option<String>,
    #[serde(default)]
    pub target_user_name: Option<String>,
    #[serde(default)]
    pub reason: String,
    #[serde(default)]
    pub details: serde_json::Value,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LabProgressDoc {
    pub id: String,
    pub user_id: String,
    pub lab_slug: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub completed_steps: Vec<usize>,
    #[serde(default)]
    pub quiz_passed: bool,
    #[serde(default)]
    pub quiz_score: u32,
    #[serde(default)]
    pub quiz_total: u32,
    #[serde(default)]
    pub runs_count: u32,
    #[serde(default)]
    pub reward_claimed: bool,
    #[serde(default)]
    pub exp_earned: u64,
    #[serde(default)]
    pub mlc_earned: u64,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

// =========================================================================
// v3.0 ULTRA — REWARD LEDGER, PROFILE SNAPSHOTS, SYSTEM OPS & PRIVATE GROUPS
// =========================================================================

#[derive(Debug, Clone, Deserialize)]
struct RewardLedgerDocRaw {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    user_id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    idempotency_key: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    currency: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    delta_mlc: i64,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    delta_mld: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    delta_mlg: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_u64_flex")]
    delta_exp: u64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    balance_mlc_after: i64,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    balance_mld_after: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    balance_mlg_after: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    reason: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    flow_type: String,
    #[serde(default = "default_diminishing_one", deserialize_with = "deserialize_f64_flex_one")]
    diminishing_factor: f64,
    #[serde(default)]
    metadata: serde_json::Value,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    created_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    created_at_ms: i64,
}

/// Authoritative idempotent Dual-Currency (MLC + MLD) reward & sink ledger stored in `reward_ledger`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(from = "RewardLedgerDocRaw")]
pub struct RewardLedgerDoc {
    pub id: String,
    pub user_id: String,
    pub idempotency_key: String,
    /// "MLC" | "MLD" | "DUAL"
    pub currency: String,
    pub delta_mlc: i64,
    pub delta_mld: i64,
    pub delta_exp: u64,
    pub balance_mlc_after: i64,
    pub balance_mld_after: i64,
    pub reason: String,
    /// "faucet" | "sink" | "transfer" | "admin" | "rebase"
    pub flow_type: String,
    pub diminishing_factor: f64,
    pub metadata: serde_json::Value,
    pub created_at: String,
    pub created_at_ms: i64,
}

impl From<RewardLedgerDocRaw> for RewardLedgerDoc {
    fn from(r: RewardLedgerDocRaw) -> Self {
        Self {
            id: r.id,
            user_id: r.user_id,
            idempotency_key: r.idempotency_key,
            currency: if r.currency.eq_ignore_ascii_case("MLG") {
                "MLD".to_string()
            } else {
                r.currency
            },
            delta_mlc: r.delta_mlc,
            delta_mld: r.delta_mld.or(r.delta_mlg).unwrap_or(0),
            delta_exp: r.delta_exp,
            balance_mlc_after: r.balance_mlc_after,
            balance_mld_after: r.balance_mld_after.or(r.balance_mlg_after).unwrap_or(0),
            reason: r.reason,
            flow_type: r.flow_type,
            diminishing_factor: r.diminishing_factor,
            metadata: r.metadata,
            created_at: r.created_at,
            created_at_ms: r.created_at_ms,
        }
    }
}

fn default_diminishing_one() -> f64 {
    1.0
}

#[derive(Debug, Clone, Deserialize)]
struct ProfileSnapshotDocRaw {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    user_id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    trigger: String,
    #[serde(default)]
    actor_id: Option<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    full_name: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    role: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    education_level: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    grade_level: String,
    #[serde(default)]
    school_name: Option<String>,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    wallet_balance_mlc: i64,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    wallet_balance_mld: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_opt_i64_flex")]
    wallet_balance_mlg: Option<i64>,
    #[serde(default, deserialize_with = "deserialize_u64_flex")]
    wallet_exp: u64,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    daily_streak: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    owned_items: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    equipped: EquippedLoadout,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    exam_equipped: ExamEquippedLoadout,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    presets: Vec<LoadoutPreset>,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    max_preset_slots: u32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pet_breakthrough_ranks: HashMap<String, u8>,
    #[serde(default, deserialize_with = "deserialize_u64_flex")]
    wallet_version: u64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    created_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    created_at_ms: i64,
}

/// Automatic backup snapshot of a user's profile + wallet loadout before major mutations (Admin 1-click restore).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(from = "ProfileSnapshotDocRaw")]
pub struct ProfileSnapshotDoc {
    pub id: String,
    pub user_id: String,
    pub trigger: String,
    pub actor_id: Option<String>,
    pub full_name: String,
    pub role: String,
    pub education_level: String,
    pub grade_level: String,
    pub school_name: Option<String>,
    pub wallet_balance_mlc: i64,
    pub wallet_balance_mld: i64,
    pub wallet_exp: u64,
    pub daily_streak: u32,
    pub owned_items: Vec<String>,
    pub equipped: EquippedLoadout,
    pub exam_equipped: ExamEquippedLoadout,
    pub presets: Vec<LoadoutPreset>,
    /// v9.0 Preset slot capacity (3 free by default; unlock slot 4 & 5 via MLD sink, max 5).
    #[serde(default = "default_max_preset_slots")]
    pub max_preset_slots: u32,
    /// v9.0 Per-pet breakthrough ranks (`pet_id -> 1..=5`) unlocked via MLD + MLC sink.
    #[serde(default)]
    pub pet_breakthrough_ranks: HashMap<String, u8>,
    pub wallet_version: u64,
    pub created_at: String,
    pub created_at_ms: i64,
}

impl From<ProfileSnapshotDocRaw> for ProfileSnapshotDoc {
    fn from(r: ProfileSnapshotDocRaw) -> Self {
        Self {
            id: r.id,
            user_id: r.user_id,
            trigger: r.trigger,
            actor_id: r.actor_id,
            full_name: r.full_name,
            role: r.role,
            education_level: r.education_level,
            grade_level: r.grade_level,
            school_name: r.school_name,
            wallet_balance_mlc: r.wallet_balance_mlc,
            wallet_balance_mld: r.wallet_balance_mld.or(r.wallet_balance_mlg).unwrap_or(0),
            wallet_exp: r.wallet_exp,
            daily_streak: r.daily_streak,
            owned_items: r.owned_items,
            equipped: r.equipped,
            exam_equipped: r.exam_equipped,
            max_preset_slots: (r.max_preset_slots as usize)
                .max(3)
                .max(r.presets.len())
                .min(5) as u32,
            presets: r.presets,
            pet_breakthrough_ranks: r.pet_breakthrough_ranks,
            wallet_version: r.wallet_version,
            created_at: r.created_at,
            created_at_ms: r.created_at_ms,
        }
    }
}

/// Global Broadcast Banner displayed across the app (`info` | `maintenance` | `event`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemBroadcastDoc {
    pub id: String,
    /// "info" | "maintenance" | "event"
    pub level: String,
    pub title: String,
    pub message: String,
    #[serde(default)]
    pub link_url: Option<String>,
    #[serde(default = "default_true_v3")]
    pub is_active: bool,
    #[serde(default)]
    pub expires_at_ms: Option<i64>,
    pub created_by: String,
    pub created_by_name: String,
    pub created_at: String,
    pub created_at_ms: i64,
}

/// Runtime Moderation, Hard Maintenance Mode & Anti-Inflation Config stored in `system_runtime_config`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemRuntimeConfigDoc {
    pub id: String, // singleton "global"
    #[serde(default)]
    pub maintenance_mode: bool,
    #[serde(default = "default_runtime_maint_scope")]
    pub maintenance_scope: String,
    #[serde(default)]
    pub maintenance_message: String,
    #[serde(default)]
    pub maintenance_started_at: Option<String>,
    #[serde(default)]
    pub maintenance_started_at_ms: Option<i64>,
    #[serde(default)]
    pub maintenance_estimated_end_at: Option<String>,
    #[serde(default)]
    pub maintenance_estimated_end_at_ms: Option<i64>,
    #[serde(default)]
    pub maintenance_scheduled_start_at: Option<String>,
    #[serde(default)]
    pub maintenance_scheduled_start_at_ms: Option<i64>,
    #[serde(default = "default_runtime_maint_grace")]
    pub maintenance_allow_active_exam_grace_minutes: u32,
    #[serde(default)]
    pub maintenance_updated_by: Option<String>,
    #[serde(default)]
    pub custom_banned_words: Vec<String>,
    #[serde(default)]
    pub block_spam_links: bool,
    #[serde(default = "default_daily_mlc_cap")]
    pub daily_repeatable_mlc_cap: i64,
    #[serde(default = "default_giftcode_max_admin")]
    pub giftcode_max_mlc_admin: i64,
    #[serde(default = "default_giftcode_max_super_admin")]
    pub giftcode_max_mlc_super_admin: i64,
    #[serde(default = "default_inflation_alert_threshold")]
    pub inflation_alert_threshold_mlc: i64,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

fn default_runtime_maint_scope() -> String {
    "all".to_string()
}
fn default_runtime_maint_grace() -> u32 {
    15
}
fn default_daily_mlc_cap() -> i64 {
    600
}
fn default_giftcode_max_admin() -> i64 {
    2_000
}
fn default_giftcode_max_super_admin() -> i64 {
    50_000
}
fn default_inflation_alert_threshold() -> i64 {
    50_000
}

impl Default for SystemRuntimeConfigDoc {
    fn default() -> Self {
        Self {
            id: "global".to_string(),
            maintenance_mode: false,
            maintenance_scope: default_runtime_maint_scope(),
            maintenance_message: "Hệ thống đang bảo trì nâng cấp trong ít phút. Vui lòng quay lại sau.".to_string(),
            maintenance_started_at: None,
            maintenance_started_at_ms: None,
            maintenance_estimated_end_at: None,
            maintenance_estimated_end_at_ms: None,
            maintenance_scheduled_start_at: None,
            maintenance_scheduled_start_at_ms: None,
            maintenance_allow_active_exam_grace_minutes: default_runtime_maint_grace(),
            maintenance_updated_by: None,
            custom_banned_words: Vec::new(),
            block_spam_links: true,
            daily_repeatable_mlc_cap: default_daily_mlc_cap(),
            giftcode_max_mlc_admin: default_giftcode_max_admin(),
            giftcode_max_mlc_super_admin: default_giftcode_max_super_admin(),
            inflation_alert_threshold_mlc: default_inflation_alert_threshold(),
            updated_at: String::new(),
            updated_at_ms: 0,
        }
    }
}

/// Live Admin Shop Item Override / Custom Item stored inside `economy_ledger` (`doc_kind: "shop_item_override"`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShopItemOverrideDoc {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub category: String,
    /// "profile_prestige" | "vip_fx_themes" | "audio_bgm" | "mld_vault"
    #[serde(default = "default_shop_section_v5")]
    pub shop_section: String,
    #[serde(default = "default_rarity_v5")]
    pub rarity: String,
    #[serde(default)]
    pub price_mlc: i64,
    #[serde(default)]
    pub price_mld: i64,
    #[serde(default = "default_true_v3")]
    pub is_active: bool,
    #[serde(default)]
    pub is_custom: bool,
    #[serde(default)]
    pub is_deleted: bool,
    #[serde(default)]
    pub preview_colors: Vec<String>,
    #[serde(default)]
    pub updated_by: String,
    pub created_at: String,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

fn default_shop_section_v5() -> String {
    "profile_prestige".to_string()
}

fn default_rarity_v5() -> String {
    "rare".to_string()
}

// =========================================================================
// PILLAR 5 (P2): PRIVATE GROUPS (`teacher_exam_studio` & `student_study_group`)
// =========================================================================

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct GroupMemberEntry {
    pub user_id: String,
    pub full_name: String,
    #[serde(default)]
    pub username: String,
    pub system_role: String,
    /// In-group role: "lead" | "deputy" | "member"
    pub group_role: String,
    pub joined_at: String,
    #[serde(default)]
    pub weekly_points: u64,
    #[serde(default)]
    pub contributed_mlc: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupPendingEntry {
    pub user_id: String,
    pub full_name: String,
    #[serde(default)]
    pub username: String,
    pub system_role: String,
    #[serde(default)]
    pub note: String,
    pub requested_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GroupPomodoroState {
    #[serde(default)]
    pub active: bool,
    /// "focus" | "break" | "idle"
    #[serde(default)]
    pub phase: String,
    #[serde(default)]
    pub duration_minutes: u32,
    #[serde(default)]
    pub started_at_ms: i64,
    #[serde(default)]
    pub ends_at_ms: i64,
    #[serde(default)]
    pub host_user_id: Option<String>,
    #[serde(default)]
    pub host_name: Option<String>,
    #[serde(default)]
    pub topic: String,
    #[serde(default)]
    pub participant_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrivateGroupDoc {
    pub id: String,
    /// "teacher_exam_studio" | "student_study_group"
    pub kind: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub grade: String,
    pub invite_code: String,
    /// "auto" | "approval"
    #[serde(default = "default_group_join_policy")]
    pub join_policy: String,
    #[serde(default = "default_group_max_members")]
    pub max_members: u32,
    pub owner_id: String,
    pub owner_name: String,
    #[serde(default)]
    pub members: Vec<GroupMemberEntry>,
    #[serde(default)]
    pub member_ids: Vec<String>,
    #[serde(default)]
    pub pending_requests: Vec<GroupPendingEntry>,
    #[serde(default)]
    pub admin_only_chat: bool,
    #[serde(default)]
    pub is_locked: bool,
    #[serde(default)]
    pub is_disbanded: bool,
    #[serde(default)]
    pub pinned_message_id: Option<String>,
    /// Group Space Level (upgradable by contributing MLC hard sink!)
    #[serde(default = "default_group_space_level")]
    pub space_level: u32,
    #[serde(default)]
    pub space_mlc_pool: i64,
    #[serde(default)]
    pub pomodoro: GroupPomodoroState,
    pub created_at: String,
    pub updated_at: String,
    pub created_at_ms: i64,
}

fn default_group_join_policy() -> String {
    "approval".to_string()
}
fn default_group_max_members() -> u32 {
    30
}
fn default_group_space_level() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupExamComment {
    pub id: String,
    pub question_id: String,
    pub author_id: String,
    pub author_name: String,
    pub content: String,
    #[serde(default)]
    pub resolved: bool,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupExamVersion {
    pub version: u32,
    pub editor_id: String,
    pub editor_name: String,
    pub summary: String,
    pub status: String,
    pub question_count: usize,
    pub questions_snapshot: Vec<crate::models::Question>,
    pub created_at: String,
    pub created_at_ms: i64,
}

/// Private Exam Vault draft strictly isolated from public `exams` collection.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupExamDraftDoc {
    pub id: String,
    pub group_id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub subject: String,
    #[serde(default)]
    pub grade: String,
    #[serde(default = "default_draft_duration")]
    pub duration_minutes: u32,
    /// "draft" | "pending_review" | "approved" | "published"
    #[serde(default = "default_draft_status")]
    pub status: String,
    pub creator_id: String,
    pub creator_name: String,
    #[serde(default)]
    pub approved_by: Option<String>,
    #[serde(default)]
    pub published_exam_id: Option<String>,
    #[serde(default)]
    pub published_share_code: Option<String>,
    #[serde(default)]
    pub questions: Vec<crate::models::Question>,
    #[serde(default)]
    pub comments: Vec<GroupExamComment>,
    #[serde(default)]
    pub versions: Vec<GroupExamVersion>,
    #[serde(default = "default_draft_version")]
    pub current_version: u32,
    pub created_at: String,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

fn default_draft_duration() -> u32 {
    45
}
fn default_draft_status() -> String {
    "draft".to_string()
}
fn default_draft_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupMessageDoc {
    pub id: String,
    pub group_id: String,
    pub sender_id: String,
    pub sender_name: String,
    pub sender_role: String,
    #[serde(default)]
    pub sender_cosmetics: ChatSenderCosmetics,
    pub content: String,
    /// Optional attached Simulation Card, Mistake Card, or KaTeX block
    #[serde(default)]
    pub attachments: Vec<ChatAttachment>,
    #[serde(default)]
    pub is_pinned: bool,
    #[serde(default)]
    pub deleted: bool,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupMiniQuizQuestion {
    pub id: String,
    pub content: String,
    pub options: Vec<String>,
    pub correct_index: usize,
    #[serde(default)]
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupMiniQuizAttempt {
    pub user_id: String,
    pub user_name: String,
    pub score: u32,
    pub total: u32,
    pub duration_sec: u32,
    pub submitted_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupMiniQuizDoc {
    pub id: String,
    pub group_id: String,
    pub title: String,
    #[serde(default)]
    pub subject: String,
    pub creator_id: String,
    pub creator_name: String,
    pub questions: Vec<GroupMiniQuizQuestion>,
    #[serde(default)]
    pub attempts: Vec<GroupMiniQuizAttempt>,
    #[serde(default = "default_true_v3")]
    pub is_active: bool,
    pub created_at: String,
    pub created_at_ms: i64,
}

// =========================================================================
// v6.0 ULTRA — LIMITED SHOP STOCK, SERVER EVENTS HUB & REFRESH TOKENS
// =========================================================================

/// Authoritative MongoDB stock counter for `limited` / `SSS` time-limited items (`shop_limited_stock`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShopLimitedStockDoc {
    pub item_id: String,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    pub stock_total: u32,
    #[serde(default, deserialize_with = "deserialize_u32_flex")]
    pub stock_remaining: u32,
    #[serde(default)]
    pub sale_ends_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub sale_ends_at_ms: i64,
    #[serde(default)]
    pub updated_at: String,
}

/// Real MongoDB Server Event (`server_events`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerEventDoc {
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub id: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub slug: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub title: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub description: String,
    /// "multiplier" | "leaderboard_race" | "limited_drop" | "seasonal_quest" | "reward_gift"
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub event_type: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub banner_theme: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub badge_label: String,
    #[serde(default = "default_event_multiplier", deserialize_with = "deserialize_f64_flex_one")]
    pub mlc_multiplier: f64,
    #[serde(default = "default_event_multiplier", deserialize_with = "deserialize_f64_flex_one")]
    pub mld_multiplier: f64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub reward_mlc: i64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub reward_mld: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub reward_items: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub featured_item_ids: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub starts_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub starts_at_ms: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub ends_at: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub ends_at_ms: i64,
    #[serde(default = "default_true_v3")]
    pub is_active: bool,
    #[serde(default)]
    pub priority: i32,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub created_by: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub created_at: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub updated_at: String,
}

fn default_event_multiplier() -> f64 {
    1.0
}

/// Idempotent per-user claim record for Server Events (`event_claims`, unique index on `{ event_id, user_id }`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventClaimDoc {
    pub id: String,
    pub event_id: String,
    pub user_id: String,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub reward_mlc: i64,
    #[serde(default, deserialize_with = "deserialize_i64_flex")]
    pub reward_mld: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub reward_items: Vec<String>,
    pub claimed_at: String,
    pub claimed_at_ms: i64,
}

/// SHA-256 hashed refresh token record for rotation & reuse detection (`refresh_tokens`, TTL on `expires_at`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RefreshTokenDoc {
    pub id: String,
    pub user_id: String,
    pub family_id: String,
    pub token_hash: String,
    #[serde(default)]
    pub user_agent: String,
    #[serde(default)]
    pub ip: String,
    #[serde(default)]
    pub revoked: bool,
    #[serde(default)]
    pub replaced_by: Option<String>,
    pub created_at: String,
    pub created_at_ms: i64,
    pub expires_at: mongodb::bson::DateTime,
    pub expires_at_ms: i64,
}

// =========================================================================
// v7.0 HYPER-UPGRADE DOCUMENTS (MARKET, P2P TRADE, BADGES, AFFINITY, FUNDS, EVENTS, REAL USAGE)
// =========================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketListingDoc {
    pub id: String,
    pub seller_id: String,
    pub seller_name: String,
    pub item_id: String,
    pub item_name: String,
    pub category: String,
    pub rarity: String,
    pub quantity: u32,
    pub tier: u8,
    pub price_mlc: i64,
    pub price_mld: i64,
    pub floor_mlc: i64,
    pub ceiling_mlc: i64,
    /// `"active" | "sold" | "cancelled"`
    pub status: String,
    #[serde(default)]
    pub buyer_id: Option<String>,
    #[serde(default)]
    pub buyer_name: Option<String>,
    #[serde(default)]
    pub fee_mlc: i64,
    #[serde(default)]
    pub fee_mld: i64,
    pub created_at: String,
    pub created_at_ms: i64,
    #[serde(default)]
    pub closed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TradeAssetBundle {
    #[serde(default)]
    pub mlc: i64,
    #[serde(default)]
    pub mld: i64,
    /// `(item_id, quantity, tier)`
    #[serde(default)]
    pub items: Vec<TradeItemSpec>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TradeItemSpec {
    pub item_id: String,
    #[serde(default = "default_inventory_qty")]
    pub quantity: u32,
    #[serde(default = "default_inventory_tier")]
    pub tier: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct P2PTradeOfferDoc {
    pub id: String,
    pub sender_id: String,
    pub sender_name: String,
    pub receiver_id: String,
    pub receiver_name: String,
    pub offer: TradeAssetBundle,
    pub request: TradeAssetBundle,
    #[serde(default)]
    pub note: String,
    /// `"pending" | "accepted" | "cancelled" | "expired"`
    pub status: String,
    pub created_at: String,
    pub created_at_ms: i64,
    #[serde(default)]
    pub resolved_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TeacherCustomBadgeDoc {
    pub id: String,
    pub name: String,
    pub description: String,
    /// `"shield" | "star" | "hexagon" | "crown" | "medal"`
    pub shape: String,
    pub icon: String,
    pub gradient_from: String,
    pub gradient_to: String,
    /// `"solid" | "glow" | "shimmer" | "rainbow" | "pulse"`
    pub border_style: String,
    pub created_by: String,
    pub creator_name: String,
    pub created_at: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FriendAffinityDoc {
    pub id: String,
    pub pair_key: String,
    pub user_a: String,
    pub user_b: String,
    #[serde(default)]
    pub affinity_points: u64,
    #[serde(default)]
    pub relationship: Option<String>,
    #[serde(default)]
    pub pending_relationship: Option<String>,
    #[serde(default)]
    pub pending_requested_by: Option<String>,
    /// Per-viewer custom nickname (`viewer_user_id -> nickname_for_partner`)
    #[serde(default)]
    pub nicknames: HashMap<String, String>,
    #[serde(default)]
    pub last_interaction_at: String,
    #[serde(default)]
    pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupFundLedgerEntry {
    pub id: String,
    pub actor_id: String,
    pub actor_name: String,
    /// `"contribute" | "unlock_skin" | "activate_buff"`
    pub kind: String,
    pub amount_mlc: i64,
    pub amount_mld: i64,
    pub note: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupFundBuff {
    pub active: bool,
    pub label: String,
    pub bonus_pct: u32,
    pub expires_at: String,
    pub expires_at_ms: i64,
    pub activated_by: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupFundDoc {
    pub id: String,
    /// `"class" | "community"`
    pub scope: String,
    pub target_id: String,
    #[serde(default)]
    pub balance_mlc: i64,
    #[serde(default)]
    pub balance_mld: i64,
    #[serde(default)]
    pub active_skin_id: String,
    #[serde(default)]
    pub unlocked_skin_ids: Vec<String>,
    #[serde(default)]
    pub active_buff: Option<GroupFundBuff>,
    #[serde(default)]
    pub ledger: Vec<GroupFundLedgerEntry>,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BossRaidAttackerEntry {
    pub user_id: String,
    pub display_name: String,
    pub username: String,
    pub damage: u64,
    pub attacks: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BossRaidDoc {
    pub id: String,
    pub week_key: String,
    pub boss_name: String,
    pub boss_title: String,
    pub subject: String,
    pub hp_current: i64,
    pub hp_max: i64,
    /// `"active" | "defeated"`
    pub status: String,
    pub reward_chest_id: String,
    pub reward_chest_name: String,
    pub reward_mlc: i64,
    pub reward_mld: i64,
    pub ends_at: String,
    #[serde(default)]
    pub attackers: HashMap<String, BossRaidAttackerEntry>,
    #[serde(default)]
    pub reward_claimed_users: Vec<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserEventProgressDoc {
    pub id: String,
    pub user_id: String,
    #[serde(default)]
    pub speed_blitz_day: String,
    #[serde(default)]
    pub speed_blitz_attempts_today: u32,
    #[serde(default)]
    pub speed_blitz_best_score: u32,
    #[serde(default)]
    pub speed_blitz_best_combo: u32,
    #[serde(default)]
    pub boss_attack_day: String,
    #[serde(default)]
    pub boss_attacks_today: u32,
    #[serde(default)]
    pub survival_cycle_key: String,
    #[serde(default)]
    pub survival_day: u32,
    #[serde(default)]
    pub survival_last_checkin_day: String,
    #[serde(default)]
    pub survival_claimed_days: Vec<u32>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaterialUsageEventDoc {
    pub id: String,
    pub user_id: String,
    pub material_id: String,
    pub day_bucket: String,
    pub created_at: String,
    pub created_at_ms: i64,
}

/// Wave 2: Per-user persistent Interactive Curriculum lesson progress, bookmarks, notes & anti-farm reward state.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurriculumProgressDoc {
    pub id: String,
    pub user_id: String,
    pub lesson_id: String,
    /// `"not_started" | "in_progress" | "completed" | "mastered"`
    pub status: String,
    #[serde(default)]
    pub progress_pct: u32,
    #[serde(default)]
    pub last_section_id: Option<String>,
    #[serde(default)]
    pub checkpoint_score_pct: Option<u32>,
    #[serde(default)]
    pub completed_at: Option<String>,
    #[serde(default)]
    pub bookmarked: bool,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub study_seconds: u64,
    #[serde(default)]
    pub reward_claimed: bool,
    pub updated_at: String,
    pub updated_at_ms: i64,
}

// =========================================================================
// METALEARN AI v8.0 PRODUCTION OVERHAUL — SHARED CANONICAL CONTRACTS
// =========================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DragMatchBucketDef {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DragMatchCardDef {
    pub id: String,
    pub text: String,
    pub target_bucket_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClozeSequenceTileDef {
    pub id: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum InteractiveExerciseSpec {
    DragMatchBuckets {
        id: String,
        title: String,
        prompt: String,
        buckets: Vec<DragMatchBucketDef>,
        cards: Vec<DragMatchCardDef>,
        explanation: String,
    },
    ClozeSequence {
        id: String,
        mode: String, // "cloze" | "sequence"
        title: String,
        prompt: String,
        #[serde(default)]
        template_segments: Option<Vec<String>>,
        tiles: Vec<ClozeSequenceTileDef>,
        correct_order: Vec<String>,
        explanation: String,
    },
    GeometryGraphSandbox {
        id: String,
        sandbox_type: String, // "parabola_target" | "polygon_transform" | "vector_balance" | "wave_match"
        title: String,
        prompt: String,
        initial_params: HashMap<String, f64>,
        target_params: HashMap<String, f64>,
        tolerance: f64,
        #[serde(default)]
        target_points: Option<Vec<[f64; 2]>>,
        #[serde(default)]
        grid_snap: Option<f64>,
        explanation: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoadmapMilestoneV8 {
    pub id: String,
    pub order: u32,
    pub title: String,
    pub duration_minutes: u32,
    pub summary_markdown: String,
    #[serde(default)]
    pub key_formulas: Vec<String>,
    #[serde(default)]
    pub interactive_exercises: Vec<InteractiveExerciseSpec>,
    #[serde(default)]
    pub socratic_hints: Vec<String>,
    #[serde(default = "default_review_intervals_v8")]
    pub review_intervals_days: Vec<u32>,
    #[serde(default)]
    pub completed: bool,
    #[serde(default)]
    pub mastered_score: Option<u32>,
    #[serde(default)]
    pub completed_at: Option<String>,
}

fn default_review_intervals_v8() -> Vec<u32> {
    vec![1, 3, 7]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningRoadmapV8Doc {
    pub id: String,
    pub user_id: String,
    pub title: String,
    pub goal: String,
    pub subject: String,
    pub grade: String,
    /// `"lost_root" | "medium" | "advanced"`
    #[serde(default = "default_self_level_v8")]
    pub self_level: String,
    #[serde(default = "default_daily_minutes_v8")]
    pub daily_minutes: u32,
    #[serde(default)]
    pub source_file_name: Option<String>,
    #[serde(default)]
    pub source_type: Option<String>,
    #[serde(default)]
    pub entry_check_questions: Vec<serde_json::Value>,
    #[serde(default)]
    pub entry_check_completed: bool,
    #[serde(default)]
    pub skipped_milestone_ids: Vec<String>,
    #[serde(default)]
    pub milestones: Vec<RoadmapMilestoneV8>,
    #[serde(default)]
    pub next_review_at: Option<String>,
    #[serde(default = "default_roadmap_schema_v8")]
    pub roadmap_version: u32,
    pub created_at: String,
    pub updated_at: String,
}

fn default_self_level_v8() -> String {
    "medium".to_string()
}

fn default_daily_minutes_v8() -> u32 {
    30
}

fn default_roadmap_schema_v8() -> u32 {
    8
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusViolationEventDoc {
    /// `"tab_switch" | "window_blur" | "fullscreen_exit" | "back_navigation"`
    pub kind: String,
    pub occurred_at_ms: i64,
    #[serde(default)]
    pub away_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusLockdownSessionDoc {
    pub id: String,
    pub user_id: String,
    /// `"pomodoro_strict" | "direct_clock"`
    pub mode: String,
    /// `"flip" | "ring"`
    #[serde(default = "default_clock_style_v8")]
    pub clock_style: String,
    /// `"countdown" | "stopwatch"`
    #[serde(default = "default_timer_direction_v8")]
    pub timer_direction: String,
    pub target_minutes: u32,
    #[serde(default)]
    pub goal_note: String,
    pub started_at_ms: i64,
    #[serde(default)]
    pub ended_at_ms: Option<i64>,
    /// `"active" | "completed" | "failed_violation" | "surrendered"`
    pub status: String,
    #[serde(default)]
    pub violation_count: u32,
    #[serde(default = "default_max_violations_v8")]
    pub max_violations: u32,
    #[serde(default)]
    pub total_away_ms: u64,
    #[serde(default = "default_integrity_score_v8")]
    pub integrity_score: u8,
    #[serde(default)]
    pub violations: Vec<FocusViolationEventDoc>,
    #[serde(default)]
    pub surrender_reason: Option<String>,
    #[serde(default)]
    pub rewarded_mlc: i64,
    pub created_at: String,
    pub updated_at: String,
}

fn default_clock_style_v8() -> String {
    "flip".to_string()
}

fn default_timer_direction_v8() -> String {
    "countdown".to_string()
}

fn default_max_violations_v8() -> u32 {
    3
}

fn default_integrity_score_v8() -> u8 {
    100
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComboReceiptPieceDoc {
    pub item_id: String,
    pub name: String,
    pub category: String,
    pub already_owned: bool,
    pub refund_mlc: i64,
    pub refund_mld: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComboPurchaseReceiptDoc {
    pub combo_id: String,
    pub combo_name: String,
    pub granted_items: Vec<ComboReceiptPieceDoc>,
    pub already_owned_items: Vec<ComboReceiptPieceDoc>,
    pub refund_mlc: i64,
    pub refund_mld: i64,
    pub final_charged_mlc: i64,
    pub final_charged_mld: i64,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn exam_equipped_loadout_deserializes_both_new_and_legacy_field_names() {
        let from_new: ExamEquippedLoadout = serde_json::from_value(json!({
            "theme": "exam_theme_galaxy",
            "answer_effect": "ans_fx_neon_pulse",
            "transition": "trans_fx_smooth_slide",
            "timer_style": "timer_skin_flip",
            "celebration": "celeb_fx_aurora"
        }))
        .expect("deserialize new alias keys");
        assert_eq!(from_new.exam_theme, "exam_theme_galaxy");
        assert_eq!(from_new.answer_effect, "ans_fx_neon_pulse");
        assert_eq!(from_new.transition_effect, "trans_fx_smooth_slide");
        assert_eq!(from_new.timer_skin, "timer_skin_flip");
        assert_eq!(from_new.celebration_effect, "celeb_fx_aurora");

        let from_legacy: ExamEquippedLoadout = serde_json::from_value(json!({
            "exam_theme": "exam_theme_classic_paper",
            "answer_effect": "ans_fx_ripple",
            "transition_effect": "trans_fx_spotlight",
            "timer_skin": "timer_skin_neon_ring",
            "celebration_effect": "celeb_fx_gold_confetti"
        }))
        .expect("deserialize legacy keys");
        assert_eq!(from_legacy.exam_theme, "exam_theme_classic_paper");
        assert_eq!(from_legacy.answer_effect, "ans_fx_ripple");
        assert_eq!(from_legacy.transition_effect, "trans_fx_spotlight");
        assert_eq!(from_legacy.timer_skin, "timer_skin_neon_ring");
        assert_eq!(from_legacy.celebration_effect, "celeb_fx_gold_confetti");

        let canonical = from_legacy.to_canonical();
        assert_eq!(canonical.theme, "exam_theme_classic_paper");
        assert_eq!(canonical.answer_effect, "ans_fx_ripple");
        assert_eq!(canonical.transition, "trans_fx_spotlight");
        assert_eq!(canonical.timer_style, "timer_skin_neon_ring");
        assert_eq!(canonical.celebration, "celeb_fx_gold_confetti");

        let from_nulls: ExamEquippedLoadout = serde_json::from_value(json!({
            "theme": null,
            "transition": null
        }))
        .expect("deserialize with nulls");
        let default_canonical = from_nulls.to_canonical();
        assert_eq!(default_canonical.theme, "exam_theme_default");
        assert_eq!(default_canonical.answer_effect, "ans_fx_default");
        assert_eq!(default_canonical.transition, "trans_fx_default");
        assert_eq!(default_canonical.timer_style, "timer_skin_default");
        assert_eq!(default_canonical.celebration, "celeb_fx_default");
    }
}
