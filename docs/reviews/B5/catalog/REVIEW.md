# B5-C2 · Rà soát độc lập phần danh mục tại máy

12/12/2026 · Astra · [Phạm vi](../../../decisions/B5_CATALOG_SCOPE.md) · [Kết quả nhóm thực hiện](RESULT.md)

Đề nghị nhận phần kiểm tra mã xe C02, xem trước mẫu C03 và tra QR trước điều chuyển C09. B5-C2 còn mở. Đối chiếu mã tại 29ba371 với cây 318d550c3c0bdf485e1a9fc75730d204626732be và phần sửa tại 147d474fbffaddf607a580a88df23bb0fa06f2d9.

## Đã kiểm tra

Chạy độc lập `python -B tests/b5/catalog.py` từ gốc V2. Kết quả 0, Node 24.19.0, PostgreSQL 16.14 trên máy thử. Không cài gói. Đã đối chiếu phiên bản, mã toàn vẹn trong tệp khóa QR và thông báo giấy phép của jsqr 1.4.0 và qrcode-generator 2.0.4. Phần QR dựng riêng sau B3.

- **C02, C09 tại máy chủ** · 8b0a857a004f. Chặn nâng cấp khi mã trống hoặc trùng. Sau nâng cấp chỉ một trong hai giao dịch cạnh tranh ghi được. Kiểm tra hai nơi cùng mã, chữ hoa, khoảng trắng, số 0 đầu và mã xe đã rời nơi. Hoàn tác rồi nâng cấp lại giữ thiết bị và lịch sử phiếu thử. Hoàn tác diễn ra trước khi tạo mã QR, không chứng minh giữ được nhãn đã cấp. Khi cấp đồng thời, hai yêu cầu cho cùng xe nhận cùng mã. Quản trị, khác nơi, thiếu quyền, hết phiên và hết thời gian giao tạm bị từ chối.
- **C03** · Bộ kiểm tra năm bảng đạt. Chạy thêm hai lệnh xem trước trong README, mẫu tốt giữ 001 và trả 0, mẫu lỗi trả 1 như dự kiến với A4 trùng mã và C4 thiếu nhóm. Chỉ dùng mẫu tự tạo, chưa nhận tệp bên ngoài hoặc ghi dữ liệu.
- **C09 trên Chrome** · 6c2f9bc6963b. Đối chiếu liên kết PNG với ảnh tạo, đọc được ở A khi đủ quyền. Từ chối ảnh trắng, ảnh quá nhỏ, quá dung lượng và dấu hiệu ảnh động. Không trả xe ở B. Quản trị không thấy thao tác QR.

## Điểm sửa khi rà soát

Đọc mã thấy liên kết ảnh cũ vẫn hiện khi quản lý sửa mã thiết bị. Người rà soát sửa [giao diện QR](../../../../platform/b3/web/qr/main.tsx) để khóa ô mã lúc xử lý, ẩn ảnh và bỏ liên kết khi đổi mã. Bổ sung [kiểm tra trình duyệt](../../../../tests/b5/qr_journey.js). Lượt 8852e38c4d15 chạy lại `python -B tests/b5/catalog.py --only web` đạt. Chuyển X sang X2 rồi trở lại X không làm hiện lại ảnh cũ.

Các lượt B3, B5-C1, H2 và mở máy chủ tương tác do nhóm thực hiện ghi riêng. Không suy ra kết quả cho điều chuyển, thanh lý, máy ảnh, phục hồi toàn bộ hoặc dữ liệu thật.

Risk: R2
Worker: B5_CATALOG_LOCAL implementation team
Reviewer: Astra
