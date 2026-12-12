# B7-C1 · Rà độc lập dữ liệu và hai lượt đến muộn

13/12/2026 · b6review · Nền e6aa5d1 · [Đặc tả dữ liệu](../../specs/B7_CHECKLIST_DATA.md) · [K06b](../../specs/B7_K06B.json) · [Thiết kế](../../specs/B7_CHECKLIST_DESIGN.md) · [K01–K09](../../specs/B7_CHECKLIST_CASES.json)

**Đề nghị nhận đặc tả dữ liệu sau khi rà lại hai quyết định ngày 13/12.** Mục 3.7 chỉ cho quản lý tại đơn vị chốt thủ công sau khi đã xử lý hết bất thường liên quan và có đủ kết quả. Kiểm tra quyền và phiên bản trước khi chốt. Ghi người thực hiện, thời điểm máy chủ và sự kiện cùng giao dịch. Lỗi ghi lịch sử phải hoàn tác. Gửi lại cùng khóa không chốt lần nữa.

## Đối chiếu nguồn và giao dịch

Đọc dictionary.json từ gói H2-V1-20261212-01 draft.2 có SHA-256 khớp [bảng đầu vào](../../specs/B7_CHECKLIST_INPUTS.md). So bằng mã cả 23 trường, thứ tự, kiểu, khả năng nhận null và khóa chính của reading, submission, question và answer. Cặp source và source_key duy nhất riêng ở reading và submission. Đã kiểm tra lại ba điểm sau sửa gồm phân biệt nguồn H2 với mã mẫu X/Y, lưu người thực hiện trong kết quả yêu cầu và đối chiếu cả mã gốc, cờ hợp lệ, chỉ số trước và liên kết khi gửi lại.

K01–K04 và K08 giữ mốc giờ, quyền đối soát, bản gốc và lịch sử nguồn. K05, K07 và K09 tách quyền ghi của người được giao khỏi quyền quản lý, phân biệt câu thiếu, null và chuỗi số không. Khi giao dịch lỗi, phải giữ vị trí đã hoàn tất trước đó. Gửi lại không làm tăng số lượt hoặc ghi thêm sự kiện nghiệp vụ.

## K06 và K06b

Đã tính lại bằng số thập phân từ năm lượt theo thứ tự nhận, chọn mốc hợp lệ sớm nhất trong ngày. Khớp cả sáu trạng thái mẫu. Kỳ chốt giữ 10 giờ, kỳ mở từ 15 thành 16 rồi 17. Đề nghị 9 giờ bị thay bởi đề nghị 8 giờ. Duyệt P1 cũ không thay đổi dữ liệu. Duyệt P2 cho 8 cộng 17 bằng 25, gửi lại không làm tăng tổng. Khi hai mốc biên khác nhau, hiện từng kỳ và cảnh báo, ẩn tổng bị ảnh hưởng cho tới khi mốc khớp. Không hiện số không thay tổng ẩn hoặc che các tổng khác.

Đã kiểm tra thêm nhánh reject_P2 trong JSON. Từ receive_R5, bác P2 giữ nguyên 10 giờ và 17 giờ, lần lượt dùng R2 và R5 ở biên. Không còn đề nghị chờ duyệt nhưng vẫn cần đối soát. Tổng xác nhận để trống, không cộng thành 27 giờ.

Chỉ kiểm tra hồ sơ, phép tính và tính nhất quán của ví dụ. Chưa thử giao dịch, quyền hoặc đồng bộ trên ứng dụng B7. B6 P01–P04 còn mở. Không thay đổi dữ liệu V1 hoặc H2 và chưa giao xây dựng.
