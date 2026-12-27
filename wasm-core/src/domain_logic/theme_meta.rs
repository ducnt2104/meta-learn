//! Canonical 20-Item Theme Metadata, Effect Budget Solver, Theme ID Resolution,
//! and Appearance Settings Normalizer (1:1 parity with `frontend/src/contexts/ThemeContext.tsx`).

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ThemeMetaEntry {
    pub id: &'static str,
    pub label: &'static str,
    #[serde(rename = "shortLabel")]
    pub short_label: &'static str,
    pub description: &'static str,
    pub category: &'static str,
    pub free: bool,
    #[serde(rename = "coinPrice")]
    pub coin_price: u32,
    #[serde(rename = "isDark")]
    pub is_dark: bool,
    pub swatches: [&'static str; 3],
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub struct EffectBudget {
    #[serde(rename = "maxParticles")]
    pub max_particles: u32,
    #[serde(rename = "enable3D")]
    pub enable_3d: bool,
    #[serde(rename = "enableHeavyShaders")]
    pub enable_heavy_shaders: bool,
    #[serde(rename = "targetFps")]
    pub target_fps: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct NormalizedAppearanceSettings {
    pub theme: String,
    #[serde(rename = "customThemeId")]
    pub custom_theme_id: Option<String>,
    #[serde(rename = "festiveVariant")]
    pub festive_variant: String,
    #[serde(rename = "highContrastDark")]
    pub high_contrast_dark: bool,
    #[serde(rename = "borderRadius")]
    pub border_radius: String,
    #[serde(rename = "fontScale")]
    pub font_scale: String,
    #[serde(rename = "fontFamily")]
    pub font_family: String,
    #[serde(rename = "reduceMotion")]
    pub reduce_motion: bool,
    #[serde(rename = "lowSpecMode")]
    pub low_spec_mode: bool,
    #[serde(rename = "showFocusBar")]
    pub show_focus_bar: bool,
    #[serde(rename = "colorMode")]
    pub color_mode: String,
    #[serde(rename = "themePack")]
    pub theme_pack: String,
    #[serde(rename = "fontSize")]
    pub font_size: u32,
    #[serde(rename = "lineHeight")]
    pub line_height: String,
}

pub const THEME_CATALOG: [ThemeMetaEntry; 20] = [
    // 1. Basic (4 Free)
    ThemeMetaEntry {
        id: "light",
        label: "Sáng Tinh Khiết",
        short_label: "Sáng",
        description: "Nền sáng thoáng, sắc nét tối ưu cho học ban ngày",
        category: "basic",
        free: true,
        coin_price: 0,
        is_dark: false,
        swatches: ["#F8FAFC", "#FFFFFF", "#4F46E5"],
    },
    ThemeMetaEntry {
        id: "dark",
        label: "Tối OLED",
        short_label: "Tối OLED",
        description: "Nền đen sâu dịu mắt, tiết kiệm pin khi học ban đêm",
        category: "basic",
        free: true,
        coin_price: 0,
        is_dark: true,
        swatches: ["#05070D", "#0E1320", "#6366F1"],
    },
    ThemeMetaEntry {
        id: "paper",
        label: "Giấy Đọc Sách",
        short_label: "Giấy sách",
        description: "Sắc giấy ngà ấm giảm ánh sáng xanh khi đọc tài liệu dài",
        category: "basic",
        free: true,
        coin_price: 0,
        is_dark: false,
        swatches: ["#F7F2E7", "#FFFDF8", "#9A3412"],
    },
    ThemeMetaEntry {
        id: "high-contrast",
        label: "Tương Phản Cao",
        short_label: "Tương phản",
        description: "Chuẩn dễ đọc tối đa với viền rõ và độ tương phản mạnh",
        category: "basic",
        free: true,
        coin_price: 0,
        is_dark: false,
        swatches: ["#FFFFFF", "#000000", "#002B99"],
    },
    // 2. Modern (8 Unlockable)
    ThemeMetaEntry {
        id: "glass-ice",
        label: "Glassmorphism Băng Giá",
        short_label: "Băng Giá",
        description: "Kính mờ băng thanh khiết kết hợp xanh lam lạnh tươi mới",
        category: "modern",
        free: false,
        coin_price: 250,
        is_dark: false,
        swatches: ["#E8F3FC", "#F7FBFF", "#0284C7"],
    },
    ThemeMetaEntry {
        id: "cyberpunk",
        label: "Cyberpunk Neon",
        short_label: "Cyberpunk",
        description: "Tương lai rực rỡ với hồng neon và xanh điện quang sắc lẹm",
        category: "modern",
        free: false,
        coin_price: 450,
        is_dark: true,
        swatches: ["#090614", "#DB2777", "#06B6D4"],
    },
    ThemeMetaEntry {
        id: "synthwave",
        label: "Synthwave 80s",
        short_label: "Synthwave",
        description: "Hoài niệm thập niên 80 với tím hoàng hôn và cam rực lửa",
        category: "modern",
        free: false,
        coin_price: 400,
        is_dark: true,
        swatches: ["#140B29", "#C026D3", "#F97316"],
    },
    ThemeMetaEntry {
        id: "bento-pastel",
        label: "Bento Pastel",
        short_label: "Bento Pastel",
        description: "Sắc tím oải hương và bạc hà nhẹ nhàng đầy cảm hứng",
        category: "modern",
        free: false,
        coin_price: 200,
        is_dark: false,
        swatches: ["#FAF6FF", "#7C3AED", "#14B8A6"],
    },
    ThemeMetaEntry {
        id: "nord",
        label: "Nord Bắc Âu",
        short_label: "Nord",
        description: "Tông xám băng Bắc Âu tối giản, êm dịu cho lập trình & học tập",
        category: "modern",
        free: false,
        coin_price: 300,
        is_dark: true,
        swatches: ["#2E3440", "#3B4252", "#88C0D0"],
    },
    ThemeMetaEntry {
        id: "tokyo-night",
        label: "Tokyo Night",
        short_label: "Tokyo Night",
        description: "Sắc đêm Tokyo hiện đại với lam sáng và tím dịu mắt",
        category: "modern",
        free: false,
        coin_price: 350,
        is_dark: true,
        swatches: ["#1A1B26", "#24283B", "#7AA2F7"],
    },
    ThemeMetaEntry {
        id: "dracula",
        label: "Dracula",
        short_label: "Dracula",
        description: "Bảng màu tối huyền thoại với tím hoa cà và hồng sắc nét",
        category: "modern",
        free: false,
        coin_price: 350,
        is_dark: true,
        swatches: ["#282A36", "#BD93F9", "#FF79C6"],
    },
    ThemeMetaEntry {
        id: "catppuccin",
        label: "Catppuccin Mocha",
        short_label: "Catppuccin",
        description: "Tông tối pastel dịu ngọt, cân bằng hoàn hảo cho mắt",
        category: "modern",
        free: false,
        coin_price: 350,
        is_dark: true,
        swatches: ["#1E1E2E", "#CBA6F7", "#74C7EC"],
    },
    // 3. Nature & Art (2 Free + 2 Unlockable)
    ThemeMetaEntry {
        id: "cattien",
        label: "Rừng Nhiệt Đới — Đại ngàn Cát Tiên",
        short_label: "Cát Tiên",
        description: "Xanh rừng ngọc & hổ phách ấm áp lấy cảm hứng từ thiên nhiên",
        category: "nature",
        free: true,
        coin_price: 0,
        is_dark: false,
        swatches: ["#F2F7F4", "#065F46", "#D97706"],
    },
    ThemeMetaEntry {
        id: "ocean",
        label: "Đại Dương Sâu",
        short_label: "Đại Dương",
        description: "Xanh lam học thuật mát mẻ giúp giữ tập trung cao độ",
        category: "nature",
        free: true,
        coin_price: 0,
        is_dark: false,
        swatches: ["#F1F7FC", "#0369A1", "#0D9488"],
    },
    ThemeMetaEntry {
        id: "nebula",
        label: "Vũ Trụ Tinh Vân",
        short_label: "Tinh Vân",
        description: "Chiều sâu ngân hà cùng dải tinh vân tím và ánh lam cực quang",
        category: "nature",
        free: false,
        coin_price: 500,
        is_dark: true,
        swatches: ["#0A0618", "#7C3AED", "#22D3EE"],
    },
    ThemeMetaEntry {
        id: "eclipse",
        label: "Nhật Thực Vàng Đen",
        short_label: "Nhật Thực",
        description: "Đen huyền bí kết hợp hào quang vàng kim sang trọng",
        category: "nature",
        free: false,
        coin_price: 600,
        is_dark: true,
        swatches: ["#08080A", "#D97706", "#FBBF24"],
    },
    // 4. Seasonal & Festive (4 Unlockable)
    ThemeMetaEntry {
        id: "tet",
        label: "Tết Nguyên Đán",
        short_label: "Tết",
        description: "Đỏ son may mắn và vàng mai rực rỡ chào đón năm mới",
        category: "seasonal",
        free: false,
        coin_price: 300,
        is_dark: false,
        swatches: ["#FFFAF3", "#B91C1C", "#F59E0B"],
    },
    ThemeMetaEntry {
        id: "xmas",
        label: "Giáng Sinh Tuyết Rơi",
        short_label: "Giáng Sinh",
        description: "Xanh thông mùa đông ấm cúng điểm sắc đỏ lễ hội",
        category: "seasonal",
        free: false,
        coin_price: 300,
        is_dark: false,
        swatches: ["#F3FAF6", "#166534", "#B91C1C"],
    },
    ThemeMetaEntry {
        id: "mid-autumn",
        label: "Trung Thu Đêm Trăng",
        short_label: "Trung Thu",
        description: "Bầu trời thu thẫm sâu rực ánh trăng rằm và đèn lồng vàng",
        category: "seasonal",
        free: false,
        coin_price: 350,
        is_dark: true,
        swatches: ["#0D1326", "#D97706", "#EF4444"],
    },
    ThemeMetaEntry {
        id: "sakura",
        label: "Hoa Anh Đào Mùa Xuân",
        short_label: "Hoa Anh Đào",
        description: "Hồng phấn thanh tao của sắc hoa anh đào đầu xuân",
        category: "seasonal",
        free: false,
        coin_price: 300,
        is_dark: false,
        swatches: ["#FFF5F8", "#DB2777", "#F472B6"],
    },
];

pub fn find_canonical_theme(id: &str) -> Option<&'static ThemeMetaEntry> {
    THEME_CATALOG.iter().find(|t| t.id == id)
}

pub fn is_canonical_theme_id(id: &str) -> bool {
    find_canonical_theme(id).is_some()
}

pub fn is_free_theme_id(id: &str) -> bool {
    find_canonical_theme(id).map(|t| t.free).unwrap_or(false)
}

pub fn is_dark_canonical_theme(id: &str) -> bool {
    find_canonical_theme(id).map(|t| t.is_dark).unwrap_or(false)
}

pub fn normalize_theme_key(id: &str) -> &str {
    id.strip_prefix("theme:").unwrap_or(id)
}

pub fn is_phase2_theme_id(id: &str) -> bool {
    if id.is_empty() {
        return false;
    }
    let bare = normalize_theme_key(id);
    bare.starts_with("theme_p2_") || bare.contains("_p2_")
}

pub fn theme_catalog_json_impl() -> String {
    serde_json::to_string(&THEME_CATALOG).unwrap_or_else(|_| "[]".to_string())
}

pub fn compute_effect_budget(mode: &str, reduced_motion: bool) -> EffectBudget {
    let clean = mode.trim();
    if clean == "eco" {
        return EffectBudget {
            max_particles: 0,
            enable_3d: false,
            enable_heavy_shaders: false,
            target_fps: 30,
        };
    }
    if reduced_motion {
        return EffectBudget {
            max_particles: 0,
            enable_3d: clean == "high",
            enable_heavy_shaders: false,
            target_fps: 30,
        };
    }
    if clean == "high" {
        return EffectBudget {
            max_particles: 640,
            enable_3d: true,
            enable_heavy_shaders: true,
            target_fps: 60,
        };
    }
    EffectBudget {
        max_particles: 240,
        enable_3d: true,
        enable_heavy_shaders: false,
        target_fps: 60,
    }
}

pub fn compute_effect_budget_json_impl(mode: &str, reduced_motion: bool) -> String {
    let budget = compute_effect_budget(mode, reduced_motion);
    serde_json::to_string(&budget).unwrap_or_else(|_| {
        json!({
            "maxParticles": 240,
            "enable3D": true,
            "enableHeavyShaders": false,
            "targetFps": 60
        })
        .to_string()
    })
}

pub fn resolve_canonical_theme_id_impl(
    theme: &str,
    festive_variant: &str,
    is_p2_dark: bool,
) -> String {
    let trimmed = theme.trim();
    if trimmed == "festive" {
        return if festive_variant.trim() == "xmas" {
            "xmas".to_string()
        } else {
            "tet".to_string()
        };
    }
    if !trimmed.is_empty() {
        let bare = normalize_theme_key(trimmed);
        if is_canonical_theme_id(bare) {
            return bare.to_string();
        }
        if is_phase2_theme_id(bare) {
            return if is_p2_dark {
                "dark".to_string()
            } else {
                "light".to_string()
            };
        }
    }
    "light".to_string()
}

pub fn is_theme_dark(canonical_id: &str, high_contrast_dark: bool) -> bool {
    if canonical_id == "high-contrast" {
        return high_contrast_dark;
    }
    is_dark_canonical_theme(canonical_id)
}

fn px_to_font_scale(px: f64) -> &'static str {
    if px <= 15.0 {
        "sm"
    } else if px <= 17.0 {
        "md"
    } else if px <= 19.0 {
        "lg"
    } else {
        "xl"
    }
}

fn scale_to_px(scale: &str) -> u32 {
    match scale {
        "sm" => 15,
        "md" => 16,
        "lg" => 18,
        "xl" => 20,
        _ => 16,
    }
}

fn is_valid_font_family(f: &str) -> bool {
    matches!(f, "inter" | "lexend" | "serif" | "mono")
}

pub fn normalize_theme_settings_value(raw: &Value) -> NormalizedAppearanceSettings {
    let obj = raw.as_object();

    let raw_theme = obj
        .and_then(|o| o.get("theme"))
        .and_then(Value::as_str)
        .map(str::trim);
    let raw_festive = obj
        .and_then(|o| o.get("festiveVariant"))
        .and_then(Value::as_str)
        .map(str::trim);
    let raw_theme_pack = obj
        .and_then(|o| o.get("themePack"))
        .and_then(Value::as_str)
        .map(str::trim);
    let raw_color_mode = obj
        .and_then(|o| o.get("colorMode"))
        .and_then(Value::as_str)
        .map(str::trim);
    let raw_custom_theme = obj
        .and_then(|o| o.get("customThemeId"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let system_prefers_dark = obj
        .and_then(|o| {
            o.get("systemPrefersDark")
                .or_else(|| o.get("_systemPrefersDark"))
        })
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let system_reduce_motion = obj
        .and_then(|o| {
            o.get("systemReduceMotion")
                .or_else(|| o.get("_systemReduceMotion"))
        })
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let inferred_festive_variant = if raw_festive == Some("xmas")
        || raw_theme_pack == Some("xmas")
        || raw_theme == Some("xmas")
    {
        "xmas"
    } else {
        "tet"
    };

    let wants_system = raw_color_mode == Some("system")
        && matches!(raw_theme, None | Some("") | Some("light") | Some("dark"))
        && raw_custom_theme.is_none();

    let canonical_theme: &str = if wants_system {
        if system_prefers_dark {
            "dark"
        } else {
            "light"
        }
    } else if raw_theme == Some("festive") {
        inferred_festive_variant
    } else if let Some(t) = raw_theme.filter(|t| is_canonical_theme_id(t)) {
        t
    } else if let Some(tp) = raw_theme_pack.filter(|&tp| tp == "tet" || tp == "xmas") {
        tp
    } else if raw_color_mode == Some("dark") {
        "dark"
    } else {
        "light"
    };

    let festive_variant = if canonical_theme == "xmas" {
        "xmas"
    } else if canonical_theme == "tet" {
        "tet"
    } else {
        inferred_festive_variant
    };

    let border_radius = match obj
        .and_then(|o| o.get("borderRadius"))
        .and_then(Value::as_str)
    {
        Some("sharp") => "sharp",
        Some("rounded") => "rounded",
        Some("pill") => "pill",
        _ => "rounded",
    };

    let font_scale = match obj
        .and_then(|o| o.get("fontScale"))
        .and_then(Value::as_str)
    {
        Some("sm") => "sm",
        Some("md") => "md",
        Some("lg") => "lg",
        Some("xl") => "xl",
        _ => match obj
            .and_then(|o| o.get("fontSize"))
            .and_then(Value::as_f64)
            .filter(|v| v.is_finite())
        {
            Some(px) => px_to_font_scale(px),
            None => "md",
        },
    };

    let font_family = obj
        .and_then(|o| o.get("fontFamily"))
        .and_then(Value::as_str)
        .filter(|f| is_valid_font_family(f))
        .unwrap_or("inter");

    let low_spec_mode = obj
        .and_then(|o| o.get("lowSpecMode"))
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let reduce_motion = low_spec_mode
        || obj
            .and_then(|o| o.get("reduceMotion"))
            .and_then(Value::as_bool)
            .unwrap_or(system_reduce_motion);

    let high_contrast_dark = obj
        .and_then(|o| o.get("highContrastDark"))
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let show_focus_bar = obj
        .and_then(|o| o.get("showFocusBar"))
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let theme_pack = match canonical_theme {
        "tet" => "tet",
        "xmas" => "xmas",
        _ => "default",
    };

    let dark_active = is_theme_dark(canonical_theme, high_contrast_dark);
    let color_mode = if wants_system {
        "system"
    } else if dark_active {
        "dark"
    } else {
        "light"
    };

    let line_height = match obj
        .and_then(|o| o.get("lineHeight"))
        .and_then(Value::as_str)
    {
        Some("compact") => "compact",
        Some("relaxed") => "relaxed",
        _ => "normal",
    };

    let custom_theme_id = raw_custom_theme
        .filter(|id| is_phase2_theme_id(id))
        .map(|id| {
            if id.starts_with("theme:") {
                id.to_string()
            } else {
                format!("theme:{}", id)
            }
        });

    NormalizedAppearanceSettings {
        theme: canonical_theme.to_string(),
        custom_theme_id,
        festive_variant: festive_variant.to_string(),
        high_contrast_dark,
        border_radius: border_radius.to_string(),
        font_scale: font_scale.to_string(),
        font_family: font_family.to_string(),
        reduce_motion,
        low_spec_mode,
        show_focus_bar,
        color_mode: color_mode.to_string(),
        theme_pack: theme_pack.to_string(),
        font_size: scale_to_px(font_scale),
        line_height: line_height.to_string(),
    }
}

pub fn normalize_theme_settings_json_impl(raw_json: &str) -> String {
    let parsed: Value = serde_json::from_str(raw_json).unwrap_or_else(|_| json!({}));
    let normalized = normalize_theme_settings_value(&parsed);
    serde_json::to_string(&normalized).unwrap_or_else(|_| "{}".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_canonical_20_themes_catalog() {
        assert_eq!(THEME_CATALOG.len(), 20);
        let free_ids: Vec<&str> = THEME_CATALOG
            .iter()
            .filter(|t| t.free)
            .map(|t| t.id)
            .collect();
        assert_eq!(
            free_ids,
            vec!["light", "dark", "paper", "high-contrast", "cattien", "ocean"]
        );

        let parsed: Vec<Value> = serde_json::from_str(&theme_catalog_json_impl()).unwrap();
        assert_eq!(parsed.len(), 20);
        assert_eq!(parsed[5]["id"], "cyberpunk");
        assert_eq!(parsed[5]["coinPrice"], 450);
        assert_eq!(parsed[5]["isDark"], true);
        assert_eq!(parsed[5]["shortLabel"], "Cyberpunk");
        assert_eq!(parsed[15]["id"], "eclipse");
        assert_eq!(parsed[15]["coinPrice"], 600);
        assert_eq!(parsed[19]["id"], "sakura");
    }

    #[test]
    fn verify_effect_budget_modes() {
        let eco: Value =
            serde_json::from_str(&compute_effect_budget_json_impl("eco", false)).unwrap();
        assert_eq!(
            eco,
            json!({
                "maxParticles": 0,
                "enable3D": false,
                "enableHeavyShaders": false,
                "targetFps": 30
            })
        );

        let reduced_high: Value =
            serde_json::from_str(&compute_effect_budget_json_impl("high", true)).unwrap();
        assert_eq!(
            reduced_high,
            json!({
                "maxParticles": 0,
                "enable3D": true,
                "enableHeavyShaders": false,
                "targetFps": 30
            })
        );

        let reduced_bal: Value =
            serde_json::from_str(&compute_effect_budget_json_impl("balanced", true)).unwrap();
        assert_eq!(reduced_bal["enable3D"], false);
        assert_eq!(reduced_bal["targetFps"], 30);

        let high: Value =
            serde_json::from_str(&compute_effect_budget_json_impl("high", false)).unwrap();
        assert_eq!(
            high,
            json!({
                "maxParticles": 640,
                "enable3D": true,
                "enableHeavyShaders": true,
                "targetFps": 60
            })
        );

        let bal: Value =
            serde_json::from_str(&compute_effect_budget_json_impl("balanced", false)).unwrap();
        assert_eq!(
            bal,
            json!({
                "maxParticles": 240,
                "enable3D": true,
                "enableHeavyShaders": false,
                "targetFps": 60
            })
        );
    }

    #[test]
    fn verify_canonical_theme_resolution_and_settings_normalizer() {
        assert_eq!(
            resolve_canonical_theme_id_impl("festive", "xmas", false),
            "xmas"
        );
        assert_eq!(
            resolve_canonical_theme_id_impl("festive", "tet", false),
            "tet"
        );
        assert_eq!(
            resolve_canonical_theme_id_impl("theme:cyberpunk", "tet", false),
            "cyberpunk"
        );
        assert_eq!(
            resolve_canonical_theme_id_impl("theme:theme_p2_ngan_ha_01", "tet", true),
            "dark"
        );
        assert_eq!(
            resolve_canonical_theme_id_impl("theme_p2_anh_dao_06", "tet", false),
            "light"
        );
        assert_eq!(
            resolve_canonical_theme_id_impl("unknown_xyz", "tet", false),
            "light"
        );

        let norm: Value = serde_json::from_str(&normalize_theme_settings_json_impl(
            r#"{"theme":"festive","themePack":"xmas","fontSize":19,"lowSpecMode":true,"customThemeId":"theme_p2_bot_bien_17","borderRadius":"pill","lineHeight":"relaxed"}"#,
        ))
        .unwrap();
        assert_eq!(norm["theme"], "xmas");
        assert_eq!(norm["festiveVariant"], "xmas");
        assert_eq!(norm["themePack"], "xmas");
        assert_eq!(norm["fontScale"], "lg");
        assert_eq!(norm["fontSize"], 18);
        assert_eq!(norm["reduceMotion"], true);
        assert_eq!(norm["lowSpecMode"], true);
        assert_eq!(norm["borderRadius"], "pill");
        assert_eq!(norm["lineHeight"], "relaxed");
        assert_eq!(norm["customThemeId"], "theme:theme_p2_bot_bien_17");
        assert_eq!(norm["colorMode"], "light");

        let broken: Value =
            serde_json::from_str(&normalize_theme_settings_json_impl("{not valid json")).unwrap();
        assert_eq!(broken["theme"], "light");
        assert_eq!(broken["fontSize"], 16);
        assert_eq!(broken["fontFamily"], "inter");
    }
}
