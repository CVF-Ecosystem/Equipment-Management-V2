# B7-C1 · Chỉ số giờ máy kèm lượt Checklist

16/12/2026 · [Phạm vi 32d3c00](../../../work_orders/B7_LINK_LOCAL.md) · [Tiếp nhận](../../../../platform/b7/sources.mts) · [Phân công](../../../../platform/b7/handover.mts) · [Ca thử](../../../../tests/b7/link.test.mjs) · [Bàn giao](first/worker-return.json) · [Rà độc lập](REVIEW.md)

## Đối chiếu A01

Chạy lại [đoạn 2 của phép đối chiếu](../CROSS_CHECK_PROBES.md) trên hai đường gửi Sources và Handover. Mỗi đường dùng một mô hình riêng. Bảng ghi kết quả giống nhau ở cả hai đường.

| Yêu cầu | Trước, d5ec21b | Sau |
|---|---|---|
| Gửi 125.000 | Nhận câu trả lời, không lưu chỉ số | Nhận một lượt và một chỉ số có liên kết |
| Gửi lại 125.000 | Trả lượt cũ | Trả cùng lượt và chỉ số, không thêm sự kiện |
| Giữ A01, đổi thành 126.000 | Trả lượt cũ | KEY_REUSED, bản 125.000 giữ nguyên |

Đã chạy thêm 200 tổ hợp bằng Node qua đầu vào chuẩn. Hai đường gửi, bốn biến thể câu bắt buộc (thiếu, null, trắng, chuỗi 0), năm lựa chọn chỉ số lần đầu và lần sau (bỏ trường, 0.000, 0.001, 125.000, 126.000). Nếu chỉ số khác thì chặn, gồm cả thêm hoặc bỏ chỉ số. Gửi lại bản đầu sau đó vẫn nhận đúng bản gốc. Câu bắt buộc trống được đánh dấu, chuỗi 0 được giữ.

## Nguồn và lịch sử

- Chỉ số nội bộ cần phiên bản nguồn đúng lúc phát sinh. Lượt chỉ có câu trả lời vẫn được nhận theo giao diện cũ. Phân công được kiểm tại lúc phát sinh và nhận qua Handover. Khi đã mất quyền, gửi lại không trả dữ liệu cũ.
- Dùng dữ liệu mẫu đã ánh xạ. Chỉ số đứng riêng và lượt đứng riêng có thể trùng thời điểm hoặc mã nguồn mà không tự nối. Liên kết tường minh cần đúng mã lượt gốc, xe, nơi lập và nguồn. Không sửa định dạng H2. Giữ mã có số 0 đầu, giá trị trước có thể rỗng và cờ hợp lệ.
- Dừng sau câu đầu hoặc sau khi chuẩn bị chỉ số không để lại lượt, chỉ số, khóa hoặc lịch sử mới. Vị trí 40 được giữ, thử lại thành công lên 41. Bản đang làm từng cho khai thêm bộ nguồn bên trong chỉ số khi phát lại và tăng vị trí lên 42. Sau sửa, yêu cầu này bị từ chối trước khi tra kết quả cũ và vẫn ở 41. Phát lại hợp lệ tại vị trí kế tiếp mới lên 42.
- Đầu ra chỉ số đã được đưa trực tiếp vào phép tính với hai mốc. Kiểm chứng này không bao gồm lưu bền, đồng thời, xác thực thật, nhận tệp bên ngoài, giao diện hoặc thiết bị.

## Kiểm tra và phần còn lại

Chạy `node --test tests/b7/*.test.mjs` với TZ lần lượt UTC và Asia/Ho_Chi_Minh trên Node 24.19.0. Bản bàn giao đạt 59/59 mỗi múi giờ gồm 8 ca mới. TypeScript strict với --noEmit --target es2023 --module nodenext --allowImportingTsExtensions. B1 21 ví dụ, H2-V1-20261212-01 draft.2 24/24 và Python 45/45. Giữ nguyên H1–H3 và T01–T06. Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.

Phần 1 của [đối chiếu K01–K09](../CROSS_CHECK.md) được thử trong bộ nhớ. Còn phần 2 chuyển quyết định xung đột sang kỳ và phần 3 chuyển mốc xác nhận thay đồng hồ. Cả hai cần phạm vi riêng. Nhóm tích hợp giữ phần ghép sau B6. B6 và B7 còn mở.

## Sau rà độc lập

Chặn ngày có năm mở rộng khi ghi chỉ số nội bộ vì phép tính giờ chỉ nhận năm bốn chữ số. Sau sửa, 59/59 mỗi múi giờ, 200 tổ hợp gửi lặp và kiểm tra lại vị trí nhập đều đạt. [Bàn giao sau sửa](updated/worker-return.json) · [Rà độc lập](final/reviewer-fast.json).
