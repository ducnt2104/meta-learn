use crate::auth::{hash_password, normalize_email, normalize_username};
use crate::config::AppConfig;
use crate::db_collections::ConsolidatedDbExt;
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, Role, User};
use mongodb::bson::doc;
use mongodb::options::{Acknowledgment, ClientOptions, Compressor, WriteConcern};
use mongodb::{Client, Database};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;
use uuid::Uuid;

struct DbInner {
    client: Option<Client>,
    db: Option<Database>,
    last_attempt: Option<Instant>,
}

#[derive(Clone)]
pub struct DbManager {
    config: Arc<AppConfig>,
    inner: Arc<RwLock<DbInner>>,
    healthy: Arc<AtomicBool>,
}

/// Resolves MongoDB connection pool bounds tuned for Atlas M0 + 256 MB RAM + warm TLS pool:
/// defaults to `min_pool_size = 4`, `max_pool_size = 20`
/// (overridable via `MONGODB_MIN_POOL_SIZE` / `MONGODB_MAX_POOL_SIZE`).
pub fn resolve_mongo_pool_bounds() -> (u32, u32) {
    let min_pool = std::env::var("MONGODB_MIN_POOL_SIZE")
        .ok()
        .and_then(|v| v.trim().parse::<u32>().ok())
        .unwrap_or(4)
        .clamp(1, 50);
    let max_pool = std::env::var("MONGODB_MAX_POOL_SIZE")
        .ok()
        .and_then(|v| v.trim().parse::<u32>().ok())
        .unwrap_or(20)
        .clamp(min_pool, 200);
    (min_pool, max_pool)
}

/// Fast `w: 1, j: false` write concern for high-frequency non-financial telemetry/log writes
/// (cheat logs, audit batches, telemetry samples) so Atlas replies without waiting for replica majority.
pub fn fast_log_write_concern() -> WriteConcern {
    WriteConcern::builder()
        .w(Acknowledgment::Nodes(1))
        .journal(false)
        .build()
}

impl DbManager {
    pub fn new(config: Arc<AppConfig>) -> Self {
        Self {
            config,
            inner: Arc::new(RwLock::new(DbInner {
                client: None,
                db: None,
                last_attempt: None,
            })),
            healthy: Arc::new(AtomicBool::new(false)),
        }
    }

    /// Lock-free O(1) health status for `< 5ms` `/healthz` responses (updated in background).
    pub fn is_connected_fast(&self) -> bool {
        self.healthy.load(Ordering::Relaxed)
    }

    /// Starts a lightweight background MongoDB ping task every 15s so `/healthz` never blocks on I/O.
    pub fn spawn_health_monitor(&self) {
        let manager = self.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(15));
            loop {
                interval.tick().await;
                let ok = manager.is_connected().await;
                manager.healthy.store(ok, Ordering::Relaxed);
            }
        });
    }

    pub async fn connect_initial(&self) -> bool {
        match self.try_connect().await {
            Ok((client, db)) => {
                let mut inner = self.inner.write().await;
                inner.client = Some(client);
                inner.db = Some(db);
                inner.last_attempt = Some(Instant::now());
                self.healthy.store(true, Ordering::Relaxed);
                true
            }
            Err(msg) => {
                tracing::warn!("{msg}");
                let mut inner = self.inner.write().await;
                inner.client = None;
                inner.db = None;
                inner.last_attempt = Some(Instant::now());
                self.healthy.store(false, Ordering::Relaxed);
                false
            }
        }
    }

    pub async fn is_connected(&self) -> bool {
        let maybe_db = { self.inner.read().await.db.clone() };
        let Some(db) = maybe_db else {
            return false;
        };
        matches!(
            tokio::time::timeout(Duration::from_secs(4), db.run_command(doc! { "ping": 1 })).await,
            Ok(Ok(_))
        )
    }

    pub async fn get(&self) -> AppResult<Database> {
        {
            let guard = self.inner.read().await;
            if let Some(db) = &guard.db {
                return Ok(db.clone());
            }
            if self.config.mongodb_uri.is_none() {
                return Err(AppError::db_unavailable());
            }
            if let Some(last) = guard.last_attempt {
                if last.elapsed() < Duration::from_secs(10) {
                    return Err(AppError::db_unavailable());
                }
            }
        }

        let mut guard = self.inner.write().await;
        if let Some(db) = &guard.db {
            return Ok(db.clone());
        }
        guard.last_attempt = Some(Instant::now());
        match self.try_connect().await {
            Ok((client, db)) => {
                guard.client = Some(client);
                guard.db = Some(db.clone());
                self.healthy.store(true, Ordering::Relaxed);
                Ok(db)
            }
            Err(msg) => {
                self.healthy.store(false, Ordering::Relaxed);
                tracing::warn!("Lazy MongoDB reconnect failed: {msg}");
                Err(AppError::db_unavailable())
            }
        }
    }

    async fn try_connect(&self) -> Result<(Client, Database), String> {
        let uri = self.config.mongodb_uri.as_deref().ok_or_else(|| {
            "MONGODB_URI is not configured; running without database persistence.".to_string()
        })?;

        let (min_pool, max_pool) = resolve_mongo_pool_bounds();
        let max_idle_secs = self.config.mongodb_max_idle_secs.clamp(60, 600);
        let mut opts = ClientOptions::parse(uri)
            .await
            .map_err(|e| format!("Invalid MONGODB_URI: {e}"))?;
        opts.max_pool_size = Some(max_pool);
        opts.min_pool_size = Some(min_pool);
        opts.max_idle_time = Some(Duration::from_secs(max_idle_secs));
        opts.compressors = Some(vec![
            Compressor::Zstd { level: None },
            Compressor::Snappy,
        ]);
        opts.heartbeat_freq = Some(Duration::from_secs(10));
        opts.connect_timeout = Some(Duration::from_secs(8));
        opts.server_selection_timeout = Some(Duration::from_secs(8));
        opts.app_name = Some("metalearn-ai-backend".to_string());

        let client = Client::with_options(opts)
            .map_err(|e| format!("Failed to create MongoDB client: {e}"))?;
        let db = client.database(&self.config.mongodb_db_name);

        db.run_command(doc! { "ping": 1 })
            .await
            .map_err(|e| format!("MongoDB ping failed: {e}"))?;

        // Run idempotent migrations, compound indexes (`ensure_indexes`), shop seeding & admin bootstrap
        // in background once on startup so server TCP port binding is NEVER blocked on cold boots!
        let db_bg = db.clone();
        let cfg_bg = self.config.clone();
        tokio::spawn(async move {
            crate::migrations::run_startup_migrations(&db_bg).await;
            crate::bounty::seed_exam_shop_items(&db_bg).await;
            if let Err(e) = bootstrap_admin_if_configured(&db_bg, &cfg_bg).await {
                tracing::warn!(error = %e, "Failed to bootstrap initial Super Admin account");
            }
        });

        tracing::info!(
            db = %self.config.mongodb_db_name,
            min_pool_size = min_pool,
            max_pool_size = max_pool,
            max_idle_secs,
            connect_timeout_secs = 8,
            server_selection_timeout_secs = 8,
            compressors = "zstd,snappy",
            "Connected to MongoDB singleton client successfully (warm pool 300s + async indexes)"
        );
        Ok((client, db))
    }
}

/// Bootstraps an initial Super Admin ONLY when both `ADMIN_INIT_USERNAME` and `ADMIN_INIT_PASSWORD`
/// are explicitly provided via environment variables and no ADMIN account exists yet.
async fn bootstrap_admin_if_configured(db: &Database, config: &AppConfig) -> AppResult<()> {
    let (Some(raw_username), Some(raw_password)) = (
        config.admin_init_username.as_deref(),
        config.admin_init_password.as_deref(),
    ) else {
        tracing::info!(
            "ADMIN_INIT_USERNAME / ADMIN_INIT_PASSWORD not set; skipping bootstrap Super Admin"
        );
        return Ok(());
    };

    if raw_password.len() < 8 {
        tracing::warn!(
            "ADMIN_INIT_PASSWORD is shorter than 8 characters; skipping bootstrap Super Admin"
        );
        return Ok(());
    }

    let users = db.col::<User>("users");
    let count = users
        .count_documents(doc! { "role": { "$in": ["ADMIN", "SUPER_ADMIN"] } })
        .await?;
    if count > 0 {
        return Ok(());
    }

    let username = normalize_username(raw_username);
    if username.len() < 3 {
        tracing::warn!("ADMIN_INIT_USERNAME is invalid (< 3 chars); skipping bootstrap");
        return Ok(());
    }
    if users.find_one(doc! { "username": &username }).await?.is_some() {
        tracing::warn!(
            username = %username,
            "Username already exists with non-ADMIN role; skipping bootstrap Super Admin"
        );
        return Ok(());
    }

    let email = config
        .admin_init_email
        .as_deref()
        .map(normalize_email)
        .unwrap_or_default();
    let now = now_iso();
    let password_hash = hash_password(raw_password)?;
    let admin = User {
        id: Uuid::new_v4().to_string(),
        username: username.clone(),
        email,
        full_name: "Quản trị viên Hệ thống".to_string(),
        role: Role::SuperAdmin,
        password_hash,
        is_active: true,
        email_verified: true,
        education_level: "TU_HOC".to_string(),
        grade_level: String::new(),
        school_name: Some("Đội ngũ DNT".to_string()),
        muted_until_ms: None,
        dashboard_layout: Vec::new(),
        default_graphics_tier: None,
        token_version: 0,
        created_at: now.clone(),
        updated_at: now,
    };
    users.insert_one(admin).await?;
    tracing::info!(username = %username, "Bootstrapped initial Super Admin account from environment");
    Ok(())
}
