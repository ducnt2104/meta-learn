//! Physics Optics & 2D Wave Interference Scene Compiler (`snell`, `thin_lens`, `young`, `wave_2d`).

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, DrawCmd, Scene2D};
use serde::Deserialize;
use serde_json::json;
use std::f64::consts::PI;

#[derive(Debug, Deserialize)]
struct OpticsReq {
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_n1")]
    n1: f64,
    #[serde(default = "def_n2")]
    n2: f64,
    #[serde(default = "def_42")]
    incident_deg: f64,
    #[serde(default = "def_15")]
    focal_len: f64,
    #[serde(default = "def_28")]
    obj_dist: f64,
    #[serde(default = "def_6")]
    obj_height: f64,
    #[serde(default = "def_550")]
    wavelength_nm: f64,
    #[serde(default = "def_1")]
    slit_sep_mm: f64,
    #[serde(default = "def_2")]
    screen_dist_m: f64,
    #[serde(default = "def_016")]
    slit_width_mm: f64,
}

fn def_640() -> f64 { 640.0 }
fn def_360() -> f64 { 360.0 }
fn def_n1() -> f64 { 1.5 }
fn def_n2() -> f64 { 1.0 }
fn def_42() -> f64 { 42.0 }
fn def_15() -> f64 { 15.0 }
fn def_28() -> f64 { 28.0 }
fn def_6() -> f64 { 6.0 }
fn def_550() -> f64 { 550.0 }
fn def_1() -> f64 { 1.0 }
fn def_2() -> f64 { 2.0 }
fn def_016() -> f64 { 0.16 }

pub fn wavelength_to_rgb(nm: f64) -> (u8, u8, u8) {
    let w = clamp_f(nm, 380.0, 780.0);
    let (r, g, b) = if w < 440.0 {
        (-(w - 440.0) / 60.0, 0.0, 1.0)
    } else if w < 490.0 {
        (0.0, (w - 440.0) / 50.0, 1.0)
    } else if w < 510.0 {
        (0.0, 1.0, -(w - 510.0) / 20.0)
    } else if w < 580.0 {
        ((w - 510.0) / 70.0, 1.0, 0.0)
    } else if w < 645.0 {
        (1.0, -(w - 645.0) / 65.0, 0.0)
    } else {
        (1.0, 0.0, 0.0)
    };
    (
        (r * 255.0).round() as u8,
        (g * 255.0).round() as u8,
        (b * 255.0).round() as u8,
    )
}

pub fn lab_optics_waves_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<OpticsReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 280.0, 2000.0);
    let h = clamp_f(req.height, 220.0, 1200.0);
    let t = fin(req.time, 0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let muted = if req.is_dark { "#94a3b8" } else { "#475569" };

    match req.mode.as_str() {
        "snell" => {
            let n1 = fin(req.n1, 1.5).max(1.0);
            let n2 = fin(req.n2, 1.0).max(1.0);
            let inc_deg = clamp_f(req.incident_deg, 1.0, 89.0);
            let inc_rad = inc_deg * PI / 180.0;
            let sin_t = safe_div(n1, n2, 1.0) * inc_rad.sin();
            let is_tir = sin_t.abs() > 1.0;
            let refr_deg = if is_tir {
                None
            } else {
                Some(clamp_f(sin_t, -1.0, 1.0).asin() * 180.0 / PI)
            };
            let crit_deg = if n1 > n2 {
                Some(clamp_f(safe_div(n2, n1, 1.0), -1.0, 1.0).asin() * 180.0 / PI)
            } else {
                None
            };
            let reflectance = if is_tir {
                1.0
            } else {
                let cos_i = inc_rad.cos();
                let cos_t = (1.0 - sin_t * sin_t).max(0.0).sqrt();
                let rs = safe_div(n1 * cos_i - n2 * cos_t, n1 * cos_i + n2 * cos_t, 0.0).powi(2);
                let rp = safe_div(n1 * cos_t - n2 * cos_i, n1 * cos_t + n2 * cos_i, 0.0).powi(2);
                clamp_f(0.5 * (rs + rp), 0.0, 1.0)
            };

            let cx = w * 0.5;
            let cy = h * 0.5;
            let tint1 = ((n1 - 1.0) * 0.25).min(0.28);
            let tint2 = ((n2 - 1.0) * 0.25).min(0.32);
            s.rect_a(0.0, 0.0, w, cy, "#0ea5e9", tint1);
            s.rect_a(0.0, cy, w, h - cy, "#0ea5e9", tint2);

            s.line(0.0, cy, w, cy, muted, 2.0);
            s.dashed_line(cx, 18.0, cx, h - 18.0, muted, 1.4, vec![6.0, 5.0]);

            let ray_len = (w * 0.44).min(h * 0.44);
            let sx = cx - ray_len * inc_rad.sin();
            let sy = cy - ray_len * inc_rad.cos();
            let rx = cx + ray_len * inc_rad.sin();
            let ry = cy - ray_len * inc_rad.cos();

            // Incident & reflected rays
            s.line(sx, sy, cx, cy, "#f43f5e", 3.2);
            s.cmds.push(DrawCmd::Line {
                x1: r2(cx),
                y1: r2(cy),
                x2: r2(rx),
                y2: r2(ry),
                stroke: "#f59e0b".to_string(),
                line_w: Some(if is_tir { 3.4 } else { 2.2 }),
                dash: None,
                alpha: Some(r2(reflectance.max(0.25))),
            });

            if let Some(rd) = refr_deg {
                let tr = rd * PI / 180.0;
                let tx = cx + ray_len * tr.sin();
                let ty = cy + ray_len * tr.cos();
                s.line(cx, cy, tx, ty, "#38bdf8", 3.0);
                let pulse = safe_mod(t * 0.9, 1.0, 0.0);
                s.circle(
                    cx + ray_len * tr.sin() * pulse,
                    cy + ray_len * tr.cos() * pulse,
                    4.0,
                    Some("#fef08a"),
                    None,
                    0.0,
                );
            } else {
                let pulse = safe_mod(t * 0.9, 1.0, 0.0);
                s.circle(
                    cx + (rx - cx) * pulse,
                    cy + (ry - cy) * pulse,
                    4.0,
                    Some("#fef08a"),
                    None,
                    0.0,
                );
            }

            // Incident photon & draggable emitter handle
            let pulse = safe_mod(t * 0.9, 1.0, 0.0);
            s.circle(
                sx + (cx - sx) * pulse,
                sy + (cy - sy) * pulse,
                4.0,
                Some("#fef08a"),
                None,
                0.0,
            );
            s.circle(sx, sy, 7.5, Some("#f43f5e"), Some("#ffffff"), 2.0);

            s.text(
                16.0,
                26.0,
                format!("Môi trường 1: n₁ = {:.2} · i = {:.1}°", n1, inc_deg),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.text(
                16.0,
                h - 16.0,
                if is_tir {
                    format!("Môi trường 2: n₂ = {:.2} · PHẢN XẠ TOÀN PHẦN!", n2)
                } else {
                    format!(
                        "Môi trường 2: n₂ = {:.2} · r = {:.1}° · R = {:.0}%",
                        n2,
                        refr_deg.unwrap_or(0.0),
                        reflectance * 100.0
                    )
                },
                if is_tir { "#f59e0b" } else { ink },
                Some("bold 12px ui-monospace, monospace"),
                None,
            );

            s.hud = Some(json!({
                "isTir": is_tir,
                "refrDeg": refr_deg.map(r2),
                "critDeg": crit_deg.map(r2),
                "reflectance": r2(reflectance),
            }));
        }
        "thin_lens" => {
            let f_raw = fin(req.focal_len, 15.0);
            let safe_f = if f_raw.abs() < 1.0 {
                if f_raw >= 0.0 { 1.0 } else { -1.0 }
            } else {
                f_raw
            };
            let d_obj = fin(req.obj_dist, 28.0).max(2.0);
            let h_obj = fin(req.obj_height, 6.0).max(2.0);
            let denom = d_obj - safe_f;
            let at_focus = denom.abs() < 0.25;
            let d_img = if at_focus { 0.0 } else { safe_div(d_obj * safe_f, denom, 0.0) };
            let mag = if at_focus { 0.0 } else { safe_div(-d_img, d_obj, 0.0) };

            let cx = w * 0.5;
            let cy = h * 0.52;
            let px_per_cm = clamp_f(w / 110.0, 3.0, 9.0);
            s.dashed_line(16.0, cy, w - 16.0, cy, muted, 1.4, vec![6.0, 5.0]);
            s.line(cx, 24.0, cx, h - 24.0, "#38bdf8", 3.2);

            let f_px = safe_f.abs() * px_per_cm;
            s.circle(cx - f_px, cy, 4.0, Some("#f59e0b"), None, 0.0);
            s.circle(cx + f_px, cy, 4.0, Some("#f59e0b"), None, 0.0);
            s.text(cx - f_px - 6.0, cy + 16.0, "F", "#f59e0b", Some("bold 11px monospace"), None);
            s.text(cx + f_px - 6.0, cy + 16.0, "F'", "#f59e0b", Some("bold 11px monospace"), None);

            let ox = clamp_f(cx - d_obj * px_per_cm, 24.0, cx - 16.0);
            let oh = clamp_f(h_obj * px_per_cm * 1.4, 24.0, h * 0.38);
            s.arrow(ox, cy, ox, cy - oh, "#22c55e", 3.0, false, Some("AB".to_string()));
            s.line(ox, cy - oh, cx, cy - oh, "#f43f5e", 1.8);

            if !at_focus {
                let ix = clamp_f(cx + d_img * px_per_cm, 20.0, w - 20.0);
                let ih = clamp_f(oh * mag, -h * 0.42, h * 0.42);
                let is_virtual = d_img < 0.0;
                if is_virtual {
                    s.dashed_line(cx, cy - oh, ix, cy - ih, "#f43f5e", 1.5, vec![4.0, 4.0]);
                    s.dashed_line(cx, cy, ix, cy - ih, "#eab308", 1.5, vec![4.0, 4.0]);
                    s.line(ox, cy - oh, cx, cy, "#eab308", 1.8);
                } else {
                    s.line(cx, cy - oh, ix, cy - ih, "#f43f5e", 1.8);
                    s.line(ox, cy - oh, ix, cy - ih, "#eab308", 1.8);
                }
                s.arrow(
                    ix,
                    cy,
                    ix,
                    cy - ih,
                    if is_virtual { "#a78bfa" } else { "#38bdf8" },
                    3.0,
                    is_virtual,
                    Some("A'B'".to_string()),
                );
            }

            s.text(
                16.0,
                24.0,
                format!(
                    "f = {:.1} cm · d = {:.1} cm · {}",
                    safe_f,
                    d_obj,
                    if at_focus {
                        "Ảnh ở vô cực".to_string()
                    } else {
                        format!("d' = {:.1} cm · k = {:.2}", d_img, mag)
                    }
                ),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({
                "atFocus": at_focus,
                "dImg": r2(d_img),
                "mag": r2(mag),
            }));
        }
        _ => {
            // Young Double-Slit Interference Fringe Pattern & Intensity Curve
            let lambda_nm = clamp_f(req.wavelength_nm, 380.0, 780.0);
            let slit_sep = fin(req.slit_sep_mm, 1.0).max(0.15);
            let screen_d = fin(req.screen_dist_m, 2.0).max(0.4);
            let slit_w = clamp_f(req.slit_width_mm, 0.02, slit_sep * 0.7);
            let fringe_mm = safe_div(lambda_nm * 1e-6 * screen_d * 1000.0, slit_sep, 0.5);
            let (cr, cg, cb) = wavelength_to_rgb(lambda_nm);

            let pad_x = 32.0;
            let plot_w = (w - pad_x * 2.0).max(100.0);
            let band_top = 34.0;
            let band_h = 84.0;
            let curve_top = band_top + band_h + 24.0;
            let curve_h = (h - curve_top - 34.0).max(70.0);
            let x_span_mm = 12.0;

            s.rect(pad_x, band_top, plot_w, band_h, "#020617");
            let cols = 120usize;
            let col_w = plot_w / (cols as f64);
            let mut curve_pts = Vec::with_capacity(cols + 1);
            let mut env_pts = Vec::with_capacity(cols + 1);

            for i in 0..=cols {
                let u = (i as f64) / (cols as f64);
                let x_mm = (u - 0.5) * x_span_mm;
                let phi = PI * safe_div(x_mm, fringe_mm, 0.0);
                let beta = PI * safe_div(slit_w * x_mm, lambda_nm * 1e-6 * screen_d * 1000.0, 0.0);
                let sinc = if beta.abs() < 1e-5 { 1.0 } else { beta.sin() / beta };
                let env = (sinc * sinc).clamp(0.0, 1.0);
                let intensity = (phi.cos().powi(2) * env).clamp(0.0, 1.0);

                let px = pad_x + u * plot_w;
                if i < cols {
                    let fill = format!("rgba({},{},{},{:.2})", cr, cg, cb, 0.08 + intensity * 0.92);
                    s.rect(px, band_top, col_w + 0.8, band_h, fill);
                }
                curve_pts.push([px, curve_top + curve_h - intensity * curve_h]);
                env_pts.push([px, curve_top + curve_h - env * curve_h]);
            }

            s.line(pad_x, curve_top + curve_h, pad_x + plot_w, curve_top + curve_h, muted, 1.2);
            s.cmds.push(DrawCmd::Polyline {
                pts: env_pts.into_iter().map(|p| [r2(p[0]), r2(p[1])]).collect(),
                stroke: Some("#94a3b8".to_string()),
                line_w: Some(1.3),
                close: None,
                fill: None,
                dash: Some(vec![4.0, 4.0]),
                alpha: Some(0.8),
            });
            s.polyline(
                curve_pts,
                Some(&format!("rgb({},{},{})", cr, cg, cb)),
                2.4,
                false,
                None,
            );
            s.text(
                pad_x,
                22.0,
                format!("λ = {:.0} nm · Khoảng vân i = {:.2} mm", lambda_nm, fringe_mm),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({
                "fringeMm": r2(fringe_mm),
                "rgb": [cr, cg, cb],
            }));
        }
    }

    s.to_json()
}

/// Fast 2-source 2D ripple tank interference RGBA pixel buffer generator (`w * h * 4` bytes).
pub fn lab_optics_wave2d_rgba_impl(
    width: u32,
    height: u32,
    wavelength: f64,
    src_sep: f64,
    phase_diff: f64,
    time: f64,
    is_dark: bool,
) -> Vec<u8> {
    let w = width.clamp(16, 320) as usize;
    let h = height.clamp(16, 240) as usize;
    let wl = fin(wavelength, 1.6).max(0.35);
    let sep = fin(src_sep, 4.2).max(0.4);
    let pd = fin(phase_diff, 0.0);
    let t = fin(time, 0.0);
    let k = 2.0 * PI / wl;
    let omega = 4.2;

    let s1x = -sep * 0.5;
    let s2x = sep * 0.5;
    let span_x = 12.0;
    let span_y = span_x * (h as f64) / (w as f64);

    let mut rgba = vec![0u8; w * h * 4];
    for py in 0..h {
        let wy = ((py as f64) / (h as f64) - 0.5) * span_y;
        for px in 0..w {
            let wx = ((px as f64) / (w as f64) - 0.5) * span_x;
            let r1 = ((wx - s1x).powi(2) + wy * wy).sqrt() + 0.18;
            let r2 = ((wx - s2x).powi(2) + wy * wy).sqrt() + 0.18;
            let a1 = (k * r1 - omega * t).sin() / r1.sqrt();
            let a2 = (k * r2 - omega * t + pd).sin() / r2.sqrt();
            let val = clamp_f((a1 + a2) * 0.52, -1.0, 1.0);

            let (r, g, b) = if is_dark {
                if val >= 0.0 {
                    (
                        (18.0 + val * 44.0) as u8,
                        (34.0 + val * 185.0) as u8,
                        (66.0 + val * 189.0) as u8,
                    )
                } else {
                    let nv = -val;
                    (
                        (18.0 + nv * 168.0) as u8,
                        (24.0 + nv * 38.0) as u8,
                        (58.0 + nv * 112.0) as u8,
                    )
                }
            } else if val >= 0.0 {
                (
                    (236.0 - val * 200.0) as u8,
                    (244.0 - val * 85.0) as u8,
                    (252.0 - val * 10.0) as u8,
                )
            } else {
                let nv = -val;
                (
                    (236.0 - nv * 22.0) as u8,
                    (240.0 - nv * 165.0) as u8,
                    (248.0 - nv * 120.0) as u8,
                )
            };

            let idx = (py * w + px) * 4;
            rgba[idx] = r;
            rgba[idx + 1] = g;
            rgba[idx + 2] = b;
            rgba[idx + 3] = 255;
        }
    }
    rgba
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_optics_modes_and_wave2d_rgba() {
        for mode in ["snell", "thin_lens", "young"] {
            let req = json!({ "mode": mode, "time": 0.4 });
            let out = lab_optics_waves_frame_json_impl(&req.to_string());
            assert!(!out.contains("NaN"));
        }
        let rgba = lab_optics_wave2d_rgba_impl(64, 48, 1.6, 4.2, 0.0, 0.5, true);
        assert_eq!(rgba.len(), 64 * 48 * 4);
    }
}
