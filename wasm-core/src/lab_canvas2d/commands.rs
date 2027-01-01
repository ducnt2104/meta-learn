//! Shared Canvas2D Command Stream (`Scene2D` / `DrawCmd`) and Procedural Animated Theme Backdrop Compiler.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::f64::consts::TAU;

#[inline]
pub fn fin(v: f64, fallback: f64) -> f64 {
    if v.is_finite() {
        v
    } else {
        fallback
    }
}

#[inline]
pub fn clamp_f(v: f64, lo: f64, hi: f64) -> f64 {
    let f = fin(v, lo);
    if f < lo {
        lo
    } else if f > hi {
        hi
    } else {
        f
    }
}

#[inline]
pub fn safe_div(a: f64, b: f64, fallback: f64) -> f64 {
    if !a.is_finite() || !b.is_finite() || b.abs() < 1e-12 {
        fallback
    } else {
        let q = a / b;
        if q.is_finite() {
            q
        } else {
            fallback
        }
    }
}

#[inline]
pub fn safe_mod(a: f64, m: f64, fallback: f64) -> f64 {
    if !a.is_finite() || !m.is_finite() || m.abs() < 1e-12 {
        return fallback;
    }
    let r = ((a % m) + m) % m;
    if r.is_finite() {
        r
    } else {
        fallback
    }
}

#[inline]
pub fn r2(v: f64) -> f64 {
    let f = fin(v, 0.0);
    (f * 100.0).round() / 100.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum DrawCmd {
    Clear {
        fill: String,
    },
    Rect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        fill: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    StrokeRect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        stroke: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        dash: Option<Vec<f64>>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    RoundRect {
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        r: f64,
        #[serde(skip_serializing_if = "Option::is_none")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Line {
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        stroke: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        dash: Option<Vec<f64>>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Polyline {
        pts: Vec<[f64; 2]>,
        #[serde(skip_serializing_if = "Option::is_none")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        close: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        dash: Option<Vec<f64>>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Circle {
        x: f64,
        y: f64,
        r: f64,
        #[serde(skip_serializing_if = "Option::is_none")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Arc {
        x: f64,
        y: f64,
        r: f64,
        start: f64,
        end: f64,
        #[serde(skip_serializing_if = "Option::is_none")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Ellipse {
        x: f64,
        y: f64,
        rx: f64,
        ry: f64,
        #[serde(skip_serializing_if = "Option::is_none")]
        rot: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        fill: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        stroke: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Arrow {
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        color: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        line_w: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        dashed: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none")]
        label: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    Text {
        x: f64,
        y: f64,
        text: String,
        fill: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        font: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        align: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        baseline: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    LinearGradPoly {
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        stops: Vec<(f64, String)>,
        pts: Vec<[f64; 2]>,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
    RadialGradCircle {
        x0: f64,
        y0: f64,
        r0: f64,
        x1: f64,
        y1: f64,
        r1: f64,
        stops: Vec<(f64, String)>,
        x: f64,
        y: f64,
        r: f64,
        #[serde(skip_serializing_if = "Option::is_none")]
        alpha: Option<f64>,
    },
}

#[derive(Debug, Clone, Serialize)]
pub struct Scene2D {
    pub width: f64,
    pub height: f64,
    pub cmds: Vec<DrawCmd>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hud: Option<Value>,
}

impl Scene2D {
    pub fn new(width: f64, height: f64) -> Self {
        Self {
            width: fin(width, 640.0).max(1.0),
            height: fin(height, 360.0).max(1.0),
            cmds: Vec::with_capacity(64),
            hud: None,
        }
    }

    pub fn clear(&mut self, fill: impl Into<String>) {
        self.cmds.push(DrawCmd::Clear { fill: fill.into() });
    }

    pub fn rect(&mut self, x: f64, y: f64, w: f64, h: f64, fill: impl Into<String>) {
        self.cmds.push(DrawCmd::Rect {
            x: r2(x),
            y: r2(y),
            w: r2(w),
            h: r2(h),
            fill: fill.into(),
            alpha: None,
        });
    }

    pub fn rect_a(&mut self, x: f64, y: f64, w: f64, h: f64, fill: impl Into<String>, alpha: f64) {
        self.cmds.push(DrawCmd::Rect {
            x: r2(x),
            y: r2(y),
            w: r2(w),
            h: r2(h),
            fill: fill.into(),
            alpha: Some(clamp_f(alpha, 0.0, 1.0)),
        });
    }

    pub fn stroke_rect(
        &mut self,
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        stroke: impl Into<String>,
        line_w: f64,
    ) {
        self.cmds.push(DrawCmd::StrokeRect {
            x: r2(x),
            y: r2(y),
            w: r2(w),
            h: r2(h),
            stroke: stroke.into(),
            line_w: Some(r2(line_w)),
            dash: None,
            alpha: None,
        });
    }

    #[allow(clippy::too_many_arguments)]
    pub fn round_rect(
        &mut self,
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        r: f64,
        fill: Option<&str>,
        stroke: Option<&str>,
        line_w: f64,
    ) {
        self.cmds.push(DrawCmd::RoundRect {
            x: r2(x),
            y: r2(y),
            w: r2(w),
            h: r2(h),
            r: r2(r),
            fill: fill.map(|s| s.to_string()),
            stroke: stroke.map(|s| s.to_string()),
            line_w: Some(r2(line_w)),
            alpha: None,
        });
    }

    pub fn line(
        &mut self,
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        stroke: impl Into<String>,
        line_w: f64,
    ) {
        self.cmds.push(DrawCmd::Line {
            x1: r2(x1),
            y1: r2(y1),
            x2: r2(x2),
            y2: r2(y2),
            stroke: stroke.into(),
            line_w: Some(r2(line_w)),
            dash: None,
            alpha: None,
        });
    }

    #[allow(clippy::too_many_arguments)]
    pub fn dashed_line(
        &mut self,
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        stroke: impl Into<String>,
        line_w: f64,
        dash: Vec<f64>,
    ) {
        self.cmds.push(DrawCmd::Line {
            x1: r2(x1),
            y1: r2(y1),
            x2: r2(x2),
            y2: r2(y2),
            stroke: stroke.into(),
            line_w: Some(r2(line_w)),
            dash: Some(dash),
            alpha: None,
        });
    }

    pub fn polyline(
        &mut self,
        pts: Vec<[f64; 2]>,
        stroke: Option<&str>,
        line_w: f64,
        close: bool,
        fill: Option<&str>,
    ) {
        if pts.len() < 2 {
            return;
        }
        let rounded = pts.into_iter().map(|[x, y]| [r2(x), r2(y)]).collect();
        self.cmds.push(DrawCmd::Polyline {
            pts: rounded,
            stroke: stroke.map(|s| s.to_string()),
            line_w: Some(r2(line_w)),
            close: if close { Some(true) } else { None },
            fill: fill.map(|s| s.to_string()),
            dash: None,
            alpha: None,
        });
    }

    pub fn circle(
        &mut self,
        x: f64,
        y: f64,
        r: f64,
        fill: Option<&str>,
        stroke: Option<&str>,
        line_w: f64,
    ) {
        self.cmds.push(DrawCmd::Circle {
            x: r2(x),
            y: r2(y),
            r: r2(r.max(0.2)),
            fill: fill.map(|s| s.to_string()),
            stroke: stroke.map(|s| s.to_string()),
            line_w: if stroke.is_some() { Some(r2(line_w)) } else { None },
            alpha: None,
        });
    }

    #[allow(clippy::too_many_arguments)]
    pub fn arrow(
        &mut self,
        x1: f64,
        y1: f64,
        x2: f64,
        y2: f64,
        color: impl Into<String>,
        line_w: f64,
        dashed: bool,
        label: Option<String>,
    ) {
        self.cmds.push(DrawCmd::Arrow {
            x1: r2(x1),
            y1: r2(y1),
            x2: r2(x2),
            y2: r2(y2),
            color: color.into(),
            line_w: Some(r2(line_w)),
            dashed: if dashed { Some(true) } else { None },
            label,
            alpha: None,
        });
    }

    pub fn text(
        &mut self,
        x: f64,
        y: f64,
        text: impl Into<String>,
        fill: impl Into<String>,
        font: Option<&str>,
        align: Option<&str>,
    ) {
        self.cmds.push(DrawCmd::Text {
            x: r2(x),
            y: r2(y),
            text: text.into(),
            fill: fill.into(),
            font: font.map(|s| s.to_string()),
            align: align.map(|s| s.to_string()),
            baseline: None,
            alpha: None,
        });
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| r#"{"width":640,"height":360,"cmds":[]}"#.to_string())
    }
}

/// Deterministic hash-based pseudo-random float in `[0.0, 1.0)` for stateless backdrop animation.
#[inline]
fn hash_u32_f64(mut x: u32) -> f64 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    (x as f64) / (u32::MAX as f64 + 1.0)
}

#[derive(Debug, Deserialize)]
struct BackdropReq {
    mode: String,
    palette: Vec<String>,
    width: f64,
    height: f64,
    time: f64,
    density: Option<f64>,
    speed: Option<f64>,
    opacity: Option<f64>,
    intensity: Option<String>,
}

/// Compiles a deterministic Canvas2D frame for `AnimatedThemeCanvas.tsx` across all 10 backdrop modes.
pub fn animated_backdrop_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<BackdropReq>(req_json) else {
        return Scene2D::new(800.0, 600.0).to_json();
    };
    let w = clamp_f(req.width, 64.0, 4096.0);
    let h = clamp_f(req.height, 64.0, 4096.0);
    let speed = clamp_f(req.speed.unwrap_or(1.0), 0.1, 4.0);
    let density = clamp_f(req.density.unwrap_or(0.8), 0.1, 2.0);
    let intensity = req.intensity.as_deref().unwrap_or("normal");
    let scale_mult = match intensity {
        "low" => 0.45,
        "max" => 1.15,
        _ => 0.8,
    };
    let base_opacity = clamp_f(
        req.opacity.unwrap_or(0.45) * if intensity == "low" { 0.65 } else { 1.0 },
        0.05,
        0.65,
    );
    let t = fin(req.time, 0.0) * speed;

    let c0 = req
        .palette
        .first()
        .cloned()
        .unwrap_or_else(|| "#6366f1".to_string());
    let c1 = req
        .palette
        .get(1)
        .cloned()
        .unwrap_or_else(|| "#22d3ee".to_string());
    let c2 = req
        .palette
        .get(2)
        .cloned()
        .unwrap_or_else(|| "#f472b6".to_string());
    let pal = [&c0, &c1, &c2];

    let mut scene = Scene2D::new(w, h);
    let count = ((42.0 * density * scale_mult).round() as usize).clamp(14, 96);

    match req.mode.as_str() {
        "aurora" | "prism" => {
            for band in 0..3usize {
                let bf = band as f64;
                let base_y = h * (0.18 + bf * 0.14);
                let mut pts = Vec::with_capacity(28);
                let step = (w / 18.0).max(48.0);
                let mut x = 0.0;
                while x <= w + step {
                    let cx = x.min(w);
                    let wave = (cx * 0.0035 + t * (1.0 + bf * 0.25) + bf).sin() * 38.0
                        + (cx * 0.007 - t * 0.7).cos() * 18.0;
                    pts.push([r2(cx), r2(base_y + wave)]);
                    if cx >= w {
                        break;
                    }
                    x += step;
                }
                pts.push([r2(w), r2(base_y + 130.0)]);
                pts.push([0.0, r2(base_y + 130.0)]);
                let s0 = pal[band % 3].clone();
                let s1 = pal[(band + 1) % 3].clone();
                scene.cmds.push(DrawCmd::LinearGradPoly {
                    x1: 0.0,
                    y1: r2(h * 0.1),
                    x2: r2(w),
                    y2: r2(h * 0.65),
                    stops: vec![(0.0, s0), (0.5, s1), (1.0, "rgba(0,0,0,0)".to_string())],
                    pts,
                    alpha: Some(r2(base_opacity)),
                });
            }
        }
        "synthgrid" => {
            let horizon = h * 0.58;
            scene.cmds.push(DrawCmd::RadialGradCircle {
                x0: r2(w * 0.5),
                y0: r2(horizon),
                r0: 10.0,
                x1: r2(w * 0.5),
                y1: r2(horizon),
                r1: r2(w * 0.45),
                stops: vec![
                    (0.0, c1.clone()),
                    (0.5, c0.clone()),
                    (1.0, "rgba(0,0,0,0)".to_string()),
                ],
                x: r2(w * 0.5),
                y: r2(horizon),
                r: r2(w * 0.45),
                alpha: Some(r2(base_opacity * 0.8)),
            });

            let spacing = 48.0;
            let offset = safe_mod(t * 32.0, spacing, 0.0);
            for i in 0..12 {
                let frac = ((i as f64) * spacing + offset) / (12.0 * spacing);
                let y = horizon + frac.powf(1.6) * (h - horizon);
                scene.cmds.push(DrawCmd::Line {
                    x1: 0.0,
                    y1: r2(y),
                    x2: r2(w),
                    y2: r2(y),
                    stroke: c0.clone(),
                    line_w: Some(1.0),
                    dash: None,
                    alpha: Some(r2(base_opacity)),
                });
            }
            for k in -8..=8 {
                let kf = k as f64;
                scene.cmds.push(DrawCmd::Line {
                    x1: r2(w * 0.5 + kf * 24.0),
                    y1: r2(horizon),
                    x2: r2(w * 0.5 + kf * 145.0),
                    y2: r2(h),
                    stroke: c0.clone(),
                    line_w: Some(1.0),
                    dash: None,
                    alpha: Some(r2(base_opacity)),
                });
            }
        }
        "nebula" | "starfield" | "meteors" => {
            if req.mode == "nebula" {
                let gx = w * (0.28 + (t * 0.25).sin() * 0.05);
                let gy = h * 0.32;
                let gr = w.max(h) * 0.42;
                scene.cmds.push(DrawCmd::RadialGradCircle {
                    x0: r2(gx),
                    y0: r2(gy),
                    r0: 20.0,
                    x1: r2(gx),
                    y1: r2(gy),
                    r1: r2(gr),
                    stops: vec![
                        (0.0, c0.clone()),
                        (0.55, c1.clone()),
                        (1.0, "rgba(0,0,0,0)".to_string()),
                    ],
                    x: r2(gx),
                    y: r2(gy),
                    r: r2(gr),
                    alpha: Some(r2(base_opacity * 0.85)),
                });
            }

            for i in 0..count {
                let seed = (i as u32).wrapping_mul(1_664_525).wrapping_add(1013904223);
                let px = hash_u32_f64(seed) * w;
                let py = hash_u32_f64(seed.wrapping_add(7)) * h;
                let size = 1.8 + hash_u32_f64(seed.wrapping_add(13)) * 4.0;
                let phase = hash_u32_f64(seed.wrapping_add(29)) * TAU + t * 2.1;
                let alpha = base_opacity * (0.35 + 0.65 * (0.5 + 0.5 * phase.sin()));
                scene.cmds.push(DrawCmd::Circle {
                    x: r2(px),
                    y: r2(py),
                    r: r2(size * 0.55),
                    fill: Some(pal[i % 3].clone()),
                    stroke: None,
                    line_w: None,
                    alpha: Some(r2(alpha)),
                });
            }

            // Periodic diagonal meteor streak
            let cycle = safe_mod(t * 0.45, 4.0, 0.0);
            if cycle < 0.75 {
                let u = cycle / 0.75;
                let mx = w * (0.85 - 0.38 * u);
                let my = h * (0.08 + 0.24 * u);
                scene.cmds.push(DrawCmd::Line {
                    x1: r2(mx),
                    y1: r2(my),
                    x2: r2(mx + 46.0),
                    y2: r2(my - 22.0),
                    stroke: c2.clone(),
                    line_w: Some(2.0),
                    dash: None,
                    alpha: Some(r2(base_opacity * (1.0 - u))),
                });
            }
        }
        "bubbles" => {
            for i in 0..count {
                let seed = (i as u32).wrapping_mul(2_246_822_519).wrapping_add(17);
                let bx0 = hash_u32_f64(seed) * w;
                let by0 = hash_u32_f64(seed.wrapping_add(5)) * h;
                let vy = 16.0 + hash_u32_f64(seed.wrapping_add(11)) * 34.0;
                let phase = hash_u32_f64(seed.wrapping_add(19)) * TAU;
                let size = (2.0 + hash_u32_f64(seed.wrapping_add(23)) * 3.8) * 4.2;
                let py = safe_mod(by0 - t * vy, h + 60.0, 0.0) - 30.0;
                let px = bx0 + (t + phase).sin() * 14.0;
                scene.cmds.push(DrawCmd::RadialGradCircle {
                    x0: r2(px - size * 0.3),
                    y0: r2(py - size * 0.3),
                    r0: 1.0,
                    x1: r2(px),
                    y1: r2(py),
                    r1: r2(size),
                    stops: vec![
                        (0.0, "#FFFFFF".to_string()),
                        (0.45, pal[i % 3].clone()),
                        (1.0, "rgba(0,0,0,0)".to_string()),
                    ],
                    x: r2(px),
                    y: r2(py),
                    r: r2(size),
                    alpha: Some(r2(base_opacity)),
                });
            }
        }
        "sakura" => {
            for i in 0..count {
                let seed = (i as u32).wrapping_mul(2_654_435_761).wrapping_add(31);
                let x0 = hash_u32_f64(seed) * w;
                let y0 = hash_u32_f64(seed.wrapping_add(9)) * h;
                let vx = (hash_u32_f64(seed.wrapping_add(15)) - 0.35) * 28.0;
                let vy = 18.0 + hash_u32_f64(seed.wrapping_add(21)) * 32.0;
                let size = 2.0 + hash_u32_f64(seed.wrapping_add(27)) * 3.8;
                let phase = hash_u32_f64(seed.wrapping_add(33)) * TAU + t * 1.4;
                let px = safe_mod(x0 + t * vx + phase.sin() * 22.0, w + 32.0, 0.0) - 16.0;
                let py = safe_mod(y0 + t * vy, h + 32.0, 0.0) - 16.0;
                let rot = phase * 0.8;
                scene.cmds.push(DrawCmd::Ellipse {
                    x: r2(px),
                    y: r2(py),
                    rx: r2(size * 1.35),
                    ry: r2(size * 0.72),
                    rot: Some(r2(rot)),
                    fill: Some(pal[i % 3].clone()),
                    stroke: None,
                    line_w: None,
                    alpha: Some(r2(base_opacity)),
                });
            }
        }
        _ => {
            let rise = req.mode == "embers" || req.mode == "fireflies";
            let r_scale = if req.mode == "fireflies" { 0.9 } else { 0.75 };
            for i in 0..count {
                let seed = (i as u32).wrapping_mul(1_103_515_245).wrapping_add(12345);
                let x0 = hash_u32_f64(seed) * w;
                let y0 = hash_u32_f64(seed.wrapping_add(3)) * h;
                let vx = (hash_u32_f64(seed.wrapping_add(7)) - 0.5) * 20.0;
                let vy = 16.0 + hash_u32_f64(seed.wrapping_add(11)) * 34.0;
                let size = 1.8 + hash_u32_f64(seed.wrapping_add(17)) * 4.0;
                let phase = hash_u32_f64(seed.wrapping_add(23)) * TAU + t * 1.7;
                let px = safe_mod(x0 + t * vx + phase.sin() * 18.0, w + 28.0, 0.0) - 14.0;
                let py = if rise {
                    safe_mod(y0 - t * vy * 0.65, h + 28.0, 0.0) - 14.0
                } else {
                    safe_mod(y0 + t * vy * 0.85, h + 28.0, 0.0) - 14.0
                };
                scene.cmds.push(DrawCmd::Circle {
                    x: r2(px),
                    y: r2(py),
                    r: r2(size * r_scale),
                    fill: Some(pal[i % 3].clone()),
                    stroke: None,
                    line_w: None,
                    alpha: Some(r2(base_opacity)),
                });
            }
        }
    }

    scene.hud = Some(json!({ "count": count, "mode": req.mode }));
    scene.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiles_all_animated_backdrop_modes_without_nan() {
        for mode in [
            "aurora",
            "prism",
            "synthgrid",
            "nebula",
            "starfield",
            "meteors",
            "bubbles",
            "sakura",
            "embers",
            "fireflies",
        ] {
            let req = json!({
                "mode": mode,
                "palette": ["#6366f1", "#22d3ee", "#f472b6"],
                "width": 1280.0,
                "height": 720.0,
                "time": 1.25,
                "density": 0.8,
                "speed": 1.0,
                "opacity": 0.42,
                "intensity": "normal"
            });
            let out = animated_backdrop_frame_json_impl(&req.to_string());
            let parsed: Value = serde_json::from_str(&out).unwrap();
            assert!(!parsed["cmds"].as_array().unwrap().is_empty());
            assert!(!out.contains("NaN"));
        }
    }
}
