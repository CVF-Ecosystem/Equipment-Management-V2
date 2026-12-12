# B6-C3 · Kiểm tra nháp từ phiên bản cũ

13/12/2026 · Sau 5cbf54c · [Nháp](B6_OFFLINE.md) · [Đổi người](B6_RECONNECT.md) · [Đối soát](B6_RESOLUTION.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Mẫu tự tạo, Chrome hồ sơ riêng, Docker, PostgreSQL và Node có sẵn tại 127.0.0.1. Không dùng ảnh thật, dữ liệu thật, camera, V1 khi chạy, cài gói, nâng workspace, phát hành hoặc triển khai.

Chỉ thử tương thích V2, không sửa ứng dụng hay hạ phiên bản kho đang làm việc. Đọc nguồn trang offline từ Git cục bộ ca23255253e170d38728dc21fff0d74f9db42840, cây 01cdd22d0a4ebc328b0eb085c131b4d36971ce20. Dùng thư viện và kiểu giao diện chung hiện tại, dựng trang cũ tạm trong V2. Không lấy mã từ mạng, không dựng dữ liệu nháp giả hoặc tự thay đổi kho nháp.

- D21 · Trang cũ tạo bốn nháp. Một chưa gửi, một mất phản hồi ngay sau ghi ảnh, hai mất phản hồi sau ghi phiếu. Trang chính hiện tại trên cùng nguồn chỉ mở sau đăng nhập đúng tài khoản và đơn vị. Giữ mã nháp và nội dung, không tự gửi.
- D22 · Gửi thủ công ba bản đầu. Kiểm tra cùng khóa ảnh và phiếu khi gửi lại, nội dung phiếu không đổi, không nhân đôi. Không xóa bản còn chờ.
- D23 · Quản lý đổi người phụ trách xe trước khi thử lại phiếu cuối. Nháp cũ thiếu dấu bước phải cảnh báo khả năng đã ghi, không gửi thêm ảnh hoặc phiếu. Chỉ người tạo ghi kết quả đối soát.
- D24 · Trang cũ đang mở không ghi đè bản đã đối soát. Khi đọc lại, bản cũ không cho gửi hoặc hủy. Bản hiện tại giữ nguyên lý do sau tải lại. Kiểm tra 390 và 1200 px, đối chiếu ảnh, phiếu, sự kiện, tác vụ, người tạo. Chạy lại D13–D20, Python và H2 draft.2 T01–T06.

Không đổi hợp đồng H1–H3, T05, API, SQL hoặc quyền. Không kết luận cho mọi phiên bản, thiết bị thật hoặc điều khiển AI. Frontend và API giữ B6-C3 mở.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_LEGACY_LOCAL.md --receipt-dir docs/reviews/B6/legacy/checked --phase pre-dispatch
~~~
