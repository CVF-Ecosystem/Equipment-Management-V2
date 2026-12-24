# B7 · Checklist giờ máy trong ứng dụng

24/12/2026 · Phần 3 trong bốn phần hoàn tất MVP theo chỉ đạo chủ dự án. Đưa [thiết kế](B7_CHECKLIST_DESIGN.md), [dữ liệu](B7_CHECKLIST_DATA.md), [quyền](B7_CHECKLIST_API.md), [màn hình](B7_CHECKLIST_SCREENS.md) và phép tính đã rà trong platform/b7 vào ứng dụng gộp. Mẫu tự tạo, 127.0.0.1, không cài gói. Điều kiện tạm gác J12/K08 ngày 23/12 là luồng báo hỏng dùng được, nay đã đạt tại máy.

## Phạm vi

- Chỉ nguồn nội bộ. Nhập tệp, nguồn ngoài, đổi nguồn (Q2, K03, K04, N1, vị trí nhập của K05) và nhắn tin không có trong ứng dụng. Quyết định của chủ dự án về chọn nguồn vẫn còn hiệu lực, chỉ là chưa làm. Vì vậy B7-C1 vẫn mở sau phần này, không ghi là đạt.
- "Quyết định đã chốt" trong thiết kế và mục 3.7, 4 của tài liệu dữ liệu là bắt buộc. Điều có dấu (GĐ) là giả định thử, chủ dự án chỉnh được khi dùng thật.

## Quy tắc

### W01 · Ghi Checklist

- Vận hành có mục Checklist theo V1–V5: chọn xe đang được giao, chính hoặc tạm, xem đúng mẫu hiện hành, nhập giờ và câu trả lời, xem lại, gửi, nhận biên nhận. Được gửi lượt không có chỉ số. Quản lý không ghi thay.
- Người gửi phải được giao xe ở cả lúc phát sinh lẫn lúc nhận, bằng giao chính hoặc giao tạm, hai lúc có thể khác loại. Khoảng giao gồm đầu, không gồm cuối. Giao chính đã hủy hoặc quyền tạm đã thu hồi vẫn tính cho lúc phát sinh trước mốc hủy.
- Giờ mặc định là lúc này theo đồng hồ máy chủ, tròn giây, giờ Việt Nam. Sửa lùi được. Đúng giờ máy chủ thì nhận, sau 1 ms thì từ chối.
- Nhập nhầm thì gửi lượt mới đúng giờ cũ. Hai số khác nhau cùng giờ thành xung đột cho quản lý chọn, theo quy tắc đã chốt. Trang nói rõ cách này. Không sửa lượt đã gửi.
- Cùng khóa cùng nội dung trả biên nhận cũ, không hết hạn sau 24 giờ. Khác nội dung nhận 409. Kiểm quyền trước khi trả. Checklist cần có mạng, trang nói rõ, không dùng hàng đợi báo hỏng.
- Danh sách xe tải lại mỗi lần mở mục, như V03. Còn lượt chưa rõ kết quả thì giữ thực đơn cho tới khi gửi lại. Qua lại giữa Checklist và Báo hỏng không mất nháp đã lưu hoặc nội dung báo hỏng đang gõ.
- Biên nhận tách "đã nhận" khỏi "đã tính": đã tính, chờ đối soát, hoặc chưa dùng để tính. Người ghi xem lại lượt của mình trên xe còn được giao.

### W02 · Mẫu câu hỏi

- Mỗi nơi một mẫu cho mọi xe (GĐ). Quản lý xem mẫu và các bản trước, công bố bản mới có lý do, đặt câu, thứ tự, bắt buộc. Có hiệu lực ngay khi công bố (GĐ). Bản đã công bố không đổi, lượt cũ giữ bản cũ. Công bố trong lúc người khác đang nhập thì lượt gửi bằng bản cũ nhận 409, giữ nội dung và yêu cầu xem lại mẫu.
- Trả lời là chữ như thiết kế. Tối đa 50 câu, câu hỏi 200 ký tự, trả lời 500 ký tự (GĐ).
- Máy cài mới có sẵn mẫu ví dụ. Máy đã có dữ liệu chưa có mẫu: vận hành thấy "Chưa có mẫu, hãy báo quản lý", quản lý thấy ô soạn điền sẵn mẫu ví dụ, chỉ dùng sau khi bấm công bố.

### W03 · Lưu bền và tính giờ

- Một sổ cho mỗi xe trong mỗi lần ở một nơi. Lượt, câu trả lời, chỉ số, dấu và mọi quyết định chỉ thêm, đánh số tăng dần trong sổ, là dữ liệu gốc. Mã chỉ số theo số thứ tự có số 0 đầu để cùng giờ cùng số thì lượt nhận trước giữ mốc.
- Cùng giao dịch lưu trạng thái đã tính của sổ, gồm kỳ, vấn đề, đề nghị và lịch sử, kèm số thứ tự cuối. Mỗi lần ghi nạp trạng thái, áp dụng đúng một việc bằng platform/b7, lưu lại. Số thứ tự không khớp thì dừng, không ghi. Không tính lại toàn sổ khi chạy. Bài thử chạy lại sổ gốc phải cho đúng trạng thái đã lưu.
- Ứng dụng dùng trực tiếp platform/b7, không chép quy tắc. Kiểu đầu vào, đầu ra của phần ghép được kiểm khi chạy bài thử.
- Khóa theo thứ tự: người dùng, xe, phân công, sổ, rồi lịch bảo dưỡng. Không khóa phiếu. Sau khi khóa mới lấy giờ máy chủ, kiểm lại phiên, quyền, phiên bản. Hỏng giữa chừng thì không còn gì.
- Tệp lược đồ mới ở cuối danh sách. Bản đang dùng nâng lên không mất gì. Sao lưu, khôi phục U01–U02 gồm cả phần này. Chưa cài tệp mới thì đường cũ chạy như trước, đường mới trả 404.
- Xe có 5 năm ghi, mỗi ngày hai lượt, cả khi mọi kỳ đã chốt, vẫn mở và ghi trong 1 giây trên máy phát triển.

### W04 · Quản lý đối soát

- Mục Giờ máy có danh sách xe và bốn phần: Lượt đã ghi, Cần đối soát, Kỳ giờ máy, Mẫu câu hỏi. Theo Q1, Q3–Q6. Lượt đã ghi hiện câu trả lời đúng bản mẫu và câu bắt buộc bỏ trống. Người hiện `Tên (mã)` theo V02. Vận hành không nhận tên người khác.
- Chọn một lượt hoặc loại tất cả, xác nhận đồng hồ, duyệt hoặc bác chênh lệch đều cần lý do. Chốt kỳ xác nhận lại xe, ngày, số giờ, không bắt lý do. Không chọn sẵn. Màn hình cũ nhận 409 và tải lại.
- Kỳ xem theo khoảng ngày, mặc định tháng này. Tổng chưa đủ căn cứ thì ẩn và nói lý do, không hiện 0. Giờ đã xác nhận khi thay đồng hồ hiện riêng, không cộng vào tổng.
- Xe cần đối soát khi còn ít nhất một việc quản lý làm được: nhóm trùng giờ chưa quyết, dấu thay hoặc giảm chỉ số chưa xác nhận, đề nghị đang chờ. Thiếu mốc đầu, câu trống và lượt lịch sử không tính. Tổng quan thêm số xe này theo V04: cùng ảnh chụp với các số khác, chỉ xe ACTIVE, mở đúng xe, chưa cài bảng thì vắng.

### W05 · Thay đồng hồ, J12 và K08

- **Ai báo.** Vận hành đánh dấu "Đồng hồ vừa được thay" trên lượt đang ghi, chỉ khi có chỉ số. Quản lý nơi đó đánh dấu được một lượt đã có, kèm lý do. Dấu gắn với đúng một chỉ số, không suy từ chênh lệch.
- **Tác dụng.** Dấu chặn từ mốc ngày của lượt đó, hoặc mốc ngày kế tiếp nếu lượt không phải mốc ngày, kể cả lượt trước 06 giờ. Lượt sau cao hơn không gỡ. Trước khi có mốc kế tiếp, trang ghi "Chờ mốc ngày kế tiếp để xác nhận".
- **Xác nhận.** Chỉ quản lý, đúng vấn đề và phiên bản, có lý do. Chỉ số mới là mốc ngày mới nhất, trang hiện sẵn để đối chiếu, không nhận số khác. Quản lý nhập giờ đã chạy từ mốc tốt cuối đến mốc này. Xác nhận đúng một lần, sau khi đã xử lý hết nhóm trùng giờ.
- **Đánh dấu nhầm.** Quản lý bác dấu có lý do khi chưa xác nhận. Kỳ tính lại như chưa có dấu, lịch sử giữ cả hai. Chỉ số giảm thì vẫn chờ vì giảm. Đánh dấu hoặc bác dấu trong nhóm trùng giờ đã quyết sẽ mở lại nhóm đó để quyết lại.
- **Đến muộn, gửi lặp.** Lượt trước mốc đã xác nhận, có dấu hay không, chỉ vào lịch sử chờ đối soát. Không đánh dấu hoặc bác dấu tại hoặc trước mốc đã xác nhận, trừ lượt mới đến đúng giờ mốc.
- **Kỳ đã chốt** giữ số. Dấu trong kỳ đó tạo đề nghị chưa duyệt được, tổng có kỳ đó bị ẩn. Quản lý bác dấu, hoặc bác đề nghị để giữ số. Bác đề nghị vẫn ẩn tổng, như K06b.
- **Lịch bảo dưỡng.** Mỗi lần xác nhận, do dấu hay do giảm chỉ số, mọi lịch có chu kỳ giờ của xe chuyển sang chờ xác nhận giờ trong cùng giao dịch, gồm cả lịch đại tu có chu kỳ giờ, vì chỉ số cũ không còn so được. Lịch chỉ tính tháng và lịch đang chờ sẵn không đổi. Giữ ngày hoàn tất, chu kỳ, chỉ số đã lưu, phiếu gắn và hạn tháng. Lịch đang đến hạn theo giờ chuyển sang "Chờ xác nhận giờ", đến hạn theo tháng vẫn báo. Lịch sử ghi người, giờ, lý do và nguyên nhân từ Checklist. Không tự điền giờ đã chạy.
- Trang Lịch bảo dưỡng hiện mốc Checklist mới nhất kèm ngày khi xe không cần đối soát, có nút đưa vào ô nhập. Lịch giữ hai số lẻ nên số đưa vào được cắt xuống hai số lẻ, 125,129 thành 125,12 (GĐ). Không tự ghi vào lịch. Trường cũ của `/v2/cycle` không đổi, phần thêm nằm ở trường mới, trang lịch riêng cũ vẫn chạy.

### W06 · Xe chuyển nơi, đổi người

- Xe chuyển đi hoặc thanh lý thì sổ chỉ còn đọc: không ghi, chốt hay quyết định, như J13. Quản lý nơi cũ vẫn xem. Nơi mới và lần quay lại bắt đầu sổ mới với mốc đầu riêng, không nối giờ qua lần vắng mặt. Lượt phát sinh trước lần đến hiện tại bị từ chối (GĐ).
- Người hết quyền trên xe không ghi, không gửi lại, không nhận lại biên nhận và không xem lại lượt của xe đó, theo bảng quyền B7.

## Bằng chứng

Chạy trên PostgreSQL và Chrome với dữ liệu tự tạo. Kỳ dưới đây ghi theo ngày cuối, mốc lúc 06:00 giờ Việt Nam nếu không nói khác.

| Ca | Kết quả phải thấy |
|---|---|
| W01 | K07, K09. 80 ô quyền: 88 ô trừ 8 ô source, đường dẫn có thể khác tài liệu cũ. Giao tạm 08:00–10:00: 07:59:59.999 và 10:00 bị từ chối, 08:00 và 09:59:59.999 được nhận. Thu hồi lúc 09:00 thì 09:00 bị từ chối. Có quyền lúc nhận nhưng không lúc phát sinh thì từ chối, và ngược lại. Hai lần gửi đồng thời cùng khóa chỉ một lượt. 125.000 rồi 126.000 cùng khóa nhận 409. Mất phản hồi, gửi lại sau 24 giờ vẫn biên nhận cũ. Ô trống khác "0". |
| W02 | Hai quản lý công bố từ bản 1: một bản 2, một 409. Gửi bằng mẫu cũ phải xem lại, nội dung đã nhập còn. Lượt cũ hiện đúng câu cũ. |
| W03 | N3, N4 phần nội bộ qua dịch vụ thật: 05:59:59.999 không làm mốc, 06:00:00.000 làm mốc, 25.000 không báo, 25.001 báo. Dừng tiến trình trước khi giao dịch xong rồi mở lại: không còn gì, gửi lại chỉ một lượt. Chạy lại sổ gốc bằng đúng trạng thái đã lưu. Hai lượt khác khóa cùng lúc trên xe chưa có sổ đều được nhận. Nâng từ bản trước, sao lưu rồi khôi phục. Đo 5 năm, hai cảnh: kỳ mở và kỳ chốt hết. |
| W04 | K01 11 hoặc 13 giờ, K02, K06 giữ 25 rồi 10 và 15, K06b từng bước 25, chờ, chờ, 25, nhánh bác giữ 10 và 17 tổng ẩn. Hai quản lý quyết định cùng lúc chỉ một thành công. Số xe cần đối soát tăng rồi về 0 sau khi xử lý. |
| W05 a | N5. 100, 101 có dấu: chờ. Xác nhận đã chạy 8, chỉ số 101. Hôm sau 103: kỳ mới 2.000. Xác nhận lại bằng khóa khác nhận 409. Lượt có dấu lúc 12:00 ngày 1 đến sau đó: vào lịch sử, số không đổi. |
| W05 b | 100, 101, 103 đang là 1.000 và 2.000. Quản lý đánh dấu lượt 101: cả hai chờ. Bác dấu: lại 1.000 và 2.000, tổng 3.000. |
| W05 c | Như b nhưng kỳ ngày 2 đã chốt: vẫn 1.000, ngày 3 chờ, đề nghị không duyệt được, tổng ẩn. Bác dấu: tổng 3.000. Nhánh xác nhận 5 giờ tại 103 rồi thêm 104.500: ngày 4 là 1.500. |
| W05 d | 100 lúc 06:00, 3 có dấu lúc 14:00: xe cần đối soát, chưa xác nhận được. Hôm sau 5: chờ, xác nhận với 3 bị từ chối, với 5 được. Dấu lúc 05:00 trên lượt 100.500, sau đó 06:00 là 101: vẫn chờ. |
| W05 đ | Cùng giờ 101 và 101 có dấu: chờ. Cùng giờ 101 và 4 có dấu: phải chọn lượt trước, chọn 101 vẫn chờ. Bác dấu: nhóm mở lại. |
| W05 lịch | Chu kỳ 250 giờ, hoàn tất ở 100, đang 200. Sau xác nhận Checklist: chờ xác nhận giờ, ngày hoàn tất không đổi. Quản lý xác nhận 101 và đã chạy 150: hạn mới 201. Lịch đang quá mốc 350 chuyển từ đến hạn sang chờ. Đại tu có giờ cũng chờ, đại tu chỉ có tháng không đổi, lịch đến hạn tháng vẫn báo. Lỗi khi đổi lịch thì chưa xác nhận đồng hồ. Đóng phiếu đã gắn cùng lúc với xác nhận: cả hai xong, không khóa chéo. |
| W06 | A → B → A: nơi B và lần quay lại đều thiếu mốc đầu, không tính giờ qua lần vắng. Sổ cũ đọc được, ghi bị từ chối. Thanh lý. Đổi người giữa lúc nhập, chuyển xe cùng lúc với gửi: chỉ một thứ tự hợp lệ. |
| Chung | Một chuỗi trọn bằng Chrome trong ứng dụng gộp: ghi hai ngày, kỳ đúng số, thay đồng hồ, xác nhận, chốt kỳ sau, thấy lịch bảo dưỡng chờ. 390 px, máy tính, bàn phím. 95 ca B7 không sửa và toàn bộ bài cũ đạt. Bài cũ chỉ được sửa ở danh sách tệp lược đồ mới, bảng, thực đơn và nhóm tổng quan được kiểm đúng tập, ghi rõ từng chỗ. |
