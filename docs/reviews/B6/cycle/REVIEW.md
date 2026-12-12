# B6-C2 · Rà độc lập lịch bảo dưỡng và đại tu

13/12/2026 · [Phạm vi](../../../work_orders/B6_CYCLE_LOCAL.md) · [Ca thử](../../../specs/B6_CYCLE.md) · [Sau sửa](updated/worker-return.json) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_CYCLE_LOCAL implementation team
Reviewer: b6review

Đối chiếu 13 tệp từ 1c4354c đến cây 9593c0a9d02b4f9c099eb8c412cd03e2cd5a94fe. Chạy độc lập trial('api') và trial('web') từ tests/b5/cycle_lab.py trong tiến trình riêng với bản biên dịch sẵn. PostgreSQL 16.14 tại máy. Lượt 6d3f903cb53f và a9794155653a đạt các ca ban đầu.

## Phát hiện và kiểm tra lại

Sau khi đóng, mã phiếu trong liên kết hiện tại đã được xóa đúng nhưng màn hình lịch sử cũng hiển thị mất mã. Người rà sửa riêng eventValues trong platform/b3/web/cycle/main.tsx để đọc mã phiếu lưu ở sự kiện hoàn tất. Nhóm thực hiện thêm ca Chrome xem lại lịch sử sau đóng và ca thay đồng hồ lần hai với chỉ số cao hơn. Chỉ ba tệp thay đổi. Chạy lại độc lập trên cây f8a46c304f617c8e0a73abe7d8714aff97c5c04a, API 43ce553c0610 và Chrome 4b6f3764f3ba đạt.

- J11 · Chỉ quản lý đúng nơi được ghi. Chuẩn hóa tên phân hệ, chặn trùng cùng xe và loại việc kể cả khi đổi mô tả. Giữ độc lập giữa hai nơi và giữa bảo dưỡng với đại tu.
- J12 · Thử chỉ số thiếu, giảm, thay hai lần, số thập phân, đúng mốc giờ và cuối tháng. Sau khởi động lại, dữ liệu khớp. Lượt bổ sung 8aa51407a436 thay đồng hồ lần hai từ 6 sang 400. Nhập 401 vẫn yêu cầu xác nhận. Khi đã chạy 60 trong kỳ 100 giờ, xác nhận tại 401 cho mốc 441. Cảnh báo tháng giữ suốt lượt thử.
- J13 · Chặn gắn trùng, đổi chu kỳ và chuyển loại khi đang làm. Vẫn ghi nhật ký và gia hạn. Đóng phiếu khác không đổi lịch. Hoàn tất đại tu sau nửa đêm Việt Nam chỉ cập nhật một lần, hạn ngày kế tiếp 03/12/2027. Giờ chờ xác nhận. Không đặt lại lịch bảo dưỡng.
- J14 · Đối chiếu lịch sử, người và phiên bản, truy cập sau điều chuyển, gắn đồng thời với đóng và gửi lại trước, đúng mốc 24 giờ. Chrome 1200 và 390 px kiểm tra mất phản hồi, gửi lại không trùng, khóa đổi kỳ, lịch sử lần thứ bảy có mã phiếu vừa đóng và cảnh báo chờ xác nhận giờ.

Đề nghị nhận riêng J11–J14 trên mẫu tại máy cùng [kết quả chạy lại](RESULT.md) B6-C1, J01–J10, Python và H2. Nhóm bảo trì giữ B6-C2 mở cho cấu hình theo nhóm xe, nhập theo lô và kiểm chứng nhiều thiết bị. Chưa đối chiếu lịch với V1, chưa kết luận về sử dụng tại hiện trường hoặc phát hành.
