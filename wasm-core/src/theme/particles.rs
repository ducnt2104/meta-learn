//! Zero-Allocation Static 512-Slot Ring-Buffer Particle Engine (`Float32Array` output).
//! Each active particle is packed as 8 `f32` values: `[x, y, size, r, g, b, alpha, shape]`.

use std::cell::RefCell;

pub const MAX_PARTICLES: usize = 512;
pub const FLOATS_PER_PARTICLE: usize = 8;

const SHAPE_DOT: f32 = 0.0;
const SHAPE_RING: f32 = 1.0;
const SHAPE_STAR: f32 = 2.0;
const SHAPE_PETAL: f32 = 3.0;
const SHAPE_RECT: f32 = 4.0;
const SHAPE_CRYSTAL: f32 = 5.0;

#[derive(Debug, Clone, Copy)]
struct ParticleSlot {
    active: bool,
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    ax: f32,
    ay: f32,
    drag: f32,
    size: f32,
    end_size: f32,
    r: f32,
    g: f32,
    b: f32,
    base_alpha: f32,
    shape: f32,
    age_ms: f32,
    life_ms: f32,
}

impl ParticleSlot {
    const fn empty() -> Self {
        Self {
            active: false,
            x: 0.0,
            y: 0.0,
            vx: 0.0,
            vy: 0.0,
            ax: 0.0,
            ay: 0.0,
            drag: 0.99,
            size: 4.0,
            end_size: 0.0,
            r: 1.0,
            g: 1.0,
            b: 1.0,
            base_alpha: 1.0,
            shape: SHAPE_DOT,
            age_ms: 0.0,
            life_ms: 600.0,
        }
    }
}

struct ParticleRing {
    slots: [ParticleSlot; MAX_PARTICLES],
    cursor: usize,
    rng: u64,
    scratch: Vec<f32>,
}

impl ParticleRing {
    fn new() -> Self {
        Self {
            slots: [ParticleSlot::empty(); MAX_PARTICLES],
            cursor: 0,
            rng: 0x9E37_79B9_7F4A_7C15,
            scratch: Vec::with_capacity(MAX_PARTICLES * FLOATS_PER_PARTICLE),
        }
    }

    #[inline]
    fn next_u32(&mut self) -> u32 {
        let mut x = self.rng;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.rng = x;
        (x >> 32) as u32
    }

    #[inline]
    fn next_f32(&mut self) -> f32 {
        (self.next_u32() as f32) / (u32::MAX as f32)
    }

    #[inline]
    fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.next_f32()
    }

    fn clear(&mut self) {
        for slot in &mut self.slots {
            slot.active = false;
        }
        self.cursor = 0;
        self.scratch.clear();
    }

    fn spawn_burst(
        &mut self,
        preset: &str,
        x: f32,
        y: f32,
        count: u32,
        palette_csv: &str,
    ) -> u32 {
        let clamped_count = (count as usize).min(MAX_PARTICLES);
        if clamped_count == 0 || !x.is_finite() || !y.is_finite() {
            return 0;
        }

        let mut palette: [(f32, f32, f32); 8] = [(0.39, 0.40, 0.95); 8];
        let mut pal_len = parse_palette_csv(palette_csv, &mut palette);
        let preset_norm = preset.trim().to_ascii_lowercase();

        if pal_len == 0 {
            pal_len = default_preset_palette(&preset_norm, &mut palette);
        }

        let two_pi = std::f32::consts::TAU;
        let mut spawned = 0u32;

        for i in 0..clamped_count {
            let color = palette[i % pal_len];
            let angle = match preset_norm.as_str() {
                "confetti" | "gold-confetti" | "confetti_cannon" => {
                    self.range(-std::f32::consts::PI * 0.85, -std::f32::consts::PI * 0.15)
                }
                "aurora" => self.range(-0.35, 0.35),
                _ => (i as f32 / clamped_count as f32) * two_pi + self.range(-0.22, 0.22),
            };

            let (speed, ay, drag, size, end_size, life_ms, shape, alpha) = match preset_norm.as_str() {
                "ripple" => (
                    self.range(8.0, 28.0),
                    0.0,
                    0.96,
                    self.range(6.0, 12.0),
                    self.range(38.0, 62.0),
                    self.range(360.0, 520.0),
                    SHAPE_RING,
                    0.85,
                ),
                "neon-pulse" | "neon_pulse" => (
                    self.range(80.0, 210.0),
                    0.0,
                    0.94,
                    self.range(3.5, 7.5),
                    1.0,
                    self.range(320.0, 560.0),
                    SHAPE_CRYSTAL,
                    0.95,
                ),
                "starlight" | "sparkle" => (
                    self.range(45.0, 165.0),
                    35.0,
                    0.95,
                    self.range(4.0, 8.5),
                    0.5,
                    self.range(450.0, 850.0),
                    SHAPE_STAR,
                    0.98,
                ),
                "confetti" | "gold-confetti" | "confetti_cannon" => (
                    self.range(180.0, 420.0),
                    480.0,
                    0.985,
                    self.range(5.0, 10.0),
                    3.0,
                    self.range(900.0, 1650.0),
                    SHAPE_RECT,
                    0.96,
                ),
                "aurora" => (
                    self.range(35.0, 115.0),
                    -22.0,
                    0.985,
                    self.range(7.0, 16.0),
                    2.0,
                    self.range(950.0, 1800.0),
                    SHAPE_DOT,
                    0.75,
                ),
                "fireworks" | "galaxy-fireworks" | "galaxy_fireworks" => (
                    self.range(110.0, 340.0),
                    210.0,
                    0.965,
                    self.range(3.5, 7.5),
                    0.4,
                    self.range(750.0, 1350.0),
                    if i % 3 == 0 { SHAPE_STAR } else { SHAPE_DOT },
                    1.0,
                ),
                "petals" | "sakura" => (
                    self.range(45.0, 150.0),
                    90.0,
                    0.98,
                    self.range(5.0, 9.5),
                    2.5,
                    self.range(850.0, 1550.0),
                    SHAPE_PETAL,
                    0.92,
                ),
                _ => (
                    self.range(60.0, 220.0),
                    140.0,
                    0.96,
                    self.range(3.5, 7.5),
                    0.5,
                    self.range(450.0, 950.0),
                    SHAPE_DOT,
                    0.95,
                ),
            };

            let slot = &mut self.slots[self.cursor];
            *slot = ParticleSlot {
                active: true,
                x,
                y,
                vx: angle.cos() * speed,
                vy: angle.sin() * speed,
                ax: 0.0,
                ay,
                drag,
                size,
                end_size,
                r: color.0,
                g: color.1,
                b: color.2,
                base_alpha: alpha,
                shape,
                age_ms: 0.0,
                life_ms,
            };

            self.cursor = (self.cursor + 1) % MAX_PARTICLES;
            spawned += 1;
        }

        spawned
    }

    fn step(&mut self, dt_ms: f32, width: f32, height: f32) -> Vec<f32> {
        let dt = if dt_ms.is_finite() {
            dt_ms.clamp(0.0, 100.0)
        } else {
            16.67
        };
        let dt_s = dt * 0.001;
        let drag_pow = dt / 16.666_666;
        let has_bounds = width.is_finite() && height.is_finite() && width > 0.0 && height > 0.0;
        let margin = 80.0;

        self.scratch.clear();

        for slot in &mut self.slots {
            if !slot.active {
                continue;
            }
            slot.age_ms += dt;
            if slot.age_ms >= slot.life_ms {
                slot.active = false;
                continue;
            }

            let damping = slot.drag.powf(drag_pow);
            slot.vx = (slot.vx + slot.ax * dt_s) * damping;
            slot.vy = (slot.vy + slot.ay * dt_s) * damping;
            slot.x += slot.vx * dt_s;
            slot.y += slot.vy * dt_s;

            if has_bounds
                && (slot.x < -margin
                    || slot.x > width + margin
                    || slot.y < -margin
                    || slot.y > height + margin)
            {
                slot.active = false;
                continue;
            }

            let progress = (slot.age_ms / slot.life_ms).clamp(0.0, 1.0);
            let cur_size = slot.size + (slot.end_size - slot.size) * progress;
            let fade = 1.0 - progress * progress;
            let cur_alpha = (slot.base_alpha * fade).clamp(0.0, 1.0);

            self.scratch.push(slot.x);
            self.scratch.push(slot.y);
            self.scratch.push(cur_size.max(0.25));
            self.scratch.push(slot.r);
            self.scratch.push(slot.g);
            self.scratch.push(slot.b);
            self.scratch.push(cur_alpha);
            self.scratch.push(slot.shape);
        }

        // Return packed slice copy for wasm-bindgen Float32Array (internal ring & scratch remain statically reused)
        self.scratch.clone()
    }
}

fn parse_hex_color(raw: &str) -> Option<(f32, f32, f32)> {
    let s = raw.trim().strip_prefix('#').unwrap_or(raw.trim());
    if s.len() == 6 {
        let r = u8::from_str_radix(&s[0..2], 16).ok()? as f32 / 255.0;
        let g = u8::from_str_radix(&s[2..4], 16).ok()? as f32 / 255.0;
        let b = u8::from_str_radix(&s[4..6], 16).ok()? as f32 / 255.0;
        return Some((r, g, b));
    }
    if s.len() == 3 {
        let r = u8::from_str_radix(&s[0..1], 16).ok()? as f32 / 15.0;
        let g = u8::from_str_radix(&s[1..2], 16).ok()? as f32 / 15.0;
        let b = u8::from_str_radix(&s[2..3], 16).ok()? as f32 / 15.0;
        return Some((r, g, b));
    }
    None
}

fn parse_palette_csv(csv: &str, out: &mut [(f32, f32, f32); 8]) -> usize {
    let mut len = 0usize;
    for part in csv.split(',') {
        if len >= out.len() {
            break;
        }
        if let Some(rgb) = parse_hex_color(part) {
            out[len] = rgb;
            len += 1;
        }
    }
    len
}

fn default_preset_palette(preset: &str, out: &mut [(f32, f32, f32); 8]) -> usize {
    let hexes: &[&str] = match preset {
        "gold-confetti" | "starlight" => &["#F59E0B", "#FDE047", "#FB923C", "#FEF08A"],
        "aurora" => &["#10B981", "#22D3EE", "#A855F7", "#38BDF8"],
        "galaxy-fireworks" | "galaxy_fireworks" | "fireworks" => {
            &["#EC4899", "#6366F1", "#FBBF24", "#22D3EE"]
        }
        "neon-pulse" | "neon_pulse" => &["#EC4899", "#22D3EE", "#A855F7"],
        "ripple" => &["#0EA5E9", "#38BDF8", "#6366F1"],
        "petals" | "sakura" => &["#F472B6", "#FBCFE8", "#FB7185"],
        _ => &["#6366F1", "#10B981", "#F59E0B", "#38BDF8"],
    };
    let mut len = 0usize;
    for h in hexes {
        if len >= out.len() {
            break;
        }
        if let Some(rgb) = parse_hex_color(h) {
            out[len] = rgb;
            len += 1;
        }
    }
    len.max(1)
}

thread_local! {
    static PARTICLE_RING: RefCell<ParticleRing> = RefCell::new(ParticleRing::new());
}

pub fn particles_spawn_burst_impl(
    preset: &str,
    x: f32,
    y: f32,
    count: u32,
    palette_csv: &str,
) -> u32 {
    PARTICLE_RING.with(|cell| cell.borrow_mut().spawn_burst(preset, x, y, count, palette_csv))
}

pub fn particles_step_f32_impl(dt_ms: f32, width: f32, height: f32) -> Vec<f32> {
    PARTICLE_RING.with(|cell| cell.borrow_mut().step(dt_ms, width, height))
}

pub fn particles_clear_impl() {
    PARTICLE_RING.with(|cell| cell.borrow_mut().clear());
}
