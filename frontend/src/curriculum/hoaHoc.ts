import type { CurriculumLesson } from './types';
import { HOA_HOC_THCS_LESSONS } from './hoaHocThcs';
import { HOA_HOC_THPT_IMPORT_LESSONS } from './hoaHocThptImport';

const HOA_HOC_CORE_LESSONS: CurriculumLesson[] = [
  {
    id: 'cur-hoahoc-09-phan-ung-oxi-hoa-khu-kim-loai',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Kim loại, Phi kim và Phản ứng oxi hóa – khử cơ bản',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Kim loại – Phi kim, Lò cao luyện gang, Dãy hoạt động và Bảo toàn khối lượng',
    subtitle: 'So sánh kim loại – phi kim, quy trình lò cao sản xuất gang thép, dự đoán chiều phản ứng thế và tính toán nhanh theo mol ở điều kiện chuẩn',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['dãy hoạt động kim loại', 'phi kim', 'lò cao', 'gang thép', 'phản ứng thế', 'bảo toàn khối lượng', 'lớp 9'],
    warmup: {
      hookQuestion: 'Tại sao khi nhúng một chiếc đinh sắt sạch vào dung dịch đồng(II) sulfate màu xanh lam, màu xanh nhạt dần và một lớp kim loại màu đỏ bám kín lên chiếc đinh?',
      realWorldContext: 'Sắt hoạt động hóa học mạnh hơn đồng nên đã "đẩy" ion $\\text{Cu}^{2+}$ ra khỏi dung dịch muối để kết tủa thành kim loại $\\text{Cu}$ đỏ ánh kim. Nắm vững dãy hoạt động kim loại giúp bạn dự đoán hàng trăm phản ứng hóa học mà không cần học thuộc lòng rời rạc.',
      quickTakeaway: 'Kim loại đứng trước $\\text{H}$ đẩy được $\\text{H}_2$ khỏi dung dịch acid loãng ($\\text{HCl}, \\text{H}_2\\text{SO}_4$); kim loại mạnh hơn (từ $\\text{Mg}$ trở đi) đẩy được kim loại yếu hơn khỏi dung dịch muối.',
    },
    sections: [
      {
        id: 'sec-day-hoat-dong-kim-loai',
        heading: '1. Dãy hoạt động hóa học của Kim loại và Ý nghĩa dự đoán phản ứng',
        body: 'Dãy hoạt động hóa học sắp xếp các kim loại theo mức độ giảm dần khả năng nhường electron (tính khử): **$\\text{K, Na, Ca, Mg, Al, Zn, Fe, Pb, (H), Cu, Ag, Au}$**.\n\nBa quy tắc vàng từ dãy hoạt động:\n1. Các kim loại kiềm và kiềm thổ đầu dãy ($\\text{K, Na, Ca}$) phản ứng mạnh ngay với nước ở nhiệt độ thường tạo dung dịch kiềm và giải phóng $\\text{H}_2$.\n2. Các kim loại đứng trước $\\text{H}$ tác dụng với dung dịch acid loãng ($\\text{HCl}, \\text{H}_2\\text{SO}_4$) tạo muối và khí $\\text{H}_2$; còn $\\text{Cu, Ag, Au}$ đứng sau $\\text{H}$ nên KHÔNG phản ứng.\n3. Từ $\\text{Mg}$ trở đi, kim loại đứng trước đẩy kim loại đứng sau ra khỏi dung dịch muối của nó.',
        callouts: [
          {
            kind: 'formula',
            title: 'Phản ứng thế đặc trưng và Thể tích khí ở điều kiện chuẩn (GDPT 2018)',
            content: '$$\\text{Fe} + 2\\text{HCl} \\rightarrow \\text{FeCl}_2 + \\text{H}_2\\uparrow, \\qquad \\text{Zn} + \\text{CuSO}_4 \\rightarrow \\text{ZnSO}_4 + \\text{Cu}\\downarrow$$ Ở điều kiện chuẩn ($25^\\circ\\text{C}$, $1\\text{ bar}$): $V_{\\text{khí}} = n \\cdot 24{,}79\\text{ (L)}$.',
            copyableFormula: 'V_{\\text{đkc}} = 24{,}79 \\cdot n \\quad (\\text{L})',
          },
          {
            kind: 'trap',
            title: 'Bẫy cho $\\text{Na}$ hoặc $\\text{K}$ vào dung dịch $\\text{CuSO}_4$ để đẩy $\\text{Cu}$!',
            content: 'Tuyệt đối KHÔNG viết $\\text{2Na} + \\text{CuSO}_4 \\rightarrow \\text{Na}_2\\text{SO}_4 + \\text{Cu}$! Vì $\\text{Na}$ phản ứng với **nước** trong dung dịch trước tạo $\\text{NaOH} + \\text{H}_2\\uparrow$, sau đó $\\text{NaOH}$ tác dụng $\\text{CuSO}_4$ tạo **kết tủa xanh $\\text{Cu(OH)}_2\\downarrow$** chứ KHÔNG có đồng kim loại!',
          },
        ],
        embeddedLabId: 'hoa-12-day-hoat-dong-kim-loai-day-muoi',
      },
      {
        id: 'sec-can-bang-phuong-trinh',
        heading: '2. Cân bằng phương trình hóa học và Định luật Bảo toàn khối lượng',
        body: 'Trong mọi phản ứng hóa học, số nguyên tử của từng nguyên tố và tổng khối lượng các chất trước và sau phản ứng luôn được bảo toàn tuyệt đối: $\\sum m_{\\text{chất tham gia}} = \\sum m_{\\text{sản phẩm}}$. Riêng sắt khi tác dụng với $\\text{HCl}$ hoặc $\\text{H}_2\\text{SO}_4$ loãng chỉ lên hóa trị **II** ($\\text{FeCl}_2, \\text{FeSO}_4$).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Tại sao hóa học luôn bảo toàn nguyên tử?',
            content: 'Phản ứng hóa học không sinh ra hay tiêu hủy nguyên tử nào — nó chỉ bẻ gãy liên kết cũ và sắp xếp lại các nguyên tử giống như tháo mô hình lắp ghép cũ để xếp thành mô hình mới bằng đúng số mảnh ban đầu.',
          },
        ],
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Tự tay cân bằng phản ứng sắt tác dụng với hydrochloric acid',
          reactants: ['Fe', 'HCl'],
          products: ['FeCl2', 'H2'],
          solution: [1, 2, 1, 1],
          explanation: '1 nguyên tử Fe đẩy 2 nguyên tử H từ 2 phân tử HCl để tạo 1 phân tử muối FeCl₂ và 1 phân tử khí H₂ (Fe = 1, H = 2, Cl = 2 ở cả hai vế).',
        },
      },
      {
        id: 'sec-tang-giam-khoi-luong',
        heading: '3. Phương pháp Tăng – Giảm khối lượng thanh kim loại',
        body: 'Khi nhúng thanh kim loại $M_1$ vào dung dịch muối của kim loại $M_2$ yếu hơn (cùng hóa trị II), cứ $1\\text{ mol}$ $M_1$ tan vào dung dịch thì có đúng $1\\text{ mol}$ $M_2$ bám lên bề mặt thanh kim loại. Độ chênh khối lượng thanh kim loại sau phản ứng giúp tính cực nhanh số mol phản ứng.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo đọc nhanh thanh kim loại tăng hay giảm khối lượng',
            content: 'So sánh nguyên tử khối kim loại bám vào ($M_{\\text{bám}}$) với kim loại tan ra ($M_{\\text{tan}}$) theo cùng tỉ lệ mol: nếu $M_{\\text{bám}} > M_{\\text{tan}}$ (ví dụ $\\text{Cu} = 64 > \\text{Fe} = 56$) thì thanh kim loại **tăng** khối lượng $\\Delta m_{\\text{tăng}} = n(64 - 56) = 8n\\text{ (g)}$; ngược lại nếu $M_{\\text{bám}} < M_{\\text{tan}}$ (ví dụ $\\text{Cu} = 64 < \\text{Zn} = 65$) thì thanh kim loại **giảm** khối lượng!',
          },
        ],
        comparisonTable: {
          headers: ['Phản ứng', 'Kim loại tan ra', 'Kim loại bám lên thanh', 'Sự thay đổi khối lượng thanh (ứng với $1\\text{ mol}$ phản ứng)'],
          rows: [
            ['$\\text{Fe} + \\text{CuSO}_4 \\rightarrow \\text{FeSO}_4 + \\text{Cu}$', '$\\text{Fe}$ ($56\\text{ g}$)', '$\\text{Cu}$ ($64\\text{ g}$)', 'Tăng thêm $64 - 56 = 8\\text{ g}$'],
            ['$\\text{Zn} + \\text{CuSO}_4 \\rightarrow \\text{ZnSO}_4 + \\text{Cu}$', '$\\text{Zn}$ ($65\\text{ g}$)', '$\\text{Cu}$ ($64\\text{ g}$)', 'Giảm đi $65 - 64 = 1\\text{ g}$'],
            ['$\\text{Cu} + 2\\text{AgNO}_3 \\rightarrow \\text{Cu(NO}_3)_2 + 2\\text{Ag}$', '$\\text{Cu}$ ($64\\text{ g}$)', '$2\\text{Ag}$ ($216\\text{ g}$)', 'Tăng thêm $216 - 64 = 152\\text{ g}$'],
          ],
        },
      },
      {
        id: 'sec-lo-cao-gang-thep-phi-kim',
        heading: '4. Quy trình Lò cao (Gang – Thép) và So sánh Kim loại với Phi kim',
        body: 'Trong công nghiệp, kim loại hoạt động mạnh ($\\text{K, Na, Ca, Mg, Al}$) được tách bằng **điện phân nóng chảy**, còn sắt ($\\text{Fe}$) được sản xuất trong **Lò cao** từ nguyên liệu quặng hematite ($\\text{Fe}_2\\text{O}_3$), than cốc ($\\text{C}$) và đá vôi ($\\text{CaCO}_3$): than cốc cháy tạo $\\text{CO}_2$ rồi khử thành khí $\\text{CO}$ ($\\text{C} + \\text{CO}_2 \\xrightarrow{t^\\circ} 2\\text{CO}$), sau đó $\\text{CO}$ khử $\\text{Fe}_2\\text{O}_3$ thành sắt nóng chảy ($\\text{Fe}_2\\text{O}_3 + 3\\text{CO} \\xrightarrow{t^\\circ} 2\\text{Fe} + 3\\text{CO}_2$), đồng thời đá vôi phân hủy tạo $\\text{CaO}$ kết hợp tạp chất $\\text{SiO}_2$ thành xỉ nhẹ nổi lên trên. Hợp kim **gang** chứa $2\\text{–}5\\%$ carbon (cứng và giòn), còn **thép** chứa dưới $2\\%$ carbon (dẻo, bền, đàn hồi).\n\nNgược lại với kim loại (dẫn điện/nhiệt tốt: $\\text{Ag} > \\text{Cu} > \\text{Au} > \\text{Al} > \\text{Fe}$; $\\text{Au}$ dẻo nhất; $\\text{Hg}$ duy nhất lỏng ở nhiệt độ thường; xu hướng nhường electron tạo cation và oxide base), các **phi kim** tiêu biểu như **Carbon** (kim cương siêu cứng, graphite dẫn điện, than hoạt tính hấp phụ khí độc trong mặt nạ phòng độc), **Sulfur** (rắn màu vàng, sản xuất $\\text{H}_2\\text{SO}_4$ và lưu hóa cao su) và **Chlorine** (khí màu vàng lục, khử trùng nước) thường dẫn điện kém (trừ graphite), có xu hướng nhận electron và tạo oxide acid.',
        callouts: [
          {
            kind: 'tip',
            title: 'Bốn phản ứng cốt lõi trong Lò cao luyện gang & Phân biệt Gang vs Thép',
            content: '1) $\\text{C} + \\text{O}_2 \\xrightarrow{t^\\circ} \\text{CO}_2$; 2) $\\text{C} + \\text{CO}_2 \\xrightarrow{t^\\circ} 2\\text{CO}$; 3) $3\\text{CO} + \\text{Fe}_2\\text{O}_3 \\xrightarrow{t^\\circ} 2\\text{Fe} + 3\\text{CO}_2$; 4) $\\text{CaCO}_3 \\xrightarrow{t^\\circ} \\text{CaO} + \\text{CO}_2$. Nhớ nhanh: **Gang ($2\\text{–}5\\%\\text{ C}$, giòn) vs Thép ($<2\\%\\text{ C}$, dẻo đàn hồi)**!',
          },
        ],
        comparisonTable: {
          headers: ['Tiêu chí', 'Kim loại (VD: $\\text{Fe, Cu, Al, Na}$)', 'Phi kim (VD: $\\text{C, S, Cl}_2$)'],
          rows: [
            ['Tính dẫn điện, dẫn nhiệt', 'Tốt ($\\text{Ag} > \\text{Cu} > \\text{Au} > \\text{Al} > \\text{Fe}$)', 'Kém (ngoại lệ than chì graphite dẫn điện)'],
            ['Trạng thái & Nhiệt độ nóng chảy', 'Thường rắn (trừ $\\text{Hg}$ lỏng), $t^\\circ_{\\text{nc}}$ thường cao', 'Có đủ rắn ($\\text{C, S}$), lỏng ($\\text{Br}_2$), khí ($\\text{Cl}_2, \\text{O}_2$)'],
            ['Xu hướng electron & Oxide', 'Nhường electron $\\to$ cation $M^{n+}$; tạo oxide base', 'Nhận electron $\\to$ anion $X^{n-}$; tạo oxide acid'],
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh9-1',
        level: 'co_ban',
        title: 'Tính thể tích khí $\\text{H}_2$ (đkc) và khối lượng muối từ phản ứng kim loại – acid',
        problem: 'Hòa tan hoàn toàn $5{,}6\\text{ g}$ bột sắt ($M_{\\text{Fe}} = 56$) trong dung dịch $\\text{HCl}$ dư. Tính thể tích khí $\\text{H}_2$ thu được ở điều kiện chuẩn ($24{,}79\\text{ L/mol}$) và khối lượng muối tạo thành ($M_{\\text{Cl}} = 35{,}5$).',
        steps: [
          {
            title: 'Bước 1: Tính số mol $\\text{Fe}$ và viết phương trình phản ứng cân bằng',
            hint: 'Sắt tác dụng $\\text{HCl}$ chỉ tạo muối sắt(II) $\\text{FeCl}_2$.',
            detail: '$n_{\\text{Fe}} = \\frac{5{,}6}{56} = 0{,}1\\text{ mol}$. Phương trình: $\\text{Fe} + 2\\text{HCl} \\rightarrow \\text{FeCl}_2 + \\text{H}_2\\uparrow$.',
          },
          {
            title: 'Bước 2: Suy ra số mol khí $\\text{H}_2$ và thể tích ở điều kiện chuẩn',
            hint: 'Theo tỉ lệ hệ số $1 : 1$, $n_{\\text{H}_2} = n_{\\text{Fe}}$.',
            detail: '$n_{\\text{H}_2} = 0{,}1\\text{ mol} \\implies V_{\\text{H}_2} = 0{,}1 \\cdot 24{,}79 = 2{,}479\\text{ L}$.',
          },
          {
            title: 'Bước 3: Tính khối lượng muối $\\text{FeCl}_2$',
            hint: 'Tính $M_{\\text{FeCl}_2} = 56 + 2 \\cdot 35{,}5 = 127\\text{ g/mol}$.',
            detail: '$n_{\\text{FeCl}_2} = 0{,}1\\text{ mol} \\implies m_{\\text{FeCl}_2} = 0{,}1 \\cdot 127 = 12{,}7\\text{ g}$.',
          },
        ],
        finalAnswer: '$V_{\\text{H}_2} = 2{,}479\\text{ L}$ (đkc) và $m_{\\text{FeCl}_2} = 12{,}7\\text{ g}$.',
      },
      {
        id: 'ex-hh9-2',
        level: 'van_dung',
        title: 'Xác định độ biến thiên khối lượng thanh kẽm trong dung dịch muối đồng',
        problem: 'Nhúng một thanh kẽm dư vào $200\\text{ mL}$ dung dịch $\\text{CuSO}_4$ $0{,}5\\text{ M}$. Sau khi phản ứng xảy ra hoàn toàn, lấy thanh kẽm ra rửa sạch, sấy khô và cân lại. Hỏi khối lượng thanh kẽm tăng hay giảm bao nhiêu gam? (Cho $\\text{Zn} = 65$, $\\text{Cu} = 64$, toàn bộ $\\text{Cu}$ sinh ra bám hết lên thanh kẽm).',
        steps: [
          {
            title: 'Bước 1: Tính số mol $\\text{CuSO}_4$ đã phản ứng hết',
            hint: 'Đổi $200\\text{ mL} = 0{,}2\\text{ L}$ và áp dụng $n = C_M \\cdot V$.',
            detail: '$n_{\\text{CuSO}_4} = 0{,}5 \\cdot 0{,}2 = 0{,}1\\text{ mol}$. Vì $\\text{Zn}$ dư nên toàn bộ $\\text{CuSO}_4$ phản ứng hết.',
          },
          {
            title: 'Bước 2: Viết phương trình và tính khối lượng $\\text{Zn}$ tan và $\\text{Cu}$ bám',
            hint: '$\\text{Zn} + \\text{CuSO}_4 \\rightarrow \\text{ZnSO}_4 + \\text{Cu}\\downarrow$.',
            detail: '$n_{\\text{Zn tan}} = n_{\\text{Cu bám}} = 0{,}1\\text{ mol}$. Khối lượng $\\text{Zn}$ tan ra: $0{,}1 \\cdot 65 = 6{,}5\\text{ g}$; khối lượng $\\text{Cu}$ bám vào: $0{,}1 \\cdot 64 = 6{,}4\\text{ g}$.',
          },
          {
            title: 'Bước 3: Kết luận tăng hay giảm khối lượng',
            hint: 'So sánh lượng bám vào ($6{,}4\\text{ g}$) với lượng tan ra ($6{,}5\\text{ g}$).',
            detail: 'Vì lượng bám vào nhỏ hơn lượng tan ra nên khối lượng thanh kẽm **giảm** $6{,}5 - 6{,}4 = 0{,}1\\text{ g}$.',
          },
        ],
        finalAnswer: 'Khối lượng thanh kẽm giảm $0{,}1\\text{ g}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh9-1',
        kind: 'single_choice',
        question: 'Kim loại nào sau đây KHÔNG tác dụng với dung dịch $\\text{HCl}$ loãng ở điều kiện thường?',
        options: ['$\\text{Zn}$', '$\\text{Cu}$', '$\\text{Fe}$', '$\\text{Mg}$'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: $\\text{Zn}$ đứng trước $\\text{H}$, phản ứng mạnh tạo $\\text{ZnCl}_2$ và $\\text{H}_2$.',
          'Chính xác! $\\text{Cu}$ đứng sau $\\text{H}$ trong dãy hoạt động hóa học nên không đẩy được $\\text{H}_2$ khỏi dung dịch $\\text{HCl}$ loãng.',
          'Sai: $\\text{Fe}$ đứng trước $\\text{H}$, phản ứng tạo $\\text{FeCl}_2$ và $\\text{H}_2$.',
          'Sai: $\\text{Mg}$ đứng trước $\\text{H}$, phản ứng rất nhanh tạo $\\text{MgCl}_2$ và $\\text{H}_2$.',
        ],
      },
      {
        id: 'cp-hh9-1b',
        kind: 'single_choice',
        question: 'Sự khác biệt chính về thành phần giữa **gang** và **thép** là:',
        options: [
          'Gang chứa hoàn toàn sắt nguyên chất không có carbon',
          'Thép chứa nhiều carbon hơn gang',
          'Gang chứa $2\\%\\text{–}5\\%$ carbon (giòn), còn thép chứa dưới $2\\%$ carbon (dẻo, đàn hồi)',
          'Gang không thể luyện từ quặng sắt trong lò cao',
        ],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Gang là hợp kim sắt – carbon, không phải sắt nguyên chất.',
          'Sai: Ngược lại, hàm lượng carbon trong thép luôn nhỏ hơn $2\\%$, ít hơn gang.',
          'Chính xác! Hàm lượng carbon quyết định tính chất cơ học: gang ($2\\text{–}5\\%\\text{ C}$) giòn, còn thép ($<2\\%\\text{ C}$) dẻo và đàn hồi.',
          'Sai: Gang lỏng chính là sản phẩm trực tiếp của quá trình nhiệt luyện quặng sắt trong lò cao.',
        ],
      },
      {
        id: 'cp-hh9-2',
        kind: 'true_false_4',
        question: 'Xét phản ứng xảy ra khi nhúng đinh sắt sạch vào dung dịch muối đồng: $\\text{Fe} + \\text{CuSO}_4 \\rightarrow \\text{FeSO}_4 + \\text{Cu}$. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Sắt hoạt động hóa học mạnh hơn đồng.',
            isTrue: true,
            explanation: 'Đúng: $\\text{Fe}$ đứng trước $\\text{Cu}$ trong dãy hoạt động hóa học nên đẩy được $\\text{Cu}$ khỏi muối.',
          },
          {
            label: 'b',
            text: 'Trong phản ứng trên, $\\text{Fe}$ là chất khử vì đã nhường $2$ electron.',
            isTrue: true,
            explanation: 'Đúng: $\\text{Fe}^0 \\rightarrow \\text{Fe}^{2+} + 2e$ (số oxi hóa tăng từ $0$ lên $+2$).',
          },
          {
            label: 'c',
            text: 'Ion $\\text{Cu}^{2+}$ đã bị oxi hóa thành kim loại $\\text{Cu}$.',
            isTrue: false,
            explanation: 'Sai: $\\text{Cu}^{2+} + 2e \\rightarrow \\text{Cu}^0$ là chất oxi hóa nên bị **KHỬ**, không phải bị oxi hóa!',
          },
          {
            label: 'd',
            text: 'Khi $0{,}1\\text{ mol}$ $\\text{Fe}$ phản ứng hết, khối lượng đinh sắt tăng thêm $0{,}8\\text{ g}$.',
            isTrue: true,
            explanation: 'Đúng: $\\Delta m_{\\text{tăng}} = 0{,}1 \\cdot (64 - 56) = 0{,}8\\text{ g}$.',
          },
        ],
      },
      {
        id: 'cp-hh9-3',
        kind: 'short_answer',
        question: 'Hòa tan hoàn toàn $6{,}5\\text{ g}$ kẽm ($M_{\\text{Zn}} = 65$) trong dung dịch $\\text{HCl}$ dư. Tính số mol khí $\\text{H}_2$ thu được.',
        acceptedAnswers: ['0.1', '0,1', '0.1 mol', '0,1 mol'],
        unit: 'mol',
        explanation: '$\\text{Zn} + 2\\text{HCl} \\rightarrow \\text{ZnCl}_2 + \\text{H}_2\\uparrow$. Ta có $n_{\\text{H}_2} = n_{\\text{Zn}} = \\frac{6{,}5}{65} = 0{,}1\\text{ mol}$.',
      },
      {
        id: 'cp-hh9-4',
        kind: 'matching',
        question: 'Ghép thí nghiệm hóa học với hiện tượng quan sát chính xác:',
        pairs: [
          { left: 'Cho $\\text{Na}$ vào nước có vài giọt phenolphthalein', right: 'Sủi bọt khí $\\text{H}_2$, dung dịch hóa hồng' },
          { left: 'Cho $\\text{Fe}$ vào dung dịch $\\text{CuSO}_4$ xanh lam', right: 'Màu xanh nhạt dần, có lớp kim loại đỏ bám vào đinh sắt' },
          { left: 'Cho $\\text{Na}$ vào dung dịch $\\text{CuSO}_4$', right: 'Sủi bọt khí không màu và xuất hiện kết tủa xanh lam $\\text{Cu(OH)}_2$' },
          { left: 'Cho $\\text{Cu}$ vào dung dịch $\\text{AgNO}_3$ không màu', right: 'Dung dịch chuyển xanh lam, có tinh thể bạc trắng bám vào dây đồng' },
        ],
        explanation: 'Nhớ phân biệt kim loại kiềm tan trong nước trước khi tác dụng muối, khác hoàn toàn với phản ứng đẩy kim loại từ Mg trở đi.',
      },
    ],
    flashcards: [
      { id: 'fc-hh9-1', front: 'Thứ tự dãy hoạt động hóa học phổ thông?', back: '$\\text{K, Na, Ca, Mg, Al, Zn, Fe, Pb, (H), Cu, Ag, Au}$.', tag: 'Dãy hoạt động' },
      { id: 'fc-hh9-2', front: 'Thể tích $1\\text{ mol}$ khí ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$) theo chương trình GDPT 2018?', back: '$24{,}79\\text{ L/mol}$ (thay cho $22{,}4\\text{ L/mol}$ ở $0^\\circ\\text{C}$ cũ).', tag: 'GDPT 2018' },
      { id: 'fc-hh9-3', front: 'Khử cho – O nhận nghĩa là gì trong phản ứng oxi hóa – khử?', back: 'Chất **khử** nhường (cho) electron (số oxi hóa tăng); chất **oxi hóa** nhận electron (số oxi hóa giảm).', tag: 'Mẹo nhớ' },
      { id: 'fc-hh9-4', front: 'Hiện tượng khi cho mẩu $\\text{Na}$ vào dung dịch $\\text{CuSO}_4$?', back: 'Sủi bọt khí $\\text{H}_2$ và xuất hiện kết tủa xanh lam $\\text{Cu(OH)}_2$ (KHÔNG tạo ra $\\text{Cu}$ kim loại).', tag: 'Bẫy thi' },
    ],
    keyTakeaways: [
      'Dãy hoạt động hóa học cho biết ngay khả năng phản ứng của kim loại với nước, acid loãng và dung dịch muối.',
      'Kim loại kiềm ($\\text{Na, K, Ca}$) phản ứng với nước trước, tạo base kết tủa hydroxide chứ không đẩy kim loại tự do.',
      'Sắt tác dụng $\\text{HCl}$ và $\\text{H}_2\\text{SO}_4$ loãng tạo muối sắt(II) ($\\text{Fe}^{2+}$).',
      'Thể tích mol khí ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$) là $24{,}79\\text{ L/mol}$.',
    ],
    practiceExamTopic: 'Kim loại và Phản ứng oxi hóa khử',
    relatedLabIds: [
      'hoa-12-day-hoat-dong-kim-loai-day-muoi',
      'hoa-8-nong-do-mol-pha-loang-dung-dich',
      'hoa-10-phan-ung-oxi-hoa-khu-thang-bang-electron',
    ],
  },
  {
    id: 'cur-hoahoc-10-cau-tao-nguyen-tu-vsepr',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 10,
    educationLevel: 'THPT',
    chapter: 'Cấu tạo nguyên tử và Liên kết hóa học',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Cấu tạo vỏ nguyên tử, Liên kết hóa học và Hình học phân tử VSEPR',
    subtitle: 'Từ quy tắc Klechkowski điền electron trên orbital s, p, d đến giải mã hình dạng 3D của H₂O, NH₃, CH₄, CO₂ và liên kết hydrogen',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['cấu hình electron', 'orbital', 'liên kết hóa học', 'VSEPR', 'liên kết hydrogen', 'lớp 10'],
    warmup: {
      hookQuestion: 'Phân tử $\\text{CO}_2$ và $\\text{H}_2\\text{O}$ đều gồm $3$ nguyên tử, tại sao $\\text{CO}_2$ thẳng tắp ($180^\\circ$) còn $\\text{H}_2\\text{O}$ lại gấp khúc chữ V ($104{,}5^\\circ$) và làm nên sự sống trên Trái Đất?',
      realWorldContext: 'Chính $2$ cặp electron không liên kết trên nguyên tử oxygen đã đẩy ép hai liên kết $\\text{O-H}$ lại gần nhau thành hình chữ V phân cực mạnh, tạo nên mạng lưới **liên kết hydrogen** giúp nước lỏng ở nhiệt độ thường và nước đá nổi trên mặt hồ!',
      quickTakeaway: 'Cấu hình electron xác định hóa trị và vị trí trong bảng tuần hoàn; mô hình VSEPR dựa trên lực đẩy tối thiểu giữa các miền electron hóa trị để dự đoán chính xác hình học 3D của phân tử.',
    },
    sections: [
      {
        id: 'sec-cau-hinh-electron',
        heading: '1. Thí nghiệm lịch sử, Đồng vị – Nguyên tử khối trung bình và Cấu hình Electron',
        body: 'Ba thí nghiệm kinh điển mở ra thế giới nguyên tử: **J.J. Thomson (1897)** phát hiện electron qua tia âm cực; **R.A. Millikan (1909)** đo điện tích electron ($-1{,}602 \\cdot 10^{-19}\\text{ C}$) bằng thí nghiệm giọt dầu; và **E. Rutherford (1911)** bắn hạt $\\alpha$ qua lá vàng chứng minh nguyên tử có cấu tạo rỗng với hạt nhân dương siêu nhỏ (đường kính nguyên tử lớn gấp $\\sim 10\\,000$ lần hạt nhân).\n\nCác nguyên tử có cùng số proton ($Z$) nhưng khác số neutron ($N$) là **đồng vị** của nhau (VD $^{35}\\text{Cl}$ chiếm $75{,}76\\%$ và $^{37}\\text{Cl}$ chiếm $24{,}24\\%$ cho nguyên tử khối trung bình $\\bar{A} = \\frac{35 \\cdot 75{,}76 + 37 \\cdot 24{,}24}{100} \\approx 35{,}48$). Electron chuyển động trong các **orbital nguyên tử (AO)**: phân lớp $s$ có $1$ AO (tối đa $2e$), $p$ có $3$ AO ($6e$), $d$ có $5$ AO ($10e$), $f$ có $7$ AO ($14e$) tuân theo **nguyên lí Pauli** (tối đa $2e$/AO quay ngược chiều), **nguyên lí vững bền** (Klechkowski: $1s \\to 2s \\to 2p \\to 3s \\to 3p \\to 4s \\to 3d \\to 4p\\dots$) và **quy tắc Hund** (số electron độc thân tối đa trong cùng phân lớp).',
        callouts: [
          {
            kind: 'formula',
            title: 'Liên hệ giữa Cấu hình electron và Bảng tuần hoàn',
            content: '- Số thứ tự ô nguyên tố $= Z$ (số proton $=$ số electron).\n- Số thứ tự chu kì $=$ số lớp electron.\n- Số thứ tự nhóm A $=$ số electron lớp ngoài cùng.\nVí dụ $\\text{Fe}$ ($Z = 26$): $[\\text{Ar}]3d^6 4s^2$ (chu kì 4, nhóm VIIIB).',
            copyableFormula: '1s^2 2s^2 2p^6 3s^2 3p^6 3d^6 4s^2',
          },
          {
            kind: 'trap',
            title: 'Bẫy viết sai cấu hình ion kim loại chuyển tiếp (như $\\text{Fe}^{2+}, \\text{Fe}^{3+}$)',
            content: 'Tuy $4s$ được điền trước $3d$, nhưng khi nguyên tử nhường electron tạo cation, electron LUÔN bị tách ra khỏi **lớp ngoài cùng $4s$ trước**! Do đó từ $\\text{Fe}: [\\text{Ar}]3d^6 4s^2$, mất $2e$ thành $\\text{Fe}^{2+}: [\\text{Ar}]3d^6$ (KHÔNG phải $[\\text{Ar}]3d^4 4s^2$!).',
          },
        ],
        embeddedLabId: 'hoa-10-orbital-s-p-d-nang-luong-bohr',
      },
      {
        id: 'sec-lien-ket-vsepr',
        heading: '2. Phân loại Liên kết hóa học và Mô hình hình học phân tử VSEPR',
        body: 'Dựa vào hiệu độ âm điện $\\Delta\\chi$ giữa hai nguyên tử liên kết: $\\Delta\\chi < 0{,}4$ là cộng hóa trị không phân cực; $0{,}4 \\le \\Delta\\chi < 1{,}7$ là cộng hóa trị có cực; $\\Delta\\chi \\ge 1{,}7$ thường là liên kết ion.\n\nTheo thuyết **VSEPR** (sự đẩy nhau của các cặp electron hóa trị), các cặp electron liên kết ($X$) và cặp electron chưa liên kết ($E$) quanh nguyên tử trung tâm $A$ sắp xếp xa nhau tối đa trong không gian 3D. Lưu ý lực đẩy giảm dần theo thứ tự: **$E\\text{–}E > E\\text{–}X > X\\text{–}X$**, nên có càng nhiều cặp $E$ thì góc liên kết càng bị ép nhỏ lại!',
        comparisonTable: {
          headers: ['Phân tử', 'Công thức VSEPR', 'Kiểu lai hóa nguyên tử trung tâm', 'Hình học phân tử', 'Góc liên kết'],
          rows: [
            ['$\\text{CO}_2$', '$AX_2 E_0$', '$sp$', 'Đường thẳng (không phân cực)', '$180^\\circ$'],
            ['$\\text{CH}_4$', '$AX_4 E_0$', '$sp^3$', 'Tứ diện đều (không phân cực)', '$109{,}5^\\circ$'],
            ['$\\text{NH}_3$', '$AX_3 E_1$', '$sp^3$', 'Chóp tam giác (phân cực)', '$\\approx 107^\\circ$'],
            ['$\\text{H}_2\\text{O}$', '$AX_2 E_2$', '$sp^3$', 'Chữ V / Góc (phân cực mạnh)', '$\\approx 104{,}5^\\circ$'],
          ],
        },
        embeddedLabId: 'hoa-10-vsepr-phan-tu-nuoc-h2o',
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi phân tử với hình học 3D VSEPR và góc liên kết chuẩn',
          pairs: [
            { left: '$\\text{CO}_2$ ($AX_2$)', right: 'Đường thẳng — góc $180^\\circ$' },
            { left: '$\\text{CH}_4$ ($AX_4$)', right: 'Tứ diện đều — góc $109{,}5^\\circ$' },
            { left: '$\\text{NH}_3$ ($AX_3 E_1$)', right: 'Chóp tam giác — góc $\\approx 107^\\circ$' },
            { left: '$\\text{H}_2\\text{O}$ ($AX_2 E_2$)', right: 'Hình chữ V (góc) — góc $\\approx 104{,}5^\\circ$' },
          ],
        },
      },
      {
        id: 'sec-lien-ket-hydrogen',
        heading: '3. Liên kết Hydrogen và Tương tác van der Waals',
        body: 'Liên kết hydrogen là tương tác tĩnh điện yếu hình thành giữa nguyên tử $\\text{H}$ (đang gắn với nguyên tử có độ âm điện rất lớn là **$\\text{F, O, N}$**) với một nguyên tử $\\text{F, O, N}$ còn cặp electron tự do ở phân tử khác (hoặc trong cùng phân tử).\n\nLiên kết hydrogen làm tăng mạnh nhiệt độ sôi và độ tan trong nước (ví dụ $\\text{H}_2\\text{O}$ sôi ở $100^\\circ\\text{C}$ trong khi $\\text{H}_2\\text{S}$ nặng hơn lại chỉ sôi ở $-60^\\circ\\text{C}$; ethanol $\\text{C}_2\\text{H}_5\\text{OH}$ tan vô hạn trong nước).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Liên kết cộng hóa trị vs Liên kết hydrogen',
            content: 'Liên kết cộng hóa trị $\\text{O–H}$ trong phân tử nước giống như "khung thép" giữ nguyên tử dính chặt nhau ($\\sim 460\\text{ kJ/mol}$), còn liên kết hydrogen $\\text{O–H}\\cdots\\text{O}$ giống những "nam châm nhỏ" ($\\sim 20\\text{ kJ/mol}$) kéo các phân tử nước nắm tay nhau, đủ bền để nước không bốc hơi ngay ở nhiệt độ phòng!',
          },
          {
            kind: 'tip',
            title: 'Câu thần chú nhận diện phân tử tạo liên kết hydrogen: "F – O – N"',
            content: 'Chỉ cần kiểm tra phân tử có liên kết trực tiếp **$\\text{H–F}$, $\\text{H–O}$ hoặc $\\text{H–N}$** hay không (như $\\text{HF}, \\text{H}_2\\text{O}, \\text{NH}_3$, alcohol, carboxylic acid). Phân tử như $\\text{CH}_4$ hay $\\text{H}_2\\text{S}$ không có liên kết hydrogen liên phân tử.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh10-1',
        level: 'co_ban',
        title: 'Viết cấu hình electron của nguyên tử và ion chuyển tiếp',
        problem: 'Viết cấu hình electron đầy đủ của nguyên tử $\\text{Cl}$ ($Z = 17$), $\\text{Fe}$ ($Z = 26$) và ion $\\text{Fe}^{2+}$, $\\text{Fe}^{3+}$. Xác định vị trí của $\\text{Cl}$ trong bảng tuần hoàn.',
        steps: [
          {
            title: 'Bước 1: Viết cấu hình electron của $\\text{Cl}$ ($Z = 17$) và suy ra vị trí',
            hint: 'Điền đủ $17$ electron vào các phân lớp $1s, 2s, 2p, 3s, 3p$.',
            detail: '$\\text{Cl}$ ($Z = 17$): $1s^2 2s^2 2p^6 3s^2 3p^5$. Có $3$ lớp electron $\\Rightarrow$ chu kì 3; nguyên tố $p$ có $7$ electron lớp ngoài cùng $\\Rightarrow$ nhóm VIIA (phi kim halogen điển hình).',
          },
          {
            title: 'Bước 2: Điền năng lượng và sắp xếp lại lớp cho $\\text{Fe}$ ($Z = 26$)',
            hint: 'Điền $4s^2$ trước rồi tới $3d^6$, sau đó viết $3d^6$ đứng trước $4s^2$.',
            detail: 'Thứ tự năng lượng: $1s^2 2s^2 2p^6 3s^2 3p^6 4s^2 3d^6$. Sắp theo lớp: $1s^2 2s^2 2p^6 3s^2 3p^6 3d^6 4s^2$ (viết gọn $[\\text{Ar}]3d^6 4s^2$).',
          },
          {
            title: 'Bước 3: Tách electron từ lớp ngoài cùng $4s$ để viết cấu hình $\\text{Fe}^{2+}$ và $\\text{Fe}^{3+}$',
            hint: 'Mất hết $2e$ của $4s^2$ trước, sau đó mới mất tiếp $1e$ ở $3d^6$.',
            detail: '$\\text{Fe}^{2+}$: $[\\text{Ar}]3d^6$; $\\quad \\text{Fe}^{3+}$: $[\\text{Ar}]3d^5$ (phân lớp $3d^5$ bán bão hòa rất bền!).',
          },
        ],
        finalAnswer: '$\\text{Cl}$ ở ô 17, chu kì 3, nhóm VIIA; $\\text{Fe}^{2+}: [\\text{Ar}]3d^6$; $\\text{Fe}^{3+}: [\\text{Ar}]3d^5$.',
      },
      {
        id: 'ex-hh10-2',
        level: 'van_dung',
        title: 'Giải thích góc liên kết $\\text{CH}_4 > \\text{NH}_3 > \\text{H}_2\\text{O}$ bằng VSEPR',
        problem: 'Cả ba phân tử $\\text{CH}_4, \\text{NH}_3, \\text{H}_2\\text{O}$ đều có $4$ miền electron quanh nguyên tử trung tâm ($sp^3$), nhưng góc liên kết lần lượt là $109{,}5^\\circ$, $107^\\circ$ và $104{,}5^\\circ$. Hãy giải thích quy luật này và cho biết phân tử nào không phân cực.',
        steps: [
          {
            title: 'Bước 1: Đếm số cặp liên kết ($X$) và cặp electron tự do ($E$) của từng phân tử',
            hint: '$\\text{C}$ (nhóm IVA) có 4e hóa trị, $\\text{N}$ (VA) có 5e, $\\text{O}$ (VIA) có 6e.',
            detail: '$\\text{CH}_4$: $4X + 0E$ ($AX_4$); $\\text{NH}_3$: $3X + 1E$ ($AX_3 E_1$); $\\text{H}_2\\text{O}$: $2X + 2E$ ($AX_2 E_2$).',
          },
          {
            title: 'Bước 2: So sánh lực đẩy theo thuyết VSEPR',
            hint: 'Cặp electron tự do $E$ chiếm không gian rộng hơn và đẩy mạnh hơn cặp liên kết $X$.',
            detail: 'Vì lực đẩy $E\\text{–}E > E\\text{–}X > X\\text{–}X$, từ $\\text{CH}_4$ ($0E$) sang $\\text{NH}_3$ ($1E$) rồi $\\text{H}_2\\text{O}$ ($2E$), lực nén của các cặp tự do tăng dần làm góc liên kết co từ $109{,}5^\\circ \\to 107^\\circ \\to 104{,}5^\\circ$.',
          },
          {
            title: 'Bước 3: Xác định tính phân cực của phân tử',
            hint: 'Xét sự triệt tiêu vectơ moment lưỡng cực do tính đối xứng.',
            detail: '$\\text{CH}_4$ có hình tứ diện đều hoàn toàn đối xứng nên tổng vectơ lưỡng cực bằng $\\vec{0}$ (không phân cực); còn $\\text{NH}_3$ và $\\text{H}_2\\text{O}$ bất đối xứng nên đều là phân tử phân cực.',
          },
        ],
        finalAnswer: 'Số cặp $E$ tăng ($0 \\to 1 \\to 2$) làm lực đẩy mạnh hơn nên góc liên kết giảm dần; chỉ $\\text{CH}_4$ không phân cực.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh10-1',
        kind: 'single_choice',
        question: 'Cấu hình electron đúng của ion $\\text{Fe}^{3+}$ (biết sắt có $Z = 26$) là:',
        options: ['$[\\text{Ar}]3d^3 4s^2$', '$[\\text{Ar}]3d^6$', '$[\\text{Ar}]3d^5$', '$[\\text{Ar}]3d^6 4s^2$'],
        answerIndex: 2,
        optionExplanations: [
          'Sai: đã nhầm lấy $3e$ từ phân lớp $3d$ thay vì tách lớp ngoài $4s^2$ trước.',
          'Sai: $[\\text{Ar}]3d^6$ là cấu hình của ion $\\text{Fe}^{2+}$ (mới mất $2e$).',
          'Chính xác! $\\text{Fe}$ ($[\\text{Ar}]3d^6 4s^2$) nhường $2e$ ở lớp ngoài $4s^2$ trước và $1e$ ở $3d^6$ để thành $[\\text{Ar}]3d^5$.',
          'Sai: đây là cấu hình nguyên tử trung hòa $\\text{Fe}$, chưa nhường electron.',
        ],
      },
      {
        id: 'cp-hh10-2',
        kind: 'true_false_4',
        question: 'Xét hai phân tử $\\text{CO}_2$ và $\\text{H}_2\\text{O}$. Nhận định tính đúng/sai của các phát biểu sau:',
        statements: [
          {
            label: 'a',
            text: 'Phân tử $\\text{CO}_2$ có cấu trúc đường thẳng với góc liên kết $\\widehat{\\text{OCO}} = 180^\\circ$.',
            isTrue: true,
            explanation: 'Đúng: $\\text{O=C=O}$ thuộc dạng $AX_2 E_0$ (lai hóa $sp$), có hình đường thẳng $180^\\circ$.',
          },
          {
            label: 'b',
            text: 'Vì liên kết $\\text{C=O}$ phân cực nên cả phân tử $\\text{CO}_2$ là phân tử phân cực mạnh.',
            isTrue: false,
            explanation: 'Sai: Hai vectơ lưỡng cực $\\text{C=O}$ ngược chiều bằng nhau triệt tiêu hoàn toàn, nên phân tử $\\text{CO}_2$ KHÔNG phân cực!',
          },
          {
            label: 'c',
            text: 'Nước có nhiệt độ sôi ($100^\\circ\\text{C}$) cao bất thường so với $\\text{H}_2\\text{S}$ ($-60^\\circ\\text{C}$) nhờ liên kết hydrogen liên phân tử.',
            isTrue: true,
            explanation: 'Đúng: Mỗi phân tử $\\text{H}_2\\text{O}$ tạo được tới $4$ liên kết hydrogen bền chặt với các phân tử nước xung quanh.',
          },
          {
            label: 'd',
            text: 'Nguyên tử $\\text{O}$ trong $\\text{H}_2\\text{O}$ còn $2$ cặp electron hóa trị chưa liên kết.',
            isTrue: true,
            explanation: 'Đúng: $\\text{O}$ có $6e$ hóa trị, dùng $2e$ liên kết với $2\\text{H}$ nên còn lại $4e = 2$ cặp electron tự do.',
          },
        ],
      },
      {
        id: 'cp-hh10-3',
        kind: 'short_answer',
        question: 'Nguyên tử nguyên tố $X$ có tổng số hạt electron ở các phân lớp $p$ là $7$. Tìm số hiệu nguyên tử $Z$ của $X$.',
        acceptedAnswers: ['13', 'Z=13', 'Z = 13'],
        explanation: 'Cấu hình electron có tổng $7e$ ở phân lớp $p$: $1s^2 2s^2 2p^6 3s^2 3p^1$ ($2p^6 + 3p^1 = 7e$). Tổng số electron $Z = 2 + 2 + 6 + 2 + 1 = 13$ (nguyên tố $\\text{Al}$).',
      },
      {
        id: 'cp-hh10-4',
        kind: 'matching',
        question: 'Ghép mỗi hợp chất với loại liên kết đặc trưng nhất trong tinh thể / phân tử của nó:',
        pairs: [
          { left: '$\\text{NaCl}$ (muối ăn rắn)', right: 'Liên kết ion (tĩnh điện giữa $\\text{Na}^+$ và $\\text{Cl}^-$)' },
          { left: '$\\text{Cl}_2$ (khí chlorine)', right: 'Liên kết cộng hóa trị không phân cực' },
          { left: '$\\text{HCl}$ (khí hydrogen chloride)', right: 'Liên kết cộng hóa trị có cực' },
          { left: 'Giữa các phân tử $\\text{HF}$ hoặc $\\text{H}_2\\text{O}$', right: 'Liên kết hydrogen liên phân tử' },
        ],
        explanation: 'Phân biệt rõ liên kết nội phân tử (ion, cộng hóa trị) với tương tác liên phân tử (hydrogen, van der Waals).',
      },
    ],
    flashcards: [
      { id: 'fc-hh10-1', front: 'Số orbital và số electron tối đa của các phân lớp $s, p, d, f$?', back: '$s$: 1 AO ($2e$); $p$: 3 AO ($6e$); $d$: 5 AO ($10e$); $f$: 7 AO ($14e$).', tag: 'Orbital' },
      { id: 'fc-hh10-2', front: 'Thứ tự lực đẩy giữa các cặp electron trong thuyết VSEPR?', back: 'Cặp tự do – tự do ($E\\text{–}E$) $>$ Cặp tự do – liên kết ($E\\text{–}X$) $>$ Cặp liên kết – liên kết ($X\\text{–}X$).', tag: 'VSEPR' },
      { id: 'fc-hh10-3', front: 'Điều kiện để một phân tử có thể tạo liên kết hydrogen?', back: 'Có nguyên tử $\\text{H}$ liên kết trực tiếp với nguyên tử độ âm điện rất lớn ($\\text{F, O, N}$) và nguyên tử $\\text{F, O, N}$ khác còn cặp electron tự do.', tag: 'Hydrogen' },
      { id: 'fc-hh10-4', front: 'Tại sao $\\text{CO}_2$ và $\\text{CH}_4$ có liên kết phân cực nhưng cả phân tử lại không phân cực?', back: 'Do hình học đối xứng hoàn hảo (đường thẳng $180^\\circ$ và tứ diện đều) làm tổng các vectơ moment lưỡng cực triệt tiêu bằng $\\vec{0}$.', tag: 'Bẫy thi' },
    ],
    keyTakeaways: [
      'Điền electron theo thứ tự mức năng lượng ($4s$ trước $3d$), nhưng khi tạo ion dương phải tách electron từ lớp ngoài cùng ($4s$) trước.',
      'Thuyết VSEPR giải thích trực quan góc liên kết giảm dần từ $\\text{CH}_4$ ($109{,}5^\\circ$) $\\to$ $\\text{NH}_3$ ($107^\\circ$) $\\to$ $\\text{H}_2\\text{O}$ ($104{,}5^\\circ$).',
      'Tính phân cực của cả phân tử phụ thuộc đồng thời vào độ phân cực liên kết và tính đối xứng hình học 3D.',
      'Liên kết hydrogen liên phân tử là nguyên nhân chính khiến $\\text{H}_2\\text{O}, \\text{NH}_3, \\text{HF}$ và alcohol có nhiệt độ sôi cao bất thường.',
    ],
    practiceExamTopic: 'Cấu tạo nguyên tử và Liên kết hóa học VSEPR',
    relatedLabIds: [
      'hoa-10-orbital-s-p-d-nang-luong-bohr',
      'hoa-10-vsepr-phan-tu-nuoc-h2o',
      'hoa-10-vsepr-tu-dien-methane-ch4',
      'hoa-10-vsepr-duong-thang-co2-lai-hoa-sp',
      'hoa-10-lien-ket-hydrogen-nhiet-do-soi-nuoc',
    ],
  },
  {
    id: 'cur-hoahoc-11-toc-do-can-bang-le-chatelier',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 11,
    educationLevel: 'THPT',
    chapter: 'Cân bằng hóa học và Tốc độ phản ứng',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Tốc độ phản ứng, Hằng số cân bằng Kc và Nguyên lí Le Chatelier',
    subtitle: 'Hiểu sâu bản chất cân bằng động, tính nhanh hằng số cân bằng Kc và điều khiển hiệu suất tổng hợp ammonia Haber–Bosch',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['tốc độ phản ứng', 'cân bằng hóa học', 'hằng số Kc', 'Le Chatelier', 'Haber-Bosch', 'lớp 11'],
    warmup: {
      hookQuestion: 'Quy trình tổng hợp phân đạm ammonia $\\text{N}_2 + 3\\text{H}_2 \\rightleftharpoons 2\\text{NH}_3$ là phản ứng tỏa nhiệt — tại sao các nhà máy không chạy ở nhiệt độ thấp để thuận lợi cho cân bằng mà vẫn giữ ở $450^\\circ\\text{C}$?',
      realWorldContext: 'Nhiệt độ thấp tuy đẩy cân bằng sang chiều thuận nhưng tốc độ phản ứng chậm tới mức chờ cả năm cũng không thu được sản phẩm! Thiết kế công nghiệp luôn là bài toán tối ưu giữa **Động học (tốc độ)** và **Nhiệt động học (cân bằng Le Chatelier)**.',
      quickTakeaway: 'Ở trạng thái cân bằng động, $v_{\\text{thuận}} = v_{\\text{nghịch}} \\neq 0$; hằng số $K_C$ CHỈ phụ thuộc vào nhiệt độ; còn chất xúc tác KHÔNG làm chuyển dịch cân bằng.',
    },
    sections: [
      {
        id: 'sec-toc-do-xuc-tac',
        heading: '1. Tốc độ phản ứng và 5 yếu tố ảnh hưởng (Năng lượng hoạt hóa)',
        body: 'Để hai phân tử phản ứng được với nhau, chúng phải va chạm hiệu quả với năng lượng vượt qua ngưỡng **năng lượng hoạt hóa $E_a$**. Có $5$ yếu tố làm thay đổi tốc độ phản ứng: nồng độ, áp suất (với chất khí), nhiệt độ (quy tắc Van\'t Hoff: tăng $10^\\circ\\text{C}$ tốc độ tăng $\\gamma$ lần), diện tích bề mặt tiếp xúc (chất rắn) và **chất xúc tác** (tạo con đường phản ứng mới có $E_a$ thấp hơn nên tăng mạnh tốc độ mà không bị tiêu hao).',
        callouts: [
          {
            kind: 'formula',
            title: 'Quy tắc Van\'t Hoff và Hằng số cân bằng $K_C$',
            content: 'Quy tắc nhiệt độ Van\'t Hoff: $$\\frac{v_{T_2}}{v_{T_1}} = \\gamma^{\\frac{T_2 - T_1}{10}}$$ Với phản ứng thuận nghịch $a\\text{A} + b\\text{B} \\rightleftharpoons c\\text{C} + d\\text{D}$: $$K_C = \\frac{[\\text{C}]^c [\\text{D}]^d}{[\\text{A}]^a [\\text{B}]^b}$$ (KHÔNG đưa nồng độ chất rắn nguyên chất vào biểu thức $K_C$!).',
            copyableFormula: 'K_C = \\frac{[\\text{C}]^c [\\text{D}]^d}{[\\text{A}]^a [\\text{B}]^b}',
          },
          {
            kind: 'trap',
            title: 'Bẫy chất rắn và chất xúc tác trong bài toán cân bằng hóa học',
            content: '1) Nồng độ chất rắn xem như hằng số nên KHÔNG xuất hiện trong $K_C$ và thêm/bớt chất rắn không làm chuyển dịch cân bằng.\n2) $K_C$ **CHỈ phụ thuộc vào bản chất phản ứng và nhiệt độ $T$**, KHÔNG đổi khi thay đổi nồng độ hay áp suất!\n3) **Chất xúc tác** làm tăng tốc độ chiều thuận và chiều nghịch như nhau nên KHÔNG làm chuyển dịch cân bằng, chỉ rút ngắn thời gian đạt cân bằng.',
          },
        ],
      },
      {
        id: 'sec-nguyen-li-le-chatelier',
        heading: '2. Nguyên lí chuyển dịch cân bằng Le Chatelier',
        body: 'Khi một hệ đang ở trạng thái cân bằng chịu tác động từ bên ngoài (thay đổi nồng độ, nhiệt độ hoặc áp suất), cân bằng sẽ tự động chuyển dịch theo chiều **chống lại** tác động đó để thiết lập trạng thái cân bằng mới.',
        comparisonTable: {
          headers: ['Tác động bên ngoài vào hệ cân bằng', 'Chiều chuyển dịch cân bằng (Le Chatelier)', 'Hằng số $K_C$ có đổi không?'],
          rows: [
            ['Tăng nồng độ chất tham gia (hoặc rút bớt sản phẩm)', 'Chiều thuận (làm giảm chất vừa thêm)', 'Không đổi'],
            ['Tăng áp suất chung của hệ khí', 'Chiều giảm tổng số mol khí ($\\sum n_{\\text{khí}}$ nhỏ hơn)', 'Không đổi'],
            ['Tăng nhiệt độ ($T$ tăng)', 'Chiều **thu nhiệt** ($\\Delta_r H > 0$)', '**CÓ thay đổi**'],
            ['Giảm nhiệt độ ($T$ giảm)', 'Chiều **tỏa nhiệt** ($\\Delta_r H < 0$)', '**CÓ thay đổi**'],
            ['Thêm chất xúc tác', '**Không chuyển dịch** (đạt cân bằng nhanh hơn)', 'Không đổi'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Trực giác "phản ứng chống đối" của Le Chatelier',
            content: 'Hãy coi hệ cân bằng như một người bướng bỉnh: bạn "đổ thêm" chất vào bên trái, hệ lập tức chuyển bớt sang phải; bạn "nén chật" bình lại (tăng áp suất), hệ chọn phía có ít phân tử khí hơn cho đỡ chật; bạn "đun nóng" lên, hệ chạy theo chiều hấp thụ nhiệt ($\\Delta H > 0$) để tự làm mát!',
          },
        ],
        embeddedLabId: 'hoa-11-le-chatelier-chuyen-dich-can-bang',
      },
      {
        id: 'sec-haber-bosch',
        heading: '3. Ứng dụng công nghiệp: Quy trình Haber–Bosch tổng hợp Ammonia',
        body: 'Phản ứng tổng hợp ammonia $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$ ($\\Delta_r H^\\circ_{298} = -91{,}8\\text{ kJ} < 0$) giảm từ $4\\text{ mol}$ khí xuống $2\\text{ mol}$ khí và tỏa nhiệt. Công nghiệp chọn áp suất cao ($150\\text{–}200\\text{ bar}$), nhiệt độ trung bình tối ưu ($400\\text{–}450^\\circ\\text{C}$), xúc tác sắt hoạt hóa và liên tục hóa lỏng tách $\\text{NH}_3$ ra khỏi hỗn hợp để kéo cân bằng sang chiều thuận.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo giải nhanh bài tập tính $K_C$ bằng bảng 3 dòng "Ban đầu – Phản ứng – Cân bằng"',
            content: 'Luôn lập bảng 3 dòng theo nồng độ mol (M): Dòng 1 ghi nồng độ ban đầu; Dòng 2 đặt lượng phản ứng tỉ lệ đúng hệ số phương trình ($x, 2x, 3x$); Dòng 3 lấy (Ban đầu $-$ Phản ứng) cho chất tham gia và (Ban đầu $+$ Tạo thành) cho sản phẩm rồi thế thẳng vào $K_C$!',
          },
        ],
        embeddedLabId: 'hoa-11-haber-bosch-tong-hop-ammonia',
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phương trình tổng hợp Ammonia (Haber–Bosch)',
          reactants: ['N2', 'H2'],
          products: ['NH3'],
          solution: [1, 3, 2],
          explanation: '1 phân tử N₂ phản ứng với 3 phân tử H₂ tạo 2 phân tử NH₃ (tổng 4 mol khí phản ứng giảm còn 2 mol khí sản phẩm).',
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh11-cb-1',
        level: 'co_ban',
        title: 'Tính hằng số cân bằng $K_C$ bằng bảng 3 dòng nồng độ',
        problem: 'Cho phản ứng thuận nghịch $\\text{H}_2(g) + \\text{I}_2(g) \\rightleftharpoons 2\\text{HI}(g)$ trong bình kín ở nhiệt độ $T$. Nồng độ ban đầu $[\\text{H}_2]_0 = 0{,}5\\text{ M}$, $[\\text{I}_2]_0 = 0{,}5\\text{ M}$ (chưa có $\\text{HI}$). Khi hệ đạt cân bằng, đo được $[\\text{HI}] = 0{,}8\\text{ M}$. Tính hằng số cân bằng $K_C$ ở nhiệt độ $T$.',
        steps: [
          {
            title: 'Bước 1: Tìm nồng độ các chất đã phản ứng theo hệ số phương trình',
            hint: 'Tạo thành $0{,}8\\text{ M}$ $\\text{HI}$ ứng với hệ số $2$, nên lượng $\\text{H}_2$ và $\\text{I}_2$ phản ứng bằng một nửa.',
            detail: 'Theo phương trình $1 : 1 : 2$, để sinh ra $2x = 0{,}8\\text{ M}$ $\\text{HI}$ thì lượng $\\text{H}_2$ và $\\text{I}_2$ đã phản ứng là $x = 0{,}4\\text{ M}$.',
          },
          {
            title: 'Bước 2: Tính nồng độ các chất ở trạng thái cân bằng',
            hint: 'Lấy nồng độ ban đầu trừ lượng đã phản ứng.',
            detail: '$[\\text{H}_2]_{\\text{cb}} = 0{,}5 - 0{,}4 = 0{,}1\\text{ M}$; $[\\text{I}_2]_{\\text{cb}} = 0{,}5 - 0{,}4 = 0{,}1\\text{ M}$; $[\\text{HI}]_{\\text{cb}} = 0{,}8\\text{ M}$.',
          },
          {
            title: 'Bước 3: Thế vào biểu thức hằng số cân bằng $K_C$',
            hint: 'Chú ý số mũ $2$ của $[\\text{HI}]^2$ tương ứng với hệ số $2$.',
            detail: '$K_C = \\frac{[\\text{HI}]^2}{[\\text{H}_2][\\text{I}_2]} = \\frac{0{,}8^2}{0{,}1 \\cdot 0{,}1} = \\frac{0{,}64}{0{,}01} = 64$.',
          },
        ],
        finalAnswer: '$K_C = 64$.',
      },
      {
        id: 'ex-hh11-cb-2',
        level: 'van_dung',
        title: 'Phân tích đồng thời các tác động lên cân bằng Haber–Bosch',
        problem: 'Xét cân bằng $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$ có $\\Delta_r H^\\circ_{298} = -91{,}8\\text{ kJ}$. Xác định chiều chuyển dịch cân bằng khi: (1) Tăng áp suất chung của hệ; (2) Tăng nhiệt độ; (3) Thêm bột sắt làm xúc tác.',
        steps: [
          {
            title: 'Bước 1: Phân tích tác động tăng áp suất (1)',
            hint: 'Đếm tổng hệ số mol khí hai vế: vế trái $1 + 3 = 4$, vế phải $= 2$.',
            detail: 'Tăng áp suất làm cân bằng chuyển dịch theo chiều giảm tổng số mol khí ($4 \\to 2$), tức là **chiều thuận** (tăng hiệu suất tạo $\\text{NH}_3$).',
          },
          {
            title: 'Bước 2: Phân tích tác động tăng nhiệt độ (2)',
            hint: '$\\Delta_r H < 0$ nghĩa là chiều thuận tỏa nhiệt, chiều nghịch thu nhiệt.',
            detail: 'Tăng nhiệt độ làm cân bằng chuyển dịch theo chiều thu nhiệt, tức là **chiều nghịch** (giảm lượng $\\text{NH}_3$, làm giảm $K_C$).',
          },
          {
            title: 'Bước 3: Phân tích tác động thêm xúc tác (3)',
            hint: 'Xúc tác tác động như thế nào lên tốc độ hai chiều?',
            detail: 'Thêm bột sắt làm giảm năng lượng hoạt hóa cho cả hai chiều như nhau nên **không làm chuyển dịch cân bằng**, chỉ giúp hệ nhanh đạt cân bằng hơn.',
          },
        ],
        finalAnswer: '(1) Chiều thuận; (2) Chiều nghịch; (3) Không chuyển dịch cân bằng.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh11-cb-1',
        kind: 'single_choice',
        question: 'Đối với phản ứng thuận nghịch ở trạng thái cân bằng, yếu tố nào sau đây làm thay đổi giá trị của hằng số cân bằng $K_C$?',
        options: ['Thêm chất xúc tác thích hợp', 'Thay đổi nhiệt độ của hệ', 'Tăng áp suất chung của hệ', 'Tăng nồng độ chất tham gia'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: chất xúc tác không làm chuyển dịch cân bằng và không đổi $K_C$.',
          'Chính xác! Hằng số cân bằng $K_C$ chỉ phụ thuộc vào bản chất phản ứng và **nhiệt độ**.',
          'Sai: áp suất có thể làm chuyển dịch cân bằng nhưng tỉ số $K_C$ ở nhiệt độ không đổi vẫn giữ nguyên.',
          'Sai: thêm nồng độ chất tham gia làm hệ tự điều chỉnh sản phẩm tăng theo để giữ $K_C$ không đổi.',
        ],
      },
      {
        id: 'cp-hh11-cb-2',
        kind: 'true_false_4',
        question: 'Xét cân bằng $\\text{CaCO}_3(s) \\rightleftharpoons \\text{CaO}(s) + \\text{CO}_2(g)$ với $\\Delta_r H^\\circ_{298} = +179{,}2\\text{ kJ}$. Xét 4 nhận định sau:',
        statements: [
          {
            label: 'a',
            text: 'Phản ứng thuận là phản ứng thu nhiệt.',
            isTrue: true,
            explanation: 'Đúng: $\\Delta_r H^\\circ_{298} > 0$ biểu thị phản ứng thuận hấp thụ nhiệt.',
          },
          {
            label: 'b',
            text: 'Biểu thức hằng số cân bằng của phản ứng chỉ là $K_C = [\\text{CO}_2]$.',
            isTrue: true,
            explanation: 'Đúng: $\\text{CaCO}_3(s)$ và $\\text{CaO}(s)$ đều là chất rắn nguyên chất nên không có mặt trong $K_C$.',
          },
          {
            label: 'c',
            text: 'Nghiền nhỏ và cho thêm thật nhiều đá vôi $\\text{CaCO}_3(s)$ sẽ làm cân bằng chuyển dịch sang chiều thuận.',
            isTrue: false,
            explanation: 'Sai: Thêm chất rắn nguyên chất không thay đổi nồng độ chất khí nên KHÔNG làm chuyển dịch cân bằng (nghiền nhỏ chỉ tăng tốc độ phản ứng).',
          },
          {
            label: 'd',
            text: 'Tăng nhiệt độ lò nung vôi sẽ làm cân bằng chuyển dịch theo chiều thuận tạo thêm $\\text{CaO}$.',
            isTrue: true,
            explanation: 'Đúng: Tăng nhiệt độ thúc đẩy chiều thu nhiệt (chiều thuận).',
          },
        ],
      },
      {
        id: 'cp-hh11-cb-3',
        kind: 'short_answer',
        question: 'Một phản ứng có hệ số nhiệt độ Van\'t Hoff $\\gamma = 2$. Khi tăng nhiệt độ từ $20^\\circ\\text{C}$ lên $50^\\circ\\text{C}$, tốc độ phản ứng tăng lên bao nhiêu lần?',
        acceptedAnswers: ['8', '8 lần'],
        unit: 'lần',
        explanation: 'Tăng thêm $\\Delta T = 50 - 20 = 30^\\circ\\text{C}$ (tức 3 khoảng $10^\\circ\\text{C}$), nên tốc độ tăng $\\gamma^3 = 2^3 = 8$ lần.',
      },
      {
        id: 'cp-hh11-cb-4',
        kind: 'matching',
        question: 'Ghép mỗi phản ứng thuận nghịch khi TĂNG ÁP SUẤT với chiều chuyển dịch cân bằng:',
        pairs: [
          { left: '$\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$', right: 'Chuyển dịch chiều thuận ($4 \\to 2$ mol khí)' },
          { left: '$2\\text{NO}_2(g) \\rightleftharpoons \\text{N}_2\\text{O}_4(g)$', right: 'Chuyển dịch chiều thuận ($2 \\to 1$ mol khí)' },
          { left: '$\\text{H}_2(g) + \\text{I}_2(g) \\rightleftharpoons 2\\text{HI}(g)$', right: 'Không chuyển dịch ($2 = 2$ mol khí)' },
          { left: '$\\text{CaCO}_3(s) \\rightleftharpoons \\text{CaO}(s) + \\text{CO}_2(g)$', right: 'Chuyển dịch chiều nghịch ($0 \\leftarrow 1$ mol khí)' },
        ],
        explanation: 'Áp suất chỉ làm chuyển dịch cân bằng khi tổng số mol chất KHÍ ở hai vế khác nhau.',
      },
    ],
    flashcards: [
      { id: 'fc-hh11-cb-1', front: 'Tại trạng thái cân bằng hóa học, phản ứng có dừng lại không?', back: 'KHÔNG! Đây là cân bằng động: tốc độ phản ứng thuận bằng tốc độ phản ứng nghịch ($v_t = v_n \\neq 0$).', tag: 'Bản chất' },
      { id: 'fc-hh11-cb-2', front: 'Chất xúc tác ảnh hưởng thế nào đến năng lượng hoạt hóa $E_a$ và vị trí cân bằng?', back: 'Giảm năng lượng hoạt hóa $E_a$, tăng tốc độ cả hai chiều như nhau, KHÔNG làm chuyển dịch cân bằng.', tag: 'Xúc tác' },
      { id: 'fc-hh11-cb-3', front: 'Khi nào thay đổi áp suất KHÔNG làm chuyển dịch cân bằng?', back: 'Khi phản ứng không có chất khí, hoặc tổng số mol chất khí ở hai vế bằng nhau (ví dụ $\\text{H}_2 + \\text{I}_2 \\rightleftharpoons 2\\text{HI}$).', tag: 'Le Chatelier' },
      { id: 'fc-hh11-cb-4', front: 'Công thức quy tắc nhiệt độ Van\'t Hoff?', back: '$\\frac{v_{T_2}}{v_{T_1}} = \\gamma^{(T_2 - T_1)/10}$ với $\\gamma$ là hệ số nhiệt độ (thường $2 \\le \\gamma \\le 4$).', tag: 'Động học' },
    ],
    keyTakeaways: [
      'Cân bằng hóa học là cân bằng động với $v_{\\text{thuận}} = v_{\\text{nghịch}}$ và nồng độ các chất không đổi theo thời gian.',
      'Hằng số $K_C$ không chứa chất rắn nguyên chất và chỉ thay đổi khi nhiệt độ thay đổi.',
      'Theo nguyên lí Le Chatelier, hệ luôn phản ứng ngược lại tác động thay đổi nồng độ, áp suất, nhiệt độ.',
      'Chất xúc tác rút ngắn thời gian đạt cân bằng bằng cách hạ thấp năng lượng hoạt hóa $E_a$ nhưng không làm dịch chuyển cân bằng.',
    ],
    practiceExamTopic: 'Tốc độ phản ứng và Cân bằng hóa học',
    relatedLabIds: [
      'hoa-10-toc-do-phan-ung-tac-dung-khoi-luong',
      'hoa-10-nang-luong-hoat-hoa-chat-xuc-tac',
      'hoa-11-can-bang-hoa-hoc-hang-so-kc',
      'hoa-11-le-chatelier-chuyen-dich-can-bang',
      'hoa-11-haber-bosch-tong-hop-ammonia',
    ],
  },
  {
    id: 'cur-hoahoc-11-can-bang-ph-chuan-do',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 11,
    educationLevel: 'THPT',
    chapter: 'Cân bằng trong dung dịch nước',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Thuyết Brønsted–Lowry, Thang đo pH và Chuẩn độ Acid–Base',
    subtitle: 'Làm chủ bản chất cho–nhận proton H⁺, tính nhanh pH dung dịch acid/base/pha loãng và thực hành đường cong chuẩn độ chuẩn GDPT 2018',
    level: 'luyen_thi',
    estimatedMinutes: 21,
    tags: ['pH', 'Brønsted-Lowry', 'chuẩn độ acid-base', 'điện li', 'thủy phân muối', 'lớp 11'],
    warmup: {
      hookQuestion: 'Tại sao máu người phải giữ pH ổn định cực nghiêm ngặt trong khoảng $7{,}35\\text{–}7{,}45$, chỉ lệch $0{,}4$ đơn vị pH đã nguy hiểm tính mạng?',
      realWorldContext: 'Vì thang đo pH là **thang logarit cơ số 10**: chỉ giảm $1$ đơn vị pH nghĩa là nồng độ ion $\\text{H}^+$ đã tăng gấp **$10$ lần**! Từ kiểm tra độ chua đất nông nghiệp, chất lượng nước nuôi trồng thủy sản đến định lượng nồng độ hóa chất trong phòng thí nghiệm đều dùng chuẩn độ acid–base.',
      quickTakeaway: 'Acid cho proton $\\text{H}^+$, base nhận $\\text{H}^+$; ở $25^\\circ\\text{C}$ luôn có $[\\text{H}^+][\\text{OH}^-] = 10^{-14}$ và $\\text{pH} + \\text{pOH} = 14$; tại điểm tương đương chuẩn độ $n_{\\text{H}^+} = n_{\\text{OH}^-}$.',
    },
    sections: [
      {
        id: 'sec-bronsted-lowry-ph',
        heading: '1. Thuyết Acid–Base Brønsted–Lowry và Thang đo $\\text{pH}$',
        body: 'Theo thuyết **Brønsted–Lowry**, **acid** là chất (phân tử hoặc ion) cho proton $\\text{H}^+$, còn **base** là chất nhận proton $\\text{H}^+$. Nhờ định nghĩa tổng quát này, ta giải thích dễ dàng tính base của $\\text{NH}_3, \\text{CO}_3^{2-}$, tính acid của $\\text{NH}_4^+, \\text{Al}^{3+}$ và tính lưỡng tính của $\\text{HCO}_3^-, \\text{H}_2\\text{O}$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Tích số ion của nước và Công thức tính $\\text{pH}$ ở $25^\\circ\\text{C}$',
            content: '$$K_w = [\\text{H}^+][\\text{OH}^-] = 10^{-14} \\implies \\text{pH} + \\text{pOH} = 14$$ $$\\text{pH} = -\\log[\\text{H}^+], \\qquad \\text{pOH} = -\\log[\\text{OH}^-]$$ Môi trường acid: $\\text{pH} < 7$; trung tính: $\\text{pH} = 7$; base (kiềm): $\\text{pH} > 7$.',
            copyableFormula: '\\text{pH} = -\\log[\\text{H}^+], \\quad \\text{pH} + \\text{pOH} = 14',
          },
          {
            kind: 'trap',
            title: 'Bẫy quên nhân hệ số nấc điện li của $\\text{H}_2\\text{SO}_4$ và $\\text{Ba(OH)}_2$',
            content: 'Với dung dịch $\\text{Ba(OH)}_2$ $0{,}005\\text{ M}$, mỗi phân tử điện li ra **$2$ ion $\\text{OH}^-$** nên $[\\text{OH}^-] = 2 \\cdot 0{,}005 = 0{,}01 = 10^{-2}\\text{ M} \\implies \\text{pOH} = 2 \\implies \\text{pH} = 12$ (KHÔNG lấy thẳng $-\\log(0{,}005)$!). Tương tự với $\\text{H}_2\\text{SO}_4$ loãng có $2\\text{H}^+$.',
          },
        ],
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phương trình trung hòa giữa sulfuric acid và sodium hydroxide',
          reactants: ['H2SO4', 'NaOH'],
          products: ['Na2SO4', 'H2O'],
          solution: [1, 2, 1, 2],
          explanation: '1 phân tử H₂SO₄ cung cấp 2 ion H⁺ nên cần đúng 2 phân tử NaOH (2 ion OH⁻) để tạo 1 Na₂SO₄ và 2 H₂O.',
        },
      },
      {
        id: 'sec-chuan-do-acid-base',
        heading: '2. Phương pháp Chuẩn độ Acid–Base và Chọn chất chỉ thị màu',
        body: 'Chuẩn độ là kỹ thuật nhỏ từ từ dung dịch đã biết chính xác nồng độ (dung dịch chuẩn trên **burette**) vào thể tích xác định dung dịch cần định lượng (trong **bình tam giác**) cho đến **điểm tương đương** — nơi lượng $\\text{H}^+$ và $\\text{OH}^-$ vừa đủ trung hòa nhau. Quan sát sự đổi màu đột ngột của chất chỉ thị (như phenolphthalein từ không màu sang hồng nhạt bền trong 30 giây) để dừng chuẩn độ.',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức chuẩn độ nhanh tại điểm tương đương',
            content: 'Đối với acid mạnh đơn chức ($\\text{HCl}$) chuẩn độ bằng base mạnh đơn chức ($\\text{NaOH}$): $$C_{\\text{acid}} \\cdot V_{\\text{acid}} = C_{\\text{base}} \\cdot V_{\\text{base}}$$',
            copyableFormula: 'C_{\\text{acid}} \\cdot V_{\\text{acid}} = C_{\\text{base}} \\cdot V_{\\text{base}}',
          },
          {
            kind: 'intuition',
            title: 'Tại sao đường cong chuẩn độ có "bước nhảy pH" thẳng đứng?',
            content: 'Ngay sát điểm tương đương, chỉ cần thêm $1$ giọt dung dịch $\\text{NaOH}$ ($\\approx 0{,}05\\text{ mL}$), nồng độ $\\text{H}^+$ tụt giảm hàng triệu lần rồi chuyển sang dư $\\text{OH}^-$, làm $\\text{pH}$ nhảy vọt từ $4$ lên $10$ ngay lập tức, khiến chỉ thị đổi màu cực kỳ sắc nét!',
          },
        ],
        embeddedLabId: 'hoa-11-chuan-do-axit-manh-bazo-manh',
      },
      {
        id: 'sec-thuy-phan-muoi',
        heading: '3. Môi trường dung dịch muối và Ảnh hưởng đến điểm tương đương',
        body: 'Khi chuẩn độ **acid yếu** ($\\text{CH}_3\\text{COOH}$) bằng **base mạnh** ($\\text{NaOH}$), sản phẩm tại điểm tương đương là muối $\\text{CH}_3\\text{COONa}$. Ion $\\text{CH}_3\\text{COO}^-$ bị thủy phân nhận $\\text{H}^+$ từ nước tạo $\\text{OH}^-$, khiến điểm tương đương có **$\\text{pH} > 7$** (khoảng $8{,}7$), nên ta chọn chỉ thị **phenolphthalein** (đổi màu ở vùng $8{,}2\\text{–}10$).',
        comparisonTable: {
          headers: ['Loại muối hòa tan trong nước', 'Ví dụ điển hình', 'Ion bị thủy phân', 'Môi trường ($\\text{pH}$ ở $25^\\circ\\text{C}$)'],
          rows: [
            ['Gốc acid mạnh + Base mạnh', '$\\text{NaCl}, \\text{KNO}_3$', 'Không bị thủy phân', 'Trung tính ($\\text{pH} = 7$)'],
            ['Gốc acid yếu + Base mạnh', '$\\text{Na}_2\\text{CO}_3, \\text{CH}_3\\text{COONa}$', 'Anion gốc acid yếu nhận $\\text{H}^+$', 'Base ($\\text{pH} > 7$)'],
            ['Gốc acid mạnh + Base yếu', '$\\text{NH}_4\\text{Cl}, \\text{FeCl}_3, \\text{Al}_2(\\text{SO}_4)_3$', 'Cation kim loại/ammonium cho $\\text{H}^+$', 'Acid ($\\text{pH} < 7$)'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo pha loãng dung dịch acid mạnh / base mạnh cực nhanh',
            content: 'Pha loãng dung dịch acid mạnh gấp **$10$ lần** thể tích thì $\\text{pH}$ **tăng thêm $1$ đơn vị** (nhưng không bao giờ vượt quá $7$!). Pha loãng dung dịch base mạnh gấp **$10$ lần** thể tích thì $\\text{pH}$ **giảm đi $1$ đơn vị** (nhưng không bao giờ xuống dưới $7$!).',
          },
        ],
        embeddedLabId: 'hoa-11-chuan-do-axit-yeu-ch3cooh-naoh',
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh11-ph-1',
        level: 'co_ban',
        title: 'Tính pH của dung dịch acid mạnh và base mạnh hai nấc',
        problem: 'Tính $\\text{pH}$ ở $25^\\circ\\text{C}$ của hai dung dịch sau:\na) Dung dịch $\\text{HCl}$ $0{,}01\\text{ M}$.\nb) Dung dịch $\\text{Ba(OH)}_2$ $0{,}005\\text{ M}$.',
        steps: [
          {
            title: 'Bước 1: Tính $\\text{pH}$ dung dịch $\\text{HCl}$ $0{,}01\\text{ M}$',
            hint: '$\\text{HCl}$ là chất điện li mạnh một nấc: $\\text{HCl} \\rightarrow \\text{H}^+ + \\text{Cl}^-$.',
            detail: '$[\\text{H}^+] = 0{,}01 = 10^{-2}\\text{ M} \\implies \\text{pH} = -\\log(10^{-2}) = 2$.',
          },
          {
            title: 'Bước 2: Tính $[\\text{OH}^-]$ của dung dịch $\\text{Ba(OH)}_2$ $0{,}005\\text{ M}$',
            hint: 'Nhớ hệ số $2$ trong phương trình điện li $\\text{Ba(OH)}_2 \\rightarrow \\text{Ba}^{2+} + 2\\text{OH}^-$.',
            detail: '$[\\text{OH}^-] = 2 \\cdot 0{,}005 = 0{,}01 = 10^{-2}\\text{ M}$.',
          },
          {
            title: 'Bước 3: Quy đổi từ $\\text{pOH}$ sang $\\text{pH}$',
            hint: 'Dùng $\\text{pOH} = -\\log[\\text{OH}^-]$ và $\\text{pH} = 14 - \\text{pOH}$.',
            detail: '$\\text{pOH} = -\\log(10^{-2}) = 2 \\implies \\text{pH} = 14 - 2 = 12$.',
          },
        ],
        finalAnswer: 'a) $\\text{pH} = 2$; b) $\\text{pH} = 12$.',
      },
      {
        id: 'ex-hh11-ph-2',
        level: 'van_dung',
        title: 'Tính nồng độ từ thí nghiệm chuẩn độ và pH khi dư base',
        problem: 'Chuẩn độ $25{,}0\\text{ mL}$ dung dịch $\\text{HCl}$ chưa biết nồng độ bằng dung dịch chuẩn $\\text{NaOH}$ $0{,}10\\text{ M}$ (chỉ thị phenolphthalein). Tại điểm tương đương đã tiêu tốn hết $20{,}0\\text{ mL}$ $\\text{NaOH}$.\na) Tính nồng độ mol của dung dịch $\\text{HCl}$.\nb) Nếu tiếp tục nhỏ dư thêm $5{,}0\\text{ mL}$ $\\text{NaOH}$ $0{,}10\\text{ M}$ nữa thì $\\text{pH}$ dung dịch thu được bằng bao nhiêu?',
        steps: [
          {
            title: 'Bước 1: Áp dụng công thức điểm tương đương cho câu (a)',
            hint: 'Phản ứng $\\text{HCl} + \\text{NaOH} \\rightarrow \\text{NaCl} + \\text{H}_2\\text{O}$ theo tỉ lệ $1 : 1$.',
            detail: '$C_{\\text{HCl}} \\cdot 25{,}0 = 0{,}10 \\cdot 20{,}0 \\implies C_{\\text{HCl}} = \\frac{2{,}0}{25{,}0} = 0{,}08\\text{ M}$.',
          },
          {
            title: 'Bước 2: Tính số mol $\\text{OH}^-$ dư và tổng thể tích sau khi thêm $5{,}0\\text{ mL}$ $\\text{NaOH}$',
            hint: 'Lượng $\\text{HCl}$ đã bị trung hòa hoàn toàn tại điểm tương đương, nên phần thêm mới là $\\text{OH}^-$ dư.',
            detail: '$n_{\\text{OH}^-\\text{ dư}} = 0{,}005 \\cdot 0{,}10 = 5 \\cdot 10^{-4}\\text{ mol}$. Tổng thể tích $V_{\\text{tổng}} = 25 + 20 + 5 = 50\\text{ mL} = 0{,}05\\text{ L}$.',
          },
          {
            title: 'Bước 3: Tính nồng độ $[\\text{OH}^-]$ dư và suy ra $\\text{pH}$',
            hint: 'Chia $n_{\\text{OH}^-\\text{ dư}}$ cho tổng thể tích $0{,}05\\text{ L}$.',
            detail: '$[\\text{OH}^-] = \\frac{5 \\cdot 10^{-4}}{0{,}05} = 0{,}01 = 10^{-2}\\text{ M} \\implies \\text{pOH} = 2 \\implies \\text{pH} = 14 - 2 = 12$.',
          },
        ],
        finalAnswer: 'a) $C_{\\text{HCl}} = 0{,}08\\text{ M}$; b) $\\text{pH} = 12$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh11-ph-1',
        kind: 'single_choice',
        question: 'Theo thuyết Brønsted–Lowry, dung dịch muối nào sau đây có môi trường base ($\\text{pH} > 7$ ở $25^\\circ\\text{C}$)?',
        options: ['$\\text{NaCl}$', '$\\text{NH}_4\\text{Cl}$', '$\\text{K}_2\\text{SO}_4$', '$\\text{Na}_2\\text{CO}_3$'],
        answerIndex: 3,
        optionExplanations: [
          'Sai: $\\text{NaCl}$ tạo từ base mạnh và acid mạnh nên trung tính ($\\text{pH} = 7$).',
          'Sai: ion $\\text{NH}_4^+$ cho $\\text{H}^+$ vào nước nên tạo môi trường acid ($\\text{pH} < 7$).',
          'Sai: $\\text{K}_2\\text{SO}_4$ trung tính ($\\text{pH} = 7$).',
          'Chính xác! Ion $\\text{CO}_3^{2-}$ (gốc acid yếu) nhận proton $\\text{H}^+$ từ nước: $\\text{CO}_3^{2-} + \\text{H}_2\\text{O} \\rightleftharpoons \\text{HCO}_3^- + \\text{OH}^-$, làm $\\text{pH} > 7$.',
        ],
      },
      {
        id: 'cp-hh11-ph-2',
        kind: 'true_false_4',
        question: 'Xét hai dung dịch cùng nồng độ $0{,}1\\text{ M}$ ở $25^\\circ\\text{C}$: dung dịch $\\text{HCl}$ và dung dịch $\\text{CH}_3\\text{COOH}$. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Dung dịch $\\text{HCl}$ $0{,}1\\text{ M}$ có $\\text{pH} = 1$.',
            isTrue: true,
            explanation: 'Đúng: $\\text{HCl}$ điện li hoàn toàn nên $[\\text{H}^+] = 0{,}1 = 10^{-1}\\text{ M} \\implies \\text{pH} = 1$.',
          },
          {
            label: 'b',
            text: 'Dung dịch $\\text{CH}_3\\text{COOH}$ $0{,}1\\text{ M}$ có $\\text{pH} > 1$.',
            isTrue: true,
            explanation: 'Đúng: $\\text{CH}_3\\text{COOH}$ là acid yếu, chỉ điện li một phần nên $[\\text{H}^+] < 0{,}1\\text{ M} \\implies \\text{pH} > 1$.',
          },
          {
            label: 'c',
            text: 'Để trung hòa hoàn toàn $20\\text{ mL}$ mỗi dung dịch trên bằng $\\text{NaOH}$ $0{,}1\\text{ M}$, lượng $\\text{NaOH}$ cần cho $\\text{HCl}$ lớn hơn lượng $\\text{NaOH}$ cần cho $\\text{CH}_3\\text{COOH}$.',
            isTrue: false,
            explanation: 'Sai: Cả hai đều là acid đơn chức có cùng số mol ($0{,}002\\text{ mol}$) nên đều cần ĐÚNG $20\\text{ mL}$ $\\text{NaOH}$ $0{,}1\\text{ M}$ để trung hòa hoàn toàn!',
          },
          {
            label: 'd',
            text: 'Pha loãng dung dịch $\\text{HCl}$ $0{,}1\\text{ M}$ gấp $10$ lần bằng nước cất sẽ thu được dung dịch có $\\text{pH} = 2$.',
            isTrue: true,
            explanation: 'Đúng: Nồng độ giảm $10$ lần còn $0{,}01\\text{ M} \\implies \\text{pH} = 2$.',
          },
        ],
      },
      {
        id: 'cp-hh11-ph-3',
        kind: 'short_answer',
        question: 'Tính $\\text{pH}$ của dung dịch $\\text{NaOH}$ $0{,}001\\text{ M}$ ở $25^\\circ\\text{C}$.',
        acceptedAnswers: ['11', 'pH = 11', 'pH=11'],
        explanation: '$[\\text{OH}^-] = 10^{-3}\\text{ M} \\implies \\text{pOH} = 3 \\implies \\text{pH} = 14 - 3 = 11$.',
      },
      {
        id: 'cp-hh11-ph-4',
        kind: 'matching',
        question: 'Ghép mỗi chất hoặc ion với vai trò theo thuyết Brønsted–Lowry trong nước:',
        pairs: [
          { left: '$\\text{HCl}$ và $\\text{NH}_4^+$', right: 'Acid (cho proton $\\text{H}^+$)' },
          { left: '$\\text{NH}_3$ và $\\text{CO}_3^{2-}$', right: 'Base (nhận proton $\\text{H}^+$)' },
          { left: '$\\text{HCO}_3^-$ và $\\text{H}_2\\text{O}$', right: 'Chất lưỡng tính (vừa cho vừa nhận $\\text{H}^+$)' },
          { left: '$\\text{Na}^+$ và $\\text{Cl}^-$', right: 'Ion trung tính (không phản ứng với nước)' },
        ],
        explanation: 'Thuyết Brønsted–Lowry phân loại nhanh môi trường dung dịch muối dựa trên khả năng cho/nhận $\\text{H}^+$ của cation và anion.',
      },
    ],
    flashcards: [
      { id: 'fc-hh11-ph-1', front: 'Định nghĩa acid và base theo thuyết Brønsted–Lowry?', back: 'Acid là chất cho proton ($\\text{H}^+$); base là chất nhận proton ($\\text{H}^+$).', tag: 'Lí thuyết' },
      { id: 'fc-hh11-ph-2', front: 'So sánh $\\text{pH}$ và lượng $\\text{NaOH}$ cần để trung hòa $100\\text{ mL}$ $\\text{HCl}$ $0{,}1\\text{ M}$ với $100\\text{ mL}$ $\\text{CH}_3\\text{COOH}$ $0{,}1\\text{ M}$?', back: '$\\text{pH}_{\\text{CH}_3\\text{COOH}} > \\text{pH}_{\\text{HCl}}$ (vì acid yếu điện li ít), NHƯNG lượng $\\text{NaOH}$ cần để trung hòa **BẰNG NHAU** (đều $0{,}01\\text{ mol}$)!', tag: 'Bẫy thi' },
      { id: 'fc-hh11-ph-3', front: 'Tại sao chuẩn độ $\\text{CH}_3\\text{COOH}$ bằng $\\text{NaOH}$ có điểm tương đương $\\text{pH} > 7$?', back: 'Vì sản phẩm là muối $\\text{CH}_3\\text{COONa}$ có ion $\\text{CH}_3\\text{COO}^-$ bị thủy phân tạo $\\text{OH}^-$.', tag: 'Chuẩn độ' },
      { id: 'fc-hh11-ph-4', front: 'Màu sắc của phenolphthalein trong môi trường acid, trung tính và base?', back: 'Không màu ở $\\text{pH} < 8{,}2$, chuyển sang màu **hồng** trong môi trường kiềm ($\\text{pH} > 8{,}2$).', tag: 'Chỉ thị' },
    ],
    keyTakeaways: [
      'Ở $25^\\circ\\text{C}$, luôn nhớ bộ công thức $\\text{pH} = -\\log[\\text{H}^+]$, $\\text{pOH} = -\\log[\\text{OH}^-]$ và $\\text{pH} + \\text{pOH} = 14$.',
      'Với chất điện li mạnh nhiều nấc như $\\text{Ba(OH)}_2$ hay $\\text{H}_2\\text{SO}_4$, phải nhân đúng số ion sinh ra trước khi lấy logarit.',
      'Chuẩn độ xác định nồng độ nhờ phương trình $C_A V_A = C_B V_B$ tại điểm tương đương (tỉ lệ 1:1).',
      'Acid yếu tuy có $\\text{pH}$ cao hơn acid mạnh cùng nồng độ, nhưng vẫn tiêu tốn lượng base trung hòa hoàn toàn như nhau.',
    ],
    practiceExamTopic: 'Cân bằng trong dung dịch nước, pH và Chuẩn độ',
    relatedLabIds: [
      'hoa-8-thang-ph-chi-thi-axit-bazo',
      'hoa-11-chuan-do-axit-manh-bazo-manh',
      'hoa-11-chuan-do-axit-yeu-ch3cooh-naoh',
      'hoa-11-thuy-phan-muoi-bronsted-lowry',
      'hoa-11-dung-dich-dem-henderson-hasselbalch',
    ],
  },
  {
    id: 'cur-hoahoc-12-dien-hoa-pin-dien-phan',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 12,
    educationLevel: 'THPT',
    chapter: 'Pin điện và Điện phân',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Điện hóa học: Thế điện cực chuẩn, Pin Galvani và Điện phân Faraday',
    subtitle: 'Trụ cột mới Hóa học 12 GDPT 2018: tính suất điện động pin Daniell, phân biệt cực âm/dương giữa Pin và Điện phân, vận dụng định luật Faraday',
    level: 'luyen_thi',
    estimatedMinutes: 23,
    tags: ['điện hóa học', 'pin Galvani', 'thế điện cực chuẩn', 'điện phân', 'định luật Faraday', 'lớp 12'],
    warmup: {
      hookQuestion: 'Một viên pin điện thoại và một bể mạ vàng điện phân đều có hai cực Anode – Cathode, nhưng tại sao cực dương và cực âm của chúng lại đảo ngược dấu cho nhau?',
      realWorldContext: '**Pin Galvani** tự phát chuyển hóa năng lượng hóa học thành điện năng (như pin AA, pin xe điện), còn **Điện phân** dùng dòng điện một chiều ép phản ứng hóa học không tự phát xảy ra (như luyện nhôm, mạ kim loại, sản xuất khí $\\text{H}_2$ xanh). Quy tắc bất biến xuyên suốt cả hai quá trình là: **Anode luôn xảy ra Oxi hóa, Cathode luôn xảy ra Khử!**',
      quickTakeaway: 'Suất điện động chuẩn của pin: $E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}} > 0$; số mol electron trao đổi trong điện phân: $n_e = \\frac{It}{F}$ ($F = 96\\,500\\text{ C/mol}$).',
    },
    sections: [
      {
        id: 'sec-the-dien-cuc-pin-galvani',
        heading: '1. Thế điện cực chuẩn $E^\\circ$ và Pin Galvani (Pin Daniell Zn–Cu)',
        body: 'Mỗi cặp oxi hóa – khử $M^{n+}/M$ có một **thế điện cực chuẩn $E^\\circ_{M^{n+}/M}$** đo so với điện cực hydrogen chuẩn ($E^\\circ_{2\\text{H}^+/\\text{H}_2} = 0{,}00\\text{ V}$). Giá trị $E^\\circ$ càng nhỏ thì kim loại $M$ có tính khử càng mạnh; $E^\\circ$ càng lớn thì cation $M^{n+}$ có tính oxi hóa càng mạnh.\n\nTrong **pin Galvani** ghép từ hai cặp oxi hóa – khử (ví dụ pin Daniell $\\text{Zn–Cu}$ với $E^\\circ_{\\text{Zn}^{2+}/\\text{Zn}} = -0{,}76\\text{ V}$ và $E^\\circ_{\\text{Cu}^{2+}/\\text{Cu}} = +0{,}34\\text{ V}$), kim loại có $E^\\circ$ nhỏ hơn đóng vai trò **cực âm (anode)** bị oxi hóa giải phóng electron chạy qua dây dẫn ngoài sang **cực dương (cathode)**.',
        callouts: [
          {
            kind: 'formula',
            title: 'Suất điện động chuẩn của Pin Galvani',
            content: '$$E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}} = E^\\circ_{\\text{lớn}} - E^\\circ_{\\text{nhỏ}} > 0$$ Pin Daniell $\\text{Zn–Cu}$: $E^\\circ_{\\text{pin}} = 0{,}34 - (-0{,}76) = 1{,}10\\text{ V}$. Cầu muối chứa dung dịch chất điện li (như $\\text{KCl}$) giúp khép kín mạch và cân bằng điện tích hai nửa pin.',
            copyableFormula: 'E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}}',
          },
          {
            kind: 'intuition',
            title: 'Quy tắc nhớ suốt đời: "An-Ox, Cat-Khử"',
            content: 'Dù là **Pin điện** hay **Bình điện phân**, định nghĩa bản chất không bao giờ thay đổi:\n- **Anode** = nơi xảy ra quá trình **Oxi hóa** (nhường electron).\n- **Cathode** = nơi xảy ra quá trình **Khử** (nhận electron).\nChỉ có dấu điện cực là đảo ngược: ở Pin thì Anode $(-)$, Cathode $(+)$; ở Điện phân thì Anode $(+)$, Cathode $(-)$!',
          },
        ],
        embeddedLabId: 'hoa-12-pin-galvani-daniell-zn-cu',
      },
      {
        id: 'sec-dien-phan-faraday',
        heading: '2. Thứ tự Điện phân dung dịch và Định luật Faraday',
        body: 'Trong bình điện phân dung dịch dùng điện cực trơ (graphite/Pt), các cation di chuyển về **cathode $(-)$** để bị khử theo thứ tự tính oxi hóa giảm dần (những ion có $E^\\circ$ lớn bị khử trước: $\\text{Ag}^+ > \\text{Fe}^{3+} > \\text{Cu}^{2+} > \\text{H}^+ > \\text{H}_2\\text{O}$; các ion $\\text{K}^+, \\text{Na}^+, \\text{Mg}^{2+}, \\text{Al}^{3+}$ KHÔNG bị khử trong nước mà nước bị khử tạo $\\text{H}_2$).\n\nCác anion di chuyển về **anode $(+)$** để bị oxi hóa: $\\text{I}^- > \\text{Br}^- > \\text{Cl}^- > \\text{OH}^- / \\text{H}_2\\text{O}$ (các gốc có oxi như $\\text{SO}_4^{2-}, \\text{NO}_3^-$ KHÔNG bị điện phân, nước bị oxi hóa sinh khí $\\text{O}_2$).',
        callouts: [
          {
            kind: 'formula',
            title: 'Định luật Faraday tính khối lượng chất thoát ra ở điện cực',
            content: '$$n_e = \\frac{I \\cdot t}{F}, \\qquad m = \\frac{A \\cdot I \\cdot t}{n \\cdot F} \\qquad (F = 96\\,500\\text{ C/mol})$$ Trong đó $I$ tính bằng Ampe ($\\text{A}$), $t$ tính bằng **giây ($\\text{s}$)**, $A$ là khối lượng mol, $n$ là số electron trao đổi của $1\\text{ mol}$ chất.',
            copyableFormula: 'n_e = \\frac{I \\cdot t}{F}, \\quad m = \\frac{A I t}{n F}',
          },
          {
            kind: 'trap',
            title: 'Bẫy nhầm dấu cực và quên đổi thời gian $t$ ra giây',
            content: '1) Trong công thức Faraday, nếu đề cho thời gian bằng **phút** hoặc **giờ**, bắt buộc nhân $60$ hoặc $3600$ sang **giây**.\n2) Ở phản ứng điện phân nước tại anode: $2\\text{H}_2\\text{O} \\rightarrow \\text{O}_2 + 4\\text{H}^+ + 4e$, cứ $1\\text{ mol}$ $\\text{O}_2$ trao đổi **$4\\text{ mol}$ electron** (chứ không phải 2!).',
          },
        ],
        embeddedLabId: 'hoa-12-dien-phan-dung-dich-cuso4',
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phương trình điện phân dung dịch CuSO₄ với điện cực trơ',
          reactants: ['CuSO4', 'H2O'],
          products: ['Cu', 'O2', 'H2SO4'],
          solution: [2, 2, 2, 1, 2],
          explanation: 'Cathode khử 2 Cu²⁺ + 4e → 2 Cu; Anode oxi hóa 2 H₂O → O₂ + 4 H⁺ + 4e. Cộng hai nửa phản ứng thu được 2 CuSO₄ + 2 H₂O → 2 Cu + O₂ + 2 H₂SO₄ (Cu=2, S=2, O=10, H=4 ở hai vế).',
        },
      },
      {
        id: 'sec-so-sanh-pin-dien-phan',
        heading: '3. So sánh toàn diện Pin Galvani và Bình điện phân',
        body: 'Bảng so sánh dưới đây giúp bạn không bao giờ nhầm lẫn dấu điện cực, chiều electron và bản chất năng lượng giữa hai thiết bị điện hóa quan trọng nhất trong đề thi tốt nghiệp THPT.',
        comparisonTable: {
          headers: ['Tiêu chí', 'Pin Galvani (Pin điện hóa)', 'Bình điện phân'],
          rows: [
            ['Chuyển hóa năng lượng', 'Hóa năng $\\to$ Điện năng (tự phát)', 'Điện năng $\\to$ Hóa năng (cưỡng bức)'],
            ['Anode (luôn xảy ra Oxi hóa)', 'Cực **âm** $(-)$', 'Cực **dương** $(+)$'],
            ['Cathode (luôn xảy ra Khử)', 'Cực **dương** $(+)$', 'Cực **âm** $(-)$'],
            ['Chiều dòng electron mạch ngoài', 'Từ Anode $(-)$ sang Cathode $(+)$', 'Từ nguồn điện đổ vào Cathode $(-)$'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo tính nhanh $n_e$ cực sạch khi thấy con số $1930$ hay $9650$',
            content: 'Đề thi rất hay chọn thời gian $t = 965\\text{ s}$, $1930\\text{ s}$ hay $3860\\text{ s}$ vì $96\\,500 / 965 = 100$ và $96\\,500 / 1930 = 50$! Nhẩm nhanh $n_e = \\frac{I \\cdot t}{96\\,500}$ trước rồi dùng bảo toàn electron tìm thẳng $n_{\\text{Cu}} = n_e/2$, $n_{\\text{O}_2} = n_e/4$, $n_{\\text{H}_2} = n_e/2$.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh12-dh-1',
        level: 'co_ban',
        title: 'Xác định cực và suất điện động chuẩn của Pin Galvani Zn–Ag',
        problem: 'Cho thế điện cực chuẩn $E^\\circ_{\\text{Zn}^{2+}/\\text{Zn}} = -0{,}76\\text{ V}$ và $E^\\circ_{\\text{Ag}^+/\\text{Ag}} = +0{,}80\\text{ V}$. Xác định anode, cathode, viết các bán phản ứng, phản ứng tổng thể trong pin và tính suất điện động chuẩn $E^\\circ_{\\text{pin}}$.',
        steps: [
          {
            title: 'Bước 1: So sánh $E^\\circ$ để xác định Anode và Cathode',
            hint: 'Cặp có $E^\\circ$ nhỏ hơn là cực âm (anode), lớn hơn là cực dương (cathode).',
            detail: 'Vì $-0{,}76\\text{ V} < +0{,}80\\text{ V}$ nên điện cực $\\text{Zn}$ là **anode (cực âm)** và điện cực $\\text{Ag}$ là **cathode (cực dương)**.',
          },
          {
            title: 'Bước 2: Viết bán phản ứng ở hai điện cực và cộng thành phản ứng tổng',
            hint: 'Nhân đôi bán phản ứng khử $\\text{Ag}^+$ để cân bằng $2$ electron.',
            detail: 'Anode $(-)$: $\\text{Zn} \\rightarrow \\text{Zn}^{2+} + 2e$. Cathode $(+)$: $2\\text{Ag}^+ + 2e \\rightarrow 2\\text{Ag}$. Phản ứng pin: $\\text{Zn} + 2\\text{Ag}^+ \\rightarrow \\text{Zn}^{2+} + 2\\text{Ag}$.',
          },
          {
            title: 'Bước 3: Tính suất điện động chuẩn $E^\\circ_{\\text{pin}}$',
            hint: 'Lấy $E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}}$ (KHÔNG nhân $E^\\circ$ với hệ số phương trình!).',
            detail: '$E^\\circ_{\\text{pin}} = 0{,}80 - (-0{,}76) = 1{,}56\\text{ V}$.',
          },
        ],
        finalAnswer: 'Anode $\\text{Zn}$, Cathode $\\text{Ag}$, $E^\\circ_{\\text{pin}} = 1{,}56\\text{ V}$.',
      },
      {
        id: 'ex-hh12-dh-2',
        level: 'van_dung',
        title: 'Tính sản phẩm điện phân dung dịch $\\text{CuSO}_4$ theo định luật Faraday',
        problem: 'Điện phân dung dịch $\\text{CuSO}_4$ dư bằng điện cực trơ với dòng điện không đổi $I = 5\\text{ A}$ trong thời gian $t = 1930\\text{ s}$ ($F = 96\\,500\\text{ C/mol}$, $M_{\\text{Cu}} = 64$). Tính khối lượng $\\text{Cu}$ bám vào cathode và thể tích khí $\\text{O}_2$ thoát ra ở anode (đkc, $24{,}79\\text{ L/mol}$).',
        steps: [
          {
            title: 'Bước 1: Tính tổng số mol electron trao đổi $n_e$',
            hint: 'Áp dụng $n_e = \\frac{It}{F}$.',
            detail: '$n_e = \\frac{5 \\cdot 1930}{96\\,500} = \\frac{9650}{96\\,500} = 0{,}1\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Tính khối lượng đồng bám ở cathode $(-)$',
            hint: '$\\text{Cu}^{2+} + 2e \\rightarrow \\text{Cu} \\implies n_{\\text{Cu}} = n_e / 2$.',
            detail: '$n_{\\text{Cu}} = \\frac{0{,}1}{2} = 0{,}05\\text{ mol} \\implies m_{\\text{Cu}} = 0{,}05 \\cdot 64 = 3{,}2\\text{ g}$.',
          },
          {
            title: 'Bước 3: Tính thể tích khí $\\text{O}_2$ thoát ra ở anode $(+)$',
            hint: '$2\\text{H}_2\\text{O} \\rightarrow \\text{O}_2 + 4\\text{H}^+ + 4e \\implies n_{\\text{O}_2} = n_e / 4$.',
            detail: '$n_{\\text{O}_2} = \\frac{0{,}1}{4} = 0{,}025\\text{ mol} \\implies V_{\\text{O}_2} = 0{,}025 \\cdot 24{,}79 \\approx 0{,}62\\text{ L}$.',
          },
        ],
        finalAnswer: '$m_{\\text{Cu}} = 3{,}2\\text{ g}$ và $V_{\\text{O}_2} \\approx 0{,}62\\text{ L}$ (đkc).',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh12-dh-1',
        kind: 'single_choice',
        question: 'Trong pin Galvani $\\text{Zn–Cu}$ (pin Daniell), quá trình nào xảy ra tại cực âm (anode)?',
        options: [
          'Quá trình khử $\\text{Cu}^{2+} + 2e \\rightarrow \\text{Cu}$',
          'Quá trình khử $\\text{Zn}^{2+} + 2e \\rightarrow \\text{Zn}$',
          'Quá trình oxi hóa $\\text{Zn} \\rightarrow \\text{Zn}^{2+} + 2e$',
          'Quá trình oxi hóa $\\text{Cu} \\rightarrow \\text{Cu}^{2+} + 2e$',
        ],
        answerIndex: 2,
        optionExplanations: [
          'Sai: đây là quá trình khử xảy ra ở cực dương (cathode).',
          'Sai: tại anode xảy ra sự oxi hóa chứ không phải sự khử.',
          'Chính xác! Anode luôn xảy ra sự oxi hóa; $\\text{Zn}$ có thế điện cực chuẩn nhỏ hơn nên bị oxi hóa tan ra.',
          'Sai: $\\text{Cu}$ có thế điện cực chuẩn lớn hơn ($+0{,}34\\text{ V} > -0{,}76\\text{ V}$) nên không bị oxi hóa trong pin này.',
        ],
      },
      {
        id: 'cp-hh12-dh-2',
        kind: 'true_false_4',
        question: 'Khi điện phân dung dịch $\\text{NaCl}$ bão hòa có màng ngăn xốp với điện cực trơ ($2\\text{NaCl} + 2\\text{H}_2\\text{O} \\xrightarrow{\\text{đpdd, mn}} 2\\text{NaOH} + \\text{H}_2\\uparrow + \\text{Cl}_2\\uparrow$). Xét 4 nhận định:',
        statements: [
          {
            label: 'a',
            text: 'Tại cathode $(-)$, nước bị khử giải phóng khí $\\text{H}_2$ chứ ion $\\text{Na}^+$ không bị khử.',
            isTrue: true,
            explanation: 'Đúng: Cation kim loại kiềm $\\text{Na}^+$ không bị khử trong dung dịch nước; $2\\text{H}_2\\text{O} + 2e \\rightarrow \\text{H}_2 + 2\\text{OH}^-$.',
          },
          {
            label: 'b',
            text: 'Tại anode $(+)$, ion $\\text{Cl}^-$ bị oxi hóa giải phóng khí màu vàng lục $\\text{Cl}_2$.',
            isTrue: true,
            explanation: 'Đúng: $2\\text{Cl}^- \\rightarrow \\text{Cl}_2 + 2e$.',
          },
          {
            label: 'c',
            text: 'Nếu bỏ màng ngăn xốp, sản phẩm thu được sẽ là nước Javel ($\\text{NaCl}, \\text{NaClO}$) và khí $\\text{H}_2$.',
            isTrue: true,
            explanation: 'Đúng: Không có màng ngăn thì $\\text{Cl}_2$ phản ứng ngay với $\\text{NaOH}$ tạo nước Javel tẩy trắng.',
          },
          {
            label: 'd',
            text: 'Trong quá trình điện phân có màng ngăn, $\\text{pH}$ của dung dịch ở khu vực cathode giảm dần.',
            isTrue: false,
            explanation: 'Sai: Cathode sinh ra ion $\\text{OH}^-$ nên dung dịch ngày càng kiềm hóa, $\\text{pH}$ **tăng dần**!',
          },
        ],
      },
      {
        id: 'cp-hh12-dh-3',
        kind: 'short_answer',
        question: 'Tính suất điện động chuẩn (đơn vị V) của pin điện hóa tạo bởi hai cặp $\\text{Fe}^{2+}/\\text{Fe}$ ($E^\\circ = -0{,}44\\text{ V}$) và $\\text{Cu}^{2+}/\\text{Cu}$ ($E^\\circ = +0{,}34\\text{ V}$).',
        acceptedAnswers: ['0.78', '0,78', '0.78 V', '0,78 V'],
        unit: 'V',
        explanation: '$E^\\circ_{\\text{pin}} = E^\\circ_{\\text{Cu}^{2+}/\\text{Cu}} - E^\\circ_{\\text{Fe}^{2+}/\\text{Fe}} = 0{,}34 - (-0{,}44) = 0{,}78\\text{ V}$.',
      },
      {
        id: 'cp-hh12-dh-4',
        kind: 'matching',
        question: 'Ghép mỗi phương pháp sản xuất kim loại công nghiệp với cơ chế điện hóa phù hợp:',
        pairs: [
          { left: 'Sản xuất nhôm $\\text{Al}$ từ $\\text{Al}_2\\text{O}_3$ nóng chảy', right: 'Điện phân nóng chảy (quy trình Hall–Héroult)' },
          { left: 'Tinh chế đồng tinh khiết $99{,}99\\%$', right: 'Điện phân dung dịch $\\text{CuSO}_4$ với anode đồng thô tan' },
          { left: 'Bảo vệ vỏ tàu thép ngoài biển bằng khối kẽm $\\text{Zn}$', right: 'Bảo vệ điện hóa bằng điện cực hi sinh ($\\text{Zn}$ làm anode)' },
          { left: 'Cung cấp điện từ phản ứng $\\text{Zn} + \\text{Cu}^{2+}$', right: 'Pin Galvani Daniell ($E^\\circ = 1{,}10\\text{ V}$)' },
        ],
        explanation: 'Kim loại mạnh ($\\text{K, Na, Ca, Mg, Al}$) bắt buộc điều chế bằng điện phân nóng chảy vì không thể khử ion của chúng trong nước.',
      },
    ],
    flashcards: [
      { id: 'fc-hh12-dh-1', front: 'Thế điện cực chuẩn $E^\\circ$ có nhân lên khi nhân hệ số phương trình không?', back: 'KHÔNG! $E^\\circ$ là đại lượng cường độ không phụ thuộc số mol, tuyệt đối không nhân đôi khi cân bằng phản ứng.', tag: 'Bẫy thi' },
      { id: 'fc-hh12-dh-2', front: 'So sánh dấu cực Anode/Cathode giữa Pin điện và Điện phân?', back: 'Anode luôn Oxi hóa, Cathode luôn Khử. Ở Pin: Anode $(-)$, Cathode $(+)$. Ở Điện phân: Anode $(+)$, Cathode $(-)$.', tag: 'Pin vs ĐP' },
      { id: 'fc-hh12-dh-3', front: 'Các ion kim loại nào KHÔNG bị điện phân trong dung dịch nước?', back: 'Ion của kim loại mạnh trước $\\text{Zn}$: $\\text{K}^+, \\text{Na}^+, \\text{Ca}^{2+}, \\text{Mg}^{2+}, \\text{Al}^{3+}$ (thay vào đó nước bị khử tạo $\\text{H}_2$).', tag: 'Điện phân' },
      { id: 'fc-hh12-dh-4', front: 'Hằng số Faraday $F$ và công thức nhanh tính số mol electron $n_e$?', back: '$F = 96\\,500\\text{ C/mol}$, $n_e = \\frac{I \\cdot t}{96\\,500}$ ($t$ tính bằng giây).', tag: 'Faraday' },
    ],
    keyTakeaways: [
      'Luôn ghi nhớ quy tắc "An-Ox, Cat-Khử": Anode luôn xảy ra oxi hóa, Cathode luôn xảy ra khử.',
      'Suất điện động chuẩn của pin Galvani: $E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}}$ (không nhân hệ số tỉ lượng).',
      'Khi điện phân dung dịch muối với điện cực trơ, viết đúng thứ tự ưu tiên ion bị khử/oxi hóa và kiểm tra vai trò của nước.',
      'Tính $n_e = It / 96\\,500$ kết hợp bảo toàn electron là cách giải ngắn gọn nhất mọi bài toán điện phân.',
    ],
    practiceExamTopic: 'Pin điện hóa và Điện phân',
    relatedLabIds: [
      'hoa-12-the-dien-cuc-chuan-quy-tac-alpha',
      'hoa-12-pin-galvani-daniell-zn-cu',
      'hoa-12-dien-phan-dung-dich-cuso4',
      'hoa-12-dinh-luat-faraday-dien-phan',
      'hoa-12-an-mon-dien-hoa-gang-thep',
    ],
  },
  {
    id: 'cur-hoahoc-12-ester-lipid-huu-co',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 12,
    educationLevel: 'THPT',
    chapter: 'Ester – Lipid và Hợp chất hữu cơ trọng tâm',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Ester – Lipid, Phản ứng Ester hóa – Xà phòng hóa và Hợp chất hữu cơ lớp 12',
    subtitle: 'Phân biệt rạch ròi phản ứng thủy phân thuận nghịch vs một chiều, tính hiệu suất ester hóa, chất béo triglyceride và liên kết carbohydrate – amino acid',
    level: 'luyen_thi',
    estimatedMinutes: 22,
    tags: ['ester', 'lipid', 'xà phòng hóa', 'ester hóa', 'hữu cơ 12', 'lớp 12'],
    warmup: {
      hookQuestion: 'Mùi thơm dịu của chuối chín, dứa chín hay hoa nhài và cục xà phòng tắm hàng ngày có điểm chung hóa học bất ngờ nào?',
      realWorldContext: 'Mùi hương trái cây tự nhiên chính là các phân tử **ester** dễ bay hơi (như isoamyl acetate có mùi chuối chín), còn dầu thực vật và mỡ động vật là **triglyceride** (triester của glycerol) — khi đun với $\\text{NaOH}$ sẽ thủy phân thành **xà phòng**!',
      quickTakeaway: 'Ester no, đơn chức, mạch hở có công thức $\\text{C}_n\\text{H}_{2n}\\text{O}_2$ ($n \\ge 2$); thủy phân trong acid là **thuận nghịch**, còn thủy phân trong kiềm (xà phòng hóa) là **một chiều hoàn toàn**.',
    },
    sections: [
      {
        id: 'sec-cau-tao-danh-phap-ester',
        heading: '1. Cấu tạo, Danh pháp, Mùi hương đặc trưng và Tính chất vật lí của Ester',
        body: 'Khi thay nhóm $-\\text{OH}$ ở nhóm carboxyl của carboxylic acid $R\\text{COOH}$ bằng nhóm $-\\text{OR}\'$ của alcohol $R\'\\text{OH}$, ta thu được **ester** có công thức $R\\text{COOR}\'$. Tên ester gọi theo cấu trúc: **Tên gốc $R\'$ + tên gốc acid $R\\text{COO}$ (đổi đuôi -ic thành -ate)**. Ví dụ $\\text{CH}_3\\text{COOC}_2\\text{H}_5$ là **ethyl acetate**. Nhiều ester là thành phần tạo mùi hương hoa quả quen thuộc: **isoamyl acetate** (mùi chuối chín), **ethyl butyrate** (mùi dứa), **geranyl acetate** (mùi hoa hồng), **benzyl acetate** (mùi hoa nhài).\n\nDo không có nhóm $-\\text{OH}$ nên giữa các phân tử ester **không tạo được liên kết hydrogen**, dẫn đến nhiệt độ sôi thấp hơn hẳn alcohol và carboxylic acid cùng phân tử khối, đồng thời rất ít tan trong nước và nhẹ hơn nước.',
        callouts: [
          {
            kind: 'formula',
            title: 'Phản ứng Ester hóa và Phản ứng Xà phòng hóa',
            content: 'Ester hóa (thuận nghịch, xúc tác $\\text{H}_2\\text{SO}_4$ đặc, $t^\\circ$): $$R\\text{COOH} + R\'\\text{OH} \\xrightleftharpoons{\\text{H}_2\\text{SO}_4\\text{ đặc},\\, t^\\circ} R\\text{COOR}\' + \\text{H}_2\\text{O}$$ Xà phòng hóa (một chiều hoàn toàn): $$R\\text{COOR}\' + \\text{NaOH} \\xrightarrow{t^\\circ} R\\text{COONa} + R\'\\text{OH}$$',
            copyableFormula: 'R\\text{COOR}\' + \\text{NaOH} \\xrightarrow{t^\\circ} R\\text{COONa} + R\'\\text{OH}',
          },
          {
            kind: 'intuition',
            title: 'Vai trò kép của $\\text{H}_2\\text{SO}_4$ đặc trong phản ứng ester hóa',
            content: '$\\text{H}_2\\text{SO}_4$ đặc vừa làm **chất xúc tác** tăng tốc độ đạt cân bằng, vừa là **chất háo nước** hút bớt $\\text{H}_2\\text{O}$ sản phẩm để kéo cân bằng chuyển dịch sang chiều thuận theo nguyên lí Le Chatelier, làm tăng hiệu suất tạo ester!',
          },
        ],
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phản ứng tổng hợp Ethyl Acetate',
          reactants: ['CH3COOH', 'C2H5OH'],
          products: ['CH3COOC2H5', 'H2O'],
          solution: [1, 1, 1, 1],
          explanation: '1 mol acetic acid phản ứng với 1 mol ethanol tạo 1 mol ethyl acetate và 1 mol nước (C = 4, H = 10, O = 3 ở hai vế).',
        },
      },
      {
        id: 'sec-chat-beo-lipid',
        heading: '2. Chất béo (Triglyceride), Xà phòng hóa và Cơ chế giặt rửa Micelle',
        body: 'Chất béo là triester của glycerol $\\text{C}_3\\text{H}_5(\\text{OH})_3$ với các acid béo (carboxylic acid đơn chức mạch carbon dài không phân nhánh, số C chẵn từ $12$ đến $24$). Bốn gốc acid béo kinh điển cần thuộc: **palmitic** ($\\text{C}_{15}\\text{H}_{31}\\text{COOH}$, no), **stearic** ($\\text{C}_{17}\\text{H}_{35}\\text{COOH}$, no), **oleic** ($\\text{C}_{17}\\text{H}_{33}\\text{COOH}$, 1 nối đôi $\\text{C=C}$) và **linoleic** ($\\text{C}_{17}\\text{H}_{31}\\text{COOH}$, 2 nối đôi $\\text{C=C}$).\n\nChất béo chứa nhiều gốc no thường ở thể rắn (mỡ động vật); chứa nhiều gốc không no thường ở thể lỏng (dầu thực vật, để lâu bị ôi mỡ do oxi hóa nối đôi $\\text{C=C}$) và có thể cộng $\\text{H}_2$ (xúc tác $\\text{Ni}, t^\\circ$) chuyển thành chất béo rắn (bơ thực vật margarine). Phân tử **xà phòng** ($R\\text{COONa}$) gồm **đuôi kị nước** (mạch hydrocarbon dài bám vào vết dầu mỡ) và **đầu ưa nước** ($-\\text{COO}^-\\text{Na}^+$ hướng ra nước) tạo các hạt **micelle** kéo vết bẩn trôi khỏi vải; khác với **chất giặt rửa tổng hợp** (gốc sulfonate $R\\text{–SO}_3\\text{Na}$ dùng được trong nước cứng), xà phòng bị kết tủa mất tác dụng trong nước cứng chứa $\\text{Ca}^{2+}, \\text{Mg}^{2+}$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Bảo toàn khối lượng trong phản ứng Xà phòng hóa chất béo',
            content: '$$(\\text{RCOO})_3\\text{C}_3\\text{H}_5 + 3\\text{NaOH} \\xrightarrow{t^\\circ} 3\\text{RCOONa} + \\text{C}_3\\text{H}_5(\\text{OH})_3$$ $$m_{\\text{chất béo}} + m_{\\text{NaOH}} = m_{\\text{muối (xà phòng)}} + m_{\\text{glycerol}}$$ Với $n_{\\text{NaOH}} = 3\\,n_{\\text{chất béo}}$ và $n_{\\text{glycerol}} = n_{\\text{chất béo}}$ ($M_{\\text{glycerol}} = 92$).',
            copyableFormula: 'm_{\\text{chất béo}} + 40\\,n_{\\text{NaOH}} = m_{\\text{xà phòng}} + 92\\,n_{\\text{glycerol}}',
          },
          {
            kind: 'trap',
            title: 'Bẫy đặc biệt của Ester của Phenol (như $\\text{CH}_3\\text{COOC}_6\\text{H}_5$)',
            content: 'Ester của phenol (nhóm $-\\text{COO}-$ gắn trực tiếp vào vòng benzene) tác dụng với $\\text{NaOH}$ theo **tỉ lệ $1 : 2$** tạo **2 muối và nước** (KHÔNG tạo alcohol): $\\text{CH}_3\\text{COOC}_6\\text{H}_5 + 2\\text{NaOH} \\xrightarrow{t^\\circ} \\text{CH}_3\\text{COONa} + \\text{C}_6\\text{H}_5\\text{ONa} + \\text{H}_2\\text{O}$!',
          },
        ],
        embeddedLabId: 'hoa-12-ester-lipid-xa-phong-hoa',
      },
      {
        id: 'sec-tong-hop-huu-co-12',
        heading: '3. Mạng lưới liên kết trọng tâm Hữu cơ 12 (Carbohydrate – Amino Acid)',
        body: 'Hóa hữu cơ 12 tạo thành một hệ thống liên thông chặt chẽ từ **Ester – Lipid**, sang **Carbohydrate** (glucose $\\text{C}_6\\text{H}_{12}\\text{O}_6$ tráng bạc và lên men ethanol; saccharose không tráng bạc; tinh bột – cellulose thủy phân thành glucose) đến **Amino Acid – Peptide** (mang tính lưỡng tính vì có cả nhóm $-\\text{NH}_2$ và $-\\text{COOH}$, tồn tại dạng ion lưỡng cực).',
        comparisonTable: {
          headers: ['Nhóm hợp chất hữu cơ 12', 'Nhóm chức đặc trưng', 'Phản ứng nhận biết kinh điển'],
          rows: [
            ['Ester đơn chức $R\\text{COOR}\'$', '$-\\text{COO}-$', 'Xà phòng hóa tạo muối + alcohol; riêng $\\text{HCOOR}\'$ có tráng bạc'],
            ['Glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$)', '$5$ nhóm $-\\text{OH}$ kề + $1$ $-\\text{CHO}$', 'Hòa tan $\\text{Cu(OH)}_2$ tạo phức xanh lam; tráng bạc với thuốc thử Tollens'],
            ['Saccharose ($\\text{C}_{12}\\text{H}_{22}\\text{O}_{11}$)', 'Nhiều $-\\text{OH}$ kề, KHÔNG có $-\\text{CHO}$', 'Tạo phức xanh lam $\\text{Cu(OH)}_2$, KHÔNG tráng bạc trực tiếp'],
            ['Amino acid ($\\text{H}_2\\text{N–R–COOH}$)', '$-\\text{NH}_2$ và $-\\text{COOH}$', 'Lưỡng tính: tác dụng cả $\\text{HCl}$ lẫn $\\text{NaOH}$; tạo liên kết peptide'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo tính hiệu suất phản ứng ester hóa không bao giờ chọn nhầm chất tính',
            content: 'Khi biết đồng thời số mol acid và alcohol (tỉ lệ phản ứng $1 : 1$), hiệu suất $H$ LUÔN phải tính theo **chất có số mol NHỎ HƠN** (chất hết trước nếu hiệu suất đạt $100\\%$): $H = \\frac{n_{\\text{ester thực tế}}}{\\min(n_{\\text{acid}}, n_{\\text{alcohol}})} \\cdot 100\\%$.',
          },
        ],
        embeddedLabId: 'hoa-12-can-bang-phan-ung-ester-hoa',
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh12-es-1',
        level: 'co_ban',
        title: 'Phản ứng xà phòng hóa ethyl acetate',
        problem: 'Đun nóng $8{,}8\\text{ g}$ ethyl acetate ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$, $M = 88$) với dung dịch $\\text{NaOH}$ dư cho đến khi phản ứng hoàn toàn. Tính khối lượng muối sodium acetate ($M = 82$) và ethanol ($M = 46$) tạo thành.',
        steps: [
          {
            title: 'Bước 1: Tính số mol ethyl acetate ban đầu',
            hint: 'Chia khối lượng $8{,}8\\text{ g}$ cho $M = 88\\text{ g/mol}$.',
            detail: '$n_{\\text{ester}} = \\frac{8{,}8}{88} = 0{,}1\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Viết phương trình phản ứng xà phòng hóa',
            hint: 'Phản ứng theo tỉ lệ $1 : 1 : 1 : 1$ tạo $\\text{CH}_3\\text{COONa}$ và $\\text{C}_2\\text{H}_5\\text{OH}$.',
            detail: '$\\text{CH}_3\\text{COOC}_2\\text{H}_5 + \\text{NaOH} \\xrightarrow{t^\\circ} \\text{CH}_3\\text{COONa} + \\text{C}_2\\text{H}_5\\text{OH}$.',
          },
          {
            title: 'Bước 3: Tính khối lượng hai sản phẩm',
            hint: '$n_{\\text{muối}} = n_{\\text{ethanol}} = 0{,}1\\text{ mol}$.',
            detail: '$m_{\\text{CH}_3\\text{COONa}} = 0{,}1 \\cdot 82 = 8{,}2\\text{ g}$; $\\quad m_{\\text{C}_2\\text{H}_5\\text{OH}} = 0{,}1 \\cdot 46 = 4{,}6\\text{ g}$. (Kiểm tra bảo toàn khối lượng: $8{,}8 + 4{,}0 = 12{,}8 = 8{,}2 + 4{,}6$).',
          },
        ],
        finalAnswer: '$m_{\\text{CH}_3\\text{COONa}} = 8{,}2\\text{ g}$ và $m_{\\text{C}_2\\text{H}_5\\text{OH}} = 4{,}6\\text{ g}$.',
      },
      {
        id: 'ex-hh12-es-2',
        level: 'van_dung',
        title: 'Tính hiệu suất phản ứng ester hóa khi một chất lấy dư',
        problem: 'Đun hồi lưu $12\\text{ g}$ acetic acid ($M = 60$) với $13{,}8\\text{ g}$ ethanol ($M = 46$) có mặt $\\text{H}_2\\text{SO}_4$ đặc làm xúc tác, sau phản ứng tách thu được $13{,}2\\text{ g}$ ethyl acetate ($M = 88$). Tính hiệu suất phản ứng ester hóa.',
        steps: [
          {
            title: 'Bước 1: Tính số mol từng chất tham gia và sản phẩm thực tế',
            hint: 'Quy đổi cả 3 chất sang mol.',
            detail: '$n_{\\text{acid}} = \\frac{12}{60} = 0{,}2\\text{ mol}$; $n_{\\text{alcohol}} = \\frac{13{,}8}{46} = 0{,}3\\text{ mol}$; $n_{\\text{ester}} = \\frac{13{,}2}{88} = 0{,}15\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Chọn chất tính hiệu suất',
            hint: 'Tỉ lệ phản ứng $1 : 1$, so sánh $0{,}2$ với $0{,}3$.',
            detail: 'Vì $n_{\\text{acid}} = 0{,}2 < n_{\\text{alcohol}} = 0{,}3$, ethanol lấy dư nên lượng ester tối đa theo lí thuyết là $0{,}2\\text{ mol}$ (tính theo acetic acid).',
          },
          {
            title: 'Bước 3: Tính hiệu suất phản ứng',
            hint: '$H = \\frac{n_{\\text{thực tế}}}{n_{\\text{lí thuyết}}} \\cdot 100\\%$.',
            detail: '$H = \\frac{0{,}15}{0{,}20} \\cdot 100\\% = 75\\%$.',
          },
        ],
        finalAnswer: 'Hiệu suất phản ứng ester hóa đạt $75\\%$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh12-es-1',
        kind: 'single_choice',
        question: 'Công thức phân tử tổng quát của ester no, đơn chức, mạch hở là:',
        options: ['$\\text{C}_n\\text{H}_{2n+2}\\text{O}_2$ ($n \\ge 2$)', '$\\text{C}_n\\text{H}_{2n}\\text{O}_2$ ($n \\ge 2$)', '$\\text{C}_n\\text{H}_{2n-2}\\text{O}_2$ ($n \\ge 3$)', '$\\text{C}_n\\text{H}_{2n}\\text{O}$ ($n \\ge 2$)'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: không tồn tại hợp chất hữu cơ bền mạch hở có công thức $\\text{C}_n\\text{H}_{2n+2}\\text{O}_2$ chứa nhóm ester (đây là công thức diol no).',
          'Chính xác! Ester no đơn chức mạch hở chứa $1$ liên kết đôi $\\text{C=O}$ và $2$ nguyên tử O nên có dạng $\\text{C}_n\\text{H}_{2n}\\text{O}_2$ với ít nhất $2$ carbon (nhỏ nhất là $\\text{HCOOCH}_3$).',
          'Sai: $\\text{C}_n\\text{H}_{2n-2}\\text{O}_2$ là ester không no có thêm $1$ nối đôi $\\text{C=C}$.',
          'Sai: thiếu $1$ nguyên tử oxygen (đây là công thức aldehyde/ketone no đơn chức).',
        ],
      },
      {
        id: 'cp-hh12-es-2',
        kind: 'true_false_4',
        question: 'Xét chất béo triolein $(\\text{C}_{17}\\text{H}_{33}\\text{COO})_3\\text{C}_3\\text{H}_5$ ($M = 884$). Nhận định tính đúng/sai của 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Triolein là chất béo không no, ở điều kiện thường tồn tại ở trạng thái lỏng.',
            isTrue: true,
            explanation: 'Đúng: Mỗi gốc oleic $\\text{C}_{17}\\text{H}_{33}-$ có $1$ liên kết đôi $\\text{C=C}$ nên triolein là chất béo lỏng.',
          },
          {
            label: 'b',
            text: 'Hydrogen hóa hoàn toàn $1\\text{ mol}$ triolein (xúc tác $\\text{Ni}, t^\\circ$) cần tối đa $3\\text{ mol}$ $\\text{H}_2$ để tạo tristearin rắn.',
            isTrue: true,
            explanation: 'Đúng: Phân tử có $3$ gốc oleic $\\implies$ tổng $3$ nối đôi $\\text{C=C}$, cộng đúng $3\\text{ mol}$ $\\text{H}_2$ thành tristearin $(\\text{C}_{17}\\text{H}_{35}\\text{COO})_3\\text{C}_3\\text{H}_5$.',
          },
          {
            label: 'c',
            text: 'Xà phòng hóa hoàn toàn $1\\text{ mol}$ triolein chỉ cần $1\\text{ mol}$ $\\text{NaOH}$.',
            isTrue: false,
            explanation: 'Sai: Chất béo là **triester** nên $1\\text{ mol}$ triolein phản ứng với đúng **$3\\text{ mol}$ $\\text{NaOH}$**!',
          },
          {
            label: 'd',
            text: 'Sản phẩm của phản ứng xà phòng hóa triolein bằng $\\text{NaOH}$ gồm sodium oleate và glycerol.',
            isTrue: true,
            explanation: 'Đúng: $(\\text{C}_{17}\\text{H}_{33}\\text{COO})_3\\text{C}_3\\text{H}_5 + 3\\text{NaOH} \\xrightarrow{t^\\circ} 3\\text{C}_{17}\\text{H}_{33}\\text{COONa} + \\text{C}_3\\text{H}_5(\\text{OH})_3$.',
          },
        ],
      },
      {
        id: 'cp-hh12-es-3',
        kind: 'short_answer',
        question: 'Ester đơn chức no mạch hở $\\text{C}_4\\text{H}_8\\text{O}_2$ có tất cả bao nhiêu đồng phân cấu tạo ester?',
        acceptedAnswers: ['4', '4 đồng phân'],
        explanation: 'Có đúng $4$ đồng phân ester của $\\text{C}_4\\text{H}_8\\text{O}_2$: $\\text{HCOOCH}_2\\text{CH}_2\\text{CH}_3$, $\\text{HCOOCH(CH}_3)_2$, $\\text{CH}_3\\text{COOC}_2\\text{H}_5$ và $\\text{C}_2\\text{H}_5\\text{COOCH}_3$.',
      },
      {
        id: 'cp-hh12-es-4',
        kind: 'matching',
        question: 'Ghép mỗi hợp chất hữu cơ với tính chất hóa học tiêu biểu:',
        pairs: [
          { left: '$\\text{HCOOCH}_3$ (methyl formate)', right: 'Vừa bị xà phòng hóa, vừa có phản ứng tráng bạc' },
          { left: '$\\text{CH}_3\\text{COOC}_6\\text{H}_5$ (phenyl acetate)', right: 'Phản ứng với $\\text{NaOH}$ tỉ lệ $1 : 2$ tạo $2$ muối và nước' },
          { left: 'Glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$)', right: 'Lên men tạo ethanol và có phản ứng tráng bạc' },
          { left: 'Glycine ($\\text{H}_2\\text{N–CH}_2\\text{–COOH}$)', right: 'Tính lưỡng tính, tác dụng cả $\\text{HCl}$ lẫn $\\text{NaOH}$' },
        ],
        explanation: 'Nhớ công thức nhanh số đồng phân ester no đơn chức mạch hở $\\text{C}_n\\text{H}_{2n}\\text{O}_2$: $2^{n-2}$ (đúng cho $n = 2, 3, 4$).',
      },
    ],
    flashcards: [
      { id: 'fc-hh12-es-1', front: 'Số đồng phân ester no, đơn chức, mạch hở của $\\text{C}_2\\text{H}_4\\text{O}_2$, $\\text{C}_3\\text{H}_6\\text{O}_2$, $\\text{C}_4\\text{H}_8\\text{O}_2$?', back: 'Lần lượt là $1$, $2$ và $4$ đồng phân (quy luật $2^{n-2}$ với $2 \\le n \\le 4$).', tag: 'Đồng phân' },
      { id: 'fc-hh12-es-2', front: 'So sánh nhiệt độ sôi của ester, alcohol và carboxylic acid có phân tử khối gần bằng nhau?', back: 'Ester $<$ Alcohol $<$ Carboxylic acid (do ester không có liên kết hydrogen liên phân tử).', tag: 'Vật lí' },
      { id: 'fc-hh12-es-3', front: 'Tại sao không dùng xà phòng giặt trong nước cứng chứa nhiều $\\text{Ca}^{2+}, \\text{Mg}^{2+}$?', back: 'Vì muối $\\text{RCOONa}$ phản ứng với $\\text{Ca}^{2+}, \\text{Mg}^{2+}$ tạo kết tủa bám lên vải và làm giảm tác dụng giặt rửa.', tag: 'Ứng dụng' },
      { id: 'fc-hh12-es-4', front: 'Phân biệt phản ứng thủy phân ester trong acid và trong kiềm?', back: 'Trong môi trường acid: phản ứng thuận nghịch. Trong môi trường kiềm (xà phòng hóa): phản ứng một chiều hoàn toàn.', tag: 'Cốt lõi' },
    ],
    keyTakeaways: [
      'Ester có nhiệt độ sôi thấp hơn alcohol và acid cùng khối lượng mol vì không tạo được liên kết hydrogen giữa các phân tử.',
      'Phản ứng ester hóa là thuận nghịch (cần $\\text{H}_2\\text{SO}_4$ đặc hút nước), còn phản ứng xà phòng hóa là một chiều hoàn toàn.',
      'Luôn cảnh giác ester của phenol ($R\\text{COOC}_6\\text{H}_4 R\'$) phản ứng với $\\text{NaOH}$ theo tỉ lệ $1 : 2$ và chất béo triglyceride theo tỉ lệ $1 : 3$.',
      'Khi tính hiệu suất ester hóa, luôn chia cho số mol chất lấy ít hơn (chất hết trước).',
    ],
    practiceExamTopic: 'Ester – Lipid và Hợp chất hữu cơ trọng tâm',
    relatedLabIds: [
      'hoa-12-ester-lipid-xa-phong-hoa',
      'hoa-12-can-bang-phan-ung-ester-hoa',
      'hoa-12-glucose-mach-vong-len-men-ethanol',
      'hoa-12-amino-acid-zwitterion-diem-dang-dien',
    ],
  },
];

export const HOA_HOC_LESSONS: CurriculumLesson[] = [
  ...HOA_HOC_THCS_LESSONS,
  ...HOA_HOC_CORE_LESSONS,
  ...HOA_HOC_THPT_IMPORT_LESSONS,
].sort((a, b) => {
  if (a.grade !== b.grade) return a.grade - b.grade;
  if (a.chapterOrder !== b.chapterOrder) return a.chapterOrder - b.chapterOrder;
  return a.lessonOrder - b.lessonOrder;
});
