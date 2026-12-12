# B6-C1 · Xung đột và lịch sử sửa chữa

13/12/2026 · Sau 44e8fad · [Bước 3 và 5](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Rà B6](../reviews/B6/close_time/RESULT.md) · [T04](B1_B2_CONTRACT.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chỉ localhost 127.0.0.1, Chrome, PostgreSQL, Docker và Node có sẵn, dữ liệu tự tạo. Không dữ liệu thật, camera, cài đặt, sửa V1, nâng workspace, kết nối ngoài, phát hành hoặc triển khai.

- F10 · Hai phiên quản lý độc lập trên trang flow cùng đọc phiếu. Phiên thứ nhất phân công thành công. Phiên cũ gửi phiên bản trước, thấy thông báo xung đột, không ghi đè, tải lại thấy người được giao. Đối chiếu cả API và số sự kiện.
- F11 · Bổ sung cho quản lý trong /v2/workshop mốc mở, đóng, chuỗi sự kiện phiếu theo phiên bản, mã người thao tác, tên hiện tại nếu có và thời điểm. Một lần đọc nhất quán cho lịch sử xe và tổng mở/đóng tại đơn vị. Không trả chuỗi này cho kỹ thuật viên hoặc đơn vị khác. Không đổi API v1, quyền hay lược đồ. Sau tải lại trang và đăng nhập lại, đối chiếu số liệu, lịch sử, người và giờ với PostgreSQL.
- F12 · Giả định thử chỉ tính thời gian dừng theo khoảng mở–đóng của phiếu đã hoàn tất cho từng xe tại đơn vị, đếm riêng phiếu chưa đóng. Không kết luận đây là thời gian ngừng vận hành thực tế hoặc báo cáo B8. Gộp khoảng trùng nhau, cắt tại ranh giới ngày Việt Nam, cộng mili giây trước khi hiển thị phút. Hiện tổng và cho chọn ngày. Thiếu mốc hoặc đảo giờ phải báo cần đối soát. T04 từ 20h 31/12 đến 03h 01/01 cho đúng 180 phút ngày 01/01, kể cả khi có phiếu nằm trong khoảng này. Không đổi luật nhập trùng H2.
- F13 · Chrome 390 và 1200 px, thử mất quyền xem hoặc tách đơn vị, tải lại và đối chiếu lịch sử. Chạy lại F01–F09, Python và H2 draft.2 T01–T06. Giữ quyền B5, T05, H1–H3 và giới hạn thiết bị thật.

Nhóm sửa chữa giữ phần còn lại. Không đóng B6, mở triển khai B7 hay kết luận về điều khiển AI.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_HISTORY_LOCAL.md --receipt-dir docs/reviews/B6/history/checked --phase pre-dispatch
~~~
