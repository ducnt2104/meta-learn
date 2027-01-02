import { getWasmSync, isWasmMainReady } from '@/lib/wasmRuntime';

export type HandbookChapterId =
  | 'bat-dau-nhanh'
  | 'man-hinh-tinh-nang'
  | 'ai-va-toi-uu'
  | 'coin-va-cua-hang'
  | 'phim-tat-offline-faq';

export type HandbookChapterIcon = 'Compass' | 'LayoutGrid' | 'Sparkles' | 'Coins' | 'Keyboard';
export type HandbookDeviceMode = 'mobile' | 'desktop';

export interface HandbookSpotlightLink {
  route: string;
  tourId: string;
  title?: string;
  description: string;
  tip?: string;
  interactive?: boolean;
}

export interface HandbookTopic {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  tip?: string;
  keywords: string[];
  spotlight?: HandbookSpotlightLink;
}

export interface HandbookChapter {
  id: HandbookChapterId;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  icon: HandbookChapterIcon;
  estimatedMinutes: number;
  topics: HandbookTopic[];
}

export interface HandbookSearchMatch {
  chapterId: HandbookChapterId;
  chapterTitle: string;
  chapterShortTitle: string;
  chapterOrder: number;
  topic: HandbookTopic;
  score: number;
  matchedFields: Array<'title' | 'summary' | 'keywords' | 'steps'>;
}

/**
 * Complete pure-TS Vietnamese handbook fallback so Frame-1 boot NEVER returns empty chapters
 * while WASM streams in the background.
 */
export const FALLBACK_HANDBOOK_CHAPTERS: HandbookChapter[] = [
  {
    id: 'bat-dau-nhanh',
    order: 1,
    title: 'Bắt đầu nhanh & Tư duy sử dụng',
    shortTitle: 'Bắt đầu nhanh',
    subtitle:
      'Làm quen không gian học tập, vai trò Học sinh/Giáo viên, tìm nhanh thông minh và vòng lặp tự học hiệu quả.',
    icon: 'Compass',
    estimatedMinutes: 3,
    topics: [
      {
        id: 'tong-quan-bang-dieu-khien',
        title: 'Tổng quan không gian làm việc',
        summary:
          'Mọi tính năng học tập, khảo thí và cá nhân hóa được bố trí gọn gàng để bạn chuyển màn hình nhanh trên cả máy tính lẫn điện thoại.',
        steps: [
          'Tổng quan: Theo dõi tiến độ học tập, chuỗi điểm danh hằng ngày, đề thi gần đây và thống kê lớp học (với Giáo viên).',
          'Học tập: Truy cập Thư viện mô phỏng 2D/3D trực quan, Học thích ứng AI và Sổ tay câu sai.',
          'Phòng thi: Nhập mã vào phòng thi ngay, tạo đề thi mới từ tệp hoặc quản lý Ngân hàng & Ma trận đề.',
          'Cộng đồng & Lớp học: Tham gia lớp bằng mã mời, xem thông báo, làm bài tập và mở bài giảng tương tác.',
          'Cửa hàng & Cài đặt: Đổi giao diện đã sở hữu, tùy chỉnh cỡ chữ, âm thanh và cập nhật hồ sơ cá nhân.',
        ],
        tip: 'Trên điện thoại, thanh điều hướng phía dưới và thanh phụ phía trên giúp bạn chạm thẳng vào từng trang con mà không cần mở menu sâu.',
        keywords: ['tổng quan', 'bảng điều khiển', 'thanh điều hướng', 'menu', 'dashboard', 'di động'],
        spotlight: {
          route: '/dashboard',
          tourId: 'nav-overview',
          description:
            'Bấm vào Tổng quan bất kỳ lúc nào để quay về bảng điều khiển chính xem tiến độ, chuỗi ngày học và việc cần làm hôm nay.',
          tip: 'Nếu bạn là Giáo viên, nút Tổng quan đưa thẳng tới trung tâm quản lý đề thi và lớp học.',
        },
      },
      {
        id: 'chuyen-doi-hoc-sinh-giao-vien',
        title: 'Vai trò Học sinh / Giáo viên & Hồ sơ học tập',
        summary:
          'Cá nhân hóa chương trình học từ Tiểu học đến Đại học và đồng bộ tiến độ trên mọi thiết bị.',
        steps: [
          'Đăng ký tài khoản miễn phí bằng email xác thực mã OTP 6 số để lưu trữ an toàn mọi bài làm và lộ trình học.',
          'Chọn đúng vai trò Học sinh hoặc Giáo viên và cấp học hiện tại để giao diện và công cụ phù hợp nhất.',
          'Đổi cấp học, khối lớp và tên trường bất cứ lúc nào trong Cài đặt → Hồ sơ & Cá nhân hóa.',
        ],
        tip: 'Chọn đúng khối lớp giúp AI điều chỉnh độ khó câu hỏi và cách giải thích sát chương trình hơn.',
        keywords: ['học sinh', 'giáo viên', 'vai trò', 'cấp học', 'khối lớp', 'đồng bộ', 'hồ sơ'],
        spotlight: {
          route: '/settings',
          tourId: 'nav-settings',
          description:
            'Mở Cài đặt để cập nhật Họ tên, Cấp học, Khối lớp và Trường học cho hồ sơ của bạn.',
          tip: 'Hồ sơ đầy đủ giúp tên và lớp tự điền sẵn khi bạn vào phòng thi.',
        },
      },
      {
        id: 'tim-nhanh-ctrl-k',
        title: 'Tìm kiếm nhanh mọi thứ bằng Ctrl + K',
        summary:
          'Nhảy thẳng tới bất kỳ đề thi, lớp học, mô phỏng hoặc giao diện đã sở hữu chỉ trong một giây.',
        steps: [
          'Nhấn tổ hợp Ctrl + K (hoặc Cmd + K trên macOS), hoặc bấm vào ô "Tìm nhanh..." trên thanh công cụ.',
          'Gõ từ khóa tiếng Việt có dấu hoặc không dấu (ví dụ: "toan", "so tay", "cua hang", "toi").',
          'Dùng phím mũi tên ↑ / ↓ để di chuyển và nhấn Enter để mở ngay kết quả mong muốn.',
          'Nhấn Esc bất cứ lúc nào để đóng hộp tìm kiếm.',
        ],
        tip: 'Bạn có thể đổi giao diện đã sở hữu hoặc bật chế độ máy cấu hình thấp ngay trong thanh Ctrl + K.',
        keywords: ['ctrl k', 'cmd k', 'tìm nhanh', 'tìm kiếm', 'command palette', 'lệnh nhanh', 'phím tắt'],
        spotlight: {
          route: '/dashboard',
          tourId: 'header-search-btn',
          description:
            'Bấm nút Tìm nhanh này (hoặc nhấn Ctrl + K) để tra cứu tức thì đề thi, lớp học, mô phỏng 2D/3D và cài đặt nhanh.',
          tip: 'Hỗ trợ gõ tiếng Việt không dấu cực nhanh.',
          interactive: true,
        },
      },
      {
        id: 'luong-hoc-khep-kin',
        title: 'Chu trình tự học khép kín hiệu quả',
        summary:
          'Đi theo vòng lặp 4 bước Chẩn đoán → Lộ trình → Luyện đề → Ôn câu sai để vá đúng lỗ hổng kiến thức.',
        steps: [
          'Bước 1 — Chẩn đoán nhanh: Vào Học thích ứng AI, nhập chủ đề cần ôn hoặc tải tài liệu lên để đánh giá điểm yếu.',
          'Bước 2 — Học trực quan: Xem sơ đồ tư duy kiến thức và mở mô phỏng 2D/3D để hiểu sâu bản chất.',
          'Bước 3 — Luyện đề trực tuyến: Vào Phòng thi để rèn tốc độ và làm quen đủ các dạng câu hỏi thi thật.',
          'Bước 4 — Ôn câu sai ngắt quãng: Mọi câu làm nhầm tự động lưu vào Sổ tay câu sai để ôn lại bằng thẻ ghi nhớ đến khi nắm vững.',
        ],
        tip: 'Mỗi vòng lặp hoàn chỉnh còn mang về MetaLearn Coin để mở khóa giao diện và vật phẩm yêu thích.',
        keywords: ['luồng học', 'tư duy', 'chẩn đoán', 'lộ trình', 'ôn câu sai', 'phương pháp học', 'hiệu quả'],
        spotlight: {
          route: '/learn',
          tourId: 'learn-diagnostic-card',
          description:
            'Bắt đầu chu trình học tại đây: nhập chủ đề hoặc tải tài liệu lên để AI tạo bài chẩn đoán và lộ trình riêng.',
          tip: 'Chọn trình độ tự đánh giá phù hợp để bài học vừa sức nhất.',
        },
      },
    ],
  },
  {
    id: 'man-hinh-tinh-nang',
    order: 2,
    title: 'Làm chủ các màn hình học & thi',
    shortTitle: 'Học & Thi',
    subtitle:
      'Hướng dẫn sử dụng Thư viện mô phỏng 2D/3D, Học thích ứng AI, Phòng thi trực tuyến, Trình tạo đề, Ngân hàng câu hỏi, Sổ tay câu sai và Lớp học.',
    icon: 'LayoutGrid',
    estimatedMinutes: 6,
    topics: [
      {
        id: 'thu-vien-mo-phong-2d-3d',
        title: 'Thư viện Học liệu & Mô phỏng 2D/3D tương tác',
        summary:
          'Trực quan hóa khái niệm khó bằng mô hình xoay 3D, thí nghiệm kéo thả tham số và kho tài liệu phân loại theo môn học.',
        steps: [
          'Mở mục Học tập → Mô phỏng 2D/3D để khám phá các phòng thí nghiệm Toán, Vật lí, Hóa học, Sinh học, Tin học, Lịch sử, Địa lí, Ngữ văn và Tiếng Anh.',
          'Dùng bộ lọc theo Cấp học, Khối lớp và Môn học để tìm nhanh nội dung đang học trên lớp.',
          'Bấm Lưu ngoại tuyến trên từng mô phỏng để mở xem lại mượt mà khi không có Wi-Fi.',
          'Bấm nút In ấn trên cửa sổ học liệu khi cần xuất bản in sạch đẹp, rõ nét công thức.',
        ],
        tip: 'Trên mô hình 3D, kéo để xoay mọi góc nhìn, phóng to/thu nhỏ và kéo thanh trượt đổi tham số theo thời gian thực.',
        keywords: [
          'thư viện',
          '2d',
          '3d',
          'mô phỏng',
          'studio',
          'vật lí',
          'hóa học',
          'toán học',
          'thuật toán',
          'lịch sử',
          'bảng tuần hoàn',
        ],
        spotlight: {
          route: '/library',
          tourId: 'library-3d-studio',
          description:
            'Khu vực mô phỏng 2D/3D cho phép bạn trực tiếp thao tác xoay, kéo thanh trượt và quan sát đồ thị theo thời gian thực.',
          tip: 'Học liệu có dấu tick xanh là nội dung đã được giáo viên thẩm định.',
        },
      },
      {
        id: 'hoc-thich-ung-photo-to-study',
        title: 'Học thích ứng AI & Chụp ảnh bài tập',
        summary:
          'Biến chủ đề sách giáo khoa hoặc ảnh chụp đề bài khó thành bài giảng cá nhân hóa kèm công thức rõ ràng.',
        steps: [
          'Tại trang Học thích ứng AI, nhập chủ đề muốn ôn hoặc tải tệp bài học lên để hệ thống tự tóm lược.',
          'Chọn mức độ hiện tại và mục tiêu học tập, rồi làm bài chẩn đoán ngắn.',
          'Muốn giải nhanh bài tập trong vở hoặc sách? Dùng khu vực Chụp ảnh bài tập, chọn môn học và tải ảnh rõ nét lên.',
          'AI trích xuất công thức, giải thích từng bước và cho phép lưu thẳng vào Sổ tay câu sai để ôn lại.',
        ],
        tip: 'Mọi lộ trình bạn tạo đều được lưu lại tự động để học tiếp bất cứ lúc nào.',
        keywords: [
          'học thích ứng',
          'chụp ảnh',
          'photo to study',
          'ảnh bài tập',
          'chẩn đoán',
          'lộ trình học',
          'trích xuất công thức',
        ],
        spotlight: {
          route: '/learn',
          tourId: 'learn-diagnostic-card',
          description:
            'Nhập chủ đề ôn tập hoặc dùng tính năng Chụp ảnh bài tập tại đây để nhận lộ trình và lời giải từng bước.',
          tip: 'Chọn một chủ đề gợi ý nhanh nếu muốn trải nghiệm ngay.',
        },
      },
      {
        id: 'phong-thi-chuan-a50',
        title: 'Phòng thi trực tuyến & Đáp án tức thì',
        summary:
          'Làm bài thi trực tuyến đủ 4 dạng câu hỏi (Trắc nghiệm, Đúng/Sai, Trả lời ngắn, Tự luận), tự lưu nháp liên tục và xem phân tích điểm ngay sau khi nộp.',
        steps: [
          'Mở Phòng thi → Vào phòng, nhập mã đề (hoặc dán thẳng đường dẫn phòng thi) rồi bấm Vào phòng thi.',
          'Hoàn thành từng phần: Trắc nghiệm nhiều lựa chọn, Đúng/Sai từng mệnh đề a/b/c/d, Trả lời ngắn và Tự luận kèm bảng gõ công thức & nháp vẽ tay.',
          'Bấm biểu tượng Cờ đánh dấu ở câu phân vân để quay lại kiểm tra nhanh trên Phiếu trả lời bên cạnh.',
          'Sau khi nộp bài, xem tổng điểm, phân tích điểm từng phần, bảng so khớp đáp án và bấm "Hỏi AI giải thích" riêng cho những câu chưa hiểu.',
        ],
        tip: 'Mọi đáp án bạn chọn được tự lưu ngoại tuyến theo thời gian thực — tải lại trang hay mất mạng cũng không mất bài.',
        keywords: [
          'phòng thi',
          'đề thi',
          'trắc nghiệm',
          'đúng sai',
          'trả lời ngắn',
          'tự luận',
          'đáp án tức thì',
          'nhập mã',
          'cắm cờ',
        ],
        spotlight: {
          route: '/join',
          tourId: 'exam-code-input',
          description:
            'Nhập mã phòng thi hoặc dán đường dẫn phòng thi vào ô này rồi bắt đầu làm bài.',
          tip: 'Chuyển sang tab Lịch sử làm bài để xem lại tất cả bài kiểm tra đã nộp.',
          interactive: true,
        },
      },
      {
        id: 'trinh-tao-de-keo-tha',
        title: 'Trình tạo đề kéo-thả Word, Excel, PDF, Ảnh',
        summary:
          'Tạo đề thi hoàn chỉnh trong vài phút từ tệp sẵn có, sinh câu hỏi AI hoặc tự biên soạn từng phần.',
        steps: [
          'Vào Phòng thi → Tạo đề & Nhập file. Kéo-thả tệp Word (.docx), Excel (.xlsx), PDF, Ảnh đề thi, Văn bản/Markdown hoặc gói .zip kèm ảnh.',
          'Tải các tệp mẫu sẵn có (Word, Excel, Văn bản) nếu muốn soạn câu hỏi nhanh theo đúng định dạng.',
          'Đặt mã phòng thi dễ nhớ theo ý muốn, cấu hình thời gian làm bài và biểu điểm chi tiết theo từng phần.',
          'Tùy chỉnh trộn câu hỏi, trộn đáp án, rút đề con theo phần, giám sát thi và xuất bản in khi cần thi giấy.',
        ],
        tip: 'Kiểm tra màn hình duyệt câu hỏi trước khi lưu để phát hiện sớm câu thiếu đáp án hoặc lỗi công thức.',
        keywords: [
          'tạo đề',
          'word',
          'excel',
          'pdf',
          'ảnh',
          'kéo thả',
          'file mẫu',
          'mã đề',
          'in ấn',
          'trộn đề',
          'chống gian lận',
        ],
        spotlight: {
          route: '/exams/new',
          tourId: 'nav-exam',
          description:
            'Mở mục Phòng thi → Tạo đề & Nhập file để kéo-thả tệp đề thi và phát hành phòng thi ngay.',
          tip: 'Hỗ trợ đặt điểm theo tổng từng phần hoặc theo từng câu cực nhanh.',
        },
      },
      {
        id: 'ngan-hang-va-ma-tran-cong-khai',
        title: 'Ngân hàng câu hỏi & Ma trận đề cộng đồng',
        summary:
          'Lưu trữ kho câu hỏi theo chương, thiết kế ma trận theo mức độ nhận thức và chia sẻ cho cộng đồng giáo viên.',
        steps: [
          'Mở Ngân hàng đề để tạo kho câu hỏi theo môn học, khối lớp và phân loại 4 mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao).',
          'Thiết lập Ma trận quy định số câu từng phần, từng chương và rút nhiều mã đề con tương đương trong vài giây.',
          'Chọn quyền Riêng tư, Giao cho lớp hoặc Công khai cộng đồng kèm đường dẫn riêng và mã QR chia sẻ.',
          'Ở tab Cộng đồng, duyệt các ngân hàng và ma trận công khai để sao chép về kho cá nhân hoặc tạo đề ngay.',
        ],
        tip: 'Gắn dấu sao yêu thích cho những ngân hàng thường dùng để mở nhanh hơn mỗi đợt kiểm tra.',
        keywords: [
          'ngân hàng',
          'ma trận',
          'công khai',
          'cộng đồng',
          'sao chép',
          'clone',
          'mức độ nhận thức',
          'đề con',
          'qr',
        ],
        spotlight: {
          route: '/banks',
          tourId: 'nav-exam',
          description:
            'Truy cập Ngân hàng đề trong nhóm Phòng thi để quản lý kho câu hỏi cá nhân và khám phá học liệu cộng đồng.',
          tip: 'Mỗi ngân hàng công khai đều có mã QR chia sẻ tức thì.',
        },
      },
      {
        id: 'so-tay-cau-sai-flashcard-sm2',
        title: 'Sổ tay câu sai & Thẻ ghi nhớ lặp lại thông minh',
        summary:
          'Lưu nguyên vẹn câu hỏi từng làm sai, đối chiếu rõ từng lựa chọn/mệnh đề a-b-c-d và luyện lại ngay tại chỗ.',
        steps: [
          'Vào Học tập → Sổ tay câu sai để xem số câu cần ôn hôm nay, lọc theo môn học và đối chiếu trực tiếp đáp án bạn chọn với đáp án đúng.',
          'Bấm "Làm lại câu này ngay" trên bất kỳ câu nào để tự thử sức lại trực tiếp trên trang mà không cần tạo đề mới.',
          'Chuyển sang chế độ Thẻ ghi nhớ (Flashcard) để tự nhẩm lại lời giải trước khi lật mặt sau và đánh giá mức độ nhớ (Quên / Khó / Nhớ tốt / Rất dễ).',
          'Bấm Chia sẻ công khai để tạo liên kết cho bạn bè cùng luyện những câu hay nhầm (thông tin cá nhân của bạn được ẩn hoàn toàn).',
        ],
        tip: 'Mỗi lần ôn tập thẻ câu sai, bạn được thưởng +15 MetaLearn Coin.',
        keywords: [
          'sổ tay câu sai',
          'lỗi sai',
          'flashcard',
          'lặp lại ngắt quãng',
          'thẻ ghi nhớ',
          'làm lại câu sai',
          'chia sẻ bộ câu sai',
        ],
        spotlight: {
          route: '/mistakes',
          tourId: 'mistake-flashcard-btn',
          description:
            'Mở chế độ Thẻ ghi nhớ tại Sổ tay câu sai để ôn lại những câu từng làm nhầm theo lịch lặp lại thông minh.',
          tip: 'Mỗi câu Đúng/Sai đều hiển thị đầy đủ cả 4 mệnh đề a, b, c, d kèm so sánh trực tiếp.',
          interactive: true,
        },
      },
      {
        id: 'lop-hoc-2-va-bai-giang-5-khoi',
        title: 'Lớp học & Trình soạn Bài giảng tương tác',
        summary:
          'Quản lý thành viên, bảng tin thông báo, giao bài tập/đề thi, sổ điểm và soạn bài giảng đa phương tiện trực quan.',
        steps: [
          'Vào Cộng đồng → Lớp học: Học sinh nhập mã mời hoặc quét QR để tham gia; Giáo viên tạo lớp mới với màu chủ đề riêng.',
          'Thêm học sinh linh hoạt qua mã lớp/QR, tìm theo tài khoản hoặc nhập danh sách Excel/CSV.',
          'Đăng thông báo ghim trên Bảng tin, giao bài kiểm tra/tự luận có hạn nộp và theo dõi sổ điểm lớp.',
          'Mở Trình soạn Bài giảng tương tác để kết hợp văn bản công thức, sơ đồ tư duy, biểu đồ, mô hình 2D/3D nhúng và câu hỏi kiểm tra nhanh.',
        ],
        tip: 'Giáo viên có thể xuất bảng điểm toàn lớp ra tệp bảng tính chỉ với một lần bấm.',
        keywords: ['lớp học', 'bài giảng', 'giao bài', 'mã lớp', 'excel', 'csv', 'sổ điểm', 'bảng tin', 'biểu đồ'],
        spotlight: {
          route: '/classes',
          tourId: 'classroom-create-btn',
          description:
            'Tạo lớp học mới (Giáo viên) hoặc tham gia lớp bằng mã mời (Học sinh) ngay tại nút này.',
          tip: 'Trong mỗi lớp đều có tab Bài giảng để soạn và trình chiếu bài học trực quan.',
          interactive: true,
        },
      },
    ],
  },
  {
    id: 'ai-va-toi-uu',
    order: 3,
    title: 'Trợ lý AI & Mẹo học tập hiệu quả',
    shortTitle: 'AI & Mẹo học',
    subtitle:
      'Khai thác gợi ý tư duy Socratic, chụp ảnh giải bài tập, bộ nhớ đệm tức thì, sơ đồ tư duy xuất PNG và đồng hồ tập trung Pomodoro.',
    icon: 'Sparkles',
    estimatedMinutes: 4,
    topics: [
      {
        id: 'goi-y-socratic-3-buoc',
        title: 'Gợi ý tư duy Socratic theo từng nấc',
        summary:
          'Khi gặp bài khó lúc luyện tập, AI dẫn dắt tư duy qua từng gợi ý ngắn để bạn tự bật ra cách giải thay vì chép đáp án.',
        steps: [
          'Ở chế độ Luyện tập hoặc bài Chẩn đoán, bấm "Gợi ý Socratic" bên dưới câu hỏi đang phân vân.',
          'Bước 1 (Định hướng): AI nêu khái niệm nền tảng và dữ kiện mấu chốt cần chú ý.',
          'Bước 2 (Công thức & Bước chuyển): Mở tiếp nếu cần công thức trung gian hoặc hướng biến đổi.',
          'Bước 3 (Hướng dẫn chi tiết): Xem trình tự xử lý từng bước để tự rút ra kết quả cuối cùng.',
        ],
        tip: 'Dừng lại suy nghĩ 20–30 giây sau Bước 1 trước khi mở Bước 2 giúp ghi nhớ sâu hơn rất nhiều.',
        keywords: ['socratic', 'gợi ý', 'tư duy', 'luyện tập', 'không chép giải', 'ai'],
        spotlight: {
          route: '/learn',
          tourId: 'nav-learn',
          description:
            'Mở Học tập → Học thích ứng AI để sử dụng Gợi ý Socratic trong quá trình tự học và luyện bài.',
          tip: 'Gợi ý Socratic cũng có sẵn trong các đề thi ở chế độ Luyện tập.',
        },
      },
      {
        id: 'chup-anh-bai-kho-giai-chi-tiet',
        title: 'Mẹo chụp ảnh bài tập rõ nét cho AI',
        summary:
          'Chụp ảnh đúng góc và đủ sáng giúp AI đọc chính xác công thức toán, lý, hóa và hình vẽ ngay từ lần đầu.',
        steps: [
          'Đặt trang sách hoặc vở trên mặt phẳng đủ sáng, tránh bóng tay che lên chữ hoặc công thức.',
          'Chụp thẳng góc và cắt khung ảnh gọn vào một bài tập duy nhất thay vì chụp cả trang nhiều cột.',
          'Chọn đúng Môn học trước khi tải ảnh để AI áp dụng đúng ký hiệu chuyên môn.',
          'Sau khi đọc lời giải, bấm "Lưu vào Sổ tay câu sai" nếu đây là dạng bài mới để ôn lại sau.',
        ],
        tip: 'Bạn cũng có thể tải thẳng ảnh chụp màn hình từ tệp PDF hoặc đề thi trực tuyến.',
        keywords: ['chụp ảnh', 'bài khó', 'photo', 'công thức', 'lời giải chi tiết', 'mẹo chụp ảnh', 'ocr'],
        spotlight: {
          route: '/learn',
          tourId: 'learn-diagnostic-card',
          description:
            'Dùng khung Chụp ảnh bài tập trong trang Học thích ứng AI để tải ảnh đề bài và nhận lời giải từng bước.',
          tip: 'Hỗ trợ ảnh JPG, PNG và WEBP từ máy tính lẫn camera điện thoại.',
        },
      },
      {
        id: 'tai-su-dung-kien-thuc-thu-vien',
        title: 'Tái sử dụng học liệu & Phản hồi tức thì',
        summary:
          'Kết hợp kho học liệu đã kiểm duyệt với bộ nhớ đệm thông minh trên thiết bị giúp tra cứu và xem lại lời giải gần như không cần chờ.',
        steps: [
          'Tìm kiếm nhanh trong Thư viện trước khi tạo mới hoàn toàn một lộ trình hoặc bài giảng.',
          'Các học liệu đã mở và lời giải AI từng hỏi được lưu đệm an toàn trên thiết bị trong 24 giờ.',
          'Khi mở lại câu hỏi cũ hoặc nội dung tương tự, kết quả hiển thị ngay tức thì.',
          'Khi chuyển nhanh sang câu khác, hệ thống tự hủy yêu cầu cũ thừa thãi để ưu tiên câu bạn đang xem.',
        ],
        tip: 'Lưu sẵn các mô phỏng hay dùng về chế độ ngoại tuyến để mở ngay trong lớp khi mạng yếu.',
        keywords: ['tái sử dụng', 'thư viện', 'bộ nhớ đệm', 'tức thì', 'hiệu năng', 'kiểm duyệt'],
        spotlight: {
          route: '/library',
          tourId: 'library-3d-studio',
          description:
            'Khám phá kho học liệu và mô phỏng tương tác sẵn có để học trực quan nhanh hơn.',
          tip: 'Lọc các học liệu đã kiểm duyệt để ưu tiên nội dung chuẩn xác nhất.',
        },
      },
      {
        id: 'so-do-tu-duy-xuat-png',
        title: 'Sơ đồ tư duy tương tác & Xuất ảnh PNG',
        summary:
          'Hệ thống hóa cả chương học trên một sơ đồ trực quan: dễ phóng to, thu gọn nhánh và tải về in ấn.',
        steps: [
          'Mở một lộ trình trong Học thích ứng AI hoặc khối Sơ đồ tư duy trong Bài giảng.',
          'Nhấp vào từng nhánh để xem tóm tắt kiến thức và công thức trọng tâm bên trong.',
          'Dùng nút phóng to/thu nhỏ hoặc chế độ Toàn màn hình khi trình chiếu trước lớp.',
          'Bấm "Tải ảnh PNG" ở thanh công cụ sơ đồ để lưu hình ảnh sắc nét về thiết bị.',
        ],
        tip: 'Rất tiện để in dán góc học tập hoặc chèn thẳng vào slide thuyết trình nhóm.',
        keywords: ['sơ đồ tư duy', 'mindmap', 'xuất png', 'tải ảnh', 'phóng to', 'nhánh kiến thức'],
        spotlight: {
          route: '/learn',
          tourId: 'nav-learn',
          description:
            'Sơ đồ tư duy tương tác được tạo tự động trong mỗi lộ trình học và xuất ảnh PNG chỉ với một lần bấm.',
          tip: 'Các nhánh được phân màu rõ ràng để ghi nhớ cấu trúc chương nhanh hơn.',
        },
      },
      {
        id: 'hoi-ai-tung-cau-sai-va-pomodoro',
        title: 'Hỏi AI từng câu sai & Đồng hồ tập trung Pomodoro',
        summary:
          'Kết hợp giải thích đúng câu bạn chưa hiểu cùng bộ đếm Pomodoro nghiêm ngặt, Đồng hồ học trực tiếp và nhạc tập trung.',
        steps: [
          'Sau khi nộp bài thi, lọc "Chỉ xem câu sai" để tập trung hoàn toàn vào kiến thức cần vá.',
          'Tại câu sai, bấm "Hỏi AI giải thích" để xem phân tích lỗi nhầm lẫn và cách tránh bẫy.',
          'Khi ôn bài dài, mở Đồng hồ tập trung hoặc trang /focus để chọn Pomodoro Nghiêm ngặt (25/5, 50/10, 90/15) hay Đồng hồ Học Trực Tiếp.',
          'Bật Trình phát Nhạc Tập Trung (YouTube Lo-fi / Piano / Tiếng mưa thư viện) nghe liên tục ngay cả khi chuyển trang.',
        ],
        tip: 'Mỗi phiên Pomodoro hoàn thành thưởng ngay MetaLearn Coin và tăng chuỗi tập trung.',
        keywords: ['giải thích câu sai', 'hỏi ai', 'pomodoro', 'tập trung', 'zen', 'âm thanh nền', 'mưa', 'lofi'],
        spotlight: {
          route: '/library',
          tourId: 'focus-study-bar',
          description:
            'Mở Đồng hồ tập trung Pomodoro để hẹn giờ học, kích hoạt chế độ tập trung nghiêm ngặt hoặc đồng hồ học trực tiếp.',
          tip: 'Âm thanh nền luôn mặc định tắt — bạn chủ động bật khi cần.',
        },
      },
    ],
  },
  {
    id: 'coin-va-cua-hang',
    order: 4,
    title: 'MetaLearn Coin, Nhiệm vụ & Cửa hàng',
    shortTitle: 'Coin & Cửa hàng',
    subtitle:
      'Tích lũy MetaLearn Coin từ việc học hằng ngày, duy trì chuỗi điểm danh và tùy biến phong cách học tập trong Cửa hàng.',
    icon: 'Coins',
    estimatedMinutes: 4,
    topics: [
      {
        id: 'cach-kiem-metalearn-coin',
        title: 'Cách tích lũy MetaLearn Coin (MLC)',
        summary:
          'Mọi nỗ lực học tập trên MetaLearn AI đều được thưởng MetaLearn Coin (MLC) miễn phí, minh bạch theo sổ lịch sử.',
        steps: [
          'Điểm danh hằng ngày: Nhận thưởng cơ bản mỗi ngày và tự động nhân theo chuỗi ngày học liên tiếp.',
          'Khởi đầu & Sổ tay: Hoàn thành Hướng dẫn tương tác lần đầu (+100 MLC), đọc chương Sổ tay đầu tiên (+40 MLC) và các chương tiếp theo (+15 MLC).',
          'Học tập & Luyện thi: Hoàn thành học phần lộ trình (+50 MLC), nộp bài kiểm tra (+30 MLC) và thưởng thêm +40 MLC khi đạt từ 80% trở lên.',
          'Ôn luyện đều đặn: Ôn Sổ tay câu sai (+15 MLC), hoàn thành phiên Pomodoro (+25 MLC) và tạo học liệu/đề mới (+35 MLC).',
        ],
        tip: 'Bấm biểu tượng Ví MetaLearn Coin trên thanh trên cùng để xem số dư, điểm danh nhanh và lịch sử giao dịch.',
        keywords: ['metalearn coin', 'mlc', 'kiếm coin', 'thưởng', 'nhiệm vụ', 'điểm danh', 'chuỗi ngày', 'ví coin'],
        spotlight: {
          route: '/shop',
          tourId: 'header-coin-wallet',
          description:
            'Bấm vào Ví MetaLearn Coin để kiểm tra số dư, điểm danh chuỗi ngày và đi thẳng tới Cửa hàng.',
          tip: 'Mọi khoản thưởng đều được đồng bộ lên tài khoản an toàn.',
          interactive: true,
        },
      },
      {
        id: 'chuoi-ngay-va-cot-moc',
        title: 'Chuỗi điểm danh & Cột mốc thành tích',
        summary:
          'Giữ nhịp học mỗi ngày giúp hệ số nhân thưởng tăng dần và mở khóa các phần thưởng cột mốc hấp dẫn.',
        steps: [
          'Duy trì điểm danh liên tiếp để tăng dần hệ số thưởng từ x1.0 lên x1.2, x1.5, x2.0 và chạm mốc x2.5 từ ngày thứ 14.',
          'Hoàn thành các cột mốc học tập lớn (số đề đã thi, số câu sai đã nắm vững, chuỗi ngày bền bỉ) để nhận thưởng lớn tại khu vực Cột mốc.',
          'Mọi tiến độ đều được ghi nhận tự động ngay cả khi bạn đang học ngoại tuyến và đồng bộ khi có mạng.',
        ],
        tip: 'Điểm danh mỗi sáng chỉ mất 2 giây nhưng giúp bạn giữ trọn hệ số thưởng cao nhất.',
        keywords: ['chuỗi ngày', 'streak', 'hệ số nhân', 'x2.5', 'cột mốc', 'thành tích', 'milestone'],
        spotlight: {
          route: '/shop',
          tourId: 'header-coin-wallet',
          description:
            'Theo dõi chuỗi điểm danh liên tiếp và hệ số thưởng hiện tại ngay trên thanh ví MetaLearn Coin.',
          tip: 'Duy trì đều đặn mỗi ngày để không bị đặt lại chuỗi.',
        },
      },
      {
        id: 'cua-hang-10-danh-muc-520-hieu-ung',
        title: 'Cửa hàng Cá nhân hóa & Hiệu ứng tương tác',
        summary:
          'Mở khóa giao diện màu sắc, hình nền động, khung đại diện, danh hiệu, hiệu ứng tương tác, gói âm thanh và bạn đồng hành học tập bằng MLC.',
        steps: [
          'Mở mục Cửa hàng để duyệt theo từng danh mục: Giao diện, Hình nền động, Khung & Ảnh đại diện, Danh hiệu, Huy hiệu, Hiệu ứng tương tác, Âm thanh, Nhạc nền và Bạn đồng hành.',
          'Vật phẩm phân cấp độ hiếm rõ ràng, và mỗi danh mục đều có sẵn vật phẩm miễn phí để dùng ngay.',
          'Dùng bộ lọc độ hiếm, trạng thái "Đã sở hữu" hoặc ô tìm kiếm để tìm nhanh phong cách hợp gu.',
        ],
        tip: 'Chỉ những vật phẩm bạn đã sở hữu mới có thể lưu trang bị lâu dài trong Cài đặt.',
        keywords: [
          'cửa hàng',
          'shop',
          'hiệu ứng',
          'danh hiệu',
          'huy hiệu',
          'âm thanh',
          'vệt chuột',
          'khung ảnh',
          'độ hiếm',
        ],
        spotlight: {
          route: '/shop',
          tourId: 'shop-categories',
          description:
            'Duyệt các danh mục giao diện, âm thanh và vật phẩm cá nhân hóa tại thanh danh mục Cửa hàng.',
          tip: 'Đừng quên thử các vật phẩm miễn phí có sẵn ở mỗi danh mục trước khi đổi Coin!',
          interactive: true,
        },
      },
      {
        id: 'xem-truoc-preset-va-ngau-nhien',
        title: 'Dùng thử nhanh, Bộ trang bị & Phối ngẫu nhiên',
        summary:
          'Trải nghiệm thử mọi giao diện và hiệu ứng trong 15 giây trước khi đổi Coin, đồng thời lưu nhiều bộ trang bị riêng.',
        steps: [
          'Bấm "Dùng thử" trên vật phẩm hoặc giao diện bất kỳ để xem hiệu ứng thực tế tạm thời — hệ thống tự hoàn nguyên sau 15 giây hoặc khi rời Cửa hàng.',
          'Phối bộ ưng ý rồi bấm "Lưu bộ trang bị" (Preset) để chuyển nhanh giữa chế độ ôn thi tĩnh lặng và học thường ngày.',
          'Bấm "Phối ngẫu nhiên" để hệ thống tự kết hợp mới mẻ các vật phẩm bạn đang sở hữu.',
        ],
        tip: 'Trong phòng thi trực tuyến, các hiệu ứng gây xao nhãng được tự động tiết chế để đảm bảo tập trung tối đa.',
        keywords: ['xem trước', 'dùng thử', 'preview', 'preset', 'bộ trang bị', 'ngẫu nhiên', 'phối đồ', 'trang bị'],
        spotlight: {
          route: '/shop',
          tourId: 'shop-categories',
          description:
            'Mở Cửa hàng để dùng thử tạm thời, lưu Bộ trang bị và phối ngẫu nhiên chỉ bằng một lần chạm.',
          tip: 'Mọi bộ trang bị đã lưu đều đồng bộ theo tài khoản của bạn.',
        },
      },
    ],
  },
  {
    id: 'phim-tat-offline-faq',
    order: 5,
    title: 'Phím tắt, Cài đặt, Ngoại tuyến & FAQ',
    shortTitle: 'Phím tắt & FAQ',
    subtitle:
      'Phím tắt tăng tốc, tùy biến giao diện & cỡ chữ, tối ưu thiết bị cấu hình thấp, cơ chế tự lưu ngoại tuyến và giải đáp nhanh.',
    icon: 'Keyboard',
    estimatedMinutes: 4,
    topics: [
      {
        id: 'bang-phim-tat-he-thong',
        title: 'Phím tắt cốt lõi tăng tốc thao tác',
        summary:
          'Ghi nhớ vài phím tắt ngắn để tìm kiếm, làm bài và đóng/mở bảng nhanh hơn thao tác chuột.',
        steps: [
          'Ctrl + K (hoặc Cmd + K trên macOS): Mở hoặc đóng nhanh Thanh tìm kiếm toàn hệ thống.',
          '↑ / ↓ và Enter: Di chuyển và chọn nhanh kết quả trong Thanh tìm kiếm.',
          '← / → và Backspace ở câu Trả lời ngắn: Nhảy nhanh giữa các ô điền đáp án mà không cần nhấp từng ô.',
          'Esc: Đóng ngay hộp thoại, Sổ tay hướng dẫn hoặc bảng cài đặt nhanh.',
        ],
        tip: 'Trên điện thoại, mọi nút thao tác chính đều đạt kích thước vùng chạm rộng rãi để bấm thoải mái.',
        keywords: ['phím tắt', 'shortcut', 'ctrl k', 'esc', 'mũi tên', 'bàn phím', 'thao tác nhanh'],
        spotlight: {
          route: '/dashboard',
          tourId: 'header-search-btn',
          description: 'Nhấn Ctrl + K hoặc bấm nút Tìm nhanh này để điều hướng siêu tốc bằng bàn phím.',
          tip: 'Gõ tên giao diện đã sở hữu vào Ctrl + K để chuyển màu tức thì.',
        },
      },
      {
        id: '20-giao-dien-4-co-chu',
        title: 'Giao diện, Cỡ chữ & Trình chiếu lớp học',
        summary:
          'Điều chỉnh bảng màu, cỡ chữ, kiểu chữ và độ bo góc để học lâu không mỏi mắt hoặc chiếu lên bảng rõ nét.',
        steps: [
          'Bấm nút "Giao diện" trên thanh công cụ để chuyển nhanh Sáng/Tối, đổi giữa các giao diện bạn đã sở hữu và chỉnh âm lượng.',
          'Vào Cài đặt → Giao diện & Kho đồ để chọn cỡ chữ từ Nhỏ đến Rất lớn — cỡ chữ lớn đặc biệt hữu ích khi giáo viên chiếu lên máy chiếu.',
          'Tùy chọn phông chữ (Inter, Lexend đọc nhanh, Merriweather sách giáo khoa, JetBrains Mono) và độ bo góc theo sở thích.',
        ],
        tip: 'Chọn giao diện Giấy đọc sách hoặc Tập trung đêm khi ôn bài buổi tối để giảm mỏi mắt.',
        keywords: ['giao diện', 'chủ đề', 'theme', 'cỡ chữ', 'bo góc', 'phông chữ', 'máy chiếu', 'tối', 'giấy đọc sách'],
        spotlight: {
          route: '/settings',
          tourId: 'header-theme-btn',
          description:
            'Bấm nút Giao diện để mở Cài đặt nhanh: chuyển Sáng/Tối, chọn giao diện đã sở hữu và chỉnh cỡ chữ ngay lập tức.',
          tip: 'Giao diện của bạn được ghi nhớ ngay từ lúc mở trang, không bị chớp sáng.',
          interactive: true,
        },
      },
      {
        id: 'che-do-may-yeu-va-hieu-ung',
        title: 'Tối ưu thiết bị cấu hình thấp & Âm thanh',
        summary:
          'Chủ động điều chỉnh hiệu ứng và bộ trộn 4 kênh âm thanh để máy luôn chạy mượt và tiết kiệm pin.',
        steps: [
          'Mở Cài đặt → Hiệu năng & Ngoại tuyến, bật "Chế độ máy cấu hình thấp" để tắt toàn bộ hoạt ảnh nền nặng chỉ với một chạm.',
          'Hoặc bật "Giảm chuyển động" nếu bạn thích giao diện tĩnh hoàn toàn.',
          'Trong Cài đặt → Âm thanh & Nhạc nền, chỉnh riêng 4 kênh độc lập: Âm lượng tổng, Hiệu ứng tương tác, Cảnh báo kỷ luật và Nhạc nền.',
        ],
        tip: 'Hiệu ứng nền tự động tạm nghỉ khi bạn chuyển sang thẻ trình duyệt khác để tiết kiệm pin.',
        keywords: ['máy yếu', 'cấu hình thấp', 'hiệu năng', 'giảm chuyển động', 'tắt hiệu ứng', 'tắt âm thanh', 'tiết kiệm pin', 'mượt', 'lag'],
        spotlight: {
          route: '/settings',
          tourId: 'nav-settings',
          description:
            'Vào Cài đặt để bật Chế độ máy cấu hình thấp hoặc tắt/bật độc lập từng lớp hiệu ứng và kênh âm thanh.',
          tip: 'Mọi thay đổi áp dụng ngay lập tức mà không cần tải lại trang.',
        },
      },
      {
        id: 'che-do-luu-ngoai-tuyen-tu-dong',
        title: 'Tự lưu ngoại tuyến & Đồng bộ thông minh',
        summary:
          'An tâm làm bài kiểm tra và học tập ngay cả khi mạng chập chờn — dữ liệu luôn được bảo vệ và tự đồng bộ lại.',
        steps: [
          'Trong Phòng thi, mỗi lần chọn đáp án hoặc gõ tự luận, hệ thống tự động lưu nháp ngay trên thiết bị.',
          'Nếu mất kết nối ngay lúc bấm Nộp bài, bài làm vào Hàng chờ đồng bộ và tự gửi lên ngay khi có mạng trở lại.',
          'Số dư Coin, trạng thái điểm danh và tiến độ đọc Sổ tay cũng hoạt động ngoại tuyến và tự hợp nhất an toàn.',
        ],
        tip: 'Kiểm tra biểu tượng Trực tuyến / Ngoại tuyến ở góc thanh bên hoặc bấm "Đồng bộ ngay" trong Cài đặt.',
        keywords: ['ngoại tuyến', 'offline', 'mất mạng', 'rớt mạng', 'tự lưu', 'lưu nháp', 'đồng bộ đám mây', 'hàng chờ'],
        spotlight: {
          route: '/join',
          tourId: 'nav-exam',
          description:
            'Phòng thi luôn kích hoạt tự lưu ngoại tuyến để bảo vệ trọn vẹn bài làm khi mạng gián đoạn.',
          tip: 'Khi có mạng trở lại, bạn có thể bấm "Đồng bộ ngay" trên thanh thông báo nếu muốn gửi tức thì.',
        },
      },
      {
        id: 'faq-khac-phuc-su-co',
        title: 'Giải đáp nhanh sự cố thường gặp (FAQ)',
        summary:
          'Xử lý nhanh các tình huống về mã OTP email, âm thanh trình duyệt, tải tệp đề thi và kênh hỗ trợ.',
        steps: [
          'Không nhận được mã OTP? Kiểm tra hộp thư rác (Spam), đảm bảo gõ đúng email rồi chờ đồng hồ đếm ngược để bấm "Gửi lại mã".',
          'Không nghe thấy âm thanh? Trình duyệt cần ít nhất một lần chạm/bấm chuột trước khi phát âm; hãy kiểm tra nút tắt tiếng trong Cài đặt nhanh.',
          'Tải tệp đề thi bị thiếu đáp án hoặc lệch công thức? Tải tệp mẫu chuẩn ở trang Tạo đề hoặc chỉnh nhanh từng câu tại màn hình duyệt trước khi lưu.',
          'Cần hỗ trợ trực tiếp? Mở bảng Tiện ích ở mép phải để gửi Góp ý, hoặc liên hệ Đội ngũ DNT qua hotline 0332484932.',
        ],
        tip: 'Bảng Tiện ích ở mép phải luôn gọn gàng và có thể thu nhỏ sát cạnh màn hình bất cứ lúc nào.',
        keywords: ['faq', 'lỗi', 'otp', 'email', 'âm thanh', 'không nghe tiếng', 'tải đề lỗi', 'hỗ trợ', 'hotline', 'góp ý', 'khắc phục'],
        spotlight: {
          route: '/settings',
          tourId: 'floating-handbook-btn',
          description:
            'Bất cứ lúc nào cần mở Sổ tay, Đồng hồ tập trung hoặc gửi Góp ý, chỉ cần chạm vào nút Tiện ích gọn gàng ở mép phải!',
          tip: 'Bấm mũi tên thu gọn nếu bạn muốn ẩn nút sát mép màn hình.',
          interactive: true,
        },
      },
    ],
  },
];

function loadHandbookChaptersSafe(): HandbookChapter[] {
  if (isWasmMainReady()) {
    try {
      const parsed = JSON.parse(getWasmSync().handbook_chapters_json()) as HandbookChapter[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {
      // fall through cleanly to complete Vietnamese TS fallback
    }
  }
  return FALLBACK_HANDBOOK_CHAPTERS;
}

export const HANDBOOK_CHAPTERS: HandbookChapter[] = loadHandbookChaptersSafe();

export const TOTAL_HANDBOOK_CHAPTERS = HANDBOOK_CHAPTERS.length;

const CHAPTER_MAP = new Map<string, HandbookChapter>(
  HANDBOOK_CHAPTERS.map((ch) => [ch.id, ch]),
);

export function getHandbookChapterById(id: string): HandbookChapter | undefined {
  return CHAPTER_MAP.get(id);
}

/**
 * Auto-detects whether the current viewport / input pointer is mobile touch or desktop.
 */
export function detectHandbookDeviceMode(): HandbookDeviceMode {
  if (typeof window === 'undefined') return 'desktop';
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || window.innerWidth < 768 ? 'mobile' : 'desktop';
}

/**
 * Dynamically rewrites desktop keyboard-shortcut copy into friendly Vietnamese touch copy
 * when viewing Handbook or Spotlight tours in `mobile` mode.
 */
export function adaptTextForDevice(text: string, device: HandbookDeviceMode): string {
  if (device !== 'mobile' || !text) return text;
  return text
    .replace(
      /Tìm kiếm nhanh mọi thứ bằng Ctrl\s*\+\s*K/gi,
      'Tìm kiếm nhanh mọi thứ chỉ với 1 chạm',
    )
    .replace(
      /Tìm nhanh mọi thứ với Ctrl\s*\+\s*K/gi,
      'Tìm nhanh mọi thứ chỉ với 1 chạm',
    )
    .replace(
      /Nhấn tổ hợp Ctrl\s*\+\s*K\s*\(hoặc Cmd\s*\+\s*K trên macOS\),?\s*hoặc bấm vào ô\s*"Tìm nhanh\.\.\."\s*trên thanh công cụ\.?/gi,
      'Chạm vào biểu tượng kính lúp ở góc trên để tìm nhanh bài học, mã đề, lớp học hoặc cài đặt.',
    )
    .replace(
      /Ctrl\s*\+\s*K\s*\(hoặc Cmd\s*\+\s*K trên macOS\)\s*:\s*Mở hoặc đóng nhanh Thanh tìm kiếm toàn hệ thống\.?/gi,
      'Biểu tượng kính lúp ở góc trên: Chạm để mở nhanh thanh tìm kiếm bài học, mã đề và lớp học.',
    )
    .replace(
      /Bấm nút Tìm nhanh này\s*\(hoặc nhấn Ctrl\s*\+\s*K\)\s*để tra cứu tức thì/gi,
      'Chạm vào biểu tượng kính lúp ở góc trên để tra cứu tức thì',
    )
    .replace(
      /Nhấn Ctrl\s*\+\s*K hoặc bấm nút Tìm nhanh này để điều hướng siêu tốc bằng bàn phím\.?/gi,
      'Chạm vào biểu tượng kính lúp ở góc trên để tìm nhanh bài học, mã đề, lớp học chỉ trong 1 giây.',
    )
    .replace(
      /Dùng phím mũi tên ↑\s*\/\s*↓ để di chuyển và nhấn Enter để mở ngay kết quả mong muốn\.?/gi,
      'Vuốt nhẹ danh sách gợi ý và chạm trực tiếp vào kết quả để mở ngay.',
    )
    .replace(
      /↑\s*\/\s*↓ và Enter\s*:\s*Di chuyển và chọn nhanh kết quả trong Thanh tìm kiếm\.?/gi,
      'Chạm trực tiếp vào kết quả trong thanh tìm kiếm để mở ngay.',
    )
    .replace(
      /←\s*\/\s*→ và Backspace ở câu Trả lời ngắn\s*:\s*Nhảy nhanh giữa các ô điền đáp án mà không cần nhấp từng ô\.?/gi,
      'Ở câu Trả lời ngắn, chạm từng ô hoặc nhập liên tục để hệ thống tự nhảy sang ô kế tiếp.',
    )
    .replace(
      /Nhấn Esc bất cứ lúc nào để đóng hộp tìm kiếm\.?/gi,
      'Chạm nút đóng (X) hoặc vùng trống bên ngoài bất cứ lúc nào để đóng hộp tìm kiếm.',
    )
    .replace(
      /Esc\s*:\s*Đóng ngay hộp thoại, Sổ tay hướng dẫn hoặc bảng cài đặt nhanh\.?/gi,
      'Chạm nút đóng (X) ở góc trên để đóng hộp thoại, Sổ tay hướng dẫn hoặc bảng cài đặt nhanh.',
    )
    .replace(/trong thanh Ctrl\s*\+\s*K/gi, 'trong hộp Tìm nhanh ở biểu tượng kính lúp')
    .replace(/vào Ctrl\s*\+\s*K/gi, 'vào ô Tìm nhanh')
    .replace(/tìm nhanh Ctrl\s*\+\s*K/gi, 'tìm nhanh bằng biểu tượng kính lúp')
    .replace(/\(hoặc nhấn tổ hợp Ctrl\s*\+\s*K\)/gi, '(biểu tượng kính lúp ở góc trên)')
    .replace(/Ctrl\s*\+\s*K/gi, 'biểu tượng kính lúp')
    .replace(/Cmd\s*\+\s*K/gi, 'biểu tượng kính lúp')
    .replace(/\bEsc\b/g, 'nút đóng (X)')
    .replace(/kéo chuột/gi, 'chạm và kéo bằng ngón tay');
}

export function adaptHandbookTopicForDevice(
  topic: HandbookTopic,
  device: HandbookDeviceMode,
): HandbookTopic {
  if (device !== 'mobile') return topic;
  return {
    ...topic,
    title: adaptTextForDevice(topic.title, 'mobile'),
    summary: adaptTextForDevice(topic.summary, 'mobile'),
    steps: topic.steps.map((s) => adaptTextForDevice(s, 'mobile')),
    tip: topic.tip ? adaptTextForDevice(topic.tip, 'mobile') : undefined,
    spotlight: topic.spotlight
      ? {
          ...topic.spotlight,
          title: topic.spotlight.title
            ? adaptTextForDevice(topic.spotlight.title, 'mobile')
            : undefined,
          description: adaptTextForDevice(topic.spotlight.description, 'mobile'),
          tip: topic.spotlight.tip ? adaptTextForDevice(topic.spotlight.tip, 'mobile') : undefined,
        }
      : undefined,
  };
}

export function adaptHandbookChapterForDevice(
  chapter: HandbookChapter,
  device: HandbookDeviceMode,
): HandbookChapter {
  if (device !== 'mobile') return chapter;
  return {
    ...chapter,
    subtitle: adaptTextForDevice(chapter.subtitle, 'mobile'),
    topics: chapter.topics.map((t) => adaptHandbookTopicForDevice(t, 'mobile')),
  };
}

function foldVietnamese(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length < 4 || b.length < 4) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  return true;
}

function tokenMatchesText(token: string, foldedText: string, words: string[]): number {
  if (!token) return 0;
  if (foldedText.includes(token)) return 2;
  for (const w of words) {
    if (w.startsWith(token) || editDistanceAtMostOne(token, w)) {
      return 1;
    }
  }
  return 0;
}

function fuzzySearchHandbookFallback(query: string): HandbookSearchMatch[] {
  const foldedQuery = foldVietnamese(query);
  if (!foldedQuery) return [];
  const tokens = foldedQuery.split(' ').filter(Boolean);
  const matches: HandbookSearchMatch[] = [];

  for (const chapter of HANDBOOK_CHAPTERS) {
    for (const topic of chapter.topics) {
      const titleF = foldVietnamese(topic.title);
      const summaryF = foldVietnamese(topic.summary);
      const kwF = foldVietnamese(topic.keywords.join(' '));
      const stepsF = foldVietnamese(topic.steps.join(' '));

      const titleWords = titleF.split(' ').filter(Boolean);
      const summaryWords = summaryF.split(' ').filter(Boolean);
      const kwWords = kwF.split(' ').filter(Boolean);
      const stepsWords = stepsF.split(' ').filter(Boolean);

      let score = 0;
      const matchedFields = new Set<'title' | 'summary' | 'keywords' | 'steps'>();

      if (titleF.includes(foldedQuery)) {
        score += 40;
        matchedFields.add('title');
      }
      if (kwF.includes(foldedQuery)) {
        score += 36;
        matchedFields.add('keywords');
      }
      if (summaryF.includes(foldedQuery)) {
        score += 20;
        matchedFields.add('summary');
      }
      if (stepsF.includes(foldedQuery)) {
        score += 12;
        matchedFields.add('steps');
      }

      let matchedTokenCount = 0;
      for (const tok of tokens) {
        let tokHit = false;
        const tHit = tokenMatchesText(tok, titleF, titleWords);
        if (tHit > 0) {
          score += tHit * 12;
          matchedFields.add('title');
          tokHit = true;
        }
        const kHit = tokenMatchesText(tok, kwF, kwWords);
        if (kHit > 0) {
          score += kHit * 10;
          matchedFields.add('keywords');
          tokHit = true;
        }
        const sHit = tokenMatchesText(tok, summaryF, summaryWords);
        if (sHit > 0) {
          score += sHit * 6;
          matchedFields.add('summary');
          tokHit = true;
        }
        const stHit = tokenMatchesText(tok, stepsF, stepsWords);
        if (stHit > 0) {
          score += stHit * 4;
          matchedFields.add('steps');
          tokHit = true;
        }
        if (tokHit) matchedTokenCount += 1;
      }

      if (score > 0 && matchedTokenCount === tokens.length) {
        matches.push({
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          chapterShortTitle: chapter.shortTitle,
          chapterOrder: chapter.order,
          topic,
          score,
          matchedFields: Array.from(matchedFields),
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score || a.chapterOrder - b.chapterOrder);
  return matches;
}

export function fuzzySearchHandbook(query: string): HandbookSearchMatch[] {
  const trimmed = (query || '').trim();
  if (!trimmed) return [];
  if (isWasmMainReady()) {
    try {
      const res = JSON.parse(getWasmSync().handbook_search_json(trimmed)) as HandbookSearchMatch[];
      if (Array.isArray(res)) return res;
    } catch {
      // fall through cleanly to pure-TS fuzzy search
    }
  }
  return fuzzySearchHandbookFallback(trimmed);
}
