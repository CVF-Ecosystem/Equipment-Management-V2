# B6-C2 · Nhật ký ngày, tồn đọng và hoàn thành nhiều phiếu

13/12/2026 · [Roadmap](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [B1–B2](B1_B2_CONTRACT.md) · [Quyền B5](B5_IDENTITY.md) · [Luồng B6](B6_FLOW.md)

## Quy tắc B1 bổ sung bản 1

Kế thừa 0d5b3a6, chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chỉ Chrome và PostgreSQL trên máy hiện tại với dữ liệu tự tạo, không cài gói, đọc tệp người dùng, bật camera, nâng workspace hoặc triển khai. Không kết luận về điều khiển AI.

- J01 · Tồn đọng gồm phiếu REPORTED và ASSIGNED trong phạm vi được xem, không suy đoán quá hạn từ tuổi phiếu. Quản lý xem tại nơi mình, kỹ thuật chỉ xem việc được giao trên xe hoạt động. Sắp theo giờ mở cũ trước, cùng giờ theo mã. Có thể trở lại danh sách gồm phiếu đã đóng. Không thay số liệu toàn nơi khi lọc.
- J02 · Kỹ thuật viên đang được giao thêm nội dung công việc trong ngày cho phiếu ASSIGNED. Lưu giờ máy chủ UTC mili giây, hiển thị ngày giờ Việt Nam. Nội dung theo giới hạn 500 ký tự của B3. Không nhận tên người, nơi hay thời gian từ máy khách. Cho nhiều ghi chú độc lập cùng ngày, không ghi đè. Quản lý và kỹ thuật có quyền xem theo J01, kể cả khi phiếu hoàn tất trong phạm vi đang xem. Không mở quyền cho vận hành hoặc quản trị.
- J03 · Lưu riêng nhật ký chỉ thêm, không dịch chuyển phiên bản 1/2/3 của phiếu. Kiểm tra quyền trước khi trả kết quả cũ. Khóa theo nơi, người và yêu cầu. Cùng khóa, cùng phiếu và nội dung trả cùng kết quả trong 24 giờ, kể cả khi vừa đóng nếu còn quyền đọc. Từ đúng 24 giờ hoặc đổi nội dung phải đối soát. Cấm ghi mới sau khi đóng. Khóa hàng phiếu khi ghi để không chen sau thao tác đóng. Hết phiên phải dọn màn hình.
- J04 · Kết thúc nhiều phiếu là thao tác trên một tập phiếu đã chọn rõ ràng, mỗi phiếu có nội dung xử lý và khóa riêng. Giả định thử theo từng phiếu độc lập để giữ luồng B6-C1. Dùng lại POST /v1/repairs/:id/close. Công khai từng kết quả, kể cả lỗi. Nếu mất phản hồi, giữ nguyên khóa và nội dung trong trang để gửi lại phần chưa rõ. Không gửi lại phần đã thành công. Không tự đóng phiếu ngoài lựa chọn hoặc do người khác phụ trách. Thử xung đột khi phiên khác đã đóng một phiếu. Giữ M03–M04 khi còn hoặc hết phiếu.

## Quyết định ngày 13/12 và hai nhóm tính toán độc lập

Chủ dự án chốt quản lý tại nơi phụ trách lập kế hoạch, chuyển loại và điều chỉnh chu kỳ, bắt buộc lý do và lịch sử. Kỹ thuật viên ghi nhật ký, hoàn thành việc được giao. R06 giữ mã, R07 chặn chuyển loại phiếu đóng. Lượt này chỉ mở thao tác nhật ký và hoàn thành. J05–J06 kiểm tra hàm thuần TypeScript, chưa ghi kế hoạch, thay đổi hạn hoặc cấp thêm quyền.

- J05 · Đã được phép đọc riêng docs/decisions/V1_EXTENSION_RULES.md trong V1. H1-V1-20261212-01 phần gia hạn 1.0.0, SHA-256 eaedc486b6522050e94f6b0166c0e209bced80227ef81982311c6604eec54349 khớp nhật ký. B0-C2 chỉ dùng quy tắc được chủ dự án cho phép và ví dụ tự dựng, không nhập mã hay phân phối tệp gốc. Không đọc thêm nguồn. Đầu vào đã lọc theo kỳ và quyền, giờ là UTC mili giây an toàn hoặc ISO có múi giờ, ngày địa phương Việt Nam. Bảy trường mã phiếu, mã gia hạn, lúc ghi, hạn cũ, hạn mới, số lần, lý do. Cùng phiếu và mã chỉ gộp bản trùng hoàn toàn sau chuẩn hóa thời điểm và số nguyên dương an toàn dạng số hoặc chuỗi chữ số. Lý do khác phải đối soát. Khác mã giữ nguyên. Thiếu mã, ngày ghi hoặc hạn mới không đọc được, cùng mã mâu thuẫn thì giữ phiếu và lịch sử, gắn Cần đối soát. Chọn giờ mới nhất, chỉ dùng số thứ tự khi trùng giờ mới nhất. Tranh hạng thiếu số, số không hợp lệ hoặc lặp thì đối soát. Chưa gia hạn giữ hạn gốc. Không chấm đúng trễ khi đối soát, để trống hạn và số lần chưa xác minh. Tách số phiếu có dòng gia hạn và số phiếu cần đối soát. Không động vào giờ sửa. Kiểm tra ngày 07/08 lúc 09 giờ, lần 1 đến 10/08, lần 2 đến 11/08, đảo thứ tự và bản lặp. Thử hai phiếu, thiếu trường, khác giờ, số không hợp lệ và xung đột. Chưa nối báo cáo, CSV, bộ nhớ hoặc dữ liệu thật.
- J06 · Theo quyết định chủ dự án, tính từ ngày và số giờ hoàn tất thực tế, mốc giờ hoặc tháng nào đến trước thì báo đến hạn, tính cả đúng mốc. Khi thay đồng hồ, thiếu hoặc giảm chỉ số, yêu cầu xác nhận phần giờ, không xóa cảnh báo đã đến theo tháng. Giả định thử ngày địa phương YYYY-MM-DD, rơi vào ngày không tồn tại thì lấy cuối tháng đích. Thử năm nhuận, vượt năm, chỉ giờ, chỉ tháng, cả hai, đầu vào sai, mất mốc và thay đồng hồ. Không áp chu kỳ mặc định cho nhóm thiết bị.

## Giao tiếp và bằng chứng

Cài thêm journal.sql sau life.sql trên cơ sở dữ liệu thử riêng. Trong GET /v2/workshop bổ sung openedMs dạng số và notes theo từng phiếu khi có bảng mới. Mỗi ghi chú gồm id, actor, atMs dạng số, text. Thứ tự tăng theo thời điểm và thứ tự ghi. Các lượt B6-C1 chưa cài bảng mới vẫn hoạt động. POST /v2/journal nhận {repairId,text} và Idempotency-Key, trả 201 khi ghi, 200 khi gửi lại cùng kết quả {id,actor,atMs,text}. Lỗi 400 đầu vào, 401 thiếu phiên, 403 sai quyền, 404 ngoài nơi, 409 trạng thái hoặc khóa xung đột. Tái sử dụng thành phần hiện có và trang /flow/index.html. Mẫu hữu hạn, chưa lưu nháp qua tải lại.

| Ca | Kết quả phải thấy trên dữ liệu tự tạo |
|---|---|
| J01 | Ba phiếu cùng xe, hai người được giao và một phiếu chờ. Chỉ thấy đúng phạm vi, thứ tự và số còn mở. Chrome 390 px và máy tính lọc rồi xem lại lịch sử. |
| J02 | Hai dòng cùng ngày, một dòng qua nửa đêm Việt Nam. Từ chối thiếu phiên, sai vai, sai nơi, sai người, nội dung trống và chèn thông tin người ghi. Đối chiếu người, giờ và nội dung thực trong PostgreSQL. |
| J03 | Hai lần ghi đồng thời cùng khóa chỉ có một dòng. Thử đổi nội dung, gửi lại trước và đúng hạn, ghi cùng lúc với đóng, kiểm tra quyền sau bàn giao. Thử lại khi mất phản hồi trên Chrome. |
| J04 | Hai phiếu được chọn, phiếu khác để mở. Thử mất phản hồi sau ghi, xung đột một dòng, kết quả từng phiếu, trạng thái xe, lịch sử và sự kiện. Một sự kiện đóng mỗi phiếu. Kiểm tra lại B6-C1, Python và H2. |

Giữ H1–H3 và T01–T06. Không đổi giờ máy, báo cáo qua năm hay định dạng xuất. T05 và T05c kiểm tra theo quyền hiện hành. Chỉ nhận J01–J06 sau rà độc lập. Nhóm bảo trì giữ phần còn lại B6-C2 gồm kế hoạch, đột xuất, chuyển loại, gia hạn, đại tu, mốc giờ hoặc tháng, đồng hồ thay, chỉnh chu kỳ, nhập trùng và kế hoạch đang mở. Không dùng kết quả này để đóng B6-C2 hoặc xác nhận tương thích V1.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_JOURNAL_LOCAL.md --receipt-dir docs/reviews/B6/journal/checked --phase pre-dispatch
~~~
