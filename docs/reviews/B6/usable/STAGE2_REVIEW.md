# B6 · Rà độc lập chặng 2 (S08–S13)

Risk: R2
Worker: Sonnet 5.6 High, nhóm thực hiện chặng 2
Reviewer: Opus 5.6 Medium, rà độc lập

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL 16.14 trong Docker, Chrome.

## Đã kiểm

- Đọc toàn bộ thay đổi và tệp mới, đối chiếu từng ý S08–S13, quyết định cho người báo xem tiếp phiếu và quy tắc chung.
- Tự chạy trên mã đã sửa: input_lab đủ mười phần, usable_lab, life_lab, cycle_lab, import_lab, check_import, offline_lab, queue_lab, conflict_lab, resolution_lab, reconnect_lab, linked_lab, legacy_lab, device_lab, shell_lab, history_lab và flow_lab đều đạt. Chưa chạy lại run, catalog, journal_lab, plan_lab, batch_lab, close_time_lab, tests/b3, tests/b4 và unittest, phần này thuộc lượt chạy toàn bộ của điều phối.
- Tự viết thêm bài tấn công, chạy ngoài kho:
  - Ảnh JPEG nhiều lượt quét, có vị trí và ghi chú chen giữa các lượt: phần thông tin bị bỏ, ảnh giữ nguyên. Dữ liệu thêm trước hoặc sau dấu kết thúc bị từ chối. Năm ảnh do thư viện khác tạo cho đúng từng điểm ảnh sau khi bỏ thông tin.
  - Dùng lại khóa gửi với nội dung khác hoặc người khác, gắn ảnh của người khác, gắn một ảnh vào hai phiếu cùng lúc: không lấy được ảnh và không gắn hai lần.
  - Kỹ thuật viên cũ đọc ảnh liên tục trong lúc đổi người: sau khi đổi xong luôn nhận 404.
  - 24 yêu cầu tải và gắn ảnh cùng lúc quanh giới hạn 50: không vượt 50, không có lỗi 500.
  - Tệp ảnh 1,9 MB soạn để tốn sức đọc nhất: máy chủ trả lời sau khoảng 0,1 giây.
  - Xác nhận nhập cùng lúc với đổi người, đề nghị chuyển xe và khóa tài khoản, mỗi loại 12 lượt. Hai xe chuyển chéo giữa hai nơi cùng lúc với hai lần nhập, 12 lượt. Xe quay về nơi cũ cùng lúc với nhập, 8 lượt. Không có lỗi 500, không trùng mã, không trùng thời gian phân công.
- Đọc lại phần sắp thứ tự trong usable_lab. Vòng 1 nhận xe trước, vòng 5 đóng phiếu trước, vòng 3 vẫn chạy đua thật. Khoảng kết quả 1–2 lần bị chặn đúng với cách sắp này. Bài vẫn thử đúng điều đã nêu, nhưng chỉ còn một vòng đua thật thay cho ba vòng lệch giờ.
- Xem ảnh chụp ở 390 và 1200 điểm của trang người vận hành, nháp, quản lý, duyệt mã và nhập tệp: không tràn, phần mới dùng tiếng Việt thường, chữ từ 14 px và vùng bấm từ 44 px.

## Lỗi đã tìm và sửa

1. Mức trung bình, đã chứng minh: nhập một mã xe mới cùng lúc với nhận xe chuyển đến mang đúng mã đó làm hai việc chờ nhau. PostgreSQL báo 40P01 và người nhập nhận lỗi 500. Sửa ở life.ts: nhận xe khóa sổ đếm danh mục trước khi thêm xe. Thêm bài thử S11e, bản cũ trả 500, bản sửa một bên được và một bên nhận 409.
2. Mức trung bình: tệp Excel nhỏ có thể cho mọi ô trỏ tới một đoạn chữ gần 1 MiB, trình duyệt phải dựng hàng trăm MiB. Sửa ở xlsx.ts: ô dài quá 200 ký tự báo lỗi tại ô.
3. Mức trung bình: ô có địa chỉ sai dòng hoặc chữ thường vẫn được đọc vào dòng đang xét, chỉ số chữ dùng chung để trống bị đọc thành đoạn chữ đầu tiên. Hai bảng trùng tên được nhận. Nay cả ba bị từ chối.
4. Mức trung bình: nháp gửi được một phần rồi gặp giới hạn 50 ảnh. Trang bảo gửi lại sau 24 giờ, nhưng khi đó ảnh đã gửi cũng hết hạn nên phiếu phải đối soát. Sửa ở OperatorQueue.tsx: chưa gửi phiếu nào nên nháp gửi lại toàn bộ ảnh với khóa mới.
5. Mức thấp: ảnh hoặc danh sách phiếu trả lời 401 muộn, sau khi đã đăng xuất và đăng nhập lại, làm đóng phiên mới. Sửa ở OperatorQueue.tsx và flow/main.tsx: chỉ xét phiên đã gửi yêu cầu.
6. Mức thấp: nhập phân công cho xe đã có không tăng phiên bản xe. Quản lý đang xem dữ liệu cũ có thể đổi người và hủy phân công vừa nhập mà không được báo. Nay nhận 409 STALE và phải xem lại.
7. Mức thấp: ảnh JPEG quá mười khối mỗi đơn vị được nhận dù trình duyệt không hiện được. Nay trả 415. Tệp Excel không mở được vì lý do khác không có chi tiết lỗi, nay có. Dòng giờ và số ảnh của nháp tăng lên 14 px.

Bài thử mới cho mục 1–7 nằm trong input_lab.py và input_journey.js, trừ câu báo tệp không mở được và cỡ chữ ở mục 7.

## Kết luận về các lựa chọn của người thực hiện

1. Phân công trùng thời gian: đúng. Kỳ mới sau một phân công đã kết thúc được nhận, kể cả nối liền mốc. Kỳ ghi lùi chồng lên phân công cũ chưa hủy bị từ chối, tránh hai người cùng giữ xe trong lịch sử.
2. Duyệt lại cùng mã và vai trò trả 200 kể cả khi nhân viên đã nhập: đúng, không đổi gì. Quy tắc 409 cho mã nhân viên đã có áp dụng với mã chưa từng duyệt hoặc khác vai trò.
3. Từ chối ảnh còn cờ xoay và JPEG nhiều lớp: đúng. Trang tự xoay và mã hóa lại bằng Chrome nên không tạo ra hai loại này. Chỉ phần mềm khác gửi thẳng mới gặp.
4. Ảnh không bắt buộc, 0–5 ảnh: đúng, S08 chỉ đặt mức tối đa.
5. Trang báo hỏng khi chưa cài danh sách chờ vẫn dùng ảnh mẫu: chấp nhận cho bản cài cũ. Chặng 3 phải luôn cài danh sách chờ.
6. Không nhập phân công cho tài khoản đang khóa: đúng với yêu cầu đang hoạt động của S11 và giống đổi người bằng tay.
7. Nháp gửi dở gặp giới hạn 50 ảnh: không đạt, đã sửa ở mục 4 phía trên.
8. Nghi ngờ khóa chéo: có thật, đã sửa ở mục 1 phía trên.

## Giới hạn còn lại

- Đường /v1/photos cũ không có giới hạn 50 ảnh, giữ theo hợp đồng cũ. Ảnh chưa gắn đã hết hạn chưa được dọn khỏi đĩa.
- Kỳ phân công đã bị hủy khi đổi người không được so trùng khi nhập lùi ngày. Quyền dùng xe hiện tại không bị ảnh hưởng.
- Chưa thử ảnh do Safari, Firefox hoặc điện thoại thật tạo ra.
- Tệp do Excel lưu lại chỉ có một mẫu trong kho.
- Các trang quản trị và nhập còn chữ dưới 14 px và nút dưới 44 px từ trước đợt này.

## Kết luận

ACCEPTED cho chặng 2 sau các sửa đổi trên. Không đóng B6 hay sản phẩm.
