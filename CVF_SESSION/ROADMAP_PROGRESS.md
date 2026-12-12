# V2 · Tiến độ theo giai đoạn

[Roadmap chi tiết](../docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Bàn giao](handoffs/AGENT_HANDOFF_V1_2026-12-12.md) · [Thử API](../docs/work_orders/B2_LOCAL.md) · [Thử ảnh](../docs/work_orders/B2_PHOTO.md)

**12/12/2026 · REVIEW** — B2-C1 và B2-C2 đạt theo tiêu chí trên mẫu. B3 đã thử trên hai bản sao sạch cùng máy. Chưa đủ điều kiện phát hành.

**Việc tiếp theo** — Thử B3 trên [máy sạch được cấp](../docs/reviews/B3/CLEAN_HOST.md). Ba chính sách B5 đã được chốt. [Mẫu B4](../docs/specs/B4_PREVIEW.html) chỉ nối API sau B3. Quyền chạy thử tại máy đã được cấp, không triển khai.

## Tiến độ

Đọc cùng roadmap bản 1 để biết chủ sở hữu, điều kiện đạt và phụ thuộc. Bảng này ghi tiến độ mới nhất. `IMPLEMENTED_UNPROVED` là đã có kết quả nhưng chưa đủ bằng chứng cho toàn tiêu chí. `UNKNOWN` là thiếu thông tin, `BLOCKED` là vướng điều kiện, `NOT_STARTED` là chưa bắt đầu. Chỉ dùng `VERIFIED` khi đủ điều kiện và bằng chứng đúng phiên bản.

| Mốc | Tiêu chí | Trạng thái | Kết quả hoặc việc còn lại |
|---|---|---|---|
| Kế hoạch | V2-P0 | VERIFIED | [Đánh giá](../docs/reviews/PLAN/COV.json) và [kiểm tra](../docs/reviews/PLAN/checked/pre-dispatch.json) riêng cho kế hoạch bản 1. |
| B0 | B0-C1 | VERIFIED | [169 tệp tại c910d39](../docs/reviews/B3/PREFLIGHT.md). [Kiểm kê ban đầu](../docs/reviews/B0_ENVIRONMENT.md). Cập nhật trước khi thêm cấu hình chạy. |
| B0 | B0-C2 | IMPLEMENTED_UNPROVED | [Kiểm kê B3](../docs/reviews/B3/PACKAGES.md) cho thử nội bộ. Chưa xét phân phối. |
| B0 | B0-C3 | VERIFIED | [Rà soát bảy ca](../docs/reviews/B0_B1_CHECK.md). [Thiết kế](../docs/specs/B0_DESIGN.md) và [7 ca mô phỏng](../docs/specs/B0_PREVIEW.html). Đã chọn hướng thử B3 trên máy chủ nội bộ, chưa triển khai. |
| B1 | B1-C1 | VERIFIED | [Ma trận độc lập V2](../docs/reviews/B0_B1_CHECK.md). [21 ví dụ](../docs/specs/B1_CASES.json) tự dựng. 12/12/2026 T04 giữ cả hai thứ tự xung đột để đối soát. Chưa xác nhận tương thích H1. |
| B2 | B2-C1 | VERIFIED | [Kết luận](../docs/reviews/B2/READINESS.md). Đã thử trùng mã xe và tài khoản giữa hai đơn vị. [SQLite](../docs/specs/B2_SCHEMA.sql) thử giao dịch, tranh chấp và khôi phục. 12/12/2026 đã thử hoàn nguyên khi ảnh thứ hai thiếu. Gửi đồng thời và mở lại đạt trên mẫu. Đã thử hạn 24 giờ và phục hồi. Hai yêu cầu cùng lấy ảnh còn hạn chỉ tạo một phiếu. Chốt 24 giờ dùng ảnh nháp và gửi lại, không tự xóa. Đã phục hồi 6 ảnh. [Từ điển và chính sách](../docs/specs/B2_DATA_DICTIONARY.md) khớp 10 bảng, 53 trường. Đã thử [6 bảng đối chiếu riêng](../docs/specs/B2_SOURCE_MAPPING.md) với 8 ca. Đạt thêm [6 bài khóa nguồn](../tests/test_h2_keys.py). Cấu hình trong bộ cài còn ở mức thiết kế. |
| B2 | B2-C2 | VERIFIED | [Đánh giá độc lập](../docs/reviews/B2/RESULT.md). Đã sửa lặp và thiếu dòng khi thêm phiếu hoặc thu hồi xe giữa hai trang. 12/12/2026 đã đối chiếu các phản hồi mẫu của 7 thao tác JSON. [Bản 0.1.3](../docs/specs/B2_OPENAPI.json) khớp mã gửi lại, T05 đạt trên mẫu. H2 bản 2 khớp cả hai nhánh T05c, giữ nguyên kiểm tra quyền. Giới hạn 128 mã đọc tiếp mỗi phiên mẫu. Đã thử tham số trên 7 đường dẫn JSON. Đã thử ảnh PNG tự tạo. [26 bài API và ảnh](../docs/reviews/B2/RESULT.md) cùng 5 bài từ điển, 8 bài ánh xạ và 6 bài khóa nguồn đạt trên mẫu. |
| B3 | B3-C1 | IMPLEMENTED_UNPROVED | 12/12/2026 [P01–P07](../docs/reviews/B3/RESULT.md) trên bản sao sạch và [rà soát độc lập](../docs/reviews/B3/REVIEW.md). Đã diễn tập [quy trình máy sạch](../docs/reviews/B3/CLEAN_HOST.md) từ aac2fbd trên máy hiện có. Chưa thử máy mới. [Quyền mẫu](../docs/reviews/B3/ROLE_MATRIX.md) đạt 48/48, thêm ca thu hồi giữa hai trang. |
| B4 | B4-C1 | VERIFIED | [Mẫu độc lập](../docs/specs/B4_PREVIEW.html) và [U1–U5](../docs/reviews/B4/RESULT.md) đạt 4 khung Chrome, gồm CSS 200%. Chưa thử máy thật hoặc nối API. |
| B5 | B5-C1 | BLOCKED | 12/12/2026 đã chốt [CS1–CS3](../docs/specs/B5_IDENTITY.md). Tài khoản riêng không cần email, quản trị tài khoản tách khỏi quyền phiếu, giao xe tạm có lý do và tự hết hạn. Chờ B3-C1 trên máy sạch. [Đối chiếu phiên quản trị](../docs/reviews/B5/SESSION_COMPATIBILITY.md). Chưa chạy I01–I10. |
| B5 | B5-C2 | NOT_STARTED | Danh mục, nhập dữ liệu, phân công theo thời gian và QR. |
| B6 | B6-C1 | NOT_STARTED | Chạy trọn luồng từ báo hỏng có ảnh đến lịch sử và số liệu. |
| B6 | B6-C2 | NOT_STARTED | Mở rộng sửa chữa và bảo dưỡng. |
| B6 | B6-C3 | NOT_STARTED | Tách bản nháp theo người dùng, thử mất mạng và gửi lại. |
| B7 | B7-C1 | NOT_STARTED | 12/12/2026 chỉ đối chiếu mẫu H2, chưa xây dựng kết nối Checklist. |
| B7 | B7-C2 | NOT_STARTED | Tác vụ nền và theo dõi quá hạn. |
| B8 | B8-C1 | NOT_STARTED | Đối soát báo cáo, chỉ số và hồ sơ thiết bị. |
| B9 | B9-C1 | NOT_STARTED | Cài thử ở đơn vị thứ hai. |
| B9 | B9-C2 | NOT_STARTED | Nâng cấp, sao lưu và phục hồi. |
| B10 | B10-C1 | NOT_STARTED | Nhận gói H3 vào vùng tạm và đối soát. |
| B10 | B10-C2 | NOT_STARTED | Chạy song song cách ly. |
| B11 | B11-C1 | NOT_STARTED | Kiểm tra gói ứng viên phát hành. |
| B12 | B12-C1 | NOT_STARTED | Diễn tập chuyển đổi và quay lại sau khi có ghi mới. |
| B12 | B12-C2 | BLOCKED | Chờ đủ bằng chứng và quyết định vận hành. |

## Chuyển giao V1 và V2

[Phạm vi và ca T01–T06](../docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md#chuyển-giao-giữa-hai-phiên-bản) · [Kho V1](https://github.com/CVF-Ecosystem/Equipment-Management-V1)

| Mã | Bên giao → bên nhận | Nội dung đối chiếu | Trạng thái tại V2 |
|---|---|---|---|
| H1 | R4-C1 → B1-C1 | Luật, đơn vị, múi giờ, ngoại lệ và đáp án | V1 đã thử quy tắc gia hạn riêng, chưa giao đủ H1. Ví dụ B1 tự dựng |
| H2 | R6-C1 → B2-C1, B2-C2, B7-C1 | Khóa, kiểu, giá trị rỗng, lịch sử và phiên bản | Đã nhận H2-V1-20261212-01 0.1.0-draft.2. [24/24 khớp trên mẫu](../docs/reviews/B2/h2-draft2/results.txt). V1 ghi nhận cùng phiên bản và mã băm. V2 đã thử tách phiên bản nguồn và sự kiện nội bộ, giữ đơn vị khi mở phiếu. Đã đối chiếu khóa loại lỗi, chỉ số, yêu cầu và Checklist trên mẫu. Chưa xác nhận nhập dữ liệu vận hành. |
| H3 | R10-C1 → B10-C1, B10-C2 | Gói xuất, nguồn, số dòng, tệp, sai lệch và chạy lặp | Chưa nhập |

Nếu Original còn ghi chính, chủ dữ liệu cần xác nhận nguồn và thời điểm chốt. V1 kiểm chứng xuất trên bản sao được phép của đúng phiên bản. V2 đối soát trước khi nhận. Thiếu quyền thì chỉ dùng mẫu giả.

## Nhật ký theo giai đoạn

| Ngày | Tiêu chí và bản kiểm tra | Kết quả, bằng chứng và giới hạn | Liên quan | Người nhận việc tiếp |
|---|---|---|---|---|
| 12/12/2026 | V2-P0 · bản 1 | [Rà soát roadmap](../docs/reviews/PLAN/COV.json) | H1–H3 ở mức kế hoạch | Điều phối V2 |
| 12/12/2026 | B0-C3 · mẫu 0.1 | [Bảy tình huống](../docs/specs/B0_DESIGN.md) với dữ liệu giả | Chưa nhận H1 | Nhóm nghiệp vụ V2 |
| 12/12/2026 | B1-C1, B2-C1, B2-C2 · B2_LOCAL | [Kiểm tra lại](../docs/reviews/B2/RESULT.md). 3 bài tích hợp đạt tại máy, ảnh chỉ có siêu dữ liệu. | Chưa nhận H1, H2 | Nhóm API V2 xác định phần còn thiếu |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Mở lại kiểm tra giao dịch ảnh và phản hồi theo mô tả API. | H2 chưa giao | Nhóm API V2 chạy dữ liệu mẫu |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 4/4 bài đạt. [Trả việc](../docs/reviews/B2/continuation/worker-return.json). Kiểm tra 7 thao tác JSON, hoàn nguyên và gắn 5 ảnh mẫu. | H2 chưa giao | Astra kiểm tra độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Astra xác nhận 4/4 bài đạt. [Đối chiếu riêng](../docs/reviews/B2/RESULT.md) phát hiện khóa report.1 đạt mô tả nhưng bị từ chối. | T05 nội bộ, H2 chưa giao | Nhóm API thống nhất ký tự, nhóm dữ liệu chốt thời hạn lưu. Chưa mở B3 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Mở lại lỗi report.1 và thử gửi đồng thời T05. | H2-V1-20261212-01 mới có thông báo dự thảo, chưa xác minh | V2 kiểm tra độc lập, chưa nhận dữ liệu V1 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 6/6 bài đạt lần đầu. Bổ sung đối chứng T04 bằng mẫu V2 theo tin V1 phát hiện đổi thứ tự ảnh hưởng giờ kết thúc. | H2-V1-20261212-01 chưa xác minh, không nhập tệp | V2 kiểm tra B1-C1 cùng T05 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B1-C1 T04 đạt hai thứ tự. T05 và mã gửi lại đạt 6/6 bài tổng cộng. [Trả việc](../docs/reviews/B2/key-contract/worker-return.json) | H2-V1-20261212-01 chưa xác minh, chỉ mẫu V2 | Astra đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Lặp 10/10 lần test_parallel_reports đạt, mỗi lần mở lại đúng ba phiếu, ba sự kiện và ba kết quả. | H2-V1-20261212-01 có dự thảo 24 ca theo nhật ký V1, chưa tiếp nhận | V2 chờ kết quả đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B1-C1, B2-C1/C2 · Astra xác nhận [6/6 bài và T04, T05](../docs/reviews/B2/RESULT.md). Đã xử lý report.1 ở bản mô tả 0.1.1. | H2-V1-20261212-01 chưa xác minh | V2 chốt thời hạn lưu, phạm vi thử ảnh và đối chiếu H2 khi nhận |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Mở kiểm tra thời hạn mẫu. Giữ lịch sử và khóa đã dùng, không xóa hay tải ảnh. | T05 nội bộ, H2-V1-20261212-01 chưa giao | V2 thử trước, đúng và sau hạn, kể cả phục hồi |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 8/8 bài đạt gồm phục hồi và hạn nháp. Ruff báo SIM117 tại bài cấu hình. | T05 nội bộ | Sửa cách viết và kiểm tra thêm thời hạn phân công, đóng phiếu |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 9/9 bài đạt, đã sửa SIM117. [Kết quả](../docs/reviews/B2/retry-window/worker-return.json). | H2-V1-20261212-01 bản 0.1.0-draft.1 đã được phép nhận riêng ZIP, chờ xác minh | Astra đánh giá hạn gửi lại |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 0.1.0-draft.1 · [ZIP V2](../docs/reviews/B2/H2-V1-20261212-01.zip) SHA-256 854c3de40f30fd8faedb9a8b892fed6abfeb7b794d02597caccf0bf7efa10b70. Đã xác minh danh mục và bốn tệp. | B7-C1 chỉ đối chiếu đầu vào | V2 thử 24 ca độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 · 0.1.0-draft.1 · 23/24 khớp trên mẫu, 0 chưa chạy. T05c khác vì REP-02 thiếu người được giao. Cả hai lần đóng trả ASSIGNEE, giữ phiên bản 1. | B2-C1/C2, B7-C1 cần làm rõ | Đề nghị V1 bổ sung trạng thái phân công mẫu và phân biệt phiên bản nguồn với phiên bản V2. V2 thử đối chứng sau phân công |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 · [Kết quả 24 ca](../docs/reviews/B2/h2-draft/results.txt) còn T05c khác. Đối chứng ngoài bộ sau phân công: UPDATED, STALE, phiên bản 3. | H2 cần sửa mô tả đầu vào | Astra kiểm tra độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 0.1.0-draft.1 · Manifest SHA-256 22a85585ee04ca5641fdbe6f1c12a56150f9629d3322213cc1f40cc5db691f29. Astra xác nhận 9/9 bài V2 và 23/24 ca H2 khớp, 1 khác, 0 chưa chạy. [Ánh xạ và yêu cầu V1](../docs/reviews/B2/RESULT.md) | B7-C1 chỉ đối chiếu mẫu. Chưa xác nhận tương thích | V1 làm rõ T05c, V2 giữ nguyên kiểm tra quyền |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 12/12/2026 mở thử gửi lại sau đổi phân công, tranh chấp ảnh nháp ở hạn và phân trang khi thêm phiếu. | T05/T06 mẫu V2 riêng, V1 đang xử lý T05c | Nhóm V2 tái hiện trước khi sửa |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 10/12 bài đạt, 2 lỗi mới tái hiện. Thêm phiếu làm lặp dòng, thu hồi xe X làm mất Y khi phân trang. Hai yêu cầu giành ảnh hoạt động đúng. | Chỉ B2_LOCAL, không liên quan phiên bản T05c | V2 thay số thứ tự bằng cặp giá trị sắp xếp rồi chạy lại |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 12/12 bài đạt sau sửa phân trang. Đã kiểm tra thu hồi và cấp lại quyền, 2 lần gửi giành ảnh có hạn. | Mẫu V2 | Thử thêm danh sách nhiều trang, kiểm tra giới hạn và cần đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 13/13 bài đạt, thử 103 xe và 103 phiếu, trang 25 và 100 dòng. [Trả việc](../docs/reviews/B2/concurrent-access/worker-return.json). | H2-V1-20261212-01 đã có thông báo draft.2, chưa xác minh | Astra rà soát độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Thử bổ sung ngoài bộ kiểm tra với 157 phiếu, 9 thời điểm, 6 cỡ trang và 2 vai trò. 12/12 lượt đúng thứ tự, không lặp và không thiếu. | Không đổi H1–H3 | Chờ đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Astra xác nhận [13/13 bài](../docs/reviews/B2/RESULT.md). Đã ghi phạm vi thử ảnh tương lai, chưa tải tệp. | H2-V1-20261212-01 bản 2 chưa nhận | V2 xem xét giới hạn số mã đọc tiếp, đợi gói được phép |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 · 0.1.0-draft.2 · mở đối chiếu 24 ca, gồm T05c trước và sau phân công. | B7-C1 chỉ kiểm tra đầu vào | V2 kiểm tra mã băm, không sửa quyền |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 · 0.1.0-draft.2 · [ZIP tại V2](../docs/reviews/B2/H2-V1-20261212-01-draft.2.zip) SHA-256 948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26. Manifest 2e7fae6717b68aac6ad595e9a1ca294f643413f4cbcf46e989bb7a257dade90a. Khớp 4 tệp thành phần, chỉ đổi ca T05c. | B7-C1 đối chiếu đầu vào | V2 chạy lại 24 ca |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | PHẢN HỒI V1 · H2-V1-20261212-01 · 0.1.0-draft.2 · ĐÃ NHẬN. ZIP SHA-256 948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26. Manifest SHA-256 2e7fae6717b68aac6ad595e9a1ca294f643413f4cbcf46e989bb7a257dade90a. [24/24 khớp, 0 khác, 0 bỏ qua](../docs/reviews/B2/h2-draft2/results.txt). | T05c tính một ca. Chưa giao: 403 ASSIGNEE hai lần, 1→1→1, đóng 0. Đã giao: 1→2, 200 UPDATED rồi 409 STALE, 2→3→3, chỉ đóng 1 lần lúc 11:00 ngày 02/01/2026 +07:00. Nguồn giữ 1, không sửa quyền. | V1 ghi nhận cùng mã và phiên bản trong nhật ký R6-C1. B7-C1 chỉ thử đầu vào. Chưa kết luận nhập thật hoặc hoàn tất R6/B2. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 0.1.0-draft.2 · Astra xác minh lại SHA-256 và 24/24, T05c giữ quyền. V2 13/13, draft.1 vẫn 23/24. | B7-C1 chỉ đối chiếu mẫu | V1 ghi nhận kết quả. V2 tiếp tục giới hạn bộ nhớ phân trang B2-C2 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2-C2 · Giới hạn 128 mã đọc tiếp mỗi phiên thử. 14/14 bài V2 và H2 24/24 sau thay đổi. | Không thay đổi kiểm tra quyền hoặc dữ liệu T05c | Astra rà soát giới hạn phân trang |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | H2-V1-20261212-01 · V1 đã ghi nhận tại nhật ký R6-C1 đúng bản 0.1.0-draft.2, cùng hai mã SHA-256 và 24/24 khớp, 0 khác, 0 bỏ qua. | Xác nhận trao đổi hai phía ở mức mẫu, chưa nghiệm thu R6 hoặc nhập thật | V2 giữ B2 và B7 mở |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2-C2 · Thử 129 mã thực qua HTTP cục bộ, mã đầu bị loại, cả 128 mã còn lại đọc đúng Y. | Chỉ cấu hình mẫu | Kiểm tra độc lập trước bàn giao |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Astra xác nhận [14/14 bài V2 và 24/24 H2](../docs/reviews/B2/RESULT.md) sau giới hạn bộ nhớ. | H2-V1-20261212-01 bản 2 đã đối chiếu hai phía ở mức mẫu | V2 tiếp tục B2, chưa mở B3 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Mở đối chiếu tham số đường dẫn, bộ lọc và khóa gửi lại, kiểm tra không ghi khi sai. | T05, H2 bản 2 giữ nguyên | V2 kiểm tra 7 đường dẫn JSON |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Hai bài kiểm tra mới chưa đạt. Tham số site=B bị bỏ qua ở phiên, báo cáo và tạo phiếu. Phiếu vẫn thuộc A nhưng đã dùng khóa gửi lại. Mã sai định dạng trên đường dẫn chưa khớp mô tả. | Không có bằng chứng ghi chéo đơn vị | V2 từ chối tham số sai trước ghi, kiểm tra lại đủ ba thao tác |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Hai bài kiểm tra ban đầu đã đạt sau sửa, cả tạo, giao và đóng phiếu đều từ chối tham số ngoài mô tả. | T05 giữ khóa cho lần hợp lệ | Kiểm tra thêm kích thước, khóa lặp và dữ liệu gửi vào |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2-C2 bản 0.1.2 · 18/18 bài tích hợp, H2 24/24. [Trả việc](../docs/reviews/B2/parameters/worker-return.json) | Không đổi dữ liệu H2 hay quyền | Astra đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Chủ dự án chốt 24 giờ gửi lại và dùng ảnh nháp. Được thử ảnh tự tạo tại máy trong đợt riêng B2_PHOTO. | Không đổi H2, không xóa tự động | Chuẩn bị phạm vi và đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_LOCAL · Astra xác nhận 18/18 và 24/24, đề nghị làm rõ mã ảnh không có trả 409. B2_PHOTO có [đặc tả](../docs/decisions/B2_PHOTO_SCOPE.md), [kiểm tra đầu](../docs/reviews/B2/photo/initial/pre-dispatch.json) thiếu đánh giá riêng. | Không đổi phạm vi B2_LOCAL | Astra đánh giá trước giao thử ảnh |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_PHOTO · Astra xác nhận phạm vi độc lập, [7/7 kiểm tra](../docs/reviews/B2/photo/checked/pre-dispatch.json). Đã sửa mô tả 409 và chạy lại kiểm tra liên kết ảnh. | Chỉ PNG tự tạo tại máy, 24 giờ | V2 triển khai và kiểm tra trên bản tạm |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_PHOTO · 3/3 bài ảnh đạt lần đầu, gồm gián đoạn, lỗi ghi và phục hồi 6 ảnh. Ruff báo thứ tự nhập thư viện. | Hạn 24 giờ, không tự xóa | Chỉnh thứ tự, kiểm tra toàn bộ và đối chiếu H2 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_PHOTO · 22/22 bài V2 đạt gồm 4 bài ảnh, H2 24/24, Ruff đạt. [Trả việc](../docs/reviews/B2/photo/checked/worker-return.json) | Mẫu PNG cục bộ, 24 giờ | Astra đánh giá độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_PHOTO · Bổ sung thử thân yêu cầu 69.632 byte được nhận và 69.633 bị từ chối. Trộn ảnh hết hạn và đổi byte sau lưu đều bị từ chối, còn 0 phiếu. | Chỉ mẫu V2 | Đồng bộ kết quả độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_PHOTO · Astra chạy lại 22 bài và H2 đạt nhưng phát hiện 2 lỗi bổ sung. Thân rỗng trả 413 thay vì 400, ảnh quá lớn khi giải nén trả 415 thay vì 413. | Phạm vi giữ nguyên | Astra sửa cục bộ, bổ sung kiểm tra và chạy lại |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | B2_PHOTO · Astra sửa 400/413 và xác minh [23/23 bài V2](../docs/reviews/B2/photo/final/reviewer-fast.json), gồm 5 bài ảnh. H2 24/24 giữ nguyên. | B2-C1/C2 chỉ trên mẫu cục bộ | V2 rà soát từ điển dữ liệu, lưu lịch sử và lựa chọn nền tảng trước B3 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Mở đối chiếu từ điển dữ liệu, lưu lịch sử và điều kiện trước B3. | B2-C1/C2, H2 bản 2 | So với SQLite và hợp đồng API |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Chủ dự án đồng ý thời hạn mặc định, mỗi đơn vị tùy chỉnh khi cài, không tự xóa. B3 chọn React, NestJS, PostgreSQL trên máy chủ nội bộ. | B3-C1 chỉ chốt hướng thiết kế | V2 hoàn thiện từ điển và kiểm tra tự động |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 3/4 bài mới đạt. SQLite trả tên cột đích trống khi tham chiếu khóa chính ngầm của site. Ruff báo C401. | Không đổi bảng dữ liệu | Sửa bộ đọc khóa ghép, chạy lại |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 4/4 bài mới đạt sau khi đọc khóa chính theo thứ tự. 10 bảng, 53 trường, 16 liên kết và 2 ràng buộc duy nhất. | H2 giữ bản 2, H1 chưa giao đủ | V2 xác minh chính sách và chạy lại toàn bộ |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 28/28 bài V2, 24/24 ca H2 và Ruff đạt. [Từ điển](../docs/specs/B2_DATA_DICTIONARY.md) và [đối chiếu B2](../docs/reviews/B2/READINESS.md) đã lập. | B3-C1 chưa chạy | Astra kiểm tra độc lập |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Thử cố ý thay cấu trúc trong bộ nhớ. Đã phát hiện cột lạ và đổi tên khóa, bỏ sót chỉ mục duy nhất tạo riêng. | Không đổi SQL ứng dụng | Mở rộng đối chiếu chỉ mục ngoài khóa chính và chạy lại |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Sau sửa, phát hiện 3/3 thay đổi mô phỏng. Chạy lại 28/28 đạt. [Trả việc](../docs/reviews/B2/dictionary/final/worker-return.json) | Giữ H2 và SQL gốc | Đánh giá bản cuối |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Astra xác nhận [28/28 V2 và 24/24 H2](../docs/reviews/B2/RESULT.md). Từ điển khớp mẫu. Cấu hình theo đơn vị, cảnh báo và xét duyệt dài hạn mới ở thiết kế. | H2-V1-20261212-01 bản 2 không đổi, H1 chưa đủ, H3 chưa xuất | V2 đặc tả mã nguồn, phiên bản và lịch sử điều chuyển trước B3 |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Mở B2-C1 đối chiếu định danh nguồn, lịch sử chuyển xe và phiên bản phiếu độc lập trong cơ sở dữ liệu mẫu. | H2-V1-20261212-01 bản 2, T04–T06 | V2 kiểm tra cả hai phía mốc chuyển và từ chối xung đột |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 6/6 bài đối chiếu mới đạt trên SQLite trong bộ nhớ. Đã thử T04, T05c, T06, khoảng trống, chuyển lại và hoàn nguyên khi lỗi ở bản thứ hai. | Không áp dụng di chuyển dữ liệu | Thử thêm mã không thể suy ra từ tên và mốc năm UTC |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 36/36 kiểm thử gồm 8 ca ánh xạ, Ruff đạt, 21 mẫu B1 và 10 mẫu API đạt. Kiểm tra năm theo UTC+7, mã 0001, từng thuộc tính mở phiếu và hoàn tác lồng nhau. | H2-V1-20261212-01 draft.2 khớp 24/24. | Hoàn tất tài liệu, chuyển rà soát độc lập. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Bàn giao [đặc tả](../docs/specs/B2_SOURCE_MAPPING.md), worker-return đạt 7/7. | H2 draft.2 giữ nguyên quyền V2. | Astra rà soát độc lập. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Astra xác minh độc lập 36/36, 21 mẫu B1 và 10 mẫu API. [Rà soát](../docs/reviews/B2/source-mapping/reviewer-fast.json) 7 đạt, 1 không áp dụng. | H2-V1-20261212-01 0.1.0-draft.2 khớp 24/24. V1 lưu ý khi giao H3 cần đối chiếu khóa qua nhiều lần xuất. Không yêu cầu sửa gói hiện tại. | V2 rà soát phần còn lại B2 trước kế hoạch B3. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Đã đồng bộ danh mục, trạng thái và bàn giao. Kiểm tra dự án 29/29, đủ tệp bằng chứng. | H2 giữ bản draft.2, chưa đối chiếu H3. | V2 giữ B2 mở. Chưa cài đặt, chưa commit. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Bắt đầu rà bằng chứng B2 và lập thiết kế, dự thảo phạm vi B3, chưa triển khai. | Không đổi H1–H3. | V2 xác định điều kiện trước khi chạy. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Ruff đạt, 36/36, 21 mẫu B1, 10 mẫu API. Không có HEAD để dựng từ checkout sạch. | H2 draft.2 khớp 24/24, T05c 403/403 và 200/409. V1 chưa giao đủ H1 và chưa xuất H3. | Soạn kế hoạch B3, giữ lệnh cài và commit ngoài phạm vi. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Đã soạn [7 ca B3](../docs/specs/B3_PLATFORM.md) và [dự thảo](../docs/work_orders/B3_LOCAL.md), chưa giao chạy. Đã sửa cách kiểm tra mã băm từ cả tệp sang đúng mục V2-RELEASE. | Giữ nguyên H2. | Rà soát độc lập các điều kiện đầu vào. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Kiểm tra lần đầu 28/29. Bản nháp kế thừa nhầm cờ triển khai của B2 trong khi quyền dùng thư viện và phiên còn mở. | Không đổi H2. | Sửa đúng mục đích lập kế hoạch, không cấp quyền triển khai. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Kiểm tra lại 29/29 sau khi chuyển bản nháp về PLAN. | Không đổi H1–H3. | Bổ sung giới hạn giao diện thử và điều kiện máy sạch. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Astra xác nhận kế hoạch P01–P07 bao phủ B3-C1 và bản nháp đã sửa đạt kiểm tra 29/29. Đã ghi rõ máy sạch, màn hình tối thiểu và điều kiện nghiệm thu B2. | V1 chưa cần gửi thêm mẫu cho bước này. | V2 hoàn thiện các khóa nguồn B2-C1 còn lại. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Sau đồng bộ đạt 29/29. Đủ liên kết, 7 ca và điều kiện máy sạch. B3_LOCAL không thuộc danh sách đang chạy. | H2 draft.2 giữ nguyên. | Tiếp tục B2-C1 trên mẫu V2. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Chủ dự án yêu cầu commit và push hiện trạng V2. Đã xác minh origin V2 trống, nhánh main, kiểm tra danh sách tệp và hai ZIP mẫu. Bỏ chỉ mục sinh riêng cho máy. | Không thay đổi dữ liệu H2. | Lưu mốc hiện tại, giữ B2 mở và B3 ở dự thảo. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Kiểm tra trước commit trên đủ 159 tệp đạt, 36/36 bài thử và 24/24 ca H2. Git báo dòng trắng cuối 6 tệp khởi tạo, giữ nguyên bản mẫu. | H2 draft.2 không đổi. | Commit mốc V2 và đẩy lên origin/main theo yêu cầu. Tiếp tục B2-C1 sau đó. |
| 12/12/2026 | B2-C1, B2-C2 → B3-C1 · Chuẩn bị | Đã xác minh mốc đầu 787ebf9 trên origin/main. Chạy thử quy trình GitHub tại máy với mốc trước là cây trống báo COV_REPAIR_BASE_REQUIRED. [Ghi nhận nguyên nhân](../docs/reviews/learnings/V2-INITIAL-BASE.json). Không sửa bộ kiểm tra. | Không thay đổi H2. | Đối chiếu lần ghi nhật ký với mốc đầu. B2 vẫn mở. |
| 12/12/2026 | B2-C1 · B2_LOCAL | Bắt đầu đối chiếu khóa lỗi, chỉ số, yêu cầu và Checklist. Cập nhật hướng dẫn đọc kho riêng theo yêu cầu. | H2 draft.2 trên bản sao V2. | Kiểm tra khóa, tham chiếu và xung đột. |
| 12/12/2026 | B2-C1 · B2_LOCAL | 6/6 bài khóa và 24/24 H2 đạt. Ruff báo 8 chỗ khởi tạo từ điển trong bài thử cần sửa cách viết. | Không đổi mã hoặc quyền V1. | Chạy lại toàn bộ sau khi sửa. |
| 12/12/2026 | B2-C1 · B2_LOCAL | 42/42 V2, Ruff đạt. 21 mẫu B1, 10 mẫu API, liên kết README đạt. | H2-V1-20261212-01 draft.2 khớp 24/24. T05c trước giao 403/403, sau giao 200/409. | Chuyển rà soát độc lập. |
| 12/12/2026 | B2-C1 · B2_LOCAL | Đã bàn giao 6 bài thử và hướng dẫn đọc kho. Kiểm tra trước và sau thực hiện đều đạt 7/7. Git xác nhận origin/main tại ea818e9, chưa đọc được Actions qua kết nối hiện có. | H2 không cần sửa gói. | Astra đánh giá độc lập. |
| 12/12/2026 | B2-C1 · B2_LOCAL | Astra kiểm tra độc lập 42/42 V2, 24/24 H2 và 9 liên kết README. [Biên bản](../docs/reviews/B2/h2-keys/reviewer-fast.json) 7 đạt, 1 không áp dụng. | H2 mới kiểm tra một bản chụp. | Chủ dự án cho phép commit và push đợt này lên main. Tiếp tục rà tiêu chí B2. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Rà tiêu chí B2 trên mốc Git 3f0b0a5, ưu tiên thay đổi quyền, tranh chấp và lỗi API. | Không thay đổi H2. | Đối chiếu mã và kiểm tra bổ sung trên mẫu. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Kiểm tra trước giao đạt 7/7. Đã có tranh chấp đóng và thu hồi xe giữa hai trang. Còn thiếu tranh chấp giao việc, trùng mã giữa đơn vị và khóa tài khoản sau lần ghi. | H1 chưa đủ, H2 draft.2, H3 chưa xuất. | V2 bổ sung đối chứng HTTP. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 3/3 ca HTTP mới đạt, Ruff đạt. Chỉ một quản lý giao thành công. Sau điều chuyển không chia sẻ lịch sử hoặc kết quả gửi lại giữa hai nơi. Tài khoản khóa nhận 401. | Không đổi luật H2. | Chạy lại toàn bộ và thử lặp tranh chấp. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | 45/45 V2, 10/10 lần thử thêm tranh chấp giao, 21 mẫu B1 và 10 ví dụ API đạt. | H2-V1-20261212-01 draft.2 khớp 24/24. | Rà soát độc lập B2-C1/C2. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Astra rà độc lập đạt. [Kết luận](../docs/reviews/B2/READINESS.md) VERIFIED B2-C1 và B2-C2 theo tiêu chí gốc trên mẫu. | H2 draft.2 đạt 24/24, chưa xác nhận chuyển dữ liệu thật. | Chuẩn bị B3-C1. Giữ dự thảo, chưa giao chạy. |
| 12/12/2026 | B2-C1, B2-C2 · B2_LOCAL | Đồng bộ kết quả và dự thảo B3. Kiểm tra dự án 29/29, đã sửa một liên kết cũ tới bài thử ánh xạ và xác minh lại đường dẫn. | Không thay đổi gói H2. | Lưu lên main theo quyền đã giao. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Bắt đầu kiểm kê nguồn, môi trường, quyền dùng thành phần và giới hạn phiên thử tại c910d39. | H1–H3 không đổi. | Đối chiếu B0 và B5 trước giao B3. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Kiểm kê 169 tệp của c910d39. Node 24.19.0, Docker CLI 29.10.1, Compose 5.8.1. Chưa xác nhận bộ máy Docker nhận lệnh. Không thấy psql trên PATH. | H2 draft.2 giữ nguyên. | Đối chiếu nguồn và giới hạn dùng thử. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Đọc đủ 169 đối tượng Git và 10 mục trong hai ZIP H2. Không thấy liên kết triển khai Apps Script, Drive hay bảng tính Google theo mẫu đã kiểm. | SHA-256 draft.2 khớp 948f4be0…e73bc26. | Ghi bằng chứng và chuyển đánh giá độc lập. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Đã bàn giao [biên bản](../docs/reviews/B3/PREFLIGHT.md) và [danh sách 169 tệp](../docs/reviews/B3/SOURCE_TREE.txt). Git xác nhận origin/main ở c910d39. | Không lấy dữ liệu mới từ V1. | Rà soát B0-C1 và giới hạn B5 độc lập. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Astra xác minh 169/169 tệp. B0-C1 VERIFIED ở c910d39. B5-C1 tách riêng nếu chỉ thử phiên giả cô lập. | Không thay đổi H2. | Rà giấy phép và phụ thuộc B0-C2. Chưa chạy B3. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Đã đồng bộ hồ sơ, kiểm tra danh sách tệp, liên kết và mã băm. Kiểm tra dự án đạt 29/29. | Không sửa V1. | Lưu mốc kiểm kê lên main, giữ phần cài đặt ngoài phạm vi. |
| 12/12/2026 | B0-C3, B1-C1 · Chuẩn bị | Kiểm tra lại 7 kịch bản, ma trận và đáp án nghiệp vụ độc lập trước B3. | H1 chưa đủ, H2 giữ bản 2, H3 chưa xuất. | Đối chiếu các điều kiện B0-C3, B1-C1. |
| 12/12/2026 | B0-C3, B1-C1 · Chuẩn bị | Đạt 7/7 mô phỏng logic và 21/21 ví dụ, 10 ví dụ API, 8 ghi sai bị chặn. | H1 chưa đủ, dùng luật V2. | Kiểm tra độc lập B0-C3 và B1-C1 để chuẩn bị mẫu B4. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Thiết kế mẫu giao diện độc lập sau B0-C3, không nối API hoặc cài thêm gói. | Dữ liệu tạo tại V2. | Kiểm tra phạm vi và đánh giá trước giao. |
| 12/12/2026 | B0-C3, B1-C1 · Chuẩn bị | Astra xác nhận [B0-C3 và B1-C1](../docs/reviews/B4/BOUNDARIES.md) đạt phạm vi độc lập V2. | Chưa xác nhận tương thích H1. | Lập phạm vi thử B4 riêng. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Kiểm tra ban đầu 6/7 đạt. Thiếu đánh giá kích hoạt riêng cho B4_PREVIEW, chưa xây giao diện. | Không phụ thuộc H1–H3. | Astra rà từng mục trước khi giao. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Astra xác nhận 6 mục kiểm tra và tính độc lập riêng. Lần chạy độc lập còn thiếu liên kết ACT. | Không mở quyền B3. | Đối chiếu hồ sơ đánh giá và chạy lại. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Đã đối chiếu đánh giá độc lập và chạy lại đạt [7/7](../docs/reviews/B4/checked/pre-dispatch.json). | Không kết nối B3 hay V1. | Giao mẫu B4 U1–U5. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Đã xác minh mốc 3a3a119 trên main. Bắt đầu mẫu cục bộ. | Giữ dữ liệu trong bộ nhớ. | Xây dựng và kiểm tra U1–U5. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Lượt đầu logic chạy nhưng Chrome áp chiều rộng nhỏ nhất 504 px. Ảnh 390 px bị cắt, chưa công nhận U5. | Chưa dùng API. | Dùng khung đúng chiều rộng và kiểm tra kích thước thực. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Sau sửa khung, Chrome báo đúng 320×680, 390×844, 1366×900, 1280×900 với CSS 200%. Đã xem ảnh 390 và 1366. | Dùng dữ liệu giả trong RAM. | Kiểm tra bàn phím và gửi rà độc lập. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Thêm phím /, Enter và Escape. Kiểm tra lại Chrome 4/4, Ruff đạt. [Trả việc](../docs/reviews/B4/checked/worker-return.json) đạt. | Mẫu độc lập không ghi máy chủ. | Astra rà soát U1–U5. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Chạy lại 45/45 bài V2, 21 ví dụ B1 và 10 ví dụ API. | H2 draft.2 khớp 24/24. | Đồng bộ README và bằng chứng. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Astra phát hiện bỏ bộ lọc khi mất mạng vô tình bật lại trạng thái bình thường. Chưa nghiệm thu U3/U4 dù bộ gốc 4/4 đạt. | Không ảnh hưởng API. | Sửa tại chỗ, thêm phép thử và chạy lại. |
| 12/12/2026 | B4-C1 · B4_PREVIEW | Astra sửa lỗi bỏ lọc và kiểm tra lại. Bài hồi quy thất bại trước sửa, sau sửa cả hai bên chạy đạt 4/4. [B4-C1 VERIFIED](../docs/reviews/B4/RESULT.md) cho mẫu độc lập. | H1, H3 chưa giao đủ. | Chờ quyền dùng môi trường thử B3 và xác minh gói. Không mở B5 hoặc triển khai thật. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Chủ dự án đã cho tải gói chính thức, dùng npm và Docker trên máy này với mẫu tự tạo. Không mở mạng ngoài, cài toàn hệ thống hay triển khai. | Giữ gói H2. | Xác minh nguồn và khả năng chạy cục bộ. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Docker Linux nội bộ 29.10.1 phản hồi. PostgreSQL 16.14 có sẵn. Lần đầu sai dấu nháy @types/pg, sau sửa npm tạo khóa 183 mục phụ thuộc và cài thử 138 mục Windows dưới .cvf/runtime, tắt script. | Không dùng V1. | Kiểm tra giấy phép và chốt phạm vi. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Lần đầu 5/7. Phụ lục thư viện làm thay đổi mã băm hồ sơ B4 đã nhận, B3 chưa được kích hoạt. | Không đổi mẫu. | Giữ hồ sơ gốc, tách phụ lục B3 riêng. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Tách phụ lục, đã giữ hồ sơ B4. Lượt sau phải chuẩn hóa xuống dòng LF khi tính mã băm phụ lục mới. | Không sửa tiêu chí. | Chuyển rà độc lập. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Sau chuẩn hóa, 6/7. Còn thiếu đánh giá kích hoạt cho B3_LOCAL. [Danh sách 183 mục](../docs/reviews/B3/NPM_INVENTORY.json) đã gửi Astra. | Không đổi H2. | Rà soát trước giao B3. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Astra xác nhận khớp 183/183 mục và tệp giấy phép. Rà độc lập đạt 6/7, chưa có liên kết hành động mới. | H2 giữ nguyên. | Gắn đánh giá đã rà và kiểm tra lại. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Kiểm tra trước giao đã đạt [7/7](../docs/reviews/B3/checked/pre-dispatch.json). | Không đổi H1–H3. | Dựng P01–P07 trong môi trường riêng. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Bắt đầu triển khai thử tại mốc 4e1017f. Sol phụ trách API, Terra giao diện, điều phối tích hợp và khôi phục. | Không lấy dữ liệu từ V1. | Dựng P01. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Biên dịch sớm thiếu api.ts, sau khi ghép còn lỗi kiểu ở 183–184 và 454. Web dựng đạt riêng nhưng cần sửa quyền tổng hợp và thứ tự lịch sử. | Không đổi H2 | Sửa trước khi thử P01. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Cây 5f94755c dựng từ bộ nhớ đệm npm trống trên máy hiện có. P01 khởi chạy, P02 chặn 7 cấu hình, P03 Chrome tạo và đóng phiếu có ảnh, P04 403/403 rồi 200/409, P05 đạt tại ba ranh giới 24 giờ. | T05c giữ quyền V2 | Kiểm tra dừng việc và phục hồi. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | P06 khởi động lại còn 5 phiếu, 9 sự kiện, 13 kết quả, 4 ảnh, 3 việc. P07 từ chối thiếu ảnh, phục hồi đủ 4 SHA-256 và ghi riêng thành công. | H2 Python 24/24 draft.2 | Rà soát độc lập trên bản sạch. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Kiểm tra khi bàn giao đạt 7/7, đã bỏ dòng thừa cuối hai tệp. 45/45 kiểm tra Python, mẫu hợp đồng, Ruff và 4 khung B4 đạt. Đọc mã thấy phần đang nhập có thể còn khi đổi vai trò. | Không đổi giao tiếp H1–H3 | Sửa và kiểm tra chuyển đơn vị trước khi lưu. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Cây 801fc334 qua P01–P07 sau sửa, gồm nhập dở A rồi đổi sang B. Lượt 513cf6d10a4b. Chạy riêng --serve mở và dừng được. | H2 draft.2 không đổi | Ghi bằng chứng và kết luận độc lập. |
| 12/12/2026 | B0-C1/C2, B3-C1, B5-C1 · Chuẩn bị | Độc lập 1fa9e4b934ee đạt bảy ca trên cùng máy. Đã thử mất phản hồi theo từng phiếu. Không còn vùng dữ liệu hoặc máy PostgreSQL thử chạy trong Docker. | H2 Python 24/24. Chưa có bằng chứng chuyển H3 | Giữ B3-C1 mở đến khi có thử trên máy sạch. Chuẩn bị chính sách B5. |
| 12/12/2026 | B3-C1, B5-C1 · aac2fbd | Mở phần chuẩn bị máy sạch và ma trận quyền B5. Chỉ soạn hồ sơ. | Giữ H2, T05c | Đối chiếu nguồn và điều kiện thử. |
| 12/12/2026 | B3-C1, B5-C1 · aac2fbd | Lượt 85b4560ca899 chạy lại từ git archive aac2fbd đạt P01–P07 trên máy cũ. Đã soạn 10 ca B5. | Không đổi H2 theo nhật ký V1 T04_RECONCILE | Rà độc lập hồ sơ, giữ mở máy sạch và lựa chọn B5. |
| 12/12/2026 | B3-C1, B5-C1 · aac2fbd | Rà soát độc lập đạt cho hồ sơ chuẩn bị. Kiểm tra liên kết, 4 vai trò × 8 đường dẫn, I01–I10 đạt. Kiểm tra riêng V2 đạt 29/29. Test-CVF-Workspace.ps1 báo REPAIR_REQUIRED do operator-local lệch phiên bản và tệp. Không sửa ngoài V2. | H2 draft.2 24/24 bản giải nén | Chờ máy sạch và quyết định B5. Chuyển lưu ý cấu hình cho người quản lý môi trường. |
| 12/12/2026 | B3-C1, B5-C1 · 174d228 | Chủ dự án hoãn cập nhật workspace. Đối chiếu hữu hạn ba vai trò mẫu với tám thao tác của B3, không xây B5. | T05c giữ nguyên | Đo kết quả cho từng ô. |
| 12/12/2026 | B3-C1, B5-C1 · 174d228 | 6b67ae438571 đạt 48/48 ô quyền với phiên giả. Khóa kỹ thuật trả 401, thu hồi xe trả 404 cho gửi lại. 2 phiếu, 6 sự kiện, 8 kết quả, 2 ảnh, 2 việc. | T05c trước giao 403/403 mỗi nơi. Không sửa H2 | Đối chiếu nhật ký và rà độc lập. |
| 12/12/2026 | B3-C1, B5-C1 · 174d228 | Nhật ký 6b67ae438571 có 73 mã yêu cầu khác nhau. Lượt riêng 559c83cb1c5f xác nhận cắt quyền khi chuyển trang và chặn dùng sai mã đọc tiếp. | Không thay đổi hợp đồng | Rà bằng chứng, giữ B5 mở. |
| 12/12/2026 | B3-C1, B5-C1 · 174d228 | Rà độc lập khớp 73 và 11 yêu cầu. Đã thêm chờ kiểm ảnh xong khi diễn tập lại d3b0acc2a769, đạt 48/48. | Không thay đổi T01–T06 | Giữ B3 mở cho máy sạch, B5 chờ quyết định. Hoãn cập nhật workspace. |
| 12/12/2026 | B3-C1, B5-C1 · 174d228 | Rà soát bổ sung xác nhận trùng thứ tự và phản hồi 73/73, hai việc MATCH. Kiểm tra liên kết ban đầu đọc nhầm lời gọi Python trong khối mã. Đã lọc phần văn bản, năm liên kết, JSON và danh mục đều đạt. | Không đổi H2 | Lưu kết quả thử mẫu. |
| 12/12/2026 | B3-C1, B5-C1 · 7fb0f0a | Chủ dự án đồng ý cả ba chính sách B5. Cập nhật thiết kế và điều kiện kiểm tra, chưa mở triển khai. | Giữ nguyên T05c và các gói chuyển giao | Rà soát B5-C1 và phụ thuộc B3. |
| 12/12/2026 | B3-C1, B5-C1 · 7fb0f0a | Kiểm tra thiết kế đủ CS1–CS3, I01–I10. Chín ví dụ G01–G09 khớp 18 giá trị quyền dự kiến khi quy đổi UTC. Hợp đồng phiên B2 còn ba vai trò. | Chưa đổi API, dữ liệu hay T01–T06 | Cần rà hợp đồng cho vai trò thứ tư trước khi lập trình. |
| 12/12/2026 | B3-C1, B5-C1 · 7fb0f0a | Rà độc lập đạt cho thiết kế 7224504e. I01 nêu rõ quyền vận hành và xe hoạt động đã được giao. G04/G09 giữ cùng người, nội dung và khóa. Đã kiểm lại 18 giá trị. | Không đổi quyền B2/B3 | B5-C1 chờ bằng chứng máy sạch B3. Không hỏi lại CS1–CS3. |
| 12/12/2026 | B3-C1, B5-C1 · 65e74b9 | Rà điều kiện máy sạch và tính tương thích của vai trò quản trị trong thiết kế CS2. Chưa mở thực hiện B5. | Giữ T05c, không đổi dữ liệu | Kiểm tra các bên sử dụng vai trò. |
| 12/12/2026 | B3-C1, B5-C1 · 65e74b9 | Đối chiếu CS2 tại 65e74b9. Cấu trúc phiên B2 và bản sao đề xuất khớp 10/10 kỳ vọng mỗi bản, SQLite chặn vai trò thứ tư. Cần giới hạn rõ vai trò trước khi đọc xe. | Giữ hợp đồng B2, H1–H3 và T01–T06 | Rà độc lập thiết kế phiên. |
| 12/12/2026 | B3-C1, B5-C1 · 65e74b9 | Rà soát độc lập đạt về thiết kế. Bổ sung sáu ca so phiên của ba vai trò cũ tại hai nơi và ca 401 cho cả hai phiên bản. Liên kết và danh mục đã kiểm tra. | Không đổi quyền B3 | Chờ môi trường sạch được cấp cho B3-C1. |

Ghi thêm một dòng sau mỗi lần bàn giao, kể cả khi dừng hoặc mở lại. Giữ lịch sử cũ.

```text
| [ngày] | [tiêu chí, mã công việc, commit hoặc SHA-256] | [kết quả, bằng chứng, giới hạn] | [không ảnh hưởng hoặc mã H, phiên bản, mã trao đổi, tình trạng] | [phụ trách, việc tiếp, điều kiện quay lại] |
```
