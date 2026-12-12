# B6-C3 · Rà độc lập trước khi giao D05–D08

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_QUEUE_LOCAL.md) · [Ca thử](../../../specs/B6_QUEUE.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

Chỉ dùng hàng đợi đã thử cho người vận hành. Kiểm tra máy chủ có và chưa có bảng nháp. Khi đã bật nhưng không mở được kho, phải báo lỗi và chặn chuyển ngầm sang cách gửi cũ. Đối chiếu hai trang cùng nguồn, đổi tài khoản, tải lại, mất phản hồi từng bước và số ảnh, phiếu, sự kiện thực.

Phân công và hoàn tất riêng lẻ giữ thao tác chưa rõ trong bộ nhớ trang. Yêu cầu khóa các thao tác khác, gửi lại thủ công đúng phiếu và phân biệt đã ghi nhưng tải lại lỗi. Dọn phiên khi đăng xuất. Thử lại trường hợp đóng nhiều phiếu của J04. Giữ B6-C3 mở về khởi động khi mất mạng, thiết bị thật và quyết định lưu cho vai trò khác.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git.
