//! Wave 6b Exam Creator State Engine, Sub-Exam Proportional Allocator, Save Payload Builder,
//! Local-First Learning Path Merger & 7-Day Study Sprint Planner, and 9-Subject GDPT 2018
//! Offline A50 Starter Exam Generator.
//!
//! Moves deterministic creator mutations, proportional section allocation, validation,
//! local/cloud learning-path merging, and offline curriculum starter templates into Rust WASM.
//! 100% plain Vietnamese pedagogical copy — zero internal technical jargon.

use crate::exam::exam_sanitize_publish_json_impl;
use serde_json::{json, Map, Value};
use std::collections::HashMap;

// ============================================================================
// 1. Exam Creator Operations (`ExamCreatorPage.tsx`)
// ============================================================================

fn normalize_leaderboard_order(raw: Option<&Vec<Value>>) -> Vec<String> {
    let valid = ["highest", "first", "latest"];
    let mut out: Vec<String> = Vec::with_capacity(3);
    if let Some(arr) = raw {
        for v in arr {
            if let Some(s) = v.as_str() {
                if valid.contains(&s) && !out.iter().any(|x| x == s) {
                    out.push(s.to_string());
                }
            }
        }
    }
    for v in valid {
        if !out.iter().any(|x| x == v) {
            out.push(v.to_string());
        }
    }
    out
}

fn criterion_to_legacy_mode(first: &str) -> &'static str {
    match first {
        "first" => "FIRST_ATTEMPT",
        "latest" => "LATEST_ATTEMPT",
        _ => "BEST_ATTEMPT",
    }
}

fn section_short_label(sec: &str) -> &'static str {
    match sec {
        "PART_II" => "Phần II",
        "PART_III" => "Phần III",
        "PART_IV" => "Phần IV",
        _ => "Phần I",
    }
}

fn compute_section_counts(questions: &[Value]) -> [usize; 4] {
    let mut counts = [0usize; 4];
    for q in questions {
        match q.get("section").and_then(Value::as_str).unwrap_or("PART_I") {
            "PART_II" => counts[1] += 1,
            "PART_III" => counts[2] += 1,
            "PART_IV" => counts[3] += 1,
            _ => counts[0] += 1,
        }
    }
    counts
}

fn get_group_count(sub_cfg: &Value, sec: &str) -> usize {
    sub_cfg
        .get("group_counts")
        .and_then(Value::as_array)
        .and_then(|arr| {
            arr.iter()
                .find(|g| g.get("group_id").and_then(Value::as_str) == Some(sec))
                .and_then(|g| g.get("count"))
                .and_then(Value::as_u64)
        })
        .unwrap_or(0) as usize
}

/// Unified deterministic engine for `ExamCreatorPage.tsx`:
/// - `"create_question"`: creates a canonical Part I–IV question object
/// - `"batch_points"`: sets `points_centi` on all questions in a target section
/// - `"sub_exam_counts"`: computes `sectionCounts` & proportional `subExamSectionCounts`
/// - `"validate_save"`: validates title, questions, custom slug, and sub-exam bounds
/// - `"build_save_payload"`: builds the canonical `/api/exams` POST/PUT payload
pub fn exam_creator_op_json_impl(op: &str, payload_json: &str) -> String {
    let payload: Value = serde_json::from_str(payload_json).unwrap_or(Value::Null);

    match op {
        "create_question" => {
            let qt = payload
                .get("questionType")
                .and_then(Value::as_str)
                .unwrap_or("MCQ_SINGLE");
            let qid = payload
                .get("id")
                .and_then(Value::as_str)
                .unwrap_or("q_new");
            let rub_id = payload
                .get("rubId")
                .and_then(Value::as_str)
                .unwrap_or("rub_new");
            let subject = payload
                .get("subject")
                .and_then(Value::as_str)
                .unwrap_or("");

            let (sec, pts, options, tf_items, rubrics) = match qt {
                "TRUE_FALSE_GROUP" => (
                    "PART_II",
                    100,
                    json!([]),
                    json!([
                        { "id": "a", "content": "", "is_true": true },
                        { "id": "b", "content": "", "is_true": false },
                        { "id": "c", "content": "", "is_true": true },
                        { "id": "d", "content": "", "is_true": false }
                    ]),
                    json!([]),
                ),
                "SHORT_ANSWER" => ("PART_III", 50, json!([]), json!([]), json!([])),
                "ESSAY" => (
                    "PART_IV",
                    200,
                    json!([]),
                    json!([]),
                    json!([{ "id": rub_id, "description": "Lập luận đúng", "max_score_centi": 100 }]),
                ),
                _ => ("PART_I", 25, json!(["", "", "", ""]), json!([]), json!([])),
            };

            json!({
                "id": qid,
                "content": "",
                "options": options,
                "correct_index": 0,
                "explanation": "",
                "topic_tag": subject,
                "difficulty": "medium",
                "question_type": qt,
                "section": sec,
                "points_centi": pts,
                "cognitive_level": "UNDERSTAND",
                "true_false_items": tf_items,
                "accepted_answers": [],
                "numeric_tolerance": 0,
                "rubric_criteria": rubrics,
                "allow_essay_images": qt == "ESSAY",
            })
            .to_string()
        }
        "batch_points" => {
            let mut questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let target_sec = payload
                .get("section")
                .and_then(Value::as_str)
                .unwrap_or("PART_I");
            let raw_str = payload
                .get("rawPoints")
                .and_then(Value::as_str)
                .unwrap_or("");
            let parsed = raw_str.trim().replace(',', ".").parse::<f64>();
            let Ok(num) = parsed else {
                return json!({ "ok": false, "warning": "Nhập số điểm hợp lệ (>= 0)." }).to_string();
            };
            if !num.is_finite() || num < 0.0 {
                return json!({ "ok": false, "warning": "Nhập số điểm hợp lệ (>= 0)." }).to_string();
            }
            let centi = (num * 100.0).round() as i64;
            let mut updated = 0usize;
            for q in &mut questions {
                let sec = q.get("section").and_then(Value::as_str).unwrap_or("PART_I");
                if sec == target_sec {
                    if let Some(obj) = q.as_object_mut() {
                        obj.insert("points_centi".into(), json!(centi));
                        updated += 1;
                    }
                }
            }
            json!({
                "ok": true,
                "questions": questions,
                "updatedCount": updated,
                "centi": centi,
                "parsedPoints": num,
                "sectionLabel": section_short_label(target_sec),
            })
            .to_string()
        }
        "sub_exam_counts" => {
            let questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let sub_cfg = payload.get("subExamConfig").cloned().unwrap_or(Value::Null);
            let counts = compute_section_counts(&questions);
            let sec_keys = ["PART_I", "PART_II", "PART_III", "PART_IV"];

            let mut sub_counts = counts;
            let enabled = sub_cfg.get("enabled").and_then(Value::as_bool).unwrap_or(false);
            if enabled {
                let mode = sub_cfg.get("mode").and_then(Value::as_str).unwrap_or("total");
                if mode == "by_group" {
                    for (i, k) in sec_keys.iter().enumerate() {
                        sub_counts[i] = get_group_count(&sub_cfg, k);
                    }
                } else {
                    let total_avail = questions.len();
                    let req = sub_cfg
                        .get("question_count")
                        .and_then(Value::as_u64)
                        .unwrap_or(0) as usize;
                    let clamped_req = req.min(total_avail);
                    sub_counts = [0, 0, 0, 0];
                    if total_avail > 0 && clamped_req > 0 {
                        let active: Vec<usize> =
                            (0..4).filter(|&i| counts[i] > 0).collect();
                        let mut assigned = 0usize;
                        for (pos, &i) in active.iter().enumerate() {
                            if pos == active.len() - 1 {
                                sub_counts[i] = clamped_req.saturating_sub(assigned);
                            } else {
                                let share = (((clamped_req as f64) * (counts[i] as f64))
                                    / (total_avail as f64))
                                    .round() as usize;
                                let bounded = share.min(counts[i]);
                                sub_counts[i] = bounded;
                                assigned += bounded;
                            }
                        }
                    }
                }
            }

            json!({
                "sectionCounts": {
                    "PART_I": counts[0],
                    "PART_II": counts[1],
                    "PART_III": counts[2],
                    "PART_IV": counts[3],
                },
                "subExamSectionCounts": {
                    "PART_I": sub_counts[0],
                    "PART_II": sub_counts[1],
                    "PART_III": sub_counts[2],
                    "PART_IV": sub_counts[3],
                }
            })
            .to_string()
        }
        "validate_save" => {
            let title = payload.get("title").and_then(Value::as_str).unwrap_or("").trim();
            let questions = payload
                .get("questions")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let custom_slug = payload
                .get("customSlug")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let code_available = payload
                .get("codeAvailable")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            let sub_cfg = payload.get("subExamConfig").cloned().unwrap_or(Value::Null);

            if title.is_empty() {
                return json!({ "ok": false, "warning": "Vui lòng nhập tiêu đề đề thi." }).to_string();
            }
            if questions.is_empty() {
                return json!({ "ok": false, "warning": "Đề thi cần ít nhất 1 câu hỏi." }).to_string();
            }
            if !custom_slug.is_empty() && !code_available {
                return json!({
                    "ok": false,
                    "warning": "Mã đề tùy chỉnh đã tồn tại. Hãy chọn mã khác hoặc một trong các gợi ý."
                })
                .to_string();
            }

            if sub_cfg.get("enabled").and_then(Value::as_bool).unwrap_or(false) {
                let total_score = sub_cfg
                    .get("total_score")
                    .and_then(Value::as_f64)
                    .unwrap_or(-1.0);
                if !total_score.is_finite() || total_score < 0.0 {
                    return json!({
                        "ok": false,
                        "warning": "Tổng điểm đề con phải lớn hơn hoặc bằng 0."
                    })
                    .to_string();
                }
                let mode = sub_cfg.get("mode").and_then(Value::as_str).unwrap_or("total");
                if mode == "total" {
                    let q_cnt = sub_cfg
                        .get("question_count")
                        .and_then(Value::as_u64)
                        .unwrap_or(0) as usize;
                    if q_cnt == 0 || q_cnt > questions.len() {
                        return json!({
                            "ok": false,
                            "warning": format!("Số lượng câu đề con phải từ 1 đến {}.", questions.len())
                        })
                        .to_string();
                    }
                } else {
                    let counts = compute_section_counts(&questions);
                    let sec_keys = ["PART_I", "PART_II", "PART_III", "PART_IV"];
                    let mut sum = 0usize;
                    for (i, sec) in sec_keys.iter().enumerate() {
                        let req_cnt = get_group_count(&sub_cfg, sec);
                        if req_cnt > counts[i] {
                            return json!({
                                "ok": false,
                                "warning": format!(
                                    "{} chỉ có {} câu, không thể rút {} câu.",
                                    section_short_label(sec),
                                    counts[i],
                                    req_cnt
                                )
                            })
                            .to_string();
                        }
                        sum += req_cnt;
                    }
                    if sum == 0 {
                        return json!({
                            "ok": false,
                            "warning": "Vui lòng nhập ít nhất 1 câu hỏi cho một Phần trong chế độ Lấy theo nhóm."
                        })
                        .to_string();
                    }
                }
            }

            json!({ "ok": true, "warning": null }).to_string()
        }
        "build_save_payload" => {
            let trim_s = |k: &str| -> String {
                payload
                    .get(k)
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim()
                    .to_string()
            };
            let lb_cfg = payload
                .get("leaderboardConfig")
                .cloned()
                .unwrap_or_else(|| json!({ "enabled": true, "priority_order": ["highest", "first", "latest"], "tie_breaker": "duration_asc" }));
            let norm_order = normalize_leaderboard_order(
                lb_cfg.get("priority_order").and_then(Value::as_array),
            );
            let lb_enabled = lb_cfg.get("enabled").and_then(Value::as_bool).unwrap_or(true);
            let lb_tie = lb_cfg
                .get("tie_breaker")
                .and_then(Value::as_str)
                .unwrap_or("duration_asc");
            let legacy_mode = criterion_to_legacy_mode(norm_order[0].as_str());

            let raw_questions = payload
                .get("questions")
                .cloned()
                .unwrap_or_else(|| json!([]));
            let sanitized_qs_str = exam_sanitize_publish_json_impl(&raw_questions.to_string());
            let sanitized_qs: Value =
                serde_json::from_str(&sanitized_qs_str).unwrap_or_else(|_| json!([]));

            let review_policy = payload
                .get("reviewPolicy")
                .and_then(Value::as_str)
                .unwrap_or("IMMEDIATE_FULL");
            let grade = trim_s("grade");
            let duration = payload
                .get("durationMinutes")
                .and_then(Value::as_i64)
                .unwrap_or(0)
                .max(0);

            let mut out = Map::new();
            out.insert("title".into(), json!(trim_s("title")));
            out.insert("subject".into(), json!(trim_s("subject")));
            out.insert("grade".into(), json!(grade));
            out.insert("grade_level".into(), json!(grade));
            out.insert("organization".into(), json!(trim_s("organization")));
            out.insert("school_year".into(), json!(trim_s("schoolYear")));
            out.insert("original_code".into(), json!(trim_s("originalCode")));
            out.insert("description".into(), json!(trim_s("description")));
            out.insert("duration_minutes".into(), json!(duration));
            out.insert(
                "shuffle_questions".into(),
                json!(payload.get("shuffleQuestions").and_then(Value::as_bool).unwrap_or(true)),
            );
            out.insert(
                "shuffle_options".into(),
                json!(payload.get("shuffleOptions").and_then(Value::as_bool).unwrap_or(true)),
            );
            out.insert(
                "shuffle_true_false_items".into(),
                json!(payload.get("shuffleTfItems").and_then(Value::as_bool).unwrap_or(false)),
            );
            out.insert(
                "show_result_immediately".into(),
                json!(review_policy == "IMMEDIATE_FULL"),
            );
            out.insert(
                "require_login".into(),
                json!(payload.get("requireLogin").and_then(Value::as_bool).unwrap_or(false)),
            );
            out.insert(
                "ask_class_name".into(),
                json!(payload.get("askClassName").and_then(Value::as_bool).unwrap_or(true)),
            );
            out.insert(
                "max_attempts".into(),
                json!(payload.get("maxAttempts").and_then(Value::as_i64).unwrap_or(0).max(0)),
            );
            out.insert(
                "visibility".into(),
                json!(payload.get("visibility").and_then(Value::as_str).unwrap_or("LINK_ONLY")),
            );
            out.insert(
                "exam_mode".into(),
                json!(payload.get("examMode").and_then(Value::as_str).unwrap_or("EXAM")),
            );
            out.insert("review_policy".into(), json!(review_policy));
            out.insert("leaderboard_mode".into(), json!(legacy_mode));
            out.insert("leaderboard_public".into(), json!(lb_enabled));
            out.insert(
                "leaderboard_config".into(),
                json!({
                    "enabled": lb_enabled,
                    "priority_order": norm_order,
                    "tie_breaker": lb_tie,
                }),
            );
            if let Some(sc) = payload.get("subExamConfig") {
                out.insert("sub_exam_config".into(), sc.clone());
            }
            if let Some(af) = payload.get("availableFromIso").and_then(Value::as_str) {
                out.insert("available_from".into(), json!(af));
            }
            if let Some(at) = payload.get("availableToIso").and_then(Value::as_str) {
                out.insert("available_to".into(), json!(at));
            }
            if let Some(ac) = payload.get("antiCheat") {
                out.insert("anti_cheat_config".into(), ac.clone());
            }
            if let Some(sr) = payload.get("scoringRule") {
                out.insert("scoring_rule".into(), sr.clone());
            }
            if let Some(ss) = payload.get("sectionScoring") {
                out.insert("section_scoring".into(), ss.clone());
            }
            out.insert(
                "exam_theme_id".into(),
                json!(payload.get("examThemeId").and_then(Value::as_str).unwrap_or("exam_theme_default")),
            );
            out.insert(
                "allow_student_theme".into(),
                json!(payload.get("allowStudentTheme").and_then(Value::as_bool).unwrap_or(true)),
            );
            out.insert(
                "passages".into(),
                payload.get("passages").cloned().unwrap_or_else(|| json!([])),
            );
            out.insert("questions".into(), sanitized_qs);
            out.insert("is_published".into(), json!(true));

            let slug = trim_s("customSlug");
            if !slug.is_empty() {
                out.insert("custom_slug".into(), json!(slug));
                out.insert("share_code".into(), json!(slug));
            }
            Value::Object(out).to_string()
        }
        _ => json!({}).to_string(),
    }
}

// ============================================================================
// 2. Learning Path Merger & 7-Day Study Sprint Planner (`LearnPage.tsx`)
// ============================================================================

/// Executes local-first Learning Path operations:
/// - `"merge_paths"`: merges local offline paths with remote synced paths sorted by recency
/// - `"offline_study_sprint"`: generates a 7-day plain-Vietnamese review sprint from weak concepts
pub fn learn_path_op_json_impl(op: &str, payload_json: &str) -> String {
    let payload: Value = serde_json::from_str(payload_json).unwrap_or(Value::Null);
    match op {
        "merge_paths" => {
            let local = payload
                .get("local")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let remote = payload
                .get("remote")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();

            let mut map: HashMap<String, Value> = HashMap::new();
            for mut p in local {
                let id = p.get("id").and_then(Value::as_str).unwrap_or("").to_string();
                if id.is_empty() {
                    continue;
                }
                if let Some(obj) = p.as_object_mut() {
                    obj.insert("is_local_only".into(), json!(true));
                }
                map.insert(id, p);
            }
            for mut p in remote {
                let id = p.get("id").and_then(Value::as_str).unwrap_or("").to_string();
                if id.is_empty() {
                    continue;
                }
                if let Some(obj) = p.as_object_mut() {
                    obj.insert("is_local_only".into(), json!(false));
                }
                map.insert(id, p);
            }

            let mut merged: Vec<Value> = map.into_values().collect();
            merged.sort_by(|a, b| {
                let ta = a
                    .get("updated_at")
                    .or_else(|| a.get("created_at"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                let tb = b
                    .get("updated_at")
                    .or_else(|| b.get("created_at"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                tb.cmp(ta)
            });
            Value::Array(merged).to_string()
        }
        "offline_study_sprint" => {
            let topic = payload
                .get("topic")
                .and_then(Value::as_str)
                .unwrap_or("Chủ đề ôn tập");
            let weak: Vec<String> = payload
                .get("weakConcepts")
                .and_then(Value::as_array)
                .map(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                        .collect()
                })
                .unwrap_or_default();
            let daily_minutes = payload
                .get("dailyMinutes")
                .and_then(Value::as_u64)
                .unwrap_or(35)
                .clamp(15, 120);

            let focus_list = if weak.is_empty() {
                vec![topic.to_string()]
            } else {
                weak
            };

            let day_templates = [
                ("Ngày 1", "Khởi động & vá lỗ hổng nền tảng", "Đọc lại khái niệm cốt lõi, ghi chú công thức quan trọng và làm 5 câu nhận biết."),
                ("Ngày 2", "Hiểu sâu bản chất qua ví dụ mẫu", "Phân tích từng bước lời giải chuẩn và tự giải lại không nhìn đáp án."),
                ("Ngày 3", "Thực hành bài tập vận dụng cơ bản", "Luyện tập 8–10 câu trắc nghiệm nhiều lựa chọn kết hợp câu Đúng/Sai."),
                ("Ngày 4", "Ôn lặp ngắt quãng & xử lý Sổ tay câu sai", "Làm lại toàn bộ các câu đã làm sai ở Ngày 1–3 để đảm bảo không lặp lỗi cũ."),
                ("Ngày 5", "Chinh phục bài tập trả lời ngắn", "Rèn kỹ năng tính toán nhanh, làm tròn chuẩn 4 ký tự và kiểm tra đơn vị."),
                ("Ngày 6", "Thi thử bấm giờ như phòng thi thật", "Hoàn thành 1 đề tổng hợp trọn vẹn trong khung giờ tiêu chuẩn."),
                ("Ngày 7", "Tổng kết sơ đồ tư duy & củng cố tự tin", "Vẽ lại toàn bộ nhánh kiến thức chủ chốt và rà lại các mẹo tránh bẫy đề."),
            ];

            let days: Vec<Value> = day_templates
                .iter()
                .enumerate()
                .map(|(i, &(day_lbl, title_vi, action_vi))| {
                    let concept = &focus_list[i % focus_list.len()];
                    json!({
                        "day": i + 1,
                        "dayLabel": day_lbl,
                        "focusConcept": concept,
                        "title": title_vi,
                        "durationMinutes": daily_minutes,
                        "action": action_vi,
                    })
                })
                .collect();

            json!({
                "topic": topic,
                "totalMinutes": daily_minutes * 7,
                "days": days,
            })
            .to_string()
        }
        _ => json!({}).to_string(),
    }
}

// ============================================================================
// 3. 9-Subject GDPT 2018 Offline A50 Starter Exam Markdown Generator
// ============================================================================

struct OfflineSubjectTemplate {
    subject_vi: &'static str,
    title_vi: &'static str,
    part_i: &'static [(&'static str, [&'static str; 4], usize, &'static str)],
    part_ii_stem: &'static str,
    part_ii_items: [(&'static str, bool); 4],
    part_ii_explain: &'static str,
    part_iii: &'static [(&'static str, &'static str, &'static str)],
}

const OFFLINE_TEMPLATES: &[OfflineSubjectTemplate] = &[
    OfflineSubjectTemplate {
        subject_vi: "Toán học",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN TOÁN (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Cho hàm số $y = x^3 - 3x + 2$. Điểm cực đại của đồ thị hàm số là:",
                ["$(-1; 4)$", "$(1; 0)$", "$(0; 2)$", "$(2; 4)$"],
                0,
                "Ta có $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$. Xét dấu $y'$ đổi dấu từ dương sang âm qua $x = -1$ nên điểm cực đại là $(-1; 4)$.",
            ),
            (
                "Giá trị của tích phân $I = \\int_{0}^{2} (3x^2 + 1)\\,dx$ bằng:",
                ["$8$", "$10$", "$12$", "$6$"],
                1,
                "Nguyên hàm là $F(x) = x^3 + x$. Khi đó $I = (2^3 + 2) - 0 = 10$.",
            ),
            (
                "Trong không gian $Oxyz$, mặt phẳng $(P): 2x - y + 3z - 5 = 0$ có một vectơ pháp tuyến là:",
                ["$\\vec{n} = (2; 1; 3)$", "$\\vec{n} = (2; -1; 3)$", "$\\vec{n} = (-2; -1; 3)$", "$\\vec{n} = (2; -1; -5)$"],
                1,
                "Hệ số trước $x, y, z$ lần lượt là $(2; -1; 3)$.",
            ),
            (
                "Tập nghiệm của bất phương trình $2^{x-1} > 8$ là:",
                ["$(4; +\\infty)$", "$(3; +\\infty)$", "$(2; +\\infty)$", "$(-\\infty; 4)$"],
                0,
                "Vì $8 = 2^3$ và cơ số $2 > 1$ nên $x - 1 > 3 \\Leftrightarrow x > 4$.",
            ),
        ],
        part_ii_stem: "Cho hàm số $f(x) = \\frac{2x - 1}{x - 1}$ có đồ thị $(C)$. Xét tính đúng sai của các mệnh đề sau:",
        part_ii_items: [
            ("Tập xác định của hàm số là $D = \\mathbb{R} \\setminus \\{1\\}$.", true),
            ("Đồ thị $(C)$ có tiệm cận đứng $x = 1$ và tiệm cận ngang $y = 2$.", true),
            ("Hàm số đồng biến trên mỗi khoảng xác định.", false),
            ("Giao điểm của $(C)$ với trục tung là điểm $A(0; 1)$.", true),
        ],
        part_ii_explain: "Đạo hàm $f'(x) = \\frac{-1}{(x-1)^2} < 0$ nên hàm số nghịch biến trên từng khoảng xác định; tại $x = 0$ có $f(0) = 1$.",
        part_iii: &[
            (
                "Tính giá trị lớn nhất của hàm số $y = -x^2 + 6x - 5$ trên đoạn $[0; 5]$.",
                "4",
                "Đỉnh parabol có hoành độ $x = 3 \\in [0; 5]$, khi đó $y(3) = -9 + 18 - 5 = 4$.",
            ),
            (
                "Một hình lập phương có cạnh bằng $a = 3$. Tính thể tích khối lập phương đó.",
                "27",
                "Thể tích $V = a^3 = 3^3 = 27$.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Vật lí",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN VẬT LÍ (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Một chất điểm dao động điều hòa với phương trình $x = 6\\cos(4\\pi t)\\text{ (cm)}$. Chu kỳ dao động của chất điểm là:",
                ["$0,25\\text{ s}$", "$0,5\\text{ s}$", "$2\\text{ s}$", "$4\\text{ s}$"],
                1,
                "Tần số góc $\\omega = 4\\pi\\text{ rad/s}$ nên chu kỳ $T = \\frac{2\\pi}{\\omega} = 0,5\\text{ s}$.",
            ),
            (
                "Đơn vị đo cường độ điện trường trong hệ SI là:",
                ["Vôn trên mét ($\\text{V/m}$)", "Jun trên mét ($\\text{J/m}$)", "Cu-lông ($\\text{C}$)", "Oát ($\\text{W}$)"],
                0,
                "Theo định nghĩa $E = U/d$, đơn vị cường độ điện trường là $\\text{V/m}$.",
            ),
            (
                "Trong thí nghiệm giao thoa sóng cơ với hai nguồn cùng pha có bước sóng $\\lambda = 4\\text{ cm}$, khoảng cách giữa hai cực đại liên tiếp trên đoạn nối hai nguồn là:",
                ["$1\\text{ cm}$", "$2\\text{ cm}$", "$4\\text{ cm}$", "$8\\text{ cm}$"],
                1,
                "Khoảng cách giữa hai cực đại liên tiếp trên đoạn nối hai nguồn là $\\lambda/2 = 2\\text{ cm}$.",
            ),
            (
                "Nội năng của một vật phụ thuộc vào:",
                ["Nhiệt độ và thể tích của vật", "Chỉ vận tốc chuyển động của vật", "Độ cao của vật so với mặt đất", "Khối lượng riêng của không khí xung quanh"],
                0,
                "Nội năng gồm tổng động năng phân tử (phụ thuộc nhiệt độ) và thế năng tương tác phân tử (phụ thuộc thể tích).",
            ),
        ],
        part_ii_stem: "Đặt điện áp không đổi $U = 12\\text{ V}$ vào hai đầu đoạn mạch gồm hai điện trở $R_1 = 4\\,\\Omega$ và $R_2 = 2\\,\\Omega$ mắc nối tiếp. Xét các nhận định sau:",
        part_ii_items: [
            ("Điện trở tương đương của đoạn mạch là $R_{\\text{tđ}} = 6\\,\\Omega$.", true),
            ("Cường độ dòng điện chạy trong mạch chính là $I = 2\\text{ A}$.", true),
            ("Hiệu điện thế hai đầu $R_1$ nhỏ hơn hiệu điện thế hai đầu $R_2$.", false),
            ("Công suất tiêu thụ toàn mạch bằng $24\\text{ W}$.", true),
        ],
        part_ii_explain: "Mạch nối tiếp có $R_{\\text{tđ}} = 4 + 2 = 6\\,\\Omega$, $I = 12/6 = 2\\text{ A}$, $U_1 = 8\\text{ V} > U_2 = 4\\text{ V}$, và $P = U\\cdot I = 24\\text{ W}$.",
        part_iii: &[
            (
                "Một vật rơi tự do từ độ cao $h = 20\\text{ m}$ tại nơi có $g = 10\\text{ m/s}^2$. Thời gian rơi của vật là bao nhiêu giây?",
                "2",
                "Ta có $t = \\sqrt{2h/g} = \\sqrt{40/10} = 2\\text{ s}$.",
            ),
            (
                "Một lò xo có độ cứng $k = 100\\text{ N/m}$ bị giãn thêm $\\Delta l = 0,05\\text{ m}$. Độ lớn lực đàn hồi bằng bao nhiêu Niutơn?",
                "5",
                "Theo định luật Hooke: $F_{\\text{đh}} = k|\\Delta l| = 100 \\cdot 0,05 = 5\\text{ N}$.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Hóa học",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN HÓA HỌC (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Số hiệu nguyên tử của nguyên tố Carbon ($\\text{C}$) là $6$. Số electron lớp ngoài cùng của nguyên tử Carbon ở trạng thái cơ bản là:",
                ["$2$", "$4$", "$6$", "$8$"],
                1,
                "Cấu hình electron của Carbon ($Z=6$) là $1s^2 2s^2 2p^2$, có 4 electron lớp ngoài cùng.",
            ),
            (
                "Chất nào sau đây thuộc loại ester?",
                ["$\\text{CH}_3\\text{COOH}$", "$\\text{CH}_3\\text{COOC}_2\\text{H}_5$", "$\\text{C}_2\\text{H}_5\\text{OH}$", "$\\text{CH}_3\\text{CHO}$"],
                1,
                "Ethyl acetate ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$) có nhóm chức $-\\text{COO}-$ của ester.",
            ),
            (
                "Dung dịch chất nào sau đây làm quỳ tím chuyển sang màu xanh?",
                ["$\\text{HCl}$", "$\\text{NaOH}$", "$\\text{NaCl}$", "$\\text{H}_2\\text{SO}_4$"],
                1,
                "$\\text{NaOH}$ là base mạnh phân li hoàn toàn ra $\\text{OH}^-$, làm quỳ tím hóa xanh.",
            ),
            (
                "Kim loại nào sau đây có tính dẫn điện tốt nhất ở điều kiện thường?",
                ["$\\text{Ag}$", "$\\text{Cu}$", "$\\text{Al}$", "$\\text{Fe}$"],
                0,
                "Thứ tự dẫn điện giảm dần của kim loại phổ biến là $\\text{Ag} > \\text{Cu} > \\text{Au} > \\text{Al} > \\text{Fe}$.",
            ),
        ],
        part_ii_stem: "Cho phản ứng thuận nghịch tổng hợp ammonia: $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$ với $\\Delta_r H^\\circ_{298} = -91,8\\text{ kJ}$. Xét các phát biểu sau:",
        part_ii_items: [
            ("Phản ứng thuận là phản ứng tỏa nhiệt.", true),
            ("Khi tăng áp suất chung của hệ, cân bằng chuyển dịch theo chiều thuận.", true),
            ("Chất xúc tác sắt làm chuyển dịch cân bằng về phía tạo nhiều $\\text{NH}_3$ hơn.", false),
            ("Tăng nồng độ khí $\\text{N}_2$ làm tăng hiệu suất chuyển hóa $\\text{H}_2$.", true),
        ],
        part_ii_explain: "Chất xúc tác chỉ làm tăng tốc độ phản ứng thuận và nghịch như nhau, không làm chuyển dịch vị trí cân bằng hóa học.",
        part_iii: &[
            (
                "Hòa tan hoàn toàn $5,6\\text{ g}$ sắt ($M = 56$) bằng dung dịch $\\text{HCl}$ dư. Số mol khí $\\text{H}_2$ thu được là bao nhiêu?",
                "0,1",
                "Phương trình $\\text{Fe} + 2\\text{HCl} \\to \\text{FeCl}_2 + \\text{H}_2\\uparrow$, suy ra $n_{\\text{H}_2} = n_{\\text{Fe}} = 5,6/56 = 0,1\\text{ mol}$.",
            ),
            (
                "Giá trị pH của dung dịch $\\text{HCl}$ nồng độ $0,01\\text{ M}$ ở $25^\\circ\\text{C}$ bằng bao nhiêu?",
                "2",
                "$[\\text{H}^+] = 10^{-2}\\text{ M} \\Rightarrow \\text{pH} = -\\log(10^{-2}) = 2$.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Sinh học",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN SINH HỌC (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Bào quan nào trong tế bào nhân thực đóng vai trò chính tạo ra năng lượng ATP qua hô hấp tế bào?",
                ["Ti thể", "Bộ máy Golgi", "Không bào", "Lysosome"],
                0,
                "Ti thể là trung tâm hô hấp hiếu khí tạo phần lớn ATP cho tế bào nhân thực.",
            ),
            (
                "Theo nguyên tắc bổ sung trong cấu trúc xoắn kép DNA, nucleotide loại Adenine (A) liên kết với loại nào?",
                ["Thymine (T)", "Guanine (G)", "Cytosine (C)", "Uracil (U)"],
                0,
                "Trong phân tử DNA mạch kép, A liên kết với T bằng 2 liên kết hydro, G liên kết với C bằng 3 liên kết hydro.",
            ),
            (
                "Phép lai giữa hai cơ thể dị hợp tử về một cặp gene $Aa \\times Aa$ (trội hoàn toàn) cho tỉ lệ kiểu hình ở đời con là:",
                ["$1 : 1$", "$3 : 1$", "$1 : 2 : 1$", "$9 : 3 : 3 : 1$"],
                1,
                "Đời con có tỉ lệ kiểu gene $1\\,AA : 2\\,Aa : 1\\,aa$, do trội hoàn toàn nên tỉ lệ kiểu hình là $3$ trội : $1$ lặn.",
            ),
            (
                "Quá trình phiên mã tổng hợp phân tử RNA diễn ra theo nguyên tắc bổ sung nhờ enzyme chính là:",
                ["RNA polymerase", "DNA ligase", "Amylase", "Pepsin"],
                0,
                "Enzyme RNA polymerase trượt trên mạch khuôn $3' \\to 5'$ của gene để tổng hợp mạch mRNA theo chiều $5' \\to 3'$.",
            ),
        ],
        part_ii_stem: "Một đoạn phân tử DNA mạch kép có tổng số $2400$ nucleotide, trong đó số nucleotide loại A chiếm $20\\%$ tổng số nucleotide của đoạn. Xét các nhận định sau:",
        part_ii_items: [
            ("Số nucleotide loại T của đoạn DNA là $480$.", true),
            ("Tỉ lệ phần trăm số nucleotide loại G là $30\\%$.", true),
            ("Chiều dài của đoạn DNA này là $5100\\,\\text{\\AA}$.", false),
            ("Tổng số liên kết hydro giữa các cặp base là $3120$.", true),
        ],
        part_ii_explain: "Ta có $A = T = 20\\% \\times 2400 = 480$; $G = C = 30\\% \\times 2400 = 720$; chiều dài $L = (2400/2) \\times 3,4 = 4080\\,\\text{\\AA}$; liên kết H $= 2A + 3G = 3120$.",
        part_iii: &[
            (
                "Một tế bào sinh dưỡng có bộ nhiễm sắc thể lưỡng bội $2n = 14$ nguyên phân liên tiếp $3$ lần sẽ tạo ra bao nhiêu tế bào con?",
                "8",
                "Số tế bào con sau $k$ lần nguyên phân là $2^k = 2^3 = 8$.",
            ),
            (
                "Một phân tử mRNA có chiều dài gồm $300$ nucleotide (không kể bộ ba kết thúc) mã hóa cho chuỗi polypeptide sơ khai gồm tối đa bao nhiêu amino acid?",
                "100",
                "Mỗi bộ ba gồm 3 nucleotide mã hóa 1 amino acid nên có $300 / 3 = 100$ amino acid.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Tin học",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN TIN HỌC (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Độ phức tạp thời gian của thuật toán tìm kiếm nhị phân trên mảng đã sắp xếp gồm $n$ phần tử là:",
                ["$O(1)$", "$O(\\log n)$", "$O(n)$", "$O(n^2)$"],
                1,
                "Mỗi bước so sánh thu hẹp một nửa không gian tìm kiếm nên số bước tối đa tỉ lệ với $\\log_2 n$.",
            ),
            (
                "Giá trị thập phân của số nhị phân $10110_2$ là:",
                ["$20$", "$22$", "$24$", "$26$"],
                1,
                "$1\\cdot 16 + 0\\cdot 8 + 1\\cdot 4 + 1\\cdot 2 + 0\\cdot 1 = 22$.",
            ),
            (
                "Cấu trúc dữ liệu ngăn xếp (Stack) hoạt động theo nguyên tắc nào?",
                ["Vào trước ra trước (FIFO)", "Vào sau ra trước (LIFO)", "Truy cập ngẫu nhiên theo khóa", "Sắp xếp tự động tăng dần"],
                1,
                "Phần tử được đẩy vào sau cùng trên đỉnh ngăn xếp sẽ được lấy ra đầu tiên (LIFO).",
            ),
            (
                "Trong cơ sở dữ liệu quan hệ, khóa chính (Primary Key) của một bảng có đặc điểm nào sau đây?",
                ["Giá trị duy nhất và không được để trống (NULL)", "Có thể trùng lặp giữa các hàng", "Chỉ được dùng kiểu văn bản", "Một bảng bắt buộc phải có hai khóa chính riêng biệt"],
                0,
                "Khóa chính dùng để định danh duy nhất mỗi bản ghi trong bảng nên không trùng và không NULL.",
            ),
        ],
        part_ii_stem: "Xét thuật toán sắp xếp trộn (MergeSort) áp dụng cho một dãy gồm $n$ số nguyên dương. Xét tính đúng sai của các nhận định sau:",
        part_ii_items: [
            ("Thuật toán áp dụng chiến lược chia để trị (Divide and Conquer).", true),
            ("Độ phức tạp thời gian trong trường hợp xấu nhất là $O(n \\log n)$.", true),
            ("Thuật toán luôn sắp xếp tại chỗ với bộ nhớ phụ $O(1)$.", false),
            ("Thuật toán đảm bảo tính ổn định (giữ nguyên thứ tự tương đối các phần tử bằng nhau).", true),
        ],
        part_ii_explain: "MergeSort chuẩn cần mảng phụ kích thước $O(n)$ khi trộn hai nửa đã sắp xếp, và có độ phức tạp ổn định $O(n \\log n)$ trong mọi trường hợp.",
        part_iii: &[
            (
                "Một đồ thị cây có $15$ đỉnh thì có đúng bao nhiêu cạnh?",
                "14",
                "Cây liên thông không chu trình có $V$ đỉnh luôn có đúng $V - 1 = 14$ cạnh.",
            ),
            (
                "Số nhị phân $1111_2$ tương ứng với giá trị thập phân nào?",
                "15",
                "$8 + 4 + 2 + 1 = 15$.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Ngữ văn",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN NGỮ VĂN (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Thể thơ truyền thống của dân tộc Việt Nam có cấu trúc xen kẽ một dòng 6 tiếng và một dòng 8 tiếng là:",
                ["Lục bát", "Thất ngôn bát cú", "Song thất lục bát", "Tự do"],
                0,
                "Thơ lục bát gồm từng cặp câu 6 chữ – 8 chữ với quy luật hiệp vần lưng ở tiếng thứ 6 câu bát.",
            ),
            (
                "Trong câu thơ \"Mặt trời của bắp thì nằm trên đồi / Mặt trời của mẹ em nằm trên lưng\", hình ảnh \"mặt trời của mẹ\" sử dụng biện pháp tu từ nào?",
                ["Ẩn dụ", "Đảo ngữ", "Nói giảm nói tránh", "Chơi chữ"],
                0,
                "Hình ảnh đứa con được ví ngầm như mặt trời mang lại ánh sáng, niềm tin và nguồn sống cho người mẹ.",
            ),
            (
                "Tác phẩm Truyện Kiều của đại thi hào Nguyễn Du được sáng tác bằng chữ nào?",
                ["Chữ Nôm", "Chữ Quốc ngữ", "Chữ Hán", "Chữ Pháp"],
                0,
                "Nguyễn Du sáng tác Truyện Kiều gồm 3254 câu thơ lục bát bằng chữ Nôm.",
            ),
            (
                "Phương thức biểu đạt chính của một văn bản nghị luận xã hội là:",
                ["Nghị luận", "Miêu tả", "Biểu cảm", "Hành chính – công vụ"],
                0,
                "Văn bản nghị luận xã hội sử dụng lí lẽ và dẫn chứng để thuyết phục người đọc về một vấn đề đời sống.",
            ),
        ],
        part_ii_stem: "Khi phân tích một tác phẩm truyện ngắn hiện đại, xét tính đúng sai của các nhận định sau:",
        part_ii_items: [
            ("Tình huống truyện đóng vai trò hạt nhân giúp bộc lộ tính cách và số phận nhân vật.", true),
            ("Điểm nhìn trần thuật có thể dịch chuyển linh hoạt giữa người kể chuyện và nhân vật.", true),
            ("Truyện ngắn hiện đại bắt buộc phải viết theo trình tự thời gian tuyến tính tuyệt đối.", false),
            ("Chi tiết nghệ thuật đắt giá giúp cô đọng tư tưởng chủ đề của tác phẩm.", true),
        ],
        part_ii_explain: "Truyện ngắn hiện đại thường sử dụng kết cấu đồng hiện, hồi tưởng, đảo trật tự thời gian để tăng chiều sâu tâm lí.",
        part_iii: &[
            (
                "Một bài thơ thất ngôn tứ tuyệt Đường luật gồm đúng bao nhiêu dòng thơ?",
                "4",
                "Thất ngôn tứ tuyệt gồm 4 câu, mỗi câu 7 tiếng.",
            ),
            (
                "Một cặp câu lục bát hoàn chỉnh gồm tổng cộng bao nhiêu tiếng?",
                "14",
                "Câu lục có 6 tiếng và câu bát có 8 tiếng, tổng cộng $6 + 8 = 14$ tiếng.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Lịch sử",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN LỊCH SỬ (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Ngày 2 tháng 9 năm 1945 tại Quảng trường Ba Đình, Chủ tịch Hồ Chí Minh đã đọc văn kiện lịch sử nào?",
                ["Tuyên ngôn Độc lập", "Lời kêu gọi toàn quốc kháng chiến", "Hiệp định Giơ-ne-vơ", "Bình Ngô đại cáo"],
                0,
                "Ngày 2/9/1945, Chủ tịch Hồ Chí Minh đọc bản Tuyên ngôn Độc lập khai sinh nước Việt Nam Dân chủ Cộng hòa.",
            ),
            (
                "Chiến thắng Điện Biên Phủ năm 1954 đã trực tiếp buộc thực dân Pháp phải ký kết văn bản quốc tế nào?",
                ["Hiệp định Giơ-ne-vơ về Đông Dương", "Hiệp định Pa-ri", "Hiệp ước Nhâm Tuất", "Hiệp định Sơ bộ"],
                0,
                "Chiến thắng Điện Biên Phủ (7/5/1954) tạo cơ sở quyết định dẫn tới việc ký Hiệp định Giơ-ne-vơ ngày 21/7/1954.",
            ),
            (
                "Tổ chức Hiệp hội các quốc gia Đông Nam Á (ASEAN) được thành lập năm 1967 tại thành phố nào?",
                ["Băng Cốc (Thái Lan)", "Hà Nội (Việt Nam)", "Gia-các-ta (In-đô-nê-xi-a)", "Ma-ni-la (Phi-líp-pin)"],
                0,
                "Ngày 8/8/1967, 5 nước sáng lập đã ký Tuyên bố Băng Cốc thành lập ASEAN.",
            ),
            (
                "Công cuộc Đổi mới toàn diện đất nước ở Việt Nam được đề ra từ Đại hội đại biểu toàn quốc lần thứ mấy của Đảng?",
                ["Đại hội lần thứ VI (1986)", "Đại hội lần thứ IV (1976)", "Đại hội lần thứ V (1982)", "Đại hội lần thứ VIII (1996)"],
                0,
                "Đại hội đại biểu toàn quốc lần thứ VI (tháng 12/1986) mở đầu đường lối Đổi mới đất nước.",
            ),
        ],
        part_ii_stem: "Xét các nhận định lịch sử về Chiến dịch Hồ Chí Minh mùa Xuân năm 1975:",
        part_ii_items: [
            ("Chiến dịch Hồ Chí Minh là chiến dịch tiến công chiến lược cuối cùng của cuộc kháng chiến chống Mỹ, cứu nước.", true),
            ("Ngày 30 tháng 4 năm 1975, Sài Gòn được giải phóng hoàn toàn, mở ra kỷ nguyên đất nước thống nhất.", true),
            ("Chiến dịch diễn ra kéo dài trong suốt 6 tháng liên tục.", false),
            ("Thắng lợi thể hiện sức mạnh tổng hợp của hậu phương miền Bắc và tiền tuyến miền Nam.", true),
        ],
        part_ii_explain: "Chiến dịch Hồ Chí Minh diễn ra thần tốc từ ngày 26/4/1975 đến trưa 30/4/1975 (5 ngày đêm).",
        part_iii: &[
            (
                "Việt Nam chính thức trở thành thành viên thứ 7 của tổ chức ASEAN vào năm nào?",
                "1995",
                "Ngày 28/7/1995, Việt Nam chính thức gia nhập ASEAN.",
            ),
            (
                "Chiến dịch Điện Biên Phủ năm 1954 diễn ra trong bao nhiêu ngày đêm?",
                "56",
                "Chiến dịch Điện Biên Phủ kéo dài 56 ngày đêm (13/3/1954 – 7/5/1954).",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Địa lí",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN ĐỊA LÍ (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Khí hậu nước ta mang tính chất nhiệt đới ẩm gió mùa chủ yếu do vị trí nằm trong vùng nội chí tuyến kết hợp với:",
                ["Hoạt động của gió mùa châu Á và Biển Đông rộng lớn", "Ảnh hưởng của dòng biển lạnh quanh năm", "Địa hình hoàn toàn bằng phẳng", "Vị trí nằm sâu trong nội địa lục địa"],
                0,
                "Vị trí nội chí tuyến tạo nền nhiệt cao, còn gió mùa và Biển Đông cung cấp độ ẩm dồi dào và chế độ mưa theo mùa.",
            ),
            (
                "Vùng kinh tế nào của Việt Nam có sản lượng lương thực lúa gạo lớn nhất cả nước?",
                ["Đồng bằng sông Cửu Long", "Tây Nguyên", "Trung du và miền núi Bắc Bộ", "Duyên hải Nam Trung Bộ"],
                0,
                "Đồng bằng sông Cửu Long chiếm hơn 50% sản lượng lúa và trên 90% lượng gạo xuất khẩu của cả nước.",
            ),
            (
                "Đỉnh núi cao nhất Việt Nam và khu vực Đông Dương là:",
                ["Phan-xi-păng", "Ngọc Linh", "Pu Si Lung", "Bạch Mã"],
                0,
                "Đỉnh Phan-xi-păng thuộc dãy Hoàng Liên Sơn cao 3.147 m.",
            ),
            (
                "Đặc điểm nổi bật của hệ thống sông ngòi nước ta là:",
                ["Mạng lưới dày đặc, nhiều nước, giàu phù sa và chế độ nước theo mùa", "Ít sông và đóng băng vào mùa đông", "Dòng chảy ổn định quanh năm không thay đổi", "Tất cả sông đều chảy theo hướng Nam – Bắc"],
                0,
                "Khí hậu mưa nhiều theo mùa trên địa hình đồi núi cắt xẻ tạo nên mạng lưới sông dày đặc và thủy chế hai mùa lũ – cạn.",
            ),
        ],
        part_ii_stem: "Xét tính đúng sai của các nhận định về vị trí địa lí và tài nguyên thiên nhiên Việt Nam:",
        part_ii_items: [
            ("Việt Nam nằm ở rìa phía đông của bán đảo Đông Dương, gần trung tâm khu vực Đông Nam Á.", true),
            ("Nước ta có đường bờ biển dài trên 3.260 km thuận lợi phát triển kinh tế biển tổng hợp.", true),
            ("Phần đất liền Việt Nam hoàn toàn không chịu ảnh hưởng của bão nhiệt đới.", false),
            ("Địa hình đồi núi chiếm khoảng 3/4 diện tích phần đất liền nhưng chủ yếu là đồi núi thấp.", true),
        ],
        part_ii_explain: "Việt Nam nằm trong ổ bão Tây Thái Bình Dương nên chịu tác động thường xuyên của bão nhiệt đới vào mùa hè – thu.",
        part_iii: &[
            (
                "Cả nước Việt Nam nằm trọn trong múi giờ quốc tế số mấy (UTC+)?",
                "7",
                "Giờ chuẩn Việt Nam thuộc múi giờ số 7 (UTC+7).",
            ),
            (
                "Đất liền Việt Nam tiếp giáp trực tiếp với bao nhiêu quốc gia láng giềng?",
                "3",
                "Đất liền Việt Nam giáp Trung Quốc ở phía Bắc, Lào và Campuchia ở phía Tây.",
            ),
        ],
    },
    OfflineSubjectTemplate {
        subject_vi: "Tiếng Anh",
        title_vi: "ĐỀ KIỂM TRA ĐỊNH KỲ MÔN TIẾNG ANH (CHUẨN GDPT 2018)",
        part_i: &[
            (
                "Choose the best answer: She ______ in Hanoi since she graduated from university in 2021.",
                ["has lived", "lived", "lives", "is living"],
                0,
                "Dấu hiệu \"since + mốc thời gian quá khứ\" dùng thì Hiện tại hoàn thành (has/have + V3/ed).",
            ),
            (
                "Choose the best answer: If we protect the local forests, many endangered species ______ survive.",
                ["will", "would", "had", "were"],
                0,
                "Câu điều kiện loại 1 diễn tả kết quả có thể xảy ra ở tương lai: If + S + V(hiện tại đơn), S + will + V.",
            ),
            (
                "Choose the word closest in meaning to \"sustainable\" in environmental protection:",
                ["long-lasting and eco-friendly", "temporary and expensive", "polluted and noisy", "dangerous and rare"],
                0,
                "\"Sustainable\" nghĩa là bền vững, thân thiện với môi trường và duy trì lâu dài.",
            ),
            (
                "Choose the best answer: The science project ______ by our class won first prize yesterday.",
                ["designed", "designing", "to design", "was designed"],
                0,
                "Mệnh đề quan hệ rút gọn dạng bị động dùng quá khứ phân từ (V3/ed): \"designed by our class\".",
            ),
        ],
        part_ii_stem: "Read the notice: \"Our school Green Club will hold a tree-planting morning this Saturday from 7:30 AM to 10:30 AM at the East Garden. Students should bring reusable water bottles; gardening gloves and saplings are provided free of charge.\" Decide whether each statement is True or False:",
        part_ii_items: [
            ("The tree-planting activity takes place on Saturday morning.", true),
            ("The event lasts for three hours at the East Garden.", true),
            ("Participants must buy their own saplings before arriving.", false),
            ("Students are encouraged to bring reusable water bottles.", true),
        ],
        part_ii_explain: "Thông báo ghi rõ cây giống (saplings) và găng tay được phát miễn phí (provided free of charge), nên mệnh đề c là Sai.",
        part_iii: &[
            (
                "How many hours does the Green Club event last (from 7:30 AM to 10:30 AM)?",
                "3",
                "Từ 7:30 đến 10:30 kéo dài đúng 3 giờ.",
            ),
            (
                "How many main verb tenses exist in English basic time frames (Past, Present, Future)?",
                "3",
                "Tiếng Anh chia 3 khung thời gian cơ bản: Quá khứ (Past), Hiện tại (Present) và Tương lai (Future).",
            ),
        ],
    },
];

fn lookup_subject_template(raw_subject: &str) -> &'static OfflineSubjectTemplate {
    let lower = raw_subject.trim().to_lowercase();
    for tpl in OFFLINE_TEMPLATES {
        let s = tpl.subject_vi.to_lowercase();
        if lower == s || lower.contains(&s) {
            return tpl;
        }
    }
    if lower.contains("ly") || lower.contains("lí") || lower.contains("phys") {
        return &OFFLINE_TEMPLATES[1];
    }
    if lower.contains("hoa") || lower.contains("hóa") || lower.contains("chem") {
        return &OFFLINE_TEMPLATES[2];
    }
    if lower.contains("sinh") || lower.contains("bio") {
        return &OFFLINE_TEMPLATES[3];
    }
    if lower.contains("tin") || lower.contains("cs") || lower.contains("info") {
        return &OFFLINE_TEMPLATES[4];
    }
    if lower.contains("van") || lower.contains("văn") || lower.contains("lit") {
        return &OFFLINE_TEMPLATES[5];
    }
    if lower.contains("su") || lower.contains("sử") || lower.contains("hist") {
        return &OFFLINE_TEMPLATES[6];
    }
    if lower.contains("dia") || lower.contains("địa") || lower.contains("geo") {
        return &OFFLINE_TEMPLATES[7];
    }
    if lower.contains("anh") || lower.contains("eng") {
        return &OFFLINE_TEMPLATES[8];
    }
    &OFFLINE_TEMPLATES[0]
}

/// Generates a complete, ready-to-parse Vietnamese GDPT 2018 A50 starter exam template
/// tailored to any of the 9 high-school subjects.
pub fn exam_generate_markdown_template_wasm_impl(subject: &str, duration_minutes: u32) -> String {
    let tpl = lookup_subject_template(subject);
    let dur = duration_minutes.clamp(10, 180);
    let mut lines: Vec<String> = Vec::with_capacity(48);

    lines.push(tpl.title_vi.to_string());
    lines.push(format!("Môn: {}", tpl.subject_vi));
    lines.push(format!("Thời gian làm bài: {dur} phút"));
    lines.push(String::new());

    lines.push("PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.".to_string());
    let letters = ['A', 'B', 'C', 'D'];
    for (idx, &(stem, opts, correct, exp)) in tpl.part_i.iter().enumerate() {
        lines.push(format!("Câu {}: {}", idx + 1, stem));
        for (oi, opt) in opts.iter().enumerate() {
            let prefix = if oi == correct { "*" } else { "" };
            lines.push(format!("{prefix}{}. {opt}", letters[oi]));
        }
        lines.push(format!("Lời giải: {exp}"));
        lines.push(String::new());
    }

    lines.push("PHẦN II. Câu trắc nghiệm đúng sai.".to_string());
    lines.push(format!("Câu 1: {}", tpl.part_ii_stem));
    let sub_letters = ['a', 'b', 'c', 'd'];
    for (si, &(stmt, is_true)) in tpl.part_ii_items.iter().enumerate() {
        let tag = if is_true { "(Đúng)" } else { "(Sai)" };
        lines.push(format!("{}) {} {}", sub_letters[si], stmt, tag));
    }
    lines.push(format!("Lời giải: {}", tpl.part_ii_explain));
    lines.push(String::new());

    lines.push("PHẦN III. Câu trắc nghiệm trả lời ngắn.".to_string());
    for (idx, &(stem, ans, exp)) in tpl.part_iii.iter().enumerate() {
        lines.push(format!("Câu {}: {}", idx + 1, stem));
        lines.push(format!("Đáp án: {ans}"));
        lines.push(format!("Lời giải: {exp}"));
        lines.push(String::new());
    }

    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creator_ops_handle_subexam_allocation_validation_and_payload() {
        let q_tf: Value = serde_json::from_str(&exam_creator_op_json_impl(
            "create_question",
            r#"{"questionType":"TRUE_FALSE_GROUP","id":"q2","subject":"Toán học"}"#,
        ))
        .unwrap();
        assert_eq!(q_tf["section"], "PART_II");
        assert_eq!(q_tf["points_centi"], 100);
        assert_eq!(q_tf["true_false_items"].as_array().unwrap().len(), 4);

        let counts: Value = serde_json::from_str(&exam_creator_op_json_impl(
            "sub_exam_counts",
            &json!({
                "questions": [
                    {"section":"PART_I"},{"section":"PART_I"},{"section":"PART_I"},{"section":"PART_I"},
                    {"section":"PART_II"},{"section":"PART_II"},
                    {"section":"PART_III"},{"section":"PART_III"}
                ],
                "subExamConfig": {"enabled": true, "mode": "total", "question_count": 4}
            })
            .to_string(),
        ))
        .unwrap();
        let sum = counts["subExamSectionCounts"]["PART_I"].as_u64().unwrap()
            + counts["subExamSectionCounts"]["PART_II"].as_u64().unwrap()
            + counts["subExamSectionCounts"]["PART_III"].as_u64().unwrap();
        assert_eq!(sum, 4);

        let bad_val: Value = serde_json::from_str(&exam_creator_op_json_impl(
            "validate_save",
            r#"{"title":"","questions":[]}"#,
        ))
        .unwrap();
        assert_eq!(bad_val["ok"], false);
    }

    #[test]
    fn generates_valid_offline_templates_for_all_9_subjects_without_jargon() {
        for subj in [
            "Toán học", "Vật lí", "Hóa học", "Sinh học", "Tin học",
            "Ngữ văn", "Lịch sử", "Địa lí", "Tiếng Anh",
        ] {
            let md = exam_generate_markdown_template_wasm_impl(subj, 45);
            assert!(md.contains("PHẦN I."));
            assert!(md.contains("PHẦN II."));
            assert!(md.contains("PHẦN III."));
            for bad in ["WASM", "Rust", "MongoDB", "FPS", "JWT", "Azota"] {
                assert!(!md.contains(bad), "Forbidden term {bad} in {subj}");
            }
        }
    }
}
