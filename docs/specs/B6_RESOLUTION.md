# B6-C3 · Ghi nhận kết quả đối soát nháp

13/12/2026 · Sau 783a615 · [Xe đổi người](B6_RECONNECT.md) · [Nháp](B6_OFFLINE.md) · [Quyền và hạn](B1_B2_CONTRACT.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chrome, Node, PostgreSQL và Docker có sẵn, tài khoản, xe và PNG tự tạo trên 127.0.0.1. Không camera, dữ liệu thật, sửa V1, cài gói, nâng workspace, phát hành hoặc triển khai.

Chủ dự án chọn người tạo đánh dấu đã đối soát, ghi lý do và mã phiếu nếu có. Giữ bản lưu riêng, không tự xóa hoặc gửi lại. Giả định thử bản ghi chỉ trên máy, trong kho nháp mã hóa của người tạo. Xác minh lại phiên trực tuyến trước khi xác nhận. Mã tham chiếu do người tạo ghi, không dùng để truy cập phiếu hay làm bằng chứng máy chủ đã xác nhận.

- D17 · Chỉ nháp Cần đối soát mới có nút ghi kết quả. Xem đúng xe và nội dung, nhập lý do bắt buộc sau khi bỏ khoảng trắng hai đầu, mã phiếu tùy chọn. Cho quay lại trước khi xác nhận, không thay đổi nháp. Nêu rõ phạm vi lưu.
- D18 · Kiểm tra đúng phiên và ghi nguyên tử theo phiên bản. Không ghi khi không xác minh được phiên. Không ghi đè giữa hai thẻ. Giữ nháp và ảnh, lý do ban đầu, bổ sung kết quả, thời điểm máy và mã nếu có. Giữ trạng thái khóa với bản cũ. Không ghi phiếu, gửi ảnh, sửa hoặc xóa tự động.
- D19 · Tách Đã đối soát khỏi danh sách chờ và số đếm. Sau đăng nhập lại chỉ người tạo đúng đơn vị đọc được, không có nút gửi, sửa, hủy hoặc xác nhận lần nữa. Hiện rõ mã tự ghi chưa được xác minh. Thử cả có và không có mã.
- D20 · Chrome 390 và 1200 px với xe đổi người, mất kết nối lúc xác nhận, hai thẻ và tải lại. Đối chiếu số phiếu và ảnh trên máy chủ. Kiểm tra lại D01–D08, D13–D16, Python và H2 draft.2 T01–T06.

Không đổi API, SQL, quyền B5, hạn T05 hay hợp đồng H1–H3. Frontend và API giữ B6-C3 mở cho thiết bị thật. Chưa đồng bộ kết quả giữa thiết bị. Không kết luận về điều khiển AI.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_RESOLUTION_LOCAL.md --receipt-dir docs/reviews/B6/resolution/checked --phase pre-dispatch
~~~
