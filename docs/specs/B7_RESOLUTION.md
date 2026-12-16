# B7-C1 · Chuyển quyết định xử lý xung đột sang kỳ giờ máy

16/12/2026 · [Phát hiện 2](../reviews/B7/CROSS_CHECK_REVIEW.md) · [Thứ tự thử](../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [K01, K02](B7_CONFLICTS.md) · [K06, K06b](B7_PERIODS.md) · [Quy tắc dữ liệu](B7_CHECKLIST_DATA.md).

## Phạm vi

Trong bộ nhớ, một xe tại một đơn vị. Dùng lại Conflicts và calculate. Chuyển quyết định đã kiểm tra từ nhóm xung đột đến phép tính và Periods. Kiểm tra đúng xe, đơn vị, phiên bản và toàn bộ ứng viên. Không nhận trực tiếp lựa chọn chưa xác minh từ bên gọi. Giữ hành vi cũ khi không có quyết định. Không thay H1–H3 hoặc T01–T06.

## Kết quả cần đạt

1. Chốt 90 ngày 01 đến 115 ngày 03, nhận muộn A 100 và B 101 cùng 06:05 ngày 02 theo cả hai thứ tự. Trước xử lý không cho duyệt. Chọn B có lý do. Kỳ mở tính thành 11 và 14 giờ. Kỳ chốt giữ 25, có đề nghị tách duyệt được, đề nghị trước hết hiệu lực. Bác giữ 25. Duyệt chỉ thay một lần, giữ lịch sử và trạng thái chốt. Không cộng thành 50.
2. K01 loại cả nhóm, dùng C 103 lúc 06:05:01 cho 13 và 12. Không có C thì không tạo mốc giả. Giữ mốc sớm khi nhóm xung đột ở sau. Kiểm lại K02 và cảnh báo thay đồng hồ. Tránh để quyết định cũ vô hiệu hóa cờ thay đồng hồ mới.
3. Khi có thêm ứng viên cùng thời điểm, mở lại đúng nhóm, chặn quyết định và đề nghị cũ, tính lại kỳ liên quan kể cả kỳ liền kề. Gửi lại yêu cầu đã thành công sau kiểm quyền chỉ trả biên nhận cũ. Kiểm thử nhóm khác không đổi. K06b giữ riêng số chốt và số mở, ẩn tổng khi khác mốc, không làm mất tổng ngoài vùng ảnh hưởng. Thử duyệt, bác và hai kỳ chốt liền nhau.
4. Chỉ quản lý đúng đơn vị còn quyền mới được quyết định. Chặn sai mã, thiếu lý do, đổi nội dung cùng khóa và phiên bản cũ. Thử lỗi trước khi ghi. Không đổi một phần quyết định, lịch sử, khóa, kỳ hay đề nghị. Không cho sửa trạng thái qua bản trả về. Chạy bộ B7 dưới UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, B1, H2 và Python, rà độc lập.

Phần 3 về xác nhận thay đồng hồ và lịch sử đồng hồ cần phạm vi riêng. Không ghép ứng dụng, thử thiết bị, ghi bền, xác thực thật hay xử lý đồng thời. Nhóm tích hợp giữ phần ghép sau B6. Chưa đóng B7.
