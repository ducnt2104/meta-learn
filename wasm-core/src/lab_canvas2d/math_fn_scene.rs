//! Math Function 2D Analysis & 3D Surface Mesh Painter-Sort Projection Compiler.
//!
//! Compiles complete Canvas2D scenes for `MathFunction2D3DEngine.tsx`, using
//! `crate::labs::expr::eval_lab_expr` for arbitrary symbolic expressions.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, Scene2D};
use crate::labs::expr::eval_expr_opt;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

#[derive(Debug, Deserialize)]
struct MathFnReq {
    #[serde(default = "def_2d")]
    view_mode: String,
    expr: String,
    #[serde(default)]
    expr_3d: String,
    #[serde(default)]
    params: HashMap<String, f64>,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_380")]
    height: f64,
    #[serde(default = "def_xm")]
    x_min: f64,
    #[serde(default = "def_xp")]
    x_max: f64,
    #[serde(default = "def_x0")]
    x0: f64,
    #[serde(default = "def_true")]
    show_derivative: bool,
    #[serde(default = "def_true")]
    xray_mode: bool,
    #[serde(default)]
    is_dark: bool,
    #[serde(default)]
    is_quadratic_draggable: bool,
    #[serde(default = "def_yaw")]
    yaw: f64,
    #[serde(default = "def_pitch")]
    pitch: f64,
    #[serde(default)]
    phase: f64,
}

fn def_2d() -> String { "2d".to_string() }
fn def_640() -> f64 { 640.0 }
fn def_380() -> f64 { 380.0 }
fn def_xm() -> f64 { -6.0 }
fn def_xp() -> f64 { 6.0 }
fn def_x0() -> f64 { 1.0 }
fn def_true() -> bool { true }
fn def_yaw() -> f64 { 0.72 }
fn def_pitch() -> f64 { 0.56 }

fn nice_grid_step(span: f64) -> f64 {
    let raw = safe_div(span.abs(), 8.0, 1.0).max(1e-4);
    let pow10 = 10.0_f64.powf(raw.log10().floor());
    let norm = raw / pow10;
    let mult = if norm <= 1.5 {
        1.0
    } else if norm <= 3.5 {
        2.0
    } else if norm <= 7.5 {
        5.0
    } else {
        10.0
    };
    (mult * pow10).max(1e-4)
}

fn height_color(t: f64, is_dark: bool) -> String {
    let u = clamp_f(t, 0.0, 1.0);
    let stops: [[f64; 3]; 5] = if is_dark {
        [
            [56.0, 70.0, 198.0],
            [14.0, 165.0, 233.0],
            [16.0, 185.0, 129.0],
            [245.0, 158.0, 11.0],
            [244.0, 63.0, 94.0],
        ]
    } else {
        [
            [67.0, 56.0, 202.0],
            [2.0, 132.0, 199.0],
            [5.0, 150.0, 105.0],
            [217.0, 119.0, 6.0],
            [225.0, 29.0, 72.0],
        ]
    };
    let scaled = u * 4.0;
    let idx = (scaled.floor() as usize).min(3);
    let frac = scaled - (idx as f64);
    let c0 = stops[idx];
    let c1 = stops[idx + 1];
    let r = (c0[0] + (c1[0] - c0[0]) * frac).round() as u8;
    let g = (c0[1] + (c1[1] - c0[1]) * frac).round() as u8;
    let b = (c0[2] + (c1[2] - c0[2]) * frac).round() as u8;
    format!("rgb({},{},{})", r, g, b)
}

fn eval_xy(expr: &str, base: &HashMap<String, f64>, x: f64, y: Option<f64>) -> f64 {
    let mut vars = base.clone();
    vars.insert("x".to_string(), x);
    if let Some(yv) = y {
        vars.insert("y".to_string(), yv);
    }
    let v = eval_expr_opt(expr, &vars).unwrap_or(f64::NAN);
    if v.is_finite() && v.abs() < 1e4 {
        v
    } else {
        f64::NAN
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct LocalExtremum {
    pub kind: &'static str,
    pub x: f64,
    pub y: f64,
}

fn clean_zero(v: f64) -> f64 {
    if v.abs() < 1e-9 { 0.0 } else { v }
}

/// Detects local maxima & minima on sampled `(x, y)` points using plateau-aware scanning
/// (so symmetric vertices falling midway between two equal-`y` samples are never missed)
/// followed by golden-section refinement for accurate `(x, y)` coordinates.
pub fn find_local_extrema<F>(
    pts: &[(f64, f64)],
    jump_limit: f64,
    y_span: f64,
    max_count: usize,
    eval_fn: F,
) -> Vec<LocalExtremum>
where
    F: Fn(f64) -> f64,
{
    let mut extrema: Vec<LocalExtremum> = Vec::new();
    if pts.len() < 3 || max_count == 0 {
        return extrema;
    }

    let flat_eps = 1e-9_f64 * (1.0 + y_span.abs());
    let inv_phi = 0.6180339887498949_f64;
    let inv_phi2 = 0.3819660112501051_f64;

    let mut i = 1usize;
    while i + 1 < pts.len() && extrema.len() < max_count {
        let (_, y_cur) = pts[i];
        if !y_cur.is_finite() {
            i += 1;
            continue;
        }

        // Collapse flat / symmetric equal-height plateaus `[i..=end]`
        let mut end = i;
        while end + 1 < pts.len() - 1
            && pts[end + 1].1.is_finite()
            && (pts[end + 1].1 - y_cur).abs() <= flat_eps
        {
            end += 1;
        }

        let y_before = pts[i - 1].1;
        let y_after = pts[end + 1].1;
        if y_before.is_finite()
            && y_after.is_finite()
            && (y_cur - y_before).abs() < jump_limit
            && (y_cur - y_after).abs() < jump_limit
        {
            let is_max = y_cur > y_before + flat_eps && y_cur > y_after + flat_eps;
            let is_min = y_cur < y_before - flat_eps && y_cur < y_after - flat_eps;

            if is_max || is_min {
                let mut a = pts[i - 1].0;
                let mut b = pts[end + 1].0;
                let mut valid_bracket = true;

                // Golden-section search on [a, b]
                let mut c = a + inv_phi2 * (b - a);
                let mut d = a + inv_phi * (b - a);
                let mut fc = eval_fn(c);
                let mut fd = eval_fn(d);

                if !fc.is_finite() || !fd.is_finite() {
                    valid_bracket = false;
                } else {
                    for _ in 0..28 {
                        let pick_left = if is_min { fc < fd } else { fc > fd };
                        if pick_left {
                            b = d;
                            d = c;
                            fd = fc;
                            c = a + inv_phi2 * (b - a);
                            fc = eval_fn(c);
                            if !fc.is_finite() {
                                valid_bracket = false;
                                break;
                            }
                        } else {
                            a = c;
                            c = d;
                            fc = fd;
                            d = a + inv_phi * (b - a);
                            fd = eval_fn(d);
                            if !fd.is_finite() {
                                valid_bracket = false;
                                break;
                            }
                        }
                    }
                }

                if valid_bracket {
                    let x_star = 0.5 * (a + b);
                    let y_star = eval_fn(x_star);
                    if y_star.is_finite()
                        && (y_star - y_before).abs() < jump_limit
                        && (y_star - y_after).abs() < jump_limit
                    {
                        let rx = clean_zero(r2(x_star));
                        let ry = clean_zero(r2(y_star));
                        let is_dup = extrema
                            .last()
                            .map(|prev| (prev.x - rx).abs() <= 0.04)
                            .unwrap_or(false);
                        if !is_dup {
                            extrema.push(LocalExtremum {
                                kind: if is_max { "max" } else { "min" },
                                x: rx,
                                y: ry,
                            });
                        }
                    }
                }
            }
        }

        i = end + 1;
    }

    extrema
}

pub fn lab_math_fn_2d3d_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<MathFnReq>(req_json) else {
        return Scene2D::new(640.0, 380.0).to_json();
    };
    let w = clamp_f(req.width, 280.0, 2000.0);
    let h = clamp_f(req.height, 220.0, 1400.0);
    let mut scene = Scene2D::new(w, h);
    scene.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let mut base_vars = req.params.clone();
    base_vars.entry("a".to_string()).or_insert(1.0);
    base_vars.entry("b".to_string()).or_insert(0.0);
    base_vars.entry("c".to_string()).or_insert(0.0);
    base_vars.entry("d".to_string()).or_insert(0.0);
    base_vars.entry("k".to_string()).or_insert(1.2);

    if req.view_mode == "3d" {
        let expr3d = if req.expr_3d.trim().is_empty() {
            "a*sin(sqrt(x^2 + y^2) * max(0.3, abs(k))) * cos(0.35*b*x) + 0.25*c"
        } else {
            req.expr_3d.as_str()
        };
        let n = 22usize;
        let bound = 3.8;
        let yaw = fin(req.yaw, 0.72) + fin(req.phase, 0.0);
        let pitch = clamp_f(req.pitch, 0.15, 1.35);
        let cy = yaw.cos();
        let sy = yaw.sin();
        let cp = pitch.cos();
        let sp = pitch.sin();

        let cx = w * 0.5;
        let cy_scr = h * 0.54;
        let scale = w.min(h) * 0.088;

        let project = |x: f64, y: f64, z: f64| -> (f64, f64, f64) {
            let rx = x * cy - y * sy;
            let ry = x * sy + y * cy;
            let rz = z * cp - ry * sp;
            let depth = z * sp + ry * cp + 11.0;
            let persp = safe_div(10.5, depth.max(2.0), 1.0);
            (cx + rx * scale * persp, cy_scr - rz * scale * persp, depth)
        };

        let mut grid = vec![vec![(0.0_f64, 0.0_f64, 0.0_f64, 0.0_f64); n + 1]; n + 1];
        let mut z_min = f64::INFINITY;
        let mut z_max = f64::NEG_INFINITY;

        for iy in 0..=n {
            let yv = -bound + (2.0 * bound * (iy as f64)) / (n as f64);
            for ix in 0..=n {
                let xv = -bound + (2.0 * bound * (ix as f64)) / (n as f64);
                let mut zv = eval_xy(expr3d, &base_vars, xv, Some(yv));
                if !zv.is_finite() {
                    zv = 0.0;
                }
                zv = clamp_f(zv, -4.5, 4.5);
                if zv < z_min {
                    z_min = zv;
                }
                if zv > z_max {
                    z_max = zv;
                }
                let (sx, sy_p, depth) = project(xv, yv, zv);
                grid[iy][ix] = (sx, sy_p, depth, zv);
            }
        }
        let z_span = (z_max - z_min).max(0.25);

        // Draw 3D coordinate axes
        let (ox, oy, _) = project(0.0, 0.0, 0.0);
        let (xx, xy, _) = project(bound + 0.6, 0.0, 0.0);
        let (yx, yy, _) = project(0.0, bound + 0.6, 0.0);
        let (zx, zy, _) = project(0.0, 0.0, 3.2);
        scene.arrow(ox, oy, xx, xy, "#ef4444", 1.8, false, Some("X".to_string()));
        scene.arrow(ox, oy, yx, yy, "#10b981", 1.8, false, Some("Y".to_string()));
        scene.arrow(ox, oy, zx, zy, "#3b82f6", 1.8, false, Some("Z".to_string()));

        // Collect quads and painter-sort back-to-front by average camera depth
        let mut quads: Vec<(f64, [[f64; 2]; 4], f64)> = Vec::with_capacity(n * n);
        for iy in 0..n {
            for ix in 0..n {
                let p00 = grid[iy][ix];
                let p10 = grid[iy][ix + 1];
                let p11 = grid[iy + 1][ix + 1];
                let p01 = grid[iy + 1][ix];
                let avg_depth = 0.25 * (p00.2 + p10.2 + p11.2 + p01.2);
                let avg_z = 0.25 * (p00.3 + p10.3 + p11.3 + p01.3);
                let norm_h = (avg_z - z_min) / z_span;
                quads.push((
                    avg_depth,
                    [[p00.0, p00.1], [p10.0, p10.1], [p11.0, p11.1], [p01.0, p01.1]],
                    norm_h,
                ));
            }
        }
        quads.sort_by(|a, b| b.0.total_cmp(&a.0));

        let stroke_c = if req.is_dark {
            "rgba(15,23,42,0.45)"
        } else {
            "rgba(255,255,255,0.42)"
        };
        for (_, pts, norm_h) in quads {
            let fill_c = height_color(norm_h, req.is_dark);
            scene.polyline(pts.to_vec(), Some(stroke_c), 0.75, true, Some(&fill_c));
        }

        scene.text(
            14.0,
            22.0,
            format!("z = {}   [z ∈ [{:.2}, {:.2}]]", expr3d, z_min, z_max),
            if req.is_dark { "#cbd5e1" } else { "#334155" },
            Some("bold 11px ui-monospace, monospace"),
            None,
        );
        scene.hud = Some(json!({
            "viewMode": "3d",
            "zMin": r2(z_min),
            "zMax": r2(z_max),
        }));
        return scene.to_json();
    }

    // ---- 2D Curve Analysis & Plotter ----
    let x_min = fin(req.x_min, -6.0);
    let x_max = if fin(req.x_max, 6.0) - x_min < 0.1 {
        x_min + 12.0
    } else {
        fin(req.x_max, 6.0)
    };
    let samples = 240usize;
    let mut pts: Vec<(f64, f64)> = Vec::with_capacity(samples);
    let mut finite_ys: Vec<f64> = Vec::with_capacity(samples);

    for i in 0..samples {
        let x = x_min + ((x_max - x_min) * (i as f64)) / ((samples - 1) as f64);
        let y = eval_xy(&req.expr, &base_vars, x, None);
        if y.is_finite() {
            finite_ys.push(y);
        }
        pts.push((x, y));
    }

    finite_ys.sort_by(|a, b| a.total_cmp(b));
    let (mut y_min, mut y_max) = (-5.0, 5.0);
    if finite_ys.len() > 4 {
        let lo = finite_ys[(finite_ys.len() as f64 * 0.04) as usize];
        let hi = finite_ys[((finite_ys.len() as f64 * 0.96) as usize).min(finite_ys.len() - 1)];
        let pad = ((hi - lo) * 0.22).max(1.2);
        y_min = (lo - pad).max(-60.0);
        y_max = (hi + pad).min(60.0);
        if y_max - y_min < 2.0 {
            let m = 0.5 * (y_min + y_max);
            y_min = m - 2.5;
            y_max = m + 2.5;
        }
    }

    let pad_l = 42.0;
    let pad_r = 18.0;
    let pad_t = 18.0;
    let pad_b = 30.0;
    let plot_w = (w - pad_l - pad_r).max(40.0);
    let plot_h = (h - pad_t - pad_b).max(40.0);

    let to_sx = |x: f64| pad_l + safe_div(x - x_min, x_max - x_min, 0.0) * plot_w;
    let to_sy = |y: f64| pad_t + safe_div(y_max - y, y_max - y_min, 0.5) * plot_h;

    let grid_col = if req.is_dark { "rgba(148,163,184,0.14)" } else { "rgba(100,116,139,0.16)" };
    let axis_col = if req.is_dark { "#94a3b8" } else { "#475569" };
    let tick_col = if req.is_dark { "#94a3b8" } else { "#64748b" };

    // Adaptive 1-2-5 grid lines
    let step_x = nice_grid_step(x_max - x_min);
    let mut gx = (x_min / step_x).ceil() * step_x;
    let mut guard = 0;
    while gx <= x_max + 1e-6 && guard < 40 {
        let sx = to_sx(gx);
        scene.line(sx, pad_t, sx, pad_t + plot_h, grid_col, 1.0);
        scene.text(
            sx,
            pad_t + plot_h + 14.0,
            format!("{:.1}", if gx.abs() < 1e-6 { 0.0 } else { gx }),
            tick_col,
            Some("10px ui-monospace, monospace"),
            Some("center"),
        );
        gx += step_x;
        guard += 1;
    }

    let step_y = nice_grid_step(y_max - y_min);
    let mut gy = (y_min / step_y).ceil() * step_y;
    guard = 0;
    while gy <= y_max + 1e-6 && guard < 40 {
        let sy = to_sy(gy);
        scene.line(pad_l, sy, pad_l + plot_w, sy, grid_col, 1.0);
        scene.text(
            pad_l - 6.0,
            sy + 3.0,
            format!("{:.1}", if gy.abs() < 1e-6 { 0.0 } else { gy }),
            tick_col,
            Some("10px ui-monospace, monospace"),
            Some("right"),
        );
        gy += step_y;
        guard += 1;
    }

    // Axes x = 0 and y = 0
    if y_min <= 0.0 && y_max >= 0.0 {
        let y0 = to_sy(0.0);
        scene.arrow(pad_l, y0, pad_l + plot_w, y0, axis_col, 1.6, false, Some("x".to_string()));
    }
    if x_min <= 0.0 && x_max >= 0.0 {
        let x0_scr = to_sx(0.0);
        scene.arrow(x0_scr, pad_t + plot_h, x0_scr, pad_t, axis_col, 1.6, false, Some("y".to_string()));
    }

    // Roots (bisection) & local extrema (plateau-aware + golden-section refinement)
    let mut roots: Vec<f64> = Vec::new();
    let jump_limit = (y_max - y_min) * 0.7;

    for i in 0..pts.len().saturating_sub(1) {
        let (x0_p, y0_p) = pts[i];
        let (x1_p, y1_p) = pts[i + 1];
        if y0_p.is_finite() && y1_p.is_finite() && (y1_p - y0_p).abs() < jump_limit {
            if y0_p.abs() < 1e-4 {
                if roots.last().map(|r| (r - x0_p).abs() > 0.08).unwrap_or(true) {
                    roots.push(x0_p);
                }
            } else if y0_p * y1_p < 0.0 {
                let mut lo = x0_p;
                let mut hi = x1_p;
                let mut flo = y0_p;
                for _ in 0..16 {
                    let mid = 0.5 * (lo + hi);
                    let fm = eval_xy(&req.expr, &base_vars, mid, None);
                    if !fm.is_finite() {
                        break;
                    }
                    if flo * fm <= 0.0 {
                        hi = mid;
                    } else {
                        lo = mid;
                        flo = fm;
                    }
                }
                let r = 0.5 * (lo + hi);
                if roots.last().map(|prev| (prev - r).abs() > 0.08).unwrap_or(true) && roots.len() < 12 {
                    roots.push(r);
                }
            }
        }
    }

    let extrema: Vec<Value> = find_local_extrema(&pts, jump_limit, y_max - y_min, 8, |x| {
        eval_xy(&req.expr, &base_vars, x, None)
    })
    .into_iter()
    .map(|e| json!({ "kind": e.kind, "x": e.x, "y": e.y }))
    .collect();

    // Plot derivative f'(x) if enabled
    let h_d = 1e-3;
    if req.show_derivative {
        let mut d_seg: Vec<[f64; 2]> = Vec::new();
        for i in (0..samples).step_by(2) {
            let x = pts[i].0;
            let yp = eval_xy(&req.expr, &base_vars, x + h_d, None);
            let ym = eval_xy(&req.expr, &base_vars, x - h_d, None);
            let dy = (yp - ym) / (2.0 * h_d);
            if dy.is_finite() && dy >= y_min - (y_max - y_min) && dy <= y_max + (y_max - y_min) {
                d_seg.push([to_sx(x), clamp_f(to_sy(dy), pad_t - 4.0, pad_t + plot_h + 4.0)]);
            } else if d_seg.len() >= 2 {
                scene.cmds.push(crate::lab_canvas2d::commands::DrawCmd::Polyline {
                    pts: d_seg.iter().map(|p| [r2(p[0]), r2(p[1])]).collect(),
                    stroke: Some("#f59e0b".to_string()),
                    line_w: Some(1.6),
                    close: None,
                    fill: None,
                    dash: Some(vec![5.0, 4.0]),
                    alpha: Some(0.85),
                });
                d_seg.clear();
            } else {
                d_seg.clear();
            }
        }
        if d_seg.len() >= 2 {
            scene.cmds.push(crate::lab_canvas2d::commands::DrawCmd::Polyline {
                pts: d_seg.iter().map(|p| [r2(p[0]), r2(p[1])]).collect(),
                stroke: Some("#f59e0b".to_string()),
                line_w: Some(1.6),
                close: None,
                fill: None,
                dash: Some(vec![5.0, 4.0]),
                alpha: Some(0.85),
            });
        }
    }

    // Plot main curve f(x), splitting across asymptotes
    let mut seg: Vec<[f64; 2]> = Vec::new();
    let mut prev_y: Option<f64> = None;
    for &(x, y) in &pts {
        let valid = y.is_finite()
            && y >= y_min - (y_max - y_min) * 0.5
            && y <= y_max + (y_max - y_min) * 0.5
            && prev_y.map(|py| (y - py).abs() < jump_limit).unwrap_or(true);
        if valid {
            seg.push([to_sx(x), clamp_f(to_sy(y), pad_t - 2.0, pad_t + plot_h + 2.0)]);
            prev_y = Some(y);
        } else {
            if seg.len() >= 2 {
                scene.polyline(seg.clone(), Some("#38bdf8"), 2.8, false, None);
            }
            seg.clear();
            prev_y = if y.is_finite() { Some(y) } else { None };
        }
    }
    if seg.len() >= 2 {
        scene.polyline(seg, Some("#38bdf8"), 2.8, false, None);
    }

    // Root markers
    for &rx in &roots {
        let sx = to_sx(rx);
        let sy = to_sy(0.0);
        if sy >= pad_t && sy <= pad_t + plot_h {
            scene.circle(sx, sy, 4.5, Some("#10b981"), Some("#ffffff"), 1.5);
        }
    }

    // Probe point x0, tangent line & X-ray crosshair
    let x0_val = clamp_f(req.x0, x_min, x_max);
    let y0_val = eval_xy(&req.expr, &base_vars, x0_val, None);
    let slope_x0 = {
        let yp = eval_xy(&req.expr, &base_vars, x0_val + h_d, None);
        let ym = eval_xy(&req.expr, &base_vars, x0_val - h_d, None);
        let s = (yp - ym) / (2.0 * h_d);
        if s.is_finite() { s } else { 0.0 }
    };

    if y0_val.is_finite() {
        let px = to_sx(x0_val);
        let py = clamp_f(to_sy(y0_val), pad_t, pad_t + plot_h);
        if req.xray_mode {
            scene.dashed_line(px, pad_t, px, pad_t + plot_h, "rgba(244,63,94,0.45)", 1.2, vec![4.0, 4.0]);
            scene.dashed_line(pad_l, py, pad_l + plot_w, py, "rgba(244,63,94,0.45)", 1.2, vec![4.0, 4.0]);
        }
        // Tangent line segment around x0
        let dx_t = (x_max - x_min) * 0.18;
        let tx1 = x0_val - dx_t;
        let ty1 = y0_val - slope_x0 * dx_t;
        let tx2 = x0_val + dx_t;
        let ty2 = y0_val + slope_x0 * dx_t;
        scene.line(
            to_sx(tx1),
            clamp_f(to_sy(ty1), pad_t, pad_t + plot_h),
            to_sx(tx2),
            clamp_f(to_sy(ty2), pad_t, pad_t + plot_h),
            "#f43f5e",
            2.0,
        );
        scene.circle(px, py, 6.0, Some("#f43f5e"), Some("#ffffff"), 2.0);
    }

    // Optional draggable quadratic vertex handle I(x_I, y_I)
    let mut vertex_screen: Option<[f64; 2]> = None;
    if req.is_quadratic_draggable {
        let a = *base_vars.get("a").unwrap_or(&1.0);
        let b = *base_vars.get("b").unwrap_or(&0.0);
        let c = *base_vars.get("c").unwrap_or(&0.0);
        if a.abs() > 1e-4 {
            let vx = -b / (2.0 * a);
            let vy = a * vx * vx + b * vx + c;
            if vx >= x_min && vx <= x_max && vy >= y_min && vy <= y_max {
                let svx = to_sx(vx);
                let svy = to_sy(vy);
                vertex_screen = Some([r2(svx), r2(svy)]);
                scene.circle(svx, svy, 8.0, Some("#f97316"), Some("#ffffff"), 2.4);
                scene.text(
                    svx + 10.0,
                    svy - 8.0,
                    format!("I({:.2}, {:.2})", vx, vy),
                    "#f97316",
                    Some("bold 11px ui-monospace, monospace"),
                    None,
                );
            }
        }
    }

    scene.hud = Some(json!({
        "viewMode": "2d",
        "xMin": r2(x_min),
        "xMax": r2(x_max),
        "yMin": r2(y_min),
        "yMax": r2(y_max),
        "padL": pad_l,
        "padR": pad_r,
        "padT": pad_t,
        "padB": pad_b,
        "x0": r2(x0_val),
        "y0": if y0_val.is_finite() { json!(r2(y0_val)) } else { Value::Null },
        "slope": r2(slope_x0),
        "roots": roots.into_iter().map(r2).collect::<Vec<f64>>(),
        "extrema": extrema,
        "vertexScreen": vertex_screen,
    }));
    scene.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_2d_parabola_and_3d_surface_cleanly() {
        let req2d = json!({
            "view_mode": "2d",
            "expr": "a*x^2 + b*x + c",
            "params": { "a": 1.0, "b": -2.0, "c": -3.0 },
            "x_min": -5.0,
            "x_max": 5.0,
            "x0": 1.0,
            "is_quadratic_draggable": true
        });
        let out2d = lab_math_fn_2d3d_frame_json_impl(&req2d.to_string());
        let v2: Value = serde_json::from_str(&out2d).unwrap();
        assert_eq!(v2["hud"]["roots"].as_array().unwrap().len(), 2);
        assert!(v2["hud"]["vertexScreen"].is_array());
        let ext = v2["hud"]["extrema"].as_array().unwrap();
        assert_eq!(ext.len(), 1);
        assert_eq!(ext[0]["kind"], "min");
        assert!((ext[0]["x"].as_f64().unwrap() - 1.0).abs() < 1e-2);
        assert!((ext[0]["y"].as_f64().unwrap() - (-4.0)).abs() < 1e-2);

        let req3d = json!({
            "view_mode": "3d",
            "expr": "a*x^2",
            "expr_3d": "0.25*(a*x^2 - b*y^2)",
            "params": { "a": 1.0, "b": 1.0 },
            "yaw": 0.72,
            "pitch": 0.56
        });
        let out3d = lab_math_fn_2d3d_frame_json_impl(&req3d.to_string());
        let v3: Value = serde_json::from_str(&out3d).unwrap();
        assert!(v3["cmds"].as_array().unwrap().len() > 100);
        assert!(!out3d.contains("NaN"));
    }

    #[test]
    fn finds_parabola_extrema_even_on_symmetric_midpoint_sampling_ties() {
        // Exact lab preset for `toan-10-tam-thuc-bac-hai-dinh-parabol`:
        // y = x^2 - 2x - 3 on [-5, 7] (midpoint = 1.0 = exact vertex, causing adjacent sample tie)
        let req = json!({
            "view_mode": "2d",
            "expr": "a * x^2 + b * x + c",
            "params": { "a": 1.0, "b": -2.0, "c": -3.0 },
            "x_min": -5.0,
            "x_max": 7.0,
            "x0": 1.0,
            "is_quadratic_draggable": true
        });
        let v: Value = serde_json::from_str(&lab_math_fn_2d3d_frame_json_impl(&req.to_string())).unwrap();
        let extrema = v["hud"]["extrema"].as_array().unwrap();
        assert_eq!(extrema.len(), 1, "y = x^2 - 2x - 3 on [-5, 7] must report 1 minimum");
        assert_eq!(extrema[0]["kind"], "min");
        assert!((extrema[0]["x"].as_f64().unwrap() - 1.0).abs() < 1e-2);
        assert!((extrema[0]["y"].as_f64().unwrap() - (-4.0)).abs() < 1e-2);

        // Exact lab preset for `toan-9-ham-so-bac-hai-parabol`:
        // y = x^2 on [-4, 4] (midpoint = 0.0 = exact vertex)
        let req_sym = json!({
            "view_mode": "2d",
            "expr": "a * x^2",
            "params": { "a": 1.0 },
            "x_min": -4.0,
            "x_max": 4.0,
            "x0": 2.0
        });
        let vs: Value = serde_json::from_str(&lab_math_fn_2d3d_frame_json_impl(&req_sym.to_string())).unwrap();
        let ext_s = vs["hud"]["extrema"].as_array().unwrap();
        assert_eq!(ext_s.len(), 1, "y = x^2 on [-4, 4] must report 1 minimum at origin");
        assert_eq!(ext_s[0]["kind"], "min");
        assert!((ext_s[0]["x"].as_f64().unwrap() - 0.0).abs() < 1e-2);
        assert!((ext_s[0]["y"].as_f64().unwrap() - 0.0).abs() < 1e-2);

        // Downward parabola y = -x^2 + 2x + 3 on [-5, 7] -> 1 max at (1, 4)
        let req_down = json!({
            "view_mode": "2d",
            "expr": "a * x^2 + b * x + c",
            "params": { "a": -1.0, "b": 2.0, "c": 3.0 },
            "x_min": -5.0,
            "x_max": 7.0
        });
        let vd: Value = serde_json::from_str(&lab_math_fn_2d3d_frame_json_impl(&req_down.to_string())).unwrap();
        let ext_d = vd["hud"]["extrema"].as_array().unwrap();
        assert_eq!(ext_d.len(), 1);
        assert_eq!(ext_d[0]["kind"], "max");
        assert!((ext_d[0]["x"].as_f64().unwrap() - 1.0).abs() < 1e-2);
        assert!((ext_d[0]["y"].as_f64().unwrap() - 4.0).abs() < 1e-2);

        // Linear function y = 2x + 1 -> 0 extrema
        let req_lin = json!({
            "view_mode": "2d",
            "expr": "2*x + 1",
            "params": {},
            "x_min": -5.0,
            "x_max": 5.0
        });
        let vl: Value = serde_json::from_str(&lab_math_fn_2d3d_frame_json_impl(&req_lin.to_string())).unwrap();
        assert_eq!(vl["hud"]["extrema"].as_array().unwrap().len(), 0);
    }
}
