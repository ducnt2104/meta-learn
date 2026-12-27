//! Interactive Mindmap Parser (JSON, Mermaid Edge Syntax with Cycle Protection, Indented Outlines),
//! Node Normalizer, Subtree Hierarchical Layout Engine, and Standalone XML-Escaped SVG Exporter
//! (1:1 parity with `frontend/src/components/InteractiveMindmap.tsx`).

use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

pub const NODE_H: f64 = 44.0;
pub const ROW_GAP: f64 = 16.0;
pub const COL_GAP: f64 = 64.0;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MindmapNode {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color_group: Option<String>,
    #[serde(default)]
    pub children: Vec<MindmapNode>,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
pub struct PaletteColor {
    pub bg: &'static str,
    pub border: &'static str,
    pub text: &'static str,
    pub edge: &'static str,
    #[serde(rename = "badgeBg")]
    pub badge_bg: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct ComputedMindmapNode {
    pub id: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color_group: Option<String>,
    pub node: MindmapNode,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub depth: usize,
    #[serde(rename = "branchIdx")]
    pub branch_idx: usize,
    pub palette: PaletteColor,
    #[serde(rename = "parentId")]
    pub parent_id: Option<String>,
    #[serde(rename = "hasHiddenChildren")]
    pub has_hidden_children: bool,
    #[serde(rename = "totalChildCount")]
    pub total_child_count: usize,
    pub path: Vec<String>,
    pub lines: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComputedMindmapEdge {
    pub id: String,
    #[serde(rename = "fromId")]
    pub from_id: String,
    #[serde(rename = "toId")]
    pub to_id: String,
    pub color: String,
    #[serde(rename = "strokeWidth")]
    pub stroke_width: f64,
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub d: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MindmapLayoutResult {
    pub nodes: Vec<ComputedMindmapNode>,
    pub edges: Vec<ComputedMindmapEdge>,
    #[serde(rename = "canvasWidth")]
    pub canvas_width: f64,
    #[serde(rename = "canvasHeight")]
    pub canvas_height: f64,
    #[serde(rename = "contentWidth")]
    pub content_width: f64,
    #[serde(rename = "contentHeight")]
    pub content_height: f64,
    #[serde(rename = "expandableIds")]
    pub expandable_ids: Vec<String>,
}

pub fn palette_by_key(key: &str) -> Option<PaletteColor> {
    match key {
        "root" => Some(PaletteColor {
            bg: "#312e81",
            border: "#4f46e5",
            text: "#ffffff",
            edge: "#6366f1",
            badge_bg: "#4338ca",
        }),
        "primary" => Some(PaletteColor {
            bg: "#eef2ff",
            border: "#6366f1",
            text: "#1e1b4b",
            edge: "#6366f1",
            badge_bg: "#e0e7ff",
        }),
        "emerald" => Some(PaletteColor {
            bg: "#ecfdf5",
            border: "#10b981",
            text: "#064e3b",
            edge: "#10b981",
            badge_bg: "#d1fae5",
        }),
        "amber" => Some(PaletteColor {
            bg: "#fffbeb",
            border: "#f59e0b",
            text: "#78350f",
            edge: "#f59e0b",
            badge_bg: "#fef3c7",
        }),
        "sky" => Some(PaletteColor {
            bg: "#f0f9ff",
            border: "#0ea5e9",
            text: "#0c4a6e",
            edge: "#0ea5e9",
            badge_bg: "#e0f2fe",
        }),
        "rose" => Some(PaletteColor {
            bg: "#fff1f2",
            border: "#f43f5e",
            text: "#881337",
            edge: "#f43f5e",
            badge_bg: "#ffe4e6",
        }),
        "violet" => Some(PaletteColor {
            bg: "#f5f3ff",
            border: "#8b5cf6",
            text: "#4c1d95",
            edge: "#8b5cf6",
            badge_bg: "#ede9fe",
        }),
        "teal" => Some(PaletteColor {
            bg: "#f0fdfa",
            border: "#14b8a6",
            text: "#134e4a",
            edge: "#14b8a6",
            badge_bg: "#ccfbf1",
        }),
        _ => None,
    }
}

const BRANCH_COLOR_KEYS: [&str; 7] = [
    "emerald", "sky", "amber", "violet", "rose", "teal", "primary",
];

pub fn resolve_palette(color_group: Option<&str>, depth: usize, branch_idx: usize) -> PaletteColor {
    if depth == 0 {
        return palette_by_key("root").expect("root palette exists");
    }
    if let Some(cg) = color_group {
        let key = cg.trim().to_ascii_lowercase();
        if let Some(p) = palette_by_key(&key) {
            return p;
        }
        if key.contains("green") || key.contains("xanh_la") {
            return palette_by_key("emerald").expect("emerald palette");
        }
        if key.contains("blue") || key.contains("xanh_duong") {
            return palette_by_key("sky").expect("sky palette");
        }
        if key.contains("yellow") || key.contains("orange") || key.contains("vang") {
            return palette_by_key("amber").expect("amber palette");
        }
        if key.contains("red") || key.contains("pink") || key.contains("do") {
            return palette_by_key("rose").expect("rose palette");
        }
        if key.contains("purple") || key.contains("tim") {
            return palette_by_key("violet").expect("violet palette");
        }
    }
    let fallback_key = BRANCH_COLOR_KEYS[branch_idx % BRANCH_COLOR_KEYS.length_or_seven()];
    palette_by_key(fallback_key).expect("branch palette")
}

trait ArrayLenHelper {
    fn length_or_seven(&self) -> usize;
}
impl ArrayLenHelper for [&str; 7] {
    #[inline]
    fn length_or_seven(&self) -> usize {
        self.len()
    }
}

pub fn xml_escape(s: &str) -> String {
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

fn br_tag_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| Regex::new(r"(?i)<br\s*/?>").expect("valid br regex"))
}

fn directive_header_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| {
        Regex::new(
            r"(?i)^(flowchart|graph|mindmap|sequenceDiagram|classDiagram|stateDiagram|erDiagram|subgraph|end)\b",
        )
        .expect("valid directive header regex")
    })
}

fn mermaid_edge_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| {
        Regex::new(
            r"^\s*([A-Za-z0-9_]+)(?:\s*[\[\(\{]+([^\]\)\}]+)[\]\)\}]+)?\s*(?:--+>?|==+>?|\.\.+>?|->>?|-->>?)\s*(?:\|([^|]+)\|\s*)?([A-Za-z0-9_]+)(?:\s*[\[\(\{]+([^\]\)\}]+)[\]\)\}]+)?(?:\s*:\s*(.+))?",
        )
        .expect("valid mermaid edge regex")
    })
}

fn bullet_prefix_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| Regex::new(r"^([-*•+]\s+|\d+[.)]\s+)").expect("valid bullet prefix regex"))
}

fn root_double_paren_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| Regex::new(r"(?i)^root\s*\(\((.+)\)\)$").expect("valid root((...)) regex"))
}

fn summary_separator_regex() -> &'static Regex {
    static RX: OnceLock<Regex> = OnceLock::new();
    RX.get_or_init(|| Regex::new(r"\s+[:—–-]\s+").expect("valid summary separator regex"))
}

pub fn clean_node_label(raw: &str) -> String {
    let trimmed = raw
        .trim()
        .trim_matches(|c: char| matches!(c, '[' | ']' | '(' | ')' | '{' | '}' | '"' | '\'' | '`'));
    let no_br = br_tag_regex().replace_all(trimmed, " ");
    let mut collapsed = String::with_capacity(no_br.len());
    let mut prev_ws = true;
    for ch in no_br.chars() {
        if ch.is_whitespace() {
            if !prev_ws {
                collapsed.push(' ');
                prev_ws = true;
            }
        } else {
            collapsed.push(ch);
            prev_ws = false;
        }
    }
    collapsed.trim().to_string()
}

pub fn normalize_mindmap_value(raw: &Value, fallback_id: &str) -> MindmapNode {
    let eff_fallback = if fallback_id.trim().is_empty() {
        "root"
    } else {
        fallback_id.trim()
    };

    let Some(obj) = raw.as_object() else {
        return MindmapNode {
            id: eff_fallback.to_string(),
            label: "Chủ đề chính".to_string(),
            summary: None,
            color_group: None,
            children: Vec::new(),
        };
    };

    let id = obj
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(eff_fallback)
        .to_string();

    let label = obj
        .get("label")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Nhánh kiến thức")
        .to_string();

    let summary = obj
        .get("summary")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    let color_group = obj
        .get("color_group")
        .and_then(Value::as_str)
        .map(|s| s.to_string());

    let children = obj
        .get("children")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter(|v| v.is_object())
                .enumerate()
                .map(|(idx, child)| {
                    normalize_mindmap_value(child, &format!("{}_{}", eff_fallback, idx))
                })
                .collect()
        })
        .unwrap_or_default();

    MindmapNode {
        id,
        label,
        summary,
        color_group,
        children,
    }
}

pub fn mindmap_normalize_json_impl(raw_json: &str, fallback_id: &str) -> String {
    let parsed: Value = serde_json::from_str(raw_json).unwrap_or(Value::Null);
    let node = normalize_mindmap_value(&parsed, fallback_id);
    serde_json::to_string(&node).unwrap_or_else(|_| "{}".to_string())
}

#[derive(Debug, Clone)]
struct GraphEdge {
    to: String,
    edge_label: Option<String>,
}

/// Deterministic zero-error converter from JSON trees, Mermaid edge syntax (with cycle protection),
/// or indented outlines into a guaranteed valid `MindmapNode` tree.
pub fn parse_legacy_diagram_to_tree(raw: &str) -> MindmapNode {
    let fallback = MindmapNode {
        id: "root".to_string(),
        label: "Sơ đồ kiến thức".to_string(),
        summary: Some("Nhấn vào từng nhánh để khám phá chi tiết nội dung.".to_string()),
        color_group: Some("root".to_string()),
        children: Vec::new(),
    };

    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return fallback;
    }

    // 1. Direct JSON MindmapNode support
    if trimmed.starts_with('{') && trimmed.ends_with('}') {
        if let Ok(parsed) = serde_json::from_str::<Value>(trimmed) {
            if parsed
                .get("label")
                .and_then(Value::as_str)
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false)
            {
                return normalize_mindmap_value(&parsed, "root");
            }
        }
    }

    let lines: Vec<String> = trimmed
        .lines()
        .map(|l| l.replace('\t', "  "))
        .filter(|l| {
            let t = l.trim();
            if t.is_empty() {
                return false;
            }
            if t.starts_with("%%")
                || t.starts_with("//")
                || t.starts_with("style ")
                || t.starts_with("classDef ")
            {
                return false;
            }
            if directive_header_regex().is_match(t) {
                return false;
            }
            true
        })
        .collect();

    if lines.is_empty() {
        return fallback;
    }

    // 2. Mermaid / Edge-based graph lines (`A[Start] --> B[End]` or `A -->|note| B(Label)`)
    let edge_rx = mermaid_edge_regex();
    let mut labels: HashMap<String, String> = HashMap::new();
    let mut children_map: HashMap<String, Vec<GraphEdge>> = HashMap::new();
    let mut incoming: HashSet<String> = HashSet::new();
    let mut ordered_ids: Vec<String> = Vec::new();
    let mut has_edges = false;

    let mut register_id = |id: &str, lbl: Option<&str>| {
        if !ordered_ids.iter().any(|x| x == id) {
            ordered_ids.push(id.to_string());
        }
        if let Some(l) = lbl.map(str::trim).filter(|s| !s.is_empty()) {
            labels.insert(id.to_string(), clean_node_label(l));
        } else if !labels.contains_key(id) {
            labels.insert(id.to_string(), clean_node_label(id));
        }
    };

    for line in &lines {
        if let Some(caps) = edge_rx.captures(line) {
            has_edges = true;
            let from_id = caps.get(1).map(|m| m.as_str()).unwrap_or("");
            let from_lbl = caps.get(2).map(|m| m.as_str());
            let pipe_lbl = caps.get(3).map(|m| m.as_str());
            let to_id = caps.get(4).map(|m| m.as_str()).unwrap_or("");
            let to_lbl = caps.get(5).map(|m| m.as_str());
            let colon_lbl = caps.get(6).map(|m| m.as_str());

            register_id(from_id, from_lbl);
            register_id(to_id, to_lbl);
            incoming.insert(to_id.to_string());

            let raw_note = pipe_lbl.or(colon_lbl).unwrap_or("");
            let cleaned_note = clean_node_label(raw_note);
            let edge_label = if cleaned_note.is_empty() {
                None
            } else {
                Some(cleaned_note)
            };

            let list = children_map.entry(from_id.to_string()).or_default();
            if !list.iter().any(|e| e.to == to_id) {
                list.push(GraphEdge {
                    to: to_id.to_string(),
                    edge_label,
                });
            }
        }
    }

    if has_edges && !ordered_ids.is_empty() {
        let roots: Vec<String> = ordered_ids
            .iter()
            .filter(|id| !incoming.contains(*id))
            .cloned()
            .collect();
        let start_ids = if !roots.is_empty() {
            roots
        } else {
            vec![ordered_ids[0].clone()]
        };
        let mut visited: HashSet<String> = HashSet::new();

        fn build_graph_node(
            id: &str,
            edge_note: Option<&str>,
            depth: usize,
            labels: &HashMap<String, String>,
            children_map: &HashMap<String, Vec<GraphEdge>>,
            visited: &mut HashSet<String>,
        ) -> MindmapNode {
            visited.insert(id.to_string());
            let mut child_nodes = Vec::new();
            if depth < 8 {
                if let Some(raw_children) = children_map.get(id) {
                    for edge in raw_children {
                        if !visited.contains(&edge.to) {
                            child_nodes.push(build_graph_node(
                                &edge.to,
                                edge.edge_label.as_deref(),
                                depth + 1,
                                labels,
                                children_map,
                                visited,
                            ));
                        } else {
                            let target_label = labels
                                .get(&edge.to)
                                .cloned()
                                .unwrap_or_else(|| edge.to.clone());
                            let ref_summary = match &edge.edge_label {
                                Some(note) => format!("Liên kết: {}", note),
                                None => format!("Tham chiếu tới nhánh \"{}\"", target_label),
                            };
                            child_nodes.push(MindmapNode {
                                id: format!("{}_ref_{}_{}", id, edge.to, child_nodes.len()),
                                label: target_label,
                                summary: Some(ref_summary),
                                color_group: None,
                                children: Vec::new(),
                            });
                        }
                    }
                }
            }
            MindmapNode {
                id: format!("n_{}", id),
                label: labels
                    .get(id)
                    .cloned()
                    .unwrap_or_else(|| id.to_string()),
                summary: edge_note.map(|n| format!("Quan hệ: {}", n)),
                color_group: if depth == 0 {
                    Some("root".to_string())
                } else {
                    None
                },
                children: child_nodes,
            }
        }

        if start_ids.len() == 1 {
            return build_graph_node(&start_ids[0], None, 0, &labels, &children_map, &mut visited);
        }
        let multi_children = start_ids
            .iter()
            .map(|rid| build_graph_node(rid, None, 1, &labels, &children_map, &mut visited))
            .collect();
        return MindmapNode {
            id: "root".to_string(),
            label: "Tổng quan sơ đồ".to_string(),
            summary: None,
            color_group: Some("root".to_string()),
            children: multi_children,
        };
    }

    // 3. Indented tree / outline parser (covers Mermaid `mindmap`, `root((...))`, and bulleted lists)
    struct OutlineItem {
        id: String,
        indent: isize,
        label: String,
        summary: Option<String>,
    }

    let bullet_rx = bullet_prefix_regex();
    let root_paren_rx = root_double_paren_regex();
    let sep_rx = summary_separator_regex();

    let items: Vec<OutlineItem> = lines
        .iter()
        .enumerate()
        .map(|(idx, line)| {
            let indent = line.chars().take_while(|c| c.is_whitespace()).count() as isize;
            let s1 = bullet_rx.replace(line.trim(), "");
            let s2 = if let Some(caps) = root_paren_rx.captures(&s1) {
                caps.get(1)
                    .map(|m| m.as_str().to_string())
                    .unwrap_or_else(|| s1.into_owned())
            } else {
                s1.into_owned()
            };
            let parts: Vec<&str> = if let Some((left, right)) = s2.split_once(" : ") {
                vec![left, right]
            } else {
                sep_rx.split(&s2).collect()
            };
            let raw_lbl = parts.first().copied().unwrap_or(s2.as_str());
            let cleaned = clean_node_label(raw_lbl);
            let label = if cleaned.is_empty() {
                format!("Mục {}", idx + 1)
            } else {
                cleaned
            };
            let summary = if parts.len() > 1 {
                let joined = parts[1..].join(" — ").trim().to_string();
                if joined.is_empty() {
                    None
                } else {
                    Some(joined)
                }
            } else {
                None
            };
            OutlineItem {
                id: format!("node_{}", idx),
                indent,
                label,
                summary,
            }
        })
        .collect();

    if items.len() == 1 {
        return MindmapNode {
            id: items[0].id.clone(),
            label: items[0].label.clone(),
            summary: items[0].summary.clone(),
            color_group: Some("root".to_string()),
            children: Vec::new(),
        };
    }

    let min_rest_indent = items[1..]
        .iter()
        .map(|x| x.indent)
        .min()
        .unwrap_or(0);
    let use_first_as_root = items[0].indent < min_rest_indent || items.len() <= 2;

    let mut arena: Vec<MindmapNode> = Vec::with_capacity(items.len() + 1);
    let mut parent_idx: Vec<Option<usize>> = Vec::with_capacity(items.len() + 1);
    let mut stack: Vec<(isize, usize)> = Vec::new();

    if use_first_as_root {
        arena.push(MindmapNode {
            id: items[0].id.clone(),
            label: items[0].label.clone(),
            summary: items[0].summary.clone(),
            color_group: Some("root".to_string()),
            children: Vec::new(),
        });
        parent_idx.push(None);
        stack.push((items[0].indent, 0));
    } else {
        arena.push(MindmapNode {
            id: "root".to_string(),
            label: "Bản đồ kiến thức".to_string(),
            summary: None,
            color_group: Some("root".to_string()),
            children: Vec::new(),
        });
        parent_idx.push(None);
        stack.push((-1, 0));
    }

    let start_idx = if use_first_as_root { 1 } else { 0 };
    for it in &items[start_idx..] {
        while stack.len() > 1 && stack.last().map(|s| s.0 >= it.indent).unwrap_or(false) {
            stack.pop();
        }
        let p_i = stack.last().map(|s| s.1).unwrap_or(0);
        let cur_i = arena.len();
        arena.push(MindmapNode {
            id: it.id.clone(),
            label: it.label.clone(),
            summary: it.summary.clone(),
            color_group: None,
            children: Vec::new(),
        });
        parent_idx.push(Some(p_i));
        stack.push((it.indent, cur_i));
    }

    // Fold arena bottom-up into tree root
    for i in (1..arena.len()).rev() {
        let child = arena[i].clone();
        if let Some(p) = parent_idx[i] {
            arena[p].children.insert(0, child);
        }
    }

    arena.into_iter().next().unwrap_or(fallback)
}

pub fn mindmap_parse_legacy_json_impl(raw: &str) -> String {
    let tree = parse_legacy_diagram_to_tree(raw);
    serde_json::to_string(&tree).unwrap_or_else(|_| "{}".to_string())
}

fn slice_chars(s: &str, max_chars: usize) -> String {
    s.chars().take(max_chars).collect()
}

pub fn wrap_lines(text: &str, max_chars: usize) -> Vec<String> {
    let max_c = max_chars.max(4);
    let words: Vec<&str> = text.trim().split_whitespace().collect();
    if words.is_empty() {
        return vec![slice_chars(text, max_c)];
    }

    let mut lines: Vec<String> = Vec::with_capacity(2);
    let mut current = String::new();

    for w in &words {
        let w_len = w.chars().count();
        let cur_len = current.chars().count();
        if current.is_empty() {
            current = if w_len > max_c {
                format!("{}…", slice_chars(w, max_c - 1))
            } else {
                (*w).to_string()
            };
        } else if cur_len + 1 + w_len <= max_c {
            current.push(' ');
            current.push_str(w);
        } else {
            lines.push(current);
            current = if w_len > max_c {
                format!("{}…", slice_chars(w, max_c - 1))
            } else {
                (*w).to_string()
            };
            if lines.len() == 1 {
                break;
            }
        }
    }

    if !current.is_empty() && lines.len() < 2 {
        lines.push(current);
    }

    let full_len = words.join(" ").chars().count();
    let shown_len = lines.join(" ").chars().count();
    if lines.len() == 2 && full_len > shown_len + 2 {
        let l1_chars = lines[1].chars().count();
        if !lines[1].ends_with('…') {
            lines[1] = if l1_chars > max_c - 1 {
                format!("{}…", slice_chars(&lines[1], max_c - 2))
            } else {
                format!("{}…", lines[1])
            };
        }
    }

    if lines.is_empty() {
        vec![slice_chars(text, max_c)]
    } else {
        lines
    }
}

pub fn measure_node_width(label: &str, depth: usize) -> f64 {
    let char_len = label.chars().count();
    let capped = char_len.min(if depth == 0 { 28 } else { 26 }) as f64;
    let base = if depth == 0 { 176.0 } else { 148.0 };
    (36.0 + capped * 7.6).clamp(base, 256.0)
}

fn measure_subtree_height(node: &MindmapNode, collapsed: &HashSet<String>) -> f64 {
    if node.children.is_empty() || collapsed.contains(&node.id) {
        return NODE_H;
    }
    let sum: f64 = node
        .children
        .iter()
        .map(|c| measure_subtree_height(c, collapsed))
        .sum();
    let gaps = ((node.children.len() - 1) as f64) * ROW_GAP;
    NODE_H.max(sum + gaps)
}

fn collect_expandable_ids(node: &MindmapNode, depth: usize, out: &mut Vec<String>) {
    if depth > 0 && !node.children.is_empty() {
        out.push(node.id.clone());
    }
    for c in &node.children {
        collect_expandable_ids(c, depth + 1, out);
    }
}

pub fn compute_mindmap_layout(
    root: &MindmapNode,
    collapsed: &HashSet<String>,
) -> MindmapLayoutResult {
    let mut nodes: Vec<ComputedMindmapNode> = Vec::new();
    let mut edges: Vec<ComputedMindmapEdge> = Vec::new();
    let mut max_x: f64 = 0.0;
    let mut max_y: f64 = 0.0;

    #[allow(clippy::too_many_arguments)]
    fn place(
        n: &MindmapNode,
        depth: usize,
        x: f64,
        top_y: f64,
        branch_idx: usize,
        parent: Option<(&str, usize, f64, f64, f64, f64)>,
        ancestor_path: &[String],
        collapsed: &HashSet<String>,
        nodes: &mut Vec<ComputedMindmapNode>,
        edges: &mut Vec<ComputedMindmapEdge>,
        max_x: &mut f64,
        max_y: &mut f64,
    ) {
        let is_collapsed = collapsed.contains(&n.id);
        let sub_h = measure_subtree_height(n, collapsed);
        let width = measure_node_width(&n.label, depth);
        let center_y = top_y + sub_h / 2.0;
        let y = center_y - NODE_H / 2.0;
        let palette = resolve_palette(n.color_group.as_deref(), depth, branch_idx);

        let mut path = Vec::with_capacity(ancestor_path.len() + 1);
        path.extend_from_slice(ancestor_path);
        path.push(n.label.clone());

        let lines = wrap_lines(&n.label, if depth == 0 { 22 } else { 24 });

        *max_x = max_x.max(x + width + 48.0);
        *max_y = max_y.max(y + NODE_H + 40.0);

        if let Some((p_id, p_depth, p_x, p_y, p_w, p_h)) = parent {
            let x1 = p_x + p_w;
            let y1 = p_y + p_h / 2.0;
            let x2 = x;
            let y2 = y + NODE_H / 2.0;
            let mid_x = x1 + (x2 - x1) * 0.52;
            let d = format!(
                "M {:.2} {:.2} C {:.2} {:.2}, {:.2} {:.2}, {:.2} {:.2}",
                x1, y1, mid_x, y1, mid_x, y2, x2, y2
            );
            edges.push(ComputedMindmapEdge {
                id: format!("{}->{}", p_id, n.id),
                from_id: p_id.to_string(),
                to_id: n.id.clone(),
                color: palette.edge.to_string(),
                stroke_width: if p_depth == 0 { 2.6 } else { 1.9 },
                x1,
                y1,
                x2,
                y2,
                d,
            });
        }

        nodes.push(ComputedMindmapNode {
            id: n.id.clone(),
            label: n.label.clone(),
            summary: n.summary.clone(),
            color_group: n.color_group.clone(),
            node: n.clone(),
            x,
            y,
            width,
            height: NODE_H,
            depth,
            branch_idx,
            palette,
            parent_id: parent.map(|p| p.0.to_string()),
            has_hidden_children: is_collapsed && !n.children.is_empty(),
            total_child_count: n.children.len(),
            path: path.clone(),
            lines,
        });

        if !is_collapsed {
            let mut cursor_y = top_y;
            for (idx, child) in n.children.iter().enumerate() {
                let child_branch = if depth == 0 { idx } else { branch_idx };
                let child_h = measure_subtree_height(child, collapsed);
                place(
                    child,
                    depth + 1,
                    x + width + COL_GAP,
                    cursor_y,
                    child_branch,
                    Some((&n.id, depth, x, y, width, NODE_H)),
                    &path,
                    collapsed,
                    nodes,
                    edges,
                    max_x,
                    max_y,
                );
                cursor_y += child_h + ROW_GAP;
            }
        }
    }

    place(
        root,
        0,
        32.0,
        32.0,
        0,
        None,
        &[],
        collapsed,
        &mut nodes,
        &mut edges,
        &mut max_x,
        &mut max_y,
    );

    let canvas_width = (max_x + 32.0).max(640.0);
    let canvas_height = (max_y + 32.0).max(320.0);
    let mut expandable_ids = Vec::new();
    collect_expandable_ids(root, 0, &mut expandable_ids);

    MindmapLayoutResult {
        nodes,
        edges,
        canvas_width,
        canvas_height,
        content_width: canvas_width,
        content_height: canvas_height,
        expandable_ids,
    }
}

fn parse_collapsed_set(collapsed_ids_json: &str) -> HashSet<String> {
    serde_json::from_str::<Vec<String>>(collapsed_ids_json)
        .unwrap_or_default()
        .into_iter()
        .filter(|s| !s.trim().is_empty())
        .collect()
}

pub fn mindmap_compute_layout_json_impl(root_json: &str, collapsed_ids_json: &str) -> String {
    let parsed: Value = serde_json::from_str(root_json).unwrap_or(Value::Null);
    let root = normalize_mindmap_value(&parsed, "root");
    let collapsed = parse_collapsed_set(collapsed_ids_json);
    let layout = compute_mindmap_layout(&root, &collapsed);
    serde_json::to_string(&layout).unwrap_or_else(|_| {
        json!({
            "nodes": [],
            "edges": [],
            "canvasWidth": 640,
            "canvasHeight": 320,
            "contentWidth": 640,
            "contentHeight": 320,
            "expandableIds": []
        })
        .to_string()
    })
}

/// Renders a complete standalone XML-escaped `<svg>` document for PNG/SVG download or print.
pub fn mindmap_export_svg_impl(root_json: &str, collapsed_ids_json: &str, title: &str) -> String {
    let parsed: Value = serde_json::from_str(root_json).unwrap_or(Value::Null);
    let root = normalize_mindmap_value(&parsed, "root");
    let collapsed = parse_collapsed_set(collapsed_ids_json);
    let layout = compute_mindmap_layout(&root, &collapsed);

    let trimmed_title = title.trim();
    let y_offset = if trimmed_title.is_empty() { 0.0 } else { 36.0 };
    let w = layout.canvas_width.ceil() as i64;
    let h = (layout.canvas_height + y_offset).ceil() as i64;

    let mut svg = String::with_capacity(4096 + layout.nodes.len() * 480);
    svg.push_str(&format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">"#
    ));
    svg.push_str(&format!(
        r##"<rect width="{w}" height="{h}" fill="#ffffff"/>"##
    ));

    if !trimmed_title.is_empty() {
        svg.push_str(&format!(
            r##"<text x="32" y="28" fill="#1e1b4b" font-size="15" font-weight="700" font-family="Inter, system-ui, sans-serif">{}</text>"##,
            xml_escape(trimmed_title)
        ));
    }

    svg.push_str(&format!(
        r#"<g data-pan-group="true" transform="translate(0, {y_offset}) scale(1)">"#
    ));

    for edge in &layout.edges {
        svg.push_str(&format!(
            r#"<path d="{}" fill="none" stroke="{}" stroke-width="{:.1}" stroke-opacity="0.82"/>"#,
            edge.d, edge.color, edge.stroke_width
        ));
    }

    for item in &layout.nodes {
        let rx = if item.depth == 0 { 14 } else { 10 };
        let sw = if item.depth == 0 { 2.2 } else { 1.6 };
        let cy = item.y + item.height / 2.0;
        let ty = if item.lines.len() == 1 {
            cy + 4.5
        } else {
            cy - 3.0
        };
        let font_size = if item.depth == 0 { 13 } else { 12 };
        let font_weight = if item.depth == 0 { 700 } else { 600 };

        svg.push_str("<g>");
        svg.push_str(&format!(
            r#"<rect x="{:.1}" y="{:.1}" width="{:.1}" height="{:.1}" rx="{rx}" fill="{}" stroke="{}" stroke-width="{sw:.1}"/>"#,
            item.x, item.y, item.width, item.height, item.palette.bg, item.palette.border
        ));
        svg.push_str(&format!(
            r#"<text x="{:.1}" y="{:.1}" fill="{}" font-size="{font_size}" font-weight="{font_weight}" font-family="Inter, system-ui, sans-serif">"#,
            item.x + 14.0,
            ty,
            item.palette.text
        ));
        for (li, ln) in item.lines.iter().enumerate() {
            let dy = if li == 0 { 0 } else { 15 };
            svg.push_str(&format!(
                r#"<tspan x="{:.1}" dy="{dy}">{}</tspan>"#,
                item.x + 14.0,
                xml_escape(ln)
            ));
        }
        svg.push_str("</text>");

        if item.total_child_count > 0 {
            let bx = item.x + item.width + 12.0;
            let (circle_fill, txt_fill, badge_txt) = if item.has_hidden_children {
                (
                    item.palette.border,
                    "#ffffff",
                    format!("+{}", item.total_child_count),
                )
            } else {
                ("#ffffff", item.palette.border, "−".to_string())
            };
            svg.push_str(&format!(
                r#"<circle cx="{bx:.1}" cy="{cy:.1}" r="10" fill="{circle_fill}" stroke="{}" stroke-width="1.6"/>"#,
                item.palette.border
            ));
            svg.push_str(&format!(
                r#"<text x="{bx:.1}" y="{:.1}" text-anchor="middle" font-size="10" font-weight="700" font-family="Inter, system-ui, sans-serif" fill="{txt_fill}">{}</text>"#,
                cy + 3.5,
                xml_escape(&badge_txt)
            ));
        }
        svg.push_str("</g>");
    }

    svg.push_str("</g></svg>");
    svg
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verify_mindmap_legacy_parsers_and_cycle_guard() {
        // 1. Mermaid graph with cycle A -> B -> C -> A
        let mermaid = "flowchart LR\nA[Dao động cơ] -->|điều hòa| B(Con lắc lò xo)\nB --> C{Năng lượng}\nC -->|phản hồi| A";
        let tree_json = mindmap_parse_legacy_json_impl(mermaid);
        let tree: Value = serde_json::from_str(&tree_json).unwrap();
        assert_eq!(tree["label"], "Dao động cơ");
        assert_eq!(tree["children"][0]["label"], "Con lắc lò xo");
        assert_eq!(tree["children"][0]["summary"], "Quan hệ: điều hòa");
        // Cycle leaf reference safely terminates instead of infinite recursion
        let leaf = &tree["children"][0]["children"][0]["children"][0];
        assert_eq!(leaf["label"], "Dao động cơ");
        assert!(leaf["summary"].as_str().unwrap().contains("Liên kết"));

        // 2. Indented outline with root((...))
        let outline = "mindmap\n  root((Hóa học 12))\n    Este - Lipit : Thủy phân trong kiềm\n      Xà phòng hóa\n    Cacbohiđrat";
        let out_tree: Value =
            serde_json::from_str(&mindmap_parse_legacy_json_impl(outline)).unwrap();
        assert_eq!(out_tree["label"], "Hóa học 12");
        assert_eq!(out_tree["children"].as_array().unwrap().len(), 2);
        assert_eq!(
            out_tree["children"][0]["summary"],
            "Thủy phân trong kiềm"
        );
    }

    #[test]
    fn verify_mindmap_layout_and_xss_safe_svg_export() {
        let raw_tree = json!({
            "id": "root",
            "label": "Chủ đề <script>alert(1)</script>",
            "children": [
                {
                    "id": "b1",
                    "label": "Nhánh 1 rất dài để kiểm tra tự động xuống dòng hai hàng gọn gàng",
                    "children": [
                        { "id": "b1_1", "label": "Ý nhỏ 1.1" },
                        { "id": "b1_2", "label": "Ý nhỏ 1.2" }
                    ]
                },
                { "id": "b2", "label": "Nhánh 2" }
            ]
        });

        let layout_val: Value = serde_json::from_str(&mindmap_compute_layout_json_impl(
            &raw_tree.to_string(),
            "[]",
        ))
        .unwrap();
        assert_eq!(layout_val["nodes"].as_array().unwrap().len(), 5);
        assert_eq!(layout_val["edges"].as_array().unwrap().len(), 4);
        assert!(layout_val["canvasWidth"].as_f64().unwrap() >= 640.0);

        // Collapsed b1 hides its 2 children
        let collapsed_val: Value = serde_json::from_str(&mindmap_compute_layout_json_impl(
            &raw_tree.to_string(),
            r#"["b1"]"#,
        ))
        .unwrap();
        assert_eq!(collapsed_val["nodes"].as_array().unwrap().len(), 3);

        let svg = mindmap_export_svg_impl(
            &raw_tree.to_string(),
            r#"["b1"]"#,
            "Sơ đồ <img src=x onerror=alert(1)>",
        );
        assert!(svg.starts_with(r#"<svg xmlns="http://www.w3.org/2000/svg""#));
        assert!(!svg.contains("<script>"));
        assert!(!svg.contains("<img src=x"));
        assert!(svg.contains("&lt;script&gt;"));
        assert!(svg.contains("+2"));
    }
}
