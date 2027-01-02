//! 96-Slot Pre-Allocated Ambient Background Entity Simulator (`cmd_kind = 1.0`).
//! Supports all background & animated theme modes from `canvasEngine.ts`:
//! `mesh`, `nebula`/`galaxy`, `aurora`, `waves`, `synthgrid`/`cyber_grid`, `honeycomb`,
//! `neural`/`constellation`, `matrix`, `meteors`/`meteor`, `starfield`,
//! `prism`/`crystal`/`geometric`, `sakura`/`petals`, `snow`, `embers`/`ember`/`fire`,
//! `fireflies`/`forest`, `bubbles`/`ocean`.

use super::{XorShift64, CMD_KIND_BG};
use std::f32::consts::TAU;

pub const MAX_BG_ENTITIES: usize = 96;

// Background shape codes emitted in slot 7 (`shape_or_extra`) for `cmd_kind = 1.0`
pub const BG_SHAPE_ORB: f32 = 0.0;
pub const BG_SHAPE_STAR4: f32 = 1.0;
pub const BG_SHAPE_STREAK: f32 = 2.0;
pub const BG_SHAPE_HEX: f32 = 3.0;
pub const BG_SHAPE_PETAL: f32 = 4.0;
pub const BG_SHAPE_MATRIX_GLYPH: f32 = 5.0;
pub const BG_SHAPE_WAVE_NODE: f32 = 6.0;
pub const BG_SHAPE_GRID_LINE: f32 = 7.0;
pub const BG_SHAPE_RING: f32 = 8.0;
pub const BG_SHAPE_PRISM_TRI: f32 = 9.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BgMode {
    Mesh,
    Nebula,
    Aurora,
    Waves,
    Synthgrid,
    Honeycomb,
    Neural,
    Matrix,
    Meteors,
    Starfield,
    Prism,
    Sakura,
    Snow,
    Embers,
    Fireflies,
    Bubbles,
}

impl BgMode {
    pub fn from_name(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "mesh" => Some(Self::Mesh),
            "nebula" | "galaxy" => Some(Self::Nebula),
            "aurora" => Some(Self::Aurora),
            "waves" => Some(Self::Waves),
            "synthgrid" | "cyber_grid" | "cybergrid" => Some(Self::Synthgrid),
            "honeycomb" => Some(Self::Honeycomb),
            "neural" | "constellation" => Some(Self::Neural),
            "matrix" => Some(Self::Matrix),
            "meteors" | "meteor" => Some(Self::Meteors),
            "starfield" | "stars" => Some(Self::Starfield),
            "prism" | "crystal" | "geometric" => Some(Self::Prism),
            "sakura" | "petals" => Some(Self::Sakura),
            "snow" => Some(Self::Snow),
            "embers" | "ember" | "fire" => Some(Self::Embers),
            "fireflies" | "forest" => Some(Self::Fireflies),
            "bubbles" | "ocean" => Some(Self::Bubbles),
            _ => None,
        }
    }

    pub const fn code(self) -> f32 {
        match self {
            Self::Mesh => 1.0,
            Self::Nebula => 2.0,
            Self::Aurora => 3.0,
            Self::Waves => 4.0,
            Self::Synthgrid => 5.0,
            Self::Honeycomb => 6.0,
            Self::Neural => 7.0,
            Self::Matrix => 8.0,
            Self::Meteors => 9.0,
            Self::Starfield => 10.0,
            Self::Prism => 11.0,
            Self::Sakura => 12.0,
            Self::Snow => 13.0,
            Self::Embers => 14.0,
            Self::Fireflies => 15.0,
            Self::Bubbles => 16.0,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct BackgroundModeSpec {
    pub mode: BgMode,
    pub palette: [f32; 3],
    pub density: f32,
    pub speed: f32,
    pub opacity: f32,
}

impl BackgroundModeSpec {
    pub fn from_parts(
        mode_name: &str,
        palette: [f32; 3],
        density: f32,
        speed: f32,
        opacity: f32,
    ) -> Self {
        Self {
            mode: BgMode::from_name(mode_name).unwrap_or(BgMode::Mesh),
            palette,
            density: density.clamp(0.1, 1.0),
            speed: speed.clamp(0.1, 3.0),
            opacity: opacity.clamp(0.05, 1.0),
        }
    }
}

pub fn mode_for_style_and_id(style: &str, id: &str, h: u32) -> &'static str {
    let low = id.to_ascii_lowercase();
    if low.contains("sao_bang") || low.contains("meteor") {
        return "meteors";
    }
    if low.contains("matrix") {
        return "matrix";
    }
    if low.contains("cuc_quang") || low.contains("aurora") {
        return "aurora";
    }
    if low.contains("anh_dao") || low.contains("sakura") || low.contains("hoa") {
        return "sakura";
    }
    if low.contains("tuyet") || low.contains("snow") || low.contains("bang") {
        return "snow";
    }
    match style {
        "galaxy" => {
            if h.is_multiple_of(3) {
                "starfield"
            } else {
                "nebula"
            }
        }
        "cyberpunk" => {
            if h.is_multiple_of(2) {
                "synthgrid"
            } else {
                "matrix"
            }
        }
        "nature" => "fireflies",
        "anime" => "sakura",
        "ocean" => {
            if h.is_multiple_of(2) {
                "bubbles"
            } else {
                "waves"
            }
        }
        "fire" => "embers",
        "crystal" => "prism",
        "retro" => "synthgrid",
        "minimal" => "mesh",
        _ => "honeycomb",
    }
}

pub fn direct_mode_spec(name: &str) -> Option<BackgroundModeSpec> {
    let mode = BgMode::from_name(name)?;
    let pal: [u32; 3] = match mode {
        BgMode::Mesh | BgMode::Nebula => [0x6366F1, 0xEC4899, 0x22D3EE],
        BgMode::Aurora => [0x10B981, 0x06B6D4, 0x8B5CF6],
        BgMode::Waves | BgMode::Bubbles => [0x0284C7, 0x06B6D4, 0x38BDF8],
        BgMode::Synthgrid => [0xEC4899, 0x06B6D4, 0x8B5CF6],
        BgMode::Honeycomb => [0xD97706, 0xF59E0B, 0x38BDF8],
        BgMode::Neural => [0x38BDF8, 0x818CF8, 0x22D3EE],
        BgMode::Matrix => [0x10B981, 0x34D399, 0x059669],
        BgMode::Meteors | BgMode::Starfield => [0x38BDF8, 0x818CF8, 0xE2E8F0],
        BgMode::Prism => [0x67E8F9, 0xC084FC, 0xF472B6],
        BgMode::Sakura => [0xF472B6, 0xFBCFE8, 0xFB7185],
        BgMode::Snow => [0xE2E8F0, 0xBAE6FD, 0xFFFFFF],
        BgMode::Embers => [0xEF4444, 0xF97316, 0xFACC15],
        BgMode::Fireflies => [0x10B981, 0xA3E635, 0xFDE047],
    };
    Some(BackgroundModeSpec {
        mode,
        palette: [pal[0] as f32, pal[1] as f32, pal[2] as f32],
        density: 0.6,
        speed: 0.8,
        opacity: 0.38,
    })
}

#[derive(Debug, Clone, Copy)]
struct BgEntity {
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    size: f32,
    phase: f32,
    speed: f32,
    color_idx: u8,
    char_code: u8,
}

impl BgEntity {
    const fn empty() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            z: 0.5,
            vx: 0.0,
            vy: 0.0,
            size: 2.0,
            phase: 0.0,
            speed: 1.0,
            color_idx: 0,
            char_code: 48,
        }
    }
}

pub struct AmbientPool {
    entities: [BgEntity; MAX_BG_ENTITIES],
}

impl AmbientPool {
    pub const fn new() -> Self {
        Self {
            entities: [BgEntity::empty(); MAX_BG_ENTITIES],
        }
    }

    pub fn seed(&mut self, spec: BackgroundModeSpec, width: f32, height: f32, rng: &mut XorShift64) {
        let w = width.max(320.0);
        let h = height.max(320.0);

        for (i, e) in self.entities.iter_mut().enumerate() {
            e.x = rng.range(0.0, w);
            e.y = rng.range(0.0, h);
            e.z = rng.range(0.25, 1.0);
            e.phase = rng.range(0.0, TAU);
            e.speed = rng.range(0.5, 1.6);
            e.color_idx = (i % 3) as u8;
            e.char_code = if rng.next_f32() > 0.5 {
                48 + (rng.next_usize(10) as u8)
            } else {
                65 + (rng.next_usize(6) as u8)
            };

            match spec.mode {
                BgMode::Sakura => {
                    e.vx = -0.35 - rng.next_f32() * 0.65;
                    e.vy = 0.45 + rng.next_f32() * 0.8;
                    e.size = 4.0 + rng.next_f32() * 5.0;
                }
                BgMode::Snow => {
                    e.vx = (rng.next_f32() - 0.5) * 0.35;
                    e.vy = 0.4 + rng.next_f32() * 0.85;
                    e.size = 1.6 + rng.next_f32() * 3.2;
                }
                BgMode::Embers => {
                    e.vx = (rng.next_f32() - 0.5) * 0.45;
                    e.vy = -0.55 - rng.next_f32() * 1.1;
                    e.size = 1.5 + rng.next_f32() * 3.0;
                }
                BgMode::Bubbles => {
                    e.vx = (rng.next_f32() - 0.5) * 0.25;
                    e.vy = -0.35 - rng.next_f32() * 0.65;
                    e.size = 4.0 + rng.next_f32() * 11.0;
                }
                BgMode::Meteors => {
                    e.vx = -4.2 - rng.next_f32() * 3.8;
                    e.vy = 2.6 + rng.next_f32() * 2.4;
                    e.size = 18.0 + rng.next_f32() * 38.0;
                }
                BgMode::Matrix => {
                    e.vx = 0.0;
                    e.vy = 1.6 + rng.next_f32() * 2.8;
                    e.size = 11.0 + rng.next_f32() * 4.0;
                }
                BgMode::Neural => {
                    e.vx = (rng.next_f32() - 0.5) * 0.55;
                    e.vy = (rng.next_f32() - 0.5) * 0.55;
                    e.size = 2.0 + rng.next_f32() * 2.2;
                }
                BgMode::Fireflies => {
                    e.vx = (rng.next_f32() - 0.5) * 0.4;
                    e.vy = (rng.next_f32() - 0.5) * 0.4;
                    e.size = 2.0 + rng.next_f32() * 3.4;
                }
                BgMode::Prism => {
                    e.vx = (rng.next_f32() - 0.5) * 0.35;
                    e.vy = (rng.next_f32() - 0.5) * 0.35;
                    e.size = 14.0 + rng.next_f32() * 24.0;
                }
                _ => {
                    e.vx = (rng.next_f32() - 0.5) * 0.3;
                    e.vy = (rng.next_f32() - 0.5) * 0.3;
                    e.size = 1.2 + rng.next_f32() * 2.6;
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn step_and_emit(
        &mut self,
        spec: BackgroundModeSpec,
        dt_ms: f32,
        elapsed_sec: f32,
        width: f32,
        height: f32,
        scale: f32,
        rng: &mut XorShift64,
        out: &mut Vec<f32>,
    ) {
        let w = width.max(320.0);
        let h = height.max(320.0);
        let t = elapsed_sec * spec.speed;
        let base_alpha = (spec.opacity * (0.65 + 0.35 * scale)).clamp(0.02, 1.0);
        let active_entities = ((MAX_BG_ENTITIES as f32 * spec.density * scale).floor() as usize)
            .clamp(12, MAX_BG_ENTITIES);

        match spec.mode {
            BgMode::Mesh | BgMode::Nebula => {
                let blobs = if spec.mode == BgMode::Nebula { 4 } else { 3 };
                let r = w.min(h) * if spec.mode == BgMode::Nebula { 0.42 } else { 0.38 };
                for i in 0..blobs {
                    let fi = i as f32;
                    let bx = w * (0.2 + 0.6 * (0.5 + 0.5 * (t * (0.35 + fi * 0.12) + fi * 2.1).sin()));
                    let by = h * (0.2 + 0.6 * (0.5 + 0.5 * (t * (0.28 + fi * 0.10) + fi * 1.7).cos()));
                    push_bg(
                        out,
                        bx,
                        by,
                        r,
                        0.0,
                        base_alpha,
                        spec.palette[i % 3],
                        BG_SHAPE_ORB,
                    );
                }
                if spec.mode == BgMode::Nebula {
                    let star_count = active_entities.min(42);
                    for i in 0..star_count {
                        let e = &self.entities[i];
                        let twinkle = 0.35 + 0.65 * (t * 1.6 + e.phase).sin().abs();
                        let shape = if i % 4 == 0 {
                            BG_SHAPE_STAR4
                        } else {
                            BG_SHAPE_ORB
                        };
                        push_bg(
                            out,
                            e.x,
                            e.y,
                            e.size * 0.85,
                            e.phase,
                            (base_alpha * twinkle).clamp(0.0, 1.0),
                            spec.palette[e.color_idx as usize % 3],
                            shape,
                        );
                    }
                }
            }
            BgMode::Aurora => {
                let cols = 16usize;
                let step_x = (w / cols as f32).max(32.0);
                for band in 0..3usize {
                    let fb = band as f32;
                    let y_base = h * (0.18 + fb * 0.18);
                    let mut x = 0.0f32;
                    while x <= w + step_x * 0.5 {
                        let y = y_base
                            + (x * 0.004 + t * (0.7 + fb * 0.25) + fb).sin() * 46.0
                            + (x * 0.009 - t * 0.5).cos() * 20.0;
                        push_bg(
                            out,
                            x,
                            y,
                            130.0,
                            fb,
                            (base_alpha * 0.85).clamp(0.0, 1.0),
                            spec.palette[band],
                            BG_SHAPE_WAVE_NODE,
                        );
                        x += step_x;
                    }
                }
            }
            BgMode::Waves => {
                let cols = 20usize;
                let step_x = (w / cols as f32).max(32.0);
                for layer in 0..3usize {
                    let fl = layer as f32;
                    let y_base = h - 70.0 - fl * 36.0;
                    let mut x = 0.0f32;
                    while x <= w + step_x * 0.5 {
                        let y = y_base
                            + (x * 0.0055 + t * (0.9 + fl * 0.25) + fl * 1.4).sin()
                                * (18.0 + fl * 6.0);
                        push_bg(
                            out,
                            x,
                            y,
                            h - y,
                            fl,
                            (base_alpha * 0.7).clamp(0.0, 1.0),
                            spec.palette[layer],
                            BG_SHAPE_WAVE_NODE,
                        );
                        x += step_x;
                    }
                }
            }
            BgMode::Synthgrid => {
                let horizon = h * 0.56;
                let rows = 12usize;
                let scroll = (t * 0.45).rem_euclid(1.0);
                for r in 0..rows {
                    let prog = (r as f32 + scroll) / (rows as f32);
                    let y = horizon + prog * prog * (h - horizon);
                    push_bg(
                        out,
                        0.0,
                        y,
                        w,
                        y,
                        (base_alpha * 0.75).clamp(0.0, 1.0),
                        spec.palette[0],
                        BG_SHAPE_GRID_LINE,
                    );
                }
                for c in -7..=7 {
                    let fc = c as f32;
                    push_bg(
                        out,
                        w * 0.5 + fc * 24.0,
                        horizon,
                        w * 0.5 + fc * (w / 5.0),
                        h,
                        (base_alpha * 0.75).clamp(0.0, 1.0),
                        spec.palette[1],
                        BG_SHAPE_GRID_LINE,
                    );
                }
            }
            BgMode::Honeycomb => {
                let r = 34.0f32;
                let dx = r * 1.732_050_8;
                let dy = r * 1.5;
                let cols = ((w / dx).ceil() as usize + 1).min(16);
                let rows = ((h / dy).ceil() as usize + 1).min(10);
                for row in 0..rows {
                    for col in 0..cols {
                        let cx = col as f32 * dx + if row % 2 == 1 { dx * 0.5 } else { 0.0 };
                        let cy = row as f32 * dy;
                        let pulse = 0.25
                            + 0.75
                                * (t * 0.9 + (col + row) as f32 * 0.45)
                                    .sin()
                                    .max(0.0);
                        push_bg(
                            out,
                            cx,
                            cy,
                            r * 0.88,
                            0.0,
                            (base_alpha * 0.55 * pulse).clamp(0.0, 1.0),
                            spec.palette[(col + row) % 3],
                            BG_SHAPE_HEX,
                        );
                    }
                }
            }
            BgMode::Neural => {
                let count = active_entities.min(40);
                let link_dist = (w * 0.18).min(170.0);
                let link_dist_sq = link_dist * link_dist;
                let step = dt_ms * 0.06 * spec.speed;

                for i in 0..count {
                    let e = &mut self.entities[i];
                    e.x += e.vx * step;
                    e.y += e.vy * step;
                    if e.x < 0.0 || e.x > w {
                        e.vx = -e.vx;
                        e.x = e.x.clamp(0.0, w);
                    }
                    if e.y < 0.0 || e.y > h {
                        e.vy = -e.vy;
                        e.y = e.y.clamp(0.0, h);
                    }
                }

                let mut links_emitted = 0usize;
                for i in 0..count {
                    let ax = self.entities[i].x;
                    let ay = self.entities[i].y;
                    for j in (i + 1)..count {
                        if links_emitted >= 64 {
                            break;
                        }
                        let bx = self.entities[j].x;
                        let by = self.entities[j].y;
                        let ddx = ax - bx;
                        let ddy = ay - by;
                        let d_sq = ddx * ddx + ddy * ddy;
                        if d_sq < link_dist_sq {
                            let alpha = base_alpha * (1.0 - d_sq.sqrt() / link_dist) * 0.7;
                            push_bg(
                                out,
                                ax,
                                ay,
                                bx,
                                by,
                                alpha.clamp(0.0, 1.0),
                                spec.palette[1],
                                BG_SHAPE_GRID_LINE,
                            );
                            links_emitted += 1;
                        }
                    }
                    let e = &self.entities[i];
                    push_bg(
                        out,
                        e.x,
                        e.y,
                        e.size,
                        0.0,
                        base_alpha,
                        spec.palette[e.color_idx as usize % 3],
                        BG_SHAPE_ORB,
                    );
                }
            }
            BgMode::Matrix => {
                let count = active_entities.min(48);
                let step = dt_ms * 0.065 * spec.speed;
                for i in 0..count {
                    let e = &mut self.entities[i];
                    e.y += e.vy * step;
                    if e.y > h + 20.0 {
                        e.y = -20.0;
                        e.x = rng.range(0.0, w);
                    }
                    let ch = e.char_code.wrapping_add(((t * 4.0 + i as f32).floor() as u8) % 8);
                    push_bg(
                        out,
                        e.x,
                        e.y,
                        e.size,
                        ch as f32,
                        (base_alpha * 0.85).clamp(0.0, 1.0),
                        spec.palette[e.color_idx as usize % 3],
                        BG_SHAPE_MATRIX_GLYPH,
                    );
                }
            }
            BgMode::Meteors => {
                let count = ((active_entities as f32 * 0.35).floor() as usize).clamp(6, 24);
                let step = dt_ms * 0.065 * spec.speed;
                for i in 0..count {
                    let e = &mut self.entities[i];
                    e.x += e.vx * step;
                    e.y += e.vy * step;
                    if e.x < -80.0 || e.y > h + 80.0 {
                        e.x = w * (0.2 + rng.next_f32() * 1.1);
                        e.y = -30.0 - rng.next_f32() * 140.0;
                    }
                    let tail_x = e.x - e.vx * 8.0;
                    let tail_y = e.y - e.vy * 8.0;
                    push_bg(
                        out,
                        e.x,
                        e.y,
                        tail_x,
                        tail_y,
                        base_alpha,
                        spec.palette[e.color_idx as usize % 3],
                        BG_SHAPE_STREAK,
                    );
                }
            }
            BgMode::Starfield => {
                let count = active_entities.min(75);
                let cx = w * 0.5;
                let cy = h * 0.5;
                let step = dt_ms * 0.000_35 * spec.speed;
                for i in 0..count {
                    let e = &mut self.entities[i];
                    e.z -= step * e.speed;
                    if e.z <= 0.06 {
                        e.z = 1.0;
                        e.x = rng.range(0.0, w);
                        e.y = rng.range(0.0, h);
                    }
                    let sx = cx + (e.x - cx) / e.z;
                    let sy = cy + (e.y - cy) / e.z;
                    if sx < 0.0 || sx > w || sy < 0.0 || sy > h {
                        continue;
                    }
                    let radius = ((1.0 - e.z) * 3.2).max(0.7);
                    let alpha = (base_alpha * (1.0 - e.z * 0.6)).clamp(0.0, 1.0);
                    push_bg(
                        out,
                        sx,
                        sy,
                        radius,
                        0.0,
                        alpha,
                        spec.palette[e.color_idx as usize % 3],
                        if i % 5 == 0 {
                            BG_SHAPE_STAR4
                        } else {
                            BG_SHAPE_ORB
                        },
                    );
                }
            }
            BgMode::Prism => {
                let count = active_entities.min(24);
                let step = dt_ms * 0.05 * spec.speed;
                for i in 0..count {
                    let e = &mut self.entities[i];
                    e.x += e.vx * step;
                    e.y += e.vy * step;
                    if e.x < -40.0 {
                        e.x = w + 40.0;
                    } else if e.x > w + 40.0 {
                        e.x = -40.0;
                    }
                    if e.y < -40.0 {
                        e.y = h + 40.0;
                    } else if e.y > h + 40.0 {
                        e.y = -40.0;
                    }
                    let rot = t * 0.4 * e.speed + e.phase;
                    push_bg(
                        out,
                        e.x,
                        e.y,
                        e.size,
                        rot,
                        (base_alpha * 0.65).clamp(0.0, 1.0),
                        spec.palette[e.color_idx as usize % 3],
                        BG_SHAPE_PRISM_TRI,
                    );
                }
            }
            BgMode::Sakura
            | BgMode::Snow
            | BgMode::Embers
            | BgMode::Fireflies
            | BgMode::Bubbles => {
                let step = dt_ms * 0.06 * spec.speed;
                for i in 0..active_entities {
                    let e = &mut self.entities[i];
                    let sway = (t * 1.4 + e.phase).sin() * 0.45;
                    e.x += (e.vx + sway) * step;
                    e.y += e.vy * step;
                    if e.y > h + 20.0 {
                        e.y = -20.0;
                        e.x = rng.range(0.0, w);
                    } else if e.y < -20.0 {
                        e.y = h + 20.0;
                        e.x = rng.range(0.0, w);
                    }
                    if e.x < -20.0 {
                        e.x = w + 20.0;
                    } else if e.x > w + 20.0 {
                        e.x = -20.0;
                    }

                    let col = spec.palette[e.color_idx as usize % 3];
                    match spec.mode {
                        BgMode::Sakura => {
                            push_bg(
                                out,
                                e.x,
                                e.y,
                                e.size,
                                t * e.speed + e.phase,
                                base_alpha,
                                col,
                                BG_SHAPE_PETAL,
                            );
                        }
                        BgMode::Bubbles => {
                            push_bg(
                                out,
                                e.x,
                                e.y,
                                e.size,
                                0.0,
                                (base_alpha * 0.8).clamp(0.0, 1.0),
                                col,
                                BG_SHAPE_RING,
                            );
                        }
                        BgMode::Fireflies => {
                            let pulse = 0.25 + 0.75 * (t * 2.1 + e.phase).sin().abs();
                            push_bg(
                                out,
                                e.x,
                                e.y,
                                e.size,
                                0.0,
                                (base_alpha * pulse).clamp(0.0, 1.0),
                                col,
                                BG_SHAPE_ORB,
                            );
                        }
                        _ => {
                            push_bg(out, e.x, e.y, e.size, 0.0, base_alpha, col, BG_SHAPE_ORB);
                        }
                    }
                }
            }
        }
    }
}

impl Default for AmbientPool {
    fn default() -> Self {
        Self::new()
    }
}

#[inline]
#[allow(clippy::too_many_arguments)]
fn push_bg(
    out: &mut Vec<f32>,
    x: f32,
    y: f32,
    size_or_x2: f32,
    rot_or_y2: f32,
    alpha: f32,
    color_rgb_packed: f32,
    shape: f32,
) {
    out.extend_from_slice(&[
        CMD_KIND_BG,
        x,
        y,
        size_or_x2,
        rot_or_y2,
        alpha,
        color_rgb_packed,
        shape,
    ]);
}
