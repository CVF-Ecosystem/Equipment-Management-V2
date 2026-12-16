# B7-C1 · Rà độc lập chuyển quyết định xử lý xung đột sang kỳ

16/12/2026 · [Phạm vi tại fb1124c](../../../work_orders/B7_RESOLUTION_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_RESOLUTION_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận phần thử chuyển quyết định đã xác minh sang phép tính kỳ trong bộ nhớ. Chọn B cho 11 và 14 giờ; loại nhóm có lượt sau hợp lệ cho 13 và 12 giờ. Kỳ chốt giữ 25 cho đến khi duyệt và giữ nguyên khi bác. Hai kỳ chốt kề nhau giữ số cũ cho tới khi duyệt đúng từng đề nghị. Tổng bị ảnh hưởng vẫn ẩn khi các mốc chưa khớp. Đã rà các nhánh thiếu mốc thay thế và ngưỡng K02.

Tôi thử thêm lỗi ngay trước khi ghi. Quyết định, kỳ và đề nghị đều giữ nguyên; thử lại cùng khóa thành công. Sau khi nhận thêm ứng viên có cờ thay đồng hồ, đề nghị cũ hết hiệu lực và kỳ đã chốt giữ 25. Gửi lại khóa cũ trả biên nhận đã lưu cho người còn quyền. Quyết định mới chọn lượt không gắn cờ vẫn giữ chặn thay đồng hồ. Mô hình từ chối đọc phép tính trực tiếp khi thiếu dấu xác nhận nội bộ hoặc dùng dấu khác; đọc theo phiên và ghi quyết định tiếp tục kiểm quyền quản lý tại đúng đơn vị.

Node 24.19.0 đạt 68/68 ở cả UTC và Asia/Ho_Chi_Minh, gồm chín ca mới. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Mã Git theo nội dung là `ff74d57f00478736c001f56301cc58ec38e5fcc5`, `655a56b7956daa36c339469e1a21f934f8e32e2b` và `042e44747c341a8b51ffa4712ad95a96ff96bbb4`. Không có sửa mã trong lần rà độc lập này. [Xung đột](../../../../platform/b7/conflicts.mts) · [Kỳ giờ](../../../../platform/b7/periods.mts) · [Ca thử](../../../../tests/b7/resolution.test.mjs)

Chuyển mốc đã xác nhận sau thay đồng hồ, quyền thật, khóa đồng thời, lưu bền, thiết bị và luồng trong ứng dụng còn chờ. B6 và B7 vẫn mở.
