# B6-C1 và B6-C3 · Tranh chấp trên phiếu và nháp sau đổi người

13/12/2026 · [Phạm vi](../../../work_orders/B6_CONFLICT_LOCAL.md) tại 38b1228 · [Ca thử](../../../specs/B6_CONFLICT.md) · [Bàn giao](returned/worker-return.json)

Lượt 83b56986b1a8 chạy trial() của [conflict_lab.py](../../../../tests/b5/conflict_lab.py) trên bản dựng B3 và flow. Chrome chạy ẩn trên Windows, Node 24.19.0, PostgreSQL 16.14 tại 127.0.0.1. Bảy lần mở Chrome trên hai hồ sơ, dùng xe, tài khoản, ảnh PNG và đồng hồ mẫu.

| Ca | Cách thử | Kết quả |
|---|---|---|
| G09 | Hai phiên đăng nhập riêng của quản lý A mở cùng phiên bản 1. Hai khung 1200 và 390 px chọn A-NV03 và A-NV04. Cả hai yêu cầu chờ nhau trước khi gửi. | Một lần thành công (200), một lần xung đột (409). Phiên bị từ chối bị khóa ghi, tải lại thấy A-NV03. |
| G10 | Hai phiên của kỹ thuật viên được giao gửi hai nội dung khác nhau từ phiên bản 2. | Một 200, một 409. Tải lại thấy “G10 Thay đèn”. Quản lý thấy 45 phút dừng, gồm 20 phút ngày 31/12/2026 và 25 phút ngày 01/01/2027 theo giờ Việt Nam. |
| G11 | A-NV01 lưu nháp rồi đóng Chrome. Quản lý chuyển xe sang A-NV02. | Mở lại, A-NV02 không thấy nháp. A-NV01 thử gửi, ứng dụng kiểm tra quyền và chuyển sang đối soát, không còn nút gửi. |
| G12 | A-NV01 ghi lý do và mã MAU-G12 rồi mở lại. | Bản lưu chỉ đọc, mã tham chiếu hiển thị chưa xác minh. A-NV01 ở hồ sơ khác và A-NV02 ở hồ sơ gốc không thấy bản lưu. |

Máy chủ có một phiếu đóng, ba sự kiện đúng phiên bản và người thực hiện, bốn kết quả yêu cầu, một ảnh khớp mã băm và một tác vụ kiểm ảnh. Số lượng giữ nguyên sau đối soát. Quản lý B không thấy phiếu. Phiên ghi thành công nhận thông báo và tự làm mới. Bài thử yêu cầu phiên bị từ chối tải lại và thấy kết quả của phiên ghi thành công, bất kể phiên nào ghi trước.

Kiểm tra bổ sung đạt 45/45 ca Python, 21 ví dụ B1, 10 ví dụ API trên 8 đường dẫn và 24/24 ca H2 draft.2. Các kiểm tra quy trình ở mức INVOKED, không xác nhận hành vi quản trị AI.

Đã dọn hồ sơ và tệp điều khiển tạm. Hai phiên cùng vai trò dùng cùng tài khoản mẫu với hai lần đăng nhập riêng. Chưa thử hai thiết bị thật, mất mạng toàn máy hay mạng riêng. P02, P04 và B6 còn mở. Chưa triển khai B7.
