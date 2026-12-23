# B6 · Rà độc lập chặng 1 (S01–S07)

Risk: R2
Worker: Sonnet 5.6 High, nhóm thực hiện chặng 1
Reviewer: Opus 5.6 Medium, rà độc lập

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL 16.14 trong Docker, Chrome.

## Đã kiểm

- Đọc toàn bộ thay đổi và tệp mới, đối chiếu từng ý S01–S07 và quy tắc chung.
- Tự chạy và đạt: usable_lab, run, flow_lab, cycle_lab, life_lab, journal_lab trong tests/b5, tests/b3/run.py và 45 bài unittest.
- Tự viết thêm bài tấn công:
  - 400 kết nối gửi nhỏ giọt: đều bị đóng sau khoảng 60 giây, không ghi gì, người khác vẫn dùng được.
  - Đổi người cùng lúc với khóa tài khoản (14 lượt) và với ghi nhật ký (12 lượt): dữ liệu đúng, người cũ luôn bị từ chối sau khi đổi.
  - Ngắt mọi kết nối cơ sở dữ liệu 15 lần khi đang tải: có lỗi 500 cho yêu cầu bị ngắt, máy chủ không dừng, số sự kiện khớp phiên bản phiếu.
  - Chuyển xe A → B → A: không lộ lý do, tên người hay chỉ số của nơi kia.
  - Nhập đủ 200 dòng mỗi bảng: xem trước 0,27 giây, xác nhận 0,45 giây. Khi đã có 50.000 xe: 0,28 và 0,39 giây (200 xe mới). Giới hạn 4 giây còn rộng.
- Xem ảnh chụp ở 390 và 1200 điểm của phần đổi người, lịch sử, quản trị tài khoản và lịch bảo dưỡng: không tràn, chữ và nút mới đủ cỡ.

## Lỗi đã tìm và sửa

Mức trung bình: một loạt đăng nhập sai vào cùng một tên có thể chiếm hết hàng chờ chung, làm người khác nhận thông báo máy chủ bận. Người rà đã sửa trong passwords.ts và identity.ts: mỗi tên chỉ chiếm một chỗ trong hàng chung, tối đa 32 yêu cầu của tên đó được chờ, tên đang bị chặn không vào hàng chung. Thêm bài thử S03g: 60 yêu cầu cùng một tên, năm người khác vẫn đăng nhập được.

## Giới hạn còn lại

- Dùng rất nhiều tên khác nhau vẫn làm đầy hàng chờ. Với 60 luồng, 18 trên 20 lần đăng nhập đúng bị báo bận và có lúc đăng nhập trả lỗi 500 do chờ kết nối. Phiên đang mở vẫn chạy nhưng chậm. Cần giới hạn theo nguồn gửi trước khi mở ra mạng.
- Người ngoài có thể cố ý làm một tên bị tạm chặn. Đây là hệ quả của quy tắc S03, quản trị mở khóa được.
- Xe đã chuyển trước khi cài thay đổi này không được lập lịch bù. S07 chỉ quy định lúc nhận xe. Cần rà nếu sau này có dữ liệu cũ.
- Chưa kiểm trên điện thoại thật, HTTPS hay môi trường vận hành.

## Kết luận

ACCEPTED cho chặng 1. Không đóng B6 hay sản phẩm.
