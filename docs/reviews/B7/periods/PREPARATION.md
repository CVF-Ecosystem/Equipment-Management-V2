# B7-C1 · Rà độc lập phạm vi tính lại và đối soát kỳ giờ máy

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_PERIODS_LOCAL.md) · [Ca thử](../../../specs/B7_PERIODS.md)

Phụ lục 1.1 cho phép thử riêng từng phần với dữ liệu tự tạo tại máy. Đã đối chiếu đủ 24 tiêu chí giữa lộ trình, phụ lục và phạm vi. Lượt này chọn B7-C1 cho K06 và K06b. Dùng lại phép tính giờ đã rà khi phù hợp. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Rà phép tính giờ](../hours/REVIEW.md)

- K06. Lượt 110 đến muộn tách kỳ mở 25 giờ thành 10 và 15. Kỳ chốt giữ 25 cho tới khi duyệt hoặc giữ nguyên nếu bác. Nhánh riêng, lượt 126 lúc 06:05 thay mốc 125 lúc 06:10, đề nghị 26 và cảnh báo vượt 25. Giữ lịch sử của các phiên bản. [Ca gốc](../../../specs/B7_CHECKLIST_CASES.json)
- K06b. Nhận lần lượt R4 và R5, thay P1 bằng P2. Khi hai mốc giữa lệch nhau, vẫn hiện riêng 10 và 17, ẩn tổng và báo cần đối soát. Duyệt đúng phiên bản P2 thì 8 và 17 cộng thành 25. Nếu bác P2, 10 và 17 vẫn hiển thị riêng, cảnh báo còn và đề nghị chờ hết. Các kỳ không bị ảnh hưởng tiếp tục hiện số. [Dữ liệu mẫu](../../../specs/B7_K06B.json)
- Chỉ quản lý đúng đơn vị và còn quyền mới chốt thủ công hoặc quyết định. Kiểm cả phiên bản, căn cứ và kỳ liền kề trước khi duyệt. Kỳ còn bất thường hoặc thiếu số không được chốt. Kiểm quyền trước khi trả kết quả cũ, chặn nội dung thay đổi cùng khóa và mô phỏng lỗi giữa thao tác để kiểm tra trạng thái giữ nguyên. [Quy tắc dữ liệu](../../../specs/B7_CHECKLIST_DATA.md) · [Quy tắc giao tiếp](../../../specs/B7_CHECKLIST_API.md)

Đã chạy lại B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Việc thực hiện giới hạn ở hai tệp mới, dữ liệu trong bộ nhớ và 150 phút. Khi trả kết quả cần chạy bộ B7 ở UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, chạy Python, B1 và H2. Lưu bền, xác thực, thao tác đồng thời, nguồn ngoài, thiết bị và màn hình thuộc phần tích hợp sau B6.

Kiểm tra độc lập trước giao tại `07c42db` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho đúng lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt và ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
