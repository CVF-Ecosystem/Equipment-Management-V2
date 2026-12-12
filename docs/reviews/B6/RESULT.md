# B6-C1 · Kết quả luồng sửa chữa tại máy

13/12/2026 · [Thiết kế](../../specs/B6_FLOW.md) · [Phạm vi 8d8749d](../../work_orders/B6_FLOW_LOCAL.md) · [Mở thử](../../../README.md)

## Từ lúc báo hỏng đến khi kiểm tra lại xe

Dùng máy Windows hiện có, Node 24.19.0, Docker với PostgreSQL 16.14, Chrome và Python. Mỗi lượt tạo cơ sở dữ liệu riêng, nạp danh mục Excel tự tạo qua dịch vụ B5, mở tài khoản riêng và giao xe 001. Cùng mã xe tồn tại ở nơi khác. Xem [bộ thử](../../../tests/b5/flow_lab.py) và [thao tác Chrome](../../../tests/b5/flow_journey.js). Chạy lần lượt bằng `python -B tests/b5/flow_lab.py`. Dừng bản thử đang phục vụ trước khi dựng lại web.

| Ca | Kết quả quan sát |
|---|---|
| F01 | Chrome 579b4991d75c ở 390 và 1200 px. A-NV01 gửi, A-M giao việc, A-NV03 ghi nội dung và hoàn thành, A-M xem lại nội dung, lịch sử và số liệu. Kiểm tra chiều rộng trang và dọn thông tin sau đăng xuất. 9d380420beb7 thử đầu ra tương tác trong bộ nhớ, HTTP 200, đăng nhập, ngắt và dọn lượt. |
| F02 | Làm mất phản hồi sau khi nhận đủ nội dung thành công từ máy chủ, lần lượt với ảnh và phiếu. Hai cặp mã HTTP đều là 201 rồi 200. Giữ mô tả khi gửi lại. Một phiếu, một ảnh và ba sự kiện. Qua API 766050a25324 cùng khóa khác nội dung trả KEY_REUSED, yêu cầu mới tạo mã khác. |
| F03 | Lượt API từ chối PNG cắt ngắn với 415, dùng ảnh của người khác với 409. Chưa có phiếu hay sự kiện sau hai lỗi. Đổi người phụ trách rồi gửi lại yêu cầu cũ bị từ chối với 404. |
| F04 | Phiên thiếu 401, vận hành và quản trị không được đọc danh sách xưởng. Quản lý nơi khác không phân công được. Chặn hoàn thành trước giao và kỹ thuật viên khác sau giao. Hai phiên độc lập của người được giao dùng hai khóa cùng phiên bản, một CLOSED và một STALE. |
| F05 | Đếm mở/đóng tại A lần lượt 0/0, 2/0, 1/1, 0/2. Còn một phiếu thì OPEN. Hết phiếu trả CHECK_RELEASE. B không nhận lịch sử A. Sau chuyển, xe biến mất khỏi tập hoạt động A và danh sách kỹ thuật viên cũ. Quản lý A vẫn xem lại hai phiếu. |
| F06 | Hai lượt kiểm tra bảng repair, event, request_result, photo và jobs. Mỗi phiếu có đúng ba sự kiện REPORT, ASSIGN, CLOSE gắn đúng người và phiên bản 1, 2, 3. Đối chiếu SHA-256 tệp PNG với cơ sở dữ liệu, tác vụ kiểm ảnh MATCH. Lượt Chrome có bốn kết quả yêu cầu đã ghi, gồm một ảnh. |

## Chạy lại phần đã có

- B3 29b4da51c18b đạt P01–P07. B5 98a2b407213d, 33e3520ea829 và 7cff530c7af8 đạt khởi động lại, I01–I10, G01–G09, 64 ô quyền và Chrome.
- Trên cùng bản máy chủ đã dựng, chạy trực tiếp các nhánh thử riêng của B5. Dịch vụ danh mục cf5f533d530f, nhập b594215f07f8 và vòng đời f21dadfab57f đạt. Phục hồi 66711b2f099f khớp 28 bảng và một PNG. Phiên cũ bị từ chối. Xem trước năm bảng Excel đạt.
- Python đạt 45/45, 21 ví dụ B1, 10 ví dụ API trên 8 đường dẫn. H2-V1-20261212-01 bản 0.1.0-draft.2 khớp 24/24. Giữ nguyên T01–T06 và định dạng H1–H3.

- Chrome B5 đọc QR 84b31b02f3f3, nhập 2d8e15f4e332 và bàn giao 88341f1f8edc đạt.

## Phân trang và kiểm tra bổ sung

[Rà độc lập](REVIEW.md) bản fe588180 phát hiện màn hình chỉ đọc 25 mục đầu của danh sách xe và lịch sử. Đã sửa để dùng con trỏ do máy chủ trả về tới hết danh sách. Trên cb345907, lượt 20f2d9d73bca chạy lại quy trình một ảnh, một phiếu, sau đó giao thêm 25 xe và tạo 25 phiếu bằng dịch vụ. Chrome đọc đủ 26 mã xe khác nhau và 26 phiếu khác nhau, gồm phiếu đã đóng. Chưa đánh giá hiệu năng khi dữ liệu lớn hoặc thay đổi trong lúc đọc nhiều trang.

## Giới hạn

Thử ba vai trò nghiệp vụ trên một máy và chặn tài khoản quản trị truy cập nghiệp vụ. Không thử điện thoại vật lý hoặc cài mới. Ảnh PNG nhỏ tự tạo, màn hình nghiệp vụ hiển thị số ảnh. Gửi lại trong cùng trang, giới hạn máy chủ 24 giờ. Không kiểm tra mất điện toàn hệ thống. Chưa có hàng đợi bền vững sau khi tải lại trang. Danh sách thử hữu hạn, chưa kiểm tra tải lớn. B6-C2 và B6-C3 giữ riêng. Không phát hành hay triển khai. Các kiểm tra quy trình ở mức INVOKED. Không đánh giá điều khiển AI.
