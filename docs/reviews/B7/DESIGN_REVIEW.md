# B7-C1 · Rà độc lập thiết kế Checklist và phần còn lại của B6

13/12/2026 · b6review · Mốc đối chiếu V2 111041f · [Phạm vi B6](../B6/LOCAL_COVERAGE.md) · [Thiết kế 0.1](../../specs/B7_CHECKLIST_DESIGN.md) · [Chín ví dụ](../../specs/B7_CHECKLIST_CASES.json)

**Đề nghị nhận bản thiết kế để chuẩn bị bước sau.** Chưa giao xây dựng B7, chưa kiểm thử ứng dụng Checklist. B6-C1, B6-C2 và B6-C3 còn mở. [Tiến độ](../../../CVF_SESSION/ROADMAP_PROGRESS.md) và [lộ trình](../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) giữ yêu cầu B6 và đặc tả B1 trước B7-C1.

## Rà lại B6

So từng tệp kết quả, rà độc lập và biên nhận cuối trong 16 thư mục với Git 111041f sau chuẩn hóa xuống dòng. Khớp đủ 48 tệp. Cả 16 biên nhận có mã thoát 0 và không ghi phát hiện. Đếm riêng 120 mục đạt và 8 mục CVF-DG-ROLE-01 không áp dụng có lý do. Chỉ ghi nhận các lần kiểm tra đã gọi, không kết luận về điều khiển AI.

Các lượt Chrome G01–G12 dùng hai hồ sơ trên cùng máy. [P01–P04](../../specs/B6_DEVICE.md) vẫn cần thử thiết bị riêng, kết nối và thu hồi có phép. Chưa kiểm tra lại trình duyệt hoặc kết nối thiết bị trong đợt rà hồ sơ này.

## Rà thiết kế và ví dụ

- K01, K02 và K08 giữ mốc hợp lệ đầu từ 06 giờ Việt Nam và cảnh báo khi vượt 25 giờ. Nếu hai lượt hợp lệ trùng thời điểm khác số thì giữ gốc, dừng phép tính phụ thuộc và yêu cầu quản lý chọn một hoặc loại cả hai có lý do. Việc xét lượt sau khi loại cả hai là đề xuất. Thiếu mốc và thay đồng hồ có lý do riêng.
- K03–K05 và K07 giữ một nguồn theo xe và thời điểm phát sinh, kiểm tra quyền ghi theo phân công và lưu lịch sử quản lý tại đơn vị. Quản lý không nhập thay. Giữ mã gốc, phiên bản mẫu và vị trí đọc khi giao dịch lỗi. K09 phân biệt câu thiếu, rỗng, chuỗi số không và mã lạ.
- K06 tách 25 thành 10 và 15 với lịch sử cho kỳ mở. Kỳ đã chốt giữ nguyên, phần thay thế chờ duyệt kể cả khi tổng bằng nhau. Không cộng hai lần. Khi lập đặc tả nên thêm ca một mốc ảnh hưởng đồng thời kỳ mở và kỳ đã chốt, rồi có lượt muộn thứ hai trước khi duyệt để kiểm tra chặn duyệt bản cũ.

Tự đối chiếu K01–K09 theo mã và nội dung, kiểm tra chính xác cả chín hiệu số trong tệp mẫu bằng số thập phân và quy đổi ngày ở K02. Chạy lại [ví dụ B1](../../specs/check_examples.py) và [đối chiếu H2](../../specs/B2_h2_review.py) với gói draft.2 đúng mã băm trong [bảng đầu vào](../../specs/B7_CHECKLIST_INPUTS.md). H2 khớp 24/24. Chín ví dụ mới của V2 tách riêng với chín ca H2 liên quan B7. Chưa có bằng chứng thực thi các quyết định mới hoặc đồng bộ dữ liệu thật.
