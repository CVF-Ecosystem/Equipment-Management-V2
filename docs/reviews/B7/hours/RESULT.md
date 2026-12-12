# B7-C1 · Phép tính giờ thử tại máy

13/12/2026 · [Phạm vi](../../../work_orders/B7_HOURS_LOCAL.md) tại f51af6f · [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Ca thử](../../../specs/B7_HOURS.md) · [Bàn giao sau sửa](updated/worker-return.json)

Node 24.19.0 trên Windows. Chạy node --test tests/b7/hours.test.mjs với TZ lần lượt UTC và Asia/Ho_Chi_Minh. Kiểm kiểu bằng TypeScript có sẵn, chế độ strict, không xuất tệp. Mô-đun [hours.mts](../../../../platform/b7/hours.mts) chỉ nhận các dòng trong bộ nhớ đã được kiểm quyền và nguồn từ trước. Không kết nối dịch vụ.

| Ca | Kết quả quan sát |
|---|---|
| L01 | Đúng 06:00 theo giờ Việt Nam được chọn kể cả đầu năm từ giờ UTC, trước một mili giây bị bỏ. Loại lượt không hợp lệ, xe và đơn vị khác. |
| L02 | Giữ ngày thực qua khoảng trống. 25.000 giờ không báo, 25.001 và 26.000 báo. Thiếu đầu, giảm và thay đồng hồ có lý do riêng. |
| L03 | Sáu thứ tự của A, B, C đều giữ xung đột. Chọn B cho 11 giờ, loại cả nhóm cho 13 giờ. Từ chối quyết định cũ, thiếu lý do hoặc chọn sai ứng viên. |
| L04 | Nhận thêm lượt giữa kỳ tách 25 thành 10 và 15. Đối chiếu 6 trạng thái K06b và nhánh bác P2. Khác mốc thì tổng rỗng, khớp mốc thì 8 cộng 17 được 25. Chỉ kiểm số học từ trạng thái cung cấp, không thử thao tác duyệt hay lưu. |

## Lịch sử đối chiếu

Bản đầu b39b0b0 đạt 10/10 ca mỗi múi giờ. Người rà phát hiện hai lỗi ngoài bộ ban đầu. Cờ thay đồng hồ ở nhóm muộn cùng giờ bị che bởi xung đột, còn xung đột thông thường giữ khóa cả khi hai mốc sau đã độc lập. Người rà tách trạng thái chờ đồng hồ khỏi tranh chấp mốc. Nhóm bổ sung hai ca hồi quy. Lần so lại trong bộ nhớ đầu tiên lỗi cú pháp ở đường dẫn mẫu. Sau khi sửa cách gọi, bản cũ đạt 10 và trượt đúng hai ca mới. Bản 927208b đạt 12/12 ở mỗi múi giờ. [Bàn giao ban đầu](returned/worker-return.json) và sau sửa đều không có phát hiện quy trình, mỗi lần có 6 mục đạt và 1 không áp dụng.

Python 45/45, B1 21 ví dụ, API 10 ví dụ trên 8 đường dẫn, H2 draft.2 khớp 24/24. Đã đối chiếu lại tài liệu 23 trường, 31 ví dụ, 88 ô quyền và số học mẫu. Bằng chứng quy trình ở mức INVOKED, không xác nhận hành vi quản trị AI.

Nhóm tích hợp còn phải kiểm nguồn, mẫu và lượt, quyền, giao dịch, xác nhận đồng hồ, nghiệp vụ kỳ chốt, giao diện và luồng đầy đủ. B6 P01–P04 và B7 còn mở. Không dùng dữ liệu thật, không thay H2 hoặc V1 và không phát hành.
