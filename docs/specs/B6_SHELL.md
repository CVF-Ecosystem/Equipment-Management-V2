# B6-C3 · Mở lại trang sửa chữa khi mất mạng

13/12/2026 · Sau 9b1094f · [Hàng đợi](B6_QUEUE.md) · [Nháp](B6_OFFLINE.md) · [Quyền và hạn](B1_B2_CONTRACT.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Tiếp tục mẫu cục bộ trên 127.0.0.1 với Chrome dùng hồ sơ thử riêng, Node, PostgreSQL và Docker có sẵn. Không dùng hồ sơ cá nhân, tài khoản hay ảnh thật, camera, cài đặt hệ thống, sửa V1, nâng workspace, phát hành hoặc triển khai.

Chủ dự án yêu cầu đăng nhập lại trực tuyến sau khi tải lại hoặc đăng xuất. Giả định thử chỉ cung cấp hướng dẫn tĩnh khi trang chính không kết nối được. Lần mở đầu tiên cần mạng để trình duyệt nhận service worker. Không hứa mở nháp hoặc tạo mới khi chưa đăng nhập.

- D09 · Chỉ đăng ký trong bản thử riêng tại /flow/ trên máy cục bộ. Khi tải trực tuyến, ưu tiên trang thật. Thiếu hỗ trợ hoặc đăng ký lỗi vẫn dùng được trang trực tuyến. Không ảnh hưởng các bản thử cũ.
- D10 · Sau khi đăng ký, mở lại /flow/index.html khi ngắt kết nối thật ở máy thử. Hiện hướng dẫn tiếng Việt và liên kết Thử lại, không hiện đăng nhập, nội dung, số lượng nháp hay yêu cầu nhập liệu. Kiểm tra chiều rộng 390 và 1200 px.
- D11 · Chỉ thay thế khi điều hướng GET đúng địa chỉ trên bị lỗi kết nối. Không can thiệp API, POST, biến thể có truy vấn, tài nguyên, trang khác hoặc thay thế phản hồi HTTP lỗi. Không dùng Cache Storage, lưu thông tin phiên, đọc kho nháp, tự gửi hoặc tự tải lại. Không mở rộng phạm vi ra gốc.
- D12 · Khôi phục kết nối và bấm Thử lại phải về trang đăng nhập. Thử nháp qua tải lại và đổi tài khoản, chỉ mở sau đăng nhập đúng người. Đối chiếu không tự tạo phiếu. Chạy lại D01–D08, Python và H2 draft.2 T01–T06.

Frontend và API giữ B6-C3 mở cho thiết bị thật và giới hạn các thao tác. Không đổi H1–H3, T05 hay kiểm tra quyền. Không kết luận về điều khiển AI.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_SHELL_LOCAL.md --receipt-dir docs/reviews/B6/shell/checked --phase pre-dispatch
~~~
