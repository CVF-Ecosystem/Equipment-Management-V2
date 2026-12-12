# B6-C2 · Bàn giao phiếu kế hoạch gắn lịch

13/12/2026 · [Phạm vi](../../../work_orders/B6_LINKED_LOCAL.md) tại 2a8327d · [Ca thử](../../../specs/B6_LINKED.md) · [Bàn giao](returned/worker-return.json)

Lượt b2c682d79c6d trên Windows, Node 24.19.0, PostgreSQL 16.14 và Chrome chạy ẩn. Dùng bản dựng B3, flow, plan và cycle tại máy, chạy trial() của [linked_lab.py](../../../../tests/b5/linked_lab.py). Bốn lượt mở Chrome kế tiếp với hai hồ sơ riêng, cùng dịch vụ tại 127.0.0.1. Tài khoản, thời gian và xe đều là mẫu.

| Ca | Thao tác | Kết quả |
|---|---|---|
| G05 | Quản lý A dùng trang kế hoạch ở 1200 px, lập phiếu cho xe 001, giao A-NV03 | Đúng một phiếu kế hoạch ở phiên bản 2, đúng người và lý do ban đầu. |
| G06 | Tạo hai lịch qua API tại máy, mở lại hồ sơ văn phòng để gắn phiếu vào lịch bảo dưỡng | Giao diện khóa sửa kỳ. Dịch vụ từ chối đổi kỳ với mã 409. Lịch đại tu riêng cùng xe và phân hệ được giữ để so sánh. |
| G07 | Chuyển đồng hồ mẫu qua nửa đêm tại Việt Nam, thử đóng với A-NV04 rồi mở hồ sơ hiện trường 390 px cho A-NV03 | A-NV04 nhận 403, phiếu vẫn mở và lịch sử không đổi. A-NV03 hoàn tất trên giao diện. Cơ sở dữ liệu có đúng một sự kiện đóng. |
| G08 | Mở lại trang lịch ở văn phòng và đối chiếu với dịch vụ | Hoàn tất 03/12/2026, hạn sau 03/01/2027. Thiếu số giờ khi đóng nên hiện yêu cầu xác nhận. Lịch sử tạo, gắn, hoàn tất khớp phiếu, người, thời điểm và nội dung. Đã bỏ khóa gắn phiếu. Toàn bộ lịch đại tu giữ nguyên. Quản lý B không thấy phiếu hay lịch của A. |

Kiểm thử bổ sung đạt 45/45 ca Python, 21 ví dụ B1, 10 ví dụ API trên 8 đường dẫn và 24/24 ca H2 draft.2. Không đổi luật, dữ liệu trao đổi hay quyền. Đã bỏ mục lặp do chạy lại bước đồng bộ hồ sơ sau 2a8327d. Các kiểm tra quy trình ở mức INVOKED, không xác nhận hành vi quản trị AI.

Bài thử dọn hai hồ sơ và mã điều khiển sau khi chạy. Chỉ kiểm tra trên cùng máy. B6 còn mở, chưa có bằng chứng điện thoại hoặc mạng riêng. Không triển khai B7.
