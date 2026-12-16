# B7-C1 · Rà độc lập cách các mô hình dùng chung số đọc

16/12/2026 · Kho V2 tại `c5590a4748b12e63cfaeaa5337a8a7fdbf038c1b` · Node 24.19.0

Risk: R2
Worker: V2 orchestrator and Terra, cross-model verification at c5590a4
Reviewer: Sol

Chạy lại bộ B7 đạt 51/51 ở mỗi múi giờ UTC và Asia/Ho_Chi_Minh. Đối chiếu bổ sung bằng dữ liệu tự tạo qua đầu vào chuẩn của Node. Cùng hai mốc 90 và 115, cả mô hình xung đột, thay đồng hồ và quản lý kỳ đều tính 25 giờ trước khi có quyết định. Các kết quả sau đây xác định phần còn thiếu để ghép luồng. [Ca gốc](../../specs/B7_CHECKLIST_CASES.json) · [Quy tắc dữ liệu](../../specs/B7_CHECKLIST_DATA.md)

| Tình huống | Kết quả quan sát | Phần còn thiếu |
|---|---|---|
| K01 → K06, chốt 90→115 ở 25 giờ rồi nhận hai lượt muộn 100 và 101 cùng lúc ngày giữa | Ở cả hai thứ tự đến, chọn 101 cho 11 và 14 giờ trong mô hình xung đột. Mô hình thay đồng hồ vẫn giữ hai khoảng trống do tranh chấp. Mô hình kỳ giữ 25 giờ đã chốt, đề nghị tách vẫn bị chặn và duyệt trả `BLOCKED`. Lượt thứ ba làm quyết định đã lưu hết hiệu lực; gửi lại trả biên nhận cũ và giữ trạng thái đang chờ. | Chuyển quyết định đúng phiên bản và tập ứng viên sang phép tính kỳ, rồi lập đề nghị tách có thể duyệt mà vẫn giữ số đã chốt. |
| K08 → K06, giảm 125→4→6, xác nhận 7 giờ đã chạy và mốc mới 6 rồi nhận số 9 | Mô hình thay đồng hồ tính thêm 3 giờ. Mô hình xung đột và kỳ vẫn báo giảm, giờ rỗng. | Dùng chung mốc được xác nhận và phạm vi áp dụng để tính kỳ mà vẫn giữ lịch sử cũ và cảnh báo tháng. |
| K03–K05, K07 và K09 → tính giờ | Mô hình nguồn tiếp nhận bản mẫu theo phân công thử. Mô hình bàn giao chặn người cũ khi mất quyền, chặn người mới dùng thời điểm trước khi được giao và nhận lượt ở đúng mốc. Đưa trực tiếp bản tiếp nhận sang hai mô hình tính kỳ và xung đột trả `INVALID` vì định dạng khác nhau. | Chuyển bản ghi chỉ số đã được xác thực theo xe, đơn vị và nguồn qua ranh giới tiếp nhận. Giữ câu trả lời và bản mẫu đi cùng lịch sử theo hợp đồng. |

Bộ thử riêng vẫn đạt. Lượt này dùng phiên giả định, không sửa mã và không kiểm tra tích hợp ứng dụng, quyền thật, lưu bền, thiết bị hoặc nguồn ngoài. B6 và B7 vẫn mở. [Rà quyết định](conflicts/REVIEW.md) · [Rà kỳ chốt](periods/REVIEW.md) · [Rà bàn giao](handover/REVIEW.md) · [Rà nguồn](sources/REVIEW.md)
