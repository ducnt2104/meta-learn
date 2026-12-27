//! Procedural Vector Badge & 4-Stage Study Pet SVG Generators (`badge_pet.rs`).

use super::{
    escape_xml, fnv1a_abs, resolve_p2_meta, sanitize_uid, svg_catalog, BadgeSpec, PetSpec,
};
use crate::shop::catalog_v3::resolve_pet_stage;
use serde::Serialize;

const P2_BADGE_SHAPES: [&str; 10] = [
    "shield", "crown", "crystal", "hex", "star", "laurel", "orb", "crest", "diamond", "octagon",
];

const P2_BADGE_GLYPHS: [&str; 18] = [
    "spark", "bolt", "flame", "crown", "book", "star", "atom", "trophy", "diamond", "planet",
    "prism", "lotus", "phoenix", "dragon", "infinity", "compass", "sword", "heart",
];

fn resolve_badge_spec(badge_id: &str) -> BadgeSpec {
    let trimmed = badge_id.trim();
    let reg = svg_catalog();
    if let Some(b) = reg.badges.get(trimmed) {
        return b.clone();
    }
    if trimmed.contains("_p2_") {
        let meta = resolve_p2_meta(trimmed);
        let [c0, c1, c2] = meta.colors;
        let h = fnv1a_abs(trimmed);
        return BadgeSpec {
            name: meta.name,
            shape: P2_BADGE_SHAPES[h % P2_BADGE_SHAPES.len()].to_string(),
            glyph: P2_BADGE_GLYPHS[h % P2_BADGE_GLYPHS.len()].to_string(),
            primary: c0,
            secondary: c1,
            accent: c2,
            shimmer: matches!(meta.rarity.as_str(), "epic" | "legendary" | "mythic"),
        };
    }
    reg.default_badge.clone()
}

fn render_badge_shell(shape: &str, grad_id: &str, border: &str) -> String {
    match shape {
        "shield" => format!(
            r##"<path d="M50 8 L86 20 V48 C86 71 70 86 50 94 C30 86 14 71 14 48 V20 Z" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        "crown" => format!(
            r##"<path d="M14 76 L10 30 L32 46 L50 16 L68 46 L90 30 L86 76 Z" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        "crystal" => format!(
            r##"<polygon points="50,6 84,34 72,92 28,92 16,34" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        "hex" => format!(
            r##"<polygon points="50,7 88,28.5 88,71.5 50,93 12,71.5 12,28.5" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        "octagon" => format!(
            r##"<polygon points="33,8 67,8 92,33 92,67 67,92 33,92 8,67 8,33" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        "diamond" => format!(
            r##"<polygon points="50,6 92,50 50,94 8,50" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        "star" => format!(
            r##"<polygon points="50,6 63,34 94,38 71,60 77,91 50,76 23,91 29,60 6,38 37,34" fill="url(#{grad_id})" stroke="{border}" stroke-width="3.5" stroke-linejoin="round"/>"##
        ),
        "laurel" => format!(
            r##"<g><circle cx="50" cy="50" r="36" fill="url(#{grad_id})" stroke="{border}" stroke-width="3.5"/><path d="M20 76 C8 60 10 32 26 20" fill="none" stroke="{border}" stroke-width="5" stroke-linecap="round"/><path d="M80 76 C92 60 90 32 74 20" fill="none" stroke="{border}" stroke-width="5" stroke-linecap="round"/></g>"##
        ),
        "medal" => format!(
            r##"<g><path d="M32 6 L46 32 H34 L22 6 Z" fill="{border}"/><path d="M68 6 L54 32 H66 L78 6 Z" fill="{border}"/><circle cx="50" cy="58" r="33" fill="url(#{grad_id})" stroke="{border}" stroke-width="4"/></g>"##
        ),
        "ribbon" => format!(
            r##"<g><polygon points="28,62 20,94 38,84 44,94 46,66" fill="{border}"/><polygon points="72,62 80,94 62,84 56,94 54,66" fill="{border}"/><circle cx="50" cy="44" r="34" fill="url(#{grad_id})" stroke="{border}" stroke-width="4"/></g>"##
        ),
        "crest" => format!(
            r##"<path d="M20 14 H80 L88 32 L80 70 L50 94 L20 70 L12 32 Z" fill="url(#{grad_id})" stroke="{border}" stroke-width="4" stroke-linejoin="round"/>"##
        ),
        _ => format!(
            r##"<circle cx="50" cy="50" r="41" fill="url(#{grad_id})" stroke="{border}" stroke-width="4"/>"##
        ),
    }
}

fn render_badge_glyph(glyph: &str, accent: &str) -> String {
    match glyph {
        "bolt" => format!(
            r##"<polygon points="54,24 34,54 48,54 44,78 68,46 52,46" fill="{accent}"/>"##
        ),
        "book" => format!(
            r##"<g fill="none" stroke="{accent}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"><path d="M28 34 Q39 30 50 36 Q61 30 72 34 V68 Q61 64 50 70 Q39 64 28 68 Z"/><line x1="50" y1="36" x2="50" y2="70"/></g>"##
        ),
        "flame" => format!(
            r##"<path d="M50 24 C63 38 68 50 64 64 C61 73 40 75 36 63 C33 53 40 42 50 24 Z" fill="{accent}"/>"##
        ),
        "crown" => format!(
            r##"<path d="M26 66 L24 38 L38 48 L50 28 L62 48 L76 38 L74 66 Z" fill="{accent}"/>"##
        ),
        "star" => format!(
            r##"<polygon points="50,24 57,41 75,43 61,55 65,73 50,64 35,73 39,55 25,43 43,41" fill="{accent}"/>"##
        ),
        "heart" => format!(
            r##"<path d="M50 73 C50 73 26 57 26 40 C26 31 33 25 41 25 C46 25 50 29 50 33 C50 29 54 25 59 25 C67 25 74 31 74 40 C74 57 50 73 50 73 Z" fill="{accent}"/>"##
        ),
        "atom" => format!(
            r##"<g fill="none" stroke="{accent}" stroke-width="3.2"><ellipse cx="50" cy="50" rx="22" ry="9" transform="rotate(30 50 50)"/><ellipse cx="50" cy="50" rx="22" ry="9" transform="rotate(-30 50 50)"/><circle cx="50" cy="50" r="4.5" fill="{accent}"/></g>"##
        ),
        "feather" => format!(
            r##"<path d="M68 28 C52 30 38 42 32 68 C46 66 64 52 68 28 Z M30 72 L56 44" fill="{accent}" stroke="#FFFFFF" stroke-width="1.5"/>"##
        ),
        "compass" => format!(
            r##"<g><circle cx="50" cy="50" r="20" fill="none" stroke="{accent}" stroke-width="3.5"/><polygon points="50,33 56,50 50,67 44,50" fill="{accent}"/></g>"##
        ),
        "diamond" => format!(r##"<polygon points="50,24 72,50 50,76 28,50" fill="{accent}"/>"##),
        "leaf" => format!(
            r##"<path d="M30 68 C30 42 46 28 70 28 C70 54 56 68 30 68 Z" fill="{accent}"/>"##
        ),
        "moon" => format!(
            r##"<path d="M58 28 A22 22 0 1 0 70 64 A16 16 0 1 1 58 28 Z" fill="{accent}"/>"##
        ),
        "sun" => format!(
            r##"<g fill="{accent}" stroke="{accent}" stroke-width="3.5" stroke-linecap="round"><circle cx="50" cy="50" r="11"/><line x1="50" y1="26" x2="50" y2="33"/><line x1="50" y1="67" x2="50" y2="74"/><line x1="26" y1="50" x2="33" y2="50"/><line x1="67" y1="50" x2="74" y2="50"/></g>"##
        ),
        "sword" => format!(
            r##"<g fill="{accent}"><polygon points="50,22 55,58 50,64 45,58"/><rect x="38" y="56" width="24" height="5" rx="2"/><rect x="47.5" y="61" width="5" height="14" rx="2"/></g>"##
        ),
        "owl" => format!(
            r##"<g fill="{accent}"><circle cx="40" cy="46" r="8" fill="none" stroke="{accent}" stroke-width="3.6"/><circle cx="60" cy="46" r="8" fill="none" stroke="{accent}" stroke-width="3.6"/><circle cx="40" cy="46" r="3"/><circle cx="60" cy="46" r="3"/><polygon points="46,56 54,56 50,66"/></g>"##
        ),
        "dragon" => format!(
            r##"<path d="M32 66 C30 46 46 30 68 32 C58 40 58 48 68 54 C54 62 46 72 32 66 Z" fill="{accent}"/>"##
        ),
        "infinity" => format!(
            r##"<path d="M34 50 C34 41 44 41 50 50 C56 59 66 59 66 50 C66 41 56 41 50 50 C44 59 34 59 34 50 Z" fill="none" stroke="{accent}" stroke-width="4.5"/>"##
        ),
        "prism" => format!(
            r##"<polygon points="50,26 74,68 26,68" fill="none" stroke="{accent}" stroke-width="4.4" stroke-linejoin="round"/>"##
        ),
        "wave" => format!(
            r##"<path d="M26 54 Q38 38 50 54 T74 54" fill="none" stroke="{accent}" stroke-width="5" stroke-linecap="round"/>"##
        ),
        "gear" => format!(
            r##"<g fill="none" stroke="{accent}" stroke-width="4.5"><circle cx="50" cy="50" r="14" stroke-dasharray="7 5"/><circle cx="50" cy="50" r="6" fill="{accent}"/></g>"##
        ),
        "trophy" => format!(
            r##"<g fill="{accent}"><path d="M34 32 H66 V46 C66 56 59 62 50 62 C41 62 34 56 34 46 Z"/><rect x="46" y="62" width="8" height="9"/><rect x="38" y="71" width="24" height="5" rx="2"/></g>"##
        ),
        "phoenix" => format!(
            r##"<path d="M26 56 Q38 30 50 42 Q62 30 74 56 Q60 52 50 72 Q40 52 26 56 Z" fill="{accent}"/>"##
        ),
        "lotus" => format!(
            r##"<g fill="{accent}"><ellipse cx="50" cy="48" rx="8" ry="18"/><ellipse cx="38" cy="54" rx="7" ry="14" transform="rotate(-28 38 54)" opacity="0.88"/><ellipse cx="62" cy="54" rx="7" ry="14" transform="rotate(28 62 54)" opacity="0.88"/></g>"##
        ),
        "anchor" => format!(
            r##"<g fill="none" stroke="{accent}" stroke-width="4" stroke-linecap="round"><circle cx="50" cy="31" r="5"/><line x1="50" y1="36" x2="50" y2="70"/><path d="M32 58 C34 70 66 70 68 58"/></g>"##
        ),
        "eye" => format!(
            r##"<g><path d="M24 50 Q50 30 76 50 Q50 70 24 50 Z" fill="none" stroke="{accent}" stroke-width="4"/><circle cx="50" cy="50" r="8" fill="{accent}"/></g>"##
        ),
        "music" => format!(
            r##"<g fill="{accent}"><rect x="44" y="30" width="4.5" height="32"/><rect x="60" y="26" width="4.5" height="30"/><polygon points="44,30 64.5,26 64.5,33 44,37"/><circle cx="40" cy="64" r="6"/><circle cx="56" cy="59" r="6"/></g>"##
        ),
        "planet" => format!(
            r##"<g><circle cx="50" cy="50" r="13" fill="{accent}"/><ellipse cx="50" cy="50" rx="25" ry="7" fill="none" stroke="{accent}" stroke-width="3.2" transform="rotate(-22 50 50)"/></g>"##
        ),
        "flask" => format!(
            r##"<path d="M44 28 H56 V42 L68 68 Q69 72 64 72 H36 Q31 72 32 68 L44 42 Z" fill="{accent}"/>"##
        ),
        _ => format!(
            r##"<path d="M50 24 L56 44 L76 50 L56 56 L50 76 L44 56 L24 50 L44 44 Z" fill="{accent}"/>"##
        ),
    }
}

pub fn svg_render_badge_impl(badge_id: &str, size: u32, uid_prefix: &str) -> String {
    let px = size.clamp(12, 512);
    let uid = sanitize_uid(uid_prefix);
    let spec = resolve_badge_spec(badge_id);
    let grad_id = format!("badge-grad-{uid}");
    let shim_id = format!("badge-shim-{uid}");
    let p = escape_xml(&spec.primary);
    let s = escape_xml(&spec.secondary);
    let a = escape_xml(&spec.accent);
    let label = escape_xml(&spec.name);

    let shell = render_badge_shell(&spec.shape, &grad_id, &a);
    let glyph = render_badge_glyph(&spec.glyph, &a);
    let shimmer_defs = if spec.shimmer {
        format!(
            r##"<linearGradient id="{shim_id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.32"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>"##
        )
    } else {
        String::new()
    };
    let shimmer_overlay = if spec.shimmer {
        format!(
            r##"<polygon points="22,12 44,12 78,88 56,88" fill="url(#{shim_id})" opacity="0.7"/>"##
        )
    } else {
        String::new()
    };

    format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="{px}" height="{px}" role="img" aria-label="{label}"><defs><linearGradient id="{grad_id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="{p}"/><stop offset="100%" stop-color="{s}"/></linearGradient>{shimmer_defs}</defs>{shell}{glyph}{shimmer_overlay}</svg>"##
    )
}

/* ============================================================================
   STUDY PET VECTOR RENDERER (10 Species + Phase 2 + 4 Evolution Stages + 5 Moods)
   ============================================================================ */

fn style_to_pet_species(style: &str) -> &'static str {
    match style {
        "galaxy" => "cosmic_spirit",
        "cyberpunk" => "mini_bot",
        "fire" => "phoenix",
        "nature" => "jade_dragon",
        "ocean" => "crystal_turtle",
        "crystal" => "arctic_fox",
        "anime" => "star_unicorn",
        "retro" => "cat",
        "minimal" => "owl",
        _ => "squirrel",
    }
}

fn resolve_pet_spec(pet_id: &str) -> PetSpec {
    let trimmed = pet_id.trim();
    let reg = svg_catalog();
    if let Some(p) = reg.pets.get(trimmed) {
        return p.clone();
    }
    if trimmed.contains("_p2_") {
        let meta = resolve_p2_meta(trimmed);
        let [c0, c1, c2] = meta.colors;
        return PetSpec {
            id: meta.id,
            name: meta.name,
            rarity: meta.rarity,
            species: style_to_pet_species(&meta.style).to_string(),
            primary_color: c0,
            secondary_color: c2,
            accent_color: c1,
            eye_color: "#0F172A".to_string(),
        };
    }
    let low = trimmed.to_ascii_lowercase();
    if matches!(
        low.as_str(),
        "owl"
            | "cat"
            | "mini_bot"
            | "jade_dragon"
            | "phoenix"
            | "squirrel"
            | "arctic_fox"
            | "crystal_turtle"
            | "star_unicorn"
            | "cosmic_spirit"
    ) {
        let mut s = reg.default_pet.clone();
        s.species = low;
        return s;
    }
    reg.default_pet.clone()
}

fn render_pet_eyes(mood: &str, eye_color: &str, accent: &str) -> String {
    match mood {
        "celebrating" | "happy" => format!(
            r##"<g fill="none" stroke="{eye_color}" stroke-width="3.2" stroke-linecap="round"><path d="M44 57 Q49 51 54 57"/><path d="M66 57 Q71 51 76 57"/></g>"##
        ),
        "sleepy" => format!(
            r##"<g fill="none" stroke="{eye_color}" stroke-width="2.8" stroke-linecap="round"><line x1="44" y1="58" x2="53" y2="58"/><line x1="67" y1="58" x2="76" y2="58"/></g>"##
        ),
        "encouraging" => format!(
            r##"<g><circle cx="49" cy="57" r="4.8" fill="{eye_color}"/><circle cx="71" cy="57" r="4.8" fill="{eye_color}"/><polygon points="49,53.8 50,56 52.2,57 50,58 49,60.2 48,58 45.8,57 48,56" fill="#FFFFFF"/><polygon points="71,53.8 72,56 74.2,57 72,58 71,60.2 70,58 67.8,57 70,56" fill="#FFFFFF"/><ellipse cx="41" cy="63" rx="3.5" ry="2" fill="{accent}" opacity="0.5"/><ellipse cx="79" cy="63" rx="3.5" ry="2" fill="{accent}" opacity="0.5"/></g>"##
        ),
        _ => format!(
            r##"<g><circle cx="49" cy="57" r="4.8" fill="{eye_color}"/><circle cx="71" cy="57" r="4.8" fill="{eye_color}"/><circle cx="50.6" cy="55.3" r="1.7" fill="#FFFFFF"/><circle cx="72.6" cy="55.3" r="1.7" fill="#FFFFFF"/></g>"##
        ),
    }
}

fn render_pet_silhouette(
    species: &str,
    primary: &str,
    secondary: &str,
    accent: &str,
    eye_color: &str,
    stage: u8,
    mood: &str,
) -> String {
    if stage <= 1 {
        return format!(
            r##"<g><ellipse cx="60" cy="68" rx="28" ry="34" fill="{secondary}" stroke="{primary}" stroke-width="3.5"/><path d="M37 64 Q49 54 60 64 T83 64" fill="none" stroke="{primary}" stroke-width="3" stroke-linecap="round"/><circle cx="52" cy="54" r="3.5" fill="{accent}"/><circle cx="68" cy="76" r="4" fill="{primary}" opacity="0.65"/><path d="M54 34 L60 22 L66 34 Z" fill="{accent}"/></g>"##
        );
    }

    let eyes = render_pet_eyes(mood, eye_color, accent);
    let evolved_details = if stage >= 3 {
        let stage4_crown = if stage >= 4 {
            format!(
                r##"<g><path d="M48 26 L53 15 L60 22 L67 15 L72 26 Z" fill="#FACC15" stroke="#B45309" stroke-width="1.5"/><ellipse cx="60" cy="62" rx="46" ry="14" fill="none" stroke="{accent}" stroke-width="2" stroke-dasharray="6 5" opacity="0.72"/></g>"##
            )
        } else {
            String::new()
        };
        format!(
            r##"<g><path d="M24 62 Q10 48 22 38 Q30 46 31 58 Z" fill="{accent}" opacity="0.88"/><path d="M96 62 Q110 48 98 38 Q90 46 89 58 Z" fill="{accent}" opacity="0.88"/>{stage4_crown}</g>"##
        )
    } else {
        String::new()
    };

    match species {
        "mini_bot" => format!(
            r##"<g>{evolved_details}<line x1="60" y1="22" x2="60" y2="33" stroke="{accent}" stroke-width="3.5" stroke-linecap="round"/><circle cx="60" cy="19" r="4.5" fill="{accent}"/><rect x="31" y="34" width="58" height="48" rx="16" fill="{primary}" stroke="{secondary}" stroke-width="3"/><rect x="38" y="43" width="44" height="26" rx="9" fill="{secondary}"/>{eyes}<path d="M52 65 Q60 70 68 65" fill="none" stroke="{accent}" stroke-width="2.5" stroke-linecap="round"/><rect x="44" y="83" width="32" height="14" rx="7" fill="{primary}" opacity="0.9"/></g>"##
        ),
        "owl" => format!(
            r##"<g>{evolved_details}<path d="M36 42 L44 26 L53 38 Z" fill="{primary}"/><path d="M84 42 L76 26 L67 38 Z" fill="{primary}"/><ellipse cx="60" cy="64" rx="30" ry="32" fill="{primary}"/><ellipse cx="60" cy="72" rx="20" ry="19" fill="{secondary}"/><circle cx="49" cy="57" r="9" fill="#FFFFFF" opacity="0.92"/><circle cx="71" cy="57" r="9" fill="#FFFFFF" opacity="0.92"/>{eyes}<path d="M56 64 L60 71 L64 64 Z" fill="{accent}"/></g>"##
        ),
        "phoenix" => format!(
            r##"<g>{evolved_details}<path d="M53 34 L60 16 L67 34 Z" fill="{accent}"/><path d="M46 36 L47 22 L56 34 Z" fill="{secondary}"/><path d="M74 36 L73 22 L64 34 Z" fill="{secondary}"/><ellipse cx="60" cy="64" rx="29" ry="31" fill="{primary}"/><ellipse cx="60" cy="71" rx="19" ry="19" fill="{secondary}"/><circle cx="49" cy="57" r="8.5" fill="#FFFFFF" opacity="0.92"/><circle cx="71" cy="57" r="8.5" fill="#FFFFFF" opacity="0.92"/>{eyes}<path d="M55 64 L60 72 L65 64 Z" fill="{accent}"/></g>"##
        ),
        "jade_dragon" => format!(
            r##"<g>{evolved_details}<path d="M40 38 L30 18 L48 32 Z" fill="{accent}"/><path d="M80 38 L90 18 L72 32 Z" fill="{accent}"/><circle cx="60" cy="60" r="29" fill="{primary}"/><ellipse cx="60" cy="72" rx="18" ry="13" fill="{secondary}"/>{eyes}<path d="M46 66 Q36 69 32 64" fill="none" stroke="{accent}" stroke-width="2.2" stroke-linecap="round"/><path d="M74 66 Q84 69 88 64" fill="none" stroke="{accent}" stroke-width="2.2" stroke-linecap="round"/><path d="M54 68 Q60 74 66 68" fill="none" stroke="{eye_color}" stroke-width="2.4" stroke-linecap="round"/></g>"##
        ),
        "star_unicorn" => format!(
            r##"<g>{evolved_details}<path d="M40 40 L33 22 L51 35 Z" fill="{secondary}"/><path d="M80 40 L87 22 L69 35 Z" fill="{secondary}"/><path d="M56 34 L60 11 L64 34 Z" fill="#FACC15" stroke="#F59E0B" stroke-width="1.2"/><circle cx="60" cy="60" r="29" fill="{primary}"/><ellipse cx="60" cy="72" rx="18" ry="13" fill="{secondary}"/>{eyes}<path d="M54 68 Q60 74 66 68" fill="none" stroke="{eye_color}" stroke-width="2.4" stroke-linecap="round"/><circle cx="38" cy="64" r="4" fill="{accent}" opacity="0.45"/><circle cx="82" cy="64" r="4" fill="{accent}" opacity="0.45"/></g>"##
        ),
        "cosmic_spirit" => format!(
            r##"<g>{evolved_details}<ellipse cx="60" cy="60" rx="40" ry="14" fill="none" stroke="{accent}" stroke-width="2" transform="rotate(-18 60 60)" opacity="0.75"/><circle cx="60" cy="59" r="28" fill="{primary}"/><ellipse cx="60" cy="70" rx="17" ry="12" fill="{secondary}" opacity="0.75"/>{eyes}<path d="M54 67 Q60 72 66 67" fill="none" stroke="{eye_color}" stroke-width="2.3" stroke-linecap="round"/><circle cx="60" cy="24" r="3.5" fill="{accent}"/></g>"##
        ),
        "squirrel" => format!(
            r##"<g>{evolved_details}<path d="M82 78 C102 74 104 44 86 42 C78 42 78 58 80 72 Z" fill="{accent}" opacity="0.9"/><circle cx="39" cy="34" r="8" fill="{primary}"/><circle cx="81" cy="34" r="8" fill="{primary}"/><ellipse cx="60" cy="63" rx="29" ry="27" fill="{primary}"/><ellipse cx="60" cy="70" rx="18" ry="14" fill="{secondary}"/>{eyes}<ellipse cx="60" cy="64" rx="3.4" ry="2.4" fill="{accent}"/><path d="M53 69 Q60 74 67 69" fill="none" stroke="{eye_color}" stroke-width="2.3" stroke-linecap="round"/></g>"##
        ),
        "arctic_fox" => format!(
            r##"<g>{evolved_details}<polygon points="34,46 28,18 52,36" fill="{primary}"/><polygon points="86,46 92,18 68,36" fill="{primary}"/><polygon points="36,42 32,24 48,36" fill="{accent}" opacity="0.65"/><polygon points="84,42 88,24 72,36" fill="{accent}" opacity="0.65"/><polygon points="27,64 60,90 93,64 84,42 36,42" fill="{primary}"/><polygon points="36,64 60,86 84,64" fill="{secondary}"/>{eyes}<circle cx="60" cy="65" r="3" fill="{eye_color}"/><path d="M54 70 Q60 74 66 70" fill="none" stroke="{eye_color}" stroke-width="2.2" stroke-linecap="round"/></g>"##
        ),
        "crystal_turtle" => format!(
            r##"<g>{evolved_details}<polygon points="60,30 88,46 84,78 36,78 32,46" fill="{secondary}" stroke="{accent}" stroke-width="2.6"/><circle cx="60" cy="62" r="26" fill="{primary}"/><ellipse cx="60" cy="71" rx="17" ry="12" fill="{secondary}"/>{eyes}<path d="M54 68 Q60 73 66 68" fill="none" stroke="{eye_color}" stroke-width="2.3" stroke-linecap="round"/></g>"##
        ),
        _ => format!(
            r##"<g>{evolved_details}<path d="M35 45 L33 24 L52 38 Z" fill="{primary}"/><path d="M85 45 L87 24 L68 38 Z" fill="{primary}"/><path d="M38 41 L37 30 L47 38 Z" fill="{accent}" opacity="0.6"/><path d="M82 41 L83 30 L73 38 Z" fill="{accent}" opacity="0.6"/><ellipse cx="60" cy="63" rx="30" ry="27" fill="{primary}"/><ellipse cx="60" cy="70" rx="18" ry="14" fill="{secondary}"/>{eyes}<ellipse cx="60" cy="64" rx="3.4" ry="2.4" fill="{accent}"/><path d="M53 69 Q60 74 67 69" fill="none" stroke="{eye_color}" stroke-width="2.3" stroke-linecap="round"/></g>"##
        ),
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct RenderedPetJson {
    pub svg: String,
    pub name: String,
    pub species: String,
    pub stage: u8,
    pub stage_label: String,
    pub scale: f64,
    pub aura_glow: bool,
    pub primary_color: String,
    pub secondary_color: String,
    pub accent_color: String,
}

pub fn svg_render_pet_impl(
    pet_id: &str,
    xp: u64,
    mood: &str,
    size: u32,
    reduce_motion: bool,
    uid_prefix: &str,
) -> String {
    let px = size.clamp(24, 512);
    let uid = sanitize_uid(uid_prefix);
    let pet = resolve_pet_spec(pet_id);
    let stage_info = resolve_pet_stage(xp);
    let norm_mood = match mood.trim().to_ascii_lowercase().as_str() {
        "focused" => "focused",
        "celebrating" => "celebrating",
        "sleepy" => "sleepy",
        "encouraging" => "encouraging",
        _ => "happy",
    };

    let p = escape_xml(&pet.primary_color);
    let s = escape_xml(&pet.secondary_color);
    let a = escape_xml(&pet.accent_color);
    let e = escape_xml(&pet.eye_color);
    let bg_id = format!("pet_bg_{uid}");
    let aura_id = format!("pet_aura_{uid}");
    let label = escape_xml(&format!(
        "{} · {} (Cấp {})",
        pet.name, stage_info.label, stage_info.stage
    ));

    let silhouette =
        render_pet_silhouette(&pet.species, &p, &s, &a, &e, stage_info.stage, norm_mood);

    let aura_defs = if stage_info.aura_glow {
        format!(
            r##"<radialGradient id="{aura_id}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="{a}" stop-opacity="0.45"/><stop offset="65%" stop-color="{p}" stop-opacity="0.18"/><stop offset="100%" stop-color="{p}" stop-opacity="0"/></radialGradient>"##
        )
    } else {
        String::new()
    };
    let aura_circle = if stage_info.aura_glow {
        format!(r##"<circle cx="60" cy="60" r="57" fill="url(#{aura_id})"/>"##)
    } else {
        String::new()
    };
    let cls = if !reduce_motion && norm_mood == "celebrating" {
        r##" class="animate-bounce""##
    } else {
        ""
    };

    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="{px}" height="{px}"{cls} role="img" aria-label="{label}"><defs><radialGradient id="{bg_id}" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="{s}" stop-opacity="0.45"/><stop offset="100%" stop-color="{p}" stop-opacity="0.08"/></radialGradient>{aura_defs}</defs>{aura_circle}<circle cx="60" cy="60" r="52" fill="url(#{bg_id})"/><g transform="translate(60 60) scale({scale:.2}) translate(-60 -60)">{silhouette}</g></svg>"##,
        scale = stage_info.scale
    );

    let out = RenderedPetJson {
        svg,
        name: pet.name,
        species: pet.species,
        stage: stage_info.stage,
        stage_label: stage_info.label.to_string(),
        scale: stage_info.scale,
        aura_glow: stage_info.aura_glow,
        primary_color: pet.primary_color,
        secondary_color: pet.secondary_color,
        accent_color: pet.accent_color,
    };

    serde_json::to_string(&out).unwrap_or_else(|_| "{}".to_string())
}
