//! Exam Media Tags Extractor (`[CHART]`, `[DIAGRAM]`, `[GRAPH]`, `[MODEL3D]`, `[IMAGE]`)
//! and Crisp SVG Chart Renderer for Exam Questions.
//!
//! 100% compatible with `frontend/src/lib/examMediaTags.ts` and `QuestionMediaBlocksRenderer.tsx`.

use crate::mindmap_studio::lesson_blocks::{render_svg_chart_core, ChartSeriesSpec};
use serde_json::{json, Map, Value};

const PALETTE: [&str; 6] = [
    "#4f46e5", "#10b981", "#f59e0b", "#ec4899", "#0ea5e9", "#8b5cf6",
];

fn parse_key_value_fallback(raw: &str) -> Map<String, Value> {
    let mut out = Map::new();
    for part in raw.split(|c| c == ';' || c == '\n') {
        let trimmed = part.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(eq_idx) = trimmed.find('=') {
            if eq_idx > 0 {
                let k = trimmed[..eq_idx].trim().to_ascii_lowercase();
                let v = trimmed[eq_idx + 1..].trim().to_string();
                out.insert(k, Value::String(v));
            }
        }
    }
    out
}

fn parse_data_series_shorthand(raw: &str) -> Vec<Value> {
    let mut rows = Vec::new();
    for seg in raw.split(',') {
        let trimmed = seg.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(colon_idx) = trimmed.find(':') {
            let name = trimmed[..colon_idx].trim().to_string();
            let val_str = trimmed[colon_idx + 1..].trim().replace(',', ".");
            let num = val_str.parse::<f64>().unwrap_or(0.0);
            let safe_num = if num.is_finite() { num } else { 0.0 };
            rows.push(json!({ "name": name, "value": safe_num }));
        } else {
            rows.push(json!({ "name": trimmed, "value": 0.0 }));
        }
    }
    rows
}

fn try_parse_json_object(raw: &str) -> Option<Map<String, Value>> {
    let trimmed = raw.trim();
    if !trimmed.starts_with('{') {
        return None;
    }
    match serde_json::from_str::<Value>(trimmed) {
        Ok(Value::Object(map)) => Some(map),
        _ => None,
    }
}

fn sanitize_safe_url(raw: &str) -> String {
    let trimmed = raw.trim();
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("data:text/html")
        || lower.starts_with("data:image/svg")
        || lower.starts_with("file:")
    {
        return String::new();
    }
    trimmed.to_string()
}

fn collapse_triple_newlines(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut nl_run = 0usize;
    for ch in text.chars() {
        if ch == '\n' {
            nl_run += 1;
            if nl_run <= 2 {
                out.push('\n');
            }
        } else {
            nl_run = 0;
            out.push(ch);
        }
    }
    out.trim().to_string()
}

fn find_next_media_tag(s: &str, start: usize) -> Option<(usize, usize, String, String)> {
    const TAGS: [&str; 5] = ["CHART", "DIAGRAM", "GRAPH", "MODEL3D", "IMAGE"];
    let bytes = s.as_bytes();
    let mut i = start;
    while i < bytes.len() {
        if bytes[i] == b'[' {
            let rest = &s[i + 1..];
            for tag in TAGS {
                if rest.len() > tag.len() {
                    let candidate = &rest[..tag.len()];
                    if candidate.eq_ignore_ascii_case(tag) && rest.as_bytes()[tag.len()] == b']' {
                        let body_start = i + 1 + tag.len() + 1;
                        let close_marker = format!("[/{}]", tag);
                        // Case-insensitive search for closing tag
                        let mut j = body_start;
                        let close_len = close_marker.len();
                        while j + close_len <= s.len() {
                            if s.is_char_boundary(j)
                                && s.is_char_boundary(j + close_len)
                                && s[j..j + close_len].eq_ignore_ascii_case(&close_marker)
                            {
                                let body = s[body_start..j].to_string();
                                return Some((i, j + close_len, tag.to_string(), body));
                            }
                            j += 1;
                        }
                    }
                }
            }
        }
        i += 1;
    }
    None
}

fn kv_str<'a>(map: &'a Map<String, Value>, key: &str) -> Option<&'a str> {
    map.get(key).and_then(|v| v.as_str()).filter(|s| !s.is_empty())
}

fn kv_f64(map: &Map<String, Value>, key: &str, fallback: f64) -> f64 {
    match map.get(key) {
        Some(Value::Number(n)) => n.as_f64().filter(|x| x.is_finite()).unwrap_or(fallback),
        Some(Value::String(s)) => s.trim().parse::<f64>().ok().filter(|x| x.is_finite()).unwrap_or(fallback),
        _ => fallback,
    }
}

/// Parses `[CHART]`, `[DIAGRAM]`, `[GRAPH]`, `[MODEL3D]`, `[IMAGE]` tags from text.
pub fn extract_exam_media_tags_value(input: &str, id_prefix: &str) -> Value {
    if input.is_empty() || !input.contains('[') {
        return json!({
            "cleanText": input,
            "blocks": []
        });
    }

    let mut clean = String::with_capacity(input.len());
    let mut blocks: Vec<Value> = Vec::new();
    let mut cursor = 0usize;
    let mut seq = 0usize;

    while let Some((open_idx, close_end, tag, raw_body)) = find_next_media_tag(input, cursor) {
        clean.push_str(&input[cursor..open_idx]);
        cursor = close_end;

        let body = raw_body.trim();
        if body.is_empty() {
            continue;
        }
        seq += 1;
        let block_id = format!("{}_{}", id_prefix, seq);
        let json_obj = try_parse_json_object(body);

        match tag.as_str() {
            "CHART" => {
                if let Some(obj) = json_obj {
                    let title = kv_str(&obj, "title").unwrap_or("Biểu đồ số liệu").to_string();
                    let caption = obj.get("caption").and_then(|v| v.as_str()).map(|s| s.to_string());
                    blocks.push(json!({
                        "id": block_id,
                        "type": "chart",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": Value::Object(obj),
                    }));
                } else {
                    let kv = parse_key_value_fallback(body);
                    let data = kv_str(&kv, "data")
                        .map(parse_data_series_shorthand)
                        .unwrap_or_default();
                    let title = kv_str(&kv, "title").unwrap_or("Biểu đồ số liệu").to_string();
                    let caption = kv_str(&kv, "caption").map(|s| s.to_string());
                    let chart_type = kv_str(&kv, "type").unwrap_or("bar").to_string();
                    let unit = kv_str(&kv, "unit").unwrap_or("").to_string();
                    let label = kv_str(&kv, "label").unwrap_or("Giá trị").to_string();
                    blocks.push(json!({
                        "id": block_id,
                        "type": "chart",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": {
                            "chartType": chart_type,
                            "unit": unit,
                            "data": data,
                            "series": [{ "key": "value", "label": label, "color": "#4f46e5" }]
                        }
                    }));
                }
            }
            "DIAGRAM" => {
                if let Some(obj) = json_obj {
                    let title = kv_str(&obj, "title").unwrap_or("Sơ đồ trực quan").to_string();
                    let caption = obj.get("caption").and_then(|v| v.as_str()).map(|s| s.to_string());
                    blocks.push(json!({
                        "id": block_id,
                        "type": "diagram",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": Value::Object(obj),
                    }));
                } else {
                    blocks.push(json!({
                        "id": block_id,
                        "type": "diagram",
                        "title": "Sơ đồ quy trình / tư duy",
                        "caption": Value::Null,
                        "exam_safe": true,
                        "config": { "code": body },
                    }));
                }
            }
            "GRAPH" => {
                if let Some(obj) = json_obj {
                    let title = kv_str(&obj, "title").unwrap_or("Đồ thị hàm số").to_string();
                    let caption = obj.get("caption").and_then(|v| v.as_str()).map(|s| s.to_string());
                    blocks.push(json!({
                        "id": block_id,
                        "type": "graph",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": Value::Object(obj),
                    }));
                } else {
                    let kv = parse_key_value_fallback(body);
                    let expression = kv_str(&kv, "expr")
                        .or_else(|| kv_str(&kv, "expression"))
                        .unwrap_or(body)
                        .to_string();
                    let title = kv_str(&kv, "title")
                        .map(|s| s.to_string())
                        .unwrap_or_else(|| format!("Đồ thị y = {}", expression));
                    let caption = kv_str(&kv, "caption").map(|s| s.to_string());
                    blocks.push(json!({
                        "id": block_id,
                        "type": "graph",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": {
                            "expression": expression,
                            "x_range": [-5, 5],
                            "y_range": [-5, 5]
                        }
                    }));
                }
            }
            "MODEL3D" => {
                if let Some(obj) = json_obj {
                    let title = kv_str(&obj, "title").unwrap_or("Mô hình hình học 3D").to_string();
                    let caption = obj.get("caption").and_then(|v| v.as_str()).map(|s| s.to_string());
                    blocks.push(json!({
                        "id": block_id,
                        "type": "model3d",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": Value::Object(obj),
                    }));
                } else {
                    let kv = parse_key_value_fallback(body);
                    let title = kv_str(&kv, "title").unwrap_or("Mô hình hình học 3D").to_string();
                    let caption = kv_str(&kv, "caption").map(|s| s.to_string());
                    let shape = kv_str(&kv, "shape")
                        .or_else(|| kv_str(&kv, "solid"))
                        .unwrap_or("pyramid")
                        .to_string();
                    let radius = kv_f64(&kv, "radius", 1.4);
                    let height = kv_f64(&kv, "height", 2.2);
                    let wireframe = kv_str(&kv, "wireframe") == Some("true");
                    let show_labels = kv_str(&kv, "labels") != Some("false");
                    blocks.push(json!({
                        "id": block_id,
                        "type": "model3d",
                        "title": title,
                        "caption": caption,
                        "exam_safe": true,
                        "config": {
                            "shape": shape,
                            "radius": if radius == 0.0 { 1.4 } else { radius },
                            "height": if height == 0.0 { 2.2 } else { height },
                            "wireframe": wireframe,
                            "showLabels": show_labels
                        }
                    }));
                }
            }
            "IMAGE" => {
                let kv = json_obj.unwrap_or_else(|| parse_key_value_fallback(body));
                let raw_url = kv_str(&kv, "url")
                    .or_else(|| kv_str(&kv, "src"))
                    .unwrap_or(body);
                let safe_url = sanitize_safe_url(raw_url);
                let title = kv_str(&kv, "title").unwrap_or("Hình minh họa").to_string();
                let caption = kv_str(&kv, "caption").map(|s| s.to_string());
                blocks.push(json!({
                    "id": block_id,
                    "type": "image",
                    "title": title,
                    "caption": caption,
                    "exam_safe": true,
                    "config": { "url": safe_url }
                }));
            }
            _ => {}
        }
    }

    clean.push_str(&input[cursor..]);
    let cleaned = collapse_triple_newlines(&clean);
    json!({
        "cleanText": cleaned,
        "blocks": blocks
    })
}

pub fn extract_exam_media_tags_json_impl(input: &str) -> String {
    extract_exam_media_tags_value(input, "mb").to_string()
}

pub fn enrich_questions_media_tags_json_impl(questions_json: &str) -> String {
    let Ok(Value::Array(items)) = serde_json::from_str::<Value>(questions_json) else {
        return "[]".to_string();
    };
    let mut out = Vec::with_capacity(items.len());
    for (idx, item) in items.into_iter().enumerate() {
        let Value::Object(mut obj) = item else {
            out.push(item);
            continue;
        };
        let content = obj
            .get("content")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let explanation = obj
            .get("explanation")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let stem_res = extract_exam_media_tags_value(&content, &format!("mb_q{}", idx));
        let stem_blocks = stem_res["blocks"].as_array().cloned().unwrap_or_default();

        let (exp_clean, exp_blocks) = if let Some(exp_text) = &explanation {
            let er = extract_exam_media_tags_value(exp_text, &format!("mb_e{}", idx));
            let eb = er["blocks"].as_array().cloned().unwrap_or_default();
            (er["cleanText"].as_str().unwrap_or("").to_string(), eb)
        } else {
            (String::new(), Vec::new())
        };

        if !stem_blocks.is_empty() || !exp_blocks.is_empty() {
            let clean_stem = stem_res["cleanText"].as_str().unwrap_or("").to_string();
            if !clean_stem.is_empty() {
                obj.insert("content".to_string(), Value::String(clean_stem));
            }
            let mut merged_blocks = obj
                .get("media_blocks")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            merged_blocks.extend(stem_blocks);
            obj.insert("media_blocks".to_string(), Value::Array(merged_blocks));

            if !exp_blocks.is_empty() {
                obj.insert("explanation".to_string(), Value::String(exp_clean));
                let mut merged_exp = obj
                    .get("explanation_media_blocks")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                merged_exp.extend(exp_blocks);
                obj.insert(
                    "explanation_media_blocks".to_string(),
                    Value::Array(merged_exp),
                );
            }
        }

        out.push(Value::Object(obj));
    }
    Value::Array(out).to_string()
}

/// Renders a crisp responsive SVG chart for an exam `[CHART]` block configuration.
pub fn render_question_chart_svg_impl(config_json: &str, is_dark: bool) -> String {
    let Ok(cfg) = serde_json::from_str::<Value>(config_json) else {
        return String::new();
    };
    let chart_type = cfg
        .get("chartType")
        .or_else(|| cfg.get("kind"))
        .and_then(|v| v.as_str())
        .unwrap_or("bar")
        .to_ascii_lowercase();
    let title = cfg
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("Biểu đồ số liệu");
    let x_key = cfg.get("xKey").and_then(|v| v.as_str()).unwrap_or("name");
    let data = match cfg.get("data").and_then(|v| v.as_array()) {
        Some(arr) if !arr.is_empty() => arr,
        _ => return String::new(),
    };

    let rows: Vec<Map<String, Value>> = data
        .iter()
        .filter_map(|v| v.as_object().cloned())
        .collect();
    if rows.is_empty() {
        return String::new();
    }

    let raw_series = cfg
        .get("series")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut series_specs: Vec<ChartSeriesSpec> = Vec::new();
    if raw_series.is_empty() {
        let label = cfg
            .get("valueLabel")
            .and_then(|v| v.as_str())
            .unwrap_or("Giá trị")
            .to_string();
        series_specs.push(ChartSeriesSpec {
            key: "value".to_string(),
            label,
            color: PALETTE[0].to_string(),
            kind: chart_type.clone(),
        });
    } else {
        for (idx, s) in raw_series.iter().enumerate() {
            let key = s
                .get("key")
                .and_then(|v| v.as_str())
                .unwrap_or("value")
                .to_string();
            let label = s
                .get("label")
                .and_then(|v| v.as_str())
                .unwrap_or(&key)
                .to_string();
            let color = s
                .get("color")
                .and_then(|v| v.as_str())
                .unwrap_or(PALETTE[idx % PALETTE.len()])
                .to_string();
            let kind = s
                .get("kind")
                .and_then(|v| v.as_str())
                .unwrap_or(&chart_type)
                .to_string();
            series_specs.push(ChartSeriesSpec {
                key,
                label,
                color,
                kind,
            });
        }
    }

    let unit = cfg.get("unit").and_then(|v| v.as_str()).unwrap_or("");
    render_svg_chart_core(title, unit, &chart_type, x_key, &rows, &series_specs, is_dark)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_chart_and_model3d_tags_and_leaves_plain_text_untouched() {
        let plain = extract_exam_media_tags_value("Giải phương trình $x^2 - 1 = 0$.", "mb");
        assert_eq!(plain["cleanText"], "Giải phương trình $x^2 - 1 = 0$.");
        assert_eq!(plain["blocks"].as_array().unwrap().len(), 0);

        let rich = "Quan sát biểu đồ:\n[CHART]type=bar; title=Sản lượng lúa; unit=triệu tấn; data=2021:43.9, 2022:42.7[/CHART]\n[MODEL3D]shape=pyramid; title=Hình chóp S.ABCD; radius=1.5; height=2.4[/MODEL3D]\nNăm nào cao hơn?";
        let parsed = extract_exam_media_tags_value(rich, "mb");
        let blocks = parsed["blocks"].as_array().unwrap();
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0]["type"], "chart");
        assert_eq!(blocks[0]["config"]["data"].as_array().unwrap().len(), 2);
        assert_eq!(blocks[1]["type"], "model3d");
        assert_eq!(blocks[1]["config"]["shape"], "pyramid");
        let clean = parsed["cleanText"].as_str().unwrap();
        assert!(!clean.contains("[CHART]"));
        assert!(!clean.contains("[MODEL3D]"));
    }

    #[test]
    fn renders_question_chart_svg_cleanly() {
        let cfg = json!({
            "chartType": "bar",
            "unit": "triệu tấn",
            "data": [
                { "name": "2021", "value": 43.9 },
                { "name": "2022", "value": 42.7 }
            ],
            "series": [{ "key": "value", "label": "Sản lượng", "color": "#4f46e5" }]
        });
        let svg = render_question_chart_svg_impl(&cfg.to_string(), false);
        assert!(svg.starts_with("<svg"));
        assert!(svg.contains("2021"));
        assert!(svg.contains("43.9"));
    }

    #[test]
    fn blocks_javascript_scheme_in_image_tags() {
        let parsed = extract_exam_media_tags_value("[IMAGE]url=javascript:alert(1); title=Test[/IMAGE]", "mb");
        let blocks = parsed["blocks"].as_array().unwrap();
        assert_eq!(blocks.len(), 1);
        assert_eq!(blocks[0]["config"]["url"], "");
    }
}
