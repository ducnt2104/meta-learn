import type { CurriculumLesson } from './types';

/**
 * MetaLearn AI — Học phần Tin học mở rộng:
 *   • Lập trình Python cơ bản (5 bài · Lớp 8–10)
 *   • Nhập môn Trí tuệ nhân tạo & Ứng dụng (3 bài · Lớp 10–12)
 */
export const TIN_HOC_IMPORT_LESSONS: CurriculumLesson[] = [
  {
    id: 'cur-tinhoc-08-python-nhap-xuat-re-nhanh',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Lập trình Python cơ bản',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Nhập/Xuất dữ liệu và Cấu trúc rẽ nhánh (if/elif/else) trong Python',
    subtitle: 'Làm chủ quy tắc thụt lề, hàm print() với f-string, ép kiểu dữ liệu từ input() và viết biểu thức điều kiện kết hợp and, or, not',
    level: 'co_ban',
    estimatedMinutes: 18,
    tags: ['Python', 'nhập xuất', 'f-string', 'ép kiểu', 'if elif else', 'lớp 8'],
    warmup: {
      hookQuestion: 'Vì sao khi nhập hai số `15` và `7` từ hàm `input()` rồi cộng lại bằng dấu `+`, Python lại in ra `"157"` thay vì `22`?',
      realWorldContext: 'Hàm `input()` trong Python luôn đọc mọi dữ liệu người dùng gõ vào dưới dạng **xâu ký tự (`str`)**, nên phép `+` sẽ nối hai chuỗi `"15"` và `"7"` thành `"157"`. Chỉ cần hiểu rõ cơ chế ép kiểu và cấu trúc rẽ nhánh `if/elif/else`, bạn đã có thể viết hàng chục chương trình thực tế từ máy tính mini đến hệ thống xếp loại học lực!',
      quickTakeaway: 'Python gom khối lệnh bằng **thụt đầu dòng (4 dấu cách)**; `input()` luôn trả về `str` nên phải ép kiểu `int()`/`float()` trước khi tính toán; `if/elif/else` kết hợp `and, or, not` giúp rẽ nhánh logic mạch lạc.',
    },
    sections: [
      {
        id: 'sec-py-b1-nhap-xuat',
        heading: '1. Cú pháp thụt lề, Xuất dữ liệu với print() và Ép kiểu từ input()',
        body: 'Python nổi tiếng với cú pháp tự nhiên gần tiếng Anh và sử dụng **khoảng trắng thụt đầu dòng (Indentation — chuẩn 4 dấu cách)** để xác định khối lệnh thay cho dấu ngoặc nhọn `{}`.\n\n- **Xuất dữ liệu `print()`**: Hỗ trợ định dạng hiện đại **f-string** (`f"Xin chào {ten}"`), tham số `sep` đổi ký tự ngăn cách giữa các giá trị (mặc định là dấu cách), và tham số `end` đổi ký tự kết thúc dòng (mặc định là xuống dòng `\\n`).\n- **Nhập dữ liệu `input()` và ép kiểu**: Mọi giá trị trả về từ `input()` đều có kiểu chuỗi (`str`). Muốn cộng trừ nhân chia, bắt buộc chuyển đổi bằng `int(...)` (số nguyên) hoặc `float(...)` (số thực).',
        callouts: [
          {
            kind: 'formula',
            title: 'Mẫu cú pháp Nhập – Ép kiểu – Xuất chuẩn Python',
            content: '```python\nten = input("Họ tên: ")\ncanh = float(input("Cạnh hình vuông: "))\nprint("Chu vi", "Diện tích", sep=" | ", end=" => ")\nprint(f"{canh * 4:.1f} và {canh ** 2:.1f}")\n```',
          },
          {
            kind: 'trap',
            title: 'Hai lỗi sơ đẳng hay gặp nhất khi mới học Python',
            content: '1) **Quên ép kiểu**: Lấy `2026 - input("Năm sinh: ")` sẽ báo lỗi `TypeError` vì không thể trừ số nguyên cho chuỗi.\n2) **Đặt tên biến trùng từ khóa (Keyword)**: Tuyệt đối không đặt tên biến là `pass`, `if`, `for`, `class` (ví dụ hãy dùng `mat_khau` thay vì `pass`) và luôn thụt đầu dòng đồng nhất để tránh `IndentationError`.',
          },
        ],
        embeddedWidget: {
          kind: 'cloze_fill',
          title: 'Hoàn thiện đoạn mã Python nhập tuổi và in định dạng f-string',
          template: 'nam_sinh = ___(1)___(input("Nhập năm sinh: "))\ntuoi = 2026 - nam_sinh\nprint("Táo", "Cam", ___(2)___=" - ")\nprint(___(3)___"Tuổi hiện tại: {tuoi}")',
          blanks: [
            { id: 'b1', answer: 'int', hint: 'Hàm ép chuỗi sang số nguyên' },
            { id: 'b2', answer: 'sep', hint: 'Tham số đổi dấu ngăn cách giữa các đối số của print()' },
            { id: 'b3', answer: 'f', hint: 'Tiền tố tạo chuỗi định dạng chèn trực tiếp biến vào {}' },
          ],
        },
      },
      {
        id: 'sec-py-b1-re-nhanh',
        heading: '2. Cấu trúc rẽ nhánh if – elif – else và Biểu thức điều kiện',
        body: 'Cấu trúc rẽ nhánh cho phép chương trình chọn nhánh lệnh thực thi dựa trên giá trị chân lí (`True` hoặc `False`) của điều kiện. Khi có từ $3$ trường hợp trở lên, ta dùng `elif` (viết tắt của *else if*) để tránh viết nhiều lệnh `if` lồng nhau rối mắt.\n\nPython cũng hỗ trợ viết điều kiện một dòng (biểu thức ba ngôi — Ternary): `ket_qua = "Đạt" if diem >= 5 else "Chưa đạt"`.',
        comparisonTable: {
          headers: ['Nhóm toán tử', 'Kí hiệu Python', 'Ý nghĩa và Ví dụ minh họa'],
          rows: [
            ['So sánh', '`==`, `!=`, `<`, `<=`, `>`, `>=`', '`n % 2 == 0` kiểm tra số chẵn; chú ý `==` là so sánh, `=` là phép gán'],
            ['Logic `and`', '`A and B`', 'Chỉ `True` khi **cả hai** điều kiện `A` và `B` cùng đúng (`toan >= 8 and van >= 8`)'],
            ['Logic `or`', '`A or B`', 'Đúng khi **ít nhất một** điều kiện đúng (`thang == 7 or thang == 8`)'],
            ['Logic `not`', '`not A`', 'Đảo ngược giá trị chân lí (`not True` cho `False`)'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Thứ tự kiểm tra trong chuỗi if – elif – else',
            content: 'Python kiểm tra lần lượt từ trên xuống dưới và **chỉ chạy đúng nhánh đầu tiên thỏa mãn**, sau đó bỏ qua toàn bộ các nhánh `elif`/`else` phía dưới. Vì vậy khi phân loại điểm, hãy kiểm tra từ ngưỡng cao nhất (`>= 8.0`) xuống thấp dần (`>= 6.5`, `>= 5.0`)!',
          },
        ],
      },
      {
        id: 'sec-py-b1-ung-dung',
        heading: '3. Toán tử chia lấy dư (%) và Ứng dụng điều kiện lồng nhau',
        body: 'Phép chia lấy dư `%` là công cụ cốt lõi trong lập trình Python để kiểm tra tính chia hết (`a % b == 0`), tách chữ số hàng đơn vị (`n % 10`) hay xác định năm nhuận (`(y % 400 == 0) or (y % 4 == 0 and y % 100 != 0)`). Ngoài ra ta có thể viết biểu thức so sánh nối tiếp rất gọn theo đúng ngôn ngữ toán học, ví dụ `6.5 <= dtb < 8.0`.',
        callouts: [
          {
            kind: 'tip',
            title: 'Phân biệt nhanh phép chia `/`, chia lấy nguyên `//` và chia lấy dư `%`',
            content: 'Với $17$ và $5$: `17 / 5 = 3.4` (luôn ra số thực `float`), `17 // 5 = 3` (thương nguyên), và `17 % 5 = 2` (số dư). Nhớ kiểm tra hệ thức $17 = 5 \\cdot 3 + 2$.',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi biểu thức Python với kết quả hoặc ý nghĩa đúng',
          pairs: [
            { left: '`17 // 5`', right: 'Kết quả bằng `3` (chia lấy phần nguyên)' },
            { left: '`17 % 5`', right: 'Kết quả bằng `2` (chia lấy phần dư)' },
            { left: '`print("A", "B", end="!")`', right: 'In `A B!` và không xuống dòng sau đó' },
            { left: '`x > 0 and x % 2 == 0`', right: 'Kiểm tra `x` là số nguyên dương chẵn' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-py-b1-1',
        level: 'co_ban',
        title: 'Chuyển đổi nhiệt độ từ độ C sang độ F và phân loại thời tiết',
        problem: 'Viết đoạn chương trình Python nhập nhiệt độ $C$ (số thực) từ bàn phím, đổi sang độ Fahrenheit theo công thức $F = \\frac{9}{5}C + 32$, in ra $1$ chữ số thập phân và thông báo `"Nóng"` nếu $C \\ge 35$, `"Mát mẻ"` nếu $20 \\le C < 35$, ngược lại `"Lạnh"`.',
        steps: [
          {
            title: 'Bước 1: Nhập và ép kiểu sang số thực `float`',
            hint: 'Nhiệt độ có thể là số thập phân như `36.5` nên dùng `float(input(...))`.',
            detail: '`c = float(input("Nhập độ C: "))` rồi tính `f = (c * 9 / 5) + 32`.',
          },
          {
            title: 'Bước 2: Xuất kết quả gọn đẹp bằng f-string',
            hint: 'Dùng định dạng `:.1f` bên trong ngoặc nhọn để làm tròn 1 chữ số thập phân.',
            detail: '`print(f"{c:.1f} độ C = {f:.1f} độ F")`. Ví dụ với $C = 25$, ta được $F = 77.0$.',
          },
          {
            title: 'Bước 3: Viết cấu trúc `if / elif / else` phân loại 3 mức',
            hint: 'Kiểm tra từ ngưỡng cao nhất $C \\ge 35$ trước.',
            detail: '`if c >= 35: print("Nóng")` $\\to$ `elif c >= 20: print("Mát mẻ")` $\\to$ `else: print("Lạnh")`.',
          },
        ],
        finalAnswer: 'Với `c = 25`, chương trình in `25.0 độ C = 77.0 độ F` và `Mát mẻ`.',
      },
      {
        id: 'ex-py-b1-2',
        level: 'van_dung',
        title: 'Xét điều kiện học bổng kết hợp toán tử logic `and` và `or`',
        problem: 'Một trường xét học bổng nếu học sinh có **cả điểm Toán và Văn đều từ $8{,}0$ trở lên**, **HOẶC** đạt **điểm $10$ môn Toán** (và Văn không dưới $6{,}5$). Hãy viết biểu thức điều kiện chuẩn và kiểm tra với `(toan = 10, van = 7.0)` và `(toan = 9.0, van = 7.5)`.',
        steps: [
          {
            title: 'Bước 1: Chuyển từng vế điều kiện thành biểu thức logic Python',
            hint: 'Dùng dấu ngoặc đơn `(...)` để gom rõ ràng các cụm `and` trước khi nối bằng `or`.',
            detail: 'Điều kiện 1: `(toan >= 8.0 and van >= 8.0)`. Điều kiện 2: `(toan == 10 and van >= 6.5)`.',
          },
          {
            title: 'Bước 2: Ghép hai điều kiện bằng toán tử `or`',
            hint: 'Chỉ cần thỏa mãn một trong hai nhánh là đạt học bổng.',
            detail: '`if (toan >= 8.0 and van >= 8.0) or (toan == 10 and van >= 6.5): print("Đạt học bổng")`.',
          },
          {
            title: 'Bước 3: Chạy tay kiểm tra hai bộ dữ liệu',
            hint: 'Đánh giá giá trị `True`/`False` của từng ngoặc đơn.',
            detail: '- Với `(10, 7.0)`: ngoặc 1 `False`, ngoặc 2 `True` $\\implies$ `False or True = True` (Đạt).\n- Với `(9.0, 7.5)`: ngoặc 1 `False`, ngoặc 2 `False` $\\implies$ `False` (Chưa đạt).',
          },
        ],
        finalAnswer: 'Học sinh `(10, 7.0)` Đạt học bổng; học sinh `(9.0, 7.5)` Chưa đạt.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-py-b1-1',
        kind: 'single_choice',
        question: 'Đoạn mã Python `a = input(); b = input(); print(a + b)` khi người dùng nhập lần lượt `12` và `8` sẽ in ra kết quả nào?',
        options: ['`20`', '`128`', '`12 8`', 'Báo lỗi cú pháp `SyntaxError`'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Muốn ra `20` bắt buộc phải ép kiểu `int(input())`.',
          'Chính xác! Vì `input()` trả về xâu ký tự `"12"` và `"8"`, toán tử `+` ghép hai xâu thành `"128"`.',
          'Sai: Phép `+` nối liền hai chuỗi không tự chèn dấu cách.',
          'Sai: Đoạn mã hoàn toàn hợp lệ về mặt cú pháp Python.',
        ],
      },
      {
        id: 'cp-py-b1-2',
        kind: 'true_false_4',
        question: 'Xét các quy tắc cơ bản của ngôn ngữ Python 3. Đánh giá 4 phát biểu sau:',
        statements: [
          {
            label: 'a',
            text: 'Python sử dụng khoảng trắng thụt đầu dòng (thường $4$ dấu cách) để phân chia khối lệnh trong `if`, `elif`, `else`.',
            isTrue: true,
            explanation: 'Đúng: Thụt lề sai sẽ sinh lỗi `IndentationError`.',
          },
          {
            label: 'b',
            text: 'Trong chuỗi `if – elif – else`, nếu có hai nhánh cùng đúng điều kiện thì Python sẽ thực thi cả hai nhánh đó.',
            isTrue: false,
            explanation: 'Sai: Python chỉ thực thi nhánh đầu tiên thỏa mãn từ trên xuống rồi thoát khỏi toàn bộ khối rẽ nhánh.',
          },
          {
            label: 'c',
            text: 'Lệnh `print("A", "B", sep="-")` in ra màn hình chuỗi `A-B`.',
            isTrue: true,
            explanation: 'Đúng: Tham số `sep="-"` thay dấu cách mặc định bằng dấu gạch ngang.',
          },
          {
            label: 'd',
            text: 'Phép so sánh bằng nhau trong điều kiện `if` sử dụng dấu `==` thay vì dấu `=`.',
            isTrue: true,
            explanation: 'Đúng: `=` là phép gán biến, còn `==` là toán tử so sánh bằng.',
          },
        ],
      },
      {
        id: 'cp-py-b1-3',
        kind: 'short_answer',
        question: 'Cho đoạn mã: `x = 19; print(x // 4 + x % 4)`. Giá trị số nguyên in ra màn hình là bao nhiêu?',
        acceptedAnswers: ['7'],
        explanation: 'Ta có `19 // 4 = 4` (thương nguyên) và `19 % 4 = 3` (số dư), nên tổng `4 + 3 = 7`.',
      },
      {
        id: 'cp-py-b1-4',
        kind: 'matching',
        question: 'Ghép mỗi thành phần Python với chức năng chuẩn xác của nó:',
        pairs: [
          { left: '`float(s)`', right: 'Ép xâu ký tự sang số thực để tính toán' },
          { left: '`f"{x:.2f}"`', right: 'Định dạng số thực `x` hiển thị đúng $2$ chữ số thập phân' },
          { left: '`end=""` trong `print()`', right: 'Giữ con trỏ trên cùng dòng thay vì xuống dòng mới' },
          { left: '`elif`', right: 'Kiểm tra thêm điều kiện nhánh phụ khi `if` phía trên sai' },
        ],
        explanation: 'Nắm chắc các hàm nhập xuất và từ khóa rẽ nhánh giúp viết mã Python sạch, ngắn và ít lỗi.',
      },
    ],
    flashcards: [
      { id: 'fc-py-b1-1', front: 'Kiểu dữ liệu mặc định mà hàm `input()` luôn trả về là gì?', back: 'Luôn là kiểu chuỗi **`str`** (xâu ký tự), kể cả khi người dùng gõ chữ số.', tag: 'Nhập xuất' },
      { id: 'fc-py-b1-2', front: 'Phân biệt vai trò của `sep` và `end` trong hàm `print()`?', back: '`sep` đặt ký tự chèn **giữa** các đối số (mặc định dấu cách); `end` đặt ký tự ở **cuối** câu lệnh in (mặc định `\\n`).', tag: 'Cú pháp' },
      { id: 'fc-py-b1-3', front: 'Lỗi `IndentationError` xảy ra khi nào trong Python?', back: 'Khi các dòng lệnh trong cùng một khối `if/elif/else` thụt đầu dòng không đồng nhất hoặc thiếu thụt lề sau dấu hai chấm `:`.', tag: 'Gỡ lỗi' },
      { id: 'fc-py-b1-4', front: 'Thứ tự ưu tiên của 3 toán tử logic `not`, `and`, `or`?', back: '`not` cao nhất $\\to$ `and` $\\to$ `or` thấp nhất (luôn nên dùng ngoặc đơn để rõ nghĩa).', tag: 'Logic' },
    ],
    keyTakeaways: [
      'Thụt đầu dòng (4 dấu cách) là quy tắc bắt buộc trong Python để xác định khối lệnh.',
      'Luôn ép kiểu `int()` hoặc `float()` cho dữ liệu đọc từ `input()` trước khi tính toán số học.',
      'Dùng `f-string`, `sep`, `end` để trình bày kết quả đầu ra linh hoạt và dễ đọc.',
      'Xây dựng chuỗi `if / elif / else` theo thứ tự ngưỡng hợp lí và dùng ngoặc đơn rõ ràng khi kết hợp `and`, `or`, `not`.',
    ],
    practiceExamTopic: 'Nhập xuất và Cấu trúc rẽ nhánh trong Python',
    relatedLabIds: [
      'tin-6-bieu-dien-nhi-phan-bit-byte-dung-luong',
      'tin-10-cong-logic-co-ban-and-or-not',
    ],
  },
  {
    id: 'cur-tinhoc-08-python-vong-lap-for-while',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 8,
    educationLevel: 'THCS',
    chapter: 'Lập trình Python cơ bản',
    chapterOrder: 1,
    lessonOrder: 2,
    title: 'Vòng lặp for, while và Lệnh điều hướng break – continue',
    subtitle: 'Tự động hóa thao tác lặp với hàm range(), chọn đúng giữa for và while, tránh vòng lặp vô hạn và điều khiển luồng bằng break/continue',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['Python', 'vòng lặp for', 'vòng lặp while', 'range', 'break continue', 'lớp 8'],
    warmup: {
      hookQuestion: 'Nếu cần in bảng cửu chương hoặc tính tổng tất cả các số chẵn từ $2$ đến $10\\,000$, bạn sẽ gõ $5\\,000$ dòng lệnh hay chỉ viết đúng $3$ dòng mã?',
      realWorldContext: 'Sức mạnh lớn nhất của máy tính là thực hiện hàng triệu thao tác lặp với tốc độ mili-giây mà không biết mệt. Làm chủ vòng lặp `for`, `while` cùng hai phím tắt luồng `break` và `continue` là chìa khóa biến mọi ý tưởng thuật toán thành chương trình thực sự.',
      quickTakeaway: 'Dùng **`for`** khi biết trước số lần lặp hoặc duyệt dãy phần tử (`range`, chuỗi, danh sách); dùng **`while`** khi lặp theo điều kiện chưa biết trước số bước; `break` thoát hẳn vòng lặp, `continue` bỏ qua phần còn lại của lượt hiện tại.',
    },
    sections: [
      {
        id: 'sec-py-b2-for-range',
        heading: '1. Vòng lặp for...in và Hàm range(start, stop, step)',
        body: 'Trong Python, vòng lặp `for` duyệt trực tiếp qua từng phần tử của một chuỗi, danh sách hoặc dãy số tạo bởi hàm `range()`:\n- `range(n)`: sinh dãy số nguyên từ $0$ đến $n - 1$ (gồm đúng $n$ số).\n- `range(a, b)`: sinh dãy từ $a$ đến $b - 1$ (**không bao gồm** cận trên $b$!).\n- `range(a, b, step)`: bước nhảy `step` (có thể âm để đếm ngược, ví dụ `range(10, 0, -2)` sinh `10, 8, 6, 4, 2`).',
        callouts: [
          {
            kind: 'formula',
            title: 'Số phần tử sinh bởi range(start, stop, step) với step > 0',
            content: 'Nếu $\\text{start} < \\text{stop}$ thì số lượt lặp là: $$N = \\left\\lceil \\frac{\\text{stop} - \\text{start}}{\\text{step}} \\right\\rceil$$ Ví dụ `range(1, 11)` có $11 - 1 = 10$ giá trị từ $1$ đến $10$; `range(2, 11, 2)` gồm $5$ số chẵn `2, 4, 6, 8, 10`.',
            copyableFormula: 'N = \\lceil (\\text{stop} - \\text{start}) / \\text{step} \\rceil',
          },
          {
            kind: 'trap',
            title: 'Bẫy quên cận trên `stop` không được lấy trong `range()`',
            content: 'Muốn in bảng cửu chương từ $1$ đến $10$, viết `range(1, 10)` sẽ bị thiếu đúng số $10$! Phải viết **`range(1, 11)`** vì Python luôn dừng ngay trước giá trị `stop`.',
          },
        ],
        embeddedWidget: {
          kind: 'cloze_fill',
          title: 'Điền tham số vòng lặp để in tổng các số chẵn từ 2 đến 20',
          template: 'tong = 0\nfor i in range(2, ___(1)___, ___(2)___):\n    tong ___(3)___ i\nprint(tong)',
          blanks: [
            { id: 'b1', answer: '21', hint: 'Cận trên để bao gồm cả số 20' },
            { id: 'b2', answer: '2', hint: 'Bước nhảy giữa hai số chẵn liên tiếp' },
            { id: 'b3', answer: '+=', hint: 'Toán tử cộng dồn vào biến tong' },
          ],
        },
      },
      {
        id: 'sec-py-b2-while',
        heading: '2. Vòng lặp while và Phòng tránh vòng lặp vô hạn (Infinite Loop)',
        body: 'Vòng lặp `while dieu_kien:` tiếp tục chạy khối lệnh bên trong chừng nào `dieu_kien` còn là `True`. Cấu trúc này lí tưởng khi không biết trước số lần lặp (như yêu cầu người dùng nhập lại mật khẩu cho đến khi đúng, hoặc chia liên tiếp một số nguyên $n$ cho $10$ để đếm số chữ số).',
        comparisonTable: {
          headers: ['Tiêu chí', 'Vòng lặp `for`', 'Vòng lặp `while`'],
          rows: [
            ['Khi nào nên dùng?', 'Biết trước số lần lặp hoặc duyệt chuỗi/danh sách', 'Lặp cho đến khi thỏa mãn một điều kiện động'],
            ['Biến đếm / cập nhật', 'Tự động tăng/dịch chuyển qua từng phần tử', 'Lập trình viên phải tự cập nhật biến điều kiện'],
            ['Nguy cơ lặp vô hạn', 'Rất hiếm (trên tập hữu hạn)', 'Cao nếu quên cập nhật biến làm điều kiện luôn `True`'],
            ['Phong cách Pythonic', '`for item in ds:` (tránh `range(len(ds))` khi không cần chỉ số)', '`while True:` kết hợp `if ...: break` khi kiểm tra cuối vòng'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Quy tắc 3 phần của một vòng lặp `while` an toàn',
            content: 'Mọi vòng `while` chuẩn đều có đủ 3 phần: (1) **Khởi tạo** biến điều kiện trước vòng lặp (`i = 2`), (2) **Điều kiện dừng** rõ ràng (`while i <= n:`), và (3) **Bước cập nhật** tiến dần tới điểm dừng (`i += 2`). Thiếu bước (3), chương trình sẽ treo mãi mãi!',
          },
        ],
      },
      {
        id: 'sec-py-b2-break-continue',
        heading: '3. Điều hướng luồng lặp bằng break và continue',
        body: 'Hai từ khóa `break` và `continue` cho phép can thiệp linh hoạt vào giữa vòng lặp:\n- **`break`**: thoát ngay lập tức khỏi vòng lặp gần nhất bao quanh nó, bỏ qua toàn bộ các lượt lặp còn lại (rất hữu ích khi tìm thấy phần tử đầu tiên thỏa mãn điều kiện).\n- **`continue`**: bỏ qua các dòng lệnh còn lại **trong lượt hiện tại** và nhảy ngay sang lượt lặp kế tiếp (rất hữu ích để lọc bỏ các giá trị không hợp lệ như số chia hết cho $3$).',
        callouts: [
          {
            kind: 'tip',
            title: 'Cẩn thận vị trí cập nhật biến khi dùng `continue` trong `while`',
            content: 'Trong vòng lặp `while`, nếu lệnh `continue` nằm **trước** dòng `i += 1`, biến `i` sẽ không bao giờ tăng lên và gây lặp vô hạn! Hãy luôn cập nhật `i += 1` trước khi gọi `continue`.',
          },
        ],
        embeddedWidget: {
          kind: 'algo_tracer',
          title: 'Quan sát hai vòng lặp lồng nhau hoạt động trong Sắp xếp nổi bọt',
          algorithm: 'bubble_sort',
          initialData: [18, 7, 25, 12, 4],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-py-b2-1',
        level: 'co_ban',
        title: 'Tính tổng các số chẵn từ $2$ đến $n$ bằng vòng lặp `while`',
        problem: 'Cho $n = 10$. Dùng vòng lặp `while` tính tổng $S = 2 + 4 + 6 + 8 + 10$ và mô phỏng bảng theo dõi giá trị biến qua từng lượt.',
        steps: [
          {
            title: 'Bước 1: Khởi tạo biến tích lũy và biến chạy',
            hint: 'Bắt đầu với `tong = 0` và `i = 2`.',
            detail: 'Viết `n = 10; tong = 0; i = 2`.',
          },
          {
            title: 'Bước 2: Viết vòng lặp `while i <= n:` cộng dồn và tăng bước $2$',
            hint: 'Mỗi lượt cộng `i` vào `tong` rồi tăng `i += 2`.',
            detail: 'Lượt 1: `i=2`, `tong=2`; Lượt 2: `i=4`, `tong=6`; Lượt 3: `i=6`, `tong=12`; Lượt 4: `i=8`, `tong=20`; Lượt 5: `i=10`, `tong=30`; sau đó `i=12 > 10` nên vòng lặp dừng.',
          },
          {
            title: 'Bước 3: Đối chiếu bằng công thức cấp số cộng',
            hint: 'Tổng $5$ số chẵn đầu: $2 + 4 + 6 + 8 + 10 = \\frac{(2 + 10) \\cdot 5}{2}$.',
            detail: '$\\frac{12 \\cdot 5}{2} = 30$, khớp tuyệt đối với đầu ra `print(tong)`.',
          },
        ],
        finalAnswer: 'Tổng các số chẵn từ $2$ đến $10$ là `30`.',
      },
      {
        id: 'ex-py-b2-2',
        level: 'van_dung',
        title: 'Phân biệt đầu ra của `break` và `continue` khi duyệt danh sách',
        problem: 'Cho danh sách `nums = [10, 20, -5, 30, 40]`. Xác định chính xác những số được in ra trong hai đoạn mã:\n(a) Nếu `x < 0: break`, sau đó `print(x)`.\n(b) Nếu `x < 0: continue`, sau đó `print(x)`.',
        steps: [
          {
            title: 'Bước 1: Chạy tay đoạn mã (a) dùng `break`',
            hint: 'Khi gặp phần tử âm đầu tiên (`-5`), vòng lặp chấm dứt hoàn toàn.',
            detail: 'Với `10`: in `10`. Với `20`: in `20`. Với `-5`: thỏa `x < 0` $\\to$ gặp `break`, thoát ngay vòng lặp. Hai số `30, 40` không bao giờ được xét.',
          },
          {
            title: 'Bước 2: Chạy tay đoạn mã (b) dùng `continue`',
            hint: 'Chỉ bỏ qua lệnh `print(x)` ở lượt `x = -5`, các lượt sau vẫn chạy bình thường.',
            detail: 'In `10`, in `20`, bỏ qua `-5`, tiếp tục in `30`, in `40`.',
          },
          {
            title: 'Bước 3: Rút ra quy tắc chọn lệnh',
            hint: 'Dừng hẳn = `break`; lọc bỏ phần tử xấu nhưng đi tiếp = `continue`.',
            detail: 'Đoạn (a) in `10, 20`; đoạn (b) in `10, 20, 30, 40`.',
          },
        ],
        finalAnswer: '(a) In `10` và `20`; (b) In `10`, `20`, `30` và `40`.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-py-b2-1',
        kind: 'single_choice',
        question: 'Vòng lặp `for i in range(1, 10, 3): print(i, end=" ")` in ra dãy số nào trên màn hình?',
        options: ['`1 4 7 10`', '`1 3 6 9`', '`1 4 7`', '`0 3 6 9`'],
        answerIndex: 2,
        optionExplanations: [
          'Sai: Giá trị `10` trùng cận trên `stop = 10` nên không được lấy.',
          'Sai: Từ `1` nhảy bước `3` phải tới `4` chứ không phải `3`.',
          'Chính xác! Bắt đầu từ `1`, cộng bước `3` thu được `1`, `4`, `7`; số kế tiếp `10` không nhỏ hơn `10` nên dừng.',
          'Sai: Tham số `start = 1` nên không bắt đầu từ `0`.',
        ],
      },
      {
        id: 'cp-py-b2-2',
        kind: 'true_false_4',
        question: 'Đánh giá tính đúng/sai của 4 nhận định về vòng lặp trong Python:',
        statements: [
          {
            label: 'a',
            text: 'Vòng lặp `for i in range(5):` thực hiện đúng $5$ lượt lặp với `i` nhận các giá trị $0, 1, 2, 3, 4$.',
            isTrue: true,
            explanation: 'Đúng: `range(5)` bắt đầu từ $0$ và dừng trước $5$.',
          },
          {
            label: 'b',
            text: 'Lệnh `continue` sẽ chấm dứt ngay lập tức toàn bộ vòng lặp và thoát ra ngoài.',
            isTrue: false,
            explanation: 'Sai: Đó là tác dụng của `break`; `continue` chỉ bỏ qua phần còn lại của lượt lặp hiện tại và sang lượt kế tiếp.',
          },
          {
            label: 'c',
            text: 'Vòng lặp `for ch in "PYTHON":` duyệt lần lượt qua từng ký tự của xâu mà không cần dùng chỉ số.',
            isTrue: true,
            explanation: 'Đúng: Xâu ký tự trong Python là đối tượng khả duyệt (iterable).',
          },
          {
            label: 'd',
            text: 'Nếu điều kiện của vòng lặp `while` luôn giữ giá trị `True` và không có `break`, chương trình sẽ rơi vào vòng lặp vô hạn.',
            isTrue: true,
            explanation: 'Đúng: Luôn cần bước cập nhật biến hoặc điều kiện thoát `break` hợp lệ.',
          },
        ],
      },
      {
        id: 'cp-py-b2-3',
        kind: 'short_answer',
        question: 'Đoạn mã sau tính tổng các số từ $1$ đến $10$ KHÔNG chia hết cho $3$: `s = 0; for i in range(1, 11): if i % 3 == 0: continue; s += i`. Giá trị cuối cùng của `s` là bao nhiêu?',
        acceptedAnswers: ['37'],
        explanation: 'Tổng từ $1$ đến $10$ là $\\frac{10 \\cdot 11}{2} = 55$. Các số chia hết cho $3$ bị bỏ qua là $3, 6, 9$ (tổng $18$). Vậy $s = 55 - 18 = 37$.',
      },
      {
        id: 'cp-py-b2-4',
        kind: 'matching',
        question: 'Ghép mỗi cấu trúc lặp Python với tình huống sử dụng tối ưu nhất:',
        pairs: [
          { left: '`for i in range(1, 11):`', right: 'In bảng cửu chương với số lần lặp biết trước' },
          { left: '`while n > 0:`', right: 'Tách từng chữ số của số nguyên dương $n$ bất kì' },
          { left: '`break`', right: 'Dừng tìm kiếm ngay khi gặp phần tử đầu tiên khớp yêu cầu' },
          { left: '`continue`', right: 'Bỏ qua các bản ghi lỗi và tiếp tục xử lí phần tử kế tiếp' },
        ],
        explanation: 'Chọn đúng loại vòng lặp và lệnh điều hướng giúp mã ngắn gọn, dễ đọc và tối ưu số phép toán.',
      },
    ],
    flashcards: [
      { id: 'fc-py-b2-1', front: '`range(a, b, step)` lấy giá trị từ đâu đến đâu?', back: 'Từ `a` đến sát `b` (nhỏ hơn `b` nếu `step > 0`, lớn hơn `b` nếu `step < 0`), không bao giờ lấy chính `b`.', tag: 'range()' },
      { id: 'fc-py-b2-2', front: 'Sự khác biệt cốt lõi giữa `break` và `continue`?', back: '`break` thoát hẳn khỏi vòng lặp; `continue` chỉ nhảy qua lượt hiện tại để chạy lượt tiếp theo.', tag: 'Điều hướng' },
      { id: 'fc-py-b2-3', front: 'Cách viết vòng `for` duyệt danh sách `ds` theo chuẩn Pythonic?', back: 'Viết trực tiếp `for item in ds:` thay vì `for i in range(len(ds)):` khi không cần thao tác chỉ số `i`.', tag: 'Pythonic' },
      { id: 'fc-py-b2-4', front: 'Làm sao để đếm ngược từ $5$ về $1$ bằng `range()`?', back: 'Dùng bước nhảy âm: `range(5, 0, -1)` sinh ra `5, 4, 3, 2, 1`.', tag: 'Mẹo nhanh' },
    ],
    keyTakeaways: [
      'Hàm `range(start, stop, step)` luôn loại trừ cận `stop`; dùng `step < 0` để đếm ngược.',
      'Vòng lặp `for` thích hợp khi biết số bước hoặc duyệt tập hợp; `while` thích hợp cho điều kiện dừng động.',
      'Luôn đảm bảo biến điều kiện trong `while` được cập nhật tiến tới điểm dừng để tránh lặp vô hạn.',
      'Sử dụng `break` để dừng sớm và `continue` để lọc bỏ lượt không mong muốn một cách rõ ràng.',
    ],
    practiceExamTopic: 'Vòng lặp for, while và điều khiển luồng trong Python',
    relatedLabIds: [
      'tin-7-tim-kiem-tuyen-tinh-nhi-phan',
      'tin-7-sap-xep-noi-bot-chon-chen',
    ],
  },
  {
    id: 'cur-tinhoc-09-python-danh-sach-list',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Cấu trúc dữ liệu cơ bản trong Python',
    chapterOrder: 1,
    lessonOrder: 1,
    title: 'Danh sách (List): Chỉ số, Cắt lát, Thao tác và List Comprehension',
    subtitle: 'Lưu trữ và xử lí linh hoạt dãy dữ liệu với chỉ số âm, slicing, các phương thức append/pop/sort và cú pháp List Comprehension một dòng',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['Python', 'List', 'danh sách', 'slicing', 'List Comprehension', 'lớp 9'],
    warmup: {
      hookQuestion: 'Một lớp học có $45$ học sinh — thay vì khai báo $45$ biến rời rạc `diem1, diem2, ..., diem45`, làm sao lưu cả lớp trong một biến duy nhất rồi tìm điểm cao nhất chỉ với 1 dòng lệnh?',
      realWorldContext: 'Cấu trúc **Danh sách (`list`)** của Python gói toàn bộ dãy dữ liệu vào cặp ngoặc vuông `[...]` và đi kèm bộ công cụ sẵn có như `max()`, `min()`, `sum()`, `sort()`, `append()`. Đây là cấu trúc dữ liệu nền tảng xuất hiện trong hầu hết mọi bài toán lập trình từ quản lí điểm số đến thuật toán tìm kiếm – sắp xếp.',
      quickTakeaway: 'Python `list` có thứ tự, **thay đổi được nội dung (mutable)**, đánh chỉ số từ `0` (hoặc âm từ `-1` ở cuối), hỗ trợ cắt lát `a[start:end]` và tạo nhanh bằng **List Comprehension**.',
    },
    sections: [
      {
        id: 'sec-py-b3-khoi-tao-index',
        heading: '1. Khởi tạo Danh sách, Chỉ số dương – âm và Cắt lát (Slicing)',
        body: 'Một `list` trong Python được khai báo trong cặp ngoặc vuông `[]`, có thể rỗng (`[]`), chứa số (`[1, 2, 3]`) hoặc thậm chí chứa nhiều kiểu dữ liệu khác nhau (`["Python", 10, True, 3.14]`).\n\n- **Chỉ số (Index)**: Phần tử đầu tiên có chỉ số `0`, phần tử cuối cùng của danh sách dài $n$ là `n - 1` hoặc viết cực gọn bằng chỉ số âm **`-1`** (`-2` là áp chót).\n- **Cắt lát (Slicing)**: `a[start:end]` trích xuất một danh sách con mới từ chỉ số `start` đến **`end - 1`** (không gồm `end`). Bỏ trống `start` hiểu là từ đầu (`0`), bỏ trống `end` hiểu là đến hết danh sách.',
        callouts: [
          {
            kind: 'formula',
            title: 'Quy đổi giữa chỉ số âm và chỉ số dương của danh sách dài $n$',
            content: 'Với $1 \\le k \\le n$, phần tử `a[-k]` chính là phần tử `a[n - k]`. Độ dài danh sách con `a[start:end]` (khi $0 \\le \\text{start} \\le \\text{end} \\le n$) bằng đúng $\\text{end} - \\text{start}$.',
            copyableFormula: 'a[-k] \\equiv a[n - k], \\quad \\text{len}(a[\\text{start}:\\text{end}]) = \\text{end} - \\text{start}',
          },
          {
            kind: 'trap',
            title: 'Bẫy vượt biên `IndexError` khi truy cập chỉ số `a[len(a)]`',
            content: 'Danh sách gồm $5$ phần tử chỉ có chỉ số dương từ `0` đến `4`! Viết `a[5]` sẽ gây lỗi `IndexError: list index out of range`. Để lấy phần tử cuối an toàn, luôn dùng `a[-1]` hoặc `a[len(a) - 1]`.',
          },
        ],
        embeddedLabId: 'tin-7-tim-kiem-tuyen-tinh-nhi-phan',
      },
      {
        id: 'sec-py-b3-phuong-thuc',
        heading: '2. Các hàm và phương thức thao tác List thông dụng',
        body: 'Vì `list` có tính khả biến (mutable), bạn có thể thêm, sửa, xóa và sắp xếp phần tử trực tiếp ngay trên danh sách đó mà không cần tạo biến mới.',
        comparisonTable: {
          headers: ['Thao tác / Phương thức', 'Tác dụng chính', 'Ví dụ với `a = [3, 1, 2]`'],
          rows: [
            ['`a.append(x)`', 'Thêm phần tử `x` vào **cuối** danh sách ($O(1)$)', '`a.append(4)` $\\to$ `[3, 1, 2, 4]`'],
            ['`a.insert(i, x)`', 'Chèn `x` vào đúng vị trí chỉ số `i`', '`a.insert(0, 9)` $\\to$ `[9, 3, 1, 2]`'],
            ['`a.pop()` / `del a[i]`', 'Xóa và trả về phần tử cuối / xóa phần tử tại vị trí `i`', '`a.pop()` trả `2`, còn `[3, 1]`'],
            ['`a.sort()` / `sorted(a)`', '`sort()` sắp xếp trực tiếp tại chỗ; `sorted()` trả bản sao mới', '`a.sort()` $\\to$ `[1, 2, 3]`'],
            ['`len(a), max(a), min(a), sum(a)`', 'Đếm số phần tử, tìm cực đại, cực tiểu, tính tổng', '`len(a) == 3`, `sum(a) == 6`'],
          ],
        },
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy gán `b = a.sort()` và nhận kết quả `None`!',
            content: 'Phương thức `a.sort()` và `a.append(x)` thay đổi trực tiếp trên `a` và trả về **`None`**. Nếu muốn giữ nguyên `a` và tạo một danh sách mới đã sắp xếp, hãy dùng `b = sorted(a)`.',
          },
        ],
      },
      {
        id: 'sec-py-b3-comprehension',
        heading: '3. Tạo danh sách siêu gọn với List Comprehension',
        body: '**List Comprehension** cho phép kết hợp vòng lặp `for` (và tùy chọn điều kiện `if`) vào trong một cặp ngoặc vuông duy nhất để sinh danh sách mới nhanh hơn và dễ đọc hơn nhiều so với vòng lặp thông thường:\n`[bieu_thuc for x in day_du_lieu if dieu_kien]`.\n\nVí dụ: `[x**2 for x in range(5)]` sinh ngay `[0, 1, 4, 9, 16]`; `[x for x in nums if x % 2 == 0]` lọc toàn bộ số chẵn chỉ trong một dòng!',
        callouts: [
          {
            kind: 'tip',
            title: 'Mẹo sao chép độc lập danh sách 1 chiều bằng Slicing `b = a[:]`',
            content: 'Nếu viết `b = a`, cả hai biến cùng trỏ tới **một vùng nhớ duy nhất** (sửa `b` làm đổi cả `a`). Muốn nhân bản độc lập danh sách 1 chiều, hãy viết `b = a[:]` hoặc `b = a.copy()`.',
          },
        ],
        embeddedWidget: {
          kind: 'algo_tracer',
          title: 'Thực hành theo dõi Tìm kiếm nhị phân trên List đã sắp xếp',
          algorithm: 'binary_search',
          initialData: [5, 11, 15, 23, 42, 68, 89],
          target: 42,
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-py-b3-1',
        level: 'co_ban',
        title: 'Thống kê điểm kiểm tra bằng các hàm dựng sẵn của List',
        problem: 'Cho danh sách điểm `scores = [7.5, 9.0, 6.0, 8.5, 9.0]`. Hãy thêm điểm mới `10.0` vào cuối danh sách, tính điểm trung bình, tìm điểm cao nhất và sắp xếp danh sách tăng dần.',
        steps: [
          {
            title: 'Bước 1: Thêm phần tử mới bằng `.append()`',
            hint: 'Phương thức `append(10.0)` chèn vào cuối danh sách.',
            detail: '`scores.append(10.0)` $\\implies$ `scores = [7.5, 9.0, 6.0, 8.5, 9.0, 10.0]` (độ dài $n = 6$).',
          },
          {
            title: 'Bước 2: Tính tổng, trung bình và điểm lớn nhất',
            hint: 'Dùng `sum(scores) / len(scores)` và `max(scores)`.',
            detail: 'Tổng $7{,}5 + 9{,}0 + 6{,}0 + 8{,}5 + 9{,}0 + 10{,}0 = 50{,}0$. Trung bình $= \\frac{50{,}0}{6} \\approx 8{,}33$. Điểm cao nhất: `max(scores) = 10.0`.',
          },
          {
            title: 'Bước 3: Sắp xếp tăng dần bằng `.sort()`',
            hint: '`scores.sort()` sắp xếp trực tiếp theo thứ tự không giảm.',
            detail: 'Kết quả: `[6.0, 7.5, 8.5, 9.0, 9.0, 10.0]`.',
          },
        ],
        finalAnswer: 'Độ dài $6$, trung bình $\\approx 8{,}33$, cực đại $10{,}0$, danh sách tăng dần `[6.0, 7.5, 8.5, 9.0, 9.0, 10.0]`.',
      },
      {
        id: 'ex-py-b3-2',
        level: 'van_dung',
        title: 'Lọc và biến đổi dữ liệu bằng Slicing và List Comprehension',
        problem: 'Cho `nums = [12, 5, 8, 19, 4, 21, 6]`. Hãy:\n(a) Trích ra đoạn `nums[1:5]` và phần tử `nums[-2]`.\n(b) Dùng List Comprehension tạo danh sách bình phương các số chẵn trong `nums`.',
        steps: [
          {
            title: 'Bước 1: Xác định kết quả Slicing và chỉ số âm ở câu (a)',
            hint: '`nums[1:5]` lấy chỉ số $1, 2, 3, 4$; `nums[-2]` là phần tử áp chót.',
            detail: '`nums[1:5]` $= [5, 8, 19, 4]$ (gồm $5 - 1 = 4$ phần tử). Phần tử cuối là `6` (`-1`), nên `nums[-2]` $= 21$.',
          },
          {
            title: 'Bước 2: Viết biểu thức List Comprehension có điều kiện lọc ở câu (b)',
            hint: 'Cú pháp `[x**2 for x in nums if x % 2 == 0]`.',
            detail: 'Các số chẵn theo thứ tự trong `nums` là `12, 8, 4, 6`. Bình phương từng phần tử thu được `[144, 64, 16, 36]`.',
          },
          {
            title: 'Bước 3: Kiểm tra lại kích thước và tính nguyên vẹn của `nums`',
            hint: 'Cả slicing lẫn List Comprehension đều tạo danh sách mới, không làm thay đổi `nums`.',
            detail: '`nums` vẫn giữ nguyên $7$ phần tử ban đầu; danh sách mới dài $4$.',
          },
        ],
        finalAnswer: '(a) `nums[1:5] = [5, 8, 19, 4]`, `nums[-2] = 21`; (b) `[144, 64, 16, 36]`.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-py-b3-1',
        kind: 'single_choice',
        question: 'Cho danh sách `a = [10, 20, 30, 40, 50, 60]`. Biểu thức `a[1:4]` trả về danh sách nào?',
        options: ['`[10, 20, 30, 40]`', '`[20, 30, 40, 50]`', '`[10, 20, 30]`', '`[20, 30, 40]`'],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Chỉ số `0` (`10`) không nằm trong đoạn bắt đầu từ `1`.',
          'Sai: Chỉ số `4` (`50`) là cận trên nên không được bao gồm.',
          'Sai: Đoạn này tương ứng `a[0:3]`.',
          'Chính xác! `a[1:4]` lấy đúng các chỉ số `1, 2, 3`, tức là `[20, 30, 40]`.',
        ],
      },
      {
        id: 'cp-py-b3-2',
        kind: 'true_false_4',
        question: 'Cho danh sách `langs = ["HTML", "CSS", "Python"]`. Xét tính đúng/sai của 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Giá trị của `langs[-1]` là `"Python"`.',
            isTrue: true,
            explanation: 'Đúng: Chỉ số `-1` luôn trỏ tới phần tử cuối cùng của danh sách.',
          },
          {
            label: 'b',
            text: 'Sau khi gọi `langs.append("JS")`, độ dài `len(langs)` bằng $4$.',
            isTrue: true,
            explanation: 'Đúng: `append` thêm `"JS"` vào cuối nên danh sách tăng từ $3$ lên $4$ phần tử.',
          },
          {
            label: 'c',
            text: 'Câu lệnh `x = langs.sort()` sẽ gán cho biến `x` một danh sách mới đã sắp xếp theo thứ tự A–Z.',
            isTrue: false,
            explanation: 'Sai: `langs.sort()` sắp xếp tại chỗ và trả về `None`; muốn nhận danh sách mới phải dùng `sorted(langs)`.',
          },
          {
            label: 'd',
            text: 'Biểu thức `[i * 2 for i in range(4)]` tạo ra danh sách `[0, 2, 4, 6]`.',
            isTrue: true,
            explanation: 'Đúng: Với `i = 0, 1, 2, 3`, nhân đôi lần lượt thu được `0, 2, 4, 6`.',
          },
        ],
      },
      {
        id: 'cp-py-b3-3',
        kind: 'short_answer',
        question: 'Cho `data = [5, 2, 9, 1, 7]`. Thực hiện `data.append(8); data.pop(1)`. Giá trị `sum(data)` sau hai lệnh đó bằng bao nhiêu?',
        acceptedAnswers: ['30'],
        explanation: 'Sau `append(8)`: `[5, 2, 9, 1, 7, 8]`. Lệnh `pop(1)` xóa phần tử tại chỉ số `1` (là số `2`), còn `[5, 9, 1, 7, 8]` có tổng $5 + 9 + 1 + 7 + 8 = 30$.',
      },
      {
        id: 'cp-py-b3-4',
        kind: 'matching',
        question: 'Ghép mỗi thao tác List với kết quả hoạt động chính xác:',
        pairs: [
          { left: '`a.append(x)`', right: 'Thêm `x` vào vị trí cuối cùng của `a`' },
          { left: '`a.pop()`', right: 'Xóa và trả về phần tử cuối cùng của `a`' },
          { left: '`sorted(a)`', right: 'Trả về bản sao mới đã sắp xếp, giữ nguyên `a`' },
          { left: '`[x**2 for x in range(4)]`', right: 'Sinh danh sách `[0, 1, 4, 9]` trong $1$ dòng' },
        ],
        explanation: 'Hiểu đúng sự khác biệt giữa thao tác tại chỗ (in-place) và thao tác trả bản sao giúp tránh lỗi ẩn trong bài thi lập trình.',
      },
    ],
    flashcards: [
      { id: 'fc-py-b3-1', front: 'Khác biệt giữa `a.sort()` và `sorted(a)` trong Python?', back: '`a.sort()` sắp xếp trực tiếp trên `a` và trả `None`; `sorted(a)` trả về danh sách mới đã sắp xếp mà không sửa `a`.', tag: 'Bẫy thi' },
      { id: 'fc-py-b3-2', front: 'Cách truy cập nhanh phần tử cuối và áp chót của danh sách `a`?', back: '`a[-1]` là phần tử cuối cùng, `a[-2]` là phần tử kế cuối.', tag: 'Chỉ số' },
      { id: 'fc-py-b3-3', front: 'Cú pháp List Comprehension lọc số lẻ từ danh sách `a`?', back: '`[x for x in a if x % 2 != 0]`.', tag: 'Comprehension' },
      { id: 'fc-py-b3-4', front: 'Vì sao viết `b = a` không phải là sao chép độc lập danh sách?', back: 'Vì `b` và `a` cùng trỏ tới một đối tượng List trong bộ nhớ; cần dùng `b = a.copy()` hoặc `b = a[:]`.', tag: 'Bộ nhớ' },
    ],
    keyTakeaways: [
      'List là cấu trúc dữ liệu khả biến có thứ tự, đánh chỉ số dương từ `0` và chỉ số âm từ `-1`.',
      'Cắt lát `a[start:end]` trích danh sách con dài `end - start` và không làm thay đổi danh sách gốc.',
      'Phân biệt rõ phương thức sửa tại chỗ trả `None` (`append`, `sort`) với hàm trả bản sao mới (`sorted`).',
      'List Comprehension giúp tạo và lọc danh sách cực gọn, rõ nghĩa và chuẩn phong cách Python.',
    ],
    practiceExamTopic: 'Danh sách (List) và Slicing trong Python',
    relatedLabIds: [
      'tin-7-tim-kiem-tuyen-tinh-nhi-phan',
      'tin-7-sap-xep-noi-bot-chon-chen',
      'tin-11-ngan-xep-hang-doi-stack-queue',
    ],
  },
  {
    id: 'cur-tinhoc-09-python-xau-ky-tu-string',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 9,
    educationLevel: 'THCS',
    chapter: 'Cấu trúc dữ liệu cơ bản trong Python',
    chapterOrder: 1,
    lessonOrder: 2,
    title: 'Xâu ký tự (String): Indexing, Slicing, Định dạng và Các phương thức xử lí',
    subtitle: 'Hiểu tính bất biến (Immutable), Unicode, kỹ thuật đảo ngược xâu s[::-1] và làm chủ bộ phương thức split/join/strip/replace',
    level: 'co_ban',
    estimatedMinutes: 19,
    tags: ['Python', 'String', 'xâu ký tự', 'slicing', 'immutable', 'split join', 'lớp 9'],
    warmup: {
      hookQuestion: 'Làm sao kiểm tra một từ như `"madam"` hay `"radar"` có phải là xâu đối xứng (đọc xuôi ngược như nhau) chỉ bằng **một phép so sánh dài chưa tới 15 ký tự** trong Python?',
      realWorldContext: 'Chỉ cần viết **`s == s[::-1]`**! Xâu ký tự (`str`) là xương sống của xử lí văn bản, làm sạch dữ liệu, chuẩn hóa họ tên và xử lí ngôn ngữ tự nhiên trong AI. Nắm vững kỹ thuật cắt lát và bộ phương thức xâu giúp bạn giải quyết bài toán chuỗi cực nhanh và tinh gọn.',
      quickTakeaway: 'Xâu ký tự trong Python hỗ trợ Unicode và mang tính **bất biến (Immutable)**; cú pháp cắt lát `s[start:end:step]` cùng bộ phương thức `.strip()`, `.split()`, `.join()`, `.replace()` xử lí hầu hết mọi bài toán văn bản.',
    },
    sections: [
      {
        id: 'sec-py-b4-dac-diem',
        heading: '1. Khai báo Xâu, Tính bất biến (Immutable), Unicode và Escape Characters',
        body: 'Trong Python, xâu ký tự đặt trong cặp nháy đơn `\'...\'` hoặc nháy kép `"..."` (tương đương nhau); dùng nháy ba `"""..."""` cho văn bản nhiều dòng và tiền tố **`r"..."` (Raw String)** khi viết đường dẫn tệp như `r"C:\\Users\\Data"` để Python không diễn giải ký tự thoát.\n\n- **Tính bất biến (Immutable)**: Sau khi tạo, bạn **KHÔNG thể sửa trực tiếp một ký tự bên trong xâu** bằng phép gán `s[0] = "A"` (sẽ báo lỗi `TypeError`). Muốn sửa, phải tạo xâu mới (ví dụ `s = "A" + s[1:]`).\n- **Hỗ trợ Unicode mặc định**: Python 3 xử lí mượt mà tiếng Việt có dấu và ký tự quốc tế.\n- **Ký tự thoát (Escape)**: `\\n` (xuống dòng), `\\t` (tab), `\\\\` (dấu gạch chéo ngược).',
        callouts: [
          {
            kind: 'trap',
            title: 'Bẫy gán trực tiếp `s[i] = ...` như trên List',
            content: 'Khác với `list` (khả biến), `str` là **bất biến**. Mọi phương thức như `s.upper()` hay `s.replace("a", "b")` đều **trả về một xâu mới** chứ KHÔNG làm thay đổi `s` ban đầu nếu bạn không gán ngược lại (`s = s.upper()`)!',
          },
          {
            kind: 'intuition',
            title: 'Hình dung Indexing dương và âm của `"PYTHON"`',
            content: 'Xâu `"PYTHON"` dài $6$: chỉ số dương từ trái sang phải là `0 (P), 1 (Y), 2 (T), 3 (H), 4 (O), 5 (N)`; chỉ số âm từ phải sang trái là `-6 (P), -5 (Y), -4 (T), -3 (H), -2 (O), -1 (N)`.',
          },
        ],
      },
      {
        id: 'sec-py-b4-slicing',
        heading: '2. Cắt xâu tổng quát s[start : end : step] và Mẹo đảo xâu',
        body: 'Cú pháp cắt xâu $3$ tham số `s[start : end : step]` trích ra xâu con từ vị trí `start` đến sát `end` với bước nhảy `step`:\n- `s[:3]`: lấy $3$ ký tự đầu tiên.\n- `s[-3:]`: lấy $3$ ký tự cuối cùng.\n- `s[::2]`: lấy các ký tự ở vị trí chẵn `0, 2, 4, ...`.\n- `s[::-1]`: bước nhảy `-1` duyệt ngược từ cuối về đầu, **đảo ngược toàn bộ xâu** trong một tích tắc!',
        callouts: [
          {
            kind: 'formula',
            title: 'Kiểm tra xâu đối xứng (Palindrome) không phân biệt hoa – thường',
            content: '```python\nclean = s.strip().lower()\nis_palindrome = (clean == clean[::-1])\n```',
          },
        ],
        embeddedWidget: {
          kind: 'cloze_fill',
          title: 'Hoàn thiện mã cắt lát và chuẩn hóa mật khẩu / họ tên',
          template: 'text = "Python"\ndao_nguoc = text[___(1)___]\ndo_dai = ___(2)___(text)\nchu_hoa = "coding is art".___(3)___()',
          blanks: [
            { id: 'b1', answer: '::-1', hint: 'Cú pháp slicing đảo ngược toàn bộ xâu' },
            { id: 'b2', answer: 'len', hint: 'Hàm đo số ký tự của xâu' },
            { id: 'b3', answer: 'upper', hint: 'Phương thức chuyển toàn bộ ký tự sang chữ hoa' },
          ],
        },
      },
      {
        id: 'sec-py-b4-methods',
        heading: '3. Bộ phương thức xử lí văn bản quyền năng: strip, split, join, replace',
        body: 'Trong thực tế, dữ liệu nhập từ người dùng hoặc tệp văn bản thường dư khoảng trắng, viết hoa lộn xộn hoặc cách nhau bởi dấu phẩy. Bộ phương thức xâu của Python giúp chuẩn hóa dữ liệu cực kỳ ngắn gọn.',
        comparisonTable: {
          headers: ['Phương thức', 'Chức năng', 'Ví dụ và Kết quả'],
          rows: [
            ['`.upper()` / `.lower()`', 'Đổi toàn bộ sang chữ HOA / chữ thường', '`"Py".upper()` $\\to$ `"PY"`'],
            ['`.strip()`', 'Cắt bỏ khoảng trắng (hoặc `\\n`) thừa ở $2$ đầu xâu', '`"  An  ".strip()` $\\to$ `"An"`'],
            ['`.split(sep)`', 'Tách xâu thành **List các xâu con** theo dấu `sep`', '`"a,b,c".split(",")` $\\to$ `["a", "b", "c"]`'],
            ['`sep.join(ds)`', 'Nối **List các xâu** thành một xâu duy nhất ngăn bởi `sep`', '`"-".join(["2026", "09", "05"])` $\\to$ `"2026-09-05"`'],
            ['`.replace(old, new)`', 'Thay thế mọi chuỗi con `old` bằng `new`', '`"Java".replace("J", "P")` $\\to$ `"Pava"`'],
          ],
        },
        callouts: [
          {
            kind: 'tip',
            title: 'Cặp bài trùng `" ".join(s.split())` chuẩn hóa khoảng trắng',
            content: 'Gọi `s.split()` không truyền đối số sẽ tự động cắt bỏ mọi khoảng trắng thừa ở đầu, cuối và gom nhiều dấu cách liên tiếp ở giữa. Sau đó nối lại bằng `" ".join(...)` là bạn có ngay chuỗi sạch đẹp chuẩn mực!',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi phương thức xử lí xâu với kết quả tương ứng',
          pairs: [
            { left: '`"  MetaLearn  ".strip()`', right: '`"MetaLearn"`' },
            { left: '`"10 20 30".split()`', right: '`["10", "20", "30"]`' },
            { left: '`"-".join(["A", "B", "C"])`', right: '`"A-B-C"`' },
            { left: '`"Python"[::-1]`', right: '`"nohtyP"`' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-py-b4-1',
        level: 'co_ban',
        title: 'Phân tích kết quả Indexing và Slicing trên xâu ký tự',
        problem: 'Cho xâu `s = "Hoc Python that vui"`. Hãy xác định độ dài `len(s)` và đầu ra của `s[:3]`, `s[-3:]`, `s[4:10]` và `s[:3][::-1]`.',
        steps: [
          {
            title: 'Bước 1: Đếm độ dài xâu (bao gồm cả dấu cách)',
            hint: 'Mỗi khoảng trắng cũng là một ký tự có chỉ số riêng.',
            detail: '`"Hoc"` (3) + `" "` (1) + `"Python"` (6) + `" "` (1) + `"that"` (4) + `" "` (1) + `"vui"` (3) $\\implies$ `len(s) = 19`.',
          },
          {
            title: 'Bước 2: Xác định các lát cắt cơ bản',
            hint: 'Lập chỉ số: `0:H, 1:o, 2:c, 3: , 4:P, 5:y, 6:t, 7:h, 8:o, 9:n`.',
            detail: '`s[:3]` $=$ `"Hoc"`; `s[-3:]` $=$ `"vui"`; `s[4:10]` lấy từ chỉ số $4$ đến $9$ được `"Python"`.',
          },
          {
            title: 'Bước 3: Đảo ngược xâu con `s[:3][::-1]`',
            hint: 'Đảo ngược `"Hoc"`.',
            detail: '`s[:3][::-1]` $=$ `"coH"`.',
          },
        ],
        finalAnswer: '`len(s) = 19`; `s[:3] = "Hoc"`; `s[-3:] = "vui"`; `s[4:10] = "Python"`; `s[:3][::-1] = "coH"`.',
      },
      {
        id: 'ex-py-b4-2',
        level: 'van_dung',
        title: 'Chuẩn hóa họ tên và đếm số từ từ dữ liệu nhập thô',
        problem: 'Người dùng nhập chuỗi họ tên chưa chuẩn: `raw = "   ngUYen   vAn   aN  "`. Hãy viết $2$ dòng Python chuẩn hóa thành `"Nguyen Van An"` và đếm xem chuỗi có bao nhiêu từ.',
        steps: [
          {
            title: 'Bước 1: Tách thành danh sách các từ sạch bằng `.split()`',
            hint: '`raw.split()` tự loại bỏ mọi khoảng trắng thừa ở hai đầu và giữa các từ.',
            detail: '`words = raw.split()` $\\implies$ `["ngUYen", "vAn", "aN"]`, số từ là `len(words) = 3`.',
          },
          {
            title: 'Bước 2: Viết hoa chữ cái đầu mỗi từ bằng `.title()` hoặc `.capitalize()`',
            hint: 'Ghép các từ bằng `" ".join(words)` rồi gọi `.title()`.',
            detail: '`clean = " ".join(words).title()` $\\implies$ `"Nguyen Van An"`.',
          },
          {
            title: 'Bước 3: Kiểm tra tính bất biến của xâu gốc `raw`',
            hint: '`raw` ban đầu có bị thay đổi không?',
            detail: 'Chuỗi `raw` vẫn giữ nguyên giá trị cũ; kết quả sạch nằm trong biến mới `clean`.',
          },
        ],
        finalAnswer: 'Họ tên chuẩn hóa là `"Nguyen Van An"`, gồm $3$ từ.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-py-b4-1',
        kind: 'single_choice',
        question: 'Cho xâu `s = "Python"`. Khi thực hiện câu lệnh `s[0] = "J"`, điều gì sẽ xảy ra trong Python 3?',
        options: [
          'Báo lỗi `TypeError` vì xâu ký tự trong Python có tính bất biến (immutable)',
          'Biến `s` đổi thành `"Jython"`',
          'Biến `s` đổi thành `"JPython"`',
          'Biến `s` giữ nguyên `"Python"` và không báo lỗi',
        ],
        answerIndex: 0,
        optionExplanations: [
          'Chính xác! Xâu `str` là kiểu bất biến, không cho phép gán sửa trực tiếp từng ký tự qua chỉ số.',
          'Sai: Muốn tạo `"Jython"` phải viết `s = "J" + s[1:]`.',
          'Sai: Gán chỉ số không phải phép chèn chuỗi.',
          'Sai: Python sẽ ném ngoại lệ `TypeError` ngay lập tức.',
        ],
      },
      {
        id: 'cp-py-b4-2',
        kind: 'true_false_4',
        question: 'Xét các phép thao tác trên xâu ký tự Python. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Lệnh `"abc".upper()` không làm thay đổi biến xâu gốc nếu ta không gán lại kết quả.',
            isTrue: true,
            explanation: 'Đúng: Phương thức xâu luôn trả về một xâu mới.',
          },
          {
            label: 'b',
            text: 'Biểu thức `"abcdef"[::2]` cho kết quả là `"ace"`.',
            isTrue: true,
            explanation: 'Đúng: Lấy các chỉ số $0, 2, 4$ tương ứng `a`, `c`, `e`.',
          },
          {
            label: 'c',
            text: 'Lệnh `"-".join(["1", "2", "3"])` trả về danh sách `["1-2-3"]`.',
            isTrue: false,
            explanation: 'Sai: `.join()` trả về một **xâu ký tự** `"1-2-3"`, không phải danh sách.',
          },
          {
            label: 'd',
            text: 'Tiền tố `r` trong `r"C:\\new\\file.txt"` giúp Python giữ nguyên dấu `\\n` thay vì hiểu là ký tự xuống dòng.',
            isTrue: true,
            explanation: 'Đúng: Raw string vô hiệu hóa diễn giải escape characters.',
          },
        ],
      },
      {
        id: 'cp-py-b4-3',
        kind: 'short_answer',
        question: 'Cho xâu `password = "Abc12345"`. Kết quả trả về của `len(password)` là bao nhiêu?',
        acceptedAnswers: ['8'],
        explanation: 'Xâu `"Abc12345"` gồm $3$ chữ cái và $5$ chữ số, tổng cộng có $8$ ký tự.',
      },
      {
        id: 'cp-py-b4-4',
        kind: 'matching',
        question: 'Ghép mỗi yêu cầu xử lí văn bản với biểu thức Python ngắn gọn nhất:',
        pairs: [
          { left: 'Đảo ngược xâu `s`', right: '`s[::-1]`' },
          { left: 'Tách xâu CSV `"An,Binh,Chi"` thành danh sách tên', right: '`"An,Binh,Chi".split(",")`' },
          { left: 'Loại bỏ dấu cách thừa ở hai đầu xâu `s`', right: '`s.strip()`' },
          { left: 'Đổi mọi chữ `"a"` thành `"@"` trong xâu `s`', right: '`s.replace("a", "@")`' },
        ],
        explanation: 'Thành thạo 4 thao tác này giải quyết gọn gàng phần lớn bài toán xử lí xâu THCS và THPT.',
      },
    ],
    flashcards: [
      { id: 'fc-py-b4-1', front: 'Tính bất biến (Immutable) của xâu ký tự nghĩa là gì?', back: 'Không thể sửa đổi trực tiếp ký tự bên trong xâu (`s[0] = "A"` gây `TypeError`); mọi biến đổi đều tạo ra một xâu mới.', tag: 'Bản chất' },
      { id: 'fc-py-b4-2', front: 'Cú pháp cắt xâu đảo ngược và nhảy 2 bước trong Python?', back: 'Đảo ngược: `s[::-1]`. Nhảy 2 bước từ đầu: `s[::2]`.', tag: 'Slicing' },
      { id: 'fc-py-b4-3', front: 'Mối quan hệ ngược chiều giữa `.split()` và `.join()`?', back: '`.split(sep)` tách `str` $\\to$ `list[str]`; còn `sep.join(ds)` nối `list[str]` $\\to$ `str`.', tag: 'Phương thức' },
      { id: 'fc-py-b4-4', front: 'Công dụng của Raw String `r"..."` trong Python?', back: 'Giữ nguyên ký tự gạch chéo ngược `\\` thay vì biến `\\n`, `\\t` thành ký tự xuống dòng hoặc tab.', tag: 'Cú pháp' },
    ],
    keyTakeaways: [
      'Xâu ký tự trong Python hỗ trợ Unicode và mang tính bất biến (immutable).',
      'Cắt lát 3 tham số `s[start:end:step]` cực mạnh, đặc biệt `s[::-1]` để đảo ngược xâu.',
      'Kết hợp `.strip()`, `.split()`, `.join()`, `.replace()` và `f-string` để chuẩn hóa văn bản gọn sạch.',
      'Nhớ gán lại biến (`s = s.upper()`) vì các phương thức xâu luôn trả về chuỗi mới.',
    ],
    practiceExamTopic: 'Xâu ký tự (String), Slicing và xử lí văn bản trong Python',
    relatedLabIds: [
      'tin-12-so-khop-xau-kmp-mang-tien-to',
      'tin-11-quy-hoach-dong-khoang-cach-bien-tap-levenshtein',
    ],
  },
  {
    id: 'cur-tinhoc-10-python-mang-2-chieu-ma-tran',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 10,
    educationLevel: 'THPT',
    chapter: 'Lập trình Python và Mảng hai chiều',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Mảng hai chiều (Ma trận): Khai báo, Duyệt lồng nhau và Xử lí tham chiếu',
    subtitle: 'Biểu diễn bảng dữ liệu, bản đồ lưới và ma trận bằng List lồng nhau, duyệt hai vòng for, xử lí đường chéo chính và tránh bẫy tham chiếu [[0]*n]*m',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['Python', 'mảng 2 chiều', 'ma trận', 'vòng lặp lồng nhau', 'deepcopy', 'lớp 10'],
    warmup: {
      hookQuestion: 'Một bảng điểm $40$ học sinh × $8$ môn học, một bàn cờ vua $8 \\times 8$ hay một bức ảnh kỹ thuật số hàng triệu điểm ảnh — tất cả đều được máy tính lưu trữ bằng cấu trúc dữ liệu nào?',
      realWorldContext: 'Đó chính là **Mảng 2 chiều (Ma trận)**! Nếu mảng 1 chiều giống một hàng ghế đơn, thì mảng 2 chiều là cả khán đài gồm $m$ hàng và $n$ cột. Trong Python, mảng 2 chiều là một **List chứa các List con**, giúp bạn xử lí ma trận, đường chéo, bản đồ trò chơi và bảng quy hoạch động cực kỳ trực quan.',
      quickTakeaway: 'Truy xuất phần tử hàng $r$, cột $c$ bằng **`matrix[r][c]`** (chỉ số từ $0$); dùng 2 vòng lặp lồng nhau để duyệt toàn bảng; luôn khởi tạo bằng **List Comprehension** `[[0 for _ in range(n)] for _ in range(m)]` để tránh bẫy tham chiếu trùng dòng!',
    },
    sections: [
      {
        id: 'sec-py-b5-khai-bao-truy-xuat',
        heading: '1. Bản chất Mảng hai chiều trong Python và Quy tắc chỉ số [hàng][cột]',
        body: 'Trong Python, mảng 2 chiều kích thước $m \\times n$ ($m$ hàng, $n$ cột) thực chất là một danh sách gồm $m$ phần tử, mỗi phần tử lại là một danh sách con dài $n$:\n```python\nmatrix = [\n    [5, 10, 15],\n    [20, 25, 30],\n    [35, 40, 45]\n]\n```\n- **Truy xuất**: `matrix[r][c]` lấy phần tử ở **hàng `r`, cột `c`** (đều đếm từ `0`). Ví dụ `matrix[1][2] == 30` (hàng 1 là `[20, 25, 30]`, cột 2 là `30`).\n- **Kích thước**: Số hàng là `len(matrix)`, số cột (của hàng 0) là `len(matrix[0])`.\n- **Thêm/Xóa**: Thêm một hàng mới bằng `matrix.append([...])`; xóa hàng `i` bằng `del matrix[i]`; thêm phần tử vào hàng `r` bằng `matrix[r].append(val)`.',
        callouts: [
          {
            kind: 'formula',
            title: 'Chỉ số đường chéo chính và đường chéo phụ của ma trận vuông $n \\times n$',
            content: 'Với chỉ số hàng $i$ và cột $j$ chạy từ $0$ đến $n - 1$:\n- **Đường chéo chính**: $i = j \\implies$ phần tử `matrix[i][i]`.\n- **Đường chéo phụ**: $i + j = n - 1 \\implies$ phần tử `matrix[i][n - 1 - i]`.',
            copyableFormula: '\\text{Chéo chính: } a[i][i], \\quad \\text{Chéo phụ: } a[i][n - 1 - i]',
          },
          {
            kind: 'intuition',
            title: 'Nhớ nhanh thứ tự `[hàng][cột]` để không bị ngược tọa độ',
            content: 'Luôn đi **xuống hàng trước (`r`), rồi sang cột sau (`c`)** — giống như chọn tầng `r` trong tòa nhà rồi mới đi tới phòng số `c` trên tầng đó!',
          },
        ],
      },
      {
        id: 'sec-py-b5-duyet-mang',
        heading: '2. Hai cách duyệt Mảng 2 chiều bằng Vòng lặp lồng nhau',
        body: 'Để quét hết $m \\times n$ phần tử của ma trận (tính tổng, đếm điều kiện, tìm `max`), ta dùng $2$ vòng lặp `for` lồng nhau (độ phức tạp thời gian $O(m \\cdot n)$):',
        comparisonTable: {
          headers: ['Cách duyệt', 'Mẫu mã Python', 'Khi nào nên dùng?'],
          rows: [
            ['Duyệt trực tiếp giá trị', '`for row in matrix:` $\\to$ `for x in row:`', 'Tính tổng, tìm max/min, đếm phần tử mà không cần biết vị trí `(i, j)`'],
            ['Duyệt theo chỉ số `(i, j)`', '`for i in range(m):` $\\to$ `for j in range(n):`', 'Cần cập nhật giá trị `matrix[i][j]`, xét đường chéo, xét ô lân cận $(i \\pm 1, j \\pm 1)$'],
            ['Duyệt riêng 1 cột `c`', '`for i in range(m): col_sum += matrix[i][c]`', 'Tính tổng, trung bình hoặc tìm cực trị theo từng cột cố định'],
          ],
        },
        embeddedWidget: {
          kind: 'cloze_fill',
          title: 'Hoàn thiện đoạn mã tính tổng đường chéo chính ma trận vuông n × n',
          template: 'n = ___(1)___(matrix)\ntong_cheo = 0\nfor i in range(n):\n    tong_cheo += matrix[___(2)___][___(3)___]',
          blanks: [
            { id: 'b1', answer: 'len', hint: 'Hàm lấy số hàng của ma trận vuông' },
            { id: 'b2', answer: 'i', hint: 'Chỉ số hàng trên đường chéo chính' },
            { id: 'b3', answer: 'i', hint: 'Chỉ số cột bằng đúng chỉ số hàng' },
          ],
        },
      },
      {
        id: 'sec-py-b5-bay-tham-chieu',
        heading: '3. Khởi tạo bằng List Comprehension và Bẫy tham chiếu `[[0]*n]*m`',
        body: 'Khi cần tạo nhanh một ma trận $m \\times n$ toàn số `0`, nhiều lập trình viên mới hay viết `a = [[0] * 3] * 3`. Đây là một **lỗi kinh điển cực kỳ nguy hiểm** trong Python!\n\nPhép nhân `* 3` bên ngoài KHÔNG tạo ra $3$ hàng độc lập mà sao chép cùng $1$ tham chiếu (địa chỉ bộ nhớ) của danh sách `[0, 0, 0]` lặp lại $3$ lần. Kết quả là khi bạn gán `a[0][1] = 9`, cả `a[1][1]` và `a[2][1]` đều biến thành `9` theo!',
        callouts: [
          {
            kind: 'trap',
            title: 'Tuyệt đối tránh `[[0] * n] * m` và tránh `.copy()` nông cho mảng 2 chiều!',
            content: '1) Khởi tạo đúng: `a = [[0 for _ in range(n)] for _ in range(m)]` (mỗi hàng được tạo độc lập).\n2) Nhân bản mảng 2 chiều đúng: dùng `import copy; b = copy.deepcopy(a)` thay vì `b = a.copy()` (vì `.copy()` chỉ sao chép nông lớp ngoài, các hàng con vẫn dùng chung vùng nhớ!).',
          },
          {
            kind: 'tip',
            title: 'Mẹo tìm `max` của cả ma trận chỉ trong 1 dòng Python',
            content: 'Thay vì viết 5 dòng vòng lặp, bạn có thể viết `max_val = max(max(row) for row in matrix)` hoặc `total = sum(sum(row) for row in matrix)` vừa siêu ngắn vừa đạt chuẩn $O(m \\cdot n)$.',
          },
        ],
        embeddedWidget: {
          kind: 'algo_tracer',
          title: 'Liên hệ duyệt lưới 2D và đồ thị bằng BFS',
          algorithm: 'bfs',
          initialData: [0, 1, 2, 3, 4, 5],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-py-b5-1',
        level: 'co_ban',
        title: 'Tính tổng toàn ma trận và tìm giá trị lớn nhất',
        problem: 'Cho ma trận `data = [[10, 50], [20, 80], [30, 40]]`. Xác định số hàng, số cột, tổng các phần tử và tìm phần tử lớn nhất bằng vòng lặp lồng nhau.',
        steps: [
          {
            title: 'Bước 1: Xác định kích thước và khởi tạo biến',
            hint: 'Khởi tạo `max_val = data[0][0]` thay vì `0` (phòng trường hợp ma trận toàn số âm!).',
            detail: 'Số hàng `m = len(data) = 3`, số cột `n = len(data[0]) = 2`. Đặt `total = 0`, `max_val = data[0][0] = 10`.',
          },
          {
            title: 'Bước 2: Duyệt từng hàng và từng phần tử trong hàng',
            hint: 'Cộng dồn `total += x` và cập nhật `if x > max_val: max_val = x`.',
            detail: '- Hàng 0 (`10, 50`): `total = 60`, `max_val = 50`.\n- Hàng 1 (`20, 80`): `total = 160`, `max_val = 80`.\n- Hàng 2 (`30, 40`): `total = 230`, `max_val = 80`.',
          },
          {
            title: 'Bước 3: Kết luận',
            hint: 'Kiểm tra lại phép cộng $10 + 50 + 20 + 80 + 30 + 40$.',
            detail: 'Tổng tất cả phần tử là `230`, giá trị lớn nhất là `80` (tại hàng `1`, cột `1`).',
          },
        ],
        finalAnswer: 'Ma trận $3 \\times 2$, tổng các phần tử bằng `230`, phần tử lớn nhất là `80`.',
      },
      {
        id: 'ex-py-b5-2',
        level: 'van_dung',
        title: 'Phát hiện lỗi bẫy tham chiếu và viết mã tạo ma trận đơn vị $3 \\times 3$',
        problem: 'Một bạn viết: `I = [[0]*3]*3`, sau đó chạy `for i in range(3): I[i][i] = 1` để tạo ma trận đơn vị. Hãy chỉ ra kết quả sai thực tế in ra và sửa lại bằng List Comprehension đúng.',
        steps: [
          {
            title: 'Bước 1: Giải thích điều xảy ra với `I = [[0]*3]*3`',
            hint: 'Cả 3 hàng `I[0], I[1], I[2]` đều trỏ vào cùng một danh sách `[0, 0, 0]`.',
            detail: 'Khi `i = 0`, `I[0][0] = 1` làm cả 3 hàng thành `[1, 0, 0]`. Tiếp theo `i = 1` đổi cột 1 thành `1` ở cả 3 hàng, và `i = 2` đổi cột 2 thành `1` ở cả 3 hàng.',
          },
          {
            title: 'Bước 2: Xác định kết quả sai thực tế',
            hint: 'Mọi ô của ma trận đều bị biến thành `1`!',
            detail: 'Kết quả sai là `[[1, 1, 1], [1, 1, 1], [1, 1, 1]]` thay vì ma trận đơn vị.',
          },
          {
            title: 'Bước 3: Sửa lại bằng List Comprehension độc lập',
            hint: 'Tạo riêng từng hàng con trong vòng lặp ngoài.',
            detail: '`I = [[1 if i == j else 0 for j in range(3)] for i in range(3)]` $\\implies$ `[[1, 0, 0], [0, 1, 0], [0, 0, 1]]`.',
          },
        ],
        finalAnswer: 'Mã cũ tạo ra ma trận toàn số `1`; sửa bằng `[[1 if i == j else 0 for j in range(3)] for i in range(3)]`.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-py-b5-1',
        kind: 'single_choice',
        question: 'Cho ma trận `data = [[5, 10, 15], [20, 25, 30], [35, 40, 45]]`. Giá trị của `data[1][2]` là:',
        options: ['`25`', '`30`', '`10`', '`40`'],
        answerIndex: 1,
        optionExplanations: [
          'Sai: `25` nằm ở `data[1][1]` (hàng 1, cột 1).',
          'Chính xác! Hàng `1` là `[20, 25, 30]`, phần tử chỉ số `2` của hàng này là `30`.',
          'Sai: `10` nằm ở `data[0][1]`.',
          'Sai: `40` nằm ở `data[2][1]` (bị đảo ngược hàng và cột!).',
        ],
      },
      {
        id: 'cp-py-b5-2',
        kind: 'true_false_4',
        question: 'Xét các kỹ thuật làm việc với Mảng 2 chiều trong Python. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Với ma trận `m = [[1, 2], [3, 4], [5, 6]]`, lệnh `len(m)` trả về `3` (số hàng) và `len(m[0])` trả về `2` (số cột).',
            isTrue: true,
            explanation: 'Đúng: Danh sách ngoài chứa $3$ hàng con, mỗi hàng con chứa $2$ phần tử.',
          },
          {
            label: 'b',
            text: 'Câu lệnh `a = [[0] * 4] * 3` là cách an toàn và chuẩn nhất để tạo ma trận $3 \\times 4$ có các hàng độc lập nhau.',
            isTrue: false,
            explanation: 'Sai: Cả $3$ hàng cùng tham chiếu về $1$ đối tượng List duy nhất, sửa $1$ hàng sẽ làm biến đổi cả $3$ hàng.',
          },
          {
            label: 'c',
            text: 'Trong ma trận vuông $n \\times n$, các phần tử trên đường chéo chính thỏa mãn chỉ số hàng bằng chỉ số cột (`i == j`).',
            isTrue: true,
            explanation: 'Đúng: Các ô đường chéo chính là `(0,0), (1,1), ..., (n-1, n-1)`.',
          },
          {
            label: 'd',
            text: 'Để tạo bản sao độc lập hoàn toàn cho mảng 2 chiều `old`, cần dùng `copy.deepcopy(old)`.',
            isTrue: true,
            explanation: 'Đúng: `deepcopy` nhân bản đệ quy cả danh sách ngoài lẫn mọi danh sách hàng bên trong.',
          },
        ],
      },
      {
        id: 'cp-py-b5-3',
        kind: 'short_answer',
        question: 'Cho ma trận vuông `M = [[2, 4, 6], [1, 5, 9], [3, 7, 8]]`. Tính tổng các phần tử nằm trên đường chéo chính của `M`.',
        acceptedAnswers: ['15'],
        explanation: 'Đường chéo chính gồm `M[0][0] = 2`, `M[1][1] = 5`, `M[2][2] = 8`. Tổng $= 2 + 5 + 8 = 15$.',
      },
      {
        id: 'cp-py-b5-4',
        kind: 'matching',
        question: 'Ghép mỗi thao tác trên mảng 2 chiều `M` với ý nghĩa đúng:',
        pairs: [
          { left: '`M.append([7, 8])`', right: 'Thêm một hàng mới `[7, 8]` vào cuối ma trận' },
          { left: '`M[0].append(9)`', right: 'Thêm phần tử `9` vào cuối riêng hàng đầu tiên' },
          { left: '`[[0 for _ in range(3)] for _ in range(3)]`', right: 'Tạo ma trận $3 \\times 3$ toàn số $0$ với các hàng độc lập' },
          { left: '`copy.deepcopy(M)`', right: 'Sao chép hoàn toàn độc lập cả lớp ngoài lẫn mọi hàng con' },
        ],
        explanation: 'Phân biệt rõ thao tác lên danh sách ngoài (hàng) và danh sách trong (phần tử của hàng) là chìa khóa làm chủ ma trận trong Python.',
      },
    ],
    flashcards: [
      { id: 'fc-py-b5-1', front: 'Thứ tự chỉ số khi truy xuất phần tử mảng 2 chiều trong Python?', back: '`matrix[hang][cot]` — luôn ghi chỉ số **hàng trước, cột sau**, cả hai đều đếm từ `0`.', tag: 'Truy xuất' },
      { id: 'fc-py-b5-2', front: 'Vì sao không được khởi tạo mảng 2 chiều bằng `[[0] * n] * m`?', back: 'Vì cả $m$ hàng đều trỏ cùng một đối tượng List trong bộ nhớ; sửa $1$ ô sẽ sửa đồng loạt cả cột!', tag: 'Bẫy thi' },
      { id: 'fc-py-b5-3', front: 'Công thức chỉ số đường chéo chính và đường chéo phụ của ma trận vuông $n \\times n$?', back: 'Chéo chính: `M[i][i]`. Chéo phụ: `M[i][n - 1 - i]` với $0 \\le i < n$.', tag: 'Ma trận' },
      { id: 'fc-py-b5-4', front: 'Hàm nào trong thư viện chuẩn Python sao chép sâu mảng 2 chiều?', back: '`import copy; b = copy.deepcopy(a)`.', tag: 'Bộ nhớ' },
    ],
    keyTakeaways: [
      'Mảng 2 chiều trong Python là danh sách lồng danh sách, truy cập theo cú pháp `matrix[hang][cot]`.',
      'Duyệt toàn bộ ma trận $m \\times n$ bằng 2 vòng lặp lồng nhau với độ phức tạp $O(m \\cdot n)$.',
      'Luôn khởi tạo ma trận bằng List Comprehension lồng nhau và nhân bản bằng `copy.deepcopy()` để tránh lỗi tham chiếu chung.',
      'Khi tìm cực trị trong ma trận, luôn khởi tạo bằng `matrix[0][0]` thay vì hằng số `0` để xử lí đúng cả số âm.',
    ],
    practiceExamTopic: 'Mảng hai chiều (Ma trận) và vòng lặp lồng nhau trong Python',
    relatedLabIds: [
      'tin-11-duyet-do-thi-theo-chieu-rong-bfs',
      'tin-11-quy-hoach-dong-cai-tui-01-knapsack',
      'tin-11-duong-di-ngan-nhat-moi-cap-floyd-warshall',
    ],
  },
  {
    id: 'cur-tinhoc-10-nhap-mon-ai-tao-sinh-prompt',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 10,
    educationLevel: 'THPT',
    chapter: 'Nhập môn Trí tuệ nhân tạo và Ứng dụng',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'Bản chất AI Tạo sinh (Generative AI), Đạo đức số và Kỹ thuật Prompt Engineering',
    subtitle: 'Hiểu cơ chế dự đoán xác suất của Mô hình Ngôn ngữ Lớn (LLM), 3 Nguyên tắc vàng, phòng chống ảo giác AI và làm chủ công thức Prompt 3 yếu tố',
    level: 'co_ban',
    estimatedMinutes: 20,
    tags: ['AI tạo sinh', 'LLM', 'Prompt Engineering', 'Hallucination', 'đạo đức AI', 'lớp 10'],
    warmup: {
      hookQuestion: 'Khi bạn hỏi một công cụ tìm kiếm truyền thống và hỏi một trợ lí AI tạo sinh cùng một câu hỏi, tại sao công cụ tìm kiếm trả về các đường link có sẵn còn AI lại tự viết ra một bài giải hoàn toàn mới?',
      realWorldContext: 'Các hệ thống AI tạo sinh hiện đại hoạt động dựa trên **Mô hình Ngôn ngữ Lớn (LLM)** — không sao chép nguyên văn từ kho dữ liệu mà tính toán xác suất để dự đoán từng từ tiếp theo hợp lí nhất. Hiểu đúng bản chất này giúp bạn khai thác AI như một "trợ lí đắc lực" thay vì bị đánh lừa bởi lỗi ảo giác thông tin.',
      quickTakeaway: 'AI tạo sinh là **"Siêu đầu bếp"** tổng hợp mới bằng xác suất (khác với tìm kiếm là **"Cô thủ thư"** tra cứu tài liệu có sẵn); luôn áp dụng **3 Nguyên tắc vàng** và công thức Prompt **Bối cảnh – Vai trò – Nhiệm vụ**.',
    },
    sections: [
      {
        id: 'sec-ai-c1-ban-chat',
        heading: '1. Bản chất AI Tạo sinh (Generative AI) và So sánh với Tìm kiếm truyền thống',
        body: 'AI tạo sinh dựa trên **Mô hình Ngôn ngữ Lớn (LLM)** được huấn luyện trên khối lượng văn bản khổng lồ để học các mẫu ngôn ngữ. Khi nhận câu lệnh, mô hình tính phân bố xác suất cho từ (token) kế tiếp — ví dụ sau cụm *"Hôm nay trời đẹp, chúng ta hãy đi..."*, mô hình có thể gán xác suất `chơi` ($80\\%$), `học` ($15\\%$), `ngủ` ($5\\%$) rồi lấy mẫu để tạo câu trả lời.',
        comparisonTable: {
          headers: ['Tiêu chí', 'Công cụ Tìm kiếm (Search Engine)', 'AI Tạo sinh (Generative AI / LLM)'],
          rows: [
            ['Hình ảnh ví von', '"Cô thủ thư" đi lấy đúng cuốn sách có sẵn', '"Siêu đầu bếp" chế biến món mới từ nguyên liệu đã học'],
            ['Cơ chế cốt lõi', 'Truy xuất thông tin có sẵn (Retrieval) theo chỉ mục', 'Dự đoán xác suất và tổng hợp nội dung mới (Creation)'],
            ['Tính lặp lại', 'Cùng từ khóa trả về danh sách trang tương tự', 'Mỗi lần hỏi có thể diễn đạt khác nhau do lấy mẫu xác suất'],
            ['Rủi ro đặc trưng', 'Người dùng tự lọc giữa quá nhiều liên kết', '**Ảo giác (Hallucination)** — tự tin bịa số liệu/ngày tháng sai'],
          ],
        },
        callouts: [
          {
            kind: 'trap',
            title: 'Cảnh báo hiện tượng Ảo giác AI (Hallucination)',
            content: 'Vì AI tối ưu hóa sự trôi chảy về mặt xác suất ngôn ngữ chứ không tự động kiểm chứng thực tế như cơ sở dữ liệu lịch sử, AI có thể **bịa đặt ngày tháng, tên sách hoặc trích dẫn bằng giọng văn cực kỳ tự tin**. Luôn kiểm chứng chéo (Double-check) các số liệu quan trọng bằng nguồn chính thống!',
          },
        ],
      },
      {
        id: 'sec-ai-c1-nguyen-tac-dao-duc',
        heading: '2. Ba Nguyên tắc vàng khi làm việc với AI và Đạo đức Công dân số',
        body: 'Để làm chủ AI trong học tập và đời sống mà không bị lệ thuộc, cần tuân thủ **3 Nguyên tắc vàng**:\n1. **Nguyên tắc "Xúc xắc" (Tính xác suất)**: Kết quả có thể thay đổi ở mỗi lần sinh; không tin tuyệt đối, luôn kiểm chứng chéo.\n2. **Nguyên tắc "Hội thoại" (Lặp tinh chỉnh)**: AI ghi nhớ ngữ cảnh trong phiên trò chuyện; đừng dừng ở câu trả lời đầu tiên mà hãy phản hồi, yêu cầu rút gọn, đổi giọng điệu hoặc bổ sung ví dụ.\n3. **Nguyên tắc "Phi công & Trợ lí"**: **Con người là Phi công** ra quyết định và chịu trách nhiệm cuối cùng; **AI chỉ là Trợ lí** gợi ý và hỗ trợ (tỉ lệ hợp tác lí tưởng $30\\%\\text{–}50\\%$, không phó mặc $100\\%$).',
        callouts: [
          {
            kind: 'intuition',
            title: '4 Cam kết Đạo đức và An toàn dữ liệu khi dùng AI',
            content: '- **Không gian lận**: Không nhờ AI làm hộ bài kiểm tra làm thui chột tư duy.\n- **Không tạo tin giả (Fake News)** và không bôi nhọ, bắt nạt người khác.\n- **Tôn trọng bản quyền** tác giả gốc.\n- **Bảo mật tuyệt đối dữ liệu cá nhân**: Không bao giờ nhập số CCCD, mật khẩu ngân hàng, địa chỉ riêng hay thông tin nhạy cảm vào khung chat AI công cộng.',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép 3 Nguyên tắc vàng và khái niệm cốt lõi với bản chất đúng',
          pairs: [
            { left: 'Nguyên tắc "Xúc xắc"', right: 'AI sinh câu trả lời theo phân bố xác suất, dễ có sai lệch nên cần kiểm chứng' },
            { left: 'Nguyên tắc "Hội thoại"', right: 'Tương tác nhiều lượt liên tiếp để tinh chỉnh câu trả lời sắc nét hơn' },
            { left: 'Nguyên tắc "Phi công & Trợ lí"', right: 'Con người làm chủ quyết định và chịu trách nhiệm, AI chỉ hỗ trợ' },
            { left: 'Ảo giác AI (Hallucination)', right: 'AI tự tin tạo ra thông tin, ngày tháng hoặc nguồn trích dẫn không có thật' },
          ],
        },
      },
      {
        id: 'sec-ai-c1-prompt-engineering',
        heading: '3. Kỹ thuật Prompt Engineering: Công thức 3 Yếu tố và Quy trình Persona',
        body: 'Chất lượng câu trả lời của AI phụ thuộc trực tiếp vào chất lượng câu lệnh (**Prompt**). Thay vì hỏi mơ hồ (*"Viết gì đó về cây trồng"*), hãy áp dụng **Công thức Prompt 3 yếu tố**:\n- **Bối cảnh (Context)**: Hoàn cảnh thực tế, đối tượng đọc, giới hạn cụ thể.\n- **Vai trò (Role)**: Giao cho AI đóng vai chuyên gia phù hợp (ví dụ: *Kỹ sư nông nghiệp*, *Dược sĩ*, *Gia sư Vật lí*).\n- **Nhiệm vụ (Task)**: Yêu cầu đầu ra rõ ràng kèm định dạng, giọng điệu và quy tắc ràng buộc (*"không bịa đặt số liệu, trình bày thành bảng 3 cột"*).',
        callouts: [
          {
            kind: 'tip',
            title: 'Quy trình Persona 4 bước nâng cấp độ chính xác câu lệnh',
            content: 'Xây dựng trợ lí ảo chuyên biệt theo trình tự **$1.$ Role (Gán vai trò) $\\to 2.$ Style (Mô tả phong cách & giọng văn) $\\to 3.$ Data (Cung cấp dữ liệu nền cụ thể) $\\to 4.$ Output (Quy định cấu trúc đầu ra)**.',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp 4 bước của Quy trình thiết kế Persona chuẩn',
          prompt: 'Đặt đúng thứ tự 4 bước xây dựng Prompt theo mô hình Persona:',
          correctOrder: [
            '1. ROLE — Gán vai trò chuyên gia cụ thể cho AI',
            '2. STYLE — Xác định phong cách diễn đạt, độ dài và giọng điệu',
            '3. DATA — Cung cấp bối cảnh, dữ liệu đầu vào và ràng buộc cấm bịa đặt',
            '4. OUTPUT — Chỉ định định dạng kết quả mong muốn (bảng, gạch đầu dòng, thơ...)',
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-ai-c1-1',
        level: 'co_ban',
        title: 'Nâng cấp một câu lệnh mơ hồ thành Prompt 3 yếu tố sắc nét',
        problem: 'Một học sinh muốn nhờ AI tóm tắt cách sử dụng một loại thuốc cảm ngoại nhập cho người lớn tuổi trong nhà, nhưng chỉ gõ: *"Dịch giúp tôi tờ hướng dẫn thuốc này"*. Hãy phân tích điểm yếu và viết lại theo công thức 3 yếu tố.',
        steps: [
          {
            title: 'Bước 1: Chỉ ra thiếu sót của câu lệnh cũ',
            hint: 'Thiếu vai trò chuyên môn, thiếu đối tượng đọc và thiếu cảnh báo an toàn y tế.',
            detail: 'Prompt cũ quá chung chung nên AI có thể dịch nặng thuật ngữ y khoa khó hiểu và bỏ sót cảnh báo chống chỉ định.',
          },
          {
            title: 'Bước 2: Áp dụng 3 yếu tố Bối cảnh – Vai trò – Nhiệm vụ',
            hint: 'Gán vai trò Dược sĩ, nêu rõ bối cảnh người lớn tuổi đọc, yêu cầu bảng tóm tắt kèm cảnh báo.',
            detail: '- **Vai trò**: Đóng vai dược sĩ tư vấn cẩn trọng.\n- **Bối cảnh**: Giải thích hướng dẫn sử dụng thuốc cho người lớn tuổi dễ đọc.\n- **Nhiệm vụ**: Dịch chính xác đoạn văn sau, tóm tắt thành 3 mục (Công dụng – Liều dùng – Tác dụng phụ/Chống chỉ định), tuyệt đối không tự suy diễn thêm ngoài văn bản và nhắc hỏi ý kiến bác sĩ.',
          },
          {
            title: 'Bước 3: Áp dụng nguyên tắc "Phi công & Trợ lí"',
            hint: 'Ai là người kiểm chứng cuối cùng trước khi dùng thuốc?',
            detail: 'Luôn đối chiếu lại từng con số liều lượng với tờ hướng dẫn gốc và tham vấn dược sĩ/bác sĩ thật — không dùng thuốc chỉ dựa vào câu trả lời của AI.',
          },
        ],
        finalAnswer: 'Prompt mới đầy đủ Vai trò – Bối cảnh – Nhiệm vụ kèm ràng buộc không bịa đặt và kiểm chứng y tế thật.',
      },
      {
        id: 'ex-ai-c1-2',
        level: 'van_dung',
        title: 'Áp dụng Nguyên tắc Hội thoại để tinh chỉnh nội dung truyền thông nông sản',
        problem: 'Bạn muốn giúp gia đình viết bài giới thiệu trứng gà ta sạch. Lượt 1 AI trả lời quá đơn điệu: *"Trứng gà ngon lắm, mọi người mua đi ạ"*. Hãy thiết kế lượt hội thoại tinh chỉnh (Lượt 2) và kiểm tra ranh giới đạo đức quảng cáo.',
        steps: [
          {
            title: 'Bước 1: Chẩn đoán điểm yếu của bản nháp Lượt 1',
            hint: 'Bản nháp thiếu điểm khác biệt sản phẩm, giọng điệu nhạt nhòa và thiếu cấu trúc.',
            detail: 'Câu chữ quá chung chung, chưa nêu được nguồn gốc gà thả vườn hay cách đặt hàng.',
          },
          {
            title: 'Bước 2: Viết câu lệnh tinh chỉnh Lượt 2 (Nguyên tắc Hội thoại)',
            hint: 'Bổ sung phong cách vui tươi, thể thơ lục bát và dữ liệu thật.',
            detail: '*"Giữ vai người viết nội dung gần gũi; mở đầu bằng 2 câu thơ lục bát về trứng gà ta thả vườn lòng đỏ tươi; trình bày 3 gạch đầu dòng lợi ích thật và lời kêu gọi đặt hàng lịch sự, không phóng đại công dụng chữa bệnh."*',
          },
          {
            title: 'Bước 3: Kiểm duyệt trung thực và riêng tư',
            hint: 'Đảm bảo không quảng cáo sai sự thật và không đưa thông tin cá nhân nhạy cảm lên prompt công khai.',
            detail: 'Chỉnh sửa lại giọng văn tự nhiên theo đúng thực tế sản phẩm của gia đình trước khi đăng.',
          },
        ],
        finalAnswer: 'Áp dụng hội thoại 2 lượt kết hợp ràng buộc trung thực tạo nội dung sinh động, đúng sự thật và an toàn.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-ai-c1-1',
        kind: 'single_choice',
        question: 'Khác biệt bản chất giữa AI tạo sinh (dựa trên LLM) và công cụ tìm kiếm truyền thống là gì?',
        options: [
          'AI tạo sinh luôn kiểm chứng $100\\%$ sự thật lịch sử trước khi trả lời',
          'AI tạo sinh chỉ sao chép nguyên văn đoạn đầu tiên của trang web đầu bảng',
          'AI tạo sinh dự đoán xác suất từng từ tiếp theo để tổng hợp nội dung mới, còn tìm kiếm truy xuất tài liệu có sẵn',
          'Công cụ tìm kiếm không thể tìm được văn bản tiếng Việt',
        ],
        answerIndex: 2,
        optionExplanations: [
          'Sai: AI tạo sinh vẫn có thể mắc lỗi ảo giác (Hallucination) nếu không có nguồn đối chiếu.',
          'Sai: LLM không sao chép trực tiếp mà tạo văn bản mới từ mô hình xác suất ngôn ngữ.',
          'Chính xác! Tìm kiếm tập trung truy xuất (Retrieval), còn AI tạo sinh tập trung dự đoán xác suất và sáng tạo mới (Creation).',
          'Sai: Công cụ tìm kiếm hỗ trợ rất tốt tiếng Việt.',
        ],
      },
      {
        id: 'cp-ai-c1-2',
        kind: 'true_false_4',
        question: 'Xét các nguyên tắc sử dụng AI tạo sinh hiệu quả và an toàn. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Khi AI trả lời bằng giọng văn rất tự tin và mạch lạc, ta vẫn phải kiểm chứng chéo các mốc lịch sử và số liệu quan trọng.',
            isTrue: true,
            explanation: 'Đúng: Hiện tượng ảo giác (Hallucination) thường xuất hiện dưới dạng văn phong rất tự tin nhưng sai sự thật.',
          },
          {
            label: 'b',
            text: 'Có thể nhập thẳng số căn cước công dân và mật khẩu ngân hàng vào công cụ AI công cộng để AI tự động điền biểu mẫu giúp.',
            isTrue: false,
            explanation: 'Sai nghiêm trọng: Tuyệt đối không tiết lộ thông tin định danh cá nhân nhạy cảm và mật khẩu lên hệ thống AI công cộng.',
          },
          {
            label: 'c',
            text: 'Công thức Prompt 3 yếu tố gồm: Bối cảnh (Context), Vai trò (Role) và Nhiệm vụ (Task).',
            isTrue: true,
            explanation: 'Đúng: Cung cấp đủ 3 yếu tố giúp định hướng AI trả lời đúng trọng tâm và định dạng.',
          },
          {
            label: 'd',
            text: 'Theo nguyên tắc "Phi công & Trợ lí", con người phải giữ quyền quyết định và chịu trách nhiệm cuối cùng về sản phẩm.',
            isTrue: true,
            explanation: 'Đúng: AI chỉ hỗ trợ gợi ý, con người kiểm soát chất lượng và đạo đức.',
          },
        ],
      },
      {
        id: 'cp-ai-c1-3',
        kind: 'short_answer',
        question: 'Hiện tượng AI tạo sinh tự tin bịa đặt ra thông tin, ngày tháng hoặc trích dẫn không tồn tại trong thực tế được gọi bằng thuật ngữ tiếng Anh là gì (1 từ)?',
        acceptedAnswers: ['Hallucination', 'hallucination', 'ảo giác'],
        explanation: 'Thuật ngữ chuẩn trong khoa học AI là **Hallucination** (Ảo giác AI).',
      },
      {
        id: 'cp-ai-c1-4',
        kind: 'matching',
        question: 'Ghép mỗi lỗi Prompt thường gặp với biện pháp khắc phục tương ứng:',
        pairs: [
          { left: 'Câu lệnh quá mơ hồ (*"Viết gì đó đi"*)', right: 'Bổ sung đủ Bối cảnh, Vai trò và Nhiệm vụ cụ thể' },
          { left: 'AI bịa đặt số liệu ngoài tài liệu', right: 'Thêm ràng buộc cấm suy diễn và kiểm chứng chéo nguồn gốc' },
          { left: 'Câu trả lời lượt đầu chưa đúng phong cách', right: 'Vận dụng nguyên tắc Hội thoại, tiếp tục phản hồi tinh chỉnh' },
          { left: 'Rủi ro lộ dữ liệu cá nhân', right: 'Ẩn danh toàn bộ tên thật, SĐT, CCCD trước khi nhập prompt' },
        ],
        explanation: 'Khắc phục đúng 4 lỗi phổ biến này giúp bạn sử dụng AI tạo sinh vừa hiệu quả vừa văn minh, an toàn.',
      },
    ],
    flashcards: [
      { id: 'fc-ai-c1-1', front: 'Cơ chế cốt lõi giúp Mô hình Ngôn ngữ Lớn (LLM) sinh văn bản là gì?', back: 'Tính toán phân bố xác suất để dự đoán từ/token tiếp theo hợp lí nhất dựa trên ngữ cảnh đã cho.', tag: 'Bản chất LLM' },
      { id: 'fc-ai-c1-2', front: 'Kể tên 3 Nguyên tắc vàng khi sử dụng AI tạo sinh?', back: '1) Xúc xắc (xác suất & kiểm chứng), 2) Hội thoại (tinh chỉnh nhiều lượt), 3) Phi công & Trợ lí (người làm chủ).', tag: 'Nguyên tắc' },
      { id: 'fc-ai-c1-3', front: 'Công thức Prompt 3 yếu tố gồm những thành phần nào?', back: '**Bối cảnh (Context) + Vai trò (Role) + Nhiệm vụ (Task)** (kèm giọng điệu & quy tắc ràng buộc).', tag: 'Prompting' },
      { id: 'fc-ai-c1-4', front: '4 bước của quy trình Persona là gì?', back: '1) Role (Vai trò) $\\to$ 2) Style (Phong cách) $\\to$ 3) Data (Dữ liệu) $\\to$ 4) Output (Định dạng đầu ra).', tag: 'Persona' },
    ],
    keyTakeaways: [
      'AI tạo sinh dự đoán xác suất để tạo nội dung mới chứ không tra cứu như bộ máy tìm kiếm truyền thống.',
      'Luôn cảnh giác với ảo giác AI (Hallucination) và kiểm chứng chéo các sự kiện, số liệu quan trọng.',
      'Áp dụng công thức Prompt 3 yếu tố (Bối cảnh – Vai trò – Nhiệm vụ) và tinh chỉnh qua nhiều lượt hội thoại.',
      'Tuân thủ đạo đức công dân số: không gian lận học thuật, không tạo tin giả và tuyệt đối bảo vệ dữ liệu cá nhân.',
    ],
    practiceExamTopic: 'Bản chất AI Tạo sinh, Đạo đức AI và Kỹ thuật Prompt Engineering',
    relatedLabIds: [
      'tin-12-hoc-may-gradient-descent-hoi-quy-tuyen-tinh',
      'tin-12-mang-no-ron-nhan-tao-perceptron-sigmoid',
    ],
  },
  {
    id: 'cur-tinhoc-11-ai-da-phuong-thuc-anh-video-am-thanh',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 11,
    educationLevel: 'THPT',
    chapter: 'Nhập môn Trí tuệ nhân tạo và Ứng dụng',
    chapterOrder: 3,
    lessonOrder: 1,
    title: 'AI Đa phương thức: Hình ảnh, Mockup, Video, Âm nhạc và Giọng đọc',
    subtitle: 'Thiết kế Prompt hình ảnh 5 bước, ứng dụng Mockup – Phục chế ảnh – OCR – Chuyển ảnh sang video, sáng tạo âm nhạc với Meta-tags và kiểm chuẩn giọng đọc TTS',
    level: 'co_ban',
    estimatedMinutes: 21,
    tags: ['AI đa phương thức', 'Multimodal', 'Mockup', 'OCR', 'AI Video', 'AI Audio', 'TTS', 'lớp 11'],
    warmup: {
      hookQuestion: 'Một cửa hàng khởi nghiệp chưa kịp in lô hàng đầu tiên nhưng đã có ảnh sản phẩm thật sắc nét để khảo sát khách hàng đặt trước, đồng thời chuyển trang sổ ghi chép viết tay sang bảng Excel trong 5 giây — công nghệ nào đứng sau đó?',
      realWorldContext: '**AI Đa phương thức (Multimodal AI)** không chỉ đọc và viết văn bản mà còn có thể **Nhìn (Vision/OCR), Vẽ (Image/Mockup), Dựng chuyển động (Image-to-Video) và Sáng tạo âm thanh (Music/TTS)**. Khi kết hợp đúng quy trình sáng tạo có kiểm soát bản quyền, một học sinh cũng có thể dựng trọn bộ sản phẩm truyền thông chuyên nghiệp.',
      quickTakeaway: 'Viết Prompt tạo ảnh theo **5 bước** (Vai trò – Sản phẩm – Bối cảnh – Kỹ thuật – Phong cách); dựng video từ ảnh bằng **Motion Prompt**; sáng tạo âm nhạc & TTS theo **quy trình lặp 3 vòng** (Phác thảo $\\to$ Chẩn đoán $\\to$ Hoàn thiện).',
    },
    sections: [
      {
        id: 'sec-ai-c2-hinh-anh-ocr',
        heading: '1. Xử lí Hình ảnh, Mockup sản phẩm, Phục chế ảnh và Trích xuất OCR',
        body: 'AI Thị giác (Vision & Image Generation) mở ra $4$ ứng dụng thực tế nổi bật:\n- **Tạo Mockup sản phẩm**: Dựng hình ảnh sản phẩm mẫu chân thực (túi vải, bao bì, áo đồng phục) trước khi sản xuất thật để khảo sát thị hiếu và giảm rủi ro tồn kho.\n- **Phục chế ảnh cũ**: Làm nét, khử nhiễu xước và tô màu tự nhiên trong khi giữ nguyên bố cục và đường nét khuôn mặt.\n- **OCR (Optical Character Recognition)**: Nhận dạng chữ viết tay từ ảnh chụp sổ tay, hóa đơn và chuyển thẳng thành bảng dữ liệu (Excel/CSV).\n- **Tư duy ra lệnh vẽ 5 bước**: (1) **Vai trò** (nhiếp ảnh gia/họa sĩ) $\\to$ (2) **Chủ thể/Sản phẩm** $\\to$ (3) **Bối cảnh & ánh sáng** $\\to$ (4) **Kỹ thuật** (góc máy, tỉ lệ khung hình $16:9$ hay $9:16$) $\\to$ (5) **Phong cách** (Đồ họa 3D, Anime, Chân thực, Cổ điển).',
        callouts: [
          {
            kind: 'trap',
            title: 'Quên chỉ định tỉ lệ khung hình và ràng buộc giữ nguyên chủ thể',
            content: 'Nếu không nêu rõ tỉ lệ khung hình (`16:9` cho slide/video ngang, `9:16` cho video dọc), AI thường mặc định sinh ảnh vuông `1:1`. Khi phục chế ảnh hoặc gắn logo lên mockup, luôn ghi rõ yêu cầu **"giữ nguyên bố cục, khuôn mặt và chi tiết gốc"**.',
          },
        ],
        embeddedLabId: 'tin-10-he-thap-luc-phan-hex-mau-rgb',
      },
      {
        id: 'sec-ai-c2-video',
        heading: '2. Quy trình Ảnh sang Video (Image-to-Video) và Viết Motion Prompt',
        body: 'Thay vì sinh video trực tiếp từ chữ (dễ làm nhân vật biến dạng giữa các cảnh), quy trình chuyên nghiệp gồm $2$ bước: **Bước 1** tạo các ảnh khóa (Keyframe) nhất quán nhân vật $\\to$ **Bước 2** nạp ảnh vào mô hình tạo video kết hợp **Motion Prompt** mô tả chuyển động tinh tế của chủ thể, ánh sáng và góc máy (ví dụ: *"chớp mắt nhẹ, đầu hơi nghiêng, tia nắng chiếu xuống, hạt bụi sáng lơ lửng chậm rãi, camera đẩy chậm"*).',
        callouts: [
          {
            kind: 'tip',
            title: 'Bí quyết viết Motion Prompt mượt mà cho video ngắn $5\\text{ s}$',
            content: 'Chỉ mô tả **$1\\text{–}2$ chuyển động chính rõ ràng** thay vì nhồi nhét quá nhiều hành động hỗn loạn trong một cảnh ngắn $5\\text{ s}$; luôn tách câu chuyện thành các cảnh nối tiếp (Cảnh 1 $\\to$ Cảnh 2 $\\to$ Cảnh 3) để giữ mạch kể chuyện mạch lạc.',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp Quy trình viết Prompt tạo ảnh chuyên nghiệp 5 bước',
          prompt: 'Đặt đúng trình tự 5 thành phần khi thiết kế Prompt hình ảnh:',
          correctOrder: [
            '1. Vai trò (Nhiếp ảnh gia sản phẩm / Họa sĩ minh họa)',
            '2. Chủ thể / Sản phẩm chính cần làm nổi bật',
            '3. Bối cảnh, đồ trang trí và ánh sáng kể chuyện',
            '4. Thông số kỹ thuật (Góc máy, độ sâu trường ảnh, tỉ lệ khung hình)',
            '5. Phong cách nghệ thuật & Cảm xúc (Chân thực, Đồ họa 3D, Cổ điển...)',
          ],
        },
      },
      {
        id: 'sec-ai-c2-audio-tts',
        heading: '3. Sáng tạo Âm nhạc AI, Kỹ thuật Tiếng Việt, Giọng đọc TTS và Bản quyền',
        body: 'Trong sáng tạo âm thanh đa phương thức, người dùng điều khiển cấu trúc bài hát và giọng đọc tự nhiên bằng các kỹ thuật chuyên sâu:\n- **Cấu trúc bài hát (Meta-tags)**: Dùng thẻ `[Intro]`, `[Verse]`, `[Chorus]`, `[Outro]` để phân định đoạn dạo đầu, lời kể, điệp khúc và kết bài.\n- **Kỹ thuật tối ưu phát âm tiếng Việt**: Dùng dấu phẩy `,` để ngắt nhịp đúng cụm nghĩa; viết HOA để nhấn mạnh âm lượng ở điệp khúc; điều chỉnh phiên âm nhẹ cho từ khó đọc/kéo dài ngân nga.\n- **Quy trình lặp 3 vòng (Iteration)**: (1) **Phác thảo** sinh $2\\text{–}4$ phương án so sánh nhịp điệu $\\to$ (2) **Chẩn đoán** nghe kĩ lỗi phát âm, tempo, độ dày nhạc cụ $\\to$ (3) **Hoàn thiện** mở rộng hoặc phối lại để chốt bản cuối.',
        comparisonTable: {
          headers: ['Tiêu chí kiểm định giọng đọc TTS', 'Yêu cầu đạt chuẩn', 'Rủi ro cần tránh & Đạo đức bản quyền'],
          rows: [
            ['Phát âm (Articulation)', 'Rõ chữ, không nuốt âm, đúng dấu thanh tiếng Việt', 'Không dùng tên hoặc giả mạo giọng ca sĩ/người thật khi chưa có phép'],
            ['Ngắt nghỉ & Nhấn nhá', 'Ngắt đúng dấu câu, nhấn trọng âm từ khóa chính', 'Tránh câu quá dài không dấu phẩy khiến giọng đọc gấp gáp kiểu robot'],
            ['Tính ổn định & Chia sẻ', 'Âm lượng và tông giọng đồng đều suốt đoạn thu', 'Cẩn thận khi chia sẻ liên kết công khai vì dữ liệu đã lan truyền rất khó thu hồi'],
          ],
        },
        callouts: [
          {
            kind: 'intuition',
            title: 'Vì sao không bao giờ nên chốt ngay bản âm thanh/ảnh đầu tiên?',
            content: 'Vì AI đa phương thức hoạt động theo cơ chế sinh ngẫu nhiên có điều kiện, việc tạo $2\\text{–}4$ bản nháp trong vòng Phác thảo giúp bạn phát hiện lỗi ngắt nhịp hoặc sai chi tiết nhỏ, rồi tinh chỉnh dứt điểm ở vòng Chẩn đoán và Hoàn thiện.',
          },
        ],
      },
    ],
    workedExamples: [
      {
        id: 'ex-ai-c2-1',
        level: 'co_ban',
        title: 'Thiết kế Prompt 5 bước tạo ảnh Mockup túi vải học sinh',
        problem: 'Câu lạc bộ môi trường của trường muốn tạo ảnh Mockup cho mẫu túi vải màu be in họa tiết bảo vệ rừng trước khi đặt in $100$ chiếc. Hãy viết Prompt đầy đủ 5 bước.',
        steps: [
          {
            title: 'Bước 1: Xác định Vai trò và Chủ thể (Bước 1–2)',
            hint: 'Gán vai nhiếp ảnh gia sản phẩm, mô tả rõ màu vải và hình in.',
            detail: '*Vai trò*: Nhiếp ảnh gia chụp sản phẩm thương mại. *Chủ thể*: Một chiếc túi tote vải bố màu be có in hình minh họa rừng cây xanh và dòng chữ gọn gàng.',
          },
          {
            title: 'Bước 2: Thiết lập Bối cảnh và Thông số kỹ thuật (Bước 3–4)',
            hint: 'Chọn không gian gần gũi, ánh sáng tự nhiên và tỉ lệ khung hình phù hợp bài đăng.',
            detail: '*Bối cảnh*: Đặt trên bàn gỗ sáng cạnh vài cuốn sổ tay dưới ánh nắng sớm dịu nhẹ. *Kỹ thuật*: Góc chụp chính diện hơi chếch $15^\\circ$, xóa phông nhẹ, tỉ lệ khung hình `4:5`.',
          },
          {
            title: 'Bước 3: Chốt Phong cách (Bước 5)',
            hint: 'Chọn phong cách chân thực để khách hàng hình dung đúng sản phẩm thật.',
            detail: '*Phong cách*: Ảnh chụp chân thực (Realistic), sắc nét bề mặt sợi vải, tông màu ấm áp thân thiện môi trường.',
          },
        ],
        finalAnswer: 'Prompt đầy đủ 5 bước cho phép tạo ảnh mockup sát thực tế để khảo sát đặt trước và tránh tồn kho.',
      },
      {
        id: 'ex-ai-c2-2',
        level: 'van_dung',
        title: 'Áp dụng OCR số hóa sổ thu chi và kiểm tra độ chính xác bảng tính',
        problem: 'Một trang sổ tay viết tay ghi: `Táo: 5kg x 30k`, `Cam: 2kg x 25k`, `Lê: 4kg x 40k`. Hãy nêu quy trình dùng AI Vision OCR chuyển thành bảng dữ liệu có cột Thành tiền và tính tổng giá trị đơn hàng để kiểm chứng.',
        steps: [
          {
            title: 'Bước 1: Chụp ảnh rõ nét và viết Prompt trích xuất cấu trúc bảng',
            hint: 'Yêu cầu xuất đủ 4 cột: Mặt hàng, Số lượng (kg), Đơn giá (VNĐ), Thành tiền (VNĐ).',
            detail: 'Prompt: *"Đọc chính xác bảng chữ viết tay trong ảnh, xuất thành bảng CSV gồm 4 cột (Mặt hàng, SL, Đơn giá, Thành tiền) và đổi đơn vị `k` sang nghìn đồng; nếu chữ nào mờ hãy đánh dấu `[cần kiểm tra]`."* ',
          },
          {
            title: 'Bước 2: Tự tính kiểm chứng lại từng dòng số liệu',
            hint: 'Áp dụng nguyên tắc không tin mù quáng số liệu do AI OCR đọc ra.',
            detail: '- Táo: $5 \\cdot 30\\,000 = 150\\,000\\text{ đ}$.\n- Cam: $2 \\cdot 25\\,000 = 50\\,000\\text{ đ}$.\n- Lê: $4 \\cdot 40\\,000 = 160\\,000\\text{ đ}$.',
          },
          {
            title: 'Bước 3: Đối chiếu tổng cộng trước khi xuất sang bảng tính',
            hint: 'Cộng 3 khoản thành tiền.',
            detail: 'Tổng $= 150\\,000 + 50\\,000 + 160\\,000 = 360\\,000\\text{ đ}$. Khi đưa vào Excel/Sheets nên dùng công thức `=B2*C2` thay vì giá trị cứng.',
          },
        ],
        finalAnswer: 'Bảng 3 mặt hàng đã số hóa với tổng thành tiền chính xác là $360\\,000\\text{ VNĐ}$.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-ai-c2-1',
        kind: 'single_choice',
        question: 'Trong công cụ tạo nhạc AI theo chế độ tùy chỉnh (Custom Mode), các thẻ `[Intro]`, `[Verse]`, `[Chorus]`, `[Outro]` có tác dụng gì?',
        options: [
          'Tăng dung lượng tệp âm thanh lên gấp đôi',
          'Tự động sao chép giọng hát của ca sĩ nổi tiếng',
          'Chỉ dùng để trang trí văn bản, AI sẽ đọc to các từ đó thành lời hát',
          'Định hướng cấu trúc từng phần bài hát (dạo đầu, lời, điệp khúc, kết bài) cho mô hình AI',
        ],
        answerIndex: 3,
        optionExplanations: [
          'Sai: Các thẻ cấu trúc không làm thay đổi định dạng nén hay dung lượng theo cách đó.',
          'Sai: Không dùng để sao chép giọng ca sĩ thật và việc đó vi phạm bản quyền.',
          'Sai: Đặt trong ngoặc vuông `[...]` là Meta-tags điều khiển cấu trúc, không phải lời hát.',
          'Chính xác! Meta-tags giúp AI sắp xếp bố cục giai điệu và nhịp cao trào mạch lạc theo từng đoạn.',
        ],
      },
      {
        id: 'cp-ai-c2-2',
        kind: 'true_false_4',
        question: 'Xét các ứng dụng và nguyên tắc của AI Đa phương thức. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Ảnh Mockup sản phẩm giúp doanh nghiệp khảo sát nhu cầu và nhận đặt trước (Pre-order) để giảm rủi ro tồn kho.',
            isTrue: true,
            explanation: 'Đúng: Mockup mô phỏng trực quan sản phẩm trước khi bỏ chi phí sản xuất hàng loạt.',
          },
          {
            label: 'b',
            text: 'Công nghệ OCR thị giác cho phép trích xuất dữ liệu từ ảnh chụp ghi chép viết tay sang dạng bảng tính.',
            isTrue: true,
            explanation: 'Đúng: OCR (Optical Character Recognition) nhận diện ký tự từ hình ảnh thành văn bản/bảng có cấu trúc.',
          },
          {
            label: 'c',
            text: 'Trong quy trình sáng tạo âm nhạc AI, ta nên ghi thẳng tên ca sĩ nổi tiếng vào Prompt phong cách để AI nhái đúng giọng hát của họ.',
            isTrue: false,
            explanation: 'Sai: Vi phạm đạo đức và quyền sở hữu trí tuệ/giọng nói; chỉ nên mô tả thể loại nhạc, nhạc cụ và cảm xúc.',
          },
          {
            label: 'd',
            text: 'Quy trình 3 vòng (Iteration) khi tạo âm thanh gồm: Phác thảo nhiều bản nháp $\\to$ Chẩn đoán lỗi $\\to$ Hoàn thiện.',
            isTrue: true,
            explanation: 'Đúng: Lặp tinh chỉnh nhiều vòng là cách chắc chắn nhất để đạt chất lượng âm thanh mượt và rõ lời.',
          },
        ],
      },
      {
        id: 'cp-ai-c2-3',
        kind: 'short_answer',
        question: 'Công nghệ dùng AI thị giác để nhận dạng chữ in hoặc chữ viết tay trong ảnh và chuyển thành văn bản số gọi tắt bằng 3 chữ cái tiếng Anh là gì?',
        acceptedAnswers: ['OCR', 'ocr'],
        explanation: '**OCR** là viết tắt của *Optical Character Recognition* (Nhận dạng ký tự quang học).',
      },
      {
        id: 'cp-ai-c2-4',
        kind: 'matching',
        question: 'Ghép mỗi kỹ thuật AI Đa phương thức với ứng dụng thực tiễn tương ứng:',
        pairs: [
          { left: 'Mockup sản phẩm', right: 'Dựng ảnh mẫu chân thực để khảo sát thị trường trước khi in ấn' },
          { left: 'OCR Vision', right: 'Chuyển sổ ghi chép mua bán viết tay sang bảng dữ liệu Excel' },
          { left: 'Motion Prompt (Image-to-Video)', right: 'Tạo chuyển động ánh sáng, cử chỉ cho nhân vật từ ảnh khóa' },
          { left: 'TTS (Text-to-Speech)', right: 'Chuyển kịch bản văn bản thành giọng đọc thuyết minh tự nhiên' },
        ],
        explanation: 'Phối hợp nhịp nhàng Ảnh – Video – Âm thanh – Giọng đọc tạo nên chuỗi sản xuất đa phương thức hoàn chỉnh.',
      },
    ],
    flashcards: [
      { id: 'fc-ai-c2-1', front: '5 bước viết Prompt hình ảnh chuẩn gồm những gì?', back: '1) Vai trò $\\to$ 2) Sản phẩm/Chủ thể $\\to$ 3) Bối cảnh & ánh sáng $\\to$ 4) Kỹ thuật (góc máy, tỉ lệ) $\\to$ 5) Phong cách.', tag: 'Image Prompt' },
      { id: 'fc-ai-c2-2', front: '3 vòng của quy trình Iteration khi sản xuất âm thanh/nhạc AI?', back: '1) Phác thảo ($2\\text{–}4$ bản nháp) $\\to$ 2) Chẩn đoán (soi lỗi tempo, rõ chữ) $\\to$ 3) Hoàn thiện (Extend/Remix).', tag: 'Audio AI' },
      { id: 'fc-ai-c2-3', front: '4 tiêu chí kiểm định chất lượng giọng đọc TTS chuyên nghiệp?', back: 'Phát âm rõ chữ, ngắt nghỉ đúng cụm nghĩa, tông giọng ổn định không bị máy móc, nhấn đúng từ khóa.', tag: 'TTS' },
      { id: 'fc-ai-c2-4', front: 'Tại sao quy trình Image-to-Video thường tạo ảnh khóa trước rồi mới tạo video?', back: 'Để giữ ngoại hình nhân vật và bối cảnh nhất quán giữa các cảnh, sau đó chỉ điều khiển chuyển động bằng Motion Prompt.', tag: 'Video AI' },
    ],
    keyTakeaways: [
      'AI Đa phương thức kết nối liền mạch xử lí văn bản, hình ảnh (Mockup, Phục chế, OCR), video và âm thanh (Nhạc, TTS).',
      'Prompt hình ảnh mạnh luôn nêu đủ 5 yếu tố, đặc biệt không quên tỉ lệ khung hình và ràng buộc giữ nguyên chủ thể.',
      'Kỹ thuật Meta-tags, dấu câu ngắt nhịp và quy trình lặp 3 vòng giúp sản phẩm âm nhạc và giọng đọc tiếng Việt tự nhiên hơn hẳn.',
      'Luôn tuân thủ bản quyền: không mô phỏng giọng ca sĩ thật và kiểm soát quyền riêng tư khi chia sẻ tệp trực tuyến.',
    ],
    practiceExamTopic: 'AI Đa phương thức: Hình ảnh, Video, Âm nhạc và Giọng đọc',
    relatedLabIds: [
      'tin-10-he-thap-luc-phan-hex-mau-rgb',
      'tin-10-so-hoa-am-thanh-tan-so-lay-mau-nyquist',
      'tin-12-mang-no-ron-nhan-tao-perceptron-sigmoid',
    ],
  },
  {
    id: 'cur-tinhoc-12-nghien-cuu-du-lieu-thong-minh-xay-dung-ung-dung-ai',
    subject: 'tin_hoc',
    subjectLabel: 'Tin học',
    grade: 12,
    educationLevel: 'THPT',
    chapter: 'Trí tuệ nhân tạo ứng dụng',
    chapterOrder: 2,
    lessonOrder: 1,
    title: 'Nghiên cứu dữ liệu thông minh (Grounding & Citations) và Xây dựng ứng dụng AI',
    subtitle: 'Phân tích tài liệu bám nguồn có trích dẫn chống ảo giác, ẩn danh dữ liệu, sáng tạo ý tưởng bằng SCAMPER và đánh giá chéo ứng dụng AI',
    level: 'nang_cao',
    estimatedMinutes: 22,
    tags: ['Grounding', 'Citations', 'phân tích dữ liệu AI', 'SCAMPER', 'xây dựng ứng dụng AI', 'lớp 12'],
    warmup: {
      hookQuestion: 'Làm sao để một trợ lí AI phân tích $10$ tài liệu khảo sát dài hàng trăm trang, tóm tắt thành bảng số liệu và sơ đồ tư duy nhưng **tuyệt đối không được bịa thêm kiến thức ngoài tài liệu**?',
      realWorldContext: 'Giải pháp cốt lõi trong nghiên cứu dữ liệu hiện đại là cơ chế **Bám nguồn có trích dẫn (Grounding & Citations)**: khóa chặt AI vào tập tài liệu đầu vào đã kiểm chứng để mọi kết luận đều truy vết ngược được đến đúng trang nguồn. Kết hợp tư duy sáng tạo **SCAMPER** và đánh giá chéo (Peer Review), bạn có thể biến ý tưởng thành ứng dụng web hữu ích ngay từ bậc THPT.',
      quickTakeaway: 'Nghiên cứu thông minh tuân theo chuỗi **Nguồn $\\to$ Sổ ghi chú $\\to$ Bám nguồn (Grounding) $\\to$ Kết quả + Trích dẫn (Citations)**; phát triển ứng dụng AI kết hợp mô hình **SCAMPER**, quy tắc giới hạn phạm vi và **Peer Review 3 trụ cột**.',
    },
    sections: [
      {
        id: 'sec-ai-c3-grounding',
        heading: '1. Nghiên cứu dữ liệu bám nguồn (Grounding) và Quy trình 7 bước',
        body: 'Khác với trò chuyện mở tự do, các công cụ sổ ghi chú AI bám nguồn (như NotebookLM hoặc hệ thống RAG) chỉ tổng hợp câu trả lời dựa trực tiếp trên tập **Sources (Tài liệu nguồn)** bạn nạp vào, đồng thời gắn kèm **Citations (Trích dẫn nguồn)** trỏ về đúng đoạn văn bản gốc.\n\nQuy trình phân tích dữ liệu khoa học gồm **$7$ bước**: (1) Tạo sổ ghi chú $\\to$ (2) Xác định câu hỏi nghiên cứu $\\to$ (3) Nạp nguồn tin cậy (đã ẩn danh) $\\to$ (4) Trích xuất ý chính có trích dẫn $\\to$ (5) Tổ chức thành bảng dữ liệu (Data Table) $\\to$ (6) Xuất sang bảng tính xử lí định lượng $\\to$ (7) Kiểm chứng và rút kết luận. Từ nguồn đã nạp, ta còn có thể chuyển hóa linh hoạt thành **Sơ đồ tư duy (Mind Map)**, **Infographic dòng thời gian** hoặc **Bản tin âm thanh (Audio Overview)**.',
        callouts: [
          {
            kind: 'trap',
            title: 'Ba sai lầm kĩ thuật & học thuật cần tránh khi nghiên cứu với AI',
            content: '1) **Lỗi suy diễn vượt nguồn**: Rút ra kết luận không hề có cơ sở trong tài liệu đã nạp.\n2) **Lỗi cắt xén trích dẫn**: Tách câu khỏi ngữ cảnh làm sai lệch ý gốc của tác giả.\n3) **Hiểu nhầm đồng bộ dữ liệu**: Dữ liệu nguồn nạp vào là **bản sao tĩnh (Snapshot)** tại thời điểm tải lên — chỉnh sửa trên Google Sheets sau khi xuất KHÔNG tự động đồng bộ ngược vào sổ ghi chú AI!',
          },
          {
            kind: 'intuition',
            title: 'Ba tiêu chí chất lượng bắt buộc của nghiên cứu số',
            content: '**Tính truy vết (Traceability)** — mọi nhận định có citation; **Tính nhất quán** — dùng đúng $1$ hệ thuật ngữ xuyên suốt; **An toàn dữ liệu** — ẩn danh toàn bộ SĐT, địa chỉ, thông tin nhạy cảm trước khi nạp vào sổ ghi chú.',
          },
        ],
        embeddedWidget: {
          kind: 'sequence_order',
          title: 'Sắp xếp Quy trình 7 bước phân tích dữ liệu bám nguồn khoa học',
          prompt: 'Đặt đúng trình tự nghiên cứu dữ liệu có kiểm chứng bằng công cụ AI bám nguồn:',
          correctOrder: [
            '1. Tạo sổ ghi chú nghiên cứu mới theo chủ đề cụ thể',
            '2. Xác định rõ câu hỏi nghiên cứu và các tiêu chí cần trích xuất',
            '3. Làm sạch, ẩn danh thông tin nhạy cảm rồi nạp tài liệu nguồn',
            '4. Trích xuất thông tin kèm trích dẫn nguồn (Citations)',
            '5. Chuyển đổi dữ liệu phi cấu trúc thành Bảng dữ liệu (Data Table)',
            '6. Xuất sang bảng tính để thống kê, vẽ biểu đồ và kiểm chứng số liệu',
            '7. Đối chiếu nguồn gốc và viết kết luận nghiên cứu cuối cùng',
          ],
        },
      },
      {
        id: 'sec-ai-c3-scamper-app',
        heading: '2. Đột phá ý tưởng bằng Mô hình SCAMPER và Kiến trúc ứng dụng AI',
        body: 'Để xây dựng một ứng dụng AI giải quyết bài toán thực tiễn (như quản lí chi tiêu học sinh, thời khóa biểu thông minh hay trợ lí hướng nghiệp), ta dùng khung tư duy **SCAMPER** biến đổi ý tưởng cũ thành sản phẩm sáng tạo mới theo $7$ hướng:\n- **S (Substitute — Thay thế)**, **C (Combine — Kết hợp)**, **A (Adapt — Thích nghi)**, **M (Modify — Điều chỉnh/Mở rộng)**, **P (Put to another use — Đổi mục đích dùng)**, **E (Eliminate — Loại bỏ thừa)**, **R (Reverse — Đảo ngược/Sắp xếp lại)**.\n\nKhi đóng gói thành ứng dụng web, cần định rõ: **Luồng dữ liệu** (ví dụ lưu vào **bộ nhớ cục bộ trình duyệt**), **Bộ não xử lí** (công thức Prompt rõ ràng kiểu *Identity-First*: giữ nguyên dữ liệu lõi + tham số bối cảnh $\\to$ đầu ra chuẩn), và **Điều kiện dừng / kiểm tra đầu vào** (chặn giá trị âm, rỗng hoặc câu hỏi ngoài phạm vi).',
        comparisonTable: {
          headers: ['Chữ cái SCAMPER', 'Câu hỏi gợi mở thiết kế ứng dụng', 'Ví dụ áp dụng thực tế'],
          rows: [
            ['**S** – Substitute', 'Có thể thay công đoạn thủ công nào bằng AI?', 'Thay nhập tay hóa đơn bằng chụp ảnh OCR tự phân loại chi tiêu'],
            ['**C** – Combine', 'Kết hợp 2 tính năng nào tạo giá trị mới?', 'Gộp Thời khóa biểu + Gợi ý ôn tập tự động trước ngày thi'],
            ['**E** – Eliminate', 'Bỏ bớt bước rườm rà nào để gọn nhất?', 'Bỏ bảng nhập dài dòng, chỉ giữ $3$ trường thiết yếu trên di động'],
            ['**R** – Reverse', 'Đảo ngược vai trò người dùng – hệ thống ra sao?', 'Thay vì học sinh hỏi AI, AI đóng vai giám khảo hỏi ngược học sinh'],
          ],
        },
        embeddedLabId: 'tin-12-hoc-may-gradient-descent-hoi-quy-tuyen-tinh',
      },
      {
        id: 'sec-ai-c3-peer-review',
        heading: '3. Đánh giá chéo (Peer Review) và Kiểm soát lỗi khi dựng ứng dụng AI',
        body: 'Một ứng dụng AI sinh ra từ câu lệnh đầu tiên hiếm khi hoàn hảo ngay lập tức. Quy trình **Đánh giá chéo (Peer Review)** kiểm định sản phẩm trên $3$ trụ cột bắt buộc:\n1. **Kiểm tra Logic & Biên lỗi**: Các phép tính có chính xác không? Nhập số âm (như tiền chi `-50000` hay điểm `-2`), chuỗi rỗng hoặc ký tự lạ có làm treo ứng dụng không?\n2. **Thẩm mĩ & Khả năng sử dụng**: Bố cục rõ ràng, dễ nhìn trên cả màn hình máy tính và điện thoại (Responsive) không?\n3. **Tư duy phản biện & Giới hạn phạm vi**: Đã đặt giới hạn phạm vi rõ ràng (điều kiện dừng) để ứng dụng không phình to quá mức khó bảo trì hay chưa?',
        callouts: [
          {
            kind: 'tip',
            title: 'Nguyên tắc vàng khi viết Prompt tạo ứng dụng nhỏ',
            content: 'Luôn chia nhỏ yêu cầu thành từng mô-đun rõ ràng: (1) Danh sách tính năng cốt lõi tối thiểu (MVP), (2) Quy tắc kiểm tra dữ liệu đầu vào hợp lệ (`so_tien > 0`), (3) Cách lưu trạng thái vào bộ nhớ cục bộ trình duyệt, và (4) Yêu cầu không thêm tính năng ngoài danh sách.',
          },
        ],
        embeddedWidget: {
          kind: 'concept_matcher',
          title: 'Ghép mỗi vấn đề khi xây dựng ứng dụng AI với giải pháp kĩ thuật đúng',
          pairs: [
            { left: 'Ứng dụng mất hết dữ liệu chi tiêu sau khi tải lại trang', right: 'Lưu và khôi phục trạng thái bằng bộ nhớ cục bộ trình duyệt' },
            { left: 'Người dùng nhập số tiền âm làm sai tổng chi tiêu', right: 'Bổ sung kiểm tra dữ liệu đầu vào (`input validation`) chặn số $\\le 0$' },
            { left: 'Dự án phình to quá phức tạp, chạy lỗi liên tục', right: 'Đặt điều kiện dừng và giới hạn phạm vi tính năng cốt lõi rõ ràng' },
            { left: 'Trợ lí nghiên cứu đưa ra kết luận không có trong tài liệu', right: 'Bật chế độ bám nguồn (Grounding) và yêu cầu trích dẫn Citations' },
          ],
        },
      },
    ],
    workedExamples: [
      {
        id: 'ex-ai-c3-1',
        level: 'co_ban',
        title: 'Phát hiện và xử lí rủi ro bảo mật dữ liệu trước khi nạp vào sổ ghi chú AI',
        problem: 'Nhóm học sinh khảo sát $60$ bạn về lượng rác thải nhựa trong trường. Bảng dữ liệu thô có các cột: `Họ và tên`, `Số điện thoại`, `Lớp`, `Số chai nhựa/tuần`, `Thói quen mang bình cá nhân`. Trước khi nạp vào công cụ AI phân tích, nhóm cần làm gì?',
        steps: [
          {
            title: 'Bước 1: Rà soát các trường chứa dữ liệu định danh cá nhân (PII)',
            hint: 'Tìm những cột có thể định danh trực tiếp cá nhân nhưng không phục vụ thống kê.',
            detail: 'Cột `Họ và tên` và `Số điện thoại` là dữ liệu cá nhân nhạy cảm, hoàn toàn không cần thiết để phân tích thói quen dùng chai nhựa theo lớp.',
          },
          {
            title: 'Bước 2: Ẩn danh hóa dữ liệu (Anonymization)',
            hint: 'Xóa bỏ cột SĐT và thay Họ tên bằng mã ẩn danh như `HS001..HS060`.',
            detail: 'Chỉ giữ lại `Mã ẩn danh`, `Lớp`, `Số chai nhựa/tuần`, `Thói quen mang bình cá nhân` rồi mới nạp nguồn.',
          },
          {
            title: 'Bước 3: Yêu cầu xuất bảng tổng hợp kèm trích dẫn và kiểm chứng',
            hint: 'Đối chiếu lại tổng số bản ghi ($60$) và công thức trung bình trên bảng tính.',
            detail: 'Kiểm tra tổng số mẫu đúng bằng $60$ và không suy diễn nguyên nhân ngoài dữ liệu khảo sát.',
          },
        ],
        finalAnswer: 'Xóa cột `Số điện thoại`, thay `Họ và tên` bằng mã ẩn danh `HS001–HS060` trước khi nạp nguồn và kiểm chứng lại số liệu trên bảng tính.',
      },
      {
        id: 'ex-ai-c3-2',
        level: 'van_dung',
        title: 'Viết Prompt đặc tả ứng dụng "Quản lí chi tiêu học sinh" vượt qua bài kiểm tra Peer Review',
        problem: 'Thiết kế bộ yêu cầu (Prompt đặc tả) xây dựng ứng dụng web quản lí chi tiêu học sinh theo 4 danh mục (`Ăn uống`, `Học tập`, `Di chuyển`, `Giải trí`), đảm bảo lưu dữ liệu bền vững và không gặp lỗi biên.',
        steps: [
          {
            title: 'Bước 1: Xác định phạm vi cốt lõi và cấu trúc dữ liệu (Điều kiện dừng)',
            hint: 'Giới hạn gọn trong 3 chức năng: Thêm khoản chi, Xem danh sách & Tổng chi theo danh mục, Xóa khoản chi.',
            detail: 'Mỗi khoản chi gồm: `danh_muc`, `so_tien` (VNĐ), `ghi_chu`, `ngay`. Dữ liệu lưu tự động vào bộ nhớ cục bộ trình duyệt.',
          },
          {
            title: 'Bước 2: Quy định chặt chẽ kiểm tra đầu vào (Edge Cases)',
            hint: 'Xử lí số âm, số `0`, bỏ trống số tiền hoặc nhập chữ.',
            detail: 'Yêu cầu hệ thống chỉ chấp nhận `so_tien` là số nguyên dương ($> 0$); nếu sai hiển thị cảnh báo thân thiện thay vì cộng sai vào tổng.',
          },
          {
            title: 'Bước 3: Chạy kiểm định Peer Review 3 trụ cột',
            hint: 'Kiểm tra Logic tính tổng, Giao diện mobile responsive và Khả năng lưu sau khi F5.',
            detail: 'Thử thêm 2 khoản (`25000` Ăn uống + `40000` Học tập $\\to$ Tổng `65000`), thử nhập `-10000` (bị chặn), tải lại trang vẫn giữ đúng `65000`.',
          },
        ],
        finalAnswer: 'Đặc tả rõ phạm vi MVP, lưu bộ nhớ cục bộ trình duyệt, chặn đầu vào âm/rỗng và đạt cả 3 tiêu chí Peer Review.',
      },
    ],
    checkpoints: [
      {
        id: 'cp-ai-c3-1',
        kind: 'single_choice',
        question: 'Trong công cụ nghiên cứu tài liệu bám nguồn như NotebookLM, khái niệm **"Bản sao tĩnh" (Snapshot)** của nguồn dữ liệu có ý nghĩa gì?',
        options: [
          'Tài liệu sau khi nạp sẽ tự động cập nhật tức thì mỗi khi bạn sửa tệp trên máy tính',
          'Hệ thống lưu trạng thái của tài liệu tại đúng thời điểm tải lên; thay đổi sau đó ở bên ngoài không tự đồng bộ ngược',
          'AI chỉ đọc duy nhất trang đầu tiên của tài liệu',
          'Tài liệu bị khóa cứng và không thể dùng để sinh bảng dữ liệu',
        ],
        answerIndex: 1,
        optionExplanations: [
          'Sai: Bản sao tĩnh không tự đồng bộ hai chiều với tệp chỉnh sửa sau đó.',
          'Chính xác! Nếu tài liệu gốc hoặc Google Sheets được chỉnh sửa sau khi xuất/nạp, cần cập nhật lại nguồn một cách chủ động.',
          'Sai: Hệ thống lập chỉ mục toàn bộ tài liệu đã tải lên.',
          'Sai: Vẫn trích xuất bảng, sơ đồ tư duy và citations bình thường.',
        ],
      },
      {
        id: 'cp-ai-c3-2',
        kind: 'true_false_4',
        question: 'Xét quy trình nghiên cứu dữ liệu thông minh và phát triển ứng dụng AI. Đánh giá 4 phát biểu:',
        statements: [
          {
            label: 'a',
            text: 'Cơ chế bám nguồn (Grounding) kết hợp trích dẫn (Citations) giúp tăng tính truy vết và giảm mạnh nguy cơ ảo giác thông tin.',
            isTrue: true,
            explanation: 'Đúng: Người nghiên cứu có thể bấm kiểm tra ngay đoạn nguồn gốc của từng nhận định.',
          },
          {
            label: 'b',
            text: 'Trong mô hình tư duy sáng tạo SCAMPER, chữ **C** đại diện cho **Combine** (Kết hợp các yếu tố/tính năng tạo giá trị mới).',
            isTrue: true,
            explanation: 'Đúng: SCAMPER = Substitute, Combine, Adapt, Modify, Put to other uses, Eliminate, Reverse.',
          },
          {
            label: 'c',
            text: 'Khi xây dựng ứng dụng quản lí học tập với AI, không cần kiểm tra trường hợp người dùng nhập điểm âm hoặc để trống vì AI luôn tự xử lí hết.',
            isTrue: false,
            explanation: 'Sai: Thiếu kiểm tra dữ liệu đầu vào (input validation) là nguyên nhân phổ biến gây sai lệch thống kê và treo ứng dụng.',
          },
          {
            label: 'd',
            text: 'Trước khi nạp bảng khảo sát học sinh lên công cụ phân tích AI, cần ẩn danh số điện thoại và địa chỉ cá nhân.',
            isTrue: true,
            explanation: 'Đúng: Bảo vệ quyền riêng tư là nguyên tắc an toàn dữ liệu bắt buộc.',
          },
        ],
      },
      {
        id: 'cp-ai-c3-3',
        kind: 'short_answer',
        question: 'Mô hình tư duy đột phá ý tưởng bằng 7 cách biến đổi sản phẩm cũ thành mới (Thay thế, Kết hợp, Thích nghi, Điều chỉnh, Đổi công dụng, Loại bỏ, Đảo ngược) có tên viết tắt tiếng Anh gồm 7 chữ cái là gì?',
        acceptedAnswers: ['SCAMPER', 'scamper'],
        explanation: '**SCAMPER** là viết tắt của *Substitute – Combine – Adapt – Modify – Put to another use – Eliminate – Reverse*.',
      },
      {
        id: 'cp-ai-c3-4',
        kind: 'matching',
        question: 'Ghép mỗi khái niệm trong nghiên cứu & xây dựng ứng dụng AI với đúng vai trò:',
        pairs: [
          { left: 'Grounding + Citations', right: 'Khóa câu trả lời bám sát tài liệu gốc và truy vết được trích dẫn' },
          { left: 'Mô hình SCAMPER', right: 'Khung 7 góc nhìn sáng tạo để cải tiến ý tưởng sản phẩm' },
          { left: 'Bộ nhớ cục bộ trình duyệt', right: 'Lưu bền vững dữ liệu ứng dụng web cục bộ ngay trên thiết bị' },
          { left: 'Peer Review (3 trụ cột)', right: 'Đánh giá chéo Logic, Thẩm mĩ giao diện và Tư duy phản biện' },
        ],
        explanation: 'Kết hợp phân tích bám nguồn, sáng tạo SCAMPER và kiểm định Peer Review tạo nên sản phẩm AI có độ tin cậy cao.',
      },
    ],
    flashcards: [
      { id: 'fc-ai-c3-1', front: 'Chuỗi 4 bước cốt lõi của nghiên cứu dữ liệu bám nguồn với AI?', back: '**SOURCE (Nguồn) $\\to$ NOTEBOOK (Sổ ghi chú) $\\to$ GROUNDING (Bám nguồn) $\\to$ OUTPUT + CITATIONS (Kết quả có trích dẫn)**.', tag: 'Grounding' },
      { id: 'fc-ai-c3-2', front: 'Ý nghĩa 7 chữ cái trong mô hình sáng tạo SCAMPER?', back: '**S**ubstitute (Thay thế), **C**ombine (Kết hợp), **A**dapt (Thích nghi), **M**odify (Điều chỉnh), **P**ut to other uses (Đổi công dụng), **E**liminate (Loại bỏ), **R**everse (Đảo ngược).', tag: 'SCAMPER' },
      { id: 'fc-ai-c3-3', front: '3 trụ cột của quy trình Peer Review ứng dụng AI?', back: '1) Kiểm tra Logic & xử lí đầu vào lỗi, 2) Thẩm mĩ & responsive mobile, 3) Tư duy phản biện & tinh chỉnh prompt.', tag: 'Peer Review' },
      { id: 'fc-ai-c3-4', front: 'Tại sao cần đặt "Điều kiện dừng" khi nhờ AI xây dựng ứng dụng?', back: 'Để giới hạn phạm vi tính năng vừa đủ chạy ổn định (MVP), tránh ứng dụng phình quá phức tạp gây lỗi khó sửa.', tag: 'Thiết kế App' },
    ],
    keyTakeaways: [
      'Luôn sử dụng cơ chế bám nguồn (Grounding) có Citations và ẩn danh dữ liệu cá nhân khi nghiên cứu tài liệu bằng AI.',
      'Chú ý đặc tính bản sao tĩnh (Snapshot): chỉnh sửa ở bảng tính đã xuất không tự động đồng bộ ngược về nguồn.',
      'Vận dụng mô hình SCAMPER để biến đổi và tối ưu ý tưởng trước khi đặc tả xây dựng ứng dụng AI.',
      'Kiểm định sản phẩm bằng Peer Review 3 trụ cột và luôn kiểm tra các tình huống đầu vào biên (âm, rỗng, sai kiểu).',
    ],
    practiceExamTopic: 'Nghiên cứu dữ liệu thông minh và Xây dựng ứng dụng AI',
    relatedLabIds: [
      'tin-12-hoc-may-gradient-descent-hoi-quy-tuyen-tinh',
      'tin-12-mang-no-ron-nhan-tao-perceptron-sigmoid',
      'tin-11-tim-kiem-heuristic-a-star-ban-do',
    ],
  },
];
