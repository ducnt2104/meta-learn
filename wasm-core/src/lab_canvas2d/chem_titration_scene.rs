//! Chemistry Acid-Base Titration pH Curve & Arrhenius Collision Kinetics Compiler.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, Scene2D};
use serde::Deserialize;
use serde_json::json;

pub fn solve_titration_ph(ca: f64, va: f64, cb: f64, vb: f64, ka: f64) -> f64 {
    let kw = 1e-14;
    let safe_ca = fin(ca, 0.1).max(0.0);
    let safe_va = fin(va, 25.0).max(0.0);
    let safe_cb = fin(cb, 0.1).max(0.0);
    let safe_vb = fin(vb, 0.0).max(0.0);
    let safe_ka = fin(ka, 1e-5).max(1e-14);
    let v_tot = (safe_va + safe_vb).max(1e-9);
    let c_acid = safe_div(safe_ca * safe_va, v_tot, 0.0);
    let c_base = safe_div(safe_cb * safe_vb, v_tot, 0.0);

    let mut lo = 0.0;
    let mut hi = 14.0;
    for _ in 0..48 {
        let mid = 0.5 * (lo + hi);
        let h = 10.0_f64.powf(-mid);
        let lhs = h + c_base;
        let rhs = safe_div(kw, h, 0.0) + safe_div(c_acid * safe_ka, h + safe_ka, 0.0);
        if lhs > rhs {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    clamp_f(0.5 * (lo + hi), 0.0, 14.0)
}

pub fn indicator_color_and_label(ph: f64, kind: &str) -> (String, String) {
    match kind {
        "phenolphthalein" => {
            if ph < 8.2 {
                (
                    "rgba(226, 232, 240, 0.38)".to_string(),
                    "Không màu (pH < 8.2)".to_string(),
                )
            } else {
                let t = clamp_f((ph - 8.2) / 1.8, 0.0, 1.0);
                let a = 0.28 + 0.52 * t;
                let lbl = if ph >= 9.8 {
                    "Hồng cánh sen đậm"
                } else {
                    "Hồng nhạt (Chuyển màu)"
                };
                (format!("rgba(236, 72, 153, {:.2})", a), lbl.to_string())
            }
        }
        "bromothymol" => {
            if ph < 6.0 {
                (
                    "rgba(250, 204, 21, 0.62)".to_string(),
                    "Vàng (Axit)".to_string(),
                )
            } else if ph <= 7.6 {
                (
                    "rgba(34, 197, 94, 0.62)".to_string(),
                    "Xanh lục (Trung tính)".to_string(),
                )
            } else {
                (
                    "rgba(59, 130, 246, 0.65)".to_string(),
                    "Xanh lam (Bazơ)".to_string(),
                )
            }
        }
        "methyl_red" => {
            if ph < 4.4 {
                (
                    "rgba(239, 68, 68, 0.65)".to_string(),
                    "Đỏ (Axit mạnh)".to_string(),
                )
            } else if ph <= 6.2 {
                (
                    "rgba(249, 115, 22, 0.62)".to_string(),
                    "Cam (Chuyển màu)".to_string(),
                )
            } else {
                (
                    "rgba(250, 204, 21, 0.58)".to_string(),
                    "Vàng (pH > 6.2)".to_string(),
                )
            }
        }
        _ => {
            let hue = clamp_f((ph / 14.0) * 270.0, 0.0, 275.0);
            (
                format!("hsla({:.0}, 82%, 54%, 0.62)", hue),
                format!("Chỉ thị vạn năng (pH {:.2})", ph),
            )
        }
    }
}

#[derive(Debug, Deserialize)]
struct ChemTitrationReq {
    #[serde(default = "def_tit")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_340")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default)]
    playing: bool,
    #[serde(default = "def_phen")]
    indicator: String,
    #[serde(default = "def_01")]
    acid_m: f64,
    #[serde(default = "def_25")]
    acid_vol: f64,
    #[serde(default = "def_01")]
    base_m: f64,
    #[serde(default = "def_10")]
    v_base: f64,
    #[serde(default = "def_476")]
    pka: f64,
    #[serde(default)]
    is_strong_acid: bool,
    #[serde(default = "def_298")]
    temp_k: f64,
    #[serde(default = "def_48")]
    ea_kj: f64,
    #[serde(default)]
    has_catalyst: bool,
    #[serde(default = "def_1")]
    conc_factor: f64,
}

fn def_tit() -> String { "titration".to_string() }
fn def_phen() -> String { "phenolphthalein".to_string() }
fn def_640() -> f64 { 640.0 }
fn def_340() -> f64 { 340.0 }
fn def_01() -> f64 { 0.1 }
fn def_25() -> f64 { 25.0 }
fn def_10() -> f64 { 10.0 }
fn def_476() -> f64 { 4.76 }
fn def_298() -> f64 { 298.15 }
fn def_48() -> f64 { 48.0 }
fn def_1() -> f64 { 1.0 }

pub fn lab_chem_titration_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<ChemTitrationReq>(req_json) else {
        return Scene2D::new(640.0, 340.0).to_json();
    };
    let w = clamp_f(req.width, 320.0, 1800.0);
    let h = clamp_f(req.height, 260.0, 1200.0);
    let t = fin(req.time, 0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#020617" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let glass = if req.is_dark { "#cbd5e1" } else { "#334155" };
    let stand = if req.is_dark { "#475569" } else { "#94a3b8" };

    let acid_m = clamp_f(req.acid_m, 0.001, 10.0);
    let acid_vol = clamp_f(req.acid_vol, 1.0, 500.0);
    let base_m = clamp_f(req.base_m, 0.001, 10.0);
    let pka = clamp_f(req.pka, -6.0, 14.0);
    let ka = if req.is_strong_acid { 1e6 } else { 10.0_f64.powf(-pka) };
    let v_eq = clamp_f(safe_div(acid_m * acid_vol, base_m, 25.0), 0.1, 1000.0);
    let v_max = (v_eq * 2.0).ceil().max(50.0);
    let v_base = clamp_f(req.v_base, 0.0, v_max);
    let cur_ph = solve_titration_ph(acid_m, acid_vol, base_m, v_base, ka);
    let (ind_fill, ind_label) = indicator_color_and_label(cur_ph, &req.indicator);

    if req.mode == "kinetics" {
        let temp_k = clamp_f(req.temp_k, 250.0, 800.0);
        let eff_ea = (if req.has_catalyst { req.ea_kj * 0.62 } else { req.ea_kj }).max(5.0);
        let conc = clamp_f(req.conc_factor, 0.3, 2.5);
        // Arrhenius relative rate factor
        let k_rate = ((-eff_ea * 1000.0) / (8.314 * temp_k)).exp() * 1e7;
        let conv_frac = clamp_f(1.0 - (-k_rate * t * 0.18 * conc).exp(), 0.0, 0.98);
        let count = ((28.0 * conc).round() as usize).clamp(10, 64);
        let converted = ((count as f64) * conv_frac).round() as usize;

        let box_x = 18.0;
        let box_y = 32.0;
        let box_w = w * 0.56;
        let box_h = h - 56.0;
        s.round_rect(
            box_x,
            box_y,
            box_w,
            box_h,
            12.0,
            Some(if req.is_dark { "#0f172a" } else { "#ffffff" }),
            Some(stand),
            2.0,
        );

        let speed_mult = (temp_k / 298.15).sqrt() * 48.0;
        for i in 0..count {
            let fi = i as f64;
            let ang = (fi * 2.39996) % (2.0 * std::f64::consts::PI);
            let x0 = (fi * 73.0) % (box_w - 28.0);
            let y0 = (fi * 59.0) % (box_h - 28.0);
            let raw_x = x0 + ang.cos() * speed_mult * t;
            let raw_y = y0 + ang.sin() * speed_mult * t;
            // Bounce inside chamber via triangle wave
            let span_x = (box_w - 28.0).max(20.0);
            let span_y = (box_h - 28.0).max(20.0);
            let mx = safe_mod(raw_x, span_x * 2.0, 0.0);
            let my = safe_mod(raw_y, span_y * 2.0, 0.0);
            let px = box_x + 14.0 + if mx > span_x { 2.0 * span_x - mx } else { mx };
            let py = box_y + 14.0 + if my > span_y { 2.0 * span_y - my } else { my };

            let color = if i < converted {
                "#10b981" // Product C
            } else if i % 2 == 0 {
                "#38bdf8" // Reactant A
            } else {
                "#f43f5e" // Reactant B
            };
            s.circle(px, py, 6.5, Some(color), Some("#ffffff"), 1.0);
        }

        // Right-side Activation Energy diagram
        let rx = box_x + box_w + 20.0;
        let rw = (w - rx - 18.0).max(120.0);
        let ry = box_y + 20.0;
        let rh = box_h - 40.0;
        s.line(rx, ry + rh, rx + rw, ry + rh, stand, 1.4);
        s.line(rx, ry, rx, ry + rh, stand, 1.4);

        let mut ea_pts = Vec::with_capacity(42);
        let mut cat_pts = Vec::with_capacity(42);
        for i in 0..=40 {
            let u = (i as f64) / 40.0;
            let bump = (-(u - 0.48).powi(2) * 26.0).exp();
            let base = 0.25 - 0.12 * u;
            let y_uncat = ry + rh - clamp_f(base + bump * (req.ea_kj / 90.0), 0.05, 0.95) * rh;
            let y_cat = ry + rh - clamp_f(base + bump * (eff_ea / 90.0), 0.05, 0.95) * rh;
            ea_pts.push([rx + u * rw, y_uncat]);
            cat_pts.push([rx + u * rw, y_cat]);
        }
        s.polyline(ea_pts, Some("#f43f5e"), 2.0, false, None);
        if req.has_catalyst {
            s.polyline(cat_pts, Some("#10b981"), 2.4, false, None);
        }
        s.text(
            rx,
            ry - 6.0,
            format!("Ea = {:.1} kJ/mol · T = {:.0} K", eff_ea, temp_k),
            ink,
            Some("bold 11px ui-monospace, monospace"),
            None,
        );
        s.text(
            box_x,
            22.0,
            format!("Hiệu suất tạo sản phẩm C: {:.0}%", conv_frac * 100.0),
            ink,
            Some("bold 12px ui-monospace, monospace"),
            None,
        );

        s.hud = Some(json!({
            "mode": "kinetics",
            "convertedPct": (conv_frac * 100.0).round() as i32,
            "effectiveEa": r2(eff_ea),
            "tempK": r2(temp_k),
        }));
        return s.to_json();
    }

    // ---- Titration Mode ----
    let split_x = w * 0.44;
    let bx = split_x * 0.5;

    // Lab Stand
    s.line(bx - 64.0, h - 22.0, bx + 64.0, h - 22.0, stand, 4.0);
    s.line(bx - 52.0, h - 22.0, bx - 52.0, 22.0, stand, 4.0);
    s.line(bx - 52.0, 82.0, bx - 12.0, 82.0, stand, 4.0);

    // Burette glass tube + NaOH meniscus
    let b_top = 22.0;
    let b_h = 138.0;
    let b_w = 20.0;
    let fill_frac = clamp_f(1.0 - safe_div(v_base, v_max, 0.0), 0.05, 1.0);
    s.rect(
        bx - b_w * 0.5 + 2.0,
        b_top + b_h * (1.0 - fill_frac),
        b_w - 4.0,
        b_h * fill_frac,
        "rgba(56,189,248,0.32)",
    );
    s.stroke_rect(bx - b_w * 0.5, b_top, b_w, b_h, glass, 2.0);
    for g in 0..=10 {
        let gy = b_top + (b_h * (g as f64)) / 10.0;
        let tick = if g % 5 == 0 { 7.0 } else { 4.0 };
        s.line(bx + b_w * 0.5 - tick, gy, bx + b_w * 0.5, gy, glass, 1.0);
    }

    // Stopcock & falling drop
    s.polyline(
        vec![
            [bx - 5.0, b_top + b_h],
            [bx - 2.0, b_top + b_h + 24.0],
            [bx + 2.0, b_top + b_h + 24.0],
            [bx + 5.0, b_top + b_h],
        ],
        Some(glass),
        1.8,
        false,
        None,
    );
    s.rect(
        bx - 12.0,
        b_top + b_h + 7.0,
        24.0,
        6.0,
        if req.playing { "#22c55e" } else { "#f59e0b" },
    );
    if req.playing {
        let drop_y = b_top + b_h + 26.0 + safe_mod(t * 75.0, 52.0, 0.0);
        s.circle(bx, drop_y, 3.2, Some("#38bdf8"), None, 0.0);
    }

    // Erlenmeyer flask + indicator-colored solution
    let flask_bot = h - 26.0;
    let flask_top = flask_bot - 92.0;
    let liq_h = 34.0 + clamp_f(safe_div(v_base, v_max, 0.0), 0.0, 1.0) * 28.0;
    let liq_y = flask_bot - liq_h;
    let frac = liq_h / 92.0;
    let half_top_w = 46.0 - frac * 28.0;
    s.polyline(
        vec![
            [bx - half_top_w, liq_y],
            [bx + half_top_w, liq_y],
            [bx + 46.0, flask_bot],
            [bx - 46.0, flask_bot],
        ],
        None,
        0.0,
        true,
        Some(&ind_fill),
    );
    s.polyline(
        vec![
            [bx - 14.0, flask_top],
            [bx - 14.0, flask_top + 22.0],
            [bx - 48.0, flask_bot],
            [bx + 48.0, flask_bot],
            [bx + 14.0, flask_top + 22.0],
            [bx + 14.0, flask_top],
        ],
        Some(glass),
        2.2,
        false,
        None,
    );

    // Right Pane: Titration pH Curve
    let gx = split_x + 28.0;
    let gy = 26.0;
    let gw = (w - gx - 18.0).max(120.0);
    let gh = h - 62.0;
    s.stroke_rect(gx, gy, gw, gh, stand, 1.2);
    // pH = 7 horizontal dashed reference
    let y_ph7 = gy + gh * 0.5;
    s.dashed_line(gx, y_ph7, gx + gw, y_ph7, "rgba(148,163,184,0.45)", 1.0, vec![4.0, 4.0]);
    s.text(gx - 6.0, y_ph7 + 3.0, "7", ink, Some("10px monospace"), Some("right"));
    s.text(gx - 6.0, gy + 8.0, "14", ink, Some("10px monospace"), Some("right"));
    s.text(gx - 6.0, gy + gh, "0", ink, Some("10px monospace"), Some("right"));

    let mut curve_pts = Vec::with_capacity(82);
    for i in 0..=80 {
        let vb = (v_max * (i as f64)) / 80.0;
        let ph = solve_titration_ph(acid_m, acid_vol, base_m, vb, ka);
        curve_pts.push([gx + (vb / v_max) * gw, gy + gh - (ph / 14.0) * gh]);
    }
    s.polyline(curve_pts, Some("#38bdf8"), 2.5, false, None);

    // Equivalence volume line
    let eq_x = gx + clamp_f(v_eq / v_max, 0.0, 1.0) * gw;
    s.dashed_line(eq_x, gy, eq_x, gy + gh, "#10b981", 1.3, vec![4.0, 4.0]);
    s.text(
        eq_x + 4.0,
        gy + 14.0,
        format!("V_tđ={:.1}mL", v_eq),
        "#10b981",
        Some("bold 10px monospace"),
        None,
    );

    // Current pH marker
    let cur_x = gx + (v_base / v_max) * gw;
    let cur_y = gy + gh - (cur_ph / 14.0) * gh;
    s.circle(cur_x, cur_y, 5.5, Some("#f43f5e"), Some("#ffffff"), 1.8);
    s.text(
        gx,
        h - 14.0,
        format!("V = {:.1} mL · pH = {:.2} · {}", v_base, cur_ph, ind_label),
        ink,
        Some("bold 11px ui-monospace, monospace"),
        None,
    );

    s.hud = Some(json!({
        "mode": "titration",
        "currentPh": r2(cur_ph),
        "vEq": r2(v_eq),
        "vMax": r2(v_max),
        "indicatorLabel": ind_label,
    }));
    s.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solves_strong_acid_equivalence_at_ph7_and_renders_both_modes() {
        let ph_eq = solve_titration_ph(0.1, 25.0, 0.1, 25.0, 1e6);
        assert!((ph_eq - 7.0).abs() < 0.05);
        for mode in ["titration", "kinetics"] {
            let out = lab_chem_titration_frame_json_impl(&json!({ "mode": mode, "time": 1.2 }).to_string());
            assert!(!out.contains("NaN"));
        }
    }
}
