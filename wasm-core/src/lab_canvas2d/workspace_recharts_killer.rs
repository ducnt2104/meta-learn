//! Wave 5 Workspace Evaluator, Multi-Series SVG Chart Compilers (eliminating `recharts`),
//! CS Segment-Tree SVG & Literary Character-Web SVG Compilers.
//!
//! Moves all live readout evaluation, preset scenario computation, step check evaluation,
//! responsive SVG Bar/Area/Line/Grouped-Bar chart rendering, Segment-Tree visualization,
//! and Character-Web graph compilation directly into Rust WASM.

use crate::lab_canvas2d::commands::{clamp_f, fin, safe_div};
use crate::labs::expr::eval_expr_opt;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

fn esc_xml(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for ch in s.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

fn format_lab_number_vi(value: f64, precision: usize) -> String {
    if !value.is_finite() {
        return "—".to_string();
    }
    let abs = value.abs();
    if abs > 0.0 && (abs >= 1e5 || abs < 1e-3) {
        return format!("{value:.2e}");
    }
    let p = precision.min(6);
    let formatted = format!("{value:.p$}");
    if formatted.contains('.') {
        let trimmed = formatted.trim_end_matches('0').trim_end_matches('.');
        if trimmed == "-0" || trimmed.is_empty() {
            "0".to_string()
        } else {
            trimmed.to_string()
        }
    } else if formatted == "-0" {
        "0".to_string()
    } else {
        formatted
    }
}

fn format_compact_tick(val: f64) -> String {
    let v = fin(val, 0.0);
    let a = v.abs();
    if a >= 1_000_000.0 {
        format!("{:.1}M", v / 1_000_000.0)
    } else if a >= 1_000.0 {
        format!("{:.1}k", v / 1_000.0)
    } else if (v - v.round()).abs() < 0.05 {
        format!("{:.0}", v.round())
    } else {
        format!("{v:.1}")
    }
}

fn evaluate_step_check_inner(check: &Value, params: &HashMap<String, f64>) -> bool {
    let Some(param_key) = check.get("param").and_then(Value::as_str) else {
        return false;
    };
    let Some(&val) = params.get(param_key) else {
        return false;
    };
    if !val.is_finite() {
        return false;
    }
    let op = check.get("op").and_then(Value::as_str).unwrap_or("");
    let target = check
        .get("value")
        .and_then(Value::as_f64)
        .unwrap_or(f64::NAN);
    match op {
        ">=" | "gte" => target.is_finite() && val >= target - 1e-6,
        "<=" | "lte" => target.is_finite() && val <= target + 1e-6,
        ">" => target.is_finite() && val > target,
        "<" => target.is_finite() && val < target,
        "==" | "eq" => target.is_finite() && (val - target).abs() <= 1e-6,
        "between" => {
            let min_v = check.get("min").and_then(Value::as_f64).unwrap_or(target);
            let max_v = check.get("max").and_then(Value::as_f64).unwrap_or(target);
            min_v.is_finite() && max_v.is_finite() && val >= min_v && val <= max_v
        }
        "approx" => {
            let tol = check.get("tolerance").and_then(Value::as_f64).unwrap_or(0.25).abs();
            target.is_finite() && (val - target).abs() <= tol
        }
        _ => false,
    }
}

fn eval_expr_or_num(v: &Value, scope: &HashMap<String, f64>, fallback: f64) -> f64 {
    if let Some(n) = v.as_f64() {
        return if n.is_finite() { n } else { fallback };
    }
    if let Some(s) = v.as_str() {
        return eval_expr_opt(s, scope).filter(|x| x.is_finite()).unwrap_or(fallback);
    }
    fallback
}

const CHART_PALETTE: [&str; 6] = [
    "#6366F1", "#10B981", "#F59E0B", "#EC4899", "#06B6D4", "#8B5CF6",
];

fn build_workspace_chart_svg(
    spec: &Value,
    params: &HashMap<String, f64>,
    is_dark: bool,
) -> Option<String> {
    let kind = spec.get("kind").and_then(Value::as_str).unwrap_or("line");
    let w = 440.0_f64;
    let h = 216.0_f64;
    let pad_l = 44.0_f64;
    let pad_r = 16.0_f64;
    let pad_t = 22.0_f64;
    let pad_b = 34.0_f64;
    let pw = w - pad_l - pad_r;
    let ph = h - pad_t - pad_b;

    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let grid = if is_dark {
        "rgba(148,163,184,0.18)"
    } else {
        "rgba(100,116,139,0.18)"
    };
    let txt = if is_dark { "#cbd5e1" } else { "#475569" };

    if kind == "bar" {
        let bars = spec.get("bars").and_then(Value::as_array)?;
        if bars.is_empty() {
            return None;
        }
        let mut evaluated: Vec<(String, f64, String)> = Vec::with_capacity(bars.len());
        for (i, bar) in bars.iter().enumerate() {
            let label = bar.get("label").and_then(Value::as_str).unwrap_or("").to_string();
            let val = bar
                .get("expr")
                .map(|e| eval_expr_or_num(e, params, 0.0))
                .unwrap_or(0.0);
            let color = bar
                .get("color")
                .and_then(Value::as_str)
                .unwrap_or(CHART_PALETTE[i % CHART_PALETTE.len()])
                .to_string();
            evaluated.push((label, val, color));
        }

        let min_v = evaluated
            .iter()
            .map(|(_, v, _)| *v)
            .fold(0.0_f64, f64::min);
        let max_v = evaluated
            .iter()
            .map(|(_, v, _)| *v)
            .fold(0.0_f64, f64::max);
        let span = (max_v - min_v).abs().max(1.0);
        let y_min = if min_v < 0.0 { min_v - span * 0.08 } else { 0.0 };
        let y_max = if max_v > 0.0 { max_v + span * 0.12 } else { 1.0 };
        let y_span = (y_max - y_min).max(1e-6);

        let mut svg = format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="100%" role="img" aria-label="Biểu đồ trực quan thí nghiệm"><rect width="{w:.0}" height="{h:.0}" rx="10" fill="{bg}"/>"##
        );

        for step in 0..=4 {
            let frac = step as f64 / 4.0;
            let gy = pad_t + ph - frac * ph;
            let tick = y_min + frac * y_span;
            svg.push_str(&format!(
                r#"<line x1="{pad_l:.1}" y1="{gy:.1}" x2="{:.1}" y2="{gy:.1}" stroke="{grid}" stroke-dasharray="3 3"/>"#,
                pad_l + pw
            ));
            svg.push_str(&format!(
                r#"<text x="{:.1}" y="{:.1}" text-anchor="end" fill="{txt}" font-size="9.5" font-family="ui-monospace,monospace">{}</text>"#,
                pad_l - 6.0,
                gy + 3.2,
                esc_xml(&format_compact_tick(tick))
            ));
        }

        let zero_y = pad_t + ph - clamp_f((0.0 - y_min) / y_span, 0.0, 1.0) * ph;
        let slot_w = pw / (evaluated.len() as f64);
        let bar_w = (slot_w * 0.62).clamp(12.0, 44.0);

        for (i, (label, v, color)) in evaluated.iter().enumerate() {
            let bx = pad_l + i as f64 * slot_w + (slot_w - bar_w) * 0.5;
            let vy = pad_t + ph - clamp_f((v - y_min) / y_span, 0.0, 1.0) * ph;
            let by = vy.min(zero_y);
            let bh = (vy - zero_y).abs().max(2.0);
            let short_lbl: String = label.chars().take(12).collect();
            svg.push_str(&format!(
                r#"<rect x="{bx:.1}" y="{by:.1}" width="{bar_w:.1}" height="{bh:.1}" rx="5" fill="{color}"><title>{}: {}</title></rect>"#,
                esc_xml(label),
                esc_xml(&format_lab_number_vi(*v, 3))
            ));
            svg.push_str(&format!(
                r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="9" font-weight="600" font-family="ui-monospace,monospace">{}</text>"#,
                bx + bar_w * 0.5,
                (by - 4.0).max(11.0),
                esc_xml(&format_compact_tick(*v))
            ));
            svg.push_str(&format!(
                r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="9.5" font-family="system-ui,sans-serif">{}</text>"#,
                bx + bar_w * 0.5,
                pad_t + ph + 16.0,
                esc_xml(&short_lbl)
            ));
        }

        svg.push_str("</svg>");
        return Some(svg);
    }

    // Line or Area chart with 1..N mathematical series
    let series_arr = spec.get("series").and_then(Value::as_array)?;
    if series_arr.is_empty() {
        return None;
    }

    let x_min = spec
        .get("x_min")
        .map(|v| eval_expr_or_num(v, params, 0.0))
        .unwrap_or(0.0);
    let x_max_raw = spec
        .get("x_max")
        .map(|v| eval_expr_or_num(v, params, 10.0))
        .unwrap_or(10.0);
    let x_max = if x_max_raw > x_min {
        x_max_raw
    } else {
        x_min + 10.0
    };
    let samples = spec
        .get("samples")
        .and_then(Value::as_u64)
        .unwrap_or(32)
        .clamp(12, 80) as usize;

    let mut xs: Vec<f64> = Vec::with_capacity(samples + 1);
    let mut series_data: Vec<(String, String, Vec<f64>)> = Vec::with_capacity(series_arr.len());
    for (idx, s) in series_arr.iter().enumerate() {
        let name = s
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("Đường cong")
            .to_string();
        let color = s
            .get("color")
            .and_then(Value::as_str)
            .unwrap_or(CHART_PALETTE[idx % CHART_PALETTE.len()])
            .to_string();
        series_data.push((name, color, Vec::with_capacity(samples + 1)));
    }

    let mut scope = params.clone();
    let mut y_min = f64::INFINITY;
    let mut y_max = f64::NEG_INFINITY;

    for i in 0..=samples {
        let x_val = x_min + ((x_max - x_min) * (i as f64)) / (samples as f64);
        xs.push(x_val);
        scope.insert("x".to_string(), x_val);
        scope.insert("t".to_string(), x_val);
        for (idx, s) in series_arr.iter().enumerate() {
            let y_raw = s
                .get("expr")
                .map(|e| eval_expr_or_num(e, &scope, 0.0))
                .unwrap_or(0.0);
            let y_val = clamp_f(y_raw, -1e5, 1e5);
            y_min = y_min.min(y_val);
            y_max = y_max.max(y_val);
            series_data[idx].2.push(y_val);
        }
    }

    if !y_min.is_finite() || !y_max.is_finite() {
        y_min = 0.0;
        y_max = 1.0;
    }
    if (y_max - y_min).abs() < 1e-6 {
        y_min -= 1.0;
        y_max += 1.0;
    } else {
        let pad = (y_max - y_min) * 0.08;
        y_min -= pad;
        y_max += pad;
    }
    let y_span = (y_max - y_min).max(1e-6);
    let x_span = (x_max - x_min).max(1e-6);

    let legend_h = if series_data.len() > 1 { 18.0 } else { 0.0 };
    let eff_pad_t = pad_t + legend_h;
    let eff_ph = (h - eff_pad_t - pad_b).max(60.0);

    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="100%" role="img" aria-label="Đồ thị hàm số thí nghiệm"><rect width="{w:.0}" height="{h:.0}" rx="10" fill="{bg}"/>"##
    );

    // Compact legend row
    if series_data.len() > 1 {
        let mut lx = pad_l;
        for (name, color, _) in &series_data {
            let short_n: String = name.chars().take(16).collect();
            svg.push_str(&format!(
                r#"<rect x="{lx:.1}" y="8" width="10" height="10" rx="2.5" fill="{color}"/><text x="{:.1}" y="16.5" fill="{txt}" font-size="9.5" font-family="system-ui,sans-serif">{}</text>"#,
                lx + 14.0,
                esc_xml(&short_n)
            ));
            lx += (short_n.chars().count() as f64) * 5.6 + 26.0;
            if lx > w - 40.0 {
                break;
            }
        }
    }

    // Horizontal Y gridlines
    for step in 0..=4 {
        let frac = step as f64 / 4.0;
        let gy = eff_pad_t + eff_ph - frac * eff_ph;
        let tick = y_min + frac * y_span;
        svg.push_str(&format!(
            r#"<line x1="{pad_l:.1}" y1="{gy:.1}" x2="{:.1}" y2="{gy:.1}" stroke="{grid}" stroke-dasharray="3 3"/>"#,
            pad_l + pw
        ));
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="end" fill="{txt}" font-size="9.5" font-family="ui-monospace,monospace">{}</text>"#,
            pad_l - 6.0,
            gy + 3.2,
            esc_xml(&format_compact_tick(tick))
        ));
    }

    // X ticks (5 evenly spaced)
    for step in 0..=4 {
        let frac = step as f64 / 4.0;
        let gx = pad_l + frac * pw;
        let x_tick = x_min + frac * x_span;
        svg.push_str(&format!(
            r#"<text x="{gx:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="9.5" font-family="ui-monospace,monospace">{}</text>"#,
            eff_pad_t + eff_ph + 16.0,
            esc_xml(&format_compact_tick(x_tick))
        ));
    }

    // Series curves
    let base_y = eff_pad_t + eff_ph;
    for (name, color, ys) in &series_data {
        let mut path_d = String::with_capacity(ys.len() * 14);
        let mut first_x = pad_l;
        let mut last_x = pad_l + pw;
        for (i, &y_val) in ys.iter().enumerate() {
            let px = pad_l + ((xs[i] - x_min) / x_span) * pw;
            let py = eff_pad_t + eff_ph - ((y_val - y_min) / y_span) * eff_ph;
            if i == 0 {
                first_x = px;
                path_d.push_str(&format!("M {px:.1} {py:.1}"));
            } else {
                path_d.push_str(&format!(" L {px:.1} {py:.1}"));
            }
            last_x = px;
        }
        if kind == "area" {
            let area_d = format!("{path_d} L {last_x:.1} {base_y:.1} L {first_x:.1} {base_y:.1} Z");
            svg.push_str(&format!(
                r#"<path d="{area_d}" fill="{color}" fill-opacity="0.20"/>"#
            ));
        }
        svg.push_str(&format!(
            r#"<path d="{path_d}" fill="none" stroke="{color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><title>{}</title></path>"#,
            esc_xml(name)
        ));
    }

    svg.push_str("</svg>");
    Some(svg)
}

/// Evaluates `LabWorkspaceShell` live readouts, preset scenarios, step completion set,
/// challenge target status, and compiles the live SVG chart (replacing `recharts`).
pub fn lab_workspace_eval_panel_json_impl(
    item_json: &str,
    params_json: &str,
    manual_steps_json: &str,
    is_dark: bool,
) -> String {
    let item: Value = serde_json::from_str(item_json).unwrap_or(Value::Null);
    let params: HashMap<String, f64> = serde_json::from_str(params_json).unwrap_or_default();
    let manual_steps: Vec<String> = serde_json::from_str(manual_steps_json).unwrap_or_default();

    // 1. Default params & preset scenarios (Standard / High / Low)
    let preset_params = item
        .get("preset_params")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut default_map = Map::new();
    let mut high_map = Map::new();
    let mut low_map = Map::new();

    for p in &preset_params {
        let Some(key) = p.get("key").and_then(Value::as_str) else {
            continue;
        };
        let min_v = p.get("min").and_then(Value::as_f64).unwrap_or(0.0);
        let max_v = p.get("max").and_then(Value::as_f64).unwrap_or(10.0);
        let def_v = p.get("default").and_then(Value::as_f64).unwrap_or(min_v);
        let step_v = p.get("step").and_then(Value::as_f64).unwrap_or(1.0).max(1e-6);

        let kind_s = p.get("kind").and_then(Value::as_str).unwrap_or("slider");
        let span = max_v - min_v;
        let quantize = |raw: f64| -> f64 {
            let q = ((raw - min_v) / step_v).round() * step_v + min_v;
            let clamped = clamp_f(q, min_v, max_v);
            (clamped * 10_000.0).round() / 10_000.0
        };
        let clamped_def = clamp_f(def_v, min_v, max_v);
        default_map.insert(key.to_string(), json!(clamped_def));
        if kind_s == "select" || kind_s == "toggle" {
            high_map.insert(key.to_string(), json!(clamped_def));
            low_map.insert(key.to_string(), json!(clamped_def));
        } else {
            high_map.insert(key.to_string(), json!(quantize(min_v + span * 0.78)));
            low_map.insert(key.to_string(), json!(quantize(min_v + span * 0.25)));
        }
    }

    let item_id = item.get("id").and_then(Value::as_str).unwrap_or("");
    let scene_str = item.get("scene").and_then(Value::as_str).unwrap_or("");

    let preset_scenarios = if preset_params.is_empty() {
        vec![]
    } else if item_id.contains("nem-xien") && !item_id.contains("luc-can") {
        let mut opt45 = default_map.clone();
        opt45.insert("angle".to_string(), json!(45.0));
        let mut steep60 = default_map.clone();
        steep60.insert("angle".to_string(), json!(60.0));
        let mut flat30 = default_map.clone();
        flat30.insert("angle".to_string(), json!(30.0));
        vec![
            json!({ "id": "opt45", "label": "Góc 45° tầm xa cực đại", "values": opt45 }),
            json!({ "id": "flat30", "label": "Góc thấp 30°", "values": flat30 }),
            json!({ "id": "steep60", "label": "Góc cao 60° (phụ 30°)", "values": steep60 }),
            json!({ "id": "extreme", "label": "Vận tốc cao", "values": high_map }),
        ]
    } else if item_id.contains("cong-huong") {
        let mut res_map = default_map.clone();
        res_map.insert("f0".to_string(), json!(2.5));
        res_map.insert("f_drv".to_string(), json!(2.5));
        res_map.insert("zeta".to_string(), json!(0.05));
        let mut off_map = default_map.clone();
        off_map.insert("f0".to_string(), json!(2.5));
        off_map.insert("f_drv".to_string(), json!(1.0));
        off_map.insert("zeta".to_string(), json!(0.15));
        let mut damp_map = default_map.clone();
        damp_map.insert("f0".to_string(), json!(2.5));
        damp_map.insert("f_drv".to_string(), json!(2.5));
        damp_map.insert("zeta".to_string(), json!(0.5));
        vec![
            json!({ "id": "resonance", "label": "Cộng hưởng đỉnh (f = f₀)", "values": res_map }),
            json!({ "id": "off_res", "label": "Lệch tần số", "values": off_map }),
            json!({ "id": "damped", "label": "Giảm xóc mạnh (ζ cao)", "values": damp_map }),
            json!({ "id": "default", "label": "Chuẩn SGK", "values": default_map }),
        ]
    } else if item_id.contains("mat-phang-nghieng") {
        let mut rest_map = default_map.clone();
        rest_map.insert("slope".to_string(), json!(9.0));
        rest_map.insert("mu_f".to_string(), json!(0.2));
        let mut crit_map = default_map.clone();
        crit_map.insert("slope".to_string(), json!(17.0));
        crit_map.insert("mu_f".to_string(), json!(0.3));
        let mut fast_map = default_map.clone();
        fast_map.insert("slope".to_string(), json!(45.0));
        fast_map.insert("mu_f".to_string(), json!(0.1));
        vec![
            json!({ "id": "rest", "label": "Trạng thái đứng yên", "values": rest_map }),
            json!({ "id": "crit", "label": "Sắp trượt (tan α ≈ μ)", "values": crit_map }),
            json!({ "id": "fast", "label": "Trượt nhanh 45°", "values": fast_map }),
            json!({ "id": "default", "label": "Chuẩn SGK", "values": default_map }),
        ]
    } else if scene_str == "dc_ohm" && default_map.contains_key("R") {
        let mut short_map = default_map.clone();
        if let Some(p) = preset_params.iter().find(|p| p.get("key").and_then(Value::as_str) == Some("R")) {
            short_map.insert("R".to_string(), json!(p.get("min").and_then(Value::as_f64).unwrap_or(0.5)));
        }
        vec![
            json!({ "id": "default", "label": "Chuẩn SGK", "values": default_map }),
            json!({ "id": "short", "label": "Mạch ngắn mạch (R nhỏ)", "values": short_map }),
            json!({ "id": "gentle", "label": "Trạng thái thấp", "values": low_map }),
            json!({ "id": "extreme", "label": "Cường độ cao", "values": high_map }),
        ]
    } else if scene_str == "equilibrium" || item_id.contains("can-bang") {
        vec![
            json!({ "id": "default", "label": "Trạng thái cân bằng", "values": default_map }),
            json!({ "id": "gentle", "label": "Giảm nồng độ / áp suất", "values": low_map }),
            json!({ "id": "extreme", "label": "Tăng nồng độ / nhiệt độ", "values": high_map }),
        ]
    } else {
        vec![
            json!({ "id": "default", "label": "Chuẩn SGK", "values": default_map }),
            json!({ "id": "gentle", "label": "Biên độ thấp", "values": low_map }),
            json!({ "id": "extreme", "label": "Cường độ cao", "values": high_map }),
        ]
    };

    // 2. Guided steps auto-check + challenge target check
    let mut completed_set: HashSet<String> = manual_steps.into_iter().collect();
    let mut challenge_param_reached = true;
    let mut found_challenge_goal = false;

    if let Some(steps) = item.get("guided_experiment_steps").and_then(Value::as_array) {
        for st in steps {
            if let Some(check) = st.get("check").filter(|c| !c.is_null()) {
                let reached = evaluate_step_check_inner(check, &params);
                if !found_challenge_goal {
                    found_challenge_goal = true;
                    challenge_param_reached = reached;
                }
                if reached {
                    if let Some(id) = st.get("id").and_then(Value::as_str) {
                        completed_set.insert(id.to_string());
                    }
                }
            }
        }
    }
    let mut completed_step_ids: Vec<String> = completed_set.into_iter().collect();
    completed_step_ids.sort();

    // 3. Live readouts
    let mut live_readouts = Vec::new();
    if let Some(readouts) = item
        .pointer("/live_formulas_and_charts/readouts")
        .and_then(Value::as_array)
    {
        for r in readouts {
            let label = r.get("label").and_then(Value::as_str).unwrap_or("");
            let precision = r.get("precision").and_then(Value::as_u64).unwrap_or(2) as usize;
            let unit = r.get("unit").and_then(Value::as_str).unwrap_or("");
            let val = r
                .get("expr")
                .map(|e| eval_expr_or_num(e, &params, f64::NAN))
                .unwrap_or(f64::NAN);
            live_readouts.push(json!({
                "label": label,
                "formatted": format_lab_number_vi(val, precision),
                "unit": unit,
            }));
        }
    }

    // 4. Compiled SVG Chart (replaces recharts)
    let chart_svg = item
        .pointer("/live_formulas_and_charts/chart")
        .filter(|c| !c.is_null())
        .and_then(|spec| build_workspace_chart_svg(spec, &params, is_dark));

    json!({
        "preset_scenarios": preset_scenarios,
        "completed_step_ids": completed_step_ids,
        "challenge_param_reached": challenge_param_reached,
        "live_readouts": live_readouts,
        "chart_svg": chart_svg,
    })
    .to_string()
}

// ============================================================================
// 2. Multi-Series Grouped Bar Chart SVG Compiler (Admin Faucet vs Sink)
// ============================================================================

#[derive(Debug, Deserialize)]
struct SeriesSpec {
    key: String,
    name: String,
    color: String,
}

/// Renders a responsive multi-series grouped bar chart SVG (replaces `recharts` in `AdminV3Panels.tsx`).
pub fn analytics_grouped_bar_svg_wasm_impl(
    rows_json: &str,
    series_json: &str,
    width: u32,
    height: u32,
    is_dark: bool,
) -> String {
    let rows: Vec<Value> = serde_json::from_str(rows_json).unwrap_or_default();
    let series: Vec<SeriesSpec> = serde_json::from_str(series_json).unwrap_or_default();

    let w = width.clamp(300, 1400) as f64;
    let h = height.clamp(180, 520) as f64;
    let pad_l = 48.0;
    let pad_r = 16.0;
    let pad_t = 34.0;
    let pad_b = 34.0;
    let pw = (w - pad_l - pad_r).max(100.0);
    let ph = (h - pad_t - pad_b).max(80.0);

    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let grid = if is_dark {
        "rgba(148,163,184,0.18)"
    } else {
        "rgba(100,116,139,0.20)"
    };
    let txt = if is_dark { "#cbd5e1" } else { "#475569" };

    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="100%" role="img" aria-label="Biểu đồ cột ghép theo ngày"><rect width="{w:.0}" height="{h:.0}" rx="12" fill="{bg}"/>"##
    );

    // Legend top-left
    let mut lx = pad_l;
    for s in &series {
        svg.push_str(&format!(
            r#"<rect x="{lx:.1}" y="10" width="11" height="11" rx="3" fill="{}"/><text x="{:.1}" y="19" fill="{txt}" font-size="11" font-weight="600" font-family="system-ui,sans-serif">{}</text>"#,
            esc_xml(&s.color),
            lx + 16.0,
            esc_xml(&s.name)
        ));
        lx += (s.name.chars().count() as f64) * 6.4 + 34.0;
    }

    if rows.is_empty() || series.is_empty() {
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="12" font-family="system-ui,sans-serif">Chưa có dữ liệu chuỗi ngày</text></svg>"#,
            w * 0.5,
            h * 0.55
        ));
        return svg;
    }

    let mut max_val = 1.0_f64;
    for row in &rows {
        for s in &series {
            let v = row
                .get(&s.key)
                .and_then(Value::as_f64)
                .unwrap_or(0.0)
                .max(0.0);
            if v.is_finite() {
                max_val = max_val.max(v);
            }
        }
    }
    let y_max = max_val * 1.12;

    for step in 0..=4 {
        let frac = step as f64 / 4.0;
        let gy = pad_t + ph - frac * ph;
        svg.push_str(&format!(
            r#"<line x1="{pad_l:.1}" y1="{gy:.1}" x2="{:.1}" y2="{gy:.1}" stroke="{grid}" stroke-dasharray="3 3"/>"#,
            pad_l + pw
        ));
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="end" fill="{txt}" font-size="10" font-family="ui-monospace,monospace">{}</text>"#,
            pad_l - 7.0,
            gy + 3.5,
            esc_xml(&format_compact_tick(y_max * frac))
        ));
    }

    let n = rows.len();
    let s_cnt = series.len();
    let group_w = pw / (n as f64);
    let inner_w = (group_w * 0.74).max(8.0);
    let gap = 2.0_f64;
    let bar_w = ((inner_w - gap * (s_cnt.saturating_sub(1) as f64)) / (s_cnt as f64)).clamp(4.0, 26.0);
    let actual_cluster_w = bar_w * (s_cnt as f64) + gap * (s_cnt.saturating_sub(1) as f64);
    let label_step = if n > 12 { 2 } else { 1 };

    for (i, row) in rows.iter().enumerate() {
        let gx = pad_l + (i as f64) * group_w + (group_w - actual_cluster_w) * 0.5;
        let raw_lbl = row
            .get("date")
            .or_else(|| row.get("label"))
            .and_then(Value::as_str)
            .unwrap_or("");
        let short_lbl: String = if raw_lbl.len() >= 10 && raw_lbl.as_bytes()[4] == b'-' {
            // YYYY-MM-DD -> DD/MM
            format!("{}/{}", &raw_lbl[8..10], &raw_lbl[5..7])
        } else {
            raw_lbl.chars().take(8).collect()
        };

        for (si, s) in series.iter().enumerate() {
            let v = row
                .get(&s.key)
                .and_then(Value::as_f64)
                .unwrap_or(0.0)
                .max(0.0);
            let bh = clamp_f(safe_div(v, y_max, 0.0), 0.0, 1.0) * ph;
            let bx = gx + (si as f64) * (bar_w + gap);
            let by = pad_t + ph - bh;
            svg.push_str(&format!(
                r#"<rect x="{bx:.1}" y="{by:.1}" width="{bar_w:.1}" height="{:.1}" rx="3.5" fill="{}"><title>{} · {}: {:.0}</title></rect>"#,
                bh.max(1.5),
                esc_xml(&s.color),
                esc_xml(raw_lbl),
                esc_xml(&s.name),
                v
            ));
        }

        if i % label_step == 0 {
            svg.push_str(&format!(
                r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="10" font-family="ui-monospace,monospace">{}</text>"#,
                pad_l + (i as f64 + 0.5) * group_w,
                pad_t + ph + 18.0,
                esc_xml(&short_lbl)
            ));
        }
    }

    svg.push_str("</svg>");
    svg
}

// ============================================================================
// 3. CS Segment-Tree SVG & Literary Character-Web Interactive SVG
// ============================================================================

/// Renders a binary Segment Tree (up to 15 heap nodes) as a crisp SVG (`viewBox="0 0 600 250"`).
pub fn lab_cs_segtree_svg_wasm_impl(
    tree_nodes_json: &str,
    visited_json: &str,
    is_dark: bool,
) -> String {
    let nodes: Vec<i64> = serde_json::from_str(tree_nodes_json).unwrap_or_default();
    let visited: HashSet<usize> = serde_json::from_str::<Vec<usize>>(visited_json)
        .unwrap_or_default()
        .into_iter()
        .collect();

    let bg = if is_dark { "#020617" } else { "#f8fafc" };
    let line_col = if is_dark { "#334155" } else { "#cbd5e1" };
    let node_bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let txt = if is_dark { "#e2e8f0" } else { "#0f172a" };

    // Heap indices 1..=15 -> (x, y)
    let pos = |idx: usize| -> (f64, f64) {
        let level = (usize::BITS - idx.leading_zeros() - 1) as usize; // 0..3
        let count = 1usize << level;
        let offset = idx - count;
        let x = 600.0 * ((offset as f64 + 0.5) / (count as f64));
        let y = 38.0 + (level as f64) * 60.0;
        (x, y)
    };

    let mut svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 250" width="100%" height="100%" role="img" aria-label="Cây phân đoạn Segment Tree"><rect width="600" height="250" rx="12" fill="{bg}"/>"#
    );

    let max_idx = nodes.len().saturating_sub(1).min(15);
    // Edges first
    for idx in 1..=max_idx {
        let (x1, y1) = pos(idx);
        for child in [idx * 2, idx * 2 + 1] {
            if child <= max_idx {
                let (x2, y2) = pos(child);
                let hi = visited.contains(&idx) && visited.contains(&child);
                let stroke = if hi { "#10b981" } else { line_col };
                let sw = if hi { 2.8 } else { 1.6 };
                svg.push_str(&format!(
                    r#"<line x1="{x1:.1}" y1="{y1:.1}" x2="{x2:.1}" y2="{y2:.1}" stroke="{stroke}" stroke-width="{sw}"/>"#
                ));
            }
        }
    }

    // Nodes
    #[allow(clippy::needless_range_loop)]
    for idx in 1..=max_idx {
        let (x, y) = pos(idx);
        let val = nodes[idx];
        let is_vis = visited.contains(&idx);
        let fill = if is_vis { "#10b981" } else { node_bg };
        let stroke = if is_vis { "#059669" } else { "#6366f1" };
        let tcol = if is_vis { "#ffffff" } else { txt };
        svg.push_str(&format!(
            r#"<circle cx="{x:.1}" cy="{y:.1}" r="18" fill="{fill}" stroke="{stroke}" stroke-width="2"/><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{tcol}" font-size="11.5" font-weight="700" font-family="ui-monospace,monospace">{val}</text><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="8.5" opacity="0.65" font-family="ui-monospace,monospace">#{idx}</text>"#,
            y + 4.0,
            y + 29.0
        ));
    }

    svg.push_str("</svg>");
    svg
}

#[derive(Debug, Deserialize)]
struct CharNodeIn {
    id: String,
    name: String,
    role: String,
    x: f64,
    y: f64,
    color: String,
}

#[derive(Debug, Deserialize)]
struct CharEdgeIn {
    from: String,
    to: String,
    relation: String,
}

/// Renders an interactive Character-Web relationship SVG (`data-char-id="<id>"`) for `LitMindmapStudioEngine`.
pub fn lab_lit_char_web_svg_wasm_impl(
    nodes_json: &str,
    edges_json: &str,
    selected_id: &str,
    is_dark: bool,
) -> String {
    let nodes: Vec<CharNodeIn> = serde_json::from_str(nodes_json).unwrap_or_default();
    let edges: Vec<CharEdgeIn> = serde_json::from_str(edges_json).unwrap_or_default();

    let bg = if is_dark { "#0f172a" } else { "#f8fafc" };
    let edge_dim = if is_dark { "#334155" } else { "#cbd5e1" };
    let txt_dim = if is_dark { "#94a3b8" } else { "#475569" };
    let node_bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let ink = if is_dark { "#f8fafc" } else { "#0f172a" };

    let map: HashMap<&str, &CharNodeIn> = nodes.iter().map(|n| (n.id.as_str(), n)).collect();
    let mut svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 580 250" width="100%" height="100%" role="img" aria-label="Sơ đồ mạng lưới nhân vật"><rect width="580" height="250" rx="12" fill="{bg}"/>"#
    );

    for e in &edges {
        let (Some(a), Some(b)) = (map.get(e.from.as_str()), map.get(e.to.as_str())) else {
            continue;
        };
        let hi = selected_id == a.id || selected_id == b.id;
        let stroke = if hi { "#a855f7" } else { edge_dim };
        let sw = if hi { 2.6 } else { 1.6 };
        let dash = if hi { "" } else { r#" stroke-dasharray="4 3""# };
        let tcol = if hi { "#c084fc" } else { txt_dim };
        svg.push_str(&format!(
            r#"<line x1="{:.1}" y1="{:.1}" x2="{:.1}" y2="{:.1}" stroke="{stroke}" stroke-width="{sw}"{dash}/><text x="{:.1}" y="{:.1}" text-anchor="middle" font-size="9.5" font-weight="600" fill="{tcol}" font-family="system-ui,sans-serif">{}</text>"#,
            a.x,
            a.y,
            b.x,
            b.y,
            (a.x + b.x) * 0.5,
            (a.y + b.y) * 0.5 - 5.0,
            esc_xml(&e.relation)
        ));
    }

    for c in &nodes {
        let is_sel = c.id == selected_id;
        let fill = if is_sel { c.color.as_str() } else { node_bg };
        let sw = if is_sel { 3.0 } else { 2.0 };
        let name_col = if is_sel { "#ffffff" } else { ink };
        let role_col = if is_sel { "rgba(255,255,255,0.88)" } else { txt_dim };
        let short_role: String = c.role.chars().take(22).collect();
        svg.push_str(&format!(
            r#"<g data-char-id="{}" style="cursor:pointer"><rect x="{:.1}" y="{:.1}" width="132" height="44" rx="12" fill="{fill}" stroke="{}" stroke-width="{sw}"/><text x="{:.1}" y="{:.1}" text-anchor="middle" font-size="11" font-weight="700" fill="{name_col}" font-family="system-ui,sans-serif">{}</text><text x="{:.1}" y="{:.1}" text-anchor="middle" font-size="9" fill="{role_col}" font-family="system-ui,sans-serif">{}</text></g>"#,
            esc_xml(&c.id),
            c.x - 66.0,
            c.y - 22.0,
            esc_xml(&c.color),
            c.x,
            c.y - 2.0,
            esc_xml(&c.name),
            c.x,
            c.y + 13.0,
            esc_xml(&short_role)
        ));
    }

    svg.push_str("</svg>");
    svg
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn workspace_panel_evaluates_readouts_steps_and_compiles_svg_charts() {
        let item = json!({
            "preset_params": [
                {"key": "a", "min": 1.0, "max": 10.0, "default": 2.0, "step": 1.0},
                {"key": "b", "min": 0.0, "max": 5.0, "default": 1.0, "step": 0.5}
            ],
            "guided_experiment_steps": [
                {"id": "s1", "check": {"param": "a", "op": ">=", "value": 4.0}}
            ],
            "live_formulas_and_charts": {
                "readouts": [
                    {"label": "Tổng", "expr": "a + b", "precision": 2, "unit": "m"}
                ],
                "chart": {
                    "kind": "area",
                    "x_min": 0,
                    "x_max": 6,
                    "samples": 24,
                    "series": [
                        {"name": "Đường 1", "expr": "a * sin(x) + b", "color": "#6366F1"}
                    ]
                }
            }
        });
        let res: Value = serde_json::from_str(&lab_workspace_eval_panel_json_impl(
            &item.to_string(),
            r#"{"a":5,"b":1.5}"#,
            r#"["s0"]"#,
            false,
        ))
        .unwrap();
        assert_eq!(res["challenge_param_reached"], true);
        assert_eq!(res["live_readouts"][0]["formatted"], "6.5");
        let svg = res["chart_svg"].as_str().unwrap();
        assert!(svg.starts_with("<svg") && svg.contains("<path"));
        assert!(!svg.contains("NaN"));
    }

    #[test]
    fn grouped_bar_segtree_and_char_web_render_valid_svg() {
        let g = analytics_grouped_bar_svg_wasm_impl(
            r#"[{"date":"2026-12-20","faucet_mlc":12500,"sink_mlc":8400},{"date":"2026-12-21","faucet_mlc":9200,"sink_mlc":11000}]"#,
            r##"[{"key":"faucet_mlc","name":"Tiền tạo ra (MLC)","color":"#10B981"},{"key":"sink_mlc","name":"Tiền tiêu đi (MLC)","color":"#F43F5E"}]"##,
            680,
            250,
            true,
        );
        assert!(g.starts_with("<svg") && g.contains("20/12") && g.contains("Tiền tạo ra"));

        let st = lab_cs_segtree_svg_wasm_impl("[0,31,9,22,4,5,14,8,3,1,4,1,5,9,2,6]", "[1,2,4]", false);
        assert!(st.starts_with("<svg") && st.contains(">31<"));

        let cw = lab_lit_char_web_svg_wasm_impl(
            r##"[{"id":"c1","name":"Thúy Kiều","role":"Nhân vật chính","x":290,"y":120,"color":"#a855f7"}]"##,
            "[]",
            "c1",
            false,
        );
        assert!(cw.contains(r#"data-char-id="c1""#));
    }
}
