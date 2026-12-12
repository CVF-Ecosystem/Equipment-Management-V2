# B6-C1 · Rà độc lập luồng báo hỏng có ảnh

13/12/2026 · [Ca thử](../../specs/B6_FLOW.md) · [Phạm vi](../../work_orders/B6_FLOW_LOCAL.md) · [Nhóm thực hiện](returned/worker-return.json) · [Lần rà đầu](final/reviewer-fast.json) · [Sau sửa](pages-final/reviewer-fast.json)

Risk: R2
Worker: B6_FLOW_LOCAL implementation team
Reviewer: b6review

Đối chiếu 10 tệp thay đổi từ 8d8749d đến cây fe5881801ec36b2f49c7239d36bf03702deac6c3. Người rà không sửa ứng dụng hay bộ thử. Dùng bản máy chủ hiện có, biên dịch riêng trang sửa chữa với build_flow(), chạy trial('web') và trial('api') từ tests/b5/flow_lab.py trong hai tiến trình riêng. Cả hai đạt trên PostgreSQL 16.14 tại máy, kiểm tra nhật ký đạt.

## Kết quả độc lập

- F01 · Chrome 07a7cde0b64b ở 390 và 1200 px. Người vận hành chọn 001 và gửi ảnh PNG tự tạo. Quản lý tải lại, giao việc. Kỹ thuật ghi cách sửa và đóng. Quản lý thấy nội dung đã ghi, lịch sử và số liệu từ 1 mở về 0 mở, 1 đóng. Không tràn ngang ở các bước đo. Đăng xuất dọn phiếu, biểu mẫu nghiệp vụ và mật khẩu.
- F02 · Chrome bỏ phản hồi sau khi máy chủ đã ghi, lần lượt ở bước ảnh và báo hỏng. Mỗi bước nhận 201 rồi 200, một ảnh gắn một phiếu. API 9fd216e1c3bb xác nhận đổi mô tả với cùng khóa trả 409, hai khóa khác nhau sinh hai phiếu.
- F03 · Cùng lượt API, PNG hỏng trả 415 trước ghi. Ảnh khác chủ bị từ chối, không sinh phiếu. Gửi lại sau đổi người vận hành bị từ chối.
- F04 · Thiếu phiên, sai vai trò, sai nơi, đóng sớm và sai người thực hiện đều bị chặn. Hai phiên cùng người được giao tranh đóng, một lần thành công và một lần bị từ chối vì phiên bản cũ. Kiểm tra mã truy vấn cho thấy kỹ thuật chỉ nhận phiếu của mình trên xe còn hoạt động trong cùng nơi.
- F05 · Hai phiếu trên xe 001. Đóng một phiếu giữ OPEN, đóng phiếu cuối trả CHECK_RELEASE. Nơi khác có xe cùng mã không thấy phiếu. Sau chuyển, xe rời danh sách nơi cũ, kỹ thuật không còn thấy phiếu, quản lý nơi cũ giữ lịch sử hai phiếu.
- F06 · Lượt Chrome có một phiếu, lượt API có hai phiếu. Mỗi phiếu có đủ REPORT, ASSIGN, CLOSE đúng người và phiên bản 1–3 trong PostgreSQL. Kết quả yêu cầu khớp sự kiện, mỗi lượt có một PNG trên đĩa khớp SHA-256 trong bảng ảnh và một tác vụ MATCH.


## Đọc tiếp danh sách và kết luận

Bản fe588180 chỉ đọc 25 mục đầu. Đã rà lại ba tệp thay đổi trên cây cb3459074034ec8c94e4f49d91c1e45cfbd05865. Giao diện dùng nextCursor đến hết danh sách xe và lịch sử. Không thay đổi dịch vụ. Quản lý nhận dữ liệu danh sách và số liệu trước khi hiển thị cùng lúc.

Chạy độc lập `python -B tests/b5/flow_lab.py --only web` với Node 24.19.0 và PostgreSQL 16.14. Lượt 877e4831fa0f trả về 0. Chrome chạy lại luồng một ảnh một phiếu, đạt 1|3|4|1|1 và đối chiếu F06. Sau khi giao thêm 25 xe và tạo thêm 25 phiếu qua dịch vụ, Chrome đạt 26|28|29|1|1. Có 26 xe khác nhau gồm Z24 và 26 dòng lịch sử khác nhau gồm phiếu đã đóng. Kiểm tra nhật ký đạt. Không suy đoán thứ tự của những phiếu có cùng giờ mở.

Đề nghị nhận B6-C1 trong phạm vi mẫu tại máy sau khi đối chiếu F01–F06 và [kết quả chạy lại B3, B5, Python và H2](RESULT.md). Không còn vướng mắc ở giới hạn 25 mục đã thử. Chưa kết luận về tải lớn, dữ liệu thay đổi giữa hai trang, thiết bị thật, cài mới, camera, lưu nháp khi tải lại, B6-C2/C3 hoặc phát hành.
