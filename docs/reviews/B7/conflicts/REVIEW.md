# B7-C1 · Rà độc lập quyết định xử lý xung đột chỉ số

16/12/2026 · [Phạm vi tại 78cf092](../../../work_orders/B7_CONFLICTS_LOCAL.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_CONFLICTS_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận riêng K01 và K02 của mô hình tuần tự dùng dữ liệu mẫu. K01 giữ lượt gốc và nhóm tranh chấp, chọn B cho 11 giờ, loại cả nhóm đầu cho 13 giờ. Sai quyền, lý do trống, ứng viên sai hoặc quyết định cũ bị chặn. Lỗi giữa thao tác giữ nguyên trạng thái và cho phép thử lại.

Tôi thử thêm hai thứ tự nhận khi cùng ngày có hai nhóm tranh chấp. Quyết định nhóm sau không thay nhóm đầu. Khi thêm ứng viên vào nhóm đầu, chỉ nhóm đó mở lại. Khóa mới dùng phiên bản cũ bị chặn. Gửi lại đúng khóa trả bản ghi quyết định cũ nếu còn quyền và giữ nguyên trạng thái đang chờ. Sau khi loại nhóm đầu, mốc đã chọn ở nhóm sau được dùng, cho 15 giờ.

Bản bàn giao K02 dùng bộ số khác có cùng hiệu. Tôi chỉnh tệp thử về đúng mẫu 100, 105 và 125.000 hoặc 125.001. Cách ghi UTC và giờ Việt Nam vẫn cùng chọn mốc 06:00 ngày 01/01. Lượt 05:59:59.999 bị loại, hai mã cùng giá trị dùng một mốc, và chỉ 25.001 giờ có cảnh báo vượt. Mã mô hình giữ nguyên. [Ca gốc](../../../specs/B7_CHECKLIST_CASES.json)

Sau chỉnh, Node 24.19.0 đạt 51/51 ở từng múi giờ UTC và Asia/Ho_Chi_Minh, gồm tám ca K01–K02. Kiểm kiểu strict, Python 45/45, B1 21 ví dụ và H2 draft.2 24/24 đều đạt. Mã Git theo nội dung là `8a86f093765ae666666d73b173dd1106c5a4ce86` cho mô hình và `8075acc14f52ff27ebda6937761cdae6129b8ebb` cho ca thử. [Mô hình](../../../../platform/b7/conflicts.mts) · [Ca thử](../../../../tests/b7/conflicts.test.mjs)

Quyền thật, khóa đồng thời, lưu bền, nguồn ngoài, thiết bị, màn hình và luồng trong ứng dụng còn chờ kiểm tra. B6, B7 và sản phẩm vẫn mở.
