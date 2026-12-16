# B7-C1 · Rà độc lập tính lại và đối soát kỳ giờ máy

16/12/2026 · [Phạm vi tại 364b480](../../../work_orders/B7_PERIODS_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_PERIODS_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận riêng K06 và K06b của mô hình trong bộ nhớ. Đã đối chiếu ca gốc cùng ví dụ giao tiếp. Kỳ mở tách 25 thành 10 và 15. Kỳ chốt giữ 25 tới khi duyệt. Nhánh lượt 126 đề nghị 26 và báo vượt. K06b giữ riêng 10 và 17 khi mốc chưa khớp, bác P2 giữ cảnh báo, còn duyệt P2 đưa tổng về 25. Quyền hiện hành được kiểm trước khi trả kết quả cũ. Đề nghị hết hiệu lực, sai phiên bản và lỗi giữa thao tác đều có ca kiểm tra.

Tôi phát hiện xung đột lúc 07:00 che mất tổng 25 dù đã có mốc hợp lệ lúc 06:10. Ca bổ sung thất bại trên bản bàn giao. Tôi sửa trong hai tệp đã giao để xung đột đến sau mốc vẫn hiển thị, còn kỳ chỉ bị chặn khi phép tính phụ thuộc vào vấn đề đó. Giữ nguyên mục tiêu, thiết kế, quyền, tác động và người giữ Git.

Tôi thử thêm hai thứ tự đến khi xung đột muộn chứa cờ thay đồng hồ. Phần giờ bị ảnh hưởng tiếp tục chờ xác nhận và không được chốt. Với hai kỳ chốt kề nhau cùng phải đổi mốc, duyệt kỳ đầu vẫn ẩn tổng. Đề nghị cũ của kỳ còn lại hết hiệu lực, duyệt đề nghị mới khôi phục tổng 25.

Sau sửa, Node 24.19.0 đạt 43/43 ở từng múi giờ UTC và Asia/Ho_Chi_Minh, gồm 10 ca K06–K06b. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Mã Git theo nội dung là `9b166c3faf8b772e3eb01226cd7e896a9a05c31f` cho mô hình và `d5d3f0844506d5a5ba803a260aac07a501e25b2c` cho ca thử. [Mô hình](../../../../platform/b7/periods.mts) · [Ca thử](../../../../tests/b7/periods.test.mjs)

Kết quả áp dụng cho dữ liệu tự tạo và thao tác tuần tự. Phân quyền thật, khóa đồng thời, lưu bền, thiết bị và luồng trong ứng dụng còn chờ kiểm tra. B6, B7 và sản phẩm vẫn mở.
