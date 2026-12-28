//! Shop v7.0 High-Speed WASM Helpers (`shop/v7_calc.rs`):
//! - `shop_filter_sort_wasm(items_json, query, filters_json)`:
//!   Vietnamese diacritic-insensitive fuzzy search, multi-facet filtering, and deterministic sorting.
//! - `shop_batch_cost_wasm(tiers_json)`:
//!   Exact 7-tier cumulative MLC + MLD upgrade & batch-buy calculator matching Frozen Contract v7.0.

use crate::codec::fold_vietnamese;
use serde::{Deserialize, Serialize};

pub const MAX_TIER_V7: u8 = 7;

/// Frozen Contract v7.0 exact step costs: index = `from_tier - 1` (0 => 1->2, ..., 5 => 6->7).
pub const V7_UPGRADE_STEP_SCHEDULE: [(u8, u64, u64, &str); 6] = [
    (2, 600, 8, "Bậc 2 · Tinh Anh"),
    (3, 1_600, 20, "Bậc 3 · Sử Thi"),
    (4, 3_800, 45, "Bậc 4 · Tối Thượng"),
    (5, 8_500, 95, "Bậc 5 · Huyền Thoại (S)"),
    (6, 18_000, 180, "Bậc 6 · Thần Thoại (SS)"),
    (7, 36_000, 340, "Bậc 7 · Siêu Việt (SSS)"),
];

pub fn v7_tier_label(tier: u8) -> &'static str {
    match tier {
        0 | 1 => "Bậc 1 · Nguyên Bản",
        2 => "Bậc 2 · Tinh Anh",
        3 => "Bậc 3 · Sử Thi",
        4 => "Bậc 4 · Tối Thượng",
        5 => "Bậc 5 · Huyền Thoại (S)",
        6 => "Bậc 6 · Thần Thoại (SS)",
        _ => "Bậc 7 · Siêu Việt (SSS)",
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct ShopFilterItemInput {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub rarity: String,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub price_mlc: u64,
    #[serde(default)]
    pub price_mld: u64,
    #[serde(default)]
    pub owned: bool,
    #[serde(default)]
    pub tier: u8,
    #[serde(default)]
    pub featured_rank: i64,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ShopFilterOptionsInput {
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub rarity: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub owned_only: Option<bool>,
    #[serde(default)]
    pub unowned_only: Option<bool>,
    #[serde(default)]
    pub max_price_mlc: Option<u64>,
    #[serde(default)]
    pub max_price_mld: Option<u64>,
    #[serde(default)]
    pub min_tier: Option<u8>,
    #[serde(default)]
    pub sort_by: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ShopFilterSortOutput {
    pub ids: Vec<String>,
    pub indices: Vec<usize>,
    pub scores: Vec<f32>,
    pub total: usize,
}

fn fold_clean(s: &str) -> String {
    let folded = fold_vietnamese(s);
    let mut out = String::with_capacity(folded.len());
    let mut prev_space = false;
    for ch in folded.chars() {
        if ch.is_alphanumeric() {
            out.push(ch);
            prev_space = false;
        } else if !prev_space && !out.is_empty() {
            out.push(' ');
            prev_space = true;
        }
    }
    out.trim().to_string()
}

fn rarity_weight(rarity: &str) -> u8 {
    match rarity.trim().to_ascii_lowercase().as_str() {
        "limited" | "exclusive" => 7,
        "supreme" | "sss" => 6,
        "mythic" | "ss" | "unique" => 5,
        "legendary" | "s" => 4,
        "epic" => 3,
        "rare" => 2,
        _ => 1,
    }
}

fn is_subsequence(needle: &str, haystack: &str) -> bool {
    let mut n_chars = needle.chars();
    let Some(mut cur) = n_chars.next() else {
        return true;
    };
    for h in haystack.chars() {
        if h == cur {
            if let Some(next) = n_chars.next() {
                cur = next;
            } else {
                return true;
            }
        }
    }
    false
}

fn fuzzy_score_item(query_folded: &str, query_tokens: &[&str], item: &ShopFilterItemInput) -> f32 {
    if query_folded.is_empty() {
        return 1.0;
    }
    let name_f = fold_clean(&item.name);
    let id_f = fold_clean(&item.id);
    let desc_f = fold_clean(&item.description);
    let cat_f = fold_clean(&item.category);
    let tags_f: Vec<String> = item.tags.iter().map(|t| fold_clean(t)).collect();

    let mut score = 0.0f32;
    if name_f == query_folded || id_f == query_folded {
        score += 120.0;
    } else if name_f.starts_with(query_folded) {
        score += 95.0;
    } else if name_f.contains(query_folded) {
        score += 75.0;
    } else if id_f.contains(query_folded) {
        score += 65.0;
    }

    let mut matched_tokens = 0usize;
    for tok in query_tokens {
        if tok.is_empty() {
            continue;
        }
        if name_f.contains(tok) {
            score += 28.0;
            matched_tokens += 1;
        } else if tags_f.iter().any(|t| t.contains(tok)) {
            score += 20.0;
            matched_tokens += 1;
        } else if desc_f.contains(tok) || cat_f.contains(tok) || id_f.contains(tok) {
            score += 14.0;
            matched_tokens += 1;
        } else if tok.len() >= 3 && is_subsequence(tok, &name_f) {
            score += 8.0;
            matched_tokens += 1;
        }
    }

    if !query_tokens.is_empty() && matched_tokens < query_tokens.len() {
        return 0.0;
    }

    if !query_tokens.is_empty() && matched_tokens == query_tokens.len() {
        score += 22.0;
    }

    score
}

pub fn shop_filter_sort_impl(items_json: &str, query: &str, filters_json: &str) -> String {
    let items: Vec<ShopFilterItemInput> = match serde_json::from_str(items_json) {
        Ok(v) => v,
        Err(_) => {
            return serde_json::to_string(&ShopFilterSortOutput {
                ids: Vec::new(),
                indices: Vec::new(),
                scores: Vec::new(),
                total: 0,
            })
            .unwrap_or_else(|_| r#"{"ids":[],"indices":[],"scores":[],"total":0}"#.to_string());
        }
    };

    let filters: ShopFilterOptionsInput = if filters_json.trim().is_empty() {
        ShopFilterOptionsInput::default()
    } else {
        serde_json::from_str(filters_json).unwrap_or_default()
    };

    let cat_filter = filters
        .category
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let rarity_filter = filters
        .rarity
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");
    let source_filter = filters
        .source
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s != "all");

    let q_folded = fold_clean(query);
    let q_tokens: Vec<&str> = q_folded.split_whitespace().collect();

    let mut matched: Vec<(usize, f32)> = Vec::with_capacity(items.len());
    for (idx, item) in items.iter().enumerate() {
        if let Some(ref cat) = cat_filter {
            if item.category.trim().to_ascii_lowercase() != *cat {
                continue;
            }
        }
        if let Some(ref rar) = rarity_filter {
            if item.rarity.trim().to_ascii_lowercase() != *rar {
                continue;
            }
        }
        if let Some(ref src) = source_filter {
            if item.source.trim().to_ascii_lowercase() != *src {
                continue;
            }
        }
        if filters.owned_only == Some(true) && !item.owned {
            continue;
        }
        if filters.unowned_only == Some(true) && item.owned {
            continue;
        }
        if let Some(max_mlc) = filters.max_price_mlc {
            if item.price_mlc > max_mlc {
                continue;
            }
        }
        if let Some(max_mld) = filters.max_price_mld {
            if item.price_mld > max_mld {
                continue;
            }
        }
        if let Some(min_tier) = filters.min_tier {
            if item.tier < min_tier {
                continue;
            }
        }

        let score = fuzzy_score_item(&q_folded, &q_tokens, item);
        if !q_folded.is_empty() && score <= 0.0 {
            continue;
        }
        matched.push((idx, score));
    }

    let sort_mode = filters
        .sort_by
        .as_deref()
        .unwrap_or("featured")
        .trim()
        .to_ascii_lowercase();

    matched.sort_by(|&(ia, sa), &(ib, sb)| {
        let a = &items[ia];
        let b = &items[ib];
        // When a search query is active, prioritize relevance score first unless explicit price/name sort requested
        if !q_folded.is_empty() && sort_mode == "featured" {
            let ord = sb.total_cmp(&sa);
            if ord != std::cmp::Ordering::Equal {
                return ord;
            }
        }
        match sort_mode.as_str() {
            "price_asc" => (a.price_mld * 1000 + a.price_mlc)
                .cmp(&(b.price_mld * 1000 + b.price_mlc))
                .then_with(|| ia.cmp(&ib)),
            "price_desc" => (b.price_mld * 1000 + b.price_mlc)
                .cmp(&(a.price_mld * 1000 + a.price_mlc))
                .then_with(|| ia.cmp(&ib)),
            "rarity_desc" => rarity_weight(&b.rarity)
                .cmp(&rarity_weight(&a.rarity))
                .then_with(|| b.price_mld.cmp(&a.price_mld))
                .then_with(|| b.price_mlc.cmp(&a.price_mlc))
                .then_with(|| ia.cmp(&ib)),
            "tier_desc" => b
                .tier
                .cmp(&a.tier)
                .then_with(|| rarity_weight(&b.rarity).cmp(&rarity_weight(&a.rarity)))
                .then_with(|| ia.cmp(&ib)),
            "name_asc" => fold_clean(&a.name)
                .cmp(&fold_clean(&b.name))
                .then_with(|| ia.cmp(&ib)),
            _ => a
                .featured_rank
                .cmp(&b.featured_rank)
                .then_with(|| rarity_weight(&b.rarity).cmp(&rarity_weight(&a.rarity)))
                .then_with(|| ia.cmp(&ib)),
        }
    });

    let total = matched.len();
    let mut ids = Vec::with_capacity(total);
    let mut indices = Vec::with_capacity(total);
    let mut scores = Vec::with_capacity(total);
    for (idx, sc) in matched {
        ids.push(items[idx].id.clone());
        indices.push(idx);
        scores.push(sc);
    }

    serde_json::to_string(&ShopFilterSortOutput {
        ids,
        indices,
        scores,
        total,
    })
    .unwrap_or_else(|_| r#"{"ids":[],"indices":[],"scores":[],"total":0}"#.to_string())
}

// =========================================================================
// 7-Tier Cumulative Upgrade & Batch Buy Cost Calculator
// =========================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct BatchUpgradeEntryInput {
    #[serde(default)]
    pub item_id: String,
    #[serde(alias = "current_tier", default = "default_tier_one")]
    pub from_tier: u8,
    #[serde(alias = "target_tier", default = "default_tier_max")]
    pub to_tier: u8,
}

fn default_tier_one() -> u8 {
    1
}
fn default_tier_max() -> u8 {
    MAX_TIER_V7
}

#[derive(Debug, Clone, Deserialize)]
pub struct BatchBuyEntryInput {
    #[serde(default)]
    pub item_id: String,
    #[serde(default)]
    pub unit_mlc: u64,
    #[serde(default)]
    pub unit_mld: u64,
    #[serde(default = "default_qty_one")]
    pub quantity: u32,
    #[serde(default)]
    pub discount_pct: f64,
}

fn default_qty_one() -> u32 {
    1
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
enum BatchCostPayload {
    Object {
        #[serde(default)]
        upgrades: Vec<BatchUpgradeEntryInput>,
        #[serde(default)]
        buys: Vec<BatchBuyEntryInput>,
        #[serde(default)]
        balance_mlc: Option<u64>,
        #[serde(default)]
        balance_mld: Option<u64>,
    },
    UpgradeArray(Vec<BatchUpgradeEntryInput>),
}

#[derive(Debug, Clone, Serialize)]
pub struct TierStepCost {
    pub from_tier: u8,
    pub to_tier: u8,
    pub label: String,
    pub mlc: u64,
    pub mld: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpgradeItemBreakdown {
    pub item_id: String,
    pub from_tier: u8,
    pub to_tier: u8,
    pub from_label: String,
    pub to_label: String,
    pub total_mlc: u64,
    pub total_mld: u64,
    pub steps: Vec<TierStepCost>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BuyItemBreakdown {
    pub item_id: String,
    pub quantity: u32,
    pub total_mlc: u64,
    pub total_mld: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ShopBatchCostOutput {
    pub total_mlc: u64,
    pub total_mld: u64,
    pub upgrade_mlc: u64,
    pub upgrade_mld: u64,
    pub buy_mlc: u64,
    pub buy_mld: u64,
    pub can_afford: bool,
    pub shortfall_mlc: u64,
    pub shortfall_mld: u64,
    pub max_tier: u8,
    pub upgrade_breakdown: Vec<UpgradeItemBreakdown>,
    pub buy_breakdown: Vec<BuyItemBreakdown>,
}

pub fn compute_cumulative_upgrade_v7(from_tier: u8, to_tier: u8) -> (u64, u64, Vec<TierStepCost>) {
    let start = from_tier.clamp(1, MAX_TIER_V7);
    let end = to_tier.clamp(start, MAX_TIER_V7);
    let mut sum_mlc: u64 = 0;
    let mut sum_mld: u64 = 0;
    let mut steps = Vec::with_capacity((end - start) as usize);

    for t in start..end {
        let idx = (t - 1) as usize;
        if let Some(&(next_t, mlc, mld, label)) = V7_UPGRADE_STEP_SCHEDULE.get(idx) {
            sum_mlc = sum_mlc.saturating_add(mlc);
            sum_mld = sum_mld.saturating_add(mld);
            steps.push(TierStepCost {
                from_tier: t,
                to_tier: next_t,
                label: label.to_string(),
                mlc,
                mld,
            });
        }
    }

    (sum_mlc, sum_mld, steps)
}

pub fn shop_batch_cost_impl(tiers_json: &str) -> String {
    let parsed: BatchCostPayload = match serde_json::from_str(tiers_json) {
        Ok(p) => p,
        Err(_) => {
            return serde_json::to_string(&ShopBatchCostOutput {
                total_mlc: 0,
                total_mld: 0,
                upgrade_mlc: 0,
                upgrade_mld: 0,
                buy_mlc: 0,
                buy_mld: 0,
                can_afford: true,
                shortfall_mlc: 0,
                shortfall_mld: 0,
                max_tier: MAX_TIER_V7,
                upgrade_breakdown: Vec::new(),
                buy_breakdown: Vec::new(),
            })
            .unwrap_or_else(|_| "{}".to_string());
        }
    };

    let (upgrades, buys, bal_mlc, bal_mld) = match parsed {
        BatchCostPayload::Object {
            upgrades,
            buys,
            balance_mlc,
            balance_mld,
        } => (upgrades, buys, balance_mlc, balance_mld),
        BatchCostPayload::UpgradeArray(arr) => (arr, Vec::new(), None, None),
    };

    let mut upgrade_mlc: u64 = 0;
    let mut upgrade_mld: u64 = 0;
    let mut upgrade_breakdown = Vec::with_capacity(upgrades.len());

    for entry in upgrades {
        let from_t = entry.from_tier.clamp(1, MAX_TIER_V7);
        let to_t = entry.to_tier.clamp(from_t, MAX_TIER_V7);
        let (mlc, mld, steps) = compute_cumulative_upgrade_v7(from_t, to_t);
        upgrade_mlc = upgrade_mlc.saturating_add(mlc);
        upgrade_mld = upgrade_mld.saturating_add(mld);
        upgrade_breakdown.push(UpgradeItemBreakdown {
            item_id: entry.item_id,
            from_tier: from_t,
            to_tier: to_t,
            from_label: v7_tier_label(from_t).to_string(),
            to_label: v7_tier_label(to_t).to_string(),
            total_mlc: mlc,
            total_mld: mld,
            steps,
        });
    }

    let mut buy_mlc: u64 = 0;
    let mut buy_mld: u64 = 0;
    let mut buy_breakdown = Vec::with_capacity(buys.len());

    for entry in buys {
        let qty = entry.quantity.max(1) as u64;
        let disc = entry.discount_pct.clamp(0.0, 90.0);
        let mult = (100.0 - disc) / 100.0;
        let item_mlc = ((entry.unit_mlc.saturating_mul(qty) as f64) * mult).round() as u64;
        let item_mld = ((entry.unit_mld.saturating_mul(qty) as f64) * mult).round() as u64;
        buy_mlc = buy_mlc.saturating_add(item_mlc);
        buy_mld = buy_mld.saturating_add(item_mld);
        buy_breakdown.push(BuyItemBreakdown {
            item_id: entry.item_id,
            quantity: entry.quantity.max(1),
            total_mlc: item_mlc,
            total_mld: item_mld,
        });
    }

    let total_mlc = upgrade_mlc.saturating_add(buy_mlc);
    let total_mld = upgrade_mld.saturating_add(buy_mld);

    let shortfall_mlc = bal_mlc.map_or(0, |b| total_mlc.saturating_sub(b));
    let shortfall_mld = bal_mld.map_or(0, |b| total_mld.saturating_sub(b));
    let can_afford = shortfall_mlc == 0 && shortfall_mld == 0;

    serde_json::to_string(&ShopBatchCostOutput {
        total_mlc,
        total_mld,
        upgrade_mlc,
        upgrade_mld,
        buy_mlc,
        buy_mld,
        can_afford,
        shortfall_mlc,
        shortfall_mld,
        max_tier: MAX_TIER_V7,
        upgrade_breakdown,
        buy_breakdown,
    })
    .unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seven_tier_cumulative_upgrade_cost_matches_frozen_contract() {
        // 1 -> 7 total: 600 + 1600 + 3800 + 8500 + 18000 + 36000 = 68,500 MLC
        // MLD: 8 + 20 + 45 + 95 + 180 + 340 = 688 MLD
        let (mlc, mld, steps) = compute_cumulative_upgrade_v7(1, 7);
        assert_eq!(mlc, 68_500);
        assert_eq!(mld, 688);
        assert_eq!(steps.len(), 6);

        let payload = r#"{
            "upgrades": [
                {"item_id": "trail_neon", "from_tier": 1, "to_tier": 4},
                {"item_id": "frame_sss", "from_tier": 4, "to_tier": 7}
            ],
            "buys": [
                {"item_id": "chest_legendary", "unit_mlc": 500, "unit_mld": 5, "quantity": 3}
            ],
            "balance_mlc": 60000,
            "balance_mld": 700
        }"#;
        let out: serde_json::Value = serde_json::from_str(&shop_batch_cost_impl(payload)).unwrap();
        assert_eq!(out["upgrade_mlc"], 68_500);
        assert_eq!(out["upgrade_mld"], 688);
        assert_eq!(out["buy_mlc"], 1_500);
        assert_eq!(out["buy_mld"], 15);
        assert_eq!(out["total_mlc"], 70_000);
        assert_eq!(out["total_mld"], 703);
        assert_eq!(out["can_afford"], false);
        assert_eq!(out["shortfall_mlc"], 10_000);
        assert_eq!(out["shortfall_mld"], 3);
    }

    #[test]
    fn vietnamese_diacritic_insensitive_shop_filter_sort_works() {
        let items = r#"[
            {"id":"t1","name":"Vệt Sao Băng Cực Quang","category":"cursor_trails","rarity":"legendary","price_mlc":1200,"price_mld":10,"owned":false,"tier":1,"featured_rank":2},
            {"id":"t2","name":"Khung Phượng Hoàng Lửa","category":"avatar_frames","rarity":"mythic","price_mlc":2400,"price_mld":25,"owned":true,"tier":5,"featured_rank":1},
            {"id":"t3","name":"Vệt Cánh Hoa Anh Đào","category":"cursor_trails","rarity":"rare","price_mlc":400,"price_mld":0,"owned":false,"tier":1,"featured_rank":3}
        ]"#;
        let res: serde_json::Value = serde_json::from_str(&shop_filter_sort_impl(
            items,
            "vet sao bang",
            r#"{"category":"cursor_trails"}"#,
        ))
        .unwrap();
        assert_eq!(res["total"], 1);
        assert_eq!(res["ids"][0], "t1");

        let sorted: serde_json::Value = serde_json::from_str(&shop_filter_sort_impl(
            items,
            "",
            r#"{"sort_by":"price_desc"}"#,
        ))
        .unwrap();
        assert_eq!(sorted["ids"][0], "t2");
        assert_eq!(sorted["ids"][2], "t3");
    }
}
