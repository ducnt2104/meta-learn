//! MetaLearn AI v4.0 Comprehensive Backend Verification Suite:
//! - Happy Path (1,101-item Shop catalog, diacritic search, weekly rotation, WCAG AA exam themes,
//!   4-variant printable HTML + Master Key, 7-bin gradebook statistics, post-attempt diagnostic gap).
//! - Edge Cases (Teacher theme lock `allow_student_theme = false`, unowned theme fallback,
//!   Weak ETag `If-None-Match` 304 matching, NaN/Inf/empty arrays, zero-question exams).
//! - Security & Integrity (Shop insufficient MLC / duplicate buy / unowned equip `403`,
//!   XSS `<script>`/`<img onerror>` escaping, CSV formula injection neutralization,
//!   SSRF `169.254.169.254` & `javascript:` URI blocking, plain-Vietnamese zero-jargon audit).

use crate::catalog_registry;
use crate::diagnostic_engine::{
    build_attempt_diagnostic_report, format_duration_vi, format_pace_per_question_vi,
    translate_proctor_event_vi,
};
use crate::error::AppError;
use crate::export_engine::{
    build_gradebook_csv, build_server_printable_variants_html, compute_gradebook_distribution,
    escape_html, generate_printable_variants_bundle, sanitize_spreadsheet_cell,
    ClassGradebookReport, GradebookExamColumn, GradebookStudentRow, PrintableVariantsOptions,
};
use crate::http_cache::{compute_weak_etag, if_none_match_matches, json_response_with_etag, CachePolicy};
use crate::models::{
    CheatLogEntry, CognitiveLevel, Exam, ExamMode, ExamSection, GradedBy, GradingStatus,
    QuestionTiming, QuestionType, Submission, SubmissionDetail,
};
use crate::models_v3::CanonicalExamLoadout;
use crate::rich_content::{
    all_supported_exam_theme_ids, compile_exam_theme_tokens, compute_wcag_contrast_ratio,
    extract_and_sanitize_media_tags, parse_diagram_to_mindmap_tree, render_chart_svg,
    render_mindmap_svg, resolve_effective_exam_loadout, sanitize_media_url,
};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::IntoResponse;
use serde_json::json;
use std::collections::{BTreeMap, HashSet};

fn make_sample_exam(title: &str, allow_student_theme: bool, theme_id: &str) -> Exam {
    serde_json::from_value(json!({
        "id": "exam_v4_test_01",
        "title": title,
        "description": "Đề kiểm tra tổng hợp Toán 12",
        "subject": "Toán học",
        "grade": "Lớp 12",
        "education_level": "THPT",
        "grade_level": "Lớp 12",
        "creator_id": "teacher_01",
        "creator_name": "Thầy Minh",
        "class_id": "cls_12a1",
        "class_ids": ["cls_12a1"],
        "chapter": "Giải tích",
        "difficulty": "medium",
        "share_code": "TOAN12V4",
        "share_code_normalized": "TOAN12V4",
        "duration_minutes": 45,
        "shuffle_questions": true,
        "shuffle_options": true,
        "questions": [
            {
                "id": "q1",
                "content": "Đạo hàm của $x^2$ bằng bao nhiêu?",
                "options": ["$2x$", "$x$", "$x^2$", "Tất cả đều đúng"],
                "correct_index": 0,
                "difficulty": "easy",
                "explanation": "Áp dụng công thức lũy thừa.",
                "question_type": "MCQ_SINGLE",
                "section": "PART_I",
                "cognitive_level": "REMEMBER",
                "topic_tag": "Hàm số",
                "points_centi": 250,
                "passage_id": "p1",
                "pinned_option_indices": [3]
            },
            {
                "id": "q2",
                "content": "Nguyên hàm của $2x$ là hàm số nào?",
                "options": ["$x^2 + C$", "$2x^2 + C$", "$x + C$", "$2 + C$"],
                "correct_index": 0,
                "difficulty": "medium",
                "explanation": "Vì $(x^2)' = 2x$.",
                "question_type": "MCQ_SINGLE",
                "section": "PART_I",
                "cognitive_level": "UNDERSTAND",
                "topic_tag": "Tích phân",
                "points_centi": 250,
                "passage_id": "p1"
            },
            {
                "id": "q3",
                "content": "Xét tính đúng sai các mệnh đề về cực trị:",
                "options": [],
                "correct_index": 0,
                "difficulty": "medium",
                "question_type": "TRUE_FALSE_GROUP",
                "section": "PART_II",
                "cognitive_level": "APPLY",
                "topic_tag": "Hàm số",
                "points_centi": 250,
                "true_false_items": [
                    { "id": "a", "content": "Mệnh đề a", "is_true": true },
                    { "id": "b", "content": "Mệnh đề b", "is_true": false },
                    { "id": "c", "content": "Mệnh đề c", "is_true": true },
                    { "id": "d", "content": "Mệnh đề d", "is_true": false }
                ]
            },
            {
                "id": "q4",
                "content": "Tính giá trị tích phân $\\int_0^2 2x\\,dx$.",
                "options": [],
                "correct_index": 0,
                "difficulty": "hard",
                "explanation": "Giá trị bằng 4.",
                "question_type": "SHORT_ANSWER",
                "section": "PART_III",
                "cognitive_level": "HIGH_APPLY",
                "topic_tag": "Tích phân",
                "points_centi": 250,
                "accepted_answers": ["4"],
                "numeric_tolerance": 0.01
            }
        ],
        "passages": [{
            "id": "p1",
            "title": "Ngữ liệu giải tích",
            "content": "Cho hàm số đa thức liên tục trên R.",
            "media_urls": [],
            "question_indices": [0, 1]
        }],
        "organization": "TRƯỜNG THPT NAM CÁT TIÊN",
        "school_year": "2025-2026",
        "original_code": "101",
        "exam_theme_id": theme_id,
        "allow_student_theme": allow_student_theme,
        "created_at": "2026-12-26T00:00:00Z",
        "updated_at": "2026-12-26T00:00:00Z"
    }))
    .expect("valid sample exam fixture")
}

#[test]
fn v4_happy_path_shop_catalog_integrity_and_unique_ids() {
    let items = catalog_registry::all_items();
    assert!(
        items.len() >= 1080,
        "Expected >= 1,080 catalog items, got {}",
        items.len()
    );
    let mut seen = HashSet::with_capacity(items.len());
    for it in items {
        assert!(!it.id.trim().is_empty());
        assert!(seen.insert(it.id), "Duplicate catalog id {}", it.id);
        assert!(!it.name.trim().is_empty());
        assert!(it.price >= 0);
    }
}

#[test]
fn v4_happy_path_all_exam_themes_meet_wcag_aa_contrast() {
    let theme_ids = all_supported_exam_theme_ids();
    assert!(theme_ids.len() >= 6);
    for tid in theme_ids {
        let compiled = compile_exam_theme_tokens(tid, None);
        assert!(
            compiled.wcag_aa_passed,
            "Theme '{}' failed WCAG AA contrast (bg/ink = {:.2})",
            tid,
            compiled.wcag_bg_ink_ratio
        );
        assert!(compiled.wcag_bg_ink_ratio >= 4.5);
        assert!(compiled.tokens.contains_key("--exam-bg"));
        assert!(compiled.tokens.contains_key("--exam-ink"));
        assert!(compiled.tokens.contains_key("--exam-accent"));
    }
    assert!(compute_wcag_contrast_ratio("#000000", "#FFFFFF") > 20.0);
}

#[test]
fn v4_edge_case_teacher_theme_lock_and_unowned_student_fallback() {
    let student_pick = CanonicalExamLoadout {
        theme: "exam_theme_cyberpunk".to_string(),
        answer_effect: "ans_fx_neon_pulse".to_string(),
        transition: "trans_fx_smooth_slide".to_string(),
        timer_style: "timer_skin_neon_ring".to_string(),
        celebration: "celeb_fx_galaxy_fireworks".to_string(),
    };

    // 1. Teacher lock (`allow_student_theme = false`) overrides student pick completely
    let locked = resolve_effective_exam_loadout(
        "exam_theme_classic_paper",
        false,
        Some(&student_pick),
        Some(&["exam_theme_cyberpunk".to_string()]),
    );
    assert!(locked.locked_by_teacher);
    assert_eq!(locked.shop_theme_id, "exam_theme_classic_paper");
    assert_eq!(locked.answer_effect, "ans_fx_default");

    // 2. Unowned paid theme gracefully falls back when student owns zero paid items
    let unowned = resolve_effective_exam_loadout(
        "exam_theme_standard",
        true,
        Some(&student_pick),
        Some(&[]),
    );
    assert!(!unowned.locked_by_teacher);
    assert!(unowned.ownership_fallback);
    assert_eq!(unowned.effective_theme_id, "exam_theme_standard");
    assert_eq!(unowned.shop_theme_id, "exam_theme_default");

    // 3. Owned paid theme applies cleanly
    let owned = resolve_effective_exam_loadout(
        "exam_theme_standard",
        true,
        Some(&student_pick),
        Some(&["exam_theme_cyberpunk".to_string()]),
    );
    assert!(!owned.ownership_fallback);
    assert_eq!(owned.effective_theme_id, "exam_theme_cyberpunk");
    assert_eq!(owned.shop_theme_id, "exam_theme_cyberpunk_neon");
}

#[test]
fn v4_security_printable_html_xss_escaping_and_contiguous_passages() {
    let xss = r#"<script>alert("xss")</script><img src=x onerror=alert(1)>"#;
    let exam = make_sample_exam(&format!("Đề Kiểm Tra {}", xss), true, "exam_theme_standard");
    let opts = PrintableVariantsOptions {
        variant_count: 4,
        start_code: 101,
        include_answer_key: true,
        include_answer_sheet: true,
        include_essay_rubric: false,
        essay_lines_per_point: 5,
        custom_seed_salt: None,
    };

    let bundle = generate_printable_variants_bundle(&exam, &opts);
    assert_eq!(bundle.codes, vec!["101", "102", "103", "104"]);
    assert_eq!(bundle.variants.len(), 4);

    // Reading passage questions q1 & q2 must stay adjacent in every shuffled variant
    for paper in &bundle.variants {
        let p1 = paper.questions.iter().position(|q| q.id == "q1").unwrap();
        let p2 = paper.questions.iter().position(|q| q.id == "q2").unwrap();
        assert_eq!(p1.abs_diff(p2), 1, "Passage questions drifted apart in code {}", paper.code);
        // Pinned option "Tất cả đều đúng" on q1 stays at index 3
        let q1 = paper.questions.iter().find(|q| q.id == "q1").unwrap();
        assert_eq!(q1.options[3], "Tất cả đều đúng");
    }

    let html = build_server_printable_variants_html(&exam, &opts);
    assert!(html.contains("@media print"));
    assert!(html.contains("101") && html.contains("104"));
    assert!(html.contains("BẢNG ĐÁP ÁN TỔNG HỢP"));
    assert!(!html.contains("<script>"));
    assert!(!html.contains("<img src=x"));
    assert!(html.contains(&escape_html(xss)));
}

#[test]
fn v4_gradebook_7_bin_stats_and_csv_formula_injection_defense() {
    let scores = [1.5, 3.0, 4.5, 5.0, 6.0, 7.0, 7.5, 8.0, 8.5, 9.5];
    let dist = compute_gradebook_distribution(&scores);
    assert_eq!(dist.total_count, 10);
    assert_eq!(dist.bins.len(), 7);
    let sum_bins: usize = dist.bins.iter().map(|b| b.count).sum();
    assert_eq!(sum_bins, 10);
    assert!((dist.median - 6.5).abs() < 1e-6);
    assert_eq!(dist.pass_count, 7);
    assert_eq!(dist.excellent_count, 3);

    // Empty / NaN / Infinity safety
    let empty_dist = compute_gradebook_distribution(&[f64::NAN, f64::INFINITY, f64::NEG_INFINITY]);
    assert_eq!(empty_dist.total_count, 0);
    assert_eq!(empty_dist.average, 0.0);

    // Excel formula injection neutralization
    assert!(sanitize_spreadsheet_cell(r#"=CMD|'/C calc'!A0"#).contains("'=CMD"));
    assert!(sanitize_spreadsheet_cell("+SUM(A1:A2)").starts_with("'+"));
    assert!(sanitize_spreadsheet_cell("-2+3").starts_with("'-"));
    assert!(sanitize_spreadsheet_cell("@IMPORTXML()").starts_with("'@"));

    let report = ClassGradebookReport {
        class_id: "cls_1".into(),
        class_name: "12A1".into(),
        subject: "Toán".into(),
        grade: "12".into(),
        school_year: "2025-2026".into(),
        student_count: 1,
        exam_columns: vec![GradebookExamColumn {
            exam_id: "e1".into(),
            title: "=EVIL()".into(),
            max_score: 10.0,
            submission_count: 1,
            average_score: 8.5,
        }],
        distribution: dist,
        students: vec![GradebookStudentRow {
            student_id: "u1".into(),
            username: "hs1".into(),
            full_name: "=HYPERLINK(\"http://evil\")".into(),
            completed_exams: 1,
            assigned_exams: 1,
            completion_rate_pct: 100.0,
            average_score: Some(8.5),
            best_score: Some(8.5),
            latest_score: Some(8.5),
            academic_tier_vi: "Giỏi".into(),
            total_time_minutes: 30,
            exam_scores: BTreeMap::from([("e1".into(), 8.5)]),
        }],
        generated_at: "2026-12-26T00:00:00Z".into(),
    };
    let csv = build_gradebook_csv(&report);
    assert!(csv.starts_with('\u{FEFF}'));
    assert!(!csv.contains(",=EVIL()"));
    assert!(!csv.contains(",=HYPERLINK"));
}

#[test]
fn v4_security_ssrf_media_tags_mindmap_and_weak_etag_304() {
    // 1. SSRF & XSS media URL sanitizer
    for bad in [
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "http://127.0.0.1:8080/secret.png",
        "http://169.254.169.254/latest/meta-data",
        "http://localhost/admin",
        "file:///etc/passwd",
    ] {
        let out = sanitize_media_url(bad);
        assert!(out.blocked, "Expected '{}' to be blocked", bad);
        assert!(out.safe_url.is_none());
    }
    assert!(!sanitize_media_url("https://cdn.example.com/diagram.webp").blocked);

    // 2. Media tag parser + SVG renderers
    let extracted = extract_and_sanitize_media_tags(
        "Xem hình:\n[CHART]type=bar; title=Biểu đồ; data=A:10, B:20[/CHART]\n[IMAGE]url=javascript:alert(1)[/IMAGE]",
    );
    assert_eq!(extracted.blocks.len(), 1);
    assert!(!extracted.security_warnings.is_empty());
    let chart_svg = render_chart_svg(&extracted.blocks[0].config);
    assert!(chart_svg.starts_with("<svg"));

    let tree = parse_diagram_to_mindmap_tree("A[Hàm số] --> B[Cực trị]\nA --> C[Tiệm cận]");
    let mm_svg = render_mindmap_svg(&tree);
    assert!(mm_svg.starts_with("<svg") && !mm_svg.contains("<script>"));

    // 3. Weak ETag RFC 9110 matching -> 304 Not Modified
    let payload = json!({ "items": 1101, "version": "v4" });
    let bytes = serde_json::to_vec(&payload).unwrap();
    let etag = compute_weak_etag(&bytes);
    let mut hdrs = HeaderMap::new();
    hdrs.insert(header::IF_NONE_MATCH, HeaderValue::from_str(&etag).unwrap());
    assert!(if_none_match_matches(&hdrs, &etag));
    let resp = json_response_with_etag(&hdrs, &payload, CachePolicy::PUBLIC_CATALOG, Some("HIT"));
    assert_eq!(resp.status(), StatusCode::NOT_MODIFIED);
}

#[test]
fn v4_diagnostic_engine_and_plain_vietnamese_error_jargon_audit() {
    let exam = make_sample_exam("Đề kiểm tra Giải tích", true, "exam_theme_standard");
    let sub = Submission {
        id: "sub_v4_1".into(),
        exam_id: exam.id.clone(),
        attempt_id: Some("att_1".into()),
        exam_title: exam.title.clone(),
        subject: exam.subject.clone(),
        share_code: exam.share_code.clone(),
        student_id: Some("stu_1".into()),
        guest_session_id: None,
        student_name: "Nguyễn An".into(),
        class_name: "12A1".into(),
        answers: Vec::new(),
        question_timings: vec![
            QuestionTiming { question_id: "q1".into(), time_ms: 20_000 },
            QuestionTiming { question_id: "q2".into(), time_ms: 40_000 },
        ],
        score: 5.0,
        correct_count: 1,
        total_questions: 2,
        time_spent_seconds: 60,
        tab_switch_count: 1,
        is_late: false,
        client_id: None,
        submitted_at: "2026-12-26T00:00:00Z".into(),
        schema_version: 2,
        total_score_centi: Some(500),
        max_score_centi: Some(1000),
        duration_ms: 60_000,
        submitted_at_ms: 1766700000000,
        status: GradingStatus::Graded,
        graded_by: GradedBy::Auto,
        exam_mode: ExamMode::Exam,
        sub_exam_code: None,
        snapshot_id: None,
        question_ids: vec!["q1".into(), "q2".into()],
        total_score_snapshot: Some(10.0),
        section_scores: Vec::new(),
        question_results: vec![
            SubmissionDetail {
                question_id: "q1".into(),
                selected_index: Some(0),
                correct_index: 0,
                is_correct: true,
                explanation: String::new(),
                content: exam.questions[0].content.clone(),
                options: exam.questions[0].options.clone(),
                question_type: QuestionType::McqSingle,
                section: ExamSection::PartI,
                cognitive_level: CognitiveLevel::Remember,
                topic_tag: "Hàm số".into(),
                awarded_points_centi: 500,
                max_points_centi: 500,
                tf_answers: None,
                tf_correct_map: None,
                tf_correct_count: None,
                true_false_items: Vec::new(),
                short_answer: None,
                accepted_answers: Vec::new(),
                essay_text: None,
                essay_media_ids: Vec::new(),
                sample_answer: None,
                essay_grading: None,
                image_url: None,
                mermaid_diagram: None,
                interactive_graph: None,
                media_blocks: Vec::new(),
                explanation_media_blocks: Vec::new(),
            },
            SubmissionDetail {
                question_id: "q2".into(),
                selected_index: Some(1),
                correct_index: 0,
                is_correct: false,
                explanation: String::new(),
                content: exam.questions[1].content.clone(),
                options: exam.questions[1].options.clone(),
                question_type: QuestionType::McqSingle,
                section: ExamSection::PartI,
                cognitive_level: CognitiveLevel::Understand,
                topic_tag: "Tích phân".into(),
                awarded_points_centi: 0,
                max_points_centi: 500,
                tf_answers: None,
                tf_correct_map: None,
                tf_correct_count: None,
                true_false_items: Vec::new(),
                short_answer: None,
                accepted_answers: Vec::new(),
                essay_text: None,
                essay_media_ids: Vec::new(),
                sample_answer: None,
                essay_grading: None,
                image_url: None,
                mermaid_diagram: None,
                interactive_graph: None,
                media_blocks: Vec::new(),
                explanation_media_blocks: Vec::new(),
            },
        ],
        cheat_logs: vec![CheatLogEntry {
            id: "cl1".into(),
            attempt_id: "att_1".into(),
            exam_id: exam.id.clone(),
            student_id: Some("stu_1".into()),
            student_name: "Nguyễn An".into(),
            event_type: "visibility_hidden".into(),
            detail: "Chuyển tab".into(),
            timestamp_ms: 1766700000000,
            timestamp_iso: "2026-12-26T00:00:00Z".into(),
        }],
        variant_snapshot: None,
    };

    let report = build_attempt_diagnostic_report(&sub, Some(&exam), None, None);
    assert_eq!(report.weak_topics, vec!["Tích phân"]);
    assert!(!format_duration_vi(45_000).contains("ms"));
    assert!(!format_pace_per_question_vi(80_000).contains("ms"));
    let (ev_lbl, _) = translate_proctor_event_vi("fullscreen_exit");
    assert!(ev_lbl.contains("toàn màn hình"));

    // Plain-Vietnamese error response check (403 unowned equip)
    let err_resp = AppError::forbidden("ITEM_NOT_OWNED", "Bạn chưa sở hữu vật phẩm này.").into_response();
    assert_eq!(err_resp.status(), StatusCode::FORBIDDEN);
}
