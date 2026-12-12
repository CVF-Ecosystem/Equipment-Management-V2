# B7-C1 · Rà độc lập phép tính giờ L01–L04

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B7_HOURS_LOCAL.md) · [Ca thử](../../../specs/B7_HOURS.md) · [Bàn giao sau sửa](updated/worker-return.json) · [Kiểm tra](final/reviewer-fast.json)

Bản b39b0b0c sau f51af6f đạt 10/10 dưới UTC và Asia/Ho_Chi_Minh. Khi thử thêm, tôi phát hiện hai lỗi. Nhóm 07 giờ sau mốc đầu ngày có hai số khác nhau, một số báo thay đồng hồ, vẫn cho tính 15 giờ sang ngày kế. Một xung đột đầu ngày 02 cũng chặn nhầm kỳ ngày 03–04 dù cả hai mốc độc lập.

Tôi sửa cục bộ platform/b7/hours.mts trong vai trò rà độc lập. Tách việc chờ xác nhận đồng hồ khỏi xung đột tại đầu hoặc cuối kỳ. Nhóm thực hiện bổ sung hai ca hồi quy. Không đổi mục tiêu, thiết kế, phạm vi, quyền, tác động hay người giữ Git. Giữ nguyên hai kết quả bàn giao.

Đã đối chiếu cây 927208bedaf219df56a1325efff9c26e5f506c64 và chạy lại node --test tests/b7/hours.test.mjs. Đạt 12/12 ở mỗi múi giờ. Kiểm tra bổ sung trong bộ nhớ đạt sáu ca biên và 2.048 phép so trên 256 tổ hợp xung đột trong tám ngày. Giữ chặn khi giảm hoặc thay đồng hồ. Xung đột thông thường chỉ chặn các kỳ cần mốc đó. Sau khi có hai mốc độc lập 115 và 130, kết quả là 15 giờ.

Đề nghị nhận riêng phép tính mẫu, gồm mốc 06 giờ, ngưỡng 25 giờ, lựa chọn ứng viên đã xác minh từ ngoài, chia lại kỳ và đối chiếu tổng K06b. Chưa kiểm tra quyền, chốt hoặc duyệt thật, lưu trữ hay tích hợp ứng dụng. B6 P01–P04 và B7 còn mở.
