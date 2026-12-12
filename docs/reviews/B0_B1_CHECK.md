# B0-C3 và B1-C1 · Căn cứ thử độc lập

Ngày 12/12/2026 · Nguồn f538b6b · [Tiêu chí](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md)

## B0-C3 · Thiết kế và hành trình

[Thiết kế](../specs/B0_DESIGN.md) giữ ví dụ POST, ranh giới web, API, nhật ký, ảnh và khôi phục. [Đích thử đã chọn](../specs/B3_PLATFORM.md) là máy cô lập, web React dùng chung, NestJS theo hợp đồng B2 và PostgreSQL để thử giao dịch. Thay đề xuất ban đầu bằng hai đơn vị giả để phát hiện lẫn dữ liệu.

Chạy lại script gốc của [mô phỏng](../specs/B0_PREVIEW.html) tại máy bằng Node 24.19.0 với phần tử DOM tối thiểu trong bộ nhớ. Kiểm tra chọn ca, chuyển bước, nội dung nhật ký, số phiếu mở và làm lại. Bảy ca có lần lượt 4, 5, 5, 5, 5, 3, 2 bước. Số phiếu mở cuối ca là 1, 1, 1, 1, 2, 2, 1. Đúng các dấu hiệu đóng, gửi lại không nhân đôi, 403, 409, còn P03, 409 khi đổi nội dung và lệch danh mục. Sau làm lại còn một phiếu, nhật ký rỗng. Kế thừa kiểm tra Chrome đã ghi tại B0, lần này chưa đo lại bố cục. Không dùng mô phỏng làm bằng chứng giao dịch.

## B1-C1 · Ma trận cho bộ quy tắc độc lập phiên bản 1

Nguồn kỳ vọng là [hợp đồng](../specs/B1_B2_CONTRACT.md), [đáp án](../specs/B1_CASES.json) và [kết quả tích hợp B2](B2/RESULT.md). ID dưới đây ghép với phiên bản 1 của bộ ví dụ. Dữ liệu giả, ngày UTC+7, khoảng tính gồm đầu và loại cuối. Không tự bổ sung mốc thiếu.

| ID | Trước và điều kiện | Sau hoặc ngoại lệ | Bằng chứng |
|---|---|---|---|
| H01–H08 | Xét lượt hợp lệ đầu từ 06 giờ và hai chỉ số hợp lệ gần nhất | Thiếu hoặc giảm trả rỗng có lý do. Chỉ trên 25 giờ mới rà soát | Ví dụ giờ và chênh lệch |
| R01–R05 | Khoảng qua năm và các bản cùng khóa | Chia 240 và 180 phút. Trùng nội dung tính một, khác nội dung đối soát cả hai thứ tự | Ví dụ thời lượng và gộp |
| R06–R07 | Đổi loại phiếu đang giao hoặc đã đóng | Giữ ID, thêm sự kiện với phiếu đang giao. Từ chối phiếu đã đóng | Quy tắc giả định V2, chưa có API chuyển loại |
| M01–M04 | Thanh lý, chuyển đi, có hoặc hết phiếu mở | Giữ lịch sử theo quyền. Hết phiếu vẫn cần xét điều kiện vận hành | Ví dụ tình trạng và phép thử điều chuyển B2 |
| C01–C02 | Trống trong hoặc ngoài câu hỏi | Đánh dấu trong câu hỏi, bỏ qua ngoài câu hỏi | Ví dụ Checklist |
| T05, T05b | Chưa có phiếu, người vận hành có quyền. Gửi lại cùng khóa trong 24 giờ | REPORTED phiên bản 1. Cùng nội dung trả lại kết quả, khác nội dung 409. Đúng hạn phải đối soát | H2 bản 2 và kiểm tra gửi lại B2 |
| T05c, ASSIGN | REPORTED 1, quản lý đúng đơn vị giao kỹ thuật viên hoạt động | ASSIGNED 2. Hai lần giao cùng phiên bản chỉ một thành công | test_two_managers_assign_same_version |
| T05c, CLOSE | ASSIGNED 2, đúng người nhận | CLOSED 3. Trước giao 403, hai lần đóng cùng phiên bản chỉ một thành công, lần còn lại 409 | test_lifecycle và H2 bản 2 |

Chạy python -B docs/specs/check_examples.py tại gốc V2 đạt 21/21 ví dụ và 10 ví dụ API. Đối chiếu thêm [45 bài V2 và 24 ca H2](B2/RESULT.md). Nhóm nghiệp vụ giữ trách nhiệm đối chiếu lại khi H1 đầy đủ. Chưa xác nhận tương thích toàn bộ V1 hoặc chuyển đổi H3.
