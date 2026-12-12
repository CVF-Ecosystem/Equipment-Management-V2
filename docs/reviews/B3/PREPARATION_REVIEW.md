# Rà soát độc lập hồ sơ chuẩn bị B3 và B5

12/12/2026 · Astra · Đủ làm tài liệu chuẩn bị. B3-C1 vẫn thiếu bằng chứng máy sạch. B5-C1 còn ba lựa chọn nghiệp vụ chưa quyết định. Chưa giao thực hiện.

- Đối chiếu [phiếu máy sạch](CLEAN_HOST.md) với [lộ trình](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) và [bộ thử](../../../tests/b3/run.py) tại aac2fbd. Đã bổ sung lệnh H2 dùng đúng bản giải nén và xác nhận Git có gói draft.2. Bài thử trên máy cũ không chứng minh nguồn gốc máy mới.
- Đối chiếu [ma trận](../../specs/B5_IDENTITY.md) với [quy tắc B2](../../specs/B1_B2_CONTRACT.md), [hợp đồng phiên](../../specs/B2_OPENAPI.json) và [tám đường dẫn B3](../../../platform/b3/api.ts). Đã ghi giới hạn ba vai trò, bổ sung thử con trỏ giữa hai phiên cùng tài khoản và chỉ rõ hai khóa khác nhau khi tranh đóng phiếu. Dùng cùng khóa có thể trả kết quả cũ.

Chỉ đọc mã và kiểm tra tài liệu. Không cài đặt, chạy ứng dụng, thử máy mới hoặc xác nhận quyền thật. Không sửa mã, hợp đồng hay tiêu chí.
