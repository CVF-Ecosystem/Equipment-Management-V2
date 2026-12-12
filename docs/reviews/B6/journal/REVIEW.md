# B6-C2 · Rà độc lập nhật ký và hoàn thành nhiều phiếu

13/12/2026 · [Ca thử](../../../specs/B6_JOURNAL.md) · [Kết quả thực hiện](RESULT.md) · [Sau sửa](updated/worker-return.json) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_JOURNAL_LOCAL implementation team
Reviewer: b6review

Đã đối chiếu 11 tệp thay đổi từ 583e090 đến cây 5482b77f9c6dc4e1023847392a9a9d3c30f32369. Chạy độc lập python -B tests/b5/journal_lab.py với Node 24.19.0 và PostgreSQL 16.14. API aaa873c52aa6 và Chrome 9c8ec568eb23 đạt. Không sửa ứng dụng hay bộ thử.

## Phát hiện và thử lại

Bản đầu đếm cả phiếu ẩn khi lọc tồn đọng, có thể giữ chi tiết và lựa chọn cũ sau khi phiếu đóng. Nút gửi lại còn phụ thuộc danh sách có dữ liệu. Nhóm thực hiện bổ sung ca thử và sửa hai tệp tại 300cb7388085a247145856197a755f5cf194cfc5. Đọc mã xác nhận danh sách lựa chọn được lọc theo việc còn được giao sau tải lại, kết quả chưa rõ giữ riêng và không phụ thuộc danh sách còn phiếu. Chưa mô phỏng riêng trường hợp mất toàn bộ quyền xem trong lúc chờ gửi lại.

Chạy lại trial('web') từ journal_lab.py trên bản đã biên dịch sau sửa, lượt 555e40a25c3b. Chrome đạt 5|13|13|0|0, kiểm tra nhật ký máy chủ đạt, mã thoát 0.

- J01 · Đúng thứ tự cũ trước. Kỹ thuật còn 0 việc, không hiện chi tiết phiếu ẩn. Quản lý còn 1 phiếu chờ, toàn nơi 1 mở, 4 đóng, 2 xe.
- J02 · Hai dòng cùng giờ và dòng qua nửa đêm Việt Nam đúng người, ngày, nội dung. Thiếu phiên, sai nơi, sai người, sai vai trò, nội dung trống, quá dài hoặc tự điền người và giờ bị chặn.
- J03 · Ghi đồng thời cùng khóa chỉ lưu một dòng. Gửi lại trước 24 giờ một mili giây được nhận, đúng 24 giờ bị từ chối. Thử ghi cùng lúc đóng, mất phản hồi, quyền sau chuyển xe và lịch sử quản lý.
- J04 · Gửi lại riêng phiếu chưa rõ, không lặp phiếu thành công. Xung đột với phiên khác không cản phiếu độc lập. Bốn lần đóng riêng biệt, một ghi chú, phiếu ngoài lựa chọn còn mở, xe vẫn OPEN.
- J05–J06 · node --test tests/b5/maintenance-rules.test.cjs đạt 11/11. Đã rà quy tắc ưu tiên thời điểm, thứ tự khi hòa, gộp trùng, đối soát, mốc giờ và tháng từ lúc hoàn thành, năm nhuận, ngày cuối tháng và số thập phân. Đồng hồ thiếu hoặc thay cần xác nhận, vẫn báo khi đến hạn tháng.

Đề nghị nhận riêng J01–J06 trong phạm vi mẫu tại máy, kèm kết quả chạy lại B6-C1, Python và H2 của nhóm thực hiện. J05–J06 mới kiểm tra cách tính độc lập. Nhóm bảo trì giữ B6-C2 mở cho kế hoạch, đổi loại, gia hạn, đại tu, đồng hồ và lịch thực tế. Chưa xác nhận tương thích V1, thiết bị thật, lưu nháp sau tải lại hoặc phát hành.
