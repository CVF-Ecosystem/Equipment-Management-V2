# B3 · Thành phần dự kiến và điều kiện dùng thử

Tài liệu lập kế hoạch cho [P01–P07](../../specs/B3_PLATFORM.md). Bảng này ghi mục đích và phương án dự phòng, chưa xác nhận quyền phân phối. Không dùng số phiên bản của công cụ trên máy để suy ra phiên bản thư viện cần tải.

| Thành phần dự kiến | Mục đích | Nếu không thể dùng |
|---|---|---|
| Node.js và npm | Chạy mã máy chủ và dựng giao diện từ tệp khóa | Dùng bản dựng đã được đơn vị phê duyệt. Không thay đổi bản Node toàn máy. |
| react và react-dom | Hiển thị một luồng thử trên trình duyệt | Dừng phần giao diện nếu chưa được dùng. Bản mô phỏng B0 chỉ làm đối chứng. |
| typescript, vite, khai báo kiểu cho Node và React | Biên dịch và đóng gói mã thử | Dùng công cụ dựng đã được duyệt có cùng đầu ra. Không bật máy chủ phát triển trên mạng LAN. |
| @nestjs/common, @nestjs/core, @nestjs/platform-express, reflect-metadata, rxjs | Thực thi hợp đồng HTTP và kiểm tra quyền theo phiên giả | Dừng phần NestJS. Duy trì API Python để so sánh. |
| pg và khai báo kiểu | Truy cập PostgreSQL bằng truy vấn có tham số và giao dịch | Đánh giá trình điều khiển khác, thử lại giao dịch trước khi chấp nhận. |
| PostgreSQL và công cụ sao lưu, phục hồi cùng dòng phiên bản | Lưu phiếu, sự kiện, kết quả gửi lại, hàng đợi thử | Chỉ dùng cụm thử riêng được cho phép. Không dùng cơ sở dữ liệu sản xuất. |
| Docker và Compose trên máy | Tạo hai môi trường cô lập bằng cấu hình mẫu | Chuyển sang máy thử được phép hoặc lập phương án khác để duyệt. Không tự thay đổi cài đặt máy. |

## Hồ sơ cần có trước khi dùng gói

1. Ghi tên gói, phiên bản chính xác, địa chỉ nguồn, mã kiểm tra toàn vẹn và phiên bản môi trường chạy. Ghi riêng thư viện trực tiếp và gián tiếp. Giữ tệp khóa và đối chiếu khi dựng lại.
2. Ghi giấy phép của phiên bản thực dùng, nguồn điều khoản, yêu cầu ghi công, giới hạn sửa và phân phối, người đánh giá và mục đích. Giữ lại thông báo giấy phép khi cần. Tách quyền dùng công cụ trên máy khỏi việc cung cấp gói cho khách hàng.
3. Rà từng lệnh cài tự động trước khi cho phép chạy. Không đưa mật khẩu, tệp cấu hình cá nhân, mã nhân viên, ảnh thật hoặc bộ mẫu H2 vào ảnh hệ thống. Không dùng nhãn phiên bản thay đổi tự động làm bằng chứng.
4. Chỉ cho API nghe tại 127.0.0.1, không công bố cổng cơ sở dữ liệu ra mạng ngoài. Phân biệt tên môi trường, vùng dữ liệu, thư mục ảnh và đích phục hồi. Kiểm tra độc lập cấu hình thực trước khi chạy.
5. Nếu chưa rõ giấy phép, thiếu mã kiểm tra, sai máy đích hoặc cần quyền mới, dừng phần phụ thuộc. Khi chưa chạy được máy sạch thì P01 vẫn chưa đạt.
