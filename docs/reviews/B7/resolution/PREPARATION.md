# B7-C1 · Rà độc lập phạm vi chuyển quyết định xử lý xung đột sang kỳ

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_RESOLUTION_LOCAL.md) · [Ca thử](../../../specs/B7_RESOLUTION.md)

Đã đối chiếu đủ 24 tiêu chí giữa lộ trình, phụ lục 1.1 và phạm vi. Lượt này chọn B7-C1 cho K01, K02, K06 và K06b, dùng dữ liệu tự tạo tại máy. Kết quả trước cho thấy quyết định chọn 101 đã làm phép tính riêng cho 11 và 14 giờ, nhưng đề nghị tách kỳ vẫn bị chặn. Lượt này kiểm tra cách chuyển quyết định đã xác minh sang kỳ. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Đối chiếu trước](../CROSS_CHECK_REVIEW.md)

- Kỳ mở nhận kết quả 11 và 14, hoặc 13 và 12 nếu loại nhóm đầu và còn lượt 103. Kỳ chốt vẫn giữ 25 cho đến khi duyệt đúng đề nghị. Kiểm riêng nhánh bác, gửi lại và trường hợp không còn lượt thay thế. K02 tiếp tục dùng mốc 06 giờ và ngưỡng vượt 25.000. Xung đột sau mốc không che mốc sớm, và cờ thay đồng hồ vẫn được xét. [Ca gốc](../../../specs/B7_CHECKLIST_CASES.json)
- Khi danh sách ứng viên đổi, mở lại đúng nhóm và chặn đề nghị cũ. Kiểm lại kỳ liền kề, giữ riêng số chốt và số mở khi khác mốc, vẫn hiện tổng ngoài vùng ảnh hưởng. Kiểm quyền trước khi trả biên nhận cũ. Lỗi giữa thao tác phải giữ nguyên quyết định, lịch sử, khóa và kỳ. [Quy tắc dữ liệu](../../../specs/B7_CHECKLIST_DATA.md) · [Ca K06b](../../../specs/B7_K06B.json)

Đã chạy lại B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Khi trả kết quả cần kiểm cả hai múi giờ, kiểm kiểu strict và chạy Python, B1 và H2. Phạm vi giới hạn ở các tệp đã ghi trong lệnh thử và 150 phút. Chuyển mốc đã xác nhận sau thay đồng hồ, lưu bền, đăng nhập, thiết bị và ghép ứng dụng còn chờ.

Kiểm tra độc lập trước giao tại `91a96bd` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt và ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
