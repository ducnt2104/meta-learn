import type { CurriculumLesson } from './types';

/**
 * MetaLearn AI — Chương trình Vật lí THCS (KHTN Lớp 6–9 · 15 chuyên đề hoàn chỉnh).
 */
export const VAT_LI_THCS_IMPORT_LESSONS: CurriculumLesson[] = [
  // =========================================================================
  // LỚP 6 (3 CHUYÊN ĐỀ)
  // =========================================================================
  {
    id: 'cur-vatli-06-luc-trong-cuoc-song',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 6,
    educationLevel: 'THCS',
    chapter: 'Lực trong cuộc sống',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Lực trong cuộc sống: Biến dạng lò xo, Trọng lượng, Ma sát và Lực cản',
    subtitle: 'Hiểu bản chất tác dụng đẩy – kéo, tính đàn hồi của lò xo, phân biệt khối lượng với trọng lượng P ≈ 10m, lực ma sát và lực cản chất lưu',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['lực', 'trọng lượng', 'biến dạng lò xo', 'ma sát', 'lực cản', 'lớp 6'],
    warmup: {
      hookQuestion: 'Vì sao tàu ngầm, cá heo và đầu tàu cao tốc đều có hình dáng thuôn nhọn giống nhau, còn đế giày thể thao lại có rất nhiều rãnh gồ ghề?',
      realWorldContext: 'Đó là cách con người và tự nhiên **điều khiển lực cản và lực ma sát**! Hình thuôn nhọn giảm lực cản của nước và không khí khi di chuyển nhanh, còn rãnh đế giày tăng ma sát để chân bám chắc mặt đường không bị trượt ngã.',
      quickTakeaway: 'Lực là tác dụng đẩy hoặc kéo làm thay đổi tốc độ, hướng chuyển động hoặc làm biến dạng vật; trọng lượng $P \\approx 10m$ (đơn vị $\\text{N}$); ma sát cản trở chuyển động trượt còn lực cản phụ thuộc hình dạng và diện tích mặt cản.',
    },
    sections: [
      {
        id: 'sec-vl6-luc-lo-xo',
        heading: '1. Khái niệm Lực, Tác dụng của lực và Biến dạng lò xo',
        body: 'Tác dụng **đẩy** hoặc **kéo** của vật này lên vật khác gọi là **lực** (kí hiệu $F$, đơn vị Niutơn — $\\text{N}$). Khi lực tác dụng lên vật, lực có thể làm thay đổi **tốc độ** (nhanh lên, chậm lại, dừng hẳn), thay đổi **hướng chuyển động**, hoặc làm **biến dạng** vật.\n\nKhi kéo hoặc nén lò xo, lò xo bị biến dạng; khi thôi tác dụng lực, lò xo tự trở về hình dạng ban đầu gọi là **tính đàn hồi**. Trong giới hạn đàn hồi, độ dãn $\\Delta l = l - l_0$ của lò xo tỉ lệ thuận với lực kéo tác dụng vào nó — đây chính là nguyên lí chế tạo **lực kế lò xo**.',
        callouts: [
          {
            kind: 'formula',
            title: 'Liên hệ Trọng lượng – Khối lượng và Độ dãn lò xo',
            content: '$$P = 10 \\cdot m \\quad (\\text{N}), \\qquad \\Delta l = l - l_0 \\propto F$$ Trong đó $m$ là khối lượng ($\\text{kg}$), $P$ là trọng lượng (độ lớn lực hút Trái Đất, $\\text{N}$), $l_0$ là chiều dài tự nhiên của lò xo.',
            copyableFormula: 'P = 10m, \\quad \\Delta l = l - l_0',
          },
          {
            kind: 'trap',
            title: 'Bẫy nhầm lẫn Khối lượng ($\\text{kg}$) và Trọng lượng ($\\text{N}$)',
            content: 'Khối lượng $m$ đo lượng chất chứa trong vật (đơn vị $\\text{kg}$, đo bằng cân, không đổi dù lên Mặt Trăng), còn **trọng lượng $P$** là độ lớn lực hút của Trái Đất tác dụng lên vật (đơn vị $\\text{N}$, đo bằng lực kế). Túi gạo $5\\text{ kg}$ có trọng lượng $P \\approx 50\\text{ N}$ trên Trái Đất!',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi hiện tượng đời sống với đúng loại tác dụng của lực',
          pairs: [
            { left: 'Thủ môn bắt dính quả bóng đang bay', right: 'Lực làm vật dừng lại (thay đổi tốc độ)' },
            { left: 'Vợt cầu lông đánh bật quả cầu bay ngược lại', right: 'Lực làm thay đổi hướng chuyển động' },
            { left: 'Treo quả nặng làm lò xo dài thêm $4\\text{ cm}$', right: 'Lực làm biến dạng đàn hồi' },
            { left: 'Trái Đất hút quả táo rơi xuống mặt đất', right: 'Trọng lực (lực hút không tiếp xúc)' },
          ],
        },
      },
      {
        id: 'sec-vl6-ma-sat',
        heading: '2. Lực ma sát nghỉ, Ma sát trượt và Ma sát lăn',
        body: '**Lực ma sát** là lực tiếp xúc xuất hiện ở bề mặt giữa hai vật, cản trở xu hướng trượt hoặc chuyển động tương đối giữa chúng:\n- **Ma sát nghỉ**: giữ vật đứng yên trên mặt sàn hoặc mặt phẳng nghiêng khi ngoại lực kéo chưa đủ lớn.\n- **Ma sát trượt**: xuất hiện khi một vật trượt trên bề mặt vật khác (ví dụ kéo thùng gỗ trên sàn, phanh má phanh ép vào vành xe).\n- **Ma sát lăn**: xuất hiện khi vật lăn trên bề mặt — nhỏ hơn rất nhiều so với ma sát trượt, nên con người lắp **bánh xe và ổ bi** để giảm ma sát có hại.',
        comparisonTable: {
          headers: ['Loại lực tiếp xúc / cản', 'Khi nào xuất hiện?', 'Ví dụ có ích & Cách điều chỉnh'],
          rows: [
            ['Ma sát nghỉ', 'Vật có xu hướng trượt nhưng vẫn đứng yên', 'Giúp ta bước đi, cầm bút, kẹp giấy không tuột'],
            ['Ma sát trượt', 'Vật trượt trực tiếp trên bề mặt vật khác', 'Phanh xe dừng lại; bôi dầu mỡ để giảm mài mòn trục máy'],
            ['Lực cản chất lưu', 'Vật chuyển động trong không khí hoặc nước', 'Tạo hình thuôn dài (tàu ngầm, máy bay) để giảm cản; dù nhảy tăng cản để hạ cánh an toàn'],
          ],
        },
      },
      {
        id: 'sec-vl6-luc-can',
        heading: '3. Lực cản của nước và không khí (Chất lưu)',
        body: 'Mọi vật chuyển động trong nước hay không khí đều chịu **lực cản của chất lưu** ngược chiều chuyển động. Độ lớn lực cản tăng mạnh khi tốc độ tăng và phụ thuộc trực tiếp vào **hình dạng** cũng như **diện tích mặt cản** của vật.\n\nNhờ nguyên lí này, kỹ sư thiết kế tàu ngầm, cá chép và máy bay có dạng **khí động học thuôn dài** để giảm lực cản và tiết kiệm nhiên liệu; ngược lại vận động viên nhảy dù bung tán dù thật rộng để tăng lực cản không khí giúp hạ cánh chậm và an toàn.',
        callouts: [
          {
            kind: 'intuition',
            title: 'Thí nghiệm hai tờ giấy giống hệt nhau thả từ cùng độ cao',
            content: 'Một tờ giấy để phẳng và một tờ giấy giống hệt vo tròn thành viên nhỏ thả rơi cùng lúc: viên giấy vo tròn chạm đất nhanh hơn hẳn vì có **diện tích mặt cản nhỏ hơn** nên chịu lực cản không khí ít hơn nhiều!',
          },
          {
            kind: 'tip',
            title: 'Quy đổi nhanh đơn vị khối lượng khi tính trọng lượng $P = 10m$',
            content: 'Luôn đổi $m$ về **kilôgam ($\\text{kg}$)** trước khi nhân $10$: $100\\text{ g} = 0{,}1\\text{ kg} \\implies P = 1\\text{ N}$; $500\\text{ g} = 0{,}5\\text{ kg} \\implies P = 5\\text{ N}$.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl6-luc-1',
        level: 'co_ban',
        title: 'Tính trọng lượng và độ dãn của lò xo khi treo vật nặng',
        problem: 'Một lò xo có chiều dài tự nhiên $l_0 = 20\\text{ cm}$. Khi treo quả nặng có khối lượng $m_1 = 200\\text{ g}$, lò xo dài $l_1 = 24\\text{ cm}$. Tính trọng lượng quả nặng $m_1$ và tìm chiều dài lò xo khi treo vật nặng $m_2 = 500\\text{ g}$ (trong giới hạn đàn hồi).',
        steps: [
          {
            title: 'Bước 1: Đổi khối lượng sang $\\text{kg}$ và tính trọng lượng $P_1, P_2$',
            hint: 'Dùng $1\\text{ kg} = 1000\\text{ g}$ và $P = 10m$.',
            detail: '$m_1 = 0{,}2\\text{ kg} \\implies P_1 = 2\\text{ N}$. $m_2 = 0{,}5\\text{ kg} \\implies P_2 = 5\\text{ N}$.',
          },
          {
            title: 'Bước 2: Tính độ dãn $\\Delta l_1$ và tìm độ dãn $\\Delta l_2$ theo tỉ lệ thuận',
            hint: '$\\frac{\\Delta l_2}{\\Delta l_1} = \\frac{P_2}{P_1}$.',
            detail: '$\\Delta l_1 = 24 - 20 = 4\\text{ cm}$ (tức mỗi $1\\text{ N}$ lò xo dãn $2\\text{ cm}$). Vậy với $P_2 = 5\\text{ N}$, $\\Delta l_2 = 5 \\cdot 2 = 10\\text{ cm}$.',
          },
          {
            title: 'Bước 3: Tính chiều dài toàn phần $l_2$',
            hint: 'Cộng độ dãn vào chiều dài tự nhiên $l_0$.',
            detail: '$l_2 = l_0 + \\Delta l_2 = 20 + 10 = 30\\text{ cm}$.',
          },
        ],
        finalAnswer: '$P_1 = 2\\text{ N}$, chiều dài lò xo khi treo $500\\text{ g}$ là $30\\text{ cm}$.',
      },
      {
        id: 'ex-vl6-luc-2',
        level: 'van_dung',
        title: 'Phân tích tăng/giảm ma sát và lực cản trong tình huống giao thông',
        problem: 'Giải thích vì sao: (a) mặt lốp xe ô tô phải khắc các rãnh sâu, còn (b) trục bánh xe lại lắp vòng bi thép có tra dầu mỡ?',
        steps: [
          {
            title: 'Bước 1: Xác định vai trò lực ma sát tại mặt tiếp xúc lốp – đường',
            hint: 'Xe muốn bám đường, tăng tốc và phanh gấp không bị trượt thì cần ma sát lớn hay nhỏ?',
            detail: 'Tại mặt đường, ma sát nghỉ/lăn là **ma sát có ích** giúp bánh xe bám mặt đường và thoát nước khi trời mưa, nên phải tạo rãnh sâu để tăng ma sát.',
          },
          {
            title: 'Bước 2: Xác định vai trò lực ma sát tại ổ trục quay',
            hint: 'Trục quay cọ xát gây nóng, mài mòn và tốn nhiên liệu là ma sát có hại.',
            detail: 'Lắp vòng bi biến **ma sát trượt thành ma sát lăn** nhỏ hơn nhiều, đồng thời tra dầu mỡ làm nhẵn bề mặt tiếp xúc để giảm tối đa ma sát có hại.',
          },
          {
            title: 'Bước 3: Tổng kết quy tắc kỹ thuật',
            hint: 'Tăng ma sát có ích ở bề mặt bám; giảm ma sát có hại ở khớp chuyển động.',
            detail: 'Hai thiết kế tưởng ngược nhau nhưng cùng phục vụ tối ưu an toàn và hiệu suất vận hành của xe.',
          },
        ],
        finalAnswer: 'Rãnh lốp xe tăng ma sát có ích giúp bám đường; vòng bi và dầu mỡ giảm ma sát có hại ở ổ trục quay.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl6-luc-1',
        kind: 'single_choice',
        question: 'Hành động nào sau đây thể hiện rõ tác dụng **lực đẩy** của vật này lên vật khác?',
        options: [
          'Kéo dây cung để bắn mũi tên',
          'Dùng búa đóng chiếc đinh sâu vào tấm gỗ',
          'Nam châm hút chiếc ghim sắt lại gần',
          'Đầu kéo rơ-moóc kéo thùng hàng phía sau',
        ],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Kéo dây cung là tác dụng lực kéo.',
          'Chính xác! Đầu búa tác dụng lực đẩy trực tiếp lên mũ đinh làm đinh tiến sâu vào gỗ.',
          'Sai: Nam châm hút ghim sắt là lực hút từ (không tiếp xúc).',
          'Sai: Đầu kéo tác dụng lực kéo lên rơ-moóc.',
        ],
      },
      {
        id: 'cp-vl6-luc-2',
        kind: 'true_false_4',
        question: 'Đánh giá 4 nhận định sau về trọng lượng, biến dạng lò xo, ma sát và lực cản:',
        statements: [
          {
            label: 'a',
            text: 'Một túi gạo có khối lượng $5\\text{ kg}$ chịu trọng lượng khoảng $50\\text{ N}$ trên Trái Đất.',
            isTrue: true,
            explanation: 'Đúng: $P \\approx 10m = 10 \\cdot 5 = 50\\text{ N}$.',
          },
          {
            label: 'b',
            text: 'Khi quyển sách nằm yên trên mặt bàn hơi nghiêng, lực giữ sách không trượt xuống là lực ma sát trượt.',
            isTrue: false,
            explanation: 'Sai: Vật đang nằm yên có xu hướng trượt nên lực giữ sách là **lực ma sát nghỉ**.',
          },
          {
            label: 'c',
            text: 'Tàu ngầm và máy bay phản lực có đầu thuôn nhọn để giảm lực cản của nước và không khí.',
            isTrue: true,
            explanation: 'Đúng: Thiết kế khí động/thủy động học thuôn dài giúp dòng chất lưu trượt êm qua thân, giảm mạnh lực cản.',
          },
          {
            label: 'd',
            text: 'Vật có tính đàn hồi sẽ tự trở về hình dạng ban đầu sau khi ngừng lực tác dụng (trong giới hạn đàn hồi).',
            isTrue: true,
            explanation: 'Đúng: Đây là định nghĩa chuẩn của tính đàn hồi ở lò xo và dây cao su.',
          },
        ],
      },
      {
        id: 'cp-vl6-luc-3',
        kind: 'short_answer',
        question: 'Một quả dưa hấu có khối lượng $3{,}5\\text{ kg}$. Trọng lượng gần đúng của quả dưa trên Trái Đất bằng bao nhiêu Niutơn ($P = 10m$)?',
        acceptedAnswers: ['35', '35 N', '35N'],
        unit: 'N',
        explanation: '$P = 10 \\cdot m = 10 \\cdot 3{,}5 = 35\\text{ N}$.',
      },
      {
        id: 'cp-vl6-luc-4',
        kind: 'matching',
        question: 'Ghép mỗi dụng cụ/đại lượng với đặc điểm chuẩn Vật lí 6:',
        pairs: [
          { left: 'Lực kế lò xo', right: 'Đo độ lớn của lực theo đơn vị Niutơn ($\\text{N}$)' },
          { left: 'Cân đồng hồ / cân điện tử', right: 'Đo khối lượng của vật theo đơn vị $\\text{kg}$' },
          { left: 'Ổ bi ở trục bánh xe đạp', right: 'Chuyển ma sát trượt thành ma sát lăn để đạp nhẹ hơn' },
          { left: 'Tán dù nhảy rộng lớn', right: 'Tăng diện tích mặt cản để tăng lực cản không khí' },
        ],
        explanation: 'Phân biệt đúng dụng cụ đo và cách tăng/giảm ma sát – lực cản là trọng tâm chương Lực lớp 6.',
      },
    ],
    flashcards: [
      { id: 'fc-vl6-luc-1', front: 'Công thức liên hệ giữa Trọng lượng $P$ và Khối lượng $m$ trên Trái Đất?', back: '$P = 10 \\cdot m$, trong đó $m$ tính bằng $\\text{kg}$ và $P$ tính bằng Niutơn ($\\text{N}$).', tag: 'Công thức' },
      { id: 'fc-vl6-luc-2', front: 'Phân biệt ma sát nghỉ và ma sát trượt?', back: 'Ma sát nghỉ xuất hiện khi vật còn đứng yên nhưng có xu hướng trượt; ma sát trượt xuất hiện khi vật đang trượt trên bề mặt.', tag: 'Ma sát' },
      { id: 'fc-vl6-luc-3', front: 'Hai yếu tố ảnh hưởng mạnh đến lực cản của chất lưu lên vật chuyển động?', back: 'Hình dạng – diện tích mặt cản của vật và tốc độ chuyển động của vật trong chất lưu.', tag: 'Lực cản' },
      { id: 'fc-vl6-luc-4', front: 'Lực tác dụng lên vật có thể gây ra những biến đổi nào?', back: 'Thay đổi tốc độ (nhanh lên/chậm đi/dừng lại), thay đổi hướng chuyển động hoặc làm biến dạng vật.', tag: 'Bản chất' },
    ],
    keyTakeaways: [
      'Lực là tác dụng đẩy hoặc kéo (đơn vị $\\text{N}$), có thể làm biến đổi chuyển động hoặc làm biến dạng vật.',
      'Độ dãn của lò xo tỉ lệ thuận với lực kéo trong giới hạn đàn hồi; trọng lượng $P = 10m$ khác với khối lượng $m$.',
      'Cần tăng ma sát khi có ích (đế giày, lốp xe, phanh) và giảm ma sát khi có hại (ổ bi, dầu bôi trơn).',
      'Hình dạng thuôn nhọn giảm lực cản chất lưu, còn bề mặt rộng phẳng làm tăng lực cản chất lưu.',
    ],
    practiceExamTopic: 'Lực, Trọng lượng, Biến dạng lò xo, Ma sát và Lực cản',
    relatedLabIds: [
      'vat-li-10-mat-phang-nghieng-ma-sat',
      'vat-li-11-con-lac-lo-xo-dao-dong-dieu-hoa',
      'vat-li-10-nem-xien-luc-can-khong-khi',
    ],
  },
  {
    id: 'cur-vatli-06-nang-luong-va-su-truyen-nang-luong',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 6,
    educationLevel: 'THCS',
    chapter: 'Năng lượng và Sự truyền năng lượng',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Năng lượng, Sự chuyển hóa, Hao phí và Tiết kiệm năng lượng',
    subtitle: 'Nhận diện các dạng năng lượng, định luật bảo toàn năng lượng, tính hiệu suất sử dụng thiết bị (đèn LED vs sợi đốt) và phân biệt năng lượng tái tạo',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['năng lượng', 'chuyển hóa năng lượng', 'hao phí', 'năng lượng tái tạo', 'tiết kiệm năng lượng', 'lớp 6'],
    warmup: {
      hookQuestion: 'Cùng tỏa ra một lượng ánh sáng như nhau, tại sao bóng đèn sợi đốt cổ điển sờ vào nóng bỏng tay còn bóng đèn LED lại rất mát và giảm tiền điện gần $90\\%$?',
      realWorldContext: 'Đèn sợi đốt lãng phí tới khoảng **$90\\%\\text{–}95\\%$** điện năng thành nhiệt năng tỏa ra không khí, chỉ còn $5\\%\\text{–}10\\%$ thành quang năng có ích! Hiểu rõ bản chất chuyển hóa, hao phí và bảo toàn năng lượng giúp bạn lựa chọn thiết bị thông minh và bảo vệ môi trường.',
      quickTakeaway: 'Năng lượng (đơn vị Jun — $\\text{J}$) không tự sinh ra hay mất đi mà chỉ chuyển hóa giữa các dạng hoặc truyền từ vật này sang vật khác; luôn có phần **năng lượng hao phí** (thường là nhiệt) cần tối ưu hóa bằng công nghệ sạch và thói quen tiết kiệm.',
    },
    sections: [
      {
        id: 'sec-vl6-nl-cac-dang',
        heading: '1. Năng lượng, Đơn vị Jun (J) và Các dạng năng lượng phổ biến',
        body: 'Mọi hoạt động của con người, sinh vật và máy móc đều cần **năng lượng**. Đơn vị đo chuẩn là **Jun ($\\text{J}$)** ($1\\text{ kJ} = 1000\\text{ J}$): nâng một vật khối lượng $100\\text{ g}$ (trọng lượng $1\\text{ N}$) lên cao $1\\text{ m}$ cần khoảng $1\\text{ J}$ năng lượng ($W_t = mgh$).\n\nNăng lượng truyền từ vật này sang vật khác qua **tác dụng lực** (gió thổi đẩy cánh buồm) hoặc **truyền nhiệt** (lửa đun nóng ấm nước), và tồn tại dưới nhiều dạng:\n- **Nhóm chuyển động/lan truyền**: Động năng (xe chạy), Quang năng (ánh sáng), Nhiệt năng (chuyển động nhiệt phân tử), Âm năng (sóng âm), Điện năng (dòng điện).\n- **Nhóm tích trữ**: Thế năng hấp dẫn (vật ở độ cao $h$), Thế năng đàn hồi (lò xo/dây cung căng), Hóa năng (thực phẩm, pin, than, xăng).',
        callouts: [
          {
            kind: 'formula',
            title: 'Định luật Bảo toàn năng lượng và Công thức Hiệu suất $H$',
            content: '$$E_{\\text{toàn phần}} = E_{\\text{có ích}} + E_{\\text{hao phí}}, \\qquad H = \\frac{E_{\\text{có ích}}}{E_{\\text{toàn phần}}} \\cdot 100\\%$$',
            copyableFormula: 'H = \\frac{E_{\\text{có ích}}}{E_{\\text{toàn phần}}} \\cdot 100\\%',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi thiết bị gia dụng với chuỗi chuyển hóa năng lượng chính',
          pairs: [
            { left: 'Đèn pin cầm tay đang bật', right: 'Hóa năng (pin) $\\to$ Điện năng $\\to$ Quang năng + Nhiệt hao phí' },
            { left: 'Quạt điện đang quay', right: 'Điện năng $\\to$ Động năng cánh quạt + Nhiệt hao phí' },
            { left: 'Bàn là / Ấm siêu tốc', right: 'Điện năng $\\to$ Nhiệt năng làm nóng' },
            { left: 'Tấm pin Mặt Trời áp mái', right: 'Quang năng bức xạ Mặt Trời $\\to$ Điện năng' },
          ],
        },
      },
      {
        id: 'sec-vl6-nl-hao-phi',
        heading: '2. Năng lượng có ích và Năng lượng hao phí trong thực tế',
        body: 'Trong mọi quá trình chuyển hóa năng lượng thực tế, hiệu suất luôn nhỏ hơn $100\\%$ vì luôn tồn tại **năng lượng hao phí** (chủ yếu là nhiệt năng làm nóng vỏ máy, dây dẫn và tỏa ra không khí, hoặc tiếng ồn). Ví dụ khi đun nước bằng ấm siêu tốc $1000\\text{ W}$, khoảng $850\\text{ W}$ làm nóng nước (có ích), còn khoảng $150\\text{ W}$ làm nóng vỏ ấm và thất thoát ra môi trường (hao phí).',
        comparisonTable: {
          headers: ['Loại bóng đèn chiếu sáng', 'Tỉ lệ Quang năng có ích', 'Tỉ lệ Nhiệt năng hao phí', 'Đánh giá tiết kiệm điện'],
          rows: [
            ['Đèn sợi đốt (dây tóc Vonfram)', '$\\approx 5\\%\\text{–}10\\%$', '$\\approx 90\\%\\text{–}95\\%$', 'Rất kém, nóng, tốn điện'],
            ['Đèn huỳnh quang / Compact', '$\\approx 40\\%\\text{–}50\\%$', '$\\approx 50\\%\\text{–}60\\%$', 'Khá tiết kiệm'],
            ['Đèn LED bán dẫn hiện đại', '$\\approx 85\\%\\text{–}90\\%$', '$\\approx 10\\%\\text{–}15\\%$', 'Tối ưu nhất, tuổi thọ cao'],
          ],
        },
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy hiểu nhầm "Năng lượng hao phí là năng lượng bị biến mất"',
            content: 'Theo Định luật Bảo toàn năng lượng, năng lượng **KHÔNG bao giờ mất đi**! Phần năng lượng hao phí chỉ biến đổi sang dạng không mong muốn (như nhiệt tỏa vào không khí, tiếng ồn) nên không còn phục vụ trực tiếp mục đích ban đầu của ta.',
          },
        ],
      },
      {
        id: 'sec-vl6-nl-tai-tao',
        heading: '3. Năng lượng tái tạo vs Không tái tạo và Tiết kiệm năng lượng',
        body: '- **Nguồn năng lượng không tái tạo** (than đá, dầu mỏ, khí tự nhiên): mất hàng triệu năm hình thành, trữ lượng hữu hạn sẽ cạn kiệt và khi đốt thải ra lượng lớn $\\text{CO}_2$ (nhiệt điện than phát thải tới $\\approx 980\\text{ g CO}_2/\\text{kWh}$) gây biến đổi khí hậu.\n- **Nguồn năng lượng tái tạo** (Mặt Trời, gió, sóng biển, thủy triều, địa nhiệt, sinh khối): sẵn có tự nhiên, phục hồi liên tục và phát thải khí nhà kính rất thấp.\n- **Hành động tiết kiệm năng lượng**: Tắt thiết bị khi ra khỏi phòng, dùng đèn LED và thiết bị dán nhãn năng lượng nhiều sao, bật điều hòa từ $25^\\circ\\text{C}$ trở lên, tận dụng ánh sáng và gió tự nhiên.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo ghi nhớ hai cách truyền năng lượng trực tiếp',
            content: 'Nhìn hiện tượng tự hỏi: có vật nào đang đẩy/kéo vật kia chạy không (**tác dụng lực**), hay có sự truyền nóng từ vật nhiệt độ cao sang vật nhiệt độ thấp không (**truyền nhiệt**)?',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl6-nl-1',
        level: 'co_ban',
        title: 'Tính thế năng nâng vật và quy đổi đơn vị Jun sang Kilôjun',
        problem: 'Một công nhân nâng bao xi măng khối lượng $m = 50\\text{ kg}$ lên độ cao $h = 4\\text{ m}$ (lấy $g = 10\\text{ m/s}^2$). Tính năng lượng thế năng hấp dẫn mà bao xi măng tích lũy được theo đơn vị $\\text{J}$ và $\\text{kJ}$.',
        steps: [
          {
            title: 'Bước 1: Áp dụng công thức thế năng hấp dẫn',
            hint: '$W_t = m \\cdot g \\cdot h = P \\cdot h$.',
            detail: '$W_t = 50 \\cdot 10 \\cdot 4 = 2000\\text{ J}$.',
          },
          {
            title: 'Bước 2: Quy đổi từ $\\text{J}$ sang $\\text{kJ}$',
            hint: '$1\\text{ kJ} = 1000\\text{ J}$.',
            detail: '$2000\\text{ J} = \\frac{2000}{1000}\\text{ kJ} = 2\\text{ kJ}$.',
          },
          {
            title: 'Bước 3: Nhận xét sự chuyển hóa khi thả vật',
            hint: 'Nếu vật rơi xuống, thế năng giảm dần và chuyển hóa thành dạng nào?',
            detail: 'Thế năng hấp dẫn chuyển hóa dần thành động năng (và một phần rất nhỏ nhiệt năng do cản không khí).',
          },
        ],
        finalAnswer: '$W_t = 2000\\text{ J} = 2\\text{ kJ}$.',
      },
      {
        id: 'ex-vl6-nl-2',
        level: 'van_dung',
        title: 'Tính hiệu suất và phần năng lượng hao phí của ấm điện siêu tốc',
        problem: 'Một ấm siêu tốc tiêu thụ năng lượng điện toàn phần $E_{\\text{tp}} = 400\\text{ kJ}$ để đun sôi nước, trong đó nhiệt lượng có ích làm nước nóng lên là $E_{\\text{ích}} = 340\\text{ kJ}$. Tính năng lượng hao phí và hiệu suất của ấm.',
        steps: [
          {
            title: 'Bước 1: Tính năng lượng hao phí theo bảo toàn năng lượng',
            hint: '$E_{\\text{hao phí}} = E_{\\text{tp}} - E_{\\text{ích}}$.',
            detail: '$E_{\\text{hao phí}} = 400 - 340 = 60\\text{ kJ}$ (tỏa ra vỏ ấm và không khí xung quanh).',
          },
          {
            title: 'Bước 2: Tính hiệu suất sử dụng năng lượng $H$',
            hint: 'Chia $E_{\\text{ích}}$ cho $E_{\\text{tp}}$ rồi nhân $100\\%$.',
            detail: '$H = \\frac{340}{400} \\cdot 100\\% = 85\\%$.',
          },
          {
            title: 'Bước 3: Đề xuất cách giảm hao phí khi đun nước',
            hint: 'Làm sao giữ nhiệt cho nước và tránh đun dư?',
            detail: 'Đậy kín nắp ấm, chỉ đổ đúng lượng nước cần dùng và thường xuyên vệ sinh cặn vôi ở mâm nhiệt.',
          },
        ],
        finalAnswer: 'Năng lượng hao phí là $60\\text{ kJ}$, hiệu suất ấm điện là $85\\%$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl6-nl-1',
        kind: 'single_choice',
        question: 'Gió thổi mạnh làm cánh buồm căng lên và đẩy chiếc thuyền lướt đi trên mặt biển. Trong hiện tượng này, năng lượng đã truyền như thế nào?',
        options: [
          'Truyền từ thuyền sang gió thông qua truyền nhiệt',
          'Tự sinh ra ngay bên trong cánh buồm vải',
          'Truyền từ gió sang cánh buồm và thuyền thông qua tác dụng lực',
          'Truyền từ nước biển sang gió thông qua hóa năng',
        ],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Gió là nguồn truyền động năng, không phải thuyền truyền sang gió.',
          'Sai: Năng lượng không tự sinh ra.',
          'Chính xác! Dòng khí chuyển động (gió) tác dụng lực đẩy truyền động năng cho cánh buồm và thuyền.',
          'Sai: Hiện tượng không liên quan đến hóa năng.',
        ],
      },
      {
        id: 'cp-vl6-nl-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 phát biểu về Năng lượng:',
        statements: [
          {
            label: 'a',
            text: 'Năng lượng dự trữ trong thức ăn, pin điện và xăng dầu thuộc dạng hóa năng.',
            isTrue: true,
            explanation: 'Đúng: Hóa năng được tích trữ trong các liên kết hóa học.',
          },
          {
            label: 'b',
            text: 'Trong quá trình chuyển hóa năng lượng, tổng năng lượng toàn phần luôn giảm dần vì phần hao phí đã biến mất hoàn toàn.',
            isTrue: false,
            explanation: 'Sai: Theo định luật bảo toàn năng lượng, năng lượng không mất đi mà chỉ chuyển thành nhiệt/âm thanh hao phí ra môi trường.',
          },
          {
            label: 'c',
            text: 'Năng lượng Mặt Trời, năng lượng gió và địa nhiệt đều là các nguồn năng lượng tái tạo.',
            isTrue: true,
            explanation: 'Đúng: Chúng liên tục được tự nhiên bổ sung và rất ít phát thải khí nhà kính.',
          },
          {
            label: 'd',
            text: 'Thay đèn sợi đốt bằng đèn LED giúp giảm mạnh phần nhiệt năng hao phí và tiết kiệm điện năng.',
            isTrue: true,
            explanation: 'Đúng: Đèn LED có hiệu suất phát quang khoảng $85\\%\\text{–}90\\%$, vượt xa đèn sợi đốt ($5\\%\\text{–}10\\%$).',
          },
        ],
      },
      {
        id: 'cp-vl6-nl-3',
        kind: 'short_answer',
        question: 'Một động cơ nhận $500\\text{ J}$ điện năng và tạo ra $400\\text{ J}$ cơ năng có ích. Hiệu suất của động cơ đó bằng bao nhiêu phần trăm (%)?',
        acceptedAnswers: ['80', '80%'],
        unit: '%',
        explanation: '$H = \\frac{400}{500} \\cdot 100\\% = 80\\%$.',
      },
      {
        id: 'cp-vl6-nl-4',
        kind: 'matching',
        question: 'Ghép mỗi dạng năng lượng với ví dụ thực tiễn đặc trưng nhất:',
        pairs: [
          { left: 'Thế năng đàn hồi', right: 'Dây cung đã kéo căng chuẩn bị bắn mũi tên' },
          { left: 'Thế năng hấp dẫn', right: 'Khối nước tích trữ ở hồ trên cao phía sau đập thủy điện' },
          { left: 'Hóa năng', right: 'Pin dự phòng và xăng trong bình xe máy' },
          { left: 'Quang năng', right: 'Bức xạ ánh sáng từ Mặt Trời chiếu xuống tấm pin' },
        ],
        explanation: 'Nhận diện chính xác từng dạng năng lượng là nền tảng để phân tích chuỗi chuyển hóa năng lượng.',
      },
    ],
    flashcards: [
      { id: 'fc-vl6-nl-1', front: 'Phát biểu Định luật Bảo toàn Năng lượng?', back: 'Năng lượng không tự sinh ra và cũng không tự mất đi; nó chỉ chuyển hóa từ dạng này sang dạng khác hoặc truyền từ vật này sang vật khác.', tag: 'Định luật' },
      { id: 'fc-vl6-nl-2', front: 'Quy đổi đơn vị năng lượng: $1\\text{ kJ}$ bằng bao nhiêu $\\text{J}$?', back: '$1\\text{ kJ} = 1000\\text{ J}$ ($1\\text{ J}$ xấp xỉ năng lượng nâng vật $100\\text{ g}$ lên cao $1\\text{ m}$).', tag: 'Đơn vị' },
      { id: 'fc-vl6-nl-3', front: 'Khác biệt cơ bản giữa nguồn năng lượng tái tạo và không tái tạo?', back: 'Tái tạo (Mặt Trời, gió, sóng, địa nhiệt) luôn sẵn có và tự phục hồi; không tái tạo (than, dầu, khí đốt) mất hàng triệu năm hình thành và sẽ cạn kiệt.', tag: 'Phân loại' },
      { id: 'fc-vl6-nl-4', front: 'Dạng năng lượng hao phí phổ biến nhất trong mọi máy móc là gì?', back: '**Nhiệt năng** tỏa ra môi trường xung quanh (và đôi khi là tiếng ồn / âm năng không mong muốn).', tag: 'Hao phí' },
    ],
    keyTakeaways: [
      'Năng lượng đo bằng Jun ($\\text{J}$), truyền đi qua tác dụng lực hoặc truyền nhiệt và tuân theo Định luật Bảo toàn năng lượng.',
      'Mọi thiết bị thực tế đều có năng lượng hao phí; hiệu suất $H = \\frac{E_{\\text{ích}}}{E_{\\text{tp}}} \\cdot 100\\%$ luôn nhỏ hơn $100\\%$.',
      'Ưu tiên năng lượng tái tạo (Mặt Trời, gió, địa nhiệt, sinh khối) giúp giảm phát thải $\\text{CO}_2$ và bảo vệ khí hậu.',
      'Tiết kiệm năng lượng hàng ngày (dùng đèn LED, tắt thiết bị thừa, điều hòa $\\ge 25^\\circ\\text{C}$) vừa tiết kiệm chi phí vừa bảo vệ Trái Đất.',
    ],
    practiceExamTopic: 'Năng lượng, Chuyển hóa, Hao phí và Năng lượng tái tạo',
    relatedLabIds: [
      'vat-li-6-nhiet-luong-can-bang-nhiet',
      'vat-li-11-nang-luong-luc-cang-day-con-lac-don',
    ],
  },
  {
    id: 'cur-vatli-06-trai-dat-va-bau-troi',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 6,
    educationLevel: 'THCS',
    chapter: 'Trái Đất và Bầu trời',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Trái Đất và Bầu trời: Mặt Trời, Các pha Mặt Trăng, Hệ Mặt Trời và Ngân Hà',
    subtitle: 'Giải thích chuyển động nhìn thấy của Mặt Trời, chu kì 29,5 ngày của Mặt Trăng, cấu trúc 8 hành tinh Hệ Mặt Trời và vị trí trong dải Ngân Hà',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['Trái Đất', 'Mặt Trăng', 'Hệ Mặt Trời', 'Ngân Hà', 'thiên văn học', 'lớp 6'],
    warmup: {
      hookQuestion: 'Tại sao hằng ngày ta luôn thấy Mặt Trời mọc ở hướng Đông và lặn ở hướng Tây, và tại sao Mặt Trăng không tự phát sáng nhưng lúc lại tròn vành vạnh, lúc lại khuyết hình lưỡi liềm?',
      realWorldContext: 'Thực ra Mặt Trời không quay quanh Trái Đất mỗi ngày — chính **Trái Đất tự quay quanh trục từ Tây sang Đông** tạo ra ảo giác Mặt Trời đi từ Đông sang Tây! Còn các pha sáng tối của Mặt Trăng xuất phát từ góc nhìn của ta đối với nửa Mặt Trăng đang được Mặt Trời chiếu sáng.',
      quickTakeaway: 'Trái Đất tự quay từ **Tây sang Đông** ($\approx 24\\text{ giờ}$); Mặt Trăng phản xạ ánh sáng Mặt Trời với chu kì pha **$\\approx 29{,}5\\text{ ngày}$**; Hệ Mặt Trời gồm **8 hành tinh** nằm trên cánh tay xoắn ốc Orion của dải **Ngân Hà**.',
    },
    sections: [
      {
        id: 'sec-vl6-td-mat-troi-thien-the',
        heading: '1. Chuyển động nhìn thấy của Mặt Trời và Phân biệt các Thiên thể',
        body: 'Hằng ngày, Trái Đất tự quay quanh trục của nó theo chiều từ **Tây sang Đông** (chu kì $\\approx 24\\text{ giờ}$), gây ra hiện tượng ngày và đêm luân phiên. Do đứng trên hệ quy chiếu Trái Đất, ta quan sát thấy **chuyển động nhìn thấy (biểu kiến)** của Mặt Trời mọc ở hướng **Đông** và lặn ở hướng **Tây**.\n\nPhân biệt các loại thiên thể cơ bản:\n- **Sao (Star)**: thiên thể khí nóng khổng lồ **tự phát sáng** nhờ phản ứng nhiệt hạch (Mặt Trời, Sao Bắc Cực, Sao Thiên Lang).\n- **Hành tinh (Planet)**: thiên thể không tự phát sáng, quay quanh một ngôi sao (Trái Đất, Sao Hỏa, Sao Mộc...).\n- **Vệ tinh tự nhiên**: quay quanh hành tinh (Mặt Trăng quay quanh Trái Đất).\n- **Sao chổi**: khối băng và bụi có đuôi sáng khi tiến gần Mặt Trời.',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy nhầm chiều tự quay của Trái Đất với chiều mọc–lặn của Mặt Trời',
            content: 'Mặt Trời mọc **Đông $\\to$ Tây** là chuyển động **nhìn thấy**; còn chiều quay **thực tế** của Trái Đất quanh trục là ngược lại: **Tây $\\to$ Đông** (giống như khi ngồi trên tàu chạy về phía trước thì thấy hàng cây bên đường chạy lùi lại sau)!',
          },
        ],
      },
      {
        id: 'sec-vl6-td-mat-trang',
        heading: '2. Mặt Trăng và Chu kì thay đổi hình dạng nhìn thấy (~29,5 ngày)',
        body: 'Mặt Trăng là vệ tinh tự nhiên duy nhất của Trái Đất, **không tự phát sáng** mà ta nhìn thấy nhờ bề mặt nó **phản xạ ánh sáng từ Mặt Trời**. Tại mọi thời điểm, luôn có đúng một nửa Mặt Trăng được Mặt Trời chiếu sáng và nửa còn lại tối đen. Khi Mặt Trăng quay quanh Trái Đất, góc nhìn của người trên Trái Đất thay đổi liên tục tạo ra chu kì pha dài khoảng **$29{,}5\\text{ ngày}$** (từ Trăng non $\\to$ Trăng lưỡi liềm $\\to$ Bán nguyệt đầu $\\to$ Trăng khuyết $\\to$ Trăng tròn vào ngày thứ $\\approx 14{,}8$ $\\to$ Bán nguyệt cuối $\\to$ Trăng non).',
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp thứ tự 4 pha tiêu biểu của Mặt Trăng trong một chu kì 29,5 ngày',
          prompt: 'Sắp xếp từ ngày 0 (đầu tháng âm lịch) đến cuối chu kì:',
          correctOrder: [
            'Trăng non (Ngày 0 — mặt tối hướng về Trái Đất)',
            'Bán nguyệt đầu tháng (Ngày ~7,4 — sáng nửa phải)',
            'Trăng tròn (Ngày ~14,8 — cả nửa sáng hướng thẳng về Trái Đất)',
            'Bán nguyệt cuối tháng (Ngày ~22,1 — sáng nửa trái)',
          ],
        },
      },
      {
        id: 'sec-vl6-td-he-mat-troi-ngan-ha',
        heading: '3. Hệ Mặt Trời (8 Hành tinh) và Dải Ngân Hà (Milky Way)',
        body: 'Hệ Mặt Trời gồm Mặt Trời ở tâm cùng **$8$ hành tinh** chuyển động xung quanh theo thứ tự từ gần Mặt Trời ra xa dần: **4 hành tinh đất đá vòng trong** (Sao Thủy, Sao Kim, Trái Đất, Sao Hỏa) và **4 hành tinh khí/băng khổng lồ vòng ngoài** (Sao Mộc, Sao Thổ, Sao Thiên Vương, Sao Hải Vương). Trái Đất (hành tinh thứ 3, cách Mặt Trời $1\\text{ AU}$, chu kì quỹ đạo $365{,}25\\text{ ngày}$) có nước lỏng phủ $71\\%$ bề mặt và khí quyển giàu $\\text{O}_2$ duy trì sự sống.\n\nToàn bộ Hệ Mặt Trời chỉ là một chấm nhỏ nằm trên **nhánh xoắn ốc Orion** của **Dải Ngân Hà (Milky Way)** — thiên hà xoắn ốc chứa hàng trăm tỉ ngôi sao, có đường kính khoảng **$100\\,000\\text{ năm ánh sáng}$** (Hệ Mặt Trời cách tâm Ngân Hà khoảng $26\\,000\\text{ năm ánh sáng}$).',
        comparisonTable: {
          headers: ['Thứ tự từ Mặt Trời', 'Tên hành tinh', 'Nhóm cấu tạo', 'Đặc điểm nổi bật'],
          rows: [
            ['1 – 2', 'Sao Thủy, Sao Kim', 'Hành tinh đất đá', 'Sao Thủy gần Mặt Trời nhất; **Sao Kim nóng nhất** do khí quyển $\\text{CO}_2$ dày đặc'],
            ['3 – 4', 'Trái Đất, Sao Hỏa', 'Hành tinh đất đá', 'Trái Đất có sự sống ($1$ vệ tinh); Sao Hỏa được gọi là "Hành tinh Đỏ"'],
            ['5 – 6', 'Sao Mộc, Sao Thổ', 'Khí khổng lồ', 'Sao Mộc lớn nhất Hệ Mặt Trời; Sao Thổ nổi bật với hệ vành đai băng – đá rộng lớn'],
            ['7 – 8', 'Thiên Vương, Hải Vương', 'Băng khổng lồ', 'Rất xa Mặt Trời, chu kì quỹ đạo rất dài và nhiệt độ cực lạnh'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo thuộc lòng thứ tự 8 hành tinh từ Mặt Trời ra ngoài',
            content: 'Ghi nhớ câu vần: **"Thủy – Kim – Trái – Hỏa – Mộc – Thổ – Thiên – Hải"** (4 hành tinh đất đá nhỏ bên trong, 4 hành tinh khổng lồ bên ngoài). Nhớ rằng **Năm ánh sáng** là đơn vị đo **KHOẢNG CÁCH** (quãng đường ánh sáng đi trong 1 năm), KHÔNG phải đơn vị thời gian!',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl6-td-1',
        level: 'co_ban',
        title: 'Giải thích vì sao Sao Kim nóng hơn Sao Thủy dù xa Mặt Trời hơn',
        problem: 'Sao Thủy là hành tinh gần Mặt Trời nhất (số 1), còn Sao Kim đứng thứ 2. Tuy nhiên nhiệt độ bề mặt trung bình của Sao Kim ($\approx 460^\\circ\\text{C}$) lại cao hơn Sao Thủy. Hãy giải thích nguyên nhân khoa học.',
        steps: [
          {
            title: 'Bước 1: So sánh khí quyển của hai hành tinh',
            hint: 'Sao Thủy hầu như không có khí quyển, còn Sao Kim có bầu khí quyển cực dày.',
            detail: 'Sao Thủy gần như không giữ được khí quyển nên ban đêm nhiệt thoát ra vũ trụ làm nhiệt độ tụt rất sâu.',
          },
          {
            title: 'Bước 2: Phân tích hiệu ứng nhà kính cực mạnh trên Sao Kim',
            hint: 'Khí quyển Sao Kim chứa chủ yếu khí nhà kính $\\text{CO}_2$.',
            detail: 'Bầu khí quyển dày đặc $\\text{CO}_2$ trên Sao Kim giữ chặt bức xạ nhiệt không cho thoát ra ngoài, khiến bề mặt nóng rực cả ngày lẫn đêm.',
          },
          {
            title: 'Bước 3: Kết luận',
            hint: 'Ghi nhớ kiến thức thiên văn quan trọng này cho trắc nghiệm.',
            detail: '**Sao Kim** (không phải Sao Thủy) là hành tinh có nhiệt độ bề mặt trung bình cao nhất Hệ Mặt Trời.',
          },
        ],
        finalAnswer: 'Sao Kim nóng nhất Hệ Mặt Trời do bầu khí quyển $\\text{CO}_2$ siêu dày gây hiệu ứng nhà kính cực mạnh.',
      },
      {
        id: 'ex-vl6-td-2',
        level: 'van_dung',
        title: 'Tính quy mô khoảng cách trong Dải Ngân Hà bằng đơn vị Năm ánh sáng',
        problem: 'Biết ánh sáng truyền trong chân không với tốc độ $c = 300\\,000\\text{ km/s}$ và $1\\text{ năm} \\approx 3{,}15 \\cdot 10^7\\text{ s}$. Tính khoảng cách $1\\text{ năm ánh sáng}$ ra kilômét và giải thích vì sao đường kính Ngân Hà ($100\\,000\\text{ năm ánh sáng}$) phải dùng đơn vị này thay cho $\\text{km}$.',
        steps: [
          {
            title: 'Bước 1: Tính $1\\text{ năm ánh sáng}$ bằng $s = c \\cdot t$',
            hint: 'Nhân $3 \\cdot 10^5\\text{ km/s}$ với $3{,}15 \\cdot 10^7\\text{ s}$.',
            detail: '$1\\text{ năm ánh sáng} \\approx 3 \\cdot 10^5 \\cdot 3{,}15 \\cdot 10^7 \\approx 9{,}46 \\cdot 10^{12}\\text{ km}$ (gần $9{,}5$ nghìn tỉ $\\text{km}$!).',
          },
          {
            title: 'Bước 2: So sánh với đường kính Dải Ngân Hà',
            hint: 'Nhân thêm $100\\,000 = 10^5$.',
            detail: 'Đường kính Ngân Hà khoảng $9{,}46 \\cdot 10^{17}\\text{ km}$ — một con số quá lớn để viết bằng $\\text{km}$.',
          },
          {
            title: 'Bước 3: Kết luận ý nghĩa đơn vị năm ánh sáng',
            hint: 'Nhấn mạnh bản chất đo độ dài của năm ánh sáng.',
            detail: 'Dùng **năm ánh sáng** giúp đo đạc gọn gàng khoảng cách khổng lồ giữa các ngôi sao và thiên hà.',
          },
        ],
        finalAnswer: '$1\\text{ năm ánh sáng} \\approx 9{,}46 \\cdot 10^{12}\\text{ km}$; dùng để biểu diễn gọn khoảng cách vũ trụ khổng lồ.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl6-td-1',
        kind: 'single_choice',
        question: 'Hằng ngày ta thấy Mặt Trời mọc ở hướng Đông và lặn ở hướng Tây là do nguyên nhân thực tế nào sau đây?',
        options: [
          'Mặt Trời quay quanh Trái Đất mỗi ngày một vòng từ Đông sang Tây',
          'Mặt Trăng kéo Mặt Trời chuyển động ngang bầu trời',
          'Trái Đất quay quanh Mặt Trời đúng $1$ vòng trong $24$ giờ',
          'Trái Đất tự quay quanh trục của nó theo chiều từ Tây sang Đông',
        ],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Mặt Trời không quay quanh Trái Đất.',
          'Sai: Mặt Trăng không gây ra chuyển động ngày đêm của Mặt Trời.',
          'Sai: Trái Đất quay quanh Mặt Trời mất $1$ năm ($365{,}25$ ngày), gây ra các mùa chứ không phải ngày đêm.',
          'Chính xác! Trái Đất tự quay từ Tây sang Đông khiến người đứng trên Trái Đất thấy Mặt Trời di chuyển biểu kiến từ Đông sang Tây.',
        ],
      },
      {
        id: 'cp-vl6-td-2',
        kind: 'true_false_4',
        question: 'Xét các kiến thức về Trái Đất, Mặt Trăng, Hệ Mặt Trời và Ngân Hà. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Mặt Trời là một ngôi sao tự phát sáng, còn Trái Đất và Mặt Trăng không tự phát sáng.',
            isTrue: true,
            explanation: 'Đúng: Sao tự sinh sáng bằng nhiệt hạch; hành tinh và vệ tinh chỉ phản xạ ánh sáng từ Mặt Trời.',
          },
          {
            label: 'b',
            text: 'Chu kì hoàn chỉnh các pha của Mặt Trăng (từ Trăng non này đến Trăng non kế tiếp) kéo dài khoảng $29{,}5\\text{ ngày}$.',
            isTrue: true,
            explanation: 'Đúng: Khoảng ngày thứ $14{,}8$ là Trăng tròn và trọn chu kì khoảng $29{,}5$ ngày.',
          },
          {
            label: 'c',
            text: 'Đơn vị "năm ánh sáng" được các nhà thiên văn học dùng để đo thời gian sống của một ngôi sao.',
            isTrue: false,
            explanation: 'Sai: Năm ánh sáng là đơn vị đo **khoảng cách** (quãng đường ánh sáng truyền trong chân không suốt $1$ năm).',
          },
          {
            label: 'd',
            text: 'Hệ Mặt Trời nằm trên một cánh tay xoắn ốc (nhánh Orion) của Dải Ngân Hà, cách tâm Ngân Hà khoảng $26\\,000\\text{ năm ánh sáng}$.',
            isTrue: true,
            explanation: 'Đúng: Hệ Mặt Trời không nằm ở chính tâm mà ở vùng rìa trên nhánh xoắn ốc Orion.',
          },
        ],
      },
      {
        id: 'cp-vl6-td-3',
        kind: 'short_answer',
        question: 'Hệ Mặt Trời của chúng ta có tất cả bao nhiêu hành tinh quay quanh Mặt Trời?',
        acceptedAnswers: ['8', '8 hành tinh'],
        explanation: 'Hệ Mặt Trời có đúng **$8$ hành tinh**: Sao Thủy, Sao Kim, Trái Đất, Sao Hỏa, Sao Mộc, Sao Thổ, Sao Thiên Vương và Sao Hải Vương.',
      },
      {
        id: 'cp-vl6-td-4',
        kind: 'matching',
        question: 'Ghép mỗi thiên thể với đặc điểm nhận diện chuẩn xác:',
        pairs: [
          { left: 'Sao (Mặt Trời)', right: 'Thiên thể khí nóng tự phát sáng mạnh mẽ' },
          { left: 'Sao Kim', right: 'Hành tinh có nhiệt độ bề mặt trung bình nóng nhất Hệ Mặt Trời' },
          { left: 'Mặt Trăng', right: 'Vệ tinh tự nhiên của Trái Đất, phát sáng nhờ phản xạ ánh sáng Mặt Trời' },
          { left: 'Dải Ngân Hà', right: 'Thiên hà xoắn ốc đường kính $\\approx 100\\,000\\text{ năm ánh sáng}$ chứa Hệ Mặt Trời' },
        ],
        explanation: 'Phân biệt chính xác các cấp cấu trúc vũ trụ từ Trái Đất $\\to$ Hệ Mặt Trời $\\to$ Dải Ngân Hà.',
      },
    ],
    flashcards: [
      { id: 'fc-vl6-td-1', front: 'Chiều tự quay thực của Trái Đất và chiều chuyển động nhìn thấy của Mặt Trời?', back: 'Trái Đất tự quay **Tây $\\to$ Đông**; Mặt Trời mọc **Đông $\\to$ Tây** (chuyển động nhìn thấy).', tag: 'Trái Đất' },
      { id: 'fc-vl6-td-2', front: 'Vì sao ta nhìn thấy các hình dạng khác nhau (các pha) của Mặt Trăng?', back: 'Vì Mặt Trăng quay quanh Trái Đất làm thay đổi góc nhìn của ta đối với nửa Mặt Trăng đang được Mặt Trời chiếu sáng (chu kì $\\approx 29{,}5\\text{ ngày}$).', tag: 'Mặt Trăng' },
      { id: 'fc-vl6-td-3', front: 'Kể tên 8 hành tinh Hệ Mặt Trời theo thứ tự xa dần Mặt Trời?', back: 'Thủy – Kim – Trái Đất – Hỏa (đất đá) – Mộc – Thổ – Thiên Vương – Hải Vương (khí/băng khổng lồ).', tag: 'Hệ Mặt Trời' },
      { id: 'fc-vl6-td-4', front: '"Năm ánh sáng" đo đại lượng vật lí nào?', back: 'Đo **khoảng cách** (quãng đường ánh sáng đi được trong $1$ năm, $\\approx 9{,}46 \\cdot 10^{12}\\text{ km}$).', tag: 'Bẫy thi' },
    ],
    keyTakeaways: [
      'Hiện tượng ngày đêm và Mặt Trời mọc Đông – lặn Tây là hệ quả của việc Trái Đất tự quay từ Tây sang Đông.',
      'Mặt Trăng không tự phát sáng; góc quan sát nửa được chiếu sáng tạo ra chu kì các pha kéo dài $\\approx 29{,}5\\text{ ngày}$.',
      'Hệ Mặt Trời có $8$ hành tinh chia thành $4$ hành tinh đất đá vòng trong và $4$ hành tinh khí/băng vòng ngoài.',
      'Hệ Mặt Trời nằm trên nhánh xoắn ốc Orion của Dải Ngân Hà (đường kính $\\approx 100\\,000\\text{ năm ánh sáng}$).',
    ],
    practiceExamTopic: 'Trái Đất, Mặt Trăng, Hệ Mặt Trời và Ngân Hà',
    relatedLabIds: [
      'vat-li-7-phan-xa-anh-sang-guong-phang',
      'vat-li-10-chuyen-dong-nem-ngang',
    ],
  },

  // =========================================================================
  // LỚP 7 (4 CHUYÊN ĐỀ)
  // =========================================================================
  {
    id: 'cur-vatli-07-toc-do-chuyen-dong-do-thi-st',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 7,
    educationLevel: 'THCS',
    chapter: 'Tốc độ',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Tốc độ chuyển động, Đồ thị quãng đường – thời gian và An toàn giao thông',
    subtitle: 'Tính tốc độ v = s/t, quy đổi m/s ↔ km/h, đọc độ dốc đồ thị s–t và vận dụng quy tắc 3 giây giữ khoảng cách an toàn giao thông',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['tốc độ', 'đồ thị quãng đường thời gian', 'đo tốc độ', 'an toàn giao thông', 'quy tắc 3 giây', 'lớp 7'],
    warmup: {
      hookQuestion: 'Trên cao tốc $100\\text{ km/h}$, tại sao cảnh sát giao thông yêu cầu xe sau giữ khoảng cách tối thiểu tới $70\\text{–}100\\text{ m}$ dù chỉ cần vài giây là xe đi hết quãng đường đó?',
      realWorldContext: 'Khi chạy $108\\text{ km/h}$ ($= 30\\text{ m/s}$), chỉ riêng $1\\text{ giây}$ phản xạ của mắt và chân phanh xe đã lao thêm $30\\text{ m}$ trước khi phanh bắt đầu ăn! Hiểu rõ công thức tốc độ, cách đọc đồ thị $s\\text{–}t$ và quy tắc khoảng cách an toàn giúp bạn làm chủ bài toán chuyển động lẫn an toàn trên đường.',
      quickTakeaway: 'Tốc độ $v = \\frac{s}{t}$ ($1\\text{ m/s} = 3{,}6\\text{ km/h}$); trên đồ thị $s\\text{–}t$, đường càng dốc tốc độ càng lớn, đường nằm ngang ứng với vật đứng yên; áp dụng **Quy tắc 3 giây** để ước lượng khoảng cách an toàn giao thông.',
    },
    sections: [
      {
        id: 'sec-vl7-toc-do-do-luong',
        heading: '1. Khái niệm Tốc độ, Quy đổi đơn vị và Phương pháp đo tốc độ',
        body: '**Tốc độ** là đại lượng cho biết mức độ nhanh hay chậm của chuyển động, xác định bằng quãng đường đi được trong một đơn vị thời gian. Đơn vị hợp pháp trong hệ SI là **mét trên giây ($\\text{m/s}$)**; trong giao thông còn phổ biến **kilômét trên giờ ($\\text{km/h}$)**.\n\n- **Đo trực tiếp**: dùng tốc kế gắn trên xe máy, ô tô.\n- **Đo gián tiếp ($v = s/t$)**: dùng thước đo quãng đường $s$ và đồng hồ bấm giây (hoặc **cổng quang điện** nối đồng hồ hiện số chính xác đến mili-giây); trên đường dùng **thiết bị bắn tốc độ** ghi thời gian xe vượt qua hai vạch mốc cách nhau một khoảng cố định.',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức Tốc độ và Quy đổi thần tốc $\\text{m/s} \\leftrightarrow \\text{km/h}$',
            content: '$$v = \\frac{s}{t} \\implies s = v \\cdot t, \\quad t = \\frac{s}{v}$$ $$1\\text{ m/s} = 3{,}6\\text{ km/h}, \\qquad 1\\text{ km/h} = \\frac{1}{3{,}6}\\text{ m/s}$$',
            copyableFormula: 'v = \\frac{s}{t}, \\quad 1\\text{ m/s} = 3{,}6\\text{ km/h}',
          },
          {
            kind: 'trap',
            title: 'Bẫy chia/nhân ngược hệ số $3{,}6$ và lệch đơn vị phút – giờ',
            content: 'Luôn kiểm tra trực giác: số đo theo $\\text{km/h}$ LUÔN **lớn hơn** số đo theo $\\text{m/s}$ đúng $3{,}6$ lần (ví dụ $10\\text{ m/s} = 36\\text{ km/h}$, $20\\text{ m/s} = 72\\text{ km/h}$). Và nhớ $1\\text{ giờ } 30\\text{ phút} = 1{,}5\\text{ giờ}$, KHÔNG phải $1{,}3\\text{ giờ}$!',
          },
        ],
      },
      {
        id: 'sec-vl7-do-thi-st',
        heading: '2. Lập và Khai thác Đồ thị quãng đường – thời gian ($s\\text{–}t$)',
        body: 'Trên hệ trục tọa độ, trục nằm ngang $Ot$ biểu diễn **thời gian $t$**, trục thẳng đứng $Os$ biểu diễn **quãng đường $s$**. Khi vật chuyển động với tốc độ không đổi từ gốc, đồ thị $s\\text{–}t$ là một **đường thẳng xiên góc đi qua gốc tọa độ**:\n- **Độ dốc (góc nghiêng so với trục $Ot$) càng lớn** $\\implies$ tốc độ chuyển động càng nhanh.\n- **Đoạn thẳng nằm ngang song song trục thời gian $Ot$** $\\implies$ quãng đường không đổi theo thời gian, chứng tỏ **vật đang đứng yên** ($v = 0$).',
        embeddedWidget: {
          kind: 'function_plotter',
          title: 'Khảo sát đồ thị quãng đường – thời gian s(t) = a·x (thay đổi tốc độ a)',
          defaultExpr: 'a*x',
          note: 'Trục hoành x là thời gian t (s), trục tung y là quãng đường s (m). Kéo thanh trượt tham số a để thấy tốc độ càng lớn, đường thẳng đồ thị càng dốc!',
        },
      },
      {
        id: 'sec-vl7-atgt',
        heading: '3. Tốc độ và Khoảng cách an toàn trong Giao thông',
        body: 'Tốc độ càng cao thì quãng đường đi được trong thời gian phản ứng và quãng đường phanh càng dài, làm tăng mạnh nguy cơ và mức độ nghiêm trọng của tai nạn. Khi lưu thông trên đường cao tốc, tài xế áp dụng **Quy tắc "3 giây"** để ước lượng khoảng cách an toàn tối thiểu (quãng đường xe chạy trong $3\\text{ s}$ khi đường khô ráo) và tuân thủ bảng khoảng cách an toàn theo tốc độ:',
        comparisonTable: {
          headers: ['Tốc độ lưu hành $v$', 'Khoảng cách an toàn tối thiểu', 'Lưu ý thực tế'],
          rows: [
            ['$v = 60\\text{ km/h}$', '$35\\text{ m}$', 'Tăng khoảng cách thêm khi trời mưa, sương mù, đường trơn'],
            ['$60 < v \\le 80\\text{ km/h}$', '$55\\text{ m}$', 'Đủ thời gian phản xạ và phanh an toàn'],
            ['$80 < v \\le 100\\text{ km/h}$', '$70\\text{ m}$', 'Không bám đuôi xe tải lớn che khuất tầm nhìn'],
            ['$100 < v \\le 120\\text{ km/h}$', '$100\\text{ m}$', 'Tuân thủ biển báo tốc độ tối đa cho từng làn đường'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo nhẩm nhanh khoảng cách an toàn trên đường khô ráo',
            content: 'Ở tốc độ từ $60$ đến $100\\text{ km/h}$, khoảng cách an toàn tính bằng mét xấp xỉ lấy trị số tốc độ ($\\text{km/h}$) trừ đi $25\\text{–}30$ (hoặc nhân tốc độ $\\text{m/s}$ với $3\\text{ giây}$)!',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl7-td-1',
        level: 'co_ban',
        title: 'Tính tốc độ, quy đổi đơn vị và so sánh chuyển động của hai xe',
        problem: 'Xe máy đi quãng đường $s_1 = 45\\text{ km}$ trong $t_1 = 1\\text{ giờ } 30\\text{ phút}$. Một vận động viên xe đạp đua chạy với tốc độ $v_2 = 10\\text{ m/s}$. Hỏi xe nào chuyển động nhanh hơn?',
        steps: [
          {
            title: 'Bước 1: Đổi thời gian sang giờ và tính tốc độ xe máy $v_1$',
            hint: '$1\\text{ giờ } 30\\text{ phút} = 1{,}5\\text{ h}$.',
            detail: '$v_1 = \\frac{s_1}{t_1} = \\frac{45}{1{,}5} = 30\\text{ km/h}$.',
          },
          {
            title: 'Bước 2: Quy đổi tốc độ xe đạp $v_2$ sang cùng đơn vị $\\text{km/h}$',
            hint: 'Nhân với $3{,}6$.',
            detail: '$v_2 = 10 \\cdot 3{,}6 = 36\\text{ km/h}$.',
          },
          {
            title: 'Bước 3: So sánh hai tốc độ cùng đơn vị',
            hint: 'So sánh $36\\text{ km/h}$ với $30\\text{ km/h}$.',
            detail: 'Vì $36\\text{ km/h} > 30\\text{ km/h}$ nên vận động viên xe đạp đua chuyển động nhanh hơn.',
          },
        ],
        finalAnswer: 'Xe máy chạy $30\\text{ km/h}$, xe đạp đua chạy $36\\text{ km/h}$ $\\implies$ xe đạp đua nhanh hơn.',
      },
      {
        id: 'ex-vl7-td-2',
        level: 'van_dung',
        title: 'Tính tốc độ từ thiết bị bắn tốc độ và áp dụng Quy tắc 3 giây',
        problem: 'Camera bắn tốc độ ghi nhận một ô tô đi qua hai vạch mốc cách nhau $s = 10\\text{ m}$ hết thời gian $\\Delta t = 0{,}4\\text{ s}$. Tính tốc độ ô tô theo $\\text{m/s}$ và $\\text{km/h}$, sau đó tính khoảng cách an toàn theo Quy tắc 3 giây.',
        steps: [
          {
            title: 'Bước 1: Tính tốc độ ô tô theo $\\text{m/s}$',
            hint: 'Dùng $v = \\frac{s}{\\Delta t}$.',
            detail: '$v = \\frac{10}{0{,}4} = 25\\text{ m/s}$.',
          },
          {
            title: 'Bước 2: Đổi sang $\\text{km/h}$',
            hint: 'Nhân $25$ với $3{,}6$.',
            detail: '$v = 25 \\cdot 3{,}6 = 90\\text{ km/h}$.',
          },
          {
            title: 'Bước 3: Tính khoảng cách an toàn theo Quy tắc 3 giây',
            hint: 'Quãng đường xe đi trong $3\\text{ s}$ là $s_{\\text{at}} = v \\cdot 3$.',
            detail: '$s_{\\text{at}} = 25 \\cdot 3 = 75\\text{ m}$ (phù hợp với quy định tối thiểu $70\\text{ m}$ ở dải $80\\text{–}100\\text{ km/h}$).',
          },
        ],
        finalAnswer: '$v = 25\\text{ m/s} = 90\\text{ km/h}$; khoảng cách an toàn theo Quy tắc 3 giây là $75\\text{ m}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl7-td-1',
        kind: 'single_choice',
        question: 'Đơn vị hợp pháp của tốc độ trong hệ đo lường quốc tế SI là:',
        options: ['$\\text{m/s}$', '$\\text{km/h}$', '$\\text{cm/s}$', '$\\text{m/phút}$'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Trong hệ SI, chiều dài đo bằng mét ($\\text{m}$) và thời gian đo bằng giây ($\\text{s}$), nên đơn vị tốc độ chuẩn là $\\text{m/s}$.',
          'Sai: $\\text{km/h}$ là đơn vị thông dụng trong giao thông nhưng không phải đơn vị cơ bản hệ SI.',
          'Sai: $\\text{cm/s}$ là ước số của đơn vị SI.',
          'Sai: Phút không phải đơn vị thời gian chuẩn SI.',
        ],
      },
      {
        id: 'cp-vl7-td-2',
        kind: 'true_false_4',
        question: 'Xét đồ thị quãng đường – thời gian ($s\\text{–}t$) và quy tắc an toàn giao thông. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Trên đồ thị $s\\text{–}t$, đoạn đồ thị nằm ngang song song với trục thời gian biểu diễn vật đang đứng yên.',
            isTrue: true,
            explanation: 'Đúng: Quãng đường $s$ không tăng khi thời gian $t$ trôi đi nghĩa là $v = 0$.',
          },
          {
            label: 'b',
            text: 'So sánh hai đường thẳng đi qua gốc tọa độ trên cùng đồ thị $s\\text{–}t$: đường ít dốc hơn ứng với vật đi nhanh hơn.',
            isTrue: false,
            explanation: 'Sai: Đường **càng dốc** (nghiêng nhiều về trục $Os$) thì cùng một thời gian vật đi được quãng đường lớn hơn $\\implies$ tốc độ **lớn hơn**.',
          },
          {
            label: 'c',
            text: 'Tốc độ $72\\text{ km/h}$ tương đương với $20\\text{ m/s}$.',
            isTrue: true,
            explanation: 'Đúng: $\\frac{72}{3{,}6} = 20\\text{ m/s}$.',
          },
          {
            label: 'd',
            text: 'Quy tắc "3 giây" giúp người lái xe ước lượng khoảng cách an toàn tối thiểu với xe chạy phía trước.',
            isTrue: true,
            explanation: 'Đúng: Đảm bảo đủ thời gian phản xạ và quãng đường phanh tránh va chạm liên hoàn.',
          },
        ],
      },
      {
        id: 'cp-vl7-td-3',
        kind: 'short_answer',
        question: 'Một ô tô chuyển động đều với tốc độ $54\\text{ km/h}$. Tốc độ đó bằng bao nhiêu $\\text{m/s}$?',
        acceptedAnswers: ['15', '15 m/s', '15m/s'],
        unit: 'm/s',
        explanation: 'Chia cho $3{,}6$: $v = \\frac{54}{3{,}6} = 15\\text{ m/s}$.',
      },
      {
        id: 'cp-vl7-td-4',
        kind: 'matching',
        question: 'Ghép mỗi thiết bị / đặc điểm đồ thị với ý nghĩa vật lí đúng:',
        pairs: [
          { left: 'Cổng quang điện + đồng hồ hiện số', right: 'Đo thời gian chuyển động chính xác tới phần nghìn giây' },
          { left: 'Tốc kế trên bảng điều khiển xe', right: 'Cho biết trực tiếp tốc độ tức thời của xe' },
          { left: 'Đồ thị $s\\text{–}t$ nằm ngang', right: 'Vật đang đứng yên nghỉ trên hành trình' },
          { left: 'Đồ thị $s\\text{–}t$ là đường thẳng xiên dốc', right: 'Vật chuyển động với tốc độ không đổi lớn' },
        ],
        explanation: 'Kết hợp công thức, dụng cụ đo và đọc đồ thị giúp giải trọn vẹn mọi dạng bài chương Tốc độ lớp 7.',
      },
    ],
    flashcards: [
      { id: 'fc-vl7-td-1', front: 'Hệ số quy đổi giữa $\\text{m/s}$ và $\\text{km/h}$?', back: '$1\\text{ m/s} = 3{,}6\\text{ km/h}$ (đổi $\\text{m/s} \\to \\text{km/h}$ nhân $3{,}6$; đổi ngược lại chia $3{,}6$).', tag: 'Quy đổi' },
      { id: 'fc-vl7-td-2', front: 'Cách đọc nhanh tốc độ và trạng thái nghỉ trên đồ thị $s\\text{–}t$?', back: 'Đường càng dốc thì tốc độ càng lớn; đường nằm ngang song song trục thời gian thì vật đang đứng yên.', tag: 'Đồ thị' },
      { id: 'fc-vl7-td-3', front: 'Thiết bị bắn tốc độ giao thông hoạt động theo nguyên tắc nào?', back: 'Đo thời gian xe đi qua hai vạch mốc có khoảng cách $s$ đã biết rồi tính tự động $v = s/t$.', tag: 'Đo lường' },
      { id: 'fc-vl7-td-4', front: 'Quy tắc "3 giây" trong an toàn giao thông là gì?', back: 'Giữ khoảng cách tối thiểu với xe trước bằng quãng đường xe mình chạy được trong $3\\text{ giây}$ ($s_{\\text{at}} = 3v$).', tag: 'ATGT' },
    ],
    keyTakeaways: [
      'Tốc độ $v = s/t$ đặc trưng cho độ nhanh chậm của chuyển động; đơn vị chuẩn SI là $\\text{m/s}$ ($1\\text{ m/s} = 3{,}6\\text{ km/h}$).',
      'Đo tốc độ gián tiếp bằng thước + đồng hồ bấm giây/cổng quang điện hoặc đo trực tiếp bằng tốc kế.',
      'Trên đồ thị $s\\text{–}t$, độ dốc tỉ lệ với tốc độ và đoạn nằm ngang biểu diễn vật đứng yên.',
      'Tuân thủ biển báo tốc độ và giữ khoảng cách an toàn theo Quy tắc 3 giây giúp phòng ngừa tai nạn giao thông.',
    ],
    practiceExamTopic: 'Tốc độ chuyển động, Đồ thị s–t và An toàn giao thông',
    relatedLabIds: [
      'vat-li-10-chuyen-dong-nem-ngang',
      'vat-li-10-mat-phang-nghieng-ma-sat',
    ],
  },
  {
    id: 'cur-vatli-07-am-thanh-song-am-phan-xa',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 7,
    educationLevel: 'THCS',
    chapter: 'Âm thanh',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Âm thanh: Sóng âm, Độ cao – Độ to, Phản xạ âm và Chống ô nhiễm tiếng ồn',
    subtitle: 'Hiểu bản chất sóng dọc của âm thanh, tần số (Hz) – biên độ (dB), điều kiện tạo tiếng vang 11,3 m và giải pháp chống ô nhiễm tiếng ồn đô thị',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['sóng âm', 'tần số', 'biên độ', 'độ cao độ to', 'tiếng vang', 'ô nhiễm tiếng ồn', 'lớp 7'],
    warmup: {
      hookQuestion: 'Trong các bộ phim khoa học viễn tưởng, tiếng nổ phi thuyền ngoài vũ trụ nghe vang rền — nhưng ngoài không gian chân không thực tế, phi hành gia có nghe thấy tiếng nổ nào không?',
      realWorldContext: 'Hoàn toàn **IM LẶNG TUYỆT ĐỐI**! Sóng âm là sóng cơ học (nén – giãn vật chất) nên cần chất rắn, lỏng hoặc khí để truyền đi và **KHÔNG thể truyền trong chân không**. Hiểu rõ sóng âm giúp bạn giải thích cả tiếng vang hang động, âm sắc đàn guitar lẫn cách cách âm phòng học.',
      quickTakeaway: 'Mọi nguồn âm đều dao động tạo sóng dọc truyền nhanh nhất trong chất rắn ($v_{\\text{rắn}} > v_{\\text{lỏng}} > v_{\\text{khí}}$, không truyền trong chân không); **tần số $f$ ($\\text{Hz}$)** quyết định độ cao, **biên độ** quyết định độ to ($\\text{dB}$); có **tiếng vang** khi âm phản xạ trễ $\\ge \\frac{1}{15}\\text{ s}$ ($s \\ge 11{,}3\\text{ m}$).',
    },
    sections: [
      {
        id: 'sec-vl7-am-song-am',
        heading: '1. Nguồn âm, Bản chất Sóng âm và Môi trường truyền âm',
        body: '**Dao động** là chuyển động qua lại quanh một vị trí cân bằng. Mọi vật phát ra âm thanh (**nguồn âm**) đều đang dao động (dây đàn rung, mặt trống rung, dây thanh quản rung). Khi dao động, nguồn âm nén – giãn liên tiếp các lớp môi trường xung quanh tạo thành **sóng âm** (sóng dọc lan truyền trong môi trường đàn hồi; các phần tử môi trường chỉ dao động tại chỗ chứ không chạy theo sóng).\n\nÂm truyền được qua **chất rắn, chất lỏng, chất khí** với tốc độ giảm dần **$v_{\\text{rắn}} > v_{\\text{lỏng}} > v_{\\text{khí}}$** (trong không khí $20^\\circ\\text{C}$ khoảng $340\\text{ m/s}$, nước $\\approx 1500\\text{ m/s}$, thép $\\approx 5000\\text{–}6100\\text{ m/s}$) và **KHÔNG truyền qua chân không**.',
        embeddedLabId: 'vat-li-11-song-co-buoc-song-phuong-trinh',
      },
      {
        id: 'sec-vl7-am-cao-to',
        heading: '2. Độ cao (Tần số Hz) và Độ to (Biên độ – Decibel dB)',
        body: 'Hai đặc trưng cơ bản nhất phân biệt mọi âm thanh ta nghe hằng ngày là độ cao và độ to:',
        comparisonTable: {
          headers: ['Đặc trưng của âm', 'Yếu tố dao động quyết định', 'Công thức / Đơn vị đo', 'Ngưỡng sinh lí tai người'],
          rows: [
            ['**Độ cao** (bổng / trầm)', '**Tần số $f$** (số dao động thực hiện trong $1\\text{ s}$)', '$f = \\frac{n}{t}$ (Héc — $\\text{Hz}$)', 'Nghe được: $20\\text{ Hz} \\to 20\\,000\\text{ Hz}$ (Hạ âm $< 20\\text{ Hz}$, Siêu âm $> 20\\,000\\text{ Hz}$)'],
            ['**Độ to** (to / nhỏ)', '**Biên độ $A$** (độ lệch cực đại khỏi vị trí cân bằng)', 'Đềxiben ($\\text{dB}$)', 'Ngưỡng nghe $0\\text{ dB}$; Ô nhiễm $> 70\\text{ dB}$ kéo dài; Ngưỡng đau $\\ge 130\\text{ dB}$'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức Tần số dao động và Khoảng cách tối thiểu tạo Tiếng vang',
            content: '$$f = \\frac{n}{t} \\; (\\text{Hz}), \\qquad s_{\\min} = \\frac{v \\cdot \\Delta t_{\\min}}{2} = \\frac{340 \\cdot \\frac{1}{15}}{2} \\approx 11{,}3\\text{ m}$$',
            copyableFormula: 'f = \\frac{n}{t}, \\quad s = \\frac{v \\cdot t}{2}',
          },
          {
            kind: 'trap',
            title: 'Bẫy nhầm lẫn giữa "đánh mạnh hơn" (Độ to) và "dao động nhanh hơn" (Độ cao)',
            content: 'Gảy dây đàn **mạnh hơn** làm tăng **biên độ $A$ $\\implies$ âm TO hơn** (cùng nốt nhạc). Bấm phím làm dây **ngắn/căng hơn** làm tăng **tần số $f$ $\\implies$ âm CAO (bổng) hơn**!',
          },
        ],
      },
      {
        id: 'sec-vl7-am-phan-xa-on',
        heading: '3. Phản xạ âm, Tiếng vang và Chống ô nhiễm tiếng ồn',
        body: 'Khi gặp vật cản, sóng âm bị hắt dội trở lại gọi là **phản xạ âm**. Ta nghe được **tiếng vang (Echo)** khi âm phản xạ đến tai cách âm trực tiếp tối thiểu $\\frac{1}{15}\\text{ s}$ (trong không khí $v = 340\\text{ m/s}$, khoảng cách từ người đến vách đá tối thiểu $11{,}3\\text{ m}$).\n\n- **Vật phản xạ âm tốt**: bề mặt cứng, phẳng, nhẵn (tường gạch, mặt đá hoa, kính).\n- **Vật phản xạ âm kém (hấp thụ âm tốt)**: bề mặt mềm, xốp, gồ ghề (mút trứng cách âm, rèm nhung, thảm nỉ).\n- **3 nhóm giải pháp chống ô nhiễm tiếng ồn ($> 70\\text{ dB}$ kéo dài)**: (1) Giảm độ to tại nguồn phát (cấm bóp còi, bảo dưỡng máy), (2) Ngăn chặn đường truyền âm (tường chắn âm, cửa kính hai lớp), (3) Phân tán âm trên đường truyền (trồng dải cây xanh, ốp vật liệu tiêu âm).',
        callouts: [
          {
            kind: 'tip',
            title: 'Bí quyết giải bài tập siêu âm đo độ sâu đáy biển / khoảng cách vách núi',
            content: 'Sóng âm phải đi **2 lượt** (từ nguồn tới vật cản rồi dội ngược trở lại), nên khoảng cách $s$ luôn bằng **một nửa** tổng quãng đường truyền âm: $s = \\frac{v \\cdot t}{2}$! Rất nhiều học sinh quên chia $2$!',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép vật liệu và hiện tượng với tính chất âm học chuẩn xác',
          pairs: [
            { left: 'Tường bê tông nhẵn, tấm kính phẳng', right: 'Phản xạ âm tốt, hấp thụ âm kém' },
            { left: 'Tấm mút xốp gồ ghề, rèm vải nhung dày', right: 'Hấp thụ âm tốt, dùng chống vang phòng thu' },
            { left: 'Trồng hàng cây xanh dày ven quốc lộ', right: 'Phân tán sóng âm trên đường truyền giảm tiếng ồn' },
            { left: 'Âm tần số $40\\,000\\text{ Hz}$ của dơi, máy siêu âm', right: 'Siêu âm ($> 20\\,000\\text{ Hz}$), tai người không nghe thấy' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl7-am-1',
        level: 'co_ban',
        title: 'Tính tần số dao động và phân loại âm phát ra',
        problem: 'Một lá thép thực hiện $1200$ dao động toàn phần trong thời gian $4\\text{ giây}$. Tính tần số dao động của lá thép và cho biết tai người có nghe thấy âm này không.',
        steps: [
          {
            title: 'Bước 1: Áp dụng công thức tính tần số $f = n/t$',
            hint: 'Chia số dao động $n = 1200$ cho thời gian $t = 4\\text{ s}$.',
            detail: '$f = \\frac{1200}{4} = 300\\text{ Hz}$.',
          },
          {
            title: 'Bước 2: So sánh với dải nghe của tai người ($20\\text{ Hz} \\to 20\\,000\\text{ Hz}$)',
            hint: 'Kiểm tra $20 \\le 300 \\le 20\\,000$.',
            detail: 'Vì $300\\text{ Hz}$ nằm trọn trong khoảng nghe được nên tai người nghe rõ âm này.',
          },
          {
            title: 'Bước 3: So sánh độ cao với nốt La chuẩn ($440\\text{ Hz}$)',
            hint: 'Tần số nhỏ hơn thì âm trầm hơn.',
            detail: 'Vì $300\\text{ Hz} < 440\\text{ Hz}$ nên âm lá thép trầm hơn nốt La chuẩn.',
          },
        ],
        finalAnswer: '$f = 300\\text{ Hz}$; tai người nghe thấy được (trầm hơn nốt La $440\\text{ Hz}$).',
      },
      {
        id: 'ex-vl7-am-2',
        level: 'van_dung',
        title: 'Dùng tiếng vang xác định khoảng cách tới vách núi',
        problem: 'Một học sinh đứng trước vách núi đá dựng đứng và hét to. Sau $1{,}2\\text{ s}$ kể từ lúc hét, bạn nghe thấy tiếng vang dội lại. Biết tốc độ truyền âm trong không khí là $v = 340\\text{ m/s}$. Tính khoảng cách từ học sinh tới vách núi.',
        steps: [
          {
            title: 'Bước 1: Xác định quãng đường sóng âm đã đi được',
            hint: 'Sóng âm đi từ người đến vách núi rồi dội ngược trở lại nên tổng quãng đường là $2s$.',
            detail: '$2s = v \\cdot t = 340 \\cdot 1{,}2 = 408\\text{ m}$.',
          },
          {
            title: 'Bước 2: Chia đôi để tìm khoảng cách $s$ tới vách núi',
            hint: '$s = \\frac{v \\cdot t}{2}$.',
            detail: '$s = \\frac{408}{2} = 204\\text{ m}$.',
          },
          {
            title: 'Bước 3: Kiểm chứng điều kiện có tiếng vang',
            hint: 'So sánh $t = 1{,}2\\text{ s}$ với $\\frac{1}{15}\\text{ s} \\approx 0{,}067\\text{ s}$.',
            detail: 'Vì $1{,}2\\text{ s} \\gg 0{,}067\\text{ s}$ (và $204\\text{ m} > 11{,}3\\text{ m}$) nên tai nghe tiếng vang rất rõ rệt.',
          },
        ],
        finalAnswer: 'Khoảng cách từ học sinh đến vách núi là $204\\text{ m}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl7-am-1',
        kind: 'single_choice',
        question: 'So sánh tốc độ truyền âm trong 3 môi trường vật chất theo thứ tự GIẢM DẦN đúng nhất:',
        options: [
          'Chất khí $>$ Chất lỏng $>$ Chất rắn',
          'Chất rắn $>$ Chất lỏng $>$ Chất khí',
          'Chất lỏng $>$ Chất rắn $>$ Chất khí',
          'Chất rắn $=$ Chất lỏng $=$ Chất khí',
        ],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Đây là thứ tự ngược hoàn toàn.',
          'Chính xác! Mật độ và liên kết phân tử trong chất rắn chặt nhất nên truyền dao động nhanh nhất, rồi tới chất lỏng và chậm nhất ở chất khí.',
          'Sai: Âm truyền trong thép ($>5000\\text{ m/s}$) nhanh hơn nhiều trong nước ($\\approx 1500\\text{ m/s}$).',
          'Sai: Tốc độ truyền âm phụ thuộc mạnh vào bản chất môi trường.',
        ],
      },
      {
        id: 'cp-vl7-am-2',
        kind: 'true_false_4',
        question: 'Xét các đặc trưng của sóng âm và hiện tượng phản xạ âm. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Khi sóng âm truyền đi trong không khí, các phân tử khí chỉ dao động qua lại tại chỗ quanh vị trí cân bằng chứ không chạy đi cùng sóng.',
            isTrue: true,
            explanation: 'Đúng: Sóng truyền pha dao động và năng lượng, không kéo vật chất môi trường đi xa.',
          },
          {
            label: 'b',
            text: 'Biên độ dao động của nguồn âm càng lớn thì âm phát ra càng cao (càng bổng).',
            isTrue: false,
            explanation: 'Sai: Biên độ lớn quyết định âm **TO** hơn; độ cao (bổng/trầm) do **tần số $f$** quyết định.',
          },
          {
            label: 'c',
            text: 'Sóng âm không thể truyền qua môi trường chân không vì không có các hạt vật chất dao động.',
            isTrue: true,
            explanation: 'Đúng: Thí nghiệm chuông điện đặt trong bình hút chân không chứng minh điều này.',
          },
          {
            label: 'd',
            text: 'Phòng thu âm và rạp chiếu phim thường ốp mút xốp, rèm nhung để hấp thụ âm, hạn chế tiếng vang gây nhiễu.',
            isTrue: true,
            explanation: 'Đúng: Bề mặt mềm, xốp, gồ ghề phản xạ âm kém và hấp thụ âm tốt.',
          },
        ],
      },
      {
        id: 'cp-vl7-am-3',
        kind: 'short_answer',
        question: 'Một tàu khảo sát phát siêu âm thẳng đứng xuống đáy biển ($v_{\\text{nước}} = 1500\\text{ m/s}$) và thu được tín hiệu phản xạ sau $2\\text{ s}$. Tính độ sâu của đáy biển tại vị trí đó (đơn vị m).',
        acceptedAnswers: ['1500', '1500 m', '1500m'],
        unit: 'm',
        explanation: 'Độ sâu đáy biển $h = \\frac{v \\cdot t}{2} = \\frac{1500 \\cdot 2}{2} = 1500\\text{ m}$.',
      },
      {
        id: 'cp-vl7-am-4',
        kind: 'matching',
        question: 'Ghép mỗi đại lượng / ngưỡng âm học với đơn vị hoặc giá trị chuẩn:',
        pairs: [
          { left: 'Tần số dao động $f$', right: 'Đơn vị Héc ($\\text{Hz}$), quyết định độ cao' },
          { left: 'Mức độ to của âm', right: 'Đơn vị Đềxiben ($\\text{dB}$), tăng theo biên độ' },
          { left: 'Dải tần tai người nghe thấy', right: 'Từ $20\\text{ Hz}$ đến $20\\,000\\text{ Hz}$' },
          { left: 'Khoảng cách tối thiểu nghe tiếng vang trong không khí', right: '$s \\ge 11{,}3\\text{ m}$ (ứng với $\\Delta t \\ge \\frac{1}{15}\\text{ s}$)' },
        ],
        explanation: 'Nắm trọn 4 mốc định lượng này giúp xử lí nhanh cả câu lí thuyết lẫn bài tập tính toán âm học.',
      },
    ],
    flashcards: [
      { id: 'fc-vl7-am-1', front: 'Phân biệt vai trò của Tần số $f$ và Biên độ $A$ đối với âm thanh?', back: '**Tần số $f$ ($\\text{Hz}$)** quyết định **độ cao** (bổng/trầm); **Biên độ $A$** quyết định **độ to** ($\\text{dB}$).', tag: 'Cốt lõi' },
      { id: 'fc-vl7-am-2', front: 'Định nghĩa Hạ âm và Siêu âm?', back: 'Hạ âm có $f < 20\\text{ Hz}$; Siêu âm có $f > 20\\,000\\text{ Hz}$ (tai người không nghe được).', tag: 'Tần số' },
      { id: 'fc-vl7-am-3', front: 'Điều kiện để tai người nghe thấy tiếng vang phân biệt?', back: 'Âm phản xạ đến tai sau âm trực tiếp tối thiểu $\\frac{1}{15}\\text{ s}$ (trong không khí $s \\ge 11{,}3\\text{ m}$).', tag: 'Phản xạ' },
      { id: 'fc-vl7-am-4', front: '3 nhóm giải pháp chống ô nhiễm tiếng ồn?', back: '1) Hạn chế nguồn phát, 2) Ngăn chặn đường truyền (tường/kính cách âm), 3) Phân tán âm (trồng cây xanh, ốp vật liệu xốp).', tag: 'Ứng dụng' },
    ],
    keyTakeaways: [
      'Sóng âm là sóng dọc cơ học truyền trong rắn, lỏng, khí ($v_{\\text{rắn}} > v_{\\text{lỏng}} > v_{\\text{khí}}$) và không truyền qua chân không.',
      'Tần số $f = n/t$ ($\\text{Hz}$) quyết định độ cao; biên độ dao động quyết định độ to ($\\text{dB}$).',
      'Tiếng vang xuất hiện khi âm phản xạ trễ $\\ge \\frac{1}{15}\\text{ s}$; luôn nhớ chia $2$ khi tính khoảng cách $s = vt/2$.',
      'Vật cứng nhẵn phản xạ âm tốt; vật mềm xốp gồ ghề hấp thụ âm tốt và được dùng chống ồn, chống vang.',
    ],
    practiceExamTopic: 'Sóng âm, Độ cao – Độ to, Phản xạ âm và Chống ô nhiễm tiếng ồn',
    relatedLabIds: [
      'vat-li-11-song-co-buoc-song-phuong-trinh',
      'vat-li-11-song-dung-tren-day-hoa-am',
    ],
  },
  {
    id: 'cur-vatli-07-anh-sang-guong-phang',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 7,
    educationLevel: 'THCS',
    chapter: 'Ánh sáng',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Ánh sáng, Định luật phản xạ ánh sáng và Ảnh của vật qua gương phẳng',
    subtitle: 'Hiểu bản chất năng lượng ánh sáng, chùm sáng – vùng tối, định luật phản xạ i′ = i, phản xạ gương vs khuếch tán và quy tắc dựng ảnh đối xứng qua gương phẳng',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['ánh sáng', 'tia sáng', 'vùng tối', 'định luật phản xạ', 'gương phẳng', 'lớp 7'],
    warmup: {
      hookQuestion: 'Tại sao soi mình trước gương phẳng hay mặt hồ phẳng lặng ta thấy rõ khuôn mặt, còn nhìn vào tờ giấy trắng rất sáng lại không thấy bóng mình dù cả hai đều hắt ánh sáng trở lại?',
      realWorldContext: 'Cả hai đều xảy ra hiện tượng phản xạ ánh sáng, nhưng gương nhẵn bóng tạo **phản xạ gương** giữ nguyên chùm tia có trật tự để tạo ảnh rõ nét, còn tờ giấy nhìn dưới kính hiển vi lại gồ ghề tạo **phản xạ khuếch tán** hắt tia sáng đi mọi hướng!',
      quickTakeaway: 'Ánh sáng là một dạng năng lượng truyền thẳng trong môi trường trong suốt đồng tính; khi gặp mặt phản xạ luôn tuân theo **Định luật phản xạ ($i\' = i$)**; ảnh qua gương phẳng là **ảnh ảo, lớn bằng vật và đối xứng với vật qua gương**.',
    },
    sections: [
      {
        id: 'sec-vl7-as-truyen-thang',
        heading: '1. Năng lượng ánh sáng, Chùm sáng và Vùng tối – Vùng nửa tối',
        body: 'Ánh sáng là một dạng năng lượng (quang năng) có thể chuyển hóa thành điện năng (pin Mặt Trời) hoặc nhiệt năng (làm nóng không khí, phơi đồ). Trong môi trường trong suốt và đồng tính, ánh sáng **truyền theo đường thẳng**; đường truyền biểu diễn bằng **tia sáng** (đoạn thẳng có mũi tên).\n\n- **3 loại chùm sáng**: Song song (các tia không giao nhau), Hội tụ (giao nhau tại một điểm), Phân kì (loe rộng ra).\n- **Vùng tối (Bóng tối)**: phía sau vật cản, hoàn toàn không nhận được ánh sáng.\n- **Vùng nửa tối**: chỉ nhận được một phần ánh sáng — xuất hiện khi **nguồn sáng có kích thước lớn** (giải thích hiện tượng nhật thực toàn phần và một phần).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Quy ước chuẩn 5 yếu tố trong hiện tượng phản xạ ánh sáng',
            content: 'Điểm tới $I$ (nơi tia tới chạm gương), tia tới $SI$, **pháp tuyến $IN$** (đường thẳng **vuông góc** với mặt gương tại $I$), tia phản xạ $IR$; **góc tới $i = \\widehat{SIN}$** và **góc phản xạ $i\' = \\widehat{NIR}$**.',
          },
        ],
      },
      {
        id: 'sec-vl7-as-dinh-luat-phan-xa',
        heading: '2. Định luật phản xạ ánh sáng và Phân biệt Phản xạ gương – Khuếch tán',
        body: '**Định luật phản xạ ánh sáng**: (1) Tia phản xạ nằm trong mặt phẳng chứa tia tới và pháp tuyến của gương tại điểm tới; (2) **Góc phản xạ bằng góc tới**: $i\' = i$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Định luật phản xạ ánh sáng và Hệ thức góc tạo bởi tia tới với mặt gương',
            content: '$$i\' = i, \\qquad i + \\alpha_{\\text{mặt gương}} = 90^\\circ, \\qquad \\widehat{SIR} = i + i\' = 2i$$',
            copyableFormula: 'i\' = i, \\quad i = 90^\\circ - \\alpha',
          },
          {
            kind: 'trap',
            title: 'Bẫy kinh điển nhất Chương Ánh sáng: Nhầm góc với mặt gương là góc tới $i$!',
            content: 'Đề bài thường cho *"tia tới hợp với **mặt gương** góc $30^\\circ$"* — đó KHÔNG phải góc tới $i$! Vì pháp tuyến vuông góc mặt gương nên góc tới $i = 90^\\circ - 30^\\circ = 60^\\circ \\implies$ góc phản xạ $i\' = 60^\\circ$!',
          },
        ],
        embeddedLabId: 'vat-li-7-phan-xa-anh-sang-guong-phang',
      },
      {
        id: 'sec-vl7-as-guong-phang',
        heading: '3. Tính chất và Cách dựng ảnh của vật qua Gương phẳng',
        body: 'Ảnh của một vật tạo bởi gương phẳng luôn có $3$ tính chất vàng:\n1. Là **ảnh ảo** (không hứng được trên màn chắn, tạo bởi giao điểm đường kéo dài nét đứt của chùm tia phản xạ).\n2. Có **độ lớn bằng độ lớn của vật**.\n3. **Đối xứng với vật qua mặt phẳng gương** (khoảng cách từ một điểm trên vật đến gương bằng đúng khoảng cách từ ảnh của nó đến gương).',
        comparisonTable: {
          headers: ['Tiêu chí', 'Phản xạ gương (Phản xạ định hướng)', 'Phản xạ khuếch tán (Tán xạ)'],
          rows: [
            ['Bề mặt phản xạ', 'Nhẵn bóng (gương, mặt nước phẳng lặng)', 'Gồ ghề (tờ giấy, mặt tường, mặt nước gợn sóng)'],
            ['Đường đi chùm phản xạ', 'Chùm song song $\\to$ phản xạ song song cùng hướng', 'Chùm song song $\\to$ hắt ra theo mọi hướng khác nhau'],
            ['Khả năng tạo ảnh', 'Tạo ảnh rõ nét của vật', 'Không tạo ảnh (nhưng giúp mắt nhìn thấy vật từ mọi góc)'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Hai bước dựng nhanh ảnh đoạn thẳng $AB$ qua gương phẳng',
            content: 'Chỉ cần hạ đường vuông góc từ hai đầu mút $A, B$ xuống gương rồi lấy hai điểm đối xứng $A\', B\'$ bằng đúng khoảng cách sang phía sau gương, sau đó nối **$A\'B\'$ bằng nét đứt** (vì là ảnh ảo)!',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl7-as-1',
        level: 'co_ban',
        title: 'Tính góc tới, góc phản xạ và góc hợp bởi tia tới với tia phản xạ',
        problem: 'Chiếu một tia sáng $SI$ lên mặt gương phẳng sao cho tia tới hợp với mặt gương một góc $\\alpha = 30^\\circ$. Tính góc tới $i$, góc phản xạ $i\'$ và góc $\\widehat{SIR}$ hợp bởi tia tới và tia phản xạ.',
        steps: [
          {
            title: 'Bước 1: Tính góc tới $i$ (góc giữa tia tới và pháp tuyến)',
            hint: 'Pháp tuyến $IN$ vuông góc với mặt gương nên $i + \\alpha = 90^\\circ$.',
            detail: '$i = 90^\\circ - 30^\\circ = 60^\\circ$.',
          },
          {
            title: 'Bước 2: Áp dụng Định luật phản xạ ánh sáng tìm $i\'$',
            hint: 'Góc phản xạ luôn bằng góc tới.',
            detail: '$i\' = i = 60^\\circ$.',
          },
          {
            title: 'Bước 3: Tính góc hợp bởi tia tới và tia phản xạ',
            hint: '$\\widehat{SIR} = i + i\'$.',
            detail: '$\\widehat{SIR} = 60^\\circ + 60^\\circ = 120^\\circ$.',
          },
        ],
        finalAnswer: '$i = 60^\\circ$, $i\' = 60^\\circ$ và $\\widehat{SIR} = 120^\\circ$.',
      },
      {
        id: 'ex-vl7-as-2',
        level: 'van_dung',
        title: 'Khoảng cách giữa người và ảnh trong gương phẳng khi di chuyển',
        problem: 'Một học sinh cao $1{,}6\\text{ m}$ đứng trước một gương phẳng lớn, cách gương $2{,}5\\text{ m}$. Hỏi ảnh của bạn cao bao nhiêu, cách bạn bao xa? Nếu bạn tiến lại gần gương thêm $0{,}8\\text{ m}$ thì khoảng cách giữa bạn và ảnh lúc này là bao nhiêu?',
        steps: [
          {
            title: 'Bước 1: Xác định chiều cao và khoảng cách ban đầu',
            hint: 'Ảnh cao bằng vật và đối xứng qua gương nên khoảng cách người – ảnh bằng $2d$.',
            detail: 'Chiều cao ảnh bằng $1{,}6\\text{ m}$. Khoảng cách từ ảnh tới gương là $2{,}5\\text{ m}$ $\\implies$ khoảng cách từ bạn đến ảnh là $2 \\cdot 2{,}5 = 5{,}0\\text{ m}$.',
          },
          {
            title: 'Bước 2: Tính khoảng cách mới từ bạn tới gương sau khi tiến lại gần',
            hint: 'Trừ đi $0{,}8\\text{ m}$.',
            detail: '$d\' = 2{,}5 - 0{,}8 = 1{,}7\\text{ m}$.',
          },
          {
            title: 'Bước 3: Tính khoảng cách mới giữa bạn và ảnh',
            hint: 'Khi người tiến gần gương $0{,}8\\text{ m}$, ảnh cũng tiến lại gần gương $0{,}8\\text{ m}$!',
            detail: 'Khoảng cách mới là $2d\' = 2 \\cdot 1{,}7 = 3{,}4\\text{ m}$ (giảm $1{,}6\\text{ m}$).',
          },
        ],
        finalAnswer: 'Ảnh cao $1{,}6\\text{ m}$, ban đầu cách bạn $5{,}0\\text{ m}$; sau khi tiến lại gần $0{,}8\\text{ m}$ thì cách bạn $3{,}4\\text{ m}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl7-as-1',
        kind: 'single_choice',
        question: 'Chiếu một tia sáng tới gương phẳng sao cho góc hợp bởi tia tới và mặt gương bằng $30^\\circ$. Góc phản xạ $i\'$ có giá trị bằng:',
        options: ['$30^\\circ$', '$45^\\circ$', '$60^\\circ$', '$120^\\circ$'],
        answerIndex: 2,
        optionExplanations: [
          'Sai: $30^\\circ$ là góc hợp với mặt gương, không phải góc với pháp tuyến.',
          'Sai: Không phải phép chia đôi $90^\\circ$.',
          'Chính xác! Góc tới $i = 90^\\circ - 30^\\circ = 60^\\circ \\implies$ góc phản xạ $i\' = i = 60^\\circ$.',
          'Sai: $120^\\circ$ là góc hợp bởi tia tới và tia phản xạ ($i + i\'$).',
        ],
      },
      {
        id: 'cp-vl7-as-2',
        kind: 'true_false_4',
        question: 'Xét tính chất đường truyền ánh sáng và ảnh qua gương phẳng. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Ảnh của một vật tạo bởi gương phẳng là ảnh ảo, không hứng được trên màn chắn.',
            isTrue: true,
            explanation: 'Đúng: Ảnh ảo nằm phía sau gương, vẽ bằng nét đứt.',
          },
          {
            label: 'b',
            text: 'Khi tiến lại gần gương phẳng, kích thước ảnh của ta trong gương trở nên lớn hơn nhiều so với chiều cao thật của ta.',
            isTrue: false,
            explanation: 'Sai: Độ lớn ảnh qua gương phẳng **luôn luôn bằng độ lớn thật của vật** bất kể khoảng cách (ta thấy to hơn chỉ do góc nhìn gần lớn hơn).',
          },
          {
            label: 'c',
            text: 'Vùng nửa tối phía sau vật cản xuất hiện khi nguồn sáng có kích thước lớn.',
            isTrue: true,
            explanation: 'Đúng: Vùng nửa tối chỉ nhận được ánh sáng từ một phần của nguồn sáng lớn.',
          },
          {
            label: 'd',
            text: 'Khi chiếu tia sáng vuông góc với mặt gương phẳng ($i = 0^\\circ$), tia phản xạ sẽ bật ngược lại trùng đúng đường tia tới.',
            isTrue: true,
            explanation: 'Đúng: Vì $i\' = i = 0^\\circ$ nên tia phản xạ đi ngược lại dọc theo pháp tuyến.',
          },
        ],
      },
      {
        id: 'cp-vl7-as-3',
        kind: 'short_answer',
        question: 'Một vật đặt cách gương phẳng $40\\text{ cm}$. Khoảng cách từ vật đến ảnh ảo của nó qua gương bằng bao nhiêu $\\text{cm}$?',
        acceptedAnswers: ['80', '80 cm', '80cm'],
        unit: 'cm',
        explanation: 'Vì ảnh đối xứng với vật qua gương nên khoảng cách vật – ảnh là $40 + 40 = 80\\text{ cm}$.',
      },
      {
        id: 'cp-vl7-as-4',
        kind: 'matching',
        question: 'Ghép mỗi khái niệm quang học lớp 7 với mô tả đúng:',
        pairs: [
          { left: 'Chùm sáng hội tụ', right: 'Các tia sáng giao nhau tại một điểm trên đường truyền' },
          { left: 'Pháp tuyến $IN$', right: 'Đường thẳng vuông góc với mặt gương tại điểm tới $I$' },
          { left: 'Phản xạ khuếch tán', right: 'Xảy ra trên mặt giấy/tường gồ ghề, hắt tia sáng mọi hướng' },
          { left: 'Ảnh qua gương phẳng', right: 'Ảnh ảo, cao bằng vật và đối xứng qua mặt gương' },
        ],
        explanation: 'Hệ thống 4 khái niệm cốt lõi này là nền tảng để học tiếp Khúc xạ và Thấu kính ở lớp 9.',
      },
    ],
    flashcards: [
      { id: 'fc-vl7-as-1', front: 'Định nghĩa góc tới $i$ và góc phản xạ $i\'$?', back: 'Góc tới $i$ là góc giữa tia tới và **pháp tuyến**; góc phản xạ $i\'$ là góc giữa tia phản xạ và **pháp tuyến** ($i\' = i$).', tag: 'Bẫy thi' },
      { id: 'fc-vl7-as-2', front: '3 tính chất của ảnh tạo bởi gương phẳng?', back: '1) Ảnh ảo (không hứng trên màn), 2) Độ lớn bằng vật, 3) Đối xứng với vật qua mặt gương.', tag: 'Gương phẳng' },
      { id: 'fc-vl7-as-3', front: 'Phân biệt phản xạ gương và phản xạ khuếch tán?', back: 'Phản xạ gương (mặt nhẵn) tạo ảnh rõ nét; phản xạ khuếch tán (mặt gồ ghề) không tạo ảnh nhưng giúp nhìn thấy vật từ nhiều hướng.', tag: 'Phản xạ' },
      { id: 'fc-vl7-as-4', front: 'Khi nào xuất hiện vùng nửa tối phía sau vật cản?', back: 'Khi chiếu bằng **nguồn sáng rộng (kích thước lớn)** — vùng nửa tối nhận được ánh sáng từ một phần nguồn.', tag: 'Vùng tối' },
    ],
    keyTakeaways: [
      'Ánh sáng truyền thẳng trong môi trường trong suốt đồng tính và mang năng lượng (quang năng).',
      'Định luật phản xạ: tia phản xạ đồng phẳng với tia tới, pháp tuyến và góc phản xạ bằng góc tới ($i\' = i$).',
      'Luôn tính góc tới theo pháp tuyến ($i = 90^\\circ - \\alpha_{\\text{gương}}$), tuyệt đối không nhầm với góc hợp mặt gương.',
      'Ảnh qua gương phẳng luôn là ảnh ảo, kích thước bằng vật và đối xứng qua mặt phẳng gương.',
    ],
    practiceExamTopic: 'Ánh sáng, Định luật phản xạ và Ảnh qua gương phẳng',
    relatedLabIds: [
      'vat-li-7-phan-xa-anh-sang-guong-phang',
      'vat-li-9-khuc-xa-anh-sang-snell',
    ],
  },
  {
    id: 'cur-vatli-07-tu-truong-nam-cham-dien',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 7,
    educationLevel: 'THCS',
    chapter: 'Từ trường',
    chapterOrder: 4,
    lessonOrder: 1,
    title: 'Từ trường, Đường sức từ, La bàn và Nam châm điện',
    subtitle: 'Khám phá tương tác hai cực nam châm, quy ước chiều đường sức từ "Ra Bắc – Vào Nam", từ trường Trái Đất và cách tăng lực từ của nam châm điện',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['nam châm', 'từ trường', 'đường sức từ', 'la bàn', 'nam châm điện', 'lớp 7'],
    warmup: {
      hookQuestion: 'Cần cẩu ở bãi phế liệu có thể nhấc bổng cả tấn sắt thép rồi thả rơi nhẹ nhàng chỉ bằng một nút bấm — làm sao một thanh nam châm lại "bật" và "tắt" được lực hút theo ý muốn?',
      realWorldContext: 'Đó là **nam châm điện**! Khác với nam châm vĩnh cửu luôn hút sắt mãi mãi, nam châm điện gồm cuộn dây đồng quấn quanh lõi sắt non chỉ có từ tính khi có dòng điện chạy qua, cho phép ta điều chỉnh lực hút cực mạnh và ngắt thả hàng chỉ trong chớp mắt.',
      quickTakeaway: 'Các cực cùng tên đẩy nhau, khác tên hút nhau; đường sức từ ngoài nam châm đi **Ra cực Bắc ($N$) – Vào cực Nam ($S$)**; lực từ của nam châm điện tăng khi tăng **cường độ dòng điện $I$**, tăng **số vòng dây $N$** và có **lõi sắt non**.',
    },
    sections: [
      {
        id: 'sec-vl7-tu-nam-cham',
        heading: '1. Nam châm vĩnh cửu, Tương tác từ và Từ trường Trái Đất',
        body: 'Nam châm có khả năng hút các **vật liệu từ** (sắt, thép, nickel, cobalt — KHÔNG hút đồng, nhôm, nhựa). Mọi nam châm luôn có $2$ cực không thể tách rời: **cực Bắc ($N$, thường sơn đỏ)** và **cực Nam ($S$, thường sơn xanh)**; lực hút mạnh nhất ở hai đầu cực và yếu nhất ở chính giữa.\n\n- **Quy tắc tương tác**: Hai cực **cùng tên đẩy nhau** ($N\\text{–}N$, $S\\text{–}S$), hai cực **khác tên hút nhau** ($N\\text{–}S$).\n- **La bàn & Trái Đất**: Trái Đất giống như một thanh nam châm khổng lồ có từ trường mạnh nhất ở hai vùng cực; kim la bàn là nam châm nhỏ quay tự do luôn tự định hướng Bắc – Nam địa lí (đầu cực Bắc $N$ của kim chỉ về hướng Bắc địa lí).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Bí quyết nhớ quy ước chiều Đường sức từ: "Ra Bắc – Vào Nam"',
            content: 'Từ trường tồn tại quanh **nam châm, Trái Đất và dây dẫn có dòng điện**, nhận biết nhờ kim nam châm thử bị lệch. Bên ngoài thanh nam châm, đường sức từ luôn có chiều **đi ra từ cực Bắc ($N$) và đi vào cực Nam ($S$)**; nơi từ trường mạnh đường sức vẽ **dày**, nơi yếu vẽ **thưa**.',
          },
          {
            kind: 'trap',
            title: 'Bẫy tưởng rằng nam châm hút được mọi kim loại!',
            content: 'Nam châm chỉ hút mạnh các vật liệu sắt từ (**sắt, thép, nickel, cobalt**). Nhôm, đồng, vàng, bạc đều là kim loại nhưng **KHÔNG** bị nam châm hút!',
          },
        ],
      },
      {
        id: 'sec-vl7-tu-nam-cham-dien',
        heading: '2. Cấu tạo và 3 yếu tố quyết định độ mạnh của Nam châm điện',
        body: '**Nam châm điện** gồm một ống dây dẫn bằng đồng có vỏ bọc cách điện quấn nhiều vòng quanh một **lõi sắt non**. Khi đóng công tắc có dòng điện chạy qua, lõi sắt non bị nhiễm từ trở thành nam châm mạnh; khi ngắt dòng điện, lõi sắt non mất từ tính gần như ngay lập tức (nếu dùng lõi thép, thép sẽ giữ từ tính lâu trở thành nam châm vĩnh cửu!).',
        comparisonTable: {
          headers: ['Tiêu chí so sánh', 'Nam châm vĩnh cửu', 'Nam châm điện (Cuộn dây + Lõi sắt non)'],
          rows: [
            ['Tồn tại từ tính', 'Luôn tồn tại lâu dài', 'Chỉ tồn tại khi có dòng điện chạy qua cuộn dây'],
            ['Điều chỉnh độ mạnh', 'Cố định, khó thay đổi', 'Dễ tăng mạnh bằng cách tăng $I$, tăng số vòng $N$ và dùng lõi sắt non'],
            ['Đảo chiều cực từ $N/S$', 'Cố định, không thể đảo', 'Đảo cực ngay lập tức chỉ bằng cách đảo chiều dòng điện'],
            ['Ứng dụng tiêu biểu', 'La bàn, loa nhỏ, nút hít tủ lạnh', 'Cần cẩu sắt thép, chuông điện, rơ le, tàu đệm từ Maglev'],
          ],
        },
        embeddedLabId: 'vat-li-12-tu-truong-ong-day-solenoid',
      },
      {
        id: 'sec-vl7-tu-ung-dung',
        heading: '3. Nhận biết Từ trường và Ứng dụng điều khiển tự động',
        body: 'Để phát hiện một vùng không gian có từ trường hay không (ví dụ gần dây cáp điện đang có dòng chạy qua), ta đặt một **kim nam châm thử**: nếu kim bị lệch khỏi hướng Bắc – Nam tự nhiên thì nơi đó có từ trường. Nhờ khả năng bật–tắt từ tính tức thì, nam châm điện là trái tim của **rơ le điện từ**, **chuông điện** và **động cơ điện** trong đời sống hiện đại.',
        callouts: [
          {
            kind: 'tip',
            title: '3 cách tăng lực hút của nam châm điện trong phòng thí nghiệm',
            content: '1) **Tăng cường độ dòng điện $I$** (mắc thêm pin nối tiếp), 2) **Tăng số vòng dây quấn $N$**, 3) **Luồn thêm lõi sắt non** vào lòng ống dây.',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép thao tác thực nghiệm với kết quả vật lí tương ứng',
          pairs: [
            { left: 'Đưa hai cực Bắc ($N$) lại gần nhau', right: 'Hai thanh nam châm đẩy nhau ra xa' },
            { left: 'Rút lõi sắt non ra khỏi ống dây có dòng điện', right: 'Lực từ của nam châm điện giảm yếu đi rõ rệt' },
            { left: 'Đảo hai đầu nối cực pin vào nam châm điện', right: 'Hai cực Bắc – Nam của nam châm điện hoán đổi cho nhau' },
            { left: 'Đưa thanh sắt lại gần đầu cực thanh nam châm', right: 'Thanh sắt bị hút mạnh nhất tại vùng đầu cực' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl7-tu-1',
        level: 'co_ban',
        title: 'Xác định cực của thanh nam châm bị mất sơn bằng la bàn',
        problem: 'Một thanh nam châm thẳng bị bong hết màu sơn hai đầu cực $A$ và $B$. Khi đưa đầu $A$ lại gần cực Bắc ($N$) của kim la bàn, thấy cực Bắc của kim la bàn bị hút quay về phía đầu $A$. Xác định tên hai cực $A$ và $B$, rồi nêu chiều đường sức từ bên ngoài thanh nam châm.',
        steps: [
          {
            title: 'Bước 1: Áp dụng quy tắc tương tác từ',
            hint: 'Hai cực khác tên hút nhau, cùng tên đẩy nhau.',
            detail: 'Vì đầu $A$ hút cực Bắc ($N$) của kim la bàn nên đầu $A$ là **cực Nam ($S$)**.',
          },
          {
            title: 'Bước 2: Suy ra cực còn lại $B$',
            hint: 'Mỗi nam châm luôn có một cực Bắc và một cực Nam ở hai đầu.',
            detail: 'Đầu $B$ chính là **cực Bắc ($N$)**.',
          },
          {
            title: 'Bước 3: Xác định chiều đường sức từ ngoài nam châm',
            hint: 'Quy ước "Ra Bắc – Vào Nam".',
            detail: 'Bên ngoài thanh nam châm, các đường sức từ đi ra từ đầu $B$ ($N$) và đi vào đầu $A$ ($S$).',
          },
        ],
        finalAnswer: '$A$ là cực Nam ($S$), $B$ là cực Bắc ($N$); đường sức từ ngoài nam châm đi ra từ $B$ và vào $A$.',
      },
      {
        id: 'ex-vl7-tu-2',
        level: 'van_dung',
        title: 'Thiết kế nam châm điện mạnh hơn và giải thích vai trò lõi sắt non',
        problem: 'Nhóm học sinh chế tạo một nam châm điện gồm $50$ vòng dây đồng quấn quanh đinh sắt non nối với $1$ viên pin $1{,}5\\text{ V}$, hút được $6$ chiếc ghim giấy. Hãy đề xuất $2$ cách làm nam châm hút được nhiều ghim hơn, và giải thích vì sao KHÔNG nên thay đinh sắt non bằng đinh thép cứng.',
        steps: [
          {
            title: 'Bước 1: Đề xuất cách tăng cường độ từ trường của nam châm điện',
            hint: 'Tác động vào số vòng dây $N$ và cường độ dòng điện $I$.',
            detail: 'Cách 1: Quấn thêm dây đồng tăng lên $100\\text{–}150$ vòng. Cách 2: Mắc nối tiếp thêm $1$ viên pin $1{,}5\\text{ V}$ nữa ($U = 3\\text{ V}$) để tăng dòng điện $I$.',
          },
          {
            title: 'Bước 2: So sánh đặc tính nhiễm từ của sắt non và thép',
            hint: 'Điều gì xảy ra sau khi ngắt công tắc điện?',
            detail: 'Sắt non nhiễm từ mạnh khi có điện và **mất từ tính ngay khi ngắt điện**, giúp nhả ghim rơi xuống dễ dàng. Thép cứng sau khi ngắt điện vẫn giữ từ tính lâu (biến thành nam châm vĩnh cửu) nên không thể thả ghim.',
          },
          {
            title: 'Bước 3: Kết luận ứng dụng',
            hint: 'Đây là lí do lõi nam châm điện công nghiệp luôn làm bằng sắt non / thép kĩ thuật điện mềm từ.',
            detail: 'Lõi sắt non bảo đảm vừa tăng mạnh lực hút vừa ngắt từ tính tức thì khi cắt điện.',
          },
        ],
        finalAnswer: 'Tăng số vòng dây $N$ hoặc tăng dòng điện $I$; không dùng lõi thép cứng vì thép giữ từ tính sau khi ngắt điện.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl7-tu-1',
        kind: 'single_choice',
        question: 'Để tăng lực hút từ của một nam châm điện đang hoạt động, biện pháp nào sau đây là ĐÚNG?',
        options: [
          'Rút bỏ lõi sắt non ra khỏi lòng ống dây',
          'Thay lõi sắt non bằng thanh nhựa hoặc thanh gỗ',
          'Giảm cường độ dòng điện chạy qua cuộn dây xuống một nửa',
          'Tăng số vòng dây quấn và tăng cường độ dòng điện chạy qua cuộn dây',
        ],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Rút lõi sắt non làm lực từ suy giảm mạnh.',
          'Sai: Nhựa và gỗ không phải vật liệu sắt từ nên không khuếch đại từ trường.',
          'Sai: Giảm dòng điện $I$ làm từ trường yếu đi.',
          'Chính xác! Độ lớn lực từ của nam châm điện tăng khi tăng $I$, tăng số vòng dây $N$ và có lõi sắt non.',
        ],
      },
      {
        id: 'cp-vl7-tu-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 phát biểu về Nam châm và Từ trường:',
        statements: [
          {
            label: 'a',
            text: 'Từ trường chỉ tồn tại xung quanh nam châm vĩnh cửu, không tồn tại xung quanh dây dẫn có dòng điện.',
            isTrue: false,
            explanation: 'Sai: Từ trường tồn tại quanh cả nam châm, Trái Đất và mọi dây dẫn có dòng điện chạy qua.',
          },
          {
            label: 'b',
            text: 'Bên ngoài thanh nam châm, chiều đường sức từ quy ước đi ra từ cực Bắc ($N$) và đi vào cực Nam ($S$).',
            isTrue: true,
            explanation: 'Đúng: Quy tắc kinh điển "Ra Bắc – Vào Nam".',
          },
          {
            label: 'c',
            text: 'Hai cực Bắc ($N$) của hai thanh nam châm khi đưa lại gần nhau sẽ đẩy nhau.',
            isTrue: true,
            explanation: 'Đúng: Hai cực cùng tên luôn đẩy nhau.',
          },
          {
            label: 'd',
            text: 'Nam châm có thể hút mạnh cả thanh sắt, thanh đồng và thanh nhôm.',
            isTrue: false,
            explanation: 'Sai: Nam châm chỉ hút các vật liệu từ (sắt, thép, nickel, cobalt), không hút đồng và nhôm.',
          },
        ],
      },
      {
        id: 'cp-vl7-tu-3',
        kind: 'short_answer',
        question: 'Dụng cụ định hướng hàng hải sử dụng một kim nam châm nhỏ quay tự do chịu tác dụng từ trường Trái Đất gọi là gì (2 từ tiếng Việt)?',
        acceptedAnswers: ['la bàn', 'La bàn', 'LA BÀN'],
        explanation: '**La bàn** chứa kim nam châm quay tự do luôn định hướng Bắc – Nam nhờ từ trường Trái Đất.',
      },
      {
        id: 'cp-vl7-tu-4',
        kind: 'matching',
        question: 'Ghép mỗi khái niệm Từ học lớp 7 với mô tả tương ứng:',
        pairs: [
          { left: 'Vật liệu từ bị nam châm hút', right: 'Sắt, thép, nickel, cobalt' },
          { left: 'Chiều đường sức từ ngoài nam châm', right: 'Đi ra từ cực Bắc ($N$), đi vào cực Nam ($S$)' },
          { left: 'Vùng đường sức từ vẽ dày sát nhau', right: 'Nơi có từ trường mạnh (hai đầu cực nam châm)' },
          { left: 'Lõi sắt non trong nam châm điện', right: 'Tăng mạnh lực từ khi có điện và mất từ tính ngay khi ngắt điện' },
        ],
        explanation: 'Hiểu vững nam châm điện và từ trường lớp 7 là bước đệm trực tiếp cho Cảm ứng điện từ lớp 9.',
      },
    ],
    flashcards: [
      { id: 'fc-vl7-tu-1', front: 'Quy tắc tương tác giữa hai cực nam châm?', back: 'Cùng tên ($N\\text{–}N$, $S\\text{–}S$) thì **đẩy nhau**; khác tên ($N\\text{–}S$) thì **hút nhau**.', tag: 'Tương tác' },
      { id: 'fc-vl7-tu-2', front: 'Quy ước chiều và mật độ đường sức từ?', back: 'Chiều ngoài nam châm: **Ra Bắc ($N$) – Vào Nam ($S$)**. Từ trường mạnh vẽ dày, từ trường yếu vẽ thưa.', tag: 'Đường sức từ' },
      { id: 'fc-vl7-tu-3', front: 'Tại sao lõi nam châm điện dùng sắt non thay vì thép?', back: 'Vì sắt non mất từ tính ngay lập tức khi ngắt dòng điện, còn thép giữ từ tính lâu thành nam châm vĩnh cửu.', tag: 'Nam châm điện' },
      { id: 'fc-vl7-tu-4', front: 'Ba cách làm tăng lực từ của nam châm điện?', back: 'Tăng cường độ dòng điện $I$, tăng số vòng dây $N$ và đặt lõi sắt non trong lòng ống dây.', tag: 'Ứng dụng' },
    ],
    keyTakeaways: [
      'Mọi nam châm có $2$ cực Bắc ($N$) và Nam ($S$); cùng tên đẩy nhau, khác tên hút nhau; chỉ hút vật liệu từ (Fe, thép, Ni, Co).',
      'Từ trường tồn tại quanh nam châm, dòng điện và Trái Đất; nhận biết nhờ kim nam châm thử.',
      'Đường sức từ ngoài nam châm đi ra từ cực Bắc ($N$), đi vào cực Nam ($S$) và dày hơn ở nơi từ trường mạnh.',
      'Nam châm điện dễ bật–tắt, đổi cực và tăng lực từ bằng cách tăng dòng điện $I$, tăng số vòng dây $N$ và dùng lõi sắt non.',
    ],
    practiceExamTopic: 'Từ trường, Đường sức từ và Nam châm điện',
    relatedLabIds: [
      'vat-li-12-tu-truong-ong-day-solenoid',
      'vat-li-12-tu-truong-day-dan-thang-biot-savart',
      'vat-li-12-cam-ung-dien-tu-faraday',
    ],
  },

  // =========================================================================
  // LỚP 8 (4 CHUYÊN ĐỀ)
  // =========================================================================
  {
    id: 'cur-vatli-08-khoi-luong-rieng-ap-suat-archimedes',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Khối lượng riêng và Áp suất',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Khối lượng riêng, Áp suất chất rắn – lỏng – khí và Lực đẩy Archimedes',
    subtitle: 'Tính khối lượng riêng D = m/V, đo thể tích bằng bình chia độ, phân tích áp suất p = F/S, áp suất chất lỏng – khí quyển và điều kiện nổi của vật',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['khối lượng riêng', 'áp suất', 'áp suất chất lỏng', 'khí quyển', 'Archimedes', 'sự nổi', 'lớp 8'],
    warmup: {
      hookQuestion: 'Một chiếc đinh thép nhỏ xíu thả xuống nước thì chìm nghỉm, nhưng một con tàu chở hàng bằng thép nặng hàng chục nghìn tấn lại nổi phăng phăng trên đại dương — bí mật vật lí nằm ở đâu?',
      realWorldContext: 'Tàu thép có khoang rỗng khổng lồ nên **thể tích phần nước bị chiếm chỗ** rất lớn, sinh ra **lực đẩy Archimedes** đủ cân bằng toàn bộ trọng lượng con tàu (khối lượng riêng trung bình của con tàu nhỏ hơn nước)! Nắm vững khối lượng riêng, áp suất và lực đẩy Archimedes giúp bạn giải thích từ mũi kim nhọn đến tàu ngầm lặn nổi.',
      quickTakeaway: 'Khối lượng riêng $D = \\frac{m}{V}$; áp suất bề mặt $p = \\frac{F}{S}$ (đơn vị $\\text{Pa}$); chất lỏng truyền áp suất theo mọi phương; lực đẩy Archimedes $F_A = d \\cdot V_{\\text{chìm}}$ quyết định vật chìm ($F_A < P$), lơ lửng ($F_A = P$) hay nổi ($F_A > P$).',
    },
    sections: [
      {
        id: 'sec-vl8-klr',
        heading: '1. Khối lượng riêng, Trọng lượng riêng và Thực hành đo bằng bình chia độ',
        body: '**Khối lượng riêng ($D$)** của một chất là khối lượng của một đơn vị thể tích chất đó (ví dụ sắt $D = 7800\\text{ kg/m}^3$, nhôm $2700\\text{ kg/m}^3$, nước tinh khiết $1000\\text{ kg/m}^3$, gỗ $\\approx 800\\text{ kg/m}^3$). **Trọng lượng riêng ($d$)** là trọng lượng của $1\\text{ m}^3$ chất đó ($d = P/V = 10D$).\n\nĐể đo khối lượng riêng vật rắn không thấm nước có hình dạng bất kì: cân khối lượng $m$, đổ nước vào bình chia độ đọc $V_1$, thả ngập vật đọc $V_2$, suy ra $V = V_2 - V_1$ và $D = m/V$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Bộ công thức Khối lượng riêng, Áp suất và Lực đẩy Archimedes',
            content: '$$D = \\frac{m}{V} \\; (\\text{kg/m}^3), \\qquad d = \\frac{P}{V} = 10D \\; (\\text{N/m}^3)$$ $$p = \\frac{F}{S} \\; (\\text{Pa} = \\text{N/m}^2), \\qquad F_A = d_{\\text{chất lỏng}} \\cdot V_{\\text{chìm}} \\; (\\text{N})$$',
            copyableFormula: 'D = \\frac{m}{V}, \\quad p = \\frac{F}{S}, \\quad F_A = d \\cdot V',
          },
          {
            kind: 'trap',
            title: 'Bẫy quy đổi $1\\text{ g/cm}^3 = 1000\\text{ kg/m}^3$ và thể tích phần chìm!',
            content: '1) Quy đổi đúng: $1\\text{ g/cm}^3 = 1\\text{ g/mL} = 1000\\text{ kg/m}^3$ (không phải $100$!).\n2) Trong $F_A = d \\cdot V$, **$d$ là trọng lượng riêng của CHẤT LỎNG** (không phải của vật!), và **$V$ là thể tích PHẦN CHÌM** của vật chiếm chỗ chất lỏng!',
          },
        ],
      },
      {
        id: 'sec-vl8-ap-suat',
        heading: '2. Áp suất chất rắn, Áp suất chất lỏng và Áp suất khí quyển',
        body: '**Áp lực ($F$)** là lực ép có phương vuông góc với mặt bị ép. **Áp suất ($p = F/S$)** đặc trưng cho tác dụng làm lún/ép của áp lực trên mỗi đơn vị diện tích. Để tăng áp suất (lưỡi dao, đầu đinh, mũi kim) ta giảm diện tích $S$; để giảm áp suất (bánh xích xe tăng, móng nhà rộng) ta tăng diện tích $S$.\n\n- **Áp suất chất lỏng**: gây áp suất theo **mọi phương** lên đáy, thành bình và các vật trong lòng nó; càng xuống sâu áp suất càng tăng; tuân theo **Nguyên lí Pascal** (áp suất tác dụng vào chất lỏng kín truyền đi nguyên vẹn theo mọi hướng — ứng dụng máy nén thủy lực).\n- **Áp suất khí quyển**: do lớp không khí bao quanh Trái Đất có trọng lượng gây ra theo mọi phương; càng lên cao không khí càng loãng nên áp suất khí quyển giảm dần (ứng dụng ống hút, giác mút chân không).',
        comparisonTable: {
          headers: ['Trạng thái vật đặt trong chất lỏng', 'So sánh $F_A$ và $P$ (khi nhúng ngập)', 'So sánh khối lượng riêng $D_{\\text{vật}}$ và $D_{\\text{lỏng}}$'],
          rows: [
            ['Vật chìm xuống đáy', '$F_A < P$', '$D_{\\text{vật}} > D_{\\text{lỏng}}$ (như sắt, nhôm trong nước)'],
            ['Vật lơ lửng trong lòng chất lỏng', '$F_A = P$', '$D_{\\text{vật}} = D_{\\text{lỏng}}$'],
            ['Vật nổi lên mặt thoáng', '$F_A > P$ (lúc nổi cân bằng thì $F_{A,\\text{cân bằng}} = P$)', '$D_{\\text{vật}} < D_{\\text{lỏng}}$ (như gỗ, dầu ăn trong nước)'],
          ],
        },
      },
      {
        id: 'sec-vl8-archimedes',
        heading: '3. Lực đẩy Archimedes và Quy trình thực hành xác định khối lượng riêng',
        body: 'Mọi vật đặt trong chất lỏng (hoặc chất khí) đều chịu một lực đẩy hướng thẳng đứng từ dưới lên trên gọi là **lực đẩy Archimedes ($F_A$)**, có độ lớn bằng đúng trọng lượng của phần chất lỏng mà vật chiếm chỗ. Vì nước biển mặn có khối lượng riêng lớn hơn nước ngọt ($D_{\\text{biển}} > 1000\\text{ kg/m}^3$), người bơi ở biển (đặc biệt Biển Chết) dễ nổi hơn ở hồ nước ngọt.',
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp 5 bước thực hành xác định khối lượng riêng vật rắn không thấm nước',
          prompt: 'Đặt đúng trình tự đo khối lượng riêng của một viên sỏi bằng cân và bình chia độ:',
          correctOrder: [
            '1. Dùng cân đo khối lượng m của viên sỏi khô',
            '2. Đổ nước vào bình chia độ và đọc thể tích nước ban đầu V₁',
            '3. Buộc chỉ thả nhẹ viên sỏi ngập hoàn toàn trong nước, đọc thể tích V₂',
            '4. Tính thể tích viên sỏi bằng phương pháp chiếm chỗ: V = V₂ - V₁',
            '5. Áp dụng công thức D = m / V để tính khối lượng riêng',
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl8-klr-1',
        level: 'co_ban',
        title: 'Tính áp suất chất rắn tác dụng lên mặt sàn',
        problem: 'Một khối hộp nặng $m = 40\\text{ kg}$ đặt trên mặt sàn nằm ngang, diện tích mặt tiếp xúc là $S = 0{,}2\\text{ m}^2$. Tính áp lực $F$ và áp suất $p$ của khối hộp tác dụng lên mặt sàn.',
        steps: [
          {
            title: 'Bước 1: Tính áp lực $F$ trên mặt phẳng ngang',
            hint: 'Trên mặt ngang không có ngoại lực khác, áp lực bằng trọng lượng $F = P = 10m$.',
            detail: '$F = 10 \\cdot 40 = 400\\text{ N}$.',
          },
          {
            title: 'Bước 2: Áp dụng công thức áp suất $p = F / S$',
            hint: 'Đơn vị diện tích đã là $\\text{m}^2$, chia trực tiếp.',
            detail: '$p = \\frac{400}{0{,}2} = 2000\\text{ Pa}$ ($= 2\\text{ kPa}$).',
          },
          {
            title: 'Bước 3: Nhận xét khi thay đổi diện tích tiếp xúc',
            hint: 'Nếu lật mặt có diện tích nhỏ gấp đôi ($0{,}1\\text{ m}^2$), áp suất sẽ ra sao?',
            detail: 'Áp suất tỉ lệ nghịch với $S$ nên tăng gấp đôi lên $4000\\text{ Pa}$.',
          },
        ],
        finalAnswer: '$F = 400\\text{ N}$ và $p = 2000\\text{ Pa}$.',
      },
      {
        id: 'ex-vl8-klr-2',
        level: 'van_dung',
        title: 'So sánh lực đẩy Archimedes và xác định vật chìm hay nổi',
        problem: 'Thả ngập hoàn toàn một thỏi sắt ($D_{\\text{Fe}} = 7800\\text{ kg/m}^3$) và một thỏi nhôm ($D_{\\text{Al}} = 2700\\text{ kg/m}^3$) có **cùng thể tích** $V = 500\\text{ cm}^3$ vào nước ($d_{\\text{nước}} = 10\\,000\\text{ N/m}^3$). Tính và so sánh lực đẩy Archimedes tác dụng lên hai thỏi.',
        steps: [
          {
            title: 'Bước 1: Đổi thể tích $V$ từ $\\text{cm}^3$ sang $\\text{m}^3$',
            hint: '$1\\text{ m}^3 = 10^6\\text{ cm}^3$.',
            detail: '$V = 500\\text{ cm}^3 = 500 \\cdot 10^{-6}\\text{ m}^3 = 5 \\cdot 10^{-4}\\text{ m}^3$.',
          },
          {
            title: 'Bước 2: Tính lực đẩy Archimedes cho cả hai thỏi',
            hint: 'Cả hai đều chìm hoàn toàn ($D > 1000\\text{ kg/m}^3$) và có cùng thể tích $V$ trong cùng chất lỏng.',
            detail: '$F_{A,\\text{sắt}} = F_{A,\\text{nhôm}} = d_{\\text{nước}} \\cdot V = 10\\,000 \\cdot 5 \\cdot 10^{-4} = 5\\text{ N}$.',
          },
          {
            title: 'Bước 3: Kết luận tránh bẫy trực giác',
            hint: 'Lực đẩy Archimedes không phụ thuộc khối lượng riêng của vật khi cùng chìm ngập!',
            detail: 'Dù thỏi sắt nặng hơn thỏi nhôm gần $3$ lần, **lực đẩy Archimedes tác dụng lên chúng BẰNG NHAU** ($5\\text{ N}$).',
          },
        ],
        finalAnswer: '$F_{A,\\text{sắt}} = F_{A,\\text{nhôm}} = 5\\text{ N}$ (bằng nhau hoàn toàn).',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl8-klr-1',
        kind: 'single_choice',
        question: 'Một thỏi sắt và một thỏi nhôm đặc có **cùng thể tích** được thả ngập hoàn toàn vào trong cùng một bể nước. So sánh lực đẩy Archimedes tác dụng lên hai thỏi:',
        options: [
          'Lực đẩy lên thỏi sắt lớn hơn thỏi nhôm',
          'Lực đẩy lên thỏi nhôm lớn hơn thỏi sắt',
          'Lực đẩy tác dụng lên hai thỏi bằng nhau',
          'Không đủ dữ kiện để so sánh vì chưa biết độ sâu thả vật',
        ],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Khối lượng riêng của vật không xuất hiện trong công thức $F_A = d_{\\text{lỏng}} \\cdot V_{\\text{chìm}}$.',
          'Sai: Hai thỏi chiếm chỗ thể tích nước như nhau.',
          'Chính xác! Cả hai đều chìm hoàn toàn và có cùng $V_{\\text{chìm}}$ trong cùng nước nên $F_A = d_{\\text{nước}} \\cdot V$ bằng nhau.',
          'Sai: Với chất lỏng không nén được, $F_A$ không phụ thuộc vào độ sâu khi vật đã ngập hoàn toàn.',
        ],
      },
      {
        id: 'cp-vl8-klr-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 khẳng định về Khối lượng riêng và Áp suất:',
        statements: [
          {
            label: 'a',
            text: 'Muốn tăng áp suất lên một bề mặt, ta có thể tăng áp lực $F$ hoặc giảm diện tích bị ép $S$.',
            isTrue: true,
            explanation: 'Đúng: Theo $p = F/S$, $p$ tỉ lệ thuận với $F$ và tỉ lệ nghịch với $S$.',
          },
          {
            label: 'b',
            text: 'Khối lượng riêng của nước là $1\\text{ g/cm}^3$, tương đương $100\\text{ kg/m}^3$.',
            isTrue: false,
            explanation: 'Sai: $1\\text{ g/cm}^3 = 1000\\text{ kg/m}^3$ (nhân với $1000$, không phải $100$).',
          },
          {
            label: 'c',
            text: 'Áp suất khí quyển giảm dần khi đi lên càng cao so với mực nước biển.',
            isTrue: true,
            explanation: 'Đúng: Càng lên cao, cột không khí phía trên mỏng và loãng dần nên áp suất giảm.',
          },
          {
            label: 'd',
            text: 'Khi thả một khối gỗ đặc ($D = 800\\text{ kg/m}^3$) vào nước ($D = 1000\\text{ kg/m}^3$), khối gỗ sẽ nổi lên mặt thoáng.',
            isTrue: true,
            explanation: 'Đúng: Vì $D_{\\text{vật}} < D_{\\text{nước}}$ nên vật nổi.',
          },
        ],
      },
      {
        id: 'cp-vl8-klr-3',
        kind: 'short_answer',
        question: 'Một viên kim loại có khối lượng $m = 540\\text{ g}$ và thể tích $V = 200\\text{ cm}^3$. Khối lượng riêng của kim loại đó bằng bao nhiêu $\\text{kg/m}^3$?',
        acceptedAnswers: ['2700', '2700 kg/m3', '2700kg/m3'],
        unit: 'kg/m³',
        explanation: '$D = \\frac{540}{200} = 2{,}7\\text{ g/cm}^3 = 2700\\text{ kg/m}^3$ (đây chính là nhôm).',
      },
      {
        id: 'cp-vl8-klr-4',
        kind: 'matching',
        question: 'Ghép mỗi công thức / ứng dụng với bản chất vật lí chuẩn xác:',
        pairs: [
          { left: 'Lưỡi dao mài thật sắc mỏng', right: 'Giảm diện tích $S$ để tăng áp suất cắt $p = F/S$' },
          { left: 'Ống hút uống nước, giác mút dính tường', right: 'Hoạt động nhờ chênh lệch áp suất khí quyển' },
          { left: 'Máy ép thủy lực trong xưởng sửa ô tô', right: 'Ứng dụng nguyên lí Pascal truyền áp suất chất lỏng nguyên vẹn' },
          { left: 'Tàu ngầm bơm hoặc xả nước vào khoang dằn', right: 'Điều chỉnh trọng lượng $P$ so với lực đẩy Archimedes $F_A$ để lặn/nổi' },
        ],
        explanation: 'Liên kết công thức với các thiết bị kĩ thuật giúp ghi nhớ sâu bản chất áp suất và lực đẩy Archimedes.',
      },
    ],
    flashcards: [
      { id: 'fc-vl8-klr-1', front: 'Quy đổi giữa $\\text{g/cm}^3$ và $\\text{kg/m}^3$?', back: '$1\\text{ g/cm}^3 = 1\\text{ g/mL} = 1000\\text{ kg/m}^3$ (ví dụ nước: $1\\text{ g/cm}^3 = 1000\\text{ kg/m}^3$).', tag: 'Đơn vị' },
      { id: 'fc-vl8-klr-2', front: 'Công thức áp suất chất rắn và đơn vị chuẩn SI?', back: '$p = \\frac{F}{S}$, đơn vị Pascal ($1\\text{ Pa} = 1\\text{ N/m}^2$).', tag: 'Áp suất' },
      { id: 'fc-vl8-klr-3', front: 'Ý nghĩa của hai đại lượng $d$ và $V$ trong công thức $F_A = d \\cdot V$?', back: '$d$ là trọng lượng riêng của **chất lỏng** ($\\text{N/m}^3$); $V$ là thể tích **phần chìm** của vật ($\\text{m}^3$).', tag: 'Bẫy thi' },
      { id: 'fc-vl8-klr-4', front: 'Điều kiện để vật nổi cân bằng trên mặt thoáng chất lỏng?', back: '$D_{\\text{vật}} < D_{\\text{lỏng}}$, và khi đã đứng yên nổi trên mặt thoáng thì lực đẩy Archimedes lúc đó đúng bằng trọng lượng vật ($F_A = P$).', tag: 'Sự nổi' },
    ],
    keyTakeaways: [
      'Khối lượng riêng $D = m/V$ đặc trưng cho chất làm vật ($1\\text{ g/cm}^3 = 1000\\text{ kg/m}^3$); trọng lượng riêng $d = 10D$.',
      'Áp suất bề mặt $p = F/S$ ($\\text{Pa}$) tăng khi tăng áp lực hoặc giảm diện tích bị ép.',
      'Chất lỏng gây áp suất theo mọi phương và truyền áp suất nguyên vẹn (Nguyên lí Pascal); áp suất khí quyển giảm theo độ cao.',
      'Lực đẩy Archimedes $F_A = d_{\\text{lỏng}} \\cdot V_{\\text{chìm}}$ hướng thẳng đứng từ dưới lên và quyết định trạng thái chìm – lơ lửng – nổi.',
    ],
    practiceExamTopic: 'Khối lượng riêng, Áp suất và Lực đẩy Archimedes',
    relatedLabIds: [
      'vat-li-12-dinh-luat-boyle-dang-nhiet',
      'vat-li-10-mat-phang-nghieng-ma-sat',
    ],
  },
  {
    id: 'cur-vatli-08-tac-dung-lam-quay-moment-don-bay',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Tác dụng làm quay của lực',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Tác dụng làm quay của lực: Moment lực và Ba loại Đòn bẩy',
    subtitle: 'Hiểu điều kiện làm quay vật, tính moment lực M = F·d, vận dụng quy tắc cân bằng đòn bẩy F₁d₁ = F₂d₂ và phân loại 3 dạng đòn bẩy trong đời sống – cơ thể người',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['moment lực', 'cánh tay đòn', 'đòn bẩy', 'cân bằng', 'tác dụng làm quay', 'lớp 8'],
    warmup: {
      hookQuestion: 'Hãy thử đẩy một cánh cửa gỗ tại sát mép bản lề rồi đẩy ở tay nắm phía ngoài — vì sao cùng một lực đẩy tay, mở cửa ở vị trí xa bản lề lại nhẹ nhàng hơn gấp nhiều lần?',
      realWorldContext: 'Tác dụng làm quay một vật không chỉ phụ thuộc lực đẩy mạnh hay yếu mà còn phụ thuộc **khoảng cách từ giá của lực tới trục quay (cánh tay đòn $d$)**! Đó chính là **Moment lực** — bí quyết giúp chiếc cờ lê cán dài mở được con ốc rỉ sét và chiếc đòn bẩy nhấc bổng tảng đá khổng lồ.',
      quickTakeaway: 'Lực làm quay vật khi giá lực không song song và không cắt trục quay; **Moment lực $M = F \\cdot d$** ($\\text{N}\\cdot\\text{m}$); đòn bẩy cân bằng khi **$F_1 d_1 = F_2 d_2$** và chia làm $3$ loại tùy vị trí tương đối giữa điểm tựa $O$, lực cản $F_1$ và lực tác dụng $F_2$.',
    },
    sections: [
      {
        id: 'sec-vl8-moment',
        heading: '1. Điều kiện làm quay vật và Moment lực ($M = F \\cdot d$)',
        body: 'Một lực tác dụng lên vật có trục quay cố định sẽ gây tác dụng làm quay khi thỏa mãn đồng thời $2$ điều kiện: (1) Giá của lực **không song song** với trục quay và (2) Giá của lực **không cắt** trục quay.\n\n**Moment lực ($M$)** đặc trưng cho tác dụng làm quay của lực, tỉ lệ thuận với cả độ lớn lực $F$ lẫn **cánh tay đòn $d$** (khoảng cách vuông góc từ trục quay đến giá của lực). Đó là lí do người thợ sửa xe luôn dùng cờ lê tay cầm dài hoặc lồng thêm ống thép nối dài khi tháo đai ốc kẹt cứng.',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức Moment lực và Quy tắc cân bằng Đòn bẩy',
            content: '$$M = F \\cdot d \\quad (\\text{N}\\cdot\\text{m}), \\qquad F_1 \\cdot d_1 = F_2 \\cdot d_2 \\iff \\frac{F_2}{F_1} = \\frac{d_1}{d_2}$$ Để được lợi về lực ($F_2 < F_1$), cánh tay đòn lực tác dụng phải lớn hơn cánh tay đòn lực cản ($d_2 > d_1$).',
            copyableFormula: 'M = F \\cdot d, \\quad F_1 d_1 = F_2 d_2',
          },
          {
            kind: 'trap',
            title: 'Bẫy đọc sai cánh tay đòn $d$ (lấy độ dài thanh thay vì khoảng cách vuông góc)',
            content: 'Cánh tay đòn $d$ là khoảng cách **hạ vuông góc** từ trục quay $O$ tới **giá của lực** (đơn vị mét $\\text{m}$). Nếu kéo dọc thẳng qua bản lề cửa ($d = 0$), moment lực $M = 0$ nên cửa không hề quay dù kéo mạnh tới đâu!',
          },
        ],
      },
      {
        id: 'sec-vl8-ba-loai-don-bay',
        heading: '2. Phân loại 3 dạng Đòn bẩy và Đặc điểm lợi về lực / đường đi',
        body: 'Mọi đòn bẩy gồm thanh cứng quay quanh **điểm tựa $O$**, chịu **lực cản $F_1$** (vật cần nâng/cắt) và **lực tác dụng $F_2$** (lực tay ta). Tùy xem yếu tố nào nằm **Ở GIỮA** hai yếu tố còn lại, ta có $3$ loại đòn bẩy chuẩn:',
        comparisonTable: {
          headers: ['Loại đòn bẩy', 'Vị trí nằm Ở GIỮA', 'Đặc điểm lợi về lực / tốc độ', 'Ví dụ đời sống & Cơ thể người'],
          rows: [
            ['**Đòn bẩy loại 1**', '**Điểm tựa $O$** nằm giữa $F_1$ và $F_2$', 'Lợi về lực nếu $d_2 > d_1$ (đồng thời đổi hướng lực)', 'Bập bênh, cái kéo, kìm cắt dây, xà beng, khớp đốt sống cổ đỡ đầu'],
            ['**Đòn bẩy loại 2**', '**Lực cản $F_1$** nằm giữa $O$ và $F_2$', '**LUÔN lợi về lực** vì luôn có $d_2 > d_1$', 'Xe cút kít, đồ bật nắp chai, kẹp tách hạt dẻ, máy ép tỏi'],
            ['**Đòn bẩy loại 3**', '**Lực tác dụng $F_2$** nằm giữa $O$ và $F_1$', 'Thiệt về lực ($d_2 < d_1$) nhưng **lợi về đường đi & tốc độ**', 'Đôi đũa gắp thức ăn, cái nhíp, cần câu cá, khớp khuỷu tay nâng cẳng tay'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Câu thần chú 3 chữ nhớ trọn 3 loại Đòn bẩy trong 3 giây: "Tựa – Cản – Tác"',
            content: 'Chỉ cần hỏi **"Cái gì nằm ở giữa?"**:\n- Loại **1**: Điểm **Tựa** ($O$) ở giữa.\n- Loại **2**: Lực **Cản** ($F_1$) ở giữa.\n- Loại **3**: Lực **Tác** dụng ($F_2$) ở giữa!',
          },
        ],
      },
      {
        id: 'sec-vl8-ung-dung-don-bay',
        heading: '3. Ứng dụng thực tế của Đòn bẩy trong Kĩ thuật và Sinh học',
        body: 'Đòn bẩy xuất hiện khắp nơi: từ bàn đạp (pê-đan) xe đạp, cần bơm nước bằng tay, kìm cắt dây điện cho đến hệ xương – khớp – cơ trong cơ thể người. Lưu ý rằng dù đòn bẩy có thể giúp giảm lực kéo đi nhiều lần (lợi về lực), ta luôn phải di chuyển đầu tay cầm một quãng đường dài hơn tương ứng — không có máy cơ đơn giản nào cho lợi về công!',
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi dụng cụ quen thuộc vào đúng loại Đòn bẩy',
          pairs: [
            { left: 'Cái kéo cắt giấy, cái bập bênh', right: 'Đòn bẩy loại 1 (Điểm tựa $O$ ở giữa)' },
            { left: 'Xe cút kít chở gạch, cái bật nắp chai', right: 'Đòn bẩy loại 2 (Lực cản $F_1$ ở giữa, luôn lợi về lực)' },
            { left: 'Đôi đũa gắp thức ăn, cái cần câu cá', right: 'Đòn bẩy loại 3 (Lực tác dụng $F_2$ ở giữa, lợi về tốc độ)' },
            { left: 'Mặt phẳng nghiêng (dốc dắt xe máy)', right: 'Không phải đòn bẩy — là một loại máy cơ đơn giản khác' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl8-mm-1',
        level: 'co_ban',
        title: 'Tính Moment lực khi dùng cờ lê tháo đai ốc',
        problem: 'Để tháo một con ốc bị kẹt cần moment lực tối thiểu $M_{\\min} = 20\\text{ N}\\cdot\\text{m}$. Một người thợ tác dụng lực vuông góc $F = 80\\text{ N}$ vào tay cầm cờ lê có cánh tay đòn $d = 20\\text{ cm}$. Hỏi ốc có xoay được không? Nếu chưa, cần nối dài cờ lê tối thiểu tới bao nhiêu $\\text{cm}$?',
        steps: [
          {
            title: 'Bước 1: Đổi $d$ sang mét và tính moment lực tạo ra ban đầu',
            hint: '$20\\text{ cm} = 0{,}2\\text{ m}$ và $M = F \\cdot d$.',
            detail: '$M = 80 \\cdot 0{,}2 = 16\\text{ N}\\cdot\\text{m} < 20\\text{ N}\\cdot\\text{m} \\implies$ ốc **chưa** xoay được.',
          },
          {
            title: 'Bước 2: Tính cánh tay đòn tối thiểu $d_{\\min}$ để đạt $20\\text{ N}\\cdot\\text{m}$',
            hint: '$d_{\\min} = \\frac{M_{\\min}}{F}$.',
            detail: '$d_{\\min} = \\frac{20}{80} = 0{,}25\\text{ m} = 25\\text{ cm}$.',
          },
          {
            title: 'Bước 3: Kết luận',
            hint: 'So sánh hai chiều dài cánh tay đòn.',
            detail: 'Chỉ cần dùng cờ lê dài tối thiểu $25\\text{ cm}$ (tăng thêm $5\\text{ cm}$) là mở được ốc với cùng lực tay $80\\text{ N}$.',
          },
        ],
        finalAnswer: 'Ban đầu $M = 16\\text{ N}\\cdot\\text{m}$ (chưa mở được); cần cánh tay đòn tối thiểu $25\\text{ cm}$.',
      },
      {
        id: 'ex-vl8-mm-2',
        level: 'van_dung',
        title: 'Cân bằng bập bênh bằng quy tắc Moment lực $F_1 d_1 = F_2 d_2$',
        problem: 'Trên một thanh bập bênh đồng chất có điểm tựa $O$ ở chính giữa, bé An nặng $m_1 = 30\\text{ kg}$ ngồi cách điểm tựa $d_1 = 2\\text{ m}$. Bé Bình nặng $m_2 = 40\\text{ kg}$ phải ngồi bên phía kia cách điểm tựa $O$ bao nhiêu mét để bập bênh nằm ngang cân bằng?',
        steps: [
          {
            title: 'Bước 1: Tính trọng lượng tác dụng của hai bạn',
            hint: '$P = 10m$.',
            detail: '$F_1 = P_1 = 300\\text{ N}$; $F_2 = P_2 = 400\\text{ N}$.',
          },
          {
            title: 'Bước 2: Viết điều kiện cân bằng moment quanh điểm tựa $O$',
            hint: 'Moment làm quay ngược chiều kim đồng hồ bằng moment làm quay cùng chiều kim đồng hồ: $F_1 d_1 = F_2 d_2$.',
            detail: '$300 \\cdot 2 = 400 \\cdot d_2 \\implies d_2 = \\frac{600}{400} = 1{,}5\\text{ m}$.',
          },
          {
            title: 'Bước 3: Kiểm tra trực giác vật lí',
            hint: 'Người nặng hơn phải ngồi gần hay xa trục quay hơn?',
            detail: 'Bé Bình nặng hơn ($40\\text{ kg} > 30\\text{ kg}$) nên ngồi gần điểm tựa hơn ($1{,}5\\text{ m} < 2\\text{ m}$) — hoàn toàn hợp lí!',
          },
        ],
        finalAnswer: 'Bé Bình cần ngồi cách điểm tựa $O$ đúng $1{,}5\\text{ m}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl8-mm-1',
        kind: 'single_choice',
        question: 'Để vặn tháo một chiếc đai ốc bị kẹt cứng một cách nhẹ nhàng nhất, người thợ nên chọn cách thao tác nào?',
        options: [
          'Dùng cờ lê có tay cầm thật ngắn và cầm sát đầu ốc',
          'Dùng cờ lê có tay cầm dài và cầm ở đầu xa ốc nhất để tăng cánh tay đòn',
          'Đẩy dọc theo thân cờ lê hướng thẳng vào tâm ốc',
          'Loại cờ lê dài hay ngắn đều tạo ra tác dụng làm quay như nhau',
        ],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Tay cầm ngắn làm cánh tay đòn $d$ nhỏ $\\implies$ moment lực yếu.',
          'Chính xác! Tăng cánh tay đòn $d$ giúp tăng mạnh moment lực $M = F \\cdot d$ với cùng sức tay.',
          'Sai: Giá của lực đi qua trục quay ($d = 0$) nên không hề sinh moment làm quay ốc!',
          'Sai: Moment lực tỉ lệ thuận với cánh tay đòn $d$.',
        ],
      },
      {
        id: 'cp-vl8-mm-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 phát biểu về Moment lực và Đòn bẩy:',
        statements: [
          {
            label: 'a',
            text: 'Lực có giá đi qua trục quay hoặc song song với trục quay thì không có tác dụng làm quay vật.',
            isTrue: true,
            explanation: 'Đúng: Khi giá lực cắt trục quay thì $d = 0 \\implies M = 0$.',
          },
          {
            label: 'b',
            text: 'Đòn bẩy loại 2 (như xe cút kít, cái bật nắp chai) luôn cho lợi về lực vì cánh tay đòn lực tác dụng lớn hơn cánh tay đòn lực cản.',
            isTrue: true,
            explanation: 'Đúng: Lực cản $F_1$ nằm giữa điểm tựa $O$ và lực tác dụng $F_2$ nên luôn có $d_2 > d_1$.',
          },
          {
            label: 'c',
            text: 'Đôi đũa gắp thức ăn và cần câu cá là ví dụ của đòn bẩy loại 1 cho lợi lớn về lực.',
            isTrue: false,
            explanation: 'Sai: Đôi đũa và cần câu cá thuộc **đòn bẩy loại 3** (lực tay đặt ở giữa), thiệt về lực nhưng lợi về đường đi và tốc độ.',
          },
          {
            label: 'd',
            text: 'Đơn vị chuẩn SI của moment lực là Niutơn nhân mét ($\\text{N}\\cdot\\text{m}$).',
            isTrue: true,
            explanation: 'Đúng: Từ $M = F \\cdot d$, đơn vị là $\\text{N}\\cdot\\text{m}$.',
          },
        ],
      },
      {
        id: 'cp-vl8-mm-3',
        kind: 'short_answer',
        question: 'Tác dụng một lực vuông góc $F = 60\\text{ N}$ vào tay nắm cửa cách bản lề (trục quay) $d = 0{,}5\\text{ m}$. Moment lực tác dụng lên cánh cửa bằng bao nhiêu $\\text{N}\\cdot\\text{m}$?',
        acceptedAnswers: ['30', '30 N.m', '30 Nm'],
        unit: 'N·m',
        explanation: '$M = F \\cdot d = 60 \\cdot 0{,}5 = 30\\text{ N}\\cdot\\text{m}$.',
      },
      {
        id: 'cp-vl8-mm-4',
        kind: 'matching',
        question: 'Ghép từng dụng cụ / khái niệm với tính chất cơ học tương ứng:',
        pairs: [
          { left: 'Cánh tay đòn $d$', right: 'Khoảng cách vuông góc từ trục quay đến giá của lực' },
          { left: 'Cái kìm cắt dây đồng', right: 'Đòn bẩy loại 1 có tay cầm dài hơn lưỡi cắt để lợi về lực' },
          { left: 'Cái kẹp tách hạt dẻ', right: 'Đòn bẩy loại 2 có lực cản nằm giữa điểm tựa và tay bóp' },
          { left: 'Cái nhíp gắp linh kiện nhỏ', right: 'Đòn bẩy loại 3 cho độ chính xác và lợi về đường đi' },
        ],
        explanation: 'Nhận biết vị trí điểm tựa $O$, lực cản $F_1$ và lực tác dụng $F_2$ giúp phân loại ngay mọi đòn bẩy.',
      },
    ],
    flashcards: [
      { id: 'fc-vl8-mm-1', front: 'Hai điều kiện để lực tác dụng có khả năng làm quay một vật?', back: 'Giá của lực **không song song** với trục quay và **không cắt** trục quay.', tag: 'Điều kiện' },
      { id: 'fc-vl8-mm-2', front: 'Công thức và đơn vị của Moment lực?', back: '$M = F \\cdot d$, đơn vị $\\text{N}\\cdot\\text{m}$ ($d$ tính bằng mét).', tag: 'Công thức' },
      { id: 'fc-vl8-mm-3', front: 'Phân biệt nhanh Đòn bẩy loại 1, loại 2 và loại 3?', back: 'Loại 1: Điểm tựa $O$ ở giữa; Loại 2: Lực cản $F_1$ ở giữa (luôn lợi lực); Loại 3: Lực tác dụng $F_2$ ở giữa (lợi đường đi).', tag: 'Đòn bẩy' },
      { id: 'fc-vl8-mm-4', front: 'Hệ thức cân bằng của đòn bẩy nằm ngang?', back: '$F_1 \\cdot d_1 = F_2 \\cdot d_2$ (tổng moment quay thuận bằng tổng moment quay nghịch).', tag: 'Cân bằng' },
    ],
    keyTakeaways: [
      'Lực làm quay vật khi giá lực không song song và không cắt trục quay.',
      'Moment lực $M = F \\cdot d$ ($\\text{N}\\cdot\\text{m}$) càng lớn khi lực $F$ càng lớn và cánh tay đòn $d$ càng dài.',
      'Đòn bẩy cân bằng khi $F_1 d_1 = F_2 d_2$; nhớ mẹo "Tựa – Cản – Tác" để phân biệt 3 loại đòn bẩy.',
      'Đòn bẩy loại 2 luôn cho lợi về lực; đòn bẩy loại 3 thiệt về lực nhưng cho lợi về đường đi và tốc độ.',
    ],
    practiceExamTopic: 'Moment lực và Các loại Đòn bẩy',
    relatedLabIds: [
      'vat-li-10-mat-phang-nghieng-ma-sat',
      'vat-li-11-con-lac-don-chu-ki-gia-toc-g',
    ],
  },
  {
    id: 'cur-vatli-08-dien-hoc-co-ban-mach-dien-tac-dung',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Điện học cơ bản',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Điện học cơ bản: Nhiễm điện, Dòng điện, Tác dụng dòng điện và Đo U – I',
    subtitle: 'Giải thích nhiễm điện do cọ xát bằng sự dịch chuyển electron, cấu tạo mạch điện kín – thiết bị bảo vệ, 4 tác dụng của dòng điện và cách mắc Ampe kế – Vôn kế',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['nhiễm điện', 'electron', 'mạch điện đơn giản', 'tác dụng dòng điện', 'ampe kế', 'vôn kế', 'lớp 8'],
    warmup: {
      hookQuestion: 'Vào ngày hanh khô, khi chải tóc bằng lược nhựa, các sợi tóc dựng đứng bám theo chiếc lược — hạt vi mô nào đã "nhảy" từ vật này sang vật kia tạo nên hiện tượng kỳ thú đó?',
      realWorldContext: 'Đó chính là các **electron mang điện tích âm**! Khi cọ xát, electron dịch chuyển từ vật này sang vật khác tạo ra vật nhiễm điện âm và vật nhiễm điện dương — chính cơ chế tích tụ điện tích khổng lồ trên các đám mây dông cũng gây ra tia sét ngoài tự nhiên.',
      quickTakeaway: 'Vật nhận thêm electron nhiễm điện **âm ($-$)**, mất bớt electron nhiễm điện **dương ($+$)**; dòng điện là dòng chuyển dời có hướng của các hạt mang điện (quy ước từ cực $+$ qua mạch ngoài về cực $-$); đo $I$ mắc **Ampe kế nối tiếp**, đo $U$ mắc **Vôn kế song song**.',
    },
    sections: [
      {
        id: 'sec-vl8-dien-nhiem-dien',
        heading: '1. Nhiễm điện do cọ xát, Bản chất Electron và Vật dẫn – Cách điện',
        body: 'Vật sau khi cọ xát có khả năng hút các vật nhẹ (vụn giấy, sợi tóc) gọi là **vật nhiễm điện**. Có $2$ loại điện tích: **điện tích dương ($+$)** (thanh thủy tinh cọ vào lụa) và **điện tích âm ($-$)** (thanh nhựa sẫm cọ vào len). Hai vật nhiễm điện **cùng dấu đẩy nhau, khác dấu hút nhau**.\n\n**Bản chất vi mô**: Chỉ các **electron** mới có thể dịch chuyển từ vật này sang vật khác khi cọ xát:\n- Vật **nhận thêm electron** $\\implies$ nhiễm điện **âm ($-$)**.\n- Vật **mất bớt electron** $\\implies$ nhiễm điện **dương ($+$)**.\n\n- **Vật dẫn điện** cho dòng điện đi qua (kim loại đồng, nhôm, sắt, than chì, dung dịch muối/acid); **Vật cách điện** không cho dòng điện đi qua (nhựa, thủy tinh, sứ, cao su, gỗ khô).',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy cho rằng vật nhiễm điện dương là do "nhận thêm proton"!',
            content: 'Proton nằm chặt bên trong hạt nhân nguyên tử nên KHÔNG dịch chuyển khi cọ xát! Vật nhiễm điện dương là do **mất bớt electron**, tuyệt đối không phải nhận thêm proton!',
          },
        ],
      },
      {
        id: 'sec-vl8-dien-mach-tac-dung',
        heading: '2. Mạch điện đơn giản, Thiết bị bảo vệ và 4 Tác dụng của dòng điện',
        body: '**Dòng điện** là dòng chuyển dời có hướng của các hạt mang điện. Mạch điện kín gồm: **nguồn điện** (pin, ắc quy có cực $+$ và cực $-$), **dây dẫn**, **công tắc**, **thiết bị tiêu thụ** (bóng đèn, quạt) và **thiết bị bảo vệ** (**cầu chì, cầu dao tự động / Aptomat** tự ngắt mạch khi dòng quá lớn phòng cháy nổ; **rơ le** đóng ngắt tự động).\n\nQuy ước **chiều dòng điện** trong mạch kín đi từ **cực dương ($+$)** qua dây dẫn và thiết bị tiêu thụ về **cực âm ($-$)** của nguồn điện (ngược với chiều chuyển động của electron tự do trong dây kim loại!).',
        comparisonTable: {
          headers: ['Tác dụng của dòng điện', 'Biểu hiện đặc trưng', 'Ứng dụng thực tế & Cảnh báo'],
          rows: [
            ['**Tác dụng nhiệt**', 'Làm dây dẫn nóng lên, có thể phát sáng khi nóng đỏ', 'Bàn là, ấm siêu tốc, bếp điện, dây chảy cầu chì'],
            ['**Tác dụng phát sáng**', 'Làm phát sáng đèn LED, đèn huỳnh quang, bút thử điện', 'Chiếu sáng tiết kiệm điện, màn hình hiển thị, kiểm tra rò điện'],
            ['**Tác dụng hóa học**', 'Tách kim loại từ dung dịch muối khi đi qua dung dịch điện phân', 'Mạ điện (mạ vàng, bạc, đồng, crom chống gỉ), tinh luyện kim loại'],
            ['**Tác dụng sinh lí**', 'Gây co cơ, nguy cơ ngừng tim khi đi qua cơ thể', 'Cảnh báo điện giật nguy hiểm; ứng dụng y học (máy tạo nhịp tim, sốc điện cấp cứu)'],
          ],
        },
        embeddedLabId: 'vat-li-9-dinh-luat-ohm-dien-tro-day',
      },
      {
        id: 'sec-vl8-dien-do-u-i',
        heading: '3. Đo Cường độ dòng điện ($I$) và Hiệu điện thế ($U$)',
        body: 'Hai đại lượng định lượng cốt lõi của mạch điện được đo bằng Ampe kế và Vôn kế theo quy tắc nghiêm ngặt:\n- **Cường độ dòng điện ($I$)**: đặc trưng cho độ mạnh yếu của dòng điện, đơn vị **Ampe ($\\text{A}$)** hoặc miliampe ($1\\text{ A} = 1000\\text{ mA}$). Đo bằng **Ampe kế mắc NỐI TIẾP** với thiết bị cần đo, chốt $(+)$ nối về phía cực $(+)$ nguồn (tuyệt đối không mắc trực tiếp hai chốt Ampe kế vào hai cực nguồn điện vì sẽ đoản mạch cháy thiết bị!).\n- **Hiệu điện thế ($U$)**: đặc trưng cho khả năng sinh dòng điện của nguồn, đơn vị **Vôn ($\\text{V}$)** ($1\\text{ kV} = 1000\\text{ V}$, $1\\text{ V} = 1000\\text{ mV}$). Đo bằng **Vôn kế mắc SONG SONG** với hai đầu thiết bị hoặc hai cực nguồn, chốt $(+)$ nối về phía cực $(+)$ nguồn.\n- **An toàn phòng thí nghiệm**: Chỉ sử dụng nguồn điện dưới $40\\text{ V}$ khi thực hành.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo 4 chữ nhớ không bao giờ sai cách mắc dụng cụ đo',
            content: '**"Ampe Nối tiếp – Vôn kế Song song"**, và cả hai đều phải nối **chốt $(+)$ về phía cực dương $(+)$** của nguồn điện!',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép đại lượng, đơn vị và dụng cụ đo điện lớp 8 chuẩn xác',
          pairs: [
            { left: 'Cường độ dòng điện $I$', right: 'Đơn vị $\\text{A}$ ($1\\text{ A} = 1000\\text{ mA}$), đo bằng Ampe kế mắc nối tiếp' },
            { left: 'Hiệu điện thế $U$', right: 'Đơn vị $\\text{V}$ ($1\\text{ kV} = 1000\\text{ V}$), đo bằng Vôn kế mắc song song' },
            { left: 'Mạ đồng lên chiếc thìa sắt', right: 'Ứng dụng tác dụng hóa học của dòng điện' },
            { left: 'Cầu chì / Aptomat trong gia đình', right: 'Tự động ngắt mạch khi dòng điện tăng quá mức an toàn' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl8-dien-1',
        level: 'co_ban',
        title: 'Giải thích hiện tượng nhiễm điện khi cọ xát và quy đổi đơn vị $I, U$',
        problem: '(a) Khi cọ xát thanh nhựa sẫm màu vào mảnh vải len, thanh nhựa nhận thêm electron. Xác định dấu điện tích của thanh nhựa và mảnh vải len, cho biết chúng hút hay đẩy nhau.\n(b) Quy đổi: $I = 250\\text{ mA} = ?\\text{ A}$ và $U = 1{,}5\\text{ kV} = ?\\text{ V}$.',
        steps: [
          {
            title: 'Bước 1: Xác định điện tích của hai vật sau cọ xát',
            hint: 'Vật nhận thêm electron nhiễm điện âm; vật mất bớt electron nhiễm điện dương.',
            detail: 'Thanh nhựa nhận thêm electron $\\implies$ nhiễm điện **âm ($-$)**. Mảnh vải len mất bớt electron sang thanh nhựa $\\implies$ nhiễm điện **dương ($+$)**.',
          },
          {
            title: 'Bước 2: Xác định tương tác điện giữa chúng',
            hint: 'Trái dấu hút nhau, cùng dấu đẩy nhau.',
            detail: 'Vì mang điện tích trái dấu nên thanh nhựa và mảnh vải len **hút nhau**.',
          },
          {
            title: 'Bước 3: Quy đổi đơn vị dòng điện và điện áp',
            hint: '$1\\text{ A} = 1000\\text{ mA}$; $1\\text{ kV} = 1000\\text{ V}$.',
            detail: '$250\\text{ mA} = \\frac{250}{1000} = 0{,}25\\text{ A}$; $\\quad 1{,}5\\text{ kV} = 1{,}5 \\cdot 1000 = 1500\\text{ V}$.',
          },
        ],
        finalAnswer: '(a) Nhựa âm ($-$), len dương ($+$), hút nhau; (b) $I = 0{,}25\\text{ A}$ và $U = 1500\\text{ V}$.',
      },
      {
        id: 'ex-vl8-dien-2',
        level: 'van_dung',
        title: 'Thiết kế sơ đồ đo cường độ dòng điện và hiệu điện thế trên bóng đèn',
        problem: 'Cho $1$ nguồn pin $6\\text{ V}$, $1$ bóng đèn, $1$ công tắc, $1$ Ampe kế và $1$ Vôn kế. Mô tả cách mắc đúng để đồng thời đo được cường độ dòng điện qua đèn và hiệu điện thế hai đầu bóng đèn, và chỉ rõ chuyện gì xảy ra nếu mắc nhầm Vôn kế nối tiếp trong mạch.',
        steps: [
          {
            title: 'Bước 1: Mắc mạch chính nối tiếp nguồn – công tắc – bóng đèn – Ampe kế',
            hint: 'Ampe kế phải nối tiếp trên mạch chính để toàn bộ dòng qua đèn cũng đi qua Ampe kế.',
            detail: 'Nối cực $(+)$ nguồn $\\to$ công tắc $\\to$ chốt $(+)$ Ampe kế $\\to$ chốt $(-)$ Ampe kế $\\to$ bóng đèn $\\to$ cực $(-)$ nguồn.',
          },
          {
            title: 'Bước 2: Mắc Vôn kế song song với hai đầu bóng đèn',
            hint: 'Chốt $(+)$ của Vôn kế nối với đầu đèn phía cực $(+)$ nguồn.',
            detail: 'Đấu $2$ đầu Vôn kế song song trực tiếp vào $2$ cực của bóng đèn (chốt $+$ về phía cực $+$ nguồn).',
          },
          {
            title: 'Bước 3: Giải thích hậu quả nếu mắc nhầm Vôn kế nối tiếp',
            hint: 'Vôn kế có điện trở trong cực lớn.',
            detail: 'Nếu mắc nối tiếp Vôn kế vào mạch chính, điện trở khổng lồ của Vôn kế chặn hầu hết dòng điện làm đèn không sáng và Ampe kế gần như chỉ $0\\text{ A}$.',
          },
        ],
        finalAnswer: 'Ampe kế mắc nối tiếp với đèn, Vôn kế mắc song song hai đầu đèn (chốt $+$ về phía cực $+$ nguồn).',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl8-dien-1',
        kind: 'single_choice',
        question: 'Về mặt bản chất vi mô, một vật ban đầu trung hòa về điện trở thành vật **nhiễm điện dương** là do:',
        options: [
          'Nhận thêm các electron từ vật khác',
          'Nhận thêm các proton từ vật khác',
          'Mất bớt các proton sang vật khác',
          'Mất bớt các electron sang vật khác',
        ],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Nhận thêm electron làm vật nhiễm điện âm.',
          'Sai: Proton gắn chặt trong hạt nhân không tự di chuyển khi cọ xát.',
          'Sai: Hạt nhân không bị mất proton trong hiện tượng tĩnh điện.',
          'Chính xác! Mất bớt electron mang điện âm khiến tổng điện tích dương lớn hơn điện tích âm $\\implies$ vật nhiễm điện dương.',
        ],
      },
      {
        id: 'cp-vl8-dien-2',
        kind: 'true_false_4',
        question: 'Xét mạch điện và cách đo đại lượng điện ở Vật lí 8. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Ampe kế dùng để đo cường độ dòng điện và phải được mắc nối tiếp vào đoạn mạch cần đo, chốt $(+)$ về phía cực $(+)$ nguồn.',
            isTrue: true,
            explanation: 'Đúng: Mắc nối tiếp để đo toàn bộ cường độ dòng chạy qua nhánh mạch.',
          },
          {
            label: 'b',
            text: 'Chiều quy ước của dòng điện trong mạch kín đi từ cực âm ($-$) qua dây dẫn và bóng đèn đến cực dương ($+$) của nguồn.',
            isTrue: false,
            explanation: 'Sai: Chiều quy ước của dòng điện đi từ **cực dương ($+$)** qua mạch ngoài đến **cực âm ($-$)** của nguồn.',
          },
          {
            label: 'c',
            text: 'Mạ vàng, mạ đồng lên bề mặt đồ trang sức là ứng dụng của tác dụng hóa học của dòng điện.',
            isTrue: true,
            explanation: 'Đúng: Dòng điện tách ion kim loại trong dung dịch muối bám đều lên vật cần mạ.',
          },
          {
            label: 'd',
            text: 'Trong phòng thí nghiệm học sinh, chỉ được dùng nguồn điện có hiệu điện thế dưới $40\\text{ V}$ để bảo đảm an toàn.',
            isTrue: true,
            explanation: 'Đúng: Điện áp dưới $40\\text{ V}$ là giới hạn an toàn tiêu chuẩn cho thực hành thí nghiệm phổ thông.',
          },
        ],
      },
      {
        id: 'cp-vl8-dien-3',
        kind: 'short_answer',
        question: 'Một mạch điện có cường độ dòng điện đo được là $0{,}45\\text{ A}$. Giá trị đó bằng bao nhiêu miliampe ($\\text{mA}$)?',
        acceptedAnswers: ['450', '450 mA', '450mA'],
        unit: 'mA',
        explanation: 'Vì $1\\text{ A} = 1000\\text{ mA}$ nên $0{,}45\\text{ A} = 0{,}45 \\cdot 1000 = 450\\text{ mA}$.',
      },
      {
        id: 'cp-vl8-dien-4',
        kind: 'matching',
        question: 'Ghép mỗi thiết bị điện với tác dụng chính của dòng điện được ứng dụng:',
        pairs: [
          { left: 'Bàn là điện, bếp điện', right: 'Tác dụng nhiệt của dòng điện' },
          { left: 'Đèn LED chiếu sáng, bút thử điện', right: 'Tác dụng phát sáng của dòng điện' },
          { left: 'Bể mạ điện công nghiệp', right: 'Tác dụng hóa học của dòng điện' },
          { left: 'Máy tạo nhịp tim trong y tế', right: 'Tác dụng sinh lí của dòng điện' },
        ],
        explanation: 'Dòng điện không nhìn thấy trực tiếp bằng mắt thường, ta nhận biết sự tồn tại của nó thông qua 4 tác dụng trên (cùng tác dụng từ).',
      },
    ],
    flashcards: [
      { id: 'fc-vl8-dien-1', front: 'Giải thích nhiễm điện âm và nhiễm điện dương theo electron?', back: 'Nhận thêm electron $\\to$ nhiễm điện âm ($-$); mất bớt electron $\\to$ nhiễm điện dương ($+$).', tag: 'Tĩnh điện' },
      { id: 'fc-vl8-dien-2', front: 'Quy ước chiều dòng điện trong mạch kín?', back: 'Từ **cực dương ($+$)** của nguồn qua dây dẫn và thiết bị tiêu thụ về **cực âm ($-$)** của nguồn.', tag: 'Mạch điện' },
      { id: 'fc-vl8-dien-3', front: 'Cách mắc chuẩn Ampe kế và Vôn kế trong mạch điện?', back: 'Ampe kế mắc **nối tiếp**, Vôn kế mắc **song song**; cả hai đều nối chốt $(+)$ về phía cực $(+)$ nguồn.', tag: 'Đo lường' },
      { id: 'fc-vl8-dien-4', front: 'Kể tên 4 tác dụng chính của dòng điện học ở Vật lí 8?', back: 'Tác dụng nhiệt, tác dụng phát sáng, tác dụng hóa học và tác dụng sinh lí (ngoài ra còn tác dụng từ).', tag: 'Tác dụng' },
    ],
    keyTakeaways: [
      'Nhiễm điện do cọ xát có bản chất là sự dịch chuyển electron giữa hai vật; cùng dấu đẩy nhau, khác dấu hút nhau.',
      'Dòng điện là dòng chuyển dời có hướng của các hạt mang điện, có chiều quy ước từ cực $+$ qua mạch ngoài về cực $-$.',
      'Cầu chì, Aptomat bảo vệ mạch khỏi quá tải/ngắn mạch; nhận biết dòng điện qua tác dụng nhiệt, phát sáng, hóa học, sinh lí.',
      'Luôn mắc Ampe kế nối tiếp (đo $I$, đơn vị $\\text{A}$) và Vôn kế song song (đo $U$, đơn vị $\\text{V}$), đúng cực $(+)$ – $(-)$.',
    ],
    practiceExamTopic: 'Nhiễm điện, Mạch điện cơ bản, Tác dụng dòng điện và Đo U – I',
    relatedLabIds: [
      'vat-li-9-dinh-luat-ohm-dien-tro-day',
      'vat-li-9-mach-noi-tiep-song-song-chia-ap',
      'vat-li-11-dinh-luat-ohm-toan-mach',
    ],
  },
  {
    id: 'cur-vatli-08-nhiet-hoc-noi-nang-truyen-nhiet-no-vi-nhiet',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Nhiệt học',
    chapterOrder: 4,
    lessonOrder: 1,
    title: 'Nhiệt học: Nội năng, Ba hình thức truyền nhiệt và Sự nở vì nhiệt',
    subtitle: 'Hiểu chuyển động nhiệt – nội năng, tính nhiệt lượng Q = mcΔt, phân biệt dẫn nhiệt – đối lưu – bức xạ nhiệt, hiệu ứng nhà kính và dị thường của nước ở 4°C',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['nội năng', 'truyền nhiệt', 'dẫn nhiệt', 'đối lưu', 'bức xạ nhiệt', 'sự nở vì nhiệt', 'nhiệt lượng', 'lớp 8'],
    warmup: {
      hookQuestion: 'Giữa Mặt Trời và Trái Đất là khoảng không gian chân không lạnh giá dài $150\\text{ triệu km}$ — vậy nhiệt lượng ấm áp từ Mặt Trời đã "bay" tới Trái Đất bằng cách nào?',
      realWorldContext: 'Không khí không tồn tại ngoài vũ trụ nên không thể dẫn nhiệt hay đối lưu; năng lượng từ Mặt Trời truyền thẳng qua chân không bằng **bức xạ nhiệt**! Hiểu rõ 3 hình thức truyền nhiệt, nội năng và sự nở vì nhiệt giải thích cả khe hở đường ray tàu hỏa lẫn hiện tượng băng nổi giúp cá sống sót qua mùa đông.',
      quickTakeaway: '**Nội năng** là tổng động năng và thế năng các phân tử; nhiệt lượng $Q = mc\\Delta t$; truyền nhiệt gồm **dẫn nhiệt** (chất rắn), **đối lưu** (lỏng, khí), **bức xạ nhiệt** (cả chân không); độ nở vì nhiệt: **Khí $>$ Lỏng $>$ Rắn**, và nước có khối lượng riêng lớn nhất tại **$4^\\circ\\text{C}$**.',
    },
    sections: [
      {
        id: 'sec-vl8-nhiet-noi-nang',
        heading: '1. Chuyển động nhiệt, Nội năng và Công thức tính Nhiệt lượng',
        body: 'Các nguyên tử, phân tử cấu tạo nên mọi vật luôn chuyển động hỗn loạn không ngừng (chứng minh bởi **Thí nghiệm Brown** 1827 quan sát hạt phấn hoa rung giật liên tục trong nước). Nhiệt độ càng cao, các hạt chuyển động càng nhanh.\n\n**Nội năng** của vật là tổng **động năng** (do chuyển động nhiệt) và **thế năng** (do tương tác giữa các phân tử). Khi đun nóng vật, tốc độ phân tử tăng làm nội năng tăng; phần năng lượng nhiệt truyền vào hay tỏa ra gọi là **nhiệt lượng $Q$**.',
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức tính Nhiệt lượng thu vào hoặc tỏa ra',
            content: '$$Q = m \\cdot c \\cdot \\Delta t = m \\cdot c \\cdot (t_2 - t_1) \\quad (\\text{J})$$ Với $m$ là khối lượng ($\\text{kg}$), $c$ là nhiệt dung riêng ($\\text{J/(kg}\\cdot\\text{K)}$ — nước $4200$, nhôm $880$, sắt $460$, đồng $380$), $\\Delta t$ là độ biến thiên nhiệt độ ($^\\circ\\text{C}$ hoặc $\\text{K}$).',
            copyableFormula: 'Q = m \\cdot c \\cdot \\Delta t',
          },
        ],
        embeddedLabId: 'vat-li-6-nhiet-luong-can-bang-nhiet',
      },
      {
        id: 'sec-vl8-nhiet-truyen-nhiet',
        heading: '2. Ba hình thức truyền nhiệt và Hiệu ứng nhà kính',
        body: 'Năng lượng nhiệt luôn tự truyền từ vật có nhiệt độ cao sang vật có nhiệt độ thấp hơn qua $3$ cơ chế khác nhau:',
        comparisonTable: {
          headers: ['Hình thức truyền nhiệt', 'Cơ chế vật lí', 'Môi trường chính', 'Ví dụ tiêu biểu'],
          rows: [
            ['**Dẫn nhiệt**', 'Truyền trực tiếp qua va chạm giữa các hạt kế cận', 'Chủ yếu ở **chất rắn** (kim loại dẫn nhiệt tốt nhất)', 'Đầu kia của thìa inox nóng lên khi nhúng vào bát canh nóng'],
            ['**Đối lưu**', 'Truyền bằng các dòng chất lưu nóng nổi lên – lạnh chìm xuống', 'Hình thức chính ở **chất lỏng và chất khí**', 'Đun nước trong nồi từ đáy; lắp điều hòa trên cao'],
            ['**Bức xạ nhiệt**', 'Truyền bằng các tia nhiệt đi thẳng', 'Truyền được **trong cả chân không**', 'Mặt Trời sưởi ấm Trái Đất; vật sẫm màu xù xì hấp thụ nhiệt tốt hơn'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Hiệu ứng nhà kính và Biến đổi khí hậu',
            content: 'Các khí nhà kính như $\\text{CO}_2$, $\\text{CH}_4$ trong khí quyển hấp thụ bức xạ nhiệt tỏa ra từ bề mặt Trái Đất và phản xạ ngược lại giữ ấm hành tinh. Tuy nhiên khi đốt quá nhiều nhiên liệu hóa thạch làm nồng độ $\\text{CO}_2$ tăng cao, Trái Đất nóng lên bất thường gây biến đổi khí hậu.',
          },
        ],
      },
      {
        id: 'sec-vl8-nhiet-no-vi-nhiet',
        heading: '3. Sự nở vì nhiệt của các chất và Dị thường của nước ở $4^\\circ\\text{C}$',
        body: 'Nhìn chung các chất rắn, lỏng, khí đều **nở ra khi nóng lên và co lại khi lạnh đi**. Ở cùng một độ tăng nhiệt độ, thứ tự độ nở giảm dần là: **Chất khí $>$ Chất lỏng $>$ Chất rắn**.\n\n- **Ứng dụng**: Nhiệt kế chất lỏng, khinh khí cầu, **băng kép** (hai thanh kim loại có độ nở khác nhau gắn chặt giúp tự động đóng ngắt bàn là, chuông báo cháy).\n- **Phòng tránh tác hại**: Sự nở vì nhiệt bị ngăn cản sinh ra lực cực lớn, nên phải chừa **khe hở giữa hai thanh ray tàu hỏa**, lắp gối đỡ con lăn đầu cầu thép và làm **đoạn ống uốn cong** trên đường ống dẫn hơi nóng.\n- **Dị thường của nước ($0^\\circ\\text{C} \\to 4^\\circ\\text{C}$)**: Khi nóng từ $0^\\circ\\text{C}$ lên $4^\\circ\\text{C}$, nước lại **co lại** thay vì nở ra! Do đó nước có **khối lượng riêng lớn nhất tại $4^\\circ\\text{C}$** — mùa đông lớp nước $4^\\circ\\text{C}$ chìm xuống đáy còn lớp băng nhẹ nổi lên trên cách nhiệt giúp sinh vật dưới hồ vẫn sống sót!',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy hỏi nhiệt độ nước có khối lượng riêng lớn nhất (chọn nhầm $0^\\circ\\text{C}$!)',
            content: 'Nước đạt khối lượng riêng cực đại ($1000\\text{ kg/m}^3$) ở đúng **$4^\\circ\\text{C}$**, KHÔNG phải $0^\\circ\\text{C}$! Nước đá ở $0^\\circ\\text{C}$ nở thể tích hơn nước lỏng nên nhẹ hơn ($\\approx 920\\text{ kg/m}^3$) và nổi trên mặt nước.',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép hiện tượng nhiệt học với đúng hình thức hoặc quy luật vật lí',
          pairs: [
            { left: 'Chảo nhôm truyền nhiệt nhanh từ bếp vào thức ăn', right: 'Dẫn nhiệt trong chất rắn (kim loại)' },
            { left: 'Khói hương bay lên cao và máy lạnh gắn sát trần nhà', right: 'Đối lưu trong chất khí' },
            { left: 'Nhiệt từ Mặt Trời xuyên qua khoảng không vũ trụ', right: 'Bức xạ nhiệt (truyền được trong chân không)' },
            { left: 'Băng kép uốn cong tự ngắt điện bàn là khi đủ nóng', right: 'Hai kim loại khác nhau nở vì nhiệt khác nhau' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl8-nhiet-1',
        level: 'co_ban',
        title: 'Tính nhiệt lượng cần thiết để đun sôi ấm nước nhôm',
        problem: 'Đun sôi $2\\text{ kg}$ nước đựng trong một ấm nhôm khối lượng $0{,}5\\text{ kg}$ từ nhiệt độ $20^\\circ\\text{C}$ lên $100^\\circ\\text{C}$. Biết $c_{\\text{nước}} = 4200\\text{ J/(kg}\\cdot\\text{K)}$ và $c_{\\text{nhôm}} = 880\\text{ J/(kg}\\cdot\\text{K)}$. Tính tổng nhiệt lượng cần cung cấp (bỏ qua mất nhiệt ra môi trường).',
        steps: [
          {
            title: 'Bước 1: Tính độ tăng nhiệt độ $\\Delta t$',
            hint: '$\\Delta t = t_2 - t_1$.',
            detail: '$\\Delta t = 100 - 20 = 80^\\circ\\text{C}$ (bằng $80\\text{ K}$).',
          },
          {
            title: 'Bước 2: Tính nhiệt lượng riêng của nước và của ấm nhôm',
            hint: 'Dùng $Q = mc\\Delta t$ cho từng vật.',
            detail: '$Q_{\\text{nước}} = 2 \\cdot 4200 \\cdot 80 = 672\\,000\\text{ J}$. $Q_{\\text{nhôm}} = 0{,}5 \\cdot 880 \\cdot 80 = 35\\,200\\text{ J}$.',
          },
          {
            title: 'Bước 3: Cộng tổng nhiệt lượng cần cung cấp',
            hint: '$Q_{\\text{tổng}} = Q_{\\text{nước}} + Q_{\\text{nhôm}}$.',
            detail: '$Q_{\\text{tổng}} = 672\\,000 + 35\\,200 = 707\\,200\\text{ J} = 707{,}2\\text{ kJ}$.',
          },
        ],
        finalAnswer: 'Tổng nhiệt lượng cần cung cấp là $707\\,200\\text{ J}$ ($707{,}2\\text{ kJ}$).',
      },
      {
        id: 'ex-vl8-nhiet-2',
        level: 'van_dung',
        title: 'Giải thích thiết kế phích giữ nhiệt (bình thủy) bằng 3 cơ chế truyền nhiệt',
        problem: 'Ruột phích nước nóng có cấu tạo gồm: $2$ lớp thủy tinh ngăn cách bởi lớp chân không ở giữa, mặt trong tráng bạc sáng bóng và nút đậy bằng xốp/nhựa kín. Giải thích cách phích ngăn chặn cả $3$ hình thức truyền nhiệt.',
        steps: [
          {
            title: 'Bước 1: Ngăn dẫn nhiệt',
            hint: 'Thủy tinh và nút xốp dẫn nhiệt tốt hay kém? Lớp chân không có dẫn nhiệt không?',
            detail: 'Lớp **chân không** giữa hai thành thủy tinh không có phân tử khí nên chặn đứng **dẫn nhiệt** (cùng thủy tinh và nút xốp dẫn nhiệt rất kém).',
          },
          {
            title: 'Bước 2: Ngăn đối lưu',
            hint: 'Nút đậy kín và lớp chân không ngăn dòng khí nào?',
            detail: 'Nút đậy kín ngăn hơi nước nóng thoát lên tạo dòng **đối lưu** ra ngoài không khí; lớp chân không cũng không có chất lưu để đối lưu.',
          },
          {
            title: 'Bước 3: Ngăn bức xạ nhiệt',
            hint: 'Bề mặt sáng bóng như gương bạc có đặc tính gì với tia nhiệt?',
            detail: 'Lớp **tráng bạc sáng bóng** phản xạ ngược các tia **bức xạ nhiệt** trở lại lòng phích, giảm tối đa thất thoát nhiệt!',
          },
        ],
        finalAnswer: 'Chân không & nút xốp chặn dẫn nhiệt và đối lưu; lớp tráng bạc sáng bóng phản xạ chặn bức xạ nhiệt.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl8-nhiet-1',
        kind: 'single_choice',
        question: 'Hình thức truyền nhiệt chủ yếu xảy ra trong chất rắn (như thanh đồng, đáy nồi inox) là:',
        options: ['Dẫn nhiệt', 'Đối lưu', 'Bức xạ nhiệt', 'Bay hơi'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Trong chất rắn, các hạt dao động tại chỗ và truyền trực tiếp động năng qua va chạm — đó là dẫn nhiệt.',
          'Sai: Đối lưu là hình thức truyền nhiệt chủ yếu ở chất lỏng và chất khí.',
          'Sai: Bức xạ nhiệt truyền bằng tia nhiệt trong không khí và chân không.',
          'Sai: Bay hơi là quá trình chuyển thể, không phải 1 trong 3 hình thức truyền nhiệt cơ bản.',
        ],
      },
      {
        id: 'cp-vl8-nhiet-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nhận định về Nhiệt học lớp 8:',
        statements: [
          {
            label: 'a',
            text: 'Nội năng của một vật là tổng động năng và thế năng của các nguyên tử, phân tử cấu tạo nên vật.',
            isTrue: true,
            explanation: 'Đúng: Đây là định nghĩa chuẩn xác của nội năng.',
          },
          {
            label: 'b',
            text: 'Ở cùng một độ tăng nhiệt độ, chất rắn nở vì nhiệt nhiều hơn chất lỏng và chất khí.',
            isTrue: false,
            explanation: 'Sai: Thứ tự độ nở đúng là **Chất khí $>$ Chất lỏng $>$ Chất rắn**.',
          },
          {
            label: 'c',
            text: 'Nước có khối lượng riêng lớn nhất ở nhiệt độ $4^\\circ\\text{C}$.',
            isTrue: true,
            explanation: 'Đúng: Trong khoảng $0^\\circ\\text{C} \\to 4^\\circ\\text{C}$ nước co lại khi nóng lên nên đặc nhất tại $4^\\circ\\text{C}$.',
          },
          {
            label: 'd',
            text: 'Vật có bề mặt xù xì và màu tối sẫm hấp thụ tia bức xạ nhiệt tốt hơn vật có bề mặt nhẵn bóng, màu sáng.',
            isTrue: true,
            explanation: 'Đúng: Vì vậy mùa hè mặc áo sáng màu sẽ mát hơn mặc áo đen sẫm ngoài trời nắng.',
          },
        ],
      },
      {
        id: 'cp-vl8-nhiet-3',
        kind: 'short_answer',
        question: 'Cần cung cấp nhiệt lượng bằng bao nhiêu kilôjun ($\\text{kJ}$) để đun $1\\text{ kg}$ nước ($c = 4200\\text{ J/(kg}\\cdot\\text{K)}$) tăng thêm $50^\\circ\\text{C}$?',
        acceptedAnswers: ['210', '210 kJ', '210kJ'],
        unit: 'kJ',
        explanation: '$Q = mc\\Delta t = 1 \\cdot 4200 \\cdot 50 = 210\\,000\\text{ J} = 210\\text{ kJ}$.',
      },
      {
        id: 'cp-vl8-nhiet-4',
        kind: 'matching',
        question: 'Ghép mỗi hiện tượng / giải pháp kĩ thuật với nguyên nhân nhiệt học đúng:',
        pairs: [
          { left: 'Khe hở giữa hai đầu thanh ray đường sắt', right: 'Phòng tránh lực ép làm cong ray khi trời nắng nở vì nhiệt' },
          { left: 'Lắp máy điều hòa không khí ở sát trần nhà', right: 'Tận dụng đối lưu: khí lạnh nặng chìm xuống làm mát cả phòng' },
          { left: 'Hạt phấn hoa chuyển động hỗn loạn trong nước', right: 'Thí nghiệm Brown chứng tỏ phân tử nước chuyển động nhiệt không ngừng' },
          { left: 'Lớp băng nổi trên mặt hồ giữ nước đáy ở $4^\\circ\\text{C}$', right: 'Sự nở dị thường của nước trong khoảng $0^\\circ\\text{C} \\to 4^\\circ\\text{C}$' },
        ],
        explanation: 'Hiểu sâu bản chất vi mô và 3 cơ chế truyền nhiệt giúp giải thích trọn vẹn các hiện tượng nhiệt trong tự nhiên và đời sống.',
      },
    ],
    flashcards: [
      { id: 'fc-vl8-nhiet-1', front: 'Định nghĩa Nội năng của một vật?', back: 'Là tổng **động năng** (chuyển động nhiệt) và **thế năng** (tương tác phân tử) của tất cả các nguyên tử, phân tử cấu tạo nên vật.', tag: 'Nội năng' },
      { id: 'fc-vl8-nhiet-2', front: '3 hình thức truyền nhiệt và môi trường đặc trưng của mỗi loại?', back: '**Dẫn nhiệt** (chất rắn), **Đối lưu** (chất lỏng & khí), **Bức xạ nhiệt** (cả chân không).', tag: 'Truyền nhiệt' },
      { id: 'fc-vl8-nhiet-3', front: 'So sánh độ nở vì nhiệt của 3 thể Rắn, Lỏng, Khí?', back: '**Khí $>$ Lỏng $>$ Rắn** (ở cùng độ tăng nhiệt độ).', tag: 'Sự nở nhiệt' },
      { id: 'fc-vl8-nhiet-4', front: 'Nước có khối lượng riêng lớn nhất ở nhiệt độ nào?', back: 'Tại **$4^\\circ\\text{C}$** (từ $0^\\circ\\text{C} \\to 4^\\circ\\text{C}$ nước co lại bất thường khi nóng lên).', tag: 'Bẫy thi' },
    ],
    keyTakeaways: [
      'Nhiệt độ càng cao, phân tử chuyển động nhiệt càng nhanh và nội năng của vật càng lớn; nhiệt lượng tính bằng $Q = mc\\Delta t$.',
      'Nhiệt truyền qua $3$ hình thức: dẫn nhiệt (rắn), đối lưu (lỏng, khí) và bức xạ nhiệt (truyền được trong chân không).',
      'Các chất nở ra khi nóng lên theo thứ tự Khí $>$ Lỏng $>$ Rắn; cần tính đến sự nở nhiệt trong thiết kế cầu đường và băng kép.',
      'Nước có tính dị thường trong khoảng $0^\\circ\\text{C} \\to 4^\\circ\\text{C}$ và đạt khối lượng riêng cực đại tại $4^\\circ\\text{C}$.',
    ],
    practiceExamTopic: 'Nội năng, Truyền nhiệt, Nhiệt lượng và Sự nở vì nhiệt',
    relatedLabIds: [
      'vat-li-6-nhiet-luong-can-bang-nhiet',
      'vat-li-12-nguyen-li-i-nhiet-dong-luc-hoc',
      'vat-li-12-dong-hoc-phan-tu-van-toc-rms',
    ],
  },

  // =========================================================================
  // LỚP 9 (4 CHUYÊN ĐỀ MỚI — ĐIỆN HỌC ĐÃ LÀM GIÀU TRONG vatLi.ts)
  // =========================================================================
  {
    id: 'cur-vatli-09-nang-luong-co-hoc-cong-cong-suat',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Năng lượng cơ học',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Năng lượng cơ học: Động năng, Thế năng, Công cơ học và Công suất',
    subtitle: 'Phân biệt khi nào có/không có công cơ học, tính A = F·s, công suất P = A/t = F·v, động năng – thế năng và giải thích vì sao ô tô leo dốc phải đi số thấp',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['công cơ học', 'công suất', 'động năng', 'thế năng', 'cơ năng', 'lớp 9'],
    warmup: {
      hookQuestion: 'Một vận động viên cử tạ gồng hết sức giữ quả tạ nặng $150\\text{ kg}$ đứng yên trên cao suốt $10\\text{ giây}$ mệt rã rời — nhưng theo Vật lí học, anh ta đã thực hiện bao nhiêu Jun công cơ học?',
      realWorldContext: 'Đúng bằng **$0\\text{ J}$**! Trong Vật lí, chỉ có công cơ học khi vừa có lực tác dụng vừa làm vật **dịch chuyển** theo phương không vuông góc với lực. Hiểu chuẩn Công ($A = F \\cdot s$), Công suất ($P = A/t = F \\cdot v$) và Cơ năng giúp bạn giải thích cả động cơ thang máy, đập thủy điện lẫn hộp số ô tô!',
      quickTakeaway: 'Công cơ học $A = F \\cdot s$ ($\\text{J}$); Công suất $P = \\frac{A}{t} = F \\cdot v$ ($\\text{W}$, $1\\text{ HP} \\approx 736\\text{ W}$); Cơ năng $W = W_{\\text{đ}} + W_t = \\frac{1}{2}mv^2 + mgh$.',
    },
    sections: [
      {
        id: 'sec-vl9-cong-co-hoc',
        heading: '1. Công cơ học: Điều kiện có công và Các trường hợp công bằng 0',
        body: 'Để có **công cơ học** bắt buộc phải thỏa mãn đồng thời $2$ điều kiện: (1) Có **lực tác dụng** vào vật và (2) Vật **dịch chuyển** theo phương không vuông góc với phương của lực.\n\n- **Hai trường hợp công bằng $0$ ($A = 0$)**: (a) Có lực rất lớn nhưng vật không dịch chuyển ($s = 0$, như đẩy bức tường, giữ tạ đứng yên); (b) Phương của lực **vuông góc** với phương chuyển động (ví dụ trọng lực hướng xuống không sinh công khi hòn bi lăn ngang trên mặt bàn phẳng).',
        callouts: [
          {
            kind: 'formula',
            title: 'Công cơ học, Công suất và Liên hệ với Vận tốc ($P = F \\cdot v$)',
            content: '$$A = F \\cdot s \\; (\\text{J} = \\text{N}\\cdot\\text{m}), \\qquad \\mathcal{P} = \\frac{A}{t} = F \\cdot v \\; (\\text{W} = \\text{J/s})$$ Quy đổi phổ biến: $1\\text{ kJ} = 1000\\text{ J}$, $1\\text{ MJ} = 10^6\\text{ J}$, $1\\text{ kW} = 1000\\text{ W}$, $1\\text{ HP (mã lực)} \\approx 736\\text{ W}$.',
            copyableFormula: 'A = F \\cdot s, \\quad \\mathcal{P} = \\frac{A}{t} = F \\cdot v',
          },
          {
            kind: 'intuition',
            title: 'Vì sao ô tô leo dốc cao phải chuyển về số thấp?',
            content: 'Với công suất tối đa $\\mathcal{P} = F \\cdot v$ của động cơ là hữu hạn, khi chuyển về số thấp để giảm tốc độ $v$, lực kéo $F = \\frac{\\mathcal{P}}{v}$ sẽ **tăng lên rất lớn** giúp xe thắng được thành phần trọng lực kéo tụt xuống dốc!',
          },
        ],
      },
      {
        id: 'sec-vl9-dong-the-co-nang',
        heading: '2. Động năng, Thế năng trọng trường và Định luật Bảo toàn cơ năng',
        body: 'Năng lượng cơ học (**Cơ năng $W$**) của một vật là tổng của **Động năng** (do chuyển động) và **Thế năng trọng trường** (do độ cao so với mốc thế năng). Khi vật chuyển động chỉ chịu tác dụng của trọng lực (bỏ qua ma sát, lực cản), động năng và thế năng chuyển hóa qua lại cho nhau nhưng **tổng cơ năng được bảo toàn** ($W = W_{\\text{đ}} + W_t = \\text{hằng số}$).',
        comparisonTable: {
          headers: ['Đại lượng cơ học', 'Biểu thức tính (SI)', 'Đơn vị', 'Ý nghĩa vật lí'],
          rows: [
            ['Động năng $W_{\\text{đ}}$', '$W_{\\text{đ}} = \\frac{1}{2}mv^2$', 'Jun ($\\text{J}$)', 'Tỉ lệ với khối lượng $m$ và **bình phương tốc độ** $v^2$'],
            ['Thế năng trọng trường $W_t$', '$W_t = P \\cdot h = 10mh$', 'Jun ($\\text{J}$)', 'Tỉ lệ với trọng lượng $P$ và độ cao $h$ so với mốc'],
            ['Công cơ học $A$', '$A = F \\cdot s$', 'Jun ($\\text{J}$)', 'Số đo phần năng lượng được truyền qua tác dụng lực'],
            ['Công suất $\\mathcal{P}$', '$\\mathcal{P} = \\frac{A}{t} = F \\cdot v$', 'Oát ($\\text{W}$)', 'Tốc độ thực hiện công trong $1\\text{ giây}$ (khả năng làm việc nhanh hay chậm)'],
          ],
        },
        embeddedLabId: 'vat-li-11-nang-luong-luc-cang-day-con-lac-don',
      },
      {
        id: 'sec-vl9-cong-suat-ung-dung',
        heading: '3. Ý nghĩa Công suất máy móc và Ứng dụng Đập thủy điện – Thang máy',
        body: 'Động cơ ghi $1000\\text{ W}$ nghĩa là mỗi giây nó thực hiện được một công là $1000\\text{ J}$. Trong gia đình, các thiết bị gia nhiệt (bình nóng lạnh $> 2000\\text{ W}$, bếp điện, bàn là $1000\\text{ W}$) luôn có công suất lớn gấp hàng chục lần quạt điện ($50\\text{ W}$) hay đèn LED ($15\\text{ W}$). Ở nhà máy thủy điện, người ta xây **đập thật cao** để tăng độ cao cột nước $h$, qua đó tăng mạnh thế năng $W_t = mgh$ và công suất phát điện.',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy tăng tốc độ gấp đôi tưởng động năng chỉ tăng gấp đôi!',
            content: 'Vì $W_{\\text{đ}} = \\frac{1}{2}mv^2$ phụ thuộc vào **bình phương tốc độ**, nên khi xe tăng tốc từ $40\\text{ km/h}$ lên $80\\text{ km/h}$ (gấp $2$ lần), động năng tăng tới **$2^2 = 4$ lần** — khiến quãng đường phanh và mức nguy hiểm khi va chạm tăng gấp $4$ lần!',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl9-cong-1',
        level: 'co_ban',
        title: 'Tính công và công suất tối thiểu của động cơ thang máy',
        problem: 'Một thang máy nâng tổng khối lượng $m = 500\\text{ kg}$ lên cao $h = 10\\text{ m}$ đều trong thời gian $t = 20\\text{ s}$ (lấy $g = 10\\text{ m/s}^2$). Tính công thực hiện và công suất tối thiểu của động cơ thang máy theo $\\text{W}$ và $\\text{kW}$.',
        steps: [
          {
            title: 'Bước 1: Tính lực nâng tối thiểu bằng trọng lượng $P$',
            hint: 'Để nâng đều, lực kéo $F = P = 10m$.',
            detail: '$F = 500 \\cdot 10 = 5000\\text{ N}$.',
          },
          {
            title: 'Bước 2: Tính công cơ học $A = F \\cdot h$',
            hint: 'Vật dịch chuyển lên cao $s = h = 10\\text{ m}$ cùng phương lực nâng.',
            detail: '$A = 5000 \\cdot 10 = 50\\,000\\text{ J} = 50\\text{ kJ}$.',
          },
          {
            title: 'Bước 3: Tính công suất $\\mathcal{P} = A / t$',
            hint: 'Chia công $A$ cho thời gian $t = 20\\text{ s}$.',
            detail: '$\\mathcal{P} = \\frac{50\\,000}{20} = 2500\\text{ W} = 2{,}5\\text{ kW}$.',
          },
        ],
        finalAnswer: '$A = 50\\,000\\text{ J}$ ($50\\text{ kJ}$) và $\\mathcal{P} = 2500\\text{ W}$ ($2{,}5\\text{ kW}$).',
      },
      {
        id: 'ex-vl9-cong-2',
        level: 'van_dung',
        title: 'Tính lực kéo của ô tô từ công suất động cơ và động năng của xe',
        problem: 'Một ô tô khối lượng $m = 1200\\text{ kg}$ chuyển động thẳng đều trên đường ngang với tốc độ $v = 72\\text{ km/h}$ nhờ động cơ có công suất có ích $\\mathcal{P} = 30\\text{ kW}$. Tính động năng của xe và độ lớn lực kéo của động cơ.',
        steps: [
          {
            title: 'Bước 1: Đổi tốc độ và công suất về đơn vị chuẩn SI',
            hint: '$72\\text{ km/h} = 72 / 3{,}6\\text{ m/s}$ và $30\\text{ kW} = 30\\,000\\text{ W}$.',
            detail: '$v = 20\\text{ m/s}$; $\\mathcal{P} = 30\\,000\\text{ W}$.',
          },
          {
            title: 'Bước 2: Tính động năng của ô tô',
            hint: 'Dùng $W_{\\text{đ}} = \\frac{1}{2}mv^2$.',
            detail: '$W_{\\text{đ}} = \\frac{1}{2} \\cdot 1200 \\cdot 20^2 = 240\\,000\\text{ J} = 240\\text{ kJ}$.',
          },
          {
            title: 'Bước 3: Tính lực kéo $F$ từ $\\mathcal{P} = F \\cdot v$',
            hint: '$F = \\frac{\\mathcal{P}}{v}$.',
            detail: '$F = \\frac{30\\,000}{20} = 1500\\text{ N}$.',
          },
        ],
        finalAnswer: 'Động năng $W_{\\text{đ}} = 240\\text{ kJ}$; lực kéo động cơ $F = 1500\\text{ N}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl9-cong-1',
        kind: 'single_choice',
        question: 'Trường hợp nào sau đây **CÓ** công cơ học được thực hiện?',
        options: [
          'Học sinh ngồi yên trên ghế đọc sách giáo khoa',
          'Võ sĩ cử tạ đang giữ chặt quả tạ đứng yên ở phía trên đầu',
          'Máy xúc đang tác dụng lực nâng gầu đất chuyển dời lên cao',
          'Quả bưởi nằm yên trên cành cây không rung lắc',
        ],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Không có sự dịch chuyển của vật dưới tác dụng lực.',
          'Sai: Có lực nâng nhưng quãng đường dịch chuyển $s = 0$ nên công bằng $0$.',
          'Chính xác! Máy xúc vừa tác dụng lực nâng vừa làm khối đất dịch chuyển lên cao, thỏa mãn đủ $2$ điều kiện.',
          'Sai: Quả bưởi đứng yên ($s = 0$).',
        ],
      },
      {
        id: 'cp-vl9-cong-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 phát biểu về Công, Công suất và Cơ năng:',
        statements: [
          {
            label: 'a',
            text: 'Máy A thực hiện công $500\\text{ J}$ trong $10\\text{ s}$, máy B thực hiện công $400\\text{ J}$ trong $5\\text{ s}$ thì công suất máy B lớn hơn máy A.',
            isTrue: true,
            explanation: 'Đúng: $\\mathcal{P}_A = 500/10 = 50\\text{ W} < \\mathcal{P}_B = 400/5 = 80\\text{ W}$.',
          },
          {
            label: 'b',
            text: 'Động cơ $2\\text{ mã lực (HP)}$ có công suất xấp xỉ $1472\\text{ W}$.',
            isTrue: true,
            explanation: 'Đúng: $1\\text{ HP} \\approx 736\\text{ W} \\implies 2\\text{ HP} \\approx 1472\\text{ W}$.',
          },
          {
            label: 'c',
            text: 'Khi khối lượng không đổi mà tốc độ vật tăng gấp $3$ lần thì động năng tăng gấp $3$ lần.',
            isTrue: false,
            explanation: 'Sai: $W_{\\text{đ}} = \\frac{1}{2}mv^2$ tỉ lệ với bình phương tốc độ nên tăng gấp $3^2 = 9$ lần!',
          },
          {
            label: 'd',
            text: 'Khi ô tô lên dốc dài, tài xế về số thấp để giảm tốc độ $v$ nhằm tăng lực kéo $F = \\mathcal{P}/v$.',
            isTrue: true,
            explanation: 'Đúng: Đây là ứng dụng trực tiếp của hệ thức $\\mathcal{P} = F \\cdot v$.',
          },
        ],
      },
      {
        id: 'cp-vl9-cong-3',
        kind: 'short_answer',
        question: 'Kéo đều một gầu nước có trọng lượng $50\\text{ N}$ từ giếng sâu $10\\text{ m}$ lên miệng giếng. Công cơ học thực hiện bằng bao nhiêu Jun ($\\text{J}$)?',
        acceptedAnswers: ['500', '500 J', '500J'],
        unit: 'J',
        explanation: '$A = P \\cdot h = 50 \\cdot 10 = 500\\text{ J}$.',
      },
      {
        id: 'cp-vl9-cong-4',
        kind: 'matching',
        question: 'Ghép mỗi công thức cơ năng – công suất với tên gọi chuẩn xác:',
        pairs: [
          { left: '$A = F \\cdot s$', right: 'Công cơ học ($1\\text{ J} = 1\\text{ N}\\cdot\\text{m}$)' },
          { left: '$\\mathcal{P} = \\frac{A}{t} = F \\cdot v$', right: 'Công suất ($1\\text{ W} = 1\\text{ J/s}$)' },
          { left: '$W_{\\text{đ}} = \\frac{1}{2}mv^2$', right: 'Động năng của vật chuyển động' },
          { left: '$W_t = P \\cdot h = 10mh$', right: 'Thế năng trọng trường ở độ cao $h$' },
        ],
        explanation: 'Bốn công thức này kết nối chặt chẽ giữa cơ học THCS và các định luật bảo toàn THPT.',
      },
    ],
    flashcards: [
      { id: 'fc-vl9-cong-1', front: 'Hai điều kiện bắt buộc để có công cơ học khác $0$?', back: 'Phải có lực tác dụng vào vật VÀ vật phải chuyển dời theo phương không vuông góc với phương của lực.', tag: 'Điều kiện' },
      { id: 'fc-vl9-cong-2', front: 'Ý nghĩa của thông số công suất $1000\\text{ W}$ ghi trên động cơ?', back: 'Trong mỗi $1\\text{ giây}$, động cơ có khả năng thực hiện được công cơ học bằng $1000\\text{ J}$.', tag: 'Công suất' },
      { id: 'fc-vl9-cong-3', front: 'Quy đổi $1\\text{ kJ}$, $1\\text{ MJ}$ và $1\\text{ HP}$ (mã lực)?', back: '$1\\text{ kJ} = 10^3\\text{ J}$; $1\\text{ MJ} = 10^6\\text{ J}$; $1\\text{ HP} \\approx 736\\text{ W}$.', tag: 'Đơn vị' },
      { id: 'fc-vl9-cong-4', front: 'Vì sao xây đập thủy điện càng cao thì công suất phát điện càng lớn?', back: 'Vì tăng độ cao cột nước $h$ làm tăng mạnh thế năng $W_t = mgh$, chuyển hóa thành động năng làm quay tuabin mạnh hơn.', tag: 'Ứng dụng' },
    ],
    keyTakeaways: [
      'Công cơ học $A = F \\cdot s$ ($\\text{J}$) chỉ khác $0$ khi vật dịch chuyển theo phương không vuông góc với lực.',
      'Công suất $\\mathcal{P} = A/t = F \\cdot v$ ($\\text{W}$) đo tốc độ sinh công; giảm $v$ để tăng lực kéo $F$ khi leo dốc.',
      'Động năng $W_{\\text{đ}} = \\frac{1}{2}mv^2$ tỉ lệ với bình phương tốc độ; thế năng $W_t = P \\cdot h$.',
      'Khi không có ma sát, tổng cơ năng $W = W_{\\text{đ}} + W_t$ được bảo toàn khi chuyển hóa giữa động năng và thế năng.',
    ],
    practiceExamTopic: 'Công cơ học, Công suất, Động năng và Thế năng',
    relatedLabIds: [
      'vat-li-11-nang-luong-luc-cang-day-con-lac-don',
      'vat-li-10-va-cham-dan-hoi-dong-luong',
    ],
  },
  {
    id: 'cur-vatli-09-quang-hoc-khuc-xa-thau-kinh-kinh-lup',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Ánh sáng và Quang học',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Quang học lớp 9: Khúc xạ, Phản xạ toàn phần, Lăng kính, Thấu kính và Kính lúp',
    subtitle: 'Làm chủ định luật Snell n₁ sin i = n₂ sin r, điều kiện phản xạ toàn phần trong cáp quang, tán sắc qua lăng kính, dựng ảnh thấu kính và số bội giác kính lúp',
    level: 'co_ban',
    estimatedMinutes: 23,
    tags: ['khúc xạ ánh sáng', 'phản xạ toàn phần', 'cáp quang', 'lăng kính', 'tán sắc', 'thấu kính', 'kính lúp', 'lớp 9'],
    warmup: {
      hookQuestion: 'Tại sao cắm chiếc bút chì vào cốc nước lại thấy nó bị "gãy khúc", và làm thế nào sợi cáp quang bằng thủy tinh mỏng như sợi tóc lại dẫn tín hiệu Internet chạy vòng quanh Trái Đất mà không lọt ánh sáng ra ngoài?',
      realWorldContext: 'Cả hai hiện tượng kỳ diệu ấy đều xoay quanh sự **khúc xạ ánh sáng** (ánh sáng đổi phương khi đổi chiết suất môi trường) và giới hạn cực đại của nó là **phản xạ toàn phần**! Nắm trọn chuyên đề Quang học lớp 9 giúp bạn làm chủ toàn bộ bài toán tia sáng, thấu kính và kính lúp trong kỳ thi vào lớp 10.',
      quickTakeaway: 'Định luật Snell $n_1 \\sin i = n_2 \\sin r$ ($n = c/v$); Phản xạ toàn phần khi $n_1 > n_2$ và $i \\ge i_{\\text{gh}}$ ($\\sin i_{\\text{gh}} = n_2/n_1$); Thấu kính hội tụ rìa mỏng, phân kì rìa dày; Kính lúp đặt vật $d < f$ cho ảnh ảo lớn hơn vật với số bội giác $G = \\frac{25}{f\\,(\\text{cm})}$.',
    },
    sections: [
      {
        id: 'sec-vl9-qh-khuc-xa-pxtp',
        heading: '1. Khúc xạ ánh sáng (Định luật Snell), Phản xạ toàn phần và Cáp quang',
        body: 'Khi tia sáng truyền xiên góc qua mặt phân cách giữa hai môi trường trong suốt khác chiết suất, tia sáng bị gãy khúc gọi là **khúc xạ ánh sáng**. Chiết suất tuyệt đối $n = \\frac{c}{v} \\ge 1$ ($c \\approx 300\\,000\\text{ km/s}$, nước $n \\approx 1{,}33$, thủy tinh $n \\approx 1{,}5$, kim cương $n \\approx 2{,}42$). Khi đi từ không khí vào nước/thủy tinh ($n_1 < n_2$), tia khúc xạ lệch **gần pháp tuyến hơn** ($r < i$).\n\nNgược lại, khi truyền từ môi trường chiết quang hơn sang kém chiết quang hơn ($n_1 > n_2$), tia khúc xạ lệch xa pháp tuyến ($r > i$). Khi góc tới đạt hoặc vượt **góc tới hạn $i_{\\text{gh}}$**, toàn bộ tia sáng bị phản xạ trở lại môi trường cũ — đó là **Phản xạ toàn phần** (ứng dụng lõi cáp quang có $n_{\\text{lõi}} > n_{\\text{vỏ}}$ truyền Internet tốc độ cao).',
        callouts: [
          {
            kind: 'formula',
            title: 'Định luật Snell, Góc tới hạn, Phương pháp Silbermann và Số bội giác Kính lúp',
            content: '$$n_1 \\sin i = n_2 \\sin r, \\qquad \\sin i_{\\text{gh}} = \\frac{n_2}{n_1} \\; (n_1 > n_2)$$ $$f = \\frac{L}{4} \\; (\\text{đo tiêu cự khi ảnh thật bằng vật}), \\qquad G = \\frac{25}{f\\,(\\text{cm})}$$',
            copyableFormula: 'n_1\\sin i = n_2\\sin r, \\quad \\sin i_{\\text{gh}} = \\frac{n_2}{n_1}, \\quad G = \\frac{25}{f}',
          },
          {
            kind: 'trap',
            title: 'Bẫy quên kiểm tra điều kiện $n_1 > n_2$ của Phản xạ toàn phần!',
            content: 'Ánh sáng đi từ **không khí ($n_1 = 1$) vào nước ($n_2 = 1{,}33$)** KHÔNG BAO GIỜ xảy ra phản xạ toàn phần dù góc tới lớn cỡ nào! Phản xạ toàn phần đòi hỏi ĐỒNG THỜI $2$ điều kiện: (1) $n_1 > n_2$ và (2) $i \\ge i_{\\text{gh}}$.',
          },
        ],
        embeddedLabId: 'vat-li-9-phan-xa-toan-phan-cap-quang',
      },
      {
        id: 'sec-vl9-qh-lang-kinh',
        heading: '2. Lăng kính và Hiện tượng Tán sắc ánh sáng trắng',
        body: '**Lăng kính** là khối chất trong suốt dạng lăng trụ tam giác. Tia sáng đơn sắc qua lăng kính luôn bị **lệch về phía đáy lăng kính**. Khi chiếu chùm **ánh sáng trắng** (hỗn hợp vô số ánh sáng đơn sắc từ Đỏ đến Tím) qua lăng kính, vì chiết suất thủy tinh với ánh sáng **Tím lớn nhất** và ánh sáng **Đỏ nhỏ nhất**, tia tím bị lệch nhiều nhất còn tia đỏ lệch ít nhất, tách ra dải quang phổ cầu vồng liên tục (**Đỏ – Cam – Vàng – Lục – Lam – Chàm – Tím**).',
        embeddedLabId: 'vat-li-9-tan-sac-anh-sang-lang-kinh',
      },
      {
        id: 'sec-vl9-qh-thau-kinh-kinh-lup',
        heading: '3. Thấu kính hội tụ – phân kì, Đo tiêu cự và Kính lúp',
        body: 'Mọi thấu kính đặc trưng bởi **quang tâm $O$** (tia qua $O$ truyền thẳng), hai **tiêu điểm $F, F\'$** đối xứng qua $O$ và **tiêu cự $f = OF = OF\'$**. Để dựng ảnh qua thấu kính, ta dùng $2$ trong $3$ tia đặc biệt: (1) tia qua $O$ đi thẳng; (2) tia song song trục chính cho tia ló (hoặc đường kéo dài) qua $F\'$; (3) tia qua $F$ cho tia ló song song trục chính.\n\n**Kính lúp** là một thấu kính hội tụ có tiêu cự ngắn (vài $\\text{cm}$); khi soi vật nhỏ ta đặt vật **trong khoảng tiêu cự ($d < f$)** để thu được **ảnh ảo, cùng chiều và lớn hơn vật**, có số bội giác $G = \\frac{25}{f\\,(\\text{cm})}$.',
        comparisonTable: {
          headers: ['Đặc điểm', 'Thấu kính Hội tụ (rìa mỏng)', 'Thấu kính Phân kì (rìa dày)'],
          rows: [
            ['Tác dụng lên chùm sáng song song', 'Chùm tia ló hội tụ tại tiêu điểm ảnh $F\'$', 'Chùm tia ló loe rộng (đường kéo dài cắt tại $F$)'],
            ['Tính chất ảnh khi $d > f$', 'Ảnh **thật, ngược chiều** ($d = 2f$ cho ảnh bằng vật, $L = 4f$)', 'Luôn cho ảnh **ảo, cùng chiều, nhỏ hơn vật** ở mọi vị trí $d$'],
            ['Tính chất ảnh khi $d < f$', 'Ảnh **ảo, cùng chiều, lớn hơn vật** (nguyên lí kính lúp)', 'Ảnh **ảo, cùng chiều, nhỏ hơn vật** (nằm trong khoảng $OF$)'],
            ['Ứng dụng sửa tật mắt', 'Kính lão (sửa tật viễn thị), kính lúp, máy ảnh', 'Kính cận (sửa tật cận thị)'],
          ],
        },
        embeddedLabId: 'vat-li-9-thau-kinh-hoi-tu-tao-anh',
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl9-qh-1',
        level: 'co_ban',
        title: 'Tính góc khúc xạ (Snell) và góc tới hạn phản xạ toàn phần của nước',
        problem: '(a) Chiếu tia sáng từ không khí ($n_1 = 1$) vào thủy tinh ($n_2 = 1{,}5$) với góc tới $i = 45^\\circ$. Tính góc khúc xạ $r$.\n(b) Tính góc tới hạn phản xạ toàn phần $i_{\\text{gh}}$ khi ánh sáng đi từ nước ($n_1 = 1{,}33$) ra không khí ($n_2 = 1$).',
        steps: [
          {
            title: 'Bước 1: Áp dụng định luật Snell $n_1 \\sin i = n_2 \\sin r$',
            hint: '$\\sin r = \\frac{n_1}{n_2} \\sin i$ với $\\sin 45^\\circ \\approx 0{,}7071$.',
            detail: '$\\sin r = \\frac{1 \\cdot \\sin 45^\\circ}{1{,}5} \\approx 0{,}4714 \\implies r \\approx 28{,}1^\\circ$ (nhỏ hơn $45^\\circ$).',
          },
          {
            title: 'Bước 2: Áp dụng công thức góc tới hạn $\\sin i_{\\text{gh}} = n_2 / n_1$',
            hint: 'Kiểm tra $n_1 = 1{,}33 > n_2 = 1$ (thỏa mãn điều kiện phản xạ toàn phần).',
            detail: '$\\sin i_{\\text{gh}} = \\frac{1}{1{,}33} \\approx 0{,}7519 \\implies i_{\\text{gh}} \\approx 48{,}8^\\circ$.',
          },
          {
            title: 'Bước 3: Nhận xét điều kiện xảy ra phản xạ toàn phần',
            hint: 'Nếu góc tới trong nước bằng $55^\\circ$, điều gì xảy ra?',
            detail: 'Vì $55^\\circ > 48{,}8^\\circ$, toàn bộ tia sáng sẽ phản xạ toàn phần trở lại lòng nước!',
          },
        ],
        finalAnswer: '(a) $r \\approx 28{,}1^\\circ$; (b) $i_{\\text{gh}} \\approx 48{,}8^\\circ$.',
      },
      {
        id: 'ex-vl9-qh-2',
        level: 'van_dung',
        title: 'Đo tiêu cự thấu kính hội tụ (Silbermann) và tính số bội giác kính lúp',
        problem: '(a) Trong thí nghiệm đo tiêu cự thấu kính hội tụ bằng phương pháp đặt vật và màn đối xứng thu được ảnh thật sắc nét **cao bằng vật**, khoảng cách từ vật đến màn là $L = 60\\text{ cm}$. Tính tiêu cự $f$.\n(b) Một chiếc kính lúp có tiêu cự $f = 5\\text{ cm}$ sẽ ghi số bội giác bao nhiêu và phải đặt vật trong khoảng nào?',
        steps: [
          {
            title: 'Bước 1: Áp dụng công thức Silbermann $f = L / 4$',
            hint: 'Ảnh thật bằng vật xuất hiện khi $d = d\' = 2f \\implies L = d + d\' = 4f$.',
            detail: '$f = \\frac{60}{4} = 15\\text{ cm}$.',
          },
          {
            title: 'Bước 2: Tính số bội giác $G$ của kính lúp có $f = 5\\text{ cm}$',
            hint: 'Dùng $G = \\frac{25}{f\\,(\\text{cm})}$.',
            detail: '$G = \\frac{25}{5} = 5\\times$ (ghi $5\\times$ trên vành kính).',
          },
          {
            title: 'Bước 3: Nêu khoảng đặt vật khi soi bằng kính lúp',
            hint: 'Cần ảnh ảo cùng chiều lớn hơn vật.',
            detail: 'Phải đặt vật trong khoảng tiêu cự: $d < 5\\text{ cm}$.',
          },
        ],
        finalAnswer: '(a) $f = 15\\text{ cm}$; (b) Số bội giác $G = 5\\times$, đặt vật cách kính $d < 5\\text{ cm}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl9-qh-1',
        kind: 'single_choice',
        question: 'Trường hợp nào sau đây có thể xảy ra hiện tượng **phản xạ toàn phần**?',
        options: [
          'Chiếu tia sáng từ không khí ($n = 1$) vào nước ($n = 1{,}33$) với góc tới $i = 80^\\circ$',
          'Chiếu tia sáng từ không khí ($n = 1$) vào thủy tinh ($n = 1{,}5$) với góc tới $i = 60^\\circ$',
          'Chiếu tia sáng từ nước ($n = 1{,}33$) vào kim cương ($n = 2{,}42$) với góc tới $i = 70^\\circ$',
          'Chiếu tia sáng từ thủy tinh ($n = 1{,}5$) ra không khí ($n = 1$) với góc tới $i = 50^\\circ$ (biết $i_{\\text{gh}} \\approx 41{,}8^\\circ$)',
        ],
        answerIndex: 3,
        optionExplanations: [
          'Sai: $n_1 < n_2$ nên không thể xảy ra phản xạ toàn phần.',
          'Sai: $n_1 = 1 < n_2 = 1{,}5$ nên chỉ xảy ra khúc xạ với $r < i$.',
          'Sai: $n_1 = 1{,}33 < n_2 = 2{,}42$ không thỏa điều kiện $n_1 > n_2$.',
          'Chính xác! Thỏa cả hai điều kiện $n_1 = 1{,}5 > n_2 = 1$ và $i = 50^\\circ > i_{\\text{gh}} = 41{,}8^\\circ$.',
        ],
      },
      {
        id: 'cp-vl9-qh-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 phát biểu về Lăng kính, Thấu kính và Kính lúp:',
        statements: [
          {
            label: 'a',
            text: 'Khi chiếu ánh sáng trắng qua lăng kính thủy tinh, tia tím bị lệch nhiều nhất còn tia đỏ bị lệch ít nhất.',
            isTrue: true,
            explanation: 'Đúng: Chiết suất thủy tinh lớn nhất với ánh sáng tím và nhỏ nhất với ánh sáng đỏ.',
          },
          {
            label: 'b',
            text: 'Thấu kính phân kì có phần rìa dày hơn phần giữa và luôn tạo ảnh ảo, cùng chiều, nhỏ hơn vật với mọi vị trí vật thật.',
            isTrue: true,
            explanation: 'Đúng: Đây là dấu hiệu phân biệt nhanh thấu kính phân kì và hội tụ.',
          },
          {
            label: 'c',
            text: 'Kính lúp có tiêu cự càng dài thì số bội giác $G$ càng lớn.',
            isTrue: false,
            explanation: 'Sai: $G = \\frac{25}{f\\,(\\text{cm})}$ tỉ lệ nghịch với $f$, nên tiêu cự càng **ngắn** thì số bội giác càng lớn!',
          },
          {
            label: 'd',
            text: 'Trong cáp quang truyền tín hiệu, chiết suất của lõi thủy tinh phải lớn hơn chiết suất của lớp vỏ bọc.',
            isTrue: true,
            explanation: 'Đúng: $n_{\\text{lõi}} > n_{\\text{vỏ}}$ để tia sáng liên tục phản xạ toàn phần dọc trong lõi cáp.',
          },
        ],
      },
      {
        id: 'cp-vl9-qh-3',
        kind: 'short_answer',
        question: 'Trên vành một chiếc kính lúp có ghi số bội giác $G = 2{,}5\\times$. Tiêu cự $f$ của kính lúp đó bằng bao nhiêu $\\text{cm}$?',
        acceptedAnswers: ['10', '10 cm', '10cm'],
        unit: 'cm',
        explanation: 'Từ $G = \\frac{25}{f} \\implies f = \\frac{25}{2{,}5} = 10\\text{ cm}$.',
      },
      {
        id: 'cp-vl9-qh-4',
        kind: 'matching',
        question: 'Ghép mỗi hiện tượng / quang cụ với công thức hoặc tính chất chuẩn xác:',
        pairs: [
          { left: 'Khúc xạ không khí $\\to$ nước', right: 'Góc khúc xạ nhỏ hơn góc tới ($r < i$)' },
          { left: 'Đo tiêu cự thấu kính hội tụ (ảnh thật = vật)', right: '$f = L / 4$ (với $L$ là khoảng cách vật – màn)' },
          { left: 'Quan sát vật nhỏ qua kính lúp', right: 'Đặt vật trong tiêu cự ($d < f$) cho ảnh ảo, cùng chiều, lớn hơn vật' },
          { left: 'Cáp quang truyền dữ liệu đường dài', right: 'Hoạt động nhờ hiện tượng phản xạ toàn phần liên tiếp' },
        ],
        explanation: 'Tổng hợp đầy đủ 4 nhánh trọng tâm của Quang học lớp 9 (Khúc xạ – PXTP – Thấu kính – Kính lúp).',
      },
    ],
    flashcards: [
      { id: 'fc-vl9-qh-1', front: 'Hai điều kiện bắt buộc để xảy ra Phản xạ toàn phần?', back: '1) $n_1 > n_2$ (chiết quang hơn $\\to$ kém chiết quang hơn) và 2) $i \\ge i_{\\text{gh}}$ với $\\sin i_{\\text{gh}} = n_2 / n_1$.', tag: 'PXTP' },
      { id: 'fc-vl9-qh-2', front: 'Thứ tự bị lệch từ ít nhất đến nhiều nhất của ánh sáng trắng qua lăng kính?', back: 'Đỏ (lệch ít nhất) $\\to$ Cam $\\to$ Vàng $\\to$ Lục $\\to$ Lam $\\to$ Chàm $\\to$ Tím (lệch nhiều nhất).', tag: 'Tán sắc' },
      { id: 'fc-vl9-qh-3', front: 'Phân biệt nhanh ảnh ảo tạo bởi thấu kính hội tụ và thấu kính phân kì?', back: 'Cả hai đều là ảnh ảo cùng chiều vật, nhưng ảnh ảo của thấu kính **hội tụ lớn hơn vật**, còn thấu kính **phân kì nhỏ hơn vật**.', tag: 'Thấu kính' },
      { id: 'fc-vl9-qh-4', front: 'Công thức số bội giác của kính lúp?', back: '$G = \\frac{25}{f}$ (nhớ đổi tiêu cự $f$ sang đơn vị **cm**!).', tag: 'Kính lúp' },
    ],
    keyTakeaways: [
      'Định luật Snell $n_1 \\sin i = n_2 \\sin r$ mô tả định lượng khúc xạ ánh sáng ($n = c/v$).',
      'Phản xạ toàn phần ($n_1 > n_2$ và $i \\ge i_{\\text{gh}}$) là nguyên lí vận hành của cáp quang và nội soi y học.',
      'Lăng kính tán sắc ánh sáng trắng thành dải màu cầu vồng do chiết suất phụ thuộc màu sắc ánh sáng ($n_{\\text{tím}} > n_{\\text{đỏ}}$).',
      'Thấu kính hội tụ (rìa mỏng) có thể tạo ảnh thật hoặc ảnh ảo lớn hơn vật (kính lúp $G = 25/f$); thấu kính phân kì (rìa dày) luôn tạo ảnh ảo nhỏ hơn vật.',
    ],
    practiceExamTopic: 'Khúc xạ ánh sáng, Phản xạ toàn phần, Lăng kính, Thấu kính và Kính lúp',
    relatedLabIds: [
      'vat-li-9-khuc-xa-anh-sang-snell',
      'vat-li-9-phan-xa-toan-phan-cap-quang',
      'vat-li-9-tan-sac-anh-sang-lang-kinh',
      'vat-li-9-thau-kinh-hoi-tu-tao-anh',
      'vat-li-9-thau-kinh-phan-ki-can-thi',
      'vat-li-9-kinh-lup-so-boi-giac',
    ],
  },
  {
    id: 'cur-vatli-09-cam-ung-dien-tu-dong-dien-xoay-chieu',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Điện từ học',
    chapterOrder: 4,
    lessonOrder: 1,
    title: 'Cảm ứng điện từ và Dòng điện xoay chiều',
    subtitle: 'Khám phá thí nghiệm Faraday, điều kiện biến thiên số đường sức từ, chiều dòng điện cảm ứng (Lenz), nguyên tắc tạo dòng điện xoay chiều (Stato – Roto) và tác dụng của dòng xoay chiều',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['cảm ứng điện từ', 'Faraday', 'Lenz', 'dòng điện xoay chiều', 'máy phát điện', 'stato roto', 'lớp 9'],
    warmup: {
      hookQuestion: 'Một chiếc đinamô nhỏ gắn vào bánh xe đạp hay tổ máy thủy điện khổng lồ ở Hòa Bình đều không hề chứa viên pin hóa học nào — vậy chúng tạo ra điện năng từ đâu?',
      realWorldContext: 'Tất cả dựa trên phát hiện vĩ đại năm 1831 của Michael Faraday: **Hiện tượng cảm ứng điện từ**! Chỉ cần làm thay đổi liên tục số đường sức từ xuyên qua một cuộn dây dẫn kín, cơ năng quay tuabin lập tức biến thành **dòng điện xoay chiều** thắp sáng cả thành phố.',
      quickTakeaway: 'Điều kiện xuất hiện **dòng điện cảm ứng** trong cuộn dây dẫn kín là **số đường sức từ xuyên qua tiết diện $S$ của cuộn dây biến thiên (tăng hoặc giảm)**; máy phát điện xoay chiều gồm **Stato (phần đứng yên)** và **Roto (phần quay)** tạo ra dòng điện đổi chiều tuần hoàn dạng hình sin.',
    },
    sections: [
      {
        id: 'sec-vl9-dt-cam-ung',
        heading: '1. Dòng điện cảm ứng và Điều kiện biến thiên số đường sức từ',
        body: 'Khi đưa cực của một thanh nam châm lại gần hoặc kéo ra xa một cuộn dây dẫn kín nối với điện kế nhạy (Galvanometer) hoặc bóng đèn LED, kim điện kế bị lệch chứng tỏ trong cuộn dây xuất hiện **dòng điện cảm ứng**. Ngay khi nam châm và cuộn dây **đứng yên** tương đối với nhau, kim điện kế trở về $0$ — dòng điện biến mất!\n\n- **Đưa cực nam châm lại gần cuộn dây**: số đường sức từ xuyên qua tiết diện $S$ của cuộn dây **tăng lên** $\\implies$ có dòng cảm ứng.\n- **Kéo cực nam châm ra xa cuộn dây**: số đường sức từ xuyên qua tiết diện $S$ **giảm xuống** $\\implies$ có dòng cảm ứng (ngược chiều với lúc đưa lại gần!).\n- **Kết luận cốt lõi**: Điều kiện xuất hiện dòng điện cảm ứng trong cuộn dây dẫn kín là **số đường sức từ xuyên qua tiết diện $S$ của cuộn dây biến thiên**.',
        callouts: [
          {
            kind: 'intuition',
            title: 'Định luật Lenz — Giải thích vì sao đưa lại gần và kéo ra xa cho dòng ngược chiều',
            content: 'Dòng điện cảm ứng sinh ra luôn tạo một từ trường riêng có xu hướng **chống lại sự biến thiên** đã sinh ra nó: khi đưa cực Bắc lại gần (từ thông tăng), cuộn dây sinh dòng đẩy ra; khi kéo cực Bắc ra xa (từ thông giảm), cuộn dây đảo chiều dòng để hút giữ lại!',
          },
          {
            kind: 'trap',
            title: 'Bẫy tưởng cứ đặt nam châm thật mạnh sát cuộn dây là có điện!',
            content: 'Dù nam châm mạnh cỡ nào nhưng **nếu đứng yên cố định** so với cuộn dây (số đường sức từ không đổi) thì dòng điện cảm ứng vẫn bằng **$0$**! Muốn có điện liên tục, bắt buộc phải có sự **biến thiên** số đường sức từ!',
          },
        ],
        embeddedLabId: 'vat-li-12-cam-ung-dien-tu-faraday',
      },
      {
        id: 'sec-vl9-dt-xoay-chieu',
        heading: '2. Dòng điện xoay chiều (AC) và Cấu tạo Máy phát điện (Stato – Roto)',
        body: '**Dòng điện xoay chiều (AC)** là dòng điện có **chiều và cường độ biến thiên luân phiên tuần hoàn theo thời gian** (đồ thị dạng sóng hình sin; lưới điện sinh hoạt Việt Nam có tần số $f = 50\\text{ Hz}$, đổi chiều $100$ lần mỗi giây).\n\nCó $2$ cách tạo dòng điện xoay chiều đều dựa trên việc làm số đường sức từ xuyên qua cuộn dây luân phiên tăng – giảm: (1) Cho **cuộn dây quay** trong từ trường nam châm cố định, hoặc (2) Cho **nam châm quay** trước cuộn dây cố định. Bộ phận đứng yên gọi là **Stato**, bộ phận quay gọi là **Roto**. Trong nhà máy điện công suất lớn, người ta chọn **nam châm điện làm Roto** (quay) và **cuộn dây công suất lớn làm Stato** (đứng yên) để lấy điện áp cao ra ngoài an toàn mà không cần chổi quét chịu dòng khổng lồ!',
        comparisonTable: {
          headers: ['Tiêu chí', 'Dòng điện một chiều (DC)', 'Dòng điện xoay chiều (AC)'],
          rows: [
            ['Chiều dòng điện', 'Không đổi (luôn từ cực $+$ sang cực $-$)', 'Đổi chiều luân phiên tuần hoàn theo thời gian (dạng sin)'],
            ['Nguồn phát phổ biến', 'Pin, ắc quy, pin Mặt Trời', 'Máy phát điện xoay chiều (thủy điện, nhiệt điện, điện gió, đinamô)'],
            ['Tác dụng nhiệt, phát sáng, từ', 'Có (cực từ của nam châm điện cố định)', 'Có (cực từ đổi chiều liên tục theo tần số dòng điện)'],
            ['Truyền tải đi xa', 'Khó nâng/hạ áp trực tiếp bằng biến áp thường', 'Dễ dàng tăng áp bằng **máy biến áp** để giảm hao phí tỏa nhiệt'],
          ],
        },
        embeddedLabId: 'vat-li-12-dong-dien-xoay-chieu-hieu-dung',
      },
      {
        id: 'sec-vl9-dt-ung-dung',
        heading: '3. Các tác dụng của Dòng điện xoay chiều và Truyền tải điện năng',
        body: 'Dòng điện xoay chiều gây ra **tác dụng nhiệt** (bếp điện, bàn là), **tác dụng phát sáng** (đèn LED, huỳnh quang), **tác dụng từ** (động cơ xoay chiều, máy biến áp) và **tác dụng sinh lí** (giật điện rất nguy hiểm ở $220\\text{ V} - 50\\text{ Hz}$). Đặc biệt, nhờ khả năng biến đổi điện áp dễ dàng qua **máy biến áp** (cảm ứng điện từ), điện năng từ nhà máy được nâng lên $220\\text{ kV} - 500\\text{ kV}$ khi truyền tải đường dài nhằm giảm tối đa công suất hao phí $P_{\\text{hp}} = \\frac{P^2 R}{U^2}$.',
        callouts: [
          {
            kind: 'formula',
            title: 'Công suất hao phí trên đường dây truyền tải điện đi xa',
            content: '$$P_{\\text{hp}} = I^2 R = \\frac{P^2 \\cdot R}{U^2}$$ Khi tăng hiệu điện thế truyền tải $U$ lên $n$ lần, công suất hao phí tỏa nhiệt giảm đi tới **$n^2$ lần**!',
            copyableFormula: 'P_{\\text{hp}} = \\frac{P^2 R}{U^2}',
          },
        ],
        embeddedLabId: 'vat-li-12-may-bien-ap-truyen-tai-dien',
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl9-dt-1',
        level: 'co_ban',
        title: 'Phân tích sự xuất hiện và đổi chiều dòng điện cảm ứng trong thí nghiệm Faraday',
        problem: 'Đặt một cuộn dây dẫn kín nối với $2$ đèn LED mắc song song ngược chiều nhau (LED đỏ và LED xanh). Hãy mô tả trạng thái sáng của $2$ đèn trong $3$ giai đoạn: (1) Đưa cực Bắc nam châm lại gần cuộn dây; (2) Giữ nam châm đứng yên trong lòng cuộn dây; (3) Kéo nhanh nam châm ra xa.',
        steps: [
          {
            title: 'Bước 1: Giai đoạn (1) đưa nam châm lại gần',
            hint: 'Số đường sức từ xuyên qua cuộn dây đang tăng lên.',
            detail: 'Xuất hiện dòng cảm ứng theo một chiều xác định $\\implies$ chỉ $1$ đèn (ví dụ LED đỏ) lóe sáng.',
          },
          {
            title: 'Bước 2: Giai đoạn (2) giữ nam châm đứng yên',
            hint: 'Số đường sức từ lúc này không thay đổi.',
            detail: 'Dòng điện cảm ứng bằng $0$ $\\implies$ cả $2$ đèn LED đều tắt.',
          },
          {
            title: 'Bước 3: Giai đoạn (3) kéo nhanh nam châm ra xa',
            hint: 'Số đường sức từ giảm đi nên dòng cảm ứng đảo ngược chiều!',
            detail: 'Dòng điện cảm ứng đổi chiều ngược lại $\\implies$ đèn còn lại (LED xanh) lóe sáng!',
          },
        ],
        finalAnswer: '(1) LED đỏ sáng; (2) Cả hai tắt; (3) Dòng đổi chiều nên LED xanh sáng.',
      },
      {
        id: 'ex-vl9-dt-2',
        level: 'van_dung',
        title: 'Tính tỉ lệ giảm hao phí truyền tải điện khi tăng điện áp $10$ lần',
        problem: 'Một nhà máy phát công suất $P = 100\\text{ kW}$ truyền đi trên đường dây có điện trở tổng $R = 20\\,\\Omega$. So sánh công suất hao phí $P_{\\text{hp}}$ trên dây khi truyền ở điện áp $U_1 = 2\\text{ kV}$ và khi dùng máy biến áp nâng lên $U_2 = 20\\text{ kV}$.',
        steps: [
          {
            title: 'Bước 1: Tính $P_{\\text{hp}1}$ tại điện áp $U_1 = 2000\\text{ V}$',
            hint: 'Đổi $P = 100\\,000\\text{ W}$ và áp dụng $P_{\\text{hp}} = \\frac{P^2 R}{U^2}$.',
            detail: '$P_{\\text{hp}1} = \\frac{100\\,000^2 \\cdot 20}{2000^2} = 50\\,000\\text{ W} = 50\\text{ kW}$ (mất tới $50\\%$ điện năng!).',
          },
          {
            title: 'Bước 2: Tính $P_{\\text{hp}2}$ khi nâng áp lên $U_2 = 20\\,000\\text{ V}$ (gấp $10$ lần)',
            hint: 'Khi $U$ tăng $10$ lần thì $P_{\\text{hp}}$ giảm $10^2 = 100$ lần.',
            detail: '$P_{\\text{hp}2} = \\frac{50\\,000}{100} = 500\\text{ W} = 0{,}5\\text{ kW}$ (chỉ còn hao phí $0{,}5\\%$!).',
          },
          {
            title: 'Bước 3: Kết luận vai trò của dòng điện xoay chiều',
            hint: 'Nhờ tăng áp dễ dàng bằng máy biến áp mà lưới điện quốc gia vận hành hiệu quả.',
            detail: 'Tăng điện áp $10$ lần cắt giảm hao phí tỏa nhiệt tới **$100$ lần**.',
          },
        ],
        finalAnswer: 'Hao phí giảm từ $50\\text{ kW}$ xuống chỉ còn $0{,}5\\text{ kW}$ (giảm $100$ lần).',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl9-dt-1',
        kind: 'single_choice',
        question: 'Điều kiện cần và đủ để xuất hiện dòng điện cảm ứng trong một cuộn dây dẫn kín là gì?',
        options: [
          'Đặt một thanh nam châm thật mạnh đứng yên sát cuộn dây',
          'Số đường sức từ xuyên qua tiết diện $S$ của cuộn dây dẫn kín biến thiên (tăng hoặc giảm)',
          'Nối hai đầu cuộn dây với một viên pin một chiều $1{,}5\\text{ V}$',
          'Giữ số đường sức từ xuyên qua cuộn dây luôn đạt cực đại và không đổi',
        ],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Nam châm đứng yên khiến số đường sức từ không đổi $\\implies$ không có dòng cảm ứng.',
          'Chính xác! Chỉ khi số đường sức từ xuyên qua tiết diện cuộn dây biến thiên mới xuất hiện dòng điện cảm ứng.',
          'Sai: Dòng tạo bởi pin là dòng điện hóa học một chiều, không phải dòng cảm ứng điện từ.',
          'Sai: Số đường sức từ không đổi dù lớn tới đâu vẫn cho dòng cảm ứng bằng $0$.',
        ],
      },
      {
        id: 'cp-vl9-dt-2',
        kind: 'true_false_4',
        question: 'Xét hiện tượng cảm ứng điện từ và máy phát điện xoay chiều. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Bộ phận đứng yên trong máy phát điện xoay chiều được gọi là Stato, còn bộ phận quay gọi là Roto.',
            isTrue: true,
            explanation: 'Đúng: Stato (static = đứng yên) và Roto (rotor = phần quay).',
          },
          {
            label: 'b',
            text: 'Đưa cực Bắc nam châm lại gần cuộn dây và kéo cực Bắc đó ra xa tạo ra hai dòng điện cảm ứng cùng chiều nhau.',
            isTrue: false,
            explanation: 'Sai: Một quá trình làm số đường sức tăng, quá trình kia làm giảm nên hai dòng điện cảm ứng **ngược chiều nhau**.',
          },
          {
            label: 'c',
            text: 'Dòng điện xoay chiều dân dụng có cường độ và chiều biến thiên tuần hoàn theo đồ thị hình sin.',
            isTrue: true,
            explanation: 'Đúng: Ở Việt Nam lưới điện xoay chiều có tần số $50\\text{ Hz}$.',
          },
          {
            label: 'd',
            text: 'Trong máy phát điện công suất lớn, người ta thường cho nam châm điện quay (Roto) và giữ cố định cuộn dây lấy điện (Stato).',
            isTrue: true,
            explanation: 'Đúng: Giúp đưa dòng điện công suất rất lớn ra lưới an toàn mà không cần cổ góp – chổi quét chịu tải lớn.',
          },
        ],
      },
      {
        id: 'cp-vl9-dt-3',
        kind: 'short_answer',
        question: 'Khi truyền tải cùng một công suất điện $P$ đi xa, nếu tăng hiệu điện thế truyền tải $U$ lên gấp $5$ lần thì công suất hao phí tỏa nhiệt trên đường dây giảm đi bao nhiêu lần?',
        acceptedAnswers: ['25', '25 lần'],
        unit: 'lần',
        explanation: 'Vì $P_{\\text{hp}} = \\frac{P^2 R}{U^2}$ tỉ lệ nghịch với $U^2$, tăng $U$ lên $5$ lần thì hao phí giảm $5^2 = 25$ lần.',
      },
      {
        id: 'cp-vl9-dt-4',
        kind: 'matching',
        question: 'Ghép mỗi bộ phận / thiết bị điện từ học với vai trò tương ứng:',
        pairs: [
          { left: 'Điện kế nhạy (Galvanometer)', right: 'Phát hiện sự xuất hiện và chiều của dòng cảm ứng rất nhỏ' },
          { left: 'Stato của máy phát điện lớn', right: 'Phần đứng yên chứa các cuộn dây lấy điện ra ngoài' },
          { left: 'Roto của máy phát điện lớn', right: 'Phần quay (nam châm điện) do tuabin nước/gió/hơi kéo quay' },
          { left: 'Máy biến áp tăng áp đầu nguồn', right: 'Nâng hiệu điện thế $U$ để cắt giảm hao phí $P_{\\text{hp}}$ trên đường dây' },
        ],
        explanation: 'Toàn bộ hệ thống phát – truyền tải điện xoay chiều hiện đại đều dựa trên hiện tượng cảm ứng điện từ.',
      },
    ],
    flashcards: [
      { id: 'fc-vl9-dt-1', front: 'Điều kiện xuất hiện dòng điện cảm ứng trong cuộn dây dẫn kín?', back: 'Số đường sức từ xuyên qua tiết diện $S$ của cuộn dây dẫn kín phải **biến thiên** (tăng hoặc giảm).', tag: 'Cốt lõi' },
      { id: 'fc-vl9-dt-2', front: 'Phân biệt Stato và Roto trong máy phát điện xoay chiều?', back: '**Stato** là phần đứng yên; **Roto** là phần quay (máy lớn chọn nam châm điện làm Roto, cuộn dây lấy điện làm Stato).', tag: 'Cấu tạo' },
      { id: 'fc-vl9-dt-3', front: 'Đặc điểm của dòng điện xoay chiều (AC)?', back: 'Có chiều và cường độ biến thiên luân phiên tuần hoàn theo thời gian (đồ thị hình sin, lưới Việt Nam $50\\text{ Hz}$).', tag: 'AC' },
      { id: 'fc-vl9-dt-4', front: 'Tại sao phải tăng điện áp lên hàng trăm kV khi truyền tải điện đi xa?', back: 'Vì $P_{\\text{hp}} = \\frac{P^2 R}{U^2}$ tỉ lệ nghịch với $U^2$; tăng $U$ lên $n$ lần giảm hao phí tới $n^2$ lần.', tag: 'Truyền tải' },
    ],
    keyTakeaways: [
      'Cảm ứng điện từ xảy ra trong cuộn dây kín khi và chỉ khi số đường sức từ xuyên qua tiết diện cuộn dây biến thiên.',
      'Đổi chiều chuyển động tương đối (đưa vào vs kéo ra) làm đảo chiều dòng điện cảm ứng.',
      'Máy phát điện xoay chiều gồm Stato (đứng yên) và Roto (quay), biến cơ năng thành dòng điện xoay chiều hình sin.',
      'Dòng điện xoay chiều có đủ tác dụng nhiệt, phát sáng, từ, sinh lí và dễ dàng tăng/hạ áp qua máy biến áp để giảm hao phí truyền tải.',
    ],
    practiceExamTopic: 'Cảm ứng điện từ và Dòng điện xoay chiều',
    relatedLabIds: [
      'vat-li-12-cam-ung-dien-tu-faraday',
      'vat-li-12-dong-dien-xoay-chieu-hieu-dung',
      'vat-li-12-may-bien-ap-truyen-tai-dien',
    ],
  },
  {
    id: 'cur-vatli-09-nang-luong-voi-cuoc-song-tai-tao',
    subject: 'vat_li',
    subjectLabel: 'Vật lí',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Năng lượng với cuộc sống',
    chapterOrder: 5,
    lessonOrder: 1,
    title: 'Năng lượng với cuộc sống: Vòng năng lượng, Nhiên liệu hóa thạch và Năng lượng tái tạo',
    subtitle: 'Khám phá nguồn gốc bức xạ Mặt Trời trong vòng tuần hoàn nước – chuỗi thức ăn, tác động khí hậu của nhiên liệu hóa thạch và lộ trình chuyển dịch năng lượng xanh',
    level: 'co_ban',
    estimatedMinutes: 18,
    tags: ['năng lượng với cuộc sống', 'vòng năng lượng', 'nhiên liệu hóa thạch', 'năng lượng tái tạo', 'biến đổi khí hậu', 'lớp 9'],
    warmup: {
      hookQuestion: 'Từ dòng nước đổ xuống tuabin thủy điện, ngọn gió quay cánh quạt khổng lồ cho tới bữa cơm bạn ăn mỗi ngày — tất cả cùng bắt nguồn từ một "lò năng lượng" khổng lồ duy nhất nào?',
      realWorldContext: 'Đó chính là **Mặt Trời**! Bức xạ Mặt Trời làm bốc hơi nước biển tạo mưa và thủy điện, đốt nóng chênh lệch khí quyển sinh ra gió, nuôi cây xanh quang hợp tạo ra cả chuỗi thức ăn lẫn mỏ than đá, dầu mỏ từ hàng triệu năm trước.',
      quickTakeaway: 'Hầu hết năng lượng trên Trái Đất bắt nguồn từ **Mặt Trời**; **nhiên liệu hóa thạch** (than, dầu, khí) không tái tạo và phát thải $\\text{CO}_2$ gây biến đổi khí hậu; tương lai bền vững dựa vào **năng lượng tái tạo** kết hợp **sử dụng điện tiết kiệm, hiệu quả**.',
    },
    sections: [
      {
        id: 'sec-vl9-nlcs-vong-nang-luong',
        heading: '1. Vòng năng lượng trên Trái Đất: Quang hợp và Tuần hoàn nước',
        body: 'Hầu hết mọi quá trình tự nhiên trên Trái Đất đều được vận hành bởi năng lượng bức xạ từ **Mặt Trời**:\n- **Quang hợp & Chuỗi thức ăn**: Thực vật hấp thụ **quang năng** Mặt Trời chuyển hóa thành **hóa năng** tích trữ trong chất hữu cơ; năng lượng truyền tiếp qua động vật ăn cỏ, ăn thịt và con người (mỗi bậc luôn thất thoát một phần thành nhiệt năng).\n- **Vòng tuần hoàn nước & Thủy điện**: **Nhiệt năng** Mặt Trời làm bốc hơi nước biển $\\to$ ngưng tụ thành mây, rơi xuống vùng núi cao tích trữ **thế năng trọng trường** $\\to$ chảy thành sông suối và đổ qua đập thủy điện chuyển thành **động năng** quay tuabin phát **điện năng**.',
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp chuỗi chuyển hóa năng lượng tạo ra Điện năng từ Thủy điện',
          prompt: 'Sắp xếp đúng thứ tự dòng chảy năng lượng từ Mặt Trời đến bóng đèn gia đình:',
          correctOrder: [
            '1. Bức xạ Mặt Trời (Quang/Nhiệt năng) làm bốc hơi nước đại dương',
            '2. Hơi nước ngưng tụ tạo mưa rơi xuống hồ chứa trên núi cao (Thế năng trọng trường)',
            '3. Nước đổ từ đập cao xuống làm quay cánh tuabin (Động năng)',
            '4. Máy phát điện cảm ứng điện từ chuyển cơ năng thành Điện năng truyền về nhà',
          ],
        },
      },
      {
        id: 'sec-vl9-nlcs-hoa-thach',
        heading: '2. Nhiên liệu hóa thạch và Tác động đến Biến đổi khí hậu',
        body: '**Than đá, dầu mỏ và khí thiên nhiên** hình thành từ xác sinh vật cổ đại bị vùi lấp dưới lòng đất qua **hàng triệu năm** chịu áp suất và nhiệt độ cao. Do tốc độ khai thác nhanh gấp hàng triệu lần tốc độ tạo thành, đây là nguồn **năng lượng không tái tạo** sẽ sớm cạn kiệt.\n\n**Ưu điểm**: Mật độ năng lượng cao, dễ khai thác quy mô lớn và vận hành ổn định không phụ thuộc nắng gió. **Nhược điểm nghiêm trọng**: Khi đốt phát thải lượng lớn khí **$\\text{CO}_2$** (tăng hiệu ứng nhà kính, làm Trái Đất nóng lên, tan băng, dâng mực nước biển) cùng khí độc $\\text{SO}_2, \\text{NO}_x$ gây mưa acid và bụi mịn ô nhiễm không khí.',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy nhầm Khí thiên nhiên (Natural Gas) là "năng lượng tái tạo"!',
            content: 'Dù có chữ *"thiên nhiên"* và đốt sạch hơn than đá, **khí thiên nhiên ($\\text{CH}_4$)** vẫn là **nhiên liệu hóa thạch KHÔNG tái tạo** hình thành qua hàng triệu năm và vẫn phát thải $\\text{CO}_2$ khi cháy!',
          },
        ],
      },
      {
        id: 'sec-vl9-nlcs-tai-tao-xanh',
        heading: '3. Năng lượng tái tạo và Giải pháp Chuyển dịch xanh bền vững',
        body: 'Để bảo đảm an ninh năng lượng và giảm phát thải khí nhà kính, thế giới đang chuyển dịch mạnh sang các **nguồn năng lượng tái tạo** (liên tục được thiên nhiên bổ sung):',
        comparisonTable: {
          headers: ['Nguồn năng lượng tái tạo', 'Cơ chế chuyển hóa điện năng', 'Ưu điểm chính', 'Thách thức kĩ thuật'],
          rows: [
            ['**Năng lượng Mặt Trời**', 'Pin quang điện chuyển thẳng Quang năng $\\to$ Điện năng', 'Vô tận, lắp đặt linh hoạt trên mái nhà, không phát thải khi chạy', 'Phụ thuộc ngày/đêm, mây mưa; cần hệ pin lưu trữ'],
            ['**Năng lượng Gió**', 'Động năng gió $\\to$ quay tuabin $\\to$ Điện năng', 'Phát thải cực thấp ($\\approx 11\\text{ g CO}_2/\\text{kWh}$), tận dụng vùng biển', 'Phụ thuộc tốc độ gió, vốn đầu tư ban đầu cao'],
            ['**Thủy triều & Sóng biển**', 'Chênh lệch mực nước lên xuống quay tuabin', 'Dự báo chu kì cực chính xác theo Mặt Trăng', 'Chi phí xây dựng và chống ăn mòn nước mặn lớn'],
            ['**Sinh khối & Địa nhiệt**', 'Đốt sinh khối/Biogas hoặc hơi nước nóng lòng đất quay tuabin', 'Phát điện ổn định $24/7$, tận dụng phế phẩm nông nghiệp', 'Giới hạn vùng địa chất (địa nhiệt) và quản lí bền vững nguồn sinh khối'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Bốn giải pháp tiết kiệm điện thực tế xây dựng "Thành phố Xanh"',
            content: '1) Tắt hoàn toàn thiết bị khi không sử dụng, 2) Chỉnh điều hòa ở mức $26^\\circ\\text{C}\\text{–}28^\\circ\\text{C}$ thay vì $16^\\circ\\text{C}$, 3) Thay đèn sợi đốt bằng đèn LED và hạn chế mở tủ lạnh liên tục, 4) Kết hợp sử dụng điện Mặt Trời áp mái và giao thông điện/công cộng.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-vl9-nlcs-1',
        level: 'co_ban',
        title: 'So sánh lượng phát thải $\\text{CO}_2$ giữa nhiệt điện than và điện Mặt Trời',
        problem: 'Giả sử $1\\text{ kWh}$ nhiệt điện than phát thải trung bình $980\\text{ g CO}_2$, còn điện Mặt Trời vòng đời chỉ phát thải khoảng $45\\text{ g CO}_2$. Một gia đình tiêu thụ $300\\text{ kWh/tháng}$ nếu chuyển sang dùng điện Mặt Trời sẽ cắt giảm được bao nhiêu $\\text{kg CO}_2$ mỗi tháng?',
        steps: [
          {
            title: 'Bước 1: Tính lượng $\\text{CO}_2$ tiết kiệm được trên mỗi $1\\text{ kWh}$',
            hint: 'Lấy hiệu $980 - 45$ ($\\text{g/kWh}$).',
            detail: '$\\Delta m_1 = 980 - 45 = 935\\text{ g CO}_2/\\text{kWh} = 0{,}935\\text{ kg CO}_2/\\text{kWh}$.',
          },
          {
            title: 'Bước 2: Nhân với tổng điện năng $300\\text{ kWh/tháng}$',
            hint: '$\\Delta m = 300 \\cdot 0{,}935$.',
            detail: '$\\Delta m = 280{,}5\\text{ kg CO}_2/\\text{tháng}$ (tương đương hơn $3{,}36\\text{ tấn CO}_2$ mỗi năm!).',
          },
          {
            title: 'Bước 3: Ý nghĩa môi trường',
            hint: 'Liên hệ vai trò giảm hiệu ứng nhà kính.',
            detail: 'Chuyển đổi sang năng lượng tái tạo cắt giảm trực tiếp lượng lớn khí nhà kính ở quy mô từng hộ gia đình.',
          },
        ],
        finalAnswer: 'Cắt giảm được $280{,}5\\text{ kg CO}_2$ mỗi tháng (hơn $3{,}36\\text{ tấn/năm}$).',
      },
      {
        id: 'ex-vl9-nlcs-2',
        level: 'van_dung',
        title: 'Phân tích bài toán kết hợp nhiều nguồn năng lượng cho đô thị bền vững',
        problem: 'Tại sao một thành phố hiện đại không thể chỉ lắp đặt $100\\%$ điện Mặt Trời mà không có hệ thống lưu trữ hay các nguồn bổ trợ (điện gió, thủy điện tích năng, sinh khối)?',
        steps: [
          {
            title: 'Bước 1: Phân tích tính gián đoạn của bức xạ Mặt Trời',
            hint: 'Ban đêm và những ngày mưa bão công suất pin Mặt Trời bằng bao nhiêu?',
            detail: 'Ban đêm pin Mặt Trời không phát điện ($0\\text{ W}$), trong khi nhu cầu chiếu sáng và sinh hoạt buổi tối (18h–21h) lại đạt đỉnh!',
          },
          {
            title: 'Bước 2: Nêu giải pháp cân bằng phụ tải lưới điện xanh',
            hint: 'Kết hợp lưu trữ năng lượng và đa dạng nguồn tái tạo.',
            detail: 'Cần phối hợp **pin lưu trữ năng lượng (BESS)** hoặc **thủy điện tích năng** (bơm nước lên hồ buổi trưa thừa nắng, xả phát điện buổi tối) cùng điện gió và sinh khối.',
          },
          {
            title: 'Bước 3: Kết hợp quản lí nhu cầu phía người dùng',
            hint: 'Giảm tiêu thụ giờ cao điểm bằng thiết bị hiệu suất cao.',
            detail: 'Sự kết hợp đa nguồn tái tạo + lưu trữ + tiết kiệm năng lượng tạo ra lưới điện vừa xanh vừa ổn định $24/7$.',
          },
        ],
        finalAnswer: 'Do điện Mặt Trời gián đoạn theo ngày/đêm và thời tiết, cần kết hợp lưu trữ năng lượng và đa nguồn tái tạo bổ trợ.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-vl9-nlcs-1',
        kind: 'single_choice',
        question: 'Nguồn năng lượng nào dưới đây **KHÔNG** phải là nguồn năng lượng tái tạo?',
        options: [
          'Năng lượng gió ngoài khơi',
          'Năng lượng bức xạ Mặt Trời',
          'Năng lượng thủy triều và sóng biển',
          'Khí thiên nhiên (Natural Gas)',
        ],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Gió là nguồn năng lượng tái tạo luôn được bổ sung tự nhiên.',
          'Sai: Năng lượng Mặt Trời là nguồn tái tạo dồi dào nhất.',
          'Sai: Thủy triều và sóng biển là nguồn năng lượng tái tạo.',
          'Chính xác! Khí thiên nhiên là nhiên liệu hóa thạch hình thành qua hàng triệu năm nên là nguồn KHÔNG tái tạo.',
        ],
      },
      {
        id: 'cp-vl9-nlcs-2',
        kind: 'true_false_4',
        question: 'Xét vòng năng lượng trên Trái Đất và chuyển dịch năng lượng bền vững. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Hầu hết năng lượng vận hành các quá trình tự nhiên và sự sống trên Trái Đất có nguồn gốc từ Mặt Trời.',
            isTrue: true,
            explanation: 'Đúng: Quang hợp, vòng tuần hoàn nước, gió và cả nhiên liệu hóa thạch cổ đại đều khởi nguồn từ Mặt Trời.',
          },
          {
            label: 'b',
            text: 'Trong quá trình quang hợp, cây xanh chuyển hóa quang năng thành hóa năng tích trữ trong hợp chất hữu cơ.',
            isTrue: true,
            explanation: 'Đúng: Đây là bước mở đầu đưa năng lượng Mặt Trời vào chuỗi thức ăn sinh giới.',
          },
          {
            label: 'c',
            text: 'Đốt than đá và dầu mỏ thải ra khí $\\text{O}_2$ là nguyên nhân chính gây hiệu ứng nhà kính và biến đổi khí hậu.',
            isTrue: false,
            explanation: 'Sai: Đốt nhiên liệu hóa thạch tiêu thụ $\\text{O}_2$ và thải ra khí nhà kính **$\\text{CO}_2$**!',
          },
          {
            label: 'd',
            text: 'Tắt thiết bị khi không dùng, chỉnh điều hòa hợp lí và thay đèn sợi đốt bằng đèn LED là các biện pháp tiết kiệm năng lượng hiệu quả.',
            isTrue: true,
            explanation: 'Đúng: Vừa giảm chi phí tiền điện vừa giảm phát thải khí nhà kính.',
          },
        ],
      },
      {
        id: 'cp-vl9-nlcs-3',
        kind: 'short_answer',
        question: 'Khí nhà kính chủ yếu sinh ra khi đốt nhiên liệu hóa thạch (than đá, dầu mỏ, khí tự nhiên) làm Trái Đất nóng lên có công thức hóa học là gì?',
        acceptedAnswers: ['CO2', 'co2', 'CO₂'],
        explanation: 'Carbon dioxide (**$\\text{CO}_2$**) là khí nhà kính chính phát sinh từ đốt nhiên liệu hóa thạch.',
      },
      {
        id: 'cp-vl9-nlcs-4',
        kind: 'matching',
        question: 'Ghép mỗi nguồn năng lượng với đặc trưng đúng của nó:',
        pairs: [
          { left: 'Than đá, dầu mỏ, khí tự nhiên', right: 'Nhiên liệu hóa thạch hình thành hàng triệu năm, không tái tạo' },
          { left: 'Pin quang điện (Mặt Trời)', right: 'Biến đổi trực tiếp quang năng thành điện năng, không phát thải khi chạy' },
          { left: 'Nước tích trữ trên hồ đập cao', right: 'Chứa thế năng trọng trường lớn dùng phát thủy điện' },
          { left: 'Thực vật xanh quang hợp', right: 'Chuyển hóa quang năng Mặt Trời thành hóa năng nuôi chuỗi thức ăn' },
        ],
        explanation: 'Nắm vững mối liên hệ giữa vòng năng lượng tự nhiên, nhiên liệu hóa thạch và năng lượng tái tạo là trọng tâm Bài 16 lớp 9.',
      },
    ],
    flashcards: [
      { id: 'fc-vl9-nlcs-1', front: 'Nguồn gốc chủ yếu của năng lượng vận hành sự sống và thời tiết trên Trái Đất?', back: 'Năng lượng bức xạ từ **Mặt Trời**.', tag: 'Vòng năng lượng' },
      { id: 'fc-vl9-nlcs-2', front: 'Quá trình chuyển hóa năng lượng trong vòng tuần hoàn nước tạo thủy điện?', back: 'Nhiệt/Quang năng Mặt Trời (bốc hơi) $\\to$ Thế năng (nước trên cao) $\\to$ Động năng (nước chảy) $\\to$ Điện năng (tuabin).', tag: 'Thủy điện' },
      { id: 'fc-vl9-nlcs-3', front: 'Kể tên 3 loại nhiên liệu hóa thạch chính và nhược điểm lớn nhất của chúng?', back: 'Than đá, dầu mỏ, khí thiên nhiên — không tái tạo (sẽ cạn kiệt) và khi đốt thải $\\text{CO}_2$ gây biến đổi khí hậu.', tag: 'Hóa thạch' },
      { id: 'fc-vl9-nlcs-4', front: 'Nhược điểm chung của điện Mặt Trời và điện Gió là gì và khắc phục ra sao?', back: 'Tính gián đoạn theo thời tiết/ngày đêm; khắc phục bằng pin lưu trữ, thủy điện tích năng và phối hợp đa nguồn tái tạo.', tag: 'Tái tạo' },
    ],
    keyTakeaways: [
      'Mặt Trời là nguồn gốc khởi phát của quang hợp, chuỗi thức ăn, gió, vòng tuần hoàn nước và cả nhiên liệu hóa thạch.',
      'Than đá, dầu mỏ, khí tự nhiên là nguồn không tái tạo, phát thải $\\text{CO}_2$ gây hiệu ứng nhà kính và biến đổi khí hậu.',
      'Năng lượng tái tạo (Mặt Trời, gió, thủy triều, địa nhiệt, sinh khối) sạch và bền vững nhưng cần giải pháp lưu trữ và đa dạng hóa.',
      'Sử dụng năng lượng tiết kiệm, hiệu quả là trách nhiệm thiết thực nhất để xây dựng tương lai xanh.',
    ],
    practiceExamTopic: 'Năng lượng với cuộc sống, Nhiên liệu hóa thạch và Năng lượng tái tạo',
    relatedLabIds: [
      'vat-li-12-cam-ung-dien-tu-faraday',
      'vat-li-12-may-bien-ap-truyen-tai-dien',
    ],
  },
];
