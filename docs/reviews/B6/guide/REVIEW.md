# B6 · Rà độc lập chọn theo tên và trang tổng quan của quản lý (V01–V04)

Risk: R2
Worker: Sonnet, nhóm thực hiện
Reviewer: Opus 5.6, rà độc lập

24/12/2026 · [Quy tắc](../../../specs/B6_GUIDE.md) · Mẫu tự tạo, 127.0.0.1, một máy Windows, PostgreSQL trong Docker, Chrome.

## Kết luận

ACCEPTED sau các sửa đổi dưới đây. Trên mã cuối, `python -B tests/run_all.py --jobs 3` cho kết quả 38 passed, 0 failed trong 17,3 phút. Mã băm của toàn bộ mã và bài thử trước và sau lần chạy giống nhau. Không tìm thấy lỗi mức cao hay trung bình trong mã ứng dụng. Không đóng B6 hay sản phẩm.

## Đã tìm và sửa

1. Mức thấp: sau khi mất phản hồi và tải lại danh sách, mẫu giao xe vẫn còn nguyên và nút Giao xe vẫn bấm được. Bấm lần nữa tạo lượt thứ hai giống hệt, thu hồi một lượt thì người nhận vẫn còn quyền theo lượt kia. Nay trang so với danh sách, nếu đã có lượt sắp tới hoặc đang hiệu lực trùng người, xe, giờ và lý do thì khóa nút và nói đã có, không cần giao lại.
2. Mức thấp: từ Tổng quan tới một đề nghị trên màn hình 390 px, các nút bị mờ mà ô lý do nằm phía trên, ngoài tầm nhìn. Nay dòng trạng thái nói nhập lý do ở đầu trang để bật các nút.
3. Mức thấp, chỉ ở bài thử: bỏ điều kiện "cùng nơi" khi lấy tên thì bài thử vẫn đạt. Mã ứng dụng đúng. Đã thêm người nơi khác có cùng mã thành viên.
4. Mức thấp, chỉ ở bài thử: việc đưa mục đích vào tầm nhìn mới kiểm ở 390 px. Đã thêm bốn ca ở 1200 px.

Tệp đã sửa: `platform/b3/web/grant/GrantPage.tsx`, `platform/b3/web/life/LifePage.tsx`, `tests/b6/guide.test.mjs`, `tests/b6/guide_ui.test.mjs`. Mục tiêu, thiết kế, phạm vi và quyền không đổi.

## Đã kiểm

- Đọc toàn bộ thay đổi, đối chiếu V01–V04 và bảng ca thử.
- 28 bài mới đạt, trước và sau khi sửa. Năm chỗ sửa trong `app.test.mjs` đúng phần được phép, không bỏ điều đang kiểm.
- Chạy bản đã ghi Git và bản mới trên cùng cơ sở dữ liệu, so 13 đường đọc với năm tài khoản: mọi trường cũ còn đủ và cùng giá trị. Vận hành không nhận thêm gì. Kỹ thuật chỉ nhận thêm phần tên, ở mẫu này là tên của chính mình.
- Làm hỏng thử 32 quy tắc trong bản sao riêng: 31 bị bài thử phát hiện, gồm một kiểu lúc đầu lọt ở mục 3. Kiểu còn lại bỏ điều kiện nơi trong truy vấn đề nghị, kết quả không đổi vì bước chia nhóm xét lại nơi. Bản không làm hỏng vẫn đạt.
  - Số liệu: đúng hạn, phiếu cần đối soát, 30 ngày, 10% giờ có số lẻ và mốc từ lần xác nhận, ngày Việt Nam, xe đã rời, hai chiều đề nghị, phiếu và lịch nơi khác, một ảnh chụp dữ liệu, kiểm lại phiên.
  - Người và quyền tạm: tập người được chọn, tên theo vai và theo nơi, các biên trạng thái, xe không còn hoạt động.
  - Màn hình: trả lời muộn, tải lại khi quay về, bỏ lựa chọn cũ, mục không còn, múi giờ máy, gửi lại, danh sách xe của vận hành.
- Tổng quan với 3.000 lịch trả lời trong 0,19 giây, một lần đo.
- Xem 12 ảnh màn hình, ở cả 390 px và 1200 px: chữ dễ hiểu, không tràn, không hiện mã nội bộ.
- Đọc mã: tổng quan chỉ tải khi mở, khi quay lại cửa sổ và khi bấm nút, không tải lặp, và không có ô nhập nên không mất nội dung. Làm mới xe của vận hành không đụng tới nháp, ảnh hay mô tả.

## Quyết định về các điểm được hỏi

1. Máy chủ còn nhận đổi tên, khóa, mở khóa, đặt lại mật khẩu cho người vừa ngừng làm: chấp nhận. Ứng dụng chưa có chỗ nào cho nhân viên ngừng làm, chỉ sửa thẳng cơ sở dữ liệu mới xảy ra. Người đã ngừng không đăng nhập được dù mở khóa. Khóa thêm là việc nên cho phép. Khi có chức năng cho nghỉ việc thì phải chặn ba việc còn lại.
2. Gửi lại sau khi mất phản hồi: đúng V03 về chữ nhưng dễ tạo lượt trùng, đã sửa ở mục 1.
3. Tầm nhìn mới kiểm ở 390 px: đã thêm ca máy tính ở mục 4.
4. Ô ngày giờ theo ngôn ngữ trình duyệt: chấp nhận. Đây là ô có sẵn của trình duyệt, giá trị gửi đi vẫn là giờ Việt Nam. Danh sách luôn hiện ngày trước tháng.
5. Quản lý mẫu hiện `A-M`: chấp nhận, đúng V01 khi thiếu tên.

## Giới hạn còn lại

- Chặn lượt trùng ở mục 1 là ở trang, không ở máy chủ. Hai quản lý cùng giao, hoặc lượt đầu ghi xong sau khi danh sách đã tải lại, vẫn có thể trùng. Muốn chặn hẳn cần khóa gửi lại ở máy chủ.
- Quay về cửa sổ có thể gửi hai lượt tải liền nhau, chỉ lượt mới nhất được hiện.
- Quay lại Tổng quan phải mở lại nhóm vừa xem. Danh sách lượt giao giữ cả lượt đã hết, sẽ dài dần.
- Đầu trang còn hiện mã của chính người đăng nhập, không kèm tên.
- Ngưỡng 30 ngày và 10% là giả định thử, chờ chủ dự án chỉnh.
- Chưa chạy trên Linux, GitHub, điện thoại thật hay trình duyệt khác Chrome.

Không khẳng định: dùng dữ liệu thật, HTTPS, mở cổng ra mạng, phát hành, đóng B6-C1 hay B6-C2.
