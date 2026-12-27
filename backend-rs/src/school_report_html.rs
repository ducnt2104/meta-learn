//! Print-Ready A4 Vietnamese Class Academic Summary & Parent-Teacher Progress Slip Renderer
//! (`school_report_html`).
//!
//! Compiles `ClassroomLearningInsightsReport` into a standalone, zero-script, zero-XSS,
//! print-optimized A4 HTML report with:
//! - School / Class official header and KPI summary strip
//! - Inline vector SVG 5-tier academic distribution chart (compiled natively in Rust)
//! - Assignment completion & average-score breakdown table
//! - Full class roster triage table (highlighting students needing timely support)
//! - Optional individual Parent-Teacher Progress Slips (`Phiếu Nhận xét Học tập Cá nhân`)
//!   with clean CSS `@page` page-break boundaries and signature blocks.
//!
//! 100% plain Vietnamese pedagogical copy — zero internal technical jargon.

use crate::classroom_insights_engine::{
    AcademicTierBucket, ClassroomLearningInsightsReport, StudentCohortInsight,
};

fn esc_html(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() + 16);
    for ch in raw.chars() {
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

fn render_distribution_bar_svg(buckets: &[AcademicTierBucket]) -> String {
    let w = 660.0_f64;
    let h = 195.0_f64;
    let pad_l = 42.0_f64;
    let pad_r = 18.0_f64;
    let pad_t = 22.0_f64;
    let pad_b = 42.0_f64;
    let pw = w - pad_l - pad_r;
    let ph = h - pad_t - pad_b;

    let max_cnt = buckets.iter().map(|b| b.count).max().unwrap_or(1).max(1) as f64;
    let colors = ["#059669", "#2563eb", "#0ea5e9", "#d97706", "#e11d48"];

    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0} {h:.0}" width="100%" height="195" role="img" aria-label="Biểu đồ phân bố học lực lớp"><rect width="{w:.0}" height="{h:.0}" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>"##
    );

    for step in 0..=4 {
        let frac = step as f64 / 4.0;
        let gy = pad_t + ph - frac * ph;
        let tick = (max_cnt * frac).round();
        svg.push_str(&format!(
            r##"<line x1="{pad_l:.1}" y1="{gy:.1}" x2="{:.1}" y2="{gy:.1}" stroke="#e2e8f0" stroke-dasharray="3 3"/><text x="{:.1}" y="{:.1}" text-anchor="end" fill="#64748b" font-size="10" font-family="system-ui,sans-serif">{tick:.0}</text>"##,
            pad_l + pw,
            pad_l - 7.0,
            gy + 3.5
        ));
    }

    let n = buckets.len().max(1);
    let slot_w = pw / (n as f64);
    let bar_w = (slot_w * 0.56).clamp(24.0, 74.0);

    for (i, b) in buckets.iter().enumerate() {
        let bh = ((b.count as f64) / max_cnt) * ph;
        let bx = pad_l + (i as f64) * slot_w + (slot_w - bar_w) * 0.5;
        let by = pad_t + ph - bh;
        let col = colors[i % colors.len()];
        let short_lbl = match b.tier_key {
            "xuat_sac" => "Xuất sắc",
            "gioi" => "Giỏi",
            "kha" => "Khá",
            "trung_binh" => "Trung bình",
            _ => "Cần cố gắng",
        };
        svg.push_str(&format!(
            r##"<rect x="{bx:.1}" y="{by:.1}" width="{bar_w:.1}" height="{:.1}" rx="4" fill="{col}"/><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="#0f172a" font-size="10.5" font-weight="700" font-family="system-ui,sans-serif">{} ({:.0}%)</text><text x="{:.1}" y="{:.1}" text-anchor="middle" fill="#334155" font-size="10.5" font-weight="600" font-family="system-ui,sans-serif">{short_lbl}</text>"##,
            bh.max(2.0),
            bx + bar_w * 0.5,
            (by - 5.0).max(12.0),
            b.count,
            b.pct,
            bx + bar_w * 0.5,
            pad_t + ph + 18.0
        ));
    }

    svg.push_str("</svg>");
    svg
}

fn risk_badge_html(stu: &StudentCohortInsight) -> String {
    let cls = match stu.risk_tier {
        "can_ho_tro_ngay" => "badge-danger",
        "can_theo_doi" => "badge-warn",
        _ => "badge-ok",
    };
    format!(
        r#"<span class="badge {cls}">{}</span>"#,
        esc_html(stu.risk_label_vi)
    )
}

fn format_opt_score(score: Option<f64>) -> String {
    match score {
        Some(v) => format!("{v:.2}"),
        None => "—".into(),
    }
}

fn format_opt_delta(delta: Option<f64>) -> String {
    match delta {
        Some(v) if v > 0.05 => format!("+{v:.2}"),
        Some(v) if v < -0.05 => format!("{v:.2}"),
        Some(_) => "Ổn định".into(),
        None => "—".into(),
    }
}

/// Renders a standalone, print-ready A4 HTML document summarizing classroom progress
/// and (when `include_slips` is true) individual parent-teacher progress slips.
pub fn render_class_summary_sheet_html(
    report: &ClassroomLearningInsightsReport,
    teacher_name: &str,
    subject: &str,
    school_year: &str,
    generated_date_vi: &str,
    include_slips: bool,
) -> String {
    let mut html = String::with_capacity(18_000);
    let class_title = esc_html(&report.class_name);
    let teacher_esc = esc_html(if teacher_name.trim().is_empty() {
        "Giáo viên phụ trách"
    } else {
        teacher_name.trim()
    });
    let subject_esc = esc_html(if subject.trim().is_empty() {
        "Tổng hợp"
    } else {
        subject.trim()
    });
    let year_esc = esc_html(if school_year.trim().is_empty() {
        "Năm học hiện tại"
    } else {
        school_year.trim()
    });
    let date_esc = esc_html(generated_date_vi);

    html.push_str(&format!(
        r##"<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Phiếu Tổng hợp Học tập — {class_title}</title>
<style>
  @page {{ size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; padding: 20px;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    color: #0f172a; background: #ffffff; line-height: 1.45; font-size: 12.5px;
  }}
  .page {{ max-width: 820px; margin: 0 auto; }}
  .header {{
    display: flex; justify-content: space-between; align-items: flex-start;
    border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;
  }}
  .header h1 {{ margin: 0 0 4px 0; font-size: 19px; letter-spacing: -0.01em; }}
  .muted {{ color: #475569; font-size: 11.5px; }}
  .kpi-grid {{
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px;
  }}
  .kpi-card {{
    border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc;
  }}
  .kpi-label {{ font-size: 10.5px; color: #475569; text-transform: uppercase; font-weight: 700; }}
  .kpi-val {{ font-size: 20px; font-weight: 800; color: #0f172a; margin-top: 2px; }}
  h2 {{
    font-size: 14px; margin: 18px 0 8px 0; padding-left: 8px;
    border-left: 3.5px solid #2563eb; color: #0f172a;
  }}
  table {{ width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 11.5px; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }}
  th {{ background: #f1f5f9; font-weight: 700; color: #1e293b; }}
  td.num, th.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
  td.ctr, th.ctr {{ text-align: center; }}
  .badge {{
    display: inline-block; padding: 2px 7px; border-radius: 999px;
    font-size: 10.5px; font-weight: 700; white-space: nowrap;
  }}
  .badge-ok {{ background: #dcfce7; color: #166534; }}
  .badge-warn {{ background: #fef3c7; color: #92400e; }}
  .badge-danger {{ background: #ffe4e6; color: #9f1239; }}
  .actions-box {{
    border: 1px solid #bfdbfe; background: #eff6ff; border-radius: 8px;
    padding: 10px 14px; margin-bottom: 16px;
  }}
  .actions-box ul {{ margin: 6px 0 0 18px; padding: 0; }}
  .actions-box li {{ margin-bottom: 4px; }}
  .sig-row {{
    display: flex; justify-content: space-between; margin-top: 26px; page-break-inside: avoid;
  }}
  .sig-box {{ width: 44%; text-align: center; }}
  .sig-line {{ margin-top: 48px; border-top: 1px dashed #94a3b8; padding-top: 4px; font-weight: 700; }}
  .slip-section {{ page-break-before: always; }}
  .slip-card {{
    border: 1.5px solid #94a3b8; border-radius: 10px; padding: 14px 16px;
    margin-bottom: 14px; page-break-inside: avoid;
  }}
  .slip-head {{
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 8px;
  }}
  .slip-grid {{
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 8px;
    font-size: 11px; background: #f8fafc; padding: 8px; border-radius: 6px;
  }}
  @media print {{
    body {{ padding: 0; }}
    .no-print {{ display: none !important; }}
  }}
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div>
      <h1>PHIẾU TỔNG HỢP TÌNH HÌNH HỌC TẬP LỚP {class_title}</h1>
      <div class="muted">Môn học: <strong>{subject_esc}</strong> · Năm học: <strong>{year_esc}</strong> · Giáo viên: <strong>{teacher_esc}</strong></div>
    </div>
    <div class="muted" style="text-align:right">
      <div>Ngày lập báo cáo: <strong>{date_esc}</strong></div>
      <div>Sĩ số: <strong>{}</strong> học sinh · <strong>{}</strong> bài giao</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">Điểm trung bình lớp</div>
      <div class="kpi-val">{}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Tỷ lệ hoàn thành bài</div>
      <div class="kpi-val">{:.1}%</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Học tập ổn định</div>
      <div class="kpi-val" style="color:#059669">{}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Cần hỗ trợ sớm</div>
      <div class="kpi-val" style="color:#e11d48">{}</div>
    </div>
  </div>
"##,
        report.total_students,
        report.total_assignments,
        format_opt_score(report.class_average_score_10),
        report.class_completion_rate_pct,
        report.thriving_count,
        report.at_risk_count
    ));

    // Priority actions box
    if !report.priority_actions_vi.is_empty() {
        html.push_str(r#"<div class="actions-box"><strong>Đề xuất ưu tiên cho lớp học:</strong><ul>"#);
        for act in &report.priority_actions_vi {
            html.push_str(&format!("<li>{}</li>", esc_html(act)));
        }
        html.push_str("</ul></div>");
    }

    // Inline Rust-compiled SVG 5-tier chart
    html.push_str("<h2>1. Biểu đồ phân bố học lực lớp</h2>");
    html.push_str(&render_distribution_bar_svg(&report.academic_distribution));

    // Assignment breakdown table
    html.push_str("<h2>2. Tiến độ hoàn thành theo từng bài giao</h2>");
    if report.assignment_insights.is_empty() {
        html.push_str(r#"<p class="muted">Lớp chưa có bài tập hoặc đề kiểm tra nào được giao.</p>"#);
    } else {
        html.push_str(
            r#"<table><thead><tr><th class="ctr">STT</th><th>Tên bài giao</th><th>Hình thức</th><th class="num">Đã nộp</th><th class="num">Nộp muộn</th><th class="num">Hoàn thành</th><th class="num">Điểm TB</th></tr></thead><tbody>"#,
        );
        for (i, a) in report.assignment_insights.iter().enumerate() {
            html.push_str(&format!(
                r#"<tr><td class="ctr">{}</td><td>{}</td><td>{}</td><td class="num">{}/{}</td><td class="num">{}</td><td class="num">{:.1}%</td><td class="num">{}</td></tr>"#,
                i + 1,
                esc_html(&a.title),
                esc_html(a.kind_label_vi),
                a.submitted_students,
                a.assigned_students,
                a.late_students,
                a.completion_rate_pct,
                format_opt_score(a.average_score_10)
            ));
        }
        html.push_str("</tbody></table>");
    }

    // Student roster table
    html.push_str("<h2>3. Bảng tổng hợp theo dõi từng học sinh</h2>");
    if report.student_insights.is_empty() {
        html.push_str(r#"<p class="muted">Lớp chưa có danh sách học sinh.</p>"#);
    } else {
        html.push_str(
            r#"<table><thead><tr><th class="ctr">STT</th><th>Họ và tên</th><th class="num">Hoàn thành</th><th class="num">Thiếu bài</th><th class="num">Điểm TB</th><th class="num">Xu hướng</th><th class="ctr">Phân loại</th><th>Gợi ý đồng hành</th></tr></thead><tbody>"#,
        );
        for (i, s) in report.student_insights.iter().enumerate() {
            html.push_str(&format!(
                r#"<tr><td class="ctr">{}</td><td><strong>{}</strong><div class="muted">@{}</div></td><td class="num">{}/{} ({:.0}%)</td><td class="num">{}</td><td class="num"><strong>{}</strong></td><td class="num">{}</td><td class="ctr">{}</td><td>{}</td></tr>"#,
                i + 1,
                esc_html(&s.full_name),
                esc_html(&s.username),
                s.submitted_count,
                s.assigned_count,
                s.completion_rate_pct,
                s.missing_count,
                format_opt_score(s.average_score_10),
                esc_html(&format_opt_delta(s.momentum_delta)),
                risk_badge_html(s),
                esc_html(&s.support_suggestion_vi)
            ));
        }
        html.push_str("</tbody></table>");
    }

    // Official signature block
    html.push_str(&format!(
        r#"<div class="sig-row">
  <div class="sig-box"><div class="muted">Xác nhận Ban giám hiệu / Tổ chuyên môn</div><div class="sig-line">Ký và ghi rõ họ tên</div></div>
  <div class="sig-box"><div class="muted">Người lập phiếu ({date_esc})</div><div class="sig-line">{teacher_esc}</div></div>
</div>"#
    ));

    // Optional individual parent-teacher progress slips
    if include_slips && !report.student_insights.is_empty() {
        html.push_str(r#"<div class="slip-section"><h2>4. Phiếu nhận xét cá nhân gửi Phụ huynh &amp; Học sinh</h2>"#);
        for s in &report.student_insights {
            html.push_str(&format!(
                r#"<div class="slip-card">
  <div class="slip-head">
    <div><strong>PHIẾU NHẬN XÉT HỌC TẬP — {}</strong> <span class="muted">(Lớp {class_title} · {subject_esc})</span></div>
    <div>{}</div>
  </div>
  <div class="slip-grid">
    <div><span class="muted">Điểm trung bình:</span><br/><strong>{}</strong></div>
    <div><span class="muted">Hoàn thành bài tập:</span><br/><strong>{}/{} ({:.0}%)</strong></div>
    <div><span class="muted">Nộp đúng hạn / Muộn:</span><br/><strong>{} / {}</strong></div>
    <div><span class="muted">Xu hướng điểm:</span><br/><strong>{}</strong></div>
  </div>
  <div><strong>Nhận xét &amp; hướng dẫn ôn tập:</strong> {}</div>
</div>"#,
                esc_html(&s.full_name),
                risk_badge_html(s),
                format_opt_score(s.average_score_10),
                s.submitted_count,
                s.assigned_count,
                s.completion_rate_pct,
                s.on_time_count,
                s.late_count,
                esc_html(&format_opt_delta(s.momentum_delta)),
                esc_html(&s.support_suggestion_vi)
            ));
        }
        html.push_str("</div>");
    }

    html.push_str("</div></body></html>");
    html
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::classroom_insights_engine::AssignmentInsightRow;

    #[test]
    fn renders_xss_safe_a4_class_summary_and_parent_slips() {
        let rep = ClassroomLearningInsightsReport {
            class_id: "c1".into(),
            class_name: r#"12A1 <script>alert("xss")</script>"#.into(),
            total_students: 2,
            total_assignments: 1,
            total_directives: 1,
            class_completion_rate_pct: 75.0,
            class_average_score_10: Some(7.85),
            at_risk_count: 1,
            watch_count: 0,
            thriving_count: 1,
            academic_distribution: vec![
                AcademicTierBucket { tier_key: "xuat_sac", label_vi: "Xuất sắc", count: 1, pct: 50.0 },
                AcademicTierBucket { tier_key: "can_co_gang", label_vi: "Cần cố gắng", count: 1, pct: 50.0 },
            ],
            assignment_insights: vec![AssignmentInsightRow {
                assignment_id: "a1".into(),
                title: "Kiểm tra chương 1".into(),
                kind_label_vi: "Đề kiểm tra",
                assigned_students: 2,
                submitted_students: 2,
                late_students: 0,
                completion_rate_pct: 100.0,
                average_score_10: Some(7.85),
            }],
            student_insights: vec![StudentCohortInsight {
                student_id: "u1".into(),
                full_name: "Nguyễn <img src=x onerror=alert(1)> An".into(),
                username: "an12a1".into(),
                assigned_count: 1,
                submitted_count: 1,
                on_time_count: 1,
                late_count: 0,
                missing_count: 0,
                completion_rate_pct: 100.0,
                directive_ack_rate_pct: 100.0,
                average_score_10: Some(9.2),
                momentum_delta: Some(0.6),
                risk_tier: "vung_vang",
                risk_label_vi: "Học tập ổn định",
                support_suggestion_vi: "Duy trì phong độ tốt.".into(),
            }],
            priority_actions_vi: vec!["Hỗ trợ 1 học sinh cần củng cố kiến thức.".into()],
        };

        let html = render_class_summary_sheet_html(
            &rep,
            "Cô Lan",
            "Toán học",
            "2026–2027",
            "27/12/2026",
            true,
        );
        assert!(html.starts_with("<!DOCTYPE html>"));
        assert!(html.contains("<svg"));
        assert!(!html.contains("<script>"));
        assert!(!html.contains("<img src=x"));
        assert!(html.contains("&lt;script&gt;"));
        assert!(html.contains("PHIẾU NHẬN XÉT HỌC TẬP"));
        for bad in ["WASM", "MongoDB", "FPS", "JWT", "Azota", "BKT", "FSRS"] {
            assert!(!html.contains(bad), "Forbidden term {bad}");
        }
    }
}
