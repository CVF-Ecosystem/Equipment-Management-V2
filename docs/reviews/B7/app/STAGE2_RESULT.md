# B7 · Kết quả chặng 2 của Checklist giờ máy trong ứng dụng (W01–W06, màn hình)

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL trong Docker, Chrome, 127.0.0.1. [Đặc tả](../../../specs/B7_APP.md) · [Rà độc lập](STAGE2_REVIEW.md) · [Chặng 1](STAGE1_RESULT.md)

## Đã làm

- Vận hành có mục Checklist: chọn xe đang được giao, nhập giờ và câu trả lời, xem lại, gửi, nhận biên nhận, xem lượt của mình. Mất phản hồi thì gửi lại đúng lượt đó.
- Quản lý có mục Giờ máy: Lượt đã ghi, Cần đối soát, Kỳ giờ máy, Mẫu câu hỏi.
- Tổng quan thêm số xe cần đối soát, mở đúng xe. Lịch bảo dưỡng hiện chỉ số Checklist mới nhất, có nút đưa vào ô nhập, không tự ghi.

## Kiểm tra

- `python -B tests/run_all.py --jobs 3` trên mã cuối: 66 nhóm đạt, 0 lỗi, 34,3 phút. Mã và bài thử không đổi trong lúc chạy.
- Lượt chạy đầy đủ trước đó đạt 48 trên 50 nhóm. Nhóm `b6/app` đạt đủ 20 bước nhưng Chrome trả lời muộn một yêu cầu sau khi bài thử ngừng giữ yêu cầu. Nhóm `b5/usable_lab` hết 900 giây khi các bước đã chạy đều đạt. Mã ứng dụng không đổi. Điều phối sửa `tests/b6/browser.mjs` để chỉ bỏ qua đúng câu trả lời muộn đó, và `tests/run_all.py` để chạy hai bài dài theo từng phần độc lập, nên 50 nhóm thành 66. Người rà phần báo cáo đã [xem lại và chấp nhận](../../B8/REVIEW.md) hai chỗ sửa này ngày 25/12/2026.
- Năm nhóm bài thử Chrome mới, 54 bài, gồm chuỗi trọn từ ghi hai ngày đến thay đồng hồ, chốt kỳ và lịch bảo dưỡng chờ xác nhận, ở 390 và 1200 px, có bàn phím.
- Người rà tìm và sửa ba lỗi mức trung bình cùng các lỗi mức thấp. Làm hỏng thử 19 quy tắc: 17 bị bài thử phát hiện, hai kiểu còn lại có lớp chặn khác theo mã.
- Chặng 1 đạt trên GitHub tại [46e2616](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51585923194).

## Còn mở

- Mã chặng 2 đạt trên GitHub ở [lượt chạy tại 7fe227e](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51616808685), lượt tại 82f31bc bị lần đẩy sau hủy. Chưa thử điện thoại thật, trình đọc màn hình.
- Sổ 5 năm đã chốt hết: gửi lượt 640–680 ms, ca nặng nhất 887 ms. Phần dư dưới 1 giây ở ca này ít.
- Khoảng ngày có thay đồng hồ không có tổng. Xác nhận đồng hồ không hoàn tác được và không hỏi lại lần hai.
- Rời mục Giờ máy thì bản mẫu đang soạn mất. Đóng trang thì Checklist đang nhập mất.
- Hỏi chủ dự án khi thử cuối: người hết quyền trên xe có được xem lại lượt cũ không, bộ câu hỏi thật của từng nơi.
- Nguồn ngoài, nhập tệp, K03, K04 và N1 vẫn mở. B7-C1 chưa đạt.
