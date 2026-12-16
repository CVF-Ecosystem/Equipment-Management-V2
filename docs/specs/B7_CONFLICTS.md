# B7-C1 · Quyết định xử lý xung đột chỉ số

16/12/2026 · [Phụ lục 1.1](../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Ca K01 và K02](B7_CHECKLIST_CASES.json) · [Dữ liệu](B7_CHECKLIST_DATA.md) · [Quyền](B7_CHECKLIST_API.md) · [Ví dụ](B7_CHECKLIST_API.json)

## Đã có và còn thiếu

[Phép tính L01–L03](../reviews/B7/hours/RESULT.md) đã thử sáu thứ tự nhận, giữ xung đột, chọn hoặc loại bằng quyết định truyền vào, mốc 06 giờ, số phần nghìn và ngưỡng 25 giờ. [K06](../reviews/B7/periods/REVIEW.md) đã phân biệt mốc bị tranh chấp với nhóm đến sau. Chưa có mô hình quản lý quyết định theo phiên bản danh sách ứng viên, quyền hiện hành, lịch sử và khóa gửi lại. Dùng lại calculate trong hours.mts. Không thay đổi các mô-đun đã rà hoặc hợp đồng H1–H3, T01–T06.

## Phạm vi thử

1. K01. Mô hình tuần tự một xe tại một đơn vị, dữ liệu tự tạo. Với mốc 90 và các lượt A, B, C, đối chiếu danh sách với mẫu list. Giữ ba lượt và một nhóm xung đột, không nhảy qua nhóm đầu. SELECT B có lý do cho 11 giờ. EXCLUDE_ALL không có mã chọn cho 13 giờ. Kiểm quyết định ở nhóm muộn không đổi mốc sớm hợp lệ.
2. Kiểm quyền quản lý đúng đơn vị khi đọc, quyết định và phát lại. Chặn sai ứng viên, sai hành động, thiếu lý do, sai phiên bản, quyết định trùng hoặc cũ và đổi nội dung cùng khóa. Gửi lại hợp lệ trả kết quả cũ, không thêm sự kiện. Nhận thêm ứng viên cùng thời điểm phải làm mất hiệu lực quyết định trên tập cũ và yêu cầu xử lý lại, giữ lịch sử. Lưu người, thời điểm, căn cứ, phiên bản và kết quả cùng nhau. Lỗi giữa chừng không thay đổi trạng thái. Không để bên gọi sửa lịch sử qua dữ liệu trả về.
3. K02. Đối chiếu limit0 và limit1 qua cùng mô hình trên mốc giao năm 05:59:59.999 và 06:00:00.000 giờ Việt Nam, gồm biểu diễn UTC và lượt trùng giá trị. 25.000 không báo, 25.001 báo. Không sao chép thuật toán.
4. Chạy node --test tests/b7/*.test.mjs với TZ UTC và Asia/Ho_Chi_Minh, kiểm kiểu strict, B1, H2, Python. Rà độc lập trước nhận. Chưa kiểm chứng quyền thật, khóa đồng thời, ghi bền, nguồn ngoài, thiết bị, màn hình hay ghép các mô-đun. Nhóm tích hợp giữ phần đó sau B6. Chưa đóng B7.
