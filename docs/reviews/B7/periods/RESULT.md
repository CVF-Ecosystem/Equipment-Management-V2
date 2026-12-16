# B7-C1 · Lượt đến muộn và đối soát kỳ chốt

16/12/2026 · [Phạm vi 364b480](../../../work_orders/B7_PERIODS_LOCAL.md) · [Mô hình](../../../../platform/b7/periods.mts) · [Ca thử](../../../../tests/b7/periods.test.mjs) · [Bàn giao](first/worker-return.json) · [Rà độc lập](REVIEW.md)

## K06 · Một lượt bổ sung

Mốc ngày 01 là 100, ngày 03 là 125. Khi nhận thêm 110 của ngày 02, mô hình tách kỳ mở thành 10 và 15 giờ, giữ lịch sử 25 giờ. Nếu kỳ đã chốt, số cũ được giữ đến khi quản lý duyệt. Duyệt lặp không cộng thêm. Bác đề nghị giữ 25. Ở nhánh riêng, lượt 126 lúc 06:05 ngày 03 thay mốc 125 lúc 06:10 trong đề nghị, tăng 1 giờ và báo vượt 25.

## K06b · Hai lượt bổ sung

| Bước theo mẫu | Kỳ chốt | Kỳ mở | Đề nghị chờ | Tổng hiển thị |
|---|---:|---:|---|---:|
| Trước khi nhận muộn | 10 | 15 | Không | 25 |
| R4 đến | 10 | 16 | P1 thay 10 bằng 9 | Ẩn |
| R5 đến | 10 | 17 | P2 thay 10 bằng 8 | Ẩn |
| Duyệt P1 đã hết hiệu lực | 10 | 17 | P2 | Ẩn |
| Duyệt P2 rồi gửi lại | 8 | 17 | Không | 25 |
| Bác P2 thay vì duyệt | 10 | 17 | Không | Ẩn |

Số thứ tự đề nghị và phiên bản riêng được tách sau đối chiếu [mẫu giao tiếp](../../../specs/B7_CHECKLIST_API.json). P1 và P2 cùng bắt đầu ở phiên bản 1. Đã kiểm tra việc thu hồi quyền trước khi gửi lại và gián đoạn trước khi ghi lượt, chốt hoặc quyết định. Bản bàn giao đạt 42/42 mỗi múi giờ.

## Kiểm tra bổ sung

Đối chiếu bằng Node qua đầu vào chuẩn với bốn mốc 100, 110, 125, 130 lúc 06:10 trong bốn ngày liên tiếp. Chốt kỳ đầu, thêm lượt ngày 02 vào từng phút từ 06:01 đến 06:09, chỉ số nguyên 101 đến 124, mỗi lần chạy riêng nhánh duyệt và bác. Cả 432 trường hợp đều giữ kỳ cuối 5 giờ, ẩn tổng khi lệch mốc, cho tổng 30 khi duyệt và giữ tổng rỗng khi bác. Gửi lại không đổi trạng thái.

Chạy `node --test tests/b7/*.test.mjs` trên Node 24.19.0 với TZ lần lượt UTC và Asia/Ho_Chi_Minh. Kiểm kiểu strict bằng TypeScript có sẵn, --noEmit --target es2023 --module nodenext --allowImportingTsExtensions cho bốn tệp .mts trong platform/b7. Python 45/45, B1 21 ví dụ, H2-V1-20261212-01 draft.2 24/24. H1–H3 và T01–T06 không đổi.

Mỗi lần thử dùng một xe tại một đơn vị. Quyền, giờ nhận và dữ liệu đều tự tạo. Khoảng xem tính theo ngày kết thúc kỳ, gồm hai đầu. Chưa kiểm chứng đăng nhập, khóa đồng thời, lưu bền, nguồn ngoài, thiết bị hoặc màn hình. Nhóm tích hợp giữ phần ghép sau B6. Kiểm tra quy trình ở mức INVOKED, không kết luận về quản trị AI.

## Sau rà độc lập

Đã sửa lỗi ẩn tổng khi có xung đột lúc 07:00 sau mốc 06:10 hợp lệ. Vẫn báo xung đột và vẫn chặn kỳ chịu ảnh hưởng của cờ thay đồng hồ. Kiểm lại 432 trường hợp và 43/43 ca B7 ở mỗi múi giờ, gồm 10 ca mới. [Bàn giao sau sửa](updated/worker-return.json) · [Kiểm tra độc lập](final/reviewer-fast.json).
