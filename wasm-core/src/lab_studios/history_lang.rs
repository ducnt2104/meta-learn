//! History Timeline & Tactical Campaign Studio + English IPA/12-Tense & Vietnamese 6-Tone Acoustic Studio (`history_lang.rs`).

use serde::Serialize;
use serde_json::json;
use std::f32::consts::PI;

/* ============================================================================
   1. HISTORY TIMELINE DECKS & TACTICAL CAMPAIGN SCENARIOS
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct TimelineMilestone {
    pub id: &'static str,
    pub year: &'static str,
    pub title: &'static str,
    pub era: &'static str,
    pub location: &'static str,
    pub summary: &'static str,
    pub significance: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct TimelineDeck {
    pub id: &'static str,
    pub label: &'static str,
    pub items: Vec<TimelineMilestone>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LabQuizItem {
    pub id: &'static str,
    pub question: &'static str,
    pub options: [&'static str; 4],
    pub answer_index: usize,
    pub explanation: &'static str,
}

pub fn lab_history_decks_json_impl() -> String {
    let decks = vec![
        TimelineDeck {
            id: "vn_modern",
            label: "Lịch sử Việt Nam hiện đại (1930–1975)",
            items: vec![
                TimelineMilestone {
                    id: "m1",
                    year: "03/02/1930",
                    title: "Thành lập Đảng Cộng sản Việt Nam",
                    era: "Đấu tranh giành độc lập",
                    location: "Cửu Long (Hương Cảng)",
                    summary: "Hội nghị hợp nhất các tổ chức cộng sản dưới sự chủ trì của Nguyễn Ái Quốc, thông qua Cương lĩnh chính trị đầu tiên.",
                    significance: "Chấm dứt khủng hoảng về đường lối cứu nước và giai cấp lãnh đạo cách mạng Việt Nam.",
                },
                TimelineMilestone {
                    id: "m2",
                    year: "02/09/1945",
                    title: "Cách mạng tháng Tám & Tuyên ngôn Độc lập",
                    era: "Khai sinh nước Việt Nam mới",
                    location: "Quảng trường Ba Đình, Hà Nội",
                    summary: "Chủ tịch Hồ Chí Minh đọc bản Tuyên ngôn Độc lập, khai sinh nước Việt Nam Dân chủ Cộng hòa.",
                    significance: "Mở ra kỷ nguyên độc lập, tự do; nhân dân từ thân phận nô lệ trở thành người làm chủ đất nước.",
                },
                TimelineMilestone {
                    id: "m3",
                    year: "07/05/1954",
                    title: "Chiến thắng lịch sử Điện Biên Phủ",
                    era: "Kháng chiến chống Pháp",
                    location: "Điện Biên Phủ",
                    summary: "56 ngày đêm chiến đấu anh dũng, tiêu diệt hoàn toàn tập đoàn cứ điểm mạnh nhất Đông Dương của thực dân Pháp.",
                    significance: "Quyết định thắng lợi tại Hội nghị Giơnevơ 1954, chấm dứt ách thống trị thực dân cũ ở Đông Dương.",
                },
                TimelineMilestone {
                    id: "m4",
                    year: "27/01/1973",
                    title: "Ký kết Hiệp định Pari về Việt Nam",
                    era: "Kháng chiến chống Mỹ",
                    location: "Pari, Pháp",
                    summary: "Hoa Kỳ cam kết tôn trọng độc lập, chủ quyền, thống nhất và toàn vẹn lãnh thổ Việt Nam; rút hết quân viễn chinh.",
                    significance: "Tạo bước ngoặt so sánh lực lượng có lợi để tiến tới giải phóng hoàn toàn miền Nam.",
                },
                TimelineMilestone {
                    id: "m5",
                    year: "30/04/1975",
                    title: "Đại thắng Mùa Xuân 1975",
                    era: "Thống nhất đất nước",
                    location: "Sài Gòn – Gia Định",
                    summary: "Chiến dịch Hồ Chí Minh toàn thắng, giải phóng hoàn toàn miền Nam, thống nhất non sông.",
                    significance: "Mở ra kỷ nguyên độc lập, thống nhất, cả nước đi lên xây dựng và phát triển.",
                },
            ],
        },
        TimelineDeck {
            id: "vn_dynasties",
            label: "Các trận quyết chiến chống ngoại xâm (938–1789)",
            items: vec![
                TimelineMilestone {
                    id: "d1",
                    year: "938",
                    title: "Chiến thắng Bạch Đằng của Ngô Quyền",
                    era: "Mở đầu thời kỳ độc lập tự chủ",
                    location: "Cửa sông Bạch Đằng",
                    summary: "Ngô Quyền lợi dụng thủy triều bố trí trận địa cọc gỗ bịt sắt đánh tan quân Nam Hán.",
                    significance: "Chấm dứt hơn một thiên niên kỷ Bắc thuộc, mở ra kỷ nguyên độc lập lâu dài của dân tộc.",
                },
                TimelineMilestone {
                    id: "d2",
                    year: "1077",
                    title: "Phòng tuyến sông Như Nguyệt",
                    era: "Thời Lý",
                    location: "Sông Cầu (Bắc Ninh)",
                    summary: "Lý Thường Kiệt chủ động xây dựng phòng tuyến Như Nguyệt và mở trận tập kích quyết định buộc quân Tống giảng hòa.",
                    significance: "Bảo vệ vững chắc nền độc lập Đại Việt cùng bản tuyên ngôn Nam quốc sơn hà.",
                },
                TimelineMilestone {
                    id: "d3",
                    year: "1288",
                    title: "Đại thắng Bạch Đằng thời Trần",
                    era: "Kháng chiến chống Nguyên – Mông lần thứ 3",
                    location: "Sông Bạch Đằng",
                    summary: "Hưng Đạo Vương Trần Quốc Tuấn tiêu diệt toàn bộ binh thuyền Ô Mã Nhi trên sông Bạch Đằng.",
                    significance: "Đập tan ý chí xâm lược Đại Việt của đế chế Nguyên – Mông hùng mạnh.",
                },
                TimelineMilestone {
                    id: "d4",
                    year: "1427",
                    title: "Chiến thắng Chi Lăng – Xương Giang",
                    era: "Khởi nghĩa Lam Sơn",
                    location: "Lạng Sơn – Bắc Giang",
                    summary: "Nghĩa quân Lam Sơn tiêu diệt đạo viện binh Liễu Thăng và Mộc Thạnh, buộc Vương Thông mở Hội thề Đông Quan.",
                    significance: "Khôi phục hoàn toàn nền độc lập, mở ra thời kỳ phát triển thịnh trị của triều Lê sơ.",
                },
                TimelineMilestone {
                    id: "d5",
                    year: "1789",
                    title: "Đại phá quân Thanh (Ngọc Hồi – Đống Đa)",
                    era: "Phong trào Tây Sơn",
                    location: "Thăng Long, Hà Nội",
                    summary: "Hoàng đế Quang Trung hành quân thần tốc trong dịp Tết Kỷ Dậu, quét sạch 29 vạn quân Thanh chỉ trong 5 ngày đêm.",
                    significance: "Đỉnh cao nghệ thuật hành quân thần tốc và tác chiến hợp đồng binh chủng trong lịch sử dân tộc.",
                },
            ],
        },
        TimelineDeck {
            id: "world_science",
            label: "Lịch sử Khoa học & Công nghệ Thế giới",
            items: vec![
                TimelineMilestone {
                    id: "s1",
                    year: "1687",
                    title: "Isaac Newton công bố Principia",
                    era: "Cách mạng Khoa học",
                    location: "Anh",
                    summary: "Thiết lập 3 định luật chuyển động cơ học cổ điển và định luật vạn vật hấp dẫn.",
                    significance: "Đặt nền tảng toán học cho vật lý học hiện đại và thiên văn học trong hơn hai thế kỷ.",
                },
                TimelineMilestone {
                    id: "s2",
                    year: "1869",
                    title: "Mendeleev lập Bảng tuần hoàn nguyên tố",
                    era: "Hóa học hiện đại",
                    location: "Nga",
                    summary: "Sắp xếp các nguyên tố theo quy luật tuần hoàn và dự đoán chính xác tính chất nhiều nguyên tố chưa tìm thấy.",
                    significance: "Hệ thống hóa toàn bộ hóa học vô cơ thành một cấu trúc logic chặt chẽ.",
                },
                TimelineMilestone {
                    id: "s3",
                    year: "1905",
                    title: "Thuyết Tương đối hẹp & Hiệu ứng quang điện",
                    era: "Vật lý hiện đại",
                    location: "Thụy Sĩ",
                    summary: "Albert Einstein công bố phương trình E = mc² và lượng tử ánh sáng.",
                    significance: "Thay đổi căn bản nhận thức về không gian, thời gian, năng lượng và mở đường cho cơ học lượng tử.",
                },
                TimelineMilestone {
                    id: "s4",
                    year: "1953",
                    title: "Khám phá cấu trúc xoắn kép ADN",
                    era: "Sinh học phân tử",
                    location: "Cambridge, Anh",
                    summary: "Công bố mô hình chuỗi xoắn kép dựa trên dữ liệu nhiễu xạ tia X của Rosalind Franklin.",
                    significance: "Giải mã cơ chế lưu trữ và nhân đôi thông tin di truyền của mọi sinh vật.",
                },
                TimelineMilestone {
                    id: "s5",
                    year: "1989",
                    title: "Ra đời mạng lưới siêu văn bản toàn cầu (WWW)",
                    era: "Kỷ nguyên số",
                    location: "CERN, Thụy Sĩ",
                    summary: "Tim Berners-Lee đề xuất hệ thống siêu văn bản toàn cầu kết nối tri thức qua mạng máy tính.",
                    significance: "Kết nối hàng tỷ người học và tạo nên cuộc cách mạng thông tin ngày nay.",
                },
            ],
        },
    ];

    let quiz = vec![
        LabQuizItem {
            id: "hist-q1",
            question: "Chiến thắng Điện Biên Phủ (07/05/1954) đã tạo điều kiện quyết định cho sự kiện ngoại giao quan trọng nào sau đây?",
            options: [
                "Ký kết Hiệp định Sơ bộ 1946",
                "Ký kết Hiệp định Giơnevơ 1954 về chấm dứt chiến tranh ở Đông Dương",
                "Ký kết Hiệp định Pari 1973",
                "Thành lập Mặt trận Việt Minh 1941",
            ],
            answer_index: 1,
            explanation: "Chiến thắng Điện Biên Phủ đập tan kế hoạch Nava, buộc thực dân Pháp ký Hiệp định Giơnevơ (7/1954) công nhận độc lập, chủ quyền ba nước Đông Dương.",
        },
        LabQuizItem {
            id: "hist-q2",
            question: "Nghệ thuật quân sự nổi bật nhất trong chiến thắng Ngọc Hồi – Đống Đa (Xuân Kỷ Dậu 1789) của Hoàng đế Quang Trung là gì?",
            options: [
                "Đóng cọc gỗ trên sông chờ thủy triều rút",
                "Hành quân thần tốc, tiến công bất ngờ, áp đảo chớp nhoáng",
                "Vườn không nhà trống rút lui chiến lược dài ngày",
                "Đào giao thông hào bao vây tập đoàn cứ điểm",
            ],
            answer_index: 1,
            explanation: "Quang Trung hành quân thần tốc từ Phú Xuân ra Bắc và mở cuộc tổng công kích chớp nhoáng tiêu diệt 29 vạn quân Thanh trong 5 ngày Tết.",
        },
        LabQuizItem {
            id: "hist-q3",
            question: "Sự kiện ngày 30/04/1975 đánh dấu mốc lịch sử trọng đại nào của dân tộc Việt Nam?",
            options: [
                "Khai sinh nước Việt Nam Dân chủ Cộng hòa",
                "Chiến dịch Hồ Chí Minh toàn thắng, giải phóng hoàn toàn miền Nam, thống nhất đất nước",
                "Bắt đầu công cuộc Đổi mới toàn diện",
                "Gia nhập Hiệp hội các quốc gia Đông Nam Á (ASEAN)",
            ],
            answer_index: 1,
            explanation: "Đại thắng Mùa Xuân 30/04/1975 kết thúc thắng lợi 21 năm kháng chiến chống Mỹ, thu non sông về một mối.",
        },
    ];

    serde_json::to_string(&json!({ "decks": decks, "quiz": quiz }))
        .unwrap_or_else(|_| "{}".to_string())
}

#[derive(Debug, Clone, Serialize)]
pub struct CampaignPhase {
    pub period: String,
    pub title: String,
    pub detail: String,
    pub key_figures: String,
    pub outcome: String,
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct RouteArrow {
    pub from: [f32; 2],
    pub to: [f32; 2],
    pub ctrl: [f32; 2],
    pub label: String,
    pub side: &'static str,
    pub activate_at: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct ForceStats {
    pub ally_label: &'static str,
    pub ally_strength: &'static str,
    pub enemy_label: &'static str,
    pub enemy_strength: &'static str,
    pub decisive_factor: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct CampaignScenarioOutput {
    pub scenario_id: &'static str,
    pub heading: String,
    pub terrain_kind: &'static str,
    pub phases: Vec<CampaignPhase>,
    pub routes: Vec<RouteArrow>,
    pub force_stats: ForceStats,
    pub quiz: Vec<LabQuizItem>,
}

pub fn lab_history_campaign_json_impl(lab_id: &str, title: &str) -> String {
    let s = format!("{} {}", lab_id, title).to_lowercase();

    let scenario = if (s.contains("dien_bien") || s.contains("điện biên")) && !s.contains("trên không") {
        CampaignScenarioOutput {
            scenario_id: "dien_bien_phu",
            heading: "Chiến dịch Điện Biên Phủ (13/3 – 7/5/1954)".into(),
            terrain_kind: "basin",
            phases: vec![
                CampaignPhase {
                    period: "1/1954".into(),
                    title: "Chuyển phương châm tác chiến".into(),
                    detail: "Đại tướng Võ Nguyên Giáp quyết định chuyển từ \"Đánh nhanh, thắng nhanh\" sang \"Đánh chắc, tiến chắc\", kéo pháo ra và xây dựng hệ thống giao thông hào bao vây.".into(),
                    key_figures: "Hồ Chí Minh, Võ Nguyên Giáp".into(),
                    outcome: "Bao vây chặt tập đoàn cứ điểm Mường Thanh.".into(),
                    x: 110.0,
                    y: 205.0,
                },
                CampaignPhase {
                    period: "13/3 – 17/3/1954".into(),
                    title: "Đợt 1: Mở màn Him Lam – Độc Lập".into(),
                    detail: "Pháo binh ta bất ngờ chế áp cụm cứ điểm phía Bắc (Him Lam, Độc Lập, Bản Kéo), mở toang cửa ngõ thung lũng Mường Thanh.".into(),
                    key_figures: "Đại đoàn 312, 308, 351".into(),
                    outcome: "Tiêu diệt hoàn toàn phân khu Bắc.".into(),
                    x: 245.0,
                    y: 95.0,
                },
                CampaignPhase {
                    period: "30/3 – 26/4/1954".into(),
                    title: "Đợt 2: Tiến công khu Đông & Đồi A1".into(),
                    detail: "Giao tranh ác liệt trên các cứ điểm phía Đông (C1, D1, E1, A1), đào hào cắt đôi sân bay Mường Thanh triệt nguồn tiếp viện đường không.".into(),
                    key_figures: "Đại đoàn 316, 312".into(),
                    outcome: "Sân bay Mường Thanh bị tê liệt hoàn toàn.".into(),
                    x: 375.0,
                    y: 145.0,
                },
                CampaignPhase {
                    period: "1/5 – 7/5/1954".into(),
                    title: "Đợt 3: Tổng công kích hầm De Castries".into(),
                    detail: "Cho nổ khối bộc phá 960 kg trên Đồi A1 đêm 6/5; 17h30 ngày 7/5/1954 bắt sống tướng De Castries và toàn bộ Bộ Tham mưu.".into(),
                    key_figures: "Tạ Quốc Luật, Hoàng Đăng Vinh".into(),
                    outcome: "Thắng lợi lừng lẫy năm châu, chấn động địa cầu, dẫn tới Hiệp định Giơnevơ.".into(),
                    x: 470.0,
                    y: 185.0,
                },
            ],
            routes: vec![
                RouteArrow { from: [95.0, 210.0], to: [240.0, 96.0], ctrl: [145.0, 115.0], label: "Mũi tiến công Bắc".into(), side: "ally", activate_at: 1 },
                RouteArrow { from: [120.0, 215.0], to: [370.0, 145.0], ctrl: [240.0, 210.0], label: "Đào hào siết vây Đông".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [375.0, 145.0], to: [466.0, 184.0], ctrl: [435.0, 130.0], label: "Tổng công kích A1 → Mường Thanh".into(), side: "ally", activate_at: 3 },
                RouteArrow { from: [515.0, 70.0], to: [468.0, 178.0], ctrl: [520.0, 125.0], label: "Cầu hàng không tiếp viện (bị cắt)".into(), side: "enemy", activate_at: 1 },
            ],
            force_stats: ForceStats {
                ally_label: "Quân đội Nhân dân Việt Nam",
                ally_strength: "55.000 bộ đội chủ lực + hơn 260.000 dân công hỏa tuyến",
                enemy_label: "Tập đoàn cứ điểm Pháp",
                enemy_strength: "16.200 quân tinh nhuệ, 49 cứ điểm, 3 phân khu",
                decisive_factor: "Phương châm Đánh chắc tiến chắc & hệ thống giao thông hào siết vây sân bay",
            },
            quiz: vec![LabQuizItem {
                id: "dbp-q1",
                question: "Quyết định mang tính bước ngoặt nhất của Đại tướng Võ Nguyên Giáp trước ngày mở màn chiến dịch Điện Biên Phủ là gì?",
                options: [
                    "Đánh nhanh, giải quyết nhanh trong 3 đêm 2 ngày",
                    "Chuyển sang phương châm Đánh chắc, tiến chắc",
                    "Rút toàn bộ chủ lực về đồng bằng Bắc Bộ",
                    "Chỉ tiến công phân khu Nam Hồng Cúm",
                ],
                answer_index: 1,
                explanation: "Việc chuyển sang Đánh chắc, tiến chắc giúp bảo toàn lực lượng và siết chặt vòng vây giao thông hào từng bước tiêu diệt tập đoàn cứ điểm.",
            }],
        }
    } else if s.contains("bach_dang") || s.contains("bạch đằng") {
        let commander = if s.contains("1288") { "Trần Hưng Đạo" } else { "Ngô Quyền" };
        CampaignScenarioOutput {
            scenario_id: "bach_dang",
            heading: "Trận quyết chiến trên sông Bạch Đằng".into(),
            terrain_kind: "river",
            phases: vec![
                CampaignPhase {
                    period: "Giai đoạn 1".into(),
                    title: "Bố trí trận địa bãi cọc ngầm".into(),
                    detail: "Lợi dụng quy luật thủy triều lên xuống mạnh ở cửa sông Bạch Đằng, đóng hàng nghìn cọc gỗ đầu bịt sắt nhọn ngập dưới nước triều lên.".into(),
                    key_figures: commander.into(),
                    outcome: "Hình thành trận địa mai phục thủy chiến hiểm hóc.".into(),
                    x: 130.0,
                    y: 165.0,
                },
                CampaignPhase {
                    period: "Giai đoạn 2".into(),
                    title: "Nhử địch vào sâu trận địa khi triều lên".into(),
                    detail: "Dùng thuyền nhẹ ra khiêu chiến rồi giả vờ rút lui, dẫn đoàn chiến thuyền hạng nặng của đối phương vượt qua bãi cọc ngầm.".into(),
                    key_figures: "Đội thuyền tiên phong".into(),
                    outcome: "Đoàn thuyền địch tiến sâu vào khúc sông mai phục.".into(),
                    x: 270.0,
                    y: 130.0,
                },
                CampaignPhase {
                    period: "Giai đoạn 3".into(),
                    title: "Phản công dồn dập khi thủy triều rút".into(),
                    detail: "Nước triều rút nhanh, cọc nhọn nhô lên; đại quân từ hai bờ và thượng nguồn đồng loạt đổ ra đánh chặn đường rút.".into(),
                    key_figures: "Quân thủy bộ hai bờ sông".into(),
                    outcome: "Chiến thuyền địch va cọc vỡ đắm, đội hình tan rã.".into(),
                    x: 390.0,
                    y: 165.0,
                },
                CampaignPhase {
                    period: "Kết thúc".into(),
                    title: "Toàn thắng khẳng định nền độc lập".into(),
                    detail: "Đập tan hoàn toàn đạo binh thuyền xâm lược, bảo vệ vững chắc chủ quyền bờ cõi dân tộc.".into(),
                    key_figures: "Toàn quân và dân".into(),
                    outcome: "Mốc son chói lọi trong nghệ thuật thủy chiến Việt Nam.".into(),
                    x: 490.0,
                    y: 120.0,
                },
            ],
            routes: vec![
                RouteArrow { from: [520.0, 185.0], to: [275.0, 132.0], ctrl: [410.0, 210.0], label: "Thuyền địch tiến vào lúc triều lên".into(), side: "enemy", activate_at: 1 },
                RouteArrow { from: [128.0, 165.0], to: [265.0, 132.0], ctrl: [185.0, 110.0], label: "Thuyền nhẹ nhử địch".into(), side: "ally", activate_at: 1 },
                RouteArrow { from: [260.0, 72.0], to: [388.0, 160.0], ctrl: [330.0, 82.0], label: "Phục binh bờ Bắc đổ ra".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [315.0, 232.0], to: [392.0, 170.0], ctrl: [365.0, 225.0], label: "Chặn đánh khi triều rút".into(), side: "ally", activate_at: 3 },
            ],
            force_stats: ForceStats {
                ally_label: "Quân dân nước Việt",
                ally_strength: "Thủy binh cơ động kết hợp phục binh hai bờ & bãi cọc ngầm",
                enemy_label: "Hạm đội xâm lược",
                enemy_strength: "Hàng trăm chiến thuyền lớn cồng kềnh phụ thuộc con nước",
                decisive_factor: "Nắm vững quy luật con nước thủy triều và địa thế hiểm yếu cửa sông",
            },
            quiz: vec![LabQuizItem {
                id: "bd-q1",
                question: "Yếu tố tự nhiên nào được tận dụng triệt để trong trận quyết chiến trên sông Bạch Đằng?",
                options: [
                    "Gió mùa Đông Bắc thổi ngược",
                    "Chế độ nhật triều lên xuống chênh lệch lớn ở cửa sông",
                    "Sương mù dày đặc trên đỉnh núi cao",
                    "Mùa nước lũ tràn đê đồng bằng",
                ],
                answer_index: 1,
                explanation: "Nhật triều sông Bạch Đằng có biên độ lớn, giúp giấu kín bãi cọc khi triều lên và ghim chặt thuyền lớn của địch khi triều rút.",
            }],
        }
    } else if s.contains("chi_lang") || s.contains("chi lăng") || s.contains("xương giang") {
        CampaignScenarioOutput {
            scenario_id: "chi_lang",
            heading: "Chiến dịch Chi Lăng – Xương Giang (10/1427)".into(),
            terrain_kind: "basin",
            phases: vec![
                CampaignPhase {
                    period: "8/10/1427".into(),
                    title: "Nhử địch vào ải Chi Lăng".into(),
                    detail: "Tướng Trần Lựu vừa đánh vừa lui từ ải Pha Lũy về ải Chi Lăng, kích động sự kiêu ngạo của chủ tướng Liễu Thăng.".into(),
                    key_figures: "Lê Lợi, Nguyễn Trãi, Trần Lựu".into(),
                    outcome: "Liễu Thăng dẫn kỵ binh tiên phong lọt sâu vào thung lũng Chi Lăng.".into(),
                    x: 120.0,
                    y: 95.0,
                },
                CampaignPhase {
                    period: "10/10/1427".into(),
                    title: "Phục kích núi Mã Yên chém Liễu Thăng".into(),
                    detail: "Phục binh Lam Sơn từ hai sườn núi đá Chi Lăng đồng loạt lao xuống, chém chết Liễu Thăng tại chân núi Mã Yên.".into(),
                    key_figures: "Lê Sát, Lưu Nhân Chú".into(),
                    outcome: "Đạo viện binh 10 vạn quân Minh mất tổng chỉ huy ngay trận đầu.".into(),
                    x: 245.0,
                    y: 125.0,
                },
                CampaignPhase {
                    period: "15/10 – 18/10/1427".into(),
                    title: "Đánh bồi Cần Trạm – Phố Cát".into(),
                    detail: "Liên tiếp phục kích tiêu hao sinh lực địch trên đường tiến về Xương Giang, chém Lương Minh, bức tử Lý Khánh.".into(),
                    key_figures: "Lê Lý, Lê Văn An".into(),
                    outcome: "Đội hình địch rối loạn, suy sụp hoàn toàn nhuệ khí.".into(),
                    x: 365.0,
                    y: 160.0,
                },
                CampaignPhase {
                    period: "3/11/1427".into(),
                    title: "Quyết chiến Xương Giang – Hội thề Đông Quan".into(),
                    detail: "Nghĩa quân Lam Sơn hạ thành Xương Giang trước rồi hợp vây tiêu diệt hoàn toàn cánh quân Thôi Tụ, Hoàng Phúc giữa cánh đồng.".into(),
                    key_figures: "Trần Nguyên Hãn, Lê Sát".into(),
                    outcome: "Vương Thông xin giảng hòa tại Hội thề Đông Quan, rút toàn bộ quân Minh về nước.".into(),
                    x: 480.0,
                    y: 195.0,
                },
            ],
            routes: vec![
                RouteArrow { from: [90.0, 75.0], to: [242.0, 122.0], ctrl: [165.0, 82.0], label: "Viện binh Liễu Thăng tiến vào ải".into(), side: "enemy", activate_at: 1 },
                RouteArrow { from: [210.0, 62.0], to: [248.0, 124.0], ctrl: [235.0, 85.0], label: "Phục kích núi Mã Yên".into(), side: "ally", activate_at: 1 },
                RouteArrow { from: [250.0, 128.0], to: [362.0, 158.0], ctrl: [310.0, 130.0], label: "Truy kích Cần Trạm – Phố Cát".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [370.0, 162.0], to: [476.0, 194.0], ctrl: [430.0, 215.0], label: "Hợp vây thành Xương Giang".into(), side: "ally", activate_at: 3 },
            ],
            force_stats: ForceStats {
                ally_label: "Nghĩa quân Lam Sơn",
                ally_strength: "Khoảng 8 vạn quân thiện chiến làm chủ địa hình hiểm yếu",
                enemy_label: "Hai đạo viện binh Minh",
                enemy_strength: "15 vạn quân (10 vạn cánh Liễu Thăng + 5 vạn cánh Mộc Thạnh)",
                decisive_factor: "Chiến lược vây thành diệt viện & tận dụng địa hình thung lũng hiểm trở Chi Lăng",
            },
            quiz: vec![LabQuizItem {
                id: "cl-q1",
                question: "Nghệ thuật tác chiến chủ đạo của bộ chỉ huy Lam Sơn trong chiến dịch Chi Lăng – Xương Giang (1427) là gì?",
                options: [
                    "Vây thành Đông Quan để diệt viện binh từ xa",
                    "Rút toàn bộ quân về giữ căn cứ Thanh Hóa",
                    "Đánh thủy chiến trên cửa biển Bạch Đằng",
                    "Phòng ngự cố thủ trong thành Xương Giang",
                ],
                answer_index: 0,
                explanation: "Lê Lợi và Nguyễn Trãi vây chặt Vương Thông ở Đông Quan, tập trung lực lượng tinh nhuệ hạ thành Xương Giang và phục kích diệt viện binh Liễu Thăng.",
            }],
        }
    } else if s.contains("dong_da") || s.contains("đống đa") || s.contains("ngọc hồi") || s.contains("quang trung") {
        CampaignScenarioOutput {
            scenario_id: "dong_da",
            heading: "Chiến dịch Ngọc Hồi – Đống Đa (Tết Kỷ Dậu 1789)".into(),
            terrain_kind: "vietnam",
            phases: vec![
                CampaignPhase {
                    period: "12/1788".into(),
                    title: "Lên ngôi Hoàng đế & Hành quân thần tốc".into(),
                    detail: "Nguyễn Huệ lên ngôi Hoàng đế niên hiệu Quang Trung tại núi Bân (Phú Xuân), hành quân thần tốc ra Tam Điệp hội quân.".into(),
                    key_figures: "Hoàng đế Quang Trung, Ngô Thì Nhậm".into(),
                    outcome: "Tạo thế bất ngờ chiến lược hoàn toàn trước Tôn Sĩ Nghị.".into(),
                    x: 115.0,
                    y: 220.0,
                },
                CampaignPhase {
                    period: "Đêm 30 Tết".into(),
                    title: "Tiêu diệt đồn tiền tiêu Gián Khẩu – Hà Hồi".into(),
                    detail: "Đại quân Tây Sơn vượt sông Gián Khẩu và bao vây bức hàng gọn đồn Hà Hồi mà không để lộ tin báo về Thăng Long.".into(),
                    key_figures: "Đạo quân chủ lực Quang Trung".into(),
                    outcome: "Mở toang tuyến phòng ngự phía Nam Thăng Long.".into(),
                    x: 245.0,
                    y: 180.0,
                },
                CampaignPhase {
                    period: "Rạng sáng Mùng 5 Tết".into(),
                    title: "Đột phá đồn Ngọc Hồi bằng tượng binh & ván rơm".into(),
                    detail: "Đội tượng binh cùng bộ binh ghép ván quấn rơm ướt chắn đạn hỏa hổ, xung phong san phẳng lũy Ngọc Hồi.".into(),
                    key_figures: "Quang Trung trực tiếp chỉ huy".into(),
                    outcome: "Đập tan cụm phòng ngự then chốt mạnh nhất của quân Thanh.".into(),
                    x: 365.0,
                    y: 145.0,
                },
                CampaignPhase {
                    period: "Trưa Mùng 5 Tết".into(),
                    title: "Tập kích đồn Đống Đa & Giải phóng Thăng Long".into(),
                    detail: "Đô đốc Đặng Tiến Đông bất ngờ bao vây đốt doanh trại Đống Đa khiến Sầm Nghi Đống tự vẫn; Tôn Sĩ Nghị tháo chạy qua cầu phao sông Hồng.".into(),
                    key_figures: "Đô đốc Long (Đặng Tiến Đông), Đô đốc Bảo".into(),
                    outcome: "Giải phóng hoàn toàn kinh thành Thăng Long đúng trưa mùng 5 Tết.".into(),
                    x: 475.0,
                    y: 95.0,
                },
            ],
            routes: vec![
                RouteArrow { from: [115.0, 220.0], to: [242.0, 182.0], ctrl: [175.0, 215.0], label: "Tam Điệp → Hà Hồi".into(), side: "ally", activate_at: 1 },
                RouteArrow { from: [248.0, 178.0], to: [362.0, 146.0], ctrl: [310.0, 170.0], label: "Chủ lực đánh Ngọc Hồi".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [220.0, 145.0], to: [470.0, 96.0], ctrl: [330.0, 78.0], label: "Vu hồi tập kích Đống Đa".into(), side: "ally", activate_at: 3 },
                RouteArrow { from: [478.0, 92.0], to: [525.0, 48.0], ctrl: [505.0, 72.0], label: "Tôn Sĩ Nghị tháo chạy".into(), side: "enemy", activate_at: 3 },
            ],
            force_stats: ForceStats {
                ally_label: "Đại quân Tây Sơn",
                ally_strength: "10 vạn quân chia làm 5 đạo hiệp đồng chặt chẽ, hơn 100 voi chiến",
                enemy_label: "Quân viễn chinh Mãn Thanh",
                enemy_strength: "29 vạn quân do Tôn Sĩ Nghị chỉ huy đóng dọc Nam Thăng Long",
                decisive_factor: "Tốc độ hành quân thần tốc & 5 mũi hợp vây đồng loạt dịp Tết Nguyên đán",
            },
            quiz: vec![LabQuizItem {
                id: "dd-q1",
                question: "Đồn lũy nào là cứ điểm phòng ngự kiên cố nhất ở cửa ngõ phía Nam Thăng Long bị đạo quân chủ lực của Quang Trung san phẳng sáng mùng 5 Tết Kỷ Dậu?",
                options: ["Đồn Ngọc Hồi", "Ải Chi Lăng", "Thành Xương Giang", "Phòng tuyến Như Nguyệt"],
                answer_index: 0,
                explanation: "Đồn Ngọc Hồi do Hứa Thế Hanh trấn giữ là lá chắn then chốt phía Nam Thăng Long, bị tượng binh và lá chắn rơm ướt của Quang Trung đột phá.",
            }],
        }
    } else if s.contains("ho_chi_minh") || s.contains("hồ chí minh") || s.contains("1975") {
        CampaignScenarioOutput {
            scenario_id: "ho_chi_minh_1975",
            heading: "Chiến dịch Hồ Chí Minh lịch sử (26/4 – 30/4/1975)".into(),
            terrain_kind: "vietnam",
            phases: vec![
                CampaignPhase {
                    period: "4/3 – 24/3/1975".into(),
                    title: "Chiến dịch Tây Nguyên (Buôn Ma Thuột)".into(),
                    detail: "Đòn điểm huyệt bất ngờ giải phóng Buôn Ma Thuột, làm tan rã hệ thống phòng thủ Tây Nguyên, chuyển sang Tổng tiến công.".into(),
                    key_figures: "Bộ Tư lệnh Chiến dịch Tây Nguyên".into(),
                    outcome: "Mở toang chiến trường chiến lược Tây Nguyên – miền Trung.".into(),
                    x: 170.0,
                    y: 95.0,
                },
                CampaignPhase {
                    period: "21/3 – 29/3/1975".into(),
                    title: "Chiến dịch Huế – Đà Nẵng".into(),
                    detail: "Tiến công thần tốc giải phóng Huế (26/3) và căn cứ liên hợp quân sự Đà Nẵng (29/3).".into(),
                    key_figures: "Quân đoàn 2, Quân khu 5".into(),
                    outcome: "Phá vỡ hoàn toàn thế phòng thủ miền Trung.".into(),
                    x: 295.0,
                    y: 105.0,
                },
                CampaignPhase {
                    period: "26/4 – 29/4/1975".into(),
                    title: "5 cánh quân đột phá vòng ngoài Sài Gòn".into(),
                    detail: "5 cánh quân chủ lực đồng loạt chọc thủng tuyến phòng thủ vòng ngoài, tiến sát nội đô Sài Gòn theo phương châm Thần tốc, táo bạo, bất ngờ, chắc thắng.".into(),
                    key_figures: "Quân đoàn 1, 2, 3, 4 & Đoàn 232".into(),
                    outcome: "Áp sát 5 mục tiêu chiến lược trọng yếu.".into(),
                    x: 395.0,
                    y: 175.0,
                },
                CampaignPhase {
                    period: "11h30 · 30/4/1975".into(),
                    title: "Cắm cờ trên nóc Dinh Độc Lập".into(),
                    detail: "Xe tăng 390 và 843 tiến vào Dinh Độc Lập, hoàn toàn giải phóng miền Nam, thống nhất đất nước.".into(),
                    key_figures: "Lữ đoàn xe tăng 203, Quân đoàn 2".into(),
                    outcome: "Kết thúc thắng lợi cuộc kháng chiến chống Mỹ, thu non sông về một mối.".into(),
                    x: 475.0,
                    y: 215.0,
                },
            ],
            routes: vec![
                RouteArrow { from: [170.0, 95.0], to: [292.0, 105.0], ctrl: [230.0, 75.0], label: "Tây Nguyên → Huế - Đà Nẵng".into(), side: "ally", activate_at: 1 },
                RouteArrow { from: [295.0, 108.0], to: [392.0, 172.0], ctrl: [365.0, 120.0], label: "Duyên hải thần tốc".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [230.0, 215.0], to: [470.0, 214.0], ctrl: [345.0, 240.0], label: "Đoàn 232 (Tây Nam)".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [398.0, 178.0], to: [474.0, 212.0], ctrl: [445.0, 185.0], label: "5 cánh quân → Dinh Độc Lập".into(), side: "ally", activate_at: 3 },
            ],
            force_stats: ForceStats {
                ally_label: "5 cánh quân Giải phóng",
                ally_strength: "4 Quân đoàn chủ lực (1, 2, 3, 4) & Đoàn 232 tương đương Quân đoàn",
                enemy_label: "Tuyến phòng thủ Sài Gòn",
                enemy_strength: "Quân đoàn 3 và các sư đoàn phòng thủ vòng ngoài Xuân Lộc – Tây Ninh",
                decisive_factor: "Hợp vây đồng tâm 5 cánh quân binh chủng hợp thành đánh thẳng vào 5 mục tiêu đầu não",
            },
            quiz: vec![LabQuizItem {
                id: "hcm-q1",
                question: "Trận mở màn then chốt nào của Chiến dịch Tây Nguyên (3/1975) đã tạo đột biến chiến lược cho Tổng tiến công và nổi dậy Xuân 1975?",
                options: ["Trận Buôn Ma Thuột (10/3/1975)", "Trận Xuân Lộc", "Trận Phan Rang", "Trận Quảng Trị"],
                answer_index: 0,
                explanation: "Đòn nghi binh ở Pleiku – Kon Tum và tiến công bất ngờ giải phóng Buôn Ma Thuột làm sụp đổ toàn bộ hệ thống phòng thủ Tây Nguyên.",
            }],
        }
    } else {
        // World WWII / Global Campaign Scenario
        let heading = if title.trim().is_empty() || s.contains("ww2") || s.contains("thế giới") {
            "Cục diện Chiến tranh Thế giới thứ hai (1939–1945)".to_string()
        } else {
            title.trim().to_string()
        };
        CampaignScenarioOutput {
            scenario_id: "world_ww2",
            heading,
            terrain_kind: "world",
            phases: vec![
                CampaignPhase {
                    period: "1939 – 1941".into(),
                    title: "Bùng nổ chiến tranh & Mở rộng mặt trận".into(),
                    detail: "Phe Trục phát động chiến tranh chớp nhoáng tại châu Âu và mở rộng xung đột sang Liên Xô cùng khu vực Thái Bình Dương.".into(),
                    key_figures: "Khối Đồng minh chống phát xít hình thành".into(),
                    outcome: "Chiến tranh lan rộng trên quy mô toàn cầu.".into(),
                    x: 115.0,
                    y: 125.0,
                },
                CampaignPhase {
                    period: "11/1942 – 2/1943".into(),
                    title: "Bước ngoặt chiến lược Stalingrad".into(),
                    detail: "Hồng quân Liên Xô phản công bao vây đạo quân tinh nhuệ của phát xít Đức tại Stalingrad, giành lại quyền chủ động chiến lược.".into(),
                    key_figures: "Mặt trận Xô – Đức".into(),
                    outcome: "Xoay chuyển hoàn toàn cục diện Chiến tranh Thế giới thứ hai.".into(),
                    x: 255.0,
                    y: 95.0,
                },
                CampaignPhase {
                    period: "6/6/1944".into(),
                    title: "Mở Mặt trận thứ hai tại Normandie".into(),
                    detail: "Liên quân Đồng minh đổ bộ quy mô lớn lên bờ biển Normandie (Pháp), phối hợp gọng kìm Đông – Tây siết chặt Berlin.".into(),
                    key_figures: "Liên quân Đồng minh Tây Âu & Hồng quân".into(),
                    outcome: "Giải phóng Tây Âu, đẩy phát xít Đức vào thế bị kẹp hai sườn.".into(),
                    x: 375.0,
                    y: 155.0,
                },
                CampaignPhase {
                    period: "5/1945 – 8/1945".into(),
                    title: "Kết thúc chiến tranh ở châu Âu & châu Á".into(),
                    detail: "Đức đầu hàng không điều kiện tháng 5/1945; Nhật Bản đầu hàng tháng 8/1945, tạo thời cơ thuận lợi cho phong trào giải phóng dân tộc.".into(),
                    key_figures: "Liên Hợp Quốc thành lập (10/1945)".into(),
                    outcome: "Chủ nghĩa phát xít bị tiêu diệt, xác lập trật tự thế giới mới.".into(),
                    x: 490.0,
                    y: 130.0,
                },
            ],
            routes: vec![
                RouteArrow { from: [115.0, 125.0], to: [252.0, 96.0], ctrl: [185.0, 72.0], label: "Mặt trận Đông Âu".into(), side: "enemy", activate_at: 1 },
                RouteArrow { from: [258.0, 96.0], to: [372.0, 152.0], ctrl: [320.0, 92.0], label: "Phản công từ Stalingrad về Tây".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [140.0, 195.0], to: [370.0, 156.0], ctrl: [255.0, 205.0], label: "Đổ bộ Normandie (6/1944)".into(), side: "ally", activate_at: 2 },
                RouteArrow { from: [378.0, 155.0], to: [488.0, 130.0], ctrl: [435.0, 165.0], label: "Chấm dứt chiến tranh toàn cầu".into(), side: "ally", activate_at: 3 },
            ],
            force_stats: ForceStats {
                ally_label: "Khối Đồng minh chống phát xít",
                ally_strength: "Liên Xô, Mỹ, Anh, Pháp cùng lực lượng kháng chiến các dân tộc",
                enemy_label: "Phe Trục phát xít",
                enemy_strength: "Đức, Ý, Nhật Bản",
                decisive_factor: "Sức mạnh liên minh chống phát xít toàn cầu & bước ngoặt Stalingrad",
            },
            quiz: vec![LabQuizItem {
                id: "ww2-q1",
                question: "Trận đánh nào được xem là bước ngoặt xoay chuyển cục diện Chiến tranh Thế giới thứ hai trên chiến trường châu Âu?",
                options: [
                    "Chiến thắng Stalingrad (1942–1943)",
                    "Hội nghị Vécxai (1919)",
                    "Khủng hoảng kinh tế 1929–1933",
                    "Thành lập Cộng đồng châu Âu (1967)",
                ],
                answer_index: 0,
                explanation: "Chiến thắng Stalingrad chấm dứt thế tiến công của phát xít Đức, chuyển quyền chủ động chiến lược sang phe Đồng minh.",
            }],
        }
    };

    serde_json::to_string(&scenario).unwrap_or_else(|_| "{}".to_string())
}

/* ============================================================================
   2. ENGLISH IPA VOWEL TRAPEZOID, 12 TENSES & VIETNAMESE 6-TONE F0 CONTOUR
   ============================================================================ */

#[derive(Debug, Clone, Serialize)]
pub struct IpaVowelSpec {
    pub key: &'static str,
    pub ipa: &'static str,
    pub word: &'static str,
    pub example: &'static str,
    pub x: f32,
    pub y: f32,
    pub f1: u32,
    pub f2: u32,
    pub f3: u32,
    pub rounded: bool,
    pub height_vi: &'static str,
    pub backness_vi: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct MinimalPairSpec {
    pub id: &'static str,
    pub contrast: &'static str,
    pub word_a: &'static str,
    pub ipa_a: &'static str,
    pub word_b: &'static str,
    pub ipa_b: &'static str,
    pub tip_vi: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct TenseTimelineSpec {
    pub id: &'static str,
    pub name: &'static str,
    pub name_vi: &'static str,
    pub formula: &'static str,
    pub signal_words: &'static str,
    pub example: &'static str,
    pub passive: &'static str,
    pub span: [f32; 2],
    pub point: Option<f32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SentenceTransformSpec {
    pub id: &'static str,
    pub kind: &'static str,
    pub source: &'static str,
    pub target: &'static str,
    pub rule_vi: &'static str,
}

pub fn lab_lang_ipa_catalog_json_impl() -> String {
    let vowels = vec![
        IpaVowelSpec { key: "i:", ipa: "iː", word: "see", example: "see /siː/", x: 64.0, y: 36.0, f1: 270, f2: 2290, f3: 3010, rounded: false, height_vi: "Khép (cao)", backness_vi: "Hàng trước" },
        IpaVowelSpec { key: "I", ipa: "ɪ", word: "sit", example: "sit /sɪt/", x: 102.0, y: 62.0, f1: 390, f2: 1990, f3: 2550, rounded: false, height_vi: "Gần khép", backness_vi: "Trước-giữa" },
        IpaVowelSpec { key: "e", ipa: "e", word: "bed", example: "bed /bed/", x: 96.0, y: 108.0, f1: 530, f2: 1840, f3: 2480, rounded: false, height_vi: "Nửa khép", backness_vi: "Hàng trước" },
        IpaVowelSpec { key: "ae", ipa: "æ", word: "cat", example: "cat /kæt/", x: 126.0, y: 162.0, f1: 660, f2: 1720, f3: 2410, rounded: false, height_vi: "Gần mở", backness_vi: "Hàng trước" },
        IpaVowelSpec { key: "3:", ipa: "ɜː", word: "bird", example: "bird /bɜːd/", x: 180.0, y: 96.0, f1: 490, f2: 1350, f3: 1690, rounded: false, height_vi: "Trung bình dài", backness_vi: "Hàng giữa" },
        IpaVowelSpec { key: "schwa", ipa: "ə", word: "about", example: "about /əˈbaʊt/", x: 182.0, y: 118.0, f1: 500, f2: 1500, f3: 2500, rounded: false, height_vi: "Trung bình nhẹ", backness_vi: "Hàng giữa" },
        IpaVowelSpec { key: "ʌ", ipa: "ʌ", word: "cup", example: "cup /kʌp/", x: 214.0, y: 150.0, f1: 640, f2: 1190, f3: 2390, rounded: false, height_vi: "Nửa mở", backness_vi: "Giữa-sau" },
        IpaVowelSpec { key: "a:", ipa: "ɑː", word: "father", example: "father /ˈfɑːðə/", x: 262.0, y: 184.0, f1: 730, f2: 1090, f3: 2440, rounded: false, height_vi: "Mở (thấp)", backness_vi: "Hàng sau" },
        IpaVowelSpec { key: "ɒ", ipa: "ɒ", word: "hot", example: "hot /hɒt/", x: 278.0, y: 166.0, f1: 650, f2: 950, f3: 2420, rounded: true, height_vi: "Mở (tròn môi)", backness_vi: "Hàng sau" },
        IpaVowelSpec { key: "o:", ipa: "ɔː", word: "law", example: "law /lɔː/", x: 274.0, y: 126.0, f1: 570, f2: 840, f3: 2410, rounded: true, height_vi: "Nửa mở (tròn môi)", backness_vi: "Hàng sau" },
        IpaVowelSpec { key: "ʊ", ipa: "ʊ", word: "book", example: "book /bʊk/", x: 242.0, y: 66.0, f1: 440, f2: 1020, f3: 2240, rounded: true, height_vi: "Gần khép (tròn môi)", backness_vi: "Sau-giữa" },
        IpaVowelSpec { key: "u:", ipa: "uː", word: "blue", example: "blue /bluː/", x: 280.0, y: 38.0, f1: 300, f2: 870, f3: 2240, rounded: true, height_vi: "Khép (tròn môi)", backness_vi: "Hàng sau" },
    ];

    let minimal_pairs = vec![
        MinimalPairSpec { id: "mp1", contrast: "/iː/ vs /ɪ/", word_a: "sheep", ipa_a: "/ʃiːp/", word_b: "ship", ipa_b: "/ʃɪp/", tip_vi: "Kéo dài và căng khóe miệng với /iː/; thả lỏng ngắn gọn với /ɪ/." },
        MinimalPairSpec { id: "mp2", contrast: "/e/ vs /æ/", word_a: "men", ipa_a: "/men/", word_b: "man", ipa_b: "/mæn/", tip_vi: "Hạ rộng hàm dưới hơn khi phát âm /æ/." },
        MinimalPairSpec { id: "mp3", contrast: "/ʊ/ vs /uː/", word_a: "full", ipa_a: "/fʊl/", word_b: "fool", ipa_b: "/fuːl/", tip_vi: "Tròn môi sâu và ngân dài với /uː/; ngắn nhẹ với /ʊ/." },
        MinimalPairSpec { id: "mp4", contrast: "/ʌ/ vs /ɑː/", word_a: "cut", ipa_a: "/kʌt/", word_b: "cart", ipa_b: "/kɑːt/", tip_vi: "/ʌ/ bật nhanh ở giữa miệng; /ɑː/ mở sâu khoang miệng phía sau." },
    ];

    let tenses = vec![
        TenseTimelineSpec { id: "past_perf", name: "Past Perfect", name_vi: "Quá khứ hoàn thành", formula: "S + had + V3/ed", signal_words: "before, after, by the time + QKĐ", example: "The train had departed before we arrived.", passive: "The report had been submitted before noon.", span: [6.0, 20.0], point: Some(20.0) },
        TenseTimelineSpec { id: "past_perf_cont", name: "Past Perfect Continuous", name_vi: "Quá khứ hoàn thành tiếp diễn", formula: "S + had been + V-ing", signal_words: "for, since, how long + before QK", example: "She had been practicing for two hours before the concert.", passive: "Rarely used in passive form.", span: [8.0, 22.0], point: Some(22.0) },
        TenseTimelineSpec { id: "past_simple", name: "Past Simple", name_vi: "Quá khứ đơn", formula: "S + V2/ed", signal_words: "yesterday, last week, in 2020, ago", example: "She wrote an inspiring essay yesterday.", passive: "An inspiring essay was written by her yesterday.", span: [22.0, 26.0], point: Some(24.0) },
        TenseTimelineSpec { id: "past_cont", name: "Past Continuous", name_vi: "Quá khứ tiếp diễn", formula: "S + was/were + V-ing", signal_words: "at 8 PM yesterday, while, when", example: "They were analyzing the data at 8 PM.", passive: "The data was being analyzed at 8 PM.", span: [18.0, 34.0], point: None },
        TenseTimelineSpec { id: "present_perf", name: "Present Perfect", name_vi: "Hiện tại hoàn thành", formula: "S + have/has + V3/ed", signal_words: "already, yet, just, since, for, so far", example: "We have completed three interactive labs.", passive: "Three interactive labs have been completed by us.", span: [26.0, 50.0], point: Some(50.0) },
        TenseTimelineSpec { id: "present_perf_cont", name: "Present Perfect Continuous", name_vi: "Hiện tại hoàn thành tiếp diễn", formula: "S + have/has been + V-ing", signal_words: "all morning, for 3 hours, since Monday", example: "Researchers have been testing the solar cell all week.", passive: "Rarely used in passive form.", span: [28.0, 52.0], point: Some(50.0) },
        TenseTimelineSpec { id: "present_simple", name: "Present Simple", name_vi: "Hiện tại đơn", formula: "S + V(s/es)", signal_words: "always, usually, every day, often", example: "Water boils at 100 degrees Celsius.", passive: "The experiment is conducted every Monday.", span: [36.0, 64.0], point: Some(50.0) },
        TenseTimelineSpec { id: "present_cont", name: "Present Continuous", name_vi: "Hiện tại tiếp diễn", formula: "S + am/is/are + V-ing", signal_words: "now, right now, at the moment, Look!", example: "Students are building a neural model right now.", passive: "A neural model is being built right now.", span: [44.0, 56.0], point: None },
        TenseTimelineSpec { id: "future_simple", name: "Future Simple", name_vi: "Tương lai đơn", formula: "S + will + V0", signal_words: "tomorrow, next month, I think, soon", example: "She will present her research tomorrow.", passive: "Her research will be presented tomorrow.", span: [72.0, 76.0], point: Some(74.0) },
        TenseTimelineSpec { id: "future_cont", name: "Future Continuous", name_vi: "Tương lai tiếp diễn", formula: "S + will be + V-ing", signal_words: "at this time tomorrow, at 9 AM next Monday", example: "At 9 AM tomorrow, we will be taking the physics exam.", passive: "Rarely used in passive form.", span: [68.0, 82.0], point: None },
        TenseTimelineSpec { id: "future_perf", name: "Future Perfect", name_vi: "Tương lai hoàn thành", formula: "S + will have + V3/ed", signal_words: "by tomorrow, by June, by the time + HTĐ", example: "By June, we will have mastered all twelve tenses.", passive: "By June, all twelve tenses will have been mastered.", span: [52.0, 88.0], point: Some(88.0) },
        TenseTimelineSpec { id: "future_perf_cont", name: "Future Perfect Continuous", name_vi: "Tương lai hoàn thành tiếp diễn", formula: "S + will have been + V-ing", signal_words: "by next year + for ...", example: "By May, she will have been studying English for ten years.", passive: "Rarely used in passive form.", span: [50.0, 92.0], point: Some(92.0) },
    ];

    let transformations = vec![
        SentenceTransformSpec {
            id: "tr_passive",
            kind: "Câu chủ động → Câu bị động",
            source: "Scientists designed the clean-energy prototype in 2025.",
            target: "The clean-energy prototype was designed by scientists in 2025.",
            rule_vi: "Đưa tân ngữ lên làm chủ ngữ, chia động từ to be theo thì câu gốc + V3/ed.",
        },
        SentenceTransformSpec {
            id: "tr_reported",
            kind: "Câu trực tiếp → Câu tường thuật",
            source: "Lan said, \"I am preparing for the national olympiad now.\"",
            target: "Lan said that she was preparing for the national olympiad then.",
            rule_vi: "Lùi một bậc thì (am → was), đổi đại từ (I → she) và trạng từ thời gian (now → then).",
        },
        SentenceTransformSpec {
            id: "tr_inversion",
            kind: "Đảo ngữ nhấn mạnh trạng từ phủ định",
            source: "We had hardly started the experiment when the sensor chimed.",
            target: "Hardly had we started the experiment when the sensor chimed.",
            rule_vi: "Hardly / Scarcely + had + S + V3/ed + when + S + V2/ed.",
        },
        SentenceTransformSpec {
            id: "tr_cond3",
            kind: "Câu điều kiện loại 3 (Trái ngược quá khứ)",
            source: "He missed the bus because he woke up late.",
            target: "If he had not woken up late, he would not have missed the bus.",
            rule_vi: "If + S + had + V3/ed, S + would/could have + V3/ed.",
        },
    ];

    let vn_tones = json!([
        { "id": "ngang", "label": "Ngang (ma)", "sample": "ma", "contour_vi": "Cao, bằng phẳng ổn định" },
        { "id": "huyen", "label": "Huyền (mà)", "sample": "mà", "contour_vi": "Thấp dần đều, êm dịu" },
        { "id": "sac", "label": "Sắc (má)", "sample": "má", "contour_vi": "Đi lên cao mạnh ở nửa sau" },
        { "id": "hoi", "label": "Hỏi (mả)", "sample": "mả", "contour_vi": "Đi xuống thấp rồi uốn nhẹ lên" },
        { "id": "nga", "label": "Ngã (mã)", "sample": "mã", "contour_vi": "Nghẽn thanh hầu giữa âm tiết rồi vút cao" },
        { "id": "nang", "label": "Nặng (mạ)", "sample": "mạ", "contour_vi": "Hạ thấp nhanh và dứt ngắn" }
    ]);

    let sentence_slots = json!({
        "subjects": ["The students", "Our team", "She", "The scientist"],
        "auxiliaries": ["will", "have", "are", "should"],
        "verbs": {
            "will": ["design", "present", "evaluate"],
            "have": ["designed", "presented", "evaluated"],
            "are": ["designing", "presenting", "evaluating"],
            "should": ["design", "present", "evaluate"]
        },
        "objects": ["the solar prototype", "a concise hypothesis", "the acoustic waveform"],
        "time_phrases": ["before Friday", "during the seminar", "for the final exam"]
    });

    serde_json::to_string(&json!({
        "vowels": vowels,
        "minimal_pairs": minimal_pairs,
        "vn_tones": vn_tones,
        "tenses": tenses,
        "sentence_slots": sentence_slots,
        "transformations": transformations
    }))
    .unwrap_or_else(|_| "{}".to_string())
}

pub fn lab_lang_vn_tone_f0_f32_impl(tone_id: &str, base_hz: f32, points: usize) -> Vec<f32> {
    let f0 = if base_hz.is_finite() && base_hz > 20.0 {
        base_hz.clamp(60.0, 400.0)
    } else {
        145.0
    };
    let n = if points == 0 { 32 } else { points.clamp(2, 2048) };
    let tone = tone_id.trim().to_ascii_lowercase();
    let denom = (n - 1) as f32;
    let mut out = Vec::with_capacity(n);

    for i in 0..n {
        let u = (i as f32) / denom;
        let mult = match tone.as_str() {
            "huyen" => 0.95 - 0.25 * u,
            "sac" => 0.98 + 0.45 * u * u,
            "hoi" => 0.92 - 0.34 * (PI * u).sin() + 0.14 * u,
            "nga" => {
                // Realistic glottalization dip around u = 0.42 followed by steep high rise
                let glottal_dip = (-((u - 0.42) / 0.11).powi(2)).exp() * 0.16;
                0.96 - 0.12 * (1.0 - u) + 0.48 * u * u - glottal_dip
            }
            "nang" => 0.88 - 0.36 * u.powf(0.85),
            _ => 1.02 - 0.04 * u, // ngang
        };
        out.push((f0 * mult).clamp(40.0, 600.0));
    }

    out
}
