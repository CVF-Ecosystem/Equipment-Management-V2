# B3-C1 · Kiểm kê trước khi dựng nền tảng

Ngày 12/12/2026 · [Tiêu chí gốc](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Kết quả B2](../B2/READINESS.md) · [Thiết kế](../../specs/B3_PLATFORM.md)

## B0-C1 · Nguồn và biên hệ thống

Mốc c910d3984bde5dd9fb488599d0a46761d548358d trên main. Cây Git 6e6b991a23fbb667753ffd6d5743395aaf59eefc. [Danh sách đối tượng](SOURCE_TREE.txt) được lập bằng git ls-tree -r tại mốc này. Thư mục gốc là QLBT_TBI_V2. Origin trỏ đến [Equipment-Management-V2](https://github.com/CVF-Ecosystem/Equipment-Management-V2). README ghi Tiền - Tân Thuận Port (Blackbird) và Thạch - Tân Thuận Port.

Đích thử là máy cô lập với hai đơn vị giả. Người vận hành báo hỏng, quản lý giao việc và tra lịch sử, kỹ thuật viên đóng phiếu đã nhận. Mục tiêu vận hành sau này là máy chủ nội bộ. Chưa cho thiết bị khác truy cập bản thử.

- Đọc 169 đối tượng tệp thường từ Git và 10 mục trong hai ZIP mẫu. Không có liên kết tượng trưng, kho lồng, workbook, tệp Apps Script, .env, cơ sở dữ liệu lưu sẵn hoặc tệp khóa riêng loại .pem trong danh sách.
- Quét nội dung theo mẫu URL triển khai script.google.com/macros, drive.google.com, docs.google.com/spreadsheets, JDBC, chuỗi kết nối PostgreSQL, đầu khóa riêng và một số tiền tố token GitHub. Không thấy kết quả khớp. Phép quét tĩnh không phát hiện được mọi bí mật, cấu hình động hoặc cấu hình riêng trên máy chủ.
- Kiểm tra backend, tests, .vscode, mô phỏng HTML và workflow. Máy chủ thử nhận địa chỉ 127.0.0.1, cổng tạm và đường dẫn SQLite do bài thử cung cấp. Không thấy tham chiếu chạy vào V1. Tác vụ trình soạn thảo dùng Python và Git. Workflow trên main và yêu cầu hợp nhất chạy kiểm tra kho V2, không có bước triển khai ứng dụng cũ.
- [Bản kiểm kê ban đầu](../B0_ENVIRONMENT.md) vẫn giữ nguyên cho mốc 59 tệp. Trước khi nhận mã triển khai mới phải kiểm tra lại các tệp bổ sung.

## B0-C2 · Phạm vi dùng lại

| Tài sản và nguồn | Quyết định tại mốc này | Giới hạn và phương án nếu chưa có quyền |
|---|---|---|
| HTML và SVG trong docs, mẫu B1, Python và SQL của V2 tại c910d39 | Giữ để đối chứng nội bộ. Tự tạo mã và dữ liệu thử mới cho B3. | Không đưa dữ liệu nhân viên hoặc khóa thật vào bộ mẫu. Chưa quyết định phân phối mã ra ngoài. |
| H2-V1-20261212-01 draft.1 và draft.2 do V1 cung cấp | Giữ hai ZIP gốc để tái hiện. Dùng draft.2 cho đối chiếu tại V2. | Không sửa bản nguồn hoặc đóng gói vào ứng dụng. Khi thiếu quyền dùng lại thì thay bằng tình huống tự tạo. |
| H1, H3, Original và hệ thống đang dùng | Chưa nhận đủ H1, H3 chưa xuất. Không lấy mã cũ, tài khoản, cấu hình, lịch sử hay ảnh thật. | Giữ luật V2 độc lập và bộ dữ liệu tự tạo. |
| Python 3.13.12, SQLite 3.50.4, jsonschema 4.26.0 | Dùng công cụ đã có cho bộ thử B2. | Không đưa vào gói cài B3. Giữ kết quả làm mốc so sánh nếu môi trường thiếu công cụ. |
| Node 24.19.0, Docker CLI 29.10.1, Compose 5.8.1 | Ghi nhận lệnh có sẵn trên Windows, ổ D còn khoảng 140 GiB lúc kiểm kê. Không thấy psql, pg_ctl, postgres hoặc tsc trên PATH. | Không suy ra quyền phân phối, kết nối được Docker hay có máy sạch. Chưa thay đổi hệ thống. |

Mã SHA-256 của hai bản H2 trong Git khớp [chương trình đối chiếu](../../specs/B2_h2_review.py). Mỗi bản có README và bốn tệp JSON. Dùng mẫu không cần đọc kho V1 khi chạy.

## B5-C1 · Phiên thử độc lập

| Phiên mẫu | Hành động được thử | Trường hợp phải từ chối |
|---|---|---|
| Người vận hành A | Báo hỏng xe đang hoạt động thuộc phạm vi và xem lịch sử bản thân theo quyền | Xe ngoài quyền, đã chuyển hoặc trùng mã ở đơn vị khác không cho báo thay. |
| Quản lý A và B | Xem tổng hợp và phân công trong đúng đơn vị | Không dùng mã trùng để đọc phiếu nơi khác. Không phân công người ngừng hoạt động. |
| Kỹ thuật viên | Xem và đóng phiếu được giao | Chưa phân công hoặc giao người khác thì từ chối. Phiên bản cũ không ghi đè. |
| Phiên thiếu hoặc đã khóa | Không cho đọc hay ghi | Kiểm tra lại tại máy chủ kể cả khi gửi lại cùng khóa. |

Dữ liệu do bài thử dựng mới, không đồng bộ danh bạ. Mỗi phiên thử trỏ tới một người giả tại một đơn vị. API tra vai trò từ dữ liệu phía máy chủ. Mã nhân viên tách mã đăng nhập. Chỉ chấp nhận cấu hình thử ở máy cô lập. Trước khi dùng thật, B5 phải xác minh định danh, thời hạn phiên, hai thiết bị, đăng xuất và thu hồi quyền. Chưa nghiệm thu B5. [Các ca B2 làm đối chứng](../../../tests/test_b2.py).

## Điều kiện chuyển bước

Dùng chuẩn phát triển dự án của Core 0daaeb87f48f6599177a0a0b7b35ae61cf378623 bản 2026-11-01. Tách kiểm kê, đánh giá quyền, xác nhận phạm vi, thực hiện và kiểm tra độc lập. Kiểm kê không thay thế bảy ca P01–P07 hay việc xác minh từng gói và phụ thuộc của nó.

## Kết luận kiểm kê

Astra kiểm tra độc lập 169/169 tệp và 10 mục trong hai ZIP. Hai tác giả ghi ở README, lịch sử Git của mốc kiểm kê ghi một tài khoản tạo commit. B0-C1 đạt VERIFIED cho trạng thái c910d39. Đánh giá lại khi thêm cấu hình chạy. B5-C1 có thể tách khỏi bài thử B3 chỉ khi dùng phiên tự tạo trên máy cô lập và kiểm tra quyền ở máy chủ. B5-C1 vẫn UNKNOWN. B0-C2 còn mở với [thành phần và phụ thuộc dự kiến](COMPONENTS.md). Chưa giao triển khai B3.
