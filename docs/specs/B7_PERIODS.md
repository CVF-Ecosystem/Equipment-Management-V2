# B7-C1 · Lượt đến muộn và đối soát kỳ giờ máy

16/12/2026 · [Phụ lục 1.1](../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [K06](B7_CHECKLIST_CASES.json) · [K06b](B7_K06B.json) · [Dữ liệu](B7_CHECKLIST_DATA.md) · [Quyền và quyết định](B7_CHECKLIST_API.md) · [Ví dụ](B7_CHECKLIST_API.json).

Thử tuần tự trong bộ nhớ với dữ liệu tự tạo, một xe tại một đơn vị. Dùng lại hours.mts cho mốc ngày và phép cộng khi phù hợp. Giữ nguyên H1–H3, T01–T06 và các mô-đun đã rà.

1. K06. Mốc 100 ngày 01 và 125 ngày 03 cho 25 giờ. Khi nhận 110 ngày 02, kỳ mở thay bằng 10 và 15, có lịch sử, không cộng trùng. Nếu đã chốt, giữ 25 và chỉ đề nghị tách. Duyệt đúng một lần, giữ bản cũ và trạng thái chốt. Bác thì giữ 25. Nhánh riêng nhận 126 lúc 06:05 ngày 03, đề nghị 26, chênh +1 và cảnh báo vượt 25.
2. K06b. Chạy năm lượt trong mẫu theo receivedOrder. Đóng kỳ đầu, giữ kỳ sau mở. Hai lượt muộn thay P1 bằng P2. Không cho duyệt P1. Khi hai mốc không khớp, hiện riêng 10 và 17, tổng rỗng và cảnh báo. Duyệt P2 thay 10 bằng 8, tổng 25. Bác P2 vẫn ẩn tổng và hết đề nghị chờ. Không làm mất số của kỳ ngoài phạm vi.
3. Chỉ quản lý đang có quyền tại đơn vị mới được xem, chốt thủ công và quyết định. Chặn sai vai trò, khác đơn vị, mất quyền, thiếu số hoặc bất thường chưa xử lý, sai phiên bản, quyết định thiếu lý do. So cả căn cứ và kỳ liền kề khi duyệt. Khóa lặp trả kết quả đã thành công sau kiểm quyền, đổi nội dung cùng khóa bị chặn. Lưu người, thời điểm, phiên bản, mốc cũ và mới. Thử chặn ghi dở, không sửa đầu vào hoặc lịch sử, không tự chốt.
4. Chạy node --test tests/b7/*.test.mjs dưới UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, B1, H2 và Python. Rà độc lập trước nhận. Chưa thử khóa đồng thời, lưu bền, xác thực thật, nguồn ngoài, thiết bị hoặc màn hình. Nhóm tích hợp giữ phần ghép sau B6. Không đóng B7.
