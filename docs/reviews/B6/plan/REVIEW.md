# B6-C2 · Rà độc lập lập phiếu, chuyển loại và gia hạn

13/12/2026 · [Phạm vi](../../../work_orders/B6_PLAN_LOCAL.md) · [Ca thử](../../../specs/B6_PLAN.md) · [Sau sửa](updated/worker-return.json) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_PLAN_LOCAL implementation team
Reviewer: b6review

Đã đối chiếu 11 tệp từ 9deb8cf đến cây a2df100677b5ce40b7e3f5e442da7e6f2a11559f. Chạy thử độc lập từ tests/b5/plan_lab.py với trial('api') và trial('web') trong hai tiến trình riêng trên bản biên dịch sẵn. PostgreSQL 16.14 tại máy, chỉ dữ liệu tự tạo. API 17ac06624489 và Chrome 6316fcdb3667 đạt.

- J07 · Tạo phiếu cùng khóa đồng thời chỉ có một kết quả tạo. Không để chuyển xe còn phiếu mở. Đã thử giao, ghi nhật ký và hoàn tất. Không lẫn phiếu tại nơi khác dù trùng mã xe.
- J08 · Chuyển qua lại giữ mã phiếu, người phụ trách, hạn, nhật ký và phiên bản phiếu. Từ chối sai quyền, sai nơi, trước giao, sau đóng và phiên bản cũ. Phiếu đột xuất chưa có hạn phải nhập hạn khi đổi thành kế hoạch.
- J09 · Gia hạn hai lần cùng giờ giữ thứ tự, hạn cũ và mới, người ghi, lý do. Đọc lại sau khi khởi động dịch vụ vẫn khớp. Dòng gia hạn cùng mã khác lý do kích hoạt đối soát, để trống hạn và chặn sửa kế hoạch. Phiếu khác không bị ảnh hưởng.
- J10 · Thử hai thay đổi cùng phiên bản, đóng đồng thời với gia hạn, tạo cùng lúc chuyển xe, gửi lại trước mốc 24 giờ một mili giây và đúng mốc. Chrome 1200 và 390 px mất phản hồi sau khi lập, gửi lại đúng khóa và nội dung. Duy nhất một phiếu đã giao phiên bản 2 với bốn lần thay đổi kế hoạch.

## Sửa tại chỗ và kiểm tra lại

Người rà sửa hai điểm trong platform/b3/web/plan/main.tsx. Trang đóng phiên trên máy chủ khi từ chối người dùng không có quyền quản lý và giải thích hạn bắt buộc khi chuyển phiếu đột xuất chưa có hạn. Thêm kiểm tra trong tests/b5/plan_journey.js. Không đổi chính sách quyền, dịch vụ hay phạm vi. Nhóm thực hiện biên dịch và kiểm tra lại tại cây 2cddc0d99b94458cf798ddad243267d2e69642ab. Chrome độc lập ae0ede90dd23 xác nhận yêu cầu kiểm tra lại phiên vừa bị từ chối trả 401 và không còn thông tin phiếu trên trang.

Đề nghị nhận riêng J07–J10 trên mẫu tại máy, kèm [kết quả chạy lại](RESULT.md) J01–J06, B6-C1, Python và H2 của nhóm thực hiện. Quyền gia hạn của quản lý là giả định thử. Nhóm bảo trì giữ B6-C2 mở cho đại tu, lịch định kỳ, đồng hồ, đổi chu kỳ và xử lý trùng. Chưa xác nhận tương thích toàn bộ V1, thiết bị thật hoặc phát hành.
