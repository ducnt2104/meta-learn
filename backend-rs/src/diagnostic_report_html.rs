//! Print-Ready A4 Student Diagnostic & Study Plan HTML Report Compiler.
//!
//! Transforms `AttemptDiagnosticReport` into a standalone, zero-XSS A4 HTML report
//! with inline SVG Topic Mastery chart, GDPT 4-Part breakdown table, Bloom cognitive matrix,
//! pacing & proctor summary, and natural plain-Vietnamese next-step recommendations.

use crate::diagnostic_engine::AttemptDiagnosticReport;
use crate::export_engine::escape_html;
use std::f64::consts::PI;

fn render_topic_svg_chart(report: &AttemptDiagnosticReport) -> String {
    let topics = &report.topic_breakdown;
    if topics.is_empty() {
        return String::new();
    }
    if topics.len() >= 3 && topics.len() <= 8 {
        let sz = 280.0;
        let cx = sz * 0.5;
        let cy = sz * 0.5;
        let radius = 92.0;
        let n = topics.len();
        let mut svg = format!(
            r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {sz} {sz}" width="260" height="260" role="img" aria-label="Biểu đồ mức độ nắm vững chủ đề">"##
        );
        for ring in 1..=4 {
            let r = radius * (ring as f64) / 4.0;
            let mut pts = String::new();
            for i in 0..n {
                let ang = -PI * 0.5 + 2.0 * PI * (i as f64) / (n as f64);
                if i > 0 {
                    pts.push(' ');
                }
                pts.push_str(&format!("{:.1},{:.1}", cx + r * ang.cos(), cy + r * ang.sin()));
            }
            svg.push_str(&format!(
                r##"<polygon points="{pts}" fill="none" stroke="#cbd5e1" stroke-width="1"/>"##
            ));
        }
        let mut data_pts = String::new();
        for (i, t) in topics.iter().enumerate() {
            let ang = -PI * 0.5 + 2.0 * PI * (i as f64) / (n as f64);
            let frac = (t.accuracy_pct / 100.0).clamp(0.05, 1.0);
            let px = cx + radius * frac * ang.cos();
            let py = cy + radius * frac * ang.sin();
            if i > 0 {
                data_pts.push(' ');
            }
            data_pts.push_str(&format!("{px:.1},{py:.1}"));
            let lx = cx + (radius + 20.0) * ang.cos();
            let ly = cy + (radius + 18.0) * ang.sin() + 4.0;
            let anchor = if ang.cos() > 0.2 {
                "start"
            } else if ang.cos() < -0.2 {
                "end"
            } else {
                "middle"
            };
            let short_lbl: String = t.topic.chars().take(16).collect();
            svg.push_str(&format!(
                r##"<line x1="{cx:.1}" y1="{cy:.1}" x2="{:.1}" y2="{:.1}" stroke="#e2e8f0" stroke-width="1"/><text x="{lx:.1}" y="{ly:.1}" text-anchor="{anchor}" fill="#0f172a" font-size="10" font-weight="600" font-family="sans-serif">{}</text>"##,
                cx + radius * ang.cos(),
                cy + radius * ang.sin(),
                escape_html(&short_lbl)
            ));
        }
        svg.push_str(&format!(
            r##"<polygon points="{data_pts}" fill="rgba(79,70,229,0.20)" stroke="#4f46e5" stroke-width="2.2"/></svg>"##
        ));
        return svg;
    }

    let rows = topics.len().min(12);
    let h = 20 + rows * 30;
    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 {h}" width="100%" height="{h}">"##
    );
    for (idx, t) in topics.iter().take(12).enumerate() {
        let y = 12 + idx * 30;
        let pct = t.accuracy_pct.clamp(0.0, 100.0);
        let fill = if pct < 60.0 {
            "#ef4444"
        } else if pct < 80.0 {
            "#f59e0b"
        } else {
            "#10b981"
        };
        let bw = (pct / 100.0) * 320.0;
        svg.push_str(&format!(
            r##"<text x="4" y="{}" fill="#0f172a" font-size="11" font-family="sans-serif">{}</text><rect x="180" y="{}" width="320" height="12" rx="4" fill="#e2e8f0"/><rect x="180" y="{}" width="{bw:.1}" height="12" rx="4" fill="{fill}"/><text x="510" y="{}" fill="#334155" font-size="11" font-family="monospace">{pct:.0}%</text>"##,
            y + 11,
            escape_html(&t.topic.chars().take(24).collect::<String>()),
            y + 2,
            y + 2,
            y + 12
        ));
    }
    svg.push_str("</svg>");
    svg
}

/// Renders a complete, print-ready A4 HTML diagnostic report with strict XSS escaping.
pub fn render_diagnostic_report_html(report: &AttemptDiagnosticReport) -> String {
    let title = escape_html(&report.exam_title);
    let subject = escape_html(&report.subject);
    let headline = escape_html(&report.headline_vi);
    let pace_txt = escape_html(&report.pacing.avg_pace_vi);
    let total_dur_txt = escape_html(&report.pacing.total_time_vi);
    let chart_svg = render_topic_svg_chart(report);

    let mut html = String::with_capacity(8192);
    html.push_str("<!DOCTYPE html><html lang=\"vi\"><head><meta charset=\"utf-8\">");
    html.push_str(&format!("<title>Báo cáo Phân tích Bài làm — {title}</title>"));
    html.push_str(
        "<style>\
        @page{size:A4;margin:14mm;}\
        body{font-family:'Segoe UI',Inter,Arial,sans-serif;color:#0f172a;background:#fff;margin:0;padding:24px;line-height:1.5;}\
        .sheet{max-width:820px;margin:0 auto;}\
        header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;}\
        h1{margin:0;font-size:20px;color:#0f172a;}\
        .meta{font-size:13px;color:#475569;margin-top:4px;}\
        .score-pill{font-size:26px;font-weight:800;color:#4f46e5;text-align:right;}\
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:18px;}\
        .card{border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;}\
        .card-label{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;}\
        .card-val{font-size:17px;font-weight:700;margin-top:4px;}\
        h2{font-size:15px;margin:18px 0 8px;border-left:4px solid #4f46e5;padding-left:8px;}\
        table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;}\
        th,td{border:1px solid #cbd5e1;padding:7px 10px;text-align:left;}\
        th{background:#f1f5f9;font-weight:700;}\
        .weak{color:#dc2626;font-weight:700;}\
        .strong{color:#059669;font-weight:700;}\
        .chart-wrap{display:flex;justify-content:center;padding:8px 0;}\
        ul{margin:6px 0;padding-left:20px;font-size:13px;}\
        @media print{body{padding:0;}.no-print{display:none;}}\
        </style></head><body><div class=\"sheet\">",
    );

    html.push_str(&format!(
        "<header><div><h1>Báo cáo Phân tích Kết quả Học tập</h1>\
        <div class=\"meta\">Đề thi: <strong>{title}</strong> · Môn: {subject}</div>\
        <div class=\"meta\">{headline}</div></div>\
        <div class=\"score-pill\">{:.2} / {:.1}<div class=\"meta\">Đúng {}/{} câu ({:.1}%)</div></div></header>",
        report.score,
        report.max_score.max(1.0),
        report.correct_count,
        report.total_questions,
        report.overall_accuracy_pct
    ));

    html.push_str(&format!(
        "<div class=\"grid\">\
        <div class=\"card\"><div class=\"card-label\">Tổng thời gian</div><div class=\"card-val\">{total_dur_txt}</div></div>\
        <div class=\"card\"><div class=\"card-label\">Nhịp độ trung bình</div><div class=\"card-val\">{pace_txt}</div></div>\
        <div class=\"card\"><div class=\"card-label\">Chủ đề cần củng cố</div><div class=\"card-val\">{} chủ đề</div></div>\
        </div>",
        report.weak_topics.len()
    ));

    if !chart_svg.is_empty() {
        html.push_str("<h2>1. Tổng quan Mức độ Nắm vững theo Chủ đề</h2>");
        html.push_str(&format!("<div class=\"chart-wrap\">{chart_svg}</div>"));
    }

    html.push_str("<h2>2. Chi tiết theo Chủ đề Kiến thức</h2><table><thead><tr><th>Chủ đề</th><th>Đúng / Tổng</th><th>Tỉ lệ chính xác</th><th>Đánh giá</th></tr></thead><tbody>");
    for t in &report.topic_breakdown {
        let cls = if t.is_weak {
            "weak"
        } else if t.accuracy_pct >= 80.0 {
            "strong"
        } else {
            ""
        };
        html.push_str(&format!(
            "<tr><td>{}</td><td>{}/{}</td><td class=\"{cls}\">{:.1}%</td><td>{}</td></tr>",
            escape_html(&t.topic),
            t.correct_count,
            t.total_count,
            t.accuracy_pct,
            escape_html(&t.mastery_label_vi)
        ));
    }
    html.push_str("</tbody></table>");

    html.push_str("<h2>3. Phân bổ theo Dạng Câu hỏi & Mức độ Nhận thức</h2><table><thead><tr><th>Nhóm đánh giá</th><th>Đúng / Tổng</th><th>Tỉ lệ chính xác</th></tr></thead><tbody>");
    for qt in &report.question_type_breakdown {
        if !qt.present_in_exam {
            continue;
        }
        html.push_str(&format!(
            "<tr><td>{}</td><td>{}/{}</td><td>{:.1}%</td></tr>",
            escape_html(&qt.label_vi),
            qt.correct_count,
            qt.total_count,
            qt.accuracy_pct
        ));
    }
    for bl in &report.bloom_breakdown {
        if !bl.present_in_exam {
            continue;
        }
        html.push_str(&format!(
            "<tr><td>Mức độ: {}</td><td>{}/{}</td><td>{:.1}%</td></tr>",
            escape_html(&bl.label_vi),
            bl.correct_count,
            bl.total_count,
            bl.accuracy_pct
        ));
    }
    html.push_str("</tbody></table>");

    if !report.recommendations.is_empty() {
        html.push_str("<h2>4. Lộ trình Ôn tập Đề xuất</h2><ul>");
        for rec in &report.recommendations {
            html.push_str(&format!(
                "<li><strong>{}</strong> — {}</li>",
                escape_html(&rec.title_vi),
                escape_html(&rec.detail_vi)
            ));
        }
        html.push_str("</ul>");
    }

    html.push_str("</div></body></html>");
    html
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::diagnostic_engine::build_attempt_diagnostic_report;
    use crate::models::{
        CognitiveLevel, ExamMode, ExamSection, GradedBy, GradingStatus, QuestionTiming,
        QuestionType, Submission, SubmissionDetail,
    };

    #[test]
    fn renders_xss_safe_diagnostic_html_with_svg_and_print_styles() {
        let make_detail = |qid: &str, topic: &str, ok: bool| SubmissionDetail {
            question_id: qid.into(),
            selected_index: Some(if ok { 0 } else { 1 }),
            correct_index: 0,
            is_correct: ok,
            explanation: String::new(),
            content: "Nội dung câu hỏi".into(),
            options: vec!["A".into(), "B".into()],
            question_type: QuestionType::McqSingle,
            section: ExamSection::PartI,
            cognitive_level: CognitiveLevel::Remember,
            topic_tag: topic.into(),
            awarded_points_centi: if ok { 250 } else { 0 },
            max_points_centi: 250,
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
        };

        let sub = Submission {
            id: "s_diag_1".into(),
            exam_id: "e_diag_1".into(),
            attempt_id: None,
            exam_title: "Đề Toán <script>alert(1)</script>".into(),
            subject: "Toán học".into(),
            share_code: "TOAN12".into(),
            student_id: Some("u1".into()),
            guest_session_id: None,
            student_name: "Nguyễn An".into(),
            class_name: "12A1".into(),
            answers: Vec::new(),
            question_timings: vec![
                QuestionTiming { question_id: "q1".into(), time_ms: 25_000 },
                QuestionTiming { question_id: "q2".into(), time_ms: 45_000 },
                QuestionTiming { question_id: "q3".into(), time_ms: 35_000 },
            ],
            score: 6.67,
            correct_count: 2,
            total_questions: 3,
            time_spent_seconds: 105,
            tab_switch_count: 0,
            is_late: false,
            client_id: None,
            submitted_at: "2026-12-26T00:00:00Z".into(),
            schema_version: 2,
            total_score_centi: Some(500),
            max_score_centi: Some(750),
            duration_ms: 105_000,
            submitted_at_ms: 1766700000000,
            status: GradingStatus::Graded,
            graded_by: GradedBy::Auto,
            exam_mode: ExamMode::Exam,
            sub_exam_code: None,
            snapshot_id: None,
            question_ids: vec!["q1".into(), "q2".into(), "q3".into()],
            total_score_snapshot: Some(7.5),
            section_scores: Vec::new(),
            question_results: vec![
                make_detail("q1", "Hàm số", true),
                make_detail("q2", "Tích phân", false),
                make_detail("q3", "Hình học", true),
            ],
            cheat_logs: Vec::new(),
            variant_snapshot: None,
        };

        let rep = build_attempt_diagnostic_report(&sub, None, None, None);
        let html = render_diagnostic_report_html(&rep);
        assert!(html.contains("@media print"));
        assert!(html.contains("<svg"));
        assert!(!html.contains("<script>"));
        assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
    }
}
