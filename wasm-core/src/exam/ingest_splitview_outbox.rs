//! Wave 6 Exam Ingestion Layout/Finalizer, Split-View Inspector Operations,
//! Offline Outbox Reconciliation State Machine, and Mindmap Tree Editor Operations.
//!
//! Consolidates deterministic PDF reading-order clustering, AST-to-Draft mapping,
//! Split-View SSE enrichment & pre-publish validation, offline outbox exponential backoff
//! and terminal-error reconciliation, and mindmap tree mutations into Rust WASM.

use crate::local_ai::local_ai_suggest_bloom_impl;
use crate::mindmap_studio::split_inspector::exam_evaluate_question_confidence_json_impl;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};

// ============================================================================
// 1. PDF Positioned Text Reading-Order Reconstructor
// ============================================================================

#[derive(Debug, Deserialize)]
struct PdfTextItem {
    #[serde(default)]
    str: String,
    #[serde(default)]
    x: f64,
    #[serde(default)]
    y: f64,
}

/// Reconstructs natural Vietnamese reading order (`y` descending with 4px tolerance, `x` ascending),
/// joins items within 5px line bands, and classifies whether a PDF page has enough digital text
/// or should be routed to the scanned-image OCR worker.
pub fn ingest_pdf_page_layout_json_impl(items_json: &str, min_chars: usize) -> String {
    let mut items: Vec<PdfTextItem> = serde_json::from_str(items_json).unwrap_or_default();
    items.sort_by(|a, b| {
        let ay = if a.y.is_finite() { a.y } else { 0.0 };
        let by = if b.y.is_finite() { b.y } else { 0.0 };
        if (by - ay).abs() > 4.0 {
            by.total_cmp(&ay)
        } else {
            let ax = if a.x.is_finite() { a.x } else { 0.0 };
            let bx = if b.x.is_finite() { b.x } else { 0.0 };
            ax.total_cmp(&bx)
        }
    });

    let mut lines: Vec<String> = Vec::new();
    let mut current_line = String::new();
    let mut last_y: Option<f64> = None;

    for item in items {
        let y = if item.y.is_finite() { item.y } else { 0.0 };
        if let Some(ly) = last_y {
            if (y - ly).abs() > 5.0 {
                let trimmed = current_line.trim();
                if !trimmed.is_empty() {
                    lines.push(trimmed.to_string());
                }
                current_line.clear();
                current_line.push_str(&item.str);
                last_y = Some(y);
                continue;
            }
        }
        if !current_line.is_empty()
            && !current_line.ends_with(' ')
            && !item.str.starts_with(' ')
        {
            current_line.push(' ');
        }
        current_line.push_str(&item.str);
        last_y = Some(y);
    }
    let tail = current_line.trim();
    if !tail.is_empty() {
        lines.push(tail.to_string());
    }

    let text = lines.join("\n");
    let non_ws_len = text.chars().filter(|c| !c.is_whitespace()).count();
    let is_digital = non_ws_len >= min_chars;

    json!({
        "text": text,
        "nonWsLen": non_ws_len,
        "isDigital": is_digital,
    })
    .to_string()
}

// ============================================================================
// 2. AST-to-AutoBuiltExamDraft Finalizer & Line-Range Mapper
// ============================================================================

fn clean_fallback_title(filename: &str) -> String {
    let without_ext = match filename.rfind('.') {
        Some(pos) if pos > 0 => &filename[..pos],
        _ => filename,
    };
    let mut out = String::with_capacity(without_ext.len());
    let mut prev_space = false;
    for ch in without_ext.chars() {
        if ch == '_' || ch == '-' {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        } else {
            out.push(ch);
            prev_space = ch.is_whitespace();
        }
    }
    let t = out.trim();
    if t.is_empty() {
        "Đề kiểm tra".to_string()
    } else {
        t.to_string()
    }
}

/// Computes exact 1-based line ranges across raw source blocks, maps AST questions & passages
/// with media-URL hydration, classifies Bloom cognitive levels & GDPT 2018 4-part counts,
/// deduplicates warnings, and outputs the complete `AutoBuiltExamDraft` JSON object.
pub fn ingest_finalize_exam_draft_json_impl(req_json: &str) -> String {
    let req: Value = serde_json::from_str(req_json).unwrap_or(Value::Null);

    let raw_blocks = req
        .get("rawBlocks")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let ast = req.get("ast").cloned().unwrap_or(Value::Null);
    let media_map: HashMap<String, String> = req
        .get("mediaMap")
        .and_then(Value::as_object)
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                .collect()
        })
        .unwrap_or_default();
    let filenames: Vec<String> = req
        .get("filenames")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let mut warnings: Vec<String> = req
        .get("baseWarnings")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    if let Some(ast_warns) = ast.get("warnings").and_then(Value::as_array) {
        for w in ast_warns {
            if let Some(s) = w.as_str() {
                warnings.push(s.to_string());
            }
        }
    }
    let elapsed_ms = req.get("elapsedMs").and_then(Value::as_i64).unwrap_or(1).max(1);

    // 1. Line-numbered source blocks
    let mut source_blocks = Vec::with_capacity(raw_blocks.len());
    let mut text_parts = Vec::with_capacity(raw_blocks.len());
    let mut current_line: usize = 1;
    for blk in raw_blocks {
        let mut obj = blk.as_object().cloned().unwrap_or_default();
        let clean_text = obj
            .get("text")
            .and_then(Value::as_str)
            .unwrap_or("")
            .replace("\r\n", "\n");
        let line_count = clean_text.split('\n').count();
        let end_line = current_line + line_count.saturating_sub(1);
        obj.insert("text".into(), json!(clean_text));
        obj.insert("startLine".into(), json!(current_line));
        obj.insert("endLine".into(), json!(end_line));
        text_parts.push(clean_text);
        source_blocks.push(Value::Object(obj));
        current_line += line_count + 1;
    }
    let combined_source_text = text_parts.join("\n\n");

    let ast_subject = ast
        .pointer("/metadata/subject")
        .and_then(Value::as_str)
        .unwrap_or("");

    // 2. Map AST questions cleanly with GDPT 2018 defaults
    let ast_qs = ast
        .get("questions")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut mapped_questions: Vec<Value> = Vec::with_capacity(ast_qs.len());
    let mut part_i = 0usize;
    let mut part_ii = 0usize;
    let mut part_iii = 0usize;
    let mut part_iv = 0usize;
    let mut remember_cnt = 0usize;
    let mut understand_cnt = 0usize;
    let mut apply_cnt = 0usize;
    let mut high_apply_cnt = 0usize;
    let mut green_count = 0usize;

    for (idx, aq) in ast_qs.iter().enumerate() {
        let raw_qt = aq
            .get("question_type")
            .and_then(Value::as_str)
            .unwrap_or("MCQ_SINGLE");
        let qt = match raw_qt {
            "MCQ_SINGLE" | "TRUE_FALSE_GROUP" | "SHORT_ANSWER" | "ESSAY" => raw_qt,
            _ => "MCQ_SINGLE",
        };
        let raw_sec = aq.get("section").and_then(Value::as_str).unwrap_or("");
        let sec = match raw_sec {
            "PART_I" | "PART_II" | "PART_III" | "PART_IV" => raw_sec,
            _ => match qt {
                "TRUE_FALSE_GROUP" => "PART_II",
                "SHORT_ANSWER" => "PART_III",
                "ESSAY" => "PART_IV",
                _ => "PART_I",
            },
        };
        match sec {
            "PART_II" => part_ii += 1,
            "PART_III" => part_iii += 1,
            "PART_IV" => part_iv += 1,
            _ => part_i += 1,
        }

        let resolved_media_urls: Vec<String> = aq
            .get("media_urls")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(Value::as_str)
                    .map(|u| media_map.get(u).cloned().unwrap_or_else(|| u.to_string()))
                    .collect()
            })
            .unwrap_or_default();

        let first_img: Value = aq
            .get("image_url")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(|u| media_map.get(u).cloned().unwrap_or_else(|| u.to_string()))
            .or_else(|| resolved_media_urls.first().cloned())
            .map(Value::String)
            .unwrap_or(Value::Null);

        let points_centi: i64 = aq
            .get("points_centi")
            .and_then(Value::as_i64)
            .or_else(|| {
                aq.get("points")
                    .and_then(Value::as_f64)
                    .filter(|&p| p.is_finite() && p >= 0.0)
                    .map(|p| (p * 100.0).round() as i64)
            })
            .unwrap_or(match qt {
                "TRUE_FALSE_GROUP" => 100,
                "SHORT_ANSWER" => 50,
                "ESSAY" => 200,
                _ => 25,
            });

        let content = aq.get("content").and_then(Value::as_str).unwrap_or("");
        let raw_cog = aq.get("cognitive_level").and_then(Value::as_str).unwrap_or("");
        let cog = match raw_cog {
            "REMEMBER" | "UNDERSTAND" | "APPLY" | "HIGH_APPLY" => raw_cog.to_string(),
            _ => local_ai_suggest_bloom_impl(content, qt),
        };
        match cog.as_str() {
            "REMEMBER" => remember_cnt += 1,
            "APPLY" => apply_cnt += 1,
            "HIGH_APPLY" => high_apply_cnt += 1,
            _ => understand_cnt += 1,
        }

        let options: Value = if qt == "MCQ_SINGLE" {
            let arr = aq.get("options").and_then(Value::as_array);
            if arr.map(|a| a.len() >= 2).unwrap_or(false) {
                Value::Array(arr.unwrap().clone())
            } else {
                json!(["", "", "", ""])
            }
        } else {
            aq.get("options").cloned().unwrap_or_else(|| json!([]))
        };

        let tf_items: Value = if qt == "TRUE_FALSE_GROUP" {
            let list: Vec<Value> = aq
                .get("true_false_items")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .enumerate()
                        .map(|(i, tf)| {
                            let fid = tf
                                .get("id")
                                .and_then(Value::as_str)
                                .filter(|s| !s.is_empty())
                                .map(String::from)
                                .unwrap_or_else(|| ((b'a' + (i as u8 % 26)) as char).to_string());
                            json!({
                                "id": fid,
                                "content": tf.get("content").and_then(Value::as_str).unwrap_or(""),
                                "is_true": tf.get("is_true").and_then(Value::as_bool).unwrap_or(false),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            Value::Array(list)
        } else {
            json!([])
        };

        let rubric_criteria: Value = if qt == "ESSAY" {
            let list: Vec<Value> = aq
                .get("rubric_criteria")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .enumerate()
                        .map(|(ri, r)| {
                            let max_score = r.get("max_score").and_then(Value::as_f64).unwrap_or(1.0);
                            json!({
                                "id": format!("rub_{}_{}", idx + 1, ri + 1),
                                "description": r.get("description").and_then(Value::as_str).unwrap_or(""),
                                "max_score_centi": (max_score * 100.0).round() as i64,
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            Value::Array(list)
        } else {
            json!([])
        };

        let conf = if aq.get("confidence").and_then(Value::as_str) == Some("yellow") {
            "yellow"
        } else {
            green_count += 1;
            "green"
        };

        let qid = aq
            .get("id")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(|| format!("q_ast_{}", idx + 1));

        let diff = match aq.get("difficulty").and_then(Value::as_str) {
            Some("easy") => "easy",
            Some("hard") => "hard",
            _ => "medium",
        };

        let mut q_obj = Map::new();
        q_obj.insert("id".into(), json!(qid));
        q_obj.insert("content".into(), json!(content));
        q_obj.insert("options".into(), options);
        q_obj.insert(
            "correct_index".into(),
            aq.get("correct_index")
                .and_then(Value::as_i64)
                .map(|v| json!(v))
                .unwrap_or(Value::Null),
        );
        q_obj.insert("true_false_items".into(), tf_items);
        q_obj.insert(
            "accepted_answers".into(),
            if qt == "SHORT_ANSWER" {
                aq.get("accepted_answers").cloned().unwrap_or_else(|| json!([]))
            } else {
                json!([])
            },
        );
        q_obj.insert(
            "numeric_tolerance".into(),
            json!(aq.get("numeric_tolerance").and_then(Value::as_f64).unwrap_or(0.0)),
        );
        q_obj.insert(
            "sample_answer".into(),
            aq.get("sample_answer").cloned().unwrap_or(Value::Null),
        );
        q_obj.insert("rubric_criteria".into(), rubric_criteria);
        q_obj.insert("allow_essay_images".into(), json!(qt == "ESSAY"));
        q_obj.insert(
            "explanation".into(),
            json!(aq.get("explanation").and_then(Value::as_str).unwrap_or("")),
        );
        q_obj.insert(
            "topic_tag".into(),
            json!(aq
                .get("topic_tag")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .unwrap_or(ast_subject)),
        );
        q_obj.insert("difficulty".into(), json!(diff));
        q_obj.insert("cognitive_level".into(), json!(cog));
        q_obj.insert("question_type".into(), json!(qt));
        q_obj.insert("section".into(), json!(sec));
        q_obj.insert("points_centi".into(), json!(points_centi));
        q_obj.insert(
            "passage_id".into(),
            aq.get("passage_id")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(|s| json!(s))
                .unwrap_or(Value::Null),
        );
        q_obj.insert("image_url".into(), first_img);
        q_obj.insert("media_urls".into(), json!(resolved_media_urls));
        q_obj.insert("confidence".into(), json!(conf));
        q_obj.insert(
            "confidence_score".into(),
            json!(aq.get("confidence_score").and_then(Value::as_f64).unwrap_or(0.9)),
        );
        q_obj.insert(
            "review_reasons".into(),
            aq.get("review_reasons")
                .filter(|v| v.is_array())
                .cloned()
                .unwrap_or_else(|| json!([])),
        );
        if let Some(sl) = aq.get("source_line").and_then(Value::as_i64) {
            q_obj.insert("source_line".into(), json!(sl));
        }
        if let Some(sn) = aq.get("source_snippet").and_then(Value::as_str) {
            if !sn.is_empty() {
                q_obj.insert("source_snippet".into(), json!(sn));
            }
        }
        mapped_questions.push(Value::Object(q_obj));
    }

    // 3. Map passages with media hydration
    let passages: Vec<Value> = ast
        .get("passages")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .map(|p| {
                    let m_urls: Vec<String> = p
                        .get("media_urls")
                        .and_then(Value::as_array)
                        .map(|a| {
                            a.iter()
                                .filter_map(Value::as_str)
                                .map(|u| media_map.get(u).cloned().unwrap_or_else(|| u.to_string()))
                                .collect()
                        })
                        .unwrap_or_default();
                    json!({
                        "id": p.get("id").and_then(Value::as_str).unwrap_or(""),
                        "title": p.get("title").and_then(Value::as_str).unwrap_or(""),
                        "content": p.get("content").and_then(Value::as_str).unwrap_or(""),
                        "media_urls": m_urls,
                        "question_indices": p.get("question_indices").cloned().unwrap_or_else(|| json!([])),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    // 4. Deduplicate warnings preserving order
    let mut seen_w = HashSet::new();
    let dedup_warnings: Vec<String> = warnings
        .into_iter()
        .filter(|w| !w.trim().is_empty() && seen_w.insert(w.clone()))
        .collect();

    let total_q = mapped_questions.len();
    let yellow_count = total_q.saturating_sub(green_count);
    let confidence = if total_q > 0 {
        ((green_count as f64 / total_q as f64) * 100.0).round() / 100.0
    } else {
        ast.get("confidence").and_then(Value::as_f64).unwrap_or(0.0)
    };

    // 5. Merge metadata with fallback title & accurate structure_summary
    let mut meta = ast
        .get("metadata")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let existing_title = meta
        .get("title")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("");
    if existing_title.is_empty() {
        let fb = filenames
            .first()
            .map(|f| clean_fallback_title(f))
            .unwrap_or_else(|| "Đề kiểm tra".to_string());
        meta.insert("title".into(), json!(fb));
    }
    let detected_topics = meta
        .get("structure_summary")
        .and_then(|s| s.get("detected_topics"))
        .cloned()
        .unwrap_or_else(|| json!([]));
    meta.insert(
        "structure_summary".into(),
        json!({
            "total_questions": total_q,
            "part_counts": {
                "part_i": part_i,
                "part_ii": part_ii,
                "part_iii": part_iii,
                "part_iv": part_iv,
            },
            "bloom_distribution": {
                "remember": remember_cnt,
                "understand": understand_cnt,
                "apply": apply_cnt,
                "high_apply": high_apply_cnt,
            },
            "detected_topics": detected_topics,
        }),
    );

    json!({
        "metadata": Value::Object(meta),
        "passages": passages,
        "questions": mapped_questions,
        "sourceBlocks": source_blocks,
        "combinedSourceText": combined_source_text,
        "warnings": dedup_warnings,
        "confidence": confidence,
        "greenCount": green_count,
        "yellowCount": yellow_count,
        "sourceFilenames": filenames,
        "elapsedMs": elapsed_ms,
    })
    .to_string()
}

// ============================================================================
// 3. Split-View Inspector Operations (`ExamSplitViewInspector.tsx`)
// ============================================================================

/// Executes deterministic Split-View inspector operations:
/// - `"stats"`: green/yellow confidence + 4-part + 4-level Bloom breakdown
/// - `"find_source_line"`: resolves 1-based anchor line in combined source text
/// - `"apply_enrich_event"`: merges streamed SSE enrichment delta into question list
/// - `"validate_pre_publish"`: validates title/questions/code/MCQ options & gathers pending data URLs
/// - `"hydrate_uploaded_media"`: replaces uploaded media URLs and recomputes question confidence
pub fn splitview_inspector_op_json_impl(op: &str, payload_json: &str) -> String {
    let payload: Value = serde_json::from_str(payload_json).unwrap_or(Value::Null);
    match op {
        "stats" => {
            let evaluated = payload
                .get("evaluatedList")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();

            let yellow_count = evaluated
                .iter()
                .filter(|x| x.pointer("/confidence/status").and_then(Value::as_str) == Some("yellow"))
                .count();
            let green_count = evaluated.len().saturating_sub(yellow_count);

            let (mut p1, mut p2, mut p3, mut p4) = (0usize, 0usize, 0usize, 0usize);
            let (mut rem, mut und, mut app, mut hi) = (0usize, 0usize, 0usize, 0usize);

            for q in &questions {
                match q.get("section").and_then(Value::as_str).unwrap_or("PART_I") {
                    "PART_II" => p2 += 1,
                    "PART_III" => p3 += 1,
                    "PART_IV" => p4 += 1,
                    _ => p1 += 1,
                }
                match q
                    .get("cognitive_level")
                    .and_then(Value::as_str)
                    .unwrap_or("UNDERSTAND")
                {
                    "REMEMBER" => rem += 1,
                    "APPLY" => app += 1,
                    "HIGH_APPLY" => hi += 1,
                    _ => und += 1,
                }
            }

            json!({
                "greenCount": green_count,
                "yellowCount": yellow_count,
                "partCounts": { "PART_I": p1, "PART_II": p2, "PART_III": p3, "PART_IV": p4 },
                "bloomCounts": { "REMEMBER": rem, "UNDERSTAND": und, "APPLY": app, "HIGH_APPLY": hi },
            })
            .to_string()
        }
        "find_source_line" => {
            let q = payload.get("question").cloned().unwrap_or(Value::Null);
            let lines: Vec<String> = payload
                .get("sourceLines")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .map(|v| v.as_str().unwrap_or("").to_lowercase())
                        .collect()
                })
                .unwrap_or_default();

            let mut target_line = q
                .get("source_line")
                .and_then(Value::as_i64)
                .filter(|&n| n > 0)
                .unwrap_or(-1);

            if target_line < 0 {
                if let Some(snip) = q.get("source_snippet").and_then(Value::as_str) {
                    let needle: String = snip.chars().take(24).collect::<String>().to_lowercase();
                    if !needle.is_empty() {
                        if let Some(idx) = lines.iter().position(|l| l.contains(&needle)) {
                            target_line = (idx + 1) as i64;
                        }
                    }
                }
            }
            if target_line < 0 {
                if let Some(content) = q.get("content").and_then(Value::as_str) {
                    let needle: String =
                        content.chars().take(24).collect::<String>().to_lowercase();
                    if !needle.is_empty() {
                        if let Some(idx) = lines.iter().position(|l| l.contains(&needle)) {
                            target_line = (idx + 1) as i64;
                        }
                    }
                }
            }

            json!({ "targetLine": if target_line > 0 { json!(target_line) } else { Value::Null } })
                .to_string()
        }
        "apply_enrich_event" => {
            let mut questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let d = payload.get("delta").cloned().unwrap_or(Value::Null);
            let target_id = d
                .get("id")
                .or_else(|| d.get("question_id"))
                .and_then(Value::as_str)
                .unwrap_or("");
            let target_idx = d.get("index").and_then(Value::as_i64).unwrap_or(-1);

            for (qi, q) in questions.iter_mut().enumerate() {
                let qid = q.get("id").and_then(Value::as_str).unwrap_or("");
                let matched = (!target_id.is_empty() && qid == target_id)
                    || (target_idx >= 0 && qi as i64 == target_idx);
                if !matched {
                    continue;
                }
                if let Some(obj) = q.as_object_mut() {
                    if let Some(exp) = d.get("explanation").and_then(Value::as_str) {
                        let t = exp.trim();
                        if !t.is_empty() {
                            obj.insert("explanation".into(), json!(t));
                        }
                    }
                    if let Some(hint) = d.get("hint").and_then(Value::as_str) {
                        let t = hint.trim();
                        if !t.is_empty() {
                            obj.insert("hint".into(), json!(t));
                        }
                    }
                    if let Some(topic) = d.get("topic_tag").and_then(Value::as_str) {
                        let t = topic.trim();
                        if !t.is_empty() {
                            obj.insert("topic_tag".into(), json!(t));
                        }
                    }
                    if let Some(cog) = d.get("cognitive_level").and_then(Value::as_str) {
                        if matches!(cog, "REMEMBER" | "UNDERSTAND" | "APPLY" | "HIGH_APPLY") {
                            obj.insert("cognitive_level".into(), json!(cog));
                        }
                    }
                    let has_correct = obj
                        .get("correct_index")
                        .map(|v| !v.is_null())
                        .unwrap_or(false);
                    if !has_correct {
                        if let Some(sug) = d.get("suggested_correct_index").and_then(Value::as_i64) {
                            obj.insert("correct_index".into(), json!(sug));
                        }
                    }
                }
            }
            json!({ "questions": questions }).to_string()
        }
        "validate_pre_publish" => {
            let title = payload
                .pointer("/metadata/title")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let passages = payload
                .get("passages")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let custom_code = payload
                .get("customCode")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let code_valid = payload
                .get("codeValid")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            let code_error = payload
                .get("codeError")
                .and_then(Value::as_str)
                .unwrap_or("Mã phòng thi chưa hợp lệ.");
            let code_available = payload
                .get("codeAvailable")
                .and_then(Value::as_bool)
                .unwrap_or(true);

            if title.is_empty() {
                return json!({ "ok": false, "warning": "Vui lòng nhập tiêu đề đề thi trước khi xuất bản.", "invalidQuestionIdx": null, "pendingDataUrls": [] }).to_string();
            }
            if questions.is_empty() {
                return json!({ "ok": false, "warning": "Chưa có câu hỏi nào để xuất bản.", "invalidQuestionIdx": null, "pendingDataUrls": [] }).to_string();
            }
            if !custom_code.is_empty() && !code_valid {
                return json!({ "ok": false, "warning": code_error, "invalidQuestionIdx": null, "pendingDataUrls": [] }).to_string();
            }
            if !code_available {
                return json!({ "ok": false, "warning": "Mã phòng thi này đã được sử dụng. Hãy bấm Sinh mã khác.", "invalidQuestionIdx": null, "pendingDataUrls": [] }).to_string();
            }

            for (idx, q) in questions.iter().enumerate() {
                let qt = q
                    .get("question_type")
                    .and_then(Value::as_str)
                    .unwrap_or("MCQ_SINGLE");
                if qt == "MCQ_SINGLE" {
                    let filled = q
                        .get("options")
                        .and_then(Value::as_array)
                        .map(|opts| {
                            opts.iter()
                                .filter(|o| o.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false))
                                .count()
                        })
                        .unwrap_or(0);
                    if filled < 2 {
                        return json!({
                            "ok": false,
                            "warning": format!("Câu {} (Trắc nghiệm) cần ít nhất 2 phương án có nội dung trước khi xuất bản.", idx + 1),
                            "invalidQuestionIdx": idx,
                            "pendingDataUrls": [],
                        })
                        .to_string();
                    }
                }
            }

            // Collect deduplicated pending `data:image/` URLs preserving discovery order
            let mut seen = HashSet::new();
            let mut pending: Vec<String> = Vec::new();
            let mut push_if_data = |u: &str| {
                if u.starts_with("data:image/") && seen.insert(u.to_string()) {
                    pending.push(u.to_string());
                }
            };
            for q in &questions {
                if let Some(u) = q.get("image_url").and_then(Value::as_str) {
                    push_if_data(u);
                }
                if let Some(arr) = q.get("media_urls").and_then(Value::as_array) {
                    for v in arr {
                        if let Some(u) = v.as_str() {
                            push_if_data(u);
                        }
                    }
                }
            }
            for p in &passages {
                if let Some(arr) = p.get("media_urls").and_then(Value::as_array) {
                    for v in arr {
                        if let Some(u) = v.as_str() {
                            push_if_data(u);
                        }
                    }
                }
            }

            json!({
                "ok": true,
                "warning": null,
                "invalidQuestionIdx": null,
                "pendingDataUrls": pending,
            })
            .to_string()
        }
        "hydrate_uploaded_media" => {
            let mut questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let mut passages = payload
                .get("passages")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let url_map: HashMap<String, String> = payload
                .get("urlMap")
                .and_then(Value::as_object)
                .map(|m| {
                    m.iter()
                        .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                        .collect()
                })
                .unwrap_or_default();

            for p in &mut passages {
                if let Some(obj) = p.as_object_mut() {
                    if let Some(arr) = obj.get("media_urls").and_then(Value::as_array) {
                        let next: Vec<Value> = arr
                            .iter()
                            .map(|v| {
                                v.as_str()
                                    .map(|u| json!(url_map.get(u).map(String::as_str).unwrap_or(u)))
                                    .unwrap_or_else(|| v.clone())
                            })
                            .collect();
                        obj.insert("media_urls".into(), Value::Array(next));
                    }
                }
            }

            for q in &mut questions {
                if let Some(obj) = q.as_object_mut() {
                    if let Some(u) = obj.get("image_url").and_then(Value::as_str).map(String::from) {
                        let rep = url_map.get(&u).cloned().unwrap_or(u);
                        obj.insert("image_url".into(), json!(rep));
                    }
                    if let Some(arr) = obj.get("media_urls").and_then(Value::as_array) {
                        let next: Vec<Value> = arr
                            .iter()
                            .map(|v| {
                                v.as_str()
                                    .map(|u| json!(url_map.get(u).map(String::as_str).unwrap_or(u)))
                                    .unwrap_or_else(|| v.clone())
                            })
                            .collect();
                        obj.insert("media_urls".into(), Value::Array(next));
                    }
                }
                let ev: Value = serde_json::from_str(&exam_evaluate_question_confidence_json_impl(
                    &q.to_string(),
                ))
                .unwrap_or(Value::Null);
                if let Some(obj) = q.as_object_mut() {
                    if let Some(st) = ev.get("status") {
                        obj.insert("confidence".into(), st.clone());
                    }
                    if let Some(rs) = ev.get("reasons") {
                        obj.insert("review_reasons".into(), rs.clone());
                    }
                }
            }

            json!({
                "passages": passages,
                "questions": questions,
            })
            .to_string()
        }
        _ => json!({}).to_string(),
    }
}

// ============================================================================
// 4. Offline Outbox Exponential Backoff & Batch Reconciler (`outboxSync.ts`)
// ============================================================================

const BACKOFF_STEPS_MS: [f64; 5] = [1000.0, 2000.0, 4000.0, 8000.0, 30000.0];
const MAX_RETRY_ATTEMPTS: i64 = 12;

fn is_non_retryable_outbox_code(code: &str) -> bool {
    matches!(
        code,
        "ITEM_NOT_OWNED"
            | "INSUFFICIENT_COINS"
            | "ALREADY_OWNED"
            | "UNKNOWN_REASON"
            | "UNKNOWN_REWARD_REASON"
            | "UNKNOWN_MUTATION_KIND"
            | "CAP_REACHED"
            | "DAILY_CAP_REACHED"
            | "LIFETIME_CAP_REACHED"
            | "INVALID_PAYLOAD"
            | "INVALID_MUTATION_ID"
            | "INVALID_IDEMPOTENCY_KEY"
            | "INVALID_METADATA"
            | "INVALID_ITEM_ID"
            | "INVALID_CATEGORY"
            | "INVALID_AMOUNT"
            | "FORGED_AMOUNT"
            | "INVALID_PRICE"
            | "INVALID_AVATAR"
            | "INVALID_AVATAR_URL"
            | "AVATAR_TOO_LARGE"
            | "SCORE_TOO_LOW"
            | "MISSING_MILESTONE_ID"
            | "DUPLICATE"
            | "ALREADY_CHECKED_IN"
    )
}

/// Computes exponential backoff delay (`1s -> 2s -> 4s -> 8s -> 30s`) with `0..25%` positive jitter.
pub fn outbox_compute_backoff_ms_wasm_impl(retry_count: f64, jitter_unit: f64) -> f64 {
    let idx = if retry_count.is_finite() {
        (retry_count.floor().max(0.0) as usize).min(BACKOFF_STEPS_MS.len() - 1)
    } else {
        0
    };
    let base = BACKOFF_STEPS_MS[idx];
    let jf = if jitter_unit.is_finite() {
        jitter_unit.clamp(0.0, 1.0)
    } else {
        0.0
    };
    (base + base * 0.25 * jf).round()
}

/// Deterministic batch reconciler for `POST /api/economy/sync-outbox` responses.
pub fn outbox_reconcile_batch_json_impl(
    batch_json: &str,
    response_json: &str,
    now_ms: f64,
    jitter_unit: f64,
) -> String {
    let batch: Vec<Value> = serde_json::from_str(batch_json).unwrap_or_default();
    let res: Value = serde_json::from_str(response_json).unwrap_or(Value::Null);
    let now = if now_ms.is_finite() { now_ms } else { 0.0 };

    let mut completed_ids: HashSet<String> = HashSet::new();
    for key in ["applied_ids", "skipped_ids"] {
        if let Some(arr) = res.get(key).and_then(Value::as_array) {
            for v in arr {
                if let Some(id) = v.as_str() {
                    completed_ids.insert(id.to_string());
                }
            }
        }
    }

    #[allow(clippy::type_complexity)]
    let mut error_map: HashMap<String, (String, Option<String>, Option<String>, Option<String>)> =
        HashMap::new();
    let mut error_notifications: Vec<Value> = Vec::new();
    if let Some(errs) = res.get("errors").and_then(Value::as_array) {
        for err in errs {
            let id = err.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            let msg = err
                .get("message")
                .or_else(|| err.get("error"))
                .and_then(Value::as_str)
                .unwrap_or("Đồng bộ mục này không thành công")
                .to_string();
            let code = err.get("code").and_then(Value::as_str).map(String::from);
            let item_id = err.get("item_id").and_then(Value::as_str).map(String::from);
            let kind = err.get("kind").and_then(Value::as_str).map(String::from);
            if code.as_deref() == Some("ITEM_NOT_OWNED") {
                error_notifications.push(json!({
                    "id": id,
                    "kind": kind,
                    "code": code,
                    "item_id": item_id,
                    "message": msg,
                }));
            }
            if !id.is_empty() {
                error_map.insert(id, (msg, code, item_id, kind));
            }
        }
    }

    let mut to_remove: Vec<String> = Vec::new();
    let mut to_update: Vec<Value> = Vec::new();
    let mut next_scheduled_delay: Option<f64> = None;
    let mut latest_error: Option<String> = None;

    for rec in batch {
        let id = rec.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        if completed_ids.contains(&id) {
            to_remove.push(id);
            continue;
        }
        if let Some((err_msg, code, _, _)) = error_map.get(&id) {
            latest_error = Some(err_msg.clone());
            let retry_count = rec.get("retry_count").and_then(Value::as_i64).unwrap_or(0);
            let is_terminal = code
                .as_deref()
                .map(is_non_retryable_outbox_code)
                .unwrap_or(false)
                || retry_count + 1 >= MAX_RETRY_ATTEMPTS;
            if is_terminal {
                to_remove.push(id);
            } else {
                let delay = outbox_compute_backoff_ms_wasm_impl(retry_count as f64, jitter_unit);
                next_scheduled_delay = Some(match next_scheduled_delay {
                    Some(prev) => prev.min(delay),
                    None => delay,
                });
                let mut updated = rec.as_object().cloned().unwrap_or_default();
                updated.insert("retry_count".into(), json!(retry_count + 1));
                updated.insert("next_retry_at_ms".into(), json!(now + delay));
                updated.insert("last_error".into(), json!(err_msg));
                updated.insert("status".into(), json!("failed"));
                to_update.push(Value::Object(updated));
            }
        } else {
            to_remove.push(id);
        }
    }

    json!({
        "toRemove": to_remove,
        "toUpdate": to_update,
        "errorNotifications": error_notifications,
        "nextScheduledDelayMs": next_scheduled_delay,
        "latestError": latest_error,
    })
    .to_string()
}

// ============================================================================
// 5. Mindmap Tree Editor Recursive Operations (`InteractiveLessonStudio.tsx`)
// ============================================================================

fn flatten_mindmap_walk(node: &Value, prefix: &str, out: &mut Vec<Value>) {
    let id = node.get("id").and_then(Value::as_str).unwrap_or("");
    let label = node.get("label").and_then(Value::as_str).unwrap_or("");
    out.push(json!({ "id": id, "label": format!("{prefix}{label}") }));
    if let Some(children) = node.get("children").and_then(Value::as_array) {
        let next_prefix = format!("{prefix}— ");
        for c in children {
            flatten_mindmap_walk(c, &next_prefix, out);
        }
    }
}

fn insert_mindmap_child(node: &Value, parent_id: &str, child: &Value) -> Value {
    let mut obj = node.as_object().cloned().unwrap_or_default();
    let id = obj.get("id").and_then(Value::as_str).unwrap_or("");
    let mut children = obj
        .get("children")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if id == parent_id {
        children.push(child.clone());
    } else {
        children = children
            .iter()
            .map(|c| insert_mindmap_child(c, parent_id, child))
            .collect();
    }
    obj.insert("children".into(), Value::Array(children));
    Value::Object(obj)
}

fn remove_mindmap_node(node: &Value, target_id: &str) -> Value {
    let mut obj = node.as_object().cloned().unwrap_or_default();
    let children: Vec<Value> = obj
        .get("children")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|c| c.get("id").and_then(Value::as_str) != Some(target_id))
        .map(|c| remove_mindmap_node(&c, target_id))
        .collect();
    obj.insert("children".into(), Value::Array(children));
    Value::Object(obj)
}

pub fn mindmap_tree_editor_op_json_impl(op: &str, root_json: &str, payload_json: &str) -> String {
    let root: Value = serde_json::from_str(root_json).unwrap_or_else(|_| json!({}));
    let payload: Value = serde_json::from_str(payload_json).unwrap_or(Value::Null);
    match op {
        "flatten" => {
            let mut out = Vec::new();
            flatten_mindmap_walk(&root, "", &mut out);
            Value::Array(out).to_string()
        }
        "insert" => {
            let parent_id = payload
                .get("parentId")
                .and_then(Value::as_str)
                .unwrap_or("");
            let child = payload.get("child").cloned().unwrap_or_else(|| json!({}));
            insert_mindmap_child(&root, parent_id, &child).to_string()
        }
        "remove" => {
            let target_id = payload
                .get("targetId")
                .and_then(Value::as_str)
                .unwrap_or("");
            remove_mindmap_node(&root, target_id).to_string()
        }
        _ => root.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconstructs_pdf_reading_order_and_finalizes_exam_draft() {
        let pdf_out: Value = serde_json::from_str(&ingest_pdf_page_layout_json_impl(
            r#"[{"str":"Câu 1:","x":20,"y":700},{"str":"2+2=?","x":70,"y":701},{"str":"A. 4","x":20,"y":680}]"#,
            5,
        ))
        .unwrap();
        assert_eq!(pdf_out["isDigital"], true);
        assert_eq!(pdf_out["text"], "Câu 1: 2+2=?\nA. 4");

        let draft: Value = serde_json::from_str(&ingest_finalize_exam_draft_json_impl(
            &json!({
                "rawBlocks": [{"id":"b1","filename":"de_toan_12.pdf","pageLabel":"Trang 1","text":"Câu 1: 2+2=?\nA. 4","mode":"digital_text"}],
                "ast": {
                    "metadata": {"subject": "Toán học"},
                    "questions": [{"content":"Tính giá trị cực trị tham số m","question_type":"MCQ_SINGLE","options":["1","2","3","4"],"correct_index":1,"image_url":"rId1"}],
                    "passages": [],
                    "warnings": ["W1"]
                },
                "mediaMap": {"rId1": "data:image/webp;base64,AAA"},
                "filenames": ["de_toan_12.pdf"],
                "baseWarnings": ["W1", "W2"],
                "elapsedMs": 12
            })
            .to_string(),
        ))
        .unwrap();
        assert_eq!(draft["metadata"]["title"], "de toan 12");
        assert_eq!(draft["questions"][0]["cognitive_level"], "HIGH_APPLY");
        assert_eq!(draft["questions"][0]["image_url"], "data:image/webp;base64,AAA");
        assert_eq!(draft["warnings"].as_array().unwrap().len(), 2);
    }

    #[test]
    fn reconciles_outbox_backoff_terminal_errors_and_mindmap_ops() {
        assert_eq!(outbox_compute_backoff_ms_wasm_impl(0.0, 0.0), 1000.0);
        assert_eq!(outbox_compute_backoff_ms_wasm_impl(4.0, 1.0), 37500.0);

        let rec: Value = serde_json::from_str(&outbox_reconcile_batch_json_impl(
            r#"[{"id":"m1","retry_count":0},{"id":"m2","retry_count":1},{"id":"m3","retry_count":0}]"#,
            r#"{"applied_ids":["m1"],"errors":[{"id":"m2","code":"ITEM_NOT_OWNED","message":"Chưa sở hữu"},{"id":"m3","code":"TEMP_NET","message":"Lỗi mạng"}]}"#,
            10000.0,
            0.0,
        ))
        .unwrap();
        assert_eq!(rec["toRemove"], json!(["m1", "m2"]));
        assert_eq!(rec["toUpdate"].as_array().unwrap().len(), 1);
        assert_eq!(rec["toUpdate"][0]["retry_count"], 1);
        assert_eq!(rec["errorNotifications"].as_array().unwrap().len(), 1);

        let ins: Value = serde_json::from_str(&mindmap_tree_editor_op_json_impl(
            "insert",
            r#"{"id":"root","label":"Giải tích","children":[]}"#,
            r#"{"parentId":"root","child":{"id":"c1","label":"Đạo hàm","children":[]}}"#,
        ))
        .unwrap();
        assert_eq!(ins["children"].as_array().unwrap().len(), 1);
    }
}
