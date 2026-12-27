//! Wave 4 Analytics SVG Charts, CS Logic/Graph/SegTree SVGs, Literary Studio SVGs,
//! Language Acoustic Waveform/F0 & Biology Circulation Canvas2D Scene Compilers.

use crate::lab_canvas2d::commands::{clamp_f, fin, r2, safe_div, safe_mod, Scene2D};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::f64::consts::PI;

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

// ============================================================================
// 1. Analytics Bar/Histogram & Area/Trend SVG Compilers (replaces recharts)
// ============================================================================

#[derive(Debug, Deserialize)]
struct BarDatum {
    #[serde(default)]
    label: String,
    #[serde(default)]
    value: f64,
    #[serde(default)]
    color: Option<String>,
}

/// Renders a crisp responsive SVG bar/histogram chart for Exam Analytics & Teacher Dashboards.
pub fn analytics_bar_chart_svg_wasm_impl(
    items_json: &str,
    width: u32,
    height: u32,
    is_dark: bool,
) -> String {
    let items: Vec<BarDatum> = serde_json::from_str(items_json).unwrap_or_default();
    let w = width.clamp(280, 1200) as f64;
    let h = height.clamp(160, 520) as f64;
    let pad_l = 38.0;
    let pad_r = 16.0;
    let pad_t = 22.0;
    let pad_b = 34.0;
    let pw = (w - pad_l - pad_r).max(80.0);
    let ph = (h - pad_t - pad_b).max(60.0);

    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let grid = if is_dark { "rgba(148,163,184,0.16)" } else { "rgba(100,116,139,0.16)" };
    let txt = if is_dark { "#cbd5e1" } else { "#475569" };

    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="100%" role="img" aria-label="Biểu đồ cột thống kê"><rect width="{w:.0}" height="{h:.0}" rx="12" fill="{bg}"/>"##
    );

    if items.is_empty() {
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="12" font-family="system-ui,sans-serif">Chưa có dữ liệu biểu đồ</text></svg>"#,
            w * 0.5,
            h * 0.5
        ));
        return svg;
    }

    let max_val = items
        .iter()
        .map(|d| fin(d.value, 0.0).max(0.0))
        .fold(1.0_f64, f64::max);
    let y_max = if max_val <= 100.0 && max_val > 50.0 { 100.0 } else { max_val * 1.12 };

    // Horizontal gridlines (0%, 25%, 50%, 75%, 100%)
    for step in 0..=4 {
        let frac = step as f64 / 4.0;
        let gy = pad_t + ph - frac * ph;
        let tick = (y_max * frac).round();
        svg.push_str(&format!(
            r#"<line x1="{pad_l:.1}" y1="{gy:.1}" x2="{:.1}" y2="{gy:.1}" stroke="{grid}" stroke-dasharray="3 3"/>"#,
            pad_l + pw
        ));
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="end" fill="{txt}" font-size="10" font-family="ui-monospace,monospace">{tick:.0}</text>"#,
            pad_l - 6.0,
            gy + 3.5
        ));
    }

    let n = items.len();
    let slot_w = pw / (n as f64);
    let bar_w = (slot_w * 0.66).clamp(6.0, 42.0);
    let label_step = if n > 24 { 3 } else if n > 14 { 2 } else { 1 };

    for (i, d) in items.iter().enumerate() {
        let v = fin(d.value, 0.0).max(0.0);
        let bh = clamp_f(safe_div(v, y_max, 0.0), 0.0, 1.0) * ph;
        let bx = pad_l + (i as f64) * slot_w + (slot_w - bar_w) * 0.5;
        let by = pad_t + ph - bh;
        let fill = d.color.as_deref().unwrap_or_else(|| {
            if v >= 80.0 {
                "#10b981"
            } else if v >= 50.0 {
                "#4f46e5"
            } else {
                "#f43f5e"
            }
        });
        svg.push_str(&format!(
            r#"<rect x="{bx:.1}" y="{by:.1}" width="{bar_w:.1}" height="{:.1}" rx="4" fill="{fill}"><title>{}: {:.1}</title></rect>"#,
            bh.max(2.0),
            esc_xml(&d.label),
            v
        ));
        if n <= 16 && bh > 14.0 {
            svg.push_str(&format!(
                r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="9.5" font-weight="600" font-family="ui-monospace,monospace">{:.0}</text>"#,
                bx + bar_w * 0.5,
                (by - 4.0).max(11.0),
                v
            ));
        }
        if i % label_step == 0 {
            let short_lbl: String = d.label.chars().take(8).collect();
            svg.push_str(&format!(
                r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="10" font-family="system-ui,sans-serif">{}</text>"#,
                bx + bar_w * 0.5,
                pad_t + ph + 16.0,
                esc_xml(&short_lbl)
            ));
        }
    }

    svg.push_str("</svg>");
    svg
}

/// Renders a smooth SVG area/trend chart for Student/Teacher score progression.
pub fn analytics_trend_area_svg_wasm_impl(
    points_json: &str,
    width: u32,
    height: u32,
    is_dark: bool,
) -> String {
    let pts: Vec<BarDatum> = serde_json::from_str(points_json).unwrap_or_default();
    let w = width.clamp(280, 1200) as f64;
    let h = height.clamp(150, 480) as f64;
    let pad_l = 34.0;
    let pad_r = 16.0;
    let pad_t = 20.0;
    let pad_b = 30.0;
    let pw = (w - pad_l - pad_r).max(80.0);
    let ph = (h - pad_t - pad_b).max(60.0);

    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let grid = if is_dark { "rgba(148,163,184,0.16)" } else { "rgba(100,116,139,0.16)" };
    let txt = if is_dark { "#cbd5e1" } else { "#475569" };

    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="100%" role="img" aria-label="Biểu đồ xu hướng tiến bộ"><defs><linearGradient id="mlTrendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.34"/><stop offset="100%" stop-color="#6366f1" stop-opacity="0.02"/></linearGradient></defs><rect width="{w:.0}" height="{h:.0}" rx="12" fill="{bg}"/>"##
    );

    if pts.is_empty() {
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="12" font-family="system-ui,sans-serif">Chưa có lịch sử điểm</text></svg>"#,
            w * 0.5,
            h * 0.5
        ));
        return svg;
    }

    let max_val = pts
        .iter()
        .map(|p| fin(p.value, 0.0).max(0.0))
        .fold(10.0_f64, f64::max);

    for step in 0..=4 {
        let frac = step as f64 / 4.0;
        let gy = pad_t + ph - frac * ph;
        svg.push_str(&format!(
            r#"<line x1="{pad_l:.1}" y1="{gy:.1}" x2="{:.1}" y2="{gy:.1}" stroke="{grid}" stroke-dasharray="3 3"/>"#,
            pad_l + pw
        ));
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="end" fill="{txt}" font-size="10" font-family="ui-monospace,monospace">{:.0}</text>"#,
            pad_l - 6.0,
            gy + 3.5,
            max_val * frac
        ));
    }

    let den = (pts.len().saturating_sub(1)).max(1) as f64;
    let mut line_path = String::new();
    let mut coords: Vec<(f64, f64, &BarDatum)> = Vec::with_capacity(pts.len());
    for (i, d) in pts.iter().enumerate() {
        let x = pad_l + (i as f64 / den) * pw;
        let v = clamp_f(fin(d.value, 0.0), 0.0, max_val);
        let y = pad_t + ph - safe_div(v, max_val, 0.0) * ph;
        if i == 0 {
            line_path.push_str(&format!("M {x:.1} {y:.1}"));
        } else {
            line_path.push_str(&format!(" L {x:.1} {y:.1}"));
        }
        coords.push((x, y, d));
    }

    if let (Some(first), Some(last)) = (coords.first(), coords.last()) {
        let area_path = format!(
            "{line_path} L {:.1} {:.1} L {:.1} {:.1} Z",
            last.0,
            pad_t + ph,
            first.0,
            pad_t + ph
        );
        svg.push_str(&format!(r#"<path d="{area_path}" fill="url(#mlTrendFill)"/>"#));
    }
    svg.push_str(&format!(
        r##"<path d="{line_path}" fill="none" stroke="#6366f1" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>"##
    ));

    let label_step = if pts.len() > 10 { 2 } else { 1 };
    for (i, &(x, y, d)) in coords.iter().enumerate() {
        svg.push_str(&format!(
            r##"<circle cx="{x:.1}" cy="{y:.1}" r="4.2" fill="#6366f1" stroke="{bg}" stroke-width="2"><title>{}: {:.2}</title></circle>"##,
            esc_xml(&d.label),
            fin(d.value, 0.0)
        ));
        if i % label_step == 0 {
            let short_lbl: String = d.label.chars().take(7).collect();
            svg.push_str(&format!(
                r#"<text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="10" font-family="system-ui,sans-serif">{}</text>"#,
                pad_t + ph + 16.0,
                esc_xml(&short_lbl)
            ));
        }
    }

    svg.push_str("</svg>");
    svg
}

// ============================================================================
// 2. CS Logic Gate SVG & 5-Stage CPU Pipeline State Compiler
// ============================================================================

#[derive(Debug, Deserialize)]
struct GateDef {
    id: String,
    kind: String,
    inputs: Vec<String>,
    x: f64,
    y: f64,
}

#[derive(Debug, Deserialize)]
struct CircuitPresetIn {
    #[serde(default)]
    inputs: Vec<String>,
    #[serde(default)]
    outputs: Vec<String>,
    #[serde(default)]
    gates: Vec<GateDef>,
}

/// Compiles interactive SVG schematic for logic gate circuits (Full Adder, Half Adder, MUX 2:1).
pub fn lab_cs_logic_gate_svg_wasm_impl(
    preset_json: &str,
    signals_json: &str,
    is_dark: bool,
) -> String {
    let Ok(preset) = serde_json::from_str::<CircuitPresetIn>(preset_json) else {
        return r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 580 245"></svg>"#.into();
    };
    let signals: HashMap<String, bool> = serde_json::from_str(signals_json).unwrap_or_default();

    let bg = if is_dark { "#020617" } else { "#f8fafc" };
    let wire_off = if is_dark { "#334155" } else { "#94a3b8" };
    let gate_bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let txt = if is_dark { "#e2e8f0" } else { "#0f172a" };

    let mut coords: HashMap<String, (f64, f64)> = HashMap::new();
    for (idx, name) in preset.inputs.iter().enumerate() {
        let y = if preset.inputs.len() == 2 {
            86.0 + idx as f64 * 94.0
        } else {
            62.0 + idx as f64 * 64.0
        };
        coords.insert(name.clone(), (54.0, y));
    }
    for g in &preset.gates {
        coords.insert(g.id.clone(), (g.x, g.y));
    }

    let mut svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 580 245" width="100%" height="100%"><rect width="580" height="245" rx="12" fill="{bg}"/>"#
    );

    // Wires
    for g in &preset.gates {
        for (s_idx, src) in g.inputs.iter().enumerate() {
            if let Some(&(x1, y1)) = coords.get(src) {
                let x2 = g.x - 32.0;
                let y2 = g.y + if g.inputs.len() == 1 { 0.0 } else if s_idx == 0 { -10.0 } else { 10.0 };
                let high = signals.get(src).copied().unwrap_or(false);
                let mid_x = (x1 + 28.0 + x2) * 0.5;
                let stroke = if high { "#10b981" } else { wire_off };
                let sw = if high { 3.0 } else { 1.8 };
                svg.push_str(&format!(
                    r#"<path d="M {:.1} {:.1} L {mid_x:.1} {:.1} L {mid_x:.1} {y2:.1} L {x2:.1} {y2:.1}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round"/>"#,
                    x1 + 28.0,
                    y1,
                    y1
                ));
            }
        }
    }

    // Input nodes (interactive click target via data-toggle-input)
    for name in &preset.inputs {
        if let Some(&(x, y)) = coords.get(name) {
            let high = signals.get(name).copied().unwrap_or(false);
            let fill = if high { "#10b981" } else { wire_off };
            svg.push_str(&format!(
                r##"<g data-toggle-input="{}" style="cursor:pointer"><rect x="{:.1}" y="{:.1}" width="54" height="26" rx="8" fill="{fill}"/><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="ui-monospace,monospace">{}={}</text></g>"##,
                esc_xml(name),
                x - 27.0,
                y - 13.0,
                y + 4.0,
                esc_xml(name),
                if high { 1 } else { 0 }
            ));
        }
    }

    // Logic gates
    for g in &preset.gates {
        let high = signals.get(&g.id).copied().unwrap_or(false);
        let border = if high { "#10b981" } else { "#6366f1" };
        svg.push_str(&format!(
            r#"<rect x="{:.1}" y="{:.1}" width="64" height="36" rx="8" fill="{gate_bg}" stroke="{border}" stroke-width="2.2"/><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="11" font-weight="700" font-family="ui-monospace,monospace">{}</text><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="{border}" font-size="9" font-family="ui-monospace,monospace">{}</text>"#,
            g.x - 32.0,
            g.y - 18.0,
            g.x,
            g.y - 1.0,
            esc_xml(&g.kind),
            g.x,
            g.y + 12.0,
            esc_xml(&g.id)
        ));
    }

    // Output LEDs
    for (idx, out_id) in preset.outputs.iter().enumerate() {
        let high = signals.get(out_id).copied().unwrap_or(false);
        let ox = 528.0;
        let oy = if preset.outputs.len() == 1 { 122.0 } else { 78.0 + idx as f64 * 90.0 };
        if let Some(&(gx, gy)) = coords.get(out_id) {
            let stroke = if high { "#10b981" } else { wire_off };
            svg.push_str(&format!(
                r#"<path d="M {:.1} {gy:.1} L {:.1} {oy:.1}" fill="none" stroke="{stroke}" stroke-width="{}"/>"#,
                gx + 32.0,
                ox - 20.0,
                if high { 3.0 } else { 1.8 }
            ));
        }
        let led = if high { "#10b981" } else { "#334155" };
        svg.push_str(&format!(
            r##"<circle cx="{ox:.1}" cy="{oy:.1}" r="18" fill="{led}" stroke="{txt}" stroke-width="1.5"/><text x="{ox:.1}" y="{:.1}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700" font-family="ui-monospace,monospace">{}</text><text x="{ox:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="10" font-family="ui-monospace,monospace">{}</text>"##,
            oy + 4.0,
            if high { 1 } else { 0 },
            oy + 32.0,
            esc_xml(out_id)
        ));
    }

    svg.push_str("</svg>");
    svg
}

/// Computes the 5-stage RISC CPU pipeline execution grid for a given clock cycle (1..=9).
pub fn lab_cs_cpu_pipeline_json_impl(cycle: u32) -> String {
    let c = cycle.clamp(1, 9) as i32;
    let stages = [
        ("IF", "IF · Fetch", "Nạp lệnh từ bộ nhớ theo thanh ghi PC"),
        ("ID", "ID · Decode", "Giải mã Opcode & đọc thanh ghi nguồn"),
        ("EX", "EX · Execute", "ALU thực hiện phép toán / tính địa chỉ"),
        ("MEM", "MEM · Memory", "Truy cập RAM (LOAD / STORE)"),
        ("WB", "WB · Writeback", "Ghi kết quả ngược về Register File"),
    ];
    let program = [
        ("LOAD R1, [0x10]", "R1 ← 14"),
        ("LOAD R2, [0x14]", "R2 ← 28"),
        ("ADD  R3, R1, R2", "R3 ← 42"),
        ("SUB  R4, R3, #7", "R4 ← 35"),
        ("STORE R4, [0x20]", "MEM[0x20] ← 35"),
    ];

    let rows: Vec<Value> = program
        .iter()
        .enumerate()
        .map(|(i, &(code, result))| {
            let stage_idx = c - 1 - (i as i32);
            let active_stage = if (0..5).contains(&stage_idx) {
                Some(stages[stage_idx as usize].0)
            } else {
                None
            };
            let retired = stage_idx >= 5;
            json!({
                "index": i,
                "code": code,
                "result": result,
                "activeStage": active_stage,
                "retired": retired,
            })
        })
        .collect();

    json!({
        "cycle": c,
        "stages": stages.iter().map(|&(id, title, desc)| json!({ "id": id, "title": title, "desc": desc })).collect::<Vec<_>>(),
        "instructions": rows,
        "completedCount": rows.iter().filter(|r| r["retired"] == true).count(),
    })
    .to_string()
}

// ============================================================================
// 3. CS Graph & Segment-Tree SVG Compilers
// ============================================================================

#[derive(Debug, Deserialize)]
struct GraphSvgReq {
    #[serde(default)]
    current_node: Option<usize>,
    #[serde(default)]
    visited_nodes: Vec<usize>,
    #[serde(default)]
    path_nodes: Vec<usize>,
    #[serde(default)]
    distances: Vec<Option<i64>>,
    #[serde(default)]
    start_node: Option<usize>,
    #[serde(default)]
    goal_node: Option<usize>,
    #[serde(default)]
    is_dark: bool,
}

/// Renders the interactive 6-node weighted directed/undirected traversal SVG for CS Graph labs.
pub fn lab_cs_graph_svg_wasm_impl(req_json: &str) -> String {
    let req: GraphSvgReq = serde_json::from_str(req_json).unwrap_or(GraphSvgReq {
        current_node: None,
        visited_nodes: vec![],
        path_nodes: vec![],
        distances: vec![],
        start_node: None,
        goal_node: None,
        is_dark: false,
    });
    const POS: [(f64, f64); 6] = [
        (90.0, 155.0),
        (215.0, 65.0),
        (215.0, 245.0),
        (370.0, 65.0),
        (370.0, 245.0),
        (495.0, 155.0),
    ];
    const EDGES: [(usize, usize, i64); 9] = [
        (0, 1, 4), (0, 2, 2), (1, 2, 1), (1, 3, 5),
        (2, 3, 8), (2, 4, 10), (3, 4, 2), (3, 5, 6), (4, 5, 3),
    ];
    let bg = if req.is_dark { "#020617" } else { "#f8fafc" };
    let edge_col = if req.is_dark { "#334155" } else { "#cbd5e1" };
    let txt = if req.is_dark { "#e2e8f0" } else { "#0f172a" };

    let mut svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 585 310" width="100%" height="100%"><rect width="585" height="310" rx="12" fill="{bg}"/>"#
    );

    for &(u, v, w) in &EDGES {
        let (x1, y1) = POS[u];
        let (x2, y2) = POS[v];
        let on_path = req
            .path_nodes
            .windows(2)
            .any(|pair| (pair[0] == u && pair[1] == v) || (pair[0] == v && pair[1] == u));
        let col = if on_path { "#10b981" } else { edge_col };
        let sw = if on_path { 4.0 } else { 2.0 };
        let mx = (x1 + x2) * 0.5;
        let my = (y1 + y2) * 0.5;
        svg.push_str(&format!(
            r#"<line x1="{x1:.1}" y1="{y1:.1}" x2="{x2:.1}" y2="{y2:.1}" stroke="{col}" stroke-width="{sw}"/><circle cx="{mx:.1}" cy="{my:.1}" r="11" fill="{bg}" stroke="{col}" stroke-width="1.2"/><text x="{mx:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="10" font-weight="700" font-family="ui-monospace,monospace">{w}</text>"#,
            my + 3.5
        ));
    }

    for (idx, &(x, y)) in POS.iter().enumerate() {
        let is_cur = req.current_node == Some(idx);
        let on_path = req.path_nodes.contains(&idx);
        let visited = req.visited_nodes.contains(&idx);
        let fill = if is_cur {
            "#f59e0b"
        } else if on_path {
            "#10b981"
        } else if visited {
            "#0ea5e9"
        } else if req.is_dark {
            "#1e293b"
        } else {
            "#ffffff"
        };
        let node_txt = if is_cur || on_path || visited { "#ffffff" } else { txt };
        let ring_col = if req.start_node == Some(idx) {
            "#22c55e"
        } else if req.goal_node == Some(idx) {
            "#f43f5e"
        } else {
            txt
        };
        let ring_w = if req.start_node == Some(idx) || req.goal_node == Some(idx) {
            3.0
        } else {
            1.8
        };
        let dist_lbl = req
            .distances
            .get(idx)
            .and_then(|d| *d)
            .map(|d| format!("d={d}"))
            .unwrap_or_else(|| "d=∞".into());
        svg.push_str(&format!(
            r#"<g data-node-id="{idx}" style="cursor:pointer"><circle cx="{x:.1}" cy="{y:.1}" r="22" fill="{fill}" stroke="{ring_col}" stroke-width="{ring_w}"/><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{node_txt}" font-size="13" font-weight="700" font-family="ui-monospace,monospace">{idx}</text><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="10" font-family="ui-monospace,monospace">{dist_lbl}</text></g>"#,
            y + 4.5,
            y + 37.0
        ));
    }

    svg.push_str("</svg>");
    svg
}

// ============================================================================
// 4. Literary Studio Freytag Arc SVG, Character Web SVG & Markdown Exporter
// ============================================================================

/// Renders the Freytag dramatic narrative-arc SVG (`viewBox="0 0 600 230"`).
pub fn lab_lit_arc_svg_wasm_impl(nodes_json: &str, selected_id: &str, is_dark: bool) -> String {
    let nodes: Vec<Value> = serde_json::from_str(nodes_json).unwrap_or_default();
    let bg = if is_dark { "#0f172a" } else { "#faf5ff" };
    let grid = if is_dark { "#1e293b" } else { "#e9d5ff" };
    let txt = if is_dark { "#e2e8f0" } else { "#3b0764" };

    let mut svg = format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 230" width="100%" height="100%"><rect width="600" height="230" rx="12" fill="{bg}"/>"#
    );
    for y in [50.0, 110.0, 170.0] {
        svg.push_str(&format!(
            r#"<line x1="24" y1="{y:.0}" x2="576" y2="{y:.0}" stroke="{grid}" stroke-dasharray="4 4"/>"#
        ));
    }

    let pts: Vec<(f64, f64, String, String, f64)> = nodes
        .iter()
        .enumerate()
        .map(|(i, n)| {
            let t = clamp_f(n.get("tension").and_then(Value::as_f64).unwrap_or(50.0), 0.0, 100.0);
            let x = 64.0 + i as f64 * 116.0;
            let y = 205.0 - t * 1.65;
            (
                x,
                y,
                n.get("id").and_then(Value::as_str).unwrap_or("").to_string(),
                n.get("stage").and_then(Value::as_str).unwrap_or("").to_string(),
                t,
            )
        })
        .collect();

    if !pts.is_empty() {
        let d: String = pts
            .iter()
            .enumerate()
            .map(|(i, &(x, y, _, _, _))| format!("{} {x:.1} {y:.1}", if i == 0 { "M" } else { "L" }))
            .collect::<Vec<_>>()
            .join(" ");
        svg.push_str(&format!(r##"<path d="{d}" fill="none" stroke="#a855f7" stroke-width="3.2"/>"##));
    }

    for (x, y, id, stage, tension) in &pts {
        let is_sel = id == selected_id;
        let fill = if is_sel { "#a855f7" } else if is_dark { "#1e293b" } else { "#ffffff" };
        let num_col = if is_sel { "#ffffff" } else { "#a855f7" };
        let halo = if is_sel {
            format!(r#"<circle cx="{x:.1}" cy="{y:.1}" r="20" fill="rgba(168,85,247,0.22)"/>"#)
        } else {
            String::new()
        };
        svg.push_str(&format!(
            r##"<g data-arc-id="{}" style="cursor:pointer">{halo}<circle cx="{x:.1}" cy="{y:.1}" r="11" fill="{fill}" stroke="#a855f7" stroke-width="2.5"/><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{num_col}" font-size="10" font-weight="800" font-family="ui-monospace,monospace">{}</text><text x="{x:.1}" y="220" text-anchor="middle" fill="{}" font-size="10" font-weight="700" font-family="system-ui,sans-serif">{}</text><text x="{x:.1}" y="{:.1}" text-anchor="middle" fill="{txt}" font-size="9" font-family="ui-monospace,monospace">{:.0}%</text></g>"##,
            esc_xml(id),
            y + 4.0,
            esc_xml(id),
            if is_sel { "#a855f7" } else { txt },
            esc_xml(stage),
            y - 16.0,
            tension
        ));
    }

    svg.push_str("</svg>");
    svg
}

/// Compiles structured Markdown outline export for `LitMindmapStudioEngine.tsx`.
pub fn lab_lit_export_markdown_wasm_impl(item_json: &str, profile_json: &str) -> String {
    let item: Value = serde_json::from_str(item_json).unwrap_or(Value::Null);
    let profile: Value = serde_json::from_str(profile_json).unwrap_or(Value::Null);
    let mut lines = vec![
        format!("# {}", item.get("title").and_then(Value::as_str).unwrap_or("Sơ đồ Ngữ văn")),
        format!(
            "- **Chương:** {} (Lớp {})",
            item.get("chapter").and_then(Value::as_str).unwrap_or(""),
            item.get("grade").and_then(Value::as_i64).unwrap_or(12)
        ),
        format!("- **Tóm tắt:** {}", item.get("summary").and_then(Value::as_str).unwrap_or("")),
        String::new(),
        "## 1. Biểu đồ cốt truyện / Tiến trình cảm xúc".to_string(),
    ];
    if let Some(arcs) = profile.get("arcNodes").and_then(Value::as_array) {
        for n in arcs {
            lines.push(format!(
                "- **{} — {}** (Cao trào {}%): {}",
                n["stage"].as_str().unwrap_or(""),
                n["title"].as_str().unwrap_or(""),
                n["tension"].as_f64().unwrap_or(0.0).round() as i64,
                n["detail"].as_str().unwrap_or("")
            ));
        }
    }
    lines.push(String::new());
    lines.push("## 2. Sơ đồ nhân vật & Hình tượng".to_string());
    if let Some(chars) = profile.get("charNodes").and_then(Value::as_array) {
        for c in chars {
            lines.push(format!(
                "- **{}** ({}): {}",
                c["name"].as_str().unwrap_or(""),
                c["role"].as_str().unwrap_or(""),
                c["traits"].as_str().unwrap_or("")
            ));
        }
    }
    lines.push(String::new());
    lines.push("## 3. Phân tích nghệ thuật & Biện pháp tu từ".to_string());
    if let Some(rhets) = profile.get("rhetorics").and_then(Value::as_array) {
        for r in rhets {
            lines.push(format!(
                "- “{}” → *{}*: {}",
                r["phrase"].as_str().unwrap_or(""),
                r["device"].as_str().unwrap_or(""),
                r["effect"].as_str().unwrap_or("")
            ));
        }
    }
    lines.join("\n")
}

// ============================================================================
// 5. Language IPA Acoustic Waveform + 6-Tone F0 & Biology Circulation Scene2D
// ============================================================================

#[derive(Debug, Deserialize)]
struct LangAcousticReq {
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_160")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default)]
    ipa: String,
    #[serde(default)]
    tone_desc: String,
    #[serde(default = "def_145")]
    f0_base: f64,
    #[serde(default)]
    formants: Vec<f64>,
    #[serde(default)]
    wave: Vec<f64>,
    #[serde(default)]
    f0: Vec<f64>,
}

fn def_640() -> f64 { 640.0 }
fn def_160() -> f64 { 160.0 }
fn def_145() -> f64 { 145.0 }

/// Compiles IPA acoustic formant waveform & Vietnamese 6-tone F0 pitch contour Canvas2D scene.
pub fn lab_lang_acoustic_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<LangAcousticReq>(req_json) else {
        return Scene2D::new(640.0, 160.0).to_json();
    };
    let w = clamp_f(req.width, 280.0, 1600.0);
    let h = clamp_f(req.height, 140.0, 600.0);
    let t = fin(req.time, 0.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#020617" } else { "#f8fafc" });

    let mid_x = w * 0.52;
    let label_col = if req.is_dark { "#94a3b8" } else { "#475569" };
    let grid_col = if req.is_dark { "#1e293b" } else { "#cbd5e1" };
    let f1 = req.formants.first().copied().unwrap_or(500.0);
    let f2 = req.formants.get(1).copied().unwrap_or(1500.0);

    s.text(
        10.0,
        16.0,
        format!("Sóng âm thanh /{}/ (F1={:.0}Hz · F2={:.0}Hz)", req.ipa, f1, f2),
        label_col,
        Some("bold 10px ui-sans-serif, system-ui"),
        None,
    );

    let wy = h * 0.56;
    s.line(10.0, wy, mid_x - 10.0, wy, grid_col, 1.0);
    if !req.wave.is_empty() {
        let shift = (t * 48.0).floor() as usize;
        let len = req.wave.len();
        let den = (len.saturating_sub(1)).max(1) as f64;
        let mut pts = Vec::with_capacity(len);
        for i in 0..len {
            let amp = fin(req.wave[(i + shift) % len], 0.0);
            let x = 10.0 + (i as f64 / den) * (mid_x - 20.0).max(40.0);
            let y = wy - amp * (h * 0.34);
            pts.push([x, y]);
        }
        s.polyline(pts, Some("#f43f5e"), 2.0, false, None);
    }

    let rx = mid_x + 12.0;
    let rw = (w - rx - 12.0).max(60.0);
    let rh = (h - 40.0).max(40.0);
    s.text(
        rx,
        16.0,
        format!("Đường nét cao độ F0 ({})", req.tone_desc),
        label_col,
        Some("bold 10px ui-sans-serif, system-ui"),
        None,
    );
    s.stroke_rect(rx, 26.0, rw, rh, grid_col, 1.0);

    if !req.f0.is_empty() {
        let min_f = req.f0_base * 0.45;
        let max_f = req.f0_base * 1.65;
        let den = (req.f0.len().saturating_sub(1)).max(1) as f64;
        let mut f_pts = Vec::with_capacity(req.f0.len());
        for (i, &hz) in req.f0.iter().enumerate() {
            let x = rx + (i as f64 / den) * rw;
            let norm = clamp_f(safe_div(hz - min_f, max_f - min_f, 0.5), 0.0, 1.0);
            let y = 26.0 + rh - norm * rh;
            f_pts.push([x, y]);
        }
        s.polyline(f_pts, Some("#38bdf8"), 2.6, false, None);
    }

    s.to_json()
}

#[derive(Debug, Deserialize)]
struct BioCircReq {
    #[serde(default = "def_640")]
    width: f64,
    #[serde(default = "def_340")]
    height: f64,
    #[serde(default)]
    time: f64,
    #[serde(default)]
    is_dark: bool,
    #[serde(default = "def_72")]
    heart_rate_bpm: f64,
}

fn def_340() -> f64 { 340.0 }
fn def_72() -> f64 { 72.0 }

/// Compiles dual-loop pulmonary & systemic blood circulation Canvas2D scene (`BioCellAnatomy3DEngine.tsx`).
pub fn lab_bio_circulation_frame_json_impl(req_json: &str) -> String {
    let Ok(req) = serde_json::from_str::<BioCircReq>(req_json) else {
        return Scene2D::new(640.0, 340.0).to_json();
    };
    let w = clamp_f(req.width, 320.0, 1600.0);
    let h = clamp_f(req.height, 240.0, 1000.0);
    let t = fin(req.time, 0.0);
    let bpm = clamp_f(req.heart_rate_bpm, 40.0, 180.0);
    let mut s = Scene2D::new(w, h);
    s.clear(if req.is_dark { "#020617" } else { "#f8fafc" });

    let ink = if req.is_dark { "#e2e8f0" } else { "#0f172a" };
    let cx = w * 0.5;
    let cy = h * 0.52;
    let pulse = 1.0 + 0.07 * (t * (bpm / 60.0) * 2.0 * PI).sin().max(0.0);

    // Lungs (top) & Body capillary bed (bottom)
    s.circle(cx - 56.0, 56.0, 26.0, Some("rgba(56,189,248,0.22)"), Some("#38bdf8"), 2.0);
    s.circle(cx + 56.0, 56.0, 26.0, Some("rgba(56,189,248,0.22)"), Some("#38bdf8"), 2.0);
    s.text(cx, 59.0, "Phổi (O₂ ↑ / CO₂ ↓)", ink, Some("bold 11px sans-serif"), Some("center"));

    s.stroke_rect(cx - 88.0, h - 54.0, 176.0, 34.0, "#10b981", 2.0);
    s.text(cx, h - 33.0, "Mao mạch cơ thể", ink, Some("bold 11px sans-serif"), Some("center"));

    // Pulmonary & systemic vessels (deoxygenated blue on right, oxygenated red on left)
    let r_loop = vec![[cx + 30.0, cy - 16.0], [cx + 125.0, cy - 16.0], [cx + 125.0, 56.0], [cx + 82.0, 56.0]];
    let l_loop = vec![[cx - 82.0, 56.0], [cx - 125.0, 56.0], [cx - 125.0, cy - 16.0], [cx - 30.0, cy - 16.0]];
    let sys_out = vec![[cx - 30.0, cy + 20.0], [cx - 145.0, cy + 20.0], [cx - 145.0, h - 37.0], [cx - 88.0, h - 37.0]];
    let sys_in = vec![[cx + 88.0, h - 37.0], [cx + 145.0, h - 37.0], [cx + 145.0, cy + 20.0], [cx + 30.0, cy + 20.0]];

    s.polyline(r_loop, Some("#3b82f6"), 4.0, false, None);
    s.polyline(l_loop, Some("#ef4444"), 4.0, false, None);
    s.polyline(sys_out, Some("#ef4444"), 4.5, false, None);
    s.polyline(sys_in, Some("#3b82f6"), 4.5, false, None);

    // 4-chamber heart box scaled with heartbeat pulse
    let hw = 44.0 * pulse;
    let hh = 34.0 * pulse;
    s.rect(cx - hw, cy - hh, hw - 2.0, hh - 2.0, "rgba(239,68,68,0.85)");
    s.rect(cx + 2.0, cy - hh, hw - 2.0, hh - 2.0, "rgba(59,130,246,0.85)");
    s.rect(cx - hw, cy + 2.0, hw - 2.0, hh - 2.0, "rgba(220,38,38,0.92)");
    s.rect(cx + 2.0, cy + 2.0, hw - 2.0, hh - 2.0, "rgba(37,99,235,0.92)");

    s.text(cx - hw * 0.5, cy - hh * 0.4, "Tâm nhĩ T", "#ffffff", Some("bold 9px sans-serif"), Some("center"));
    s.text(cx + hw * 0.5, cy - hh * 0.4, "Tâm nhĩ P", "#ffffff", Some("bold 9px sans-serif"), Some("center"));
    s.text(cx - hw * 0.5, cy + hh * 0.55, "Tâm thất T", "#ffffff", Some("bold 9px sans-serif"), Some("center"));
    s.text(cx + hw * 0.5, cy + hh * 0.55, "Tâm thất P", "#ffffff", Some("bold 9px sans-serif"), Some("center"));

    // Animated blood corpuscles along vessels
    let speed = bpm / 72.0;
    for i in 0..5 {
        let u = safe_mod(t * 0.35 * speed + i as f64 * 0.2, 1.0, 0.0);
        // Oxygenated arterial drop left side
        s.circle(cx - 145.0, cy + 20.0 + u * (h - 57.0 - cy), 4.5, Some("#fca5a5"), None, 0.0);
        // Deoxygenated venous rise right side
        s.circle(cx + 145.0, h - 37.0 - u * (h - 57.0 - cy), 4.5, Some("#93c5fd"), None, 0.0);
    }

    let cardiac_output = r2((bpm * 70.0) / 1000.0);
    s.text(
        14.0,
        22.0,
        format!("Nhịp tim: {:.0} lần/phút · Cung lượng tim: {:.2} L/phút", bpm, cardiac_output),
        ink,
        Some("bold 11px ui-monospace, monospace"),
        None,
    );
    s.hud = Some(json!({ "bpm": bpm.round(), "cardiacOutputLMin": cardiac_output }));
    s.to_json()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_wave4_svg_charts_and_lab_scenes_without_nan() {
        let bar = analytics_bar_chart_svg_wasm_impl(
            r#"[{"label":"C1","value":85},{"label":"C2","value":40}]"#,
            560,
            240,
            false,
        );
        assert!(bar.starts_with("<svg"));
        assert!(bar.contains("C1"));

        let area = analytics_trend_area_svg_wasm_impl(
            r#"[{"label":"Đ1","value":7.5},{"label":"Đ2","value":9.0}]"#,
            560,
            220,
            true,
        );
        assert!(area.starts_with("<svg"));

        let pipe: Value = serde_json::from_str(&lab_cs_cpu_pipeline_json_impl(5)).unwrap();
        assert_eq!(pipe["cycle"], 5);
        assert_eq!(pipe["instructions"].as_array().unwrap().len(), 5);

        let graph = lab_cs_graph_svg_wasm_impl(r#"{"current_node":2,"visited_nodes":[0,2],"path_nodes":[0,2,4,5]}"#);
        assert!(graph.starts_with("<svg"));

        let circ = lab_bio_circulation_frame_json_impl(r#"{"heart_rate_bpm":84,"time":1.2}"#);
        assert!(!circ.contains("NaN"));
    }
}
