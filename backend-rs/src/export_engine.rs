//! Server-Side Printable Exam Variants, 7-Bin Gradebook Statistical Engine & Formula-Safe CSV/HTML Exporter.
//!
//! Architectural Guarantees:
//! - Deterministic multi-code shuffling (`1..=12` variants, e.g. `101..112`) seeded via BLAKE3 (`Blake3Rng`),
//!   strictly preserving GDPT 2018 section ordering (`PART_I` -> `PART_II` -> `PART_III` -> `PART_IV`),
//!   contiguous reading comprehension passages (`passage_id`), and positional pinned options
//!   (`"Tất cả đều đúng"`, `"Cả A, B, C"`, `"Không có đáp án nào"`, explicit `pinned_option_indices`).
//! - Print-ready monochrome A4 HTML (`@page { size: A4 }`, `@media print`, page breaks per exam code,
//!   adaptive 1/2/4-column MCQ option grid, 4-statement Đúng/Sai table for Part II, 4-box OMR grid for Part III,
//!   ruled essay area for Part IV, optional bubble answer sheet, and `BẢNG ĐÁP ÁN TỔNG HỢP` Master Answer Key).
//! - Zero-XSS HTML & attribute escaping (`&`, `<`, `>`, `"`, `'`) across every user/teacher string.
//! - Exact 7-bin Vietnamese gradebook statistics (`0–2`, `2–4`, `4–5`, `5–6.5`, `6.5–8`, `8–9`, `9–10`)
//!   with finite-safe `min`, `max`, `average`, `median`, `std_dev`, `p25`, `p75`, `pass_count`, `excellent_count`.
//! - RFC 4180 + UTF-8 BOM (`\u{FEFF}`) CSV exporter with `sanitize_spreadsheet_cell` neutralizing formula
//!   injection (`=`, `+`, `-`, `@`, `\t`, `\r`) for safe opening in Microsoft Excel, LibreOffice, and Google Sheets.

use crate::matching::normalize_vn;
use crate::matrix::Blake3Rng;
use crate::models::{
    Exam, ExamSection, Question, QuestionType, ReadingPassage, Submission, TrueFalseSubItem,
};
use crate::scoring::centi_to_points;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};

/// Minimum variant count allowed for printable exam generation.
pub const MIN_PRINT_VARIANTS: usize = 1;
/// Maximum variant count allowed per request to bound RAM well under Render's 256MB budget.
pub const MAX_PRINT_VARIANTS: usize = 12;
/// Default variant count when unspecified (`101..104`).
pub const DEFAULT_PRINT_VARIANTS: usize = 4;
/// Default starting 3-digit exam code.
pub const DEFAULT_START_CODE: u32 = 101;

// =========================================================================
// 1. STRICT ZERO-XSS HTML & ATTRIBUTE ESCAPING
// =========================================================================

/// Escapes all 5 HTML-sensitive characters (`&`, `<`, `>`, `"`, `'`) and strips NUL control bytes.
/// Guarantees zero XSS execution when interpolated into HTML element bodies or quoted attributes.
pub fn escape_html(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len().saturating_add(16));
    for ch in raw.chars() {
        match ch {
            '\0' => {}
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

/// Escapes multiline plain text into HTML while converting `\n` into `<br>` line breaks safely.
pub fn escape_html_multiline(raw: &str) -> String {
    let normalized = raw.replace("\r\n", "\n").replace('\r', "\n");
    let mut out = String::with_capacity(normalized.len().saturating_add(24));
    for (idx, line) in normalized.split('\n').enumerate() {
        if idx > 0 {
            out.push_str("<br>");
        }
        out.push_str(&escape_html(line));
    }
    out
}

/// Sanitizes a filename slug for `Content-Disposition` headers (ASCII alphanumeric + hyphen only).
pub fn sanitize_download_slug(raw: &str, fallback: &str) -> String {
    let norm = normalize_vn(raw);
    let mut slug = String::with_capacity(norm.len().min(64));
    let mut prev_dash = false;
    for ch in norm.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch);
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
        if slug.len() >= 56 {
            break;
        }
    }
    let trimmed = slug.trim_matches('-');
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.to_string()
    }
}

// =========================================================================
// 2. PINNED OPTION DETECTION & DETERMINISTIC BLAKE3 VARIANT SHUFFLER
// =========================================================================

/// Detects Vietnamese & English positional composite options that MUST remain anchored at their
/// original slot index (`A`/`B`/`C`/`D`) during option shuffling:
/// e.g. `"Tất cả đều đúng"`, `"Tất cả các đáp án trên"`, `"Cả A, B, C"`, `"Cả A và B"`,
/// `"Không có đáp án nào đúng"`, `"Phương án khác"`, `"All of the above"`, `"None of the above"`.
pub fn is_pinned_option_text(text: &str) -> bool {
    let norm = normalize_vn(text);
    if norm.is_empty() {
        return false;
    }
    const PINNED_PATTERNS: &[&str] = &[
        "tat ca cac dap an",
        "tat ca cac phuong an",
        "tat ca dap an",
        "tat ca phuong an",
        "tat ca deu dung",
        "tat ca deu sai",
        "tat ca cac y tren",
        "tat ca y tren",
        "ca a va b",
        "ca a va c",
        "ca b va c",
        "ca a b va c",
        "ca a b c",
        "ca a b",
        "ca b c",
        "ca 2 dap an",
        "ca 3 dap an",
        "ca hai dap an",
        "ca hai phuong an",
        "ca ba dap an",
        "ca ba phuong an",
        "khong co dap an nao",
        "khong co phuong an nao",
        "khong dap an nao",
        "dap an khac",
        "phuong an khac",
        " y kien khac",
        "all of the above",
        "none of the above",
        "both a and b",
        "both b and c",
        "all answers are correct",
    ];
    if PINNED_PATTERNS.iter().any(|pat| norm.contains(pat)) {
        return true;
    }
    // Also detect compact patterns like "Cả A, B" or "A và B đều đúng" or "A, B, C đều đúng"
    let padded = format!(" {norm} ");
    (padded.contains(" a ") && padded.contains(" b ") && (padded.contains("deu dung") || padded.contains("deu sai")))
        || (padded.starts_with(" ca ")
            && (padded.contains(" a ") || padded.contains(" b ") || padded.contains(" c ")))
}

/// Deterministically permutes MCQ options using `Blake3Rng` while keeping explicit & auto-detected
/// pinned indices anchored in place. Returns `display_slot -> original_option_index`.
pub fn permute_options_deterministic(
    options: &[String],
    explicit_pins: &[usize],
    shuffle_enabled: bool,
    rng: &mut Blake3Rng,
) -> Vec<usize> {
    let n = options.len();
    let mut order: Vec<usize> = (0..n).collect();
    if !shuffle_enabled || n <= 1 {
        return order;
    }

    let mut pinned: HashSet<usize> = explicit_pins.iter().copied().filter(|&i| i < n).collect();
    for (idx, opt_text) in options.iter().enumerate() {
        if is_pinned_option_text(opt_text) {
            pinned.insert(idx);
        }
    }

    let mut movable_slots: Vec<usize> = Vec::with_capacity(n);
    let mut movable_values: Vec<usize> = Vec::with_capacity(n);
    for idx in 0..n {
        if !pinned.contains(&idx) {
            movable_slots.push(idx);
            movable_values.push(idx);
        }
    }

    if movable_values.len() > 1 {
        rng.shuffle(&mut movable_values);
        for (slot, orig_idx) in movable_slots.into_iter().zip(movable_values.into_iter()) {
            order[slot] = orig_idx;
        }
    }
    order
}

/// Configuration options for generating printable A4 exam HTML & structured variant bundles.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrintableVariantsOptions {
    /// Number of variants to generate (`1..=12`, default `4`).
    pub variant_count: usize,
    /// Starting exam code (`1..=9988`, default `101` -> `101, 102, 103, 104`).
    pub start_code: u32,
    /// Whether to append the Master Cross-Code Answer Key (`BẢNG ĐÁP ÁN TỔNG HỢP`) at the end.
    pub include_answer_key: bool,
    /// Whether to include a compact student answer grid / OMR box at the top of each variant.
    pub include_answer_sheet: bool,
    /// Whether to print essay rubric guidelines under Part IV essay questions.
    pub include_essay_rubric: bool,
    /// Number of dotted writing lines per essay point (default `5`, clamped `3..=16`).
    pub essay_lines_per_point: usize,
    /// Optional custom salt/seed suffix if teacher wants a reproducible alternate batch.
    pub custom_seed_salt: Option<String>,
}

impl Default for PrintableVariantsOptions {
    fn default() -> Self {
        Self {
            variant_count: DEFAULT_PRINT_VARIANTS,
            start_code: DEFAULT_START_CODE,
            include_answer_key: true,
            include_answer_sheet: false,
            include_essay_rubric: false,
            essay_lines_per_point: 5,
            custom_seed_salt: None,
        }
    }
}

impl PrintableVariantsOptions {
    pub fn normalized(&self) -> Self {
        Self {
            variant_count: self
                .variant_count
                .clamp(MIN_PRINT_VARIANTS, MAX_PRINT_VARIANTS),
            start_code: self.start_code.clamp(1, 9988),
            include_answer_key: self.include_answer_key,
            include_answer_sheet: self.include_answer_sheet,
            include_essay_rubric: self.include_essay_rubric,
            essay_lines_per_point: self.essay_lines_per_point.clamp(3, 16),
            custom_seed_salt: self
                .custom_seed_salt
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(64).collect()),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PrintableAnswerEntry {
    pub question_number: usize,
    pub part_number: usize,
    pub question_id: String,
    pub section: ExamSection,
    pub question_type: QuestionType,
    pub answer_display: String,
    pub points_display: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrintableVariantPaper {
    pub code: String,
    pub seed_hex: String,
    /// Maps `display_index -> original_question_index` in `exam.questions`.
    pub question_order: Vec<usize>,
    pub questions: Vec<Question>,
    pub passages: Vec<ReadingPassage>,
    pub answer_key: Vec<PrintableAnswerEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PrintableMasterKeyRow {
    pub question_number: usize,
    pub section_code: String,
    pub section_label_vi: String,
    pub question_type_label_vi: String,
    pub answers_by_code: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrintableVariantsBundle {
    pub exam_id: String,
    pub title: String,
    pub variant_count: usize,
    pub codes: Vec<String>,
    pub variants: Vec<PrintableVariantPaper>,
    pub master_answer_key: Vec<PrintableMasterKeyRow>,
}

fn section_short_code(sec: ExamSection) -> &'static str {
    match sec {
        ExamSection::PartI => "PART_I",
        ExamSection::PartIi => "PART_II",
        ExamSection::PartIii => "PART_III",
        ExamSection::PartIv => "PART_IV",
    }
}

fn section_roman_label(sec: ExamSection) -> &'static str {
    match sec {
        ExamSection::PartI => "PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn",
        ExamSection::PartIi => "PHẦN II. Câu trắc nghiệm đúng sai",
        ExamSection::PartIii => "PHẦN III. Câu trắc nghiệm trả lời ngắn",
        ExamSection::PartIv => "PHẦN IV. Tự luận",
    }
}

fn section_instruction_vi(sec: ExamSection, count: usize) -> String {
    match sec {
        ExamSection::PartI => format!(
            "Thí sinh trả lời {count} câu hỏi. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng nhất."
        ),
        ExamSection::PartIi => format!(
            "Thí sinh trả lời {count} câu hỏi. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai."
        ),
        ExamSection::PartIii => format!(
            "Thí sinh trả lời {count} câu hỏi. Điền kết quả số hoặc biểu thức ngắn gọn vào các ô trả lời."
        ),
        ExamSection::PartIv => format!(
            "Thí sinh trình bày đầy đủ lời giải cho {count} câu hỏi vào phần giấy dòng kẻ bên dưới."
        ),
    }
}

fn question_type_short_vi(qt: QuestionType) -> &'static str {
    match qt {
        QuestionType::McqSingle => "Trắc nghiệm",
        QuestionType::TrueFalseGroup => "Đúng / Sai",
        QuestionType::ShortAnswer => "Trả lời ngắn",
        QuestionType::Essay => "Tự luận",
    }
}

/// Strips inline rich media DSL blocks (`[CHART]...[/CHART]`, `[DIAGRAM]...[/DIAGRAM]`, etc.)
/// into clean print-friendly placeholders when rendering monochrome A4 paper exams.
fn strip_media_tags_for_print(raw: &str) -> String {
    let mut current = raw.to_string();
    for (tag, label_vi) in [
        ("CHART", "Hình biểu đồ số liệu"),
        ("DIAGRAM", "Hình sơ đồ minh họa"),
        ("GRAPH", "Hình đồ thị hàm số"),
        ("MODEL3D", "Hình mô hình không gian"),
        ("IMAGE", "Hình minh họa đính kèm"),
    ] {
        let open_upper = format!("[{tag}]");
        let close_upper = format!("[/{tag}]");
        loop {
            let lower = current.to_ascii_uppercase();
            let Some(start) = lower.find(&open_upper) else {
                break;
            };
            let after_open = start + open_upper.len();
            let Some(rel_end) = lower[after_open..].find(&close_upper) else {
                break;
            };
            let end = after_open + rel_end + close_upper.len();
            let replacement = format!(" [{label_vi}] ");
            current.replace_range(start..end, &replacement);
        }
    }
    current.trim().to_string()
}

/// Deterministically builds `1..=12` shuffled exam variant papers + Master Answer Key matrix
/// using BLAKE3-seeded Fisher-Yates.
pub fn generate_printable_variants_bundle(
    exam: &Exam,
    raw_opts: &PrintableVariantsOptions,
) -> PrintableVariantsBundle {
    let opts = raw_opts.normalized();
    let count = opts.variant_count;
    let start_code = opts.start_code;
    let restart_per_part = exam
        .sub_exam_config
        .as_ref()
        .map(|c| c.restart_numbering_per_part)
        .unwrap_or(false);

    if exam.questions.is_empty() {
        let codes: Vec<String> = (0..count)
            .map(|i| format!("{:03}", start_code + i as u32))
            .collect();
        let variants = codes
            .iter()
            .map(|code| {
                let seed_str = match opts.custom_seed_salt.as_deref() {
                    Some(salt) => format!("metalearn_print_v4:{}:{code}:{salt}", exam.id),
                    None => format!("metalearn_print_v4:{}:{code}", exam.id),
                };
                let (_, seed_hex) = Blake3Rng::from_seed_str(&seed_str);
                PrintableVariantPaper {
                    code: code.clone(),
                    seed_hex,
                    question_order: Vec::new(),
                    questions: Vec::new(),
                    passages: exam.passages.clone(),
                    answer_key: Vec::new(),
                }
            })
            .collect();
        return PrintableVariantsBundle {
            exam_id: exam.id.clone(),
            title: exam.title.clone(),
            variant_count: count,
            codes,
            variants,
            master_answer_key: Vec::new(),
        };
    }

    let mut codes = Vec::with_capacity(count);
    let mut variants = Vec::with_capacity(count);
    let mut seen_signatures: Vec<String> = Vec::with_capacity(count);

    for v_idx in 0..count {
        let code = format!("{:03}", start_code + v_idx as u32);
        let mut selected_paper: Option<PrintableVariantPaper> = None;

        for attempt in 0..8u8 {
            let base_seed = match opts.custom_seed_salt.as_deref() {
                Some(salt) => format!("metalearn_print_v4:{}:{code}:{salt}", exam.id),
                None => format!("metalearn_print_v4:{}:{code}", exam.id),
            };
            let seed_input = if attempt == 0 {
                base_seed
            } else {
                format!("{base_seed}:retry:{attempt}")
            };
            let (mut rng, seed_hex) = Blake3Rng::from_seed_str(&seed_input);

            // Bucket original question indices strictly by canonical GDPT section order:
            // PART_I (1) -> PART_II (2) -> PART_III (3) -> PART_IV (4)
            let mut section_buckets: BTreeMap<u8, Vec<usize>> = BTreeMap::new();
            for (orig_idx, q) in exam.questions.iter().enumerate() {
                section_buckets
                    .entry(q.effective_section().sort_order())
                    .or_default()
                    .push(orig_idx);
            }

            // Shuffle passage-contiguous atomic blocks within each section
            let mut question_order: Vec<usize> = Vec::with_capacity(exam.questions.len());
            for (_sec_ord, bucket) in section_buckets {
                let mut atomic_blocks: Vec<Vec<usize>> = Vec::new();
                let mut passage_block_map: HashMap<&str, usize> = HashMap::new();

                for q_idx in bucket {
                    let pid = exam.questions[q_idx]
                        .passage_id
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty());
                    if let Some(p_key) = pid {
                        if let Some(&blk_idx) = passage_block_map.get(p_key) {
                            atomic_blocks[blk_idx].push(q_idx);
                        } else {
                            let blk_idx = atomic_blocks.len();
                            passage_block_map.insert(p_key, blk_idx);
                            atomic_blocks.push(vec![q_idx]);
                        }
                    } else {
                        atomic_blocks.push(vec![q_idx]);
                    }
                }

                if exam.shuffle_questions && atomic_blocks.len() > 1 {
                    rng.shuffle(&mut atomic_blocks);
                }
                for blk in atomic_blocks {
                    question_order.extend(blk);
                }
            }

            // Permute options & True/False statements and build answer key entries
            let mut paper_questions: Vec<Question> = Vec::with_capacity(question_order.len());
            let mut paper_answers: Vec<PrintableAnswerEntry> =
                Vec::with_capacity(question_order.len());
            let mut part_counters: HashMap<ExamSection, usize> = HashMap::new();

            for (display_pos, &orig_idx) in question_order.iter().enumerate() {
                let mut q = exam.questions[orig_idx].clone();
                let eff_sec = q.effective_section();
                q.section = eff_sec;

                let part_num = {
                    let entry = part_counters.entry(eff_sec).or_insert(0);
                    *entry += 1;
                    if restart_per_part {
                        *entry
                    } else {
                        display_pos + 1
                    }
                };

                let pts_centi = q.effective_points_centi();
                let points_display = format!("{:.2}", centi_to_points(pts_centi));
                let answer_display = match q.question_type {
                    QuestionType::McqSingle => {
                        if q.options.is_empty() {
                            "—".to_string()
                        } else {
                            let perm = permute_options_deterministic(
                                &q.options,
                                &q.pinned_option_indices,
                                exam.shuffle_options,
                                &mut rng,
                            );
                            let remapped_opts: Vec<String> =
                                perm.iter().map(|&oi| q.options[oi].clone()).collect();
                            let new_correct = perm
                                .iter()
                                .position(|&oi| oi == q.correct_index)
                                .unwrap_or(0);
                            q.correct_index = new_correct;
                            q.options = remapped_opts;
                            let letter = (b'A' + (new_correct.min(25) as u8)) as char;
                            letter.to_string()
                        }
                    }
                    QuestionType::TrueFalseGroup => {
                        let base_items: Vec<TrueFalseSubItem> = if q.true_false_items.is_empty() {
                            // Ensure malformed empty TF group still renders 4 clean rows safely
                            Vec::new()
                        } else {
                            q.true_false_items.clone()
                        };
                        let n = base_items.len();
                        let mut sub_order: Vec<usize> = (0..n).collect();
                        if exam.shuffle_true_false_items && n > 1 {
                            rng.shuffle(&mut sub_order);
                        }
                        let mut remapped_tf = Vec::with_capacity(n);
                        let mut key_parts = Vec::with_capacity(n);
                        for (di, &oi) in sub_order.iter().enumerate() {
                            let mut item = base_items[oi].clone();
                            let label = ((b'a' + (di.min(25) as u8)) as char).to_string();
                            item.id = label.clone();
                            key_parts.push(format!(
                                "{label}:{}",
                                if item.is_true { "Đ" } else { "S" }
                            ));
                            remapped_tf.push(item);
                        }
                        q.true_false_items = remapped_tf;
                        if key_parts.is_empty() {
                            "—".to_string()
                        } else {
                            key_parts.join(" | ")
                        }
                    }
                    QuestionType::ShortAnswer => {
                        let valid_ans: Vec<String> = q
                            .accepted_answers
                            .iter()
                            .map(|a| a.trim())
                            .filter(|a| !a.is_empty())
                            .map(str::to_string)
                            .collect();
                        if valid_ans.is_empty() {
                            "—".to_string()
                        } else if let Some(unit) =
                            q.unit.as_deref().map(str::trim).filter(|u| !u.is_empty())
                        {
                            format!("{} ({unit})", valid_ans.join(" ; "))
                        } else {
                            valid_ans.join(" ; ")
                        }
                    }
                    QuestionType::Essay => {
                        if let Some(sample) = q
                            .sample_answer
                            .as_deref()
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                        {
                            let preview: String = sample.chars().take(48).collect();
                            if sample.chars().count() > 48 {
                                format!("Tự luận ({preview}…)")
                            } else {
                                format!("Tự luận ({preview})")
                            }
                        } else {
                            format!("Tự luận ({points_display} đ)")
                        }
                    }
                };

                paper_answers.push(PrintableAnswerEntry {
                    question_number: display_pos + 1,
                    part_number: part_num,
                    question_id: q.id.clone(),
                    section: eff_sec,
                    question_type: q.question_type,
                    answer_display,
                    points_display,
                });
                paper_questions.push(q);
            }

            let signature = format!(
                "{:?}|{}",
                question_order,
                paper_answers
                    .iter()
                    .map(|a| a.answer_display.as_str())
                    .collect::<Vec<_>>()
                    .join(";")
            );

            if !seen_signatures.contains(&signature) || attempt == 7 {
                seen_signatures.push(signature);

                // Recompute exact contiguous `question_indices` for every ReadingPassage in this variant
                let mut variant_passages: Vec<ReadingPassage> = exam
                    .passages
                    .iter()
                    .map(|p| ReadingPassage {
                        id: p.id.clone(),
                        title: p.title.clone(),
                        content: p.content.clone(),
                        media_urls: p.media_urls.clone(),
                        question_indices: Vec::new(),
                    })
                    .collect();

                for (disp_idx, pq) in paper_questions.iter().enumerate() {
                    if let Some(pid) = pq
                        .passage_id
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                    {
                        if let Some(vp) = variant_passages.iter_mut().find(|p| p.id == pid) {
                            vp.question_indices.push(disp_idx);
                        }
                    }
                }

                selected_paper = Some(PrintableVariantPaper {
                    code: code.clone(),
                    seed_hex,
                    question_order,
                    questions: paper_questions,
                    passages: variant_passages,
                    answer_key: paper_answers,
                });
                break;
            }
        }

        if let Some(paper) = selected_paper {
            codes.push(code);
            variants.push(paper);
        }
    }

    // Build Master Cross-Code Answer Key Matrix (`BẢNG ĐÁP ÁN TỔNG HỢP`)
    let total_questions = exam.questions.len();
    let mut master_answer_key = Vec::with_capacity(total_questions);
    for q_pos in 0..total_questions {
        let mut answers_by_code = BTreeMap::new();
        let mut sec = ExamSection::PartI;
        let mut qtype = QuestionType::McqSingle;
        for paper in &variants {
            if let Some(entry) = paper.answer_key.get(q_pos) {
                sec = entry.section;
                qtype = entry.question_type;
                answers_by_code.insert(paper.code.clone(), entry.answer_display.clone());
            }
        }
        master_answer_key.push(PrintableMasterKeyRow {
            question_number: q_pos + 1,
            section_code: section_short_code(sec).to_string(),
            section_label_vi: sec.label_vi().to_string(),
            question_type_label_vi: question_type_short_vi(qtype).to_string(),
            answers_by_code,
        });
    }

    PrintableVariantsBundle {
        exam_id: exam.id.clone(),
        title: exam.title.clone(),
        variant_count: variants.len(),
        codes,
        variants,
        master_answer_key,
    }
}

// =========================================================================
// 3. PRINT-READY MONOCHROME A4 HTML COMPILER
// =========================================================================

const PRINTABLE_A4_CSS: &str = r#"
:root {
  --ink: #0f172a;
  --ink-strong: #000000;
  --ink-muted: #334155;
  --border: #1e293b;
  --border-soft: #94a3b8;
  --paper: #ffffff;
  --panel: #f8fafc;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #e2e8f0;
  color: var(--ink-strong);
  font-family: "Times New Roman", "Noto Serif", Georgia, serif;
  font-size: 12pt;
  line-height: 1.48;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.print-toolbar {
  max-width: 210mm;
  margin: 12px auto;
  padding: 10px 16px;
  background: #0f172a;
  color: #f8fafc;
  border-radius: 8px;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.exam-sheet, .answer-key-sheet {
  width: 210mm;
  min-height: 297mm;
  margin: 12px auto;
  padding: 15mm 16mm;
  background: var(--paper);
  color: var(--ink-strong);
  box-shadow: 0 4px 18px rgba(15, 23, 42, 0.12);
}
.page-break {
  page-break-after: always;
  break-after: page;
}
.exam-header-grid {
  display: grid;
  grid-template-columns: 1fr 1.25fr;
  gap: 12px;
  border-bottom: 1.8px solid #000;
  padding-bottom: 8px;
  margin-bottom: 10px;
}
.org-col {
  text-align: center;
  font-size: 11pt;
}
.org-upper {
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.2px;
}
.org-divider {
  width: 44%;
  margin: 3px auto 5px;
  border-bottom: 1px solid #000;
}
.official-tag {
  display: inline-block;
  font-size: 10pt;
  font-style: italic;
}
.title-col {
  text-align: center;
}
.exam-main-title {
  font-size: 13pt;
  font-weight: 700;
  text-transform: uppercase;
  margin: 0 0 3px;
}
.exam-sub-meta {
  font-size: 11pt;
  margin: 2px 0;
}
.candidate-bar {
  display: grid;
  grid-template-columns: 1.6fr 0.8fr 0.75fr;
  gap: 10px;
  align-items: stretch;
  margin: 8px 0 12px;
  font-size: 11pt;
}
.candidate-box {
  border: 1px solid #000;
  padding: 5px 8px;
}
.exam-code-badge {
  border: 2px solid #000;
  padding: 5px 8px;
  text-align: center;
  font-weight: 700;
  font-size: 12.5pt;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.4px;
}
.omr-quick-box {
  border: 1px solid #000;
  padding: 6px 10px;
  margin-bottom: 12px;
  font-size: 10pt;
}
.section-block {
  margin-top: 12px;
}
.section-heading {
  font-size: 12pt;
  font-weight: 700;
  margin: 10px 0 2px;
  text-transform: uppercase;
}
.section-note {
  font-size: 10.5pt;
  font-style: italic;
  margin: 0 0 8px;
}
.passage-card {
  border: 1px solid #000;
  padding: 8px 11px;
  margin: 8px 0 10px;
  background: #fafafa;
  page-break-inside: avoid;
  break-inside: avoid;
}
.passage-title {
  font-weight: 700;
  margin-bottom: 4px;
}
.passage-body {
  text-align: justify;
  font-size: 11.5pt;
}
.question-item {
  margin: 8px 0 11px;
  page-break-inside: avoid;
  break-inside: avoid;
}
.question-stem {
  text-align: justify;
  margin-bottom: 5px;
}
.q-label {
  font-weight: 700;
}
.q-points {
  font-size: 10.5pt;
  font-style: italic;
}
.mcq-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px 12px;
  margin-left: 8px;
}
.mcq-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px 16px;
  margin-left: 8px;
}
.mcq-grid-1 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 3px;
  margin-left: 8px;
}
.mcq-opt {
  text-align: left;
}
.opt-letter {
  font-weight: 700;
}
.tf-table {
  width: 100%;
  border-collapse: collapse;
  margin: 6px 0 4px;
  font-size: 11.2pt;
}
.tf-table th, .tf-table td {
  border: 1px solid #000;
  padding: 4px 7px;
  vertical-align: middle;
}
.tf-table th {
  text-align: center;
  font-weight: 700;
  background: #f1f5f9;
}
.tf-col-id {
  width: 36px;
  text-align: center;
  font-weight: 700;
}
.tf-col-choice {
  width: 58px;
  text-align: center;
}
.tf-checkbox {
  display: inline-block;
  width: 13px;
  height: 13px;
  border: 1.2px solid #000;
  vertical-align: middle;
}
.short-answer-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 6px 0 4px 8px;
  font-size: 11pt;
}
.short-box-grid {
  display: inline-grid;
  grid-template-columns: repeat(4, 26px);
  border: 1.5px solid #000;
}
.short-char-box {
  width: 26px;
  height: 28px;
  border-right: 1px solid #000;
  display: flex;
  align-items: center;
  justify-content: center;
}
.short-char-box:last-child {
  border-right: none;
}
.essay-lines-wrap {
  margin: 6px 0 8px;
}
.essay-line {
  height: 24px;
  border-bottom: 1px dotted #1e293b;
  width: 100%;
}
.rubric-box {
  margin-top: 5px;
  padding: 5px 8px;
  border-left: 2.5px solid #000;
  font-size: 10.5pt;
}
.exam-end-mark {
  text-align: center;
  font-weight: 700;
  margin-top: 16px;
  padding-top: 6px;
  border-top: 1px solid #000;
  font-size: 11pt;
}
.master-key-title {
  text-align: center;
  font-size: 14pt;
  font-weight: 700;
  text-transform: uppercase;
  margin: 0 0 4px;
}
.master-key-sub {
  text-align: center;
  font-size: 11pt;
  margin: 0 0 12px;
}
.master-key-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 10.5pt;
}
.master-key-table th, .master-key-table td {
  border: 1px solid #000;
  padding: 4px 6px;
  text-align: center;
}
.master-key-table th {
  background: #f1f5f9;
  font-weight: 700;
}
@page {
  size: A4 portrait;
  margin: 14mm 15mm;
}
@media print {
  html, body {
    background: #ffffff !important;
  }
  .no-print, .print-toolbar {
    display: none !important;
  }
  .exam-sheet, .answer-key-sheet {
    width: 100% !important;
    min-height: auto !important;
    margin: 0 !important;
    padding: 0 !important;
    box-shadow: none !important;
  }
}
"#;

/// Selects the optimal print column class for MCQ options:
/// - `mcq-grid-4` when there are 4 very concise options (`<= 14` chars, single line)
/// - `mcq-grid-2` when options are short/medium (`<= 56` chars, single line)
/// - `mcq-grid-1` when any option is long (`> 56` chars) or multiline.
fn select_mcq_option_grid_class(options: &[String]) -> &'static str {
    if options.is_empty() {
        return "mcq-grid-1";
    }
    let mut max_chars = 0usize;
    let mut has_newline = false;
    for opt in options {
        let trimmed = opt.trim();
        if trimmed.contains('\n') {
            has_newline = true;
        }
        max_chars = max_chars.max(trimmed.chars().count());
    }
    if has_newline || max_chars > 56 {
        "mcq-grid-1"
    } else if options.len() == 4 && max_chars <= 14 {
        "mcq-grid-4"
    } else {
        "mcq-grid-2"
    }
}
/// Renders `1..=12` deterministic BLAKE3-shuffled exam variants + `BẢNG ĐÁP ÁN TỔNG HỢP`
/// into a standalone, print-ready, monochrome A4 HTML document with zero XSS possibility.
#[allow(dead_code)]
pub fn build_server_printable_variants_html(
    exam: &Exam,
    raw_opts: &PrintableVariantsOptions,
) -> String {
    let opts = raw_opts.normalized();
    let bundle = generate_printable_variants_bundle(exam, &opts);
    render_printable_bundle_html(exam, &bundle, &opts)
}

/// Renders an already-computed `PrintableVariantsBundle` into print-ready A4 HTML.
pub fn render_printable_bundle_html(
    exam: &Exam,
    bundle: &PrintableVariantsBundle,
    opts: &PrintableVariantsOptions,
) -> String {
    let safe_title = escape_html(if exam.title.trim().is_empty() {
        "ĐỀ KIỂM TRA ĐÁNH GIÁ NĂNG LỰC"
    } else {
        exam.title.trim()
    });
    let safe_org = escape_html(if exam.organization.trim().is_empty() {
        "SỞ GIÁO DỤC VÀ ĐÀO TẠO"
    } else {
        exam.organization.trim()
    });
    let safe_creator = escape_html(if exam.creator_name.trim().is_empty() {
        "HỘI ĐỒNG BỘ MÔN"
    } else {
        exam.creator_name.trim()
    });
    let safe_subject = escape_html(if exam.subject.trim().is_empty() {
        "Tổng hợp"
    } else {
        exam.subject.trim()
    });
    let grade_raw = if !exam.grade_level.trim().is_empty() {
        exam.grade_level.trim()
    } else if !exam.grade.trim().is_empty() {
        exam.grade.trim()
    } else {
        ""
    };
    let safe_grade = escape_html(grade_raw);
    let safe_school_year = escape_html(exam.school_year.trim());
    let duration_str = if exam.duration_minutes == 0 {
        "Không giới hạn thời gian".to_string()
    } else {
        format!("{} phút (không kể thời gian phát đề)", exam.duration_minutes)
    };
    let hide_group_titles = exam
        .sub_exam_config
        .as_ref()
        .map(|c| c.hide_group_titles)
        .unwrap_or(false);

    let est_capacity = 16_384 + bundle.variants.len() * (exam.questions.len().max(1) * 720);
    let mut html = String::with_capacity(est_capacity);

    html.push_str("<!DOCTYPE html>\n<html lang=\"vi\">\n<head>\n");
    html.push_str("  <meta charset=\"utf-8\">\n");
    html.push_str("  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n");
    html.push_str(&format!(
        "  <title>{} — {} mã đề ({})</title>\n",
        safe_title,
        bundle.variant_count,
        escape_html(&bundle.codes.join(", "))
    ));
    html.push_str("  <style>");
    html.push_str(PRINTABLE_A4_CSS);
    html.push_str("</style>\n</head>\n<body>\n");

    // Screen-only print helper bar (strictly hidden in `@media print`)
    html.push_str("  <div class=\"print-toolbar no-print\">\n");
    html.push_str(&format!(
        "    <div><strong>{}</strong> • {} mã đề ({}) • Khổ chuẩn A4 đơn sắc</div>\n",
        safe_title,
        bundle.variant_count,
        escape_html(&bundle.codes.join(", "))
    ));
    html.push_str("    <div>Nhấn Ctrl + P (hoặc Cmd + P) để in hoặc xuất tệp PDF</div>\n");
    html.push_str("  </div>\n");

    let total_sheets = bundle.variants.len() + usize::from(opts.include_answer_key);
    let mut rendered_sheets = 0usize;

    for paper in &bundle.variants {
        rendered_sheets += 1;
        let has_page_break = rendered_sheets < total_sheets;
        let safe_code = escape_html(&paper.code);

        html.push_str(&format!(
            "  <section class=\"exam-sheet{}\" data-exam-code=\"{}\">\n",
            if has_page_break { " page-break" } else { "" },
            safe_code
        ));

        // Official Vietnamese A4 Two-Column Exam Header
        html.push_str("    <header class=\"exam-header-grid\">\n");
        html.push_str("      <div class=\"org-col\">\n");
        html.push_str(&format!("        <div class=\"org-upper\">{safe_org}</div>\n"));
        html.push_str(&format!("        <div>{safe_creator}</div>\n"));
        html.push_str("        <div class=\"org-divider\"></div>\n");
        html.push_str("        <div class=\"official-tag\">ĐỀ CHÍNH THỨC</div>\n");
        html.push_str("      </div>\n");

        html.push_str("      <div class=\"title-col\">\n");
        html.push_str(&format!(
            "        <h1 class=\"exam-main-title\">{safe_title}</h1>\n"
        ));
        if !safe_school_year.is_empty() {
            html.push_str(&format!(
                "        <div class=\"exam-sub-meta\">Năm học: <strong>{safe_school_year}</strong></div>\n"
            ));
        }
        if safe_grade.is_empty() {
            html.push_str(&format!(
                "        <div class=\"exam-sub-meta\">Môn: <strong>{safe_subject}</strong></div>\n"
            ));
        } else {
            html.push_str(&format!(
                "        <div class=\"exam-sub-meta\">Môn: <strong>{safe_subject}</strong> — Khối/Lớp: <strong>{safe_grade}</strong></div>\n"
            ));
        }
        html.push_str(&format!(
            "        <div class=\"exam-sub-meta\">Thời gian làm bài: <strong>{}</strong></div>\n",
            escape_html(&duration_str)
        ));
        html.push_str("      </div>\n");
        html.push_str("    </header>\n");

        // Candidate Information & Prominent Boxed `MÃ ĐỀ: 101`
        html.push_str("    <div class=\"candidate-bar\">\n");
        html.push_str("      <div class=\"candidate-box\">Họ và tên thí sinh: .........................................................</div>\n");
        html.push_str("      <div class=\"candidate-box\">Số báo danh / Lớp: .......................</div>\n");
        html.push_str(&format!(
            "      <div class=\"exam-code-badge\">MÃ ĐỀ: {safe_code}</div>\n"
        ));
        html.push_str("    </div>\n");

        if !exam.description.trim().is_empty() {
            html.push_str(&format!(
                "    <div class=\"section-note\">Ghi chú: {}</div>\n",
                escape_html_multiline(exam.description.trim())
            ));
        }

        // Optional Quick Student Answer Grid at top of paper
        if opts.include_answer_sheet && !paper.questions.is_empty() {
            html.push_str("    <div class=\"omr-quick-box\">\n");
            html.push_str("      <strong>PHIẾU GHI ĐÁP ÁN NHANH (Phần I &amp; Phần III):</strong><br>\n");
            for (qi, q) in paper.questions.iter().enumerate() {
                if matches!(
                    q.question_type,
                    QuestionType::McqSingle | QuestionType::ShortAnswer
                ) {
                    html.push_str(&format!(
                        "      <span>Câu {}: [ ______ ]</span> &nbsp; ",
                        qi + 1
                    ));
                }
            }
            html.push_str("\n    </div>\n");
        }

        if paper.questions.is_empty() {
            html.push_str(
                "    <p class=\"section-note\">Đề thi hiện chưa có câu hỏi nào trong ngân hàng đề.</p>\n",
            );
        } else {
            // Map `passage_id -> &ReadingPassage` and track already-rendered passages per variant
            let passage_lookup: HashMap<&str, &ReadingPassage> = paper
                .passages
                .iter()
                .filter(|p| !p.id.trim().is_empty())
                .map(|p| (p.id.as_str(), p))
                .collect();
            let mut rendered_passages: HashSet<&str> = HashSet::new();

            // Count questions per section to display accurate GDPT instructions
            let mut section_counts: HashMap<ExamSection, usize> = HashMap::new();
            for q in &paper.questions {
                *section_counts.entry(q.effective_section()).or_insert(0) += 1;
            }

            let mut current_section: Option<ExamSection> = None;

            for (disp_idx, q) in paper.questions.iter().enumerate() {
                let sec = q.effective_section();
                if current_section != Some(sec) {
                    if current_section.is_some() {
                        html.push_str("    </div>\n");
                    }
                    current_section = Some(sec);
                    html.push_str("    <div class=\"section-block\">\n");
                    if !hide_group_titles {
                        let sec_cnt = section_counts.get(&sec).copied().unwrap_or(0);
                        html.push_str(&format!(
                            "      <h2 class=\"section-heading\">{}</h2>\n",
                            escape_html(section_roman_label(sec))
                        ));
                        html.push_str(&format!(
                            "      <p class=\"section-note\">{}</p>\n",
                            escape_html(&section_instruction_vi(sec, sec_cnt))
                        ));
                    }
                }

                // Render shared ReadingPassage card right before the first question of its contiguous block
                if let Some(pid) = q
                    .passage_id
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    if rendered_passages.insert(pid) {
                        if let Some(passage) = passage_lookup.get(pid) {
                            let range_note = match (
                                passage.question_indices.first(),
                                passage.question_indices.last(),
                            ) {
                                (Some(&first_i), Some(&last_i)) if last_i > first_i => {
                                    format!(" (Dùng chung từ Câu {} đến Câu {})", first_i + 1, last_i + 1)
                                }
                                (Some(&only_i), _) => format!(" (Dùng cho Câu {})", only_i + 1),
                                _ => String::new(),
                            };
                            let p_title = if passage.title.trim().is_empty() {
                                format!("Ngữ liệu đọc hiểu{range_note}")
                            } else {
                                format!("{}{}", passage.title.trim(), range_note)
                            };
                            html.push_str("      <div class=\"passage-card\">\n");
                            html.push_str(&format!(
                                "        <div class=\"passage-title\">{}</div>\n",
                                escape_html(&p_title)
                            ));
                            html.push_str(&format!(
                                "        <div class=\"passage-body\">{}</div>\n",
                                escape_html_multiline(passage.content.trim())
                            ));
                            html.push_str("      </div>\n");
                        }
                    }
                }

                let q_num = paper
                    .answer_key
                    .get(disp_idx)
                    .map(|e| e.part_number)
                    .unwrap_or(disp_idx + 1);
                let clean_stem = strip_media_tags_for_print(&q.content);
                let pts = centi_to_points(q.effective_points_centi());

                html.push_str("      <article class=\"question-item\">\n");
                html.push_str("        <div class=\"question-stem\">");
                html.push_str(&format!("<span class=\"q-label\">Câu {q_num}.</span> "));
                if q.question_type == QuestionType::Essay {
                    html.push_str(&format!("<span class=\"q-points\">({pts:.2} điểm)</span> "));
                }
                html.push_str(&escape_html_multiline(&clean_stem));
                html.push_str("</div>\n");

                match q.question_type {
                    QuestionType::McqSingle => {
                        let grid_cls = select_mcq_option_grid_class(&q.options);
                        html.push_str(&format!("        <div class=\"{grid_cls}\">\n"));
                        for (opt_i, opt_text) in q.options.iter().enumerate() {
                            let letter = (b'A' + (opt_i.min(25) as u8)) as char;
                            let clean_opt = strip_media_tags_for_print(opt_text);
                            html.push_str(&format!(
                                "          <div class=\"mcq-opt\"><span class=\"opt-letter\">{letter}.</span> {}</div>\n",
                                escape_html_multiline(&clean_opt)
                            ));
                        }
                        html.push_str("        </div>\n");
                    }
                    QuestionType::TrueFalseGroup => {
                        html.push_str("        <table class=\"tf-table\">\n");
                        html.push_str("          <thead>\n");
                        html.push_str("            <tr>\n");
                        html.push_str("              <th class=\"tf-col-id\">Ý</th>\n");
                        html.push_str("              <th>Nội dung mệnh đề</th>\n");
                        html.push_str("              <th class=\"tf-col-choice\">Đúng</th>\n");
                        html.push_str("              <th class=\"tf-col-choice\">Sai</th>\n");
                        html.push_str("            </tr>\n");
                        html.push_str("          </thead>\n");
                        html.push_str("          <tbody>\n");
                        if q.true_false_items.is_empty() {
                            for fallback_letter in ['a', 'b', 'c', 'd'] {
                                html.push_str("            <tr>\n");
                                html.push_str(&format!(
                                    "              <td class=\"tf-col-id\">{fallback_letter})</td>\n"
                                ));
                                html.push_str("              <td>........................................................................</td>\n");
                                html.push_str("              <td class=\"tf-col-choice\"><span class=\"tf-checkbox\"></span></td>\n");
                                html.push_str("              <td class=\"tf-col-choice\"><span class=\"tf-checkbox\"></span></td>\n");
                                html.push_str("            </tr>\n");
                            }
                        } else {
                            for (si, sub) in q.true_false_items.iter().enumerate() {
                                let label = if sub.id.trim().is_empty() {
                                    ((b'a' + (si.min(25) as u8)) as char).to_string()
                                } else {
                                    sub.id.trim().to_string()
                                };
                                let clean_sub = strip_media_tags_for_print(&sub.content);
                                html.push_str("            <tr>\n");
                                html.push_str(&format!(
                                    "              <td class=\"tf-col-id\">{} )</td>\n",
                                    escape_html(&label)
                                ));
                                html.push_str(&format!(
                                    "              <td>{}</td>\n",
                                    escape_html_multiline(&clean_sub)
                                ));
                                html.push_str("              <td class=\"tf-col-choice\"><span class=\"tf-checkbox\"></span></td>\n");
                                html.push_str("              <td class=\"tf-col-choice\"><span class=\"tf-checkbox\"></span></td>\n");
                                html.push_str("            </tr>\n");
                            }
                        }
                        html.push_str("          </tbody>\n");
                        html.push_str("        </table>\n");
                    }
                    QuestionType::ShortAnswer => {
                        html.push_str("        <div class=\"short-answer-row\">\n");
                        html.push_str("          <span><strong>Đáp số:</strong></span>\n");
                        html.push_str("          <div class=\"short-box-grid\" aria-label=\"Ô điền đáp án 4 ký tự\">\n");
                        for _ in 0..4 {
                            html.push_str("            <span class=\"short-char-box\"></span>\n");
                        }
                        html.push_str("          </div>\n");
                        if let Some(unit) = q.unit.as_deref().map(str::trim).filter(|u| !u.is_empty()) {
                            html.push_str(&format!(
                                "          <span>Đơn vị: <strong>{}</strong></span>\n",
                                escape_html(unit)
                            ));
                        }
                        html.push_str("        </div>\n");
                    }
                    QuestionType::Essay => {
                        let line_count = ((pts.ceil().max(1.0) as usize)
                            .saturating_mul(opts.essay_lines_per_point))
                        .clamp(4, 24);
                        if opts.include_essay_rubric && !q.rubric_criteria.is_empty() {
                            html.push_str("        <div class=\"rubric-box\">\n");
                            html.push_str("          <strong>Yêu cầu trọng tâm:</strong> ");
                            let criteria_str: Vec<String> = q
                                .rubric_criteria
                                .iter()
                                .map(|rc| {
                                    format!(
                                        "{} ({:.2}đ)",
                                        escape_html(rc.description.trim()),
                                        centi_to_points(rc.max_score_centi)
                                    )
                                })
                                .collect();
                            html.push_str(&criteria_str.join(" • "));
                            html.push_str("\n        </div>\n");
                        }
                        html.push_str("        <div class=\"essay-lines-wrap\">\n");
                        for _ in 0..line_count {
                            html.push_str("          <div class=\"essay-line\"></div>\n");
                        }
                        html.push_str("        </div>\n");
                    }
                }

                html.push_str("      </article>\n");
            }

            if current_section.is_some() {
                html.push_str("    </div>\n");
            }
        }

        html.push_str(&format!(
            "    <footer class=\"exam-end-mark\">— HẾT MÃ ĐỀ {safe_code} —<br><span style=\"font-weight:400;font-size:10pt;font-style:italic;\">Thí sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.</span></footer>\n"
        ));
        html.push_str("  </section>\n");
    }

    // Master Cross-Code Answer Key Table (`BẢNG ĐÁP ÁN TỔNG HỢP`)
    if opts.include_answer_key {
        html.push_str("  <section class=\"answer-key-sheet\" data-answer-key=\"master\">\n");
        html.push_str("    <h2 class=\"master-key-title\">BẢNG ĐÁP ÁN TỔNG HỢP</h2>\n");
        html.push_str(&format!(
            "    <div class=\"master-key-sub\">Đề thi: <strong>{}</strong> • Môn: <strong>{}</strong> • Số lượng mã đề: <strong>{}</strong></div>\n",
            safe_title, safe_subject, bundle.variant_count
        ));

        if bundle.master_answer_key.is_empty() {
            html.push_str(
                "    <p class=\"section-note\" style=\"text-align:center;\">Chưa có dữ liệu đáp án do đề thi chưa có câu hỏi.</p>\n",
            );
        } else {
            html.push_str("    <table class=\"master-key-table\">\n");
            html.push_str("      <thead>\n        <tr>\n");
            html.push_str("          <th>Câu</th>\n");
            html.push_str("          <th>Phần / Dạng câu</th>\n");
            for code in &bundle.codes {
                html.push_str(&format!(
                    "          <th>Mã đề {}</th>\n",
                    escape_html(code)
                ));
            }
            html.push_str("        </tr>\n      </thead>\n      <tbody>\n");

            for row in &bundle.master_answer_key {
                html.push_str("        <tr>\n");
                html.push_str(&format!(
                    "          <td><strong>{}</strong></td>\n",
                    row.question_number
                ));
                html.push_str(&format!(
                    "          <td>{}</td>\n",
                    escape_html(&row.question_type_label_vi)
                ));
                for code in &bundle.codes {
                    let cell = row
                        .answers_by_code
                        .get(code)
                        .map(String::as_str)
                        .unwrap_or("—");
                    html.push_str(&format!("          <td>{}</td>\n", escape_html(cell)));
                }
                html.push_str("        </tr>\n");
            }
            html.push_str("      </tbody>\n    </table>\n");
        }
        html.push_str("  </section>\n");
    }

    html.push_str("</body>\n</html>\n");
    html
}

// =========================================================================
// 4. 7-BIN VIETNAMESE GRADEBOOK STATISTICAL SUMMARY & FORMULA-SAFE CSV
// =========================================================================

/// Canonical 7 Vietnamese score intervals on the 10-point academic scale:
/// `0–2`, `2–4`, `4–5`, `5–6.5`, `6.5–8`, `8–9`, `9–10`.
pub const GRADEBOOK_BIN_LABELS: [&str; 7] = [
    "0–2",
    "2–4",
    "4–5",
    "5–6.5",
    "6.5–8",
    "8–9",
    "9–10",
];

pub const GRADEBOOK_BIN_TITLES_VI: [&str; 7] = [
    "Kém (0 đến dưới 2)",
    "Yếu (2 đến dưới 4)",
    "Chưa đạt (4 đến dưới 5)",
    "Trung bình (5 đến dưới 6,5)",
    "Khá (6,5 đến dưới 8)",
    "Giỏi (8 đến dưới 9)",
    "Xuất sắc (9 đến 10)",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct GradebookScoreBin {
    pub index: usize,
    pub range: String,
    pub label_vi: String,
    pub min_inclusive: f64,
    pub max_bound: f64,
    pub max_inclusive: bool,
    pub count: usize,
    pub rate_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct GradebookDistributionSummary {
    pub total_count: usize,
    pub ignored_non_finite_count: usize,
    pub min: f64,
    pub max: f64,
    pub average: f64,
    pub median: f64,
    pub std_dev: f64,
    pub p25: f64,
    pub p75: f64,
    pub iqr: f64,
    pub pass_count: usize,
    pub pass_rate_pct: f64,
    pub excellent_count: usize,
    pub excellent_rate_pct: f64,
    pub bins: Vec<GradebookScoreBin>,
}

#[inline]
fn round_stat_2(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    let r = (v * 100.0).round() / 100.0;
    if r == 0.0 {
        0.0
    } else {
        r
    }
}

/// Classifies a finite 10-point score into one of the exact 7 Vietnamese score bins (`0..=6`).
pub fn classify_vietnamese_7_bin_index(score_10: f64) -> usize {
    let clamped = score_10.clamp(0.0, 10.0);
    if clamped < 2.0 {
        0
    } else if clamped < 4.0 {
        1
    } else if clamped < 5.0 {
        2
    } else if clamped < 6.5 {
        3
    } else if clamped < 8.0 {
        4
    } else if clamped < 9.0 {
        5
    } else {
        6
    }
}

/// Linear-interpolation percentile on an already-sorted non-empty slice (`p` in `0.0..=1.0`).
fn percentile_sorted(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    if sorted.len() == 1 {
        return sorted[0];
    }
    let clamped_p = p.clamp(0.0, 1.0);
    let pos = clamped_p * ((sorted.len() - 1) as f64);
    let lower = pos.floor() as usize;
    let upper = pos.ceil() as usize;
    if lower == upper {
        sorted[lower]
    } else {
        let weight = pos - (lower as f64);
        sorted[lower] * (1.0 - weight) + sorted[upper] * weight
    }
}

fn empty_7_bins() -> Vec<GradebookScoreBin> {
    let bounds: [(f64, f64, bool); 7] = [
        (0.0, 2.0, false),
        (2.0, 4.0, false),
        (4.0, 5.0, false),
        (5.0, 6.5, false),
        (6.5, 8.0, false),
        (8.0, 9.0, false),
        (9.0, 10.0, true),
    ];
    bounds
        .iter()
        .enumerate()
        .map(|(i, &(lo, hi, inc))| GradebookScoreBin {
            index: i,
            range: GRADEBOOK_BIN_LABELS[i].to_string(),
            label_vi: GRADEBOOK_BIN_TITLES_VI[i].to_string(),
            min_inclusive: lo,
            max_bound: hi,
            max_inclusive: inc,
            count: 0,
            rate_pct: 0.0,
        })
        .collect()
}

/// Computes the exact 7-bin Vietnamese gradebook statistical distribution over raw scores.
/// - Safely filters out `NaN`, `+Infinity`, and `-Infinity` (recording `ignored_non_finite_count`).
/// - Clamps finite scores to `[0.0, 10.0]` for consistent 10-point academic reporting.
/// - Guarantees `bins.iter().map(|b| b.count).sum::<usize>() == total_count` and ZERO `NaN` fields.
pub fn compute_gradebook_distribution(raw_scores: &[f64]) -> GradebookDistributionSummary {
    let mut valid: Vec<f64> = Vec::with_capacity(raw_scores.len());
    let mut ignored_non_finite_count = 0usize;

    for &s in raw_scores {
        if s.is_finite() {
            valid.push(s.clamp(0.0, 10.0));
        } else {
            ignored_non_finite_count += 1;
        }
    }

    let mut bins = empty_7_bins();
    if valid.is_empty() {
        return GradebookDistributionSummary {
            total_count: 0,
            ignored_non_finite_count,
            min: 0.0,
            max: 0.0,
            average: 0.0,
            median: 0.0,
            std_dev: 0.0,
            p25: 0.0,
            p75: 0.0,
            iqr: 0.0,
            pass_count: 0,
            pass_rate_pct: 0.0,
            excellent_count: 0,
            excellent_rate_pct: 0.0,
            bins,
        };
    }

    valid.sort_by(|a, b| a.total_cmp(b));
    let n = valid.len();
    let n_f = n as f64;

    let min_val = valid[0];
    let max_val = valid[n - 1];
    let sum: f64 = valid.iter().copied().sum();
    let mean = sum / n_f;

    let median_raw = if n % 2 == 1 {
        valid[n / 2]
    } else {
        (valid[n / 2 - 1] + valid[n / 2]) / 2.0
    };

    let variance = valid
        .iter()
        .map(|&x| {
            let d = x - mean;
            d * d
        })
        .sum::<f64>()
        / n_f;
    let std_dev_raw = variance.max(0.0).sqrt();

    let p25_raw = percentile_sorted(&valid, 0.25);
    let p75_raw = percentile_sorted(&valid, 0.75);
    let iqr_raw = (p75_raw - p25_raw).max(0.0);

    let mut pass_count = 0usize;
    let mut excellent_count = 0usize;
    for &score in &valid {
        if score >= 5.0 {
            pass_count += 1;
        }
        if score >= 8.0 {
            excellent_count += 1;
        }
        let b_idx = classify_vietnamese_7_bin_index(score);
        bins[b_idx].count += 1;
    }

    for bin in &mut bins {
        bin.rate_pct = round_stat_2((bin.count as f64 / n_f) * 100.0);
    }

    GradebookDistributionSummary {
        total_count: n,
        ignored_non_finite_count,
        min: round_stat_2(min_val),
        max: round_stat_2(max_val),
        average: round_stat_2(mean),
        median: round_stat_2(median_raw),
        std_dev: round_stat_2(std_dev_raw),
        p25: round_stat_2(p25_raw),
        p75: round_stat_2(p75_raw),
        iqr: round_stat_2(iqr_raw),
        pass_count,
        pass_rate_pct: round_stat_2((pass_count as f64 / n_f) * 100.0),
        excellent_count,
        excellent_rate_pct: round_stat_2((excellent_count as f64 / n_f) * 100.0),
        bins,
    }
}

/// Neutralizes CSV / Excel / LibreOffice / Google Sheets formula injection (`DDE` / `=CMD` / `+SUM` / `-2+3` / `@IMPORTXML`)
/// AND formats the cell safely per RFC 4180.
///
/// Rules:
/// 1. Strips NUL bytes (`\0`).
/// 2. If the raw value starts with `=`, `+`, `-`, `@`, `\t`, `\r`, or `|`, OR if leading spaces/newlines
///    are followed by `=`, `+`, `-`, `@`, or `|`, prefixes the text with a single apostrophe `'`.
/// 3. If the resulting text contains `,`, `"`, `\n`, or `\r`, wraps in `"..."` and escapes internal `"` as `""`.
pub fn sanitize_spreadsheet_cell(raw: &str) -> String {
    let clean: String = raw.chars().filter(|&c| c != '\0').collect();
    if clean.is_empty() {
        return String::new();
    }

    let first_char = clean.chars().next().unwrap_or(' ');
    let trimmed_first = clean.trim_start().chars().next().unwrap_or(' ');
    let is_formula_trigger = matches!(first_char, '=' | '+' | '-' | '@' | '\t' | '\r' | '|')
        || matches!(trimmed_first, '=' | '+' | '-' | '@' | '|');

    let neutralized = if is_formula_trigger {
        format!("'{clean}")
    } else {
        clean
    };

    let needs_rfc4180_quotes = neutralized.contains(',')
        || neutralized.contains('"')
        || neutralized.contains('\n')
        || neutralized.contains('\r');

    if needs_rfc4180_quotes {
        let escaped = neutralized.replace('"', "\"\"");
        format!("\"{escaped}\"")
    } else {
        neutralized
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GradebookStudentRow {
    pub student_id: String,
    pub username: String,
    pub full_name: String,
    pub completed_exams: usize,
    pub assigned_exams: usize,
    pub completion_rate_pct: f64,
    pub average_score: Option<f64>,
    pub best_score: Option<f64>,
    pub latest_score: Option<f64>,
    pub academic_tier_vi: String,
    pub total_time_minutes: u64,
    pub exam_scores: BTreeMap<String, f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GradebookExamColumn {
    pub exam_id: String,
    pub title: String,
    pub max_score: f64,
    pub submission_count: usize,
    pub average_score: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClassGradebookReport {
    pub class_id: String,
    pub class_name: String,
    pub subject: String,
    pub grade: String,
    pub school_year: String,
    pub student_count: usize,
    pub exam_columns: Vec<GradebookExamColumn>,
    pub distribution: GradebookDistributionSummary,
    pub students: Vec<GradebookStudentRow>,
    pub generated_at: String,
}

/// Classifies an average 10-point score into a natural plain-Vietnamese academic standing label.
pub fn classify_academic_tier_vi(avg_score: Option<f64>) -> &'static str {
    let Some(s) = avg_score.filter(|v| v.is_finite()) else {
        return "Chưa có bài nộp";
    };
    if s >= 9.0 {
        "Xuất sắc"
    } else if s >= 8.0 {
        "Giỏi"
    } else if s >= 6.5 {
        "Khá"
    } else if s >= 5.0 {
        "Đạt"
    } else {
        "Cần hỗ trợ thêm"
    }
}

/// Normalizes a `Submission` onto the canonical 10-point scale (`0.0..=10.0`), guarding against
/// malformed zero denominators or non-finite floats.
pub fn normalize_submission_score_10(sub: &Submission) -> f64 {
    if let (Some(total_c), Some(max_c)) = (sub.total_score_centi, sub.max_score_centi) {
        if max_c > 0 {
            let norm = (total_c.max(0) as f64 / max_c as f64) * 10.0;
            if norm.is_finite() {
                return round_stat_2(norm.clamp(0.0, 10.0));
            }
        }
    }
    if let Some(snap_max) = sub.total_score_snapshot.filter(|&m| m.is_finite() && m > 0.0) {
        if sub.score.is_finite() {
            let norm = (sub.score.max(0.0) / snap_max) * 10.0;
            return round_stat_2(norm.clamp(0.0, 10.0));
        }
    }
    if sub.score.is_finite() {
        round_stat_2(sub.score.clamp(0.0, 10.0))
    } else {
        0.0
    }
}

/// Builds a formula-safe, UTF-8 BOM (`\u{FEFF}`) RFC 4180 CSV file from a `ClassGradebookReport`.
/// Opens directly in Vietnamese Microsoft Excel with proper diacritics and zero formula-injection risk.
pub fn build_gradebook_csv(report: &ClassGradebookReport) -> String {
    let mut csv = String::with_capacity(2048 + report.students.len() * 192);
    // UTF-8 BOM required for Vietnamese Excel compatibility
    csv.push('\u{FEFF}');

    // Metadata banner rows (every cell sanitized!)
    let push_row = |buf: &mut String, cols: &[String]| {
        for (i, col) in cols.iter().enumerate() {
            if i > 0 {
                buf.push(',');
            }
            buf.push_str(&sanitize_spreadsheet_cell(col));
        }
        buf.push_str("\r\n");
    };

    push_row(
        &mut csv,
        &[
            "BÁO CÁO BẢNG ĐIỂM & PHỔ ĐIỂM LỚP HỌC".to_string(),
            report.class_name.clone(),
            format!("Môn: {}", report.subject),
            format!("Khối: {}", report.grade),
            format!("Năm học: {}", report.school_year),
        ],
    );
    push_row(
        &mut csv,
        &[
            format!("Sĩ số: {} học sinh", report.student_count),
            format!("Số lượt điểm thống kê: {}", report.distribution.total_count),
            format!("Điểm trung bình: {:.2}", report.distribution.average),
            format!("Trung vị: {:.2}", report.distribution.median),
            format!("Tỷ lệ đạt (>=5): {:.2}%", report.distribution.pass_rate_pct),
            format!("Tỷ lệ giỏi (>=8): {:.2}%", report.distribution.excellent_rate_pct),
        ],
    );
    csv.push_str("\r\n");

    // Student matrix table header
    let mut header = vec![
        "STT".to_string(),
        "Mã học sinh".to_string(),
        "Tài khoản".to_string(),
        "Họ và tên".to_string(),
        "Số đề đã làm".to_string(),
        "Tỷ lệ hoàn thành (%)".to_string(),
        "Điểm trung bình".to_string(),
        "Điểm cao nhất".to_string(),
        "Xếp loại học lực".to_string(),
        "Tổng thời gian làm bài (phút)".to_string(),
    ];
    for col in &report.exam_columns {
        header.push(format!("Đề: {}", col.title));
    }
    push_row(&mut csv, &header);

    for (idx, stu) in report.students.iter().enumerate() {
        let mut row = vec![
            (idx + 1).to_string(),
            stu.student_id.clone(),
            stu.username.clone(),
            stu.full_name.clone(),
            format!("{}/{}", stu.completed_exams, stu.assigned_exams),
            format!("{:.2}", stu.completion_rate_pct),
            stu.average_score
                .map(|v| format!("{v:.2}"))
                .unwrap_or_else(|| "Chưa nộp".to_string()),
            stu.best_score
                .map(|v| format!("{v:.2}"))
                .unwrap_or_else(|| "Chưa nộp".to_string()),
            stu.academic_tier_vi.clone(),
            stu.total_time_minutes.to_string(),
        ];
        for col in &report.exam_columns {
            let cell = stu
                .exam_scores
                .get(&col.exam_id)
                .map(|v| format!("{v:.2}"))
                .unwrap_or_else(|| "—".to_string());
            row.push(cell);
        }
        push_row(&mut csv, &row);
    }

    csv.push_str("\r\n");
    push_row(
        &mut csv,
        &[
            "PHỔ ĐIỂM 7 MỨC CHUẨN VIỆT NAM".to_string(),
            "Mô tả mức điểm".to_string(),
            "Số lượng".to_string(),
            "Tỷ lệ (%)".to_string(),
        ],
    );
    for bin in &report.distribution.bins {
        push_row(
            &mut csv,
            &[
                format!("Mức {}", bin.range),
                bin.label_vi.clone(),
                bin.count.to_string(),
                format!("{:.2}", bin.rate_pct),
            ],
        );
    }

    csv
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{now_iso, AntiCheatConfig, ExamMode, LeaderboardMode, ReviewPolicy, ScoringRule, Visibility};

    fn build_sample_exam() -> Exam {
        let mut q1 = Question::mcq_simple(
            "q1".into(),
            "Cho hàm số <script>alert(1)</script> y = x^2. Đạo hàm là?".into(),
            vec![
                "2x".into(),
                "x".into(),
                "2".into(),
                "Tất cả đều đúng".into(),
            ],
            0,
            String::new(),
            "Đạo hàm".into(),
            "easy".into(),
            None,
        );
        q1.section = ExamSection::PartI;

        let mut q2 = Question::mcq_simple(
            "q2".into(),
            "Câu đọc hiểu 1".into(),
            vec!["Phương án 1".into(), "Phương án 2".into(), "Phương án 3".into(), "Cả A, B, C".into()],
            1,
            String::new(),
            "Đọc hiểu".into(),
            "medium".into(),
            None,
        );
        q2.section = ExamSection::PartI;
        q2.passage_id = Some("p1".into());

        let mut q3 = Question::mcq_simple(
            "q3".into(),
            "Câu đọc hiểu 2".into(),
            vec!["Ý 1".into(), "Ý 2".into(), "Ý 3".into(), "Ý 4".into()],
            2,
            String::new(),
            "Đọc hiểu".into(),
            "medium".into(),
            None,
        );
        q3.section = ExamSection::PartI;
        q3.passage_id = Some("p1".into());

        let mut q4 = Question::mcq_simple(
            "q4".into(),
            "Xét tính đúng sai của các mệnh đề sau:".into(),
            vec![],
            0,
            String::new(),
            "Tích phân".into(),
            "hard".into(),
            None,
        );
        q4.section = ExamSection::PartIi;
        q4.question_type = QuestionType::TrueFalseGroup;
        q4.true_false_items = vec![
            TrueFalseSubItem { id: "a".into(), content: "Mệnh đề 1".into(), is_true: true },
            TrueFalseSubItem { id: "b".into(), content: "Mệnh đề 2".into(), is_true: false },
            TrueFalseSubItem { id: "c".into(), content: "Mệnh đề 3".into(), is_true: true },
            TrueFalseSubItem { id: "d".into(), content: "Mệnh đề 4".into(), is_true: false },
        ];

        let mut q5 = Question::mcq_simple(
            "q5".into(),
            "Tính giá trị cực đại của hàm số:".into(),
            vec![],
            0,
            String::new(),
            "Cực trị".into(),
            "hard".into(),
            None,
        );
        q5.section = ExamSection::PartIii;
        q5.question_type = QuestionType::ShortAnswer;
        q5.accepted_answers = vec!["12,5".into(), "12.5".into()];
        q5.unit = Some("cm".into());

        let mut q6 = Question::mcq_simple(
            "q6".into(),
            "Trình bày lời giải chi tiết bài toán hình học không gian.".into(),
            vec![],
            0,
            String::new(),
            "Hình không gian".into(),
            "high_apply".into(),
            None,
        );
        q6.section = ExamSection::PartIv;
        q6.question_type = QuestionType::Essay;
        q6.points_centi = Some(200);

        Exam {
            id: "ex-export-1".into(),
            title: "Đề Kiểm Tra Học Kỳ <img src=x onerror=alert(1)>".into(),
            description: "Không dùng tài liệu".into(),
            subject: "Toán học".into(),
            grade: "12".into(),
            education_level: "THPT".into(),
            grade_level: "12".into(),
            creator_id: "t-1".into(),
            creator_name: "Trường THPT Chuyên".into(),
            class_id: None,
            class_ids: vec![],
            chapter: String::new(),
            difficulty: "medium".into(),
            rating_sum: 0,
            rating_count: 0,
            rating_avg: 0.0,
            bookmark_count: 0,
            deleted_at: None,
            deleted_by: None,
            share_code: "EXP101".into(),
            share_code_normalized: Some("exp101".into()),
            custom_slug: None,
            allow_clone: true,
            duration_minutes: 90,
            shuffle_questions: true,
            shuffle_options: true,
            require_login: false,
            show_result_immediately: true,
            ask_class_name: true,
            max_attempts: 1,
            is_published: true,
            questions: vec![q6, q4, q1, q2, q5, q3],
            passages: vec![ReadingPassage {
                id: "p1".into(),
                title: "Đoạn ngữ liệu chung".into(),
                content: "Nội dung ngữ liệu đọc hiểu.".into(),
                media_urls: vec![],
                question_indices: vec![],
            }],
            organization: "SỞ GD&ĐT TP.HCM".into(),
            school_year: "2025 - 2026".into(),
            original_code: "101".into(),
            section_scores: Default::default(),
            schema_version: 2,
            visibility: Visibility::LinkOnly,
            exam_mode: ExamMode::Exam,
            review_policy: ReviewPolicy::ImmediateFull,
            leaderboard_mode: LeaderboardMode::BestAttempt,
            leaderboard_public: true,
            leaderboard_config: None,
            ranking_criteria: crate::models::default_ranking_criteria(),
            sub_exam_config: None,
            access_password_hash: None,
            available_from: None,
            available_to: None,
            anti_cheat_config: AntiCheatConfig::default(),
            shuffle_true_false_items: true,
            scoring_rule: ScoringRule::default(),
            section_scoring: None,
            matrix_id: None,
            parent_exam_id: None,
            sub_exam_code: None,
            dynamic_matrix_enabled: false,
            bounty_pool: None,
            exam_theme_id: "exam_theme_default".into(),
            allow_student_theme: true,
            created_at: now_iso(),
            updated_at: now_iso(),
        }
    }

    #[test]
    fn printable_variants_enforce_section_order_contiguous_passages_pinned_options_and_xss_safety() {
        let exam = build_sample_exam();
        let opts = PrintableVariantsOptions {
            variant_count: 4,
            start_code: 101,
            include_answer_key: true,
            ..Default::default()
        };
        let bundle = generate_printable_variants_bundle(&exam, &opts);
        assert_eq!(bundle.codes, vec!["101", "102", "103", "104"]);

        for v in &bundle.variants {
            let sec_orders: Vec<u8> = v
                .questions
                .iter()
                .map(|q| q.effective_section().sort_order())
                .collect();
            let mut sorted_sec = sec_orders.clone();
            sorted_sec.sort_unstable();
            assert_eq!(sec_orders, sorted_sec, "sections must strictly follow PART_I..PART_IV");

            // Passage questions q2 and q3 must remain contiguous in exact order
            let q2_pos = v.questions.iter().position(|q| q.id == "q2").unwrap();
            let q3_pos = v.questions.iter().position(|q| q.id == "q3").unwrap();
            assert_eq!(q3_pos, q2_pos + 1);

            // Pinned options ("Tất cả đều đúng", "Cả A, B, C") stay anchored at slot D (index 3)
            let q1_v = v.questions.iter().find(|q| q.id == "q1").unwrap();
            assert_eq!(q1_v.options[3], "Tất cả đều đúng");
            let q2_v = v.questions.iter().find(|q| q.id == "q2").unwrap();
            assert_eq!(q2_v.options[3], "Cả A, B, C");
        }

        let html = build_server_printable_variants_html(&exam, &opts);
        assert!(html.contains("@media print"));
        assert!(html.contains("MÃ ĐỀ: 101"));
        assert!(html.contains("MÃ ĐỀ: 104"));
        assert!(html.contains("BẢNG ĐÁP ÁN TỔNG HỢP"));
        assert!(!html.contains("<script>alert(1)</script>"));
        assert!(!html.contains("<img src=x onerror=alert(1)>"));
        assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
    }

    #[test]
    fn gradebook_distribution_and_csv_formula_neutralization_hold() {
        let dist = compute_gradebook_distribution(&[1.5, 3.0, 4.5, 5.5, 7.0, 8.5, 9.5, f64::NAN, f64::INFINITY]);
        assert_eq!(dist.total_count, 7);
        assert_eq!(dist.ignored_non_finite_count, 2);
        assert_eq!(dist.bins.iter().map(|b| b.count).sum::<usize>(), 7);
        assert_eq!(dist.median, 5.5);
        assert_eq!(dist.pass_count, 4);
        assert_eq!(dist.excellent_count, 2);

        assert!(sanitize_spreadsheet_cell("=CMD|'/C calc'!A0").starts_with('\''));
        assert!(sanitize_spreadsheet_cell("+SUM(A1:A2)").starts_with('\''));
        assert!(sanitize_spreadsheet_cell("-2+3").starts_with('\''));
        assert_eq!(sanitize_spreadsheet_cell("@IMPORTXML(A1,B1)"), "\"'@IMPORTXML(A1,B1)\"");
    }
}
