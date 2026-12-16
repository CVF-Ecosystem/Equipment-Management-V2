# B7-C1 · Rà độc lập bằng chứng tại máy

17/12/2026 · V2 tại `0fe4d7bbe47d63db02a8b275c516119bf21ff4a3` · [Tiêu chí B7-C1](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Phụ lục thứ tự thử](../../roadmaps/V2_B7_LOCAL_SEQUENCE.md)

Risk: R2
Worker: V2 orchestrator
Reviewer: Sol

Đề nghị giữ B7-C1 ở trạng thái đã có mô hình, còn chờ chứng minh trong ứng dụng. Đã chạy lại 95/95 ca B7 ở từng múi giờ UTC và Asia/Ho_Chi_Minh, B1 đạt 21 ví dụ và H2 draft.2 khớp 24/24. Các ca dùng dữ liệu tự tạo, phiên giả định và thao tác tuần tự trong bộ nhớ.

| Tiêu chí và ca | Phần đã có bằng chứng |
|---|---|
| K01–K02 · Nhiều lượt, thiếu mốc, 06 giờ và ngưỡng 25 giờ | Chọn hoặc loại nhóm xung đột có lưu lịch sử, ứng viên mới làm quyết định cũ hết hiệu lực. Thiếu đầu và mốc tranh chấp giữ giờ rỗng. Bỏ lượt 05:59:59.999 và lấy lượt từ 06:00. 25.000 không báo vượt, 25.001 báo vượt. [Rà xung đột](conflicts/REVIEW.md) |
| K03–K05 và K09 · Nguồn, phiên bản mẫu, nhập lặp và cập nhật dở | Mô hình kiểm đúng nguồn và đơn vị lịch sử, giữ mã và liên kết tường minh, phân biệt thiếu, null, trắng và chuỗi 0. N1–N3 thử lỗi giữa lúc ghi, mất phản hồi, gửi lại, giữ vị trí nguồn và vùng chờ đối soát. [Rà đầu nhận](intake/REVIEW.md) |
| K06 và K06b · Kỳ mở, kỳ chốt và tổng lệch mốc | Kỳ mở tính lại, kỳ chốt giữ số khi chờ. P1 hết hiệu lực khi P2 xuất hiện. Duyệt đúng đề nghị mới khôi phục tổng; bác giữ các kỳ riêng và cảnh báo. Đã thử phát lại và lỗi trước khi ghi. [Rà kỳ và đề nghị](periods/REVIEW.md) · [Rà chuyển quyết định](resolution/REVIEW.md) |
| K07–K08 · Phân công và thay đồng hồ | Kiểm quyền ở cả lúc phát sinh và lúc nhận. Mô hình kỳ nhận mốc xác nhận khi số đọc giảm, giữ riêng giờ đã chạy, chốt được kỳ mới và giữ hạn tháng cùng lịch đại tu. Thử cờ thay đồng hồ kèm số đọc tăng tại phép tính kỳ. [Rà bàn giao](handover/REVIEW.md) · [Rà thay đồng hồ](meter/REVIEW.md) |

Tôi thử thêm đầu nhận với nguồn mẫu X bị tắt ở vị trí 40. Đổi nguồn lúc mất kết nối bị từ chối. Đổi hợp lệ lúc 08:00 nhận bản 5, yêu cầu cũ bị từ chối. Số nội bộ đến muộn lúc 07:59:59.999 vẫn dùng bản 4. Nhập X bị từ chối và giữ vị trí 40. Xe 002 dùng nội bộ vẫn nhận và tính 3.000 giờ. Câu bắt buộc thiếu, null và trắng đều báo thiếu; chuỗi 0 không báo. Thử nghiệm này chứng minh hành vi với nguồn mẫu X. Tắt Google trên ứng dụng còn chờ kiểm tra.

Cờ thay đồng hồ là khoảng trống cần giữ riêng khi ghép. Cùng một số đọc tăng 23.000 → 30.000, mô hình kỳ nhận cờ từ dữ liệu thử tin cậy và giữ giờ rỗng với trạng thái chờ xác nhận. Qua đầu nhận, cờ do người gửi tự khai bị từ chối đúng phạm vi hiện hành. Chưa có đường đưa cờ đã xác minh từ sự kiện thay đồng hồ vào đầu nhận. Nghiệm thu luồng này cần xác định nguồn và quyền tạo cờ, rồi kiểm tra xuyên suốt từ sự kiện đến kỳ và lịch bảo dưỡng, giữ nguyên hợp đồng H2.

Nhóm tích hợp giữ luồng chạy qua giao diện, API, cơ sở dữ liệu, quyền thật, nhật ký, kết nối nguồn tùy chọn và khôi phục khi gián đoạn. B6 vẫn chờ P01–P04 trên thiết bị riêng với quyền kết nối được cấp riêng. Thử nghiệm B7 tại máy không thay trình tự đó hay mở B7-C2. Không sửa mã hoặc thử thiết bị, Google và dữ liệu thật trong lượt rà này. [Phần còn lại của B6](../B6/LOCAL_COVERAGE.md) · [Kế hoạch P01–P04](../../specs/B6_DEVICE.md)
