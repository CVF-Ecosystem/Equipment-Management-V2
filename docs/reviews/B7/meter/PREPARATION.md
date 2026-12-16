# B7-C1 · Rà độc lập phạm vi chuyển mốc thay đồng hồ sang kỳ

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_METER_LOCAL.md) · [Ca thử](../../../specs/B7_METER.md)

Đã đối chiếu đủ 24 tiêu chí giữa lộ trình, phụ lục 1.1 và phạm vi. Lượt này chọn B7-C1 cho K08 và ảnh hưởng lên K01, K06 bằng dữ liệu tự tạo. Kết quả trước cho thấy mô hình thay đồng hồ đã tính 3 giờ sau xác nhận, trong khi mô hình kỳ vẫn báo giảm. Lượt này kiểm tra cách dùng chung mốc đã xác nhận. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Đối chiếu trước](../CROSS_CHECK_REVIEW.md)

- Chuỗi 125 → 4 → 6 vẫn phải chờ. Xác nhận 7.000 giờ đã chạy và mốc mới 6.000, rồi nhận 9.000 để tính thêm 3.000. Giữ riêng 7.000 giờ, lịch sử và cảnh báo tháng. Thử giảm lần hai, hạn tháng, lịch đại tu và ngưỡng 25.000/25.001. [Rà K08](../handover/REVIEW.md) · [Lịch B6](../../../specs/B6_CYCLE.md)
- Xung đột chưa xử lý vẫn chặn xác nhận. Chọn số đọc không tự xóa cờ thay đồng hồ. Lượt mới tại mốc đã xác nhận phải được kiểm tra và có thể chặn kỳ phụ thuộc. Lượt trước mốc đi vào đối soát lịch sử. Kỳ chốt giữ số cũ; đề nghị thay đổi cần căn cứ còn hiệu lực, quyền và phiên bản đúng. [Rà quyết định](../resolution/REVIEW.md) · [Quy tắc dữ liệu](../../../specs/B7_CHECKLIST_DATA.md)
- Kiểm quyền hiện hành trước khi trả biên nhận cũ. Gửi lại không đặt lại mốc, đổi nội dung cùng khóa bị chặn và lỗi giữa thao tác giữ nguyên lịch sử. [Quy tắc giao tiếp](../../../specs/B7_CHECKLIST_API.md)

Đã chạy lại B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Khi trả kết quả cần chạy bộ B7 ở UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict và chạy Python, B1 và H2. Phạm vi giới hạn ở các tệp đã ghi và 150 phút. Luồng xuyên suốt, lưu bền, xác thực, thiết bị và ghép ứng dụng còn chờ.

Kiểm tra độc lập trước giao tại `49b540c` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt và ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
