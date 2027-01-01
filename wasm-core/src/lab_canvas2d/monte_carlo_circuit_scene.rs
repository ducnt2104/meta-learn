//! Monte Carlo Simulation (`pi_circle`, `buffon`, `clt`, `binomial`) and AC RLC / DC Circuit Scene Compilers.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, Scene2D};
use serde::Deserialize;
use serde_json::json;
use std::f64::consts::PI;

struct XorShift64(u64);

impl XorShift64 {
    fn new(seed: u64) -> Self {
        Self(if seed == 0 { 0x9e37_79b9_7f4a_7c15 } else { seed })
    }
    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
    fn next_f64(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64) / ((1u64 << 53) as f64)
    }
}

fn binomial_pmf(n: usize, p: f64) -> Vec<f64> {
    let mut out = vec![0.0; n + 1];
    if p <= 0.0 {
        out[0] = 1.0;
        return out;
    }
    if p >= 1.0 {
        out[n] = 1.0;
        return out;
    }
    let q = 1.0 - p;
    let mut val = q.powi(n as i32);
    out[0] = val;
    #[allow(clippy::needless_range_loop)]
    for k in 1..=n {
        val *= ((n - k + 1) as f64 / (k as f64)) * (p / q);
        out[k] = val;
    }
    out
}

#[derive(Debug, Deserialize)]
struct MonteCarloReq {
    #[serde(default = "def_pi")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_400")]
    total_samples: u32,
    #[serde(default = "def_1u")]
    seed: u32,
    #[serde(default = "def_08")]
    needle_len: f64,
    #[serde(default = "def_1")]
    line_spacing: f64,
    #[serde(default = "def_12u")]
    clt_sample_size: u32,
    #[serde(default = "def_16u")]
    binom_n: u32,
    #[serde(default = "def_05")]
    binom_p: f64,
}

fn def_pi() -> String { "pi_circle".to_string() }
fn def_640() -> f64 { 640.0 }
fn def_360() -> f64 { 360.0 }
fn def_400() -> u32 { 400 }
fn def_1u() -> u32 { 1 }
fn def_08() -> f64 { 0.8 }
fn def_1() -> f64 { 1.0 }
fn def_12u() -> u32 { 12 }
fn def_16u() -> u32 { 16 }
fn def_05() -> f64 { 0.5 }

pub fn lab_monte_carlo_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<MonteCarloReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 280.0, 1800.0);
    let h = clamp_f(req.height, 220.0, 1200.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let muted = if req.is_dark { "#64748b" } else { "#94a3b8" };
    let total = req.total_samples.clamp(10, 4000) as usize;
    let mut rng = XorShift64::new((req.seed as u64).wrapping_mul(0x9e37_79b9) ^ 0x517c_c1b7);

    match req.mode.as_str() {
        "buffon" => {
            let l = clamp_f(req.needle_len, 0.2, 1.0);
            let d = clamp_f(req.line_spacing, l, 5.0);
            let rows = 5usize;
            let pad = 28.0;
            let bw = (w - pad * 2.0).max(120.0);
            let bh = (h - pad * 2.0 - 18.0).max(100.0);

            for r in 0..=rows {
                let y = pad + (bh * (r as f64)) / (rows as f64);
                s.line(pad, y, pad + bw, y, muted, 1.5);
            }

            let mut hits = 0usize;
            let draw_n = total.min(480);
            let row_px = bh / (rows as f64);
            let half_l_px = 0.5 * (l / d) * row_px;

            for i in 0..total {
                let cx_u = rng.next_f64();
                let cy_d = rng.next_f64() * (rows as f64) * d;
                let theta = rng.next_f64() * PI;
                let hy = 0.5 * l * theta.sin();
                let crosses = ((cy_d - hy) / d).floor() != ((cy_d + hy) / d).floor();
                if crosses {
                    hits += 1;
                }
                if i < draw_n {
                    let px = pad + cx_u * bw;
                    let py = pad + (cy_d / ((rows as f64) * d)) * bh;
                    let dx = half_l_px * theta.cos();
                    let dy = half_l_px * theta.sin();
                    s.line(
                        px - dx,
                        py - dy,
                        px + dx,
                        py + dy,
                        if crosses { "#10b981" } else { "#64748b" },
                        1.4,
                    );
                }
            }
            let pi_est = if hits > 0 {
                (2.0 * l * (total as f64)) / (d * (hits as f64))
            } else {
                0.0
            };
            s.text(
                pad,
                h - 10.0,
                format!("N = {} · Cắt vạch = {} · π ≈ {:.4}", total, hits, pi_est),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({
                "total": total,
                "hits": hits,
                "estimate": r2(pi_est),
                "extra": format!("Cắt vạch: {}/{}", hits, total),
            }));
        }
        "clt" => {
            let k_sz = req.clt_sample_size.clamp(1, 64) as usize;
            let bins = 24usize;
            let mut counts = vec![0usize; bins];
            let mut sum = 0.0;
            let mut sum_sq = 0.0;
            for _ in 0..total {
                let mut acc = 0.0;
                for _ in 0..k_sz {
                    acc += (rng.next_f64() * 6.0).floor() + 1.0;
                }
                let mean = acc / (k_sz as f64);
                sum += mean;
                sum_sq += mean * mean;
                let bi = (((mean - 1.0) / 5.0) * (bins as f64)).floor() as isize;
                let idx = bi.clamp(0, (bins - 1) as isize) as usize;
                counts[idx] += 1;
            }
            let emp_mean = sum / (total as f64);
            let emp_std = (sum_sq / (total as f64) - emp_mean * emp_mean).max(0.0).sqrt();
            let max_c = (*counts.iter().max().unwrap_or(&1)).max(1) as f64;

            let pad_l = 34.0;
            let pad_b = 34.0;
            let pad_t = 30.0;
            let pw = (w - pad_l - 20.0).max(120.0);
            let ph = (h - pad_t - pad_b).max(100.0);
            s.line(pad_l, pad_t + ph, pad_l + pw, pad_t + ph, muted, 1.5);

            let bw = pw / (bins as f64);
            for (i, &c) in counts.iter().enumerate() {
                let bh = ((c as f64) / max_c) * ph * 0.88;
                s.rect(
                    pad_l + (i as f64) * bw + 1.0,
                    pad_t + ph - bh,
                    (bw - 2.0).max(2.0),
                    bh,
                    "#38bdf8",
                );
            }

            // Theoretical Normal overlay (mu = 3.5, sigma = sqrt(35/12 / k))
            let mu = 3.5;
            let sigma = ((35.0 / 12.0) / (k_sz as f64)).sqrt().max(0.05);
            let mut gpts = Vec::with_capacity(61);
            let bin_w = 5.0 / (bins as f64);
            let peak_pdf = 1.0 / (sigma * (2.0 * PI).sqrt());
            let scale_y = (total as f64 * bin_w * peak_pdf / max_c).min(1.0);
            for i in 0..=60 {
                let u = (i as f64) / 60.0;
                let x = 1.0 + u * 5.0;
                let z = (x - mu) / sigma;
                let rel = (-0.5 * z * z).exp();
                gpts.push([pad_l + u * pw, pad_t + ph - rel * scale_y * ph * 0.88]);
            }
            s.polyline(gpts, Some("#f43f5e"), 2.4, false, None);
            s.text(
                pad_l,
                20.0,
                format!("CLT (n={}) · TB = {:.3} · σ = {:.3}", k_sz, emp_mean, emp_std),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({
                "total": total,
                "hits": k_sz,
                "estimate": r2(emp_mean),
                "extra": format!("Độ lệch chuẩn: {:.3}", emp_std),
            }));
        }
        "binomial" => {
            let n = req.binom_n.clamp(4, 40) as usize;
            let p = clamp_f(req.binom_p, 0.0, 1.0);
            let mut counts = vec![0usize; n + 1];
            for _ in 0..total {
                let mut succ = 0usize;
                for _ in 0..n {
                    if rng.next_f64() < p {
                        succ += 1;
                    }
                }
                counts[succ] += 1;
            }
            let pmf = binomial_pmf(n, p);
            let max_p = pmf
                .iter()
                .cloned()
                .chain(counts.iter().map(|&c| (c as f64) / (total as f64)))
                .fold(0.01_f64, f64::max);

            let pad_l = 34.0;
            let pad_t = 30.0;
            let pad_b = 34.0;
            let pw = (w - pad_l - 20.0).max(120.0);
            let ph = (h - pad_t - pad_b).max(100.0);
            s.line(pad_l, pad_t + ph, pad_l + pw, pad_t + ph, muted, 1.5);
            let bw = pw / ((n + 1) as f64);

            let mut pmf_pts = Vec::with_capacity(n + 1);
            for k in 0..=n {
                let emp = (counts[k] as f64) / (total as f64);
                let bh = (emp / max_p) * ph * 0.88;
                let x = pad_l + (k as f64) * bw;
                s.rect(x + 1.0, pad_t + ph - bh, (bw - 2.0).max(2.0), bh, "#8b5cf6");
                let ty = pad_t + ph - (pmf[k] / max_p) * ph * 0.88;
                pmf_pts.push([x + bw * 0.5, ty]);
                s.circle(x + bw * 0.5, ty, 3.0, Some("#f59e0b"), None, 0.0);
            }
            s.polyline(pmf_pts, Some("#f59e0b"), 1.8, false, None);
            let expected = (n as f64) * p;
            s.text(
                pad_l,
                20.0,
                format!("B(n={}, p={:.2}) · E[X] = {:.2} · N = {}", n, p, expected, total),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({
                "total": total,
                "hits": n,
                "estimate": r2(expected),
                "extra": format!("Kỳ vọng E[X] = {:.2}", expected),
            }));
        }
        _ => {
            // Pi Dartboard Quadrant + Convergence History
            let sq = (h - 48.0).min(w * 0.48).max(120.0);
            let qx = 24.0;
            let qy = 28.0;
            s.stroke_rect(qx, qy, sq, sq, muted, 1.5);
            s.cmds.push(crate::lab_canvas2d::commands::DrawCmd::Arc {
                x: r2(qx),
                y: r2(qy + sq),
                r: r2(sq),
                start: -PI * 0.5,
                end: 0.0,
                stroke: Some("#38bdf8".to_string()),
                line_w: Some(2.0),
                fill: None,
                alpha: None,
            });

            let mut inside = 0usize;
            let mut history: Vec<(usize, f64)> = Vec::with_capacity(120);
            let draw_n = total.min(700);
            for i in 1..=total {
                let x = rng.next_f64();
                let y = rng.next_f64();
                let hit = x * x + y * y <= 1.0;
                if hit {
                    inside += 1;
                }
                if i <= draw_n {
                    s.circle(
                        qx + x * sq,
                        qy + sq - y * sq,
                        2.1,
                        Some(if hit { "#10b981" } else { "#f43f5e" }),
                        None,
                        0.0,
                    );
                }
                if i <= 30 || i % 20 == 0 || i == total {
                    history.push((i, 4.0 * (inside as f64) / (i as f64)));
                }
            }
            let pi_est = 4.0 * (inside as f64) / (total as f64);

            // Convergence graph on right half
            let gx = qx + sq + 28.0;
            let gy = 36.0;
            let gw = (w - gx - 18.0).max(100.0);
            let gh = (h - 74.0).max(80.0);
            s.stroke_rect(gx, gy, gw, gh, muted, 1.2);
            let y_pi = gy + gh * (1.0 - (PI - 2.4) / 1.4);
            s.dashed_line(gx, y_pi, gx + gw, y_pi, "#10b981", 1.4, vec![4.0, 4.0]);
            let mut hpts = Vec::with_capacity(history.len());
            for (idx, &(_, pv)) in history.iter().enumerate() {
                let u = safe_div(idx as f64, (history.len().saturating_sub(1)) as f64, 0.0);
                let py = gy + gh * (1.0 - clamp_f((pv - 2.4) / 1.4, 0.0, 1.0));
                hpts.push([gx + u * gw, py]);
            }
            s.polyline(hpts, Some("#38bdf8"), 2.2, false, None);
            s.text(
                gx,
                24.0,
                format!("π ≈ {:.4} (Sai số: {:.4})", pi_est, (pi_est - PI).abs()),
                ink,
                Some("bold 12px ui-monospace, monospace"),
                None,
            );
            s.hud = Some(json!({
                "total": total,
                "hits": inside,
                "estimate": r2(pi_est),
                "extra": format!("Sai số: {:.4}", (pi_est - PI).abs()),
            }));
        }
    }

    s.to_json()
}

#[derive(Debug, Deserialize)]
struct CircuitReq {
    #[serde(default = "def_ac")]
    mode: String,
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_360")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_80")]
    r_ohm: f64,
    #[serde(default = "def_120")]
    r2_ohm: f64,
    #[serde(default = "def_022")]
    l_henry: f64,
    #[serde(default = "def_35u")]
    c_farad: f64,
    #[serde(default = "def_220")]
    v_rms: f64,
    #[serde(default = "def_50")]
    freq_hz: f64,
}

fn def_ac() -> String { "ac_rlc".to_string() }
fn def_80() -> f64 { 80.0 }
fn def_120() -> f64 { 120.0 }
fn def_022() -> f64 { 0.22 }
fn def_35u() -> f64 { 35e-6 }
fn def_220() -> f64 { 220.0 }
fn def_50() -> f64 { 50.0 }

pub fn lab_circuit_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<CircuitReq>(req_json) else {
        return Scene2D::new(640.0, 360.0).to_json();
    };
    let w = clamp_f(req.width, 300.0, 1800.0);
    let h = clamp_f(req.height, 240.0, 1200.0);
    let t = fin(req.time, 0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0b1120" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let wire = if req.is_dark { "#64748b" } else { "#475569" };

    let r = fin(req.r_ohm, 80.0).max(1.0);
    let r2_ohm = fin(req.r2_ohm, 120.0).max(1.0);
    let l_h = fin(req.l_henry, 0.22).max(1e-4);
    let c_f = fin(req.c_farad, 35e-6).max(1e-9);
    let v_rms = fin(req.v_rms, 220.0).max(1.0);
    let freq = fin(req.freq_hz, 50.0).max(5.0);

    if req.mode == "dc_ohm" {
        let r_eq = r + r2_ohm;
        let i_dc = safe_div(v_rms, r_eq, 0.0);
        let v1 = i_dc * r;
        let v2 = i_dc * r2_ohm;
        let power = v_rms * i_dc;

        // Loop schematic
        let lx = 50.0;
        let ly = 44.0;
        let lw = w * 0.52;
        let lh = h - 92.0;
        s.stroke_rect(lx, ly, lw, lh, wire, 2.8);
        // R1 and R2 blocks
        s.round_rect(lx + lw * 0.22, ly - 14.0, 74.0, 28.0, 6.0, Some("#1e293b"), Some("#38bdf8"), 2.0);
        s.text(lx + lw * 0.22 + 37.0, ly + 4.0, format!("R₁={:.0}Ω", r), "#ffffff", Some("bold 11px monospace"), Some("center"));
        s.round_rect(lx + lw * 0.62, ly - 14.0, 74.0, 28.0, 6.0, Some("#1e293b"), Some("#a855f7"), 2.0);
        s.text(lx + lw * 0.62 + 37.0, ly + 4.0, format!("R₂={:.0}Ω", r2_ohm), "#ffffff", Some("bold 11px monospace"), Some("center"));

        // Moving electrons
        let drift = safe_mod(t * (0.4 + i_dc.min(3.0)), 1.0, 0.0);
        for k in 0..8 {
            let u = safe_mod(drift + (k as f64) / 8.0, 1.0, 0.0);
            s.circle(lx + u * lw, ly + lh, 4.0, Some("#facc15"), None, 0.0);
        }

        // Voltage drop bars on right
        let bx = lx + lw + 36.0;
        let bw = (w - bx - 24.0).max(90.0);
        let max_v = v_rms.max(1.0);
        let bh1 = (v1 / max_v) * (lh - 30.0);
        let bh2 = (v2 / max_v) * (lh - 30.0);
        s.rect(bx + 10.0, ly + lh - bh1, bw * 0.36, bh1, "#38bdf8");
        s.rect(bx + bw * 0.54, ly + lh - bh2, bw * 0.36, bh2, "#a855f7");
        s.text(bx + 10.0, ly + lh + 16.0, format!("U₁={:.1}V", v1), ink, Some("bold 11px monospace"), None);
        s.text(bx + bw * 0.54, ly + lh + 16.0, format!("U₂={:.1}V", v2), ink, Some("bold 11px monospace"), None);

        s.hud = Some(json!({
            "z": r2(r_eq),
            "iRms": r2(i_dc),
            "vR": r2(v1),
            "vL": r2(v2),
            "vC": 0.0,
            "power": r2(power),
            "pf": 1.0,
            "phaseDeg": 0.0,
            "isResonant": false,
        }));
        return s.to_json();
    }

    // ---- AC RLC Mode: Fresnel Phasor + Oscilloscope ----
    let omega = 2.0 * PI * freq;
    let xl = omega * l_h;
    let xc = safe_div(1.0, omega * c_f, 0.0);
    let z = (r * r + (xl - xc).powi(2)).sqrt().max(1e-6);
    let phase_rad = (xl - xc).atan2(r);
    let phase_deg = phase_rad * 180.0 / PI;
    let i_rms = safe_div(v_rms, z, 0.0);
    let v_r = i_rms * r;
    let v_l = i_rms * xl;
    let v_c = i_rms * xc;
    let pf = phase_rad.cos();
    let power = v_rms * i_rms * pf;
    let f0 = safe_div(1.0, 2.0 * PI * (l_h * c_f).sqrt(), 0.0);
    let is_resonant = safe_div((xl - xc).abs(), r.max(1.0), 1.0) < 0.08;

    // Left: Rotating Fresnel Phasor Diagram
    let pcx = w * 0.27;
    let pcy = h * 0.54;
    let max_u = v_r.max(v_l).max(v_c).max(v_rms).max(10.0);
    let p_scale = (w * 0.2).min(h * 0.36) / max_u;
    let rot = t * 2.2;

    s.circle(pcx, pcy, max_u * p_scale, None, Some("rgba(148,163,184,0.22)"), 1.0);
    s.line(pcx - max_u * p_scale - 10.0, pcy, pcx + max_u * p_scale + 10.0, pcy, wire, 1.0);
    s.line(pcx, pcy - max_u * p_scale - 10.0, pcx, pcy + max_u * p_scale + 10.0, wire, 1.0);

    let ur_x = pcx + v_r * p_scale * rot.cos();
    let ur_y = pcy - v_r * p_scale * rot.sin();
    let ul_x = pcx + v_l * p_scale * (rot + PI * 0.5).cos();
    let ul_y = pcy - v_l * p_scale * (rot + PI * 0.5).sin();
    let uc_x = pcx + v_c * p_scale * (rot - PI * 0.5).cos();
    let uc_y = pcy - v_c * p_scale * (rot - PI * 0.5).sin();
    let u_x = pcx + v_rms * p_scale * (rot + phase_rad).cos();
    let u_y = pcy - v_rms * p_scale * (rot + phase_rad).sin();

    s.arrow(pcx, pcy, ur_x, ur_y, "#10b981", 2.4, false, Some("UR".to_string()));
    s.arrow(pcx, pcy, ul_x, ul_y, "#38bdf8", 2.4, false, Some("UL".to_string()));
    s.arrow(pcx, pcy, uc_x, uc_y, "#a855f7", 2.4, false, Some("UC".to_string()));
    s.arrow(pcx, pcy, u_x, u_y, "#f43f5e", 3.0, false, Some("U".to_string()));

    // Right: Oscilloscope u(t) and i(t)
    let ox = w * 0.54;
    let oy = 46.0;
    let ow = (w - ox - 20.0).max(140.0);
    let oh = (h - 86.0).max(110.0);
    let mid_y = oy + oh * 0.5;
    s.stroke_rect(ox, oy, ow, oh, wire, 1.2);
    s.line(ox, mid_y, ox + ow, mid_y, wire, 1.0);

    let mut u_pts = Vec::with_capacity(96);
    let mut i_pts = Vec::with_capacity(96);
    for k in 0..=90 {
        let frac = (k as f64) / 90.0;
        let phi = rot + frac * 4.0 * PI;
        let ux_s = ox + frac * ow;
        u_pts.push([ux_s, mid_y - (phi + phase_rad).sin() * (oh * 0.42)]);
        i_pts.push([ux_s, mid_y - phi.sin() * (oh * 0.30)]);
    }
    s.polyline(u_pts, Some("#f43f5e"), 2.4, false, None);
    s.polyline(i_pts, Some("#38bdf8"), 2.2, false, None);

    s.text(
        16.0,
        24.0,
        format!(
            "Z = {:.1}Ω · φ = {:.1}° · I = {:.2}A · cosφ = {:.2}{}",
            z,
            phase_deg,
            i_rms,
            pf,
            if is_resonant { " · CỘNG HƯỞNG!" } else { "" }
        ),
        if is_resonant { "#10b981" } else { ink },
        Some("bold 11px ui-monospace, monospace"),
        None,
    );

    s.hud = Some(json!({
        "xl": r2(xl),
        "xc": r2(xc),
        "z": r2(z),
        "phaseDeg": r2(phase_deg),
        "iRms": r2(i_rms),
        "vR": r2(v_r),
        "vL": r2(v_l),
        "vC": r2(v_c),
        "pf": r2(pf),
        "power": r2(power),
        "f0": r2(f0),
        "isResonant": is_resonant,
    }));
    s.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_monte_carlo_and_circuit_modes_cleanly() {
        for mode in ["pi_circle", "buffon", "clt", "binomial"] {
            let out = lab_monte_carlo_frame_json_impl(&json!({ "mode": mode, "total_samples": 200 }).to_string());
            assert!(!out.contains("NaN"));
        }
        for mode in ["ac_rlc", "dc_ohm"] {
            let out = lab_circuit_frame_json_impl(&json!({ "mode": mode, "time": 0.6 }).to_string());
            assert!(!out.contains("NaN"));
        }
    }
}
