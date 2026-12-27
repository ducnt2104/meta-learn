//! Wave 5 3D Geometry, Cross-Section, Solid Wireframe, Molecular Isomer/Benzene & Solar Orbit Builders.
//!
//! Offloads deterministic 3D coordinate math (tilted plane-edge intersection, DNA double-helix rungs,
//! 8-planet orbital loops, solid wireframe edges, VSEPR angle arcs, benzene ring coordinates,
//! and cis/trans 2-butene stereoisomers) into Rust WASM so React Three Fiber components stay pure meshes.

use crate::lab_canvas2d::commands::{clamp_f, fin, safe_div};
use serde::Deserialize;
use serde_json::{json, Value};
use std::f64::consts::PI;

fn intersect_segment_tilted(
    p0: [f64; 3],
    p1: [f64; 3],
    y_plane: f64,
    slope_x: f64,
) -> [f64; 3] {
    let f0 = p0[1] - (y_plane + slope_x * p0[0]);
    let f1 = p1[1] - (y_plane + slope_x * p1[0]);
    let denom = f0 - f1;
    let t = if denom.abs() < 1e-5 {
        0.5
    } else {
        clamp_f(safe_div(f0, denom, 0.5), 0.02, 0.98)
    };
    [
        p0[0] + (p1[0] - p0[0]) * t,
        p0[1] + (p1[1] - p0[1]) * t,
        p0[2] + (p1[2] - p0[2]) * t,
    ]
}

/// Computes complete 3D scene geometry for `ThreeDLabViewer.tsx`:
/// `pyramid` | `prism` | `sphere` | `dna` | `cell` | `solar`.
pub fn lab_3d_viewer_scene_json_impl(
    model_kind: &str,
    cut_height: f64,
    cut_tilt_deg: f64,
) -> String {
    let ch = clamp_f(fin(cut_height, 0.5), 0.05, 0.95);
    let tilt = clamp_f(fin(cut_tilt_deg, 0.0), -35.0, 35.0);
    let slope_x = clamp_f((tilt * PI / 180.0).tan(), -10.0, 10.0);

    match model_kind {
        "pyramid" => {
            let s = [0.0, 1.55, 0.0];
            let a = [-1.45, -1.05, -1.45];
            let b = [1.45, -1.05, -1.45];
            let c = [1.45, -1.05, 1.45];
            let d = [-1.45, -1.05, 1.45];
            let y_plane = -1.05 + ch * 2.4;
            let m = intersect_segment_tilted(a, s, y_plane, slope_x);
            let n = intersect_segment_tilted(b, s, y_plane, slope_x);
            let p = intersect_segment_tilted(c, s, y_plane, slope_x);
            let q = intersect_segment_tilted(d, s, y_plane, slope_x);
            json!({
                "kind": "pyramid",
                "S": s, "A": a, "B": b, "C": c, "D": d,
                "yPlane": y_plane,
                "planeRotZ": slope_x.atan(),
                "cutPoly": [m, n, p, q],
                "cutLoop": [m, n, p, q, m],
                "labels": [
                    {"p": s, "lbl": "S"},
                    {"p": a, "lbl": "A"},
                    {"p": b, "lbl": "B"},
                    {"p": c, "lbl": "C"},
                    {"p": d, "lbl": "D"}
                ]
            })
            .to_string()
        }
        "prism" => {
            let r = 1.45;
            let a = [r * (PI / 2.0).cos(), -1.15, r * (PI / 2.0).sin()];
            let b = [
                r * (PI / 2.0 + 2.0 * PI / 3.0).cos(),
                -1.15,
                r * (PI / 2.0 + 2.0 * PI / 3.0).sin(),
            ];
            let c = [
                r * (PI / 2.0 + 4.0 * PI / 3.0).cos(),
                -1.15,
                r * (PI / 2.0 + 4.0 * PI / 3.0).sin(),
            ];
            let a1 = [a[0], 1.25, a[2]];
            let b1 = [b[0], 1.25, b[2]];
            let c1 = [c[0], 1.25, c[2]];
            let y_plane = -1.15 + ch * 2.4;
            let m = intersect_segment_tilted(a, a1, y_plane, slope_x);
            let n = intersect_segment_tilted(b, b1, y_plane, slope_x);
            let p = intersect_segment_tilted(c, c1, y_plane, slope_x);
            json!({
                "kind": "prism",
                "A": a, "B": b, "C": c, "A1": a1, "B1": b1, "C1": c1,
                "yPlane": y_plane,
                "planeRotZ": slope_x.atan(),
                "cutPoly": [m, n, p],
                "cutLoop": [m, n, p, m],
                "labels": [
                    {"p": a, "lbl": "A"}, {"p": b, "lbl": "B"}, {"p": c, "lbl": "C"},
                    {"p": a1, "lbl": "A'"}, {"p": b1, "lbl": "B'"}, {"p": c1, "lbl": "C'"}
                ]
            })
            .to_string()
        }
        "sphere" => {
            let r_sphere = 1.6_f64;
            let h = (ch - 0.5) * 2.0 * (r_sphere * 0.92);
            let r_cut = (r_sphere * r_sphere - h * h).max(0.02).sqrt();
            let ring: Vec<[f64; 3]> = (0..=48)
                .map(|i| {
                    let a = (i as f64 / 48.0) * 2.0 * PI;
                    [r_cut * a.cos(), h, r_cut * a.sin()]
                })
                .collect();
            json!({
                "kind": "sphere",
                "R": r_sphere,
                "h": h,
                "rCut": r_cut,
                "ringPts": ring,
            })
            .to_string()
        }
        "dna" => {
            let rungs = 18usize;
            let mut strand_a = Vec::with_capacity(rungs);
            let mut strand_b = Vec::with_capacity(rungs);
            let mut pairs = Vec::with_capacity(rungs);
            for i in 0..rungs {
                let y = (i as f64 - (rungs as f64 - 1.0) * 0.5) * 0.26;
                let theta = i as f64 * 0.56;
                let r = 0.85;
                let p1 = [r * theta.cos(), y, r * theta.sin()];
                let p2 = [r * (theta + PI).cos(), y, r * (theta + PI).sin()];
                strand_a.push(p1);
                strand_b.push(p2);
                pairs.push(json!({
                    "p1": p1,
                    "p2": p2,
                    "mid": [0.0, y, 0.0],
                    "type": if i % 2 == 0 { "AT" } else { "GC" },
                }));
            }
            json!({
                "kind": "dna",
                "strandA": strand_a,
                "strandB": strand_b,
                "pairs": pairs,
            })
            .to_string()
        }
        "cell" => json!({
            "kind": "cell",
            "mitos": [
                { "pos": [0.95, 0.35, 0.55], "rot": [0.5, 0.4, 0.8] },
                { "pos": [-0.9, -0.45, 0.6], "rot": [-0.4, 0.7, 0.2] },
                { "pos": [0.65, -0.75, -0.65], "rot": [0.8, -0.3, 0.4] },
                { "pos": [-0.75, 0.75, -0.55], "rot": [0.2, 0.6, -0.6] }
            ]
        })
        .to_string(),
        _ => {
            // solar
            let planets = [
                ("Thủy", 1.05, 0.10, 2.30, "#94a3b8", false),
                ("Kim", 1.45, 0.14, 1.75, "#fbbf24", false),
                ("Trái Đất", 1.90, 0.16, 1.35, "#38bdf8", false),
                ("Hỏa", 2.32, 0.13, 1.05, "#ef4444", false),
                ("Mộc", 2.90, 0.28, 0.68, "#d97706", false),
                ("Thổ", 3.55, 0.23, 0.50, "#eab308", true),
                ("Thiên Vương", 4.10, 0.17, 0.36, "#22d3ee", false),
                ("Hải Vương", 4.60, 0.17, 0.28, "#6366f1", false),
            ];
            let orbits: Vec<Vec<[f64; 3]>> = planets
                .iter()
                .map(|&(_, dist, _, _, _, _)| {
                    (0..=64)
                        .map(|i| {
                            let a = (i as f64 / 64.0) * 2.0 * PI;
                            [a.cos() * dist, 0.0, a.sin() * dist]
                        })
                        .collect()
                })
                .collect();
            let plist: Vec<Value> = planets
                .iter()
                .map(|&(name, dist, r, speed, color, ring)| {
                    json!({
                        "name": name, "dist": dist, "r": r, "speed": speed, "color": color, "ring": ring
                    })
                })
                .collect();
            json!({
                "kind": "solar",
                "planets": plist,
                "orbits": orbits,
            })
            .to_string()
        }
    }
}

/// Computes wireframe edges and vertex labels for `MathSolidGeometry3DEngine.tsx`.
pub fn lab_solid_wireframe_edges_json_impl(
    solid: &str,
    radius: f64,
    height: f64,
    size: f64,
    sides: u32,
) -> String {
    let r = clamp_f(fin(radius, 1.5), 0.2, 20.0);
    let h = clamp_f(fin(height, 2.4), 0.2, 20.0);
    let sz = clamp_f(fin(size, 2.2), 0.2, 20.0);
    let n_sides = sides.clamp(3, 12) as usize;

    let mut edges: Vec<[[f64; 3]; 2]> = Vec::new();
    let mut labels: Vec<Value> = Vec::new();

    match solid {
        "cube" => {
            let hh = sz * 0.5;
            let v: [[f64; 3]; 8] = [
                [-hh, -hh, -hh],
                [hh, -hh, -hh],
                [hh, -hh, hh],
                [-hh, -hh, hh],
                [-hh, hh, -hh],
                [hh, hh, -hh],
                [hh, hh, hh],
                [-hh, hh, hh],
            ];
            let pairs = [
                (0, 1), (1, 2), (2, 3), (3, 0),
                (4, 5), (5, 6), (6, 7), (7, 4),
                (0, 4), (1, 5), (2, 6), (3, 7),
            ];
            for (a, b) in pairs {
                edges.push([v[a], v[b]]);
            }
            for (i, lbl) in ["A", "B", "C", "D", "A'", "B'", "C'", "D'"].iter().enumerate() {
                labels.push(json!({ "p": v[i], "text": lbl }));
            }
        }
        "pyramid" => {
            let hh = h * 0.5;
            let mut base = Vec::with_capacity(n_sides);
            for i in 0..n_sides {
                let a = (2.0 * PI * i as f64) / (n_sides as f64) + PI / (n_sides as f64);
                base.push([r * a.cos(), -hh, r * a.sin()]);
            }
            let apex = [0.0, hh, 0.0];
            for i in 0..n_sides {
                edges.push([base[i], base[(i + 1) % n_sides]]);
                edges.push([base[i], apex]);
            }
            labels.push(json!({ "p": apex, "text": "S" }));
            for (i, pt) in base.iter().take(6).enumerate() {
                let ch = (b'A' + i as u8) as char;
                labels.push(json!({ "p": pt, "text": ch.to_string() }));
            }
        }
        "prism" => {
            let hh = h * 0.5;
            let mut bot = Vec::with_capacity(n_sides);
            let mut top = Vec::with_capacity(n_sides);
            for i in 0..n_sides {
                let a = (2.0 * PI * i as f64) / (n_sides as f64);
                bot.push([r * a.cos(), -hh, r * a.sin()]);
                top.push([r * a.cos(), hh, r * a.sin()]);
            }
            for i in 0..n_sides {
                let nxt = (i + 1) % n_sides;
                edges.push([bot[i], bot[nxt]]);
                edges.push([top[i], top[nxt]]);
                edges.push([bot[i], top[i]]);
            }
            for (i, pt) in bot.iter().take(4).enumerate() {
                let ch = (b'A' + i as u8) as char;
                labels.push(json!({ "p": pt, "text": ch.to_string() }));
            }
            for (i, pt) in top.iter().take(4).enumerate() {
                let ch = (b'A' + i as u8) as char;
                labels.push(json!({ "p": pt, "text": format!("{ch}'") }));
            }
        }
        "cone" => {
            labels.push(json!({ "p": [0.0, h * 0.5, 0.0], "text": "S" }));
            labels.push(json!({ "p": [0.0, -h * 0.5, 0.0], "text": "O" }));
        }
        "cylinder" => {
            labels.push(json!({ "p": [0.0, h * 0.5, 0.0], "text": "O'" }));
            labels.push(json!({ "p": [0.0, -h * 0.5, 0.0], "text": "O" }));
        }
        _ => {
            labels.push(json!({ "p": [0.0, 0.0, 0.0], "text": "O" }));
        }
    }

    json!({
        "solidEdges": edges,
        "labelPts": labels,
    })
    .to_string()
}

#[derive(Debug, Deserialize)]
struct AtomPosIn {
    x: f64,
    y: f64,
    z: f64,
}

fn norm3(v: [f64; 3]) -> [f64; 3] {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    if l < 1e-6 {
        [0.0, 1.0, 0.0]
    } else {
        [v[0] / l, v[1] / l, v[2] / l]
    }
}

/// Computes auxiliary 3D geometry for `ChemVsepr3DEngine.tsx`:
/// bond-angle arc points, aromatic benzene ring atoms, and cis/trans 2-butene isomer coordinates.
pub fn lab_vsepr_aux_scene_json_impl(
    atoms_json: &str,
    scale_factor: f64,
    is_trans: bool,
) -> String {
    let atoms: Vec<AtomPosIn> = serde_json::from_str(atoms_json).unwrap_or_default();
    let sf = clamp_f(fin(scale_factor, 1.0), 0.3, 3.0);

    let angle_arc = if atoms.len() >= 3 {
        let v1 = norm3([atoms[1].x, atoms[1].y, atoms[1].z]);
        let v2 = norm3([atoms[2].x, atoms[2].y, atoms[2].z]);
        let r = 0.78 * sf;
        let mut pts = Vec::with_capacity(19);
        for i in 0..=18 {
            let t = i as f64 / 18.0;
            let p = [
                v1[0] + (v2[0] - v1[0]) * t,
                v1[1] + (v2[1] - v1[1]) * t,
                v1[2] + (v2[2] - v1[2]) * t,
            ];
            let n = norm3(p);
            pts.push([n[0] * r, n[1] * r, n[2] * r]);
        }
        let mid = pts[pts.len() / 2];
        json!({ "pts": pts, "mid": mid })
    } else {
        Value::Null
    };

    let mut carbons = Vec::with_capacity(6);
    let mut hydrogens = Vec::with_capacity(6);
    for i in 0..6 {
        let a = (i as f64 * PI) / 3.0;
        carbons.push([a.cos() * 1.38, 0.0, a.sin() * 1.38]);
        hydrogens.push([a.cos() * 2.28, 0.0, a.sin() * 2.28]);
    }

    let isomer = json!({
        "c1": [-0.66, 0.0, 0.0],
        "c2": [0.66, 0.0, 0.0],
        "ch3A": [-1.45, 1.05, 0.0],
        "hA": [-1.25, -0.82, 0.0],
        "ch3B": if is_trans { [1.45, -1.05, 0.0] } else { [1.45, 1.05, 0.0] },
        "hB": if is_trans { [1.25, 0.82, 0.0] } else { [1.25, -0.82, 0.0] },
    });

    json!({
        "angleArc": angle_arc,
        "benzene": { "carbons": carbons, "hydrogens": hydrogens },
        "isomer": isomer,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_3d_viewer_solid_and_vsepr_scenes_without_nan() {
        for kind in ["pyramid", "prism", "sphere", "dna", "cell", "solar"] {
            let s = lab_3d_viewer_scene_json_impl(kind, 0.55, 12.0);
            assert!(!s.contains("NaN"), "NaN found in {kind}");
            let v: Value = serde_json::from_str(&s).unwrap();
            assert_eq!(v["kind"], kind);
        }

        let cube: Value =
            serde_json::from_str(&lab_solid_wireframe_edges_json_impl("cube", 1.5, 2.0, 2.0, 4))
                .unwrap();
        assert_eq!(cube["solidEdges"].as_array().unwrap().len(), 12);

        let aux: Value = serde_json::from_str(&lab_vsepr_aux_scene_json_impl(
            r#"[{"x":0,"y":0,"z":0},{"x":1,"y":0,"z":0},{"x":0,"y":1,"z":0}]"#,
            1.0,
            true,
        ))
        .unwrap();
        assert_eq!(aux["angleArc"]["pts"].as_array().unwrap().len(), 19);
        assert_eq!(aux["benzene"]["carbons"].as_array().unwrap().len(), 6);
        assert_eq!(aux["isomer"]["ch3B"][1], -1.05);
    }
}
