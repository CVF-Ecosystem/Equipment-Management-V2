# B0-C1 · Kiểm kê môi trường V2 ngày 12/12/2026

[Tiêu chí B0-C1](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Danh mục tệp tại thời điểm kiểm tra](B0_FILES.txt)

**Đích thử đề xuất** là một đơn vị giả lập trên môi trường cục bộ riêng. Người vận hành báo hỏng trên điện thoại, quản lý phân công và tra lịch sử, kỹ thuật viên ghi việc rồi đóng phiếu. Kế hoạch thử trên web với hai phương tiện giả. Chưa dựng ứng dụng, cơ sở dữ liệu hay tài khoản.

| Kiểm tra | Kết quả tại máy |
|---|---|
| Danh tính | Git root trùng thư mục QLBT_TBI_V2. Chỉ có origin, cả đọc và ghi đều trỏ CVF-Ecosystem/Equipment-Management-V2. README ghi Tiền - Tân Thuận Port (Blackbird) và Thạch - Tân Thuận Port. |
| Tệp | 59 đường dẫn trước khi thêm hồ sơ kiểm kê, gồm 25 trong docs, 20 trong scripts, 4 trong .cvf, 2 trong CVF_SESSION, 3 thuộc .github, .vscode và knowledge, 5 ở thư mục gốc. Không có liên kết tượng trưng trong danh sách. |
| Cấu hình | Workflow duy nhất chạy kiểm tra CVF khi tạo pull request hoặc đẩy lên main. Cấu hình trình soạn thảo chỉ chọn thư mục và PowerShell. Không có dự án Apps Script, workbook, bộ dữ liệu ứng dụng hay tệp môi trường trong danh sách. |
| Đích kết nối | Tìm theo mẫu trên 59 tệp không thấy URL triển khai Apps Script, liên kết trực tiếp đến bảng tính hay thư mục Drive, chuỗi kết nối PostgreSQL, JDBC hoặc đầu khóa riêng. Không kiểm tra tài khoản, bí mật trên GitHub, máy chủ hoặc cấu hình tạo động. |

Tái kiểm bằng `git rev-parse --show-toplevel`, `git remote -v` và `git ls-files --cached --others --exclude-standard`. Danh mục giữ nguyên ảnh chụp trước khi tạo hai tệp B0. Thư mục tạm .cvf/runtime phục vụ kiểm tra hình ảnh được bỏ qua. Lặp lại khi có cấu hình ứng dụng.

## B0-C2 · Nguyên tắc tiếp nhận ban đầu

| Tài sản | Nguồn và phiên bản | Hướng xử lý |
|---|---|---|
| Sơ đồ và dữ liệu thử | Sơ đồ tự dựng ngày 12/12/2026. Mẫu nghiệp vụ chưa tạo. | Dùng sơ đồ trong README. Tự tạo mẫu ở B0-C3, dùng định danh hư cấu. |
| Quy tắc và ánh xạ dữ liệu | H1 và H2 trong roadmap bản 1 | Chỉ đối chiếu đặc tả đã rà soát. Viết triển khai V2 độc lập. |
| Công cụ và dữ liệu chuyển đổi | Gói H3 chưa có phiên bản | Chưa tiếp nhận. Chỉ dùng mẫu giả trước khi xác minh quyền, nguồn và đối soát. |
| Mã cũ, tệp nhân sự, workbook, cấu hình, lịch sử | Bản tham chiếu QLBT_TBI | Loại khỏi kho V2. Tạo cấu hình và kho dữ liệu riêng. |
| Thư viện và gói phân phối | Chưa chốt công nghệ hay số phiên bản | Trước khi thêm từng gói, ghi nguồn, phiên bản, quyền sửa và phân phối, yêu cầu bảo mật cùng phương án thay thế. |

Bước tiếp theo là lập bộ mẫu B0-C3 với trường hợp gửi lại, ngoài quyền, đồng thời đóng phiếu và còn phiếu mở. Chưa xác nhận quyền phát hành hay lựa chọn công nghệ.
