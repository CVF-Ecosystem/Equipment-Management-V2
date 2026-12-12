# B6-C3 · Rà độc lập trước khi giao D09–D12

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_SHELL_LOCAL.md) · [Ca thử](../../../specs/B6_SHELL.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

Lần đầu cần kết nối để đăng ký trong bản thử riêng. Chỉ hiện hướng dẫn tĩnh khi điều hướng GET đúng /flow/index.html thất bại vì mất kết nối. Không lưu trang nghiệp vụ, đọc nháp, tự gửi hoặc tự tải lại. Giữ yêu cầu đăng nhập trực tuyến của D03 và D05.

Thử ngắt kết nối trong môi trường cục bộ riêng, 390 và 1200 px. Phải phân biệt lỗi kết nối với phản hồi HTTP lỗi. Kiểm tra đường dẫn có truy vấn, tài nguyên, API, thao tác ghi, phạm vi /flow/ và khả năng dùng trang trực tuyến khi không đăng ký được. Sau khi kết nối lại, bấm Thử lại phải về trang đăng nhập. Xác minh đúng tài khoản mới mở được nháp và không phát sinh phiếu.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git. B6-C3 còn mở cho thiết bị thật và giới hạn nghiệp vụ.
