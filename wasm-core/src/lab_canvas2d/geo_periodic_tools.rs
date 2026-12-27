//! Geography Earth Texture & Orographic Monsoon, Periodic Bohr/Aufbau Detail,
//! Unit Circle SVG, and 3D EM Field Lattice Compilers.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, Scene2D};
use serde::Deserialize;
use serde_json::{json, Value};
use std::f64::consts::PI;

/// Procedural RGBA equirectangular Earth globe texture (`width * height * 4` bytes).
pub fn geo_earth_texture_rgba_impl(width: u32, height: u32) -> Vec<u8> {
    let w = width.clamp(64, 1024) as usize;
    let h = height.clamp(32, 512) as usize;
    let mut rgba = vec![0u8; w * h * 4];

    // Continents normalized to 512x256 reference ellipses: (cx, cy, rx, ry)
    let continents: [(f64, f64, f64, f64); 6] = [
        (115.0 / 512.0, 78.0 / 256.0, 55.0 / 512.0, 34.0 / 256.0), // North America
        (148.0 / 512.0, 165.0 / 256.0, 28.0 / 512.0, 44.0 / 256.0), // South America
        (272.0 / 512.0, 74.0 / 256.0, 38.0 / 512.0, 22.0 / 256.0), // Europe
        (282.0 / 512.0, 134.0 / 256.0, 34.0 / 512.0, 42.0 / 256.0), // Africa
        (365.0 / 512.0, 86.0 / 256.0, 68.0 / 512.0, 36.0 / 256.0), // Asia (incl. Vietnam)
        (412.0 / 512.0, 174.0 / 256.0, 30.0 / 512.0, 20.0 / 256.0), // Australia
    ];

    for py in 0..h {
        let v = (py as f64) / (h as f64);
        let lat_factor = 1.0 - (v - 0.5).abs() * 2.0; // 1 at equator, 0 at poles
        let is_ice = v < 0.065 || v > 0.935;
        let is_equator = (v - 0.5).abs() < 0.006;

        for px in 0..w {
            let u = (px as f64) / (w as f64);
            let mut r = (15.0 * (1.0 - lat_factor) + 3.0 * lat_factor) as u8;
            let mut g = (61.0 * (1.0 - lat_factor) + 105.0 * lat_factor) as u8;
            let mut b = (110.0 * (1.0 - lat_factor) + 161.0 * lat_factor) as u8;

            // Graticule grid every 32px in 512x256 space
            if px % (w / 16).max(1) == 0 || py % (h / 8).max(1) == 0 {
                r = r.saturating_add(24);
                g = g.saturating_add(24);
                b = b.saturating_add(24);
            }

            // Continents with gentle rotation
            let mut on_land = false;
            for &(cx, cy, rx, ry) in &continents {
                let dx = u - cx;
                let dy = v - cy;
                let rx_t = dx * 0.988 + dy * 0.149;
                let ry_t = -dx * 0.149 + dy * 0.988;
                if (rx_t / rx).powi(2) + (ry_t / ry).powi(2) <= 1.0 {
                    on_land = true;
                    break;
                }
            }
            if on_land {
                r = 34;
                g = 197;
                b = 94;
            }
            if is_ice {
                r = 226;
                g = 232;
                b = 240;
            } else if is_equator {
                r = 250;
                g = 204;
                b = 21;
            }

            let idx = (py * w + px) * 4;
            rgba[idx] = r;
            rgba[idx + 1] = g;
            rgba[idx + 2] = b;
            rgba[idx + 3] = 255;
        }
    }
    rgba
}

#[derive(Debug, Deserialize)]
struct MonsoonReq {
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_320")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_28")]
    sea_temp_c: f64,
    #[serde(default = "def_2200")]
    peak_m: f64,
    #[serde(default = "def_80")]
    humidity_pct: f64,
}

fn def_640() -> f64 { 640.0 }
fn def_320() -> f64 { 320.0 }
fn def_28() -> f64 { 28.0 }
fn def_2200() -> f64 { 2200.0 }
fn def_80() -> f64 { 80.0 }

pub fn geo_monsoon_terrain_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<MonsoonReq>(req_json) else {
        return Scene2D::new(640.0, 320.0).to_json();
    };
    let w = clamp_f(req.width, 300.0, 1800.0);
    let h = clamp_f(req.height, 220.0, 1000.0);
    let t = fin(req.time, 0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#0f172a" } else { "#e0f2fe" });

    let sea_temp = clamp_f(req.sea_temp_c, 10.0, 40.0);
    let peak_m = clamp_f(req.peak_m, 500.0, 4500.0);
    let hum = clamp_f(req.humidity_pct, 20.0, 100.0);

    // Orographic thermodynamics: wet lapse 0.6 C/100m up, dry Foehn 1.0 C/100m down
    let peak_temp = sea_temp - (peak_m / 100.0) * 0.6;
    let leeward_temp = peak_temp + (peak_m / 100.0) * 1.0;

    let ground_y = h - 32.0;
    let peak_h = clamp_f((peak_m / 4500.0) * (h * 0.62), 70.0, h * 0.66);
    let peak_x = w * 0.52;
    let peak_y = ground_y - peak_h;

    // Ocean on windward left
    s.rect(0.0, ground_y - 10.0, w * 0.22, 42.0, "#0284c7");
    // Mountain ridge polygon
    s.polyline(
        vec![
            [w * 0.20, ground_y],
            [peak_x, peak_y],
            [w * 0.84, ground_y],
            [w, ground_y],
            [w, h],
            [w * 0.20, h],
        ],
        Some("#475569"),
        2.0,
        true,
        Some(if req.is_dark { "#334155" } else { "#64748b" }),
    );

    // Windward rain clouds & falling droplets
    let cloud_x = w * 0.34;
    let cloud_y = peak_y + 24.0;
    s.circle(cloud_x - 20.0, cloud_y, 20.0, Some("#94a3b8"), None, 0.0);
    s.circle(cloud_x + 4.0, cloud_y - 6.0, 24.0, Some("#cbd5e1"), None, 0.0);
    s.circle(cloud_x + 28.0, cloud_y + 2.0, 18.0, Some("#94a3b8"), None, 0.0);

    if hum >= 50.0 {
        for i in 0..10 {
            let rx = cloud_x - 24.0 + (i as f64) * 6.5;
            let ry = cloud_y + 18.0 + safe_mod(t * 70.0 + (i as f64) * 19.0, (ground_y - cloud_y - 24.0).max(20.0), 0.0);
            s.line(rx, ry, rx - 2.0, ry + 8.0, "#38bdf8", 1.8);
        }
    }

    // Windward cool moist arrow & leeward hot dry Foehn arrow
    s.arrow(w * 0.12, ground_y - 36.0, w * 0.36, peak_y + 38.0, "#0ea5e9", 2.8, false, Some("Ẩm mát".to_string()));
    s.arrow(peak_x + 24.0, peak_y + 24.0, w * 0.84, ground_y - 30.0, "#f97316", 2.8, false, Some("Gió Phơn khô nóng".to_string()));

    let ink = if req.is_dark { "#f1f5f9" } else { "#0f172a" };
    s.text(14.0, 22.0, format!("Đón gió: {:.1}°C · Đỉnh ({:.0}m): {:.1}°C · Khuất gió: {:.1}°C", sea_temp, peak_m, peak_temp, leeward_temp), ink, Some("bold 11px ui-monospace, monospace"), None);
    s.hud = Some(json!({ "peakTempC": r2(peak_temp), "leewardTempC": r2(leeward_temp) }));
    s.to_json()
}

/// Computes Bohr electron shells, Aufbau subshell boxes, and an interactive Bohr atom SVG for atomic number `Z` (1..=118).
pub fn chem_periodic_element_detail_json_impl(z: u32) -> String {
    let safe_z = z.clamp(1, 118) as usize;
    const SUBSHELLS: [(&str, usize, usize); 19] = [
        ("1s", 1, 2), ("2s", 2, 2), ("2p", 2, 6), ("3s", 3, 2), ("3p", 3, 6),
        ("4s", 4, 2), ("3d", 3, 10), ("4p", 4, 6), ("5s", 5, 2), ("4d", 4, 10),
        ("5p", 5, 6), ("6s", 6, 2), ("4f", 4, 14), ("5d", 5, 10), ("6p", 6, 6),
        ("7s", 7, 2), ("5f", 5, 14), ("6d", 6, 10), ("7p", 7, 6),
    ];
    let mut rem = safe_z;
    let mut shells = [0usize; 7];
    let mut orbitals: Vec<Value> = Vec::new();
    for &(label, n, cap) in &SUBSHELLS {
        if rem == 0 {
            break;
        }
        let take = rem.min(cap);
        rem -= take;
        shells[n - 1] += take;
        orbitals.push(json!({ "subshell": label, "electrons": take, "capacity": cap }));
    }
    let active_shells: Vec<usize> = shells.iter().copied().filter(|&c| c > 0).collect();

    // Generate clean Bohr atom SVG (viewBox 0 0 180 180)
    let mut svg = String::from(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">"#,
    );
    svg.push_str(r##"<circle cx="90" cy="90" r="14" fill="#4f46e5"/><text x="90" y="94" text-anchor="middle" fill="#fff" font-size="11" font-weight="700" font-family="monospace">"##);
    svg.push_str(&format!("+{}</text>", safe_z));

    let shell_count = active_shells.len().max(1);
    for (idx, &count) in active_shells.iter().enumerate() {
        let r = 24.0 + ((idx as f64) + 1.0) * (58.0 / (shell_count as f64));
        svg.push_str(&format!(
            r#"<circle cx="90" cy="90" r="{:.1}" fill="none" stroke="rgba(148,163,184,0.45)" stroke-width="1.2"/>"#,
            r
        ));
        for e in 0..count {
            let ang = (2.0 * PI * (e as f64)) / (count as f64) - PI * 0.5;
            let ex = 90.0 + r * ang.cos();
            let ey = 90.0 + r * ang.sin();
            svg.push_str(&format!(
                r##"<circle cx="{:.1}" cy="{:.1}" r="3.1" fill="#38bdf8"/>"##,
                ex, ey
            ));
        }
    }
    svg.push_str("</svg>");

    json!({
        "z": safe_z,
        "shells": active_shells,
        "valenceElectrons": active_shells.last().copied().unwrap_or(0),
        "orbitals": orbitals,
        "bohrSvg": svg,
    })
    .to_string()
}

/// Interactive trigonometric unit circle SVG renderer (`viewBox="0 0 280 280"`).
pub fn math_unit_circle_svg_impl(angle_deg: f64, is_dark: bool) -> String {
    let deg = clamp_f(angle_deg, 0.0, 360.0);
    let rad = deg * PI / 180.0;
    let sin_v = rad.sin();
    let cos_v = rad.cos();
    let cx = 140.0;
    let cy = 140.0;
    let r = 100.0;
    let px = cx + r * cos_v;
    let py = cy - r * sin_v;
    let bg = if is_dark { "#0f172a" } else { "#f1f5f9" };
    let axis = if is_dark { "#64748b" } else { "#71717a" };

    format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280" width="100%" height="100%">
<rect width="280" height="280" rx="12" fill="{bg}"/>
<line x1="20" y1="{cy}" x2="260" y2="{cy}" stroke="{axis}" stroke-width="1.5"/>
<line x1="{cx}" y1="20" x2="{cx}" y2="260" stroke="{axis}" stroke-width="1.5"/>
<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#64748b" stroke-width="2"/>
<line x1="{cx}" y1="{cy}" x2="{px:.2}" y2="{py:.2}" stroke="#4f46e5" stroke-width="2.5"/>
<line x1="{px:.2}" y1="{cy}" x2="{px:.2}" y2="{py:.2}" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 3"/>
<line x1="{cx}" y1="{py:.2}" x2="{px:.2}" y2="{py:.2}" stroke="#10b981" stroke-width="2" stroke-dasharray="4 3"/>
<circle cx="{px:.2}" cy="{py:.2}" r="5.5" fill="#4f46e5" stroke="#ffffff" stroke-width="1.5"/>
</svg>"##
    )
}

#[derive(Debug, Deserialize)]
struct EmFieldReq {
    #[serde(default = "def_lor")]
    mode: String,
    #[serde(default = "def_1")]
    charge_q: f64,
    #[serde(default = "def_1")]
    mass_m: f64,
    #[serde(default = "def_1")]
    b_field: f64,
    #[serde(default = "def_15")]
    v_perp: f64,
    #[serde(default = "def_05")]
    v_para: f64,
    #[serde(default = "def_2")]
    current_i: f64,
    #[serde(default = "def_11")]
    loop_r: f64,
}

fn def_lor() -> String { "lorentz_3d".to_string() }
fn def_1() -> f64 { 1.0 }
fn def_15() -> f64 { 1.5 }
fn def_05() -> f64 { 0.5 }
fn def_2() -> f64 { 2.0 }
fn def_11() -> f64 { 1.1 }

/// Computes 3D EM vector field lattice arrows & RK4 Lorentz helical trajectory for `PhysicsEMField3DEngine.tsx`.
pub fn em_field_3d_lattice_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<EmFieldReq>(req_json) else {
        return json!({ "arrows": [], "trajectory": [] }).to_string();
    };
    let q = fin(req.charge_q, 1.0);
    let m = fin(req.mass_m, 1.0).max(0.2);
    let bz = fin(req.b_field, 1.0);
    let vp = fin(req.v_perp, 1.5);
    let vz = fin(req.v_para, 0.5);
    let current = fin(req.current_i, 2.0);
    let loop_r = clamp_f(req.loop_r, 0.5, 2.5);

    let mut arrows: Vec<Value> = Vec::new();
    let mut trajectory: Vec<[f64; 3]> = Vec::new();

    if req.mode == "lorentz_3d" {
        // Uniform B field lattice along Z + RK4 helical trajectory
        for ix in -1..=1 {
            for iy in -1..=1 {
                for iz in -1..=1 {
                    arrows.push(json!({
                        "pos": [ix as f64 * 1.4, iy as f64 * 1.4, iz as f64 * 1.4],
                        "dir": [0.0, 0.0, if bz >= 0.0 { 1.0 } else { -1.0 }],
                        "mag": r2(bz.abs().max(0.2)),
                    }));
                }
            }
        }
        let qm = safe_div(q, m, 1.0);
        let mut st = [0.0_f64, 0.0, -1.6, vp, 0.0, vz];
        let dt = 0.035;
        for _ in 0..160 {
            trajectory.push([r2(st[0]), r2(st[1]), r2(st[2])]);
            let deriv = |s: [f64; 6]| -> [f64; 6] {
                [s[3], s[4], s[5], qm * s[4] * bz, -qm * s[3] * bz, 0.0]
            };
            let k1 = deriv(st);
            let mut s2 = [0.0; 6];
            for i in 0..6 { s2[i] = st[i] + 0.5 * dt * k1[i]; }
            let k2 = deriv(s2);
            let mut s3 = [0.0; 6];
            for i in 0..6 { s3[i] = st[i] + 0.5 * dt * k2[i]; }
            let k3 = deriv(s3);
            let mut s4 = [0.0; 6];
            for i in 0..6 { s4[i] = st[i] + dt * k3[i]; }
            let k4 = deriv(s4);
            for i in 0..6 {
                st[i] = clamp_f(st[i] + (dt / 6.0) * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]), -6.0, 6.0);
            }
        }
    } else if req.mode == "coulomb" {
        // Electric dipole (+q at -1.1, -q at +1.1)
        for ix in -2..=2 {
            for iy in -1..=1 {
                for iz in -1..=1 {
                    let px = ix as f64 * 0.95;
                    let py = iy as f64 * 1.05;
                    let pz = iz as f64 * 1.05;
                    let r1_sq = ((px + 1.1).powi(2) + py * py + pz * pz).max(0.25);
                    let r2_sq = ((px - 1.1).powi(2) + py * py + pz * pz).max(0.25);
                    let r1 = r1_sq.sqrt();
                    let r2_v = r2_sq.sqrt();
                    let ex = q * ((px + 1.1) / (r1_sq * r1) - (px - 1.1) / (r2_sq * r2_v));
                    let ey = q * (py / (r1_sq * r1) - py / (r2_sq * r2_v));
                    let ez = q * (pz / (r1_sq * r1) - pz / (r2_sq * r2_v));
                    let mag = (ex * ex + ey * ey + ez * ez).sqrt();
                    if mag > 1e-4 {
                        arrows.push(json!({
                            "pos": [r2(px), r2(py), r2(pz)],
                            "dir": [r2(ex / mag), r2(ey / mag), r2(ez / mag)],
                            "mag": r2(mag.min(5.0)),
                        }));
                    }
                }
            }
        }
    } else {
        // Biot-Savart magnetic field around current loop in XY plane
        for ix in -1..=1 {
            for iy in -1..=1 {
                for iz in -2..=2 {
                    let px = ix as f64 * 0.9;
                    let py = iy as f64 * 0.9;
                    let pz = iz as f64 * 0.85;
                    let mut bx = 0.0;
                    let mut by = 0.0;
                    let mut bz_acc = 0.0;
                    let segs = 24usize;
                    let dtheta = 2.0 * PI / (segs as f64);
                    for s_i in 0..segs {
                        let th = (s_i as f64) * dtheta;
                        let lx = loop_r * th.cos();
                        let ly = loop_r * th.sin();
                        let dlx = -loop_r * th.sin() * dtheta;
                        let dly = loop_r * th.cos() * dtheta;
                        let rx = px - lx;
                        let ry = py - ly;
                        let rz = pz;
                        let r3 = (rx * rx + ry * ry + rz * rz + 0.12).powf(1.5);
                        bx += current * (dly * rz) / r3;
                        by += current * (-dlx * rz) / r3;
                        bz_acc += current * (dlx * ry - dly * rx) / r3;
                    }
                    let mag = (bx * bx + by * by + bz_acc * bz_acc).sqrt();
                    if mag > 1e-4 {
                        arrows.push(json!({
                            "pos": [r2(px), r2(py), r2(pz)],
                            "dir": [r2(bx / mag), r2(by / mag), r2(bz_acc / mag)],
                            "mag": r2(mag.min(10.0)),
                        }));
                    }
                }
            }
        }
    }

    let cyclotron_r = safe_div(m * vp.abs(), (q * bz).abs(), 0.0);
    json!({
        "arrows": arrows,
        "trajectory": trajectory,
        "cyclotronRadius": r2(cyclotron_r),
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_earth_texture_bohr_detail_unit_circle_and_em_lattice() {
        let tex = geo_earth_texture_rgba_impl(128, 64);
        assert_eq!(tex.len(), 128 * 64 * 4);
        let mon = geo_monsoon_terrain_frame_json_impl(&json!({ "peak_m": 2000.0, "sea_temp_c": 28.0 }).to_string());
        assert!(!mon.contains("NaN"));

        let carbon: Value = serde_json::from_str(&chem_periodic_element_detail_json_impl(6)).unwrap();
        assert_eq!(carbon["shells"], json!([2, 4]));
        assert!(carbon["bohrSvg"].as_str().unwrap().starts_with("<svg"));

        let uc = math_unit_circle_svg_impl(45.0, false);
        assert!(uc.starts_with("<svg"));

        let em: Value = serde_json::from_str(&em_field_3d_lattice_json_impl(&json!({ "mode": "lorentz_3d" }).to_string())).unwrap();
        assert_eq!(em["trajectory"].as_array().unwrap().len(), 160);
    }
}
