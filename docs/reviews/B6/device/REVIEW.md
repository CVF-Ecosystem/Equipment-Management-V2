# B6 · Rà độc lập G01–G04

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_DEVICE_LOCAL.md) · [Kết quả nhóm](RESULT.md) · [Kiểm tra](final/reviewer-fast.json)

Rà ba tệp thử tại 51c0c730d80c01cf4a73579028eb0741dd335c04 sau d703a94. Cây mã khớp bản được giao. Không đổi ứng dụng và lược đồ. Mỗi lần truy cập khởi chạy Chrome với thư mục hồ sơ riêng theo nơi thử. Giữ cùng máy chủ tại 127.0.0.1. Chỉ chặn yêu cầu từ trang và bỏ phản hồi sau khi ghi thành công.

Tự chạy device_lab.trial() trên bản dựng chung. Lượt 3edf75fb853e đạt bảy lần mở Chrome, hai hồ sơ 390 và 1200 px. Hai nháp không tạo phiếu hoặc ảnh trên máy chủ. Cùng tài khoản ở hồ sơ khác và người khác ở hồ sơ ban đầu không thấy nháp. Người tạo đăng nhập lại thấy cả hai. Gửi một phiếu, mất phản hồi và gửi lại cùng khóa, cùng nội dung cho kết quả 201 rồi 200. Bản chưa gửi được giữ cho đến khi người tạo xác nhận hủy riêng.

Quản lý phân công, kỹ thuật viên ghi nhật ký và hoàn thành. Sau mở lại, quản lý thấy 0 phiếu mở và 1 phiếu đóng. Kết quả 1|3|4|1|1 với đúng một dòng nhật ký, ba sự kiện đúng người và thứ tự, mã băm PNG và tác vụ khớp. Không còn hồ sơ thử, tệp điều khiển hoặc container của lượt này. Nhật ký, đồng hồ thử và ảnh mẫu còn trong thư mục nội bộ platform/b3/.runtime/3edf75fb853e.

Đề nghị nhận riêng G01–G04. Phần B6-C2 ở đây chỉ gồm nhật ký và hoàn thành. Cả hai hồ sơ ở cùng máy, chưa thử mất mạng toàn thiết bị hoặc thiết bị thật. P01–P04 và B6 còn mở. B7 chỉ rà đầu vào.
