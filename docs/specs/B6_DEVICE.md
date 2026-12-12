# B6 · Chuẩn bị kiểm tra trên thiết bị riêng

13/12/2026 · Sau 51e8199 · [Lộ trình](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Lịch sử](B6_HISTORY.md) · [Nháp](B6_OFFLINE.md) · [Nhật ký](B6_JOURNAL.md) · [Đầu vào B7](B7_CHECKLIST_INPUTS.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chủ dự án chọn chuẩn bị và kiểm tra trên máy này trước. Chỉ Chrome, Node, Docker và PostgreSQL có sẵn trên 127.0.0.1, tài khoản, xe, ảnh PNG tự tạo. Không mở mạng ngoài máy, cài gói, truy cập thiết bị riêng, camera, ảnh thật, tài khoản thật, nâng workspace, sửa V1, phát hành hoặc triển khai. Chưa xây dựng B7.

## G01–G04 · Thử tại máy trước

Dùng luồng [queue_lab](../../tests/b5/queue_lab.py) và trang /flow trên cùng máy chủ, hai thư mục hồ sơ Chrome riêng trong dự án, mở lại bằng tiến trình mới. Giữ nguyên địa chỉ và kho khóa suốt lượt. Không chuyển dữ liệu trình duyệt bằng tay. Không thay đổi ứng dụng hoặc lược đồ.

| Mã | Hành động | Bằng chứng bắt buộc |
|---|---|---|
| G01 · B6-C3 | Hồ sơ hiện trường 390 px đăng nhập A-NV01, chặn kết nối từ trang, lưu hai nháp xe 001 kèm PNG mẫu. Đóng Chrome. | Không có phiếu hay ảnh trên máy chủ. Cùng tài khoản trên hồ sơ văn phòng 1200 px không thấy hai nháp. |
| G02 · B6-C1/C3 | Mở lại hồ sơ hiện trường. Đăng nhập sai người không thấy nháp. Đúng người mới mở được hai bản. Chủ động gửi một bản, bỏ phản hồi sau ghi phiếu, gửi lại. | Hai yêu cầu giữ khóa và nội dung, 201 rồi 200, chỉ một phiếu và một ảnh. Nháp còn lại không tự gửi. |
| G03 · B6-C1/C2 | A-M tại văn phòng giao A-NV03. Hồ sơ hiện trường đăng nhập A-NV03, ghi một nhật ký và hoàn thành phiếu. | Đúng người thực hiện, đúng thứ tự, không hiện nháp của người khác. |
| G04 · B6-C1/C2/C3 | Quản lý mở lại lịch sử tại văn phòng. Người tạo mở hồ sơ hiện trường kiểm tra nháp còn lại. | Đếm mở 0, đóng 1. Một ảnh đúng mã băm, một nhật ký, ba sự kiện. Chỉ hủy bản chưa gửi bằng xác nhận rõ trong bộ thử. Chạy lại Python, B1, H2 draft.2 T01–T06. |

## Sau này · Thiết bị thật chưa được phép kết nối

[Máy chủ](../../platform/b3/api.ts) chỉ lắng nghe 127.0.0.1. Điện thoại không thể dùng địa chỉ đó của máy tính. [Kho nháp](../../platform/b3/web/offline/store.ts) dùng IndexedDB và Web Crypto. [Trang mất kết nối](../../platform/b3/web/shell/register.js) hiện giới hạn ở 127.0.0.1 trong bài thử riêng. Không suy ra có thể dùng chung bằng cách đổi địa chỉ. Các lượt thử bảo dưỡng và hàng đợi có cấu hình cơ sở dữ liệu khác nhau, không ghép bằng chứng như một bản cài đặt.

Khi có điện thoại và mạng riêng, chốt riêng với chủ dự án thiết bị, địa chỉ, thời gian, phạm vi truy cập, HTTPS được thiết bị tin cậy và cách thu hồi. Chưa cấp quyền mở cổng, cài chứng thư hay đưa bản thử lên mạng. Chỉ dùng mẫu độc lập sau khi đã rà đường dẫn được phép, không phục vụ tệp điều khiển thử, mật khẩu hoặc khóa ra mạng.

| Mã dự kiến | Phần nhóm phát triển phải chứng minh sau khi có quyền |
|---|---|
| P01 | Lặp G01–G04 trên điện thoại và máy tính riêng, cùng địa chỉ trong cả lượt. Kiểm tra xoay màn hình, bàn phím, đóng và mở lại trình duyệt, mất kết nối thật, đổi người, gửi lại và tra lịch sử. |
| P02 | Hai phiên cùng phân công hoặc đóng phiếu, một lần ghi, phiên còn lại thấy cần tải lại. Kiểm tra lịch sử và số phút qua ngày. |
| P03 | Thử công việc kế hoạch và lịch bảo dưỡng trên hai máy với bộ dữ liệu phù hợp. Kiểm tra nhật ký, liên kết lịch và chỉ một sự kiện hoàn thành khi thử lại. Không dùng ca G03 thay cho thử lịch bảo dưỡng. |
| P04 | Đổi người phụ trách trong lúc có nháp. Giữ kết quả đối soát tại đúng trình duyệt. Không coi mất khóa do kết thúc môi trường mẫu là phép thử chuyển thiết bị. |

Biên bản mỗi lượt cần mã bản dựng, loại thiết bị, phiên bản hệ điều hành và trình duyệt, mã ca, thời điểm Việt Nam, số bản ghi trước và sau, kết quả mong đợi và thực tế, lỗi, người rà và kết quả dọn môi trường. Không ghi bí mật. Dừng nếu lộ dữ liệu, gửi trùng, sai quyền, sai lịch sử hoặc vượt phạm vi. Kết thúc thử, khóa phiên, dừng dịch vụ thử và xác nhận thu hồi kết nối đã cấp. Nhóm sửa chữa, bảo trì và giao diện giữ B6 mở đến khi có bằng chứng thích hợp.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_DEVICE_LOCAL.md --receipt-dir docs/reviews/B6/device/checked --phase pre-dispatch
~~~
