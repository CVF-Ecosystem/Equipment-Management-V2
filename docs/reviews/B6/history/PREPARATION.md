# B6-C1 · Rà độc lập trước khi giao F10–F13

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_HISTORY_LOCAL.md) · [Ca thử](../../../specs/B6_HISTORY.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

Phạm vi đáp ứng phần thử tại máy cho bước 3 và 5. Hai phiên quản lý phải cùng đọc trước khi phân công. Kiểm tra xung đột, tải lại, người nhận và số sự kiện. Giữ một lần đọc nhất quán cho lịch sử và tổng hợp. Lọc theo đơn vị cả khi nối tên người thao tác. Không trả lịch sử mới cho kỹ thuật viên.

Chỉ gộp khoảng của phiếu đã đóng trên cùng xe và đơn vị, giữ mili giây tới khi hiển thị. Cắt theo ngày Việt Nam, lấy đầu và bỏ cuối. Qua năm được 240 và 180 phút, không cộng trùng khoảng lồng nhau. Đếm riêng phiếu mở. Không dùng phép gộp để xử lý hai bản nhập trùng có giờ kết thúc mâu thuẫn theo H2. Chạy lại F01–F09, Python và H2.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git. Chưa xác nhận thiết bị thật, hoàn tất B6 hoặc triển khai B7.
