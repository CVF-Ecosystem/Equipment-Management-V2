# B7-C1 · Bàn giao xe và xác nhận thay đồng hồ

16/12/2026 · [Phạm vi tại 993cd0f](../../../work_orders/B7_HANDOVER_LOCAL.md) · [Mô hình](../../../../platform/b7/handover.mts) · [Ca thử](../../../../tests/b7/handover.test.mjs) · [Rà độc lập](REVIEW.md)

## K07 · Bàn giao xe 001 lúc 08:00

NV01 mở mẫu trước bàn giao. Đến 08:00, người này không còn được gửi, lấy kết quả cũ hoặc xem lại lượt qua trang đang mở, kể cả tự khai còn được giao xe. NV02 được ghi từ lúc nhận xe. Quản lý tại nơi lập xem lịch sử và công bố mẫu nhưng không được ghi thay. Người khác đơn vị, quản trị và kỹ thuật viên không được ghi.

Bản đầu 4c6b24c đạt 32/32 mỗi múi giờ. Khi thử thêm đúng thời điểm chuyển ca, NV02 gửi được lượt phát sinh sớm hơn 1 ms. Xem [bàn giao đầu](first/worker-return.json) và lịch sử xử lý trong báo cáo rà độc lập.

## K08 · Giờ đã chạy và chỉ số mới

| Dữ liệu | Kết quả |
|---|---|
| Chưa có mốc đầu | Không có số giờ để cộng |
| 125 → 4 → 6 | Vẫn chờ quản lý xác nhận, không tính giờ âm |
| Xác nhận bản 2 lên 3 | Giữ riêng 7.000 giờ đã chạy và mốc mới 6.000, lưu người, lý do và phiên bản |
| 6 → 9 → 1 | Tính thêm 3.000 giờ rồi chờ xác nhận lần hai |
| Tăng 25.000 hoặc 25.001 | Chỉ mức thứ hai báo vượt |
| Lặp xác nhận hoặc thay nội dung cùng khóa | Không thêm quyết định. Từ chối nội dung khác |

Đối chiếu thêm qua Node với bốn mốc mới 0, 1, 6000 và 99999 phần nghìn giờ. Thử chênh lệch −1, 0, 1, 24999, 25000, 25001 và 90000 phần nghìn, bỏ chỉ số âm. Đổi số giờ xác nhận giữa 0.000, 7.000 và 25.001. Cả 81 tổ hợp giữ đúng chênh lệch, trạng thái chờ, ngưỡng cảnh báo, hạn tháng và lịch đại tu sau gửi lặp.

## Cách kiểm tra và giới hạn

Chạy `node --test tests/b7/*.test.mjs` trên Node 24.19.0 với TZ lần lượt UTC và Asia/Ho_Chi_Minh. Kiểm kiểu strict bằng TypeScript có sẵn với --noEmit --target es2023 --module nodenext --allowImportingTsExtensions cho ba tệp .mts trong platform/b7. Python 45/45, B1 21 ví dụ, H2-V1-20261212-01 draft.2 khớp 24/24. Không đổi H1–H3, T01–T06.

Dùng phân công, phiên đăng nhập, thời gian nhận và lịch bảo dưỡng mẫu đã cho. Mỗi lịch sử đồng hồ xét một xe tại một đơn vị. Giả định chỉ số xác nhận khớp mốc ngày mới nhất đã chọn từ 06 giờ. Giữ nguyên dữ kiện hạn tháng và đại tu, không tính lại lịch bảo dưỡng. Lượt cũ hơn mốc đã xác nhận để riêng cho đối soát lịch sử. Chưa kiểm tra đăng nhập thật, ghi đồng thời, lưu bền, chốt kỳ, thiết bị hay tích hợp. Nhóm tích hợp giữ các phần này sau B6. Kiểm tra quy trình ở mức INVOKED, không xác nhận hành vi quản trị AI.

## Sau rà độc lập

Đã chặn NV02 ghi trước lúc nhận xe và cho phép xác nhận lần thay mới ngay tại cùng mốc nếu không có chỉ số xung đột. Đạt 33/33 mỗi múi giờ, gồm 10 ca K07 và K08. [Bàn giao sau sửa](updated/worker-return.json) · [Kiểm tra độc lập](final/reviewer-fast.json).
