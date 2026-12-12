# B6-C1 và B6-C3 · Rà độc lập trước khi giao G09–G12

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_CONFLICT_LOCAL.md) · [Ca thử](../../../specs/B6_CONFLICT.md) · [Kiểm tra độc lập](independent/pre-dispatch.json)

G09–G10 cần hai phiên độc lập đọc cùng phiên bản trước khi ghi. Chấp nhận bên nào thành công trước, kiểm tra đúng một phân công và một lần đóng. Phiên còn lại phải thấy xung đột. Tải lại và so người, nội dung, ảnh, sự kiện và số phút qua nửa đêm theo giờ Việt Nam. Giữ tách biệt đơn vị.

G11–G12 cần đổi người sau khi đóng Chrome và giữ cùng địa chỉ máy chủ. Thử cả đúng người khác hồ sơ và khác người đúng hồ sơ. Chỉ người tạo ở hồ sơ ban đầu thấy kết quả đối soát chỉ đọc sau mở lại. Không thêm phiếu, ảnh hay sự kiện. Dọn hai hồ sơ. Chạy lại Python, B1 và H2.

Sáu mục đạt. ACT_ACTION_MISSING còn mở. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra lại đạt và ghi mã Git. P02 và P04 trên thiết bị thật vẫn chưa được xác nhận. B6 còn mở, chưa triển khai B7.
