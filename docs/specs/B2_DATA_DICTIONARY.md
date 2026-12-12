# V2 · Từ điển dữ liệu B2 và chính sách lưu

Ngày 12/12/2026 · [Lược đồ SQLite](B2_SCHEMA.sql) · [API 0.1.3](B2_OPENAPI.json) · [Đối chiếu H2](../reviews/B2/h2-draft2/results.txt)

## Quyết định của chủ dự án

Mỗi đơn vị được chọn thời hạn lưu khi cài đặt. Bảng dưới là giá trị ban đầu đã thống nhất. Đến hạn phải cảnh báo, đưa ra đối soát và chờ người có thẩm quyền quyết định. Không tự xóa. Các mốc tính cho lưu trữ dài hạn là đề xuất thiết kế, chưa có tác vụ thực thi.

| Nhóm | Mặc định | Mốc tính và cách xử lý |
|---|---|---|
| Phiếu sửa chữa đã đóng | 10 năm | Từ lúc đóng. Phiếu mở không có hạn này. |
| Lịch sử bảo trì | Suốt vòng đời thiết bị | Đưa ra rà soát khi kết thúc vòng đời. Chuyển đơn vị không đồng nghĩa với thanh lý. |
| Ảnh đã gắn | 5 năm | Đề xuất tính từ khi gắn. Cần bổ sung thời điểm gắn trước khi lập lịch. |
| Ảnh nháp và gửi lại | 24 giờ | Từ lúc ghi thành công lần đầu của từng thao tác. Đúng hạn thì ngừng dùng nháp hoặc gửi lại, giữ khóa và lịch sử. |
| Nhật ký thao tác | 3 năm | Từ thời điểm phát sinh. Không cắt chuỗi sự kiện đang làm bằng chứng cho phiếu còn lưu. |
| Bản sao lưu | 30 ngày | Đề xuất tính từ lúc hoàn tất bản sao. Kiểm tra khả năng phục hồi trước khi đưa ra quyết định. |

**Khi các mốc chồng nhau.** Đề xuất giữ đủ bằng chứng cho thời hạn dài hơn nếu một bản ghi thuộc nhiều nhóm. Ảnh đến hạn 5 năm không làm mất phiếu 10 năm. Không xóa khóa chống trùng hoặc xóa sự kiện để dọn dữ liệu. Khi khôi phục, sử dụng thời điểm gốc. Mỗi cấu hình cần ghi đơn vị, phiên bản, ngày hiệu lực và người duyệt. Cần đối soát chính sách của đơn vị trước khi dùng thật.

**Đã chạy ở V2.** Máy chủ mẫu tính 24 giờ bằng 86.400.000 mili giây. Không có chức năng cấu hình lúc cài, cảnh báo theo năm, dọn dữ liệu hay xóa tự động. Ảnh nháp và phiếu có hai đồng hồ riêng. Ảnh gắn thành công trước hạn vẫn thuộc phiếu. Cột thời hạn cho phép NULL để thử tình huống không đặt hạn, mặc định HTTP hiện là 24 giờ.

## Cách đọc

Mẫu dùng một cơ sở dữ liệu SQLite riêng, không có cột khách hàng. Phạm vi địa điểm lấy từ phiên. Giá trị thời gian có đuôi `_ms` là mili giây từ mốc Unix theo UTC. Mốc ngày nghiệp vụ của mẫu theo Asia/Ho_Chi_Minh, khoảng đầu bao gồm và cuối loại trừ. Các mã dạng TEXT giữ nguyên số 0 đầu và phân biệt hoa thường. TEXT là chuỗi, INTEGER là số nguyên, BLOB là dãy byte. Dấu ? cho phép NULL. Số sau PK là vị trí trong khóa chính, dấu – là trường ngoài khóa. Kiểm tra tại API và ràng buộc của SQL được phân biệt dưới đây.

## Các trường đã có trong SQLite

| Bảng | Trường | Kiểu | Khóa | Ý nghĩa và quy tắc |
|---|---|---|---|---|
| site | id | TEXT | PK1 | Mã địa điểm. |
| site | name | TEXT | – | Tên hiển thị địa điểm. |
| member | site | TEXT | PK1 | Địa điểm của tài khoản. |
| member | id | TEXT | PK2 | Mã tài khoản tại địa điểm. |
| member | employee | TEXT | – | Mã nhân sự riêng, duy nhất trong địa điểm. |
| member | role | TEXT | – | OPERATOR báo hỏng, MANAGER phân công, TECH xử lý. |
| member | active | INTEGER | – | 1 đang hoạt động, 0 ngừng hoạt động. Mặc định 1. |
| equipment | site | TEXT | PK1 | Địa điểm quản lý. |
| equipment | id | TEXT | PK2 | Mã thiết bị nội bộ tại địa điểm. |
| equipment | code | TEXT | – | Mã hiển thị duy nhất trong địa điểm. Không dùng tên xe làm khóa. |
| equipment | lifecycle | TEXT | – | ACTIVE, TRANSFERRED hoặc RETIRED. Chỉ ACTIVE được báo hỏng. |
| operator_equipment | site | TEXT | PK1 | Địa điểm chung. |
| operator_equipment | actor | TEXT | PK2 | Người vận hành được giao xe. |
| operator_equipment | equipment | TEXT | PK3 | Mã xe được phép xem và báo hỏng. Không dùng để phân công người sửa. |
| repair | site | TEXT | PK1 | Địa điểm mở phiếu. |
| repair | id | TEXT | PK2 | Mã phiếu do máy chủ tạo. |
| repair | equipment | TEXT | – | Xe phát sinh hỏng. |
| repair | reporter | TEXT | – | Tài khoản báo hỏng đang hoạt động lúc tạo. |
| repair | assignee | TEXT? | – | Kỹ thuật viên nhận sửa, trống trước khi giao. |
| repair | description | TEXT | – | Mô tả lỗi, API nhận 1–500 ký tự có nội dung. |
| repair | state | TEXT | – | REPORTED → ASSIGNED → CLOSED, không đóng khi chưa giao. |
| repair | version | INTEGER | – | Phiên bản V2 bắt đầu từ 1 và tăng 1 sau mỗi thay đổi thành công. |
| repair | opened_ms | INTEGER | – | Lúc mở phiếu. |
| repair | closed_ms | INTEGER? | – | Lúc đóng, không trước lúc mở. Trống nếu chưa đóng. |
| repair | work | TEXT? | – | Công việc đã làm, chỉ có khi đóng. API nhận 1–500 ký tự có nội dung. |
| photo | site | TEXT | PK1 | Địa điểm tiếp nhận ảnh. |
| photo | id | TEXT | PK2 | Mã ảnh do máy chủ cấp. |
| photo | owner | TEXT | – | Tài khoản gửi ảnh. |
| photo | repair_id | TEXT? | – | Trống khi là nháp, có mã phiếu sau khi gắn. |
| photo | digest | TEXT | – | SHA-256 dạng 64 chữ số thập lục phân thường. Bản thử thông tin ảnh chấp nhận giá trị mẫu. |
| photo | retry_until_ms | INTEGER? | – | Hạn dùng nháp và gửi lại ảnh. Không phải thời điểm xóa. |
| photo_blob | site | TEXT | PK1 | Địa điểm của ảnh. |
| photo_blob | photo_id | TEXT | PK2 | Mã ảnh đã ghi thông tin. |
| photo_blob | content | BLOB | – | 1–65.536 byte trong bài thử. API chỉ nhận tập con PNG tự tạo. |
| event | site | TEXT | PK1 | Địa điểm ghi sự kiện. |
| event | repair_id | TEXT | PK2 | Phiếu liên quan. |
| event | version | INTEGER | PK3 | Phiên bản phiếu sau thao tác. |
| event | actor | TEXT | – | Tài khoản thực hiện. |
| event | action | TEXT | – | REPORT, ASSIGN hoặc CLOSE. SQL còn cho phép CONVERT, API chưa triển khai. |
| event | occurred_ms | INTEGER | – | Thời điểm ghi sự kiện. SQL chặn cập nhật và xóa trực tiếp. |
| request_result | site | TEXT | PK1 | Địa điểm của yêu cầu. |
| request_result | actor | TEXT | PK2 | Người gửi yêu cầu. |
| request_result | operation | TEXT | PK3 | Thao tác report, assign hoặc close. |
| request_result | request_key | TEXT | PK4 | Khóa gửi lại, API dùng 1–80 chữ cái ASCII, số, gạch ngang hoặc gạch dưới. |
| request_result | fingerprint | TEXT | – | API tính SHA-256 từ đường dẫn và dữ liệu JSON sắp khóa. |
| request_result | repair_id | TEXT | – | Phiếu đã ghi. |
| request_result | version | INTEGER | – | Phiên bản của sự kiện tương ứng. |
| request_result | response | TEXT | – | Kết quả JSON gốc để trả lại khi còn hạn và còn quyền. |
| request_result | retry_until_ms | INTEGER? | – | Hạn gửi lại tính từ lần thành công, độc lập với ảnh. |
| photo_retry | site | TEXT | PK1 | Địa điểm nhận ảnh. |
| photo_retry | actor | TEXT | PK2 | Người gửi ảnh. API kiểm tra cùng chủ ảnh. |
| photo_retry | request_key | TEXT | PK3 | Khóa gửi lại dành cho ảnh. |
| photo_retry | photo_id | TEXT | – | Mã ảnh cũ cần trả khi nội dung trùng và còn hạn. |

## Ràng buộc duy nhất ngoài khóa chính

| Bảng | Cặp cột |
|---|---|
| equipment | site,code |
| member | site,employee |

## Liên kết bắt buộc khi khóa ngoại được bật

Các cột trong cùng một hàng dưới đây tạo thành một liên kết ghép, theo đúng thứ tự. Khi trường tùy chọn trống, chưa yêu cầu có bản ghi đích. Kết nối ứng dụng phải bật kiểm tra khóa ngoại.

| Bảng nguồn | Cột nguồn | Bảng đích | Cột đích |
|---|---|---|---|
| member | site | site | id |
| equipment | site | site | id |
| operator_equipment | site,actor | member | site,id |
| operator_equipment | site,equipment | equipment | site,id |
| repair | site,equipment | equipment | site,id |
| repair | site,reporter | member | site,id |
| repair | site,assignee | member | site,id |
| photo | site,owner | member | site,id |
| photo | site,repair_id | repair | site,id |
| photo_blob | site,photo_id | photo | site,id |
| event | site,repair_id | repair | site,id |
| event | site,actor | member | site,id |
| request_result | site,actor | member | site,id |
| request_result | site,repair_id,version | event | site,repair_id,version |
| photo_retry | site,actor | member | site,id |
| photo_retry | site,photo_id | photo | site,id |

## Đối chiếu H2-V1-20261212-01 bản 0.1.0-draft.2

| Bảng H2 | Ánh xạ ở mẫu V2 | Phần còn thiếu trước nhập thật |
|---|---|---|
| site | site_id → site.id, label → site.name | Chốt mã địa điểm giữa hai phía. |
| asset, assignment | asset_id và site_id tại thời điểm phát sinh → equipment.id và equipment.site trong bài thử | Đã thử khoảng hiệu lực trong [6 bảng riêng](B2_SOURCE_MAPPING.md). Không tự ghép bằng tên hoặc code. |
| fault | Mẫu chỉ có repair.description | Thiếu danh mục lỗi theo fault_id. |
| repair | repair_id dùng để tìm bản nguồn. Máy chủ V2 tự cấp repair.id. start_at và end_at quy đổi sang UTC | Đã thử h2_ticket trong bộ nhớ, không suy ra kỹ thuật viên từ đơn vị quản lý xe. |
| repair_history, origin | event giữ diễn biến V2. T05c giữ phiên bản nguồn 1 trong khi phiên bản V2 tăng tới 3 | h2_origin và h2_revision lưu riêng xuất xứ và phiên bản trong bài thử. Giữ riêng hai dãy phiên bản. |
| request | request_key → khóa gửi lại. V2 bổ sung actor trong phạm vi khóa | Nguồn mẫu giới hạn 64 ký tự, V2 cho 80. Không tự rút ngắn mã hoặc giả định danh tính người gửi. |
| reading | Đối chiếu giờ dạng thập phân 3 chữ số lẻ, ngưỡng lớn hơn 25 giờ | Chưa có bảng chỉ số và nguồn nhập B7. |
| question, submission, answer | Kiểm tra mã mẫu, phiên bản và câu trả lời trống trong bộ đối chứng | Chưa có bộ nhập Checklist, bảng lưu và vị trí đồng bộ dùng thật. |

H1 chưa giao đủ, H3 chưa có gói xuất. Việc đối chiếu 24 ca không thay cho kiểm tra chuyển dữ liệu. [Phạm vi thử](../reviews/B2/RESULT.md) · [Kiểm tra từ điển](../../tests/test_dictionary.py)

## Hồ sơ cấu hình mẫu

[Bản mặc định 1](B2_RETENTION_DEFAULTS.json) là dữ liệu đặc tả cho bộ cài tương lai. Hai mục draftPhoto và requestRetry dùng cùng mốc 24 giờ. Trường reviewRequired yêu cầu xét duyệt khi đến hạn, automaticDeletion phải tắt. Bản thử chưa nạp tệp này vào dịch vụ. Các bài kiểm tra so giá trị mẫu với quyết định và thời hạn mặc định trong mã.
