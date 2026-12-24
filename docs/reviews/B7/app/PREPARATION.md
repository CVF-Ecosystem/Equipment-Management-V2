# B7 · Rà độc lập trước khi làm Checklist giờ máy trong ứng dụng

24/12/2026 · Opus 5.6, người rà độc lập · [Quy tắc](../../../specs/B7_APP.md) · [Phạm vi](../../../work_orders/B7_APP_LOCAL.md)

Đã đối chiếu W01–W06 với lộ trình, thiết kế và quyết định B7, K01–K09, K06b, N1–N5, J11–J14, B5, V01–V04, mã trong `platform/b7`, `platform/b3` và các bài thử liên quan tại 882c803. Đủ 24 tiêu chí, 29 bằng chứng ghim khớp, chỉ chọn B6-C2 và B7-C1. Kiểm tra trước giao đạt 6/7, còn thiếu ghi nhận quyền cho lượt này (`ACT_ACTION_MISSING`).

Cách làm được chọn:

- Sổ gốc chỉ thêm, kèm trạng thái đã tính lưu trong cùng giao dịch. Không tính lại toàn sổ mỗi lần ghi.
- Ứng dụng nạp thẳng `platform/b7` khi chạy, không chép quy tắc, không cài gói. Đã thử cách nạp này trên bản sao có cùng cách xếp thư mục.

Số đo trên bản sao ngoài dự án, chỉ phần tính, một xe 5 năm, 3.652 lượt:

| Cách | Kỳ mở | Kỳ chốt |
|---|---|---|
| Tính lại toàn sổ | 134 giây | 404 giây, chốt mỗi tháng |
| Nạp trạng thái, ghi một lượt, lưu lại | khoảng 0,2 giây | 0,3–0,5 giây, chốt hết |
| Cỡ trạng thái | 1,4 MB | 4,7 MB |

Máy có việc khác chạy cùng lúc nên chỉ dùng để chọn cách làm. Chưa đo PostgreSQL và đường qua mạng nội bộ của máy. Mức 1 giây trong W03 phải đo lại trên ứng dụng thật.

Bản thử của phần thêm vào `platform/b7` đạt 95 ca cũ ở hai múi giờ. 11.071 thao tác ngẫu nhiên cho cùng trạng thái khi lưu rồi nạp sau từng bước và khi chạy lại sổ. Bản thử này không phải mã đã nhận, người thực hiện phải tự viết bài thử và được rà lại.

Đã sửa trong đặc tả:

- W05: lịch đại tu có chu kỳ giờ cũng chờ xác nhận, nếu không sẽ không bao giờ báo đến hạn theo đồng hồ mới. Giữ ngày hoàn tất, chu kỳ và hạn tháng theo J12, K08.
- W05: dấu thay lúc trước 06 giờ hiện bị bỏ qua trong phép tính, nay phải có tác dụng. Làm rõ dấu giữa ngày, dấu trong kỳ đã chốt, dấu trong nhóm trùng giờ và chỉ số dùng để xác nhận.
- W06: mỗi lần xe ở một nơi là một sổ, để không cộng giờ qua lúc xe vắng.
- W04: quản lý đọc được lượt đã ghi. Định nghĩa xe cần đối soát theo việc còn làm được.
- W01: quyền xét ở cả lúc phát sinh và lúc nhận. 80 ô quyền sau khi bỏ 8 ô đổi nguồn.
- Theo mã phần 2: hiện tên, giữ thực đơn khi chưa rõ kết quả, số tổng quan cùng ảnh chụp, không mất nháp khi đổi mục, giới hạn phần được sửa trong bài cũ.
- Bằng chứng có số và mốc giờ chính xác.

Còn lại, đã ghi trong đặc tả: chọn nguồn theo xe là quyết định đã duyệt nhưng chưa làm trong phần này, cùng nhập ngoài, K03, K04 và N1. Vì vậy B7-C1 vẫn mở. Các điều có dấu (GĐ) chờ chủ dự án chỉnh khi dùng thật. Hai điều hỏi chủ dự án khi thử cuối: người hết quyền trên xe có được xem lại lượt cũ của mình không, và bộ câu hỏi thật của từng nơi.

Giới hạn: chỉ rà tài liệu, mã và phần tính trên bản sao. Chưa chạy bài thử ứng dụng, PostgreSQL, Chrome hay kiểm tra workspace.

Quyết định: chấp nhận W01–W06 theo đặc tả đã sửa, hai chặng, thực hiện sau khi ghi nhận quyền và kiểm tra đạt 7/7. Không đóng B6, B7 hay sản phẩm.
