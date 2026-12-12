# B6-C3 · Kết quả D05–D08 trên máy thử

13/12/2026 · [Phạm vi](../../../specs/B6_QUEUE.md) · [Lệnh thử](../../../work_orders/B6_QUEUE_LOCAL.md) tại c1d2e97 · [Bàn giao](returned/worker-return.json)

Dùng mẫu tự tạo trên 127.0.0.1, Node 24.19.0, PostgreSQL 16.14 và Chrome. Chạy tests/b5/queue_lab.py ở chế độ web với bản dựng dùng chung và kiểm tra riêng chế độ serve. Không cần V1 khi chạy.

- D05 · Chrome 04a1ce034bee. Khi chặn lấy khóa, trang chính báo không mở được danh sách. Sau khi đăng nhập lại, chỉ có giao diện hàng đợi. Lượt cũ 627726819452 trên máy chủ chưa có bảng nháp vẫn gửi được, kiểm tra cả phân trang 26 xe và 26 dòng lịch sử.
- D06 · Ngắt yêu cầu trong trang đang mở, lưu tại máy, đổi sang A-NV02 không thấy nháp. A-NV01 mở đúng nháp qua trang riêng và trang chính sau tải lại. Bỏ phản hồi thành công của từng bước ảnh và phiếu, mỗi bước trả 201 rồi 200 với cùng khóa khi gửi lại. Nội dung phiếu giữ nguyên. Sau xác nhận không còn nháp trong danh sách.
- D07 · Phân công bị chặn trước ghi, mất phản hồi sau ghi rồi gửi lại thành công. Cùng nội dung và khóa. Chặn tải danh sách sau xác nhận, chỉ làm mới và không gửi thêm lệnh. Khi hoàn thành bị mất phản hồi, khóa nhập việc, nhật ký và chọn nhóm, gửi lại đúng lệnh rồi mở lịch sử.
- D08 · Chrome 390 và 1200 px. Đối chiếu cơ sở dữ liệu 1 phiếu đóng, 3 sự kiện đúng thứ tự và người thực hiện, 4 kết quả yêu cầu, 1 ảnh PNG đúng mã băm và 1 nhật ký A-NV03. Hai địa chỉ trang và đăng nhập thử đạt ở b18922f14c89.

## Đối chiếu

Luồng cũ 4e1ab5549966 và 627726819452, nhật ký và nhóm 20d79f9c9f21 và 59bd54653811, nháp riêng 813a33adf093 và 11392d0265c6 đều đạt. Có kiểm tra hết quyền, hai mốc 24 giờ riêng, tranh chấp khi đóng và giữ phiếu chưa đóng. Python 45/45, B1 21 ví dụ, 10 ví dụ API. H2-V1-20261212-01 draft.2 T01–T06 khớp 24/24, gồm T05c trước và sau phân công. Giữ kiểm tra quyền V2. Không đổi H1, H3 hoặc V1.

Giới hạn thử do nhóm chọn cho lệnh phân công và hoàn thành là chỉ giữ trong trang đang mở. Khi đã thoát cần xem lại trạng thái. Chưa kiểm chứng mở từ đầu khi mất mạng, thiết bị thật hoặc môi trường triển khai. Nhóm giao diện và dịch vụ giữ B6-C3 mở. Kiểm tra quy trình ở mức INVOKED theo biên nhận, không kết luận về điều khiển AI.
