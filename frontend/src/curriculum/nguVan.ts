import type { CurriculumLesson } from './types';

export const NGU_VAN_LESSONS: CurriculumLesson[] = [
  {
    id: 'cur-nguvan-09-bien-phap-tu-tu-tho-tru-tinh',
    subject: 'ngu_van',
    subjectLabel: 'Ngữ văn',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Tiếng Việt thực hành & Đọc hiểu Thơ trữ tình hiện đại',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Hệ thống Biện pháp tu từ và Phương pháp phân tích Thơ trữ tình hiện đại',
    subtitle: 'Phân biệt sắc bén Ẩn dụ vs Hoán dụ, nắm công thức 3 ý phân tích hiệu quả tu từ và 4 bước giải mã hình ảnh – nhịp điệu thơ hiện đại',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['biện pháp tu từ', 'ẩn dụ', 'hoán dụ', 'thơ trữ tình', 'đọc hiểu thơ', 'lớp 9'],
    warmup: {
      hookQuestion: 'Cùng gọi tên sự vật bằng một tên khác, tại sao "Ngày ngày mặt trời đi qua trên lăng / Thấy một mặt trời trong lăng rất đỏ" là Ẩn dụ, còn "Áo nâu liền với áo xanh" lại là Hoán dụ?',
      realWorldContext: 'Sự khác biệt nằm ở **mối liên hệ bên trong**: Bác Hồ được ví như "mặt trời" vì có điểm **tương đồng** (tỏa ánh sáng soi đường cho dân tộc $\\rightarrow$ Ẩn dụ), còn "áo nâu – áo xanh" gọi thay cho nông dân và công nhân dựa trên dấu hiệu **gần gũi, đi liền nhau** là trang phục ($\\rightarrow$ Hoán dụ). Hiểu bản chất giúp bạn lấy trọn điểm đọc hiểu và cảm thụ thơ!',
      quickTakeaway: '**Ẩn dụ** dựa trên quan hệ **tương đồng** (giống nhau về phẩm chất/hình dáng); **Hoán dụ** dựa trên quan hệ **tương cận** (bộ phận – toàn thể, vật chứa – vật bị chứa, dấu hiệu – sự vật); phân tích tu từ luôn trả lời đủ 3 tầng: **Chỉ tên + Dẫn chứng + Tác dụng (Nghệ thuật & Nội dung)**.',
    },
    sections: [
      {
        id: 'sec-he-thong-tu-tu',
        heading: '1. Phân loại 7 Biện pháp tu từ trọng tâm và Cách phân biệt Ẩn dụ – Hoán dụ',
        body: 'Trong đề thi vào lớp 10 và tốt nghiệp THPT, câu hỏi nhận diện và nêu tác dụng biện pháp tu từ chiếm từ $1{,}0$ đến $1{,}5$ điểm cực kì dễ ăn trọn nếu nắm đúng bản chất từng phép tu từ: So sánh, Nhân hóa, Ẩn dụ, Hoán dụ, Điệp ngữ, Liệt kê và Tương phản (Đối lập).',
        comparisonTable: {
          headers: ['Biện pháp tu từ', 'Bản chất ngôn ngữ', 'Ví dụ tiêu biểu', 'Hiệu quả thẩm mĩ cốt lõi'],
          rows: [
            ['**So sánh**', 'Đối chiếu hai đối tượng có nét giống nhau (có từ so sánh `như, tựa, là`)', '*Trẻ em như búp trên cành*', 'Tăng tính gợi hình, cụ thể hóa điều trừu tượng'],
            ['**Nhân hóa**', 'Gán hành động, tâm trạng của người cho vật/thiên nhiên', '*Sông được lúc dềnh dàng / Chim bắt đầu vội vã*', 'Làm cảnh vật trở nên có hồn, sống động, gần gũi'],
            ['**Ẩn dụ**', 'So sánh ngầm dựa trên nét **tương đồng** (ẩn vế được so sánh)', '*Thuyền về có nhớ bến chăng* (thuyền = người đi, bến = người ở lại)', 'Tạo hàm súc, đa nghĩa, gợi liên tưởng sâu xa'],
            ['**Hoán dụ**', 'Gọi sự vật bằng dấu hiệu **gần gũi (tương cận)** gắn liền với nó', '*Bàn tay ta làm nên tất cả* (bàn tay = người lao động)', 'Tạo ấn tượng đậm nét, cụ thể hóa đối tượng'],
            ['**Điệp ngữ / Điệp cấu trúc**', 'Lặp lại từ ngữ hoặc kiểu câu có chủ ý nghệ thuật', '*Bác đã đi rồi sao, Bác ơi!*', 'Tạo âm hưởng nhịp nhàng, nhấn mạnh cảm xúc mãnh liệt'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức 3 bước trả lời câu hỏi tác dụng Biện pháp tu từ (Không bao giờ thiếu ý)',
            content: '1. **Gọi đúng tên + Chỉ rõ từ ngữ biểu hiện** (bắt buộc trích ngắn từ ngữ trong ngữ liệu).\n2. **Tác dụng về Nghệ thuật (Hình thức)**: giúp câu thơ/câu văn sinh động, giàu hình ảnh, tăng nhịp điệu và sức biểu cảm.\n3. **Tác dụng về Nội dung & Tư tưởng**: khắc họa cụ thể hình ảnh/trạng thái gì + thể hiện tình cảm, thái độ nào của tác giả (ca ngợi, trân trọng, xót xa, phê phán...).',
            copyableFormula: '\\text{Chỉ tên + Trích từ ngữ} \\longrightarrow \\text{Hiệu quả Nghệ thuật} \\longrightarrow \\text{Ý nghĩa Nội dung và Thái độ}',
          },
          {
            kind: 'trap',
            title: 'Hai lỗi mất nửa số điểm khi trả lời câu Biện pháp tu từ',
            content: '1) **Chỉ gọi tên mà quên trích từ ngữ** thể hiện biện pháp đó trong văn bản.\n2) **Chỉ viết chung chung** *"làm câu thơ thêm hay, sinh động, gợi cảm"* mà KHÔNG gắn chặt với nội dung cụ thể của câu thơ và cảm xúc riêng của tác giả!',
          },
        ],
        embeddedLabId: 'ngu-van-08-he-thong-bien-phap-tu-tu',
      },
      {
        id: 'sec-doc-hieu-tho-hien-dai',
        heading: '2. Phương pháp 4 lớp giải mã Thơ trữ tình hiện đại (GDPT 2018)',
        body: 'Đề thi Ngữ văn theo chương trình GDPT 2018 sử dụng ngữ liệu **ngoài sách giáo khoa**, nên học sinh không thể học thuộc văn mẫu mà phải làm chủ công cụ phân tích thơ độc lập qua 4 lớp:\n1. **Lớp hình thức & Nhạc điệu**: thể thơ (lục bát, năm chữ, bảy chữ, tự do), vần, nhịp ngắt (nhịp chẵn êm đềm vs nhịp lẻ dồn dập, gãy khúc), thanh điệu bằng – trắc.\n2. **Lớp hình ảnh & Từ ngữ đắt giá**: phát hiện động từ mạnh, tính từ gợi cảm giác, từ láy, hình ảnh biểu tượng (ánh sáng, ngọn lửa, con sóng, dòng sông...).\n3. **Lớp chủ thể trữ tình & Mạch cảm xúc**: ai đang cất tiếng nói trong bài thơ? Cảm xúc vận động ra sao từ đầu đến cuối (hoài niệm $\\to$ trăn trở $\\to$ khát vọng)?\n4. **Lớp thông điệp nhân sinh**: bài thơ gửi gắm triết lí hay lời nhắc nhở nào về con người, quê hương, thời gian?',
        callouts: [
          {
            kind: 'intuition',
            title: 'Đọc thơ như "nghe một bản nhạc có hình ảnh"',
            content: 'Một câu thơ hay luôn đồng thời đánh vào **tai** (thanh bằng trầm lắng, thanh trắc gập ghềnh; nhịp $2/3$ hay $4/3$) và **mắt** (màu sắc, chuyển động, góc nhìn từ xa tới gần). Khi phân tích một khổ thơ, chỉ cần nhặt ra $2\\text{–}3$ từ đắt + $1$ nhịp điệu đặc sắc là bài viết lập tức sâu sắc khác hẳn việc diễn xuôi!',
          },
          {
            kind: 'tip',
            title: 'Tránh bệnh "diễn xuôi thơ" bằng cấu trúc Phân tích 3 nhịp',
            content: 'Không chép lại ý câu thơ bằng văn xuôi! Thay vào đó luôn đi theo trình tự: **Trích câu/từ đắt** $\\rightarrow$ **Chỉ ra tín hiệu nghệ thuật** (từ láy, ẩn dụ, nhịp thơ) $\\rightarrow$ **Bình sâu tầng nghĩa & rung động cảm xúc** đằng sau tín hiệu đó.',
          },
        ],
        embeddedLabId: 'ngu-van-12-song',
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép từng câu thơ kinh điển với biện pháp tu từ nổi bật nhất',
          pairs: [
            { left: '"Ngày ngày mặt trời đi qua trên lăng / Thấy một mặt trời trong lăng rất đỏ"', right: 'Ẩn dụ (ví Bác Hồ như mặt trời soi sáng)' },
            { left: '"Áo chàm đưa buổi phân li / Cầm tay nhau biết nói gì hôm nay"', right: 'Hoán dụ (áo chàm chỉ đồng bào Việt Bắc)' },
            { left: '"Sương chùng chình qua ngõ / Hình như thu đã về"', right: 'Nhân hóa (sương mang dáng vẻ chậm rãi như người)' },
            { left: '"Còn trời, còn nước, còn non / Còn cô bán rượu anh còn say sưa"', right: 'Điệp ngữ (lặp từ "còn" tạo âm hưởng ngân vang)' },
          ],
        },
      },
      {
        id: 'sec-van-dung-ngu-lieu-moi',
        heading: '3. Phân biệt Nhân vật trữ tình và Tác giả khi đọc ngữ liệu thơ mới',
        body: 'Khi gặp một bài thơ mới hoàn toàn trong phòng thi, cần xác định rõ **chủ thể trữ tình** (có thể xuất hiện trực tiếp qua đại từ *tôi, ta, em, anh* hoặc ẩn mình đứng sau bức tranh thiên nhiên). Mọi cảm nhận phải bám sát từ ngữ trong văn bản, kết nối mạch cảm xúc xuyên suốt toàn bài thay vì bình tán tách rời từng câu.',
      },
    ],
    workedExamples: [
      {
        id: 'ex-nv9-1',
        level: 'co_ban',
        title: 'Phân tích trọn vẹn tác dụng biện pháp tu từ theo công thức 3 bước',
        problem: 'Chỉ ra và nêu tác dụng của biện pháp tu từ nổi bật trong hai câu thơ (Hữu Thỉnh, *Sang thu*): *"Sông được lúc dềnh dàng / Chim bắt đầu vội vã"*.',
        steps: [
          {
            title: 'Bước 1: Gọi đúng tên và trích dẫn từ ngữ biểu hiện',
            hint: 'Chú ý cách dùng từ chỉ trạng thái con người (`dềnh dàng`, `vội vã`) cho sông, chim và sự đối lập giữa hai câu.',
            detail: 'Hai câu thơ sử dụng kết hợp hai biện pháp tu từ nổi bật: **Nhân hóa** (qua hai từ láy chỉ tâm thế con người `dềnh dàng` cho dòng sông, `vội vã` cho cánh chim) và **Đối lập / Tương phản** (`sông dềnh dàng` >< `chim vội vã`).',
          },
          {
            title: 'Bước 2: Nêu hiệu quả về mặt Nghệ thuật',
            hint: 'Gắn với sức gợi hình, gợi cảm và nhịp điệu thơ 5 chữ.',
            detail: 'Về nghệ thuật: làm cho bức tranh thiên nhiên lúc giao mùa trở nên sống động, có hồn, giàu sức gợi hình và tạo nhịp điệu cân xứng, hài hòa.',
          },
          {
            title: 'Bước 3: Nêu hiệu quả về Nội dung và Tâm hồn tác giả',
            hint: 'Dòng sông khoan thai êm trôi vs đàn chim hối hả bay tránh rét báo hiệu thu đã sang sâu.',
            detail: 'Về nội dung: khắc họa tinh tế hai chuyển động trái chiều nhưng cùng chung tín hiệu thu sang (sông mùa thu bớt chảy xiết trở nên thong thả; đàn chim cảm nhận hơi lạnh đang tới nên gấp gáp bay về phương Nam), qua đó bộc lộ tâm hồn nhạy cảm và tình yêu thiên nhiên thiết tha của nhà thơ.',
          },
        ],
        finalAnswer: 'Nhân hóa (`dềnh dàng`, `vội vã`) kết hợp Đối lập $\\rightarrow$ giúp bức tranh giao mùa sống động, khắc họa tinh tế chuyển động của thiên nhiên lúc sang thu và tâm hồn nhạy cảm của tác giả.',
      },
      {
        id: 'ex-nv9-2',
        level: 'van_dung',
        title: 'Phân tích đoạn thơ trữ tình theo 4 lớp (Tránh diễn xuôi thơ)',
        problem: 'Viết dàn ý phân tích đoạn thơ sau (Bằng Việt, *Bếp lửa*): *"Lận đận đời bà biết mấy nắng mưa / Mấy chục năm rồi, đến tận bây giờ / Bà vẫn giữ thói quen dậy sớm / Nhóm bếp lửa ấp iu nồng đượm..."*.',
        steps: [
          {
            title: 'Bước 1: Nhặt tín hiệu ngôn ngữ đắt giá (Từ láy, Ẩn dụ, Đảo ngữ)',
            hint: 'Để ý đảo ngữ `Lận đận` lên đầu câu, ẩn dụ `nắng mưa`, và từ láy sáng tạo `ấp iu`.',
            detail: 'Đảo từ láy `Lận đận` lên đầu câu kết hợp ẩn dụ `nắng mưa` nhấn mạnh gánh nặng gian truân, vất vả suốt cuộc đời bà. Cụm `mấy chục năm rồi, đến tận bây giờ` khẳng định sự bền bỉ không đổi thay theo năm tháng.',
          },
          {
            title: 'Bước 2: Giải mã tầng nghĩa biểu tượng của động từ `nhóm` và từ láy `ấp iu`',
            hint: '`ấp iu` gợi đồng thời đôi bàn tay khéo léo chắt chiu ngọn lửa và tình thương ấp ủ cháu.',
            detail: 'Từ láy `ấp iu` kết hợp `nồng đượm` vừa tả bàn tay bà kiên nhẫn, chắt chiu giữ từng tia lửa, vừa gợi hơi ấm yêu thương chở che. Bà không chỉ nhóm lửa nấu ăn mà đang nhóm lên niềm tin, sức sống và kí ức tuổi thơ cho cháu.',
          },
          {
            title: 'Bước 3: Khái quát mạch cảm xúc và thông điệp',
            hint: 'Tình cảm của người cháu phương xa dành cho bà.',
            detail: 'Giọng thơ tâm tình, ấm áp thể hiện lòng biết ơn sâu nặng, sự thấu hiểu những hi sinh thầm lặng của bà và khẳng định giá trị thiêng liêng của gia đình trong hành trình trưởng thành mỗi người.',
          },
        ],
        finalAnswer: 'Dàn ý đi từ tín hiệu nghệ thuật (`lận đận`, `nắng mưa`, `ấp iu`) $\\rightarrow$ biểu tượng bếp lửa tình bà $\\rightarrow$ thông điệp tri ân gia đình, không rơi vào diễn xuôi.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-nv9-1',
        kind: 'single_choice',
        question: 'Trong hai câu thơ *"Áo nâu liền với áo xanh / Nông thôn cùng với thị thành đứng lên"* (Tố Hữu), cụm từ `áo nâu`, `áo xanh` sử dụng biện pháp tu từ nào?',
        options: ['Hoán dụ', 'Ẩn dụ', 'So sánh', 'Nói giảm nói tránh'],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Lấy dấu hiệu trang phục gắn liền (`áo nâu` chỉ người nông dân, `áo xanh` chỉ người công nhân) là quan hệ gần gũi (tương cận) $\\rightarrow$ **Hoán dụ**.',
          'Sai: Ẩn dụ dựa trên nét tương đồng giống nhau về phẩm chất, không phải dấu hiệu trang phục đi liền.',
          'Sai: không có hai vế đối chiếu trực tiếp qua từ so sánh.',
          'Sai: không nhằm làm nhẹ cảm giác đau buồn hay ghê sợ.',
        ],
      },
      {
        id: 'cp-nv9-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nhận định về kỹ năng phân tích Thơ trữ tình hiện đại:',
        statements: [
          {
            label: 'a',
            text: 'Ẩn dụ là phép tu từ gọi tên sự vật này bằng tên sự vật khác có nét tương đồng với nó.',
            isTrue: true,
            explanation: 'Đúng: Tương đồng là cơ sở cốt lõi phân biệt Ẩn dụ với Hoán dụ (tương cận).',
          },
          {
            label: 'b',
            text: 'Khi phân tích tác dụng biện pháp tu từ, chỉ cần nêu đúng tên biện pháp là đã đủ trọn vẹn ý trả lời.',
            isTrue: false,
            explanation: 'Sai: Phải đủ 3 phần: Gọi tên + Trích từ ngữ biểu hiện + Tác dụng về Nghệ thuật và Nội dung/Tình cảm tác giả.',
          },
          {
            label: 'c',
            text: 'Nhịp thơ và hệ thống thanh điệu bằng – trắc góp phần trực tiếp tạo nên âm hưởng và truyền tải cảm xúc của bài thơ.',
            isTrue: true,
            explanation: 'Đúng: Ví dụ thanh trắc dày tạo cảm giác gập ghềnh, dữ dội; thanh bằng mở ra âm hưởng êm ái, mênh mang.',
          },
          {
            label: 'd',
            text: 'Trong thơ trữ tình, chủ thể trữ tình luôn đồng nhất hoàn toàn với bản thân nhà thơ ngoài đời thực và phải xưng "tôi".',
            isTrue: false,
            explanation: 'Sai: Chủ thể trữ tình có thể ẩn mình không xuất hiện đại từ xưng hô hoặc hóa thân vào một nhân vật khác (như người chinh phụ, người lính, người mẹ).',
          },
        ],
      },
      {
        id: 'cp-nv9-3',
        kind: 'short_answer',
        question: 'Biện pháp tu từ nào gọi tên sự vật, hiện tượng này bằng tên sự vật, hiện tượng khác có quan hệ **gần gũi (tương cận)** với nó (như lấy bộ phận gọi toàn thể)?',
        acceptedAnswers: ['hoán dụ', 'phép hoán dụ', 'hoan du'],
        explanation: 'Hoán dụ dựa trên quan hệ tương cận (gần gũi thực tế), đối lập với Ẩn dụ dựa trên quan hệ tương đồng.',
      },
      {
        id: 'cp-nv9-4',
        kind: 'matching',
        question: 'Ghép mỗi dấu hiệu thơ ca với hiệu quả nghệ thuật thường thấy:',
        pairs: [
          { left: 'Đảo ngữ đưa tính từ/động từ lên đầu câu thơ', right: 'Nhấn mạnh đặc điểm, trạng thái gây ấn tượng mạnh ngay từ chữ đầu' },
          { left: 'Sử dụng nhiều thanh bằng liên tiếp ở cuối câu', right: 'Gợi không gian mở rộng, âm hưởng êm đềm, lắng đọng' },
          { left: 'Câu hỏi tu từ (không dùng để hỏi lấy thông tin)', right: 'Bộc lộ trực tiếp nỗi băn khoăn, khắc khoải hoặc lời khẳng định sâu sắc' },
          { left: 'Liệt kê tăng tiến các hình ảnh/động từ', right: 'Khắc họa trọn vẹn quy mô, nhịp điệu dồn dập hoặc sự phong phú của đời sống' },
        ],
        explanation: 'Nhận diện nhanh các tín hiệu nghệ thuật này giúp bạn phân tích trôi chảy mọi bài thơ mới ngoài sách giáo khoa.',
      },
    ],
    flashcards: [
      { id: 'fc-nv9-1', front: 'Điểm khác nhau cốt lõi nhất giữa Ẩn dụ và Hoán dụ?', back: '**Ẩn dụ**: dựa trên nét **tương đồng** (giống nhau về phẩm chất/hình thức). **Hoán dụ**: dựa trên quan hệ **tương cận** (gần gũi thực tế: bộ phận – toàn thể, vật chứa – vật bị chứa, dấu hiệu – sự vật).', tag: 'Tu từ' },
      { id: 'fc-nv9-2', front: 'Công thức 3 bước trả lời câu hỏi tác dụng Biện pháp tu từ?', back: '1) Gọi tên + trích từ ngữ; 2) Hiệu quả nghệ thuật (gợi hình, gợi cảm, nhịp điệu); 3) Nội dung cụ thể + thái độ, cảm xúc tác giả.', tag: 'Kỹ năng thi' },
      { id: 'fc-nv9-3', front: '4 lớp cần khai thác khi phân tích một bài thơ mới ngoài SGK?', back: '1) Thể thơ – Vần – Nhịp – Thanh điệu; 2) Hình ảnh – Từ ngữ đắt – Biện pháp tu từ; 3) Chủ thể trữ tình & Mạch cảm xúc; 4) Thông điệp nhân sinh.', tag: 'Đọc hiểu thơ' },
      { id: 'fc-nv9-4', front: 'Thế nào là lỗi "diễn xuôi thơ" và cách khắc phục?', back: 'Là chỉ kể lại nội dung câu thơ bằng văn xuôi mà bỏ quên hình thức nghệ thuật. Khắc phục: luôn bắt đầu bình từ từ ngữ, hình ảnh, nhịp điệu và biện pháp tu từ cụ thể.', tag: 'Bẫy viết' },
    ],
    keyTakeaways: [
      'Phân biệt sắc bén Ẩn dụ (quan hệ tương đồng) và Hoán dụ (quan hệ tương cận) để không mất điểm đọc hiểu.',
      'Mọi câu trả lời về tác dụng tu từ phải đầy đủ: Gọi tên + Trích dẫn chứng + Tác dụng Nghệ thuật + Ý nghĩa Nội dung & Cảm xúc.',
      'Phân tích thơ trữ tình hiện đại cần bám sát 4 lớp: Nhạc điệu – Hình ảnh/Từ ngữ – Mạch cảm xúc – Thông điệp.',
      'Tuyệt đối tránh diễn xuôi thơ; luôn khai thác các tín hiệu thẩm mĩ đắt giá như từ láy, đảo ngữ, biểu tượng và thanh điệu.',
    ],
    practiceExamTopic: 'Biện pháp tu từ và Phân tích Thơ trữ tình',
    relatedLabIds: [
      'ngu-van-08-he-thong-bien-phap-tu-tu',
      'ngu-van-09-bep-lua',
      'ngu-van-12-tay-tien',
      'ngu-van-12-song',
    ],
  },
  {
    id: 'cur-nguvan-10-nghe-thuat-tu-su-truyen-ngan',
    subject: 'ngu_van',
    subjectLabel: 'Ngữ văn',
    grade: 10,
    educationLevel: 'THPT',
    chapter: 'Đọc hiểu Văn bản Truyện ngắn hiện đại',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Nghệ thuật Tự sự: Tình huống truyện, Nhân vật và Điểm nhìn trần thuật',
    subtitle: 'Mở khóa 4 yếu tố cốt lõi của truyện ngắn hiện đại GDPT 2018: Người kể chuyện ngôi 1 – ngôi 3, dịch chuyển điểm nhìn, tình huống nhận thức và chi tiết đắt giá',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['truyện ngắn', 'người kể chuyện', 'điểm nhìn trần thuật', 'tình huống truyện', 'nhân vật', 'lớp 10'],
    warmup: {
      hookQuestion: 'Trong truyện ngắn *Chiếc thuyền ngoài xa* (Nguyễn Minh Châu), tại sao tác giả không kể thẳng cuộc đời người đàn bà hàng chài mà lại để nghệ sĩ nhiếp ảnh Phùng làm người kể chuyện chứng kiến hai cảnh tượng trái ngược?',
      realWorldContext: 'Chính việc chọn **người kể chuyện ngôi thứ nhất (Phùng)** với hành trình từ ngỡ ngàng trước vẻ đẹp nghệ thuật xa xăm đến bàng hoàng trước hiện thực khắc nghiệt đã kéo người đọc trực tiếp trải qua cú sốc nhận thức cùng nhân vật! Hiểu **Điểm nhìn trần thuật** và **Tình huống truyện** là chìa khóa đọc hiểu mọi truyện ngắn GDPT 2018.',
      quickTakeaway: 'Phân tích truyện ngắn không phải là tóm tắt lại cốt truyện, mà là giải mã **4 trụ cột tự sự**: Tình huống truyện – Người kể chuyện & Điểm nhìn – Nghệ thuật khắc họa nhân vật – Chi tiết nghệ thuật đắt giá.',
    },
    sections: [
      {
        id: 'sec-nguoi-ke-chuyen-diem-nhin',
        heading: '1. Người kể chuyện (Ngôi 1 vs Ngôi 3) và Điểm nhìn trần thuật',
        body: 'Trong lý thuyết tự sự học GDPT 2018, cần phân biệt rạch ròi **Người kể chuyện** (ai đang kể?) và **Điểm nhìn trần thuật** (câu chuyện đang được quan sát, đánh giá qua đôi mắt và tâm thế của ai?). Sự dịch chuyển linh hoạt điểm nhìn (từ bên ngoài vào bên trong tâm lí, từ người kể chuyện sang nhân vật) tạo chiều sâu đa thanh cho tác phẩm.',
        comparisonTable: {
          headers: ['Kiểu Người kể chuyện', 'Đặc điểm nhận diện', 'Điểm mạnh nghệ thuật', 'Ví dụ tiêu biểu'],
          rows: [
            ['**Ngôi thứ nhất** (xưng *tôi*)', 'Là một nhân vật trực tiếp tham gia hoặc chứng kiến sự việc', 'Tăng tính chân thực, giàu cảm xúc chủ quan, dễ bộc lộ trực tiếp nội tâm và chuyển biến nhận thức', 'Ông giáo (*Lão Hạc*), Phùng (*Chiếc thuyền ngoài xa*)'],
            ['**Ngôi thứ ba toàn tri**', 'Giấu mình, biết hết quá khứ – hiện tại và mọi suy nghĩ thầm kín của tất cả nhân vật', 'Bao quát rộng toàn cảnh xã hội, linh hoạt soi chiếu nhiều số phận cùng lúc', '*Chí Phèo* (Nam Cao), *Vợ chồng A Phủ* (Tô Hoài)'],
            ['**Ngôi thứ ba hạn tri**', 'Giấu mình nhưng chỉ bám sát điểm nhìn, cảm nhận và giới hạn hiểu biết của $1$ nhân vật trung tâm', 'Tạo cảm giác đồng cảm sâu sắc, giữ sự bất ngờ hồi hộp theo góc nhìn nhân vật', '*Hai đứa trẻ* (Thạch Lam — qua điểm nhìn Liên)'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'So sánh Điểm nhìn trần thuật với "Ống kính máy quay phim"',
            content: '**Người kể chuyện** là người thuyết minh bộ phim, còn **Điểm nhìn** là vị trí đặt ống kính camera: quay từ trên cao bao quát (điểm nhìn toàn tri bên ngoài) hay đặt camera ngay trên vai nhân vật để thấy thế giới qua nỗi sợ, niềm vui của riêng họ (điểm nhìn bên trong/hạn tri)!',
          },
          {
            kind: 'trap',
            title: 'Bẫy đồng nhất Người kể chuyện ngôi thứ nhất với Tác giả!',
            content: 'Không bao giờ viết *"Trong Lão Hạc, nhà văn Nam Cao xưng tôi đi thăm lão Hạc"*! Người xưng *tôi* là **nhân vật người kể chuyện** (ông giáo) — một hình tượng nghệ thuật do tác giả sáng tạo nên, khác với tác giả ngoài đời thực.',
          },
        ],
        embeddedLabId: 'ngu-van-12-chiec-thuyen-ngoai-xa',
      },
      {
        id: 'sec-tinh-huong-chi-tiet',
        heading: '2. Tình huống truyện và Chi tiết nghệ thuật "nhỏ mà có võ"',
        body: '**Tình huống truyện** là "cái hoàn cảnh có vấn đề" — sự kiện đặc biệt đẩy nhân vật vào bước ngoặt buộc phải bộc lộ toàn bộ tính cách và chiều sâu tâm lí (ví dụ: ông Hai nghe tin làng Chợ Dầu theo giặc trong *Làng*; Phùng phát hiện sự thật sau bức ảnh đẹp trong *Chiếc thuyền ngoài xa*).\n\n**Chi tiết nghệ thuật đắt giá** (như bát cháo hành của Thị Nở, tiếng sáo đêm tình mùa xuân ở Hồng Ngài, hay chiếc lược ngà ông Sáu tỉ mỉ khắc cho con) là "điểm tụ sóng" dồn nén tư tưởng nhân đạo của cả truyện ngắn.',
        callouts: [
          {
            kind: 'formula',
            title: 'Khung 4 bước phân tích Nhân vật trong Truyện ngắn',
            content: '1. **Hoàn cảnh & Tình huống thử thách**: nhân vật được đặt trong bối cảnh xã hội và biến cố nào?\n2. **Biện pháp khắc họa nhân vật**: ngoại hình, lời nói (đối thoại – độc thoại nội tâm), hành động, diễn biến tâm lí.\n3. **Phẩm chất, số phận & Ý nghĩa biểu tượng**: nhân vật đại diện cho tầng lớp, vẻ đẹp hay bi kịch nào?\n4. **Đánh giá tài năng & Tư tưởng tác giả**: thái độ cảm thương, trân trọng, phê phán và thông điệp nhân văn.',
            copyableFormula: '\\text{Tình huống} \\longrightarrow \\text{Ngoại hình / Hành động / Tâm lí} \\longrightarrow \\text{Bản chất và Biểu tượng} \\longrightarrow \\text{Tư tưởng nhân đạo}',
          },
        ],
        embeddedLabId: 'ngu-van-11-chi-pheo',
      },
      {
        id: 'sec-ngon-ngu-tran-thuat',
        heading: '3. Phân biệt Lời người kể chuyện, Lời nhân vật và Lời nửa trực tiếp',
        body: 'Trong truyện ngắn hiện đại (nhất là văn Nam Cao), bên cạnh lời kể khách quan và lời thoại trong ngoặc kép, còn xuất hiện **lời nửa trực tiếp**: câu văn vẫn giữ hình thức lời người kể chuyện ngôi thứ ba nhưng lại mang nguyên giọng điệu, cảm xúc, ý nghĩ bên trong của nhân vật (*"Hắn thèm lương thiện, hắn muốn làm hòa với mọi người biết bao!"*). Kỹ thuật này làm mờ ranh giới giữa người kể và nhân vật, tạo sức lay động nội tâm cực mạnh.',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo đọc nhanh 1 truyện ngắn lạ ngoài SGK trong 3 phút',
            content: 'Đọc lướt truyện với 4 câu hỏi ghi lề giấy nháp: **(1) Ai kể & theo ngôi nào?** $\\rightarrow$ **(2) Biến cố bước ngoặt (tình huống) nằm ở đoạn nào?** $\\rightarrow$ **(3) Nhân vật thay đổi tâm lí/nhận thức ra sao từ đầu đến cuối?** $\\rightarrow$ **(4) Chi tiết nào lặp lại hoặc gây ám ảnh nhất ở phần kết?**',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi khái niệm tự sự học với ví dụ tác phẩm tiêu biểu',
          pairs: [
            { left: 'Tình huống nhận thức sâu sắc về nghệ thuật & đời sống', right: 'Hai phát hiện trái ngược của Phùng (*Chiếc thuyền ngoài xa*)' },
            { left: 'Chi tiết nhỏ kết tinh giá trị nhân đạo thức tỉnh nhân tính', right: 'Bát cháo hành nóng của Thị Nở (*Chí Phèo*)' },
            { left: 'Tình huống thử thách tâm lí lòng yêu làng – yêu nước', right: 'Ông Hai nghe tin đồn làng Chợ Dầu theo giặc (*Làng*)' },
            { left: 'Người kể chuyện ngôi thứ ba bám theo điểm nhìn $1$ nhân vật', right: 'Phố huyện nghèo hiện lên qua đôi mắt xót thương của Liên (*Hai đứa trẻ*)' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-nv10-1',
        level: 'co_ban',
        title: 'Xác định Ngôi kể, Điểm nhìn và Tác dụng trên một đoạn trích tự sự',
        problem: 'Đọc đoạn trích (*Lão Hạc*, Nam Cao): *"Chao ôi! Đối với những người ở quanh ta, nếu ta không cố tìm mà hiểu họ, thì ta chỉ thấy họ gàn dở, ngu ngốc, bần tiện, xấu xa, bỉ ổi... toàn những cớ để cho ta tàn nhẫn; không bao giờ ta thấy họ là những người đáng thương..."*. Xác định ngôi kể, điểm nhìn và nêu tác dụng nghệ thuật của việc chọn ngôi kể này.',
        steps: [
          {
            title: 'Bước 1: Xác định ngôi kể và nhân vật kể chuyện',
            hint: 'Chú ý đại từ `ta` và giọng điệu suy tư của nhân vật ông giáo.',
            detail: 'Đoạn trích sử dụng **người kể chuyện ngôi thứ nhất** (nhân vật ông giáo — một trí thức nghèo giàu lòng trắc ẩn trực tiếp chứng kiến cuộc đời Lão Hạc).',
          },
          {
            title: 'Bước 2: Xác định điểm nhìn trần thuật',
            hint: 'Điểm nhìn chuyển từ cái nhìn bề ngoài sang chiều sâu thấu hiểu nhân sinh bên trong.',
            detail: 'Điểm nhìn bên trong gắn với sự chiêm nghiệm, tự thức tỉnh của ông giáo về cách nhìn nhận con người (từ nghi ngờ, đánh giá bề ngoài đến thấu hiểu bằng "đôi mắt của tình thương").',
          },
          {
            title: 'Bước 3: Đánh giá tác dụng nghệ thuật của lựa chọn ngôi kể',
            hint: 'Nêu ít nhất $2$ giá trị: độ chân thực khách quan và chiều sâu triết lí.',
            detail: 'Việc để ông giáo làm người kể chuyện vừa tăng tính chân thực, gần gũi như lời chứng sống động, vừa tạo không gian tự nhiên để đan xen những suy tư triết lí sâu sắc về nhân cách con người và thái độ sống bao dung.',
          },
        ],
        finalAnswer: 'Ngôi thứ nhất (ông giáo), điểm nhìn nội tâm chiêm nghiệm $\\rightarrow$ tăng độ chân thực và chiều sâu triết lí nhân đạo cho tác phẩm.',
      },
      {
        id: 'ex-nv10-2',
        level: 'van_dung',
        title: 'Phân tích vai trò của Tình huống truyện trong *Làng* (Kim Lân)',
        problem: 'Làm rõ tình huống truyện đặc sắc trong truyện ngắn *Làng* (Kim Lân) và chứng minh tình huống ấy đã soi sáng vẻ đẹp tâm hồn người nông dân trong kháng chiến như thế nào.',
        steps: [
          {
            title: 'Bước 1: Gọi tên chính xác tình huống truyện cốt lõi',
            hint: 'Đặt nhân vật yêu làng nhất vào đúng nỗi đau lớn nhất.',
            detail: 'Tình huống đầy éo le và thử thách: ông Hai — người nông dân nổi tiếng yêu và tự hào về làng Chợ Dầu — bất ngờ nghe tin đồn **làng mình theo giặc Việt gian** ngay tại nơi tản cư.',
          },
          {
            title: 'Bước 2: Phân tích diễn biến tâm lí nhân vật qua tình huống',
            hint: 'Theo dõi $3$ chặng: bàng hoàng tủi hổ $\\to$ đấu tranh nội tâm lựa chọn ("Làng thì yêu thật, nhưng làng theo Tây thì phải thù") $\\to$ vỡ òa hạnh phúc khi tin được cải chính.',
            detail: 'Từ chỗ cổ họng nghẹn ắng, cúi gằm mặt không dám đi đâu vì xấu hổ, ông Hai trải qua cuộc giằng xé nội tâm dữ dội rồi đi đến quyết định dứt khoát đặt Tổ quốc cao hơn làng quê riêng; đến khi tin được cải chính, ông sung sướng khoe cả việc "Tây nó đốt nhà tôi rồi" vì đó là minh chứng làng không theo giặc!',
          },
          {
            title: 'Bước 3: Rút ra giá trị tư tưởng và nghệ thuật xây dựng tình huống',
            hint: 'Tình yêu làng hòa quyện trong tình yêu nước.',
            detail: 'Tình huống căng thẳng như "lửa thử vàng" giúp Kim Lân khắc họa sinh động sự chuyển biến nhận thức của người nông dân Việt Nam mới: tình yêu làng quê gắn bó máu thịt và thống nhất sâu sắc với tình yêu Tổ quốc, tinh thần kháng chiến.',
          },
        ],
        finalAnswer: 'Tình huống tin đồn làng theo giặc đã đẩy tâm lí ông Hai lên cao trào, khẳng định vẻ đẹp hòa quyện giữa tình yêu làng và lòng yêu nước.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-nv10-1',
        kind: 'single_choice',
        question: 'Người kể chuyện giấu mình (không tham gia vào câu chuyện) nhưng biết hết mọi sự kiện quá khứ, hiện tại và suy nghĩ thầm kín trong tâm trí tất cả các nhân vật được gọi là:',
        options: [
          'Người kể chuyện ngôi thứ ba toàn tri',
          'Người kể chuyện ngôi thứ nhất',
          'Người kể chuyện ngôi thứ ba hạn tri',
          'Nhân vật trữ tình nhập vai',
        ],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! "Toàn tri" (biết tất cả) kết hợp ngôi kể giấu mình là đặc trưng của người kể chuyện ngôi thứ ba toàn tri.',
          'Sai: người kể chuyện ngôi thứ nhất trực tiếp xưng *tôi* và bị giới hạn tầm nhìn bởi trải nghiệm cá nhân.',
          'Sai: ngôi thứ ba hạn tri chỉ giới hạn tầm nhìn trong suy nghĩ và cảm nhận của $1$ (hoặc vài) nhân vật nhất định.',
          'Sai: nhân vật trữ tình là khái niệm của thể loại thơ, không phải tự sự.',
        ],
      },
      {
        id: 'cp-nv10-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nhận định về nghệ thuật Truyện ngắn hiện đại:',
        statements: [
          {
            label: 'a',
            text: 'Tình huống truyện là sự kiện, hoàn cảnh có vấn đề giúp thúc đẩy cốt truyện và làm bộc lộ rõ nhất tính cách, tâm lí nhân vật.',
            isTrue: true,
            explanation: 'Đúng: Tình huống truyện được ví như "hạt nhân" tạo nên sức căng và giá trị tư tưởng của truyện ngắn.',
          },
          {
            label: 'b',
            text: 'Trong một truyện ngắn, điểm nhìn trần thuật luôn cố định duy nhất một chỗ, không thể dịch chuyển giữa người kể chuyện và nhân vật.',
            isTrue: false,
            explanation: 'Sai: Truyện ngắn hiện đại rất hay dịch chuyển điểm nhìn linh hoạt (từ ngoài vào trong, từ nhân vật này sang nhân vật khác) để tạo góc nhìn đa chiều.',
          },
          {
            label: 'c',
            text: 'Lời nửa trực tiếp là hình thức hòa trộn giữa lời người kể chuyện ngôi thứ ba và giọng điệu, ý nghĩ bên trong của nhân vật.',
            isTrue: true,
            explanation: 'Đúng: Kỹ thuật này đặc biệt xuất sắc trong các truyện tâm lí hiện đại như tác phẩm của Nam Cao.',
          },
          {
            label: 'd',
            text: 'Người kể chuyện xưng "tôi" trong truyện ngắn hư cấu luôn đồng nhất tuyệt đối với tác giả ngoài đời thực.',
            isTrue: false,
            explanation: 'Sai: Người kể chuyện ngôi thứ nhất là một hình tượng nghệ thuật hư cấu trong văn bản, không đồng nhất với tác giả.',
          },
        ],
      },
      {
        id: 'cp-nv10-3',
        kind: 'short_answer',
        question: 'Trong truyện ngắn *Chí Phèo* (Nam Cao), chi tiết vật chất giản dị nào của Thị Nở đã đánh thức phần nhân tính lương thiện còn sót lại trong tâm hồn Chí Phèo?',
        acceptedAnswers: ['bát cháo hành', 'bat chao hanh'],
        explanation: 'Bát cháo hành nóng của Thị Nở là lần đầu tiên Chí Phèo nhận được sự chăm sóc chân thành từ tay một người đàn bà, khơi dậy khao khát làm người lương thiện.',
      },
      {
        id: 'cp-nv10-4',
        kind: 'matching',
        question: 'Ghép mỗi khái niệm tự sự học với chức năng cốt lõi của nó:',
        pairs: [
          { left: 'Cốt truyện', right: 'Chuỗi sự kiện được sắp xếp theo trình tự thời gian hoặc tâm lí có tính nhân quả' },
          { left: 'Điểm nhìn trần thuật', right: 'Vị trí quan sát, cảm nhận và đánh giá thế giới nghệ thuật trong truyện' },
          { left: 'Độc thoại nội tâm', right: 'Lời nhân vật tự trò chuyện với chính mình, phơi bày trực tiếp giằng xé tâm lí' },
          { left: 'Chi tiết nghệ thuật đắt giá', right: 'Yếu tố nhỏ nhưng mang sức chứa tư tưởng lớn, tạo dư âm cho cả truyện ngắn' },
        ],
        explanation: 'Sử dụng chính xác các thuật ngữ tự sự học này nâng tầm rõ rệt chất lượng bài viết nghị luận văn học THPT.',
      },
    ],
    flashcards: [
      { id: 'fc-nv10-1', front: 'Phân biệt Người kể chuyện và Điểm nhìn trần thuật?', back: '**Người kể chuyện**: ai là người đang kể (ngôi 1 / ngôi 3). **Điểm nhìn**: câu chuyện được quan sát, cảm nhận qua góc mắt và ý thức của ai (bên ngoài / bên trong).', tag: 'Tự sự học' },
      { id: 'fc-nv10-2', front: 'Ba loại tình huống truyện ngắn phổ biến nhất?', back: '1) Tình huống **hành động** (đẩy nhân vật tới lựa chọn dứt khoát); 2) Tình huống **tâm lí** (giằng xé nội tâm); 3) Tình huống **nhận thức** (ngộ ra chân lí sâu sắc).', tag: 'Tình huống' },
      { id: 'fc-nv10-3', front: 'Thế nào là lời nửa trực tiếp trong văn xuôi hiện đại?', back: 'Lời kể giữ ngôi thứ ba nhưng lại thấm đẫm trực tiếp cảm xúc, ngữ điệu, suy nghĩ chủ quan của nhân vật (không đóng ngoặc kép).', tag: 'Ngôn ngữ' },
      { id: 'fc-nv10-4', front: 'Lỗi lớn nhất cần tránh khi làm bài nghị luận phân tích nhân vật truyện ngắn?', back: 'Sa vào **kể lể, tóm tắt lại cốt truyện** thay vì phân tích tình huống, chi tiết, diễn biến tâm lí và nghệ thuật xây dựng nhân vật.', tag: 'Bẫy thi' },
    ],
    keyTakeaways: [
      'Không đồng nhất người kể chuyện ngôi thứ nhất (hình tượng nghệ thuật) với bản thân tác giả ngoài đời.',
      'Phân biệt sắc nét người kể chuyện ngôi 1, ngôi 3 toàn tri và ngôi 3 hạn tri cùng hiệu quả dịch chuyển điểm nhìn.',
      'Tình huống truyện và chi tiết nghệ thuật đắt giá là hai "điểm sáng" luôn cần mổ xẻ sâu khi phân tích truyện ngắn.',
      'Đọc hiểu truyện ngắn hiện đại luôn kết nối từ hình thức tự sự (ngôi kể, điểm nhìn, giọng điệu) đến chiều sâu tâm lí và thông điệp nhân văn.',
    ],
    practiceExamTopic: 'Nghệ thuật tự sự và Đọc hiểu Truyện ngắn hiện đại',
    relatedLabIds: [
      'ngu-van-08-lao-hac',
      'ngu-van-09-lang',
      'ngu-van-11-chi-pheo',
      'ngu-van-12-chiec-thuyen-ngoai-xa',
    ],
  },
  {
    id: 'cur-nguvan-11-nghi-luan-xa-hoi-4-buoc',
    subject: 'ngu_van',
    subjectLabel: 'Ngữ văn',
    grade: 11,
    educationLevel: 'THPT',
    chapter: 'Kỹ năng Viết: Văn bản Nghị luận xã hội',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Cấu trúc bài Nghị luận xã hội thuyết phục 4 bước chuẩn GDPT 2018',
    subtitle: 'Từ viết đoạn 200 chữ đến bài văn 600 chữ sắc bén: Giải thích gọn – Bàn luận đa chiều – Phản biện sâu – Dẫn chứng thời sự xác thực & Bài học hành động',
    level: 'luyen_thi',
    estimatedMinutes: 21,
    tags: ['nghị luận xã hội', 'lập luận', 'phản biện', 'dẫn chứng thực tế', 'GDPT 2018', 'lớp 11'],
    warmup: {
      hookQuestion: 'Cùng bàn về chủ đề "Bản lĩnh của người trẻ trước áp lực đồng trang lứa", tại sao có bài viết được chấm 9+ điểm còn nhiều bài khác viết rất dài nhưng lại chỉ dừng ở mức trung bình?',
      realWorldContext: 'Điểm số bài Nghị luận xã hội không đến từ độ dài hay lời hô hào sáo rỗng ("chúng ta cần phải..."), mà đến từ **tư duy sắc bén có chiều sâu**: lập luận mạch lạc theo cấu trúc 4 bước, có **góc nhìn phản biện thông minh** (tránh cực đoan một chiều) và **dẫn chứng đời sống tươi mới, cụ thể**.',
      quickTakeaway: 'Khung vàng Nghị luận xã hội 4 bước: **(1) Giải thích cốt lõi** $\\rightarrow$ **(2) Phân tích & Chứng minh đa chiều** $\\rightarrow$ **(3) Mở rộng – Phản biện sắc sảo** $\\rightarrow$ **(4) Bài học nhận thức & Hành động thực tế**.',
    },
    sections: [
      {
        id: 'sec-cau-truc-4-buoc-nlxh',
        heading: '1. Kiến trúc 4 bước của một bài / đoạn Nghị luận xã hội thuyết phục',
        body: 'Trong cấu trúc đề thi tốt nghiệp THPT mới (từ 2025 trở đi), câu Nghị luận xã hội có thể chiếm tới **$4{,}0$ điểm** (bài văn hoàn chỉnh khoảng 600 chữ) hoặc $2{,}0$ điểm (đoạn văn 200 chữ). Dù ở dung lượng nào, một bài lập luận chặt chẽ đều cần 4 mắt xích logic không thể thiếu:',
        comparisonTable: {
          headers: ['Bước triển khai', 'Tỉ trọng dung lượng', 'Câu hỏi định hướng tư duy', 'Tiêu chí ăn điểm cao'],
          rows: [
            ['**1. Mở vấn đề & Giải thích**', '$15\\%$', 'Khái niệm/hiện tượng này thực chất là gì?', 'Giải thích ngắn gọn $2\\text{–}3$ câu, trúng từ khóa cốt lõi, không dài dòng'],
            ['**2. Bàn luận & Chứng minh**', '$45\\%$', 'Tại sao quan trọng / Nguyên nhân là gì / Mang lại giá trị hay hệ lụy nào?', 'Chia $2\\text{–}3$ luận điểm rạch ròi (Cá nhân $\\rightarrow$ Cộng đồng), lồng ghép dẫn chứng cụ thể'],
            ['**3. Bàn luận mở rộng & Phản biện**', '$20\\%$', 'Có góc khuất, ranh giới hay ngoại lệ nào cần cảnh giác không?', 'Chỉ ra ranh giới mỏng manh (ví dụ: *tự tin $\\neq$ tự phụ*, *kiên trì $\\neq$ bảo thủ*)'],
            ['**4. Bài học nhận thức & Hành động**', '$20\\%$', 'Bản thân người trẻ cần làm cụ thể việc gì ngay hôm nay?', 'Giải pháp thực tế, chân thành, có thể đo lường — tránh khẩu hiệu sáo rỗng'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Công thức phân tích sâu một Dẫn chứng (Không kể lể dài dòng)',
            content: '$$\\text{Nêu ngắn đối tượng (1 câu)} + \\text{Hành động/Kết quả tiêu biểu (1 câu)} + \\text{Chốt ý gắn thẳng vào luận điểm (1 câu)}$$ Một dẫn chứng "đắt" chỉ dài $2\\text{–}3$ dòng nhưng chứng minh trực tiếp cho luận điểm, tuyệt đối không viết cả nửa trang kể tiểu sử!',
            copyableFormula: '\\text{Đối tượng + Việc làm cụ thể + Khẳng định gắn luận điểm (2–3 câu)}',
          },
          {
            kind: 'intuition',
            title: 'Tư duy "Chiếc cân hai đĩa" để viết phần Phản biện cực ấn tượng',
            content: 'Mọi phẩm chất tốt đẹp nếu đẩy lên cực đoan đều hóa thành điểm yếu! Học cách đặt câu hỏi ngược ở phần Phản biện giúp bài viết lập tức vượt trội:\n- Bàn về **tự tin**: phân biệt *tự tin* (biết giá trị mình) với *ảo tưởng, tự mãn*.\n- Bàn về **áp lực đồng trang lứa**: áp lực vừa đủ là *động lực phấn đấu*, áp lực cực đoan biến thành *lo âu tự ti*.\n- Bàn về **AI & Công nghệ**: AI là *trợ thủ mở rộng trí tuệ* nếu làm chủ, nhưng sẽ làm *thui chột tư duy* nếu lệ thuộc thụ động.',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp đúng trình tự 4 bước triển khai bài văn Nghị luận xã hội 600 chữ',
          prompt: 'Sắp xếp 4 phần thân bài theo mạch lập luận chặt chẽ nhất:',
          correctOrder: [
            'Giải thích ngắn gọn khái niệm cốt lõi và xác định đúng vấn đề nghị luận',
            'Triển khai các luận điểm phân tích (biểu hiện, ý nghĩa hoặc nguyên nhân – hệ quả) kèm dẫn chứng xác thực',
            'Lật ngược vấn đề, phản biện các biểu hiện cực đoan hoặc nhận thức lệch lạc để tạo chiều sâu đa chiều',
            'Đề xuất giải pháp cụ thể và rút ra bài học nhận thức, hành động chân thành cho thế hệ trẻ',
          ],
        },
      },
      {
        id: 'sec-chon-dan-chung-va-giong-dieu',
        heading: '2. Tiêu chí chọn Dẫn chứng "đắt" và Tránh 4 lỗi mất điểm phổ biến',
        body: 'Dẫn chứng tốt trong Nghị luận xã hội phải hội đủ 3 tiêu chí: **(1) Chính xác & có thật** (tuyệt đối không bịa số liệu hay sai tên nhân vật!), **(2) Tươi mới & tiêu biểu** (kết hợp nhân vật truyền cảm hứng đương đại, sự kiện khoa học – văn hóa – thể thao Việt Nam & thế giới thay vì lặp đi lặp lại mãi những ví dụ quá cũ mòn), và **(3) Trúng đích** (phục vụ thẳng luận điểm đang phân tích).',
        callouts: [
          {
            kind: 'trap',
            title: 'Bốn lỗi phổ biến khiến bài Nghị luận xã hội bị điểm thấp',
            content: '1) **Lạc đề hoặc bàn quá rộng**: đề hỏi về *cách vượt qua nỗi sợ thất bại của người trẻ* nhưng lại viết lan man thành bài *ý nghĩa của sự thành công*.\n2) **Viết thành 2 đoạn khi đề yêu cầu 1 đoạn văn 200 chữ** (vi phạm hình thức đoạn văn bị trừ điểm thẳng!).\n3) **Dẫn chứng chung chung vô nghĩa**: viết *"trong cuộc sống có rất nhiều người đã thành công nhờ kiên trì"* mà không nêu tên bất kì trường hợp cụ thể nào.\n4) **Bịa số liệu thống kê**: viết *"theo khảo sát $90\\%$ giới trẻ..."* không có nguồn thật gây phản cảm nghiêm trọng cho giám khảo!',
          },
          {
            kind: 'tip',
            title: 'Kỹ thuật Mở bài trực tiếp ấn tượng chỉ trong 3 câu (Không mất thời gian)',
            content: 'Dùng mô hình **Nghịch lí / Câu hỏi gợi mở + Chốt vấn đề**: Câu 1 nêu một thực tế đời sống quen thuộc; Câu 2 đặt ra nghịch lí hoặc câu hỏi gợi suy ngẫm; Câu 3 khẳng định rõ luận đề bài viết. Gọn gàng, hiện đại, vào thẳng trọng tâm ngay từ giây đầu tiên!',
          },
        ],
        embeddedLabId: 'ngu-van-12-nghi-luan-xa-hoi-van-hoc',
      },
      {
        id: 'sec-phan-biet-hai-dang-de',
        heading: '3. Phân biệt cách triển khai: Tư tưởng đạo lí vs Hiện tượng đời sống',
        body: 'Với đề **Tư tưởng đạo lí** (ví dụ: *lòng biết ơn, tư duy phản biện, tinh thần tự học*), trọng tâm phần Bàn luận là *Biểu hiện – Vai trò/Ý nghĩa* (vì sao cần có?) và *Phê phán lối sống ngược lại*. Với đề **Hiện tượng đời sống / Vấn đề của giới trẻ** (ví dụ: *hội chứng sợ bỏ lỡ FOMO, rác thải nhựa, sử dụng mạng xã hội có trách nhiệm*), trọng tâm là *Thực trạng – Nguyên nhân (chủ quan & khách quan) – Hệ quả* và **Giải pháp khả thi** ở nhiều cấp độ (cá nhân, gia đình, nhà trường, xã hội).',
      },
    ],
    workedExamples: [
      {
        id: 'ex-nv11-1',
        level: 'co_ban',
        title: 'Lập dàn ý 4 bước cho đề đoạn văn 200 chữ về "Tinh thần tự học trong kỉ nguyên số"',
        problem: 'Viết dàn ý chi tiết triển khai đoạn văn (khoảng 200 chữ) trình bày suy nghĩ về vai trò của tinh thần tự học đối với học sinh ngày nay.',
        steps: [
          {
            title: 'Bước 1: Câu mở đoạn + Giải thích ngắn gọn ($2$ câu)',
            hint: 'Định nghĩa "tự học" là gì trong bối cảnh tri thức thay đổi nhanh.',
            detail: 'Tự học là quá trình người học chủ động tìm tòi, chiếm lĩnh, kiểm chứng và vận dụng tri thức bằng ý thức tự giác thay vì chỉ chờ đợi sự truyền thụ một chiều.',
          },
          {
            title: 'Bước 2: Bàn luận vai trò + 1 dẫn chứng sắc gọn ($4\\text{–}5$ câu)',
            hint: 'Triển khai 2 ý: giúp làm chủ công nghệ/kiến thức mới + hình thành tư duy độc lập suốt đời; kèm dẫn chứng thực tế.',
            detail: 'Trong thời đại công nghệ và tri thức đổi mới từng ngày, tự học giúp học sinh cập nhật nhanh kiến thức, rèn năng lực giải quyết vấn đề độc lập và biến kho học liệu mở thành sức mạnh riêng. Tấm gương Chủ tịch Hồ Chí Minh tự học nhiều ngoại ngữ trên hành trình tìm đường cứu nước, hay các học sinh vùng cao tự học qua bài giảng trực tuyến giành huy chương quốc tế đều chứng minh tự học là đòn bẩy vượt mọi giới hạn xuất phát điểm.',
          },
          {
            title: 'Bước 3: Phản biện ngắn & Bài học hành động ($2\\text{–}3$ câu)',
            hint: 'Cảnh giác thói quen ỷ lại công cụ tra cứu mà không tự tư duy; chốt hành động cụ thể.',
            detail: 'Tuy nhiên, tự học không đồng nghĩa với sao chép đáp án thụ động trên mạng mà phải gắn với đặt câu hỏi và tự kiểm chứng. Mỗi học sinh cần lập kế hoạch đọc – ghi chép – tự thực hành đều đặn 30 phút mỗi ngày để biến tri thức thành năng lực thật của bản thân.',
          },
        ],
        finalAnswer: 'Đoạn văn liền mạch 1 đoạn duy nhất, đủ 4 bước (Giải thích $\\rightarrow$ Vai trò + Dẫn chứng $\\rightarrow$ Phản biện $\\rightarrow$ Hành động).',
      },
      {
        id: 'ex-nv11-2',
        level: 'van_dung',
        title: 'Xây dựng luận điểm Phản biện sắc bén cho chủ đề "Áp lực đồng trang lứa (Peer Pressure)"',
        problem: 'Đề bài yêu cầu viết bài văn nghị luận 600 chữ: *"Góc nhìn của người trẻ trước áp lực đồng trang lứa"*. Hãy xây dựng phần Bàn luận hai mặt (tích cực – tiêu cực) và phần Phản biện sâu để bài viết không bị một chiều.',
        steps: [
          {
            title: 'Bước 1: Định nghĩa ngắn gọn và chỉ ra tính hai mặt của hiện tượng',
            hint: 'Áp lực đồng trang lứa là cảm giác căng thẳng khi so sánh thành tích, lối sống của bản thân với bạn bè cùng độ tuổi.',
            detail: 'Mặt tích cực: khi được điều hướng lành mạnh, nhìn thấy bạn bè nỗ lực giúp ta bước ra khỏi vùng an toàn, đặt mục tiêu rõ ràng hơn và học hỏi phương pháp làm việc hiệu quả. Mặt tiêu cực: khi bị mạng xã hội khuếch đại bằng những "thước phim đã tô hồng", nó gây tự ti, kiệt sức tinh thần hoặc chạy theo thành tích ảo không hợp sở trường.',
          },
          {
            title: 'Bước 2: Viết đoạn Phản biện lật ngược góc nhìn',
            hint: 'Phân biệt giữa "lấy người giỏi làm tấm gương học hỏi" và "tự đánh mất bản sắc cá nhân".',
            detail: 'Điều đáng suy ngẫm là: mỗi con người có một "múi giờ trưởng thành" và năng lực riêng biệt. Áp lực đồng trang lứa chỉ thực sự độc hại khi ta biến thành công của người khác thành thước đo duy nhất phủ nhận nỗ lực của chính mình, thay vì so sánh phiên bản hôm nay của bản thân với ngày hôm qua.',
          },
          {
            title: 'Bước 3: Chốt giải pháp hành động cụ thể cho người trẻ',
            hint: 'Đưa $2\\text{–}3$ hành động rõ ràng, có thể áp dụng ngay.',
            detail: 'Người trẻ cần chủ động "chọn lọc không gian mạng", thiết lập mục tiêu cá nhân phù hợp thế mạnh và chuyển hóa tâm thế ganh đua sang hợp tác cùng tiến bộ.',
          },
        ],
        finalAnswer: 'Lập luận cân bằng hai chiều (động lực vs tự ti) + điểm nhấn phản biện "múi giờ trưởng thành riêng" tạo chiều sâu tư duy rõ rệt.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-nv11-1',
        kind: 'single_choice',
        question: 'Yêu cầu về hình thức BẮT BUỘC khi đề thi yêu cầu *"Viết một đoạn văn nghị luận (khoảng 200 chữ)"* là gì?',
        options: [
          'Viết thành đúng $1$ đoạn văn liền mạch (chỉ lùi đầu dòng duy nhất $1$ lần, không xuống dòng tách đoạn)',
          'Chia rõ 3 phần Mở bài – Thân bài – Kết bài bằng 3 lần xuống dòng',
          'Đánh số thứ tự từng gạch đầu dòng để giám khảo dễ chấm',
          'Viết càng dài càng tốt, khoảng 800 chữ trở lên',
        ],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Đoạn văn chỉ bắt đầu bằng $1$ chữ viết hoa lùi đầu dòng và kết thúc bằng $1$ dấu chấm câu (không xuống dòng ngắt đoạn giữa chừng).',
          'Sai: chia 3 phần xuống dòng là cấu trúc của **bài văn** (600 chữ), không phải đoạn văn 200 chữ.',
          'Sai: không dùng gạch đầu dòng trong đoạn văn nghị luận hoàn chỉnh.',
          'Sai: viết quá dài so với dung lượng 200 chữ dễ loãng ý, mất cân đối thời gian làm bài.',
        ],
      },
      {
        id: 'cp-nv11-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nguyên tắc viết Nghị luận xã hội chuẩn GDPT 2018:',
        statements: [
          {
            label: 'a',
            text: 'Bàn luận mở rộng và phản biện (chỉ ra mặt trái, giới hạn hoặc trường hợp ngoại lệ) giúp bài nghị luận thể hiện tư duy sâu sắc, không phiến diện.',
            isTrue: true,
            explanation: 'Đúng: Đây là tiêu chí quan trọng phân hóa điểm khá ($7$) với điểm giỏi ($8{,}5\\text{–}9+$).',
          },
          {
            label: 'b',
            text: 'Có thể tự ước lượng đại một con số như "$85\\%$ học sinh hiện nay..." để bài viết trông khoa học hơn.',
            isTrue: false,
            explanation: 'Sai: Tuyệt đối không bịa đặt số liệu thống kê; nếu không nhớ chính xác nguồn số liệu thật thì hãy diễn đạt định tính trung thực (*một bộ phận không nhỏ...*).',
          },
          {
            label: 'c',
            text: 'Khi đưa dẫn chứng vào bài nghị luận, chỉ nên tóm lược gọn $2\\text{–}3$ câu trọng tâm và gắn trực tiếp vào luận điểm vừa nêu.',
            isTrue: true,
            explanation: 'Đúng: Tránh kể lể tiểu sử dài dòng làm mất cân đối bố cục lập luận.',
          },
          {
            label: 'd',
            text: 'Phần bài học hành động ở cuối bài nên gắn với những việc làm cụ thể, khả thi của bản thân và thế hệ trẻ thay vì khẩu hiệu sáo rỗng.',
            isTrue: true,
            explanation: 'Đúng: Bài học cụ thể, chân thực tạo sức thuyết phục cao hơn nhiều so với lời hô hào chung chung.',
          },
        ],
      },
      {
        id: 'cp-nv11-3',
        kind: 'short_answer',
        question: 'Bước lập luận nào trong cấu trúc 4 bước Nghị luận xã hội giúp chỉ ra ranh giới giữa hai khái niệm dễ nhầm (như *tự tin* vs *tự phụ*, *kiên trì* vs *bảo thủ*) để tránh góc nhìn một chiều?',
        acceptedAnswers: ['phản biện', 'bàn luận mở rộng', 'mở rộng phản biện', 'phan bien'],
        explanation: 'Bước **Phản biện / Bàn luận mở rộng** (lật ngược vấn đề) giúp bài viết cân bằng, khách quan và sắc sảo.',
      },
      {
        id: 'cp-nv11-4',
        kind: 'matching',
        question: 'Ghép mỗi loại lỗi lập luận Nghị luận xã hội với cách khắc phục hiệu quả:',
        pairs: [
          { left: 'Kể lể dẫn chứng dài lê thê nửa trang giấy', right: 'Tóm lược gọn 2–3 câu theo khung: Nhân vật + Hành động + Chốt ý' },
          { left: 'Kết bài hô hào sáo rỗng "Chúng ta cần phải..."', right: 'Nêu 1–2 hành động cụ thể, chân thành bắt đầu từ chính bản thân' },
          { left: 'Lập luận một chiều, tuyệt đối hóa vấn đề', right: 'Bổ sung đoạn Phản biện phân tách ranh giới và ngoại lệ' },
          { left: 'Giải thích khái niệm dài dòng lan man', right: 'Chốt nghĩa cốt lõi ngắn gọn trong 2–3 câu ngay đầu thân bài' },
        ],
        explanation: 'Loại bỏ 4 lỗi này giúp điểm số bài Nghị luận xã hội cải thiện vượt bậc ngay lập tức.',
      },
    ],
    flashcards: [
      { id: 'fc-nv11-1', front: '4 bước cốt lõi của cấu trúc bài Nghị luận xã hội?', back: '1) Giải thích cốt lõi; 2) Bàn luận & Chứng minh đa chiều; 3) Mở rộng – Phản biện; 4) Bài học nhận thức & Hành động cụ thể.', tag: 'Cấu trúc' },
      { id: 'fc-nv11-2', front: '3 tiêu chí chọn dẫn chứng "đắt" cho Nghị luận xã hội?', back: '1) Chân thực, chính xác (không bịa số liệu); 2) Tươi mới, tiêu biểu; 3) Gọn gàng (2–3 câu) và trúng thẳng luận điểm.', tag: 'Dẫn chứng' },
      { id: 'fc-nv11-3', front: 'Khác biệt hình thức giữa "Đoạn văn 200 chữ" và "Bài văn 600 chữ"?', back: 'Đoạn văn 200 chữ viết liền mạch **1 đoạn duy nhất** không xuống dòng; Bài văn 600 chữ tách rõ Mở bài – các đoạn Thân bài theo luận điểm – Kết bài.', tag: 'Hình thức' },
      { id: 'fc-nv11-4', front: 'Câu hỏi vàng để bật ra ngay ý Phản biện sâu cho mọi đề bài?', back: '"Nếu đẩy phẩm chất/hiện tượng này lên mức cực đoan thì chuyện gì xảy ra? Có ngoại lệ hay ranh giới dễ nhầm lẫn nào không?"', tag: 'Tư duy' },
    ],
    keyTakeaways: [
      'Cấu trúc 4 bước (Giải thích – Bàn luận & Chứng minh – Phản biện – Hành động) bảo đảm bài viết logic, không bỏ sót ý.',
      'Chiều sâu tư duy nằm ở phần Phản biện lật ngược góc nhìn và phân biệt rõ ranh giới các khái niệm dễ nhầm.',
      'Dẫn chứng cần thật, ngắn gọn (2–3 câu) và gắn trực tiếp với luận điểm; tuyệt đối không bịa đặt số liệu.',
      'Tuân thủ nghiêm ngặt yêu cầu hình thức đoạn văn (1 đoạn liền mạch) vs bài văn hoàn chỉnh (nhiều đoạn rõ luận điểm).',
    ],
    practiceExamTopic: 'Kỹ năng viết Nghị luận xã hội chuẩn GDPT 2018',
    relatedLabIds: ['ngu-van-12-nghi-luan-xa-hoi-van-hoc', 'ngu-van-12-tuyen-ngon-doc-lap'],
  },
  {
    id: 'cur-nguvan-12-nghi-luan-van-hoc-so-sanh',
    subject: 'ngu_van',
    subjectLabel: 'Ngữ văn',
    grade: 12,
    educationLevel: 'THPT',
    chapter: 'Nghị luận Văn học & So sánh hai tác phẩm (GDPT 2018)',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Nghị luận Văn học và Kỹ thuật So sánh hai tác phẩm chuẩn GDPT 2018',
    subtitle: 'Làm chủ dạng đề phân hóa cao nhất lớp 12: Chọn kiểu bố cục Song song vs Nối tiếp, tìm điểm gặp gỡ – nét riêng độc đáo và lí giải sâu nguồn gốc phong cách',
    level: 'luyen_thi',
    estimatedMinutes: 23,
    tags: ['nghị luận văn học', 'so sánh tác phẩm', 'phong cách nghệ thuật', 'GDPT 2018', 'lớp 12'],
    warmup: {
      hookQuestion: 'Nếu đề thi đặt cạnh nhau hai đoạn thơ cùng viết về mùa thu hoặc hai nhân vật nông dân của hai nhà văn khác nhau — làm thế nào để bài viết thực sự **so sánh** chứ không biến thành "2 bài phân tích rời rạc ghép lại"?',
      realWorldContext: 'Chương trình Ngữ văn 12 GDPT 2018 đưa **Nghị luận so sánh, đánh giá hai tác phẩm văn học** trở thành kiểu bài trọng tâm! Bí quyết đạt điểm 9+ không chỉ là chỉ ra chỗ giống và chỗ khác, mà còn ở bước đắt giá nhất: **Lí giải vì sao có sự tương đồng và khác biệt ấy** (từ thời đại, thể loại đến phong cách nghệ thuật riêng của từng tác giả).',
      quickTakeaway: 'Bài Nghị luận so sánh văn học xuất sắc gồm 3 trụ cột thân bài: **Phân tích đặc sắc từng đối tượng** $\\rightarrow$ **So sánh Điểm tương đồng & Điểm khác biệt (Nội dung + Nghệ thuật)** $\\rightarrow$ **Lí giải nguyên nhân & Đánh giá đóng góp riêng của mỗi nhà văn**.',
    },
    sections: [
      {
        id: 'sec-hai-bo-cuc-so-sanh',
        heading: '1. Lựa chọn Bố cục So sánh: Nối tiếp (Lần lượt) vs Song song (Theo tiêu chí)',
        body: 'Có $2$ cách tổ chức thân bài chuẩn mực cho bài văn so sánh hai tác phẩm (hoặc hai đoạn trích A và B). Học sinh cần chọn đúng kiểu bố cục phù hợp với độ dài ngữ liệu và thế mạnh diễn đạt của mình:',
        comparisonTable: {
          headers: ['Kiểu bố cục', 'Trình tự triển khai Thân bài', 'Ưu điểm', 'Khi nào nên chọn?'],
          rows: [
            ['**Bố cục Nối tiếp** (Phổ biến, an toàn nhất)', '1) Khái quát 2 tác phẩm $\\rightarrow$ 2) Phân tích đối tượng A $\\rightarrow$ 3) Phân tích đối tượng B $\\rightarrow$ 4) **So sánh Giống – Khác & Lí giải**', 'Dễ kiểm soát mạch văn, không bỏ sót chi tiết của từng tác phẩm, ít rối ý khi thời gian gấp', 'Phù hợp nhất cho đa số thí sinh trong phòng thi $120$ phút'],
            ['**Bố cục Song song** (Đan xen theo tiêu chí)', 'Đặt A và B cạnh nhau theo từng bình diện: 1) Điểm tương đồng (Đề tài, cảm hứng) $\\rightarrow$ 2) Khác biệt về Nội dung $\\rightarrow$ 3) Khác biệt về Nghệ thuật $\\rightarrow$ 4) Lí giải', 'Tính đối chiếu sắc bén, giàu chất học thuật, tránh cảm giác tách rời hai phần', 'Phù hợp học sinh giỏi nắm chắc tư duy tổng hợp và kiểm soát tốt dẫn chứng song hành'],
          ],
        },
        callouts: [
          {
            kind: 'formula',
            title: 'Hệ trục 2×2 để không bao giờ bỏ sót ý khi So sánh Văn học',
            content: 'Luôn đối chiếu hai đối tượng trên đủ **2 bình diện (Nội dung & Nghệ thuật)** ở cả **2 chiều (Tương đồng & Khác biệt)**:\n- **Tương đồng**: Đề tài / Chủ đề chung? Tư tưởng nhân đạo hay cảm hứng thời đại gặp gỡ?\n- **Khác biệt Nội dung**: Góc nhìn riêng, chiều sâu khám phá mới về số phận/tâm hồn con người?\n- **Khác biệt Nghệ thuật**: Thể thơ, nhịp điệu, ngôi kể/điểm nhìn, ngôn ngữ, giọng điệu?',
            copyableFormula: '\\text{(Nội dung + Nghệ thuật)} \\times \\text{(Tương đồng + Khác biệt)} \\longrightarrow \\text{Lí giải nguyên nhân}',
          },
        ],
      },
      {
        id: 'sec-buoc-li-giai-dat-gia',
        heading: '2. Bước "ăn điểm 9+": Lí giải nguyên nhân Tương đồng và Khác biệt',
        body: 'Rất nhiều bài viết chỉ dừng ở mức liệt kê "Tác phẩm A thế này, tác phẩm B thế kia" mà bỏ quên bước **Lí giải** — linh hồn của tư duy lí luận văn học lớp 12:\n- **Vì sao có điểm tương đồng?** Do hai tác giả cùng hướng về một đề tài lớn của nhân loại (tình yêu, thiên nhiên, nỗi đau con người), cùng mang trái tim nhân đạo sâu sắc, hoặc cùng sống trong một giai đoạn lịch sử chia sẻ chung cảm hứng thời đại.\n- **Vì sao có điểm khác biệt?** Do **quy luật sáng tạo nghệ thuật** (văn học đòi hỏi cá tính độc đáo, không lặp lại), do sự khác nhau về **bối cảnh lịch sử – văn hóa** (ví dụ văn học trước 1945 vs sau 1945/sau 1975), đặc trưng **thể loại** và **phong cách nghệ thuật riêng** của mỗi nhà văn (ví dụ Quang Dũng hào hoa lãng mạn >< Chính Hữu mộc mạc chân thực).',
        callouts: [
          {
            kind: 'intuition',
            title: 'Văn học giống như "hai họa sĩ cùng vẽ một dòng sông"',
            content: 'Cùng đứng trước dòng sông quê hương, một người chọn bảng màu rực rỡ phóng khoáng (*Nguyễn Tuân* với sông Đà hùng vĩ), người kia chọn nét bút tinh tế trầm mặc giàu chất thơ triết lí (*Hoàng Phủ Ngọc Tường* với sông Hương). So sánh không phải để khen ai "giỏi hơn" ai, mà để tôn vinh **vẻ đẹp độc bản không thể thay thế** của mỗi tài năng!',
          },
          {
            kind: 'trap',
            title: 'Ba lỗi nghiêm trọng khi viết bài Nghị luận so sánh văn học',
            content: '1) **Lệch trọng tâm ($80/20$)**: sa đà phân tích quá dài tác phẩm A rồi viết vội vàng sơ sài tác phẩm B.\n2) **So sánh kiểu hạ thấp tác phẩm này để nâng tác phẩm kia**: tuyệt đối không phán xét cảm tính kiểu *"tác phẩm B hay hơn hẳn tác phẩm A"*!\n3) **Quên trích dẫn chứng trực tiếp** từ cả hai văn bản ngữ liệu trong đề thi khi đối chiếu.',
          },
        ],
        embeddedLabId: 'ngu-van-12-nghi-luan-xa-hoi-van-hoc',
      },
      {
        id: 'sec-ngon-ngu-lien-ket-chuyen-y',
        heading: '3. Kho từ ngữ chuyển ý và đánh giá học thuật tạo độ mượt cho bài văn',
        body: 'Để hai tác phẩm thực sự "đối thoại" với nhau xuyên suốt bài viết thay vì rời rạc, hãy dùng linh hoạt các cấu trúc nối chuyển mang sắc thái học thuật:\n- **Chuyển ý tương đồng**: *Gặp gỡ với [tác giả A] ở cảm hứng..., [tác giả B] cũng...*; *Cả hai tác phẩm đều hòa chung một mạch nguồn nhân bản khi...*\n- **Chuyển ý khác biệt**: *Tuy nhiên, nếu ở [A] người đọc bắt gặp..., thì đến với [B], nét độc đáo lại kết tinh ở...*; *Không đi theo lối mòn..., [B] mở ra một góc nhìn mới mẻ hơn...*',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo phân bổ thời gian vàng cho bài Nghị luận văn học 4 điểm',
            content: 'Với quỹ thời gian khoảng $55\\text{–}60$ phút cho bài văn so sánh: dành **5 phút** lập dàn ý bảng so sánh 2 cột trên giấy nháp $\\rightarrow$ **5 phút** viết Mở bài $\\rightarrow$ **40 phút** viết Thân bài cân xứng (nhớ dành ít nhất 12–15 phút cho đoạn So sánh & Lí giải!) $\\rightarrow$ **5 phút** viết Kết bài và soát lỗi chính tả.',
          },
        ],
        embeddedWidget: {
          kind: 'cloze_fill',
          title: 'Hoàn thiện câu nối chuyển so sánh – lí giải phong cách văn học chuẩn học thuật',
          template: '1. Cả hai đoạn trích đều gặp gỡ nhau ở đề tài người lính và cảm hứng ngợi ca vẻ đẹp ___(1)___ (cao đẹp / anh hùng).\n2. Tuy nhiên, nếu bài thơ thứ nhất thiên về bút pháp lãng mạn, hào hoa, thì bài thơ thứ hai lại gây ấn tượng bởi giọng điệu ___(2)___ (giản dị / mộc mạc) và chân thực.\n3. Sự khác biệt ấy bắt nguồn từ đặc trưng ___(3)___ (cá tính sáng tạo của nhà văn) và hoàn cảnh lịch sử riêng của từng tác phẩm.\n4. Chính những nét riêng độc đáo này làm nên sự đa dạng và sức sống bền bỉ của nền ___(4)___ (lĩnh vực sáng tạo ngôn từ).',
          blanks: [
            { id: 'b1', answer: 'anh hùng', hint: 'Từ 2 tiếng chỉ vẻ đẹp lí tưởng của người chiến sĩ' },
            { id: 'b2', answer: 'mộc mạc', hint: 'Từ láy 2 tiếng đối lập với hào hoa, cầu kì' },
            { id: 'b3', answer: 'phong cách nghệ thuật', hint: 'Cụm thuật ngữ văn học 4 tiếng chỉ dấu ấn riêng của nhà văn' },
            { id: 'b4', answer: 'văn học', hint: 'Từ 2 tiếng chỉ nghệ thuật ngôn từ' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-nv12-1',
        level: 'co_ban',
        title: 'So sánh cảm hứng thiên nhiên và người lính trong *Tây Tiến* (Quang Dũng) và *Đồng chí* (Chính Hữu)',
        problem: 'Lập bảng so sánh nhanh (Điểm giống – Điểm khác – Lí giải) giữa hình tượng người lính trong hai bài thơ *Tây Tiến* (Quang Dũng) và *Đồng chí* (Chính Hữu).',
        steps: [
          {
            title: 'Bước 1: Xác định Điểm tương đồng cốt lõi',
            hint: 'Cùng bối cảnh đầu cuộc kháng chiến chống Pháp (1948), cùng viết về người lính Cụ Hồ.',
            detail: 'Cả hai bài thơ đều sáng tác năm 1948 trong giai đoạn đầu kháng chiến chống Pháp gian khổ; cùng ngợi ca lòng yêu nước nồng nàn, tinh thần vượt lên thiếu thốn bệnh tật và tình đồng đội keo sơn của người lính.',
          },
          {
            title: 'Bước 2: Chỉ rõ Điểm khác biệt về Nội dung hình tượng và Nghệ thuật',
            hint: 'Xuất thân, vẻ đẹp tâm hồn, ngôn ngữ và bút pháp biểu hiện.',
            detail: '- ***Đồng chí*** (Chính Hữu): người lính xuất thân **nông dân** áo vải, giản dị, gắn bó từ "nước mặn đồng chua", thể hiện bằng **bút pháp hiện thực**, ngôn ngữ mộc mạc, hình ảnh cô đọng (*Đầu súng trăng treo*).\n- ***Tây Tiến*** (Quang Dũng): người lính phần đông là **thanh niên trí thức Hà Nội**, mang vẻ đẹp **hào hùng – hào hoa – bi tráng**, thể hiện bằng **bút pháp lãng mạn**, từ Hán Việt trang trọng và nhạc điệu gân guốc hùng vĩ.',
          },
          {
            title: 'Bước 3: Lí giải nguyên nhân của sự khác biệt',
            hint: 'Gắn với đối tượng thực tế và phong cách nghệ thuật riêng của mỗi thi sĩ.',
            detail: 'Sự khác biệt nảy sinh từ thực tế thành phần đơn vị chiến đấu khác nhau và cá tính sáng tạo độc đáo của hai nhà thơ: Chính Hữu giàu chất trầm lắng, hàm súc; Quang Dũng phóng khoáng, bay bổng, giàu chất nhạc và họa.',
          },
        ],
        finalAnswer: 'Giống nhau ở cảm hứng yêu nước và tình đồng đội (1948); khác nhau giữa vẻ đẹp hiện thực mộc mạc (*Đồng chí*) và vẻ đẹp lãng mạn bi tráng (*Tây Tiến*), bắt nguồn từ xuất thân nhân vật và phong cách nghệ thuật riêng.',
      },
      {
        id: 'ex-nv12-2',
        level: 'van_dung',
        title: 'Lập dàn ý bài Nghị luận so sánh hai đoạn truyện về thân phận con người trước và sau Cách mạng',
        problem: 'Xây dựng khung dàn ý bài văn so sánh cảm hứng nhân đạo trong truyện ngắn hiện thực trước 1945 (như *Chí Phèo* của Nam Cao) và truyện ngắn viết về đổi đời sau 1945 (như *Vợ chồng A Phủ* của Tô Hoài).',
        steps: [
          {
            title: 'Bước 1: Mở bài + Giới thiệu điểm gặp gỡ của hai nhà văn',
            hint: 'Dẫn dắt từ giá trị nhân đạo bền bỉ của văn học Việt Nam thế kỉ XX.',
            detail: 'Cả Nam Cao và Tô Hoài đều nhìn thẳng vào nỗi đau bị chà đạp của người lao động nghèo dưới ách cường quyền, đồng thời phát hiện và trân trọng khát vọng sống, khát vọng làm người ẩn sâu trong tâm hồn họ.',
          },
          {
            title: 'Bước 2: Phân tích điểm khác biệt về Con đường số phận & Kết thúc tác phẩm',
            hint: 'So sánh bi kịch bế tắc của Chí Phèo với hành trình tự giải phóng đến với cách mạng của Mị và A Phủ.',
            detail: '- Trong ***Chí Phèo*** (1941): cảm hứng nhân đạo mang âm hưởng **bi kịch đau đớn** — Chí Phèo thức tỉnh khát vọng lương thiện nhưng bị định kiến xã hội cũ cự tuyệt, phải tìm đến cái chết trên ngưỡng cửa trở về làm người.\n- Trong ***Vợ chồng A Phủ*** (1952): sức sống tiềm tàng của Mị bùng cháy từ đêm tình mùa xuân đến hành động dứt khoát **cắt dây trói cứu A Phủ và tự giải phóng mình** đi theo ánh sáng cách mạng — mở ra lối thoát tươi sáng.',
          },
          {
            title: 'Bước 3: Lí giải bằng bối cảnh lịch sử và Đánh giá đóng góp',
            hint: 'Mốc lịch sử 1945 mở ra tầm nhìn thời đại mới cho văn học.',
            detail: 'Trước 1945, nhà văn hiện thực phê phán chưa nhìn thấy con đường giải phóng triệt để cho người nông dân nên tác phẩm khép lại trong bi kịch; sau 1945, ánh sáng cách mạng giúp Tô Hoài mở rộng chiều sâu nhân đạo thành niềm tin vào khả năng tự vùng lên làm chủ vận mệnh của nhân dân.',
          },
        ],
        finalAnswer: 'Cùng chung tấm lòng nhân đạo trân trọng con người, nhưng khác nhau giữa bi kịch bế tắc trước 1945 (*Chí Phèo*) và hành trình tự giải phóng giàu niềm tin sau 1945 (*Vợ chồng A Phủ*) do sự vận động của bối cảnh lịch sử.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-nv12-1',
        kind: 'single_choice',
        question: 'Bước nào sau đây tạo nên chiều sâu lí luận phân hóa cao nhất trong một bài văn Nghị luận so sánh hai tác phẩm văn học?',
        options: [
          'Lí giải nguyên nhân của những điểm tương đồng và khác biệt (từ thời đại, thể loại, phong cách tác giả)',
          'Chép lại toàn bộ tiểu sử ngày tháng năm sinh của cả hai nhà văn',
          'Khẳng định dứt khoát một tác phẩm hay hơn và chê tác phẩm còn lại dở hơn',
          'Tóm tắt thật dài cốt truyện của tác phẩm A rồi bỏ qua việc đối chiếu với tác phẩm B',
        ],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Chỉ ra giống – khác mới là bề mặt; **lí giải vì sao** (dựa trên bối cảnh lịch sử, thể loại và phong cách cá nhân) mới thể hiện năng lực cảm thụ và lí luận văn học sâu sắc.',
          'Sai: tiểu sử chỉ cần giới thiệu ngắn gọn $1\\text{–}2$ câu có liên quan đến phong cách.',
          'Sai: so sánh văn học nhằm tôn vinh nét độc đáo riêng của từng tác phẩm, không hạ thấp tác phẩm nào.',
          'Sai: thiếu đối chiếu trực tiếp sẽ biến bài văn thành tóm tắt rời rạc, mất điểm trọng tâm.',
        ],
      },
      {
        id: 'cp-nv12-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nguyên tắc viết bài Nghị luận so sánh văn học chuẩn GDPT 2018:',
        statements: [
          {
            label: 'a',
            text: 'Khi so sánh hai đoạn thơ/đoạn truyện, cần đối chiếu trên cả hai phương diện Nội dung và Nghệ thuật.',
            isTrue: true,
            explanation: 'Đúng: Tác phẩm văn học là chỉnh thể thống nhất giữa nội dung tư tưởng và hình thức nghệ thuật.',
          },
          {
            label: 'b',
            text: 'Học sinh có thể lựa chọn bố cục nối tiếp (lần lượt từng tác phẩm rồi tổng hợp so sánh) hoặc bố cục song song (đan xen theo từng tiêu chí).',
            isTrue: true,
            explanation: 'Đúng: Cả hai kiểu bố cục đều được đánh giá cao miễn là đảm bảo cân đối và mạch lạc.',
          },
          {
            label: 'c',
            text: 'Nếu ngữ liệu trong đề thi là tác phẩm mới ngoài sách giáo khoa, không cần trích dẫn chứng trong văn bản mà chỉ cần nêu nhận xét chung.',
            isTrue: false,
            explanation: 'Sai: Bắt buộc bám sát và trích dẫn các từ ngữ, hình ảnh, chi tiết đắt giá ngay từ hai ngữ liệu đề bài cung cấp để làm bằng chứng thuyết phục.',
          },
          {
            label: 'd',
            text: 'Phong cách nghệ thuật độc đáo của mỗi tác giả là một trong những nguyên nhân cốt lõi tạo nên sự khác biệt dù viết cùng một đề tài.',
            isTrue: true,
            explanation: 'Đúng: Như Nam Cao từng khẳng định, văn chương không cần những người thợ khéo tay làm theo một vài kiểu mẫu đưa cho mà đòi hỏi sự sáng tạo riêng.',
          },
        ],
      },
      {
        id: 'cp-nv12-3',
        kind: 'short_answer',
        question: 'Trong bài văn so sánh văn học, kiểu bố cục đặt hai tác phẩm cạnh nhau để đối chiếu trực tiếp theo từng tiêu chí (đề tài, nhân vật, nghệ thuật) gọi là bố cục gì?',
        acceptedAnswers: ['song song', 'bố cục song song', 'đan xen', 'bo cuc song song'],
        explanation: 'Bố cục **song song** (đan xen theo tiêu chí) đối chiếu trực tiếp hai tác phẩm trên từng bình diện thay vì tách thành hai phần nối tiếp.',
      },
      {
        id: 'cp-nv12-4',
        kind: 'matching',
        question: 'Ghép mỗi yếu tố lí giải trong bài so sánh văn học với ý nghĩa tương ứng:',
        pairs: [
          { left: 'Bối cảnh lịch sử – thời đại sáng tác', right: 'Giải thích tầm nhìn thời đại và cảm hứng chung/khác giữa hai giai đoạn' },
          { left: 'Phong cách nghệ thuật cá nhân', right: 'Giải thích cá tính sáng tạo, giọng điệu và cách dùng ngôn ngữ độc bản' },
          { left: 'Đặc trưng thể loại (thơ vs truyện ngắn)', right: 'Giải thích phương thức biểu hiện qua nhạc điệu/hình ảnh hay cốt truyện/nhân vật' },
          { left: 'Cảm hứng nhân văn phổ quát', right: 'Giải thích điểm gặp gỡ lớn về tình yêu thương và khát vọng con người' },
        ],
        explanation: 'Kết hợp 4 yếu tố lí giải này giúp mọi bài Nghị luận văn học so sánh trở nên thuyết phục và giàu chiều sâu lí luận.',
      },
    ],
    flashcards: [
      { id: 'fc-nv12-1', front: 'Hai kiểu bố cục chuẩn của bài Nghị luận so sánh hai tác phẩm văn học?', back: '1) **Bố cục Nối tiếp** (Phân tích A $\\to$ Phân tích B $\\to$ So sánh Giống/Khác & Lí giải); 2) **Bố cục Song song** (Đối chiếu A và B trực tiếp theo từng tiêu chí).', tag: 'Bố cục' },
      { id: 'fc-nv12-2', front: 'Ba nguồn nguyên nhân chính để lí giải điểm khác biệt giữa hai tác phẩm cùng đề tài?', back: '1) Bối cảnh lịch sử – văn hóa; 2) Đặc trưng thể loại; 3) Phong cách nghệ thuật độc đáo của mỗi nhà văn.', tag: 'Lí luận' },
      { id: 'fc-nv12-3', front: 'Tại sao không được viết "tác phẩm A hay hơn tác phẩm B" trong bài so sánh?', back: 'Vì mục tiêu so sánh văn học là phát hiện nét độc đáo riêng và khẳng định giá trị đóng góp bình đẳng của mỗi tác phẩm cho văn học.', tag: 'Bẫy thi' },
      { id: 'fc-nv12-4', front: 'Phân bổ dung lượng hợp lí giữa tác phẩm A, tác phẩm B và phần So sánh – Lí giải?', back: 'Cân bằng A và B ngang nhau (mỗi phần khoảng $30\\text{–}35\\%$ thân bài), dành ít nhất $25\\text{–}30\\%$ cho phần So sánh Giống/Khác và Lí giải sâu.', tag: 'Chiến lược' },
    ],
    keyTakeaways: [
      'Bài Nghị luận so sánh phải bảo đảm cân đối giữa hai đối tượng và luôn đối chiếu trên cả hai bình diện Nội dung và Nghệ thuật.',
      'Chọn bố cục Nối tiếp để chắc chắn, trọn ý hoặc bố cục Song song để tăng tính đối chiếu sắc bén.',
      'Bước Lí giải nguyên nhân (thời đại, thể loại, phong cách cá nhân) là điểm quyết định giúp bài viết đạt khung điểm giỏi.',
      'Luôn trích dẫn cụ thể từ cả hai ngữ liệu đề thi và tôn vinh vẻ đẹp độc bản của mỗi tác phẩm.',
    ],
    practiceExamTopic: 'Nghị luận văn học và So sánh tác phẩm chuẩn GDPT 2018',
    relatedLabIds: [
      'ngu-van-12-nghi-luan-xa-hoi-van-hoc',
      'ngu-van-12-tay-tien',
      'ngu-van-12-viet-bac',
      'ngu-van-12-vo-chong-a-phu',
    ],
  },
];
