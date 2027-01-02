pub mod analytics;
pub mod ast_parser;
pub mod audio_synth;
pub mod canvas_fx;
pub mod codec;
pub mod cursor_trail;
pub mod docx;
pub mod domain_logic;
pub mod exam;
pub mod export;
pub mod fsrs;
pub mod handbook;
pub mod index_search;
pub mod lab_canvas2d;
pub mod lab_studios;
pub mod labs;
pub mod local_ai;
pub mod mindmap_studio;
pub mod ocr_preproc;
pub mod parser;
pub mod scoring;
pub mod search;
pub mod search_cmd;
pub mod shop;
pub mod shuffle;
pub mod sim;
pub mod svg_gen;
pub mod theme;
pub mod vfx_burst;

pub use cursor_trail::CursorTrailEngine;
pub use vfx_burst::ParticleBurstEngine;

use serde_json::json;
use wasm_bindgen::prelude::*;

fn to_json_string<T: serde::Serialize>(val: &T) -> String {
    serde_json::to_string(val).unwrap_or_else(|e| {
        json!({ "error": format!("JSON serialization error: {}", e) }).to_string()
    })
}

#[wasm_bindgen]
pub fn parse_exam_text(raw: &str) -> String {
    let result = parser::parse_exam(raw);
    to_json_string(&result)
}

#[wasm_bindgen]
pub fn score_draft(answers_json: &str, questions_json: &str) -> String {
    match analytics::score_draft_impl(answers_json, questions_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "score": 0.0,
            "correct_count": 0,
            "total_questions": 0,
            "details": []
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn compute_exam_analytics(submissions_json: &str, questions_json: &str) -> String {
    match analytics::compute_exam_analytics_impl(submissions_json, questions_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "total_submissions": 0,
            "mean": 0.0,
            "median": 0.0,
            "min": 0.0,
            "max": 0.0,
            "histogram": [
                { "range": "0-2", "count": 0 },
                { "range": "2-4", "count": 0 },
                { "range": "4-6", "count": 0 },
                { "range": "6-8", "count": 0 },
                { "range": "8-10", "count": 0 }
            ],
            "item_analysis": [],
            "leaderboard": []
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn compress_text(input: &str) -> String {
    let result = codec::compress_text_impl(input);
    to_json_string(&result)
}

#[wasm_bindgen]
pub fn extract_csv_users(csv: &str) -> String {
    let result = codec::extract_csv_users_impl(csv);
    to_json_string(&result)
}

#[wasm_bindgen]
pub fn detect_guesses(timings_json: &str, questions_json: &str, answers_json: &str) -> String {
    match analytics::detect_guesses_impl(timings_json, questions_json, answers_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "flagged": [],
            "total_flagged": 0,
            "total_correct": 0,
            "total_checked": 0,
            "guess_ratio": 0.0,
            "risk_level": "low"
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn fuzzy_search_library(
    items_json: &str,
    query: &str,
    subject_filter: &str,
    grade_filter: &str,
) -> String {
    match search::fuzzy_search_library_impl(items_json, query, subject_filter, grade_filter) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "results": [],
            "total": 0,
            "elapsed_us": 0
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn search_catalog_items(items_json: &str, query: &str, filters_json: &str) -> String {
    match search::search_catalog_items_impl(items_json, query, filters_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "ids": [],
            "total": 0,
            "elapsed_us": 0
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn compress_json_payload(json_str: &str) -> String {
    match codec::compress_json_payload_impl(json_str) {
        Ok(res) => to_json_string(&res),
        Err(err) => {
            let len = json_str.len();
            json!({
                "error": err,
                "minified": json_str,
                "original_bytes": len,
                "minified_bytes": len,
                "saved_percent": 0.0
            })
            .to_string()
        }
    }
}

#[wasm_bindgen]
pub fn analyze_timing_local(timings_json: &str, total_questions: usize) -> String {
    match analytics::analyze_timing_local_impl(timings_json, total_questions) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "answered_count": 0,
            "total_questions": total_questions,
            "total_ms": 0,
            "avg_ms": 0.0,
            "median_ms": 0.0,
            "min_ms": 0,
            "max_ms": 0,
            "fast_count": 0,
            "pacing_status": "idle",
            "summary": err
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn normalize_vn_keywords(text: &str) -> String {
    let result = search::normalize_vn_keywords_impl(text);
    to_json_string(&result)
}

#[wasm_bindgen]
pub fn score_library_match(query: &str, candidate_json: &str) -> String {
    match search::score_library_match_impl(query, candidate_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "score": 0.0,
            "tier": "low",
            "matched_keywords": []
        })
        .to_string(),
    }
}

// ============================================================================
// MetaLearn AI v3.0 Exports — Exact Section Scoring, Stateful Search Index, FSRS-5
// ============================================================================

#[wasm_bindgen]
pub fn validate_exam_scoring(config_json: &str) -> String {
    match scoring::validate_exam_scoring_impl(config_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "valid": false,
            "errors": [{ "code": "INVALID_INPUT", "message": err }],
            "warnings": [],
            "total_questions": 0,
            "total_max_milli": 0,
            "total_max_points": 0.0,
            "total_max_display": "0",
            "tf_tiers_milli": [0, 100, 250, 500, 1000],
            "sections": [],
            "per_question_points_milli": {}
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn score_exam_sections(snapshot_json: &str, answers_json: &str) -> String {
    match scoring::score_exam_sections_impl(snapshot_json, answers_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "total_awarded_milli": 0,
            "total_max_milli": 0,
            "total_awarded_points": 0.0,
            "total_max_points": 0.0,
            "total_awarded_display": "0",
            "total_max_display": "0",
            "score_10": 0.0,
            "correct_count": 0,
            "total_questions": 0,
            "has_pending_essay": false,
            "sections": [],
            "details": []
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn search_index_build(namespace: &str, docs_json: &str) -> String {
    match index_search::search_index_build_impl(namespace, docs_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "namespace": namespace,
            "count": 0,
            "vocab_size": 0,
            "build_us": 0
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn search_index_query(
    namespace: &str,
    query: &str,
    filters_json: &str,
    limit: usize,
) -> String {
    match index_search::search_index_query_impl(namespace, query, filters_json, limit) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "namespace": namespace,
            "results": [],
            "total": 0,
            "indexed_count": 0,
            "elapsed_us": 0
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn search_index_clear(namespace: &str) -> String {
    let res = index_search::search_index_clear_impl(namespace);
    to_json_string(&res)
}

#[wasm_bindgen]
pub fn fsrs_schedule(card_json: &str, rating: u8, now_ms: f64, params_json: &str) -> String {
    match fsrs::fsrs_schedule_impl(card_json, rating, now_ms, params_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "id": "",
            "rating": rating,
            "state": "new",
            "stability": 0.0,
            "difficulty": 5.0,
            "retrievability": 0.0,
            "elapsed_days": 0.0,
            "interval_days": 0.0,
            "scheduled_days": 0,
            "reps": 0,
            "lapses": 0,
            "last_review_ms": now_ms,
            "next_review_ms": now_ms,
            "previews": []
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn fsrs_batch_prioritize(cards_json: &str, now_ms: f64, limit: usize) -> String {
    match fsrs::fsrs_batch_prioritize_impl(cards_json, now_ms, limit) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "items": [],
            "due_count": 0,
            "new_count": 0,
            "total_count": 0,
            "average_retrievability": 1.0
        })
        .to_string(),
    }
}

// ============================================================================
// MetaLearn AI v3.0 Exports — 19 High-FPS 2D/3D Parametric Simulation Kernels
// ============================================================================

#[wasm_bindgen]
pub fn sim_compute(engine_id: &str, params_json: &str) -> String {
    match sim::sim_compute_impl(engine_id, params_json) {
        Ok(val) => to_json_string(&val),
        Err(err) => json!({
            "error": err,
            "engine_id": engine_id
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn sim_eval_f32(engine_id: &str, params_json: &str) -> Vec<f32> {
    sim::sim_eval_f32_impl(engine_id, params_json)
}

// ============================================================================
// MetaLearn AI v5.0 Exports — Local DOCX + OMML, OCR Preproc, Full AST Parser, BLAKE3 Shuffle
// ============================================================================

#[wasm_bindgen]
pub fn extract_docx_local(bytes: &[u8]) -> String {
    match docx::extract_docx_local_impl(bytes) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "kind": "docx_extract_v1",
            "plain_text": "",
            "elements": [],
            "media": [],
            "omml_count": 0,
            "warnings": [err]
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn preprocess_ocr_rgba(rgba: &[u8], width: u32, height: u32, opts_json: &str) -> Vec<u8> {
    ocr_preproc::preprocess_ocr_rgba_impl(rgba, width, height, opts_json)
}

#[wasm_bindgen]
pub fn detect_ocr_layout_rgba(rgba: &[u8], width: u32, height: u32) -> String {
    match ocr_preproc::detect_ocr_layout_rgba_impl(rgba, width, height) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "width": width,
            "height": height,
            "deskew_angle_deg": 0.0,
            "is_two_column": false,
            "columns": [],
            "contrast_score": 0.0,
            "blur_estimate": 0.0,
            "needs_enhancement": false,
            "elapsed_us": 0
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn parse_exam_ast(input: &str) -> String {
    let res = ast_parser::parse_exam_ast_impl(input);
    to_json_string(&res)
}

#[wasm_bindgen]
pub fn shuffle_exam_deterministic(
    exam_json: &str,
    exam_id: &str,
    user_id: &str,
    opts_json: &str,
) -> String {
    match shuffle::shuffle_exam_deterministic_impl(exam_json, exam_id, user_id, opts_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "seed_hex": "",
            "exam_id": exam_id,
            "user_id": user_id,
            "question_order": [],
            "questions": [],
            "answer_key": []
        })
        .to_string(),
    }
}

#[wasm_bindgen]
pub fn generate_exam_variants(
    exam_json: &str,
    count: usize,
    start_code: u32,
    opts_json: &str,
) -> String {
    match shuffle::generate_exam_variants_impl(exam_json, count, start_code, opts_json) {
        Ok(res) => to_json_string(&res),
        Err(err) => json!({
            "error": err,
            "exam_id": "",
            "variant_count": 0,
            "codes": [],
            "variants": [],
            "master_answer_key_matrix": []
        })
        .to_string(),
    }
}

// ============================================================================
// MetaLearn AI v4.0 Exports — Unified 1,101-Item Shop, 9-Subject 488 Labs,
// Theme Compiler + 512-Slot Particles + Adaptive Guard, Exam/Export/Handbook/LocalAI/Ctrl+K
// ============================================================================

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn shop_filter_indices_u32(
    main_tab: &str,
    sub_cat: &str,
    rarity: &str,
    style: &str,
    status: &str,
    sort: &str,
    query: &str,
    owned_csv: &str,
    equipped_csv: &str,
) -> Vec<u32> {
    shop::shop_filter_indices_u32_impl(
        main_tab,
        sub_cat,
        rarity,
        style,
        status,
        sort,
        query,
        owned_csv,
        equipped_csv,
    )
}

#[wasm_bindgen]
pub fn shop_get_catalog_summary_json() -> String {
    shop::shop_get_catalog_summary_json_impl()
}

#[wasm_bindgen]
pub fn shop_export_full_bundles_json() -> String {
    shop::shop_export_full_bundles_json_impl()
}

#[wasm_bindgen]
pub fn shop_weekly_rotation_json(iso_year: i32, iso_week: u32) -> String {
    shop::shop_weekly_rotation_json_impl(iso_year, iso_week)
}

#[wasm_bindgen]
pub fn shop_validate_action_json(req_json: &str) -> String {
    shop::shop_validate_action_json_impl(req_json)
}

#[wasm_bindgen]
pub fn shop_compute_pet_buffs_json(pet_id: &str, xp: u64) -> String {
    shop::shop_compute_pet_buffs_json_impl(pet_id, xp)
}

#[wasm_bindgen]
pub fn labs_get_subject_json(subject: &str) -> String {
    labs::labs_get_subject_json_impl(subject)
}

#[wasm_bindgen]
pub fn labs_get_manifest_json(subjects_csv: &str) -> String {
    labs::labs_get_manifest_json_impl(subjects_csv)
}

#[wasm_bindgen]
pub fn labs_get_item_json(lab_id: &str) -> String {
    labs::labs_get_item_json_impl(lab_id)
}

#[wasm_bindgen]
pub fn labs_filter_indices_u32(
    subject: &str,
    grade: u8,
    engine_type: &str,
    difficulty: &str,
    query: &str,
) -> Vec<u32> {
    labs::labs_filter_indices_u32_impl(subject, grade, engine_type, difficulty, query)
}

#[wasm_bindgen]
pub fn labs_eval_expr(expr: &str, vars_json: &str) -> f64 {
    labs::labs_eval_expr_impl(expr, vars_json)
}

#[wasm_bindgen]
pub fn labs_math_physics_solve_json(op: &str, params_json: &str) -> String {
    labs::labs_math_physics_solve_json_impl(op, params_json)
}

#[wasm_bindgen]
pub fn labs_build_unified_groups_json(entries_json: &str) -> String {
    labs::labs_build_unified_groups_json_impl(entries_json)
}

#[wasm_bindgen]
pub fn chem_periodic_table_json() -> String {
    labs::chem_periodic_table_json_impl()
}

#[wasm_bindgen]
pub fn lit_build_profile_json(item_json: &str) -> String {
    labs::lit_build_profile_json_impl(item_json)
}

#[wasm_bindgen]
pub fn compile_exam_theme_tokens(
    loadout_json: &str,
    graphics_tier: u8,
    ultra_smooth: bool,
) -> String {
    theme::compile_exam_theme_tokens_impl(loadout_json, graphics_tier, ultra_smooth)
}

#[wasm_bindgen]
pub fn particles_spawn_burst(
    preset: &str,
    x: f32,
    y: f32,
    count: u32,
    palette_csv: &str,
) -> u32 {
    theme::particles_spawn_burst_impl(preset, x, y, count, palette_csv)
}

#[wasm_bindgen]
pub fn particles_step_f32(dt_ms: f32, width: f32, height: f32) -> Vec<f32> {
    theme::particles_step_f32_impl(dt_ms, width, height)
}

#[wasm_bindgen]
pub fn particles_clear() {
    theme::particles_clear_impl()
}

#[wasm_bindgen]
pub fn evaluate_adaptive_fps_guard(
    frame_deltas: &[f32],
    cores: u32,
    memory_gb: f32,
    reduced_motion: bool,
    ultra_smooth: bool,
) -> String {
    theme::evaluate_adaptive_fps_guard_impl(
        frame_deltas,
        cores,
        memory_gb,
        reduced_motion,
        ultra_smooth,
    )
}

#[wasm_bindgen]
pub fn exam_monotonic_timer_sync(
    server_now_ms: f64,
    expires_at_ms: f64,
    client_perf_anchor_ms: f64,
    client_perf_now_ms: f64,
) -> String {
    exam::exam_monotonic_timer_sync_impl(
        server_now_ms,
        expires_at_ms,
        client_perf_anchor_ms,
        client_perf_now_ms,
    )
}

#[wasm_bindgen]
pub fn exam_progress_bitmask_u32(
    answers_json: &str,
    flags_json: &str,
    question_ids_json: &str,
) -> Vec<u32> {
    exam::exam_progress_bitmask_u32_impl(answers_json, flags_json, question_ids_json)
}

#[wasm_bindgen]
pub fn exam_diagnostic_gap_json(items_json: &str, timings_json: &str) -> String {
    exam::exam_diagnostic_gap_json_impl(items_json, timings_json)
}

#[wasm_bindgen]
pub fn exam_sanitize_publish_json(questions_json: &str) -> String {
    exam::exam_sanitize_publish_json_impl(questions_json)
}

#[wasm_bindgen]
pub fn exam_validate_custom_code_json(raw: &str) -> String {
    exam::exam_validate_custom_code_json_impl(raw)
}

#[wasm_bindgen]
pub fn export_printable_variants_html(input_json: &str) -> String {
    export::export_printable_variants_html_impl(input_json)
}

#[wasm_bindgen]
pub fn export_gradebook_stats_json(scores_json: &str) -> String {
    export::export_gradebook_stats_json_impl(scores_json)
}

#[wasm_bindgen]
pub fn handbook_chapters_json() -> String {
    handbook::handbook_chapters_json_impl()
}

#[wasm_bindgen]
pub fn handbook_search_json(query: &str) -> String {
    handbook::handbook_search_json_impl(query)
}

#[wasm_bindgen]
pub fn local_ai_normalize_ocr(raw_text: &str, subject_hint: &str) -> String {
    local_ai::local_ai_normalize_ocr_impl(raw_text, subject_hint)
}

#[wasm_bindgen]
pub fn local_ai_suggest_bloom(content: &str, question_type: &str) -> String {
    local_ai::local_ai_suggest_bloom_impl(content, question_type)
}

#[wasm_bindgen]
pub fn local_ai_summary_json(text: &str, max_points: usize) -> String {
    local_ai::local_ai_summary_json_impl(text, max_points)
}

#[wasm_bindgen]
pub fn local_ai_flashcards_json(questions_json: &str) -> String {
    local_ai::local_ai_flashcards_json_impl(questions_json)
}

#[wasm_bindgen]
pub fn cmd_palette_query_json(query: &str, is_auth: bool, role: &str, limit: usize) -> String {
    search_cmd::cmd_palette_query_json_impl(query, is_auth, role, limit)
}

// ============================================================================
// MetaLearn AI v4.0 Wave 2 Exports — Unified 2D Canvas FX, Procedural Vector SVG,
// Web Audio Synthesis + SSRF URI Guard, and Interactive Subject Studio Engines
// ============================================================================

#[wasm_bindgen]
pub fn detect_device_tier_json(
    cores: u32,
    memory_gb: f32,
    dpr: f32,
    max_touch_points: u32,
    reduced_motion: bool,
    screen_min_px: f32,
) -> String {
    canvas_fx::detect_device_tier_json_impl(
        cores,
        memory_gb,
        dpr,
        max_touch_points,
        reduced_motion,
        screen_min_px,
    )
}

#[wasm_bindgen]
pub fn canvas_fx_configure(config_json: &str) {
    canvas_fx::canvas_fx_configure_impl(config_json);
}

#[wasm_bindgen]
pub fn canvas_fx_emit_trail(x: f32, y: f32, vx: f32, vy: f32) {
    canvas_fx::canvas_fx_emit_trail_impl(x, y, vx, vy);
}

#[wasm_bindgen]
pub fn canvas_fx_emit_click(x: f32, y: f32) {
    canvas_fx::canvas_fx_emit_click_impl(x, y);
}

#[wasm_bindgen]
pub fn canvas_fx_trigger_task(preset_override: &str, origin_x: f32, origin_y: f32) {
    canvas_fx::canvas_fx_trigger_task_impl(preset_override, origin_x, origin_y);
}

#[wasm_bindgen]
pub fn canvas_fx_trigger_coin_fly(
    from_x: f32,
    from_y: f32,
    to_x: f32,
    to_y: f32,
    count: u32,
) {
    canvas_fx::canvas_fx_trigger_coin_fly_impl(from_x, from_y, to_x, to_y, count);
}

#[wasm_bindgen]
pub fn canvas_fx_step_f32(dt_sec: f32) -> Vec<f32> {
    canvas_fx::canvas_fx_step_f32_impl(dt_sec)
}

#[wasm_bindgen]
pub fn canvas_fx_clear() {
    canvas_fx::canvas_fx_clear_impl();
}

#[wasm_bindgen]
pub fn svg_render_avatar(
    avatar_id: &str,
    frame_id: &str,
    custom_url: &str,
    size: u32,
    show_frame: bool,
    uid_prefix: &str,
) -> String {
    svg_gen::svg_render_avatar_impl(avatar_id, frame_id, custom_url, size, show_frame, uid_prefix)
}

#[wasm_bindgen]
pub fn svg_render_badge(badge_id: &str, size: u32, uid_prefix: &str) -> String {
    svg_gen::svg_render_badge_impl(badge_id, size, uid_prefix)
}

#[wasm_bindgen]
pub fn svg_resolve_title_style_json(title_id: &str) -> String {
    svg_gen::svg_resolve_title_style_json_impl(title_id)
}

#[wasm_bindgen]
pub fn svg_render_pet(
    pet_id: &str,
    xp: u64,
    mood: &str,
    size: u32,
    reduce_motion: bool,
    uid_prefix: &str,
) -> String {
    svg_gen::svg_render_pet_impl(pet_id, xp, mood, size, reduce_motion, uid_prefix)
}

#[wasm_bindgen]
pub fn audio_compile_sfx_event_json(pack_id: &str, event: &str, master_volume: f32) -> String {
    audio_synth::audio_compile_sfx_event_json_impl(pack_id, event, master_volume)
}

#[wasm_bindgen]
pub fn audio_compile_bgm_step_json(pack_id: &str, step: u32, sample_rate: u32) -> String {
    audio_synth::audio_compile_bgm_step_json_impl(pack_id, step, sample_rate)
}

#[wasm_bindgen]
pub fn audio_generate_noise_bed_f32(
    noise_type: &str,
    length: usize,
    sample_rate: u32,
    seed: u64,
) -> Vec<f32> {
    audio_synth::audio_generate_noise_bed_f32_impl(noise_type, length, sample_rate, seed)
}

#[wasm_bindgen]
pub fn audio_validate_uri_json(uri: &str) -> String {
    audio_synth::audio_validate_uri_json_impl(uri)
}

#[wasm_bindgen]
pub fn lab_cs_dp_steps_json(problem: &str, params_json: &str) -> String {
    lab_studios::lab_cs_dp_steps_json_impl(problem, params_json)
}

#[wasm_bindgen]
pub fn lab_cs_graph_trace_json(
    algo: &str,
    start_node: usize,
    target_node: usize,
    graph_json: &str,
) -> String {
    lab_studios::lab_cs_graph_trace_json_impl(algo, start_node, target_node, graph_json)
}

#[wasm_bindgen]
pub fn lab_cs_sort_trace_json(algo: &str, array_json: &str) -> String {
    lab_studios::lab_cs_sort_trace_json_impl(algo, array_json)
}

#[wasm_bindgen]
pub fn lab_cs_segtree_trace_json(
    array_json: &str,
    ql: usize,
    qr: usize,
    update_idx: i32,
    update_val: i64,
) -> String {
    lab_studios::lab_cs_segtree_trace_json_impl(array_json, ql, qr, update_idx, update_val)
}

#[wasm_bindgen]
pub fn lab_cs_logic_circuit_json(preset_id: &str, inputs_json: &str, cpu_step: u32) -> String {
    lab_studios::lab_cs_logic_circuit_json_impl(preset_id, inputs_json, cpu_step)
}

#[wasm_bindgen]
pub fn lab_history_decks_json() -> String {
    lab_studios::lab_history_decks_json_impl()
}

#[wasm_bindgen]
pub fn lab_history_campaign_json(lab_id: &str, title: &str) -> String {
    lab_studios::lab_history_campaign_json_impl(lab_id, title)
}

#[wasm_bindgen]
pub fn lab_lang_ipa_catalog_json() -> String {
    lab_studios::lab_lang_ipa_catalog_json_impl()
}

#[wasm_bindgen]
pub fn lab_lang_vn_tone_f0_f32(tone_id: &str, base_hz: f32, points: usize) -> Vec<f32> {
    lab_studios::lab_lang_vn_tone_f0_f32_impl(tone_id, base_hz, points)
}

#[wasm_bindgen]
pub fn lab_chem_vsepr_json(molecule_id: &str, bond_scale: f32, show_lone_pairs: bool) -> String {
    lab_studios::lab_chem_vsepr_json_impl(molecule_id, bond_scale, show_lone_pairs)
}

#[wasm_bindgen]
pub fn lab_bio_anatomy_json(mode: &str, mitosis_progress: f32) -> String {
    lab_studios::lab_bio_anatomy_json_impl(mode, mitosis_progress)
}

#[wasm_bindgen]
pub fn lab_3d_cross_section_json(
    solid_id: &str,
    plane_height: f32,
    tilt_deg: f32,
    param_a: f32,
    param_h: f32,
) -> String {
    lab_studios::lab_3d_cross_section_json_impl(solid_id, plane_height, tilt_deg, param_a, param_h)
}

// ============================================================================
// MetaLearn AI v4.0 Wave 3 Exports — Domain Logic, Mindmap/Studio & 2D/3D Canvas Compilers
// ============================================================================

#[wasm_bindgen]
pub fn theme_catalog_json() -> String {
    domain_logic::theme_meta::theme_catalog_json_impl()
}

#[wasm_bindgen]
pub fn compute_effect_budget_json(mode: &str, reduced_motion: bool) -> String {
    domain_logic::theme_meta::compute_effect_budget_json_impl(mode, reduced_motion)
}

#[wasm_bindgen]
pub fn resolve_canonical_theme_id_wasm(theme: &str, festive_variant: &str, is_p2_dark: bool) -> String {
    domain_logic::theme_meta::resolve_canonical_theme_id_impl(theme, festive_variant, is_p2_dark)
}

#[wasm_bindgen]
pub fn normalize_theme_settings_json(raw_json: &str) -> String {
    domain_logic::theme_meta::normalize_theme_settings_json_impl(raw_json)
}

#[wasm_bindgen]
pub fn utc7_date_string_wasm(ts_ms: f64) -> String {
    domain_logic::wallet::utc7_date_string_impl(ts_ms)
}

#[wasm_bindgen]
pub fn compute_next_streak_json(last_ymd: &str, current_streak: i32, today_ymd: &str) -> String {
    domain_logic::wallet::compute_next_streak_json_impl(last_ymd, current_streak, today_ymd)
}

#[wasm_bindgen]
pub fn merge_wallet_patch_json(prev_json: &str, incoming_json: &str) -> String {
    domain_logic::wallet::merge_wallet_patch_json_impl(prev_json, incoming_json)
}

#[wasm_bindgen]
pub fn sanitize_preset_loadout_json(current_json: &str, preset_json: &str, owned_ids_json: &str) -> String {
    domain_logic::wallet::sanitize_preset_loadout_json_impl(current_json, preset_json, owned_ids_json)
}

#[wasm_bindgen]
pub fn matches_exact_disband_name_wasm(input: &str, target: &str) -> bool {
    domain_logic::community::matches_exact_disband_name_impl(input, target)
}

#[wasm_bindgen]
pub fn normalize_join_mode_wasm(mode: &str) -> String {
    domain_logic::community::normalize_join_mode_impl(mode).to_string()
}

#[wasm_bindgen]
pub fn join_mode_label_wasm(mode: &str) -> String {
    domain_logic::community::join_mode_label_impl(mode).to_string()
}

#[wasm_bindgen]
pub fn normalize_share_card_url_wasm(kind: &str, id: &str, raw_url: &str) -> String {
    domain_logic::community::normalize_share_card_url_impl(kind, id, raw_url)
}

#[wasm_bindgen]
pub fn parse_chat_share_deeplink_json(query_string: &str) -> String {
    domain_logic::community::parse_chat_share_deeplink_json_impl(query_string)
}

#[wasm_bindgen]
pub fn compute_slow_mode_remaining_wasm(until_ms: f64, now_ms: f64) -> u32 {
    domain_logic::community::compute_slow_mode_remaining_impl(until_ms, now_ms)
}

#[wasm_bindgen]
pub fn format_chat_error_wasm(code: &str, fallback: &str, retry_after_sec: f64) -> String {
    domain_logic::community::format_chat_error_impl(code, fallback, retry_after_sec)
}

#[wasm_bindgen]
pub fn reconcile_chat_messages_json(action: &str, list_json: &str, payload_json: &str) -> String {
    domain_logic::community::reconcile_chat_messages_json_impl(action, list_json, payload_json)
}

#[wasm_bindgen]
pub fn can_moderate_target_wasm(actor_role: &str, target_role: &str, is_self: bool) -> bool {
    domain_logic::community::can_moderate_target_impl(actor_role, target_role, is_self)
}

#[wasm_bindgen]
pub fn resolve_sticker_display_json(sticker_id: &str) -> String {
    domain_logic::community::resolve_sticker_display_json_impl(sticker_id)
}

#[wasm_bindgen]
pub fn compute_rpg_level_json(raw_exp: f64) -> String {
    domain_logic::format_page::compute_rpg_level_json_impl(raw_exp)
}

#[wasm_bindgen]
pub fn format_compact_number_wasm(val: f64) -> String {
    domain_logic::format_page::format_compact_number_impl(val)
}

#[wasm_bindgen]
pub fn format_exact_number_vi_wasm(val: f64) -> String {
    domain_logic::format_page::format_exact_number_vi_impl(val)
}

#[wasm_bindgen]
pub fn format_duration_seconds_wasm(sec: f64) -> String {
    domain_logic::format_page::format_duration_seconds_impl(sec)
}

#[wasm_bindgen]
pub fn compute_pagination_state_json(
    raw_page: f64,
    raw_limit: f64,
    total_items: f64,
    has_explicit_total_pages: bool,
    explicit_total_pages: f64,
) -> String {
    domain_logic::format_page::compute_pagination_state_json_impl(
        raw_page,
        raw_limit,
        total_items,
        has_explicit_total_pages,
        explicit_total_pages,
    )
}

#[wasm_bindgen]
pub fn build_pagination_range_json(current_page: i32, total_pages: i32, sibling_count: i32) -> String {
    domain_logic::format_page::build_pagination_range_json_impl(current_page, total_pages, sibling_count)
}

#[wasm_bindgen]
pub fn friendly_error_message_wasm(
    raw_msg: &str,
    status: i32,
    retry_after_sec: f64,
    is_api_error: bool,
    fallback: &str,
) -> String {
    domain_logic::format_page::friendly_error_message_impl(
        raw_msg,
        status,
        retry_after_sec,
        is_api_error,
        fallback,
    )
}

#[wasm_bindgen]
pub fn normalize_page_envelope_json(raw_json: &str, fallback_page: f64, fallback_limit: f64) -> String {
    domain_logic::format_page::normalize_page_envelope_json_impl(raw_json, fallback_page, fallback_limit)
}

#[wasm_bindgen]
pub fn normalize_cursor_envelope_json(raw_json: &str) -> String {
    domain_logic::format_page::normalize_cursor_envelope_json_impl(raw_json)
}

#[wasm_bindgen]
pub fn exam_studio_op_json(op: &str, payload_json: &str) -> String {
    domain_logic::exam_studio::exam_studio_op_json_impl(op, payload_json)
}

#[wasm_bindgen]
pub fn cmd_quick_nav_destinations_json() -> String {
    domain_logic::exam_studio::cmd_quick_nav_destinations_json_impl()
}

#[wasm_bindgen]
pub fn cmd_filter_quick_nav_json(query: &str, is_authenticated: bool, role: &str) -> String {
    domain_logic::exam_studio::cmd_filter_quick_nav_json_impl(query, is_authenticated, role)
}

#[wasm_bindgen]
pub fn cmd_detect_exam_code_json(raw_query: &str) -> String {
    domain_logic::exam_studio::cmd_detect_exam_code_json_impl(raw_query)
}

#[wasm_bindgen]
pub fn cmd_normalize_lab_url_wasm(raw_url: &str) -> String {
    domain_logic::exam_studio::cmd_normalize_lab_url_impl(raw_url)
}

#[wasm_bindgen]
pub fn cmd_build_global_search_groups_json(
    response_json: &str,
    local_labs_json: &str,
    query: &str,
) -> String {
    domain_logic::exam_studio::cmd_build_global_search_groups_json_impl(
        response_json,
        local_labs_json,
        query,
    )
}

#[wasm_bindgen]
pub fn build_motivation_metrics_json(summary_json: &str, wallet_json: &str) -> String {
    domain_logic::exam_studio::build_motivation_metrics_json_impl(summary_json, wallet_json)
}

#[wasm_bindgen]
pub fn uuidv7_reset_state_wasm() {
    domain_logic::uuid_hash::uuidv7_reset_state_impl();
}

#[wasm_bindgen]
pub fn uuidv7_generate_wasm(ts_ms: f64, entropy_bytes: &[u8]) -> String {
    domain_logic::uuid_hash::uuidv7_generate_impl(ts_ms, entropy_bytes)
}

#[wasm_bindgen]
pub fn uuidv7_is_valid_wasm(id: &str) -> bool {
    domain_logic::uuid_hash::uuidv7_is_valid_impl(id)
}

#[wasm_bindgen]
pub fn uuidv7_extract_ts_wasm(id: &str) -> f64 {
    domain_logic::uuid_hash::uuidv7_extract_ts_impl(id)
}

#[wasm_bindgen]
pub fn fnv1a64_hex_wasm(input: &str) -> String {
    domain_logic::uuid_hash::fnv1a64_hex_impl(input)
}

#[wasm_bindgen]
pub fn sanitize_lab_slug_wasm(raw: &str, fallback: &str) -> String {
    domain_logic::uuid_hash::sanitize_lab_slug_impl(raw, fallback)
}

#[wasm_bindgen]
pub fn grade_quick_quiz_json(questions_json: &str, answers_json: &str, pass_threshold_pct: f64) -> String {
    domain_logic::uuid_hash::grade_quick_quiz_json_impl(questions_json, answers_json, pass_threshold_pct)
}

#[wasm_bindgen]
pub fn normalize_lab_reward_json(res_json: &str) -> String {
    domain_logic::uuid_hash::normalize_lab_reward_json_impl(res_json)
}

#[wasm_bindgen]
pub fn mindmap_parse_legacy_json(raw: &str) -> String {
    mindmap_studio::mindmap::mindmap_parse_legacy_json_impl(raw)
}

#[wasm_bindgen]
pub fn mindmap_normalize_json(raw_json: &str, fallback_id: &str) -> String {
    mindmap_studio::mindmap::mindmap_normalize_json_impl(raw_json, fallback_id)
}

#[wasm_bindgen]
pub fn mindmap_compute_layout_json(root_json: &str, collapsed_ids_json: &str) -> String {
    mindmap_studio::mindmap::mindmap_compute_layout_json_impl(root_json, collapsed_ids_json)
}

#[wasm_bindgen]
pub fn mindmap_export_svg(root_json: &str, collapsed_ids_json: &str, title: &str) -> String {
    mindmap_studio::mindmap::mindmap_export_svg_impl(root_json, collapsed_ids_json, title)
}

#[wasm_bindgen]
pub fn lesson_studio_default_block_json(kind: &str, id_seed: &str) -> String {
    mindmap_studio::lesson_blocks::lesson_studio_default_block_json_impl(kind, id_seed)
}

#[wasm_bindgen]
pub fn lesson_studio_hydrate_blocks_json(lesson_json: &str) -> String {
    mindmap_studio::lesson_blocks::lesson_studio_hydrate_blocks_json_impl(lesson_json)
}

#[wasm_bindgen]
pub fn lesson_studio_serialize_blocks_json(blocks_json: &str) -> String {
    mindmap_studio::lesson_blocks::lesson_studio_serialize_blocks_json_impl(blocks_json)
}

#[wasm_bindgen]
pub fn lesson_studio_render_chart_svg(block_json: &str, is_dark: bool) -> String {
    mindmap_studio::lesson_blocks::lesson_studio_render_chart_svg_impl(block_json, is_dark)
}

#[wasm_bindgen]
pub fn extract_exam_media_tags_json(input: &str) -> String {
    mindmap_studio::media_tags::extract_exam_media_tags_json_impl(input)
}

#[wasm_bindgen]
pub fn enrich_questions_media_tags_json(questions_json: &str) -> String {
    mindmap_studio::media_tags::enrich_questions_media_tags_json_impl(questions_json)
}

#[wasm_bindgen]
pub fn render_question_chart_svg(config_json: &str, is_dark: bool) -> String {
    mindmap_studio::media_tags::render_question_chart_svg_impl(config_json, is_dark)
}

#[wasm_bindgen]
pub fn spotlight_compute_popover_json(cutout_json: &str, vw: f64, vh: f64, pop_height: f64) -> String {
    mindmap_studio::spotlight::spotlight_compute_popover_json_impl(cutout_json, vw, vh, pop_height)
}

#[wasm_bindgen]
pub fn exam_evaluate_question_confidence_json(question_json: &str) -> String {
    mindmap_studio::split_inspector::exam_evaluate_question_confidence_json_impl(question_json)
}

#[wasm_bindgen]
pub fn exam_filter_review_questions_json(questions_json: &str, only_yellow: bool) -> String {
    mindmap_studio::split_inspector::exam_filter_review_questions_json_impl(questions_json, only_yellow)
}

#[wasm_bindgen]
pub fn animated_backdrop_frame_json(req_json: &str) -> String {
    lab_canvas2d::commands::animated_backdrop_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_phys_interactive_frame_json(req_json: &str) -> String {
    lab_canvas2d::phys_interactive::lab_phys_interactive_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_math_fn_2d3d_frame_json(req_json: &str) -> String {
    lab_canvas2d::math_fn_scene::lab_math_fn_2d3d_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_optics_waves_frame_json(req_json: &str) -> String {
    lab_canvas2d::optics_waves_scene::lab_optics_waves_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_optics_wave2d_rgba(
    width: u32,
    height: u32,
    wavelength: f64,
    src_sep: f64,
    phase_diff: f64,
    time: f64,
    is_dark: bool,
) -> Vec<u8> {
    lab_canvas2d::optics_waves_scene::lab_optics_wave2d_rgba_impl(
        width, height, wavelength, src_sep, phase_diff, time, is_dark,
    )
}

#[wasm_bindgen]
pub fn lab_chem_titration_frame_json(req_json: &str) -> String {
    lab_canvas2d::chem_titration_scene::lab_chem_titration_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_linalg_frame_json(req_json: &str) -> String {
    lab_canvas2d::linalg_calculus_scene::lab_linalg_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_calculus_frame_json(req_json: &str) -> String {
    lab_canvas2d::linalg_calculus_scene::lab_calculus_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_monte_carlo_frame_json(req_json: &str) -> String {
    lab_canvas2d::monte_carlo_circuit_scene::lab_monte_carlo_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_circuit_frame_json(req_json: &str) -> String {
    lab_canvas2d::monte_carlo_circuit_scene::lab_circuit_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_mechanics_frame_json(req_json: &str) -> String {
    lab_canvas2d::mech_thermo_bio_electro_scene::lab_mechanics_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_thermo_nuclear_frame_json(req_json: &str) -> String {
    lab_canvas2d::mech_thermo_bio_electro_scene::lab_thermo_nuclear_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_bio_genetics_frame_json(req_json: &str) -> String {
    lab_canvas2d::mech_thermo_bio_electro_scene::lab_bio_genetics_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_electrochem_frame_json(req_json: &str) -> String {
    lab_canvas2d::mech_thermo_bio_electro_scene::lab_electrochem_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn geo_earth_texture_rgba(width: u32, height: u32) -> Vec<u8> {
    lab_canvas2d::geo_periodic_tools::geo_earth_texture_rgba_impl(width, height)
}

#[wasm_bindgen]
pub fn geo_monsoon_terrain_frame_json(req_json: &str) -> String {
    lab_canvas2d::geo_periodic_tools::geo_monsoon_terrain_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn chem_periodic_element_detail_json(z: u32) -> String {
    lab_canvas2d::geo_periodic_tools::chem_periodic_element_detail_json_impl(z)
}

#[wasm_bindgen]
pub fn math_unit_circle_svg(angle_deg: f64, is_dark: bool) -> String {
    lab_canvas2d::geo_periodic_tools::math_unit_circle_svg_impl(angle_deg, is_dark)
}

#[wasm_bindgen]
pub fn em_field_3d_lattice_json(req_json: &str) -> String {
    lab_canvas2d::geo_periodic_tools::em_field_3d_lattice_json_impl(req_json)
}

#[wasm_bindgen]
pub fn radar_chart_svg_wasm(axes_json: &str, size: u32, is_dark: bool) -> String {
    mindmap_studio::ui_widgets_svg::radar_chart_svg_impl(axes_json, size, is_dark)
}

#[wasm_bindgen]
pub fn post_exam_section_svg_wasm(sections_json: &str, is_dark: bool) -> String {
    mindmap_studio::ui_widgets_svg::post_exam_section_svg_impl(sections_json, is_dark)
}

#[wasm_bindgen]
pub fn virtual_measuring_tool_svg_wasm(
    tool_kind: &str,
    value: f64,
    secondary: f64,
    is_dark: bool,
) -> String {
    mindmap_studio::ui_widgets_svg::virtual_measuring_tool_svg_impl(
        tool_kind, value, secondary, is_dark,
    )
}

#[wasm_bindgen]
pub fn v3_shop_stage_style_json(item_json: &str, is_playing_bgm: bool) -> String {
    mindmap_studio::ui_widgets_svg::v3_shop_stage_style_json_impl(item_json, is_playing_bgm)
}

// ============================================================================
// MetaLearn AI v4.0 Wave 4 Exports — Exam Runtime, Mistake Grader, Export/Ingest & Studio SVGs
// ============================================================================

#[wasm_bindgen]
pub fn exam_build_answer_payload_json(answer_state_json: &str, questions_json: &str) -> String {
    exam::runtime_mistake_ingest::exam_build_answer_payload_json_impl(
        answer_state_json,
        questions_json,
    )
}

#[wasm_bindgen]
pub fn exam_evaluate_practice_question_json(question_json: &str, answer_state_json: &str) -> String {
    exam::runtime_mistake_ingest::exam_evaluate_practice_question_json_impl(
        question_json,
        answer_state_json,
    )
}

#[wasm_bindgen]
pub fn exam_can_view_full_review_wasm(result_json: &str) -> bool {
    exam::runtime_mistake_ingest::exam_can_view_full_review_wasm_impl(result_json)
}

#[wasm_bindgen]
pub fn exam_extract_sse_delta_json(raw_line: &str) -> String {
    exam::runtime_mistake_ingest::exam_extract_sse_delta_json_impl(raw_line)
}

#[wasm_bindgen]
pub fn exam_filter_review_items_json(details_json: &str, filter: &str) -> String {
    exam::runtime_mistake_ingest::exam_filter_review_items_json_impl(details_json, filter)
}

#[wasm_bindgen]
pub fn mistake_hydrate_card_json(entry_json: &str, now_ms: f64) -> String {
    exam::runtime_mistake_ingest::mistake_hydrate_card_json_impl(entry_json, now_ms)
}

#[wasm_bindgen]
pub fn mistake_grade_retry_json(entry_json: &str, draft_json: &str) -> String {
    exam::runtime_mistake_ingest::mistake_grade_retry_json_impl(entry_json, draft_json)
}

#[wasm_bindgen]
pub fn mistake_compute_overview_json(entries_json: &str, now_ms: f64) -> String {
    exam::runtime_mistake_ingest::mistake_compute_overview_json_impl(entries_json, now_ms)
}

#[wasm_bindgen]
pub fn export_sanitize_cell_wasm(raw: &str) -> String {
    exam::runtime_mistake_ingest::export_sanitize_cell_wasm_impl(raw)
}

#[wasm_bindgen]
pub fn export_analytics_csv_wasm(analytics_json: &str) -> String {
    exam::runtime_mistake_ingest::export_analytics_csv_wasm_impl(analytics_json)
}

#[wasm_bindgen]
pub fn export_analytics_sheets_json(analytics_json: &str) -> String {
    exam::runtime_mistake_ingest::export_analytics_sheets_json_impl(analytics_json)
}

#[wasm_bindgen]
pub fn export_gradebook_sheets_json(req_json: &str) -> String {
    exam::runtime_mistake_ingest::export_gradebook_sheets_json_impl(req_json)
}

#[wasm_bindgen]
pub fn ingest_tabular_rows_json(rows_json: &str, sheet_name: &str) -> String {
    exam::runtime_mistake_ingest::ingest_tabular_rows_json_impl(rows_json, sheet_name)
}

#[wasm_bindgen]
pub fn shop_resolve_tab_params_json(raw_tab: &str, raw_mega: &str) -> String {
    exam::runtime_mistake_ingest::shop_resolve_tab_params_json_impl(raw_tab, raw_mega)
}

#[wasm_bindgen]
pub fn normalize_full_wallet_json(
    raw_json: &str,
    default_equipped_json: &str,
    free_theme_keys_json: &str,
    now_ms: f64,
) -> String {
    exam::runtime_mistake_ingest::normalize_full_wallet_json_impl(
        raw_json,
        default_equipped_json,
        free_theme_keys_json,
        now_ms,
    )
}

#[wasm_bindgen]
pub fn analytics_bar_chart_svg_wasm(
    items_json: &str,
    width: u32,
    height: u32,
    is_dark: bool,
) -> String {
    lab_canvas2d::studio_svg_scenes::analytics_bar_chart_svg_wasm_impl(
        items_json, width, height, is_dark,
    )
}

#[wasm_bindgen]
pub fn analytics_trend_area_svg_wasm(
    points_json: &str,
    width: u32,
    height: u32,
    is_dark: bool,
) -> String {
    lab_canvas2d::studio_svg_scenes::analytics_trend_area_svg_wasm_impl(
        points_json,
        width,
        height,
        is_dark,
    )
}

#[wasm_bindgen]
pub fn lab_cs_logic_gate_svg_wasm(
    preset_json: &str,
    signals_json: &str,
    is_dark: bool,
) -> String {
    lab_canvas2d::studio_svg_scenes::lab_cs_logic_gate_svg_wasm_impl(
        preset_json,
        signals_json,
        is_dark,
    )
}

#[wasm_bindgen]
pub fn lab_cs_cpu_pipeline_json(cycle: u32) -> String {
    lab_canvas2d::studio_svg_scenes::lab_cs_cpu_pipeline_json_impl(cycle)
}

#[wasm_bindgen]
pub fn lab_cs_graph_svg_wasm(req_json: &str) -> String {
    lab_canvas2d::studio_svg_scenes::lab_cs_graph_svg_wasm_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_lit_arc_svg_wasm(nodes_json: &str, selected_id: &str, is_dark: bool) -> String {
    lab_canvas2d::studio_svg_scenes::lab_lit_arc_svg_wasm_impl(nodes_json, selected_id, is_dark)
}

#[wasm_bindgen]
pub fn lab_lit_export_markdown_wasm(item_json: &str, profile_json: &str) -> String {
    lab_canvas2d::studio_svg_scenes::lab_lit_export_markdown_wasm_impl(item_json, profile_json)
}

#[wasm_bindgen]
pub fn lab_lang_acoustic_frame_json(req_json: &str) -> String {
    lab_canvas2d::studio_svg_scenes::lab_lang_acoustic_frame_json_impl(req_json)
}

#[wasm_bindgen]
pub fn lab_bio_circulation_frame_json(req_json: &str) -> String {
    lab_canvas2d::studio_svg_scenes::lab_bio_circulation_frame_json_impl(req_json)
}

// ============================================================================
// Wave 5 Exports: Recharts-Killer SVG Compilers, A50 Editor/Sheet, 3D Builders
// ============================================================================

#[wasm_bindgen]
pub fn lab_workspace_eval_panel_json(
    item_json: &str,
    params_json: &str,
    manual_steps_json: &str,
    is_dark: bool,
) -> String {
    lab_canvas2d::workspace_recharts_killer::lab_workspace_eval_panel_json_impl(
        item_json,
        params_json,
        manual_steps_json,
        is_dark,
    )
}

#[wasm_bindgen]
pub fn analytics_grouped_bar_svg_wasm(
    rows_json: &str,
    series_json: &str,
    width: u32,
    height: u32,
    is_dark: bool,
) -> String {
    lab_canvas2d::workspace_recharts_killer::analytics_grouped_bar_svg_wasm_impl(
        rows_json,
        series_json,
        width,
        height,
        is_dark,
    )
}

#[wasm_bindgen]
pub fn lab_cs_segtree_svg_wasm(
    tree_nodes_json: &str,
    visited_json: &str,
    is_dark: bool,
) -> String {
    lab_canvas2d::workspace_recharts_killer::lab_cs_segtree_svg_wasm_impl(
        tree_nodes_json,
        visited_json,
        is_dark,
    )
}

#[wasm_bindgen]
pub fn lab_lit_char_web_svg_wasm(
    nodes_json: &str,
    edges_json: &str,
    selected_id: &str,
    is_dark: bool,
) -> String {
    lab_canvas2d::workspace_recharts_killer::lab_lit_char_web_svg_wasm_impl(
        nodes_json,
        edges_json,
        selected_id,
        is_dark,
    )
}

#[wasm_bindgen]
pub fn a50_validate_short_answer_json(val: &str) -> String {
    exam::a50_editor_sheet::a50_validate_short_answer_json_impl(val)
}

#[wasm_bindgen]
pub fn a50_sanitize_paste_wasm(raw: &str) -> String {
    exam::a50_editor_sheet::a50_sanitize_paste_wasm_impl(raw)
}

#[wasm_bindgen]
pub fn a50_can_insert_char_json(chars_json: &str, idx: usize, ch: &str) -> String {
    exam::a50_editor_sheet::a50_can_insert_char_json_impl(chars_json, idx, ch)
}

#[wasm_bindgen]
pub fn a50_is_question_answered_wasm(question_json: &str, state_json: &str) -> bool {
    exam::a50_editor_sheet::a50_is_question_answered_wasm_impl(question_json, state_json)
}

#[wasm_bindgen]
pub fn a50_build_answer_sheet_groups_json(
    questions_json: &str,
    state_json: &str,
    flags_json: &str,
    section_order_json: &str,
    restart_per_part: bool,
) -> String {
    exam::a50_editor_sheet::a50_build_answer_sheet_groups_json_impl(
        questions_json,
        state_json,
        flags_json,
        section_order_json,
        restart_per_part,
    )
}

#[wasm_bindgen]
pub fn exam_editor_convert_type_json(question_json: &str, next_type: &str, rub_id: &str) -> String {
    exam::a50_editor_sheet::exam_editor_convert_type_json_impl(question_json, next_type, rub_id)
}

#[wasm_bindgen]
pub fn exam_import_preview_diagnostics_json(
    questions_json: &str,
    base_warnings_json: &str,
) -> String {
    exam::a50_editor_sheet::exam_import_preview_diagnostics_json_impl(
        questions_json,
        base_warnings_json,
    )
}

#[wasm_bindgen]
pub fn exam_section_scoring_mutate_json(op: &str, payload_json: &str) -> String {
    exam::a50_editor_sheet::exam_section_scoring_mutate_json_impl(op, payload_json)
}

#[wasm_bindgen]
pub fn escape_html_wasm(raw: &str) -> String {
    exam::a50_editor_sheet::escape_html_wasm_impl(raw)
}

#[wasm_bindgen]
pub fn exam_normalize_variants_preview_json(raw_json: &str, fallback_meta_json: &str) -> String {
    exam::a50_editor_sheet::exam_normalize_variants_preview_json_impl(raw_json, fallback_meta_json)
}

#[wasm_bindgen]
pub fn shop_taxonomy_op_json(op: &str, arg: &str) -> String {
    exam::a50_editor_sheet::shop_taxonomy_op_json_impl(op, arg)
}

#[wasm_bindgen]
pub fn shop_3d_emblem_svg_wasm(item_id: &str, c0: &str, c1: &str, c2: &str) -> String {
    exam::a50_editor_sheet::shop_3d_emblem_svg_wasm_impl(item_id, c0, c1, c2)
}

#[wasm_bindgen]
pub fn local_ai_hardware_and_route_json(op: &str, payload_json: &str) -> String {
    exam::a50_editor_sheet::local_ai_hardware_and_route_json_impl(op, payload_json)
}

#[wasm_bindgen]
pub fn lab_3d_viewer_scene_json(model_kind: &str, cut_height: f64, cut_tilt_deg: f64) -> String {
    lab_canvas2d::geometry3d_builders::lab_3d_viewer_scene_json_impl(
        model_kind,
        cut_height,
        cut_tilt_deg,
    )
}

#[wasm_bindgen]
pub fn lab_solid_wireframe_edges_json(
    solid: &str,
    radius: f64,
    height: f64,
    size: f64,
    sides: u32,
) -> String {
    lab_canvas2d::geometry3d_builders::lab_solid_wireframe_edges_json_impl(
        solid, radius, height, size, sides,
    )
}

#[wasm_bindgen]
pub fn lab_vsepr_aux_scene_json(atoms_json: &str, scale_factor: f64, is_trans: bool) -> String {
    lab_canvas2d::geometry3d_builders::lab_vsepr_aux_scene_json_impl(
        atoms_json,
        scale_factor,
        is_trans,
    )
}

#[wasm_bindgen]
pub fn audio_phase2_sound_recipe_json(pack_id: &str, wave_hint: &str, freq_hint: f64) -> String {
    audio_synth::audio_phase2_sound_recipe_json_impl(pack_id, wave_hint, freq_hint)
}

// ============================================================================
// Wave 6 Exports: PDF Ingest Layout/Draft, Split-View Ops, Outbox & Mindmap Tree
// ============================================================================

#[wasm_bindgen]
pub fn ingest_pdf_page_layout_json(items_json: &str, min_chars: usize) -> String {
    exam::ingest_splitview_outbox::ingest_pdf_page_layout_json_impl(items_json, min_chars)
}

#[wasm_bindgen]
pub fn ingest_finalize_exam_draft_json(req_json: &str) -> String {
    exam::ingest_splitview_outbox::ingest_finalize_exam_draft_json_impl(req_json)
}

#[wasm_bindgen]
pub fn splitview_inspector_op_json(op: &str, payload_json: &str) -> String {
    exam::ingest_splitview_outbox::splitview_inspector_op_json_impl(op, payload_json)
}

#[wasm_bindgen]
pub fn outbox_compute_backoff_ms_wasm(retry_count: f64, jitter_unit: f64) -> f64 {
    exam::ingest_splitview_outbox::outbox_compute_backoff_ms_wasm_impl(retry_count, jitter_unit)
}

#[wasm_bindgen]
pub fn outbox_reconcile_batch_json(
    batch_json: &str,
    response_json: &str,
    now_ms: f64,
    jitter_unit: f64,
) -> String {
    exam::ingest_splitview_outbox::outbox_reconcile_batch_json_impl(
        batch_json,
        response_json,
        now_ms,
        jitter_unit,
    )
}

#[wasm_bindgen]
pub fn mindmap_tree_editor_op_json(op: &str, root_json: &str, payload_json: &str) -> String {
    exam::ingest_splitview_outbox::mindmap_tree_editor_op_json_impl(op, root_json, payload_json)
}

// ============================================================================
// Wave 6b Exports: Exam Creator Ops, Learning Path Merger & 9-Subject Offline A50 Templates
// ============================================================================

#[wasm_bindgen]
pub fn exam_creator_op_json(op: &str, payload_json: &str) -> String {
    exam::creator_subexam_offline::exam_creator_op_json_impl(op, payload_json)
}

#[wasm_bindgen]
pub fn learn_path_op_json(op: &str, payload_json: &str) -> String {
    exam::creator_subexam_offline::learn_path_op_json_impl(op, payload_json)
}

#[wasm_bindgen]
pub fn exam_generate_markdown_template_wasm(subject: &str, duration_minutes: u32) -> String {
    exam::creator_subexam_offline::exam_generate_markdown_template_wasm_impl(
        subject,
        duration_minutes,
    )
}

// ============================================================================
// MetaLearn AI v5.0 Exports — Shop v5 4-Section Vault & Tier 1→4 Evolution,
// Procedural VIP Preview SVGs, Tier-Aware Particle Physics & 16-Track BGM / 8-Pack SFX
// ============================================================================

#[wasm_bindgen]
pub fn shop_compute_upgrade_cost_json(item_id: &str, current_tier: u8, rarity: &str) -> String {
    shop::shop_compute_upgrade_cost_json_impl(item_id, current_tier, rarity)
}

#[wasm_bindgen]
pub fn shop_v5_sections_json() -> String {
    shop::shop_v5_sections_json_impl()
}

#[wasm_bindgen]
pub fn shop_vip_preview_svg_wasm(
    item_id: &str,
    category: &str,
    style: &str,
    rarity: &str,
    tier: u8,
    colors_json: &str,
) -> String {
    svg_gen::shop_vip_preview_svg_wasm_impl(item_id, category, style, rarity, tier, colors_json)
}

#[wasm_bindgen]
pub fn audio_bgm_catalog_json() -> String {
    audio_synth::audio_bgm_catalog_json_impl()
}

#[wasm_bindgen]
pub fn audio_sfx_event_json(pack_id: &str, event_name: &str, tier: u8) -> String {
    audio_synth::audio_sfx_event_json_impl(pack_id, event_name, tier)
}

#[wasm_bindgen]
pub fn vip_fx_step_particles_f32(
    preset: &str,
    tier: u8,
    count: u32,
    time_sec: f32,
    pointer_x: f32,
    pointer_y: f32,
    quality_scale: f32,
) -> Vec<f32> {
    canvas_fx::vip_fx_step_particles_f32_impl(
        preset,
        tier,
        count,
        time_sec,
        pointer_x,
        pointer_y,
        quality_scale,
    )
}

// =========================================================================
// v7.0 Hyper-Upgrade WASM Exports (Shop 7-Tier Calc, FFT Bands, Trail & Burst)
// =========================================================================

#[wasm_bindgen]
pub fn shop_filter_sort_wasm(items_json: &str, query: &str, filters_json: &str) -> String {
    shop::shop_filter_sort_impl(items_json, query, filters_json)
}

#[wasm_bindgen]
pub fn shop_batch_cost_wasm(tiers_json: &str) -> String {
    shop::shop_batch_cost_impl(tiers_json)
}

#[wasm_bindgen]
pub fn audio_fft_bands_wasm(freq_bins: &[u8]) -> Vec<f32> {
    audio_synth::audio_fft_bands_impl(freq_bins)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_entry_points_return_valid_json() {
        let parsed: serde_json::Value =
            serde_json::from_str(&parse_exam_text("Câu 1: 2+2=?\nA. 3\n*B. 4\nC. 5\nD. 6"))
                .unwrap();
        assert_eq!(parsed["detected_answer_key_count"], 1);
        assert_eq!(parsed["questions"][0]["correct_index"], 1);

        let scored: serde_json::Value = serde_json::from_str(&score_draft(
            r#"{"q1":1}"#,
            r#"[{"id":"q1","correct_index":1}]"#,
        ))
        .unwrap();
        assert_eq!(scored["score"], 10.0);

        let analytics: serde_json::Value = serde_json::from_str(&compute_exam_analytics(
            r#"[{"submission_id":"1","name":"Test","class_name":"10A","score":9.5,"time_spent_seconds":60,"tab_switch_count":0,"answers":{"q1":1}}]"#,
            r#"[{"id":"q1","content":"2+2=?","options":["3","4"],"correct_index":1}]"#,
        ))
        .unwrap();
        assert_eq!(analytics["total_submissions"], 1);
        assert_eq!(analytics["leaderboard"][0]["rank"], 1);

        let compressed: serde_json::Value =
            serde_json::from_str(&compress_text("Trang 1/2\n  Hello   world  ")).unwrap();
        assert_eq!(compressed["compressed"], "Hello world");

        let csv: serde_json::Value = serde_json::from_str(&extract_csv_users(
            "username,email,full_name,role,password\nu1,u1@x.com,User One,STUDENT,pw1",
        ))
        .unwrap();
        assert_eq!(csv["users"].as_array().unwrap().len(), 1);

        let guesses: serde_json::Value = serde_json::from_str(&detect_guesses(
            r#"{"q1":800}"#,
            r#"[{"id":"q1","difficulty":"hard","correct_index":1}]"#,
            r#"{"q1":1}"#,
        ))
        .unwrap();
        assert_eq!(guesses["total_flagged"], 1);

        // Malformed JSON must not panic
        let bad_score: serde_json::Value =
            serde_json::from_str(&score_draft("{bad", "[]")).unwrap();
        assert!(bad_score.get("error").is_some());

        // Module 2 entry points
        let search_res: serde_json::Value = serde_json::from_str(&fuzzy_search_library(
            r#"[{"id":"l1","title":"Định luật Ôm","subject":"Vật lí","grade":11}]"#,
            "dinh luat om",
            "",
            "11",
        ))
        .unwrap();
        assert_eq!(search_res["total"], 1);
        assert_eq!(search_res["results"][0]["id"], "l1");

        let cat_res: serde_json::Value = serde_json::from_str(&search_catalog_items(
            r#"[{"id":"c1","name":"Phượng Hoàng Tri Thức","category":"titles","rarity":"epic"}]"#,
            "phuong hoang",
            r#"{"category":"titles"}"#,
        ))
        .unwrap();
        assert_eq!(cat_res["total"], 1);
        assert_eq!(cat_res["ids"][0], "c1");

        let min_res: serde_json::Value = serde_json::from_str(&compress_json_payload(
            r#"{ "correct_index": 0, "selected_index": null }"#,
        ))
        .unwrap();
        assert_eq!(min_res["minified"], r#"{"correct_index":0,"selected_index":null}"#);

        let bad_min: serde_json::Value =
            serde_json::from_str(&compress_json_payload("{oops")).unwrap();
        assert!(bad_min.get("error").is_some());
        assert_eq!(bad_min["saved_percent"], 0.0);

        let timing_res: serde_json::Value =
            serde_json::from_str(&analyze_timing_local("[2000, 4000, 6000]", 5)).unwrap();
        assert_eq!(timing_res["answered_count"], 3);
        assert_eq!(timing_res["fast_count"], 1);

        // Module 3 entry points
        let kw_res: serde_json::Value =
            serde_json::from_str(&normalize_vn_keywords("Em muốn học về Định luật Ôm và mạch điện"))
                .unwrap();
        assert_eq!(kw_res["normalized_text"], "em muon hoc ve dinh luat om va mach dien");
        assert!(kw_res["keywords"]
            .as_array()
            .unwrap()
            .iter()
            .any(|v| v == "dinh"));

        let match_res: serde_json::Value = serde_json::from_str(&score_library_match(
            "dinh luat om",
            r#"{"title":"Định luật Ôm","subject":"Vật lí","grade_level":"11"}"#,
        ))
        .unwrap();
        assert_eq!(match_res["tier"], "high");
        assert!(match_res["score"].as_f64().unwrap() >= 80.0);

        let bad_match: serde_json::Value =
            serde_json::from_str(&score_library_match("test", "{bad")).unwrap();
        assert!(bad_match.get("error").is_some());
        assert_eq!(bad_match["tier"], "low");

        // v3.0 entry points: section scoring, stateful search index, FSRS-5
        let val_res: serde_json::Value = serde_json::from_str(&validate_exam_scoring(
            r#"{"mode":"per_section_total","section_counts":{"PART_I":12,"PART_II":4,"PART_III":6},"section_totals_milli":{"PART_I":3000,"PART_II":4000,"PART_III":3000}}"#,
        ))
        .unwrap();
        assert_eq!(val_res["valid"], true);
        assert_eq!(val_res["total_max_milli"], 10000);

        let bad_val: serde_json::Value =
            serde_json::from_str(&validate_exam_scoring("{bad")).unwrap();
        assert!(bad_val.get("error").is_some());
        assert_eq!(bad_val["valid"], false);

        let sec_score: serde_json::Value = serde_json::from_str(&score_exam_sections(
            r#"{"questions":[{"id":"q1","section":"PART_I","question_type":"MCQ_SINGLE","points_milli":500,"correct_index":1}]}"#,
            r#"{"q1":1}"#,
        ))
        .unwrap();
        assert_eq!(sec_score["total_awarded_milli"], 500);
        assert_eq!(sec_score["score_10"], 10.0);

        let built: serde_json::Value = serde_json::from_str(&search_index_build(
            "smoke_ns",
            r#"[{"id":"d1","title":"Định luật bảo toàn năng lượng","subject":"Vật lí","grade":10}]"#,
        ))
        .unwrap();
        assert_eq!(built["count"], 1);
        let queried: serde_json::Value =
            serde_json::from_str(&search_index_query("smoke_ns", "bao toan nang luong", "{}", 5))
                .unwrap();
        assert_eq!(queried["total"], 1);
        assert_eq!(queried["results"][0]["id"], "d1");
        let cleared: serde_json::Value =
            serde_json::from_str(&search_index_clear("smoke_ns")).unwrap();
        assert_eq!(cleared["removed"], true);

        let fsrs_res: serde_json::Value =
            serde_json::from_str(&fsrs_schedule(r#"{"id":"c1"}"#, 3, 1_700_000_000_000.0, "{}"))
                .unwrap();
        assert_eq!(fsrs_res["state"], "review");
        assert_eq!(fsrs_res["previews"].as_array().unwrap().len(), 4);

        let prio_res: serde_json::Value = serde_json::from_str(&fsrs_batch_prioritize(
            r#"[{"id":"c1","state":"new"}]"#,
            1_700_000_000_000.0,
            10,
        ))
        .unwrap();
        assert_eq!(prio_res["due_count"], 1);

        // v3.0 19-kernel simulation entrypoints
        let sim_res: serde_json::Value = serde_json::from_str(&sim_compute(
            "phys_mechanics_rk4",
            r#"{"mode":"projectile","v0":20,"angle_deg":45,"g":10}"#,
        ))
        .unwrap();
        assert!(sim_res["range_m"].as_f64().unwrap() > 39.0);
        let f32_buf = sim_eval_f32("math_fn_2d_3d", r#"{"mode":"2d","expr":"sin(x)","samples":64}"#);
        assert_eq!(f32_buf.len(), 128);
        let bad_sim: serde_json::Value =
            serde_json::from_str(&sim_compute("nonexistent", "{}")).unwrap();
        assert!(bad_sim.get("error").is_some());

        // v5.0 entry points + deterministic grading < 5ms benchmark
        let ast_val: serde_json::Value = serde_json::from_str(&parse_exam_ast(
            "Môn: Toán học\nCâu 1: 2+2=?\nA. 3\n*B. 4\nC. 5\nD. 6",
        ))
        .unwrap();
        assert_eq!(ast_val["questions"][0]["correct_index"], 1);
        assert_eq!(ast_val["questions"][0]["confidence"], "green");

        let shuf: serde_json::Value = serde_json::from_str(&shuffle_exam_deterministic(
            r#"{"id":"ex1","questions":[{"id":"q1","options":["A","B","C","D"],"correct_index":1},{"id":"q2","options":["1","2","3","4"],"correct_index":0}]}"#,
            "ex1",
            "user1",
            "{}",
        ))
        .unwrap();
        assert_eq!(shuf["questions"].as_array().unwrap().len(), 2);

        let vars: serde_json::Value = serde_json::from_str(&generate_exam_variants(
            r#"{"id":"ex1","questions":[{"id":"q1","options":["A","B","C","D"],"correct_index":1},{"id":"q2","options":["1","2","3","4"],"correct_index":0}]}"#,
            4,
            101,
            "{}",
        ))
        .unwrap();
        assert_eq!(vars["variant_count"], 4);

        let bad_docx: serde_json::Value =
            serde_json::from_str(&extract_docx_local(b"not-a-zip")).unwrap();
        assert!(bad_docx.get("error").is_some());

        // 50-question GDPT 2018 deterministic grading benchmark (< 5ms in release)
        let mut qs = Vec::with_capacity(50);
        let mut ans = serde_json::Map::new();
        for i in 1..=36 {
            let id = format!("q{i}");
            qs.push(json!({"id": id, "section": "PART_I", "question_type": "MCQ_SINGLE", "points_milli": 250, "correct_index": i % 4}));
            ans.insert(format!("q{i}"), json!(i % 4));
        }
        for i in 37..=44 {
            let id = format!("q{i}");
            qs.push(json!({"id": id, "section": "PART_II", "question_type": "TRUE_FALSE_GROUP", "points_milli": 1000, "true_false_items": [
                {"id":"a","content":"a","is_true":true},{"id":"b","content":"b","is_true":false},
                {"id":"c","content":"c","is_true":true},{"id":"d","content":"d","is_true":false}
            ]}));
            ans.insert(format!("q{i}"), json!({"a":true,"b":false,"c":true,"d":false}));
        }
        for i in 45..=50 {
            let id = format!("q{i}");
            qs.push(json!({"id": id, "section": "PART_III", "question_type": "SHORT_ANSWER", "points_milli": 500, "accepted_answers": ["12.5"], "numeric_tolerance": 0.01}));
            ans.insert(format!("q{i}"), json!("12,5"));
        }
        let snap_s = serde_json::to_string(&json!({"questions": qs})).unwrap();
        let ans_s = serde_json::to_string(&serde_json::Value::Object(ans)).unwrap();
        let t_grade = std::time::Instant::now();
        let graded: serde_json::Value = serde_json::from_str(&score_exam_sections(&snap_s, &ans_s)).unwrap();
        let grade_us = t_grade.elapsed().as_micros();
        println!("[BENCH] 50-Q GDPT 2018 deterministic grading: {} us ({:.2} ms)", grade_us, grade_us as f64 / 1000.0);
        assert_eq!(graded["correct_count"], 50);
        #[cfg(not(debug_assertions))]
        assert!(grade_us < 5_000, "Expected 50-Q grading < 5ms, got {} us", grade_us);
    }

    #[test]
    fn v4_shop_1101_items_rotation_validation_and_sub_500us_filter() {
        let summary_str = shop_get_catalog_summary_json();
        assert!(!summary_str.contains("FPS"), "Shop UI copy must not contain FPS");
        let summary: Vec<serde_json::Value> = serde_json::from_str(&summary_str).unwrap();
        // v5 deduplicated catalog: 520 core + 62 v3 + 20 themes + 446 phase2 (32 Không Gian dups removed) + 21 exam + 24 v5 audio + 15 mld_vault = 1108
        assert_eq!(summary.len(), 1108);

        // Verify trans_fx_smooth_slide description
        let smooth = summary
            .iter()
            .find(|it| it["id"] == "trans_fx_smooth_slide")
            .expect("trans_fx_smooth_slide exists");
        assert_eq!(
            smooth["description"],
            "Chuyển khung câu hỏi trượt dọc êm ái, liền mạch."
        );

        // Verify full bundles export counts
        let bundles: serde_json::Value =
            serde_json::from_str(&shop_export_full_bundles_json()).unwrap();
        assert_eq!(bundles["total"], 1108);
        assert_eq!(bundles["core"].as_array().unwrap().len(), 520);
        assert_eq!(bundles["v3"].as_array().unwrap().len(), 62);
        assert_eq!(bundles["themes"].as_array().unwrap().len(), 20);
        assert_eq!(bundles["phase2"].as_array().unwrap().len(), 446);
        assert_eq!(bundles["exam"].as_array().unwrap().len(), 21);
        assert_eq!(bundles["mld_vault"].as_array().unwrap().len(), 15);

        // Warm up thread_local! index then benchmark hot filter
        let _ = shop_filter_indices_u32("all", "all", "all", "all", "all", "popular", "", "", "");
        let t0 = std::time::Instant::now();
        let exam_hits = shop_filter_indices_u32(
            "exam_room",
            "all",
            "all",
            "all",
            "all",
            "popular",
            "",
            "",
            "",
        );
        let q_hits = shop_filter_indices_u32(
            "all",
            "all",
            "all",
            "all",
            "all",
            "popular",
            "phuong hoang",
            "",
            "",
        );
        let filter_us = t0.elapsed().as_micros();
        println!(
            "[BENCH] shop_filter_indices_u32 (2 calls over 1,108 items): {} us (avg {:.1} us/call)",
            filter_us,
            filter_us as f64 / 2.0
        );
        assert_eq!(exam_hits.len(), 21);
        assert!(!q_hits.is_empty());
        #[cfg(not(debug_assertions))]
        assert!(
            filter_us / 2 < 500,
            "Expected shop_filter_indices_u32 < 500 us, got {} us",
            filter_us / 2
        );

        // Weekly rotation determinism (BLAKE3, 15% off, MLD cost)
        let rot1: serde_json::Value =
            serde_json::from_str(&shop_weekly_rotation_json(2026, 18)).unwrap();
        let rot2: serde_json::Value =
            serde_json::from_str(&shop_weekly_rotation_json(2026, 18)).unwrap();
        assert_eq!(rot1, rot2);
        assert_eq!(rot1["discount_pct"], 15);
        assert_eq!(rot1["items"].as_array().unwrap().len(), 6);
        for it in rot1["items"].as_array().unwrap() {
            let orig = it["original_price_mlc"].as_u64().unwrap();
            let disc = it["rotation_price_mlc"].as_u64().unwrap();
            assert_eq!(disc, ((orig as f64) * 0.85).round() as u64);
            assert!(it["mld_cost"].as_u64().unwrap() >= 1);
            assert!(it.get("mlg_cost").is_none());
        }

        // Action validation: buy OK (MLC + MLD for mythic exam_theme_galaxy = 3000 MLC + 6 MLD),
        // duplicate prevented, insufficient MLC, insufficient MLD, legacy mlg_balance alias accepted
        let buy_ok: serde_json::Value = serde_json::from_str(&shop_validate_action_json(
            r#"{"action":"buy","item_id":"exam_theme_galaxy","balance_mlc":3500,"balance_mld":10,"owned_ids":[]}"#,
        ))
        .unwrap();
        assert_eq!(buy_ok["valid"], true);
        assert_eq!(buy_ok["remaining_balance_mlc"], 500);
        assert_eq!(buy_ok["remaining_balance_mld"], 4);

        let buy_legacy_alias: serde_json::Value = serde_json::from_str(&shop_validate_action_json(
            r#"{"action":"buy","item_id":"perk_streak_shield","balance_mlc":0,"mlg_balance":5,"owned_ids":[]}"#,
        ))
        .unwrap();
        assert_eq!(buy_legacy_alias["valid"], true);
        assert_eq!(buy_legacy_alias["remaining_balance_mld"], 2);

        let buy_dup: serde_json::Value = serde_json::from_str(&shop_validate_action_json(
            r#"{"action":"buy","item_id":"exam_theme_galaxy","balance_mlc":4000,"balance_mld":10,"owned_ids":["exam_theme_galaxy"]}"#,
        ))
        .unwrap();
        assert_eq!(buy_dup["valid"], false);
        assert_eq!(buy_dup["already_owned"], true);

        let buy_poor: serde_json::Value = serde_json::from_str(&shop_validate_action_json(
            r#"{"action":"buy","item_id":"exam_theme_galaxy","balance_mlc":100,"balance_mld":10,"owned_ids":[]}"#,
        ))
        .unwrap();
        assert_eq!(buy_poor["valid"], false);
        assert_eq!(buy_poor["insufficient_funds"], true);

        let buy_poor_mld: serde_json::Value = serde_json::from_str(&shop_validate_action_json(
            r#"{"action":"buy","item_id":"vault_aurora_sovereign","balance_mlc":5000,"balance_mld":2,"owned_ids":[]}"#,
        ))
        .unwrap();
        assert_eq!(buy_poor_mld["valid"], false);
        assert_eq!(buy_poor_mld["code"], "INSUFFICIENT_MLD");

        // Pet buffs 1:1 parity across rarities & 4 evolution stages
        let p_common: serde_json::Value =
            serde_json::from_str(&shop_compute_pet_buffs_json("pet_cu_tri_thuc", 0)).unwrap();
        assert_eq!(p_common["stage"], 1);
        assert_eq!(p_common["mlc_bonus_pct"], 2);
        assert_eq!(p_common["exp_bonus_pct"], 3);
        assert_eq!(p_common["streak_shield"], false);
        assert_eq!(p_common["wrong_review_reminder"], true);

        let p_mythic: serde_json::Value =
            serde_json::from_str(&shop_compute_pet_buffs_json("pet_linh_thu_thien_ha", 1500))
                .unwrap();
        assert_eq!(p_mythic["stage"], 4);
        assert_eq!(p_mythic["mlc_bonus_pct"], 34);
        assert_eq!(p_mythic["exp_bonus_pct"], 47);
        assert_eq!(p_mythic["streak_shield"], true);
        assert_eq!(p_mythic["wrong_review_reminder"], true);
    }

    #[test]
    fn v5_shop_strict_4_sections_upgrade_vault_svg_particles_and_audio_suite() {
        use std::collections::{HashMap, HashSet};

        // 1. Strict zero cross-shop category leakage & unique IDs across all items
        let summary: Vec<serde_json::Value> =
            serde_json::from_str(&shop_get_catalog_summary_json()).unwrap();
        let mut seen_ids = HashSet::new();
        let mut cat_to_sec: HashMap<String, String> = HashMap::new();

        for item in &summary {
            let id = item["id"].as_str().unwrap().to_string();
            let cat = item["category"].as_str().unwrap().to_string();
            let sec = item["shop_section"].as_str().unwrap().to_string();
            let name = item["name"].as_str().unwrap();

            assert!(seen_ids.insert(id.clone()), "Duplicate shop item id: {id}");
            assert!(
                matches!(
                    sec.as_str(),
                    "profile_prestige" | "vip_fx_themes" | "audio_bgm" | "mld_vault"
                ),
                "Invalid shop_section '{sec}' for {id}"
            );
            if let Some(prev_sec) = cat_to_sec.get(&cat) {
                assert_eq!(
                    prev_sec, &sec,
                    "Cross-shop leakage: category '{cat}' mapped to both '{prev_sec}' and '{sec}'"
                );
            } else {
                cat_to_sec.insert(cat.clone(), sec.clone());
            }

            // Verify zero overlapping "Không Gian ..." phase2 background duplicates remain
            if cat == "backgrounds" {
                assert!(!id.starts_with("bg_p2_"), "Leaked bg_p2 duplicate: {id}");
                assert!(!name.starts_with("Không Gian "), "Leaked Không Gian duplicate: {name}");
            }

            // Verify rebalanced pricing bands on non-vault paid items
            let price = item["price"].as_u64().unwrap();
            let price_mld = item["price_mld"].as_u64().unwrap();
            let rarity = item["rarity"].as_str().unwrap();
            if sec != "mld_vault" && price > 0 {
                match rarity {
                    "common" => assert!((50..=250).contains(&price) && price_mld == 0, "{id}: {price}/{price_mld}"),
                    "rare" => assert!((300..=750).contains(&price) && price_mld == 0, "{id}: {price}/{price_mld}"),
                    "epic" => assert!((800..=1500).contains(&price) && price_mld <= 2, "{id}: {price}/{price_mld}"),
                    "legendary" => assert!((1600..=2500).contains(&price) && (3..=5).contains(&price_mld), "{id}: {price}/{price_mld}"),
                    "mythic" => assert!(price >= 3000 && price_mld >= 6, "{id}: {price}/{price_mld}"),
                    _ => {}
                }
            }
        }

        // Verify all 4 sections partition 100% of items with zero overlap
        let sec_p = shop_filter_indices_u32("profile_prestige", "all", "all", "all", "all", "popular", "", "", "");
        let sec_v = shop_filter_indices_u32("vip_fx_themes", "all", "all", "all", "all", "popular", "", "", "");
        let sec_a = shop_filter_indices_u32("audio_bgm", "all", "all", "all", "all", "popular", "", "", "");
        let sec_m = shop_filter_indices_u32("mld_vault", "all", "all", "all", "all", "popular", "", "", "");
        assert!(!sec_p.is_empty() && !sec_v.is_empty() && !sec_a.is_empty() && sec_m.len() >= 13);
        assert_eq!(sec_p.len() + sec_v.len() + sec_a.len() + sec_m.len(), summary.len());

        // Verify shop_v5_sections_json metadata
        let sections_meta: serde_json::Value = serde_json::from_str(&shop_v5_sections_json()).unwrap();
        assert_eq!(sections_meta["sections"].as_array().unwrap().len(), 4);
        assert_eq!(sections_meta["total_items"], summary.len());

        // 2. Evolution Tier 1 -> 7 progression in MLC + MLD (MetaLearn v9.0)
        let u1: serde_json::Value = serde_json::from_str(&shop_compute_upgrade_cost_json("vault_aurora_sovereign", 1, "mythic")).unwrap();
        assert_eq!(u1["can_upgrade"], true);
        assert_eq!(u1["next_tier"], 2);
        assert_eq!(u1["cost_mlc"], 800);
        assert_eq!(u1["cost_mld"], 0);

        let u2: serde_json::Value = serde_json::from_str(&shop_compute_upgrade_cost_json("vault_aurora_sovereign", 2, "mythic")).unwrap();
        assert_eq!(u2["next_tier"], 3);
        assert_eq!(u2["cost_mlc"], 2400);
        assert_eq!(u2["cost_mld"], 10);

        let u3: serde_json::Value = serde_json::from_str(&shop_compute_upgrade_cost_json("vault_aurora_sovereign", 3, "mythic")).unwrap();
        assert_eq!(u3["next_tier"], 4);
        assert_eq!(u3["cost_mlc"], 6500);
        assert_eq!(u3["cost_mld"], 35);

        let u7: serde_json::Value = serde_json::from_str(&shop_compute_upgrade_cost_json("vault_aurora_sovereign", 7, "mythic")).unwrap();
        assert_eq!(u7["can_upgrade"], false);
        assert_eq!(u7["max_tier"], 7);

        // 3. MLD Vault items present
        for vid in [
            "vault_aurora_sovereign",
            "vault_phoenix_emperor",
            "vault_quantum_prism_frame",
            "vault_diamond_crown_title",
            "vault_nebula_soundscape",
            "vault_vip_diamond_sfx",
            "stone_tier2_spark",
            "stone_tier3_astral",
            "stone_tier4_sovereign",
            "perk_streak_shield",
            "perk_custom_title_fx",
            "perk_vip_costudy_room",
            "perk_exam_room_custom",
        ] {
            assert!(seen_ids.contains(vid), "Missing MLD Vault item: {vid}");
        }

        // 4. 16 BGM Tracks, 8 SFX Packs & All 15 Lifecycle SFX Cues
        let audio_cat: serde_json::Value = serde_json::from_str(&audio_bgm_catalog_json()).unwrap();
        let tracks = audio_cat["tracks"].as_array().unwrap();
        let sfx_packs = audio_cat["sfx_packs"].as_array().unwrap();
        assert_eq!(tracks.len(), 16);
        assert_eq!(sfx_packs.len(), 8);

        for tr in tracks {
            let tid = tr["id"].as_str().unwrap();
            let step: serde_json::Value = serde_json::from_str(&audio_compile_bgm_step_json(tid, 1, 44100)).unwrap();
            assert_eq!(step["pack_id"], tid);
            let bed_mode = tr["noise_bed_mode"].as_str().unwrap();
            let pcm = audio_generate_noise_bed_f32(bed_mode, 256, 44100, 77);
            assert_eq!(pcm.len(), 256);
            assert!(pcm.iter().all(|v| v.is_finite()));
        }

        for pack in sfx_packs {
            let pid = pack["id"].as_str().unwrap();
            for ev in [
                "hover",
                "click",
                "tab_switch",
                "purchase_mlc",
                "purchase_mld",
                "upgrade_t2",
                "upgrade_t3",
                "upgrade_t4",
                "answer_select",
                "exam_5min_warning",
                "exam_submit",
                "high_score_top1",
                "achievement_unlock",
                "pomodoro_start",
                "pomodoro_end",
            ] {
                let sfx: serde_json::Value = serde_json::from_str(&audio_sfx_event_json(pid, ev, 3)).unwrap();
                assert!(
                    !sfx["tones"].as_array().unwrap().is_empty(),
                    "Expected tones for {pid}/{ev}"
                );
            }
        }

        // 5. 10 Procedural VIP SVG Presets + Zero Forbidden Technical Jargon + Tier-Aware Particle Physics
        let mut svg_set = HashSet::new();
        for (i, preset) in [
            "aurora",
            "solar_eclipse",
            "phoenix",
            "neural_constellation",
            "crystal_prism",
            "sakura_moon",
            "cyber_horizon",
            "biolum_ocean",
            "parchment_seal",
            "zen_balance",
        ]
        .iter()
        .enumerate()
        {
            let svg = shop_vip_preview_svg_wasm(
                &format!("vip_{preset}_{i}"),
                "themes",
                preset,
                "mythic",
                4,
                r##"["#1E1B4B","#7C3AED","#22D3EE"]"##,
            );
            assert!(svg.starts_with("<svg") && svg.ends_with("</svg>"));
            for forbidden in ["Canvas 2D", "Mô hình 3D", "WebGL2", "WASM"] {
                assert!(!svg.contains(forbidden), "SVG leaked forbidden text '{forbidden}'");
            }
            svg_set.insert(svg);
        }
        assert_eq!(svg_set.len(), 10);

        for fx_preset in ["aurora", "solar_corona", "phoenix_embers", "neural_mesh", "crystal_burst"] {
            let buf = vip_fx_step_particles_f32(fx_preset, 4, 80, 2.5, 0.4, 0.6, 0.85);
            assert!(!buf.is_empty() && buf.len().is_multiple_of(8));
            assert!(buf.iter().all(|f| f.is_finite()));
        }
    }

    #[test]
    fn v4_labs_488_expr_solvers_periodic_and_vi_prosody() {
        let manifest: Vec<serde_json::Value> =
            serde_json::from_str(&labs_get_manifest_json("")).unwrap();
        assert!(manifest.len() >= 458);
        assert_eq!(manifest.len(), 488);

        for subj in [
            "toan", "vat_li", "hoa_hoc", "sinh_hoc", "tin_hoc", "lich_su", "dia_li", "ngu_van",
            "tieng_anh",
        ] {
            let raw = labs_get_subject_json(subj);
            assert!(!raw.contains("FPS"), "Subject {} must not contain FPS", subj);
            let arr: Vec<serde_json::Value> = serde_json::from_str(&raw).unwrap();
            assert!(arr.len() >= 50, "Subject {} has {} items", subj, arr.len());
        }

        // Fast filter
        let hits = labs_filter_indices_u32("vat_li", 0, "", "", "giao thoa");
        assert!(!hits.is_empty());

        // Finite-safe expr evaluator
        assert!((labs_eval_expr("sin(pi/2) + 2^3", "{}") - 9.0).abs() < 1e-9);
        let div0 = labs_eval_expr("1 / 0", "{}");
        assert!(div0.is_finite());
        let sqrt_neg = labs_eval_expr("sqrt(-9)", "{}");
        assert!(sqrt_neg.is_finite());

        // Pure Math/Physics solver
        let quad: serde_json::Value = serde_json::from_str(&labs_math_physics_solve_json(
            "analyze_quadratic",
            r#"{"a":1,"b":-5,"c":6}"#,
        ))
        .unwrap();
        assert_eq!(quad["valid"], true);
        assert_eq!(quad["roots"], json!([2.0, 3.0]));

        // Unified groups consolidation (zero loss, zero duplicates)
        let groups: Vec<serde_json::Value> =
            serde_json::from_str(&labs_build_unified_groups_json("")).unwrap();
        let total_modes: usize = groups
            .iter()
            .map(|g| g["modes"].as_array().unwrap().len())
            .sum();
        assert_eq!(total_modes, manifest.len());

        // 118-element Periodic Table
        let elements: Vec<serde_json::Value> =
            serde_json::from_str(&chem_periodic_table_json()).unwrap();
        assert_eq!(elements.len(), 118);
        assert_eq!(elements[0]["sym"], "H");
        assert_eq!(elements[117]["sym"], "Og");

        // Vi Prosody & Literature Profile — strict ZERO Tây Tiến leak
        let kieu_profile_str = lit_build_profile_json(
            r#"{"id":"ngu-van-10-truyen-kieu","title":"Truyện Kiều — Nguyễn Du","grade":10,"chapter":"Văn học trung đại","summary":"Kiệt tác thơ lục bát của Nguyễn Du","tags":["nhân đạo","lục bát"]}"#,
        );
        assert!(!kieu_profile_str.contains("Tây Tiến"));
        assert!(!kieu_profile_str.contains("Pha Luông"));
        let kieu_profile: serde_json::Value = serde_json::from_str(&kieu_profile_str).unwrap();
        assert_eq!(kieu_profile["charNodes"][0]["name"], "Thúy Kiều");

        let other_profile_str = lit_build_profile_json(
            r#"{"id":"ngu-van-12-viet-bac","title":"Việt Bắc — Tố Hữu","grade":12,"chapter":"Thơ kháng chiến","summary":"Khúc tình ca cách mạng thấm đượm nghĩa tình quân dân.","tags":["kháng chiến","nghĩa tình"]}"#,
        );
        assert!(!other_profile_str.contains("Tây Tiến"));
        assert!(!other_profile_str.contains("Sông Mã"));

        let tt_profile_str = lit_build_profile_json(
            r#"{"id":"ngu-van-12-tay-tien","title":"Tây Tiến — Quang Dũng","grade":12,"chapter":"Thơ kháng chiến","summary":"Bức tượng đài người lính Tây Tiến","tags":["bi tráng"]}"#,
        );
        assert!(tt_profile_str.contains("Pha Luông"));
    }

    #[test]
    fn v4_theme_compiler_particles_fps_guard_exam_export_handbook_ai_and_cmd() {
        // 1. Theme compiler < 200 us benchmark
        let loadout = r#"{"exam_theme":"exam_theme_cyberpunk_neon","answer_effect":"ans_fx_neon_pulse","transition_effect":"trans_fx_smooth_slide","timer_style":"timer_skin_neon_ring","celebration_effect":"celeb_fx_galaxy_fireworks"}"#;
        let t_theme = std::time::Instant::now();
        let compiled_str = compile_exam_theme_tokens(loadout, 5, false);
        let theme_us = t_theme.elapsed().as_micros();
        println!("[BENCH] compile_exam_theme_tokens: {} us", theme_us);
        #[cfg(not(debug_assertions))]
        assert!(theme_us < 200, "Expected theme compile < 200 us, got {} us", theme_us);
        let compiled: serde_json::Value = serde_json::from_str(&compiled_str).unwrap();
        assert_eq!(compiled["skin_key"], "cyberpunk-neon");
        assert_eq!(compiled["is_dark"], true);
        assert_eq!(compiled["answer_fx"], "neon-pulse");
        assert_eq!(compiled["transition_fx"], "smooth-slide");
        assert_eq!(compiled["timer_skin"], "neon-ring");
        assert_eq!(compiled["celebration_fx"], "galaxy-fireworks");
        assert_eq!(compiled["particle_budget"], 256);

        let ultra: serde_json::Value =
            serde_json::from_str(&compile_exam_theme_tokens(loadout, 5, true)).unwrap();
        assert_eq!(ultra["particle_budget"], 0);
        assert_eq!(ultra["enable_blur"], false);

        // 2. 512-slot particle ring buffer
        particles_clear();
        let spawned = particles_spawn_burst("gold-confetti", 320.0, 240.0, 40, "#F59E0B,#FDE047");
        assert_eq!(spawned, 40);
        let frame = particles_step_f32(16.67, 1280.0, 720.0);
        assert_eq!(frame.len(), 40 * 8);
        particles_clear();
        assert!(particles_step_f32(16.67, 1280.0, 720.0).is_empty());

        // 3. Adaptive frame guard
        let janky = [42.0f32; 12];
        let guard: serde_json::Value =
            serde_json::from_str(&evaluate_adaptive_fps_guard(&janky, 8, 16.0, false, false))
                .unwrap();
        assert_eq!(guard["should_downgrade"], true);
        assert!(guard["recommended_tier"].as_u64().unwrap() <= 3);
        assert!(!guard["reason_vi"].as_str().unwrap().contains("FPS"));

        // 4. Exam monotonic timer, bitmask, diagnostic gap, sanitizer, custom code
        let timer: serde_json::Value = serde_json::from_str(&exam_monotonic_timer_sync(
            1_000_000.0,
            1_600_000.0,
            5_000.0,
            65_000.0,
        ))
        .unwrap();
        assert_eq!(timer["remaining_seconds"], 540);
        assert_eq!(timer["formatted"], "09:00");

        let mask = exam_progress_bitmask_u32(
            r#"{"q1":2,"q2":""}"#,
            r#"["q1","q3"]"#,
            r#"["q1","q2","q3"]"#,
        );
        assert_eq!(mask, vec![3, 0, 2]);

        let diag: serde_json::Value = serde_json::from_str(&exam_diagnostic_gap_json(
            r#"[{"question_id":"q1","is_correct":true,"question_type":"MCQ_SINGLE","topic_tag":"Hàm số","cognitive_level":"NB"},{"question_id":"q2","is_correct":false,"question_type":"SHORT_ANSWER","topic_tag":"Tích phân","cognitive_level":"VDC"}]"#,
            r#"{"q1":15000,"q2":45000}"#,
        ))
        .unwrap();
        assert_eq!(diag["avg_time_ms"], 30000);
        assert_eq!(diag["weak_topics"], json!(["Tích phân"]));

        let san: serde_json::Value = serde_json::from_str(&exam_sanitize_publish_json(
            r#"[{"id":"q1","question_type":"MCQ_SINGLE","options":["A"],"correct_index":99,"source_line":12,"source_snippet":"x"}]"#,
        ))
        .unwrap();
        assert_eq!(san[0]["correct_index"], 0);
        assert_eq!(san[0]["options"].as_array().unwrap().len(), 2);
        assert!(san[0].get("source_line").is_none());

        let code_ok: serde_json::Value =
            serde_json::from_str(&exam_validate_custom_code_json("toan2026")).unwrap();
        assert_eq!(code_ok["valid"], true);
        assert_eq!(code_ok["normalized"], "TOAN2026");
        let code_bad: serde_json::Value =
            serde_json::from_str(&exam_validate_custom_code_json("AB")).unwrap();
        assert_eq!(code_bad["valid"], false);

        // 5. Export printable variants HTML (XSS escaped!) & 7-bin gradebook stats
        let html = export_printable_variants_html(
            r#"{"title":"Đề <script>alert(1)</script>","codes":["101"],"variants":[{"code":"101","questions":[{"section":"PART_I","question_type":"MCQ_SINGLE","content":"<img src=x onerror=alert(1)>","options":["A","B"]}]}],"masterMatrix":[{"question_number":1,"answers_by_code":{"101":"A"}}]}"#,
        );
        assert!(!html.contains("<script>alert(1)</script>"));
        assert!(!html.contains("<img src=x"));
        assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));

        let stats: serde_json::Value = serde_json::from_str(&export_gradebook_stats_json(
            "[1.5, 3.0, 4.5, 5.5, 7.0, 8.5, 9.5]",
        ))
        .unwrap();
        assert_eq!(stats["totalCount"], 7);
        assert_eq!(stats["distribution"].as_array().unwrap().len(), 7);
        let sum_bins: u64 = stats["distribution"]
            .as_array()
            .unwrap()
            .iter()
            .map(|b| b["count"].as_u64().unwrap())
            .sum();
        assert_eq!(sum_bins, 7);

        // 6. Handbook 5 chapters + ALL 8 fuzzy test queries including 1-edit typo "pomodro"!
        let chaps: Vec<serde_json::Value> =
            serde_json::from_str(&handbook_chapters_json()).unwrap();
        assert_eq!(chaps.len(), 5);
        for (q, expected_topic) in [
            ("phong thi", "phong-thi-chuan-a50"),
            ("cua hang", "cua-hang-10-danh-muc-520-hieu-ung"),
            ("so tay", "so-tay-cau-sai-flashcard-sm2"),
            ("ngoai tuyen", "che-do-luu-ngoai-tuyen-tu-dong"),
            ("socratic", "goi-y-socratic-3-buoc"),
            ("giao dien", "20-giao-dien-4-co-chu"),
            ("otp", "faq-khac-phuc-su-co"),
            ("pomodro", "hoi-ai-tung-cau-sai-va-pomodoro"),
        ] {
            let res: Vec<serde_json::Value> =
                serde_json::from_str(&handbook_search_json(q)).unwrap();
            assert!(!res.is_empty(), "Expected handbook match for '{}'", q);
            let top3: Vec<&str> = res
                .iter()
                .take(3)
                .filter_map(|r| r["topic"]["id"].as_str())
                .collect();
            assert!(
                top3.contains(&expected_topic),
                "Query '{}' expected '{}' in top3 {:?}",
                q,
                expected_topic,
                top3
            );
        }

        // 7. Local AI helpers
        let norm_ocr = local_ai_normalize_ocr("Cầu 1: H2O + CO2 <= 5", "Hóa học");
        assert!(norm_ocr.starts_with("Câu 1:"));
        assert!(norm_ocr.contains(r"$\mathrm{H_2O}$"));
        assert!(norm_ocr.contains(r"\le "));
        assert_eq!(
            local_ai_suggest_bloom("Tìm tham số m để hàm số đạt cực trị", "MCQ_SINGLE"),
            "HIGH_APPLY"
        );
        let cards: Vec<serde_json::Value> = serde_json::from_str(&local_ai_flashcards_json(
            r#"[{"content":"2+2=?","options":["3","4"],"correct_index":1,"explanation":"Cộng cơ bản"}]"#,
        ))
        .unwrap();
        assert_eq!(cards.len(), 1);
        assert!(cards[0]["back"].as_str().unwrap().contains("B. 4"));

        // 8. Global Ctrl+K Command Palette RBAC & < 800 us benchmark
        let guest_admin: serde_json::Value =
            serde_json::from_str(&cmd_palette_query_json("admin", false, "", 10)).unwrap();
        assert!(!guest_admin["groups"]["navigation"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["id"] == "nav-admin"));

        let admin_res: serde_json::Value =
            serde_json::from_str(&cmd_palette_query_json("admin", true, "ADMIN", 10)).unwrap();
        assert!(admin_res["groups"]["navigation"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["id"] == "nav-admin"));

        // Warm up labs, shop, handbook & nav indices, then benchmark steady-state Ctrl+K
        let _ = cmd_palette_query_json("toan", true, "STUDENT", 6);
        let t_cmd = std::time::Instant::now();
        let cmd_out: serde_json::Value =
            serde_json::from_str(&cmd_palette_query_json("TOAN12", true, "STUDENT", 6)).unwrap();
        let cmd_us = t_cmd.elapsed().as_micros();
        println!("[BENCH] cmd_palette_query_json: {} us", cmd_us);
        assert_eq!(cmd_out["exam_code_shortcut"]["code"], "TOAN12");
        #[cfg(not(debug_assertions))]
        assert!(cmd_us < 800, "Expected cmd_palette_query_json < 800 us, got {} us", cmd_us);
    }

    #[test]
    fn wave2_canvas_svg_audio_lab_studios_and_zero_jargon_audit() {
        // 1. Device tier + Canvas 2D stride-8 buffer check
        let tier: serde_json::Value =
            serde_json::from_str(&detect_device_tier_json(12, 16.0, 2.0, 0, false, 1080.0))
                .unwrap();
        assert_eq!(tier["tier"], "high");
        assert_eq!(tier["maxParticles"], 360);

        canvas_fx_clear();
        canvas_fx_configure(
            r#"{"backgroundId":"anim_theme_tinh_van_xoay","cursorTrailId":"ribbon","clickEffectId":"nova","taskEffectId":"fireworks","intensity":"max","tier_scale":1.0,"width":1280,"height":720}"#,
        );
        canvas_fx_emit_trail(220.0, 240.0, 3.0, 1.5);
        let _ = canvas_fx_step_f32(0.02);
        canvas_fx_emit_trail(260.0, 255.0, 4.0, 1.5);
        canvas_fx_emit_click(640.0, 360.0);
        canvas_fx_trigger_task("phoenix_feathers", 640.0, 300.0);
        canvas_fx_trigger_coin_fly(300.0, 520.0, 1180.0, 42.0, 10);
        let fx_buf = canvas_fx_step_f32(0.016);
        assert_eq!(fx_buf.len() % 8, 0);
        assert_eq!(fx_buf.len(), (1 + fx_buf[0] as usize) * 8);
        assert!(fx_buf.iter().all(|f| f.is_finite()));
        canvas_fx_clear();

        // 2. Vector SVG generators + XSS custom_url escaping
        let ava_xss = svg_render_avatar(
            "ava_p2_ngan_ha_01",
            "frame_p2_laser_xanh_03",
            r#"https://img.example.com/u.png"><script>alert(1)</script>"#,
            64,
            true,
            "w2",
        );
        assert!(ava_xss.starts_with("<svg"));
        assert!(!ava_xss.contains("<script>"));
        assert!(ava_xss.contains("&quot;&gt;&lt;script&gt;"));

        let bdg = svg_render_badge("badge_de_vuong_tri_thuc", 36, "b_w2");
        assert!(bdg.starts_with("<svg") && bdg.contains("badge-grad-b_w2"));

        let ttl: serde_json::Value =
            serde_json::from_str(&svg_resolve_title_style_json("title_p2_ngan_ha_01")).unwrap();
        assert!(ttl["css_vars"]["--efx-title-c1"].is_string());

        let pet: serde_json::Value =
            serde_json::from_str(&svg_render_pet("pet_rong_ngoc_bich", 1400, "encouraging", 96, false, "p_w2"))
                .unwrap();
        assert_eq!(pet["stage"], 4);
        assert!(pet["svg"].as_str().unwrap().starts_with("<svg"));

        // 3. Audio SFX, BGM, Noise Bed & SSRF URI Validator
        let sfx: serde_json::Value =
            serde_json::from_str(&audio_compile_sfx_event_json("sound_phim_co_blue", "levelup", 0.7))
                .unwrap();
        assert_eq!(sfx["tones"].as_array().unwrap().len(), 6);

        let bgm: serde_json::Value =
            serde_json::from_str(&audio_compile_bgm_step_json("bgm_dan_tranh_tinh_tam", 2, 44100))
                .unwrap();
        assert!(bgm["melody_note"].is_object());

        let bed = audio_generate_noise_bed_f32("brown", 512, 44100, 99);
        assert_eq!(bed.len(), 512);
        assert!(bed.iter().all(|x| x.is_finite()));

        for bad_uri in [
            "http://127.0.0.1/a.mp3",
            "https://169.254.169.254/latest",
            "javascript:alert(1)",
        ] {
            let uv: serde_json::Value =
                serde_json::from_str(&audio_validate_uri_json(bad_uri)).unwrap();
            assert_eq!(uv["valid"], false);
        }

        // 4. Lab Studios + Strict Forbidden Technical Jargon Audit across user-facing strings
        let dp_s = lab_cs_dp_steps_json("knapsack", "{}");
        let gr_s = lab_cs_graph_trace_json("dijkstra", 0, 5, "{}");
        let so_s = lab_cs_sort_trace_json("quicksort", "[9, 3, 7, 1]");
        let st_s = lab_cs_segtree_trace_json("[2, 4, 6, 8]", 0, 2, -1, 0);
        let lc_s = lab_cs_logic_circuit_json("full_adder", "{}", 4);
        let hd_s = lab_history_decks_json();
        let hc_s = lab_history_campaign_json("dien_bien_phu", "");
        let ip_s = lab_lang_ipa_catalog_json();
        let f0_v = lab_lang_vn_tone_f0_f32("nga", 150.0, 32);
        assert_eq!(f0_v.len(), 32);
        let ch_s = lab_chem_vsepr_json("C6H6", 1.0, true);
        let bi_s = lab_bio_anatomy_json("heart_circulation", 0.5);
        let cs_s = lab_3d_cross_section_json("pyramid_quad", 0.5, 10.0, 2.0, 3.0);
        let uri_err = audio_validate_uri_json("http://127.0.0.1/test.mp3");

        let combined = [
            dp_s, gr_s, so_s, st_s, lc_s, hd_s, hc_s, ip_s, ch_s, bi_s, cs_s, uri_err,
        ]
        .join("\n");

        for forbidden in [
            "WASM",
            "WebAssembly",
            "Rust",
            "MongoDB",
            "API",
            "Render",
            "IndexedDB",
            "JWT",
            "60FPS",
            "120FPS",
            "FPS",
            "Token",
            "FSRS",
            "SM-2",
            "Azota",
            "CORS",
            "WebSocket",
            "Argon2",
            "Failover",
            "Chế độ Khách",
        ] {
            assert!(
                !combined.contains(forbidden),
                "Wave 2 output must not contain forbidden jargon '{forbidden}'"
            );
        }
    }

    #[test]
    fn wave3_domain_mindmap_and_canvas2d_smoke_and_jargon_audit() {
        let themes: Vec<serde_json::Value> = serde_json::from_str(&theme_catalog_json()).unwrap();
        assert_eq!(themes.len(), 20);

        let rpg: serde_json::Value = serde_json::from_str(&compute_rpg_level_json(10_003_940.0)).unwrap();
        assert_eq!(rpg["level"], 283);
        assert_eq!(format_compact_number_wasm(10_003_940.0), "10M");
        assert_eq!(format_exact_number_vi_wasm(10_003_940.0), "10.003.940");

        let mm_svg = mindmap_export_svg(
            r#"{"id":"r","label":"Hóa hữu cơ","children":[{"id":"a","label":"Este","children":[]}]}"#,
            "[]",
            "Sơ đồ Hóa 12",
        );
        assert!(mm_svg.starts_with("<svg"));

        let scene_phys = lab_phys_interactive_frame_json(r#"{"mode":"circuit","time":0.5}"#);
        let scene_math = lab_math_fn_2d3d_frame_json(r#"{"view_mode":"2d","expr":"x^2-1"}"#);
        let scene_chem = lab_chem_titration_frame_json(r#"{"mode":"titration","v_base":25.0}"#);
        let scene_calc = lab_calculus_frame_json(r#"{"expr":"x^2","method":"simpson","a_bound":0,"b_bound":3}"#);
        let radar = radar_chart_svg_wasm(
            r#"[{"label":"Toán","score":90},{"label":"Lí","score":80},{"label":"Hóa","score":70}]"#,
            280,
            false,
        );
        assert!(!scene_phys.contains("NaN"));
        assert!(!scene_math.contains("NaN"));
        assert!(!scene_chem.contains("NaN"));
        assert!(!scene_calc.contains("NaN"));
        assert!(radar.starts_with("<svg"));
    }

    #[test]
    fn v7_wasm_cursor_trail_vfx_burst_shop_and_fft_smoke() {
        let mut trail = CursorTrailEngine::new(160);
        trail.configure(5, 7, 2, 1.1, 5.2);
        trail.push_pointer(100.0, 100.0, 16.0, false);
        trail.push_pointer(165.0, 128.0, 32.0, false);
        trail.push_pointer(240.0, 140.0, 48.0, false);
        let tbuf = trail.step(0.016);
        assert!(!tbuf.is_empty() && tbuf.len().is_multiple_of(8));

        let mut burst = ParticleBurstEngine::new(280);
        burst.set_viewport(1280.0, 720.0);
        burst.set_graphics_tier(4);
        burst.trigger_upgrade_vortex(1, 7, 68_500, 688);
        burst.trigger_upgrade_burst(7);
        let bbuf = burst.step(0.016);
        assert!(!bbuf.is_empty() && bbuf.len().is_multiple_of(8));

        let cost_json = shop_batch_cost_wasm(r#"{"upgrades":[{"item_id":"x","from_tier":1,"to_tier":7}]}"#);
        let cost: serde_json::Value = serde_json::from_str(&cost_json).unwrap();
        assert_eq!(cost["total_mlc"], 68_500);
        assert_eq!(cost["total_mld"], 688);

        let filter_json = shop_filter_sort_wasm(
            r#"[{"id":"a","name":"Hào Quang Siêu Việt","category":"titles","rarity":"supreme","price_mlc":5000,"price_mld":50,"owned":false,"tier":1}]"#,
            "hao quang sieu viet",
            "{}",
        );
        let filtered: serde_json::Value = serde_json::from_str(&filter_json).unwrap();
        assert_eq!(filtered["total"], 1);
        assert_eq!(filtered["ids"][0], "a");

        let fft = audio_fft_bands_wasm(&[220, 210, 190, 140, 80, 50, 30, 20]);
        assert_eq!(fft.len(), 5);
        assert!(fft[0] > 0.7);
    }
}
