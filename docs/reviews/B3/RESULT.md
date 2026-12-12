# B3 · Kết quả thử tại máy ngày 12/12/2026

[Tiêu chí P01–P07](../../specs/B3_PLATFORM.md) · [Cách mở](../../../README.md) · [Bài thử](../../../tests/b3/run.py) · [Luồng Chrome](../../../tests/b3/journey.js)

Cây Git 801fc33440af8a1a6b80d87f158b2d3abb66bfab gồm mã trên nền 4e1017f, trước khi thêm hồ sơ kết quả. Có thể lấy lại đúng mã thử từ thư mục platform/b3 và tests/b3 của commit chứa báo cáo. Lượt 513cf6d10a4b. Windows, Python 3.13.12, Node 24.19.0, npm 11.17.0, Docker 29.10.1, Compose 5.8.1. [Danh sách và mã băm gói](NPM_INVENTORY.json), [nguồn](PACKAGES.md). PostgreSQL 16.14 Linux amd64 dùng ảnh đã có postgres@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777.

## Tái hiện

Tại gốc V2 với chỉ hai thư mục mã mới được đưa vào vùng chờ Git. Thư mục đích phải mới. Các lệnh dựng và thử sau trả 0. Các lệnh con gồm biên dịch hai cấu hình TypeScript, Vite, Compose, psql, Node, Chrome, pg_dump và pg_restore nằm trong run.py. Trình chạy kiểm tra mã thoát, trừ tiến trình kiểm tra từ chối và tiến trình chủ động dừng. Không lưu mật khẩu trong báo cáo.

~~~powershell
$tree = git write-tree
$dir = "$pwd\.cvf\runtime\clean-$($tree.Substring(0,8))"
git checkout-index --all "--prefix=$($dir.Replace('\','/'))/"
npm.cmd ci --prefix "$dir\platform\b3" --cache "$dir\npm-cache" --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org/
python -B "$dir\tests\b3\run.py"
python -B -m unittest discover -s tests
python -B docs/specs/check_examples.py
python -B docs/specs/B2_h2_review.py draft.2
python -B tests/b4/check_ui.py
ruff check --no-cache tests/b3
~~~

## Đối chiếu

| Ca | Cần chứng minh | Quan sát |
|---|---|---|
| P01 | Dựng lại từ nguồn | 138 gói từ bộ nhớ đệm npm trống, SHA-256 khóa chuẩn LF 49b8af46dff4718a54cd91d1ad14dd256af6febb75eb3bab6ced0a795094308f. Web mở được, live và ready 200, có nhịp nền. Bản sao sạch trên máy hiện có. Chưa chứng minh máy hoàn toàn mới. |
| P02 | Sai cấu hình dừng trước ghi | Thiếu lần lượt B3_ENV, B3_FILES, B3_PORT, B3_SESSION_MODE, B3_DB_PORT, B3_DB_PASSWORD và dùng thư mục test cho restore đều thoát 1. Nội dung năm bảng nghiệp vụ và ảnh không đổi. |
| P03 | Hai đơn vị, tám đường dẫn | Chrome đổi A sang B không giữ nội dung nhập. XN-01 tại A báo với PNG, giao, đóng. A có 1 phiếu đóng phiên bản 3 và 3 sự kiện, B có 0. Yêu cầu 419e86a7-a708-4995-a903-451f443dc3eb nối sự kiện với việc 80f23fb45a8c4bbd8727f202d9645399, MATCH. |
| P04 | T05c và gửi lại | NestJS trước giao 403/403 ASSIGNEE, sau giao 200/409 STALE, chỉ một sự kiện đóng. Gửi lại cùng phiếu, đổi nội dung 409 KEY_REUSED, khác đơn vị 404. Riêng H2-V1-20261212-01 0.1.0-draft.2 đối chiếu 24/24 bằng Python. Không suy ra cả 24 qua NestJS. |
| P05 | Hạn 24 giờ và hoàn tác | Còn 1 ms dùng được, đúng hạn và quá 1 ms đều 409 với gửi lại và ảnh nháp. Thiếu ảnh thứ hai trả 409, ảnh và năm bảng giữ nguyên. Không tự xóa. |
| P06 | Dừng sau khi nhận việc | ready 503, live 200. Khởi động lại PostgreSQL, API và tiến trình nền. Việc 1404cc1922574506b13505c4346d6b7a nhận lần 1, nhận lại lần 2, một MATCH. Trước và sau có 5 phiếu, 9 sự kiện, 13 kết quả gửi lại, 4 ảnh, 3 việc. |
| P07 | Phục hồi đích riêng | Dừng ghi, sao lưu cấu hình không mật khẩu, tệp và cơ sở dữ liệu. Thiếu ảnh đã gắn thoát 1 PHOTO_MISMATCH. Bù ảnh rồi khởi động, khớp cả năm bảng, lịch sử và SHA-256 của 4 tệp. Ghi thêm chỉ ở đích thành 6 phiếu, 10 sự kiện, 14 kết quả. Nguồn không đổi. |

## Sai lệch và giới hạn

Biên dịch ghép sớm báo thiếu API rồi sai kiểu giải nén và trường sắp xếp. Đã sửa và dựng lại thành công. Web chỉ gọi tổng hợp cho quản lý, giữ thứ tự lịch sử của API. Lượt đầu 5f94755c đạt luồng chính nhưng thiếu ca nhập dở. Rà soát phát hiện cần xóa nội dung khi đổi vai và tách khóa theo đường dẫn phiếu. Đã sửa và chạy lại toàn bộ. Kiểm tra khởi động riêng với --serve dùng tín hiệu ngắt trong Python để thử đường dừng.

45/45 kiểm tra Python, 21 ví dụ B1, 10 mẫu API và 4 khung B4 đạt. B4 vẫn là mẫu riêng. Không có đăng nhập thật, đồng bộ ngoại tuyến, nhập H3 hoặc thử cài trên máy mới. Không thay đổi hợp đồng V1. Không thử dữ liệu thật, không mở mạng cho đơn vị, không đánh giá quyền phân phối. B3-C1 giữ IMPLEMENTED_UNPROVED. Các kiểm tra quy trình trong biên nhận ở mức INVOKED theo từng controlId, không chứng minh hành vi AI.
