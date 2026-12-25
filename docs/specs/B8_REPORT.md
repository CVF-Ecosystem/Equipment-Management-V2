# B8 · Báo cáo cơ bản và xuất Excel

24/12/2026 · Phần 4, phần cuối của bốn phần hoàn tất MVP theo chỉ đạo chủ dự án. Dùng số liệu đã có của [luồng sửa chữa](B6_FLOW.md), [lịch sử](B6_HISTORY.md), [lịch bảo dưỡng](B6_CYCLE.md) và [giờ máy](B7_APP.md). Mẫu tự tạo, 127.0.0.1, không cài gói, không thêm bảng.

## Phạm vi

- Ba báo cáo cho quản lý trong một mục Báo cáo, và một tệp Excel chứa đúng các báo cáo đó. Làm trong một chặng.
- Chưa có: đối chiếu với báo cáo của V1, KPI, hư hỏng lặp (chưa có phân loại hư hỏng trong dữ liệu), báo cáo theo ca hoặc nhóm, biểu đồ, gửi tự động, nhập tệp. Vì vậy B8-C1 vẫn mở sau phần này, không ghi là đạt, không gọi là tương đương V1. Tệp xuất không phải gói chuyển đổi H3.
- Điều có dấu (GĐ) là giả định thử, chủ dự án chỉnh được khi dùng thật.

## Quy tắc

### X01 · Khoảng ngày và bộ lọc

- Chỉ quản lý, chỉ nơi mình. Vai khác nhận 403. Chọn từ ngày đến ngày, gồm cả hai đầu, theo ngày Việt Nam: từ 00:00 ngày đầu đến trước 00:00 ngày sau ngày cuối. Mặc định từ đầu đến cuối tháng này, như trang Giờ máy. Ngày đầu không sau ngày cuối và không sau hôm nay. Tối đa 366 ngày (GĐ).
- Lọc thêm một xe hoặc mọi xe. Danh sách chọn gồm cả xe đã chuyển đi và thanh lý của nơi này, có ghi rõ. Xe nơi khác nhận 404.
- Mọi con số của một lần xem lấy từ một câu truy vấn duy nhất và một mốc giờ máy chủ. Trang và tệp hiện mốc giờ đó, nơi, khoảng ngày và xe đã lọc. Khoảng chưa kết thúc thì ghi "số tới lúc xem".
- Không giữ khóa tài khoản khi đang tính. Giao dịch đầu kiểm quyền, đọc hết rồi đóng. Tính xong thì đăng nhập và vai được kiểm lại từ đầu trong giao dịch thứ hai trước khi trả. Phiên đã thu hồi trong lúc tính nhận 401.
- Đổi bộ lọc thì số cũ không đứng cạnh bộ lọc mới: chỉ hiện kết quả của đúng bộ lọc đã xem. Trả lời muộn không đè. Tải lỗi thì nói lỗi, không hiện 0. Phần nào chưa cài bảng thì vắng, như V04.

### X02 · Sửa chữa

- Phiếu thuộc báo cáo khi mở trước lúc hết khoảng và chưa đóng, hoặc đóng từ lúc bắt đầu khoảng trở đi. Theo từng xe và cộng các xe, bốn số:

| Số | Định nghĩa |
|---|---|
| Còn mở từ trước | Mở trước khoảng, chưa đóng khi khoảng bắt đầu |
| Mở trong khoảng | Giờ mở trong khoảng |
| Đóng trong khoảng | Giờ đóng trong khoảng |
| Còn mở lúc hết khoảng | Mở trước lúc hết khoảng, chưa đóng tới lúc đó, dù nay có thể đã đóng |

- Luôn đúng: còn mở từ trước cộng mở trừ đóng bằng còn mở lúc hết khoảng.
- Thời gian có phiếu mở, sửa 25/12/2026 theo luật H1-V1-20261225-01 0.1.0-draft.1. Ba số cho từng xe: "Giờ của phiếu đã đóng" theo F12, "Giờ thêm của phiếu đang mở, tạm tính", "Tổng giờ có phiếu mở". Gộp khoảng trùng, cắt tại hai đầu khoảng, cộng mili giây trước khi làm tròn. Phiếu đang mở tính tới mốc sớm hơn giữa lúc xem và hết khoảng, phiếu mở từ lúc xem trở đi không tính. Phiếu đã đóng tính theo giờ đóng đã ghi, kể cả khi giờ đó sau lúc xem do đồng hồ máy chủ bị lùi hoặc phiếu vừa đóng khi đang đọc. Tổng gộp mọi phiếu, phần tạm tính là tổng trừ phần đã đóng, nên phần trùng chỉ nằm ở cột đã đóng. Hiện theo giờ, hai số lẻ, làm tròn từng số. Không gọi là thời gian ngừng vận hành. Cột bên cạnh ghi số phiếu chưa đóng lúc xem. Không cộng thời gian giữa các xe. Trang lịch sử vẫn chỉ tính phiếu đã đóng và ghi rõ như vậy, dùng chung hàm phần đã đóng.
- Danh sách phiếu tạo nên các số: xe, mô tả, giờ mở, giờ đóng, người xử lý `Tên (mã)`, trạng thái, việc đã làm. Người xử lý và trạng thái là của lúc xem. Các số đếm từ chính danh sách này. Trang hiện dần từng 200 phiếu và nói còn bao nhiêu, tệp có đủ.
- Phiếu có giờ đóng thiếu hoặc trước giờ mở luôn hiện với mọi khoảng, ghi cần đối soát, đếm riêng, không vào bốn số và ẩn thời gian của xe đó.
- Chỉ hiện xe có phiếu, gồm xe đã chuyển đi hoặc thanh lý. Nói số xe đang hoạt động không có phiếu. Lọc một xe thì luôn có dòng của xe đó.

### X03 · Giờ máy

- Mỗi lần xe ở nơi này là một dòng, không cộng các lần với nhau: tổng giờ, số kỳ, số kỳ đã chốt, mốc đầu và mốc cuối kèm ngày giờ và chỉ số. Số kỳ gồm cả kỳ chưa có giờ, không gồm mốc đầu của sổ.
- Kỳ thuộc khoảng theo ngày cuối kỳ, như trang Kỳ giờ máy. Vì vậy kỳ đầu có thể bắt đầu trước ngày đầu của khoảng, trang nói rõ. Mốc đầu là điểm bắt đầu của kỳ đầu tiên được tính, mốc cuối là điểm kết thúc của kỳ cuối có mốc.
- Tổng, số kỳ, lý do và giờ đã xác nhận phải bằng trang Kỳ giờ máy với cùng sổ và khoảng ngày. Tách phần tính của trang đó thành một hàm, cả hai cùng gọi, không viết lần hai.
- Chưa đủ căn cứ thì ghi "Chưa hiện tổng giờ" kèm đúng lý do của trang Kỳ giờ máy, không hiện 0. Giờ đã xác nhận khi thay đồng hồ ở cột riêng, không cộng.
- Hiện sổ có ít nhất một kỳ, mốc đầu hoặc lần xác nhận đồng hồ trong khoảng. Xe đang hoạt động không có sổ nào như vậy thì một dòng "Chưa có số liệu", khác với 0 giờ. Xe đã rời đi mà không có gì trong khoảng thì không hiện, trừ khi lọc đúng xe đó.
- Không có tổng giờ của mọi xe. Trang nói bao nhiêu dòng có tổng và bao nhiêu dòng chưa.

### X04 · Bảo dưỡng

- Tình trạng tại lúc xem của mọi lịch thuộc xe đang hoạt động: đến hạn, sắp đến hạn, chờ xác nhận giờ, còn lại là lịch không thuộc nhóm nào. Một lịch có thể vừa chờ xác nhận vừa đến hạn, nên không cộng các nhóm. Dùng chung hàm với Tổng quan, số phải khớp Tổng quan cùng mốc giờ, ngưỡng hiện cạnh số. Lọc một xe thì chỉ gồm lịch của xe đó. Nói rõ phần này không theo khoảng ngày.
- Việc bảo dưỡng hoàn tất trong khoảng là mỗi lần đóng phiếu đã gắn lịch (`COMPLETE`), theo ngày hoàn tất lưu trong chính dòng lịch sử đó: xe, hệ thống, loại, việc, ngày, nội dung đã làm, người ghi. Ngày hoàn tất gốc nhập khi lập lịch hoặc mang theo khi chuyển xe không tính. Không có cột chỉ số vì lúc đóng phiếu hệ thống không ghi chỉ số.

### X05 · Tệp Excel

- Trình duyệt tạo tệp .xlsx từ chính trả lời đang hiện trên trang, không gọi lại máy chủ. Chưa có kết quả thì chưa có nút. Không cài gói mới, dùng lại phép kiểm CRC và phần nén có sẵn của Chrome.
- Các bảng: Thông tin (nơi, khoảng ngày, xe, mốc giờ, người xuất, giả định và chú thích), Sửa chữa theo xe, Phiếu, Giờ máy, Lịch bảo dưỡng, Bảo dưỡng đã làm. Dòng tiêu đề cố định, cột đủ rộng, tiếng Việt có dấu. Bảng không có dòng nào thì ghi một dòng nói rõ.
- Số là ô số giữ đủ giá trị, trang và ô cùng cách làm tròn khi hiện. Ngày giờ là ô ngày giờ theo giờ Việt Nam, bỏ phần dưới giây để 23:59:59.999 không thành ngày hôm sau. Ngày trước 01/03/1900 ghi bằng chữ. Chỗ thiếu là chữ giải thích, không phải 0 hay ô trống.
- Mọi chữ, gồm mã xe, là ô chữ định dạng Văn bản, không bao giờ là công thức, kể cả khi bắt đầu bằng `=`, `+`, `-`, `@`, và vẫn là chữ khi sửa ô. Không có macro hay liên kết ngoài. Ký tự XML không nhận được thay bằng `�`, chữ dạng `_x0041_` không bị Excel đổi thành chữ khác.
- Tên tệp có nơi, khoảng ngày và mã xe khi lọc, chỉ dùng chữ không dấu, số và gạch. Mở được bằng Excel có sẵn trên máy phát triển và đọc lại được bằng openpyxl.
- Tệp có tên người và nội dung phiếu nên trang nhắc giữ tệp cẩn thận. Không lưu bản sao ở máy chủ.

### X06 · Tải và dữ liệu lớn

- Máy chủ đọc trạng thái nén của mọi sổ trong cùng câu truy vấn, tính lần lượt từng sổ và nhường máy sau mỗi sổ. Không thêm tiến trình, bảng tổng hợp hay bộ nhớ đệm. Trang bị đóng giữa chừng thì dừng tính.
- Mức đo: 200 xe, 1 năm, hai lượt Checklist mỗi ngày mỗi xe, 5.000 phiếu. Từ lúc gửi tới lúc có đủ trả lời không quá 10 giây khi chạy một mình trên máy phát triển, cho khoảng 1 năm và mọi kỳ đã chốt. Trong lúc đó máy chủ không bị giữ quá 0,5 giây liền, và người khác ghi được một lượt Checklist trong 1 giây.
- Vượt giới hạn thì nói rõ, không trả kết quả thiếu. Quá 10.000 phiếu (GĐ) thì mời thu hẹp khoảng ngày hoặc chọn một xe. Quá 30 giây tính (GĐ), hoặc cơ sở dữ liệu hết giờ đọc, thì mời chọn một xe, vì thời gian tính giờ máy theo tuổi của sổ, thu hẹp khoảng ngày gần như không nhanh hơn.

## Giao tiếp

GET /v2/report cho MANAGER, tham số `from`, `through`, `equipment`, đều không bắt buộc. 400 tham số sai, 401 thiếu phiên, 403 sai vai, 404 xe ngoài nơi, 422 vượt giới hạn kèm mã phân biệt phiếu và thời gian. Trường chi tiết do người thực hiện thiết kế, ghi vào biên bản kết quả. Trả lời của `/v2/checklist`, `/v2/overview` và `/v2/workshop` không đổi.

## Bằng chứng

| Ca | Kết quả phải thấy |
|---|---|
| X01 | Bốn vai, hai nơi, xe nơi khác. Biên 00:00:00.000 và 23:59:59.999 giờ Việt Nam ở cả hai đầu, 366 và 367 ngày, ngày đầu là ngày mai, máy ở múi giờ khác. Phiên bị thu hồi trong lúc tính nhận 401 và việc thu hồi không phải đợi báo cáo. Trả lời muộn. Ghi chen vào khi đang lập vẫn một ảnh chụp. |
| X02 | T04: từ 20 giờ 31/12 đến 03 giờ 01/01, riêng ngày 01/01 là 180 phút, hiện 3,00 giờ. Hai phiếu chồng nhau tính một lần. Phiếu mở trước và đóng sau khoảng, đóng đúng lúc khoảng bắt đầu, còn mở lúc hết khoảng nhưng nay đã đóng, chưa đóng, giờ đóng trước giờ mở. Phiếu đang mở chồng phiếu đã đóng, khoảng đã kết thúc và chưa kết thúc: ví dụ chung với V1 ra 10, 112 và 122 giờ. Xe đã chuyển, quay lại, thanh lý. Bốn số cân nhau, khớp truy vấn viết riêng và số tính tay. |
| X03 | K01, K06b, thay đồng hồ, xe quay lại, xe chưa có lượt, chỉ có mốc đầu, khoảng nằm giữa hai mốc của lần thay đồng hồ: số và lý do bằng trang Kỳ giờ máy. |
| X04 | Khớp Tổng quan cùng mốc giờ, lịch thuộc hai nhóm. Hoàn tất ở hai đầu khoảng. Lập lịch và chuyển xe không thành việc đã làm. Lịch đổi sau hoàn tất không đổi lịch sử. |
| X05 | Đọc lại bằng openpyxl: từng ô bằng số trên trang, đúng kiểu ô, mã `001`, chữ `=1+1` và `_x0041_` (openpyxl trả dạng đã mã hóa `_x005F_x0041_`), ký tự điều khiển, 23:59:59.999 ngày cuối năm. Khoảng không có dữ liệu. Tải tệp thật bằng Chrome. Mở bằng Excel có sẵn: không báo sửa tệp, `=1+1` không phải công thức. |
| X06 | Đo theo mức đã chốt, có người ghi cùng lúc. Mỗi giới hạn có ca vượt, báo đúng lời và không có số. |
| Chung | Chrome 390 và 1200 px, bàn phím. Toàn bộ bài cũ đạt, chỉ sửa bài cũ ở danh sách thực đơn, ghi rõ từng chỗ. |

Bài thử chia thành tệp độc lập, mỗi tệp dưới khoảng 2 phút và chạy song song được: máy chủ X01, X02, X04, giờ máy X03, tệp Excel không cần Docker, màn hình Chrome, và đo X06. Bài đo ở tệp riêng để chạy một mình. Khi chạy chung với bài khác nó chỉ báo số đo và chặn ở mức gấp ba. Được dời hàm dựng sổ nhiều năm trong bài cũ sang tệp dùng chung, không đổi điều đang kiểm.
