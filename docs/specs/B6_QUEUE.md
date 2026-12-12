# B6-C3 · Hàng đợi trong luồng sửa chữa

13/12/2026 · Sau e5d7d78 · [Nháp đã thử](B6_OFFLINE.md) · [Luồng chính](B6_FLOW.md) · [Nhật ký](B6_JOURNAL.md) · [T05](B1_B2_CONTRACT.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Dùng Docker, PostgreSQL, Chrome và Node có sẵn trên máy Windows, 127.0.0.1, dữ liệu tự tạo. Không cài gói, không mở thiết bị ngoài, dùng ảnh thật, tài khoản thật, sửa V1, nâng workspace, phát hành hay triển khai.

## Hành vi được thử

Chủ dự án đã xác nhận người vận hành chủ động gửi từng phiếu. Sau khi tải lại hoặc đăng xuất chỉ người tạo tại đúng nơi đăng nhập lại trực tuyến mới mở được nháp. Không tự gửi khi kết nối lại. Giữ quyền xe theo B5, mã hóa theo D01–D04 và hạn ảnh, phiếu độc lập 24 giờ từ từng lần ghi thành công đầu tiên.

- D05 · Đăng nhập một lần tại /flow/index.html. Máy chủ có offline.sql báo khả năng qua tiêu đề X-Operator-Queue: 1 trên GET /v2/session của người vận hành. Không thay JSON phiên. Dùng chung thành phần React và IndexedDB với /offline/index.html. Không lưu thông tin đăng nhập hoặc khóa giải mã trên đĩa trình duyệt. Khi dịch vụ đã bật hàng đợi nhưng mở kho lỗi thì báo rõ, không tự chuyển sang gửi kiểu cũ. Lượt kiểm tra cũ chưa cài bảng vẫn dùng giao diện B6-C1.
- D06 · Qua hai trang cùng nguồn, lưu nháp trên trang chính khi bị chặn mạng, đăng xuất và đổi tài khoản, tải lại rồi mở bằng đúng phiên mới. Thử mất phản hồi sau ghi ảnh và phiếu. Một ảnh mẫu, một báo hỏng, giữ nguyên khóa từng bước. Xác nhận xong không còn nháp. Không lộ danh sách khi chuyển vai trò. Chạy lại D01–D04 độc lập.
- D07 · Phân công và hoàn thành từng phiếu cần có mạng để ghi. Giả định thử khi chưa rõ kết quả, giữ trong bộ nhớ của trang đang mở đúng thao tác, mã phiếu, phiên bản, nội dung và khóa. Khóa đổi phiếu, sửa dữ liệu, tải lại danh sách và gửi thao tác khác cho tới khi rõ kết quả. Cho gửi lại thủ công, không tự gửi. Tách trường hợp đã ghi thành công nhưng làm mới thất bại. Khi xung đột hoặc hết quyền phải báo rõ và đối chiếu, không tạo lệnh mới thay thế tự động. Đăng xuất vẫn được, xóa dữ liệu phiên. Không lưu thao tác quản lý hoặc kỹ thuật qua đăng xuất hay tải lại trang.
- D08 · Trên cùng máy chủ có journal.sql và offline.sql, dùng trang chính đi hết báo hỏng → phân công → ghi nhật ký → hoàn thành → kiểm tra lịch sử. Chrome 390 và 1200 px, ngắt yêu cầu trước ghi và bỏ phản hồi thật sau ghi. Kiểm tra khóa khi gửi lại, một dòng nhật ký, đúng thứ tự, người ghi, số phiếu, ảnh và sự kiện. Giữ cách gửi lại riêng từng phiếu trong nhóm. Chạy lại B6-C1, J01–J04, D01–D04, Python và H2 draft.2 T01–T06.

## Giới hạn

Không đổi giao thức ghi hiện hành, không dùng V1 khi chạy. H1–H3 không đổi. Không kết luận về điều khiển AI. Frontend và API giữ B6-C3 mở về thiết bị thật, khởi động khi không có mạng và quyết định có lưu lâu hơn cho vai trò khác. B6-C2 còn kiểm tra nhiều thiết bị.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_QUEUE_LOCAL.md --receipt-dir docs/reviews/B6/queue/checked --phase pre-dispatch
~~~
