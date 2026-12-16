# B7-C1 · Rà độc lập phạm vi xử lý xung đột chỉ số

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_CONFLICTS_LOCAL.md) · [Ca thử](../../../specs/B7_CONFLICTS.md)

Phụ lục 1.1 cho phép thử từng phần bằng dữ liệu tự tạo tại máy. Đã đối chiếu đủ 24 tiêu chí giữa lộ trình, phụ lục và phạm vi. Chỉ chọn B7-C1. L01–L03 đã thử chọn và loại ứng viên khi quyết định được truyền vào, cùng phép tính mốc 06 giờ và ngưỡng 25 giờ. Phần mới cần kiểm tra cách ghi nhận quyết định, phiên bản, quyền, lịch sử và gửi lại. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Rà phép tính giờ](../hours/REVIEW.md)

- K01. Giữ các lượt A, B và C cùng một nhóm xung đột giữa A và B. Từ mốc 90, chọn B cho 11 giờ, loại cả A và B để dùng C cho 13 giờ. Không tự nhảy qua nhóm đầu. Một quyết định về nhóm đến sau không đổi mốc sớm hợp lệ. [Ca gốc](../../../specs/B7_CHECKLIST_CASES.json) · [Rà ảnh hưởng tới kỳ](../periods/REVIEW.md)
- Quyết định chỉ dành cho quản lý đang có quyền tại đúng đơn vị. Kiểm tra quyền trước khi trả kết quả cũ, khóa gửi lại, lý do, tập ứng viên và phiên bản. Ứng viên đến thêm ở cùng thời điểm làm mở lại vấn đề và giữ lịch sử quyết định cũ. Thử lỗi giữa thao tác và thử sửa bản sao kết quả để xác nhận dữ liệu gốc giữ nguyên. [Quy tắc giao tiếp](../../../specs/B7_CHECKLIST_API.md)
- K02. Chạy mốc giao năm qua cùng mô hình, cả cách ghi giờ Việt Nam và UTC. Bỏ lượt 05:59:59.999, lấy lượt từ đúng 06:00, hai mã cùng giá trị dùng một mốc. 25.000 giờ không báo vượt, 25.001 giờ có báo. Dùng lại phép tính giờ hiện có. [Ví dụ](../../../specs/B7_CHECKLIST_API.json)

Đã chạy lại B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Phạm vi gồm hai tệp mới, dữ liệu trong bộ nhớ và 150 phút. Khi trả kết quả cần chạy bộ B7 ở UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, chạy Python, B1 và H2. Quyền thật, khóa đồng thời, lưu bền, nguồn ngoài, thiết bị, màn hình và ghép ứng dụng còn chờ kiểm tra.

Kiểm tra độc lập trước giao tại `3b92ffd` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho đúng lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt và ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
