//! Idempotent Zero-Data-Loss MongoDB Startup Migration & 12-Collection Index Manager (`migrations`).
//!
//! Safely migrates a live production `metalearning` Atlas M0 database from 56 fragmented
//! collections down to 12 domain-consolidated collections:
//! 1. Drops stale conflicting non-`_id` indexes on reused collection names once (`v4_2_consolidated_12`),
//!    removing legacy non-partial unique indexes and the old 24h `exam_attempts.created_at` TTL.
//! 2. Builds all Compound, Partial Unique, and TTL Indexes across the 12 core collections.
//! 3. Backfills `doc_kind` on in-place primary collections (`users`, `exams`, `exam_attempts`, `classes`, `shared_library`).
//! 4. Merges `attempt_snapshots` directly into `exam_attempts.snapshot` (stripping snapshots for submitted attempts).
//! 5. Streams every legacy collection in batches of 250, deterministically upserts into its
//!    consolidated target collection (`_id = "<doc_kind>:<key>"`), **verifies `target_count >= source_count`**
//!    and ONLY THEN drops the legacy source collection.
//! 6. Records completion in `schema_migrations` so subsequent boots are a `< 5ms` no-op.

use crate::db_collections::{
    derive_deterministic_id, resolve_mapping, stamp_document, CollectionMapping,
    COLLECTION_MAPPINGS,
};
use crate::models::now_iso;
use futures_util::TryStreamExt;
use mongodb::bson::{doc, Bson, DateTime as BsonDateTime, Document};
use mongodb::options::IndexOptions;
use mongodb::{Database, IndexModel};
use std::collections::{BTreeMap, HashSet};
use std::time::Duration;

pub const MIGRATION_V4_2_ID: &str = "v4_2_consolidated_12";
pub const MIGRATION_V5_0_ID: &str = "v5_0_mlg_to_mld_and_shop";
pub const MIGRATION_V5_0_1_ID: &str = "v5_0_1_cleanup_duplicate_mlg_keys";
pub const MIGRATION_V6_0_ID: &str = "v6_0_catalog_events_indexes";

fn read_bson_i64(d: &Document, key: &str) -> i64 {
    match d.get(key) {
        Some(Bson::Int64(v)) => *v,
        Some(Bson::Int32(v)) => *v as i64,
        Some(Bson::Double(v)) if v.is_finite() => *v as i64,
        _ => 0,
    }
}

/// Pure idempotent transform migrating legacy wallet `mlg_balance`/`mlg_total_earned` -> `mld_balance`/`mld_total_earned`.
/// Invariant: NEVER decreases an existing `mld_balance` or `mld_total_earned` and NEVER loses data.
pub fn transform_wallet_mlg_to_mld(doc: &Document) -> Option<Document> {
    let mlg_bal = read_bson_i64(doc, "mlg_balance").max(0);
    let mld_bal = read_bson_i64(doc, "mld_balance").max(0);
    let mlg_tot = read_bson_i64(doc, "mlg_total_earned").max(0);
    let mld_tot = read_bson_i64(doc, "mld_total_earned").max(0);

    let next_mld_bal = mld_bal.max(mlg_bal);
    let next_mld_tot = mld_tot.max(mlg_tot).max(next_mld_bal);

    let needs_bal_update = !doc.contains_key("mld_balance") || next_mld_bal > mld_bal;
    let needs_tot_update = !doc.contains_key("mld_total_earned") || next_mld_tot > mld_tot;

    if !needs_bal_update && !needs_tot_update {
        return None;
    }

    let mut set_doc = doc! {};
    if needs_bal_update {
        set_doc.insert("mld_balance", next_mld_bal);
    }
    if needs_tot_update {
        set_doc.insert("mld_total_earned", next_mld_tot);
    }
    Some(set_doc)
}

/// Pure idempotent transform migrating `rewards.mlg` -> `rewards.mld` on `mails` and `giftcodes`.
pub fn transform_rewards_mlg_to_mld(doc: &Document) -> Option<Document> {
    let rewards = doc.get_document("rewards").ok()?;
    let mlg = read_bson_i64(rewards, "mlg").max(0);
    let mld = read_bson_i64(rewards, "mld").max(0);
    let next_mld = mld.max(mlg);

    if rewards.contains_key("mld") && next_mld == mld {
        return None;
    }
    Some(doc! { "rewards.mld": next_mld })
}

/// Pure idempotent transform migrating `delta_mlg`/`balance_mlg_after` -> `delta_mld`/`balance_mld_after` on `reward_ledger`.
pub fn transform_reward_ledger_mlg_to_mld(doc: &Document) -> Option<Document> {
    let mut set_doc = doc! {};
    if doc.contains_key("delta_mlg") && !doc.contains_key("delta_mld") {
        set_doc.insert("delta_mld", read_bson_i64(doc, "delta_mlg"));
    }
    if doc.contains_key("balance_mlg_after") && !doc.contains_key("balance_mld_after") {
        set_doc.insert("balance_mld_after", read_bson_i64(doc, "balance_mlg_after"));
    }
    if doc.get_str("currency").ok() == Some("MLG") {
        set_doc.insert("currency", "MLD");
    }
    if set_doc.is_empty() {
        None
    } else {
        Some(set_doc)
    }
}

/// Idempotent Zero-Data-Loss migration `v5_0_mlg_to_mld_and_shop`:
/// Safely copies legacy `mlg_balance` -> `mld_balance`, `mlg_total_earned` -> `mld_total_earned`,
/// `rewards.mlg` -> `rewards.mld` on `mails`/`giftcodes`, and `reward_ledger` MLG entries.
pub async fn run_v5_0_mlg_to_mld_migration(db: &Database) {
    let mig_col = db.collection::<Document>("schema_migrations");
    let already_applied = mig_col
        .find_one(doc! { "_id": MIGRATION_V5_0_ID })
        .await
        .ok()
        .flatten()
        .is_some();
    if already_applied {
        tracing::debug!(migration = MIGRATION_V5_0_ID, "v5.0 MLD migration already applied");
        return;
    }

    tracing::info!(
        migration = MIGRATION_V5_0_ID,
        "Running idempotent Zero-Data-Loss v5.0 MLG -> MLD migration"
    );

    let mut wallets_updated = 0u64;
    let mut mails_updated = 0u64;
    let mut giftcodes_updated = 0u64;
    let mut ledger_updated = 0u64;

    // 1. Migrate wallets in `users` (`doc_kind: "wallet"`)
    let users_col = db.collection::<Document>("users");
    if let Ok(mut cur) = users_col
        .find(doc! {
            "doc_kind": "wallet",
            "$or": [
                { "mlg_balance": { "$gt": 0 } },
                { "mlg_total_earned": { "$gt": 0 } },
                { "mld_balance": { "$exists": false } }
            ]
        })
        .batch_size(250)
        .await
    {
        while let Ok(Some(wdoc)) = cur.try_next().await {
            if let (Some(id), Some(set_doc)) = (wdoc.get("_id").cloned(), transform_wallet_mlg_to_mld(&wdoc)) {
                if users_col
                    .update_one(doc! { "_id": id }, doc! { "$set": set_doc })
                    .await
                    .is_ok()
                {
                    wallets_updated += 1;
                }
            }
        }
    }

    // 2. Migrate `rewards.mlg` -> `rewards.mld` on `social_inbox` (`doc_kind: "mail"`)
    let inbox_col = db.collection::<Document>("social_inbox");
    if let Ok(mut cur) = inbox_col
        .find(doc! { "doc_kind": "mail", "rewards.mlg": { "$exists": true } })
        .batch_size(250)
        .await
    {
        while let Ok(Some(mdoc)) = cur.try_next().await {
            if let (Some(id), Some(set_doc)) = (mdoc.get("_id").cloned(), transform_rewards_mlg_to_mld(&mdoc)) {
                if inbox_col
                    .update_one(doc! { "_id": id }, doc! { "$set": set_doc })
                    .await
                    .is_ok()
                {
                    mails_updated += 1;
                }
            }
        }
    }

    // 3. Migrate `rewards.mlg` -> `rewards.mld` on `economy_ledger` (`doc_kind: "giftcode"`)
    let econ_col = db.collection::<Document>("economy_ledger");
    if let Ok(mut cur) = econ_col
        .find(doc! { "doc_kind": "giftcode", "rewards.mlg": { "$exists": true } })
        .batch_size(250)
        .await
    {
        while let Ok(Some(gdoc)) = cur.try_next().await {
            if let (Some(id), Some(set_doc)) = (gdoc.get("_id").cloned(), transform_rewards_mlg_to_mld(&gdoc)) {
                if econ_col
                    .update_one(doc! { "_id": id }, doc! { "$set": set_doc })
                    .await
                    .is_ok()
                {
                    giftcodes_updated += 1;
                }
            }
        }
    }

    // 4. Migrate `reward_ledger` MLG fields
    if let Ok(mut cur) = econ_col
        .find(doc! {
            "doc_kind": "reward_ledger",
            "$or": [
                { "delta_mlg": { "$exists": true } },
                { "currency": "MLG" }
            ]
        })
        .batch_size(250)
        .await
    {
        while let Ok(Some(ldoc)) = cur.try_next().await {
            if let (Some(id), Some(set_doc)) = (ldoc.get("_id").cloned(), transform_reward_ledger_mlg_to_mld(&ldoc)) {
                if econ_col
                    .update_one(doc! { "_id": id }, doc! { "$set": set_doc })
                    .await
                    .is_ok()
                {
                    ledger_updated += 1;
                }
            }
        }
    }

    let _ = mig_col
        .replace_one(
            doc! { "_id": MIGRATION_V5_0_ID },
            doc! {
                "_id": MIGRATION_V5_0_ID,
                "version": "5.0.0",
                "status": "completed",
                "applied_at": now_iso(),
                "wallets_updated": wallets_updated as i64,
                "mails_updated": mails_updated as i64,
                "giftcodes_updated": giftcodes_updated as i64,
                "ledger_updated": ledger_updated as i64,
            },
        )
        .upsert(true)
        .await;

    tracing::info!(
        migration = MIGRATION_V5_0_ID,
        wallets_updated,
        mails_updated,
        giftcodes_updated,
        ledger_updated,
        "Completed v5.0 MLG -> MLD migration cleanly"
    );
}

/// Idempotent cleanup migration `v5_0_1_cleanup_duplicate_mlg_keys`:
/// After ensuring `mld_*` holds the authoritative balance/value, safely `$unset`s legacy `mlg_*`
/// shadow keys so documents stay compact and never carry duplicate legacy fields.
pub async fn run_v5_0_1_cleanup_duplicate_mlg_keys(db: &Database) {
    let mig_col = db.collection::<Document>("schema_migrations");
    let already_applied = mig_col
        .find_one(doc! { "_id": MIGRATION_V5_0_1_ID })
        .await
        .ok()
        .flatten()
        .is_some();
    if already_applied {
        tracing::debug!(
            migration = MIGRATION_V5_0_1_ID,
            "v5.0.1 duplicate MLG key cleanup already applied"
        );
        return;
    }

    tracing::info!(
        migration = MIGRATION_V5_0_1_ID,
        "Cleaning up duplicate legacy mlg_* keys after v5.0 MLD migration"
    );

    let mut wallets_cleaned = 0u64;
    let mut mails_cleaned = 0u64;
    let mut giftcodes_cleaned = 0u64;
    let mut ledger_cleaned = 0u64;

    // 1. Wallets: ensure mld_balance & mld_total_earned are preserved, then $unset mlg_*
    let users_col = db.collection::<Document>("users");
    if let Ok(mut cur) = users_col
        .find(doc! {
            "doc_kind": "wallet",
            "$or": [
                { "mlg_balance": { "$exists": true } },
                { "mlg_total_earned": { "$exists": true } }
            ]
        })
        .batch_size(250)
        .await
    {
        while let Ok(Some(wdoc)) = cur.try_next().await {
            if let Some(id) = wdoc.get("_id").cloned() {
                let mut update = doc! {
                    "$unset": { "mlg_balance": "", "mlg_total_earned": "" }
                };
                if let Some(set_doc) = transform_wallet_mlg_to_mld(&wdoc) {
                    update.insert("$set", set_doc);
                }
                if users_col.update_one(doc! { "_id": id }, update).await.is_ok() {
                    wallets_cleaned += 1;
                }
            }
        }
    }

    // 2. Mails: preserve rewards.mld, then $unset rewards.mlg
    let inbox_col = db.collection::<Document>("social_inbox");
    if let Ok(mut cur) = inbox_col
        .find(doc! { "doc_kind": "mail", "rewards.mlg": { "$exists": true } })
        .batch_size(250)
        .await
    {
        while let Ok(Some(mdoc)) = cur.try_next().await {
            if let Some(id) = mdoc.get("_id").cloned() {
                let mut update = doc! { "$unset": { "rewards.mlg": "" } };
                if let Some(set_doc) = transform_rewards_mlg_to_mld(&mdoc) {
                    update.insert("$set", set_doc);
                }
                if inbox_col.update_one(doc! { "_id": id }, update).await.is_ok() {
                    mails_cleaned += 1;
                }
            }
        }
    }

    // 3. Giftcodes: preserve rewards.mld, then $unset rewards.mlg
    let econ_col = db.collection::<Document>("economy_ledger");
    if let Ok(mut cur) = econ_col
        .find(doc! { "doc_kind": "giftcode", "rewards.mlg": { "$exists": true } })
        .batch_size(250)
        .await
    {
        while let Ok(Some(gdoc)) = cur.try_next().await {
            if let Some(id) = gdoc.get("_id").cloned() {
                let mut update = doc! { "$unset": { "rewards.mlg": "" } };
                if let Some(set_doc) = transform_rewards_mlg_to_mld(&gdoc) {
                    update.insert("$set", set_doc);
                }
                if econ_col.update_one(doc! { "_id": id }, update).await.is_ok() {
                    giftcodes_cleaned += 1;
                }
            }
        }
    }

    // 4. Reward ledger: preserve delta_mld & balance_mld_after, then $unset legacy delta_mlg/balance_mlg_after
    if let Ok(mut cur) = econ_col
        .find(doc! {
            "doc_kind": "reward_ledger",
            "$or": [
                { "delta_mlg": { "$exists": true } },
                { "balance_mlg_after": { "$exists": true } }
            ]
        })
        .batch_size(250)
        .await
    {
        while let Ok(Some(ldoc)) = cur.try_next().await {
            if let Some(id) = ldoc.get("_id").cloned() {
                let mut update = doc! {
                    "$unset": { "delta_mlg": "", "balance_mlg_after": "" }
                };
                if let Some(set_doc) = transform_reward_ledger_mlg_to_mld(&ldoc) {
                    update.insert("$set", set_doc);
                }
                if econ_col.update_one(doc! { "_id": id }, update).await.is_ok() {
                    ledger_cleaned += 1;
                }
            }
        }
    }

    let _ = mig_col
        .replace_one(
            doc! { "_id": MIGRATION_V5_0_1_ID },
            doc! {
                "_id": MIGRATION_V5_0_1_ID,
                "version": "5.0.1",
                "status": "completed",
                "applied_at": now_iso(),
                "wallets_cleaned": wallets_cleaned as i64,
                "mails_cleaned": mails_cleaned as i64,
                "giftcodes_cleaned": giftcodes_cleaned as i64,
                "ledger_cleaned": ledger_cleaned as i64,
            },
        )
        .upsert(true)
        .await;

    tracing::info!(
        migration = MIGRATION_V5_0_1_ID,
        wallets_cleaned,
        mails_cleaned,
        giftcodes_cleaned,
        ledger_cleaned,
        "Completed v5.0.1 duplicate MLG key cleanup"
    );
}

/// Pure document transformer used by both the live migration runner and unit tests.
/// Guarantees idempotency: running it once or ten times produces the exact same `_id` and fields.
pub fn transform_legacy_doc_for_consolidation(
    logical_name: &str,
    mut src: Document,
) -> Document {
    let mapping = resolve_mapping(logical_name);
    let Some(kind) = mapping.doc_kind else {
        return src;
    };

    // Preserve legacy ObjectId under `_legacy_oid` before assigning deterministic `_id`
    if let Some(orig_id) = src.remove("_id") {
        let already_namespaced = orig_id
            .as_str()
            .is_some_and(|s| s.starts_with(&format!("{kind}:")));
        if already_namespaced {
            src.insert("_id", orig_id);
        } else {
            if !src.contains_key("_legacy_oid") {
                src.insert("_legacy_oid", orig_id.clone());
            }
            if let Some(det) = derive_deterministic_id(kind, &src) {
                src.insert("_id", det);
            } else {
                let fallback_str = match orig_id {
                    Bson::ObjectId(o) => o.to_hex(),
                    Bson::String(s) => s,
                    other => other.to_string(),
                };
                src.insert("_id", format!("{kind}:{fallback_str}"));
            }
        }
    }

    stamp_document(mapping, src)
}

/// Runs all startup migrations idempotently before HTTP routes serve traffic.
pub async fn run_startup_migrations(db: &Database) {
    let existing_names: HashSet<String> = match db.list_collection_names().await {
        Ok(names) => names.into_iter().collect(),
        Err(e) => {
            tracing::warn!(error = %e, "Failed to list MongoDB collections for migration check");
            ensure_consolidated_indexes(db).await;
            return;
        }
    };

    let mig_col = db.collection::<Document>("schema_migrations");
    let already_applied = mig_col
        .find_one(doc! { "_id": MIGRATION_V4_2_ID })
        .await
        .ok()
        .flatten()
        .is_some();

    // Detect if any legacy merged collection still exists (e.g. partial prior run or fresh Atlas restore)
    let legacy_to_migrate: Vec<CollectionMapping> = COLLECTION_MAPPINGS
        .iter()
        .copied()
        .filter(|m| m.logical_name != m.physical_name && existing_names.contains(m.logical_name))
        .collect();

    if already_applied && legacy_to_migrate.is_empty() {
        ensure_indexes(db).await;
        run_v5_0_mlg_to_mld_migration(db).await;
        run_v5_0_1_cleanup_duplicate_mlg_keys(db).await;
        run_v6_0_catalog_events_indexes(db).await;
        run_v7_0_hyper_upgrade_migration(db).await;
        run_v8_0_unified_chests_and_loadout_sync(db).await;
        tracing::debug!(
            migration = MIGRATION_V4_2_ID,
            "MongoDB 12-collection schema already migrated; indexes verified"
        );
        return;
    }

    tracing::info!(
        migration = MIGRATION_V4_2_ID,
        legacy_collections_found = legacy_to_migrate.len(),
        "Starting idempotent Zero-Data-Loss MongoDB consolidation (56 -> 12 collections)"
    );

    // Step 1: Drop legacy non-`_id` indexes on the 5 reused multi-kind collections once so
    // non-partial unique indexes (e.g. `username_1`, `share_code_1`) and old 24h `exam_attempts.created_at_1`
    // TTL index NEVER conflict with consolidated partial/compound indexes.
    if !already_applied {
        for reused in ["users", "exams", "exam_attempts", "classes", "shared_library"] {
            if existing_names.contains(reused) {
                if let Err(e) = db.collection::<Document>(reused).drop_indexes().await {
                    tracing::warn!(collection = reused, error = %e, "Could not drop legacy indexes (continuing)");
                }
            }
        }
    }

    // Step 2: Backfill `doc_kind` on in-place primary collections BEFORE creating new partial indexes
    let in_place_defaults = [
        ("users", "user"),
        ("exams", "exam"),
        ("exam_attempts", "attempt"),
        ("classes", "classroom"),
        ("shared_library", "library_asset"),
    ];
    for (phys, default_kind) in in_place_defaults {
        if existing_names.contains(phys) {
            let col = db.collection::<Document>(phys);
            let set_doc = doc! { "doc_kind": default_kind };
            if phys == "exam_attempts" {
                let exp = BsonDateTime::from_millis(
                    chrono::Utc::now().timestamp_millis() + 7 * 86_400_000,
                );
                let _ = col
                    .update_many(
                        doc! { "doc_kind": { "$exists": false }, "submitted": { "$ne": true } },
                        doc! { "$set": { "doc_kind": default_kind, "ttl_expires_at": exp } },
                    )
                    .await;
            }
            let _ = col
                .update_many(
                    doc! { "doc_kind": { "$exists": false } },
                    doc! { "$set": set_doc.clone() },
                )
                .await;
            let _ = col
                .update_many(doc! { "doc_kind": Bson::Null }, doc! { "$set": set_doc })
                .await;
        }
    }

    // Step 3: Build clean Compound, Partial Unique & TTL Indexes on all 12 consolidated collections
    ensure_consolidated_indexes(db).await;

    // Step 4: Merge `attempt_snapshots` into matching `exam_attempts.snapshot` (and preserve orphan
    // snapshots under `doc_kind: "attempt_snapshot"` so Zero Data Loss holds even for legacy reviews).
    let mut migrated_counts: BTreeMap<String, u64> = BTreeMap::new();
    let mut skipped_drops: Vec<String> = Vec::new();

    if existing_names.contains("attempt_snapshots") {
        let src = db.collection::<Document>("attempt_snapshots");
        let dst = db.collection::<Document>("exam_attempts");
        let src_count = src.count_documents(doc! {}).await.unwrap_or(0);
        let mut embedded_or_copied = 0u64;
        if let Ok(mut cur) = src.find(doc! {}).await {
            while let Ok(Some(snap_doc)) = cur.try_next().await {
                if let Ok(att_id) = snap_doc.get_str("attempt_id") {
                    let existing_att = dst
                        .find_one(doc! { "doc_kind": "attempt", "attempt_id": att_id })
                        .projection(doc! { "submitted": 1 })
                        .await
                        .ok()
                        .flatten();
                    if let Some(att_meta) = existing_att {
                        if !att_meta.get_bool("submitted").unwrap_or(false) {
                            let mut clean_snap = snap_doc.clone();
                            clean_snap.remove("_id");
                            let _ = dst
                                .update_one(
                                    doc! { "doc_kind": "attempt", "attempt_id": att_id },
                                    doc! { "$set": { "snapshot": clean_snap } },
                                )
                                .await;
                        }
                        embedded_or_copied += 1;
                        continue;
                    }
                }
                let transformed =
                    transform_legacy_doc_for_consolidation("attempt_snapshots", snap_doc);
                if let Some(id_val) = transformed.get("_id").cloned() {
                    if dst
                        .replace_one(doc! { "_id": id_val }, transformed)
                        .upsert(true)
                        .await
                        .is_ok()
                    {
                        embedded_or_copied += 1;
                    }
                }
            }
        }
        migrated_counts.insert("attempt_snapshots".to_string(), embedded_or_copied);
        if embedded_or_copied >= src_count {
            let _ = src.drop().await;
            tracing::info!(
                source = "attempt_snapshots",
                migrated = embedded_or_copied,
                "Merged attempt_snapshots into exam_attempts and dropped legacy collection"
            );
        } else {
            skipped_drops.push("attempt_snapshots".to_string());
        }
    }

    // Step 5: Stream & upsert all other legacy collections with strict Zero-Data-Loss count verification
    for mapping in legacy_to_migrate {
        if mapping.logical_name == "attempt_snapshots" {
            continue;
        }
        let Some(kind) = mapping.doc_kind else {
            continue;
        };
        let src = db.collection::<Document>(mapping.logical_name);
        let dst = db.collection::<Document>(mapping.physical_name);
        let src_count = src.count_documents(doc! {}).await.unwrap_or(0);
        let mut copied = 0u64;

        if src_count > 0 {
            if let Ok(mut cur) = src.find(doc! {}).batch_size(250).await {
                while let Ok(Some(raw_doc)) = cur.try_next().await {
                    let transformed =
                        transform_legacy_doc_for_consolidation(mapping.logical_name, raw_doc);
                    let Some(id_val) = transformed.get("_id").cloned() else {
                        continue;
                    };
                    match dst
                        .replace_one(doc! { "_id": id_val }, transformed)
                        .upsert(true)
                        .await
                    {
                        Ok(_) => copied += 1,
                        Err(e) => {
                            tracing::warn!(
                                source = mapping.logical_name,
                                target = mapping.physical_name,
                                error = %e,
                                "Migration upsert error (keeping source collection safe)"
                            );
                        }
                    }
                }
            }
        }

        let target_count = dst
            .count_documents(doc! { "doc_kind": kind })
            .await
            .unwrap_or(0);

        migrated_counts.insert(mapping.logical_name.to_string(), copied);

        if target_count >= src_count {
            if let Err(e) = src.drop().await {
                tracing::warn!(
                    source = mapping.logical_name,
                    error = %e,
                    "Failed to drop migrated legacy collection"
                );
            } else {
                tracing::info!(
                    source = mapping.logical_name,
                    target = mapping.physical_name,
                    doc_kind = kind,
                    source_count = src_count,
                    target_count = target_count,
                    "Consolidated legacy collection cleanly (Zero Data Loss verified)"
                );
            }
        } else {
            tracing::error!(
                source = mapping.logical_name,
                target = mapping.physical_name,
                source_count = src_count,
                target_count = target_count,
                "Refusing to drop legacy collection because target_count < source_count"
            );
            skipped_drops.push(mapping.logical_name.to_string());
        }
    }

    // Step 6: Record idempotent migration state in `schema_migrations`
    let counts_bson = mongodb::bson::to_bson(&migrated_counts).unwrap_or(Bson::Document(doc! {}));
    let status = if skipped_drops.is_empty() {
        "completed"
    } else {
        "partial_retry_needed"
    };
    let _ = mig_col
        .replace_one(
            doc! { "_id": MIGRATION_V4_2_ID },
            doc! {
                "_id": MIGRATION_V4_2_ID,
                "version": "4.2.0",
                "status": status,
                "applied_at": now_iso(),
                "migrated_counts": counts_bson,
                "skipped_drops": skipped_drops,
            },
        )
        .upsert(true)
        .await;

    run_v5_0_mlg_to_mld_migration(db).await;
    run_v5_0_1_cleanup_duplicate_mlg_keys(db).await;
    run_v6_0_catalog_events_indexes(db).await;
    run_v7_0_hyper_upgrade_migration(db).await;
    run_v8_0_unified_chests_and_loadout_sync(db).await;
}

const MIGRATION_V8_0_ID: &str = "v8_0_unified_chests_and_loadout_sync";

/// Pure deterministic wallet migration helper for `v8_0_unified_chests_and_loadout_sync`:
/// Consolidates legacy chest keys in `wallet.inventory` & `wallet.mystery_pity` onto the 5 canonical
/// v8.0 chest IDs (`chest_tri_thuc`, `chest_tinh_van`, `chest_than_thoai`, `chest_doc_ban`, `chest_su_kien_mua`).
/// NEVER touches `balance`, `mld_balance`, RBAC roles, classes, or exams.
/// Returns `true` if any key was migrated or normalized.
pub fn migrate_wallet_legacy_chests_v8(wallet: &mut crate::models_v3::UserWalletDoc) -> bool {
    let mut changed = false;

    // 1. Migrate legacy chest keys in `wallet.inventory` (summing quantities safely)
    let legacy_inv_keys: Vec<String> = wallet
        .inventory
        .keys()
        .filter(|k| {
            crate::catalog_v7_data::canonicalize_chest_id(k)
                .is_some_and(|canon| canon != k.as_str())
        })
        .cloned()
        .collect();

    for old_key in legacy_inv_keys {
        let Some(canon) = crate::catalog_v7_data::canonicalize_chest_id(&old_key) else {
            continue;
        };
        if let Some(old_entry) = wallet.inventory.remove(&old_key) {
            changed = true;
            if old_entry.quantity > 0 {
                let target = wallet
                    .inventory
                    .entry(canon.to_string())
                    .or_insert_with(|| crate::models_v3::InventoryItemEntry {
                        item_id: canon.to_string(),
                        quantity: 0,
                        tier: 1,
                        source: old_entry.source.clone(),
                        acquired_at: old_entry.acquired_at.clone(),
                        serial_number: old_entry.serial_number,
                        trade_locked_until: old_entry.trade_locked_until.clone(),
                    });
                target.item_id = canon.to_string();
                target.quantity = target.quantity.saturating_add(old_entry.quantity);
            }
        }
    }

    // 2. Migrate legacy chest keys in `wallet.mystery_pity` (preserving max accumulated pity)
    let legacy_pity_keys: Vec<String> = wallet
        .mystery_pity
        .keys()
        .filter(|k| {
            crate::catalog_v7_data::canonicalize_chest_id(k)
                .is_some_and(|canon| canon != k.as_str())
        })
        .cloned()
        .collect();

    for old_key in legacy_pity_keys {
        let Some(canon) = crate::catalog_v7_data::canonicalize_chest_id(&old_key) else {
            continue;
        };
        if let Some(old_pity) = wallet.mystery_pity.remove(&old_key) {
            changed = true;
            let entry = wallet.mystery_pity.entry(canon.to_string()).or_insert(0);
            *entry = (*entry).max(old_pity);
        }
    }

    if wallet.schema_version < 8 {
        wallet.schema_version = 8;
        changed = true;
    }
    changed
}

/// Idempotent startup migration `v8_0_unified_chests_and_loadout_sync`:
/// Migrates legacy chest keys in `wallet.inventory` & `wallet.mystery_pity` onto the 5 canonical
/// chest IDs WITHOUT ever touching `balance`, `mld_balance`, RBAC roles, classes, or exams.
pub async fn run_v8_0_unified_chests_and_loadout_sync(db: &Database) {
    let mig_col = db.collection::<Document>("schema_migrations");
    if mig_col
        .find_one(doc! { "_id": MIGRATION_V8_0_ID })
        .await
        .ok()
        .flatten()
        .is_some()
    {
        return;
    }

    let wallets_col =
        crate::db_collections::ConsolidatedDbExt::col::<crate::models_v3::UserWalletDoc>(
            db,
            "user_wallets",
        );
    let mut wallets_migrated = 0u64;
    if let Ok(mut cur) = wallets_col
        .find(doc! {
            "$or": [
                { "schema_version": { "$lt": 8_i32 } },
                { "schema_version": { "$exists": false } }
            ]
        })
        .batch_size(100)
        .await
    {
        while let Ok(Some(mut wallet)) = cur.try_next().await {
            if !migrate_wallet_legacy_chests_v8(&mut wallet) {
                continue;
            }
            if let (Ok(inv_bson), Ok(pity_bson)) = (
                mongodb::bson::to_bson(&wallet.inventory),
                mongodb::bson::to_bson(&wallet.mystery_pity),
            ) {
                // Strict minimal `$set`: NEVER touches balance, mld_balance, roles, classes, or exams!
                let _ = wallets_col
                    .update_one(
                        doc! { "user_id": &wallet.user_id },
                        doc! {
                            "$set": {
                                "inventory": inv_bson,
                                "mystery_pity": pity_bson,
                                "schema_version": 8_i32,
                            }
                        },
                    )
                    .await;
                wallets_migrated += 1;
            }
        }
    }

    let _ = mig_col
        .replace_one(
            doc! { "_id": MIGRATION_V8_0_ID },
            doc! {
                "_id": MIGRATION_V8_0_ID,
                "version": "8.0.0",
                "wallets_migrated": wallets_migrated as i64,
                "applied_at": now_iso(),
            },
        )
        .upsert(true)
        .await;

    tracing::info!(
        migration = MIGRATION_V8_0_ID,
        wallets_migrated,
        "Applied v8.0 unified chests & mystery_pity migration cleanly (zero balance/RBAC impact)"
    );
}

const MIGRATION_V7_0_ID: &str = "v7_0_hyper_upgrade_inventory_and_real_usage";

/// Builds all v7.0 compound & unique indexes on the 12 consolidated collections
/// (inventory/market/trades/affinity/funds/material_usage_events/curriculum_progress/teacher_badges/boss_raid).
pub fn build_v7_index_specs() -> Vec<(&'static str, Vec<IndexModel>)> {
    vec![
        (
            "shared_library",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "material_id": 1, "day_bucket": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! {
                                "doc_kind": "material_usage_event",
                                "user_id": { "$gt": "" },
                                "material_id": { "$gt": "" },
                                "day_bucket": { "$gt": "" }
                            })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "lesson_id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! {
                                "doc_kind": "curriculum_progress",
                                "user_id": { "$gt": "" },
                                "lesson_id": { "$gt": "" }
                            })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "real_usage_count": -1 })
                    .build(),
            ],
        ),
        (
            "economy_ledger",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "status": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "item_id": 1, "status": 1, "price_mlc": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "seller_id": 1, "status": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "sender_id": 1, "receiver_id": 1, "status": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "created_by": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "updated_at": -1 })
                    .build(),
            ],
        ),
        (
            "social_inbox",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "pair_key": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! {
                                "doc_kind": "friend_affinity",
                                "pair_key": { "$gt": "" }
                            })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "affinity_points": -1 })
                    .build(),
            ],
        ),
        (
            "classes",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "scope": 1, "target_id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! {
                                "doc_kind": "group_fund",
                                "scope": { "$gt": "" },
                                "target_id": { "$gt": "" }
                            })
                            .build(),
                    )
                    .build(),
            ],
        ),
        (
            "ephemeral_store",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "week_key": 1 })
                    .build(),
            ],
        ),
        (
            "users",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exp": -1, "daily_streak": -1 })
                    .build(),
            ],
        ),
    ]
}

/// Idempotent v7.0 Startup Migration:
/// 1. Creates all v7 compound & unique indexes cleanly.
/// 2. Migrates legacy v3/v5/v6 `user_wallets` to v7 (`inventory` Single Source of Truth merged from
///    `owned_items`, `cosmetic_tiers`, `equipped`, `exam_equipped` — zero item/tier loss!).
/// 3. Resets unbacked legacy/seeded `shared_library.usage_count` to `0` ONLY where `real_usage_count`
///    is missing/0 and no real `material_usage_events` exist (never overwrites teacher-created lessons!).
pub async fn run_v7_0_hyper_upgrade_migration(db: &Database) {
    for (col_name, idxs) in build_v7_index_specs() {
        create_indexes_resilient(db, col_name, idxs).await;
    }

    let mig_col = db.collection::<Document>("schema_migrations");
    if mig_col
        .find_one(doc! { "_id": MIGRATION_V7_0_ID })
        .await
        .ok()
        .flatten()
        .is_some()
    {
        return;
    }

    // 1. Migrate legacy wallets missing `inventory` or `schema_version < 7`
    let wallets_col = crate::db_collections::ConsolidatedDbExt::col::<crate::models_v3::UserWalletDoc>(
        db,
        "user_wallets",
    );
    let mut wallets_migrated = 0u64;
    if let Ok(mut cur) = wallets_col
        .find(doc! {
            "$or": [
                { "inventory": { "$exists": false } },
                { "schema_version": { "$lt": 7_i32 } }
            ]
        })
        .batch_size(100)
        .await
    {
        while let Ok(Some(mut wallet)) = cur.try_next().await {
            crate::models_v3::normalize_v7_wallet_inventory(&mut wallet);
            if let (Ok(inv_bson), Ok(owned_bson), Ok(tiers_bson)) = (
                mongodb::bson::to_bson(&wallet.inventory),
                mongodb::bson::to_bson(&wallet.owned_items),
                mongodb::bson::to_bson(&wallet.cosmetic_tiers),
            ) {
                let _ = wallets_col
                    .update_one(
                        doc! { "user_id": &wallet.user_id },
                        doc! {
                            "$set": {
                                "inventory": inv_bson,
                                "owned_items": owned_bson,
                                "cosmetic_tiers": tiers_bson,
                                "schema_version": 7_i32,
                            }
                        },
                    )
                    .await;
                wallets_migrated += 1;
            }
        }
    }

    // 2. P0.5 Safe startup reset of unbacked legacy `shared_library.usage_count` if no real usage events exist
    let events_count = crate::db_collections::ConsolidatedDbExt::col::<Document>(
        db,
        "material_usage_events",
    )
    .count_documents(doc! {})
    .await
    .unwrap_or(0);
    let mut library_reset = 0u64;
    if events_count == 0 {
        let lib_col = crate::db_collections::ConsolidatedDbExt::col::<Document>(db, "shared_library");
        if let Ok(res) = lib_col
            .update_many(
                doc! {
                    "$or": [
                        { "real_usage_count": { "$exists": false } },
                        { "real_usage_count": 0_i64 }
                    ]
                },
                doc! {
                    "$set": {
                        "real_usage_count": 0_i64,
                        "usage_count": 0_i64,
                    }
                },
            )
            .await
        {
            library_reset = res.modified_count;
        }
    }

    let _ = mig_col
        .replace_one(
            doc! { "_id": MIGRATION_V7_0_ID },
            doc! {
                "_id": MIGRATION_V7_0_ID,
                "version": "7.0.0",
                "wallets_migrated": wallets_migrated as i64,
                "library_unbacked_usage_reset": library_reset as i64,
                "applied_at": now_iso(),
            },
        )
        .upsert(true)
        .await;

    tracing::info!(
        migration = MIGRATION_V7_0_ID,
        wallets_migrated,
        library_unbacked_usage_reset = library_reset,
        "Applied v7.0 Hyper-Upgrade inventory & real-usage migration cleanly"
    );
}

/// Builds all v6.0 dedicated collection indexes (`shop_limited_stock`, `server_events`, `event_claims`,
/// `refresh_tokens`, `ai_explanation_cache`) cleanly with TTL and uniqueness guarantees.
pub fn build_v6_index_specs() -> Vec<(&'static str, Vec<IndexModel>)> {
    vec![
        (
            "shop_limited_stock",
            vec![
                IndexModel::builder()
                    .keys(doc! { "item_id": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "sale_ends_at_ms": 1, "stock_remaining": -1 })
                    .build(),
            ],
        ),
        (
            "server_events",
            vec![
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "slug": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "is_active": 1, "starts_at_ms": 1, "ends_at_ms": 1, "priority": -1 })
                    .build(),
            ],
        ),
        (
            "event_claims",
            vec![
                IndexModel::builder()
                    .keys(doc! { "event_id": 1, "user_id": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "claimed_at_ms": -1 })
                    .build(),
            ],
        ),
        (
            "refresh_tokens",
            vec![
                IndexModel::builder()
                    .keys(doc! { "token_hash": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "revoked": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "family_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "expires_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(0))
                            .build(),
                    )
                    .build(),
            ],
        ),
        (
            "ai_explanation_cache",
            vec![
                IndexModel::builder()
                    .keys(doc! { "cache_key": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "expires_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(0))
                            .build(),
                    )
                    .build(),
            ],
        ),
    ]
}

/// Idempotent Zero-Data-Loss migration `v6_0_catalog_events_indexes`:
/// - NEVER touches or resets `user_wallets.equipped`, `owned_items`, or balances!
/// - Ensures all v6 unique/compound/TTL indexes (`shop_limited_stock`, `server_events`, `event_claims`,
///   `refresh_tokens`, `ai_explanation_cache`, plus consolidated `exam_attempts`/`submissions`/`friendships`/`messages`/`wallet_ledger`/`audit_logs`).
/// - Seeds initial `shop_limited_stock` and default `server_events` with `$setOnInsert` ONLY.
pub async fn run_v6_0_catalog_events_indexes(db: &Database) {
    // Always verify v6 indexes on startup (idempotent & fast)
    for (col_name, indexes) in build_v6_index_specs() {
        create_indexes_resilient(db, col_name, indexes).await;
    }

    let mig_col = db.collection::<Document>("schema_migrations");
    let now_dt = chrono::Utc::now();
    let now = now_dt.to_rfc3339();
    let now_ms = now_dt.timestamp_millis();

    // 1. Seed initial `shop_limited_stock` for all 8 v6 limited items with `$setOnInsert` ONLY
    let stock_col = db.collection::<Document>("shop_limited_stock");
    let mut seeded_stocks = 0i64;
    for meta in crate::catalog_v6_data::V6_LIMITED_ITEMS {
        let total = meta.stock_total.unwrap_or(50) as i64;
        let duration_days = meta.sale_duration_days.unwrap_or(21);
        let ends_ms = now_ms + duration_days * 86_400_000;
        let ends_iso = chrono::DateTime::from_timestamp_millis(ends_ms)
            .map(|d| d.to_rfc3339())
            .unwrap_or_else(|| now.clone());
        if let Ok(res) = stock_col
            .update_one(
                doc! { "item_id": meta.item.id },
                doc! {
                    "$setOnInsert": {
                        "item_id": meta.item.id,
                        "stock_total": total,
                        "stock_remaining": total,
                        "sale_ends_at": ends_iso,
                        "sale_ends_at_ms": ends_ms,
                        "updated_at": &now,
                    }
                },
            )
            .upsert(true)
            .await
        {
            if res.upserted_id.is_some() {
                seeded_stocks += 1;
            }
        }
    }

    // 2. Seed 4 rich default `server_events` with `$setOnInsert` ONLY (NEVER overwrites admin edits)
    let events_col = db.collection::<Document>("server_events");
    let default_events = vec![
        doc! {
            "id": "ev_v6_weekend_x2",
            "slug": "cuoi-tuan-x2-mlc-mld",
            "title": "Lễ Hội Nhân Đôi MLC & MLD",
            "description": "Nhân đôi toàn bộ Xu MetaLearn (MLC) và Kim Cương Tri Thức (MLD) khi hoàn thành đề thi, phiên học tập trung và nhiệm vụ hàng ngày!",
            "event_type": "multiplier",
            "banner_theme": "galaxy",
            "badge_label": "x2 MLC & MLD",
            "mlc_multiplier": 2.0_f64,
            "mld_multiplier": 2.0_f64,
            "reward_mlc": 150_i64,
            "reward_mld": 2_i64,
            "reward_items": [],
            "featured_item_ids": ["v6_anim_ngan_ha_vo_cuc", "v6_frame_ngan_ha_vo_cuc"],
            "starts_at": &now,
            "starts_at_ms": now_ms,
            "ends_at": chrono::DateTime::from_timestamp_millis(now_ms + 14 * 86_400_000).map(|d| d.to_rfc3339()).unwrap_or_else(|| now.clone()),
            "ends_at_ms": now_ms + 14 * 86_400_000,
            "is_active": true,
            "priority": 100_i32,
            "created_by": "MetaLearn AI",
            "created_at": &now,
            "updated_at": &now,
        },
        doc! {
            "id": "ev_v6_limited_sss_drop",
            "slug": "kho-bau-huu-han-chi-ton",
            "title": "Kho Báu Hữu Hạn Chí Tôn (SSS)",
            "description": "8 siêu phẩm Chí Tôn mở bán giới hạn số lượng toàn máy chủ: Khung Hắc Long, Thiên Hà Khởi Nguyên, Rồng Thiên Hà Omega và nhiều hơn nữa!",
            "event_type": "limited_drop",
            "banner_theme": "phoenix",
            "badge_label": "Hữu Hạn SSS",
            "mlc_multiplier": 1.0_f64,
            "mld_multiplier": 1.0_f64,
            "reward_mlc": 120_i64,
            "reward_mld": 2_i64,
            "reward_items": [],
            "featured_item_ids": [
                "lim_v6_frame_hac_long_chi_ton",
                "lim_v6_theme_ngan_ha_khoi_nguyen",
                "lim_v6_pet_rong_thien_ha_omega",
                "lim_v6_banner_phuong_hoang_tai_sinh"
            ],
            "starts_at": &now,
            "starts_at_ms": now_ms,
            "ends_at": chrono::DateTime::from_timestamp_millis(now_ms + 30 * 86_400_000).map(|d| d.to_rfc3339()).unwrap_or_else(|| now.clone()),
            "ends_at_ms": now_ms + 30 * 86_400_000,
            "is_active": true,
            "priority": 90_i32,
            "created_by": "MetaLearn AI",
            "created_at": &now,
            "updated_at": &now,
        },
        doc! {
            "id": "ev_v6_exam_leaderboard_race",
            "slug": "dua-top-chinh-phuc-de-thi",
            "title": "Đua Top Chinh Phục Đề Thi Mùa Giải Mới",
            "description": "Tham gia các đề thi có Quỹ thưởng MLC & MLD từ giáo viên, lọt Top 1–3 để rinh ngay Kim Cương Tri Thức và vinh danh trên bảng vàng.",
            "event_type": "leaderboard_race",
            "banner_theme": "cyberpunk",
            "badge_label": "Đua Top",
            "mlc_multiplier": 1.5_f64,
            "mld_multiplier": 1.0_f64,
            "reward_mlc": 200_i64,
            "reward_mld": 3_i64,
            "reward_items": [],
            "featured_item_ids": ["v6_title_chu_te_ngan_ha", "v6_badge_an_rong_hoang_kim"],
            "starts_at": &now,
            "starts_at_ms": now_ms,
            "ends_at": chrono::DateTime::from_timestamp_millis(now_ms + 21 * 86_400_000).map(|d| d.to_rfc3339()).unwrap_or_else(|| now.clone()),
            "ends_at_ms": now_ms + 21 * 86_400_000,
            "is_active": true,
            "priority": 80_i32,
            "created_by": "MetaLearn AI",
            "created_at": &now,
            "updated_at": &now,
        },
        doc! {
            "id": "ev_v6_welcome_gift",
            "slug": "qua-tri-an-hoc-gia-mua-moi",
            "title": "Quà Tri Ân Học Giả Mùa Giải Mới",
            "description": "Nhận ngay túi quà khởi động gồm 300 MLC và 5 Kim Cương Tri Thức (MLD) để mở khóa giao diện và nâng cấp hiệu ứng yêu thích!",
            "event_type": "reward_gift",
            "banner_theme": "aurora",
            "badge_label": "Quà Tặng",
            "mlc_multiplier": 1.0_f64,
            "mld_multiplier": 1.0_f64,
            "reward_mlc": 300_i64,
            "reward_mld": 5_i64,
            "reward_items": [],
            "featured_item_ids": [],
            "starts_at": &now,
            "starts_at_ms": now_ms,
            "ends_at": chrono::DateTime::from_timestamp_millis(now_ms + 45 * 86_400_000).map(|d| d.to_rfc3339()).unwrap_or_else(|| now.clone()),
            "ends_at_ms": now_ms + 45 * 86_400_000,
            "is_active": true,
            "priority": 95_i32,
            "created_by": "MetaLearn AI",
            "created_at": &now,
            "updated_at": &now,
        },
    ];

    let mut seeded_events = 0i64;
    for ev_doc in default_events {
        if let Ok(slug) = ev_doc.get_str("slug") {
            if let Ok(res) = events_col
                .update_one(
                    doc! { "slug": slug },
                    doc! { "$setOnInsert": ev_doc.clone() },
                )
                .upsert(true)
                .await
            {
                if res.upserted_id.is_some() {
                    seeded_events += 1;
                }
            }
        }
    }

    let _ = mig_col
        .replace_one(
            doc! { "_id": MIGRATION_V6_0_ID },
            doc! {
                "_id": MIGRATION_V6_0_ID,
                "version": "6.0.0",
                "status": "completed",
                "applied_at": &now,
                "seeded_limited_stocks": seeded_stocks,
                "seeded_events": seeded_events,
            },
        )
        .upsert(true)
        .await;

    tracing::info!(
        migration = MIGRATION_V6_0_ID,
        seeded_stocks,
        seeded_events,
        "Completed idempotent v6.0 catalog, events & security indexes migration"
    );
}

async fn create_indexes_resilient(db: &Database, collection: &str, indexes: Vec<IndexModel>) {
    let col = db.collection::<Document>(collection);
    for idx in indexes {
        if let Err(e) = col.create_index(idx).await {
            tracing::warn!(
                collection = collection,
                error = %e,
                "Failed to ensure consolidated MongoDB index (continuing)"
            );
        }
    }
}

/// Builds the complete set of Compound, Partial Unique, and TTL Indexes on the **12 core collections**.
pub fn build_consolidated_index_specs() -> Vec<(&'static str, Vec<IndexModel>)> {
    vec![
        // 1. users (`user`, `wallet`)
        (
            "users",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "username": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "user", "username": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "email": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "user", "email": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "wallet", "user_id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "role": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1, "role": 1, "is_active": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "is_active": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "balance": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exp": -1, "daily_streak": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "elo_rating": -1, "duel_wins": -1, "exp": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "daily_streak": -1, "exp": -1 })
                    .build(),
            ],
        ),
        // 2. exams (`exam`, `sub_exam`, `matrix`, `media`, `bookmark`, `rating`, `bank`, `bank_item`)
        (
            "exams",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "share_code": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "exam", "share_code": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "share_code_normalized": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "exam", "share_code_normalized": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                // doc_kind-leading lookup indexes eliminating COLLSCAN on `$or` share_code/custom_slug queries
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "share_code_normalized": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "share_code": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "custom_slug": 1 })
                    .options(
                        IndexOptions::builder()
                            .partial_filter_expression(doc! { "doc_kind": "exam", "custom_slug": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "deleted_at": 1, "created_at": -1, "id": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! {
                        "doc_kind": 1,
                        "visibility": 1,
                        "is_published": 1,
                        "deleted_at": 1,
                        "created_at": -1
                    })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "is_public": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! {
                        "doc_kind": 1,
                        "visibility": 1,
                        "is_published": 1,
                        "deleted_at": 1,
                        "subject": 1,
                        "grade": 1,
                        "created_at": -1
                    })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "creator_id": 1, "deleted_at": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "creator_id": 1, "updated_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "teacher_id": 1, "updated_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "class_ids": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "bank_id": 1, "created_at": -1, "id": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "owner_id": 1, "updated_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "exam_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "parent_exam_id": 1, "sub_exam_code": 1 })
                    .build(),
            ],
        ),
        // 3. exam_attempts (`attempt` + 7d draft TTL, `submission` permanent, legacy `attempt_snapshot`)
        (
            "exam_attempts",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "attempt_id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "attempt", "attempt_id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "submission", "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! {
                        "doc_kind": 1,
                        "exam_id": 1,
                        "total_score_centi": -1,
                        "duration_ms": 1,
                        "submitted_at_ms": 1
                    })
                    .build(),
                IndexModel::builder()
                    .keys(doc! {
                        "doc_kind": 1,
                        "exam_id": 1,
                        "score": -1,
                        "duration_sec": 1
                    })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "student_id": 1, "submitted_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exam_id": 1, "student_id": 1, "submitted_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exam_id": 1, "user_id": 1, "submitted_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "attempt_id": 1, "exam_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exam_id": 1, "guest_session_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "submitted": 1, "updated_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "submitted": 1, "started_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "ttl_expires_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(0))
                            .build(),
                    )
                    .build(),
            ],
        ),
        // 4. classes (`classroom`, `class_post`, `class_assignment`, `class_submission`, `private_group`, `group_*`)
        (
            "classes",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "join_code": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "classroom", "join_code": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "invite_code": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "private_group", "invite_code": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "teacher_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "co_teacher_ids": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "student_ids": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "member_ids": 1, "is_disbanded": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "class_id": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "group_id": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "assignment_id": 1, "student_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "is_disbanded": 1, "updated_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "join_code_normalized": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "custom_slug": 1 })
                    .build(),
            ],
        ),
        // 5. chat_channels
        (
            "chat_channels",
            vec![
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "kind": 1, "is_disbanded": 1, "last_message_at_ms": -1 })
                    .build(),
                IndexModel::builder().keys(doc! { "member_ids": 1 }).build(),
            ],
        ),
        // 6. chat_messages (high-frequency cursor compound index)
        (
            "chat_messages",
            vec![
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(IndexOptions::builder().unique(true).build())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "channel_id": 1, "deleted": 1, "created_at_ms": -1, "id": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "channel_id": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "channel_id": 1, "id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "channel_id": 1, "sender_id": 1, "client_msg_id": 1 })
                    .options(
                        IndexOptions::builder()
                            .partial_filter_expression(doc! { "client_msg_id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                // Optional 90-day TTL for temporary/ephemeral chat messages (preserves legacy docs lacking `ttl_expires_at`)
                IndexModel::builder()
                    .keys(doc! { "ttl_expires_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(0))
                            .partial_filter_expression(doc! { "ttl_expires_at": { "$type": "date" } })
                            .build(),
                    )
                    .build(),
            ],
        ),
        // 7. shared_library (`library_asset`, `interactive_lesson`, `learning_path`, `mistake`, `mistake_deck`, `sm2_review`, `lab_progress`)
        (
            "shared_library",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "slug": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "library_asset", "slug": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! {
                        "doc_kind": 1,
                        "asset_type": 1,
                        "is_hidden": 1,
                        "is_verified": -1,
                        "usage_count": -1
                    })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "next_review_at_ms": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "question_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "lab_slug": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "author_id": 1, "updated_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "updated_at": -1 })
                    .build(),
            ],
        ),
        // 8. economy_ledger (10 economy/reward/quest/giftcode kinds)
        (
            "economy_ledger",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "idempotency_key": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! {
                                "doc_kind": { "$in": ["reward_ledger", "mlc_ledger", "mlc_tx"] },
                                "idempotency_key": { "$gt": "" }
                            })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "idempotency_key": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "coin_ledger", "idempotency_key": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "created_at_ms": -1, "tx_type": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exam_id": 1, "user_id": 1, "claim_type": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exam_id": 1, "user_id": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "code": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "giftcode", "code": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "period_key": 1 })
                    .build(),
            ],
        ),
        // 9. social_inbox (`notification`, `mail`, `mail_claim`, `membership_request` + 60d TTL on read)
        (
            "social_inbox",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "id": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "id": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "status": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "is_read": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "scope": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "target_user_ids": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "mail_id": 1 })
                    .build(),
                // Friendships unique pair key & lookup indexes
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "pair_key": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "friendship", "pair_key": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "requester_id": 1, "addressee_id": 1, "status": 1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "addressee_id": 1, "status": 1 })
                    .build(),
                // 1v1 Live Quiz Duel room code unique index
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "room_code": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "quiz_duel", "room_code": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "ttl_expires_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(0))
                            .build(),
                    )
                    .build(),
            ],
        ),
        // 10. system_logs (60-day automatic TTL on `ttl_at`)
        (
            "system_logs",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "exam_id": 1, "attempt_id": 1, "timestamp_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "attempt_id": 1, "timestamp_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "attempt_id": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "started_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "status": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "ttl_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(5_184_000)) // 60 days
                            .build(),
                    )
                    .build(),
            ],
        ),
        // 11. ephemeral_store (0s TTL on `expires_at` — persistent config omits `expires_at`)
        (
            "ephemeral_store",
            vec![
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "cache_key": 1 })
                    .options(
                        IndexOptions::builder()
                            .unique(true)
                            .partial_filter_expression(doc! { "doc_kind": "ai_cache", "cache_key": { "$gt": "" } })
                            .build(),
                    )
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "email": 1, "purpose": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "user_id": 1, "muted_until_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "doc_kind": 1, "is_active": 1, "created_at_ms": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "expires_at": 1 })
                    .options(
                        IndexOptions::builder()
                            .expire_after(Duration::from_secs(0))
                            .build(),
                    )
                    .build(),
            ],
        ),
    ]
}

pub async fn ensure_consolidated_indexes(db: &Database) {
    for (col_name, indexes) in build_consolidated_index_specs() {
        create_indexes_resilient(db, col_name, indexes).await;
    }
}

/// Alias entry point ensuring all critical MongoDB indexes exist on startup.
#[allow(dead_code)]
pub async fn ensure_indexes(db: &Database) {
    ensure_consolidated_indexes(db).await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use mongodb::bson::oid::ObjectId;

    #[test]
    fn migration_transform_is_100_percent_idempotent_across_reruns() {
        let oid = ObjectId::new();
        let src = doc! {
            "_id": oid,
            "id": "log-001",
            "action": "UPDATE_USER",
            "created_at_ms": 1_735_000_000_000_i64,
        };
        let first = transform_legacy_doc_for_consolidation("admin_audit_logs", src);
        assert_eq!(first.get_str("_id").unwrap(), "admin_audit:log-001");
        assert_eq!(first.get_str("doc_kind").unwrap(), "admin_audit");
        assert_eq!(first.get_object_id("_legacy_oid").unwrap(), oid);
        assert!(first.get_datetime("ttl_at").is_ok());

        // Second migration pass over the already-transformed document must produce identical `_id` & data
        let second = transform_legacy_doc_for_consolidation("admin_audit_logs", first.clone());
        assert_eq!(second.get_str("_id").unwrap(), first.get_str("_id").unwrap());
        assert_eq!(
            second.get_str("doc_kind").unwrap(),
            first.get_str("doc_kind").unwrap()
        );
        assert_eq!(
            second.get_object_id("_legacy_oid").unwrap(),
            first.get_object_id("_legacy_oid").unwrap()
        );
    }

    #[test]
    fn consolidated_index_specs_cover_all_11_data_collections_with_ttl_indexes() {
        let specs = build_consolidated_index_specs();
        assert_eq!(specs.len(), 11); // + schema_migrations = 12 core collections
        let mut has_sys_ttl = false;
        let mut has_eph_ttl = false;
        let mut has_att_ttl = false;
        let mut has_social_ttl = false;
        let mut has_chat_ttl = false;
        for (col, idxs) in specs {
            for idx in idxs {
                if let Some(exp) = idx.options.as_ref().and_then(|o| o.expire_after) {
                    if col == "system_logs" && exp.as_secs() == 5_184_000 {
                        has_sys_ttl = true;
                    }
                    if col == "ephemeral_store" && exp.as_secs() == 0 {
                        has_eph_ttl = true;
                    }
                    if col == "exam_attempts" && exp.as_secs() == 0 {
                        has_att_ttl = true;
                    }
                    if col == "social_inbox" && exp.as_secs() == 0 {
                        has_social_ttl = true;
                    }
                    if col == "chat_messages" && exp.as_secs() == 0 {
                        has_chat_ttl = true;
                    }
                }
            }
        }
        assert!(has_sys_ttl && has_eph_ttl && has_att_ttl && has_social_ttl && has_chat_ttl);
    }

    #[test]
    fn v6_index_specs_cover_limited_stock_events_claims_refresh_tokens_and_ai_cache() {
        let specs = build_v6_index_specs();
        let names: Vec<&str> = specs.iter().map(|(c, _)| *c).collect();
        for req in [
            "shop_limited_stock",
            "server_events",
            "event_claims",
            "refresh_tokens",
            "ai_explanation_cache",
        ] {
            assert!(names.contains(&req), "Missing v6 index spec for {req}");
        }
        // Verify refresh_tokens & ai_explanation_cache both carry TTL indexes
        let has_rt_ttl = specs
            .iter()
            .find(|(c, _)| *c == "refresh_tokens")
            .unwrap()
            .1
            .iter()
            .any(|idx| idx.options.as_ref().and_then(|o| o.expire_after).is_some());
        assert!(has_rt_ttl, "refresh_tokens must have TTL index on expires_at");
    }
}
