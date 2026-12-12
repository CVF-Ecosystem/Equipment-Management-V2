# B5-C2 · Vòng đời xe và phục hồi mẫu

12/12/2026 · Kế thừa [C06–C10](../specs/B5_CATALOG.md), [nhập theo nơi](B5_IMPORT_SCOPE.md) và ba quyết định của chủ dự án. Chuẩn phát triển dự án Core 0daaeb87 bản 2026-11-01. R2. Chỉ môi trường thử mới ở 127.0.0.1, Docker và các gói sẵn có, Excel và PNG tự tạo. Không ghi vào dữ liệu đã có, không cài đặt, không camera, không V1, không triển khai hay nâng workspace.

## Mô hình thử

- Bắt đầu từ dữ liệu C01–C05. Một xe có mã bền vững, nhiều liên kết theo nơi và khoảng hiệu lực không chồng. Một liên kết đang ở nơi hiện tại. Chuyển xe không sao chép phiếu hoặc lịch sử sang nơi khác. Giữ mã hiển thị tại nơi cũ, nhóm tại đích phải tồn tại. Khi quay lại, dùng lại liên kết cũ và mã đã giữ. Không khôi phục người cũ, quyền tạm hoặc lịch tương lai cũ. Giữ lịch sử có thể đối soát bằng sự kiện và thời điểm UTC.
- C06 · Quản lý đổi người vận hành cùng nơi, tài khoản và nhân viên hoạt động. Áp dụng ngay tại thời điểm máy chủ, kết thúc quyền chính thức cũ và thay lịch tương lai, giữ giao tạm hợp lệ. Thử trước, đúng và sau 1 ms. Ghi lý do, người, nơi, phiên bản, thời gian. Kiểm tra quyền lại khi ghi, kể cả gửi lại trong 24 giờ.
- C07–C08 · Quản lý nơi gửi đề nghị chuyển, nơi nhận xác nhận hoặc từ chối, nơi gửi được hủy. Thanh lý do quản lý tại chỗ đề nghị và xác nhận hoặc hủy. Mỗi xe chỉ một đề nghị chờ. Chặn hoàn tất nếu có phiếu mở, trùng mã đích, sai nơi hoặc sai phiên bản. Xử lý tạo phiếu và xác nhận cạnh tranh trong giao dịch có khóa trên xe. Xe đã rời nơi không còn trong danh sách hoạt động, giữ lịch sử tại nơi lập cho quản lý theo quyền. Chặn thay đổi sau thanh lý. Thử hủy, từ chối, yêu cầu lặp, chuyển và quay lại.
- C09 · Giữ nguyên mã QR khi chuyển. Đọc lại chính ảnh PNG mẫu bằng Chrome, chỉ nơi hiện tại có quyền mở. Khi thanh lý chỉ quản lý nơi cuối được tra lịch sử, từ chối báo hỏng. Giữ bộ thử QR trước đó. Không tiết lộ phiếu, ảnh hoặc tên người ngoài nơi.
- C10 · Dừng ghi, sao lưu PostgreSQL và PNG mẫu, phục hồi vào dự án Docker thử khác, đối chiếu bảng và SHA-256 ảnh, vô hiệu phiên từ bản sao trước khi mở dịch vụ, thử lại quyền, QR và lịch sử. Không phục hồi đè. Chạy lại B3, B5, H2 Python. Đối chiếu T04–T06 gồm quyền trước trả kết quả cũ, giữ T01–T03 và định dạng H1–H3. Không tuyên bố vận hành thật.

## Giao tiếp cho thử tại máy

Chỉ MANAGER. GET /v2/life trả {assets,requests}. assets gồm {id,code,lifecycle,version,member} với member là mã tài khoản hoặc null. requests gồm {id,kind,source,target,equipment,code,status}, tối thiểu đơn đang chờ. POST /v2/life/assign nhận {equipment,member,version,reason}. POST /v2/life/propose nhận {equipment,version,kind,target,reason}, kind TRANSFER hoặc RETIRE, target là mã nơi hoặc null. POST /v2/life/decide nhận {id,action,reason} và thêm code cho ACCEPT khi chuyển. action ACCEPT, CANCEL, REJECT. Thành công 200, đề nghị trả {id}, xác nhận chuyển trả {equipment} là mã nội bộ đích. Tranh chấp 409, thiếu phiên 401, sai vai trò 403, ngoài nơi 404. Dùng lại /v2/qr và /v2/lookup. Mọi tên, mốc giờ và mã mẫu chỉ phục vụ kiểm tra.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B5_LIFE_LOCAL.md --receipt-dir docs/reviews/B5/life/checked --phase pre-dispatch
~~~
