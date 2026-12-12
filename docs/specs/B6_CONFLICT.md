# B6-C1/C3 · Hai phiên xử lý phiếu và nháp sau đổi người

13/12/2026 · Tiếp [G01–G04](B6_DEVICE.md) và [G05–G08](B6_LINKED.md). Chuẩn bị P02 và P04 trên cùng máy. Giữ luật F04–F05, F10–F13 và D13–D20. Chỉ thêm bài thử trong tests/b5.

1. G09. Hai phiên quản lý đăng nhập riêng mở cùng phiên bản một phiếu, chọn hai kỹ thuật viên khác nhau rồi cùng phân công. Chỉ một lần được ghi, phiên còn lại phải thấy yêu cầu tải lại và lấy đúng kết quả.
2. G10. Hai phiên của kỹ thuật viên được giao cùng hoàn thành với nội dung khác nhau sau nửa đêm giờ Việt Nam. Chỉ một lần ghi, phiên còn lại thấy xung đột. Đối chiếu người, nội dung, lịch sử, số phút, ảnh và số phiếu. Khác đơn vị không được thấy phiếu.
3. G11. Người vận hành lưu nháp tại hồ sơ hiện trường. Đổi người phụ trách xe qua dịch vụ mẫu khi đã đóng Chrome. Mở lại, người mới không thấy nháp, người cũ không gửi được và phải đối soát.
4. G12. Người tạo ghi lý do và mã tham chiếu. Mở lại kiểm tra bản lưu chỉ đọc. Cùng người trên hồ sơ văn phòng và người khác trên hồ sơ hiện trường đều không thấy bản lưu. Không tăng số phiếu, sự kiện hoặc ảnh trên máy chủ.

Dùng Chrome hai hồ sơ trên cùng địa chỉ 127.0.0.1. Hai phiên cùng thao tác có thể dùng hai khung đăng nhập riêng. Dùng dữ liệu, ảnh và đồng hồ mẫu. Không thay đổi ứng dụng, quyền, H1–H3 hay T01–T06. Chạy lại Python, B1, H2 và rà độc lập. Dọn hồ sơ sau thử. Không mở mạng, camera hay thiết bị thật. B6 vẫn mở, B7 chỉ rà đầu vào.
