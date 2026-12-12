# B7-C1 · Dữ liệu Checklist và cách ghi trọn lượt

13/12/2026 · Dự thảo 0.1 · Nhóm tích hợp · [Thiết kế](B7_CHECKLIST_DESIGN.md) · [Mẫu K01–K09](B7_CHECKLIST_CASES.json) · [Lưu ý khi rà thiết kế](../reviews/B7/DESIGN_REVIEW.md)

Bản này đặc tả cho lần thử nội bộ sau B6. Chưa tạo bảng, đổi quyền, kết nối nguồn thật hoặc giao xây dựng. Giữ [B1](B1_B2_CONTRACT.md), [ánh xạ xe](B2_SOURCE_MAPPING.md) và cả hai nhánh T05c. Các tên trường nội bộ, cách khóa và cách giữ vị trí đọc dưới đây là đề xuất kỹ thuật.

## 1. Bốn bảng nhập từ H2

[H2-V1-20261212-01](../reviews/B2/H2-V1-20261212-01-draft.2.zip) 0.1.0-draft.2, dictionary.json. Mỗi dòng liệt kê đủ trường theo thứ tự nguồn. Dấu ? cho phép null, không đồng nghĩa được bỏ trường. Cặp source và source_key duy nhất riêng trong reading và riêng trong submission của bộ nguồn đã ánh xạ.

| Bảng | Trường và kiểu | Khóa chính |
|---|---|---|
| reading | reading_id id, asset_id id, at instant, value hours, previous hours?, valid bool, source text, source_key id | reading_id |
| question | form_id id, form_version rev, question_id id, required bool | form_id, form_version, question_id |
| submission | submission_id id, asset_id id, site_id id, at instant, form_id id, form_version rev, source text, source_key id | submission_id |
| answer | submission_id id, question_id id, value text? | submission_id, question_id |

- id theo mẫu ASCII `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`, phân biệt hoa thường, giữ số 0 đầu. rev nguyên dương từ 1. bool chỉ nhận true hoặc false. text là Unicode NFC có nội dung, không khoảng trắng hai đầu. Với H2, câu để trống biểu diễn bằng null. Chuỗi toàn khoảng trắng sai định dạng H2. Với màn hình nội bộ K09, nhận biết chuỗi toàn khoảng trắng là bỏ trống trước khi chuẩn hóa. Không biến chuỗi “0” thành trống.
- instant H2 theo giây với +07:00. Giữ chuỗi gốc, đổi sang mili giây UTC. Lượt nội bộ có thể chính xác đến mili giây. Tính ngày theo Asia/Ho_Chi_Minh. hours là chuỗi số không âm, đúng ba số lẻ, dấu chấm, không số 0 thừa bên trái. Lưu số nguyên phần nghìn giờ, từ chối tràn hoặc sai độ chính xác, không làm tròn. previous thiếu giá trị không được suy ra là 0.
- reading.source của H2 ghi INTERNAL hoặc CHECKLIST. X và Y chỉ là mã nguồn mẫu V2, cần ánh xạ trước khi nhập. reading không có site_id. Tra lịch sử đơn vị tại at theo asset_id, chỉ nhận đúng một ánh xạ. Với submission, đối chiếu thêm site_id. Không lấy đơn vị hiện tại thay cho đơn vị lịch sử. Không tự nối reading với submission theo giờ hoặc tên xe. Chỉ nối nếu có liên kết tường minh, cùng xe, đơn vị và nguồn. Hai loại bản ghi H2 độc lập được nhập riêng.
- Xác định câu hỏi qua phiên bản mẫu của lượt nộp. Từ chối câu lạ, câu trùng và mẫu chưa biết. Lưu phân biệt câu không có dòng, câu có null và câu có giá trị. Câu bắt buộc bỏ trống là bất thường cần rà, không tự gán đáp án. Giữ phiên bản cũ khi đổi mẫu.

## 2. Đề xuất các bản ghi V2

Mỗi bản ghi có phạm vi đơn vị site_id và định danh nội bộ ổn định. Tham chiếu giữa các bảng kiểm cả đơn vị. Các trường thời gian hậu tố _ms dùng số nguyên 64 bit UTC. Mã, lý do và khóa nguồn dùng chuỗi. Phiên bản là số nguyên dương tăng một lần khi thay đổi. Mặc định bắt buộc trừ trường có dấu ? hoặc điều kiện riêng. Người thao tác và thời điểm nhận do máy chủ ghi.

| Bản ghi | Nội dung tối thiểu | Điều kiện |
|---|---|---|
| source_window | asset_id, source_id, from_ms, until_ms?, revision, actor_id, reason, recorded_ms | Khoảng gồm đầu, không gồm cuối, cuối rỗng là vô hạn. Kiểm tra lịch nguồn theo xe ổn định cả khi chuyển nơi. Không chồng khoảng đang hiệu lực. Mỗi thay đổi giữ bản trước. |
| form_version và question | form_id, form_version, effective_ms, publisher_id, danh sách question_id, label, required, ordinal | Phiên bản đã công bố bất biến. label và ordinal do mẫu V2 cung cấp, H2 không cung cấp. Phải có ánh xạ mẫu được duyệt, không tự bịa nội dung câu. |
| origin | namespace, kind, source, source_key, original_id, raw, digest, received_ms, source_revision | Khóa duy nhất theo namespace, kind, source, source_key. namespace xác định bộ nguồn đã cấu hình, không đổi theo lần gửi hoặc tệp. kind tách reading và submission. Mã gốc không được trỏ đến hai bản khác nhau trong cùng bộ và loại. |
| submission và answer | origin_id, asset_id, at_ms, form_id, form_version, operator_id?, các cặp question_id và value? | Nội bộ bắt buộc operator_id từ phiên. Nhập lịch sử không gán người nhập làm người trả lời. Duy nhất một dòng mỗi câu của lượt. |
| reading | origin_id, asset_id, at_ms, value_milli, previous_milli?, valid, submission_id? | Bản gốc bất biến. Không đặt duy nhất theo xe và thời gian. Cùng thời điểm khác số giữ mọi bản hợp lệ. |
| issue và decision | issue_id, asset_id, category, candidate_ids, revision, status, decision_id, action, selected_id?, actor_id, reason, decided_ms | Các trường từ decision_id thuộc quyết định riêng chỉ sinh khi xử lý. Chọn một ứng viên thuộc nhóm hoặc loại hết có lý do. Xác nhận thay đồng hồ cần thêm elapsed_milli và current_milli. Giữ mọi quyết định. |
| period_version | asset_id, period_id, revision, start_reading_id?, end_reading_id, hours_milli?, reason_code?, lock_state, calculation_id, previous_revision?, closed_by?, closed_ms? | Trạng thái OPEN hoặc CLOSED là trạng thái chốt số giờ, độc lập với đóng phiếu sửa chữa. Thiếu đầu, giảm chỉ số hoặc xung đột thì không ghi số giờ tính từ mốc đó, có lý do. Giữ kỳ đã chốt khi chờ duyệt. |
| proposal | proposal_id, asset_id, base_revisions, candidate_ids, proposed_periods, revision, status, created_ms | Lưu tập phiên bản và mốc làm căn cứ, kể cả kỳ liền kề. Trạng thái PENDING chuyển thành APPROVED, REJECTED hoặc SUPERSEDED. Mỗi lần duyệt hoặc bác gắn quyết định có lý do. |
| receipt, cursor và event | receipt lưu actor_id, operation, request_key, digest, result_id. cursor lưu namespace, stream_id, position, revision. event lưu entity_id, action, actor_id, recorded_ms, before_revision?, after_revision, reason | Khóa gửi nội bộ theo đơn vị, người, thao tác và request_key. Mỗi luồng nhập một vị trí đã ghi trọn vẹn. Ghi sự kiện cùng giao dịch. Không đưa bí mật hay toàn văn câu trả lời vào nhật ký. |

## 3. Ranh giới giao dịch

1. **Đổi nguồn và mẫu, K03–K04.** Quản lý tại nơi phụ trách gửi phiên bản mong đợi và lý do. Khóa xe trước khi sửa nguồn, đóng khoảng cũ và mở khoảng mới cùng lần ghi. Kiểm tra chồng lấn tại cơ sở dữ liệu. Công bố mẫu khóa theo đơn vị và mã mẫu. Phiên thứ hai dùng bản cũ phải tải lại. Không đổi nguồn khi mất kết nối.
2. **Tiếp nhận, K05, K07, K09.** Xác thực và kiểm quyền trước khi tra kết quả cũ. Người vận hành chỉ ghi nội bộ cho xe được giao. Quản lý không ghi thay. Khi nhập nguồn, khóa vị trí luồng trước, sau đó khóa xe, kiểm tra lại quyền, khoảng nguồn theo thời điểm phát sinh và phiên bản mẫu. Từ chối ghi nội bộ nếu xe vừa đổi người. Nhập lịch sử sai nguồn hoặc thiếu ánh xạ giữ ở vùng chờ riêng, không vào tổng và chưa tiến vị trí.
3. **Chống ghi lặp.** So khóa và nội dung nghiệp vụ chuẩn hóa, gồm original_id, xe, đơn vị, thời điểm, phiên bản mẫu, giá trị, valid, previous, mã liên kết nguồn nếu có và các câu sắp theo mã. Phân biệt thiếu, null và “0”. Loại thời điểm nhận khỏi phép so. Cùng khóa cùng nội dung và còn quyền thì trả kết quả đã ghi. Khác nội dung giữ riêng để đối soát, không thay bản cũ. Bản đã ghi không tạo thêm sự kiện nghiệp vụ khi phát lại. Khóa nguồn không áp dụng hạn 24 giờ của nháp sửa chữa.
4. **Ghi trọn lượt.** Lưu nguồn gốc, lượt, câu trả lời, chỉ số kèm theo nếu có, bất thường, tác động lên kỳ, lịch sử, kết quả và vị trí nguồn trong một giao dịch. Lỗi bất kỳ bước nào thì hoàn tác toàn bộ. Chỉ xác nhận sau khi ghi xong. Lỗi kỹ thuật giữ vị trí cũ. Vùng chờ lưu riêng một lần theo khóa và nội dung, chặn vượt dòng chưa giải quyết. Không tự bỏ qua. Gửi lại dòng đã nhận ở vị trí kế tiếp chỉ xác nhận vị trí liên tục sau kiểm tra trùng và quyền.
5. **Đối soát, K01–K02, K08.** Khóa cùng xe, kiểm phiên bản vấn đề và toàn bộ ứng viên. Áp dụng mốc từ 06 giờ và ngưỡng lớn hơn 25.000 giờ theo thiết kế. Khi cần xác nhận thay đồng hồ không tự lấy hiệu âm. Chỉ quản lý đúng đơn vị được chọn hoặc loại với lý do. Lưu quyết định, phiên bản tính, sự kiện và kết quả cùng nhau.
6. **Tính lại và duyệt, K06.** Khóa xe và các kỳ theo thứ tự thời gian. Tính lại kỳ mở, giữ lịch sử. Kỳ chốt chỉ lập đề nghị có mốc và phiên bản cũ, mới. Nếu căn cứ thay đổi, thay thế đề nghị cũ trong cùng giao dịch. Duyệt phải so lại cả tập căn cứ, quyền và trạng thái. Duyệt bản cũ bị từ chối trước khi ghi. Duyệt hợp lệ thay đúng một lần và giữ bản chốt cũ trong lịch sử. Từ chối giữ số đã chốt. Không tự đổi trạng thái chốt.
7. **Chốt ban đầu theo quyết định ngày 13/12.** Chỉ quản lý tại đơn vị được chốt thủ công. Khóa xe và kỳ, kiểm lại phiên bản cùng tất cả bất thường ảnh hưởng tới kỳ. Nếu còn bất thường, thiếu kết quả, sai đơn vị, sai vai trò hoặc phiên bản đã đổi thì từ chối, giữ OPEN. Khi đủ điều kiện chuyển OPEN sang CLOSED và ghi closed_by, closed_ms từ phiên và đồng hồ máy chủ cùng sự kiện trong một giao dịch. Lỗi khi lưu lịch sử phải hoàn tác chốt. Gửi lại cùng khóa không chốt thêm. Không tự chốt khi hết ngày.

## 4. K06b · Hai lượt đến muộn trước khi duyệt

[Mẫu chi tiết](B7_K06B.json) dùng năm lượt độc lập, thứ tự nhận theo receivedOrder. Kỳ 01–02 đã chốt, kỳ 02–03 còn mở. Cột tổng xác nhận là verifiedTotal, null nghĩa là chưa thể cộng an toàn. Chủ dự án đã chốt ngày 13/12. Hiện riêng từng kỳ, ẩn tổng bị ảnh hưởng và báo cần đối soát cho đến khi hai mốc khớp. Không thay tổng ẩn bằng 0. Tổng không liên quan vẫn hiển thị.

| Bước | Kỳ chốt | Kỳ mở tự tính lại | Đề nghị | Tổng xác nhận |
|---|---|---|---|---|
| R1, R2, R3 lần lượt 100, 110, 125 | 10 | 15 | Chưa có | 25 |
| R4 đến muộn, 109 lúc 06:05 sớm hơn R2 | 10 | 16 | P1 đề nghị 9 | Chờ |
| R5 đến muộn, 108 lúc 06:02 sớm hơn R4 | 10 | 17 | P2 đề nghị 8, P1 hết hiệu lực | Chờ |
| Duyệt P1 bằng màn hình cũ | 10 | 17 | Từ chối thao tác, P2 vẫn chờ | Chờ |
| Quản lý duyệt P2 có lý do | 8 | 17 | P2 đã duyệt | 25 |
| Gửi lại cùng yêu cầu duyệt P2 | 8 | 17 | Trả kết quả cũ, không ghi thêm | 25 |

Nhánh riêng nếu bác P2 thì giữ 10 và 17 cùng lịch sử, báo hai mốc biên khác nhau để đối soát, không cộng thành 27. Nhánh reject_P2 xuất phát từ receive_R5, tách biệt với nhánh duyệt. Chưa chạy các ca này trên ứng dụng. Không thay đổi H1–H3, dữ liệu V1 hoặc đáp án T01–T06.
