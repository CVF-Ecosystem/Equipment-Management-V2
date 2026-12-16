# B7-C1 · Xử lý xung đột và mốc đầu ngày

16/12/2026 · [Phạm vi 78cf092](../../../work_orders/B7_CONFLICTS_LOCAL.md) · [Mô hình](../../../../platform/b7/conflicts.mts) · [Ca thử](../../../../tests/b7/conflicts.test.mjs) · [Bàn giao](first/worker-return.json) · [Rà độc lập](REVIEW.md)

## K01 · Khi hai lượt cùng giờ nhưng khác số

Mốc đầu là 90. Lúc 06:05:10 có A bằng 100 và B bằng 101. Lượt C lúc 06:05:11 bằng 103. Giữ đủ ba lượt, không lấy C trước khi xử lý xung đột. Trên hai nhánh riêng, chọn B có lý do cho 11 giờ, loại cả nhóm có lý do cho 13 giờ. Nếu đã có mốc hợp lệ sớm hơn, xử lý xung đột muộn không đổi mốc sớm.

Khi danh sách thay đổi, quyết định trên danh sách cũ không áp dụng cho nhóm mới. Gửi lại đúng yêu cầu đã thành công trả về kết quả cũ sau khi kiểm quyền, không ghi thêm. Người mất quyền không lấy lại được kết quả. Lỗi trước khi ghi không làm thay đổi lượt, quyết định hoặc khóa.

Kiểm thêm qua Node với sáu thứ tự của A, B, C, ba lựa chọn ban đầu và tám chỉ số từ 98 đến 105 của lượt D đến muộn cùng thời điểm. B dùng UTC, A và D dùng giờ Việt Nam. Cả 144 tổ hợp đều mở lại nhóm, giữ trống số giờ, từ chối quyết định sai phiên bản và cho phép chọn D trên phiên bản mới. Lịch sử có đúng hai quyết định.

## K02 · Ranh giới ngày và ngưỡng cảnh báo

Tại mốc giao năm, bỏ lượt 05:59:59.999 và chọn 06:00 giờ Việt Nam, tương ứng 23:00 UTC hôm trước. Lượt trùng giá trị chỉ tạo một mốc. Từ 100 lên 125.000 không cảnh báo, lên 125.001 có cảnh báo.

## Đối chiếu phần đã thử riêng

| Ca | Kết quả tại máy | Phần còn phải đối chiếu khi ghép |
|---|---|---|
| K01, K02 | [Tính giờ](../hours/RESULT.md) và quyết định trên danh sách có phiên bản | Chuyển quyết định sang kỳ giờ máy và lịch sử đồng hồ |
| K03–K05, K09 | [Nguồn, mẫu và gửi lại](../sources/RESULT.md) | Giữ nguồn gốc, mã lượt và phiên bản khi chuyển chỉ số sang tính giờ |
| K06, K06b | [Lượt muộn và kỳ chốt](../periods/RESULT.md) | Đối chiếu lại mốc và đề nghị chờ khi có quyết định mới |
| K07, K08 | [Bàn giao và thay đồng hồ](../handover/RESULT.md) | Quyền thực tế, lịch sử sau xác nhận và lịch bảo dưỡng |

Các dòng này ghi kết quả của từng phần. Chưa thử luồng xuyên suốt, ghi bền, tranh chấp đồng thời, đăng nhập, nguồn ngoài, màn hình hoặc thiết bị. Nhóm tích hợp giữ phần ghép sau B6. Mỗi mô hình xung đột xét một xe tại một đơn vị, dùng phiên, thời gian và dữ liệu giả định.

## Kiểm tra

Tại gốc V2, chạy `node --test tests/b7/*.test.mjs` với TZ lần lượt UTC và Asia/Ho_Chi_Minh. TypeScript strict với --noEmit --target es2023 --module nodenext --allowImportingTsExtensions cho năm tệp .mts trong platform/b7. Bản bàn giao đạt 51/51 mỗi múi giờ, gồm 8 ca mới. B1 21 ví dụ, H2-V1-20261212-01 draft.2 24/24. Không đổi H1–H3 hoặc T01–T06.

Python lần đầu đạt 44/45, test_invalid_and_interrupted của phần ảnh báo WinError 10053. Chạy riêng ca này và chạy lại toàn bộ 45/45 đều đạt. Chưa xác định nguyên nhân, không sửa mã ảnh. Kiểm tra quy trình ở mức INVOKED, không xác nhận hành vi quản trị AI.

## Sau rà độc lập

Đổi dữ liệu hồi quy K02 từ 90 và 115 sang đúng mẫu 100, 105, 125.000 và nhánh 125.001. Không đổi mã tính. Thử 24 thứ tự của bốn lượt gồm hai mã trùng giá trị tại mốc 06 giờ, mỗi thứ tự hai nhánh. Đạt 48/48, kiểm lại 144 tổ hợp K01 và 51/51 ca mỗi múi giờ. [Bàn giao sau sửa](updated/worker-return.json) · [Rà độc lập](final/reviewer-fast.json).
