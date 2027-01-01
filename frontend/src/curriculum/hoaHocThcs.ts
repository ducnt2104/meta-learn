import type { CurriculumLesson } from './types';

/**
 * MetaLearn AI — Hóa học THCS (Khoa học Tự nhiên 6–9, GDPT 2018).
 * 10 chuyên đề nền tảng mới (Lớp 6: 3, Lớp 7: 2, Lớp 8: 2, Lớp 9: 3)
 * kết hợp cùng chuyên đề Kim loại & Phi kim (Lớp 9) trong hoaHoc.ts.
 *
 * Quy chuẩn khoa học & sư phạm:
 * - 100% danh pháp IUPAC GDPT 2018 (Acid, Oxygen, Sodium, Magnesium, Ethanol, Glucose...).
 * - Điều kiện chuẩn (đkc): 25°C, 1 bar → 24,79 L/mol.
 * - Thang pH chuẩn hóa thống nhất 0–14.
 */
export const HOA_HOC_THCS_LESSONS: CurriculumLesson[] = [
  // =========================================================================
  // LỚP 6 — 3 CHỦ ĐỀ
  // =========================================================================
  {
    id: 'cur-hoahoc-06-oxygen-va-khong-khi',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 6,
    educationLevel: 'THCS',
    chapter: 'Oxygen và Không khí',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Oxygen, Thành phần Không khí, Tam giác lửa và Bảo vệ bầu khí quyển',
    subtitle: 'Khám phá tính chất vật lí và vai trò sống còn của khí Oxygen, tỉ lệ 78%–21%–1% của không khí và cách phòng chống ô nhiễm khí quyển',
    level: 'co_ban',
    estimatedMinutes: 16,
    tags: ['oxygen', 'không khí', 'tam giác lửa', 'ô nhiễm không khí', 'lớp 6'],
    warmup: {
      hookQuestion: 'Tại sao khi quạt nhẹ vào bếp củi đang âm ỉ thì ngọn lửa bùng cháy sáng rực, còn khi úp kín chiếc cốc thủy tinh lên cây nến đang cháy thì chỉ vài giây sau nến tắt hẳn?',
      realWorldContext: 'Mọi ngọn lửa đều cần khí **oxygen** ($\\text{O}_2$) để duy trì phản ứng cháy. Không chỉ giúp đốt cháy nhiên liệu, oxygen còn là khí thiết yếu cho quá trình hô hấp của con người và sinh vật — não người chỉ cần thiếu oxygen khoảng $4\\text{–}5$ phút đã có thể tổn thương nghiêm trọng.',
      quickTakeaway: 'Oxygen ($\\text{O}_2$) là khí không màu, không mùi, không vị, nặng hơn không khí, ít tan trong nước; không khí sạch gồm khoảng **$78\\%$ nitrogen, $21\\%$ oxygen và $1\\%$ khí khác**.',
    },
    sections: [
      {
        id: 'sec-hh6-o2-tinh-chat',
        heading: '1. Tính chất vật lí và Vai trò sống còn của Oxygen',
        body: 'Ở điều kiện thường, **oxygen** ($\\text{O}_2$) là chất khí không màu, không mùi, không vị, **nặng hơn không khí** ($M_{\\text{O}_2} = 32 > 29$) và **ít tan trong nước** (ở $20^\\circ\\text{C}$ và $1\\text{ atm}$, $1\\text{ L}$ nước chỉ hòa tan được khoảng $31\\text{ mL}$ khí oxygen).\n\nHai vai trò cốt lõi của oxygen:\n1. **Duy trì sự sống (hô hấp)**: Con người, động vật và thực vật đều cần oxygen để hô hấp. Thợ lặn, phi hành gia, lính cứu hỏa và bệnh nhân khó thở phải dùng bình nén khí oxygen; các đầm nuôi tôm cá lắp guồng quạt nước để tăng lượng oxygen hòa tan.\n2. **Duy trì sự cháy**: Sự cháy chỉ xảy ra và duy trì khi có đủ **3 yếu tố của Tam giác lửa**: (1) Chất cháy (nhiên liệu), (2) Nguồn nhiệt đủ đạt nhiệt độ cháy, và (3) Khí Oxygen. Chỉ cần loại bỏ **một trong ba cạnh** là ngọn lửa sẽ tắt!',
        callouts: [
          {
            kind: 'intuition',
            title: 'Thí nghiệm que đóm tàn đỏ nhận biết khí Oxygen',
            content: 'Khi đưa que đóm còn tàn đỏ vào bình chứa khí oxygen tinh khiết ($100\\%$), que đóm **bùng cháy sáng rực** ngay lập tức vì mật độ phân tử $\\text{O}_2$ cao gấp gần $5$ lần so với không khí ($21\\%$).',
          },
          {
            kind: 'trap',
            title: 'Bẫy hiểu nhầm: Oxygen có phải là chất cháy không?',
            content: '**KHÔNG!** Oxygen **duy trì sự cháy** nhưng bản thân khí oxygen không tự cháy. Để dập tắt đám cháy xăng dầu trên mặt nước, không dội nước (xăng nhẹ hơn nước sẽ nổi lên lan rộng) mà dùng cát, bình bọt hoặc chăn ướt trùm kín để **cách li oxygen**.',
          },
        ],
      },
      {
        id: 'sec-hh6-khong-khi',
        heading: '2. Thành phần Không khí và Chu trình Oxygen – Carbon dioxide',
        body: 'Không khí là một **hỗn hợp khí** có tỉ lệ thể tích gần đúng rất ổn định ở tầng đối lưu:\n- **$\\approx 78\\%$ Nitrogen ($\\text{N}_2$)**: Làm dịu sự cháy (nếu không khí toàn oxygen thì mọi tia lửa nhỏ đều bùng cháy dữ dội) và là nguồn cung cấp dưỡng chất cho sinh vật nhờ vi khuẩn cố định đạm.\n- **$\\approx 21\\%$ Oxygen ($\\text{O}_2$)**: Duy trì sự hô hấp và sự cháy.\n- **$\\approx 1\\%$ các khí khác**: Carbon dioxide ($\\text{CO}_2$, khoảng $0{,}03\\text{–}0{,}04\\%$, cần thiết cho thực vật quang hợp), hơi nước (tạo sương mù, mây, mưa, điều hòa khí hậu), khí hiếm ($\\text{Ar, Ne}\\dots$) và bụi mịn.',
        comparisonTable: {
          headers: ['Thành phần không khí', 'Tỉ lệ thể tích xấp xỉ', 'Vai trò chính trong tự nhiên & đời sống'],
          rows: [
            ['Nitrogen ($\\text{N}_2$)', '$78\\%$', 'Làm dịu tốc độ cháy; sản xuất phân đạm, nitrogen lỏng làm lạnh sâu'],
            ['Oxygen ($\\text{O}_2$)', '$21\\%$', 'Duy trì hô hấp sinh vật và sự đốt cháy nhiên liệu'],
            ['Carbon dioxide ($\\text{CO}_2$), hơi nước, khí hiếm', '$1\\%$', '$\\text{CO}_2$ giúp cây quang hợp; hơi nước tạo mây mưa, sương mù'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Thí nghiệm chứng minh Oxygen chiếm khoảng $1/5$ thể tích không khí',
            content: 'Úp ống thủy tinh chia vạch lên ngọn nến đang cháy trong chậu nước màu. Khi nến cháy hết phần oxygen bên trong, mực nước dâng lên chiếm đúng khoảng **$\\frac{1}{5} = 20\\% \\approx 21\\%$** thể tích ban đầu của cột khí.',
            copyableFormula: 'V_{\\text{O}_2} \\approx \\frac{1}{5} V_{\\text{không khí}} \\approx 21\\% V_{\\text{không khí}}',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi thành phần khí hoặc hiện tượng với vai trò/giải thích đúng',
          pairs: [
            { left: 'Nitrogen ($78\\%$)', right: 'Khí chiếm tỉ lệ thể tích lớn nhất trong không khí' },
            { left: 'Oxygen ($21\\%$)', right: 'Làm que đóm còn tàn đỏ bùng cháy, duy trì hô hấp' },
            { left: 'Carbon dioxide ($\\text{CO}_2$)', right: 'Nguyên liệu cho cây xanh quang hợp tạo $\\text{O}_2$' },
            { left: 'Hơi nước trong không khí', right: 'Ngưng tụ khi gặp lạnh tạo sương mù buổi sáng sớm' },
          ],
        },
      },
      {
        id: 'sec-hh6-o-nhiem-khong-khi',
        heading: '3. Ô nhiễm không khí và Biện pháp bảo vệ bầu khí quyển',
        body: '**Ô nhiễm không khí** là sự thay đổi thành phần không khí do khói, bụi mịn ($\\text{PM}_{2.5}$) và các khí độc ($\\text{SO}_2, \\text{NO}_2, \\text{CO}$) gây mùi khó chịu, giảm tầm nhìn và tổn hại sức khỏe hệ hô hấp.\n\n- **Nguồn tự nhiên**: Núi lửa phun trào, cháy rừng tự nhiên, bão cát.\n- **Nguồn nhân tạo**: Khí thải phương tiện giao thông, ống khói nhà máy nhiệt điện/công nghiệp, đốt rác thải và rơm rạ bừa bãi.\n- **Hệ quả nghiêm trọng**: Khí $\\text{SO}_2$ và $\\text{NO}_2$ hòa tan trong nước mưa tạo **mưa acid** phá hủy cây cối, công trình đá vôi; lượng $\\text{CO}_2$ dư thừa tăng cường **hiệu ứng nhà kính** làm Trái Đất nóng lên.',
        callouts: [
          {
            kind: 'tip',
            title: '4 hành động thiết thực bảo vệ môi trường không khí',
            content: '1) Trồng nhiều cây xanh (hấp thụ $\\text{CO}_2$, nhả $\\text{O}_2$, chắn bụi).\n2) Ưu tiên xe đạp, đi bộ, phương tiện công cộng hoặc xe điện.\n3) Không đốt rác, rơm rạ ngoài trời; xử lí khí thải nhà máy trước khi thải ra môi trường.\n4) Tiết kiệm điện và chuyển sang năng lượng tái tạo (mặt trời, gió).',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh6-o2-1',
        level: 'co_ban',
        title: 'Tính thể tích khí Oxygen và Nitrogen trong một phòng học',
        problem: 'Một phòng học có thể tích không khí là $200\\text{ m}^3$. Biết không khí gồm khoảng $21\\%$ thể tích oxygen và $78\\%$ thể tích nitrogen. Tính thể tích khí oxygen và khí nitrogen có trong phòng học đó.',
        steps: [
          {
            title: 'Bước 1: Tính thể tích khí Oxygen ($21\\%$)',
            hint: 'Lấy tổng thể tích không khí nhân với $21\\%$.',
            detail: '$V_{\\text{O}_2} = 200 \\cdot \\frac{21}{100} = 42\\text{ m}^3$.',
          },
          {
            title: 'Bước 2: Tính thể tích khí Nitrogen ($78\\%$)',
            hint: 'Lấy tổng thể tích không khí nhân với $78\\%$.',
            detail: '$V_{\\text{N}_2} = 200 \\cdot \\frac{78}{100} = 156\\text{ m}^3$.',
          },
          {
            title: 'Bước 3: Kiểm tra phần khí còn lại ($1\\%$)',
            hint: 'Tổng các thành phần phải bằng $200\\text{ m}^3$.',
            detail: 'Thể tích các khí khác: $200 - 42 - 156 = 2\\text{ m}^3$ (đúng bằng $1\\%$).',
          },
        ],
        finalAnswer: '$V_{\\text{O}_2} = 42\\text{ m}^3$ và $V_{\\text{N}_2} = 156\\text{ m}^3$.',
      },
      {
        id: 'ex-hh6-o2-2',
        level: 'van_dung',
        title: 'Vận dụng Tam giác lửa giải thích tình huống dập lửa thực tế',
        problem: 'Giải thích vì sao: (a) Khi muốn dập tắt ngọn lửa đèn cồn trong phòng thí nghiệm, người ta đậy nắp đèn cồn chứ không thổi mạnh? (b) Khi chạy guồng quạt nước ở ao nuôi tôm vào ban đêm, cá tôm không bị nổi đầu ngạt khí?',
        steps: [
          {
            title: 'Bước 1: Phân tích tình huống (a) bằng mô hình Tam giác lửa',
            hint: 'Đậy nắp đèn cồn cắt đứt yếu tố nào trong 3 cạnh của tam giác lửa?',
            detail: 'Đậy nắp ngăn không cho khí **oxygen** bên ngoài tiếp xúc với bấc đèn nên lửa tắt an toàn ngay lập tức. Nếu thổi mạnh, hơi cồn dễ cháy có thể văng ra ngoài gây bỏng hoặc lan lửa.',
          },
          {
            title: 'Bước 2: Phân tích tình huống (b) bằng tính chất ít tan của Oxygen',
            hint: 'Ban đêm thực vật thủy sinh không quang hợp mà cùng hô hấp với cá tôm.',
            detail: 'Oxygen ít tan trong nước ($\\approx 31\\text{ mL/L}$ ở $20^\\circ\\text{C}$). Guồng quạt khuấy động mặt nước giúp tăng diện tích tiếp xúc giữa không khí và nước, hòa tan thêm $\\text{O}_2$ cho tôm cá hô hấp.',
          },
        ],
        finalAnswer: '(a) Đậy nắp để cách li oxygen; (b) Quạt nước để tăng lượng khí oxygen hòa tan vào nước.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh6-o2-1',
        kind: 'single_choice',
        question: 'Tính chất vật lí nào sau đây mô tả ĐÚNG về khí oxygen ở điều kiện thường?',
        options: [
          'Khí màu vàng lục, mùi hắc, nhẹ hơn không khí',
          'Khí không màu, không mùi, không vị, nặng hơn không khí và ít tan trong nước',
          'Khí không màu, không mùi, nhẹ hơn không khí và tan vô hạn trong nước',
          'Khí màu xanh nhạt, mùi thơm, nặng hơn không khí',
        ],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Khí màu vàng lục, mùi hắc là chlorine ($\\text{Cl}_2$), không phải oxygen.',
          'Chính xác! Oxygen không màu, không mùi, không vị, nặng hơn không khí ($32 > 29$) và ít tan trong nước.',
          'Sai: Oxygen nặng hơn không khí và chỉ tan rất ít trong nước ($\\sim 31\\text{ mL/L}$ ở $20^\\circ\\text{C}$).',
          'Sai: Ở điều kiện thường oxygen là khí không màu, không mùi (chỉ hóa lỏng ở $-183^\\circ\\text{C}$ mới có màu xanh nhạt).',
        ],
      },
      {
        id: 'cp-hh6-o2-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 phát biểu về thành phần không khí và bảo vệ môi trường:',
        statements: [
          {
            label: 'a',
            text: 'Nitrogen chiếm khoảng $78\\%$ thể tích không khí sạch.',
            isTrue: true,
            explanation: 'Đúng: Không khí gồm $\\approx 78\\%\\text{ N}_2$, $21\\%\\text{ O}_2$ và $1\\%$ khí khác.',
          },
          {
            label: 'b',
            text: 'Hiện tượng sương mù vào sáng sớm chứng tỏ trong không khí có chứa hơi nước.',
            isTrue: true,
            explanation: 'Đúng: Hơi nước gặp không khí lạnh ngưng tụ thành các hạt nước li ti lơ lửng tạo sương mù.',
          },
          {
            label: 'c',
            text: 'Núi lửa phun trào và cháy rừng tự nhiên là các nguồn gây ô nhiễm không khí do con người tạo ra.',
            isTrue: false,
            explanation: 'Sai: Núi lửa phun trào và cháy rừng tự nhiên là nguồn ô nhiễm **tự nhiên**, không phải do con người.',
          },
          {
            label: 'd',
            text: 'Trồng nhiều cây xanh giúp giảm lượng $\\text{CO}_2$, bổ sung $\\text{O}_2$ và giữ lại bụi mịn.',
            isTrue: true,
            explanation: 'Đúng: Cây xanh quang hợp hấp thụ $\\text{CO}_2$, giải phóng $\\text{O}_2$ và tán lá giúp lọc bụi.',
          },
        ],
      },
      {
        id: 'cp-hh6-o2-3',
        kind: 'short_answer',
        question: 'Trong $100\\text{ L}$ không khí sạch, thể tích khí oxygen xấp xỉ bằng bao nhiêu lít?',
        acceptedAnswers: ['21', '21 L', '21 lít', '21l'],
        unit: 'L',
        explanation: 'Oxygen chiếm khoảng $21\\%$ thể tích không khí, nên $V_{\\text{O}_2} \\approx 100 \\cdot 21\\% = 21\\text{ L}$.',
      },
      {
        id: 'cp-hh6-o2-4',
        kind: 'matching',
        question: 'Ghép mỗi tình huống thực tế với nguyên lí khoa học tương ứng:',
        pairs: [
          { left: 'Quạt gió vào bếp than đang cháy', right: 'Cung cấp thêm khí oxygen để duy trì sự cháy mạnh hơn' },
          { left: 'Trùm chăn ướt lên đám cháy nhỏ', right: 'Ngăn cách chất cháy với oxygen và hạ nhiệt độ' },
          { left: 'Thợ lặn mang bình nén khí dưới biển', right: 'Cung cấp oxygen cho quá trình hô hấp dưới nước' },
          { left: 'Khí thải $\\text{SO}_2$ từ nhà máy hòa tan vào nước mưa', right: 'Gây ra hiện tượng mưa acid phá hại cây cối và công trình' },
        ],
        explanation: 'Hiểu đúng vai trò của oxygen và thành phần không khí giúp xử lí an toàn sự cố cháy nổ và bảo vệ môi trường.',
      },
    ],
    flashcards: [
      { id: 'fc-hh6-o2-1', front: 'Tỉ lệ thể tích các khí chính trong không khí sạch?', back: '$\\approx 78\\%$ Nitrogen ($\\text{N}_2$), $\\approx 21\\%$ Oxygen ($\\text{O}_2$), $\\approx 1\\%$ các khí khác ($\\text{CO}_2$, hơi nước, khí hiếm).', tag: 'Không khí' },
      { id: 'fc-hh6-o2-2', front: '3 yếu tố tạo nên "Tam giác lửa" là gì?', back: '1) Chất cháy (nhiên liệu), 2) Nguồn nhiệt đạt nhiệt độ cháy, 3) Khí Oxygen ($\\text{O}_2$). Thiếu 1 yếu tố lửa sẽ tắt.', tag: 'Sự cháy' },
      { id: 'fc-hh6-o2-3', front: 'Cách đơn giản nhận biết bình đựng khí Oxygen trong phòng thí nghiệm?', back: 'Đưa que đóm còn tàn đỏ vào bình $\\to$ que đóm bùng cháy sáng rực.', tag: 'Thí nghiệm' },
      { id: 'fc-hh6-o2-4', front: 'Khí nào gây mưa acid và khí nào chủ yếu gây hiệu ứng nhà kính?', back: '$\\text{SO}_2, \\text{NO}_2$ gây mưa acid; $\\text{CO}_2$ dư thừa tăng cường hiệu ứng nhà kính làm Trái Đất nóng lên.', tag: 'Môi trường' },
    ],
    keyTakeaways: [
      'Oxygen không màu, không mùi, không vị, nặng hơn không khí, ít tan trong nước; duy trì sự sống (hô hấp) và sự cháy.',
      'Không khí là hỗn hợp gồm khoảng $78\\%$ nitrogen, $21\\%$ oxygen và $1\\%$ khí khác ($\\text{CO}_2$, hơi nước, khí hiếm).',
      'Muốn dập tắt đám cháy, cần phá vỡ Tam giác lửa bằng cách loại bỏ ít nhất một yếu tố: cách li oxygen, hạ nhiệt độ hoặc loại chất cháy.',
      'Giảm khí thải giao thông/công nghiệp và trồng cây xanh là giải pháp cốt lõi chống ô nhiễm không khí.',
    ],
    practiceExamTopic: 'Oxygen và Không khí lớp 6',
    relatedLabIds: [
      'hoa-6-nong-do-phan-tram-do-tan',
      'hoa-8-thang-ph-chi-thi-axit-bazo',
    ],
  },
  {
    id: 'cur-hoahoc-06-vat-lieu-nhien-lieu-nguyen-lieu-thuc-pham',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 6,
    educationLevel: 'THCS',
    chapter: 'Một số Vật liệu, Nhiên liệu, Nguyên liệu, Lương thực – Thực phẩm',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Vật liệu, Nhiên liệu, Nguyên liệu và Lương thực – Thực phẩm',
    subtitle: 'Phân biệt chính xác 4 nhóm tài nguyên thiết yếu của đời sống, thực hành mô hình kinh tế tuần hoàn 3R và nguyên tắc dinh dưỡng cân bằng',
    level: 'co_ban',
    estimatedMinutes: 17,
    tags: ['vật liệu', 'nhiên liệu', 'nguyên liệu', '3R', 'dinh dưỡng', 'lớp 6'],
    warmup: {
      hookQuestion: 'Từ một tảng đá vôi ngoài tự nhiên đến bao xi măng xây nhà, từ bình gas đun nấu đến bát cơm hằng ngày — đâu là Nguyên liệu, đâu là Vật liệu, đâu là Nhiên liệu và đâu là Lương thực?',
      realWorldContext: 'Mọi sản phẩm xung quanh chúng ta đều bắt nguồn từ tài nguyên thiên nhiên. Phân biệt rõ bản chất và tính chất từng nhóm giúp con người lựa chọn vật liệu bền an toàn, tiết kiệm năng lượng (an ninh năng lượng) và bảo vệ sức khỏe qua chế độ ăn khoa học.',
      quickTakeaway: '**Nguyên liệu** là đầu vào tự nhiên chưa qua chế biến; **Vật liệu** dùng chế tạo sản phẩm; **Nhiên liệu** cháy sinh nhiệt/ánh sáng; **Lương thực – thực phẩm** cung cấp năng lượng và dưỡng chất nuôi cơ thể.',
    },
    sections: [
      {
        id: 'sec-hh6-vat-lieu-3r',
        heading: '1. Vật liệu thông dụng và Mô hình sử dụng bền vững 3R',
        body: '**Vật liệu** là chất hoặc hỗn hợp một số chất được con người dùng làm đầu vào trong quá trình sản xuất ra vật dụng, công trình. Việc chọn vật liệu phụ thuộc chặt chẽ vào tính chất đặc trưng của nó:\n- **Kim loại** (đồng, nhôm, sắt): Dẫn điện và dẫn nhiệt tốt, có ánh kim, nhưng dễ bị ăn mòn/gỉ sét nếu không bảo vệ.\n- **Nhựa**: Nhẹ, cách điện, dẫn nhiệt kém, không thấm nước, bền nhưng khó phân hủy tự nhiên.\n- **Cao su**: Tính **đàn hồi** cao, không thấm nước, cách điện và cách nhiệt tốt.\n- **Thủy tinh**: Trong suốt, không tác dụng với nhiều hóa chất thông thường, nhưng giòn và dễ vỡ.\n- **Gốm sứ**: Cứng, bền với môi trường và chịu nhiệt tốt.\n\nĐể phát triển bền vững, cần áp dụng **mô hình 3R**: **Reduce** (Giảm thiểu) – **Reuse** (Tái sử dụng) – **Recycle** (Tái chế).',
        comparisonTable: {
          headers: ['Vật liệu', 'Tính chất nổi bật', 'Ứng dụng phổ biến'],
          rows: [
            ['Kim loại ($\\text{Cu, Al, Fe}$)', 'Dẫn điện/nhiệt tốt, có ánh kim, bền cơ học', 'Lõi dây điện, nồi nấu, khung cầu thép'],
            ['Nhựa', 'Nhẹ, cách điện, cách nhiệt, chống thấm', 'Vỏ dây điện, ống nước, đồ gia dụng'],
            ['Cao su', 'Đàn hồi vượt trội, không thấm nước, cách điện', 'Lốp xe, dây chun, găng tay cách điện'],
            ['Thủy tinh', 'Trong suốt, bền hóa chất, dễ vỡ', 'Cửa kính, chai lọ, dụng cụ thí nghiệm'],
            ['Gốm', 'Cứng, chịu nhiệt tốt, không bị gỉ', 'Bát đĩa, gạch ngói, sứ cách điện'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Nhớ chuẩn 3 chữ R trong bảo vệ môi trường',
            content: '**Reduce** (giảm dùng túi nilon, đồ nhựa dùng 1 lần) $\\to$ **Reuse** (dùng lại chai thủy tinh, túi vải) $\\to$ **Recycle** (phân loại rác nhựa, giấy, kim loại để tái chế thành vật liệu mới).',
          },
        ],
      },
      {
        id: 'sec-hh6-nhien-lieu-nguyen-lieu',
        heading: '2. Nhiên liệu (An ninh năng lượng) và Nguyên liệu tự nhiên',
        body: '**Nhiên liệu** (chất đốt) là những chất khi cháy giải phóng năng lượng dưới dạng nhiệt và ánh sáng. Có thể phân loại theo trạng thái (**rắn**: củi, than đá; **lỏng**: xăng, dầu hỏa; **khí**: gas, khí thiên nhiên, biogas) hoặc theo nguồn gốc (**nhiên liệu hóa thạch** không tái tạo như than đá, dầu mỏ, khí tự nhiên; **nhiên liệu tái tạo / sinh học** như biogas $\\text{CH}_4$, xăng sinh học E5).\n\nĐể đốt nhiên liệu **an toàn và hiệu quả**, cần cung cấp đủ khí oxygen, tăng diện tích tiếp xúc (chẻ nhỏ củi, tạo lỗ cho than tổ ong) và điều chỉnh lượng nhiên liệu vừa đủ.\n\n**Nguyên liệu** là vật liệu tự nhiên (vật liệu thô) chưa qua xử lí và cần chuyển hóa để tạo ra sản phẩm: **đá vôi** ($\\text{CaCO}_3$) sản xuất xi măng và vôi sống; **quặng bauxite** sản xuất nhôm; **quặng hematite** luyện gang thép; **nước biển** sản xuất muối ăn.',
        callouts: [
          {
            kind: 'intuition',
            title: 'Chu trình Biogas — Biến chất thải thành năng lượng xanh',
            content: 'Phân chuồng và rác thải hữu cơ đưa vào hầm ủ kín kỵ khí được vi sinh vật phân hủy sinh ra khí **methane ($\\text{CH}_4$)** dùng để đun nấu, phát điện — vừa giảm ô nhiễm môi trường nông thôn, vừa tiết kiệm chi phí nhiên liệu!',
          },
          {
            kind: 'trap',
            title: 'Bẫy nhầm lẫn giữa Nguyên liệu và Vật liệu',
            content: '**Đá vôi** khai thác từ núi là **nguyên liệu** thô; sau khi nung và phối trộn thành **xi măng, gạch, bê tông** thì đó là **vật liệu** xây dựng! Tương tự, **quặng sắt** là nguyên liệu, còn **thép thành phẩm** là vật liệu.',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Phân loại nhanh Vật liệu – Nhiên liệu – Nguyên liệu – Lương thực',
          pairs: [
            { left: 'Đá vôi, quặng bauxite, nước biển', right: 'Nguyên liệu tự nhiên (vật liệu thô)' },
            { left: 'Thủy tinh, cao su, thép, gốm sứ', right: 'Vật liệu chế tạo sản phẩm' },
            { left: 'Than đá, xăng, khí gas, biogas', right: 'Nhiên liệu (chất đốt tỏa nhiệt)' },
            { left: 'Gạo, ngô, khoai, sắn', right: 'Lương thực giàu tinh bột (carbohydrate)' },
          ],
        },
      },
      {
        id: 'sec-hh6-luong-thuc-thuc-pham',
        heading: '3. Lương thực, Thực phẩm và Bảo quản an toàn',
        body: '- **Lương thực** là thức ăn chứa hàm lượng lớn **tinh bột (carbohydrate)** cung cấp nguồn năng lượng chính cho cơ thể: gạo, lúa mì, ngô, khoai, sắn.\n- **Thực phẩm** rộng hơn, cung cấp đầy đủ 4 nhóm dưỡng chất thiết yếu: **Carbohydrate** (bột đường — tạo năng lượng), **Protein** (chất đạm trong thịt, cá, trứng, sữa, đậu — xây dựng tế bào và cơ bắp), **Lipid** (chất béo trong dầu thực vật, mỡ — dự trữ năng lượng, hòa tan vitamin) và **Vitamin – Khoáng chất** (rau củ, trái cây — tăng cường miễn dịch).\n- **Bảo quản thực phẩm**: Vi khuẩn và nấm mốc phát triển mạnh trong môi trường ấm và ẩm, gây ôi thiu và ngộ độc. Các phương pháp bảo quản phổ biến là làm lạnh/đông lạnh, phơi/sấy khô, hút chân không, ướp muối hoặc ngâm đường.',
        callouts: [
          {
            kind: 'formula',
            title: 'Phản ứng nhận biết Đá vôi (Nguyên liệu chứa $\\text{CaCO}_3$)',
            content: 'Nhỏ vài giọt hydrochloric acid ($\\text{HCl}$) lên mảnh đá vôi thấy sủi bọt khí không màu $\\text{CO}_2$: $$\\text{CaCO}_3 + 2\\text{HCl} \\rightarrow \\text{CaCl}_2 + \\text{H}_2\\text{O} + \\text{CO}_2\\uparrow$$',
            copyableFormula: '\\text{CaCO}_3 + 2\\text{HCl} \\rightarrow \\text{CaCl}_2 + \\text{H}_2\\text{O} + \\text{CO}_2\\uparrow',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh6-vl-1',
        level: 'co_ban',
        title: 'Lựa chọn vật liệu tối ưu cho dây dẫn điện và tay cầm chảo nấu ăn',
        problem: 'Giải thích vì sao dây điện gia đình có lõi làm bằng kim loại đồng ($\\text{Cu}$) còn vỏ bọc bên ngoài làm bằng nhựa PVC; tương tự, thân chảo nấu ăn làm bằng kim loại nhưng tay cầm lại bọc nhựa chịu nhiệt hoặc gỗ?',
        steps: [
          {
            title: 'Bước 1: Phân tích yêu cầu vật lí của dây dẫn điện',
            hint: 'Dây điện vừa phải truyền dòng điện tốt bên trong, vừa phải an toàn cho người chạm vào bên ngoài.',
            detail: 'Đồng là kim loại **dẫn điện rất tốt** (chỉ sau bạc) và dẻo dễ kéo sợi nên làm lõi dẫn điện. Nhựa PVC **cách điện, chống thấm và dẻo** nên bọc bên ngoài bảo vệ chống điện giật.',
          },
          {
            title: 'Bước 2: Phân tích yêu cầu truyền nhiệt của chảo nấu ăn',
            hint: 'Thân chảo cần truyền nhiệt nhanh cho thức ăn, còn tay cầm không được làm bỏng tay.',
            detail: 'Kim loại (nhôm, thép không gỉ) **dẫn nhiệt tốt** giúp nấu chín thức ăn nhanh; nhựa chịu nhiệt và gỗ **dẫn nhiệt kém** giúp người nấu cầm nắm an toàn không bị bỏng.',
          },
        ],
        finalAnswer: 'Phối hợp vật liệu dẫn điện/nhiệt tốt (kim loại) với vật liệu cách điện/nhiệt (nhựa, gỗ) theo đúng công năng.',
      },
      {
        id: 'ex-hh6-vl-2',
        level: 'van_dung',
        title: 'Đánh giá an toàn sử dụng nhiên liệu và xử lí thực phẩm hỏng',
        problem: 'Một gia đình phát hiện mùi gas nồng nặc trong bếp kín. Cần thực hiện các bước xử lí theo thứ tự an toàn nào? Ngoài ra, vì sao bánh mì để ngoài không khí ẩm 5 ngày dễ xuất hiện mốc xanh và tuyệt đối không nên cắt bỏ phần mốc rồi ăn tiếp?',
        steps: [
          {
            title: 'Bước 1: Xử lí khẩn cấp khi rò rỉ khí gas',
            hint: 'Tuyệt đối tránh tia lửa điện (không bật công tắc đèn, quạt, điện thoại).',
            detail: '1) Khóa ngay van bình gas; 2) Mở toàn bộ cửa sổ, cửa chính cho thoáng khí; 3) Tuyệt đối KHÔNG bật/tắt công tắc điện hay bật lửa vì tia lửa nhỏ có thể kích nổ hỗn hợp khí gas – không khí; 4) Rời khỏi phòng và gọi kỹ thuật viên kiểm tra.',
          },
          {
            title: 'Bước 2: Giải thích nguyên tắc an toàn với thực phẩm mốc',
            hint: 'Sợi nấm mốc và độc tố không chỉ nằm ở bề mặt có màu.',
            detail: 'Bánh mì mềm xốp để nơi ẩm là môi trường lí tưởng cho nấm mốc sinh sôi. Hệ sợi nấm và độc tố vi nấm (như aflatoxin) đã lan sâu vào bên trong phần bánh trông còn sạch nên phải bỏ toàn bộ.',
          },
        ],
        finalAnswer: 'Khóa van gas – mở cửa thông gió – cấm tia lửa điện; loại bỏ hoàn toàn thực phẩm đã nhiễm mốc.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh6-vl-1',
        kind: 'single_choice',
        question: 'Vật liệu nào sau đây có tính đàn hồi cao, không thấm nước và cách điện tốt?',
        options: ['Thủy tinh', 'Gốm sứ', 'Cao su', 'Kim loại'],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Thủy tinh trong suốt nhưng cứng và giòn, không có tính đàn hồi.',
          'Sai: Gốm sứ cứng và chịu nhiệt nhưng giòn, không đàn hồi.',
          'Chính xác! Cao su nổi bật nhờ tính đàn hồi cao, không thấm nước và cách điện tốt.',
          'Sai: Kim loại dẫn điện tốt và có tính dẻo (biến dạng giữ nguyên hình dáng), không có tính đàn hồi như cao su.',
        ],
      },
      {
        id: 'cp-hh6-vl-2',
        kind: 'true_false_4',
        question: 'Nhận định tính đúng/sai của 4 phát biểu về nhiên liệu, nguyên liệu và thực phẩm:',
        statements: [
          {
            label: 'a',
            text: 'Than đá, dầu mỏ và khí thiên nhiên đều thuộc nhóm nhiên liệu hóa thạch không tái tạo.',
            isTrue: true,
            explanation: 'Đúng: Chúng hình thành qua hàng triệu năm từ xác sinh vật cổ đại và có trữ lượng hữu hạn.',
          },
          {
            label: 'b',
            text: 'Nước biển là nguyên liệu tự nhiên quan trọng để sản xuất muối ăn ($\\text{NaCl}$).',
            isTrue: true,
            explanation: 'Đúng: Làm bay hơi nước biển trên ruộng muối thu được muối ăn.',
          },
          {
            label: 'c',
            text: 'Trong mô hình 3R, chữ "Recycle" có nghĩa là giảm thiểu lượng đồ nhựa mua mới.',
            isTrue: false,
            explanation: 'Sai: Giảm thiểu là **Reduce**; còn **Recycle** nghĩa là **tái chế** chất thải thành vật liệu mới.',
          },
          {
            label: 'd',
            text: 'Thịt, cá, trứng, sữa và các loại đậu là nguồn cung cấp giàu chất đạm (protein) cho cơ thể.',
            isTrue: true,
            explanation: 'Đúng: Protein cấu tạo tế bào, cơ bắp và enzyme thiết yếu.',
          },
        ],
      },
      {
        id: 'cp-hh6-vl-3',
        kind: 'short_answer',
        question: 'Khí cháy chính được tạo ra từ hầm ủ chất thải hữu cơ Biogas có công thức hóa học là gì?',
        acceptedAnswers: ['CH4', 'ch4', 'Methane', 'methane'],
        explanation: 'Vi sinh vật phân hủy kỵ khí chất thải hữu cơ sinh ra khí methane ($\\text{CH}_4$) dễ cháy, tỏa nhiệt lớn.',
      },
      {
        id: 'cp-hh6-vl-4',
        kind: 'matching',
        question: 'Ghép mỗi nguyên liệu tự nhiên với sản phẩm công nghiệp chủ yếu tạo thành:',
        pairs: [
          { left: 'Đá vôi ($\\text{CaCO}_3$)', right: 'Sản xuất xi măng và vôi sống' },
          { left: 'Quặng bauxite', right: 'Sản xuất kim loại nhôm ($\\text{Al}$)' },
          { left: 'Quặng hematite', right: 'Luyện gang và thép (sắt)' },
          { left: 'Nước biển', right: 'Sản xuất muối ăn ($\\text{NaCl}$)' },
        ],
        explanation: 'Khai thác nguyên liệu tự nhiên cần theo quy hoạch hợp lí kết hợp tái chế để tránh cạn kiệt tài nguyên.',
      },
    ],
    flashcards: [
      { id: 'fc-hh6-vl-1', front: 'Ý nghĩa của mô hình 3R trong sử dụng vật liệu bền vững?', back: '**Reduce** (Giảm thiểu) – **Reuse** (Tái sử dụng) – **Recycle** (Tái chế).', tag: '3R' },
      { id: 'fc-hh6-vl-2', front: 'Phân biệt nhanh Nguyên liệu và Vật liệu?', back: '**Nguyên liệu** là vật liệu thô tự nhiên chưa xử lí (đá vôi, quặng, dầu thô); **Vật liệu** đã qua chế biến để chế tạo đồ vật/công trình (xi măng, thép, nhựa).', tag: 'Khái niệm' },
      { id: 'fc-hh6-vl-3', front: '4 nhóm chất dinh dưỡng chính trong lương thực – thực phẩm?', back: 'Carbohydrate (bột đường), Protein (đạm), Lipid (chất béo), Vitamin & Khoáng chất.', tag: 'Dinh dưỡng' },
      { id: 'fc-hh6-vl-4', front: '3 yếu tố giúp đốt cháy nhiên liệu tiết kiệm và hiệu quả?', back: 'Cung cấp đủ khí oxygen, tăng diện tích tiếp xúc nhiên liệu–không khí, điều chỉnh lượng nhiên liệu phù hợp.', tag: 'Nhiên liệu' },
    ],
    keyTakeaways: [
      'Lựa chọn vật liệu (kim loại, nhựa, cao su, thủy tinh, gốm) phải dựa trên tính chất vật lí và hóa học đặc trưng của từng loại.',
      'Ưu tiên nhiên liệu tái tạo/năng lượng sạch (biogas, mặt trời, gió) và áp dụng mô hình 3R giúp bảo đảm an ninh năng lượng và môi trường.',
      'Nguyên liệu tự nhiên (đá vôi, quặng, nước biển) là tài nguyên có hạn nên cần khai thác tiết kiệm theo chu trình khép kín.',
      'Ăn đa dạng 4 nhóm dưỡng chất và bảo quản thực phẩm đúng cách giúp phòng ngừa ngộ độc và nâng cao sức khỏe.',
    ],
    practiceExamTopic: 'Vật liệu, Nhiên liệu, Nguyên liệu và Thực phẩm lớp 6',
    relatedLabIds: [
      'hoa-6-nong-do-phan-tram-do-tan',
      'hoa-12-dien-phan-al2o3-hall-heroult',
    ],
  },
  {
    id: 'cur-hoahoc-06-chat-tinh-khiet-hon-hop-tach-chat',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 6,
    educationLevel: 'THCS',
    chapter: 'Chất tinh khiết, Hỗn hợp và Phương pháp tách chất',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Chất tinh khiết, Hỗn hợp, Dung dịch và Các phương pháp tách chất',
    subtitle: 'Phân biệt chất tinh khiết – dung dịch – huyền phù – nhũ tương, tối ưu tốc độ hòa tan và ứng dụng 4 kỹ thuật tách chất vật lí',
    level: 'co_ban',
    estimatedMinutes: 17,
    tags: ['chất tinh khiết', 'hỗn hợp', 'dung dịch', 'huyền phù', 'nhũ tương', 'tách chất', 'lớp 6'],
    warmup: {
      hookQuestion: 'Cùng là chất lỏng trong suốt, tại sao nước cất sôi chính xác ở $100^\\circ\\text{C}$ còn nước muối hay nước đường lại sôi ở nhiệt độ cao hơn và thay đổi theo độ mặn/ngọt?',
      realWorldContext: 'Nước cất chỉ gồm duy nhất các phân tử $\\text{H}_2\\text{O}$ nên là **chất tinh khiết** có tính chất vật lí cố định. Ngược lại, nước muối, nước chanh, sữa hay nước phù sa đều là **hỗn hợp** chứa từ hai chất trở lên trộn lẫn!',
      quickTakeaway: '**Dung dịch** là hỗn hợp đồng nhất (chất tan + dung môi); **huyền phù** gồm hạt rắn lơ lửng trong lỏng; **nhũ tương** gồm giọt lỏng không tan phân tán trong lỏng; tách chất dựa trên sự khác nhau về tính chất vật lí.',
    },
    sections: [
      {
        id: 'sec-hh6-chat-tinh-khiet-hon-hop',
        heading: '1. Chất tinh khiết, Hỗn hợp, Huyền phù và Nhũ tương',
        body: '- **Chất tinh khiết** được tạo ra từ **một chất duy nhất**, có nhiệt độ nóng chảy, nhiệt độ sôi và khối lượng riêng xác định (ví dụ: nước cất, vàng $9999$, khí oxygen tinh khiết).\n- **Hỗn hợp** gồm **hai hay nhiều chất** trộn lẫn với nhau, tính chất thay đổi tùy tỉ lệ thành phần nhưng mỗi chất thành phần vẫn giữ nguyên bản chất ban đầu.\n  - **Hỗn hợp đồng nhất**: Thành phần giống nhau tại mọi vị trí (nước muối, nước đường, không khí sạch).\n  - **Hỗn hợp không đồng nhất**: Có thể thấy rõ ranh giới hoặc hạt chất riêng biệt, tiêu biểu là **huyền phù** (hạt rắn không tan lơ lửng trong chất lỏng: nước phù sa, bột sắn dây khuấy nước) và **nhũ tương** (các giọt chất lỏng không tan phân tán trong chất lỏng khác: dầu ăn lắc với nước, sữa tươi, sốt mayonnaise).',
        comparisonTable: {
          headers: ['Hệ vật chất', 'Đặc điểm cấu tạo', 'Ví dụ quen thuộc'],
          rows: [
            ['Chất tinh khiết', 'Chỉ có 1 chất duy nhất, $t^\\circ_{\\text{nc}}, t^\\circ_{\\text{s}}$ cố định', 'Nước cất ($\\text{H}_2\\text{O}$), đường tinh luyện, khí $\\text{O}_2$'],
            ['Dung dịch (HH đồng nhất)', 'Chất tan phân tán đều ở mức phân tử trong dung môi', 'Nước muối sinh lí, nước đường, cồn $70^\\circ$'],
            ['Huyền phù', 'Các hạt chất rắn không tan lơ lửng trong chất lỏng', 'Nước sông phù sa, nước bột sắn dây, nước vôi đục'],
            ['Nhũ tương', 'Các giọt chất lỏng phân tán trong chất lỏng khác không tan nhau', 'Dầu ăn – nước (khi lắc), sữa tươi, xốt mayonnaise'],
          ],
        },
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy nhầm nước khoáng đóng chai là chất tinh khiết!',
            content: 'Nước khoáng đóng chai nhìn trong suốt nhưng thực chất là **hỗn hợp đồng nhất (dung dịch)** vì chứa nước hòa tan các ion khoáng chất ($\\text{Ca}^{2+}, \\text{Mg}^{2+}, \\text{Na}^+\\dots$). Chỉ **nước cất** mới là chất tinh khiết!',
          },
        ],
      },
      {
        id: 'sec-hh6-dung-dich-hoa-tan',
        heading: '2. Dung dịch và 3 yếu tố làm chất rắn hòa tan nhanh hơn',
        body: '**Dung dịch** là hỗn hợp đồng nhất của **chất tan** (rắn, lỏng hoặc khí) và **dung môi** (thường là nước, cồn hoặc xăng). Trong quá trình hòa tan chất rắn (như đường hoặc muối) vào nước, ta có thể tăng tốc độ hòa tan bằng **3 biện pháp**:\n1. **Khuấy đều** dung dịch (tăng số lần va chạm giữa phân tử dung môi và chất rắn).\n2. **Đun nóng** (tăng nhiệt độ làm các phân tử chuyển động nhanh hơn).\n3. **Nghiền nhỏ** chất rắn (tăng diện tích tiếp xúc bề mặt với dung môi).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Tại sao đường phèn tan chậm hơn đường kính mịn trong cùng cốc nước?',
            content: 'Viên đường phèn to chỉ tiếp xúc với nước ở lớp vỏ ngoài cùng; khi nghiền mịn thành bột, hàng triệu bề mặt nhỏ đồng loạt tiếp xúc với nước nóng nên tan nhanh gấp nhiều lần.',
          },
        ],
        embeddedLabId: 'hoa-6-nong-do-phan-tram-do-tan',
      },
      {
        id: 'sec-hh6-phuong-phap-tach-chat',
        heading: '3. Bốn phương pháp tách chất vật lí và Hệ thống lọc nước sạch',
        body: 'Dựa vào sự khác biệt về tính chất vật lí (tính tan, nhiệt độ sôi, khối lượng riêng, từ tính), ta tách riêng các chất ra khỏi hỗn hợp:\n1. **Phương pháp Lọc**: Tách chất rắn **không tan** ra khỏi hỗn hợp lỏng (ví dụ tách cát khỏi nước bằng giấy lọc hoặc phễu lọc).\n2. **Phương pháp Cô cạn**: Tách chất rắn **tan và bền nhiệt** (không bay hơi) ra khỏi dung dịch bằng cách đun bay hơi dung môi (làm muối từ nước biển).\n3. **Phương pháp Chiết**: Tách hai chất lỏng **không hòa tan** vào nhau, tách lớp do khối lượng riêng khác nhau bằng phễu chiết (tách dầu ăn và nước).\n4. **Dùng Nam châm**: Tách chất có từ tính (mạt sắt) ra khỏi hỗn hợp rắn (bột lưu huỳnh, mùn cưa, cát).\n\n**Ứng dụng lọc nước sạch 3 tầng**: Lớp **sỏi/cát** giữ rác và cặn lớn $\\to$ lớp **than hoạt tính** hấp phụ màu, mùi hôi và tạp chất độc $\\to$ lớp **bông lọc** giữ lại cặn bụi mịn.',
        callouts: [
          {
            kind: 'tip',
            title: 'Chọn đúng công cụ tách chất trong 5 giây',
            content: 'Rắn không tan + Lỏng $\\to$ **Lọc**. Rắn tan + Lỏng $\\to$ **Cô cạn**. Hai lỏng không tan phân lớp $\\to$ **Chiết**. Có sắt trộn chất không từ tính $\\to$ **Nam châm**.',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp đúng thứ tự 4 bước tách riêng cát và muối ăn ra khỏi hỗn hợp (cát + muối)',
          prompt: 'Cho hỗn hợp khô gồm muối ăn và cát mịn. Hãy sắp xếp trình tự thao tác đúng để thu lại cả cát sạch và muối ăn khô:',
          correctOrder: [
            'Hòa tan hỗn hợp vào nước sạch và khuấy đều (muối tan, cát không tan)',
            'Rót hỗn hợp qua phễu có giấy lọc để giữ cát trên giấy lọc và thu nước muối phía dưới',
            'Rửa sạch và sấy khô phần cát trên giấy lọc',
            'Cô cạn phần dung dịch nước muối cho nước bay hơi hết để thu lại muối ăn kết tinh',
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh6-tc-1',
        level: 'co_ban',
        title: 'Phân loại các hỗn hợp quen thuộc trong gian bếp',
        problem: 'Hãy phân loại các mẫu sau vào đúng nhóm (Chất tinh khiết / Dung dịch / Huyền phù / Nhũ tương): (1) Nước cất; (2) Nước đường lọc trong; (3) Nước bột sắn dây sống khuấy đục; (4) Hỗn hợp dầu ăn lắc mạnh với nước.',
        steps: [
          {
            title: 'Bước 1: Xác định chất tinh khiết và dung dịch đồng nhất',
            hint: 'Xem mẫu chỉ có 1 chất hay gồm chất tan tan hoàn toàn tạo hỗn hợp đồng nhất.',
            detail: '(1) Nước cất chỉ gồm $\\text{H}_2\\text{O}$ $\\to$ **Chất tinh khiết**. (2) Đường tan hoàn toàn, phân bố đều trong nước $\\to$ **Dung dịch**.',
          },
          {
            title: 'Bước 2: Phân biệt huyền phù và nhũ tương',
            hint: 'Huyền phù = rắn lơ lửng trong lỏng; Nhũ tương = lỏng không tan phân tán trong lỏng.',
            detail: '(3) Hạt bột sắn dây rắn lơ lửng trong nước $\\to$ **Huyền phù**. (4) Giọt dầu ăn (lỏng) phân tán trong nước (lỏng) $\\to$ **Nhũ tương**.',
          },
        ],
        finalAnswer: '(1) Chất tinh khiết; (2) Dung dịch; (3) Huyền phù; (4) Nhũ tương.',
      },
      {
        id: 'ex-hh6-tc-2',
        level: 'van_dung',
        title: 'Thiết kế quy trình tách hỗn hợp 3 chất: mạt sắt, muối ăn và dầu ăn lẫn nước',
        problem: 'Đề xuất cách tách riêng từng chất từ hỗn hợp gồm mạt sắt, dầu ăn và dung dịch nước muối.',
        steps: [
          {
            title: 'Bước 1: Tách mạt sắt bằng nam châm (hoặc lọc)',
            hint: 'Sắt không tan trong nước và bị nam châm hút mạnh.',
            detail: 'Đưa thanh nam châm bọc màng mỏng vào hỗn hợp để hút toàn bộ mạt sắt ra trước (hoặc lọc lấy mạt sắt).',
          },
          {
            title: 'Bước 2: Tách dầu ăn và nước muối bằng phương pháp chiết',
            hint: 'Dầu ăn nhẹ hơn và không tan trong nước muối nên nổi thành lớp phía trên.',
            detail: 'Đổ hỗn hợp lỏng vào **phễu chiết**, để yên cho phân thành 2 lớp rõ rệt. Mở khóa xả lớp nước muối nặng hơn ở dưới ra cốc, giữ lại lớp dầu ăn ở trên.',
          },
          {
            title: 'Bước 3: Thu muối ăn từ nước muối bằng phương pháp cô cạn',
            hint: 'Muối ăn bền nhiệt, không bay hơi cùng nước.',
            detail: 'Đun nóng dung dịch nước muối trong bát sứ cho nước bay hơi hoàn toàn, thu được tinh thể muối ăn khô.',
          },
        ],
        finalAnswer: 'Dùng nam châm tách sắt $\\to$ Chiết tách dầu ăn và nước muối $\\to$ Cô cạn nước muối thu muối ăn.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh6-tc-1',
        kind: 'single_choice',
        question: 'Để tách hỗn hợp dầu ăn và nước ra khỏi nhau một cách đơn giản nhất trong phòng thí nghiệm, ta dùng phương pháp nào?',
        options: ['Cô cạn', 'Lọc qua giấy lọc', 'Dùng nam châm', 'Chiết bằng phễu chiết'],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Cô cạn dùng cho chất rắn tan không bay hơi trong chất lỏng, không tách sạch hai chất lỏng.',
          'Sai: Cả dầu ăn và nước đều là chất lỏng nên đi qua giấy lọc.',
          'Sai: Dầu ăn và nước đều không có từ tính.',
          'Chính xác! Dầu ăn không tan và nhẹ hơn nước nên phân thành hai lớp rõ rệt, tách dễ dàng bằng phễu chiết.',
        ],
      },
      {
        id: 'cp-hh6-tc-2',
        kind: 'true_false_4',
        question: 'Xét 4 phát biểu về hỗn hợp và hòa tan chất rắn:',
        statements: [
          {
            label: 'a',
            text: 'Nước khoáng đóng chai là chất tinh khiết vì nhìn hoàn toàn trong suốt.',
            isTrue: false,
            explanation: 'Sai: Nước khoáng chứa nhiều chất khoáng hòa tan nên là dung dịch (hỗn hợp đồng nhất), không phải chất tinh khiết.',
          },
          {
            label: 'b',
            text: 'Nước sông đục chứa hạt phù sa lơ lửng là một ví dụ của huyền phù.',
            isTrue: true,
            explanation: 'Đúng: Huyền phù gồm các hạt chất rắn không tan lơ lửng trong chất lỏng.',
          },
          {
            label: 'c',
            text: 'Nghiền nhỏ, khuấy đều và dùng nước nóng giúp hòa tan đường nhanh hơn nhiều.',
            isTrue: true,
            explanation: 'Đúng: Cả 3 yếu tố đều làm tăng tốc độ tương tác giữa phân tử nước và tinh thể đường.',
          },
          {
            label: 'd',
            text: 'Trong cột lọc nước thô đơn giản, lớp than hoạt tính có vai trò hấp phụ màu, mùi và một số chất độc hòa tan.',
            isTrue: true,
            explanation: 'Đúng: Than hoạt tính có cấu trúc xốp với diện tích bề mặt cực lớn giúp hấp phụ tạp chất gây màu, mùi.',
          },
        ],
      },
      {
        id: 'cp-hh6-tc-3',
        kind: 'short_answer',
        question: 'Hòa tan $15\\text{ g}$ muối ăn vào $85\\text{ g}$ nước tinh khiết thu được dung dịch nước muối có tổng khối lượng bằng bao nhiêu gam?',
        acceptedAnswers: ['100', '100 g', '100g', '100 gam'],
        unit: 'g',
        explanation: 'Khối lượng dung dịch bằng tổng khối lượng chất tan và dung môi: $m_{\\text{dd}} = 15 + 85 = 100\\text{ g}$.',
      },
      {
        id: 'cp-hh6-tc-4',
        kind: 'matching',
        question: 'Ghép mỗi hỗn hợp với phương pháp tách chất thích hợp nhất:',
        pairs: [
          { left: 'Cát lẫn trong nước', right: 'Phương pháp Lọc' },
          { left: 'Muối ăn hòa tan trong nước biển', right: 'Phương pháp Cô cạn' },
          { left: 'Dầu hỏa lẫn trong nước', right: 'Phương pháp Chiết' },
          { left: 'Mạt sắt trộn với bột gỗ', right: 'Dùng Nam châm' },
        ],
        explanation: 'Mỗi phương pháp tách khai thác đúng một tính chất vật lí khác biệt giữa các chất trong hỗn hợp.',
      },
    ],
    flashcards: [
      { id: 'fc-hh6-tc-1', front: 'Dấu hiệu nhận biết chất tinh khiết vs hỗn hợp?', back: 'Chất tinh khiết chỉ gồm 1 chất, có $t^\\circ_{\\text{nc}}, t^\\circ_{\\text{s}}$ xác định; hỗn hợp gồm $\\ge 2$ chất trộn lẫn, tính chất đổi theo tỉ lệ.', tag: 'Khái niệm' },
      { id: 'fc-hh6-tc-2', front: 'Phân biệt nhanh Huyền phù và Nhũ tương?', back: '**Huyền phù**: hạt rắn không tan lơ lửng trong lỏng (nước phù sa). **Nhũ tương**: giọt lỏng không tan phân tán trong lỏng (dầu–nước, sữa).', tag: 'Phân biệt' },
      { id: 'fc-hh6-tc-3', front: '3 cách làm chất rắn hòa tan nhanh nhất vào nước?', back: '1) Nghiền nhỏ chất rắn, 2) Khuấy đều, 3) Dùng nước nóng (đun nóng).', tag: 'Hòa tan' },
      { id: 'fc-hh6-tc-4', front: 'Vai trò 3 lớp trong hệ thống lọc nước sạch đơn giản?', back: 'Sỏi/cát (giữ rác, cặn lớn) $\\to$ Than hoạt tính (hấp phụ màu, mùi) $\\to$ Bông lọc (giữ hạt bụi mịn).', tag: 'Ứng dụng' },
    ],
    keyTakeaways: [
      'Chất tinh khiết chỉ gồm 1 chất với tính chất vật lí cố định; dung dịch là hỗn hợp đồng nhất của chất tan và dung môi.',
      'Phân biệt rõ dung dịch (đồng nhất), huyền phù (rắn lơ lửng trong lỏng) và nhũ tương (lỏng phân tán trong lỏng).',
      'Khuấy đều, tăng nhiệt độ và nghiền nhỏ chất rắn giúp đẩy nhanh quá trình hòa tan.',
      'Bốn phương pháp tách vật lí cơ bản: Lọc (rắn không tan), Cô cạn (rắn tan bền nhiệt), Chiết (hai lỏng không tan) và Nam châm (chất từ tính).',
    ],
    practiceExamTopic: 'Chất tinh khiết, Hỗn hợp và Tách chất lớp 6',
    relatedLabIds: [
      'hoa-6-nong-do-phan-tram-do-tan',
      'hoa-8-nong-do-mol-pha-loang-dung-dich',
    ],
  },

  // =========================================================================
  // LỚP 7 — 2 CHỦ ĐỀ
  // =========================================================================
  {
    id: 'cur-hoahoc-07-nguyen-tu-nguyen-to-bang-tuan-hoan',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 7,
    educationLevel: 'THCS',
    chapter: 'Nguyên tử, Nguyên tố hóa học và Bảng tuần hoàn',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Mô hình Nguyên tử Rutherford–Bohr, Nguyên tố hóa học và Bảng tuần hoàn',
    subtitle: 'Tìm hiểu cấu tạo hạt nhân – lớp vỏ electron, đơn vị amu, kí hiệu hóa học và bộ 20 thẻ ghi nhớ 20 nguyên tố đầu tiên theo chuẩn IUPAC',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['nguyên tử', 'proton', 'electron', 'nguyên tố hóa học', 'bảng tuần hoàn', '20 nguyên tố', 'lớp 7'],
    warmup: {
      hookQuestion: 'Một hạt muối ăn li ti hay một giọt nước nhỏ bé chứa hàng tỉ tỉ nguyên tử — bên trong một nguyên tử vô cùng nhỏ bé ấy thực chất có những hạt nào và tại sao chúng lại sắp xếp gọn gàng vào Bảng tuần hoàn?',
      realWorldContext: 'Toàn bộ vật chất trong vũ trụ đều cấu tạo từ $118$ nguyên tố hóa học. Chỉ cần biết **số proton ($Z$)** trong hạt nhân là bạn xác định được ngay tên nguyên tố, cấu trúc lớp vỏ electron và dự đoán nó là kim loại, phi kim hay khí hiếm!',
      quickTakeaway: 'Nguyên tử trung hòa điện gồm hạt nhân ($p^+$ và $n^0$) và vỏ electron ($e^-$) với $\\text{số } p = \\text{số } e$; nguyên tố hóa học được đặc trưng duy nhất bởi **số proton**.',
    },
    sections: [
      {
        id: 'sec-hh7-cau-tao-nguyen-tu',
        heading: '1. Cấu tạo nguyên tử theo mô hình Rutherford – Bohr và Đơn vị khối lượng amu',
        body: 'Nguyên tử là hạt vô cùng nhỏ, **trung hòa về điện**, tạo nên mọi chất. Theo mô hình **Rutherford – Bohr**:\n- **Hạt nhân** nằm ở tâm nguyên tử, mang điện tích dương, gồm hai loại hạt: **proton** ($p$, điện tích $+1$, khối lượng $\\approx 1\\text{ amu}$) và **neutron** ($n$, không mang điện, khối lượng $\\approx 1\\text{ amu}$).\n- **Vỏ nguyên tử** gồm các **electron** ($e$, điện tích $-1$, khối lượng cực nhỏ $\\approx 0{,}00055\\text{ amu}$) chuyển động rất nhanh xung quanh hạt nhân và xếp thành từng lớp (lớp trong cùng chứa tối đa $2e$, lớp thứ 2 tối đa $8e$, lớp thứ 3 tối đa $8e$ đối với 20 nguyên tố đầu).\n\nVì khối lượng electron nhỏ hơn khoảng $1800$ lần so với proton/neutron nên **khối lượng nguyên tử tập trung hầu hết ở hạt nhân**: $m_{\\text{nguyên tử}} \\approx (\\text{số } p + \\text{số } n)\\text{ amu}$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Liên hệ số hạt cơ bản và khối lượng nguyên tử',
            content: 'Trong mọi nguyên tử trung hòa về điện: $$\\text{số } p = \\text{số } e = Z, \\qquad \\text{Khối lượng nguyên tử} \\approx Z + N\\;(\\text{amu})$$ Ví dụ Carbon có $6p, 6n, 6e \\implies$ khối lượng $\\approx 12\\text{ amu}$.',
            copyableFormula: 'p = e = Z, \\quad m_{\\text{nt}} \\approx p + n\\;(\\text{amu})',
          },
          {
            kind: 'trap',
            title: 'Bẫy nhầm: Số neutron có luôn bằng số proton không?',
            content: '**KHÔNG!** Nguyên tử trung hòa luôn có $\\text{số } p = \\text{số } e$, nhưng $\\text{số } n$ có thể bằng hoặc khác $\\text{số } p$ (ví dụ Sodium có $11p, 11e$ nhưng có **$12n$** nên khối lượng là $23\\text{ amu}$; Hydrogen $^{1}\\text{H}$ có $1p, 1e$ và **$0n$**!).',
          },
        ],
        embeddedLabId: 'hoa-7-mo-hinh-nguyen-tu-bohr-rutherford',
      },
      {
        id: 'sec-hh7-nguyen-to-ki-hieu',
        heading: '2. Nguyên tố hóa học và Quy ước Kí hiệu hóa học IUPAC',
        body: '**Nguyên tố hóa học** là tập hợp những nguyên tử cùng loại, có **cùng số proton trong hạt nhân**. Số proton chính là "căn cước công dân" duy nhất định danh nguyên tố: mọi nguyên tử có $6$ proton đều là Carbon, mọi nguyên tử có $8$ proton đều là Oxygen.\n\nMỗi nguyên tố được biểu diễn bằng **kí hiệu hóa học** gồm $1$ hoặc $2$ chữ cái Latinh: chữ cái đầu **viết IN HOA**, chữ cái thứ hai (nếu có) **viết thường** (ví dụ $\\text{H}$ — Hydrogen, $\\text{O}$ — Oxygen, $\\text{Na}$ — Sodium, $\\text{Cl}$ — Chlorine, $\\text{Al}$ — Aluminium). Lưu ý viết sai hoa/thường sẽ làm thay đổi hoàn toàn ý nghĩa (ví dụ $\\text{Co}$ là kim loại Cobalt, còn $\\text{CO}$ là khí độc Carbon monoxide!).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Vì sao Sodium kí hiệu là $\\text{Na}$, Potassium là $\\text{K}$?',
            content: 'Theo quy ước quốc tế IUPAC (áp dụng trong chương trình GDPT 2018), tên nguyên tố dùng tiếng Anh chuẩn (`Sodium`, `Potassium`, `Iron`, `Copper`), nhưng kí hiệu hóa học vẫn giữ theo gốc Latinh cổ điển (`Natrium` $\\to \\text{Na}$, `Kalium` $\\to \\text{K}$, `Ferrum` $\\to \\text{Fe}$, `Cuprum` $\\to \\text{Cu}$).',
          },
        ],
      },
      {
        id: 'sec-hh7-bang-tuan-hoan',
        heading: '3. Sơ lược Bảng tuần hoàn các nguyên tố hóa học',
        body: 'Bảng tuần hoàn sắp xếp $118$ nguyên tố hóa học theo **3 nguyên tắc vàng**:\n1. Theo chiều tăng dần của **điện tích hạt nhân ($Z$)**.\n2. Các nguyên tố có **cùng số lớp electron** xếp vào cùng một hàng ngang gọi là **chu kì** (có $7$ chu kì).\n3. Các nguyên tố có **tính chất hóa học tương tự nhau** (cùng số electron lớp ngoài cùng đối với nhóm A) xếp vào cùng một cột dọc gọi là **nhóm**.\n\nPhân bố 3 miền nguyên tố lớn:\n- **Kim loại**: Chiếm hơn $80\\%$ số nguyên tố, nằm phía bên trái và phía dưới bảng.\n- **Phi kim**: Nằm góc trên bên phải bảng (và riêng Hydrogen ở ô số 1).\n- **Khí hiếm**: Nằm ở cột cuối cùng bên phải (nhóm **VIIIA**: $\\text{He, Ne, Ar}\\dots$), rất bền và trơ hóa học.',
        comparisonTable: {
          headers: ['Thành phần Bảng tuần hoàn', 'Cơ sở sắp xếp', 'Thông tin tra cứu nhanh'],
          rows: [
            ['Ô nguyên tố', 'Số thứ tự ô $= Z$', 'Số hiệu $Z$, kí hiệu, tên nguyên tố, khối lượng nguyên tử'],
            ['Chu kì (7 hàng ngang)', 'Số thứ tự chu kì $=$ số lớp electron', 'Chu kì 1–3 là chu kì nhỏ; chu kì 4–7 là chu kì lớn'],
            ['Nhóm (18 cột dọc)', 'Cùng tính chất hóa học tương tự', 'Nhóm IA (kim loại kiềm), VIIA (halogen), VIIIA (khí hiếm)'],
          ],
        },
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép kí hiệu hóa học với tên IUPAC và phân loại đúng',
          pairs: [
            { left: '$\\text{Na}$ ($Z = 11$)', right: 'Sodium — Kim loại kiềm (nhóm IA)' },
            { left: '$\\text{Cl}$ ($Z = 17$)', right: 'Chlorine — Phi kim halogen (nhóm VIIA)' },
            { left: '$\\text{Ne}$ ($Z = 10$)', right: 'Neon — Khí hiếm bền vững (nhóm VIIIA)' },
            { left: '$\\text{Ca}$ ($Z = 20$)', right: 'Calcium — Kim loại kiềm thổ (nhóm IIA)' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh7-nt-1',
        level: 'co_ban',
        title: 'Xác định số hạt cơ bản, khối lượng và vị trí của nguyên tử Aluminium',
        problem: 'Nguyên tử Aluminium ($\\text{Al}$) có $13$ proton và $14$ neutron trong hạt nhân. Tính số electron, tổng số hạt cơ bản, khối lượng nguyên tử theo đơn vị $\\text{amu}$ và xác định vị trí chu kì – nhóm A của $\\text{Al}$.',
        steps: [
          {
            title: 'Bước 1: Tìm số electron và tổng số hạt cơ bản',
            hint: 'Nguyên tử trung hòa điện nên $\\text{số } e = \\text{số } p$.',
            detail: '$\\text{Số } e = \\text{số } p = 13$. Tổng số hạt cơ bản $= 13 + 13 + 14 = 40$ hạt.',
          },
          {
            title: 'Bước 2: Tính khối lượng nguyên tử ($\\text{amu}$)',
            hint: 'Khối lượng nguyên tử xấp xỉ tổng số proton và neutron.',
            detail: '$m_{\\text{Al}} \\approx 13 + 14 = 27\\text{ amu}$.',
          },
          {
            title: 'Bước 3: Xếp $13$ electron vào các lớp để tìm chu kì và nhóm A',
            hint: 'Lớp 1 tối đa $2e$, lớp 2 tối đa $8e$, phần còn lại ở lớp 3.',
            detail: 'Phân bố electron: $2 / 8 / 3$. Có **$3$ lớp electron** $\\Rightarrow$ **chu kì 3**; có **$3$ electron lớp ngoài cùng** $\\Rightarrow$ **nhóm IIIA** (kim loại).',
          },
        ],
        finalAnswer: '$13e$, tổng $40$ hạt, $27\\text{ amu}$, ô $13$, chu kì 3, nhóm IIIA.',
      },
      {
        id: 'ex-hh7-nt-2',
        level: 'van_dung',
        title: 'Suy luận nguyên tố từ thông tin lớp vỏ electron trong Bảng tuần hoàn',
        problem: 'Nguyên tử của nguyên tố $X$ có $3$ lớp electron và có $6$ electron ở lớp ngoài cùng. Hỏi $X$ có bao nhiêu proton, thuộc chu kì mấy, nhóm mấy và là kim loại, phi kim hay khí hiếm?',
        steps: [
          {
            title: 'Bước 1: Đếm tổng số electron trên $3$ lớp',
            hint: 'Hai lớp trong đã điền đầy ($2$ và $8$), lớp thứ 3 có $6$ electron.',
            detail: 'Phân bố electron của $X$: lớp 1 có $2e$, lớp 2 có $8e$, lớp 3 có $6e$ $\\implies$ tổng số electron $= 2 + 8 + 6 = 16$.',
          },
          {
            title: 'Bước 2: Suy ra số proton và định danh nguyên tố',
            hint: 'Nguyên tử trung hòa điện có $Z = p = e$.',
            detail: '$Z = 16 \\Rightarrow X$ là **Sulfur ($\\text{S}$)**.',
          },
          {
            title: 'Bước 3: Xác định chu kì, nhóm và phân loại',
            hint: 'Số lớp = chu kì; $6e$ lớp ngoài cùng $\\to$ nhóm VIA (phi kim).',
            detail: '$X$ ở **ô 16, chu kì 3, nhóm VIA** và là **phi kim**.',
          },
        ],
        finalAnswer: '$X$ có $16$ proton (Sulfur, $\\text{S}$), chu kì 3, nhóm VIA, là phi kim.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh7-nt-1',
        kind: 'single_choice',
        question: 'Nguyên tố hóa học là tập hợp những nguyên tử cùng loại, có cùng đại lượng đặc trưng nào sau đây?',
        options: ['Số proton trong hạt nhân', 'Số neutron trong hạt nhân', 'Khối lượng nguyên tử', 'Số lớp electron'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Số proton ($Z$) là đặc trưng duy nhất xác định một nguyên tố hóa học.',
          'Sai: Các nguyên tử cùng nguyên tố có thể có số neutron khác nhau (đồng vị).',
          'Sai: Hai nguyên tử thuộc nguyên tố khác nhau có thể có cùng số khối (như $^{40}\\text{Ar}$ và $^{40}\\text{Ca}$).',
          'Sai: Toàn bộ các nguyên tố trong cùng một chu kì đều có cùng số lớp electron nhưng khác nguyên tố.',
        ],
      },
      {
        id: 'cp-hh7-nt-2',
        kind: 'true_false_4',
        question: 'Xét nguyên tử Magnesium ($\\text{Mg}$) có $12$ proton và $12$ neutron. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Hạt nhân nguyên tử $\\text{Mg}$ mang điện tích dương $+12$ và chứa $24$ hạt (proton và neutron).',
            isTrue: true,
            explanation: 'Đúng: Hạt nhân gồm $12p$ ($+12$) và $12n$ ($0$), tổng cộng $24$ hạt nucleon.',
          },
          {
            label: 'b',
            text: 'Vỏ nguyên tử $\\text{Mg}$ có $12$ electron phân bố trên $3$ lớp ($2 / 8 / 2$).',
            isTrue: true,
            explanation: 'Đúng: Lớp K có $2e$, lớp L có $8e$, lớp M có $2e$.',
          },
          {
            label: 'c',
            text: 'Magnesium thuộc chu kì 2, nhóm IIIA trong bảng tuần hoàn.',
            isTrue: false,
            explanation: 'Sai: $\\text{Mg}$ có $3$ lớp electron và $2e$ lớp ngoài cùng nên thuộc **chu kì 3, nhóm IIA**!',
          },
          {
            label: 'd',
            text: 'Khối lượng nguyên tử của $\\text{Mg}$ xấp xỉ $24\\text{ amu}$.',
            isTrue: true,
            explanation: 'Đúng: $m_{\\text{Mg}} \\approx 12 + 12 = 24\\text{ amu}$.',
          },
        ],
      },
      {
        id: 'cp-hh7-nt-3',
        kind: 'short_answer',
        question: 'Nguyên tử Potassium ($\\text{K}$) có $Z = 19$ và $20$ neutron. Tổng số hạt cơ bản ($p, n, e$) trong một nguyên tử Potassium bằng bao nhiêu?',
        acceptedAnswers: ['58', '58 hạt'],
        unit: 'hạt',
        explanation: 'Vì $p = e = 19$ và $n = 20$ nên tổng số hạt cơ bản $= 19 + 19 + 20 = 58$ hạt.',
      },
      {
        id: 'cp-hh7-nt-4',
        kind: 'matching',
        question: 'Ghép loại hạt hoặc thành phần nguyên tử với đặc điểm chuẩn:',
        pairs: [
          { left: 'Proton ($p$)', right: 'Nằm trong hạt nhân, mang điện tích $+1$, khối lượng $\\approx 1\\text{ amu}$' },
          { left: 'Neutron ($n$)', right: 'Nằm trong hạt nhân, không mang điện, khối lượng $\\approx 1\\text{ amu}$' },
          { left: 'Electron ($e$)', right: 'Ở vỏ nguyên tử, mang điện tích $-1$, khối lượng rất nhỏ ($\\approx 0{,}00055\\text{ amu}$)' },
          { left: 'Nhóm VIIIA (Khí hiếm)', right: 'Cột cuối cùng bên phải bảng tuần hoàn, lớp vỏ bền vững' },
        ],
        explanation: 'Ghi nhớ điện tích và vị trí từng loại hạt là nền tảng để học liên kết hóa học và phản ứng hóa học.',
      },
    ],
    flashcards: [
      { id: 'fc-hh7-el-01', front: 'Nguyên tố $Z = 1$: $\\text{H}$', back: '**Hydrogen** — $M \\approx 1{,}008\\text{ amu}$ · Cấu hình $1s^1$ · Phi kim (chu kì 1, nhóm IA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-02', front: 'Nguyên tố $Z = 2$: $\\text{He}$', back: '**Helium** — $M \\approx 4{,}002\\text{ amu}$ · Cấu hình $1s^2$ · Khí hiếm (chu kì 1, nhóm VIIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-03', front: 'Nguyên tố $Z = 3$: $\\text{Li}$', back: '**Lithium** — $M \\approx 6{,}941\\text{ amu}$ · Cấu hình $[\\text{He}]2s^1$ · Kim loại kiềm (chu kì 2, nhóm IA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-04', front: 'Nguyên tố $Z = 4$: $\\text{Be}$', back: '**Beryllium** — $M \\approx 9{,}012\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2$ · Kim loại kiềm thổ (chu kì 2, nhóm IIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-05', front: 'Nguyên tố $Z = 5$: $\\text{B}$', back: '**Boron** — $M \\approx 10{,}81\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2 2p^1$ · Á kim (chu kì 2, nhóm IIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-06', front: 'Nguyên tố $Z = 6$: $\\text{C}$', back: '**Carbon** — $M \\approx 12{,}011\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2 2p^2$ · Phi kim (chu kì 2, nhóm IVA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-07', front: 'Nguyên tố $Z = 7$: $\\text{N}$', back: '**Nitrogen** — $M \\approx 14{,}007\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2 2p^3$ · Phi kim (chu kì 2, nhóm VA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-08', front: 'Nguyên tố $Z = 8$: $\\text{O}$', back: '**Oxygen** — $M \\approx 15{,}999\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2 2p^4$ · Phi kim (chu kì 2, nhóm VIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-09', front: 'Nguyên tố $Z = 9$: $\\text{F}$', back: '**Fluorine** — $M \\approx 18{,}998\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2 2p^5$ · Halogen (chu kì 2, nhóm VIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-10', front: 'Nguyên tố $Z = 10$: $\\text{Ne}$', back: '**Neon** — $M \\approx 20{,}18\\text{ amu}$ · Cấu hình $[\\text{He}]2s^2 2p^6$ · Khí hiếm (chu kì 2, nhóm VIIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-11', front: 'Nguyên tố $Z = 11$: $\\text{Na}$', back: '**Sodium** — $M \\approx 22{,}99\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^1$ · Kim loại kiềm (chu kì 3, nhóm IA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-12', front: 'Nguyên tố $Z = 12$: $\\text{Mg}$', back: '**Magnesium** — $M \\approx 24{,}305\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2$ · Kim loại kiềm thổ (chu kì 3, nhóm IIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-13', front: 'Nguyên tố $Z = 13$: $\\text{Al}$', back: '**Aluminium** — $M \\approx 26{,}982\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2 3p^1$ · Kim loại (chu kì 3, nhóm IIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-14', front: 'Nguyên tố $Z = 14$: $\\text{Si}$', back: '**Silicon** — $M \\approx 28{,}085\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2 3p^2$ · Á kim bán dẫn (chu kì 3, nhóm IVA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-15', front: 'Nguyên tố $Z = 15$: $\\text{P}$', back: '**Phosphorus** — $M \\approx 30{,}974\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2 3p^3$ · Phi kim (chu kì 3, nhóm VA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-16', front: 'Nguyên tố $Z = 16$: $\\text{S}$', back: '**Sulfur** — $M \\approx 32{,}06\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2 3p^4$ · Phi kim (chu kì 3, nhóm VIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-17', front: 'Nguyên tố $Z = 17$: $\\text{Cl}$', back: '**Chlorine** — $M \\approx 35{,}45\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2 3p^5$ · Halogen (chu kì 3, nhóm VIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-18', front: 'Nguyên tố $Z = 18$: $\\text{Ar}$', back: '**Argon** — $M \\approx 39{,}948\\text{ amu}$ · Cấu hình $[\\text{Ne}]3s^2 3p^6$ · Khí hiếm (chu kì 3, nhóm VIIIA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-19', front: 'Nguyên tố $Z = 19$: $\\text{K}$', back: '**Potassium** — $M \\approx 39{,}098\\text{ amu}$ · Cấu hình $[\\text{Ar}]4s^1$ · Kim loại kiềm (chu kì 4, nhóm IA).', tag: '20 nguyên tố' },
      { id: 'fc-hh7-el-20', front: 'Nguyên tố $Z = 20$: $\\text{Ca}$', back: '**Calcium** — $M \\approx 40{,}078\\text{ amu}$ · Cấu hình $[\\text{Ar}]4s^2$ · Kim loại kiềm thổ (chu kì 4, nhóm IIA).', tag: '20 nguyên tố' },
    ],
    keyTakeaways: [
      'Nguyên tử gồm hạt nhân ($p^+, n^0$) và vỏ electron ($e^-$); nguyên tử trung hòa điện luôn có $\\text{số } p = \\text{số } e = Z$.',
      'Khối lượng nguyên tử tính bằng $\\text{amu}$ và tập trung chủ yếu ở hạt nhân ($\\approx p + n$).',
      'Nguyên tố hóa học là tập hợp các nguyên tử có cùng số proton; kí hiệu hóa học luôn viết hoa chữ cái đầu và viết thường chữ cái thứ hai.',
      'Bảng tuần hoàn xếp theo chiều tăng dần $Z$: cùng số lớp electron vào cùng chu kì, cùng tính chất tương tự vào cùng nhóm.',
    ],
    practiceExamTopic: 'Nguyên tử, Nguyên tố hóa học và Bảng tuần hoàn lớp 7',
    relatedLabIds: [
      'hoa-7-mo-hinh-nguyen-tu-bohr-rutherford',
      'hoa-10-orbital-s-p-d-nang-luong-bohr',
      'hoa-10-tuan-hoan-ban-kinh-do-am-dien',
    ],
  },
  {
    id: 'cur-hoahoc-07-phan-tu-don-chat-hop-chat-lien-ket-hoa-tri',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 7,
    educationLevel: 'THCS',
    chapter: 'Phân tử, Liên kết hóa học và Hóa trị',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Phân tử, Đơn chất – Hợp chất, Liên kết hóa học và Quy tắc Hóa trị',
    subtitle: 'Tính khối lượng phân tử theo amu, phân biệt chất ion – chất cộng hóa trị, lập công thức hóa học và tính phần trăm khối lượng nguyên tố',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['phân tử', 'đơn chất', 'hợp chất', 'liên kết ion', 'cộng hóa trị', 'hóa trị', 'lớp 7'],
    warmup: {
      hookQuestion: 'Cùng là tinh thể trắng tinh giống hệt nhau, tại sao muối ăn ($\\text{NaCl}$) nung rất nóng vẫn khó chảy và dung dịch dẫn điện tốt, còn đường trắng nung nhẹ đã hóa nâu chảy lỏng và dung dịch không dẫn điện?',
      realWorldContext: 'Sự khác biệt ngoạn mục ấy nằm ở **loại liên kết hóa học** bên trong: muối ăn được xây từ mạng lưới ion trái dấu hút nhau cực mạnh (**liên kết ion**), còn đường được tạo từ các phân tử góp chung electron (**liên kết cộng hóa trị**)!',
      quickTakeaway: 'Đơn chất tạo từ **1 nguyên tố**, hợp chất tạo từ **$\\ge 2$ nguyên tố**; lập công thức hóa học $A_x B_y$ theo **quy tắc hóa trị**: $x \\cdot a = y \\cdot b$.',
    },
    sections: [
      {
        id: 'sec-hh7-phan-tu-don-chat-hop-chat',
        heading: '1. Phân tử, Đơn chất, Hợp chất và Khối lượng phân tử',
        body: '- **Phân tử** là hạt đại diện cho chất, gồm một số nguyên tử liên kết với nhau bằng liên kết hóa học và thể hiện đầy đủ tính chất hóa học của chất (riêng khí hiếm như $\\text{Ne, He, Ar}$ tồn tại ở dạng phân tử đơn nguyên tử).\n- **Đơn chất** là chất được tạo nên từ **một nguyên tố hóa học** (ví dụ: khí oxygen $\\text{O}_2$, khí nitrogen $\\text{N}_2$, kim loại đồng $\\text{Cu}$, khí ozone $\\text{O}_3$).\n- **Hợp chất** là chất được tạo nên từ **hai nguyên tố hóa học trở lên** (ví dụ: nước $\\text{H}_2\\text{O}$, muối ăn $\\text{NaCl}$, khí carbon dioxide $\\text{CO}_2$, nitric acid $\\text{HNO}_3$).\n- **Khối lượng phân tử (KLPT)** bằng tổng khối lượng các nguyên tử trong một phân tử, tính theo đơn vị $\\text{amu}$. Ví dụ $\\text{H}_2\\text{O}$ có $\\text{KLPT} = 2 \\cdot 1 + 16 = 18\\text{ amu}$; $\\text{CH}_4$ có $\\text{KLPT} = 12 + 4 \\cdot 1 = 16\\text{ amu}$.',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy nhầm $\\text{O}_2, \\text{O}_3, \\text{H}_2$ là hợp chất vì có nhiều nguyên tử!',
            content: 'Phân biệt đơn chất vs hợp chất phải đếm **SỐ NGUYÊN TỐ**, KHÔNG phải số nguyên tử! Phân tử $\\text{O}_3$ (ozone) có $3$ nguyên tử nhưng đều thuộc **1 nguyên tố Oxygen** nên vẫn là **đơn chất**!',
          },
        ],
      },
      {
        id: 'sec-hh7-lien-ket-ion-cht',
        heading: '2. Liên kết Ion và Liên kết Cộng hóa trị',
        body: 'Các nguyên tử liên kết với nhau để đạt lớp vỏ electron ngoài cùng bền vững giống **khí hiếm** ($8e$, riêng gần $\\text{He}$ là $2e$):\n1. **Liên kết Ion**: Hình thành do **lực hút tĩnh điện giữa ion dương (cation) và ion âm (anion)**, thường giữa **kim loại điển hình** (nhường electron, như $\\text{Na} \\to \\text{Na}^+$, $\\text{Mg} \\to \\text{Mg}^{2+}$) và **phi kim điển hình** (nhận electron, như $\\text{Cl} \\to \\text{Cl}^-$, $\\text{O} \\to \\text{O}^{2-}$). Ví dụ: $\\text{NaCl}, \\text{MgO}, \\text{KCl}$.\n2. **Liên kết Cộng hóa trị**: Hình thành do **sự dùng chung một hay nhiều cặp electron** giữa các nguyên tử, thường giữa các **phi kim với nhau**. Ví dụ: $\\text{H}_2, \\text{Cl}_2, \\text{H}_2\\text{O}, \\text{CO}_2, \\text{CH}_4$.',
        comparisonTable: {
          headers: ['Đặc điểm so sánh', 'Chất Ion (VD: Muối ăn $\\text{NaCl}$, $\\text{MgO}$)', 'Chất Cộng hóa trị (VD: Đường, Nước, $\\text{CO}_2$)'],
          rows: [
            ['Bản chất liên kết', 'Nhường – nhận electron, hút tĩnh điện giữa ion trái dấu', 'Góp chung cặp electron giữa các nguyên tử'],
            ['Trạng thái ở điều kiện thường', 'Thể rắn (tinh thể bền nhiệt)', 'Có thể ở thể rắn, lỏng hoặc khí'],
            ['Nhiệt độ nóng chảy, sôi', 'Rất cao (khó nóng chảy)', 'Thường thấp (dễ bay hơi hoặc kém bền nhiệt)'],
            ['Khả năng dẫn điện', 'Dẫn điện tốt khi tan trong nước hoặc nóng chảy', 'Thường không dẫn điện (nước đường, nước cất)'],
          ],
        },
        embeddedLabId: 'hoa-10-lien-ket-ion-nang-luong-mang-tinh-the',
      },
      {
        id: 'sec-hh7-hoa-tri-cthh',
        heading: '3. Hóa trị, Quy tắc Hóa trị và Phần trăm khối lượng nguyên tố',
        body: '**Hóa trị** là con số biểu thị khả năng liên kết của nguyên tử nguyên tố này với nguyên tử nguyên tố khác. Theo quy ước chuẩn, trong các hợp chất, **Hydrogen ($\\text{H}$) có hóa trị I** và **Oxygen ($\\text{O}$) có hóa trị II**.\n\nVới hợp chất tạo bởi hai nguyên tố (hoặc nhóm nguyên tử) $A_x B_y$ có hóa trị tương ứng là $a$ và $b$, ta áp dụng **Quy tắc hóa trị**: $x \\cdot a = y \\cdot b$ để xác định hóa trị chưa biết hoặc lập nhanh công thức hóa học.\n\nTừ công thức hóa học, ta tính được **phần trăm khối lượng** của mỗi nguyên tố trong hợp chất.',
        callouts: [
          {
            kind: 'formula',
            title: 'Quy tắc hóa trị và Công thức tính phần trăm khối lượng nguyên tố',
            content: 'Với hợp chất $\\overset{a}{A}_x \\overset{b}{B}_y$: $$x \\cdot a = y \\cdot b \\implies \\frac{x}{y} = \\frac{b}{a} = \\frac{b\'}{a\'}\\text{ (tối giản)}$$ Phần trăm khối lượng nguyên tố $A$: $$\\%m_A = \\frac{x \\cdot \\text{KLNT}(A)}{\\text{KLPT}(A_x B_y)} \\cdot 100\\%$$',
            copyableFormula: 'x \\cdot a = y \\cdot b, \\qquad \\%m_A = \\frac{x \\cdot M_A}{M_{\\text{hợp chất}}} \\cdot 100\\%',
          },
          {
            kind: 'tip',
            title: 'Mẹo "Bắt chéo hóa trị – Rút gọn tối giản" trong 3 giây',
            content: 'Muốn lập CTHH của $\\text{Al}(\\text{III})$ và $\\text{O}(\\text{II})$: bắt chéo chỉ số được $\\text{Al}_2\\text{O}_3$. Nếu hóa trị có ước chung như $\\text{S}(\\text{VI})$ và $\\text{O}(\\text{II})$: $\\frac{x}{y} = \\frac{2}{6} = \\frac{1}{3} \\implies \\text{SO}_3$ (nhớ luôn rút gọn phân số!).',
          },
        ],
        embeddedWidget: {
          kind: 'cloze_fill',
          title: 'Điền nhanh quy tắc hóa trị và lập công thức hóa học',
          template: 'Trong hợp chất, Oxygen luôn có hóa trị {{b1}}. Áp dụng quy tắc hóa trị cho P₂O₅, ta tính được hóa trị của Phosphorus là {{b2}}. Lập công thức hóa học tạo bởi Al(III) và O(II) ta thu được {{b3}}.',
          blanks: [
            { id: 'b1', answer: 'II', hint: 'Chữ số La Mã cho hóa trị của Oxygen' },
            { id: 'b2', answer: 'V', hint: 'a × 2 = II × 5 → a = ?' },
            { id: 'b3', answer: 'Al2O3', hint: 'Bắt chéo chỉ số 3 và 2' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh7-pt-1',
        level: 'co_ban',
        title: 'Xác định hóa trị và lập công thức hóa học theo quy tắc hóa trị',
        problem: 'a) Xác định hóa trị của Phosphorus ($\\text{P}$) trong hợp chất $\\text{P}_2\\text{O}_5$.\nb) Lập công thức hóa học và tính khối lượng phân tử của hợp chất tạo bởi Aluminium hóa trị $\\text{III}$ và Oxygen hóa trị $\\text{II}$ ($\\text{Al} = 27, \\text{O} = 16$).',
        steps: [
          {
            title: 'Bước 1: Áp dụng quy tắc hóa trị tìm hóa trị $\\text{P}$ trong $\\text{P}_2\\text{O}_5$',
            hint: 'Gọi hóa trị của $\\text{P}$ là $a$, biết $\\text{O}$ hóa trị $\\text{II}$.',
            detail: '$2 \\cdot a = 5 \\cdot \\text{II} = 10 \\implies a = \\text{V}$. Vậy Phosphorus có hóa trị **V**.',
          },
          {
            title: 'Bước 2: Lập công thức hóa học của $\\text{Al}(\\text{III})$ và $\\text{O}(\\text{II})$',
            hint: 'Đặt công thức dạng $\\text{Al}_x\\text{O}_y$ và giải $x \\cdot 3 = y \\cdot 2$.',
            detail: '$\\frac{x}{y} = \\frac{2}{3}$ (đã tối giản) $\\implies x = 2, y = 3 \\implies$ Công thức là **$\\text{Al}_2\\text{O}_3$** (Aluminium oxide).',
          },
          {
            title: 'Bước 3: Tính khối lượng phân tử $\\text{Al}_2\\text{O}_3$',
            hint: 'Cộng khối lượng $2$ nguyên tử $\\text{Al}$ và $3$ nguyên tử $\\text{O}$.',
            detail: '$\\text{KLPT}(\\text{Al}_2\\text{O}_3) = 2 \\cdot 27 + 3 \\cdot 16 = 54 + 48 = 102\\text{ amu}$.',
          },
        ],
        finalAnswer: 'a) $\\text{P}$ hóa trị $\\text{V}$; b) $\\text{Al}_2\\text{O}_3$, khối lượng phân tử $= 102\\text{ amu}$.',
      },
      {
        id: 'ex-hh7-pt-2',
        level: 'van_dung',
        title: 'Tính thành phần phần trăm khối lượng các nguyên tố trong Nitric Acid ($\\text{HNO}_3$)',
        problem: 'Tính phần trăm theo khối lượng của từng nguyên tố $\\text{H}, \\text{N}, \\text{O}$ trong phân tử nitric acid $\\text{HNO}_3$ (cho $\\text{H} = 1, \\text{N} = 14, \\text{O} = 16$).',
        steps: [
          {
            title: 'Bước 1: Tính khối lượng phân tử $\\text{HNO}_3$',
            hint: 'Phân tử gồm $1\\text{ H}, 1\\text{ N}$ và $3\\text{ O}$.',
            detail: '$\\text{KLPT}(\\text{HNO}_3) = 1 + 14 + 3 \\cdot 16 = 63\\text{ amu}$.',
          },
          {
            title: 'Bước 2: Tính phần trăm khối lượng của $\\text{H}$ và $\\text{N}$',
            hint: 'Chia khối lượng mỗi nguyên tố cho $63$ rồi nhân $100\\%$.',
            detail: '$\\%m_{\\text{H}} = \\frac{1}{63} \\cdot 100\\% \\approx 1{,}59\\%$; $\\quad \\%m_{\\text{N}} = \\frac{14}{63} \\cdot 100\\% \\approx 22{,}22\\%$.',
          },
          {
            title: 'Bước 3: Tính phần trăm khối lượng của $\\text{O}$ và kiểm tra tổng',
            hint: 'Lấy $100\\% - \\%m_{\\text{H}} - \\%m_{\\text{N}}$ hoặc tính trực tiếp $\\frac{48}{63} \\cdot 100\\%$.',
            detail: '$\\%m_{\\text{O}} = \\frac{48}{63} \\cdot 100\\% \\approx 76{,}19\\%$. Kiểm tra: $1{,}59 + 22{,}22 + 76{,}19 = 100\\%$.',
          },
        ],
        finalAnswer: '$\\%m_{\\text{H}} \\approx 1{,}59\\%,\\; \\%m_{\\text{N}} \\approx 22{,}22\\%,\\; \\%m_{\\text{O}} \\approx 76{,}19\\%$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh7-pt-1',
        kind: 'single_choice',
        question: 'Hợp chất nào sau đây được tạo thành nhờ liên kết ion giữa kim loại điển hình và phi kim điển hình?',
        options: ['$\\text{H}_2\\text{O}$', '$\\text{MgO}$', '$\\text{CO}_2$', '$\\text{Cl}_2$'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: $\\text{H}_2\\text{O}$ tạo bởi hai phi kim ($\\text{H}$ và $\\text{O}$) góp chung electron (liên kết cộng hóa trị).',
          'Chính xác! $\\text{Mg}$ nhường $2e$ tạo $\\text{Mg}^{2+}$, $\\text{O}$ nhận $2e$ tạo $\\text{O}^{2-}$, hút nhau bằng lực tĩnh điện tạo liên kết ion.',
          'Sai: $\\text{CO}_2$ là hợp chất cộng hóa trị giữa Carbon và Oxygen.',
          'Sai: $\\text{Cl}_2$ là đơn chất cộng hóa trị không phân cực.',
        ],
      },
      {
        id: 'cp-hh7-pt-2',
        kind: 'true_false_4',
        question: 'Xét 4 phát biểu về đơn chất, hợp chất và tính chất liên kết:',
        statements: [
          {
            label: 'a',
            text: 'Khí ozone ($\\text{O}_3$) là hợp chất vì mỗi phân tử gồm $3$ nguyên tử liên kết với nhau.',
            isTrue: false,
            explanation: 'Sai: $\\text{O}_3$ chỉ tạo từ **1 nguyên tố Oxygen** nên là **đơn chất**.',
          },
          {
            label: 'b',
            text: 'Dung dịch muối ăn ($\\text{NaCl}$) dẫn điện tốt, còn dung dịch đường kính không dẫn điện.',
            isTrue: true,
            explanation: 'Đúng: $\\text{NaCl}$ là chất ion phân li thành ion tự do khi tan trong nước, còn đường là chất cộng hóa trị không phân li thành ion.',
          },
          {
            label: 'c',
            text: 'Khối lượng phân tử của khí carbon dioxide ($\\text{CO}_2$) là $44\\text{ amu}$.',
            isTrue: true,
            explanation: 'Đúng: $\\text{KLPT}(\\text{CO}_2) = 12 + 2 \\cdot 16 = 44\\text{ amu}$.',
          },
          {
            label: 'd',
            text: 'Hóa trị của lưu huỳnh ($\\text{S}$) trong hợp chất $\\text{SO}_3$ là $\\text{VI}$.',
            isTrue: true,
            explanation: 'Đúng: $a \\cdot 1 = \\text{II} \\cdot 3 \\implies a = \\text{VI}$.',
          },
        ],
      },
      {
        id: 'cp-hh7-pt-3',
        kind: 'short_answer',
        question: 'Tính khối lượng phân tử (theo đơn vị $\\text{amu}$) của sulfuric acid $\\text{H}_2\\text{SO}_4$ (cho $\\text{H} = 1, \\text{S} = 32, \\text{O} = 16$).',
        acceptedAnswers: ['98', '98 amu'],
        unit: 'amu',
        explanation: '$\\text{KLPT}(\\text{H}_2\\text{SO}_4) = 2 \\cdot 1 + 32 + 4 \\cdot 16 = 98\\text{ amu}$.',
      },
      {
        id: 'cp-hh7-pt-4',
        kind: 'matching',
        question: 'Ghép cặp nguyên tố (kèm hóa trị) với công thức hóa học lập đúng:',
        pairs: [
          { left: '$\\text{Fe}(\\text{III})$ và $\\text{O}(\\text{II})$', right: '$\\text{Fe}_2\\text{O}_3$' },
          { left: '$\\text{Ca}(\\text{II})$ và $\\text{Cl}(\\text{I})$', right: '$\\text{CaCl}_2$' },
          { left: '$\\text{C}(\\text{IV})$ và $\\text{O}(\\text{II})$', right: '$\\text{CO}_2$' },
          { left: '$\\text{N}(\\text{III})$ và $\\text{H}(\\text{I})$', right: '$\\text{NH}_3$' },
        ],
        explanation: 'Luôn kiểm tra lại quy tắc hóa trị $x \\cdot a = y \\cdot b$ và rút gọn chỉ số về tối giản.',
      },
    ],
    flashcards: [
      { id: 'fc-hh7-pt-1', front: 'Phân biệt Đơn chất và Hợp chất?', back: '**Đơn chất** tạo từ $1$ nguyên tố hóa học ($\\text{O}_2, \\text{Cu}$); **Hợp chất** tạo từ $\\ge 2$ nguyên tố hóa học ($\\text{H}_2\\text{O}, \\text{NaCl}$).', tag: 'Phân loại' },
      { id: 'fc-hh7-pt-2', front: 'Điểm khác nhau cốt lõi giữa liên kết ion và liên kết cộng hóa trị?', back: 'Liên kết ion là lực hút tĩnh điện giữa ion trái dấu (nhường–nhận $e$); liên kết cộng hóa trị là sự **dùng chung cặp electron**.', tag: 'Liên kết' },
      { id: 'fc-hh7-pt-3', front: 'Phát biểu quy tắc hóa trị cho hợp chất $A_x B_y$?', back: 'Tích chỉ số và hóa trị của nguyên tố này bằng tích chỉ số và hóa trị của nguyên tố kia: $x \\cdot a = y \\cdot b$.', tag: 'Hóa trị' },
      { id: 'fc-hh7-pt-4', front: 'Công thức tính phần trăm khối lượng nguyên tố $A$ trong hợp chất?', back: '$\\%m_A = \\frac{\\text{số nguyên tử } A \\cdot \\text{KLNT}(A)}{\\text{KLPT hợp chất}} \\cdot 100\\%$.', tag: 'Tính toán' },
    ],
    keyTakeaways: [
      'Phân tử là hạt đại diện cho chất; khối lượng phân tử bằng tổng khối lượng các nguyên tử tạo nên phân tử (đơn vị $\\text{amu}$).',
      'Chất ion thường rắn, nhiệt độ nóng chảy cao, dẫn điện khi tan trong nước; chất cộng hóa trị có nhiệt độ nóng chảy/sôi thấp hơn và thường không dẫn điện.',
      'Quy tắc hóa trị $x \\cdot a = y \\cdot b$ giúp xác định hóa trị và lập nhanh công thức hóa học mọi hợp chất.',
      'Biết công thức hóa học giúp tính chính xác thành phần phần trăm khối lượng từng nguyên tố.',
    ],
    practiceExamTopic: 'Phân tử, Liên kết hóa học và Hóa trị lớp 7',
    relatedLabIds: [
      'hoa-10-lien-ket-ion-nang-luong-mang-tinh-the',
      'hoa-10-vsepr-phan-tu-nuoc-h2o',
      'hoa-10-vsepr-duong-thang-co2-lai-hoa-sp',
    ],
  },

  // =========================================================================
  // LỚP 8 — 2 CHỦ ĐỀ
  // =========================================================================
  {
    id: 'cur-hoahoc-08-phan-ung-hoa-hoc-btkl-mol-ti-khoi',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Phản ứng hóa học, Mol và Nồng độ dung dịch',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Phản ứng hóa học, Định luật Bảo toàn khối lượng, Mol – Tỉ khối và Nồng độ',
    subtitle: 'Làm chủ trọn bộ công cụ tính toán hóa học GDPT 2018: thể tích mol khí 24,79 L/mol (đkc), tỉ khối khí, hiệu suất, tốc độ phản ứng và C% – C_M',
    level: 'co_ban',
    estimatedMinutes: 22,
    tags: ['phản ứng hóa học', 'BTKL', 'mol', '24.79 L/mol', 'tỉ khối', 'nồng độ', 'lớp 8'],
    warmup: {
      hookQuestion: 'Khi đốt cháy $1\\text{ kg}$ than củi, đống tro thu được chỉ nặng vài chục gam — vậy phần khối lượng còn lại có bị "biến mất" hay đi đâu?',
      realWorldContext: 'Không hề có một nguyên tử nào biến mất! Carbon trong củi đã kết hợp với khí oxygen tạo thành khí $\\text{CO}_2$ và hơi nước bay vào không khí. Nếu thu gom toàn bộ khí thoát ra, tổng khối lượng sản phẩm luôn **bằng chính xác** tổng khối lượng chất tham gia theo **Định luật Bảo toàn khối lượng**.',
      quickTakeaway: 'Mọi bài toán hóa học đều quy về **số mol ($n$)** với bộ 4 công thức vàng: $n = \\frac{m}{M}$, $V_{\\text{đkc}} = 24{,}79\\,n$, $C\\% = \\frac{m_{\\text{ct}}}{m_{\\text{dd}}} \\cdot 100\\%$ và $C_M = \\frac{n}{V}$.',
    },
    sections: [
      {
        id: 'sec-hh8-bien-doi-btkl',
        heading: '1. Biến đổi vật lí – hóa học, Năng lượng phản ứng và Định luật Bảo toàn khối lượng',
        body: '- **Biến đổi vật lí**: Chất chỉ thay đổi trạng thái, hình dạng hoặc kích thước nhưng vẫn giữ nguyên chất ban đầu (nước đá tan, hòa tan đường, thổi thủy tinh nóng chảy).\n- **Biến đổi hóa học (Phản ứng hóa học)**: Chất ban đầu (chất tham gia) biến đổi tạo ra **chất mới** (sản phẩm) do phá vỡ liên kết cũ và hình thành liên kết mới (đinh sắt gỉ, cơm ôi thiu, nung đá vôi, đốt cháy methane).\n- **Phản ứng tỏa nhiệt** giải phóng nhiệt ra môi trường (đốt cháy nhiên liệu, đun nóng $\\text{Fe} + \\text{S}$); **phản ứng thu nhiệt** hấp thụ nhiệt từ môi trường (nung đá vôi $\\text{CaCO}_3$, nhỏ giấm vào baking soda làm cốc lạnh đi).\n- **Định luật Bảo toàn khối lượng (Lomonosov – Lavoisier)**: Trong phản ứng $A + B \\rightarrow C + D$, tổng khối lượng sản phẩm luôn bằng tổng khối lượng chất phản ứng: $m_A + m_B = m_C + m_D$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Định luật Bảo toàn khối lượng và Cân bằng phương trình hóa học',
            content: '$$m_A + m_B = m_C + m_D$$ Khi lập phương trình hóa học, chỉ đặt hệ số nguyên tối giản **trước công thức hóa học**, tuyệt đối không thay đổi chỉ số nguyên tử bên trong công thức!',
            copyableFormula: '\\sum m_{\\text{chất tham gia}} = \\sum m_{\\text{sản phẩm}}',
          },
        ],
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phương trình đốt cháy sắt trong khí oxygen',
          reactants: ['Fe', 'O2'],
          products: ['Fe3O4'],
          solution: [3, 2, 1],
          explanation: 'Tỉ lệ số nguyên tử Fe : số phân tử O₂ : số phân tử Fe₃O₄ là 3 : 2 : 1 (cả hai vế có đúng 3 Fe và 4 O).',
        },
      },
      {
        id: 'sec-hh8-mol-ti-khoi',
        heading: '2. Mol, Thể tích mol khí ở điều kiện chuẩn (24,79 L/mol) và Tỉ khối chất khí',
        body: '**Mol** là lượng chất chứa $N_A \\approx 6{,}022 \\cdot 10^{23}$ hạt vi mô (nguyên tử hoặc phân tử). **Khối lượng mol ($M$, đơn vị $\\text{g/mol}$)** có trị số đúng bằng khối lượng nguyên tử hoặc phân tử (tính theo $\\text{amu}$).\n\nTheo chương trình GDPT 2018, ở **điều kiện chuẩn (đkc: $25^\\circ\\text{C}, 1\\text{ bar}$)**, $1\\text{ mol}$ bất kì chất khí nào đều chiếm thể tích bằng **$24{,}79\\text{ L}$**.\n\n**Tỉ khối chất khí** cho biết khí $A$ nặng hay nhẹ hơn khí $B$ (hoặc không khí, $M_{\\text{kk}} \\approx 29\\text{ g/mol}$) bao nhiêu lần.',
        callouts: [
          {
            kind: 'formula',
            title: 'Bộ công thức chuyển đổi Mol – Khối lượng – Thể tích khí (đkc) – Tỉ khối',
            content: '$$n = \\frac{m}{M} \\iff m = n \\cdot M; \\qquad V_{\\text{đkc}} = n \\cdot 24{,}79\\;(\\text{L})$$ $$d_{A/B} = \\frac{M_A}{M_B}; \\qquad d_{A/\\text{kk}} = \\frac{M_A}{29}$$',
            copyableFormula: 'n = \\frac{m}{M}, \\quad V_{\\text{đkc}} = 24{,}79\\,n, \\quad d_{A/\\text{kk}} = \\frac{M_A}{29}',
          },
          {
            kind: 'trap',
            title: 'Bẫy dùng nhầm $22{,}4\\text{ L/mol}$ cũ cho bài toán ở điều kiện chuẩn!',
            content: 'Kể từ chương trình GDPT 2018, bài toán chất khí ở **điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$)** dùng **$24{,}79\\text{ L/mol}$** (thay cho $22{,}4\\text{ L/mol}$ ở $0^\\circ\\text{C}, 1\\text{ atm}$ trước đây). Luôn kiểm tra kỹ đơn vị điều kiện chuẩn!',
          },
        ],
      },
      {
        id: 'sec-hh8-tinh-pthh-toc-do-nong-do',
        heading: '3. Hiệu suất phản ứng, Tốc độ phản ứng và Nồng độ dung dịch ($C\\%, C_M$)',
        body: 'Trong thực tế sản xuất, phản ứng hiếm khi đạt $100\\%$ nên ta đánh giá bằng **hiệu suất**: $H\\% = \\frac{m_{\\text{thực tế}}}{m_{\\text{lí thuyết}}} \\cdot 100\\%$.\n\nĐể tăng **tốc độ phản ứng**, ta tăng nồng độ chất phản ứng, tăng nhiệt độ, tăng diện tích bề mặt tiếp xúc chất rắn (nghiền nhỏ, chẻ nhỏ củi) hoặc dùng **chất xúc tác** (như bột $\\text{MnO}_2$ đẩy nhanh phân hủy $\\text{H}_2\\text{O}_2$, tăng tốc độ nhưng không bị tiêu hao sau phản ứng).\n\nHai cách biểu diễn **nồng độ dung dịch** quan trọng nhất là **nồng độ phần trăm ($C\\%$)** và **nồng độ mol ($C_M$)**:',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức Nồng độ phần trăm ($C\\%$) và Nồng độ mol ($C_M$)',
            content: '$$C\\% = \\frac{m_{\\text{ct}}}{m_{\\text{dd}}} \\cdot 100\\% \\quad (m_{\\text{dd}} = m_{\\text{ct}} + m_{\\text{dm}})$$ $$C_M = \\frac{n}{V}\\;(\\text{mol/L hay M})$$',
            copyableFormula: 'C\\% = \\frac{m_{\\text{ct}}}{m_{\\text{dd}}}\\cdot 100\\%, \\qquad C_M = \\frac{n}{V}',
          },
          {
            kind: 'tip',
            title: '4 bước giải chuẩn mọi bài toán tính theo phương trình hóa học',
            content: '1) Viết và cân bằng PTHH $\\to$ 2) Quy đổi dữ kiện sang **số mol $n$** $\\to$ 3) Dùng tỉ lệ hệ số tìm số mol chất cần tính $\\to$ 4) Quy đổi sang khối lượng $m$, thể tích $V$ (đkc) hoặc nồng độ $C\\%, C_M$.',
          },
        ],
        embeddedLabId: 'hoa-8-nong-do-mol-pha-loang-dung-dich',
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh8-pu-1',
        level: 'co_ban',
        title: 'Áp dụng Định luật Bảo toàn khối lượng và tính theo PTHH',
        problem: 'a) Trộn dung dịch chứa $20{,}8\\text{ g}$ $\\text{BaCl}_2$ với dung dịch chứa $14{,}2\\text{ g}$ $\\text{Na}_2\\text{SO}_4$, sau phản ứng thu được $11{,}7\\text{ g}$ $\\text{NaCl}$ và $m\\text{ g}$ kết tủa trắng $\\text{BaSO}_4$. Tính $m$.\nb) Nung hoàn toàn $25\\text{ g}$ đá vôi $\\text{CaCO}_3$ ($M = 100$). Tính khối lượng $\\text{CaO}$ ($M = 56$) và thể tích khí $\\text{CO}_2$ (đkc) thu được.',
        steps: [
          {
            title: 'Bước 1: Giải câu (a) bằng Định luật Bảo toàn khối lượng',
            hint: '$m_{\\text{BaCl}_2} + m_{\\text{Na}_2\\text{SO}_4} = m_{\\text{BaSO}_4} + m_{\\text{NaCl}}$.',
            detail: '$m_{\\text{BaSO}_4} = 20{,}8 + 14{,}2 - 11{,}7 = 23{,}3\\text{ g}$.',
          },
          {
            title: 'Bước 2: Viết PTHH nhiệt phân $\\text{CaCO}_3$ và tính số mol (b)',
            hint: '$\\text{CaCO}_3 \\xrightarrow{t^\\circ} \\text{CaO} + \\text{CO}_2\\uparrow$ (tỉ lệ $1 : 1 : 1$).',
            detail: '$n_{\\text{CaCO}_3} = \\frac{25}{100} = 0{,}25\\text{ mol} \\implies n_{\\text{CaO}} = n_{\\text{CO}_2} = 0{,}25\\text{ mol}$.',
          },
          {
            title: 'Bước 3: Quy đổi sang khối lượng $\\text{CaO}$ và thể tích $\\text{CO}_2$ ở đkc',
            hint: 'Dùng $V_{\\text{đkc}} = 24{,}79 \\cdot n$.',
            detail: '$m_{\\text{CaO}} = 0{,}25 \\cdot 56 = 14\\text{ g}$; $\\quad V_{\\text{CO}_2} = 0{,}25 \\cdot 24{,}79 = 6{,}1975\\text{ L}$.',
          },
        ],
        finalAnswer: 'a) $m_{\\text{BaSO}_4} = 23{,}3\\text{ g}$; b) $m_{\\text{CaO}} = 14\\text{ g}$, $V_{\\text{CO}_2} = 6{,}1975\\text{ L}$ (đkc).',
      },
      {
        id: 'ex-hh8-pu-2',
        level: 'van_dung',
        title: 'Tính nồng độ phần trăm, nồng độ mol và tỉ khối khí',
        problem: 'a) Hòa tan hoàn toàn $20\\text{ g}$ muối ăn $\\text{NaCl}$ vào $80\\text{ g}$ nước. Tính nồng độ phần trăm $C\\%$ của dung dịch thu được.\nb) Tính tỉ khối của khí $\\text{CO}_2$ ($M = 44$) so với không khí ($M_{\\text{kk}} = 29$) và giải thích vì sao khí $\\text{CO}_2$ thường tích tụ dưới đáy giếng sâu, hang động thấp.',
        steps: [
          {
            title: 'Bước 1: Tính khối lượng dung dịch và $C\\%$ cho câu (a)',
            hint: 'Cẩn thận cộng $m_{\\text{ct}} + m_{\\text{nước}}$ để tìm $m_{\\text{dd}}$, KHÔNG chia cho $80\\text{ g}$!',
            detail: '$m_{\\text{dd}} = 20 + 80 = 100\\text{ g} \\implies C\\% = \\frac{20}{100} \\cdot 100\\% = 20\\%$.',
          },
          {
            title: 'Bước 2: Tính tỉ khối $d_{\\text{CO}_2/\\text{kk}}$ và giải thích hiện tượng (b)',
            hint: 'So sánh tỉ khối với $1$: lớn hơn $1$ là nặng hơn không khí.',
            detail: '$d_{\\text{CO}_2/\\text{kk}} = \\frac{44}{29} \\approx 1{,}52 > 1$. Vì khí $\\text{CO}_2$ nặng gấp khoảng $1{,}52$ lần không khí nên nó dễ chìm xuống và tích tụ ở đáy giếng sâu, hang động kín.',
          },
        ],
        finalAnswer: 'a) $C\\% = 20\\%$; b) $d_{\\text{CO}_2/\\text{kk}} \\approx 1{,}52$ (nặng hơn không khí nên chìm xuống thấp).',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh8-pu-1',
        kind: 'single_choice',
        question: 'Ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$), thể tích của $0{,}5\\text{ mol}$ khí $\\text{O}_2$ bằng bao nhiêu?',
        options: ['$11{,}20\\text{ L}$', '$24{,}79\\text{ L}$', '$12{,}395\\text{ L}$', '$16{,}00\\text{ L}$'],
        answerIndex: 2,
        optionExplanations: [
          'Sai: $11{,}20\\text{ L}$ là kết quả theo quy ước cũ $22{,}4\\text{ L/mol}$ ở $0^\\circ\\text{C}$.',
          'Sai: $24{,}79\\text{ L}$ là thể tích của $1\\text{ mol}$ khí, đề bài cho $0{,}5\\text{ mol}$.',
          'Chính xác! $V_{\\text{O}_2} = 0{,}5 \\cdot 24{,}79 = 12{,}395\\text{ L}$ ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$).',
          'Sai: $16\\text{ g}$ là khối lượng của $0{,}5\\text{ mol}$ $\\text{O}_2$, không phải thể tích.',
        ],
      },
      {
        id: 'cp-hh8-pu-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nhận định sau về phản ứng hóa học và nồng độ:',
        statements: [
          {
            label: 'a',
            text: 'Cơm để lâu bị ôi thiu là một biến đổi hóa học vì tạo ra chất mới có mùi chua.',
            isTrue: true,
            explanation: 'Đúng: Tinh bột bị vi sinh vật lên men chuyển hóa thành acid hữu cơ (chất mới).',
          },
          {
            label: 'b',
            text: 'Chẻ nhỏ củi khi đun bếp giúp củi cháy nhanh hơn do làm tăng diện tích tiếp xúc giữa củi và khí oxygen.',
            isTrue: true,
            explanation: 'Đúng: Diện tích bề mặt tiếp xúc càng lớn thì tốc độ phản ứng càng tăng.',
          },
          {
            label: 'c',
            text: 'Chất xúc tác làm tăng tốc độ phản ứng và bị tiêu hao hoàn toàn sau khi phản ứng kết thúc.',
            isTrue: false,
            explanation: 'Sai: Chất xúc tác tăng tốc độ phản ứng nhưng **còn nguyên về khối lượng và tính chất** sau phản ứng!',
          },
          {
            label: 'd',
            text: 'Hòa tan $15\\text{ g}$ đường vào $85\\text{ g}$ nước thu được dung dịch đường có nồng độ $15\\%$.',
            isTrue: true,
            explanation: 'Đúng: $m_{\\text{dd}} = 15 + 85 = 100\\text{ g} \\implies C\\% = \\frac{15}{100} \\cdot 100\\% = 15\\%$.',
          },
        ],
      },
      {
        id: 'cp-hh8-pu-3',
        kind: 'short_answer',
        question: 'Hòa tan $0{,}4\\text{ mol}$ $\\text{NaCl}$ vào nước để thu được đúng $200\\text{ mL}$ dung dịch. Tính nồng độ mol ($C_M$, đơn vị $\\text{M}$) của dung dịch thu được.',
        acceptedAnswers: ['2', '2M', '2 M', '2.0', '2,0'],
        unit: 'M',
        explanation: 'Đổi $200\\text{ mL} = 0{,}2\\text{ L} \\implies C_M = \\frac{n}{V} = \\frac{0{,}4}{0{,}2} = 2\\text{ M}$.',
      },
      {
        id: 'cp-hh8-pu-4',
        kind: 'matching',
        question: 'Ghép mỗi công thức hóa học học ở lớp 8 với đại lượng mà nó tính:',
        pairs: [
          { left: '$m = n \\cdot M$', right: 'Tính khối lượng chất (g) từ số mol và khối lượng mol' },
          { left: '$V = 24{,}79 \\cdot n$', right: 'Tính thể tích chất khí (L) ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$)' },
          { left: '$d_{A/\\text{kk}} = \\frac{M_A}{29}$', right: 'Tính tỉ khối của khí $A$ so với không khí' },
          { left: '$C\\% = \\frac{m_{\\text{ct}}}{m_{\\text{dd}}} \\cdot 100\\%$', right: 'Tính nồng độ phần trăm của dung dịch' },
        ],
        explanation: 'Thuộc nhuần nhuyễn 4 công thức này giúp bạn giải quyết gọn gàng mọi bài toán hóa học THCS và THPT.',
      },
    ],
    flashcards: [
      { id: 'fc-hh8-pu-1', front: 'Thể tích của $1\\text{ mol}$ chất khí bất kì ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$)?', back: '$24{,}79\\text{ L/mol}$ ($V = 24{,}79 \\cdot n$).', tag: 'GDPT 2018' },
      { id: 'fc-hh8-pu-2', front: 'Bẫy phổ biến nhất khi tính nồng độ phần trăm $C\\%$?', back: 'Quên cộng $m_{\\text{ct}}$ vào mẫu số! Luôn nhớ $m_{\\text{dd}} = m_{\\text{ct}} + m_{\\text{dung môi}}$.', tag: 'Bẫy thi' },
      { id: 'fc-hh8-pu-3', front: '4 yếu tố ảnh hưởng đến tốc độ phản ứng hóa học ở lớp 8?', back: 'Nồng độ, nhiệt độ, diện tích bề mặt tiếp xúc (chất rắn) và chất xúc tác.', tag: 'Tốc độ' },
      { id: 'fc-hh8-pu-4', front: 'Cách tính nhanh hiệu suất phản ứng $H\\%$?', back: '$H\\% = \\frac{m_{\\text{thực tế}}}{m_{\\text{lí thuyết}}} \\cdot 100\\% = \\frac{n_{\\text{thực tế}}}{n_{\\text{lí thuyết}}} \\cdot 100\\%$.', tag: 'Hiệu suất' },
    ],
    keyTakeaways: [
      'Biến đổi hóa học tạo ra chất mới; tổng khối lượng chất tham gia luôn bằng tổng khối lượng sản phẩm (BTKL).',
      'Thể tích mol chất khí ở điều kiện chuẩn ($25^\\circ\\text{C}, 1\\text{ bar}$) là $24{,}79\\text{ L/mol}$.',
      'Tỉ khối $d_{A/\\text{kk}} = M_A / 29$ giúp xác định ngay chất khí nặng hay nhẹ hơn không khí để thu khí đúng cách.',
      'Nắm vững $C\\% = \\frac{m_{\\text{ct}}}{m_{\\text{dd}}} \\cdot 100\\%$ và $C_M = \\frac{n}{V}$ (nhớ đổi thể tích sang lít).',
    ],
    practiceExamTopic: 'Phản ứng hóa học, Mol và Nồng độ lớp 8',
    relatedLabIds: [
      'hoa-8-nong-do-mol-pha-loang-dung-dich',
      'hoa-6-nong-do-phan-tram-do-tan',
      'hoa-10-toc-do-phan-ung-tac-dung-khoi-luong',
    ],
  },
  {
    id: 'cur-hoahoc-08-acid-base-oxide-muoi-thang-ph',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Acid – Base – Oxide – Muối, Thang pH và Phân bón',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Acid, Base, Oxide, Muối, Thang pH (0–14) và Phân bón hóa học',
    subtitle: 'Hệ thống hóa 4 lớp hợp chất vô cơ cốt lõi, chuẩn hóa thang đo pH 0–14 và tính hàm lượng dinh dưỡng trong phân bón hóa học',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['acid', 'base', 'oxide', 'muối', 'thang pH', 'phân bón', 'lớp 8'],
    warmup: {
      hookQuestion: 'Vì sao nước cốt chanh có vị chua làm đỏ giấy quỳ tím, xà phòng nhớt làm xanh quỳ tím, còn bác nông dân lại rắc vôi bột ($\\text{CaO}$ / $\\text{Ca(OH)}_2$) xuống ruộng để khử chua đất phèn?',
      realWorldContext: 'Đất phèn chứa dư acid làm rễ cây kém phát triển. Rắc vôi (tính base) xảy ra **phản ứng trung hòa** với acid, nâng giá trị **pH** của đất trở về vùng trung tính tối ưu để cây hấp thụ phân bón tốt nhất!',
      quickTakeaway: 'Acid sinh ion $\\text{H}^+$ ($\\text{pH} < 7$, quỳ đỏ); Base sinh ion $\\text{OH}^-$ ($\\text{pH} > 7$, quỳ xanh); Thang đo chuẩn hóa **$0\\text{–}14$**; Oxide chia $4$ loại và muối tạo từ ion kim loại/$\\text{NH}_4^+$ với gốc acid.',
    },
    sections: [
      {
        id: 'sec-hh8-acid-base-ph',
        heading: '1. Acid, Base (Kiềm) và Thang đo $\\text{pH}$ chuẩn ($0\\text{–}14$)',
        body: '- **Acid** là hợp chất gồm một hay nhiều nguyên tử hydrogen liên kết với gốc acid; khi tan trong nước tạo ra **ion $\\text{H}^+$**. Dung dịch acid làm **quỳ tím hóa đỏ**, tác dụng với nhiều kim loại đứng trước $\\text{H}$ ($\\text{Mg, Al, Zn, Fe}\\dots$) sinh muối và khí $\\text{H}_2\\uparrow$. Ví dụ: $\\text{HCl}$ (hydrochloric acid — tẩy gỉ thép), $\\text{H}_2\\text{SO}_4$ (sulfuric acid — ắc quy, phân bón), $\\text{CH}_3\\text{COOH}$ (acetic acid — giấm ăn).\n- **Base** là hợp chất gồm nguyên tử kim loại liên kết với một hay nhiều nhóm hydroxide ($-\\text{OH}$), tan trong nước tạo **ion $\\text{OH}^-$**. Base tan gọi là **kiềm** ($\\text{NaOH, KOH, Ba(OH)}_2, \\text{Ca(OH)}_2$); base không tan như $\\text{Cu(OH)}_2$ (xanh lam), $\\text{Fe(OH)}_3$ (nâu đỏ), $\\text{Mg(OH)}_2$ (trắng). Dung dịch kiềm làm **quỳ tím hóa xanh**, **phenolphthalein hóa hồng** và phản ứng trung hòa với acid tạo muối và nước.\n- **Thang đo $\\text{pH}$ chuẩn từ $0$ đến $14$**: $\\text{pH} < 7$ là môi trường **acid** (càng nhỏ càng chua mạnh); $\\text{pH} = 7$ là **trung tính** (nước tinh khiết); $\\text{pH} > 7$ là môi trường **base / kiềm** (càng lớn kiềm càng mạnh).',
        callouts: [
          {
            kind: 'formula',
            title: 'Phản ứng đặc trưng của Acid và Phản ứng Trung hòa',
            content: '$$\\text{Zn} + 2\\text{HCl} \\rightarrow \\text{ZnCl}_2 + \\text{H}_2\\uparrow$$ $$\\text{NaOH} + \\text{HCl} \\rightarrow \\text{NaCl} + \\text{H}_2\\text{O}$$',
            copyableFormula: '\\text{Base} + \\text{Acid} \\rightarrow \\text{Muối} + \\text{H}_2\\text{O}',
          },
          {
            kind: 'trap',
            title: 'Chuẩn hóa thang pH $0\\text{–}14$ (tránh mâu thuẫn giữa KHTN 8 và Hóa học 11)',
            content: 'Một số dải giấy chỉ thị vạn năng ở cấp THCS chỉ in vạch phổ biến từ $1$ đến $14$, nhưng **thang $\\text{pH}$ tiêu chuẩn quốc tế và GDPT 2018 có khoảng giá trị từ $0$ đến $14$** (ví dụ dung dịch $\\text{HCl}$ $1\\text{ M}$ có $\\text{pH} = 0$). Hãy thống nhất chuẩn **$0\\text{–}14$**!',
          },
        ],
        embeddedLabId: 'hoa-8-thang-ph-chi-thi-axit-bazo',
      },
      {
        id: 'sec-hh8-oxide-muoi',
        heading: '2. Phân loại 4 nhóm Oxide và Tính chất của Muối',
        body: '**Oxide** là hợp chất gồm $2$ nguyên tố, trong đó có $1$ nguyên tố là **oxygen**. Dựa vào tính chất hóa học, oxide chia làm **4 loại**:\n1. **Oxide base**: Tác dụng với dung dịch acid tạo muối và nước (VD: $\\text{CaO, CuO, Fe}_2\\text{O}_3, \\text{Na}_2\\text{O}$). Ví dụ bột $\\text{CuO}$ đen tan trong $\\text{HCl}$ tạo dung dịch $\\text{CuCl}_2$ xanh lam.\n2. **Oxide acid**: Tác dụng với dung dịch base tạo muối và nước (VD: $\\text{CO}_2, \\text{SO}_2, \\text{P}_2\\text{O}_5, \\text{SO}_3$).\n3. **Oxide lưỡng tính**: Tác dụng được với **cả acid lẫn base** (VD: $\\text{Al}_2\\text{O}_3, \\text{ZnO}$).\n4. **Oxide trung tính**: Không tác dụng với cả acid và base (VD: $\\text{CO}, \\text{NO}$).\n\n**Muối** hình thành khi thay thế ion $\\text{H}^+$ trong acid bằng ion kim loại hoặc ion ammonium ($\\text{NH}_4^+$). Muối tham gia phản ứng trao đổi với acid, base hoặc muối khác khi sản phẩm có **chất kết tủa, chất khí hoặc nước** (VD: $\\text{NaCl} + \\text{AgNO}_3 \\rightarrow \\text{AgCl}\\downarrow\\text{ (trắng)} + \\text{NaNO}_3$).',
        comparisonTable: {
          headers: ['Phân loại Oxide', 'Ví dụ tiêu biểu', 'Khả năng phản ứng với Acid / Base'],
          rows: [
            ['Oxide base', '$\\text{Na}_2\\text{O}, \\text{CaO}, \\text{CuO}, \\text{Fe}_2\\text{O}_3$', 'Tác dụng với dung dịch acid tạo muối + nước'],
            ['Oxide acid', '$\\text{CO}_2, \\text{SO}_2, \\text{SO}_3, \\text{P}_2\\text{O}_5$', 'Tác dụng với dung dịch base tạo muối + nước'],
            ['Oxide lưỡng tính', '$\\text{Al}_2\\text{O}_3, \\text{ZnO}$', 'Tác dụng với **cả** dung dịch acid và dung dịch base'],
            ['Oxide trung tính', '$\\text{CO}, \\text{NO}$', 'Không tác dụng với cả acid và base'],
          ],
        },
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phản ứng Oxide base tác dụng với Acid',
          reactants: ['CuO', 'HCl'],
          products: ['CuCl2', 'H2O'],
          solution: [1, 2, 1, 1],
          explanation: '1 phân tử CuO màu đen tan trong 2 phân tử HCl tạo 1 phân tử muối CuCl₂ (dung dịch xanh lam) và 1 phân tử H₂O.',
        },
      },
      {
        id: 'sec-hh8-phan-bon',
        heading: '3. Phân bón hóa học và Nguyên tắc bón phân "4 đúng"',
        body: 'Cây trồng cần 3 nguyên tố đa lượng cốt lõi là **Nitrogen ($\\text{N}$), Phosphorus ($\\text{P}$) và Potassium ($\\text{K}$)**:\n- **Phân đạm (cung cấp $\\text{N}$)**: Giúp cây phát triển cành lá xanh tốt — tiêu biểu là **urea** ($(\\text{NH}_2)_2\\text{CO}$, giàu đạm nhất $\\approx 46{,}7\\%\\text{ N}$), ammonium nitrate ($\\text{NH}_4\\text{NO}_3$), ammonium sulfate ($(\\text{NH}_4)_2\\text{SO}_4$).\n- **Phân lân (cung cấp $\\text{P}$)**: Kích thích ra rễ, nở hoa, đậu hạt — superphosphate đơn/kép ($\\text{Ca(H}_2\\text{PO}_4)_2$).\n- **Phân kali (cung cấp $\\text{K}$)**: Giúp cứng cây, tăng độ ngọt và kích thước củ quả — $\\text{KCl}, \\text{K}_2\\text{SO}_4$.\n- **Phân hỗn hợp NPK**: Cung cấp đồng thời cả 3 nguyên tố $\\text{N, P, K}$.\n\nĐể tránh lãng phí và ô nhiễm nguồn nước, nông nghiệp hiện đại tuân thủ quy tắc **"4 đúng"**: **Đúng loại – Đúng liều – Đúng lúc – Đúng cách**.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo nhớ nhanh công dụng 3 loại phân Đạm – Lân – Kali',
            content: '**Đạm ($\\text{N}$) tốt lá** (xanh mướt, tăng trưởng mạnh) — **Lân ($\\text{P}$) tốt rễ, hoa** — **Kali ($\\text{K}$) chắc hạt, ngọt quả**!',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh8-ab-1',
        level: 'co_ban',
        title: 'Phân loại hợp chất vô cơ và nhận biết dung dịch bằng quỳ tím',
        problem: 'Cho 4 lọ mất nhãn chứa các dung dịch không màu: $\\text{HCl}$, $\\text{NaOH}$, $\\text{NaCl}$, $\\text{Ba(OH)}_2$. Trình bày cách nhận biết riêng dung dịch $\\text{HCl}$ và $\\text{NaCl}$ chỉ bằng giấy quỳ tím, đồng thời phân loại các oxide sau: $\\text{CuO}, \\text{SO}_2, \\text{Al}_2\\text{O}_3, \\text{CO}$.',
        steps: [
          {
            title: 'Bước 1: Dùng giấy quỳ tím thử 4 dung dịch',
            hint: 'Acid hóa đỏ, kiềm hóa xanh, muối trung hòa không đổi màu.',
            detail: '- Lọ làm quỳ tím **hóa đỏ** là **$\\text{HCl}$**.\n- Lọ **không làm đổi màu** quỳ tím là **$\\text{NaCl}$**.\n- Hai lọ làm quỳ tím **hóa xanh** là $\\text{NaOH}$ và $\\text{Ba(OH)}_2$ (cần thêm $\\text{H}_2\\text{SO}_4$ hoặc $\\text{Na}_2\\text{CO}_3$ tạo kết tủa trắng để tách $\\text{Ba(OH)}_2$).',
          },
          {
            title: 'Bước 2: Phân loại 4 oxide theo đúng nhóm',
            hint: 'Ghi nhớ cặp lưỡng tính ($\\text{Al}_2\\text{O}_3, \\text{ZnO}$) và cặp trung tính ($\\text{CO}, \\text{NO}$).',
            detail: '$\\text{CuO}$: oxide base; $\\text{SO}_2$: oxide acid; $\\text{Al}_2\\text{O}_3$: oxide lưỡng tính; $\\text{CO}$: oxide trung tính.',
          },
        ],
        finalAnswer: 'Quỳ đỏ $\\to \\text{HCl}$; không đổi màu $\\to \\text{NaCl}$; 4 oxide thuộc đúng 4 nhóm khác nhau.',
      },
      {
        id: 'ex-hh8-ab-2',
        level: 'van_dung',
        title: 'So sánh độ dinh dưỡng (% Nitrogen) giữa Urea và Ammonium Nitrate',
        problem: 'Tính phần trăm khối lượng nguyên tố Nitrogen trong hai loại phân đạm: (1) Ammonium nitrate ($\\text{NH}_4\\text{NO}_3$) và (2) Urea ($(\\text{NH}_2)_2\\text{CO}$). Loại nào có hàm lượng đạm cao hơn? (Cho $\\text{N} = 14, \\text{H} = 1, \\text{C} = 12, \\text{O} = 16$).',
        steps: [
          {
            title: 'Bước 1: Tính $\\%\\text{N}$ trong $\\text{NH}_4\\text{NO}_3$',
            hint: 'Phân tử có $2$ nguyên tử $\\text{N}$; $M = 14 + 4 + 14 + 48 = 80$.',
            detail: '$\\%\\text{N}(\\text{NH}_4\\text{NO}_3) = \\frac{2 \\cdot 14}{80} \\cdot 100\\% = \\frac{28}{80} \\cdot 100\\% = 35\\%$.',
          },
          {
            title: 'Bước 2: Tính $\\%\\text{N}$ trong Urea $(\\text{NH}_2)_2\\text{CO}$',
            hint: 'Phân tử cũng có $2$ nguyên tử $\\text{N}$; $M = 2 \\cdot (14 + 2) + 12 + 16 = 60$.',
            detail: '$\\%\\text{N}(\\text{Urea}) = \\frac{2 \\cdot 14}{60} \\cdot 100\\% = \\frac{28}{60} \\cdot 100\\% \\approx 46{,}67\\%$.',
          },
        ],
        finalAnswer: '$\\text{NH}_4\\text{NO}_3$ chứa $35\\%\\text{ N}$; Urea chứa $46{,}67\\%\\text{ N}$ nên **Urea** giàu đạm hơn.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh8-ab-1',
        kind: 'single_choice',
        question: 'Thang đo $\\text{pH}$ tiêu chuẩn dùng để đánh giá độ acid hoặc base của dung dịch nước ở $25^\\circ\\text{C}$ nằm trong khoảng giá trị nào?',
        options: ['$0$ đến $7$', '$1$ đến $10$', '$1$ đến $14$', '$0$ đến $14$'],
        answerIndex: 3,
        optionExplanations: [
          'Sai: $0$ đến $7$ chỉ là vùng acid và điểm trung tính, thiếu vùng base ($7$ đến $14$).',
          'Sai: Thiếu phần base mạnh từ $10$ đến $14$ và acid rất mạnh dưới $1$.',
          'Sai: Dải giấy chỉ thị phổ thông hay in $1\\text{–}14$, nhưng chuẩn khoa học và GDPT 2018 thống nhất thang $\\text{pH}$ là **$0$ đến $14$**.',
          'Chính xác! Thang $\\text{pH}$ chuẩn chạy từ $0$ đến $14$, với $\\text{pH} = 7$ là trung tính.',
        ],
      },
      {
        id: 'cp-hh8-ab-2',
        kind: 'true_false_4',
        question: 'Xét 4 nhận định về Acid, Base, Oxide và Muối:',
        statements: [
          {
            label: 'a',
            text: 'Dung dịch có $\\text{pH} = 10$ là môi trường base (kiềm), làm quỳ tím hóa xanh.',
            isTrue: true,
            explanation: 'Đúng: $\\text{pH} > 7$ là môi trường kiềm.',
          },
          {
            label: 'b',
            text: '$\\text{Cu(OH)}_2$ và $\\text{Fe(OH)}_3$ là hai base tan mạnh trong nước (kiềm).',
            isTrue: false,
            explanation: 'Sai: $\\text{Cu(OH)}_2$ và $\\text{Fe(OH)}_3$ là các **base KHÔNG TAN** trong nước (chỉ $\\text{NaOH, KOH, Ba(OH)}_2, \\text{Ca(OH)}_2$ tan).',
          },
          {
            label: 'c',
            text: 'Trộn dung dịch $\\text{NaCl}$ với dung dịch $\\text{AgNO}_3$ xuất hiện kết tủa trắng $\\text{AgCl}$.',
            isTrue: true,
            explanation: 'Đúng: $\\text{NaCl} + \\text{AgNO}_3 \\rightarrow \\text{AgCl}\\downarrow + \\text{NaNO}_3$.',
          },
          {
            label: 'd',
            text: 'Phân urea có công thức hóa học là $(\\text{NH}_2)_2\\text{CO}$, cung cấp nguyên tố dinh dưỡng Nitrogen.',
            isTrue: true,
            explanation: 'Đúng: Urea là loại phân đạm rắn có hàm lượng Nitrogen cao nhất ($\\approx 46{,}7\\%$).',
          },
        ],
      },
      {
        id: 'cp-hh8-ab-3',
        kind: 'short_answer',
        question: 'Phần trăm khối lượng của nguyên tố Nitrogen ($\\text{N}$) trong phân đạm ammonium nitrate ($\\text{NH}_4\\text{NO}_3$, $M = 80$) bằng bao nhiêu phần trăm?',
        acceptedAnswers: ['35', '35%', '35 %'],
        unit: '%',
        explanation: '$\\%\\text{N} = \\frac{2 \\cdot 14}{80} \\cdot 100\\% = 35\\%$.',
      },
      {
        id: 'cp-hh8-ab-4',
        kind: 'matching',
        question: 'Ghép mỗi hợp chất vô cơ với nhóm phân loại chính xác:',
        pairs: [
          { left: '$\\text{HCl}, \\text{H}_2\\text{SO}_4, \\text{CH}_3\\text{COOH}$', right: 'Acid (tạo ion $\\text{H}^+$ trong nước)' },
          { left: '$\\text{NaOH}, \\text{KOH}, \\text{Ba(OH)}_2$', right: 'Base tan (Kiềm, tạo ion $\\text{OH}^-$)' },
          { left: '$\\text{Al}_2\\text{O}_3, \\text{ZnO}$', right: 'Oxide lưỡng tính' },
          { left: '$\\text{NaCl}, \\text{CuSO}_4, \\text{NH}_4\\text{NO}_3$', right: 'Muối' },
        ],
        explanation: 'Nhận diện chuẩn 4 lớp hợp chất vô cơ là chìa khóa để viết đúng mọi phương trình phản ứng hóa học.',
      },
    ],
    flashcards: [
      { id: 'fc-hh8-ab-1', front: 'Dải giá trị thang đo $\\text{pH}$ chuẩn và ý nghĩa 3 miền?', back: 'Thang $\\text{pH}$ từ **$0$ đến $14$**: $\\text{pH} < 7$ (acid), $\\text{pH} = 7$ (trung tính), $\\text{pH} > 7$ (base/kiềm).', tag: 'Thang pH' },
      { id: 'fc-hh8-ab-2', front: '4 base tan (kiềm) phổ biến nhất cần nhớ thuộc lòng?', back: '$\\text{NaOH}, \\text{KOH}, \\text{Ba(OH)}_2, \\text{Ca(OH)}_2$ (mẹo: "Khi Nào Bạn Cần").', tag: 'Mẹo nhớ' },
      { id: 'fc-hh8-ab-3', front: 'Kể tên 2 oxide lưỡng tính và 2 oxide trung tính điển hình?', back: 'Lưỡng tính: $\\text{Al}_2\\text{O}_3, \\text{ZnO}$. Trung tính: $\\text{CO}, \\text{NO}$.', tag: 'Oxide' },
      { id: 'fc-hh8-ab-4', front: 'Quy tắc "4 đúng" khi sử dụng phân bón hóa học?', back: 'Đúng loại – Đúng liều lượng – Đúng thời điểm (lúc) – Đúng cách bón.', tag: 'Nông nghiệp' },
    ],
    keyTakeaways: [
      'Acid tạo ion $\\text{H}^+$ ($\\text{pH} < 7$, làm quỳ hóa đỏ); kiềm tạo ion $\\text{OH}^-$ ($\\text{pH} > 7$, làm quỳ hóa xanh, phenolphthalein hóa hồng).',
      'Thang $\\text{pH}$ chuẩn hóa từ $0$ đến $14$ giúp đánh giá trực quan độ chua/kiềm của đất, nước và thực phẩm.',
      'Oxide gồm 4 loại (oxide base, oxide acid, lưỡng tính, trung tính); phản ứng trao đổi của muối xảy ra khi tạo kết tủa, khí hoặc nước.',
      'Ba nhóm phân bón đa lượng là Đạm ($\\text{N}$), Lân ($\\text{P}$), Kali ($\\text{K}$) và phải bón theo quy tắc 4 đúng.',
    ],
    practiceExamTopic: 'Acid, Base, Oxide, Muối và pH lớp 8',
    relatedLabIds: [
      'hoa-8-thang-ph-chi-thi-axit-bazo',
      'hoa-11-chuan-do-axit-manh-bazo-manh',
      'hoa-11-thuy-phan-muoi-bronsted-lowry',
    ],
  },

  // =========================================================================
  // LỚP 9 — 3 CHỦ ĐỀ MỚI (chủ đề 1 Kim loại & Phi kim nằm ở hoaHoc.ts)
  // =========================================================================
  {
    id: 'cur-hoahoc-09-hop-chat-huu-co-hydrocarbon-nhien-lieu',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Hợp chất hữu cơ – Hydrocarbon và Nguồn nhiên liệu',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Hợp chất hữu cơ, Alkane (Methane), Alkene (Ethylene) và Nguồn nhiên liệu',
    subtitle: 'Bước vào thế giới hóa học hữu cơ: mạch carbon, phân biệt liên kết đơn – liên kết đôi, chưng cất dầu mỏ và chuyển dịch nhiên liệu xanh',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['hợp chất hữu cơ', 'hydrocarbon', 'methane', 'ethylene', 'trùng hợp PE', 'dầu mỏ', 'lớp 9'],
    warmup: {
      hookQuestion: 'Bình gas đun bếp, túi nilon dẻo, xăng chạy xe máy và hương trái cây chín — tất cả đều xây dựng từ bộ khung của cùng một nguyên tố hóa học nào?',
      realWorldContext: 'Đó chính là **Carbon ($\\text{C}$)**! Nhờ luôn có **hóa trị IV** và khả năng liên kết với nhau tạo mạch thẳng, mạch nhánh hay mạch vòng dài vô tận, Carbon tạo nên hàng chục triệu **hợp chất hữu cơ** tạo nền tảng cho sự sống và công nghiệp năng lượng hiện đại.',
      quickTakeaway: 'Hợp chất hữu cơ là hợp chất của Carbon (trừ $\\text{CO}, \\text{CO}_2$, muối carbonate, carbide); **Alkane** ($\\text{CH}_4$) chỉ có liên kết đơn, còn **Alkene** ($\\text{C}_2\\text{H}_4$) có liên kết đôi $\\text{C=C}$ nên dễ tham gia **phản ứng cộng** làm mất màu nước bromine và **trùng hợp**.',
    },
    sections: [
      {
        id: 'sec-hh9-dai-cuong-huu-co',
        heading: '1. Hợp chất hữu cơ, Phân loại và Mạch Carbon',
        body: '**Hợp chất hữu cơ** là hợp chất của nguyên tố **Carbon** (ngoại trừ một số hợp chất vô cơ quen thuộc như $\\text{CO}, \\text{CO}_2$, acid $\\text{H}_2\\text{CO}_3$, muối carbonate $\\text{CaCO}_3, \\text{Na}_2\\text{CO}_3$, muối cyanide $\\text{NaCN}$ và carbide).\n\nDựa vào thành phần nguyên tố, hợp chất hữu cơ chia thành $2$ nhóm lớn:\n- **Hydrocarbon**: Phân tử **chỉ gồm $2$ nguyên tố $\\text{C}$ và $\\text{H}$** (ví dụ: $\\text{CH}_4, \\text{C}_2\\text{H}_4, \\text{C}_3\\text{H}_8, \\text{C}_6\\text{H}_6$).\n- **Dẫn xuất của Hydrocarbon**: Ngoài $\\text{C, H}$ còn có thêm $\\text{O, N, Cl, Br}\\dots$ (ví dụ: $\\text{C}_2\\text{H}_5\\text{OH}, \\text{CH}_3\\text{COOH}, \\text{CH}_3\\text{Cl}, \\text{C}_6\\text{H}_{12}\\text{O}_6$).\n\nTrong mọi hợp chất hữu cơ, hóa trị quy ước luôn là **$\\text{C}(\\text{IV}), \\text{H}(\\text{I}), \\text{O}(\\text{II})$**; các nguyên tử carbon nối nhau tạo mạch không phân nhánh, mạch phân nhánh hoặc mạch vòng theo một trật tự xác định.',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy nhầm $\\text{CO}_2$ và $\\text{CaCO}_3$ là hợp chất hữu cơ!',
            content: 'Tuy chứa nguyên tố Carbon nhưng $\\text{CO}, \\text{CO}_2, \\text{CaCO}_3, \\text{NaHCO}_3, \\text{NaCN}$ thuộc **hợp chất VÔ CƠ**. Đề thi rất thường gài những chất này trong câu hỏi nhận biết chất hữu cơ!',
          },
        ],
      },
      {
        id: 'sec-hh9-methane-ethylene',
        heading: '2. Alkane (Methane $\\text{CH}_4$) và Alkene (Ethylene $\\text{C}_2\\text{H}_4$)',
        body: '**Alkane** là hydrocarbon mạch hở chỉ chứa **liên kết đơn** ($\\text{C–C}, \\text{C–H}$). Tiêu biểu nhất là **Methane ($\\text{CH}_4$)** — chất khí không màu, không mùi, nhẹ hơn không khí ($d_{\\text{CH}_4/\\text{kk}} = 16/29 \\approx 0{,}55$), rất ít tan trong nước, chiếm khoảng $95\\%$ khí thiên nhiên. Khi đốt cháy tỏa nhiệt lượng lớn: $\\text{CH}_4 + 2\\text{O}_2 \\xrightarrow{t^\\circ} \\text{CO}_2 + 2\\text{H}_2\\text{O}$.\n\n**Alkene** là hydrocarbon mạch hở chứa một **liên kết đôi $\\text{C=C}$**. Tiêu biểu là **Ethylene ($\\text{CH}_2=\\text{CH}_2$)** — do liên kết đôi có một liên kết kém bền dễ đứt nên ethylene có 3 phản ứng quan trọng:\n1. **Phản ứng cháy**: $\\text{C}_2\\text{H}_4 + 3\\text{O}_2 \\xrightarrow{t^\\circ} 2\\text{CO}_2 + 2\\text{H}_2\\text{O}$.\n2. **Phản ứng cộng (đặc trưng)**: Làm mất màu dung dịch nước bromine màu da cam: $\\text{CH}_2=\\text{CH}_2 + \\text{Br}_2 \\rightarrow \\text{BrCH}_2\\text{–CH}_2\\text{Br}$.\n3. **Phản ứng trùng hợp**: Nối nhiều phân tử ethylene thành polymer **polyethylene (nhựa PE)**: $n\\text{CH}_2=\\text{CH}_2 \\xrightarrow{t^\\circ, p, \\text{xt}} (-\\text{CH}_2\\text{–CH}_2-)_n$.',
        comparisonTable: {
          headers: ['Tiêu chí so sánh', 'Methane ($\\text{CH}_4$ — Alkane)', 'Ethylene ($\\text{C}_2\\text{H}_4$ — Alkene)'],
          rows: [
            ['Đặc điểm liên kết', 'Chỉ có $4$ liên kết đơn $\\text{C–H}$ bền', 'Có $1$ liên kết đôi $\\text{C=C}$ ($1$ liên kết kém bền)'],
            ['Với dung dịch nước $\\text{Br}_2$', 'Không làm mất màu', '**Làm mất màu** nước bromine (phản ứng cộng)'],
            ['Phản ứng trùng hợp', 'Không tham gia', 'Trùng hợp tạo nhựa PE $(-\\text{CH}_2\\text{–CH}_2-)_n$'],
            ['Ứng dụng thực tiễn', 'Nhiên liệu gas, khí thiên nhiên, biogas', 'Sản xuất nhựa PE, ethanol, kích thích quả mau chín'],
          ],
        },
        embeddedLabId: 'hoa-10-vsepr-tu-dien-methane-ch4',
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phương trình đốt cháy hoàn toàn Ethylene',
          reactants: ['C2H4', 'O2'],
          products: ['CO2', 'H2O'],
          solution: [1, 3, 2, 2],
          explanation: '1 phân tử C₂H₄ cháy cần 3 phân tử O₂ tạo 2 phân tử CO₂ và 2 phân tử H₂O (C = 2, H = 4, O = 6 ở hai vế).',
        },
      },
      {
        id: 'sec-hh9-nhien-lieu-dau-mo',
        heading: '3. Dầu mỏ, Khí thiên nhiên và Nhiên liệu sạch bảo vệ khí hậu',
        body: '**Dầu mỏ** là hỗn hợp lỏng sánh màu nâu đen gồm nhiều hydrocarbon khác nhau. Trong nhà máy lọc dầu, người ta tách dầu thô bằng **tháp chưng cất phân đoạn** dựa trên nhiệt độ sôi khác nhau: khí đốt bay lên đỉnh tháp, tiếp theo là **xăng**, **dầu hỏa**, **dầu diesel**, dầu nhờn và cặn nặng **mazut / nhựa đường** ở đáy tháp.\n\n**Khí thiên nhiên** và **khí mỏ dầu** có thành phần chính là **methane** (tới $95\\%$), tỏa nhiệt lượng cao và ít muội than hơn than đá. Tuy nhiên đốt nhiên liệu hóa thạch vẫn thải lượng lớn $\\text{CO}_2$ gây hiệu ứng nhà kính; vì vậy xu hướng toàn cầu là chuyển dịch sang **nhiên liệu sạch** như **khí hydrogen** (cháy chỉ tạo $\\text{H}_2\\text{O}$, không thải $\\text{CO}_2$), **xăng sinh học E5** và năng lượng tái tạo.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo nhận biết nhanh Methane và Ethylene trong phòng thí nghiệm',
            content: 'Dẫn lần lượt hai khí đi qua dung dịch **nước bromine** màu vàng cam: khí làm **mất màu** nước bromine là **ethylene ($\\text{C}_2\\text{H}_4$)**; khí không làm đổi màu là **methane ($\\text{CH}_4$)**!',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh9-hc-1',
        level: 'co_ban',
        title: 'Tính thể tích khí Oxygen cần đốt cháy Methane ở điều kiện chuẩn',
        problem: 'Đốt cháy hoàn toàn $4{,}958\\text{ L}$ khí methane ($\\text{CH}_4$, đkc). Tính thể tích khí oxygen (đkc) cần dùng và khối lượng $\\text{CO}_2$ sinh ra ($M_{\\text{CO}_2} = 44$).',
        steps: [
          {
            title: 'Bước 1: Quy đổi thể tích $\\text{CH}_4$ (đkc) sang số mol',
            hint: 'Dùng $n = V / 24{,}79$.',
            detail: '$n_{\\text{CH}_4} = \\frac{4{,}958}{24{,}79} = 0{,}2\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Viết phương trình cháy và tính số mol $\\text{O}_2, \\text{CO}_2$',
            hint: '$\\text{CH}_4 + 2\\text{O}_2 \\xrightarrow{t^\\circ} \\text{CO}_2 + 2\\text{H}_2\\text{O}$.',
            detail: '$n_{\\text{O}_2} = 2 \\cdot 0{,}2 = 0{,}4\\text{ mol}$; $\\quad n_{\\text{CO}_2} = 0{,}2\\text{ mol}$.',
          },
          {
            title: 'Bước 3: Tính $V_{\\text{O}_2}$ (đkc) và $m_{\\text{CO}_2}$',
            hint: 'Nhân với $24{,}79$ và $44$.',
            detail: '$V_{\\text{O}_2} = 0{,}4 \\cdot 24{,}79 = 9{,}916\\text{ L}$; $\\quad m_{\\text{CO}_2} = 0{,}2 \\cdot 44 = 8{,}8\\text{ g}$.',
          },
        ],
        finalAnswer: '$V_{\\text{O}_2} = 9{,}916\\text{ L}$ (đkc) và $m_{\\text{CO}_2} = 8{,}8\\text{ g}$.',
      },
      {
        id: 'ex-hh9-hc-2',
        level: 'van_dung',
        title: 'Xác định thành phần hỗn hợp Methane và Ethylene bằng nước Bromine',
        problem: 'Dẫn từ từ $7{,}437\\text{ L}$ (đkc) hỗn hợp khí gồm methane và ethylene qua bình đựng dung dịch nước bromine dư. Sau phản ứng thấy khối lượng bình nước bromine tăng thêm $2{,}8\\text{ g}$. Tính phần trăm thể tích mỗi khí trong hỗn hợp ban đầu ($M_{\\text{C}_2\\text{H}_4} = 28$).',
        steps: [
          {
            title: 'Bước 1: Tính tổng số mol hỗn hợp khí ban đầu',
            hint: 'Chia thể tích ở đkc cho $24{,}79$.',
            detail: '$n_{\\text{hỗn hợp}} = \\frac{7{,}437}{24{,}79} = 0{,}3\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Suy ra số mol $\\text{C}_2\\text{H}_4$ từ độ tăng khối lượng bình bromine',
            hint: 'Chỉ $\\text{C}_2\\text{H}_4$ bị giữ lại phản ứng cộng với $\\text{Br}_2$, nên $m_{\\text{bình tăng}} = m_{\\text{C}_2\\text{H}_4}$.',
            detail: '$n_{\\text{C}_2\\text{H}_4} = \\frac{2{,}8}{28} = 0{,}1\\text{ mol} \\implies n_{\\text{CH}_4} = 0{,}3 - 0{,}1 = 0{,}2\\text{ mol}$.',
          },
          {
            title: 'Bước 3: Tính phần trăm thể tích (cũng bằng phần trăm số mol)',
            hint: 'Ở cùng điều kiện, tỉ lệ thể tích bằng tỉ lệ số mol.',
            detail: '$\\%V_{\\text{C}_2\\text{H}_4} = \\frac{0{,}1}{0{,}3} \\cdot 100\\% \\approx 33{,}33\\%$; $\\quad \\%V_{\\text{CH}_4} = 100\\% - 33{,}33\\% = 66{,}67\\%$.',
          },
        ],
        finalAnswer: '$33{,}33\\%$ ethylene và $66{,}67\\%$ methane theo thể tích.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh9-hc-1',
        kind: 'single_choice',
        question: 'Dãy chất nào sau đây gồm TOÀN CÁC HYDROCARBON?',
        options: [
          '$\\text{CH}_4, \\text{C}_2\\text{H}_4, \\text{C}_3\\text{H}_8$',
          '$\\text{CH}_4, \\text{C}_2\\text{H}_5\\text{OH}, \\text{C}_2\\text{H}_4$',
          '$\\text{CO}_2, \\text{CH}_4, \\text{C}_2\\text{H}_2$',
          '$\\text{CH}_3\\text{Cl}, \\text{C}_2\\text{H}_4, \\text{C}_6\\text{H}_6$',
        ],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Cả $\\text{CH}_4, \\text{C}_2\\text{H}_4$ và $\\text{C}_3\\text{H}_8$ đều chỉ gồm $2$ nguyên tố $\\text{C}$ và $\\text{H}$.',
          'Sai: $\\text{C}_2\\text{H}_5\\text{OH}$ chứa thêm $\\text{O}$ nên là dẫn xuất hydrocarbon.',
          'Sai: $\\text{CO}_2$ là hợp chất vô cơ.',
          'Sai: $\\text{CH}_3\\text{Cl}$ chứa thêm $\\text{Cl}$ nên là dẫn xuất hydrocarbon.',
        ],
      },
      {
        id: 'cp-hh9-hc-2',
        kind: 'true_false_4',
        question: 'Xét 4 nhận định về Alkane, Alkene và nguồn nhiên liệu:',
        statements: [
          {
            label: 'a',
            text: 'Trong hợp chất hữu cơ, nguyên tử Carbon luôn có hóa trị $\\text{IV}$.',
            isTrue: true,
            explanation: 'Đúng: Mỗi nguyên tử Carbon luôn tạo tổng cộng $4$ liên kết (hóa trị IV).',
          },
          {
            label: 'b',
            text: 'Ethylene ($\\text{C}_2\\text{H}_4$) làm mất màu dung dịch nước bromine nhờ có liên kết đôi $\\text{C=C}$ kém bền.',
            isTrue: true,
            explanation: 'Đúng: Phản ứng cộng $\\text{Br}_2$ phá vỡ liên kết $\\pi$ kém bền tạo $\\text{C}_2\\text{H}_4\\text{Br}_2$ không màu.',
          },
          {
            label: 'c',
            text: 'Dầu mỏ là một chất tinh khiết có nhiệt độ sôi xác định.',
            isTrue: false,
            explanation: 'Sai: Dầu mỏ là **hỗn hợp phức tạp** của nhiều hydrocarbon có nhiệt độ sôi khác nhau, nên phải chưng cất phân đoạn để tách từng phần.',
          },
          {
            label: 'd',
            text: 'Khí hydrogen ($\\text{H}_2$) được xem là nhiên liệu sạch vì khi cháy chỉ sinh ra nước, không thải $\\text{CO}_2$.',
            isTrue: true,
            explanation: 'Đúng: $2\\text{H}_2 + \\text{O}_2 \\xrightarrow{t^\\circ} 2\\text{H}_2\\text{O}$.',
          },
        ],
      },
      {
        id: 'cp-hh9-hc-3',
        kind: 'short_answer',
        question: 'Đốt cháy hoàn toàn $0{,}1\\text{ mol}$ ethylene ($\\text{C}_2\\text{H}_4$) thu được bao nhiêu gam khí $\\text{CO}_2$ ($M = 44$)?',
        acceptedAnswers: ['8.8', '8,8', '8.8 g', '8,8 g'],
        unit: 'g',
        explanation: '$\\text{C}_2\\text{H}_4 + 3\\text{O}_2 \\xrightarrow{t^\\circ} 2\\text{CO}_2 + 2\\text{H}_2\\text{O} \\implies n_{\\text{CO}_2} = 0{,}2\\text{ mol} \\implies m_{\\text{CO}_2} = 0{,}2 \\cdot 44 = 8{,}8\\text{ g}$.',
      },
      {
        id: 'cp-hh9-hc-4',
        kind: 'matching',
        question: 'Ghép mỗi chất hoặc quy trình với đặc trưng tương ứng:',
        pairs: [
          { left: 'Methane ($\\text{CH}_4$)', right: 'Thành phần chính (~95%) của khí thiên nhiên và biogas' },
          { left: 'Ethylene ($\\text{C}_2\\text{H}_4$)', right: 'Tham gia phản ứng cộng $\\text{Br}_2$ và trùng hợp tạo nhựa PE' },
          { left: 'Chưng cất phân đoạn dầu mỏ', right: 'Tách xăng, dầu hỏa, diesel, mazut dựa vào nhiệt độ sôi' },
          { left: 'Khí Hydrogen ($\\text{H}_2$)', right: 'Nhiên liệu sạch, cháy chỉ tạo hơi nước không sinh $\\text{CO}_2$' },
        ],
        explanation: 'Liên kết chặt chẽ cấu tạo phân tử (đơn vs đôi) giúp giải thích toàn bộ tính chất và ứng dụng của hydrocarbon.',
      },
    ],
    flashcards: [
      { id: 'fc-hh9-hc-1', front: 'Các hợp chất chứa Carbon nào KHÔNG phải là hợp chất hữu cơ?', back: '$\\text{CO}, \\text{CO}_2, \\text{H}_2\\text{CO}_3$, muối carbonate ($\\text{CaCO}_3, \\text{Na}_2\\text{CO}_3$), cyanide ($\\text{NaCN}$) và carbide.', tag: 'Bẫy thi' },
      { id: 'fc-hh9-hc-2', front: 'Thuốc thử đơn giản phân biệt khí $\\text{CH}_4$ và $\\text{C}_2\\text{H}_4$?', back: 'Dung dịch nước bromine ($\\text{Br}_2$): $\\text{C}_2\\text{H}_4$ làm mất màu, $\\text{CH}_4$ không hiện tượng.', tag: 'Nhận biết' },
      { id: 'fc-hh9-hc-3', front: 'Phương trình trùng hợp điều chế nhựa PE từ Ethylene?', back: '$n\\text{CH}_2=\\text{CH}_2 \\xrightarrow{t^\\circ, p, \\text{xt}} (-\\text{CH}_2\\text{–CH}_2-)_n$ (Polyethylene).', tag: 'Polymer' },
      { id: 'fc-hh9-hc-4', front: 'Phương pháp chính chế biến dầu thô thành xăng, dầu hỏa, diesel?', back: 'Chưng cất phân đoạn dầu mỏ dựa trên sự khác nhau về nhiệt độ sôi.', tag: 'Nhiên liệu' },
    ],
    keyTakeaways: [
      'Hydrocarbon chỉ gồm $\\text{C}$ và $\\text{H}$; trong hợp chất hữu cơ $\\text{C}$ luôn có hóa trị $\\text{IV}$.',
      'Methane ($\\text{CH}_4$, alkane) chỉ có liên kết đơn, cháy tỏa nhiều nhiệt và là thành phần chính của khí thiên nhiên.',
      'Ethylene ($\\text{C}_2\\text{H}_4$, alkene) có liên kết đôi $\\text{C=C}$ nên có phản ứng cộng làm mất màu nước bromine và phản ứng trùng hợp tạo nhựa PE.',
      'Chưng cất phân đoạn dầu mỏ cung cấp xăng dầu, song cần chuyển dịch sang nhiên liệu sạch ($\\text{H}_2$, xăng E5) để giảm phát thải $\\text{CO}_2$.',
    ],
    practiceExamTopic: 'Hợp chất hữu cơ, Hydrocarbon và Nhiên liệu lớp 9',
    relatedLabIds: [
      'hoa-10-vsepr-tu-dien-methane-ch4',
      'hoa-11-alkene-lai-hoa-sp2-dong-phan-hinh-hoc',
      'hoa-12-dien-phan-nuoc-hydrogen-xanh',
    ],
  },
  {
    id: 'cur-hoahoc-09-ethylic-alcohol-acetic-acid',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Ethylic Alcohol (Ethanol) và Acetic Acid',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Ethylic Alcohol (Ethanol) và Acetic Acid (Ethanoic Acid)',
    subtitle: 'Hiểu sâu nhóm chức –OH và –COOH, tính nhanh độ cồn, phản ứng với Sodium – Đá vôi và tổng hợp Ester mùi thơm trái cây',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['ethylic alcohol', 'ethanol', 'acetic acid', 'độ cồn', 'ester hóa', 'lớp 9'],
    warmup: {
      hookQuestion: 'Tại sao chai rượu vang mở nắp để lâu ngoài không khí lại dần biến thành giấm chua, và khi đun giấm với cồn có vài giọt $\\text{H}_2\\text{SO}_4$ đặc lại tỏa ra mùi thơm ngọt như trái cây chín?',
      realWorldContext: 'Vi khuẩn men giấm đã oxi hóa **ethylic alcohol (ethanol)** bằng khí oxygen thành **acetic acid** (giấm ăn). Khi cho ethanol tác dụng ngược lại với acetic acid (xúc tác $\\text{H}_2\\text{SO}_4$ đặc, đun nóng), chúng tạo thành **ethyl acetate** — một ester có mùi thơm hoa quả đặc trưng!',
      quickTakeaway: 'Ethylic alcohol ($\\text{C}_2\\text{H}_5\\text{OH}$, nhóm $-\\text{OH}$) cháy tỏa nhiệt và tác dụng với $\\text{Na}$; Acetic acid ($\\text{CH}_3\\text{COOH}$, nhóm $-\\text{COOH}$) có đầy đủ tính acid yếu và tham gia phản ứng **ester hóa** với ethanol.',
    },
    sections: [
      {
        id: 'sec-hh9-ethanol',
        heading: '1. Ethylic Alcohol (Ethanol — $\\text{C}_2\\text{H}_5\\text{OH}$) và Khái niệm Độ cồn',
        body: '**Ethylic alcohol** (tên IUPAC: **ethanol**) có công thức phân tử $\\text{C}_2\\text{H}_6\\text{O}$ ($M = 46$), công thức cấu tạo thu gọn $\\text{CH}_3\\text{–CH}_2\\text{–OH}$ (viết gọn $\\text{C}_2\\text{H}_5\\text{OH}$). Chính nhóm **hydroxyl ($-\\text{OH}$)** quyết định tính chất hóa học đặc trưng của ethanol.\n\n- **Tính chất vật lí**: Chất lỏng không màu, mùi đặc trưng, nhẹ hơn nước ($D \\approx 0{,}789\\text{ g/mL}$), sôi ở $78{,}3^\\circ\\text{C}$, **tan vô hạn trong nước** và hòa tan tốt iodine, benzene.\n- **Độ cồn (Độ rượu)**: Là số mililít ethanol nguyên chất có trong **$100\\text{ mL}$ hỗn hợp ethanol với nước**. Ví dụ cồn y tế $70^\\circ$ nghĩa là $100\\text{ mL}$ dung dịch chứa $70\\text{ mL}$ ethanol nguyên chất và $30\\text{ mL}$ nước.\n- **Tính chất hóa học**:\n  1. **Phản ứng cháy** (ngọn lửa xanh nhạt, tỏa nhiều nhiệt): $\\text{C}_2\\text{H}_5\\text{OH} + 3\\text{O}_2 \\xrightarrow{t^\\circ} 2\\text{CO}_2 + 3\\text{H}_2\\text{O}$.\n  2. **Phản ứng với kim loại kiềm ($\\text{Na, K}$)**: $2\\text{C}_2\\text{H}_5\\text{OH} + 2\\text{Na} \\rightarrow 2\\text{C}_2\\text{H}_5\\text{ONa} + \\text{H}_2\\uparrow$.\n- **Điều chế & Ứng dụng**: Lên men tinh bột/đường glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6 \\xrightarrow{\\text{enzyme}} 2\\text{C}_2\\text{H}_5\\text{OH} + 2\\text{CO}_2$) hoặc cộng nước vào ethylene ($\\text{C}_2\\text{H}_4 + \\text{H}_2\\text{O} \\xrightarrow{\\text{H}^+, t^\\circ} \\text{C}_2\\text{H}_5\\text{OH}$). Dùng làm xăng sinh học E5, cồn sát trùng y tế, dung môi mỹ phẩm. *(Cảnh báo: Lạm dụng đồ uống có cồn gây tổn hại gan, hệ thần kinh và tai nạn giao thông.)*',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức tính Độ cồn (Độ rượu)',
            content: '$$\\text{Độ cồn} = \\frac{V_{\\text{ethanol nguyên chất}}}{V_{\\text{dung dịch cồn}}} \\cdot 100$$ Ví dụ pha $45\\text{ mL}$ ethanol nguyên chất với nước thành $100\\text{ mL}$ dung dịch ta thu được rượu $45^\\circ$.',
            copyableFormula: '\\text{Độ cồn} = \\frac{V_{\\text{C}_2\\text{H}_5\\text{OH}}}{V_{\\text{dd}}} \\cdot 100',
          },
          {
            kind: 'trap',
            title: 'Đừng bao giờ nhầm tên "Ethylic Alcohol (Ethanol)" thành "Ethylene"!',
            content: '**Ethylene** ($\\text{C}_2\\text{H}_4$) là khí alkene không có oxygen, còn **Ethylic Alcohol / Ethanol** ($\\text{C}_2\\text{H}_5\\text{OH}$) là alcohol chứa nhóm $-\\text{OH}$. Đồng thời phân biệt $\\text{C}_2\\text{H}_5\\text{OH}$ không làm đổi màu quỳ tím!',
          },
        ],
      },
      {
        id: 'sec-hh9-acetic-acid',
        heading: '2. Acetic Acid (Ethanoic Acid — $\\text{CH}_3\\text{COOH}$) và Phản ứng Ester hóa',
        body: '**Acetic acid** (tên IUPAC: **ethanoic acid**) có công thức phân tử $\\text{C}_2\\text{H}_4\\text{O}_2$ ($M = 60$), công thức cấu tạo $\\text{CH}_3\\text{–COOH}$. Nhóm **carboxyl ($-\\text{COOH}$)** quyết định tính acid yếu đặc trưng.\n\n- **Tính chất vật lí**: Chất lỏng không màu, vị chua, mùi đặc trưng, sôi ở $118^\\circ\\text{C}$, tan vô hạn trong nước. **Giấm ăn** là dung dịch acetic acid có nồng độ khoảng **$2\\%\\text{–}5\\%$** (điều chế bằng lên men giấm từ ethanol loãng: $\\text{C}_2\\text{H}_5\\text{OH} + \\text{O}_2 \\xrightarrow{\\text{men giấm}} \\text{CH}_3\\text{COOH} + \\text{H}_2\\text{O}$).\n- **Tính chất hóa học**:\n  1. **Tính acid yếu đầy đủ**: Làm **quỳ tím hóa đỏ**, tác dụng với kim loại trước $\\text{H}$ ($\\text{Mg, Zn}$ giải phóng $\\text{H}_2$), tác dụng với oxide base ($\\text{CuO}$), base ($\\text{NaOH}$) và **muối carbonate ($\\text{CaCO}_3$)** giải phóng khí $\\text{CO}_2\\uparrow$ (ứng dụng tẩy cặn ấm đun nước!).\n  2. **Phản ứng Ester hóa (thuận nghịch)**: Tác dụng với ethanol khi có $\\text{H}_2\\text{SO}_4$ đặc, đun nóng tạo **ethyl acetate** ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$) là chất lỏng nhẹ hơn nước, không tan, mùi thơm dễ chịu.',
        comparisonTable: {
          headers: ['Phản ứng thử', 'Ethylic Alcohol ($\\text{C}_2\\text{H}_5\\text{OH}$)', 'Acetic Acid ($\\text{CH}_3\\text{COOH}$)', 'Ghi chú nhận biết'],
          rows: [
            ['Giấy quỳ tím', 'Không đổi màu', '**Hóa đỏ**', 'Cách nhận biết nhanh nhất'],
            ['Kim loại Sodium ($\\text{Na}$)', 'Có phản ứng (sủi $\\text{H}_2$)', 'Có phản ứng (sủi $\\text{H}_2$)', 'Không dùng $\\text{Na}$ để phân biệt 2 chất!'],
            ['Đá vôi ($\\text{CaCO}_3$) / Baking soda', 'Không phản ứng', '**Sủi bọt khí $\\text{CO}_2$**', 'Nhận biết tốt acid hữu cơ'],
            ['Dung dịch $\\text{NaOH}$', 'Không phản ứng', 'Phản ứng trung hòa tạo $\\text{CH}_3\\text{COONa}$', 'Chỉ nhóm $-\\text{COOH}$ phản ứng base'],
          ],
        },
        embeddedLabId: 'hoa-12-can-bang-phan-ung-ester-hoa',
        embeddedWidget: {
          kind: 'chem_balancer',
          title: 'Cân bằng phản ứng Acetic acid tẩy cặn đá vôi CaCO₃',
          reactants: ['CH3COOH', 'CaCO3'],
          products: ['(CH3COO)2Ca', 'CO2', 'H2O'],
          solution: [2, 1, 1, 1, 1],
          explanation: '2 phân tử CH₃COOH tác dụng với 1 phân tử CaCO₃ tạo 1 (CH₃COO)₂Ca, 1 CO₂ và 1 H₂O.',
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh9-ea-1',
        level: 'co_ban',
        title: 'Tính thể tích ethanol nguyên chất và khối lượng khí $\\text{H}_2$ từ độ cồn',
        problem: 'a) Trong $500\\text{ mL}$ cồn sát trùng $70^\\circ$ có chứa bao nhiêu mililít ethanol nguyên chất?\nb) Cho $9{,}2\\text{ g}$ ethanol nguyên chất ($M = 46$) tác dụng hoàn toàn với kim loại $\\text{Na}$ dư. Tính thể tích khí $\\text{H}_2$ thu được ở điều kiện chuẩn ($24{,}79\\text{ L/mol}$).',
        steps: [
          {
            title: 'Bước 1: Áp dụng công thức độ cồn cho câu (a)',
            hint: '$V_{\\text{C}_2\\text{H}_5\\text{OH}} = V_{\\text{dd}} \\cdot \\frac{\\text{Độ cồn}}{100}$.',
            detail: '$V_{\\text{C}_2\\text{H}_5\\text{OH}} = 500 \\cdot \\frac{70}{100} = 350\\text{ mL}$.',
          },
          {
            title: 'Bước 2: Tính số mol ethanol và viết phương trình phản ứng với $\\text{Na}$ (b)',
            hint: '$2\\text{C}_2\\text{H}_5\\text{OH} + 2\\text{Na} \\rightarrow 2\\text{C}_2\\text{H}_5\\text{ONa} + \\text{H}_2\\uparrow$ (tỉ lệ $2 : 1$).',
            detail: '$n_{\\text{C}_2\\text{H}_5\\text{OH}} = \\frac{9{,}2}{46} = 0{,}2\\text{ mol} \\implies n_{\\text{H}_2} = \\frac{0{,}2}{2} = 0{,}1\\text{ mol}$.',
          },
          {
            title: 'Bước 3: Tính thể tích $\\text{H}_2$ ở đkc',
            hint: 'Nhân $n_{\\text{H}_2}$ với $24{,}79\\text{ L/mol}$.',
            detail: '$V_{\\text{H}_2} = 0{,}1 \\cdot 24{,}79 = 2{,}479\\text{ L}$.',
          },
        ],
        finalAnswer: 'a) $350\\text{ mL}$ ethanol nguyên chất; b) $V_{\\text{H}_2} = 2{,}479\\text{ L}$ (đkc).',
      },
      {
        id: 'ex-hh9-ea-2',
        level: 'van_dung',
        title: 'Tính khối lượng Ethyl Acetate thu được có hiệu suất phản ứng',
        problem: 'Đun nóng $6{,}0\\text{ g}$ acetic acid ($M = 60$) với lượng dư ethanol có xúc tác $\\text{H}_2\\text{SO}_4$ đặc, biết hiệu suất phản ứng ester hóa đạt $80\\%$. Tính khối lượng ethyl acetate ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$, $M = 88$) thu được.',
        steps: [
          {
            title: 'Bước 1: Tính số mol acetic acid tham gia theo lí thuyết',
            hint: 'Vì ethanol lấy dư nên tính theo acetic acid.',
            detail: '$n_{\\text{CH}_3\\text{COOH}} = \\frac{6{,}0}{60} = 0{,}1\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Áp dụng hiệu suất $80\\%$ tìm số mol ester thực tế',
            hint: '$\\text{CH}_3\\text{COOH} + \\text{C}_2\\text{H}_5\\text{OH} \\xrightleftharpoons{\\text{H}_2\\text{SO}_4\\text{ đặc},\\, t^\\circ} \\text{CH}_3\\text{COOC}_2\\text{H}_5 + \\text{H}_2\\text{O}$.',
            detail: '$n_{\\text{ester thực tế}} = 0{,}1 \\cdot 80\\% = 0{,}08\\text{ mol}$.',
          },
          {
            title: 'Bước 3: Tính khối lượng ethyl acetate',
            hint: 'Nhân số mol thực tế với $M = 88$.',
            detail: '$m_{\\text{ester}} = 0{,}08 \\cdot 88 = 7{,}04\\text{ g}$.',
          },
        ],
        finalAnswer: '$m_{\\text{CH}_3\\text{COOC}_2\\text{H}_5} = 7{,}04\\text{ g}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh9-ea-1',
        kind: 'single_choice',
        question: 'Thuốc thử nào sau đây KHÔNG dùng để phân biệt dung dịch ethanol ($\\text{C}_2\\text{H}_5\\text{OH}$) và dung dịch acetic acid ($\\text{CH}_3\\text{COOH}$)?',
        options: ['Giấy quỳ tím', 'Kim loại Sodium ($\\text{Na}$)', 'Đá vôi ($\\text{CaCO}_3$)', 'Bột $\\text{NaHCO}_3$'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Quỳ tím phân biệt được ngay (acetic acid hóa đỏ, ethanol không đổi màu).',
          'Chính xác! Cả ethanol và acetic acid (cũng như nước trong dung dịch) đều tác dụng với $\\text{Na}$ giải phóng khí $\\text{H}_2$, nên không phân biệt được.',
          'Sai: Đá vôi chỉ sủi bọt khí $\\text{CO}_2$ với acetic acid, không phản ứng với ethanol.',
          'Sai: $\\text{NaHCO}_3$ chỉ sủi bọt khí $\\text{CO}_2$ với acetic acid.',
        ],
      },
      {
        id: 'cp-hh9-ea-2',
        kind: 'true_false_4',
        question: 'Đánh giá 4 phát biểu về Ethylic Alcohol (Ethanol) và Acetic Acid:',
        statements: [
          {
            label: 'a',
            text: 'Độ cồn là số mililít ethanol nguyên chất có trong $100\\text{ mL}$ hỗn hợp ethanol với nước.',
            isTrue: true,
            explanation: 'Đúng: Đây là định nghĩa chuẩn của độ cồn (độ rượu).',
          },
          {
            label: 'b',
            text: 'Giấm ăn dùng trong nấu nướng là dung dịch acetic acid có nồng độ khoảng $2\\%\\text{–}5\\%$.',
            isTrue: true,
            explanation: 'Đúng: Nồng độ $2\\text{–}5\\%$ an toàn và có vị chua dịu thích hợp làm gia vị.',
          },
          {
            label: 'c',
            text: 'Nhóm chức quyết định tính chất hóa học đặc trưng của ethanol là nhóm $-\\text{COOH}$.',
            isTrue: false,
            explanation: 'Sai: Nhóm chức đặc trưng của ethanol là nhóm **$-\\text{OH}$** (hydroxyl); nhóm $-\\text{COOH}$ là của acetic acid.',
          },
          {
            label: 'd',
            text: 'Phản ứng giữa acetic acid và ethanol (xúc tác $\\text{H}_2\\text{SO}_4$ đặc, đun nóng) gọi là phản ứng ester hóa.',
            isTrue: true,
            explanation: 'Đúng: Sản phẩm là ethyl acetate ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$) có mùi thơm hoa quả và nước.',
          },
        ],
      },
      {
        id: 'cp-hh9-ea-3',
        kind: 'short_answer',
        question: 'Pha $90\\text{ mL}$ ethanol nguyên chất với nước cất để thu được đúng $200\\text{ mL}$ dung dịch rượu. Tính độ cồn của dung dịch thu được.',
        acceptedAnswers: ['45', '45°', '45 độ'],
        unit: '°',
        explanation: '$\\text{Độ cồn} = \\frac{90}{200} \\cdot 100 = 45^\\circ$.',
      },
      {
        id: 'cp-hh9-ea-4',
        kind: 'matching',
        question: 'Ghép mỗi phản ứng với sản phẩm đặc trưng tương ứng:',
        pairs: [
          { left: 'Lên men glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$)', right: 'Tạo ethanol ($\\text{C}_2\\text{H}_5\\text{OH}$) và khí $\\text{CO}_2$' },
          { left: 'Lên men giấm từ ethanol loãng + $\\text{O}_2$', right: 'Tạo acetic acid ($\\text{CH}_3\\text{COOH}$) và nước' },
          { left: '$\\text{CH}_3\\text{COOH} + \\text{C}_2\\text{H}_5\\text{OH}$ ($\\text{H}_2\\text{SO}_4$ đặc, $t^\\circ$)', right: 'Tạo ethyl acetate ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$) mùi thơm trái cây' },
          { left: '$\\text{CH}_3\\text{COOH} + \\text{CaCO}_3$', right: 'Tạo muối calcium acetate, nước và khí $\\text{CO}_2$' },
        ],
        explanation: 'Chuỗi chuyển hóa Glucose $\\to$ Ethanol $\\to$ Acetic acid $\\to$ Ethyl acetate là trục xương sống của hóa hữu cơ lớp 9.',
      },
    ],
    flashcards: [
      { id: 'fc-hh9-ea-1', front: 'Công thức cấu tạo và phân tử khối của Ethanol và Acetic Acid?', back: 'Ethanol: $\\text{C}_2\\text{H}_5\\text{OH}$ ($M = 46$); Acetic acid: $\\text{CH}_3\\text{COOH}$ ($M = 60$).', tag: 'Cấu tạo' },
      { id: 'fc-hh9-ea-2', front: 'Rượu $40^\\circ$ nghĩa là gì?', back: 'Trong $100\\text{ mL}$ dung dịch rượu có chứa $40\\text{ mL}$ ethanol nguyên chất (và $60\\text{ mL}$ nước).', tag: 'Độ cồn' },
      { id: 'fc-hh9-ea-3', front: 'Hai phương pháp sản xuất Ethanol phổ biến nhất?', back: '1) Lên men tinh bột/glucose nhờ enzyme; 2) Cộng hợp nước vào khí ethylene ($\\text{C}_2\\text{H}_4 + \\text{H}_2\\text{O}$).', tag: 'Điều chế' },
      { id: 'fc-hh9-ea-4', front: 'Cách tẩy cặn vôi ($\\text{CaCO}_3$) bám dưới đáy ấm đun nước bằng nguyên liệu nhà bếp?', back: 'Dùng **giấm ăn** ($\\text{CH}_3\\text{COOH}$ $2\\text{–}5\\%$) vì acetic acid hòa tan $\\text{CaCO}_3$ thành muối tan và khí $\\text{CO}_2$.', tag: 'Đời sống' },
    ],
    keyTakeaways: [
      'Ethylic alcohol (ethanol, $\\text{C}_2\\text{H}_5\\text{OH}$) có nhóm $-\\text{OH}$, tan vô hạn trong nước, cháy tỏa nhiệt và tác dụng với $\\text{Na}$ sinh $\\text{H}_2$.',
      'Độ cồn cho biết số mililít ethanol nguyên chất trong $100\\text{ mL}$ dung dịch cồn.',
      'Acetic acid ($\\text{CH}_3\\text{COOH}$) có nhóm $-\\text{COOH}$, thể hiện đầy đủ tính chất của một acid yếu và tác dụng với đá vôi giải phóng $\\text{CO}_2$.',
      'Phản ứng ester hóa giữa acetic acid và ethanol (xúc tác $\\text{H}_2\\text{SO}_4$ đặc, $t^\\circ$) là phản ứng thuận nghịch tạo ethyl acetate mùi thơm trái cây.',
    ],
    practiceExamTopic: 'Ethylic Alcohol và Acetic Acid lớp 9',
    relatedLabIds: [
      'hoa-12-can-bang-phan-ung-ester-hoa',
      'hoa-12-glucose-mach-vong-len-men-ethanol',
      'hoa-11-phenol-alcohol-anh-huong-vong-thom',
    ],
  },
  {
    id: 'cur-hoahoc-09-lipid-carbohydrate-protein-polymer',
    subject: 'hoa_hoc',
    subjectLabel: 'Hóa học',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Lipid – Carbohydrate – Protein và Polymer',
    chapterOrder: 4,
    lessonOrder: 1,
    title: 'Lipid, Carbohydrate, Protein và Polymer – Vật liệu đời sống',
    subtitle: 'Giải mã 3 đại phân tử dinh dưỡng của sự sống và thế giới vật liệu polymer hiện đại từ chất dẻo, tơ sợi đến cao su và composite',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['lipid', 'chất béo', 'glucose', 'tinh bột', 'protein', 'polymer', 'lớp 9'],
    warmup: {
      hookQuestion: 'Vì sao khi nấu canh cua lại xuất hiện từng mảng gạch cua nổi lên trên mặt nồi, và tại sao nhỏ một giọt dung dịch iodine nâu vào lát khoai lang cắt tươi lại lập tức hóa xanh tím đậm?',
      realWorldContext: 'Gạch cua nổi lên là hiện tượng **đông tụ protein** dưới tác dụng của nhiệt độ, còn màu xanh tím đặc trưng của lát khoai là phản ứng nhận biết **tinh bột** bằng dung dịch iodine! Bốn nhóm chất **Lipid, Carbohydrate, Protein và Polymer** hiện diện từ bữa ăn hằng ngày đến mọi vật liệu công nghệ quanh ta.',
      quickTakeaway: 'Chất béo xà phòng hóa tạo xà phòng + glycerol; Glucose tráng bạc và lên men; Tinh bột tạo màu xanh tím với iodine; Protein bị thủy phân thành amino acid và đông tụ bởi nhiệt/acid; Polymer tạo từ vô số mắt xích nối dài.',
    },
    sections: [
      {
        id: 'sec-hh9-lipid-carbohydrate',
        heading: '1. Lipid (Chất béo) và Carbohydrate (Glucose – Saccharose – Tinh bột – Cellulose)',
        body: '**Lipid** là những hợp chất hữu cơ có trong tế bào sống, **không tan trong nước** nhưng tan tốt trong dung môi hữu cơ (xăng, benzene). **Chất béo** là triester của glycerol và các acid béo, có công thức tổng quát $(\\text{RCOO})_3\\text{C}_3\\text{H}_5$, nhẹ hơn nước, tồn tại ở thể lỏng (dầu thực vật) hoặc rắn (mỡ động vật). Khi đun với kiềm ($\\text{NaOH}$), chất béo tham gia **phản ứng xà phòng hóa**: $(\\text{RCOO})_3\\text{C}_3\\text{H}_5 + 3\\text{NaOH} \\xrightarrow{t^\\circ} 3\\text{RCOONa (xà phòng)} + \\text{C}_3\\text{H}_5(\\text{OH})_3\\text{ (glycerol)}$.\n\n**Carbohydrate** gồm 3 nhóm quen thuộc:\n- **Glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$, $M = 180$)**: Có nhiều trong quả nho chín, mật ong và máu người ($\\approx 0{,}1\\%$). Có **phản ứng tráng bạc** với dung dịch $\\text{AgNO}_3/\\text{NH}_3$ và **lên men rượu** thành ethanol + $\\text{CO}_2$.\n- **Saccharose ($\\text{C}_{12}\\text{H}_{22}\\text{O}_{11}$, $M = 342$)**: Có nhiều trong mía, củ cải đường. **KHÔNG** có phản ứng tráng bạc trực tiếp, nhưng thủy phân (xúc tác acid/enzyme) tạo glucose và fructose.\n- **Tinh bột và Cellulose ($(\\text{C}_6\\text{H}_{10}\\text{O}_5)_n$)**: Đều thủy phân hoàn toàn tạo **glucose**. **Tinh bột** (gạo, ngô, khoai, sắn) tạo **màu xanh tím** với dung dịch iodine ($\\text{I}_2$); **Cellulose** (bông, gỗ, tre, giấy) tạo khung màng tế bào thực vật và **không** đổi màu với iodine.',
        comparisonTable: {
          headers: ['Carbohydrate', 'Công thức', 'Phản ứng tráng bạc trực tiếp', 'Thử bằng dung dịch Iodine ($\\text{I}_2$)'],
          rows: [
            ['Glucose', '$\\text{C}_6\\text{H}_{12}\\text{O}_6$', '**Có** (tạo lớp bạc $\\text{Ag}$ sáng bóng)', 'Không đổi màu'],
            ['Saccharose', '$\\text{C}_{12}\\text{H}_{22}\\text{O}_{11}$', 'Không (phải thủy phân trước)', 'Không đổi màu'],
            ['Tinh bột', '$(\\text{C}_6\\text{H}_{10}\\text{O}_5)_n$', 'Không', '**Chuyển màu xanh tím** đặc trưng'],
            ['Cellulose', '$(\\text{C}_6\\text{H}_{10}\\text{O}_5)_n$', 'Không', 'Không đổi màu'],
          ],
        },
        embeddedLabId: 'hoa-12-glucose-mach-vong-len-men-ethanol',
      },
      {
        id: 'sec-hh9-protein-polymer',
        heading: '2. Protein và Thế giới Polymer – Chống "ô nhiễm trắng"',
        body: '**Protein** là các đại phân tử sinh học có trong thịt, cá, trứng, sữa, tóc, tơ tằm — được xây dựng từ các đơn vị **amino acid** nối nhau qua liên kết peptide. Ba tính chất dễ nhận diện của protein:\n1. **Phản ứng thủy phân** (nhờ acid, kiềm hoặc enzyme tiêu hóa) cắt nhỏ thành hỗn hợp **amino acid**.\n2. **Sự đông tụ**: Protein đông tụ thành khối rắn khi đun nóng (luộc trứng, nấu canh cua) hoặc gặp acid/base (vắt chanh vào sữa tươi).\n3. **Phân hủy nhiệt**: Đốt cháy tóc, len lông cừu hay tơ tằm sinh **mùi khét đặc trưng** (giúp phân biệt vải lụa/len thật với vải bông cellulose cháy như giấy!).\n\n**Polymer** là chất có khối lượng phân tử rất lớn do nhiều **mắt xích** liên kết với nhau tạo nên, gồm **polymer thiên nhiên** (tinh bột, cellulose, protein, tơ tằm, cao su thiên nhiên) và **polymer tổng hợp** (nhựa PE, PP, PVC, tơ nylon-6,6, cao su buna). Bốn nhóm vật liệu polymer chính là **chất dẻo**, **tơ**, **cao su** và **vật liệu composite** (nhựa nền kết hợp cốt sợi siêu bền dùng làm vỏ tàu, cánh máy bay).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Vì sao không rửa sạch vết dầu mỡ bằng nước lã mà cần xà phòng?',
            content: 'Chất béo không tan trong nước nên nước lã chỉ trôi tuột qua vết dầu. Phân tử xà phòng có một đầu ưa nước và một đuôi ưa dầu giúp tách vết dầu thành giọt nhỏ lơ lửng rồi cuốn trôi theo dòng nước.',
          },
          {
            kind: 'trap',
            title: 'Cảnh báo "Ô nhiễm trắng" từ đồ nhựa khó phân hủy',
            content: 'Túi nilon (PE) và đồ nhựa dùng $1$ lần có thể mất hàng trăm năm mới phân hủy trong tự nhiên, gây tắc nghẽn cống rãnh, thoái hóa đất và tạo vi nhựa xâm nhập chuỗi thức ăn. Hãy hạn chế dùng nhựa $1$ lần và phân loại để tái chế!',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép thuốc thử hoặc hiện tượng với chất hữu cơ tương ứng',
          pairs: [
            { left: 'Dung dịch $\\text{AgNO}_3/\\text{NH}_3$ đun nóng tạo gương bạc', right: 'Nhận biết Glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$)' },
            { left: 'Nhỏ dung dịch $\\text{I}_2$ chuyển màu xanh tím', right: 'Nhận biết Hồ tinh bột' },
            { left: 'Đốt cháy có mùi khét như tóc cháy, đông tụ khi đun nóng', right: 'Nhận biết Protein (tơ tằm, lòng trắng trứng)' },
            { left: 'Đun với $\\text{NaOH}$ tạo xà phòng và glycerol', right: 'Phản ứng xà phòng hóa Chất béo' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-hh9-hc4-1',
        level: 'co_ban',
        title: 'Phân biệt nhanh 3 dung dịch Glucose, Saccharose và Hồ tinh bột',
        problem: 'Có 3 ống nghiệm mất nhãn đựng riêng biệt các dung dịch: glucose, saccharose và hồ tinh bột. Trình bày cách nhận biết từng ống nghiệm bằng phương pháp hóa học.',
        steps: [
          {
            title: 'Bước 1: Nhỏ dung dịch Iodine ($\\text{I}_2$) vào 3 mẫu thử',
            hint: 'Thuốc thử đặc trưng nhất của hồ tinh bột là iodine.',
            detail: 'Mẫu xuất hiện **màu xanh tím** là **hồ tinh bột**. Hai mẫu còn lại không đổi màu.',
          },
          {
            title: 'Bước 2: Cho 2 mẫu còn lại tác dụng với dung dịch $\\text{AgNO}_3/\\text{NH}_3$ đun nóng nhẹ',
            hint: 'Glucose có phản ứng tráng bạc, còn saccharose thì không.',
            detail: 'Mẫu tạo **lớp bạc sáng bóng** bám thành ống nghiệm là **glucose**. Mẫu không có hiện tượng là **saccharose**.',
          },
        ],
        finalAnswer: 'Dùng dung dịch $\\text{I}_2$ nhận hồ tinh bột (xanh tím) $\\to$ dùng $\\text{AgNO}_3/\\text{NH}_3$ nhận glucose (tráng bạc), còn lại là saccharose.',
      },
      {
        id: 'ex-hh9-hc4-2',
        level: 'van_dung',
        title: 'Tính lượng Ethanol và khí $\\text{CO}_2$ (đkc) khi lên men Glucose',
        problem: 'Lên men $90\\text{ g}$ glucose ($M = 180$) với hiệu suất đạt $80\\%$. Tính khối lượng ethanol ($M = 46$) và thể tích khí $\\text{CO}_2$ (đkc) thu được.',
        steps: [
          {
            title: 'Bước 1: Tính số mol glucose ban đầu và viết phương trình lên men',
            hint: '$\\text{C}_6\\text{H}_{12}\\text{O}_6 \\xrightarrow{\\text{enzyme}} 2\\text{C}_2\\text{H}_5\\text{OH} + 2\\text{CO}_2\\uparrow$.',
            detail: '$n_{\\text{glucose}} = \\frac{90}{180} = 0{,}5\\text{ mol}$.',
          },
          {
            title: 'Bước 2: Tính số mol ethanol và $\\text{CO}_2$ thực tế theo hiệu suất $80\\%$',
            hint: 'Theo PTHH tỉ lệ là $1 : 2 : 2$, sau đó nhân hiệu suất $0{,}8$.',
            detail: '$n_{\\text{C}_2\\text{H}_5\\text{OH}} = n_{\\text{CO}_2} = 2 \\cdot 0{,}5 \\cdot 0{,}8 = 0{,}8\\text{ mol}$.',
          },
          {
            title: 'Bước 3: Quy đổi sang khối lượng ethanol và thể tích $\\text{CO}_2$ ở đkc',
            hint: 'Dùng $M_{\\text{ethanol}} = 46$ và $V_{\\text{đkc}} = 24{,}79\\,n$.',
            detail: '$m_{\\text{C}_2\\text{H}_5\\text{OH}} = 0{,}8 \\cdot 46 = 36{,}8\\text{ g}$; $\\quad V_{\\text{CO}_2} = 0{,}8 \\cdot 24{,}79 = 19{,}832\\text{ L}$.',
          },
        ],
        finalAnswer: '$m_{\\text{ethanol}} = 36{,}8\\text{ g}$ và $V_{\\text{CO}_2} = 19{,}832\\text{ L}$ (đkc).',
      },
    ],
    checkpoints: [
      {
        id: 'cp-hh9-hc4-1',
        kind: 'single_choice',
        question: 'Hiện tượng gạch cua nổi thành tảng khi đun nóng nước lọc cua đồng thuộc tính chất nào của protein?',
        options: ['Phản ứng lên men', 'Phản ứng thủy phân', 'Sự đông tụ protein', 'Phản ứng tráng bạc'],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Lên men là phản ứng chuyển hóa đường (carbohydrate) nhờ vi sinh vật.',
          'Sai: Thủy phân là quá trình cắt đứt chuỗi protein thành các amino acid.',
          'Chính xác! Dưới tác dụng của nhiệt độ, protein hòa tan trong nước cua bị đông tụ thành khối rắn nổi lên trên.',
          'Sai: Tráng bạc là tính chất của glucose, không phải protein.',
        ],
      },
      {
        id: 'cp-hh9-hc4-2',
        kind: 'true_false_4',
        question: 'Đánh giá 4 phát biểu về Lipid, Carbohydrate, Protein và Polymer:',
        statements: [
          {
            label: 'a',
            text: 'Chất béo là triester của glycerol với các acid béo và nhẹ hơn nước.',
            isTrue: true,
            explanation: 'Đúng: Dầu ăn và mỡ đều không tan và nổi lên trên mặt nước.',
          },
          {
            label: 'b',
            text: 'Cả tinh bột và cellulose đều bị thủy phân hoàn toàn tạo ra glucose.',
            isTrue: true,
            explanation: 'Đúng: $(\\text{C}_6\\text{H}_{10}\\text{O}_5)_n + n\\text{H}_2\\text{O} \\xrightarrow{\\text{H}^+, t^\\circ} n\\text{C}_6\\text{H}_{12}\\text{O}_6$.',
          },
          {
            label: 'c',
            text: 'Nhựa polyethylene (PE) và tơ nylon-6,6 là các polymer thiên nhiên.',
            isTrue: false,
            explanation: 'Sai: PE và nylon-6,6 là **polymer tổng hợp** do con người điều chế từ dầu mỏ.',
          },
          {
            label: 'd',
            text: 'Để phân biệt sợi tơ tằm (protein) và sợi bông (cellulose), có thể đốt thử: tơ tằm có mùi khét như tóc cháy.',
            isTrue: true,
            explanation: 'Đúng: Protein chứa nitrogen và sulfur nên khi cháy sinh mùi khét rất đặc trưng.',
          },
        ],
      },
      {
        id: 'cp-hh9-hc4-3',
        kind: 'short_answer',
        question: 'Thủy phân hoàn toàn $1\\text{ mol}$ chất béo $(\\text{RCOO})_3\\text{C}_3\\text{H}_5$ cần vừa đủ bao nhiêu mol $\\text{NaOH}$?',
        acceptedAnswers: ['3', '3 mol'],
        unit: 'mol',
        explanation: 'Chất béo là triester (có $3$ nhóm ester) nên $1\\text{ mol}$ chất béo luôn tác dụng với $3\\text{ mol}$ $\\text{NaOH}$.',
      },
      {
        id: 'cp-hh9-hc4-4',
        kind: 'matching',
        question: 'Ghép mỗi đại phân tử với đơn vị cấu tạo cơ bản (hoặc nguồn gốc) của nó:',
        pairs: [
          { left: 'Protein', right: 'Cấu tạo từ các đơn vị amino acid' },
          { left: 'Tinh bột & Cellulose', right: 'Polymer thiên nhiên tạo từ các mắt xích glucose' },
          { left: 'Chất béo (Triglyceride)', right: 'Triester của glycerol và acid béo' },
          { left: 'Polyethylene (nhựa PE)', right: 'Polymer tổng hợp từ monomer ethylene ($\\text{CH}_2=\\text{CH}_2$)' },
        ],
        explanation: 'Nắm đúng đơn vị cấu tạo giúp liên thông trực tiếp lên chương trình Hóa hữu cơ lớp 12.',
      },
    ],
    flashcards: [
      { id: 'fc-hh9-hc4-1', front: 'Sản phẩm của phản ứng xà phòng hóa chất béo bằng $\\text{NaOH}$?', back: 'Muối sodium của acid béo (**xà phòng** $3\\text{RCOONa}$) và **glycerol** ($\\text{C}_3\\text{H}_5(\\text{OH})_3$).', tag: 'Lipid' },
      { id: 'fc-hh9-hc4-2', front: 'Phân biệt nhanh Tinh bột và Cellulose bằng hóa chất?', back: 'Nhỏ dung dịch **iodine ($\\text{I}_2$)**: hồ tinh bột chuyển **màu xanh tím**, cellulose không đổi màu.', tag: 'Carbohydrate' },
      { id: 'fc-hh9-hc4-3', front: '3 dấu hiệu nhận diện Protein trong đời sống?', back: 'Thủy phân ra amino acid; đông tụ bởi nhiệt/acid; đốt cháy có mùi khét như tóc cháy.', tag: 'Protein' },
      { id: 'fc-hh9-hc4-4', front: '4 nhóm vật liệu Polymer phổ biến nhất trong công nghiệp?', back: 'Chất dẻo (PE, PP, PVC), Tơ sợi (nylon, tơ tằm), Cao su (thiên nhiên, buna) và Composite.', tag: 'Polymer' },
    ],
    keyTakeaways: [
      'Chất béo không tan trong nước, nhẹ hơn nước và bị xà phòng hóa trong kiềm tạo xà phòng + glycerol.',
      'Glucose tráng bạc và lên men rượu; Saccharose thủy phân tạo glucose + fructose; Hồ tinh bột hóa xanh tím với iodine.',
      'Protein được xây từ amino acid, dễ đông tụ bởi nhiệt/acid và cháy có mùi khét đặc trưng.',
      'Vật liệu polymer gồm chất dẻo, tơ, cao su và composite; cần giảm dùng đồ nhựa $1$ lần để chống "ô nhiễm trắng".',
    ],
    practiceExamTopic: 'Lipid, Carbohydrate, Protein và Polymer lớp 9',
    relatedLabIds: [
      'hoa-12-ester-lipid-xa-phong-hoa',
      'hoa-12-glucose-mach-vong-len-men-ethanol',
      'hoa-12-amino-acid-zwitterion-diem-dang-dien',
    ],
  },
];
