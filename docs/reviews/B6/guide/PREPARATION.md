# B6 · Rà độc lập trước khi làm chọn theo tên và trang tổng quan

24/12/2026 · Opus 5.6, người rà độc lập · [Quy tắc](../../../specs/B6_GUIDE.md) · [Phạm vi](../../../work_orders/B6_GUIDE_LOCAL.md)

Đã đối chiếu V01–V04 với lộ trình, J01–J14, CS1–CS3, C06–C09, S05–S16, bản rà chặng 3, mã và lược đồ trong `platform/b3`, các trang của ứng dụng gộp và các bài thử cũ. Đủ 24 tiêu chí, 29 bằng chứng ghim khớp, chỉ chọn B6-C1 và B6-C2. Kiểm tra trước giao đạt 6/7, còn thiếu ghi nhận quyền cho lượt này (`ACT_ACTION_MISSING`).

Kết quả đọc mã:

- Quyền giao xe tạm có hiệu lực cả khi đã cài danh mục và vòng đời xe: quyền tạm và phân công chính thức được xét riêng, có một trong hai là đủ. Xe chuyển hoặc thanh lý thì quyền tạm tự kết thúc.
- Làm được mà không thêm bảng hay gói. Tên người, hạn hiện hành và cách tính đến hạn đều đã có trong mã.

Đã sửa trong đặc tả:

- V01: ghi đúng tập máy chủ nhận cho từng danh sách. Danh sách sửa tài khoản phải có cả tài khoản đang khóa, nếu không thì không mở khóa được.
- V02: một cách hiện tên duy nhất. Tên chỉ đi kèm mã đã có trong cùng trả lời, vận hành không nhận thêm gì. Nêu chỗ bài thử cũ kiểm đúng tập trường.
- V03: trạng thái theo giờ máy chủ, không thu hồi dòng đã hết, không gửi trùng khi mất phản hồi. Người nhận đang mở ứng dụng thấy xe mới, vì hiện nay danh sách xe chỉ tải lúc đăng nhập.
- V04: tách yêu cầu chờ mình duyệt và yêu cầu đã gửi. Làm rõ biên 30 ngày, 10% giờ khi mốc giờ đến từ lần xác nhận, một mục có thể nằm ở nhiều nhóm. Định trang đích cho từng số, cách xử lý mục không còn và lỗi tải. Giữ việc kiểm lại phiên khi lấy ảnh chụp.
- Ca thử: thêm biên thời gian, phiên bị thu hồi khi đang tải và giới hạn phần được sửa trong bài thử cũ.

Còn lại, đã ghi trong đặc tả: quản lý vẫn gõ địa điểm nhận xe và phải biết mã cũ khi xe quay lại. Ngưỡng 30 ngày và 10% là giả định, chờ chủ dự án chỉnh khi dùng thật.

Giới hạn: chỉ rà tài liệu và mã. Chưa chạy bài thử ứng dụng, PostgreSQL, Chrome hay kiểm tra workspace.

Quyết định: chấp nhận V01–V04 theo đặc tả đã sửa, thực hiện sau khi ghi nhận quyền và kiểm tra đạt 7/7. Không đóng B6 hay sản phẩm.
