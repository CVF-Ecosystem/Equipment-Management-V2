# B7-C1 · Giao tiếp Checklist và quyền theo xe

13/12/2026 · Đề xuất 0.1 tại 71b5d82 · [Dữ liệu và giao dịch](B7_CHECKLIST_DATA.md) · [Quyền B5](B5_IDENTITY.md) · [Mẫu yêu cầu và phản hồi](B7_CHECKLIST_API.json)

Chỉ dùng để thiết kế và lập bài thử sau B6. Các đường dẫn, mã phản hồi, quyền xem lượt của chính mình và cách đặt tên trường dưới đây là đề xuất. Chưa mở dịch vụ Checklist, cấp quyền mới, kết nối Google hoặc thử với tài khoản thật. Không thay đổi quyền sửa chữa hay các ca T05c.

## Cách đọc mẫu

Mỗi dòng matrix dùng phương thức method và đường dẫn path nối sau base. Các mã xe, mẫu, vấn đề và kỳ trong đường dẫn đại diện cho tài nguyên ở đơn vị A. Dùng mã nội bộ ổn định, không tìm theo tên hiển thị. Khi có path trong examples, thay đường dẫn mẫu bằng giá trị đó. Trường k trỏ đến [ca nghiệp vụ](B7_CHECKLIST_CASES.json) hoặc [K06b](B7_K06B.json). id, k, op và actor là thông tin bài thử, không phải trường gửi vào ứng dụng. body là nội dung JSON, key là giá trị tiêu đề Idempotency-Key của thao tác ghi. status là mã HTTP dự kiến, result chỉ liệt kê các trường cần đối chiếu. Không gửi mật khẩu hoặc mã phiên trong bộ mẫu.

Giờ máy dùng chuỗi có ba số thập phân. at là thời điểm phát sinh có múi giờ. Máy chủ ghi riêng thời điểm nhận. Tên formId, formVersion, sourceRevision, expectedRevision lần lượt chỉ mã mẫu, phiên bản mẫu, phiên bản lịch nguồn và phiên bản đối tượng dự kiến. Mẫu nội bộ dùng key làm định danh lần gửi ổn định, máy chủ tạo mã lượt và liên kết chỉ số nếu có. Không cho người dùng chỉ định vai trò, người ghi thay, đơn vị, cờ hợp lệ hay thời điểm duyệt. Với submit, máy chủ tự xác định nguồn. Chỉ quản lý chọn sourceId khi đổi lịch nguồn qua source. Từ chối trường lạ và thiếu khóa ghi bằng 400 trước khi thay dữ liệu.

## Bảng quyền dự kiến

Mỗi ô dưới đây quy định kết quả với dữ liệu hợp lệ và chưa phát lại. Số 200 và 201 là thành công. Các cột theo đúng thứ tự actors trong JSON. Tất cả tài khoản đang hoạt động trừ cột cuối. Người giao tạm là người nhận xe tạm trong khoảng hiệu lực. Người không được giao vẫn có vai trò vận hành nhưng không còn căn cứ truy cập xe. Cột khác nơi là quản lý B yêu cầu tài nguyên chỉ thuộc A. Nếu hai nơi có cùng mã nội bộ cục bộ, chỉ tra trong đơn vị của phiên, không trả dữ liệu nơi còn lại.

| Thao tác | Giao chính | Giao tạm | Không giao | Quản lý A | Kỹ thuật | Quản trị | Khác nơi | Hết phiên |
|---|---|---|---|---|---|---|---|---|
| form | 200 | 200 | 404 | 200 | 403 | 403 | 404 | 401 |
| submit | 201 | 201 | 404 | 403 | 403 | 403 | 403 | 401 |
| view | 200 | 200 | 404 | 200 | 403 | 403 | 404 | 401 |
| publish | 403 | 403 | 403 | 201 | 403 | 403 | 404 | 401 |
| source | 403 | 403 | 403 | 201 | 403 | 403 | 404 | 401 |
| issues | 403 | 403 | 403 | 200 | 403 | 403 | 404 | 401 |
| resolve | 403 | 403 | 403 | 201 | 403 | 403 | 404 | 401 |
| meter | 403 | 403 | 403 | 201 | 403 | 403 | 404 | 401 |
| periods | 403 | 403 | 403 | 200 | 403 | 403 | 404 | 401 |
| lock | 403 | 403 | 403 | 200 | 403 | 403 | 404 | 401 |
| decide | 403 | 403 | 403 | 201 | 403 | 403 | 404 | 401 |

1. Kiểm lại phiên và thành viên cho từng lần đọc, ghi, tải tiếp hoặc phát lại. Phiên mất hiệu lực trả 401. Sai vai trò trả 403 trước khi tìm đối tượng. Không có đối tượng trong phạm vi trả 404 chung, không kèm nội dung, tên, phiên bản hay gợi ý nơi lưu.
2. Với view, mỗi ví dụ vận hành giả định chính người đó tạo lượt và vẫn được giao xe. Biết mã lượt của người khác vẫn trả 404. Quản lý chỉ xem lịch sử nơi lập theo quyền. Xe đã chuyển không được ghi mới tại nơi cũ. Kỹ thuật viên nhận phiếu sửa chữa không có quyền ghi Checklist từ phân công đó.
3. Áp dụng B5 theo thời gian máy chủ. Thử giao tạm từ 08:00 đến trước 10:00 ngày 02/01/2027 giờ Việt Nam. Khi chỉ có quyền tạm, form lần lượt trả 404, 200, 200 và 404 tại 07:59:59.999, 08:00, 09:59:59.999 và 10:00. Thu hồi lúc 09:00 thì hết quyền từ 09:00. Nếu còn giao chính hợp lệ vẫn được truy cập. Không dùng at do người gửi khai để phục hồi quyền.
4. Khi ghi, kiểm lại quyền trong giao dịch trước khi đọc kết quả đã lưu hoặc thay đổi dữ liệu. Khi thiếu quyền, không tạo lượt, ảnh, sự kiện nghiệp vụ, kết quả thành công hoặc thay đổi kỳ. Tách biệt nhật ký từ chối. Không coi ẩn nút trên web là kiểm tra quyền.

## Các chuỗi cần đối chiếu

Mỗi nhánh bắt đầu từ dữ liệu mẫu riêng trừ khi có thứ tự rõ ràng dưới đây. Giao diện chỉ thông báo đã ghi sau khi máy chủ lưu trọn giao dịch.

- **K01, K02, K08.** issues trả các mã ứng viên. SELECT chỉ nhận một mã trong nhóm, EXCLUDE_ALL không kèm mã chọn. Hai nhánh độc lập cho 11 hoặc 13 giờ. Chặn thiếu lý do, sai ứng viên và xác nhận đồng hồ với số âm. meter ghi riêng giờ đã chạy và chỉ số hiện tại. periods cảnh báo khi vượt 25.000 giờ. Giữ nguyên hạn tháng.
- **K03, K04.** switch trước race. Hai quản lý cùng đọc bản 4, chỉ một bản 5 được tạo. Khi nguồn đã đổi đúng 08:00, staleSource yêu cầu nạp lại, không tự gửi sang nguồn mới. Thời điểm mất kết nối không đổi khoảng nguồn. noReason dùng dữ liệu ban đầu.
- **K05, K07.** load → accept → retry → changed → lostAccess. Sau khi nhận S1, gửi lại cùng khóa và nội dung trả S1, không tạo thêm lượt. Đổi nội dung cùng khóa giữ riêng để đối soát, trả 409 và không sửa S1. lostAccess là chính người gửi sau khi bị thu hồi, không trả S1. Trên nhánh lỗi riêng, ngắt sau câu đầu của lượt có hai câu, vị trí đọc vẫn 40, thử lại thành 41 đúng một lần theo K05. Vị trí nguồn là nội bộ, không do trình duyệt gửi. Không thêm đường nhập ngoài trong đợt này.
- **K06.** Chỉ quản lý tại đơn vị chốt thủ công. lock và blocked là hai nhánh riêng. Chờ xử lý bất thường ảnh hưởng kỳ, thiếu kết quả hoặc sai phiên bản đều trả 409. Không tự chốt lại khi phát lại khóa. Ghi người, thời điểm và lịch sử trong cùng lần lưu.
- **K06b.** mixed → stale → approve → repeat. Ở bước mixed hiển thị riêng 10 và 17 giờ, cảnh báo cần đối soát, không hiển thị tổng null thành 0 hoặc 27. P1 đã bị thay thế. So cả phiên bản đề nghị và các mốc, kỳ liên quan lưu phía máy chủ. Khi xem P2, quản lý thấy đề nghị thay 10 bằng 8 giờ và phiên bản pendingRevision. Dùng đúng phiên bản này làm expectedRevision khi duyệt hoặc bác. P2 hợp lệ đưa tổng về 25. Đối với repeat kiểm quyền và khóa đã thành công trước khi xét phiên bản cũ. Nhánh reject từ mixed giữ hai kỳ riêng và cảnh báo, không còn đề nghị chờ. Không gửi quyết định bác sau khi đã duyệt.
- **K09.** Mẫu F phiên bản 1, Q1 bắt buộc, Q2 tùy chọn. read lấy S1 sau accept. Thiếu Q1, null hoặc toàn khoảng trắng đều ghi bất thường. Chuỗi “0” có giá trị. Sai mã câu hoặc phiên bản chưa biết không ghi. Sau publish, không tự chuyển lượt cũ sang bản 2. Nếu màn hình gửi phiên bản đã hết hiệu lực khi ghi mới thì trả 409 và yêu cầu mở lại mẫu.

Khi mất phản hồi, chỉ phát lại đúng yêu cầu cũ và khóa cũ, kiểm quyền trước. Nếu nhận 409 do đã thay đổi, tải lại và yêu cầu xem xét, không tự ghi đè hoặc đổi khóa để gửi tiếp. Không dùng giới hạn 24 giờ của phiếu sửa chữa làm hạn khóa nguồn Checklist.

## Giới hạn nghiệm thu

Trước khi nhận chức năng phải thử qua giao diện và yêu cầu trực tiếp, đối chiếu thay đổi trong PostgreSQL, kiểm tra gửi đồng thời, mất phản hồi và lỗi giữa giao dịch. Chạy lại B5, T01–T06 và các nhánh T05c. Đếm ô và so ví dụ trong tài liệu chỉ chứng minh tính nhất quán của đặc tả.
