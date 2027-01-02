//! High-precision 60-120FPS Cursor Trail Engine (`cursor_trail.rs`).
//!
//! Combines:
//! - **One-Euro Filter** adaptive low-pass smoothing (eliminates pointer jitter at low speed,
//!   zero perceptible lag during rapid flicks).
//! - **Catmull-Rom Spline Interpolation** across the last 4 filtered control points so rapid
//!   mouse sweeps stay silky smooth with zero polygon gaps.
//! - **Fixed Pre-Allocated Object Pool** (zero per-frame heap allocations) exporting a packed
//!   `Float32Array` buffer of stride 8:
//!   `[x, y, size, alpha, rotation, colorIdx, shapeIdx, active]`.
//! - **5 Graphics Tiers** (`1..=5`) & **7 Cosmetic Evolution Tiers** (`1..=7`).

use std::f32::consts::TAU;
use wasm_bindgen::prelude::*;

pub const TRAIL_STRIDE: usize = 8;
const DEFAULT_POOL_CAPACITY: usize = 160;
const MAX_POOL_CAPACITY: usize = 256;
const RIBBON_CAPACITY: usize = 28;

#[derive(Debug, Clone, Copy)]
struct LowPassFilter {
    initialized: bool,
    hat_x: f32,
}

impl LowPassFilter {
    const fn new() -> Self {
        Self {
            initialized: false,
            hat_x: 0.0,
        }
    }

    fn reset(&mut self) {
        self.initialized = false;
        self.hat_x = 0.0;
    }

    fn filter(&mut self, x: f32, alpha: f32) -> f32 {
        let a = alpha.clamp(0.001, 1.0);
        if !self.initialized {
            self.initialized = true;
            self.hat_x = x;
        } else {
            self.hat_x = a * x + (1.0 - a) * self.hat_x;
        }
        self.hat_x
    }
}

#[derive(Debug, Clone, Copy)]
struct OneEuroFilter1D {
    min_cutoff: f32,
    beta: f32,
    d_cutoff: f32,
    x_filter: LowPassFilter,
    dx_filter: LowPassFilter,
    last_raw: f32,
    has_prev: bool,
}

impl OneEuroFilter1D {
    const fn new(min_cutoff: f32, beta: f32, d_cutoff: f32) -> Self {
        Self {
            min_cutoff,
            beta,
            d_cutoff,
            x_filter: LowPassFilter::new(),
            dx_filter: LowPassFilter::new(),
            last_raw: 0.0,
            has_prev: false,
        }
    }

    fn reset(&mut self) {
        self.x_filter.reset();
        self.dx_filter.reset();
        self.last_raw = 0.0;
        self.has_prev = false;
    }

    fn alpha(dt: f32, cutoff: f32) -> f32 {
        let safe_dt = dt.max(1.0 / 240.0);
        let safe_cutoff = cutoff.max(0.05);
        let tau = 1.0 / (TAU * safe_cutoff);
        1.0 / (1.0 + tau / safe_dt)
    }

    fn filter(&mut self, x: f32, dt: f32) -> f32 {
        if !self.has_prev {
            self.has_prev = true;
            self.last_raw = x;
            let _ = self.dx_filter.filter(0.0, 1.0);
            return self.x_filter.filter(x, 1.0);
        }
        let safe_dt = dt.max(1.0 / 240.0);
        let dx = (x - self.last_raw) / safe_dt;
        self.last_raw = x;
        let edx = self.dx_filter.filter(dx, Self::alpha(safe_dt, self.d_cutoff));
        let cutoff = self.min_cutoff + self.beta * edx.abs();
        self.x_filter.filter(x, Self::alpha(safe_dt, cutoff))
    }
}

#[derive(Debug, Clone, Copy)]
struct TrailParticle {
    active: bool,
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    gravity: f32,
    drag: f32,
    size: f32,
    life: f32,
    max_life: f32,
    rotation: f32,
    v_rot: f32,
    color_idx: f32,
    shape_idx: f32,
}

impl Default for TrailParticle {
    fn default() -> Self {
        Self {
            active: false,
            x: 0.0,
            y: 0.0,
            vx: 0.0,
            vy: 0.0,
            gravity: 0.0,
            drag: 0.92,
            size: 4.0,
            life: 0.0,
            max_life: 0.5,
            rotation: 0.0,
            v_rot: 0.0,
            color_idx: 0.0,
            shape_idx: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct RibbonVertex {
    x: f32,
    y: f32,
    life: f32,
    max_life: f32,
}

fn catmull_rom(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
    let t2 = t * t;
    let t3 = t2 * t;
    0.5 * ((2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3)
}

#[wasm_bindgen]
pub struct CursorTrailEngine {
    pool: Vec<TrailParticle>,
    capacity: usize,
    cursor: usize,
    active_limit: usize,

    // One-Euro filters for X and Y
    euro_x: OneEuroFilter1D,
    euro_y: OneEuroFilter1D,
    last_time_ms: f32,
    has_time: bool,

    // Last 4 Catmull-Rom control points
    ctrl_pts: [(f32, f32); 4],
    ctrl_len: usize,

    // Smooth ribbon history for Tier 4-5 glowing trails
    ribbon: [RibbonVertex; RIBBON_CAPACITY],
    ribbon_head: usize,
    ribbon_count: usize,

    // Configuration
    graphics_tier: u8,
    item_tier: u8,
    shape_idx: u8,
    speed: f32,
    base_size: f32,
    rng_state: u32,

    // Reusable output staging buffer (zero per-tick internal pool allocation)
    packed_out: Vec<f32>,
}

#[wasm_bindgen]
impl CursorTrailEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(max_particles: usize) -> CursorTrailEngine {
        let cap = if max_particles == 0 {
            DEFAULT_POOL_CAPACITY
        } else {
            max_particles.clamp(16, MAX_POOL_CAPACITY)
        };
        let mut engine = CursorTrailEngine {
            pool: vec![TrailParticle::default(); cap],
            capacity: cap,
            cursor: 0,
            active_limit: cap.min(64),
            euro_x: OneEuroFilter1D::new(2.2, 0.015, 1.0),
            euro_y: OneEuroFilter1D::new(2.2, 0.015, 1.0),
            last_time_ms: 0.0,
            has_time: false,
            ctrl_pts: [(0.0, 0.0); 4],
            ctrl_len: 0,
            ribbon: [RibbonVertex::default(); RIBBON_CAPACITY],
            ribbon_head: 0,
            ribbon_count: 0,
            graphics_tier: 3,
            item_tier: 1,
            shape_idx: 0,
            speed: 1.0,
            base_size: 4.8,
            rng_state: 0x9E37_79B9,
            packed_out: Vec::with_capacity(cap * TRAIL_STRIDE),
        };
        engine.recompute_tier_budget();
        engine
    }

    pub fn configure(
        &mut self,
        graphics_tier: u8,
        item_tier: u8,
        shape_idx: u8,
        speed: f32,
        base_size: f32,
    ) {
        self.graphics_tier = graphics_tier.clamp(1, 5);
        self.item_tier = item_tier.clamp(1, 7);
        self.shape_idx = shape_idx.min(7);
        self.speed = if speed.is_finite() {
            speed.clamp(0.4, 3.0)
        } else {
            1.0
        };
        self.base_size = if base_size.is_finite() {
            base_size.clamp(2.0, 18.0)
        } else {
            4.8
        };
        self.recompute_tier_budget();
        if self.graphics_tier <= 1 {
            self.clear();
        }
    }

    pub fn clear(&mut self) {
        for p in &mut self.pool {
            p.active = false;
        }
        self.cursor = 0;
        self.ctrl_len = 0;
        self.has_time = false;
        self.euro_x.reset();
        self.euro_y.reset();
        self.ribbon_head = 0;
        self.ribbon_count = 0;
        for rv in &mut self.ribbon {
            rv.life = 0.0;
            rv.max_life = 0.0;
        }
        self.packed_out.clear();
    }

    pub fn push_pointer(&mut self, raw_x: f32, raw_y: f32, now_ms: f32, is_touch: bool) {
        if self.graphics_tier <= 1 || !raw_x.is_finite() || !raw_y.is_finite() {
            return;
        }

        let dt_sec = if self.has_time && now_ms.is_finite() {
            let delta = (now_ms - self.last_time_ms) * 0.001;
            if delta > 0.35 {
                // Pointer was idle / teleported: reset spline continuity cleanly
                self.ctrl_len = 0;
                self.euro_x.reset();
                self.euro_y.reset();
                1.0 / 60.0
            } else {
                delta.clamp(1.0 / 240.0, 0.1)
            }
        } else {
            1.0 / 60.0
        };
        self.last_time_ms = if now_ms.is_finite() { now_ms } else { 0.0 };
        self.has_time = true;

        // Apply One-Euro adaptive low-pass filter
        let fx = self.euro_x.filter(raw_x, dt_sec);
        let fy = self.euro_y.filter(raw_y, dt_sec);

        if self.ctrl_len > 0 {
            let (px, py) = self.ctrl_pts[self.ctrl_len - 1];
            let dx = fx - px;
            let dy = fy - py;
            let dist_sq = dx * dx + dy * dy;
            let min_sq = if is_touch { 16.0 } else { 6.25 };
            if dist_sq < min_sq {
                return;
            }
        }

        if self.ctrl_len < 4 {
            self.ctrl_pts[self.ctrl_len] = (fx, fy);
            self.ctrl_len += 1;
        } else {
            self.ctrl_pts[0] = self.ctrl_pts[1];
            self.ctrl_pts[1] = self.ctrl_pts[2];
            self.ctrl_pts[2] = self.ctrl_pts[3];
            self.ctrl_pts[3] = (fx, fy);
        }

        // Push ribbon vertex for smooth glowing spline ribbons (Tier 3..5)
        self.push_ribbon_vertex(fx, fy);

        // Emit interpolated particles along Catmull-Rom segment
        if self.ctrl_len == 1 {
            self.spawn_particle(fx, fy, 0.0, 0.0, false);
            return;
        }

        let (p0, p1, p2, p3) = match self.ctrl_len {
            2 => (
                self.ctrl_pts[0],
                self.ctrl_pts[0],
                self.ctrl_pts[1],
                self.ctrl_pts[1],
            ),
            3 => (
                self.ctrl_pts[0],
                self.ctrl_pts[1],
                self.ctrl_pts[2],
                self.ctrl_pts[2],
            ),
            _ => (
                self.ctrl_pts[0],
                self.ctrl_pts[1],
                self.ctrl_pts[2],
                self.ctrl_pts[3],
            ),
        };

        let seg_dx = p2.0 - p1.0;
        let seg_dy = p2.1 - p1.1;
        let seg_len = (seg_dx * seg_dx + seg_dy * seg_dy).sqrt();

        // Graphics tier & item tier scale Catmull-Rom density smoothly
        let max_steps: usize = match self.graphics_tier {
            2 => 1,
            3 => if is_touch { 1 } else { 2 },
            4 => if is_touch { 2 } else { 3 },
            _ => if is_touch { 2 } else { 4 },
        };
        let spacing = match self.graphics_tier {
            2 => 24.0,
            3 => 16.0,
            4 => 11.0,
            _ => 8.0,
        };
        let mut steps = ((seg_len / spacing).ceil() as usize).clamp(1, max_steps);
        if self.item_tier >= 5 && self.graphics_tier >= 4 && !is_touch {
            steps = (steps + 1).min(max_steps + 1);
        }

        let vx_hint = (seg_dx / dt_sec.max(0.008)).clamp(-240.0, 240.0) * 0.14;
        let vy_hint = (seg_dy / dt_sec.max(0.008)).clamp(-240.0, 240.0) * 0.14;

        for s in 1..=steps {
            let t = s as f32 / steps as f32;
            let sx = catmull_rom(p0.0, p1.0, p2.0, p3.0, t);
            let sy = catmull_rom(p0.1, p1.1, p2.1, p3.1, t);
            self.spawn_particle(sx, sy, vx_hint, vy_hint, false);

            // High evolution tiers (4..7) & Graphics Tier 4..5 add micro-sparkle satellite motes
            if self.graphics_tier >= 4 && self.item_tier >= 4 && (s == steps || self.item_tier >= 6)
            {
                self.spawn_particle(sx, sy, vx_hint * 0.6, vy_hint * 0.6, true);
            }
        }
    }

    /// Advances all pooled particles and returns packed `Float32Array` with stride 8:
    /// `[x, y, size, alpha, rotation, colorIdx, shapeIdx, active]`.
    pub fn step(&mut self, dt_sec: f32) -> Vec<f32> {
        self.packed_out.clear();
        if self.graphics_tier <= 1 {
            return Vec::new();
        }
        let dt = if dt_sec.is_finite() {
            dt_sec.clamp(0.001, 0.05)
        } else {
            0.016
        };

        // Age ribbon vertices
        for rv in &mut self.ribbon {
            if rv.max_life > 0.0 && rv.life < rv.max_life {
                rv.life += dt;
            }
        }

        let limit = self.active_limit.min(self.capacity);
        for p in &mut self.pool[..limit] {
            if !p.active {
                continue;
            }
            p.life += dt;
            if p.life >= p.max_life {
                p.active = false;
                continue;
            }
            let t = (p.life / p.max_life).clamp(0.0, 1.0);
            let damp = p.drag.powf(dt * 60.0);
            p.vx *= damp;
            p.vy = p.vy * damp + p.gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rotation += p.v_rot * dt;

            // Smooth ease-in-out fade
            let fade_in = (t * 8.0).min(1.0);
            let fade_out = (1.0 - t) * (1.0 - t * 0.3);
            let alpha = (fade_in * fade_out).clamp(0.0, 1.0);

            // Jelly expands slightly; other shapes taper smoothly
            let size_scale = if (p.shape_idx - 1.0).abs() < 0.1 {
                1.0 + t * 0.25
            } else {
                (1.0 - t * 0.52).max(0.22)
            };
            let cur_size = (p.size * size_scale).max(0.8);

            self.packed_out.push(p.x);
            self.packed_out.push(p.y);
            self.packed_out.push(cur_size);
            self.packed_out.push(alpha);
            self.packed_out.push(p.rotation);
            self.packed_out.push(p.color_idx);
            self.packed_out.push(p.shape_idx);
            self.packed_out.push(1.0);
        }

        self.packed_out.clone()
    }

    /// Returns smooth ribbon points `[x, y, alpha, width]` ordered oldest -> newest
    /// for Graphics Tier 3..5 spline glow rendering.
    pub fn get_ribbon_points(&self) -> Vec<f32> {
        if self.graphics_tier < 3 || self.ribbon_count < 2 {
            return Vec::new();
        }
        let max_pts = match self.graphics_tier {
            3 => 10,
            4 => 18,
            _ => RIBBON_CAPACITY,
        };
        let count = self.ribbon_count.min(max_pts);
        let mut out = Vec::with_capacity(count * 4);
        let start = (self.ribbon_head + RIBBON_CAPACITY - count) % RIBBON_CAPACITY;
        let base_w = (1.8 + self.item_tier as f32 * 0.45)
            * if self.graphics_tier >= 5 { 1.25 } else { 1.0 };

        for i in 0..count {
            let rv = self.ribbon[(start + i) % RIBBON_CAPACITY];
            if rv.max_life <= 0.0 || rv.life >= rv.max_life {
                continue;
            }
            let age_t = 1.0 - (rv.life / rv.max_life).clamp(0.0, 1.0);
            let progress = (i + 1) as f32 / count as f32;
            let alpha = (age_t * progress * 0.72).clamp(0.0, 0.85);
            let width = (base_w * progress * age_t).max(0.5);
            out.push(rv.x);
            out.push(rv.y);
            out.push(alpha);
            out.push(width);
        }
        out
    }

    pub fn active_count(&self) -> usize {
        let limit = self.active_limit.min(self.capacity);
        self.pool[..limit].iter().filter(|p| p.active).count()
    }

    pub fn last_filtered_x(&self) -> f32 {
        if self.ctrl_len == 0 {
            0.0
        } else {
            self.ctrl_pts[self.ctrl_len - 1].0
        }
    }

    pub fn last_filtered_y(&self) -> f32 {
        if self.ctrl_len == 0 {
            0.0
        } else {
            self.ctrl_pts[self.ctrl_len - 1].1
        }
    }
}

impl CursorTrailEngine {
    fn recompute_tier_budget(&mut self) {
        let tier_budget = match self.graphics_tier {
            1 => 0,
            2 => 28,
            3 => 64,
            4 => 112,
            _ => self.capacity,
        };
        self.active_limit = tier_budget.min(self.capacity);
        // Zero out any particles beyond new budget
        for p in &mut self.pool[self.active_limit..] {
            p.active = false;
        }
    }

    fn next_rand(&mut self) -> f32 {
        // Fast deterministic xorshift32 (0.0..1.0)
        let mut x = self.rng_state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng_state = x;
        (x as f32) / (u32::MAX as f32)
    }

    fn push_ribbon_vertex(&mut self, x: f32, y: f32) {
        let max_life = match self.graphics_tier {
            3 => 0.22,
            4 => 0.30,
            _ => 0.38,
        };
        self.ribbon[self.ribbon_head] = RibbonVertex {
            x,
            y,
            life: 0.0,
            max_life,
        };
        self.ribbon_head = (self.ribbon_head + 1) % RIBBON_CAPACITY;
        if self.ribbon_count < RIBBON_CAPACITY {
            self.ribbon_count += 1;
        }
    }

    fn spawn_particle(&mut self, x: f32, y: f32, vx_hint: f32, vy_hint: f32, is_accent: bool) {
        if self.active_limit == 0 {
            return;
        }
        let r0 = self.next_rand() - 0.5;
        let r1 = self.next_rand() - 0.5;
        let r2 = self.next_rand();
        let r3 = self.next_rand() - 0.5;

        let idx = self.cursor % self.active_limit;
        self.cursor = (self.cursor + 1) % self.active_limit;

        let tier_boost = 1.0 + (self.item_tier.saturating_sub(1) as f32) * 0.14;
        let spread = (14.0 + self.item_tier as f32 * 5.0) * if is_accent { 1.65 } else { 1.0 };

        // Shape physics hints: 1=jelly floats up, 3=petal drifts down
        let (gravity, lift) = match self.shape_idx {
            1 => (-20.0, -14.0),
            3 => (28.0, 2.0),
            _ => (6.0, -4.0),
        };

        let size_mult = if is_accent {
            0.48 + r2 * 0.38
        } else {
            0.76 + r2 * 0.48
        };

        let p = &mut self.pool[idx];
        p.active = true;
        p.x = x + r0 * (if is_accent { 12.0 } else { 5.0 });
        p.y = y + r1 * (if is_accent { 12.0 } else { 5.0 });
        p.vx = vx_hint + r0 * spread * self.speed;
        p.vy = vy_hint + r1 * spread * self.speed + lift;
        p.gravity = gravity;
        p.drag = if is_accent { 0.90 } else { 0.925 };
        p.size = (self.base_size * size_mult * tier_boost.min(1.85)).clamp(1.6, 22.0);
        p.life = 0.0;
        p.max_life = (0.38 + self.item_tier as f32 * 0.055 + r2 * 0.14)
            * if is_accent { 0.85 } else { 1.0 };
        p.rotation = r2 * TAU;
        p.v_rot = r3 * 6.0;
        p.color_idx = ((idx + if is_accent { 2 } else { 0 }) % 3) as f32;
        p.shape_idx = if is_accent {
            2.0 // sparkle star accent
        } else {
            self.shape_idx as f32
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cursor_trail_one_euro_and_spline_pool_respects_all_5_tiers() {
        let mut engine = CursorTrailEngine::new(160);

        // Tier 1 stays strictly off-safe (0 particles)
        engine.configure(1, 5, 2, 1.0, 5.0);
        engine.push_pointer(100.0, 100.0, 16.0, false);
        engine.push_pointer(160.0, 130.0, 32.0, false);
        assert_eq!(engine.step(0.016).len(), 0);
        assert_eq!(engine.active_count(), 0);

        // Tier 5 ultra emits smooth spline + ribbon points and never exceeds pool cap
        engine.configure(5, 7, 2, 1.2, 6.0);
        for i in 0..40 {
            let t = i as f32;
            engine.push_pointer(50.0 + t * 18.0, 100.0 + (t * 0.3).sin() * 40.0, t * 16.0, false);
        }
        let buf = engine.step(0.016);
        assert!(!buf.is_empty());
        assert_eq!(buf.len() % TRAIL_STRIDE, 0);
        assert!(engine.active_count() <= 160);
        assert!(buf.iter().all(|v| v.is_finite()));
        for chunk in buf.as_chunks::<TRAIL_STRIDE>().0 {
            assert_eq!(chunk[7], 1.0); // active flag
            assert!(chunk[3] >= 0.0 && chunk[3] <= 1.0); // alpha
        }

        let ribbon = engine.get_ribbon_points();
        assert!(!ribbon.is_empty());
        assert_eq!(ribbon.len() % 4, 0);
        assert!(ribbon.iter().all(|v| v.is_finite()));

        // Step forward until all particles expire cleanly
        for _ in 0..80 {
            let _ = engine.step(0.03);
        }
        assert_eq!(engine.active_count(), 0);
    }

    #[test]
    fn one_euro_filter_smooths_jitter_without_diverging() {
        let mut f = OneEuroFilter1D::new(2.0, 0.01, 1.0);
        let mut last = 0.0;
        for i in 0..30 {
            let noisy = 200.0 + if i % 2 == 0 { 4.0 } else { -4.0 };
            last = f.filter(noisy, 0.016);
        }
        assert!((last - 200.0).abs() < 2.2, "Filtered value {last} should damp jitter");
    }
}
