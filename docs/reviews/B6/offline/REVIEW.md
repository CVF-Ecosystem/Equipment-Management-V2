# B6-C3 · Rà độc lập nháp báo hỏng và gửi lại

13/12/2026 · [Ca thử](../../../specs/B6_OFFLINE.md) · [Phạm vi](../../../work_orders/B6_OFFLINE_LOCAL.md) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_OFFLINE_LOCAL implementation team
Reviewer: b6review

Đối chiếu 11 tệp từ 032b5ae đến cây bb0a81b39ba0bdbe36dd963d98210012b2c92008. Chạy độc lập trial('api') và trial('web') từ tests/b5/offline_lab.py trong hai tiến trình riêng với bản biên dịch sẵn. PostgreSQL 16.14 và Chrome tại máy. Lượt 5bd954d05f08 và 584ccfe087b7 đạt các ca ban đầu.

- D01 · Chặn yêu cầu mạng trong trang báo hỏng. Lỗi ghi mô phỏng giữ nguyên nội dung. Lưu hai nháp, giữ rồi hủy đúng một nháp đã chọn. Thẻ khác với dữ liệu cũ không thể hủy phiếu đã bắt đầu gửi.
- D02 · Mất kết nối trước ghi, mất phản hồi sau ghi ảnh và sau ghi phiếu. Không tự gửi khi kết nối trở lại. Tải lại, đăng nhập và chủ động gửi lại với cùng khóa từng bước. Dọn bản đã xác nhận, có đúng một ảnh gắn, một phiếu và một sự kiện.
- D03 · Cấp đồng thời cho cùng người nhận một kết quả. Tài khoản khác có dữ liệu mở khóa riêng, không thấy nháp cũ. Mã nguồn dùng AES-GCM gắn mã người, mã nháp và phiên bản, tạo IV mới mỗi lần. Đã kiểm tra cấu trúc bản ghi trong IndexedDB, từ chối sai vai trò, dọn màn hình sau đăng xuất và 401.
- D04 · Đổi người được giao xe giữ bản cần đối soát qua lần đăng nhập sau. Thử khởi động lại và hai thời hạn 24 giờ lệch nhau một giây. Ngay trước hạn một mili giây nhận lại kết quả cũ, đúng hạn bị chặn. Hết hạn ảnh không rút ngắn thời hạn phiếu đã gắn.

## Phát hiện và thử lại

Bản đầu đọc lại toàn bộ danh sách ngay sau mỗi lần ghi. Nếu ghi thành công nhưng đọc thất bại, biểu mẫu chưa được dọn và người dùng có thể lưu cùng mô tả lần nữa thành nháp khác. Người rà sửa tại platform/b3/web/offline/main.tsx để cập nhật đúng dòng theo giao dịch đã hoàn tất. Các thẻ khác đọc lại khi bấm cập nhật hoặc đăng nhập lại. Nhóm thực hiện thêm kiểm tra chặn getAll khi lưu trong tests/b5/offline_journey.js. Không thay đổi máy chủ.

Đã chạy lại Chrome độc lập ff31094117dc trên cây c81293d6729f589eb0edc2919232da2668e88bf0. Khi chặn đọc toàn bộ danh sách, trang vẫn báo đã lưu đúng một nháp, xóa ô mô tả và khóa nút lưu đến khi có nội dung mới. Kết quả 1|1|2|1|1 và kiểm tra nhật ký đạt.

Đề nghị nhận riêng D01–D04 cùng [kết quả chạy lại](RESULT.md) B6-C1, Python và H2. Thử hai khung trình duyệt cùng nguồn và chặn yêu cầu mạng của trang mẫu. Chưa thử mất mạng vật lý, mở lần đầu khi không có mạng, điện thoại thật hoặc nghiệp vụ ngoài báo hỏng. Khóa thuộc cơ sở dữ liệu thử, không dùng cho vận hành thật. Frontend và API giữ B6-C3 mở.
