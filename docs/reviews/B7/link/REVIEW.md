# B7-C1 · Rà độc lập nhận chỉ số cùng lượt Checklist

16/12/2026 · [Phạm vi tại 32d3c00](../../../work_orders/B7_LINK_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_LINK_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận riêng mô hình liên kết lượt và chỉ số trong bộ nhớ. Mẫu A01 qua Sources và Handover lưu một lượt với chỉ số 125.000. Gửi lại cùng nội dung giữ mã; đổi chỉ số thành 126.000, thêm hoặc bỏ chỉ số dưới cùng khóa đều bị chặn. Kiểm tra quyền theo đơn vị trước phát lại và kiểm tra phân công tại cả lúc phát sinh lẫn lúc nhận. Lượt chỉ có câu trả lời tiếp tục dùng được.

Tôi xác nhận bản bàn giao đã chặn trường bộ nguồn tự khai trong bản chỉ số đính kèm trước khi trả kết quả hoặc tăng vị trí. Thử thêm với bản ghi có `valid=false` và `previous=120.000`: hai trường được giữ, phép tính giờ không dùng số đọc không hợp lệ. Thay cờ trên cùng khóa tại vị trí 42 giữ một mục chờ đối soát và vị trí 41. Vị trí 43 bị chặn; lượt cũ ở 41 vẫn phát lại đúng và quản lý khác đơn vị bị từ chối. Ca lỗi sau câu và sau chỉ số giữ nguyên dữ liệu tới lúc thử lại.

Tôi phát hiện và sửa một trường hợp trong phạm vi đã giao. Lượt nội bộ có năm ISO mở rộng được nhận nhưng kiểu thời điểm đó không qua được phép tính giờ. Ca thử thất bại trên bản bàn giao. Sau sửa, lượt có chỉ số chỉ nhận thời điểm biểu diễn năm bốn chữ số. Mục tiêu, thiết kế, quyền, tác động và người giữ Git giữ nguyên.

Sau sửa, Node 24.19.0 đạt 59/59 ở cả UTC và Asia/Ho_Chi_Minh, gồm tám ca liên kết. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Mã Git theo nội dung là `fa828824b4e946e0b9717ea81db880e4f459f67f` cho Sources, `f96fdfd2f1ae92f2b9468ef692b6f87ef0cae977` cho Handover và `56e1d875add65fce30a2214f39a7d7ab796bff1d` cho ca thử. [Sources](../../../../platform/b7/sources.mts) · [Handover](../../../../platform/b7/handover.mts) · [Ca thử](../../../../tests/b7/link.test.mjs)

Kết quả chỉ áp dụng cho dữ liệu tự tạo và thao tác tuần tự. Chuyển quyết định xử lý xung đột và mốc đã xác nhận sang kỳ, khóa đồng thời, lưu bền, xác thực thật, nguồn ngoài, thiết bị và ứng dụng còn chờ. B6 và B7 vẫn mở.
