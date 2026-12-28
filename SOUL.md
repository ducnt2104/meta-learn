# SOUL.md — MetaLearn AI Product & UX Constitution

> Tài liệu chuẩn mực kiến trúc & trải nghiệm người dùng áp dụng xuyên suốt mọi giai đoạn phát triển **MetaLearn AI**. Mọi PR, màn hình mới và refactor đều phải tuân thủ tuyệt đối các nguyên tắc dưới đây.

---

## 1. Triết lý Cốt lõi — "Bàn học 1 việc" (Single-Focus Desk)

1. **Một màn hình, một trọng tâm rõ ràng:** Học sinh mở web ra phải biết ngay *1 việc quan trọng nhất cần làm lúc này* — không phải đọc bảng ERP 10 khối, 11 nút tắt hay biểu đồ rỗng `0 / —`.
2. **Thứ tự ưu tiên duy nhất trên Hero Focus Card (`/dashboard`):**
   1. Bài tập lớp sắp hết hạn (`< 24h`) → *"Làm bài ngay"*
   2. Thẻ Sổ tay lỗi sai đến hạn ôn FSRS → *"Ôn nhanh 3 phút"*
   3. Bài học / Lộ trình đang học dở → *"Học tiếp chỗ đang dở"*
   4. Chưa có dữ liệu học → *"Chẩn đoán lỗ hổng 5 phút"*
3. **Tách bạch vai trò tuyệt đối:**
   - Học sinh không thấy công cụ tác giả của Giáo viên (*Đề thi tôi tự tạo, Sửa đề, Phân tích kết quả, Ngân hàng & Ma trận*) trên Dashboard cá nhân hay thanh đầu Phòng thi.
   - Bảng biểu chuyên sâu (`KnowledgeRadarCard`, biểu đồ lịch sử, bảng `<table>` bài nộp) đặt gọn trong `/profile` — không bắn 8–9 API song song chỉ để vẽ màn hình chào.
   - Trang chủ (`/`) ưu tiên **Tự khám phá & Test nhanh 5 phút** là CTA số 1 trên Hero; ô **Nhập mã phòng thi của giáo viên** nằm gọn ngay bên dưới để không cản học sinh đi thi.

---

## 2. Luật Mobile Topbar ≤ 3 phần tử (`< 768px`)

1. Thanh **Mobile Topbar (`< 768px`)** chỉ được chứa tối đa **3 cụm tương tác**:
   - **Trái (1 cụm):** `[Logo + Thương hiệu]` (luôn `shrink-0`, không bao giờ bị ép mất hoặc chồng chữ ở `360px` / `375px` / `390px`).
   - **Phải (tối đa 2 cụm):** `[Tìm nhanh]` và `[Avatar / Đăng nhập]`.
2. Mọi tiện ích phụ (*Sự kiện, Ví MLC/MLD, Chuông thông báo, Sổ tay, Cài đặt*) không được nhồi lên Mobile Topbar — đặt trong Bottom Nav, Account Sheet hoặc trang Cài đặt.
3. **Zero Horizontal Overflow:** Mọi trang học (`InteractiveLessonReader`, `LabWorkspaceShell`, mô phỏng nhúng) phải đặt `grid-cols-1` trên mobile, `min-w-0` trên cột grid/flex và `flex-wrap` trên toolbar để chiều rộng nội dung không bao giờ vượt quá viewport (`scrollWidth <= innerWidth`).

---

## 3. Chính sách "Zero Popup Rác" & Hiệu năng Mobile

1. **Không tự động chặn màn hình:**
   - Tắt auto-launch `OnboardingTour` 7 bước sau đăng nhập; chỉ chạy khi người dùng chủ động mở từ Sổ tay hướng dẫn hoặc Cài đặt.
   - `SystemBroadcastBanner`: hiển thị **tối đa 1 banner** tại một thời điểm và **bắt buộc lưu `dismissedIds` vào `localStorage`** (đóng 1 lần là tắt hẳn, không hiện lại sau F5).
2. **Sạch lớp phủ đồ họa & mạng nền:**
   - Tắt hoàn toàn `<EffectsStage />` (canvas nền + lớp phủ cursor/trail full-viewport) trên thiết bị Mobile (`< 768px` hoặc màn hình cảm ứng nhỏ).
   - Không bắn `POST /api/presence/heartbeat` định kỳ cho Khách (`!isAuthenticated`).
   - Không gọi kép API khởi động (`/api/bootstrap` đã đủ thì không gọi lặp `/api/system/status`).
   - Mọi `fetch()` đều có `AbortSignal.timeout()` rõ ràng; luồng nộp bài thi đưa đầy đủ lỗi mạng/timeout/`408`/`500`/`>=502` vào hàng đợi offline an toàn.
3. **Zero CSP Error & Non-blocking Boot:**
   - Tuyệt đối không đặt inline `<script>` vi phạm CSP `script-src 'self'`.
   - Không để màn hình trắng khi tải WASM: tách vỏ nhẹ cho Landing/Auth + splash nhận diện tức thì + route boundary guard bảo vệ toàn bộ điểm gọi `getWasmSync()`.

---

## 4. Quy tắc Progressive Disclosure — Đúng 3 Trạng thái Sạch

Chỉ sử dụng đúng **3 trạng thái** (`journey_stage: 'explore' | 'awakened' | 'companion'`), **không tách nhánh phụ 3A/3B/3C**:

| Trạng thái | Điều kiện | Hiển thị | Ẩn |
| :--- | :--- | :--- | :--- |
| **`explore`** *(Màn 1 — Khách / 3 phút đầu)* | Người dùng mới chưa hoàn thành bài Test chẩn đoán đầu tiên. | Hero 1 việc chính (Test 5p không cần đăng nhập) + 4 chủ đề mẫu + ô nhập mã phòng thi + Topbar siêu gọn (`Logo`, `Sáng/Tối`, `Đăng nhập`). | Toàn bộ Cửa hàng, Xu `MLC`/`MLD`, Sự kiện, Cộng đồng, Banner khuyến mãi, Pomodoro, Tour tự động. |
| **`awakened`** *(Màn 2 — Sau bài test đầu)* | Hoàn thành bài Test 5p hoặc 1 Trạm kiểm tra bài học. | Bản đồ lỗ hổng + 1 nút mở thẳng Mô phỏng 2D/3D khớp chủ đề sai + Sổ tay lỗi sai cục bộ (`IndexedDB`) + lời mời đăng ký đúng lúc (Value-First) + Menu 3 mục lõi (`Bàn học`, `Học & Mô phỏng`, `Sổ tay lỗi sai`). | Cửa hàng (Gacha, Chợ P2P), Xu `MLC`/`MLD` trên Topbar, Sự kiện, Cộng đồng/Chat, Tạo đề cá nhân. |
| **`companion`** *(Màn 3 — Đồng hành đầy đủ)* | Đã đăng nhập và vượt qua vòng lặp học đầu tiên (hoặc bật công tắc mở toàn bộ). | Mở đầy đủ Phòng thi, Lớp học, Thư viện 2D/3D, Ví `MLC`, Nhiệm vụ, Thú cưng, Cộng đồng, Sự kiện, Cửa hàng. | Giữ `MLD`/Gacha/P2P gọn bên trong Cửa hàng (không bày `0 MLD` lên Topbar). |

**Ngoại lệ 0 ma sát (Smart Bypass):**
- Học sinh truy cập trực tiếp `/exam/:code`, nhập mã phòng thi hoặc mở link lớp học luôn vào thẳng ngay ở mọi trạng thái.
- Tài khoản `TEACHER`, `MODERATOR`, `ADMIN`, `SUPER_ADMIN` vào thẳng không gian quản trị đầy đủ.
- Học sinh quen hệ thống luôn có công tắc **"Mở toàn bộ tính năng"** trong Cài đặt.

---

## 5. Ràng buộc Kiến trúc Xuyên suốt 4 Giai đoạn

1. **Test 5 phút cho Khách (Giai đoạn 2):** **TUYỆT ĐỐI KHÔNG** gọi Gemini API live cho 4 chủ đề mẫu của Khách; phục vụ hoàn toàn bằng bộ câu hỏi chuẩn + gợi ý Socratic 3 bước dạng tĩnh/cục bộ (`0ms`, `0 token`, bảo vệ quota Key Pool và tránh nghẽn NAT/IP trường học).
2. **Đồng bộ Sổ tay Lỗi sai (Giai đoạn 2):** Bắt buộc dùng khóa chống trùng **`source_type + question_hash`** kèm **`upsert`** phía Rust Backend khi merge dữ liệu từ `IndexedDB` của Khách lên MongoDB sau khi đăng ký/đăng nhập.
3. **Kỷ luật triển khai:** Read-Before-Write, không dùng `try/catch` rỗng nuốt lỗi, không tắt/xóa bừa test regression, tách nhánh git rõ ràng theo từng giai đoạn và chỉ báo hoàn thành sau khi đã build + test + kiểm chứng thực tế trên trình duyệt.
