# B5-C1 · Tài khoản, phiên và giao xe tạm

12/12/2026 · [Phạm vi](../../work_orders/B5_LOCAL.md) tại 5b776f2 · [Tiêu chí](../../specs/B5_IDENTITY.md) · [Rà soát độc lập](REVIEW.md)

## Cách kiểm tra

Từ thư mục V2 trên Windows, dùng Node 24.19.0, Docker, PostgreSQL 16.14 và Chrome. Chạy `python -B tests/b5/run.py` để dựng chương trình và thử lần lượt chuyển đổi, API và trình duyệt. Mỗi lượt có dữ liệu riêng tại 127.0.0.1. Khởi tạo hai nơi A và B, mỗi nơi bảy nhân viên mẫu, sáu tài khoản có mật khẩu sinh riêng và một người chưa được cấp tài khoản. Máy khách D1 và D2 đăng nhập riêng tại cùng máy thử. Mốc tám giờ của phiên là giả định để thử. Quy định gửi lại và dùng ảnh nháp là 24 giờ.

| Ca | Kết quả quan sát |
|---|---|
| I01, I09 | Cấp tài khoản không email một lần, đổi tên vẫn thấy phiếu cũ. Khóa làm mất cả hai phiên. Có ba bản ghi cấp, đổi tên và khóa với đúng người thực hiện. Từ chối tự thêm vai trò, tự khóa và thao tác chéo nơi. |
| I02, I03 | D2 không dùng được con trỏ D1. Đăng xuất riêng và đăng xuất tất cả được kiểm tra riêng. Hai phiên còn đọc và ghi được trước hạn 1 ms, bị từ chối đúng hạn và sau 1 ms. Ngừng nhân viên làm mất cả hai phiên kể cả khi kích hoạt lại, đăng nhập mới được phép. |
| I04 | 4 vai trò × 8 thao tác × 2 nơi. Sáu phiên nghiệp vụ trùng danh tính trên hai phiên bản API. Hai quản trị chỉ xem phiên qua /v2/session, /v1/session và bảy thao tác nghiệp vụ đều trả 403. Ảnh và phiếu nơi khác bị từ chối. |
| I05, I07, G01–G09 | Dùng đồng hồ kiểm thử theo ms, rút ngắn khoảng giao xe. Thử trước thời điểm bắt đầu, ngay khi bắt đầu, trước hạn, đúng hạn và sau hạn. Sau thu hồi hoặc hết hạn, quyền chính thức vẫn còn nếu có. Quyền xe không cấp quyền đóng phiếu. Hết quyền thì không đọc tiếp được trang cũ, quản lý vẫn thấy lịch sử. |
| I06, I10 | Giao cho người nghỉ hoặc khác nơi bị từ chối, dữ liệu nghiệp vụ không đổi. Cả hai nơi đều trả 403/403 trước phân công. Sau phân công, hai phiên kỹ thuật cùng đóng với hai khóa khác nhau nhận một 200 và một 409, đúng một sự kiện đóng. Kỹ thuật khác không đóng được. |
| I08 | Mất quyền khi khóa còn hạn bị từ chối. Còn quyền chính thức khi giao tạm hết hạn thì nhận lại phiếu cũ. Đủ 24 giờ nhận 409 RETRY_EXPIRED. Kiểm tra biên ảnh nháp riêng trong B3 P05. |

## Bằng chứng theo lớp

- Lượt f00556a32ca7 chuyển từ B3 có phiếu và PNG đã kiểm tra sang B5. So sánh năm bảng repair, event, request_result, photo, jobs và SHA-256 của PNG trước và sau khi khởi động lại. Từ chối hạ phiên bản không tương thích và từ chối khởi động chế độ tài khoản cố định B3 trên dữ liệu B5.
- Lượt API 060e4c49bdf2 và f8f913806376. Lượt sau thêm kiểm tra kích hoạt lại, thiếu xác thực và hết hạn tự nhiên khi còn phân công chính thức. Thử lại sau rà soát được ghi bên dưới.
- Lượt Chrome 912a3f49529c kiểm tra trang đăng nhập ở khung 320 và 390 px về tràn ngang, thao tác ở 1280 px. Cấp, đổi tên, khóa tài khoản, giao và thu hồi xe, báo hỏng có ảnh, phân công, đóng và kiểm tra đơn vị B. Không có yêu cầu /v1 từ màn hình quản trị khi đăng nhập. Lượt b781fb0fd145 thử nhánh serve với đầu ra terminal mô phỏng, đăng nhập A-O, kiểm tra URL, gửi ngắt và dọn.
- `python -B tests/b3/run.py` e0cb2b4db947 đạt P01–P07, gồm kiểm tra phục hồi với bốn mã SHA-256. Python đạt 45/45, 21 ví dụ, 10 mẫu API và B4 bốn khung trình duyệt. `python -B docs/specs/B2_h2_review.py draft.2` đạt 24/24 H2-V1-20261212-01. NestJS B5 kiểm tra hai nhánh T05c, chưa chạy toàn bộ gói H2 qua NestJS. Không đổi định dạng trao đổi H1–H3 hoặc nguồn V1.

## Kiểm tra lại sau rà soát

Trên cây mã 6c09719b8a84b29fa1dc1c162808542f4c5db466, thay đổi sau lần giao đầu chỉ ở màn hình và phép thử. Rà độc lập phát hiện giao diện chưa từ chối rõ vai trò lạ. Đã sửa tại giao diện và chạy Chrome f8ed0cea744a. Riêng ca này thay trường vai trò trong phản hồi cho giao diện. Chỉ có đăng nhập, đọc phiên và đăng xuất. Các thao tác còn lại dùng nguyên phản hồi API. Kết quả cuối có một phiếu, ba sự kiện, bốn kết quả yêu cầu, một ảnh và một việc kiểm ảnh.

Rà độc lập chạy chuyển đổi 083371d457b5 và API 761ff4329995. Kiểm tra I02 ban đầu chỉ đọc phiên của D2 sau khi D1 thoát. Đã thêm yêu cầu mở trang tiếp theo bằng con trỏ riêng D2 sau khi D1 thoát, rồi thử lại sau khi thoát tất cả. Chạy lại toàn bộ nhánh API trên bản dựng máy chủ hiện tại a676f355bffd đạt cả hai nơi. Nhật ký ứng dụng trong các lượt không chứa mật khẩu mẫu hoặc mã phiên do Python theo dõi. [Kiểm tra khi trả kết quả](recheck/worker-return.json) đạt 7/7.

## Giới hạn

Chỉ thử dữ liệu tự tạo trên một máy, chưa dùng điện thoại vật lý, mạng nội bộ hoặc tài khoản thật. Phiên và quyền được kiểm tra tại API. Chưa đánh giá triển khai, khôi phục mật khẩu, vòng đời dữ liệu thật, nhập Excel, QR hoặc hoạt động ngoại tuyến. Chưa kết luận B5-C2 hoặc B6. Bản dựng web đặt nhầm đường dẫn trong lần thử đầu đã chuyển vào thư mục nội bộ bị loại khỏi Git. Các kiểm tra hồ sơ trước khi giao đạt 7/7 sau hai lượt 5/7 và 6/7 đã ghi trong [nhật ký](../../../CVF_SESSION/ROADMAP_PROGRESS.md). Không thử hành vi quản trị AI.
