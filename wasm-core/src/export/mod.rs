//! MetaLearn AI v4 Export Engines:
//! - Ink-saving Printable Exam Variants HTML generator (1:1 with `printableVariants.ts`, strict XSS escaping)
//! - 7-Bin Gradebook Statistics & Score Distribution (1:1 with `export.ts`)

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

/// Strictly escapes HTML special characters to prevent XSS (`&`, `<`, `>`, `"`, `'`).
pub fn escape_html(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 16);
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            other => out.push(other),
        }
    }
    out
}

fn section_heading(sec: &str) -> &str {
    match sec {
        "PART_I" => "PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn",
        "PART_II" => "PHẦN II. Câu trắc nghiệm đúng sai",
        "PART_III" => "PHẦN III. Câu trắc nghiệm trả lời ngắn",
        "PART_IV" => "PHẦN IV. Tự luận",
        other => other,
    }
}

#[derive(Debug, Clone, Deserialize, Default)]
struct PrintablePassage {
    #[serde(default)]
    id: String,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    content: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
struct PrintableTrueFalseItem {
    #[serde(default)]
    content: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
struct PrintableQuestion {
    #[serde(default)]
    section: Option<String>,
    #[serde(default)]
    question_type: Option<String>,
    #[serde(default)]
    content: String,
    #[serde(default)]
    passage_id: Option<String>,
    #[serde(default)]
    options: Vec<Value>,
    #[serde(default)]
    true_false_items: Vec<PrintableTrueFalseItem>,
}

#[derive(Debug, Clone, Deserialize, Default)]
struct PrintableVariant {
    #[serde(default)]
    code: Value,
    #[serde(default)]
    questions: Vec<PrintableQuestion>,
}

#[derive(Debug, Clone, Deserialize, Default)]
struct MasterKeyRow {
    #[serde(default)]
    question_number: usize,
    #[serde(default)]
    answers_by_code: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
struct PrintableVariantsInput {
    #[serde(default)]
    title: String,
    #[serde(default)]
    organization: Option<String>,
    #[serde(default, alias = "schoolYear")]
    school_year: Option<String>,
    #[serde(default)]
    subject: Option<String>,
    #[serde(default, alias = "durationMinutes")]
    duration_minutes: Option<f64>,
    #[serde(default)]
    codes: Vec<Value>,
    #[serde(default)]
    variants: Vec<PrintableVariant>,
    #[serde(default, alias = "masterMatrix")]
    master_answer_key_matrix: Vec<MasterKeyRow>,
    #[serde(default)]
    passages: Vec<PrintablePassage>,
}

fn val_to_str(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

pub fn export_printable_variants_html_impl(input_json: &str) -> String {
    let input: PrintableVariantsInput = serde_json::from_str(input_json).unwrap_or_default();

    let safe_title = escape_html(if input.title.trim().is_empty() {
        "ĐỀ KIỂM TRA"
    } else {
        &input.title
    });
    let safe_org = escape_html(
        input
            .organization
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("TRƯỜNG / ĐƠN VỊ TỔ CHỨC THI"),
    );
    let safe_year = escape_html(input.school_year.as_deref().unwrap_or(""));
    let safe_subject = escape_html(
        input
            .subject
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("Tổng hợp"),
    );
    let duration_label = match input.duration_minutes {
        Some(m) if m.is_finite() && m > 0.0 => {
            format!("{} phút (không kể thời gian phát đề)", m.round() as u64)
        }
        _ => "Không giới hạn".to_string(),
    };

    let codes: Vec<String> = if !input.codes.is_empty() {
        input.codes.iter().map(val_to_str).collect()
    } else {
        input.variants.iter().map(|v| val_to_str(&v.code)).collect()
    };

    let mut passage_by_id: HashMap<&str, &PrintablePassage> = HashMap::new();
    for p in &input.passages {
        if !p.id.is_empty() {
            passage_by_id.insert(p.id.as_str(), p);
        }
    }

    const SECTION_ORDER: &[&str] = &["PART_I", "PART_II", "PART_III", "PART_IV"];

    let mut variant_sections_html = String::with_capacity(input.variants.len() * 2048);
    for (v_idx, variant) in input.variants.iter().enumerate() {
        let code_str = val_to_str(&variant.code);
        let safe_code = escape_html(&code_str);

        let mut ordered_sec_keys: Vec<String> = Vec::new();
        for &sec in SECTION_ORDER {
            if variant
                .questions
                .iter()
                .any(|q| q.section.as_deref().unwrap_or("PART_I") == sec)
            {
                ordered_sec_keys.push(sec.to_string());
            }
        }
        for q in &variant.questions {
            let sec = q.section.as_deref().unwrap_or("PART_I");
            if !ordered_sec_keys.iter().any(|s| s == sec) {
                ordered_sec_keys.push(sec.to_string());
            }
        }

        let mut running_number = 0usize;
        let mut body_parts = String::new();
        for sec in &ordered_sec_keys {
            let sec_qs: Vec<&PrintableQuestion> = variant
                .questions
                .iter()
                .filter(|q| q.section.as_deref().unwrap_or("PART_I") == sec.as_str())
                .collect();
            if sec_qs.is_empty() {
                continue;
            }

            let mut rendered_passages: HashSet<&str> = HashSet::new();
            let mut q_html = String::new();

            for q in sec_qs {
                running_number += 1;
                let qt = q.question_type.as_deref().unwrap_or("MCQ_SINGLE");
                let mut passage_block = String::new();

                if let Some(pid) = q.passage_id.as_deref() {
                    if !pid.is_empty() && rendered_passages.insert(pid) {
                        if let Some(p) = passage_by_id.get(pid) {
                            let title_html = match p.title.as_deref() {
                                Some(t) if !t.is_empty() => {
                                    format!(r#"<div class="passage-title">{}</div>"#, escape_html(t))
                                }
                                _ => String::new(),
                            };
                            let content_html = escape_html(&p.content).replace('\n', "<br/>");
                            passage_block = format!(
                                r#"<div class="passage-box">{title_html}<div class="passage-content">{content_html}</div></div>"#
                            );
                        }
                    }
                }

                let mut body_options = String::new();
                if qt == "MCQ_SINGLE" && !q.options.is_empty() {
                    let opt_strs: Vec<String> = q.options.iter().map(val_to_str).collect();
                    let cols = if opt_strs.iter().all(|o| o.chars().count() <= 28) {
                        "options-grid-4"
                    } else {
                        "options-grid-2"
                    };
                    body_options.push_str(&format!(r#"<div class="{cols}">"#));
                    for (oi, opt) in opt_strs.iter().enumerate() {
                        let letter = char::from(b'A' + (oi.min(25) as u8));
                        body_options.push_str(&format!(
                            r#"<div class="opt-item"><strong>{letter}.</strong> {}</div>"#,
                            escape_html(opt)
                        ));
                    }
                    body_options.push_str("</div>");
                } else if qt == "TRUE_FALSE_GROUP" && !q.true_false_items.is_empty() {
                    body_options.push_str(r#"<div class="tf-list">"#);
                    for (si, stmt) in q.true_false_items.iter().enumerate() {
                        let letter = char::from(b'a' + (si.min(25) as u8));
                        body_options.push_str(&format!(
                            r#"<div class="tf-item"><strong>{letter})</strong> {}</div>"#,
                            escape_html(&stmt.content)
                        ));
                    }
                    body_options.push_str("</div>");
                } else if qt == "SHORT_ANSWER" {
                    body_options.push_str(
                        r#"<div class="answer-line">Trả lời: ........................................................................</div>"#,
                    );
                } else if qt == "ESSAY" {
                    body_options
                        .push_str(r#"<div class="essay-lines"><div></div><div></div><div></div></div>"#);
                }

                let stem_html = escape_html(&q.content).replace('\n', "<br/>");
                q_html.push_str(&format!(
                    r#"{passage_block}<div class="q-item"><div class="q-stem"><strong>Câu {running_number}.</strong> {stem_html}</div>{body_options}</div>"#
                ));
            }

            body_parts.push_str(&format!(
                r#"<div class="section-block"><h3 class="section-title">{}</h3>{q_html}</div>"#,
                escape_html(section_heading(sec))
            ));
        }

        let pb_class = if v_idx > 0 { "page-break" } else { "" };
        let year_suffix = if safe_year.is_empty() {
            String::new()
        } else {
            format!(" · NĂM HỌC {safe_year}")
        };
        let safe_dur = escape_html(&duration_label);

        variant_sections_html.push_str(&format!(
            r#"
        <section class="exam-sheet {pb_class}">
          <header class="exam-header">
            <div class="hdr-left">
              <div class="org-name">{safe_org}</div>
              <div class="sub-line">ĐỀ CHÍNH THỨC{year_suffix}</div>
              <div class="code-box">MÃ ĐỀ: {safe_code}</div>
            </div>
            <div class="hdr-right">
              <div class="exam-title">{safe_title}</div>
              <div class="exam-meta">Môn: <strong>{safe_subject}</strong></div>
              <div class="exam-meta">Thời gian làm bài: {safe_dur}</div>
            </div>
          </header>
          <div class="student-info">
            <span>Họ và tên thí sinh: ................................................................</span>
            <span>Số báo danh: ........................</span>
          </div>
          {body_parts}
          <div class="end-mark">--- HẾT (MÃ ĐỀ {safe_code}) ---</div>
        </section>"#
        ));
    }

    let safe_codes_th: String = codes
        .iter()
        .map(|c| format!("<th>Mã {}</th>", escape_html(c)))
        .collect();

    let mut master_rows_html = String::new();
    for (idx, row) in input.master_answer_key_matrix.iter().enumerate() {
        let q_num = if row.question_number > 0 {
            row.question_number
        } else {
            idx + 1
        };
        let cells: String = codes
            .iter()
            .map(|c| {
                let ans = row
                    .answers_by_code
                    .get(c)
                    .map(String::as_str)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("—");
                format!("<td>{}</td>", escape_html(ans))
            })
            .collect();
        master_rows_html.push_str(&format!(
            r#"<tr><td class="num-col">{q_num}</td>{cells}</tr>"#
        ));
    }

    let code_count = codes.len();
    let subj_meta = if safe_subject.is_empty() {
        String::new()
    } else {
        format!(" · Môn: {safe_subject}")
    };

    format!(
        r#"<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>{safe_title} — Bộ {code_count} Mã Đề In Giấy</title>
  <style>
    @page {{ size: A4; margin: 14mm 15mm; }}
    * {{ box-sizing: border-box; }}
    body {{
      font-family: "Times New Roman", Georgia, serif;
      font-size: 12pt;
      line-height: 1.45;
      color: #000000;
      background: #ffffff;
      margin: 0;
      padding: 16px;
    }}
    .print-toolbar {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      margin-bottom: 18px;
      border: 1px solid #000;
      background: #fff;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 13px;
    }}
    .print-btn {{
      border: 1.5px solid #000;
      background: #000;
      color: #fff;
      padding: 6px 14px;
      font-weight: 600;
      cursor: pointer;
    }}
    .page-break {{ page-break-before: always; break-before: page; }}
    .exam-sheet {{ max-width: 190mm; margin: 0 auto 24px auto; }}
    .exam-header {{
      display: flex;
      justify-content: space-between;
      gap: 16px;
      border-bottom: 1.5px solid #000;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }}
    .hdr-left, .hdr-right {{ width: 50%; text-align: center; }}
    .org-name, .exam-title {{ font-weight: bold; text-transform: uppercase; font-size: 12.5pt; }}
    .sub-line, .exam-meta {{ font-size: 11pt; margin-top: 2px; }}
    .code-box {{
      display: inline-block;
      margin-top: 6px;
      padding: 2px 10px;
      border: 1.5px solid #000;
      font-weight: bold;
      font-size: 11.5pt;
    }}
    .student-info {{ display: flex; justify-content: space-between; gap: 12px; font-size: 11.5pt; margin-bottom: 12px; }}
    .section-title {{ font-size: 12pt; font-weight: bold; margin: 12px 0 6px 0; text-transform: uppercase; }}
    .passage-box {{ border: 1px solid #000; padding: 8px 10px; margin: 8px 0 10px 0; page-break-inside: avoid; }}
    .passage-title {{ font-weight: bold; margin-bottom: 4px; }}
    .q-item {{ margin-bottom: 9px; page-break-inside: avoid; }}
    .q-stem {{ margin-bottom: 4px; }}
    .options-grid-4 {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px 10px; padding-left: 14px; }}
    .options-grid-2 {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px 14px; padding-left: 14px; }}
    .tf-list {{ padding-left: 16px; }}
    .tf-item {{ margin: 2px 0; }}
    .answer-line {{ padding-left: 14px; margin-top: 4px; font-style: italic; }}
    .essay-lines div {{ border-bottom: 1px dotted #000; height: 22px; margin: 4px 0; }}
    .end-mark {{ text-align: center; font-weight: bold; margin-top: 16px; font-size: 11pt; }}
    .answer-key-table {{ width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11pt; }}
    .answer-key-table th, .answer-key-table td {{ border: 1px solid #000; padding: 5px 6px; text-align: center; }}
    .answer-key-table th {{ font-weight: bold; background: #fff; }}
    .num-col {{ font-weight: bold; width: 56px; }}
    @media print {{
      body {{ padding: 0; }}
      .print-toolbar {{ display: none !important; }}
    }}
  </style>
</head>
<body>
  <div class="print-toolbar">
    <span><strong>{safe_title}</strong> — Bộ {code_count} mã đề đen-trắng tiết kiệm mực + Bảng đáp án tổng hợp</span>
    <button type="button" class="print-btn" onclick="window.print()">In / Lưu PDF</button>
  </div>
  {variant_sections_html}
  <section class="exam-sheet page-break">
    <h2 style="text-align:center; text-transform:uppercase; font-size:14pt; margin:0 0 4px 0;">
      BẢNG ĐÁP ÁN TỔNG HỢP ({code_count} MÃ ĐỀ)
    </h2>
    <p style="text-align:center; margin:0 0 10px 0; font-size:11.5pt;">
      {safe_title}{subj_meta}
    </p>
    <table class="answer-key-table">
      <thead>
        <tr>
          <th class="num-col">Câu</th>
          {safe_codes_th}
        </tr>
      </thead>
      <tbody>
        {master_rows_html}
      </tbody>
    </table>
  </section>
</body>
</html>"#
    )
}

// ============================================================================
// 2. Gradebook Stats & 7-Bin Score Distribution (1:1 parity with export.ts)
// ============================================================================

#[derive(Debug, Clone, Serialize)]
pub struct ScoreDistributionBucket {
    pub range: &'static str,
    pub count: usize,
    pub percentage: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GradebookStatsSummary {
    pub total_count: usize,
    pub average: f64,
    pub median: f64,
    pub max: f64,
    pub min: f64,
    pub pass_count: usize,
    pub pass_rate_pct: f64,
    pub excellent_count: usize,
    pub excellent_rate_pct: f64,
    pub distribution: Vec<ScoreDistributionBucket>,
}

const BUCKET_RANGES: &[&str] = &["0–2", "2–4", "4–5", "5–6.5", "6.5–8", "8–9", "9–10"];

fn round2(n: f64) -> f64 {
    if n.is_finite() {
        (n * 100.0).round() / 100.0
    } else {
        0.0
    }
}

fn round1(n: f64) -> f64 {
    if n.is_finite() {
        (n * 10.0).round() / 10.0
    } else {
        0.0
    }
}

fn score_bucket_idx(s: f64) -> usize {
    if s < 2.0 {
        0
    } else if s < 4.0 {
        1
    } else if s < 5.0 {
        2
    } else if s < 6.5 {
        3
    } else if s < 8.0 {
        4
    } else if s < 9.0 {
        5
    } else {
        6
    }
}

pub fn export_gradebook_stats_json_impl(scores_json: &str) -> String {
    let raw: Vec<Value> = serde_json::from_str(scores_json).unwrap_or_default();
    let mut scores: Vec<f64> = raw
        .into_iter()
        .filter_map(|v| v.as_f64())
        .filter(|n| n.is_finite())
        .collect();
    scores.sort_by(|a, b| a.total_cmp(b));

    let total_count = scores.len();
    if total_count == 0 {
        let empty = GradebookStatsSummary {
            total_count: 0,
            average: 0.0,
            median: 0.0,
            max: 0.0,
            min: 0.0,
            pass_count: 0,
            pass_rate_pct: 0.0,
            excellent_count: 0,
            excellent_rate_pct: 0.0,
            distribution: BUCKET_RANGES
                .iter()
                .map(|&range| ScoreDistributionBucket {
                    range,
                    count: 0,
                    percentage: 0.0,
                })
                .collect(),
        };
        return serde_json::to_string(&empty).unwrap_or_else(|_| "{}".into());
    }

    let sum: f64 = scores.iter().sum();
    let average = round2(sum / total_count as f64);
    let mid = total_count / 2;
    let median = round2(if total_count % 2 == 1 {
        scores[mid]
    } else {
        (scores[mid - 1] + scores[mid]) / 2.0
    });
    let min = round2(scores[0]);
    let max = round2(scores[total_count - 1]);

    let mut pass_count = 0usize;
    let mut excellent_count = 0usize;
    let mut counts = [0usize; 7];

    for &s in &scores {
        if s >= 5.0 {
            pass_count += 1;
        }
        if s >= 8.0 {
            excellent_count += 1;
        }
        counts[score_bucket_idx(s)] += 1;
    }

    let distribution = BUCKET_RANGES
        .iter()
        .enumerate()
        .map(|(i, &range)| ScoreDistributionBucket {
            range,
            count: counts[i],
            percentage: round1((counts[i] as f64 / total_count as f64) * 100.0),
        })
        .collect();

    let summary = GradebookStatsSummary {
        total_count,
        average,
        median,
        max,
        min,
        pass_count,
        pass_rate_pct: round1((pass_count as f64 / total_count as f64) * 100.0),
        excellent_count,
        excellent_rate_pct: round1((excellent_count as f64 / total_count as f64) * 100.0),
        distribution,
    };

    serde_json::to_string(&summary).unwrap_or_else(|_| "{}".into())
}
