# B6-C2 · Lập kế hoạch, chuyển loại và gia hạn

13/12/2026 · [Phạm vi 9deb8cf](../../../work_orders/B6_PLAN_LOCAL.md) · [Quy tắc](../../../specs/B6_PLAN.md) · [Thử tại máy](../../../../README.md)

Chạy lại bằng `python -B tests/b5/plan_lab.py` trong V2. Cơ sở dữ liệu PostgreSQL 16.14 riêng từng lượt, Node 24.19.0, Chrome và Docker tại máy Windows, chỉ có mẫu tự tạo. Đã kiểm tra đường dẫn phục vụ và đăng nhập A-M trong lượt d07338967eb5.

## Kết quả tích hợp

- J07–J08 · API eb6cf75c9cb4 kiểm tra quyền theo nơi, vai trò và trạng thái. Phiếu mở chặn hoàn tất chuyển xe. Chỉ chuyển loại sau khi giao, giữ mã, người nhận, ghi chú và hạn đã có. Phiếu đột xuất chưa có hạn cần hạn tương lai khi chuyển sang kế hoạch.
- J09 · Hai lần gia hạn cùng thời điểm phân biệt theo số lần. Khởi động lại vẫn đúng hạn và giữ giờ mở gốc. Khi đưa vào hai bản ghi có cùng định danh gia hạn nhưng khác lý do, chỉ phiếu đó chờ đối soát, không trả hạn và từ chối gia hạn tiếp.
- J10 · Thử đồng thời hai thay đổi, đóng với gia hạn, lập với điều chuyển. Gửi lại trước 24 giờ 1 ms trả kết quả cũ, đúng 24 giờ bị từ chối. Lượt trước tại cổng 57519 kỳ vọng không còn phiếu XN-02 sau điều chuyển, bỏ sót chính phiếu đã đóng dùng thử xung đột. Sửa phép kiểm để đòi đúng mã phiếu cũ nếu chuyển thành công. Giữ nguyên luật lưu lịch sử tại nơi lập. Thử lại đạt.
- Chrome ba44c8e8a1be · 390 và 1200 px. Mất phản hồi sau khi lập, gửi lại một lần, phân công A-NV03, chuyển hai chiều, gia hạn rồi đăng xuất. Từ chối kỹ thuật viên vào trang quản lý. Đối chiếu còn đúng một phiếu đã giao, phiên bản 2, bốn lần thay đổi kế hoạch gồm một lần gia hạn. Không phát hiện dữ liệu nhạy cảm trong phần nhật ký được kiểm.

## Kiểm tra lại và giới hạn

B6-C1 API 1e5bd0b4083c và Chrome 3daa5e5fd5b9 đạt, gồm phân trang 26 xe và 26 dòng lịch sử. J01–J04 API 638cb3a24a4e và Chrome 783bf3982998 đạt, bốn phiếu đóng, một còn mở. J05–J06 đạt 11/11 bài Node. Python 45/45, ví dụ B1 21, API 10. H2-V1-20261212-01 draft.2 khớp 24/24 ca T01–T06, không đổi quyền V2.

H1-V1-20261212-01 v1.0.0 chỉ áp dụng phần gia hạn, SHA-256 eaedc486b6522050e94f6b0166c0e209bced80227ef81982311c6604eec54349. Giả định thử quản lý tại nơi phụ trách được gia hạn có lý do. Không thay đổi V1, H3 chưa đối chiếu. Không có kết luận tương thích toàn bộ hay bằng chứng điều khiển AI. Các kiểm tra quy trình đã chạy ghi ở mức INVOKED theo biên nhận.

B6-C2 còn mở. Nhóm bảo trì tiếp tục đại tu, lưu và điều chỉnh lịch bảo dưỡng, thay đồng hồ, thiếu chỉ số, kiểm tra trùng và kế hoạch đang mở. B6-C3 xử lý bản nháp riêng. Chưa phát hành hay triển khai.

## Kiểm tra bổ sung sau rà độc lập

Hai sửa đổi cục bộ trong giao diện do người rà thực hiện. Sau khi dựng lại trang, Chrome 4254d2f0cf02 đạt và thử lại chính phiên kỹ thuật viên vừa bị từ chối trả 401. Trong lượt bổ sung 048a99cae665 dùng trình thử tạm trong bộ nhớ, tạo phiếu đột xuất xe 001, giao A-NV03, chọn phiếu và ghi lý do. Kiểm tra nhãn yêu cầu hạn ban đầu, nút chuyển vẫn khóa. Nhập 09 giờ ngày 10/08/2030, chuyển thành công và nhãn đổi sang hạn mới khi gia hạn. API xác nhận PLANNED. Không thêm lượt bổ sung này vào bộ chạy mặc định.
