//! 9-Subject GDPT 2018 Curriculum Prerequisite Knowledge Graph & Remediation Path Resolver
//! (`curriculum_knowledge_graph`).
//!
//! Encodes authentic Vietnamese high-school (Grades 10–12) concept dependency DAGs across
//! all 9 national exam subjects (`Toán học`, `Vật lí`, `Hóa học`, `Sinh học`, `Tin học`,
//! `Ngữ văn`, `Lịch sử`, `Địa lí`, `Tiếng Anh`).
//!
//! Capabilities:
//! - Deterministic reverse-BFS prerequisite closure from any list of weak topics / keywords
//! - Kahn's topological ordering guaranteeing foundation concepts appear before dependent ones
//! - Study-hour & day-count scheduling aligned to a student's daily study budget
//! - High-impact bottleneck detection (which foundational concept unlocks the most downstream weight)
//! - 100% plain Vietnamese pedagogical copy — zero internal technical jargon.

use serde::Serialize;
use std::collections::{BTreeSet, HashMap, HashSet, VecDeque};

#[derive(Debug, Clone, Copy)]
struct ConceptNodeSeed {
    id: &'static str,
    title_vi: &'static str,
    grade: u8,
    chapter_vi: &'static str,
    prerequisites: &'static [&'static str],
    exam_weight_pct: u8,
    study_minutes: u16,
    core_summary_vi: &'static str,
    practice_tip_vi: &'static str,
}

#[derive(Debug, Clone, Copy)]
struct SubjectGraphPack {
    subject_id: &'static str,
    subject_vi: &'static str,
    aliases: &'static [&'static str],
    nodes: &'static [ConceptNodeSeed],
}

#[derive(Debug, Clone, Serialize)]
pub struct KnowledgeGraphNodeView {
    pub id: String,
    pub title_vi: String,
    pub grade: u8,
    pub chapter_vi: String,
    pub prerequisites: Vec<String>,
    pub unlocks: Vec<String>,
    pub exam_weight_pct: u8,
    pub study_minutes: u16,
    pub core_summary_vi: String,
    pub practice_tip_vi: String,
    pub depth: usize,
    pub is_weak_target: bool,
    pub is_prerequisite_gap: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct KnowledgeGraphEdgeView {
    pub from_id: String,
    pub to_id: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RemediationStepView {
    pub step_order: usize,
    pub day_number: usize,
    pub node_id: String,
    pub title_vi: String,
    pub grade: u8,
    pub chapter_vi: String,
    pub role_label_vi: &'static str,
    pub study_minutes: u16,
    pub exam_weight_pct: u8,
    pub core_summary_vi: String,
    pub practice_tip_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BottleneckInsightView {
    pub node_id: String,
    pub title_vi: String,
    pub grade: u8,
    pub unlocked_node_count: usize,
    pub unlocked_exam_weight_pct: u32,
    pub reason_vi: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CurriculumKnowledgeGraphReport {
    pub subject_id: String,
    pub subject_vi: String,
    pub available_subjects: Vec<String>,
    pub total_nodes: usize,
    pub total_edges: usize,
    pub matched_weak_ids: Vec<String>,
    pub total_remediation_minutes: u32,
    pub estimated_days: usize,
    pub nodes: Vec<KnowledgeGraphNodeView>,
    pub edges: Vec<KnowledgeGraphEdgeView>,
    pub remediation_plan: Vec<RemediationStepView>,
    pub top_bottlenecks: Vec<BottleneckInsightView>,
    pub guidance_vi: String,
}

const SUBJECT_GRAPHS: &[SubjectGraphPack] = &[
    // =========================================================================
    // 1. TOÁN HỌC (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "toan",
        subject_vi: "Toán học",
        aliases: &["toan", "toán", "math", "dai so", "giai tich", "hinh hoc"],
        nodes: &[
            ConceptNodeSeed {
                id: "math_10_menh_de_tap_hop",
                title_vi: "Mệnh đề, Tập hợp và Khoảng nghiệm",
                grade: 10,
                chapter_vi: "Mệnh đề và Tập hợp",
                prerequisites: &[],
                exam_weight_pct: 4,
                study_minutes: 30,
                core_summary_vi: "Biểu diễn tập xác định, giao – hợp – hiệu các khoảng số thực và mệnh đề đảo, phản chứng.",
                practice_tip_vi: "Luôn vẽ trục số khi giao nhiều điều kiện xác định để tránh sót đầu mút ngoặc vuông/tròn.",
            },
            ConceptNodeSeed {
                id: "math_10_ham_bac_hai",
                title_vi: "Hàm số bậc hai và Bất phương trình bậc hai",
                grade: 10,
                chapter_vi: "Hàm số bậc hai và Đồ thị",
                prerequisites: &["math_10_menh_de_tap_hop"],
                exam_weight_pct: 6,
                study_minutes: 35,
                core_summary_vi: "Xét dấu tam thức bậc hai theo biệt thức Delta, đỉnh parabol và điều kiện luôn dương/âm trên R.",
                practice_tip_vi: "Ghi nhớ quy tắc 'trong trái, ngoài cùng' và kiểm tra riêng trường hợp hệ số a = 0 khi có tham số m.",
            },
            ConceptNodeSeed {
                id: "math_10_vecto_toa_do_oxy",
                title_vi: "Vectơ, Tích vô hướng và Tọa độ Oxy",
                grade: 10,
                chapter_vi: "Vectơ và Tọa độ mặt phẳng",
                prerequisites: &["math_10_menh_de_tap_hop"],
                exam_weight_pct: 6,
                study_minutes: 40,
                core_summary_vi: "Tổng hiệu vectơ, tích vô hướng, phương trình đường thẳng – đường tròn và khoảng cách từ điểm tới đường.",
                practice_tip_vi: "Đổi thẳng từ vectơ pháp tuyến sang vectơ chỉ phương bằng quy tắc đổi chỗ và đảo một dấu.",
            },
            ConceptNodeSeed {
                id: "math_10_to_hop_xac_suat",
                title_vi: "Quy tắc đếm, Tổ hợp và Xác suất cổ điển",
                grade: 10,
                chapter_vi: "Đại số tổ hợp & Xác suất",
                prerequisites: &["math_10_menh_de_tap_hop"],
                exam_weight_pct: 7,
                study_minutes: 40,
                core_summary_vi: "Phân biệt chỉnh hợp (có thứ tự) với tổ hợp (không thứ tự), biến cố đối và không gian mẫu.",
                practice_tip_vi: "Khi bài hỏi 'có ít nhất một...', ưu tiên tính qua biến cố đối 1 - P(A ngang) để giảm sai sót chia trường hợp.",
            },
            ConceptNodeSeed {
                id: "math_11_luong_giac",
                title_vi: "Hàm số lượng giác và Phương trình lượng giác",
                grade: 11,
                chapter_vi: "Lượng giác",
                prerequisites: &["math_10_ham_bac_hai"],
                exam_weight_pct: 6,
                study_minutes: 45,
                core_summary_vi: "Công thức cộng, nhân đôi, hạ bậc và tìm nghiệm phương trình lượng giác cơ bản trên đoạn cho trước.",
                practice_tip_vi: "Biểu diễn họ nghiệm lên đường tròn lượng giác để đếm chính xác số nghiệm trong khoảng [a; b].",
            },
            ConceptNodeSeed {
                id: "math_11_gioi_han_dao_ham",
                title_vi: "Giới hạn, Liên tục và Quy tắc tính Đạo hàm",
                grade: 11,
                chapter_vi: "Giới hạn và Đạo hàm",
                prerequisites: &["math_10_ham_bac_hai", "math_11_luong_giac"],
                exam_weight_pct: 9,
                study_minutes: 45,
                core_summary_vi: "Giới hạn dãy – hàm số, đạo hàm hàm hợp u(x), ý nghĩa hình học hệ số góc tiếp tuyến và vận tốc tức thời.",
                practice_tip_vi: "Đừng quên nhân thêm u'(x) khi lấy đạo hàm của hàm hợp như sin(2x), căn(u), e^(u).",
            },
            ConceptNodeSeed {
                id: "math_11_mu_logarit",
                title_vi: "Hàm số Mũ và Lôgarit",
                grade: 11,
                chapter_vi: "Mũ và Lôgarit",
                prerequisites: &["math_10_ham_bac_hai", "math_11_gioi_han_dao_ham"],
                exam_weight_pct: 10,
                study_minutes: 45,
                core_summary_vi: "Biến đổi lũy thừa, công thức đổi cơ số lôgarit, phương trình và bất phương trình mũ – lôgarit.",
                practice_tip_vi: "Với bất phương trình lôgarit cơ số 0 < a < 1 phải ĐỔI CHIỀU bất đẳng thức và đặt điều kiện biểu thức > 0 ngay đầu bài.",
            },
            ConceptNodeSeed {
                id: "math_11_hinh_khong_gian",
                title_vi: "Quan hệ vuông góc, Góc và Khoảng cách không gian",
                grade: 11,
                chapter_vi: "Hình học không gian",
                prerequisites: &["math_10_vecto_toa_do_oxy"],
                exam_weight_pct: 9,
                study_minutes: 50,
                core_summary_vi: "Chứng minh đường vuông mặt, góc giữa đường và mặt, góc nhị diện, khoảng cách điểm – mặt và hai đường chéo nhau.",
                practice_tip_vi: "Luôn tìm chân đường cao của hình chóp trước tiên rồi quy mọi khoảng cách về chân đường cao.",
            },
            ConceptNodeSeed {
                id: "math_12_khao_sat_ham_so",
                title_vi: "Ứng dụng Đạo hàm khảo sát và vẽ Đồ thị hàm số",
                grade: 12,
                chapter_vi: "Ứng dụng đạo hàm",
                prerequisites: &["math_11_gioi_han_dao_ham"],
                exam_weight_pct: 16,
                study_minutes: 55,
                core_summary_vi: "Tính đơn điệu, cực trị, giá trị lớn nhất – nhỏ nhất, đường tiệm cận đứng/ngang/xiên và bài toán tối ưu thực tế.",
                practice_tip_vi: "Phân biệt rõ 'điểm cực đại của hàm số' (x0) với 'giá trị cực đại' (y0) và 'điểm cực đại của đồ thị' (x0; y0).",
            },
            ConceptNodeSeed {
                id: "math_12_nguyen_ham_tich_phan",
                title_vi: "Nguyên hàm, Tích phân và Diện tích – Thể tích",
                grade: 12,
                chapter_vi: "Nguyên hàm và Tích phân",
                prerequisites: &["math_11_gioi_han_dao_ham", "math_11_mu_logarit", "math_12_khao_sat_ham_so"],
                exam_weight_pct: 14,
                study_minutes: 55,
                core_summary_vi: "Bảng nguyên hàm cơ bản, tính chất tích phân, ứng dụng tính diện tích hình phẳng và thể tích khối tròn xoay.",
                practice_tip_vi: "Khi tính diện tích hình phẳng nhớ giữ dấu giá trị tuyệt đối |f(x) - g(x)| và tách cận tại các giao điểm.",
            },
            ConceptNodeSeed {
                id: "math_12_toa_do_oxyz",
                title_vi: "Hệ trục tọa độ Oxyz: Mặt phẳng, Đường thẳng, Mặt cầu",
                grade: 12,
                chapter_vi: "Phương pháp tọa độ trong không gian",
                prerequisites: &["math_10_vecto_toa_do_oxy", "math_11_hinh_khong_gian"],
                exam_weight_pct: 15,
                study_minutes: 55,
                core_summary_vi: "Tích có hướng, phương trình mặt phẳng, đường thẳng tham số – chính tắc, mặt cầu và bài toán khoảng cách/góc Oxyz.",
                practice_tip_vi: "Kiểm tra nhanh vectơ tích có hướng bằng cách nhân vô hướng lại với hai vectơ ban đầu — kết quả phải đúng bằng 0.",
            },
            ConceptNodeSeed {
                id: "math_12_xac_suat_bayes_thong_ke",
                title_vi: "Thống kê mẫu ghép nhóm & Xác suất có điều kiện (Bayes)",
                grade: 12,
                chapter_vi: "Thống kê & Xác suất lớp 12",
                prerequisites: &["math_10_to_hop_xac_suat"],
                exam_weight_pct: 10,
                study_minutes: 40,
                core_summary_vi: "Khoảng tứ phân vị, phương sai, độ lệch chuẩn mẫu ghép nhóm; công thức xác suất toàn phần và công thức Bayes.",
                practice_tip_vi: "Vẽ sơ đồ cây 2 nhánh với xác suất trên từng cạnh để viết công thức xác suất toàn phần và Bayes không bao giờ nhầm.",
            },
        ],
    },
    // =========================================================================
    // 2. VẬT LÍ (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "vat_li",
        subject_vi: "Vật lí",
        aliases: &["vat li", "vật lí", "vat ly", "vật lý", "phys", "lí", "lý"],
        nodes: &[
            ConceptNodeSeed {
                id: "phys_10_dong_hoc",
                title_vi: "Chuyển động thẳng biến đổi đều & Chuyển động ném",
                grade: 10,
                chapter_vi: "Động học",
                prerequisites: &[],
                exam_weight_pct: 6,
                study_minutes: 35,
                core_summary_vi: "Đồ thị vận tốc – thời gian, gia tốc không đổi, rơi tự do và phân tích hai trục chuyển động ném ngang.",
                practice_tip_vi: "Quy ước chiều dương rõ ràng ngay đầu bài để tránh nhầm dấu gia tốc khi vật chuyển động chậm dần đều.",
            },
            ConceptNodeSeed {
                id: "phys_10_dong_luc_nang_luong",
                title_vi: "Ba định luật Newton, Công, Cơ năng & Động lượng",
                grade: 10,
                chapter_vi: "Động lực học & Bảo toàn",
                prerequisites: &["phys_10_dong_hoc"],
                exam_weight_pct: 9,
                study_minutes: 40,
                core_summary_vi: "Tổng hợp lực, định luật II Newton, định luật bảo toàn cơ năng và bảo toàn động lượng trong va chạm.",
                practice_tip_vi: "Luôn vẽ đủ các lực tác dụng lên vật và chiếu xuống trục song song/vuông góc mặt phẳng nghiêng.",
            },
            ConceptNodeSeed {
                id: "phys_11_dao_dong_dieu_hoa",
                title_vi: "Dao động điều hòa & Năng lượng dao động",
                grade: 11,
                chapter_vi: "Dao động",
                prerequisites: &["phys_10_dong_luc_nang_luong"],
                exam_weight_pct: 12,
                study_minutes: 45,
                core_summary_vi: "Phương trình x = A cos(ωt + φ), hệ thức độc lập thời gian, con lắc lò xo – con lắc đơn và cộng hưởng cơ.",
                practice_tip_vi: "Dùng đường tròn pha để tính thời gian ngắn nhất đi giữa hai li độ thay vì giải phương trình lượng giác dài.",
            },
            ConceptNodeSeed {
                id: "phys_11_song_co_giao_thoa",
                title_vi: "Sóng cơ, Giao thoa sóng và Sóng dừng",
                grade: 11,
                chapter_vi: "Sóng",
                prerequisites: &["phys_11_dao_dong_dieu_hoa"],
                exam_weight_pct: 12,
                study_minutes: 45,
                core_summary_vi: "Bước sóng λ = v/f, điều kiện cực đại/cực tiểu giao thoa hai nguồn kết hợp, sóng dừng hai đầu cố định và một đầu tự do.",
                practice_tip_vi: "Khoảng cách giữa hai nút hoặc hai bụng liên tiếp là λ/2, còn giữa một nút và một bụng kề nhau là λ/4.",
            },
            ConceptNodeSeed {
                id: "phys_11_dien_truong_mach_dien",
                title_vi: "Điện trường, Tụ điện và Định luật Ôm toàn mạch",
                grade: 11,
                chapter_vi: "Điện trường & Dòng điện không đổi",
                prerequisites: &["phys_10_dong_luc_nang_luong"],
                exam_weight_pct: 10,
                study_minutes: 40,
                core_summary_vi: "Định luật Coulomb, hiệu điện thế, ghép tụ, suất điện động nguồn điện và công suất tiêu thụ mạch kín.",
                practice_tip_vi: "Chú ý đổi đơn vị điện dung (µF = 10^-6 F, nF = 10^-9 F) và kiểm tra điện trở trong r của nguồn.",
            },
            ConceptNodeSeed {
                id: "phys_12_vat_li_nhiet",
                title_vi: "Nội năng, Nhiệt dung riêng, Nhiệt nóng chảy & Hóa hơi",
                grade: 12,
                chapter_vi: "Vật lí nhiệt",
                prerequisites: &["phys_10_dong_luc_nang_luong"],
                exam_weight_pct: 14,
                study_minutes: 45,
                core_summary_vi: "Định luật I Nhiệt động lực học ΔU = A + Q, phương trình cân bằng nhiệt và chuyển thể có nhiệt ẩn.",
                practice_tip_vi: "Quy ước dấu ΔU = A + Q: nhận nhiệt Q > 0, truyền nhiệt Q < 0; nhận công A > 0, thực hiện công A < 0.",
            },
            ConceptNodeSeed {
                id: "phys_12_khi_li_tuong",
                title_vi: "Mô hình động học phân tử & Phương trình Khí lí tưởng",
                grade: 12,
                chapter_vi: "Khí lí tưởng",
                prerequisites: &["phys_12_vat_li_nhiet"],
                exam_weight_pct: 14,
                study_minutes: 45,
                core_summary_vi: "Các đẳng quá trình (Boyle, Charles), phương trình pV = nRT, áp suất khí theo động năng tịnh tiến trung bình.",
                practice_tip_vi: "Bắt buộc đổi nhiệt độ sang Kelvin T(K) = t(°C) + 273 và đồng bộ đơn vị p, V với hằng số R = 8,31 J/(mol·K).",
            },
            ConceptNodeSeed {
                id: "phys_12_tu_truong_cam_ung",
                title_vi: "Từ trường, Lực từ, Cảm ứng điện từ & Dòng xoay chiều",
                grade: 12,
                chapter_vi: "Từ trường",
                prerequisites: &["phys_11_dien_truong_mach_dien", "phys_11_dao_dong_dieu_hoa"],
                exam_weight_pct: 15,
                study_minutes: 50,
                core_summary_vi: "Lực từ F = BIl sinα, từ thông Φ, định luật Faraday – Lenz, máy biến áp và giá trị hiệu dụng xoay chiều.",
                practice_tip_vi: "Phân biệt góc α giữa dây dẫn với B (dùng sinα) và góc θ giữa pháp tuyến khung dây với B (dùng cosθ).",
            },
            ConceptNodeSeed {
                id: "phys_12_hat_nhan",
                title_vi: "Cấu trúc hạt nhân, Năng lượng liên kết & Phóng xạ",
                grade: 12,
                chapter_vi: "Vật lí hạt nhân",
                prerequisites: &["phys_10_dong_luc_nang_luong"],
                exam_weight_pct: 13,
                study_minutes: 45,
                core_summary_vi: "Độ hụt khối Δm, năng lượng liên kết riêng, phản ứng phân hạch/nhiệt hạch và quy luật phân rã phóng xạ theo chu kì T.",
                practice_tip_vi: "Số hạt nhân con tạo thành bằng số hạt nhân mẹ bị phân rã: ΔN = N0(1 - 2^(-t/T)).",
            },
        ],
    },
    // =========================================================================
    // 3. HÓA HỌC (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "hoa_hoc",
        subject_vi: "Hóa học",
        aliases: &["hoa hoc", "hóa học", "hoa", "hóa", "chem"],
        nodes: &[
            ConceptNodeSeed {
                id: "chem_10_cau_tao_lien_ket",
                title_vi: "Cấu hình electron, Bảng tuần hoàn & Liên kết hóa học",
                grade: 10,
                chapter_vi: "Cấu tạo nguyên tử & Liên kết",
                prerequisites: &[],
                exam_weight_pct: 7,
                study_minutes: 35,
                core_summary_vi: "Viết cấu hình e đến Z = 30, quy luật biến đổi bán kính/độ âm điện và phân biệt liên kết ion – cộng hóa trị.",
                practice_tip_vi: "Chú ý hai trường hợp bán bão hòa/bão hòa đặc biệt: Cr (Z=24: 3d5 4s1) và Cu (Z=29: 3d10 4s1).",
            },
            ConceptNodeSeed {
                id: "chem_10_oxh_khu_enthalpy",
                title_vi: "Phản ứng Oxi hóa – Khử & Biến thiên Enthalpy",
                grade: 10,
                chapter_vi: "Oxi hóa – Khử & Năng lượng hóa học",
                prerequisites: &["chem_10_cau_tao_lien_ket"],
                exam_weight_pct: 9,
                study_minutes: 40,
                core_summary_vi: "Xác định số oxi hóa, bảo toàn electron, tính ΔrH°298 từ nhiệt tạo thành chuẩn và năng lượng liên kết.",
                practice_tip_vi: "Nhớ khẩu quyết: 'Khử cho – O nhận'; ΔrH° < 0 là phản ứng tỏa nhiệt, ΔrH° > 0 là thu nhiệt.",
            },
            ConceptNodeSeed {
                id: "chem_11_can_bang_ph",
                title_vi: "Cân bằng hóa học, Le Chatelier & pH dung dịch",
                grade: 11,
                chapter_vi: "Cân bằng hóa học",
                prerequisites: &["chem_10_oxh_khu_enthalpy"],
                exam_weight_pct: 9,
                study_minutes: 40,
                core_summary_vi: "Hằng số cân bằng Kc, chiều chuyển dịch cân bằng theo nồng độ/áp suất/nhiệt độ, thuyết Bronsted-Lowry và chuẩn độ acid-base.",
                practice_tip_vi: "Chỉ nhiệt độ mới làm thay đổi hằng số cân bằng Kc; chất xúc tác chỉ làm tăng tốc độ đạt cân bằng.",
            },
            ConceptNodeSeed {
                id: "chem_11_huu_co_nen_tang",
                title_vi: "Đại cương Hữu cơ, Hydrocarbon, Alcohol & Carbonyl",
                grade: 11,
                chapter_vi: "Hóa học hữu cơ lớp 11",
                prerequisites: &["chem_10_cau_tao_lien_ket"],
                exam_weight_pct: 12,
                study_minutes: 45,
                core_summary_vi: "Danh pháp IUPAC, đồng phân cấu tạo/hình học, phổ IR nhận biết nhóm chức và phản ứng đặc trưng của anken, alcohol, aldehyde, carboxylic acid.",
                practice_tip_vi: "Ghi nhớ vùng phổ hồng ngoại: -OH tù rộng ở 3200–3600 cm^-1, nhóm C=O sắc nhọn ở ~1700 cm^-1.",
            },
            ConceptNodeSeed {
                id: "chem_12_ester_lipid",
                title_vi: "Ester, Chất béo (Lipid) & Xà phòng – Chất giặt rửa",
                grade: 12,
                chapter_vi: "Ester – Lipid",
                prerequisites: &["chem_11_huu_co_nen_tang", "chem_11_can_bang_ph"],
                exam_weight_pct: 14,
                study_minutes: 45,
                core_summary_vi: "Phản ứng ester hóa thuận nghịch, thủy phân trong kiềm (xà phòng hóa), chất béo không no (triolein/trilinolein) và bảo toàn khối lượng.",
                practice_tip_vi: "Ester của phenol (RCOOC6H5) phản ứng với NaOH theo tỉ lệ mol 1:2 và tạo 2 muối + nước (không tạo alcohol).",
            },
            ConceptNodeSeed {
                id: "chem_12_carbohydrate",
                title_vi: "Carbohydrate: Glucose, Fructose, Saccharose, Tinh bột & Cellulose",
                grade: 12,
                chapter_vi: "Carbohydrate",
                prerequisites: &["chem_11_huu_co_nen_tang"],
                exam_weight_pct: 12,
                study_minutes: 40,
                core_summary_vi: "Cấu tạo mạch vòng, phản ứng với Cu(OH)2, thuốc thử Tollens (tráng bạc), nước bromine và thủy phân polysaccharide.",
                practice_tip_vi: "Cả glucose và fructose đều tráng bạc, nhưng chỉ glucose làm mất màu nước bromine.",
            },
            ConceptNodeSeed {
                id: "chem_12_amine_amino_acid_polymer",
                title_vi: "Amine, Amino acid, Peptide, Protein & Polymer",
                grade: 12,
                chapter_vi: "Hợp chất chứa Nitrogen & Polymer",
                prerequisites: &["chem_11_huu_co_nen_tang", "chem_11_can_bang_ph"],
                exam_weight_pct: 14,
                study_minutes: 45,
                core_summary_vi: "Tính base của amine, tính lưỡng tính và điểm đẳng điện của amino acid, phản ứng màu biuret của peptide (từ tripeptide trở lên) và trùng hợp/trùng ngưng.",
                practice_tip_vi: "Aniline có tính base yếu không làm đổi màu quỳ tím; dipeptide KHÔNG có phản ứng màu biuret.",
            },
            ConceptNodeSeed {
                id: "chem_12_pin_dien_dien_phan",
                title_vi: "Thế điện cực chuẩn, Pin điện hóa & Điện phân",
                grade: 12,
                chapter_vi: "Pin điện và Điện phân",
                prerequisites: &["chem_10_oxh_khu_enthalpy"],
                exam_weight_pct: 13,
                study_minutes: 50,
                core_summary_vi: "Quy tắc alpha dự đoán chiều phản ứng, sức điện động chuẩn E°pin = E°catode - E°anode, thứ tự điện phân và định luật Faraday.",
                practice_tip_vi: "Trong pin điện: Anode là cực âm (xảy ra oxi hóa), Cathode là cực dương (xảy ra khử). Trong bình điện phân dấu hai cực đảo lại nhưng bản chất oxi hóa/khử tại Anode/Cathode giữ nguyên.",
            },
            ConceptNodeSeed {
                id: "chem_12_kim_loai_phuc_chat",
                title_vi: "Đại cương Kim loại, Nhóm IA/IIA, Kim loại chuyển tiếp & Phức chất",
                grade: 12,
                chapter_vi: "Kim loại & Phức chất",
                prerequisites: &["chem_12_pin_dien_dien_phan"],
                exam_weight_pct: 12,
                study_minutes: 45,
                core_summary_vi: "Tách kim loại, ăn mòn điện hóa, nước cứng và cách làm mềm, màu sắc phức chất của Cu2+/Fe3+ và nguyên tố chuyển tiếp dãy thứ nhất.",
                practice_tip_vi: "Phân biệt nước cứng tạm thời (HCO3-), vĩnh cửu (Cl-, SO4 2-) và nhớ Na2CO3/Na3PO4 làm mềm được mọi loại nước cứng.",
            },
        ],
    },
    // =========================================================================
    // 4. SINH HỌC (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "sinh_hoc",
        subject_vi: "Sinh học",
        aliases: &["sinh hoc", "sinh học", "sinh", "bio"],
        nodes: &[
            ConceptNodeSeed {
                id: "bio_10_te_bao_phan_bao",
                title_vi: "Cấu trúc tế bào, Nguyên phân và Giảm phân",
                grade: 10,
                chapter_vi: "Sinh học tế bào",
                prerequisites: &[],
                exam_weight_pct: 9,
                study_minutes: 35,
                core_summary_vi: "Chức năng bào quan, vận chuyển qua màng, diễn biến NST trong nguyên phân và giảm phân tạo giao tử.",
                practice_tip_vi: "Nhớ mốc kì giữa nguyên phân có 2n NST kép xếp 1 hàng, còn kì giữa giảm phân I xếp 2 hàng song song.",
            },
            ConceptNodeSeed {
                id: "bio_11_chuyen_hoa_thuc_vat",
                title_vi: "Trao đổi nước, Quang hợp (C3, C4, CAM) & Hô hấp thực vật",
                grade: 11,
                chapter_vi: "Sinh lí thực vật",
                prerequisites: &["bio_10_te_bao_phan_bao"],
                exam_weight_pct: 12,
                study_minutes: 40,
                core_summary_vi: "Pha sáng – chu trình Calvin, sự khác biệt thích nghi không gian (C4) và thời gian (CAM) của thực vật.",
                practice_tip_vi: "Lập bảng so sánh 4 tiêu chí giữa C3, C4 và CAM: chất nhận CO2 đầu tiên, sản phẩm đầu tiên, thời điểm mở khí khổng và năng suất.",
            },
            ConceptNodeSeed {
                id: "bio_11_sinh_li_dong_vat",
                title_vi: "Tuần hoàn, Hô hấp, Tiêu hóa, Miễn dịch & Cảm ứng động vật",
                grade: 11,
                chapter_vi: "Sinh lí động vật",
                prerequisites: &["bio_10_te_bao_phan_bao"],
                exam_weight_pct: 12,
                study_minutes: 40,
                core_summary_vi: "Chu kì tim, huyết áp, vận tốc máu trong hệ mạch, miễn dịch không đặc hiệu/đặc hiệu và cung phản xạ.",
                practice_tip_vi: "Huyết áp giảm dần từ động mạch -> mao mạch -> tĩnh mạch, còn vận tốc máu chậm nhất ở mao mạch do tổng tiết diện lớn nhất.",
            },
            ConceptNodeSeed {
                id: "bio_12_co_so_phan_tu_di_truyen",
                title_vi: "Nhân đôi DNA, Phiên mã, Dịch mã & Điều hòa Operon lac",
                grade: 12,
                chapter_vi: "Di truyền phân tử",
                prerequisites: &["bio_10_te_bao_phan_bao"],
                exam_weight_pct: 16,
                study_minutes: 50,
                core_summary_vi: "Nguyên tắc bổ sung – bán bảo toàn, mã di truyền, tổng hợp chuỗi polypeptide và cơ chế bật/tắt operon lac ở E. coli.",
                practice_tip_vi: "Cẩn thận chiều mạch khuôn DNA (3' -> 5') và chiều tổng hợp mRNA (5' -> 3') khi đọc trình tự codon.",
            },
            ConceptNodeSeed {
                id: "bio_12_dot_bien_gen_nst",
                title_vi: "Đột biến Gen & Đột biến cấu trúc, số lượng NST",
                grade: 12,
                chapter_vi: "Biến dị di truyền",
                prerequisites: &["bio_12_co_so_phan_tu_di_truyen", "bio_10_te_bao_phan_bao"],
                exam_weight_pct: 13,
                study_minutes: 45,
                core_summary_vi: "Thay thế/thêm/mất cặp nucleotide, mất/lặp/đảo/chuyển đoạn NST, thể lệch bội (2n±1) và đa bội (3n, 4n).",
                practice_tip_vi: "Đột biến thêm/mất 1 cặp nucleotide đầu gen gây dịch khung toàn bộ chuỗi polypeptide nên thường hậu quả nghiêm trọng hơn thay thế 1 cặp.",
            },
            ConceptNodeSeed {
                id: "bio_12_quy_luat_di_truyen",
                title_vi: "Quy luật Mendel, Tương tác gen, Liên kết – Hoán vị & Phả hệ",
                grade: 12,
                chapter_vi: "Di truyền nhiễm sắc thể",
                prerequisites: &["bio_10_te_bao_phan_bao", "bio_12_dot_bien_gen_nst"],
                exam_weight_pct: 18,
                study_minutes: 55,
                core_summary_vi: "Phân li độc lập, tương tác bổ sung/át chế, hoán vị gen (tần số f <= 50%), di truyền liên kết giới tính và bài toán phả hệ.",
                practice_tip_vi: "Khi giải phả hệ: bố mẹ bình thường sinh con bị bệnh => bệnh do alen lặn; nếu con gái bị bệnh thì gen nằm trên NST thường.",
            },
            ConceptNodeSeed {
                id: "bio_12_quan_the_tien_hoa_sinh_thai",
                title_vi: "Di truyền Quần thể (Hardy–Weinberg), Tiến hóa & Sinh thái học",
                grade: 12,
                chapter_vi: "Quần thể, Tiến hóa & Sinh thái",
                prerequisites: &["bio_12_quy_luat_di_truyen"],
                exam_weight_pct: 20,
                study_minutes: 45,
                core_summary_vi: "Cấu trúc cân bằng p² + 2pq + q² = 1, các nhân tố tiến hóa, ổ sinh thái, chuỗi – lưới thức ăn và chu trình sinh địa hóa.",
                practice_tip_vi: "Chọn lọc tự nhiên tác động trực tiếp lên kiểu hình, gián tiếp làm biến đổi tần số alen theo một hướng xác định.",
            },
        ],
    },
    // =========================================================================
    // 5. TIN HỌC (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "tin_hoc",
        subject_vi: "Tin học",
        aliases: &["tin hoc", "tin học", "tin", "cs", "info", "cntt"],
        nodes: &[
            ConceptNodeSeed {
                id: "cs_10_bieu_dien_du_lieu",
                title_vi: "Hệ nhị phân, Biểu diễn dữ liệu & Cổng logic cơ bản",
                grade: 10,
                chapter_vi: "Máy tính và Xã hội tri thức",
                prerequisites: &[],
                exam_weight_pct: 10,
                study_minutes: 30,
                core_summary_vi: "Chuyển đổi hệ 2 – 10 – 16, mã hóa ký tự Unicode/UTF-8, dung lượng ảnh/âm thanh và bảng chân trị AND/OR/NOT/XOR.",
                practice_tip_vi: "Nhớ nhanh các lũy thừa của 2 từ 2^0 đến 2^10 (1024) để đổi nhị phân sang thập phân trong 5 giây.",
            },
            ConceptNodeSeed {
                id: "cs_10_lap_trinh_python",
                title_vi: "Cấu trúc điều khiển, Hàm, Xâu và Danh sách (Python)",
                grade: 10,
                chapter_vi: "Giải quyết vấn đề với máy tính",
                prerequisites: &["cs_10_bieu_dien_du_lieu"],
                exam_weight_pct: 15,
                study_minutes: 45,
                core_summary_vi: "Rẽ nhánh if/elif, vòng lặp for/while, cắt xâu (slicing), danh sách 1D/2D và phạm vi biến cục bộ – toàn cục.",
                practice_tip_vi: "Trong Python, range(a, b) dừng ở b - 1 và phép gán list b = a chỉ sao chép tham chiếu (muốn bản sao dùng a.copy()).",
            },
            ConceptNodeSeed {
                id: "cs_11_thuat_toan_ctdl",
                title_vi: "Tìm kiếm, Sắp xếp, Đệ quy & Độ phức tạp O(n)",
                grade: 11,
                chapter_vi: "Kĩ thuật lập trình & Thuật toán",
                prerequisites: &["cs_10_lap_trinh_python"],
                exam_weight_pct: 18,
                study_minutes: 50,
                core_summary_vi: "Tìm kiếm nhị phân O(log n), sắp xếp chọn/chèn/trộn/nhanh, ngăn xếp – hàng đợi và đánh giá thời gian chạy.",
                practice_tip_vi: "Tìm kiếm nhị phân chỉ áp dụng đúng khi mảng đã được sắp xếp tăng dần hoặc giảm dần.",
            },
            ConceptNodeSeed {
                id: "cs_11_csdl_quan_he_sql",
                title_vi: "Cơ sở dữ liệu quan hệ, Khóa chính/ngoại & Truy vấn SQL",
                grade: 11,
                chapter_vi: "Cơ sở dữ liệu",
                prerequisites: &["cs_10_bieu_dien_du_lieu"],
                exam_weight_pct: 18,
                study_minutes: 45,
                core_summary_vi: "Thiết kế bảng chuẩn hóa, khóa chính – khóa ngoại, câu lệnh SELECT / WHERE / JOIN / GROUP BY / ORDER BY.",
                practice_tip_vi: "WHERE lọc từng bản ghi trước khi gom nhóm, còn HAVING lọc trên kết quả hàm tổng hợp sau GROUP BY.",
            },
            ConceptNodeSeed {
                id: "cs_12_mang_may_tinh",
                title_vi: "Thiết bị mạng, Giao thức TCP/IP, Địa chỉ IP & An toàn số",
                grade: 12,
                chapter_vi: "Mạng máy tính và Internet",
                prerequisites: &["cs_10_bieu_dien_du_lieu"],
                exam_weight_pct: 15,
                study_minutes: 40,
                core_summary_vi: "Phân biệt Hub, Switch, Router, Access Point; vai trò IP/DNS/HTTP/HTTPS và đạo đức, ứng xử văn minh trên không gian mạng.",
                practice_tip_vi: "Switch chuyển khung dữ liệu theo địa chỉ MAC trong mạng LAN, còn Router định tuyến gói tin giữa các mạng khác nhau theo địa chỉ IP.",
            },
            ConceptNodeSeed {
                id: "cs_12_html_css_web",
                title_vi: "Thiết kế trang Web với HTML5, Biểu mẫu & CSS3",
                grade: 12,
                chapter_vi: "Tạo trang Web",
                prerequisites: &["cs_10_lap_trinh_python"],
                exam_weight_pct: 14,
                study_minutes: 40,
                core_summary_vi: "Cấu trúc thẻ ngữ nghĩa HTML, bảng, form nhập liệu, bộ chọn CSS (tag, class, id, hậu duệ), Box Model và độ ưu tiên CSS.",
                practice_tip_vi: "Thứ tự độ ưu tiên CSS từ thấp đến cao: bộ chọn thẻ < .class < #id < style nội tuyến.",
            },
            ConceptNodeSeed {
                id: "cs_12_tri_tue_nhan_tao",
                title_vi: "Trí tuệ nhân tạo, Học máy cơ bản & Đạo đức AI",
                grade: 12,
                chapter_vi: "Máy tính và Xã hội tri thức lớp 12",
                prerequisites: &["cs_11_thuat_toan_ctdl"],
                exam_weight_pct: 10,
                study_minutes: 30,
                core_summary_vi: "Đặc trưng cốt lõi của hệ thống AI, phân biệt AI hẹp với AI tổng quát, ứng dụng và cảnh báo thiên kiến/quyền riêng tư.",
                practice_tip_vi: "Luôn kiểm chứng chéo thông tin do công cụ AI sinh ra vì mô hình có thể tạo câu trả lời nghe hợp lý nhưng sai sự thật.",
            },
        ],
    },
    // =========================================================================
    // 6. NGỮ VĂN (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "ngu_van",
        subject_vi: "Ngữ văn",
        aliases: &["ngu van", "ngữ văn", "van", "văn", "lit"],
        nodes: &[
            ConceptNodeSeed {
                id: "lit_10_tieng_viet_tu_tu",
                title_vi: "Biện pháp tu từ, Phương thức biểu đạt & Phong cách ngôn ngữ",
                grade: 10,
                chapter_vi: "Thực hành Tiếng Việt",
                prerequisites: &[],
                exam_weight_pct: 15,
                study_minutes: 35,
                core_summary_vi: "Nhận diện và phân tích hiệu quả thẩm mĩ của ẩn dụ, hoán dụ, điệp ngữ, liệt kê, tương phản, nói mỉa và nghịch ngữ.",
                practice_tip_vi: "Khi trả lời câu hỏi tác dụng biện pháp tu từ, luôn nêu đủ 3 ý: gọi đúng tên + chỉ ra từ ngữ + nêu hiệu quả nội dung & nghệ thuật.",
            },
            ConceptNodeSeed {
                id: "lit_10_doc_hieu_tho",
                title_vi: "Đọc hiểu Thơ trữ tình (thể thơ, hình ảnh, mạch cảm xúc)",
                grade: 10,
                chapter_vi: "Đọc hiểu văn bản Thơ",
                prerequisites: &["lit_10_tieng_viet_tu_tu"],
                exam_weight_pct: 16,
                study_minutes: 40,
                core_summary_vi: "Xác định nhân vật trữ tình, cảm hứng chủ đạo, nhịp điệu, biểu tượng và yếu tố tượng trưng – siêu thực trong thơ.",
                practice_tip_vi: "Đếm số chữ trong các dòng thơ liên tiếp để phân biệt thơ tự do, lục bát, thất ngôn bát cú hay thơ 7 chữ/8 chữ hiện đại.",
            },
            ConceptNodeSeed {
                id: "lit_11_doc_hieu_truyen",
                title_vi: "Đọc hiểu Truyện ngắn, Tiểu thuyết & Điểm nhìn trần thuật",
                grade: 11,
                chapter_vi: "Đọc hiểu văn bản Truyện",
                prerequisites: &["lit_10_tieng_viet_tu_tu"],
                exam_weight_pct: 18,
                study_minutes: 40,
                core_summary_vi: "Phân biệt ngôi kể, sự dịch chuyển điểm nhìn (bên ngoài – bên trong), tình huống truyện và chi tiết nghệ thuật đắt giá.",
                practice_tip_vi: "Tình huống truyện luôn gắn với bước ngoặt làm bộc lộ bản chất nhân vật và tư tưởng chủ đề tác phẩm.",
            },
            ConceptNodeSeed {
                id: "lit_11_van_ban_nghi_luan_thong_tin",
                title_vi: "Đọc hiểu Văn bản Nghị luận & Văn bản Thông tin",
                grade: 11,
                chapter_vi: "Văn bản Nghị luận & Thông tin",
                prerequisites: &["lit_10_tieng_viet_tu_tu"],
                exam_weight_pct: 15,
                study_minutes: 35,
                core_summary_vi: "Xác định luận đề, hệ thống luận điểm – lí lẽ – bằng chứng, thao tác lập luận và phương tiện phi ngôn ngữ (bảng biểu, sơ đồ).",
                practice_tip_vi: "Luận đề là vấn đề bao trùm toàn bài (thường gợi mở ở nhan đề), còn luận điểm là từng ý lớn triển khai luận đề.",
            },
            ConceptNodeSeed {
                id: "lit_12_nghi_luan_xa_hoi",
                title_vi: "Viết đoạn & bài văn Nghị luận xã hội (200 / 600 chữ)",
                grade: 12,
                chapter_vi: "Làm văn Nghị luận xã hội",
                prerequisites: &["lit_11_van_ban_nghi_luan_thong_tin"],
                exam_weight_pct: 20,
                study_minutes: 50,
                core_summary_vi: "Triển khai giải thích, phân tích đa chiều, dẫn chứng thời sự xác thực, đối thoại ý kiến trái chiều và liên hệ hành động bản thân.",
                practice_tip_vi: "Ưu tiên 1–2 dẫn chứng cụ thể, mới mẻ, phân tích ngắn gọn ý nghĩa thay vì kể lể dài dòng.",
            },
            ConceptNodeSeed {
                id: "lit_12_nghi_luan_van_hoc",
                title_vi: "Viết bài Nghị luận văn học & So sánh hai văn bản ngoài SGK",
                grade: 12,
                chapter_vi: "Làm văn Nghị luận văn học",
                prerequisites: &["lit_10_doc_hieu_tho", "lit_11_doc_hieu_truyen"],
                exam_weight_pct: 16,
                study_minutes: 55,
                core_summary_vi: "Phân tích đặc sắc nội dung – hình thức nghệ thuật của ngữ liệu mới và kĩ năng so sánh điểm gặp gỡ, khác biệt giữa hai tác phẩm.",
                practice_tip_vi: "Mọi nhận xét về nội dung đều cần bám sát bằng chứng chữ nghĩa, hình ảnh hoặc giọng điệu trực tiếp từ ngữ liệu đề cho.",
            },
        ],
    },
    // =========================================================================
    // 7. LỊCH SỬ (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "lich_su",
        subject_vi: "Lịch sử",
        aliases: &["lich su", "lịch sử", "su", "sử", "hist"],
        nodes: &[
            ConceptNodeSeed {
                id: "hist_10_van_minh_the_gioi_vn",
                title_vi: "Các nền văn minh Thế giới & Văn minh Đại Việt",
                grade: 10,
                chapter_vi: "Lịch sử Văn minh",
                prerequisites: &[],
                exam_weight_pct: 10,
                study_minutes: 35,
                core_summary_vi: "Thành tựu tiêu biểu của văn minh Ai Cập, Ấn Độ, Trung Hoa, Hy Lạp – La Mã, Cách mạng công nghiệp và văn minh Đại Việt.",
                practice_tip_vi: "Gắn mỗi nền văn minh với dòng sông/không gian địa lí và 3 thành tựu tiêu biểu nhất về chữ viết, kiến trúc, khoa học.",
            },
            ConceptNodeSeed {
                id: "hist_11_chien_tranh_bao_ve_to_quoc",
                title_vi: "Chiến tranh bảo vệ Tổ quốc & Cải cách trong lịch sử Việt Nam",
                grade: 11,
                chapter_vi: "Bảo vệ Tổ quốc & Cải cách",
                prerequisites: &["hist_10_van_minh_the_gioi_vn"],
                exam_weight_pct: 14,
                study_minutes: 40,
                core_summary_vi: "Nghệ thuật quân sự các cuộc kháng chiến chống Tống, Mông – Nguyên, Thanh và cải cách của Hồ Quý Ly, Lê Thánh Tông, Minh Mạng.",
                practice_tip_vi: "Rút ra bài học chung xuyên suốt: khối đại đoàn kết toàn dân và nghệ thuật lấy ít địch nhiều, lấy nhỏ thắng lớn.",
            },
            ConceptNodeSeed {
                id: "hist_12_trat_tu_the_gioi_asean",
                title_vi: "Liên hợp quốc, Trật tự hai cực Ianta & Hiệp hội ASEAN",
                grade: 12,
                chapter_vi: "Thế giới sau 1945 & ASEAN",
                prerequisites: &["hist_10_van_minh_the_gioi_vn"],
                exam_weight_pct: 18,
                study_minutes: 45,
                core_summary_vi: "Vai trò Liên hợp quốc, Chiến tranh lạnh và xu thế đa cực sau 1991; quá trình mở rộng ASEAN từ 5 lên 10 nước và Cộng đồng ASEAN 2015.",
                practice_tip_vi: "Nhớ 3 trụ cột Cộng đồng ASEAN: Chính trị – An ninh (APSC), Kinh tế (AEC) và Văn hóa – Xã hội (ASCC).",
            },
            ConceptNodeSeed {
                id: "hist_12_cmt8_khang_chien_phap",
                title_vi: "Cách mạng tháng Tám 1945 & Kháng chiến chống Pháp (1945–1954)",
                grade: 12,
                chapter_vi: "Cách mạng tháng Tám & Chống Pháp",
                prerequisites: &["hist_11_chien_tranh_bao_ve_to_quoc"],
                exam_weight_pct: 20,
                study_minutes: 50,
                core_summary_vi: "Thời cơ ngàn năm có một tháng 8/1945, đường lối kháng chiến toàn dân – toàn diện – trường kì – tự lực và chiến dịch Điện Biên Phủ 1954.",
                practice_tip_vi: "Nắm trục mốc chiến dịch: Việt Bắc (1947) -> Biên giới (1950) -> Đông – Xuân 1953–1954 -> Điện Biên Phủ (7/5/1954).",
            },
            ConceptNodeSeed {
                id: "hist_12_khang_chien_my_1975",
                title_vi: "Kháng chiến chống Mỹ cứu nước (1954–1975)",
                grade: 12,
                chapter_vi: "Kháng chiến chống Mỹ",
                prerequisites: &["hist_12_cmt8_khang_chien_phap", "hist_12_trat_tu_the_gioi_asean"],
                exam_weight_pct: 20,
                study_minutes: 50,
                core_summary_vi: "Đồng khởi (1960), đánh bại 4 chiến lược chiến tranh của Mỹ, Hiệp định Paris 1973 và Đại thắng mùa Xuân 1975.",
                practice_tip_vi: "Ghép từng chiến lược Mỹ với thắng lợi quyết định của ta: Chiến tranh đặc biệt (Ấp Bắc) -> Cục bộ (Vạn Tường, Tết Mậu Thân) -> Việt Nam hóa (Điện Biên Phủ trên không 1972).",
            },
            ConceptNodeSeed {
                id: "hist_12_doi_moi_doi_ngoai_hcm",
                title_vi: "Công cuộc Đổi mới từ 1986, Đối ngoại & Chủ tịch Hồ Chí Minh",
                grade: 12,
                chapter_vi: "Đổi mới & Đối ngoại Việt Nam",
                prerequisites: &["hist_12_khang_chien_my_1975"],
                exam_weight_pct: 18,
                study_minutes: 45,
                core_summary_vi: "Đường lối Đổi mới Đại hội VI (1986), thành tựu hội nhập quốc tế sâu rộng và dấu ấn lịch sử của Chủ tịch Hồ Chí Minh.",
                practice_tip_vi: "Chú ý trọng tâm của Đổi mới giai đoạn đầu là đổi mới kinh tế (kinh tế hàng hóa nhiều thành phần), đi đôi với ổn định chính trị.",
            },
        ],
    },
    // =========================================================================
    // 8. ĐỊA LÍ (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "dia_li",
        subject_vi: "Địa lí",
        aliases: &["dia li", "địa lí", "dia ly", "địa lý", "dia", "địa", "geo"],
        nodes: &[
            ConceptNodeSeed {
                id: "geo_10_ban_do_bieu_do",
                title_vi: "Kĩ năng Bản đồ, Xử lí bảng số liệu & Nhận diện Biểu đồ",
                grade: 10,
                chapter_vi: "Kĩ năng Địa lí cơ bản",
                prerequisites: &[],
                exam_weight_pct: 16,
                study_minutes: 35,
                core_summary_vi: "Tính mật độ dân số, năng suất, tốc độ tăng trưởng (%), cán cân xuất nhập khẩu và chọn đúng dạng biểu đồ (tròn, miền, cột, đường, kết hợp).",
                practice_tip_vi: "Cơ cấu <= 3 năm dùng biểu đồ tròn; cơ cấu >= 4 năm dùng biểu đồ miền; tốc độ tăng trưởng dùng biểu đồ đường xuất phát tại 100%.",
            },
            ConceptNodeSeed {
                id: "geo_12_tu_nhien_vn",
                title_vi: "Vị trí địa lí, Khí hậu nhiệt đới ẩm gió mùa & Phân hóa thiên nhiên",
                grade: 12,
                chapter_vi: "Địa lí Tự nhiên Việt Nam",
                prerequisites: &["geo_10_ban_do_bieu_do"],
                exam_weight_pct: 22,
                study_minutes: 45,
                core_summary_vi: "Tác động của Biển Đông, gió mùa Đông Bắc/Tây Nam, 3 quy luật phân hóa (Bắc–Nam, Đông–Tây, theo đai cao) và vấn đề sử dụng tài nguyên.",
                practice_tip_vi: "Nhớ ranh giới khí hậu Bắc–Nam ở dãy Bạch Mã (16°B) và mốc đai cận nhiệt trên núi ở miền Bắc (600–700m) thấp hơn miền Nam (900–1000m).",
            },
            ConceptNodeSeed {
                id: "geo_12_dan_cu_do_thi",
                title_vi: "Dân cư, Lao động, Việc làm & Đô thị hóa Việt Nam",
                grade: 12,
                chapter_vi: "Địa lí Dân cư",
                prerequisites: &["geo_10_ban_do_bieu_do"],
                exam_weight_pct: 14,
                study_minutes: 35,
                core_summary_vi: "Cơ cấu dân số vàng và xu hướng già hóa, phân bố dân cư không đều giữa đồng bằng – trung du miền núi, chuyển dịch cơ cấu lao động.",
                practice_tip_vi: "Giải pháp bền vững nhất cho việc làm ở nông thôn là đa dạng hóa kinh tế nông thôn và phát triển công nghiệp chế biến/dịch vụ.",
            },
            ConceptNodeSeed {
                id: "geo_12_nganh_kinh_te",
                title_vi: "Chuyển dịch cơ cấu kinh tế: Nông nghiệp, Công nghiệp & Dịch vụ",
                grade: 12,
                chapter_vi: "Địa lí các ngành kinh tế",
                prerequisites: &["geo_12_tu_nhien_vn", "geo_12_dan_cu_do_thi"],
                exam_weight_pct: 24,
                study_minutes: 50,
                core_summary_vi: "Nông nghiệp hàng hóa công nghệ cao, chuyển dịch năng lượng tái tạo – công nghiệp chế biến chế tạo, giao thông vận tải, du lịch và ngoại thương.",
                practice_tip_vi: "Trong cơ cấu GDP, tỉ trọng nông-lâm-thủy sản giảm nhưng giá trị tuyệt đối vẫn tăng liên tục.",
            },
            ConceptNodeSeed {
                id: "geo_12_vung_kinh_te",
                title_vi: "Địa lí 6 Vùng kinh tế – xã hội & Kinh tế biển đảo",
                grade: 12,
                chapter_vi: "Địa lí các Vùng kinh tế",
                prerequisites: &["geo_12_nganh_kinh_te"],
                exam_weight_pct: 24,
                study_minutes: 55,
                core_summary_vi: "Thế mạnh đặc thù của Trung du miền núi Bắc Bộ, ĐB sông Hồng, Bắc Trung Bộ – Duyên hải Nam Trung Bộ, Tây Nguyên, Đông Nam Bộ và ĐB sông Cửu Long.",
                practice_tip_vi: "Gắn mỗi vùng với 1 thế mạnh số 1: Tây Nguyên (cây công nghiệp lâu năm & thủy điện), Đông Nam Bộ (công nghiệp – dịch vụ – dầu khí), ĐBSCL (lúa gạo, thủy sản, thích ứng xâm nhập mặn).",
            },
        ],
    },
    // =========================================================================
    // 9. TIẾNG ANH (GDPT 2018 — Lớp 10, 11, 12)
    // =========================================================================
    SubjectGraphPack {
        subject_id: "tieng_anh",
        subject_vi: "Tiếng Anh",
        aliases: &["tieng anh", "tiếng anh", "anh", "english", "eng"],
        nodes: &[
            ConceptNodeSeed {
                id: "eng_10_tenses_voice",
                title_vi: "Các thì động từ, Bị động & Sự hòa hợp Chủ – Vị",
                grade: 10,
                chapter_vi: "Ngữ pháp cốt lõi",
                prerequisites: &[],
                exam_weight_pct: 14,
                study_minutes: 35,
                core_summary_vi: "Phân biệt các thì quá khứ/hiện tại hoàn thành/tương lai, câu bị động chuẩn và quy tắc chia động từ với chủ ngữ đặc biệt.",
                practice_tip_vi: "Tìm trạng từ chỉ thời gian (since, for, by the time, ago, while) để chốt thì chính xác trước khi chọn dạng chủ động/bị động.",
            },
            ConceptNodeSeed {
                id: "eng_10_word_forms_collocations",
                title_vi: "Từ loại (Word Forms), Giới từ & Cụm từ cố định (Collocations)",
                grade: 10,
                chapter_vi: "Từ vựng & Cấu tạo từ",
                prerequisites: &["eng_10_tenses_voice"],
                exam_weight_pct: 16,
                study_minutes: 40,
                core_summary_vi: "Quy tắc vị trí Danh/Động/Tính/Trạng từ, cụm động từ (Phrasal Verbs) thông dụng và collocation hay gặp trong đề THPT.",
                practice_tip_vi: "Nhìn ngay từ đứng trước và sau chỗ trống (mạo từ a/an/the, giới từ, động từ nối) để định vị loại từ cần điền.",
            },
            ConceptNodeSeed {
                id: "eng_11_clauses_reduction",
                title_vi: "Mệnh đề quan hệ, Rút gọn mệnh đề & Câu điều kiện",
                grade: 11,
                chapter_vi: "Cấu trúc câu phức",
                prerequisites: &["eng_10_tenses_voice"],
                exam_weight_pct: 18,
                study_minutes: 45,
                core_summary_vi: "Who/whom/which/whose/that, rút gọn mệnh đề quan hệ bằng V-ing / V3-ed / to-V, đảo ngữ và liên từ chỉ nguyên nhân – nhượng bộ.",
                practice_tip_vi: "Không dùng 'that' sau dấu phẩy hoặc sau giới từ; rút gọn chủ động dùng V-ing, bị động dùng quá khứ phân từ V3/ed.",
            },
            ConceptNodeSeed {
                id: "eng_12_arrangement_cloze",
                title_vi: "Sắp xếp hội thoại/đoạn văn & Điền khuyết thông báo/tờ rơi",
                grade: 12,
                chapter_vi: "Kĩ năng viết & Đọc điền (Định dạng 2025+)",
                prerequisites: &["eng_10_word_forms_collocations", "eng_11_clauses_reduction"],
                exam_weight_pct: 24,
                study_minutes: 45,
                core_summary_vi: "Nhận diện tín hiệu liên kết mạch văn (First, Moreover, However, In conclusion, đại từ thay thế) và cấu trúc ngữ pháp trong tờ rơi/thông báo.",
                practice_tip_vi: "Với bài sắp xếp đoạn văn, luôn chốt câu mở đầu (giới thiệu chủ đề, không bắt đầu bằng đại từ thay thế mơ hồ) và cặp câu nối nhau trước.",
            },
            ConceptNodeSeed {
                id: "eng_12_reading_comprehension",
                title_vi: "Đọc hiểu chuyên sâu: Main Idea, Inference, Paraphrase & Reference",
                grade: 12,
                chapter_vi: "Đọc hiểu học thuật",
                prerequisites: &["eng_10_word_forms_collocations", "eng_11_clauses_reduction", "eng_12_arrangement_cloze"],
                exam_weight_pct: 28,
                study_minutes: 55,
                core_summary_vi: "Chiến thuật skimming/scanning, suy luận logic không suy diễn quá đà, tìm câu đồng nghĩa (paraphrase) và chèn câu vào đoạn thích hợp.",
                practice_tip_vi: "Làm câu hỏi chi tiết và từ vựng theo ngữ cảnh trước, để câu hỏi ý chính (Main Idea / Best Title) làm sau cùng khi đã nắm trọn bài đọc.",
            },
        ],
    },
];

fn normalize_vi_match_key(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.trim().to_lowercase().chars() {
        let mapped = match ch {
            'à' | 'á' | 'ạ' | 'ả' | 'ã' | 'â' | 'ầ' | 'ấ' | 'ậ' | 'ẩ' | 'ẫ' | 'ă' | 'ằ' | 'ắ'
            | 'ặ' | 'ẳ' | 'ẵ' => 'a',
            'è' | 'é' | 'ẹ' | 'ẻ' | 'ẽ' | 'ê' | 'ề' | 'ế' | 'ệ' | 'ể' | 'ễ' => 'e',
            'ì' | 'í' | 'ị' | 'ỉ' | 'ĩ' => 'i',
            'ò' | 'ó' | 'ọ' | 'ỏ' | 'õ' | 'ô' | 'ồ' | 'ố' | 'ộ' | 'ổ' | 'ỗ' | 'ơ' | 'ờ' | 'ớ'
            | 'ợ' | 'ở' | 'ỡ' => 'o',
            'ù' | 'ú' | 'ụ' | 'ủ' | 'ũ' | 'ư' | 'ừ' | 'ứ' | 'ự' | 'ử' | 'ữ' => 'u',
            'ỳ' | 'ý' | 'ỵ' | 'ỷ' | 'ỹ' => 'y',
            'đ' => 'd',
            c if c.is_alphanumeric() || c.is_whitespace() => c,
            _ => ' ',
        };
        out.push(mapped);
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn find_subject_pack(raw_subject: &str) -> &'static SubjectGraphPack {
    let key = normalize_vi_match_key(raw_subject);
    if !key.is_empty() {
        // Pass 1: exact subject_id or canonical Vietnamese name match
        for pack in SUBJECT_GRAPHS {
            if key == pack.subject_id || key == normalize_vi_match_key(pack.subject_vi) {
                return pack;
            }
        }
        // Pass 2: exact multi-word alias or whole-token alias match (prevents "li" matching "lich su")
        let tokens: Vec<&str> = key.split_whitespace().collect();
        for pack in SUBJECT_GRAPHS {
            if pack.aliases.iter().any(|a| {
                let na = normalize_vi_match_key(a);
                if na.contains(' ') {
                    key.contains(&na)
                } else {
                    key == na || tokens.iter().any(|t| *t == na)
                }
            }) {
                return pack;
            }
        }
    }
    &SUBJECT_GRAPHS[0]
}

fn compute_topological_depths(nodes: &[ConceptNodeSeed]) -> (Vec<&'static str>, HashMap<&'static str, usize>) {
    let mut indeg: HashMap<&'static str, usize> = HashMap::new();
    let mut adj: HashMap<&'static str, Vec<&'static str>> = HashMap::new();
    let mut order_index: HashMap<&'static str, usize> = HashMap::new();

    for (idx, n) in nodes.iter().enumerate() {
        order_index.insert(n.id, idx);
        indeg.insert(n.id, n.prerequisites.len());
        adj.entry(n.id).or_default();
    }
    for n in nodes {
        for &p in n.prerequisites {
            adj.entry(p).or_default().push(n.id);
        }
    }

    let mut queue: VecDeque<&'static str> = VecDeque::new();
    let mut depth: HashMap<&'static str, usize> = HashMap::new();
    for n in nodes {
        if *indeg.get(n.id).unwrap_or(&0) == 0 {
            queue.push_back(n.id);
            depth.insert(n.id, 0);
        }
    }

    let mut topo: Vec<&'static str> = Vec::with_capacity(nodes.len());
    while let Some(u) = queue.pop_front() {
        topo.push(u);
        let d_u = *depth.get(u).unwrap_or(&0);
        if let Some(children) = adj.get(u) {
            let mut sorted_children = children.clone();
            sorted_children.sort_by_key(|c| *order_index.get(c).unwrap_or(&usize::MAX));
            for v in sorted_children {
                let next_d = d_u + 1;
                let cur_d = depth.entry(v).or_insert(0);
                if next_d > *cur_d {
                    *cur_d = next_d;
                }
                if let Some(rem) = indeg.get_mut(v) {
                    *rem = rem.saturating_sub(1);
                    if *rem == 0 {
                        queue.push_back(v);
                    }
                }
            }
        }
    }

    (topo, depth)
}

/// Resolves the GDPT 2018 curriculum knowledge graph, foundation-first remediation plan,
/// and bottleneck concept insights for any of the 9 high-school subjects.
pub fn build_curriculum_knowledge_graph(
    subject_query: &str,
    weak_topics: &[String],
    grade_filter: Option<u8>,
    daily_minutes: u16,
) -> CurriculumKnowledgeGraphReport {
    let pack = find_subject_pack(subject_query);
    let daily_budget = daily_minutes.clamp(20, 180) as u32;

    let node_by_id: HashMap<&'static str, &ConceptNodeSeed> =
        pack.nodes.iter().map(|n| (n.id, n)).collect();
    let mut unlocks_map: HashMap<&'static str, Vec<&'static str>> = HashMap::new();
    let mut edges: Vec<KnowledgeGraphEdgeView> = Vec::new();
    for n in pack.nodes {
        unlocks_map.entry(n.id).or_default();
        for &p in n.prerequisites {
            unlocks_map.entry(p).or_default().push(n.id);
            edges.push(KnowledgeGraphEdgeView {
                from_id: p.to_string(),
                to_id: n.id.to_string(),
            });
        }
    }

    let (topo_order, depth_map) = compute_topological_depths(pack.nodes);

    // Match student's weak topic queries (by id, title, or chapter via diacritic-folded substring)
    let mut weak_set: BTreeSet<&'static str> = BTreeSet::new();
    for raw in weak_topics {
        let q = normalize_vi_match_key(raw);
        if q.is_empty() {
            continue;
        }
        for n in pack.nodes {
            let id_k = normalize_vi_match_key(n.id);
            let title_k = normalize_vi_match_key(n.title_vi);
            let chap_k = normalize_vi_match_key(n.chapter_vi);
            if id_k == q || title_k.contains(&q) || chap_k.contains(&q) || q.contains(&chap_k) {
                weak_set.insert(n.id);
            }
        }
    }

    // If no weak topics matched and a grade filter is given, focus remediation on that grade's nodes
    if weak_set.is_empty() {
        if let Some(g) = grade_filter {
            for n in pack.nodes {
                if n.grade == g {
                    weak_set.insert(n.id);
                }
            }
        }
    }
    // Default fallback: prioritize high-weight Grade 12 core concepts so student always gets an actionable plan
    if weak_set.is_empty() {
        for n in pack.nodes {
            if n.grade == 12 {
                weak_set.insert(n.id);
            }
        }
    }

    // Reverse BFS to collect all foundational prerequisites required by weak concepts
    let mut closure: HashSet<&'static str> = weak_set.iter().copied().collect();
    let mut rev_q: VecDeque<&'static str> = weak_set.iter().copied().collect();
    while let Some(curr) = rev_q.pop_front() {
        if let Some(node) = node_by_id.get(curr) {
            for &pre in node.prerequisites {
                if closure.insert(pre) {
                    rev_q.push_back(pre);
                }
            }
        }
    }

    // Build foundation-first remediation schedule following Kahn topological order
    let mut remediation_plan: Vec<RemediationStepView> = Vec::new();
    let mut total_remediation_minutes: u32 = 0;
    let mut current_day: usize = 1;
    let mut day_accum: u32 = 0;

    for &nid in &topo_order {
        if !closure.contains(nid) {
            continue;
        }
        let Some(node) = node_by_id.get(nid) else {
            continue;
        };
        let mins = node.study_minutes as u32;
        if day_accum > 0 && day_accum + mins > daily_budget {
            current_day += 1;
            day_accum = 0;
        }
        day_accum += mins;
        total_remediation_minutes += mins;

        let role_label_vi = if weak_set.contains(nid) {
            "Trọng tâm cần vá lỗ hổng"
        } else {
            "Kiến thức nền bắt buộc học trước"
        };

        remediation_plan.push(RemediationStepView {
            step_order: remediation_plan.len() + 1,
            day_number: current_day,
            node_id: node.id.to_string(),
            title_vi: node.title_vi.to_string(),
            grade: node.grade,
            chapter_vi: node.chapter_vi.to_string(),
            role_label_vi,
            study_minutes: node.study_minutes,
            exam_weight_pct: node.exam_weight_pct,
            core_summary_vi: node.core_summary_vi.to_string(),
            practice_tip_vi: node.practice_tip_vi.to_string(),
        });
    }

    // Compute downstream reachability for bottleneck detection
    let mut bottlenecks: Vec<BottleneckInsightView> = Vec::new();
    for n in pack.nodes {
        let mut visited: HashSet<&'static str> = HashSet::new();
        let mut q: VecDeque<&'static str> = VecDeque::new();
        q.push_back(n.id);
        while let Some(u) = q.pop_front() {
            if let Some(children) = unlocks_map.get(u) {
                for &c in children {
                    if visited.insert(c) {
                        q.push_back(c);
                    }
                }
            }
        }
        if !visited.is_empty() {
            let unlocked_weight: u32 = visited
                .iter()
                .filter_map(|id| node_by_id.get(id))
                .map(|m| m.exam_weight_pct as u32)
                .sum();
            bottlenecks.push(BottleneckInsightView {
                node_id: n.id.to_string(),
                title_vi: n.title_vi.to_string(),
                grade: n.grade,
                unlocked_node_count: visited.len(),
                unlocked_exam_weight_pct: unlocked_weight,
                reason_vi: format!(
                    "Nắm chắc chuyên đề lớp {} này giúp mở khóa trực tiếp {} chuyên đề tiếp theo (chiếm khoảng {}% trọng số đề thi).",
                    n.grade,
                    visited.len(),
                    unlocked_weight
                ),
            });
        }
    }
    bottlenecks.sort_by(|a, b| {
        b.unlocked_exam_weight_pct
            .cmp(&a.unlocked_exam_weight_pct)
            .then_with(|| b.unlocked_node_count.cmp(&a.unlocked_node_count))
    });
    bottlenecks.truncate(3);

    // Build full node view list ordered by topological depth then grade
    let mut nodes_view: Vec<KnowledgeGraphNodeView> = pack
        .nodes
        .iter()
        .map(|n| {
            let is_target = weak_set.contains(n.id);
            let is_pre_gap = !is_target && closure.contains(n.id);
            KnowledgeGraphNodeView {
                id: n.id.to_string(),
                title_vi: n.title_vi.to_string(),
                grade: n.grade,
                chapter_vi: n.chapter_vi.to_string(),
                prerequisites: n.prerequisites.iter().map(|s| (*s).to_string()).collect(),
                unlocks: unlocks_map
                    .get(n.id)
                    .cloned()
                    .unwrap_or_default()
                    .into_iter()
                    .map(|s| s.to_string())
                    .collect(),
                exam_weight_pct: n.exam_weight_pct,
                study_minutes: n.study_minutes,
                core_summary_vi: n.core_summary_vi.to_string(),
                practice_tip_vi: n.practice_tip_vi.to_string(),
                depth: *depth_map.get(n.id).unwrap_or(&0),
                is_weak_target: is_target,
                is_prerequisite_gap: is_pre_gap,
            }
        })
        .collect();
    nodes_view.sort_by(|a, b| a.depth.cmp(&b.depth).then_with(|| a.grade.cmp(&b.grade)));

    let pre_gap_count = remediation_plan
        .iter()
        .filter(|s| s.role_label_vi.starts_with("Kiến thức nền"))
        .count();
    let estimated_days = if remediation_plan.is_empty() {
        0
    } else {
        current_day
    };

    let guidance_vi = if pre_gap_count > 0 {
        format!(
            "Lộ trình {} gồm {} chặng ({} phút, dự kiến {} ngày): hệ thống đã xếp {} chuyên đề nền tảng lên trước để bạn học chắc gốc trước khi chinh phục phần trọng tâm.",
            pack.subject_vi,
            remediation_plan.len(),
            total_remediation_minutes,
            estimated_days,
            pre_gap_count
        )
    } else {
        format!(
            "Lộ trình {} gồm {} chặng trọng tâm ({} phút, dự kiến {} ngày với nhịp {} phút/ngày).",
            pack.subject_vi,
            remediation_plan.len(),
            total_remediation_minutes,
            estimated_days,
            daily_budget
        )
    };

    // Deduplicate subject catalog in deterministic order
    let available_subjects: Vec<String> = SUBJECT_GRAPHS
        .iter()
        .map(|p| p.subject_vi.to_string())
        .collect();
    let matched_weak_ids: Vec<String> = weak_set.into_iter().map(|s| s.to_string()).collect();

    CurriculumKnowledgeGraphReport {
        subject_id: pack.subject_id.to_string(),
        subject_vi: pack.subject_vi.to_string(),
        available_subjects,
        total_nodes: nodes_view.len(),
        total_edges: edges.len(),
        matched_weak_ids,
        total_remediation_minutes,
        estimated_days,
        nodes: nodes_view,
        edges,
        remediation_plan,
        top_bottlenecks: bottlenecks,
        guidance_vi,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_9_subject_knowledge_graphs_are_acyclic_valid_dags_without_jargon() {
        assert_eq!(SUBJECT_GRAPHS.len(), 9);
        for pack in SUBJECT_GRAPHS {
            let ids: HashSet<&str> = pack.nodes.iter().map(|n| n.id).collect();
            assert_eq!(ids.len(), pack.nodes.len(), "Duplicate node ID in {}", pack.subject_vi);
            for n in pack.nodes {
                for &p in n.prerequisites {
                    assert!(
                        ids.contains(p),
                        "Missing prerequisite '{p}' in {}",
                        pack.subject_vi
                    );
                    assert_ne!(p, n.id, "Self-loop on {}", n.id);
                }
            }
            let (topo, _) = compute_topological_depths(pack.nodes);
            assert_eq!(
                topo.len(),
                pack.nodes.len(),
                "Cycle detected in knowledge graph for {}",
                pack.subject_vi
            );

            let report = build_curriculum_knowledge_graph(pack.subject_vi, &[], None, 45);
            assert_eq!(report.subject_vi, pack.subject_vi);
            assert!(!report.remediation_plan.is_empty());
            let json_s = serde_json::to_string(&report).unwrap();
            for bad in ["WASM", "MongoDB", "FPS", "JWT", "Azota", "FSRS", "SM-2", "BKT"] {
                assert!(
                    !json_s.contains(bad),
                    "Forbidden technical term '{bad}' leaked in {}",
                    pack.subject_vi
                );
            }
        }
    }

    #[test]
    fn resolves_foundation_prerequisites_before_target_weak_concept() {
        let report = build_curriculum_knowledge_graph(
            "Toán học",
            &["Tích phân".to_string()],
            None,
            60,
        );
        assert_eq!(report.matched_weak_ids, vec!["math_12_nguyen_ham_tich_phan"]);
        let ids: Vec<&str> = report
            .remediation_plan
            .iter()
            .map(|s| s.node_id.as_str())
            .collect();
        let pos_dao_ham = ids
            .iter()
            .position(|&x| x == "math_11_gioi_han_dao_ham")
            .expect("Đạo hàm must be pulled in as prerequisite");
        let pos_tich_phan = ids
            .iter()
            .position(|&x| x == "math_12_nguyen_ham_tich_phan")
            .expect("Tích phân must be in plan");
        assert!(
            pos_dao_ham < pos_tich_phan,
            "Prerequisite Đạo hàm must be scheduled strictly before Tích phân"
        );
        assert!(!report.top_bottlenecks.is_empty());
    }
}
