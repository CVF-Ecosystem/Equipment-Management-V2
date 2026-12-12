# B6-C3 · Rà độc lập mở lại trang khi mất kết nối

13/12/2026 · [Ca thử](../../../specs/B6_SHELL.md) · [Phạm vi](../../../work_orders/B6_SHELL_LOCAL.md) · [Lượt trước](RESULT.md) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_SHELL_LOCAL implementation team
Reviewer: b6review

Đã rà sáu tệp từ 9762257 đến cây 8860db255338155f966f2b4f657f6aedbdc35679. Không sửa ứng dụng hoặc bộ thử. Chạy độc lập trial() từ tests/b5/shell_lab.py trên bản đã biên dịch, PostgreSQL 16.14 và Chrome riêng tại máy. Lượt ae630b19a582 đạt 0|0|0|0|0, kiểm tra nhật ký đạt, mã thoát 0.

- D09 · Khi chưa có tệp đăng ký đích, trang vẫn đăng nhập và lưu nháp được. Khi có tệp, Chrome xác nhận phạm vi /flow/. Sau lượt thử, đăng ký đã hủy, ba tệp thử tạm trong thư mục bản dựng không còn và index.html không gọi register.js.
- D10 · Dừng dịch vụ riêng của lượt thử. Điều hướng lại ở chiều rộng 390 và 1200 px hiện hướng dẫn tiếng Việt và liên kết Thử lại. Không tràn ngang, không biểu mẫu, mã nháp, mô tả, tài khoản hay số lượng nháp.
- D11 · Chrome không lấy được phiên khi dịch vụ dừng, Cache Storage trống. Chạy riêng node tests/b5/shell_routes.cjs xác nhận chỉ xử lý điều hướng GET đúng trang. Không thay phản hồi 503 trong bài thử đơn vị, không can thiệp POST, API, truy vấn, tệp hay nguồn khác.
- D12 · Khi khởi động lại dịch vụ, trang chờ bấm Thử lại rồi mới hiện đăng nhập. Tài khoản khác không thấy nháp. Đúng người đăng nhập lại mở được đúng mã và nội dung. Có hai chủ kho, không phát sinh phiếu, sự kiện, yêu cầu ghi nghiệp vụ, ảnh hay tác vụ.

Đề nghị nhận riêng D09–D12 cùng kết quả chạy lại D01–D08, Python và H2 của nhóm thực hiện. Chỉ kiểm tra sau lần mở có mạng trong cùng hồ sơ thử. Không ngắt mạng toàn máy, không thử mở lần đầu khi mất mạng, khởi động lại trình duyệt hay điện thoại thật. Chưa bật cho bản dùng chung. Frontend và API giữ B6-C3 mở.
