# B6 · Rà độc lập chặng 3 (S14–S16)

Risk: R2
Worker: Sonnet 5.6 High, nhóm thực hiện chặng 3
Reviewer: Opus 5.6 Medium, rà độc lập

24/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL 16.14 trong Docker, Chrome.

## Đã kiểm

- Đọc thay đổi và tệp mới của chặng 3, đối chiếu S14–S16 và quy tắc chung. So phần mã chuyển từ main.tsx sang các tệp trang với bản đã ghi Git.
- Trước khi chạy xác nhận chưa có ổ dữ liệu, vùng chứa, mạng v2app hay thư mục .runtime/a00000000001. Chạy đúng lệnh mặc định `node scripts/app/app.mjs` tại 127.0.0.1:8480, bốn lần chạy trọn. Dừng bằng `stop` hai lần và bằng Ctrl+C thật trong cửa sổ lệnh riêng hai lần, thêm một lần bấm Ctrl+C sau ba giây. Mở lại vẫn còn phiếu, ảnh và tài khoản.
- Đi trọn bằng Chrome trên ứng dụng đó: báo hỏng kèm ảnh, lưu nháp, gửi, phân công, đổi người, nhật ký, đóng, người báo xem kết quả, quản lý xem lịch sử. Duyệt mã, tải tệp mẫu Excel rồi nhập lại, cấp tài khoản, khóa, mở khóa, đặt lại mật khẩu, đăng nhập bằng tài khoản mới. Lập kế hoạch, lịch bảo dưỡng, mẫu theo nhóm, chuyển xe sang B, B nhận và thấy lịch, tạo ảnh QR.
- Xem ảnh chụp các trang ở 390 và 1200 điểm.
- Trả lời đến muộn: 12 mục thực đơn của bốn vai trò, mỗi mục hai cách (yêu cầu tới máy chủ sau khi đăng xuất, và kết quả về sau khi đăng xuất), người khác đã đăng nhập. Cả 24 trường hợp giữ nguyên màn hình người sau. Hai khung cùng trình duyệt với hai tài khoản: nháp không lẫn, đăng xuất bên này không ảnh hưởng bên kia.
- Bộ cài: ngắt tiến trình 76 lần ở thời điểm khác nhau trên ba cơ sở dữ liệu mới. Sổ luôn là phần đầu của danh sách, lược đồ cuối giống bản cài liền một lần. Thêm tệp mới khi đã có dữ liệu thì dữ liệu còn đủ. Tệp đổi thứ tự, thiếu tệp và cơ sở dữ liệu có bảng nhưng mất sổ đều bị từ chối, không mất dữ liệu.
- Bộ chạy thử: cho chạy bài lỗi, bài tự ngắt, tệp thiếu, lệnh thiếu và bài treo có mở cơ sở dữ liệu. Tất cả được báo lỗi đúng tên, các bài sau vẫn chạy.
- Không đăng nhập: trang chủ và tệp tĩnh không có dữ liệu, tên hay mật khẩu. Các đường dữ liệu đã thử trả 401, đường dẫn tới tệp mật khẩu trả 404.

## Lỗi đã tìm và sửa

1. Mức trung bình: ứng dụng ghép thiếu nút đăng xuất khỏi mọi máy. Nay mọi vai trò có nút Đăng xuất mọi máy. Chỉ báo xong khi máy chủ xác nhận, nếu không thì nói rõ các máy khác chưa đăng xuất.
2. Mức trung bình: khi mất kết nối, các trang quản lý và quản trị hiện câu tiếng Anh của trình duyệt. Nay nói bằng tiếng Việt là chưa rõ kết quả và cần xem lại trước khi làm lại.
3. Mức trung bình: đặt tên đăng nhập có dấu chấm hoặc có dấu tiếng Việt thì chỉ được nhắc về mật khẩu. Nay nêu rõ ký tự được dùng.
4. Mức trung bình: trên điện thoại, chọn phiếu hoặc bấm nút ở cuối trang thì chi tiết và kết quả nằm ngoài màn hình. Nay trang cuộn tới chi tiết và dòng kết quả luôn ở trong tầm nhìn.
5. Mức thấp: chuyển mục ngay khi đang phân công, đổi người hoặc đóng phiếu có thể làm mất thông báo lỗi đến sau. Nay thực đơn chờ kết quả.
6. Mức thấp: mô tả dài tràn khỏi khung phiếu ở 390 điểm. Phép kiểm màn hình cũ không thấy, nay có kiểm.
7. Mức thấp: tệp mật khẩu ghi dở có thể hỏng khi bị ngắt, và tệp hỏng, thiếu tệp lược đồ hiện lỗi kỹ thuật bằng tiếng Anh. Nay ghi trọn tệp rồi mới thay, thông báo bằng tiếng Việt. Thông báo mất tệp mật khẩu nói thêm là ảnh cũng nằm trong thư mục đó.
8. Mức thấp: cơ sở dữ liệu có bảng nhưng không có sổ phiên bản vẫn bị tạo một sổ trống trước khi báo lỗi. Nay không bị thay đổi gì.
9. Mức thấp: bài thử bị dừng do treo để lại cơ sở dữ liệu trong Docker. Nay bộ chạy tự dọn đúng phần của bài đó. Thiếu một chương trình không còn làm hỏng luồng chạy. Phần nhật ký in ra dài hơn vì trên GitHub không giữ tệp nhật ký.
10. Mức thấp: trang nhập báo thêm bước tiếp theo sau khi nhập nhân viên, hai nút tệp thẳng hàng, 512 KiB ghi là 512 KB, gợi ý nơi nhận xe chỉ còn A hoặc B.

Bài thử mới cho mục 1–8 nằm trong tests/b6, trừ phần gợi ý giao diện ở mục 10. Mục 9 thử bằng bài ngoài kho.

## Kết luận về các điểm được hỏi

1. Bộ chạy thử có đủ mọi tệp thử hiện có. Bốn tệp catalog_api, catalog_preview, check_import và check_preview được các bài khác gọi.
2. Đăng xuất mọi máy: cần có cho mọi vai trò, đã thêm.
3. Trả lời đến muộn: đạt với mọi trang.
4. Bộ cài: đạt. Lệnh chạy thứ hai khi ứng dụng đang chạy bị chặn ở cổng trước khi đụng tới dữ liệu.
5. Lệnh mặc định: đạt. Đã xóa vùng chứa, ổ dữ liệu, mạng v2app và thư mục a00000000001 do lượt rà tạo.
6. Docker tắt, thiếu Docker, thiếu thư viện, cổng bận: thông báo tiếng Việt, thử bằng mô phỏng, không dừng Docker Desktop.
7. Tệp tự chạy trên GitHub: chỉ quyền đọc, không bí mật, dùng pull_request, không đưa dữ liệu người ngoài vào lệnh, mã công cụ giống b3-clean-linux.yml.
8. Giao diện: đạt sau các sửa trên. Thành viên thử không dùng và xe X không hiện.
9. Quyền không đổi. api.ts chỉ thêm phần đưa trang chủ về ứng dụng ghép.

## Giới hạn còn lại

- Chưa chạy trên Linux. Lần đầu là sau khi đẩy lên GitHub. Điểm dễ lệch là phông chữ khác làm phép kiểm khung ở 390 điểm báo lỗi. Thời hạn 45 phút là ước lượng từ thời gian chạy trên máy này.
- Mật khẩu và ảnh nằm trong platform/b3/.runtime/a00000000001. Lệnh dọn tệp Git bỏ qua hoặc xóa thư mục này sẽ mất ảnh và không mở lại được dữ liệu. Chưa có lệnh sao lưu.
- Bấm Ctrl+C trong vài giây đầu có thể để cơ sở dữ liệu còn chạy. Dữ liệu không mất, chạy lại hoặc dùng lệnh stop là được.
- Hai lệnh chạy cách nhau đúng lúc lệnh đầu nhường cổng cho máy chủ có thể làm một lệnh báo lỗi. Chưa dựng lại được để thử, đọc mã không thấy đường mất dữ liệu.
- Tệp Excel vẫn ghi thời gian phân công theo giờ UTC đúng mẫu đã chốt. Người quản trị và quản lý còn phải gõ mã nhân viên, mã thành viên thay vì chọn.
- Ở các trang Xe, Danh mục và Tài khoản, chuyển mục khi đang gửi vẫn có thể không thấy thông báo lỗi. Mở lại mục sẽ thấy dữ liệu đúng.
- Chưa thử điện thoại thật, Safari hay Firefox.

## Kết luận

ACCEPTED cho chặng 3 sau các sửa đổi trên. Trên mã cuối, `python -B tests/run_all.py --jobs 3` cho kết quả 31 passed, 0 failed trong 10,0 phút. Không đóng B6 hay sản phẩm.
