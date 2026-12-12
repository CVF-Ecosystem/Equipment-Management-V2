# B6-C1 · Hai phiên phân công và lịch sử theo xe

13/12/2026 · [Ca thử](../../../specs/B6_HISTORY.md) · [Phạm vi](../../../work_orders/B6_HISTORY_LOCAL.md) tại 9ed25f1 · [Bàn giao](returned/worker-return.json)

Chrome, PostgreSQL 16.14, Node 24.19.0 trên 127.0.0.1. Chạy history_lab.trial() với bản dựng chung. Lượt 2229713a0072 không khởi động được vì cổng bận (EADDRINUSE). Chạy riêng lại trên cổng khác, 473b4490ab76 đạt. Không tác động dịch vụ khác.

- F10 · Hai khung trang Chrome 1200 và 390 px đăng nhập riêng A-M. Cùng đọc phiếu chờ, chọn hai kỹ thuật viên khác nhau. Phiên đầu giao A-NV03. Phiên sau bị báo dữ liệu đã đổi, không thể gửi tiếp bản cũ. Tải lại hiện A-NV03. Cơ sở dữ liệu giữ đúng người này.
- F11 · Tải lại toàn trang và đăng nhập lại. Ba phiếu xe 001 có tám sự kiện, một phiếu mở, hai đã đóng. Tên danh mục hiện tại, mã người thao tác, ngày giờ Việt Nam hiển thị trên lịch sử. So từng sự kiện, phiên bản, người, tên và mili giây máy chủ với truy vấn PostgreSQL riêng. Số mở và đóng khớp /v1/reports/summary. Quản lý B không thấy phiếu A. Kỹ thuật viên không nhận chuỗi sự kiện quản lý và trường closedMs mới.
- F12 · Một phiếu từ 20h 31/12/2026 tới 03h 01/01/2027. Phiếu thứ hai từ 01h tới 02h nằm trong phiếu đầu. Chrome hiện 420 phút toàn bộ, 240 phút ngày 31/12, 180 phút ngày 01/01 và 0 ngày 02/01. Chọn lại tất cả trở về 420. Phiếu thứ ba còn mở không cộng phút. Số này tính từ các khoảng phiếu đóng tại nơi lập, chưa xác nhận thời gian xe ngừng hoạt động thực tế. Tên hiện tại có thể thay đổi, mã tác nhân gốc được giữ.
- F13 · Không tràn ngang ở hai chiều rộng thử. API 8d3d270427dd và Chrome 17227d020a91 chạy F01–F06, gồm 26 xe và 26 dòng lịch sử. F07–F09 d66b3c8b6c8a kiểm tra -1, 0 và +1 ms, lịch liên kết và gửi lại. Python 45/45, B1 21 ví dụ, 10 ví dụ API. H2-V1-20261212-01 draft.2 T01–T06 khớp 24/24. Không thay H1, H3, V1 hoặc quyền B5.

Thử phụ trong bộ nhớ bằng Node với chính hàm downtime trong History.tsx. Hai lần đầu không nạp được giao diện lập trình TypeScript và esbuild. Dùng stripTypeScriptTypes có sẵn, đạt tám trường hợp gồm rỗng, giao nhau, đảo giờ, thiếu giờ mở, thiếu giờ đóng, đang mở, bằng giờ và hai khoảng rời. Không cài thêm gói.

Bằng chứng giới hạn ở cùng máy, hai phiên trình duyệt và mẫu tự tạo. Chưa dùng điện thoại thật hoặc nhiều máy, chưa đánh giá tải lớn và chưa mở triển khai B7. Kiểm tra quy trình INVOKED theo biên nhận, không kết luận về điều khiển AI.
