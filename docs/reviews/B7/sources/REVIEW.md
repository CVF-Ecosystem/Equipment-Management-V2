# B7-C1 · Rà độc lập lịch nguồn và phiên bản Checklist

16/12/2026 · [Phạm vi tại 6bb5580](../../../work_orders/B7_SOURCES_LOCAL.md) · [Kết quả thử](RESULT.md) · [Biên nhận bàn giao](first/worker-return.json) · [Biên nhận rà độc lập](final/reviewer-fast.json)

Risk: R2
Worker: B7_SOURCES_LOCAL implementation team
Reviewer: Sol

Đề nghị nhận riêng K03–K05 và K09 của mô hình tuần tự trong bộ nhớ. Tôi đã rà hai tệp mới được phép thêm. Mã Git của nội dung là `633df4bb4699de05b3d0c945456069e8466112db` cho mô hình và `046fd086cfdbbc4896d6b6ef19ba3e2944335a5a` cho ca thử. Không phát hiện lỗi cần sửa trong phạm vi lượt này. [Mô hình](../../../../platform/b7/sources.mts) · [Ca thử](../../../../tests/b7/sources.test.mjs)

- K03–K04. Tôi đối chiếu thêm 180 tổ hợp tại mốc đổi nguồn và đổi đơn vị, có khoảng hở, chồng 1 ms hoặc khớp đúng mốc. Đảo thứ tự lịch vẫn cho cùng kết quả. Lịch đổi từ bản 4 chỉ tạo một bản 5 và một sự kiện khi chạy lần lượt hai yêu cầu.
- K05. Tôi chạy thêm ca dùng chung mã `0007` cho lượt nội bộ và lượt nguồn X. Lỗi sau câu đầu giữ nguyên toàn bộ trạng thái đã quan sát. Thử lại tạo đúng lượt nguồn X. Gửi lại cả hai mã trả đúng từng lượt mà không ghi thêm sự kiện. Sửa bản sao lịch, vị trí và sự kiện trả về cũng không đổi trạng thái gốc. Tôi đối chiếu thứ tự kiểm quyền trước khi trả dữ liệu đã lưu và việc giữ F1 sau công bố F2.
- K09. Tôi kiểm tra nhánh phân biệt thiếu, null và chuỗi `0`, từ chối câu trùng hoặc lạ, mẫu chưa biết và chuỗi trắng từ H2. Lượt nội bộ mới dùng mẫu đã hết hiệu lực phải nạp lại.

Node 24.19.0 đạt 23/23 ở từng múi giờ UTC và Asia/Ho_Chi_Minh, gồm 11 ca lịch nguồn và biểu mẫu cùng 12 ca tính giờ. Kiểm kiểu strict đạt. Python đạt 45/45, B1 có 21 ví dụ đạt và H2 draft.2 khớp 24/24.

Bằng chứng chỉ bao gồm dữ liệu tự tạo, thao tác tuần tự và quyền giả định. Khóa đồng thời, lưu bền, phân quyền thật, luồng nhập nguồn ngoài, màn hình và các ca tích hợp vẫn do nhóm tích hợp kiểm tra sau B6. Thiết bị B6 P01–P04, B7-C1 đầy đủ và sản phẩm vẫn mở.
