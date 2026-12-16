# B7-C1 · Một đầu nhận cho Checklist và kỳ giờ máy

16–17/12/2026 · [Phạm vi d266631](../../../work_orders/B7_INTAKE_LOCAL.md) · [Thiết kế](../../../specs/B7_INTAKE.md) · [Ca thử](../../../../tests/b7/intake.test.mjs) · [Rà độc lập](REVIEW.md)

## Điều đã thay đổi

[Đối chiếu trước](../RECHECK.md) cho thấy hai bộ nhận độc lập có thể cùng cấp R1. [Intake](../../../../platform/b7/intake.mts) dùng một sổ [nguồn và mã](../../../../platform/b7/sources.mts), kiểm [phân công](../../../../platform/b7/handover.mts) và tự chuyển bản vừa tạo sang [kỳ](../../../../platform/b7/periods.mts) đúng xe và đơn vị. Không cần lấy số đọc từ kết quả trả về để chuyển tay. Mỗi lần thử dùng một đối tượng chung. Mã cấp trong hai đối tượng tạo riêng vẫn có thể trùng.

| Nhóm | Kết quả quan sát trên mẫu |
| --- | --- |
| N1 | Nội bộ 90 lúc 06 giờ ngày 01 và nguồn X 100 đúng 08 giờ ngày 02 có hai mã khác nhau, kỳ 10 giờ. Chạy cả lượt kèm số và số đứng riêng. Không ghép theo thời gian. |
| N2 | Không cho ghi thay, nhận sai xe, giả nguồn, khai phiên bản 999 hay nhận lại sau đổi người. Câu “0” được giữ. Sai liên kết dừng ở vị trí 40 và chỉ tạo một mục đối soát. Chỉ số có valid=false được lưu nhưng không thay đổi vấn đề đồng hồ. |
| N3 | 14 tổ hợp gián đoạn trên ba đường nhận. Lỗi trước công bố không đổi kỳ, sự kiện, mã đã ghi hay vị trí. Mất phản hồi sau ghi thì trả lại kết quả gốc. Phát lại 41 giữ 41. Cùng bản tại 42 chỉ tiến vị trí. Đổi nội dung tại 43 không sửa kỳ. |
| N4 | Cả tám tổ hợp qua một đầu nhận. Nhận hai số muộn 1 và 2 mili giây sau chốt. Chọn 101 cho 11 và 14 hoặc 14.001 giờ, duyệt đúng một lần. Chỉ mức 25.001 vượt ngưỡng. Ca hỗn hợp 10 và 17 ẩn tổng, duyệt cho 25, bác vẫn ẩn tổng. |
| N5 | Sau 125 → 4 → 6, xác nhận 7 giờ đã chạy và dùng mốc 6. Chốt 3 giờ khi nhận 9. Lượt trước mốc vào lịch sử một lần. Xung đột tại mốc hoặc giảm lần nữa giữ kỳ chốt và lịch bảo trì. |

## Kiểm tra và giới hạn

Lần đầu 4/15 ca mới đạt. Dữ liệu thử chứa dấu câu trong khóa và thời gian nhập dạng UTC ngoài định dạng H2. Sửa riêng mẫu để giữ đúng thời điểm, sau đó 15/15 đạt. Thêm ba ca về cách ly, chỉ số không hợp lệ và bản sao dữ liệu. [Bàn giao đầu](first/worker-return.json) gồm 94/94 B7 mỗi múi giờ.

Rà độc lập phát hiện hai đơn vị có thể lần lượt tiến cùng vị trí 41 và 42 nếu nguồn chưa gắn đơn vị. Người rà sửa tại chỗ và bổ sung ca thử. [Lần kiểm lại](updated/worker-return.json) chặn ghi. Thử thêm khi chuyển nguồn cho thấy vị trí vẫn có thể xuất hiện trong phần xem. Bản cuối ẩn cả luồng đó. Đầu nhận dùng đơn vị đã cấu hình hoặc đơn vị duy nhất xác định được lúc tạo mô hình. Nếu không xác định được, đổi nguồn sau đó không tự cấp quyền.

- [Bàn giao bản cuối](corrected/worker-return.json) · [Rà độc lập](return/reviewer-fast.json). B7 đạt 95/95 ở UTC và 95/95 ở Asia/Ho_Chi_Minh, gồm 19 ca mới. TypeScript strict đạt. Kiểm nền B1 đạt 21 ví dụ, giao tiếp 10, H2 draft.2 đạt 24/24, Python 45/45. H1–H3 và T01–T06 không đổi. Chưa xác nhận tương thích hai phía.
- Đối chiếu bổ sung 48 tổ hợp mỗi múi giờ với mốc 90, nhập 100, previous lần lượt null, 0 và 90, hai giá trị valid, nhập kèm hoặc đứng riêng, ngắt sau chỉ số, trước tính kỳ, sau tính kỳ hoặc mất phản hồi. Bản lệnh đầu dùng nhầm giờ UTC cho đầu vào H2, bị từ chối. Dùng giờ +07:00 đúng hợp đồng thì cả 48 giữ đúng giá trị trước, số kỳ, vị trí 41 và trạng thái sau khi gửi lại.
- Chỉ thử tuần tự bằng dữ liệu tự tạo, giả định phiên và đồng hồ đáng tin. Với nhiều xe hoặc đơn vị, mô hình bỏ thông tin bảo trì không xác định được xe thay vì dùng chung cho mọi xe. Chưa thử lưu bền, đồng thời, đăng nhập thật, nguồn ngoài, màn hình và thiết bị. Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.

Nhóm tích hợp B7-C1 giữ phần còn lại. Tiếp theo đối chiếu bằng chứng đã có với tiêu chí B7-C1, ghi riêng điều đã thử ở mô hình và điều cần kiểm khi ghép ứng dụng sau B6. Chưa đóng B6, B7 hoặc sản phẩm.
