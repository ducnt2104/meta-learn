//! Interactive Lesson Studio Block Factory, Legacy/v2 Hydrator, Backend Serializer,
//! and Crisp Standalone SVG Chart Renderer (Bar, Line, Pie/Donut with Gridlines, Axes, Legend & Value Labels)
//! (1:1 parity with `frontend/src/components/InteractiveLessonStudio.tsx`).

use crate::mindmap_studio::mindmap::{normalize_mindmap_value, xml_escape};
use serde_json::{json, Map, Value};
use std::f64::consts::PI;

pub const CHART_COLORS: [&str; 6] = [
    "#4f46e5", "#10b981", "#f59e0b", "#0ea5e9", "#f43f5e", "#8b5cf6",
];

fn clean_seed(id_seed: &str) -> String {
    let trimmed = id_seed.trim();
    if trimmed.is_empty() {
        "0".to_string()
    } else {
        trimmed
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect()
    }
}

pub fn create_default_block_value(kind: &str, id_seed: &str) -> Value {
    let seed = clean_seed(id_seed);
    let blk_id = if seed.starts_with("blk_") {
        seed.clone()
    } else {
        format!("blk_{}", seed)
    };

    match kind.trim() {
        "mindmap_tree" => json!({
            "id": blk_id,
            "type": "mindmap_tree",
            "title": "Sơ đồ tư duy bài học",
            "root": {
                "id": format!("mm_{}_root", seed),
                "label": "Chủ đề chính của bài",
                "summary": "Tóm tắt tổng quan nội dung bài giảng.",
                "color_group": "root",
                "children": [
                    {
                        "id": format!("mm_{}_1", seed),
                        "label": "Ý chính 1",
                        "summary": "Giải thích ngắn gọn ý 1.",
                        "color_group": "emerald",
                        "children": []
                    },
                    {
                        "id": format!("mm_{}_2", seed),
                        "label": "Ý chính 2",
                        "summary": "Giải thích ngắn gọn ý 2.",
                        "color_group": "sky",
                        "children": []
                    }
                ]
            }
        }),
        "data_chart" => json!({
            "id": blk_id,
            "type": "data_chart",
            "title": "Bảng số liệu & Biểu đồ minh họa",
            "chart_kind": "bar",
            "series_name": "Giá trị đo",
            "chart_rows": [
                { "label": "Lần 1", "value": 12 },
                { "label": "Lần 2", "value": 19 },
                { "label": "Lần 3", "value": 25 },
                { "label": "Lần 4", "value": 31 }
            ]
        }),
        "interactive_model" => json!({
            "id": blk_id,
            "type": "interactive_model",
            "title": "Mô hình trực quan tương tác",
            "model_preset": "3d:geometry:pyramid"
        }),
        "quick_check" => json!({
            "id": blk_id,
            "type": "quick_check",
            "title": "Câu hỏi kiểm tra nhanh",
            "questions": [
                {
                    "id": format!("q_{}_0", seed),
                    "question_kind": "mcq",
                    "content": "Chọn khẳng định đúng nhất sau khi học phần trên:",
                    "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
                    "correct_index": 0,
                    "accepted_answer": "",
                    "explanation": "Giải thích ngắn gọn vì sao phương án này đúng."
                }
            ]
        }),
        _ => json!({
            "id": blk_id,
            "type": "markdown_formula",
            "title": "Kiến thức trọng tâm & Công thức",
            "markdown": "### Khái niệm cốt lõi\nTrình bày nội dung bài học rõ ràng, hỗ trợ công thức toán học như $E = mc^2$ hoặc:\n$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
            "key_formulas": ["F = m \\cdot a"]
        }),
    }
}

pub fn lesson_studio_default_block_json_impl(kind: &str, id_seed: &str) -> String {
    create_default_block_value(kind, id_seed).to_string()
}

/// Hydrates `StudioBlock[]` from either v2 backend lesson blocks or legacy `content_markdown` / `mindmap_tree`.
pub fn lesson_studio_hydrate_blocks_json_impl(lesson_json: &str) -> String {
    let parsed: Value = serde_json::from_str(lesson_json).unwrap_or(Value::Null);
    let Some(lesson) = parsed.as_object() else {
        return json!([create_default_block_value("markdown_formula", "0")]).to_string();
    };

    let raw_blocks = lesson
        .get("blocks")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    if raw_blocks.is_empty() {
        let mut fallback: Vec<Value> = Vec::new();
        if let Some(md) = lesson
            .get("content_markdown")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
        {
            let title = lesson
                .get("title")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or("Nội dung bài học");
            fallback.push(json!({
                "id": "blk_md_0",
                "type": "markdown_formula",
                "title": title,
                "markdown": md,
                "key_formulas": []
            }));
        }
        if let Some(mm) = lesson.get("mindmap_tree").filter(|v| v.is_object()) {
            let norm_mm = normalize_mindmap_value(mm, "root");
            fallback.push(json!({
                "id": "blk_mm_0",
                "type": "mindmap_tree",
                "title": "Sơ đồ tư duy",
                "root": norm_mm
            }));
        }
        if fallback.is_empty() {
            fallback.push(create_default_block_value("markdown_formula", "0"));
        }
        return serde_json::to_string(&fallback).unwrap_or_else(|_| "[]".to_string());
    }

    let hydrated: Vec<Value> = raw_blocks
        .iter()
        .enumerate()
        .map(|(idx, rb_val)| {
            let Some(rb) = rb_val.as_object() else {
                return create_default_block_value("markdown_formula", &idx.to_string());
            };
            let id = rb
                .get("id")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("blk_{}", idx));
            let t = rb
                .get("type")
                .and_then(Value::as_str)
                .unwrap_or("markdown_formula");
            let title = rb
                .get("title")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();

            if t == "mindmap_tree" || t == "mindmap" {
                let root_val = rb
                    .get("root")
                    .or_else(|| rb.get("mindmap_tree"))
                    .filter(|v| v.is_object())
                    .map(|v| serde_json::to_value(normalize_mindmap_value(v, "root")).unwrap_or(Value::Null))
                    .unwrap_or_else(|| {
                        create_default_block_value("mindmap_tree", &idx.to_string())["root"].clone()
                    });
                return json!({
                    "id": id,
                    "type": "mindmap_tree",
                    "title": if title.is_empty() { "Sơ đồ tư duy" } else { &title },
                    "root": root_val
                });
            }

            if t == "data_chart" {
                let cfg = rb.get("config").and_then(Value::as_object);
                let rows = cfg
                    .and_then(|c| c.get("rows"))
                    .and_then(Value::as_array)
                    .or_else(|| rb.get("chart_rows").and_then(Value::as_array))
                    .cloned()
                    .unwrap_or_else(|| {
                        create_default_block_value("data_chart", &idx.to_string())["chart_rows"]
                            .as_array()
                            .cloned()
                            .unwrap_or_default()
                    });
                let ck_raw = rb
                    .get("chart_kind")
                    .and_then(Value::as_str)
                    .or_else(|| cfg.and_then(|c| c.get("chart_kind")).and_then(Value::as_str))
                    .unwrap_or("bar");
                let chart_kind = match ck_raw {
                    "line" | "pie" => ck_raw,
                    _ => "bar",
                };
                let series_name = rb
                    .get("series_name")
                    .and_then(Value::as_str)
                    .or_else(|| cfg.and_then(|c| c.get("series_name")).and_then(Value::as_str))
                    .unwrap_or("Giá trị");

                return json!({
                    "id": id,
                    "type": "data_chart",
                    "title": if title.is_empty() { "Bảng số liệu & Biểu đồ" } else { &title },
                    "chart_kind": chart_kind,
                    "series_name": series_name,
                    "chart_rows": rows
                });
            }

            if t == "interactive_model" || t == "lab_embed" {
                let cfg = rb.get("model_3d_config").and_then(Value::as_object);
                let preset = cfg
                    .and_then(|c| c.get("preset"))
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .or_else(|| {
                        rb.get("model_preset")
                            .and_then(Value::as_str)
                            .filter(|s| !s.is_empty())
                    })
                    .or_else(|| {
                        rb.get("library_slug")
                            .and_then(Value::as_str)
                            .filter(|s| !s.is_empty())
                    })
                    .or_else(|| {
                        rb.get("lab_id")
                            .and_then(Value::as_str)
                            .filter(|s| !s.is_empty())
                    })
                    .unwrap_or("3d:geometry:pyramid");

                return json!({
                    "id": id,
                    "type": "interactive_model",
                    "title": if title.is_empty() { "Mô hình tương tác" } else { &title },
                    "model_preset": preset
                });
            }

            if t == "quick_check" || t == "quiz" {
                let questions: Vec<Value> = match rb.get("questions").and_then(Value::as_array) {
                    Some(q_arr) => q_arr
                        .iter()
                        .enumerate()
                        .map(|(qi, qv)| {
                            let qo = qv.as_object();
                            let qid = qo
                                .and_then(|o| o.get("id"))
                                .and_then(Value::as_str)
                                .filter(|s| !s.is_empty())
                                .map(|s| s.to_string())
                                .unwrap_or_else(|| format!("q_{}", qi));
                            let raw_opts = qo
                                .and_then(|o| o.get("options"))
                                .and_then(Value::as_array);
                            let explicit_kind = qo
                                .and_then(|o| o.get("question_kind"))
                                .and_then(Value::as_str);
                            let is_mcq = match explicit_kind {
                                Some("short") => false,
                                Some("mcq") => true,
                                _ => raw_opts.map(|a| !a.is_empty()).unwrap_or(false),
                            };
                            let options: Vec<String> = raw_opts
                                .map(|arr| {
                                    arr.iter()
                                        .map(|v| {
                                            v.as_str()
                                                .map(|s| s.to_string())
                                                .unwrap_or_else(|| v.to_string())
                                        })
                                        .collect()
                                })
                                .unwrap_or_else(|| {
                                    vec![
                                        "A".to_string(),
                                        "B".to_string(),
                                        "C".to_string(),
                                        "D".to_string(),
                                    ]
                                });
                            let correct_index = qo
                                .and_then(|o| o.get("correct_index"))
                                .and_then(Value::as_i64)
                                .unwrap_or(0);
                            let accepted_answer = qo
                                .and_then(|o| o.get("accepted_answer"))
                                .and_then(Value::as_str)
                                .unwrap_or("");
                            let content = qo
                                .and_then(|o| o.get("content"))
                                .and_then(Value::as_str)
                                .unwrap_or("");
                            let explanation = qo
                                .and_then(|o| o.get("explanation"))
                                .and_then(Value::as_str)
                                .unwrap_or("");

                            json!({
                                "id": qid,
                                "question_kind": if is_mcq { "mcq" } else { "short" },
                                "content": content,
                                "options": options,
                                "correct_index": correct_index,
                                "accepted_answer": accepted_answer,
                                "explanation": explanation
                            })
                        })
                        .collect(),
                    None => create_default_block_value("quick_check", &idx.to_string())["questions"]
                        .as_array()
                        .cloned()
                        .unwrap_or_default(),
                };

                return json!({
                    "id": id,
                    "type": "quick_check",
                    "title": if title.is_empty() { "Câu hỏi tương tác nhanh" } else { &title },
                    "questions": questions
                });
            }

            let markdown = rb
                .get("markdown")
                .or_else(|| rb.get("content"))
                .and_then(Value::as_str)
                .unwrap_or("");
            let key_formulas: Vec<String> = rb
                .get("key_formulas")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .map(|s| s.to_string())
                        .collect()
                })
                .unwrap_or_default();

            json!({
                "id": id,
                "type": "markdown_formula",
                "title": if title.is_empty() { "Văn bản & Công thức" } else { &title },
                "markdown": markdown,
                "key_formulas": key_formulas
            })
        })
        .collect();

    serde_json::to_string(&hydrated).unwrap_or_else(|_| "[]".to_string())
}

/// Serializes `StudioBlock[]` into the canonical backend persistence schema (`serializeBlocksForBackend`).
pub fn lesson_studio_serialize_blocks_json_impl(blocks_json: &str) -> String {
    let blocks: Vec<Value> = serde_json::from_str(blocks_json).unwrap_or_default();

    let serialized: Vec<Value> = blocks
        .iter()
        .enumerate()
        .filter_map(|(idx, b_val)| {
            let b = b_val.as_object()?;
            let id = b
                .get("id")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("blk_{}", idx));
            let t = b
                .get("type")
                .and_then(Value::as_str)
                .unwrap_or("markdown_formula");
            let title_val = b
                .get("title")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| Value::String(s.to_string()))
                .unwrap_or(Value::Null);

            let out = match t {
                "mindmap_tree" => {
                    let root = b
                        .get("root")
                        .filter(|v| v.is_object())
                        .cloned()
                        .unwrap_or_else(|| json!({ "id": "root", "label": "Sơ đồ", "children": [] }));
                    json!({
                        "type": "mindmap_tree",
                        "id": id,
                        "title": title_val,
                        "root": root
                    })
                }
                "data_chart" => {
                    let chart_kind = b
                        .get("chart_kind")
                        .and_then(Value::as_str)
                        .unwrap_or("bar");
                    let series_name = b
                        .get("series_name")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .unwrap_or("Giá trị");
                    let rows = b
                        .get("chart_rows")
                        .and_then(Value::as_array)
                        .cloned()
                        .unwrap_or_default();
                    json!({
                        "type": "data_chart",
                        "id": id,
                        "title": title_val,
                        "chart_kind": chart_kind,
                        "config": {
                            "series_name": series_name,
                            "rows": rows
                        }
                    })
                }
                "interactive_model" => {
                    let preset = b
                        .get("model_preset")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .unwrap_or("3d:geometry:pyramid");
                    let model_kind = if preset.starts_with("3d:") {
                        "3d_model"
                    } else {
                        "2d_sim"
                    };
                    json!({
                        "type": "interactive_model",
                        "id": id,
                        "title": title_val,
                        "model_kind": model_kind,
                        "library_slug": preset,
                        "model_3d_config": { "preset": preset }
                    })
                }
                "quick_check" => {
                    let qs: Vec<Value> = b
                        .get("questions")
                        .and_then(Value::as_array)
                        .map(|arr| {
                            arr.iter()
                                .enumerate()
                                .map(|(qi, qv)| {
                                    let qo = qv.as_object();
                                    let qid = qo
                                        .and_then(|o| o.get("id"))
                                        .and_then(Value::as_str)
                                        .unwrap_or("")
                                        .to_string();
                                    let final_qid = if qid.is_empty() {
                                        format!("q_{}", qi)
                                    } else {
                                        qid
                                    };
                                    let qkind = qo
                                        .and_then(|o| o.get("question_kind"))
                                        .and_then(Value::as_str)
                                        .unwrap_or("mcq");
                                    let opts = if qkind == "mcq" {
                                        qo.and_then(|o| o.get("options"))
                                            .and_then(Value::as_array)
                                            .cloned()
                                            .unwrap_or_default()
                                    } else {
                                        Vec::new()
                                    };
                                    json!({
                                        "id": final_qid,
                                        "content": qo.and_then(|o| o.get("content")).and_then(Value::as_str).unwrap_or(""),
                                        "options": opts,
                                        "correct_index": qo.and_then(|o| o.get("correct_index")).and_then(Value::as_i64).unwrap_or(0),
                                        "accepted_answer": qo.and_then(|o| o.get("accepted_answer")).and_then(Value::as_str).unwrap_or(""),
                                        "explanation": qo.and_then(|o| o.get("explanation")).and_then(Value::as_str).unwrap_or("")
                                    })
                                })
                                .collect()
                        })
                        .unwrap_or_default();

                    json!({
                        "type": "quick_check",
                        "id": id,
                        "title": title_val,
                        "questions": qs
                    })
                }
                _ => {
                    let markdown = b
                        .get("markdown")
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    let formulas: Vec<Value> = b
                        .get("key_formulas")
                        .and_then(Value::as_array)
                        .map(|arr| {
                            arr.iter()
                                .filter_map(Value::as_str)
                                .filter(|s| !s.trim().is_empty())
                                .map(|s| Value::String(s.to_string()))
                                .collect()
                        })
                        .unwrap_or_default();
                    json!({
                        "type": "markdown_formula",
                        "id": id,
                        "title": title_val,
                        "markdown": markdown,
                        "key_formulas": formulas
                    })
                }
            };
            Some(out)
        })
        .collect();

    serde_json::to_string(&serialized).unwrap_or_else(|_| "[]".to_string())
}

pub fn format_chart_number(v: f64) -> String {
    if !v.is_finite() {
        return "0".to_string();
    }
    let rounded = (v * 100.0).round() / 100.0;
    if (rounded - rounded.round()).abs() < 1e-6 {
        format!("{}", rounded.round() as i64)
    } else if ((rounded * 10.0) - (rounded * 10.0).round()).abs() < 1e-6 {
        format!("{:.1}", rounded)
    } else {
        format!("{:.2}", rounded)
    }
}

pub fn nice_axis_max(raw_max: f64) -> (f64, f64) {
    let safe = if raw_max.is_finite() && raw_max > 0.0 {
        raw_max
    } else {
        10.0
    };
    let exp = safe.log10().floor();
    let mag = 10.0_f64.powf(exp);
    let norm = safe / mag;
    let nice_step_norm = if norm <= 2.0 {
        0.5
    } else if norm <= 5.0 {
        1.0
    } else {
        2.0
    };
    let step = (nice_step_norm * mag).max(1e-6);
    let ticks = (safe / step).ceil().max(4.0);
    (ticks * step, step)
}

#[derive(Debug, Clone)]
pub struct ChartSeriesSpec {
    pub key: String,
    pub label: String,
    pub color: String,
    pub kind: String,
}

/// Shared high-precision SVG chart compiler supporting `bar`, `line`, `area`, `composed`, and `pie`/`donut`.
pub fn render_svg_chart_core(
    title: &str,
    unit: &str,
    chart_type: &str,
    x_key: &str,
    rows: &[Map<String, Value>],
    series: &[ChartSeriesSpec],
    is_dark: bool,
) -> String {
    let w = 640.0;
    let h = 280.0;
    let bg = if is_dark { "#0f172a" } else { "#ffffff" };
    let border = if is_dark { "#1e293b" } else { "#e2e8f0" };
    let grid_color = if is_dark { "#334155" } else { "#e2e8f0" };
    let axis_color = if is_dark { "#64748b" } else { "#94a3b8" };
    let text_primary = if is_dark { "#f8fafc" } else { "#0f172a" };
    let text_muted = if is_dark { "#94a3b8" } else { "#475569" };

    if rows.is_empty() || series.is_empty() {
        return format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 120" width="100%" height="120"><rect width="640" height="120" rx="12" fill="{bg}" stroke="{border}"/><text x="320" y="64" text-anchor="middle" fill="{text_muted}" font-size="12" font-family="Inter, system-ui, sans-serif">Chưa có dữ liệu biểu đồ</text></svg>"##
        );
    }

    let mut svg = String::with_capacity(4096);
    svg.push_str(&format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="{h:.0}">"#
    ));
    svg.push_str(&format!(
        r#"<rect x="0.5" y="0.5" width="{:.0}" height="{:.0}" rx="12" fill="{bg}" stroke="{border}"/>"#,
        w - 1.0,
        h - 1.0
    ));

    if !title.trim().is_empty() {
        svg.push_str(&format!(
            r#"<text x="20" y="24" fill="{text_primary}" font-size="13" font-weight="700" font-family="Inter, system-ui, sans-serif">{}</text>"#,
            xml_escape(title.trim())
        ));
    }
    if !unit.trim().is_empty() {
        svg.push_str(&format!(
            r#"<text x="620" y="24" text-anchor="end" fill="{text_muted}" font-size="11" font-family="Inter, system-ui, sans-serif">Đơn vị: {}</text>"#,
            xml_escape(unit.trim())
        ));
    }

    let kind = chart_type.trim().to_ascii_lowercase();
    if kind == "pie" || kind == "donut" {
        let s0 = &series[0];
        let vals: Vec<(String, f64)> = rows
            .iter()
            .enumerate()
            .map(|(idx, r)| {
                let lbl = r
                    .get(x_key)
                    .or_else(|| r.get("label"))
                    .or_else(|| r.get("name"))
                    .and_then(Value::as_str)
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| format!("Mục {}", idx + 1));
                let val = r
                    .get(&s0.key)
                    .or_else(|| r.get("value"))
                    .and_then(Value::as_f64)
                    .filter(|v| v.is_finite() && *v > 0.0)
                    .unwrap_or(0.0);
                (lbl, val)
            })
            .collect();

        let total: f64 = vals.iter().map(|(_, v)| *v).sum::<f64>().max(1e-9);
        let cx = 200.0;
        let cy = 152.0;
        let r_outer = 86.0;
        let r_inner = 42.0;

        let mut start_angle = -PI / 2.0;
        for (idx, (lbl, val)) in vals.iter().enumerate() {
            if *val <= 0.0 {
                continue;
            }
            let frac = (*val / total).clamp(0.0, 1.0);
            let sweep = (frac * 2.0 * PI).min(2.0 * PI - 1e-4);
            let end_angle = start_angle + sweep;
            let color = CHART_COLORS[idx % CHART_COLORS.len()];

            let x1 = cx + r_outer * start_angle.cos();
            let y1 = cy + r_outer * start_angle.sin();
            let x2 = cx + r_outer * end_angle.cos();
            let y2 = cy + r_outer * end_angle.sin();
            let ix2 = cx + r_inner * end_angle.cos();
            let iy2 = cy + r_inner * end_angle.sin();
            let ix1 = cx + r_inner * start_angle.cos();
            let iy1 = cy + r_inner * start_angle.sin();
            let large_arc = if sweep > PI { 1 } else { 0 };

            let d = format!(
                "M {:.2} {:.2} A {:.2} {:.2} 0 {} 1 {:.2} {:.2} L {:.2} {:.2} A {:.2} {:.2} 0 {} 0 {:.2} {:.2} Z",
                x1, y1, r_outer, r_outer, large_arc, x2, y2, ix2, iy2, r_inner, r_inner, large_arc, ix1, iy1
            );
            svg.push_str(&format!(
                r#"<path d="{d}" fill="{color}" stroke="{bg}" stroke-width="2"/>"#
            ));

            if frac >= 0.06 {
                let mid = start_angle + sweep * 0.5;
                let lx = cx + (r_outer + 18.0) * mid.cos();
                let ly = cy + (r_outer + 18.0) * mid.sin() + 4.0;
                let pct = (frac * 100.0).round() as i64;
                svg.push_str(&format!(
                    r#"<text x="{lx:.1}" y="{ly:.1}" text-anchor="middle" fill="{text_primary}" font-size="10.5" font-weight="600" font-family="Inter, system-ui, sans-serif">{pct}%</text>"#
                ));
            }

            // Right-pane legend row
            if idx < 8 {
                let leg_y = 62.0 + (idx as f64) * 24.0;
                let pct = (frac * 100.0).round() as i64;
                svg.push_str(&format!(
                    r#"<rect x="360" y="{:.1}" width="11" height="11" rx="3" fill="{color}"/>"#,
                    leg_y - 9.0
                ));
                svg.push_str(&format!(
                    r#"<text x="378" y="{leg_y:.1}" fill="{text_primary}" font-size="11.5" font-family="Inter, system-ui, sans-serif">{} — {} ({pct}%)</text>"#,
                    xml_escape(lbl),
                    format_chart_number(*val)
                ));
            }

            start_angle = end_angle;
        }

        // Center donut summary
        svg.push_str(&format!(
            r#"<text x="{cx:.1}" y="{:.1}" text-anchor="middle" fill="{text_muted}" font-size="10" font-family="Inter, system-ui, sans-serif">Tổng</text>"#,
            cy - 4.0
        ));
        svg.push_str(&format!(
            r#"<text x="{cx:.1}" y="{:.1}" text-anchor="middle" fill="{text_primary}" font-size="12.5" font-weight="700" font-family="Inter, system-ui, sans-serif">{}</text>"#,
            cy + 13.0,
            format_chart_number(total)
        ));
        svg.push_str("</svg>");
        return svg;
    }

    // Cartesian plot area (Bar / Line / Area / Composed)
    let plot_left = 56.0;
    let plot_right = 616.0;
    let plot_top = if title.trim().is_empty() { 26.0 } else { 44.0 };
    let plot_bottom = 226.0;
    let plot_w = plot_right - plot_left;
    let plot_h = plot_bottom - plot_top;

    let mut max_val = 0.0_f64;
    let mut min_val = 0.0_f64;
    for r in rows {
        for s in series {
            if let Some(v) = r
                .get(&s.key)
                .and_then(Value::as_f64)
                .filter(|v| v.is_finite())
            {
                max_val = max_val.max(v);
                min_val = min_val.min(v);
            }
        }
    }
    let (y_max, _step) = nice_axis_max(max_val.max(min_val.abs()));
    let y_min = if min_val < 0.0 { -y_max } else { 0.0 };
    let y_span = (y_max - y_min).max(1e-6);
    let map_y = |v: f64| -> f64 {
        let clamped = if v.is_finite() {
            v.clamp(y_min, y_max)
        } else {
            0.0
        };
        plot_bottom - ((clamped - y_min) / y_span) * plot_h
    };
    let zero_y = map_y(0.0);

    // 5 horizontal gridlines + Y tick labels
    let grid_steps = 4;
    for gi in 0..=grid_steps {
        let frac = (gi as f64) / (grid_steps as f64);
        let val = y_min + frac * y_span;
        let gy = plot_bottom - frac * plot_h;
        svg.push_str(&format!(
            r#"<line x1="{plot_left:.1}" y1="{gy:.1}" x2="{plot_right:.1}" y2="{gy:.1}" stroke="{grid_color}" stroke-dasharray="3 3" stroke-width="1"/>"#
        ));
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" text-anchor="end" fill="{text_muted}" font-size="10.5" font-family="Inter, system-ui, sans-serif">{}</text>"#,
            plot_left - 8.0,
            gy + 3.5,
            format_chart_number(val)
        ));
    }

    // X & Y baseline axes
    svg.push_str(&format!(
        r#"<line x1="{plot_left:.1}" y1="{plot_top:.1}" x2="{plot_left:.1}" y2="{plot_bottom:.1}" stroke="{axis_color}" stroke-width="1.2"/>"#
    ));
    svg.push_str(&format!(
        r#"<line x1="{plot_left:.1}" y1="{zero_y:.1}" x2="{plot_right:.1}" y2="{zero_y:.1}" stroke="{axis_color}" stroke-width="1.2"/>"#
    ));

    let n = rows.len();
    let slot_w = plot_w / (n.max(1) as f64);

    // X-axis category labels
    for (i, r) in rows.iter().enumerate() {
        let lbl = r
            .get(x_key)
            .or_else(|| r.get("label"))
            .or_else(|| r.get("name"))
            .and_then(Value::as_str)
            .unwrap_or("");
        let cx = plot_left + ((i as f64) + 0.5) * slot_w;
        let short_lbl: String = lbl.chars().take(14).collect();
        svg.push_str(&format!(
            r#"<text x="{cx:.1}" y="{:.1}" text-anchor="middle" fill="{text_muted}" font-size="11" font-family="Inter, system-ui, sans-serif">{}</text>"#,
            plot_bottom + 18.0,
            xml_escape(&short_lbl)
        ));
    }

    // Separate bar series vs line/area series
    let bar_series: Vec<(usize, &ChartSeriesSpec)> = series
        .iter()
        .enumerate()
        .filter(|(idx, s)| {
            if kind == "bar" {
                true
            } else if kind == "composed" {
                s.kind == "bar" || (*idx == 0 && s.kind != "line")
            } else {
                false
            }
        })
        .collect();

    if !bar_series.is_empty() {
        let b_count = bar_series.len() as f64;
        let group_w = (slot_w * 0.68).clamp(10.0, 96.0);
        let single_w = (group_w / b_count).max(4.0);

        for (bi, (_s_idx, s)) in bar_series.iter().enumerate() {
            for (ri, r) in rows.iter().enumerate() {
                let val = r
                    .get(&s.key)
                    .and_then(Value::as_f64)
                    .filter(|v| v.is_finite())
                    .unwrap_or(0.0);
                let cx = plot_left + ((ri as f64) + 0.5) * slot_w;
                let bx = cx - group_w / 2.0 + (bi as f64) * single_w + 1.0;
                let bw = (single_w - 2.0).max(3.0);
                let vy = map_y(val);
                let top_y = vy.min(zero_y);
                let bh = (vy - zero_y).abs().max(1.5);

                svg.push_str(&format!(
                    r#"<rect x="{bx:.1}" y="{top_y:.1}" width="{bw:.1}" height="{bh:.1}" rx="4" fill="{}"/>"#,
                    s.color
                ));
                if n <= 16 {
                    let lbl_y = if val >= 0.0 {
                        (top_y - 5.0).max(14.0)
                    } else {
                        top_y + bh + 12.0
                    };
                    svg.push_str(&format!(
                        r#"<text x="{:.1}" y="{lbl_y:.1}" text-anchor="middle" fill="{text_primary}" font-size="10" font-weight="600" font-family="Inter, system-ui, sans-serif">{}</text>"#,
                        bx + bw / 2.0,
                        format_chart_number(val)
                    ));
                }
            }
        }
    }

    // Line / Area / Composed-line series
    for (s_idx, s) in series.iter().enumerate() {
        let is_line = kind == "line"
            || kind == "area"
            || (kind == "composed" && (s.kind == "line" || s_idx > 0));
        if !is_line {
            continue;
        }
        let mut pts: Vec<(f64, f64, f64)> = Vec::with_capacity(n);
        for (ri, r) in rows.iter().enumerate() {
            let val = r
                .get(&s.key)
                .and_then(Value::as_f64)
                .filter(|v| v.is_finite())
                .unwrap_or(0.0);
            let cx = if n == 1 {
                plot_left + plot_w * 0.5
            } else {
                plot_left + ((ri as f64) + 0.5) * slot_w
            };
            pts.push((cx, map_y(val), val));
        }

        if pts.len() >= 2 && kind == "area" {
            let mut area_d = format!("M {:.1} {:.1}", pts[0].0, zero_y);
            for &(px, py, _) in &pts {
                area_d.push_str(&format!(" L {:.1} {:.1}", px, py));
            }
            area_d.push_str(&format!(" L {:.1} {:.1} Z", pts[pts.len() - 1].0, zero_y));
            svg.push_str(&format!(
                r#"<path d="{area_d}" fill="{}" fill-opacity="0.22"/>"#,
                s.color
            ));
        }

        if !pts.is_empty() {
            let mut path_d = String::with_capacity(pts.len() * 18);
            for (pi, &(px, py, _)) in pts.iter().enumerate() {
                if pi == 0 {
                    path_d.push_str(&format!("M {:.1} {:.1}", px, py));
                } else {
                    path_d.push_str(&format!(" L {:.1} {:.1}", px, py));
                }
            }
            svg.push_str(&format!(
                r#"<path d="{path_d}" fill="none" stroke="{}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>"#,
                s.color
            ));

            for &(px, py, val) in &pts {
                svg.push_str(&format!(
                    r#"<circle cx="{px:.1}" cy="{py:.1}" r="3.8" fill="{}" stroke="{bg}" stroke-width="1.5"/>"#,
                    s.color
                ));
                if n <= 14 {
                    svg.push_str(&format!(
                        r#"<text x="{px:.1}" y="{:.1}" text-anchor="middle" fill="{text_primary}" font-size="10" font-weight="600" font-family="Inter, system-ui, sans-serif">{}</text>"#,
                        (py - 7.0).max(14.0),
                        format_chart_number(val)
                    ));
                }
            }
        }
    }

    // Bottom Legend
    let leg_y = 264.0;
    let total_leg_w = (series.len() as f64) * 140.0;
    let start_leg_x = ((w - total_leg_w) * 0.5).max(24.0);
    for (si, s) in series.iter().take(4).enumerate() {
        let lx = start_leg_x + (si as f64) * 140.0;
        svg.push_str(&format!(
            r#"<rect x="{lx:.1}" y="{:.1}" width="10" height="10" rx="2.5" fill="{}"/>"#,
            leg_y - 8.5,
            s.color
        ));
        let short_name: String = s.label.chars().take(18).collect();
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{leg_y:.1}" fill="{text_muted}" font-size="11" font-family="Inter, system-ui, sans-serif">{}</text>"#,
            lx + 15.0,
            xml_escape(&short_name)
        ));
    }

    svg.push_str("</svg>");
    svg
}

/// Renders a Lesson Studio `data_chart` block into a crisp standalone SVG (bar, line, or pie/donut).
pub fn lesson_studio_render_chart_svg_impl(block_json: &str, is_dark: bool) -> String {
    let parsed: Value = serde_json::from_str(block_json).unwrap_or_else(|_| json!({}));
    let obj = parsed.as_object();
    let cfg = obj
        .and_then(|o| o.get("config"))
        .and_then(Value::as_object);

    let title = obj
        .and_then(|o| o.get("title"))
        .and_then(Value::as_str)
        .unwrap_or("");
    let chart_kind = obj
        .and_then(|o| o.get("chart_kind"))
        .and_then(Value::as_str)
        .or_else(|| cfg.and_then(|c| c.get("chart_kind")).and_then(Value::as_str))
        .unwrap_or("bar");
    let series_name = obj
        .and_then(|o| o.get("series_name"))
        .and_then(Value::as_str)
        .or_else(|| cfg.and_then(|c| c.get("series_name")).and_then(Value::as_str))
        .filter(|s| !s.is_empty())
        .unwrap_or("Giá trị");

    let rows_arr = obj
        .and_then(|o| o.get("chart_rows"))
        .and_then(Value::as_array)
        .or_else(|| cfg.and_then(|c| c.get("rows")).and_then(Value::as_array))
        .cloned()
        .unwrap_or_default();

    let rows: Vec<Map<String, Value>> = rows_arr
        .into_iter()
        .filter_map(|v| v.as_object().cloned())
        .collect();

    let has_value2 = rows.iter().any(|r| {
        r.get("value2")
            .and_then(Value::as_f64)
            .map(|v| v.is_finite())
            .unwrap_or(false)
    });

    let mut series = vec![ChartSeriesSpec {
        key: "value".to_string(),
        label: series_name.to_string(),
        color: CHART_COLORS[0].to_string(),
        kind: chart_kind.to_string(),
    }];
    if has_value2 && chart_kind != "pie" {
        series.push(ChartSeriesSpec {
            key: "value2".to_string(),
            label: format!("{} 2", series_name),
            color: CHART_COLORS[1].to_string(),
            kind: chart_kind.to_string(),
        });
    }

    render_svg_chart_core(title, "", chart_kind, "label", &rows, &series, is_dark)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_lesson_studio_hydrate_serialize_and_chart_svg() {
        for kind in [
            "markdown_formula",
            "mindmap_tree",
            "data_chart",
            "interactive_model",
            "quick_check",
        ] {
            let blk: Value =
                serde_json::from_str(&lesson_studio_default_block_json_impl(kind, "s1")).unwrap();
            assert_eq!(blk["type"], kind);
        }

        // Hydrate legacy lesson with content_markdown + lab_embed
        let legacy_lesson = json!({
            "blocks": [
                { "id": "b1", "type": "lab_embed", "lab_id": "2d:physics" },
                { "id": "b2", "type": "quiz", "questions": [{ "content": "1+1=?", "options": ["1", "2"], "correct_index": 1 }] }
            ]
        });
        let hydrated_str = lesson_studio_hydrate_blocks_json_impl(&legacy_lesson.to_string());
        let hydrated: Vec<Value> = serde_json::from_str(&hydrated_str).unwrap();
        assert_eq!(hydrated[0]["type"], "interactive_model");
        assert_eq!(hydrated[0]["model_preset"], "2d:physics");
        assert_eq!(hydrated[1]["type"], "quick_check");
        assert_eq!(hydrated[1]["questions"][0]["question_kind"], "mcq");

        // Serialize back to v2 backend contract
        let serialized: Vec<Value> =
            serde_json::from_str(&lesson_studio_serialize_blocks_json_impl(&hydrated_str)).unwrap();
        assert_eq!(serialized[0]["model_kind"], "2d_sim");
        assert_eq!(serialized[0]["library_slug"], "2d:physics");

        // Render bar, line, and pie SVGs
        for ck in ["bar", "line", "pie"] {
            let chart_blk = json!({
                "type": "data_chart",
                "title": "Tốc độ phản ứng",
                "chart_kind": ck,
                "series_name": "Nồng độ",
                "chart_rows": [
                    { "label": "0s", "value": 10 },
                    { "label": "10s", "value": 24 },
                    { "label": "20s", "value": 38 }
                ]
            });
            let svg = lesson_studio_render_chart_svg_impl(&chart_blk.to_string(), true);
            assert!(svg.starts_with("<svg"));
            assert!(svg.contains("Tốc độ phản ứng"));
            assert!(svg.ends_with("</svg>"));
        }
    }
}
