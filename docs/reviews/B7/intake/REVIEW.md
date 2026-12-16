# B7-C1 · Rà độc lập một đầu nhận và ghi trọn kỳ

17/12/2026 · [Phạm vi tại d266631](../../../work_orders/B7_INTAKE_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Bàn giao sau sửa](corrected/worker-return.json) · [Biên nhận rà độc lập](return/reviewer-fast.json)

Risk: R2
Worker: V2 intake implementation team
Reviewer: Sol

Đề nghị nhận N1–N5 trong mô hình tuần tự dùng dữ liệu tự tạo. Đầu nhận dùng chung sổ mã cho lượt nội bộ, lượt nhập có chỉ số và chỉ số đứng riêng. Phân công được kiểm tại lúc phát sinh và lúc nhận trước khi phát lại. Mẫu thử kiểm nguồn và đơn vị lịch sử, trường tự khai, liên kết tường minh và giữ riêng dữ liệu chờ đối soát. Bản sao trả về không thay đổi dữ liệu đã lưu.

Đã rà các điểm lỗi từ sau khi chuẩn bị câu trả lời và chỉ số đến sau khi tính kỳ nhưng trước khi công bố. Ca mất phản hồi sau khi ghi trả lại đúng mã và kết quả khi gửi lại, không tính kỳ lần hai. Tám tổ hợp N4 kiểm lượt muộn sau chốt, ngưỡng giờ, đề nghị hết hiệu lực và hai đường nguồn. N5 giữ riêng giờ đã chạy, mốc được xác nhận, kỳ chốt và hạn tháng sau lần thay đồng hồ.

Tôi phát hiện trên bản bàn giao rằng luồng X chưa gắn đơn vị có thể để hai đơn vị cùng dùng vị trí nhập. Thử độc lập cho thấy B ghi được vị trí 41, rồi A ghi được 42. Ca hồi quy thất bại với kết quả `ACCEPTED` thay vì `DENIED`. Tôi sửa trong hai tệp đã giao. Đầu nhận dùng đơn vị đã cấu hình, hoặc dùng đơn vị duy nhất suy ra khi khởi tạo. Luồng chưa xác định được đơn vị bị chặn trước khi giữ vị trí, tạo vùng chờ hoặc phát lại. Ca thử bổ sung phát hiện bản sửa đầu vẫn hiện luồng trong ảnh chụp sau khi A đổi sang X. Bản sửa cuối bỏ luồng này khỏi kho riêng để ảnh chụp và quyền nhập nhất quán. Giữ nguyên mục tiêu, thiết kế, quyền, tác động và người giữ Git.

Đã thử riêng ba cách cấu hình luồng. Đơn vị khác bị từ chối. Lỗi sau khi tính kỳ giữ nguyên hai đơn vị. Mất phản hồi ở vị trí 41 rồi gửi lại hợp lệ tại 42 chỉ cập nhật vị trí, giữ mã và kỳ. Sửa bản sao kết quả không ảnh hưởng dữ liệu đã lưu.

Sau sửa, Node 24.19.0 đạt 95/95 ở cả UTC và Asia/Ho_Chi_Minh, gồm 19 ca đầu nhận. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Mã nội dung sau rà là `2b5dab947480275e7f2d3e634d87c1847c2cef32` và `489a67345b28b20eca1777352cf4e6702fea17fa`. [Đầu nhận](../../../../platform/b7/intake.mts) · [Ca thử](../../../../tests/b7/intake.test.mjs)

Bằng chứng giới hạn trong bộ nhớ. Lưu bền, tranh chấp đồng thời, phân quyền thật, nhập từ dịch vụ ngoài, giao diện và thiết bị chưa được kiểm ở lượt này. B6, B7 và sản phẩm vẫn mở.
