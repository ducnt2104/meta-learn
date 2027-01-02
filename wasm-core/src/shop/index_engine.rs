//! High-speed `< 0.5ms` MetaLearn AI v5.0 Unified 4-Section Shop Filter,
//! Strict Zero Cross-Shop Leakage Engine, Rebalanced Rarity Pricing,
//! Deterministic Weekly Rotation (BLAKE3, 15% discount), MLC+MLD Action Validation, and Pet Buffs.

use crate::audio_synth::v5_catalog::{v5_bgm_tracks, v5_sfx_packs};
use crate::codec::fold_vietnamese;
use crate::shop::catalog_core::{parse_core_catalog, CORE_CATALOG_JSON};
use crate::shop::catalog_exam::default_exam_shop_items;
use crate::shop::catalog_phase2::{parse_phase2_catalog, PHASE2_CATALOG_JSON};
use crate::shop::catalog_v3::{
    compute_pet_buffs, parse_themes_catalog, parse_v3_catalog,
    CANONICAL_THEME_BACKDROP_PRESETS_JSON, THEMES_CATALOG_JSON, V3_CATALOG_JSON,
};
use crate::shop::schema::{
    PetBuffsResult, ShopActionValidationRequest, ShopActionValidationResult, ShopSummaryItem,
    WeeklyRotationItem, WeeklyRotationResult,
};
use crate::shop::upgrade::{compute_upgrade_cost, default_mld_vault_items};
use crate::svg_gen::vip_preview::resolve_vip_fx_preset;
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

const TAB_EXAM_ROOM: u8 = 1 << 0;
const TAB_PROFILE: u8 = 1 << 1;
const TAB_SPACE_AUDIO: u8 = 1 << 2;
const TAB_MLD_VAULT: u8 = 1 << 3;

const SEC_PROFILE_PRESTIGE: u8 = 1 << 0;
const SEC_VIP_FX_THEMES: u8 = 1 << 1;
const SEC_AUDIO_BGM: u8 = 1 << 2;
const SEC_MLD_VAULT: u8 = 1 << 3;

const RARITY_COMMON: u8 = 1 << 0;
const RARITY_RARE: u8 = 1 << 1;
const RARITY_EPIC: u8 = 1 << 2;
const RARITY_LEGENDARY: u8 = 1 << 3;
const RARITY_MYTHIC: u8 = 1 << 4;

fn rarity_bit(r: &str) -> u8 {
    match r.trim().to_ascii_lowercase().as_str() {
        "common" => RARITY_COMMON,
        "rare" => RARITY_RARE,
        "epic" => RARITY_EPIC,
        "legendary" => RARITY_LEGENDARY,
        "mythic" | "unique" => RARITY_MYTHIC,
        _ => 0,
    }
}

fn rarity_rank(r: &str) -> u8 {
    match r.trim().to_ascii_lowercase().as_str() {
        "common" => 0,
        "rare" => 1,
        "epic" => 2,
        "legendary" => 3,
        "mythic" | "unique" => 4,
        _ => 0,
    }
}

fn style_bit(s: &str) -> u16 {
    match s.trim().to_ascii_lowercase().as_str() {
        "galaxy" => 1 << 0,
        "classic" => 1 << 1,
        "cyberpunk" => 1 << 2,
        "nature" => 1 << 3,
        "minimal" => 1 << 4,
        "anime" => 1 << 5,
        "ocean" => 1 << 6,
        "fire" => 1 << 7,
        "crystal" => 1 << 8,
        "retro" => 1 << 9,
        _ => 0,
    }
}

pub fn infer_style_tag(raw: &str) -> &'static str {
    let s = fold_vietnamese(raw);
    if s.contains("ngan ha")
        || s.contains("tinh van")
        || s.contains("vu tru")
        || s.contains("sao")
        || s.contains("thien ha")
        || s.contains("galaxy")
        || s.contains("cosmic")
        || s.contains("aurora")
        || s.contains("cuc quang")
    {
        return "galaxy";
    }
    if s.contains("cyber")
        || s.contains("neon")
        || s.contains("glitch")
        || s.contains("hacker")
        || s.contains("luong tu")
        || s.contains("laser")
        || s.contains("scifi")
        || s.contains("mecha")
        || s.contains("robot")
    {
        return "cyberpunk";
    }
    if s.contains("dai duong")
        || s.contains("bien")
        || s.contains("nuoc")
        || s.contains("song")
        || s.contains("ocean")
        || s.contains("mua")
    {
        return "ocean";
    }
    if s.contains("lua")
        || s.contains("phuong hoang")
        || s.contains("thai duong")
        || s.contains("mat troi")
        || s.contains("fire")
        || s.contains("nhiet")
    {
        return "fire";
    }
    if s.contains("pha le")
        || s.contains("kim cuong")
        || s.contains("bang")
        || s.contains("tuyet")
        || s.contains("crystal")
        || s.contains("ice")
        || s.contains("prism")
        || s.contains("lang kinh")
    {
        return "crystal";
    }
    if s.contains("rung")
        || s.contains("la")
        || s.contains("hoa")
        || s.contains("anh dao")
        || s.contains("sen")
        || s.contains("thien nhien")
        || s.contains("cat tien")
        || s.contains("xuan")
        || s.contains("nature")
        || s.contains("tre")
    {
        return "nature";
    }
    if s.contains("pixel")
        || s.contains("8-bit")
        || s.contains("8bit")
        || s.contains("retro")
        || s.contains("arcade")
        || s.contains("synthwave")
        || s.contains("co dien")
    {
        return "retro";
    }
    if s.contains("chibi")
        || s.contains("meo")
        || s.contains("cao")
        || s.contains("tho")
        || s.contains("ky lan")
        || s.contains("anime")
        || s.contains("cu")
    {
        return "anime";
    }
    if s.contains("toi gian")
        || s.contains("minimal")
        || s.contains("giay")
        || s.contains("don gian")
        || s.contains("tinh khiet")
    {
        return "minimal";
    }
    "classic"
}

fn infer_engine(category: &str) -> &'static str {
    match category {
        "backgrounds" | "animated_themes" | "cursor_trails" | "click_effects" | "task_effects" => {
            "canvas2d"
        }
        "sound_packs" => "webaudio",
        "bgm_packs" => "audio_stream",
        _ => "svg",
    }
}

/// Strict 1:1 canonical category -> `shop_section` mapping (zero cross-shop leakage).
pub fn resolve_shop_section(category: &str) -> &'static str {
    match category.trim().to_ascii_lowercase().as_str() {
        "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "chat_bubbles"
        | "stickers" | "pets" => "profile_prestige",
        "themes" | "backgrounds" | "animated_themes" | "ui_effects" | "cursor_trails"
        | "click_effects" | "task_effects" | "exam_theme" | "answer_effect"
        | "transition_effect" | "timer_skin" | "timer_style" | "celebration_effect" => {
            "vip_fx_themes"
        }
        "bgm_packs" | "sound_packs" | "audio_studio" => "audio_bgm",
        "mld_vault_exclusive" | "upgrade_stones" | "study_perks" => "mld_vault",
        _ => "vip_fx_themes",
    }
}

fn shop_section_bit(section: &str) -> u8 {
    match section {
        "profile_prestige" => SEC_PROFILE_PRESTIGE,
        "vip_fx_themes" => SEC_VIP_FX_THEMES,
        "audio_bgm" => SEC_AUDIO_BGM,
        "mld_vault" => SEC_MLD_VAULT,
        _ => 0,
    }
}

fn resolve_mega_group(category: &str) -> &'static str {
    match category {
        "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "pets" => {
            "profile_identity"
        }
        "ui_effects" | "animated_themes" | "cursor_trails" | "click_effects" | "task_effects" => {
            "effects_fx"
        }
        "themes" | "backgrounds" => "spaces_bg",
        "bgm_packs" | "sound_packs" | "audio_studio" => "audio_focus",
        "chat_bubbles" | "stickers" => "social_chat",
        "exam_theme" | "answer_effect" | "transition_effect" | "timer_skin" | "timer_style"
        | "celebration_effect" => "exam_room",
        "mld_vault_exclusive" | "upgrade_stones" | "study_perks" => "mld_vault",
        _ => "effects_fx",
    }
}

fn resolve_main_tab(category: &str) -> (&'static str, u8) {
    match category {
        "exam_theme" | "answer_effect" | "transition_effect" | "timer_skin" | "timer_style"
        | "celebration_effect" => ("exam_room", TAB_EXAM_ROOM),
        "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "pets" | "chat_bubbles"
        | "stickers" => ("profile", TAB_PROFILE),
        "mld_vault_exclusive" | "upgrade_stones" | "study_perks" => ("mld_vault", TAB_MLD_VAULT),
        _ => ("space_audio", TAB_SPACE_AUDIO),
    }
}

pub fn category_to_equip_slot(category: &str) -> &'static str {
    match category {
        "titles" => "title",
        "badges" => "badge",
        "ui_effects" => "ui_effect",
        "sound_packs" => "sound_pack",
        "backgrounds" => "background",
        "task_effects" => "task_effect",
        "cursor_trails" => "cursor_trail",
        "click_effects" => "click_effect",
        "avatars" => "avatar",
        "avatar_frames" => "avatar_frame",
        "banners" => "banner",
        "chat_bubbles" => "chat_bubble",
        "stickers" => "stickers",
        "pets" => "pet_id",
        "bgm_packs" => "bgm_pack",
        "animated_themes" => "animated_theme",
        "themes" => "theme",
        "exam_theme" => "exam_theme",
        "answer_effect" => "answer_effect",
        "transition_effect" => "transition_effect",
        "timer_skin" | "timer_style" => "timer_style",
        "celebration_effect" => "celebration_effect",
        "mld_vault_exclusive" => "vault_exclusive",
        "upgrade_stones" => "upgrade_stone",
        "study_perks" => "study_perk",
        _ => "unknown",
    }
}

fn category_label_vi(cat: &str) -> &'static str {
    match cat {
        "avatars" => "Ảnh đại diện",
        "avatar_frames" => "Khung đại diện",
        "banners" => "Ảnh bìa hồ sơ",
        "titles" => "Danh hiệu học giả",
        "badges" => "Huy hiệu thành tích",
        "chat_bubbles" => "Khung tin nhắn",
        "stickers" => "Bộ nhãn dán",
        "pets" => "Linh thú đồng hành",
        "themes" => "Chủ đề giao diện",
        "backgrounds" => "Không gian nền",
        "animated_themes" => "Nền chuyển động",
        "ui_effects" => "Hiệu ứng giao diện",
        "cursor_trails" => "Vệt con trỏ",
        "click_effects" => "Hiệu ứng nhấn",
        "task_effects" => "Hiệu ứng hoàn thành",
        "exam_theme" => "Chủ đề phòng thi",
        "answer_effect" => "Phản hồi chọn đáp án",
        "transition_effect" => "Chuyển câu hỏi",
        "timer_skin" => "Đồng hồ phòng thi",
        "celebration_effect" => "Chúc mừng nộp bài",
        "bgm_packs" => "Nhạc nền tập trung",
        "sound_packs" => "Âm thanh tương tác",
        "mld_vault_exclusive" => "Tuyệt tác độc bản",
        "upgrade_stones" => "Đá tiến hóa bậc",
        "study_perks" => "Đặc quyền học tập",
        _ => "Vật phẩm khác",
    }
}

#[inline]
fn round_to_10(v: f64) -> u32 {
    ((v / 10.0).round() as u32) * 10
}

#[inline]
fn lerp_band(val: u32, in_lo: u32, in_hi: u32, out_lo: u32, out_hi: u32) -> u32 {
    if in_hi <= in_lo {
        return out_lo;
    }
    let ratio = ((val.clamp(in_lo, in_hi) - in_lo) as f64) / ((in_hi - in_lo) as f64);
    let mapped = (out_lo as f64) + ratio * ((out_hi - out_lo) as f64);
    round_to_10(mapped).clamp(out_lo, out_hi)
}

/// Rebalances non-vault pricing cleanly into v5 rarity tiers while keeping free starters free:
/// - Common:    50 – 250 MLC, 0 MLD
/// - Rare:      300 – 750 MLC, 0 MLD
/// - Epic:      800 – 1500 MLC, 0 – 2 MLD
/// - Legendary: 1600 – 2500 MLC, 3 – 5 MLD
/// - Mythic:    3000 – 3800 MLC, 6 – 8 MLD
fn rebalance_rarity_pricing(rarity: &str, raw_price: u32) -> (u32, u32) {
    if raw_price == 0 {
        return (0, 0);
    }
    match rarity.trim().to_ascii_lowercase().as_str() {
        "common" => {
            let mlc = round_to_10(raw_price as f64).clamp(50, 250);
            (mlc, 0)
        }
        "rare" => {
            let mlc = lerp_band(raw_price, 180, 650, 300, 750);
            (mlc, 0)
        }
        "epic" => {
            let mlc = lerp_band(raw_price, 250, 1200, 800, 1500);
            let mld = if mlc >= 1350 {
                2
            } else if mlc >= 1150 {
                1
            } else {
                0
            };
            (mlc, mld)
        }
        "legendary" => {
            let mlc = lerp_band(raw_price, 300, 2100, 1600, 2500);
            let mld = if mlc >= 2200 {
                5
            } else if mlc >= 1900 {
                4
            } else {
                3
            };
            (mlc, mld)
        }
        "mythic" | "unique" => {
            let mlc = lerp_band(raw_price, 1500, 2800, 3000, 3800);
            let mld = if mlc >= 3550 {
                8
            } else if mlc >= 3250 {
                7
            } else {
                6
            };
            (mlc, mld)
        }
        _ => (round_to_10(raw_price as f64).clamp(50, 250), 0),
    }
}

fn default_vip_badge(rarity: &str) -> Option<String> {
    match rarity.trim().to_ascii_lowercase().as_str() {
        "mythic" | "unique" => Some("VIP Pro Độc Bản".to_string()),
        "legendary" => Some("Huyền Thoại VIP".to_string()),
        _ => None,
    }
}

fn extract_colors_from_config(cfg: &Value) -> Vec<String> {
    let mut out = Vec::with_capacity(3);
    if let Some(arr) = cfg.get("colors").and_then(Value::as_array) {
        for v in arr.iter().take(3) {
            if let Some(s) = v.as_str() {
                out.push(s.to_string());
            }
        }
    } else if let Some(arr) = cfg.get("palette").and_then(Value::as_array) {
        for v in arr.iter().take(3) {
            if let Some(s) = v.as_str() {
                out.push(s.to_string());
            }
        }
    } else if let Some(arr) = cfg.get("bgColors").and_then(Value::as_array) {
        for v in arr.iter().take(2) {
            if let Some(s) = v.as_str() {
                out.push(s.to_string());
            }
        }
        if let Some(acc) = cfg.get("accent").and_then(Value::as_str) {
            out.push(acc.to_string());
        }
    } else if let Some(arr) = cfg.get("bgGradient").and_then(Value::as_array) {
        for v in arr.iter().take(2) {
            if let Some(s) = v.as_str() {
                out.push(s.to_string());
            }
        }
        if let Some(bc) = cfg.get("borderColor").and_then(Value::as_str) {
            out.push(bc.to_string());
        }
    } else {
        for key in [
            "primary",
            "primaryColor",
            "secondary",
            "secondaryColor",
            "accent",
            "accentColor",
            "themeColor",
        ] {
            if out.len() >= 3 {
                break;
            }
            if let Some(s) = cfg.get(key).and_then(Value::as_str) {
                if s.starts_with('#') || s.starts_with("rgb") {
                    out.push(s.to_string());
                }
            }
        }
    }
    if out.is_empty() {
        out.push("#6366F1".to_string());
        out.push("#38BDF8".to_string());
    }
    out
}

fn fold_compact_words(raw: &str) -> String {
    let folded = fold_vietnamese(raw);
    let mut out = String::with_capacity(folded.len());
    let mut prev_space = true;
    for b in folded.bytes() {
        if b.is_ascii_alphanumeric() {
            out.push(b as char);
            prev_space = false;
        } else if !prev_space {
            out.push(' ');
            prev_space = true;
        }
    }
    if out.ends_with(' ') {
        out.pop();
    }
    out
}

#[inline]
fn pack_p2(bytes: &[u8]) -> u16 {
    ((bytes[0] as u16) << 8) | (bytes[1] as u16)
}

#[inline]
fn pack_p3(bytes: &[u8]) -> u32 {
    ((bytes[0] as u32) << 16) | ((bytes[1] as u32) << 8) | (bytes[2] as u32)
}

#[inline]
fn is_subsequence(needle: &[u8], haystack: &[u8]) -> bool {
    if needle.is_empty() || needle.len() > haystack.len() {
        return false;
    }
    let mut ni = 0usize;
    for &hb in haystack {
        if hb == needle[ni] {
            ni += 1;
            if ni == needle.len() {
                return true;
            }
        }
    }
    false
}

struct IndexedShopRow {
    idx: u32,
    id: String,
    theme_alias: Option<String>,
    category: String,
    shop_section: String,
    section_mask: u8,
    mega_group: String,
    main_tab_mask: u8,
    rarity_bit: u8,
    rarity_rank: u8,
    style_mask: u16,
    price: u32,
    price_mld: u32,
    is_free: bool,
    sort_order: u32,
    norm_name: String,
    norm_hay: String,
    compact_name: Vec<u8>,
}

pub struct ShopIndex {
    pub summaries: Vec<ShopSummaryItem>,
    pub summary_json: String,
    rows: Vec<IndexedShopRow>,
    id_to_idx: HashMap<String, usize>,
    prefix2: HashMap<u16, Vec<u32>>,
    prefix3: HashMap<u32, Vec<u32>>,
}

impl ShopIndex {
    fn build() -> Self {
        let core = parse_core_catalog();
        let v3 = parse_v3_catalog();
        let themes = parse_themes_catalog();
        let phase2 = parse_phase2_catalog();
        let exam = default_exam_shop_items();
        let mld_vault = default_mld_vault_items();
        let v5_bgm = v5_bgm_tracks();
        let v5_sfx = v5_sfx_packs();

        let total_cap = core.len()
            + v3.len()
            + themes.len()
            + phase2.len()
            + exam.len()
            + mld_vault.len()
            + v5_bgm.len()
            + v5_sfx.len();
        let mut summaries = Vec::with_capacity(total_cap);
        let mut rows = Vec::with_capacity(total_cap);
        let mut id_to_idx = HashMap::with_capacity(total_cap + 32);
        let mut seen_ids = HashSet::with_capacity(total_cap + 32);
        let mut prefix2: HashMap<u16, Vec<u32>> = HashMap::with_capacity(1024);
        let mut prefix3: HashMap<u32, Vec<u32>> = HashMap::with_capacity(4096);

        let mut push_item = |summary: ShopSummaryItem| {
            // Structural uniqueness & anti-leakage guard
            if !seen_ids.insert(summary.id.clone()) {
                return;
            }
            let idx = summaries.len() as u32;
            let mut s = summary;
            s.index = idx;
            let canonical_section = resolve_shop_section(&s.category);
            s.shop_section = canonical_section.to_string();

            let (_, main_tab_mask) = resolve_main_tab(&s.category);
            let section_mask = shop_section_bit(canonical_section);
            let r_bit = rarity_bit(&s.rarity);
            let r_rank = rarity_rank(&s.rarity);
            let mut s_mask = style_bit(&s.style);
            for st in &s.styles {
                s_mask |= style_bit(st);
            }
            if s_mask == 0 {
                s_mask = style_bit("classic");
            }

            let norm_name = fold_compact_words(&s.name);
            let norm_hay = fold_compact_words(&format!(
                "{} {} {} {} {} {}",
                s.name, s.id, s.category, s.shop_section, s.style, s.description
            ));
            let compact_name: Vec<u8> = norm_name
                .bytes()
                .filter(|b| b.is_ascii_alphanumeric())
                .collect();

            // Index 2-char and 3-char word prefixes for sub-0.1ms candidate lookup
            for word in norm_hay.split_ascii_whitespace() {
                let wb = word.as_bytes();
                if wb.len() >= 2 {
                    let list = prefix2.entry(pack_p2(wb)).or_default();
                    if list.last().copied() != Some(idx) {
                        list.push(idx);
                    }
                }
                if wb.len() >= 3 {
                    let list = prefix3.entry(pack_p3(wb)).or_default();
                    if list.last().copied() != Some(idx) {
                        list.push(idx);
                    }
                }
            }

            let theme_alias = if s.category == "themes" && !s.id.starts_with("theme:") {
                Some(format!("theme:{}", s.id))
            } else {
                None
            };

            id_to_idx.insert(s.id.clone(), idx as usize);
            if let Some(ref alias) = theme_alias {
                id_to_idx.insert(alias.clone(), idx as usize);
            }

            rows.push(IndexedShopRow {
                idx,
                id: s.id.clone(),
                theme_alias,
                category: s.category.clone(),
                shop_section: s.shop_section.clone(),
                section_mask,
                mega_group: s.mega_group.clone(),
                main_tab_mask,
                rarity_bit: r_bit,
                rarity_rank: r_rank,
                style_mask: s_mask,
                price: s.price,
                price_mld: s.price_mld,
                is_free: s.is_free,
                sort_order: s.sort_order,
                norm_name,
                norm_hay,
                compact_name,
            });
            summaries.push(s);
        };

        let mut seq = 100u32;

        // 1. Core (520)
        for item in core {
            seq += 1;
            let (main_tab, _) = resolve_main_tab(&item.category);
            let style = infer_style_tag(&format!("{} {}", item.name, item.description)).to_string();
            let colors = extract_colors_from_config(&item.config);
            let (price, price_mld) = rebalance_rarity_pricing(&item.rarity, item.price);
            let fx_preset = resolve_vip_fx_preset(&item.id, &item.category, &style).to_string();
            let vip_badge = default_vip_badge(&item.rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                shop_section: resolve_shop_section(&item.category).to_string(),
                main_tab: main_tab.to_string(),
                mega_group: resolve_mega_group(&item.category).to_string(),
                bundle: "core".to_string(),
                rarity: item.rarity,
                price,
                price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: style.clone(),
                styles: vec![style],
                engine: infer_engine(&item.category).to_string(),
                colors,
                is_free: price == 0 && price_mld == 0,
                skin_key: None,
                is_dark: None,
                sort_order: seq,
            });
        }

        // 2. V3 Extensions (62)
        for item in v3 {
            seq += 1;
            let (main_tab, _) = resolve_main_tab(&item.category);
            let style = infer_style_tag(&format!("{} {}", item.name, item.description)).to_string();
            let colors = extract_colors_from_config(&item.config);
            let (price, price_mld) = rebalance_rarity_pricing(&item.rarity, item.price);
            let fx_preset = resolve_vip_fx_preset(&item.id, &item.category, &style).to_string();
            let vip_badge = default_vip_badge(&item.rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                shop_section: resolve_shop_section(&item.category).to_string(),
                main_tab: main_tab.to_string(),
                mega_group: resolve_mega_group(&item.category).to_string(),
                bundle: "v3".to_string(),
                rarity: item.rarity,
                price,
                price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: style.clone(),
                styles: vec![style],
                engine: infer_engine(&item.category).to_string(),
                colors,
                is_free: price == 0 && price_mld == 0,
                skin_key: None,
                is_dark: None,
                sort_order: seq,
            });
        }

        // 3. 20 Canonical Themes
        for t in themes {
            seq += 1;
            let rarity = if t.coin_price >= 500 {
                "legendary"
            } else if t.coin_price >= 350 {
                "epic"
            } else if t.free {
                "common"
            } else {
                "rare"
            };
            let style = infer_style_tag(&format!("{} {}", t.label, t.description)).to_string();
            let (price, price_mld) = if t.free || t.coin_price == 0 {
                (0, 0)
            } else {
                rebalance_rarity_pricing(rarity, t.coin_price)
            };
            let fx_preset = resolve_vip_fx_preset(&t.id, "themes", &style).to_string();
            let vip_badge = default_vip_badge(rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: t.id,
                name: t.label,
                description: t.description,
                category: "themes".to_string(),
                shop_section: "vip_fx_themes".to_string(),
                main_tab: "space_audio".to_string(),
                mega_group: "spaces_bg".to_string(),
                bundle: "theme".to_string(),
                rarity: rarity.to_string(),
                price,
                price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: style.clone(),
                styles: vec![style],
                engine: "svg".to_string(),
                colors: t.swatches.to_vec(),
                is_free: t.free || (price == 0 && price_mld == 0),
                skin_key: None,
                is_dark: Some(t.is_dark),
                sort_order: seq,
            });
        }

        // 4. Phase 2 Expansion (446 deduplicated — zero "Không Gian..." background overlap!)
        for item in phase2 {
            // Defense-in-depth against any overlapping "Không Gian..." phase2 background duplicates
            if item.category == "backgrounds"
                && (item.id.starts_with("bg_p2_") || item.name.starts_with("Không Gian "))
            {
                continue;
            }
            seq += 1;
            let (main_tab, _) = resolve_main_tab(&item.category);
            let styles = if item.styles.is_empty() {
                vec![item.style.clone()]
            } else {
                item.styles
            };
            let (price, price_mld) = rebalance_rarity_pricing(&item.rarity, item.price);
            let fx_preset =
                resolve_vip_fx_preset(&item.id, &item.category, &item.style).to_string();
            let vip_badge = default_vip_badge(&item.rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                shop_section: resolve_shop_section(&item.category).to_string(),
                main_tab: main_tab.to_string(),
                mega_group: item.mega_group,
                bundle: "phase2".to_string(),
                rarity: item.rarity,
                price,
                price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: item.style,
                styles,
                engine: item.engine,
                colors: item.colors.to_vec(),
                is_free: price == 0 && price_mld == 0,
                skin_key: None,
                is_dark: None,
                sort_order: seq,
            });
        }

        // 5. Exam Room Shop (21)
        for item in exam {
            let style = infer_style_tag(&format!("{} {}", item.name, item.description)).to_string();
            let (price, price_mld) = rebalance_rarity_pricing(&item.rarity, item.price_mlc);
            let fx_preset = resolve_vip_fx_preset(&item.id, &item.category, &style).to_string();
            let vip_badge = default_vip_badge(&item.rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                shop_section: resolve_shop_section(&item.category).to_string(),
                main_tab: "exam_room".to_string(),
                mega_group: "exam_room".to_string(),
                bundle: "exam".to_string(),
                rarity: item.rarity,
                price,
                price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: style.clone(),
                styles: vec![style],
                engine: "svg".to_string(),
                colors: item.preview_colors,
                is_free: price == 0 && price_mld == 0,
                skin_key: Some(item.skin_key),
                is_dark: None,
                sort_order: item.sort_order,
            });
        }

        // 6. Curated v5.0 16-Track Focus BGM & 8-Pack Lifecycle SFX (`shop_section = "audio_bgm"`)
        for track in v5_bgm {
            seq += 1;
            let fx_preset = resolve_vip_fx_preset(&track.id, "bgm_packs", &track.style).to_string();
            let vip_badge = default_vip_badge(&track.rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: track.id,
                name: track.name_vi,
                description: track.description_vi,
                category: "bgm_packs".to_string(),
                shop_section: "audio_bgm".to_string(),
                main_tab: "space_audio".to_string(),
                mega_group: "audio_focus".to_string(),
                bundle: "v5_audio".to_string(),
                rarity: track.rarity,
                price: track.price_mlc,
                price_mld: track.price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: track.style.clone(),
                styles: vec![track.style],
                engine: "audio_stream".to_string(),
                colors: track.accent_colors.to_vec(),
                is_free: track.price_mlc == 0 && track.price_mld == 0,
                skin_key: None,
                is_dark: None,
                sort_order: seq,
            });
        }

        for pack in v5_sfx {
            seq += 1;
            let mapped_style = infer_style_tag(&format!("{} {}", pack.name_vi, pack.style)).to_string();
            let fx_preset = resolve_vip_fx_preset(&pack.id, "sound_packs", &mapped_style).to_string();
            let vip_badge = default_vip_badge(&pack.rarity);
            push_item(ShopSummaryItem {
                index: 0,
                id: pack.id,
                name: pack.name_vi,
                description: pack.description_vi,
                category: "sound_packs".to_string(),
                shop_section: "audio_bgm".to_string(),
                main_tab: "space_audio".to_string(),
                mega_group: "audio_focus".to_string(),
                bundle: "v5_audio".to_string(),
                rarity: pack.rarity,
                price: pack.price_mlc,
                price_mld: pack.price_mld,
                max_tier: 4,
                fx_preset,
                vip_badge,
                style: mapped_style.clone(),
                styles: vec![mapped_style],
                engine: "webaudio".to_string(),
                colors: pack.accent_colors.to_vec(),
                is_free: pack.price_mlc == 0 && pack.price_mld == 0,
                skin_key: None,
                is_dark: None,
                sort_order: seq,
            });
        }

        // 7. Curated MLD Vault (`shop_section = "mld_vault"`)
        for v in mld_vault {
            push_item(ShopSummaryItem {
                index: 0,
                id: v.id,
                name: v.name,
                description: v.description,
                category: v.category.clone(),
                shop_section: "mld_vault".to_string(),
                main_tab: "mld_vault".to_string(),
                mega_group: "mld_vault".to_string(),
                bundle: "mld_vault".to_string(),
                rarity: v.rarity,
                price: v.price_mlc,
                price_mld: v.price_mld,
                max_tier: v.max_tier,
                fx_preset: v.fx_preset,
                vip_badge: v.vip_badge,
                style: v.style.clone(),
                styles: vec![v.style],
                engine: v.engine,
                colors: v.colors,
                is_free: v.price_mlc == 0 && v.price_mld == 0,
                skin_key: None,
                is_dark: None,
                sort_order: v.sort_order,
            });
        }

        let summary_json = serde_json::to_string(&summaries).unwrap_or_else(|_| "[]".to_string());

        ShopIndex {
            summaries,
            summary_json,
            rows,
            id_to_idx,
            prefix2,
            prefix3,
        }
    }

    pub fn lookup(&self, id: &str) -> Option<&ShopSummaryItem> {
        let trimmed = id.trim();
        if let Some(&idx) = self.id_to_idx.get(trimmed) {
            return self.summaries.get(idx);
        }
        if let Some(stripped) = trimmed.strip_prefix("theme:") {
            if let Some(&idx) = self.id_to_idx.get(stripped) {
                return self.summaries.get(idx);
            }
        }
        None
    }

    #[allow(clippy::too_many_arguments)]
    pub fn filter_indices(
        &self,
        main_tab: &str,
        sub_cat: &str,
        rarity: &str,
        style: &str,
        status: &str,
        sort: &str,
        query: &str,
        owned_csv: &str,
        equipped_csv: &str,
    ) -> Vec<u32> {
        let tab_norm = main_tab.trim().to_ascii_lowercase();
        let inventory_mode = matches!(tab_norm.as_str(), "inventory" | "owned");
        let (tab_mask, section_mask): (u8, u8) = match tab_norm.as_str() {
            "" | "all" | "inventory" | "owned" => (0xFF, 0xFF),
            // New v5.0 4-section strict filters
            "profile_prestige" => (0xFF, SEC_PROFILE_PRESTIGE),
            "vip_fx_themes" => (0xFF, SEC_VIP_FX_THEMES),
            "audio_bgm" => (0xFF, SEC_AUDIO_BGM),
            "mld_vault" => (0xFF, SEC_MLD_VAULT),
            // Legacy v4 main_tab compatibility
            "exam_room" | "exam" => (TAB_EXAM_ROOM, 0xFF),
            "profile" | "profile_identity" | "social_chat" => (TAB_PROFILE, 0xFF),
            "space_audio" | "spaces_bg" | "effects_fx" | "audio_focus" => (TAB_SPACE_AUDIO, 0xFF),
            _ => (0xFF, 0xFF),
        };

        let sub_norm = sub_cat.trim().to_ascii_lowercase();
        let sub_filter_active = !sub_norm.is_empty() && sub_norm != "all";

        let rarity_norm = rarity.trim().to_ascii_lowercase();
        let rarity_mask: u8 = if rarity_norm.is_empty() || rarity_norm == "all" {
            0xFF
        } else {
            let mut m = 0u8;
            for part in rarity_norm.split(',') {
                m |= rarity_bit(part);
            }
            if m == 0 {
                0xFF
            } else {
                m
            }
        };

        let style_norm = style.trim().to_ascii_lowercase();
        let style_mask: u16 = if style_norm.is_empty() || style_norm == "all" {
            0xFFFF
        } else {
            let mut m = 0u16;
            for part in style_norm.split(',') {
                m |= style_bit(part);
            }
            if m == 0 {
                0xFFFF
            } else {
                m
            }
        };

        let status_norm = status.trim().to_ascii_lowercase();
        let need_owned_set =
            inventory_mode || matches!(status_norm.as_str(), "owned" | "unowned");
        let need_equipped_set = status_norm == "equipped";

        let owned_set: HashSet<&str> = if need_owned_set && !owned_csv.trim().is_empty() {
            owned_csv
                .split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .collect()
        } else {
            HashSet::new()
        };

        let equipped_set: HashSet<&str> = if need_equipped_set && !equipped_csv.trim().is_empty() {
            equipped_csv
                .split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .collect()
        } else {
            HashSet::new()
        };

        let matches_sub = |row: &IndexedShopRow| -> bool {
            if !sub_filter_active {
                return true;
            }
            if row.category == sub_norm
                || row.shop_section == sub_norm
                || row.mega_group == sub_norm
            {
                return true;
            }
            if (sub_norm == "timer_style" && row.category == "timer_skin")
                || (sub_norm == "timer_skin" && row.category == "timer_style")
                || (sub_norm == "theme" && row.category == "themes")
            {
                return true;
            }
            false
        };

        let is_row_owned = |row: &IndexedShopRow| -> bool {
            if row.is_free {
                return true;
            }
            if owned_set.contains(row.id.as_str()) {
                return true;
            }
            if let Some(ref alias) = row.theme_alias {
                if owned_set.contains(alias.as_str()) {
                    return true;
                }
            }
            false
        };

        let is_row_equipped = |row: &IndexedShopRow| -> bool {
            if equipped_set.contains(row.id.as_str()) {
                return true;
            }
            if let Some(ref alias) = row.theme_alias {
                if equipped_set.contains(alias.as_str()) {
                    return true;
                }
            }
            false
        };

        let passes_filters = |row: &IndexedShopRow| -> bool {
            if (row.main_tab_mask & tab_mask) == 0 {
                return false;
            }
            if (row.section_mask & section_mask) == 0 {
                return false;
            }
            if (row.rarity_bit & rarity_mask) == 0 {
                return false;
            }
            if (row.style_mask & style_mask) == 0 {
                return false;
            }
            if !matches_sub(row) {
                return false;
            }
            if inventory_mode && !is_row_owned(row) {
                return false;
            }
            match status_norm.as_str() {
                "owned" => {
                    if !is_row_owned(row) {
                        return false;
                    }
                }
                "unowned" => {
                    if is_row_owned(row) {
                        return false;
                    }
                }
                "equipped" => {
                    if !is_row_equipped(row) {
                        return false;
                    }
                }
                "free" => {
                    if !row.is_free {
                        return false;
                    }
                }
                "mld_only"
                    if row.price_mld == 0 => {
                        return false;
                    }
                _ => {}
            }
            true
        };

        let norm_q = fold_compact_words(query);
        let sort_norm = sort.trim().to_ascii_lowercase();

        if norm_q.is_empty() {
            let mut out: Vec<u32> = Vec::with_capacity(self.rows.len());
            for row in &self.rows {
                if passes_filters(row) {
                    out.push(row.idx);
                }
            }
            self.sort_indices(&mut out, &sort_norm);
            return out;
        }

        let tokens: Vec<&str> = norm_q.split_ascii_whitespace().collect();
        let compact_q: Vec<u8> = norm_q
            .bytes()
            .filter(|b| b.is_ascii_alphanumeric())
            .collect();

        // Fast candidate slice using prefix3/prefix2 index on the longest token
        let best_tok = tokens.iter().copied().max_by_key(|t| t.len()).unwrap_or("");
        let pref_candidates: Option<&[u32]> = if best_tok.len() >= 3 {
            self.prefix3.get(&pack_p3(best_tok.as_bytes())).map(Vec::as_slice)
        } else if best_tok.len() == 2 {
            self.prefix2.get(&pack_p2(best_tok.as_bytes())).map(Vec::as_slice)
        } else {
            None
        };

        let score_row = |row: &IndexedShopRow| -> i32 {
            let mut score = 0i32;
            if row.norm_name == norm_q {
                score += 200;
            } else if row.norm_name.starts_with(&norm_q) {
                score += 140;
            } else if row.norm_name.contains(&norm_q) {
                score += 100;
            } else if row.norm_hay.contains(&norm_q) {
                score += 55;
            }

            let mut matched_tokens = 0usize;
            for &tok in &tokens {
                if row.norm_name.contains(tok) {
                    score += 36;
                    matched_tokens += 1;
                } else if row.norm_hay.contains(tok) {
                    score += 18;
                    matched_tokens += 1;
                }
            }

            if matched_tokens == tokens.len() {
                score += 30;
            } else if score == 0
                && compact_q.len() >= 3
                && is_subsequence(&compact_q, &row.compact_name)
            {
                score += 25;
            } else if matched_tokens < tokens.len() && tokens.len() > 1 && matched_tokens * 2 < tokens.len() {
                return 0;
            }
            score
        };

        let mut scored: Vec<(i32, u32)> = Vec::with_capacity(64);
        if let Some(cands) = pref_candidates {
            for &idx in cands {
                let row = &self.rows[idx as usize];
                if !passes_filters(row) {
                    continue;
                }
                let sc = score_row(row);
                if sc > 0 {
                    scored.push((sc, idx));
                }
            }
        }

        if scored.is_empty() {
            for row in &self.rows {
                if !passes_filters(row) {
                    continue;
                }
                let sc = score_row(row);
                if sc > 0 {
                    scored.push((sc, row.idx));
                }
            }
        }

        match sort_norm.as_str() {
            "price_asc" => scored.sort_unstable_by(|a, b| {
                let ra = &self.rows[a.1 as usize];
                let rb = &self.rows[b.1 as usize];
                ra.price
                    .cmp(&rb.price)
                    .then_with(|| ra.price_mld.cmp(&rb.price_mld))
                    .then_with(|| b.0.cmp(&a.0))
                    .then_with(|| a.1.cmp(&b.1))
            }),
            "price_desc" => scored.sort_unstable_by(|a, b| {
                let ra = &self.rows[a.1 as usize];
                let rb = &self.rows[b.1 as usize];
                rb.price
                    .cmp(&ra.price)
                    .then_with(|| rb.price_mld.cmp(&ra.price_mld))
                    .then_with(|| b.0.cmp(&a.0))
                    .then_with(|| a.1.cmp(&b.1))
            }),
            "rarity_desc" => scored.sort_unstable_by(|a, b| {
                let ra = &self.rows[a.1 as usize];
                let rb = &self.rows[b.1 as usize];
                rb.rarity_rank
                    .cmp(&ra.rarity_rank)
                    .then_with(|| b.0.cmp(&a.0))
                    .then_with(|| a.1.cmp(&b.1))
            }),
            "newest" => scored.sort_unstable_by_key(|a| std::cmp::Reverse(a.1)),
            _ => scored.sort_unstable_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1))),
        }

        scored.into_iter().map(|(_, idx)| idx).collect()
    }

    fn sort_indices(&self, indices: &mut [u32], sort_norm: &str) {
        match sort_norm {
            "price_asc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                ra.price
                    .cmp(&rb.price)
                    .then_with(|| ra.price_mld.cmp(&rb.price_mld))
                    .then_with(|| a.cmp(&b))
            }),
            "price_desc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                rb.price
                    .cmp(&ra.price)
                    .then_with(|| rb.price_mld.cmp(&ra.price_mld))
                    .then_with(|| a.cmp(&b))
            }),
            "rarity_desc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                rb.rarity_rank
                    .cmp(&ra.rarity_rank)
                    .then_with(|| rb.price.cmp(&ra.price))
                    .then_with(|| a.cmp(&b))
            }),
            "rarity_asc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                ra.rarity_rank
                    .cmp(&rb.rarity_rank)
                    .then_with(|| ra.price.cmp(&rb.price))
                    .then_with(|| a.cmp(&b))
            }),
            "newest" => indices.sort_unstable_by_key(|&a| std::cmp::Reverse(a)),
            "name_asc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                ra.norm_name.cmp(&rb.norm_name).then_with(|| a.cmp(&b))
            }),
            _ => {
                indices.sort_unstable_by(|&a, &b| {
                    let ra = &self.rows[a as usize];
                    let rb = &self.rows[b as usize];
                    ra.sort_order.cmp(&rb.sort_order).then_with(|| a.cmp(&b))
                });
            }
        }
    }
}

thread_local! {
    static SHOP_INDEX: RefCell<Option<ShopIndex>> = const { RefCell::new(None) };
}

pub fn with_shop_index<R>(f: impl FnOnce(&ShopIndex) -> R) -> R {
    SHOP_INDEX.with(|cell| {
        let mut guard = cell.borrow_mut();
        if guard.is_none() {
            *guard = Some(ShopIndex::build());
        }
        f(guard.as_ref().expect("initialized shop index"))
    })
}

#[allow(clippy::too_many_arguments)]
pub fn shop_filter_indices_u32_impl(
    main_tab: &str,
    sub_cat: &str,
    rarity: &str,
    style: &str,
    status: &str,
    sort: &str,
    query: &str,
    owned_csv: &str,
    equipped_csv: &str,
) -> Vec<u32> {
    with_shop_index(|idx| {
        idx.filter_indices(
            main_tab,
            sub_cat,
            rarity,
            style,
            status,
            sort,
            query,
            owned_csv,
            equipped_csv,
        )
    })
}

pub fn shop_get_catalog_summary_json_impl() -> String {
    with_shop_index(|idx| idx.summary_json.clone())
}

/// Returns the canonical 4-section Shop v5.0 taxonomy with exact category lists & live item counts.
pub fn shop_v5_sections_json_impl() -> String {
    with_shop_index(|idx| {
        let mut cat_counts: HashMap<&str, usize> = HashMap::new();
        let mut sec_counts: HashMap<&str, usize> = HashMap::new();
        for it in &idx.summaries {
            *cat_counts.entry(it.category.as_str()).or_insert(0) += 1;
            *sec_counts.entry(it.shop_section.as_str()).or_insert(0) += 1;
        }

        #[allow(clippy::type_complexity)]
        let sections_meta: [(&str, &str, &str, &[&str], &[&str]); 4] = [
            (
                "profile_prestige",
                "Hồ Sơ & Uy Tín",
                "Tạo dấu ấn cá nhân với chân dung, khung viền, danh hiệu, huy hiệu và linh thú đồng hành.",
                &[
                    "avatars",
                    "avatar_frames",
                    "banners",
                    "titles",
                    "badges",
                    "chat_bubbles",
                    "stickers",
                    "pets",
                ],
                &["MLC", "MLD"],
            ),
            (
                "vip_fx_themes",
                "Chủ Đề & Hiệu Ứng VIP",
                "Tùy biến giao diện học tập, không gian phòng thi, nền chuyển động và hiệu ứng tương tác.",
                &[
                    "themes",
                    "backgrounds",
                    "animated_themes",
                    "ui_effects",
                    "cursor_trails",
                    "click_effects",
                    "task_effects",
                    "exam_theme",
                    "answer_effect",
                    "transition_effect",
                    "timer_skin",
                    "celebration_effect",
                ],
                &["MLC", "MLD"],
            ),
            (
                "audio_bgm",
                "Âm Thanh & Nhạc Tập Trung",
                "Bộ nhạc nền tập trung sâu và gói âm thanh phản hồi êm ái cho mọi phiên ôn luyện.",
                &["bgm_packs", "sound_packs"],
                &["MLC", "MLD"],
            ),
            (
                "mld_vault",
                "Kho Kim Cương Tri Thức (MLD)",
                "Tuyệt tác độc bản, đá tiến hóa bậc 2–4 và đặc quyền học tập đổi bằng Kim Cương Tri Thức (MLD).",
                &["mld_vault_exclusive", "upgrade_stones", "study_perks"],
                &["MLD", "MLC"],
            ),
        ];

        let sections: Vec<Value> = sections_meta
            .iter()
            .map(|(sec_id, label_vi, subtitle_vi, cats, currencies)| {
                let cat_list: Vec<Value> = cats
                    .iter()
                    .map(|c| {
                        json!({
                            "id": c,
                            "label_vi": category_label_vi(c),
                            "count": cat_counts.get(c).copied().unwrap_or(0),
                        })
                    })
                    .collect();
                json!({
                    "id": sec_id,
                    "label_vi": label_vi,
                    "subtitle_vi": subtitle_vi,
                    "total_items": sec_counts.get(sec_id).copied().unwrap_or(0),
                    "currencies": currencies,
                    "categories": cat_list,
                })
            })
            .collect();

        json!({
            "version": "5.0",
            "total_items": idx.summaries.len(),
            "sections": sections,
        })
        .to_string()
    })
}

pub fn shop_export_full_bundles_json_impl() -> String {
    let exam_items = default_exam_shop_items();
    let exam_json = serde_json::to_string(&exam_items).unwrap_or_else(|_| "[]".to_string());
    let vault_items = default_mld_vault_items();
    let vault_json = serde_json::to_string(&vault_items).unwrap_or_else(|_| "[]".to_string());
    let v5_bgm = v5_bgm_tracks();
    let v5_sfx = v5_sfx_packs();
    let v5_audio_count = v5_bgm.len() + v5_sfx.len();
    let phase2_count = crate::shop::catalog_phase2::PHASE2_ITEM_COUNT;
    let total = 520 + 62 + 20 + phase2_count + exam_items.len() + vault_items.len() + v5_audio_count;
    format!(
        r#"{{"total":{total},"counts":{{"core":520,"v3":62,"themes":20,"phase2":{phase2_count},"exam":{},"mld_vault":{},"v5_audio":{v5_audio_count}}},"core":{CORE_CATALOG_JSON},"v3":{V3_CATALOG_JSON},"themes":{THEMES_CATALOG_JSON},"phase2":{PHASE2_CATALOG_JSON},"exam":{exam_json},"mld_vault":{vault_json},"canonical_theme_backdrop_presets":{CANONICAL_THEME_BACKDROP_PRESETS_JSON}}}"#,
        exam_items.len(),
        vault_items.len(),
    )
}

/// Deterministic weekly limited rotation using BLAKE3 hash of ISO year + week, 15% discount.
pub fn shop_weekly_rotation_json_impl(iso_year: i32, iso_week: u32) -> String {
    let week = iso_week.clamp(1, 53);
    let week_key = format!("{iso_year:04}-W{week:02}");
    let seed_input = format!("metalearn-v5-weekly-rotation:{week_key}");
    let hash = blake3::hash(seed_input.as_bytes());
    let seed_bytes = hash.as_bytes();
    let seed_hex: String = seed_bytes[..8].iter().map(|b| format!("{b:02x}")).collect();

    let result = with_shop_index(|idx| {
        let pool: Vec<&ShopSummaryItem> = idx
            .summaries
            .iter()
            .filter(|it| {
                !it.is_free
                    && it.shop_section != "mld_vault"
                    && matches!(it.rarity.as_str(), "epic" | "legendary" | "mythic")
            })
            .collect();

        let mut picked = Vec::with_capacity(6);
        let mut used_indices = HashSet::with_capacity(8);

        if !pool.is_empty() {
            let mut step = 0u64;
            while picked.len() < 6 && picked.len() < pool.len() && step < 128 {
                let mut h_in = Vec::with_capacity(seed_input.len() + 12);
                h_in.extend_from_slice(seed_input.as_bytes());
                h_in.extend_from_slice(&step.to_le_bytes());
                let digest = blake3::hash(&h_in);
                let raw = u64::from_le_bytes(digest.as_bytes()[0..8].try_into().unwrap());
                let pick_idx = (raw as usize) % pool.len();
                step += 1;

                if !used_indices.insert(pick_idx) {
                    continue;
                }
                let it = pool[pick_idx];
                let rotation_price_mlc = ((it.price as f64) * 0.85).round() as u32;
                let mld_cost = match it.rarity.as_str() {
                    "mythic" => 5,
                    "legendary" => 3,
                    _ => 1,
                };
                picked.push(WeeklyRotationItem {
                    id: it.id.clone(),
                    name: it.name.clone(),
                    category: it.category.clone(),
                    shop_section: it.shop_section.clone(),
                    main_tab: it.main_tab.clone(),
                    rarity: it.rarity.clone(),
                    original_price_mlc: it.price,
                    rotation_price_mlc,
                    discount_pct: 15,
                    mld_cost,
                    limited_tag: format!("Xoay vòng tuần {week_key}"),
                });
            }
        }

        WeeklyRotationResult {
            iso_year,
            iso_week: week,
            week_key,
            discount_pct: 15,
            seed_hex,
            items: picked,
        }
    });

    serde_json::to_string(&result).unwrap_or_else(|e| json!({ "error": e.to_string() }).to_string())
}

pub fn shop_validate_action_json_impl(req_json: &str) -> String {
    let req: ShopActionValidationRequest = match serde_json::from_str(req_json) {
        Ok(v) => v,
        Err(e) => {
            let res = ShopActionValidationResult {
                valid: false,
                ok: false,
                action: "unknown".into(),
                code: "INVALID_JSON".into(),
                message: format!("Dữ liệu yêu cầu không hợp lệ: {e}"),
                item_id: None,
                category: None,
                shop_section: None,
                equip_slot: None,
                price_mlc: None,
                price_mld: None,
                remaining_balance_mlc: None,
                remaining_balance_mld: None,
                already_owned: false,
                insufficient_funds: false,
                unowned_loadout_ids: Vec::new(),
            };
            return serde_json::to_string(&res).unwrap_or_else(|_| "{}".into());
        }
    };

    let action = req.action.trim().to_ascii_lowercase();
    let owned_set: HashSet<&str> = req.owned_ids.iter().map(String::as_str).collect();
    let is_owned_id = |id: &str, is_free: bool| -> bool {
        if is_free {
            return true;
        }
        if owned_set.contains(id) {
            return true;
        }
        if let Some(stripped) = id.strip_prefix("theme:") {
            if owned_set.contains(stripped) {
                return true;
            }
        } else {
            let prefixed = format!("theme:{id}");
            if owned_set.contains(prefixed.as_str()) {
                return true;
            }
        }
        false
    };

    let res = with_shop_index(|idx| match action.as_str() {
        "buy" | "purchase" => {
            let Some(item) = idx.lookup(&req.item_id) else {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "buy".into(),
                    code: "ITEM_NOT_FOUND".into(),
                    message: "Không tìm thấy vật phẩm trong kho cửa hàng.".into(),
                    item_id: Some(req.item_id.clone()),
                    category: None,
                    shop_section: None,
                    equip_slot: None,
                    price_mlc: None,
                    price_mld: None,
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: Vec::new(),
                };
            };

            let is_consumable =
                matches!(item.category.as_str(), "upgrade_stones" | "study_perks");
            if !is_consumable && is_owned_id(&item.id, item.is_free) {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "buy".into(),
                    code: "ALREADY_OWNED".into(),
                    message: format!("Bạn đã sở hữu \"{}\", không thể mua trùng.", item.name),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(item.price),
                    price_mld: Some(item.price_mld),
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: true,
                    insufficient_funds: false,
                    unowned_loadout_ids: Vec::new(),
                };
            }

            let discount = req.discount_pct.unwrap_or(0).min(80);
            let effective_price = if discount > 0 {
                ((item.price as f64) * (100.0 - discount as f64) / 100.0).round() as u32
            } else {
                item.price
            };
            let effective_mld = item.price_mld;

            if let Some(exp) = req.expected_price {
                if exp != effective_price && exp != item.price {
                    return ShopActionValidationResult {
                        valid: false,
                        ok: false,
                        action: "buy".into(),
                        code: "PRICE_MISMATCH".into(),
                        message: format!(
                            "Giá vật phẩm không khớp (yêu cầu {} MLC, thực tế {} MLC).",
                            exp, effective_price
                        ),
                        item_id: Some(item.id.clone()),
                        category: Some(item.category.clone()),
                        shop_section: Some(item.shop_section.clone()),
                        equip_slot: Some(category_to_equip_slot(&item.category).into()),
                        price_mlc: Some(effective_price),
                        price_mld: Some(effective_mld),
                        remaining_balance_mlc: Some(req.balance_mlc),
                        remaining_balance_mld: Some(req.balance_mld),
                        already_owned: false,
                        insufficient_funds: req.balance_mlc < effective_price as i64
                            || req.balance_mld < effective_mld as i64,
                        unowned_loadout_ids: Vec::new(),
                    };
                }
            }

            if let Some(exp_mld) = req.expected_price_mld {
                if exp_mld != effective_mld {
                    return ShopActionValidationResult {
                        valid: false,
                        ok: false,
                        action: "buy".into(),
                        code: "PRICE_MISMATCH".into(),
                        message: format!(
                            "Giá Kim Cương Tri Thức (MLD) không khớp (yêu cầu {} MLD, thực tế {} MLD).",
                            exp_mld, effective_mld
                        ),
                        item_id: Some(item.id.clone()),
                        category: Some(item.category.clone()),
                        shop_section: Some(item.shop_section.clone()),
                        equip_slot: Some(category_to_equip_slot(&item.category).into()),
                        price_mlc: Some(effective_price),
                        price_mld: Some(effective_mld),
                        remaining_balance_mlc: Some(req.balance_mlc),
                        remaining_balance_mld: Some(req.balance_mld),
                        already_owned: false,
                        insufficient_funds: req.balance_mlc < effective_price as i64
                            || req.balance_mld < effective_mld as i64,
                        unowned_loadout_ids: Vec::new(),
                    };
                }
            }

            if req.balance_mlc < effective_price as i64 {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "buy".into(),
                    code: "INSUFFICIENT_MLC".into(),
                    message: format!(
                        "Số dư MLC không đủ (cần {} MLC, hiện có {} MLC).",
                        effective_price, req.balance_mlc
                    ),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(effective_price),
                    price_mld: Some(effective_mld),
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: false,
                    insufficient_funds: true,
                    unowned_loadout_ids: Vec::new(),
                };
            }

            if req.balance_mld < effective_mld as i64 {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "buy".into(),
                    code: "INSUFFICIENT_MLD".into(),
                    message: format!(
                        "Số dư Kim Cương Tri Thức (MLD) không đủ (cần {} MLD, hiện có {} MLD).",
                        effective_mld, req.balance_mld
                    ),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(effective_price),
                    price_mld: Some(effective_mld),
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: false,
                    insufficient_funds: true,
                    unowned_loadout_ids: Vec::new(),
                };
            }

            ShopActionValidationResult {
                valid: true,
                ok: true,
                action: "buy".into(),
                code: "OK".into(),
                message: format!("Hợp lệ để mua \"{}\".", item.name),
                item_id: Some(item.id.clone()),
                category: Some(item.category.clone()),
                shop_section: Some(item.shop_section.clone()),
                equip_slot: Some(category_to_equip_slot(&item.category).into()),
                price_mlc: Some(effective_price),
                price_mld: Some(effective_mld),
                remaining_balance_mlc: Some(req.balance_mlc - effective_price as i64),
                remaining_balance_mld: Some(req.balance_mld - effective_mld as i64),
                already_owned: false,
                insufficient_funds: false,
                unowned_loadout_ids: Vec::new(),
            }
        }
        "upgrade" => {
            let Some(item) = idx.lookup(&req.item_id) else {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "upgrade".into(),
                    code: "ITEM_NOT_FOUND".into(),
                    message: "Không tìm thấy vật phẩm cần tiến hóa.".into(),
                    item_id: Some(req.item_id.clone()),
                    category: None,
                    shop_section: None,
                    equip_slot: None,
                    price_mlc: None,
                    price_mld: None,
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: Vec::new(),
                };
            };

            if !is_owned_id(&item.id, item.is_free) {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "upgrade".into(),
                    code: "NOT_OWNED".into(),
                    message: format!("Bạn cần sở hữu \"{}\" trước khi tiến hóa.", item.name),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: None,
                    price_mld: None,
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: vec![item.id.clone()],
                };
            }

            let cur_tier = req.current_tier.unwrap_or(1);
            let up = compute_upgrade_cost(&item.id, cur_tier, &item.rarity);
            if !up.can_upgrade {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "upgrade".into(),
                    code: "MAX_TIER_REACHED".into(),
                    message: format!("\"{}\" đã đạt bậc tối đa ({}).", item.name, up.tier_label),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(0),
                    price_mld: Some(0),
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: true,
                    insufficient_funds: false,
                    unowned_loadout_ids: Vec::new(),
                };
            }

            if req.balance_mlc < up.cost_mlc as i64 || req.balance_mld < up.cost_mld as i64 {
                let code = if req.balance_mlc < up.cost_mlc as i64 {
                    "INSUFFICIENT_MLC"
                } else {
                    "INSUFFICIENT_MLD"
                };
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "upgrade".into(),
                    code: code.into(),
                    message: format!(
                        "Cần {} MLC và {} Kim Cương Tri Thức (MLD) để tiến hóa lên {}.",
                        up.cost_mlc, up.cost_mld, up.tier_label
                    ),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(up.cost_mlc),
                    price_mld: Some(up.cost_mld),
                    remaining_balance_mlc: Some(req.balance_mlc),
                    remaining_balance_mld: Some(req.balance_mld),
                    already_owned: true,
                    insufficient_funds: true,
                    unowned_loadout_ids: Vec::new(),
                };
            }

            ShopActionValidationResult {
                valid: true,
                ok: true,
                action: "upgrade".into(),
                code: "OK".into(),
                message: format!("Hợp lệ để tiến hóa \"{}\" lên {}.", item.name, up.tier_label),
                item_id: Some(item.id.clone()),
                category: Some(item.category.clone()),
                shop_section: Some(item.shop_section.clone()),
                equip_slot: Some(category_to_equip_slot(&item.category).into()),
                price_mlc: Some(up.cost_mlc),
                price_mld: Some(up.cost_mld),
                remaining_balance_mlc: Some(req.balance_mlc - up.cost_mlc as i64),
                remaining_balance_mld: Some(req.balance_mld - up.cost_mld as i64),
                already_owned: true,
                insufficient_funds: false,
                unowned_loadout_ids: Vec::new(),
            }
        }
        "equip" => {
            let Some(item) = idx.lookup(&req.item_id) else {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "equip".into(),
                    code: "ITEM_NOT_FOUND".into(),
                    message: "Không tìm thấy vật phẩm cần trang bị.".into(),
                    item_id: Some(req.item_id.clone()),
                    category: None,
                    shop_section: None,
                    equip_slot: None,
                    price_mlc: None,
                    price_mld: None,
                    remaining_balance_mlc: None,
                    remaining_balance_mld: None,
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: Vec::new(),
                };
            };

            if !is_owned_id(&item.id, item.is_free) {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "equip".into(),
                    code: "NOT_OWNED".into(),
                    message: format!("Bạn cần sở hữu \"{}\" trước khi trang bị.", item.name),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    shop_section: Some(item.shop_section.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(item.price),
                    price_mld: Some(item.price_mld),
                    remaining_balance_mlc: None,
                    remaining_balance_mld: None,
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: vec![item.id.clone()],
                };
            }

            ShopActionValidationResult {
                valid: true,
                ok: true,
                action: "equip".into(),
                code: "OK".into(),
                message: format!("Hợp lệ để trang bị \"{}\".", item.name),
                item_id: Some(item.id.clone()),
                category: Some(item.category.clone()),
                shop_section: Some(item.shop_section.clone()),
                equip_slot: Some(category_to_equip_slot(&item.category).into()),
                price_mlc: Some(item.price),
                price_mld: Some(item.price_mld),
                remaining_balance_mlc: None,
                remaining_balance_mld: None,
                already_owned: true,
                insufficient_funds: false,
                unowned_loadout_ids: Vec::new(),
            }
        }
        "save_preset" | "apply_preset" | "preset" => {
            let max_presets = req.max_presets.unwrap_or(5).clamp(1, 12);
            if action == "save_preset" {
                let name = req.preset_name.as_deref().unwrap_or("").trim();
                if name.is_empty() || name.chars().count() > 48 {
                    return ShopActionValidationResult {
                        valid: false,
                        ok: false,
                        action,
                        code: "INVALID_PRESET_NAME".into(),
                        message: "Tên bộ trang bị phải dài từ 1 đến 48 ký tự.".into(),
                        item_id: None,
                        category: None,
                        shop_section: None,
                        equip_slot: None,
                        price_mlc: None,
                        price_mld: None,
                        remaining_balance_mlc: None,
                        remaining_balance_mld: None,
                        already_owned: false,
                        insufficient_funds: false,
                        unowned_loadout_ids: Vec::new(),
                    };
                }
                if req.existing_preset_count.unwrap_or(0) >= max_presets {
                    return ShopActionValidationResult {
                        valid: false,
                        ok: false,
                        action,
                        code: "PRESET_LIMIT_REACHED".into(),
                        message: format!("Đã đạt giới hạn tối đa {} bộ trang bị.", max_presets),
                        item_id: None,
                        category: None,
                        shop_section: None,
                        equip_slot: None,
                        price_mlc: None,
                        price_mld: None,
                        remaining_balance_mlc: None,
                        remaining_balance_mld: None,
                        already_owned: false,
                        insufficient_funds: false,
                        unowned_loadout_ids: Vec::new(),
                    };
                }
            }

            let mut unowned = Vec::new();
            if let Some(ref loadout) = req.loadout {
                for val in loadout.values() {
                    match val {
                        Value::String(s) if !s.trim().is_empty() => {
                            if let Some(it) = idx.lookup(s) {
                                if !is_owned_id(&it.id, it.is_free) {
                                    unowned.push(it.id.clone());
                                }
                            } else {
                                unowned.push(s.clone());
                            }
                        }
                        Value::Array(arr) => {
                            for el in arr {
                                if let Some(s) = el.as_str() {
                                    if !s.trim().is_empty() {
                                        if let Some(it) = idx.lookup(s) {
                                            if !is_owned_id(&it.id, it.is_free) {
                                                unowned.push(it.id.clone());
                                            }
                                        } else {
                                            unowned.push(s.to_string());
                                        }
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                }
            }

            if !unowned.is_empty() {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action,
                    code: "PRESET_CONTAINS_UNOWNED".into(),
                    message: format!("Bộ trang bị chứa {} vật phẩm chưa sở hữu.", unowned.len()),
                    item_id: None,
                    category: None,
                    shop_section: None,
                    equip_slot: None,
                    price_mlc: None,
                    price_mld: None,
                    remaining_balance_mlc: None,
                    remaining_balance_mld: None,
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: unowned,
                };
            }

            ShopActionValidationResult {
                valid: true,
                ok: true,
                action,
                code: "OK".into(),
                message: "Bộ trang bị hợp lệ.".into(),
                item_id: None,
                category: None,
                shop_section: None,
                equip_slot: None,
                price_mlc: None,
                price_mld: None,
                remaining_balance_mlc: None,
                remaining_balance_mld: None,
                already_owned: false,
                insufficient_funds: false,
                unowned_loadout_ids: Vec::new(),
            }
        }
        _ => ShopActionValidationResult {
            valid: false,
            ok: false,
            action,
            code: "UNSUPPORTED_ACTION".into(),
            message: "Hành động không được hỗ trợ (dùng buy, equip, upgrade, save_preset hoặc apply_preset).".into(),
            item_id: None,
            category: None,
            shop_section: None,
            equip_slot: None,
            price_mlc: None,
            price_mld: None,
            remaining_balance_mlc: None,
            remaining_balance_mld: None,
            already_owned: false,
            insufficient_funds: false,
            unowned_loadout_ids: Vec::new(),
        },
    });

    serde_json::to_string(&res).unwrap_or_else(|e| json!({ "error": e.to_string() }).to_string())
}

pub fn shop_compute_pet_buffs_json_impl(pet_id: &str, xp: u64) -> String {
    let trimmed = pet_id.trim();
    let resolved_id = if trimmed.is_empty() {
        "pet_cu_tri_thuc"
    } else {
        trimmed
    };
    let rarity = with_shop_index(|idx| {
        idx.lookup(resolved_id)
            .map(|it| it.rarity.clone())
            .unwrap_or_else(|| "common".to_string())
    });
    let res: PetBuffsResult = compute_pet_buffs(resolved_id, xp, &rarity);
    serde_json::to_string(&res).unwrap_or_else(|e| json!({ "error": e.to_string() }).to_string())
}
