# V2 · Quy tắc, dữ liệu và giao tiếp phiên bản 0.1

Ngày 12/12/2026 · [Bản mô phỏng](B0_PREVIEW.html) · [Ca đầu tiên](B0_DESIGN.md) · [Tiêu chí](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md)

## B1 · Dữ liệu chuẩn tổng hợp

[Bộ 21 ví dụ](B1_CASES.json) phiên bản 1 cụ thể hóa T01–T06. Quy ước lấy ngày địa phương Asia/Ho_Chi_Minh, khoảng đầu đóng cuối mở. Dữ liệu thật lưu thời điểm UTC theo mili giây. Giữ độ chính xác đến lúc hiển thị. Chưa có xác nhận tương thích dữ liệu bản cũ.

| ID | Điều kiện | Kết quả và ngoại lệ |
|---|---|---|
| H01, H06–H07 | Nhiều lượt cùng ngày | Lượt hợp lệ đầu từ 06 giờ. Thiếu lượt thì để thiếu. |
| H02–H05, H08 | Hai mốc hợp lệ gần nhất | Giờ bằng hiệu hai chỉ số, không chia trung bình khi cách ngày. Đúng 25 giờ không cảnh báo, lớn hơn cần rà. Giảm số hoặc thiếu đầu trả rỗng kèm lý do. |
| R01–R02 | Qua năm | Cắt theo ngày, tính phút. Đoạn mẫu có 240 phút ngày trước, 180 phút ngày sau. |
| R03–R05 | Nhiều nguồn | Cùng khóa và cùng nội dung tính một lần. Khác nội dung thì đối soát. Khác khóa giữ cả hai. |
| R06–R07 | Chuyển loại | Giả định giữ mã phiếu đang giao, ghi sự kiện thay đổi. Từ chối với phiếu đã đóng. Chưa đưa thao tác này vào API đầu tiên. |
| M01–M04 | Thanh lý, chuyển đi, còn phiếu | Giữ lịch sử theo quyền. Loại tài sản đã rời khỏi hiệu suất hiện tại. Hết phiếu mở vẫn cần kiểm tra điều kiện vận hành. |
| C01–C02 | Câu trả lời chỉ có khoảng trắng | Đánh dấu trong vùng câu hỏi. Bỏ qua ngoài vùng. |

## B2 · Mô hình thử

[Lược đồ SQL](B2_SCHEMA.sql) dùng SQLite trong RAM để thử ràng buộc với công cụ có sẵn. Chưa chốt hệ quản trị triển khai. Đối chiếu riêng độ cô lập, khóa và sao lưu nếu chuyển sang PostgreSQL.

| Dữ liệu | Khóa và phạm vi | Bất biến |
|---|---|---|
| site, member | Mã địa điểm và mã tài khoản. employee là mã nhân sự tách khỏi tài khoản | Máy chủ kiểm tra phiên, trạng thái hoạt động, phân công và quyền ở mỗi yêu cầu. Mẫu chỉ có một vai trò mỗi tài khoản tại mỗi địa điểm. |
| equipment | site và id ổn định, code duy nhất trong địa điểm | Đối chiếu H2 bằng khóa nguồn và mã ổn định, không dùng tên hiển thị. Mã trùng khác nơi không được tự gộp. |
| repair | site và id, liên kết người báo, thiết bị, người nhận | REPORTED phiên bản 1 → ASSIGNED 2 → CLOSED 3. Cập nhật theo phiên bản mong đợi và tăng một lần. Giới hạn luồng đầu. |
| photo | site, id, owner, mã băm nội dung và phiếu tùy chọn | Chỉ gắn ảnh đã xác nhận quyền. Không dùng tên tệp khách gửi làm đường dẫn. |
| event | site, phiếu và phiên bản | Chỉ thêm. Lưu cùng giao dịch với phiếu và kết quả lệnh. |
| photo_blob | site, photo_id, content | Mỗi cặp địa điểm và mã ảnh nhận tối đa một nội dung PNG trong bản thử. Ghi và phục hồi cùng photo và photo_retry. |
| photo_retry | site, actor, request_key, photo_id | Giữ mã ảnh đã cấp. Thời hạn sử dụng lấy từ photo.retry_until_ms. Không gia hạn khi gửi lại. |
| request_result | site, người gửi, thao tác, khóa yêu cầu | Dấu nội dung bao gồm tài nguyên đích. Cùng khóa khác nội dung trả 409. Thử lại sau mất phản hồi trả kết quả đã ghi sau khi kiểm tra quyền. |

Không xóa dữ liệu lịch sử tự động. Chủ dự án chốt 24 giờ dùng nháp và gửi lại. [Từ điển B2 và chính sách lưu](B2_DATA_DICTIONARY.md) ghi các mặc định dài hạn để từng đơn vị chọn lúc cài. Bài thử SQL dùng bộ nhớ, bài thử HTTP dùng tệp SQLite tạm trong V2. Các khóa ngoại ghép chặn liên kết chéo, chưa thay thế phân quyền đọc tại API.

## B2 · Giao tiếp

**T05 · Quyết định ngày 12/12/2026.** Chủ dự án chọn 24 giờ để gửi lại phiếu và dùng ảnh nháp. Máy chủ thử mặc định áp dụng 24 giờ. Máy chủ ghi mốc hết hạn bằng mili giây UTC cho từng lần ghi thành công đầu tiên. Ảnh nháp và phiếu tính từ hai thời điểm riêng. Gửi lại không gia hạn. Khi đã gắn, ảnh thuộc lịch sử phiếu. Hạn nháp không làm mất liên kết hoặc rút ngắn hạn gửi lại phiếu.

Trước mốc, cùng khóa và nội dung trả kết quả cũ. Từ đúng mốc, trả 409 RETRY_EXPIRED và giữ khóa để đối soát. Không tự đổi mã để gửi mới. Ảnh nháp hết hạn không gắn được, trả 409 PHOTO_UNAVAILABLE như ảnh thiếu. Giữ nguyên cả giao dịch nếu một ảnh không dùng được. Phục hồi phải giữ hạn cũ. Không dùng khoảng gửi lại làm thời hạn xóa dữ liệu. Chưa chốt chính sách thực tế hoặc triển khai hàng đợi ngoại tuyến.

[OpenAPI 3.1](B2_OPENAPI.json) dùng đường dẫn tương đối /v1. Giao diện không truyền site để tự chọn phạm vi. Danh sách mặc định 25 dòng, tối đa 100, sắp xếp theo thời điểm giảm dần và mã để ổn định. Con trỏ phải gắn với phạm vi lọc và phiên. Bản thử đề xuất phiên bearer, chưa chốt nhà cung cấp định danh.

| Vai trò | Đọc | Ghi |
|---|---|---|
| Người vận hành | Phiên, thiết bị được giao và lịch sử được phép | Đưa ảnh vào vùng tạm, tạo phiếu |
| Quản lý | Thiết bị, phiếu, tổng hợp tại nơi phụ trách | Phân công kỹ thuật viên đang hoạt động cùng nơi |
| Kỹ thuật viên | Phiếu được giao và lịch sử liên quan | Ghi kết quả khi đóng đúng phiếu đã nhận |

Trả 400 khi thiếu dữ liệu, 401 với phiên hết hạn, 403 khi sai vai trò, 404 khi ngoài phạm vi tài nguyên, 409 khi xung đột. Khi mất phản hồi giữ nguyên khóa gửi. Không tự ghi đè nếu máy chủ trả về phiên bản mới. Tệp sai loại hay vượt hạn mức nhận 415 hoặc 413. Các chính sách này cần thử ở máy chủ khi triển khai.

## Bằng chứng và giới hạn

Chạy `python -B docs/specs/check_examples.py` từ gốc V2 với Python có sqlite3 và jsonschema. Đã chạy hai lượt. Ban đầu mỗi lượt đối chiếu 18 ví dụ, 10 dữ liệu hợp lệ hoặc sai, tham chiếu nội bộ và tám đường dẫn. SQLite từ rỗng từ chối tám thao tác sai. Lỗi khi thêm nhật ký hoàn nguyên cập nhật phiếu. Hai kết nối tranh cùng phiên bản ghi đúng một lần đóng. Bản sao trong RAM đọc lại được phiên bản 3 và ba sự kiện.

## Lịch sử kiểm chứng HTTP ban đầu ngày 12/12/2026 trước B2_PHOTO

Chạy `python -B -m unittest discover -s tests -v` ở gốc V2. Chỉ dùng thư viện chuẩn Python với SQLite hỗ trợ STRICT. [Bộ thử](../../tests/test_b2.py) khởi chạy [máy chủ thử](../../backend/local_contract.py) tại 127.0.0.1 trên cổng tạm, tạo dữ liệu dưới .cvf/runtime và tự dọn sau khi chạy. Lệnh kiểm tra ví dụ riêng cần thêm jsonschema.

Sau rà soát độc lập, các ca H06–H08 bổ sung trường hợp trước 06 giờ, đúng 06 giờ và thiếu mốc cuối. Không có lượt hợp lệ trả null. 21 ví dụ đều chạy đạt. SQL chặn tạo phiếu trực tiếp ở trạng thái đã giao và từ chối kỹ thuật viên không hoạt động. Lớp HTTP ghi phiếu, nhật ký và kết quả thử lại trong cùng giao dịch. Không dùng SQL trực tiếp để thay lớp xử lý quyền.

Ba bài tích hợp kiểm tra bảy đường dẫn nghiệp vụ, hai địa điểm, các phiên giả lập, hoàn nguyên khi thiếu ảnh, hai người gửi cùng phiên bản, đọc lại từ tệp cũ và tệp phục hồi. Điểm cuối thử riêng /v1/test/photo-metadata chỉ nhận mã băm giả. Bảng photo_retry tách khỏi phiếu để kiểm tra gửi lại trước khi tạo phiếu. Tại lần kiểm tra ban đầu chưa triển khai tải ảnh nhị phân. Kết quả mới ở mục B2_PHOTO bên dưới. Sau đánh giá, con trỏ phân trang gắn với phiên, vai trò, địa điểm và đường dẫn trong bộ nhớ máy chủ. Bảng operator_equipment giới hạn danh sách, lịch sử và báo hỏng theo xe đã giao. Đã thử từ chối xe Y chưa giao trong cùng địa điểm và từ chối dùng lại con trỏ ở phiên khác hoặc đường dẫn khác. Chưa kiểm chứng xác thực thật, đọc toàn bộ dữ liệu qua trình xác thực OpenAPI, khởi động lại hệ điều hành hoặc triển khai B3.

## B2 · Bản mô tả API 0.1.1 ngày 12/12/2026

Cả bốn thao tác ghi dùng chung RetryKey trong [OpenAPI](B2_OPENAPI.json). Mã Idempotency-Key dài từ 1 đến 80 ký tự, gồm chữ cái ASCII, chữ số, dấu gạch dưới và gạch ngang. Phân biệt chữ hoa và chữ thường. Ví dụ report-1 hợp lệ, report.1 bị từ chối. Bản 0.1.1 ghi rõ giới hạn mà máy chủ thử đã áp dụng. Không đổi mã thiết bị, khóa nguồn H2 hay nội dung lưu trữ.

T05 kiểm tra hai lần gửi đồng thời cùng mã nhận một kết quả tạo mới và một kết quả gửi lại. Hai mã khác nhau nhận hai phiếu riêng. Sau khi mở lại, mỗi mã trả đúng phiếu cũ. Đối với ảnh, chỉ kiểm tra mô tả tiêu đề và điểm thử thông tin ảnh, chưa tải tệp.

T04 dùng hai bản mẫu cùng mã và cùng giờ bắt đầu. Hai bản giống nhau tính một lần, được 180 phút ngày 01/01. Nếu giờ kết thúc khác nhau, cả hai thứ tự đọc đều cần đối soát, chưa lấy số phút. Đây là đối chứng trong bộ ví dụ V2, chưa phải bộ nhập dữ liệu V1.

## B2 · Đọc tiếp danh sách khi dữ liệu thay đổi ngày 12/12/2026

Lịch sử phiếu theo thời điểm mở giảm dần rồi mã phiếu tăng dần. Danh sách xe theo mã hiển thị rồi mã thiết bị tăng dần. Máy chủ ghi nhớ cặp giá trị cuối trang trong phiên, kiểm tra lại quyền mỗi lượt và lấy tối đa số dòng yêu cầu cộng một để xác định còn trang sau. Không trả thời điểm nội bộ trong phản hồi phiếu. Phiếu mới đứng trước điểm đọc tiếp xuất hiện khi mở lại trang đầu. Đây là danh sách đang thay đổi, chưa bảo đảm ảnh chụp cố định khi mã sắp xếp bị sửa. Các mã đọc tiếp cũ hết hiệu lực sau khi khởi động lại máy chủ thử.

Bản thử giữ tối đa 128 mã đọc tiếp gần nhất theo thứ tự cấp trong mỗi phiên mẫu đã cấu hình khi khởi động. Đây là giả định thử nghiệm, chưa ấn định cho vận hành. Đủ số lượng thì bỏ mã cấp sớm nhất của riêng phiên đó. Mã bị loại trả 400 CURSOR, bên gọi đọc lại từ trang đầu. Việc bỏ mã không xóa phiếu, xe hoặc kết quả gửi lại.

## B2 · Bản mô tả API 0.1.2 ngày 12/12/2026

Bảy đường dẫn JSON chỉ nhận tham số truy vấn đã khai báo. Hai danh sách nhận limit và cursor, mỗi tên tối đa một lần. Không truyền site để chọn đơn vị. Yêu cầu ghi dùng đúng một tiêu đề Idempotency-Key. Mã trong đường dẫn, equipmentId, attachmentIds và assignee dùng 1–80 chữ cái ASCII, chữ số, gạch dưới hoặc gạch ngang. Mã sai cú pháp nhận 400, mã hợp lệ không tìm thấy nhận 404 sau khi kiểm tra quyền. Riêng ảnh đính kèm có mã hợp lệ nhưng không tìm thấy hoặc không thể gắn vào phiếu thì trả 409 PHOTO_UNAVAILABLE. Không đổi quy tắc khóa nguồn H2.

Giới hạn nội dung JSON của bản thử là 16.384 byte. Sai kiểu nội dung trả 415, vượt giới hạn trả 413, JSON thiếu dấu đóng trả 400. Không ghi phiếu, sự kiện hay khóa thành công khi từ chối. Không áp dụng giới hạn này cho tệp. Chưa triển khai tải tệp.

## B2_PHOTO · Bản mô tả API 0.1.3 ngày 12/12/2026

Bật binary=True riêng trong máy chủ thử để nhận POST /v1/photos, tắt đường thử thông tin ảnh trong chế độ này. [Phạm vi giới hạn](../decisions/B2_PHOTO_SCOPE.md). Ảnh mẫu có đúng một khối IDAT, có thể có một khối tEXt Sample phục vụ thử giới hạn. Mỗi ảnh lưu dưới dạng byte trong photo_blob và liên kết bằng địa điểm cùng mã ảnh. Không lưu tên tệp. So mã băm trước khi gắn, không chấp nhận bản ghi chỉ có thông tin ảnh. Tối đa 5 ảnh mỗi phiếu. Cùng khóa nhưng nội dung khác trả 409 KEY_REUSED. Không tự xóa khi quá hạn. Bản thử không có giao diện hoặc kho ảnh dùng thật.
