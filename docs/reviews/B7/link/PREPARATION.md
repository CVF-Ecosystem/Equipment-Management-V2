# B7-C1 · Rà độc lập phạm vi nhận chỉ số cùng lượt Checklist

16/12/2026 · Sol · [Phạm vi](../../../work_orders/B7_LINK_LOCAL.md) · [Ca thử](../../../specs/B7_LINK.md)

Phụ lục 1.1 cho phép thử từng phần bằng dữ liệu tự tạo. Đã đối chiếu đủ 24 tiêu chí giữa lộ trình, phụ lục và phạm vi. Lượt này chọn B7-C1 cho K03–K05, K07 và K09. Mẫu trước đó cho thấy đổi riêng chỉ số 125.000 thành 126.000 trên khóa A01 vẫn trả lại lượt cũ. Lượt thử xử lý khoảng trống này và chuyển kết quả sang kiểu số đọc của phép tính giờ hiện có. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Phép đối chiếu](../CROSS_CHECK_PROBES.md)

- Dùng cả đường gửi Sources và Handover. Gửi lại đúng A01 phải giữ một lượt, một chỉ số và cùng mã. Đổi, thêm hoặc bỏ chỉ số trên cùng khóa phải chặn. Kiểm phiên bản nguồn theo giờ phát sinh, quyền hiện hành và phân công khi phát sinh lẫn khi nhận. Lượt chỉ có câu trả lời vẫn dùng được. [Mẫu giao tiếp](../../../specs/B7_CHECKLIST_API.json)
- Giữ độc lập hai loại bản ghi H2 và các mã có số 0 ở đầu. Chỉ nối khi có liên kết tường minh cùng xe, đơn vị lịch sử và nguồn. Kiểm giá trị, giá trị trước, cờ hợp lệ, mã và liên kết khi phát lại. Giữ số đúng ba chữ số thập phân. [Quy tắc dữ liệu](../../../specs/B7_CHECKLIST_DATA.md)
- Dàn dựng lỗi sau câu trả lời và sau chỉ số. Lượt, chỉ số, khóa, lịch sử và vị trí nhập phải giữ nguyên. Khi thử lại, kết quả chỉ xuất hiện một lần. Kiểm bản sao trả về và dùng hai chỉ số đã xác minh để tính giờ.

Đã chạy lại B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Phạm vi là những tệp đã ghi trong lệnh thử, dữ liệu trong bộ nhớ và 150 phút. Khi bàn giao cần chạy bộ B7 ở UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, chạy Python, B1 và H2. Phần chuyển quyết định xử lý xung đột và mốc thay đồng hồ, quyền thật, lưu bền, thiết bị và ghép ứng dụng còn chờ.

Kiểm tra độc lập trước giao tại `d5ec21b` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho đúng lượt thử (`ACT_ACTION_MISSING`). Điều phối ghi nhận, chạy lại kiểm tra đạt và ghi Git trước khi thực hiện. [Biên nhận độc lập](independent/pre-dispatch.json)
