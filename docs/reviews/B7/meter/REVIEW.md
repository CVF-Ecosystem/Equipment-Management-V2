# B7-C1 · Rà độc lập chuyển mốc thay đồng hồ sang kỳ

16/12/2026 · [Phạm vi tại 13b0199](../../../work_orders/B7_METER_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_METER_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận phần thử chuyển mốc đã xác nhận vào kỳ trong bộ nhớ. Mẫu 125 → 4 → 6 vẫn chờ xác nhận. Giữ riêng 7.000 giờ đã chạy và mốc 6.000. Lượt 9.000 cho thêm 3.000 giờ và đủ điều kiện chốt kỳ mới. Lần giảm sau chờ quyết định riêng. Hạn tháng và lịch đại tu giữ nguyên, và chỉ số giờ vượt 25.000 mới có cảnh báo.

Đã rà các nhánh xung đột tại mốc, xác nhận lặp, lượt muộn, duyệt hoặc bác đề nghị và lỗi trước khi ghi. Xung đột mới tại cùng mốc vẫn chặn kỳ phụ thuộc. Quyết định chọn hoặc loại số đọc không tự xóa cờ thay đồng hồ. Lượt đến muộn sau mốc chỉ tạo đề nghị đối với kỳ đã chốt. Đề nghị cũ hết hiệu lực khi căn cứ đổi và kỳ độc lập vẫn có tổng riêng.

Tôi thử thêm cả hai thứ tự nhận số đọc cùng giá trị tại mốc UTC và giờ Việt Nam, trong đó một lượt có cờ thay đồng hồ. Cờ mới cần xác nhận riêng. Sau xác nhận, kỳ 6.000 → 9.000 tính 3.000 giờ từ đúng mã mốc đã giữ và được chốt. Lượt đến trước mốc vào hàng chờ lịch sử, mã của lượt này không được lặp lại ở kỳ mới. Gửi lại quyết định đầu trả đúng biên nhận và giữ kỳ đã chốt; người mất quyền bị từ chối.

Node 24.19.0 đạt 76/76 ở UTC và Asia/Ho_Chi_Minh, gồm tám ca mới. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Tôi rà đúng các mã nội dung bàn giao `aa62c4c`, `d4a5751`, `e5ee7db`, `278c910` và `f4ecc6d`, không sửa mã. [Ca thử](../../../../tests/b7/meter.test.mjs)

Kết quả áp dụng cho dữ liệu tự tạo và thao tác tuần tự. Luồng xuyên suốt K01–K09, phân quyền thật, lưu bền, thiết bị và ghép ứng dụng còn chờ kiểm tra. B6 và B7 vẫn mở.
