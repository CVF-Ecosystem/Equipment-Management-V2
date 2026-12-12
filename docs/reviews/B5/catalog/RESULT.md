# B5-C2 · Thử mã xe, Excel và QR trước điều chuyển

12/12/2026 · [Phạm vi](../../../work_orders/B5_CATALOG_LOCAL.md) giao tại 29ba371 · [Giới hạn và thư viện](../../../decisions/B5_CATALOG_SCOPE.md) · [Cách mở](../../../../README.md) · [Rà độc lập](REVIEW.md)

## Kết quả theo lớp

| Ca | Phép thử | Kết quả và giới hạn |
|---|---|---|
| C02 | PostgreSQL 16.14, lượt 6bcc24932e1e trên cơ sở dữ liệu vừa tạo với dữ liệu B5 | Trước đây cbc4dd035fc9 chấp nhận hai xe cùng mã ở A. Bây giờ nâng cấp bị chặn khi đã có trùng hoặc mã trống, giữ nguyên dữ liệu. Sau nâng cấp, A và B được dùng cùng mã. Trong một nơi chỉ một trong hai giao dịch đồng thời ghi được. Bỏ khoảng trắng hai đầu và đổi sang chữ hoa khi so sánh, kể cả xe đã rời nơi. Giữ nguyên văn bản hiển thị, gồm 0007. |
| C02 | Hoàn tác riêng catalog.sql rồi áp dụng lại | Kiểm tra thiết bị, phiếu, sự kiện, kết quả yêu cầu, ảnh và việc nền với một phiếu đã giao. Không tự gộp mã lỗi hoặc sửa lịch sử. Hoàn tác bỏ bảng mã QR thử. Chưa dùng bản sao dữ liệu thực. |
| C03 | Python 3.13 tạo XLSX trong bộ nhớ, năm bảng và tám dòng dữ liệu | Giữ mã 001. Mẫu lỗi báo A4 trùng và C4 thiếu nhóm. Kiểm tra thêm thiếu xe, thiếu người, khoảng chồng lấn, ngày sai, công thức, cột vai trò, thành phần ngoài mẫu, giới hạn gói nén và số dòng. Chỉ đọc cấu trúc do trình tạo mẫu sinh. Chưa nhận tệp người dùng, chưa xác nhận hoặc ghi cơ sở dữ liệu. |
| C09 | API trong lượt 6bcc24932e1e | Hai yêu cầu cấp cùng lúc nhận cùng mã cho một xe. Quản lý, vận hành được giao xe và kỹ thuật được giao phiếu tra được đúng xe. Khác nơi, chưa được giao, hết quyền tạm, hết phiên hoặc chỉ quản trị tài khoản đều bị từ chối. Không thấy chuỗi mã đã thử trong nhật ký ứng dụng được kiểm tra. |
| C09 | Chrome 42e3f9eb8b32, kiểm tra bổ sung c062adddf262 | Tạo PNG trên trình duyệt, kiểm tra nội dung liên kết tải khớp ảnh, đọc lại bằng quản lý và vận hành. Thử ảnh trắng, kích thước nhỏ, vượt dung lượng và dấu hiệu PNG động. B-M không xem được ảnh A dù cùng mã xe. Quản trị không có nút cấp hay đọc QR. Thử bằng ảnh trong bộ nhớ, chưa kiểm tra thao tác lưu tệp qua hộp thoại hệ điều hành. |
| Mở tại máy | e00dcc35c2e1 | Đầu ra terminal mô phỏng, tải trang /qr/index.html, đăng nhập quản lý, ngắt và dọn. Không mở camera. |

## Chạy lại

1. Chuẩn bị các gói như README. Giữ nguyên mã băm lock B3. Kiểm tra riêng hai mã SHA-512 trong lock QR. Giữ thông báo Apache-2.0 của jsqr và phần đầu mã nguồn ghi MIT của qrcode-generator vì gói này không kèm tệp LICENSE riêng. Chưa đánh giá quyền phân phối.
2. Chạy `python -B tests/b5/catalog.py` cho Excel, PostgreSQL, API và Chrome, hoặc `python -B tests/b5/check_preview.py` riêng cho Excel. Cần Docker cục bộ và Chrome cho bộ đầy đủ. Các lượt thử dùng thư mục riêng bên trong platform/b3/.runtime và dọn vùng lưu PostgreSQL khi kết thúc.
3. Chạy riêng `python -B tests/b3/run.py` và `python -B tests/b5/run.py`. B3 04d437ede3e1 đạt P01–P07, gồm bốn mã SHA-256 khi phục hồi. B5-C1 50d4f09ef858, 4ea2e5ee9b57 và 8969b9b28f03 đạt chuyển đổi, 64 ô quyền, I01–I10, G01–G09 và trình duyệt. Không chạy đồng thời hai lệnh dựng lại thư mục web-dist.
4. Kiểm tra Python đạt tám ca ánh xạ, sáu ca khóa nguồn và 24/24 H2-V1-20261212-01 draft.2. T05c trước giao 403/403, sau giao 200/409 ở cả hai nơi qua NestJS. Không thay đổi H1, H3 hoặc T01–T06. Chưa kiểm tra gói H2 trọn vẹn qua NestJS.

## Phần còn lại

Nhóm tài sản giữ C01, xác nhận và ghi dữ liệu C03–C05, đổi phân công và điều chuyển hoặc thanh lý C06–C08, QR sau điều chuyển C09 và phục hồi C10. Bản thử hiện tại vẫn dùng A/B, trả thông tin nhận diện của xe đang hoạt động. Chưa thay đổi hệ thống hiện có của đơn vị, phát hành hay triển khai. Không thử hành vi quản trị AI.
