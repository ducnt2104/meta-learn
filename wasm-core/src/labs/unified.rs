//! Unified Interactive Labs Consolidation Layer.
//! Migrated 100% from frontend/src/labs-catalog/unifiedLabs.ts (zero loss, zero duplicates, zero FPS copy).

use crate::codec::fold_vietnamese;
use crate::labs::LabManifestEntry;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet, HashSet};

#[derive(Debug, Clone, Serialize)]
pub struct UnifiedLabMode {
    #[serde(rename = "labId")]
    pub lab_id: String,
    #[serde(rename = "shortLabel")]
    pub short_label: String,
    pub entry: LabManifestEntry,
}

#[derive(Debug, Clone, Serialize)]
pub struct UnifiedLabGroup {
    pub id: String,
    pub subject: String,
    pub title: String,
    pub subtitle: String,
    pub summary: String,
    pub engine_type: String,
    pub grades: Vec<u8>,
    pub difficulty: String,
    pub modes: Vec<UnifiedLabMode>,
    pub tags: Vec<String>,
    pub curated: bool,
}

fn engine_label(engine: &str) -> &'static str {
    match engine {
        "math_function_2d3d" => "Đồ thị hàm số 2D/3D",
        "math_solid_geometry_3d" => "Hình học không gian 3D",
        "math_calculus" => "Giải tích: Đạo hàm & Tích phân",
        "math_monte_carlo" => "Xác suất & Mô phỏng Monte Carlo",
        "math_vector_matrix" => "Vectơ & Ma trận",
        "physics_mechanics" => "Cơ học & Dao động",
        "physics_circuit" => "Mạch điện DC/AC",
        "physics_optics_waves" => "Quang học & Sóng",
        "physics_em_field_3d" => "Điện từ trường 3D",
        "physics_thermo_nuclear" => "Nhiệt học & Hạt nhân",
        "chem_vsepr_3d" => "Cấu trúc phân tử 3D",
        "chem_titration_kinetics" => "Chuẩn độ & Động học",
        "chem_electrochem" => "Điện hóa học",
        "bio_cell_anatomy_3d" => "Tế bào & Giải phẫu",
        "bio_genetics_ecology" => "Di truyền & Sinh thái",
        "cs_algorithm_visualizer" => "Trực quan hóa thuật toán",
        "cs_logic_cpu" => "Mạch logic & CPU",
        "history_timeline_campaign" => "Dòng thời gian & Chiến dịch",
        "geo_earth_climate_3d" => "Trái Đất & Khí hậu 3D",
        "lit_mindmap_studio" => "Phân tích tác phẩm văn học",
        "lang_ipa_sentence_lab" => "Ngữ âm IPA & Câu",
        _ => "Mô phỏng Tương tác",
    }
}

fn difficulty_rank(d: &str) -> u8 {
    match d {
        "nang_cao" => 2,
        "van_dung" => 1,
        _ => 0,
    }
}

fn strip_prefix_ci<'a>(s: &'a str, prefix: &str) -> Option<&'a str> {
    let s_chars: Vec<char> = s.chars().collect();
    let p_chars: Vec<char> = prefix.chars().collect();
    if s_chars.len() < p_chars.len() {
        return None;
    }
    let head: String = s_chars[..p_chars.len()].iter().collect();
    if head.to_lowercase() == prefix.to_lowercase() {
        let byte_idx: usize = s_chars[..p_chars.len()].iter().map(|c| c.len_utf8()).sum();
        Some(&s[byte_idx..])
    } else {
        None
    }
}

fn make_short_mode_label(title: &str, idx: usize) -> String {
    let mut trimmed = title.trim();
    for pref in [
        "Đồ thị hàm số ",
        "Khảo sát ",
        "Mô phỏng ",
        "Thí nghiệm ",
        "Phòng thí nghiệm ",
    ] {
        if let Some(rest) = strip_prefix_ci(trimmed, pref) {
            trimmed = rest.trim();
        }
    }
    let chars: Vec<char> = trimmed.chars().collect();
    let compact = if chars.len() > 34 {
        let s: String = chars[..32].iter().collect();
        format!("{}…", s.trim())
    } else {
        trimmed.to_string()
    };
    format!("{}. {}", idx + 1, compact)
}

fn parabol_mode_label(entry: &LabManifestEntry, idx: usize) -> String {
    let t = fold_vietnamese(&format!("{} {}", entry.id, entry.title));
    if t.contains("dau tam thuc") || t.contains("bat phuong trinh") {
        return "3. Dấu tam thức & BPT".into();
    }
    if t.contains("ung dung") || t.contains("toi uu") {
        return "4. Bài toán tối ưu thực tế".into();
    }
    if t.contains("dinh parabol")
        || t.contains("dinh va")
        || t.contains("delta")
        || t.contains("biet thuc")
    {
        return "2. Đỉnh & Biệt thức Δ".into();
    }
    if t.contains("y = ax") || t.contains("doi xung") {
        return "1. Parabol y = ax²".into();
    }
    make_short_mode_label(&entry.title, idx)
}

struct Blueprint {
    id: &'static str,
    subject: &'static str,
    title: &'static str,
    subtitle: &'static str,
    summary: &'static str,
    engine_type: &'static str,
    matcher: fn(&LabManifestEntry) -> bool,
    parabol_labels: bool,
}

fn match_parabol(e: &LabManifestEntry) -> bool {
    if e.subject != "toan" || e.engine_type != "math_function_2d3d" {
        return false;
    }
    let t = fold_vietnamese(&format!("{} {} {}", e.id, e.title, e.chapter));
    t.contains("parabol") || t.contains("bac hai") || t.contains("tam thuc")
}

fn match_bac_ba(e: &LabManifestEntry) -> bool {
    if e.subject != "toan" || e.engine_type != "math_function_2d3d" {
        return false;
    }
    let t = fold_vietnamese(&format!("{} {} {}", e.id, e.title, e.chapter));
    t.contains("bac ba")
        || t.contains("tuong giao")
        || t.contains("trung phuong")
        || t.contains("phan thuc")
        || t.contains("tiem can")
}

fn match_luong_giac(e: &LabManifestEntry) -> bool {
    if e.subject != "toan" || e.engine_type != "math_function_2d3d" {
        return false;
    }
    let t = fold_vietnamese(&format!("{} {} {}", e.id, e.title, e.chapter));
    t.contains("luong giac")
        || t.contains("sin")
        || t.contains("cos")
        || t.contains("mu")
        || t.contains("log")
}

const BLUEPRINTS: &[Blueprint] = &[
    Blueprint {
        id: "unified-toan-parabol-bac-hai",
        subject: "toan",
        title: "Phòng thí nghiệm Hàm bậc hai & Parabol",
        subtitle: "Trực quan 4 chế độ từ Parabol cơ bản đến Bất phương trình & Tối ưu",
        summary: "Gộp trọn 4 chuyên đề Parabol trong 1 không gian đồ thị trực quan: kéo trực tiếp đỉnh màu cam, xem biệt thức Δ, dấu tam thức và bài toán tối ưu thực tế.",
        engine_type: "math_function_2d3d",
        matcher: match_parabol,
        parabol_labels: true,
    },
    Blueprint {
        id: "unified-toan-ham-bac-ba-dao-ham",
        subject: "toan",
        title: "Phòng thí nghiệm Hàm bậc ba, Bậc bốn & Tương giao",
        subtitle: "Khảo sát cực trị, điểm uốn và biện luận số nghiệm theo tham số m",
        summary: "Kéo tiếp điểm trực tiếp để xem tiếp tuyến, đạo hàm f'(x), điểm cực đại/cực tiểu và đường thẳng y = m cắt đồ thị tại 1, 2 hoặc 3 điểm.",
        engine_type: "math_function_2d3d",
        matcher: match_bac_ba,
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-toan-luong-giac-mu-log",
        subject: "toan",
        title: "Phòng thí nghiệm Hàm Lượng giác, Mũ & Logarit",
        subtitle: "Biên độ, chu kì sóng sin/cos và đối xứng đường y = x của hàm mũ – logarit",
        summary: "Chuyển mượt giữa các họ hàm siêu việt trên cùng hệ trục tọa độ 2D/3D có chế độ X-Ray và công thức động.",
        engine_type: "math_function_2d3d",
        matcher: match_luong_giac,
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-toan-hinh-khong-gian-3d",
        subject: "toan",
        title: "Phòng thí nghiệm Hình học Không gian 3D & Thiết diện",
        subtitle: "Xoay tự do, cắt mặt phẳng thiết diện trên Lập phương, Chóp, Lăng trụ, Trụ, Nón, Cầu",
        summary: "Hợp nhất các mô hình khối đa diện & tròn xoay 3D: thay đổi góc nghiêng mặt cắt và xem ngay hình dạng thiết diện, thể tích, diện tích toàn phần.",
        engine_type: "math_solid_geometry_3d",
        matcher: |e| e.subject == "toan" && e.engine_type == "math_solid_geometry_3d",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-toan-giai-tich-tich-phan",
        subject: "toan",
        title: "Phòng thí nghiệm Đạo hàm, Tích phân & Diện tích Hình phẳng",
        subtitle: "Tổng Riemann, diện tích miền giới hạn và thể tích khối tròn xoay",
        summary: "Quan sát trực quan tổng Riemann hội tụ về tích phân xác định khi tăng số lát cắt n, kèm bảng số liệu thời gian thực.",
        engine_type: "math_calculus",
        matcher: |e| e.subject == "toan" && e.engine_type == "math_calculus",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-toan-xac-suat-thong-ke",
        subject: "toan",
        title: "Phòng thí nghiệm Xác suất & Mô phỏng Monte Carlo",
        subtitle: "Luật số lớn, phân phối chuẩn, nhị thức và biến cố ngẫu nhiên",
        summary: "Chạy hàng nghìn phép thử ngẫu nhiên trong nháy mắt để thấy tần suất thực nghiệm hội tụ về xác suất lý thuyết.",
        engine_type: "math_monte_carlo",
        matcher: |e| e.subject == "toan" && e.engine_type == "math_monte_carlo",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-toan-vecto-hinh-toa-do",
        subject: "toan",
        title: "Phòng thí nghiệm Vectơ, Ma trận & Hình học Tọa độ",
        subtitle: "Tổng hiệu vectơ, tích vô hướng, phép biến hình và đường Conic",
        summary: "Thao tác trực tiếp đầu mút vectơ và biến đổi tuyến tính trên lưới tọa độ sắc nét.",
        engine_type: "math_vector_matrix",
        matcher: |e| e.subject == "toan" && e.engine_type == "math_vector_matrix",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-vatli-co-hoc-dao-dong",
        subject: "vat_li",
        title: "Phòng thí nghiệm Cơ học, Ném xiên & Dao động Điều hòa",
        subtitle: "Chuyển động, định luật Newton, con lắc lò xo – con lắc đơn và bảo toàn cơ năng",
        summary: "Trực quan hóa vectơ vận tốc, gia tốc, lực hồi phục cùng thước đo, đồng hồ bấm giờ và đồ thị động năng – thế năng đồng bộ mượt mà.",
        engine_type: "physics_mechanics",
        matcher: |e| e.subject == "vat_li" && e.engine_type == "physics_mechanics",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-vatli-mach-dien-ohm",
        subject: "vat_li",
        title: "Phòng thí nghiệm Mạch điện & Dòng điện Xoay chiều",
        subtitle: "Định luật Ôm, ghép điện trở nối tiếp/song song và mạch RLC cộng hưởng",
        summary: "Đo trực tiếp cường độ dòng điện, hiệu điện thế và công suất tiêu thụ bằng vôn kế / ampe kế ảo đồng bộ.",
        engine_type: "physics_circuit",
        matcher: |e| e.subject == "vat_li" && e.engine_type == "physics_circuit",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-vatli-quang-hoc-song",
        subject: "vat_li",
        title: "Phòng thí nghiệm Quang học, Thấu kính & Giao thoa Sóng",
        subtitle: "Đường truyền tia sáng qua thấu kính, lăng kính, sóng cơ và giao thoa khe Young",
        summary: "Thay đổi tiêu cự, vị trí vật và bước sóng để quan sát tức thì ảnh thật/ảo và hệ vân giao thoa.",
        engine_type: "physics_optics_waves",
        matcher: |e| e.subject == "vat_li" && e.engine_type == "physics_optics_waves",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-vatli-dien-tu-truong-3d",
        subject: "vat_li",
        title: "Phòng thí nghiệm Điện từ trường 3D & Cảm ứng Điện từ",
        subtitle: "Đường sức điện tích, từ trường ống dây và lực Lorentz trong không gian 3D",
        summary: "Xoay khung cảnh 3D để quan sát quy tắc bàn tay trái/phải và quỹ đạo hạt mang điện trong từ trường.",
        engine_type: "physics_em_field_3d",
        matcher: |e| e.subject == "vat_li" && e.engine_type == "physics_em_field_3d",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-vatli-nhiet-hat-nhan",
        subject: "vat_li",
        title: "Phòng thí nghiệm Nhiệt học, Khí lí tưởng & Vật lí Hạt nhân",
        subtitle: "Đẳng quá trình khí lí tưởng, chu kì bán rã phóng xạ và năng lượng liên kết",
        summary: "Khảo sát chuyển động phân tử khí, đồ thị p-V-T và đường cong phân rã phóng xạ theo thời gian.",
        engine_type: "physics_thermo_nuclear",
        matcher: |e| e.subject == "vat_li" && e.engine_type == "physics_thermo_nuclear",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-hoahoc-phan-tu-3d",
        subject: "hoa_hoc",
        title: "Phòng thí nghiệm Cấu trúc Phân tử 3D & Hình học VSEPR",
        subtitle: "Mô hình phân tử vô cơ/hữu cơ 3D, góc liên kết và đồng phân không gian",
        summary: "Xoay trực tiếp mô hình cầu – thanh 3D để nhận diện dạng hình học tứ diện, chóp tam giác, thẳng và phân cực phân tử.",
        engine_type: "chem_vsepr_3d",
        matcher: |e| e.subject == "hoa_hoc" && e.engine_type == "chem_vsepr_3d",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-hoahoc-chuan-do-dong-hoc",
        subject: "hoa_hoc",
        title: "Phòng thí nghiệm Chuẩn độ pH, Cân bằng & Tốc độ Phản ứng",
        subtitle: "Đường cong chuẩn độ axit-bazơ, cân bằng Le Chatelier và động học phản ứng",
        summary: "Điều chỉnh nồng độ, nhiệt độ, chất xúc tác để thấy điểm tương đương pH và tốc độ va chạm hiệu quả.",
        engine_type: "chem_titration_kinetics",
        matcher: |e| e.subject == "hoa_hoc" && e.engine_type == "chem_titration_kinetics",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-hoahoc-dien-hoa",
        subject: "hoa_hoc",
        title: "Phòng thí nghiệm Pin Điện hóa & Điện phân Dung dịch",
        subtitle: "Suất điện động chuẩn, chiều dòng electron và sản phẩm tại hai điện cực",
        summary: "Chọn cặp oxi hóa – khử và cường độ dòng điện để quan sát sự hòa tan/bám kim loại trên Catot – Anot.",
        engine_type: "chem_electrochem",
        matcher: |e| e.subject == "hoa_hoc" && e.engine_type == "chem_electrochem",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-sinhhoc-te-bao-giai-phau-3d",
        subject: "sinh_hoc",
        title: "Phòng thí nghiệm Tế bào 3D, ADN & Giải phẫu Sinh học",
        subtitle: "Cấu trúc bào quan 3D, nhân đôi ADN – phiên mã và hệ cơ quan người",
        summary: "Khám phá lát cắt không gian 3D tế bào nhân thực, chuỗi xoắn kép ADN và tuần hoàn máu trực quan.",
        engine_type: "bio_cell_anatomy_3d",
        matcher: |e| e.subject == "sinh_hoc" && e.engine_type == "bio_cell_anatomy_3d",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-sinhhoc-di-truyen-sinh-thai",
        subject: "sinh_hoc",
        title: "Phòng thí nghiệm Di truyền Mendel, Quần thể & Hệ Sinh thái",
        subtitle: "Quy luật lai, cân bằng Hardy–Weinberg và động lực học quần thể – lưới thức ăn",
        summary: "Thay đổi kiểu gen bố mẹ và nhân tố sinh thái để theo dõi tỷ lệ kiểu hình và biến động số lượng cá thể.",
        engine_type: "bio_genetics_ecology",
        matcher: |e| e.subject == "sinh_hoc" && e.engine_type == "bio_genetics_ecology",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-tinhoc-thuat-toan",
        subject: "tin_hoc",
        title: "Phòng thí nghiệm Thuật toán, Đồ thị & Quy hoạch động",
        subtitle: "Chạy từng bước Sắp xếp, Tìm kiếm, BFS/DFS/Dijkstra và Bảng phương án DP",
        summary: "Theo dõi trực tiếp số phép so sánh, hoán đổi và độ phức tạp thời gian theo từng bước thực thi.",
        engine_type: "cs_algorithm_visualizer",
        matcher: |e| e.subject == "tin_hoc" && e.engine_type == "cs_algorithm_visualizer",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-tinhoc-logic-cpu",
        subject: "tin_hoc",
        title: "Phòng thí nghiệm Mạch Logic, Hệ Nhị phân & Kiến trúc CPU",
        subtitle: "Cổng logic AND/OR/XOR, mạch cộng nhị phân, thanh ghi và truyền tin mạng",
        summary: "Bật tắt tín hiệu đầu vào 0/1 để quan sát bảng chân trị và dòng dữ liệu chạy qua bộ xử lý.",
        engine_type: "cs_logic_cpu",
        matcher: |e| e.subject == "tin_hoc" && e.engine_type == "cs_logic_cpu",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-diali-trai-dat-khi-hau-3d",
        subject: "dia_li",
        title: "Phòng thí nghiệm Địa cầu 3D, Khí hậu & Địa hình Tự nhiên",
        subtitle: "Chuyển động tự quay – mùa, đới khí hậu, kiến tạo mảng và biểu đồ khí hậu",
        summary: "Xoay quả địa cầu 3D, thay đổi độ nghiêng trục Trái Đất và vĩ độ để thấy quy luật ngày đêm, nhiệt độ và lượng mưa.",
        engine_type: "geo_earth_climate_3d",
        matcher: |e| e.subject == "dia_li" && e.engine_type == "geo_earth_climate_3d",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-lichsu-dong-thoi-gian-chien-dich",
        subject: "lich_su",
        title: "Phòng thí nghiệm Dòng thời gian & Chiến dịch Lịch sử",
        subtitle: "Diễn biến trực quan các cuộc kháng chiến, cách mạng và mốc sự kiện trọng tâm",
        summary: "Kéo thanh thời gian để xem tương quan lực lượng, mũi tiến công và ý nghĩa lịch sử từng giai đoạn.",
        engine_type: "history_timeline_campaign",
        matcher: |e| e.subject == "lich_su" && e.engine_type == "history_timeline_campaign",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-nguvan-tu-duy-tac-pham",
        subject: "ngu_van",
        title: "Phòng thí nghiệm Phân tích Tác phẩm & Sơ đồ Tư duy Ngữ văn",
        subtitle: "Mạch cảm xúc, kết cấu cốt truyện, hệ thống nhân vật và biện pháp tu từ",
        summary: "Trực quan hóa cấu trúc luận điểm, nghệ thuật ngôn từ và liên hệ so sánh giữa các tác phẩm văn học.",
        engine_type: "lit_mindmap_studio",
        matcher: |e| e.subject == "ngu_van" && e.engine_type == "lit_mindmap_studio",
        parabol_labels: false,
    },
    Blueprint {
        id: "unified-tienganh-ipa-ngu-phap",
        subject: "tieng_anh",
        title: "Phòng thí nghiệm Phát âm IPA, Trọng âm & Cấu trúc Câu Tiếng Anh",
        subtitle: "Bảng phiên âm IPA tương tác, trục thì động từ và chuyển đổi cấu trúc câu",
        summary: "Luyện phân biệt nguyên âm – phụ âm IPA, thì động từ trên trục thời gian và biến đổi câu chủ động/bị động.",
        engine_type: "lang_ipa_sentence_lab",
        matcher: |e| e.subject == "tieng_anh" && e.engine_type == "lang_ipa_sentence_lab",
        parabol_labels: false,
    },
];

#[allow(clippy::too_many_arguments)]
fn build_group(
    id: String,
    subject: String,
    title: String,
    subtitle: String,
    summary: String,
    engine_type: String,
    entries: Vec<LabManifestEntry>,
    curated: bool,
    parabol_labels: bool,
) -> UnifiedLabGroup {
    let grades_set: BTreeSet<u8> = entries.iter().map(|e| e.grade).collect();
    let grades: Vec<u8> = grades_set.into_iter().collect();

    let mut max_diff = "co_ban".to_string();
    let mut tags = Vec::new();
    let mut seen_tags = HashSet::new();

    for e in &entries {
        if difficulty_rank(&e.difficulty) > difficulty_rank(&max_diff) {
            max_diff = e.difficulty.clone();
        }
        for t in &e.tags {
            if seen_tags.insert(t.clone()) && tags.len() < 12 {
                tags.push(t.clone());
            }
        }
    }

    let modes = entries
        .into_iter()
        .enumerate()
        .map(|(idx, entry)| {
            let short_label = if parabol_labels {
                parabol_mode_label(&entry, idx)
            } else {
                make_short_mode_label(&entry.title, idx)
            };
            UnifiedLabMode {
                lab_id: entry.id.clone(),
                short_label,
                entry,
            }
        })
        .collect();

    UnifiedLabGroup {
        id,
        subject,
        title,
        subtitle,
        summary,
        engine_type,
        grades,
        difficulty: max_diff,
        modes,
        tags,
        curated,
    }
}

pub fn build_unified_lab_groups(entries: &[LabManifestEntry]) -> Vec<UnifiedLabGroup> {
    let mut claimed: HashSet<String> = HashSet::with_capacity(entries.len());
    let mut result: Vec<UnifiedLabGroup> = Vec::new();

    for bp in BLUEPRINTS {
        let mut matched: Vec<LabManifestEntry> = entries
            .iter()
            .filter(|e| !claimed.contains(&e.id) && (bp.matcher)(e))
            .cloned()
            .collect();
        if matched.is_empty() {
            continue;
        }
        for m in &matched {
            claimed.insert(m.id.clone());
        }

        if matched.len() <= 8 {
            result.push(build_group(
                bp.id.to_string(),
                bp.subject.to_string(),
                bp.title.to_string(),
                bp.subtitle.to_string(),
                bp.summary.to_string(),
                bp.engine_type.to_string(),
                matched,
                true,
                bp.parabol_labels,
            ));
        } else {
            matched.sort_by(|a, b| {
                a.grade
                    .cmp(&b.grade)
                    .then_with(|| fold_vietnamese(&a.chapter).cmp(&fold_vietnamese(&b.chapter)))
            });
            let chunk_size = 6usize;
            let total_chunks = matched.len().div_ceil(chunk_size);
            for (ci, chunk) in matched.chunks(chunk_size).enumerate() {
                let chunk_idx = ci + 1;
                let min_g = chunk.iter().map(|x| x.grade).min().unwrap_or(10);
                let max_g = chunk.iter().map(|x| x.grade).max().unwrap_or(12);
                let grade_tag = if min_g == max_g {
                    format!("Lớp {min_g}")
                } else {
                    format!("Lớp {min_g}–{max_g}")
                };
                let lead_chapter = chunk
                    .first()
                    .map(|x| x.chapter.clone())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| bp.subtitle.to_string());
                let title = if total_chunks == 1 {
                    bp.title.to_string()
                } else {
                    format!("{} — Phần {} ({})", bp.title, chunk_idx, grade_tag)
                };
                result.push(build_group(
                    format!("{}-p{}", bp.id, chunk_idx),
                    bp.subject.to_string(),
                    title,
                    lead_chapter,
                    bp.summary.to_string(),
                    bp.engine_type.to_string(),
                    chunk.to_vec(),
                    true,
                    bp.parabol_labels,
                ));
            }
        }
    }

    // Group remaining unclaimed entries by (subject, engine_type) in chunks of <= 6
    let mut leftovers: BTreeMap<(String, String), Vec<LabManifestEntry>> = BTreeMap::new();
    for e in entries {
        if claimed.contains(&e.id) {
            continue;
        }
        leftovers
            .entry((e.subject.clone(), e.engine_type.clone()))
            .or_default()
            .push(e.clone());
    }

    for ((subject, engine), list) in leftovers {
        let eng_title = engine_label(&engine);
        let list_len = list.len();
        for (ci, chunk) in list.chunks(6).enumerate() {
            let part_idx = ci + 1;
            let title = if list_len <= 6 {
                format!("Phòng thí nghiệm {eng_title}")
            } else {
                format!("Phòng thí nghiệm {eng_title} — Nhóm {part_idx}")
            };
            let subtitle = chunk
                .first()
                .map(|x| x.chapter.clone())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| eng_title.to_string());
            let summary = chunk
                .first()
                .map(|x| x.summary.clone())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| format!("Gồm {} chế độ thực hành tương tác trực quan.", chunk.len()));
            result.push(build_group(
                format!("unified-{subject}-{engine}-{part_idx}"),
                subject.clone(),
                title,
                subtitle,
                summary,
                engine.clone(),
                chunk.to_vec(),
                false,
                false,
            ));
        }
    }

    result
}
