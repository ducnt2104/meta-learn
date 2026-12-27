//! Shared schemas for MetaLearn AI v5.0 Unified 4-Section Shop Catalog,
//! Evolution Upgrade Engine (Tier 1→4), MLD (Kim Cương Tri Thức) Vault & Filter Engine.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoreShopItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub rarity: String,
    pub price: u32,
    pub config: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct V3ShopItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub rarity: String,
    pub price: u32,
    pub config: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CanonicalThemeItem {
    pub id: String,
    pub label: String,
    #[serde(rename = "shortLabel")]
    pub short_label: String,
    pub description: String,
    pub category: String,
    pub free: bool,
    #[serde(rename = "coinPrice")]
    pub coin_price: u32,
    #[serde(rename = "isDark")]
    pub is_dark: bool,
    pub swatches: [String; 3],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Phase2ShopItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub mega_group: String,
    pub rarity: String,
    pub price: u32,
    pub style: String,
    #[serde(default)]
    pub styles: Vec<String>,
    pub engine: String,
    pub colors: [String; 3],
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model_glb: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wave: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_freq: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamShopItem {
    pub id: String,
    pub category: String,
    pub name: String,
    pub description: String,
    pub price_mlc: u32,
    pub rarity: String,
    pub skin_key: String,
    pub preview_colors: Vec<String>,
    pub sort_order: u32,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MldVaultItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub rarity: String,
    pub price_mlc: u32,
    #[serde(default, alias = "mlg_cost", alias = "mlg")]
    pub price_mld: u32,
    pub style: String,
    pub fx_preset: String,
    pub max_tier: u8,
    pub colors: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vip_badge: Option<String>,
    pub engine: String,
    pub sort_order: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpgradeCostResult {
    pub item_id: String,
    pub rarity: String,
    pub can_upgrade: bool,
    pub current_tier: u8,
    pub next_tier: u8,
    pub max_tier: u8,
    pub cost_mlc: u32,
    #[serde(alias = "mlg_cost", alias = "mlg")]
    pub cost_mld: u32,
    pub tier_label: String,
    pub current_tier_label: String,
    pub next_tier_label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stone_item_id: Option<String>,
    pub perks_vi: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShopSummaryItem {
    pub index: u32,
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub shop_section: String,
    pub main_tab: String,
    pub mega_group: String,
    pub bundle: String,
    pub rarity: String,
    pub price: u32,
    #[serde(default, alias = "mlg_cost", alias = "mlg")]
    pub price_mld: u32,
    pub max_tier: u8,
    pub fx_preset: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vip_badge: Option<String>,
    pub style: String,
    pub styles: Vec<String>,
    pub engine: String,
    pub colors: Vec<String>,
    pub is_free: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub skin_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_dark: Option<bool>,
    pub sort_order: u32,
}

#[derive(Debug, Clone, Copy)]
pub struct PetEvolutionStageInfo {
    pub stage: u8,
    pub label: &'static str,
    pub min_xp: u64,
    pub next_min_xp: Option<u64>,
    pub scale: f64,
    pub aura_glow: bool,
    pub title_suffix: &'static str,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PetBuffsResult {
    pub pet_id: String,
    pub rarity: String,
    pub xp: u64,
    pub stage: u8,
    pub stage_label: String,
    pub title_suffix: String,
    pub min_xp: u64,
    pub next_min_xp: Option<u64>,
    pub progress_pct: f64,
    pub scale: f64,
    pub aura_glow: bool,
    pub mlc_bonus_pct: u32,
    pub exp_bonus_pct: u32,
    pub streak_shield: bool,
    pub wrong_review_reminder: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeeklyRotationItem {
    pub id: String,
    pub name: String,
    pub category: String,
    pub shop_section: String,
    pub main_tab: String,
    pub rarity: String,
    pub original_price_mlc: u32,
    pub rotation_price_mlc: u32,
    pub discount_pct: u32,
    #[serde(alias = "mlg_cost", alias = "mlg")]
    pub mld_cost: u32,
    pub limited_tag: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeeklyRotationResult {
    pub iso_year: i32,
    pub iso_week: u32,
    pub week_key: String,
    pub discount_pct: u32,
    pub seed_hex: String,
    pub items: Vec<WeeklyRotationItem>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ShopActionValidationRequest {
    #[serde(default)]
    pub action: String,
    #[serde(default)]
    pub item_id: String,
    #[serde(default)]
    pub balance_mlc: i64,
    #[serde(default, alias = "mlg_balance", alias = "mlg")]
    pub balance_mld: i64,
    #[serde(default)]
    pub owned_ids: Vec<String>,
    #[serde(default)]
    pub expected_price: Option<u32>,
    #[serde(default, alias = "expected_mlg_price", alias = "mlg_cost")]
    pub expected_price_mld: Option<u32>,
    #[serde(default)]
    pub discount_pct: Option<u32>,
    #[serde(default)]
    pub current_tier: Option<u8>,
    #[serde(default)]
    pub preset_name: Option<String>,
    #[serde(default)]
    pub existing_preset_count: Option<usize>,
    #[serde(default)]
    pub max_presets: Option<usize>,
    #[serde(default)]
    pub loadout: Option<HashMap<String, Value>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ShopActionValidationResult {
    pub valid: bool,
    pub ok: bool,
    pub action: String,
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub item_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shop_section: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub equip_slot: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub price_mlc: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub price_mld: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remaining_balance_mlc: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remaining_balance_mld: Option<i64>,
    pub already_owned: bool,
    pub insufficient_funds: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub unowned_loadout_ids: Vec<String>,
}
