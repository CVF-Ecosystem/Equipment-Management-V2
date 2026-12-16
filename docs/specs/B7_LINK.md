# B7-C1 · Nhận chỉ số cùng lượt Checklist

16/12/2026 · [Phát hiện số 1](../reviews/B7/CROSS_CHECK.md) · [Phụ lục 1.1](../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Dữ liệu](B7_CHECKLIST_DATA.md) · [Mẫu giao tiếp](B7_CHECKLIST_API.json) · [Nguồn và mẫu](B7_SOURCES.md) · [Bàn giao](B7_HANDOVER.md).

## Quyết định

Chỉ mở rộng mô hình Sources trong bộ nhớ và đường gửi hiện có qua Handover. Giữ tương thích với lượt chỉ có câu trả lời. Không thay hợp đồng H2 hoặc sửa phép tính. Mỗi chỉ số có mã ổn định, nguồn, phiên bản nguồn, xe, đơn vị tại lúc phát sinh và thời điểm đủ độ chính xác. Giữ số dạng chuỗi ba chữ số thập phân, không làm tròn, không dùng số âm hoặc tràn. Có thể chuyển bản đã xác minh sang kiểu Reading của hours.mts mà không cần đoán liên kết.

## Kiểm tra bắt buộc

1. K05. Chạy accept, retry, changed qua cả Sources và Handover theo [phép đối chiếu](../reviews/B7/CROSS_CHECK_PROBES.md). A01 với 125.000 ghi đúng một lượt và một chỉ số có liên kết. Gửi lại giữ mã và không thêm sự kiện. Cùng khóa đổi thành 126.000 phải trả KEY_REUSED, không thay kết quả cũ. Thử cả thêm và bỏ chỉ số trên cùng khóa. Không cho người vận hành tự đặt nguồn, mã liên kết hoặc cờ hợp lệ. Không tự ghép các lượt cùng thời điểm.
2. K03, K04, K07, K09. Khi ghi nội bộ có chỉ số, bắt buộc đúng sourceRevision của nguồn nội bộ tại giờ phát sinh. Kiểm quyền trước trả lại kết quả, kiểm phân công tại lúc phát sinh và nhận qua Handover. Giữ mẫu và câu trả lời, phân biệt thiếu, null, chuỗi 0. Lượt bị từ chối không để lại chỉ số.
3. Với nguồn nhập mẫu đã ánh xạ, giữ riêng khóa theo bộ nguồn, loại bản ghi, nguồn và mã gốc tương ứng. Thử lượt không kèm chỉ số, chỉ số đứng riêng và chỉ số liên kết tường minh. Chỉ nhận liên kết đúng lượt, xe, đơn vị lịch sử và nguồn. Không ghép theo giờ. So cả giá trị, previous, valid, mã gốc và liên kết khi phát lại. Giữ số 0 đầu, không thêm trường vào tệp H2. Không gọi dịch vụ.
4. Dàn dựng lỗi sau câu trả lời hoặc chỉ số trước khi ghi. Toàn bộ lượt, câu, chỉ số, lịch sử, khóa và vị trí nhập phải giữ nguyên. Thử lại chỉ ghi một lần. Không để bản trả về hoặc đầu vào bị sửa làm đổi lịch sử. Đối chiếu đầu ra bằng phép tính giờ với hai mốc. Chạy node --test tests/b7/*.test.mjs trong UTC và Asia/Ho_Chi_Minh, TypeScript strict, Python, B1 và H2. Rà độc lập trước nhận.

Chưa làm phần chuyển quyết định xung đột hoặc mốc thay đồng hồ sang kỳ, cơ sở dữ liệu, giao dịch đồng thời, xác thực thật, màn hình hay thiết bị. Nhóm tích hợp giữ các phần này sau B6. Chưa đóng B7.
