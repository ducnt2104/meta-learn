use crate::analytics::LeaderboardEntry;
use crate::models::{Classroom, Exam, Role, SharedLabItem, SharedLabManifestItem, Submission, User};
use crate::models_v3::{ChatChannelDoc, ChatMuteDoc, ChatSenderCosmetics, MailDoc, ShopItemOverrideDoc, UserWalletDoc};
use crate::routes::exams::PublicExamMeta;
use moka::future::Cache;
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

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
    pub hit_rate: f64,
}

/// Memory-bounded Moka caches sized safely for <220MB Render Free RAM instances (total <= 48 MB).
pub struct AppCache {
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
    /// v7.0 Hot L1 Write-Through Wallet Cache (max 2000, TTL 120s — slashes MongoDB wallet round-trips!)
    pub wallet_hot_cache: Cache<String, UserWalletDoc>,
    /// v7.0 Student Class Leaderboard Cache (TTL 20s)
    pub class_leaderboard_cache: Cache<String, serde_json::Value>,
    /// v7.0 Weekly Leaderboard Cache (TTL 20s)
    pub weekly_leaderboard_cache: Cache<String, serde_json::Value>,
    /// v7.0 Multi-Category Leaderboards Hub Cache (TTL 20s)
    pub leaderboards_hub_cache: Cache<String, serde_json::Value>,
    /// v7.0 Compendium static base cache (TTL 300s)
    pub compendium_cache: Cache<String, serde_json::Value>,
    /// v7.0 Shop Bundles cache (TTL 300s)
    pub bundles_cache: Cache<String, serde_json::Value>,
    pub admin_stats: Cache<String, serde_json::Value>,
    pub admin_economy_health: Cache<String, serde_json::Value>,
    hits: AtomicU64,
    misses: AtomicU64,
}

impl AppCache {
    pub fn new() -> Self {
        Self {
            user_sessions: Cache::builder()
                .max_capacity(1_000)
                .time_to_live(Duration::from_secs(120))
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
                .time_to_live(Duration::from_secs(15))
                .build(),
            public_exams: Cache::builder()
                .max_capacity(96)
                .time_to_live(Duration::from_secs(300))
                .build(),
            featured_exams: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(45))
                .build(),
            public_exams_list: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(45))
                .build(),
            public_classes_list: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(45))
                .build(),
            global_search: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(30))
                .build(),
            exams_by_code: Cache::builder()
                .max_capacity(64)
                .time_to_live(Duration::from_secs(300))
                .build(),
            exam_definitions: Cache::builder()
                .max_capacity(96)
                .time_to_live(Duration::from_secs(180))
                .build(),
            leaderboards: Cache::builder()
                .max_capacity(96)
                .time_to_live(Duration::from_secs(15))
                .build(),
            exam_submissions_lb: Cache::builder()
                .max_capacity(24)
                .time_to_live(Duration::from_secs(15))
                .build(),
            public_banks: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(60))
                .build(),
            public_matrices: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(60))
                .build(),
            shared_library_manifest: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(60))
                .build(),
            shared_library_list: Cache::builder()
                .max_capacity(24)
                .time_to_live(Duration::from_secs(60))
                .build(),
            shared_library_item: Cache::builder()
                .max_capacity(48)
                .time_to_live(Duration::from_secs(300))
                .build(),
            shared_library_all_items: Cache::builder()
                .max_capacity(1)
                .time_to_live(Duration::from_secs(60))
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
                .max_capacity(128)
                .time_to_live(Duration::from_secs(180))
                .build(),
            shop_overrides: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(120))
                .build(),
            active_events: Cache::builder()
                .max_capacity(16)
                .time_to_live(Duration::from_secs(30))
                .build(),
            active_global_mails: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(30))
                .build(),
            system_config: Cache::builder()
                .max_capacity(16)
                .time_to_live(Duration::from_secs(120))
                .build(),
            public_profiles: Cache::builder()
                .max_capacity(256)
                .time_to_live(Duration::from_secs(45))
                .build(),
            economy_config: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(120))
                .build(),
            active_broadcasts: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(30))
                .build(),
            global_leaderboard: Cache::builder()
                .max_capacity(32)
                .time_to_live(Duration::from_secs(20))
                .build(),
            wallet_hot_cache: Cache::builder()
                .max_capacity(2_000)
                .time_to_live(Duration::from_secs(120))
                .build(),
            class_leaderboard_cache: Cache::builder()
                .max_capacity(128)
                .time_to_live(Duration::from_secs(20))
                .build(),
            weekly_leaderboard_cache: Cache::builder()
                .max_capacity(8)
                .time_to_live(Duration::from_secs(20))
                .build(),
            leaderboards_hub_cache: Cache::builder()
                .max_capacity(64)
                .time_to_live(Duration::from_secs(20))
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
                .time_to_live(Duration::from_secs(45))
                .build(),
            admin_economy_health: Cache::builder()
                .max_capacity(4)
                .time_to_live(Duration::from_secs(45))
                .build(),
            hits: AtomicU64::new(0),
            misses: AtomicU64::new(0),
        }
    }

    pub fn record_hit(&self) {
        self.hits.fetch_add(1, Ordering::Relaxed);
    }

    pub fn record_miss(&self) {
        self.misses.fetch_add(1, Ordering::Relaxed);
    }

    pub fn stats(&self) -> CacheStats {
        let hits = self.hits.load(Ordering::Relaxed);
        let misses = self.misses.load(Ordering::Relaxed);
        let total = hits + misses;
        let hit_rate = if total == 0 {
            0.0
        } else {
            ((hits as f64 / total as f64) * 10000.0).round() / 10000.0
        };
        CacheStats {
            hits,
            misses,
            hit_rate,
        }
    }

    pub async fn invalidate_user(&self, user_id: &str) {
        let uid = user_id.trim();
        self.user_sessions.invalidate(uid).await;
        self.user_mini_profiles.invalidate(uid).await;
        self.user_chat_mutes.invalidate(uid).await;
        self.bootstrap_cache.invalidate(uid).await;
        self.wallet_hot_cache.invalidate(uid).await;
        self.public_profiles.invalidate(uid).await;
        self.public_profiles.invalidate(&format!("id:{uid}")).await;
        self.public_profiles.invalidate(&uid.to_ascii_lowercase()).await;
    }

    pub async fn put_wallet_hot(&self, wallet: &UserWalletDoc) {
        self.wallet_hot_cache
            .insert(wallet.user_id.clone(), wallet.clone())
            .await;
    }

    #[allow(dead_code)]
    pub async fn invalidate_class_leaderboard(&self, class_id: &str) {
        self.class_leaderboard_cache.invalidate(class_id.trim()).await;
        self.leaderboards_hub_cache.invalidate_all();
    }

    #[allow(dead_code)]
    pub async fn invalidate_user_with_username(&self, user_id: &str, username: Option<&str>) {
        self.invalidate_user(user_id).await;
        if let Some(un) = username.map(str::trim).filter(|s| !s.is_empty()) {
            let lower = un.to_ascii_lowercase();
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
        self.bootstrap_cache.invalidate(user_id).await;
    }

    pub async fn invalidate_system_ops(&self) {
        self.system_config.invalidate_all();
        self.active_broadcasts.invalidate_all();
        self.economy_config.invalidate_all();
        self.admin_stats.invalidate_all();
        self.admin_economy_health.invalidate_all();
    }

    pub async fn invalidate_admin_caches(&self) {
        self.admin_stats.invalidate_all();
        self.admin_economy_health.invalidate_all();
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
        self.leaderboards.invalidate(exam_id).await;
        self.exam_submissions_lb.invalidate(exam_id).await;
        self.invalidate_public_exams().await;
    }

    pub async fn invalidate_public_exams(&self) {
        self.featured_exams.invalidate_all();
        self.public_exams_list.invalidate_all();
        self.global_search.invalidate_all();
    }

    #[allow(dead_code)]
    pub async fn invalidate_public_classes(&self) {
        self.public_classes_list.invalidate_all();
        self.global_search.invalidate_all();
    }

    /// Active write invalidation for Shop Catalog pages, overrides, and economy config.
    #[allow(dead_code)]
    pub async fn invalidate_catalog(&self) {
        self.shop_catalog.invalidate_all();
        self.shop_overrides.invalidate_all();
        self.economy_config.invalidate_all();
        self.compendium_cache.invalidate_all();
        self.bundles_cache.invalidate_all();
    }

    pub async fn invalidate_shop_catalog(&self) {
        self.invalidate_catalog().await;
    }

    /// Active write invalidation for Live Server Events & broadcast banners.
    #[allow(dead_code)]
    pub async fn invalidate_events(&self) {
        self.active_events.invalidate_all();
        self.active_broadcasts.invalidate_all();
    }

    pub async fn invalidate_leaderboard(&self, exam_id: &str) {
        self.leaderboards.invalidate(exam_id).await;
        self.exam_submissions_lb.invalidate(exam_id).await;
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
        self.shared_library_manifest.invalidate_all();
        self.shared_library_list.invalidate_all();
        self.shared_library_item.invalidate_all();
        self.shared_library_all_items.invalidate_all();
        self.global_search.invalidate_all();
    }

    #[allow(dead_code)]
    pub async fn invalidate_all(&self) {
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
}
