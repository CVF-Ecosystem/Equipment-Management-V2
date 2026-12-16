# B7-C1 · Rà độc lập đổi người và xác nhận thay đồng hồ

16/12/2026 · [Phạm vi tại 993cd0f](../../../work_orders/B7_HANDOVER_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_HANDOVER_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận riêng K07 và K08 của mô hình tuần tự trong bộ nhớ. Hai ca kiểm tra mới đều thất bại trên bản bàn giao. Tôi sửa tại hai tệp đã được giao, giữ nguyên mục tiêu, thiết kế, quyền, tác động và người giữ Git.

- K07. NV02 ghi được lượt có thời điểm phát sinh sớm hơn lúc nhận xe 1 ms. Kiểm tra thêm phân công tại thời điểm phát sinh và giữ kiểm tra tại lúc gửi từ dữ liệu do mô hình quản lý. NV02 gửi đúng mốc thì được nhận, NV01 mất quyền vẫn không đọc hoặc nhận lại kết quả, và gửi lại hợp lệ vẫn chỉ có một lượt.
- K08. Cờ thay đồng hồ mới tại đúng mốc đã xác nhận mở một vấn đề mới, nhưng xác nhận tiếp trả lỗi nếu chưa có số đọc sau đó. Lấy mốc mới nhất từ phép tính trước khi loại dòng trùng khỏi phần hiển thị. Quản lý có thể xử lý tại chính mốc đó, lịch sử không nhân đôi, gửi lại trả lần xác nhận cũ và 6.000 → 9.000 vẫn cho 3.000 giờ. Tôi thử thêm cả hai thứ tự khi cờ mới đi cùng một giá trị cạnh tranh. Xung đột vẫn chặn xác nhận và phép tính liên quan. Hạn tháng và lịch đại tu giữ nguyên.

Sau sửa, Node 24.19.0 đạt 33/33 ở cả UTC và Asia/Ho_Chi_Minh, gồm 10 ca bàn giao và thay đồng hồ. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Mã Git của nội dung là `9524c21379ddc4a6938b0c88d82560bac94ec6c6` cho mô hình và `719e5ffba7b4a9832ef59d01f9454351dded620a` cho ca thử. [Mô hình](../../../../platform/b7/handover.mts) · [Ca thử](../../../../tests/b7/handover.test.mjs)

Kết quả áp dụng cho dữ liệu tự tạo và lịch sử giữ trong bộ nhớ. Đăng nhập, phân quyền thật, lưu bền, xung đột đồng thời, kỳ chốt K06 và luồng ghép ứng dụng còn chờ kiểm tra. B6 P01–P04, B7 và sản phẩm vẫn mở.
