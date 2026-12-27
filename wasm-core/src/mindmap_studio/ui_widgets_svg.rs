//! Rich Scientific & Educational SVG UI Widget Compilers:
//! - Knowledge Radar Polygonal Chart SVG (`radar_chart_svg_impl`)
//! - Post-Exam GDPT 4-Part Section Breakdown SVG (`post_exam_section_svg_impl`)
//! - Virtual Physics Measuring Instruments SVG (`ruler`, `protractor`, `vernier_caliper`, `stopwatch`)
//! - Shop v3 Visual Stage Descriptor & Preview Markup (`v3_shop_stage_style_json_impl`)

use crate::mindmap_studio::mindmap::xml_escape;
use serde::Deserialize;
use serde_json::{json, Value};
use std::f64::consts::PI;

#[inline]
fn fin(v: f64, fallback: f64) -> f64 {
    if v.is_finite() { v } else { fallback }
}

#[derive(Debug, Deserialize)]
struct RadarAxis {
    #[serde(alias = "subject", alias = "name")]
    label: String,
    #[serde(alias = "mastery", alias = "value")]
    score: f64,
    #[serde(default = "def_100")]
    max_score: f64,
}

fn def_100() -> f64 { 100.0 }

/// Compiles a crisp responsive Knowledge Radar SVG with concentric grid rings, axis spokes,
/// filled translucent mastery polygon, and WCAG-clean Vietnamese subject labels.
pub fn radar_chart_svg_impl(axes_json: &str, size: u32, is_dark: bool) -> String {
    let axes: Vec<RadarAxis> = serde_json::from_str(axes_json).unwrap_or_default();
    let sz = size.clamp(180, 640) as f64;
    let cx = sz * 0.5;
    let cy = sz * 0.5;
    let radius = sz * 0.34;

    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let grid = if is_dark { "rgba(148,163,184,0.22)" } else { "rgba(100,116,139,0.22)" };
    let text_col = if is_dark { "#e2e8f0" } else { "#1e293b" };
    let accent = if is_dark { "#818cf8" } else { "#4f46e5" };
    let fill_poly = if is_dark { "rgba(129,140,248,0.28)" } else { "rgba(79,70,229,0.22)" };

    if axes.len() < 3 {
        return format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {sz} {sz}" width="100%" height="{sz}"><rect width="{sz}" height="{sz}" rx="14" fill="{bg}"/><text x="{cx}" y="{cy}" text-anchor="middle" fill="{text_col}" font-size="12" font-family="Inter, system-ui, sans-serif">Cần tối thiểu 3 môn học để vẽ biểu đồ năng lực</text></svg>"##
        );
    }

    let n = axes.len();
    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {sz} {sz}" width="100%" height="100%" role="img" aria-label="Biểu đồ năng lực môn học">"##
    );

    // 4 concentric polygonal rings (25%, 50%, 75%, 100%)
    for ring in 1..=4 {
        let r = radius * (ring as f64) / 4.0;
        let mut pts = String::new();
        for i in 0..n {
            let ang = -PI * 0.5 + (2.0 * PI * (i as f64)) / (n as f64);
            let x = cx + r * ang.cos();
            let y = cy + r * ang.sin();
            if i > 0 { pts.push(' '); }
            pts.push_str(&format!("{x:.1},{y:.1}"));
        }
        svg.push_str(&format!(
            r##"<polygon points="{pts}" fill="none" stroke="{grid}" stroke-width="1"/>"##
        ));
    }

    // Spokes + Data Polygon + Labels
    let mut data_pts = String::new();
    let mut dots = String::new();
    for (i, ax) in axes.iter().enumerate() {
        let ang = -PI * 0.5 + (2.0 * PI * (i as f64)) / (n as f64);
        let sx = cx + radius * ang.cos();
        let sy = cy + radius * ang.sin();
        svg.push_str(&format!(
            r##"<line x1="{cx:.1}" y1="{cy:.1}" x2="{sx:.1}" y2="{sy:.1}" stroke="{grid}" stroke-width="1"/>"##
        ));

        let max_s = fin(ax.max_score, 100.0).max(1.0);
        let frac = (fin(ax.score, 0.0) / max_s).clamp(0.05, 1.0);
        let px = cx + radius * frac * ang.cos();
        let py = cy + radius * frac * ang.sin();
        if i > 0 { data_pts.push(' '); }
        data_pts.push_str(&format!("{px:.1},{py:.1}"));
        dots.push_str(&format!(
            r##"<circle cx="{px:.1}" cy="{py:.1}" r="4.2" fill="{accent}" stroke="{bg}" stroke-width="1.8"/>"##
        ));

        let lx = cx + (radius + 22.0) * ang.cos();
        let ly = cy + (radius + 20.0) * ang.sin() + 4.0;
        let anchor = if ang.cos() > 0.25 {
            "start"
        } else if ang.cos() < -0.25 {
            "end"
        } else {
            "middle"
        };
        let escaped_lbl = xml_escape(&ax.label);
        svg.push_str(&format!(
            r##"<text x="{lx:.1}" y="{ly:.1}" text-anchor="{anchor}" fill="{text_col}" font-size="11" font-weight="600" font-family="Inter, system-ui, sans-serif">{escaped_lbl}</text>"##
        ));
    }

    svg.push_str(&format!(
        r##"<polygon points="{data_pts}" fill="{fill_poly}" stroke="{accent}" stroke-width="2.4" stroke-linejoin="round"/>"##
    ));
    svg.push_str(&dots);
    svg.push_str("</svg>");
    svg
}

#[derive(Debug, Deserialize)]
struct SectionSummaryInput {
    #[serde(default)]
    section: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    correct_count: usize,
    #[serde(default)]
    total_count: usize,
    #[serde(default)]
    awarded_points: f64,
    #[serde(default)]
    max_points: f64,
}

/// Compiles a crisp Post-Exam 4-Section horizontal bar breakdown SVG for `PostExamSectionAnalytics.tsx`.
pub fn post_exam_section_svg_impl(sections_json: &str, is_dark: bool) -> String {
    let sections: Vec<SectionSummaryInput> = serde_json::from_str(sections_json).unwrap_or_default();
    if sections.is_empty() {
        return String::new();
    }
    let w = 620.0;
    let row_h = 46.0;
    let h = 24.0 + (sections.len() as f64) * row_h;
    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let track = if is_dark { "#1e293b" } else { "#e2e8f0" };
    let ink = if is_dark { "#f1f5f9" } else { "#0f172a" };
    let muted = if is_dark { "#94a3b8" } else { "#475569" };
    let bar_colors = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b"];

    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h:.0}" width="100%" height="{h:.0}"><rect width="{w}" height="{h:.0}" rx="12" fill="{bg}"/>"##
    );

    for (idx, sec) in sections.iter().enumerate() {
        let y = 16.0 + (idx as f64) * row_h;
        let lbl = if !sec.label.trim().is_empty() {
            sec.label.trim()
        } else {
            match sec.section.as_str() {
                "PART_I" => "Phần I · Trắc nghiệm 4 chọn 1",
                "PART_II" => "Phần II · Đúng / Sai",
                "PART_III" => "Phần III · Trả lời ngắn",
                "PART_IV" => "Phần IV · Tự luận",
                other => other,
            }
        };
        let max_p = fin(sec.max_points, 0.0);
        let pct = if max_p > 1e-6 {
            (fin(sec.awarded_points, 0.0) / max_p * 100.0).clamp(0.0, 100.0)
        } else if sec.total_count > 0 {
            (sec.correct_count as f64 / sec.total_count as f64 * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        };
        let bar_w = (w - 32.0) * (pct / 100.0);
        let fill = bar_colors[idx % bar_colors.len()];
        let safe_lbl = xml_escape(lbl);
        let stat_txt = format!(
            "{:.2}/{:.2} đ ({:.0}%) · {}/{} câu",
            fin(sec.awarded_points, 0.0),
            max_p,
            pct,
            sec.correct_count,
            sec.total_count
        );

        svg.push_str(&format!(
            r##"<text x="16" y="{:.1}" fill="{ink}" font-size="12" font-weight="600" font-family="Inter, system-ui, sans-serif">{safe_lbl}</text><text x="{:.1}" y="{:.1}" text-anchor="end" fill="{muted}" font-size="11" font-family="ui-monospace, monospace">{stat_txt}</text><rect x="16" y="{:.1}" width="{:.1}" height="10" rx="5" fill="{track}"/><rect x="16" y="{:.1}" width="{:.1}" height="10" rx="5" fill="{fill}"/>"##,
            y + 12.0,
            w - 16.0,
            y + 12.0,
            y + 20.0,
            w - 32.0,
            y + 20.0,
            bar_w.max(if pct > 0.0 { 4.0 } else { 0.0 }),
        ));
    }

    svg.push_str("</svg>");
    svg
}

/// Compiles precision laboratory measuring instrument SVGs for `VirtualMeasuringTools.tsx`:
/// - `ruler`: 0–20 cm millimeter ruler with movable measurement cursor (`value` in cm)
/// - `protractor`: 0°–180° semicircular protractor with highlighted angle ray (`value` in degrees)
/// - `vernier_caliper`: 0.05 mm Vernier caliper main scale + sliding jaw (`value` in mm)
/// - `stopwatch`: analog + digital stopwatch face (`value` in seconds)
pub fn virtual_measuring_tool_svg_impl(
    tool_kind: &str,
    raw_value: f64,
    raw_secondary: f64,
    is_dark: bool,
) -> String {
    let val = fin(raw_value, 0.0);
    let _sec = fin(raw_secondary, 0.0);
    let bg = if is_dark { "#0f172a" } else { "#f8fafc" };
    let body = if is_dark { "#1e293b" } else { "#fef3c7" };
    let border = if is_dark { "#475569" } else { "#d97706" };
    let ink = if is_dark { "#f1f5f9" } else { "#0f172a" };
    let tick = if is_dark { "#cbd5e1" } else { "#334155" };

    match tool_kind {
        "protractor" => {
            let deg = val.clamp(0.0, 180.0);
            let rad = deg * PI / 180.0;
            let cx = 180.0;
            let cy = 162.0;
            let r = 132.0;
            let rx = cx + r * rad.cos();
            let ry = cy - r * rad.sin();
            let mut svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 190" width="100%" height="190"><rect width="360" height="190" rx="12" fill="{bg}"/><path d="M 48 162 A 132 132 0 0 1 312 162 Z" fill="rgba(56,189,248,0.14)" stroke="{border}" stroke-width="2"/>"##
            );
            for d in (0..=180).step_by(5) {
                let a = (d as f64) * PI / 180.0;
                let inner = if d % 30 == 0 {
                    r - 18.0
                } else if d % 10 == 0 {
                    r - 12.0
                } else {
                    r - 7.0
                };
                svg.push_str(&format!(
                    r##"<line x1="{:.1}" y1="{:.1}" x2="{:.1}" y2="{:.1}" stroke="{tick}" stroke-width="{}"/>"##,
                    cx + inner * a.cos(),
                    cy - inner * a.sin(),
                    cx + r * a.cos(),
                    cy - r * a.sin(),
                    if d % 30 == 0 { "1.8" } else { "1" }
                ));
                if d % 30 == 0 {
                    let tx = cx + (r - 29.0) * a.cos();
                    let ty = cy - (r - 29.0) * a.sin() + 4.0;
                    svg.push_str(&format!(
                        r##"<text x="{tx:.1}" y="{ty:.1}" text-anchor="middle" fill="{ink}" font-size="10" font-family="monospace">{d}°</text>"##
                    ));
                }
            }
            svg.push_str(&format!(
                r##"<line x1="{cx}" y1="{cy}" x2="{rx:.1}" y2="{ry:.1}" stroke="#f43f5e" stroke-width="2.6"/><circle cx="{cx}" cy="{cy}" r="4.5" fill="#f43f5e"/><text x="180" y="182" text-anchor="middle" fill="{ink}" font-size="12" font-weight="700" font-family="monospace">θ = {deg:.1}° ({:.3} rad)</text></svg>"##,
                rad
            ));
            svg
        }
        "vernier_caliper" => {
            let mm = val.clamp(0.0, 50.0);
            let px_per_mm = 7.2;
            let origin_x = 34.0;
            let jaw_x = origin_x + mm * px_per_mm;
            let mut svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 150" width="100%" height="150"><rect width="460" height="150" rx="12" fill="{bg}"/><rect x="24" y="34" width="412" height="36" rx="4" fill="{body}" stroke="{border}" stroke-width="1.5"/>"##
            );
            // Main scale (0..50 mm)
            for m in 0..=50 {
                let x = origin_x + (m as f64) * px_per_mm;
                let h_tick = if m % 10 == 0 { 16.0 } else if m % 5 == 0 { 12.0 } else { 8.0 };
                svg.push_str(&format!(
                    r##"<line x1="{x:.1}" y1="70" x2="{x:.1}" y2="{:.1}" stroke="{tick}" stroke-width="1"/>"##,
                    70.0 - h_tick
                ));
                if m % 10 == 0 {
                    svg.push_str(&format!(
                        r##"<text x="{x:.1}" y="48" text-anchor="middle" fill="{ink}" font-size="10" font-family="monospace">{}</text>"##,
                        m / 10
                    ));
                }
            }
            // Sliding Vernier scale (20 divisions = 19 mm -> 0.05 mm resolution)
            svg.push_str(&format!(
                r##"<rect x="{:.1}" y="72" width="152" height="34" rx="4" fill="rgba(56,189,248,0.22)" stroke="#0ea5e9" stroke-width="1.8"/>"##,
                jaw_x - 4.0
            ));
            for v in 0..=20 {
                let vx = jaw_x + (v as f64) * (19.0 / 20.0) * px_per_mm;
                let vh = if v % 2 == 0 { 13.0 } else { 8.0 };
                svg.push_str(&format!(
                    r##"<line x1="{vx:.1}" y1="72" x2="{vx:.1}" y2="{:.1}" stroke="#0ea5e9" stroke-width="1.1"/>"##,
                    72.0 + vh
                ));
            }
            svg.push_str(&format!(
                r##"<line x1="{jaw_x:.1}" y1="30" x2="{jaw_x:.1}" y2="114" stroke="#f43f5e" stroke-width="1.6" stroke-dasharray="3 2"/><text x="230" y="136" text-anchor="middle" fill="{ink}" font-size="12" font-weight="700" font-family="monospace">Giá trị đo: {mm:.2} mm (ĐCNN 0.05 mm)</text></svg>"##
            ));
            svg
        }
        "stopwatch" => {
            let sec = val.max(0.0);
            let mins = (sec / 60.0).floor() as u32;
            let rem_s = sec - (mins as f64) * 60.0;
            let hand_ang = -PI * 0.5 + (rem_s / 60.0) * 2.0 * PI;
            let hx = 100.0 + 58.0 * hand_ang.cos();
            let hy = 96.0 + 58.0 * hand_ang.sin();
            format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="180" height="180"><rect width="200" height="200" rx="16" fill="{bg}"/><circle cx="100" cy="96" r="72" fill="{body}" stroke="{border}" stroke-width="3"/><line x1="100" y1="96" x2="{hx:.1}" y2="{hy:.1}" stroke="#f43f5e" stroke-width="2.8" stroke-linecap="round"/><circle cx="100" cy="96" r="5" fill="#f43f5e"/><text x="100" y="186" text-anchor="middle" fill="{ink}" font-size="14" font-weight="700" font-family="monospace">{mins:02}:{rem_s:05.2}</text></svg>"##
            )
        }
        _ => {
            // Millimeter Ruler (0..20 cm)
            let cm = val.clamp(0.0, 20.0);
            let px_per_cm = 20.0;
            let start_x = 20.0;
            let cur_x = start_x + cm * px_per_cm;
            let mut svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 110" width="100%" height="110"><rect width="440" height="110" rx="12" fill="{bg}"/><rect x="14" y="24" width="412" height="48" rx="6" fill="{body}" stroke="{border}" stroke-width="1.6"/>"##
            );
            for mm in 0..=200 {
                let x = start_x + (mm as f64) * (px_per_cm / 10.0);
                let th = if mm % 10 == 0 {
                    18.0
                } else if mm % 5 == 0 {
                    12.0
                } else {
                    7.0
                };
                svg.push_str(&format!(
                    r##"<line x1="{x:.1}" y1="24" x2="{x:.1}" y2="{:.1}" stroke="{tick}" stroke-width="{}"/>"##,
                    24.0 + th,
                    if mm % 10 == 0 { "1.4" } else { "0.8" }
                ));
                if mm % 10 == 0 {
                    svg.push_str(&format!(
                        r##"<text x="{x:.1}" y="58" text-anchor="middle" fill="{ink}" font-size="10" font-family="monospace">{}</text>"##,
                        mm / 10
                    ));
                }
            }
            svg.push_str(&format!(
                r##"<line x1="{cur_x:.1}" y1="16" x2="{cur_x:.1}" y2="82" stroke="#f43f5e" stroke-width="2"/><text x="220" y="98" text-anchor="middle" fill="{ink}" font-size="12" font-weight="700" font-family="monospace">Chiều dài: {cm:.1} cm ({:.0} mm)</text></svg>"##,
                cm * 10.0
            ));
            svg
        }
    }
}

/// Computes visual CSS gradients & stage descriptor for `V3ShopItemCard.tsx`.
pub fn v3_shop_stage_style_json_impl(item_json: &str, is_playing_bgm: bool) -> String {
    let Ok(item) = serde_json::from_str::<Value>(item_json) else {
        return json!({}).to_string();
    };
    let cat = item["category"].as_str().unwrap_or("");
    let cfg = &item["config"];
    match cat {
        "banners" => {
            let c0 = cfg["colors"][0].as_str().unwrap_or("#1e1b4b");
            let c1 = cfg["colors"][1].as_str().unwrap_or("#4f46e5");
            let c2 = cfg["colors"][2].as_str().unwrap_or("#06b6d4");
            let text_color = cfg["textColor"].as_str().unwrap_or("#ffffff");
            let accent = cfg["accent"].as_str().unwrap_or("#38bdf8");
            json!({
                "background": format!("linear-gradient(125deg, {c0}, {c1} 55%, {c2})"),
                "color": text_color,
                "accent": accent,
                "animated": cfg["animated"].as_bool().unwrap_or(false),
            })
            .to_string()
        }
        "chat_bubbles" => {
            let g0 = cfg["bgGradient"][0].as_str().unwrap_or("#eef2ff");
            let g1 = cfg["bgGradient"][1].as_str().unwrap_or("#e0e7ff");
            let border = cfg["borderColor"].as_str().unwrap_or("#6366f1");
            let text_color = cfg["textColor"].as_str().unwrap_or("#1e1b4b");
            let glow = cfg["glowColor"].as_str().map(|g| format!("0 4px 16px {g}"));
            json!({
                "background": format!("linear-gradient(135deg, {g0}, {g1})"),
                "borderColor": border,
                "color": text_color,
                "boxShadow": glow,
            })
            .to_string()
        }
        "bgm_packs" => {
            let accent = cfg["accentColor"].as_str().unwrap_or("#6366f1");
            let bpm = cfg["bpm"].as_f64().unwrap_or(82.0) as i32;
            json!({
                "background": format!("radial-gradient(circle at 30% 30%, {accent}33, transparent 70%)"),
                "accent": accent,
                "bpm": bpm,
                "isPlaying": is_playing_bgm,
                "barsPx": [12, 23, 17, 26, 14, 21, 13],
            })
            .to_string()
        }
        _ => {
            let c0 = cfg["palette"][0].as_str().unwrap_or("#4f46e5");
            let c1 = cfg["palette"][1].as_str().unwrap_or("#06b6d4");
            let c2 = cfg["palette"][2].as_str().unwrap_or("#a855f7");
            json!({
                "background": format!("radial-gradient(circle at 25% 25%, {c0}66, transparent 60%), radial-gradient(circle at 80% 75%, {c1}66, transparent 60%), linear-gradient(135deg, #0b1120, {c2}33)"),
            })
            .to_string()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_all_ui_svg_widgets_cleanly() {
        let radar = radar_chart_svg_impl(
            r#"[{"label":"Toán","score":88},{"label":"Vật lí","score":74},{"label":"Hóa học","score":65},{"label":"Tiếng Anh","score":92}]"#,
            320,
            false,
        );
        assert!(radar.starts_with("<svg") && radar.contains("Toán"));

        let sec = post_exam_section_svg_impl(
            r#"[{"section":"PART_I","correct_count":10,"total_count":12,"awarded_points":2.5,"max_points":3.0}]"#,
            true,
        );
        assert!(sec.starts_with("<svg") && sec.contains("Phần I"));

        for tool in ["ruler", "protractor", "vernier_caliper", "stopwatch"] {
            let svg = virtual_measuring_tool_svg_impl(tool, 12.5, 0.0, false);
            assert!(svg.starts_with("<svg"), "Tool {} failed", tool);
        }
    }
}
