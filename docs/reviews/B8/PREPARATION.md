# B8 · Rà độc lập trước khi làm báo cáo cơ bản và xuất Excel

24/12/2026 · Opus 5.6, người rà độc lập · [Quy tắc](../../specs/B8_REPORT.md)

Đã đối chiếu X01–X06 với B8-C1 trong lộ trình, F12, T04, J11–J14, V04, W01–W06, và mã trong `platform/b3`, `platform/b7` tại 82f31bc, gồm màn hình Giờ máy của chặng 2.

Cách làm được chọn:

- Một câu truy vấn đọc hết phiếu, lịch, lịch sử hoàn tất và trạng thái nén của các sổ, rồi đóng giao dịch. Máy chủ tính lần lượt từng sổ bằng `platform/b7`, nhường máy sau mỗi sổ, rồi kiểm lại đăng nhập trong giao dịch thứ hai. Giữ một giao dịch suốt lúc tính sẽ giữ khóa tài khoản, làm đăng xuất hoặc khóa tài khoản phải đợi.
- Không thêm tiến trình tính riêng, bảng tổng hợp hay bộ nhớ đệm, vì chưa cần để đạt mức đo.
- Trình duyệt tạo tệp Excel từ trả lời đang hiện. Không cần gói mới và không có lần đọc thứ hai để ra số khác.
- Một chặng. Phần máy chủ là một đường đọc, phần tính đã có sẵn.

Số đo ngoài dự án, chạy một mình, máy phát triển cắm điện, PostgreSQL trong Docker. 200 xe, 5.000 phiếu, có một người gửi lượt Checklist liên tục qua ứng dụng thật:

| Sổ | Khoảng xem | Đọc | Tính | Máy tính bị giữ lâu nhất | Lượt ghi chậm nhất |
|---|---|---|---|---|---|
| 1 năm, kỳ mở | 1 tháng | 0,1 giây | 1,4 giây | 23 ms | 184 ms |
| 1 năm, chốt hết | 1 năm | 0,3 giây | 2,9 giây | 39 ms | 101 ms |
| 5 năm, chốt hết | 1 tháng | 1,0 giây | 8,5 giây | 97 ms | 174 ms |
| 5 năm, chốt hết | 1 năm | 1,2–1,6 giây | 10,6–14,8 giây | 208 ms | 558 ms |

- Bản đo là chương trình riêng, chưa phải đường của ứng dụng. Phép tính một sổ chạy chậm gấp khoảng hai lần khi máy dùng pin: 1 năm chốt hết, 200 xe là 6,6 giây so với 3,2 giây. Vì vậy chọn mức 10 giây cho bài đo và 30 giây cho lúc chạy.
- Sổ 5 năm có dấu thay đồng hồ ở giữa, 364 đề nghị trong năm: dưới 0,1 giây một sổ. Bộ nhớ của bản đo cao nhất khoảng 370 MB.
- Tệp thử 5.000 phiếu tạo trong 0,1–0,2 giây bằng Node, 195 KB. Excel có sẵn mở được, `=1+1` là chữ, mã `001` còn nguyên, 23:59:59.999 ngày 31/12 vẫn là ngày 31/12, `_x0041_` không bị đổi. openpyxl đọc đúng kiểu ô.

Đã sửa trong đặc tả:

- X01: ranh giới ngày chính xác, ngày đầu không ở tương lai, chọn được xe đã rời đi, kiểm lại đăng nhập sau khi tính.
- X02: định nghĩa đủ bốn số. Thêm "còn mở từ trước" để các số tự cân. Trạng thái và người xử lý là của lúc xem, khác với "còn mở lúc hết khoảng".
- X02: thời gian theo F12 bỏ phiếu chưa đóng, nên xe đang có phiếu mở cả tháng sẽ hiện 0. Nay tên cột nói rõ, có số phiếu chưa tính bên cạnh, và ghi "Chưa tính" khi chỉ có phiếu chưa đóng.
- X03: kỳ thuộc khoảng theo ngày cuối. Mỗi lần xe ở nơi này là một dòng. Dùng "Chưa hiện tổng giờ" như trang Kỳ giờ máy, vì không phải lý do nào cũng cần đối soát. Bỏ tổng giờ mọi xe, vì gần như luôn thiếu một xe.
- X04: chỉ đếm lần đóng phiếu gắn lịch. Ngày gốc khi lập lịch và khi chuyển xe cũng nằm trong lịch sử, tính vào sẽ thành việc không có thật. Bỏ cột chỉ số vì luôn trống. Các nhóm tình trạng chồng nhau nên không cộng.
- X05: nơi tạo tệp, cách giữ chữ, ký tự lạ, giờ sát nửa đêm và ngày trước 1900.
- X06: mức thời gian và lời báo. Thu hẹp khoảng ngày gần như không giảm thời gian tính giờ máy, chỉ chọn một xe mới giảm.
- Bằng chứng: thêm các ca biên trên và cách chia bài thử thành tệp độc lập.

Còn lại:

- Thời gian lập báo cáo tăng theo số năm ghi. Sau vài năm với 200 xe, báo cáo mọi xe mất khoảng 10–15 giây và có thể chạm giới hạn trên máy chậm hơn. Khi đó mới cần lưu sẵn số theo tháng.
- B8-C1 vẫn mở: chưa đối chiếu V1, chưa có KPI, hư hỏng lặp, báo cáo theo nhóm.
- Bốn điều hỏi chủ dự án khi thử cuối, tạm dùng cách ghi sau: phiếu chưa đóng có tính vào thời gian không (tạm không, đếm riêng), thời gian hiện theo giờ hay phút (tạm theo giờ), khoảng tối đa 366 ngày có đủ không (tạm đủ), và mẫu báo cáo đang nộp có cột nào còn thiếu (tạm dùng các cột đã nêu).

Giới hạn: chỉ rà tài liệu, mã và bản đo riêng. Chưa chạy bài thử ứng dụng, chưa đo trang trong Chrome hay hai báo cáo cùng lúc. Chưa thử trên Linux hay GitHub.

Quyết định: chấp nhận X01–X06 theo đặc tả đã sửa, một chặng, thực hiện sau khi ghi nhận quyền và kiểm tra trước giao đạt. Không đóng B8, B6, B7 hay sản phẩm.
