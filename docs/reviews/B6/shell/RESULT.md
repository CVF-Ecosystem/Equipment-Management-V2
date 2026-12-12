# B6-C3 · Mở lại trang khi máy chủ không phản hồi

13/12/2026 · [D09–D12](../../../specs/B6_SHELL.md) · [Phạm vi](../../../work_orders/B6_SHELL_LOCAL.md) tại 9762257 · [Bàn giao](returned/worker-return.json)

Chạy `python -B tests/b5/shell_lab.py` từ V2. Bản dựng Node 24.19.0, Chrome hồ sơ thử riêng, PostgreSQL 16.14 trên 127.0.0.1. Chỉ gắn trình xử lý vào trang chính của lượt thử. Sau lượt chạy, thư mục flow trở về index.html và assets.

- D09 · Ban đầu thiếu tệp đăng ký đích. Trang vẫn đăng nhập trực tuyến và lưu được nháp kèm PNG mẫu. Sau khi có tệp, Chrome xác nhận phạm vi /flow/.
- D10 · Dừng máy chủ và tiến trình xử lý riêng của lượt thử. Trên Chrome ở 390 và 1200 px, tải lại /flow/index.html hiện hướng dẫn và liên kết Thử lại, không tràn ngang. Không có biểu mẫu, mã nháp, mô tả nháp hoặc tên tài khoản trong trang tĩnh.
- D11 · Khi mất kết nối, yêu cầu phiên thất bại và Cache Storage trống. Chạy thêm `node tests/b5/shell_routes.cjs` kiểm tra bộ chọn yêu cầu trong môi trường tách biệt. Lệnh ghi, truy vấn, tệp khác, nguồn khác, yêu cầu ứng dụng và trang ngoài phạm vi đều đi qua. Phản hồi 503 tạo trong ca kiểm tra đơn vị giữ nguyên. Không coi ca này là bằng chứng ngắt máy chủ.
- D12 · Khởi động lại máy chủ thử với cùng dữ liệu. Trang vẫn chờ thao tác. Thử lại mở đăng nhập. A-NV02 không thấy nháp. A-NV01 đăng nhập lại thấy đúng mã và nội dung ban đầu. Không có phiếu, sự kiện, kết quả ghi nghiệp vụ, ảnh hoặc tác vụ tự phát sinh trên máy chủ. Hai chủ kho đúng như dự kiến.

Hai lần đầu 3588c7a8d82b và 143dd7c908cc chưa đạt do bước hủy đăng ký dùng đối tượng thuộc trang đã bị thay. Đọc lại đăng ký từ trang điều khiển còn mở và yêu cầu hủy thành công. Lượt 084059440aa2 đạt 0|0|0|0|0 và kiểm tra nhật ký đạt.

## Đối chiếu và giới hạn

D01–D04 cbfb3a1af49f và 4a9156dc9309 đạt. D05–D08 7cd78c9af8aa đạt 1|3|4|1|1. Python 45/45, B1 21 ví dụ, API 10 ví dụ. H2-V1-20261212-01 draft.2 T01–T06 khớp 24/24. Quyền và hạn T05 giữ nguyên. Không sửa V1, H1 hoặc H3.

Chỉ thử tải lại sau lần mở có mạng, cùng hồ sơ trình duyệt. Chưa thử khởi động lại trình duyệt, thiết bị thật hoặc mất mạng giữa lúc tải các tệp giao diện. Chưa bật trong bản dùng chung. Frontend và API giữ B6-C3 mở. Không phát hành hoặc triển khai. Kiểm tra quy trình INVOKED theo biên nhận, không kết luận về điều khiển AI.
