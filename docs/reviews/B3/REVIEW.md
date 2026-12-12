# B3-C1 · Rà soát độc lập trên máy hiện có

Ngày 12/12/2026 · Astra, REVIEWER · [Phạm vi](../../work_orders/B3_LOCAL.md) · [Tiêu chí](../../specs/B3_PLATFORM.md)

**Kết luận.** Đạt phần thử cục bộ P01–P07 trên bản sao sạch ở máy đang có. Giữ mở điều kiện máy sạch của P01 và kết luận toàn bộ B3-C1. Máy này đã có Node, Chrome, Python, Docker và ảnh PostgreSQL. Chưa kiểm tra cài trên máy mới, phân phối, đăng nhập thật hoặc triển khai.

## Thay đổi sau lượt đầu

Từ mốc 4e1017f, cây Git bbc809752eab7f7ab74d83578f421f5774fb0127 chạy xong bộ ban đầu, mã lượt 11ae3e1e49e5. Kiểm tra mã phát hiện đổi vai còn giữ nội dung chưa gửi và việc gửi lại có thể dùng chung khóa giữa hai phiếu khi cùng thao tác và nội dung. Theo phạm vi sửa cục bộ, người rà soát sửa [main.tsx](../../../platform/b3/web/main.tsx) để xóa hai ô khi đổi vai và giữ khóa theo cả thao tác lẫn đường dẫn. Thêm kiểm tra người A nhập hai ô chưa gửi rồi chuyển sang người B trong [journey.js](../../../tests/b3/journey.js).

Cây sau sửa 801fc33440af8a1a6b80d87f158b2d3abb66bfab, mã lượt 1fa9e4b934ee. Kiểm tra bổ sung trong bộ nhớ bằng Node với hai hàm retryKey và mutate trích từ mã giao diện, thay hàm gửi bằng bộ ghi khóa. Với hai phiếu A/B/A/B/B cùng nội dung, ba lần đầu giả lập mất phản hồi, hai lần cuối thành công. Phân công cho dãy khóa 1/2/1/2/3, đóng phiếu cho 4/5/4/5/6. Đây là kiểm tra riêng phía gọi. Kết quả HTTP ở P04 được đo riêng.

## Cách chạy và kết quả

Từ thư mục gốc V2, xác nhận git write-tree, dùng git checkout-index --all với tiền tố tuyệt đối ở .cvf/runtime/review-b3/ rồi .cvf/runtime/review-b3-r1/. Mỗi lượt dùng thư mục mới và bộ nhớ đệm npm mới. Các bản sao và nhật ký tạm còn trong V2, ngoài Git. Trình thử dừng tiến trình và dọn tài nguyên Compose do chính lượt đó tạo.

~~~powershell
npm.cmd ci --prefix <copy>/platform/b3 --ignore-scripts --cache <copy>/npm-cache --no-audit --no-fund --registry=https://registry.npmjs.org/
python -B <copy>/tests/b3/run.py
python -B .cvf/runtime/review-b3-r1/docs/specs/B2_h2_review.py draft.2
~~~

Cả hai lượt npm và Python trả 0. Mỗi lượt cài 138 gói, Node 24.19.0, npm 11.17.0. Tệp khóa sau chuẩn hóa LF khớp [kiểm kê](NPM_INVENTORY.json). Ảnh postgres@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777. Các số dưới đây thuộc lượt sau sửa.

| Ca | Kết quả quan sát |
|---|---|
| P01 | Khởi động cục bộ thành công, web mở, API và tác vụ nền sẵn sàng, PostgreSQL 16.14 qua 127.0.0.1 cổng 64313. Chưa có máy sạch. |
| P02 | Thiếu lần lượt sáu cấu hình và dùng nhầm đích tệp đều thoát mã 1, dữ liệu không thay đổi. |
| P03 | Chrome đổi vai không lộ hai ô đã nhập. Tạo phiếu có ảnh, giao, đóng, xem lịch sử và tổng hợp tách hai đơn vị. Mã yêu cầu be54cad1-04e1-4fde-85dc-430cacedd349 nối sự kiện, API và tác vụ nền. |
| P04 | Gửi lại đúng nhận cùng phiếu, đổi nội dung bị từ chối. Trước giao 403/403, sau giao 200/409 và một sự kiện đóng. Bộ H2 draft.2 đối chứng bằng Python khớp 24/24, không suy ra cả 24 ca đã qua NestJS. |
| P05 | Thử hạn 24 giờ ở −1, 0, +1 mili giây cho gửi lại báo hỏng và gắn ảnh nháp. Thiếu ảnh thứ hai không để dữ liệu dở dang. Chưa quét mọi thao tác ở từng mốc. |
| P06 | Ngắt việc 5216d40bf5774b58a1fddad183b68b59. Sau khi hết nhịp báo, ready trả 503 và live trả 200. Khởi động lại, nhận việc hai lần và ghi kết quả một lần. Giữ 5 phiếu, 9 sự kiện, 13 kết quả yêu cầu, 4 ảnh, 3 việc. |
| P07 | Phục hồi riêng qua cổng 55440, thiếu một ảnh trả PHOTO_MISMATCH và thoát 1. Bổ sung ảnh, dữ liệu năm bảng và bốn SHA-256 khớp. Đọc lại lịch sử, thêm phiếu thứ sáu ở bản phục hồi, nguồn vẫn có năm phiếu. Cấu hình chỉ dùng lại chế độ phiên mẫu, tạo lại đường dẫn, cổng và mật khẩu. |

Nhóm nền tảng giữ phần thử máy sạch. B5 tiếp tục chịu trách nhiệm về định danh thật.
