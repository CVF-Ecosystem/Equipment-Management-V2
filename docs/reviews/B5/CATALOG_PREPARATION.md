# B5-C2 · Rà soát thiết kế danh mục

12/12/2026 · Astra · 562f1f2 · [Bản thiết kế](../../specs/B5_CATALOG.md) SHA-256 0da856796dd467f488f9fb8c9fb4f6c126d65ec49a1577f8870f79362d66cd65

Thiết kế bao quát [B5-C2](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) ở mức chuẩn bị thử. Chưa có kết quả chạy C01–C10.

- **C01–C05.** Khởi tạo từ trống và thử ngoài A/B là cần thiết vì [lược đồ hiện tại](../../../platform/b3/schema.sql) giới hạn địa điểm và thiếu điều kiện duy nhất theo nơi của [B2](../../specs/B2_DATA_DICTIONARY.md). Đọc nhật ký cbc4dd035fc9, không chạy lại. Bản sửa đã chặn trùng mã đích, tách danh sách vai trò khỏi Excel và giữ việc cấp tài khoản riêng theo [CS1–CS2](../../specs/B5_IDENTITY.md).
- **C06–C09.** Đúng [M01–M04](../../specs/B1_B2_CONTRACT.md) và T06 khi chỉ giữ lịch sử xe rời nơi theo quyền. Bản sửa đã tách quyền tạm CS3, thêm hủy và từ chối đề nghị, ngăn chuyển và thanh lý đồng thời, kiểm tra lại QR và lần gửi lại trong 24 giờ. Xe trở về dùng liên kết cũ với khoảng thời gian mới, phù hợp [ánh xạ H2](../../specs/B2_SOURCE_MAPPING.md). Không suy ra đã tương thích dữ liệu V1.
- **C10 và phần cần chốt trước khi thử.** Ghi rõ phiên bản, quyền sử dụng thư viện, giới hạn tệp và ảnh, cách báo lỗi từng dòng, đối chiếu bản sao phục hồi và giữ nguyên phiếu theo nơi mở. Đo riêng kết quả đọc PNG mẫu sau đăng nhập. Không dùng camera hoặc dữ liệu thật.
