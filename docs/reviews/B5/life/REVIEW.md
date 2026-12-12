# B5-C2 · Rà soát độc lập vòng đời xe và phục hồi

12/12/2026 · Astra · [Tiêu chí](../../../specs/B5_CATALOG.md) · [Phạm vi](../../../decisions/B5_LIFE_SCOPE.md) · [Nhật ký nhóm thực hiện](RESULT.md) · [Kiểm tra hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B5_LIFE_LOCAL implementation team
Reviewer: Astra

Đối chiếu từ 19b362b đến cây 462f2aa6cb7db4a69a35c4e5cb823689b12f5ab8 và phần sửa tại 11fb55a7cc688f0391fb1fb346a9015a26cdbe27. Người rà soát không sửa mã ứng dụng hay bộ thử.

## Bằng chứng theo tiêu chí

- C01–C05 · Kế thừa [kiểm tra nhập mẫu](../import/REVIEW.md) và [kiểm tra mã xe](../catalog/REVIEW.md). Từ hai đơn vị và ba nơi trống, đã thử năm bảng Excel tự tạo, trùng mã cùng nơi, kiểm tra trước ghi, lỗi theo dòng, cạnh tranh, gửi lại và phân quyền. Nhập nhân viên không tự mở tài khoản. Không suy rộng sang tải tệp tùy ý.
- C06 · Chạy độc lập `python -B tests/b5/life_lab.py` trên cây 462f2aa6, Node 24.19.0 và PostgreSQL 16.14 tại máy. Lượt 20464751a14a kiểm tra quyền trước, đúng và sau mốc đổi một mili giây, lịch tương lai bị hủy, giao tạm còn hạn vẫn dùng được và gửi lại phiếu cũ khi mất quyền bị từ chối.
- C07 · Cùng lượt, chỉ nơi nhận được xác nhận. Hủy, từ chối, sai nơi, tự nhận, trùng mã, phiếu chưa đóng và nhận lặp đều cho kết quả mong đợi. Xác nhận đồng thời chỉ chuyển một lần. Xe quay về dùng lại khóa cũ, không khôi phục quyền cũ. Nơi nhận không thấy phiếu nơi gửi.
- C08 · Chặn thanh lý khi có phiếu mở, đóng rồi làm lại thành công. Thử riêng báo hỏng đồng thời với chuyển và thanh lý. Không còn phiếu mở trên xe đã rời nơi. Xe thanh lý rời danh sách hoạt động, giữ ảnh và lịch sử cho quản lý nơi cuối. Chưa đánh giá công thức hiệu suất B6.
- C09 · Kế thừa thử sai mã, hết phiên và quyền trước chuyển. Chrome c68d8609c25b rộng 375 px đọc lại cùng dữ liệu PNG. A mất quyền sau chuyển, B mở đúng xe và thấy trạng thái sau thanh lý. Đã thử đổi người, hủy, từ chối, nhận, thanh lý và mở lịch sử. Kết quả PASS 0|0|0|0|0.
- C10 · Sau khi dừng ghi, phục hồi sang dự án Docker riêng 9e8335f5572f. Khớp 28 bảng và SHA-256 của một ảnh PNG. Vô hiệu phiên trước khi mở dịch vụ, thử lại phiên cũ bị từ chối, quyền, lịch sử và QR đúng. Cả hai lượt kiểm tra nhật ký đạt, lệnh trả về 0.

## Phát hiện và đối chiếu sửa lỗi

Nhóm thực hiện chặn kỹ thuật viên đọc lịch sử xe thanh lý, dùng cùng cách xử lý khoảng trắng với nhập mẫu và giữ được mã 81 ký tự khi xe quay về. Đã thử lại cả ba trường hợp. Danh sách cũ chỉ nhận tối đa 80 ký tự nên dùng mã nội bộ khi vượt giới hạn. V2 vẫn giữ mã đầy đủ.

Tại 462f2aa6, danh sách cũ dùng mã thay thế để lấy trang tiếp theo dù cơ sở dữ liệu sắp theo mã gốc, có thể lặp hoặc sót xe. Đối chiếu 11fb55a7 thấy chỉ thay đổi [cách phân trang](../../../../platform/b3/api.ts) và [ca thử](../../../../tests/b5/life_lab.py). Máy chủ lưu khóa gốc trước khi đổi nhãn hiển thị. Ca thử đặt mã dài vào giữa ba xe, yêu cầu từng trang một xe và kiểm tra trang cuối không còn trang tiếp.

Chỉ xét mẫu tự tạo tại máy. Không dùng dữ liệu thật, camera hay dịch vụ bên ngoài. Không kết luận về triển khai, vận hành thực tế, tương thích hai phía với V1 hoặc cách kiểm soát AI.

## Kết luận

Nhóm thực hiện chạy lại b4099857fa07 trên 11fb55a7, ba trang đúng thứ tự, kết quả 0. Phục hồi 5e3963ad45f9 khớp 28 bảng và PNG, từ chối phiên cũ, thử lại QR và lịch sử thành công. Đề nghị nhận C06–C09 và phần phục hồi C10 trong phạm vi trên. Chỉ kết luận đủ C01–C10 tại máy khi [kết quả nhóm thực hiện](RESULT.md) ghi nhận chạy lại B3, B5 và H2 đạt trên bản sau sửa. Nếu thiếu hoặc lỗi, nhóm tài sản giữ phần liên quan mở để kiểm tra lại.
