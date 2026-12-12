# B6-C2 · Lịch bảo dưỡng và đại tu

13/12/2026 · Sau bce37ab · [J06](B6_JOURNAL.md) · [Phiếu kế hoạch](B6_PLAN.md) · [Lộ trình](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md)

Áp dụng chuẩn dự án Core 0daaeb87 bản 2026-11-01. Mẫu tự tạo trên máy Windows, 127.0.0.1, Docker, PostgreSQL 16.14 và Chrome sẵn có. Giữ quyền B5, không cài thêm, không sửa V1, nâng workspace, dùng dữ liệu thật, camera, phát hành hay triển khai.

## Quyết định và phạm vi

- J11 · Quản lý tại nơi phụ trách, có lý do và lịch sử. Một lịch cho mỗi tổ hợp đơn vị, xe, phân hệ và loại việc. Đơn vị lấy từ phiên. Chỉ xe ACTIVE. Chuẩn hóa phân hệ bằng NFKC, gộp khoảng trắng, bỏ trắng hai đầu và chuyển chữ hoa. Thử đồng thời hai yêu cầu khác khóa, chỉ một thành công. Đại tu là loại riêng, không đặt lại lịch khác.
- J12 · Lưu mốc hoàn tất, giờ hoặc tháng hoặc cả hai. Dùng nextService của J06. Mốc nào tới trước thì báo đến hạn kể cả đúng mốc. Ngày Việt Nam theo giờ máy chủ. Điều chỉnh chu kỳ giữ mốc gốc. Không gán chu kỳ mặc định cho nhóm xe. Chỉ quản lý ghi chỉ số mẫu. Thiếu, giảm hoặc thay đồng hồ làm phần giờ chờ xác nhận, không tự hết khi nhập cao hơn. Không che hạn tháng. Quản lý xác nhận giờ đã chạy trong kỳ và chỉ số hiện tại có lý do. Tính từ chỉ số đã xác nhận cộng số giờ còn lại, kể cả khi đã đến hạn. Thử thay lần hai và số thập phân.
- J13 · Giả định thử gắn một phiếu PLANNED đã phân công của cùng xe vào lịch. Một phiếu chỉ gắn một lần. Chặn gắn tiếp, chỉnh chu kỳ và chuyển loại phiếu đã gắn trong khi mở. Giữ gia hạn, ghi nhật ký và hoàn thành qua luồng hiện có. Khi kỹ thuật viên được giao đóng phiếu, cập nhật chính lịch đó trong cùng giao dịch, ngày thực tế của máy chủ. Phiếu đóng hiện không có chỉ số giờ nên chờ quản lý xác nhận giờ sau khi đóng nếu dùng kỳ giờ. Không tự lấy số đọc trước đó. Phiếu khác không ảnh hưởng. Không thay quyền điều chuyển, giữ lịch sử tại nơi lập và ngừng ghi lịch xe đã chuyển.
- J14 · Giao diện quản lý, phân quyền, thao tác đồng thời, tải lại sau khởi động lại và gửi lại trước 24 giờ 1 ms, đúng 24 giờ từ chối. Ghi lịch sử nguyên tử từng thay đổi, người, giờ, lý do, giá trị và phiên bản. Kiểm tra bằng Chrome 390 và 1200 px và đọc lại PostgreSQL. Thử gửi lại khi mất phản hồi. Không làm nháp ngoại tuyến B6-C3.

## Hợp đồng mẫu

Cài cycle.sql sau plan.sql, không yêu cầu bảng mới ở các lượt thử cũ. Trang /cycle/index.html dùng đăng nhập như /plan. GET /v2/cycle cho MANAGER trả {today,assets,repairs,items}. assets là [{id,code}] còn hoạt động. repairs là [{id,equipment,description}] có thể gắn. items gồm {id,equipment,system,kind,job,months,hours,completed,currentMeter,revision,repairId,due,history}. due gồm {date,meter,byDate,byHours,confirmHours,status} như nextService. history tăng dần [{revision,action,actor,atMs,reason,data}] với data là giá trị thay đổi. Không có giá trị dùng null. kind là SERVICE hoặc OVERHAUL. Ngày YYYY-MM-DD, tháng số nguyên 1..1200, giờ 0..1000000000 tối đa hai số lẻ, chu kỳ giờ phải dương. system và job dài 1..60, reason 1..500 sau bỏ trắng. completed không sau today.

POST /v2/cycle dùng Idempotency-Key theo người và nơi, trả 201 {id,revision}, gửi lại 200, 400 trường sai, 401 thiếu phiên, 403 sai quyền, 404 ngoài phạm vi, 409 xung đột. Chỉ nhận các trường liệt kê. Mọi lệnh có action và reason. Ngoài CREATE cần id và revision hiện hành.

- CREATE thêm equipment, system, kind, job, months, hours, completed, completedMeter, currentMeter. Loại việc là kind. job là nội dung mô tả, đổi mô tả không cho phép tạo lịch trùng.
- ADJUST thêm months, hours. Khi thêm kỳ giờ mà chưa có mốc thì chờ xác nhận.
- READ thêm currentMeter (cho phép null), changed (boolean). CONFIRM thêm currentMeter và elapsed (hai số bắt buộc). Chỉ dùng khi có kỳ giờ.
- LINK thêm repairId. COMPLETE do máy chủ tự ghi khi đóng phiếu, lý do là nội dung hoàn thành. Không nhận từ khách.

Giữ H1–H3 và T01–T06. V1 EA-05 chưa xong, chưa đối chiếu lịch. H1 gia hạn và H2 draft.2 không đổi. H3 chưa nhận. Chạy lại B6-C1, J01–J10, Python và H2. Nhóm bảo trì giữ phần cấu hình theo nhóm xe, kiểm chứng nhiều thiết bị và quy tắc nhập hàng loạt. Không đóng B6-C2 hay kết luận điều khiển AI.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_CYCLE_LOCAL.md --receipt-dir docs/reviews/B6/cycle/checked --phase pre-dispatch
~~~
