# B3-C1 · Thiết kế thử trên máy chủ nội bộ

Bản 0.1 ngày 12/12/2026. [Tiêu chí](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Điều kiện đầu vào](../reviews/B2/READINESS.md) · [Dự thảo công việc](../work_orders/B3_LOCAL.md). Chỉ là thiết kế. Chưa cài, chưa chạy.

## Phạm vi

Chủ dự án chọn React, NestJS và PostgreSQL. Web giúp người vận hành và quản lý dùng chung một bản cài. NestJS thực hiện [hợp đồng HTTP](B2_OPENAPI.json) đã thử ở V2. PostgreSQL cần được thử lại với hai người cùng ghi. Kết quả SQLite chỉ dùng so sánh.

**Khuyến nghị** dùng Docker Compose trong môi trường thử cô lập để dựng lại cùng phiên bản và tách dữ liệu thử phục hồi. Cách cài trực tiếp ít thành phần hơn nhưng cần ghi lại từng bước tạo dịch vụ. Đây là lựa chọn đề xuất, chưa cấp quyền tải gói hoặc khởi chạy dịch vụ.

| Thành phần dự kiến | Trách nhiệm | Khi gặp lỗi |
|---|---|---|
| Web React, TypeScript và Vite | Chọn vai trò mẫu, báo hỏng, xem lịch sử, giao và đóng phiếu. Chỉ gọi /v1 qua cùng địa chỉ nội bộ. | Mất phản hồi thì dùng lại đúng khóa. Phiên bản cũ yêu cầu đọc lại trước khi sửa. |
| API NestJS | Kiểm tra phiên mẫu, quyền tại đơn vị, xe và người được giao ở từng lần gọi. Cấp mã yêu cầu, trả mã lỗi theo OpenAPI. | Không tin đơn vị hoặc vai trò do biểu mẫu khai báo. Không đổi 403 thành giao việc tự động. |
| PostgreSQL | Trong một giao dịch, ghi phiếu, sự kiện, liên kết ảnh, kết quả gửi lại và công việc nền. Khóa duy nhất theo phạm vi B2. | Sai phiên bản hoặc thiếu ảnh thì hoàn tác toàn bộ. Hai yêu cầu cùng phiên bản chỉ một yêu cầu thành công. |
| Kho tệp riêng | Chỉ ảnh PNG tự tạo theo giới hạn thử B2. Ghi tệp nháp bất biến và kiểm tra SHA-256 trước khi tham chiếu. | Thiếu hoặc lệch mã băm thì dừng gắn ảnh. Tệp chưa được tham chiếu cần đối soát, không tự xóa. |
| Tác vụ nền riêng | Đề xuất kiểm tra lại mã băm ảnh đã gắn. Nhận việc từ PostgreSQL sau khi giao dịch hoàn tất. Mã việc duy nhất theo sự kiện và ảnh. | Khi tiến trình dừng, việc chưa xong được nhận lại sau thời hạn giữ việc. Ghi một kết quả cho mỗi mã việc, không tạo thêm phiếu. |

## Cấu hình và theo dõi

Đề xuất hai môi trường test và restore với tên riêng, cơ sở dữ liệu và thư mục tệp khác nhau. Chỉ nghe trên máy thử. Chặn lúc khởi động nếu thiếu tên môi trường, địa chỉ cơ sở dữ liệu, thư mục ảnh, chế độ phiên mẫu hoặc nếu đích phục hồi trùng đích thử. Cấu hình mẫu không chứa bí mật. Chỉ dùng danh tính tự tạo.

Đề xuất /health/live cho tiến trình và /health/ready cho khả năng nhận việc. Khi không truy cập được cơ sở dữ liệu, kho tệp hoặc nhịp báo của tiến trình nền quá hạn, trả 503 ở ready. Không thay đổi tám đường dẫn nghiệp vụ. Theo dấu từ trình duyệt đến API và việc nền bằng mã yêu cầu, ghi kết quả, thời lượng và mã việc. Không ghi nội dung phiếu, ảnh, khóa phiên hay chuỗi kết nối.

## Kịch bản phải chạy sau khi được giao

| Mã | Thử nghiệm | Điều kiện đạt và bằng chứng cần lưu |
|---|---|---|
| P01 | Trên máy sạch, dựng từ một bản sao sạch đã xác định phiên bản, không có bộ nhớ đệm ứng dụng. | Lưu mã Git, phiên bản công cụ, khóa phụ thuộc, mã băm ảnh hệ thống, lệnh và kết quả. Giao diện mở được, API sẵn sàng, việc nền có nhịp báo. |
| P02 | Lần lượt bỏ từng cấu hình bắt buộc, thử dùng chung đích. | Mỗi lần đều dừng trước khi ghi dữ liệu. Ghi tên mục thiếu và mã thoát. |
| P03 | Hai đơn vị giả có xe trùng mã hiển thị. Tạo phiếu có ảnh, xem lịch sử, phân công và đóng trên web. | Đối chiếu phiên, xe, ảnh, phiếu, giao, đóng, lịch sử và tổng hợp qua 8 đường dẫn. Không lộ phiếu giữa đơn vị. Lưu vết một mã yêu cầu tới kết quả kiểm ảnh. |
| P04 | Tái hiện T05c, hai phiên đóng đồng thời, gửi lại khi mất phản hồi và đổi nội dung cùng khóa. | 403/403 trước giao. Sau giao một 200 và một 409, chỉ một lần đóng. Gửi lại hợp lệ trả cùng phiếu. Đổi nội dung trả 409. Chạy lại 24 ca H2 và ghi riêng phần thực sự qua NestJS. |
| P05 | Thử lúc còn 1 ms, đúng và sau 24 giờ với đồng hồ thử. Thử thiếu ảnh thứ hai. | Mỗi thao tác tính từ lần thành công đầu. Đúng hạn ngừng dùng nháp và gửi lại, không xóa. Ảnh đã gắn còn nguyên. Thiếu ảnh không để lại phiếu hoặc việc nền dở dang. |
| P06 | Dừng tiến trình nền giữa lúc nhận và xác nhận việc. Khởi động lại cả hệ thống. | ready báo lỗi khi quá hạn rồi phục hồi. Dữ liệu còn nguyên, không nhân đôi kết quả. Lưu số dòng trước và sau, nhật ký theo mã việc. |
| P07 | Tạm dừng ghi và chờ việc đang chạy hoàn tất. Chụp PostgreSQL, tệp và cấu hình thử cùng mốc. Phục hồi sang đích trống riêng. | So số phiếu, phiên bản, sự kiện, kết quả gửi lại, việc nền và SHA-256 từng ảnh. Đọc qua API và thử ghi ở đích mới, nguồn giữ nguyên. Thử bản sao thiếu tệp phải báo sai lệch. |

P03 và P04 chỉ dùng màn hình thử tối thiểu và phiên giả để kiểm tra nền tảng. Chưa thực hiện hoặc nghiệm thu B4, B5 hay B6.

Nếu bất kỳ bước nào sai, giữ bằng chứng và dừng phần phụ thuộc. Nhóm nền tảng báo riêng kết quả từng bước và phần chưa thử. Không dùng kết quả này để kết luận có thể phát hành, nhập H3 hoặc triển khai cho đơn vị.
