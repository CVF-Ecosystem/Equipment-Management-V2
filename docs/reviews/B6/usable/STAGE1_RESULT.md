# B6 · Kết quả chặng 1 (S01–S07)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL 16.14 trong Docker, Chrome. [Đặc tả](../../../specs/B6_USABLE.md) · [Rà độc lập](STAGE1_REVIEW.md)

## Đã làm

- S01 Yêu cầu gửi dở bị ngắt sau 15 giây không có dữ liệu hoặc 60 giây tổng cộng, không giữ kết nối cơ sở dữ liệu.
- S02 Lỗi máy chủ được ghi kèm mã tra cứu, không ghi mật khẩu, mã phiên hoặc nội dung người dùng nhập.
- S03 Mật khẩu mới từ 8 ký tự. Sai 5 lần thì tên đó tạm chặn 1 phút, tăng dần tới 15 phút.
- S04 Đăng nhập không giữ kết nối cơ sở dữ liệu trong lúc tính mật khẩu.
- S05 Quản lý đổi người làm trên phiếu đã giao, bắt buộc ghi lý do, có trong lịch sử.
- S06 Quản trị mở khóa tài khoản và đặt lại mật khẩu, mọi phiên cũ kết thúc.
- S07 Lịch bảo dưỡng theo xe khi chuyển đơn vị. Nơi mới xác nhận lại số giờ, nơi cũ giữ lịch sử.

## Kiểm tra

- `python -B tests/b5/usable_lab.py`: 8 nhóm ca đạt.
- Các bộ thử cũ chạy lại đạt sau bản sửa của người rà: tests/b3/run.py, tests/b5/run.py, 18 bộ thử còn lại của tests/b5, 45 bài unittest, 95 ca B7.
- Tắt thử phần sửa S01, S05 và S07 thì bài thử tương ứng báo lỗi như mong đợi.

## Còn mở

- Dùng rất nhiều tên đăng nhập khác nhau vẫn làm đầy hàng chờ. Cần giới hạn theo nguồn gửi trước khi mở ra mạng.
- Người ngoài có thể cố ý làm một tên bị tạm chặn. Quản trị mở khóa được.
- Xe chuyển trước khi cài thay đổi này không được lập lịch bù.
- Chưa thử điện thoại thật, HTTPS hay môi trường vận hành. Chặng 2 và 3 chưa làm.
