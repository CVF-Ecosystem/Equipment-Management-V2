# B6-C2 · Mẫu chu kỳ theo nhóm xe và nhập lịch theo lô

13/12/2026 · Sau b1e73bd · [Quy tắc lịch](B6_CYCLE.md) · [Danh mục và quyền](B5_CATALOG.md) · [Lộ trình](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md)

Áp dụng chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chỉ trên máy Windows với Docker, PostgreSQL, Chrome sẵn có, dữ liệu tự tạo và 127.0.0.1. Không cài thêm, không camera, dữ liệu thật, sửa V1, nâng workspace hay triển khai. Thử hai phiên đăng nhập độc lập trên cùng máy, không tuyên bố đã kiểm tra hai máy vật lý.

## Quy tắc và ca thử

Chủ dự án đã chốt ngày 13/12/2026. Thay đổi mẫu chỉ áp dụng cho lịch tạo sau, lịch cũ chỉ đổi khi quản lý điều chỉnh riêng và ghi lý do. Lô có bất kỳ dòng lỗi nào thì không ghi lịch nào. Báo lỗi theo dòng, sửa hoặc bỏ rồi xem trước lại.

- J15 · Quản lý cấu hình mẫu tại nơi phụ trách. Chọn nhóm có sẵn từ catalog_group, phân hệ chuẩn hóa như J11 và loại SERVICE hoặc OVERHAUL. Một mẫu cho mỗi khóa tại một nơi. Mô tả không tham gia khóa. Đổi chu kỳ cần lý do và phiên bản khớp. Lưu người, thời điểm máy chủ, các giá trị và phiên bản. Không tự tạo mẫu mặc định.
- J16 · Dùng bảng nhập nhiều dòng tự tạo, giữ số 0 đầu mã xe. Giả định thử từ 1 đến 50 dòng cho một mẫu, mỗi dòng một xe. Xem trước chỉ ghi thông tin đối chiếu, không sinh lịch. Phát hiện sai ngày, sai chỉ số, sai nhóm, không hoạt động, trùng trong lô và với lịch đã có, kể cả lịch đang gắn phiếu. Không tiết lộ xe nơi khác. Xem trước phải cho biết nhóm, phân hệ, loại, chu kỳ, mô tả, ngày hoàn thành và mốc kế tiếp theo J06/J12. Không dùng Excel thật hay đọc tệp bên ngoài.
- J17 · Ràng buộc bản xem trước với đơn vị, quản lý, phiên, nội dung và phiên bản mẫu. Khóa và đọc lại khi xác nhận, kể cả quyền hiện tại, xe và lịch hiện hành. Không dùng kết quả cũ khi mẫu đã thay đổi. Xác nhận lần đầu bắt buộc cùng phiên đã xem trước. Sau khi đã ghi thành công, cùng quản lý còn quyền tại cùng đơn vị được nhận lại kết quả khi gửi đúng nội dung và khóa trong 24 giờ kể từ lần ghi đầu, kể cả sau khi đăng nhập lại. Không ghi thêm lần nữa. Hết hạn không ghi lại và không xóa lịch. Mỗi lịch mới có sự kiện CREATE ghi lý do, người, giờ và tham chiếu mẫu, phiên bản, số dòng.
- J18 · Hai phiên cùng nơi cùng xem trước, tranh chấp khi xác nhận, đổi mẫu xen giữa, lịch tạo tay xen giữa. Xác minh cơ sở dữ liệu sau khởi động lại. Chrome 390 và 1200 px thử lỗi, sửa, xem trước, xác nhận, mất phản hồi, gửi lại, đăng xuất. Đối chiếu lịch thực tế qua /v2/cycle. Không thay quyền ghi của kỹ thuật viên.

## Hợp đồng thử

Cài batch.sql sau cycle.sql, không yêu cầu bảng mới trong các lượt cũ. Trang /batch/index.html cho MANAGER. GET /v2/batch trả {today,groups,templates}. groups gồm {code,name}. templates gồm {id,group,system,kind,job,months,hours,revision,history}. history tăng dần gồm {revision,actor,atMs,reason,job,months,hours}. Kiểu, giới hạn và trường null theo J11. Mã xe đối chiếu equipment.code sau trim và viết hoa, lưu bằng equipment.id. Không tự chọn xe khác khi mã thay đổi.

POST /v2/batch dùng các lệnh sau. Chỉ nhận đúng trường. SAVE và CONFIRM cần Idempotency-Key. Thiếu phiên 401, sai quyền 403, ngoài phạm vi 404, sai cấu trúc 400, tranh chấp 409. Trả {code} khi lỗi. Không ghi phiên hay khóa đăng nhập vào lịch sử. Dùng thời gian máy chủ.

- SAVE gồm action, group, system, kind, job, months, hours, revision, reason. revision 0 để tạo, số hiện tại để sửa cùng khóa. Trả 201 {id,revision}, gửi lại 200.
- PREVIEW gồm action, templateId, revision, reason, rows. Mỗi dòng {code,completed,completedMeter,currentMeter}. Trả 200 {previewId,rows}, dòng kết quả {line,code,error,due} đánh số từ 1. error null khi đạt, nếu lỗi dùng INVALID, DUPLICATE, UNAVAILABLE, WRONG_GROUP, EXISTS hoặc OPEN_REPAIR. due theo J12 hoặc null khi lỗi. previewId null khi lô có lỗi.
- CONFIRM gửi như PREVIEW với action mới và thêm previewId. Mỗi bản xem trước dùng một lần, hết hạn sau 24 giờ. Trả 201 {ids} theo thứ tự dòng, gửi lại 200. Không cho dùng lại khóa khác để ghi trùng. Dùng một giao dịch. Nếu phát hiện xung đột, yêu cầu xem trước lại.

Giữ H1–H3 và T01–T06. Chưa đối chiếu lịch V1 EA-05. Chạy lại Python, H2 draft.2, J05–J14. B6-C2 còn mở về kiểm chứng thiết bị thật. Tách nháp mất mạng B6-C3. Không kết luận điều khiển AI hay phát hành.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_BATCH_LOCAL.md --receipt-dir docs/reviews/B6/batch/checked --phase pre-dispatch
~~~
