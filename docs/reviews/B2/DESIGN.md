# V2 · Đánh giá độc lập thiết kế B1 và B2

Ngày 12/12/2026. Người đánh giá độc lập Sol, được giao rà soát thiết kế tại máy trong [handoff](../../../CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md). Phạm vi gồm B1-C1, B2-C1 và B2-C2 theo [roadmap V2](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md). Dự án ghim CVF Core `0daaeb87f48f6599177a0a0b7b35ae61cf378623`, profile `1.4.0`, chính sách `CORE_ONLY` và nguồn thực thi `PINNED_CORE`.

## Kết luận

Có đủ căn cứ để chuẩn bị một lượt kiểm chứng tích hợp cục bộ cho ba tiêu chí đã chọn. Giới hạn lượt thử ở dữ liệu tự tạo, SQLite dạng tệp và HTTP qua `127.0.0.1` trên cổng tạm, bằng thư viện chuẩn Python. Giới hạn này độc lập với các quyết định còn mở ở B0-C2 và B5-C1 theo bảng dưới đây. Hồ sơ này xác nhận hướng kiểm chứng và các giới hạn thiết kế. Lệnh thực thi cụ thể vẫn cần đối chiếu phạm vi, ràng buộc theo đúng tệp và chạy kiểm tra trước giao việc bằng Core đã ghim.

| Điểm còn mở | Căn cứ độc lập | Khi nào cần xét lại |
|---|---|---|
| B0-C2, quyền tiếp nhận và phân phối tài sản | Dùng ca, tài khoản, thiết bị và tệp mẫu tự tạo trong V2. SQLite và HTTP có sẵn trong thư viện chuẩn Python. Phép thử không đọc kho V1 hoặc Original và không dùng H1, H2, H3, thư viện cài thêm, hình ảnh thật, workbook hay cấu hình cũ. | Trước khi nhập tài sản, cài phụ thuộc ngoài hoặc thử với dữ liệu có nguồn khác. Tuyên bố tương thích V1 cần đối chiếu riêng. |
| B5-C1, phương thức xác thực và chính sách nhân sự | Máy chủ ánh xạ bộ phiên cố định do bài thử tạo thành người dùng, vai trò, địa điểm và thiết bị mẫu. Người gọi không chọn vai trò hoặc địa điểm bằng dữ liệu gửi. Nhờ vậy có thể kiểm thử quyền đọc, quyền ghi, hết hiệu lực và phân công qua HTTP mà không phụ thuộc nhà cung cấp định danh. | Trước khi có đăng nhập hoặc cấp, thu hồi phiên thật, tài khoản thật, công bố chính sách vai trò hay đưa dịch vụ ra ngoài máy thử. |

Một tiến trình thử chỉ lắng nghe ở `127.0.0.1`, dùng DB và bản sao trong thư mục bỏ được dưới gốc V2. Dọn tệp thử, đóng kết nối và dừng tiến trình sau chạy. Tắt mọi kết nối đi ra, tích hợp Google, gửi thông báo, công bố, triển khai và truy cập môi trường thật. Định danh phiên chỉ là dữ liệu tổng hợp phục vụ bài thử. Danh sách điểm cuối và lớp quyền cụ thể thuộc hồ sơ giao việc.

## Bằng chứng đã xem và các điểm cần xử lý

Chạy lại `python -B docs/specs/check_examples.py` từ gốc V2. 18 ví dụ nghiệp vụ, 10 ca dữ liệu hợp đồng và tám điểm cuối được đối chiếu. SQLite trong RAM từ chối tám thao tác sai, hoàn nguyên khi ghi nhật ký lỗi, cho đúng một kết quả đóng trong hai thao tác cùng phiên bản và đọc lại bản sao trong RAM. Bộ kiểm tra hiện hữu dùng `jsonschema` để đọc các lược đồ thành phần. Lượt kiểm chứng mới dùng thư viện chuẩn Python và cần kiểm tra hành vi thật qua HTTP. [Thiết kế B1–B2](../../specs/B1_B2_CONTRACT.md) · [Bộ kiểm chứng hiện hữu](../../specs/check_examples.py)

| Tiêu chí | Phát hiện độc lập | Đối chứng cần có trong lượt thử mới |
|---|---|---|
| B1-C1 | H01 phát sinh `ValueError` khi không có lượt đủ điều kiện sau 06:00. Nhánh hiệu số phát sinh `TypeError` khi thiếu mốc cuối. Bộ mẫu hiện hành chưa bắt hai trường hợp. | Ghi rõ cách biểu diễn thiếu mốc. Thử mốc trước, đúng và sau 06:00, thiếu từng đầu, reset, đúng 25 và vượt 25 giờ. Giữ đáp án qua năm và các đối chứng cũ. |
| B2-C1 | SQLite hiện cho phép chèn trực tiếp phiếu `ASSIGNED` với kỹ thuật viên ngừng hoạt động và không có sự kiện. Các kiểm tra hiện có chứng minh một số ràng buộc dữ liệu và tác dụng của giao dịch mẫu. | Thử qua ứng dụng để xác nhận mỗi lệnh hợp lệ ghi phiếu, sự kiện và kết quả gửi lại trong một giao dịch. Thử từ chối sai vai trò, sai người được giao, ngừng hoạt động, sai địa điểm và phiên bản cũ. Ghi phạm vi bảo đảm của lớp ứng dụng và của lược đồ. Thử khởi động lại với cùng tệp SQLite và khôi phục sang tệp sạch. |
| B2-C2 | `POST /photos` yêu cầu `Idempotency-Key`, còn `request_result` buộc tham chiếu phiên bản sự kiện sửa chữa. Thử lưu kết quả ảnh nháp trước khi có phiếu bị từ chối bởi khóa ngoại. Kiểm tra hiện hành cũng chưa chạy HTTP, quyền đọc hay gửi lại qua API. | Nếu có tải ảnh trong phạm vi, sửa mô hình lưu kết quả ảnh nháp và thử gửi lại độc lập với phiếu. Nếu chưa có, ghi điểm cuối ảnh cùng điều kiện chưa được kiểm chứng trong hồ sơ. Dùng hai địa điểm và ba vai trò mẫu để kiểm tra báo hỏng, phân công, đóng, đọc lịch sử, đọc chéo bị chặn, gửi lại cùng nội dung, thay nội dung cùng khóa và hai yêu cầu cùng phiên bản. Quan sát mã HTTP cùng trạng thái sau từng lần. |

Nguồn đối chiếu trực tiếp của các phát hiện gồm [ví dụ nghiệp vụ](../../specs/B1_CASES.json), [lược đồ SQLite](../../specs/B2_SCHEMA.sql), [OpenAPI](../../specs/B2_OPENAPI.json) và [bản mô phỏng B0](../../specs/B0_DESIGN.md).

## Giới hạn nghiệm thu

Kết quả khi chạy xong chỉ áp dụng cho các quy tắc, điểm cuối và dữ liệu được thử. Mỗi trường hợp cần ghi phiên bản, lệnh, đầu vào, kết quả, số lần ghi và trạng thái sau khởi động lại hoặc phục hồi khi liên quan. B0-C2 về tài sản, B5-C1 về định danh và các tiêu chí phát hành vẫn theo hồ sơ roadmap. B3-C1 còn đòi hỏi chốt bộ công nghệ và kiểm chứng từ checkout sạch với web, API, cơ sở dữ liệu, kho tệp và tác vụ nền. Hồ sơ này chưa có bằng chứng cho các phần đó hoặc cho hành vi quản trị AI qua nhà cung cấp thật.
