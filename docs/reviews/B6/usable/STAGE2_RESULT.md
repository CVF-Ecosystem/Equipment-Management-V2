# B6 · Kết quả chặng 2 (S08–S13)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL 16.14 trong Docker, Chrome. [Đặc tả](../../../specs/B6_USABLE.md) · [Quyết định cho người báo xem tiếp](../../../decisions/B6_REPORTER_VIEW.md) · [Rà độc lập](STAGE2_REVIEW.md)

## Đã làm

- S08 Người vận hành chọn hoặc chụp tới 5 ảnh mỗi phiếu. Trình duyệt xoay đúng chiều và thu nhỏ, máy chủ tự bỏ vị trí và thông tin máy trước khi lưu.
- S09 Người báo, kỹ thuật viên đang được giao và quản lý cùng đơn vị xem được ảnh. Người khác nhận 404.
- S10 Trang Phiếu của tôi. Người báo xem tiếp phiếu của mình khi xe không còn giao cho họ, chỉ xem.
- S11 Tệp nhập sau dùng lại được nhóm, nhân viên và xe đã có.
- S12 Quản trị duyệt mã nhân viên mới kèm vai trò.
- S13 Trang nhập đọc tệp .xlsx ngay trong trình duyệt, báo lỗi theo ô, có tệp mẫu tải về.

## Kiểm tra

- `python -B tests/b5/input_lab.py`: mười phần đạt.
- Chạy lại toàn bộ trên mã sau khi người rà sửa: các bộ thử tests/b5, tests/b3/run.py, unittest, B7, quy tắc bảo dưỡng, ví dụ B2 và H2 đều đạt.
- Tắt thử việc bỏ thông tin ảnh, kiểm quyền xem ảnh và khóa khi xác nhận nhập thì bài thử tương ứng báo lỗi như mong đợi.
- transfer_races trong usable_lab từng lỗi khi máy tải nặng vì dựa vào khoảng chờ. Nay thứ tự được chỉ định rõ, vẫn giữ một lượt chạy đua.

## Còn mở

- Chưa thử ảnh từ điện thoại thật, Safari hoặc Firefox. Chưa quét QR bằng máy ảnh.
- Ảnh chưa gắn đã hết hạn chưa được dọn khỏi đĩa. Đường /v1/photos cũ không có giới hạn 50 ảnh.
- Tệp do Excel lưu lại mới thử một mẫu. Chưa dùng danh mục thật.
- Các trang vẫn tách rời, chặng 3 sẽ ghép.
