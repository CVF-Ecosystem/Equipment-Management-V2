# B6-C3 · Đọc và gửi lại nháp qua hai phiên bản V2

13/12/2026 · [Phạm vi](../../../work_orders/B6_LEGACY_LOCAL.md) tại 71d1e69 · [Ca thử](../../../specs/B6_LEGACY.md) · [Bàn giao](returned/worker-return.json)

Lượt c791d6538fb1 chạy legacy_lab.trial() trên bản dựng hiện tại tại 127.0.0.1, Node 24.19.0, PostgreSQL 16.14 và Chrome. Dựng trang cũ từ nguồn Git V2 ca23255253e170d38728dc21fff0d74f9db42840, cây offline 01cdd22d0a4ebc328b0eb085c131b4d36971ce20. Cùng trình duyệt và máy chủ thử. Không sửa ứng dụng, kho nháp hoặc dữ liệu máy chủ bằng tay.

| Ca | Kết quả |
|---|---|
| D21 | Trang cũ tạo bốn nháp mã hóa cho xe 001. Trang hiện tại không hiển thị trước đăng nhập hoặc cho A-NV02. A-NV01 mở đủ bốn nháp, đúng mã, nội dung và trạng thái. Không có lần gửi tự động. |
| D22 | A chưa gửi, tạo một ảnh và một phiếu. B mất phản hồi ảnh, gửi lại đúng khóa và nhận 200 rồi tạo phiếu. C mất phản hồi phiếu, gửi lại đúng khóa và nội dung, nhận 200. D vẫn chờ. |
| D23 | D đã được ghi nhưng mất phản hồi. Sau khi A-M giao xe cho A-NV02, A-NV01 thử lại. Trang báo có thể máy chủ đã nhận và hướng dẫn tra lịch sử. Không gửi thêm ảnh hay phiếu. Người tạo ghi lý do đối soát. |
| D24 | Trang cũ đang mở báo danh sách thay đổi khi thử gửi lại. Sau cập nhật chỉ còn một bản khóa, không có nút gửi hoặc hủy. Mở trang hiện tại lần nữa, người nhận xe không thấy kết quả, người tạo thấy đúng lý do. |

Mười yêu cầu ghi ảnh và phiếu có tám khóa khác nhau. Hai lần gửi lại dùng khóa cũ. Cơ sở dữ liệu có bốn phiếu riêng, bốn sự kiện REPORT, bốn ảnh đúng người tạo và bốn tác vụ khớp. Bố cục 390 và 1200 px đạt. Đã dọn thư mục nguồn và trang cũ tạm trong V2. Không ghi tệp thử ngoài dự án.

D13–D16 f6df71cc97b4 và D17–D20 8b850253e010 đạt. Python 45/45, B1 21 ví dụ, API 10 ví dụ. H2-V1-20261212-01 draft.2 khớp 24/24 T01–T06. Giữ quyền B5, T05, H1, H3 và V1.

Chỉ kiểm tra trang cũ này với thư viện, giao diện chung và dịch vụ hiện tại. Bản cũ vẫn gọi mục đã đối soát là Cần đối soát. Không xác nhận chuyển trình duyệt, đổi địa chỉ máy chủ, đổi khóa hoặc thiết bị thật. Frontend và API giữ B6-C3 mở. Kiểm tra quy trình INVOKED theo biên nhận. Không kết luận điều khiển AI hoặc phát hành.
