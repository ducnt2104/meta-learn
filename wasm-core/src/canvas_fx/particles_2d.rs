//! 360-Slot Pre-Allocated 2D Particle Pool + 48-Slot Cursor Trail Ribbon +
//! Quadratic Bézier Coin-Fly Physics (`cmd_kind = 2.0` & `cmd_kind = 3.0`).

use super::{XorShift64, CMD_KIND_PARTICLE, CMD_KIND_TRAIL};
use std::f32::consts::TAU;

pub const MAX_PARTICLES_2D: usize = 360;
pub const MAX_TRAIL_POINTS_2D: usize = 48;

// Exact shape codes matching `canvasEngine.ts` (0..=16)
pub const SHAPE_DOT: u8 = 0;
pub const SHAPE_RING: u8 = 1;
pub const SHAPE_STAR: u8 = 2;
pub const SHAPE_PETAL: u8 = 3;
pub const SHAPE_RECT: u8 = 4;
pub const SHAPE_CRYSTAL: u8 = 5;
pub const SHAPE_HEART: u8 = 6;
pub const SHAPE_FEATHER: u8 = 7;
pub const SHAPE_BINARY: u8 = 8;
pub const SHAPE_HEX: u8 = 9;
pub const SHAPE_BOLT: u8 = 10;
pub const SHAPE_SLASH: u8 = 11;
pub const SHAPE_BUTTERFLY: u8 = 12;
pub const SHAPE_COIN: u8 = 13;
pub const SHAPE_RIBBON_SEG: u8 = 14;
pub const SHAPE_MAGIC_RING: u8 = 15;
pub const SHAPE_LOTUS_PETAL: u8 = 16;

#[derive(Debug, Clone)]
pub struct CursorTrailSpec {
    pub style: String,
    pub colors: Vec<f32>,
    pub size: f32,
    pub life_ms: f32,
    pub gravity: f32,
    pub glow: f32,
}

impl Default for CursorTrailSpec {
    fn default() -> Self {
        Self {
            style: "sparkles".to_string(),
            colors: vec![0x38BDF8 as f32, 0x818CF8 as f32],
            size: 4.0,
            life_ms: 360.0,
            gravity: 0.02,
            glow: 0.5,
        }
    }
}

impl CursorTrailSpec {
    pub fn from_parts(
        style: &str,
        colors: Vec<f32>,
        size: f32,
        life_ms: f32,
        gravity: f32,
        glow: f32,
    ) -> Self {
        Self {
            style: style.trim().to_ascii_lowercase(),
            colors: if colors.is_empty() {
                vec![0x38BDF8 as f32]
            } else {
                colors
            },
            size: size.clamp(1.0, 32.0),
            life_ms: life_ms.clamp(80.0, 3000.0),
            gravity: gravity.clamp(-1.0, 1.0),
            glow: glow.clamp(0.0, 1.0),
        }
    }
}

#[derive(Debug, Clone)]
pub struct ClickBurstSpec {
    pub burst: String,
    pub colors: Vec<f32>,
    pub count: u32,
    pub radius: f32,
    pub life_ms: f32,
}

impl Default for ClickBurstSpec {
    fn default() -> Self {
        Self {
            burst: "radar".to_string(),
            colors: vec![0x38BDF8 as f32, 0x22D3EE as f32],
            count: 14,
            radius: 52.0,
            life_ms: 460.0,
        }
    }
}

impl ClickBurstSpec {
    pub fn from_parts(
        burst: &str,
        colors: Vec<f32>,
        count: u32,
        radius: f32,
        life_ms: f32,
    ) -> Self {
        Self {
            burst: burst.trim().to_ascii_lowercase(),
            colors: if colors.is_empty() {
                vec![0x38BDF8 as f32]
            } else {
                colors
            },
            count: count.clamp(4, 96),
            radius: radius.clamp(12.0, 320.0),
            life_ms: life_ms.clamp(120.0, 3000.0),
        }
    }
}

#[derive(Debug, Clone)]
pub struct TaskEffectSpec {
    pub pattern: String,
    pub colors: Vec<f32>,
    pub count: u32,
    pub screen_shake: bool,
    pub duration_ms: f32,
}

impl Default for TaskEffectSpec {
    fn default() -> Self {
        Self {
            pattern: "fireworks".to_string(),
            colors: vec![0xFACC15 as f32, 0x38BDF8 as f32, 0xF472B6 as f32],
            count: 48,
            screen_shake: false,
            duration_ms: 1100.0,
        }
    }
}

impl TaskEffectSpec {
    pub fn from_parts(
        pattern: &str,
        colors: Vec<f32>,
        count: u32,
        screen_shake: bool,
        duration_ms: f32,
    ) -> Self {
        Self {
            pattern: pattern.trim().to_ascii_lowercase(),
            colors: if colors.is_empty() {
                vec![0xFACC15 as f32, 0x38BDF8 as f32]
            } else {
                colors
            },
            count: count.clamp(10, 180),
            screen_shake,
            duration_ms: duration_ms.clamp(300.0, 4500.0),
        }
    }
}

pub fn trail_style_for_p2(style: &str, h: u32) -> &'static str {
    match style {
        "galaxy" => if h.is_multiple_of(2) { "comet" } else { "sparkles" },
        "cyberpunk" => if h.is_multiple_of(2) { "binary" } else { "plasma" },
        "nature" => "feathers",
        "anime" => "petals",
        "ocean" => "bubbles",
        "fire" => "comet",
        "crystal" => "prism",
        "retro" => "pixels",
        "minimal" => "rings",
        _ => if h.is_multiple_of(2) { "ribbon" } else { "ink" },
    }
}

pub fn click_burst_for_p2(style: &str, h: u32) -> &'static str {
    match style {
        "galaxy" => "nova",
        "cyberpunk" => if h.is_multiple_of(2) { "glitch" } else { "shock_hex" },
        "nature" => "lotus",
        "anime" => if h.is_multiple_of(2) { "petals" } else { "hearts" },
        "ocean" => "soundwave",
        "fire" => "fire_sparks",
        "crystal" => "crystal",
        "retro" => "confetti",
        "minimal" => "radar",
        _ => "energy_ring",
    }
}

pub fn task_pattern_for_p2(style: &str, h: u32) -> &'static str {
    match style {
        "galaxy" => if h.is_multiple_of(2) { "meteor_shower" } else { "vortex" },
        "cyberpunk" => if h.is_multiple_of(2) { "lightning" } else { "energy_slash" },
        "nature" => "butterflies",
        "anime" => "ribbons",
        "ocean" => "shockwave",
        "fire" => "phoenix_feathers",
        "crystal" => "prism_shatter",
        "retro" => "confetti_cannon",
        "minimal" => "starburst",
        _ => if h.is_multiple_of(2) { "magic_circle" } else { "coin_rain" },
    }
}

pub fn direct_trail_spec(name: &str) -> Option<CursorTrailSpec> {
    let n = name.trim().to_ascii_lowercase();
    let valid = matches!(
        n.as_str(),
        "ribbon"
            | "dust"
            | "comet"
            | "plasma"
            | "bubbles"
            | "petals"
            | "ink"
            | "smoke"
            | "pixels"
            | "binary"
            | "prism"
            | "sparkles"
            | "rings"
            | "feathers"
    );
    if !valid {
        return None;
    }
    Some(CursorTrailSpec::from_parts(
        &n,
        vec![0x38BDF8 as f32, 0x818CF8 as f32, 0x22D3EE as f32],
        4.5,
        380.0,
        0.02,
        0.6,
    ))
}

pub fn direct_click_spec(name: &str) -> Option<ClickBurstSpec> {
    let n = name.trim().to_ascii_lowercase();
    let mapped = match n.as_str() {
        "radar" | "petals" | "confetti" | "lightning" | "crystal" | "energy_ring" | "hearts"
        | "nova" | "ink_splash" | "soundwave" | "glitch" | "lotus" | "shock_hex"
        | "fire_sparks" => n.as_str(),
        "sparks" => "fire_sparks",
        "hex" => "shock_hex",
        "ring" => "energy_ring",
        _ => return None,
    };
    Some(ClickBurstSpec::from_parts(
        mapped,
        vec![0x38BDF8 as f32, 0xF472B6 as f32, 0xFACC15 as f32],
        16,
        56.0,
        480.0,
    ))
}

pub fn direct_task_spec(name: &str) -> Option<TaskEffectSpec> {
    let n = name.trim().to_ascii_lowercase();
    let mapped = match n.as_str() {
        "fireworks" | "lightning" | "starburst" | "shockwave" | "butterflies" | "coin_rain"
        | "energy_slash" | "magic_circle" | "confetti_cannon" | "phoenix_feathers" | "vortex"
        | "ribbons" | "meteor_shower" | "prism_shatter" => n.as_str(),
        "confetti" => "confetti_cannon",
        "golden_fountain" => "coin_rain",
        "supernova" => "starburst",
        "phoenix" => "phoenix_feathers",
        "sakura_storm" => "butterflies",
        "level_up_pillar" => "magic_circle",
        _ => return None,
    };
    Some(TaskEffectSpec::from_parts(
        mapped,
        vec![0xFACC15 as f32, 0x38BDF8 as f32, 0xEC4899 as f32],
        54,
        false,
        1150.0,
    ))
}

#[derive(Debug, Clone, Copy)]
struct Particle2D {
    active: bool,
    shape: u8,
    aux: u8,
    is_bezier: bool,
    spawn_arrival_burst: bool,
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    ax: f32,
    ay: f32,
    size: f32,
    end_size: f32,
    alpha: f32,
    color: f32,
    age_ms: f32,
    life_ms: f32,
    rotation: f32,
    v_rot: f32,
    glow: f32,
    sx: f32,
    sy: f32,
    cx: f32,
    cy: f32,
    ex: f32,
    ey: f32,
}

impl Particle2D {
    const fn empty() -> Self {
        Self {
            active: false,
            shape: SHAPE_DOT,
            aux: 0,
            is_bezier: false,
            spawn_arrival_burst: false,
            x: 0.0,
            y: 0.0,
            vx: 0.0,
            vy: 0.0,
            ax: 0.0,
            ay: 0.0,
            size: 4.0,
            end_size: 0.0,
            alpha: 1.0,
            color: 0x38BDF8 as f32,
            age_ms: 0.0,
            life_ms: 500.0,
            rotation: 0.0,
            v_rot: 0.0,
            glow: 0.0,
            sx: 0.0,
            sy: 0.0,
            cx: 0.0,
            cy: 0.0,
            ex: 0.0,
            ey: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct TrailPoint {
    x: f32,
    y: f32,
    age_ms: f32,
    max_age_ms: f32,
    color: f32,
    size: f32,
}

impl TrailPoint {
    const fn dead() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            age_ms: 99_999.0,
            max_age_ms: 350.0,
            color: 0x38BDF8 as f32,
            size: 4.0,
        }
    }
}

pub struct ParticlePool2D {
    pool: [Particle2D; MAX_PARTICLES_2D],
    cursor: usize,
    active_count: usize,
    trails: [TrailPoint; MAX_TRAIL_POINTS_2D],
    trail_write_idx: usize,
    last_trail_x: f32,
    last_trail_y: f32,
    last_trail_ms: f32,
}

impl ParticlePool2D {
    pub const fn new() -> Self {
        Self {
            pool: [Particle2D::empty(); MAX_PARTICLES_2D],
            cursor: 0,
            active_count: 0,
            trails: [TrailPoint::dead(); MAX_TRAIL_POINTS_2D],
            trail_write_idx: 0,
            last_trail_x: -99_999.0,
            last_trail_y: -99_999.0,
            last_trail_ms: -99_999.0,
        }
    }

    pub fn active_count(&self) -> usize {
        self.active_count
    }

    pub fn clear(&mut self) {
        for p in &mut self.pool {
            p.active = false;
        }
        self.cursor = 0;
        self.active_count = 0;
        for t in &mut self.trails {
            t.age_ms = 99_999.0;
        }
        self.trail_write_idx = 0;
        self.last_trail_x = -99_999.0;
        self.last_trail_y = -99_999.0;
    }

    fn acquire(&mut self) -> &mut Particle2D {
        for offset in 0..MAX_PARTICLES_2D {
            let idx = (self.cursor + offset) % MAX_PARTICLES_2D;
            if !self.pool[idx].active {
                self.cursor = (idx + 1) % MAX_PARTICLES_2D;
                let slot = &mut self.pool[idx];
                *slot = Particle2D::empty();
                slot.active = true;
                self.active_count += 1;
                return slot;
            }
        }
        let idx = self.cursor;
        self.cursor = (self.cursor + 1) % MAX_PARTICLES_2D;
        let slot = &mut self.pool[idx];
        *slot = Particle2D::empty();
        slot.active = true;
        slot
    }

    #[allow(clippy::too_many_arguments)]
    pub fn emit_trail(
        &mut self,
        x: f32,
        y: f32,
        vx: f32,
        vy: f32,
        scale: f32,
        now_ms: f32,
        cfg: &CursorTrailSpec,
        rng: &mut XorShift64,
    ) {
        let min_interval = if scale < 0.5 { 24.0 } else { 10.0 };
        if (now_ms - self.last_trail_ms).abs() < min_interval {
            let ddx = x - self.last_trail_x;
            let ddy = y - self.last_trail_y;
            if ddx * ddx + ddy * ddy < 16.0 {
                return;
            }
        }
        let dx = if self.last_trail_x < -9000.0 {
            vx
        } else {
            x - self.last_trail_x
        };
        let dy = if self.last_trail_y < -9000.0 {
            vy
        } else {
            y - self.last_trail_y
        };
        self.last_trail_x = x;
        self.last_trail_y = y;
        self.last_trail_ms = now_ms;

        let color = cfg.colors[rng.next_usize(cfg.colors.len())];

        if cfg.style == "ribbon" || cfg.style == "ink" {
            let pt = &mut self.trails[self.trail_write_idx];
            self.trail_write_idx = (self.trail_write_idx + 1) % MAX_TRAIL_POINTS_2D;
            pt.x = x;
            pt.y = y;
            pt.age_ms = 0.0;
            pt.max_age_ms = cfg.life_ms;
            pt.color = color;
            pt.size = cfg.size;

            if cfg.style == "ink" && rng.next_f32() < 0.35 {
                let drop = self.acquire();
                drop.shape = SHAPE_DOT;
                drop.x = x + (rng.next_f32() - 0.5) * 6.0;
                drop.y = y + (rng.next_f32() - 0.5) * 6.0;
                drop.vx = (rng.next_f32() - 0.5) * 0.9;
                drop.vy = 0.2 + rng.next_f32() * 0.7;
                drop.ay = cfg.gravity * 0.6;
                drop.size = cfg.size * 0.65;
                drop.end_size = 0.5;
                drop.alpha = 0.85;
                drop.color = color;
                drop.life_ms = cfg.life_ms * 0.9;
                drop.glow = cfg.glow;
            }
            return;
        }

        let emit_count = if scale >= 0.9 { 2 } else { 1 };
        for _ in 0..emit_count {
            let rx = (rng.next_f32() - 0.5) * 6.0;
            let ry = (rng.next_f32() - 0.5) * 6.0;
            let pvx = (rng.next_f32() - 0.5) * 1.4 - (dx + vx) * 0.02;
            let pvy = (rng.next_f32() - 0.5) * 1.4 - (dy + vy) * 0.02;
            let sz_mult = 0.75 + rng.next_f32() * 0.5;
            let life_mult = 0.8 + rng.next_f32() * 0.4;
            let rot = rng.range(0.0, TAU);
            let v_rot = (rng.next_f32() - 0.5) * 0.12;
            let aux = u8::from(rng.next_f32() > 0.5);

            let p = self.acquire();
            p.x = x + rx;
            p.y = y + ry;
            p.vx = pvx;
            p.vy = pvy;
            p.ay = cfg.gravity;
            p.size = cfg.size * sz_mult;
            p.end_size = if cfg.style == "rings" || cfg.style == "smoke" {
                cfg.size * 2.8
            } else {
                0.4
            };
            p.alpha = if cfg.style == "smoke" { 0.35 } else { 0.9 };
            p.color = color;
            p.life_ms = cfg.life_ms * life_mult;
            p.rotation = rot;
            p.v_rot = v_rot;
            p.glow = cfg.glow;
            p.aux = aux;

            match cfg.style.as_str() {
                "bubbles" => {
                    p.shape = SHAPE_RING;
                    p.end_size = p.size * 1.5;
                }
                "petals" => p.shape = SHAPE_PETAL,
                "pixels" => p.shape = SHAPE_RECT,
                "binary" => p.shape = SHAPE_BINARY,
                "prism" => p.shape = SHAPE_CRYSTAL,
                "sparkles" => p.shape = SHAPE_STAR,
                "rings" => {
                    p.shape = SHAPE_RING;
                    p.vx *= 0.2;
                    p.vy *= 0.2;
                }
                "feathers" => p.shape = SHAPE_FEATHER,
                "comet" => {
                    p.shape = SHAPE_RIBBON_SEG;
                    p.size = cfg.size * 1.25;
                }
                "plasma" => {
                    p.shape = SHAPE_STAR;
                    p.vx *= 1.5;
                    p.vy *= 1.5;
                }
                _ => p.shape = SHAPE_DOT,
            }
        }
    }

    pub fn emit_click(
        &mut self,
        x: f32,
        y: f32,
        scale: f32,
        cfg: &ClickBurstSpec,
        rng: &mut XorShift64,
    ) {
        let count = ((cfg.count as f32 * scale).round() as usize).clamp(4, 64);
        let pick = |i: usize| cfg.colors[i % cfg.colors.len()];

        if matches!(
            cfg.burst.as_str(),
            "radar" | "energy_ring" | "soundwave" | "shock_hex" | "nova"
        ) {
            let rings = if cfg.burst == "soundwave" || cfg.burst == "radar" {
                2
            } else {
                1
            };
            for r in 0..rings {
                let fr = r as f32;
                let ring = self.acquire();
                ring.shape = if cfg.burst == "shock_hex" {
                    SHAPE_HEX
                } else {
                    SHAPE_RING
                };
                ring.x = x;
                ring.y = y;
                ring.size = 6.0 + fr * 8.0;
                ring.end_size = cfg.radius * (1.1 + fr * 0.32);
                ring.alpha = 0.85;
                ring.color = pick(r);
                ring.life_ms = cfg.life_ms * (0.85 + fr * 0.25);
                ring.rotation = fr * 0.5;
                ring.v_rot = if cfg.burst == "shock_hex" { 0.03 } else { 0.0 };
                ring.glow = 0.55;
            }
        }

        for i in 0..count {
            let jitter = (rng.next_f32() - 0.5) * 0.35;
            let spd_rand = 10.0 + rng.next_f32() * 14.0;
            let life_rand = 0.75 + rng.next_f32() * 0.35;
            let vrot_rand = (rng.next_f32() - 0.5) * 0.16;
            let sz_rand = rng.next_f32();
            let gx_rand = (rng.next_f32() - 0.5) * 6.0;
            let gy_rand = (rng.next_f32() - 0.5) * 2.2;

            let angle = (TAU * i as f32) / (count as f32) + jitter;
            let speed = (cfg.radius / cfg.life_ms.max(180.0)) * spd_rand;
            let p = self.acquire();
            p.x = x;
            p.y = y;
            p.vx = angle.cos() * speed;
            p.vy = angle.sin() * speed;
            p.color = pick(i);
            p.life_ms = cfg.life_ms * life_rand;
            p.alpha = 0.95;
            p.rotation = angle;
            p.v_rot = vrot_rand;
            p.glow = 0.5;

            match cfg.burst.as_str() {
                "petals" => {
                    p.shape = SHAPE_PETAL;
                    p.size = 5.0 + sz_rand * 4.0;
                    p.end_size = 1.5;
                    p.ay = 0.05;
                }
                "confetti" => {
                    p.shape = SHAPE_RECT;
                    p.size = 5.0 + sz_rand * 4.0;
                    p.end_size = 2.0;
                    p.ay = 0.09;
                }
                "lightning" => {
                    p.shape = SHAPE_BOLT;
                    p.size = cfg.radius * (0.45 + sz_rand * 0.35);
                    p.end_size = p.size * 1.1;
                    p.vx *= 0.25;
                    p.vy *= 0.25;
                    p.glow = 0.8;
                }
                "crystal" => {
                    p.shape = SHAPE_CRYSTAL;
                    p.size = 6.0 + sz_rand * 5.0;
                    p.end_size = 1.0;
                    p.ay = 0.03;
                }
                "hearts" => {
                    p.shape = SHAPE_HEART;
                    p.size = 6.0 + sz_rand * 4.0;
                    p.end_size = 2.0;
                    p.vy -= 1.2;
                    p.ay = -0.02;
                }
                "nova" => {
                    p.shape = SHAPE_STAR;
                    p.size = 6.0 + sz_rand * 5.0;
                    p.end_size = 0.8;
                    p.glow = 0.85;
                }
                "ink_splash" => {
                    p.shape = SHAPE_DOT;
                    p.size = 4.0 + sz_rand * 6.0;
                    p.end_size = 1.2;
                    p.ay = 0.04;
                    p.glow = 0.15;
                }
                "glitch" => {
                    p.shape = SHAPE_RECT;
                    p.size = 8.0 + sz_rand * 8.0;
                    p.end_size = 2.0;
                    p.vx = gx_rand;
                    p.vy = gy_rand;
                    p.aux = 1;
                }
                "lotus" => {
                    p.shape = SHAPE_LOTUS_PETAL;
                    p.size = 7.0 + sz_rand * 4.0;
                    p.end_size = 2.0;
                    p.vx *= 0.65;
                    p.vy *= 0.65;
                }
                "fire_sparks" => {
                    p.shape = SHAPE_RIBBON_SEG;
                    p.size = 6.0 + sz_rand * 5.0;
                    p.end_size = 1.0;
                    p.ay = 0.07;
                    p.glow = 0.8;
                }
                _ => {
                    p.shape = SHAPE_DOT;
                    p.size = 3.5 + sz_rand * 3.0;
                    p.end_size = 0.5;
                }
            }
        }
    }

    pub fn trigger_task(
        &mut self,
        ox: f32,
        oy: f32,
        canvas_width: f32,
        scale: f32,
        cfg: &TaskEffectSpec,
        rng: &mut XorShift64,
    ) {
        let count = ((cfg.count as f32 * scale).round() as usize).clamp(12, 160);
        let pick = |i: usize| cfg.colors[i % cfg.colors.len()];

        if matches!(
            cfg.pattern.as_str(),
            "magic_circle" | "shockwave" | "starburst"
        ) {
            for r in 0..2usize {
                let fr = r as f32;
                let ring = self.acquire();
                ring.shape = if cfg.pattern == "magic_circle" {
                    SHAPE_MAGIC_RING
                } else {
                    SHAPE_RING
                };
                ring.x = ox;
                ring.y = oy;
                ring.size = 18.0 + fr * 20.0;
                ring.end_size = 150.0 + fr * 60.0;
                ring.alpha = 0.92;
                ring.color = pick(r);
                ring.life_ms = cfg.duration_ms * 0.78;
                ring.v_rot = if r == 0 { 0.04 } else { -0.03 };
                ring.glow = 0.8;
            }
        }

        if cfg.pattern == "energy_slash" {
            for s in 0..3usize {
                let fs = s as f32;
                let slash = self.acquire();
                slash.shape = SHAPE_SLASH;
                slash.x = ox + (fs - 1.0) * 28.0;
                slash.y = oy + (fs - 1.0) * 14.0;
                slash.size = 150.0 + fs * 28.0;
                slash.end_size = 220.0;
                slash.rotation = -0.65 + fs * 0.48;
                slash.alpha = 0.95;
                slash.color = pick(s);
                slash.life_ms = cfg.duration_ms * 0.52;
                slash.glow = 0.95;
            }
        }

        for i in 0..count {
            let r0 = rng.next_f32();
            let r1 = rng.next_f32();
            let r2 = rng.next_f32();
            let r3 = rng.next_f32();
            let r4 = rng.next_f32();
            let angle = (TAU * i as f32) / (count as f32) + (r0 - 0.5) * 0.4;
            let speed = 2.4 + r1 * 6.8;

            let p = self.acquire();
            p.color = pick(i);
            p.life_ms = cfg.duration_ms * (0.65 + r2 * 0.45);
            p.alpha = 1.0;
            p.rotation = r3 * TAU;
            p.v_rot = (r4 - 0.5) * 0.2;
            p.glow = 0.65;

            match cfg.pattern.as_str() {
                "confetti_cannon" => {
                    p.shape = SHAPE_RECT;
                    p.x = ox + (r0 - 0.5) * 30.0;
                    p.y = oy + 20.0;
                    p.vx = (r1 - 0.5) * 11.0;
                    p.vy = -6.0 - r2 * 9.0;
                    p.ay = 0.22;
                    p.size = 6.0 + r3 * 5.0;
                    p.end_size = 5.0;
                    p.glow = 0.2;
                }
                "coin_rain" => {
                    p.shape = SHAPE_COIN;
                    let spread = (canvas_width * 0.6).clamp(120.0, 420.0);
                    p.x = ox + (r0 - 0.5) * spread;
                    p.y = (oy - 160.0 - r1 * 140.0).max(20.0);
                    p.vx = (r2 - 0.5) * 2.4;
                    p.vy = 1.5 + r3 * 3.5;
                    p.ay = 0.16;
                    p.size = 8.0 + r4 * 4.0;
                    p.end_size = 7.0;
                    p.glow = 0.7;
                }
                "butterflies" => {
                    p.shape = SHAPE_BUTTERFLY;
                    p.x = ox + (r0 - 0.5) * 80.0;
                    p.y = oy + (r1 - 0.5) * 60.0;
                    p.vx = angle.cos() * (1.2 + r2 * 2.4);
                    p.vy = -1.2 - r3 * 2.6;
                    p.ay = -0.015;
                    p.size = 8.0 + r4 * 5.0;
                    p.end_size = 6.0;
                }
                "phoenix_feathers" => {
                    p.shape = SHAPE_FEATHER;
                    p.x = ox + (r0 - 0.5) * 100.0;
                    p.y = oy + (r1 - 0.5) * 60.0;
                    p.vx = angle.cos() * (1.5 + r2 * 3.5);
                    p.vy = -2.2 - r3 * 3.4;
                    p.ay = 0.06;
                    p.size = 9.0 + r4 * 6.0;
                    p.end_size = 4.0;
                    p.glow = 0.85;
                }
                "lightning" => {
                    p.shape = if i % 3 == 0 { SHAPE_BOLT } else { SHAPE_STAR };
                    p.x = ox;
                    p.y = oy;
                    p.vx = angle.cos() * speed * 1.1;
                    p.vy = angle.sin() * speed * 1.1;
                    p.size = if i % 3 == 0 {
                        55.0 + r2 * 45.0
                    } else {
                        5.0 + r2 * 4.0
                    };
                    p.end_size = 2.0;
                    p.glow = 0.9;
                }
                "meteor_shower" => {
                    p.shape = SHAPE_RIBBON_SEG;
                    p.x = canvas_width.max(320.0) * (0.25 + r0 * 0.85);
                    p.y = -20.0 - r1 * 140.0;
                    p.vx = -6.5 - r2 * 5.0;
                    p.vy = 4.2 + r3 * 3.8;
                    p.size = 12.0 + r4 * 10.0;
                    p.end_size = 2.0;
                    p.glow = 0.9;
                }
                "prism_shatter" => {
                    p.shape = SHAPE_CRYSTAL;
                    p.x = ox;
                    p.y = oy;
                    p.vx = angle.cos() * speed * 1.25;
                    p.vy = angle.sin() * speed * 1.25;
                    p.ay = 0.08;
                    p.size = 8.0 + r2 * 7.0;
                    p.end_size = 1.0;
                    p.glow = 0.85;
                }
                "vortex" => {
                    p.shape = SHAPE_STAR;
                    let rad = 15.0 + r0 * 40.0;
                    p.x = ox + angle.cos() * rad;
                    p.y = oy + angle.sin() * rad;
                    p.vx = -angle.sin() * speed * 1.1;
                    p.vy = angle.cos() * speed * 1.1;
                    p.aux = 1;
                    p.size = 5.0 + r2 * 5.0;
                    p.end_size = 1.0;
                }
                "ribbons" => {
                    p.shape = SHAPE_RIBBON_SEG;
                    p.x = ox;
                    p.y = oy;
                    p.vx = angle.cos() * speed;
                    p.vy = angle.sin() * speed - 2.5;
                    p.ay = 0.12;
                    p.size = 10.0 + r2 * 6.0;
                    p.end_size = 3.0;
                }
                _ => {
                    p.shape = if i % 2 == 0 { SHAPE_STAR } else { SHAPE_DOT };
                    p.x = ox;
                    p.y = oy;
                    p.vx = angle.cos() * speed * 1.15;
                    p.vy = angle.sin() * speed * 1.15;
                    p.ay = if cfg.pattern == "fireworks" {
                        0.11
                    } else {
                        0.02
                    };
                    p.size = 4.5 + r2 * 4.5;
                    p.end_size = 0.6;
                    p.glow = 0.85;
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn trigger_coin_fly(
        &mut self,
        from_x: f32,
        from_y: f32,
        to_x: f32,
        to_y: f32,
        count: u32,
        scale: f32,
        rng: &mut XorShift64,
    ) {
        let base_count = if count == 0 { 8 } else { count.clamp(1, 36) };
        let coin_count = ((base_count as f32 * scale).round() as usize).clamp(3, 28);

        for i in 0..coin_count {
            let r0 = rng.next_f32();
            let r1 = rng.next_f32();
            let r2 = rng.next_f32();
            let r3 = rng.next_f32();
            let r4 = rng.next_f32();
            let sx = from_x + (r0 - 0.5) * 28.0;
            let sy = from_y + (r1 - 0.5) * 22.0;
            let cx = (sx + to_x) * 0.5 + (r2 - 0.5) * 160.0;
            let cy = sy.min(to_y) - 70.0 - r3 * 90.0;

            let p = self.acquire();
            p.shape = SHAPE_COIN;
            p.is_bezier = true;
            p.spawn_arrival_burst = i % 3 == 0;
            p.sx = sx;
            p.sy = sy;
            p.cx = cx;
            p.cy = cy;
            p.ex = to_x;
            p.ey = to_y;
            p.x = sx;
            p.y = sy;
            p.size = 9.0;
            p.end_size = 6.0;
            p.color = 0xFACC15 as f32;
            p.alpha = 1.0;
            p.age_ms = -(i as f32) * 42.0;
            p.life_ms = 680.0 + r4 * 200.0;
            p.glow = 0.85;
            p.v_rot = 0.25;
        }
    }

    fn spawn_arrival_sparkles(&mut self, x: f32, y: f32, rng: &mut XorShift64) {
        for k in 0..3usize {
            let ang = (TAU * k as f32) / 3.0 + rng.range(-0.3, 0.3);
            let spd = rng.range(1.2, 2.8);
            let life = rng.range(200.0, 320.0);
            let sp = self.acquire();
            sp.shape = SHAPE_STAR;
            sp.x = x;
            sp.y = y;
            sp.vx = ang.cos() * spd;
            sp.vy = ang.sin() * spd;
            sp.size = 4.8;
            sp.end_size = 0.6;
            sp.alpha = 0.95;
            sp.color = if k % 2 == 0 {
                0xFDE047 as f32
            } else {
                0xF59E0B as f32
            };
            sp.life_ms = life;
            sp.glow = 0.85;
            sp.v_rot = 0.14;
        }
    }

    pub fn step_and_emit(
        &mut self,
        dt_ms: f32,
        trail_spec: Option<&CursorTrailSpec>,
        rng: &mut XorShift64,
        out: &mut Vec<f32>,
    ) {
        // 1. Continuous ribbon / ink trail segments (`cmd_kind = 2.0`)
        if let Some(cfg) = trail_spec {
            if cfg.style == "ribbon" || cfg.style == "ink" {
                let mut prev_idx: Option<usize> = None;
                for i in 0..MAX_TRAIL_POINTS_2D {
                    let idx = (self.trail_write_idx + i) % MAX_TRAIL_POINTS_2D;
                    if self.trails[idx].age_ms < self.trails[idx].max_age_ms {
                        self.trails[idx].age_ms += dt_ms;
                        let pt = self.trails[idx];
                        if pt.age_ms < pt.max_age_ms {
                            let life_ratio = (1.0 - pt.age_ms / pt.max_age_ms).clamp(0.0, 1.0);
                            if let Some(pidx) = prev_idx {
                                let prev = self.trails[pidx];
                                let dx = pt.x - prev.x;
                                let dy = pt.y - prev.y;
                                if dx * dx + dy * dy < 16_000.0 {
                                    let alpha = life_ratio
                                        * if cfg.style == "ink" { 0.65 } else { 0.78 };
                                    let width = (pt.size
                                        * life_ratio
                                        * if cfg.style == "ink" { 1.45 } else { 1.2 })
                                    .clamp(1.0, 64.0);
                                    let width_glow =
                                        (width * 100.0).round() + cfg.glow.clamp(0.0, 0.99);
                                    out.extend_from_slice(&[
                                        CMD_KIND_TRAIL,
                                        prev.x,
                                        prev.y,
                                        pt.x,
                                        pt.y,
                                        alpha.clamp(0.0, 1.0),
                                        pt.color,
                                        width_glow,
                                    ]);
                                }
                            }
                            prev_idx = Some(idx);
                        } else {
                            prev_idx = None;
                        }
                    } else {
                        prev_idx = None;
                    }
                }
            }
        }

        // 2. Pooled particles (`cmd_kind = 3.0`)
        let dt_scale = dt_ms * 0.06;
        let mut arrivals: [(f32, f32); 12] = [(0.0, 0.0); 12];
        let mut arrival_len = 0usize;
        let mut alive = 0usize;

        for i in 0..MAX_PARTICLES_2D {
            let p = &mut self.pool[i];
            if !p.active {
                continue;
            }
            p.age_ms += dt_ms;
            if p.age_ms < 0.0 {
                alive += 1;
                continue;
            }
            if p.age_ms >= p.life_ms {
                if p.is_bezier && p.spawn_arrival_burst && arrival_len < arrivals.len() {
                    arrivals[arrival_len] = (p.ex, p.ey);
                    arrival_len += 1;
                }
                p.active = false;
                continue;
            }
            alive += 1;

            let prog = (p.age_ms / p.life_ms.max(1.0)).clamp(0.0, 1.0);
            let inv = 1.0 - prog;

            if p.is_bezier {
                let ease = 1.0 - (1.0 - prog).powf(2.2);
                let om = 1.0 - ease;
                p.x = om * om * p.sx + 2.0 * om * ease * p.cx + ease * ease * p.ex;
                p.y = om * om * p.sy + 2.0 * om * ease * p.cy + ease * ease * p.ey;
            } else {
                p.vx += p.ax * dt_scale;
                p.vy += p.ay * dt_scale;
                if p.shape == SHAPE_STAR && p.aux == 1 {
                    let tmp_vx = p.vx;
                    p.vx = tmp_vx * 0.97 - p.vy * 0.06;
                    p.vy = p.vy * 0.97 + tmp_vx * 0.06;
                } else {
                    p.vx *= 0.985;
                    p.vy *= 0.985;
                }
                p.x += p.vx * dt_scale;
                p.y += p.vy * dt_scale;
            }

            p.rotation += p.v_rot * dt_scale;
            let sz = (p.size + (p.end_size - p.size) * prog).max(0.5);
            let alpha = (p.alpha * if p.is_bezier { (inv * 2.2).min(1.0) } else { inv })
                .clamp(0.0, 1.0);
            let shape_glow = (p.shape as f32) + p.glow.clamp(0.0, 0.95);

            out.extend_from_slice(&[
                CMD_KIND_PARTICLE,
                p.x,
                p.y,
                sz,
                p.rotation,
                alpha,
                p.color,
                shape_glow,
            ]);
        }

        self.active_count = alive;

        // Spawn arrival sparkle bursts when coin Bézier flight reaches t >= 1.0
        for &(ax, ay) in &arrivals[..arrival_len] {
            self.spawn_arrival_sparkles(ax, ay, rng);
        }
    }
}

impl Default for ParticlePool2D {
    fn default() -> Self {
        Self::new()
    }
}
