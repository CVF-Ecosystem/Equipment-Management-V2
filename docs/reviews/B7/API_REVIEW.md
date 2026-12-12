# B7-C1 · Rà độc lập giao tiếp và quyền Checklist

13/12/2026 · b6review · Nền 71b5d82 · [Đề xuất 0.1](../../specs/B7_CHECKLIST_API.md) · [Mẫu JSON](../../specs/B7_CHECKLIST_API.json) · [Quyền B5](../../specs/B5_IDENTITY.md) · [Giao dịch B7](../../specs/B7_CHECKLIST_DATA.md)

**Đề nghị nhận bản thiết kế sau hai điểm đã làm rõ.** Khi người vận hành gửi lượt, máy chủ xác định nguồn. Chỉ quản lý chọn nguồn khi đổi lịch. Mẫu xem đề nghị P2 đã có phiên bản và số giờ thay thế để quản lý đối chiếu trước khi quyết định.

## Kết quả rà

- So bằng mã 11 thao tác và 8 trường hợp tài khoản. Cả 88 ô khớp giữa văn bản và JSON. Mã 401 khi hết phiên, 403 khi sai vai trò và 404 khi ngoài phạm vi phù hợp với thứ tự kiểm tra đã nêu. Quyền tạm tính theo giờ máy chủ, gồm lúc bắt đầu và loại lúc kết thúc. Quyền chính còn hiệu lực được giữ. Cần kiểm lại quyền cả khi gửi lại.
- Đọc và kiểm tra cấu trúc 31 ví dụ, đủ mã K01–K09 và K06b. Đối chiếu phương thức, vai trò, khóa ghi, nội dung gửi lại, kết quả và trường hợp mất quyền. Tài khoản quản lý không gửi thay. Phân biệt ba dạng câu bắt buộc trống với chuỗi số không. Đúng 25 giờ không báo, 25.001 giờ có cảnh báo. K05 ngắt sau câu đầu và kiểm tra vị trí đọc là nhánh riêng bằng văn bản.
- K06 chặn chốt khi chưa đủ điều kiện. [K06b](../../specs/B7_K06B.json) giữ riêng 10 và 17 giờ, ẩn tổng và cảnh báo. P1 cũ bị từ chối. Đề nghị P2 phiên bản 1 thay 10 bằng 8 giờ. Duyệt đúng phiên bản và gửi lại cùng khóa cho tổng 25. Bác P2 trên nhánh riêng giữ cảnh báo và tổng trống.

Đây là đối chiếu tài liệu và dữ liệu mẫu. Chưa chạy yêu cầu Checklist, thử đồng thời, kiểm tra phân quyền thực tế hoặc khôi phục giao dịch trên PostgreSQL. Cần kiểm tra các phần này cùng B5 và H2 sau khi đủ điều kiện triển khai. B6 P01–P04 còn mở, chưa giao xây dựng B7.
