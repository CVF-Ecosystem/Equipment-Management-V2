# B6-C2 · Rà độc lập G05–G08

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_LINKED_LOCAL.md) · [Kết quả nhóm](RESULT.md) · [Kiểm tra](final/reviewer-fast.json)

Rà cây 108d87a08ff3264b4c340a52683932c32766cb34 sau 2a8327d. Ba tệp thử và năm hồ sơ đồng bộ khớp cây được giao. Mục đầu vào B7 trong IMPLEMENTATION_STATUS còn một lần. Không thay đổi ứng dụng hay lược đồ.

Tự chạy linked_lab.trial() trên bản dựng chung, lượt 43d13ec018df đạt cả bốn lần mở Chrome. Ở hồ sơ văn phòng 1200 px, quản lý lập phiếu kế hoạch cho xe 001, giao A-NV03, gắn lịch bảo dưỡng một tháng và 100 giờ. Giao diện khóa chỉnh kỳ và dịch vụ trả 409 khi thử sửa. Sau khi đồng hồ thử qua nửa đêm, A-NV04 bị từ chối qua API với 403, lịch sử không đổi. A-NV03 đóng phiếu ở hồ sơ hiện trường 390 px. Chỉ có một sự kiện đóng.

Mở lại hồ sơ văn phòng, xác nhận ngày hoàn thành 03/12/2026, hạn 03/01/2027, cảnh báo cần xác nhận giờ, đúng người, thời điểm và nội dung. Đã tháo liên kết phiếu. Lịch đại tu cùng xe và phân hệ không đổi. Quản lý B không thấy phiếu hoặc lịch của A. Kết quả 1|3|2|0|0 gồm một phiếu, ba sự kiện, hai kết quả yêu cầu, không có ảnh hay tác vụ ảnh. Đã dọn hai hồ sơ, mã điều khiển và container. Nhật ký và đồng hồ thử còn trong platform/b3/.runtime/43d13ec018df.

Đã đối chiếu báo cáo nhóm về Python, B1, API và H2. Đề nghị nhận riêng G05–G08 trên cùng máy. Chưa thử điện thoại thật hay mạng riêng. B6 còn mở, chưa triển khai B7.
