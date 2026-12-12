# B2 · Đối chiếu tiêu chí và hướng thử B3 ngày 12/12/2026

[Tiêu chí gốc](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Bằng chứng từng đợt](RESULT.md) · [Từ điển và chính sách lưu](../../specs/B2_DATA_DICTIONARY.md)

## Phạm vi có bằng chứng

| Tiêu chí | Đã kiểm tra trên mẫu | Phần còn lại và nơi xử lý |
|---|---|---|
| B2-C1 · Cấu trúc, đơn vị và lịch sử | Tạo mới SQLite, đối chiếu 10 bảng, 53 trường, khóa chính, kiểu, tính bắt buộc, 16 liên kết và 2 khóa duy nhất ngoài khóa chính. Thời gian UTC theo mili giây, phân ngày theo giờ Việt Nam. Thử duy trì lịch sử khi thu hồi quyền và thanh lý. | Đã thử [6 bảng riêng](../../specs/B2_SOURCE_MAPPING.md) cho mã nguồn, lịch sử điều chuyển và phiên bản. B10 kiểm tra khóa qua nhiều đợt khi có H3. Bảng SQLite không bao phủ hết 12 bảng H2. |
| B2-C1 · Toàn vẹn và lưu trữ | Thử trùng, liên kết thiếu, giao dịch lỗi, ghi đồng thời, hạn 24 giờ, khôi phục cơ sở dữ liệu và ảnh mẫu. Đã ghi mặc định cho từng đơn vị và kiểm tra tệp mẫu. | Nhóm dữ liệu tách hạn sử dụng khỏi hạn xét lưu. Nhóm cài đặt đưa lựa chọn vào B9-C1. Nhóm vận hành thử khôi phục cả cấu hình và tệp ở B9-C2. Chưa có tác vụ cảnh báo chạy thật. |
| B2-C2 · Hợp đồng | OpenAPI 0.1.3 có tám đường dẫn. Bảy đường dẫn JSON và một đường nhận PNG tự tạo đã thử qua HTTP tại máy. Gửi lại, thiếu trường, sai quyền, sai phiên bản, phân trang, lỗi và phục hồi có bài thử. | Nhóm API giữ các bài kiểm tra làm đối chứng khi chuyển sang NestJS. Cần chọn định dạng và dung lượng ảnh điện thoại ở đợt thử được phép. Không lấy 64 KiB làm giới hạn sử dụng thật. |
| B2-C1/C2 và đầu vào B7 | 24 ca H2 bản 2 khớp, T05c tách trước và sau phân công. | Nhóm tích hợp giữ riêng phiên bản nguồn và V2. H1 chưa đủ, H3 chưa có, không xác nhận nhập vận hành. |

**Kết luận hiện tại.** Có thể dùng mẫu làm đối chứng cho thiết kế tiếp theo. Giữ B2 mở cho đến khi rà soát phần dữ liệu còn thiếu và có quyết định nghiệm thu theo phạm vi. Chưa chạy nền tảng B3 trên máy sạch.

## Hướng B3 đã chọn

Chủ dự án chọn máy chủ nội bộ, giao diện React với TypeScript và Vite, dịch vụ NestJS qua REST theo OpenAPI và PostgreSQL. Dự kiến thử Docker Compose, kho tệp riêng và tác vụ nền. PWA và IndexedDB dành cho thử ngoại tuyến B6-C3. Giữ Python và SQLite cho đối chứng. Không có quyết định mua dịch vụ, cài gói hoặc chuyển dữ liệu.

1. Nhóm nền tảng lập danh sách thành phần, phiên bản và điều kiện máy đích trước khi cài. Đã tìm thấy lệnh node, npm, docker trên máy hiện tại. Không thấy psql trên đường dẫn lệnh. Chưa kiểm tra dịch vụ Docker hay PostgreSQL đang chạy.
2. Khi được giao B3, dựng từ kho sạch bằng cấu hình mẫu. Kiểm tra thiếu cấu hình bắt buộc phải ngừng khởi động. Tách môi trường, kiểm tra sức khỏe và bám mã yêu cầu giữa các thành phần.
3. Ghi, đọc, giao, đóng phiếu, lưu ảnh và xử lý một tác vụ nền trên mẫu. Thử tranh chấp, khởi động lại, sao lưu và phục hồi cả PostgreSQL, tệp và cấu hình. Đối chiếu kết quả với B2, gồm 24 giờ và hai nhánh T05c.
4. Ghi riêng kết quả trên máy sạch, lỗi còn mở và giới hạn. Chỉ đánh giá B3-C1 từ lần chạy đó. Chưa cài đặt, phát hành hay triển khai trong đợt này.

## Đánh giá lại ngày 12/12/2026 trước kế hoạch B3

| Điều kiện | Bằng chứng kiểm tra lại | Quyết định và người xử lý |
|---|---|---|
| B0-C3 và B1-C1 | [7 kịch bản](../../specs/B0_DESIGN.md) có kết quả trước đây. Đợt này chạy lại [21 đáp án](../../specs/B1_CASES.json) cùng T01–T06. | Dùng luật độc lập cho thử phiếu. Nhóm nghiệp vụ cần đối chiếu H1 khi V1 giao đủ, chưa khẳng định tương thích. |
| B2-C1 | [Lược đồ](../../specs/B2_SCHEMA.sql), [từ điển](../../specs/B2_DATA_DICTIONARY.md), [lịch sử và nguồn](../../specs/B2_SOURCE_MAPPING.md). Kiểm tra lại 8 lần ghi sai bị chặn, hoàn tác, hai người ghi, một lần đóng, khôi phục. | Đủ làm đối chứng cho phiếu mẫu. Trước khi kết luận toàn tiêu chí, nhóm dữ liệu cần chốt phạm vi khóa cho các nhóm H2 còn thiếu, đặc biệt mã lỗi, chỉ số và Checklist. Việc nhập nhiều đợt thuộc B10. |
| B2-C2 | [OpenAPI 0.1.3](../../specs/B2_OPENAPI.json), [bên gọi và nhận](../../../tests/test_b2.py), [ảnh](../../../tests/test_photos.py). 10 mẫu trên 8 đường dẫn. Trước giao T05c trả 403 hai lần, sau giao trả 200 rồi 409. | Đủ đối chứng phần HTTP mẫu. Nhóm API giữ nguyên quyền, đối chiếu lại từ ứng dụng web khi thử B3. Chưa đánh giá đăng nhập thật hoặc ảnh thiết bị. |
| B3-C1 | Máy có lệnh Node, npm, Docker. Không tìm thấy psql trong đường dẫn lệnh. Kho chưa có HEAD. | Chưa chạy. Nhóm nền tảng cần nguồn có phiên bản để dựng lại, kiểm kê thư viện và xác minh môi trường sạch. Không suy ra dịch vụ đang chạy từ tên lệnh. |

Tổng cộng 36/36 bài V2, Ruff đạt, H2 draft.2 khớp 24/24. Dùng kết quả làm mốc so sánh. Giữ nguyên đánh giá của từng nhóm, chưa đóng B2 hoặc giao triển khai B3.

## Cập nhật sau khi lưu mốc Git đầu tiên

Kho đã có phiên bản 787ebf9 và nhật ký ea818e9 trên main. Chưa dựng lại trên máy sạch. Đánh giá bên trên phản ánh thời điểm trước hai commit này.

B2-C1 đã bổ sung [đối chiếu khóa ngoài phiếu](../../specs/B2_SOURCE_MAPPING.md) cho loại lỗi, chỉ số, yêu cầu và Checklist. Sáu bài mới đưa tổng số lên 42/42. Một mã sự kiện có thể dùng ở hai bảng khác nhau. Một câu trả lời phải thuộc đúng mẫu và phiên bản khi nộp. Không suy ra người gửi. Đã thử một bản chụp, còn kiểm tra liên đợt ở B10.

Trước khi kết luận B2-C1/C2, nhóm dữ liệu và API rà lại kết quả theo tiêu chí gốc, gồm phạm vi các luật B1 liên quan, quyền sau điều chuyển, giao dịch, phiên bản và phản hồi lỗi. Tách phần đã thử khỏi phần cần chạy với PostgreSQL ở B3. Chưa giao triển khai B3.

## Kết luận theo tiêu chí ngày 12/12/2026

Kết luận này cập nhật các nhận định tạm thời ở trên. [Bằng chứng, phiên bản và kết quả đối chiếu độc lập](RESULT.md) · [Ba bài thử bổ sung](../../../tests/test_b2.py).

| Tiêu chí | Quyết định | Phạm vi và việc kế tiếp |
|---|---|---|
| B2-C1 | VERIFIED | Mô hình dữ liệu, khóa nguồn H2 bản 2, lịch sử, chính sách lưu, giao dịch và quyền giữa hai đơn vị đạt trên mẫu. Kiến trúc dữ liệu kiểm chứng lại khi chuyển sang PostgreSQL ở B3. B10 kiểm tra nhiều đợt xuất. |
| B2-C2 | VERIFIED | Hợp đồng OpenAPI 0.1.3 và các lần gọi HTTP tại máy đạt, gồm tranh chấp khi giao và đóng. Backend dùng làm đối chứng khi thử NestJS ở B3. |

Tổng cộng 45/45 bài V2. Căn cứ B1 là luật độc lập và đáp án mẫu cho phần liên quan. Thiếu H1 giới hạn xác nhận tương thích V1. B3-C1 vẫn chưa chạy. Trước khi giao, rà nguồn và quyền dùng từng thành phần, giới hạn phiên giả, môi trường thử và quyền tải, cài đặt. Không suy ra quyền triển khai từ kết quả B2.
