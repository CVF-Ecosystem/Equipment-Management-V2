# B6-C1 · Rà độc lập trước khi giao F07–F09

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_CLOSE_TIME_LOCAL.md) · [Ca thử](../../../specs/B6_CLOSE_TIME.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

Đối chiếu phát hiện 712bd07e476a với mã đang dùng. repairWrite khóa hàng nhưng chưa đọc giờ mở. changeRepair ghi giờ đóng ngay sau khi kiểm tra trạng thái. Phạm vi phù hợp để sửa lỗi qua API chung, giữ nguyên dữ liệu cũ và lược đồ.

Cần giữ kiểm tra quyền và kết quả đã lưu. Với lần đóng mới, kiểm tra phiên bản và trạng thái trước khi chặn sớm 1 ms. Khi từ chối, phiếu, lịch bảo dưỡng, sự kiện và kết quả yêu cầu phải giữ nguyên. Thử lại cùng khóa khi giờ hợp lệ, đóng đúng giờ mở và sau 1 ms, gửi lại kết quả thành công. Kiểm tra hướng dẫn trên trang, F01–F06, Python và H2.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Đồng bộ trạng thái mở lại B6-C1 khi bàn giao. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git. Chưa kết luận B6 hoặc bắt đầu B7.
