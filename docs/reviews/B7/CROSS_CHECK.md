# B7-C1 · Đối chiếu K01–K09 giữa các phần thử

16/12/2026 · Kho V2 tại `c5590a4748b12e63cfaeaa5337a8a7fdbf038c1b` · [Kết quả độc lập](CROSS_CHECK_REVIEW.md) · [Lệnh và đầu ra](CROSS_CHECK_PROBES.md) · [Phạm vi có sẵn](conflicts/RESULT.md)

**Kết luận.** Trước khi có quyết định, các phần dùng cùng số đọc cho kết quả khớp. Sau khi có quyết định, mỗi phần chỉ biết thay đổi của mình. Chưa thể dùng kết quả thử riêng để xác nhận một lượt Checklist đi trọn đường từ nhập liệu đến chốt kỳ. Không đổi mã hoặc tiêu chí nghiệm thu trong lượt rà này.

## Ba việc cần xử lý theo thứ tự

| Phần | Quan sát tái hiện được | Điều kiện kiểm tra lại |
|---|---|---|
| 1. Lượt nhập và chỉ số · K03–K05, K07, K09 | Với khóa A01 và cùng câu trả lời, gửi 125 hai lần được nhận rồi trả lại kết quả cũ. Đổi thành 126 cũng trả kết quả cũ. Bản thử biểu mẫu không có trường chỉ số trong kiểu đầu vào và phần so nội dung. Truyền thêm trường bằng JavaScript không làm nó được ghi. | Nhận đúng một lượt và một chỉ số liên kết. Cùng khóa đổi chỉ số phải báo KEY_REUSED và không ghi thêm. Chặn phiên bản nguồn cũ, kiểm tra lại phân công, giữ đúng mẫu, số 0 và câu trống. Lỗi sau khi ghi câu hoặc chỉ số phải giữ nguyên vị trí nhập và toàn bộ dữ liệu đã có. |
| 2. Quyết định và kỳ chốt · K01, K02, K06, K06b | Từ mốc 90, chọn B cho 11 giờ hoặc loại cả nhóm cho 13 giờ. Hai phần còn lại vẫn báo xung đột. Với kỳ chốt 90 → 115, chọn 101 cho 11 và 14 giờ, đề nghị tách vẫn bị chặn. | Truyền đúng quyết định theo xe, đơn vị, thời điểm và tập ứng viên. Tính lại kỳ mở, thay đề nghị cũ, giữ nguyên kỳ chốt đến khi duyệt. Khi có thêm ứng viên, không dùng quyết định cũ cho nhóm mới. Không cộng trùng, không làm mất tổng độc lập. |
| 3. Mốc sau thay đồng hồ · K08, K06 | Chuỗi 125 → 4 → 6, xác nhận đã chạy 7 và mốc mới 6. Đến 9, lịch sử đồng hồ tính thêm 3 giờ. Hai phần khác vẫn báo giảm và kỳ chưa chốt được. | Truyền xác nhận đúng phiên bản. Giữ riêng 7 giờ đã chạy và 3 giờ tăng thêm. Không tự mở kỳ đã chốt. Thử giảm tiếp xuống 1, xác nhận lặp, xung đột tại mốc và hạn tháng. |

## Phạm vi đề xuất cho lượt tiếp theo

Nhóm tích hợp B7-C1 chuẩn bị riêng mục 1 trên dữ liệu tự tạo theo [thứ tự thử được phép](../../roadmaps/V2_B7_LOCAL_SEQUENCE.md). Bắt đầu từ [ba ví dụ accept, retry, changed](../../specs/B7_CHECKLIST_API.json), đối chiếu [quy tắc dữ liệu](../../specs/B7_CHECKLIST_DATA.md) và [kết quả nguồn](sources/RESULT.md). Cần giữ mã gốc, khóa nguồn, phiên bản nguồn, thời điểm phát sinh, lịch sử đơn vị và độ chính xác phần nghìn. Lượt có liên kết chỉ số phải khớp xe, đơn vị và nguồn. H2 cho phép lượt và chỉ số đứng riêng, không tự ghép theo giờ hoặc tên xe. Mục 2 và 3 dùng chung căn cứ này nhưng cần phạm vi và rà riêng. Bản rà này không cấp quyền thực hiện.

## Mức kiểm chứng

- Mỗi múi giờ thử 432 bộ dữ liệu gồm 216 kết hợp và hai thứ tự nhận. Đối chiếu mốc đầu, mốc cuối, ngày, số giờ, lý do và cảnh báo giữa [tính giờ](../../../platform/b7/hours.mts) với [kỳ](../../../platform/b7/periods.mts), [xung đột](../../../platform/b7/conflicts.mts) và [lịch sử đồng hồ](../../../platform/b7/handover.mts). Đạt 1.296/1.296 phép so ở UTC và 1.296/1.296 ở Asia/Ho_Chi_Minh. Các phần dùng chung hàm tính. Kết quả này chỉ chứng minh tính nhất quán trước quyết định.
- Node 24.19.0, `node --test tests/b7/*.test.mjs` đạt 51/51 ở mỗi múi giờ. Kiểm kiểu strict đạt. B1 21 ví dụ, H2-V1-20261212-01 draft.2 24/24 và Python 45/45. H1–H3 và T01–T06 giữ nguyên. Không kết luận tương thích toàn bộ với V1.
- Không chạy ứng dụng, đăng nhập, lưu bền, kết nối nguồn ngoài hay thử thiết bị. Chưa xác nhận lỗi trong vận hành thật. B6 P01–P04, B7 và sản phẩm còn mở. Không phát hành, không nâng cấu hình dùng chung. Kiểm tra quy trình ở mức INVOKED, không khẳng định hành vi quản trị AI.
