# B6-C3 · Rà độc lập trước khi giao D13–D16

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_RECONNECT_LOCAL.md) · [Ca thử](../../../specs/B6_RECONNECT.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

Phạm vi phù hợp với D03, D04 và T05. Cần phân biệt mất quyền trước khi gửi ảnh, mất phản hồi ảnh, phiếu bị từ chối sau khi nhận ảnh và mất phản hồi phiếu. Nháp cũ thiếu dấu bước phải giữ cảnh báo thận trọng. Không đổi xe trong nội dung đang nhập. Giữ riêng hai hạn 24 giờ.

Cần thử cả hai cỡ màn hình, đối chiếu số ảnh, phiếu, người tạo và sự kiện. Sau đăng nhập lại, người mới không thấy nháp. Người tạo không được gửi hoặc hủy nháp chờ đối soát kể cả khi nhận lại xe. Kiểm tra lại D01–D08, Python và H2.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git. B6-C3 còn mở cho thiết bị thật và cách xử lý sau đối soát.
