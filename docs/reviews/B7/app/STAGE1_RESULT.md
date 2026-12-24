# B7 · Kết quả chặng 1 của Checklist giờ máy trong ứng dụng (W01–W06)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL trong Docker, 127.0.0.1. [Đặc tả](../../../specs/B7_APP.md) · [Rà độc lập](STAGE1_REVIEW.md)

## Đã làm

- Bảng, phần tính và đường máy chủ của W01–W06: ghi Checklist, mẫu câu hỏi, lưu bền, đối soát, chốt kỳ, thay đồng hồ, xe chuyển nơi. Số xe cần đối soát có trong dữ liệu tổng quan, chỉ số mới nhất có trong dữ liệu lịch bảo dưỡng.
- Thay đồng hồ được xác nhận thì mọi lịch có chu kỳ giờ của xe chuyển sang chờ xác nhận, trong cùng giao dịch.
- Lược đồ có tệp thứ 15, `checklist.sql`. Máy đang dùng được nâng lên khi mở ứng dụng.

## Kiểm tra

- `python -B tests/run_all.py --jobs 3` trên mã cuối: 45 nhóm đạt, 0 lỗi, 18,9 phút. Mã và bài thử không đổi trong lúc chạy.
- Lượt chạy đầy đủ đầu tiên có 10 nhóm lỗi: 7 nhóm mất kết nối Docker, 2 nhóm hết 900 giây, 1 nhóm vượt mức 1 giây. Người rà xác định mức 1 giây là chi phí thật và đã sửa mã.
- Sổ 5 năm đã chốt hết, chạy riêng: gửi lượt 617–625 ms, trước khi sửa 1529–1714 ms trên cùng máy.
- Bài thử khôi phục bị ngắt và khôi phục được tách thành sáu tệp chạy độc lập, giữ đủ bước và phép kiểm.

## Quyết định của điều phối

Người rà sửa vài dòng có sẵn trong `platform/b7/hours.mts` và `periods.mts`, trong khi phạm vi ghi phần này chỉ thêm. Điều phối đã đọc hai thay đổi, xác nhận danh sách kỳ luôn xếp theo ngày và mỗi ngày một kỳ nên cách tìm mới cho cùng kết quả. Chấp nhận vì W03 yêu cầu dưới 1 giây, quy tắc tính, đường dẫn và quyền không đổi.

## Còn mở

- Chưa có màn hình. W01–W06 chỉ đạt phần máy chủ, chặng 2 làm màn hình và bài thử Chrome.
- Trên GitHub (Ubuntu), lượt [46e2616](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51585923194) đạt toàn bộ, ghi thêm sau.
- Nguồn ngoài, nhập tệp, K03, K04 và N1 vẫn mở. B7-C1 chưa đạt.
- Chi phí mỗi lần ghi tăng theo số năm của sổ. Ở cỡ 5 năm, mỗi lần ghi giữ máy chủ khoảng 0,3 giây.
