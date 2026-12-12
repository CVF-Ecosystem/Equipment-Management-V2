# B6-C2 · Kiểm tra lịch bảo dưỡng và đại tu

13/12/2026 · [Phạm vi 1c4354c](../../../work_orders/B6_CYCLE_LOCAL.md) · [Quy tắc và giả định](../../../specs/B6_CYCLE.md) · [Cách mở](../../../../README.md)

Từ V2 chạy `python -B tests/b5/cycle_lab.py` để dựng và thử lại hai nhánh. Các lượt dưới đây dùng Node 24.19.0, PostgreSQL 16.14 tách riêng từng lượt trong Docker, Chrome trên một máy Windows. Lượt giao diện dùng lại bản máy chủ vừa dựng. Chỉ có mẫu tự tạo. Ngày ban đầu của máy chủ thử là 02/12/2026 theo giờ Việt Nam.

## API 15fd30370178

- J11 · Thiếu phiên, sai vai trò và truy cập chéo đều bị chặn. Hai yêu cầu khác khóa cùng xe và phân hệ viết khác hoa thường, khoảng trắng và mô tả chỉ tạo một lịch. Kiểm tra thêm chữ K toàn chiều rộng. Cùng xe và phân hệ vẫn tạo được lịch đại tu riêng. Đơn vị B có xe cùng mã và lịch riêng.
- J12 · Đến đúng ngày dù mới chạy 40/100 giờ. Thay đồng hồ vẫn cảnh báo tháng. Dời kỳ tháng giữ nguyên ngày gốc và yêu cầu xác nhận giờ. Đã chạy 99,8 giờ, đồng hồ mới 0,1 thì mốc kế là 0,3. Đúng 0,3 báo hạn. Thử chỉ số giảm, đã vượt kỳ, thiếu và xác nhận lại, từ chối phiên bản cũ. Khởi động lại dịch vụ và đăng nhập lại cho cùng lịch và lịch sử.
- J13 · Hai yêu cầu đồng thời từ cùng tài khoản quản lý thử, chỉ gắn được một lần. Chặn đổi chu kỳ, gắn trùng và chuyển loại khi đang làm. Vẫn ghi nhật ký, gia hạn, chặn điều chuyển. Đóng phiếu khác không đổi lịch. Kỹ thuật viên đóng phiếu đại tu lúc 01 giờ ngày 03/12 theo giờ Việt Nam. Gửi lại vẫn chỉ một dòng hoàn tất. Mốc tháng mới 03/12/2027, phần giờ chờ xác nhận. Lịch bảo dưỡng không đổi.
- J14 · Kỳ từ 31/10 đến 30/11. Khi gắn và đóng đồng thời, kết quả phải tương ứng thứ tự đã thực hiện và không còn liên kết mở. Gửi lại trước 24 giờ 1 ms trả kết quả cũ, đúng hạn bị chặn. Sau điều chuyển, lịch sử ở nơi gửi, không ghi tiếp được. Đối chiếu số sự kiện trong PostgreSQL.

## Trình duyệt và kiểm tra lại

Lượt web 70ecb3c8105b dùng ngày thực với hạn mẫu đã qua nên bị chặn trước khi mở trang. Đã dùng chung ngày thử cho cả ba chế độ. Không đổi điều kiện kiểm tra hạn của máy chủ. Lượt 46baf4e83ef4 đạt ở 1200 và 390 px. Bỏ phản hồi sau khi ghi, gửi lại vẫn một lịch. Kiểm tra sáu lần thay đổi gồm tạo, thiếu số, thay đồng hồ, xác nhận, đổi kỳ và gắn phiếu. Hạn ngày vẫn hiện, mốc giờ 25, điều chỉnh bị khóa. Lượt 238432396b6e kiểm tra ba địa chỉ trang và đăng nhập quản lý trong chế độ mở thử.

B6-C1 API 5b117538512c và Chrome f2a4b0616c82 đạt cả phân trang 26 dòng. J01–J04 API a2852d215ab9 và Chrome 046a1401f910 đạt. J05–J06 11/11 bài Node. J07–J10 API c605f94d2871 và Chrome 13635691165b đạt. Python 45/45, B1 21 ví dụ và API 10. H2-V1-20261212-01 draft.2 khớp 24/24 T01–T06.

## Giới hạn

Giả định thử gắn phiếu kế hoạch đã giao cùng xe. Phiếu đóng chưa ghi chỉ số giờ nên quản lý xác nhận riêng. Không tự tạo phiếu, không đặt chu kỳ mặc định cho từng nhóm xe. B6-C2 vẫn mở cho nhóm bảo trì về cấu hình, nhập theo lô và kiểm chứng trên nhiều thiết bị. B6-C3 giữ nháp ngoại tuyến. V1 EA-05 chưa xong, H1 chưa đối chiếu lịch, H3 chưa nhận. Không thay đổi V1, phát hành hay triển khai. Mức kiểm tra quy trình INVOKED theo biên nhận, không kết luận về điều khiển AI.

## Kiểm tra sau sửa tại chỗ

Bản 9593c0a9 lấy mã phiếu từ liên kết hiện hành trong dòng hoàn tất, trong khi liên kết đã được giải phóng. Người rà sửa giao diện để đọc mã từ sự kiện hoàn tất. Bản f8a46c30 qua kiểm tra bàn giao 7/7. Lượt Chrome 5c18cd63a441 mở trang lần hai sau khi kỹ thuật viên đóng phiếu qua API. Lần thay đổi thứ bảy hiện đúng mã phiếu, nội dung hoàn tất và cảnh báo xác nhận giờ. Đã thử lại bố cục ở 390 px.

Lượt API e4075e8b7a72 thêm lần thay đồng hồ thứ hai trong cùng kỳ với chỉ số tăng từ 20 lên 80. Phần giờ vẫn yêu cầu xác nhận. Khi quản lý xác nhận đã chạy 75/100 giờ, mốc tiếp theo là 105. Khởi động lại vẫn giữ lịch sử. Xem thêm [đối chiếu độc lập](REVIEW.md).
