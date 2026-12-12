# B6-C3 · Rà độc lập hàng đợi trong trang sửa chữa

13/12/2026 · [Ca thử](../../../specs/B6_QUEUE.md) · [Phạm vi](../../../work_orders/B6_QUEUE_LOCAL.md) · [Nhóm thực hiện](returned/worker-return.json) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_QUEUE_LOCAL implementation team
Reviewer: b6review

Đã đối chiếu 10 tệp từ c1d2e97 đến cây 5a8a9935641f3a8b85cb3513c8a985768a816423. Không sửa ứng dụng hay bộ thử. Chạy độc lập trial('web') từ tests/b5/queue_lab.py trên bản đã biên dịch, PostgreSQL 16.14 riêng tại máy. Chrome 5abb6ca669c2 đạt 1|3|4|1|1, mã thoát 0. Kiểm tra nhật ký đạt.

- D05 · Mã máy chủ chỉ báo khả năng dùng hàng đợi cho người vận hành khi có bảng nháp, giữ nguyên nội dung phiên. Hai trang dùng chung OperatorQueue. Chặn yêu cầu mở khóa khiến trang chính quay về đăng nhập kèm báo lỗi. Không hiện nút gửi kiểu cũ.
- D06 · Chặn kết nối trong trang chính, lưu nháp, bắt đầu gửi rồi đổi tài khoản. Tài khoản khác không thấy nháp. Đăng nhập lại đúng tài khoản qua hai trang cùng nguồn mở đúng mã. Bỏ phản hồi sau khi ghi ảnh và phiếu. Mỗi bước ghi nhận 201 rồi 200 với khóa được giữ riêng. Sau xác nhận không còn nháp trên trang.
- D07 · Chặn phân công trước khi ghi rồi bỏ phản hồi sau khi ghi. Cả ba lần thử cùng khóa và nội dung. Khi đã xác nhận nhưng không tải được danh sách, trang báo đã phân công và yêu cầu tải lại, không đề nghị gửi lại. Lúc hoàn tất cũng thử mất phản hồi sau ghi. Chỉ cho gửi lại đúng thao tác, khóa chọn phiếu, sửa nội dung, ghi nhật ký và tải lại danh sách trong khi chưa rõ kết quả. Nhánh từ chối do xung đột được rà qua mã nguồn.
- D08 · Chrome ở 390 và 1200 px. Quản lý xem lại đúng phiếu, nhật ký và nội dung hoàn tất. PostgreSQL có một phiếu đóng, một ghi chú của kỹ thuật và ba sự kiện báo hỏng, phân công, đóng đúng người, thứ tự và phiên bản. Một PNG khớp SHA-256, tác vụ đối chiếu đạt.

Đề nghị nhận riêng D05–D08 trên mẫu tại máy sau khi đối chiếu [kết quả chạy lại](RESULT.md) B6-C1, J01–J04, D01–D04, Python 45/45 và H2 24/24 của nhóm thực hiện. Chỉ mô phỏng gián đoạn ở lời gọi mạng trong trang. Phân công và hoàn tất chưa rõ kết quả chỉ giữ trong trang đang mở. Frontend và API giữ B6-C3 mở về thiết bị thật, mở trang từ đầu khi mất mạng và quyết định lưu cho vai trò khác. Chưa kết luận phát hành.
