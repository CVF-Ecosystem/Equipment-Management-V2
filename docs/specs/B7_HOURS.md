# B7-C1 · Thử phép tính giờ độc lập

13/12/2026 · Theo [phụ lục](../roadmaps/V2_B7_LOCAL_SEQUENCE.md), [B1](B1_B2_CONTRACT.md), [H2](B7_CHECKLIST_INPUTS.md), [thiết kế](B7_CHECKLIST_DESIGN.md) và [ca mẫu](B7_CHECKLIST_CASES.json). Dùng Node đã có, mô-đun TypeScript độc lập trong platform/b7, kiểm tra bằng node --test trong tests/b7, không cài thêm. Không ghép vào ứng dụng.

- L01 · K02, T01/T01b. Chỉ tính một xe và đơn vị đã chọn, dữ liệu đã xác minh nguồn. Dùng thời điểm ISO đủ múi giờ, chính xác mili giây. Ngày Việt Nam, lấy nhóm hợp lệ đầu từ 06:00. Giữ bản gốc, không gộp mã khác nhau. Thử UTC, +07, qua năm, 05:59:59.999, đúng 06:00, nhiều lượt, không hợp lệ và ngày trống.
- L02 · K02, T02/T02b, T03/T03b. Giữ mốc đầu và cuối thực, không chia trung bình. Số thập phân dạng chuỗi đúng ba chữ số lẻ. Dùng số nguyên phần nghìn, không làm tròn, không nhận tràn. Hiệu đúng 25.000 không báo, 25.001 và 26.000 phải báo. Thiếu đầu, giảm và thay đồng hồ có lý do riêng, không tự tính tiếp qua mốc chờ xác nhận.
- L03 · K01. Xét mọi thứ tự A, B, C. Cùng thời điểm cùng số chỉ tính một lần. Khác số giữ các ứng viên và báo xung đột, không tự nhảy qua. Thử lựa chọn đã được xác minh từ bên ngoài hoặc loại cả nhóm kèm lý do, phiên bản tập ứng viên phải khớp. Kết quả 11 và 13 giờ. Mốc muộn xung đột không thay mốc sớm hợp lệ.
- L04 · K06 và [K06b](B7_K06B.json). Tính lại các mốc từ tập lượt hiện có, so 25 với 10 và 15 giờ. So mốc biên hai kỳ, ẩn tổng nếu khác, khớp thì cộng đúng một lần. Đối chiếu sáu trạng thái và nhánh bác P2 từ mẫu. Không ghi quyết định, không giả lập quyền hay giao dịch.

Kiểm đầu vào lỗi, lặp định danh, thứ tự đảo và bất biến dữ liệu gốc. Chạy cùng bộ ca trong UTC và Asia/Ho_Chi_Minh, chạy lại Python, B1, H2 draft.2. Rà độc lập. K03–K05, K07–K09, quyền, xác nhận đồng hồ thực tế, chốt, duyệt, nhập, giao diện, lưu lịch sử và thiết bị chưa thuộc lượt này.
