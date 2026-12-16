# B7-C1 · Rà độc lập phạm vi đổi người và thay đồng hồ

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_HANDOVER_LOCAL.md) · [Ca thử](../../../specs/B7_HANDOVER.md)

Phụ lục 1.1 cho phép thử riêng từng phần bằng dữ liệu tự tạo tại máy. Đã đối chiếu 24 tiêu chí giữa lộ trình, phụ lục và phạm vi lượt này. Chỉ chọn B7-C1 cho K07 và K08. Giữ phần đã rà về tính giờ và tiếp nhận mẫu, dùng lại hai mô-đun hiện có khi phù hợp. Nhóm tích hợp sẽ kiểm tra luồng đầy đủ sau B6. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Kết quả thử nguồn và mẫu](../sources/REVIEW.md)

- K07 cần đọc lại phân công hiện hành theo xe và đơn vị ở mỗi lần ghi, đọc và gửi lại. Sau khi chuyển từ NV01 sang NV02, chỉ NV02 được ghi mới. Trang đã mở và thời điểm người gửi tự khai không khôi phục quyền. Quản lý A vẫn quản lý mẫu và xem lịch sử tại nơi lập. Quản lý không ghi thay và người khác đơn vị không xem được khi biết mã. [Quy tắc giao tiếp](../../../specs/B7_CHECKLIST_API.md)
- K08 cần phân biệt thiếu mốc đầu với chờ xác nhận thay đồng hồ. Chuỗi 125 → 4 → 6 vẫn chờ và việc gắn cờ thay đồng hồ cũng chặn khi số tăng. Quản lý đúng đơn vị xác nhận vấn đề đang mở, đúng phiên bản và có lý do. Giữ riêng 7.000 giờ đã chạy và mốc mới 6.000, tính thêm 3.000 từ 6.000 đến 9.000. Giảm tiếp xuống 1.000 phải chờ lần xác nhận mới. Giữ riêng hạn tháng, cảnh báo tháng và lịch đại tu. Thử ngưỡng 25.000 và 25.001, xác nhận cũ, gửi lại và đổi nội dung cùng khóa. [Ca gốc](../../../specs/B7_CHECKLIST_CASES.json) · [Lịch B6](../../../specs/B6_CYCLE.md)

Đã chạy lại B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Phạm vi thực hiện là hai tệp mới, dữ liệu trong bộ nhớ và trần 150 phút. Khi trả kết quả cần chạy các ca B7 ở UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, chạy Python, B1 và H2. Phần đăng nhập, phân quyền thật, khóa đồng thời, lưu bền, kỳ chốt K06 và thiết bị còn chờ kiểm tra.

Kiểm tra độc lập trước khi giao tại `d751e12` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho đúng lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt và ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
