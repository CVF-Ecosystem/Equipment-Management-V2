# B6-C3 · Nháp báo hỏng và gửi lại

13/12/2026 · Sau ecb4480 · [Luồng sửa chữa](B6_FLOW.md) · [Quyền B5](B5_IDENTITY.md) · [T05](B1_B2_CONTRACT.md) · [Lộ trình](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md)

Áp dụng chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chỉ dữ liệu tự tạo trên 127.0.0.1, Docker, PostgreSQL, Chrome và Node đã có. Không cài gói, không thiết bị ngoài, ảnh thật, dữ liệu thật, tài khoản thật, sửa V1, nâng workspace, phát hành hoặc triển khai.

## Giới hạn thao tác

Thử trang /offline/index.html cho người vận hành có phiên B5 và xe được giao. Tách khỏi trang /flow hiện hành để không thay đổi cách hoạt động của các lượt thử cũ. Quản lý, kỹ thuật viên và quản trị không được dùng hàng đợi này. Chỉ báo hỏng và PNG tự tạo. Không làm hàng đợi cho phân công, nhật ký, hoàn tất, nhập lô hay điều chuyển.

Giả định thử theo nguyên tắc giữ dữ liệu. Người vận hành chủ động gửi từng phiếu khi có mạng. Chỉ người tạo tại đúng nơi đăng nhập lại trực tuyến mới mở được nháp đã lưu sau tải lại hoặc đăng xuất.

- D01 · Đăng nhập trực tuyến bằng phiên B5. Khi trang đang mở, nhập mô tả cho xe được giao và tạo ảnh mẫu. Lưu rõ ràng nhiều nháp vào IndexedDB trước khi gửi, chỉ báo đã lưu sau khi giao dịch thành công. Không đòi mạng để lưu trong trang đã mở. Không được để lỗi ghi làm mất nội dung nhập hoặc tiếp tục gửi. Bản chưa gửi được hủy sau xác nhận. Không tự xóa theo tuổi.
- D02 · Bản đã bắt đầu gửi giữ bất biến nội dung, khóa ảnh, khóa phiếu và mã xe. Ghi trạng thái bền trước khi gọi máy chủ, lưu mã ảnh trả về trước khi gửi phiếu. Không xóa hay cấp khóa mới nếu chưa biết kết quả. Không tự gửi khi có mạng. Mất phản hồi trước ghi, sau ghi ảnh và sau ghi phiếu, tải lại rồi đăng nhập và gửi lại đều phải cùng nội dung và khóa. Chỉ dọn đúng bản đã được máy chủ xác nhận thành công hoặc nháp chưa gửi được chọn hủy. Hai tab cũ không được khôi phục bản đã xóa hoặc ghi đè bản mới.
- D03 · Tách đơn vị và người tạo theo danh tính từ phiên máy chủ. Dữ liệu trình duyệt lưu dạng mã hóa AES-GCM với IV mới từng lần và gắn định danh bản ghi, chỉ mở bằng khóa của tài khoản. Không lưu mật khẩu, token, khóa giải mã, nội dung hoặc ảnh rõ vào bộ nhớ bền của trình duyệt. Xóa dữ liệu đang hiển thị khi đăng xuất hoặc 401. Chặn tài khoản khác kể cả khi biết mã nháp. Tải lại trang cần có mạng để đăng nhập lại. Không cung cấp đăng nhập ngoại tuyến, không lưu trang qua service worker.
- D04 · Gửi lại phải kiểm tra xe còn được giao, không đổi sang xe khác. Quyền và 24 giờ do máy chủ quyết định như T05 và B5. Ảnh nháp và lần gửi phiếu tính độc lập từ lần ghi thành công đầu tiên từng bước. Đúng hạn, sai quyền, xung đột hoặc không còn ảnh thì giữ bản chờ đối soát, báo lý do rõ, không tự xóa. Không kéo dài thời hạn. Bản chỉ lưu tại máy, chưa gửi, chưa có thời điểm ghi máy chủ.

## Hợp đồng và đối chiếu

Cài offline.sql chỉ trong lượt thử riêng sau life.sql. POST /v2/offline-key nhận {}, chỉ OPERATOR có phiên hợp lệ, trả {owner,key} với owner là mã ngẫu nhiên bền cho cặp nơi và người, key là 32 byte ngẫu nhiên mã hóa base64. Cấp lần đầu nguyên tử tại PostgreSQL, dùng lại qua lần đăng nhập, không nhận danh tính từ máy khách. Cache-Control no-store. Không ghi nội dung phản hồi trong log, tài liệu hoặc Git. Đây là phương án thử tại máy, khóa lưu trong cơ sở dữ liệu thử tách biệt. Chưa đánh giá quản lý khóa cho vận hành thật.

Giữ /v2/login, /v2/session, /v2/logout, /v1/equipment có phân trang, /v1/photos và /v1/repairs. Dùng API và PostgreSQL thật tại máy. Dùng Chrome 390 và 1200 px, chặn yêu cầu hoặc bỏ phản hồi thật bằng trình thử, không giả lập quyết định máy chủ. Đối chiếu bản ghi, ảnh, số phiếu, sự kiện và khóa gửi lại. Kiểm tra tài khoản khác, 401, quyền hết, thời điểm 24 giờ trừ 1 ms và đúng hạn. Chạy lại B6-C1, Python và H2 draft.2 T01–T06. H1 và H3 không đổi.

Frontend và API giữ B6-C3 mở về mở trang từ đầu khi không mạng, nhiều thiết bị và các nghiệp vụ khác. B6-C2 vẫn còn kiểm chứng thiết bị riêng. Không kết luận về điều khiển AI hoặc đưa vào sử dụng.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_OFFLINE_LOCAL.md --receipt-dir docs/reviews/B6/offline/checked --phase pre-dispatch
~~~
