# B6 · Rà độc lập trước khi làm sao lưu, khôi phục và giới hạn đăng nhập

24/12/2026 · Opus 5.6, người rà độc lập · [Quy tắc](../../../specs/B6_SAFEGUARD.md) · [Phạm vi](../../../work_orders/B6_SAFEGUARD_LOCAL.md)

Đã đối chiếu U01–U03 với điều chủ dự án đồng ý ngày 24/12/2026, lộ trình, S01–S16, hai bản rà chặng 1 và 3, mã trong `scripts/app` và `platform/b3`, các bài thử đăng nhập và `tests/b6`. Đủ 24 tiêu chí, 29 bằng chứng ghim khớp, chỉ chọn B6-C1 và B6-C3. Kiểm tra trước giao đạt 6/7, còn thiếu ghi nhận quyền cho lượt này (`ACT_ACTION_MISSING`).

Đã sửa trong đặc tả:

- U01: định nghĩa thư mục đích, chỉ lấy đúng ảnh mà bản cơ sở dữ liệu nhắc tới, đọc lại trọn bản trước khi báo xong. Cấm để bản sao ở nơi Git có thể nhận. Chặn mở ứng dụng chen vào lúc sao lưu khi đã dừng.
- U02: nạp và nâng lược đồ ở chỗ riêng rồi mới chuyển, có đúng một thời điểm quyết định cho cả cơ sở dữ liệu, ảnh và mật khẩu. Khôi phục được cả khi dữ liệu đang có bị thiếu hoặc mất tệp mật khẩu. Nói rõ mã băm không chứng minh nguồn gốc.
- U03: đặt con số để kiểm được: 34 chỗ mỗi nguồn, 136 chỗ cả máy chủ, 100 lần sai trong 15 phút thì chặn 5 phút. Bỏ cách lách bằng một tài khoản đúng. Không chặn việc của quản trị đang có phiên. Giới hạn số kết nối cơ sở dữ liệu của đăng nhập, là nguyên nhân lỗi 500 đã thấy ở chặng 1.
- Ca thử: thêm các ca bị từ chối, ngắt quanh thời điểm chuyển và cách thử nhiều nguồn trên một máy.

Các con số của U03 là lựa chọn kỹ thuật của người rà, chưa đo trên ứng dụng. Bài thử S03 hiện gửi mọi yêu cầu từ 127.0.0.1 và cần ít nhất 34 yêu cầu được xử lý, nên mỗi nguồn không thể bị giới hạn thấp hơn.

Giới hạn: chỉ rà tài liệu và mã. Chưa chạy bài thử ứng dụng, PostgreSQL, Chrome hay kiểm tra workspace. Khi thử điện thoại qua chương trình chuyển tiếp, mọi máy có thể chung một địa chỉ, phải rà lại lúc đó.

Quyết định: chấp nhận U01–U03 theo đặc tả đã sửa, thực hiện sau khi ghi nhận quyền và kiểm tra đạt 7/7. Không đóng B6, B9 hay sản phẩm.
