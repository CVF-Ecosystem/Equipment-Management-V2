# B6 · Rà độc lập trước khi sửa luồng báo hỏng

23/12/2026 · Opus 5.6, người rà độc lập · [Quy tắc](../../../specs/B6_USABLE.md) · [Phạm vi](../../../work_orders/B6_USABLE_LOCAL.md)

Đã đối chiếu S01–S16 với quyết định của chủ dự án, lộ trình, mã và lược đồ trong `platform/b3`, các quy tắc B5, B6 và các bài thử đã ghim mã băm. Đủ 24 tiêu chí, bằng chứng ghim khớp. Kiểm tra trước giao đạt 6/7, còn thiếu ghi nhận quyền cho lượt này (`ACT_ACTION_MISSING`).

Đã sửa trong đặc tả:

- S01–S04: giữ thứ tự mã lỗi của từng đường, thêm giới hạn nhận dữ liệu, chống dừng máy chủ khi mất kết nối giữa giao dịch, cấm ghi câu thông báo lỗi, chặn thử mật khẩu cùng lúc và dò tên tài khoản.
- S05–S07: thêm ca bị từ chối và tranh chấp, giới hạn đơn vị, thông tin không được mang sang nơi mới. Sửa câu dẫn sai về J13: nơi cũ vẫn ngừng ghi.
- S08–S10: máy chủ tự bỏ thông tin kèm ảnh, giới hạn ảnh chưa gắn phiếu, giữ nháp cũ. Quyền xem của người báo theo ma trận B5, chỉ trên xe đang được giao.
- S11–S16: kiểm lại khi xác nhận nhập, giữ giới hạn tệp đã chốt, ghi lược đồ và sổ phiên bản cùng giao dịch, giới hạn quyền trên GitHub.
- Chung: không sửa lược đồ đã dùng, bài thử đã ghim phải đạt nguyên trạng.

Giới hạn: chỉ rà tài liệu và mã. Chưa chạy bài thử ứng dụng, PostgreSQL, Chrome hay kiểm tra workspace. Bài thử đã ghim mới chỉ đối chiếu với mã.

Việc điều phối phải làm trước khi ghi lệnh giao: ghi quyết định ngày 23/12/2026 vào bàn giao, đổi bước tiếp theo trong trạng thái phiên vì còn ghi J12/K08, mở lại B5-C2 đang ghi VERIFIED ở bảng tiến độ và hồ sơ trạng thái.

Quyết định: chấp nhận S01–S16 theo đặc tả đã sửa, thực hiện sau khi xong các việc trên và kiểm tra đạt 7/7. Không đóng B6 hay sản phẩm.
