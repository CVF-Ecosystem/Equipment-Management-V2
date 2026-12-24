# B6 · Kết quả sao lưu, khôi phục và giới hạn đăng nhập (U01–U03)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL trong Docker, 127.0.0.1. [Đặc tả](../../../specs/B6_SAFEGUARD.md) · [Rà độc lập](REVIEW.md)

## Đã làm

- U01 `node scripts/app/app.mjs backup [thư mục]` lưu cơ sở dữ liệu, ảnh và thiết lập, chạy được khi ứng dụng đang mở. Chỉ báo xong sau khi đọc lại và đối chiếu.
- U02 `node scripts/app/app.mjs restore <thư mục>` nạp bản sao vào cơ sở dữ liệu riêng, kiểm đủ rồi mới chuyển trong một giao dịch. Dữ liệu trước đó được giữ. Bị ngắt thì lần chạy sau làm nốt hoặc bỏ phần dở.
- U03 Mỗi nguồn gửi có 34 chỗ chờ trong 136 chỗ, được phục vụ luân phiên. Sai 100 lần trong 15 phút thì nguồn đó dừng đăng nhập 5 phút.

## Kiểm tra

- `python -B tests/run_all.py --jobs 3` trên mã cuối do người rà chạy: 36 nhóm đạt, 0 lỗi, 17,0 phút.
- Người rà tìm và sửa năm điểm, gồm một lỗi khóa mất dữ liệu cũ khi khôi phục không thành lúc thiếu app.json, và hai bài thử sao lưu chưa phát hiện được khi bỏ biện pháp bảo vệ.

## Còn mở

- Trên GitHub (Ubuntu), lượt [b204fad](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51517885215) đạt toàn bộ trong khoảng 13 phút.
- Bản sao không mã hóa. Bản do người khác cố ý tạo có thể chạy lệnh trong cơ sở dữ liệu, nên chỉ khôi phục bản do mình tạo.
- Dữ liệu giữ lại sau mỗi lần khôi phục dồn dần, chưa có lệnh dọn.
- Chưa thử mất điện thật, ổ đĩa đầy thật, ổ mạng và dữ liệu lớn.
- Các ngưỡng U03 chưa đo thực tế. Rà lại nếu điện thoại đi qua chương trình chuyển tiếp chung một địa chỉ.
- Không đáp ứng thay B9-C2.
