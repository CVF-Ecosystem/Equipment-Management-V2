# B7-C1 · Rà độc lập thứ tự thử và L01–L04

13/12/2026 · b6review · [Phụ lục 1.1](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Phạm vi](../../../work_orders/B7_HOURS_LOCAL.md) · [Ca thử](../../../specs/B7_HOURS.md) · [Rà độc lập](independent/pre-dispatch.json)

Đồng ý điều chỉnh thứ tự thử theo quyết định của chủ dự án. Phụ lục cho phép tách riêng phép tính giờ trong bộ nhớ khi chờ P01–P04. Bản gốc tại ddbdaa0 vẫn có mã băm bắt đầu 84cd9020. Cả hai bảng đối chiếu có 24 tiêu chí, chỉ chọn B7-C1, giữ nguyên phần nghiệm thu 172a8d40 và chủ sở hữu. Mã băm phụ lục eea3cf7d khớp lệnh thử. Phụ lục có hiệu lực sau khi ghi Git.

Đã kiểm tra lại 21 ví dụ B1 và H2 draft.2 khớp 24/24. Dữ liệu mẫu đã xác minh nguồn đủ để thử ngày Việt Nam, giờ phần nghìn, thiếu mốc, thay đồng hồ, xung đột và tính lại kỳ. Cần chạy dưới UTC và Asia/Ho_Chi_Minh, đối chiếu cả nhánh bác P2 và kiểm tra không sửa dữ liệu gốc. Không dùng kết quả để chứng minh quyền, giao dịch hoặc duyệt thật.

Giữ các lần rà chưa đạt trước khi sửa bảng đối chiếu. [Lần đã sửa](scoped/pre-dispatch.json) và lần độc lập đều đạt sáu mục, còn ACT_ACTION_MISSING. Không cấp quyền tại đây. Chỉ bắt đầu sau khi liên kết đúng phạm vi, kiểm tra đạt và ghi Git. Giới hạn 150 phút, chỉ platform/b7 và tests/b7, không nối mạng hay ghép ứng dụng. B6 và B7 còn mở. Chưa giao B7-C2.
