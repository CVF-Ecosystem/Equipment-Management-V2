# B5-C1 · Giao tiếp cho bài thử cô lập

12/12/2026 · Thiết kế bổ sung [CS1–CS3](../../specs/B5_IDENTITY.md) và [phiên quản trị](SESSION_COMPATIBILITY.md). Chỉ dùng dữ liệu tạo trong lượt. Thời hạn phiên mẫu 8 giờ là giả định kiểm thử. Hạn 24 giờ vẫn tính riêng từ giao dịch đầu.

## Chế độ chạy

Bộ thử Python dùng Lab tại tests/b3/run.py. Trình chạy tạo hai địa điểm A và B trong cơ sở dữ liệu thử mới. Chạy b5.sql sau schema.sql và worker.sql. Máy chủ B5 bật bằng B3_SESSION_MODE=identity, khởi tạo tài khoản thử qua biến môi trường B5_SEED_PASSWORD ngẫu nhiên cho riêng lượt, không dùng ở chế độ synthetic. Chỉ chạy trên máy thử. Tệp SQL tạo nhân viên, tên đăng nhập mẫu trùng mã thành viên. Mật khẩu mỗi tài khoản do trình chạy cấp riêng qua B5_SEED_PASSWORD là chuỗi JSON dạng bản đồ mã thành viên sang mật khẩu ngẫu nhiên. Không in nội dung biến, không lưu bản rõ vào Git hay nhật ký. Khởi động lại không đặt lại mật khẩu hoặc tái cấp quyền. Xác minh dữ liệu trước và sau áp dụng SQL, chặn hạ phiên bản khi có quản trị. Chế độ synthetic phải từ chối dữ liệu identity. Không dùng token giả A-O trong identity.

Dữ liệu A-O, A-T, A-M như B3. Thêm A-O2 và A-T2 cùng vai trò với người thứ nhất, A-D quản trị. A-N là nhân viên vận hành chưa cấp tài khoản. Lặp lại tại B. Mã nhân viên bằng mã thành viên thêm tiền tố E-, ví dụ E-A-N. Xe X giao chính thức cho A-O và B-O trong đơn vị tương ứng. A-O2 chưa có xe. Tạo tài khoản cho E-A-N thì mã thành viên là A-N. Không cho nhập vai trò khi cấp. Mỗi nơi có sáu tài khoản ban đầu, gồm năm tài khoản nghiệp vụ và một quản trị.

## API dùng chung

JSON cùng nguồn, Authorization Bearer với mã phiên ngẫu nhiên chỉ lưu trong bộ nhớ trang. Từ chối 401 khi hết phiên, 403 khi sai vai trò, 404 khi không thấy đích trong phạm vi, 409 khi xung đột, 400 nếu dữ liệu không hợp lệ. Lỗi có code, message, requestId. Trả X-Request-Id. Không ghi bí mật, nội dung phiếu hoặc thông tin xác thực vào log. Dùng lại 7 thao tác /v1 theo B2 và giữ nguyên /v1/session cho ba vai trò. Không dùng mã thành viên để suy ra vai trò.

| Đường dẫn | Dữ liệu vào | Trả thành công |
|---|---|---|
| POST /v2/login | site, username, password | 200 token, expiresAt (ms UTC) |
| GET /v2/session | Phiên của mình | 200 site, member, role |
| POST /v2/logout | {} | 200 ok=true, chỉ phiên này |
| POST /v2/logout-all | {} | 200 ok=true, mọi phiên của mình |
| GET /v2/accounts | Chỉ quản trị | 200 items gồm employee, member, username (null nếu chưa cấp), role, active, employeeActive |
| POST /v2/accounts | employee, username, password | 201 member |
| POST /v2/accounts/:id/rename | username | 200 ok=true |
| POST /v2/accounts/:id/lock | {} | 200 ok=true, thu hồi mọi phiên đích |
| GET /v2/grants | Chỉ quản lý | 200 items gồm id, member, equipment, startMs, endMs, reason, revokedMs (null nếu chưa thu hồi) |
| POST /v2/grants | member, equipment, startMs, endMs, reason | 201 id |
| POST /v2/grants/:id/revoke | {} | 200 ok=true |

Các thao tác quản trị chỉ tác động tới người khác là nhân viên nghiệp vụ cùng nơi. Giao xe tạm chỉ cho vận hành hoạt động cùng nơi và xe hoạt động, không tạo quyền sửa chữa. Kết thúc quyền tạm vẫn xét quyền chính thức. Khóa thành viên không được thay thế quyền của quản trị. Chỉ lập trình khi có kết quả cho phép thực hiện. Ghi giới hạn riêng nếu một phần chưa thử.
