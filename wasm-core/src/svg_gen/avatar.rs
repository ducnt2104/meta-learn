//! Procedural Multi-Layer Vector Avatar & Animated Frame SVG Generator (`avatar.rs`).
//! Supports all 10 archetypes (`scholar`, `astronaut`, `cyberpunk`, `mythic`, `chibi`,
//! `geometric`, `mecha`, `neon_abstract`, `mascot`, `pixel`), 12 eye styles,
//! 16 accessories, 14+ frame overlays, XML-escaped custom `<image>` clipping, and `_p2_` IDs.

use super::{
    escape_xml, fnv1a_abs, resolve_p2_meta, sanitize_custom_image_url, sanitize_uid, svg_catalog,
    AvatarFrameSpec, AvatarSpec,
};

const P2_AVATAR_ARCHETYPES: [&str; 8] = [
    "cyberpunk",
    "astronaut",
    "mythic",
    "mecha",
    "neon_abstract",
    "scholar",
    "chibi",
    "geometric",
];

const P2_FRAME_STYLES: [&str; 10] = [
    "energy_ring",
    "crystal_hex",
    "aurora_band",
    "nebula_halo",
    "hologram_glitch",
    "electric_arc",
    "fire_crown",
    "royal_gold",
    "sakura_wreath",
    "dragon_crest",
];

fn resolve_avatar_spec(avatar_id: &str) -> AvatarSpec {
    let trimmed = avatar_id.trim();
    let reg = svg_catalog();
    if let Some(a) = reg.avatars.get(trimmed) {
        return a.clone();
    }
    if trimmed.contains("_p2_") {
        let meta = resolve_p2_meta(trimmed);
        let h = fnv1a_abs(trimmed);
        let accessory = match h % 5 {
            0 => "halo",
            1 => "crown",
            2 => "visor",
            3 => "laurel",
            _ => "star_pin",
        };
        let eye = match meta.style.as_str() {
            "cyberpunk" => "cyber",
            "galaxy" => "star",
            "fire" => "fierce",
            "minimal" | "ocean" => "calm",
            "crystal" => "mystic",
            _ => "bright",
        };
        return AvatarSpec {
            archetype: P2_AVATAR_ARCHETYPES[h % P2_AVATAR_ARCHETYPES.len()].to_string(),
            bg_colors: [meta.colors[0].clone(), meta.colors[1].clone()],
            skin_or_core: "#FDE6D2".to_string(),
            accent: meta.colors[2].clone(),
            hair_or_crown: meta.colors[1].clone(),
            accessory: accessory.to_string(),
            eye_style: eye.to_string(),
            seed: (600 + (h % 300)) as u32,
        };
    }
    let low = trimmed.to_ascii_lowercase();
    if matches!(
        low.as_str(),
        "scholar"
            | "astronaut"
            | "cyberpunk"
            | "mythic"
            | "chibi"
            | "geometric"
            | "mecha"
            | "neon_abstract"
            | "mascot"
            | "pixel"
    ) {
        let mut s = reg.default_avatar.clone();
        s.archetype = low;
        return s;
    }
    reg.default_avatar.clone()
}

fn resolve_frame_spec(frame_id: &str) -> AvatarFrameSpec {
    let trimmed = frame_id.trim();
    let reg = svg_catalog();
    if let Some(f) = reg.frames.get(trimmed) {
        return f.clone();
    }
    if trimmed.contains("_p2_") {
        let meta = resolve_p2_meta(trimmed);
        let h = fnv1a_abs(trimmed);
        return AvatarFrameSpec {
            frame_style: P2_FRAME_STYLES[h % P2_FRAME_STYLES.len()].to_string(),
            colors: meta.colors,
            speed: 1.15,
            glow: 0.72,
        };
    }
    let low = trimmed.to_ascii_lowercase();
    if matches!(
        low.as_str(),
        "royal_gold"
            | "energy_ring"
            | "crystal_hex"
            | "aurora_band"
            | "fire_crown"
            | "nebula_halo"
            | "hologram_glitch"
            | "electric_arc"
            | "sakura_wreath"
            | "sakura_ring"
            | "dragon_crest"
            | "wings"
            | "planets"
            | "orbit_particles"
            | "breathing"
    ) {
        let mut s = reg.default_frame.clone();
        s.frame_style = low;
        return s;
    }
    reg.default_frame.clone()
}

fn render_eyes(eye_style: &str, accent: &str) -> String {
    match eye_style {
        "visor_glow" | "cyber" => format!(
            r##"<g><rect x="29" y="42" width="42" height="11" rx="5.5" fill="#0F172A" opacity="0.92"/><rect x="33" y="45" width="34" height="5" rx="2.5" fill="{accent}"/><line x1="36" y1="47.5" x2="46" y2="47.5" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/></g>"##
        ),
        "star" => r##"<g fill="#0F172A"><circle cx="40" cy="47" r="4.2"/><circle cx="60" cy="47" r="4.2"/><path d="M40 44.5 L40.8 46.2 L42.5 47 L40.8 47.8 L40 49.5 L39.2 47.8 L37.5 47 L39.2 46.2 Z" fill="#FFFFFF"/><path d="M60 44.5 L60.8 46.2 L62.5 47 L60.8 47.8 L60 49.5 L59.2 47.8 L57.5 47 L59.2 46.2 Z" fill="#FFFFFF"/></g>"##.to_string(),
        "happy" => r##"<g fill="none" stroke="#1E293B" stroke-width="2.8" stroke-linecap="round"><path d="M35 48 Q40 42 45 48"/><path d="M55 48 Q60 42 65 48"/></g>"##.to_string(),
        "wink" => r##"<g><circle cx="40" cy="47" r="3.6" fill="#1E293B"/><circle cx="41.2" cy="45.8" r="1.2" fill="#FFFFFF"/><path d="M55 47 Q60 43 65 47" fill="none" stroke="#1E293B" stroke-width="2.8" stroke-linecap="round"/></g>"##.to_string(),
        "pixel" => r##"<g><rect x="36" y="44" width="7" height="7" fill="#0F172A"/><rect x="37" y="45" width="2.5" height="2.5" fill="#FFFFFF"/><rect x="57" y="44" width="7" height="7" fill="#0F172A"/><rect x="58" y="45" width="2.5" height="2.5" fill="#FFFFFF"/></g>"##.to_string(),
        "mystic" => format!(
            r##"<g><ellipse cx="40" cy="47" rx="4.6" ry="3.2" fill="{accent}"/><ellipse cx="60" cy="47" rx="4.6" ry="3.2" fill="{accent}"/><circle cx="40" cy="47" r="1.6" fill="#FFFFFF"/><circle cx="60" cy="47" r="1.6" fill="#FFFFFF"/></g>"##
        ),
        "fierce" => format!(
            r##"<g><polygon points="34,44 45,46 44,50 35,49" fill="#0F172A"/><polygon points="66,44 55,46 56,50 65,49" fill="#0F172A"/><circle cx="40.5" cy="47.2" r="1.5" fill="{accent}"/><circle cx="59.5" cy="47.2" r="1.5" fill="{accent}"/><path d="M34 41 L46 44.5" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round"/><path d="M66 41 L54 44.5" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round"/></g>"##
        ),
        "calm" => r##"<g fill="none" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round"><path d="M35 47 Q40 49.5 45 47"/><path d="M55 47 Q60 49.5 65 47"/></g>"##.to_string(),
        "focused" | "noble" => r##"<g><ellipse cx="40" cy="47" rx="3.8" ry="3.1" fill="#0F172A"/><ellipse cx="60" cy="47" rx="3.8" ry="3.1" fill="#0F172A"/><circle cx="41.2" cy="46" r="1.2" fill="#FFFFFF"/><circle cx="61.2" cy="46" r="1.2" fill="#FFFFFF"/><path d="M35 41.5 L45 43" stroke="#0F172A" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/><path d="M65 41.5 L55 43" stroke="#0F172A" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/></g>"##.to_string(),
        _ => r##"<g><circle cx="40" cy="47" r="3.8" fill="#0F172A"/><circle cx="60" cy="47" r="3.8" fill="#0F172A"/><circle cx="41.3" cy="45.6" r="1.3" fill="#FFFFFF"/><circle cx="61.3" cy="45.6" r="1.3" fill="#FFFFFF"/></g>"##.to_string(),
    }
}

fn render_accessory(accessory: &str, accent: &str, hair: &str) -> String {
    match accessory {
        "glasses" => r##"<g fill="none" stroke="#1E293B" stroke-width="2.1"><rect x="31" y="41.5" width="16" height="11" rx="4" fill="rgba(255,255,255,0.18)"/><rect x="53" y="41.5" width="16" height="11" rx="4" fill="rgba(255,255,255,0.18)"/><line x1="47" y1="47" x2="53" y2="47"/></g>"##.to_string(),
        "visor" => format!(
            r##"<g><path d="M27 42 Q50 38 73 42 L70 53 Q50 56 30 53 Z" fill="{accent}" opacity="0.72" stroke="#FFFFFF" stroke-width="1.2"/><line x1="33" y1="45" x2="54" y2="44" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/></g>"##
        ),
        "monocle" => format!(
            r##"<g fill="none" stroke="{accent}" stroke-width="2.2"><circle cx="60" cy="47" r="7" fill="rgba(255,255,255,0.16)"/><path d="M67 49 Q71 58 67 68" stroke-width="1.4"/></g>"##
        ),
        "crown" => format!(
            r##"<path d="M32 25 L36 13 L45 20 L50 10 L55 20 L64 13 L68 25 Z" fill="{accent}" stroke="#FFFFFF" stroke-width="1.2" stroke-linejoin="round"/>"##
        ),
        "halo" => format!(
            r##"<ellipse cx="50" cy="15" rx="18" ry="4.5" fill="none" stroke="{accent}" stroke-width="3" opacity="0.95"/>"##
        ),
        "headphones" => format!(
            r##"<g><path d="M23 48 A27 27 0 0 1 77 48" fill="none" stroke="{accent}" stroke-width="4" stroke-linecap="round"/><rect x="19" y="42" width="7" height="15" rx="3.5" fill="{hair}" stroke="{accent}" stroke-width="1.5"/><rect x="74" y="42" width="7" height="15" rx="3.5" fill="{hair}" stroke="{accent}" stroke-width="1.5"/></g>"##
        ),
        "scarf" => format!(
            r##"<g><path d="M30 68 Q50 75 70 68 L73 78 Q50 84 27 78 Z" fill="{accent}"/><rect x="57" y="72" width="8" height="16" rx="3" fill="{accent}" opacity="0.9"/></g>"##
        ),
        "antenna" => format!(
            r##"<g><line x1="50" y1="24" x2="50" y2="11" stroke="{accent}" stroke-width="2.6" stroke-linecap="round"/><circle cx="50" cy="10" r="3.6" fill="{accent}"/></g>"##
        ),
        "wings" => format!(
            r##"<g fill="{accent}" opacity="0.88"><path d="M24 58 C10 48 8 34 17 28 C18 36 22 42 28 45 Z"/><path d="M76 58 C90 48 92 34 83 28 C82 36 78 42 72 45 Z"/></g>"##
        ),
        "laurel" => format!(
            r##"<g fill="none" stroke="{accent}" stroke-width="2.4" stroke-linecap="round"><path d="M27 32 C22 22 30 14 42 16"/><path d="M73 32 C78 22 70 14 58 16"/><circle cx="32" cy="18" r="2.2" fill="{accent}"/><circle cx="68" cy="18" r="2.2" fill="{accent}"/><circle cx="40" cy="15" r="2" fill="{accent}"/><circle cx="60" cy="15" r="2" fill="{accent}"/></g>"##
        ),
        "horns" => format!(
            r##"<g fill="{accent}"><path d="M33 27 Q25 14 35 12 Q35 20 39 25 Z"/><path d="M67 27 Q75 14 65 12 Q65 20 61 25 Z"/></g>"##
        ),
        "bowtie" => format!(
            r##"<g fill="{accent}"><polygon points="41,72 50,76 41,80"/><polygon points="59,72 50,76 59,80"/><circle cx="50" cy="76" r="2.6" fill="#FFFFFF"/></g>"##
        ),
        "earrings" => format!(
            r##"<g fill="{accent}"><circle cx="26" cy="54" r="3"/><circle cx="74" cy="54" r="3"/></g>"##
        ),
        "mask" => format!(
            r##"<path d="M32 54 L50 58 L68 54 L65 66 Q50 71 35 66 Z" fill="#0F172A" stroke="{accent}" stroke-width="1.6"/>"##
        ),
        "star_pin" => format!(
            r##"<polygon points="66,26 67.8,30.2 72.2,30.6 68.8,33.5 69.8,37.8 66,35.4 62.2,37.8 63.2,33.5 59.8,30.6 64.2,30.2" fill="{accent}" stroke="#FFFFFF" stroke-width="0.9"/>"##
        ),
        _ => String::new(),
    }
}

fn render_avatar_inner_100(cfg: &AvatarSpec, bg_grad_id: &str) -> String {
    let bg0 = escape_xml(&cfg.bg_colors[0]);
    let skin = escape_xml(&cfg.skin_or_core);
    let accent = escape_xml(&cfg.accent);
    let hair = escape_xml(&cfg.hair_or_crown);
    let acc_svg = render_accessory(&cfg.accessory, &accent, &hair);

    let body = match cfg.archetype.as_str() {
        "geometric" => format!(
            r##"<g><polygon points="50,14 82,36 72,78 28,78 18,36" fill="{hair}" opacity="0.35"/><polygon points="50,20 76,50 50,82 24,50" fill="{skin}" stroke="{accent}" stroke-width="2.4"/><polygon points="50,20 76,50 50,50" fill="{accent}" opacity="0.35"/><circle cx="50" cy="50" r="10" fill="{bg0}" stroke="{accent}" stroke-width="2.2"/><circle cx="50" cy="50" r="4.5" fill="{accent}"/>{acc_svg}</g>"##
        ),
        "neon_abstract" => format!(
            r##"<g><circle cx="50" cy="50" r="30" fill="none" stroke="{accent}" stroke-width="2.4" opacity="0.7"/><path d="M26 62 Q50 18 74 62 T50 82 Z" fill="{skin}" opacity="0.82"/><path d="M32 36 Q50 56 68 36" fill="none" stroke="{hair}" stroke-width="4" stroke-linecap="round"/>{}{acc_svg}</g>"##,
            render_eyes(&cfg.eye_style, &accent)
        ),
        "mecha" => format!(
            r##"<g><path d="M18 94 L28 70 L72 70 L82 94 Z" fill="{hair}" stroke="{accent}" stroke-width="1.6"/><rect x="44" y="75" width="12" height="10" rx="3" fill="{accent}"/><path d="M27 36 L34 22 L66 22 L73 36 L70 65 L50 71 L30 65 Z" fill="{skin}" stroke="#0F172A" stroke-width="1.6"/><polygon points="44,22 56,22 53,34 47,34" fill="{accent}"/>{}<rect x="42" y="59" width="16" height="4" rx="2" fill="#334155"/>{acc_svg}</g>"##,
            render_eyes(&cfg.eye_style, &accent)
        ),
        "astronaut" => format!(
            r##"<g><path d="M18 95 C22 72 34 68 50 68 C66 68 78 72 82 95 Z" fill="{skin}"/><rect x="40" y="76" width="20" height="10" rx="3" fill="{accent}" opacity="0.85"/><circle cx="50" cy="46" r="24" fill="{skin}" stroke="{hair}" stroke-width="2.2"/><ellipse cx="50" cy="47" rx="17" ry="14" fill="#0F172A" stroke="{accent}" stroke-width="2"/><path d="M39 40 Q46 35 55 37" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/><circle cx="43" cy="48" r="2.6" fill="{accent}"/><circle cx="57" cy="48" r="2.6" fill="{accent}"/>{acc_svg}</g>"##
        ),
        "mascot" => format!(
            r##"<g><path d="M24 95 C26 73 36 69 50 69 C64 69 74 73 76 95 Z" fill="{hair}"/><polygon points="28,36 24,14 44,26" fill="{hair}"/><polygon points="72,36 76,14 56,26" fill="{hair}"/><polygon points="30,33 28,20 40,27" fill="{accent}" opacity="0.7"/><polygon points="70,33 72,20 60,27" fill="{accent}" opacity="0.7"/><circle cx="50" cy="48" r="23" fill="{skin}"/><ellipse cx="50" cy="56" rx="11" ry="8" fill="#FFFFFF" opacity="0.7"/>{}<polygon points="47,53 53,53 50,56.5" fill="#1E293B"/><path d="M46 59 Q50 62 54 59" fill="none" stroke="#1E293B" stroke-width="1.8" stroke-linecap="round"/>{acc_svg}</g>"##,
            render_eyes(&cfg.eye_style, &accent)
        ),
        "pixel" => format!(
            r##"<g><rect x="24" y="72" width="52" height="28" fill="{accent}"/><rect x="30" y="24" width="40" height="44" fill="{skin}"/><rect x="28" y="20" width="44" height="14" fill="{hair}"/><rect x="26" y="28" width="6" height="18" fill="{hair}"/><rect x="68" y="28" width="6" height="18" fill="{hair}"/>{}<rect x="44" y="57" width="12" height="4" fill="#9A3412"/>{acc_svg}</g>"##,
            render_eyes("pixel", &accent)
        ),
        _ => {
            let coat = if cfg.archetype == "cyberpunk" {
                "#0F172A"
            } else {
                accent.as_str()
            };
            let wings_back = if cfg.accessory == "wings" {
                acc_svg.as_str()
            } else {
                ""
            };
            let acc_front = if cfg.accessory == "wings" {
                ""
            } else {
                acc_svg.as_str()
            };
            let mythic_mark = if cfg.archetype == "mythic" {
                format!(
                    r##"<polygon points="50,35 52.5,39.5 50,43 47.5,39.5" fill="{accent}" opacity="0.9"/>"##
                )
            } else if cfg.archetype == "chibi" {
                r##"<ellipse cx="34" cy="54" rx="4.5" ry="2.4" fill="#FB7185" opacity="0.48"/><ellipse cx="66" cy="54" rx="4.5" ry="2.4" fill="#FB7185" opacity="0.48"/>"##.to_string()
            } else {
                String::new()
            };
            format!(
                r##"<g>{wings_back}<path d="M20 96 C23 73 35 68 50 68 C65 68 77 73 80 96 Z" fill="{coat}"/><path d="M42 68 L50 82 L58 68 Z" fill="#FFFFFF" opacity="0.88"/><rect x="44" y="61" width="12" height="11" rx="5" fill="{skin}"/><circle cx="50" cy="43" r="24" fill="{hair}"/><circle cx="50" cy="48" r="20.5" fill="{skin}"/><path d="M29 44 C31 27 42 23 50 24 C60 23 70 28 71 44 C64 36 57 34 50 36 C43 34 36 36 29 44 Z" fill="{hair}"/><ellipse cx="35" cy="54" rx="3.4" ry="1.8" fill="#FB7185" opacity="0.32"/><ellipse cx="65" cy="54" rx="3.4" ry="1.8" fill="#FB7185" opacity="0.32"/>{mythic_mark}{}<path d="M44.5 57.5 Q50 62 55.5 57.5" fill="none" stroke="#9A3412" stroke-width="2" stroke-linecap="round"/>{acc_front}</g>"##,
                render_eyes(&cfg.eye_style, &accent)
            )
        }
    };

    format!(
        r##"<rect width="100" height="100" fill="url(#{bg_grad_id})"/><circle cx="20" cy="20" r="26" fill="{accent}" opacity="0.14"/><circle cx="84" cy="82" r="28" fill="#FFFFFF" opacity="0.09"/>{body}"##
    )
}

fn render_frame_120(frame: &AvatarFrameSpec, grad_id: &str) -> String {
    let c0 = escape_xml(&frame.colors[0]);
    let c1 = escape_xml(&frame.colors[1]);
    let c2 = escape_xml(&frame.colors[2]);

    match frame.frame_style.as_str() {
        "crystal_hex" => format!(
            r##"<g class="ml-frame-spin-slow" style="transform-origin:60px 60px"><polygon points="60,5 108,32.5 108,87.5 60,115 12,87.5 12,32.5" fill="none" stroke="url(#{grad_id})" stroke-width="4.2" stroke-linejoin="round"/><polygon points="60,11 102,35.5 102,84.5 60,109 18,84.5 18,35.5" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.65"/></g>"##
        ),
        "wings" => format!(
            r##"<g><circle cx="60" cy="60" r="47" fill="none" stroke="url(#{grad_id})" stroke-width="4"/><path d="M16 66 C2 52 2 28 18 20 C14 33 17 44 25 48 C15 48 13 57 16 66 Z" fill="url(#{grad_id})" class="ml-frame-pulse"/><path d="M104 66 C118 52 118 28 102 20 C106 33 103 44 95 48 C105 48 107 57 104 66 Z" fill="url(#{grad_id})" class="ml-frame-pulse"/></g>"##
        ),
        "royal_gold" => format!(
            r##"<g><circle cx="60" cy="60" r="48" fill="none" stroke="url(#{grad_id})" stroke-width="4.8"/><circle cx="60" cy="60" r="43.5" fill="none" stroke="{c1}" stroke-width="1.2" stroke-dasharray="4 4" class="ml-frame-spin-slow" style="transform-origin:60px 60px"/><path d="M44 13 L48 4 L55 10 L60 2 L65 10 L72 4 L76 13 Z" fill="url(#{grad_id})" stroke="#FFFFFF" stroke-width="0.9"/></g>"##
        ),
        "planets" => format!(
            r##"<g><circle cx="60" cy="60" r="47" fill="none" stroke="url(#{grad_id})" stroke-width="3.2"/><g class="ml-frame-spin" style="transform-origin:60px 60px"><ellipse cx="60" cy="60" rx="54" ry="22" fill="none" stroke="{c1}" stroke-width="1.6" opacity="0.75" transform="rotate(-24 60 60)"/><circle cx="107" cy="40" r="5" fill="{c0}" stroke="#FFFFFF" stroke-width="1"/><circle cx="14" cy="80" r="3.6" fill="{c2}"/></g></g>"##
        ),
        "sakura_ring" | "sakura_wreath" => {
            let mut petals = String::with_capacity(512);
            for deg in [0, 60, 120, 180, 240, 300] {
                let col = if deg % 120 == 0 { &c0 } else { &c1 };
                petals.push_str(&format!(
                    r##"<ellipse cx="60" cy="11" rx="5.2" ry="3" fill="{col}" transform="rotate({deg} 60 60)"/>"##
                ));
            }
            format!(
                r##"<g><circle cx="60" cy="60" r="47" fill="none" stroke="url(#{grad_id})" stroke-width="3.6"/><g class="ml-frame-spin-slow" style="transform-origin:60px 60px">{petals}</g></g>"##
            )
        }
        "fire_crown" => format!(
            r##"<g><circle cx="60" cy="60" r="47" fill="none" stroke="url(#{grad_id})" stroke-width="4.4" class="ml-frame-pulse"/><path d="M38 15 Q44 3 50 13 Q56 0 60 11 Q65 0 70 13 Q76 3 82 15 Q60 19 38 15 Z" fill="url(#{grad_id})"/></g>"##
        ),
        "dragon_crest" => format!(
            r##"<g><circle cx="60" cy="60" r="47.5" fill="none" stroke="url(#{grad_id})" stroke-width="4.5"/><path d="M32 18 Q45 4 60 8 Q75 4 88 18 Q74 16 60 20 Q46 16 32 18 Z" fill="url(#{grad_id})" stroke="#FFFFFF" stroke-width="0.9"/><polygon points="60,2 64,11 60,15 56,11" fill="{c2}"/><circle cx="15" cy="60" r="4" fill="{c0}"/><circle cx="105" cy="60" r="4" fill="{c2}"/></g>"##
        ),
        "electric_arc" => format!(
            r##"<g><circle cx="60" cy="60" r="47" fill="none" stroke="url(#{grad_id})" stroke-width="3.4"/><g class="ml-frame-spin" style="transform-origin:60px 60px"><polyline points="56,7 64,13 58,18" fill="none" stroke="{c2}" stroke-width="2.4" stroke-linecap="round"/><polyline points="111,56 105,64 100,58" fill="none" stroke="{c0}" stroke-width="2.4" stroke-linecap="round"/><polyline points="64,113 56,107 62,102" fill="none" stroke="{c1}" stroke-width="2.4" stroke-linecap="round"/></g></g>"##
        ),
        "orbit_particles" => format!(
            r##"<g><circle cx="60" cy="60" r="46" fill="none" stroke="url(#{grad_id})" stroke-width="2.8" opacity="0.85"/><g class="ml-frame-spin" style="transform-origin:60px 60px"><circle cx="60" cy="9" r="4.2" fill="{c0}"/><circle cx="105" cy="83" r="3.4" fill="{c1}"/><circle cx="15" cy="83" r="3.2" fill="{c2}"/><circle cx="96" cy="24" r="2.2" fill="#FFFFFF"/></g></g>"##
        ),
        _ => {
            let sw = if frame.frame_style == "nebula_halo" || frame.frame_style == "aurora_band" {
                "5.2"
            } else {
                "4"
            };
            let dash = if frame.frame_style == "hologram_glitch" {
                r##" stroke-dasharray="18 6 8 5""##
            } else {
                ""
            };
            let cls = if frame.frame_style == "breathing" {
                "ml-frame-pulse"
            } else {
                "ml-frame-spin"
            };
            format!(
                r##"<g><circle cx="60" cy="60" r="48" fill="none" stroke="url(#{grad_id})" stroke-width="{sw}"{dash} class="{cls}" style="transform-origin:60px 60px"/><circle cx="60" cy="60" r="43" fill="none" stroke="{c1}" stroke-width="1.2" opacity="0.55"/></g>"##
            )
        }
    }
}

pub fn svg_render_avatar_impl(
    avatar_id: &str,
    frame_id: &str,
    custom_url: &str,
    size: u32,
    show_frame: bool,
    uid_prefix: &str,
) -> String {
    let px = size.clamp(16, 1024);
    let uid = sanitize_uid(uid_prefix);
    let ava = resolve_avatar_spec(avatar_id);
    let bg_grad_id = format!("avatar-bg-{uid}");
    let clip_id = format!("avatar-clip-{uid}");
    let bg0 = escape_xml(&ava.bg_colors[0]);
    let bg1 = escape_xml(&ava.bg_colors[1]);
    let safe_custom = sanitize_custom_image_url(custom_url);

    let inner_content = if let Some(escaped_href) = safe_custom {
        format!(
            r##"<rect width="100" height="100" fill="url(#{bg_grad_id})"/><image href="{escaped_href}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>"##
        )
    } else {
        render_avatar_inner_100(&ava, &bg_grad_id)
    };

    let want_frame = show_frame && !frame_id.trim().eq_ignore_ascii_case("none");
    if !want_frame {
        return format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="{px}" height="{px}" role="img" aria-label="Ảnh đại diện"><defs><linearGradient id="{bg_grad_id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="{bg0}"/><stop offset="100%" stop-color="{bg1}"/></linearGradient><clipPath id="{clip_id}"><circle cx="50" cy="50" r="49"/></clipPath></defs><g clip-path="url(#{clip_id})">{inner_content}</g></svg>"##
        );
    }

    let frame = resolve_frame_spec(frame_id);
    let frame_grad_id = format!("frame-grad-{uid}");
    let fc0 = escape_xml(&frame.colors[0]);
    let fc1 = escape_xml(&frame.colors[1]);
    let fc2 = escape_xml(&frame.colors[2]);
    let dur = (7.5 / frame.speed.max(0.5)).max(2.2);
    let frame_overlay = render_frame_120(&frame, &frame_grad_id);

    format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="{px}" height="{px}" class="ml-avatar-frame-svg ml-frame-{style}" style="--ml-frame-c0:{fc0};--ml-frame-c1:{fc1};--ml-frame-c2:{fc2};--ml-frame-speed:{dur:.2}s;--ml-frame-glow:{glow:.2}" role="img" aria-label="Ảnh đại diện"><defs><linearGradient id="{bg_grad_id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="{bg0}"/><stop offset="100%" stop-color="{bg1}"/></linearGradient><linearGradient id="{frame_grad_id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="{fc0}"/><stop offset="50%" stop-color="{fc1}"/><stop offset="100%" stop-color="{fc2}"/></linearGradient><clipPath id="{clip_id}"><circle cx="50" cy="50" r="50"/></clipPath></defs><g transform="translate(13.2 13.2) scale(0.936)" clip-path="url(#{clip_id})">{inner_content}</g>{frame_overlay}</svg>"##,
        style = escape_xml(&frame.frame_style),
        glow = frame.glow
    )
}
