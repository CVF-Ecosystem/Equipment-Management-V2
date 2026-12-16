# B7-C1 · Đối chiếu tiêu chí Checklist trên mẫu

17/12/2026 · V2 `0fe4d7bbe47d63db02a8b275c516119bf21ff4a3` · [Lộ trình](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Phụ lục thứ tự thử](../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Rà độc lập](LOCAL_COVERAGE_REVIEW.md) · [Lệnh thử](LOCAL_COVERAGE_PROBES.md)

**B7-C1 giữ IMPLEMENTED_UNPROVED.** Các phép tính và đường tiếp nhận đã chạy trên mẫu. Chưa đủ bằng chứng nghiệm thu ứng dụng. Ưu tiên làm rõ cách xác nhận xe vừa thay đồng hồ ngay cả khi số mới cao hơn số cũ.

## Kết quả theo điều kiện nghiệm thu

Mỗi dòng ghi điều đã quan sát và phần nhóm tích hợp còn phải kiểm. Dùng [đầu vào K01–K05](../../specs/B7_CHECKLIST_INPUTS.md), [K06–K09](../../specs/B7_CHECKLIST_DESIGN.md) và [quy tắc dữ liệu](../../specs/B7_CHECKLIST_DATA.md). Kết quả lịch sử giữ nguyên tại phiên bản được ghi trong từng hồ sơ.

| Điều kiện | Bằng chứng tại máy | Phần còn lại |
| --- | --- | --- |
| Mẫu có phiên bản, câu trống · K05, K09 | [Nguồn](sources/RESULT.md) và [đầu nhận](intake/RESULT.md) giữ lượt cũ sau đổi mẫu. Câu bắt buộc thiếu, null và trắng đều báo thiếu. Nội bộ chuẩn hóa trắng thành null, giữ “0”. Câu tùy chọn trống không báo. H2 không nhận chuỗi trắng. | Kiểm hiển thị trước khi gửi, đổi mẫu giữa hai phiên và đọc lịch sử sau khởi động lại. |
| Nguồn tùy chọn, tắt Google · K03, K05 | Ở cả hai cấu hình không có luồng ngoài và luồng X tắt, nhập ngoài trả OFFLINE. Nội bộ vẫn nhận, tính, chốt kỳ hợp lệ và trả đúng khi gửi lại. | Chưa chạy ứng dụng với Google tắt. Kiểm cài mới khi thiếu cấu hình, mất kết nối, không tự đổi nguồn. Chỉ thử dịch vụ ngoài nếu được phép riêng. |
| Một nguồn cho mỗi xe và thời kỳ · K03, K04 | [Nguồn](sources/RESULT.md) tra theo lúc phát sinh, mốc 08 giờ thuộc nguồn mới. Lượt muộn trước mốc thuộc nguồn cũ. Bản 4 chỉ đổi lên 5 một lần. [Rà đầu nhận](intake/REVIEW.md) chặn luồng chưa rõ đơn vị. | Kiểm hai phiên ghi đồng thời, đổi nơi, khôi phục vị trí và quyền trên dữ liệu lưu bền. |
| Định danh, nguồn gốc và gửi lặp · K05, K07 | [Liên kết](link/RESULT.md), [phân công](handover/RESULT.md), [N1–N3](intake/RESULT.md). Một sổ mã chung, giữ khóa gốc, phiên bản nguồn và liên kết tường minh. Không cho người cũ nhận lại sau đổi người. | Kiểm định danh qua khởi động lại, nhập nhiều luồng và thu hồi quyền thật. Hai đối tượng thử tách biệt không chia sẻ sổ mã. |
| Thiếu mốc, nhiều lượt và bất thường · K01, K02 | [Tính giờ](hours/RESULT.md) để trống khi thiếu mốc đầu. [Xung đột](conflicts/RESULT.md) giữ ứng viên. Hai số khác nhau cùng giờ chặn chốt, cách một giây chọn số hợp lệ sớm nhất, kể cả đảo thứ tự. [Quyết định](resolution/RESULT.md) giữ lý do và xét lại khi có ứng viên mới. | Kiểm danh sách bất thường, lịch sử, thẩm quyền và xung đột đồng thời qua giao diện và dịch vụ. |
| Mốc 06 giờ, đúng và trên 25 giờ · K02 | [N4](../../../tests/b7/intake.test.mjs) loại 05:59:59.999, nhận 06:00 giờ Việt Nam. 25.000 không cảnh báo, 25.001 có cảnh báo. | Kiểm đồng hồ máy chủ, hiển thị và truy ngược chỉ số gốc. |
| Cập nhật dở, lượt muộn, kỳ chốt · K05, K06, K06b | [N3–N4](intake/RESULT.md) hoàn tác trước ghi, sau ghi gửi lại không tính hai lần. [Kỳ](periods/RESULT.md) giữ kỳ chốt khi có đề nghị, bác bản quá hạn. Tổng của 10 và 17 chưa đủ căn cứ bị ẩn, sau duyệt đúng còn 25. | Kiểm dừng tiến trình, ghi đồng thời, mất phản hồi thật và phục hồi từ cơ sở dữ liệu. |
| Giảm chỉ số, thay đồng hồ · K08 | [Mốc mới](meter/RESULT.md) và [N5](intake/RESULT.md). 125 → 4 → 6, xác nhận 7 giờ đã chạy riêng. 6 → 9 chốt 3 giờ, giảm nữa phải chờ. Hạn tháng và đại tu trong mẫu giữ nguyên. | Còn thiếu đường nhận sự kiện thay đồng hồ đáng tin cậy khi chỉ số tăng. Chưa nối lịch bảo dưỡng thật. |

## Trường hợp cần thiết kế tiếp

Với cùng hai chỉ số 100 và 101, [đầu nhận](../../../platform/b7/intake.mts) tính 1 giờ khi chỉ có số đọc. Nó từ chối trường replaced do người nhập tự khai. Khi cung cấp trực tiếp thông tin thay đồng hồ đáng tin cho [phần tính kỳ](../../../platform/b7/periods.mts), kết quả là REPLACED và chưa có số giờ. Như vậy chỉ nhìn chênh lệch không đủ để nhận biết thay đồng hồ. Hai cách thử này chưa chứng minh việc chuyển một sự kiện đã xác minh vào kỳ.

Nhóm tích hợp cần đối chiếu [J12](../../specs/B6_CYCLE.md) và [K08](../../specs/B7_HANDOVER.md), xác định nguồn sự kiện, người được ghi và xác nhận, xe, đơn vị, thời điểm, cách gắn đúng chỉ số và cách xử lý khi đến muộn hoặc gửi lặp. Điều kiện kiểm lại là giữ chờ khi thay dù số tăng, giữ số kỳ đã chốt, xác nhận đúng một lần, không làm mất hạn tháng. Giữ hợp đồng H2 và quyền hiện có. Chưa quyết định mở trường nhập hoặc giao sửa mã.

## Phạm vi và phụ thuộc

- 95/95 ca Node ở từng múi giờ UTC và Asia/Ho_Chi_Minh, TypeScript strict đạt. Thêm 16 tổ hợp mỗi múi giờ và phép so thay đồng hồ ở trên. B1 đạt 21 ví dụ, giao tiếp 10 ví dụ trên 8 đường dẫn, Python 45/45, H2 draft.2 khớp 24/24. Không kết luận tương thích toàn bộ V1.
- Đối chiếu chín bộ kết quả, rà độc lập và biên nhận với Git sau chuẩn hóa xuống dòng. 27 tệp khớp. 71 mục PASS, một mục CVF-DG-ROLE-01 ở hours ghi NOT_APPLICABLE_WITH_REASON. Cả chín biên nhận có mã thoát 0. Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.
- [B6](../B6/LOCAL_COVERAGE.md) còn P01 nháp và mất kết nối, P02 phân công và đóng qua ngày, P03 lịch gắn với phiếu, P04 đổi người và mở lại nháp. Nhóm B6 giữ các ca [thiết bị riêng](../../specs/B6_DEVICE.md), chờ quyền thiết bị và mạng. Chưa thử thiết bị trong lượt này.
- Sau B6 và đặc tả B1, nhóm tích hợp cần chứng minh lại từng dòng qua [giao diện](../../specs/B7_CHECKLIST_SCREENS.md), [dịch vụ](../../specs/B7_CHECKLIST_API.md), quyền thật và dữ liệu lưu bền. Đối chiếu H2 khi nhập định dạng cũ. Không mở B7-C2, phát hành hay triển khai từ kết quả tại máy.
