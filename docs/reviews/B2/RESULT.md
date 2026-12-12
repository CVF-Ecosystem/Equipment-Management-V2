# V2 · Kết quả đánh giá độc lập B2 tại máy

Ngày 12/12/2026 · Người đánh giá Sol · [Lệnh công việc](../../work_orders/B2_LOCAL.md) · [Hồ sơ trước khi giao việc](checked/pre-dispatch.json) · [Kết quả trả việc](worker/worker-return.json)

**Kết luận.** Chấp nhận bằng chứng chạy thử cục bộ cho phần đã kiểm tra của B1-C1, B2-C1 và B2-C2. B2-C2 còn thiếu kiểm tra quyền theo thiết bị được giao và ràng buộc con trỏ với phiên. Các tiêu chí đầy đủ và B3-C1 vẫn mở.

| Lệnh chạy lại từ gốc V2 | Kết quả |
|---|---|
| `python -B -m unittest discover -s tests -v` | 3/3 bài đạt. Tạo phiếu, phân công, đóng và đọc lại qua HTTP loopback. Hai yêu cầu cùng phiên bản chỉ đóng một lần. Gửi lại giữ nguyên kết quả. Đã kiểm tra từ chối sai vai trò, sai người nhận, phiên không còn hiệu lực và đọc chéo địa điểm, cùng hoàn nguyên khi ảnh mẫu thiếu. Mở lại máy chủ với cả tệp SQLite gốc và tệp phục hồi vẫn đọc đúng phiếu. |
| `python -B docs/specs/check_examples.py` | 21 ví dụ B1, 10 ca lược đồ cho tám điểm cuối và tám thao tác SQL bị từ chối. Đã kiểm tra thiếu lượt từ 06:00 hoặc thiếu một đầu đo, hoàn nguyên giao dịch, chọn đúng một lần đóng đồng thời và đọc bản sao trong RAM. Lệnh kiểm tra tài liệu dùng `jsonschema` có sẵn. Bản thử HTTP dùng thư viện chuẩn Python. |

## Phần còn mở

- Thiết kế giới hạn người vận hành ở thiết bị được giao. Trong mẫu hiện tại O thấy cả X và Y cùng địa điểm và gửi phiếu cho Y thành công. Bản thử chưa có quan hệ phân công thiết bị. Cần thử đối chứng với một thiết bị được giao và một thiết bị cùng nơi ngoài phạm vi được giao trước khi nghiệm thu quyền ở B2-C2. [Thiết kế B1–B2](../../specs/B1_B2_CONTRACT.md) · [Bản thử HTTP](../../../backend/local_contract.py)
- Con trỏ hiện là vị trí số. Thử dùng con trỏ của A trong phiên B được chấp nhận và trả tập kết quả của B. Không thấy dữ liệu A trong phản hồi này. Ràng buộc con trỏ với phiên và phạm vi lọc vẫn chưa được kiểm chứng. [Thiết kế B1–B2](../../specs/B1_B2_CONTRACT.md)
- `POST /v1/test/photo-metadata` dùng mã băm tự tạo. Đã xác nhận gửi lại cùng mã băm trả cùng ID trước khi có phiếu và đổi mã băm trả 409. Bằng chứng giới hạn ở siêu dữ liệu ảnh, phiên mẫu, SQLite và `127.0.0.1`. Tải ảnh nhị phân, xác thực thật, triển khai và nghiệm thu B3 nằm ngoài lượt thử. [Bài kiểm tra tích hợp](../../../tests/test_b2.py)

## Kiểm tra lại sau khi sửa · 12/12/2026

Hai lệnh trong bảng đều đạt lại. Bộ HTTP và SQLite đạt 3/3 bài. Bộ đối chứng đọc đủ 21 ví dụ B1, 10 ca lược đồ và tám điểm cuối, đồng thời đạt tám phép từ chối SQL, hoàn nguyên, đóng đồng thời và đọc bản sao trong RAM.

- **Thiết bị được giao.** Lượt thử độc lập xác nhận người vận hành O chỉ thấy X và tạo được phiếu cho X. Đọc lịch sử và tạo phiếu cho Y cùng địa điểm đều trả `404 NOT_FOUND`. [Bản thử HTTP](../../../backend/local_contract.py) · [Lược đồ SQLite](../../specs/B2_SCHEMA.sql)
- **Con trỏ.** Phiên cấp con trỏ đọc được trang thứ hai. Đổi địa điểm, đổi người, gọi điểm cuối khác hoặc dùng phiên khác của cùng một người đều trả 400. Phiên và đường dẫn được ràng buộc trong tiến trình thử. [Bài kiểm tra tích hợp](../../../tests/test_b2.py)

Hai phát hiện ban đầu đã được xử lý trong phạm vi dữ liệu tổng hợp. Chấp nhận kết quả lượt thử này đối với B1-C1, B2-C1 và B2-C2 trong ranh giới đã duyệt. Bằng chứng về ảnh chỉ gồm siêu dữ liệu mẫu qua `127.0.0.1`. Xác thực thật, tải ảnh nhị phân, triển khai và nghiệm thu B3-C1 vẫn ngoài phạm vi.

## Kiểm tra tiếp ngày 12/12/2026 · B2_LOCAL

Astra đánh giá độc lập [bộ thử](../../../tests/test_b2.py) SHA-256 E4C333C04331F7F9E18F1CD9E2A57215C5CCC3A8A42B944134C552C7B0290A42. Đạt trong phạm vi thử tại máy. B2-C1 và B2-C2 còn mở. [Trước khi thử](continuation/pre-dispatch.json) · [Trả việc](continuation/worker-return.json) · [Rà soát](continuation/reviewer-fast.json). Các kiểm tra trong biên nhận chỉ ở mức INVOKED.

Chạy lại hai lệnh ở đầu hồ sơ. 4/4 bài tích hợp đạt, 21 ví dụ B1, 10 ví dụ lược đồ API và 8 lần ghi SQL bị từ chối đúng dự kiến. Ruff đạt. Bộ thử dùng jsonschema có sẵn để đối chiếu nội dung JSON theo mã phản hồi và nội dung yêu cầu POST thành công. Không cần cài thêm gói.

| Thao tác trong B2_OPENAPI | Mã quan sát trong bộ thử |
|---|---|
| GET /session | 200, 401 |
| GET /equipment | 200, 400 |
| GET /equipment/{id}/repairs | 200, 400, 404 |
| POST /repairs | 200, 201, 400, 401, 404, 409 |
| POST /repairs/{id}/assign | 200, 400, 404, 409 |
| POST /repairs/{id}/close | 200, 400, 403, 409 |
| GET /reports/summary | 200, 403 |
| POST /photos | Chưa triển khai. Không tính đường dẫn thử thông tin ảnh thay cho tải tệp. |

**B2-C1.** Sau khi từ chối mã ảnh trùng, sáu ảnh, ảnh của người khác và ảnh thứ hai không tồn tại, cả ba bảng phiếu, sự kiện và kết quả gửi lại đều rỗng. Không ảnh nào bị gắn. Mở lại máy chủ vẫn nhận mã ảnh cũ với cùng khóa và mã băm. Gửi lại phiếu giữ đúng một phiếu, năm liên kết và một ảnh rời. Không thể dùng lại năm ảnh cho phiếu mới.

**B2-C2.** Ngoài bộ thử, điều phối viên thử riêng tại máy với dữ liệu tự tạo. Quản lý tạo phiếu và người vận hành phân công bị từ chối 403. POST /repairs dạng text/plain, JSON dài 16.385 byte và JSON thiếu dấu đóng lần lượt trả 415, 413 và 400. Tổng số phiếu vẫn là một.

**Sai khác cần xử lý.** Với phiên O, thiết bị X và mô tả hợp lệ, Idempotency-Key bằng report.1 đạt lược đồ tiêu đề nhưng POST /repairs trả 400 INVALID. Hàm identifier chỉ nhận chữ Latin ASCII, chữ số, gạch dưới và gạch ngang. Nhóm API cần thống nhất tập ký tự với bên gọi trước khi đổi hợp đồng, đối chiếu cả bốn thao tác ghi, kiểm tra độ dài 0/1/80/81 và gửi lại sau mất phản hồi. Chưa sửa hợp đồng hay mở rộng tập mã được chấp nhận.

**Phần còn lại trước B3.** Nhóm dữ liệu chốt thời hạn giữ ảnh nháp, kết quả gửi lại và ánh xạ H2. Nhóm API kiểm tra các tham số, tiêu đề và lỗi chưa bao phủ. Khi phạm vi cho phép tải tệp mẫu, thử multipart thiếu file, sai loại, đúng và vượt giới hạn, truyền gián đoạn, gửi lại, cách ly người gửi và phục hồi cả tệp lẫn liên kết. Chưa đặt hạn mức tệp từ giới hạn JSON. H1–H3 chưa xác nhận hai phía. T05 có bằng chứng nội bộ về gửi lại, chưa kết luận tương thích V1. Không đổi luật T01–T04, T06 hay định dạng chuyển giao.

## B2_LOCAL 0.1.1 · 12/12/2026 · Kết quả sau khi sửa mô tả mã

Astra đánh giá độc lập và chấp nhận phần thử tại máy. [Kiểm tra trước](key-contract/pre-dispatch.json) · [Trả việc](key-contract/worker-return.json) · [Rà soát](key-contract/reviewer-fast.json). Mức INVOKED cho các mục đã chạy trong biên nhận. Không kết luận về triển khai.

- [OpenAPI](../../specs/B2_OPENAPI.json) SHA-256 3AC11448BDAB8813BD6FE2E8E923A8BB19C53722D670F5BA4389BF4B8899A677. Bốn thao tác ghi dùng chung RetryKey. Chọn giữ giới hạn hiện có của máy chủ. report.1 nay bị cả hai phía từ chối. Thử 0, 1, 80, 81 ký tự, dấu chấm, khoảng trắng và chữ có dấu. Riêng ảnh chỉ đối chiếu tiêu đề trong mô tả và chạy qua đường thử thông tin ảnh.
- [Bộ thử](../../../tests/test_b2.py) SHA-256 752A0094F720E3713BC32F3442F8F696584CA0FACC7C1E48E6B2B359429471EE. Hai lệnh ở đầu hồ sơ đạt 6/6 bài, 21 ví dụ B1, đối chứng T04, 10 ví dụ API và kiểm tra SQLite. Ruff đạt. Lặp riêng test_parallel_reports 10/10 lần đạt. Mỗi lượt cùng khóa trả một 201 và một 200 với cùng phiếu. task và TASK trả hai 201 với hai mã khác nhau. Sau khi mở lại, gửi lại cả ba khóa trả đúng ba phiếu, ba sự kiện và ba kết quả lưu.
- [Đối chứng T04](../../specs/check_examples.py) dùng mẫu riêng, chỉ thay giờ kết thúc. Hai bản giống nhau tính 180 phút ngày 01/01. Cả hai thứ tự xung đột đều chờ đối soát. H2-V1-20261212-01 mới là dự thảo theo nhật ký V1. Chưa nhập gói, chưa chứng minh tương thích H1–H3. Không thay đổi T01–T03, T06 hoặc cách trao đổi dữ liệu.
- B2-C1 còn mở. Các bảng photo, photo_retry và request_result chưa có thời điểm hết hạn. Nếu bỏ kết quả trước khi máy ngoại tuyến gửi lại, yêu cầu cũ có thể tạo phiếu mới. Đề xuất giữ kết quả ít nhất bằng khoảng thời gian cho phép gửi lại, tách ảnh chưa gắn khỏi ảnh có phiếu và không tự xóa lịch sử. Khi chốt thời hạn, thử ngay trước, đúng và sau mốc, kể cả gửi lại sau phục hồi. Chưa áp dụng tự xóa hay đặt thời hạn vận hành.
- B2-C2 còn các giới hạn về tệp và tham số đã nêu ở trên. B3 chưa mở.

## B2_LOCAL · Hạn gửi lại và ảnh nháp · 12/12/2026

Astra chạy lại 9/9 bài tích hợp đạt cùng bộ ví dụ B1, T04, API và SQLite. [Trước khi thử](retry-window/pre-dispatch.json) · [Trả việc](retry-window/worker-return.json) · [Đánh giá](retry-window/reviewer-fast.json). Các mục đã chạy ở mức INVOKED.

Máy chủ thử ghi retry_until_ms vào photo và request_result khi bật hạn. Mặc định NULL. Thử 24 giờ bằng đồng hồ điều khiển được, không ấn định hạn vận hành. Trước mốc 1 ms trả lại kết quả, từ đúng mốc trả 409 RETRY_EXPIRED. Thời hạn độc lập cho từng thao tác, giữ nguyên sau sao lưu và phục hồi. Ảnh hết hạn không gắn được, giao dịch hoàn tác nếu ảnh thứ hai hết hạn. Liên kết trước đó vẫn còn. Không xóa lịch sử. Không thử chuyển đổi cơ sở dữ liệu cũ, tệp ảnh thật hay hàng đợi trên điện thoại.

## H2-V1-20261212-01 · 0.1.0-draft.1 · 12/12/2026

**Đã nhận, cần làm rõ T05c.** [Bản sao ZIP tại V2](H2-V1-20261212-01.zip) có SHA-256 854c3de40f30fd8faedb9a8b892fed6abfeb7b794d02597caccf0bf7efa10b70. Manifest có SHA-256 22a85585ee04ca5641fdbe6f1c12a56150f9629d3322213cc1f40cc5db691f29. Đã kiểm tra bốn mã băm bên trong và phiên bản của từ điển, mẫu, ca thử. 12 bảng, 62 trường, 28 dòng. Chỉ đọc bản sao trong V2 khi chạy lại.

Từ gốc V2 chạy `python -B docs/specs/B2_h2_review.py draft.1`. [Kết quả từng mã](h2-draft/results.txt) gồm 23 khớp, 1 khác, 0 bỏ qua. Lệnh trả mã 1 để giữ rõ sai khác. Đây là đối chiếu đầu vào cùng một số hành vi V2, chưa chứng minh nhập xuất hai chiều, tương thích V1 hay hoàn tất B7.

| Tiêu chí | Ánh xạ và mức chứng minh |
|---|---|
| B2-C1 | site_id tương ứng site.id. asset_id cùng site_id nhận diện thiết bị trong mô hình thử. assignment có thời gian hiệu lực riêng, chưa có bảng nhập lịch sử chuyển đơn vị. repair_history liên hệ với event nhưng số phiên bản và loại sự kiện khác nhau. origin chưa có nơi lưu tương ứng. T04 tính một lần 10.800 giây, T04b giữ cả hai bản chờ đối soát theo cả hai thứ tự. |
| B2-C2 | request_key tương ứng Idempotency-Key. Sổ V2 còn tách theo người gửi. T05, T05b chạy hàm ghi V2 trong SQLite mới với vai trò tự tạo, nội dung mô tả cố định. report-1 gửi lại cùng phiếu, report-2 tạo phiếu mới, đổi xe trả KEY_REUSED không ghi thêm. Mẫu H2 giới hạn 64 ký tự, bắt đầu bằng chữ hoặc số. API V2 cho 80 và cho phép gạch đầu. Cả hai từ chối report.1. |
| B7-C1 | reading dùng ví dụ B1, quy đổi RESET thành RESET_REVIEW và MISSING thành MISSING_START. T01–T03b khớp. question ghép theo mã và phiên bản mẫu. T06, T06b đối chiếu phép tính trên mẫu, chưa kiểm tra quyền của dịch vụ thật. T06c thử giao dịch SQLite riêng, không phải kết nối Checklist. |
| N01–N10 | Mười dữ liệu biến đổi bị từ chối đúng mã đề xuất trong công cụ đối chiếu. N08 thử thiếu revision trong hàng trao đổi. API V2 dùng version và trả 400 INVALID khi thiếu. N09 đối chiếu phiên bản biểu mẫu. Đây chưa phải mã lỗi của bộ nhập vận hành. |

**T05c cần phản hồi từ V1.** REP-02 ở trạng thái đang sửa, revision 1, không có trường chỉ người nhận. Khi dựng phiếu qua hàm ghi V2, phiên bản 1 mới báo hỏng. Hai lần đóng đều bị từ chối 403 ASSIGNEE, giữ phiên bản 1. H2 kỳ vọng UPDATED, VERSION_CONFLICT và phiên bản 2. Đối chứng riêng sau khi quản lý phân công cho T, phiên bản V2 là 2. Hai yêu cầu đóng cùng phiên bản trả UPDATED rồi 409 STALE, kết thúc ở phiên bản 3. Không tính đối chứng này vào 24 ca.

Đề nghị V1 giữ ca gốc cho quy tắc nguồn và bổ sung tình huống có phân công giả với thời điểm, vai trò và phiên bản kỳ vọng riêng của hai phía. V2 đề xuất lưu cặp phiên bản nguồn và nội bộ, không cộng một cố định hoặc tự gán người nhận. Chưa đổi quy tắc phân quyền, chưa nhập dữ liệu thật. H1 và H3 không thay đổi.

Astra tái hiện 23/24 và mã thoát 1. [Trước khi thử](h2-draft/pre-dispatch.json) · [Trả việc](h2-draft/worker-return.json) · [Đánh giá](h2-draft/reviewer-fast.json). Các mục đã chạy ở mức INVOKED. Giữ T05c mở.

## B2_LOCAL · Phân trang và tranh chấp ảnh nháp · 12/12/2026

**Kết quả trước và sau sửa.** Ban đầu đạt 10/12 bài. Tiếp tục bằng số thứ tự khiến lịch sử lặp phiếu khi có bản ghi mới ở đầu, và danh sách xe bỏ sót Y khi mất quyền trên X. Đã thay bằng cặp giá trị sắp xếp cuối trang. Truy vấn mỗi lần kiểm tra lại quyền, trả tối đa kích thước trang cộng một dòng cho máy chủ. Sau sửa đạt 12/12, sau bổ sung kiểm tra giới hạn đạt 13/13 với lệnh unittest đầu hồ sơ. Các ví dụ và Ruff đạt. [Trước khi thử](concurrent-access/pre-dispatch.json) · [Trả việc](concurrent-access/worker-return.json).

- B2-C2 kiểm tra 103 xe, 103 phiếu, trang mặc định 25 và tối đa 100, từ chối tham số lặp và mã đọc tiếp sau khi mở lại. Sau thu hồi xe X, gửi lại và tiếp tục xem lịch sử X đều trả 404. Cấp lại quyền trả đúng phiếu ban đầu, không tăng số phiếu. Phép thử riêng với 157 phiếu ở 9 thời điểm, hạt giống 12012026, cỡ trang 1, 2, 17, 25, 99 và 100, quản lý và người vận hành đều khớp thứ tự SQL đầy đủ.
- B2-C1 thử hai yêu cầu đồng thời dùng cùng ảnh nháp. Đúng hạn, cả hai nhận 409 PHOTO_UNAVAILABLE. Trước hạn 1 ms, một lần tạo phiếu thành công, lần còn lại bị từ chối. Chỉ có một phiếu, một sự kiện và một kết quả lưu. Đây là thông tin ảnh tự tạo.
- Giới hạn còn lại gồm mã đọc tiếp lưu trong bộ nhớ đến khi dừng máy chủ thử và không bảo đảm danh sách cố định nếu chính trường sắp xếp thay đổi. Không thay đổi gói H2 hoặc cách phân công T05c.

[Astra đánh giá độc lập](concurrent-access/reviewer-fast.json) xác nhận 13/13 bài đạt trong phạm vi trên. Các mục đã chạy ở mức INVOKED. Còn thiếu giới hạn số mã đọc tiếp trong bộ nhớ. H2 bản 2 chưa đối chiếu.

### Phạm vi đề xuất cho đợt thử tệp sau B2_LOCAL

Chưa thực hiện vì B2_LOCAL loại trừ tải tệp. Chỉ dự kiến dùng ảnh tự tạo và máy chủ thử cục bộ. Trước khi giao việc cần xác định định dạng cho phép, giới hạn mỗi ảnh và tổng dung lượng. Mức 16.384 byte của JSON không áp dụng cho ảnh. Đối chiếu với POST /photos trong B2_OPENAPI và giới hạn 5 mã ảnh mỗi phiếu.

| Nhóm ca dự kiến | Điều kiện kiểm tra |
|---|---|
| Dữ liệu vào | Một trường file hợp lệ trả 201. Thiếu, trùng trường hoặc rỗng bị từ chối. Nội dung sai loại trả 415, vượt giới hạn 1 byte trả 413. Thử cả sát dưới và đúng giới hạn. |
| Gửi lại | Mất phản hồi sau ghi rồi gửi lại cùng khóa và nội dung trả 200 với cùng mã ảnh. Đổi nội dung trả 409. Mất kết nối trước khi đủ dữ liệu không để lại tệp dùng được hay khóa thành công. |
| Phạm vi sử dụng | Phiên hết hiệu lực, sai vai trò, sai người sở hữu, khác đơn vị và tên tệp trùng không được phép ghi đè hoặc nối nhầm ảnh. |
| Phục hồi | So mã băm, số tệp, số liên kết và hạn trước và sau phục hồi. Đối chiếu trường hợp tệp thiếu, lỗi giữa ghi tệp và ghi phiếu, năm ảnh hợp lệ và một ảnh hết hạn trong nhóm. |

## H2-V1-20261212-01 · 0.1.0-draft.2 · 12/12/2026

**Đã nhận và khớp 24/24 ca mẫu, không bỏ qua ca nào.** [ZIP V2](H2-V1-20261212-01-draft.2.zip) SHA-256 948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26. Manifest SHA-256 2e7fae6717b68aac6ad595e9a1ca294f643413f4cbcf46e989bb7a257dade90a. Đã kiểm tra cả bốn tệp thành phần. Ngoài số phiên bản, từ điển và mẫu giữ nguyên, chỉ T05c đổi trong 24 ca.

Từ gốc V2, chạy `python -B docs/specs/B2_h2_review.py draft.2`. [Kết quả từng ca](h2-draft2/results.txt) và [đánh giá độc lập Astra](h2-draft2/reviewer-fast.json) xác nhận kết quả tại máy. [Trước khi chạy](h2-draft2/pre-dispatch.json) · [Trả việc](h2-draft2/worker-return.json). Các mục đã chạy ở mức INVOKED. Đã chạy lại bản đầu bằng tham số draft.1, giữ kết quả lịch sử 23/24 và mã thoát 1.

T05c tính một ca. Hai máy chủ thử độc lập tạo hai bản sao REP-02 bằng thao tác báo hỏng, kiểm tra PT-02 thuộc S-A tại thời điểm thử. Người vận hành, quản lý và kỹ thuật viên là vai trò mẫu. Không ghi trực tiếp trạng thái hoặc phiên bản để vượt bước phân công. Mã băm backend/local_contract.py trước và sau đợt T05c cùng là 22EDEE579246690F63C20CB2E8F1C2DC7BB1FBF0BCE54BAD153CB99DB7BAD4EC.

| Nhánh | Phiên bản V2 | Đóng lần 1 | Đóng lần 2 | Số sự kiện đóng |
|---|---|---|---|---|
| Chưa phân công | 1 → 1 → 1 | 403 ASSIGNEE | 403 ASSIGNEE | 0 |
| Phân công qua quản lý lúc 10 giờ 30 | 1 → 2 → 3 → 3 | 200 UPDATED | 409 STALE | 1 |

Giờ đóng giữ nguyên 11 giờ ngày 02/01/2026 UTC+7. Bản ghi, sự kiện và sổ gửi lại không đổi sau yêu cầu bị từ chối. Phiên bản nguồn vẫn là 1. Hai lần đóng được gửi theo thứ tự. Bằng chứng gửi đồng thời nằm riêng ở bộ thử V2. Các giới hạn của 23 ca còn lại giống bản đầu, gồm B7-C1 chỉ kiểm tra đầu vào và giao dịch mẫu. Đã trả kết quả qua nhật ký V2. Chưa xác nhận nhập vận hành hay hoàn thành R6, B2, B7.

### Phản hồi hai bên và kiểm tra tiếp ngày 12/12/2026

Đã đọc dòng R6-C1 trong nhật ký V1 xác nhận phản hồi từ V2 với đúng mã H2-V1-20261212-01, phiên bản 0.1.0-draft.2, hai SHA-256 trên và 24 khớp, 0 khác, 0 bỏ qua. Không cần gửi lại T05c của phiên bản này. Kết quả giới hạn ở gói mẫu. Không dùng thư mục V1 khi chạy kiểm tra.

### B2-C2 · Giới hạn bộ nhớ phân trang

Sau đánh giá H2, bản thử giữ 128 mã đọc tiếp gần nhất cho từng phiên đã khai báo khi khởi động. Đây là lựa chọn thử tại máy, chưa xác định giới hạn vận hành. Mã cũ nhất bị loại trước và trả 400 CURSOR khi dùng lại. Lúc đó bên gọi cần tải lại trang đầu. Không thay đổi điều kiện phân công, quyền xem hay sổ yêu cầu gửi lại.

- Bài tự động với mức 2 thử hai phiên cùng tài khoản, từ chối dùng mã chéo và cấp 8 mã khi có nhiều yêu cầu đồng thời. Chỉ 2 mã của phiên đó còn hiệu lực, mã phiên kia vẫn dùng được.
- Phép thử bổ sung qua HTTP ở mức mặc định cấp 129 mã và thử đọc lại từng mã. Mã đầu tiên bị từ chối, tất cả 128 mã còn lại trả đúng xe Y.
- Chạy lại bộ V2 đạt 14/14, B1 đạt 21 ví dụ, T04 đạt cả hai thứ tự, 10 ví dụ API và kiểm tra SQLite đạt. Chạy lại H2 draft.2 vẫn khớp 24/24. Mã băm backend/local_contract.py sau thay đổi phân trang là 2F678F749FAE4DE5C6EE05452B1E7238AF178339B3147ABE0AE25CF6070A1857.
- [Trước khi chạy](cursor-cap/pre-dispatch.json) · [Trả việc](cursor-cap/worker-return.json). Còn mở chính sách lưu, các tham số chưa thử và phạm vi thử tệp. Chưa tải ảnh hoặc sử dụng dữ liệu thật.

[Astra kiểm tra lại](cursor-cap/reviewer-fast.json) đạt 14/14 và 24/24. Mức INVOKED cho các mục đã chạy. Không thử tải vận hành hoặc tạo phiên mới trong lúc máy chủ chạy.

## B2_LOCAL · Tham số API 0.1.2 · 12/12/2026

Trước sửa, POST /repairs?site=B vẫn tạo phiếu tại A và ghi kết quả gửi lại dù tham số sai. Đọc phiên và tổng hợp cũng bỏ qua site. Không quan sát ghi chéo đơn vị. Kiểm tra đường dẫn phát hiện mô tả mã và xử lý thực tế không đồng nhất. Đã từ chối tham số ngoài danh sách, kiểm tra mã đường dẫn và nội dung theo cùng giới hạn và yêu cầu đúng một tiêu đề chống gửi trùng.

18/18 bài tích hợp đạt. Thử nhập sai rồi dùng lại khóa để tạo, giao và đóng phiếu. Thử 16.384 byte, vượt một byte, tiêu đề lặp, sai loại nội dung và JSON thiếu. Không tạo phiếu, sự kiện hay kết quả thành công khi bị từ chối. 21 ví dụ nghiệp vụ, T04, 10 ví dụ API, SQLite và H2 bản 2 đạt. Không kết luận đã thử mọi tổ hợp tham số. [Trước chạy](parameters/pre-dispatch.json) · [Trả việc](parameters/worker-return.json).

Chủ dự án xác nhận 24 giờ cho gửi lại và sử dụng ảnh nháp. Hết hạn cần đối soát. Không tự xóa. Đã cho phép thử riêng ảnh tự tạo tại máy. Không thay đổi phạm vi lịch sử của B2_LOCAL.

[Astra kiểm tra độc lập phần tham số](parameters/reviewer-fast.json) và sửa tại chỗ một câu trong đặc tả. Trường hợp mã ảnh hợp lệ nhưng không thể gắn trả 409 PHOTO_UNAVAILABLE. Đã chạy lại bài liên kết ảnh. Các biên nhận ghi nhận kiểm tra đã chạy ở mức INVOKED.

## B2_PHOTO · Ảnh PNG tự tạo và hạn 24 giờ · 12/12/2026

[Quyết định và giới hạn](../../decisions/B2_PHOTO_SCOPE.md) · [Lệnh riêng](../../work_orders/B2_PHOTO.md) · [Đánh giá trước giao](photo/checked/pre-dispatch.json) · [Trả việc](photo/checked/worker-return.json). [Lần đầu](photo/initial/pre-dispatch.json) chưa có đánh giá riêng. Astra đánh giá bổ sung trước khi triển khai, giữ nguyên phạm vi B2_LOCAL. Chỉ kiểm tra ứng dụng với dữ liệu tổng hợp.

| Phép thử | Quan sát |
|---|---|
| Nhận một ảnh | Dùng POST /v1/photos qua 127.0.0.1. PNG tự tạo 65.535 và 65.536 byte được nhận, 65.537 bị từ chối. Đổi tên và gửi lại cùng byte, cùng khóa nhận mã cũ. Đổi nội dung trả 409. |
| Từ chối đầu vào | Tệp rỗng, trường sai hoặc lặp, tệp hỏng, sai định dạng, sai vai trò và phiên không hợp lệ đều bị từ chối. Ngắt kết nối gửi trước khi đủ độ dài không để lại dữ liệu. Không dùng mã băm mẫu thay ảnh nhị phân. |
| Tính toàn vẹn | Lỗi giả lập tại lúc ghi byte hoàn nguyên thông tin ảnh và kết quả gửi lại. Thiếu byte của ảnh thứ hai khiến cả lần gắn bị hủy. Người khác và đơn vị khác không gắn được ảnh. |
| Phục hồi | Sáu ảnh nằm trong tệp SQLite tạm. Từ chối gắn sáu, chấp nhận năm. Sau phục hồi, đối chiếu đủ sáu chuỗi byte và SHA-256, năm liên kết đúng phiếu và một nháp. Không có liên kết mồ côi. |
| Đúng 24 giờ | Gửi lại trước hạn 1 ms nhận kết quả cũ, đúng mốc trả 409 RETRY_EXPIRED. Phiếu tạo muộn hơn ảnh 100 ms vẫn giữ hạn riêng. Không tự xóa ảnh hoặc phiếu. |
| Thử bổ sung ngoài bộ tự động | Thân yêu cầu 69.632 byte được nhận, 69.633 bị từ chối. Trộn ảnh còn hạn và hết hạn hoặc thay đổi byte đã lưu so với mã băm đều không tạo phiếu. |

Chạy từ gốc V2 bằng `python -B -m unittest discover -s tests -v` đạt 22/22, trong đó bốn bài trong [test_photos.py](../../../tests/test_photos.py). `python -B docs/specs/check_examples.py` đạt 21 ví dụ, T04, 10 ví dụ API và các phép thử SQLite. `python -B docs/specs/B2_h2_review.py draft.2` khớp 24/24. Ruff đạt sau chỉnh thứ tự nhập thư viện. [API 0.1.3](../../specs/B2_OPENAPI.json) SHA-256 a76fe32f824d03fc7d5b6ed1c44a6786302f63b5996e07ce7c45e486bfb5cc10.

**Giới hạn.** Giả định 64 KiB và tập con PNG chỉ dùng cho bài thử. Chưa thử ảnh chụp điện thoại, thiết bị, mạng ngoài, lưu trữ vận hành, chuyển đổi cơ sở dữ liệu cũ, hàng đợi ngoại tuyến, dọn tệp hoặc tốc độ thực tế. Lệnh thử dọn thư mục tạm trong V2 sau khi chạy. Hạn sử dụng 24 giờ không phải lịch xóa. H1, H3 và kết luận nhập vận hành vẫn mở.

### Sau đánh giá độc lập B2_PHOTO

Astra phát hiện và sửa tại chỗ hai trường hợp trong cùng phạm vi. Nội dung trống trả 400 thay vì 413. Ảnh vượt 256 KiB tính cả byte lọc dòng sau giải nén trả 413 SIZE thay vì 415. Bổ sung thử tại biên và gửi lại cùng khóa. Đúng giới hạn vẫn nhận, các lần sai không để lại bản ghi thành công. Không thay đổi quyền truy cập.

Kết quả cuối 23/23 bài V2, gồm 5 bài ảnh, và 24/24 H2 bản 2. Ruff, 21 ví dụ B1, T04, 10 ví dụ API và kiểm tra SQLite đạt. [Đánh giá đầu](photo/checked/reviewer-fast.json) · [Trả việc sau sửa](photo/final/worker-return.json) · [Đánh giá cuối](photo/final/reviewer-fast.json). Các mục đã chạy ở mức INVOKED. Kết quả này chỉ bao phủ mẫu đã nêu, chưa đóng B2 hoặc mở B3.

## B2_LOCAL · Từ điển và chính sách lưu ngày 12/12/2026

[Từ điển](../../specs/B2_DATA_DICTIONARY.md) · [Cấu hình mẫu](../../specs/B2_RETENTION_DEFAULTS.json) · [Đối chiếu với roadmap và mục tiêu B3](READINESS.md).

Bài thử đầu đạt 3/4 vì SQLite không điền tên cột đích khi khai báo tham chiếu ngầm đến khóa chính. Đã đọc khóa chính đúng thứ tự. Sau sửa đạt 4/4. Bổ sung bài thứ năm kiểm tra mặc định, hạn 24 giờ và yêu cầu không tự xóa. Thử thay đổi cấu trúc trên ba cơ sở dữ liệu trong bộ nhớ. Bản đầu bỏ sót chỉ mục duy nhất tạo riêng. Sau sửa phát hiện cả ba sai lệch gồm cột thêm, đổi tên cột đích và thêm chỉ mục duy nhất. Không thay đổi lược đồ dự án.

Astra kiểm tra độc lập 10 bảng, 53 trường, 16 liên kết, hai khóa duy nhất ngoài khóa chính và tái hiện phép thử thêm chỉ mục. Chạy lại từ gốc V2 với python -B -m unittest discover -s tests -v đạt 28/28, kiểm tra ví dụ và 24/24 ca H2 bản 2 đạt. Ruff đạt. [Trước khi chạy](dictionary/resumed/pre-dispatch.json) · [Trả việc](dictionary/final/worker-return.json) · [Đánh giá](dictionary/reviewer-fast.json). Mức INVOKED cho các mục đã chạy. Chưa triển khai cài đặt hoặc cảnh báo đến hạn dài hạn. B2 vẫn mở.

## 12/12/2026 · B2-C1 và B2-C2 · Mã nguồn, lịch sử và phiên bản

[Đặc tả](../../specs/B2_SOURCE_MAPPING.md) · [Bài thử](../../../tests/test_source_mapping.py) · [Trước khi chạy](source-mapping/pre-dispatch.json) · [Trả việc](source-mapping/worker-return.json).

Đợt đầu 6/6. Sau khi bổ sung kiểm tra riêng xe, đơn vị, thời điểm, năm UTC+7 và hoàn tác trong giao dịch ngoài, đạt 8/8. Tổng cộng 36/36, Ruff đạt. Kiểm tra 21 ví dụ B1, 10 ví dụ API trên 8 đường dẫn và 24/24 ca H2 bản 2. Trước phân công cả hai lần đóng T05c bị từ chối (403, 403). Sau phân công chỉ một lần thành công (200, 409). Phiên bản nguồn giữ ở 1 trong khi V2 tới 3. Giữ nguyên phân quyền và 10 bảng nền. Sáu bảng phụ chỉ dùng để đối chiếu trong bộ nhớ. Còn phải kiểm tra tính duy nhất của khóa qua nhiều đợt với H3. Chưa có bộ nhập vận hành.
Astra chạy lại độc lập 36/36, 21 mẫu B1, 10 mẫu API và 24/24 H2. [Rà soát](source-mapping/reviewer-fast.json) có 7 mục đạt, 1 không áp dụng. Không phát hiện lỗi cản trở trong phạm vi một bản chụp. Giữ B2 mở.
Mức INVOKED theo từng mã xuất hiện trong ba biên bản của đợt này, trừ mục không áp dụng theo biên bản. Kiểm tra dự án sau đồng bộ đạt 29/29. Không kết luận về vận hành thật.

## 12/12/2026 · B2-C1 · Khóa còn lại trong H2 bản 2

[Đối chiếu](../../specs/B2_SOURCE_MAPPING.md) · [Bài thử](../../../tests/test_h2_keys.py) · [Trước khi giao](h2-keys/pre-dispatch.json) · [Trả việc](h2-keys/worker-return.json).

Sáu bài mới đạt, đã sửa tám cảnh báo cách viết từ điển trong bài thử. Tổng 42/42, 21 ví dụ B1, 10 ví dụ API và 24/24 H2 đạt. T05c vẫn chặn cả hai lần trước giao và chỉ đóng một lần sau giao. Đối chiếu một loại lỗi, hai phiếu, hai yêu cầu, năm chỉ số, hai câu hỏi, một lượt nộp và hai câu trả lời. Không ghi vào dịch vụ. Không nhập dữ liệu vận hành.
Astra xác minh 42/42 và 24/24, không phát hiện lỗi trong phạm vi thử. [Biên bản](h2-keys/reviewer-fast.json) ghi 7 mục đạt, 1 không áp dụng. Các mục đã chạy ở mức INVOKED. Chưa kiểm tra liên đợt.

## 12/12/2026 · Rà soát theo tiêu chí B2-C1 và B2-C2

[Tiêu chí gốc](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Hợp đồng B1 và B2](../../specs/B1_B2_CONTRACT.md) · [Bộ thử HTTP](../../../tests/test_b2.py) · [Trước giao](acceptance/pre-dispatch.json) · [Trả việc](acceptance/worker-return.json).

Bản nền Git 3f0b0a5, mã Git của tệp test_b2.py sau bổ sung là 0d7b51204c7990a70cb8e5c33cb7995807e25b5c. Mã dịch vụ và quyền giữ nguyên. Windows, Python 3.13.12, SQLite 3.50.4, jsonschema 4.26.0. Mỗi bài HTTP tạo cơ sở dữ liệu mới trong vùng tạm của V2, chỉ nghe trên máy hiện tại.

| Yêu cầu và người nhận | Đối chứng | Kết quả thực tế |
|---|---|---|
| B2-C1 · Kiến trúc dữ liệu | [Từ điển](../../specs/B2_DATA_DICTIONARY.md), [khóa H2](../../specs/B2_SOURCE_MAPPING.md) và [kiểm tra ví dụ](../../specs/check_examples.py) | 10 bảng chính, 53 trường. Tạo từ rỗng, 8 lần ghi sai bị từ chối. Hoàn tác và phục hồi đúng. Thời gian UTC, tính năm theo UTC+7, không tự xóa khi hết hạn. |
| B2-C1 · Quyền khi xe chuyển nơi | test_transfer_same_ids_no_history_or_replay_leak dùng hai đơn vị trùng mã xe, tên tài khoản và khóa gửi | Xe đã chuyển không nhận báo mới hoặc trả lại kết quả ghi cũ. Khi còn quyền lịch sử, người báo vẫn xem được phiếu cũ. Khi rút quyền trả 404. Nơi nhận chưa có lịch sử, tạo phiếu riêng. Mỗi quản lý chỉ thấy đúng một phiếu tại nơi mình. |
| B2-C1/C2 · Phân công đồng thời | test_two_managers_assign_same_version dùng hai quản lý, hai kỹ thuật viên, cùng phiên bản 1 | Một phản hồi 200, một 409 STALE. Đúng một sự kiện ASSIGN và một kết quả phân công ở phiên bản 2, kể cả sau gửi lại. Kiểm tra khóa ngoại sạch. Lặp riêng 10 lần, đạt cả 10. |
| B2-C2 · Phiên và phản hồi lỗi | test_disabled_session_cannot_replay_or_read khóa tài khoản sau khi báo thành công | Đọc phiên, đọc lịch sử, gửi lại và tạo mới đều nhận 401 INACTIVE với bốn mã yêu cầu khác nhau. Số phiếu, sự kiện và kết quả ghi đều giữ ở một. |
| B2-C2 · Backend | [OpenAPI 0.1.3](../../specs/B2_OPENAPI.json), test_lifecycle, test_reassignment_between_pages_and_replay và [ảnh tự tạo](../../../tests/test_photos.py) | 8 đường dẫn, 10 ví dụ. Kiểm tra bên gọi với phản hồi HTTP thật tại máy. Thiếu trường trả 400, sai quyền 403, ngoài phạm vi 404, phiên bản cũ 409. Gửi lại đúng khóa không nhân đôi. Phân trang xét lại quyền. |
| B1 liên quan · Nghiệp vụ | [21 ví dụ bản 1](../../specs/B1_CASES.json), T04–T06 và [mô phỏng B0](../../specs/B0_DESIGN.md) | 21/21 ví dụ và 24/24 H2 draft.2. T05c trước giao 403/403, sau giao 200/409 và đúng một lần đóng. Kế thừa ghi nhận 7 kịch bản B0, không chạy lại trình duyệt trong đợt này. |

Chạy từ gốc V2 bằng python -B -m unittest discover -s tests, python -B docs/specs/check_examples.py và python -B docs/specs/B2_h2_review.py draft.2. Đạt 45/45 bài V2, Ruff đạt. Ba bài mới mô phỏng thay đổi dữ liệu mẫu trong SQLite giữa các lần gọi. Chưa xây chức năng điều chuyển, khóa tài khoản thật, xác thực vận hành, dịch vụ PostgreSQL hay nhập nhiều đợt. Không kết luận tương thích toàn bộ V1 khi H1 chưa đủ và H3 chưa xuất.

**Kết luận ngày 12/12/2026.** Astra rà soát độc lập và chạy lại 45/45 V2, 21 mẫu B1, 10 ví dụ API và 24/24 H2. [Biên bản](acceptance/reviewer-fast.json) có 7 mục đạt và 1 không áp dụng. Mức INVOKED cho các mục đã chạy. Không phát hiện lỗi cản trở. Orchestrator ghi VERIFIED cho B2-C1 và B2-C2 theo đúng tiêu chí gốc. Các luật độc lập liên quan của B1 đủ cho hai tiêu chí này. Không thay đổi trạng thái toàn B1, quyền cài đặt, triển khai hoặc kết luận phát hành.
