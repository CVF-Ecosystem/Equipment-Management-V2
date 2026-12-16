# B7-C1 · Lịch nguồn và phiên bản biểu mẫu

16/12/2026 · [Thứ tự thử](../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Ca gốc](B7_CHECKLIST_CASES.json) · [Quy tắc dữ liệu](B7_CHECKLIST_DATA.md) · [Quyền dự kiến](B7_CHECKLIST_API.md). Giữ nguyên tiêu chí. Thử hàm thuần hoặc trạng thái trong bộ nhớ với dữ liệu tự tạo và danh tính giả định. Không dùng để cấp quyền thật.

- K03. Đối chiếu xe, đơn vị, nguồn và thời điểm phát sinh theo khoảng gồm đầu, loại cuối. Thử sát 08:00 giờ Việt Nam, đến muộn, thứ tự đảo, khoảng trống và xe khác. Không có đúng một nguồn khớp thì chờ đối soát. Không tự chuyển khi mất kết nối.
- K04. Hai quản lý cùng gửi bản 4. Chỉ một lần lên 5, đóng và mở cùng mốc, lưu người và lý do, không chồng lấn. Thử đổi thứ tự gửi, sai vai trò, khác đơn vị, lý do trắng và mốc lùi. Từ chối phải giữ nguyên trạng thái.
- K05. Thử nguồn X, vị trí 40, mã 0007, F bản 1. Dừng giữa hai câu phải giữ nguyên mọi phần. Thử lại đạt 41, lặp sau mất phản hồi không ghi thêm, đổi nội dung cùng khóa phải đối soát. Giữ câu trả lời và mẫu cũ sau đổi mẫu, điều chuyển. Kiểm quyền nơi lập trước xem hoặc trả lại kết quả. Tắt nguồn ngoài vẫn tiếp nhận nội bộ độc lập.
- K09. Tách câu bắt buộc và tùy chọn. Thiếu, null hoặc trắng nội bộ đánh dấu thiếu nếu bắt buộc, giữ chuỗi 0. Từ chối toàn lượt khi câu lạ, trùng, sai phiên bản hoặc chuỗi trắng từ H2. Không thay đổi hợp đồng H2.

Chạy node --test tests/b7/*.test.mjs dưới UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, chạy lại B1 và H2. Chỉ xác nhận mô hình tuần tự. Giữ thử khóa đồng thời, giao dịch bền, xác thực, màn hình, K06–K08 và đối soát thực cho phần tích hợp sau B6. Không thay đổi T01–T06.
