//! ACID MongoDB transaction helper for atomic MetaLearn Coin wallet & journal mutations.
//! Uses multi-document `ClientSession::start_transaction` on MongoDB Atlas replica sets,
//! and cleanly falls back to idempotent atomic conditional updates ONLY if running on a
//! standalone non-replica-set local MongoDB instance (error code 20 / TransactionNumbers).

use crate::db_collections::ConsolidatedDbExt;
use crate::catalog_registry;
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, User};
use crate::models_v3::{
    CoinLedgerEntry, MlcLedgerDoc, MlcTransactionDoc, ProfileSnapshotDoc,
    RewardLedgerDoc, UserWalletDoc,
};
use crate::routes::economy::get_or_init_wallet;
use mongodb::bson::doc;
use mongodb::options::ReturnDocument;
use mongodb::{ClientSession, Database};
use serde_json::{json, Value};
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

fn is_tx_fallback_error(err: &mongodb::error::Error) -> bool {
    let s = err.to_string();
    err.contains_label("TransientTransactionError")
        || err.contains_label("UnknownTransactionCommitResult")
        || s.contains("Transaction numbers are only allowed on a replica set")
        || s.contains("IllegalOperation")
        || s.contains("WriteConflict")
        || s.contains("NoSuchTransaction")
        || s.contains("code: 20")
        || s.contains("code: 112")
        || s.contains("code: 251")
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

/// Executes an ACID multi-document wallet + `mlc_transactions` + `coin_ledger` mutation.
pub async fn run_mlc_transaction(db: &Database, spec: MlcTxSpec) -> AppResult<MlcTxOutcome> {
    let idemp = spec.idempotency_key.trim().to_string();
    if idemp.is_empty() {
        return Err(AppError::validation(
            "INVALID_IDEMPOTENCY_KEY",
            "Thiếu idempotency_key cho giao dịch MLC.",
        ));
    }

    // Ensure wallet exists outside session (avoids DDL / upsert conflict inside tx)
    let current_wallet = get_or_init_wallet(db, &spec.user_id).await?;
    let tx_col = db.col::<MlcTransactionDoc>("mlc_transactions");

    // Fast idempotent replay check
    if let Some(existing) = tx_col.find_one(doc! { "idempotency_key": &idemp }).await? {
        return Ok(MlcTxOutcome {
            wallet: current_wallet,
            tx_doc: existing,
            duplicate: true,
        });
    }

    let grant_keys = expand_item_keys(&spec.grant_items);
    let revoke_keys = expand_item_keys(&spec.revoke_items);
    let now = now_iso();
    let now_ms = chrono::Utc::now().timestamp_millis();

    // Try real MongoDB replica-set ACID session first
    let client = db.client();
    match client.start_session().await {
        Ok(mut session) => match session.start_transaction().await {
            Ok(()) => {
                match execute_in_session(
                    db,
                    &mut session,
                    &spec,
                    &idemp,
                    &grant_keys,
                    &revoke_keys,
                    &now,
                    now_ms,
                )
                .await
                {
                    Ok(outcome) => {
                        if let Err(commit_err) = session.commit_transaction().await {
                            if is_tx_fallback_error(&commit_err) {
                                tracing::warn!(
                                    collection = "user_wallets/mlc_transactions",
                                    error = %commit_err,
                                    "MongoDB transaction commit failed with retryable/unsupported error; falling back to atomic path"
                                );
                                return execute_standalone_atomic(
                                    db,
                                    &spec,
                                    &idemp,
                                    &grant_keys,
                                    &revoke_keys,
                                    &now,
                                    now_ms,
                                )
                                .await;
                            }
                            return Err(AppError::db_op("economy_tx", "user_wallets", commit_err));
                        }
                        return Ok(outcome);
                    }
                    Err(SessionExecErr::UnsupportedStandalone) => {
                        let _ = session.abort_transaction().await;
                    }
                    Err(SessionExecErr::App(app_err)) => {
                        let _ = session.abort_transaction().await;
                        return Err(app_err);
                    }
                }
            }
            Err(err) if is_tx_fallback_error(&err) => {
                tracing::debug!(error = %err, "MongoDB transactions unavailable; using atomic fallback");
            }
            Err(err) => {
                tracing::warn!(error = %err, "Failed to start MongoDB transaction; using atomic fallback");
            }
        },
        Err(err) => {
            tracing::warn!(error = %err, "Failed to start MongoDB session; using atomic fallback");
        }
    }

    execute_standalone_atomic(
        db,
        &spec,
        &idemp,
        &grant_keys,
        &revoke_keys,
        &now,
        now_ms,
    )
    .await
}

enum SessionExecErr {
    UnsupportedStandalone,
    App(AppError),
}

#[allow(clippy::too_many_arguments)]
async fn execute_in_session(
    db: &Database,
    session: &mut ClientSession,
    spec: &MlcTxSpec,
    idemp: &str,
    grant_keys: &[String],
    revoke_keys: &[String],
    now: &str,
    now_ms: i64,
) -> Result<MlcTxOutcome, SessionExecErr> {
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");
    let tx_col = db.col::<MlcTransactionDoc>("mlc_transactions");
    let ledger_col = db.col::<CoinLedgerEntry>("coin_ledger");
    let reward_ledger_col = db.col::<RewardLedgerDoc>("reward_ledger");
    let mlc_ledger_col = db.col::<MlcLedgerDoc>("mlc_ledger");

    let existing_tx = tx_col
        .find_one(doc! { "idempotency_key": idemp })
        .session(&mut *session)
        .await
        .map_err(|e| {
            if is_tx_fallback_error(&e) {
                SessionExecErr::UnsupportedStandalone
            } else {
                SessionExecErr::App(AppError::db_op("economy_tx", "mlc_transactions", e))
            }
        })?;
    if let Some(tx_doc) = existing_tx {
        let w = wallets_col
            .find_one(doc! { "user_id": &spec.user_id })
            .session(&mut *session)
            .await
            .map_err(|e| SessionExecErr::App(AppError::from(e)))?
            .ok_or_else(|| SessionExecErr::App(AppError::not_found("Không tìm thấy ví.")))?;
        return Ok(MlcTxOutcome {
            wallet: w,
            tx_doc,
            duplicate: true,
        });
    }

    let wallet_before = wallets_col
        .find_one(doc! { "user_id": &spec.user_id })
        .session(&mut *session)
        .await
        .map_err(|e| SessionExecErr::App(AppError::from(e)))?
        .ok_or_else(|| SessionExecErr::App(AppError::not_found("Không tìm thấy ví.")))?;

    let (effective_delta, next_balance) = compute_balance_transition(&wallet_before, spec)
        .map_err(SessionExecErr::App)?;
    let (effective_mld_delta, next_mld_balance) =
        compute_mld_transition(&wallet_before, spec).map_err(SessionExecErr::App)?;

    let (filter, update_doc) = build_wallet_update(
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

    let mut updated_wallet = match wallets_col
        .find_one_and_update(filter, update_doc)
        .return_document(ReturnDocument::After)
        .session(&mut *session)
        .await
        .map_err(|e| {
            if is_tx_fallback_error(&e) {
                SessionExecErr::UnsupportedStandalone
            } else {
                SessionExecErr::App(AppError::db_op("economy_tx", "user_wallets", e))
            }
        })?
    {
        Some(w) => w,
        None => {
            if spec.require_unowned_grant_items && !grant_keys.is_empty() {
                if let Ok(Some(cur)) = wallets_col
                    .find_one(doc! { "user_id": &spec.user_id })
                    .session(&mut *session)
                    .await
                {
                    if grant_keys
                        .iter()
                        .any(|k| cur.owned_items.iter().any(|owned| owned == k))
                    {
                        let noop_tx = MlcTransactionDoc {
                            id: Uuid::new_v4().to_string(),
                            user_id: spec.user_id.clone(),
                            idempotency_key: idemp.to_string(),
                            kind: spec.kind.clone(),
                            amount: 0,
                            balance_after: cur.balance,
                            items_granted: Vec::new(),
                            items_revoked: Vec::new(),
                            metadata: spec.metadata.clone(),
                            created_at: now.to_string(),
                            created_at_ms: now_ms,
                        };
                        return Ok(MlcTxOutcome {
                            wallet: cur,
                            tx_doc: noop_tx,
                            duplicate: true,
                        });
                    }
                }
            }
            return Err(SessionExecErr::App(AppError::validation(
                "INSUFFICIENT_COINS",
                "Số dư Xu (MLC) hoặc Kim Cương Tri Thức (MLD) không đủ để thực hiện giao dịch.",
            )));
        }
    };

    if !revoke_keys.is_empty() {
        updated_wallet = wallets_col
            .find_one_and_update(
                doc! { "user_id": &spec.user_id },
                doc! { "$pullAll": { "owned_items": revoke_keys } },
            )
            .return_document(ReturnDocument::After)
            .session(&mut *session)
            .await
            .map_err(|e| SessionExecErr::App(AppError::from(e)))?
            .unwrap_or(updated_wallet);
    }

    let tx_doc = MlcTransactionDoc {
        id: Uuid::new_v4().to_string(),
        user_id: spec.user_id.clone(),
        idempotency_key: idemp.to_string(),
        kind: spec.kind.clone(),
        amount: effective_delta,
        balance_after: updated_wallet.balance,
        items_granted: grant_keys.to_vec(),
        items_revoked: revoke_keys.to_vec(),
        metadata: spec.metadata.clone(),
        created_at: now.to_string(),
        created_at_ms: now_ms,
    };

    tx_col
        .insert_one(&tx_doc)
        .session(&mut *session)
        .await
        .map_err(|e| {
            if is_tx_fallback_error(&e) {
                SessionExecErr::UnsupportedStandalone
            } else {
                SessionExecErr::App(AppError::db_op("economy_tx", "mlc_transactions", e))
            }
        })?;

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
    let _ = reward_ledger_col
        .insert_one(&reward_entry)
        .session(&mut *session)
        .await;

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
    let _ = ledger_col
        .insert_one(&ledger_entry)
        .session(&mut *session)
        .await;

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
    let _ = mlc_ledger_col
        .insert_one(&unified_ledger)
        .session(&mut *session)
        .await;

    Ok(MlcTxOutcome {
        wallet: updated_wallet,
        tx_doc,
        duplicate: false,
    })
}

#[allow(clippy::too_many_arguments)]
async fn execute_standalone_atomic(
    db: &Database,
    spec: &MlcTxSpec,
    idemp: &str,
    grant_keys: &[String],
    revoke_keys: &[String],
    now: &str,
    now_ms: i64,
) -> AppResult<MlcTxOutcome> {
    let wallets_col = db.col::<UserWalletDoc>("user_wallets");
    let tx_col = db.col::<MlcTransactionDoc>("mlc_transactions");
    let ledger_col = db.col::<CoinLedgerEntry>("coin_ledger");
    let reward_ledger_col = db.col::<RewardLedgerDoc>("reward_ledger");
    let mlc_ledger_col = db.col::<MlcLedgerDoc>("mlc_ledger");

    let wallet_before = get_or_init_wallet(db, &spec.user_id).await?;
    let (effective_delta, next_balance) = compute_balance_transition(&wallet_before, spec)?;
    let (effective_mld_delta, next_mld_balance) = compute_mld_transition(&wallet_before, spec)?;

    // 1. Reserve unique idempotency_key first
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

    if let Err(err) = tx_col.insert_one(&tx_doc).await {
        if is_duplicate_key_error(&err) {
            let existing = tx_col
                .find_one(doc! { "idempotency_key": idemp })
                .await?
                .ok_or_else(|| AppError::conflict("Giao dịch trùng lặp."))?;
            let cur = get_or_init_wallet(db, &spec.user_id).await?;
            return Ok(MlcTxOutcome {
                wallet: cur,
                tx_doc: existing,
                duplicate: true,
            });
        }
        return Err(AppError::from(err));
    }

    // 2. Atomic conditional wallet update
    let (filter, update_doc) = build_wallet_update(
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
    let updated_opt = wallets_col
        .find_one_and_update(filter, update_doc)
        .return_document(ReturnDocument::After)
        .await;

    let mut updated_wallet = match updated_opt {
        Ok(Some(w)) => w,
        Ok(None) => {
            let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
            if spec.require_unowned_grant_items && !grant_keys.is_empty() {
                let cur = get_or_init_wallet(db, &spec.user_id).await?;
                if grant_keys
                    .iter()
                    .any(|k| cur.owned_items.iter().any(|owned| owned == k))
                {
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
            return Err(AppError::validation(
                "INSUFFICIENT_COINS",
                "Số dư Xu (MLC) hoặc Kim Cương Tri Thức (MLD) không đủ để thực hiện giao dịch.",
            ));
        }
        Err(e) => {
            let _ = tx_col.delete_one(doc! { "id": &tx_doc.id }).await;
            return Err(AppError::from(e));
        }
    };

    if !revoke_keys.is_empty() {
        if let Ok(Some(w)) = wallets_col
            .find_one_and_update(
                doc! { "user_id": &spec.user_id },
                doc! { "$pullAll": { "owned_items": revoke_keys } },
            )
            .return_document(ReturnDocument::After)
            .await
        {
            updated_wallet = w;
        }
    }

    if updated_wallet.balance != tx_doc.balance_after {
        tx_doc.balance_after = updated_wallet.balance;
        let _ = tx_col
            .update_one(
                doc! { "id": &tx_doc.id },
                doc! { "$set": { "balance_after": updated_wallet.balance } },
            )
            .await;
    }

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
    let _ = reward_ledger_col.insert_one(&reward_entry).await;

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
    let _ = ledger_col.insert_one(&ledger_entry).await;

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
    let _ = mlc_ledger_col.insert_one(&unified_ledger).await;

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
        "schema_version": 5_i32,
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
            equipped: EquippedLoadout {
                avatar: "avatar_knight".into(),
                avatar_frame: "frame_gold".into(),
                title: "title_scholar".into(),
                theme: "cyberpunk".into(),
                ..Default::default()
            },
            exam_equipped: ExamEquippedLoadout::default(),
            presets: vec![],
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
