# B6-C2 · Rà độc lập trước khi giao J15–J18

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_BATCH_LOCAL.md) · [Ca thử](../../../specs/B6_BATCH.md) · [Kiểm tra độc lập](independent-session/pre-dispatch.json)

Chủ dự án đã chốt chỉ áp dụng mẫu mới cho lịch tạo sau. Không ghi một phần khi có dòng sai. Kiểm tra lỗi theo từng dòng, giữ số 0 đầu mã, phát hiện trùng với lịch đang gắn phiếu. Trước khi ghi phải kiểm tra lại cả quyền, phiên bản mẫu, danh tính xe và lịch phát sinh sau xem trước.

Phiên đăng nhập giới hạn 8 giờ. Xác nhận lần đầu bắt buộc cùng phiên xem trước. Chỉ khi đã ghi thành công mới cho nhận lại kết quả sau đăng nhập lại với cùng quản lý còn quyền, đơn vị, khóa và nội dung. Thử trước và đúng 24 giờ từ lần ghi thành công đầu, không gia hạn do thử lại. Hai phiên trên một máy chưa chứng minh hai thiết bị thật. Nhóm bảo trì giữ phần này mở.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git.
