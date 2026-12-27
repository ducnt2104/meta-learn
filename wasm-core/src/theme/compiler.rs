//! Sub-0.2ms Exam Room Theme CSS Token Compiler.
//! Compiles 6+ Exam Room Themes + 4 FX slots (answer_effect, transition_effect, timer_style/timer_skin, celebration_effect)
//! into deterministic CSS custom properties, dark mode flag, skin keys, and particle budgets.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ExamLoadoutInput {
    #[serde(default, alias = "theme", alias = "skin_key", alias = "examTheme")]
    pub exam_theme: Option<String>,
    #[serde(default, alias = "answerFx", alias = "answerEffect")]
    pub answer_effect: Option<String>,
    #[serde(default, alias = "transitionFx", alias = "transitionEffect")]
    pub transition_effect: Option<String>,
    #[serde(default, alias = "timer_skin", alias = "timerSkin", alias = "timerStyle")]
    pub timer_style: Option<String>,
    #[serde(default, alias = "celebrationFx", alias = "celebrationEffect")]
    pub celebration_effect: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompiledExamThemeTokens {
    pub skin_key: String,
    pub data_exam_skin: String,
    pub is_dark: bool,
    pub answer_fx: String,
    pub transition_fx: String,
    pub timer_skin: String,
    pub celebration_fx: String,
    pub graphics_tier: u8,
    pub ultra_smooth: bool,
    pub particle_budget: u32,
    pub enable_blur: bool,
    pub enable_transitions: bool,
    pub enable_ambient: bool,
    pub css_vars: BTreeMap<String, String>,
}

struct ThemePaletteSpec {
    skin_key: &'static str,
    data_exam_skin: &'static str,
    is_dark: bool,
    bg: &'static str,
    bg_gradient: &'static str,
    surface: &'static str,
    surface_elevated: &'static str,
    border: &'static str,
    text: &'static str,
    text_muted: &'static str,
    accent: &'static str,
    accent_soft: &'static str,
    accent_glow: &'static str,
    card_shadow: &'static str,
    font_family: &'static str,
}

fn resolve_theme_spec(raw: &str) -> ThemePaletteSpec {
    let key = raw
        .trim()
        .to_ascii_lowercase()
        .strip_prefix("theme:")
        .unwrap_or(raw.trim())
        .to_ascii_lowercase();

    match key.as_str() {
        "exam_theme_minimal_zen" | "minimal-zen" | "minimal_zen" | "skin_minimalist_zen" => {
            ThemePaletteSpec {
                skin_key: "minimal-zen",
                data_exam_skin: "skin_minimalist_zen",
                is_dark: false,
                bg: "#F5F5F0",
                bg_gradient: "linear-gradient(180deg, #F5F5F0 0%, #EFEFEA 100%)",
                surface: "#FFFFFF",
                surface_elevated: "#FAF9F5",
                border: "rgba(15, 118, 110, 0.24)",
                text: "#1C1917",
                text_muted: "#57534E",
                accent: "#0F766E",
                accent_soft: "rgba(15, 118, 110, 0.10)",
                accent_glow: "rgba(20, 184, 166, 0.22)",
                card_shadow: "none",
                font_family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
            }
        }
        "exam_theme_pastel" | "pastel" | "skin_pastel_dream" | "bento-pastel" => ThemePaletteSpec {
            skin_key: "pastel",
            data_exam_skin: "skin_pastel_dream",
            is_dark: false,
            bg: "#FAF5FF",
            bg_gradient: "radial-gradient(circle at 15% 15%, rgba(244, 114, 182, 0.12), transparent 45%), radial-gradient(circle at 85% 12%, rgba(167, 139, 250, 0.14), transparent 45%), #FAF5FF",
            surface: "#FFFFFF",
            surface_elevated: "#FDF8FF",
            border: "rgba(167, 139, 250, 0.40)",
            text: "#1E1B4B",
            text_muted: "#6B7280",
            accent: "#9333EA",
            accent_soft: "rgba(147, 51, 234, 0.11)",
            accent_glow: "rgba(192, 132, 252, 0.32)",
            card_shadow: "0 4px 16px -4px rgba(147, 51, 234, 0.10)",
            font_family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
        },
        "exam_theme_classic_paper" | "classic-paper" | "classic_paper" | "skin_classic_paper"
        | "paper" => ThemePaletteSpec {
            skin_key: "classic-paper",
            data_exam_skin: "skin_classic_paper",
            is_dark: false,
            bg: "#F7F1E3",
            bg_gradient: "linear-gradient(180deg, #FBF7EE 0%, #F4ECDC 100%)",
            surface: "#FFFDF7",
            surface_elevated: "#FEFBF2",
            border: "rgba(180, 145, 92, 0.45)",
            text: "#292524",
            text_muted: "#78716C",
            accent: "#9A3412",
            accent_soft: "rgba(154, 52, 18, 0.10)",
            accent_glow: "rgba(217, 119, 6, 0.24)",
            card_shadow: "0 2px 10px -2px rgba(120, 90, 40, 0.12)",
            font_family: "'Merriweather', 'Noto Serif', Georgia, serif",
        },
        "exam_theme_cyberpunk_neon"
        | "cyberpunk-neon"
        | "cyberpunk_neon"
        | "skin_cyberpunk_neon"
        | "cyberpunk" => ThemePaletteSpec {
            skin_key: "cyberpunk-neon",
            data_exam_skin: "skin_cyberpunk_neon",
            is_dark: true,
            bg: "#090614",
            bg_gradient: "radial-gradient(circle at 12% 10%, rgba(219, 39, 119, 0.14), transparent 42%), radial-gradient(circle at 88% 8%, rgba(6, 182, 212, 0.16), transparent 45%), #090614",
            surface: "#120D24",
            surface_elevated: "#1A1333",
            border: "rgba(6, 182, 212, 0.42)",
            text: "#F8FAFC",
            text_muted: "#94A3B8",
            accent: "#EC4899",
            accent_soft: "rgba(236, 72, 153, 0.16)",
            accent_glow: "rgba(6, 182, 212, 0.42)",
            card_shadow: "0 0 0 1px rgba(219, 39, 119, 0.18), 0 8px 24px -8px rgba(6, 182, 212, 0.22)",
            font_family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
        },
        "exam_theme_galaxy" | "galaxy" | "skin_cosmic_galaxy" | "nebula" => ThemePaletteSpec {
            skin_key: "galaxy",
            data_exam_skin: "skin_cosmic_galaxy",
            is_dark: true,
            bg: "#07091A",
            bg_gradient: "radial-gradient(circle at 20% 0%, rgba(124, 58, 237, 0.18), transparent 46%), radial-gradient(circle at 82% 20%, rgba(34, 211, 238, 0.16), transparent 44%), #07091A",
            surface: "#0F142C",
            surface_elevated: "#161D3D",
            border: "rgba(139, 92, 246, 0.42)",
            text: "#F1F5F9",
            text_muted: "#94A3B8",
            accent: "#6366F1",
            accent_soft: "rgba(99, 102, 241, 0.18)",
            accent_glow: "rgba(34, 211, 238, 0.38)",
            card_shadow: "0 10px 28px -10px rgba(99, 102, 241, 0.28)",
            font_family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
        },
        "dark" | "tokyo-night" | "dracula" | "nord" | "catppuccin" | "eclipse" | "synthwave"
        | "mid-autumn" => ThemePaletteSpec {
            skin_key: "dark",
            data_exam_skin: "default",
            is_dark: true,
            bg: "#0B0F1A",
            bg_gradient: "linear-gradient(180deg, #0B0F1A 0%, #0F172A 100%)",
            surface: "#111827",
            surface_elevated: "#1E293B",
            border: "rgba(148, 163, 184, 0.22)",
            text: "#F8FAFC",
            text_muted: "#94A3B8",
            accent: "#6366F1",
            accent_soft: "rgba(99, 102, 241, 0.16)",
            accent_glow: "rgba(129, 140, 248, 0.34)",
            card_shadow: "0 4px 16px -4px rgba(0, 0, 0, 0.35)",
            font_family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
        },
        _ => ThemePaletteSpec {
            skin_key: "default",
            data_exam_skin: "default",
            is_dark: false,
            bg: "#F8FAFC",
            bg_gradient: "linear-gradient(180deg, #F8FAFC 0%, #F1F5F9 100%)",
            surface: "#FFFFFF",
            surface_elevated: "#FFFFFF",
            border: "rgba(148, 163, 184, 0.30)",
            text: "#0F172A",
            text_muted: "#64748B",
            accent: "#4F46E5",
            accent_soft: "rgba(79, 70, 229, 0.10)",
            accent_glow: "rgba(99, 102, 241, 0.28)",
            card_shadow: "0 2px 12px -4px rgba(15, 23, 42, 0.08)",
            font_family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
        },
    }
}

fn normalize_answer_fx(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("").trim().to_ascii_lowercase().as_str() {
        "ans_fx_ripple" | "ripple" => "ripple",
        "ans_fx_neon_pulse" | "neon-pulse" | "neon_pulse" => "neon-pulse",
        "ans_fx_starlight" | "starlight" => "starlight",
        _ => "default",
    }
}

fn normalize_transition_fx(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("").trim().to_ascii_lowercase().as_str() {
        "trans_fx_smooth_slide" | "smooth-slide" | "smooth_slide" => "smooth-slide",
        "trans_fx_spotlight" | "spotlight" => "spotlight",
        _ => "default",
    }
}

fn normalize_timer_skin(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("").trim().to_ascii_lowercase().as_str() {
        "timer_skin_minimal" | "minimal" => "minimal",
        "timer_skin_flip" | "flip" => "flip",
        "timer_skin_neon_ring" | "neon-ring" | "neon_ring" => "neon-ring",
        _ => "default",
    }
}

fn normalize_celebration_fx(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("").trim().to_ascii_lowercase().as_str() {
        "celeb_fx_gold_confetti" | "gold-confetti" | "gold_confetti" => "gold-confetti",
        "celeb_fx_aurora" | "aurora" => "aurora",
        "celeb_fx_galaxy_fireworks" | "galaxy-fireworks" | "galaxy_fireworks" => "galaxy-fireworks",
        _ => "default",
    }
}

pub fn compile_exam_theme_tokens_impl(
    loadout_json: &str,
    graphics_tier: u8,
    ultra_smooth: bool,
) -> String {
    let loadout: ExamLoadoutInput = serde_json::from_str(loadout_json).unwrap_or_default();
    let tier = graphics_tier.clamp(1, 5);
    let spec = resolve_theme_spec(loadout.exam_theme.as_deref().unwrap_or("default"));

    let answer_fx = normalize_answer_fx(loadout.answer_effect.as_deref());
    let transition_fx = normalize_transition_fx(loadout.transition_effect.as_deref());
    let timer_skin = normalize_timer_skin(loadout.timer_style.as_deref());
    let celebration_fx = normalize_celebration_fx(loadout.celebration_effect.as_deref());

    let enable_transitions = !ultra_smooth && tier >= 2;
    let enable_blur = !ultra_smooth && tier >= 4;
    let enable_ambient = !ultra_smooth && tier >= 5;
    let particle_budget: u32 = if ultra_smooth || tier <= 2 {
        0
    } else if tier == 3 {
        48
    } else if tier == 4 {
        128
    } else {
        256
    };

    let answer_ring = match answer_fx {
        "ripple" => "#0EA5E9",
        "neon-pulse" => "#EC4899",
        "starlight" => "#F59E0B",
        _ => spec.accent,
    };

    let timer_accent = match timer_skin {
        "minimal" => "#0D9488",
        "flip" => "#F59E0B",
        "neon-ring" => "#06B6D4",
        _ => spec.accent,
    };

    let transition_ms = if !enable_transitions {
        "0ms"
    } else if transition_fx == "smooth-slide" {
        "220ms"
    } else if transition_fx == "spotlight" {
        "260ms"
    } else if tier == 2 {
        "140ms"
    } else {
        "180ms"
    };

    let blur_px = if !enable_blur {
        "0px"
    } else if tier >= 5 {
        "16px"
    } else {
        "10px"
    };

    let mut css_vars = BTreeMap::new();
    css_vars.insert("--exam-bg".into(), spec.bg.into());
    css_vars.insert("--exam-bg-gradient".into(), spec.bg_gradient.into());
    css_vars.insert("--exam-surface".into(), spec.surface.into());
    css_vars.insert("--exam-surface-elevated".into(), spec.surface_elevated.into());
    css_vars.insert("--exam-border".into(), spec.border.into());
    css_vars.insert("--exam-text".into(), spec.text.into());
    css_vars.insert("--exam-text-muted".into(), spec.text_muted.into());
    css_vars.insert("--exam-accent".into(), spec.accent.into());
    css_vars.insert("--exam-accent-soft".into(), spec.accent_soft.into());
    css_vars.insert("--exam-accent-glow".into(), spec.accent_glow.into());
    css_vars.insert(
        "--exam-card-shadow".into(),
        if ultra_smooth || tier <= 1 {
            "none".into()
        } else {
            spec.card_shadow.into()
        },
    );
    css_vars.insert("--exam-font-family".into(), spec.font_family.into());
    css_vars.insert("--exam-transition-ms".into(), transition_ms.into());
    css_vars.insert("--exam-blur-px".into(), blur_px.into());
    css_vars.insert("--exam-answer-ring".into(), answer_ring.into());
    css_vars.insert("--exam-timer-accent".into(), timer_accent.into());
    css_vars.insert("--exam-particle-budget".into(), particle_budget.to_string());
    css_vars.insert("--exam-graphics-tier".into(), tier.to_string());

    let compiled = CompiledExamThemeTokens {
        skin_key: spec.skin_key.into(),
        data_exam_skin: spec.data_exam_skin.into(),
        is_dark: spec.is_dark,
        answer_fx: answer_fx.into(),
        transition_fx: transition_fx.into(),
        timer_skin: timer_skin.into(),
        celebration_fx: celebration_fx.into(),
        graphics_tier: tier,
        ultra_smooth,
        particle_budget,
        enable_blur,
        enable_transitions,
        enable_ambient,
        css_vars,
    };

    serde_json::to_string(&compiled).unwrap_or_else(|_| "{}".into())
}
