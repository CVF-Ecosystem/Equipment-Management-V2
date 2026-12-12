# B6-C3 · Rà độc lập D13–D16

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_RECONNECT_LOCAL.md) · [Kết quả nhóm](RESULT.md) · [Kiểm tra](final/reviewer-fast.json)

Rà năm tệp tại 7472350742882340bfa61e2039e4d65406e01e98 sau 21622cf. Không có khác biệt giữa mã đã đưa vào danh sách ghi và cây được giao. Trang ghi bước vào nháp mã hóa trước mỗi yêu cầu. Phiếu bị từ chối ngay lần đầu sau khi nhận ảnh có lời nhắc riêng. Khi đã thử gửi phiếu trước đó mà mất phản hồi, trang vẫn nhắc kiểm tra lịch sử. Giữ nguyên khóa cũ, quyền và hai hạn T05. Nhánh nháp cũ thiếu dấu bước được rà qua mã nguồn, chưa chạy mẫu cũ.

Tự chạy reconnect_lab.trial() với bản dựng chung, Chrome 783fb8a42c13 trên máy đạt 1|1|4|3|1. Bốn nháp tạo lúc trang bị chặn mạng. Ở 390 px, xác nhận bỏ chọn xe, giữ mô tả và khóa lưu, phân biệt chưa gửi, mất phản hồi ảnh, từ chối phiếu sau khi nhận ảnh và mất phản hồi phiếu. Tại 1200 px sau tải lại, người mới không thấy nháp. Người cũ thấy bốn lý do và không có nút gửi hoặc hủy kể cả khi được giao lại xe. Dữ liệu có một phiếu D15 và sự kiện REPORT đúng người, một ảnh gắn phiếu và hai ảnh chưa gắn.

Đề nghị nhận riêng D13–D16. Đối chiếu kết quả D01–D08, Python và H2 từ nhóm thực hiện. Chưa thử thiết bị thật hoặc xử lý sau đối soát. B6-C3 còn mở.
