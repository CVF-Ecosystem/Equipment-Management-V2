# B7-C1 · Rà độc lập từ gửi Checklist đến chốt kỳ

16/12/2026 · Kho V2 tại `263fd24d9a9169187b3d352161306e8a4bc188bc` · Node 24.19.0

Risk: R2
Worker: V2 orchestrator, synthetic evidence recheck
Reviewer: Sol

Đã dùng chỉ số do Handover trả về làm đầu vào cho Periods qua đầu vào chuẩn của Node. Hai mô hình được tạo một lần cho cùng xe và đơn vị. Mỗi lần tiếp nhận chỉ số là một lệnh riêng trong bài thử. [Ca gốc](../../specs/B7_CHECKLIST_CASES.json)

| Tình huống | Quan sát độc lập |
|---|---|
| Gửi lượt, phát lại và đổi người | Lượt có chỉ số 90.000 giữ đúng liên kết và phiên bản nguồn 4. Gửi lại cùng khóa trả lượt cũ; đổi thành 91.000 bị chặn. Sau bàn giao, người cũ mất quyền, người mới không gửi được lượt có thời điểm thuộc phân công cũ. Quản lý cũng không xem được lượt dưới đơn vị khác. |
| Lượt muộn, tranh chấp và chốt kỳ | Chốt 90.000 → 115.000 ở 25.000 giờ. Hai lượt muộn 100.000 và 101.000 cùng mốc làm đề nghị bị chặn. Chọn lượt 101.000 cho đề nghị 11.000 và 14.000; đề nghị cũ hết hiệu lực. Duyệt một lần, gửi lại trả biên nhận cũ và tổng vẫn 25.000. Đưa lại cùng chỉ số vào Periods bị từ chối vì mã đã có. |
| Thay đồng hồ và chốt kỳ mới | Với chuỗi 125.000 → 4.000 → 6.000, xác nhận 7.000 giờ đã chạy và mốc mới 6.000. Chỉ số 9.000 tiếp theo cho 3.000 giờ trong kỳ mới và chốt được. Gửi lại trả biên nhận cũ, phiên mất quyền bị từ chối. Hạn tháng và lịch đại tu được giữ. |

Điều phối báo tám nhánh thử bổ sung cùng kết quả với hai điểm nhận Sources và Handover. Nhánh Sources đã thử chuyển sang nguồn X đúng 08:00, số đọc đứng riêng và số đọc có liên kết. Tôi độc lập chạy lại bộ B7 đạt 76/76 ở từng múi giờ UTC và Asia/Ho_Chi_Minh. Kiểm kiểu strict, B1 21 ví dụ và H2 draft.2 24/24 đều đạt.

Khi thử gom dữ liệu từ hai điểm nhận độc lập, Sources và Handover cùng cấp mã `R1` cho hai lượt khác nhau và Periods từ chối lượt sau. Periods chặn một chỉ số khác đơn vị. Khi cùng đơn vị, nó nhận số đọc mẫu đúng định dạng có nguồn `WRONG` và phiên bản 999, vì đầu vào phép tính hiện được giả định là đã kiểm tra. Các kết quả thành công ở trên vẫn phụ thuộc vào việc chuyển đúng chỉ số từ cùng một đường nhận.

Trước khi ghép vào ứng dụng, đề nghị đặc tả một đầu mối tiếp nhận có mã chỉ số dùng chung và kiểm tra nguồn, phiên bản, đơn vị, liên kết trước khi chuyển sang Periods. Bổ sung ca chạy lại khi gián đoạn giữa tiếp nhận và tính kỳ, kèm kỳ vọng ghi một lần, giữ đúng nguồn gốc và tránh mất lượt. Lần rà này không sửa mã. Lưu bền, thao tác đồng thời, quyền thật, thiết bị, nguồn ngoài và màn hình vẫn ngoài phạm vi. B6 và B7 vẫn mở.
