# B4-C1 · Đánh giá độc lập phạm vi mẫu giao diện

Ngày 12/12/2026 · REVIEWER · Nguồn V2 f538b6b và [hồ sơ kiểm tra](../B0_B1_CHECK.md).

- **B0-C3 — đề nghị VERIFIED.** [Thiết kế](../../specs/B0_DESIGN.md) mô tả hành trình, báo hỏng, biên tích hợp và phục hồi. Bảy ca trong [mô phỏng](../../specs/B0_PREVIEW.html) khớp hồ sơ, gồm từ chối, tranh chấp và gửi lại. Kế thừa bằng chứng Chrome đã ghi, chưa chạy lại trình duyệt đợt này. [Thiết kế B3](../../specs/B3_PLATFORM.md) cập nhật đích thử hai đơn vị giả.
- **B1-C1 — đề nghị VERIFIED cho luật độc lập V2.** Ma trận trong hồ sơ gắn điều kiện và ngoại lệ với [bộ ví dụ phiên bản 1](../../specs/B1_CASES.json). Chạy lại python -B docs/specs/check_examples.py đạt 21 ví dụ nghiệp vụ và 10 ví dụ API. [Bằng chứng B2](../B2/RESULT.md) bổ sung tranh chấp và gửi lại. Chưa xác nhận tương thích V1 khi thiếu H1.
- **B4-C1 có thể làm mẫu sau B0-C3.** [Lộ trình](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) dành việc nối API sau B3. [U1–U5](../../specs/B4_PREVIEW.md) chỉ cần HTML, CSS và JavaScript tự viết, dữ liệu giả cùng nháp trong bộ nhớ, trình duyệt cục bộ. Không dùng lại tài sản ngoài, không cài gói, không gọi mạng hay dịch vụ. Vì vậy quyền thư viện B3 còn mở ở B0-C2 không ảnh hưởng mẫu này.
- **B5-C1 vẫn mở.** Đổi vai chỉ minh họa màn hình và tách nháp theo người giả, không xác thực hoặc chứng minh quyền máy chủ. Mất mạng là trạng thái mô phỏng, chưa chứng minh đồng bộ B6. Khi cần tài sản ngoài, định danh, lưu lâu dài hay kết nối phải đánh giá lại phần liên quan.

Ý kiến này chưa giao thực hiện. Nhóm giao diện cần lưu kết quả U1–U5 trên màn hình nhỏ và máy tính trước khi đánh giá B4-C1.
