//! Unified 2D Canvas Effects Engine (`canvas_fx`) — Device Tier Profiler,
//! 96-Slot Ambient Background Entities, 48-Slot Cursor Trail Ribbon, and
//! 360-Slot Pooled Particle + Quadratic Bézier Coin-Fly Physics.
//!
//! Output of `canvas_fx_step_f32(dt_sec)` is a flat stride-8 `Vec<f32>` (`Float32Array`):
//! - Header `[0..8]`:
//!   `[cmd_count, bg_mode_id, c0_rgb_packed, c1_rgb_packed, c2_rgb_packed, elapsed_sec, bg_base_alpha, active_particles]`
//! - Records `[8 * k .. 8 * (k + 1)]`:
//!   `[cmd_kind, x, y, size_or_x2, rot_or_y2, alpha, color_rgb_packed, shape_or_extra]`
//!   * `cmd_kind = 1.0`: ambient background entity (`shape_or_extra` = bg shape id `0..=9`)
//!   * `cmd_kind = 2.0`: trail ribbon segment (`x=x1, y=y1, size_or_x2=x2, rot_or_y2=y2`,
//!     `shape_or_extra = round(width_px * 100.0) + clamp(glow, 0.0, 0.99)`)
//!   * `cmd_kind = 3.0`: foreground particle (`x, y, size, rotation, alpha, color_rgb_packed`,
//!     `shape_or_extra = shape_code_int + clamp(glow, 0.0, 0.95)`)

pub mod ambient;
pub mod particles_2d;
pub mod vip_fx;

pub use vip_fx::vip_fx_step_particles_f32_impl;

use crate::shop::catalog_core::parse_core_catalog;
use crate::shop::catalog_phase2::parse_phase2_catalog;
use crate::shop::catalog_v3::{parse_v3_catalog, CANONICAL_THEME_BACKDROP_PRESETS_JSON};
use crate::shop::index_engine::infer_style_tag;
use ambient::{AmbientPool, BackgroundModeSpec, MAX_BG_ENTITIES};
use particles_2d::{
    ClickBurstSpec, CursorTrailSpec, ParticlePool2D, TaskEffectSpec, MAX_PARTICLES_2D,
    MAX_TRAIL_POINTS_2D,
};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

pub const CMD_STRIDE: usize = 8;
pub const CMD_KIND_BG: f32 = 1.0;
pub const CMD_KIND_TRAIL: f32 = 2.0;
pub const CMD_KIND_PARTICLE: f32 = 3.0;

#[derive(Debug, Clone, Copy)]
pub struct XorShift64 {
    state: u64,
}

impl XorShift64 {
    pub const fn new(seed: u64) -> Self {
        let s = if seed == 0 {
            0x9E37_79B9_7F4A_7C15
        } else {
            seed
        };
        Self { state: s }
    }

    #[inline]
    pub fn reseed(&mut self, seed: u64) {
        self.state = if seed == 0 {
            0x9E37_79B9_7F4A_7C15
        } else {
            seed
        };
    }

    #[inline]
    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.state = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        ((self.next_u64() >> 40) as u32 as f32) / ((1u32 << 24) as f32)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.next_f32()
    }

    #[inline]
    pub fn next_usize(&mut self, bound: usize) -> usize {
        if bound <= 1 {
            0
        } else {
            (self.next_u64() as usize) % bound
        }
    }
}

/// Parses `#RRGGBB`, `#RGB`, or `rgb(r,g,b)` into exact 24-bit integer `0xRRGGBB` stored in `f32`
/// (all 24-bit unsigned integers `<= 16_777_215` are exact in IEEE-754 `f32`).
pub fn parse_hex_rgb_packed(raw: &str, fallback: u32) -> f32 {
    let s = raw.trim();
    if let Some(hex) = s.strip_prefix('#') {
        let bytes = hex.as_bytes();
        if bytes.len() >= 6 {
            if let (Ok(r), Ok(g), Ok(b)) = (
                u8::from_str_radix(&hex[0..2], 16),
                u8::from_str_radix(&hex[2..4], 16),
                u8::from_str_radix(&hex[4..6], 16),
            ) {
                return (((r as u32) << 16) | ((g as u32) << 8) | (b as u32)) as f32;
            }
        } else if bytes.len() == 3 {
            if let (Ok(r), Ok(g), Ok(b)) = (
                u8::from_str_radix(&hex[0..1], 16),
                u8::from_str_radix(&hex[1..2], 16),
                u8::from_str_radix(&hex[2..3], 16),
            ) {
                let rr = (r << 4) | r;
                let gg = (g << 4) | g;
                let bb = (b << 4) | b;
                return (((rr as u32) << 16) | ((gg as u32) << 8) | (bb as u32)) as f32;
            }
        }
    } else if let Some(inner) = s
        .strip_prefix("rgba(")
        .or_else(|| s.strip_prefix("rgb("))
        .and_then(|v| v.strip_suffix(')'))
    {
        let mut nums = inner
            .split(',')
            .take(3)
            .filter_map(|p| p.trim().parse::<f32>().ok());
        if let (Some(r), Some(g), Some(b)) = (nums.next(), nums.next(), nums.next()) {
            let rr = r.round().clamp(0.0, 255.0) as u32;
            let gg = g.round().clamp(0.0, 255.0) as u32;
            let bb = b.round().clamp(0.0, 255.0) as u32;
            return ((rr << 16) | (gg << 8) | bb) as f32;
        }
    }
    (fallback & 0x00FF_FFFF) as f32
}

#[inline]
pub fn sanitize_f32(v: f32, fallback: f32) -> f32 {
    if v.is_finite() {
        v
    } else {
        fallback
    }
}

pub fn fnv1a_hash(s: &str) -> u32 {
    let mut h: u32 = 2_166_136_261;
    for cu in s.encode_utf16() {
        h ^= cu as u32;
        h = h.wrapping_mul(16_777_619);
    }
    (h as i32 as i64).unsigned_abs() as u32
}

pub fn style_default_palette(style: &str) -> [u32; 3] {
    match style {
        "galaxy" => [0x312E81, 0x7C3AED, 0x22D3EE],
        "cyberpunk" => [0x090D1F, 0xEC4899, 0x00F5D4],
        "nature" => [0x064E3B, 0x10B981, 0xA3E635],
        "minimal" => [0x334155, 0x64748B, 0xE2E8F0],
        "anime" => [0x831843, 0xF472B6, 0x38BDF8],
        "ocean" => [0x0C4A6E, 0x0EA5E9, 0x2DD4BF],
        "fire" => [0x7F1D1D, 0xEF4444, 0xFACC15],
        "crystal" => [0x164E63, 0x67E8F9, 0xC084FC],
        "retro" => [0x3B0764, 0xF97316, 0xFDE047],
        _ => [0x1E3A8A, 0xD97706, 0xFDE68A],
    }
}

struct FxCatalogRegistry {
    backgrounds: HashMap<String, BackgroundModeSpec>,
    trails: HashMap<String, CursorTrailSpec>,
    clicks: HashMap<String, ClickBurstSpec>,
    tasks: HashMap<String, TaskEffectSpec>,
    default_trail: CursorTrailSpec,
    default_click: ClickBurstSpec,
    default_task: TaskEffectSpec,
}

static FX_CATALOG: OnceLock<FxCatalogRegistry> = OnceLock::new();

fn fx_catalog() -> &'static FxCatalogRegistry {
    FX_CATALOG.get_or_init(build_fx_catalog)
}

fn extract_packed_colors(arr: Option<&Vec<Value>>, fallback: &[u32]) -> Vec<f32> {
    let mut out = Vec::new();
    if let Some(list) = arr {
        for (i, v) in list.iter().enumerate() {
            if let Some(s) = v.as_str() {
                let fb = fallback.get(i % fallback.len()).copied().unwrap_or(0x38BDF8);
                out.push(parse_hex_rgb_packed(s, fb));
            }
        }
    }
    if out.is_empty() {
        for &c in fallback {
            out.push((c & 0x00FF_FFFF) as f32);
        }
    }
    out
}

fn build_fx_catalog() -> FxCatalogRegistry {
    let mut backgrounds = HashMap::with_capacity(160);
    let mut trails = HashMap::with_capacity(120);
    let mut clicks = HashMap::with_capacity(120);
    let mut tasks = HashMap::with_capacity(120);

    let mut default_trail = CursorTrailSpec::default();
    let mut default_click = ClickBurstSpec::default();
    let mut default_task = TaskEffectSpec::default();
    let mut got_trail = false;
    let mut got_click = false;
    let mut got_task = false;

    for item in parse_core_catalog() {
        let cfg = &item.config;
        match item.category.as_str() {
            "backgrounds" => {
                let mode = cfg.get("mode").and_then(Value::as_str).unwrap_or("mesh");
                let pal = extract_packed_colors(
                    cfg.get("palette").and_then(Value::as_array),
                    &[0x38BDF8, 0x818CF8, 0x22D3EE],
                );
                let spec = BackgroundModeSpec::from_parts(
                    mode,
                    [
                        pal[0],
                        pal.get(1).copied().unwrap_or(pal[0]),
                        pal.get(2).copied().unwrap_or(pal[0]),
                    ],
                    cfg.get("density").and_then(Value::as_f64).unwrap_or(0.55) as f32,
                    cfg.get("speed").and_then(Value::as_f64).unwrap_or(0.75) as f32,
                    cfg.get("opacity").and_then(Value::as_f64).unwrap_or(0.36) as f32,
                );
                backgrounds.insert(item.id, spec);
            }
            "cursor_trails" => {
                let style = cfg.get("style").and_then(Value::as_str).unwrap_or("dust");
                let colors = extract_packed_colors(
                    cfg.get("colors").and_then(Value::as_array),
                    &[0x38BDF8, 0x818CF8],
                );
                let spec = CursorTrailSpec::from_parts(
                    style,
                    colors,
                    cfg.get("size").and_then(Value::as_f64).unwrap_or(4.0) as f32,
                    cfg.get("lifeMs").and_then(Value::as_f64).unwrap_or(360.0) as f32,
                    cfg.get("gravity").and_then(Value::as_f64).unwrap_or(0.02) as f32,
                    cfg.get("glow").and_then(Value::as_f64).unwrap_or(0.45) as f32,
                );
                if !got_trail {
                    default_trail = spec.clone();
                    got_trail = true;
                }
                trails.insert(item.id, spec);
            }
            "click_effects" => {
                let burst = cfg.get("burst").and_then(Value::as_str).unwrap_or("radar");
                let colors = extract_packed_colors(
                    cfg.get("colors").and_then(Value::as_array),
                    &[0x38BDF8, 0x22D3EE],
                );
                let spec = ClickBurstSpec::from_parts(
                    burst,
                    colors,
                    cfg.get("count").and_then(Value::as_u64).unwrap_or(14) as u32,
                    cfg.get("radius").and_then(Value::as_f64).unwrap_or(52.0) as f32,
                    cfg.get("lifeMs").and_then(Value::as_f64).unwrap_or(460.0) as f32,
                );
                if !got_click {
                    default_click = spec.clone();
                    got_click = true;
                }
                clicks.insert(item.id, spec);
            }
            "task_effects" => {
                let pattern = cfg
                    .get("pattern")
                    .and_then(Value::as_str)
                    .unwrap_or("fireworks");
                let colors = extract_packed_colors(
                    cfg.get("colors").and_then(Value::as_array),
                    &[0xFACC15, 0x38BDF8, 0xF472B6],
                );
                let spec = TaskEffectSpec::from_parts(
                    pattern,
                    colors,
                    cfg.get("count").and_then(Value::as_u64).unwrap_or(48) as u32,
                    cfg.get("screenShake")
                        .and_then(Value::as_bool)
                        .unwrap_or(false),
                    cfg.get("durationMs")
                        .and_then(Value::as_f64)
                        .unwrap_or(1100.0) as f32,
                );
                if !got_task {
                    default_task = spec.clone();
                    got_task = true;
                }
                tasks.insert(item.id, spec);
            }
            _ => {}
        }
    }

    // V3 animated_themes
    for item in parse_v3_catalog() {
        if item.category == "animated_themes" {
            let cfg = &item.config;
            let mode = cfg
                .get("mode")
                .and_then(Value::as_str)
                .unwrap_or("starfield");
            let pal = extract_packed_colors(
                cfg.get("palette").and_then(Value::as_array),
                &[0x38BDF8, 0x818CF8, 0xE2E8F0],
            );
            let spec = BackgroundModeSpec::from_parts(
                mode,
                [
                    pal[0],
                    pal.get(1).copied().unwrap_or(pal[0]),
                    pal.get(2).copied().unwrap_or(pal[0]),
                ],
                cfg.get("density").and_then(Value::as_f64).unwrap_or(0.55) as f32,
                cfg.get("speed").and_then(Value::as_f64).unwrap_or(0.75) as f32,
                cfg.get("opacity").and_then(Value::as_f64).unwrap_or(0.38) as f32,
            );
            backgrounds.insert(item.id, spec);
        }
    }

    // Canonical theme backdrop presets (e.g. cyberpunk, nebula, sakura, xmas...)
    if let Ok(Value::Object(map)) = serde_json::from_str(CANONICAL_THEME_BACKDROP_PRESETS_JSON) {
        for (theme_key, cfg) in map {
            let mode = cfg.get("mode").and_then(Value::as_str).unwrap_or("mesh");
            let pal = extract_packed_colors(
                cfg.get("palette").and_then(Value::as_array),
                &[0x6366F1, 0x22D3EE, 0xEC4899],
            );
            let spec = BackgroundModeSpec::from_parts(
                mode,
                [
                    pal[0],
                    pal.get(1).copied().unwrap_or(pal[0]),
                    pal.get(2).copied().unwrap_or(pal[0]),
                ],
                cfg.get("density").and_then(Value::as_f64).unwrap_or(0.45) as f32,
                cfg.get("speed").and_then(Value::as_f64).unwrap_or(0.65) as f32,
                cfg.get("opacity").and_then(Value::as_f64).unwrap_or(0.32) as f32,
            );
            backgrounds.insert(format!("theme:{theme_key}"), spec);
            backgrounds.entry(theme_key).or_insert(spec);
        }
    }

    // Phase 2 expansion items for backgrounds, animated_themes, themes, trails, clicks, tasks
    for item in parse_phase2_catalog() {
        let fb = style_default_palette(&item.style);
        let c0 = parse_hex_rgb_packed(&item.colors[0], fb[0]);
        let c1 = parse_hex_rgb_packed(&item.colors[1], fb[1]);
        let c2 = parse_hex_rgb_packed(&item.colors[2], fb[2]);
        let h = fnv1a_hash(&item.id);

        match item.category.as_str() {
            "backgrounds" | "animated_themes" | "themes" => {
                let mode = ambient::mode_for_style_and_id(&item.style, &item.id, h);
                let spec = BackgroundModeSpec::from_parts(mode, [c0, c1, c2], 0.58, 0.82, 0.38);
                if item.category == "themes" && !item.id.starts_with("theme:") {
                    backgrounds.insert(format!("theme:{}", item.id), spec);
                }
                backgrounds.insert(item.id, spec);
            }
            "cursor_trails" => {
                let style = particles_2d::trail_style_for_p2(&item.style, h);
                let spec = CursorTrailSpec::from_parts(
                    style,
                    vec![c1, c2, c0],
                    4.2 + (h % 3) as f32 * 0.8,
                    360.0 + (h % 5) as f32 * 45.0,
                    0.02,
                    0.65,
                );
                trails.insert(item.id, spec);
            }
            "click_effects" => {
                let burst = particles_2d::click_burst_for_p2(&item.style, h);
                let spec = ClickBurstSpec::from_parts(
                    burst,
                    vec![c1, c2, c0],
                    14 + (h % 8),
                    52.0 + (h % 24) as f32,
                    480.0,
                );
                clicks.insert(item.id, spec);
            }
            "task_effects" | "celebration_effect" => {
                let pattern = particles_2d::task_pattern_for_p2(&item.style, h);
                let spec = TaskEffectSpec::from_parts(
                    pattern,
                    vec![c1, c2, c0],
                    52 + (h % 24),
                    item.rarity == "legendary" || item.rarity == "mythic",
                    1150.0,
                );
                tasks.insert(item.id, spec);
            }
            _ => {}
        }
    }

    FxCatalogRegistry {
        backgrounds,
        trails,
        clicks,
        tasks,
        default_trail,
        default_click,
        default_task,
    }
}

fn resolve_background_spec(id: &str) -> Option<BackgroundModeSpec> {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed == "none" || trimmed == "off" {
        return None;
    }
    let reg = fx_catalog();
    if let Some(&spec) = reg.backgrounds.get(trimmed) {
        return Some(spec);
    }
    if let Some(bare) = trimmed.strip_prefix("theme:") {
        if let Some(&spec) = reg.backgrounds.get(bare) {
            return Some(spec);
        }
    }
    // Check direct mode alias (e.g. "nebula", "galaxy", "aurora", "matrix", "cyber_grid", ...)
    if let Some(spec) = ambient::direct_mode_spec(trimmed) {
        return Some(spec);
    }
    if trimmed.contains("_p2_") {
        let style = infer_style_tag(&trimmed.replace('_', " "));
        let fb = style_default_palette(style);
        let h = fnv1a_hash(trimmed);
        let mode = ambient::mode_for_style_and_id(style, trimmed, h);
        return Some(BackgroundModeSpec::from_parts(
            mode,
            [fb[0] as f32, fb[1] as f32, fb[2] as f32],
            0.55,
            0.8,
            0.36,
        ));
    }
    None
}

fn resolve_trail_spec(id: &str) -> Option<CursorTrailSpec> {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed == "none" || trimmed == "off" {
        return None;
    }
    let reg = fx_catalog();
    if let Some(spec) = reg.trails.get(trimmed) {
        return Some(spec.clone());
    }
    if let Some(spec) = particles_2d::direct_trail_spec(trimmed) {
        return Some(spec);
    }
    if trimmed.contains("_p2_") {
        let style = infer_style_tag(&trimmed.replace('_', " "));
        let fb = style_default_palette(style);
        let h = fnv1a_hash(trimmed);
        return Some(CursorTrailSpec::from_parts(
            particles_2d::trail_style_for_p2(style, h),
            vec![fb[1] as f32, fb[2] as f32, fb[0] as f32],
            4.5,
            380.0,
            0.02,
            0.65,
        ));
    }
    Some(reg.default_trail.clone())
}

fn resolve_click_spec(id: &str) -> Option<ClickBurstSpec> {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed == "none" || trimmed == "off" {
        return None;
    }
    let reg = fx_catalog();
    if let Some(spec) = reg.clicks.get(trimmed) {
        return Some(spec.clone());
    }
    if let Some(spec) = particles_2d::direct_click_spec(trimmed) {
        return Some(spec);
    }
    if trimmed.contains("_p2_") {
        let style = infer_style_tag(&trimmed.replace('_', " "));
        let fb = style_default_palette(style);
        let h = fnv1a_hash(trimmed);
        return Some(ClickBurstSpec::from_parts(
            particles_2d::click_burst_for_p2(style, h),
            vec![fb[1] as f32, fb[2] as f32, fb[0] as f32],
            16,
            56.0,
            480.0,
        ));
    }
    Some(reg.default_click.clone())
}

fn resolve_task_spec(id: &str) -> TaskEffectSpec {
    let trimmed = id.trim();
    let reg = fx_catalog();
    if trimmed.is_empty() {
        return reg.default_task.clone();
    }
    if let Some(spec) = reg.tasks.get(trimmed) {
        return spec.clone();
    }
    if let Some(spec) = particles_2d::direct_task_spec(trimmed) {
        return spec;
    }
    if trimmed.contains("_p2_") {
        let style = infer_style_tag(&trimmed.replace('_', " "));
        let fb = style_default_palette(style);
        let h = fnv1a_hash(trimmed);
        return TaskEffectSpec::from_parts(
            particles_2d::task_pattern_for_p2(style, h),
            vec![fb[1] as f32, fb[2] as f32, fb[0] as f32],
            56,
            false,
            1150.0,
        );
    }
    reg.default_task.clone()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceTierProfile {
    pub tier: &'static str,
    pub recommended_intensity: &'static str,
    pub particle_scale: f32,
    pub max_particles: u32,
    pub max_bg_entities: u32,
    pub target_fps: u32,
    pub dpr_cap: f32,
    pub max_dpr: f32,
    pub effective_dpr: f32,
    pub reduced_motion: bool,
    pub is_small_touch: bool,
}

pub fn detect_device_tier_json_impl(
    cores: u32,
    memory_gb: f32,
    dpr: f32,
    max_touch_points: u32,
    reduced_motion: bool,
    screen_min_px: f32,
) -> String {
    let safe_cores = if cores == 0 { 4 } else { cores };
    let safe_mem = if memory_gb.is_finite() && memory_gb > 0.0 {
        memory_gb
    } else {
        4.0
    };
    let safe_dpr = if dpr.is_finite() && dpr > 0.0 {
        dpr
    } else {
        1.0
    };
    let safe_screen = if screen_min_px.is_finite() && screen_min_px > 0.0 {
        screen_min_px
    } else {
        1024.0
    };
    let is_small_touch = max_touch_points > 0 && safe_screen <= 820.0;

    let profile = if reduced_motion {
        DeviceTierProfile {
            tier: "low",
            recommended_intensity: "off",
            particle_scale: 0.0,
            max_particles: 0,
            max_bg_entities: 0,
            target_fps: 30,
            dpr_cap: 1.25,
            max_dpr: 1.25,
            effective_dpr: safe_dpr.min(1.25),
            reduced_motion: true,
            is_small_touch,
        }
    } else if safe_cores <= 4 || safe_mem <= 4.0 || is_small_touch {
        DeviceTierProfile {
            tier: "low",
            recommended_intensity: "low",
            particle_scale: 0.35,
            max_particles: 126,
            max_bg_entities: 34,
            target_fps: 45,
            dpr_cap: 1.5,
            max_dpr: 1.5,
            effective_dpr: safe_dpr.min(1.5),
            reduced_motion: false,
            is_small_touch,
        }
    } else if safe_cores <= 8 && safe_mem <= 8.0 {
        DeviceTierProfile {
            tier: "medium",
            recommended_intensity: "normal",
            particle_scale: 0.7,
            max_particles: 252,
            max_bg_entities: 68,
            target_fps: 60,
            dpr_cap: 1.75,
            max_dpr: 1.75,
            effective_dpr: safe_dpr.min(1.75),
            reduced_motion: false,
            is_small_touch: false,
        }
    } else {
        DeviceTierProfile {
            tier: "high",
            recommended_intensity: "max",
            particle_scale: 1.0,
            max_particles: MAX_PARTICLES_2D as u32,
            max_bg_entities: MAX_BG_ENTITIES as u32,
            target_fps: 60,
            dpr_cap: 2.0,
            max_dpr: 2.0,
            effective_dpr: safe_dpr.min(2.0),
            reduced_motion: false,
            is_small_touch: false,
        }
    };

    serde_json::to_string(&profile).unwrap_or_else(|_| {
        r#"{"tier":"medium","recommendedIntensity":"normal","particleScale":0.7,"maxParticles":252,"maxBgEntities":68,"targetFps":60,"dprCap":1.75,"maxDpr":1.75,"effectiveDpr":1.5,"reducedMotion":false,"isSmallTouch":false}"#.to_string()
    })
}

pub struct CanvasFxWorld {
    width: f32,
    height: f32,
    elapsed_sec: f32,
    intensity_mult: f32,
    tier_scale: f32,
    low_spec_mode: bool,
    reduced_motion: bool,
    enable_background: bool,
    enable_cursor_trail: bool,
    enable_click_effect: bool,
    enable_task_effect: bool,
    background_id: String,
    animated_theme_id: String,
    cursor_trail_id: String,
    click_effect_id: String,
    task_effect_id: String,
    bg_spec: Option<BackgroundModeSpec>,
    trail_spec: Option<CursorTrailSpec>,
    click_spec: Option<ClickBurstSpec>,
    task_spec: Option<TaskEffectSpec>,
    seeded_bg_key: String,
    seeded_dims: (u32, u32),
    ambient: AmbientPool,
    particles: ParticlePool2D,
    rng: XorShift64,
    out_buf: Vec<f32>,
}

impl CanvasFxWorld {
    fn new() -> Self {
        let reg = fx_catalog();
        Self {
            width: 1280.0,
            height: 720.0,
            elapsed_sec: 0.0,
            intensity_mult: 0.7,
            tier_scale: 0.7,
            low_spec_mode: false,
            reduced_motion: false,
            enable_background: true,
            enable_cursor_trail: true,
            enable_click_effect: true,
            enable_task_effect: true,
            background_id: String::new(),
            animated_theme_id: String::new(),
            cursor_trail_id: String::new(),
            click_effect_id: String::new(),
            task_effect_id: String::new(),
            bg_spec: None,
            trail_spec: Some(reg.default_trail.clone()),
            click_spec: Some(reg.default_click.clone()),
            task_spec: Some(reg.default_task.clone()),
            seeded_bg_key: String::new(),
            seeded_dims: (0, 0),
            ambient: AmbientPool::new(),
            particles: ParticlePool2D::new(),
            rng: XorShift64::new(0x517C_C1B7_2722_0A95),
            out_buf: Vec::with_capacity((1 + MAX_BG_ENTITIES + MAX_TRAIL_POINTS_2D + MAX_PARTICLES_2D) * CMD_STRIDE),
        }
    }

    #[inline]
    fn effective_scale(&self) -> f32 {
        if self.low_spec_mode || self.reduced_motion || self.intensity_mult <= 0.0 || self.tier_scale <= 0.0 {
            return 0.0;
        }
        self.intensity_mult.min(self.tier_scale.max(0.35))
    }

    fn configure(&mut self, config_json: &str) {
        let val: Value = match serde_json::from_str(config_json) {
            Ok(v) => v,
            Err(_) => return,
        };
        let obj = match val.as_object() {
            Some(o) => o,
            None => return,
        };

        if let Some(w) = obj.get("width").and_then(Value::as_f64) {
            if w.is_finite() && w >= 64.0 {
                self.width = (w as f32).min(16384.0);
            }
        }
        if let Some(h) = obj.get("height").and_then(Value::as_f64) {
            if h.is_finite() && h >= 64.0 {
                self.height = (h as f32).min(16384.0);
            }
        }
        if let Some(b) = obj
            .get("enableBackground")
            .or_else(|| obj.get("enable_background"))
            .and_then(Value::as_bool)
        {
            self.enable_background = b;
        }
        if let Some(b) = obj
            .get("enableCursorTrail")
            .or_else(|| obj.get("enable_cursor_trail"))
            .and_then(Value::as_bool)
        {
            self.enable_cursor_trail = b;
        }
        if let Some(b) = obj
            .get("enableClickEffect")
            .or_else(|| obj.get("enable_click_effect"))
            .and_then(Value::as_bool)
        {
            self.enable_click_effect = b;
        }
        if let Some(b) = obj
            .get("enableTaskEffect")
            .or_else(|| obj.get("enable_task_effect"))
            .and_then(Value::as_bool)
        {
            self.enable_task_effect = b;
        }
        if let Some(b) = obj
            .get("lowSpecMode")
            .or_else(|| obj.get("low_spec_mode"))
            .and_then(Value::as_bool)
        {
            self.low_spec_mode = b;
        }
        if let Some(b) = obj
            .get("reducedMotion")
            .or_else(|| obj.get("reduced_motion"))
            .and_then(Value::as_bool)
        {
            self.reduced_motion = b;
        }
        if let Some(ts) = obj
            .get("tier_scale")
            .or_else(|| obj.get("tierScale"))
            .or_else(|| obj.get("particleScale"))
            .and_then(Value::as_f64)
        {
            if ts.is_finite() {
                self.tier_scale = (ts as f32).clamp(0.0, 1.0);
            }
        }
        if let Some(inten) = obj.get("intensity") {
            if let Some(s) = inten.as_str() {
                self.intensity_mult = match s.trim().to_ascii_lowercase().as_str() {
                    "off" | "none" | "0" => 0.0,
                    "low" => 0.35,
                    "max" | "high" | "ultra" => 1.0,
                    _ => 0.7,
                };
            } else if let Some(n) = inten.as_f64() {
                if n.is_finite() {
                    self.intensity_mult = (n as f32).clamp(0.0, 1.0);
                }
            }
        }

        let read_opt_str = |keys: &[&str], target: &mut String| {
            for &k in keys {
                if let Some(v) = obj.get(k) {
                    if v.is_null() {
                        target.clear();
                    } else if let Some(s) = v.as_str() {
                        *target = s.trim().to_string();
                    }
                    break;
                }
            }
        };

        read_opt_str(&["backgroundId", "background_id"], &mut self.background_id);
        read_opt_str(
            &["animatedThemeId", "animated_theme_id", "themeId", "theme_id"],
            &mut self.animated_theme_id,
        );
        read_opt_str(&["cursorTrailId", "cursor_trail_id"], &mut self.cursor_trail_id);
        read_opt_str(&["clickEffectId", "click_effect_id"], &mut self.click_effect_id);
        read_opt_str(&["taskEffectId", "task_effect_id"], &mut self.task_effect_id);

        // Animated theme takes priority if explicitly active, otherwise backgroundId
        self.bg_spec = if !self.enable_background {
            None
        } else if !self.animated_theme_id.is_empty() {
            resolve_background_spec(&self.animated_theme_id)
                .or_else(|| resolve_background_spec(&self.background_id))
        } else {
            resolve_background_spec(&self.background_id)
        };

        self.trail_spec = if !self.enable_cursor_trail {
            None
        } else if self.cursor_trail_id.is_empty() {
            Some(fx_catalog().default_trail.clone())
        } else {
            resolve_trail_spec(&self.cursor_trail_id)
        };

        self.click_spec = if !self.enable_click_effect {
            None
        } else if self.click_effect_id.is_empty() {
            Some(fx_catalog().default_click.clone())
        } else {
            resolve_click_spec(&self.click_effect_id)
        };

        self.task_spec = if !self.enable_task_effect {
            None
        } else {
            Some(resolve_task_spec(&self.task_effect_id))
        };

        let bg_key = format!("{}|{}", self.background_id, self.animated_theme_id);
        let dims = (self.width.round() as u32, self.height.round() as u32);
        if let Some(spec) = self.bg_spec {
            if bg_key != self.seeded_bg_key || dims != self.seeded_dims {
                let seed = (fnv1a_hash(&bg_key) as u64)
                    .wrapping_mul(0x9E37_79B9_7F4A_7C15)
                    ^ ((dims.0 as u64) << 16)
                    ^ (dims.1 as u64);
                self.rng.reseed(seed);
                self.ambient
                    .seed(spec, self.width, self.height, &mut self.rng);
                self.seeded_bg_key = bg_key;
                self.seeded_dims = dims;
            }
        } else {
            self.seeded_bg_key.clear();
        }
    }

    fn emit_trail(&mut self, x: f32, y: f32, vx: f32, vy: f32) {
        if !x.is_finite() || !y.is_finite() {
            return;
        }
        let scale = self.effective_scale();
        if scale <= 0.0 {
            return;
        }
        if let Some(ref spec) = self.trail_spec {
            let svx = sanitize_f32(vx, 0.0);
            let svy = sanitize_f32(vy, 0.0);
            self.particles.emit_trail(
                x,
                y,
                svx,
                svy,
                scale,
                self.elapsed_sec * 1000.0,
                spec,
                &mut self.rng,
            );
        }
    }

    fn emit_click(&mut self, x: f32, y: f32) {
        if !x.is_finite() || !y.is_finite() {
            return;
        }
        let scale = self.effective_scale();
        if scale <= 0.0 {
            return;
        }
        if let Some(ref spec) = self.click_spec {
            self.particles
                .emit_click(x, y, scale, spec, &mut self.rng);
        }
    }

    fn trigger_task(&mut self, preset_override: &str, origin_x: f32, origin_y: f32) {
        if !self.enable_task_effect {
            return;
        }
        let scale = self.effective_scale();
        if scale <= 0.0 {
            return;
        }
        let ox = if origin_x.is_finite() && origin_x >= 0.0 {
            origin_x
        } else {
            self.width * 0.5
        };
        let oy = if origin_y.is_finite() && origin_y >= 0.0 {
            origin_y
        } else {
            self.height * 0.42
        };
        let spec = if !preset_override.trim().is_empty() {
            resolve_task_spec(preset_override)
        } else if let Some(ref s) = self.task_spec {
            s.clone()
        } else {
            fx_catalog().default_task.clone()
        };
        self.particles.trigger_task(
            ox,
            oy,
            self.width,
            scale,
            &spec,
            &mut self.rng,
        );
    }

    fn trigger_coin_fly(&mut self, from_x: f32, from_y: f32, to_x: f32, to_y: f32, count: u32) {
        if !from_x.is_finite() || !from_y.is_finite() || !to_x.is_finite() || !to_y.is_finite() {
            return;
        }
        let scale = self.effective_scale();
        if scale <= 0.0 {
            return;
        }
        self.particles
            .trigger_coin_fly(from_x, from_y, to_x, to_y, count, scale, &mut self.rng);
    }

    fn step_f32(&mut self, dt_sec: f32) -> Vec<f32> {
        let clamped_dt = if dt_sec.is_finite() && dt_sec > 0.0 {
            dt_sec.clamp(0.001, 0.1)
        } else {
            0.016_667
        };
        let dt_ms = clamped_dt * 1000.0;
        self.elapsed_sec += clamped_dt;

        self.out_buf.clear();
        let scale = self.effective_scale();

        let (bg_mode_id, c0, c1, c2, bg_alpha) = if let Some(spec) = self.bg_spec {
            if scale > 0.0 {
                (
                    spec.mode.code(),
                    spec.palette[0],
                    spec.palette[1],
                    spec.palette[2],
                    (spec.opacity * (0.65 + 0.35 * scale)).clamp(0.0, 1.0),
                )
            } else {
                (0.0, 0.0, 0.0, 0.0, 0.0)
            }
        } else {
            (0.0, 0.0, 0.0, 0.0, 0.0)
        };

        // Reserve 8-float header
        self.out_buf
            .extend_from_slice(&[0.0, bg_mode_id, c0, c1, c2, self.elapsed_sec, bg_alpha, 0.0]);

        if scale > 0.0 {
            if let Some(spec) = self.bg_spec {
                self.ambient.step_and_emit(
                    spec,
                    dt_ms,
                    self.elapsed_sec,
                    self.width,
                    self.height,
                    scale,
                    &mut self.rng,
                    &mut self.out_buf,
                );
            }

            self.particles
                .step_and_emit(dt_ms, self.trail_spec.as_ref(), &mut self.rng, &mut self.out_buf);
        }

        let cmd_count = ((self.out_buf.len() / CMD_STRIDE).saturating_sub(1)) as f32;
        self.out_buf[0] = cmd_count;
        self.out_buf[7] = self.particles.active_count() as f32;

        // Guarantee 100% finite floats
        for v in &mut self.out_buf {
            if !v.is_finite() {
                *v = 0.0;
            }
        }

        self.out_buf.clone()
    }

    fn clear(&mut self) {
        self.particles.clear();
    }
}

static WORLD: OnceLock<Mutex<CanvasFxWorld>> = OnceLock::new();

fn with_world<R>(f: impl FnOnce(&mut CanvasFxWorld) -> R) -> R {
    let mtx = WORLD.get_or_init(|| Mutex::new(CanvasFxWorld::new()));
    let mut guard = mtx.lock().unwrap_or_else(|e| e.into_inner());
    f(&mut guard)
}

pub fn canvas_fx_configure_impl(config_json: &str) {
    with_world(|w| w.configure(config_json));
}

pub fn canvas_fx_emit_trail_impl(x: f32, y: f32, vx: f32, vy: f32) {
    with_world(|w| w.emit_trail(x, y, vx, vy));
}

pub fn canvas_fx_emit_click_impl(x: f32, y: f32) {
    with_world(|w| w.emit_click(x, y));
}

pub fn canvas_fx_trigger_task_impl(preset_override: &str, origin_x: f32, origin_y: f32) {
    with_world(|w| w.trigger_task(preset_override, origin_x, origin_y));
}

pub fn canvas_fx_trigger_coin_fly_impl(
    from_x: f32,
    from_y: f32,
    to_x: f32,
    to_y: f32,
    count: u32,
) {
    with_world(|w| w.trigger_coin_fly(from_x, from_y, to_x, to_y, count));
}

pub fn canvas_fx_step_f32_impl(dt_sec: f32) -> Vec<f32> {
    with_world(|w| w.step_f32(dt_sec))
}

pub fn canvas_fx_clear_impl() {
    with_world(|w| w.clear());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn device_tier_detection_covers_low_medium_high_and_reduced_motion() {
        let low_rm: Value =
            serde_json::from_str(&detect_device_tier_json_impl(12, 32.0, 2.0, 0, true, 1440.0))
                .unwrap();
        assert_eq!(low_rm["tier"], "low");
        assert_eq!(low_rm["particleScale"], 0.0);
        assert_eq!(low_rm["maxParticles"], 0);

        let low_touch: Value =
            serde_json::from_str(&detect_device_tier_json_impl(8, 8.0, 3.0, 5, false, 390.0))
                .unwrap();
        assert_eq!(low_touch["tier"], "low");
        assert_eq!(low_touch["dprCap"], 1.5);

        let med: Value =
            serde_json::from_str(&detect_device_tier_json_impl(8, 8.0, 2.0, 0, false, 1080.0))
                .unwrap();
        assert_eq!(med["tier"], "medium");
        assert_eq!(med["maxParticles"], 252);

        let high: Value =
            serde_json::from_str(&detect_device_tier_json_impl(16, 32.0, 2.5, 0, false, 1440.0))
                .unwrap();
        assert_eq!(high["tier"], "high");
        assert_eq!(high["maxParticles"], 360);
        assert_eq!(high["maxBgEntities"], 96);
        assert_eq!(high["dprCap"], 2.0);
    }

    #[test]
    fn stateful_canvas_fx_emits_valid_stride8_commands_without_nan() {
        canvas_fx_clear_impl();
        canvas_fx_configure_impl(
            r#"{"backgroundId":"nebula","cursorTrailId":"ribbon","clickEffectId":"shock_hex","taskEffectId":"fireworks","intensity":"max","tier_scale":1.0,"width":1280,"height":720}"#,
        );

        canvas_fx_emit_trail_impl(100.0, 120.0, 4.0, 2.0);
        let _ = canvas_fx_step_f32_impl(0.02);
        canvas_fx_emit_trail_impl(130.0, 140.0, 6.0, 3.0);
        canvas_fx_emit_click_impl(400.0, 300.0);
        canvas_fx_trigger_task_impl("magic_circle", 640.0, 360.0);
        canvas_fx_trigger_coin_fly_impl(200.0, 500.0, 1100.0, 48.0, 8);

        let buf = canvas_fx_step_f32_impl(0.016);
        assert_eq!(buf.len() % CMD_STRIDE, 0);
        let cmd_count = buf[0] as usize;
        assert_eq!(buf.len(), (1 + cmd_count) * CMD_STRIDE);
        assert!(cmd_count > 30, "expected ambient + trail + click + task + coins");
        assert!(buf.iter().all(|v| v.is_finite()));

        let mut has_bg = false;
        let mut has_trail = false;
        let mut has_particle = false;
        for chunk in buf[CMD_STRIDE..].as_chunks::<CMD_STRIDE>().0 {
            if (chunk[0] - CMD_KIND_BG).abs() < 1e-4 {
                has_bg = true;
            } else if (chunk[0] - CMD_KIND_TRAIL).abs() < 1e-4 {
                has_trail = true;
            } else if (chunk[0] - CMD_KIND_PARTICLE).abs() < 1e-4 {
                has_particle = true;
            }
        }
        assert!(has_bg, "missing bg entity records");
        assert!(has_trail, "missing trail ribbon segment records");
        assert!(has_particle, "missing particle records");

        // Advance coin-fly past t >= 1.0 to verify arrival burst completes cleanly without NaN
        for _ in 0..20 {
            let step_buf = canvas_fx_step_f32_impl(0.08);
            assert_eq!(step_buf.len() % CMD_STRIDE, 0);
            assert!(step_buf.iter().all(|v| v.is_finite()));
        }

        canvas_fx_clear_impl();
    }
}
