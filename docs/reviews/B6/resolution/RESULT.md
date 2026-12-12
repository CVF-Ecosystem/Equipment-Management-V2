# B6-C3 · Lưu riêng kết quả đối soát

13/12/2026 · [Ca thử](../../../specs/B6_RESOLUTION.md) · [Phạm vi](../../../work_orders/B6_RESOLUTION_LOCAL.md) tại fecdaf0 · [Bàn giao](returned/worker-return.json)

Chủ dự án chọn người tạo đánh dấu đã đối soát, lý do bắt buộc, mã phiếu tùy chọn, giữ bản riêng, không tự xóa hoặc gửi lại. Chạy resolution_lab.trial() trên bản dựng chung Node 24.19.0, Chrome và PostgreSQL 16.14 tại 127.0.0.1. Lượt d9a9b88240dc dùng hai nháp và hai cửa sổ nhúng cùng nguồn trên máy thử, rộng 390 và 1200 px.

- D17 · A-NV01 tạo hai nháp. Chỉ sau khi đổi xe cho A-NV02 và phát hiện mất quyền mới hiện nút ghi kết quả. Lý do chỉ có khoảng trắng bị chặn, Quay lại không thay đổi nháp.
- D18 · Khi chặn mạng lúc xác nhận, không có bản đối soát mới và lý do vẫn còn trong ô nhập. Có mạng thì kiểm tra phiên và lưu. Cửa sổ đang giữ phiên bản cũ không thể ghi đè. Sau Cập nhật thấy đúng lý do đã lưu.
- D19 · Hai bản được tách khỏi danh sách chờ. Một bản có mã tự ghi kèm chú thích chưa xác minh, một bản không có mã. Cả hai giữ lý do ban đầu và không có nút gửi, sửa hoặc xóa. Người mới không thấy các bản này. Sau đăng nhập lại người tạo đọc được cả hai.
- D20 · Không tràn ngang, kho nháp có hai bản mã hóa với trường bên ngoài giữ nguyên. Cơ sở dữ liệu có hai chủ kho, không có phiếu, sự kiện, kết quả yêu cầu, ảnh hay tác vụ. Kiểm tra nhật ký đạt.

Mã nguồn giữ nguyên trạng thái review để bản cũ không gửi lại. Giữ nội dung, ảnh mẫu và thời điểm tạo, bổ sung thời điểm đối soát theo đồng hồ máy. Chưa thử trình duyệt phiên bản cũ, hai thiết bị thật hay đồng bộ liên máy. Máy chủ thử không lưu kết quả đối soát. Dừng lượt thử thì mất khả năng mở lại bằng khóa của lượt đó.

D01–D04 ff1c53953318 và 184567c94594, D05–D08 7b7f0216d2de, D13–D16 17e3b49ecb10 đều đạt. Python 45/45, B1 21 ví dụ, API 10 ví dụ. H2-V1-20261212-01 draft.2 T01–T06 khớp 24/24. Không đổi API, SQL, B5, T05, H1, H3 hoặc V1. Kiểm tra quy trình INVOKED theo biên nhận, không kết luận về điều khiển AI. Frontend và API giữ B6-C3 mở. Không phát hành hoặc triển khai.

## Kiểm tra bổ sung của nhóm thực hiện

Sau rà độc lập, chạy lại bài thử bằng biến thể trong bộ nhớ. Trong hàm page, mỗi khung được gắn vào một trang cấp cao riêng do window.open mở trên about:blank cùng nguồn và đóng khi kết thúc. Chrome chặn lần đầu 413efc698306. Với --disable-popup-blocking chỉ trên tiến trình Chrome ẩn và hồ sơ thử riêng, e0835e51aa7c đạt 0|0|0|0|0. Không đổi trình duyệt cá nhân hoặc mã đã rà. Đây là các ngữ cảnh duyệt cấp cao riêng, không xác định Chrome hiển thị chúng dưới dạng thẻ hay cửa sổ. Rà độc lập áp dụng cho bài thử gốc.
