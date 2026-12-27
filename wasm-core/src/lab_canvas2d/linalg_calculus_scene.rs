//! Linear Algebra (2x2 Matrix Morph, 2D/3D Vectors) & Calculus (Riemann / Simpson) Scene Compilers.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, DrawCmd, Scene2D};
use crate::labs::expr::eval_expr_opt;
use serde::Deserialize;
use serde_json::json;
use std::collections::HashMap;
use std::f64::consts::PI;

#[derive(Debug, Deserialize)]
struct LinAlgReq {
    #[serde(default = "def_m2")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_1")]
    morph_t: f64,
    #[serde(default = "def_14")]
    a: f64,
    #[serde(default = "def_06")]
    b: f64,
    #[serde(default = "def_m02")]
    c: f64,
    #[serde(default = "def_12")]
    d: f64,
    #[serde(default = "def_3")]
    ux: f64,
    #[serde(default = "def_15")]
    uy: f64,
    #[serde(default = "def_12")]
    uz: f64,
    #[serde(default = "def_1")]
    vx: f64,
    #[serde(default = "def_3")]
    vy: f64,
    #[serde(default = "def_m08")]
    vz: f64,
    #[serde(default = "def_068")]
    yaw: f64,
    #[serde(default = "def_046")]
    pitch: f64,
}

fn def_m2() -> String { "matrix_2d".to_string() }
fn def_640() -> f64 { 640.0 }
fn def_360() -> f64 { 360.0 }
fn def_1() -> f64 { 1.0 }
fn def_14() -> f64 { 1.4 }
fn def_06() -> f64 { 0.6 }
fn def_m02() -> f64 { -0.2 }
fn def_12() -> f64 { 1.2 }
fn def_3() -> f64 { 3.0 }
fn def_15() -> f64 { 1.5 }
fn def_m08() -> f64 { -0.8 }
fn def_068() -> f64 { 0.68 }
fn def_046() -> f64 { 0.46 }

pub fn lab_linalg_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<LinAlgReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 280.0, 1800.0);
    let h = clamp_f(req.height, 220.0, 1200.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let cx = w * 0.5;
    let cy = h * 0.5;
    let unit = (w.min(h) / 11.0).clamp(22.0, 62.0);
    let grid_col = if req.is_dark { "rgba(148,163,184,0.16)" } else { "rgba(100,116,139,0.18)" };
    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };

    let a = fin(req.a, 1.4);
    let b = fin(req.b, 0.6);
    let c = fin(req.c, -0.2);
    let d = fin(req.d, 1.2);
    let det = a * d - b * c;
    let trace = a + d;
    let disc = trace * trace - 4.0 * det;

    let ux = fin(req.ux, 3.0);
    let uy = fin(req.uy, 1.5);
    let uz = fin(req.uz, 1.2);
    let vx = fin(req.vx, 1.0);
    let vy = fin(req.vy, 3.0);
    let vz = fin(req.vz, -0.8);

    let (u3, v3) = if req.mode == "vectors_3d" {
        ([ux, uy, uz], [vx, vy, vz])
    } else {
        ([ux, uy, 0.0], [vx, vy, 0.0])
    };
    let dot = u3[0] * v3[0] + u3[1] * v3[1] + u3[2] * v3[2];
    let cross = [
        u3[1] * v3[2] - u3[2] * v3[1],
        u3[2] * v3[0] - u3[0] * v3[2],
        u3[0] * v3[1] - u3[1] * v3[0],
    ];
    let nu = (u3[0] * u3[0] + u3[1] * u3[1] + u3[2] * u3[2]).sqrt();
    let nv = (v3[0] * v3[0] + v3[1] * v3[1] + v3[2] * v3[2]).sqrt();
    let cos_ang = clamp_f(safe_div(dot, nu * nv, 1.0), -1.0, 1.0);
    let angle_deg = cos_ang.acos() * 180.0 / PI;
    let cross_norm = (cross[0] * cross[0] + cross[1] * cross[1] + cross[2] * cross[2]).sqrt();
    let proj_k = safe_div(dot, nv * nv, 0.0);

    match req.mode.as_str() {
        "matrix_2d" => {
            let t = clamp_f(req.morph_t, 0.0, 1.0);
            let ma = 1.0 + (a - 1.0) * t;
            let mb = b * t;
            let mc = c * t;
            let md = 1.0 + (d - 1.0) * t;

            let map_pt = |x: f64, y: f64| -> [f64; 2] {
                let tx = ma * x + mb * y;
                let ty = mc * x + md * y;
                [cx + tx * unit, cy - ty * unit]
            };

            // Static background grid
            for k in -6..=6 {
                let kf = k as f64;
                s.line(cx + kf * unit, 0.0, cx + kf * unit, h, grid_col, 1.0);
                s.line(0.0, cy - kf * unit, w, cy - kf * unit, grid_col, 1.0);
            }

            // Transformed grid
            let t_col = if req.is_dark { "rgba(56,189,248,0.28)" } else { "rgba(2,132,199,0.26)" };
            for k in -5..=5 {
                let kf = k as f64;
                let p0 = map_pt(kf, -5.0);
                let p1 = map_pt(kf, 5.0);
                s.line(p0[0], p0[1], p1[0], p1[1], t_col, 1.2);
                let q0 = map_pt(-5.0, kf);
                let q1 = map_pt(5.0, kf);
                s.line(q0[0], q0[1], q1[0], q1[1], t_col, 1.2);
            }

            // Unit square image (determinant parallelogram)
            let p00 = map_pt(0.0, 0.0);
            let p10 = map_pt(1.0, 0.0);
            let p11 = map_pt(1.0, 1.0);
            let p01 = map_pt(0.0, 1.0);
            s.polyline(
                vec![p00, p10, p11, p01],
                Some("#f59e0b"),
                1.8,
                true,
                Some("rgba(245,158,11,0.22)"),
            );
            s.arrow(p00[0], p00[1], p10[0], p10[1], "#ef4444", 3.0, false, Some("Ae₁".to_string()));
            s.arrow(p00[0], p00[1], p01[0], p01[1], "#10b981", 3.0, false, Some("Ae₂".to_string()));

            s.text(
                16.0,
                24.0,
                format!("det(A) = {:.2} · tr(A) = {:.2}", det, trace),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
        }
        "vectors_3d" => {
            let yaw = fin(req.yaw, 0.68);
            let pitch = clamp_f(req.pitch, 0.1, 1.3);
            let cy_r = yaw.cos();
            let sy_r = yaw.sin();
            let cp = pitch.cos();
            let sp = pitch.sin();
            let sc = unit * 0.95;

            let proj = |x: f64, y: f64, z: f64| -> [f64; 2] {
                let rx = x * cy_r - y * sy_r;
                let ry = x * sy_r + y * cy_r;
                let rz = z * cp - ry * sp;
                [cx + rx * sc, cy - rz * sc]
            };

            let o = proj(0.0, 0.0, 0.0);
            let ax = proj(4.5, 0.0, 0.0);
            let ay = proj(0.0, 4.5, 0.0);
            let az = proj(0.0, 0.0, 4.5);
            s.arrow(o[0], o[1], ax[0], ax[1], "#94a3b8", 1.5, false, Some("X".to_string()));
            s.arrow(o[0], o[1], ay[0], ay[1], "#94a3b8", 1.5, false, Some("Y".to_string()));
            s.arrow(o[0], o[1], az[0], az[1], "#94a3b8", 1.5, false, Some("Z".to_string()));

            let pu = proj(u3[0], u3[1], u3[2]);
            let pv = proj(v3[0], v3[1], v3[2]);
            let psum = proj(u3[0] + v3[0], u3[1] + v3[1], u3[2] + v3[2]);
            let pc = proj(cross[0] * 0.4, cross[1] * 0.4, cross[2] * 0.4);

            s.polyline(
                vec![o, pu, psum, pv],
                Some("rgba(168,85,247,0.55)"),
                1.4,
                true,
                Some("rgba(168,85,247,0.18)"),
            );
            s.arrow(o[0], o[1], pu[0], pu[1], "#38bdf8", 3.0, false, Some("u".to_string()));
            s.arrow(o[0], o[1], pv[0], pv[1], "#10b981", 3.0, false, Some("v".to_string()));
            s.arrow(o[0], o[1], pc[0], pc[1], "#f43f5e", 2.8, false, Some("u×v".to_string()));
            s.text(
                16.0,
                24.0,
                format!("u·v = {:.2} · |u×v| = {:.2} · ∠ = {:.1}°", dot, cross_norm, angle_deg),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
        }
        _ => {
            for k in -6..=6 {
                let kf = k as f64;
                s.line(cx + kf * unit, 0.0, cx + kf * unit, h, grid_col, 1.0);
                s.line(0.0, cy - kf * unit, w, cy - kf * unit, grid_col, 1.0);
            }
            s.line(0.0, cy, w, cy, "#64748b", 1.5);
            s.line(cx, 0.0, cx, h, "#64748b", 1.5);

            let pu = [cx + ux * unit, cy - uy * unit];
            let pv = [cx + vx * unit, cy - vy * unit];
            let psum = [cx + (ux + vx) * unit, cy - (uy + vy) * unit];
            let pproj = [cx + (vx * proj_k) * unit, cy - (vy * proj_k) * unit];

            s.polyline(
                vec![[cx, cy], pu, psum, pv],
                Some("rgba(99,102,241,0.45)"),
                1.3,
                true,
                Some("rgba(99,102,241,0.12)"),
            );
            s.dashed_line(pu[0], pu[1], pproj[0], pproj[1], "#f59e0b", 1.5, vec![4.0, 4.0]);
            s.arrow(cx, cy, pproj[0], pproj[1], "#f59e0b", 2.4, false, Some("proj".to_string()));
            s.arrow(cx, cy, psum[0], psum[1], "#a855f7", 2.2, true, Some("u+v".to_string()));
            s.arrow(cx, cy, pu[0], pu[1], "#38bdf8", 3.0, false, Some("u".to_string()));
            s.arrow(cx, cy, pv[0], pv[1], "#10b981", 3.0, false, Some("v".to_string()));
            s.circle(pu[0], pu[1], 6.0, Some("#38bdf8"), Some("#ffffff"), 1.8);
            s.circle(pv[0], pv[1], 6.0, Some("#10b981"), Some("#ffffff"), 1.8);
            s.text(
                16.0,
                24.0,
                format!("u·v = {:.2} · ∠ = {:.1}° · |u|={:.2}, |v|={:.2}", dot, angle_deg, nu, nv),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
        }
    }

    let eig_real = disc >= -1e-9;
    let eig_vals = if eig_real {
        let sq = disc.max(0.0).sqrt();
        [r2(0.5 * (trace + sq)), r2(0.5 * (trace - sq))]
    } else {
        [0.0, 0.0]
    };

    s.hud = Some(json!({
        "det": r2(det),
        "trace": r2(trace),
        "eigenReal": eig_real,
        "eigVals": eig_vals,
        "dot": r2(dot),
        "cross": [r2(cross[0]), r2(cross[1]), r2(cross[2])],
        "crossNorm": r2(cross_norm),
        "angleDeg": r2(angle_deg),
        "nu": r2(nu),
        "nv": r2(nv),
        "unit": r2(unit),
    }));
    s.to_json()
}

#[derive(Debug, Deserialize)]
struct CalculusReq {
    expr: String,
    #[serde(default)]
    params: HashMap<String, f64>,
    #[serde(default = "def_mid")]
    method: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_true")]
    show_deriv: bool,
    #[serde(default = "def_m2f")]
    a_bound: f64,
    #[serde(default = "def_25f")]
    b_bound: f64,
    #[serde(default = "def_12u")]
    subintervals: u32,
    #[serde(default = "def_1")]
    x0: f64,
}

fn def_mid() -> String { "midpoint".to_string() }
fn def_true() -> bool { true }
fn def_m2f() -> f64 { -2.0 }
fn def_25f() -> f64 { 2.5 }
fn def_12u() -> u32 { 12 }

pub fn lab_calculus_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<CalculusReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 280.0, 1800.0);
    let h = clamp_f(req.height, 220.0, 1200.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let mut base = req.params.clone();
    base.entry("a".to_string()).or_insert(1.0);
    base.entry("b".to_string()).or_insert(1.0);
    base.entry("c".to_string()).or_insert(0.0);
    base.entry("d".to_string()).or_insert(0.0);
    base.entry("k".to_string()).or_insert(1.0);

    let f = |x: f64| -> f64 {
        let mut v = base.clone();
        v.insert("x".to_string(), x);
        let y = eval_expr_opt(&req.expr, &v).unwrap_or(f64::NAN);
        if y.is_finite() && y.abs() < 1e4 { y } else { f64::NAN }
    };

    let a_raw = fin(req.a_bound, -2.0);
    let b_raw = fin(req.b_bound, 2.5);
    let (x_lo, x_hi) = if (b_raw - a_raw).abs() < 0.25 {
        (a_raw, a_raw + 3.0)
    } else if a_raw < b_raw {
        (a_raw, b_raw)
    } else {
        (b_raw, a_raw)
    };
    let sub_n = req.subintervals.clamp(2, 60) as usize;
    let dx = (x_hi - x_lo) / (sub_n as f64);

    let mut left = 0.0;
    let mut right = 0.0;
    let mut mid = 0.0;
    let mut trap = 0.0;
    let mut simp = 0.0;
    let mut strips: Vec<(f64, f64, f64, f64, f64)> = Vec::with_capacity(sub_n);

    for i in 0..sub_n {
        let xl = x_lo + (i as f64) * dx;
        let xr = xl + dx;
        let xm = 0.5 * (xl + xr);
        let fl = f(xl);
        let fm = f(xm);
        let fr = f(xr);
        if fl.is_finite() && fm.is_finite() && fr.is_finite() {
            left += fl * dx;
            right += fr * dx;
            mid += fm * dx;
            trap += 0.5 * (fl + fr) * dx;
            simp += ((fl + 4.0 * fm + fr) * dx) / 6.0;
            strips.push((xl, xr, fl, fm, fr));
        }
    }

    let pad_v = ((x_hi - x_lo) * 0.25).max(1.2);
    let vx_min = x_lo - pad_v;
    let vx_max = x_hi + pad_v;
    let samples = 180usize;
    let mut curve_xy = Vec::with_capacity(samples);
    let mut y_min = -1.0_f64;
    let mut y_max = 1.0_f64;

    for i in 0..samples {
        let x = vx_min + ((vx_max - vx_min) * (i as f64)) / ((samples - 1) as f64);
        let y = f(x);
        if y.is_finite() {
            y_min = y_min.min(y);
            y_max = y_max.max(y);
        }
        curve_xy.push((x, y));
    }
    let y_pad = ((y_max - y_min) * 0.2).max(1.0);
    y_min = (y_min - y_pad).max(-50.0);
    y_max = (y_max + y_pad).min(50.0);

    let pad_l = 38.0;
    let pad_r = 16.0;
    let pad_t = 24.0;
    let pad_b = 28.0;
    let pw = (w - pad_l - pad_r).max(40.0);
    let ph = (h - pad_t - pad_b).max(40.0);
    let sx = |x: f64| pad_l + safe_div(x - vx_min, vx_max - vx_min, 0.0) * pw;
    let sy = |y: f64| pad_t + safe_div(y_max - y, y_max - y_min, 0.5) * ph;

    // Axes
    let axis_y = clamp_f(sy(0.0), pad_t, pad_t + ph);
    s.line(pad_l, axis_y, pad_l + pw, axis_y, "#64748b", 1.5);
    if vx_min <= 0.0 && vx_max >= 0.0 {
        let ax = sx(0.0);
        s.line(ax, pad_t, ax, pad_t + ph, "#64748b", 1.5);
    }

    // Draw Riemann / Trapezoid / Simpson strips
    for &(xl, xr, fl, fm, fr) in &strips {
        let x1 = sx(xl);
        let x2 = sx(xr);
        let poly = match req.method.as_str() {
            "left" => vec![[x1, axis_y], [x1, sy(fl)], [x2, sy(fl)], [x2, axis_y]],
            "right" => vec![[x1, axis_y], [x1, sy(fr)], [x2, sy(fr)], [x2, axis_y]],
            "trapezoid" => vec![[x1, axis_y], [x1, sy(fl)], [x2, sy(fr)], [x2, axis_y]],
            "simpson" => {
                let mut p = vec![[x1, axis_y]];
                for k in 0..=6 {
                    let u = (k as f64) / 6.0;
                    let xu = xl + u * (xr - xl);
                    // Lagrange quadratic interpolation through (xl,fl), (xm,fm), (xr,fr)
                    let l0 = (u - 0.5) * (u - 1.0) * 2.0;
                    let l1 = -4.0 * u * (u - 1.0);
                    let l2 = 2.0 * u * (u - 0.5);
                    let yu = l0 * fl + l1 * fm + l2 * fr;
                    p.push([sx(xu), sy(yu)]);
                }
                p.push([x2, axis_y]);
                p
            }
            _ => vec![[x1, axis_y], [x1, sy(fm)], [x2, sy(fm)], [x2, axis_y]],
        };
        let positive = (fl + fm + fr) >= 0.0;
        let fill = if positive {
            "rgba(16,185,129,0.28)"
        } else {
            "rgba(244,63,94,0.28)"
        };
        let stroke = if positive {
            "rgba(16,185,129,0.75)"
        } else {
            "rgba(244,63,94,0.75)"
        };
        s.polyline(poly, Some(stroke), 1.1, true, Some(fill));
    }

    // Derivative f'(x) dashed curve
    let hd = 1e-3;
    if req.show_deriv {
        let mut dpts = Vec::new();
        for i in (0..samples).step_by(2) {
            let x = curve_xy[i].0;
            let df = (f(x + hd) - f(x - hd)) / (2.0 * hd);
            if df.is_finite() {
                dpts.push([sx(x), clamp_f(sy(df), pad_t, pad_t + ph)]);
            }
        }
        if dpts.len() >= 2 {
            s.cmds.push(DrawCmd::Polyline {
                pts: dpts.into_iter().map(|p| [r2(p[0]), r2(p[1])]).collect(),
                stroke: Some("#f59e0b".to_string()),
                line_w: Some(1.6),
                close: None,
                fill: None,
                dash: Some(vec![5.0, 4.0]),
                alpha: Some(0.85),
            });
        }
    }

    // Main curve f(x)
    let fpts: Vec<[f64; 2]> = curve_xy
        .iter()
        .filter(|(_, y)| y.is_finite())
        .map(|&(x, y)| [sx(x), clamp_f(sy(y), pad_t, pad_t + ph)])
        .collect();
    s.polyline(fpts, Some("#38bdf8"), 2.8, false, None);

    // 5-point stencil derivatives & tangent line at x0
    let x0 = clamp_f(req.x0, vx_min, vx_max);
    let fx0 = f(x0);
    let df1 = (-f(x0 + 2.0 * hd) + 8.0 * f(x0 + hd) - 8.0 * f(x0 - hd) + f(x0 - 2.0 * hd)) / (12.0 * hd);
    let df2 = (-f(x0 + 2.0 * hd) + 16.0 * f(x0 + hd) - 30.0 * fx0 + 16.0 * f(x0 - hd) - f(x0 - 2.0 * hd))
        / (12.0 * hd * hd);
    if fx0.is_finite() && df1.is_finite() {
        let span_t = (vx_max - vx_min) * 0.18;
        s.line(
            sx(x0 - span_t),
            clamp_f(sy(fx0 - df1 * span_t), pad_t, pad_t + ph),
            sx(x0 + span_t),
            clamp_f(sy(fx0 + df1 * span_t), pad_t, pad_t + ph),
            "#f43f5e",
            2.2,
        );
        s.circle(sx(x0), clamp_f(sy(fx0), pad_t, pad_t + ph), 5.5, Some("#f43f5e"), Some("#ffffff"), 1.8);
    }

    s.hud = Some(json!({
        "x0": r2(x0),
        "fx0": if fx0.is_finite() { r2(fx0) } else { 0.0 },
        "df1": if df1.is_finite() { r2(df1) } else { 0.0 },
        "df2": if df2.is_finite() { r2(df2) } else { 0.0 },
        "left": r2(left),
        "right": r2(right),
        "midpoint": r2(mid),
        "trapezoid": r2(trap),
        "simpson": r2(simp),
        "vxMin": r2(vx_min),
        "vxMax": r2(vx_max),
        "padL": pad_l,
        "padR": pad_r,
    }));
    s.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_linalg_and_simpson_integral_accuracy() {
        let la = lab_linalg_frame_json_impl(&json!({ "mode": "matrix_2d", "a": 2.0, "b": 0.0, "c": 0.0, "d": 3.0 }).to_string());
        let vl: serde_json::Value = serde_json::from_str(&la).unwrap();
        assert_eq!(vl["hud"]["det"], 6.0);

        // Integral of x^2 from 0 to 3 is exactly 9.0 under Simpson's rule
        let ca = lab_calculus_frame_json_impl(
            &json!({ "expr": "x^2", "method": "simpson", "a_bound": 0.0, "b_bound": 3.0, "subintervals": 12 }).to_string(),
        );
        let vc: serde_json::Value = serde_json::from_str(&ca).unwrap();
        let simp = vc["hud"]["simpson"].as_f64().unwrap();
        assert!((simp - 9.0).abs() < 0.02);
    }
}
