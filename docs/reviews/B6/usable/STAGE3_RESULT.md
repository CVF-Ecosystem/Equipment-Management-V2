# B6 · Kết quả chặng 3 (S14–S16)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL 16.14 trong Docker, Chrome. [Đặc tả](../../../specs/B6_USABLE.md) · [Rà độc lập](STAGE3_REVIEW.md)

## Đã làm

- S14 Một địa chỉ, một lần đăng nhập, thực đơn theo vai trò. Có đăng xuất mọi máy. Hết phiên thì dọn màn hình, giữ nháp đã lưu.
- S15 `node scripts/app/app.mjs` dựng cơ sở dữ liệu, áp dụng 14 tệp lược đồ có sổ phiên bản, tạo dữ liệu mẫu và chạy ứng dụng. Chạy lại giữ dữ liệu.
- S16 Bài thử trọn luồng đối chiếu PostgreSQL và tệp ảnh. `python -B tests/run_all.py` chạy toàn bộ bài thử và nêu tên bài lỗi. Tệp tests.yml tự chạy khi đẩy lên main hoặc mở yêu cầu gộp.

## Kiểm tra

- `python -B tests/run_all.py --jobs 3` trên mã cuối: 31 nhóm đạt, 0 lỗi, khoảng 10 phút.
- Người rà chạy lệnh mặc định bốn lần, đi hết luồng với bốn vai trò, ngắt bộ cài 76 lần ở thời điểm khác nhau mà không mất dữ liệu.

## Còn mở

- Kết quả trên GitHub (Linux) chỉ có sau khi đẩy lên.
- Ảnh và mật khẩu nằm trong platform/b3/.runtime/a00000000001. Chưa có lệnh sao lưu. Xóa thư mục này là mất ảnh và không mở lại được dữ liệu.
- Chưa thử điện thoại thật, HTTPS, Safari, Firefox, dữ liệu thật. P01–P04 chờ quyền riêng.
- Quản trị và quản lý còn phải gõ mã nhân viên ở vài chỗ.
