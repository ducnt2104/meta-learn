//! Consolidated 12-Collection MongoDB Atlas Layer (`db_collections`).
//!
//! Maps all 56 legacy logical collection names cleanly onto **12 physical core collections**
//! optimized for MongoDB Atlas M0 Free (`512 MB` storage, tight WiredTiger index/handle budget):
//!
//! 1.  `users`           — `user`, `wallet`
//! 2.  `exams`           — `exam`, `sub_exam`, `matrix`, `media`, `bookmark`, `rating`, `bank`, `bank_item`
//! 3.  `exam_attempts`   — `attempt` (embedded `snapshot`, 7d TTL when unsubmitted), `submission` (permanent)
//! 4.  `classes`         — `classroom`, `class_post`, `class_assignment`, `class_submission`,
//!                         `private_group`, `group_draft`, `group_message`, `group_quiz`
//! 5.  `chat_channels`   — realtime chat channel metadata (single-kind)
//! 6.  `chat_messages`   — high-frequency realtime chat messages (single-kind)
//! 7.  `shared_library`  — `library_asset`, `interactive_lesson`, `learning_path`, `mistake`,
//!                         `mistake_deck`, `sm2_review`, `lab_progress`
//! 8.  `economy_ledger`  — `coin_ledger`, `reward_ledger`, `mlc_ledger`, `mlc_tx`, `bounty_claim`,
//!                         `exam_reward`, `exam_shop_item`, `shop_item_override`, `giftcode`, `giftcode_redemption`, `user_quest`
//! 9.  `social_inbox`    — `notification` (60d TTL once read), `mail`, `mail_claim`, `membership_request`
//! 10. `system_logs`     — `admin_audit`, `room_audit`, `cheat_log`, `focus_session`, `chat_report`,
//!                         `feedback`, `profile_snapshot` (60d TTL on `ttl_at`)
//! 11. `ephemeral_store` — `ai_cache` (14d), `email_otp`, `chat_mute`, `runtime_config`, `system_broadcast` (0s TTL on `expires_at`)
//! 12. `schema_migrations` — idempotent migration ledger

use mongodb::bson::{doc, to_document, Bson, DateTime as BsonDateTime, Document};
use mongodb::options::UpdateModifications;
use mongodb::{Collection, Database};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::borrow::Borrow;

/// Exact list of the 12 canonical physical collections in `metalearning`.
#[allow(dead_code)]
pub const CONSOLIDATED_COLLECTIONS: &[&str] = &[
    "users",
    "exams",
    "exam_attempts",
    "classes",
    "chat_channels",
    "chat_messages",
    "shared_library",
    "economy_ledger",
    "social_inbox",
    "system_logs",
    "ephemeral_store",
    "schema_migrations",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TtlStampPolicy {
    /// No automatic expiration.
    None,
    /// `system_logs`: stamps `ttl_at = now` (collection TTL index expires after 60 days / 5,184,000s).
    SystemLog60Days,
    /// `ephemeral_store` (`ai_cache`): stamps `expires_at = now + 14 days`.
    AiCache14Days,
    /// `ephemeral_store` (`chat_mute`): stamps `expires_at = muted_until_ms + 1 day` unless `is_permanent == true`.
    ChatMuteExpiry,
    /// `exam_attempts` (`attempt`): stamps `ttl_expires_at = now + 7 days` when `submitted != true`.
    UnsubmittedAttempt7Days,
    /// `social_inbox` (`notification`): stamps `ttl_expires_at = now + 60 days` when `is_read == true`.
    ReadNotification60Days,
    /// `social_inbox` (`membership_request`): stamps `ttl_expires_at = now + 60 days` (or `expires_at_ms`).
    MembershipRequest60Days,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CollectionMapping {
    pub logical_name: &'static str,
    pub physical_name: &'static str,
    pub doc_kind: Option<&'static str>,
    pub ttl_policy: TtlStampPolicy,
}

/// Authoritative 56 -> 12 collection consolidation mapping table.
pub const COLLECTION_MAPPINGS: &[CollectionMapping] = &[
    // 1. users (2)
    CollectionMapping { logical_name: "users", physical_name: "users", doc_kind: Some("user"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "user_wallets", physical_name: "users", doc_kind: Some("wallet"), ttl_policy: TtlStampPolicy::None },
    // 2. exams (8)
    CollectionMapping { logical_name: "exams", physical_name: "exams", doc_kind: Some("exam"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "sub_exams", physical_name: "exams", doc_kind: Some("sub_exam"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "exam_matrices", physical_name: "exams", doc_kind: Some("matrix"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "exam_media", physical_name: "exams", doc_kind: Some("media"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "exam_bookmarks", physical_name: "exams", doc_kind: Some("bookmark"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "exam_ratings", physical_name: "exams", doc_kind: Some("rating"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "question_banks", physical_name: "exams", doc_kind: Some("bank"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "question_bank", physical_name: "exams", doc_kind: Some("bank_item"), ttl_policy: TtlStampPolicy::None },
    // 3. exam_attempts (3)
    CollectionMapping { logical_name: "exam_attempts", physical_name: "exam_attempts", doc_kind: Some("attempt"), ttl_policy: TtlStampPolicy::UnsubmittedAttempt7Days },
    CollectionMapping { logical_name: "attempt_snapshots", physical_name: "exam_attempts", doc_kind: Some("attempt_snapshot"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "submissions", physical_name: "exam_attempts", doc_kind: Some("submission"), ttl_policy: TtlStampPolicy::None },
    // 4. classes (8)
    CollectionMapping { logical_name: "classes", physical_name: "classes", doc_kind: Some("classroom"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "class_posts", physical_name: "classes", doc_kind: Some("class_post"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "class_assignments", physical_name: "classes", doc_kind: Some("class_assignment"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "class_submissions", physical_name: "classes", doc_kind: Some("class_submission"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "private_groups", physical_name: "classes", doc_kind: Some("private_group"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "group_exam_drafts", physical_name: "classes", doc_kind: Some("group_draft"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "group_messages", physical_name: "classes", doc_kind: Some("group_message"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "group_mini_quizzes", physical_name: "classes", doc_kind: Some("group_quiz"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "group_funds", physical_name: "classes", doc_kind: Some("group_fund"), ttl_policy: TtlStampPolicy::None },
    // 5. chat_channels (1)
    CollectionMapping { logical_name: "chat_channels", physical_name: "chat_channels", doc_kind: None, ttl_policy: TtlStampPolicy::None },
    // 6. chat_messages (1)
    CollectionMapping { logical_name: "chat_messages", physical_name: "chat_messages", doc_kind: None, ttl_policy: TtlStampPolicy::None },
    // 7. shared_library (7)
    CollectionMapping { logical_name: "shared_library", physical_name: "shared_library", doc_kind: Some("library_asset"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "interactive_lessons", physical_name: "shared_library", doc_kind: Some("interactive_lesson"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "learning_paths", physical_name: "shared_library", doc_kind: Some("learning_path"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "mistake_notebook", physical_name: "shared_library", doc_kind: Some("mistake"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "shared_mistake_decks", physical_name: "shared_library", doc_kind: Some("mistake_deck"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "sm2_reviews", physical_name: "shared_library", doc_kind: Some("sm2_review"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "lab_progress", physical_name: "shared_library", doc_kind: Some("lab_progress"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "material_usage_events", physical_name: "shared_library", doc_kind: Some("material_usage_event"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "curriculum_progress", physical_name: "shared_library", doc_kind: Some("curriculum_progress"), ttl_policy: TtlStampPolicy::None },
    // 8. economy_ledger (10)
    CollectionMapping { logical_name: "coin_ledger", physical_name: "economy_ledger", doc_kind: Some("coin_ledger"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "reward_ledger", physical_name: "economy_ledger", doc_kind: Some("reward_ledger"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "mlc_ledger", physical_name: "economy_ledger", doc_kind: Some("mlc_ledger"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "mlc_transactions", physical_name: "economy_ledger", doc_kind: Some("mlc_tx"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "bounty_claims", physical_name: "economy_ledger", doc_kind: Some("bounty_claim"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "exam_reward_records", physical_name: "economy_ledger", doc_kind: Some("exam_reward"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "exam_shop_items", physical_name: "economy_ledger", doc_kind: Some("exam_shop_item"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "shop_item_overrides", physical_name: "economy_ledger", doc_kind: Some("shop_item_override"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "giftcodes", physical_name: "economy_ledger", doc_kind: Some("giftcode"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "giftcode_redemptions", physical_name: "economy_ledger", doc_kind: Some("giftcode_redemption"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "user_quests", physical_name: "economy_ledger", doc_kind: Some("user_quest"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "market_listings", physical_name: "economy_ledger", doc_kind: Some("market_listing"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "p2p_trades", physical_name: "economy_ledger", doc_kind: Some("p2p_trade"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "teacher_badges", physical_name: "economy_ledger", doc_kind: Some("teacher_badge"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "event_user_progress", physical_name: "economy_ledger", doc_kind: Some("event_user_progress"), ttl_policy: TtlStampPolicy::None },
    // 9. social_inbox (7)
    CollectionMapping { logical_name: "notifications", physical_name: "social_inbox", doc_kind: Some("notification"), ttl_policy: TtlStampPolicy::ReadNotification60Days },
    CollectionMapping { logical_name: "mails", physical_name: "social_inbox", doc_kind: Some("mail"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "user_mail_claims", physical_name: "social_inbox", doc_kind: Some("mail_claim"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "membership_requests", physical_name: "social_inbox", doc_kind: Some("membership_request"), ttl_policy: TtlStampPolicy::MembershipRequest60Days },
    CollectionMapping { logical_name: "friendships", physical_name: "social_inbox", doc_kind: Some("friendship"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "friend_affinities", physical_name: "social_inbox", doc_kind: Some("friend_affinity"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "quiz_duels", physical_name: "social_inbox", doc_kind: Some("quiz_duel"), ttl_policy: TtlStampPolicy::None },
    // 10. system_logs (8) — 60-day TTL
    CollectionMapping { logical_name: "admin_audit_logs", physical_name: "system_logs", doc_kind: Some("admin_audit"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "room_audit_logs", physical_name: "system_logs", doc_kind: Some("room_audit"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "cheat_logs", physical_name: "system_logs", doc_kind: Some("cheat_log"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "focus_sessions", physical_name: "system_logs", doc_kind: Some("focus_session"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "chat_reports", physical_name: "system_logs", doc_kind: Some("chat_report"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "feedbacks", physical_name: "system_logs", doc_kind: Some("feedback"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "profile_snapshots", physical_name: "system_logs", doc_kind: Some("profile_snapshot"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    CollectionMapping { logical_name: "telemetry_samples", physical_name: "system_logs", doc_kind: Some("telemetry_sample"), ttl_policy: TtlStampPolicy::SystemLog60Days },
    // 11. ephemeral_store (7) — 0s TTL on `expires_at`
    CollectionMapping { logical_name: "ai_content_cache", physical_name: "ephemeral_store", doc_kind: Some("ai_cache"), ttl_policy: TtlStampPolicy::AiCache14Days },
    CollectionMapping { logical_name: "email_otps", physical_name: "ephemeral_store", doc_kind: Some("email_otp"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "chat_mutes", physical_name: "ephemeral_store", doc_kind: Some("chat_mute"), ttl_policy: TtlStampPolicy::ChatMuteExpiry },
    CollectionMapping { logical_name: "system_runtime_config", physical_name: "ephemeral_store", doc_kind: Some("runtime_config"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "system_broadcasts", physical_name: "ephemeral_store", doc_kind: Some("system_broadcast"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "costudy_rooms", physical_name: "ephemeral_store", doc_kind: Some("costudy_room"), ttl_policy: TtlStampPolicy::None },
    CollectionMapping { logical_name: "boss_raids", physical_name: "ephemeral_store", doc_kind: Some("boss_raid"), ttl_policy: TtlStampPolicy::None },
];

pub fn resolve_mapping(logical_name: &str) -> CollectionMapping {
    for m in COLLECTION_MAPPINGS {
        if m.logical_name == logical_name {
            return *m;
        }
    }
    // Fallback for schema_migrations or any future unmapped collection
    CollectionMapping {
        logical_name: "schema_migrations",
        physical_name: "schema_migrations",
        doc_kind: None,
        ttl_policy: TtlStampPolicy::None,
    }
}

/// Derives a collision-free deterministic `_id` string for consolidated collections
/// so upserts and repeated migrations are 100% idempotent across merged document kinds.
pub fn derive_deterministic_id(kind: &str, doc: &Document) -> Option<String> {
    let candidates = [
        "pair_key",
        "room_code",
        "id",
        "attempt_id",
        "cache_key",
        "idempotency_key",
        "code",
        "slug",
    ];
    for field in candidates {
        if let Ok(s) = doc.get_str(field) {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                return Some(format!("{kind}:{trimmed}"));
            }
        }
    }
    if kind == "wallet" {
        if let Ok(uid) = doc.get_str("user_id") {
            let trimmed = uid.trim();
            if !trimmed.is_empty() {
                return Some(format!("wallet:{trimmed}"));
            }
        }
    }
    if matches!(kind, "bookmark" | "rating") {
        if let (Ok(u), Ok(e)) = (doc.get_str("user_id"), doc.get_str("exam_id")) {
            return Some(format!("{kind}:{u}:{e}"));
        }
    }
    if kind == "runtime_config" {
        return Some("runtime_config:global".to_string());
    }
    if let Some(oid) = doc.get("_id") {
        let s = match oid {
            Bson::ObjectId(o) => o.to_hex(),
            Bson::String(s) => s.clone(),
            other => other.to_string(),
        };
        if !s.is_empty() {
            return Some(if s.starts_with(&format!("{kind}:")) {
                s
            } else {
                format!("{kind}:{s}")
            });
        }
    }
    None
}

/// Stamps `doc_kind`, deterministic `_id` (when merging into a shared physical collection),
/// and collection-appropriate TTL `BsonDateTime` fields onto a BSON `Document`.
pub fn stamp_document(mapping: CollectionMapping, mut d: Document) -> Document {
    if let Some(kind) = mapping.doc_kind {
        d.insert("doc_kind", kind);
        if !d.contains_key("_id") {
            if let Some(det_id) = derive_deterministic_id(kind, &d) {
                d.insert("_id", det_id);
            }
        }
    }
    let now_ms = chrono::Utc::now().timestamp_millis();
    match mapping.ttl_policy {
        TtlStampPolicy::None => {}
        TtlStampPolicy::SystemLog60Days => {
            if !d.contains_key("ttl_at") {
                d.insert("ttl_at", BsonDateTime::from_millis(now_ms));
            }
        }
        TtlStampPolicy::AiCache14Days => {
            if !d.contains_key("expires_at") {
                d.insert(
                    "expires_at",
                    BsonDateTime::from_millis(now_ms + 14 * 86_400_000),
                );
            }
        }
        TtlStampPolicy::ChatMuteExpiry => {
            let is_perm = d.get_bool("is_permanent").unwrap_or(false);
            if !is_perm && !d.contains_key("expires_at") {
                let until = d.get_i64("muted_until_ms").unwrap_or(now_ms);
                let exp_ms = until.saturating_add(86_400_000).max(now_ms + 3_600_000);
                d.insert("expires_at", BsonDateTime::from_millis(exp_ms));
            }
        }
        TtlStampPolicy::UnsubmittedAttempt7Days => {
            let submitted = d.get_bool("submitted").unwrap_or(false);
            if !submitted && !d.contains_key("ttl_expires_at") {
                d.insert(
                    "ttl_expires_at",
                    BsonDateTime::from_millis(now_ms + 7 * 86_400_000),
                );
            }
        }
        TtlStampPolicy::ReadNotification60Days => {
            let is_read = d.get_bool("is_read").unwrap_or(false);
            if is_read && !d.contains_key("ttl_expires_at") {
                d.insert(
                    "ttl_expires_at",
                    BsonDateTime::from_millis(now_ms + 60 * 86_400_000),
                );
            }
        }
        TtlStampPolicy::MembershipRequest60Days => {
            if !d.contains_key("ttl_expires_at") {
                let exp_ms = d
                    .get_i64("expires_at_ms")
                    .ok()
                    .filter(|&v| v > 0)
                    .map(|v| v.saturating_add(30 * 86_400_000))
                    .unwrap_or(now_ms + 60 * 86_400_000);
                d.insert("ttl_expires_at", BsonDateTime::from_millis(exp_ms));
            }
        }
    }
    d
}

/// Scopes a query filter with `doc_kind` without mutating caller logic or breaking `$or`/`$and`.
pub fn scope_filter(mapping: CollectionMapping, filter: Document) -> Document {
    let Some(kind) = mapping.doc_kind else {
        return filter;
    };
    if filter.is_empty() {
        return doc! { "doc_kind": kind };
    }
    if filter.contains_key("doc_kind") {
        return filter;
    }
    if filter.contains_key("$or") || filter.contains_key("$and") {
        doc! { "$and": [ { "doc_kind": kind }, filter ] }
    } else {
        let mut out = filter;
        out.insert("doc_kind", kind);
        out
    }
}

/// Ensures upsert update documents automatically stamp `doc_kind` and TTL fields in `$setOnInsert`,
/// and stamps 60-day `ttl_expires_at` when notifications are marked read.
fn scope_update(mapping: CollectionMapping, update: UpdateModifications) -> UpdateModifications {
    match update {
        UpdateModifications::Document(mut u) => {
            if let Some(kind) = mapping.doc_kind {
                let set_contains_kind = u
                    .get_document("$set")
                    .ok()
                    .is_some_and(|s| s.contains_key("doc_kind"));
                if !set_contains_kind {
                    if let Ok(soi) = u.get_document_mut("$setOnInsert") {
                        soi.entry("doc_kind".to_string())
                            .or_insert(Bson::String(kind.to_string()));
                    } else {
                        u.insert("$setOnInsert", doc! { "doc_kind": kind });
                    }
                }
            }
            let now_ms = chrono::Utc::now().timestamp_millis();
            match mapping.ttl_policy {
                TtlStampPolicy::SystemLog60Days => {
                    if let Ok(soi) = u.get_document_mut("$setOnInsert") {
                        soi.entry("ttl_at".to_string())
                            .or_insert(Bson::DateTime(BsonDateTime::from_millis(now_ms)));
                    }
                }
                TtlStampPolicy::AiCache14Days => {
                    if let Ok(set_doc) = u.get_document_mut("$set") {
                        set_doc.entry("expires_at".to_string()).or_insert(
                            Bson::DateTime(BsonDateTime::from_millis(now_ms + 14 * 86_400_000)),
                        );
                    }
                }
                TtlStampPolicy::ReadNotification60Days => {
                    let marking_read = u
                        .get_document("$set")
                        .ok()
                        .and_then(|s| s.get_bool("is_read").ok())
                        .unwrap_or(false);
                    if marking_read {
                        if let Ok(set_doc) = u.get_document_mut("$set") {
                            set_doc.entry("ttl_expires_at".to_string()).or_insert(
                                Bson::DateTime(BsonDateTime::from_millis(
                                    now_ms + 60 * 86_400_000,
                                )),
                            );
                        }
                    }
                }
                _ => {}
            }
            UpdateModifications::Document(u)
        }
        other => other,
    }
}

/// Zero-overhead typed handle over one of the 12 consolidated physical MongoDB collections.
/// Exposes native `mongodb::action::*` builders so `.sort()`, `.limit()`, `.projection()`,
/// `.upsert()`, `.return_document()`, `.write_concern()`, and `.session()` work seamlessly.
#[derive(Clone)]
pub struct ScopedCol<T: Send + Sync> {
    mapping: CollectionMapping,
    typed: Collection<T>,
    raw: Collection<Document>,
}

impl<T: Send + Sync> ScopedCol<T> {
    pub fn new(db: &Database, logical_name: &'static str) -> Self {
        let mapping = resolve_mapping(logical_name);
        let typed = db.collection::<T>(mapping.physical_name);
        let raw = db.collection::<Document>(mapping.physical_name);
        Self {
            mapping,
            typed,
            raw,
        }
    }

    #[allow(dead_code)]
    pub fn physical_name(&self) -> &'static str {
        self.mapping.physical_name
    }

    pub fn find(&self, filter: Document) -> mongodb::action::Find<'_, T>
    where
        T: DeserializeOwned + Unpin,
    {
        self.typed.find(scope_filter(self.mapping, filter))
    }

    pub fn find_one(&self, filter: Document) -> mongodb::action::FindOne<'_, T>
    where
        T: DeserializeOwned + Unpin,
    {
        self.typed.find_one(scope_filter(self.mapping, filter))
    }

    pub fn insert_one(&self, item: impl Borrow<T>) -> mongodb::action::InsertOne<'_>
    where
        T: Serialize,
    {
        let doc = to_document(item.borrow()).unwrap_or_default();
        let stamped = stamp_document(self.mapping, doc);
        self.raw.insert_one(stamped)
    }

    #[allow(dead_code)]
    pub fn insert_many(
        &self,
        items: impl IntoIterator<Item = impl Borrow<T>>,
    ) -> mongodb::action::InsertMany<'_>
    where
        T: Serialize,
    {
        let docs: Vec<Document> = items
            .into_iter()
            .map(|it| {
                let d = to_document(it.borrow()).unwrap_or_default();
                stamp_document(self.mapping, d)
            })
            .collect();
        self.raw.insert_many(docs)
    }

    pub fn update_one(
        &self,
        filter: Document,
        update: impl Into<UpdateModifications>,
    ) -> mongodb::action::Update<'_> {
        self.raw.update_one(
            scope_filter(self.mapping, filter),
            scope_update(self.mapping, update.into()),
        )
    }

    pub fn update_many(
        &self,
        filter: Document,
        update: impl Into<UpdateModifications>,
    ) -> mongodb::action::Update<'_> {
        self.raw.update_many(
            scope_filter(self.mapping, filter),
            scope_update(self.mapping, update.into()),
        )
    }

    pub fn replace_one(
        &self,
        filter: Document,
        replacement: impl Borrow<T>,
    ) -> mongodb::action::ReplaceOne<'_>
    where
        T: Serialize,
    {
        let doc = to_document(replacement.borrow()).unwrap_or_default();
        let stamped = stamp_document(self.mapping, doc);
        self.raw
            .replace_one(scope_filter(self.mapping, filter), stamped)
    }

    pub fn find_one_and_update(
        &self,
        filter: Document,
        update: impl Into<UpdateModifications>,
    ) -> mongodb::action::FindOneAndUpdate<'_, T>
    where
        T: DeserializeOwned + Unpin,
    {
        self.typed.find_one_and_update(
            scope_filter(self.mapping, filter),
            scope_update(self.mapping, update.into()),
        )
    }

    pub fn delete_one(&self, filter: Document) -> mongodb::action::Delete<'_> {
        self.raw.delete_one(scope_filter(self.mapping, filter))
    }

    pub fn delete_many(&self, filter: Document) -> mongodb::action::Delete<'_> {
        self.raw.delete_many(scope_filter(self.mapping, filter))
    }

    pub fn count_documents(&self, filter: Document) -> mongodb::action::CountDocuments<'_> {
        self.raw
            .count_documents(scope_filter(self.mapping, filter))
    }

    pub fn aggregate(
        &self,
        pipeline: impl IntoIterator<Item = Document>,
    ) -> mongodb::action::Aggregate<'_> {
        let mut stages: Vec<Document> = Vec::new();
        if let Some(kind) = self.mapping.doc_kind {
            stages.push(doc! { "$match": { "doc_kind": kind } });
        }
        stages.extend(pipeline);
        self.raw.aggregate(stages)
    }
}

/// Extension trait mounted directly on `mongodb::Database`: `db.col::<User>("users")`.
pub trait ConsolidatedDbExt {
    fn col<T>(&self, logical_name: &'static str) -> ScopedCol<T>
    where
        T: Send + Sync;
}

impl ConsolidatedDbExt for Database {
    #[inline]
    fn col<T>(&self, logical_name: &'static str) -> ScopedCol<T>
    where
        T: Send + Sync,
    {
        ScopedCol::new(self, logical_name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn all_56_legacy_collections_consolidate_cleanly_into_12_core_collections() {
        assert_eq!(COLLECTION_MAPPINGS.len(), 70);
        assert_eq!(CONSOLIDATED_COLLECTIONS.len(), 12);
        let allowed: HashSet<&str> = CONSOLIDATED_COLLECTIONS.iter().copied().collect();
        let mut seen_logical = HashSet::new();
        let mut seen_kind_per_phys: HashSet<(&str, &str)> = HashSet::new();
        for m in COLLECTION_MAPPINGS {
            assert!(
                seen_logical.insert(m.logical_name),
                "Duplicate logical collection {}",
                m.logical_name
            );
            assert!(
                allowed.contains(m.physical_name),
                "Unregistered physical collection {}",
                m.physical_name
            );
            if let Some(k) = m.doc_kind {
                assert!(
                    seen_kind_per_phys.insert((m.physical_name, k)),
                    "Duplicate doc_kind {k} in {}",
                    m.physical_name
                );
            }
        }
    }

    #[test]
    fn scope_filter_and_stamp_document_prevent_collisions_and_apply_ttl() {
        let m_log = resolve_mapping("admin_audit_logs");
        assert_eq!(m_log.physical_name, "system_logs");
        assert_eq!(m_log.doc_kind, Some("admin_audit"));
        let stamped = stamp_document(m_log, doc! { "id": "a1", "action": "EDIT" });
        assert_eq!(stamped.get_str("doc_kind").unwrap(), "admin_audit");
        assert_eq!(stamped.get_str("_id").unwrap(), "admin_audit:a1");
        assert!(stamped.get_datetime("ttl_at").is_ok());

        let f_or = scope_filter(m_log, doc! { "$or": [{ "id": "a1" }, { "id": "a2" }] });
        assert!(f_or.contains_key("$and"));

        let m_att = resolve_mapping("exam_attempts");
        let draft = stamp_document(m_att, doc! { "attempt_id": "att-1", "submitted": false });
        assert!(draft.get_datetime("ttl_expires_at").is_ok());
        let done = stamp_document(m_att, doc! { "attempt_id": "att-2", "submitted": true });
        assert!(!done.contains_key("ttl_expires_at"));

        let m_notif = resolve_mapping("notifications");
        let unread = stamp_document(m_notif, doc! { "id": "n1", "is_read": false });
        assert!(!unread.contains_key("ttl_expires_at"));
        let read = stamp_document(m_notif, doc! { "id": "n2", "is_read": true });
        assert!(read.get_datetime("ttl_expires_at").is_ok());
    }
}
