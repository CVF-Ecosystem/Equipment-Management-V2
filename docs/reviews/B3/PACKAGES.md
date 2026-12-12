# B3 · Gói dùng trên máy thử

[Nhóm thành phần và phương án thay thế](COMPONENTS.md)

## 12/12/2026 · Tiếp nhận cho thử nghiệm cô lập

Theo quyết định mới của chủ dự án, cho phép tải từ nguồn chính thức, chạy npm trong dự án và Docker sẵn có trên máy này. [Kiểm kê 183 mục](NPM_INVENTORY.json) ghi từng phiên bản, URL npm chính thức, SHA-512, cờ cài, mã băm tệp khóa. Đã kiểm tra bằng npm ci --ignore-scripts trong thư mục tạm V2, 138 mục dùng ở Windows, 45 mục tùy chọn không cài. Duy nhất fsevents khai báo script cài trong tệp khóa, dành cho Darwin. Không chạy script cài của gói.

React và React DOM 19.3.1, NestJS 11.2.12, pg 8.23.1, Vite 8.4.2, TypeScript 7.0.2. Dùng nguyên bản làm công cụ hoặc phụ thuộc nội bộ theo tệp khóa. Các phương án thay thế theo nhóm ở bảng trên. Phụ thuộc gián tiếp đi theo gói cha. Không rõ quyền thì bỏ hoặc thay gói cha và đánh giá lại. Không phát hành bộ thư viện. Giữ nguyên thông báo và giấy phép đi kèm.

| Giấy phép | Số mục | Quyết định cho mẫu và điều kiện khi xét phân phối sau này |
|---|---:|---|
| [MIT](https://opensource.org/license/mit) | 135 | Dùng, có thể sửa và phân phối kèm thông báo bản quyền và giấy phép. busboy 1.6.0 và streamsearch 1.1.0 thiếu nhãn trong khóa, đã đọc LICENSE của Brian White trong gói. |
| [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) | 24 | Dùng nguyên trạng. Khi phân phối giữ giấy phép, thông báo liên quan, ghi thay đổi nếu sửa. |
| [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) | 12 | lightningcss và biến thể nền tảng dùng nguyên trạng. Nếu cung cấp ra ngoài phải rà nghĩa vụ cung cấp nguồn phần thuộc MPL và thay đổi theo tệp. |
| [ISC](https://opensource.org/license/isc-license-txt), [BSD 3](https://opensource.org/license/bsd-3-clause), [0BSD](https://opensource.org/license/0bsd) | 8, 3, 1 | Dùng nội bộ, có quyền sửa. Giữ thông báo và miễn trừ khi cần, không dùng tên tác giả để quảng bá. |

Dùng máy chủ [PostgreSQL](https://www.postgresql.org/about/licence/) 16.14 nguyên bản trong Docker Linux amd64, ảnh có sẵn postgres:16-alpine ghim postgres@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777. Không phân phối lại ảnh, hệ điều hành hoặc công cụ. Docker Desktop là công cụ có sẵn do chủ máy cho phép dùng. Không suy ra loại thuê bao của tổ chức, không thay đổi tài khoản hoặc chấp nhận điều khoản thay chủ máy. [Điều kiện Docker Desktop](https://docs.docker.com/subscription/desktop-license/). Kiểm tra riêng trước khi chuyển cho đơn vị khác.
