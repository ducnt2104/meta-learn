//! MetaLearn AI v7.0 Hyper-Upgrade Shop, Inventory, Gacha, Mystery Chests, Compendium,
//! Theme/Exam Bundles, and P2P Marketplace + 1-1 Atomic Escrow Trade Routes.

use crate::auth::{AuthUser, OptionalAuthUser};
use crate::bounty;
use crate::catalog_registry;
use crate::catalog_v7_data;
use crate::db_collections::ConsolidatedDbExt;
use crate::economy_tx::{
    build_wallet_ws_patch, get_wallet_hot, refresh_wallet_hot, run_mlc_transaction_cached,
    run_mlc_transaction_with_wallet_cached, MlcTxSpec,
};
use crate::error::{AppError, AppResult};
use crate::matching::normalize_vn;
use crate::models::{now_iso, User};
use crate::models_v3::{
    canonicalize_inventory_id, MarketListingDoc, P2PTradeOfferDoc, TradeAssetBundle, TradeItemSpec,
    UserWalletDoc,
};
use crate::realtime::RealtimeEvent;
use crate::routes::chat::sanitize_chat_xss;
use crate::routes::economy::{
    cosmetic_upgrade_cost, cosmetic_upgrade_direct_cost, current_cosmetic_tier,
    resolve_canonical_item_id, upgrade_cosmetic_tier, wallet_owns_item, UpgradeCosmeticRequest,
    V7_MAX_COSMETIC_TIER,
};
use crate::state::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;
use futures_util::TryStreamExt;
use mongodb::bson::doc;
use mongodb::options::ReturnDocument;
use rand::Rng;
use serde::Deserialize;
use serde_json::json;
use std::collections::HashSet;
use uuid::Uuid;

pub const MARKET_FEE_PERCENT: i64 = 5;

// =========================================================================
// 1. DIRECT UPGRADE 1->7, BATCH BUY, BATCH UPGRADE
// =========================================================================

/// `POST /api/shop/upgrade-direct` — Direct single-transaction upgrade from current tier to `target_tier` (2..=7).
pub async fn shop_upgrade_direct(
    state: State<AppState>,
    auth: AuthUser,
    req: Json<UpgradeCosmeticRequest>,
) -> AppResult<Json<serde_json::Value>> {
    upgrade_cosmetic_tier(state, auth, req).await
}

#[derive(Deserialize)]
pub struct BatchBuyItemReq {
    pub item_id: String,
    #[serde(default = "default_qty_one")]
    pub quantity: u32,
}

fn default_qty_one() -> u32 {
    1
}

#[derive(Deserialize)]
pub struct BatchBuyRequest {
    pub items: Vec<BatchBuyItemReq>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
    #[serde(default)]
    pub currency: Option<String>,
}

/// `POST /api/shop/batch-buy` — Atomic multi-item purchase protected by Per-User Async Mutex.
pub async fn shop_batch_buy(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BatchBuyRequest>,
) -> AppResult<Json<serde_json::Value>> {
    if req.items.is_empty() || req.items.len() > 25 {
        return Err(AppError::validation(
            "INVALID_BATCH_SIZE",
            "Giỏ hàng hàng loạt phải có từ 1 đến 25 vật phẩm.",
        ));
    }

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
    let pay_direct_mld = req
        .currency
        .as_deref()
        .map(|c| c.trim().eq_ignore_ascii_case("mld"))
        .unwrap_or(false);

    let mut total_mlc = 0_i64;
    let mut total_mld = 0_i64;
    let mut grant_keys: Vec<String> = Vec::new();
    let mut inv_grants: Vec<(String, u32, String)> = Vec::new();
    let mut purchased_summary: Vec<serde_json::Value> = Vec::new();
    let mut seen_non_stackable: HashSet<String> = HashSet::new();

    for entry in &req.items {
        let raw_id = entry.item_id.trim();
        let qty = entry.quantity.clamp(1, 20);
        if raw_id.is_empty() {
            continue;
        }

        // Stackable Mystery Chest?
        if let Some(chest) = catalog_v7_data::lookup_chest_def(raw_id) {
            if chest.price_mlc <= 0 && chest.price_mld <= 0 {
                return Err(AppError::validation(
                    "ITEM_NOT_FOR_SALE",
                    format!("Rương '{}' chỉ nhận được qua sự kiện.", chest.name),
                ));
            }
            let mlc = chest.price_mlc.saturating_mul(qty as i64);
            let mld = chest.price_mld.saturating_mul(qty as i64);
            total_mlc = total_mlc.saturating_add(mlc);
            total_mld = total_mld.saturating_add(mld);
            inv_grants.push((chest.id.to_string(), qty, "shop".to_string()));
            purchased_summary.push(json!({
                "item_id": chest.id,
                "quantity": qty,
                "mlc": mlc,
                "mld": mld,
            }));
            continue;
        }

        // Exam Room item?
        if let Some(ex) = bounty::lookup_exam_shop_item(raw_id) {
            let cid = canonicalize_inventory_id(&ex.id);
            if bounty::is_exam_shop_item_owned_wallet(&wallet, ex, &overrides)
                || !seen_non_stackable.insert(cid)
            {
                continue;
            }
            let (mlc, mld) = if pay_direct_mld && ex.price_mlc > 0 {
                (0, catalog_registry::direct_mld_price_for_item(&ex.id, ex.price_mlc, 0))
            } else {
                (ex.price_mlc.max(0), 0)
            };
            total_mlc = total_mlc.saturating_add(mlc);
            total_mld = total_mld.saturating_add(mld);
            grant_keys.push(ex.id.clone());
            inv_grants.push((ex.id.clone(), 1, "shop".to_string()));
            purchased_summary.push(json!({
                "item_id": ex.id,
                "quantity": 1,
                "mlc": mlc,
                "mld": mld,
            }));
            continue;
        }

        // Main Catalog item?
        let Some(cat) = catalog_registry::lookup_item(raw_id) else {
            return Err(AppError::validation(
                "UNKNOWN_ITEM",
                format!("Không tìm thấy vật phẩm '{raw_id}' trong cửa hàng."),
            ));
        };
        if !catalog_registry::is_shop_direct_purchasable(cat.id) {
            return Err(AppError::validation(
                "ITEM_EXCLUSIVE_SOURCE",
                format!(
                    "Vật phẩm '{}' thuộc nguồn đặc biệt ({}), không mua trực tiếp trong giỏ hàng.",
                    cat.name,
                    catalog_registry::acquisition_source_for_item(cat.id)
                ),
            ));
        }

        let is_stackable = catalog_v7_data::lookup_v7_meta(cat.id)
            .map(|m| m.stackable)
            .unwrap_or(false)
            || catalog_registry::is_consumable_item(cat.id);

        let cid = canonicalize_inventory_id(cat.id);
        if !is_stackable
            && (wallet_owns_item(&wallet, cat.id, &overrides)
                || !seen_non_stackable.insert(cid))
        {
            continue;
        }

        let eff_qty = if is_stackable { qty } else { 1 };
        let base_mlc = overrides
            .iter()
            .find(|ov| ov.is_active && !ov.is_deleted && ov.id.eq_ignore_ascii_case(cat.id))
            .map(|ov| ov.price_mlc.max(0))
            .unwrap_or(cat.price.max(0));
        let base_mld = overrides
            .iter()
            .find(|ov| ov.is_active && !ov.is_deleted && ov.id.eq_ignore_ascii_case(cat.id))
            .map(|ov| ov.price_mld.max(0))
            .unwrap_or_else(|| catalog_registry::price_mld_for_item(cat.id).max(0));

        let (unit_mlc, unit_mld) = if pay_direct_mld && base_mlc > 0 {
            (0, catalog_registry::direct_mld_price_for_item(cat.id, base_mlc, base_mld))
        } else {
            (base_mlc, base_mld)
        };
        let mlc = unit_mlc.saturating_mul(eff_qty as i64);
        let mld = unit_mld.saturating_mul(eff_qty as i64);
        total_mlc = total_mlc.saturating_add(mlc);
        total_mld = total_mld.saturating_add(mld);
        for k in catalog_registry::canonical_ownership_keys(cat) {
            if !grant_keys.contains(&k) {
                grant_keys.push(k);
            }
        }
        inv_grants.push((cat.id.to_string(), eff_qty, "shop".to_string()));
        purchased_summary.push(json!({
            "item_id": cat.id,
            "quantity": eff_qty,
            "mlc": mlc,
            "mld": mld,
        }));
    }

    if purchased_summary.is_empty() {
        return Ok(Json(json!({
            "ok": true,
            "purchased": false,
            "purchased_items": [],
            "total_mlc": 0,
            "total_mld": 0,
            "balance": wallet.balance,
            "mld_balance": wallet.mld_balance,
            "owned_items": wallet.owned_items,
            "inventory": wallet.inventory,
            "wallet": wallet,
        })));
    }

    if wallet.balance < total_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MetaLearn Coin không đủ để mua giỏ hàng (cần {total_mlc} MLC, hiện có {} MLC).",
                wallet.balance
            ),
        ));
    }
    if wallet.mld_balance < total_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức không đủ để mua giỏ hàng (cần {total_mld} MLD, hiện có {} MLD).",
                wallet.mld_balance
            ),
        ));
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("batch_buy:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("batch_buy:{}:{}", auth.user.id, Uuid::new_v4()));

    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "SHOP_BATCH_BUY".to_string(),
            delta_mlc: -total_mlc,
            delta_mld: -total_mld,
            grant_items: grant_keys.clone(),
            inventory_grants: inv_grants,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "items_count": purchased_summary.len(),
                "total_mlc": total_mlc,
                "total_mld": total_mld,
                "title_vi": format!("Mua hàng loạt {} vật phẩm cửa hàng", purchased_summary.len()),
            }),
            ..Default::default()
        },
    )
    .await?;

    if !outcome.duplicate {
        state.cache.invalidate_admin_caches().await;
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&outcome.wallet, "shop_batch_buy", &grant_keys),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "purchased": !outcome.duplicate,
        "duplicate": outcome.duplicate,
        "purchased_items": purchased_summary,
        "total_mlc": if outcome.duplicate { 0 } else { total_mlc },
        "total_mld": if outcome.duplicate { 0 } else { total_mld },
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "owned_items": outcome.wallet.owned_items,
        "inventory": outcome.wallet.inventory,
        "inventoryDelta": if outcome.duplicate { Vec::<String>::new() } else { grant_keys },
        "cosmetic_tiers": outcome.wallet.cosmetic_tiers,
        "equipped": outcome.wallet.equipped,
        "exam_equipped": outcome.wallet.exam_equipped,
        "wallet": outcome.wallet,
    })))
}

#[derive(Deserialize)]
pub struct BatchUpgradeRequest {
    pub item_ids: Vec<String>,
    #[serde(default)]
    pub target_tier: Option<u8>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/shop/batch-upgrade` — Atomic multi-item evolution (Tier 1..=7) protected by Per-User Async Mutex.
/// NEVER clears `equipped` or `exam_equipped` slots!
pub async fn shop_batch_upgrade(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BatchUpgradeRequest>,
) -> AppResult<Json<serde_json::Value>> {
    if req.item_ids.is_empty() || req.item_ids.len() > 20 {
        return Err(AppError::validation(
            "INVALID_BATCH_SIZE",
            "Vui lòng chọn từ 1 đến 20 vật phẩm để nâng cấp hàng loạt.",
        ));
    }

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let mut wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    // Self-heal stale L1 wallet cache before ever rejecting an owned item in batch upgrade
    let missing_in_hot = req.item_ids.iter().any(|raw| {
        let trimmed = raw.trim();
        !trimmed.is_empty() && !wallet_owns_item(&wallet, trimmed, &overrides)
    });
    if missing_in_hot {
        wallet = refresh_wallet_hot(&state, &db, &auth.user.id).await?;
    }

    let mut total_mlc = 0_i64;
    let mut total_mld = 0_i64;
    let mut upgrades: Vec<(String, u8)> = Vec::new();
    let mut backfill_keys: Vec<String> = Vec::new();
    let mut upgraded_rows: Vec<serde_json::Value> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for raw in &req.item_ids {
        let trimmed = raw.trim();
        let canonical = resolve_canonical_item_id(trimmed);
        let eff_id = if canonical.is_empty() {
            trimmed
        } else {
            canonical.as_str()
        };
        let cid = canonicalize_inventory_id(eff_id);
        if cid.is_empty() || !seen.insert(cid) {
            continue;
        }
        if !wallet_owns_item(&wallet, eff_id, &overrides) {
            return Err(AppError::item_not_owned(
                eff_id.to_string(),
                format!("Bạn chưa sở hữu vật phẩm '{eff_id}' nên không thể tiến hóa."),
            ));
        }
        if !catalog_registry::wallet_explicitly_lists_item(&wallet.owned_items, eff_id) {
            for k in catalog_registry::canonical_keys_for_raw_id(eff_id) {
                if !backfill_keys.contains(&k) {
                    backfill_keys.push(k);
                }
            }
        }
        let cur = current_cosmetic_tier(&wallet, eff_id);
        if cur >= V7_MAX_COSMETIC_TIER {
            continue;
        }
        let (next_tier, step_mlc, step_mld, _) = match req.target_tier {
            Some(target) if target > cur => {
                cosmetic_upgrade_direct_cost(cur, target.min(V7_MAX_COSMETIC_TIER))?
            }
            Some(_) => continue,
            None => cosmetic_upgrade_cost(cur)?,
        };
        total_mlc = total_mlc.saturating_add(step_mlc);
        total_mld = total_mld.saturating_add(step_mld);
        upgrades.push((eff_id.to_string(), next_tier));
        upgraded_rows.push(json!({
            "item_id": eff_id,
            "from_tier": cur,
            "to_tier": next_tier,
            "mlc": step_mlc,
            "mld": step_mld,
        }));
    }

    if upgrades.is_empty() {
        return Err(AppError::validation(
            "MAX_TIER_REACHED",
            "Tất cả vật phẩm đã chọn đều đạt bậc mục tiêu hoặc tối đa (Bậc 7).",
        ));
    }
    if wallet.balance < total_mlc || wallet.mld_balance < total_mld {
        wallet = refresh_wallet_hot(&state, &db, &auth.user.id).await?;
    }
    if wallet.balance < total_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MetaLearn Coin không đủ (cần {total_mlc} MLC, hiện có {} MLC).",
                wallet.balance
            ),
        ));
    }
    if wallet.mld_balance < total_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức không đủ (cần {total_mld} MLD, hiện có {} MLD).",
                wallet.mld_balance
            ),
        ));
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("batch_upg:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("batch_upg:{}:{}", auth.user.id, Uuid::new_v4()));

    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "SHOP_BATCH_UPGRADE".to_string(),
            delta_mlc: -total_mlc,
            delta_mld: -total_mld,
            cosmetic_tier_upgrades: upgrades,
            grant_items: backfill_keys,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "items_count": upgraded_rows.len(),
                "total_mlc": total_mlc,
                "total_mld": total_mld,
                "title_vi": format!("Tiến hóa hàng loạt {} vật phẩm", upgraded_rows.len()),
            }),
            ..Default::default()
        },
    )
    .await?;

    if !outcome.duplicate {
        state.cache.invalidate_admin_caches().await;
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&outcome.wallet, "shop_batch_upgrade", &[]),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "upgraded": upgraded_rows,
        "duplicate": outcome.duplicate,
        "total_mlc": if outcome.duplicate { 0 } else { total_mlc },
        "total_mld": if outcome.duplicate { 0 } else { total_mld },
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "owned_items": outcome.wallet.owned_items,
        "inventory": outcome.wallet.inventory,
        "cosmetic_tiers": outcome.wallet.cosmetic_tiers,
        "equipped": outcome.wallet.equipped,
        "exam_equipped": outcome.wallet.exam_equipped,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// 2. CURATED EXAM ROOM & THEME BUNDLES (/api/shop/bundles)
// =========================================================================

fn slot_label_vi(cat: &str) -> &'static str {
    match cat {
        "exam_theme" => "Giao diện phòng thi",
        "celebration_effect" => "Hiệu ứng ăn mừng",
        "avatars" => "Ảnh đại diện",
        "avatar_frames" => "Khung đại diện",
        "titles" => "Danh hiệu",
        "badges" => "Huy hiệu",
        "cursor_trails" => "Vệt con trỏ",
        "click_effects" => "Hiệu ứng nhấn",
        "animated_themes" | "themes" => "Giao diện động",
        "banners" => "Ảnh bìa",
        "chat_bubbles" => "Khung chat",
        "bgm_packs" => "Nhạc tập trung",
        _ => "Trang trí",
    }
}

fn evaluate_bundle_for_wallet(
    bundle: &catalog_v7_data::ShopBundleDef,
    wallet: Option<&UserWalletDoc>,
    overrides: &[crate::models_v3::ShopItemOverrideDoc],
) -> (serde_json::Value, i64, i64, Vec<String>) {
    let mut pieces = Vec::with_capacity(bundle.item_ids.len());
    let mut orig_mlc = 0_i64;
    let mut orig_mld = 0_i64;
    let mut unowned_mlc = 0_i64;
    let mut unowned_ids = Vec::new();
    let mut owned_count = 0usize;

    for &iid in &bundle.item_ids {
        let (name, category, ind_mlc, ind_mld) = if let Some(ex) = bounty::lookup_exam_shop_item(iid)
        {
            (ex.name.clone(), ex.category.clone(), ex.price_mlc.max(0), 0_i64)
        } else if let Some(cat) = catalog_registry::lookup_item(iid) {
            (
                cat.name.to_string(),
                cat.category.to_string(),
                cat.price.max(0),
                catalog_registry::price_mld_for_item(cat.id).max(0),
            )
        } else {
            (iid.to_string(), "cosmetic".to_string(), 500, 0)
        };
        let owned = wallet
            .map(|w| wallet_owns_item(w, iid, overrides))
            .unwrap_or(false);
        orig_mlc += ind_mlc;
        orig_mld += ind_mld;
        if owned {
            owned_count += 1;
        } else {
            unowned_mlc += ind_mlc;
            unowned_ids.push(iid.to_string());
        }
        pieces.push(json!({
            "item_id": iid,
            "name": name,
            "slot": category,
            "slot_label": slot_label_vi(&category),
            "category": category,
            "individual_mlc": ind_mlc,
            "individual_mld": ind_mld,
            "owned": owned,
        }));
    }

    let factor = (100_i64 - bundle.discount_percent.min(70) as i64).max(30);
    let full_mlc = ((orig_mlc * factor) / 1000) * 10;
    let full_mld = if bundle.bonus_mld_price > 0 {
        bundle.bonus_mld_price
    } else {
        ((orig_mld * factor) / 100).max(0)
    };
    let final_mlc = if unowned_ids.is_empty() {
        0
    } else if owned_count == 0 {
        full_mlc
    } else {
        (((unowned_mlc * factor) / 1000) * 10).max(50)
    };
    let final_mld = if unowned_ids.is_empty() || full_mld == 0 {
        0
    } else if owned_count == 0 {
        full_mld
    } else {
        ((full_mld * (unowned_ids.len() as i64)) / (bundle.item_ids.len().max(1) as i64)).max(1)
    };
    let deduction_mlc = (full_mlc - final_mlc).max(0);
    let bundle_type = match bundle.kind {
        "exam_bundle" => "exam_room",
        "complete_suite" => "collector",
        _ => "full_theme",
    };

    let view = json!({
        "id": bundle.id,
        "name": bundle.name,
        "tagline": bundle.subtitle,
        "description": bundle.description,
        "bundle_type": bundle_type,
        "rarity": bundle.rarity,
        "colors": bundle.accent_colors,
        "price_mlc": full_mlc,
        "price_mld": full_mld,
        "original_price_mlc": orig_mlc,
        "original_price_mld": orig_mld,
        "discount_percent": bundle.discount_percent,
        "owned_deduction_mlc": deduction_mlc,
        "final_price_mlc": final_mlc,
        "final_price_mld": final_mld,
        "owned_count": owned_count,
        "total_count": bundle.item_ids.len(),
        "fully_owned": unowned_ids.is_empty(),
        "pieces": pieces,
    });
    (view, final_mlc, final_mld, unowned_ids)
}

/// `GET /api/shop/bundles` — Lists curated Exam Room & Full Theme Bundles with dynamic owned-item deduction.
pub async fn list_shop_bundles_v7(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    if opt_auth.0.is_none() {
        if let Some(cached) = state.cache.bundles_cache.get("public").await {
            state.cache.record_hit();
            return Ok(Json(cached));
        }
        state.cache.record_miss();
    }

    let wallet = if let Some(ref u) = opt_auth.0 {
        Some(get_wallet_hot(&state, &db, &u.id).await?)
    } else {
        None
    };

    let bundles: Vec<serde_json::Value> = catalog_v7_data::all_shop_bundles()
        .iter()
        .map(|b| evaluate_bundle_for_wallet(b, wallet.as_ref(), &overrides).0)
        .collect();

    let resp = json!({
        "bundles": bundles,
        "total": bundles.len(),
    });
    if opt_auth.0.is_none() {
        state
            .cache
            .bundles_cache
            .insert("public".to_string(), resp.clone())
            .await;
    }
    Ok(Json(resp))
}

#[derive(Deserialize, Default)]
pub struct BundleBuyRequest {
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/shop/bundles/{id}/buy` — Atomically buys all unowned items in a Bundle with automatic owned-item price deduction!
pub async fn buy_shop_bundle_v7(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(bundle_id): Path<String>,
    body: Option<Json<BundleBuyRequest>>,
) -> AppResult<Json<serde_json::Value>> {
    let Some(bundle) = catalog_v7_data::lookup_shop_bundle(&bundle_id) else {
        return Err(AppError::not_found("Không tìm thấy gói chủ đề này."));
    };

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;

    let (_, final_mlc, final_mld, unowned_ids) =
        evaluate_bundle_for_wallet(bundle, Some(&wallet), &overrides);
    if unowned_ids.is_empty() {
        return Ok(Json(json!({
            "ok": true,
            "purchased": false,
            "already_owned": true,
            "bundle_id": bundle.id,
            "balance": wallet.balance,
            "mld_balance": wallet.mld_balance,
            "inventory": wallet.inventory,
            "owned_items": wallet.owned_items,
            "exam_equipped": wallet.exam_equipped,
            "wallet": wallet,
        })));
    }
    if wallet.balance < final_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MLC không đủ để mua gói '{}' (cần {final_mlc} MLC, hiện có {} MLC).",
                bundle.name, wallet.balance
            ),
        ));
    }
    if wallet.mld_balance < final_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư MLD không đủ để mua gói '{}' (cần {final_mld} MLD, hiện có {} MLD).",
                bundle.name, wallet.mld_balance
            ),
        ));
    }

    let inv_grants: Vec<(String, u32, String)> = unowned_ids
        .iter()
        .map(|id| (id.clone(), 1, "bundle".to_string()))
        .collect();
    let idemp = body
        .and_then(|b| b.0.idempotency_key)
        .filter(|s| !s.trim().is_empty() && s.len() <= 128)
        .map(|s| format!("bundle_buy:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("bundle_buy:{}:{}:{}", auth.user.id, bundle.id, unowned_ids.len()));

    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "SHOP_BUNDLE_BUY".to_string(),
            delta_mlc: -final_mlc,
            delta_mld: -final_mld,
            grant_items: unowned_ids.clone(),
            inventory_grants: inv_grants,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "bundle_id": bundle.id,
                "bundle_name": bundle.name,
                "granted_items": &unowned_ids,
                "title_vi": format!("Mua trọn gói \"{}\"", bundle.name),
            }),
            ..Default::default()
        },
    )
    .await?;

    if !outcome.duplicate {
        state.cache.invalidate_admin_caches().await;
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&outcome.wallet, "shop_bundle_buy", &unowned_ids),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "purchased": !outcome.duplicate,
        "bundle_id": bundle.id,
        "price_paid_mlc": if outcome.duplicate { 0 } else { final_mlc },
        "price_paid_mld": if outcome.duplicate { 0 } else { final_mld },
        "granted_items": unowned_ids,
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "owned_items": outcome.wallet.owned_items,
        "inventory": outcome.wallet.inventory,
        "exam_equipped": outcome.wallet.exam_equipped,
        "equipped": outcome.wallet.equipped,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// 3. ITEM COMPENDIUM & COLLECTION % MILESTONES (/api/shop/compendium)
// =========================================================================

struct CompendiumMilestoneSpec {
    id: &'static str,
    threshold_pct: u32,
    title: &'static str,
    reward_mlc: i64,
    reward_mld: i64,
    reward_item_id: Option<&'static str>,
    reward_item_name: Option<&'static str>,
}

const COMPENDIUM_MILESTONES: &[CompendiumMilestoneSpec] = &[
    CompendiumMilestoneSpec {
        id: "comp_10",
        threshold_pct: 10,
        title: "Nhà Khám Phá 10%",
        reward_mlc: 500,
        reward_mld: 5,
        reward_item_id: Some("v7_bdg_hoc_gia_cham_chi"),
        reward_item_name: Some("Huy hiệu Dấu Ấn Chăm Chỉ"),
    },
    CompendiumMilestoneSpec {
        id: "comp_25",
        threshold_pct: 25,
        title: "Nhà Sưu Tầm 25%",
        reward_mlc: 1200,
        reward_mld: 12,
        reward_item_id: Some("v7_frm_ky_luat_vang"),
        reward_item_name: Some("Khung đại diện Kỷ Luật Ánh Vàng"),
    },
    CompendiumMilestoneSpec {
        id: "comp_50",
        threshold_pct: 50,
        title: "Đại Sưu Tầm Gia 50%",
        reward_mlc: 3000,
        reward_mld: 30,
        reward_item_id: Some("v7_trl_vuong_mien_thu_khoa"),
        reward_item_name: Some("Vệt con trỏ Vương Miện Thủ Khoa"),
    },
    CompendiumMilestoneSpec {
        id: "comp_75",
        threshold_pct: 75,
        title: "Bậc Thầy Kho Báu 75%",
        reward_mlc: 6000,
        reward_mld: 60,
        reward_item_id: Some("v7_thm_ban_linh_chien_than"),
        reward_item_name: Some("Giao diện động Bản Lĩnh Chiến Thần"),
    },
    CompendiumMilestoneSpec {
        id: "comp_100",
        threshold_pct: 100,
        title: "Chí Tôn Toàn Thư 100%",
        reward_mlc: 15000,
        reward_mld: 150,
        reward_item_id: Some("v7_ttl_tri_tue_vo_han"),
        reward_item_name: Some("Danh hiệu Trí Tuệ Vô Hạn"),
    },
];

/// `GET /api/shop/compendium` — Complete catalog encyclopedia showing every item, its `acquisition_source`,
/// user ownership/tier, overall collection %, and claimable milestone rewards.
pub async fn get_shop_compendium(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
    let wallet = if let Some(ref u) = opt_auth.0 {
        Some(get_wallet_hot(&state, &db, &u.id).await?)
    } else {
        None
    };

    let all_static = catalog_registry::all_items();
    let exam_items = bounty::all_exam_shop_items();
    let total_items = all_static.len() + exam_items.len();

    let mut owned_count = 0usize;
    let mut items_out: Vec<serde_json::Value> = Vec::with_capacity(total_items);

    for it in all_static {
        let owned = wallet
            .as_ref()
            .map(|w| wallet_owns_item(w, it.id, &overrides))
            .unwrap_or(it.free);
        if owned {
            owned_count += 1;
        }
        let tier = wallet
            .as_ref()
            .map(|w| current_cosmetic_tier(w, it.id))
            .unwrap_or(1);
        let source = catalog_registry::acquisition_source_for_item(it.id);
        let tradeable = catalog_v7_data::lookup_v7_meta(it.id)
            .map(|m| m.tradeable)
            .unwrap_or(!it.free);
        items_out.push(json!({
            "id": it.id,
            "name": it.name,
            "description": it.description,
            "category": it.category,
            "rarity": it.rarity,
            "acquisition_source": source,
            "price_mlc": it.price,
            "price_mld": catalog_registry::price_mld_for_item(it.id),
            "owned": owned,
            "tier": tier,
            "tradeable": tradeable,
        }));
    }

    for ex in exam_items {
        let owned = wallet
            .as_ref()
            .map(|w| bounty::is_exam_shop_item_owned_wallet(w, ex, &overrides))
            .unwrap_or(ex.price_mlc <= 0);
        if owned {
            owned_count += 1;
        }
        let tier = wallet
            .as_ref()
            .map(|w| current_cosmetic_tier(w, &ex.id))
            .unwrap_or(1);
        items_out.push(json!({
            "id": ex.id,
            "name": ex.name,
            "description": bounty::sanitize_exam_shop_description(&ex.id, &ex.description),
            "category": ex.category,
            "rarity": ex.rarity,
            "acquisition_source": "shop",
            "price_mlc": ex.price_mlc,
            "price_mld": 0,
            "owned": owned,
            "tier": tier,
            "tradeable": ex.price_mlc > 0,
        }));
    }

    let collection_percent = if total_items == 0 {
        0.0
    } else {
        ((owned_count as f64 / total_items as f64) * 1000.0).round() / 10.0
    };

    let claimed_set: HashSet<u32> = wallet
        .as_ref()
        .map(|w| w.claimed_compendium_milestones.iter().copied().collect())
        .unwrap_or_default();

    let milestones: Vec<serde_json::Value> = COMPENDIUM_MILESTONES
        .iter()
        .map(|m| {
            let unlocked = collection_percent >= m.threshold_pct as f64;
            let claimed = claimed_set.contains(&m.threshold_pct);
            json!({
                "id": m.id,
                "threshold_percent": m.threshold_pct,
                "title": m.title,
                "reward_mlc": m.reward_mlc,
                "reward_mld": m.reward_mld,
                "reward_item_id": m.reward_item_id,
                "reward_item_name": m.reward_item_name,
                "unlocked": unlocked,
                "claimed": claimed,
            })
        })
        .collect();

    Ok(Json(json!({
        "total_items": total_items,
        "owned_count": owned_count,
        "collection_percent": collection_percent,
        "milestones": milestones,
        "items": items_out,
    })))
}

#[derive(Deserialize)]
pub struct ClaimCompendiumRequest {
    pub milestone_id: String,
}

/// `POST /api/shop/compendium/claim` — Atomically claims a collection % milestone reward once per user.
pub async fn claim_compendium_milestone(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<ClaimCompendiumRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let mid = req.milestone_id.trim();
    let Some(spec) = COMPENDIUM_MILESTONES
        .iter()
        .find(|m| m.id.eq_ignore_ascii_case(mid) || format!("{}", m.threshold_pct) == mid)
    else {
        return Err(AppError::not_found("Không tìm thấy mốc phần thưởng Thư viện này."));
    };

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if wallet
        .claimed_compendium_milestones
        .contains(&spec.threshold_pct)
    {
        return Err(AppError::conflict("Bạn đã nhận mốc phần thưởng này rồi."));
    }

    let overrides = crate::routes::admin_v3::load_shop_overrides_cached(&state, &db).await;
    let all_static = catalog_registry::all_items();
    let exam_items = bounty::all_exam_shop_items();
    let total_items = all_static.len() + exam_items.len();
    let owned_count = all_static
        .iter()
        .filter(|it| catalog_registry::has_ownership(&wallet, it.id, &overrides))
        .count()
        + exam_items
            .iter()
            .filter(|ex| bounty::is_exam_shop_item_owned_wallet(&wallet, ex, &overrides))
            .count();
    let pct = if total_items == 0 {
        0.0
    } else {
        (owned_count as f64 / total_items as f64) * 100.0
    };
    if pct < spec.threshold_pct as f64 {
        return Err(AppError::validation(
            "MILESTONE_NOT_REACHED",
            format!(
                "Bạn mới sưu tầm {:.1}% vật phẩm (cần đạt {}% để nhận mốc này).",
                pct, spec.threshold_pct
            ),
        ));
    }

    // Mark claimed atomically first
    let upd = db
        .col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! {
                "user_id": &auth.user.id,
                "claimed_compendium_milestones": { "$ne": spec.threshold_pct as i32 }
            },
            doc! { "$addToSet": { "claimed_compendium_milestones": spec.threshold_pct as i32 } },
        )
        .await?;
    if upd.modified_count == 0 {
        return Err(AppError::conflict("Bạn đã nhận mốc phần thưởng này rồi."));
    }

    let grant_items: Vec<String> = spec
        .reward_item_id
        .map(|s| vec![s.to_string()])
        .unwrap_or_default();
    let outcome = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("compendium:{}:{}", auth.user.id, spec.id),
            kind: "COMPENDIUM_MILESTONE".to_string(),
            delta_mlc: spec.reward_mlc,
            delta_mld: spec.reward_mld,
            grant_items: grant_items.clone(),
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "milestone_id": spec.id,
                "threshold_percent": spec.threshold_pct,
                "title_vi": format!("Thưởng mốc Thư viện vật phẩm {}", spec.title),
            }),
            ..Default::default()
        },
    )
    .await?;

    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&outcome.wallet, "compendium_milestone", &grant_items),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "milestone_id": spec.id,
        "awarded_mlc": spec.reward_mlc,
        "awarded_mld": spec.reward_mld,
        "awarded_items": grant_items,
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// 4. GACHA (SEPARATED FROM SHOP, TRANSPARENT RATES + PITY) & MYSTERY CHESTS
// =========================================================================

/// `GET /api/shop/gacha` — Transparent Gacha banner info, drop rates & user's live Pity counter.
pub async fn get_gacha_info(
    State(state): State<AppState>,
    opt_auth: OptionalAuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let wallet = if let Some(ref u) = opt_auth.0 {
        Some(get_wallet_hot(&state, &db, &u.id).await?)
    } else {
        None
    };
    let banners = catalog_v7_data::all_gacha_banners();
    let primary = &banners[0];
    let pity_current = wallet
        .as_ref()
        .and_then(|w| w.gacha_pity.get(primary.id).copied())
        .unwrap_or(0);

    let rates: Vec<serde_json::Value> = primary
        .drop_rates
        .iter()
        .map(|r| {
            let color = match r.rarity {
                "mythic" => "#F43F5E",
                "legendary" => "#F59E0B",
                "epic" => "#A855F7",
                _ => "#38BDF8",
            };
            json!({
                "rarity": r.rarity,
                "label": r.label,
                "rate_percent": r.probability_pct,
                "color": color,
            })
        })
        .collect();

    let featured_items: Vec<serde_json::Value> = primary
        .featured_item_ids
        .iter()
        .filter_map(|id| catalog_registry::lookup_item(id))
        .map(|it| {
            json!({
                "id": it.id,
                "name": it.name,
                "rarity": it.rarity,
                "category": it.category,
            })
        })
        .collect();

    let chests: Vec<serde_json::Value> = catalog_v7_data::all_chest_defs()
        .iter()
        .map(|c| {
            let owned_qty = wallet
                .as_ref()
                .and_then(|w| w.inventory.get(c.id))
                .map(|e| e.quantity)
                .unwrap_or(0);
            json!({
                "id": c.id,
                "name": c.name,
                "description": c.description,
                "rarity": c.rarity,
                "price_mlc": c.price_mlc,
                "price_mld": c.price_mld,
                "colors": c.accent_colors,
                "owned_quantity": owned_qty,
                "drop_rates": c.drop_rates,
            })
        })
        .collect();

    Ok(Json(json!({
        "banner_id": primary.id,
        "banner_name": primary.name,
        "subtitle": primary.subtitle,
        "description": primary.description,
        "cost_single_mlc": primary.cost_single_mlc,
        "cost_single_mld": primary.cost_single_mld,
        "cost_ten_mlc": primary.cost_ten_mlc,
        "cost_ten_mld": primary.cost_ten_mld,
        "pity_current": pity_current,
        "pity_epic_threshold": primary.pity_epic_threshold,
        "pity_legendary_threshold": 25,
        "pity_mythic_threshold": primary.pity_mythic_threshold,
        "rates": rates,
        "featured_items": featured_items,
        "banners": banners,
        "chests": chests,
    })))
}

#[derive(Deserialize)]
pub struct GachaRollRequest {
    pub count: u32, // 1 or 10
    #[serde(default)]
    pub currency: Option<String>, // "mlc" | "mld"
    #[serde(default)]
    pub banner_id: Option<String>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/shop/gacha/roll` — Executes 1 or 10 Gacha rolls atomically with Pity & duplicate refund.
pub async fn roll_gacha_v7(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<GachaRollRequest>,
) -> AppResult<Json<serde_json::Value>> {
    if req.count != 1 && req.count != 10 {
        return Err(AppError::validation(
            "INVALID_GACHA_COUNT",
            "Chỉ hỗ trợ quay 1 lượt hoặc 10 lượt mỗi lần.",
        ));
    }

    let banner = req
        .banner_id
        .as_deref()
        .and_then(catalog_v7_data::lookup_gacha_banner)
        .unwrap_or(&catalog_v7_data::all_gacha_banners()[0]);

    let use_mld = req
        .currency
        .as_deref()
        .map(|c| c.trim().eq_ignore_ascii_case("mld"))
        .unwrap_or(false);
    let (cost_mlc, cost_mld) = match (req.count, use_mld) {
        (10, true) => (0, banner.cost_ten_mld),
        (10, false) => (banner.cost_ten_mlc, 0),
        (_, true) => (0, banner.cost_single_mld),
        (_, false) => (banner.cost_single_mlc, 0),
    };

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if wallet.balance < cost_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!("Số dư MLC không đủ để quay (cần {cost_mlc} MLC)."),
        ));
    }
    if wallet.mld_balance < cost_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!("Số dư MLD không đủ để quay (cần {cost_mld} MLD)."),
        ));
    }

    let pool_gacha: Vec<&catalog_v7_data::V7ItemMeta> = catalog_v7_data::all_v7_metas()
        .iter()
        .filter(|m| m.acquisition_source == "gacha" || m.acquisition_source == "shop")
        .collect();
    let mythic_pool: Vec<_> = pool_gacha.iter().copied().filter(|m| m.item.rarity == "mythic").collect();
    let leg_pool: Vec<_> = pool_gacha.iter().copied().filter(|m| m.item.rarity == "legendary").collect();
    let epic_pool: Vec<_> = pool_gacha.iter().copied().filter(|m| m.item.rarity == "epic").collect();
    let rare_pool: Vec<_> = pool_gacha
        .iter()
        .copied()
        .filter(|m| m.item.rarity == "rare" || m.item.rarity == "common")
        .collect();

    let mut pity = wallet.gacha_pity.get(banner.id).copied().unwrap_or(0);
    let mut owned_tracker: HashSet<String> = wallet.inventory.keys().cloned().collect();
    let mut rewards = Vec::with_capacity(req.count as usize);
    let mut grant_keys = Vec::new();
    let mut inv_grants = Vec::new();
    let mut total_dup_refund_mlc = 0_i64;
    let mut got_epic_plus_in_batch = false;

    {
        let mut rng = rand::thread_rng();
        for roll_idx in 0..req.count {
            pity = pity.saturating_add(1);
            let roll: f64 = rng.gen_range(0.0..100.0);
            let mut chosen_rarity = if pity >= banner.pity_mythic_threshold || roll < 2.0 {
                "mythic"
            } else if roll < 10.0 {
                "legendary"
            } else if roll < 32.0 {
                "epic"
            } else {
                "rare"
            };
            // 10-roll guarantee: at least 1 Epic+ on the 10th roll
            if req.count == 10 && roll_idx == 9 && !got_epic_plus_in_batch && chosen_rarity == "rare"
            {
                chosen_rarity = "epic";
            }
            if chosen_rarity == "mythic" {
                pity = 0;
            }
            if matches!(chosen_rarity, "epic" | "legendary" | "mythic") {
                got_epic_plus_in_batch = true;
            }

            let target_pool = match chosen_rarity {
                "mythic" if !mythic_pool.is_empty() => &mythic_pool,
                "legendary" if !leg_pool.is_empty() => &leg_pool,
                "epic" if !epic_pool.is_empty() => &epic_pool,
                _ => &rare_pool,
            };
            let picked = target_pool[rng.gen_range(0..target_pool.len())];
            let cid = canonicalize_inventory_id(picked.item.id);
            let is_dup = !owned_tracker.insert(cid.clone());

            let refund_mlc = if is_dup {
                match picked.item.rarity {
                    "mythic" => 1200,
                    "legendary" => 650,
                    "epic" => 260,
                    _ => 110,
                }
            } else {
                grant_keys.push(picked.item.id.to_string());
                inv_grants.push((picked.item.id.to_string(), 1, "gacha".to_string()));
                0
            };
            total_dup_refund_mlc += refund_mlc;

            rewards.push(json!({
                "item_id": picked.item.id,
                "name": picked.item.name,
                "rarity": picked.item.rarity,
                "category": picked.item.category,
                "quantity": 1,
                "mlc": refund_mlc,
                "mld": 0,
                "is_duplicate": is_dup,
                "duplicate_refund_mlc": refund_mlc,
            }));
        }
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("gacha:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("gacha:{}:{}", auth.user.id, Uuid::new_v4()));

    let net_mlc = total_dup_refund_mlc - cost_mlc;
    let outcome = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "GACHA_ROLL".to_string(),
            delta_mlc: net_mlc,
            delta_mld: -cost_mld,
            grant_items: grant_keys.clone(),
            inventory_grants: inv_grants,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "banner_id": banner.id,
                "count": req.count,
                "pity_after": pity,
                "duplicate_refund_mlc": total_dup_refund_mlc,
                "title_vi": format!("Triệu hồi x{} tại {}", req.count, banner.name),
            }),
            ..Default::default()
        },
    )
    .await?;

    // Persist updated pity counter cleanly
    let mut updated_wallet = outcome.wallet;
    if !outcome.duplicate {
        updated_wallet
            .gacha_pity
            .insert(banner.id.to_string(), pity);
        if let Ok(pity_bson) = mongodb::bson::to_bson(&updated_wallet.gacha_pity) {
            let _ = db
                .col::<UserWalletDoc>("user_wallets")
                .update_one(
                    doc! { "user_id": &auth.user.id },
                    doc! { "$set": { "gacha_pity": pity_bson } },
                )
                .await;
        }
        state.cache.put_wallet_hot(&updated_wallet).await;
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&updated_wallet, "gacha_roll", &grant_keys),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "banner_id": banner.id,
        "count": req.count,
        "rewards": rewards,
        "pity_current": pity,
        "cost_mlc": cost_mlc,
        "cost_mld": cost_mld,
        "duplicate_refund_mlc": total_dup_refund_mlc,
        "balance": updated_wallet.balance,
        "mld_balance": updated_wallet.mld_balance,
        "inventory": updated_wallet.inventory,
        "owned_items": updated_wallet.owned_items,
        "wallet": updated_wallet,
    })))
}

#[derive(Deserialize)]
pub struct BuyChestRequest {
    pub chest_id: String,
    #[serde(default = "default_qty_one")]
    pub quantity: u32,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/shop/chests/buy` — Buys stackable Mystery Chests into `wallet.inventory[chest_id].quantity`.
pub async fn buy_mystery_chest_v7(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BuyChestRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let Some(chest) = catalog_v7_data::lookup_chest_def(&req.chest_id) else {
        return Err(AppError::not_found("Không tìm thấy loại Rương Bí Mật này."));
    };
    if chest.price_mlc <= 0 && chest.price_mld <= 0 {
        return Err(AppError::validation(
            "CHEST_EVENT_ONLY",
            "Rương này chỉ có thể nhận thông qua sự kiện Boss Raid hoặc Nhiệm vụ.",
        ));
    }
    let qty = req.quantity.clamp(1, 20);
    let cost_mlc = chest.price_mlc.saturating_mul(qty as i64);
    let cost_mld = chest.price_mld.saturating_mul(qty as i64);

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if wallet.balance < cost_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!("Số dư MLC không đủ (cần {cost_mlc} MLC, hiện có {} MLC).", wallet.balance),
        ));
    }
    if wallet.mld_balance < cost_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!("Số dư MLD không đủ (cần {cost_mld} MLD, hiện có {} MLD).", wallet.mld_balance),
        ));
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("chest_buy:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("chest_buy:{}:{}:{}", auth.user.id, chest.id, Uuid::new_v4()));

    let outcome = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "CHEST_BUY".to_string(),
            delta_mlc: -cost_mlc,
            delta_mld: -cost_mld,
            inventory_grants: vec![(chest.id.to_string(), qty, "chest".to_string())],
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "chest_id": chest.id,
                "quantity": qty,
                "title_vi": format!("Mua x{qty} {}", chest.name),
            }),
            ..Default::default()
        },
    )
    .await?;

    let new_qty = outcome
        .wallet
        .inventory
        .get(chest.id)
        .map(|e| e.quantity)
        .unwrap_or(qty);

    if !outcome.duplicate {
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&outcome.wallet, "chest_buy", &[chest.id.to_string()]),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "chest_id": chest.id,
        "quantity": new_qty,
        "purchased_quantity": qty,
        "cost_mlc": cost_mlc,
        "cost_mld": cost_mld,
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "inventory": outcome.wallet.inventory,
        "wallet": outcome.wallet,
    })))
}

#[derive(Deserialize)]
pub struct OpenChestRequest {
    pub chest_id: String,
    #[serde(default = "default_qty_one")]
    pub count: u32, // 1..=10
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/shop/chests/open` — Atomically consumes `count` (1..=10) chests from `wallet.inventory`
/// and returns randomized rarity & item/currency rewards.
pub async fn open_mystery_chest_v7(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<OpenChestRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let Some(chest) = catalog_v7_data::lookup_chest_def(&req.chest_id) else {
        return Err(AppError::not_found("Không tìm thấy loại Rương Bí Mật này."));
    };
    let count = req.count.clamp(1, 10);

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    let available = wallet
        .inventory
        .get(chest.id)
        .map(|e| e.quantity)
        .unwrap_or(0);
    if available < count {
        return Err(AppError::validation(
            "INSUFFICIENT_CHESTS",
            format!(
                "Bạn chỉ còn {available} {} trong kho, không đủ để mở {count} rương.",
                chest.name
            ),
        ));
    }

    let chest_pool: Vec<&catalog_v7_data::V7ItemMeta> = catalog_v7_data::all_v7_metas()
        .iter()
        .filter(|m| m.acquisition_source == "chest" || m.acquisition_source == "event")
        .collect();
    let mut owned_tracker: HashSet<String> = wallet.inventory.keys().cloned().collect();
    let mut rewards = Vec::with_capacity(count as usize);
    let mut grant_keys = Vec::new();
    let mut inv_grants = Vec::new();
    let mut bonus_mlc = 0_i64;
    let mut bonus_mld = 0_i64;

    {
        let mut rng = rand::thread_rng();
        for _ in 0..count {
            let roll: f64 = rng.gen_range(0.0..100.0);
            let tier_rarity = match chest.id {
                "chest_boss_raid_vu_tru" => {
                    if roll < 18.0 { "mythic" } else if roll < 60.0 { "legendary" } else { "epic" }
                }
                "chest_huyen_thoai_kim_cuong" => {
                    if roll < 12.0 { "mythic" } else if roll < 50.0 { "legendary" } else { "epic" }
                }
                "chest_tinh_anh_lam" => {
                    if roll < 3.0 { "mythic" } else if roll < 20.0 { "legendary" } else if roll < 65.0 { "epic" } else { "rare" }
                }
                _ => {
                    if roll < 4.0 { "legendary" } else if roll < 25.0 { "epic" } else { "rare" }
                }
            };

            let candidates: Vec<_> = chest_pool
                .iter()
                .copied()
                .filter(|m| m.item.rarity == tier_rarity)
                .collect();
            let picked = if !candidates.is_empty() {
                candidates[rng.gen_range(0..candidates.len())]
            } else {
                chest_pool[rng.gen_range(0..chest_pool.len())]
            };

            let cid = canonicalize_inventory_id(picked.item.id);
            let is_dup = !owned_tracker.insert(cid);
            let (mlc, mld) = match tier_rarity {
                "mythic" => (if is_dup { 1000 } else { 300 }, 8),
                "legendary" => (if is_dup { 600 } else { 180 }, 4),
                "epic" => (if is_dup { 300 } else { 100 }, 2),
                _ => (if is_dup { 160 } else { 80 }, 0),
            };
            bonus_mlc += mlc;
            bonus_mld += mld;
            if !is_dup {
                grant_keys.push(picked.item.id.to_string());
                inv_grants.push((picked.item.id.to_string(), 1, "chest".to_string()));
            }
            rewards.push(json!({
                "item_id": picked.item.id,
                "name": picked.item.name,
                "rarity": tier_rarity,
                "category": picked.item.category,
                "quantity": 1,
                "mlc": mlc,
                "mld": mld,
                "is_duplicate": is_dup,
                "duplicate_refund_mlc": if is_dup { mlc } else { 0 },
            }));
        }
    }

    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("chest_open:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("chest_open:{}:{}:{}", auth.user.id, chest.id, Uuid::new_v4()));

    let outcome = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "CHEST_OPEN".to_string(),
            delta_mlc: bonus_mlc,
            delta_mld: bonus_mld,
            grant_items: grant_keys.clone(),
            inventory_grants: inv_grants,
            inventory_consumes: vec![(chest.id.to_string(), count)],
            flow_type: Some("faucet".to_string()),
            metadata: json!({
                "chest_id": chest.id,
                "count": count,
                "bonus_mlc": bonus_mlc,
                "bonus_mld": bonus_mld,
                "title_vi": format!("Mở x{count} {}", chest.name),
            }),
            ..Default::default()
        },
    )
    .await?;

    let remaining_qty = outcome
        .wallet
        .inventory
        .get(chest.id)
        .map(|e| e.quantity)
        .unwrap_or(0);

    if !outcome.duplicate {
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&outcome.wallet, "chest_open", &grant_keys),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "chest_id": chest.id,
        "chest_name": chest.name,
        "opened_count": count,
        "remaining_quantity": remaining_qty,
        "rewards": rewards,
        "bonus_mlc": bonus_mlc,
        "bonus_mld": bonus_mld,
        "balance": outcome.wallet.balance,
        "mld_balance": outcome.wallet.mld_balance,
        "inventory": outcome.wallet.inventory,
        "owned_items": outcome.wallet.owned_items,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// 5. P2P MARKETPLACE & 1-1 ATOMIC ESCROW TRADE (/api/market/*)
// =========================================================================

/// Computes anti-RMT price floor (40%) & ceiling (350%) bounds for a tradeable item.
pub fn compute_market_price_bounds(item_id: &str, tier: u8, qty: u32) -> (i64, i64) {
    let base = catalog_registry::lookup_item(item_id)
        .map(|it| it.price.max(200))
        .or_else(|| bounty::lookup_exam_shop_item(item_id).map(|e| e.price_mlc.max(200)))
        .unwrap_or(500);
    let tier_mult = match tier.clamp(1, 7) {
        1 => 1,
        2 => 2,
        3 => 4,
        4 => 8,
        5 => 16,
        6 => 30,
        _ => 55,
    };
    let ref_val = base.saturating_mul(tier_mult).saturating_mul(qty.max(1) as i64);
    let floor = ((ref_val * 40) / 100).max(50);
    let ceiling = ((ref_val * 350) / 100).max(floor + 200);
    (floor, ceiling)
}

#[derive(Deserialize, Default)]
pub struct MarketListingsQuery {
    pub q: Option<String>,
    pub rarity: Option<String>,
    pub category: Option<String>,
    pub sort: Option<String>,
}

/// `GET /api/market/listings` — Active P2P Marketplace listings.
pub async fn list_market_listings(
    State(state): State<AppState>,
    Query(q): Query<MarketListingsQuery>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let mut filter = doc! { "status": "active" };
    if let Some(rar) = q.rarity.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        filter.insert("rarity", rar.to_ascii_lowercase());
    }
    if let Some(cat) = q.category.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        filter.insert("category", cat.to_ascii_lowercase());
    }
    let sort_doc = match q.sort.as_deref().map(str::trim).unwrap_or("newest") {
        "price_asc" => doc! { "price_mlc": 1, "created_at_ms": -1 },
        "price_desc" => doc! { "price_mlc": -1, "created_at_ms": -1 },
        _ => doc! { "created_at_ms": -1 },
    };
    let mut rows = db
        .col::<MarketListingDoc>("market_listings")
        .find(filter)
        .sort(sort_doc)
        .limit(120)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    if let Some(search) = q.q.as_deref().map(normalize_vn).filter(|s| !s.is_empty()) {
        rows.retain(|r| {
            normalize_vn(&r.item_name).contains(&search)
                || r.item_id.to_ascii_lowercase().contains(&search)
                || normalize_vn(&r.seller_name).contains(&search)
        });
    }

    let listings: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "id": r.id,
                "seller_id": r.seller_id,
                "seller_name": r.seller_name,
                "item_id": r.item_id,
                "item_name": r.item_name,
                "category": r.category,
                "rarity": r.rarity,
                "tier": r.tier,
                "quantity": r.quantity,
                "price_mlc": r.price_mlc,
                "price_mld": r.price_mld,
                "floor_mlc": r.floor_mlc,
                "ceiling_mlc": r.ceiling_mlc,
                "fee_percent": MARKET_FEE_PERCENT,
                "status": r.status,
                "created_at": r.created_at,
            })
        })
        .collect();

    Ok(Json(json!({
        "listings": listings,
        "fee_percent": MARKET_FEE_PERCENT,
        "total": listings.len(),
    })))
}

#[derive(Deserialize)]
pub struct CreateMarketListingRequest {
    pub item_id: String,
    #[serde(default = "default_qty_one")]
    pub quantity: u32,
    pub price_mlc: i64,
    #[serde(default)]
    pub price_mld: i64,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/market/listings` — Escrows seller's item out of `inventory` and publishes a bounded-price listing.
pub async fn create_market_listing(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateMarketListingRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let cid = canonicalize_inventory_id(&req.item_id);
    if cid.is_empty() {
        return Err(AppError::validation("INVALID_ITEM_ID", "Mã vật phẩm không hợp lệ."));
    }
    let qty = req.quantity.clamp(1, 20);
    if req.price_mlc < 0 || req.price_mld < 0 || (req.price_mlc == 0 && req.price_mld == 0) {
        return Err(AppError::validation(
            "INVALID_PRICE",
            "Giá niêm yết phải lớn hơn 0 MLC hoặc 0 MLD.",
        ));
    }

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    let Some(inv_entry) = wallet.inventory.get(&cid) else {
        return Err(AppError::item_not_owned(
            cid,
            "Bạn không sở hữu vật phẩm này trong kho để đăng bán.",
        ));
    };
    if inv_entry.quantity < qty {
        return Err(AppError::validation(
            "INSUFFICIENT_ITEM_QUANTITY",
            format!("Kho của bạn chỉ còn {} món, không đủ để đăng bán {qty} món.", inv_entry.quantity),
        ));
    }
    if catalog_registry::is_free_item(&cid) {
        return Err(AppError::validation(
            "NON_TRADEABLE_ITEM",
            "Vật phẩm miễn phí khởi đầu không thể giao dịch trên Chợ P2P.",
        ));
    }

    let (floor_mlc, ceiling_mlc) = compute_market_price_bounds(&cid, inv_entry.tier, qty);
    if req.price_mlc > 0 && (req.price_mlc < floor_mlc || req.price_mlc > ceiling_mlc) {
        return Err(AppError::validation(
            "PRICE_OUT_OF_BOUNDS",
            format!(
                "Giá niêm yết phải nằm trong khung giá an toàn từ {floor_mlc} đến {ceiling_mlc} MLC (chống bơm tiền)."
            ),
        ));
    }

    let (item_name, category, rarity) = if let Some(cat) = catalog_registry::lookup_item(&cid) {
        (cat.name.to_string(), cat.category.to_string(), cat.rarity.to_string())
    } else if let Some(ex) = bounty::lookup_exam_shop_item(&cid) {
        (ex.name.clone(), ex.category.clone(), ex.rarity.clone())
    } else {
        (cid.clone(), "cosmetic".to_string(), "rare".to_string())
    };

    let listing_id = Uuid::new_v4().to_string();
    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("mkt_list:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("mkt_list:{}:{listing_id}", auth.user.id));

    // Atomically lock/consume item into escrow first!
    let escrow_out = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "MARKET_LISTING_ESCROW".to_string(),
            inventory_consumes: vec![(cid.clone(), qty)],
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "listing_id": &listing_id,
                "item_id": &cid,
                "quantity": qty,
                "title_vi": format!("Ký gửi bán x{qty} \"{item_name}\" lên Chợ P2P"),
            }),
            ..Default::default()
        },
    )
    .await?;

    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let listing = MarketListingDoc {
        id: listing_id,
        seller_id: auth.user.id.clone(),
        seller_name: auth.user.full_name.clone(),
        item_id: cid,
        item_name,
        category,
        rarity,
        quantity: qty,
        tier: inv_entry.tier,
        price_mlc: req.price_mlc,
        price_mld: req.price_mld,
        floor_mlc,
        ceiling_mlc,
        status: "active".to_string(),
        buyer_id: None,
        buyer_name: None,
        fee_mlc: 0,
        fee_mld: 0,
        created_at: now,
        created_at_ms: now_ms,
        closed_at: None,
    };

    if !escrow_out.duplicate {
        db.col::<MarketListingDoc>("market_listings")
            .insert_one(&listing)
            .await?;
    }

    Ok(Json(json!({
        "ok": true,
        "listing": listing,
        "wallet": escrow_out.wallet,
    })))
}

/// `POST /api/market/listings/{id}/buy` — Dual-user lexicographic lock + atomic listing claim + 5% fee sink!
pub async fn buy_market_listing(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(listing_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let col = db.col::<MarketListingDoc>("market_listings");
    let preview = col
        .find_one(doc! { "id": listing_id.trim(), "status": "active" })
        .await?
        .ok_or_else(|| AppError::not_found("Tin rao này không tồn tại hoặc đã được mua."))?;

    if preview.seller_id == auth.user.id {
        return Err(AppError::validation(
            "SELF_TRADE_FORBIDDEN",
            "Bạn không thể tự mua vật phẩm do chính mình đăng bán.",
        ));
    }

    // Dual-user lexicographic mutex prevents deadlock & concurrent double-buy races!
    let (_g1, _g2) = state.lock_two_users(&auth.user.id, &preview.seller_id).await;

    let buyer_wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if buyer_wallet.balance < preview.price_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!("Số dư MLC không đủ để mua (cần {} MLC).", preview.price_mlc),
        ));
    }
    if buyer_wallet.mld_balance < preview.price_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!("Số dư MLD không đủ để mua (cần {} MLD).", preview.price_mld),
        ));
    }

    let fee_mlc = (preview.price_mlc * MARKET_FEE_PERCENT) / 100;
    let fee_mld = (preview.price_mld * MARKET_FEE_PERCENT) / 100;
    let seller_net_mlc = (preview.price_mlc - fee_mlc).max(0);
    let seller_net_mld = (preview.price_mld - fee_mld).max(0);
    let now = now_iso();

    // Atomically transition listing active -> sold so only ONE buyer can ever win!
    let claimed = col
        .find_one_and_update(
            doc! { "id": &preview.id, "status": "active" },
            doc! {
                "$set": {
                    "status": "sold",
                    "buyer_id": &auth.user.id,
                    "buyer_name": &auth.user.full_name,
                    "fee_mlc": fee_mlc,
                    "fee_mld": fee_mld,
                    "closed_at": &now,
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await?;

    let Some(sold_doc) = claimed else {
        return Err(AppError::conflict("Vật phẩm này vừa được người khác mua mất rồi."));
    };

    // 1. Debit buyer & grant escrowed item (preserving tier!)
    let mut tier_upgrades = Vec::new();
    if sold_doc.tier > 1 {
        tier_upgrades.push((sold_doc.item_id.clone(), sold_doc.tier));
    }
    let buyer_tx = match run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("mkt_buy:{}:{}", sold_doc.id, auth.user.id),
            kind: "MARKET_BUY".to_string(),
            delta_mlc: -sold_doc.price_mlc,
            delta_mld: -sold_doc.price_mld,
            inventory_grants: vec![(sold_doc.item_id.clone(), sold_doc.quantity, "trade".to_string())],
            cosmetic_tier_upgrades: tier_upgrades,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "listing_id": &sold_doc.id,
                "seller_id": &sold_doc.seller_id,
                "item_id": &sold_doc.item_id,
                "fee_mlc": fee_mlc,
                "fee_mld": fee_mld,
                "title_vi": format!("Mua x{} \"{}\" từ Chợ P2P", sold_doc.quantity, sold_doc.item_name),
            }),
            ..Default::default()
        },
    )
    .await
    {
        Ok(o) => o,
        Err(err) => {
            // Roll back listing back to active if buyer debit failed!
            let _ = col
                .update_one(
                    doc! { "id": &sold_doc.id },
                    doc! { "$set": { "status": "active", "buyer_id": null, "buyer_name": null, "closed_at": null } },
                )
                .await;
            return Err(err);
        }
    };

    // 2. Credit seller net proceeds (after 5% anti-inflation fee sink)
    let seller_tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: sold_doc.seller_id.clone(),
            idempotency_key: format!("mkt_sell_payout:{}", sold_doc.id),
            kind: "MARKET_SELL_PAYOUT".to_string(),
            delta_mlc: seller_net_mlc,
            delta_mld: seller_net_mld,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "listing_id": &sold_doc.id,
                "buyer_id": &auth.user.id,
                "fee_mlc": fee_mlc,
                "fee_mld": fee_mld,
                "title_vi": format!("Bán thành công \"{}\" trên Chợ P2P (phí sàn 5%)", sold_doc.item_name),
            }),
            ..Default::default()
        },
    )
    .await?;

    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&buyer_tx.wallet, "market_buy", &[sold_doc.item_id.clone()]),
        ),
    );
    state.realtime.push_user(
        &sold_doc.seller_id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&seller_tx.wallet, "market_sell_payout", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "listing_id": sold_doc.id,
        "fee_mlc": fee_mlc,
        "fee_mld": fee_mld,
        "balance": buyer_tx.wallet.balance,
        "mld_balance": buyer_tx.wallet.mld_balance,
        "inventory": buyer_tx.wallet.inventory,
        "wallet": buyer_tx.wallet,
    })))
}

/// `DELETE /api/market/listings/{id}` — Cancels active listing and atomically returns escrowed item to seller.
pub async fn cancel_market_listing(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(listing_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let col = db.col::<MarketListingDoc>("market_listings");
    let existing = col
        .find_one(doc! { "id": listing_id.trim(), "status": "active" })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy tin rao đang hoạt động."))?;

    if existing.seller_id != auth.user.id && !auth.user.role.is_admin() {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Bạn không có quyền hủy tin rao của người khác.",
        ));
    }

    let _guard = state.lock_user(&existing.seller_id).await;
    let cancelled = col
        .find_one_and_update(
            doc! { "id": &existing.id, "status": "active" },
            doc! { "$set": { "status": "cancelled", "closed_at": now_iso() } },
        )
        .return_document(ReturnDocument::After)
        .await?;
    let Some(doc_c) = cancelled else {
        return Err(AppError::conflict("Tin rao này đã đóng trước đó."));
    };

    let mut tier_upgrades = Vec::new();
    if doc_c.tier > 1 {
        tier_upgrades.push((doc_c.item_id.clone(), doc_c.tier));
    }
    let refund = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: doc_c.seller_id.clone(),
            idempotency_key: format!("mkt_cancel:{}", doc_c.id),
            kind: "MARKET_LISTING_CANCEL".to_string(),
            inventory_grants: vec![(doc_c.item_id.clone(), doc_c.quantity, "trade_refund".to_string())],
            cosmetic_tier_upgrades: tier_upgrades,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "listing_id": &doc_c.id,
                "title_vi": format!("Hoàn kho vật phẩm \"{}\" do hủy tin rao Chợ P2P", doc_c.item_name),
            }),
            ..Default::default()
        },
    )
    .await?;

    Ok(Json(json!({
        "ok": true,
        "listing_id": doc_c.id,
        "wallet": refund.wallet,
    })))
}

fn format_trade_offer_json(t: &P2PTradeOfferDoc) -> serde_json::Value {
    let map_items = |items: &[TradeItemSpec]| -> Vec<serde_json::Value> {
        items
            .iter()
            .map(|it| {
                let name = catalog_registry::lookup_item(&it.item_id)
                    .map(|c| c.name.to_string())
                    .or_else(|| bounty::lookup_exam_shop_item(&it.item_id).map(|e| e.name.clone()))
                    .unwrap_or_else(|| it.item_id.clone());
                json!({
                    "item_id": it.item_id,
                    "item_name": name,
                    "quantity": it.quantity,
                    "tier": it.tier,
                })
            })
            .collect()
    };
    json!({
        "id": t.id,
        "from_user_id": t.sender_id,
        "from_user_name": t.sender_name,
        "to_user_id": t.receiver_id,
        "to_user_name": t.receiver_name,
        "offer_items": map_items(&t.offer.items),
        "offer_mlc": t.offer.mlc,
        "offer_mld": t.offer.mld,
        "request_items": map_items(&t.request.items),
        "request_mlc": t.request.mlc,
        "request_mld": t.request.mld,
        "note": t.note,
        "status": t.status,
        "created_at": t.created_at,
    })
}

/// `GET /api/market/trades` — Lists user's incoming & outgoing 1-1 P2P Trade offers.
pub async fn list_p2p_trades(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let docs = db
        .col::<P2PTradeOfferDoc>("p2p_trades")
        .find(doc! {
            "$or": [
                { "sender_id": &auth.user.id },
                { "receiver_id": &auth.user.id }
            ]
        })
        .sort(doc! { "created_at_ms": -1 })
        .limit(80)
        .await?
        .try_collect::<Vec<_>>()
        .await?;

    let mut incoming = Vec::new();
    let mut outgoing = Vec::new();
    for d in &docs {
        let j = format_trade_offer_json(d);
        if d.receiver_id == auth.user.id {
            incoming.push(j);
        } else {
            outgoing.push(j);
        }
    }

    Ok(Json(json!({
        "incoming": incoming,
        "outgoing": outgoing,
    })))
}

#[derive(Deserialize)]
pub struct CreateP2PTradeRequest {
    pub to_user_id: String,
    #[serde(default)]
    pub offer_items: Vec<TradeItemSpec>,
    #[serde(default)]
    pub offer_mlc: i64,
    #[serde(default)]
    pub offer_mld: i64,
    #[serde(default)]
    pub request_items: Vec<TradeItemSpec>,
    #[serde(default)]
    pub request_mlc: i64,
    #[serde(default)]
    pub request_mld: i64,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/market/trades/offer` — Creates a 1-1 P2P trade offer and atomically escrows sender's offered assets!
pub async fn create_p2p_trade_offer(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateP2PTradeRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let target_id = req.to_user_id.trim();
    if target_id.is_empty() || target_id == auth.user.id {
        return Err(AppError::validation(
            "INVALID_TARGET_USER",
            "Không thể gửi đề nghị trao đổi cho chính mình.",
        ));
    }
    if req.offer_mlc < 0 || req.offer_mld < 0 || req.request_mlc < 0 || req.request_mld < 0 {
        return Err(AppError::validation("INVALID_AMOUNT", "Số tiền giao dịch không được âm."));
    }
    if req.offer_mlc == 0 && req.offer_mld == 0 && req.offer_items.is_empty() {
        return Err(AppError::validation(
            "EMPTY_OFFER",
            "Vui lòng chọn ít nhất 1 vật phẩm hoặc số Xu/Kim Cương để trao đổi.",
        ));
    }

    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let target_user = db
        .col::<User>("users")
        .find_one(doc! { "$or": [{ "id": target_id }, { "username": target_id }] })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy người nhận trao đổi."))?;
    if target_user.id == auth.user.id {
        return Err(AppError::validation("SELF_TRADE_FORBIDDEN", "Không thể tự trao đổi với chính mình."));
    }

    let sender_wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if sender_wallet.balance < req.offer_mlc {
        return Err(AppError::payment_required("INSUFFICIENT_COINS", "Số dư MLC không đủ để ký gửi trao đổi."));
    }
    if sender_wallet.mld_balance < req.offer_mld {
        return Err(AppError::payment_required("INSUFFICIENT_MLD", "Số dư MLD không đủ để ký gửi trao đổi."));
    }

    let mut clean_offer_items = Vec::new();
    let mut consumes = Vec::new();
    for it in req.offer_items.into_iter().take(10) {
        let cid = canonicalize_inventory_id(&it.item_id);
        let qty = it.quantity.clamp(1, 20);
        let Some(inv) = sender_wallet.inventory.get(&cid) else {
            return Err(AppError::item_not_owned(cid, "Bạn không sở hữu vật phẩm này trong kho."));
        };
        if inv.quantity < qty {
            return Err(AppError::validation("INSUFFICIENT_ITEM_QUANTITY", "Số lượng vật phẩm trong kho không đủ."));
        }
        consumes.push((cid.clone(), qty));
        clean_offer_items.push(TradeItemSpec {
            item_id: cid,
            quantity: qty,
            tier: inv.tier,
        });
    }

    let clean_request_items: Vec<TradeItemSpec> = req
        .request_items
        .into_iter()
        .take(10)
        .filter_map(|it| {
            let cid = canonicalize_inventory_id(&it.item_id);
            if cid.is_empty() {
                None
            } else {
                Some(TradeItemSpec {
                    item_id: cid,
                    quantity: it.quantity.clamp(1, 20),
                    tier: it.tier.clamp(1, 7),
                })
            }
        })
        .collect();

    let trade_id = Uuid::new_v4().to_string();
    let idemp = req
        .idempotency_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 128)
        .map(|s| format!("p2p_offer:{}:{s}", auth.user.id))
        .unwrap_or_else(|| format!("p2p_offer:{}:{trade_id}", auth.user.id));

    // Atomically lock sender's offered currency & items into Escrow!
    let escrow_out = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "P2P_TRADE_ESCROW".to_string(),
            delta_mlc: -req.offer_mlc,
            delta_mld: -req.offer_mld,
            inventory_consumes: consumes,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "trade_id": &trade_id,
                "receiver_id": &target_user.id,
                "title_vi": format!("Ký gửi trao đổi 1-1 tới {}", target_user.full_name),
            }),
            ..Default::default()
        },
    )
    .await?;

    let safe_note = sanitize_chat_xss(req.note.as_deref().unwrap_or(""))
        .trim()
        .chars()
        .take(200)
        .collect();
    let trade_doc = P2PTradeOfferDoc {
        id: trade_id,
        sender_id: auth.user.id.clone(),
        sender_name: auth.user.full_name.clone(),
        receiver_id: target_user.id.clone(),
        receiver_name: target_user.full_name.clone(),
        offer: TradeAssetBundle {
            mlc: req.offer_mlc,
            mld: req.offer_mld,
            items: clean_offer_items,
        },
        request: TradeAssetBundle {
            mlc: req.request_mlc,
            mld: req.request_mld,
            items: clean_request_items,
        },
        note: safe_note,
        status: "pending".to_string(),
        created_at: now_iso(),
        created_at_ms: chrono::Utc::now().timestamp_millis(),
        resolved_at: None,
    };

    if !escrow_out.duplicate {
        db.col::<P2PTradeOfferDoc>("p2p_trades")
            .insert_one(&trade_doc)
            .await?;
    }

    Ok(Json(json!({
        "ok": true,
        "trade": format_trade_offer_json(&trade_doc),
        "wallet": escrow_out.wallet,
    })))
}

/// `POST /api/market/trades/{id}/accept` — Dual-user lexicographic lock + atomic 2-step escrow settlement!
pub async fn accept_p2p_trade_offer(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(trade_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let col = db.col::<P2PTradeOfferDoc>("p2p_trades");
    let preview = col
        .find_one(doc! { "id": trade_id.trim(), "status": "pending" })
        .await?
        .ok_or_else(|| AppError::not_found("Đề nghị trao đổi này không tồn tại hoặc đã kết thúc."))?;

    if preview.receiver_id != auth.user.id {
        return Err(AppError::forbidden(
            "FORBIDDEN",
            "Chỉ người nhận mới có quyền xác nhận đề nghị trao đổi này.",
        ));
    }

    // Strict lexicographic dual-user lock prevents deadlocks & concurrent double-accept!
    let (_g1, _g2) = state.lock_two_users(&preview.sender_id, &preview.receiver_id).await;

    let receiver_wallet = get_wallet_hot(&state, &db, &auth.user.id).await?;
    if receiver_wallet.balance < preview.request.mlc {
        return Err(AppError::payment_required("INSUFFICIENT_COINS", "Số dư MLC của bạn không đủ để hoàn tất trao đổi."));
    }
    if receiver_wallet.mld_balance < preview.request.mld {
        return Err(AppError::payment_required("INSUFFICIENT_MLD", "Số dư MLD của bạn không đủ để hoàn tất trao đổi."));
    }
    let mut receiver_consumes = Vec::new();
    let mut sender_tier_grants = Vec::new();
    for it in &preview.request.items {
        let cid = canonicalize_inventory_id(&it.item_id);
        let Some(inv) = receiver_wallet.inventory.get(&cid) else {
            return Err(AppError::item_not_owned(cid, "Bạn không sở hữu vật phẩm đối phương yêu cầu."));
        };
        if inv.quantity < it.quantity {
            return Err(AppError::validation("INSUFFICIENT_ITEM_QUANTITY", "Số lượng vật phẩm trong kho không đủ."));
        }
        receiver_consumes.push((cid.clone(), it.quantity));
        if inv.tier > 1 {
            sender_tier_grants.push((cid, inv.tier));
        }
    }

    // Atomically mark pending -> accepted so no duplicate acceptance can ever run
    let accepted = col
        .find_one_and_update(
            doc! { "id": &preview.id, "status": "pending" },
            doc! { "$set": { "status": "accepted", "resolved_at": now_iso() } },
        )
        .return_document(ReturnDocument::After)
        .await?;
    let Some(trade) = accepted else {
        return Err(AppError::conflict("Đề nghị trao đổi này đã được xử lý trước đó."));
    };

    // 1. Settle receiver side: debit request + credit escrowed offer
    let receiver_grants: Vec<(String, u32, String)> = trade
        .offer
        .items
        .iter()
        .map(|it| (it.item_id.clone(), it.quantity, "trade".to_string()))
        .collect();
    let receiver_tiers: Vec<(String, u8)> = trade
        .offer
        .items
        .iter()
        .filter(|it| it.tier > 1)
        .map(|it| (it.item_id.clone(), it.tier))
        .collect();

    let receiver_tx = match run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: trade.receiver_id.clone(),
            idempotency_key: format!("p2p_acc_recv:{}", trade.id),
            kind: "P2P_TRADE_SETTLE".to_string(),
            delta_mlc: trade.offer.mlc - trade.request.mlc,
            delta_mld: trade.offer.mld - trade.request.mld,
            inventory_grants: receiver_grants,
            inventory_consumes: receiver_consumes,
            cosmetic_tier_upgrades: receiver_tiers,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "trade_id": &trade.id,
                "partner_id": &trade.sender_id,
                "title_vi": format!("Hoàn tất trao đổi 1-1 với {}", trade.sender_name),
            }),
            ..Default::default()
        },
    )
    .await
    {
        Ok(o) => o,
        Err(err) => {
            // Roll back status to pending on failure
            let _ = col
                .update_one(
                    doc! { "id": &trade.id },
                    doc! { "$set": { "status": "pending", "resolved_at": null } },
                )
                .await;
            return Err(err);
        }
    };

    // 2. Credit sender with receiver's requested assets
    let sender_grants: Vec<(String, u32, String)> = trade
        .request
        .items
        .iter()
        .map(|it| (it.item_id.clone(), it.quantity, "trade".to_string()))
        .collect();
    let sender_tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: trade.sender_id.clone(),
            idempotency_key: format!("p2p_acc_send:{}", trade.id),
            kind: "P2P_TRADE_SETTLE".to_string(),
            delta_mlc: trade.request.mlc,
            delta_mld: trade.request.mld,
            inventory_grants: sender_grants,
            cosmetic_tier_upgrades: sender_tier_grants,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "trade_id": &trade.id,
                "partner_id": &trade.receiver_id,
                "title_vi": format!("Nhận vật phẩm trao đổi 1-1 từ {}", trade.receiver_name),
            }),
            ..Default::default()
        },
    )
    .await?;

    // Auto-increment social affinity between trading partners!
    let _ = crate::routes::v7_social_events::increment_friend_affinity(
        &db,
        &trade.sender_id,
        &trade.receiver_id,
        15,
    )
    .await;

    state.realtime.push_user(
        &trade.receiver_id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&receiver_tx.wallet, "p2p_trade_settle", &[]),
        ),
    );
    state.realtime.push_user(
        &trade.sender_id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&sender_tx.wallet, "p2p_trade_settle", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "trade": format_trade_offer_json(&trade),
        "balance": receiver_tx.wallet.balance,
        "mld_balance": receiver_tx.wallet.mld_balance,
        "inventory": receiver_tx.wallet.inventory,
        "wallet": receiver_tx.wallet,
    })))
}

/// `POST /api/market/trades/{id}/cancel` — Cancels pending 1-1 trade and atomically refunds sender's escrowed assets.
pub async fn cancel_p2p_trade_offer(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(trade_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let col = db.col::<P2PTradeOfferDoc>("p2p_trades");
    let preview = col
        .find_one(doc! { "id": trade_id.trim(), "status": "pending" })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy đề nghị trao đổi đang chờ."))?;

    if preview.sender_id != auth.user.id
        && preview.receiver_id != auth.user.id
        && !auth.user.role.is_admin()
    {
        return Err(AppError::forbidden("FORBIDDEN", "Bạn không có quyền hủy đề nghị này."));
    }

    let _guard = state.lock_user(&preview.sender_id).await;
    let cancelled = col
        .find_one_and_update(
            doc! { "id": &preview.id, "status": "pending" },
            doc! { "$set": { "status": "cancelled", "resolved_at": now_iso() } },
        )
        .return_document(ReturnDocument::After)
        .await?;
    let Some(trade) = cancelled else {
        return Err(AppError::conflict("Đề nghị trao đổi này đã được xử lý trước đó."));
    };

    let refund_grants: Vec<(String, u32, String)> = trade
        .offer
        .items
        .iter()
        .map(|it| (it.item_id.clone(), it.quantity, "trade_refund".to_string()))
        .collect();
    let refund_tiers: Vec<(String, u8)> = trade
        .offer
        .items
        .iter()
        .filter(|it| it.tier > 1)
        .map(|it| (it.item_id.clone(), it.tier))
        .collect();

    let refund_tx = run_mlc_transaction_cached(
        &state,
        &db,
        MlcTxSpec {
            user_id: trade.sender_id.clone(),
            idempotency_key: format!("p2p_cancel_refund:{}", trade.id),
            kind: "P2P_TRADE_REFUND".to_string(),
            delta_mlc: trade.offer.mlc,
            delta_mld: trade.offer.mld,
            inventory_grants: refund_grants,
            cosmetic_tier_upgrades: refund_tiers,
            flow_type: Some("transfer".to_string()),
            metadata: json!({
                "trade_id": &trade.id,
                "title_vi": "Hoàn trả ký gửi trao đổi 1-1 đã hủy",
            }),
            ..Default::default()
        },
    )
    .await?;

    state.realtime.push_user(
        &trade.sender_id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&refund_tx.wallet, "p2p_trade_refund", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "trade_id": trade.id,
        "status": "cancelled",
    })))
}
