# B2-C1 · Đối chiếu phiếu và lịch sử điều chuyển H2

Phạm vi thử là một bản chụp cố định của một nguồn thuộc một khách hàng trong mỗi cơ sở dữ liệu trống. Giả định đầu vào đã qua kiểm tra định dạng theo H2-V1-20261212-01 0.1.0-draft.2. Gói mẫu chỉ đọc từ [bản sao V2](../reviews/B2/H2-V1-20261212-01-draft.2.zip). Mỗi lần sửa nguồn cần đối chiếu trên bản chụp mới.

Nạp [10 bảng nền](B2_SCHEMA.sql) rồi [6 bảng đối chiếu](B2_SOURCE_MAPPING.sql) trong bộ nhớ. Dùng kết nối bật khóa ngoại và kích hoạt đệ quy. Sáu bảng chỉ cho thêm dòng trong bài thử. Không thay đổi lược đồ dịch vụ hoặc quyền truy cập.

| Bảng | Khóa và tham chiếu | Cách hiểu |
|---|---|---|
| h2_site | source_site → site duy nhất trong site.id | Cặp mã khai báo rõ, không suy ra theo tên hay hậu tố. |
| h2_asset | (asset_id, site) → equipment, cặp (site, equipment) duy nhất trong danh sách nối | Một xe nguồn có thể có mã nội bộ khác nhau tại hai đơn vị. |
| h2_assignment | (asset_id, valid_from_ms), tham chiếu cặp mã đơn vị và xe | Tính từ valid_from_ms đến ngay trước valid_to_ms theo mili giây UTC. Kết thúc trống là vô hạn. Cấm chồng lấn. Khoảng trống trả về chưa xác định. |
| h2_ticket | source_id từ repair_id → (site, ticket) duy nhất trong repair | Giữ mã dạng chữ. Xe, source_site và thời điểm opened_ms phải khớp phiếu tại lúc mở. Điều chuyển sau đó không đổi đơn vị của phiếu. |
| h2_revision | (source_id, source_revision) → (site, ticket, local_version) trong event | Ghi sự kiện V2 được chỉ định để so sánh và content_sha256 của dòng nguồn dạng JSON UTF-8 sắp khóa. Hai dãy phiên bản độc lập. |
| h2_origin | (store, source_key) → (source_id, source_revision) | Giữ batch và source_year tính theo năm mở phiếu ở UTC+7. Giả định khóa duy nhất trong từng kho MAIN, YEAR, DEEP của bản chụp. |

[Hàm so sánh](B2_mapping.py) nhận đủ cặp dòng phiếu và xuất xứ cho cùng một phiên bản. T04 chỉ nối một phiếu khi nội dung trùng, giữ từng xuất xứ. Đọc lại cùng dữ liệu không tăng số dòng. Nếu khác nội dung, trả CONTENT_CONFLICT dù đảo thứ tự. Nếu sai đích, phiên bản hoặc xuất xứ, từ chối toàn bộ lần nối và giữ nguyên giao dịch bên ngoài. Không tự chọn bản thắng và chưa có kho lưu bản chờ đối soát.

Ở T05c, phiên bản nguồn 1 có thể nối tới sự kiện V2 số 3. Liên kết chỉ chứng minh sự kiện tồn tại, không chứng minh hai trạng thái tương đương. Không suy ra phân công kỹ thuật viên, quyền truy cập hay danh tính từ lịch sử xe. T01–T06 giữ nguyên hợp đồng, kể cả kiểm tra quyền T06.

## Kiểm tra lại từ thư mục V2

1. Chạy python -B -m unittest discover -s tests -p test_source_mapping.py để thử riêng [8 ca](../../tests/test_source_mapping.py).
2. Chạy python -B -m unittest discover -s tests rồi python -B docs/specs/check_examples.py để kiểm tra cả bộ.
3. Chạy python -B docs/specs/B2_h2_review.py draft.2 để đối chiếu lại 24 ca, gồm cả hai nhánh T05c.

Ngày 12/12/2026 đạt 36/36 và khớp 24/24 trên mẫu. H1 chưa đủ, H3 chưa có gói xuất để kiểm chứng khóa qua nhiều đợt. B7 còn phần chỉ số. B10 phải xác nhận phạm vi khóa, đối soát lịch sử và thử chuyển dữ liệu. Chưa nhập dữ liệu thật, chưa chạy PostgreSQL, chưa mở B3.

## B2-C1 · Khóa ngoài nhóm phiếu trong H2 bản 2

[Bộ đối chiếu](B2_source_keys.py) nhận các dòng đã kiểm tra định dạng, kiểu, khóa và tham chiếu bằng [chương trình H2](B2_h2_review.py). Mỗi lần dựng lại chỉ mục trong bộ nhớ từ một bản chụp đầy đủ. Nếu có xung đột, không trả kết quả một phần. Đây là lớp đối chiếu nguồn, chưa tạo bảng vận hành hay cấp quyền.

| Nhóm | Khóa và liên kết | Điều kiện từ chối |
|---|---|---|
| Lỗi | fault_id phân biệt hoa thường. repair_id nối tới fault_id hoặc để trống như REP-02. | Có mã nhưng không tìm được loại lỗi. Không ghép theo tên. |
| Chỉ số | reading_id và cặp (source, source_key) duy nhất trong bảng chỉ số. Tra asset_id theo thời điểm ghi. Giữ chuỗi giờ ba số lẻ và previous rỗng. | Trùng một trong hai khóa hoặc không xác định được duy nhất một đơn vị. |
| Yêu cầu | (site_id, operation, request_key) nối một repair_id duy nhất. Chỉ thử CREATE_REPAIR. | Sai xe, sai đơn vị, sai thao tác, trùng khóa hoặc trùng đích. Không suy ra actor để ghi request_result hay khôi phục hạn gửi lại. |
| Checklist | submission_id và (source, source_key) duy nhất trong bảng lượt nộp. Tra đơn vị tại giờ nộp. | Đơn vị khác lịch sử hoặc có nhiều khoảng cùng hiệu lực. Mã sự kiện có thể xuất hiện riêng ở bảng chỉ số. |
| Câu hỏi và trả lời | (form_id, form_version, question_id) xác định câu hỏi. (submission_id, question_id) lấy mẫu và phiên bản từ lượt nộp. | Thiếu dòng, thừa câu, sai phiên bản hoặc trùng khóa. Giữ riêng giá trị null và chuỗi “0”. |

Giả định thử tại V2 là mỗi sự kiện có đúng một đơn vị tại thời điểm phát sinh. [Sáu bài thử](../../tests/test_h2_keys.py) kiểm tra cả đổi thứ tự dòng và thời điểm chuyển xe. Việc xác nhận khóa qua nhiều lần xuất chờ H3. Chưa thay đổi hạn 24 giờ, tính giờ ở B7 hay đồng bộ Checklist thật.
