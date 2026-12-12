# B6-C2 · Mẫu chu kỳ và nhập lịch theo lô

13/12/2026 · [Quy tắc](../../../specs/B6_BATCH.md) · [Phạm vi 4a9069c](../../../work_orders/B6_BATCH_LOCAL.md) · [Hướng dẫn mở](../../../../README.md)

Từ V2 chạy `python -B tests/b5/batch_lab.py` để dựng và thử lại. Mỗi lượt có dữ liệu tự tạo tại máy Windows, Node 24.19.0, Chrome và PostgreSQL 16.14 trong Docker. Hai phiên quản lý độc lập cùng một máy. Không mở thiết bị khác. Ngày mẫu 02/12/2026 theo giờ Việt Nam.

## Đối chiếu với quyết định chủ dự án

- J15 · API 01b6a920127b và 910549f5785d. Chỉ quản lý đúng địa điểm lưu mẫu, cần lý do. Từ chối tạo trùng kể cả khi khác mô tả, khoảng trắng và chữ hoa. Lưu lịch sử 100, 120 rồi 135 giờ. Sau khi đổi mẫu lần cuối, hai lịch đã tạo theo mẫu 120 giờ giữ nguyên toàn bộ dữ liệu.
- J16 · Nhập mã xe dạng chữ giữ 001. Kiểm tra sai nhóm, sai ngày, chỉ số âm, quá hai số lẻ, xe không có, trùng mã, danh sách rỗng, một dòng và 51 dòng. Lô 50 dòng trùng kiểm tra đủ số lỗi, không đại diện cho tải 50 xe khác nhau. Không ghi lịch khi xem trước. Đọc lại mốc giờ và ngày sau tạo khớp bản xem trước.
- J17 · Đổi phiên trước khi xác nhận, đổi nội dung, đảo dòng, đổi mẫu hoặc đổi nhóm của xe sau khi xem trước đều bị chặn. Mã hiển thị có khoảng trắng và chữ thường vẫn đối chiếu đúng xe. Hai phiên có hai bản xem trước hợp lệ cùng xác nhận, chỉ một lô thành công. Mỗi lịch lưu mã mẫu, phiên bản, số dòng, quản lý và lý do.
- J18 · Khi dòng thứ hai phát sinh lịch riêng sau khi xem trước, dòng đầu cũng không được ghi. Phân biệt lịch đã tồn tại với lịch đang gắn phiếu. Đăng xuất và đăng nhập lại không cho xác nhận lần đầu bằng bản xem trước cũ. Sau khi ghi thành công, đăng nhập lại và khởi động lại vẫn nhận được kết quả đã lưu. Trước hạn 24 giờ 1 ms trả kết quả cũ, đúng hạn từ chối, không xóa dữ liệu.

## Giao diện và đối chứng

Chrome e7ea0fa9d134 và 4695e8f242d3 thử khung 1200 và 390 px. Xem trước báo trùng, sửa dòng, đổi lý do buộc xem lại. Bỏ phản hồi sau khi máy chủ ghi. Gửi lại cùng nội dung và khóa trả 200 sau 201. Chỉ hai lịch, mỗi lịch đúng một sự kiện tạo, mẫu sửa từ 100 thành 125 giờ không đổi chu kỳ cũ. Lượt 4bbbf00fe056 kiểm tra địa chỉ mở trang và đăng nhập quản lý.

Hai tác vụ phụ bị ngắt, điều phối tiếp tục mã còn thiếu. Lượt dựng đầu phát hiện kiểu loại việc quá rộng khi tách hàm dùng chung. Đã giữ kiểu SERVICE hoặc OVERHAUL và dựng lại đạt. J07–J10 API 35c61b4d2297 và Chrome d812a8c96beb. J11–J14 API 2059ae1e3fae, 8f06934c18af và Chrome 8f7f361b1399. Node 11/11, Python 45/45, ví dụ B1 21 và API 10. H2-V1-20261212-01 draft.2 khớp 24/24 ca T01–T06. Giữ quyền B5.

## Giới hạn

Nhập tại bảng web tối đa 50 dòng cho một mẫu. Chưa nhập lịch từ Excel. Chưa đối chiếu với V1 EA-05 hay H1 về lịch, H3 chưa nhận. Không thay đổi V1. B6-C2 còn mở cho nhóm bảo trì về kiểm tra trên thiết bị riêng. Phần lưu nháp và đồng bộ khi kết nối lại thuộc B6-C3. Chưa phát hành hay triển khai. Mức kiểm tra quy trình INVOKED theo biên nhận, không kết luận điều khiển AI.

## Kiểm tra lại sau rà soát

Bản 5cbd246a đổi thứ tự trường khi tạo lịch thủ công, có thể làm yêu cầu đang chờ từ b1e73bd bị nhận nhầm là khác nội dung. Người rà đã khôi phục thứ tự gốc. Kiểm tra thêm mã SHA-256 lưu trong PostgreSQL với cấu trúc chuẩn hóa cũ và gửi lại qua API. Riêng lô mới sắp thứ tự khóa của đối tượng khi đối chiếu, vẫn giữ thứ tự dòng. Sau sửa, API 7903732ca541, Chrome f064be270b9a và J11–J14 67475a80af92 đạt.

Người rà cũng sửa giới hạn mã nhóm và dùng lại quy tắc bỏ khoảng trắng của B5. Bản 90e0c070 qua 7/7 kiểm tra bàn giao. API bd8d469249d6 thử cả nhóm NHÓM 2 và mã xe bao quanh bởi U+0085 và U+001C. J07–J10 6a84e5796568 và đối chiếu Python, Node, H2 đạt lại. Xem [rà độc lập](REVIEW.md).
