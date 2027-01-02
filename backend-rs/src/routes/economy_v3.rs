//! Deep MetaLearn Coin Economy v3.0:
//! - Mystery Box with server-side Pity guarantee (`POST /api/economy/mystery-box`)
//! - MLC Utilities (`POST /api/economy/utility`: streak_freeze, double_mlc_24h, ai_pro_pack, extra_playlist_slots)
//! - Peer Gift / Lì xì with daily cap & anti-clone checks (`POST /api/economy/gift-mlc`)
//! - Study Pet switching & feeding (`PUT /api/economy/pet`, `POST /api/economy/pet/feed`)
//! - Personal Audio & Custom URI Playlist preferences (`PUT /api/economy/audio-prefs`)

use crate::db_collections::ConsolidatedDbExt;
use crate::auth::AuthUser;
use crate::catalog_registry;
use crate::catalog_v7_data;
use crate::economy_tx::{
    build_wallet_ws_patch, run_mlc_transaction, run_mlc_transaction_with_wallet_cached, MlcTxSpec,
};
use crate::error::{AppError, AppResult};
use crate::models::{now_iso, User};
use crate::models_v3::{AudioPlaylistPref, AudioPrefsDoc, AudioTrackPref, UserWalletDoc};
use crate::realtime::RealtimeEvent;
use crate::routes::economy::{get_or_init_wallet, today_utc7};
use crate::state::AppState;
use axum::extract::State;
use axum::Json;
use mongodb::bson::{doc, to_bson};
use mongodb::options::ReturnDocument;
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

// =========================================================================
// 1. UNIFIED MYSTERY CHEST / MYSTERY BOX (`POST /api/economy/mystery-box`)
//    Backed by the exact same 5-chest CSPRNG + Pity engine as `/api/shop/chests/*`!
// =========================================================================

#[allow(dead_code)]
pub fn lookup_mystery_tier(raw: &str) -> Option<&'static catalog_v7_data::ChestDef> {
    catalog_v7_data::lookup_chest_def(raw)
}

/// Pure deterministic pity + weighted rarity resolver delegating to `catalog_v7_data::resolve_unified_chest_rarity`.
#[allow(dead_code)]
pub fn resolve_mystery_rarity(
    tier: &catalog_v7_data::ChestDef,
    current_pity: u32,
    roll_0_to_99: u32,
) -> (&'static str, u32) {
    catalog_v7_data::resolve_unified_chest_rarity(tier, current_pity, roll_0_to_99 as f64)
}

#[derive(Deserialize)]
pub struct MysteryBoxRequest {
    #[serde(default)]
    pub tier: Option<String>,
    #[serde(default)]
    pub box_id: Option<String>,
    #[serde(default)]
    pub chest_id: Option<String>,
    #[serde(default = "default_mystery_count")]
    pub count: i32,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

fn default_mystery_count() -> i32 {
    1
}

/// `POST /api/economy/mystery-box` (and `/api/economy/mystery-box/open`)
/// Delegates to the single unified 5-chest CSPRNG + server-side pity engine (`auto_buy = true`).
pub async fn open_mystery_box(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<MysteryBoxRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let raw_tier = req
        .chest_id
        .as_deref()
        .or(req.tier.as_deref())
        .or(req.box_id.as_deref())
        .unwrap_or("chest_tri_thuc");
    if catalog_v7_data::lookup_chest_def(raw_tier).is_none() {
        return Err(AppError::validation(
            "INVALID_MYSTERY_TIER",
            "Không tìm thấy loại Rương Bí Mật này (hỗ trợ 5 rương chuẩn: chest_tri_thuc, chest_tinh_van, chest_than_thoai, chest_doc_ban, chest_su_kien_mua và bí danh cũ).",
        ));
    }
    let payload = crate::routes::shop_v7::execute_unified_chest_open(
        &state,
        &auth.user.id,
        raw_tier,
        req.count,
        true,
        req.idempotency_key.as_deref(),
    )
    .await?;
    Ok(Json(payload))
}

// =========================================================================
// 2. MLC UTILITIES (`POST /api/economy/utility`)
// =========================================================================

#[derive(Deserialize)]
pub struct BuyUtilityRequest {
    #[serde(alias = "id")]
    pub utility_id: String,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/economy/utility`
pub async fn buy_utility(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<BuyUtilityRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let raw_id = req.utility_id.trim().to_ascii_lowercase();
    let now_ms = chrono::Utc::now().timestamp_millis();

    let (canonical_id, price, mut spec) = match raw_id.as_str() {
        "streak_freeze" => (
            "streak_freeze",
            180_i64,
            MlcTxSpec {
                delta_streak_freezes: 1,
                ..Default::default()
            },
        ),
        "double_mlc_24h" | "xp_mlc_2x_24h" => (
            "double_mlc_24h",
            320_i64,
            MlcTxSpec {
                set_double_mlc_until_ms: Some(now_ms + 24 * 60 * 60 * 1000),
                ..Default::default()
            },
        ),
        "ai_pro_pack" => (
            "ai_pro_pack",
            250_i64,
            MlcTxSpec {
                delta_ai_credits: 20,
                ..Default::default()
            },
        ),
        "extra_playlist_slots" | "extra_playlist_slot" => (
            "extra_playlist_slots",
            200_i64,
            MlcTxSpec {
                delta_extra_playlist_slots: 3,
                ..Default::default()
            },
        ),
        "arena_ticket" | "weekly_arena_ticket" => (
            "arena_ticket",
            150_i64,
            MlcTxSpec {
                delta_arena_tickets: 1,
                ..Default::default()
            },
        ),
        _ => {
            return Err(AppError::validation(
                "UNKNOWN_UTILITY",
                "Gói tiện ích MLC không hợp lệ.",
            ));
        }
    };

    spec.user_id = auth.user.id.clone();
    spec.idempotency_key = req
        .idempotency_key
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("util:{}:{}:{}", auth.user.id, canonical_id, Uuid::new_v4()));
    spec.kind = format!("utility:{canonical_id}");
    spec.delta_mlc = -price;
    spec.metadata = json!({ "utility_id": canonical_id, "price": price });

    let db = state.db.get().await?;
    let outcome = run_mlc_transaction(&db, spec).await?;

    state.realtime.push_user(
        &auth.user.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&outcome.wallet, "utility", &[]),
        ),
    );

    Ok(Json(json!({
        "ok": true,
        "utility_id": canonical_id,
        "price": price,
        "wallet": outcome.wallet,
    })))
}

// =========================================================================
// 3. PEER MLC GIFT / LÌ XÌ (`POST /api/economy/gift-mlc`)
// =========================================================================

const DAILY_GIFT_CAP_MLC: i64 = 500;

#[derive(Deserialize)]
pub struct GiftMlcRequest {
    pub recipient_id: String,
    pub amount: i64,
    #[serde(default, alias = "note")]
    pub message: String,
    #[serde(default)]
    pub channel_id: Option<String>,
    #[serde(default)]
    pub idempotency_key: Option<String>,
}

/// `POST /api/economy/gift-mlc` (and alias `/api/economy/gift`) — Peer Lì xì with anti-self-gift & 500 MLC/day cap.
pub async fn gift_mlc(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<GiftMlcRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let recipient_id = req.recipient_id.trim();
    if recipient_id.is_empty() || recipient_id == auth.user.id {
        return Err(AppError::validation(
            "INVALID_RECIPIENT",
            "Không thể tự tặng Lì xì MLC cho chính mình.",
        ));
    }
    if !(10..=DAILY_GIFT_CAP_MLC).contains(&req.amount) {
        return Err(AppError::validation(
            "INVALID_GIFT_AMOUNT",
            format!("Số MLC tặng mỗi lần phải từ 10 đến {DAILY_GIFT_CAP_MLC} MLC."),
        ));
    }

    let db = state.db.get().await?;
    let recipient = db
        .col::<User>("users")
        .find_one(doc! { "id": recipient_id, "is_active": true })
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy người nhận."))?;

    let sender_wallet = get_or_init_wallet(&db, &auth.user.id).await?;
    let today = today_utc7();
    let sent_today = if sender_wallet.daily_gift_sent_date == today {
        sender_wallet.daily_gift_sent_mlc
    } else {
        0
    };
    if sent_today + req.amount > DAILY_GIFT_CAP_MLC {
        return Err(AppError::validation(
            "DAILY_GIFT_CAP_REACHED",
            format!(
                "Bạn đã chạm giới hạn tặng tối đa {DAILY_GIFT_CAP_MLC} MLC/ngày (đã tặng {sent_today} MLC hôm nay)."
            ),
        ));
    }

    let note: String = req.message.trim().chars().take(160).collect();
    let base_key = req
        .idempotency_key
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| Uuid::new_v4().to_string());

    // 1. Atomic debit from sender
    let debit = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("gift_out:{base_key}"),
            kind: "gift_mlc_sent".to_string(),
            delta_mlc: -req.amount,
            metadata: json!({
                "recipient_id": recipient.id,
                "recipient_name": recipient.full_name,
                "message": note,
            }),
            ..Default::default()
        },
    )
    .await?;

    // 2. Atomic credit to recipient
    let credit = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: recipient.id.clone(),
            idempotency_key: format!("gift_in:{base_key}"),
            kind: "gift_mlc_received".to_string(),
            delta_mlc: req.amount,
            metadata: json!({
                "sender_id": auth.user.id,
                "sender_name": auth.user.full_name,
                "message": note,
            }),
            ..Default::default()
        },
    )
    .await?;

    let _ = db
        .col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "daily_gift_sent_date": &today,
                    "daily_gift_sent_mlc": sent_today + req.amount,
                }
            },
        )
        .await;

    state.realtime.push_user(
        &recipient.id,
        RealtimeEvent::new(
            "wallet:updated",
            None,
            build_wallet_ws_patch(&credit.wallet, "gift_mlc_received", &[]),
        ),
    );
    state.cache.put_wallet_hot(&debit.wallet).await;
    state.cache.put_wallet_hot(&credit.wallet).await;
    let db_aff = db.clone();
    let from_aff = auth.user.id.clone();
    let to_aff = recipient.id.clone();
    tokio::spawn(async move {
        let _ = crate::routes::v7_social_events::increment_friend_affinity(&db_aff, &from_aff, &to_aff, 10).await;
    });

    if let Some(cid) = req
        .channel_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let _ = crate::routes::chat::post_lucky_mlc_announcement(
            &state,
            &db,
            &auth.user,
            cid,
            &recipient.id,
            &recipient.full_name,
            req.amount,
            &note,
        )
        .await;
    }

    Ok(Json(json!({
        "ok": true,
        "amount": req.amount,
        "recipient_id": recipient.id,
        "recipient_name": recipient.full_name,
        "message": format!("Đã gửi lì xì {} MLC tới {}!", req.amount, recipient.full_name),
        "wallet": debit.wallet,
    })))
}

// =========================================================================
// 4. STUDY PET & AUDIO PREFERENCES PERSISTENCE
// =========================================================================

const PET_FEED_COST_MLC: i64 = 20;
const PET_FEED_XP_GAIN: u64 = 40;

pub fn pet_level_from_xp(xp: u64) -> u8 {
    ((xp / 60).saturating_add(1)).min(50) as u8
}

pub fn pet_evolution_tier_from_level(level: u8) -> u8 {
    match level {
        0..=9 => 1,
        10..=19 => 2,
        20..=29 => 3,
        30..=39 => 4,
        _ => 5,
    }
}

fn pet_stage_from_xp(xp: u64) -> u8 {
    match pet_level_from_xp(xp) {
        0..=9 => 1,
        10..=19 => 2,
        20..=34 => 3,
        _ => 4,
    }
}

/// Automatically grows Companion Pet XP & Level (1 -> 50) from exams, streaks, Pomodoro, and Duels.
pub async fn award_pet_xp(
    db: &mongodb::Database,
    user_id: &str,
    xp_gain: u64,
) -> AppResult<crate::models_v3::StudyPetState> {
    let wallet = get_or_init_wallet(db, user_id).await?;
    let mut pet = wallet.pet_state.unwrap_or_default();
    if pet.pet_id.trim().is_empty() {
        pet.pet_id = if !wallet.equipped.pet_id.trim().is_empty() {
            wallet.equipped.pet_id.clone()
        } else {
            "pet_cu_tri_thuc".to_string()
        };
    }
    pet.xp = pet.xp.saturating_add(xp_gain);
    pet.stage = pet_stage_from_xp(pet.xp);
    if pet.mood.trim().is_empty() {
        pet.mood = "happy".to_string();
    }
    let bson_pet = to_bson(&pet).map_err(|_| AppError::internal("Không thể mã hóa thú cưng."))?;
    let _ = db
        .col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! { "user_id": user_id },
            doc! {
                "$set": {
                    "pet_state": bson_pet,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .await;
    Ok(pet)
}

#[derive(Deserialize)]
pub struct UpdatePetRequest {
    pub pet_id: String,
    #[serde(default)]
    pub custom_name: Option<String>,
}

/// `PUT /api/economy/pet` — Equips an owned/free Study Pet and optionally renames it.
pub async fn update_pet(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<UpdatePetRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let pet_id = req.pet_id.trim();
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;

    if !catalog_registry::is_item_owned(&wallet.owned_items, pet_id) {
        return Err(AppError::item_not_owned(
            pet_id.to_string(),
            format!("Bạn chưa sở hữu thú cưng '{pet_id}'."),
        ));
    }

    let mut pet = wallet.pet_state.unwrap_or_default();
    pet.pet_id = pet_id.to_string();
    if let Some(name) = req.custom_name {
        pet.custom_name = name.trim().chars().take(40).collect();
    }
    pet.stage = pet_stage_from_xp(pet.xp);
    if pet.mood.is_empty() {
        pet.mood = "happy".to_string();
    }

    let bson_pet = to_bson(&pet).map_err(|_| AppError::internal("Không thể mã hóa thú cưng."))?;
    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "equipped.pet_id": pet_id,
                    "pet_state": bson_pet,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .ok_or_else(|| AppError::not_found("Không tìm thấy ví."))?;

    Ok(Json(json!({
        "ok": true,
        "pet_state": pet,
        "wallet": updated,
    })))
}

#[derive(Deserialize, Default)]
pub struct FeedPetRequest {
    #[serde(default)]
    pub pet_id: Option<String>,
}

/// `POST /api/economy/pet/feed` — Deducts 20 MLC atomically and adds +40 XP to Study Pet.
pub async fn feed_pet(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<FeedPetRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;

    let active_pet_id = req
        .pet_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or(if !wallet.equipped.pet_id.is_empty() {
            Some(wallet.equipped.pet_id.as_str())
        } else {
            None
        })
        .unwrap_or("pet_cu_tri_thuc")
        .to_string();

    if !catalog_registry::is_item_owned(&wallet.owned_items, &active_pet_id) {
        return Err(AppError::item_not_owned(
            active_pet_id,
            "Bạn chưa sở hữu thú cưng này.",
        ));
    }

    let outcome = run_mlc_transaction(
        &db,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: format!("pet_feed:{}:{}", auth.user.id, Uuid::new_v4()),
            kind: "pet_feed".to_string(),
            delta_mlc: -PET_FEED_COST_MLC,
            delta_exp: 15,
            metadata: json!({ "pet_id": active_pet_id }),
            ..Default::default()
        },
    )
    .await?;

    let mut pet = outcome.wallet.pet_state.clone().unwrap_or_default();
    pet.pet_id = active_pet_id;
    pet.xp = pet.xp.saturating_add(PET_FEED_XP_GAIN);
    pet.stage = pet_stage_from_xp(pet.xp);
    pet.last_fed_ms = chrono::Utc::now().timestamp_millis();
    pet.mood = "celebrating".to_string();

    let bson_pet = to_bson(&pet).map_err(|_| AppError::internal("Không thể mã hóa thú cưng."))?;
    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "pet_state": bson_pet,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .unwrap_or(outcome.wallet);

    let pet_lvl = pet_level_from_xp(pet.xp);
    let evo_tier = pet_evolution_tier_from_level(pet_lvl);
    Ok(Json(json!({
        "ok": true,
        "xp": pet.xp,
        "stage": pet.stage,
        "pet_level": pet_lvl,
        "evolution_tier": evo_tier,
        "pet_state": pet,
        "wallet": updated,
    })))
}

#[derive(Deserialize, Default)]
pub struct PetBreakthroughRequest {
    #[serde(default)]
    pub pet_id: Option<String>,
}

/// v9.0 Pet Breakthrough MLD + MLC sink schedule (Rank 1 -> Rank 5).
/// Returns `(next_rank, cost_mlc, cost_mld, bonus_mlc_pct, bonus_exp_pct, label_vi)`.
pub fn pet_breakthrough_cost(current_rank: u8) -> AppResult<(u8, i64, i64, u32, u32, &'static str)> {
    match current_rank.max(1) {
        1 => Ok((2, 1_500, 18, 2, 4, "Đột phá Cấp 2 · Linh Ấn")),
        2 => Ok((3, 4_200, 45, 5, 8, "Đột phá Cấp 3 · Tinh Quang")),
        3 => Ok((4, 11_000, 110, 9, 14, "Đột phá Cấp 4 · Huyền Vương")),
        4 => Ok((5, 26_000, 240, 14, 22, "Đột phá Cấp 5 · Chí Tôn SSS")),
        _ => Err(AppError::validation(
            "PET_MAX_BREAKTHROUGH",
            "Linh thú này đã đạt cấp Đột phá Chí Tôn tối đa (Cấp 5).",
        )),
    }
}

/// `POST /api/economy/pet/breakthrough` — Atomic MLD + MLC sink to evolve Study Pet aura & learning buffs (Rank 1..=5).
pub async fn pet_breakthrough(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<PetBreakthroughRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let _guard = state.lock_user(&auth.user.id).await;
    let db = state.db.get().await?;
    let wallet = crate::economy_tx::get_wallet_hot(&state, &db, &auth.user.id).await?;

    let active_pet_id = req
        .pet_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or(if !wallet.equipped.pet_id.is_empty() {
            Some(wallet.equipped.pet_id.as_str())
        } else {
            None
        })
        .unwrap_or("pet_cu_tri_thuc")
        .to_string();

    if !catalog_registry::is_item_owned(&wallet.owned_items, &active_pet_id) {
        return Err(AppError::item_not_owned(
            active_pet_id,
            "Bạn cần sở hữu linh thú này trước khi tiến hành Đột phá.",
        ));
    }

    let current_rank = wallet
        .pet_breakthrough_ranks
        .get(&active_pet_id)
        .copied()
        .unwrap_or(1)
        .clamp(1, 5);
    let (next_rank, cost_mlc, cost_mld, bonus_mlc_pct, bonus_exp_pct, label_vi) =
        pet_breakthrough_cost(current_rank)?;

    if wallet.balance < cost_mlc {
        return Err(AppError::payment_required(
            "INSUFFICIENT_COINS",
            format!(
                "Số dư Xu Học tập không đủ cho {label_vi} (cần {cost_mlc} MLC, hiện có {} MLC).",
                wallet.balance
            ),
        ));
    }
    if wallet.mld_balance < cost_mld {
        return Err(AppError::payment_required(
            "INSUFFICIENT_MLD",
            format!(
                "Số dư Kim Cương Tri Thức không đủ cho {label_vi} (cần {cost_mld} MLD, hiện có {} MLD).",
                wallet.mld_balance
            ),
        ));
    }

    let idemp = format!(
        "pet_breakthrough:{}:{}:r{}",
        auth.user.id, active_pet_id, next_rank
    );
    let outcome = run_mlc_transaction_with_wallet_cached(
        &state,
        &db,
        wallet,
        MlcTxSpec {
            user_id: auth.user.id.clone(),
            idempotency_key: idemp,
            kind: "pet_breakthrough".to_string(),
            delta_mlc: -cost_mlc,
            delta_mld: -cost_mld,
            delta_exp: 80,
            flow_type: Some("sink".to_string()),
            metadata: json!({
                "pet_id": &active_pet_id,
                "from_rank": current_rank,
                "to_rank": next_rank,
                "label_vi": label_vi,
                "title_vi": format!("Đột phá linh thú \"{active_pet_id}\" lên {label_vi}"),
            }),
            ..Default::default()
        },
    )
    .await?;

    let mut ranks_map = outcome.wallet.pet_breakthrough_ranks.clone();
    ranks_map.insert(active_pet_id.clone(), next_rank);
    let bson_ranks = to_bson(&ranks_map)
        .map_err(|_| AppError::internal("Không thể lưu cấp đột phá linh thú."))?;

    let updated = db
        .col::<UserWalletDoc>("user_wallets")
        .find_one_and_update(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "pet_breakthrough_ranks": bson_ranks,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .return_document(ReturnDocument::After)
        .await?
        .unwrap_or(outcome.wallet);

    state.cache.put_wallet_hot(&updated).await;
    if !outcome.duplicate {
        state.cache.invalidate_admin_caches().await;
        state.realtime.push_user(
            &auth.user.id,
            RealtimeEvent::new(
                "wallet:updated",
                None,
                build_wallet_ws_patch(&updated, "pet_breakthrough", &[]),
            ),
        );
    }

    Ok(Json(json!({
        "ok": true,
        "pet_id": active_pet_id,
        "breakthrough_rank": next_rank,
        "label_vi": label_vi,
        "cost_mlc": if outcome.duplicate { 0 } else { cost_mlc },
        "cost_mld": if outcome.duplicate { 0 } else { cost_mld },
        "balance": updated.balance,
        "mld_balance": updated.mld_balance,
        "bonus_mlc_pct": bonus_mlc_pct,
        "bonus_exp_pct": bonus_exp_pct,
        "pet_breakthrough_ranks": updated.pet_breakthrough_ranks,
        "wallet": updated,
    })))
}

/// `PUT /api/economy/audio-prefs` — Saves 3-channel volumes, active BGM pack, and validated personal playlists.
pub async fn save_audio_prefs(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<AudioPrefsDoc>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db.get().await?;
    let wallet = get_or_init_wallet(&db, &auth.user.id).await?;

    let active_bgm = req.active_bgm_pack.trim().to_string();
    if !active_bgm.is_empty() && !catalog_registry::is_item_owned(&wallet.owned_items, &active_bgm)
    {
        return Err(AppError::item_not_owned(
            active_bgm,
            "Bạn chưa sở hữu gói nhạc nền này.",
        ));
    }

    let max_allowed = (3 + wallet.extra_playlist_slots).min(24) as usize;
    let clean_playlists: Vec<AudioPlaylistPref> = req
        .playlists
        .into_iter()
        .take(max_allowed)
        .map(|pl| AudioPlaylistPref {
            id: pl.id.trim().chars().take(64).collect(),
            name: pl.name.trim().chars().take(80).collect(),
            tracks: pl
                .tracks
                .into_iter()
                .take(40)
                .filter_map(|tr| {
                    let url = tr.url.trim().to_string();
                    if url.is_empty()
                        || url.len() > 1024
                        || (!url.starts_with("https://") && !url.starts_with("http://"))
                    {
                        return None;
                    }
                    Some(AudioTrackPref {
                        id: tr.id.trim().chars().take(64).collect(),
                        title: tr.title.trim().chars().take(120).collect(),
                        artist: tr.artist.trim().chars().take(80).collect(),
                        url,
                        source_kind: tr.source_kind.trim().chars().take(24).collect(),
                    })
                })
                .collect(),
        })
        .collect();

    let clean = AudioPrefsDoc {
        bgm_volume: req.bgm_volume.clamp(0.0, 1.0),
        sfx_volume: req.sfx_volume.clamp(0.0, 1.0),
        voice_volume: req.voice_volume.clamp(0.0, 1.0),
        bgm_muted: req.bgm_muted,
        sfx_muted: req.sfx_muted,
        voice_muted: req.voice_muted,
        active_bgm_pack: active_bgm,
        max_playlists: max_allowed as u32,
        playlists: clean_playlists,
    };

    let bson_prefs =
        to_bson(&clean).map_err(|_| AppError::internal("Không thể mã hóa cấu hình âm thanh."))?;
    db.col::<UserWalletDoc>("user_wallets")
        .update_one(
            doc! { "user_id": &auth.user.id },
            doc! {
                "$set": {
                    "audio_prefs": bson_prefs,
                    "updated_at": now_iso(),
                    "updated_at_ms": chrono::Utc::now().timestamp_millis(),
                }
            },
        )
        .await?;

    Ok(Json(json!({ "ok": true, "audio_prefs": clean })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mystery_box_pity_guarantees_tier_rarity_and_resets_counter() {
        let epic_tier = lookup_mystery_tier("epic").unwrap();
        assert_eq!(epic_tier.id, "chest_tinh_van");
        // Below pity threshold with high roll -> rare, pity increments 0 -> 1
        let (r1, p1) = resolve_mystery_rarity(epic_tier, 0, 80);
        assert_eq!(r1, "rare");
        assert_eq!(p1, 1);

        // At pity threshold (7 + 1 == 8) -> MUST guarantee legendary and reset pity to 0!
        let (r_pity, p_reset) = resolve_mystery_rarity(epic_tier, 7, 99);
        assert_eq!(r_pity, "legendary");
        assert_eq!(p_reset, 0);

        // Mythic box alias -> chest_than_thoai, pity at 5
        let mythic_tier = lookup_mystery_tier("mythic").unwrap();
        assert_eq!(mythic_tier.id, "chest_than_thoai");
        let (rm, pm) = resolve_mystery_rarity(mythic_tier, 4, 99);
        assert_eq!(rm, "mythic");
        assert_eq!(pm, 0);
    }
}
