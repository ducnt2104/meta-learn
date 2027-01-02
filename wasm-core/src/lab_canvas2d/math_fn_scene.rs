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

#[inline]
fn clean_zero(v: f64) -> f64 {
    if !v.is_finite() || v.abs() < 1e-9 { 0.0 } else { v }
}

#[inline]
fn r2_clean(v: f64) -> f64 {
    clean_zero(r2(v))
}

fn fmt_compact(v: f64) -> String {
    let c = r2_clean(v);
    if (c - c.round()).abs() < 1e-6 {
        format!("{}", c.round() as i64)
    } else if ((c * 10.0) - (c * 10.0).round()).abs() < 1e-6 {
        format!("{:.1}", c)
    } else {
        format!("{:.2}", c)
    }
}

/// Refines a sign-change root on `[lo_in, hi_in]` using 32-step bisection.
fn bisect_root<F>(lo_in: f64, hi_in: f64, flo_in: f64, eval_fn: &F) -> f64
where
    F: Fn(f64) -> f64,
{
    let mut lo = lo_in;
    let mut hi = hi_in;
    let mut flo = flo_in;
    for _ in 0..32 {
        let mid = 0.5 * (lo + hi);
        let fm = eval_fn(mid);
        if !fm.is_finite() {
            break;
        }
        if fm.abs() < 1e-13 {
            return mid;
        }
        if flo * fm <= 0.0 {
            hi = mid;
        } else {
            lo = mid;
            flo = fm;
        }
    }
    0.5 * (lo + hi)
}

/// Minimizes `|f(x)|` over `[a_in, b_in]` using 40-step golden-section search
/// to pin even-multiplicity / tangent roots (e.g. `x^2`, `x^4`, `1 - cos(x)`).
fn refine_abs_min<F>(a_in: f64, b_in: f64, eval_fn: &F) -> (f64, f64)
where
    F: Fn(f64) -> f64,
{
    let (mut a, mut b) = if a_in <= b_in { (a_in, b_in) } else { (b_in, a_in) };
    let inv_phi = 0.6180339887498949_f64;
    let inv_phi2 = 0.3819660112501051_f64;

    let mut best_x = 0.5 * (a + b);
    let mut best_y = eval_fn(best_x);
    for &cand in &[a, b] {
        let y = eval_fn(cand);
        if y.is_finite() && (!best_y.is_finite() || y.abs() < best_y.abs()) {
            best_x = cand;
            best_y = y;
        }
    }

    if (b - a).abs() < 1e-12 {
        return (best_x, best_y);
    }

    let mut c = a + inv_phi2 * (b - a);
    let mut d = a + inv_phi * (b - a);
    let mut fc = eval_fn(c);
    let mut fd = eval_fn(d);

    if fc.is_finite() && fd.is_finite() {
        for _ in 0..40 {
            if fc.abs() <= fd.abs() {
                b = d;
                d = c;
                fd = fc;
                c = a + inv_phi2 * (b - a);
                fc = eval_fn(c);
                if !fc.is_finite() {
                    break;
                }
            } else {
                a = c;
                c = d;
                fc = fd;
                d = a + inv_phi * (b - a);
                fd = eval_fn(d);
                if !fd.is_finite() {
                    break;
                }
            }
        }
        let mid = 0.5 * (a + b);
        let fmid = eval_fn(mid);
        if fmid.is_finite() && (!best_y.is_finite() || fmid.abs() < best_y.abs()) {
            best_x = mid;
            best_y = fmid;
        }
    }

    (best_x, best_y)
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

        #[allow(clippy::needless_range_loop)]
        for iy in 0..=n {
            let yv = -bound + (2.0 * bound * (iy as f64)) / (n as f64);
            #[allow(clippy::needless_range_loop)]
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
            "zMin": r2_clean(z_min),
            "zMax": r2_clean(z_max),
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

    // Roots (sign-change bisection + endpoint check + even-multiplicity tangent roots via local extrema)
    let eval_f = |x: f64| eval_xy(&req.expr, &base_vars, x, None);
    let y_span = (y_max - y_min).abs().max(1.0);
    let jump_limit = y_span * 0.7;
    let dx_sample = (x_max - x_min) / ((samples - 1).max(1) as f64);
    let tangent_root_tol = 1e-3 * (1.0 + y_span * 1e-2);

    let local_extrema = find_local_extrema(&pts, jump_limit, y_span, 8, eval_f);

    let mut raw_roots: Vec<f64> = Vec::new();
    for i in 0..pts.len().saturating_sub(1) {
        let (x0_p, y0_p) = pts[i];
        let (x1_p, y1_p) = pts[i + 1];
        if y0_p.is_finite() && y1_p.is_finite() && (y1_p - y0_p).abs() < jump_limit {
            if y0_p * y1_p < 0.0 {
                raw_roots.push(bisect_root(x0_p, x1_p, y0_p, &eval_f));
            } else if y0_p.abs() < 1e-4 {
                // Only accept/refine non-sign-changing near-zero samples at a local minimum of |f(x)|
                // (prevents spurious shoulder roots on flat even-order curves like x^4 or x^6).
                let left_ok = i == 0
                    || !pts[i - 1].1.is_finite()
                    || y0_p.abs() <= pts[i - 1].1.abs() + 1e-12;
                let right_ok = y0_p.abs() <= y1_p.abs() + 1e-12;
                if left_ok && right_ok {
                    let left_x = if i > 0 { pts[i - 1].0 } else { x0_p };
                    let (rx, ry) = refine_abs_min(left_x, x1_p, &eval_f);
                    if ry.is_finite() && ry.abs() <= y0_p.abs() {
                        raw_roots.push(rx);
                    } else {
                        raw_roots.push(x0_p);
                    }
                }
            }
        }
    }

    // Check right endpoint (x = x_max) for |y| < 1e-4 when approaching zero at boundary
    if let Some(&(x_last, y_last)) = pts.last() {
        if y_last.is_finite() && y_last.abs() < 1e-4 {
            let prev_ok = pts.len() < 2
                || !pts[pts.len() - 2].1.is_finite()
                || y_last.abs() <= pts[pts.len() - 2].1.abs() + 1e-12;
            if prev_ok {
                let prev_x = if pts.len() >= 2 {
                    pts[pts.len() - 2].0
                } else {
                    x_last
                };
                let (rx, ry) = refine_abs_min(prev_x, x_last, &eval_f);
                if ry.is_finite() && ry.abs() <= y_last.abs() && ry.abs() < 1e-4 {
                    raw_roots.push(rx);
                } else {
                    raw_roots.push(x_last);
                }
            }
        }
    }

    // Check every local extremum for even-multiplicity / tangent roots (|f(e.x)| near 0)
    for e in &local_extrema {
        let y_at_e = eval_f(e.x);
        let near_zero = (y_at_e.is_finite() && y_at_e.abs() <= tangent_root_tol)
            || e.y.abs() <= tangent_root_tol;
        if near_zero {
            let lo = (e.x - dx_sample * 1.5).max(x_min);
            let hi = (e.x + dx_sample * 1.5).min(x_max);
            let (rx, ry) = refine_abs_min(lo, hi, &eval_f);
            if ry.is_finite() && ry.abs() <= tangent_root_tol {
                raw_roots.push(clean_zero(rx));
            } else if y_at_e.is_finite() && y_at_e.abs() <= tangent_root_tol {
                raw_roots.push(clean_zero(e.x));
            }
        }
    }

    // Sort roots ascending, deduplicate within 0.05 (keeping lowest |f(r)|), clean -0.0
    raw_roots.sort_by(|a, b| a.total_cmp(b));
    let mut roots: Vec<f64> = Vec::new();
    for r in raw_roots {
        let rc = clean_zero(r);
        if let Some(last) = roots.last_mut() {
            if (rc - *last).abs() <= 0.05 {
                let f_new = eval_f(rc).abs();
                let f_old = eval_f(*last).abs();
                if f_new.is_finite() && (!f_old.is_finite() || f_new < f_old) {
                    *last = rc;
                }
                continue;
            }
        }
        if roots.len() < 12 {
            roots.push(rc);
        }
    }

    let extrema: Vec<Value> = local_extrema
        .iter()
        .map(|e| json!({ "kind": e.kind, "x": clean_zero(e.x), "y": clean_zero(e.y) }))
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

    // Optional draggable quadratic vertex handle I(x_I; y_I) — compute first for tag non-overlap
    let mut vertex_screen: Option<[f64; 2]> = None;
    let mut vertex_label_box: Option<(f64, f64, f64, f64)> = None;
    if req.is_quadratic_draggable {
        let a = *base_vars.get("a").unwrap_or(&1.0);
        let b = *base_vars.get("b").unwrap_or(&0.0);
        let c = *base_vars.get("c").unwrap_or(&0.0);
        if a.abs() > 1e-4 {
            let vx = clean_zero(-b / (2.0 * a));
            let vy = clean_zero(a * vx * vx + b * vx + c);
            if vx >= x_min && vx <= x_max && vy >= y_min && vy <= y_max {
                let svx = to_sx(vx);
                let svy = to_sy(vy);
                vertex_screen = Some([r2(svx), r2(svy)]);
                scene.circle(svx, svy, 8.0, Some("#f97316"), Some("#ffffff"), 2.4);
                let v_label = format!("I({}; {})", fmt_compact(vx), fmt_compact(vy));
                let vw = (v_label.len() as f64 * 6.8 + 8.0).clamp(52.0, (plot_w - 8.0).max(52.0));
                let lx = clamp_f(svx + 10.0, pad_l + 4.0, (pad_l + plot_w - vw - 4.0).max(pad_l + 4.0));
                let ly = clamp_f(svy - 8.0, pad_t + 14.0, pad_t + plot_h - 6.0);
                vertex_label_box = Some((lx, ly - 13.0, lx + vw, ly + 4.0));
                scene.text(
                    lx,
                    ly,
                    v_label,
                    "#f97316",
                    Some("bold 11px ui-monospace, monospace"),
                    None,
                );
            }
        }
    }

    // Probe point x0, high-accuracy central-difference derivative (h = 1e-6), tangent line, X-ray crosshair & M(x0; y0) tag
    let x0_val = clean_zero(clamp_f(req.x0, x_min, x_max));
    let y0_raw = eval_f(x0_val);
    let y0_val = if y0_raw.is_finite() { clean_zero(y0_raw) } else { f64::NAN };
    let slope_x0 = {
        let h_probe = 1e-6_f64;
        let yp = eval_f(x0_val + h_probe);
        let ym = eval_f(x0_val - h_probe);
        let s = if yp.is_finite() && ym.is_finite() {
            (yp - ym) / (2.0 * h_probe)
        } else if yp.is_finite() && y0_val.is_finite() {
            (yp - y0_val) / h_probe
        } else if ym.is_finite() && y0_val.is_finite() {
            (y0_val - ym) / h_probe
        } else {
            0.0
        };
        if s.is_finite() { clean_zero(s) } else { 0.0 }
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

        // Clean compact on-canvas coordinate tag M(x0; y0), clamped inside plot bounds & non-overlapping
        let tag_text = format!("M({}; {})", fmt_compact(x0_val), fmt_compact(y0_val));
        let tag_w = (tag_text.len() as f64 * 6.8 + 14.0).clamp(64.0, (plot_w - 8.0).max(64.0));
        let tag_h = 20.0;
        let min_tx = pad_l + 4.0;
        let max_tx = (pad_l + plot_w - tag_w - 4.0).max(min_tx);
        let min_ty = pad_t + 4.0;
        let max_ty = (pad_t + plot_h - tag_h - 4.0).max(min_ty);

        let candidates = [
            (px + 10.0, py - tag_h - 8.0),
            (px - 10.0 - tag_w, py - tag_h - 8.0),
            (px + 10.0, py + 10.0),
            (px - 10.0 - tag_w, py + 10.0),
        ];
        let overlaps_vertex = |tx: f64, ty: f64| -> bool {
            if let Some((vx1, vy1, vx2, vy2)) = vertex_label_box {
                tx < vx2 + 4.0 && tx + tag_w > vx1 - 4.0 && ty < vy2 + 4.0 && ty + tag_h > vy1 - 4.0
            } else {
                false
            }
        };
        let fits_bounds = |tx: f64, ty: f64| -> bool {
            tx >= min_tx && tx <= max_tx && ty >= min_ty && ty <= max_ty
        };

        let chosen = candidates
            .iter()
            .copied()
            .find(|&(tx, ty)| fits_bounds(tx, ty) && !overlaps_vertex(tx, ty))
            .or_else(|| {
                candidates
                    .iter()
                    .copied()
                    .map(|(tx, ty)| (clamp_f(tx, min_tx, max_tx), clamp_f(ty, min_ty, max_ty)))
                    .find(|&(tx, ty)| !overlaps_vertex(tx, ty))
            })
            .unwrap_or_else(|| {
                (
                    clamp_f(candidates[0].0, min_tx, max_tx),
                    clamp_f(candidates[0].1, min_ty, max_ty),
                )
            });

        let (tag_x, tag_y) = chosen;
        let pill_fill = if req.is_dark {
            "rgba(15,23,42,0.88)"
        } else {
            "rgba(255,255,255,0.92)"
        };
        let text_fill = if req.is_dark { "#fda4af" } else { "#be123c" };
        scene.round_rect(
            tag_x,
            tag_y,
            tag_w,
            tag_h,
            6.0,
            Some(pill_fill),
            Some("rgba(244,63,94,0.75)"),
            1.2,
        );
        scene.text(
            tag_x + tag_w * 0.5,
            tag_y + 13.5,
            tag_text,
            text_fill,
            Some("bold 11px ui-monospace, monospace"),
            Some("center"),
        );
    }

    scene.hud = Some(json!({
        "viewMode": "2d",
        "xMin": r2_clean(x_min),
        "xMax": r2_clean(x_max),
        "yMin": r2_clean(y_min),
        "yMax": r2_clean(y_max),
        "padL": pad_l,
        "padR": pad_r,
        "padT": pad_t,
        "padB": pad_b,
        "x0": r2_clean(x0_val),
        "y0": if y0_val.is_finite() { json!(r2_clean(y0_val)) } else { Value::Null },
        "slope": r2_clean(slope_x0),
        "roots": roots.into_iter().map(r2_clean).collect::<Vec<f64>>(),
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

    #[test]
    fn detects_even_multiplicity_tangent_roots_and_exact_probe_values() {
        // 1. f(x) = x^2 on [-4, 4] at x0 = 2.0 -> root 0, f(2)=4.0, f'(2)=4.0, M(2; 4) tag present, no -0.0
        let req_sq = json!({
            "view_mode": "2d",
            "expr": "a * x^2",
            "params": { "a": 1.0 },
            "x_min": -4.0,
            "x_max": 4.0,
            "x0": 2.0
        });
        let out_sq = lab_math_fn_2d3d_frame_json_impl(&req_sq.to_string());
        let vsq: Value = serde_json::from_str(&out_sq).unwrap();
        let roots_sq: Vec<f64> = vsq["hud"]["roots"]
            .as_array()
            .unwrap()
            .iter()
            .map(|x| x.as_f64().unwrap())
            .collect();
        assert_eq!(roots_sq.len(), 1, "x^2 on [-4, 4] must report 1 tangent root at 0");
        assert!((roots_sq[0] - 0.0).abs() < 1e-6);
        assert!(roots_sq[0].is_sign_positive(), "root 0 must not be -0.0");
        assert!((vsq["hud"]["x0"].as_f64().unwrap() - 2.0).abs() < 1e-6);
        assert!((vsq["hud"]["y0"].as_f64().unwrap() - 4.0).abs() < 1e-6);
        assert!((vsq["hud"]["slope"].as_f64().unwrap() - 4.0).abs() < 1e-6);
        assert!(out_sq.contains("M(2; 4)"), "must render on-canvas M(2; 4) tag");

        // 2. f(x) = -x^2 on [-4, 4] -> tangent root 0
        let v_neg = serde_json::from_str::<Value>(&lab_math_fn_2d3d_frame_json_impl(
            &json!({ "view_mode": "2d", "expr": "-x^2", "x_min": -4.0, "x_max": 4.0, "x0": 0.0 }).to_string(),
        ))
        .unwrap();
        let roots_neg: Vec<f64> = v_neg["hud"]["roots"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        assert_eq!(roots_neg.len(), 1);
        assert!((roots_neg[0] - 0.0).abs() < 1e-6);
        assert!(v_neg["hud"]["y0"].as_f64().unwrap().is_sign_positive());
        assert!(v_neg["hud"]["slope"].as_f64().unwrap().is_sign_positive());

        // 3. f(x) = (x - 1)^2 on [-4, 4] -> tangent root 1
        let v_shift = serde_json::from_str::<Value>(&lab_math_fn_2d3d_frame_json_impl(
            &json!({ "view_mode": "2d", "expr": "(x - 1)^2", "x_min": -4.0, "x_max": 4.0, "x0": 3.0 }).to_string(),
        ))
        .unwrap();
        let roots_shift: Vec<f64> = v_shift["hud"]["roots"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        assert_eq!(roots_shift.len(), 1);
        assert!((roots_shift[0] - 1.0).abs() < 1e-2);
        assert!((v_shift["hud"]["y0"].as_f64().unwrap() - 4.0).abs() < 1e-6);
        assert!((v_shift["hud"]["slope"].as_f64().unwrap() - 4.0).abs() < 1e-6);

        // 4. f(x) = x^4 on [-4, 4] -> order-4 tangent root 0
        let v_q4 = serde_json::from_str::<Value>(&lab_math_fn_2d3d_frame_json_impl(
            &json!({ "view_mode": "2d", "expr": "x^4", "x_min": -4.0, "x_max": 4.0, "x0": 1.0 }).to_string(),
        ))
        .unwrap();
        let roots_q4: Vec<f64> = v_q4["hud"]["roots"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        assert_eq!(roots_q4.len(), 1, "x^4 must collapse to a single root at 0");
        assert!((roots_q4[0] - 0.0).abs() < 1e-2);

        // 5. f(x) = 1 - cos(x) on [-4, 4] -> tangent root 0; on [-7, 7] -> roots -2pi, 0, 2pi
        let v_cos = serde_json::from_str::<Value>(&lab_math_fn_2d3d_frame_json_impl(
            &json!({ "view_mode": "2d", "expr": "1 - cos(x)", "x_min": -4.0, "x_max": 4.0, "x0": 0.0 }).to_string(),
        ))
        .unwrap();
        let roots_cos: Vec<f64> = v_cos["hud"]["roots"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        assert_eq!(roots_cos.len(), 1);
        assert!((roots_cos[0] - 0.0).abs() < 1e-2);

        // 6. Right endpoint root check: f(x) = x^2 - 4 on [-2, 2] -> roots -2 and 2
        let v_end = serde_json::from_str::<Value>(&lab_math_fn_2d3d_frame_json_impl(
            &json!({ "view_mode": "2d", "expr": "x^2 - 4", "x_min": -2.0, "x_max": 2.0, "x0": 0.0 }).to_string(),
        ))
        .unwrap();
        let roots_end: Vec<f64> = v_end["hud"]["roots"].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        assert_eq!(roots_end.len(), 2);
        assert!((roots_end[0] + 2.0).abs() < 1e-2);
        assert!((roots_end[1] - 2.0).abs() < 1e-2);
    }
}
