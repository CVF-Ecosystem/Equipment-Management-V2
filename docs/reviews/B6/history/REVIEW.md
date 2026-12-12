# B6-C1 · Rà độc lập F10–F13

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_HISTORY_LOCAL.md) · [Kết quả nhóm](RESULT.md) · [Kiểm tra](final/reviewer-fast.json)

Rà bảy tệp tại 29856d9c70bf4d99f5aa566fb0dc8826c4579ca6 sau 9ed25f1. Cây mã khớp bản được giao. Quản lý xem các sự kiện theo phiên bản, mã gốc và tên hiện tại nếu có. Truy vấn nối theo đơn vị, trả cùng một lần đọc cho lịch sử và số liệu. Kỹ thuật viên không nhận chuỗi sự kiện hoặc giờ đóng mới. Giữ nguyên v1.

Tự chạy history_lab.trial() trên bản dựng chung. Chrome e5504f56156d đạt 3|8|8|0|0. Hai phiên quản lý trong hai khung 1200 và 390 px cùng đọc phiếu. Trang thứ hai báo xung đột, sau tải lại thấy A-NV03. Đăng nhập lại, kiểm tra ba phiếu, tám sự kiện, người và giờ với PostgreSQL. Đơn vị B không có các phiếu của A. Một phiếu mở, hai đã đóng. Khoảng lồng nhau chỉ tính một lần, tổng 420 phút, lần lượt 240, 180 và 0 phút trong ba ngày.

Kiểm tra thêm hàm downtime trong bộ nhớ. Lần đầu không nạp được gói TypeScript, dùng stripTypeScriptTypes của Node đạt sáu ca gồm giao nhau và liền kề, đảo giờ, thiếu giờ đóng, bằng giờ, cắt qua nửa đêm tới mili giây và phiếu đang mở. Đã đối chiếu báo cáo nhóm về F01–F09, Python và H2.

Đề nghị nhận riêng F10–F13. Phút dừng tính theo khoảng phiếu đã đóng, chưa xác nhận thời gian dừng thực tế. Chưa thử điện thoại thật, nhiều máy hay tải lớn. B6 còn mở, chưa giao B7.
