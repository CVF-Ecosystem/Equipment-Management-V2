# B6 · Chọn theo tên và trang tổng quan của quản lý

24/12/2026 · Phần 2 trong bốn phần hoàn tất MVP theo [chỉ đạo chủ dự án](../../CVF_SESSION_MEMORY.md). Nối tiếp [S01–S16](B6_USABLE.md) và [U01–U03](B6_SAFEGUARD.md). Giữ [J01–J06](B6_JOURNAL.md), [quyền B5](B5_IDENTITY.md). Mẫu tự tạo, 127.0.0.1, không cài gói, không thêm bảng.

## Quy tắc

### V01 · Chọn thay vì gõ mã

- Trong ứng dụng gộp, bốn chỗ đang bắt nhớ và gõ mã đổi thành danh sách chọn: cấp tài khoản, sửa tài khoản, đổi người phụ trách xe, giao xe tạm. Mã nhân viên mới khi duyệt và tên đăng nhập mới vẫn gõ vì chưa tồn tại. Các trang riêng cũ giữ ô nhập cho bài thử cũ.
- Người hiện là `Tên (mã)`, cùng cách với lịch sử phiếu. Thiếu tên thì hiện mã. Mã là mã thành viên, riêng cấp tài khoản dùng mã nhân viên. Xe hiện là `mã · tên`. Không chọn sẵn người hoặc xe.
- Danh sách chỉ gồm lựa chọn máy chủ sẽ nhận, cùng nơi:

| Chỗ chọn | Được hiện |
|---|---|
| Cấp tài khoản | Nhân viên hoạt động, chưa có tài khoản, không phải quản trị tài khoản |
| Sửa tài khoản | Người đã có tài khoản và còn là nhân viên hoạt động, trừ quản trị tài khoản. Gồm cả tài khoản đang khóa để mở khóa, có ghi "Đang khóa" |
| Đổi người phụ trách, giao xe tạm | Vận hành có tài khoản không khóa và còn là nhân viên hoạt động |
| Xe để giao tạm | Xe ACTIVE |

- Máy chủ vẫn kiểm tra lại từng lần ghi, danh sách không phải là quyền. Danh sách vận hành chỉ trả cho MANAGER của nơi đó để giao xe theo CS3 và C06, danh sách tài khoản chỉ trả cho ACCOUNT_ADMIN.
- Danh sách rỗng thì nói rõ vì sao và làm gì tiếp. Lựa chọn vừa bị người khác làm mất hiệu lực thì báo lỗi dễ hiểu, không ghi, tải lại danh sách và bỏ lựa chọn đó. Các ô khác đã nhập giữ nguyên, trừ mật khẩu được phép xóa.

### V02 · Hiện tên người

- Mọi trang của quản lý trong ứng dụng gộp có mã người thì hiện `Tên (mã)`: chọn và đổi kỹ thuật viên, người xử lý, nhật ký, người phụ trách xe, lịch sử phiếu, kế hoạch, lịch bảo dưỡng, mẫu theo nhóm và hoạt động của xe. Danh sách tài khoản của quản trị cũng vậy.
- Chỉ trả tên của người mà mã đã có trong chính phần dữ liệu người gọi được nhận, và chỉ người cùng nơi. Kỹ thuật chỉ thêm tên của mình và người ghi nhật ký trên phiếu đang xem. Vận hành không nhận thêm gì.
- Giữ nguyên tên, kiểu và giá trị các trường hiện có, `technicians` vẫn là mảng mã. Phần thêm nằm ở trường mới. Không thêm trường ở cấp ngoài cùng của `/v2/accounts` vì bài cũ kiểm đúng tập trường. Hệ thống chưa có cột tên vẫn chạy và hiện mã.

### V03 · Giao xe tạm trong ứng dụng

- Thực đơn quản lý có mục Giao xe tạm: giao xe cho người trực thay theo khoảng thời gian, kèm lý do, xem danh sách và thu hồi, bằng quy tắc quyền tạm sẵn có của B5. Quyền này không đổi người phụ trách chính thức, trang nói rõ điều đó.
- Giờ nhập và hiện theo giờ Việt Nam (UTC+7), không theo múi giờ của máy. Trang chặn kết thúc không sau bắt đầu và kết thúc không sau giờ máy chủ.
- Trạng thái tính theo giờ máy chủ, xét theo thứ tự:
  1. đã thu hồi khi có giờ thu hồi trước giờ kết thúc, gồm cả khi xe chuyển hoặc thanh lý
  2. sắp tới khi chưa đến giờ bắt đầu
  3. đang hiệu lực từ đúng giờ bắt đầu đến trước giờ kết thúc
  4. đã hết từ đúng giờ kết thúc
- Chỉ dòng sắp tới và đang hiệu lực có nút thu hồi. Đường giao xe không có khóa gửi lại, nên khi mất phản hồi phải báo chưa rõ kết quả và tải lại danh sách trước khi cho gửi tiếp, không tự gửi lại.
- Người nhận đang mở ứng dụng thấy xe mới khi mở lại mục Báo hỏng lúc có mạng, không phải đăng nhập lại. Tải lỗi thì giữ danh sách cũ. Không đổi nháp và quy tắc ngoại tuyến.

### V04 · Tổng quan của quản lý

Trang đầu tiên quản lý thấy sau đăng nhập ở ứng dụng gộp. Chỉ quản lý, chỉ nơi mình.

| Số | Định nghĩa | Mở tới |
|---|---|---|
| Chờ phân công | Phiếu REPORTED | Điều phối, đúng phiếu |
| Đang xử lý | Phiếu ASSIGNED | Điều phối, đúng phiếu |
| Quá hạn kế hoạch | Phiếu chưa đóng, gồm cả phiếu đột xuất còn giữ hạn, có hạn hiện hành theo J09 và giờ máy chủ đã qua hạn. Đúng thời điểm hạn chưa là quá. Không có hạn thì không bao giờ gọi là quá hạn, theo J01 | Kế hoạch, đúng phiếu |
| Hạn cần đối soát | Phiếu chưa đóng mà J05 báo cần đối soát. Không tính vào quá hạn | Kế hoạch, đúng phiếu |
| Bảo dưỡng đến hạn | Lịch của xe ACTIVE có trạng thái DUE theo J06, kể cả đúng mốc | Lịch bảo dưỡng, đúng lịch |
| Sắp đến hạn | Lịch của xe ACTIVE, chưa DUE, và có ít nhất một điều kiện: hạn ngày sau hôm nay và không quá hôm nay cộng 30 ngày theo lịch Việt Nam, hoặc `due.meter` trừ chỉ số hiện tại không quá 10% chu kỳ giờ đầy đủ | Lịch bảo dưỡng, đúng lịch |
| Chờ xác nhận giờ | Lịch của xe ACTIVE có `confirmHours`, kể cả lịch đã hoặc sắp đến hạn theo tháng | Lịch bảo dưỡng, đúng lịch |
| Chờ nơi mình duyệt | Yêu cầu PENDING: xe chuyển đến nơi mình, hoặc thanh lý tại nơi mình | Xe, đúng đề nghị |
| Đã gửi, chờ nơi khác | Yêu cầu PENDING chuyển xe đi do nơi mình lập | Xe, đúng đề nghị |

- Mỗi phiếu, lịch hoặc yêu cầu có tối đa một dòng trong một nhóm, nhưng có thể nằm ở nhiều nhóm. Trang nói rõ không cộng các số với nhau.
- Phần giờ của "Sắp đến hạn" chỉ xét khi `due.meter` có giá trị, gồm cả mốc tính từ lần xác nhận giờ. Chu kỳ đầy đủ là `hours` của lịch, không phải số giờ còn lại lúc xác nhận. So bằng phần trăm giờ nguyên để đúng biên số thập phân.
- Xe đã chuyển hoặc thanh lý không vào nhóm bảo dưỡng nào, kể cả khi `usable_cycle.sql` chưa cài.
- Ngưỡng 30 ngày và 10% là **giả định thử**, hiện ngay cạnh số, chờ chủ dự án chỉnh khi dùng thật. Không đổi cách tính DUE.
- Mỗi số mở ra đúng danh sách tạo nên nó và số dòng phải bằng số đó. Mỗi dòng có mã xe, nội dung, và người xử lý hoặc hạn khi có, không hiện mã nội bộ. Dòng lịch đã gắn phiếu đang mở thì nói rõ.
- Đi từ một dòng thì trang đích chọn sẵn đúng mục và đưa vào tầm nhìn sau khi tải xong. Mục không còn thì nói rõ, không chọn mục khác thay thế. Mở trang từ thực đơn thì không giữ lựa chọn của lần trước.
- Mọi số và danh sách của một lần tải lấy từ cùng một ảnh chụp dữ liệu và cùng một mốc giờ máy chủ, hiện mốc giờ đó theo giờ Việt Nam. Cách lấy ảnh chụp không được làm yếu việc kiểm lại phiên sau khi đợi khóa.
- Có nút tải lại. Tự tải lại khi mở lại mục Tổng quan và khi cửa sổ được xem trở lại. Số 0 hiện là 0. Lần tải đầu lỗi thì hiện lỗi, không có số. Lần tải sau lỗi thì báo chưa cập nhật được và giữ số cũ kèm mốc giờ cũ. Trả lời đến muộn không đè kết quả mới hơn.
- Quy tắc hạn và chu kỳ dùng lại hàm hiện có, không viết lại lần hai. Không vẽ biểu đồ, không suy ra hiệu suất người làm.

Chưa thuộc đợt này: chọn địa điểm nhận xe, nhắc mã xe cũ khi xe quay lại, mã trong tệp Excel.

## Giao tiếp

GET /v2/overview cho MANAGER, không nhận tham số, trả mốc giờ, ngưỡng và từng nhóm kèm dòng chi tiết đủ để hiện và đi tới. 401 thiếu phiên, 403 sai vai. Hệ thống thiếu bảng của kế hoạch, lịch hoặc chuyển xe thì các nhóm của phần đó vắng trong trả lời và không hiện, không báo 0. Trường thêm vào `/v2/grants`, `/v2/life` và các đường khác theo V02. Người lập thiết kế trường chi tiết, ghi vào biên bản kết quả.

## Bằng chứng

| Ca | Kết quả phải thấy trên dữ liệu tự tạo |
|---|---|
| V01 | Hai người trùng tên, người thiếu tên, người khóa, người ngừng, người đã có tài khoản, người chưa có tài khoản, người nơi khác, xe đã chuyển và xe thanh lý. Từng danh sách đúng tập, tài khoản khóa vẫn mở khóa được. Chọn rồi người đó bị khóa ở phiên khác: báo rõ, không ghi, lựa chọn bị bỏ. Danh sách rỗng. |
| V02 | Cùng một người hiện cùng tên và mã ở mọi trang của quản lý. So trả lời trước và sau: trường cũ không đổi, tập người có tên không vượt tập mã trong cùng trả lời. Vận hành không đổi, kỹ thuật chỉ thêm tên theo V02. |
| V03 | Trên bản cài đủ danh mục và vòng đời xe: trước đầu 1 ms, đúng đầu, trước cuối 1 ms, đúng cuối, thu hồi, xe chuyển đi. Báo hỏng được trong khoảng, 404 ngoài khoảng, người phụ trách chính thức không đổi. Chrome đặt múi giờ khác Việt Nam vẫn gửi và hiện đúng thời điểm. Mất phản hồi sau ghi không tạo quyền thứ hai. |
| V04 | Biên hạn trước, đúng và sau 1 ms. Phiếu cũ không hạn không bị gọi quá hạn, phiếu cần đối soát chỉ ở nhóm đối soát. Gia hạn, đóng, chuyển xe, thanh lý làm số đổi đúng. Biên hôm nay, 30 và 31 ngày, qua nửa đêm Việt Nam. Biên 10% giờ, có số thập phân và mốc từ lần xác nhận. Lịch thỏa cả ngày và giờ đếm một lần. Hai chiều yêu cầu chuyển. Đối chiếu từng số với truy vấn PostgreSQL viết riêng trong bài thử và số tính tay của mẫu. Nơi khác không ảnh hưởng. Ghi chen vào khi đang tải vẫn cho một ảnh chụp nhất quán, phiên bị thu hồi khi đang tải nhận 401. Thiếu bảng thì nhóm vắng. |
| Chung | Chrome 390 px và máy tính, bàn phím, nhãn ô. Đi từ mỗi loại số tới đúng dòng, và ca mục đích không còn. Toàn bộ bài thử cũ đạt. Chỉ được sửa bài cũ của ứng dụng gộp ở cách chọn thay cho gõ, nhãn lựa chọn, thực đơn và trang mở đầu của quản lý, ghi rõ từng chỗ, không bỏ điều đang kiểm. Không sửa tệp đã ghim mã băm. |
