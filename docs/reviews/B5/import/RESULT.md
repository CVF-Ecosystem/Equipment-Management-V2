# B5-C2 · Khởi tạo và xác nhận nhập danh mục tại máy

12/12/2026 · [Phạm vi giao tại d3fd5b5](../../../work_orders/B5_IMPORT_LOCAL.md) · [Thiết kế](../../../decisions/B5_IMPORT_SCOPE.md) · [Rà độc lập](REVIEW.md) · [Mở bản thử](../../../../README.md)

## Từ Excel tự tạo đến PostgreSQL

Chạy `python -B tests/b5/import_lab.py` ở thư mục V2 trên máy thử Windows, Node 24.19.0, PostgreSQL 16.14 trong Docker, Python 3.13 và Chrome. Mỗi nhánh có cơ sở dữ liệu riêng. Không chạy cùng lúc các lệnh dựng lại web-dist. Kết quả dưới đây chỉ áp dụng cho mẫu tạo tại máy.

Trình thử bỏ phần chèn mẫu A/B trong các tập lệnh khởi tạo trước khi tạo bảng trên cơ sở dữ liệu trống. Nếu dấu mốc phần mẫu không khớp thì dừng. Dùng cùng lược đồ B3, B5 và catalog, sau đó áp dụng import.sql. Không xóa hoặc chuyển cơ sở dữ liệu hiện có. Python tạo XLSX trong bộ nhớ, đọc và kiểm tra năm bảng, đưa các dòng mẫu qua JSON vào trình duyệt. Máy chủ kiểm tra lại các dòng. Trang web chưa nhận tệp ngoài. Mật khẩu tạo riêng theo lượt.

| Tiêu chí | Việc đã thử | Kết quả |
|---|---|---|
| C01 | b5b90bd1aedf tạo từ trống. ebfbda51dcee kiểm tra lại sau khi lưu và khởi động lại dịch vụ | Hai đơn vị, ba địa điểm A/B/C. Ban đầu mỗi nơi có quản lý và quản trị, không có xe. Sau khi C nhập có 1 nhóm, 1 loại hư hỏng, 2 hồ sơ nhân viên mới, 2 xe, 2 khoảng phân công. A và B còn trống. Mã 001 giữ nguyên. |
| C03 | Dữ liệu sai kiểu, mã trùng, người chưa duyệt, thêm cột vai trò, thiếu nhóm, sai ngày, chồng khoảng, công thức, thiếu bảng, toàn bộ trống và quá giới hạn | Từ chối trước khi ghi. Trong giao dịch xác nhận, thử đặt ràng buộc chỉ cho lượt kiểm tra để bảng phân công cuối cùng từ chối ghi. Không còn nhóm, loại, xe, hồ sơ mới hoặc xác nhận dở. Gỡ ràng buộc thử và xác nhận được. |
| C04 | Sửa nội dung, đổi phiên, chéo nơi, đăng xuất, ngừng rồi kích hoạt lại nhân viên, hai bản xem trước cạnh tranh | Máy chủ từ chối bản không còn hợp lệ. Hai bản cùng phiên bản chỉ một bản thắng. Hai lần gửi đồng thời cùng bản xác nhận nhận lại một kết quả. Gửi lại thành công bằng phiên mới của cùng quản lý trước mốc 24 giờ 1 ms, bị từ chối đúng hạn. |
| C05 | Quản trị, vận hành, kỹ thuật, quản lý nơi khác. Kiểm tra riêng hồ sơ và tài khoản | Sau khi nhập vẫn có sáu tài khoản. Chỉ quản trị cấp tài khoản riêng theo vai trò định trước. NV03 chỉ được duyệt làm kỹ thuật ở A. Địa điểm C không nhận mã đó. Nhân viên vận hành thấy xe và tra được QR trong thời gian phân công. Khi chuyển khoảng, NV01 hết quyền và NV02 nhận quyền. |

## Giao diện và thử lại

Chrome 5d28d4dfa508 xem mẫu lỗi và mẫu hợp lệ, hiển thị đủ tám dòng, thử ở chiều rộng 375 px và kiểm tra tách quyền A/C. Phép thử bỏ phản hồi sau khi máy chủ thật đã ghi xong. Chọn lại xác nhận và đăng nhập lại vẫn chỉ có tám dòng. Sau rà soát, thêm kiểm tra phản hồi bị cắt khi đọc số lượng đã lưu. Chi tiết lượt chạy mới và giới hạn ở [biên bản](REVIEW.md).

Lượt 5e357cd6089f thử phục vụ trang với đầu ra terminal mô phỏng. Tải trang, đối chiếu sample.json, đăng nhập C-M và ngắt để dọn cơ sở dữ liệu.

## Kiểm tra lại phần có sẵn

- B3 682e4f8995d1 đạt P01–P07 gồm phục hồi bốn mã SHA-256. Đây là bằng chứng phục hồi B3, C10 còn mở.
- B5-C1 71dc2fd343be, 14e019abbac6, ee82d441ecea đạt chuyển đổi, I01–I10, G01–G09 và Chrome. T05c ở hai nơi đều 403/403 trước giao và 200/409 sau giao.
- B5-C2 b871e6ba5d8b và 72041747bb25 đạt C02, xem trước C03 và QR trước điều chuyển. Python đạt 45/45, 21 ví dụ B1, 10 mẫu API và 24/24 H2-V1-20261212-01 draft.2. Không đổi hợp đồng H1–H3, T01–T06. Chưa xác minh trọn bộ H2 qua NestJS.
- Git fetch ban đầu gặp 403. Đối chiếu Core qua GitHub và dùng chế độ ngoại tuyến để chuẩn bị. Khi kết nối phục hồi đã kiểm tra chuẩn 29/29 trước giao. Lượt trước giao 6/7 thiếu đánh giá riêng. Sau rà độc lập đạt 7/7. [Kiểm tra khi trả kết quả](returned/worker-return.json) đạt 7/7. Không đánh giá hành vi quản trị AI.

## Phần tiếp theo

Nhóm tài sản giữ C06–C08 về thay đổi phân công, điều chuyển, thanh lý, C09 sau điều chuyển và C10 phục hồi. Chưa có màn hình quản lý vòng đời, nhập Excel tùy ý, nâng cấp dữ liệu đơn vị thật, phát hành hay triển khai. B5-C2 còn mở.
