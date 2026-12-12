# B6-C1 · Báo hỏng, giao việc và theo dõi xe

13/12/2026 · [Roadmap](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [B1–B2](B1_B2_CONTRACT.md) · [Quyền B5](B5_IDENTITY.md) · [Danh mục](B5_CATALOG.md)

## Phạm vi và quyết định

Sau d6a5e00. Chỉ dữ liệu tự tạo tại 127.0.0.1 trên máy thử hiện tại. Docker, Chrome, Node và các gói sẵn có. Không cài thêm, không camera, tệp người dùng, máy thật bên ngoài, tài khoản thật, dịch vụ bên ngoài, nâng workspace hay triển khai. Áp dụng chuẩn dự án Core 0daaeb87 bản 2026-11-01. Đối chiếu bản ghi, sự kiện, tệp và quyền thay vì chỉ nhìn kết quả trên web. Không kết luận về điều khiển AI.

- Dùng phiên B5, dữ liệu khởi tạo từ Excel tự tạo, quản lý gán xe mẫu cho người vận hành đang hoạt động. Mở trang React /flow/index.html. Trên màn hình điện thoại mô phỏng, vận hành chọn xe được giao, nhập mô tả, tạo PNG mẫu, gửi. Máy chủ giữ khóa gửi lại theo người, nơi và thao tác trong 24 giờ. Giữ nguyên nội dung, ảnh và khóa khi kết quả chưa rõ trong cùng trang. Gửi lại từ bước chưa biết kết quả. Hiển thị rõ khi phải đối soát. Chưa lưu ngoại tuyến qua tải lại trang.
- Quản lý xem danh sách tại nơi mình, tiếp nhận bằng thao tác phân công. Kỹ thuật viên chỉ xem việc được giao, ghi nội dung xử lý và hoàn thành trong một giao dịch. Giữ REPORTED → ASSIGNED → CLOSED, không thêm trạng thái tiếp nhận. Không cho quản trị tài khoản thao tác nghiệp vụ. Đăng xuất hoặc hết phiên phải dọn dữ liệu trên màn hình.
- Dùng lại /v1/equipment, photos, repairs, assign, close, lịch sử và reports/summary của B3. Thêm GET /v2/workshop chỉ cho MANAGER và TECH trong môi trường có danh mục B5. Trả {items,assets,technicians}. Mỗi phiếu gồm id, equipment, code, description, assignee, state, version, work, photos (số ảnh). Quản lý thấy phiếu tại nơi mình và danh sách mã tài khoản kỹ thuật còn hiệu lực. TECH chỉ nhận phiếu được giao trên xe đang hoạt động tại nơi mình. Không cấp quyền đọc nội dung tệp. Danh sách xe và kỹ thuật để trống với TECH. Không đưa mật khẩu, khóa phiên hay đường dẫn ảnh vào dữ liệu nghiệp vụ.
- assets của quản lý gồm {id,code,open,status} cho xe đang hoạt động. Đếm tất cả phiếu chưa đóng theo nơi và xe. M03 còn phiếu trả OPEN, M04 hết phiếu trả CHECK_RELEASE, cần kiểm tra trước khi vận hành. Xe đã chuyển hoặc thanh lý loại khỏi tập hiện tại. Số phiếu mở và đóng toàn nơi vẫn tính lịch sử theo B3. Kiểm tra lại sau tải mới. Mẫu hữu hạn, chưa đo tải lớn.
- T01–T03 không đổi. T04 không thay định danh hay công thức, T05 thử lại, T05c chỉ hoàn thành sau phân công, T06 tách dữ liệu theo nơi. Nhật ký V1 giữ H2-V1-20261212-01 draft.2. Không thay H1–H3. B6-C2 giữ nghiệp vụ bảo dưỡng, B6-C3 giữ hàng đợi bền vững.

## Điều kiện nhận kết quả

| Ca | Thao tác và đối chứng |
|---|---|
| F01 | Chrome rộng 390 px và máy tính, đổi phiên vận hành → quản lý → kỹ thuật → quản lý. Chọn xe, gửi ảnh, giao việc, đóng, mở lịch sử và xem số. Không tràn ngang, dọn dữ liệu sau đăng xuất. |
| F02 | Làm mất phản hồi thật sau ghi ảnh và sau ghi phiếu. Gửi lại đúng khóa và nội dung, một ảnh gắn một phiếu. Cùng khóa khác nội dung bị chặn. Hai yêu cầu độc lập tạo hai mã. |
| F03 | Từ chối PNG hỏng, ảnh sai chủ và thử lại sau mất quyền. Không có phiếu dở dang hay sự kiện thành công ngoài dự kiến. |
| F04 | Sai nơi, thiếu phiên, sai vai trò, đóng trước giao và người không được giao đều bị từ chối. Hai phiên kỹ thuật cùng đóng với hai khóa chỉ một lần thành công, một sự kiện đóng. |
| F05 | Hai phiếu trên cùng xe. Đóng phiếu thứ nhất vẫn OPEN, cuối cùng CHECK_RELEASE. So lịch sử, số liệu, xe trùng mã nơi khác và xe rời nơi. |
| F06 | So PostgreSQL, vai trò và thứ tự sự kiện, phiên bản, số ảnh, SHA-256 trên đĩa và tác vụ kiểm tra ảnh. Chạy lại B3, B5, Python và H2. Báo riêng giới hạn thiết bị và khởi tạo. |

Nhóm sửa chữa chịu trách nhiệm cho đến khi đủ cả sáu ca và rà độc lập. Không dùng phản hồi của người dùng làm điều kiện đạt. Dừng mở rộng nếu chưa ổn định. Không tự xác nhận bản cài mới, phát hành hay B6-C2/C3.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_FLOW_LOCAL.md --receipt-dir docs/reviews/B6/checked --phase pre-dispatch
~~~
