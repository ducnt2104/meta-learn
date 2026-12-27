//! Procedural Vector SVG Generator (`svg_gen`) for Avatars, Animated Frames,
//! Rarity Badges, Styled Titles, and 4-Stage Study Pets.
//!
//! All outputs sanitize IDs (`uid_prefix`) and XML-escape external attributes (`custom_url`)
//! to prevent XSS and gradient ID collisions across multi-card views.

pub mod avatar;
pub mod badge_pet;
pub mod vip_preview;

use crate::shop::catalog_core::parse_core_catalog;
use crate::shop::catalog_phase2::parse_phase2_catalog;
use crate::shop::catalog_v3::parse_v3_catalog;
use crate::shop::index_engine::infer_style_tag;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

pub use avatar::svg_render_avatar_impl;
pub use badge_pet::{svg_render_badge_impl, svg_render_pet_impl};
pub use vip_preview::{resolve_vip_fx_preset, shop_vip_preview_svg_wasm_impl};

/// Exact 32-bit FNV-1a parity with TypeScript `Math.abs(hashId(input))` over UTF-16 code units.
pub fn fnv1a_abs(input: &str) -> usize {
    let mut h: u32 = 2_166_136_261;
    for cu in input.encode_utf16() {
        h ^= cu as u32;
        h = h.wrapping_mul(16_777_619);
    }
    (h as i32 as i64).unsigned_abs() as usize
}

/// Sanitizes gradient/clipPath ID prefix to safe `[A-Za-z0-9_-]` characters.
pub fn sanitize_uid(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len().min(32) + 4);
    for ch in raw.chars() {
        if ch.is_ascii_alphanumeric() || ch == '_' || ch == '-' {
            out.push(ch);
            if out.len() >= 32 {
                break;
            }
        }
    }
    if out.is_empty() {
        "ml".to_string()
    } else {
        out
    }
}

/// Strict XML attribute & text escaping (`&`, `<`, `>`, `"`, `'`).
pub fn escape_xml(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() + 8);
    for ch in raw.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out
}

/// Validates and XML-escapes an external custom avatar image URL.
/// Blocks dangerous schemes (`javascript:`, `vbscript:`, `data:text/`, `data:image/svg`, `file:`)
/// and returns `Some(escaped_url)` only for allowed image references.
pub fn sanitize_custom_image_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("file:")
        || lower.starts_with("data:text/")
        || lower.starts_with("data:image/svg")
    {
        return None;
    }
    let allowed_scheme = lower.starts_with("https://")
        || lower.starts_with("http://")
        || (lower.starts_with('/') && !lower.starts_with("//"))
        || lower.starts_with("blob:")
        || lower.starts_with("data:image/png;")
        || lower.starts_with("data:image/jpeg;")
        || lower.starts_with("data:image/jpg;")
        || lower.starts_with("data:image/webp;")
        || lower.starts_with("data:image/gif;")
        || lower.starts_with("data:image/avif;");

    if !allowed_scheme {
        return None;
    }
    Some(escape_xml(trimmed))
}

#[derive(Debug, Clone)]
pub struct AvatarSpec {
    pub archetype: String,
    pub bg_colors: [String; 2],
    pub skin_or_core: String,
    pub accent: String,
    pub hair_or_crown: String,
    pub accessory: String,
    pub eye_style: String,
    pub seed: u32,
}

impl Default for AvatarSpec {
    fn default() -> Self {
        Self {
            archetype: "scholar".to_string(),
            bg_colors: ["#1E3A8A".to_string(), "#3B82F6".to_string()],
            skin_or_core: "#FDE6D2".to_string(),
            accent: "#38BDF8".to_string(),
            hair_or_crown: "#1E293B".to_string(),
            accessory: "glasses".to_string(),
            eye_style: "bright".to_string(),
            seed: 101,
        }
    }
}

#[derive(Debug, Clone)]
pub struct AvatarFrameSpec {
    pub frame_style: String,
    pub colors: [String; 3],
    pub speed: f32,
    pub glow: f32,
}

impl Default for AvatarFrameSpec {
    fn default() -> Self {
        Self {
            frame_style: "energy_ring".to_string(),
            colors: [
                "#38BDF8".to_string(),
                "#818CF8".to_string(),
                "#22D3EE".to_string(),
            ],
            speed: 1.0,
            glow: 0.6,
        }
    }
}

#[derive(Debug, Clone)]
pub struct BadgeSpec {
    pub name: String,
    pub shape: String,
    pub glyph: String,
    pub primary: String,
    pub secondary: String,
    pub accent: String,
    pub shimmer: bool,
}

impl Default for BadgeSpec {
    fn default() -> Self {
        Self {
            name: "Huy Hiệu Khởi Hành".to_string(),
            shape: "shield".to_string(),
            glyph: "book".to_string(),
            primary: "#2563EB".to_string(),
            secondary: "#1E40AF".to_string(),
            accent: "#93C5FD".to_string(),
            shimmer: false,
        }
    }
}

#[derive(Debug, Clone)]
pub struct TitleSpec {
    pub id: String,
    pub name: String,
    pub style: String,
    pub colors: [String; 3],
    pub glow_color: String,
    pub icon: String,
    pub anim_speed: f32,
}

impl Default for TitleSpec {
    fn default() -> Self {
        Self {
            id: "title_hoc_gia_tre".to_string(),
            name: "Học Giả Trẻ".to_string(),
            style: "gradient".to_string(),
            colors: [
                "#2563EB".to_string(),
                "#0EA5E9".to_string(),
                "#2563EB".to_string(),
            ],
            glow_color: "rgba(37,99,235,0.28)".to_string(),
            icon: "📘".to_string(),
            anim_speed: 1.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct PetSpec {
    pub id: String,
    pub name: String,
    pub rarity: String,
    pub species: String,
    pub primary_color: String,
    pub secondary_color: String,
    pub accent_color: String,
    pub eye_color: String,
}

impl Default for PetSpec {
    fn default() -> Self {
        Self {
            id: "pet_cu_tri_thuc".to_string(),
            name: "Cú Tri Thức".to_string(),
            rarity: "common".to_string(),
            species: "owl".to_string(),
            primary_color: "#6366F1".to_string(),
            secondary_color: "#E0E7FF".to_string(),
            accent_color: "#F59E0B".to_string(),
            eye_color: "#1E1B4B".to_string(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct Phase2Meta {
    pub id: String,
    pub name: String,
    pub style: String,
    pub rarity: String,
    pub colors: [String; 3],
}

pub struct SvgCatalogRegistry {
    pub avatars: HashMap<String, AvatarSpec>,
    pub frames: HashMap<String, AvatarFrameSpec>,
    pub badges: HashMap<String, BadgeSpec>,
    pub titles: HashMap<String, TitleSpec>,
    pub pets: HashMap<String, PetSpec>,
    pub phase2: HashMap<String, Phase2Meta>,
    pub default_avatar: AvatarSpec,
    pub default_frame: AvatarFrameSpec,
    pub default_badge: BadgeSpec,
    pub default_title: TitleSpec,
    pub default_pet: PetSpec,
}

static SVG_CATALOG: OnceLock<SvgCatalogRegistry> = OnceLock::new();

pub fn svg_catalog() -> &'static SvgCatalogRegistry {
    SVG_CATALOG.get_or_init(build_svg_catalog)
}

pub fn style_palette_hex(style: &str) -> [&'static str; 3] {
    match style {
        "galaxy" => ["#312E81", "#7C3AED", "#22D3EE"],
        "cyberpunk" => ["#090D1F", "#EC4899", "#00F5D4"],
        "nature" => ["#064E3B", "#10B981", "#A3E635"],
        "minimal" => ["#334155", "#64748B", "#E2E8F0"],
        "anime" => ["#831843", "#F472B6", "#38BDF8"],
        "ocean" => ["#0C4A6E", "#0EA5E9", "#2DD4BF"],
        "fire" => ["#7F1D1D", "#EF4444", "#FACC15"],
        "crystal" => ["#164E63", "#67E8F9", "#C084FC"],
        "retro" => ["#3B0764", "#F97316", "#FDE047"],
        _ => ["#1E3A8A", "#D97706", "#FDE68A"],
    }
}

pub fn resolve_p2_meta(id: &str) -> Phase2Meta {
    let reg = svg_catalog();
    if let Some(m) = reg.phase2.get(id) {
        return m.clone();
    }
    let style = infer_style_tag(&id.replace('_', " ")).to_string();
    let pal = style_palette_hex(&style);
    let bare = id
        .strip_prefix("theme:")
        .unwrap_or(id)
        .split("_p2_")
        .nth(1)
        .unwrap_or(id);
    let mut words: Vec<String> = bare
        .split('_')
        .filter(|w| !w.is_empty() && !w.chars().all(|c| c.is_ascii_digit()))
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect();
    if words.is_empty() {
        words.push(id.to_string());
    }
    Phase2Meta {
        id: id.to_string(),
        name: words.join(" "),
        style,
        rarity: "rare".to_string(),
        colors: [pal[0].to_string(), pal[1].to_string(), pal[2].to_string()],
    }
}

fn build_svg_catalog() -> SvgCatalogRegistry {
    let mut avatars = HashMap::with_capacity(80);
    let mut frames = HashMap::with_capacity(80);
    let mut badges = HashMap::with_capacity(80);
    let mut titles = HashMap::with_capacity(80);
    let mut pets = HashMap::with_capacity(48);
    let mut phase2 = HashMap::with_capacity(512);

    let mut default_avatar = AvatarSpec::default();
    let mut default_frame = AvatarFrameSpec::default();
    let mut default_badge = BadgeSpec::default();
    let mut default_title = TitleSpec::default();
    let mut default_pet = PetSpec::default();
    let mut got_ava = false;
    let mut got_frm = false;
    let mut got_bdg = false;
    let mut got_ttl = false;
    let mut got_pet = false;

    for item in parse_core_catalog() {
        let cfg = &item.config;
        match item.category.as_str() {
            "avatars" => {
                let bg_arr = cfg.get("bgColors").and_then(Value::as_array);
                let bg0 = bg_arr
                    .and_then(|a| a.first())
                    .and_then(Value::as_str)
                    .unwrap_or("#1E3A8A")
                    .to_string();
                let bg1 = bg_arr
                    .and_then(|a| a.get(1))
                    .and_then(Value::as_str)
                    .unwrap_or("#3B82F6")
                    .to_string();
                let spec = AvatarSpec {
                    archetype: cfg
                        .get("archetype")
                        .and_then(Value::as_str)
                        .unwrap_or("scholar")
                        .to_string(),
                    bg_colors: [bg0, bg1],
                    skin_or_core: cfg
                        .get("skinOrCore")
                        .and_then(Value::as_str)
                        .unwrap_or("#FDE6D2")
                        .to_string(),
                    accent: cfg
                        .get("accent")
                        .and_then(Value::as_str)
                        .unwrap_or("#38BDF8")
                        .to_string(),
                    hair_or_crown: cfg
                        .get("hairOrCrown")
                        .and_then(Value::as_str)
                        .unwrap_or("#1E293B")
                        .to_string(),
                    accessory: cfg
                        .get("accessory")
                        .and_then(Value::as_str)
                        .unwrap_or("none")
                        .to_string(),
                    eye_style: cfg
                        .get("eyeStyle")
                        .and_then(Value::as_str)
                        .unwrap_or("bright")
                        .to_string(),
                    seed: cfg.get("seed").and_then(Value::as_u64).unwrap_or(101) as u32,
                };
                if !got_ava {
                    default_avatar = spec.clone();
                    got_ava = true;
                }
                avatars.insert(item.id, spec);
            }
            "avatar_frames" => {
                let col_arr = cfg.get("colors").and_then(Value::as_array);
                let c0 = col_arr
                    .and_then(|a| a.first())
                    .and_then(Value::as_str)
                    .unwrap_or("#38BDF8")
                    .to_string();
                let c1 = col_arr
                    .and_then(|a| a.get(1))
                    .and_then(Value::as_str)
                    .unwrap_or(&c0)
                    .to_string();
                let c2 = col_arr
                    .and_then(|a| a.get(2))
                    .and_then(Value::as_str)
                    .unwrap_or(&c0)
                    .to_string();
                let spec = AvatarFrameSpec {
                    frame_style: cfg
                        .get("frameStyle")
                        .and_then(Value::as_str)
                        .unwrap_or("energy_ring")
                        .to_string(),
                    colors: [c0, c1, c2],
                    speed: cfg.get("speed").and_then(Value::as_f64).unwrap_or(1.0) as f32,
                    glow: cfg.get("glow").and_then(Value::as_f64).unwrap_or(0.6) as f32,
                };
                if !got_frm {
                    default_frame = spec.clone();
                    got_frm = true;
                }
                frames.insert(item.id, spec);
            }
            "badges" => {
                let spec = BadgeSpec {
                    name: item.name,
                    shape: cfg
                        .get("shape")
                        .and_then(Value::as_str)
                        .unwrap_or("shield")
                        .to_string(),
                    glyph: cfg
                        .get("glyph")
                        .and_then(Value::as_str)
                        .unwrap_or("spark")
                        .to_string(),
                    primary: cfg
                        .get("primary")
                        .and_then(Value::as_str)
                        .unwrap_or("#2563EB")
                        .to_string(),
                    secondary: cfg
                        .get("secondary")
                        .and_then(Value::as_str)
                        .unwrap_or("#1E40AF")
                        .to_string(),
                    accent: cfg
                        .get("accent")
                        .and_then(Value::as_str)
                        .unwrap_or("#93C5FD")
                        .to_string(),
                    shimmer: cfg.get("shimmer").and_then(Value::as_bool).unwrap_or(false),
                };
                if !got_bdg {
                    default_badge = spec.clone();
                    got_bdg = true;
                }
                badges.insert(item.id, spec);
            }
            "titles" => {
                let col_arr = cfg.get("colors").and_then(Value::as_array);
                let c0 = col_arr
                    .and_then(|a| a.first())
                    .and_then(Value::as_str)
                    .unwrap_or("#2563EB")
                    .to_string();
                let c1 = col_arr
                    .and_then(|a| a.get(1))
                    .and_then(Value::as_str)
                    .unwrap_or(&c0)
                    .to_string();
                let c2 = col_arr
                    .and_then(|a| a.get(2))
                    .and_then(Value::as_str)
                    .unwrap_or(&c0)
                    .to_string();
                let spec = TitleSpec {
                    id: item.id.clone(),
                    name: item.name,
                    style: cfg
                        .get("style")
                        .and_then(Value::as_str)
                        .unwrap_or("gradient")
                        .to_string(),
                    colors: [c0, c1, c2],
                    glow_color: cfg
                        .get("glowColor")
                        .and_then(Value::as_str)
                        .unwrap_or("rgba(37,99,235,0.28)")
                        .to_string(),
                    icon: cfg
                        .get("icon")
                        .and_then(Value::as_str)
                        .unwrap_or("✦")
                        .to_string(),
                    anim_speed: cfg
                        .get("animSpeed")
                        .and_then(Value::as_f64)
                        .unwrap_or(1.0) as f32,
                };
                if !got_ttl {
                    default_title = spec.clone();
                    got_ttl = true;
                }
                titles.insert(item.id, spec);
            }
            _ => {}
        }
    }

    for item in parse_v3_catalog() {
        if item.category == "pets" {
            let cfg = &item.config;
            let spec = PetSpec {
                id: item.id.clone(),
                name: item.name,
                rarity: item.rarity,
                species: cfg
                    .get("species")
                    .and_then(Value::as_str)
                    .unwrap_or("owl")
                    .to_string(),
                primary_color: cfg
                    .get("primaryColor")
                    .and_then(Value::as_str)
                    .unwrap_or("#6366F1")
                    .to_string(),
                secondary_color: cfg
                    .get("secondaryColor")
                    .and_then(Value::as_str)
                    .unwrap_or("#E0E7FF")
                    .to_string(),
                accent_color: cfg
                    .get("accentColor")
                    .and_then(Value::as_str)
                    .unwrap_or("#F59E0B")
                    .to_string(),
                eye_color: cfg
                    .get("eyeColor")
                    .and_then(Value::as_str)
                    .unwrap_or("#1E1B4B")
                    .to_string(),
            };
            if !got_pet {
                default_pet = spec.clone();
                got_pet = true;
            }
            pets.insert(item.id, spec);
        }
    }

    for item in parse_phase2_catalog() {
        phase2.insert(
            item.id.clone(),
            Phase2Meta {
                id: item.id,
                name: item.name,
                style: item.style,
                rarity: item.rarity,
                colors: item.colors,
            },
        );
    }

    SvgCatalogRegistry {
        avatars,
        frames,
        badges,
        titles,
        pets,
        phase2,
        default_avatar,
        default_frame,
        default_badge,
        default_title,
        default_pet,
    }
}

fn p2_title_style_and_icon(style: &str) -> (&'static str, &'static str) {
    match style {
        "galaxy" => ("aurora", "🌌"),
        "cyberpunk" => ("glitch", "⚡"),
        "fire" => ("fire", "🔥"),
        "crystal" => ("ice", "💎"),
        "ocean" => ("aurora", "🌊"),
        "classic" => ("royal", "👑"),
        "nature" => ("gradient", "🌿"),
        "anime" => ("holographic", "✨"),
        "retro" => ("neon", "🕹️"),
        "minimal" => ("metallic", "✦"),
        _ => ("gradient", "✦"),
    }
}

pub fn resolve_title_spec(title_id: &str) -> TitleSpec {
    let trimmed = title_id.trim();
    let reg = svg_catalog();
    if let Some(t) = reg.titles.get(trimmed) {
        return t.clone();
    }
    if trimmed.contains("_p2_") {
        let meta = resolve_p2_meta(trimmed);
        let (st, ic) = p2_title_style_and_icon(&meta.style);
        let glow = format!("{}77", meta.colors[1]);
        return TitleSpec {
            id: meta.id,
            name: meta.name,
            style: st.to_string(),
            colors: meta.colors,
            glow_color: glow,
            icon: ic.to_string(),
            anim_speed: 1.2,
        };
    }
    reg.default_title.clone()
}

#[derive(Debug, Clone, Serialize)]
pub struct ResolvedTitleStyleJson {
    pub id: String,
    pub name: String,
    pub style: String,
    pub colors: [String; 3],
    pub glow_color: String,
    pub icon: String,
    pub anim_speed: f32,
    pub css_vars: Value,
}

pub fn svg_resolve_title_style_json_impl(title_id: &str) -> String {
    let spec = resolve_title_spec(title_id);
    let dur_sec = (4.8 / spec.anim_speed.max(0.5)).max(1.8);
    let speed_str = format!("{dur_sec:.2}s");
    let c0 = &spec.colors[0];
    let c1 = &spec.colors[1];
    let c2 = &spec.colors[2];
    let css_vars = json!({
        "--efx-title-c1": c0,
        "--efx-title-c2": c1,
        "--efx-title-c3": c2,
        "--efx-title-glow": spec.glow_color,
        "--efx-title-speed": speed_str,
        "--ml-title-c0": c0,
        "--ml-title-c1": c1,
        "--ml-title-c2": c2,
        "--ml-title-glow": spec.glow_color,
        "--ml-title-speed": speed_str
    });

    let payload = ResolvedTitleStyleJson {
        id: spec.id,
        name: spec.name,
        style: spec.style,
        colors: spec.colors,
        glow_color: spec.glow_color,
        icon: spec.icon,
        anim_speed: spec.anim_speed,
        css_vars,
    };

    serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn avatar_badge_title_pet_render_legacy_and_phase2_and_escape_xss() {
        // Legacy + Phase 2 avatars
        let svg_ava = svg_render_avatar_impl("ava_hoc_gia_tre", "frame_vong_nang_luong", "", 64, true, "u1");
        assert!(svg_ava.starts_with("<svg"));
        assert!(svg_ava.ends_with("</svg>"));
        assert!(svg_ava.contains("u1"));

        let svg_p2 = svg_render_avatar_impl("ava_p2_ngan_ha_01", "frame_p2_laser_xanh_03", "", 64, true, "u2");
        assert!(svg_p2.starts_with("<svg"));
        assert!(svg_p2.contains("frame-grad-u2"));

        // Malicious custom_url escaping & javascript: blocking
        let xss_url = r#"https://cdn.example.com/a.png"><script>alert(1)</script>"#;
        let svg_xss = svg_render_avatar_impl("ava_hoc_gia_tre", "", xss_url, 48, false, "bad\"><script>");
        assert!(!svg_xss.contains("<script>"));
        assert!(svg_xss.contains("&quot;&gt;&lt;script&gt;"));

        let js_url = "javascript:alert(document.cookie)";
        let svg_js = svg_render_avatar_impl("ava_hoc_gia_tre", "", js_url, 48, false, "u3");
        assert!(!svg_js.contains("javascript:"));
        assert!(!svg_js.contains("<image"));

        // Legacy + Phase 2 badges
        let b1 = svg_render_badge_impl("badge_khoi_hanh", 32, "b1");
        assert!(b1.starts_with("<svg") && b1.contains("badge-grad-b1"));
        let b2 = svg_render_badge_impl("badge_p2_ngan_ha_01", 32, "b2");
        assert!(b2.starts_with("<svg") && b2.contains("badge-grad-b2"));

        // Legacy + Phase 2 titles
        let t1: Value = serde_json::from_str(&svg_resolve_title_style_json_impl("title_phuong_hoang_tri_thuc")).unwrap();
        assert_eq!(t1["style"], "fire");
        assert!(t1["css_vars"]["--efx-title-c1"].is_string());
        assert!(t1["css_vars"]["--ml-title-c0"].is_string());

        let t2: Value = serde_json::from_str(&svg_resolve_title_style_json_impl("title_p2_laser_xanh_03")).unwrap();
        assert_eq!(t2["style"], "glitch");

        // All 4 stages + _p2_ pets
        let p_egg: Value = serde_json::from_str(&svg_render_pet_impl("pet_cu_tri_thuc", 0, "happy", 84, false, "p1")).unwrap();
        assert_eq!(p_egg["stage"], 1);
        assert!(p_egg["svg"].as_str().unwrap().starts_with("<svg"));

        let p_awk: Value = serde_json::from_str(&svg_render_pet_impl("pet_p2_ngan_ha_01", 1500, "celebrating", 96, false, "p2")).unwrap();
        assert_eq!(p_awk["stage"], 4);
        assert_eq!(p_awk["aura_glow"], true);
        assert!(p_awk["svg"].as_str().unwrap().starts_with("<svg"));
    }
}
