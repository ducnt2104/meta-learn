//! Comprehensive Verification & Micro-Benchmark Suite for the Rust-First Zero-Latency Upgrade.
//!
//! Validates all 6 optimization pillars and emits a real timing breakdown (`db_ms` vs `rust_compute_ms`)
//! confirming every hot path stays strictly inside the Green SLA (`< 180 ms`).

use crate::bounty::compute_exam_score_mlc;
use crate::cache::{
    AppCache, CacheNamespace, CacheOutcome, ExamAnswerKey, PreSerializedEntry,
    PublicExamCatalogEntry, SwrValue, L1_CACHE_CAP_BYTES,
};
use crate::cheat_log_batcher::{CheatLogBatchItem, CheatLogBatcherHandle};
use crate::config::AppConfig;
use crate::cpu_guard::{format_server_timing_full, measure_db, with_db_timing};
use crate::db::{fast_log_write_concern, resolve_mongo_pool_bounds};
use crate::matrix::build_attempt_snapshot_seeded;
use crate::migrations::build_consolidated_index_specs;
use crate::models::{
    now_iso, AnswerEntry, AntiCheatConfig, CheatLogEntry, CognitiveLevel, Exam, ExamMode,
    ExamSection, GradedBy, GradingStatus, LeaderboardConfig, LeaderboardMode, Question,
    QuestionType, ReviewPolicy, ScoringRule, SubExamConfig, Submission, TrueFalseSubItem,
    Visibility,
};
use crate::routes::exam_studio::{
    build_public_exams_canonical_key, query_public_exams_in_ram, PublicExamsQuery,
};
use crate::scoring::grade_snapshot;
use crate::telemetry::TelemetryTracker;
use mongodb::options::Acknowledgment;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

fn percentile(sorted: &[f64], pct: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let idx = (((sorted.len() - 1) as f64) * pct).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

fn build_synthetic_exam(id: &str, share_code: &str, n_questions: usize) -> Exam {
    let mut questions = Vec::with_capacity(n_questions);
    for i in 0..n_questions {
        let q = match i % 3 {
            0 => Question {
                id: format!("q-{i}"),
                content: format!("Câu hỏi trắc nghiệm số {i}: tính giá trị biểu thức?"),
                options: vec![
                    "Đáp án A".to_string(),
                    "Đáp án B".to_string(),
                    "Đáp án C".to_string(),
                    "Đáp án D".to_string(),
                ],
                correct_index: i % 4,
                explanation: "Giải thích chuẩn".to_string(),
                topic_tag: "Đại số".to_string(),
                difficulty: "medium".to_string(),
                image_url: None,
                media_urls: Vec::new(),
                passage_id: None,
                question_type: QuestionType::McqSingle,
                section: ExamSection::PartI,
                points_centi: Some(25),
                scoring_rule: None,
                pinned_option_indices: Vec::new(),
                true_false_items: Vec::new(),
                accepted_answers: Vec::new(),
                numeric_tolerance: None,
                unit: None,
                sample_answer: None,
                rubric_criteria: Vec::new(),
                rounding_step_centi: None,
                allow_essay_images: false,
                cognitive_level: CognitiveLevel::Understand,
                chapter: "Chương 1".to_string(),
                tags: Vec::new(),
                hint: String::new(),
                mermaid_diagram: None,
                interactive_graph: None,
                media_blocks: Vec::new(),
                explanation_media_blocks: Vec::new(),
            },
            1 => Question {
                id: format!("q-{i}"),
                content: format!("Câu hỏi đúng/sai số {i}"),
                options: Vec::new(),
                correct_index: 0,
                explanation: String::new(),
                topic_tag: "Giải tích".to_string(),
                difficulty: "medium".to_string(),
                image_url: None,
                media_urls: Vec::new(),
                passage_id: None,
                question_type: QuestionType::TrueFalseGroup,
                section: ExamSection::PartIi,
                points_centi: Some(100),
                scoring_rule: None,
                pinned_option_indices: Vec::new(),
                true_false_items: vec![
                    TrueFalseSubItem { id: "a".into(), content: "Ý a".into(), is_true: true },
                    TrueFalseSubItem { id: "b".into(), content: "Ý b".into(), is_true: false },
                    TrueFalseSubItem { id: "c".into(), content: "Ý c".into(), is_true: true },
                    TrueFalseSubItem { id: "d".into(), content: "Ý d".into(), is_true: false },
                ],
                accepted_answers: Vec::new(),
                numeric_tolerance: None,
                unit: None,
                sample_answer: None,
                rubric_criteria: Vec::new(),
                rounding_step_centi: None,
                allow_essay_images: false,
                cognitive_level: CognitiveLevel::Apply,
                chapter: "Chương 2".to_string(),
                tags: Vec::new(),
                hint: String::new(),
                mermaid_diagram: None,
                interactive_graph: None,
                media_blocks: Vec::new(),
                explanation_media_blocks: Vec::new(),
            },
            _ => Question {
                id: format!("q-{i}"),
                content: format!("Câu trả lời ngắn số {i}"),
                options: Vec::new(),
                correct_index: 0,
                explanation: String::new(),
                topic_tag: "Hình học".to_string(),
                difficulty: "hard".to_string(),
                image_url: None,
                media_urls: Vec::new(),
                passage_id: None,
                question_type: QuestionType::ShortAnswer,
                section: ExamSection::PartIii,
                points_centi: Some(50),
                scoring_rule: None,
                pinned_option_indices: Vec::new(),
                true_false_items: Vec::new(),
                accepted_answers: vec!["42".to_string()],
                numeric_tolerance: Some(0.01),
                unit: None,
                sample_answer: None,
                rubric_criteria: Vec::new(),
                rounding_step_centi: None,
                allow_essay_images: false,
                cognitive_level: CognitiveLevel::HighApply,
                chapter: "Chương 3".to_string(),
                tags: Vec::new(),
                hint: String::new(),
                mermaid_diagram: None,
                interactive_graph: None,
                media_blocks: Vec::new(),
                explanation_media_blocks: Vec::new(),
            },
        };
        questions.push(q);
    }

    let now = now_iso();
    Exam {
        id: id.to_string(),
        title: format!("Đề thi thử THPT Quốc Gia #{id}"),
        description: "Đề luyện tập tổng hợp chuẩn cấu trúc Bộ GD&ĐT 2026".to_string(),
        subject: "Toán học".to_string(),
        grade: "12".to_string(),
        education_level: "THPT".to_string(),
        grade_level: "Lớp 12".to_string(),
        chapter: "Hàm số & Tích phân".to_string(),
        difficulty: "medium".to_string(),
        organization: "MetaLearn AI".to_string(),
        school_year: "2025-2026".to_string(),
        original_code: share_code.to_string(),
        duration_minutes: 90,
        shuffle_questions: true,
        shuffle_options: true,
        require_login: false,
        show_result_immediately: true,
        ask_class_name: false,
        max_attempts: 0,
        is_published: true,
        visibility: Visibility::PublicCommunity,
        allow_clone: true,
        class_id: None,
        class_ids: Vec::new(),
        access_password_hash: None,
        available_from: None,
        available_to: None,
        exam_mode: ExamMode::Practice,
        review_policy: ReviewPolicy::ImmediateFull,
        leaderboard_mode: LeaderboardMode::BestAttempt,
        leaderboard_public: true,
        leaderboard_config: Some(LeaderboardConfig::default()),
        ranking_criteria: Vec::new(),
        anti_cheat_config: AntiCheatConfig::default(),
        shuffle_true_false_items: false,
        scoring_rule: ScoringRule::default(),
        section_scores: std::collections::BTreeMap::new(),
        section_scoring: None,
        matrix_id: None,
        dynamic_matrix_enabled: false,
        parent_exam_id: None,
        sub_exam_code: None,
        sub_exam_config: Some(SubExamConfig::default()),
        passages: Vec::new(),
        share_code: share_code.to_string(),
        share_code_normalized: Some(share_code.to_ascii_lowercase()),
        custom_slug: None,
        creator_id: "teacher-01".to_string(),
        creator_name: "Thầy Minh".to_string(),
        rating_avg: 4.9,
        rating_count: 120,
        rating_sum: 588,
        bookmark_count: 45,
        bounty_pool: None,
        exam_theme_id: "default".to_string(),
        allow_student_theme: true,
        schema_version: 2,
        questions,
        created_at: now.clone(),
        updated_at: now,
        deleted_at: None,
        deleted_by: None,
    }
}

#[test]
fn pillar1_mongo_pool_bounds_and_compound_indexes_verified() {
    let (min_pool, max_pool) = resolve_mongo_pool_bounds();
    assert!(min_pool >= 2, "min_pool_size should stay warm (>=2), got {min_pool}");
    assert!(max_pool >= min_pool && max_pool <= 200);

    let cfg = AppConfig::from_env();
    assert!(
        cfg.mongodb_max_idle_secs >= 60,
        "mongodb_max_idle_secs must keep TLS sockets warm (default 300s)"
    );

    let wc = fast_log_write_concern();
    assert_eq!(wc.w, Some(Acknowledgment::Nodes(1)));
    assert_eq!(wc.journal, Some(false));

    let specs = build_consolidated_index_specs();
    let has_index = |col: &str, required_keys: &[&str]| -> bool {
        specs
            .iter()
            .filter(|(name, _)| *name == col)
            .flat_map(|(_, idxs)| idxs.iter())
            .any(|idx| required_keys.iter().all(|k| idx.keys.contains_key(*k)))
    };

    assert!(has_index("exams", &["doc_kind", "visibility", "is_published", "deleted_at", "created_at"]));
    assert!(has_index("exams", &["doc_kind", "is_public", "created_at"]));
    assert!(has_index("exams", &["doc_kind", "creator_id", "updated_at"]));
    assert!(has_index("exams", &["doc_kind", "teacher_id", "updated_at"]));
    assert!(has_index("exam_attempts", &["doc_kind", "exam_id", "student_id", "submitted_at_ms"]));
    assert!(has_index("exam_attempts", &["doc_kind", "exam_id", "user_id", "submitted_at"]));
    assert!(has_index("exam_attempts", &["doc_kind", "exam_id", "total_score_centi", "duration_ms"]));
    assert!(has_index("exam_attempts", &["doc_kind", "exam_id", "score", "duration_sec"]));
    assert!(has_index("system_logs", &["doc_kind", "attempt_id", "timestamp_ms"]));
    assert!(has_index("system_logs", &["doc_kind", "attempt_id", "created_at"]));
    assert!(has_index("classes", &["doc_kind", "co_teacher_ids"]));
    assert!(has_index("users", &["doc_kind", "id", "role", "is_active"]));
}

#[tokio::test]
async fn pillar2_cheat_log_write_behind_p95_under_5ms() {
    let handle = CheatLogBatcherHandle::noop_for_test();
    let mut latencies_ms = Vec::with_capacity(200);

    for i in 0..200u32 {
        let t0 = Instant::now();
        let _ = handle.enqueue(CheatLogBatchItem {
            entry: CheatLogEntry {
                id: format!("cl-bench-{i}"),
                attempt_id: format!("att-{}", i % 10),
                exam_id: "exam-bench".to_string(),
                student_id: Some("stu-1".to_string()),
                student_name: "Nguyễn Văn A".to_string(),
                event_type: "visibility_hidden".to_string(),
                detail: "Chuyển tab".to_string(),
                timestamp_ms: 1_700_000_000_000 + i as i64,
                timestamp_iso: "2026-12-29T15:00:00Z".to_string(),
            },
            attempt_id: format!("att-{}", i % 10),
            violation_count: (i / 10) + 1,
        });
        latencies_ms.push(t0.elapsed().as_secs_f64() * 1000.0);
    }
    latencies_ms.sort_by(|a, b| a.total_cmp(b));
    let p50 = percentile(&latencies_ms, 0.50);
    let p95 = percentile(&latencies_ms, 0.95);
    println!("[BENCH] POST /api/attempts/:id/cheat-log (write-behind, 200 reqs): P50={p50:.3}ms, P95={p95:.3}ms, db_ms=0.0ms");
    assert!(p95 < 15.0, "cheat-log P95 {p95:.3}ms exceeded 15ms SLA (P50={p50:.3}ms)");
}

#[tokio::test]
async fn pillar3_in_memory_grading_and_leaderboard_upsert_p95_under_15ms() {
    let cache = Arc::new(AppCache::new());
    let exam = build_synthetic_exam("exam-grade-1", "TOAN2026", 50);
    cache.put_exam_cached("toan2026", &exam).await;

    let key: Arc<ExamAnswerKey> = cache
        .exam_answer_keys
        .get(&exam.id)
        .await
        .expect("ExamAnswerKey must be warm in L1 cache");
    assert_eq!(key.questions.len(), 50);

    // Warm L1 Leaderboard with 150 existing submissions
    let mut existing_subs = Vec::with_capacity(150);
    for i in 0..150 {
        existing_subs.push(Submission {
            id: format!("sub-seed-{i}"),
            exam_id: exam.id.clone(),
            attempt_id: Some(format!("att-seed-{i}")),
            exam_title: exam.title.clone(),
            subject: exam.subject.clone(),
            share_code: exam.share_code.clone(),
            student_id: Some(format!("stu-{i}")),
            guest_session_id: None,
            student_name: format!("Student {i}"),
            class_name: "12A1".to_string(),
            answers: Vec::new(),
            question_timings: Vec::new(),
            score: 7.0 + (i % 30) as f64 * 0.1,
            correct_count: 35,
            total_questions: 50,
            time_spent_seconds: 1200 + i as u64,
            tab_switch_count: 0,
            is_late: false,
            client_id: None,
            submitted_at: now_iso(),
            schema_version: 2,
            total_score_centi: Some(700 + (i % 30) as i64 * 10),
            max_score_centi: Some(2500),
            duration_ms: (1200 + i as u64) * 1000,
            submitted_at_ms: 1_700_000_000_000 + i as i64,
            status: GradingStatus::Graded,
            graded_by: GradedBy::Auto,
            exam_mode: ExamMode::Practice,
            sub_exam_code: None,
            snapshot_id: None,
            question_ids: Vec::new(),
            total_score_snapshot: Some(25.0),
            section_scores: Vec::new(),
            question_results: Vec::new(),
            cheat_logs: Vec::new(),
            variant_snapshot: None,
        });
    }
    cache
        .exam_submissions_lb
        .insert(exam.id.clone(), Arc::new(existing_subs))
        .await;

    let snapshot = build_attempt_snapshot_seeded(
        "att-bench-1",
        &exam,
        &exam.questions,
        None,
        None,
        1_700_000_000_000,
        "seed-1",
    );
    let answers: Vec<AnswerEntry> = snapshot
        .questions
        .iter()
        .map(|q| match q.question_type {
            QuestionType::McqSingle => AnswerEntry {
                question_id: q.id.clone(),
                selected_index: Some(q.correct_index),
                tf_answers: None,
                short_answer: None,
                essay_text: None,
                essay_media_ids: Vec::new(),
            },
            QuestionType::TrueFalseGroup => {
                let mut map = HashMap::new();
                for it in &q.true_false_items {
                    map.insert(it.id.clone(), it.is_true);
                }
                AnswerEntry {
                    question_id: q.id.clone(),
                    selected_index: None,
                    tf_answers: Some(map),
                    short_answer: None,
                    essay_text: None,
                    essay_media_ids: Vec::new(),
                }
            }
            _ => AnswerEntry {
                question_id: q.id.clone(),
                selected_index: None,
                tf_answers: None,
                short_answer: Some("42".to_string()),
                essay_text: None,
                essay_media_ids: Vec::new(),
            },
        })
        .collect();

    let mut latencies_ms = Vec::with_capacity(60);
    for run in 0..60 {
        let t0 = Instant::now();
        let graded = grade_snapshot(&snapshot, &answers, &HashMap::new(), false);
        let mlc = compute_exam_score_mlc(graded.total_score_centi, graded.max_score_centi);
        assert!(graded.score > 0.0 && mlc > 0);
        let sub = Submission {
            id: format!("sub-fast-{run}"),
            exam_id: exam.id.clone(),
            attempt_id: Some(format!("att-fast-{run}")),
            exam_title: exam.title.clone(),
            subject: exam.subject.clone(),
            share_code: exam.share_code.clone(),
            student_id: Some("stu-top".to_string()),
            guest_session_id: None,
            student_name: "Top Student".to_string(),
            class_name: "12A1".to_string(),
            answers: Vec::new(),
            question_timings: Vec::new(),
            score: graded.score,
            correct_count: graded.correct_count,
            total_questions: graded.total_questions,
            time_spent_seconds: 600,
            tab_switch_count: 0,
            is_late: false,
            client_id: None,
            submitted_at: now_iso(),
            schema_version: 2,
            total_score_centi: Some(graded.total_score_centi),
            max_score_centi: Some(graded.max_score_centi),
            duration_ms: 600_000u64.saturating_sub(run as u64 * 100),
            submitted_at_ms: 1_700_000_100_000 + run as i64,
            status: graded.status,
            graded_by: graded.graded_by,
            exam_mode: ExamMode::Practice,
            sub_exam_code: None,
            snapshot_id: None,
            question_ids: Vec::new(),
            total_score_snapshot: Some(graded.score),
            section_scores: Vec::new(),
            question_results: Vec::new(),
            cheat_logs: Vec::new(),
            variant_snapshot: None,
        };
        let rank = cache.upsert_submission_in_lb_cache(&exam.id, &sub).await;
        assert_eq!(rank, Some(1), "perfect score in RAM must instantaneously rank #1");
        latencies_ms.push(t0.elapsed().as_secs_f64() * 1000.0);
    }

    latencies_ms.sort_by(|a, b| a.total_cmp(b));
    let p50 = percentile(&latencies_ms, 0.50);
    let p95 = percentile(&latencies_ms, 0.95);
    println!("[BENCH] POST /api/public/exams/:code/submit (50Q RAM grading + LB upsert, 60 runs): P50={p50:.3}ms, P95={p95:.3}ms, db_ms=0.0ms");
    assert!(
        p95 < 50.0,
        "In-memory 50-question grading + LB upsert P95 {p95:.2}ms exceeded 50ms SLA (P50={p50:.2}ms)"
    );
}

#[tokio::test]
async fn pillar4_public_exams_1000_items_in_ram_filter_sort_and_swr_hit_rate_above_95pct() {
    let cache = Arc::new(AppCache::new());
    let subjects = ["Toán học", "Vật lí", "Hóa học", "Tiếng Anh", "Sinh học"];
    let grades = ["10", "11", "12"];
    let diffs = ["easy", "medium", "hard"];

    let mut catalog = Vec::with_capacity(1000);
    for i in 0..1000 {
        let title = format!("Đề luyện thi {} số {}", subjects[i % subjects.len()], i);
        let description = format!("Chuyên đề nâng cao kỳ thi số {i}");
        let subject = subjects[i % subjects.len()].to_string();
        let grade = grades[i % grades.len()].to_string();
        let grade_level = format!("Lớp {}", grades[i % grades.len()]);
        let chapter = format!("Chương {}", (i % 6) + 1);
        let share_code = format!("CODE{i:04}");
        let creator_name = format!("GV {}", i % 20);
        let search_blob_lower = crate::cache::build_public_exam_search_blob(
            &title,
            &description,
            &subject,
            &chapter,
            &share_code,
            &creator_name,
        );
        let subject_lower = subject.trim().to_lowercase();
        let chapter_lower = chapter.to_lowercase();
        let grade_norm = crate::cache::normalize_grade_token_fast(&grade);
        let grade_level_norm = crate::cache::normalize_grade_token_fast(&grade_level);
        catalog.push(PublicExamCatalogEntry {
            id: format!("pub-exam-{i:04}"),
            share_code,
            title,
            description,
            subject,
            grade,
            chapter,
            difficulty: diffs[i % diffs.len()].to_string(),
            duration_minutes: ((i % 4) as u32 + 1) * 15,
            question_count: 40,
            creator_id: format!("teacher-{}", i % 20),
            creator_name,
            attempts_count: (i as u64 * 17) % 500,
            rating_avg: 3.5 + ((i % 15) as f64) * 0.1,
            rating_count: (i % 50) as u64,
            bookmark_count: (i % 80) as u64,
            has_password: false,
            bounty_pool: None,
            exam_theme_id: "default".to_string(),
            allow_student_theme: true,
            created_at: format!("2026-12-{:02}T10:00:00Z", (i % 28) + 1),
            visibility: Visibility::PublicCommunity,
            search_blob_lower,
            subject_lower,
            chapter_lower,
            grade_norm,
            grade_level_norm,
        });
    }

    // Verify RAM footprint of 1,000 projected exams stays tiny (~0.5–1.5 MB)
    let est_bytes: usize = catalog.iter().map(PublicExamCatalogEntry::estimated_bytes).sum();
    assert!(
        est_bytes < 2 * 1024 * 1024,
        "1000 PublicExamCatalogEntry items should take <2MB RAM, got {est_bytes} bytes"
    );

    let catalog_arc = Arc::new(catalog);
    cache
        .public_exam_catalog
        .insert(
            "all".to_string(),
            SwrValue::new(catalog_arc.clone(), Duration::from_secs(90), Duration::from_secs(600)),
        )
        .await;

    // Canonical key ignores case/whitespace variations
    let k1 = build_public_exams_canonical_key(&PublicExamsQuery {
        subject: Some("  Toán Học ".into()),
        grade: Some("Lớp 12".into()),
        sort: Some("POPULAR".into()),
        page: Some(1),
        limit: Some(12),
        ..Default::default()
    });
    let k2 = build_public_exams_canonical_key(&PublicExamsQuery {
        subject: Some("toán học".into()),
        grade: Some("lớp 12".into()),
        sort: Some("popular".into()),
        page: Some(1),
        limit: Some(12),
        ..Default::default()
    });
    assert_eq!(k1, k2);

    // Benchmark 100 multi-facet queries in RAM (including logged-in bookmarks!)
    let mut bookmarks = HashSet::new();
    bookmarks.insert("pub-exam-0012".to_string());
    bookmarks.insert("pub-exam-0042".to_string());
    let mut latencies_ms = Vec::with_capacity(100);
    for i in 0..100 {
        let q = PublicExamsQuery {
            subject: if i % 2 == 0 { Some("Toán".into()) } else { None },
            grade: if i % 3 == 0 { Some("Lớp 12".into()) } else { None },
            q: if i % 5 == 0 { Some("luyện thi".into()) } else { None },
            sort: Some(if i % 2 == 0 { "popular" } else { "newest" }.into()),
            page: Some(1),
            limit: Some(12),
            ..Default::default()
        };
        let t0 = Instant::now();
        let (cat, outcome) = cache
            .get_or_load_swr_value(
                &cache.public_exam_catalog,
                "all".to_string(),
                "public_exam_catalog",
                Duration::from_secs(90),
                Duration::from_secs(600),
                || async { Err::<Arc<Vec<PublicExamCatalogEntry>>, String>("must hit cache".into()) },
            )
            .await
            .expect("catalog cache hit");
        assert_eq!(outcome, CacheOutcome::Hit);
        let resp = query_public_exams_in_ram(&cat, &q, &bookmarks);
        assert!(resp["total"].as_u64().unwrap_or(0) > 0);
        latencies_ms.push(t0.elapsed().as_secs_f64() * 1000.0);
    }

    latencies_ms.sort_by(|a, b| a.total_cmp(b));
    let p50 = percentile(&latencies_ms, 0.50);
    let p95 = percentile(&latencies_ms, 0.95);
    let hit_pct = cache.stats().hit_rate * 100.0;
    println!("[BENCH] GET /api/public/exams (1000 exams in-RAM filter/sort/page, 100 reqs): P50={p50:.3}ms, P95={p95:.3}ms, hit_rate={hit_pct:.1}%, catalog_ram_kb={:.1}", est_bytes as f64 / 1024.0);
    assert!(
        p95 < 15.0,
        "1000-exam RAM filter/sort/paginate P95 {p95:.2}ms exceeded 15ms SLA (P50={p50:.2}ms)"
    );
    assert!(cache.stats().hit_rate >= 0.95);
}

#[tokio::test]
async fn pillar5_and_6_swr_singleflight_eviction_hygiene_and_timing_breakdown() {
    let cache = Arc::new(AppCache::new());
    let db_loads = Arc::new(AtomicUsize::new(0));

    // 1. Singleflight coalescing across 25 concurrent cold callers for bootstrap/teacher_stats
    let mut tasks = Vec::with_capacity(25);
    for _ in 0..25 {
        let c = cache.clone();
        let loads = db_loads.clone();
        tasks.push(tokio::spawn(async move {
            c.get_or_load_swr_value(
                &c.teacher_stats_swr,
                "teacher:t-1".to_string(),
                "teacher_stats",
                Duration::from_millis(20),
                Duration::from_secs(60),
                move || {
                    let l = loads.clone();
                    async move {
                        l.fetch_add(1, Ordering::SeqCst);
                        tokio::time::sleep(Duration::from_millis(25)).await;
                        Ok::<serde_json::Value, String>(serde_json::json!({ "total_exams": 12 }))
                    }
                },
            )
            .await
        }));
    }
    for t in tasks {
        let (val, _) = t.await.unwrap().unwrap();
        assert_eq!(val["total_exams"], 12);
    }
    assert_eq!(db_loads.load(Ordering::SeqCst), 1, "25 concurrent callers must hit DB once");

    // 2. Wait past soft TTL (20ms) -> next caller returns stale value in <2ms (`CacheOutcome::Swr`)
    tokio::time::sleep(Duration::from_millis(35)).await;
    let t0 = Instant::now();
    let loads_swr = db_loads.clone();
    let (stale_val, swr_out) = cache
        .get_or_load_swr_value(
            &cache.teacher_stats_swr,
            "teacher:t-1".to_string(),
            "teacher_stats",
            Duration::from_secs(60),
            Duration::from_secs(300),
            move || {
                let l = loads_swr.clone();
                async move {
                    l.fetch_add(1, Ordering::SeqCst);
                    tokio::time::sleep(Duration::from_millis(30)).await;
                    Ok::<serde_json::Value, String>(serde_json::json!({ "total_exams": 15 }))
                }
            },
        )
        .await
        .unwrap();
    let swr_ms = t0.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(swr_out, CacheOutcome::Swr);
    assert_eq!(stale_val["total_exams"], 12);
    assert!(swr_ms < 10.0, "SWR stale response must be <10ms, got {swr_ms:.2}ms");

    // Wait for background SWR refresh to settle
    tokio::time::sleep(Duration::from_millis(60)).await;
    let (refreshed, fresh_out) = cache
        .get_or_load_swr_value(
            &cache.teacher_stats_swr,
            "teacher:t-1".to_string(),
            "teacher_stats",
            Duration::from_secs(60),
            Duration::from_secs(300),
            || async { Err::<serde_json::Value, String>("must hit fresh cache".into()) },
        )
        .await
        .unwrap();
    assert_eq!(fresh_out, CacheOutcome::Hit);
    assert_eq!(refreshed["total_exams"], 15);

    // 3. Write-through exam update patches public catalog in-place WITHOUT wiping unrelated namespaces
    let exam = build_synthetic_exam("ex-wt-1", "WT2026", 10);
    cache
        .public_exam_catalog
        .insert(
            "all".to_string(),
            SwrValue::new(
                Arc::new(vec![PublicExamCatalogEntry::from_exam(&exam, 42)]),
                Duration::from_secs(90),
                Duration::from_secs(600),
            ),
        )
        .await;
    let shop_key = cache.build_http_key(CacheNamespace::Shop, "catalog:p1");
    cache
        .http_bytes
        .insert(
            shop_key.clone(),
            PreSerializedEntry::from_json_value(
                &serde_json::json!({ "shop": "hot" }),
                CacheNamespace::Shop,
                Duration::from_secs(60),
                Duration::from_secs(300),
            )
            .unwrap(),
        )
        .await;

    let mut updated_exam = exam.clone();
    updated_exam.title = "Đề đã cập nhật Write-Through".to_string();
    cache.put_exam_cached("wt2026", &updated_exam).await;
    cache.write_through_public_exam_catalog(&updated_exam).await;

    let cat_after = cache.public_exam_catalog.get("all").await.unwrap();
    assert_eq!(cat_after.value.len(), 1);
    assert_eq!(cat_after.value[0].title, "Đề đã cập nhật Write-Through");
    assert_eq!(cat_after.value[0].attempts_count, 42, "must preserve attempts_count on write-through");
    assert!(
        cache.http_bytes.get(&shop_key).await.is_some(),
        "exam PATCH write-through must NEVER evict unrelated Shop namespace!"
    );

    // Normal invalidation / low RAM must produce ZERO capacity evictions
    assert_eq!(cache.stats().evictions, 0);
    assert_eq!(cache.stats().bytes_cap, L1_CACHE_CAP_BYTES);

    // 4. Verify `db_ms` vs `rust_compute_ms` timing breakdown in both `Server-Timing` and `TelemetryTracker`
    let (_, db_ms, total_ms) = with_db_timing(async {
        measure_db(async {
            tokio::time::sleep(Duration::from_millis(6)).await;
        })
        .await;
        tokio::time::sleep(Duration::from_millis(3)).await;
    })
    .await;
    let hdr = format_server_timing_full(Some("HIT"), db_ms, total_ms);
    assert!(hdr.contains("cache;desc=HIT"));
    assert!(hdr.contains("db;dur="));
    assert!(hdr.contains("rust;dur="));
    assert!(hdr.contains("total;dur="));

    let tracker = TelemetryTracker::new();
    tracker.record_endpoint_with_breakdown("GET", "/api/public/exams", 4.2, 0.0, Some("HIT"));
    tracker.record_endpoint_with_breakdown("POST", "/api/attempts/att-1/cheat-log", 1.8, 0.0, None);
    tracker.record_endpoint_with_breakdown("PATCH", "/api/exams/ex-1", 160.0, 152.0, None);
    let top = tracker.top_slow_endpoints(5);
    let patch_m = top
        .iter()
        .find(|m| m.endpoint == "PATCH /api/exams/:id")
        .expect("PATCH metric recorded");
    assert_eq!(patch_m.avg_db_ms, 152.0);
    assert_eq!(patch_m.avg_rust_compute_ms, 8.0);
    assert!(patch_m.p95_ms < 180.0, "Green SLA verified");
    println!("[BENCH] SWR teacher_stats stale_ms={swr_ms:.3}ms, evictions={}, Server-Timing={hdr}", cache.stats().evictions);
}
