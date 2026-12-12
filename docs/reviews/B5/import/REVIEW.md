# B5-C2 · Rà soát độc lập khởi tạo và xác nhận nhập

12/12/2026 · Astra · [Phạm vi](../../../decisions/B5_IMPORT_SCOPE.md) · [Tiêu chí](../../../specs/B5_CATALOG.md)

Đề nghị nhận C01 và C03–C05 trong phạm vi mẫu Excel tự tạo tại máy. Đã đối chiếu mã từ d3fd5b56ac6325f71524eeeafc14157a9c412bf2 với cây 82f9d580d6b645469a248039b377a3ab343dd9c3, gồm giới hạn độ dài trước khi cắt khoảng trắng. Cây sau sửa 7b8f8bdc2be1c72490b079186503d01a5ae5f7f8. [Kết quả kiểm tra hồ sơ](final/reviewer-fast.json).

## Phát hiện và sửa tại chỗ

Đọc [mã giao diện](../../../../platform/b3/web/import/main.tsx) thấy lỗi đọc nội dung phản hồi thành công có thể tạo đối tượng rỗng thay cho số lượng. Sau khi máy chủ ghi xong, mất phần nội dung trả về khi tải số lượng có thể làm hỏng màn hình. Người rà soát giữ lỗi đọc này để giao diện báo chưa nhận kết quả và cho gửi lại. Bổ sung [ca thử Chrome](../../../../tests/b5/import_journey.js) hủy luồng dữ liệu sau khi đã nhận tiêu đề phản hồi từ máy chủ thật. Giữ nguyên mục tiêu, thiết kế, quyền, tác động, đường dẫn và người ghi Git.

## Chạy lại độc lập

Chạy `python -B tests/b5/import_lab.py` sau sửa với PostgreSQL 16.14 trên máy. Cả hai lượt kết thúc thành công, kiểm tra nhật ký đạt.

- API e0a6ced22bc3 tạo hai đơn vị, ba địa điểm, không có xe trước khi nhập. Mẫu sai bị từ chối. Ép bảng phân công cuối cùng từ chối ghi, kiểm tra lại không còn bản ghi dở hoặc xác nhận thành công. Hai bản xem trước cạnh tranh chỉ một lần ghi. Cùng bản gửi đồng thời trả cùng kết quả. Khởi động lại dịch vụ giữ số lượng và tài khoản. Gửi lại trước hạn 24 giờ một mili giây được nhận, đúng hạn bị từ chối.
- Máy chủ kiểm tra phiên, người, nơi, nội dung và phiên bản. Đã thử đổi phiên, khóa hồ sơ, sai nơi, sửa nội dung, quản trị tài khoản, kỹ thuật và vận hành. Nhập nhân viên chưa tạo tài khoản. Thử cấp riêng, quyền theo thời gian và tra QR.
- Chrome bb869e044cfa xem mẫu lỗi, xem đủ năm bảng mẫu đúng và tám dòng, mất phản hồi sau khi ghi, mất nội dung khi tải số lượng, sau đó gửi lại thành công. Đăng nhập lại vẫn có 1/1/2/2/2 dòng. Địa điểm A còn trống. Kiểm tra chiều rộng 375 px và tài khoản quản trị đạt.

Mẫu do bộ thử tạo và đọc rồi chuyển thành JSON. Chưa nhận tệp tùy ý trên trình duyệt. Lượt khởi động lại chỉ thử dịch vụ với cùng cơ sở dữ liệu. B5-C2 còn mở cho C06–C08, C09 sau điều chuyển và thanh lý, C10 và bằng chứng còn thiếu. Không thử dữ liệu thật, camera, triển khai hay thay đổi môi trường dùng chung.

Risk: R2
Worker: B5_IMPORT_LOCAL implementation team
Reviewer: Astra
