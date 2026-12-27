//! High-speed `< 0.5ms` Unified 1,101-Item Shop Filter, Prefix/Subsequence Search,
//! Deterministic Weekly Rotation (BLAKE3, 15% discount), Action Validation, and Pet Buffs.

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
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};

const TAB_EXAM_ROOM: u8 = 1 << 0;
const TAB_PROFILE: u8 = 1 << 1;
const TAB_SPACE_AUDIO: u8 = 1 << 2;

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
        _ => "effects_fx",
    }
}

fn resolve_main_tab(category: &str) -> (&'static str, u8) {
    match category {
        "exam_theme" | "answer_effect" | "transition_effect" | "timer_skin" | "timer_style"
        | "celebration_effect" => ("exam_room", TAB_EXAM_ROOM),
        "avatars" | "avatar_frames" | "banners" | "titles" | "badges" | "pets" | "chat_bubbles"
        | "stickers" => ("profile", TAB_PROFILE),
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
        _ => "unknown",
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
        for key in ["primary", "primaryColor", "secondary", "secondaryColor", "accent", "accentColor", "themeColor"] {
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
    mega_group: String,
    main_tab_mask: u8,
    rarity_bit: u8,
    rarity_rank: u8,
    style_mask: u16,
    price: u32,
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

        let total_cap = core.len() + v3.len() + themes.len() + phase2.len() + exam.len();
        let mut summaries = Vec::with_capacity(total_cap);
        let mut rows = Vec::with_capacity(total_cap);
        let mut id_to_idx = HashMap::with_capacity(total_cap + 32);
        let mut prefix2: HashMap<u16, Vec<u32>> = HashMap::with_capacity(1024);
        let mut prefix3: HashMap<u32, Vec<u32>> = HashMap::with_capacity(4096);

        let mut push_item = |summary: ShopSummaryItem| {
            let idx = summaries.len() as u32;
            let mut s = summary;
            s.index = idx;

            let (_, main_tab_mask) = resolve_main_tab(&s.category);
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
                "{} {} {} {} {}",
                s.name, s.id, s.category, s.style, s.description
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
                mega_group: s.mega_group.clone(),
                main_tab_mask,
                rarity_bit: r_bit,
                rarity_rank: r_rank,
                style_mask: s_mask,
                price: s.price,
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
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                main_tab: main_tab.to_string(),
                mega_group: resolve_mega_group(&item.category).to_string(),
                bundle: "core".to_string(),
                rarity: item.rarity,
                price: item.price,
                style: style.clone(),
                styles: vec![style],
                engine: infer_engine(&item.category).to_string(),
                colors,
                is_free: item.price == 0,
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
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                main_tab: main_tab.to_string(),
                mega_group: resolve_mega_group(&item.category).to_string(),
                bundle: "v3".to_string(),
                rarity: item.rarity,
                price: item.price,
                style: style.clone(),
                styles: vec![style],
                engine: infer_engine(&item.category).to_string(),
                colors,
                is_free: item.price == 0,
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
            push_item(ShopSummaryItem {
                index: 0,
                id: t.id,
                name: t.label,
                description: t.description,
                category: "themes".to_string(),
                main_tab: "space_audio".to_string(),
                mega_group: "spaces_bg".to_string(),
                bundle: "theme".to_string(),
                rarity: rarity.to_string(),
                price: t.coin_price,
                style: style.clone(),
                styles: vec![style],
                engine: "svg".to_string(),
                colors: t.swatches.to_vec(),
                is_free: t.free || t.coin_price == 0,
                skin_key: None,
                is_dark: Some(t.is_dark),
                sort_order: seq,
            });
        }

        // 4. Phase 2 Expansion (478)
        for item in phase2 {
            seq += 1;
            let (main_tab, _) = resolve_main_tab(&item.category);
            let styles = if item.styles.is_empty() {
                vec![item.style.clone()]
            } else {
                item.styles
            };
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category.clone(),
                main_tab: main_tab.to_string(),
                mega_group: item.mega_group,
                bundle: "phase2".to_string(),
                rarity: item.rarity,
                price: item.price,
                style: item.style,
                styles,
                engine: item.engine,
                colors: item.colors.to_vec(),
                is_free: item.price == 0,
                skin_key: None,
                is_dark: None,
                sort_order: seq,
            });
        }

        // 5. Exam Room Shop (21)
        for item in exam {
            let style = infer_style_tag(&format!("{} {}", item.name, item.description)).to_string();
            push_item(ShopSummaryItem {
                index: 0,
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category,
                main_tab: "exam_room".to_string(),
                mega_group: "exam_room".to_string(),
                bundle: "exam".to_string(),
                rarity: item.rarity,
                price: item.price_mlc,
                style: style.clone(),
                styles: vec![style],
                engine: "svg".to_string(),
                colors: item.preview_colors,
                is_free: item.price_mlc == 0,
                skin_key: Some(item.skin_key),
                is_dark: None,
                sort_order: item.sort_order,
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
        let inventory_mode = tab_norm == "inventory";
        let tab_mask: u8 = match tab_norm.as_str() {
            "" | "all" | "inventory" => 0xFF,
            "exam_room" | "exam" => TAB_EXAM_ROOM,
            "profile" | "profile_identity" | "social_chat" => TAB_PROFILE,
            "space_audio" | "spaces_bg" | "effects_fx" | "audio_focus" => TAB_SPACE_AUDIO,
            _ => 0xFF,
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
        let need_owned_set = inventory_mode
            || matches!(status_norm.as_str(), "owned" | "unowned");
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
            if row.category == sub_norm || row.mega_group == sub_norm {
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
            } else if score == 0 && compact_q.len() >= 3 && is_subsequence(&compact_q, &row.compact_name)
            {
                score += 25;
            } else if matched_tokens < tokens.len() {
                // Multi-token query requires all tokens unless subsequence hit
                if tokens.len() > 1 && matched_tokens * 2 < tokens.len() {
                    return 0;
                }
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

        // If prefix lookup returned nothing (e.g. mid-word substring or subsequence query), scan all rows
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
                ra.price.cmp(&rb.price).then_with(|| b.0.cmp(&a.0)).then_with(|| a.1.cmp(&b.1))
            }),
            "price_desc" => scored.sort_unstable_by(|a, b| {
                let ra = &self.rows[a.1 as usize];
                let rb = &self.rows[b.1 as usize];
                rb.price.cmp(&ra.price).then_with(|| b.0.cmp(&a.0)).then_with(|| a.1.cmp(&b.1))
            }),
            "rarity_desc" => scored.sort_unstable_by(|a, b| {
                let ra = &self.rows[a.1 as usize];
                let rb = &self.rows[b.1 as usize];
                rb.rarity_rank.cmp(&ra.rarity_rank).then_with(|| b.0.cmp(&a.0)).then_with(|| a.1.cmp(&b.1))
            }),
            "newest" => scored.sort_unstable_by(|a, b| b.1.cmp(&a.1)),
            _ => scored.sort_unstable_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1))),
        }

        scored.into_iter().map(|(_, idx)| idx).collect()
    }

    fn sort_indices(&self, indices: &mut [u32], sort_norm: &str) {
        match sort_norm {
            "price_asc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                ra.price.cmp(&rb.price).then_with(|| a.cmp(&b))
            }),
            "price_desc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                rb.price.cmp(&ra.price).then_with(|| a.cmp(&b))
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
            "newest" => indices.sort_unstable_by(|&a, &b| b.cmp(&a)),
            "name_asc" => indices.sort_unstable_by(|&a, &b| {
                let ra = &self.rows[a as usize];
                let rb = &self.rows[b as usize];
                ra.norm_name.cmp(&rb.norm_name).then_with(|| a.cmp(&b))
            }),
            _ => {
                // "popular" / default: exam items first by sort_order if filtered to exam, otherwise preserve canonical order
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

pub fn shop_export_full_bundles_json_impl() -> String {
    let exam_items = default_exam_shop_items();
    let exam_json = serde_json::to_string(&exam_items).unwrap_or_else(|_| "[]".to_string());
    // Splice verified JSON strings directly for zero re-serialization overhead on 1,101 items
    format!(
        r#"{{"total":1101,"counts":{{"core":520,"v3":62,"themes":20,"phase2":478,"exam":21}},"core":{CORE_CATALOG_JSON},"v3":{V3_CATALOG_JSON},"themes":{THEMES_CATALOG_JSON},"phase2":{PHASE2_CATALOG_JSON},"exam":{exam_json},"canonical_theme_backdrop_presets":{CANONICAL_THEME_BACKDROP_PRESETS_JSON}}}"#
    )
}

/// Deterministic weekly limited rotation using BLAKE3 hash of ISO year + week, 15% discount.
pub fn shop_weekly_rotation_json_impl(iso_year: i32, iso_week: u32) -> String {
    let week = iso_week.clamp(1, 53);
    let week_key = format!("{iso_year:04}-W{week:02}");
    let seed_input = format!("metalearn-v4-weekly-rotation:{week_key}");
    let hash = blake3::hash(seed_input.as_bytes());
    let seed_bytes = hash.as_bytes();
    let seed_hex: String = seed_bytes[..8].iter().map(|b| format!("{b:02x}")).collect();

    let result = with_shop_index(|idx| {
        let pool: Vec<&ShopSummaryItem> = idx
            .summaries
            .iter()
            .filter(|it| !it.is_free && matches!(it.rarity.as_str(), "epic" | "legendary" | "mythic"))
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
                let mlg_cost = match it.rarity.as_str() {
                    "mythic" => 5,
                    "legendary" => 3,
                    _ => 1,
                };
                picked.push(WeeklyRotationItem {
                    id: it.id.clone(),
                    name: it.name.clone(),
                    category: it.category.clone(),
                    main_tab: it.main_tab.clone(),
                    rarity: it.rarity.clone(),
                    original_price_mlc: it.price,
                    rotation_price_mlc,
                    discount_pct: 15,
                    mlg_cost,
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
                equip_slot: None,
                price_mlc: None,
                remaining_balance_mlc: None,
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
                    equip_slot: None,
                    price_mlc: None,
                    remaining_balance_mlc: Some(req.balance_mlc),
                    already_owned: false,
                    insufficient_funds: false,
                    unowned_loadout_ids: Vec::new(),
                };
            };

            if is_owned_id(&item.id, item.is_free) {
                return ShopActionValidationResult {
                    valid: false,
                    ok: false,
                    action: "buy".into(),
                    code: "ALREADY_OWNED".into(),
                    message: format!("Bạn đã sở hữu \"{}\", không thể mua trùng.", item.name),
                    item_id: Some(item.id.clone()),
                    category: Some(item.category.clone()),
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(item.price),
                    remaining_balance_mlc: Some(req.balance_mlc),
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
                        equip_slot: Some(category_to_equip_slot(&item.category).into()),
                        price_mlc: Some(effective_price),
                        remaining_balance_mlc: Some(req.balance_mlc),
                        already_owned: false,
                        insufficient_funds: req.balance_mlc < effective_price as i64,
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
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(effective_price),
                    remaining_balance_mlc: Some(req.balance_mlc),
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
                equip_slot: Some(category_to_equip_slot(&item.category).into()),
                price_mlc: Some(effective_price),
                remaining_balance_mlc: Some(req.balance_mlc - effective_price as i64),
                already_owned: false,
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
                    equip_slot: None,
                    price_mlc: None,
                    remaining_balance_mlc: None,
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
                    equip_slot: Some(category_to_equip_slot(&item.category).into()),
                    price_mlc: Some(item.price),
                    remaining_balance_mlc: None,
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
                equip_slot: Some(category_to_equip_slot(&item.category).into()),
                price_mlc: Some(item.price),
                remaining_balance_mlc: None,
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
                        equip_slot: None,
                        price_mlc: None,
                        remaining_balance_mlc: None,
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
                        equip_slot: None,
                        price_mlc: None,
                        remaining_balance_mlc: None,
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
                    message: format!(
                        "Bộ trang bị chứa {} vật phẩm chưa sở hữu.",
                        unowned.len()
                    ),
                    item_id: None,
                    category: None,
                    equip_slot: None,
                    price_mlc: None,
                    remaining_balance_mlc: None,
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
                equip_slot: None,
                price_mlc: None,
                remaining_balance_mlc: None,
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
            message: "Hành động không được hỗ trợ (dùng buy, equip, save_preset hoặc apply_preset).".into(),
            item_id: None,
            category: None,
            equip_slot: None,
            price_mlc: None,
            remaining_balance_mlc: None,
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
