# B6-C3 · Lưu nháp báo hỏng và gửi lại

13/12/2026 · [Phạm vi 032b5ae](../../../work_orders/B6_OFFLINE_LOCAL.md) · [Quy tắc](../../../specs/B6_OFFLINE.md) · [Cách mở](../../../../README.md)

Chủ dự án đã xác nhận hai lựa chọn trong đặc tả. Người vận hành chọn từng phiếu để gửi lại, không tự gửi khi có mạng. Sau khi tải lại hoặc đăng xuất, chỉ đúng người tại đúng đơn vị đăng nhập lại trực tuyến mới được mở nháp.

Chạy lại bằng `python -B tests/b5/offline_lab.py` trong V2. Mỗi nhánh dùng PostgreSQL 16.14 riêng trong Docker, Node 24.19.0 và Chrome trên Windows. Chỉ mẫu tự tạo và 127.0.0.1.

## Kiểm tra danh sách chờ

- D01 · Chrome 390 và 1200 px. Khi lệnh ghi IndexedDB ném lỗi hết dung lượng, trang không báo lưu thành công, giữ nguyên mô tả. Chặn toàn bộ lệnh gọi mạng của trang báo hỏng, lưu hai nháp. Chọn giữ rồi xác nhận hủy đúng một nháp. Một thẻ khác dùng phiên cùng tài khoản cố hủy từ dữ liệu cũ sau khi thẻ đầu đã bắt đầu gửi. Giao dịch từ chối, cập nhật danh sách vẫn còn phiếu chờ.
- D02 · Mất kết nối trước ghi. Khi có mạng không tự gửi. Đăng xuất, tải lại, đăng nhập đúng tài khoản và bỏ phản hồi thành công của máy chủ sau ghi ảnh, sau ghi phiếu. Mỗi lần đều tải lại và gửi lại. Mã phản hồi ảnh 201 rồi 200, phiếu 201 rồi 200. Từng cặp dùng cùng khóa, hai thao tác dùng khóa khác nhau. Đối chiếu còn đúng một phiếu, một sự kiện, hai kết quả lệnh, một ảnh đã gắn và một tác vụ kiểm ảnh khớp. Nháp gửi xong không còn trong hàng đợi.
- D03 · API 4022ad16c4f1 xác nhận hai yêu cầu cùng người đồng thời vẫn nhận cùng thông tin mở nháp. Tài khoản khác nhận thông tin riêng. Chặn sai vai trò, thiếu phiên và yêu cầu tự chỉ định người dùng. Kiểm tra giá trị khóa không xuất hiện trong nhật ký thử. Chrome xác nhận IndexedDB chỉ lưu định danh ngẫu nhiên, phiên bản, IV và bản mã. Đăng nhập A-NV02 không thấy nháp A-NV01. Thu hồi phiên bằng API thật, yêu cầu tiếp theo trả 401, trang xóa nội dung hiển thị và giữ bản lưu.
- D04 · Sau đăng nhập lại, xe đã giao người khác. Trang giữ nháp ở trạng thái cần đối soát, không cho gửi hoặc hủy. API thử mất quyền và khởi động lại. Ảnh ghi trước phiếu một giây. Trước hạn mỗi lệnh 1 ms trả kết quả cũ, đúng hạn bị chặn. Ảnh chưa gắn hết hạn không dùng được và không bị xóa. Phiếu đã gắn ảnh vẫn gửi lại được trong thời hạn riêng.

## Lịch sử và giới hạn

Chrome abee98db7c06 và c828b39b9b71 không hoàn thành do thời gian ảo chạy trước thao tác lưu. Trình thử dùng yêu cầu HEAD tới trang tĩnh cục bộ để chờ I/O, độc lập với thẻ bị chặn mạng. a81a3088061a đạt, bổ sung tình huống chuyển quyền xe và kiểm tra lại 81c31a18f41c đạt. Lượt mở trang 8ee483164437 kiểm tra địa chỉ và đăng nhập. Mô phỏng ngắt kết nối ở lớp gọi mạng của trình duyệt, không ngắt mạng máy người dùng. Chưa thử hết dung lượng vật lý.

B6-C1 API b7034acc1e50 và Chrome dfc79612859d đạt cả phân trang 26 xe. Python 45/45, ví dụ B1 21 và API 10, H2-V1-20261212-01 draft.2 khớp 24/24 T01–T06. Không đổi H1, H3 hoặc V1.

Chỉ trang thử riêng, chưa mở trang từ đầu khi không có mạng, chưa kiểm tra điện thoại thật hay nghiệp vụ khác. Khóa chỉ dùng trong cơ sở dữ liệu thử. Dừng lượt thử thì không mở lại được các nháp còn trên trình duyệt. Chưa đánh giá quản lý khóa vận hành, không phát hành hoặc triển khai. Frontend và API giữ B6-C3 mở. Mức kiểm tra quy trình INVOKED theo biên nhận, không kết luận điều khiển AI.

## Sau rà soát

Người rà phát hiện giao diện dựa vào lần đọc lại danh sách sau khi ghi. Nếu lần đọc lỗi, nội dung nhập còn nguyên dù đã lưu, có thể tạo thêm bản nháp. Sửa tại chỗ để cập nhật đúng dòng từ giao dịch đã thành công. Các thẻ khác đồng bộ qua nút Cập nhật hoặc đăng nhập lại. Chrome 61a9372666f4 trên c81293d6 chặn đọc toàn bộ danh sách trong lúc lưu, chỉ hiện một bản nháp, ô nhập được dọn và nút lưu bị khóa. Các ca mất phản hồi và đổi quyền vẫn đạt. Xem [rà độc lập](REVIEW.md).
