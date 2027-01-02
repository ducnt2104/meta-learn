#![allow(clippy::field_reassign_with_default)]

//! 2D/3D Cinematic VFX Particle Burst Engine (`vfx_burst.rs`).
//!
//! Powers fullscreen cinematic animations with 3D perspective projection (`focal / (focal + z)`):
//! 1. **7-Tier Upgrade Vortex (`trigger_upgrade_vortex` -> `trigger_upgrade_burst`)**:
//!    MLC coins & MLD diamonds spiral inward into the item core -> high-energy compression ->
//!    3D shockwave explosion revealing the new Tier (1..=7).
//! 2. **Mystery Chest Reveal (`trigger_chest_charge` -> `trigger_chest_burst`)**:
//!    Shaking chest energy -> lock shatter -> vertical rarity light beam -> 3D confetti & stars.
//!
//! Exports packed `Float32Array` stride 8 per frame:
//! `[proj_x, proj_y, proj_size, alpha, rotation, colorIdx, shapeIdx, active]`.
//! Shape legend:
//! - 0: orb / energy mote
//! - 1: gold MLC coin
//! - 2: cyan/violet MLD diamond
//! - 3: 4-point sparkle star
//! - 4: crystal shard / lock fragment
//! - 5: 3D tumbling confetti ribbon
//! - 6: light pillar beam streak
//! - 7: expanding shockwave ring

use std::f32::consts::TAU;
use wasm_bindgen::prelude::*;

pub const BURST_STRIDE: usize = 8;
const MAX_BURST_PARTICLES: usize = 420;
const FOCAL_LENGTH: f32 = 520.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ParticleMode {
    VortexInward = 0,
    Explode3D = 1,
    PillarRise = 2,
    Confetti3D = 3,
    ShockRing = 4,
}

#[derive(Debug, Clone, Copy)]
struct BurstParticle {
    active: bool,
    mode: ParticleMode,
    // 3D world position relative to center (cx, cy, 0)
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    vz: f32,
    // Polar parameters for spiral vortex
    angle: f32,
    angular_vel: f32,
    radius: f32,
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

impl Default for BurstParticle {
    fn default() -> Self {
        Self {
            active: false,
            mode: ParticleMode::Explode3D,
            x: 0.0,
            y: 0.0,
            z: 0.0,
            vx: 0.0,
            vy: 0.0,
            vz: 0.0,
            angle: 0.0,
            angular_vel: 0.0,
            radius: 0.0,
            gravity: 0.0,
            drag: 0.94,
            size: 6.0,
            life: 0.0,
            max_life: 1.0,
            rotation: 0.0,
            v_rot: 0.0,
            color_idx: 0.0,
            shape_idx: 0.0,
        }
    }
}

#[wasm_bindgen]
pub struct ParticleBurstEngine {
    pool: Vec<BurstParticle>,
    capacity: usize,
    cursor: usize,
    width: f32,
    height: f32,
    cx: f32,
    cy: f32,
    graphics_tier: u8,
    rng_state: u32,
    packed_out: Vec<f32>,
}

#[wasm_bindgen]
impl ParticleBurstEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(max_particles: usize) -> ParticleBurstEngine {
        let cap = if max_particles == 0 {
            280
        } else {
            max_particles.clamp(32, MAX_BURST_PARTICLES)
        };
        ParticleBurstEngine {
            pool: vec![BurstParticle::default(); cap],
            capacity: cap,
            cursor: 0,
            width: 1280.0,
            height: 720.0,
            cx: 640.0,
            cy: 360.0,
            graphics_tier: 4,
            rng_state: 0xA5A5_1235,
            packed_out: Vec::with_capacity(cap * BURST_STRIDE),
        }
    }

    pub fn set_viewport(&mut self, width: f32, height: f32) {
        self.width = if width.is_finite() {
            width.max(240.0)
        } else {
            1280.0
        };
        self.height = if height.is_finite() {
            height.max(240.0)
        } else {
            720.0
        };
        self.cx = self.width * 0.5;
        self.cy = self.height * 0.48;
    }

    pub fn set_graphics_tier(&mut self, tier: u8) {
        self.graphics_tier = tier.clamp(1, 5);
    }

    pub fn clear(&mut self) {
        for p in &mut self.pool {
            p.active = false;
        }
        self.cursor = 0;
        self.packed_out.clear();
    }

    /// Phase 1 & 2 of Upgrade Cinema: MLC coins, MLD diamonds & cosmic energy swirl inward into center.
    pub fn trigger_upgrade_vortex(
        &mut self,
        from_tier: u8,
        to_tier: u8,
        cost_mlc: u32,
        cost_mld: u32,
    ) {
        let scale = self.tier_density_scale();
        let target_tier = to_tier.clamp(2, 7);
        let tier_jump = target_tier.saturating_sub(from_tier.clamp(1, 6)).max(1);
        let max_r = self.width.min(self.height) * 0.48;

        // Spawn MLC gold coins spiraling from outer rim
        let coin_count = if cost_mlc > 0 {
            ((12 + target_tier as usize * 3 + tier_jump as usize * 2) as f32 * scale)
                .round()
                .max(4.0) as usize
        } else {
            0
        };
        for i in 0..coin_count {
            let angle = (TAU * i as f32) / coin_count.max(1) as f32 + self.rand_signed() * 0.3;
            let r = max_r * (0.72 + self.rand01() * 0.38);
            let z = self.rand_signed() * 140.0;
            let mut p = BurstParticle::default();
            p.active = true;
            p.mode = ParticleMode::VortexInward;
            p.angle = angle;
            p.angular_vel = 3.6 + target_tier as f32 * 0.45 + self.rand01() * 1.4;
            p.radius = r;
            p.x = angle.cos() * r;
            p.y = angle.sin() * r;
            p.z = z;
            p.vz = -z * 0.8;
            p.size = 7.5 + self.rand01() * 3.5;
            p.life = 0.0;
            p.max_life = 0.95 + self.rand01() * 0.45;
            p.rotation = self.rand01() * TAU;
            p.v_rot = 6.0 + self.rand01() * 5.0;
            p.color_idx = 0.0; // Gold / primary
            p.shape_idx = 1.0; // MLC Coin
            self.push_particle(p);
        }

        // Spawn MLD diamonds spiraling in counter-helix
        let diamond_count = if cost_mld > 0 {
            ((8 + target_tier as usize * 3) as f32 * scale)
                .round()
                .max(3.0) as usize
        } else {
            0
        };
        for i in 0..diamond_count {
            let angle = (TAU * i as f32) / diamond_count.max(1) as f32 + 0.5;
            let r = max_r * (0.65 + self.rand01() * 0.42);
            let z = -120.0 + self.rand01() * 260.0;
            let mut p = BurstParticle::default();
            p.active = true;
            p.mode = ParticleMode::VortexInward;
            p.angle = angle;
            p.angular_vel = -(4.2 + target_tier as f32 * 0.5 + self.rand01() * 1.5);
            p.radius = r;
            p.x = angle.cos() * r;
            p.y = angle.sin() * r;
            p.z = z;
            p.vz = -z * 0.85;
            p.size = 8.0 + self.rand01() * 4.0;
            p.life = 0.0;
            p.max_life = 0.9 + self.rand01() * 0.45;
            p.rotation = self.rand01() * TAU;
            p.v_rot = -7.0;
            p.color_idx = 1.0; // Diamond cyan/secondary
            p.shape_idx = 2.0; // MLD Diamond
            self.push_particle(p);
        }

        // Ambient cosmic energy motes pulling into core
        let mote_count = ((24 + target_tier as usize * 8) as f32 * scale)
            .round()
            .max(6.0) as usize;
        for _ in 0..mote_count {
            let angle = self.rand01() * TAU;
            let r = max_r * (0.45 + self.rand01() * 0.65);
            let z = self.rand_signed() * 200.0;
            let mut p = BurstParticle::default();
            p.active = true;
            p.mode = ParticleMode::VortexInward;
            p.angle = angle;
            p.angular_vel = (if self.rand01() > 0.5 { 1.0 } else { -1.0 })
                * (2.8 + self.rand01() * 3.0);
            p.radius = r;
            p.x = angle.cos() * r;
            p.y = angle.sin() * r;
            p.z = z;
            p.vz = -z * 0.9;
            p.size = 3.2 + self.rand01() * 3.8;
            p.life = 0.0;
            p.max_life = 0.8 + self.rand01() * 0.55;
            p.rotation = angle;
            p.v_rot = self.rand_signed() * 6.0;
            p.color_idx = (self.rand01() * 3.0).floor().min(2.0);
            p.shape_idx = if self.rand01() > 0.4 { 3.0 } else { 0.0 };
            self.push_particle(p);
        }
    }

    /// Phase 3 of Upgrade Cinema: Massive 3D spherical shockwave revealing the new Tier (2..=7).
    pub fn trigger_upgrade_burst(&mut self, to_tier: u8) {
        let scale = self.tier_density_scale();
        let tier = to_tier.clamp(2, 7);

        // Expanding concentric shockwave rings (1 ring for T2..3, 2 for T4..5, 3 for T6..7)
        let rings = if tier >= 6 {
            3
        } else if tier >= 4 {
            2
        } else {
            1
        };
        for r_idx in 0..rings {
            let mut ring = BurstParticle::default();
            ring.active = true;
            ring.mode = ParticleMode::ShockRing;
            ring.x = 0.0;
            ring.y = 0.0;
            ring.z = -40.0 * r_idx as f32;
            ring.size = 18.0 + r_idx as f32 * 10.0;
            ring.vx = 280.0 + tier as f32 * 48.0 + r_idx as f32 * 70.0; // expansion rate px/s
            ring.life = 0.0;
            ring.max_life = 0.72 + r_idx as f32 * 0.16;
            ring.color_idx = (r_idx % 3) as f32;
            ring.shape_idx = 7.0;
            self.push_particle(ring);
        }

        // 3D spherical particle explosion
        let count = ((42 + tier as usize * 26) as f32 * scale)
            .round()
            .max(12.0) as usize;
        for i in 0..count {
            // Fibonacci-like spherical direction with jitter for even 3D coverage
            let theta = self.rand01() * TAU;
            let phi = (1.0 - 2.0 * self.rand01()).acos();
            let speed = (150.0 + self.rand01() * (220.0 + tier as f32 * 45.0))
                * if i % 5 == 0 { 1.35 } else { 1.0 };

            let mut p = BurstParticle::default();
            p.active = true;
            p.mode = ParticleMode::Explode3D;
            p.x = self.rand_signed() * 8.0;
            p.y = self.rand_signed() * 8.0;
            p.z = self.rand_signed() * 20.0;
            p.vx = phi.sin() * theta.cos() * speed;
            p.vy = phi.sin() * theta.sin() * speed;
            p.vz = phi.cos() * speed * 0.9;
            p.gravity = if tier >= 6 { 55.0 } else { 95.0 };
            p.drag = 0.945;
            p.size = (4.2 + self.rand01() * (3.5 + tier as f32 * 0.7)).min(14.0);
            p.life = 0.0;
            p.max_life = 1.05 + self.rand01() * (0.45 + tier as f32 * 0.08);
            p.rotation = self.rand01() * TAU;
            p.v_rot = self.rand_signed() * 9.0;
            p.color_idx = (i % 3) as f32;
            p.shape_idx = match i % 5 {
                0 => 3.0, // sparkle
                1 => 4.0, // crystal shard
                2 => if tier >= 5 { 2.0 } else { 0.0 },
                3 => 5.0, // confetti ribbon
                _ => 0.0, // glowing orb
            };
            self.push_particle(p);
        }

        // Tier 5..7 vertical cosmic light beams
        if tier >= 5 && self.graphics_tier >= 2 {
            let beams = ((8 + (tier - 4) as usize * 6) as f32 * scale)
                .round()
                .max(4.0) as usize;
            for i in 0..beams {
                let mut b = BurstParticle::default();
                b.active = true;
                b.mode = ParticleMode::PillarRise;
                b.x = self.rand_signed() * (60.0 + tier as f32 * 18.0);
                b.y = self.height * 0.28 + self.rand01() * 80.0;
                b.z = self.rand_signed() * 110.0;
                b.vx = self.rand_signed() * 22.0;
                b.vy = -(220.0 + self.rand01() * 260.0);
                b.vz = 0.0;
                b.drag = 0.985;
                b.size = 4.0 + self.rand01() * 4.5;
                b.life = 0.0;
                b.max_life = 0.85 + self.rand01() * 0.55;
                b.rotation = 0.0;
                b.color_idx = (i % 3) as f32;
                b.shape_idx = 6.0; // light pillar streak
                self.push_particle(b);
            }
        }
    }

    /// Phase 1 of Chest Reveal: Rising energy embers while chest shakes & lock cracks.
    pub fn trigger_chest_charge(&mut self, rarity_rank: u8) {
        let scale = self.tier_density_scale();
        let rank = rarity_rank.clamp(1, 6);
        let count = ((16 + rank as usize * 8) as f32 * scale)
            .round()
            .max(6.0) as usize;

        for i in 0..count {
            let mut p = BurstParticle::default();
            p.active = true;
            p.mode = ParticleMode::PillarRise;
            p.x = self.rand_signed() * 85.0;
            p.y = 35.0 + self.rand01() * 45.0;
            p.z = self.rand_signed() * 80.0;
            p.vx = self.rand_signed() * 32.0;
            p.vy = -(110.0 + self.rand01() * (130.0 + rank as f32 * 25.0));
            p.vz = self.rand_signed() * 25.0;
            p.drag = 0.97;
            p.size = 3.5 + self.rand01() * 3.8;
            p.life = 0.0;
            p.max_life = 0.7 + self.rand01() * 0.5;
            p.rotation = self.rand01() * TAU;
            p.v_rot = self.rand_signed() * 5.0;
            p.color_idx = (i % 3) as f32;
            p.shape_idx = if i % 3 == 0 { 3.0 } else { 0.0 };
            self.push_particle(p);
        }
    }

    /// Phase 2 & 3 of Chest Reveal: Lock shatter + vertical rarity beam + 3D confetti burst!
    /// `rarity_rank`: 1=common/rare(blue), 2=epic(purple), 3=legendary(gold), 4=mythic(red), 5..6=supreme/limited(rainbow).
    pub fn trigger_chest_burst(&mut self, rarity_rank: u8) {
        let scale = self.tier_density_scale();
        let rank = rarity_rank.clamp(1, 6);

        // Shockwave rings
        let rings = if rank >= 4 { 3 } else if rank >= 2 { 2 } else { 1 };
        for r_idx in 0..rings {
            let mut ring = BurstParticle::default();
            ring.active = true;
            ring.mode = ParticleMode::ShockRing;
            ring.size = 16.0;
            ring.vx = 260.0 + rank as f32 * 52.0 + r_idx as f32 * 65.0;
            ring.life = 0.0;
            ring.max_life = 0.68 + r_idx as f32 * 0.14;
            ring.color_idx = (r_idx % 3) as f32;
            ring.shape_idx = 7.0;
            self.push_particle(ring);
        }

        // Vertical rarity light pillar streaks
        let beam_count = ((14 + rank as usize * 7) as f32 * scale)
            .round()
            .max(5.0) as usize;
        for i in 0..beam_count {
            let mut b = BurstParticle::default();
            b.active = true;
            b.mode = ParticleMode::PillarRise;
            b.x = self.rand_signed() * (42.0 + rank as f32 * 10.0);
            b.y = 60.0 + self.rand01() * 90.0;
            b.z = self.rand_signed() * 70.0;
            b.vx = self.rand_signed() * 14.0;
            b.vy = -(280.0 + self.rand01() * 280.0);
            b.drag = 0.99;
            b.size = 4.5 + self.rand01() * 5.0;
            b.life = 0.0;
            b.max_life = 0.8 + self.rand01() * 0.45;
            b.color_idx = (i % 3) as f32;
            b.shape_idx = 6.0;
            self.push_particle(b);
        }

        // Lock shatter shards + 3D confetti celebration
        let confetti_count = ((45 + rank as usize * 22) as f32 * scale)
            .round()
            .max(14.0) as usize;
        for i in 0..confetti_count {
            let angle = self.rand01() * TAU;
            let elev = -0.3 - self.rand01() * 1.1; // bias upward fountain
            let speed = 170.0 + self.rand01() * (240.0 + rank as f32 * 35.0);
            let mut p = BurstParticle::default();
            p.active = true;
            p.mode = ParticleMode::Confetti3D;
            p.x = self.rand_signed() * 18.0;
            p.y = self.rand_signed() * 12.0;
            p.z = self.rand_signed() * 30.0;
            p.vx = angle.cos() * speed;
            p.vy = elev * speed + self.rand_signed() * 90.0;
            p.vz = angle.sin() * speed * 0.8;
            p.gravity = 240.0;
            p.drag = 0.955;
            p.size = 5.0 + self.rand01() * 5.5;
            p.life = 0.0;
            p.max_life = 1.3 + self.rand01() * 0.8;
            p.rotation = self.rand01() * TAU;
            p.v_rot = self.rand_signed() * 11.0;
            p.color_idx = (i % 3) as f32;
            p.shape_idx = match i % 4 {
                0 => 5.0, // confetti
                1 => 3.0, // sparkle
                2 => 4.0, // lock/crystal shard
                _ => 1.0, // coin glint
            };
            self.push_particle(p);
        }
    }

    /// Steps 3D particle simulation and outputs perspective-projected packed `Float32Array` (stride 8):
    /// `[proj_x, proj_y, proj_size, alpha, rotation, colorIdx, shapeIdx, active]`.
    pub fn step(&mut self, dt_sec: f32) -> Vec<f32> {
        self.packed_out.clear();
        let dt = if dt_sec.is_finite() {
            dt_sec.clamp(0.001, 0.05)
        } else {
            0.016
        };

        for p in &mut self.pool {
            if !p.active {
                continue;
            }
            p.life += dt;
            if p.life >= p.max_life {
                p.active = false;
                continue;
            }
            let t = (p.life / p.max_life).clamp(0.0, 1.0);

            match p.mode {
                ParticleMode::VortexInward => {
                    // Accelerate angular velocity as radius compresses toward core
                    let ease_in = 1.0 - t * t;
                    let cur_r = p.radius * ease_in.max(0.01);
                    p.angle += p.angular_vel * (1.0 + t * 2.4) * dt;
                    p.x = p.angle.cos() * cur_r;
                    p.y = p.angle.sin() * cur_r;
                    p.z += p.vz * dt;
                    p.rotation += p.v_rot * dt;
                }
                ParticleMode::Explode3D | ParticleMode::Confetti3D => {
                    let damp = p.drag.powf(dt * 60.0);
                    p.vx *= damp;
                    p.vy = p.vy * damp + p.gravity * dt;
                    p.vz *= damp;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    p.z += p.vz * dt;
                    p.rotation += p.v_rot * dt;
                }
                ParticleMode::PillarRise => {
                    let damp = p.drag.powf(dt * 60.0);
                    p.vx *= damp;
                    p.vy *= damp;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    p.z += p.vz * dt;
                }
                ParticleMode::ShockRing => {
                    // Expand radius smoothly stored in `size`
                    let decel = (1.0 - t * 0.55).max(0.2);
                    p.size += p.vx * decel * dt;
                }
            }

            // Perspective 3D -> 2D projection
            let depth = (FOCAL_LENGTH + p.z).max(90.0);
            let perspective = (FOCAL_LENGTH / depth).clamp(0.35, 2.6);
            let proj_x = self.cx + p.x * perspective;
            let proj_y = self.cy + p.y * perspective;
            let proj_size = if p.mode == ParticleMode::ShockRing {
                p.size
            } else {
                (p.size * perspective * (1.0 - t * 0.35)).max(1.0)
            };

            let alpha = match p.mode {
                ParticleMode::VortexInward => ((t * 5.0).min(1.0) * (1.0 - t * 0.25)).clamp(0.0, 1.0),
                ParticleMode::ShockRing => ((1.0 - t) * (1.0 - t) * 0.92).clamp(0.0, 1.0),
                _ => ((1.0 - t) * (1.0 - t * 0.2)).clamp(0.0, 1.0),
            };

            self.packed_out.push(proj_x);
            self.packed_out.push(proj_y);
            self.packed_out.push(proj_size);
            self.packed_out.push(alpha);
            self.packed_out.push(p.rotation);
            self.packed_out.push(p.color_idx);
            self.packed_out.push(p.shape_idx);
            self.packed_out.push(1.0);
        }

        self.packed_out.clone()
    }

    pub fn active_count(&self) -> usize {
        self.pool.iter().filter(|p| p.active).count()
    }
}

impl ParticleBurstEngine {
    fn tier_density_scale(&self) -> f32 {
        match self.graphics_tier {
            1 => 0.22,
            2 => 0.45,
            3 => 0.72,
            4 => 1.0,
            _ => 1.25,
        }
    }

    fn push_particle(&mut self, p: BurstParticle) {
        let idx = self.cursor % self.capacity;
        self.cursor = (self.cursor + 1) % self.capacity;
        self.pool[idx] = p;
    }

    fn rand01(&mut self) -> f32 {
        let mut x = self.rng_state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng_state = x;
        (x as f32) / (u32::MAX as f32)
    }

    fn rand_signed(&mut self) -> f32 {
        self.rand01() * 2.0 - 1.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn upgrade_vortex_and_3d_burst_produce_valid_packed_buffers() {
        let mut engine = ParticleBurstEngine::new(320);
        engine.set_viewport(1280.0, 720.0);
        engine.set_graphics_tier(5);

        engine.trigger_upgrade_vortex(1, 7, 68500, 688);
        assert!(engine.active_count() > 30);
        let vortex_buf = engine.step(0.016);
        assert_eq!(vortex_buf.len() % BURST_STRIDE, 0);
        assert!(vortex_buf.iter().all(|v| v.is_finite()));

        engine.trigger_upgrade_burst(7);
        let burst_buf = engine.step(0.016);
        assert!(!burst_buf.is_empty());
        assert_eq!(burst_buf.len() % BURST_STRIDE, 0);
        assert!(burst_buf.iter().all(|v| v.is_finite()));
    }

    #[test]
    fn chest_reveal_charge_and_burst_scales_by_rarity_and_graphics_tier() {
        let mut low = ParticleBurstEngine::new(260);
        low.set_graphics_tier(1);
        low.trigger_chest_burst(5);
        let low_count = low.active_count();

        let mut ultra = ParticleBurstEngine::new(260);
        ultra.set_graphics_tier(5);
        ultra.trigger_chest_charge(5);
        ultra.trigger_chest_burst(5);
        let ultra_count = ultra.active_count();

        assert!(ultra_count > low_count);
        let buf = ultra.step(0.016);
        assert_eq!(buf.len() % BURST_STRIDE, 0);
        assert!(buf.iter().all(|v| v.is_finite()));
    }
}
