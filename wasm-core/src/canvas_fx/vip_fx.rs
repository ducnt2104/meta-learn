//! Tier-Aware VIP Pro Procedural Particle Physics (`vip_fx`).
//!
//! Computes zero-copy stride-8 `Vec<f32>` (`Float32Array`) render buffers for VIP Pro
//! shop previews, equipped backdrops, and Evolution Tier 1..=4 interactive effects:
//! - `aurora` (Aurora 3-layer flowing ribbons + stardust)
//! - `solar_corona` (Keplerian orbital rings + golden coronal flares)
//! - `phoenix_embers` (Convective twin-wing embers + rising sparks)
//! - `neural_mesh` (Lissajous constellation nodes + pointer synaptic attraction)
//! - `crystal_burst` (6-fold symmetric prism shards + prismatic hue shimmer)
//!
//! Layout per particle (stride 8):
//! `[x_norm, y_norm, size_px, rotation_rad, alpha, rgb_packed_f32, shape_code, glow_0_to_1]`
//! where `x_norm`, `y_norm` are in `[0.0, 1.0]` normalized viewport coordinates.

use crate::canvas_fx::particles_2d::{
    SHAPE_CRYSTAL, SHAPE_DOT, SHAPE_FEATHER, SHAPE_HEX, SHAPE_PETAL, SHAPE_RIBBON_SEG, SHAPE_RING,
    SHAPE_STAR,
};
use std::f32::consts::{PI, TAU};

pub const VIP_FX_STRIDE: usize = 8;

#[inline]
fn hash_u32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7FEB_352D);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846C_A68B);
    x ^= x >> 16;
    x
}

#[inline]
fn unit_f32(seed: u32) -> f32 {
    (hash_u32(seed) >> 8) as f32 / ((1u32 << 24) as f32)
}

#[inline]
fn pack_rgb(r: u8, g: u8, b: u8) -> f32 {
    (((r as u32) << 16) | ((g as u32) << 8) | (b as u32)) as f32
}

#[inline]
fn canonical_vip_preset(preset: &str) -> &'static str {
    let p = preset.trim().to_ascii_lowercase();
    if p.contains("aurora") || p.contains("cuc_quang") {
        "aurora"
    } else if p.contains("solar") || p.contains("corona") || p.contains("eclipse") || p.contains("nhat_thuc") {
        "solar_corona"
    } else if p.contains("phoenix") || p.contains("ember") || p.contains("fire") || p.contains("phuong_hoang") {
        "phoenix_embers"
    } else if p.contains("neural") || p.contains("constellation") || p.contains("nebula") || p.contains("cyber") {
        "neural_mesh"
    } else if p.contains("crystal") || p.contains("prism") || p.contains("diamond") || p.contains("stone") {
        "crystal_burst"
    } else if p.contains("sakura") || p.contains("ocean") || p.contains("biolum") {
        "aurora"
    } else {
        "crystal_burst"
    }
}

/// Steps tier-aware VIP Pro particles in normalized `[0, 1]` viewport space with
/// adaptive frame-pacing density scaling (`quality_scale` clamped `0.35..=1.0`).
#[allow(clippy::too_many_arguments)]
pub fn vip_fx_step_particles_f32_impl(
    preset: &str,
    tier: u8,
    count: u32,
    time_sec: f32,
    pointer_x: f32,
    pointer_y: f32,
    quality_scale: f32,
) -> Vec<f32> {
    if count == 0 {
        return Vec::new();
    }

    let t = if time_sec.is_finite() {
        time_sec.rem_euclid(3600.0)
    } else {
        0.0
    };
    let q = if quality_scale.is_finite() {
        quality_scale.clamp(0.35, 1.0)
    } else {
        0.75
    };
    let tier_c = tier.clamp(1, 4);
    let tier_mult = match tier_c {
        1 => 0.72,
        2 => 0.86,
        3 => 1.0,
        _ => 1.15,
    };

    let eff_count = ((count.min(360) as f32) * q * tier_mult)
        .round()
        .clamp(1.0, 360.0) as usize;

    let px = if pointer_x.is_finite() {
        if pointer_x > 1.5 {
            (pointer_x / 1280.0).clamp(0.0, 1.0)
        } else {
            pointer_x.clamp(0.0, 1.0)
        }
    } else {
        0.5
    };
    let py = if pointer_y.is_finite() {
        if pointer_y > 1.5 {
            (pointer_y / 720.0).clamp(0.0, 1.0)
        } else {
            pointer_y.clamp(0.0, 1.0)
        }
    } else {
        0.5
    };

    let mode = canonical_vip_preset(preset);
    let mut out = Vec::with_capacity(eff_count * VIP_FX_STRIDE);

    let pointer_influence = match tier_c {
        1 => 0.02,
        2 => 0.045,
        3 => 0.085,
        _ => 0.125,
    };
    let tier_glow_boost = (tier_c as f32 - 1.0) * 0.14;
    let tier_size_scale = 0.88 + (tier_c as f32) * 0.12;

    for i in 0..eff_count {
        let idx = i as u32;
        let u0 = unit_f32(idx.wrapping_mul(73856093) ^ 0xA1B2_C3D4);
        let u1 = unit_f32(idx.wrapping_mul(19349663) ^ 0x5E6F_7081);
        let u2 = unit_f32(idx.wrapping_mul(83492791) ^ 0x1122_3344);
        let u3 = unit_f32(idx.wrapping_mul(2654435761) ^ 0x99AA_BBCC);

        let (mut x, mut y, size, rot, alpha, color, shape, glow) = match mode {
            "aurora" => {
                // 3 undulating horizontal aurora ribbon bands + Tier 4 starfield crown
                let band = (idx % 3) as f32;
                let base_x = (u0 + t * (0.04 + band * 0.015)).fract();
                let wave = (base_x * TAU * (1.5 + band * 0.45) + t * (0.85 + band * 0.25) + u1 * 2.0).sin();
                let ribbon_y = 0.24 + band * 0.22 + wave * 0.11 + (u2 - 0.5) * 0.05;
                let col = match idx % 4 {
                    0 => pack_rgb(16, 185, 129),
                    1 => pack_rgb(56, 189, 248),
                    2 => pack_rgb(168, 85, 247),
                    _ => if tier_c >= 4 { pack_rgb(254, 240, 138) } else { pack_rgb(45, 212, 191) },
                };
                let shp = if tier_c >= 3 && idx.is_multiple_of(5) {
                    SHAPE_STAR
                } else {
                    SHAPE_RIBBON_SEG
                };
                let sz = (3.2 + u3 * 4.8) * tier_size_scale;
                let al = (0.36 + 0.52 * (0.5 + 0.5 * (t * 1.4 + u1 * TAU).sin())).clamp(0.12, 0.96);
                (base_x, ribbon_y, sz, wave * 0.65, al, col, shp, (0.45 + tier_glow_boost).min(0.95))
            }
            "solar_corona" => {
                // Concentric Keplerian orbital rings + coronal flare ejections
                let ring = (idx % 3) as f32;
                let radius = 0.14 + ring * 0.11 + u2 * 0.05;
                let angular_vel = (0.55 - ring * 0.12) * if idx.is_multiple_of(2) { 1.0 } else { -0.8 };
                let angle = u0 * TAU + t * angular_vel;
                let tilt_y = 0.58 + ring * 0.12;
                let flare = if idx.is_multiple_of(6) {
                    1.0 + 0.22 * (t * 2.3 + u1 * TAU).sin().abs()
                } else {
                    1.0
                };
                let bx = 0.5 + angle.cos() * radius * flare;
                let by = 0.5 + angle.sin() * radius * tilt_y * flare;
                let col = match idx % 3 {
                    0 => pack_rgb(254, 240, 138),
                    1 => pack_rgb(245, 158, 11),
                    _ => if tier_c >= 4 { pack_rgb(255, 255, 255) } else { pack_rgb(234, 88, 12) },
                };
                let shp = if idx.is_multiple_of(7) {
                    SHAPE_RING
                } else if idx.is_multiple_of(3) {
                    SHAPE_STAR
                } else {
                    SHAPE_DOT
                };
                let sz = (2.6 + u3 * 4.4) * tier_size_scale;
                let al = (0.42 + 0.54 * (0.5 + 0.5 * (angle * 2.0 + t).cos())).clamp(0.15, 0.98);
                (bx, by, sz, angle + PI * 0.5, al, col, shp, (0.55 + tier_glow_boost).min(0.95))
            }
            "phoenix_embers" => {
                // Buoyant upward convective flame streams with twin wing curl
                let speed = 0.16 + u2 * 0.22;
                let life = (u1 + t * speed).fract();
                let by = 1.0 - life;
                let wing_side = if idx.is_multiple_of(2) { 1.0 } else { -1.0 };
                let wing_spread = (1.0 - by) * 0.36 * wing_side;
                let curl = (life * TAU * 2.0 + u0 * TAU).sin() * 0.06;
                let bx = (0.5 + wing_spread * (0.35 + u0 * 0.75) + curl).clamp(0.02, 0.98);
                let col = match idx % 4 {
                    0 => pack_rgb(254, 240, 138),
                    1 => pack_rgb(249, 115, 22),
                    2 => pack_rgb(239, 68, 68),
                    _ => if tier_c >= 3 { pack_rgb(255, 255, 255) } else { pack_rgb(251, 146, 60) },
                };
                let shp = if idx.is_multiple_of(4) {
                    SHAPE_FEATHER
                } else if idx.is_multiple_of(3) {
                    SHAPE_PETAL
                } else {
                    SHAPE_RIBBON_SEG
                };
                let sz = (2.8 + u3 * 4.6) * (1.0 - life * 0.45) * tier_size_scale;
                let al = ((1.0 - life).powf(0.75) * 0.95).clamp(0.08, 0.96);
                (bx, by, sz, wing_side * 0.5 + curl * 4.0, al, col, shp, (0.60 + tier_glow_boost).min(0.95))
            }
            "neural_mesh" => {
                // Lissajous constellation anchors with luminous energy pulse
                let cols = 6.0f32;
                let gx = ((idx % 6) as f32 + 0.5) / cols;
                let gy = (((idx / 6) % 5) as f32 + 0.5) / 5.0;
                let ox = (t * (0.65 + u2 * 0.5) + u0 * TAU).sin() * 0.055;
                let oy = (t * (0.55 + u3 * 0.45) + u1 * TAU).cos() * 0.055;
                let bx = (gx + ox).clamp(0.03, 0.97);
                let by = (gy + oy).clamp(0.03, 0.97);
                let col = match idx % 4 {
                    0 => pack_rgb(34, 211, 238),
                    1 => pack_rgb(129, 140, 248),
                    2 => pack_rgb(236, 72, 153),
                    _ => pack_rgb(255, 255, 255),
                };
                let shp = if idx.is_multiple_of(5) {
                    SHAPE_HEX
                } else if tier_c >= 3 && idx.is_multiple_of(3) {
                    SHAPE_STAR
                } else {
                    SHAPE_DOT
                };
                let pulse = 0.5 + 0.5 * (t * 2.4 + u0 * TAU).sin();
                let sz = (2.4 + u3 * 3.8 + pulse * 1.4) * tier_size_scale;
                let al = (0.35 + 0.58 * pulse).clamp(0.18, 0.96);
                (bx, by, sz, t * 0.4 + u1 * PI, al, col, shp, (0.5 + tier_glow_boost).min(0.95))
            }
            _ => {
                // "crystal_burst": 6-fold crystallographic radial prism shards
                let arm = (idx % 6) as f32;
                let base_angle = arm * (TAU / 6.0) + t * 0.32 + (u0 - 0.5) * 0.28;
                let cycle = (u1 + t * (0.28 + u2 * 0.22)).fract();
                let dist = 0.05 + cycle * 0.44;
                let bx = (0.5 + base_angle.cos() * dist).clamp(0.02, 0.98);
                let by = (0.5 + base_angle.sin() * dist).clamp(0.02, 0.98);
                let col = match (idx + (tier_c as u32)) % 5 {
                    0 => pack_rgb(103, 232, 249),
                    1 => pack_rgb(192, 132, 252),
                    2 => pack_rgb(56, 189, 248),
                    3 => pack_rgb(244, 114, 182),
                    _ => pack_rgb(254, 240, 138),
                };
                let shp = if idx.is_multiple_of(3) {
                    SHAPE_STAR
                } else {
                    SHAPE_CRYSTAL
                };
                let sz = (3.0 + u3 * 5.0) * (0.6 + 0.4 * (1.0 - cycle)) * tier_size_scale;
                let al = ((1.0 - cycle * 0.72) * 0.95).clamp(0.14, 0.96);
                (bx, by, sz, base_angle + t * 0.9, al, col, shp, (0.58 + tier_glow_boost).min(0.95))
            }
        };

        // Interactive pointer force field (scales strongly at Tier 3 & Tier 4)
        let dx = px - x;
        let dy = py - y;
        let dist_sq = dx * dx + dy * dy + 0.015;
        if dist_sq < 0.18 {
            let pull = pointer_influence * (1.0 - dist_sq / 0.18);
            // Tangential swirl + gentle attraction
            x = (x + dx * pull - dy * pull * 0.45).clamp(0.0, 1.0);
            y = (y + dy * pull + dx * pull * 0.45).clamp(0.0, 1.0);
        }

        out.push(x);
        out.push(y);
        out.push(size.clamp(1.0, 32.0));
        out.push(rot);
        out.push(alpha.clamp(0.0, 1.0));
        out.push(color);
        out.push(shape as f32);
        out.push(glow.clamp(0.0, 0.98));
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn vip_fx_presets_produce_finite_stride8_buffers_and_respect_quality_scale() {
        for preset in [
            "aurora",
            "solar_corona",
            "phoenix_embers",
            "neural_mesh",
            "crystal_burst",
        ] {
            let low = vip_fx_step_particles_f32_impl(preset, 1, 100, 1.25, 0.5, 0.5, 0.35);
            let high = vip_fx_step_particles_f32_impl(preset, 4, 100, 1.25, 0.5, 0.5, 1.0);
            assert_eq!(low.len() % VIP_FX_STRIDE, 0);
            assert_eq!(high.len() % VIP_FX_STRIDE, 0);
            assert!(high.len() > low.len());
            assert!(low.iter().all(|v| v.is_finite()));
            assert!(high.iter().all(|v| v.is_finite()));
        }
    }
}
