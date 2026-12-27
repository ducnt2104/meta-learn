//! Vietnamese Prosody (Bằng–Trắc Tone Classifier) & Literature Mindmap Profile Builder.
//! Migrated 100% from frontend/src/components/labs/engines/LitMindmapStudioEngine.tsx.
//! Strictly guarantees ZERO "Tây Tiến" content leaks to unrelated literary works!

use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, Serialize)]
pub struct ArcNode {
    pub id: String,
    pub stage: String,
    pub title: String,
    pub tension: u32,
    pub detail: String,
    pub quote: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CharNode {
    pub id: String,
    pub name: String,
    pub role: String,
    pub traits: String,
    pub x: i32,
    pub y: i32,
    pub color: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CharEdge {
    pub from: String,
    pub to: String,
    pub relation: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PoemWord {
    pub text: String,
    pub tone: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rhyme: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub caesura_after: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PoemLine {
    pub words: Vec<PoemWord>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RhetoricSpan {
    pub id: String,
    pub phrase: String,
    pub device: String,
    pub effect: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LitProfile {
    pub arc_nodes: Vec<ArcNode>,
    pub char_nodes: Vec<CharNode>,
    pub char_edges: Vec<CharEdge>,
    pub poem_lines: Vec<PoemLine>,
    pub rhetorics: Vec<RhetoricSpan>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LitParamOption {
    #[serde(default)]
    pub label: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LitParamSpec {
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub options: Option<Vec<LitParamOption>>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LitGuidedStep {
    #[serde(default)]
    pub instruction: String,
    #[serde(default)]
    pub hint: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LitMicroQuiz {
    #[serde(default)]
    pub question: String,
    #[serde(default)]
    pub explanation: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct LitItemInput {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub grade: u8,
    #[serde(default)]
    pub chapter: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub preset_params: Vec<LitParamSpec>,
    #[serde(default)]
    pub guided_experiment_steps: Vec<LitGuidedStep>,
    #[serde(default)]
    pub interactive_micro_quiz: Vec<LitMicroQuiz>,
}

/// Classifies a Vietnamese syllable into Bằng ("B") or Trắc ("T") tone.
pub fn classify_vi_tone(raw_word: &str) -> &'static str {
    let trimmed = raw_word.trim_matches(|c: char| !c.is_alphabetic());
    if trimmed.is_empty() {
        return "B";
    }
    let clean = trimmed.to_lowercase();
    // Combining acute (\u0301), hook above (\u0309), tilde (\u0303), dot below (\u0323) => Trắc
    for ch in clean.nfd() {
        if matches!(ch, '\u{0301}' | '\u{0309}' | '\u{0303}' | '\u{0323}') {
            return "T";
        }
    }
    // Closed stop codas (c, ch, p, t) are always Trắc in Vietnamese prosody
    if clean.ends_with("ch")
        || clean.ends_with('c')
        || clean.ends_with('p')
        || clean.ends_with('t')
    {
        return "T";
    }
    "B"
}

pub fn build_poem_line_from_text(line: &str, caesura_positions: &[usize]) -> PoemLine {
    let tokens: Vec<&str> = line.split_whitespace().filter(|w| !w.is_empty()).collect();
    let last_idx = tokens.len().saturating_sub(1);
    let words = tokens
        .into_iter()
        .enumerate()
        .map(|(idx, text)| PoemWord {
            text: text.to_string(),
            tone: classify_vi_tone(text),
            rhyme: Some(idx == last_idx),
            caesura_after: Some(caesura_positions.contains(&idx)),
        })
        .collect();
    PoemLine { words }
}

fn is_tay_tien_work(item: &LitItemInput) -> bool {
    let haystack = format!("{} {}", item.id, item.title).to_lowercase();
    haystack.contains("tây tiến")
        || haystack.contains("tay-tien")
        || haystack.contains("tay tien")
        || haystack.contains("quang dũng")
}

fn extract_short_work_title(title: &str) -> String {
    let first = title
        .split(['—', '–', '-'])
        .next()
        .unwrap_or(title)
        .trim();
    if first.chars().count() >= 3 {
        first.to_string()
    } else {
        title.trim().to_string()
    }
}

fn strip_leading_number_dot(label: &str) -> String {
    let s = label.trim();
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
    }
    if i > 0 && i < bytes.len() && bytes[i] == b'.' {
        s[i + 1..].trim().to_string()
    } else {
        s.to_string()
    }
}

fn truncate_chars(s: &str, max_chars: usize) -> String {
    s.chars().take(max_chars).collect()
}

pub fn build_lit_profile(item: &LitItemInput) -> LitProfile {
    let s = format!("{} {}", item.id, item.title).to_lowercase();
    let short_title = extract_short_work_title(&item.title);
    let tay_tien = is_tay_tien_work(item);
    let is_truyen_kieu =
        s.contains("truyện kiều") || s.contains("truyen-kieu") || s.contains("nguyễn du");
    let is_chi_pheo = s.contains("chí phèo") || s.contains("chi-pheo");
    let is_vo_nhat = s.contains("vợ nhặt") || s.contains("vo-nhat");

    let stage_select_param = item.preset_params.iter().find(|p| {
        p.kind.as_deref() == Some("select")
            && p.options.as_ref().map(|o| o.len() >= 3).unwrap_or(false)
    });

    let stage_names = ["Trình bày", "Thắt nút", "Phát triển", "Cao trào", "Mở nút"];
    let default_tensions = [26u32, 56, 76, 94, 48];

    let arc_nodes: Vec<ArcNode> = if is_chi_pheo {
        vec![
            ArcNode { id: "1".into(), stage: "Trình bày".into(), title: "Tiếng chửi & Xuất thân lương thiện".into(), tension: 25, detail: "Chí Phèo xuất hiện với tiếng chửi cả làng Vũ Đại; hồi ức về anh canh điền hiền lành bị Bá Kiến đẩy vào tù.".into(), quote: "“Hắn vừa đi vừa chửi…”".into() },
            ArcNode { id: "2".into(), stage: "Thắt nút".into(), title: "Tha hóa thành “con quỷ dữ”".into(), tension: 55, detail: "Ra tù, Chí Phèo rạch mặt ăn vạ, trở thành tay sai đâm thuê chém mướn cho Bá Kiến.".into(), quote: "“Cả làng Vũ Đại không ai dây vào hắn.”".into() },
            ArcNode { id: "3".into(), stage: "Phát triển".into(), title: "Gặp Thị Nở & Bát cháo hành".into(), tension: 72, detail: "Tình yêu mộc mạc và bát cháo hành đánh thức phần người, khát khao hoàn lương của Chí.".into(), quote: "“Hắn thèm lương thiện, hắn muốn làm hòa với mọi người biết bao!”".into() },
            ArcNode { id: "4".into(), stage: "Cao trào".into(), title: "Bị từ chối & Đâm chết Bá Kiến".into(), tension: 96, detail: "Bà cô Thị Nở ngăn cản; Chí nhận ra kẻ cướp đi nhân hình nhân tính mình chính là Bá Kiến và tự sát.".into(), quote: "“Ai cho tao lương thiện?”".into() },
            ArcNode { id: "5".into(), stage: "Mở nút".into(), title: "Cái lò gạch cũ".into(), tension: 42, detail: "Thị Nở nhìn xuống bụng thoáng nghĩ đến cái lò gạch cũ — vòng luẩn quẩn bi kịch chưa có lối thoát.".into(), quote: "“Đột nhiên thị thấy thoáng hiện ra một cái lò gạch cũ bỏ không…”".into() },
        ]
    } else if is_vo_nhat {
        vec![
            ArcNode { id: "1".into(), stage: "Trình bày".into(), title: "Bối cảnh nạn đói 1945".into(), tension: 32, detail: "Xóm ngụ cư xác xơ, cái chết bủa vây; Tràng làm nghề đẩy xe bò thuê nghèo khó.".into(), quote: "“Người chết như ngả rạ.”".into() },
            ArcNode { id: "2".into(), stage: "Thắt nút".into(), title: "“Nhặt” vợ qua bốn bát bánh đúc".into(), tension: 60, detail: "Chỉ bằng vài câu hò đùa và bốn bát bánh đúc, người đàn bà theo không Tràng về làm vợ.".into(), quote: "“Này nói đùa chứ có về với tớ thì ra khuân hàng lên xe rồi cùng về.”".into() },
            ArcNode { id: "3".into(), stage: "Phát triển".into(), title: "Tâm trạng ngỡ ngàng & Bà cụ Tứ".into(), tension: 75, detail: "Bà cụ Tứ từ ngạc nhiên, xót xa đến thương cảm và dang tay đón nhận con dâu mới.".into(), quote: "“Biết thế nào hở con, ai giàu ba họ, ai khó ba đời?”".into() },
            ArcNode { id: "4".into(), stage: "Cao trào".into(), title: "Bữa cơm ngày đói & Nồi chè khoán".into(), tension: 88, detail: "Bữa cơm đón dâu chỉ có rau chuối, muối và nồi cháo cám đắng chát nhưng thấm đẫm tình người.".into(), quote: "“Miệng bà lão nghẹn bứ, nước mắt rỉ ra…”".into() },
            ArcNode { id: "5".into(), stage: "Mở nút".into(), title: "Đám người đói & Lá cờ đỏ".into(), tension: 58, detail: "Trong óc Tràng hiện lên hình ảnh người đi phá kho thóc Nhật và lá cờ đỏ bay phấp phới.".into(), quote: "“Ánh sáng cách mạng mở ra niềm tin tương lai.”".into() },
        ]
    } else if tay_tien {
        vec![
            ArcNode { id: "1".into(), stage: "Khởi cảm".into(), title: "Nỗi nhớ chơi vơi về Sông Mã – Tây Bắc".into(), tension: 35, detail: "Tiếng gọi Sông Mã và Tây Tiến mở ra dòng hồi ức tha thiết về núi rừng hùng vĩ, khắc nghiệt.".into(), quote: "“Sông Mã xa rồi Tây Tiến ơi!”".into() },
            ArcNode { id: "2".into(), stage: "Hành quân".into(), title: "Chặng đường gập ghềnh & đêm liên hoan".into(), tension: 68, detail: "Đối lập giữa dốc núi hiểm trở, thác dữ với đêm hội đuốc hoa và cảnh sông nước Châu Mộc thơ mộng.".into(), quote: "“Dốc lên khúc khuỷu dốc thăm thẳm”".into() },
            ArcNode { id: "3".into(), stage: "Chân dung".into(), title: "Tượng đài người lính Tây Tiến oai hùng".into(), tension: 92, detail: "Ngoại hình tiều tụy vì sốt rét nhưng khí phách dữ oai hùm, tâm hồn hào hoa lãng mạn.".into(), quote: "“Tây Tiến đoàn binh không mọc tóc”".into() },
            ArcNode { id: "4".into(), stage: "Bi tráng".into(), title: "Sự hi sinh cao cả & Sông Mã độc hành".into(), tension: 96, detail: "Cái chết được nâng tầm sử thi bằng bút pháp bi tráng: áo bào thay chiếu, sông Mã gầm khúc độc hành.".into(), quote: "“Áo bào thay chiếu anh về đất”".into() },
            ArcNode { id: "5".into(), stage: "Lời thề".into(), title: "Hồn về Sầm Nứa chẳng về xuôi".into(), tension: 58, detail: "Khép lại bài thơ bằng lời thề gắn bó trọn đời với đồng đội và miền Tây Bắc.".into(), quote: "“Tây Tiến người đi không hẹn ước”".into() },
        ]
    } else if let Some(opts) = stage_select_param.and_then(|p| p.options.as_ref()) {
        opts.iter()
            .take(5)
            .enumerate()
            .map(|(idx, opt)| ArcNode {
                id: (idx + 1).to_string(),
                stage: stage_names
                    .get(idx)
                    .map(|v| (*v).to_string())
                    .unwrap_or_else(|| format!("Chặng {}", idx + 1)),
                title: strip_leading_number_dot(&opt.label),
                tension: default_tensions.get(idx).copied().unwrap_or(60),
                detail: item
                    .guided_experiment_steps
                    .get(idx)
                    .map(|st| st.instruction.clone())
                    .filter(|d| !d.is_empty())
                    .unwrap_or_else(|| {
                        format!(
                            "{}: Phân tích trọng tâm chặng \"{}\" trong chương {}.",
                            short_title, opt.label, item.chapter
                        )
                    }),
                quote: format!("Chặng {} · {}", idx + 1, short_title),
            })
            .collect()
    } else {
        let tags_joined = if item.tags.is_empty() {
            short_title.clone()
        } else {
            item.tags.iter().take(3).cloned().collect::<Vec<_>>().join(" · ")
        };
        vec![
            ArcNode {
                id: "1".into(),
                stage: "Trình bày".into(),
                title: format!("Bối cảnh: {short_title}"),
                tension: 24,
                detail: item.summary.clone(),
                quote: format!("Tác phẩm trọng tâm: {short_title}"),
            },
            ArcNode {
                id: "2".into(),
                stage: "Thắt nút".into(),
                title: "Mâu thuẫn & Tình huống trung tâm".into(),
                tension: 56,
                detail: item
                    .guided_experiment_steps
                    .first()
                    .map(|st| st.instruction.clone())
                    .filter(|d| !d.is_empty())
                    .unwrap_or_else(|| format!("Thiết lập tình huống trung tâm của \"{short_title}\".")),
                quote: format!("Chương: {}", item.chapter),
            },
            ArcNode {
                id: "3".into(),
                stage: "Phát triển".into(),
                title: "Diễn biến tâm lí & Hình tượng".into(),
                tension: 76,
                detail: item
                    .guided_experiment_steps
                    .get(1)
                    .map(|st| st.instruction.clone())
                    .filter(|d| !d.is_empty())
                    .unwrap_or_else(|| format!("Triển khai hệ thống chi tiết nghệ thuật trong \"{short_title}\".")),
                quote: format!("Từ khóa: {tags_joined}"),
            },
            ArcNode {
                id: "4".into(),
                stage: "Cao trào".into(),
                title: "Điểm bùng nổ tư tưởng – cảm xúc".into(),
                tension: 95,
                detail: item
                    .guided_experiment_steps
                    .get(2)
                    .map(|st| st.instruction.clone())
                    .filter(|d| !d.is_empty())
                    .unwrap_or_else(|| {
                        format!("Khoảnh khắc hội tụ giá trị hiện thực và nhân đạo trong \"{short_title}\".")
                    }),
                quote: format!("Chủ đề cốt lõi: {}", item.chapter),
            },
            ArcNode {
                id: "5".into(),
                stage: "Mở nút".into(),
                title: "Dư âm & Thông điệp nhân văn".into(),
                tension: 46,
                detail: item
                    .interactive_micro_quiz
                    .first()
                    .map(|q| q.explanation.clone())
                    .filter(|d| !d.is_empty())
                    .unwrap_or_else(|| format!("Khép lại mạch nghệ thuật của \"{short_title}\" và mở rộng suy ngẫm.")),
                quote: format!("Ngữ văn lớp {}", item.grade),
            },
        ]
    };

    let char_nodes: Vec<CharNode> = if is_truyen_kieu {
        vec![
            CharNode { id: "c1".into(), name: "Thúy Kiều".into(), role: "Nhân vật trung tâm".into(), traits: "Tài sắc vẹn toàn, giàu đức hi sinh, 15 năm lưu lạc nhưng giữ trọn tâm hồn nhân hậu.".into(), x: 290, y: 120, color: "#a855f7".into() },
            CharNode { id: "c2".into(), name: "Kim Trọng".into(), role: "Mối tình đầu lí tưởng".into(), traits: "Thư sinh tài hoa, thủy chung, biểu tượng tình yêu tự do trong sáng.".into(), x: 115, y: 60, color: "#38bdf8".into() },
            CharNode { id: "c3".into(), name: "Từ Hải".into(), role: "Anh hùng cứu khổ".into(), traits: "Đầu đội trời chân đạp đất, hiện thân ước mơ công lí và tự do.".into(), x: 470, y: 65, color: "#f59e0b".into() },
            CharNode { id: "c4".into(), name: "Thế lực hắc ám".into(), role: "Mã Giám Sinh · Tú Bà · Sở Khanh".into(), traits: "Đại diện đồng tiền tàn nhẫn chà đạp nhân phẩm con người.".into(), x: 130, y: 205, color: "#ef4444".into() },
            CharNode { id: "c5".into(), name: "Hoạn Thư".into(), role: "Tương phản phức tạp".into(), traits: "Sắc sảo, ghen tuông thâm độc nhưng biết phục tài Kiều.".into(), x: 465, y: 205, color: "#ec4899".into() },
        ]
    } else if tay_tien {
        vec![
            CharNode { id: "c1".into(), name: "Người lính Tây Tiến".into(), role: "Hình tượng trung tâm".into(), traits: "Hào hoa, lãng mạn, ngang tàng và sẵn sàng hi sinh vì Tổ quốc.".into(), x: 290, y: 120, color: "#a855f7".into() },
            CharNode { id: "c2".into(), name: "Núi rừng Tây Bắc".into(), role: "Không gian hùng vĩ".into(), traits: "Dốc thăm thẳm, thác gầm, cọp trêu người — thử thách ý chí chiến sĩ.".into(), x: 115, y: 65, color: "#ef4444".into() },
            CharNode { id: "c3".into(), name: "Đêm hội & Châu Mộc".into(), role: "Vẻ đẹp thơ mộng".into(), traits: "Đuốc hoa, khèn điệu nàng e ấp, hoa đong đưa trên dòng nước lũ.".into(), x: 470, y: 65, color: "#10b981".into() },
            CharNode { id: "c4".into(), name: "Sông Mã".into(), role: "Nhân chứng sử thi".into(), traits: "Mở đầu bằng tiếng gọi tha thiết và khép lại bằng khúc độc hành bi tráng.".into(), x: 130, y: 205, color: "#38bdf8".into() },
            CharNode { id: "c5".into(), name: "Quang Dũng".into(), role: "Cái tôi trữ tình".into(), traits: "Bút pháp lãng mạn kết hợp bi tráng, giàu chất nhạc và chất họa.".into(), x: 465, y: 205, color: "#f59e0b".into() },
        ]
    } else {
        vec![
            CharNode {
                id: "c1".into(),
                name: truncate_chars(&short_title, 22),
                role: "Hình tượng chủ đạo".into(),
                traits: format!("Kết tinh tư tưởng nghệ thuật và nhân văn trong \"{}\".", item.title),
                x: 290,
                y: 125,
                color: "#a855f7".into(),
            },
            CharNode {
                id: "c2".into(),
                name: item
                    .tags
                    .first()
                    .map(|t| format!("Trục: {t}"))
                    .unwrap_or_else(|| "Lực lượng đối lập".into()),
                role: "Mâu thuẫn – Xung đột".into(),
                traits: format!("Tạo áp lực và thử thách làm nổi bật chiều sâu nhân vật trong \"{short_title}\"."),
                x: 115,
                y: 70,
                color: "#ef4444".into(),
            },
            CharNode {
                id: "c3".into(),
                name: item
                    .tags
                    .get(1)
                    .map(|t| format!("Giá trị: {t}"))
                    .unwrap_or_else(|| "Điểm tựa nhân văn".into()),
                role: "Ánh sáng tư tưởng".into(),
                traits: "Khơi gợi khát vọng sống, lòng nhân ái và sức mạnh tinh thần giữa hoàn cảnh.".into(),
                x: 470,
                y: 70,
                color: "#10b981".into(),
            },
            CharNode {
                id: "c4".into(),
                name: "Không gian – Thời đại".into(),
                role: truncate_chars(&item.chapter, 22),
                traits: format!(
                    "Bối cảnh chương \"{}\" (Lớp {}) định hình số phận và thông điệp.",
                    item.chapter, item.grade
                ),
                x: 135,
                y: 205,
                color: "#38bdf8".into(),
            },
            CharNode {
                id: "c5".into(),
                name: "Điểm nhìn tác giả".into(),
                role: "Giọng điệu nghệ thuật".into(),
                traits: item.summary.clone(),
                x: 460,
                y: 205,
                color: "#f59e0b".into(),
            },
        ]
    };

    let char_edges = vec![
        CharEdge {
            from: "c1".into(),
            to: "c2".into(),
            relation: if is_truyen_kieu {
                "Tình yêu khắc cốt"
            } else if tay_tien {
                "Thử thách ý chí"
            } else {
                "Xung đột & Tương tác"
            }
            .into(),
        },
        CharEdge {
            from: "c1".into(),
            to: "c3".into(),
            relation: if is_truyen_kieu {
                "Tri kỉ – Công lí"
            } else if tay_tien {
                "Lãng mạn – Hào hoa"
            } else {
                "Nâng đỡ – Thức tỉnh"
            }
            .into(),
        },
        CharEdge {
            from: "c1".into(),
            to: "c4".into(),
            relation: if is_truyen_kieu {
                "Chà đạp & Đẩy đọa"
            } else if tay_tien {
                "Gắn bó sử thi"
            } else {
                "Chi phối bối cảnh"
            }
            .into(),
        },
        CharEdge {
            from: "c1".into(),
            to: "c5".into(),
            relation: if is_truyen_kieu {
                "Ghen tuông – Khoan dung"
            } else if tay_tien {
                "Khắc họa bi tráng"
            } else {
                "Điểm nhìn – Giọng điệu"
            }
            .into(),
        },
    ];

    let poem_lines: Vec<PoemLine> = if tay_tien {
        vec![
            build_poem_line_from_text("Dốc lên khúc khuỷu dốc thăm thẳm", &[1, 3]),
            build_poem_line_from_text("Heo hút cồn mây súng ngửi trời", &[1, 3]),
            build_poem_line_from_text("Ngàn thước lên cao ngàn thước xuống", &[3]),
            build_poem_line_from_text("Nhà ai Pha Luông mưa xa khơi", &[1, 3]),
        ]
    } else if is_truyen_kieu || s.contains("lục bát") {
        vec![
            PoemLine {
                words: vec![
                    PoemWord { text: "Trăm".into(), tone: "B", rhyme: None, caesura_after: None },
                    PoemWord { text: "năm".into(), tone: "B", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "trong".into(), tone: "B", rhyme: None, caesura_after: None },
                    PoemWord { text: "cõi".into(), tone: "T", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "người".into(), tone: "B", rhyme: None, caesura_after: None },
                    PoemWord { text: "ta".into(), tone: "B", rhyme: Some(true), caesura_after: None },
                ],
            },
            PoemLine {
                words: vec![
                    PoemWord { text: "Chữ".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "tài".into(), tone: "B", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "chữ".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "mệnh".into(), tone: "T", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "khéo".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "là".into(), tone: "B", rhyme: Some(true), caesura_after: Some(true) },
                    PoemWord { text: "ghét".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "nhau".into(), tone: "B", rhyme: None, caesura_after: None },
                ],
            },
            PoemLine {
                words: vec![
                    PoemWord { text: "Trải".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "qua".into(), tone: "B", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "một".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "cuộc".into(), tone: "T", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "bể".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "dâu".into(), tone: "B", rhyme: Some(true), caesura_after: None },
                ],
            },
            PoemLine {
                words: vec![
                    PoemWord { text: "Những".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "điều".into(), tone: "B", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "trông".into(), tone: "B", rhyme: None, caesura_after: None },
                    PoemWord { text: "thấy".into(), tone: "T", rhyme: None, caesura_after: Some(true) },
                    PoemWord { text: "mà".into(), tone: "B", rhyme: None, caesura_after: None },
                    PoemWord { text: "đau".into(), tone: "B", rhyme: Some(true), caesura_after: Some(true) },
                    PoemWord { text: "đớn".into(), tone: "T", rhyme: None, caesura_after: None },
                    PoemWord { text: "lòng".into(), tone: "B", rhyme: None, caesura_after: None },
                ],
            },
        ]
    } else {
        let sum_line = item
            .summary
            .split(['.', ',', ';'])
            .next()
            .unwrap_or("")
            .split_whitespace()
            .take(8)
            .collect::<Vec<_>>()
            .join(" ");
        let sum_line = if sum_line.is_empty() {
            item.chapter.clone()
        } else {
            sum_line
        };
        let chap_line = item
            .chapter
            .replace(['—', '–', '-'], " ")
            .split_whitespace()
            .take(7)
            .collect::<Vec<_>>()
            .join(" ");
        vec![
            build_poem_line_from_text(&short_title, &[1, 3]),
            build_poem_line_from_text(&sum_line, &[2, 5]),
            build_poem_line_from_text(&chap_line, &[1, 3]),
        ]
    };

    let rhetorics: Vec<RhetoricSpan> = if tay_tien {
        vec![
            RhetoricSpan { id: "r1".into(), phrase: "Dốc lên khúc khuỷu dốc thăm thẳm".into(), device: "Điệp từ + Từ láy giàu thanh trắc".into(), effect: "Tái hiện địa hình Tây Bắc hiểm trở, gập ghềnh, tôn lên ý chí kiên cường của người lính Tây Tiến.".into() },
            RhetoricSpan { id: "r2".into(), phrase: "Heo hút cồn mây súng ngửi trời".into(), device: "Đảo ngữ + Nhân hóa tinh nghịch".into(), effect: "Gợi độ cao chót vót chạm mây, đồng thời toát lên chất lãng mạn hào hoa, lạc quan tuổi trẻ.".into() },
            RhetoricSpan { id: "r3".into(), phrase: "Ngàn thước lên cao, ngàn thước xuống".into(), device: "Tiểu đối + Điệp cấu trúc".into(), effect: "Cắt câu thơ làm đôi sắc nét, khắc họa độ dốc dựng đứng đầy thách thức của núi rừng.".into() },
            RhetoricSpan { id: "r4".into(), phrase: "Nhà ai Pha Luông mưa xa khơi".into(), device: "Toàn thanh bằng (B-B-B-B-B-B-B)".into(), effect: "Tạo độ mở mênh mông, êm dịu sau chuỗi thanh trắc gân guốc, mang lại cảm giác bình yên sâu lắng.".into() },
        ]
    } else if is_chi_pheo {
        vec![
            RhetoricSpan { id: "r1".into(), phrase: "Hắn vừa đi vừa chửi... Chửi cả làng Vũ Đại".into(), device: "Mở đầu trực tiếp + Điệp động từ “chửi”".into(), effect: "Khắc họa tiếng kêu tuyệt vọng của con người bị xã hội cự tuyệt quyền làm người.".into() },
            RhetoricSpan { id: "r2".into(), phrase: "Bát cháo hành bốc khói thơm phức".into(), device: "Chi tiết nghệ thuật biểu tượng giàu giá trị nhân đạo".into(), effect: "Tượng trưng cho tình thương mộc mạc lần đầu tiên đánh thức bản chất lương thiện của Chí Phèo.".into() },
            RhetoricSpan { id: "r3".into(), phrase: "Ai cho tao lương thiện?".into(), device: "Câu hỏi tu từ xoáy sâu bi kịch".into(), effect: "Tố cáo xã hội thực dân phong kiến đẩy người nông dân lương thiện vào bước đường cùng.".into() },
        ]
    } else if is_vo_nhat {
        vec![
            RhetoricSpan { id: "r1".into(), phrase: "Người chết như ngả rạ".into(), device: "So sánh gợi hình + Bút pháp hiện thực nghiêm ngặt".into(), effect: "Tái hiện khung cảnh thê thảm của nạn đói năm 1945 làm nền tương phản cho khát vọng sống.".into() },
            RhetoricSpan { id: "r2".into(), phrase: "Nồi chè khoán — cháo cám đắng chát nghẹn cổ".into(), device: "Chi tiết đối lập giữa lời nói trìu mến và thực tại đói khổ".into(), effect: "Tô đậm tấm lòng nhân hậu, giàu đức hi sinh của bà cụ Tứ và tình người trong hoạn nạn.".into() },
            RhetoricSpan { id: "r3".into(), phrase: "Đám người đói và lá cờ đỏ bay phấp phới".into(), device: "Hình ảnh biểu tượng kết thúc mở".into(), effect: "Thắp lên niềm tin đổi đời và hướng đi cách mạng phía trước cho người lao động nghèo.".into() },
        ]
    } else {
        let mut out = vec![RhetoricSpan {
            id: "r1".into(),
            phrase: format!("{short_title} — {}", item.chapter),
            device: "Trục chủ đề & Không gian nghệ thuật".into(),
            effect: item.summary.clone(),
        }];
        for (idx, st) in item.guided_experiment_steps.iter().take(2).enumerate() {
            let device = item
                .preset_params
                .get(idx)
                .map(|p| p.label.as_str())
                .filter(|l| !l.is_empty())
                .map(|l| format!("Thông số khảo sát: {l}"))
                .unwrap_or_else(|| format!("Lớp nghĩa nghệ thuật #{}", idx + 1));
            let effect = st
                .hint
                .clone()
                .filter(|h| !h.is_empty())
                .unwrap_or_else(|| {
                    format!("Làm rõ cấu trúc biểu đạt và hiệu quả thẩm mĩ đặc trưng trong \"{short_title}\".")
                });
            out.push(RhetoricSpan {
                id: format!("r{}", idx + 2),
                phrase: st.instruction.clone(),
                device,
                effect,
            });
        }
        if let Some(q) = item.interactive_micro_quiz.first() {
            let tag_str = if item.tags.is_empty() {
                item.chapter.clone()
            } else {
                item.tags.iter().take(2).cloned().collect::<Vec<_>>().join(", ")
            };
            out.push(RhetoricSpan {
                id: "r4".into(),
                phrase: q.question.clone(),
                device: format!("Trọng tâm tư tưởng ({tag_str})"),
                effect: q.explanation.clone(),
            });
        }
        out
    };

    LitProfile {
        arc_nodes,
        char_nodes,
        char_edges,
        poem_lines,
        rhetorics,
    }
}

pub fn lit_build_profile_json_impl(item_json: &str) -> String {
    let mut item: LitItemInput = serde_json::from_str(item_json).unwrap_or_default();
    // If caller passed only `{ "id": "..." }`, hydrate from built-in labs registry!
    if item.title.is_empty() && !item.id.is_empty() {
        let raw = crate::labs::labs_get_item_json_impl(&item.id);
        if raw != "null" {
            if let Ok(full) = serde_json::from_str::<LitItemInput>(&raw) {
                item = full;
            }
        }
    }
    let profile = build_lit_profile(&item);
    serde_json::to_string(&profile).unwrap_or_else(|_| "{}".to_string())
}
