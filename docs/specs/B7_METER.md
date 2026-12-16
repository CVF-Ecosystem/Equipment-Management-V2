# B7-C1 · Chuyển mốc thay đồng hồ sang kỳ giờ máy

16/12/2026 · [Phát hiện 3](../reviews/B7/CROSS_CHECK_REVIEW.md) · [Thứ tự thử](../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [K08](B7_HANDOVER.md) · [K01 và K06](B7_RESOLUTION.md) · [Quy tắc dữ liệu](B7_CHECKLIST_DATA.md) · [Lịch tháng](B6_CYCLE.md).

## Phạm vi

Một xe tại một đơn vị, trong bộ nhớ, dữ liệu tự tạo. Dùng chung quyết định xác nhận đã kiểm tra với phép tính của Periods. Dùng lại quy tắc MeterHistory, Conflicts và calculate. Không yêu cầu bên gọi sửa số đọc hoặc tự xóa cờ thay đồng hồ. Giữ cách dùng cũ khi chưa xác nhận. Không thay đổi H1–H3 hoặc T01–T06.

## Kết quả cần đạt

1. K08. Chuỗi 125 → 4 → 6 vẫn chờ quản lý. Xác nhận đã chạy 7.000, lấy 6.000 làm mốc mới. Đến 9.000 tính thêm 3.000, cho chốt kỳ mới khi đủ điều kiện. Giữ riêng 7.000, không tự phân bổ vào từng ngày thiếu căn cứ hoặc cộng hai lần. Hiện đúng tổng khi chỉ xem kỳ mới. Xuống 1.000 phải chờ lần nữa. Đối chiếu lịch sử và hạn tháng, đại tu trước và sau cả hai lần. Kiểm ngưỡng 25.000 và 25.001 sau xác nhận.
2. K01. Đối chiếu cùng danh sách ứng viên với quyết định chọn hoặc loại. Không cho xác nhận qua xung đột chưa giải quyết. Chọn chỉ số không tự xóa cờ thay đồng hồ. Khi nhận thêm số cùng mốc đã xác nhận, không âm thầm đổi mốc hoặc bỏ cờ mới. Giữ lịch sử, chặn kỳ phụ thuộc nếu mốc không còn chắc chắn. Thử cả hai thứ tự đến. Lượt trước mốc đã xác nhận phải tách đối soát lịch sử, không ghi đè quyết định.
3. K06. Không tự đổi kỳ chốt. Lượt muộn sau mốc phải tính lại kỳ mở, kỳ chốt chỉ lập đề nghị với căn cứ còn hiệu lực. Kiểm đề nghị cũ, duyệt, bác, gửi lặp và kỳ độc lập. Giữ nguyên lịch sử các kỳ trước và ẩn tổng chưa đủ căn cứ.
4. Chỉ quản lý đang có quyền tại đơn vị, đúng vấn đề và phiên bản, có lý do, thời điểm và giá trị hợp lệ mới được xác nhận. Gửi lại phải kiểm quyền trước biên nhận, không tạo thêm quyết định hoặc đặt lại mốc cũ. Chặn đổi nội dung cùng khóa. Thử lỗi trước khi ghi, không để lại một phần trạng thái hoặc sửa lịch sử qua đầu vào và kết quả. Chạy Node dưới UTC và Asia/Ho_Chi_Minh, TypeScript strict, B1, H2 và Python. Rà độc lập trước nhận.

Giữ phần thử xuyên suốt K01–K09 cho lần đối chiếu sau. Không ghép ứng dụng, thử thiết bị, ghi bền, quyền thật hoặc đồng thời. Nhóm tích hợp giữ phần ghép sau B6. Chưa đóng B7.
