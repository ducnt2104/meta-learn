//! 9-Subject GDPT 2018 National Exam Starter Blueprint & Question Pack Generator
//! (`exam_template_generator`).
//!
//! Generates authentic, curriculum-aligned Vietnamese high-school exam starter blueprints
//! across all 9 subjects (`Toán học`, `Vật lí`, `Hóa học`, `Sinh học`, `Tin học`, `Ngữ văn`,
//! `Lịch sử`, `Địa lí`, `Tiếng Anh`), Grades 10/11/12, and durations (15 / 45 / 90 minutes)
//! with matching 10.00-point `MatrixRule` tables, complete multi-part GDPT 2018 sample
//! `Question` items (Part I MCQ, Part II 4-item True/False, Part III A50 4-char short answers,
//! Part IV Essay rubrics), and step-by-step Vietnamese explanations.
//!
//! Zero placeholder/mock text, zero internal technical jargon.

use crate::error::{AppError, AppResult};
use crate::models::{Question, ReadingPassage};
use crate::models_v2::{
    CognitiveLevel, ExamSection, MatrixRule, QuestionType, RubricCriterion, TrueFalseSubItem,
};
use serde::Serialize;
use std::io::{Cursor, Write};

#[derive(Debug, Clone, Serialize)]
pub struct StarterBlueprintResponse {
    pub subject: String,
    pub grade: String,
    pub duration_minutes: u32,
    pub title: String,
    pub description: String,
    pub chapters: Vec<String>,
    pub total_points: f64,
    pub matrix_rules: Vec<MatrixRule>,
    pub passages: Vec<ReadingPassage>,
    pub questions: Vec<Question>,
}

struct McqSeed {
    chapter: &'static str,
    cognitive: CognitiveLevel,
    content: &'static str,
    options: [&'static str; 4],
    correct_index: usize,
    explanation: &'static str,
}

struct TfSeed {
    chapter: &'static str,
    cognitive: CognitiveLevel,
    content: &'static str,
    statements: [(&'static str, bool); 4],
    explanation: &'static str,
}

struct ShortSeed {
    chapter: &'static str,
    cognitive: CognitiveLevel,
    content: &'static str,
    accepted: &'static [&'static str],
    explanation: &'static str,
}

struct EssaySeed {
    chapter: &'static str,
    content: &'static str,
    sample_answer: &'static str,
    rubric: &'static [(&'static str, i64)],
}

struct SubjectCurriculumPack {
    canonical_name: &'static str,
    aliases: &'static [&'static str],
    chapters_10: &'static [&'static str],
    chapters_11: &'static [&'static str],
    chapters_12: &'static [&'static str],
    mcqs: &'static [McqSeed],
    tfs: &'static [TfSeed],
    shorts: &'static [ShortSeed],
    essay: EssaySeed,
}

const CURRICULUM_PACKS: &[SubjectCurriculumPack] = &[
    SubjectCurriculumPack {
        canonical_name: "Toán học",
        aliases: &["toan", "toán", "math", "dai so", "giai tich", "hinh hoc"],
        chapters_10: &[
            "Mệnh đề và Tập hợp",
            "Bất phương trình và Hệ bất phương trình bậc nhất hai ẩn",
            "Hệ thức lượng trong tam giác & Vectơ",
            "Hàm số bậc hai và Đồ thị",
            "Phương pháp tọa độ trong mặt phẳng & Xác suất cổ điển",
        ],
        chapters_11: &[
            "Hàm số lượng giác và Phương trình lượng giác",
            "Dãy số, Cấp số cộng và Cấp số nhân",
            "Giới hạn và Hàm số liên tục",
            "Hàm số mũ và Hàm số lôgarit",
            "Quan hệ vuông góc trong không gian & Đạo hàm",
        ],
        chapters_12: &[
            "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số",
            "Vectơ và Hệ trục tọa độ trong không gian Oxyz",
            "Nguyên hàm, Tích phân và Ứng dụng diện tích – thể tích",
            "Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm",
            "Xác suất có điều kiện và Công thức Bayes",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số",
                cognitive: CognitiveLevel::Remember,
                content: "Cho hàm số $y = x^3 - 3x^2 + 2$. Số điểm cực trị của hàm số đã cho là:",
                options: ["$0$", "$1$", "$2$", "$3$"],
                correct_index: 2,
                explanation: "Ta có $y' = 3x^2 - 6x = 3x(x - 2) = 0$ có hai nghiệm phân biệt $x = 0$ và $x = 2$, qua mỗi nghiệm $y'$ đổi dấu nên hàm số có 2 điểm cực trị.",
            },
            McqSeed {
                chapter: "Nguyên hàm, Tích phân và Ứng dụng diện tích – thể tích",
                cognitive: CognitiveLevel::Remember,
                content: "Họ nguyên hàm của hàm số $f(x) = 4x^3 + 2x$ là:",
                options: ["$x^4 + x^2 + C$", "$12x^2 + 2 + C$", "$4x^4 + x^2 + C$", "$x^4 + 2x^2 + C$"],
                correct_index: 0,
                explanation: "Áp dụng công thức $\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C$, ta được $\\int (4x^3 + 2x)\\,dx = x^4 + x^2 + C$.",
            },
            McqSeed {
                chapter: "Vectơ và Hệ trục tọa độ trong không gian Oxyz",
                cognitive: CognitiveLevel::Understand,
                content: "Trong không gian $Oxyz$, khoảng cách từ điểm $M(1; -2; 3)$ đến mặt phẳng $(P): 2x - 2y + z - 4 = 0$ bằng:",
                options: ["$\\frac{5}{3}$", "$\\frac{7}{3}$", "$3$", "$\\frac{1}{3}$"],
                correct_index: 0,
                explanation: "$d(M,(P)) = \\frac{|2(1) - 2(-2) + 3 - 4|}{\\sqrt{2^2 + (-2)^2 + 1^2}} = \\frac{|2 + 4 + 3 - 4|}{3} = \\frac{5}{3}$.",
            },
            McqSeed {
                chapter: "Hàm số mũ và Hàm số lôgarit",
                cognitive: CognitiveLevel::Understand,
                content: "Nghiệm của phương trình $\\log_2(3x - 1) = 3$ là:",
                options: ["$x = 2$", "$x = 3$", "$x = \\frac{7}{3}$", "$x = \\frac{10}{3}$"],
                correct_index: 1,
                explanation: "Điều kiện $x > \\frac{1}{3}$. Phương trình tương đương $3x - 1 = 2^3 = 8 \\Leftrightarrow 3x = 9 \\Leftrightarrow x = 3$ (thỏa mãn).",
            },
            McqSeed {
                chapter: "Xác suất có điều kiện và Công thức Bayes",
                cognitive: CognitiveLevel::Apply,
                content: "Một hộp gồm $6$ bi đỏ và $4$ bi xanh. Lấy ngẫu nhiên lần lượt $2$ bi không hoàn lại. Xác suất để cả $2$ bi lấy ra đều màu đỏ là:",
                options: ["$\\frac{1}{3}$", "$\\frac{3}{5}$", "$\\frac{9}{25}$", "$\\frac{2}{5}$"],
                correct_index: 0,
                explanation: "Xác suất lần đầu rút bi đỏ là $\\frac{6}{10}$, lần hai rút bi đỏ là $\\frac{5}{9}$. Do đó $P = \\frac{6}{10} \\cdot \\frac{5}{9} = \\frac{1}{3}$.",
            },
            McqSeed {
                chapter: "Dãy số, Cấp số cộng và Cấp số nhân",
                cognitive: CognitiveLevel::Understand,
                content: "Cho cấp số cộng $(u_n)$ có $u_1 = 3$ và công sai $d = 4$. Giá trị của $u_6$ bằng:",
                options: ["$23$", "$27$", "$19$", "$24$"],
                correct_index: 0,
                explanation: "Theo công thức số hạng tổng quát $u_n = u_1 + (n-1)d$, ta có $u_6 = 3 + 5\\cdot 4 = 23$.",
            },
            McqSeed {
                chapter: "Nguyên hàm, Tích phân và Ứng dụng diện tích – thể tích",
                cognitive: CognitiveLevel::Apply,
                content: "Diện tích hình phẳng giới hạn bởi đồ thị hàm số $y = x^2 - 2x$, trục hoành và hai đường thẳng $x = 0, x = 2$ bằng:",
                options: ["$\\frac{4}{3}$", "$\\frac{2}{3}$", "$\\frac{8}{3}$", "$2$"],
                correct_index: 0,
                explanation: "Trên $[0;2]$ ta có $x^2 - 2x \\le 0$, nên $S = \\int_0^2 (2x - x^2)\\,dx = \\left[x^2 - \\frac{x^3}{3}\\right]_0^2 = 4 - \\frac{8}{3} = \\frac{4}{3}$.",
            },
            McqSeed {
                chapter: "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số",
                cognitive: CognitiveLevel::HighApply,
                content: "Có bao nhiêu giá trị nguyên của tham số $m \\in [-5; 5]$ để hàm số $y = \\frac{1}{3}x^3 - x^2 + mx + 1$ đồng biến trên $\\mathbb{R}$?",
                options: ["$5$", "$4$", "$6$", "$3$"],
                correct_index: 0,
                explanation: "$y' = x^2 - 2x + m \\ge 0,\\; \\forall x \\in \\mathbb{R} \\Leftrightarrow \\Delta' = 1 - m \\le 0 \\Leftrightarrow m \\ge 1$. Với $m \\in \\mathbb{Z} \\cap [-5;5]$ có $m \\in \\{1,2,3,4,5\\}$ gồm $5$ giá trị.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số",
                cognitive: CognitiveLevel::Understand,
                content: "Cho hàm số $f(x) = \\frac{x^2 + x - 1}{x - 1}$ có đồ thị $(C)$. Xét tính đúng sai của các mệnh đề sau:",
                statements: [
                    ("Tập xác định của hàm số là $D = \\mathbb{R} \\setminus \\{1\\}$.", true),
                    ("Đường thẳng $x = 1$ là tiệm cận đứng của đồ thị $(C)$.", true),
                    ("Đường thẳng $y = x + 2$ là tiệm cận xiên của đồ thị $(C)$.", true),
                    ("Hàm số đạt cực đại tại điểm $x = 2$.", false),
                ],
                explanation: "Ta viết $f(x) = x + 2 + \\frac{1}{x-1} \\Rightarrow f'(x) = 1 - \\frac{1}{(x-1)^2} = 0 \\Leftrightarrow x = 0$ (cực đại) hoặc $x = 2$ (cực tiểu).",
            },
            TfSeed {
                chapter: "Vectơ và Hệ trục tọa độ trong không gian Oxyz",
                cognitive: CognitiveLevel::Apply,
                content: "Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 1)^2 + (y + 2)^2 + (z - 3)^2 = 16$ và điểm $A(1; 1; 3)$. Xét tính đúng sai của các khẳng định sau:",
                statements: [
                    ("Tâm mặt cầu $(S)$ là $I(1; -2; 3)$ và bán kính $R = 4$.", true),
                    ("Độ dài đoạn thẳng $IA$ bằng $3$.", true),
                    ("Điểm $A$ nằm bên ngoài mặt cầu $(S)$.", false),
                    ("Mặt phẳng $(P): z = 7$ tiếp xúc với mặt cầu $(S)$.", true),
                ],
                explanation: "Vì $IA = 3 < R = 4$ nên điểm $A$ nằm bên trong mặt cầu; khoảng cách từ $I(1;-2;3)$ đến $z = 7$ đúng bằng $|3 - 7| = 4 = R$ nên $(P)$ tiếp xúc $(S)$.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Nguyên hàm, Tích phân và Ứng dụng diện tích – thể tích",
                cognitive: CognitiveLevel::Apply,
                content: "Tính giá trị của tích phân $I = \\int_1^3 (2x + 1)\\,dx$.",
                accepted: &["10"],
                explanation: "$I = [x^2 + x]_1^3 = (9 + 3) - (1 + 1) = 10$.",
            },
            ShortSeed {
                chapter: "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số",
                cognitive: CognitiveLevel::Apply,
                content: "Một vật chuyển động theo quy luật $s(t) = -t^3 + 9t^2 + 12t$ ($t$ tính bằng giây, $s$ tính bằng mét). Vận tốc lớn nhất của vật đạt được trong khoảng thời gian chuyển động bằng bao nhiêu m/s?",
                accepted: &["39"],
                explanation: "Vận tốc $v(t) = s'(t) = -3t^2 + 18t + 12 = -3(t - 3)^2 + 39 \\le 39$, đạt giá trị lớn nhất bằng $39\\text{ m/s}$ tại $t = 3\\text{ s}$.",
            },
        ],
        essay: EssaySeed {
            chapter: "Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số",
            content: "Tìm giá trị lớn nhất và giá trị nhỏ nhất của hàm số $f(x) = x^3 - 3x^2 - 9x + 5$ trên đoạn $[-2; 4]$.",
            sample_answer: "Đạo hàm $f'(x) = 3x^2 - 6x - 9 = 0 \\Leftrightarrow x = -1 \\in [-2;4]$ hoặc $x = 3 \\in [-2;4]$. Tính $f(-2)=3$, $f(-1)=10$, $f(3)=-22$, $f(4)=-15$. Vậy $\\max_{[-2;4]} f(x) = 10$ tại $x = -1$ và $\\min_{[-2;4]} f(x) = -22$ tại $x = 3$.",
            rubric: &[
                ("Tính đúng đạo hàm $f'(x)$ và tìm được các nghiệm thuộc $[-2; 4]$", 50),
                ("Tính chính xác giá trị hàm số tại các đầu mút và điểm tới hạn", 50),
                ("Kết luận đúng giá trị lớn nhất và nhỏ nhất kèm điểm đạt được", 100),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Vật lí",
        aliases: &["vat li", "vật lí", "vat ly", "vật lý", "phys"],
        chapters_10: &[
            "Động học và Chuyển động biến đổi đều",
            "Động lực học và Ba định luật Newton",
            "Công, Năng lượng và Công suất",
            "Động lượng và Định luật bảo toàn động lượng",
            "Chuyển động tròn đều và Biến dạng của vật rắn",
        ],
        chapters_11: &[
            "Dao động điều hòa và Con lắc lò xo – Con lắc đơn",
            "Sóng cơ, Giao thoa sóng và Sóng dừng",
            "Điện trường và Điện thế",
            "Dòng điện không đổi và Định luật Ohm cho toàn mạch",
        ],
        chapters_12: &[
            "Vật lí nhiệt và Định luật I Nhiệt động lực học",
            "Khí lí tưởng và Phương trình trạng thái Clapeyron",
            "Từ trường và Cảm ứng điện từ",
            "Vật lí hạt nhân và Phóng xạ",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Dao động điều hòa và Con lắc lò xo – Con lắc đơn",
                cognitive: CognitiveLevel::Remember,
                content: "Trong dao động điều hòa $x = A\\cos(\\omega t + \\varphi)$, gia tốc cực đại của vật có độ lớn bằng:",
                options: ["$\\omega^2 A$", "$\\omega A$", "$\\frac{1}{2}\\omega A^2$", "$\\omega^2 A^2$"],
                correct_index: 0,
                explanation: "Gia tốc $a = -\\omega^2 x$ nên giá trị độ lớn cực đại là $a_{\\max} = \\omega^2 A$ tại hai vị trí biên.",
            },
            McqSeed {
                chapter: "Vật lí nhiệt và Định luật I Nhiệt động lực học",
                cognitive: CognitiveLevel::Remember,
                content: "Biểu thức của định luật I nhiệt động lực học là $\\Delta U = A + Q$. Khi vật nhận nhiệt lượng và thực hiện công ra ngoài thì quy ước dấu nào đúng?",
                options: ["$Q > 0$ và $A < 0$", "$Q > 0$ và $A > 0$", "$Q < 0$ và $A < 0$", "$Q < 0$ và $A > 0$"],
                correct_index: 0,
                explanation: "Hệ nhận nhiệt lượng nên $Q > 0$; hệ thực hiện công lên vật khác nên $A < 0$.",
            },
            McqSeed {
                chapter: "Khí lí tưởng và Phương trình trạng thái Clapeyron",
                cognitive: CognitiveLevel::Understand,
                content: "Nén đẳng nhiệt một lượng khí lí tưởng từ thể tích $12\\text{ lít}$ xuống còn $4\\text{ lít}$. Nếu áp suất ban đầu là $1\\text{ atm}$ thì áp suất sau khi nén là:",
                options: ["$3\\text{ atm}$", "$2\\text{ atm}$", "$4\\text{ atm}$", "$0,33\\text{ atm}$"],
                correct_index: 0,
                explanation: "Theo định luật Boyle: $p_1 V_1 = p_2 V_2 \\Rightarrow p_2 = \\frac{1 \\cdot 12}{4} = 3\\text{ atm}$.",
            },
            McqSeed {
                chapter: "Từ trường và Cảm ứng điện từ",
                cognitive: CognitiveLevel::Understand,
                content: "Một đoạn dây dẫn thẳng dài $0,5\\text{ m}$ mang dòng điện $4\\text{ A}$ đặt vuông góc với đường sức từ đều có cảm ứng từ $B = 0,2\\text{ T}$. Độ lớn lực từ tác dụng lên đoạn dây là:",
                options: ["$0,4\\text{ N}$", "$0,2\\text{ N}$", "$0,8\\text{ N}$", "$4\\text{ N}$"],
                correct_index: 0,
                explanation: "Lực từ $F = B I l \\sin 90^\\circ = 0,2 \\cdot 4 \\cdot 0,5 = 0,4\\text{ N}$.",
            },
            McqSeed {
                chapter: "Vật lí hạt nhân và Phóng xạ",
                cognitive: CognitiveLevel::Apply,
                content: "Một chất phóng xạ có chu kỳ bán rã $T = 10\\text{ ngày}$. Sau $30\\text{ ngày}$, tỉ số phần trăm số hạt nhân phóng xạ còn lại so với ban đầu là:",
                options: ["$12,5\\%$", "$25\\%$", "$50\\%$", "$6,25\\%$"],
                correct_index: 0,
                explanation: "Số chu kỳ $k = 30/10 = 3 \\Rightarrow \\frac{N}{N_0} = 2^{-3} = \\frac{1}{8} = 12,5\\%$.",
            },
            McqSeed {
                chapter: "Sóng cơ, Giao thoa sóng và Sóng dừng",
                cognitive: CognitiveLevel::Apply,
                content: "Trên một sợi dây đàn hồi dài $1,2\\text{ m}$ hai đầu cố định đang có sóng dừng với $3$ bụng sóng. Bước sóng truyền trên dây bằng:",
                options: ["$0,8\\text{ m}$", "$0,4\\text{ m}$", "$0,6\\text{ m}$", "$1,2\\text{ m}$"],
                correct_index: 0,
                explanation: "Điều kiện sóng dừng hai đầu cố định: $l = k\\frac{\\lambda}{2} \\Rightarrow \\lambda = \\frac{2l}{k} = \\frac{2\\cdot 1,2}{3} = 0,8\\text{ m}$.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Vật lí nhiệt và Định luật I Nhiệt động lực học",
                cognitive: CognitiveLevel::Understand,
                content: "Đun nóng $2\\text{ kg}$ nước có nhiệt dung riêng $c = 4200\\text{ J/(kg}\\cdot\\text{K)}$ từ $20^\\circ\\text{C}$ lên $70^\\circ\\text{C}$ bằng ấm điện có công suất $1400\\text{ W}$ (bỏ qua hao phí nhiệt). Xét các nhận định sau:",
                statements: [
                    ("Độ tăng nhiệt độ của nước là $\\Delta T = 50\\text{ K}$.", true),
                    ("Nhiệt lượng nước thu vào là $Q = 420\\text{ kJ}$.", true),
                    ("Thời gian đun nước là $200\\text{ giây}$.", false),
                    ("Nếu hiệu suất ấm chỉ đạt $80\\%$ thì thời gian đun sẽ dài hơn $5\\text{ phút}$.", true),
                ],
                explanation: "$Q = m c \\Delta t = 2 \\cdot 4200 \\cdot 50 = 420\\,000\\text{ J}$. Thời gian lý tưởng $t = Q/P = 420000/1400 = 300\\text{ s} = 5\\text{ phút}$; khi $H=80\\%$ thì $t' = 375\\text{ s} > 5\\text{ phút}$.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Dòng điện không đổi và Định luật Ohm cho toàn mạch",
                cognitive: CognitiveLevel::Apply,
                content: "Một nguồn điện có suất điện động $E = 12\\text{ V}$, điện trở trong $r = 1\\,\\Omega$ mắc với điện trở ngoài $R = 5\\,\\Omega$ thành mạch kín. Cường độ dòng điện qua mạch bằng bao nhiêu Ampe?",
                accepted: &["2"],
                explanation: "Theo định luật Ohm toàn mạch: $I = \\frac{E}{R + r} = \\frac{12}{5 + 1} = 2\\text{ A}$.",
            },
            ShortSeed {
                chapter: "Động lực học và Ba định luật Newton",
                cognitive: CognitiveLevel::Apply,
                content: "Tác dụng lực kéo ngang không đổi $F = 15\\text{ N}$ lên vật khối lượng $m = 3\\text{ kg}$ đặt trên mặt phẳng ngang nhẵn. Độ lớn gia tốc của vật bằng bao nhiêu $\\text{m/s}^2$?",
                accepted: &["5"],
                explanation: "Theo định luật II Newton: $a = F/m = 15/3 = 5\\text{ m/s}^2$.",
            },
        ],
        essay: EssaySeed {
            chapter: "Từ trường và Cảm ứng điện từ",
            content: "Một khung dây phẳng diện tích $S = 200\\text{ cm}^2$ gồm $50$ vòng đặt vuông góc với từ trường đều. Trong thời gian $0,1\\text{ s}$, cảm ứng từ tăng đều từ $0,1\\text{ T}$ lên $0,5\\text{ T}$. Tính độ lớn suất điện động cảm ứng xuất hiện trong khung.",
            sample_answer: "Đổi $S = 200\\text{ cm}^2 = 0,02\\text{ m}^2$. Độ biến thiên từ thông $\\Delta \\Phi = N \\cdot \\Delta B \\cdot S = 50 \\cdot (0,5 - 0,1) \\cdot 0,02 = 0,4\\text{ Wb}$. Suất điện động cảm ứng $|e_c| = \\frac{|\\Delta \\Phi|}{\\Delta t} = \\frac{0,4}{0,1} = 4\\text{ V}$.",
            rubric: &[
                ("Đổi đúng đơn vị diện tích sang $\\text{m}^2$ và viết công thức từ thông", 50),
                ("Tính chính xác độ biến thiên từ thông $\\Delta \\Phi = 0,4\\text{ Wb}$", 75),
                ("Áp dụng định luật Faraday tính đúng $|e_c| = 4\\text{ V}$", 75),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Hóa học",
        aliases: &["hoa hoc", "hóa học", "hoá học", "chem"],
        chapters_10: &[
            "Cấu tạo nguyên tử và Bảng tuần hoàn nguyên tố hóa học",
            "Liên kết hóa học",
            "Phản ứng oxi hóa – khử và Năng lượng hóa học",
            "Tốc độ phản ứng hóa học và Nhóm Halogen",
        ],
        chapters_11: &[
            "Cân bằng hóa học và Thuyết Brønsted – Lowry",
            "Nitrogen và Sulfur",
            "Đại cương hóa học hữu cơ và Hydrocarbon",
            "Dẫn xuất halogen, Alcohol, Phenol và Hợp chất carbonyl",
        ],
        chapters_12: &[
            "Ester – Lipid và Xà phòng",
            "Carbohydrate",
            "Hợp chất chứa nitrogen: Amine, Amino acid, Peptide và Protein",
            "Polymer, Pin điện – Điện phân và Đại cương kim loại",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Ester – Lipid và Xà phòng",
                cognitive: CognitiveLevel::Remember,
                content: "Phản ứng thủy phân ester trong môi trường kiềm (đun nóng) còn được gọi là phản ứng:",
                options: ["Xà phòng hóa", "Trùng hợp", "Ester hóa", "Tráng bạc"],
                correct_index: 0,
                explanation: "Thủy phân ester (đặc biệt chất béo) trong dung dịch NaOH/KOH đun nóng gọi là phản ứng xà phòng hóa.",
            },
            McqSeed {
                chapter: "Carbohydrate",
                cognitive: CognitiveLevel::Remember,
                content: "Carbohydrate nào sau đây thuộc loại disaccharide?",
                options: ["Saccharose", "Glucose", "Tinh bột", "Cellulose"],
                correct_index: 0,
                explanation: "Saccharose ($\\text{C}_{12}\\text{H}_{22}\\text{O}_{11}$) là disaccharide cấu tạo từ 1 đơn vị $\\alpha$-glucose và 1 đơn vị $\\beta$-fructose.",
            },
            McqSeed {
                chapter: "Hợp chất chứa nitrogen: Amine, Amino acid, Peptide và Protein",
                cognitive: CognitiveLevel::Understand,
                content: "Glycine ($\\text{H}_2\\text{N}-\\text{CH}_2-\\text{COOH}$) có tính chất hóa học đặc trưng nào sau đây?",
                options: ["Tính lưỡng tính, tác dụng được với cả dung dịch HCl và NaOH", "Chỉ tác dụng với acid mạnh", "Chỉ tác dụng với base mạnh", "Không tan trong nước"],
                correct_index: 0,
                explanation: "Glycine chứa cả nhóm $-\\text{NH}_2$ (tính base) và nhóm $-\\text{COOH}$ (tính acid) nên có tính lưỡng tính.",
            },
            McqSeed {
                chapter: "Pin điện – Điện phân và Đại cương kim loại",
                cognitive: CognitiveLevel::Understand,
                content: "Cho thế điện cực chuẩn $E^\\circ_{\\text{Zn}^{2+}/\\text{Zn}} = -0,76\\text{ V}$ và $E^\\circ_{\\text{Cu}^{2+}/\\text{Cu}} = +0,34\\text{ V}$. Sức điện động chuẩn của pin Galvani $\\text{Zn}-\\text{Cu}$ bằng:",
                options: ["$1,10\\text{ V}$", "$0,42\\text{ V}$", "$0,76\\text{ V}$", "$1,42\\text{ V}$"],
                correct_index: 0,
                explanation: "$E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}} = 0,34 - (-0,76) = 1,10\\text{ V}$.",
            },
            McqSeed {
                chapter: "Tốc độ phản ứng hóa học và Nhóm Halogen",
                cognitive: CognitiveLevel::Apply,
                content: "Khi tăng nhiệt độ của một phản ứng lên $20^\\circ\\text{C}$ với hệ số nhiệt độ Van't Hoff $\\gamma = 2$, tốc độ phản ứng sẽ tăng lên bao nhiêu lần?",
                options: ["$4\\text{ lần}$", "$2\\text{ lần}$", "$8\\text{ lần}$", "$20\\text{ lần}$"],
                correct_index: 0,
                explanation: "Áp dụng công thức $\\frac{v_2}{v_1} = \\gamma^{\\Delta t/10} = 2^{20/10} = 2^2 = 4$ lần.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Ester – Lipid và Xà phòng",
                cognitive: CognitiveLevel::Understand,
                content: "Tiến hành phản ứng đun nóng $8,8\\text{ g}$ ethyl acetate ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$, $M = 88$) với $150\\text{ mL}$ dung dịch $\\text{NaOH}\\; 1\\text{ M}$ đến khi phản ứng xảy ra hoàn toàn. Xét các nhận định sau:",
                statements: [
                    ("Số mol ethyl acetate ban đầu là $0,1\\text{ mol}$.", true),
                    ("Dung dịch $\\text{NaOH}$ còn dư $0,05\\text{ mol}$ sau phản ứng.", true),
                    ("Sản phẩm hữu cơ thu được gồm sodium acetate và methanol.", false),
                    ("Cô cạn dung dịch sau phản ứng thu được $10,2\\text{ g}$ chất rắn khan.", true),
                ],
                explanation: "Ethyl acetate thủy phân tạo $\\text{CH}_3\\text{COONa}$ ($0,1\\cdot 82 = 8,2\\text{ g}$) và ethanol ($\\text{C}_2\\text{H}_5\\text{OH}$, không phải methanol). Cộng $0,05\\cdot 40 = 2,0\\text{ g}$ NaOH dư được $10,2\\text{ g}$ rắn khan.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Carbohydrate",
                cognitive: CognitiveLevel::Apply,
                content: "Lên men hoàn toàn $18\\text{ g}$ glucose ($M = 180$) với hiệu suất $100\\%$ thu được bao nhiêu gam ethanol ($M = 46$)?",
                accepted: &["9,2", "9.2"],
                explanation: "$n_{\\text{glucose}} = 0,1\\text{ mol} \\Rightarrow n_{\\text{C}_2\\text{H}_5\\text{OH}} = 0,2\\text{ mol} \\Rightarrow m = 0,2 \\cdot 46 = 9,2\\text{ g}$.",
            },
            ShortSeed {
                chapter: "Cân bằng hóa học và Thuyết Brønsted – Lowry",
                cognitive: CognitiveLevel::Apply,
                content: "Trung hòa hoàn toàn $20\\text{ mL}$ dung dịch $\\text{HCl}\\; 0,1\\text{ M}$ cần vừa đủ bao nhiêu mL dung dịch $\\text{NaOH}\\; 0,05\\text{ M}$?",
                accepted: &["40"],
                explanation: "$n_{\\text{NaOH}} = n_{\\text{HCl}} = 0,002\\text{ mol} \\Rightarrow V = 0,002 / 0,05 = 0,04\\text{ L} = 40\\text{ mL}$.",
            },
        ],
        essay: EssaySeed {
            chapter: "Pin điện – Điện phân và Đại cương kim loại",
            content: "Viết các bán phản ứng xảy ra tại anode, cathode và phương trình hóa học của phản ứng tổng xảy ra trong pin Galvani tạo bởi hai cặp oxi hóa – khử $\\text{Fe}^{2+}/\\text{Fe}$ ($E^\\circ = -0,44\\text{ V}$) và $\\text{Ag}^+/\\text{Ag}$ ($E^\\circ = +0,80\\text{ V}$). Tính sức điện động chuẩn của pin.",
            sample_answer: "Anode (-): $\\text{Fe} \\to \\text{Fe}^{2+} + 2e$. Cathode (+): $\\text{Ag}^+ + 1e \\to \\text{Ag}$. Phản ứng tổng: $\\text{Fe} + 2\\text{Ag}^+ \\to \\text{Fe}^{2+} + 2\\text{Ag}$. Sức điện động chuẩn $E^\\circ_{\\text{pin}} = 0,80 - (-0,44) = 1,24\\text{ V}$.",
            rubric: &[
                ("Xác định đúng cực anode, cathode và viết đúng hai bán phản ứng", 80),
                ("Cân bằng chính xác phương trình phản ứng tổng", 60),
                ("Tính đúng $E^\\circ_{\\text{pin}} = 1,24\\text{ V}$", 60),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Sinh học",
        aliases: &["sinh hoc", "sinh học", "bio"],
        chapters_10: &[
            "Thành phần hóa học và Cấu trúc tế bào",
            "Trao đổi chất qua màng và Chuyển hóa năng lượng tế bào",
            "Chu kì tế bào, Nguyên phân và Giảm phân",
            "Sinh học vi sinh vật và Virus",
        ],
        chapters_11: &[
            "Trao đổi chất và Chuyển hóa năng lượng ở thực vật",
            "Trao đổi chất và Chuyển hóa năng lượng ở động vật",
            "Cảm ứng, Sinh trưởng và Phát triển ở sinh vật",
            "Sinh sản ở thực vật và động vật",
        ],
        chapters_12: &[
            "Di truyền phân tử và Biến dị cấp độ phân tử",
            "Di truyền nhiễm sắc thể và Quy luật Mendel – Morgan",
            "Di truyền quần thể và Ứng dụng di truyền học",
            "Tiến hóa và Sinh thái học quần xã – Hệ sinh thái",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Di truyền phân tử và Biến dị cấp độ phân tử",
                cognitive: CognitiveLevel::Remember,
                content: "Quá trình dịch mã tổng hợp chuỗi polypeptide diễn ra chủ yếu tại bào quan nào?",
                options: ["Ribosome", "Ti thể", "Không bào", "Trung thể"],
                correct_index: 0,
                explanation: "Ribosome trượt trên mRNA kết hợp tRNA mang amino acid để tổng hợp chuỗi polypeptide.",
            },
            McqSeed {
                chapter: "Di truyền nhiễm sắc thể và Quy luật Mendel – Morgan",
                cognitive: CognitiveLevel::Understand,
                content: "Ở đậu Hà Lan, alen $A$ quy định hạt vàng trội hoàn toàn so với $a$ quy định hạt xanh. Phép lai $Aa \\times aa$ cho tỉ lệ kiểu hình đời con là:",
                options: ["$1$ vàng : $1$ xanh", "$3$ vàng : $1$ xanh", "$100\\%$ vàng", "$100\\%$ xanh"],
                correct_index: 0,
                explanation: "Phép lai phân tích $Aa \\times aa \\to 1\\,Aa : 1\\,aa$, cho tỉ lệ $50\\%$ hạt vàng : $50\\%$ hạt xanh.",
            },
            McqSeed {
                chapter: "Di truyền quần thể và Ứng dụng di truyền học",
                cognitive: CognitiveLevel::Apply,
                content: "Một quần thể cân bằng Hardy – Weinberg có tần số alen $A = 0,6$ và $a = 0,4$. Tỉ lệ kiểu gene dị hợp tử $Aa$ trong quần thể là:",
                options: ["$0,48$", "$0,36$", "$0,16$", "$0,24$"],
                correct_index: 0,
                explanation: "Theo định luật Hardy – Weinberg, tỉ lệ dị hợp tử $2pq = 2 \\cdot 0,6 \\cdot 0,4 = 0,48$.",
            },
            McqSeed {
                chapter: "Tiến hóa và Sinh thái học quần xã – Hệ sinh thái",
                cognitive: CognitiveLevel::Understand,
                content: "Trong hệ sinh thái, nhóm sinh vật nào giữ vai trò chuyển hóa năng lượng ánh sáng thành năng lượng hóa học trong chất hữu cơ?",
                options: ["Sinh vật sản xuất", "Sinh vật tiêu thụ bậc 1", "Sinh vật phân giải", "Sinh vật ăn thịt đầu bảng"],
                correct_index: 0,
                explanation: "Thực vật, tảo và vi khuẩn quang hợp là sinh vật sản xuất mở đầu dòng năng lượng trong hệ sinh thái.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Di truyền phân tử và Biến dị cấp độ phân tử",
                cognitive: CognitiveLevel::Understand,
                content: "Xét quá trình nhân đôi DNA ở sinh vật nhân thực, đánh giá tính đúng sai của các mệnh đề sau:",
                statements: [
                    ("Quá trình nhân đôi diễn ra theo nguyên tắc bổ sung và nguyên tắc bán bảo toàn.", true),
                    ("Enzyme DNA polymerase tổng hợp mạch mới luôn theo chiều $5' \\to 3'$.", true),
                    ("Cả hai mạch mới đều được tổng hợp liên tục không cần đoạn Okazaki.", false),
                    ("Kết quả một lần nhân đôi từ $1$ phân tử DNA mẹ tạo ra $2$ phân tử DNA con giống hệt nhau.", true),
                ],
                explanation: "Trên mạch khuôn chiều $5' \\to 3'$, mạch mới được tổng hợp gián đoạn thành từng đoạn Okazaki rồi nối lại nhờ enzyme DNA ligase.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Di truyền quần thể và Ứng dụng di truyền học",
                cognitive: CognitiveLevel::Apply,
                content: "Một quần thể tự thụ phấn có cấu trúc ban đầu $100\\%\\,Aa$. Sau $2$ thế hệ tự thụ phấn, tỉ lệ kiểu gene dị hợp tử $Aa$ còn lại bằng bao nhiêu (viết dưới dạng số thập phân)?",
                accepted: &["0,25", "0.25"],
                explanation: "Sau $n = 2$ thế hệ tự thụ phấn, tỉ lệ dị hợp giảm còn $(1/2)^2 = 0,25$.",
            },
            ShortSeed {
                chapter: "Chu kì tế bào, Nguyên phân và Giảm phân",
                cognitive: CognitiveLevel::Apply,
                content: "Từ $5$ tế bào sinh tinh giảm phân bình thường sẽ tạo ra tổng cộng bao nhiêu tinh trùng?",
                accepted: &["20"],
                explanation: "Mỗi tế bào sinh tinh qua giảm phân tạo 4 tinh trùng nên $5 \\times 4 = 20$ tinh trùng.",
            },
        ],
        essay: EssaySeed {
            chapter: "Tiến hóa và Sinh thái học quần xã – Hệ sinh thái",
            content: "Trình bày ý nghĩa sinh thái của việc bảo vệ đa dạng sinh học rừng nhiệt đới và đề xuất 3 hành động cụ thể học sinh có thể thực hiện.",
            sample_answer: "Đa dạng sinh học duy trì cân bằng lưới thức ăn, điều hòa khí hậu, giữ nguồn nước và bảo tồn nguồn gene quý. Học sinh có thể hạn chế rác thải nhựa, tham gia trồng cây xanh và tuyên truyền bảo vệ động vật hoang dã.",
            rubric: &[
                ("Nêu đúng vai trò sinh thái của đa dạng sinh học đối với hệ sinh thái và con người", 100),
                ("Đề xuất được 3 hành động thiết thực, phù hợp với lứa tuổi học sinh", 100),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Tin học",
        aliases: &["tin hoc", "tin học", "cs", "cong nghe thong tin"],
        chapters_10: &[
            "Biểu diễn dữ liệu nhị phân và Thiết bị số",
            "Mạng máy tính và An toàn không gian mạng",
            "Lập trình Python cơ bản: Cấu trúc rẽ nhánh và Vòng lặp",
            "Danh sách, Xâu kí tự và Hàm trong Python",
        ],
        chapters_11: &[
            "Hệ điều hành và Phần mềm nguồn mở",
            "Cơ sở dữ liệu quan hệ và Ngôn ngữ truy vấn SQL",
            "Kĩ thuật lập trình: Sắp xếp, Tìm kiếm và Chia để trị",
            "Quy hoạch động và Đồ thị cơ bản",
        ],
        chapters_12: &[
            "Trí tuệ nhân tạo và Ứng dụng trong đời sống",
            "Mạng máy tính và Giao thức truyền thông TCP/IP",
            "Thiết kế trang web với HTML và CSS",
            "An toàn thông tin và Ứng xử văn hóa trên môi trường số",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Kĩ thuật lập trình: Sắp xếp, Tìm kiếm và Chia để trị",
                cognitive: CognitiveLevel::Remember,
                content: "Thuật toán nào sau đây có thể tìm đường đi ngắn nhất từ một đỉnh nguồn trên đồ thị có trọng số cạnh không âm?",
                options: ["Dijkstra", "Selection Sort", "DFS không trọng số", "Binary Search"],
                correct_index: 0,
                explanation: "Thuật toán Dijkstra sử dụng hàng đợi ưu tiên để tìm đường đi ngắn nhất trên đồ thị có trọng số không âm.",
            },
            McqSeed {
                chapter: "Thiết kế trang web với HTML và CSS",
                cognitive: CognitiveLevel::Remember,
                content: "Trong HTML5, thẻ nào được dùng để tạo liên kết siêu văn bản dẫn tới trang khác?",
                options: ["`<a>`", "`<p>`", "`<table>`", "`<meta>`"],
                correct_index: 0,
                explanation: "Thẻ `<a>` kèm thuộc tính `href` xác định địa chỉ đích của liên kết.",
            },
            McqSeed {
                chapter: "Cơ sở dữ liệu quan hệ và Ngôn ngữ truy vấn SQL",
                cognitive: CognitiveLevel::Understand,
                content: "Mệnh đề nào trong câu lệnh SQL `SELECT` dùng để lọc các bản ghi thỏa mãn điều kiện trước khi gom nhóm?",
                options: ["`WHERE`", "`ORDER BY`", "`LIMIT`", "`JOIN`"],
                correct_index: 0,
                explanation: "`WHERE` lọc hàng theo điều kiện trước bước `GROUP BY`, còn `HAVING` lọc sau khi gom nhóm.",
            },
            McqSeed {
                chapter: "Lập trình Python cơ bản: Cấu trúc rẽ nhánh và Vòng lặp",
                cognitive: CognitiveLevel::Apply,
                content: "Đoạn lệnh Python `s = sum(i for i in range(1, 6))` cho kết quả `s` bằng bao nhiêu?",
                options: ["$15$", "$10$", "$21$", "$5$"],
                correct_index: 0,
                explanation: "`range(1, 6)` sinh các số `1, 2, 3, 4, 5` có tổng bằng $15$.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Mạng máy tính và Giao thức truyền thông TCP/IP",
                cognitive: CognitiveLevel::Understand,
                content: "Xét các phát biểu về mạng máy tính và giao thức truyền thông Internet:",
                statements: [
                    ("Bộ định tuyến (Router) dùng để kết nối và chuyển tiếp gói tin giữa các mạng khác nhau.", true),
                    ("Giao thức HTTPS mã hóa dữ liệu trao đổi giữa trình duyệt và máy chủ web.", true),
                    ("Địa chỉ IPv4 gồm 64 bit biểu diễn bằng 8 nhóm số thập lục phân.", false),
                    ("Hệ thống tên miền DNS giúp chuyển đổi tên miền dễ nhớ sang địa chỉ IP tương ứng.", true),
                ],
                explanation: "Địa chỉ IPv4 có độ dài 32 bit (4 octet thập phân cách nhau bởi dấu chấm), còn IPv6 dài 128 bit.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Biểu diễn dữ liệu nhị phân và Thiết bị số",
                cognitive: CognitiveLevel::Apply,
                content: "Số nguyên dương $25$ viết trong hệ nhị phân có tổng cộng bao nhiêu chữ số $1$?",
                accepted: &["3"],
                explanation: "$25_{10} = 16 + 8 + 1 = 11001_2$, gồm đúng $3$ chữ số $1$.",
            },
            ShortSeed {
                chapter: "Kĩ thuật lập trình: Sắp xếp, Tìm kiếm và Chia để trị",
                cognitive: CognitiveLevel::Apply,
                content: "Với mảng đã sắp xếp gồm $16$ phần tử, tìm kiếm nhị phân cần tối đa bao nhiêu phép so sánh để khẳng định một khóa có tồn tại hay không?",
                accepted: &["5", "4"],
                explanation: "Với $n=16$, $\\lfloor\\log_2 16\\rfloor + 1 = 5$ bước tối đa (hoặc $4$ lần chia đôi đoạn).",
            },
        ],
        essay: EssaySeed {
            chapter: "Lập trình Python cơ bản: Cấu trúc rẽ nhánh và Vòng lặp",
            content: "Viết hàm bằng Python hoặc C++ nhận vào một mảng số nguyên dương và trả về số lượng số nguyên tố có trong mảng, nêu rõ độ phức tạp thời gian.",
            sample_answer: "Viết hàm `is_prime(x)` kiểm tra ước từ $2$ đến $\\lfloor\\sqrt{x}\\rfloor$ trong $O(\\sqrt{x})$, duyệt qua $n$ phần tử và đếm. Tổng độ phức tạp thời gian là $O(n\\sqrt{M})$ với $M$ là giá trị lớn nhất trong mảng.",
            rubric: &[
                ("Xây dựng đúng hàm kiểm tra số nguyên tố (xử lý biên $x < 2$ và lặp tới $\\sqrt{x}$)", 100),
                ("Duyệt mảng đếm chính xác và đánh giá đúng độ phức tạp thời gian", 100),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Ngữ văn",
        aliases: &["ngu van", "ngữ văn", "van", "văn", "lit"],
        chapters_10: &[
            "Thần thoại, Sử thi và Thơ Đường luật",
            "Chèo, Tuồng và Nghệ thuật sân khấu dân gian",
            "Nguyễn Trãi – Đại cáo bình Ngô và Thơ Nôm",
            "Viết bài văn nghị luận về một vấn đề xã hội",
        ],
        chapters_11: &[
            "Truyện thơ Nôm và Đại thi hào Nguyễn Du",
            "Thơ mới và Truyện ngắn hiện đại 1930–1945",
            "Bi kịch và Kịch hiện đại",
            "Viết bài văn nghị luận phân tích một tác phẩm văn học",
        ],
        chapters_12: &[
            "Thơ hiện đại Việt Nam giai đoạn kháng chiến",
            "Truyện ngắn hiện đại và Phong cách nghệ thuật nhà văn",
            "Kí, Phóng sự và Văn bản nghị luận xã hội đương đại",
            "So sánh, đánh giá hai tác phẩm văn học",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Thần thoại, Sử thi và Thơ Đường luật",
                cognitive: CognitiveLevel::Remember,
                content: "Đặc trưng nổi bật nhất của nhân vật anh hùng trong sử thi dân gian là:",
                options: ["Đại diện cho sức mạnh, lí tưởng và khát vọng chung của cả cộng đồng", "Chỉ quan tâm tới lợi ích cá nhân nhỏ bé", "Luôn là nhân vật hài hước châm biếm", "Không có mối liên hệ với buôn làng hay dân tộc"],
                correct_index: 0,
                explanation: "Nhân vật anh hùng sử thi (như Đăm Săn) kết tinh vẻ đẹp kì vĩ và khát vọng chinh phục tự nhiên, bảo vệ cộng đồng.",
            },
            McqSeed {
                chapter: "Truyện thơ Nôm và Đại thi hào Nguyễn Du",
                cognitive: CognitiveLevel::Understand,
                content: "Nghệ thuật tả cảnh ngụ tình trong Truyện Kiều của Nguyễn Du có tác dụng chính là:",
                options: ["Mượn thiên nhiên để phản chiếu tinh tế tâm trạng và dự cảm của nhân vật", "Chỉ liệt kê tên các loài hoa cỏ ngoài đời thực", "Thay thế hoàn toàn cốt truyện", "Gây tiếng cười châm biếm nhẹ nhàng"],
                correct_index: 0,
                explanation: "Tả cảnh ngụ tình giúp ngoại cảnh và nội tâm hòa quyện, khắc họa sâu sắc nỗi buồn, nỗi nhớ và dự cảm số phận nhân vật.",
            },
            McqSeed {
                chapter: "Thơ hiện đại Việt Nam giai đoạn kháng chiến",
                cognitive: CognitiveLevel::Understand,
                content: "Cảm hứng chủ đạo xuyên suốt bài thơ Tây Tiến của Quang Dũng là:",
                options: ["Cảm hứng lãng mạn và tinh thần bi tráng về người lính", "Cảm hứng châm biếm trào phúng", "Cảm hứng triết lí thuần túy", "Cảm hứng ẩn dật xa lánh cuộc đời"],
                correct_index: 0,
                explanation: "Tây Tiến hòa quyện bút pháp lãng mạn hào hoa với vẻ đẹp bi tráng của đoàn binh Tây Tiến.",
            },
            McqSeed {
                chapter: "Viết bài văn nghị luận về một vấn đề xã hội",
                cognitive: CognitiveLevel::Apply,
                content: "Để tăng sức thuyết phục cho một bài nghị luận xã hội, dẫn chứng cần đảm bảo yêu cầu nào nhất?",
                options: ["Chân thực, tiêu biểu, cập nhật và gắn trực tiếp với luận điểm", "Càng dài dòng càng tốt dù không liên quan chủ đề", "Chỉ nêu cảm xúc chủ quan không cần sự kiện", "Lặp lại nguyên văn đề bài nhiều lần"],
                correct_index: 0,
                explanation: "Dẫn chứng xác thực, tiêu biểu và được phân tích gắn với lí lẽ sẽ tạo nên sức nặng thuyết phục cho bài viết.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Truyện ngắn hiện đại và Phong cách nghệ thuật nhà văn",
                cognitive: CognitiveLevel::Understand,
                content: "Xét các đặc điểm của văn bản nghị luận văn học chuẩn chương trình GDPT 2018:",
                statements: [
                    ("Bài viết cần xác lập hệ thống luận điểm rõ ràng, mạch lạc.", true),
                    ("Cần kết hợp hài hòa giữa phân tích nội dung tư tưởng và đánh giá hình thức nghệ thuật.", true),
                    ("Chỉ cần kể tóm tắt lại cốt truyện từ đầu đến cuối là đạt điểm tối đa.", false),
                    ("Ngôn ngữ diễn đạt cần chuẩn xác, giàu sắc thái biểu cảm và có chính kiến cá nhân.", true),
                ],
                explanation: "Nghị luận văn học đòi hỏi phân tích, bình giá giá trị nội dung và nghệ thuật chứ không đơn thuần tóm tắt cốt truyện.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Thần thoại, Sử thi và Thơ Đường luật",
                cognitive: CognitiveLevel::Remember,
                content: "Một bài thơ Thất ngôn bát cú Đường luật có đúng bao nhiêu câu thơ?",
                accepted: &["8"],
                explanation: "Thất ngôn bát cú gồm 8 câu, mỗi câu 7 tiếng (Đề – Thực – Luận – Kết).",
            },
            ShortSeed {
                chapter: "Truyện thơ Nôm và Đại thi hào Nguyễn Du",
                cognitive: CognitiveLevel::Remember,
                content: "Kiệt tác Truyện Kiều của Nguyễn Du gồm bao nhiêu câu thơ lục bát?",
                accepted: &["3254"],
                explanation: "Truyện Kiều gồm 3254 câu thơ lục bát viết bằng chữ Nôm.",
            },
        ],
        essay: EssaySeed {
            chapter: "Viết bài văn nghị luận về một vấn đề xã hội",
            content: "Viết một đoạn văn nghị luận (khoảng 200 chữ) trình bày suy nghĩ của em về ý nghĩa của tinh thần tự học trong kỷ nguyên số đối với học sinh trung học phổ thông.",
            sample_answer: "Giải thích khái niệm tự học; phân tích vai trò của tự học trong việc mở rộng tri thức, rèn tư duy phản biện và thích ứng với công nghệ thay đổi nhanh; nêu dẫn chứng cụ thể; phê phán thói quen ỷ lại và rút ra bài học hành động.",
            rubric: &[
                ("Đảm bảo hình thức đoạn văn nghị luận, diễn đạt mạch lạc, không sai chính tả", 40),
                ("Giải thích rõ khái niệm và phân tích thuyết phục ý nghĩa của tự học", 100),
                ("Có dẫn chứng tiêu biểu và bài học nhận thức – hành động thiết thực", 60),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Lịch sử",
        aliases: &["lich su", "lịch sử", "hist"],
        chapters_10: &[
            "Hiện thực lịch sử và Sử học",
            "Các nền văn minh thế giới thời cổ – trung đại",
            "Các cuộc cách mạng công nghiệp trong lịch sử nhân loại",
            "Văn minh Đông Nam Á và Văn minh Đại Việt",
        ],
        chapters_11: &[
            "Cách mạng tư sản và Sự phát triển của chủ nghĩa tư bản",
            "Chủ nghĩa xã hội từ năm 1917 đến nay",
            "Quá trình giành độc lập dân tộc của các quốc gia Đông Nam Á",
            "Chiến tranh bảo vệ Tổ quốc trong lịch sử Việt Nam trước 1945",
        ],
        chapters_12: &[
            "Thế giới trong và sau Chiến tranh lạnh – Trật tự đa cực",
            "ASEAN: Những chặng đường lịch sử",
            "Cách mạng tháng Tám 1945 và Hai cuộc kháng chiến 1945–1975",
            "Công cuộc Đổi mới ở Việt Nam từ năm 1986 đến nay",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Thế giới trong và sau Chiến tranh lạnh – Trật tự đa cực",
                cognitive: CognitiveLevel::Remember,
                content: "Tổ chức Liên hợp quốc (UN) chính thức được thành lập vào năm 1945 với mục tiêu hàng đầu là:",
                options: ["Duy trì hòa bình và an ninh quốc tế", "Thành lập một liên minh quân sự duy nhất", "Phân chia thuộc địa châu Á", "Xây dựng tiền tệ chung toàn cầu"],
                correct_index: 0,
                explanation: "Hiến chương Liên hợp quốc đặt mục tiêu cốt lõi là duy trì hòa bình, an ninh quốc tế và phát triển quan hệ hữu nghị giữa các dân tộc.",
            },
            McqSeed {
                chapter: "Cách mạng tháng Tám 1945 và Hai cuộc kháng chiến 1945–1975",
                cognitive: CognitiveLevel::Understand,
                content: "Nguyên nhân mang tính quyết định hàng đầu làm nên thắng lợi của Cách mạng tháng Tám năm 1945 ở Việt Nam là:",
                options: ["Sự lãnh đạo đúng đắn, sáng tạo của Đảng và Chủ tịch Hồ Chí Minh cùng sức mạnh đại đoàn kết dân tộc", "Nhật Bản tự nguyện trao trả toàn bộ quyền lực mà không cần đấu tranh", "Sự viện trợ quân sự trực tiếp từ châu Âu", "Thực dân Pháp rút khỏi Đông Dương ngay từ năm 1940"],
                correct_index: 0,
                explanation: "Đường lối đúng đắn, quá trình chuẩn bị lực lượng lâu dài 15 năm và nghệ thuật chớp thời cơ của Đảng là nhân tố quyết định.",
            },
            McqSeed {
                chapter: "Công cuộc Đổi mới ở Việt Nam từ năm 1986 đến nay",
                cognitive: CognitiveLevel::Understand,
                content: "Trọng tâm hàng đầu của đường lối Đổi mới ở Việt Nam bắt đầu từ Đại hội VI (1986) là đổi mới lĩnh vực nào?",
                options: ["Kinh tế, chuyển sang nền kinh tế hàng hóa nhiều thành phần định hướng xã hội chủ nghĩa", "Chỉ thay đổi tên gọi các tỉnh thành", "Đóng cửa hoàn toàn quan hệ ngoại giao", "Xóa bỏ hoàn toàn sản xuất nông nghiệp"],
                correct_index: 0,
                explanation: "Đại hội VI xác định đổi mới toàn diện, trong đó đổi mới kinh tế là trọng tâm để tháo gỡ khủng hoảng và phát triển sản xuất.",
            },
            McqSeed {
                chapter: "Văn minh Đông Nam Á và Văn minh Đại Việt",
                cognitive: CognitiveLevel::Remember,
                content: "Văn Miếu – Quốc Tử Giám được xây dựng dưới triều đại nào ở nước ta?",
                options: ["Triều Lý", "Triều Ngô", "Triều Đinh", "Triều Nguyễn"],
                correct_index: 0,
                explanation: "Văn Miếu được dựng năm 1070 dưới thời vua Lý Thánh Tông và Quốc Tử Giám lập năm 1076 thời vua Lý Nhân Tông.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "ASEAN: Những chặng đường lịch sử",
                cognitive: CognitiveLevel::Understand,
                content: "Xét các nhận định về Hiệp hội các quốc gia Đông Nam Á (ASEAN):",
                statements: [
                    ("Cộng đồng ASEAN chính thức được thành lập vào cuối năm 2015 trên ba trụ cột chính.", true),
                    ("Nguyên tắc hoạt động cơ bản của ASEAN là đồng thuận và không can thiệp công việc nội bộ của nhau.", true),
                    ("Hiện nay ASEAN chỉ có đúng 5 quốc gia thành viên.", false),
                    ("Việt Nam đã nhiều lần đảm nhiệm thành công vai trò Chủ tịch luân phiên ASEAN.", true),
                ],
                explanation: "ASEAN mở rộng từ 5 nước sáng lập lên 10 thành viên (và thúc đẩy kết nạp Timor-Leste), hoạt động trên 3 trụ cột Chính trị–An ninh, Kinh tế và Văn hóa–Xã hội.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Cách mạng tháng Tám 1945 và Hai cuộc kháng chiến 1945–1975",
                cognitive: CognitiveLevel::Remember,
                content: "Hiệp định Pa-ri về chấm dứt chiến tranh, lập lại hòa bình ở Việt Nam được ký kết vào năm nào?",
                accepted: &["1973"],
                explanation: "Hiệp định Pa-ri được ký kết ngày 27/1/1973.",
            },
            ShortSeed {
                chapter: "Công cuộc Đổi mới ở Việt Nam từ năm 1986 đến nay",
                cognitive: CognitiveLevel::Remember,
                content: "Việt Nam chính thức gia nhập Tổ chức Thương mại Thế giới (WTO) vào năm nào?",
                accepted: &["2007"],
                explanation: "Ngày 11/1/2007, Việt Nam trở thành thành viên chính thức thứ 150 của WTO.",
            },
        ],
        essay: EssaySeed {
            chapter: "Công cuộc Đổi mới ở Việt Nam từ năm 1986 đến nay",
            content: "Phân tích những thành tựu tiêu biểu và bài học kinh nghiệm của công cuộc Đổi mới ở Việt Nam từ năm 1986 đến nay.",
            sample_answer: "Thành tựu nổi bật: thoát khủng hoảng kinh tế–xã hội, trở thành nước đang phát triển có thu nhập trung bình, xóa đói giảm nghèo ấn tượng, hội nhập quốc tế sâu rộng. Bài học: kiên định mục tiêu độc lập dân tộc, tôn trọng quy luật khách quan, lấy dân làm gốc.",
            rubric: &[
                ("Trình bày đúng và có dẫn chứng các thành tựu về kinh tế, xã hội, đối ngoại", 120),
                ("Rút ra được ít nhất 2 bài học kinh nghiệm có giá trị thực tiễn", 80),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Địa lí",
        aliases: &["dia li", "địa lí", "dia ly", "địa lý", "geo"],
        chapters_10: &[
            "Sử dụng bản đồ và Hệ thống định vị toàn cầu",
            "Trái Đất, Thạch quyển, Khí quyển và Thủy quyển",
            "Địa lí dân cư và Các nguồn lực phát triển kinh tế",
            "Địa lí các ngành nông nghiệp, công nghiệp và dịch vụ",
        ],
        chapters_11: &[
            "Kinh tế – xã hội thế giới và Toàn cầu hóa",
            "Khu vực Mỹ La-tinh, Liên minh châu Âu (EU) và Đông Nam Á",
            "Hoa Kỳ, Nhật Bản, Liên bang Nga và Trung Quốc",
        ],
        chapters_12: &[
            "Địa lí tự nhiên Việt Nam: Vị trí, Địa hình, Khí hậu, Sông ngòi",
            "Địa lí dân cư và Đô thị hóa Việt Nam",
            "Địa lí các ngành kinh tế Việt Nam",
            "Địa lí các vùng kinh tế và Phát triển kinh tế biển đảo",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Địa lí tự nhiên Việt Nam: Vị trí, Địa hình, Khí hậu, Sông ngòi",
                cognitive: CognitiveLevel::Remember,
                content: "Loại gió nào tạo nên mùa đông lạnh ở miền Bắc nước ta?",
                options: ["Gió mùa Đông Bắc", "Gió mùa Tây Nam", "Gió Phơn Tây Nam khô nóng", "Gió đất thổi ra biển"],
                correct_index: 0,
                explanation: "Gió mùa Đông Bắc xuất phát từ khối khí lạnh phương Bắc làm miền Bắc có 2–3 tháng nhiệt độ dưới $18^\\circ\\text{C}$.",
            },
            McqSeed {
                chapter: "Địa lí các vùng kinh tế và Phát triển kinh tế biển đảo",
                cognitive: CognitiveLevel::Understand,
                content: "Thế mạnh nổi bật hàng đầu của vùng Tây Nguyên trong sản xuất nông nghiệp là:",
                options: ["Phát triển cây công nghiệp lâu năm như cà phê, hồ tiêu, cao su trên đất đỏ badan", "Trồng lúa nước quy mô lớn nhất cả nước", "Khai thác dầu khí ngoài thềm lục địa", "Nuôi trồng thủy sản nước mặn ven biển"],
                correct_index: 0,
                explanation: "Tây Nguyên có các cao nguyên xếp tầng phủ đất badan màu mỡ cùng khí hậu cận xích đạo rất thuận lợi cho cây công nghiệp lâu năm.",
            },
            McqSeed {
                chapter: "Địa lí dân cư và Đô thị hóa Việt Nam",
                cognitive: CognitiveLevel::Understand,
                content: "Dân cư nước ta phân bố chưa đều thể hiện rõ nhất qua đặc điểm nào?",
                options: ["Tập trung rất đông ở đồng bằng, ven biển và thưa thớt ở vùng núi cao", "Đồng đều giữa miền núi và đồng bằng", "Tập trung chủ yếu trên các cao nguyên đá", "Phần lớn dân số sống ngoài hải đảo"],
                correct_index: 0,
                explanation: "Đồng bằng chiếm khoảng 1/4 diện tích nhưng tập trung khoảng 3/4 dân số cả nước.",
            },
            McqSeed {
                chapter: "Địa lí các ngành kinh tế Việt Nam",
                cognitive: CognitiveLevel::Apply,
                content: "Trong cơ cấu GDP của Việt Nam giai đoạn hiện nay, xu hướng chuyển dịch tích cực theo hướng công nghiệp hóa – hiện đại hóa là:",
                options: ["Giảm tỉ trọng khu vực nông – lâm – thủy sản, tăng tỉ trọng công nghiệp – xây dựng và dịch vụ", "Tăng mạnh tỉ trọng nông nghiệp thuần túy", "Giảm tỉ trọng ngành dịch vụ xuống dưới 10%", "Giữ nguyên cơ cấu kinh tế không thay đổi"],
                correct_index: 0,
                explanation: "Cơ cấu kinh tế chuyển dịch theo hướng tăng tỷ trọng công nghiệp chế biến chế tạo và dịch vụ chất lượng cao.",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Địa lí các vùng kinh tế và Phát triển kinh tế biển đảo",
                cognitive: CognitiveLevel::Understand,
                content: "Xét các nhận định về vấn đề sử dụng hợp lí tự nhiên ở Đồng bằng sông Cửu Long:",
                statements: [
                    ("Đất phù sa ngọt ven sông Tiền, sông Hậu rất màu mỡ, thích hợp trồng lúa và cây ăn quả.", true),
                    ("Mùa khô kéo dài kết hợp nước biển dâng làm gia tăng nguy cơ xâm nhập mặn ở vùng ven biển.", true),
                    ("Đồng bằng sông Cửu Long có độ cao địa hình trung bình trên 500 m so với mực nước biển.", false),
                    ("Phát triển nông nghiệp thích ứng biến đổi khí hậu và bảo vệ rừng ngập mặn là giải pháp bền vững.", true),
                ],
                explanation: "Đồng bằng sông Cửu Long là đồng bằng châu thổ thấp và bằng phẳng (độ cao phổ biến 1–4 m), nhạy cảm với xâm nhập mặn và nước biển dâng.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Địa lí dân cư và Đô thị hóa Việt Nam",
                cognitive: CognitiveLevel::Apply,
                content: "Một tỉnh có diện tích $4000\\text{ km}^2$ và dân số $1\\,200\\,000$ người. Mật độ dân số của tỉnh đó bằng bao nhiêu người/$\\text{km}^2$?",
                accepted: &["300"],
                explanation: "Mật độ dân số $= \\frac{1\\,200\\,000}{4000} = 300\\text{ người/km}^2$.",
            },
            ShortSeed {
                chapter: "Địa lí tự nhiên Việt Nam: Vị trí, Địa hình, Khí hậu, Sông ngòi",
                cognitive: CognitiveLevel::Apply,
                content: "Tại chân núi (độ cao $0\\text{ m}$) nhiệt độ không khí là $28^\\circ\\text{C}$. Ở sườn đón gió ẩm (lên cao $100\\text{ m}$ giảm $0,6^\\circ\\text{C}$), nhiệt độ tại độ cao $1000\\text{ m}$ bằng bao nhiêu $^\\circ\\text{C}$?",
                accepted: &["22"],
                explanation: "Lên cao $1000\\text{ m}$ giảm $10 \\times 0,6 = 6^\\circ\\text{C}$, nên nhiệt độ còn $28 - 6 = 22^\\circ\\text{C}$.",
            },
        ],
        essay: EssaySeed {
            chapter: "Địa lí các vùng kinh tế và Phát triển kinh tế biển đảo",
            content: "Phân tích ý nghĩa kinh tế và quốc phòng – an ninh của Biển Đông và hệ thống đảo, quần đảo đối với sự phát triển bền vững của Việt Nam.",
            sample_answer: "Kinh tế: phát triển giao thông hàng hải, du lịch biển đảo, khai thác nuôi trồng thủy sản, năng lượng tái tạo và dầu khí. Quốc phòng: hệ thống đảo ven bờ cùng hai quần đảo Hoàng Sa, Trường Sa tạo thành tuyến phòng thủ bảo vệ chủ quyền toàn vẹn lãnh thổ.",
            rubric: &[
                ("Phân tích đầy đủ tiềm năng kinh tế biển tổng hợp (hàng hải, du lịch, thủy sản, năng lượng)", 100),
                ("Làm rõ ý nghĩa chiến lược về chủ quyền và an ninh quốc phòng biển đảo", 100),
            ],
        },
    },
    SubjectCurriculumPack {
        canonical_name: "Tiếng Anh",
        aliases: &["tieng anh", "tiếng anh", "eng", "english"],
        chapters_10: &[
            "Family Life & Humans and the Environment",
            "Inventions & For a Better Community",
            "Gender Equality & New Ways to Learn",
            "Ecotourism & Protecting the Environment",
        ],
        chapters_11: &[
            "A Long and Healthy Life & The Generation Gap",
            "Cities of the Future & ASEAN and Viet Nam",
            "Global Warming & Preserving Our Heritage",
            "Becoming Independent & Social Issues",
        ],
        chapters_12: &[
            "Life Stories We Admire & A Multicultural World",
            "Green Living & Urbanisation",
            "The World of Work & Artificial Intelligence",
            "Wildlife Conservation & Lifelong Learning",
        ],
        mcqs: &[
            McqSeed {
                chapter: "Green Living & Urbanisation",
                cognitive: CognitiveLevel::Remember,
                content: "Choose the best answer: Many young people are switching to ______ products to reduce plastic waste.",
                options: ["eco-friendly", "disposable", "harmful", "wasteful"],
                correct_index: 0,
                explanation: "\"Eco-friendly\" (thân thiện với môi trường) phù hợp ngữ cảnh giảm rác thải nhựa.",
            },
            McqSeed {
                chapter: "Life Stories We Admire & A Multicultural World",
                cognitive: CognitiveLevel::Understand,
                content: "Choose the best answer: While the students ______ their science poster, the teacher offered helpful feedback.",
                options: ["were preparing", "prepare", "will prepare", "have prepared"],
                correct_index: 0,
                explanation: "Hành động đang diễn ra trong quá khứ (Past Continuous: were preparing) thì một hành động khác xen vào (Past Simple: offered).",
            },
            McqSeed {
                chapter: "The World of Work & Artificial Intelligence",
                cognitive: CognitiveLevel::Understand,
                content: "Choose the best answer: Good time-management skills enable learners ______ their study goals effectively.",
                options: ["to achieve", "achieving", "achieved", "achieve"],
                correct_index: 0,
                explanation: "Cấu trúc động từ `enable + O + to-V` (giúp ai đó có thể làm gì).",
            },
            McqSeed {
                chapter: "Wildlife Conservation & Lifelong Learning",
                cognitive: CognitiveLevel::Apply,
                content: "Choose the sentence closest in meaning: \"Learning a foreign language opens doors to global cultures.\"",
                options: [
                    "Mastering another language helps people connect with cultures around the world.",
                    "Studying foreign languages prevents people from traveling abroad.",
                    "Global cultures do not require any language communication.",
                    "Only native speakers can appreciate international cultures.",
                ],
                correct_index: 0,
                explanation: "Cụm \"opens doors to\" đồng nghĩa với \"helps people connect with / access\".",
            },
        ],
        tfs: &[
            TfSeed {
                chapter: "Green Living & Urbanisation",
                cognitive: CognitiveLevel::Understand,
                content: "Read the passage: \"Community gardens in big cities turn unused rooftops into green spaces. Residents grow fresh vegetables, reduce urban heat, and build closer friendships with their neighbours. Even beginners can join weekend workshops to learn basic composting.\" Decide True or False:",
                statements: [
                    ("Community gardens help transform unused city rooftops into greenery.", true),
                    ("Growing plants on rooftops can help lower urban heat.", true),
                    ("Only professional farmers are allowed to participate in the workshops.", false),
                    ("Gardening together encourages stronger neighbourhood connections.", true),
                ],
                explanation: "Đoạn văn nêu rõ \"Even beginners can join weekend workshops\", nên mệnh đề c (chỉ nông dân chuyên nghiệp mới được tham gia) là Sai.",
            },
        ],
        shorts: &[
            ShortSeed {
                chapter: "Life Stories We Admire & A Multicultural World",
                cognitive: CognitiveLevel::Remember,
                content: "How many syllables are there in the English word \"education\" (/ˌedʒ.uˈkeɪ.ʃən/)?",
                accepted: &["4"],
                explanation: "Từ \"ed-u-ca-tion\" gồm đúng 4 âm tiết (trọng âm rơi vào âm tiết thứ 3).",
            },
            ShortSeed {
                chapter: "The World of Work & Artificial Intelligence",
                cognitive: CognitiveLevel::Remember,
                content: "How many letters are in the English alphabet?",
                accepted: &["26"],
                explanation: "Bảng chữ cái tiếng Anh tiêu chuẩn gồm 26 chữ cái từ A đến Z.",
            },
        ],
        essay: EssaySeed {
            chapter: "Wildlife Conservation & Lifelong Learning",
            content: "Write a short paragraph (120–150 words) explaining two practical habits students can adopt to maintain lifelong learning.",
            sample_answer: "Discuss setting a daily 20-minute reading routine and reflecting on mistakes after every test, supported by clear linking words (Firstly, Moreover, As a result).",
            rubric: &[
                ("Task achievement: clearly explains 2 practical lifelong-learning habits", 80),
                ("Coherence, vocabulary range, and grammatical accuracy", 120),
            ],
        },
    },
];

fn find_curriculum_pack(raw_subject: &str) -> &'static SubjectCurriculumPack {
    let lower = raw_subject.trim().to_lowercase();
    for pack in CURRICULUM_PACKS {
        if lower == pack.canonical_name.to_lowercase() {
            return pack;
        }
        if pack.aliases.iter().any(|a| lower.contains(a)) {
            return pack;
        }
    }
    &CURRICULUM_PACKS[0]
}

/// Generates a complete GDPT 2018 Starter Blueprint (matrix rules totaling 10.00 points +
/// authentic sample questions across Part I/II/III/IV) for any of the 9 high-school subjects.
pub fn build_starter_exam_blueprint(
    subject_query: &str,
    grade_query: &str,
    duration_minutes: u32,
) -> StarterBlueprintResponse {
    let pack = find_curriculum_pack(subject_query);
    let grade = match grade_query.trim() {
        "10" => "10",
        "11" => "11",
        _ => "12",
    };
    let dur = match duration_minutes {
        0..=20 => 15,
        21..=60 => 45,
        _ => 90,
    };

    let chapters: Vec<String> = match grade {
        "10" => pack.chapters_10.iter().map(|s| (*s).to_string()).collect(),
        "11" => pack.chapters_11.iter().map(|s| (*s).to_string()).collect(),
        _ => pack.chapters_12.iter().map(|s| (*s).to_string()).collect(),
    };

    // Scale matrix rules cleanly to 10.00 points based on duration (15m / 45m / 90m)
    let matrix_rules: Vec<MatrixRule> = if dur == 15 {
        vec![
            MatrixRule {
                section: ExamSection::PartI,
                question_type: QuestionType::McqSingle,
                cognitive_level: Some(CognitiveLevel::Remember),
                chapter: chapters.first().cloned(),
                count: 4,
                points_centi: Some(100), // 4.00 pt
            },
            MatrixRule {
                section: ExamSection::PartI,
                question_type: QuestionType::McqSingle,
                cognitive_level: Some(CognitiveLevel::Understand),
                chapter: chapters.get(1).cloned(),
                count: 2,
                points_centi: Some(100), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIi,
                question_type: QuestionType::TrueFalseGroup,
                cognitive_level: Some(CognitiveLevel::Understand),
                chapter: chapters.first().cloned(),
                count: 2,
                points_centi: Some(100), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIii,
                question_type: QuestionType::ShortAnswer,
                cognitive_level: Some(CognitiveLevel::Apply),
                chapter: chapters.get(2).cloned(),
                count: 2,
                points_centi: Some(100), // 2.00 pt -> Total 10.00 pt
            },
        ]
    } else if dur == 45 {
        vec![
            MatrixRule {
                section: ExamSection::PartI,
                question_type: QuestionType::McqSingle,
                cognitive_level: Some(CognitiveLevel::Remember),
                chapter: chapters.first().cloned(),
                count: 8,
                points_centi: Some(25), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartI,
                question_type: QuestionType::McqSingle,
                cognitive_level: Some(CognitiveLevel::Understand),
                chapter: chapters.get(1).cloned(),
                count: 4,
                points_centi: Some(25), // 1.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIi,
                question_type: QuestionType::TrueFalseGroup,
                cognitive_level: Some(CognitiveLevel::Understand),
                chapter: chapters.get(1).cloned(),
                count: 2,
                points_centi: Some(100), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIii,
                question_type: QuestionType::ShortAnswer,
                cognitive_level: Some(CognitiveLevel::Apply),
                chapter: chapters.get(2).cloned(),
                count: 6,
                points_centi: Some(50), // 3.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIv,
                question_type: QuestionType::Essay,
                cognitive_level: Some(CognitiveLevel::HighApply),
                chapter: chapters.last().cloned(),
                count: 1,
                points_centi: Some(200), // 2.00 pt -> Total 10.00 pt
            },
        ]
    } else {
        // 90-minute full THPT 2025/2026 national mock structure (12 Part I + 4 Part II + 6 Part III = 10.00 pt)
        vec![
            MatrixRule {
                section: ExamSection::PartI,
                question_type: QuestionType::McqSingle,
                cognitive_level: Some(CognitiveLevel::Remember),
                chapter: chapters.first().cloned(),
                count: 8,
                points_centi: Some(25), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartI,
                question_type: QuestionType::McqSingle,
                cognitive_level: Some(CognitiveLevel::Understand),
                chapter: chapters.get(1).cloned(),
                count: 4,
                points_centi: Some(25), // 1.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIi,
                question_type: QuestionType::TrueFalseGroup,
                cognitive_level: Some(CognitiveLevel::Understand),
                chapter: chapters.get(2).cloned(),
                count: 2,
                points_centi: Some(100), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIi,
                question_type: QuestionType::TrueFalseGroup,
                cognitive_level: Some(CognitiveLevel::Apply),
                chapter: chapters.get(3).cloned(),
                count: 2,
                points_centi: Some(100), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIii,
                question_type: QuestionType::ShortAnswer,
                cognitive_level: Some(CognitiveLevel::Apply),
                chapter: chapters.get(2).cloned(),
                count: 4,
                points_centi: Some(50), // 2.00 pt
            },
            MatrixRule {
                section: ExamSection::PartIii,
                question_type: QuestionType::ShortAnswer,
                cognitive_level: Some(CognitiveLevel::HighApply),
                chapter: chapters.last().cloned(),
                count: 2,
                points_centi: Some(50), // 1.00 pt -> Total 10.00 pt
            },
        ]
    };

    let total_centi: i64 = matrix_rules
        .iter()
        .map(|r| r.points_centi.unwrap_or(25) * (r.count as i64))
        .sum();

    // Hydrate sample starter questions from curriculum pack
    let mut questions: Vec<Question> = Vec::new();
    let mut q_seq = 1usize;

    for m in pack.mcqs {
        questions.push(Question {
            id: format!("tpl_q_{q_seq}"),
            content: m.content.to_string(),
            options: m.options.iter().map(|s| (*s).to_string()).collect(),
            correct_index: m.correct_index,
            explanation: m.explanation.to_string(),
            topic_tag: m.chapter.to_string(),
            difficulty: match m.cognitive {
                CognitiveLevel::Remember => "easy".into(),
                CognitiveLevel::Understand => "medium".into(),
                _ => "hard".into(),
            },
            question_type: QuestionType::McqSingle,
            section: ExamSection::PartI,
            cognitive_level: m.cognitive,
            points_centi: Some(25),
            ..Default::default()
        });
        q_seq += 1;
    }

    for tf in pack.tfs {
        let sub_ids = ["a", "b", "c", "d"];
        let items: Vec<TrueFalseSubItem> = tf
            .statements
            .iter()
            .enumerate()
            .map(|(i, &(txt, ok))| TrueFalseSubItem {
                id: sub_ids[i].to_string(),
                content: txt.to_string(),
                is_true: ok,
            })
            .collect();
        questions.push(Question {
            id: format!("tpl_q_{q_seq}"),
            content: tf.content.to_string(),
            explanation: tf.explanation.to_string(),
            topic_tag: tf.chapter.to_string(),
            difficulty: "medium".into(),
            question_type: QuestionType::TrueFalseGroup,
            section: ExamSection::PartIi,
            cognitive_level: tf.cognitive,
            points_centi: Some(100),
            true_false_items: items,
            ..Default::default()
        });
        q_seq += 1;
    }

    for sh in pack.shorts {
        questions.push(Question {
            id: format!("tpl_q_{q_seq}"),
            content: sh.content.to_string(),
            explanation: sh.explanation.to_string(),
            topic_tag: sh.chapter.to_string(),
            difficulty: "hard".into(),
            question_type: QuestionType::ShortAnswer,
            section: ExamSection::PartIii,
            cognitive_level: sh.cognitive,
            points_centi: Some(50),
            accepted_answers: sh.accepted.iter().map(|s| (*s).to_string()).collect(),
            numeric_tolerance: Some(0.01),
            ..Default::default()
        });
        q_seq += 1;
    }

    if dur == 45 {
        let e = &pack.essay;
        let rubrics: Vec<RubricCriterion> = e
            .rubric
            .iter()
            .enumerate()
            .map(|(ri, &(desc, max_c))| RubricCriterion {
                id: format!("tpl_rub_{}", ri + 1),
                description: desc.to_string(),
                max_score_centi: max_c,
            })
            .collect();
        questions.push(Question {
            id: format!("tpl_q_{q_seq}"),
            content: e.content.to_string(),
            explanation: e.sample_answer.to_string(),
            sample_answer: Some(e.sample_answer.to_string()),
            topic_tag: e.chapter.to_string(),
            difficulty: "hard".into(),
            question_type: QuestionType::Essay,
            section: ExamSection::PartIv,
            cognitive_level: CognitiveLevel::HighApply,
            points_centi: Some(200),
            rubric_criteria: rubrics,
            allow_essay_images: true,
            ..Default::default()
        });
    }

    let title = format!(
        "Đề mẫu {} Lớp {} — {} phút (Chuẩn GDPT 2018)",
        pack.canonical_name, grade, dur
    );
    let description = format!(
        "Khung ma trận 10,00 điểm và bộ câu hỏi khởi tạo chuẩn Mẫu A50 cho môn {} lớp {}.",
        pack.canonical_name, grade
    );

    StarterBlueprintResponse {
        subject: pack.canonical_name.to_string(),
        grade: grade.to_string(),
        duration_minutes: dur,
        title,
        description,
        chapters,
        total_points: (total_centi as f64) / 100.0,
        matrix_rules,
        passages: Vec::new(),
        questions,
    }
}

fn xml_escape_docx(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn make_docx_para(text: &str, bold: bool, half_pts: u32) -> String {
    let b = if bold { "<w:b/>" } else { "" };
    format!(
        "<w:p><w:r><w:rPr>{b}<w:sz w:val=\"{half_pts}\"/><w:szCs w:val=\"{half_pts}\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
        xml_escape_docx(text)
    )
}

/// Generates a clean, valid OOXML `.docx` sample template showcasing `[PHAN: ...]`,
/// `[DOAN_VAN]...[/DOAN_VAN]` (both comprehension `shuffle=true` and Cloze Test `khoa_thu_tu`),
/// `[/NHOM_CAU]`, and standard Part I/II/III markers for 1-click download in Exam Studio.
pub fn build_sections_and_passages_docx_template() -> AppResult<Vec<u8>> {
    let mut body = String::new();
    let lines: &[(&str, bool, u32)] = &[
        ("MẪU ĐỀ THI NHIỀU PHẦN & BÀI ĐỌC HIỂU — MetaLearn AI", true, 28),
        ("Hướng dẫn nhanh: Dùng [PHAN: Tên phần] để tách phần thi; dùng [DOAN_VAN: Tiêu đề | shuffle=true] (đọc hiểu) hoặc [DOAN_VAN: Tiêu đề | khoa_thu_tu] (Cloze Test (1)...(2)...) và kết thúc đoạn bằng [/DOAN_VAN]. Dùng [/NHOM_CAU] để quay lại câu đơn lẻ.", false, 20),
        ("@TIEU_DE: Đề mẫu Đa phần & Bài đọc hiểu (Tiếng Anh / Ngữ văn)", false, 22),
        ("@MON: Tiếng Anh", false, 22),
        ("@KHOI: Lớp 12", false, 22),
        ("@THOI_GIAN: 50", false, 22),
        ("", false, 20),
        ("[PHAN: Phần 1 — Kiến thức nền tảng (Trắc nghiệm đơn lẻ)]", true, 24),
        ("Câu 1 (Điểm: 0.5 | Chủ đề: Ngữ pháp): Choose the correct verb form: By the time we arrived, the lecture ____ already started.", false, 22),
        ("A. has", false, 22),
        ("*B. had", true, 22),
        ("C. was", false, 22),
        ("D. is", false, 22),
        ("@LOI_GIAI: Hành động xảy ra trước một mốc quá khứ dùng thì quá khứ hoàn thành (had + V3).", false, 20),
        ("Câu 2 (Điểm: 0.5 | Chủ đề: Từ vựng): Which word is closest in meaning to 'sustainable'?", false, 22),
        ("*A. eco-friendly", true, 22),
        ("B. temporary", false, 22),
        ("C. fragile", false, 22),
        ("D. outdated", false, 22),
        ("", false, 20),
        ("[PHAN: Phần 2 — Bài đọc hiểu & Điền từ Cloze Test]", true, 24),
        ("[DOAN_VAN: Bài đọc 1 — Đọc hiểu ý chính | shuffle=true]", true, 22),
        ("Solar microgrids are helping rural schools maintain reliable electricity throughout the school year. By combining rooftop panels with local battery storage, classrooms can run interactive projectors and evening study rooms even during grid outages.", false, 22),
        ("Teachers report that stable lighting and digital resources improve student attendance and allow science labs to operate safely on schedule.", false, 22),
        ("[/DOAN_VAN]", true, 22),
        ("Câu 3 (Điểm: 0.5 | Chủ đề: Đọc hiểu): What is the main benefit of solar microgrids mentioned in the passage?", false, 22),
        ("*A. Providing reliable electricity for rural classrooms", true, 22),
        ("B. Replacing teachers with automated robots", false, 22),
        ("C. Reducing the length of the school year", false, 22),
        ("D. Eliminating science laboratories", false, 22),
        ("Câu 4 (Điểm: 0.5 | Chủ đề: Đọc hiểu): According to the passage, how do schools keep power during grid outages?", false, 22),
        ("A. By importing diesel fuel weekly", false, 22),
        ("B. By closing evening study rooms", false, 22),
        ("*C. By combining rooftop panels with local battery storage", true, 22),
        ("D. By relocating classes outdoors", false, 22),
        ("", false, 20),
        ("[DOAN_VAN: Bài đọc 2 — Cloze Test điền từ (Khóa thứ tự câu con) | khoa_thu_tu]", true, 22),
        ("Effective note-taking turns passive reading into active learning. First, students should summarize key concepts in their own (1) ______. Second, reviewing notes within 24 hours significantly improves long-term (2) ______.", false, 22),
        ("[/DOAN_VAN]", true, 22),
        ("Câu 5 (Điểm: 0.5 | Chủ đề: Cloze Test): Choose the best option for blank (1):", false, 22),
        ("*A. words", true, 22),
        ("B. clocks", false, 22),
        ("C. stairs", false, 22),
        ("D. windows", false, 22),
        ("Câu 6 (Điểm: 0.5 | Chủ đề: Cloze Test): Choose the best option for blank (2):", false, 22),
        ("A. silence", false, 22),
        ("*B. retention", true, 22),
        ("C. traffic", false, 22),
        ("D. height", false, 22),
        ("[/NHOM_CAU]", true, 20),
        ("", false, 20),
        ("[PHAN: Phần 3 — Trắc nghiệm Đúng/Sai]", true, 24),
        ("Câu 7 (Điểm: 1.0 | Chủ đề: Tư duy đọc hiểu): Dựa trên thông tin học thuật, xét tính đúng sai của các mệnh đề sau:", false, 22),
        ("*a) Ôn tập ngắt quãng giúp củng cố trí nhớ dài hạn hiệu quả hơn học dồn.", false, 22),
        ("b) Đọc lướt một lần duy nhất luôn đủ để nhớ chi tiết sau 1 tháng.", false, 22),
        ("*c) Tự kiểm tra (active recall) tăng khả năng vận dụng kiến thức khi thi.", false, 22),
        ("d) Ghi chép nguyên văn mọi câu chữ luôn tốt hơn tự tóm tắt.", false, 22),
        ("", false, 20),
        ("[PHAN: Phần 4 — Trả lời ngắn]", true, 24),
        ("Câu 8 (Điểm: 0.5 | Chủ đề: Tính toán nhanh): Một bài kiểm tra gồm 40 câu hỏi làm trong 50 phút. Trung bình mỗi câu có bao nhiêu phút (nhập số thập phân, ví dụ 1,25)?", false, 22),
        ("@DAP_AN: 1,25", false, 22),
        ("@LOI_GIAI: 50 / 40 = 1,25 phút mỗi câu.", false, 20),
    ];

    for &(txt, bold, sz) in lines {
        body.push_str(&make_docx_para(txt, bold, sz));
    }

    let document_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>{body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body>
</w:document>"#
    );
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;
    let rels_root = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;
    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>"#;

    let mut cursor = Cursor::new(Vec::new());
    {
        let mut zw = zip::ZipWriter::new(&mut cursor);
        let opts = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);
        zw.start_file("[Content_Types].xml", opts)
            .map_err(|e| AppError::internal(format!("DOCX zip error: {e}")))?;
        zw.write_all(content_types.as_bytes())
            .map_err(|e| AppError::internal(format!("DOCX write error: {e}")))?;

        zw.start_file("_rels/.rels", opts)
            .map_err(|e| AppError::internal(format!("DOCX zip error: {e}")))?;
        zw.write_all(rels_root.as_bytes())
            .map_err(|e| AppError::internal(format!("DOCX write error: {e}")))?;

        zw.start_file("word/document.xml", opts)
            .map_err(|e| AppError::internal(format!("DOCX zip error: {e}")))?;
        zw.write_all(document_xml.as_bytes())
            .map_err(|e| AppError::internal(format!("DOCX write error: {e}")))?;

        zw.start_file("word/_rels/document.xml.rels", opts)
            .map_err(|e| AppError::internal(format!("DOCX zip error: {e}")))?;
        zw.write_all(doc_rels.as_bytes())
            .map_err(|e| AppError::internal(format!("DOCX write error: {e}")))?;

        zw.finish()
            .map_err(|e| AppError::internal(format!("DOCX finalize error: {e}")))?;
    }
    Ok(cursor.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sections_and_passages_docx_template_roundtrips_cleanly() {
        let bytes = build_sections_and_passages_docx_template().expect("build docx template");
        assert!(bytes.starts_with(b"PK\x03\x04"));
        let parsed = crate::docx_parser::parse_docx_smart(&bytes, None)
            .expect("parse sections & passages docx template");
        assert_eq!(parsed.sections.len(), 4);
        assert_eq!(parsed.passage_groups.len(), 2);
        assert!(parsed.passage_groups[0].shuffle_inner_questions);
        assert!(!parsed.passage_groups[1].shuffle_inner_questions);
        assert_eq!(parsed.questions.len(), 8);
    }

    #[test]
    fn generates_10_point_blueprints_for_all_9_subjects_and_durations() {
        for subj in [
            "Toán học", "Vật lí", "Hóa học", "Sinh học", "Tin học",
            "Ngữ văn", "Lịch sử", "Địa lí", "Tiếng Anh",
        ] {
            for dur in [15u32, 45, 90] {
                let bp = build_starter_exam_blueprint(subj, "12", dur);
                assert_eq!(bp.subject, subj);
                assert!((bp.total_points - 10.0).abs() < 1e-6, "Expected 10.0pt for {subj}/{dur}");
                assert!(!bp.questions.is_empty());
                assert!(!bp.chapters.is_empty());
                let json_s = serde_json::to_string(&bp).unwrap();
                for bad in ["WASM", "MongoDB", "FPS", "JWT", "Azota", "BKT", "FSRS"] {
                    assert!(!json_s.contains(bad), "Forbidden term {bad} in {subj}");
                }
            }
        }
    }
}
