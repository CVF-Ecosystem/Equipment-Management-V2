# B7-C1 · Mốc thay đồng hồ và chốt kỳ

16/12/2026 · [Phạm vi tại 13b0199](../../../work_orders/B7_METER_LOCAL.md) · [Tiêu chí](../../../specs/B7_METER.md) · [Rà độc lập](REVIEW.md)

## Kết quả trên một xe mẫu

Ở 49b540c, sau chuỗi 125 → 4 → 6, lịch sử đã nhận xác nhận của quản lý nhưng phần tính kỳ vẫn báo giảm ở lượt 9 và từ chối chốt. Nay [phần tính kỳ](../../../../platform/b7/periods.mts) nhận xác nhận trực tiếp, dùng [quy tắc chung](../../../../platform/b7/meter.mts) với [lịch sử](../../../../platform/b7/handover.mts). Hai đối tượng tạo riêng không tự đồng bộ.

| Tình huống | Kết quả |
| --- | --- |
| Quản lý xác nhận đã chạy 7.000 giờ, chỉ số hiện tại 6.000 | Lưu 7.000 riêng, giữ kỳ cũ. Không tự chia giờ cho từng ngày thiếu căn cứ. |
| Lượt tiếp theo 9.000 | Xem riêng kỳ mới được 3.000 giờ và chốt được. Tổng có kỳ chưa rõ vẫn để trống. |
| Sau đó giảm còn 1.000 | Chờ xác nhận mới. Gửi lại yêu cầu cũ không thay mốc. Hạn tháng và lịch đại tu giữ nguyên. |
| Chênh 24.999, 25.000 và 25.001 | Chỉ trường hợp cuối có cảnh báo vượt 25 giờ. |
| [Xung đột](../../../../platform/b7/conflicts.mts) tại mốc đã xác nhận | Giữ quyết định cũ, chặn kỳ phụ thuộc khi mốc chưa chắc chắn. Cờ thay mới phải được xem xét lại. |
| Lượt đến muộn | Trước mốc thì tách để đối soát lịch sử. Sau mốc thì tính lại kỳ mở. Kỳ chốt chỉ thay đổi khi duyệt đề nghị còn hiệu lực. |

## Bằng chứng

- [Tám ca mới](../../../../tests/b7/meter.test.mjs) gồm cả hai thứ tự nhận, gửi lặp, đổi nội dung cùng khóa, từ chối sai quyền, lỗi ngay trước khi ghi, đề nghị hết hiệu lực, duyệt và bác. Toàn bộ B7 đạt 76/76 ở UTC và 76/76 ở Asia/Ho_Chi_Minh. TypeScript strict đạt.
- Đối chiếu riêng 186 tổ hợp giữa hai cách tính với bốn mốc 0, 0.001, 6, 99.999, tám mức chênh từ −0.001 đến 90 giờ, ba giá trị giờ đã chạy và hai trạng thái cờ. Bỏ tổ hợp cho chỉ số âm. Đã kiểm số giờ, cảnh báo, tổng kỳ mới, gửi lại và kết quả chốt. Chạy lại 200 trường hợp gửi chỉ số và 288 trường hợp xử lý xung đột với kỳ.
- B1 đạt 21 ví dụ và 10 ví dụ giao tiếp, H2 draft.2 đạt 24/24, Python 45/45. H1–H3 và T01–T06 không đổi. Chưa xác nhận tương thích hai phía.
- [Bàn giao](first/worker-return.json) · [Rà soát](final/reviewer-fast.json). Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.

## Giới hạn

Chỉ dùng mẫu trong bộ nhớ, xử lý lần lượt, giả định thông tin phiên và thời gian do bên gọi cung cấp đáng tin cậy. Chưa có luồng chỉnh lịch sử đã tách, lưu bền, xử lý đồng thời, xác thực thật hoặc ghép ứng dụng. Tiếp theo đối chiếu K01–K09 trên cùng bộ mẫu từ nhận chỉ số đến chốt kỳ. B6, B7 và sản phẩm còn mở.
