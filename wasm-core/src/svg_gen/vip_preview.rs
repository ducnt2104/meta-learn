//! Procedural VIP Pro Vector SVG Preview Generator (`vip_preview`).
//!
//! Replaces generic single-pentagon icons with 10 visually distinct multi-layered
//! vector compositions scaled by `rarity` and Evolution `tier` (1..=4):
//! 1. `aurora`               — 3-layer Aurora Borealis ribbons + starfield
//! 2. `solar_eclipse`        — Golden solar corona + tilted orbital rings + flare
//! 3. `phoenix`              — Sweeping layered phoenix flame wings + rising embers
//! 4. `neural_constellation` — Luminous constellation nodes + synaptic edges
//! 5. `crystal_prism`        — Multi-faceted refraction diamond + spectral beams
//! 6. `sakura_moon`          — Twilight moonlight halo + branch + drifting petals
//! 7. `cyber_horizon`        — Perspective neon horizon grid + sliced synthwave sun
//! 8. `biolum_ocean`         — Deep ocean caustic waves + bioluminescent dome & bubbles
//! 9. `parchment_seal`       — Classic academic royal wax seal + calligraphy flourish
//! 10. `zen_balance`         — Minimalist Zen enso arc + ripple rings + balanced stones
//!
//! Zero technical strings ("Canvas 2D", "Mô hình 3D", "WebGL2", "WASM") appear anywhere.

use crate::codec::fold_vietnamese;
use crate::svg_gen::{fnv1a_abs, style_palette_hex};
use std::fmt::Write;

pub const VIP_PRESET_NAMES: [&str; 10] = [
    "aurora",
    "solar_eclipse",
    "phoenix",
    "neural_constellation",
    "crystal_prism",
    "sakura_moon",
    "cyber_horizon",
    "biolum_ocean",
    "parchment_seal",
    "zen_balance",
];

/// Deterministically resolves one of the 10 rich procedural VIP visual presets.
pub fn resolve_vip_fx_preset(item_id: &str, category: &str, style: &str) -> &'static str {
    let combined = fold_vietnamese(&format!("{item_id} {style} {category}"));

    if combined.contains("aurora") || combined.contains("cuc quang") || combined.contains("bac au")
    {
        return "aurora";
    }
    if combined.contains("eclipse")
        || combined.contains("nhat thuc")
        || combined.contains("solar")
        || combined.contains("thai duong")
        || combined.contains("mat troi")
        || combined.contains("diamond_crown")
        || combined.contains("hoang kim")
    {
        return "solar_eclipse";
    }
    if combined.contains("phoenix")
        || combined.contains("phuong hoang")
        || combined.contains("lo ren")
        || combined.contains("hoa diem")
        || style.eq_ignore_ascii_case("fire")
    {
        return "phoenix";
    }
    if combined.contains("neural")
        || combined.contains("tinh van")
        || combined.contains("nebula")
        || combined.contains("ngan ha")
        || combined.contains("vu tru")
        || combined.contains("thien ha")
        || combined.contains("costudy")
        || style.eq_ignore_ascii_case("galaxy")
    {
        return "neural_constellation";
    }
    if combined.contains("prism")
        || combined.contains("crystal")
        || combined.contains("lang kinh")
        || combined.contains("pha le")
        || combined.contains("kim cuong")
        || combined.contains("bang tuyet")
        || combined.contains("stone_")
        || style.eq_ignore_ascii_case("crystal")
    {
        return "crystal_prism";
    }
    if combined.contains("sakura")
        || combined.contains("anh dao")
        || combined.contains("hoa sen")
        || combined.contains("mua xuan")
        || style.eq_ignore_ascii_case("anime")
    {
        return "sakura_moon";
    }
    if combined.contains("cyber")
        || combined.contains("neon")
        || combined.contains("synth")
        || combined.contains("laser")
        || combined.contains("glitch")
        || combined.contains("arcade")
        || style.eq_ignore_ascii_case("cyberpunk")
        || style.eq_ignore_ascii_case("retro")
    {
        return "cyber_horizon";
    }
    if combined.contains("ocean")
        || combined.contains("biolum")
        || combined.contains("dai duong")
        || combined.contains("song bien")
        || combined.contains("vuc tham")
        || combined.contains("sua phat quang")
        || style.eq_ignore_ascii_case("ocean")
    {
        return "biolum_ocean";
    }
    if combined.contains("classic")
        || combined.contains("paper")
        || combined.contains("muc tau")
        || combined.contains("thu vien")
        || combined.contains("co dien")
        || combined.contains("streak_shield")
        || combined.contains("hoang gia")
        || style.eq_ignore_ascii_case("classic")
    {
        return "parchment_seal";
    }
    if combined.contains("minimal")
        || combined.contains("zen")
        || combined.contains("toi gian")
        || combined.contains("ngoc trai")
        || combined.contains("thao nguyen")
        || combined.contains("cat tien")
        || style.eq_ignore_ascii_case("minimal")
        || style.eq_ignore_ascii_case("nature")
    {
        return "zen_balance";
    }

    let h = fnv1a_abs(item_id);
    VIP_PRESET_NAMES[h % VIP_PRESET_NAMES.len()]
}

fn sanitize_hex(raw: &str, fallback: &str) -> String {
    let t = raw.trim();
    if let Some(hex) = t.strip_prefix('#') {
        if (hex.len() == 3 || hex.len() == 6 || hex.len() == 8)
            && hex.bytes().all(|b| b.is_ascii_hexdigit())
        {
            return format!("#{hex}");
        }
    }
    fallback.to_string()
}

fn parse_colors_json(colors_json: &str, style: &str) -> [String; 3] {
    let fb = style_palette_hex(style);
    if let Ok(arr) = serde_json::from_str::<Vec<String>>(colors_json) {
        if !arr.is_empty() {
            let c0 = sanitize_hex(&arr[0], fb[0]);
            let c1 = sanitize_hex(arr.get(1).map(String::as_str).unwrap_or(fb[1]), fb[1]);
            let c2 = sanitize_hex(arr.get(2).map(String::as_str).unwrap_or(fb[2]), fb[2]);
            return [c0, c1, c2];
        }
    }
    // Also support comma-separated fallback `"#a,#b,#c"`
    let parts: Vec<&str> = colors_json
        .split(',')
        .map(str::trim)
        .filter(|s| s.starts_with('#'))
        .collect();
    if !parts.is_empty() {
        let c0 = sanitize_hex(parts[0], fb[0]);
        let c1 = sanitize_hex(parts.get(1).copied().unwrap_or(fb[1]), fb[1]);
        let c2 = sanitize_hex(parts.get(2).copied().unwrap_or(fb[2]), fb[2]);
        return [c0, c1, c2];
    }
    [fb[0].to_string(), fb[1].to_string(), fb[2].to_string()]
}

/// Generates a rich procedural VIP SVG artwork (`viewBox="0 0 160 120"`) tailored to
/// `item_id`, `category`, `style`, `rarity`, `tier` (1..=4), and `colors_json`.
pub fn shop_vip_preview_svg_wasm_impl(
    item_id: &str,
    category: &str,
    style: &str,
    rarity: &str,
    tier: u8,
    colors_json: &str,
) -> String {
    let preset = resolve_vip_fx_preset(item_id, category, style);
    let [c0, c1, c2] = parse_colors_json(colors_json, style);
    let tier_clamped = tier.clamp(1, 4);
    let rarity_norm = rarity.trim().to_ascii_lowercase();
    let h = fnv1a_abs(&format!("{item_id}:{category}:{preset}:{tier_clamped}"));
    let uid = format!("vip{:06x}", h & 0xFF_FFFF);

    let (rarity_accent, border_opacity) = match rarity_norm.as_str() {
        "mythic" | "unique" => ("#FDE047", "0.92"),
        "legendary" => ("#F59E0B", "0.84"),
        "epic" => ("#C084FC", "0.74"),
        "rare" => ("#38BDF8", "0.62"),
        _ => ("#94A3B8", "0.42"),
    };

    let mut svg = String::with_capacity(3200);
    let _ = write!(
        svg,
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" width="160" height="120" role="img" aria-label="Xem trước vật phẩm" data-preset="{preset}" data-tier="{tier_clamped}"><defs>"##
    );

    // Core gradients + metallic tier & holographic crown gradients
    let _ = write!(
        svg,
        r##"<linearGradient id="{uid}_bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="{c0}"/><stop offset="58%" stop-color="{c1}" stop-opacity="0.82"/><stop offset="100%" stop-color="#090D1F"/></linearGradient>"##
    );
    let _ = write!(
        svg,
        r##"<linearGradient id="{uid}_accent" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="{c1}"/><stop offset="50%" stop-color="{c2}"/><stop offset="100%" stop-color="#FFFFFF"/></linearGradient>"##
    );
    let _ = write!(
        svg,
        r##"<radialGradient id="{uid}_glow" cx="50%" cy="48%" r="52%"><stop offset="0%" stop-color="{c2}" stop-opacity="0.72"/><stop offset="55%" stop-color="{c1}" stop-opacity="0.28"/><stop offset="100%" stop-color="{c0}" stop-opacity="0"/></radialGradient>"##
    );
    let _ = write!(
        svg,
        r##"<linearGradient id="{uid}_gold" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="45%" stop-color="#F59E0B"/><stop offset="75%" stop-color="#FFFBEB"/><stop offset="100%" stop-color="#D97706"/></linearGradient>"##
    );
    let _ = write!(
        svg,
        r##"<clipPath id="{uid}_clip"><rect x="4" y="4" width="152" height="112" rx="14"/></clipPath></defs>"##
    );

    // Clipped inner artwork canvas
    let _ = write!(
        svg,
        r##"<g clip-path="url(#{uid}_clip)"><rect x="4" y="4" width="152" height="112" rx="14" fill="url(#{uid}_bg)"/><ellipse cx="80" cy="58" rx="68" ry="48" fill="url(#{uid}_glow)"/>"##
    );

    // 10 Visually Distinct Procedural Compositions
    match preset {
        "aurora" => {
            // 3-layer Aurora ribbons + starfield + silhouette peaks
            let _ = write!(
                svg,
                r##"<path d="M4,66 C34,26 62,84 96,42 C122,12 142,50 156,34 L156,74 C128,92 98,54 68,86 C42,102 22,82 4,94 Z" fill="{c2}" fill-opacity="0.34"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M4,54 C40,14 74,70 112,26 C132,8 146,32 156,22 L156,56 C126,68 94,38 62,68 C36,88 18,64 4,76 Z" fill="url(#{uid}_accent)" fill-opacity="0.48"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M8,40 C48,66 84,18 122,46 C138,58 148,40 156,44" fill="none" stroke="#FFFFFF" stroke-opacity="0.58" stroke-width="1.6"/>"##
            );
            let _ = write!(
                svg,
                r##"<polygon points="4,116 34,82 62,102 98,74 130,96 156,80 156,116" fill="#060B19" fill-opacity="0.62"/>"##
            );
            for (sx, sy, sr) in [(26, 22, 1.8), (52, 18, 1.3), (84, 24, 2.0), (118, 16, 1.5), (140, 28, 1.4), (66, 36, 1.2)] {
                let _ = write!(
                    svg,
                    r##"<circle cx="{sx}" cy="{sy}" r="{sr}" fill="#FFFFFF" fill-opacity="0.88"/>"##
                );
            }
        }
        "solar_eclipse" => {
            // Golden solar corona + concentric tilted orbital rings + occluded dark sun + diamond flare
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="60" r="34" fill="{c2}" fill-opacity="0.22"/><circle cx="80" cy="60" r="25" fill="none" stroke="url(#{uid}_gold)" stroke-width="3.2" stroke-opacity="0.92"/>"##
            );
            let _ = write!(
                svg,
                r##"<ellipse cx="80" cy="60" rx="60" ry="19" fill="none" stroke="{c2}" stroke-width="1.6" stroke-opacity="0.72" transform="rotate(-18 80 60)"/>"##
            );
            let _ = write!(
                svg,
                r##"<ellipse cx="80" cy="60" rx="54" ry="16" fill="none" stroke="#FEF08A" stroke-width="1.2" stroke-opacity="0.55" transform="rotate(22 80 60)"/>"##
            );
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="60" r="21" fill="#080A14" stroke="#FEF08A" stroke-width="1.2"/>"##
            );
            // Diamond-ring coronal flare at top-right rim
            let _ = write!(
                svg,
                r##"<polygon points="97,36 100,43 107,46 100,49 97,56 94,49 87,46 94,43" fill="#FFFFFF" fill-opacity="0.95"/>"##
            );
            let _ = write!(
                svg,
                r##"<circle cx="32" cy="76" r="3.2" fill="{c2}"/><circle cx="132" cy="48" r="2.6" fill="#FEF08A"/>"##
            );
        }
        "phoenix" => {
            // Symmetrical layered phoenix flame wings + central radiant crest + rising embers
            let _ = write!(
                svg,
                r##"<path d="M80,74 C56,64 32,46 16,24 C26,48 34,64 52,74 C32,74 22,68 12,56 C24,78 44,92 80,88 C116,92 136,78 148,56 C138,68 128,74 108,74 C126,64 134,48 144,24 C128,46 104,64 80,74 Z" fill="url(#{uid}_accent)" fill-opacity="0.88"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M80,68 C62,56 46,42 36,24 C48,46 58,58 80,62 C102,58 112,46 124,24 C114,42 98,56 80,68 Z" fill="#FEF08A" fill-opacity="0.72"/>"##
            );
            let _ = write!(
                svg,
                r##"<polygon points="80,22 92,54 80,96 68,54" fill="url(#{uid}_gold)" stroke="#FFFFFF" stroke-width="1" stroke-opacity="0.65"/>"##
            );
            for (ex, ey, er) in [(34, 24, 2.0), (48, 34, 1.5), (112, 32, 1.7), (126, 22, 2.1), (66, 20, 1.4), (96, 18, 1.6), (80, 104, 1.8)] {
                let _ = write!(
                    svg,
                    r##"<circle cx="{ex}" cy="{ey}" r="{er}" fill="#FEF08A" fill-opacity="0.9"/>"##
                );
            }
        }
        "neural_constellation" => {
            // Geometric constellation mesh nodes + luminous edges + pulsing hub rings
            let nodes: [(i32, i32, f32); 9] = [
                (28, 34, 3.0),
                (56, 24, 3.8),
                (94, 22, 3.2),
                (132, 36, 3.4),
                (44, 68, 3.6),
                (80, 58, 5.2),
                (118, 66, 3.6),
                (62, 94, 3.0),
                (106, 92, 3.2),
            ];
            let edges: [(usize, usize); 13] = [
                (0, 1), (1, 2), (2, 3), (0, 4), (1, 5), (2, 5), (3, 6),
                (4, 5), (5, 6), (4, 7), (5, 7), (5, 8), (6, 8),
            ];
            for (a, b) in edges {
                let (x1, y1, _) = nodes[a];
                let (x2, y2, _) = nodes[b];
                let _ = write!(
                    svg,
                    r##"<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c2}" stroke-opacity="0.62" stroke-width="1.35"/>"##
                );
            }
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="58" r="15" fill="none" stroke="{c2}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="3 3"/>"##
            );
            for (nx, ny, nr) in nodes {
                let _ = write!(
                    svg,
                    r##"<circle cx="{nx}" cy="{ny}" r="{nr}" fill="#FFFFFF" stroke="{c1}" stroke-width="1.4"/>"##
                );
            }
        }
        "crystal_prism" => {
            // Multi-faceted crystalline prism + rainbow dispersion beams + specular facets
            let _ = write!(
                svg,
                r##"<line x1="12" y1="68" x2="62" y2="56" stroke="#FFFFFF" stroke-opacity="0.82" stroke-width="2.2"/>"##
            );
            for (ry, col) in [(36, "#F43F5E"), (48, "#FACC15"), (60, "#10B981"), (72, "#38BDF8"), (84, "#A855F7")] {
                let _ = write!(
                    svg,
                    r##"<line x1="98" y1="58" x2="148" y2="{ry}" stroke="{col}" stroke-opacity="0.72" stroke-width="2.0"/>"##
                );
            }
            let _ = write!(
                svg,
                r##"<polygon points="80,16 112,56 80,104 48,56" fill="url(#{uid}_accent)" stroke="#FFFFFF" stroke-width="1.5" stroke-opacity="0.85"/>"##
            );
            let _ = write!(
                svg,
                r##"<polygon points="80,16 96,56 80,104 64,56" fill="#FFFFFF" fill-opacity="0.28"/>"##
            );
            let _ = write!(
                svg,
                r##"<polygon points="80,16 112,56 80,56" fill="#FFFFFF" fill-opacity="0.22"/><polygon points="48,56 80,56 80,104" fill="#090D1F" fill-opacity="0.24"/>"##
            );
        }
        "sakura_moon" => {
            // Glowing moon halo + calligraphic blossom branch + 8 drifting sakura petals
            let _ = write!(
                svg,
                r##"<circle cx="114" cy="36" r="22" fill="#FFF1F2" fill-opacity="0.18"/><circle cx="114" cy="36" r="15" fill="#FFFBEB" fill-opacity="0.92"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M6,96 C34,76 58,56 96,48 C110,45 122,48 134,42" fill="none" stroke="#3B0764" stroke-width="3.2" stroke-linecap="round"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M52,66 C64,54 74,40 82,26" fill="none" stroke="#3B0764" stroke-width="2.0" stroke-linecap="round"/>"##
            );
            for (px, py, rot, sc) in [
                (38, 42, -25, 1.0), (62, 34, 18, 0.9), (82, 52, 42, 1.1), (104, 68, -14, 0.95),
                (44, 78, 30, 0.85), (126, 84, -36, 1.0), (74, 88, 12, 0.9), (26, 62, 55, 0.8),
            ] {
                let _ = write!(
                    svg,
                    r##"<path d="M0,-6 C4,-4 5,2 0,6 C-5,2 -4,-4 0,-6 Z" fill="#F9A8D4" stroke="#FFFFFF" stroke-width="0.6" transform="translate({px},{py}) rotate({rot}) scale({sc})"/>"##
                );
            }
        }
        "cyber_horizon" => {
            // Perspective neon grid + segmented synthwave sun + twin skyline towers
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="54" r="26" fill="url(#{uid}_accent)"/>"##
            );
            for sy in [50, 56, 62, 68, 74] {
                let _ = write!(
                    svg,
                    r##"<rect x="50" y="{sy}" width="60" height="2.4" fill="{c0}"/>"##
                );
            }
            // Horizon line + perspective rays
            let _ = write!(
                svg,
                r##"<line x1="4" y1="74" x2="156" y2="74" stroke="{c2}" stroke-width="1.8"/>"##
            );
            for hy in [82, 91, 102, 113] {
                let _ = write!(
                    svg,
                    r##"<line x1="4" y1="{hy}" x2="156" y2="{hy}" stroke="{c2}" stroke-opacity="0.52" stroke-width="1.1"/>"##
                );
            }
            for bx in [10, 34, 58, 80, 102, 126, 150] {
                let tx = 80 + (bx - 80) / 3;
                let _ = write!(
                    svg,
                    r##"<line x1="{tx}" y1="74" x2="{bx}" y2="116" stroke="{c1}" stroke-opacity="0.65" stroke-width="1.1"/>"##
                );
            }
            // Neon geometric skyline
            let _ = write!(
                svg,
                r##"<polygon points="10,74 10,48 24,48 24,74" fill="#090D1F" stroke="{c2}" stroke-width="1"/><polygon points="134,74 134,42 148,42 148,74" fill="#090D1F" stroke="{c1}" stroke-width="1"/>"##
            );
        }
        "biolum_ocean" => {
            // Layered caustic ocean waves + glowing jellyfish dome & trailing tendrils + bubbles
            let _ = write!(
                svg,
                r##"<path d="M4,86 C36,72 64,98 96,82 C122,70 140,86 156,78 L156,116 L4,116 Z" fill="{c1}" fill-opacity="0.34"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M4,96 C42,84 72,108 110,92 C132,84 146,96 156,90 L156,116 L4,116 Z" fill="{c2}" fill-opacity="0.42"/>"##
            );
            // Bioluminescent jellyfish dome
            let _ = write!(
                svg,
                r##"<path d="M56,56 C56,34 104,34 104,56 C94,61 66,61 56,56 Z" fill="url(#{uid}_accent)" fill-opacity="0.88" stroke="#FFFFFF" stroke-width="1.1" stroke-opacity="0.7"/>"##
            );
            for (tx, cx1) in [(66, 62), (74, 78), (82, 78), (90, 94)] {
                let _ = write!(
                    svg,
                    r##"<path d="M{tx},58 Q{cx1},76 {tx},94" fill="none" stroke="{c2}" stroke-width="1.5" stroke-opacity="0.8"/>"##
                );
            }
            for (bx, by, br) in [(32, 42, 3.2), (42, 66, 2.0), (124, 38, 3.6), (132, 62, 2.2), (116, 78, 1.8)] {
                let _ = write!(
                    svg,
                    r##"<circle cx="{bx}" cy="{by}" r="{br}" fill="none" stroke="#FFFFFF" stroke-opacity="0.72" stroke-width="1.1"/>"##
                );
            }
        }
        "parchment_seal" => {
            // Academic royal parchment scroll motif + scalloped wax seal + laurel flourishes
            let _ = write!(
                svg,
                r##"<rect x="18" y="16" width="124" height="88" rx="8" fill="#FFFBEB" fill-opacity="0.12" stroke="url(#{uid}_gold)" stroke-width="1.4" stroke-opacity="0.75"/>"##
            );
            // Symmetrical laurel flourishes
            let _ = write!(
                svg,
                r##"<path d="M44,86 C28,72 28,44 46,30" fill="none" stroke="url(#{uid}_gold)" stroke-width="2.2" stroke-linecap="round"/><path d="M116,86 C132,72 132,44 114,30" fill="none" stroke="url(#{uid}_gold)" stroke-width="2.2" stroke-linecap="round"/>"##
            );
            // Royal seal starburst polygon + inner emblem
            let _ = write!(
                svg,
                r##"<polygon points="80,26 88,36 101,34 103,47 114,55 107,66 111,79 98,83 92,94 80,89 68,94 62,83 49,79 53,66 46,55 57,47 59,34 72,36" fill="url(#{uid}_accent)" stroke="#FEF08A" stroke-width="1.3"/>"##
            );
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="60" r="18" fill="#0F172A" fill-opacity="0.45" stroke="#FEF08A" stroke-width="1.2"/><polygon points="80,47 84,56 93,56 86,62 88,71 80,66 72,71 74,62 67,56 76,56" fill="#FEF08A"/>"##
            );
        }
        _ => {
            // "zen_balance": Minimalist Zen Enso brush circle + concentric ripples + balanced geometric cairn
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="60" r="42" fill="none" stroke="{c2}" stroke-opacity="0.24" stroke-width="1.2"/><circle cx="80" cy="60" r="32" fill="none" stroke="{c1}" stroke-opacity="0.34" stroke-width="1.2"/>"##
            );
            let _ = write!(
                svg,
                r##"<path d="M56,30 A34,34 0 1,1 46,66" fill="none" stroke="url(#{uid}_accent)" stroke-width="4.2" stroke-linecap="round"/>"##
            );
            // Balanced zen stones
            let _ = write!(
                svg,
                r##"<ellipse cx="80" cy="84" rx="22" ry="8" fill="{c1}" fill-opacity="0.88" stroke="#FFFFFF" stroke-opacity="0.35"/><ellipse cx="80" cy="70" rx="15" ry="6.5" fill="{c2}" fill-opacity="0.9"/><ellipse cx="80" cy="58" rx="9" ry="5" fill="#FFFFFF" fill-opacity="0.85"/><circle cx="80" cy="46" r="3.4" fill="url(#{uid}_gold)"/>"##
            );
        }
    }

    // Category-specific subtle silhouette motif overlay (keeps each shop section visually legible)
    match category {
        "bgm_packs" | "sound_packs" => {
            for (i, bh) in [12, 22, 30, 18, 26, 14].iter().enumerate() {
                let bx = 52 + i * 10;
                let by = 104 - bh;
                let _ = write!(
                    svg,
                    r##"<rect x="{bx}" y="{by}" width="5" height="{bh}" rx="2.5" fill="#FFFFFF" fill-opacity="0.72"/>"##
                );
            }
        }
        "avatar_frames" => {
            let _ = write!(
                svg,
                r##"<circle cx="80" cy="60" r="34" fill="none" stroke="url(#{uid}_accent)" stroke-width="3.6" stroke-dasharray="10 4"/>"##
            );
        }
        "upgrade_stones" => {
            let _ = write!(
                svg,
                r##"<polygon points="80,26 98,52 90,90 70,90 62,52" fill="url(#{uid}_gold)" fill-opacity="0.42" stroke="#FFFFFF" stroke-width="1.4"/>"##
            );
        }
        "study_perks" => {
            let _ = write!(
                svg,
                r##"<path d="M80,24 L106,36 L102,68 C99,84 89,94 80,98 C71,94 61,84 58,68 L54,36 Z" fill="none" stroke="#FEF08A" stroke-width="2.2" stroke-opacity="0.86"/>"##
            );
        }
        _ => {}
    }

    svg.push_str("</g>");

    // Base rarity border frame
    let _ = write!(
        svg,
        r##"<rect x="4" y="4" width="152" height="112" rx="14" fill="none" stroke="{rarity_accent}" stroke-opacity="{border_opacity}" stroke-width="2"/>"##
    );

    // Evolution Tier 2+: Metallic shimmer inner frame + diamond corner studs
    if tier_clamped >= 2 {
        let _ = write!(
            svg,
            r##"<rect x="7" y="7" width="146" height="106" rx="11" fill="none" stroke="url(#{uid}_gold)" stroke-width="1.6" stroke-opacity="0.9"/>"##
        );
        for (dx, dy) in [(12, 12), (148, 12), (12, 108), (148, 108)] {
            let _ = write!(
                svg,
                r##"<polygon points="{dx},{t} {r},{dy} {dx},{b} {l},{dy}" fill="#FEF08A"/>"##,
                t = dy - 3,
                b = dy + 3,
                l = dx - 3,
                r = dx + 3
            );
        }
    }

    // Evolution Tier 3+: Interactive VIP orbital halo + 6 sparkling star particles
    if tier_clamped >= 3 {
        let _ = write!(
            svg,
            r##"<ellipse cx="80" cy="60" rx="68" ry="44" fill="none" stroke="{c2}" stroke-opacity="0.65" stroke-width="1.2" stroke-dasharray="6 5"/>"##
        );
        for (sx, sy) in [(22, 32), (138, 30), (20, 86), (140, 88), (80, 14), (80, 106)] {
            let _ = write!(
                svg,
                r##"<polygon points="{sx},{t} {rx},{sy} {sx},{b} {lx},{sy}" fill="#FFFFFF" fill-opacity="0.95"/>"##,
                t = sy - 4,
                b = sy + 4,
                lx = sx - 4,
                rx = sx + 4
            );
        }
    }

    // Evolution Tier 4: Supreme multi-layer crown aura + prismatic top crest
    if tier_clamped >= 4 {
        let _ = write!(
            svg,
            r##"<rect x="2" y="2" width="156" height="116" rx="16" fill="none" stroke="url(#{uid}_gold)" stroke-width="2.2" stroke-opacity="0.95"/>"##
        );
        // Supreme Crown emblem at top center
        let _ = write!(
            svg,
            r##"<polygon points="66,18 71,8 77,14 80,5 83,14 89,8 94,18" fill="url(#{uid}_gold)" stroke="#FFFFFF" stroke-width="1"/>"##
        );
        let _ = write!(
            svg,
            r##"<circle cx="80" cy="5" r="2.2" fill="#FFFFFF"/><circle cx="71" cy="8" r="1.6" fill="#38BDF8"/><circle cx="89" cy="8" r="1.6" fill="#EC4899"/>"##
        );
    }

    svg.push_str("</svg>");
    svg
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn ten_distinct_vip_svg_presets_scale_by_tier_and_have_zero_jargon() {
        let mut unique_svgs = HashSet::new();
        for (idx, preset) in VIP_PRESET_NAMES.iter().enumerate() {
            let id = format!("vip_item_{preset}_{idx}");
            let svg1 = shop_vip_preview_svg_wasm_impl(&id, "themes", preset, "epic", 1, r##"["#1E1B4B","#7C3AED","#22D3EE"]"##);
            let svg4 = shop_vip_preview_svg_wasm_impl(&id, "themes", preset, "mythic", 4, r##"["#1E1B4B","#7C3AED","#22D3EE"]"##);
            assert!(svg1.starts_with("<svg") && svg1.ends_with("</svg>"));
            assert!(svg4.len() > svg1.len(), "Tier 4 must add richer crown/aura elements for {preset}");
            for bad in ["Canvas 2D", "Mô hình 3D", "WebGL2", "WASM", "FPS", "<script"] {
                assert!(!svg1.contains(bad), "Forbidden token {bad} in {preset} T1");
                assert!(!svg4.contains(bad), "Forbidden token {bad} in {preset} T4");
            }
            unique_svgs.insert(svg1);
        }
        assert_eq!(unique_svgs.len(), 10);
    }
}
