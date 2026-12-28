import type { CurriculumLesson } from './types';

export const SINH_HOC_LESSONS: CurriculumLesson[] = [
  {
    id: 'cur-sinhhoc-10-te-bao-nhan-thuc-mang',
    subject: 'sinh_hoc',
    subjectLabel: 'Sinh học',
    grade: 10,
    educationLevel: 'THPT',
    chapter: 'Cấu trúc tế bào và Trao đổi chất qua màng',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Cấu trúc Tế bào nhân thực và Vận chuyển các chất qua màng sinh chất',
    subtitle: 'Khám phá hệ thống bào quan 3D, mô hình khảm lỏng của màng sinh chất và cơ chế thẩm thấu – co nguyên sinh',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['tế bào nhân thực', 'bào quan', 'màng sinh chất', 'thẩm thấu', 'vận chuyển chủ động', 'lớp 10'],
    warmup: {
      hookQuestion: 'Tại sao khi ướp muối vào lát dưa chuột tươi thì chỉ sau 10 phút dưa bị mềm nhũn và chảy ra rất nhiều nước?',
      realWorldContext: 'Môi trường nước muối bên ngoài có nồng độ chất tan cao hơn dịch tế bào (**ưu trương**), khiến nước từ bên trong tế bào thực vật thẩm thấu ồ ạt ra ngoài làm tế bào mất sức trương (**co nguyên sinh**). Mọi sự sống đều phụ thuộc vào khả năng kiểm soát xuất – nhập siêu tinh vi của màng sinh chất.',
      quickTakeaway: 'Tế bào nhân thực có nhân hoàn chỉnh và hệ bào quan có màng bao bọc; màng sinh chất cấu tạo theo mô hình **khảm lỏng** (lớp kép phospholipid + protein) điều khiển vận chuyển thụ động và chủ động.',
    },
    sections: [
      {
        id: 'sec-bao-quan-nhan-thuc',
        heading: '1. Hệ thống Bào quan trong Tế bào nhân thực',
        body: 'Khác với tế bào nhân sơ (vi khuẩn không có màng nhân, không có bào quan có màng), tế bào nhân thực (động vật, thực vật, nấm) có nhân chứa vật chất di truyền ADN bao bọc bởi màng kép và hệ thống các bào quan chuyên hóa sâu sắc:\n- **Nhân tế bào**: trung tâm điều khiển mọi hoạt động sống.\n- **Ti thể** (màng kép, có ADN vòng & ribosome riêng): "nhà máy điện" hô hấp tế bào tạo năng lượng **ATP**.\n- **Lục lạp** (chỉ có ở thực vật/tảo, màng kép, có ADN riêng): quang hợp chuyển quang năng thành hóa năng.\n- **Ribosome** (không có màng): nơi tổng hợp chuỗi polypeptide (protein).\n- **Lưới nội chất & Bộ máy Golgi**: tổng hợp, đóng gói, biến đổi và phân phối protein/lipid.',
        callouts: [
          {
            kind: 'intuition',
            title: 'Hình dung tế bào như một "thành phố công nghiệp thu nhỏ"',
            content: 'Nhân tế bào là **tòa thị chính** lưu bản thiết kế (ADN); ribosome là **dây chuyền lắp ráp** protein; bộ máy Golgi là **bưu cục đóng gói & vận chuyển**; ti thể là **nhà máy phát điện** (ATP); lysosome là **trạm tái chế rác thải**; còn màng sinh chất là **cổng hải quan thông minh**!',
          },
          {
            kind: 'trap',
            title: 'Bẫy nhận diện số lớp màng của các bào quan',
            content: 'Rất hay gặp trong đề thi:\n- **Không có màng**: Ribosome, trung thể.\n- **Màng đơn (1 lớp)**: Lưới nội chất, bộ máy Golgi, lysosome, không bào, peroxisome.\n- **Màng kép (2 lớp)**: Nhân tế bào, **Ti thể**, **Lục lạp** (đặc biệt ti thể và lục lạp đều chứa ADN vòng riêng có thể tự nhân đôi độc lập!).',
          },
        ],
        embeddedLabId: 'sinh-10-te-bao-nhan-thuc-bao-quan',
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi bào quan tế bào nhân thực với chức năng cốt lõi',
          pairs: [
            { left: 'Ti thể (màng kép)', right: 'Hô hấp tế bào, tổng hợp phần lớn ATP' },
            { left: 'Ribosome (không màng)', right: 'Nơi dịch mã tổng hợp chuỗi polypeptide' },
            { left: 'Bộ máy Golgi (màng đơn)', right: 'Biến đổi, đóng gói và phân phối sản phẩm' },
            { left: 'Lục lạp (chỉ có ở tế bào quang hợp)', right: 'Quang hợp chuyển năng lượng ánh sáng thành chất hữu cơ' },
          ],
        },
      },
      {
        id: 'sec-mang-sinh-chat-van-chuyen',
        heading: '2. Mô hình Khảm lỏng và Cơ chế Vận chuyển các chất qua màng',
        body: 'Màng sinh chất có cấu trúc **khảm lỏng**: khung nền là lớp kép phospholipid (đầu ưa nước hướng ra ngoài và vào tế bào chất, đuôi kị nước quay vào giữa), xen khảm các phân tử protein xuyên màng, protein bám màng và cholesterol (tăng độ ổn định cơ học ở tế bào động vật).',
        comparisonTable: {
          headers: ['Tiêu chí', 'Vận chuyển thụ động', 'Vận chuyển chủ động', 'Nhập bào / Xuất bào'],
          rows: [
            ['Chiều gradient nồng độ', 'Từ nơi nồng độ cao $\\to$ thấp (xuôi chiều)', 'Từ nơi nồng độ thấp $\\to$ cao (ngược chiều)', 'Chất kích thước rất lớn (protein, vi khuẩn)'],
            ['Tiêu tốn năng lượng ATP?', '**Không** tiêu tốn ATP', '**Có** tiêu tốn ATP', '**Có** tiêu tốn ATP'],
            ['Con đường đi qua màng', 'Trực tiếp qua lớp kép phospholipid hoặc qua kênh protein', 'Bắt buộc qua **bơm protein** đặc hiệu (như bơm $\\text{Na}^+/\\text{K}^+$)', 'Biến dạng màng sinh chất tạo túi bọc (túi tiết)'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Bản chất của Thẩm thấu (Osmosis)',
            content: 'Thẩm thấu là sự khuếch tán thụ động của các phân tử **nước** qua màng bán thấm (nhờ kênh protein aquaporin) từ nơi có **thế nước cao** (nồng độ chất tan thấp — nhược trương) sang nơi có **thế nước thấp** (nồng độ chất tan cao — ưu trương).',
            copyableFormula: '\\text{Nước đi từ Nhược trương (loãng)} \\longrightarrow \\text{Ưu trương (đặc)}',
          },
        ],
        embeddedLabId: 'sinh-10-mang-sinh-chat-tham-thau-co-nguyen-sinh',
      },
      {
        id: 'sec-moi-truong-tham-thau',
        heading: '3. Phản ứng của Tế bào động vật vs Thực vật trong 3 loại môi trường',
        body: 'Khi đặt tế bào vào dung dịch **ưu trương**, nước thoát ra ngoài làm tế bào hồng cầu teo lại (nhăn nheo), còn tế bào thực vật bị **co nguyên sinh** (màng tách khỏi thành cellulose). Khi đặt vào dung dịch **nhược trương** (nước cất), nước tràn vào: tế bào hồng cầu (không có thành tế bào) sẽ trương phồng và **vỡ tan**, còn tế bào thực vật chỉ căng cứng (**trương nước**) mà không vỡ nhờ thành cellulose bền chắc!',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo nhớ nhanh 3 từ khóa: "Ưu teo – Nhược trương – Đẳng nguyên"',
            content: '- Môi trường **Ưu trương** (bên ngoài mặn/đặc hơn): nước rút ra $\\implies$ tế bào **teo / co nguyên sinh**.\n- Môi trường **Nhược trương** (bên ngoài loãng hơn): nước tràn vào $\\implies$ tế bào **trương** (hồng cầu dễ vỡ).\n- Môi trường **Đẳng trương** (như nước muối sinh lí $\\text{NaCl}$ $0{,}9\\%$): lượng nước vào $=$ ra $\\implies$ giữ **nguyên** hình dạng.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-sh10-tb-1',
        level: 'co_ban',
        title: 'Phân loại con đường vận chuyển qua màng sinh chất',
        problem: 'Hãy xác định cơ chế vận chuyển (khuếch tán trực tiếp, khuếch tán tăng cường qua kênh protein, vận chuyển chủ động hay nhập bào) của 4 trường hợp sau: (1) Khí $\\text{O}_2$ từ phế nang vào máu; (2) Glucose từ ruột non vào tế bào khi nồng độ trong ruột cao hơn; (3) Ion $\\text{K}^+$ bơm từ ngoài ($5\\text{ mM}$) vào trong tế bào ($140\\text{ mM}$); (4) Tế bào bạch cầu "nuốt" vi khuẩn.',
        steps: [
          {
            title: 'Bước 1: Phân tích kích thước, tính phân cực và chiều nồng độ của (1) và (2)',
            hint: 'Chất nhỏ, không phân cực đi thẳng qua lớp kép phospholipid; chất phân cực/lớn cần kênh protein.',
            detail: '(1) $\\text{O}_2$ nhỏ, không phân cực, đi xuôi chiều nồng độ $\\implies$ **khuếch tán đơn giản** qua lớp kép phospholipid. (2) Glucose kích thước lớn, phân cực, đi xuôi chiều nồng độ $\\implies$ **khuếch tán tăng cường** qua protein kênh/mang.',
          },
          {
            title: 'Bước 2: Phân tích (3) dựa trên chiều gradient nồng độ',
            hint: 'So sánh $5\\text{ mM}$ (thấp) với $140\\text{ mM}$ (cao).',
            detail: '(3) Ion $\\text{K}^+$ đi từ nồng độ thấp ($5\\text{ mM}$) sang nồng độ cao ($140\\text{ mM}$) — ngược chiều gradient nên bắt buộc là **vận chuyển chủ động** (tốn ATP và bơm protein).',
          },
          {
            title: 'Bước 3: Phân tích (4) dựa trên kích thước đối tượng',
            hint: 'Vi khuẩn lớn gấp hàng nghìn lần kênh protein.',
            detail: '(4) Bạch cầu lõm màng sinh chất bao bọc vi khuẩn là hình thức **thực bào (nhập bào)**, có tiêu tốn ATP.',
          },
        ],
        finalAnswer: '(1) Khuếch tán đơn giản; (2) Khuếch tán tăng cường; (3) Vận chuyển chủ động; (4) Thực bào (nhập bào).',
      },
      {
        id: 'ex-sh10-tb-2',
        level: 'van_dung',
        title: 'Giải thích ứng dụng thực tế của hiện tượng thẩm thấu trong y tế và đời sống',
        problem: 'Tại sao khi truyền dịch tĩnh mạch cho bệnh nhân, y tá phải dùng dung dịch muối sinh lí $\\text{NaCl}$ $0{,}9\\%$ mà tuyệt đối không được truyền nước cất tinh khiết? Nếu nhỏ vài giọt dung dịch đường đậm đặc $30\\%$ lên tiêu bản biểu bì hành tím dưới kính hiển vi, ta sẽ quan sát thấy gì?',
        steps: [
          {
            title: 'Bước 1: So sánh áp suất thẩm thấu của nước cất và $\\text{NaCl}$ $0{,}9\\%$ với hồng cầu',
            hint: 'Hồng cầu là tế bào động vật không có thành tế bào bảo vệ.',
            detail: 'Dung dịch $\\text{NaCl}$ $0{,}9\\%$ là môi trường **đẳng trương** với huyết tương giúp tế bào hồng cầu giữ nguyên hình dạng. Nước cất là môi trường cực **nhược trương**: nếu truyền vào máu, nước tràn ồ ạt vào hồng cầu làm hồng cầu trương phồng và **vỡ tan (tan huyết)** gây nguy hiểm tính mạng.',
          },
          {
            title: 'Bước 2: Xác định loại môi trường của dung dịch đường $30\\%$ với tế bào hành tím',
            hint: 'Dung dịch đường $30\\%$ rất đặc so với dịch không bào.',
            detail: 'Dung dịch đường $30\\%$ là môi trường **ưu trương**, có thế nước thấp hơn bên trong tế bào biểu bì hành tím.',
          },
          {
            title: 'Bước 3: Mô tả hiện tượng quan sát dưới kính hiển vi',
            hint: 'Nước rút ra khỏi không bào trung tâm có màu tím.',
            detail: 'Nước thẩm thấu ra ngoài làm khối chất nguyên sinh và không bào màu tím co gọn lại, tách rời khỏi thành tế bào cellulose — hiện tượng **co nguyên sinh**.',
          },
        ],
        finalAnswer: 'Nước cất gây vỡ hồng cầu do nhược trương (cần $\\text{NaCl}$ $0{,}9\\%$ đẳng trương); tế bào hành tím trong đường $30\\%$ xảy ra hiện tượng co nguyên sinh.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-sh10-tb-1',
        kind: 'single_choice',
        question: 'Cặp bào quan nào sau đây trong tế bào nhân thực đều có cấu tạo màng kép và chứa ADN vòng riêng?',
        options: ['Ti thể và Lục lạp', 'Ribosome và Lưới nội chất', 'Bộ máy Golgi và Lysosome', 'Không bào và Trung thể'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Cả ti thể và lục lạp đều có màng kép, chứa ADN vòng nhỏ và ribosome 70S riêng (minh chứng thuyết nội cộng sinh).',
          'Sai: ribosome không có màng, lưới nội chất chỉ có màng đơn.',
          'Sai: bộ máy Golgi và lysosome đều chỉ có màng đơn và không chứa ADN.',
          'Sai: không bào có màng đơn, trung thể không có màng.',
        ],
      },
      {
        id: 'cp-sh10-tb-2',
        kind: 'true_false_4',
        question: 'Đặt một tế bào hồng cầu người và một tế bào lá cây vào cùng một cốc nước cất (môi trường nhược trương). Xét 4 nhận định sau:',
        statements: [
          {
            label: 'a',
            text: 'Nước di chuyển từ cốc nước cất vào bên trong cả hai tế bào theo cơ chế thẩm thấu.',
            isTrue: true,
            explanation: 'Đúng: Nước đi từ môi trường nhược trương (nước cất) vào trong dịch tế bào có nồng độ chất tan cao hơn.',
          },
          {
            label: 'b',
            text: 'Quá trình nước đi vào tế bào qua kênh aquaporin tiêu tốn rất nhiều năng lượng ATP.',
            isTrue: false,
            explanation: 'Sai: Thẩm thấu qua aquaporin là vận chuyển **thụ động** xuôi chiều thế nước, KHÔNG tiêu tốn ATP.',
          },
          {
            label: 'c',
            text: 'Tế bào hồng cầu sẽ trương phồng lên và bị vỡ do không có thành tế bào.',
            isTrue: true,
            explanation: 'Đúng: Tế bào động vật thiếu thành cellulose vững chắc nên không chịu được sức trương nước quá lớn.',
          },
          {
            label: 'd',
            text: 'Tế bào lá cây trương căng lên nhưng không bị vỡ nhờ có thành tế bào bằng cellulose.',
            isTrue: true,
            explanation: 'Đúng: Thành cellulose cứng tạo áp suất thành cân bằng lại sức trương, giữ tế bào thực vật đứng vững.',
          },
        ],
      },
      {
        id: 'cp-sh10-tb-3',
        kind: 'short_answer',
        question: 'Cấu trúc bào quan KHÔNG có màng bao bọc, làm nhiệm vụ tổng hợp protein trong mọi loại tế bào sống (cả nhân sơ lẫn nhân thực) tên là gì?',
        acceptedAnswers: ['ribosome', 'riboxom', 'ribôxôm'],
        explanation: 'Ribosome (gồm rARN và protein) là bào quan không có màng, hiện diện ở mọi tế bào sống để thực hiện dịch mã tổng hợp protein.',
      },
      {
        id: 'cp-sh10-tb-4',
        kind: 'matching',
        question: 'Ghép mỗi môi trường thẩm thấu với trạng thái của tế bào sống:',
        pairs: [
          { left: 'Tế bào thực vật trong dung dịch ưu trương', right: 'Xảy ra hiện tượng co nguyên sinh' },
          { left: 'Tế bào hồng cầu trong nước cất (nhược trương)', right: 'Trương nước và vỡ tan (tan huyết)' },
          { left: 'Tế bào hồng cầu trong $\\text{NaCl}$ $0{,}9\\%$ (đẳng trương)', right: 'Giữ nguyên hình đĩa lõm hai mặt bình thường' },
          { left: 'Bơm $\\text{Na}^+/\\text{K}^+$ đẩy ion ngược chiều nồng độ', right: 'Vận chuyển chủ động tiêu tốn ATP' },
        ],
        explanation: 'Thành tế bào cellulose tạo nên sự khác biệt sống còn giữa thực vật và động vật khi gặp môi trường nhược trương.',
      },
    ],
    flashcards: [
      { id: 'fc-sh10-tb-1', front: 'Cấu trúc "khảm lỏng" của màng sinh chất gồm 2 thành phần chính nào?', back: 'Lớp kép phospholipid (tạo tính lỏng linh động) và các phân tử protein xuyên/bám màng (tạo tính khảm thực hiện chức năng).', tag: 'Màng tế bào' },
      { id: 'fc-sh10-tb-2', front: 'Ba bào quan có màng kép ở tế bào thực vật?', back: 'Nhân tế bào, Ti thể và Lục lạp.', tag: 'Bào quan' },
      { id: 'fc-sh10-tb-3', front: 'Hai đặc điểm phân biệt vận chuyển chủ động với vận chuyển thụ động?', back: 'Vận chuyển chủ động đi **ngược chiều gradient nồng độ** (thấp $\\to$ cao) và **tiêu tốn năng lượng ATP**.', tag: 'Vận chuyển' },
      { id: 'fc-sh10-tb-4', front: 'Kênh protein chuyên biệt vận chuyển phân tử nước qua màng tên là gì?', back: 'Kênh **Aquaporin** (thẩm thấu thụ động, không tốn ATP).', tag: 'Thẩm thấu' },
    ],
    keyTakeaways: [
      'Ti thể và lục lạp là hai bào quan chuyển hóa năng lượng có màng kép và chứa ADN vòng riêng.',
      'Màng sinh chất có tính thấm chọn lọc nhờ cấu trúc khảm lỏng gồm lớp kép phospholipid và protein.',
      'Vận chuyển thụ động đi xuôi chiều nồng độ (không tốn ATP); vận chuyển chủ động đi ngược chiều nồng độ (tốn ATP).',
      'Nước luôn thẩm thấu từ môi trường nhược trương sang ưu trương; thành cellulose bảo vệ tế bào thực vật không vỡ khi gặp nước cất.',
    ],
    practiceExamTopic: 'Cấu trúc tế bào nhân thực và Vận chuyển qua màng',
    relatedLabIds: [
      'sinh-10-te-bao-nhan-thuc-bao-quan',
      'sinh-10-mang-sinh-chat-tham-thau-co-nguyen-sinh',
      'sinh-10-ty-the-ho-hap-te-bao-atp',
      'sinh-10-luc-lap-quang-hop-pha-sang-calvin',
    ],
  },
  {
    id: 'cur-sinhhoc-10-chu-ki-nguyen-phan-giam-phan',
    subject: 'sinh_hoc',
    subjectLabel: 'Sinh học',
    grade: 10,
    educationLevel: 'THPT',
    chapter: 'Chu kì tế bào và Phân bào',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Chu kì tế bào, Nguyên phân – Giảm phân và Biến đổi NST – ADN',
    subtitle: 'Theo dõi chính xác số lượng NST, chromatid và hàm lượng ADN qua từng kì phân bào, phân biệt cơ chế tạo biến dị tổ hợp trong giảm phân',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['chu kì tế bào', 'nguyên phân', 'giảm phân', 'NST', 'trao đổi chéo', 'lớp 10'],
    warmup: {
      hookQuestion: 'Từ một hợp tử ban đầu bé xíu, bằng cách nào cơ thể người lớn lên với hàng chục nghìn tỉ tế bào có bộ gen giống hệt nhau — còn các giao tử tinh trùng và trứng lại mang bộ gen giảm một nửa và đa dạng vô tận?',
      realWorldContext: '**Nguyên phân** nhân bản chính xác bộ nhiễm sắc thể ($2n \\to 2n$) giúp cơ thể sinh trưởng và chữa lành vết thương; trong khi **Giảm phân** chia đôi bộ NST ($2n \\to n$) kèm trao đổi chéo tạo ra hàng triệu tổ hợp giao tử khác biệt — lý do anh chị em ruột vẫn có ngoại hình và cá tính khác nhau!',
      quickTakeaway: 'Kì trung gian nhân đôi ADN ở pha $S$; Nguyên phân cho $2$ tế bào con $2n$ giống hệt mẹ; Giảm phân gồm $1$ lần nhân đôi và $2$ lần phân chia tạo $4$ tế bào con đơn bội $n$.',
    },
    sections: [
      {
        id: 'sec-chu-ki-te-bao',
        heading: '1. Chu kì tế bào và Các điểm kiểm soát chống ung thư',
        body: 'Chu kì tế bào gồm **kì trung gian** (chiếm phần lớn thời gian, chia làm 3 pha: $G_1$ tổng hợp chất và tăng kích thước, $S$ **nhân đôi ADN và NST** từ đơn sang kép, $G_2$ chuẩn bị protein thoi phân bào) và **pha $M$** (phân chia nhân và phân chia tế bào chất).\n\nHệ thống $3$ điểm kiểm soát ($G_1$, $G_2/M$, và điểm kiểm soát thoi phân bào $M$) giám sát sai hỏng ADN và sự gắn chính xác của NST lên thoi vô sắc. Khi các điểm kiểm soát này mất tác dụng do đột biến gen điều hòa, tế bào phân chia mất kiểm soát tạo thành **khối u ung thư**.',
        callouts: [
          {
            kind: 'intuition',
            title: 'Vì sao phải nhân đôi ADN ở pha $S$ trước khi chia?',
            content: 'Nếu muốn chia một bộ sách $46$ cuốn cho hai người sao cho mỗi người đều giữ đủ bộ $46$ cuốn hoàn chỉnh, bắt buộc phải photo nhân đôi toàn bộ ở pha $S$ thành $46$ cặp bản sao (NST kép) trước khi tách đều sang hai bên ở kì sau!',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp đúng thứ tự 4 kì chính của quá trình Nguyên phân',
          prompt: 'Hãy sắp xếp 4 kì phân chia nhân theo đúng diễn biến tự nhiên:',
          correctOrder: [
            'Kì đầu: NST kép bắt đầu co xoắn, màng nhân tiêu biến, hình thành thoi phân bào',
            'Kì giữa: NST kép co xoắn cực đại và xếp thành 1 hàng ngang trên mặt phẳng xích đạo',
            'Kì sau: Hai chromatid tách nhau ở tâm động thành NST đơn, phân li về 2 cực tế bào',
            'Kì cuối: NST đơn tháo xoắn, màng nhân tái lập, tế bào chất phân chia thành 2 tế bào con 2n',
          ],
        },
      },
      {
        id: 'sec-nguyen-phan-nst',
        heading: '2. Biến đổi số lượng NST, Chromatid và công thức Nguyên phân',
        body: 'Hiểu quy tắc đếm NST (mỗi tâm động tính là **1 NST**, dù là NST đơn hay NST kép có 2 chromatid) giúp bạn điền chính xác tuyệt đối bảng biến đổi NST qua mọi kì của nguyên phân mà không bao giờ nhầm.',
        comparisonTable: {
          headers: ['Kì của Nguyên phân (từ tế bào $2n$)', 'Số NST trong tế bào', 'Trạng thái NST', 'Số Chromatid', 'Số tâm động'],
          rows: [
            ['Kì đầu & Kì giữa', '$2n$', 'NST kép', '$4n$', '$2n$'],
            ['Kì sau (đã tách tâm động)', '$4n$', 'NST đơn', '$0$', '$4n$'],
            ['Kì cuối (mỗi tế bào con sau tách)', '$2n$', 'NST đơn', '$0$', '$2n$'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức tính số tế bào con và số NST trong Nguyên phân',
            content: 'Từ $a$ tế bào ban đầu ($2n$) nguyên phân liên tiếp $k$ lần với tốc độ bằng nhau:\n- Tổng số tế bào con tạo thành: $$N_{\\text{tb}} = a \\cdot 2^k$$ - Số NST đơn môi trường nội bào cần cung cấp: $$N_{\\text{NST cc}} = a \\cdot 2n \\cdot (2^k - 1)$$',
            copyableFormula: 'N_{\\text{tb}} = a \\cdot 2^k, \\quad N_{\\text{NST cc}} = a \\cdot 2n \\cdot (2^k - 1)',
          },
          {
            kind: 'trap',
            title: 'Bẫy đếm số chromatid ở Kì sau Nguyên phân!',
            content: 'Ngay khi hai chromatid chị em tách khỏi nhau ở tâm động vào **Kì sau nguyên phân**, chúng lập tức trở thành các **NST đơn độc lập**! Vì vậy ở kì sau nguyên phân, số NST tăng vọt lên $4n$ đơn, còn **số chromatid bằng $0$** (KHÔNG phải $4n$!).',
          },
        ],
        embeddedLabId: 'sinh-10-nguyen-phan-bien-doi-nst-adn',
      },
      {
        id: 'sec-giam-phan-trao-doi-cheo',
        heading: '3. Giảm phân, Trao đổi chéo và Nguồn gốc Biến dị tổ hợp',
        body: 'Giảm phân chỉ xảy ra ở tế bào sinh dục chín gồm $1$ lần nhân đôi ADN nhưng $2$ lần phân bào liên tiếp (Giảm phân I và Giảm phân II). Hai sự kiện độc nhất chỉ có ở **Giảm phân I** tạo nên sự đa dạng di truyền khổng lồ:\n1. **Kì đầu I**: Các cặp NST tương đồng tiếp hợp và có thể **trao đổi chéo** các đoạn chromatid không chị em (cơ sở tế bào học của hoán vị gen).\n2. **Kì giữa I & Kì sau I**: Các cặp NST kép tương đồng xếp thành **2 hàng** trên mặt phẳng xích đạo rồi phân li độc lập về hai cực (không tách tâm động ở kì sau I!), giảm số lượng NST từ $2n$ kép xuống $n$ kép.',
        callouts: [
          {
            kind: 'tip',
            title: 'So sánh 1 giây Kì giữa Nguyên phân vs Kì giữa Giảm phân I',
            content: 'Nhìn hình vẽ tế bào dưới kính hiển vi: thấy các NST kép xếp thành **1 hàng** $\\implies$ Kì giữa Nguyên phân (hoặc Giảm phân II nếu số NST là $n$ kép); thấy các cặp NST kép xếp thành **2 hàng sóng đôi** $\\implies$ chắc chắn $100\\%$ là **Kì giữa Giảm phân I**!',
          },
        ],
        embeddedLabId: 'sinh-10-giam-phan-tao-giao-tu-don-boi',
      },
    ],
    workedExamples: [
      {
        id: 'ex-sh10-pb-1',
        level: 'co_ban',
        title: 'Tính số tế bào con và số NST môi trường cung cấp khi nguyên phân',
        problem: 'Một tế bào sinh dưỡng của ruồi giấm ($2n = 8$) tiến hành nguyên phân liên tiếp $3$ lần. Tính tổng số tế bào con tạo thành, tổng số NST trong các tế bào con và số NST đơn mà môi trường nội bào đã cung cấp.',
        steps: [
          {
            title: 'Bước 1: Tính tổng số tế bào con sau $k = 3$ lần nguyên phân',
            hint: 'Áp dụng $N_{\\text{tb}} = 2^k$.',
            detail: 'Từ $1$ tế bào ban đầu, sau $3$ lần nguyên phân liên tiếp tạo ra $2^3 = 8$ tế bào con (mỗi tế bào vẫn mang bộ $2n = 8$ NST).',
          },
          {
            title: 'Bước 2: Tính tổng số NST hiện có trong các tế bào con',
            hint: 'Lấy số tế bào con nhân bộ NST $2n = 8$.',
            detail: 'Tổng số NST trong $8$ tế bào con là $8 \\cdot 8 = 64$ NST đơn.',
          },
          {
            title: 'Bước 3: Trừ đi bộ NST ban đầu để tìm số NST môi trường cung cấp',
            hint: 'Dùng $N_{\\text{cc}} = 2n(2^k - 1)$.',
            detail: 'Số NST đơn môi trường cung cấp là $64 - 8 = 56$ NST (hoặc $8 \\cdot (2^3 - 1) = 8 \\cdot 7 = 56$ NST).',
          },
        ],
        finalAnswer: '$8$ tế bào con, tổng $64$ NST và môi trường cung cấp $56$ NST đơn.',
      },
      {
        id: 'ex-sh10-pb-2',
        level: 'van_dung',
        title: 'Đếm số lượng NST và Chromatid qua từng kì của Giảm phân ở người ($2n = 46$)',
        problem: 'Xét $1$ tế bào sinh tinh ở người có $2n = 46$ NST bước vào giảm phân bình thường. Hãy xác định số NST, số chromatid ở: (a) Kì giữa I; (b) Kì giữa II (mỗi tế bào); (c) Kết thúc Giảm phân II tạo ra bao nhiêu tinh trùng và mỗi tinh trùng có bao nhiêu NST?',
        steps: [
          {
            title: 'Bước 1: Phân tích Kì giữa I (a)',
            hint: 'Trước giảm phân I, $46$ NST đơn đã nhân đôi thành $46$ NST kép.',
            detail: 'Ở Kì giữa I có $2n = 46$ NST kép, gồm $46 \\cdot 2 = 92$ chromatid và $46$ tâm động (xếp thành $23$ cặp song song trên mặt phẳng xích đạo).',
          },
          {
            title: 'Bước 2: Phân tích Kì giữa II (b)',
            hint: 'Sau Giảm phân I, mỗi tế bào con chỉ nhận một nửa số NST kép ($n$ kép).',
            detail: 'Ở Kì giữa II, mỗi tế bào có $n = 23$ NST kép, gồm $23 \\cdot 2 = 46$ chromatid và $23$ tâm động.',
          },
          {
            title: 'Bước 3: Kết quả cuối cùng sau Giảm phân II (c)',
            hint: '$1$ tế bào sinh tinh tạo $4$ tinh trùng đơn bội ($n$ NST đơn).',
            detail: 'Kết thúc Giảm phân II thu được **$4$ tinh trùng**, mỗi tinh trùng chứa $n = 23$ NST đơn ($0$ chromatid).',
          },
        ],
        finalAnswer: '(a) $46$ NST kép, $92$ chromatid; (b) $23$ NST kép, $46$ chromatid; (c) $4$ tinh trùng, mỗi tinh trùng có $23$ NST đơn.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-sh10-pb-1',
        kind: 'single_choice',
        question: 'Trong chu kì tế bào nhân thực, quá trình nhân đôi ADN và nhiễm sắc thể diễn ra ở pha nào?',
        options: ['Pha $S$ của kì trung gian', 'Pha $G_1$ của kì trung gian', 'Kì giữa của nguyên phân', 'Kì sau của nguyên phân'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Pha $S$ (Synthesis) là giai đoạn nhân đôi ADN, biến mỗi NST đơn thành NST kép gồm 2 chromatid chị em.',
          'Sai: pha $G_1$ là pha sinh trưởng, tổng hợp bào quan và chuẩn bị vật liệu cho pha $S$.',
          'Sai: ở kì giữa, NST đã ở sẵn trạng thái kép từ pha $S$ và co xoắn cực đại.',
          'Sai: kì sau là giai đoạn phân li các chromatid thành NST đơn về hai cực.',
        ],
      },
      {
        id: 'cp-sh10-pb-2',
        kind: 'true_false_4',
        question: 'Xét $1$ tế bào sinh dưỡng có bộ NST $2n = 14$ thực hiện nguyên phân bình thường. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Ở kì giữa nguyên phân, trong tế bào có $14$ NST kép và $28$ chromatid.',
            isTrue: true,
            explanation: 'Đúng: Số NST kép là $2n = 14$, mỗi NST kép gồm $2$ chromatid nên tổng có $28$ chromatid.',
          },
          {
            label: 'b',
            text: 'Ở kì sau nguyên phân, trong tế bào có $28$ NST đơn và $0$ chromatid.',
            isTrue: true,
            explanation: 'Đúng: Hai chromatid tách nhau ở tâm động trở thành $4n = 28$ NST đơn độc lập, không còn chromatid.',
          },
          {
            label: 'c',
            text: 'Hiện tượng tiếp hợp và trao đổi chéo giữa các cặp NST tương đồng diễn ra mạnh ở kì đầu nguyên phân.',
            isTrue: false,
            explanation: 'Sai: Tiếp hợp và trao đổi chéo là đặc trưng của **kì đầu Giảm phân I**, không xảy ra trong nguyên phân bình thường.',
          },
          {
            label: 'd',
            text: 'Hình thái đặc trưng của NST dễ quan sát nhất dưới kính hiển vi vào kì giữa vì lúc này NST co xoắn cực đại.',
            isTrue: true,
            explanation: 'Đúng: Kì giữa NST đóng xoắn cực đại, ngắn và dày nhất nên luôn được chọn để lập bộ NST (karyotype).',
          },
        ],
      },
      {
        id: 'cp-sh10-pb-3',
        kind: 'short_answer',
        question: 'Có $5$ tế bào sinh tinh ở động vật tiến hành giảm phân bình thường sẽ tạo ra tối đa bao nhiêu tinh trùng?',
        acceptedAnswers: ['20', '20 tinh trùng'],
        explanation: 'Mỗi tế bào sinh tinh giảm phân tạo $4$ tinh trùng $\\implies 5 \\cdot 4 = 20$ tinh trùng. (Lưu ý: $1$ tế bào sinh trứng chỉ tạo $1$ trứng và $3$ thể cực!).',
      },
      {
        id: 'cp-sh10-pb-4',
        kind: 'matching',
        question: 'Ghép mỗi kì phân bào với đặc điểm nhận diện chuẩn xác:',
        pairs: [
          { left: 'Kì đầu Giảm phân I', right: 'Tiếp hợp và trao đổi chéo cặp NST kép tương đồng' },
          { left: 'Kì giữa Giảm phân I', right: 'Các cặp NST kép xếp thành $2$ hàng trên mặt phẳng xích đạo' },
          { left: 'Kì giữa Nguyên phân', right: 'Các NST kép ($2n$) xếp thành $1$ hàng trên mặt phẳng xích đạo' },
          { left: 'Kì sau Nguyên phân', right: 'Tách tâm động, $4n$ NST đơn phân li về hai cực tế bào' },
        ],
        explanation: 'Điểm then chốt phân biệt Nguyên phân và Giảm phân I nằm ở cách xếp $1$ hàng hay $2$ hàng và việc tâm động có tách ở kì sau hay không.',
      },
    ],
    flashcards: [
      { id: 'fc-sh10-pb-1', front: 'Kết quả phân bào của $1$ tế bào sinh tinh và $1$ tế bào sinh trứng qua giảm phân?', back: '$1$ tế bào sinh tinh $\\to 4$ tinh trùng ($n$); $1$ tế bào sinh trứng $\\to 1$ trứng ($n$) và $3$ thể cực (bị tiêu biến).', tag: 'Bẫy thi' },
      { id: 'fc-sh10-pb-2', front: 'Số NST và số chromatid ở Kì sau Nguyên phân vs Kì sau Giảm phân I?', back: 'Kì sau NP: $4n$ NST đơn, $0$ chromatid. Kì sau GP I: $2n$ NST kép, $4n$ chromatid (không tách tâm động!).', tag: 'So sánh' },
      { id: 'fc-sh10-pb-3', front: 'Nguyên nhân tế bào học của bệnh ung thư liên quan đến chu kì tế bào?', back: 'Mất kiểm soát tại các điểm kiểm soát chu kì tế bào ($G_1, G_2, M$) khiến tế bào phân chia liên tục không dừng.', tag: 'Y sinh' },
      { id: 'fc-sh10-pb-4', front: 'Vai trò sinh học cốt lõi của Giảm phân và Thụ tinh?', back: 'Duy trì ổn định bộ NST $2n$ đặc trưng của loài qua các thế hệ ($2n \\xrightarrow{\\text{GP}} n \\xrightarrow{\\text{TT}} 2n$) và tạo nguồn biến dị tổ hợp phong phú.', tag: 'Tiến hóa' },
    ],
    keyTakeaways: [
      'ADN và NST nhân đôi duy nhất $1$ lần ở pha $S$ của kì trung gian trước cả Nguyên phân lẫn Giảm phân.',
      'Quy tắc đếm bất biến: số NST luôn bằng số tâm động; chromatid chỉ tồn tại khi NST ở trạng thái kép.',
      'Kì đầu I (trao đổi chéo) và kì giữa/sau I (xếp 2 hàng, phân li độc lập cặp tương đồng) là nguồn gốc của biến dị tổ hợp.',
      'Một tế bào sinh tinh tạo $4$ tinh trùng, còn một tế bào sinh trứng chỉ tạo $1$ trứng có khả năng thụ tinh.',
    ],
    practiceExamTopic: 'Chu kì tế bào, Nguyên phân và Giảm phân',
    relatedLabIds: [
      'sinh-10-chu-ki-te-bao-kiem-soat-ung-thu',
      'sinh-10-nguyen-phan-bien-doi-nst-adn',
      'sinh-10-giam-phan-tao-giao-tu-don-boi',
      'sinh-10-trao-doi-cheo-giam-phan-bien-di-to-hop',
    ],
  },
  {
    id: 'cur-sinhhoc-12-adn-phien-ma-dich-ma',
    subject: 'sinh_hoc',
    subjectLabel: 'Sinh học',
    grade: 12,
    educationLevel: 'THPT',
    chapter: 'Cơ chế di truyền ở cấp độ phân tử',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Cấu trúc ADN, Nhân đôi bán bảo toàn, Phiên mã và Dịch mã',
    subtitle: 'Giải mã nguyên tắc bổ sung A–T / G–C, cơ chế bán bảo toàn của enzyme DNA polymerase và định lượng chính xác chiều dài – liên kết hydrogen của gen',
    level: 'luyen_thi',
    estimatedMinutes: 23,
    tags: ['ADN', 'nhân đôi ADN', 'phiên mã', 'dịch mã', 'mã di truyền', 'lớp 12'],
    warmup: {
      hookQuestion: 'Tế bào da và tế bào thần kinh của bạn có trình tự ADN trong nhân giống hệt nhau $100\\%$ — vậy điều gì khiến chúng có hình dạng và chức năng khác nhau một trời một vực?',
      realWorldContext: 'Đó là nhờ quá trình **phiên mã và dịch mã có chọn lọc** (điều hòa biểu hiện gen): mỗi loại tế bào chỉ "bật" những gen cần thiết để tổng hợp đúng loại protein đặc thù của mình. Nắm vững dòng chảy thông tin $\\text{ADN} \\to \\text{mARN} \\to \\text{Protein}$ là chìa khóa cho toàn bộ Sinh học 12!',
      quickTakeaway: 'ADN cấu trúc xoắn kép ngược chiều tuân theo nguyên tắc bổ sung $A=T$ ($2$ liên kết H), $G=C$ ($3$ liên kết H); nhân đôi theo nguyên tắc **bán bảo toàn**; mã di truyền là mã bộ ba đọc liên tục theo chiều $5\' \\to 3\'$.',
    },
    sections: [
      {
        id: 'sec-cau-truc-adn-chargaff',
        heading: '1. Cấu trúc xoắn kép ADN và Hệ công thức tính toán phân tử',
        body: 'Phân tử ADN gồm $2$ mạch polynucleotide xoắn đều ngược chiều nhau ($5\' \\to 3\'$ và $3\' \\to 5\'$). Các nucleotide giữa hai mạch liên kết với nhau bằng **liên kết hydrogen** theo nguyên tắc bổ sung (NTBS): $A$ liên kết với $T$ bằng **$2$ liên kết H**, $G$ liên kết với $C$ (hay $X$) bằng **$3$ liên kết H**. Do đó trên phân tử ADN mạch kép luôn có $A = T$ và $G = C$ (quy tắc Chargaff).',
        callouts: [
          {
            kind: 'formula',
            title: 'Bộ 4 công thức định lượng Gen (ADN mạch kép) trọng tâm',
            content: '$$N = 2A + 2G \\iff \\%A + \\%G = 50\\%, \\qquad L = \\frac{N}{2} \\cdot 3{,}4\\text{ (\\AA)}$$ $$H = 2A + 3G, \\qquad \\text{Số chu kì xoắn } C = \\frac{N}{20} = \\frac{L}{34}$$ Lưu ý quy đổi: $1\\,\\mu\\text{m} = 10^4\\text{ \\AA}$, $1\\text{ nm} = 10\\text{ \\AA}$.',
            copyableFormula: 'N = 2A + 2G, \\quad L = \\frac{N}{2} \\cdot 3{,}4\\,(\\text{\\AA}), \\quad H = 2A + 3G',
          },
          {
            kind: 'intuition',
            title: 'Tại sao ADN giàu cặp $G\\text{–}C$ lại chịu nhiệt tốt hơn?',
            content: 'Mỗi cặp $G\\text{–}C$ được khóa bằng **$3$ liên kết hydrogen** trong khi cặp $A\\text{–}T$ chỉ có $2$ liên kết. Vì thế vi khuẩn suối nước nóng thường có tỉ lệ $G\\text{–}C$ cao để hai mạch ADN không bị tách rời ở nhiệt độ gần sôi!',
          },
        ],
        embeddedLabId: 'sinh-12-cau-truc-xoan-kep-adn-chargaff',
      },
      {
        id: 'sec-nhan-doi-phien-ma',
        heading: '2. Nhân đôi ADN bán bảo toàn và Phiên mã tổng hợp mARN',
        body: 'Khi nhân đôi ADN, enzyme tháo xoắn tách hai mạch đơn, rồi **DNA polymerase** lắp ghép các nucleotide tự do theo NTBS ($A\\text{–}T, G\\text{–}C$) **chỉ theo chiều $5\' \\to 3\'$**. Vì hai mạch khuôn ngược chiều nhau nên trên mạch khuôn $3\' \\to 5\'$ mạch mới tổng hợp **liên tục**, còn trên mạch khuôn $5\' \\to 3\'$ mạch mới tổng hợp **gián đoạn** thành các đoạn Okazaki rồi được enzyme **ligase** nối lại.\n\nTrong **phiên mã**, chỉ có **mạch gốc ($3\' \\to 5\'$)** của gen được RNA polymerase dùng làm khuôn tổng hợp mARN chiều $5\' \\to 3\'$ theo NTBS: $A_{\\text{gốc}} \\to U$, $T_{\\text{gốc}} \\to A$, $G_{\\text{gốc}} \\to C$, $C_{\\text{gốc}} \\to G$.',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy chiều tổng hợp và nguyên tắc bổ sung trong Phiên mã',
            content: '1) Cả **DNA polymerase** và **RNA polymerase** đều chỉ tổng hợp mạch mới theo chiều **$5\' \\to 3\'$** (tức trượt dọc trên mạch khuôn theo chiều $3\' \\to 5\'$).\n2) Trên phân tử ARN KHÔNG có thymine ($T$) mà thay bằng uracil ($U$): $A_{\\text{gốc}}$ bắt cặp với $U_{\\text{mARN}}$, còn $T_{\\text{gốc}}$ bắt cặp với $A_{\\text{mARN}}$!',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp đúng chiều dòng thông tin di truyền trong tế bào nhân thực',
          prompt: 'Sắp xếp 4 giai đoạn từ gen trong nhân đến chuỗi protein hoàn chỉnh:',
          correctOrder: [
            'Nhân đôi ADN bán bảo toàn tại nhân tế bào (tạo 2 phân tử ADN giống hệt nhau)',
            'Phiên mã mạch gốc 3′→5′ tạo phân tử tiền mARN chiều 5′→3′',
            'Cắt bỏ các đoạn intron không mã hóa, nối các exon tạo mARN trưởng thành đi ra tế bào chất',
            'Dịch mã tại ribosome: tARN khớp đối mã anticodon vào codon trên mARN để gắn amino acid thành chuỗi polypeptide',
          ],
        },
      },
      {
        id: 'sec-ma-di-truyen-dich-ma',
        heading: '3. Mã di truyền và Quá trình Dịch mã tổng hợp Polypeptide',
        body: 'Cứ $3$ nucleotide liên tiếp trên mARN tạo thành $1$ bộ ba mã sao (**codon**) mã hóa $1$ amino acid. Có $4^3 = 64$ bộ ba, trong đó **$\\text{5\'AUG3\'}$** là mã mở đầu (mã hóa Methionine ở sinh vật nhân thực) và $3$ mã kết thúc không mã hóa amino acid nào là **$\\text{UAA, UAG, UGA}$**. Do đó chỉ có $61$ bộ ba mã hóa cho $20$ loại amino acid — thể hiện **tính thoái hóa** của mã di truyền.',
        comparisonTable: {
          headers: ['Quá trình', 'Khuôn sử dụng', 'Enzyme chủ đạo', 'Nguyên tắc bổ sung', 'Sản phẩm tạo thành'],
          rows: [
            ['Nhân đôi ADN', 'Cả 2 mạch ADN', 'DNA polymerase, Ligase', '$A\\text{–}T, \\; G\\text{–}C$', '2 phân tử ADN con giống nhau ($1$ cũ + $1$ mới)'],
            ['Phiên mã', '1 mạch gốc ($3\' \\to 5\'$)', 'RNA polymerase', '$A\\text{–}U, T\\text{–}A, G\\text{–}C, C\\text{–}G$', 'Phân tử ARN ($5\' \\to 3\'$)'],
            ['Dịch mã', 'mARN ($5\' \\to 3\'$)', 'Ribosome & tARN', '$A\\text{–}U, \\; G\\text{–}C$ (codon – anticodon)', 'Chuỗi polypeptide (protein)'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo không bao giờ nhầm số amino acid tạo thành từ gen (không phân mảnh)',
            content: 'Với vùng mã hóa có $N$ nucleotide mạch kép (tức $rN = N/2$ ribonucleotide trên mARN): tổng số bộ ba là $\\frac{N}{6}$. Trừ $1$ bộ ba kết thúc $\\implies$ số amino acid môi trường cung cấp là $\\frac{N}{6} - 1$; sau khi cắt bỏ thêm $1$ amino acid mở đầu (Met), số amino acid trong chuỗi polypeptide **hoàn chỉnh** là $\\frac{N}{6} - 2$!',
          },
        ],
        embeddedLabId: 'sinh-12-ma-di-truyen-dich-ma-chuoi-polypeptide',
      },
    ],
    workedExamples: [
      {
        id: 'ex-sh12-adn-1',
        level: 'co_ban',
        title: 'Tính số nucleotide, liên kết hydrogen và số amino acid của một gen',
        problem: 'Một gen không phân mảnh ở sinh vật nhân sơ có chiều dài $L = 5100\\text{ \\AA}$ và nucleotide loại $A$ chiếm $20\\%$ tổng số nucleotide của gen. Tính tổng số nucleotide $N$, số lượng từng loại $A, T, G, C$, số liên kết hydrogen $H$ và số amino acid trong chuỗi polypeptide hoàn chỉnh do gen quy định.',
        steps: [
          {
            title: 'Bước 1: Tính tổng số nucleotide $N$ từ chiều dài $L$',
            hint: 'Dùng $N = \\frac{2L}{3{,}4}$.',
            detail: '$N = \\frac{2 \\cdot 5100}{3{,}4} = 3000$ nucleotide.',
          },
          {
            title: 'Bước 2: Tính số lượng từng loại nucleotide và số liên kết hydrogen $H$',
            hint: 'Vì $\\%A + \\%G = 50\\%$ nên $\\%G = 50\\% - 20\\% = 30\\%$.',
            detail: '$A = T = 20\\% \\cdot 3000 = 600$ nu; $G = C = 30\\% \\cdot 3000 = 900$ nu. Số liên kết hydrogen: $H = 2A + 3G = 2(600) + 3(900) = 1200 + 2700 = 3900$.',
          },
          {
            title: 'Bước 3: Tính số amino acid trong chuỗi polypeptide hoàn chỉnh',
            hint: 'Tổng bộ ba là $N/6$, trừ $1$ mã kết thúc và $1$ amino acid mở đầu bị cắt bỏ.',
            detail: 'Số codon $= 3000 / 6 = 500$. Số amino acid trong chuỗi polypeptide hoàn chỉnh là $500 - 2 = 498$ amino acid (số amino acid môi trường cung cấp cho $1$ lần dịch mã là $499$).',
          },
        ],
        finalAnswer: '$N = 3000$, $A = T = 600$, $G = C = 900$, $H = 3900$, chuỗi polypeptide hoàn chỉnh gồm $498$ amino acid.',
      },
      {
        id: 'ex-sh12-adn-2',
        level: 'van_dung',
        title: 'Xác định trình tự mARN và ảnh hưởng của đột biến thay thế 1 cặp nucleotide',
        problem: 'Một đoạn mạch gốc của gen có trình tự: $3\'\\text{–TAC–TTC–AAA–CCG–ATT–5\'}$.\na) Viết trình tự đoạn mARN tương ứng.\nb) Nếu đột biến điểm thay thế cặp nucleotide thứ $6$ ($\\text{C–G}$) trên đoạn mạch gốc thành $\\text{T–A}$ (tức bộ ba thứ 2 từ $\\text{TTC}$ thành $\\text{TTT}$), hãy nhận xét tác động lên chuỗi polypeptide (biết $\\text{AAG}$ và $\\text{AAA}$ đều mã hóa Lysine).',
        steps: [
          {
            title: 'Bước 1: Phiên mã theo nguyên tắc bổ sung từ mạch gốc $3\' \\to 5\'$',
            hint: '$A \\to U$, $T \\to A$, $G \\to C$, $C \\to G$.',
            detail: 'Mạch gốc: $3\'\\text{–TAC–TTC–AAA–CCG–ATT–5\'}$ $\\implies$ mARN: $5\'\\text{–AUG–AAG–UUU–GGC–UAA–3\'}$ (bắt đầu bằng mã mở đầu $\\text{AUG}$ và kết thúc bằng $\\text{UAA}$).',
          },
          {
            title: 'Bước 2: Xác định bộ ba mới trên mARN sau đột biến',
            hint: 'Chuyển $\\text{3\'–TTT–5\'}$ sang codon mARN.',
            detail: 'Bộ ba thứ $2$ trên mạch gốc đổi $\\text{TTC} \\to \\text{TTT}$ làm codon trên mARN đổi từ $\\text{5\'AAG3\'}$ sang $\\text{5\'AAA3\'}$.',
          },
          {
            title: 'Bước 3: Đánh giá tác động theo tính thoái hóa của mã di truyền',
            hint: 'So sánh loại amino acid mà $\\text{AAG}$ và $\\text{AAA}$ mã hóa.',
            detail: 'Vì cả $\\text{AAG}$ và $\\text{AAA}$ đều mã hóa cùng loại amino acid **Lysine**, trình tự amino acid của chuỗi polypeptide **không hề thay đổi** (đột biến đồng nghĩa / câm).',
          },
        ],
        finalAnswer: 'a) $5\'\\text{–AUG–AAG–UUU–GGC–UAA–3\'}$; b) Chuỗi polypeptide không đổi nhờ tính thoái hóa của mã di truyền.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-sh12-adn-1',
        kind: 'single_choice',
        question: 'Trong $64$ bộ ba của mã di truyền, $3$ bộ ba kết thúc (không mã hóa amino acid) trên mARN theo chiều $5\' \\to 3\'$ là:',
        options: ['$\\text{UAA, UAG, UGA}$', '$\\text{AUG, UAA, UAG}$', '$\\text{UAA, UGG, UGA}$', '$\\text{AAA, UUU, GGG}$'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! $\\text{5\'UAA3\'}$, $\\text{5\'UAG3\'}$ và $\\text{5\'UGA3\'}$ là 3 mã kết thúc báo hiệu ribosome dừng dịch mã.',
          'Sai: $\\text{AUG}$ là mã MỞ ĐẦU (mã hóa Methionine), không phải mã kết thúc.',
          'Sai: $\\text{UGG}$ mã hóa cho amino acid Tryptophan (mã duy nhất chỉ có 1 bộ ba).',
          'Sai: các bộ ba này đều mã hóa amino acid bình thường.',
        ],
      },
      {
        id: 'cp-sh12-adn-2',
        kind: 'true_false_4',
        question: 'Một phân tử ADN kép nhân đôi liên tiếp $3$ lần trong môi trường chứa toàn nucleotide tự do mới. Xét 4 phát biểu sau:',
        statements: [
          {
            label: 'a',
            text: 'Tổng số phân tử ADN con tạo thành sau $3$ lần nhân đôi là $8$ phân tử.',
            isTrue: true,
            explanation: 'Đúng: Số ADN con $= 2^3 = 8$ phân tử.',
          },
          {
            label: 'b',
            text: 'Trong $8$ phân tử ADN con, có đúng $2$ phân tử vẫn giữ lại $1$ mạch đơn ban đầu của ADN mẹ.',
            isTrue: true,
            explanation: 'Đúng: Theo nguyên tắc bán bảo toàn, $2$ mạch cũ ban đầu luôn nằm trong đúng $2$ phân tử ADN con (còn $2^3 - 2 = 6$ phân tử mới hoàn toàn).',
          },
          {
            label: 'c',
            text: 'Enzyme DNA polymerase tổng hợp đồng thời cả hai mạch mới liên tục theo cả hai chiều $5\' \\to 3\'$ và $3\' \\to 5\'$.',
            isTrue: false,
            explanation: 'Sai: DNA polymerase CHỈ tổng hợp mạch mới theo chiều $5\' \\to 3\'$, nên có $1$ mạch tổng hợp liên tục và $1$ mạch tổng hợp gián đoạn (đoạn Okazaki).',
          },
          {
            label: 'd',
            text: 'Quá trình nhân đôi ADN ở sinh vật nhân thực có nhiều đơn vị tái bản giúp rút ngắn thời gian nhân đôi.',
            isTrue: true,
            explanation: 'Đúng: Bộ gen nhân thực rất dài nên mở cùng lúc nhiều chạc chữ Y trên nhiều đơn vị tái bản.',
          },
        ],
      },
      {
        id: 'cp-sh12-adn-3',
        kind: 'short_answer',
        question: 'Một đoạn ADN mạch kép có tổng số $2000$ nucleotide, trong đó có $400$ nucleotide loại Adenine ($A$). Tính số lượng nucleotide loại Guanine ($G$) của đoạn ADN đó.',
        acceptedAnswers: ['600', '600 nu'],
        explanation: 'Vì $2A + 2G = N \\implies A + G = \\frac{N}{2} = 1000 \\implies G = 1000 - 400 = 600$.',
      },
      {
        id: 'cp-sh12-adn-4',
        kind: 'matching',
        question: 'Ghép mỗi đặc điểm của mã di truyền với ý nghĩa chính xác:',
        pairs: [
          { left: 'Tính thoái hóa của mã di truyền', right: 'Nhiều bộ ba khác nhau cùng mã hóa $1$ loại amino acid' },
          { left: 'Tính đặc hiệu của mã di truyền', right: 'Một bộ ba chỉ mã hóa duy nhất $1$ loại amino acid' },
          { left: 'Tính phổ biến của mã di truyền', right: 'Mọi loài sinh vật đều dùng chung một bộ mã (trừ vài ngoại lệ nhỏ)' },
          { left: 'Polyribosome (Polysome)', right: 'Nhiều ribosome cùng trượt trên $1$ mARN giúp tăng tốc tổng hợp protein cùng loại' },
        ],
        explanation: 'Tính phổ biến là bằng chứng sinh học phân tử mạnh mẽ cho nguồn gốc tiến hóa chung của toàn bộ sinh giới.',
      },
    ],
    flashcards: [
      { id: 'fc-sh12-adn-1', front: 'Hai mạch đơn trong phân tử ADN xoắn kép có hướng và liên kết thế nào?', back: 'Hai mạch chạy ngược chiều nhau ($5\' \\to 3\'$ và $3\' \\to 5\'$), nối bằng liên kết hydrogen ($A=T$: 2 liên kết H, $G \\equiv C$: 3 liên kết H).', tag: 'Cấu trúc ADN' },
      { id: 'fc-sh12-adn-2', front: 'Hai loại đột biến điểm nào thường gây hậu quả nghiêm trọng nhất lên cấu trúc protein?', back: 'Đột biến **mất** hoặc **thêm** 1 cặp nucleotide (đột biến dịch khung) làm thay đổi toàn bộ khung đọc từ vị trí đột biến trở về sau.', tag: 'Đột biến gen' },
      { id: 'fc-sh12-adn-3', front: 'Khác biệt quan trọng giữa mARN của sinh vật nhân sơ và nhân thực?', back: 'Ở sinh vật nhân thực, gen phân mảnh nên tiền mARN phải cắt bỏ **intron** và nối các **exon** mới thành mARN trưởng thành.', tag: 'Phiên mã' },
      { id: 'fc-sh12-adn-4', front: 'Khi $1$ phân tử ADN nhân đôi $k$ lần, có bao nhiêu phân tử ADN con mới hoàn toàn?', back: '$2^k - 2$ phân tử mới hoàn toàn (luôn có đúng $2$ phân tử chứa $1$ mạch cũ của mẹ).', tag: 'Công thức' },
    ],
    keyTakeaways: [
      'Quy tắc Chargaff: trên ADN mạch kép $A = T$, $G = C$, $N = 2A + 2G$, $L = (N/2) \\cdot 3{,}4\\text{ \\AA}$, $H = 2A + 3G$.',
      'Cả DNA polymerase và RNA polymerase chỉ tổng hợp mạch mới theo chiều $5\' \\to 3\'$.',
      'Nhân đôi ADN tuân theo nguyên tắc bổ sung và nguyên tắc bán bảo toàn.',
      'Mã di truyền có 61 bộ ba mã hóa và 3 bộ ba kết thúc ($\\text{UAA, UAG, UGA}$), mang tính đặc hiệu, thoái hóa và phổ biến.',
    ],
    practiceExamTopic: 'Cơ chế di truyền cấp độ phân tử (ADN, Phiên mã, Dịch mã)',
    relatedLabIds: [
      'sinh-12-cau-truc-xoan-kep-adn-chargaff',
      'sinh-12-nhan-doi-adn-ban-bao-toan',
      'sinh-12-phien-ma-tong-hop-mrna-cat-intron',
      'sinh-12-ma-di-truyen-dich-ma-chuoi-polypeptide',
      'sinh-12-dieu-hoa-bieu-hien-gen-operon-lac',
    ],
  },
  {
    id: 'cur-sinhhoc-12-mendel-hardy-weinberg',
    subject: 'sinh_hoc',
    subjectLabel: 'Sinh học',
    grade: 12,
    educationLevel: 'THPT',
    chapter: 'Quy luật di truyền và Di truyền học quần thể',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Quy luật di truyền Mendel và Cân bằng quần thể Hardy–Weinberg',
    subtitle: 'Vận dụng quy tắc nhân xác suất tách từng cặp gen trong phép lai nhiều tính trạng và định luật Hardy–Weinberg ước lượng tỉ lệ người mang gen bệnh',
    level: 'luyen_thi',
    estimatedMinutes: 22,
    tags: ['Mendel', 'phân li độc lập', 'Hardy-Weinberg', 'di truyền quần thể', 'tần số alen', 'lớp 12'],
    warmup: {
      hookQuestion: 'Nếu một bệnh di truyền lặn như bạch tạng chỉ xuất hiện ở $1$ trên $10\\,000$ người trong dân số, có bao nhiêu người hoàn toàn khỏe mạnh nhưng đang âm thầm mang gen bệnh ($Aa$)?',
      realWorldContext: 'Nhờ **định luật Hardy–Weinberg**, từ $q^2 = 1/10\\,000 \\Rightarrow q = 0{,}01$, ta lập tức tính được tỉ lệ người mang gen dị hợp $2pq \\approx 2\\%$ — tức cứ $50$ người khỏe mạnh thì có $1$ người mang alen bệnh! Đây là nền tảng của tư vấn di truyền y học.',
      quickTakeaway: 'Khi các cặp gen nằm trên các cặp NST tương đồng khác nhau (phân li độc lập), xác suất kiểu gen/kiểu hình chung bằng **tích** xác suất từng cặp; quần thể ngẫu phối đạt cân bằng có cấu trúc $p^2 AA + 2pq Aa + q^2 aa = 1$.',
    },
    sections: [
      {
        id: 'sec-quy-luat-mendel',
        heading: '1. Quy luật Phân li và Quy luật Phân li độc lập của Mendel',
        body: 'Trong **quy luật phân li**, mỗi tính trạng do một cặp alen quy định; khi giảm phân mỗi alen phân li đồng đều về các giao tử ($Aa \\to \\frac{1}{2}A : \\frac{1}{2}a$). Trong **quy luật phân li độc lập**, các cặp alen nằm trên các cặp NST tương đồng khác nhau sẽ phân li độc lập nhau trong giảm phân, nên tỉ lệ tổ hợp kiểu hình ở đời con bằng **tích tỉ lệ kiểu hình của từng cặp tính trạng riêng rẽ**.',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức tổng quát cho phép lai $n$ cặp gen dị hợp phân li độc lập (trội hoàn toàn)',
            content: 'Xét $P: AaBb\\dots \\times AaBb\\dots$ ($n$ cặp gen dị hợp phân li độc lập):\n- Số loại giao tử mỗi bên: $2^n$; tổng tổ hợp giao tử: $4^n$.\n- Số loại kiểu gen ở $F_1$: $3^n$; số loại kiểu hình ở $F_1$: $2^n$.\n- Tỉ lệ phân li kiểu hình: $(3 : 1)^n$ (với $n = 2$ cho tỉ lệ kinh điển $9 : 3 : 3 : 1$).',
            copyableFormula: '(3 : 1)^n, \\quad \\text{Số kiểu gen} = 3^n, \\quad \\text{Số kiểu hình} = 2^n',
          },
          {
            kind: 'tip',
            title: 'Kỹ thuật "Tách từng cặp gen rồi nhân xác suất" siêu tốc',
            content: 'Tuyệt đối đừng kẻ bảng Punnett $16$ hay $64$ ô khi lai 2–3 cặp gen! Hãy tách riêng từng cặp: ví dụ $AaBb \\times Aabb \\to (Aa \\times Aa)(Bb \\times bb)$. Muốn tính tỉ lệ kiểu hình trội cả hai tính trạng ($A\\_B\\_$), chỉ việc nhân $\\frac{3}{4} \\cdot \\frac{1}{2} = \\frac{3}{8}$ trong 3 giây!',
          },
        ],
        embeddedLabId: 'sinh-12-quy-luat-phan-li-doc-lap-hai-cap-tinh-trang',
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi phép lai kinh điển với tỉ lệ phân li kiểu hình đặc trưng (trội hoàn toàn)',
          pairs: [
            { left: '$Aa \\times Aa$ (1 cặp dị hợp)', right: 'Tỉ lệ kiểu hình $3 : 1$' },
            { left: '$Aa \\times aa$ (lai phân tích 1 cặp)', right: 'Tỉ lệ kiểu hình $1 : 1$' },
            { left: '$AaBb \\times AaBb$ (phân li độc lập)', right: 'Tỉ lệ kiểu hình $9 : 3 : 3 : 1$' },
            { left: '$AaBb \\times aabb$ (lai phân tích 2 cặp)', right: 'Tỉ lệ kiểu hình $1 : 1 : 1 : 1$' },
          ],
        },
      },
      {
        id: 'sec-quan-the-tu-thu-phan',
        heading: '2. Quần thể Tự thụ phấn / Giao phối gần vs Quần thể Ngẫu phối',
        body: 'Trong quần thể **tự thụ phấn** (hoặc giao phối gần), **tần số alen $p(A), q(a)$ không đổi**, nhưng qua mỗi thế hệ tỉ lệ dị hợp $Aa$ **giảm đi một nửa** còn đồng hợp ($AA$ và $aa$) tăng dần — đó là cơ sở của hiện tượng thoái hóa giống do các gen lặn có hại chuyển về trạng thái đồng hợp $aa$.\n\nNgược lại, trong quần thể **ngẫu phối** lớn thỏa $5$ điều kiện nghiệm đúng (không đột biến, không chọn lọc tự nhiên, không di nhập gen, kích thước đủ lớn, giao phối hoàn toàn ngẫu nhiên), quần thể đạt trạng thái **cân bằng di truyền Hardy–Weinberg** ngay sau $1$ thế hệ ngẫu phối.',
        comparisonTable: {
          headers: ['Đặc trưng quần thể', 'Quần thể Tự thụ phấn ($P: d\\,AA + h\\,Aa + r\\,aa = 1$)', 'Quần thể Ngẫu phối cân bằng Hardy–Weinberg'],
          rows: [
            ['Tần số alen $p(A), q(a)$', 'Không đổi: $p = d + \\frac{h}{2}, \\; q = r + \\frac{h}{2}$', 'Không đổi qua các thế hệ ($p + q = 1$)'],
            ['Tỉ lệ dị hợp $Aa$ qua $n$ thế hệ', 'Giảm mạnh: $h_n = \\frac{h}{2^n} \\to 0$', 'Không đổi: luôn bằng $2pq$'],
            ['Điều kiện kiểm tra cân bằng', 'Không tự cân bằng Hardy–Weinberg', '$\\sqrt{d} + \\sqrt{r} = 1$ (hay $h^2 = 4dr$)'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Trực giác "Chiếc hộp vốn gen" của cân bằng Hardy–Weinberg',
            content: 'Hãy tưởng tượng toàn bộ giao tử của quần thể ngẫu phối được trộn đều vào một chiếc hộp khổng lồ chứa tỉ lệ $p$ viên bi $A$ và $q$ viên bi $a$. Mỗi cá thể mới giống như việc bốc ngẫu nhiên $2$ viên bi: xác suất bốc được hai bi $A$ là $p^2$, hai bi $a$ là $q^2$, còn một $A$ và một $a$ (theo $2$ thứ tự $Aa$ hoặc $aA$) là $2pq$!',
          },
        ],
      },
      {
        id: 'sec-hardy-weinberg',
        heading: '3. Định luật Hardy–Weinberg và Xác suất có điều kiện trong Di truyền Y học',
        body: 'Tại trạng thái cân bằng di truyền Hardy–Weinberg, cấu trúc di truyền của quần thể cố định ở dạng nhị thức khai triển $(p + q)^2 = p^2 AA + 2pq Aa + q^2 aa = 1$. Khi biết tỉ lệ người mắc bệnh lặn $aa$ bằng $q^2$, ta khai căn tìm ngay $q = \\sqrt{\\text{tỉ lệ } aa}$, từ đó tính được $p = 1 - q$ và tỉ lệ người khỏe mang gen bệnh.',
        callouts: [
          {
            kind: 'formula',
            title: 'Phương trình Hardy–Weinberg và Xác suất người bình thường mang gen bệnh',
            content: '$$p + q = 1, \\qquad p^2\\,AA + 2pq\\,Aa + q^2\\,aa = 1$$ Xác suất một cá thể có kiểu hình **trội bình thường** ($AA$ hoặc $Aa$) mang kiểu gen dị hợp $Aa$: $$P(Aa \\mid \\text{trội}) = \\frac{2pq}{p^2 + 2pq} = \\frac{2q}{1 + q}$$',
            copyableFormula: 'p^2 + 2pq + q^2 = 1, \\quad P(Aa \\mid A\\_) = \\frac{2pq}{p^2 + 2pq}',
          },
          {
            kind: 'trap',
            title: 'Bẫy lấy thẳng $2pq$ khi đề hỏi "trong số những người BÌNH THƯỜNG"',
            content: 'Đọc thật kỹ câu chữ! Tỉ lệ người dị hợp $Aa$ trong **toàn bộ quần thể** là $2pq$; còn xác suất một người **đã biết có kiểu hình bình thường** ($A\\_$ chiếm $p^2 + 2pq$) mang kiểu gen $Aa$ phải chia cho không gian mẫu thu gọn: $\\frac{2pq}{p^2 + 2pq}$!',
          },
        ],
        embeddedLabId: 'sinh-12-can-bang-di-truyen-hardy-weinberg',
      },
    ],
    workedExamples: [
      {
        id: 'ex-sh12-dt-1',
        level: 'co_ban',
        title: 'Tính xác suất kiểu gen và kiểu hình trong phép lai phân li độc lập',
        problem: 'Ở đậu Hà Lan, alen $A$ (hạt vàng) trội hoàn toàn so với $a$ (hạt xanh); alen $B$ (hạt trơn) trội hoàn toàn so với $b$ (hạt nhăn), hai cặp gen phân li độc lập. Cho phép lai $P: AaBb \\times Aabb$. Tính ở đời con $F_1$: (a) Tỉ lệ kiểu hình hạt vàng, trơn; (b) Tỉ lệ kiểu gen dị hợp về cả hai cặp gen ($AaBb$).',
        steps: [
          {
            title: 'Bước 1: Tách phép lai thành $2$ phép lai đơn lẻ',
            hint: 'Xét riêng $Aa \\times Aa$ và $Bb \\times bb$.',
            detail: '- Cặp 1 ($Aa \\times Aa$): cho $\\frac{1}{4}AA : \\frac{2}{4}Aa : \\frac{1}{4}aa$ ($\\frac{3}{4}$ vàng : $\\frac{1}{4}$ xanh).\n- Cặp 2 ($Bb \\times bb$): cho $\\frac{1}{2}Bb : \\frac{1}{2}bb$ ($\\frac{1}{2}$ trơn : $\\frac{1}{2}$ nhăn).',
          },
          {
            title: 'Bước 2: Nhân xác suất tìm tỉ lệ kiểu hình hạt vàng, trơn ($A\\_B\\_$)',
            hint: 'Nhân tỉ lệ hạt vàng với tỉ lệ hạt trơn.',
            detail: '$P(A\\_B\\_) = \\frac{3}{4} \\cdot \\frac{1}{2} = \\frac{3}{8} = 37{,}5\\%$.',
          },
          {
            title: 'Bước 3: Nhân xác suất tìm tỉ lệ kiểu gen $AaBb$',
            hint: 'Nhân $P(Aa)$ với $P(Bb)$.',
            detail: '$P(AaBb) = \\frac{2}{4} \\cdot \\frac{1}{2} = \\frac{1}{4} = 25\\%$.',
          },
        ],
        finalAnswer: 'a) Tỉ lệ hạt vàng, trơn là $\\frac{3}{8}$ ($37{,}5\\%$); b) Tỉ lệ kiểu gen $AaBb$ là $\\frac{1}{4}$ ($25\\%$).',
      },
      {
        id: 'ex-sh12-dt-2',
        level: 'van_dung',
        title: 'Ứng dụng Hardy–Weinberg tính tỉ lệ người bình thường mang gen bệnh',
        problem: 'Trong một quần thể người đang ở trạng thái cân bằng di truyền Hardy–Weinberg, tỉ lệ người mắc bệnh lặn (kiểu gen $aa$) chiếm $4\\%$ dân số. Hãy xác định tần số alen $A, a$, cấu trúc di truyền của quần thể và xác suất một người bình thường bất kì trong quần thể mang kiểu gen dị hợp $Aa$.',
        steps: [
          {
            title: 'Bước 1: Tính tần số alen lặn $q(a)$ và alen trội $p(A)$',
            hint: 'Vì quần thể cân bằng nên $q^2 = 0{,}04$.',
            detail: '$q^2 = 0{,}04 \\implies q(a) = \\sqrt{0{,}04} = 0{,}2 \\implies p(A) = 1 - 0{,}2 = 0{,}8$.',
          },
          {
            title: 'Bước 2: Viết thành phần kiểu gen của quần thể cân bằng',
            hint: 'Thay $p = 0{,}8$ và $q = 0{,}2$ vào $p^2 AA : 2pq Aa : q^2 aa$.',
            detail: '$p^2 = 0{,}64\\,AA$; $2pq = 2(0{,}8)(0{,}2) = 0{,}32\\,Aa$; $q^2 = 0{,}04\\,aa$. Cấu trúc: $0{,}64\\,AA : 0{,}32\\,Aa : 0{,}04\\,aa$.',
          },
          {
            title: 'Bước 3: Tính xác suất người bình thường mang kiểu gen dị hợp $Aa$',
            hint: 'Chia tỉ lệ $Aa$ ($0{,}32$) cho tổng tỉ lệ người bình thường ($0{,}64 + 0{,}32 = 0{,}96$).',
            detail: '$P(Aa \\mid A\\_) = \\frac{0{,}32}{0{,}64 + 0{,}32} = \\frac{0{,}32}{0{,}96} = \\frac{1}{3} \\approx 33{,}33\\%$.',
          },
        ],
        finalAnswer: '$p = 0{,}8, q = 0{,}2$; cấu trúc $0{,}64\\,AA : 0{,}32\\,Aa : 0{,}04\\,aa$; xác suất người bình thường dị hợp là $\\frac{1}{3}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-sh12-dt-1',
        kind: 'single_choice',
        question: 'Quần thể nào sau đây đang ở trạng thái cân bằng di truyền Hardy–Weinberg?',
        options: [
          '$0{,}36\\,AA : 0{,}48\\,Aa : 0{,}16\\,aa$',
          '$0{,}50\\,AA : 0{,}30\\,Aa : 0{,}20\\,aa$',
          '$0{,}40\\,AA : 0{,}40\\,Aa : 0{,}20\\,aa$',
          '$0{,}25\\,AA : 0{,}25\\,Aa : 0{,}50\\,aa$',
        ],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Kiểm tra điều kiện $\\sqrt{0{,}36} + \\sqrt{0{,}16} = 0{,}6 + 0{,}4 = 1$, và $2pq = 2(0{,}6)(0{,}4) = 0{,}48$ khớp tuyệt đối.',
          'Sai: $\\sqrt{0{,}5} + \\sqrt{0{,}2} \\approx 1{,}15 \\neq 1$.',
          'Sai: $h^2 = 0{,}16 \\neq 4dr = 4(0{,}4)(0{,}2) = 0{,}32$.',
          'Sai: $\\sqrt{0{,}25} + \\sqrt{0{,}50} \\approx 1{,}21 \\neq 1$.',
        ],
      },
      {
        id: 'cp-sh12-dt-2',
        kind: 'true_false_4',
        question: 'Xét quần thể thực vật tự thụ phấn xuất phát từ $100\\%$ cây dị hợp $Aa$ (thế hệ $P$: $1\\,Aa$). Đánh giá 4 khẳng định sau:',
        statements: [
          {
            label: 'a',
            text: 'Tần số alen ban đầu của quần thể là $p(A) = 0{,}5$ và $q(a) = 0{,}5$.',
            isTrue: true,
            explanation: 'Đúng: $100\\%$ dị hợp $Aa$ cho $p = q = 0{,}5$.',
          },
          {
            label: 'b',
            text: 'Sau $2$ thế hệ tự thụ phấn ($F_2$), tỉ lệ kiểu gen dị hợp $Aa$ giảm còn $25\\%$.',
            isTrue: true,
            explanation: 'Đúng: $Aa$ ở $F_2$ bằng $\\frac{1}{2^2} = \\frac{1}{4} = 25\\%$.',
          },
          {
            label: 'c',
            text: 'Sau $2$ thế hệ tự thụ phấn, tần số alen $a$ tăng lên vượt $0{,}5$.',
            isTrue: false,
            explanation: 'Sai: Tự thụ phấn CHỈ làm thay đổi thành phần kiểu gen (tăng đồng hợp, giảm dị hợp), KHÔNG làm thay đổi tần số alen!',
          },
          {
            label: 'd',
            text: 'Tỉ lệ kiểu gen đồng hợp trội $AA$ ở thế hệ $F_2$ là $37{,}5\\%$.',
            isTrue: true,
            explanation: 'Đúng: $AA = \\frac{1 - 1/2^2}{2} = \\frac{3}{8} = 37{,}5\\%$ (tương tự $aa = 37{,}5\\%$).',
          },
        ],
      },
      {
        id: 'cp-sh12-dt-3',
        kind: 'short_answer',
        question: 'Cơ thể có kiểu gen $AaBbDd$ (các cặp gen nằm trên các cặp NST tương đồng khác nhau) giảm phân bình thường tạo ra tối đa bao nhiêu loại giao tử?',
        acceptedAnswers: ['8', '8 loại'],
        explanation: 'Có $n = 3$ cặp gen dị hợp phân li độc lập nên số loại giao tử tối đa là $2^3 = 8$ loại.',
      },
      {
        id: 'cp-sh12-dt-4',
        kind: 'matching',
        question: 'Ghép mỗi công thức di truyền học với ứng dụng chuẩn xác:',
        pairs: [
          { left: '$p = d + \\frac{h}{2}$', right: 'Tính tần số alen trội $A$ của quần thể bất kì' },
          { left: '$h_n = h \\cdot \\left(\\frac{1}{2}\\right)^n$', right: 'Tỉ lệ dị hợp sau $n$ thế hệ tự thụ phấn' },
          { left: '$\\sqrt{d} + \\sqrt{r} = 1$', right: 'Dấu hiệu nhận biết quần thể cân bằng Hardy–Weinberg' },
          { left: '$P(Aa \\mid A\\_) = \\frac{2pq}{p^2 + 2pq}$', right: 'Xác suất cá thể kiểu hình trội mang kiểu gen dị hợp' },
        ],
        explanation: 'Bốn công thức này bao quát gần như toàn bộ bài tập Di truyền học quần thể trong đề thi tốt nghiệp THPT.',
      },
    ],
    flashcards: [
      { id: 'fc-sh12-dt-1', front: 'Điều kiện cơ sở tế bào học của quy luật phân li độc lập Mendel?', back: 'Các cặp gen quy định các tính trạng phải nằm trên **các cặp NST tương đồng khác nhau**.', tag: 'Mendel' },
      { id: 'fc-sh12-dt-2', front: 'Cách kiểm tra nhanh quần thể $d\\,AA + h\\,Aa + r\\,aa = 1$ có cân bằng Hardy–Weinberg hay không?', back: 'Kiểm tra $\\sqrt{d} + \\sqrt{r} = 1$ (tương đương $h^2 = 4dr$).', tag: 'Mẹo nhanh' },
      { id: 'fc-sh12-dt-3', front: 'Điểm giống nhau giữa tự thụ phấn và ngẫu phối (không có nhân tố tiến hóa khác)?', back: 'Cả hai đều **không làm thay đổi tần số alen** của quần thể.', tag: 'Quần thể' },
      { id: 'fc-sh12-dt-4', front: 'Nếu quần thể ban đầu CHƯA cân bằng (ví dụ $0{,}2\\,AA : 0{,}8\\,aa$), cần mấy thế hệ ngẫu phối để cân bằng?', back: 'Chỉ cần đúng **$1$ thế hệ ngẫu phối** ($F_1$ sẽ cân bằng với $p = 0{,}2, q = 0{,}8$ — miễn là gen nằm trên NST thường!).', tag: 'Bẫy thi' },
    ],
    keyTakeaways: [
      'Luôn tách phép lai phân li độc lập thành từng cặp gen riêng biệt rồi nhân xác suất để tránh nhầm lẫn.',
      'Tự thụ phấn làm giảm tỉ lệ dị hợp đi một nửa sau mỗi thế hệ nhưng giữ nguyên tần số alen.',
      'Quần thể cân bằng Hardy–Weinberg có cấu trúc $p^2 AA : 2pq Aa : q^2 aa$ với điều kiện nhanh $\\sqrt{d} + \\sqrt{r} = 1$.',
      'Khi tính xác suất một người bình thường mang gen bệnh, nhớ thu gọn mẫu số về $p^2 + 2pq$.',
    ],
    practiceExamTopic: 'Quy luật di truyền Mendel và Di truyền quần thể',
    relatedLabIds: [
      'sinh-9-quy-luat-phan-li-mendel-mot-cap-tinh-trang',
      'sinh-12-quy-luat-phan-li-doc-lap-hai-cap-tinh-trang',
      'sinh-12-can-bang-di-truyen-hardy-weinberg',
      'sinh-12-uoc-luong-nguoi-mang-gen-benh-hardy-weinberg',
    ],
  },
];
