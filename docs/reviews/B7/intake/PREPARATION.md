# B7-C1 · Rà độc lập phạm vi một đầu nhận và ghi trọn kỳ

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_INTAKE_LOCAL.md) · [Đặc tả](../../../specs/B7_INTAKE.md) · [Rà thiết kế](../INTAKE_REVIEW.md)

Đã đối chiếu 24 tiêu chí giữa lộ trình, phụ lục 1.1 và phạm vi. Lượt này chỉ chọn B7-C1 cho N1–N5, dùng dữ liệu tự tạo và thao tác tuần tự. Đặc tả đã rà tại `7e73e6d` có SHA-256 theo dòng LF `a6e80bec7e11e35c4ffd7262eb45995a4223e3450eaf2b04355dbd54d7d8abaa`. Phạm vi dùng lại Sources, kiểm tra phân công của Handover và Periods. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Kết quả đối chiếu trước](../RECHECK_REVIEW.md)

- N1–N2 kiểm sổ mã chung cho nguồn nội bộ và X, phiên bản nguồn tại mốc, đơn vị và liên kết đúng, phân công trước khi trả biên nhận, và dữ liệu mẫu thiếu, null hoặc `0`. Giữ riêng hai loại bản ghi H2 và đường dùng cũ.
- N3 đối chiếu toàn trạng thái trước và sau từng lỗi, kể cả sau khi tính kỳ nhưng chưa công bố. Phân biệt hoàn tác, vùng chờ đối soát và mất phản hồi sau khi đã ghi. Gửi lại giữ một lượt, một số đọc và một tác động kỳ. Vị trí nhập chỉ tăng đúng trường hợp liên tục đã cho phép.
- N4 dùng đúng lịch để hai lượt ngày 02 đến sau lúc chốt ngày 03 nhưng NV01 vẫn được giao xe. Thử riêng đổi người và từ chối phát lại khi mất quyền. Kiểm dấu thời gian theo hai múi giờ, đề nghị cũ, duyệt và bác. N5 giữ riêng 7.000 giờ đã xác nhận, tính 3.000 giờ cho kỳ mới và giữ hạn tháng, lịch đại tu cùng lịch sử.

B1 đã chạy đạt 21 ví dụ và H2 draft.2 khớp 24/24. Phạm vi giới hạn ở sáu tệp đã ghi và 150 phút. Khi trả kết quả cần chạy bộ B7 ở UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, chạy Python, B1 và H2. Lưu bền, quyền thật, đồng thời, thiết bị và ghép ứng dụng còn chờ. Lượt này chỉ rà hồ sơ và dữ liệu nền.

Kiểm tra độc lập trước giao tại `7e73e6d` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt rồi ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
