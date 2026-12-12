# B6-C3 · Rà độc lập trước khi giao D21–D24

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_LEGACY_LOCAL.md) · [Ca thử](../../../specs/B6_LEGACY.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

Đã đối chiếu thư mục platform/b3/web/offline ở ca23255 với mã cây 01cdd22d0a4ebc328b0eb085c131b4d36971ce20. Kiểu nháp cũ thiếu dấu bước nhưng giữ hai khóa gửi và có kiểm tra phiên bản. Chỉ thử trang đó với thư viện hiện tại. Không sửa ứng dụng, chuyển phiên bản kho hoặc tạo trực tiếp bản nháp trong kho mã hóa.

Cần tạo bốn nháp từ trang cũ. Xác nhận giữ nội dung và khóa khi gửi lại, không tự gửi, không nhân đôi. Khi đổi người, kiểm tra cảnh báo thận trọng, quyền đối soát và chặn ghi đè từ trang cũ. Đối chiếu ảnh, phiếu, người tạo, sự kiện và tác vụ. Chạy lại D13–D20, Python và H2.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git. B6-C3 còn mở cho thiết bị thật.
