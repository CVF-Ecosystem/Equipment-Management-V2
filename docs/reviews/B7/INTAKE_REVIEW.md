# B7-C1 · Rà độc lập thiết kế một đầu nhận chỉ số

16/12/2026 · Nền rà tại `b2d6ad7` · [Đặc tả](../../specs/B7_INTAKE.md) · [Kết quả đối chiếu trước](RECHECK_REVIEW.md)

Risk: R2
Worker: V2 orchestrator, B7_INTAKE spec author
Reviewer: Sol

Đồng ý với ranh giới thiết kế trong bộ nhớ. Một đầu nhận sở hữu sổ mã và biên nhận dùng chung, giữ phép tra phân công hiện có và chỉ chuyển bản chỉ số đã xác minh từ trạng thái chuẩn bị ghi sang kỳ đúng xe, đúng đơn vị. Cách này xử lý hai điểm đã thấy trên mẫu: hai đầu nhận cấp trùng `R1` và phép tính kỳ hiện nhận dữ liệu từ đầu vào được giả định đã kiểm tra. [Mô hình nguồn](../../../platform/b7/sources.mts) · [Phân công](../../../platform/b7/handover.mts) · [Tính kỳ](../../../platform/b7/periods.mts)

- Một lần công bố gồm lượt, câu trả lời, chỉ số, nguồn gốc, kỳ, đề nghị, lịch sử, biên nhận và vị trí nhập. Điều kiện thử phân biệt lỗi kỹ thuật phải bỏ toàn bộ, số đọc hợp lệ được lưu cùng trạng thái chờ xử lý, và dữ liệu sai cần giữ riêng để đối soát. Mất phản hồi sau công bố phải phát lại biên nhận gốc theo quyền hiện hành. Dòng đã nhập ở vị trí kế tiếp chỉ được xác nhận vị trí khi liên tục và không có dòng chờ chặn. [Quy tắc dữ liệu §3](../../specs/B7_CHECKLIST_DATA.md)
- Quyền hiện hành được kiểm trước khi đọc biên nhận. Phân công nội bộ áp dụng cả ở lúc phát sinh và lúc nhận; nguồn và đơn vị lịch sử được tra theo từng thời điểm. H2 giữ hai loại bản ghi riêng, mã có số 0 đầu, liên kết tường minh, giá trị trước, cờ hợp lệ và nội dung chuẩn hóa. Không thêm trường vào tệp H2. [Quy tắc giao tiếp](../../specs/B7_CHECKLIST_API.md) · [Đặc tả liên kết](../../specs/B7_LINK.md)
- Cần ghi rõ lịch của N4 trước khi giao thử. Ví dụ Handover cũ nhận lượt ngày 02 trước khi chốt, rồi mới chuyển tay lượt sang kỳ. Khi ghi chung, hãy chốt kỳ ngày 03 trước rồi mới gửi lượt ngày 02, giữ cùng người được giao tới hết cả hai thời điểm. Dùng nhánh riêng chuyển giao trước lần gửi hoặc phát lại để kiểm ca từ chối. Nhánh nguồn X giữ mốc đổi riêng, dùng phiên bản theo giờ phát sinh. Dùng đúng biên 05:59:59.999 và 06:00:00.000 theo mẫu K02, gồm cách ghi UTC tương đương. [Tám tổ hợp cũ](RECHECK_PROBES.md) · [Ca K02](../../specs/B7_CHECKLIST_CASES.json)

Đã kiểm lại bản đặc tả có SHA-256 theo dòng LF là `a6e80bec7e11e35c4ffd7262eb45995a4223e3450eaf2b04355dbd54d7d8abaa`. N4 đặt hai lượt phát sinh ngày 02 đến sau lệnh chốt ngày 03 lần lượt 1 và 2 ms, trong khi NV01 vẫn được giao xe. Nhánh đổi người kiểm riêng việc từ chối người cũ, lượt hồi tố của người mới và phát lại khi đã mất quyền. Mốc đổi sang X và các biên giờ Việt Nam cùng UTC được ghi rõ. Đặc tả cũng phân biệt `previous=null` với 0, yêu cầu `valid` kiểu boolean và giữ đúng ba chữ số thập phân. Phần làm rõ đã đạt, các ca N1–N5 có thể quan sát trong mô hình tuần tự.

Đây là rà thiết kế và hiện trạng mã. Chưa có lần ghi chung được xây hoặc chạy trong lượt này. Ghi bền, chạy đồng thời, quyền thật, thiết bị và ghép ứng dụng vẫn do nhóm tích hợp xử lý sau B6. B6 và B7 còn mở.
