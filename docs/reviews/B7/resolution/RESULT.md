# B7-C1 · Quyết định xử lý xung đột và kỳ chốt

16/12/2026 · [Phạm vi fb1124c](../../../work_orders/B7_RESOLUTION_LOCAL.md) · [Xung đột](../../../../platform/b7/conflicts.mts) · [Kỳ giờ máy](../../../../platform/b7/periods.mts) · [Ca thử](../../../../tests/b7/resolution.test.mjs) · [Rà độc lập](REVIEW.md)

## Đối chiếu trước và sau

Chốt kỳ từ 90 ngày 01 đến 115 ngày 03. Nhận muộn hai lượt ngày 02 cùng lúc 06:05, A bằng 100 và B bằng 101. Đổi thứ tự A và B để thử lại. Trên 91a96bd, quyết định chọn B chỉ có trong phần xử lý xung đột. Phần chốt vẫn chặn duyệt. [Phép đối chiếu gốc](../CROSS_CHECK_REVIEW.md)

| Thao tác trên mô hình kỳ | Kết quả |
|---|---|
| Chưa xử lý xung đột | Không duyệt được đề nghị tách |
| Quản lý chọn B kèm lý do | Kỳ mở tính lại 11 và 14 giờ. Kỳ đã chốt vẫn giữ 25 giờ và có đề nghị mới |
| Duyệt đề nghị mới | Thay kỳ bằng hai kỳ đã chốt, tổng 25 giờ. Giữ lịch sử bản cũ |
| Bác trên nhánh riêng | Giữ 25 giờ đã chốt |
| Loại cả nhóm, có C bằng 103 muộn hơn một giây | Dùng C để tính 13 và 12 giờ. Nếu không có C thì không tự thêm mốc |
| Có thêm ứng viên tại cùng thời điểm | Mở lại nhóm. Quyết định và đề nghị cũ không áp dụng cho danh sách mới |

Mô hình Periods quản lý danh sách xung đột của chính xe đang xét. Gọi resolve trên mô hình này để xử lý và tính lại cùng lần ghi. Không tự đồng bộ các đối tượng Conflicts tạo rời bên ngoài. Gửi lại đúng yêu cầu sau kiểm quyền chỉ trả kết quả đã lưu.

## Thử bổ sung

Dùng bốn ngày liên tiếp, đặt 90 ở ngày 01, 115 ở ngày 03 và 120 ở ngày 04. Chốt 25 giờ đầu, giữ kỳ sau 5 giờ. Ngày 02 có A bằng 90, B lần lượt bằng 91, 95, 99, 100, 101, 104, 110, 114 và C bằng 103 sau một giây. Thử cả sáu thứ tự nhận, ba cách xử lý (A, B hoặc loại nhóm), hai nhánh duyệt và bác. Cả 288 tổ hợp giữ đúng hai số giờ đề nghị, từ chối đề nghị cũ, tổng cuối 30 giờ và không đổi kết quả khi lặp lại quyết định hoặc thao tác duyệt, bác.

Kiểm riêng việc xử lý hai kỳ chốt liền nhau, giữ tổng ngoài vùng ảnh hưởng, cờ thay đồng hồ, quyền truy cập, lỗi trước khi ghi và dữ liệu trả về bị sửa. Chạy `node --test tests/b7/*.test.mjs` dưới UTC và Asia/Ho_Chi_Minh. TypeScript strict với --noEmit --target es2023 --module nodenext --allowImportingTsExtensions cho platform/b7. B1 21 ví dụ, H2-V1-20261212-01 draft.2 24/24. Không đổi H1–H3 hay T01–T06.

Python lần đầu đạt 44/45, test_photos.test_invalid_and_interrupted báo WinError 10053 từng gặp ở lượt K01. Chạy lại riêng bài ảnh và cả bộ 45/45 đều đạt. Chưa rõ nguyên nhân. Mã ảnh nằm ngoài phạm vi.

## Giới hạn

Dữ liệu, quyền và đồng hồ nhận được giả định trong bộ nhớ, một xe tại một đơn vị, xử lý tuần tự. Chưa nối mốc xác nhận thay đồng hồ, chưa đối chiếu toàn bộ lịch sử đồng hồ sau quyết định. Chưa thử giao dịch đồng thời, lưu bền, quyền thật, thiết bị hoặc ứng dụng. Nhóm tích hợp giữ phần ghép sau B6. Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.

## Bàn giao

Đạt 68/68 ở mỗi múi giờ, gồm 9 bài thử mới. Đã giới hạn đường đọc phép tính nội bộ trước bàn giao. [Kết quả bàn giao](first/worker-return.json) · [Kiểm tra độc lập](final/reviewer-fast.json).
