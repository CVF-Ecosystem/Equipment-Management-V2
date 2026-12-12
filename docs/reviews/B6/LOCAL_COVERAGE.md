# B6 · Đối chiếu bằng chứng trên máy và phần còn lại

13/12/2026 · Bản V2 111041f · [Tiêu chí](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Bộ thử thiết bị](../../specs/B6_DEVICE.md)

B6-C1, C2 và C3 giữ IMPLEMENTED_UNPROVED. Đã có bằng chứng trên một máy. Chưa có đủ bằng chứng để đóng B6, giao xây dựng B7 hoặc kết luận sản phẩm dùng được trên điện thoại. Có thể chuẩn bị [thiết kế Checklist](../../specs/B7_CHECKLIST_DESIGN.md).

## Bằng chứng theo tiêu chí

| Chủ sở hữu | Bộ thử đã rà | Kết quả và giới hạn |
|---|---|---|
| B6-C1 · Nhóm sửa chữa | [F01–F06](RESULT.md), [F07–F09](close_time/RESULT.md), [F10–F13](history/RESULT.md) | Báo hỏng, ảnh, giao việc, đóng, từ chối thời điểm sai, lịch sử và thời gian dừng. Chưa chứng minh tải lớn hoặc cài mới. |
| B6-C2 · Nhóm bảo trì | [J01–J06](journal/RESULT.md), [J07–J10](plan/RESULT.md), [J11–J14](cycle/RESULT.md), [J15–J18](batch/RESULT.md) | Nhật ký, hoàn tất theo nhóm, chuyển loại, gia hạn, mẫu nhóm xe, chu kỳ giờ và tháng, thay đồng hồ, đại tu. Không suy ra V1 đã xử lý EA-05. |
| B6-C3 · Frontend và API | [D01–D04](offline/RESULT.md), [D05–D08](queue/RESULT.md), [D09–D12](shell/RESULT.md), [D13–D16](reconnect/RESULT.md), [D17–D20](resolution/RESULT.md), [D21–D24](legacy/RESULT.md) | Nháp mã hóa, gửi lại thủ công, đổi người, đối soát và đọc nháp cũ. Trang hướng dẫn tĩnh khi mất mạng chỉ có trong mẫu riêng. Mở lại nháp cần đăng nhập có mạng. |
| Cả ba nhóm | [G01–G04](device/RESULT.md), [G05–G08](linked/RESULT.md), [G09–G12](conflict/RESULT.md) | Hai hồ sơ Chrome trên cùng máy. Chống gửi trùng, cập nhật riêng lịch gắn phiếu, hai phiên tranh ghi và bảo vệ bản đối soát. Hai phiên cùng vai trò dùng hai lần đăng nhập, chưa chứng minh hai thiết bị riêng. |

## Các bước còn lại

Chỉ thực hiện khi có điện thoại thử, máy tính, địa chỉ thử ổn định và quyền riêng cho kết nối. Mỗi nhóm ghi phiên bản, thiết bị, thời gian, số lượng trước và sau, kết quả thực tế, lỗi và việc thu hồi kết nối theo kế hoạch P01–P04. Dùng dữ liệu mẫu. Dừng khi sai quyền, mất nháp, lặp phiếu hoặc sai lịch sử.

| Ca và nhóm | Thao tác cần chứng minh trên thiết bị riêng | Điều kiện đạt |
|---|---|---|
| P01 · C1/C3 | Xoay màn hình, dùng bàn phím, mất kết nối trước và sau khi máy chủ ghi, đóng rồi mở lại, đăng nhập và chọn gửi từng nháp | Không lộ nháp, chỉ một phiếu và một ảnh, còn nguyên nháp chưa gửi. Thử giới hạn 24 giờ, quá hạn giữ đối soát. |
| P02 · C1 | Hai phiên cùng phân công và hoàn thành qua ngày | Một phân công và một lần đóng. Phiên còn lại tải lại thấy đúng kết quả. Đối chiếu 45 phút bằng 20 cộng 25. |
| P03 · C2 | Ghi nhật ký, gắn lịch vào việc kế hoạch, thử lại sau khi mất phản hồi đóng phiếu | Chỉ một sự kiện hoàn tất. Chỉ lịch đã gắn chuyển kỳ theo ngày thực tế. Thiếu số giờ vẫn giữ hạn tháng và yêu cầu xác nhận. |
| P04 · C3 | Đổi người phụ trách khi có nháp, đóng rồi mở lại trình duyệt, ghi lý do đối soát | Không gửi thêm ảnh hoặc phiếu. Chỉ đúng người tạo ở hồ sơ ban đầu thấy bản riêng chỉ đọc. |

## Kiểm tra ngày 13/12

Đối chiếu 16 thư mục có RESULT.md, mỗi thư mục kèm REVIEW.md và final/reviewer-fast.json. Cả 48 tệp khớp Git 111041f sau chuẩn hóa xuống dòng. Lần đếm đầu yêu cầu mọi mục đều PASS nên dừng tại close_time. Đọc lại từng kết quả cho thấy 120 mục PASS, 8 mục CVF-DG-ROLE-01 ghi NOT_APPLICABLE_WITH_REASON tại close_time, conflict, device, history, legacy, linked, reconnect và resolution. Cả 16 biên nhận có mã thoát 0, từng mục ok và không có phát hiện. Không tính mục không áp dụng là đã chạy đạt. Không sửa biên nhận. Chỉ ghi nhận kiểm tra quy trình ở mức INVOKED, không kết luận hành vi quản trị AI.

Chạy lại 45 ca Python, 21 ví dụ B1, 10 ví dụ API trên 8 đường dẫn và 24 ca H2 draft.2 đều khớp. Đây là rà hồ sơ và kiểm tra bổ sung. Chưa chạy lại toàn bộ Chrome hay thử thiết bị thật trong đợt này.
