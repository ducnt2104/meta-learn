//! Mechanics, Thermodynamics/Nuclear, Biology Genetics/Ecology, and Electrochemistry Canvas2D Scene Compilers.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, Scene2D};
use serde::Deserialize;
use serde_json::json;
use std::f64::consts::PI;

// =========================================================================
// 1. PHYSICS MECHANICS ENGINE
//    Modes: projectile (incl. horizontal y0>0 & air drag), inclined_plane,
//    pendulum, double_pendulum (RK4 coupled), spring (incl. forced resonance),
//    collision_2d
// =========================================================================

#[derive(Debug, Deserialize)]
struct MechanicsReq {
    #[serde(default = "def_proj")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_true")]
    show_annotations: bool,
    #[serde(default = "def_981")]
    g: f64,
    #[serde(default = "def_15")]
    mass: f64,
    #[serde(default = "def_22")]
    v0: f64,
    #[serde(default = "def_45")]
    angle_deg: f64,
    #[serde(default)]
    y0: f64,
    #[serde(default)]
    drag: f64,
    #[serde(default = "def_30")]
    slope_deg: f64,
    #[serde(default = "def_02")]
    mu_f: f64,
    #[serde(default = "def_16")]
    length: f64,
    #[serde(default = "def_12")]
    length2: f64,
    #[serde(default = "def_40")]
    theta0_deg: f64,
    #[serde(default = "def_110")]
    theta2_deg: f64,
    #[serde(default = "def_004")]
    damping: f64,
    #[serde(default = "def_24")]
    spring_k: f64,
    #[serde(default = "def_16")]
    x0: f64,
    #[serde(default)]
    f0: f64,
    #[serde(default)]
    f_drv: f64,
    #[serde(default)]
    zeta: f64,
    #[serde(default = "def_25")]
    m2: f64,
    #[serde(default = "def_5")]
    v1x: f64,
    #[serde(default = "def_m2")]
    v2x: f64,
    #[serde(default = "def_095")]
    restitution: f64,
}

fn def_proj() -> String { "projectile".to_string() }
fn def_640() -> f64 { 640.0 }
fn def_360() -> f64 { 360.0 }
fn def_true() -> bool { true }
fn def_981() -> f64 { 9.81 }
fn def_15() -> f64 { 1.5 }
fn def_22() -> f64 { 22.0 }
fn def_45() -> f64 { 45.0 }
fn def_30() -> f64 { 30.0 }
fn def_02() -> f64 { 0.2 }
fn def_16() -> f64 { 1.6 }
fn def_12() -> f64 { 1.2 }
fn def_40() -> f64 { 40.0 }
fn def_110() -> f64 { 110.0 }
fn def_004() -> f64 { 0.04 }
fn def_24() -> f64 { 24.0 }
fn def_25() -> f64 { 2.5 }
fn def_5() -> f64 { 5.0 }
fn def_m2() -> f64 { -2.0 }
fn def_095() -> f64 { 0.95 }

fn draw_subtle_grid(s: &mut Scene2D, w: f64, h: f64, is_dark: bool) {
    let grid = if is_dark {
        "rgba(148,163,184,0.10)"
    } else {
        "rgba(100,116,139,0.12)"
    };
    let step = 40.0;
    let mut x = step;
    while x < w {
        s.line(x, 0.0, x, h, grid, 1.0);
        x += step;
    }
    let mut y = step;
    while y < h {
        s.line(0.0, y, w, y, grid, 1.0);
        y += step;
    }
}

pub fn lab_mechanics_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<MechanicsReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 300.0, 1800.0);
    let h = clamp_f(req.height, 240.0, 1200.0);
    let t = fin(req.time, 0.0).max(0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let muted = if req.is_dark { "#64748b" } else { "#94a3b8" };
    let g = fin(req.g, 9.81).max(1.0);
    let m = fin(req.mass, 1.5).max(0.1);
    let ann = req.show_annotations;

    if ann {
        draw_subtle_grid(&mut s, w, h, req.is_dark);
    }

    let (ke, pe): (f64, f64);

    match req.mode.as_str() {
        "inclined_plane" => {
            // Real Newtonian inclined plane with force decomposition (P, Px, Py, N, Fms)
            let alpha_deg = clamp_f(req.slope_deg, 5.0, 65.0);
            let alpha = alpha_deg * PI / 180.0;
            let mu = clamp_f(req.mu_f, 0.0, 1.2);

            let p_mag = m * g;
            let px_mag = p_mag * alpha.sin();
            let py_mag = p_mag * alpha.cos();
            let n_mag = py_mag;
            let f_ms_max = mu * n_mag;
            let sliding = px_mag > f_ms_max + 1e-6;
            let f_ms = if sliding { f_ms_max } else { px_mag };
            let accel = if sliding {
                (g * (alpha.sin() - mu * alpha.cos())).max(0.0)
            } else {
                0.0
            };

            let ramp_len_m = 10.0;
            let t_slide = if accel > 1e-4 {
                (2.0 * ramp_len_m / accel).sqrt()
            } else {
                1.0
            };
            let cur_t = if accel > 1e-4 {
                safe_mod(t, t_slide + 0.7, 0.0).min(t_slide)
            } else {
                0.0
            };
            let dist_m = if accel > 1e-4 {
                (0.5 * accel * cur_t * cur_t).min(ramp_len_m)
            } else {
                0.0
            };
            let vel = accel * cur_t;
            let height_m = (ramp_len_m - dist_m).max(0.0) * alpha.sin();
            ke = 0.5 * m * vel * vel;
            pe = m * g * height_m;

            // Ramp geometry
            let base_y = h - 42.0;
            let right_x = w - 64.0;
            let max_span_x = (w - 140.0).max(180.0);
            let max_rise_y = (h - 110.0).max(120.0);
            let ramp_px = (max_span_x / alpha.cos().max(0.25))
                .min(max_rise_y / alpha.sin().max(0.15))
                .clamp(160.0, 460.0);
            let top_x = right_x - ramp_px * alpha.cos();
            let top_y = base_y - ramp_px * alpha.sin();

            // Ramp triangle fill + outline
            s.polyline(
                vec![[top_x, top_y], [right_x, base_y], [top_x, base_y], [top_x, top_y]],
                Some(muted),
                2.2,
                true,
                Some(if req.is_dark { "rgba(51,65,85,0.45)" } else { "rgba(203,213,225,0.55)" }),
            );
            s.line(20.0, base_y, w - 20.0, base_y, muted, 2.0);

            // Block position along ramp (0.14..0.88 of ramp_px)
            let frac = 0.14 + 0.72 * (dist_m / ramp_len_m);
            let dir_x = alpha.cos();
            let dir_y = alpha.sin();
            let norm_x = alpha.sin();
            let norm_y = -alpha.cos();

            let blk_half = 18.0;
            let cx = top_x + dir_x * (ramp_px * frac) + norm_x * blk_half;
            let cy = top_y + dir_y * (ramp_px * frac) + norm_y * blk_half;

            // Oriented block corners
            let c1 = [cx - dir_x * blk_half - norm_x * blk_half, cy - dir_y * blk_half - norm_y * blk_half];
            let c2 = [cx + dir_x * blk_half - norm_x * blk_half, cy + dir_y * blk_half - norm_y * blk_half];
            let c3 = [cx + dir_x * blk_half + norm_x * blk_half, cy + dir_y * blk_half + norm_y * blk_half];
            let c4 = [cx - dir_x * blk_half + norm_x * blk_half, cy - dir_y * blk_half + norm_y * blk_half];
            s.polyline(
                vec![c1, c2, c3, c4, c1],
                Some("#ffffff"),
                2.0,
                true,
                Some("#2563eb"),
            );

            // Force vector decomposition arrows
            if ann {
                let f_scale = safe_div(72.0, p_mag.max(1.0), 1.0);
                let p_len = p_mag * f_scale;
                let n_len = n_mag * f_scale;
                let px_len = px_mag * f_scale;
                let fms_len = f_ms * f_scale;

                // Gravity P (straight down)
                s.arrow(cx, cy, cx, cy + p_len, "#ef4444", 2.4, false, Some(format!("P={:.1}N", p_mag)));
                // Normal N (perpendicular outward)
                s.arrow(cx, cy, cx + norm_x * n_len, cy + norm_y * n_len, "#10b981", 2.2, false, Some(format!("N={:.1}N", n_mag)));
                // Parallel component Px (down slope)
                s.arrow(cx, cy, cx + dir_x * px_len, cy + dir_y * px_len, "#f59e0b", 2.2, false, Some(format!("Px={:.1}N", px_mag)));
                // Perpendicular component Py (dashed into plane)
                s.arrow(cx, cy, cx - norm_x * n_len, cy - norm_y * n_len, "#fb923c", 1.5, true, Some("Py".to_string()));
                // Friction Fms (up slope)
                if fms_len > 2.0 {
                    s.arrow(cx, cy, cx - dir_x * fms_len, cy - dir_y * fms_len, "#a855f7", 2.2, false, Some(format!("Fms={:.1}N", f_ms)));
                }
                s.text(
                    right_x - 74.0,
                    base_y - 10.0,
                    format!("α = {:.0}° · μ = {:.2}", alpha_deg, mu),
                    ink,
                    Some("bold 11px ui-monospace, monospace"),
                    None,
                );
            }

            let status = if sliding {
                format!("Trượt nhanh dần · a = {:.2} m/s² · v = {:.2} m/s", accel, vel)
            } else {
                format!("Đứng yên (tan α ≤ μ) · a = 0 m/s² · Fms nghỉ = {:.1} N", f_ms)
            };
            s.text(16.0, 42.0, status, if sliding { "#38bdf8" } else { "#f59e0b" }, Some("bold 11px ui-monospace, monospace"), None);
        }
        "double_pendulum" => {
            // Coupled RK4 double pendulum reading L1, L2, th1, th2 accurately
            let l1 = clamp_f(req.length, 0.3, 3.0);
            let l2 = clamp_f(req.length2, 0.3, 3.0);
            let th1_0 = clamp_f(req.theta0_deg, -170.0, 170.0) * PI / 180.0;
            let th2_0 = clamp_f(req.theta2_deg, -170.0, 170.0) * PI / 180.0;
            let m1 = m;
            let m2 = m;

            let deriv = |st: [f64; 4]| -> [f64; 4] {
                let (t1, w1, t2, w2) = (st[0], st[1], st[2], st[3]);
                let d = t1 - t2;
                let sd = d.sin();
                let cd = d.cos();
                let den = (2.0 * m1 + m2 - m2 * (2.0 * d).cos()).max(1e-6);
                let a1 = (-g * (2.0 * m1 + m2) * t1.sin()
                    - m2 * g * (t1 - 2.0 * t2).sin()
                    - 2.0 * sd * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * cd))
                    / (l1 * den);
                let a2 = (2.0 * sd
                    * (w1 * w1 * l1 * (m1 + m2)
                        + g * (m1 + m2) * t1.cos()
                        + w2 * w2 * l2 * m2 * cd))
                    / (l2 * den);
                [w1, a1, w2, a2]
            };

            let sim_t = safe_mod(t, 16.0, 0.0);
            let dt_step = 0.015;
            let n_steps = ((sim_t / dt_step).floor() as usize).min(1100);
            let mut st = [th1_0, 0.0, th2_0, 0.0];

            let piv_x = w * 0.5;
            let piv_y = 56.0;
            let scale_px = safe_div((h - 90.0).min(w * 0.44), l1 + l2, 70.0).clamp(40.0, 115.0);
            let mut trail: Vec<[f64; 2]> = Vec::with_capacity(96);

            for step_i in 0..n_steps {
                let k1 = deriv(st);
                let s2 = [st[0] + 0.5 * dt_step * k1[0], st[1] + 0.5 * dt_step * k1[1], st[2] + 0.5 * dt_step * k1[2], st[3] + 0.5 * dt_step * k1[3]];
                let k2 = deriv(s2);
                let s3 = [st[0] + 0.5 * dt_step * k2[0], st[1] + 0.5 * dt_step * k2[1], st[2] + 0.5 * dt_step * k2[2], st[3] + 0.5 * dt_step * k2[3]];
                let k3 = deriv(s3);
                let s4 = [st[0] + dt_step * k3[0], st[1] + dt_step * k3[1], st[2] + dt_step * k3[2], st[3] + dt_step * k3[3]];
                let k4 = deriv(s4);
                for j in 0..4 {
                    let next = st[j] + (dt_step / 6.0) * (k1[j] + 2.0 * k2[j] + 2.0 * k3[j] + k4[j]);
                    if next.is_finite() {
                        st[j] = next.clamp(-1e4, 1e4);
                    }
                }
                if n_steps <= 90 || step_i >= n_steps - 90 {
                    let tx1 = piv_x + l1 * scale_px * st[0].sin();
                    let ty1 = piv_y + l1 * scale_px * st[0].cos();
                    let tx2 = tx1 + l2 * scale_px * st[2].sin();
                    let ty2 = ty1 + l2 * scale_px * st[2].cos();
                    trail.push([tx2, ty2]);
                }
            }

            let (t1, w1, t2, w2) = (st[0], st[1], st[2], st[3]);
            let v1_sq = (l1 * w1).powi(2);
            let v2_sq = v1_sq + (l2 * w2).powi(2) + 2.0 * l1 * l2 * w1 * w2 * (t1 - t2).cos();
            ke = 0.5 * m1 * v1_sq + 0.5 * m2 * v2_sq;
            pe = m1 * g * l1 * (1.0 - t1.cos()) + m2 * g * (l1 * (1.0 - t1.cos()) + l2 * (1.0 - t2.cos()));

            let bx1 = piv_x + l1 * scale_px * t1.sin();
            let by1 = piv_y + l1 * scale_px * t1.cos();
            let bx2 = bx1 + l2 * scale_px * t2.sin();
            let by2 = by1 + l2 * scale_px * t2.cos();

            s.line(piv_x - 54.0, piv_y, piv_x + 54.0, piv_y, muted, 4.0);
            if ann {
                s.dashed_line(piv_x, piv_y, piv_x, piv_y + (l1 + l2) * scale_px, muted, 1.0, vec![4.0, 4.0]);
            }
            if trail.len() >= 2 {
                s.polyline(trail, Some("rgba(244,63,94,0.55)"), 1.8, false, None);
            }
            s.line(piv_x, piv_y, bx1, by1, "#38bdf8", 3.0);
            s.line(bx1, by1, bx2, by2, "#f59e0b", 2.6);
            s.circle(bx1, by1, 12.0, Some("#2563eb"), Some("#ffffff"), 2.0);
            s.circle(bx2, by2, 11.0, Some("#f43f5e"), Some("#ffffff"), 1.8);
            if ann {
                s.text(
                    16.0,
                    42.0,
                    format!("l₁={:.1}m · l₂={:.1}m · θ₁={:.0}° · θ₂={:.0}°", l1, l2, req.theta0_deg, req.theta2_deg),
                    "#38bdf8",
                    Some("bold 11px ui-monospace, monospace"),
                    None,
                );
            }
        }
        "pendulum" => {
            let l = clamp_f(req.length, 0.2, 4.0);
            let th0 = clamp_f(req.theta0_deg, -165.0, 165.0) * PI / 180.0;
            let damp = clamp_f(req.damping, 0.0, 2.0);
            let omega0 = (g / l).sqrt();
            let decay = (-damp * t * 0.5).exp();
            let theta = th0 * decay * (omega0 * t).cos();
            let omega = -th0 * decay * omega0 * (omega0 * t).sin();
            ke = 0.5 * m * (l * omega).powi(2);
            pe = m * g * l * (1.0 - theta.cos()).max(0.0);

            let piv_x = w * 0.5;
            let piv_y = 46.0;
            let px_len = (h * 0.42 + l * 32.0).clamp(90.0, h - 86.0);
            let bx = piv_x + px_len * theta.sin();
            let by = piv_y + px_len * theta.cos();

            s.line(piv_x - 50.0, piv_y, piv_x + 50.0, piv_y, muted, 4.0);
            s.dashed_line(piv_x, piv_y, piv_x, piv_y + px_len + 18.0, muted, 1.0, vec![4.0, 4.0]);
            s.line(piv_x, piv_y, bx, by, "#38bdf8", 2.8);
            s.circle(bx, by, 14.0, Some("#2563eb"), Some("#ffffff"), 2.0);

            if ann {
                // Tangential velocity & tension vector
                let vt_px = clamp_f(l * omega * 22.0, -70.0, 70.0);
                s.arrow(bx, by, bx + vt_px * theta.cos(), by - vt_px * theta.sin(), "#f59e0b", 2.0, false, Some("v".to_string()));
                s.arrow(bx, by, bx, by + 34.0, "#ef4444", 1.8, false, Some("P".to_string()));
                s.text(
                    16.0,
                    42.0,
                    format!("l = {:.2} m · T = {:.2} s · α₀ = {:.0}°", l, 2.0 * PI / omega0, req.theta0_deg),
                    "#38bdf8",
                    Some("bold 11px ui-monospace, monospace"),
                    None,
                );
            }
        }
        "spring" => {
            // Supports both standard harmonic oscillator AND forced damped resonance (f0, f_drv, zeta)
            let is_forced = req.f0 > 0.05 && req.f_drv > 0.05;
            let (x, v, k_eff, amp_ratio): (f64, f64, f64, f64) = if is_forced {
                let f0 = clamp_f(req.f0, 0.4, 8.0);
                let f_drv = clamp_f(req.f_drv, 0.2, 8.0);
                let zeta = clamp_f(req.zeta, 0.03, 1.0);
                let r = f_drv / f0;
                let denom = ((1.0 - r * r).powi(2) + (2.0 * zeta * r).powi(2)).sqrt().max(0.05);
                let gain = (1.0 / denom).min(12.0);
                let phase = (2.0 * zeta * r).atan2(1.0 - r * r);
                let w_drv = 2.0 * PI * f_drv;
                let a_base = 0.35;
                let amp_ss = a_base * gain;
                let cur_x = amp_ss * (w_drv * t - phase).cos();
                let cur_v = -amp_ss * w_drv * (w_drv * t - phase).sin();
                let k_val = m * (2.0 * PI * f0).powi(2);
                (cur_x, cur_v, k_val, gain)
            } else {
                let k = fin(req.spring_k, 24.0).max(1.0);
                let x0 = fin(req.x0, 1.6);
                let damp = clamp_f(req.damping, 0.0, 4.0);
                let omega = (k / m).sqrt();
                let decay = (-damp * t / (2.0 * m)).exp();
                let cur_x = x0 * decay * (omega * t).cos();
                let cur_v = -x0 * decay * omega * (omega * t).sin();
                (cur_x, cur_v, k, 1.0)
            };

            ke = 0.5 * m * v * v;
            pe = 0.5 * k_eff * x * x;

            let cy = h * 0.54;
            let eq_x = w * 0.5;
            let px_scale = if is_forced { 36.0 } else { 46.0 };
            let bx = clamp_f(eq_x + x * px_scale, 84.0, w - 58.0);
            s.line(30.0, cy - 42.0, 30.0, cy + 42.0, muted, 4.0);
            if ann {
                s.dashed_line(eq_x, cy - 52.0, eq_x, cy + 52.0, muted, 1.0, vec![4.0, 4.0]);
            }
            let mut pts = vec![[30.0, cy]];
            for i in 1..=14 {
                let sx = 30.0 + ((bx - 22.0 - 30.0) * (i as f64)) / 14.0;
                pts.push([sx, cy + if i % 2 == 0 { -14.0 } else { 14.0 }]);
            }
            pts.push([bx - 22.0, cy]);
            let spring_col = if is_forced && amp_ratio >= 3.0 { "#ef4444" } else { "#38bdf8" };
            s.polyline(pts, Some(spring_col), 2.5, false, None);
            s.round_rect(
                bx - 22.0,
                cy - 22.0,
                44.0,
                44.0,
                8.0,
                Some(if is_forced && amp_ratio >= 3.0 { "#dc2626" } else { "#2563eb" }),
                Some("#ffffff"),
                2.0,
            );
            if ann {
                let vx_arrow = clamp_f(v * 10.0, -75.0, 75.0);
                s.arrow(bx, cy - 30.0, bx + vx_arrow, cy - 30.0, "#f59e0b", 2.2, false, Some("v".to_string()));
                if is_forced {
                    let drv_force = (2.0 * PI * req.f_drv * t).cos() * 42.0;
                    s.arrow(bx, cy + 32.0, bx + drv_force, cy + 32.0, "#10b981", 2.0, false, Some("F_ng".to_string()));
                    s.text(
                        16.0,
                        42.0,
                        format!(
                            "Cộng hưởng cơ · f = {:.2} Hz / f₀ = {:.2} Hz · ζ = {:.2} · Khuếch đại A/A₀ = {:.2}×",
                            req.f_drv, req.f0, req.zeta, amp_ratio
                        ),
                        if amp_ratio >= 3.0 { "#f43f5e" } else { "#38bdf8" },
                        Some("bold 11px ui-monospace, monospace"),
                        None,
                    );
                }
            }
        }
        "collision_2d" => {
            let m2 = fin(req.m2, 2.5).max(0.2);
            let v1_0 = fin(req.v1x, 5.0);
            let v2_0 = fin(req.v2x, -2.0);
            let e = clamp_f(req.restitution, 0.0, 1.0);
            let t_loop = safe_mod(t, 4.0, 0.0);
            let t_col = 1.6;
            let v1_after = safe_div(m * v1_0 + m2 * v2_0 + m2 * e * (v2_0 - v1_0), m + m2, 0.0);
            let v2_after = safe_div(m * v1_0 + m2 * v2_0 + m * e * (v1_0 - v2_0), m + m2, 0.0);
            let (x1, x2, cv1, cv2) = if t_loop < t_col {
                let rem = t_col - t_loop;
                (w * 0.5 - 24.0 - v1_0 * rem * 22.0, w * 0.5 + 24.0 - v2_0 * rem * 22.0, v1_0, v2_0)
            } else {
                let dt_c = t_loop - t_col;
                (w * 0.5 - 24.0 + v1_after * dt_c * 22.0, w * 0.5 + 24.0 + v2_after * dt_c * 22.0, v1_after, v2_after)
            };
            ke = 0.5 * m * cv1 * cv1 + 0.5 * m2 * cv2 * cv2;
            pe = 0.0;
            let track_y = h * 0.56;
            s.line(20.0, track_y + 24.0, w - 20.0, track_y + 24.0, muted, 2.5);
            let cx1 = clamp_f(x1, 30.0, w - 30.0);
            let cx2 = clamp_f(x2, 30.0, w - 30.0);
            s.circle(cx1, track_y, 20.0, Some("#38bdf8"), Some("#ffffff"), 2.0);
            s.circle(cx2, track_y, 24.0, Some("#f43f5e"), Some("#ffffff"), 2.0);
            if ann {
                s.arrow(cx1, track_y - 30.0, cx1 + clamp_f(cv1 * 8.0, -70.0, 70.0), track_y - 30.0, "#38bdf8", 2.0, false, Some(format!("v₁={:.1}", cv1)));
                s.arrow(cx2, track_y - 36.0, cx2 + clamp_f(cv2 * 8.0, -70.0, 70.0), track_y - 36.0, "#f43f5e", 2.0, false, Some(format!("v₂={:.1}", cv2)));
            }
        }
        _ => {
            // Projectile: supports horizontal launch (angle_deg == 0 when y0 > 0) AND linear air drag (drag > 0)!
            let v0 = fin(req.v0, 22.0).max(1.0);
            let y0 = fin(req.y0, 0.0).max(0.0);
            let min_ang = if y0 > 0.01 { 0.0 } else { 5.0 };
            let ang_deg = clamp_f(req.angle_deg, min_ang, 85.0);
            let ang = ang_deg * PI / 180.0;
            let drag_k = clamp_f(req.drag, 0.0, 1.5);
            let vx0 = v0 * ang.cos();
            let vy0 = v0 * ang.sin();

            // Vacuum reference trajectory (always computed for comparison when drag > 0, and exact when drag == 0)
            let t_vac = safe_div(vy0 + (vy0 * vy0 + 2.0 * g * y0).max(0.0).sqrt(), g, 1.0).max(0.2);
            let range_vac = (vx0 * t_vac).max(5.0);
            let h_max_vac = (y0 + safe_div(vy0 * vy0, 2.0 * g, 0.0)).max(5.0);

            // Actual trajectory via exact linear-drag closed form (F_c = -m k v) or RK4
            let mut traj: Vec<(f64, f64, f64, f64, f64)> = Vec::with_capacity(96);
            if drag_k > 1e-4 {
                let dt_sim = 0.02;
                let mut sx = 0.0;
                let mut sy = y0;
                let mut vx = vx0;
                let mut vy = vy0;
                let mut cur = 0.0;
                traj.push((0.0, sx, sy, vx, vy));
                for _ in 0..900 {
                    // RK4 step for linear air drag: ax = -k*vx, ay = -g - k*vy
                    let step = |x_v: f64, y_v: f64| -> (f64, f64) { (-drag_k * x_v, -g - drag_k * y_v) };
                    let (ax1, ay1) = step(vx, vy);
                    let (ax2, ay2) = step(vx + 0.5 * dt_sim * ax1, vy + 0.5 * dt_sim * ay1);
                    let (ax3, ay3) = step(vx + 0.5 * dt_sim * ax2, vy + 0.5 * dt_sim * ay2);
                    let (ax4, ay4) = step(vx + dt_sim * ax3, vy + dt_sim * ay3);
                    let vx_mid = vx + (dt_sim / 6.0) * (ax1 + 2.0 * ax2 + 2.0 * ax3 + ax4);
                    let vy_mid = vy + (dt_sim / 6.0) * (ay1 + 2.0 * ay2 + 2.0 * ay3 + ay4);
                    let nx = sx + 0.5 * (vx + vx_mid) * dt_sim;
                    let ny = sy + 0.5 * (vy + vy_mid) * dt_sim;
                    cur += dt_sim;
                    vx = vx_mid;
                    vy = vy_mid;
                    if ny <= 0.0 && cur > 0.02 {
                        let frac = safe_div(sy, sy - ny, 1.0).clamp(0.0, 1.0);
                        traj.push((cur - dt_sim * (1.0 - frac), sx + (nx - sx) * frac, 0.0, vx, vy));
                        break;
                    }
                    sx = nx;
                    sy = ny;
                    traj.push((cur, sx, sy, vx, vy));
                }
            } else {
                for i in 0..=64 {
                    let tt = t_vac * (i as f64) / 64.0;
                    let sx = vx0 * tt;
                    let sy = (y0 + vy0 * tt - 0.5 * g * tt * tt).max(0.0);
                    traj.push((tt, sx, sy, vx0, vy0 - g * tt));
                }
            }

            let t_flight = traj.last().map(|p| p.0).unwrap_or(t_vac).max(0.2);
            let range_actual = traj.last().map(|p| p.1).unwrap_or(range_vac).max(2.0);
            let h_max_actual = traj.iter().map(|p| p.2).fold(y0, f64::max).max(2.0);

            let cur_t = safe_mod(t, t_flight + 0.55, 0.0).min(t_flight);
            let idx = traj
                .iter()
                .position(|p| p.0 >= cur_t)
                .unwrap_or(traj.len().saturating_sub(1));
            let (_, bx_m, by_m, cur_vx, cur_vy) = traj[idx];
            ke = 0.5 * m * (cur_vx * cur_vx + cur_vy * cur_vy);
            pe = m * g * by_m.max(0.0);

            let gy = h - 38.0;
            let sx0 = 44.0;
            let max_r = range_vac.max(range_actual);
            let max_h = h_max_vac.max(h_max_actual);
            let sc = safe_div(w - 88.0, max_r, 6.0).min(safe_div(h - 94.0, max_h, 6.0));
            s.line(20.0, gy, w - 20.0, gy, muted, 2.0);

            // Launch platform tower if y0 > 0
            if y0 > 0.1 {
                let top_y = gy - y0 * sc;
                s.round_rect(sx0 - 16.0, top_y, 20.0, gy - top_y, 3.0, Some(if req.is_dark { "#334155" } else { "#cbd5e1" }), Some(muted), 1.4);
            }

            // Dashed vacuum reference curve when drag > 0 so asymmetry is unmistakable
            if drag_k > 1e-4 {
                let mut vac_pts = Vec::with_capacity(49);
                for i in 0..=48 {
                    let tt = t_vac * (i as f64) / 48.0;
                    vac_pts.push([sx0 + vx0 * tt * sc, gy - (y0 + vy0 * tt - 0.5 * g * tt * tt).max(0.0) * sc]);
                }
                s.polyline(vac_pts, Some("rgba(148,163,184,0.45)"), 1.6, false, None);
            }

            let pts: Vec<[f64; 2]> = traj.iter().map(|p| [sx0 + p.1 * sc, gy - p.2 * sc]).collect();
            s.polyline(pts, Some(if drag_k > 1e-4 { "#ef4444" } else { "#38bdf8" }), 2.4, false, None);

            let bx = sx0 + bx_m * sc;
            let by = gy - by_m * sc;
            if ann {
                s.arrow(bx, by, bx + cur_vx * 1.35, by - cur_vy * 1.35, "#f59e0b", 2.0, false, Some("v".to_string()));
                s.arrow(bx, by, bx + cur_vx * 1.35, by, "#10b981", 1.3, true, Some("vx".to_string()));
                s.arrow(bx, by, bx, by - cur_vy * 1.35, "#a855f7", 1.3, true, Some("vy".to_string()));
                let info = if drag_k > 1e-4 {
                    format!("α = {:.0}° · k = {:.2} s⁻¹ · L = {:.1} m (Chân không: {:.1} m)", ang_deg, drag_k, range_actual, range_vac)
                } else {
                    format!("α = {:.0}° · h₀ = {:.1} m · L = {:.1} m · T = {:.2} s", ang_deg, y0, range_actual, t_flight)
                };
                s.text(16.0, 42.0, info, "#38bdf8", Some("bold 11px ui-monospace, monospace"), None);
            }
            s.circle(bx, by, 7.0, Some("#f43f5e"), Some("#ffffff"), 1.8);
        }
    }

    let total = (ke + pe).max(1e-6);
    s.text(
        16.0,
        24.0,
        format!("Wđ = {:.1} J · Wt = {:.1} J · W = {:.1} J", ke, pe, ke + pe),
        ink,
        Some("bold 11px ui-monospace, monospace"),
        None,
    );
    s.hud = Some(json!({ "ke": r2(ke), "pe": r2(pe), "total": r2(total), "t": r2(t) }));
    s.to_json()
}

// =========================================================================
// 2. PHYSICS THERMO & NUCLEAR ENGINE (Ideal Gas, PV Cycle, Radioactive Decay)
// =========================================================================

#[derive(Debug, Deserialize)]
struct ThermoReq {
    #[serde(default = "def_gas")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_300")]
    temp_k: f64,
    #[serde(default = "def_1")]
    volume_l: f64,
    #[serde(default = "def_1")]
    moles: f64,
    #[serde(default = "def_600")]
    t_hot: f64,
    #[serde(default = "def_300")]
    t_cold: f64,
    #[serde(default = "def_14")]
    gamma: f64,
    #[serde(default = "def_5")]
    half_life: f64,
    #[serde(default = "def_100u")]
    n0: u32,
}

fn def_gas() -> String { "ideal_gas".to_string() }
fn def_300() -> f64 { 300.0 }
fn def_1() -> f64 { 1.0 }
fn def_600() -> f64 { 600.0 }
fn def_14() -> f64 { 1.4 }
fn def_100u() -> u32 { 100 }

pub fn lab_thermo_nuclear_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<ThermoReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 300.0, 1800.0);
    let h = clamp_f(req.height, 240.0, 1200.0);
    let t = fin(req.time, 0.0).max(0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let muted = if req.is_dark { "#64748b" } else { "#94a3b8" };

    match req.mode.as_str() {
        "pv_cycle" => {
            let th = clamp_f(req.t_hot, 320.0, 1200.0);
            let tc = clamp_f(req.t_cold, 100.0, th - 20.0);
            let eff = clamp_f(1.0 - safe_div(tc, th, 0.5), 0.0, 0.99);
            let pad_l = 48.0;
            let _pad_b = 34.0;
            let pw = (w - pad_l - 28.0).max(120.0);
            let ph = (h - 68.0).max(100.0);
            s.line(pad_l, 32.0, pad_l, 32.0 + ph, muted, 1.5);
            s.line(pad_l, 32.0 + ph, pad_l + pw, 32.0 + ph, muted, 1.5);

            // Hot & cold isotherms
            let mut hot_pts = Vec::with_capacity(41);
            let mut cold_pts = Vec::with_capacity(41);
            for i in 0..=40 {
                let u = 0.15 + 0.8 * (i as f64) / 40.0;
                let ph_y = 32.0 + ph - clamp_f(safe_div(0.24 * (th / 600.0), u, 0.2), 0.05, 0.95) * ph;
                let pc_y = 32.0 + ph - clamp_f(safe_div(0.24 * (tc / 600.0), u, 0.1), 0.05, 0.95) * ph;
                hot_pts.push([pad_l + u * pw, ph_y]);
                cold_pts.push([pad_l + u * pw, pc_y]);
            }
            s.polyline(hot_pts, Some("#f43f5e"), 2.4, false, None);
            s.polyline(cold_pts, Some("#38bdf8"), 2.4, false, None);
            s.text(
                pad_l + 8.0,
                22.0,
                format!("Chu trình Carnot · T_nóng={:.0}K · T_lạnh={:.0}K · Hiệu suất η = {:.1}%", th, tc, eff * 100.0),
                ink,
                Some("bold 11px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({ "efficiencyPct": r2(eff * 100.0), "gamma": r2(req.gamma) }));
        }
        "nuclear_decay" => {
            let hl = fin(req.half_life, 5.0).max(0.2);
            let n0 = req.n0.clamp(16, 400) as usize;
            let rem_frac = (0.5_f64).powf(safe_div(t, hl, 0.0));
            let rem_n = ((n0 as f64) * rem_frac).round() as usize;

            // Left grid of undecayed / decayed nuclei
            let cols = (n0 as f64).sqrt().ceil() as usize;
            let cell = ((w * 0.42) / (cols as f64)).min((h - 64.0) / (cols as f64)).max(6.0);
            for i in 0..n0 {
                let r = i / cols;
                let c = i % cols;
                let decayed = ((i * 37 + 13) % n0) >= rem_n;
                s.circle(
                    24.0 + (c as f64 + 0.5) * cell,
                    40.0 + (r as f64 + 0.5) * cell,
                    (cell * 0.36).max(2.0),
                    Some(if decayed { "#64748b" } else { "#10b981" }),
                    None,
                    0.0,
                );
            }

            // Right decay curve N(t) = N0 * 2^(-t/T)
            let gx = w * 0.52;
            let gy = 40.0;
            let gw = (w - gx - 20.0).max(120.0);
            let gh = (h - 74.0).max(100.0);
            s.stroke_rect(gx, gy, gw, gh, muted, 1.2);
            let t_span = hl * 5.0;
            let mut pts = Vec::with_capacity(61);
            for i in 0..=60 {
                let u = (i as f64) / 60.0;
                let y = gy + gh - (0.5_f64).powf(u * 5.0) * gh;
                pts.push([gx + u * gw, y]);
            }
            s.polyline(pts, Some("#10b981"), 2.4, false, None);
            let cx = gx + clamp_f(t / t_span, 0.0, 1.0) * gw;
            let cy = gy + gh - rem_frac * gh;
            s.circle(cx, cy, 5.5, Some("#f43f5e"), Some("#ffffff"), 1.6);
            s.text(
                18.0,
                24.0,
                format!("N(t) = {} / {} ({:.1}%) · T₁/₂ = {:.1} s", rem_n, n0, rem_frac * 100.0, hl),
                ink,
                Some("bold 11px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({ "remaining": rem_n, "remainingPct": r2(rem_frac * 100.0) }));
        }
        _ => {
            // Ideal gas piston cylinder
            let tk = clamp_f(req.temp_k, 100.0, 1200.0);
            let vol = clamp_f(req.volume_l, 0.4, 4.0);
            let moles = clamp_f(req.moles, 0.2, 5.0);
            let pressure_kpa = safe_div(moles * 8.314 * tk, vol, 101.3);

            let cyl_x = 40.0;
            let cyl_y = 44.0;
            let max_w = w - 80.0;
            let cyl_h = h - 88.0;
            let piston_x = cyl_x + clamp_f(vol / 4.0, 0.2, 0.95) * max_w;
            s.stroke_rect(cyl_x, cyl_y, max_w, cyl_h, muted, 2.0);
            s.rect(piston_x, cyl_y, 12.0, cyl_h, "#f59e0b");

            let count = ((moles * 16.0).round() as usize).clamp(12, 60);
            let speed = (tk / 300.0).sqrt() * 75.0;
            let span_x = (piston_x - cyl_x - 16.0).max(20.0);
            let span_y = (cyl_h - 16.0).max(20.0);
            for i in 0..count {
                let fi = i as f64;
                let ang = (fi * 2.39996) % (2.0 * PI);
                let mx = safe_mod((fi * 43.0) % span_x + ang.cos() * speed * t, span_x * 2.0, 0.0);
                let my = safe_mod((fi * 29.0) % span_y + ang.sin() * speed * t, span_y * 2.0, 0.0);
                let px = cyl_x + 8.0 + if mx > span_x { 2.0 * span_x - mx } else { mx };
                let py = cyl_y + 8.0 + if my > span_y { 2.0 * span_y - my } else { my };
                s.circle(px, py, 4.5, Some(if tk > 500.0 { "#f43f5e" } else { "#38bdf8" }), None, 0.0);
            }
            s.text(
                cyl_x,
                26.0,
                format!("P = {:.1} kPa · V = {:.2} L · T = {:.0} K · n = {:.1} mol", pressure_kpa, vol, tk, moles),
                ink,
                Some("bold 11px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({ "pressureKpa": r2(pressure_kpa) }));
        }
    }

    s.to_json()
}

// =========================================================================
// 3. BIOLOGY GENETICS & ECOLOGY ENGINE (Hardy-Weinberg + Lotka-Volterra RK4)
// =========================================================================

#[derive(Debug, Deserialize)]
struct BioGeneticsReq {
    #[serde(default = "def_lv")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_340")]
    height: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_06")]
    allele_p: f64,
    #[serde(default = "def_11")]
    alpha: f64,
    #[serde(default = "def_04")]
    beta: f64,
    #[serde(default = "def_04")]
    delta: f64,
    #[serde(default = "def_01")]
    gamma_pred: f64,
    #[serde(default = "def_10")]
    prey0: f64,
    #[serde(default = "def_5")]
    pred0: f64,
}

fn def_lv() -> String { "lotka_volterra".to_string() }
fn def_340() -> f64 { 340.0 }
fn def_06() -> f64 { 0.6 }
fn def_11() -> f64 { 1.1 }
fn def_04() -> f64 { 0.4 }
fn def_01() -> f64 { 0.1 }
fn def_10() -> f64 { 10.0 }

pub fn lab_bio_genetics_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<BioGeneticsReq>(req_json) else {
        return Scene2D::new(640.0, 340.0).to_json();
    };
    let w = clamp_f(req.width, 300.0, 1800.0);
    let h = clamp_f(req.height, 220.0, 1200.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let muted = if req.is_dark { "#64748b" } else { "#94a3b8" };

    if req.mode == "hardy_weinberg" {
        let p = clamp_f(req.allele_p, 0.0, 1.0);
        let q = 1.0 - p;
        let aa_dom = p * p;
        let aa_het = 2.0 * p * q;
        let aa_rec = q * q;

        let pad_l = 42.0;
        let pad_t = 34.0;
        let pw = (w - pad_l - 24.0).max(120.0);
        let ph = (h - 70.0).max(100.0);
        s.stroke_rect(pad_l, pad_t, pw, ph, muted, 1.2);

        let mut p_aa = Vec::with_capacity(51);
        let mut p_het = Vec::with_capacity(51);
        let mut p_rec = Vec::with_capacity(51);
        for i in 0..=50 {
            let u = (i as f64) / 50.0;
            let qv = 1.0 - u;
            let x = pad_l + u * pw;
            p_aa.push([x, pad_t + ph - (u * u) * ph]);
            p_het.push([x, pad_t + ph - (2.0 * u * qv) * ph]);
            p_rec.push([x, pad_t + ph - (qv * qv) * ph]);
        }
        s.polyline(p_aa, Some("#38bdf8"), 2.4, false, None);
        s.polyline(p_het, Some("#10b981"), 2.4, false, None);
        s.polyline(p_rec, Some("#f43f5e"), 2.4, false, None);

        let cur_x = pad_l + p * pw;
        s.dashed_line(cur_x, pad_t, cur_x, pad_t + ph, "#f59e0b", 1.5, vec![4.0, 4.0]);
        s.circle(cur_x, pad_t + ph - aa_dom * ph, 5.0, Some("#38bdf8"), Some("#ffffff"), 1.5);
        s.circle(cur_x, pad_t + ph - aa_het * ph, 5.0, Some("#10b981"), Some("#ffffff"), 1.5);
        s.circle(cur_x, pad_t + ph - aa_rec * ph, 5.0, Some("#f43f5e"), Some("#ffffff"), 1.5);
        s.text(
            pad_l,
            22.0,
            format!("p(A)={:.2} · AA={:.1}% · Aa={:.1}% · aa={:.1}%", p, aa_dom * 100.0, aa_het * 100.0, aa_rec * 100.0),
            ink,
            Some("bold 11px ui-monospace, monospace"),
            None,
        );
        s.hud = Some(json!({ "aaDom": r2(aa_dom), "aaHet": r2(aa_het), "aaRec": r2(aa_rec) }));
        return s.to_json();
    }

    // Lotka-Volterra RK4 Predator-Prey Time Series
    let alpha = clamp_f(req.alpha, 0.1, 3.0);
    let beta = clamp_f(req.beta, 0.05, 2.0);
    let delta = clamp_f(req.delta, 0.05, 2.0);
    let gamma = clamp_f(req.gamma_pred, 0.05, 2.0);
    let mut x = clamp_f(req.prey0, 0.5, 80.0);
    let mut y = clamp_f(req.pred0, 0.5, 80.0);
    let dt = 0.08;
    let steps = 160usize;
    let mut series: Vec<(f64, f64)> = Vec::with_capacity(steps + 1);
    let mut max_pop = 10.0_f64;

    for _ in 0..=steps {
        series.push((x, y));
        max_pop = max_pop.max(x).max(y);
        let dx1 = alpha * x - beta * x * y;
        let dy1 = delta * x * y - gamma * y;
        let x2 = (x + 0.5 * dt * dx1).max(0.01);
        let y2 = (y + 0.5 * dt * dy1).max(0.01);
        let dx2 = alpha * x2 - beta * x2 * y2;
        let dy2 = delta * x2 * y2 - gamma * y2;
        let x3 = (x + 0.5 * dt * dx2).max(0.01);
        let y3 = (y + 0.5 * dt * dy2).max(0.01);
        let dx3 = alpha * x3 - beta * x3 * y3;
        let dy3 = delta * x3 * y3 - gamma * y3;
        let x4 = (x + dt * dx3).max(0.01);
        let y4 = (y + dt * dy3).max(0.01);
        let dx4 = alpha * x4 - beta * x4 * y4;
        let dy4 = delta * x4 * y4 - gamma * y4;
        x = clamp_f(x + (dt / 6.0) * (dx1 + 2.0 * dx2 + 2.0 * dx3 + dx4), 0.01, 200.0);
        y = clamp_f(y + (dt / 6.0) * (dy1 + 2.0 * dy2 + 2.0 * dy3 + dy4), 0.01, 200.0);
    }

    let pad_l = 42.0;
    let pad_t = 34.0;
    let pw = (w - pad_l - 20.0).max(120.0);
    let ph = (h - 70.0).max(100.0);
    s.stroke_rect(pad_l, pad_t, pw, ph, muted, 1.2);
    let mut prey_pts = Vec::with_capacity(series.len());
    let mut pred_pts = Vec::with_capacity(series.len());
    for (i, &(px, py)) in series.iter().enumerate() {
        let sx = pad_l + safe_div(i as f64, steps as f64, 0.0) * pw;
        prey_pts.push([sx, pad_t + ph - safe_div(px, max_pop, 0.0) * ph * 0.92]);
        pred_pts.push([sx, pad_t + ph - safe_div(py, max_pop, 0.0) * ph * 0.92]);
    }
    s.polyline(prey_pts, Some("#10b981"), 2.4, false, None);
    s.polyline(pred_pts, Some("#f43f5e"), 2.4, false, None);
    s.text(pad_l, 22.0, "Quần thể Con mồi (xanh) vs Vật ăn thịt (đỏ)", ink, Some("bold 11px ui-monospace, monospace"), None);
    s.hud = Some(json!({ "maxPop": r2(max_pop), "finalPrey": r2(x), "finalPred": r2(y) }));
    s.to_json()
}

// =========================================================================
// 4. CHEMISTRY ELECTROCHEMISTRY ENGINE (Galvanic Cell + Nernst + Ion Flow)
// =========================================================================

#[derive(Debug, Deserialize)]
struct ElectrochemReq {
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_340")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_e_an")]
    e0_anode: f64,
    #[serde(default = "def_e_cat")]
    e0_cathode: f64,
    #[serde(default = "def_1")]
    conc_anode: f64,
    #[serde(default = "def_1")]
    conc_cathode: f64,
    #[serde(default = "def_2u")]
    n_electrons: u32,
    #[serde(default = "def_298")]
    temp_k: f64,
}

fn def_e_an() -> f64 { -0.76 }
fn def_e_cat() -> f64 { 0.34 }
fn def_2u() -> u32 { 2 }
fn def_298() -> f64 { 298.15 }

pub fn lab_electrochem_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<ElectrochemReq>(req_json) else {
        return Scene2D::new(640.0, 340.0).to_json();
    };
    let w = clamp_f(req.width, 300.0, 1800.0);
    let h = clamp_f(req.height, 240.0, 1200.0);
    let t = fin(req.time, 0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let glass = if req.is_dark { "#94a3b8" } else { "#475569" };
    let e0_cell = fin(req.e0_cathode, 0.34) - fin(req.e0_anode, -0.76);
    let ca = fin(req.conc_anode, 1.0).max(1e-9);
    let cc = fin(req.conc_cathode, 1.0).max(1e-9);
    let n = req.n_electrons.max(1) as f64;
    let tk = clamp_f(req.temp_k, 250.0, 450.0);
    let q = safe_div(ca, cc, 1.0).max(1e-12);
    let e_cell = e0_cell - safe_div(8.31446 * tk, n * 96485.33, 0.0) * q.ln();

    // Two half-cell beakers
    let bw = (w * 0.30).clamp(110.0, 210.0);
    let bh = (h * 0.48).clamp(100.0, 175.0);
    let by = h - bh - 24.0;
    let lx = w * 0.14;
    let rx = w - lx - bw;

    s.rect(lx + 3.0, by + bh * 0.32, bw - 6.0, bh * 0.68 - 2.0, "rgba(148,163,184,0.22)");
    s.rect(rx + 3.0, by + bh * 0.32, bw - 6.0, bh * 0.68 - 2.0, "rgba(56,189,248,0.34)");
    s.stroke_rect(lx, by, bw, bh, glass, 2.2);
    s.stroke_rect(rx, by, bw, bh, glass, 2.2);

    // Electrodes
    let an_x = lx + bw * 0.32;
    let cat_x = rx + bw * 0.68;
    s.rect(an_x - 8.0, by - 14.0, 16.0, bh * 0.85, "#94a3b8");
    s.rect(cat_x - 8.0, by - 14.0, 16.0, bh * 0.85, "#d97706");

    // Salt bridge
    let sb_y = by - 20.0;
    s.polyline(
        vec![
            [lx + bw * 0.72, by + bh * 0.55],
            [lx + bw * 0.72, sb_y],
            [rx + bw * 0.28, sb_y],
            [rx + bw * 0.28, by + bh * 0.55],
        ],
        Some("#eab308"),
        10.0,
        false,
        None,
    );

    // External wire + Voltmeter + animated electrons
    let top_y = 48.0;
    s.polyline(vec![[an_x, by - 14.0], [an_x, top_y], [cat_x, top_y], [cat_x, by - 14.0]], Some(glass), 2.5, false, None);
    let vmx = w * 0.5;
    s.circle(vmx, top_y, 26.0, Some(if req.is_dark { "#1e293b" } else { "#ffffff" }), Some("#38bdf8"), 2.4);
    s.text(vmx, top_y + 4.0, format!("{:.2}V", e_cell), ink, Some("bold 11px monospace"), Some("center"));

    let dir = if e_cell >= 0.0 { 1.0 } else { -1.0 };
    for k in 0..6 {
        let u = safe_mod(t * 0.35 * dir + (k as f64) / 6.0, 1.0, 0.0);
        let ex = an_x + u * (cat_x - an_x);
        if (ex - vmx).abs() > 28.0 {
            s.circle(ex, top_y, 3.6, Some("#facc15"), None, 0.0);
        }
    }

    s.text(lx + bw * 0.5, h - 8.0, "Anot (−) · Oxi hóa", ink, Some("bold 11px sans-serif"), Some("center"));
    s.text(rx + bw * 0.5, h - 8.0, "Catot (+) · Khử", ink, Some("bold 11px sans-serif"), Some("center"));
    s.hud = Some(json!({ "e0Cell": r2(e0_cell), "eCell": r2(e_cell), "spontaneous": e_cell > 0.0 }));
    s.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiles_mech_thermo_bio_electro_cleanly() {
        for m in ["projectile", "pendulum", "double_pendulum", "spring", "collision_2d"] {
            assert!(!lab_mechanics_frame_json_impl(&json!({ "mode": m, "time": 0.7 }).to_string()).contains("NaN"));
        }
        for m in ["ideal_gas", "pv_cycle", "nuclear_decay"] {
            assert!(!lab_thermo_nuclear_frame_json_impl(&json!({ "mode": m, "time": 1.0 }).to_string()).contains("NaN"));
        }
        for m in ["hardy_weinberg", "lotka_volterra"] {
            assert!(!lab_bio_genetics_frame_json_impl(&json!({ "mode": m }).to_string()).contains("NaN"));
        }
        let ec = lab_electrochem_frame_json_impl(&json!({ "e0_anode": -0.76, "e0_cathode": 0.34 }).to_string());
        let v: serde_json::Value = serde_json::from_str(&ec).unwrap();
        assert!((v["hud"]["eCell"].as_f64().unwrap() - 1.1).abs() < 0.02);
    }
}
