# B6-C2 · Rà độc lập mẫu chu kỳ và nhập lịch theo lô

13/12/2026 · [Ca thử](../../../specs/B6_BATCH.md) · [Phạm vi](../../../work_orders/B6_BATCH_LOCAL.md) · [Rà hồ sơ](final/reviewer-fast.json)

Risk: R2
Worker: B6_BATCH_LOCAL implementation team
Reviewer: b6review

Đối chiếu 12 tệp từ 4a9069c đến cây 5cbd246ad99abd124c71b2b4f5678aec0b9f9066. Chạy độc lập trial('api') và trial('web') từ tests/b5/batch_lab.py trong hai tiến trình riêng với bản biên dịch sẵn, PostgreSQL 16.14 và Chrome tại máy. Lượt c40039efa44f và 69fe5c7bffb6 đạt các ca ban đầu.

## Phát hiện và sửa tại chỗ

- Thứ tự trường tạo lịch đổi khi tách hàm kiểm tra nhãn. Yêu cầu gửi lại trong hạn từ bản trước có thể bị coi là khác nội dung. Người rà khôi phục đúng thứ tự cũ trong cycle.ts, gồm phân hệ, loại rồi mô tả. Nhóm thực hiện kiểm tra lại mã băm cũ và chuẩn hóa thứ tự trường của đối tượng khi đối chiếu lô mới, giữ nguyên thứ tự dòng.
- Trong batch.ts, mã nhóm bị giới hạn theo quy tắc mã định danh nội bộ dù danh mục cho phép mã có dấu. Người rà chuyển sang kiểm tra mã nhóm có nội dung và tra cứu chính xác tại đơn vị. Dùng lại trimCell của danh mục để xử lý khoảng trắng quanh mã xe.

## Kết quả

Cây 90e0c0700792ccd84545c0f69aac38e74f95379b, API 04f06aa8500c và Chrome 43cd5ab1e1c8 đạt sau sửa.

- J15 · Đúng vai trò và đơn vị, chặn trùng mẫu và phiên bản cũ. Đổi mẫu sau khi nhập giữ nguyên hai lịch đã tạo.
- J16 · Xem trước giữ mã 001, kiểm tra 1, 50 và 51 dòng, báo đúng dòng trùng, sai nhóm, sai ngày hoặc chỉ số. Không sinh lịch ở bước xem trước. Lịch đã có hoặc đang gắn phiếu phải được nhận diện.
- J17 · Chặn xác nhận lần đầu từ phiên khác, đổi lý do, đảo dòng hoặc thay nhóm xe. Hai phiên cùng xem trước và tranh ghi chỉ một lô thành công. Truy ngược được mẫu, phiên bản và số dòng. Sau khi đã ghi, quản lý còn quyền nhận lại kết quả sau đăng nhập lại tới trước mốc 24 giờ một mili giây. Đúng mốc bị chặn.
- J18 · Có lịch tạo tay xen giữa thì từ chối toàn bộ lô. Đọc sau khởi động lại vẫn khớp. Chrome thử lỗi trùng, sửa, xem trước lại, mất phản hồi sau ghi và gửi lại với cùng khóa. Duy nhất hai lịch được tạo từ lô hợp lệ.

Đề nghị nhận riêng J15–J18 trên mẫu tại máy cùng [kết quả chạy lại](RESULT.md) của nhóm thực hiện. Hai phiên thử trên cùng máy. B6-C2 còn mở cho nhóm bảo trì kiểm chứng trên thiết bị riêng. Chưa nhập lịch từ Excel, chưa đối chiếu lịch với V1, chưa kết luận về dùng ngoại tuyến hay phát hành.
