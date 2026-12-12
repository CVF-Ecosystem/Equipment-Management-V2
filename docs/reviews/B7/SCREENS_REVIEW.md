# B7-C1 · Rà độc lập màn hình Checklist

13/12/2026 · b6review · Nền 08206a7 · [Màn hình](../../specs/B7_CHECKLIST_SCREENS.md) · [Dữ liệu hiển thị](../../specs/B7_SCREEN_FIELDS.json) · [Ví dụ giao tiếp](../../specs/B7_CHECKLIST_API.json)

**Đề nghị nhận bản thiết kế V1–V5 và Q1–Q6.** Đối chiếu bằng mã, đủ 31 mã ví dụ, mỗi mã xuất hiện một lần trong bảng và đúng thao tác. Cả tám mẫu bổ sung thuộc thao tác đọc có quyền tương ứng trong [ma trận](../../specs/B7_CHECKLIST_API.md).

- V1–V5 giữ phạm vi xe được giao theo [B5](../../specs/B5_IDENTITY.md). Người vận hành ghi khi nguồn nội bộ cho phép. Gửi lại phải giữ khóa và nội dung, kiểm quyền lại. Nhận S1 chưa có nghĩa đã tính giờ. Khi mất quyền phải xóa dữ liệu cũ kể cả trong hộp thoại.
- Q1–Q5 tách quản lý mẫu và nguồn khỏi quyền gửi lượt. Khoảng nguồn nối tại 08 giờ. Hai ứng viên A và B không được ưu tiên theo thứ tự nhận. M1 liên kết đúng kỳ D1, chặn chốt khi chưa xác nhận. Thiếu mốc khác với thay đồng hồ. Ngưỡng cảnh báo là trên 25 giờ.
- Q6 khớp [K06b](../../specs/B7_K06B.json). Hai mẫu đều có đúng R1–R5, người và giờ chốt, các kỳ 10 và 17 giờ. P1 hết hiệu lực. P2 bản 1 đề nghị thay 10 bằng 8, nếu duyệt được 25. Khi bác P2 giữ hai kỳ, ghi người, giờ và lý do, không cho duyệt tiếp. Tổng vẫn ẩn và cảnh báo còn hiệu lực.

Chỉ rà hồ sơ và phần trích dữ liệu. Chưa thử quyền trên máy chủ, cách xóa dữ liệu khi mất quyền, màn hình hẹp, bàn phím hoặc trình đọc màn hình. Các phần này cần kiểm tra khi có ứng dụng. B6 P01–P04 còn mở, chưa giao xây dựng B7.
