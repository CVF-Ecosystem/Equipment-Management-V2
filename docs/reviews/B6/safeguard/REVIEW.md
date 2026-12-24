# B6 · Rà độc lập sao lưu, khôi phục và giới hạn đăng nhập (U01–U03)

Risk: R2
Worker: Sonnet, nhóm thực hiện
Reviewer: Opus 5.6, rà độc lập

24/12/2026 · [Quy tắc](../../../specs/B6_SAFEGUARD.md) · Mẫu tự tạo, 127.0.0.1, một máy Windows, PostgreSQL trong Docker.

## Kết luận

ACCEPTED sau các sửa đổi dưới đây. Trên mã cuối, `python -B tests/run_all.py --jobs 3` cho kết quả 36 passed, 0 failed trong 17,0 phút. Không đóng B6, B9 hay sản phẩm.

## Lỗi đã tìm và sửa

1. Mức trung bình: mất `app.json`, khôi phục không thành, sau đó tìm lại đúng tệp cũ thì không mở được dữ liệu nữa (`password authentication failed`). Lệnh khôi phục đã đổi mật khẩu cơ sở dữ liệu trước khi chuyển, trái với "dữ liệu đang có không đổi". Đã dựng lại được lỗi. Nay mật khẩu cũ, ở dạng mã hóa của PostgreSQL, được ghi lại trước và trả về khi bỏ phần dở.
2. Mức trung bình, chỉ ở bài thử: bỏ bước đọc lại mã băm, hoặc bỏ bước PostgreSQL đọc trọn bản, thì bài thử sao lưu vẫn đạt. Mã ứng dụng đúng. Đã thêm bài làm hỏng ảnh và cắt ngắn bản cơ sở dữ liệu giữa chừng.
3. Mức thấp: chọn ổ đĩa không có, ví dụ rút USB hoặc sai chữ cái, thì hiện lỗi kỹ thuật bằng tiếng Anh. Nay báo bằng tiếng Việt là không có ổ đó.
4. Mức thấp: bản sao có `Thumbs.db`, `desktop.ini` hoặc `.DS_Store` bị từ chối mà không nói phải làm gì, trong khi Windows ẩn các tệp này. Vẫn từ chối, nay nói rõ nguồn gốc và trên Windows in sẵn lệnh xóa đúng tệp đó.
5. Mức thấp, tìm khi đọc mã: bị ngắt đúng lúc dọn phần cuối thì thư mục `khoi-phuc-dang-do-xong`, có bản cơ sở dữ liệu, còn nằm lại tới lần khôi phục sau. Nay lần mở hoặc sao lưu kế tiếp cũng dọn. Không có bài thử riêng cho đúng thời điểm này.

Tệp đã sửa: `scripts/app/backup.mjs`, `tests/b6/restore.test.mjs`, `tests/b6/backup.test.mjs`. Mục tiêu, thiết kế, phạm vi và quyền không đổi. Phần đăng nhập không phải sửa.

## Đã kiểm

- Đọc toàn bộ thay đổi, đối chiếu U01–U03.
- Bài tấn công ngoài kho, chạy trong bản sao riêng. Lần đầu mục 1 lỗi, sau sửa đạt cả 6 bài:
  - ngắt nối tiếp bốn lần trong lúc làm nốt, rồi ngắt ngẫu nhiên tối đa 12 lần: luôn là dữ liệu cũ hoặc mới, không lẫn;
  - dữ liệu do bản ứng dụng trước tạo ra vẫn mở được, đúng mật khẩu, ảnh và dữ liệu. Lệnh `backup` và `stop` mới dùng được khi bản trước đang chạy;
  - tắt cưỡng bức ứng dụng trong lúc sao lưu rồi khôi phục: khôi phục bị từ chối, sao lưu báo lỗi, dữ liệu vẫn mở được và khôi phục lại được;
  - đường dẫn có dấu tiếng Việt, khoảng trắng, `&`, `%`, ngoặc.
- 360 lần đăng nhập bị người gửi cắt giữa chừng: sau đó đủ 34 chỗ, không có BUSY.
- Bỏ thử từng biện pháp bảo vệ để xem bài thử có phát hiện không:
  - Đăng nhập: 11 kiểu đều bị phát hiện (luân phiên, xét lại khi tới lượt, đếm theo nguồn, tiêu đề giả, nguồn đổi theo từng yêu cầu, 34 chỗ, 2 lượt, trả lượt, trả chỗ, giữ mục đang chặn, việc của quản trị). Một kiểu thứ 12 làm hỏng bước dựng nên không tính.
  - Khôi phục: 5 kiểu đều bị phát hiện (chuyển trong một giao dịch, lấy bản mới đi trước khi xét, thu hồi phiên, kiểm ảnh, giữ ảnh hỏng), thêm mật khẩu cũ ở mục 1.
  - Sao lưu: bỏ ảnh chụp thời điểm bị phát hiện. Hai kiểu ở mục 2 lúc đầu lọt, nay bị phát hiện.
- Dồn 60 luồng từ một nguồn, lần chạy cuối: người khác đăng nhập chậm nhất 0,58 giây, người đang làm việc chờ lâu nhất 0,22 giây.
- Đọc mã: mật khẩu không nằm trong tham số lệnh, bản sao trong `sao-luu` bị Git bỏ qua. Bài thử kiểm mật khẩu không in ra màn hình và địa chỉ không vào nhật ký.

## Quyết định về các điểm được hỏi

1. Quay lại dữ liệu giữ lại đã thiếu hoặc hỏng ảnh, có cảnh báo: chấp nhận. Đây là dữ liệu của chính máy này, chặn lại thì mất đường quay về. Bản sao vẫn phải đủ ảnh.
2. Thư mục giữ lại chỉ dùng được trên máy này khi còn ổ Docker: chấp nhận, đúng yêu cầu giữ trọn và nói nó ở đâu. Không thay cho bản sao lưu. Tài liệu cần nói rõ.
3. Từ chối sao lưu thứ hai khi ứng dụng đã dừng: chấp nhận. Lệnh báo chờ rồi chạy lại. Khi ứng dụng đang mở, hai lần sao lưu cùng lúc vẫn được.
4. Máy trống để lại một cơ sở dữ liệu `b3_truoc_…` rỗng: chấp nhận, không có dữ liệu và không gây nhầm.
5. Tệp lạ như `Thumbs.db`: vẫn từ chối theo U02, nhưng thông báo cũ chưa dùng được cho người không rành kỹ thuật, đã sửa ở mục 4. Muốn tự bỏ qua các tệp này thì phải đổi U02.
6. Cơ sở dữ liệu giữ lại dồn dần: chấp nhận cho đợt này vì U02 cấm xóa. Mỗi lần khôi phục thêm một bản. Cần lệnh dọn có hỏi lại trước khi dùng lâu dài.

## Giới hạn còn lại

- Chưa chạy trên Linux hay GitHub. Bộ thử dài thêm, giới hạn 45 phút với hai luồng trên GitHub cần xem ở lần chạy đầu.
- Bản sao do người khác cố ý tạo, có mã băm đúng, vẫn chạy được lệnh trong cơ sở dữ liệu khi nạp. Đã thử: bản có thêm bảng và mã tự chạy được nhận. Lời nhắc chỉ khôi phục bản do mình tạo in ở cuối lệnh, không chặn được việc này.
- Bản sao không mã hóa. Sao lưu bị tắt cưỡng bức để lại thư mục `.dang-do` có thể chứa mật khẩu và ảnh, chưa có lệnh dọn.
- Tắt cưỡng bức lệnh sao lưu hoặc khôi phục có thể để cơ sở dữ liệu còn chạy cho tới lệnh sau.
- Chưa thử mất điện thật, ổ đĩa đầy thật (chỉ giả lập), ổ mạng hay dữ liệu lớn.
- Bốn nguồn cùng dồn dập vẫn làm đầy 136 chỗ. Người biết tên đăng nhập vẫn làm tên đó bị chặn tạm như S03. Qua chương trình chuyển tiếp, mọi điện thoại chung một địa chỉ, phải rà trước khi thử điện thoại.

Không khẳng định: đáp ứng B9-C2, dùng dữ liệu thật, HTTPS, mở cổng ra mạng, điện thoại, phát hành.
