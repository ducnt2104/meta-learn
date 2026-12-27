//! Physics Interactive 5-Mode Lab Compiler (`circuit`, `oscillation`, `optics`, `projectile`, `wave`).
//!
//! Compiles complete Canvas2D scenes + finite-safe readouts for `PhysicsInteractiveLab.tsx`.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, Scene2D};
use serde::Deserialize;
use serde_json::json;
use std::f64::consts::PI;

#[derive(Debug, Deserialize)]
struct PhysInteractiveReq {
    mode: String,
    time: f64,
    #[serde(default = "def_parallel")]
    topology: String,
    #[serde(default = "def_12")]
    voltage: f64,
    #[serde(default = "def_6")]
    r1: f64,
    #[serde(default = "def_12")]
    r2: f64,
    #[serde(default = "def_4")]
    amp: f64,
    #[serde(default = "def_2")]
    omega: f64,
    #[serde(default)]
    phase: f64,
    #[serde(default = "def_conv")]
    lens_type: String,
    #[serde(default = "def_120")]
    focal: f64,
    #[serde(default = "def_210")]
    obj_dist: f64,
    #[serde(default = "def_22")]
    v0: f64,
    #[serde(default = "def_45")]
    launch_deg: f64,
    #[serde(default = "def_98")]
    gravity: f64,
    #[serde(default = "def_42")]
    wave_amp: f64,
    #[serde(default = "def_12f")]
    wave_freq: f64,
    #[serde(default = "def_140")]
    wavelength: f64,
}

fn def_parallel() -> String {
    "parallel".to_string()
}
fn def_conv() -> String {
    "converging".to_string()
}
fn def_12() -> f64 { 12.0 }
fn def_6() -> f64 { 6.0 }
fn def_4() -> f64 { 4.0 }
fn def_2() -> f64 { 2.0 }
fn def_120() -> f64 { 120.0 }
fn def_210() -> f64 { 210.0 }
fn def_22() -> f64 { 22.0 }
fn def_45() -> f64 { 45.0 }
fn def_98() -> f64 { 9.8 }
fn def_42() -> f64 { 42.0 }
fn def_12f() -> f64 { 1.2 }
fn def_140() -> f64 { 140.0 }

pub fn lab_phys_interactive_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<PhysInteractiveReq>(req_json) else {
        return Scene2D::new(640.0, 270.0).to_json();
    };

    const W: f64 = 640.0;
    const H: f64 = 270.0;
    let mut s = Scene2D::new(W, H);
    s.clear("#09090b");

    let t_raw = fin(req.time, 0.0);

    // Precompute physical readouts (always finite-safe)
    let safe_r1 = fin(req.r1, 6.0).max(0.5);
    let safe_r2 = fin(req.r2, 12.0).max(0.5);
    let safe_v = clamp_f(req.voltage, 0.0, 120.0);
    let is_series = req.topology == "series";
    let r_eq = if is_series {
        safe_r1 + safe_r2
    } else {
        safe_div(safe_r1 * safe_r2, safe_r1 + safe_r2, 1.0)
    };
    let total_i = safe_div(safe_v, r_eq, 0.0);
    let i1 = if is_series { total_i } else { safe_div(safe_v, safe_r1, 0.0) };
    let i2 = if is_series { total_i } else { safe_div(safe_v, safe_r2, 0.0) };
    let power = safe_v * total_i;

    let safe_focal = fin(req.focal, 120.0).max(20.0);
    let safe_obj_dist = fin(req.obj_dist, 210.0).max(10.0);
    let eff_f = if req.lens_type == "converging" {
        safe_focal
    } else {
        -safe_focal
    };
    let denom = safe_obj_dist - eff_f;
    let img_at_inf = denom.abs() < 2.0;
    let img_dist = if img_at_inf {
        0.0
    } else {
        safe_div(safe_obj_dist * eff_f, denom, 0.0)
    };
    let mag = if img_at_inf {
        0.0
    } else {
        safe_div(-img_dist, safe_obj_dist, 0.0)
    };

    let safe_v0 = clamp_f(req.v0, 1.0, 100.0);
    let safe_deg = clamp_f(req.launch_deg, 5.0, 89.0);
    let safe_g = fin(req.gravity, 9.8).max(0.5);
    let launch_rad = safe_deg * PI / 180.0;
    let vx = safe_v0 * launch_rad.cos();
    let vy = safe_v0 * launch_rad.sin();
    let flight_time = safe_div(2.0 * vy, safe_g, 0.0);
    let max_height = safe_div(vy * vy, 2.0 * safe_g, 0.0);
    let range_dist = vx * flight_time;

    let safe_amp = clamp_f(req.amp, 0.5, 8.0);
    let safe_omega = fin(req.omega, 2.0).max(0.1);
    let safe_phase = fin(req.phase, 0.0);
    let osc_period = safe_div(2.0 * PI, safe_omega, 0.0);
    let osc_vmax = safe_amp.abs() * safe_omega;

    let safe_w_amp = clamp_f(req.wave_amp, 5.0, 85.0);
    let safe_w_freq = fin(req.wave_freq, 1.2).max(0.1);
    let safe_wlen = fin(req.wavelength, 140.0).max(20.0);
    let wave_speed = safe_div(safe_wlen, 100.0, 1.4) * safe_w_freq;
    let wave_period = safe_div(1.0, safe_w_freq, 0.0);

    match req.mode.as_str() {
        "circuit" => {
            let speed = clamp_f(total_i * 0.45, 0.4, 4.5);
            let t = t_raw * 60.0 * speed;

            s.stroke_rect(110.0, 50.0, 420.0, 170.0, "#71717a", 3.0);
            if !is_series {
                s.line(110.0, 135.0, 530.0, 135.0, "#71717a", 3.0);
            }
            // Battery source cutout & terminals
            s.rect(92.0, 110.0, 36.0, 50.0, "#09090b");
            s.line(95.0, 125.0, 125.0, 125.0, "#22c55e", 4.0);
            s.line(100.0, 145.0, 120.0, 145.0, "#ef4444", 2.0);
            s.text(
                50.0,
                140.0,
                format!("{:.0}V", safe_v),
                "#fafafa",
                Some("bold 12px monospace"),
                None,
            );

            if is_series {
                s.rect(210.0, 34.0, 90.0, 32.0, "#1e293b");
                s.stroke_rect(210.0, 34.0, 90.0, 32.0, "#38bdf8", 2.0);
                s.rect(350.0, 34.0, 90.0, 32.0, "#1e293b");
                s.stroke_rect(350.0, 34.0, 90.0, 32.0, "#38bdf8", 2.0);
                s.text(
                    224.0,
                    54.0,
                    format!("R1={:.1}Ω", safe_r1),
                    "#ffffff",
                    Some("bold 12px monospace"),
                    None,
                );
                s.text(
                    364.0,
                    54.0,
                    format!("R2={:.1}Ω", safe_r2),
                    "#ffffff",
                    Some("bold 12px monospace"),
                    None,
                );
            } else {
                s.rect(275.0, 34.0, 90.0, 32.0, "#1e293b");
                s.stroke_rect(275.0, 34.0, 90.0, 32.0, "#38bdf8", 2.0);
                s.rect(275.0, 119.0, 90.0, 32.0, "#1e293b");
                s.stroke_rect(275.0, 119.0, 90.0, 32.0, "#38bdf8", 2.0);
                s.text(
                    288.0,
                    54.0,
                    format!("R1={:.1}Ω", safe_r1),
                    "#ffffff",
                    Some("bold 12px monospace"),
                    None,
                );
                s.text(
                    288.0,
                    139.0,
                    format!("R2={:.1}Ω", safe_r2),
                    "#ffffff",
                    Some("bold 12px monospace"),
                    None,
                );
            }

            // Moving charge carriers on main return rail
            for k in 0..10 {
                let p = safe_mod(t * 2.0 + (k as f64) * 42.0, 420.0, 0.0);
                s.circle(110.0 + p, 220.0, 4.0, Some("#facc15"), None, 0.0);
            }
            let safe_den_i = total_i.max(0.2);
            for k in 0..8 {
                let p1 = safe_mod(
                    t * safe_div(i1, safe_den_i, 0.5) * 2.4 + (k as f64) * 52.0,
                    420.0,
                    0.0,
                );
                s.circle(530.0 - p1, 50.0, 3.5, Some("#38bdf8"), None, 0.0);
                if !is_series {
                    let p2 = safe_mod(
                        t * safe_div(i2, safe_den_i, 0.5) * 2.4 + (k as f64) * 52.0,
                        420.0,
                        0.0,
                    );
                    s.circle(530.0 - p2, 135.0, 3.5, Some("#a78bfa"), None, 0.0);
                }
            }
        }
        "oscillation" => {
            let t = t_raw * 1.5;
            let x = safe_amp * (safe_omega * t + safe_phase).cos();
            let cx = 135.0;
            let cy = 135.0;
            let px = cx + x * 14.0;

            s.line(30.0, 95.0, 30.0, 175.0, "#71717a", 4.0);
            let mut coil_pts = Vec::with_capacity(12);
            coil_pts.push([30.0, cy]);
            for i in 1..=10 {
                let sx = 30.0 + ((px - 30.0) * (i as f64)) / 10.0;
                coil_pts.push([sx, cy + if i % 2 == 0 { -12.0 } else { 12.0 }]);
            }
            coil_pts.push([px, cy]);
            s.polyline(coil_pts, Some("#38bdf8"), 2.5, false, None);

            s.rect(px - 18.0, cy - 18.0, 36.0, 36.0, "#2563eb");
            s.text(px - 5.0, cy + 4.0, "m", "#fafafa", Some("bold 11px monospace"), None);

            // Real-time x(t) and v(t) oscilloscope trace
            let gx = 260.0;
            s.line(gx, cy, W - 20.0, cy, "#3f3f46", 1.0);
            let mut x_pts = Vec::with_capacity(180);
            let mut v_pts = Vec::with_capacity(180);
            for i in 0..175 {
                let px_i = gx + (i as f64) * 2.0;
                let tt = t - (350.0 - (i as f64) * 2.0) * 0.015;
                let yx = cy - safe_amp * (safe_omega * tt + safe_phase).cos() * 14.0;
                let yv = cy + safe_amp * safe_omega * (safe_omega * tt + safe_phase).sin() * 5.0;
                x_pts.push([px_i, clamp_f(yx, 16.0, H - 16.0)]);
                v_pts.push([px_i, clamp_f(yv, 16.0, H - 16.0)]);
            }
            s.polyline(x_pts, Some("#22c55e"), 2.0, false, None);
            s.polyline(v_pts, Some("#f59e0b"), 1.6, false, None);
            s.text(W - 55.0, 36.0, "x(t)", "#22c55e", Some("bold 11px monospace"), None);
            s.text(W - 55.0, 52.0, "v(t)", "#f59e0b", Some("bold 11px monospace"), None);
            s.text(
                35.0,
                36.0,
                format!("x = {:.2} cm", x),
                "#e4e4e7",
                Some("bold 11px monospace"),
                None,
            );
        }
        "optics" => {
            let axis_y = H * 0.5;
            let lens_x = W * 0.5;
            s.dashed_line(20.0, axis_y, W - 20.0, axis_y, "#52525b", 1.5, vec![5.0, 5.0]);
            s.line(lens_x, 32.0, lens_x, H - 32.0, "#38bdf8", 3.0);

            // Converging or diverging arrowheads on lens
            if req.lens_type == "converging" {
                s.polyline(
                    vec![[lens_x - 7.0, 42.0], [lens_x, 30.0], [lens_x + 7.0, 42.0]],
                    Some("#38bdf8"),
                    2.2,
                    false,
                    None,
                );
                s.polyline(
                    vec![
                        [lens_x - 7.0, H - 42.0],
                        [lens_x, H - 30.0],
                        [lens_x + 7.0, H - 42.0],
                    ],
                    Some("#38bdf8"),
                    2.2,
                    false,
                    None,
                );
            } else {
                s.polyline(
                    vec![[lens_x - 7.0, 26.0], [lens_x, 38.0], [lens_x + 7.0, 26.0]],
                    Some("#38bdf8"),
                    2.2,
                    false,
                    None,
                );
                s.polyline(
                    vec![
                        [lens_x - 7.0, H - 26.0],
                        [lens_x, H - 38.0],
                        [lens_x + 7.0, H - 26.0],
                    ],
                    Some("#38bdf8"),
                    2.2,
                    false,
                    None,
                );
            }

            // Focal points F and F'
            s.circle(lens_x - safe_focal, axis_y, 4.0, Some("#f59e0b"), None, 0.0);
            s.circle(lens_x + safe_focal, axis_y, 4.0, Some("#f59e0b"), None, 0.0);
            s.text(lens_x - safe_focal - 6.0, axis_y + 18.0, "F", "#f59e0b", Some("bold 11px monospace"), None);
            s.text(lens_x + safe_focal - 6.0, axis_y + 18.0, "F'", "#f59e0b", Some("bold 11px monospace"), None);

            // Object arrow AB
            let obj_x = clamp_f(lens_x - safe_obj_dist, 30.0, lens_x - 18.0);
            let obj_h = 54.0;
            let obj_top_y = axis_y - obj_h;
            s.arrow(obj_x, axis_y, obj_x, obj_top_y, "#22c55e", 2.8, false, Some("AB".to_string()));

            // Principal ray 1 (parallel -> focus) & ray 2 (through optical center O)
            s.line(obj_x, obj_top_y, lens_x, obj_top_y, "#f43f5e", 1.8);
            if !img_at_inf {
                let img_x = clamp_f(lens_x + img_dist, 24.0, W - 24.0);
                let img_h = clamp_f(obj_h * mag, -110.0, 110.0);
                let img_top_y = axis_y - img_h;
                let is_virtual = img_dist < 0.0;
                if is_virtual {
                    s.dashed_line(lens_x, obj_top_y, img_x, img_top_y, "#f43f5e", 1.6, vec![4.0, 4.0]);
                    s.dashed_line(lens_x, axis_y, img_x, img_top_y, "#eab308", 1.6, vec![4.0, 4.0]);
                    s.line(obj_x, obj_top_y, lens_x, axis_y, "#eab308", 1.8);
                } else {
                    s.line(lens_x, obj_top_y, img_x, img_top_y, "#f43f5e", 1.8);
                    s.line(obj_x, obj_top_y, img_x, img_top_y, "#eab308", 1.8);
                }
                s.arrow(
                    img_x,
                    axis_y,
                    img_x,
                    img_top_y,
                    if is_virtual { "#a78bfa" } else { "#38bdf8" },
                    2.8,
                    is_virtual,
                    Some("A'B'".to_string()),
                );
            }
        }
        "projectile" => {
            let ground_y = H - 34.0;
            let start_x = 46.0;
            s.line(20.0, ground_y, W - 20.0, ground_y, "#52525b", 2.0);

            let scale_x = safe_div(W - 92.0, range_dist.max(10.0), 8.0);
            let scale_y = safe_div(H - 80.0, max_height.max(5.0), 8.0);
            let scale = scale_x.min(scale_y);

            let mut traj = Vec::with_capacity(64);
            for i in 0..=60 {
                let tt = flight_time * (i as f64) / 60.0;
                let x = start_x + vx * tt * scale;
                let y = ground_y - (vy * tt - 0.5 * safe_g * tt * tt).max(0.0) * scale;
                traj.push([x, y]);
            }
            s.polyline(traj, Some("#38bdf8"), 2.2, false, None);

            // Animated projectile ball + velocity vector
            let cur_t = if flight_time > 0.05 {
                safe_mod(t_raw, flight_time + 0.6, 0.0).min(flight_time)
            } else {
                0.0
            };
            let bx = start_x + vx * cur_t * scale;
            let by = ground_y - (vy * cur_t - 0.5 * safe_g * cur_t * cur_t).max(0.0) * scale;
            let cur_vy = vy - safe_g * cur_t;
            s.arrow(
                bx,
                by,
                bx + vx * 1.4,
                by - cur_vy * 1.4,
                "#f59e0b",
                2.0,
                false,
                Some("v".to_string()),
            );
            s.circle(bx, by, 7.0, Some("#f43f5e"), Some("#ffffff"), 1.6);

            // Peak height guide
            let peak_x = start_x + vx * (flight_time * 0.5) * scale;
            let peak_y = ground_y - max_height * scale;
            s.dashed_line(peak_x, ground_y, peak_x, peak_y, "#10b981", 1.3, vec![4.0, 4.0]);
            s.text(
                peak_x + 6.0,
                peak_y + 12.0,
                format!("H = {:.1} m", max_height),
                "#10b981",
                Some("bold 11px monospace"),
                None,
            );
            s.text(
                W - 155.0,
                28.0,
                format!("L = {:.1} m · T = {:.2} s", range_dist, flight_time),
                "#e4e4e7",
                Some("bold 11px monospace"),
                None,
            );
        }
        _ => {
            // Transverse mechanical wave
            let mid_y = H * 0.5;
            s.dashed_line(20.0, mid_y, W - 20.0, mid_y, "#3f3f46", 1.2, vec![5.0, 5.0]);
            let omega_w = 2.0 * PI * safe_w_freq;
            let k_w = safe_div(2.0 * PI, safe_wlen, 0.045);

            let mut wave_pts = Vec::with_capacity(120);
            for i in 0..=115 {
                let px = 24.0 + ((W - 48.0) * (i as f64)) / 115.0;
                let y = mid_y - safe_w_amp * (omega_w * t_raw - k_w * (px - 24.0)).sin();
                wave_pts.push([px, y]);
            }
            s.polyline(wave_pts, Some("#38bdf8"), 2.6, false, None);

            // Highlight discrete medium particles oscillating vertically
            for i in 0..24 {
                let px = 24.0 + ((W - 48.0) * (i as f64)) / 23.0;
                let y = mid_y - safe_w_amp * (omega_w * t_raw - k_w * (px - 24.0)).sin();
                let color = if i == 6 { "#f43f5e" } else { "#fbbf24" };
                s.circle(px, y, if i == 6 { 5.2 } else { 3.2 }, Some(color), None, 0.0);
            }

            // Wavelength bracket
            let bx1 = 90.0;
            let bx2 = (bx1 + safe_wlen).min(W - 30.0);
            s.arrow(bx1, 34.0, bx2, 34.0, "#10b981", 1.8, false, Some(format!("λ={:.2}m", safe_wlen / 100.0)));
            s.text(
                W - 180.0,
                H - 18.0,
                format!("v = {:.2} m/s · T = {:.2} s", wave_speed, wave_period),
                "#e4e4e7",
                Some("bold 11px monospace"),
                None,
            );
        }
    }

    s.hud = Some(json!({
        "rEq": r2(r_eq),
        "totalI": r2(total_i),
        "i1": r2(i1),
        "i2": r2(i2),
        "power": r2(power),
        "imgAtInf": img_at_inf,
        "imgDist": r2(img_dist),
        "magnification": r2(mag),
        "flightTime": r2(flight_time),
        "maxHeight": r2(max_height),
        "rangeDist": r2(range_dist),
        "oscPeriod": r2(osc_period),
        "oscVmax": r2(osc_vmax),
        "waveSpeed": r2(wave_speed),
        "wavePeriod": r2(wave_period),
    }));
    s.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiles_all_five_physics_modes_cleanly() {
        for mode in ["circuit", "oscillation", "optics", "projectile", "wave"] {
            let req = json!({ "mode": mode, "time": 0.45 });
            let out = lab_phys_interactive_frame_json_impl(&req.to_string());
            let parsed: serde_json::Value = serde_json::from_str(&out).unwrap();
            assert!(!parsed["cmds"].as_array().unwrap().is_empty());
            assert!(!out.contains("NaN"));
        }
    }
}
