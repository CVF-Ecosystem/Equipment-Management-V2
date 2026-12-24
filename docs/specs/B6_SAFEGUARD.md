# B6 · Sao lưu, khôi phục và giới hạn đăng nhập theo nguồn gửi

24/12/2026 · Chủ dự án đồng ý làm hai việc này trước khi thử điện thoại. Nối tiếp [S01–S16](B6_USABLE.md), theo giới hạn còn lại trong [rà chặng 1](../reviews/B6/usable/STAGE1_REVIEW.md) và [rà chặng 3](../reviews/B6/usable/STAGE3_REVIEW.md). Mẫu tự tạo, 127.0.0.1.

## Quy tắc

### U01 · Sao lưu

`node scripts/app/app.mjs backup [thư mục]`

- `[thư mục]` là nơi chứa, mặc định `sao-luu` ở gốc dự án, Git bỏ qua. Mỗi lần tạo một thư mục con mới theo thời điểm, không ghi đè. Từ chối nơi chứa khác nằm trong thư mục dự án, vì mật khẩu và ảnh có thể bị đưa lên Git.
- Một bản gồm cơ sở dữ liệu, ảnh, tệp thiết lập `app.json` và danh sách tệp kèm cỡ, SHA-256, thời điểm, sổ phiên bản lược đồ.
- Lấy cơ sở dữ liệu trước, ảnh sau. Ảnh cần lấy là đúng các ảnh mà bản cơ sở dữ liệu đó nhắc tới, từng ảnh phải khớp mã băm ghi trong cơ sở dữ liệu. Tệp đang gửi dở hoặc không được nhắc tới thì không lấy và không làm hỏng lần sao lưu.
- Chỉ báo xong sau khi đọc lại từ đĩa, đối chiếu mọi mã băm và công cụ PostgreSQL đọc được trọn bản cơ sở dữ liệu. Trước đó thư mục mang tên cho thấy là dở dang và lệnh khôi phục từ chối nó. Bị ngắt, hết chỗ, thiếu hoặc sai ảnh thì báo lỗi, nêu lý do, mã thoát khác 0.
- Chạy được khi ứng dụng đang mở mà không làm gián đoạn người dùng. Khi ứng dụng đã dừng thì chỉ mở cơ sở dữ liệu trong lúc lấy, giữ cổng để không ai mở ứng dụng chen vào, rồi dừng lại, kể cả khi lỗi hoặc bấm Ctrl+C. Máy chưa có dữ liệu thì báo và không tạo gì.
- Nói rõ bản sao nằm ở đâu, chứa mật khẩu và ảnh, nên chép sang ổ khác và giữ kín. Không in mật khẩu.

### U02 · Khôi phục

`node scripts/app/app.mjs restore <thư mục bản sao>`

- Chỉ chạy khi ứng dụng đã dừng, giữ cổng suốt lúc chạy. Hai lệnh khôi phục cùng lúc thì một lệnh bị từ chối.
- Kiểm trọn bản sao trước khi đụng tới dữ liệu. Chỉ nhận đúng các tên tệp mà U01 tạo ra. Từ chối tệp thiếu, thừa, trùng tên, sai cỡ hoặc mã băm, đường dẫn lạ, liên kết tới nơi khác, tệp thiết lập sai dạng. Mã băm chỉ phát hiện hỏng, không chứng minh ai tạo, nên thông báo nhắc chỉ khôi phục bản do mình tạo.
- Nạp vào chỗ riêng, đối chiếu sổ phiên bản với danh sách tệp của ứng dụng, áp dụng tiếp tệp mới nếu bản sao cũ hơn, thu hồi mọi phiên, kiểm lại từng ảnh. Sổ có tệp lạ, sai thứ tự hoặc sai mã băm thì từ chối. Chỉ khi tất cả đạt mới chuyển sang dữ liệu mới. Lỗi ở bất kỳ bước nào trước đó thì dữ liệu đang có không đổi.
- Việc chuyển có đúng một thời điểm quyết định. Bị ngắt trước đó thì là dữ liệu cũ, sau đó là dữ liệu mới, tính cả cơ sở dữ liệu, ảnh và mật khẩu. Lần mở, sao lưu hoặc khôi phục sau phải tự nhận ra và làm nốt hoặc bỏ phần dở trước khi dùng dữ liệu. Trên máy trống bị ngắt thì chạy lại lệnh khôi phục được.
- Dữ liệu đang có được giữ trọn, gồm cơ sở dữ liệu, ảnh và thiết lập, không xóa. Nói nó ở đâu và cách quay lại. Vẫn khôi phục được khi dữ liệu đang có thiếu ảnh, hỏng ảnh hoặc mất `app.json`. Nếu cơ sở dữ liệu đang có không mở được thì báo rõ và không đụng tới.
- Dùng được trên máy khác chưa có dữ liệu. Mật khẩu cơ sở dữ liệu sau khôi phục phải mở được đúng ổ đang dùng, không giả định bản sao và máy có cùng mật khẩu.
- Sau khôi phục, mọi phiên cũ bị từ chối, mật khẩu tài khoản theo bản sao. Nói thời điểm của bản sao, và việc làm sau thời điểm đó chỉ còn trong phần dữ liệu cũ được giữ lại.

### U03 · Giới hạn đăng nhập theo nguồn gửi

- Nguồn là địa chỉ của kết nối, lấy trước khi đọc nội dung. Bỏ qua mọi tiêu đề do người gửi đặt. IPv4 viết dạng IPv6 là một nguồn với IPv4 đó, IPv6 khác tính theo khối /64. Không lấy được địa chỉ thì dùng chung một nguồn, không bỏ qua giới hạn.
- Hàng chờ: mỗi nguồn tối đa 34 chỗ như S03 đang có, cả máy chủ tối đa 136 chỗ, các nguồn đang chờ được phục vụ luân phiên. Vẫn tối đa 2 phép tính cùng lúc. Đầy thì 429 BUSY.
- Đăng nhập, kể cả lúc đọc tài khoản và tạo phiên, giữ hoặc chờ tối đa 2 kết nối cơ sở dữ liệu cùng lúc. Dồn dập không được sinh lỗi 500.
- Chặn: một nguồn sai mật khẩu 100 lần trong 15 phút, tính chung mọi tên, thì bị từ chối đăng nhập 5 phút, rồi đếm lại từ đầu. Thời gian chặn không tăng dần, để một người phá không khóa cả văn phòng lâu. Xét lại giới hạn khi tới lượt tính, nên yêu cầu gửi cùng lúc không vượt quá 101 lần.
- Chỉ tính lần sai mật khẩu, tên thật hay không có đều như nhau. Không tính đăng nhập đúng, lỗi máy chủ và lần đã bị từ chối 429. Đăng nhập đúng không xóa bộ đếm của nguồn, nếu không người có một tài khoản sẽ xóa được liên tục.
- Trong lúc nguồn bị chặn, mật khẩu đúng cũng nhận 429 TOO_MANY kèm số giây phải chờ, không tính mã. Bị chặn cả theo tên và theo nguồn thì báo thời gian dài hơn. Phiên đang mở, tạo tài khoản và đặt lại mật khẩu của quản trị không bị chặn theo nguồn.
- Nhớ tối đa 10.000 nguồn, đầy thì bỏ mục hết hạn trước, không bỏ mục đang chặn khi còn mục khác. Mất khi khởi động lại, nên chủ máy có thể dừng rồi mở lại ứng dụng để vào ngay. Không ghi địa chỉ vào nhật ký.
- Giữ nguyên S03. Bài thử S03 trong `usable_lab.py` gửi từ 127.0.0.1 phải đạt nguyên trạng.

Giới hạn đã biết: người cùng địa chỉ với kẻ gửi dồn dập có thể phải chờ. Nhiều nguồn cùng phá vẫn làm đầy hàng chờ. Nếu điện thoại đi qua một chương trình chuyển tiếp trên máy này thì mọi điện thoại có chung địa chỉ 127.0.0.1, phải rà lại trước khi thử điện thoại.

## Ca thử

- U01: sao lưu trong lúc gửi ảnh và đóng phiếu, rồi khôi phục chính bản đó và đối chiếu. Sao lưu khi đã dừng, sau đó cơ sở dữ liệu lại dừng. Ngắt ở nhiều thời điểm. Thiếu ảnh, ảnh sai nội dung, tệp ảnh dở không được nhắc tới. Hai lần cùng thời điểm. Nơi chứa không ghi được, nằm trong dự án, có dấu tiếng Việt và khoảng trắng. Máy chưa có dữ liệu. Mở ứng dụng trong lúc sao lưu khi đã dừng.
- U02: đối chiếu nội dung mọi bảng, trừ phiên bị thu hồi, và mã băm từng ảnh. Mở ứng dụng, đăng nhập bằng mật khẩu trong bản sao, xem ảnh, phiên cũ nhận 401. Sửa một byte ở từng loại tệp, thiếu tệp, thêm tệp, đường dẫn thoát thư mục kiểu Windows và Linux, bản dở dang, lược đồ lạ, lược đồ cũ hơn, tệp nâng lược đồ bị lỗi: dữ liệu đang có không đổi. Ngắt trước, ngay sau và quanh thời điểm chuyển, rồi mở ứng dụng hoặc chạy lại. Ứng dụng đang mở. Máy trống với mật khẩu cơ sở dữ liệu khác. Mất `app.json`. Ảnh đang có bị hỏng. Quay lại được dữ liệu trước khôi phục. Khôi phục hai lần liền.
- U03: các nguồn khác nhau thử bằng 127.0.0.2, 127.0.0.3 trên cùng máy, IPv6 thử ở mức hàm. Một nguồn gửi 60 luồng với tên khác nhau, năm người từ nguồn khác đăng nhập được, người đang làm việc không chờ quá 2 giây, không có lỗi 500, đo cả trước và sau khi nguồn bị chặn. Tiêu đề giả. IPv4 dạng IPv6, hai địa chỉ cùng và khác khối /64. Lần sai thứ 99, 100 và gửi cùng lúc quanh mốc đó. Đăng nhập đúng xen giữa không xóa bộ đếm. Đủ trần bộ nhớ. Mười người cùng địa chỉ, mỗi người sai bốn lần rồi đúng. Ngay trước và đúng lúc hết hạn chặn. Quản trị đang có phiên vẫn đặt lại được mật khẩu khi nguồn của mình bị chặn.

## Quy tắc chung

Theo quy tắc chung của [S01–S16](B6_USABLE.md). Không cài gói mới, dùng công cụ có sẵn trong ảnh PostgreSQL đã ghim. Bài thử dùng tên riêng và nơi chứa bản sao riêng, không đụng dữ liệu v2app hay thư mục `sao-luu` của chủ dự án, tự dọn phần mình tạo. Thông báo bằng tiếng Việt thường dùng. Lệnh mới có trong `tests/run_all.py` và chạy được trên GitHub.

Chưa thuộc đợt này: sao lưu tự động theo lịch, mã hóa bản sao, gửi bản sao ra ngoài máy, HTTPS, mở cổng ra mạng, điện thoại P01–P04, dữ liệu thật, phát hành. Sao lưu này chưa đáp ứng B9-C2. Không đóng B6, B9 hay sản phẩm.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_SAFEGUARD_LOCAL.md --receipt-dir docs/reviews/B6/safeguard/checked --phase pre-dispatch
~~~
