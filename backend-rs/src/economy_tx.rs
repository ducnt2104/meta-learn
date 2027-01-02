//! Atomic Single-Document MongoDB wallet & idempotent journal helper.
//! Uses atomic conditional single-document updates (`$inc`, `$addToSet`, `$set` with `$gte` balance
//! and `$nin` ownership guards) plus independent idempotent ledger writes — eliminating all fragile
//! multi-document `start_transaction()` abort/WriteConflict errors on MongoDB Atlas M0 & standalone.

use crate::cpu_guard::measure_db;
use crate::db_collections::ConsolidatedDbExt;
use crate::catalog_registry;
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, User};
use crate::models_v3::{
    canonicalize_inventory_id, normalize_v7_wallet_inventory, CoinLedgerEntry, InventoryItemEntry,
    MlcLedgerDoc, MlcTransactionDoc, ProfileSnapshotDoc, RewardLedgerDoc, UserWalletDoc,
};
use crate::routes::economy::get_or_init_wallet;
use crate::state::AppState;
use mongodb::bson::{doc, to_bson};
use mongodb::options::ReturnDocument;
use mongodb::Database;
use serde_json::{json, Value};
use std::sync::Arc;
use uuid::Uuid;

#[derive(Debug, Clone)]
pub struct MlcTxSpec {
    pub user_id: String,
    pub idempotency_key: String,
    pub kind: String,
    /// Delta MLC (`> 0` credit, `< 0` debit). Ignored when `set_exact_balance` is `Some(_)`.
    pub delta_mlc: i64,
    /// Optional absolute MLC balance override (Admin `set` / Rebase mode).
    pub set_exact_balance: Option<i64>,
    /// Delta MLD — Kim Cương Tri Thức (`> 0` credit, `< 0` debit). Ignored when `set_exact_mld_balance` is `Some(_)`.
    pub delta_mld: i64,
    /// Optional absolute MLD balance override (Admin `set` mode).
    pub set_exact_mld_balance: Option<i64>,
    pub delta_exp: u64,
    pub delta_ai_credits: u32,
    pub delta_streak_freezes: u32,
    pub delta_extra_playlist_slots: u32,
    pub delta_arena_tickets: u32,
    pub set_double_mlc_until_ms: Option<i64>,
    /// Optional atomic cosmetic tier update `(item_id, next_tier)` applied in the SAME wallet write,
    /// replacing the entire `cosmetic_tiers` map cleanly (immune to MongoDB Error 28 on legacy null fields).
    pub cosmetic_tier_upgrade: Option<(String, u8)>,
    /// v7.0 Batch / multi-item cosmetic tier upgrades `(item_id, next_tier 2..=7)` applied atomically.
    pub cosmetic_tier_upgrades: Vec<(String, u8)>,
    /// v7.0 Stackable / canonical inventory grants `(item_id, quantity, source)` synced with `owned_items`.
    pub inventory_grants: Vec<(String, u32, String)>,
    /// v7.0 Stackable / trade inventory deductions `(item_id, quantity)` enforced atomically against `inventory`.
    pub inventory_consumes: Vec<(String, u32)>,
    pub grant_items: Vec<String>,
    pub revoke_items: Vec<String>,
    /// When `true`, atomically enforces `owned_items: { $nin: grant_keys }` in MongoDB
    /// so concurrent purchases with distinct idempotency keys can NEVER double-charge.
    pub require_unowned_grant_items: bool,
    /// Optional flow classification: `"faucet" | "sink" | "transfer" | "admin" | "rebase"`.
    pub flow_type: Option<String>,
    pub diminishing_factor: Option<f64>,
    pub metadata: Value,
}

impl Default for MlcTxSpec {
    fn default() -> Self {
        Self {
            user_id: String::new(),
            idempotency_key: String::new(),
            kind: "tx".to_string(),
            delta_mlc: 0,
            set_exact_balance: None,
            delta_mld: 0,
            set_exact_mld_balance: None,
            delta_exp: 0,
            delta_ai_credits: 0,
            delta_streak_freezes: 0,
            delta_extra_playlist_slots: 0,
            delta_arena_tickets: 0,
            set_double_mlc_until_ms: None,
            cosmetic_tier_upgrade: None,
            cosmetic_tier_upgrades: Vec::new(),
            inventory_grants: Vec::new(),
            inventory_consumes: Vec::new(),
            grant_items: Vec::new(),
            revoke_items: Vec::new(),
            require_unowned_grant_items: false,
            flow_type: None,
            diminishing_factor: None,
            metadata: serde_json::json!({}),
        }
    }
}

/// Builds a strict partial-patch WebSocket payload for `wallet:updated`.
/// NEVER sends partial wallet fields without `patch_only: true`, preventing frontend profile/loadout resets.
pub fn build_wallet_ws_patch(
    wallet: &UserWalletDoc,
    reason: &str,
    items_granted: &[String],
) -> Value {
    json!({
        "patch_only": true,
        "balance": wallet.balance,
        "mld_balance": wallet.mld_balance,
        "total_earned": wallet.total_earned,
        "mld_total_earned": wallet.mld_total_earned,
        "exp": wallet.exp,
        "daily_streak": wallet.daily_streak,
        "streak_freezes": wallet.streak_freezes,
        "ai_pro_credits": wallet.ai_pro_credits,
        "arena_tickets": wallet.arena_tickets,
        "daily_mlc_earned": wallet.daily_mlc_earned,
        "cosmetic_tiers": wallet.cosmetic_tiers,
        "max_preset_slots": wallet.max_preset_slots,
        "pet_breakthrough_ranks": wallet.pet_breakthrough_ranks,
        "inventory": wallet.inventory,
        "owned_items": wallet.owned_items,
        "gacha_pity": wallet.gacha_pity,
        "study_pass_premium_months": wallet.study_pass_premium_months,
        "streak_shields_month_key": wallet.streak_shields_month_key,
        "streak_shields_bought_this_month": wallet.streak_shields_bought_this_month,
        "version": wallet.version,
        "reason": reason,
        "items_granted": items_granted,
    })
}

/// Captures an immutable backup snapshot of a user's profile + wallet before major mutations
/// so Admins can restore profiles 1-click if anything unexpected ever occurs.
pub async fn capture_profile_snapshot(
    db: &Database,
    user_id: &str,
    trigger: &str,
    actor_id: Option<String>,
) -> AppResult<ProfileSnapshotDoc> {
    let user = db
        .col::<User>("users")
        .find_one(doc! { "id": user_id })
        .await?;
    let wallet = get_or_init_wallet(db, user_id).await?;
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();
    let snap = ProfileSnapshotDoc {
        id: Uuid::new_v4().to_string(),
        user_id: user_id.to_string(),
        trigger: trigger.to_string(),
        actor_id,
        full_name: user
            .as_ref()
            .map(|u| u.full_name.clone())
            .unwrap_or_default(),
        role: user
            .as_ref()
            .map(|u| u.role.as_str().to_string())
            .unwrap_or_else(|| "STUDENT".to_string()),
        education_level: user
            .as_ref()
            .map(|u| u.education_level.clone())
            .unwrap_or_default(),
        grade_level: user
            .as_ref()
            .map(|u| u.grade_level.clone())
            .unwrap_or_default(),
        school_name: user.and_then(|u| u.school_name),
        wallet_balance_mlc: wallet.balance,
        wallet_balance_mld: wallet.mld_balance,
        wallet_exp: wallet.exp,
        daily_streak: wallet.daily_streak,
        owned_items: wallet.owned_items,
        equipped: wallet.equipped,
        exam_equipped: wallet.exam_equipped,
        presets: wallet.presets,
        max_preset_slots: wallet.max_preset_slots,
        pet_breakthrough_ranks: wallet.pet_breakthrough_ranks,
        wallet_version: wallet.version,
        created_at: now,
        created_at_ms: now_ms,
    };
    let _ = db
        .col::<ProfileSnapshotDoc>("profile_snapshots")
        .insert_one(&snap)
        .await;
    Ok(snap)
}

fn resolve_flow_type(spec: &MlcTxSpec, delta_mlc: i64, delta_mld: i64) -> String {
    if let Some(ref f) = spec.flow_type {
        if !f.trim().is_empty() {
            return f.trim().to_string();
        }
    }
    let k = spec.kind.to_ascii_lowercase();
    if k.contains("rebase") {
        "rebase".to_string()
    } else if k.contains("admin") {
        "admin".to_string()
    } else if k.contains("gift_mlc") {
        "transfer".to_string()
    } else if delta_mlc < 0 || delta_mld < 0 {
        "sink".to_string()
    } else {
        "faucet".to_string()
    }
}

fn resolve_currency_label(delta_mlc: i64, delta_mld: i64) -> String {
    match (delta_mlc != 0, delta_mld != 0) {
        (true, true) => "DUAL".to_string(),
        (false, true) => "MLD".to_string(),
        _ => "MLC".to_string(),
    }
}

#[derive(Debug, Clone)]
pub struct MlcTxOutcome {
    pub wallet: UserWalletDoc,
    #[allow(dead_code)]
    pub tx_doc: MlcTransactionDoc,
    pub duplicate: bool,
}

fn is_duplicate_key_error(err: &mongodb::error::Error) -> bool {
    let s = err.to_string();
    s.contains("E11000") || s.contains("duplicate key")
}

/// Expands theme keys (`cyberpunk` <-> `theme:cyberpunk`) cleanly so ownership checks always match.
pub fn expand_item_keys(raw_items: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    for raw in raw_items {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(cat_item) = catalog_registry::lookup_item(trimmed) {
            for k in catalog_registry::canonical_ownership_keys(cat_item) {
                if !out.contains(&k) {
                    out.push(k);
                }
            }
        } else if !out.iter().any(|x| x == trimmed) {
            out.push(trimmed.to_string());
            if let Some(bare) = trimmed.strip_prefix("theme:") {
                if !bare.is_empty() && !out.iter().any(|x| x == bare) {
                    out.push(bare.to_string());
                }
            }
        }
    }
    out
}

/// L1 Moka Hot Wallet Read (`wallet_hot_cache`, TTL 120s) with Singleflight coalescing —
/// serves hot wallet reads in `< 0.5 ms` with automatic write-through on miss,
/// slashing MongoDB Atlas round-trips under 50–100+ CCU.
pub async fn get_wallet_hot(
    state: &AppState,
    db: &Database,
    user_id: &str,
) -> AppResult<UserWalletDoc> {
    let uid = user_id.trim();
    let db_c = db.clone();
    let uid_owned = uid.to_string();
    state
        .cache
        .get_or_load_coalesced(&state.cache.wallet_hot_cache, uid_owned.clone(), move || async move {
            measure_db(get_or_init_wallet(&db_c, &uid_owned)).await
        })
        .await
        .map(|(w, _)| w)
        .map_err(|arc_err| match Arc::try_unwrap(arc_err) {
            Ok(e) => e,
            Err(shared) => AppError::internal(format!("Không thể tải ví người dùng: {shared:?}")),
        })
}

/// Read-only Exam Equipped Loadout via L1 `wallet_hot_cache` (`0 ms` DB when warm!).
pub async fn load_user_exam_loadout_cached(
    state: &AppState,
    db: &Database,
    user_id: &str,
) -> crate::models_v3::ExamEquippedLoadout {
    let uid = user_id.trim();
    if let Some(cached) = state.cache.wallet_hot_cache.get(uid).await {
        state.cache.record_hit();
        return cached.exam_equipped;
    }
    state.cache.record_miss();
    let found = measure_db(
        db.col::<UserWalletDoc>("user_wallets")
            .find_one(doc! { "user_id": uid }),
    )
    .await
    .ok()
    .flatten();
    if let Some(wallet) = found {
        let loadout = wallet.exam_equipped.clone();
        state.cache.put_wallet_hot(&wallet).await;
        loadout
    } else {
        crate::models_v3::ExamEquippedLoadout::default()
    }
}

/// Forces a direct MongoDB read of the user's wallet (bypassing L1 `wallet_hot_cache`),
/// triggering auto-migrate-on-read and refreshing `wallet_hot_cache` immediately.
pub async fn refresh_wallet_hot(
    state: &AppState,
    db: &Database,
    user_id: &str,
) -> AppResult<UserWalletDoc> {
    let uid = user_id.trim();
    let fresh = measure_db(get_or_init_wallet(db, uid)).await?;
    state.cache.put_wallet_hot(&fresh).await;
    Ok(fresh)
}

/// Immediately writes the mutated wallet into L1 `wallet_hot_cache` and invalidates
/// user-scoped bootstrap, profile, and shop caches so subsequent reads never observe stale state.
pub async fn sync_wallet_caches_after_mutation(state: &AppState, wallet: &UserWalletDoc) {
    let uid = wallet.user_id.trim();
    state.cache.put_wallet_hot(wallet).await;
    state.cache.invalidate_bootstrap(uid).await;
    state.cache.user_mini_profiles.invalidate(uid).await;
    state.cache.public_profiles.invalidate(uid).await;
    state.cache.public_profiles.invalidate(&format!("id:{uid}")).await;
    state.cache.compendium_cache.invalidate(uid).await;
    state.cache.bundles_cache.invalidate(uid).await;
}

/// Executes `run_mlc_transaction` and immediately writes the updated wallet through into `wallet_hot_cache`.
pub async fn run_mlc_transaction_cached(
    state: &AppState,
    db: &Database,
    spec: MlcTxSpec,
) -> AppResult<MlcTxOutcome> {
    let outcome = run_mlc_transaction(db, spec).await?;
    sync_wallet_caches_after_mutation(state, &outcome.wallet).await;
    Ok(outcome)
}

/// Executes `run_mlc_transaction` using an already-loaded `UserWalletDoc` (avoids duplicate DB wallet read)
/// and writes the updated wallet straight into L1 `wallet_hot_cache`.
pub async fn run_mlc_transaction_with_wallet_cached(
    state: &AppState,
    db: &Database,
    current_wallet: UserWalletDoc,
    spec: MlcTxSpec,
) -> AppResult<MlcTxOutcome> {
    let outcome = run_mlc_transaction_with_wallet(db, current_wallet, spec).await?;
    sync_wallet_caches_after_mutation(state, &outcome.wallet).await;
    Ok(outcome)
}

/// Executes an atomic single-document wallet mutation with conditional `$gte` balance / `$nin`
/// ownership guards, backed by idempotent independent writes to `mlc_transactions`, `reward_ledger`,
/// `coin_ledger`, and `mlc_ledger`. Never uses multi-doc `start_transaction()` so Atlas M0 & standalone
/// deployments never suffer transaction abort or WriteConflict failures.
pub async fn run_mlc_transaction(db: &Database, spec: MlcTxSpec) -> AppResult<MlcTxOutcome> {
    let idemp = spec.idempotency_key.trim().to_string();
    if idemp.is_empty() {
        return Err(AppError::validation(
            "INVALID_IDEMPOTENCY_KEY",
            "Thiếu idempotency_key cho giao dịch MLC.",
        ));
    }
    let current_wallet = measure_db(get_or_init_wallet(db, &spec.user_id)).await?;
    run_mlc_transaction_with_wallet(db, current_wallet, spec).await
}

pub async fn run_mlc_transaction_with_wallet(
    db: &Database,
    current_wallet: UserWalletDoc,
    spec: MlcTxSpec,
) -> AppResult<MlcTxOutcome> {
    let idemp = spec.idempotency_key.trim().to_string();
    if idemp.is_empty() {
        return Err(AppError::validation(
            "INVALID_IDEMPOTENCY_KEY",
            "Thiếu idempotency_key cho giao dịch MLC.",
        ));
    }

    let mut effective_grant_items = spec.grant_items.clone();
    for (iid, qty, _) in &spec.inventory_grants {
        if *qty > 0 && !iid.trim().is_empty() {
            effective_grant_items.push(iid.clone());
        }
    }
    let grant_keys = expand_item_keys(&effective_grant_items);
    let revoke_keys = expand_item_keys(&spec.revoke_items);
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    execute_standalone_atomic(
        db,
        &current_wallet,
        &spec,
        &idemp,
        &grant_keys,
        &revoke_keys,
        &now,
        now_ms,
    )
    .await
}

#[allow(clippy::too_many_arguments)]
async fn execute_standalone_atomic(
    db: &Database,
    wallet_before: &UserWalletDoc,
    spec: &MlcTxSpec,
    idemp: &str,
    grant_keys: &[String],
    revoke_keys: &[String],
    now: &str,
    now_ms: i64,
) -> AppResult<MlcTxOutcome> {
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");
    let tx_col = db.col::<MlcTransactionDoc>("mlc_transactions");

    let (mut effective_delta, mut next_balance) = compute_balance_transition(wallet_before, spec)?;
    let (mut effective_mld_delta, mut next_mld_balance) =
        compute_mld_transition(wallet_before, spec)?;

    // 1. Reserve unique idempotency_key directly (unique index catches duplicates without an extra find_one RTT!)
    let mut tx_doc = MlcTransactionDoc {
        id: Uuid::new_v4().to_string(),
        user_id: spec.user_id.clone(),
        idempotency_key: idemp.to_string(),
        kind: spec.kind.clone(),
        amount: effective_delta,
        balance_after: next_balance,
        items_granted: grant_keys.to_vec(),
        items_revoked: revoke_keys.to_vec(),
        metadata: spec.metadata.clone(),
        created_at: now.to_string(),
        created_at_ms: now_ms,
    };

    if let Err(err) = measure_db(tx_col.insert_one(&tx_doc)).await {
        if is_duplicate_key_error(&err) {
            let existing = measure_db(tx_col.find_one(doc! { "idempotency_key": idemp }))
                .await
                .map_err(|e| {
                    AppError::db_op_full("economy_tx", "mlc_transactions", "find_dup_tx", e)
                })?
                .ok_or_else(|| AppError::conflict("Giao dịch trùng lặp."))?;
            let cur = measure_db(get_or_init_wallet(db, &spec.user_id)).await?;
            return Ok(MlcTxOutcome {
                wallet: cur,
                tx_doc: existing,
                duplicate: true,
            });
        }
        return Err(AppError::db_op_full(
            "economy_tx",
            "mlc_transactions",
            "insert_one",
            err,
        ));
    }

    // 2. Atomic conditional single-document wallet update with automatic 1-time retry on stale L1 OCC version drift
    let mut tier_updates: Vec<(String, u8)> = Vec::new();
    if let Some((ref iid, next_tier)) = spec.cosmetic_tier_upgrade {
        tier_updates.push((iid.clone(), next_tier.clamp(1, 7)));
    }
    for (iid, next_tier) in &spec.cosmetic_tier_upgrades {
        tier_updates.push((iid.clone(), (*next_tier).clamp(1, 7)));
    }

    let touches_inventory_or_tiers = !tier_updates.is_empty()
        || !spec.inventory_grants.is_empty()
        || !spec.inventory_consumes.is_empty()
        || !grant_keys.is_empty()
        || !revoke_keys.is_empty();

    let mut active_wallet = wallet_before.clone();
    let mut updated_wallet: Option<UserWalletDoc> = None;

    for attempt in 0..2_u8 {
        if attempt > 0 {
            let (d_mlc, n_mlc) = match compute_balance_transition(&active_wallet, spec) {
                Ok(v) => v,
                Err(err) => {
                    let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                    return Err(err);
                }
            };
            let (d_mld, n_mld) = match compute_mld_transition(&active_wallet, spec) {
                Ok(v) => v,
                Err(err) => {
                    let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                    return Err(err);
                }
            };
            effective_delta = d_mlc;
            next_balance = n_mlc;
            effective_mld_delta = d_mld;
            next_mld_balance = n_mld;
        }

        let (mut filter, mut update_doc) = build_wallet_update(
            &spec.user_id,
            spec,
            effective_delta,
            next_balance,
            effective_mld_delta,
            next_mld_balance,
            grant_keys,
            now,
            now_ms,
        );

        let mut next_wallet_copy = active_wallet.clone();
        normalize_v7_wallet_inventory(&mut next_wallet_copy);

        if touches_inventory_or_tiers {
            // Optimistic concurrency precondition: prevents concurrent writes from clobbering `inventory`/`cosmetic_tiers`
            filter.insert("version", active_wallet.version as i64);

            // Validate & apply inventory consumes FIRST (atomic stock check!)
            for (raw_id, qty) in &spec.inventory_consumes {
                if *qty == 0 {
                    continue;
                }
                let cid = canonicalize_inventory_id(raw_id);
                let available = next_wallet_copy
                    .inventory
                    .get(&cid)
                    .map(|e| e.quantity)
                    .unwrap_or(0);
                if available < *qty {
                    let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                    return Err(AppError::validation(
                        "INSUFFICIENT_ITEM_QUANTITY",
                        format!(
                            "Số lượng vật phẩm '{cid}' trong kho không đủ (cần {qty}, hiện có {available})."
                        ),
                    ));
                }
                if available == *qty {
                    next_wallet_copy.inventory.remove(&cid);
                    next_wallet_copy
                        .owned_items
                        .retain(|o| canonicalize_inventory_id(o) != cid);
                } else if let Some(entry) = next_wallet_copy.inventory.get_mut(&cid) {
                    entry.quantity -= *qty;
                }
            }

            // Apply explicit inventory grants (stackable quantity increment!)
            for (raw_id, qty, source) in &spec.inventory_grants {
                if *qty == 0 {
                    continue;
                }
                let cid = canonicalize_inventory_id(raw_id);
                if cid.is_empty() {
                    continue;
                }
                next_wallet_copy
                    .inventory
                    .entry(cid.clone())
                    .and_modify(|e| {
                        e.quantity = e.quantity.saturating_add(*qty);
                    })
                    .or_insert_with(|| InventoryItemEntry {
                        item_id: cid.clone(),
                        quantity: *qty,
                        tier: 1,
                        acquired_at: now.to_string(),
                        source: if source.trim().is_empty() {
                            spec.kind.clone()
                        } else {
                            source.clone()
                        },
                        trade_locked_until: None,
                        serial_number: None,
                    });
            }

            // Sync any regular grant_keys into `inventory` (non-stacking ensure >= 1)
            for raw_k in grant_keys {
                let cid = canonicalize_inventory_id(raw_k);
                if cid.is_empty() {
                    continue;
                }
                next_wallet_copy
                    .inventory
                    .entry(cid.clone())
                    .and_modify(|e| {
                        e.quantity = e.quantity.max(1);
                    })
                    .or_insert_with(|| InventoryItemEntry {
                        item_id: cid.clone(),
                        quantity: 1,
                        tier: 1,
                        acquired_at: now.to_string(),
                        source: spec.kind.clone(),
                        trade_locked_until: None,
                        serial_number: None,
                    });
            }

            // Remove revoked items from inventory
            for raw_k in revoke_keys {
                let cid = canonicalize_inventory_id(raw_k);
                next_wallet_copy.inventory.remove(&cid);
            }

            // Apply cosmetic tier upgrades (Tier 1..=7) — NEVER clears `equipped` or `exam_equipped`!
            for (raw_item_id, next_tier) in &tier_updates {
                let cid = canonicalize_inventory_id(raw_item_id);
                let clamped = (*next_tier).clamp(1, 7);
                if !cid.is_empty() {
                    next_wallet_copy
                        .inventory
                        .entry(cid.clone())
                        .and_modify(|e| {
                            e.quantity = e.quantity.max(1);
                            e.tier = e.tier.max(clamped);
                        })
                        .or_insert_with(|| InventoryItemEntry {
                            item_id: cid.clone(),
                            quantity: 1,
                            tier: clamped,
                            acquired_at: now.to_string(),
                            source: "upgrade".to_string(),
                            trade_locked_until: None,
                            serial_number: None,
                        });
                    next_wallet_copy.cosmetic_tiers.insert(cid.clone(), clamped);
                }
                // Keep exact raw key synced as well for 100% backward compatibility
                let trimmed_raw = raw_item_id.trim();
                if !trimmed_raw.is_empty() {
                    next_wallet_copy
                        .cosmetic_tiers
                        .insert(trimmed_raw.to_string(), clamped);
                }
            }

            if let Some((ref tier_item_id, next_tier)) = spec.cosmetic_tier_upgrade {
                if !tier_item_id.contains('.') && !tier_item_id.contains('$') {
                    let tier_field = format!("cosmetic_tiers.{tier_item_id}");
                    filter.insert(
                        "$or",
                        vec![
                            doc! { &tier_field: { "$exists": false } },
                            doc! { &tier_field: { "$lt": next_tier as i32 } },
                        ],
                    );
                }
            }

            // If inventory_consumes removed items down to quantity 0, remove `$addToSet` BEFORE borrowing `$set`
            if !spec.inventory_consumes.is_empty() {
                update_doc.remove("$addToSet");
                for g in grant_keys {
                    if !next_wallet_copy.owned_items.iter().any(|o| o == g) {
                        next_wallet_copy.owned_items.push(g.clone());
                    }
                }
            }

            if let Ok(set_doc) = update_doc.get_document_mut("$set") {
                if let Ok(bson_inv) = to_bson(&next_wallet_copy.inventory) {
                    set_doc.insert("inventory", bson_inv);
                }
                if !tier_updates.is_empty() {
                    if let Ok(bson_tiers) = to_bson(&next_wallet_copy.cosmetic_tiers) {
                        set_doc.insert("cosmetic_tiers", bson_tiers);
                    }
                }
                if !spec.inventory_consumes.is_empty() {
                    if let Ok(bson_owned) = to_bson(&next_wallet_copy.owned_items) {
                        set_doc.insert("owned_items", bson_owned);
                    }
                }
            }
        }

        let updated_opt = measure_db(
            wallets_col
                .find_one_and_update(filter, update_doc)
                .return_document(ReturnDocument::After),
        )
        .await;

        match updated_opt {
            Ok(Some(w)) => {
                updated_wallet = Some(w);
                break;
            }
            Ok(None) => {
                let cur = measure_db(get_or_init_wallet(db, &spec.user_id)).await?;
                if let Some((ref tier_item_id, next_tier)) = spec.cosmetic_tier_upgrade {
                    let canon_tid = canonicalize_inventory_id(tier_item_id);
                    let current_tier = cur
                        .cosmetic_tiers
                        .get(tier_item_id)
                        .or_else(|| cur.cosmetic_tiers.get(&canon_tid))
                        .copied()
                        .unwrap_or(1)
                        .max(cur.inventory.get(&canon_tid).map(|e| e.tier).unwrap_or(1));
                    if current_tier >= next_tier {
                        let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                        tx_doc.amount = 0;
                        tx_doc.balance_after = cur.balance;
                        tx_doc.items_granted.clear();
                        return Ok(MlcTxOutcome {
                            wallet: cur,
                            tx_doc,
                            duplicate: true,
                        });
                    }
                }
                if spec.require_unowned_grant_items
                    && !grant_keys.is_empty()
                    && grant_keys
                        .iter()
                        .any(|k| cur.owned_items.iter().any(|owned| owned == k))
                {
                    let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                    tx_doc.amount = 0;
                    tx_doc.balance_after = cur.balance;
                    tx_doc.items_granted.clear();
                    return Ok(MlcTxOutcome {
                        wallet: cur,
                        tx_doc,
                        duplicate: true,
                    });
                }
                // Automatic 1-time retry when L1 cached wallet version drifted behind MongoDB!
                if attempt == 0 && touches_inventory_or_tiers && cur.version != active_wallet.version {
                    active_wallet = cur;
                    continue;
                }
                let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                if spec.cosmetic_tier_upgrade.is_some()
                    && cur.balance >= spec.delta_mlc.abs()
                    && cur.mld_balance >= spec.delta_mld.abs()
                {
                    return Err(AppError::conflict(
                        "Ví đang có thao tác đồng thời. Vui lòng thử lại sau giây lát.",
                    ));
                }
                return Err(AppError::validation(
                    "INSUFFICIENT_COINS",
                    "Số dư Xu (MLC) hoặc Kim Cương Tri Thức (MLD) không đủ để thực hiện giao dịch.",
                ));
            }
            Err(e) => {
                let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
                return Err(AppError::db_op_full(
                    "economy_tx",
                    "user_wallets",
                    "find_one_and_update",
                    e,
                ));
            }
        }
    }

    let mut updated_wallet = updated_wallet.ok_or_else(|| {
        AppError::conflict("Ví đang có thao tác đồng thời. Vui lòng thử lại sau giây lát.")
    })?;

    if !revoke_keys.is_empty() {
        match wallets_col
            .find_one_and_update(
                doc! { "user_id": &spec.user_id },
                doc! { "$pullAll": { "owned_items": revoke_keys } },
            )
            .return_document(ReturnDocument::After)
            .await
        {
            Ok(Some(w)) => updated_wallet = w,
            Ok(None) => {}
            Err(e) => {
                tracing::warn!(
                    user_id = %spec.user_id,
                    error = %e,
                    "Failed to pull revoked items from wallet (continuing)"
                );
            }
        }
    }

    let balance_changed = updated_wallet.balance != tx_doc.balance_after;
    let final_balance_after = updated_wallet.balance;
    if balance_changed {
        tx_doc.balance_after = final_balance_after;
    }

    // 3. Independent idempotent secondary ledger writes dispatched non-blocking AFTER atomic wallet commit
    // (cuts an entire MongoDB Atlas RTT off Shop Buy & Direct Upgrade latency!)
    let reward_entry = RewardLedgerDoc {
        id: Uuid::new_v4().to_string(),
        user_id: spec.user_id.clone(),
        idempotency_key: idemp.to_string(),
        currency: resolve_currency_label(effective_delta, effective_mld_delta),
        delta_mlc: effective_delta,
        delta_mld: effective_mld_delta,
        delta_exp: spec.delta_exp,
        balance_mlc_after: updated_wallet.balance,
        balance_mld_after: updated_wallet.mld_balance,
        reason: spec.kind.clone(),
        flow_type: resolve_flow_type(spec, effective_delta, effective_mld_delta),
        diminishing_factor: spec.diminishing_factor.unwrap_or(1.0),
        metadata: spec.metadata.clone(),
        created_at: now.to_string(),
        created_at_ms: now_ms,
    };
    let ledger_entry = CoinLedgerEntry {
        id: Uuid::new_v4().to_string(),
        user_id: spec.user_id.clone(),
        idempotency_key: format!("tx:{idemp}"),
        reason: spec.kind.clone(),
        amount: effective_delta,
        balance_after: updated_wallet.balance,
        metadata: spec.metadata.clone(),
        created_at: now.to_string(),
        created_at_ms: now_ms,
    };
    let unified_ledger = crate::bounty::build_mlc_ledger_doc(
        &spec.user_id,
        idemp,
        &spec.kind,
        effective_delta,
        updated_wallet.balance,
        &spec.metadata,
        now,
        now_ms,
    );

    let bg_db = db.clone();
    let bg_idemp = idemp.to_string();
    let bg_tx_id = tx_doc.id.clone();
    tokio::spawn(async move {
        let tx_c = bg_db.col::<MlcTransactionDoc>("mlc_transactions");
        let ledger_c = bg_db.col::<CoinLedgerEntry>("coin_ledger");
        let reward_ledger_c = bg_db.col::<RewardLedgerDoc>("reward_ledger");
        let mlc_ledger_c = bg_db.col::<MlcLedgerDoc>("mlc_ledger");

        let fix_tx = async {
            if balance_changed {
                let _ = measure_db(tx_c.update_one(
                    doc! { "id": &bg_tx_id },
                    doc! { "$set": { "balance_after": final_balance_after } },
                ))
                .await;
            }
        };

        let (_, rew_res, coin_res, mlc_res) = tokio::join!(
            fix_tx,
            measure_db(reward_ledger_c.insert_one(&reward_entry)),
            measure_db(ledger_c.insert_one(&ledger_entry)),
            measure_db(mlc_ledger_c.insert_one(&unified_ledger)),
        );
        if let Err(e) = rew_res {
            if !is_duplicate_key_error(&e) {
                tracing::warn!(
                    collection = "reward_ledger",
                    idempotency_key = %bg_idemp,
                    error = %e,
                    "Secondary reward_ledger insert failed (primary atomic update succeeded)"
                );
            }
        }
        if let Err(e) = coin_res {
            if !is_duplicate_key_error(&e) {
                tracing::warn!(
                    collection = "coin_ledger",
                    idempotency_key = %bg_idemp,
                    error = %e,
                    "Secondary coin_ledger insert failed (primary atomic update succeeded)"
                );
            }
        }
        if let Err(e) = mlc_res {
            if !is_duplicate_key_error(&e) {
                tracing::warn!(
                    collection = "mlc_ledger",
                    idempotency_key = %bg_idemp,
                    error = %e,
                    "Secondary mlc_ledger insert failed (primary atomic update succeeded)"
                );
            }
        }
    });

    Ok(MlcTxOutcome {
        wallet: updated_wallet,
        tx_doc,
        duplicate: false,
    })
}

fn compute_balance_transition(wallet: &UserWalletDoc, spec: &MlcTxSpec) -> AppResult<(i64, i64)> {
    if let Some(exact) = spec.set_exact_balance {
        if exact < 0 {
            return Err(AppError::validation(
                "INVALID_AMOUNT",
                "Số dư MLC không được âm.",
            ));
        }
        return Ok((exact - wallet.balance, exact));
    }
    let next = wallet.balance.checked_add(spec.delta_mlc).ok_or_else(|| {
        AppError::validation("BALANCE_OVERFLOW", "Số dư MLC vượt quá giới hạn cho phép.")
    })?;
    if next < 0 {
        return Err(AppError::validation(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư MetaLearn Coin không đủ (cần {} MLC, hiện có {} MLC).",
                spec.delta_mlc.abs(),
                wallet.balance
            ),
        ));
    }
    Ok((spec.delta_mlc, next))
}

fn compute_mld_transition(wallet: &UserWalletDoc, spec: &MlcTxSpec) -> AppResult<(i64, i64)> {
    if let Some(exact) = spec.set_exact_mld_balance {
        if exact < 0 {
            return Err(AppError::validation(
                "INVALID_AMOUNT",
                "Số dư Kim Cương Tri Thức (MLD) không được âm.",
            ));
        }
        return Ok((exact - wallet.mld_balance, exact));
    }
    let next = wallet.mld_balance.checked_add(spec.delta_mld).ok_or_else(|| {
        AppError::validation(
            "BALANCE_OVERFLOW",
            "Số dư Kim Cương Tri Thức (MLD) vượt quá giới hạn.",
        )
    })?;
    if next < 0 {
        return Err(AppError::validation(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức (MLD) không đủ (cần {} MLD, hiện có {} MLD).",
                spec.delta_mld.abs(),
                wallet.mld_balance
            ),
        ));
    }
    Ok((spec.delta_mld, next))
}

#[allow(clippy::too_many_arguments)]
fn build_wallet_update(
    user_id: &str,
    spec: &MlcTxSpec,
    effective_delta: i64,
    next_balance: i64,
    effective_mld_delta: i64,
    next_mld_balance: i64,
    grant_keys: &[String],
    now: &str,
    now_ms: i64,
) -> (mongodb::bson::Document, mongodb::bson::Document) {
    let mut filter = doc! { "user_id": user_id };
    let mut inc_doc = doc! { "version": 1_i64 };
    let mut set_doc = doc! {
        "schema_version": 7_i32,
        "updated_at": now,
        "updated_at_ms": now_ms,
    };

    if spec.set_exact_balance.is_some() {
        set_doc.insert("balance", next_balance);
        if effective_delta > 0 {
            inc_doc.insert("total_earned", effective_delta);
        }
    } else if spec.delta_mlc < 0 {
        filter.insert("balance", doc! { "$gte": spec.delta_mlc.abs() });
        inc_doc.insert("balance", spec.delta_mlc);
    } else if spec.delta_mlc > 0 {
        inc_doc.insert("balance", spec.delta_mlc);
        inc_doc.insert("total_earned", spec.delta_mlc);
    }

    if spec.set_exact_mld_balance.is_some() {
        set_doc.insert("mld_balance", next_mld_balance);
        if effective_mld_delta > 0 {
            inc_doc.insert("mld_total_earned", effective_mld_delta);
        }
    } else if spec.delta_mld < 0 {
        filter.insert("mld_balance", doc! { "$gte": spec.delta_mld.abs() });
        inc_doc.insert("mld_balance", spec.delta_mld);
    } else if spec.delta_mld > 0 {
        inc_doc.insert("mld_balance", spec.delta_mld);
        inc_doc.insert("mld_total_earned", spec.delta_mld);
    }

    if spec.delta_exp > 0 {
        inc_doc.insert("exp", spec.delta_exp as i64);
    }
    if spec.delta_ai_credits > 0 {
        inc_doc.insert("ai_pro_credits", spec.delta_ai_credits as i64);
    }
    if spec.delta_streak_freezes > 0 {
        inc_doc.insert("streak_freezes", spec.delta_streak_freezes as i64);
    }
    if spec.delta_extra_playlist_slots > 0 {
        inc_doc.insert("extra_playlist_slots", spec.delta_extra_playlist_slots as i64);
    }
    if spec.delta_arena_tickets > 0 {
        inc_doc.insert("arena_tickets", spec.delta_arena_tickets as i64);
    }
    if let Some(until_ms) = spec.set_double_mlc_until_ms {
        set_doc.insert("double_mlc_until_ms", until_ms);
    }

    let mut update = doc! {
        "$inc": inc_doc,
        "$set": set_doc,
    };
    if !grant_keys.is_empty() {
        if spec.require_unowned_grant_items {
            filter.insert("owned_items", doc! { "$nin": grant_keys });
        }
        update.insert(
            "$addToSet",
            doc! { "owned_items": { "$each": grant_keys } },
        );
    }

    (filter, update)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models_v3::{EquippedLoadout, ExamEquippedLoadout};
    use std::collections::HashMap;

    fn mock_wallet(balance: i64, mld_balance: i64) -> UserWalletDoc {
        UserWalletDoc {
            id: "w1".into(),
            user_id: "u1".into(),
            balance,
            total_earned: balance,
            mld_balance,
            mld_total_earned: mld_balance,
            exp: 250,
            daily_streak: 7,
            last_checkin_date: Some("2026-12-26".into()),
            owned_items: vec!["avatar_knight".into(), "frame_gold".into()],
            inventory: HashMap::new(),
            gacha_pity: HashMap::new(),
            claimed_compendium_milestones: Vec::new(),
            study_pass_premium_months: Vec::new(),
            equipped: EquippedLoadout {
                avatar: "avatar_knight".into(),
                avatar_frame: "frame_gold".into(),
                title: "title_scholar".into(),
                theme: "cyberpunk".into(),
                ..Default::default()
            },
            exam_equipped: ExamEquippedLoadout::default(),
            presets: vec![],
            max_preset_slots: 3,
            pet_breakthrough_ranks: HashMap::new(),
            onboarding_completed_v1: true,
            read_handbook_chapters: vec![],
            claimed_milestones: vec![],
            daily_caps_date: "2026-12-26".into(),
            daily_caps_used: HashMap::new(),
            daily_mlc_earned: 100,
            daily_target_counts: HashMap::new(),
            cosmetic_tiers: HashMap::new(),
            streak_shields_month_key: String::new(),
            streak_shields_bought_this_month: 0,
            arena_tickets: 1,
            mystery_pity: HashMap::new(),
            streak_freezes: 2,
            double_mlc_until_ms: None,
            ai_pro_credits: 5,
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
            version: 4,
            updated_at_ms: 1_700_000_000_000,
            created_at: "2026-12-01T00:00:00Z".into(),
            updated_at: "2026-12-26T00:00:00Z".into(),
        }
    }

    #[test]
    fn atomic_update_never_touches_equipped_or_presets_and_enforces_mld_bounds() {
        let w = mock_wallet(500, 10);
        let spec = MlcTxSpec {
            user_id: "u1".into(),
            idempotency_key: "exam_reward:att-1".into(),
            kind: "exam_submit".into(),
            delta_mlc: 100,
            delta_mld: 2,
            delta_exp: 50,
            ..Default::default()
        };
        let (d_mlc, next_mlc) = compute_balance_transition(&w, &spec).unwrap();
        let (d_mld, next_mld) = compute_mld_transition(&w, &spec).unwrap();
        assert_eq!((d_mlc, next_mlc), (100, 600));
        assert_eq!((d_mld, next_mld), (2, 12));

        let (_filter, update_doc) =
            build_wallet_update("u1", &spec, d_mlc, next_mlc, d_mld, next_mld, &[], "now", 100);
        let set_doc = update_doc.get_document("$set").unwrap();
        assert!(!set_doc.contains_key("equipped"));
        assert!(!set_doc.contains_key("presets"));
        assert!(!set_doc.contains_key("daily_streak"));
        assert!(!set_doc.contains_key("owned_items"));

        // Insufficient MLD debit rejected cleanly
        let bad_mld = MlcTxSpec {
            delta_mld: -20,
            ..spec
        };
        assert!(compute_mld_transition(&w, &bad_mld).is_err());

        // WS patch explicitly marks patch_only: true and never includes empty equipped
        let patch = build_wallet_ws_patch(&w, "giftcode_redeem", &[]);
        assert_eq!(patch["patch_only"], true);
        assert_eq!(patch["balance"], 500);
        assert_eq!(patch["mld_balance"], 10);
        assert!(patch.get("equipped").is_none());
        assert!(patch.get("presets").is_none());

        // Atomic purchase guard includes BOTH balance $gte AND owned_items $nin
        let buy_spec = MlcTxSpec {
            user_id: "u1".into(),
            idempotency_key: "buy:exam_theme_galaxy".into(),
            kind: "SHOP_PURCHASE".into(),
            delta_mlc: -1500,
            grant_items: vec!["exam_theme_galaxy".into()],
            require_unowned_grant_items: true,
            ..Default::default()
        };
        let grant_keys = expand_item_keys(&buy_spec.grant_items);
        let (buy_filter, buy_update) = build_wallet_update(
            "u1",
            &buy_spec,
            -1500,
            0,
            0,
            10,
            &grant_keys,
            "now",
            100,
        );
        assert_eq!(buy_filter.get_document("balance").unwrap().get_i64("$gte").unwrap(), 1500);
        assert!(buy_filter.get_document("owned_items").unwrap().contains_key("$nin"));
        assert!(buy_update.contains_key("$addToSet"));
    }
}
