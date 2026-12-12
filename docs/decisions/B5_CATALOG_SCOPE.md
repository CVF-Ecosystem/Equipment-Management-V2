# B5-C2 · Đợt kiểm tra đầu vào danh mục

12/12/2026 · Từ c5b9786. Chủ dự án cho thử Excel và ảnh QR tự tạo, thư viện trong dự án sau rà soát, không camera. Áp dụng chuẩn phát triển dự án Core 0daaeb87 bản 2026-11-01. Giữ kiểm tra quyền của B5-C1, chỉ ở 127.0.0.1, Docker hiện có, không cài máy, không dữ liệu thật. Chỉ tải hai gói npm chính thức sau rà độc lập. Giữ lock và giấy phép, chưa đánh giá phân phối.

## Phụ thuộc và giới hạn lựa chọn cho mẫu

- Dùng Python 3.13 và openpyxl 3.1.5 cùng et_xmlfile 2.0.0 (MIT, đã có theo importlib.metadata) để tạo mẫu. Dùng zipfile và XML chuẩn Python để kiểm tra tập con do chính trình tạo sinh, chỉ XML UTF-8 không DTD, thực thể khai báo, công thức, macro, liên kết ngoài hay nội dung lạ. Không phụ thuộc defusedxml vốn chưa có. Không tải hoặc mở workbook thật.
- Theo metadata [jsqr 1.4.0](https://registry.npmjs.org/jsqr/1.4.0) Apache-2.0 để đọc và [qrcode-generator 2.0.4](https://registry.npmjs.org/qrcode-generator/2.0.4) MIT để tạo, không phụ thuộc chạy kèm. npm chỉ cài hai phiên bản cố định trong platform/b3, bỏ scripts, kiểm tra thay đổi lock và mã toàn vẹn trước dùng. SHA-512 theo thứ tự
  - dxLob7q65Xg2DvstYkRpkYtmKm2sPJ9oFhrhmudT1dZvNFFTlroai3AWSpLey/w5vMcLBXRgOJsbXpdN9HzU/A==
  - mZSiP6RnbHl4xL2Ap5HfkjLnmxfKcPWpWe/c+5XxCuetEenqmNFf1FH/ftXPCtFG5/TDobjsjz6sSNL0Sr8Z9g==
- XLSX tối đa 512 KiB, 32 thành phần, tổng giải nén 4 MiB, mỗi thành phần 1 MiB. Đúng năm bảng, tối đa 200 dòng dữ liệu mỗi bảng, 8 cột, 200 ký tự mỗi ô. Cột mã giữ số 0 đầu. Báo lỗi cấp tệp hoặc bảng, dòng, cột, lý do. Chỉ xem trước qua dòng lệnh, không ghi cơ sở dữ liệu. Thử tệp tốt, sai tham chiếu, trùng mã, cột vai trò, công thức, vượt ngưỡng và sai định dạng.
- PNG tĩnh tối đa 512 KiB, mỗi chiều từ 64 đến 1024 px, kiểm tra trước giải mã trên trình duyệt. Chỉ nội dung V2: và 32 ký tự hex thường sinh ngẫu nhiên theo xe. Không tải ảnh lên máy chủ, không mở URL. Quản lý lấy mã của xe đang hoạt động trong nơi mình. POST /v2/lookup nhận JSON {code}, trả {id,code,lifecycle} sau khi kiểm tra lại quyền đọc và nơi hiện tại. Không ghi mã tra vào URL hoặc nhật ký. Mã sai phạm vi và mã không tồn tại cùng trả 404. Chưa có phiên trả 401, quản trị tài khoản trả 403. Thử Chrome với PNG do ứng dụng tạo.
- Bổ sung SQL sau b5.sql bằng giao dịch, cấm mã trống và trùng theo site, sau bỏ khoảng trắng hai đầu và viết hoa, kể cả xe đã rời nơi. Không gộp lịch sử. Thử trùng dữ liệu trước nâng cấp, hai yêu cầu cạnh tranh, mã khác nơi, giữ số 0 đầu, quay lại và đối chiếu dữ liệu. Giữ bộ thử B3 và B5-C1. H1–H3, T01–T06 không đổi.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B5_CATALOG_LOCAL.md --receipt-dir docs/reviews/B5/catalog/checked --phase pre-dispatch
~~~
