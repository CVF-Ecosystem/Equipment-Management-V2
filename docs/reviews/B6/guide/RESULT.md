# B6 · Kết quả chọn theo tên, giao xe tạm và trang tổng quan (V01–V04)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL trong Docker, Chrome, 127.0.0.1. [Đặc tả](../../../specs/B6_GUIDE.md) · [Rà độc lập](REVIEW.md)

## Đã làm

- V01 Cấp và sửa tài khoản, đổi người phụ trách, giao xe tạm đều chọn từ danh sách. Lựa chọn vừa mất hiệu lực thì báo rõ và không ghi.
- V02 Trang của quản lý và danh sách tài khoản hiện `Tên (mã)`. Vận hành không nhận thêm gì, kỹ thuật chỉ nhận tên mình và người ghi nhật ký.
- V03 Mục Giao xe tạm: giao, xem trạng thái, thu hồi, theo giờ Việt Nam. Người nhận thấy xe khi mở lại Báo hỏng.
- V04 Tổng quan là trang đầu của quản lý, chín số lấy từ một câu truy vấn và một mốc giờ. Mỗi số mở đúng danh sách, mỗi dòng mở đúng mục.

## Trường thêm

- `GET /v2/overview` trả `{atMs, today, thresholds, groups, names?}`. Nhóm: `waiting`, `working`, `overdue`, `review`, `due`, `soon`, `confirm`, `approve`, `sent`. Phần chưa cài thì vắng nhóm.
- `/v2/accounts` thêm `name`, `canCreate` trong từng dòng. `/v2/grants` thêm `state`, `code` từng dòng cùng `nowMs`, `operators`, `vehicles`, `names?`. `/v2/life` thêm `operators`, `names?`. `/v2/workshop`, `/v2/plan`, `/v2/cycle`, `/v2/batch` thêm `names?`. Trường cũ giữ nguyên giá trị.

## Kiểm tra

- `python -B tests/run_all.py --jobs 3` trên mã cuối do người rà chạy: 38 nhóm đạt, 0 lỗi, 17,3 phút.
- Người rà sửa bốn điểm mức thấp và bỏ thử 32 quy tắc: 31 bị bài thử phát hiện, quy tắc còn lại không làm đổi kết quả.

## Còn mở

- Trên GitHub (Ubuntu), lượt [882c803](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51548078813) lỗi hai bài khôi phục bị ngắt của U02 trong tests/b6/interrupt.test.mjs, các nhóm khác không báo lỗi. Bài thử kiểm kết quả khi bước đổi tên thứ hai còn đang chạy, bài sau lỗi theo. Đã dựng lại đúng cả hai lỗi trên máy bằng cách làm chậm bước đó, bản sửa đạt cả khi làm chậm. Chỉ sửa bài thử, ứng dụng không đổi. Phần sửa do điều phối làm, chờ người rà phần 3 xem lại. Chưa có lượt đạt trên GitHub cho phần này tại lúc ghi.
- Chặn giao trùng chỉ ở trang. Hai quản lý cùng giao vẫn có thể tạo hai quyền giống nhau.
- Ngưỡng 30 ngày và 10% giờ là giả định thử.
- Vẫn gõ địa điểm nhận xe và mã xe cũ khi xe quay lại.
- Chưa thử điện thoại thật, Safari, Firefox.
