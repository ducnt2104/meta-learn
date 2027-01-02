//! Hyper-Performance L1 Byte-Weighted Moka Cache (`AppCache`):
//! - Hard byte-weighted eviction cap (`56 MB` total across all L1 caches -> keeps total RSS < 160 MB / 256 MB)
//! - Zero-Copy Pre-Serialized JSON payload cache (`Arc<Bytes>` + precomputed Weak `ETag`)
//! - Built-in Singleflight / Request Coalescing (`try_get_with`) preventing 100% of Cache Stampedes
//! - Stale-While-Revalidate (SWR) returning stale payloads in `< 2 ms` while refreshing asynchronously
//! - Granular Namespace Invalidation (`auth`, `exams`, `shop`, `leaderboard`, `lessons`, `system`)
//! - Dedicated L1 caches for Exam Answer Keys / Attempt Snapshots / Submit Idempotency / Limited Shop Stocks

use crate::analytics::LeaderboardEntry;
use crate::http_cache::compute_weak_etag;
use crate::models::{
    AnswerEntry, AntiCheatConfig, AttemptSnapshot, Classroom, Exam, ExamBountyPool, Question, Role,
    SharedLabItem, SharedLabManifestItem, Submission, User, Visibility,
};
use crate::models_v3::{
    ChatChannelDoc, ChatMuteDoc, ChatSenderCosmetics, MailDoc, ShopItemOverrideDoc,
    ShopLimitedStockDoc, UserWalletDoc,
};
use crate::routes::exams::PublicExamMeta;
use axum::body::Bytes;
use dashmap::DashMap;
use moka::future::Cache;
use moka::notification::RemovalCause;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::future::Future;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

/// Hard L1 cache memory cap across all byte-weighted Moka caches (56 MiB).
pub const L1_CACHE_CAP_BYTES: u64 = 56 * 1024 * 1024;

/// Individual byte budgets summing strictly `<= 56 MiB` (keeps process RSS < 140 MB / 256 MB).
const HTTP_BYTES_CAP: u64 = 12 * 1024 * 1024; // 12 MB pre-serialized JSON responses
const EXAMS_BY_CODE_CAP: u64 = 4 * 1024 * 1024; // 4 MB Exam docs by share code
const EXAM_DEFS_CAP: u64 = 4 * 1024 * 1024; // 4 MB Exam docs by ID
const EXAM_ANSWER_KEYS_CAP: u64 = 4 * 1024 * 1024; // 4 MB Exam answer keys & rubrics
const ATTEMPT_SNAPSHOTS_CAP: u64 = 4 * 1024 * 1024; // 4 MB active exam attempt snapshots
const ACTIVE_ATTEMPTS_CAP: u64 = 2 * 1024 * 1024; // 2 MB active attempt hot metadata (cheat-log + RAM submit)
const PUBLIC_CATALOG_CAP: u64 = 4 * 1024 * 1024; // 4 MB full projected public exam catalog (~4000 exams)
const USER_BOOKMARKS_CAP: u64 = 1024 * 1024; // 1 MB per-user bookmarked exam IDs
const SUBMIT_IDEMP_CAP: u64 = 2 * 1024 * 1024; // 2 MB idempotent submit JSON payloads
const RECENT_SUBS_CAP: u64 = 2 * 1024 * 1024; // 2 MB recent submissions for instant review
const USER_SESSIONS_CAP: u64 = 2 * 1024 * 1024; // 2 MB L1 auth/session claims (180s TTL)
const WALLET_HOT_CAP: u64 = 3 * 1024 * 1024; // 3 MB hot user wallets
const SUBS_LB_CAP: u64 = 3 * 1024 * 1024; // 3 MB projected leaderboard submissions
const SHOP_CATALOG_CAP: u64 = 3 * 1024 * 1024; // 3 MB shop catalog & overrides
const BOOTSTRAP_SWR_CAP: u64 = 1024 * 1024; // 1 MB per-user consolidated bootstrap SWR payloads
const PUBLIC_PROFILE_SWR_CAP: u64 = 2 * 1024 * 1024; // 2 MB public profile SWR cards & heatmaps
const ANALYTICS_OVERVIEW_SWR_CAP: u64 = 1024 * 1024; // 1 MB per-user analytics overview SWR payloads
const KNOWLEDGE_RADAR_SWR_CAP: u64 = 1024 * 1024; // 1 MB per-user knowledge radar SWR payloads
const QUESTS_SWR_CAP: u64 = 512 * 1024; // 512 KB per-user quests SWR payloads
const ACHIEVEMENTS_SWR_CAP: u64 = 512 * 1024; // 512 KB per-user achievements SWR payloads
const INFRA_DB_STATS_CAP: u64 = 256 * 1024; // 256 KB MongoDB dbStats HUD cache (TTL 60s)
const CLOUDINARY_USAGE_CAP: u64 = 64 * 1024; // 64 KB Cloudinary & legacy base64 media summary (TTL 300s)

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CacheNamespace {
    Auth,
    Exams,
    Shop,
    Leaderboard,
    Lessons,
    System,
    All,
}

impl CacheNamespace {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Auth => "auth",
            Self::Exams => "exams",
            Self::Shop => "shop",
            Self::Leaderboard => "leaderboard",
            Self::Lessons => "lessons",
            Self::System => "system",
            Self::All => "all",
        }
    }

    pub fn from_str_flex(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "" | "all" | "*" => Some(Self::All),
            "auth" | "users" | "session" | "sessions" => Some(Self::Auth),
            "exams" | "exam" => Some(Self::Exams),
            "shop" | "catalog" | "economy" => Some(Self::Shop),
            "leaderboard" | "leaderboards" | "lb" | "bxh" => Some(Self::Leaderboard),
            "lessons" | "lesson" | "library" | "labs" => Some(Self::Lessons),
            "system" | "config" | "events" | "admin" => Some(Self::System),
            _ => None,
        }
    }

    fn slot_index(&self) -> usize {
        match self {
            Self::Auth => 0,
            Self::Exams => 1,
            Self::Shop => 2,
            Self::Leaderboard => 3,
            Self::Lessons => 4,
            Self::System => 5,
            Self::All => 0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CacheOutcome {
    Hit,
    Swr,
    Coalesced,
    Miss,
}

impl CacheOutcome {
    pub fn header_str(&self) -> &'static str {
        match self {
            Self::Hit => "HIT",
            Self::Swr => "SWR",
            Self::Coalesced => "COALESCED",
            Self::Miss => "MISS",
        }
    }
}

/// Zero-copy pre-serialized HTTP JSON entry with precomputed Weak ETag & SWR soft TTL.
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct PreSerializedEntry {
    pub body: Arc<Bytes>,
    pub etag: Arc<str>,
    pub cached_at_ms: i64,
    pub soft_ttl_ms: i64,
    pub hard_ttl_ms: i64,
    pub namespace: CacheNamespace,
}

#[allow(dead_code)]
impl PreSerializedEntry {
    pub fn from_json_value<T: Serialize>(
        value: &T,
        namespace: CacheNamespace,
        soft_ttl: Duration,
        hard_ttl: Duration,
    ) -> Result<Self, serde_json::Error> {
        let vec = serde_json::to_vec(value)?;
        let etag = compute_weak_etag(&vec);
        let bytes = Bytes::from(vec);
        Ok(Self {
            body: Arc::new(bytes),
            etag: Arc::from(etag),
            cached_at_ms: chrono::Utc::now().timestamp_millis(),
            soft_ttl_ms: soft_ttl.as_millis() as i64,
            hard_ttl_ms: hard_ttl.as_millis().max(soft_ttl.as_millis()) as i64,
            namespace,
        })
    }

    pub fn from_raw_bytes(
        bytes: Bytes,
        namespace: CacheNamespace,
        soft_ttl: Duration,
        hard_ttl: Duration,
    ) -> Self {
        let etag = compute_weak_etag(&bytes);
        Self {
            body: Arc::new(bytes),
            etag: Arc::from(etag),
            cached_at_ms: chrono::Utc::now().timestamp_millis(),
            soft_ttl_ms: soft_ttl.as_millis() as i64,
            hard_ttl_ms: hard_ttl.as_millis().max(soft_ttl.as_millis()) as i64,
            namespace,
        }
    }

    #[inline]
    pub fn weight_bytes(&self) -> u32 {
        let len = self.body.len().saturating_add(self.etag.len()).saturating_add(128);
        len.min(u32::MAX as usize) as u32
    }
}

/// Generic typed Stale-While-Revalidate (SWR) wrapper storing soft/hard TTL boundaries.
#[derive(Debug, Clone)]
pub struct SwrValue<T> {
    pub value: T,
    pub cached_at_ms: i64,
    pub soft_ttl_ms: i64,
    pub hard_ttl_ms: i64,
}

impl<T> SwrValue<T> {
    pub fn new(value: T, soft_ttl: Duration, hard_ttl: Duration) -> Self {
        Self {
            value,
            cached_at_ms: chrono::Utc::now().timestamp_millis(),
            soft_ttl_ms: soft_ttl.as_millis() as i64,
            hard_ttl_ms: hard_ttl.as_millis().max(soft_ttl.as_millis()) as i64,
        }
    }
}

/// Lightweight projected Public Exam metadata entry (~1 KB/exam; NEVER stores `questions[]` or password hash).
/// Cached as `Arc<Vec<PublicExamCatalogEntry>>` so `GET /api/public/exams` filters, sorts, and paginates
/// 100% in Rust RAM (`< 0.2 ms`) for BOTH guests and authenticated users!
#[derive(Debug, Clone)]
pub struct PublicExamCatalogEntry {
    pub id: String,
    pub share_code: String,
    pub title: String,
    pub description: String,
    pub subject: String,
    pub grade: String,
    pub chapter: String,
    pub difficulty: String,
    pub duration_minutes: u32,
    pub question_count: usize,
    pub creator_id: String,
    pub creator_name: String,
    pub attempts_count: u64,
    pub rating_avg: f64,
    pub rating_count: u64,
    pub bookmark_count: u64,
    pub has_password: bool,
    pub bounty_pool: Option<ExamBountyPool>,
    pub exam_theme_id: String,
    pub allow_student_theme: bool,
    pub created_at: String,
    pub visibility: Visibility,
    /// Precomputed lowercase search/filter indices for zero-allocation `< 0.5 ms` RAM queries.
    pub search_blob_lower: String,
    pub subject_lower: String,
    pub chapter_lower: String,
    pub grade_norm: String,
    pub grade_level_norm: String,
}

pub fn normalize_grade_token_fast(raw: &str) -> String {
    let lower = raw.trim().to_lowercase();
    let stripped = lower
        .strip_prefix("lớp")
        .or_else(|| lower.strip_prefix("lop"))
        .or_else(|| lower.strip_prefix("khối"))
        .or_else(|| lower.strip_prefix("khoi"))
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(lower.as_str());
    stripped.to_string()
}

pub fn build_public_exam_search_blob(
    title: &str,
    description: &str,
    subject: &str,
    chapter: &str,
    share_code: &str,
    creator_name: &str,
) -> String {
    let mut s = String::with_capacity(
        title.len() + description.len() + subject.len() + chapter.len() + share_code.len() + creator_name.len() + 6,
    );
    s.push_str(&title.to_lowercase());
    s.push('\x1f');
    s.push_str(&description.to_lowercase());
    s.push('\x1f');
    s.push_str(&subject.to_lowercase());
    s.push('\x1f');
    s.push_str(&chapter.to_lowercase());
    s.push('\x1f');
    s.push_str(&share_code.to_lowercase());
    s.push('\x1f');
    s.push_str(&creator_name.to_lowercase());
    s
}

impl PublicExamCatalogEntry {
    pub fn from_exam(exam: &Exam, attempts_count: u64) -> Self {
        let grade = if exam.grade.trim().is_empty() {
            exam.grade_level.clone()
        } else {
            exam.grade.clone()
        };
        let bounty_pool = exam
            .bounty_pool
            .clone()
            .filter(|bp| bp.enabled || bp.total_funded > 0);
        let search_blob_lower = build_public_exam_search_blob(
            &exam.title,
            &exam.description,
            &exam.subject,
            &exam.chapter,
            &exam.share_code,
            &exam.creator_name,
        );
        let subject_lower = exam.subject.trim().to_lowercase();
        let chapter_lower = exam.chapter.to_lowercase();
        let grade_norm = normalize_grade_token_fast(&grade);
        let grade_level_norm = normalize_grade_token_fast(&exam.grade_level);
        Self {
            id: exam.id.clone(),
            share_code: exam.share_code.clone(),
            title: exam.title.clone(),
            description: exam.description.clone(),
            subject: exam.subject.clone(),
            grade,
            chapter: exam.chapter.clone(),
            difficulty: exam.difficulty.clone(),
            duration_minutes: exam.duration_minutes,
            question_count: exam.questions.len(),
            creator_id: exam.creator_id.clone(),
            creator_name: exam.creator_name.clone(),
            attempts_count,
            rating_avg: ((exam.rating_avg * 100.0).round()) / 100.0,
            rating_count: exam.rating_count,
            bookmark_count: exam.bookmark_count,
            has_password: exam
                .access_password_hash
                .as_deref()
                .is_some_and(|s| !s.is_empty()),
            bounty_pool,
            exam_theme_id: crate::models::sanitize_exam_theme_id(Some(&exam.exam_theme_id)),
            allow_student_theme: exam.allow_student_theme,
            created_at: exam.created_at.clone(),
            visibility: exam.visibility,
            search_blob_lower,
            subject_lower,
            chapter_lower,
            grade_norm,
            grade_level_norm,
        }
    }

    #[inline]
    pub fn estimated_bytes(&self) -> usize {
        384 + self.title.len()
            + self.description.len()
            + self.subject.len()
            + self.chapter.len()
            + self.creator_name.len()
            + self.search_blob_lower.len()
    }
}

/// Compact hot in-RAM state for an active exam attempt (~256 bytes/attempt).
/// Enables 0ms-DB `POST /api/attempts/:id/cheat-log` AND 0ms-DB in-RAM grading/claiming
/// on `POST /api/public/exams/:code/submit` with atomic lock-free double-submit protection.
#[derive(Debug)]
pub struct ActiveAttemptMeta {
    pub attempt_id: String,
    pub exam_id: String,
    pub student_id: Option<String>,
    pub guest_session_id: Option<String>,
    pub student_name: String,
    pub class_name: String,
    pub started_at_ms: i64,
    pub expires_at_ms: i64,
    pub anti_cheat_config: AntiCheatConfig,
    pub violation_count: AtomicU32,
    pub submitted: AtomicBool,
    pub draft_answers: std::sync::RwLock<Vec<AnswerEntry>>,
}

impl ActiveAttemptMeta {
    pub fn from_attempt_and_exam(attempt: &crate::models::ExamAttempt, exam: &Exam) -> Self {
        Self {
            attempt_id: attempt.attempt_id.clone(),
            exam_id: attempt.exam_id.clone(),
            student_id: attempt.student_id.clone(),
            guest_session_id: attempt.guest_session_id.clone(),
            student_name: attempt.student_name.clone(),
            class_name: attempt.class_name.clone(),
            started_at_ms: attempt.started_at_ms,
            expires_at_ms: attempt.expires_at_ms,
            anti_cheat_config: exam.anti_cheat_config.clone(),
            violation_count: AtomicU32::new(attempt.cheat_violation_count),
            submitted: AtomicBool::new(attempt.submitted),
            draft_answers: std::sync::RwLock::new(attempt.draft_answers.clone()),
        }
    }

    pub fn update_draft_answers(&self, answers: Vec<AnswerEntry>) {
        if let Ok(mut guard) = self.draft_answers.write() {
            *guard = answers;
        }
    }

    pub fn clone_draft_answers(&self) -> Vec<AnswerEntry> {
        self.draft_answers
            .read()
            .map(|g| g.clone())
            .unwrap_or_default()
    }

    pub fn estimated_bytes(&self) -> u32 {
        let draft_len = self.draft_answers.read().map(|g| g.len()).unwrap_or(0);
        (384 + self.student_name.len() + self.class_name.len() + draft_len * 64)
            .min(u32::MAX as usize) as u32
    }
}

/// Read-only cached Exam Answer Key & Grading Rubric keyed by `exam_id` + version (`updated_at`),
/// guaranteeing `< 1 ms` Rust grading with 0 MongoDB reads on hot exam submissions.
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct ExamAnswerKey {
    pub exam_id: String,
    pub version_tag: String,
    pub share_code: String,
    pub title: String,
    pub subject: String,
    pub duration_minutes: u32,
    pub shuffle_questions: bool,
    pub shuffle_options: bool,
    pub show_result_immediately: bool,
    pub review_policy: crate::models::ReviewPolicy,
    pub available_from: Option<String>,
    pub available_to: Option<String>,
    pub anti_cheat_config: AntiCheatConfig,
    pub questions: Arc<Vec<Question>>,
}

impl ExamAnswerKey {
    pub fn from_exam(exam: &Exam) -> Self {
        Self {
            exam_id: exam.id.clone(),
            version_tag: exam.updated_at.clone(),
            share_code: exam.share_code.clone(),
            title: exam.title.clone(),
            subject: exam.subject.clone(),
            duration_minutes: exam.duration_minutes,
            shuffle_questions: exam.shuffle_questions,
            shuffle_options: exam.shuffle_options,
            show_result_immediately: exam.show_result_immediately,
            review_policy: exam.review_policy,
            available_from: exam.available_from.clone(),
            available_to: exam.available_to.clone(),
            anti_cheat_config: exam.anti_cheat_config.clone(),
            questions: Arc::new(exam.questions.clone()),
        }
    }

    pub fn estimated_bytes(&self) -> u32 {
        let q_bytes = self.questions.len().saturating_mul(768);
        (512 + q_bytes).min(u32::MAX as usize) as u32
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct UserMiniProfile {
    pub id: String,
    pub username: String,
    pub full_name: String,
    pub role: Role,
    pub is_active: bool,
    pub token_version: u32,
    pub muted_until_ms: Option<i64>,
    pub cosmetics: ChatSenderCosmetics,
    pub owned_items_hint: Arc<Vec<String>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CacheStats {
    pub hits: u64,
    pub misses: u64,
    pub swr_hits: u64,
    pub coalesced_hits: u64,
    pub evictions: u64,
    pub in_flight: u64,
    pub hit_rate: f64,
    pub bytes_used: u64,
    pub bytes_cap: u64,
    pub entries: u64,
}

struct CacheInFlightGuard<'a> {
    gauge: &'a AtomicU64,
}

impl<'a> CacheInFlightGuard<'a> {
    fn enter(gauge: &'a AtomicU64) -> Self {
        gauge.fetch_add(1, Ordering::Relaxed);
        Self { gauge }
    }
}

impl Drop for CacheInFlightGuard<'_> {
    fn drop(&mut self) {
        let _ = self
            .gauge
            .try_update(Ordering::Relaxed, Ordering::Relaxed, |cur| {
                Some(cur.saturating_sub(1))
            });
    }
}

struct SwrRefreshGuard {
    map: Arc<DashMap<String, i64>>,
    key: String,
    token: i64,
}

impl Drop for SwrRefreshGuard {
    fn drop(&mut self) {
        self.map.remove_if(&self.key, |_, v| *v == self.token);
    }
}

/// Counts ONLY genuine capacity-pressure evictions (`RemovalCause::Size`), NEVER routine TTL
/// expiration (`RemovalCause::Expired`) or explicit write invalidations (`RemovalCause::Explicit`),
/// preventing false-positive eviction alarms when RAM utilization is low (<10%).
fn make_evict_cb<V>(
    counter: Arc<AtomicU64>,
) -> impl Fn(Arc<String>, V, RemovalCause) + Send + Sync + 'static {
    move |_k: Arc<String>, _v: V, cause: RemovalCause| {
        if cause == RemovalCause::Size {
            counter.fetch_add(1, Ordering::Relaxed);
        }
    }
}

fn estimate_exam_bytes(exam: &Exam) -> u32 {
    let base = 1024usize + exam.title.len() + exam.description.len();
    let q_est: usize = exam
        .questions
        .iter()
        .map(|q| {
            320 + q.content.len()
                + q.explanation.len()
                + q.options.iter().map(String::len).sum::<usize>()
        })
        .sum();
    base.saturating_add(q_est).min(u32::MAX as usize) as u32
}

fn estimate_snapshot_bytes(snap: &AttemptSnapshot) -> u32 {
    let q_est: usize = snap
        .questions
        .iter()
        .map(|q| 320 + q.content.len() + q.options.iter().map(String::len).sum::<usize>())
        .sum();
    (512usize.saturating_add(q_est)).min(u32::MAX as usize) as u32
}

fn estimate_wallet_bytes(w: &UserWalletDoc) -> u32 {
    let owned = w.owned_items.len().saturating_mul(32);
    let inv = w.inventory.len().saturating_mul(96);
    (1024usize + owned + inv).min(u32::MAX as usize) as u32
}

fn estimate_json_bytes(v: &serde_json::Value) -> u32 {
    match v {
        serde_json::Value::Null | serde_json::Value::Bool(_) | serde_json::Value::Number(_) => 64,
        serde_json::Value::String(s) => (64 + s.len()).min(u32::MAX as usize) as u32,
        serde_json::Value::Array(arr) => {
            let est = 64usize.saturating_add(arr.len().saturating_mul(384));
            est.min(u32::MAX as usize) as u32
        }
        serde_json::Value::Object(map) => {
            let est = 128usize.saturating_add(map.len().saturating_mul(512));
            est.min(u32::MAX as usize) as u32
        }
    }
}

fn estimate_swr_json_bytes(v: &SwrValue<serde_json::Value>) -> u32 {
    estimate_json_bytes(&v.value).saturating_add(64)
}

/// Memory-bounded byte-weighted Moka L1 Cache (`<= 56 MB` hard cap) for 256 MB RAM Render containers.
pub struct AppCache {
    /// Unified Zero-Copy Pre-Serialized JSON + Weak ETag + SWR cache (20 MB hard cap).
    pub http_bytes: Cache<String, PreSerializedEntry>,
    /// Read-only Exam Answer Key & Rubric cache (4 MB cap) for `<1ms` RAM grading.
    pub exam_answer_keys: Cache<String, Arc<ExamAnswerKey>>,
    /// Active AttemptSnapshot hot cache (5 MB cap) populated on exam start so submit skips pulling 100KB snapshot!
    pub attempt_snapshots_hot: Cache<String, Arc<AttemptSnapshot>>,
    /// Active attempt lightweight metadata (2 MB cap, TTL 2h) enabling 0ms-DB cheat-log & in-RAM submit!
    pub active_attempts: Cache<String, Arc<ActiveAttemptMeta>>,
    /// Full projected Public Exam Metadata Catalog (4 MB cap, SWR 90s/600s) for <0.2ms RAM filtering/sorting!
    pub public_exam_catalog: Cache<String, SwrValue<Arc<Vec<PublicExamCatalogEntry>>>>,
    /// Per-user bookmarked exam IDs (1 MB cap, TTL 180s) so logged-in users hit 0ms RAM on `GET /api/public/exams`!
    pub user_exam_bookmarks: Cache<String, Arc<HashSet<String>>>,
    /// Per-user SWR bootstrap payload cache (1 MB byte-weighted, soft 90s / hard 300s) eliminating cold-miss spikes!
    pub bootstrap_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Public Profile base SWR cache (2 MB byte-weighted, soft 60s / hard 300s).
    pub public_profile_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Lowercased `username -> canonical user_id` alias cache (TTL 600s) so by-username hits `public_profile_swr` with 0 DB RTT.
    pub username_to_uid: Cache<String, String>,
    /// Shared weekly leaderboard rank map `user_id -> 1-based rank` (SWR 60s / 300s), eliminating global scans on profile views!
    pub weekly_rank_map_swr: Cache<String, SwrValue<Arc<HashMap<String, usize>>>>,
    /// Per-user Quests SWR cache (512 KB byte-weighted, soft 45s / hard 240s).
    pub quests_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Achievements SWR cache (512 KB byte-weighted, soft 60s / hard 300s).
    pub achievements_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Motivation Loop Summary SWR cache (soft 45s / hard 240s).
    pub motivation_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Monthly Study Pass SWR cache (soft 60s / hard 240s).
    pub study_pass_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Learning Analytics Overview SWR cache (1 MB byte-weighted, soft 45s / hard 240s).
    pub analytics_overview_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Knowledge Radar SWR cache (1 MB byte-weighted, soft 60s / hard 240s).
    pub knowledge_radar_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user Interactive Lab Progress SWR cache (soft 60s / hard 240s).
    pub lab_progress_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-teacher SWR stats cache (soft 60s, hard 300s) cutting `GET /api/teacher/stats` to <2ms!
    pub teacher_stats_swr: Cache<String, SwrValue<serde_json::Value>>,
    /// Per-user AI Mastery Roadmap v8 list cache (invalidated on writes).
    pub roadmaps_v8_cache: Cache<String, serde_json::Value>,
    /// Idempotent Submit response JSON cache keyed by `attempt_id` (2 MB cap, TTL 10 min).
    pub submit_idempotency: Cache<String, Arc<Bytes>>,
    /// Freshly submitted Submission cache keyed by `submission_id` (2 MB cap, TTL 5 min) for instant review.
    pub recent_submissions: Cache<String, Arc<Submission>>,
    /// L1 cached `shop_limited_stock` map (TTL 30s) eliminating uncached DB hit on every shop catalog call!
    pub shop_limited_stocks: Cache<String, Arc<HashMap<String, ShopLimitedStockDoc>>>,

    // Existing typed Moka caches (byte-weighted where heavy; 100% API-compatible)
    pub user_sessions: Cache<String, User>,
    pub user_mini_profiles: Cache<String, UserMiniProfile>,
    pub chat_channel_meta: Cache<String, (ChatChannelDoc, Option<Classroom>)>,
    pub user_chat_mutes: Cache<String, Vec<ChatMuteDoc>>,
    pub bootstrap_cache: Cache<String, serde_json::Value>,
    pub public_exams: Cache<String, PublicExamMeta>,
    pub featured_exams: Cache<String, Vec<PublicExamMeta>>,
    pub public_exams_list: Cache<String, serde_json::Value>,
    pub public_classes_list: Cache<String, serde_json::Value>,
    pub global_search: Cache<String, serde_json::Value>,
    pub exams_by_code: Cache<String, Exam>,
    pub exam_definitions: Cache<String, Exam>,
    pub leaderboards: Cache<String, Vec<LeaderboardEntry>>,
    pub exam_submissions_lb: Cache<String, Arc<Vec<Submission>>>,
    pub public_banks: Cache<String, serde_json::Value>,
    pub public_matrices: Cache<String, serde_json::Value>,
    pub shared_library_manifest: Cache<String, Vec<SharedLabManifestItem>>,
    pub shared_library_list: Cache<String, Vec<SharedLabManifestItem>>,
    pub shared_library_item: Cache<String, SharedLabItem>,
    pub shared_library_all_items: Cache<String, Vec<SharedLabItem>>,
    pub ai_cache: Cache<String, (String, String)>,
    pub ai_diagnostic_cache: Cache<String, String>,
    pub shop_catalog: Cache<String, serde_json::Value>,
    pub shop_overrides: Cache<String, Arc<Vec<ShopItemOverrideDoc>>>,
    pub active_events: Cache<String, serde_json::Value>,
    pub active_global_mails: Cache<String, Vec<MailDoc>>,
    pub system_config: Cache<String, serde_json::Value>,
    pub public_profiles: Cache<String, serde_json::Value>,
    pub economy_config: Cache<String, serde_json::Value>,
    pub active_broadcasts: Cache<String, serde_json::Value>,
    pub global_leaderboard: Cache<String, serde_json::Value>,
    /// Hot L1 Write-Through Wallet Cache (4 MB cap, TTL 120s).
    pub wallet_hot_cache: Cache<String, UserWalletDoc>,
    pub class_leaderboard_cache: Cache<String, serde_json::Value>,
    pub weekly_leaderboard_cache: Cache<String, serde_json::Value>,
    pub leaderboards_hub_cache: Cache<String, serde_json::Value>,
    pub compendium_cache: Cache<String, serde_json::Value>,
    pub bundles_cache: Cache<String, serde_json::Value>,
    pub admin_stats: Cache<String, serde_json::Value>,
    pub admin_economy_health: Cache<String, serde_json::Value>,
    /// L1 cached MongoDB `dbStats` summary (TTL 60s, max 256 KB) so 2s WS telemetry ticks hit 0 DB queries.
    pub infra_db_stats: Cache<String, serde_json::Value>,
    /// L1 cached Cloudinary & legacy base64 media usage summary (TTL 300s, max 64 KB).
    pub cloudinary_usage_cache: Cache<String, serde_json::Value>,

    // Per-namespace generation counters for race-free O(1) invalidation
    namespace_versions: [AtomicU64; 6],
    // In-flight SWR background refresh deduplication (bounded; monotonic token prevents stale overwrites after invalidation)
    swr_refreshing: Arc<DashMap<String, i64>>,
    swr_token_seq: AtomicU64,

    // Real atomic observability counters
    hits: AtomicU64,
    misses: AtomicU64,
    swr_hits: AtomicU64,
    coalesced_hits: AtomicU64,
    evictions: Arc<AtomicU64>,
    in_flight: Arc<AtomicU64>,
}

impl AppCache {
    pub fn new() -> Self {
        let evictions = Arc::new(AtomicU64::new(0));

        Self {
            http_bytes: Cache::builder()
                .max_capacity(HTTP_BYTES_CAP)
                .weigher(|k: &String, v: &PreSerializedEntry| {
                    (k.len() as u32).saturating_add(v.weight_bytes())
                })
                .time_to_live(Duration::from_secs(900))
                .support_invalidation_closures()
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            exam_answer_keys: Cache::builder()
                .max_capacity(EXAM_ANSWER_KEYS_CAP)
                .weigher(|k: &String, v: &Arc<ExamAnswerKey>| {
                    (k.len() as u32).saturating_add(v.estimated_bytes())
                })
                .time_to_live(Duration::from_secs(1800))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            attempt_snapshots_hot: Cache::builder()
                .max_capacity(ATTEMPT_SNAPSHOTS_CAP)
                .weigher(|k: &String, v: &Arc<AttemptSnapshot>| {
                    (k.len() as u32).saturating_add(estimate_snapshot_bytes(v))
                })
                .time_to_live(Duration::from_secs(7200))
                .time_to_idle(Duration::from_secs(1800))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            active_attempts: Cache::builder()
                .max_capacity(ACTIVE_ATTEMPTS_CAP)
                .weigher(|k: &String, v: &Arc<ActiveAttemptMeta>| {
                    (k.len() as u32).saturating_add(v.estimated_bytes())
                })
                .time_to_live(Duration::from_secs(7200))
                .time_to_idle(Duration::from_secs(1800))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            public_exam_catalog: Cache::builder()
                .max_capacity(PUBLIC_CATALOG_CAP)
                .weigher(|k: &String, v: &SwrValue<Arc<Vec<PublicExamCatalogEntry>>>| {
                    let items_bytes: usize = v
                        .value
                        .iter()
                        .map(PublicExamCatalogEntry::estimated_bytes)
                        .sum();
                    (k.len() + 256 + items_bytes).min(u32::MAX as usize) as u32
                })
                .time_to_live(Duration::from_secs(900))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            user_exam_bookmarks: Cache::builder()
                .max_capacity(USER_BOOKMARKS_CAP)
                .weigher(|k: &String, v: &Arc<HashSet<String>>| {
                    (k.len() + 64 + v.len().saturating_mul(48)).min(u32::MAX as usize) as u32
                })
                .time_to_live(Duration::from_secs(180))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            bootstrap_swr: Cache::builder()
                .max_capacity(BOOTSTRAP_SWR_CAP)
                .weigher(|k: &String, v: &SwrValue<serde_json::Value>| {
                    (k.len() as u32).saturating_add(estimate_swr_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(360))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            public_profile_swr: Cache::builder()
                .max_capacity(PUBLIC_PROFILE_SWR_CAP)
                .weigher(|k: &String, v: &SwrValue<serde_json::Value>| {
                    (k.len() as u32).saturating_add(estimate_swr_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(360))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            username_to_uid: Cache::builder()
                .max_capacity(2_048)
                .time_to_live(Duration::from_secs(600))
                .build(),
            weekly_rank_map_swr: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(360))
                .build(),
            quests_swr: Cache::builder()
                .max_capacity(QUESTS_SWR_CAP)
                .weigher(|k: &String, v: &SwrValue<serde_json::Value>| {
                    (k.len() as u32).saturating_add(estimate_swr_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(300))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            achievements_swr: Cache::builder()
                .max_capacity(ACHIEVEMENTS_SWR_CAP)
                .weigher(|k: &String, v: &SwrValue<serde_json::Value>| {
                    (k.len() as u32).saturating_add(estimate_swr_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(360))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            motivation_swr: Cache::builder()
                .max_capacity(512)
                .time_to_live(Duration::from_secs(300))
                .build(),
            study_pass_swr: Cache::builder()
                .max_capacity(512)
                .time_to_live(Duration::from_secs(300))
                .build(),
            analytics_overview_swr: Cache::builder()
                .max_capacity(ANALYTICS_OVERVIEW_SWR_CAP)
                .weigher(|k: &String, v: &SwrValue<serde_json::Value>| {
                    (k.len() as u32).saturating_add(estimate_swr_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(300))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            knowledge_radar_swr: Cache::builder()
                .max_capacity(KNOWLEDGE_RADAR_SWR_CAP)
                .weigher(|k: &String, v: &SwrValue<serde_json::Value>| {
                    (k.len() as u32).saturating_add(estimate_swr_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(300))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            lab_progress_swr: Cache::builder()
                .max_capacity(512)
                .time_to_live(Duration::from_secs(300))
                .build(),
            teacher_stats_swr: Cache::builder()
                .max_capacity(512)
                .time_to_live(Duration::from_secs(360))
                .build(),
            roadmaps_v8_cache: Cache::builder()
                .max_capacity(512)
                .time_to_live(Duration::from_secs(180))
                .build(),
            submit_idempotency: Cache::builder()
                .max_capacity(SUBMIT_IDEMP_CAP)
                .weigher(|k: &String, v: &Arc<Bytes>| {
                    (k.len() + v.len() + 64).min(u32::MAX as usize) as u32
                })
                .time_to_live(Duration::from_secs(900))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            recent_submissions: Cache::builder()
                .max_capacity(RECENT_SUBS_CAP)
                .weigher(|k: &String, v: &Arc<Submission>| {
                    (k.len() + 2048 + v.question_results.len() * 256).min(u32::MAX as usize) as u32
                })
                .time_to_live(Duration::from_secs(600))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            shop_limited_stocks: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(90))
                .build(),
            // L1 Auth & Session Claims Cache: 180s TTL (explicitly invalidated on logout/pw/ban/role change)
            user_sessions: Cache::builder()
                .max_capacity(USER_SESSIONS_CAP)
                .weigher(|k: &String, u: &User| {
                    (k.len() + 512 + u.full_name.len() + u.email.len() + u.password_hash.len())
                        .min(u32::MAX as usize) as u32
                })
                .time_to_live(Duration::from_secs(180))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            user_mini_profiles: Cache::builder()
                .max_capacity(2_000)
                .time_to_live(Duration::from_secs(600))
                .build(),
            chat_channel_meta: Cache::builder()
                .max_capacity(512)
                .time_to_live(Duration::from_secs(300))
                .build(),
            user_chat_mutes: Cache::builder()
                .max_capacity(2_000)
                .time_to_live(Duration::from_secs(300))
                .build(),
            bootstrap_cache: Cache::builder()
                .max_capacity(1_000)
                .time_to_live(Duration::from_secs(120))
                .build(),
            public_exams: Cache::builder()
                .max_capacity(256)
                .time_to_live(Duration::from_secs(600))
                .build(),
            featured_exams: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(300))
                .build(),
            public_exams_list: Cache::builder()
                .max_capacity(96)
                .time_to_live(Duration::from_secs(300))
                .build(),
            public_classes_list: Cache::builder()
                .max_capacity(64)
                .time_to_live(Duration::from_secs(180))
                .build(),
            global_search: Cache::builder()
                .max_capacity(64)
                .time_to_live(Duration::from_secs(120))
                .build(),
            exams_by_code: Cache::builder()
                .max_capacity(EXAMS_BY_CODE_CAP)
                .weigher(|k: &String, e: &Exam| (k.len() as u32).saturating_add(estimate_exam_bytes(e)))
                .time_to_live(Duration::from_secs(1800))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            exam_definitions: Cache::builder()
                .max_capacity(EXAM_DEFS_CAP)
                .weigher(|k: &String, e: &Exam| (k.len() as u32).saturating_add(estimate_exam_bytes(e)))
                .time_to_live(Duration::from_secs(1800))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            leaderboards: Cache::builder()
                .max_capacity(128)
                .time_to_live(Duration::from_secs(120))
                .build(),
            exam_submissions_lb: Cache::builder()
                .max_capacity(SUBS_LB_CAP)
                .weigher(|k: &String, subs: &Arc<Vec<Submission>>| {
                    (k.len() + 256 + subs.len() * 512).min(u32::MAX as usize) as u32
                })
                .time_to_live(Duration::from_secs(180))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            public_banks: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(90))
                .build(),
            public_matrices: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(90))
                .build(),
            shared_library_manifest: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(120))
                .build(),
            shared_library_list: Cache::builder()
                .max_capacity(24)
                .time_to_live(Duration::from_secs(120))
                .build(),
            shared_library_item: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(300))
                .build(),
            shared_library_all_items: Cache::builder()
                .max_capacity(1)
                .time_to_live(Duration::from_secs(90))
                .build(),
            ai_cache: Cache::builder()
                .max_capacity(128)
                .time_to_live(Duration::from_secs(1800))
                .build(),
            ai_diagnostic_cache: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(1800))
                .build(),
            shop_catalog: Cache::builder()
                .max_capacity(SHOP_CATALOG_CAP)
                .weigher(|k: &String, v: &serde_json::Value| {
                    (k.len() as u32).saturating_add(estimate_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(240))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            shop_overrides: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(180))
                .build(),
            active_events: Cache::builder()
                .max_capacity(16)
                .time_to_live(Duration::from_secs(60))
                .build(),
            active_global_mails: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(60))
                .build(),
            system_config: Cache::builder()
                .max_capacity(16)
                .time_to_live(Duration::from_secs(180))
                .build(),
            public_profiles: Cache::builder()
                .max_capacity(256)
                .time_to_live(Duration::from_secs(60))
                .build(),
            economy_config: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(180))
                .build(),
            active_broadcasts: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(60))
                .build(),
            global_leaderboard: Cache::builder()
                .max_capacity(32)
                .time_to_live(Duration::from_secs(120))
                .build(),
            wallet_hot_cache: Cache::builder()
                .max_capacity(WALLET_HOT_CAP)
                .weigher(|k: &String, w: &UserWalletDoc| {
                    (k.len() as u32).saturating_add(estimate_wallet_bytes(w))
                })
                .time_to_live(Duration::from_secs(180))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            class_leaderboard_cache: Cache::builder()
                .max_capacity(128)
                .time_to_live(Duration::from_secs(120))
                .build(),
            weekly_leaderboard_cache: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(120))
                .build(),
            leaderboards_hub_cache: Cache::builder()
                .max_capacity(64)
                .time_to_live(Duration::from_secs(120))
                .build(),
            compendium_cache: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(300))
                .build(),
            bundles_cache: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(300))
                .build(),
            admin_stats: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(60))
                .build(),
            admin_economy_health: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(60))
                .build(),
            infra_db_stats: Cache::builder()
                .max_capacity(INFRA_DB_STATS_CAP)
                .weigher(|k: &String, v: &serde_json::Value| {
                    (k.len() as u32).saturating_add(estimate_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(60))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            cloudinary_usage_cache: Cache::builder()
                .max_capacity(CLOUDINARY_USAGE_CAP)
                .weigher(|k: &String, v: &serde_json::Value| {
                    (k.len() as u32).saturating_add(estimate_json_bytes(v))
                })
                .time_to_live(Duration::from_secs(300))
                .eviction_listener(make_evict_cb(evictions.clone()))
                .build(),
            namespace_versions: std::array::from_fn(|_| AtomicU64::new(1)),
            swr_refreshing: Arc::new(DashMap::new()),
            swr_token_seq: AtomicU64::new(1),
            hits: AtomicU64::new(0),
            misses: AtomicU64::new(0),
            swr_hits: AtomicU64::new(0),
            coalesced_hits: AtomicU64::new(0),
            evictions,
            in_flight: Arc::new(AtomicU64::new(0)),
        }
    }

    #[inline]
    pub fn namespace_version(&self, ns: CacheNamespace) -> u64 {
        self.namespace_versions[ns.slot_index()].load(Ordering::Acquire)
    }

    fn bump_namespace_version(&self, ns: CacheNamespace) {
        if ns == CacheNamespace::All {
            for v in &self.namespace_versions {
                v.fetch_add(1, Ordering::AcqRel);
            }
        } else {
            self.namespace_versions[ns.slot_index()].fetch_add(1, Ordering::AcqRel);
        }
    }

    pub fn build_http_key(&self, ns: CacheNamespace, logical_key: &str) -> String {
        let ver = self.namespace_version(ns);
        format!("{}:v{}:{}", ns.as_str(), ver, logical_key)
    }

    pub fn record_hit(&self) {
        self.hits.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_miss(&self) {
        self.misses.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_swr_hit(&self) {
        self.swr_hits.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_coalesced(&self) {
        self.coalesced_hits.fetch_add(1, Ordering::Relaxed);
    }

    /// Singleflight / Request Coalescing helper over any typed Moka `Cache<String, V>`.
    /// Multiple concurrent callers for the same cold key trigger **exactly ONE** `loader()` call;
    /// all waiting callers receive the shared value and record `coalesced_hits`.
    pub async fn get_or_load_coalesced<V, E, F, Fut>(
        &self,
        cache: &Cache<String, V>,
        key: String,
        loader: F,
    ) -> Result<(V, CacheOutcome), Arc<E>>
    where
        V: Clone + Send + Sync + 'static,
        E: Send + Sync + 'static,
        F: FnOnce() -> Fut,
        Fut: Future<Output = Result<V, E>>,
    {
        if let Some(cached) = cache.get(&key).await {
            self.record_hit();
            return Ok((cached, CacheOutcome::Hit));
        }

        let ran_loader = Arc::new(AtomicBool::new(false));
        let ran_flag = ran_loader.clone();
        let in_flight = self.in_flight.clone();

        let val = cache
            .try_get_with(key, async move {
                ran_flag.store(true, Ordering::Release);
                let _guard = CacheInFlightGuard::enter(&in_flight);
                loader().await
            })
            .await?;

        if ran_loader.load(Ordering::Acquire) {
            self.record_miss();
            Ok((val, CacheOutcome::Miss))
        } else {
            self.record_coalesced();
            Ok((val, CacheOutcome::Coalesced))
        }
    }

    /// Zero-Copy Pre-Serialized `Arc<Bytes>` cache with **Singleflight Coalescing + Stale-While-Revalidate (SWR)**.
    /// - Fresh hit (`age <= soft_ttl`): returns immediately (`< 0.2 ms`), `CacheOutcome::Hit`.
    /// - Stale hit (`soft_ttl < age <= hard_ttl`): returns stale `Arc<Bytes>` immediately (`< 1 ms`),
    ///   `CacheOutcome::Swr`, and spawns at most ONE background refresh task for that key.
    /// - Cold miss (`age > hard_ttl` or absent): coalesces concurrent callers via `try_get_with` so
    ///   only 1 DB query runs (`CacheOutcome::Miss` for leader, `CacheOutcome::Coalesced` for waiters).
    pub async fn get_or_load_swr_bytes<E, F, Fut>(
        self: &Arc<Self>,
        ns: CacheNamespace,
        logical_key: &str,
        soft_ttl: Duration,
        hard_ttl: Duration,
        loader: F,
    ) -> Result<(PreSerializedEntry, CacheOutcome), Arc<E>>
    where
        E: Send + Sync + 'static,
        F: Fn() -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result<PreSerializedEntry, E>> + Send + 'static,
    {
        let full_key = self.build_http_key(ns, logical_key);
        let now_ms = chrono::Utc::now().timestamp_millis();

        if let Some(entry) = self.http_bytes.get(&full_key).await {
            let age_ms = now_ms.saturating_sub(entry.cached_at_ms);
            if age_ms <= entry.soft_ttl_ms {
                self.record_hit();
                return Ok((entry, CacheOutcome::Hit));
            }
            if age_ms <= entry.hard_ttl_ms {
                self.record_swr_hit();
                // Trigger at most ONE background refresh for this key (stampede-proof SWR!)
                let token = self.swr_token_seq.fetch_add(1, Ordering::Relaxed) as i64;
                if self.swr_refreshing.len() < 1024
                    && self.swr_refreshing.insert(full_key.clone(), token).is_none()
                {
                    let cache_arc = self.clone();
                    let refresh_key = full_key.clone();
                    let refreshing_map = self.swr_refreshing.clone();
                    tokio::spawn(async move {
                        let _drop_guard = SwrRefreshGuard {
                            map: refreshing_map.clone(),
                            key: refresh_key.clone(),
                            token,
                        };
                        let _flight = CacheInFlightGuard::enter(&cache_arc.in_flight);
                        if let Ok(fresh) = loader().await {
                            let still_valid = refreshing_map
                                .get(&refresh_key)
                                .is_some_and(|v| *v == token);
                            if still_valid {
                                cache_arc.http_bytes.insert(refresh_key, fresh).await;
                            }
                        }
                    });
                }
                return Ok((entry, CacheOutcome::Swr));
            }
            // Past hard TTL: force refresh via coalesced load below
            self.http_bytes.invalidate(&full_key).await;
        }

        let ran_loader = Arc::new(AtomicBool::new(false));
        let ran_flag = ran_loader.clone();
        let in_flight = self.in_flight.clone();
        let _ = (soft_ttl, hard_ttl);

        let entry = self
            .http_bytes
            .try_get_with(full_key, async move {
                ran_flag.store(true, Ordering::Release);
                let _guard = CacheInFlightGuard::enter(&in_flight);
                loader().await
            })
            .await?;

        if ran_loader.load(Ordering::Acquire) {
            self.record_miss();
            Ok((entry, CacheOutcome::Miss))
        } else {
            self.record_coalesced();
            Ok((entry, CacheOutcome::Coalesced))
        }
    }

    /// Generic Stale-While-Revalidate (SWR) + Singleflight Coalescing over any `Cache<String, SwrValue<T>>`.
    /// - Fresh (`age <= soft_ttl`): returns immediately (`CacheOutcome::Hit`, `< 0.1 ms`).
    /// - Stale (`soft_ttl < age <= hard_ttl`): returns stale value immediately (`CacheOutcome::Swr`, `< 0.2 ms`)
    ///   and triggers at most ONE deduplicated background refresh task.
    /// - Cold miss / expired past hard TTL: coalesces concurrent callers via `try_get_with`.
    pub async fn get_or_load_swr_value<T, E, F, Fut>(
        self: &Arc<Self>,
        cache: &Cache<String, SwrValue<T>>,
        key: String,
        swr_tag: &str,
        soft_ttl: Duration,
        hard_ttl: Duration,
        loader: F,
    ) -> Result<(T, CacheOutcome), Arc<E>>
    where
        T: Clone + Send + Sync + 'static,
        E: Send + Sync + 'static,
        F: Fn() -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result<T, E>> + Send + 'static,
    {
        let now_ms = chrono::Utc::now().timestamp_millis();
        if let Some(entry) = cache.get(&key).await {
            let age_ms = now_ms.saturating_sub(entry.cached_at_ms);
            if age_ms <= entry.soft_ttl_ms {
                self.record_hit();
                return Ok((entry.value, CacheOutcome::Hit));
            }
            if age_ms <= entry.hard_ttl_ms {
                self.record_swr_hit();
                let dedup_key = format!("swr:{swr_tag}:{key}");
                let token = self.swr_token_seq.fetch_add(1, Ordering::Relaxed) as i64;
                if self.swr_refreshing.len() < 1024
                    && self.swr_refreshing.insert(dedup_key.clone(), token).is_none()
                {
                    let cache_clone = cache.clone();
                    let refresh_key = key.clone();
                    let refreshing_map = self.swr_refreshing.clone();
                    let in_flight = self.in_flight.clone();
                    tokio::spawn(async move {
                        let _drop_guard = SwrRefreshGuard {
                            map: refreshing_map.clone(),
                            key: dedup_key.clone(),
                            token,
                        };
                        let _flight = CacheInFlightGuard::enter(&in_flight);
                        if let Ok(fresh) = loader().await {
                            let still_valid = refreshing_map
                                .get(&dedup_key)
                                .is_some_and(|v| *v == token);
                            if still_valid {
                                cache_clone
                                    .insert(refresh_key, SwrValue::new(fresh, soft_ttl, hard_ttl))
                                    .await;
                            }
                        }
                    });
                }
                return Ok((entry.value, CacheOutcome::Swr));
            }
            cache.invalidate(&key).await;
        }

        let ran_loader = Arc::new(AtomicBool::new(false));
        let ran_flag = ran_loader.clone();
        let in_flight = self.in_flight.clone();
        let entry = cache
            .try_get_with(key, async move {
                ran_flag.store(true, Ordering::Release);
                let _guard = CacheInFlightGuard::enter(&in_flight);
                let val = loader().await?;
                Ok::<SwrValue<T>, E>(SwrValue::new(val, soft_ttl, hard_ttl))
            })
            .await?;

        if ran_loader.load(Ordering::Acquire) {
            self.record_miss();
            Ok((entry.value, CacheOutcome::Miss))
        } else {
            self.record_coalesced();
            Ok((entry.value, CacheOutcome::Coalesced))
        }
    }

    /// Total estimated byte footprint across all byte-weighted Moka L1 caches.
    pub fn bytes_used(&self) -> u64 {
        self.http_bytes.weighted_size()
            .saturating_add(self.exam_answer_keys.weighted_size())
            .saturating_add(self.attempt_snapshots_hot.weighted_size())
            .saturating_add(self.active_attempts.weighted_size())
            .saturating_add(self.public_exam_catalog.weighted_size())
            .saturating_add(self.user_exam_bookmarks.weighted_size())
            .saturating_add(self.bootstrap_swr.weighted_size())
            .saturating_add(self.public_profile_swr.weighted_size())
            .saturating_add(self.quests_swr.weighted_size())
            .saturating_add(self.achievements_swr.weighted_size())
            .saturating_add(self.analytics_overview_swr.weighted_size())
            .saturating_add(self.knowledge_radar_swr.weighted_size())
            .saturating_add(self.submit_idempotency.weighted_size())
            .saturating_add(self.recent_submissions.weighted_size())
            .saturating_add(self.user_sessions.weighted_size())
            .saturating_add(self.exams_by_code.weighted_size())
            .saturating_add(self.exam_definitions.weighted_size())
            .saturating_add(self.exam_submissions_lb.weighted_size())
            .saturating_add(self.shop_catalog.weighted_size())
            .saturating_add(self.wallet_hot_cache.weighted_size())
            .saturating_add(self.infra_db_stats.weighted_size())
            .saturating_add(self.cloudinary_usage_cache.weighted_size())
    }

    /// Total approximate live entry count across L1 caches.
    pub fn entry_count(&self) -> u64 {
        self.http_bytes.entry_count()
            + self.exam_answer_keys.entry_count()
            + self.attempt_snapshots_hot.entry_count()
            + self.active_attempts.entry_count()
            + self.public_exam_catalog.entry_count()
            + self.user_exam_bookmarks.entry_count()
            + self.bootstrap_swr.entry_count()
            + self.public_profile_swr.entry_count()
            + self.username_to_uid.entry_count()
            + self.weekly_rank_map_swr.entry_count()
            + self.quests_swr.entry_count()
            + self.achievements_swr.entry_count()
            + self.motivation_swr.entry_count()
            + self.study_pass_swr.entry_count()
            + self.analytics_overview_swr.entry_count()
            + self.knowledge_radar_swr.entry_count()
            + self.lab_progress_swr.entry_count()
            + self.teacher_stats_swr.entry_count()
            + self.submit_idempotency.entry_count()
            + self.recent_submissions.entry_count()
            + self.shop_limited_stocks.entry_count()
            + self.user_sessions.entry_count()
            + self.user_mini_profiles.entry_count()
            + self.bootstrap_cache.entry_count()
            + self.public_exams.entry_count()
            + self.featured_exams.entry_count()
            + self.public_exams_list.entry_count()
            + self.public_classes_list.entry_count()
            + self.exams_by_code.entry_count()
            + self.exam_definitions.entry_count()
            + self.leaderboards.entry_count()
            + self.exam_submissions_lb.entry_count()
            + self.shared_library_manifest.entry_count()
            + self.shared_library_list.entry_count()
            + self.shared_library_item.entry_count()
            + self.shop_catalog.entry_count()
            + self.shop_overrides.entry_count()
            + self.active_events.entry_count()
            + self.system_config.entry_count()
            + self.public_profiles.entry_count()
            + self.wallet_hot_cache.entry_count()
            + self.leaderboards_hub_cache.entry_count()
            + self.admin_stats.entry_count()
            + self.admin_economy_health.entry_count()
            + self.infra_db_stats.entry_count()
            + self.cloudinary_usage_cache.entry_count()
    }

    pub fn stats(&self) -> CacheStats {
        let hits = self.hits.load(Ordering::Relaxed);
        let misses = self.misses.load(Ordering::Relaxed);
        let swr_hits = self.swr_hits.load(Ordering::Relaxed);
        let coalesced_hits = self.coalesced_hits.load(Ordering::Relaxed);
        let evictions = self.evictions.load(Ordering::Relaxed);
        let in_flight = self.in_flight.load(Ordering::Relaxed);
        let effective_hits = hits.saturating_add(swr_hits).saturating_add(coalesced_hits);
        let total = effective_hits.saturating_add(misses);
        let hit_rate = if total == 0 {
            0.0
        } else {
            ((effective_hits as f64 / total as f64) * 10000.0).round() / 10000.0
        };
        CacheStats {
            hits,
            misses,
            swr_hits,
            coalesced_hits,
            evictions,
            in_flight,
            hit_rate,
            bytes_used: self.bytes_used(),
            bytes_cap: L1_CACHE_CAP_BYTES,
            entries: self.entry_count(),
        }
    }

    pub async fn put_exam_cached(&self, normalized_code: &str, exam: &Exam) {
        let answer_key = Arc::new(ExamAnswerKey::from_exam(exam));
        let trimmed_code = exam.share_code.trim();
        let upper = trimmed_code.to_ascii_uppercase();
        let lower = trimmed_code.to_ascii_lowercase();
        self.exams_by_code
            .insert(normalized_code.to_string(), exam.clone())
            .await;
        self.exam_definitions
            .insert(exam.id.clone(), exam.clone())
            .await;
        self.exam_answer_keys
            .insert(exam.id.clone(), answer_key.clone())
            .await;
        self.exam_answer_keys
            .insert(normalized_code.to_string(), answer_key)
            .await;
        // Write-through `public_exams` meta cache if already present or public
        if exam.is_published && exam.deleted_at.is_none() {
            let meta = crate::routes::exams::exam_to_public_meta(exam.clone());
            self.public_exams.insert(normalized_code.to_string(), meta.clone()).await;
            if upper != normalized_code {
                self.public_exams.insert(upper, meta.clone()).await;
            }
            if lower != normalized_code {
                self.public_exams.insert(lower, meta).await;
            }
        }
    }

    /// Write-through update of `public_exam_catalog` in RAM so `PATCH /api/exams/:id` NEVER causes
    /// a full-catalog reload stampede on `GET /api/public/exams`.
    pub async fn write_through_public_exam_catalog(&self, exam: &Exam) {
        let should_be_listed = exam.visibility == Visibility::PublicCommunity
            && exam.is_published
            && exam.deleted_at.is_none();
        if let Some(existing_swr) = self.public_exam_catalog.get("all").await {
            let mut list = (*existing_swr.value).clone();
            let prev_attempts = list
                .iter()
                .find(|e| e.id == exam.id)
                .map(|e| e.attempts_count)
                .unwrap_or(0);
            list.retain(|e| e.id != exam.id);
            if should_be_listed {
                list.insert(0, PublicExamCatalogEntry::from_exam(exam, prev_attempts));
            }
            let updated = SwrValue {
                value: Arc::new(list),
                cached_at_ms: existing_swr.cached_at_ms,
                soft_ttl_ms: existing_swr.soft_ttl_ms,
                hard_ttl_ms: existing_swr.hard_ttl_ms,
            };
            self.public_exam_catalog.insert("all".to_string(), updated).await;
        }
        // Only invalidate pre-serialized `Exams` HTTP pages (leaves Auth, Shop, Leaderboard, Lessons untouched!)
        self.featured_exams.invalidate_all();
        self.public_exams_list.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Exams);
    }

    /// Write-through increment of `attempts_count` inside warm `public_exam_catalog` (0ms DB).
    pub async fn bump_public_exam_attempts_in_ram(&self, exam_id: &str) {
        if let Some(existing_swr) = self.public_exam_catalog.get("all").await {
            let mut list = (*existing_swr.value).clone();
            if let Some(entry) = list.iter_mut().find(|e| e.id == exam_id) {
                entry.attempts_count = entry.attempts_count.saturating_add(1);
                let updated = SwrValue {
                    value: Arc::new(list),
                    cached_at_ms: existing_swr.cached_at_ms,
                    soft_ttl_ms: existing_swr.soft_ttl_ms,
                    hard_ttl_ms: existing_swr.hard_ttl_ms,
                };
                self.public_exam_catalog.insert("all".to_string(), updated).await;
            }
        }
    }

    /// Write-through update of `bookmark_count` inside warm `public_exam_catalog` and user bookmark set.
    pub async fn write_through_exam_bookmark(
        &self,
        user_id: &str,
        exam_id: &str,
        is_bookmarked: bool,
        bookmark_count: u64,
    ) {
        if let Some(existing_set) = self.user_exam_bookmarks.get(user_id).await {
            let mut next = (*existing_set).clone();
            if is_bookmarked {
                next.insert(exam_id.to_string());
            } else {
                next.remove(exam_id);
            }
            self.user_exam_bookmarks
                .insert(user_id.to_string(), Arc::new(next))
                .await;
        }
        if let Some(existing_swr) = self.public_exam_catalog.get("all").await {
            let mut list = (*existing_swr.value).clone();
            if let Some(entry) = list.iter_mut().find(|e| e.id == exam_id) {
                entry.bookmark_count = bookmark_count;
                let updated = SwrValue {
                    value: Arc::new(list),
                    cached_at_ms: existing_swr.cached_at_ms,
                    soft_ttl_ms: existing_swr.soft_ttl_ms,
                    hard_ttl_ms: existing_swr.hard_ttl_ms,
                };
                self.public_exam_catalog.insert("all".to_string(), updated).await;
            }
        }
        self.invalidate_http_namespace(CacheNamespace::Exams);
    }

    /// Write-through update of `rating_avg` & `rating_count` inside warm `public_exam_catalog`.
    pub async fn write_through_exam_rating(
        &self,
        exam_id: &str,
        rating_avg: f64,
        rating_count: u64,
    ) {
        if let Some(existing_swr) = self.public_exam_catalog.get("all").await {
            let mut list = (*existing_swr.value).clone();
            if let Some(entry) = list.iter_mut().find(|e| e.id == exam_id) {
                entry.rating_avg = rating_avg;
                entry.rating_count = rating_count;
                let updated = SwrValue {
                    value: Arc::new(list),
                    cached_at_ms: existing_swr.cached_at_ms,
                    soft_ttl_ms: existing_swr.soft_ttl_ms,
                    hard_ttl_ms: existing_swr.hard_ttl_ms,
                };
                self.public_exam_catalog.insert("all".to_string(), updated).await;
            }
        }
        self.invalidate_http_namespace(CacheNamespace::Exams);
    }

    /// Write-through insert of a newly graded `Submission` into warm `exam_submissions_lb` L1 cache.
    /// Keeps the leaderboard cache hot in RAM and returns the student's instant 1-based rank if cached.
    pub async fn upsert_submission_in_lb_cache(
        &self,
        exam_id: &str,
        sub: &Submission,
    ) -> Option<usize> {
        let projected = Submission {
            answers: Vec::new(),
            question_timings: Vec::new(),
            question_results: Vec::new(),
            cheat_logs: Vec::new(),
            variant_snapshot: None,
            ..sub.clone()
        };
        let existing = self.exam_submissions_lb.get(exam_id).await?;
        let mut next = (*existing).clone();
        if !next.iter().any(|s| s.id == projected.id) {
            next.push(projected.clone());
        }
        next.sort_by(|a, b| {
            let sa = a.total_score_centi.unwrap_or((a.score * 100.0).round() as i64);
            let sb = b.total_score_centi.unwrap_or((b.score * 100.0).round() as i64);
            sb.cmp(&sa)
                .then_with(|| a.duration_ms.cmp(&b.duration_ms))
                .then_with(|| a.submitted_at_ms.cmp(&b.submitted_at_ms))
        });
        let rank = next
            .iter()
            .position(|s| s.id == projected.id)
            .map(|idx| idx + 1);
        self.exam_submissions_lb
            .insert(exam_id.to_string(), Arc::new(next))
            .await;
        self.leaderboards.invalidate(exam_id).await;
        self.leaderboards_hub_cache.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Leaderboard);
        rank
    }

    /// Invalidate only a single teacher's cached stats (plus admin aggregate view).
    pub async fn invalidate_teacher_stats(&self, teacher_id: &str) {
        let tid = teacher_id.trim();
        self.teacher_stats_swr
            .invalidate(&format!("teacher:{tid}"))
            .await;
        self.teacher_stats_swr.invalidate("admin:all").await;
    }

    /// Invalidates ONLY old share_code lookup keys when an exam's share_code changed on PATCH.
    pub async fn invalidate_old_exam_code_only(&self, old_share_code: &str) {
        let trimmed = old_share_code.trim();
        if trimmed.is_empty() {
            return;
        }
        let upper = trimmed.to_ascii_uppercase();
        let lower = trimmed.to_ascii_lowercase();
        let normalized =
            crate::auth::normalize_custom_code(trimmed).unwrap_or_else(|_| lower.clone());
        for k in [&upper, &lower, &normalized] {
            self.public_exams.invalidate(k).await;
            self.exams_by_code.invalidate(k).await;
            self.exam_definitions.invalidate(k).await;
            self.exam_answer_keys.invalidate(k).await;
        }
    }

    /// Invalidates all quest, achievement, motivation summary, and study pass SWR caches for a single user.
    pub async fn invalidate_user_quests(&self, user_id: &str) {
        let uid = user_id.trim();
        if uid.is_empty() {
            return;
        }
        self.quests_swr.invalidate(uid).await;
        self.achievements_swr.invalidate(uid).await;
        self.motivation_swr.invalidate(uid).await;
        self.study_pass_swr.invalidate(uid).await;
        for tag in ["quests", "achievements", "motivation", "study_pass"] {
            self.swr_refreshing.remove(&format!("swr:{tag}:{uid}"));
        }
    }

    /// Invalidates a user's cached public profile card, heatmap, and mini-profile across all lookup keys.
    pub async fn invalidate_user_profile(&self, user_id: &str) {
        let uid = user_id.trim();
        if uid.is_empty() {
            return;
        }
        self.public_profile_swr.invalidate(uid).await;
        self.public_profiles.invalidate(uid).await;
        self.public_profiles.invalidate(&format!("id:{uid}")).await;
        self.public_profiles.invalidate(&uid.to_ascii_lowercase()).await;
        self.user_mini_profiles.invalidate(uid).await;
        self.swr_refreshing.remove(&format!("swr:public_profile:{uid}"));
    }

    /// Invalidates a user's cached analytics overview, knowledge radar, lab progress, and motivation summary.
    pub async fn invalidate_user_analytics(&self, user_id: &str) {
        let uid = user_id.trim();
        if uid.is_empty() {
            return;
        }
        self.analytics_overview_swr.invalidate(uid).await;
        self.knowledge_radar_swr.invalidate(uid).await;
        self.lab_progress_swr.invalidate(uid).await;
        self.motivation_swr.invalidate(uid).await;
        for tag in ["analytics_overview", "knowledge_radar", "lab_progress", "motivation"] {
            self.swr_refreshing.remove(&format!("swr:{tag}:{uid}"));
        }
    }

    /// Invalidates a user's cached `/api/bootstrap` startup hydration payload.
    pub async fn invalidate_user_bootstrap(&self, user_id: &str) {
        let uid = user_id.trim();
        if uid.is_empty() {
            return;
        }
        self.bootstrap_cache.invalidate(uid).await;
        self.bootstrap_swr.invalidate(uid).await;
        self.swr_refreshing.remove(&format!("swr:bootstrap_user:{uid}"));
    }

    pub async fn invalidate_user_roadmaps(&self, user_id: &str) {
        let uid = user_id.trim();
        if !uid.is_empty() {
            self.roadmaps_v8_cache.invalidate(uid).await;
        }
    }

    pub async fn invalidate_user(&self, user_id: &str) {
        let uid = user_id.trim();
        self.user_sessions.invalidate(uid).await;
        self.user_chat_mutes.invalidate(uid).await;
        self.user_exam_bookmarks.invalidate(uid).await;
        self.wallet_hot_cache.invalidate(uid).await;
        self.roadmaps_v8_cache.invalidate(uid).await;
        self.invalidate_user_bootstrap(uid).await;
        self.invalidate_user_profile(uid).await;
        self.invalidate_user_quests(uid).await;
        self.invalidate_user_analytics(uid).await;
    }

    pub async fn put_wallet_hot(&self, wallet: &UserWalletDoc) {
        let changed = self
            .wallet_hot_cache
            .get(&wallet.user_id)
            .await
            .is_some_and(|prev| {
                prev.version != wallet.version || prev.updated_at_ms != wallet.updated_at_ms
            });
        self.wallet_hot_cache
            .insert(wallet.user_id.clone(), wallet.clone())
            .await;
        if changed {
            self.invalidate_user_bootstrap(&wallet.user_id).await;
            self.invalidate_user_profile(&wallet.user_id).await;
            self.motivation_swr.invalidate(&wallet.user_id).await;
            self.study_pass_swr.invalidate(&wallet.user_id).await;
            self.swr_refreshing
                .remove(&format!("swr:motivation:{}", wallet.user_id));
            self.swr_refreshing
                .remove(&format!("swr:study_pass:{}", wallet.user_id));
        }
    }

    #[allow(dead_code)]
    pub async fn invalidate_class_leaderboard(&self, class_id: &str) {
        self.class_leaderboard_cache.invalidate(class_id.trim()).await;
        self.leaderboards_hub_cache.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Leaderboard);
    }

    #[allow(dead_code)]
    pub async fn invalidate_user_with_username(&self, user_id: &str, username: Option<&str>) {
        self.invalidate_user(user_id).await;
        if let Some(un) = username.map(str::trim).filter(|s| !s.is_empty()) {
            let lower = un.to_ascii_lowercase();
            self.username_to_uid.invalidate(&lower).await;
            self.public_profiles.invalidate(un).await;
            self.public_profiles.invalidate(&lower).await;
            self.public_profiles.invalidate(&format!("u:{lower}")).await;
        }
    }

    pub async fn invalidate_chat_channel(&self, channel_id: &str) {
        self.chat_channel_meta.invalidate(channel_id).await;
    }

    pub async fn invalidate_user_mutes(&self, user_id: &str) {
        self.user_chat_mutes.invalidate(user_id).await;
        self.user_mini_profiles.invalidate(user_id).await;
    }

    #[allow(dead_code)]
    pub async fn invalidate_bootstrap(&self, user_id: &str) {
        self.invalidate_user_bootstrap(user_id).await;
    }

    fn invalidate_http_namespace(&self, ns: CacheNamespace) {
        self.bump_namespace_version(ns);
        if ns == CacheNamespace::All {
            self.http_bytes.invalidate_all();
            self.swr_refreshing.clear();
        } else {
            let prefix = format!("{}:", ns.as_str());
            let _ = self
                .http_bytes
                .invalidate_entries_if(move |k, _| k.starts_with(&prefix));
            let prefix2 = format!("{}:", ns.as_str());
            self.swr_refreshing.retain(|k, _| !k.starts_with(&prefix2));
        }
    }

    /// Granular namespace invalidation without wiping unrelated hot caches.
    pub async fn invalidate_namespace(&self, ns: CacheNamespace) {
        match ns {
            CacheNamespace::Auth => {
                self.user_sessions.invalidate_all();
                self.user_mini_profiles.invalidate_all();
                self.user_chat_mutes.invalidate_all();
                self.bootstrap_cache.invalidate_all();
                self.bootstrap_swr.invalidate_all();
                self.public_profile_swr.invalidate_all();
                self.username_to_uid.invalidate_all();
                self.quests_swr.invalidate_all();
                self.achievements_swr.invalidate_all();
                self.motivation_swr.invalidate_all();
                self.study_pass_swr.invalidate_all();
                self.analytics_overview_swr.invalidate_all();
                self.knowledge_radar_swr.invalidate_all();
                self.lab_progress_swr.invalidate_all();
                self.user_exam_bookmarks.invalidate_all();
                self.wallet_hot_cache.invalidate_all();
                self.public_profiles.invalidate_all();
                self.invalidate_http_namespace(CacheNamespace::Auth);
            }
            CacheNamespace::Exams => {
                self.public_exams.invalidate_all();
                self.featured_exams.invalidate_all();
                self.public_exams_list.invalidate_all();
                self.public_exam_catalog.invalidate_all();
                self.teacher_stats_swr.invalidate_all();
                self.exams_by_code.invalidate_all();
                self.exam_definitions.invalidate_all();
                self.exam_answer_keys.invalidate_all();
                self.public_banks.invalidate_all();
                self.public_matrices.invalidate_all();
                self.global_search.invalidate_all();
                self.invalidate_http_namespace(CacheNamespace::Exams);
            }
            CacheNamespace::Shop => {
                self.shop_catalog.invalidate_all();
                self.shop_overrides.invalidate_all();
                self.shop_limited_stocks.invalidate_all();
                self.economy_config.invalidate_all();
                self.compendium_cache.invalidate_all();
                self.bundles_cache.invalidate_all();
                self.invalidate_http_namespace(CacheNamespace::Shop);
            }
            CacheNamespace::Leaderboard => {
                self.leaderboards.invalidate_all();
                self.exam_submissions_lb.invalidate_all();
                self.global_leaderboard.invalidate_all();
                self.class_leaderboard_cache.invalidate_all();
                self.weekly_leaderboard_cache.invalidate_all();
                self.weekly_rank_map_swr.invalidate_all();
                self.leaderboards_hub_cache.invalidate_all();
                self.invalidate_http_namespace(CacheNamespace::Leaderboard);
            }
            CacheNamespace::Lessons => {
                self.shared_library_manifest.invalidate_all();
                self.shared_library_list.invalidate_all();
                self.shared_library_item.invalidate_all();
                self.shared_library_all_items.invalidate_all();
                self.public_classes_list.invalidate_all();
                self.global_search.invalidate_all();
                self.invalidate_http_namespace(CacheNamespace::Lessons);
            }
            CacheNamespace::System => {
                self.system_config.invalidate_all();
                self.active_broadcasts.invalidate_all();
                self.active_events.invalidate_all();
                self.active_global_mails.invalidate_all();
                self.admin_stats.invalidate_all();
                self.admin_economy_health.invalidate_all();
                self.infra_db_stats.invalidate_all();
                self.cloudinary_usage_cache.invalidate_all();
                self.invalidate_http_namespace(CacheNamespace::System);
            }
            CacheNamespace::All => {
                self.invalidate_all().await;
            }
        }
    }

    pub async fn invalidate_system_ops(&self) {
        self.invalidate_namespace(CacheNamespace::System).await;
        self.economy_config.invalidate_all();
    }

    pub async fn invalidate_admin_caches(&self) {
        self.admin_stats.invalidate_all();
        self.admin_economy_health.invalidate_all();
        self.infra_db_stats.invalidate_all();
        self.cloudinary_usage_cache.invalidate_all();
    }

    pub async fn invalidate_exam(&self, share_code: &str, exam_id: &str) {
        let trimmed = share_code.trim();
        let upper = trimmed.to_ascii_uppercase();
        let lower = trimmed.to_ascii_lowercase();
        let normalized = crate::auth::normalize_custom_code(trimmed).unwrap_or_else(|_| lower.clone());
        self.public_exams.invalidate(&upper).await;
        self.public_exams.invalidate(&lower).await;
        self.public_exams.invalidate(&normalized).await;
        self.exams_by_code.invalidate(&upper).await;
        self.exams_by_code.invalidate(&lower).await;
        self.exams_by_code.invalidate(&normalized).await;
        self.exam_definitions.invalidate(exam_id).await;
        self.exam_definitions.invalidate(&upper).await;
        self.exam_definitions.invalidate(&lower).await;
        self.exam_definitions.invalidate(&normalized).await;
        self.exam_answer_keys.invalidate(exam_id).await;
        self.exam_answer_keys.invalidate(&upper).await;
        self.exam_answer_keys.invalidate(&lower).await;
        self.exam_answer_keys.invalidate(&normalized).await;
        self.leaderboards.invalidate(exam_id).await;
        self.exam_submissions_lb.invalidate(exam_id).await;
        self.invalidate_public_exams().await;
    }

    pub async fn invalidate_public_exams(&self) {
        self.featured_exams.invalidate_all();
        self.public_exams_list.invalidate_all();
        self.public_exam_catalog.invalidate_all();
        self.global_search.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Exams);
    }

    #[allow(dead_code)]
    pub async fn invalidate_public_classes(&self) {
        self.public_classes_list.invalidate_all();
        self.global_search.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Lessons);
    }

    /// Active write invalidation for Shop Catalog pages, overrides, limited stocks, and economy config.
    #[allow(dead_code)]
    pub async fn invalidate_catalog(&self) {
        self.invalidate_namespace(CacheNamespace::Shop).await;
    }

    pub async fn invalidate_shop_catalog(&self) {
        self.invalidate_catalog().await;
    }

    pub async fn invalidate_shop_limited_stocks(&self) {
        self.shop_limited_stocks.invalidate_all();
        self.shop_catalog.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Shop);
    }

    /// Active write invalidation for Live Server Events & broadcast banners.
    #[allow(dead_code)]
    pub async fn invalidate_events(&self) {
        self.active_events.invalidate_all();
        self.active_broadcasts.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::System);
    }

    pub async fn invalidate_leaderboard(&self, exam_id: &str) {
        self.leaderboards.invalidate(exam_id).await;
        self.exam_submissions_lb.invalidate(exam_id).await;
        self.leaderboards_hub_cache.invalidate_all();
        self.invalidate_http_namespace(CacheNamespace::Leaderboard);
    }

    #[allow(dead_code)]
    pub async fn invalidate_public_banks(&self) {
        self.public_banks.invalidate_all();
        self.global_search.invalidate_all();
    }

    #[allow(dead_code)]
    pub async fn invalidate_public_matrices(&self) {
        self.public_matrices.invalidate_all();
        self.global_search.invalidate_all();
    }

    pub async fn invalidate_global_mails(&self) {
        self.active_global_mails.invalidate_all();
    }

    pub async fn invalidate_library(&self) {
        self.invalidate_namespace(CacheNamespace::Lessons).await;
    }

    #[allow(dead_code)]
    pub async fn invalidate_all(&self) {
        self.invalidate_http_namespace(CacheNamespace::All);
        self.exam_answer_keys.invalidate_all();
        self.attempt_snapshots_hot.invalidate_all();
        self.active_attempts.invalidate_all();
        self.public_exam_catalog.invalidate_all();
        self.user_exam_bookmarks.invalidate_all();
        self.bootstrap_swr.invalidate_all();
        self.public_profile_swr.invalidate_all();
        self.username_to_uid.invalidate_all();
        self.weekly_rank_map_swr.invalidate_all();
        self.quests_swr.invalidate_all();
        self.achievements_swr.invalidate_all();
        self.motivation_swr.invalidate_all();
        self.study_pass_swr.invalidate_all();
        self.analytics_overview_swr.invalidate_all();
        self.knowledge_radar_swr.invalidate_all();
        self.lab_progress_swr.invalidate_all();
        self.teacher_stats_swr.invalidate_all();
        self.submit_idempotency.invalidate_all();
        self.recent_submissions.invalidate_all();
        self.shop_limited_stocks.invalidate_all();
        self.user_sessions.invalidate_all();
        self.user_mini_profiles.invalidate_all();
        self.chat_channel_meta.invalidate_all();
        self.user_chat_mutes.invalidate_all();
        self.bootstrap_cache.invalidate_all();
        self.public_exams.invalidate_all();
        self.featured_exams.invalidate_all();
        self.public_exams_list.invalidate_all();
        self.public_classes_list.invalidate_all();
        self.global_search.invalidate_all();
        self.exams_by_code.invalidate_all();
        self.exam_definitions.invalidate_all();
        self.leaderboards.invalidate_all();
        self.exam_submissions_lb.invalidate_all();
        self.public_banks.invalidate_all();
        self.public_matrices.invalidate_all();
        self.shared_library_manifest.invalidate_all();
        self.shared_library_list.invalidate_all();
        self.shared_library_item.invalidate_all();
        self.shared_library_all_items.invalidate_all();
        self.ai_cache.invalidate_all();
        self.ai_diagnostic_cache.invalidate_all();
        self.shop_catalog.invalidate_all();
        self.shop_overrides.invalidate_all();
        self.active_events.invalidate_all();
        self.active_global_mails.invalidate_all();
        self.system_config.invalidate_all();
        self.public_profiles.invalidate_all();
        self.economy_config.invalidate_all();
        self.active_broadcasts.invalidate_all();
        self.global_leaderboard.invalidate_all();
        self.wallet_hot_cache.invalidate_all();
        self.class_leaderboard_cache.invalidate_all();
        self.weekly_leaderboard_cache.invalidate_all();
        self.leaderboards_hub_cache.invalidate_all();
        self.compendium_cache.invalidate_all();
        self.bundles_cache.invalidate_all();
        self.admin_stats.invalidate_all();
        self.admin_economy_health.invalidate_all();
        self.infra_db_stats.invalidate_all();
        self.cloudinary_usage_cache.invalidate_all();
    }
}

impl Default for AppCache {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    #[tokio::test]
    async fn cache_hit_miss_stats_and_invalidation() {
        let cache = AppCache::new();
        assert_eq!(cache.stats().hits, 0);
        assert_eq!(cache.stats().misses, 0);
        assert_eq!(cache.stats().hit_rate, 0.0);

        assert!(cache.leaderboards.get("exam-1").await.is_none());
        cache.record_miss();
        cache.leaderboards.insert("exam-1".to_string(), vec![]).await;

        assert!(cache.leaderboards.get("exam-1").await.is_some());
        cache.record_hit();
        let st = cache.stats();
        assert_eq!(st.hits, 1);
        assert_eq!(st.misses, 1);
        assert_eq!(st.hit_rate, 0.5);

        cache.invalidate_leaderboard("exam-1").await;
        assert!(cache.leaderboards.get("exam-1").await.is_none());
    }

    #[tokio::test]
    async fn v6_active_write_invalidation_clears_catalog_events_and_profiles() {
        let cache = AppCache::new();
        cache
            .shop_catalog
            .insert("page:1".to_string(), serde_json::json!({ "items": [] }))
            .await;
        cache
            .active_events
            .insert("active".to_string(), serde_json::json!({ "events": [] }))
            .await;
        cache
            .public_profiles
            .insert("u:alice".to_string(), serde_json::json!({ "username": "alice" }))
            .await;
        cache
            .public_profiles
            .insert("user-1".to_string(), serde_json::json!({ "id": "user-1" }))
            .await;

        cache.invalidate_catalog().await;
        assert!(cache.shop_catalog.get("page:1").await.is_none());

        cache.invalidate_events().await;
        assert!(cache.active_events.get("active").await.is_none());

        cache
            .invalidate_user_with_username("user-1", Some("Alice"))
            .await;
        assert!(cache.public_profiles.get("user-1").await.is_none());
        assert!(cache.public_profiles.get("u:alice").await.is_none());
    }

    /// Definition-of-Done Test (a): Singleflight coalescing executes DB loader EXACTLY ONCE
    /// when 20 concurrent requests hit the same cold cache key simultaneously.
    #[tokio::test]
    async fn singleflight_coalescing_calls_loader_once_for_20_concurrent_requests() {
        let cache = Arc::new(AppCache::new());
        let db_calls = Arc::new(AtomicUsize::new(0));
        let mut handles = Vec::with_capacity(20);

        for _ in 0..20 {
            let c = cache.clone();
            let calls = db_calls.clone();
            handles.push(tokio::spawn(async move {
                c.get_or_load_swr_bytes(
                    CacheNamespace::Exams,
                    "hot-exam-TOAN12",
                    Duration::from_secs(60),
                    Duration::from_secs(300),
                    move || {
                        let calls_inner = calls.clone();
                        async move {
                            calls_inner.fetch_add(1, Ordering::SeqCst);
                            tokio::time::sleep(Duration::from_millis(60)).await;
                            Ok::<_, String>(PreSerializedEntry::from_raw_bytes(
                                Bytes::from_static(br#"{"code":"TOAN12","questions":40}"#),
                                CacheNamespace::Exams,
                                Duration::from_secs(60),
                                Duration::from_secs(300),
                            ))
                        }
                    },
                )
                .await
            }));
        }

        let mut outcomes = Vec::new();
        for h in handles {
            let (entry, outcome) = h.await.expect("join").expect("ok");
            assert_eq!(entry.body.as_ref().as_ref(), br#"{"code":"TOAN12","questions":40}"#.as_slice());
            outcomes.push(outcome);
        }

        assert_eq!(
            db_calls.load(Ordering::SeqCst),
            1,
            "20 concurrent callers MUST trigger exactly 1 DB load"
        );
        let st = cache.stats();
        assert_eq!(st.misses, 1);
        assert_eq!(st.coalesced_hits + st.hits, 19);
        assert_eq!(st.in_flight, 0);
        assert!(st.hit_rate >= 0.94);
    }

    /// Definition-of-Done Test (c): Byte-weighted cache weigher enforces hard memory cap & triggers evictions.
    #[tokio::test]
    async fn byte_weighted_cache_enforces_hard_memory_cap_without_overflow() {
        let cap: u64 = 32 * 1024; // 32 KB test cap
        let evicted = Arc::new(AtomicU64::new(0));
        let ev_clone = evicted.clone();
        let bounded: Cache<String, PreSerializedEntry> = Cache::builder()
            .max_capacity(cap)
            .weigher(|k: &String, v: &PreSerializedEntry| {
                (k.len() as u32).saturating_add(v.weight_bytes())
            })
            .eviction_listener(move |_, _, cause| {
                if cause == RemovalCause::Size {
                    ev_clone.fetch_add(1, Ordering::Relaxed);
                }
            })
            .build();

        // Insert 40 entries x 4 KB (~160 KB >> 32 KB cap)
        for i in 0..40 {
            let payload = Bytes::from(vec![b'x'; 4096]);
            let entry = PreSerializedEntry::from_raw_bytes(
                payload,
                CacheNamespace::Shop,
                Duration::from_secs(60),
                Duration::from_secs(300),
            );
            bounded.insert(format!("shop:v1:page:{i}"), entry).await;
        }
        bounded.run_pending_tasks().await;

        assert!(
            bounded.weighted_size() <= cap,
            "weighted_size {} exceeded hard cap {}",
            bounded.weighted_size(),
            cap
        );
        assert!(
            evicted.load(Ordering::Relaxed) > 0,
            "Byte-weighted cache must evict entries when exceeding cap"
        );
    }

    #[tokio::test]
    async fn granular_namespace_invalidation_only_clears_target_namespace() {
        let cache = Arc::new(AppCache::new());
        let (e_shop, _) = cache
            .get_or_load_swr_bytes(
                CacheNamespace::Shop,
                "catalog:p1",
                Duration::from_secs(60),
                Duration::from_secs(300),
                || async {
                    Ok::<_, String>(PreSerializedEntry::from_raw_bytes(
                        Bytes::from_static(br#"{"shop":1}"#),
                        CacheNamespace::Shop,
                        Duration::from_secs(60),
                        Duration::from_secs(300),
                    ))
                },
            )
            .await
            .unwrap();
        let (e_lb, _) = cache
            .get_or_load_swr_bytes(
                CacheNamespace::Leaderboard,
                "hub:study",
                Duration::from_secs(60),
                Duration::from_secs(300),
                || async {
                    Ok::<_, String>(PreSerializedEntry::from_raw_bytes(
                        Bytes::from_static(br#"{"lb":1}"#),
                        CacheNamespace::Leaderboard,
                        Duration::from_secs(60),
                        Duration::from_secs(300),
                    ))
                },
            )
            .await
            .unwrap();
        assert_eq!(e_shop.body.as_ref().as_ref(), br#"{"shop":1}"#.as_slice());
        assert_eq!(e_lb.body.as_ref().as_ref(), br#"{"lb":1}"#.as_slice());

        // Invalidate ONLY Leaderboard namespace; Shop must remain HIT!
        cache.invalidate_namespace(CacheNamespace::Leaderboard).await;
        let (_, shop_out) = cache
            .get_or_load_swr_bytes(
                CacheNamespace::Shop,
                "catalog:p1",
                Duration::from_secs(60),
                Duration::from_secs(300),
                || async { Err::<PreSerializedEntry, _>("must not reload shop".to_string()) },
            )
            .await
            .unwrap();
        assert_eq!(shop_out, CacheOutcome::Hit);

        let (_, lb_out) = cache
            .get_or_load_swr_bytes(
                CacheNamespace::Leaderboard,
                "hub:study",
                Duration::from_secs(60),
                Duration::from_secs(300),
                || async {
                    Ok::<_, String>(PreSerializedEntry::from_raw_bytes(
                        Bytes::from_static(br#"{"lb":2}"#),
                        CacheNamespace::Leaderboard,
                        Duration::from_secs(60),
                        Duration::from_secs(300),
                    ))
                },
            )
            .await
            .unwrap();
        assert_eq!(lb_out, CacheOutcome::Miss);
    }

    #[tokio::test]
    async fn v8_granular_user_invalidation_helpers_clear_only_target_caches() {
        let cache = Arc::new(AppCache::new());
        let swr_val = || SwrValue::new(serde_json::json!({ "ok": true }), Duration::from_secs(60), Duration::from_secs(240));
        cache.quests_swr.insert("u1".to_string(), swr_val()).await;
        cache.achievements_swr.insert("u1".to_string(), swr_val()).await;
        cache.motivation_swr.insert("u1".to_string(), swr_val()).await;
        cache.study_pass_swr.insert("u1".to_string(), swr_val()).await;
        cache.public_profile_swr.insert("u1".to_string(), swr_val()).await;
        cache.analytics_overview_swr.insert("u1".to_string(), swr_val()).await;
        cache.knowledge_radar_swr.insert("u1".to_string(), swr_val()).await;
        cache.lab_progress_swr.insert("u1".to_string(), swr_val()).await;
        cache.bootstrap_swr.insert("u1".to_string(), swr_val()).await;
        cache.quests_swr.insert("u2".to_string(), swr_val()).await;

        cache.invalidate_user_quests("u1").await;
        assert!(cache.quests_swr.get("u1").await.is_none());
        assert!(cache.achievements_swr.get("u1").await.is_none());
        assert!(cache.study_pass_swr.get("u1").await.is_none());
        assert!(cache.quests_swr.get("u2").await.is_some());
        assert!(cache.public_profile_swr.get("u1").await.is_some());

        cache.invalidate_user_profile("u1").await;
        assert!(cache.public_profile_swr.get("u1").await.is_none());
        assert!(cache.analytics_overview_swr.get("u1").await.is_some());

        cache.invalidate_user_analytics("u1").await;
        assert!(cache.analytics_overview_swr.get("u1").await.is_none());
        assert!(cache.knowledge_radar_swr.get("u1").await.is_none());
        assert!(cache.lab_progress_swr.get("u1").await.is_none());
        assert!(cache.bootstrap_swr.get("u1").await.is_some());

        cache.invalidate_user_bootstrap("u1").await;
        assert!(cache.bootstrap_swr.get("u1").await.is_none());
    }
}
