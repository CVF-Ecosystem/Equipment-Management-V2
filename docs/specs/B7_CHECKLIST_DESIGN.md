# B7-C1 · Checklist và giờ máy

13/12/2026 · Dự thảo thiết kế 0.1 · Nhóm tích hợp · [Lộ trình](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Phạm vi B6](../reviews/B6/LOCAL_COVERAGE.md) · [Đối chiếu mẫu](B7_CHECKLIST_INPUTS.md)

Đây là hành vi cần xây dựng và kiểm thử. Chưa có bảng Checklist vận hành, giao diện, dịch vụ nhập hoặc kết nối Google. B6 vẫn mở. Chưa giao xây dựng B7. Các chi tiết kỹ thuật và cách xử lý ngoài quyết định dưới đây là đề xuất cho thử nghiệm cục bộ.

## Quyết định đã chốt

- Người vận hành ghi Checklist nội bộ cho xe được giao. Quản lý tại đơn vị quản lý mẫu và đối soát, không ghi thay. Kiểm tra lại quyền ở máy chủ khi nhận và khi xem. Tài khoản quản trị và kỹ thuật viên không tự có quyền ghi.
- Quản lý tại đơn vị chọn nguồn theo xe, thời điểm hiệu lực và lý do. Giữ lịch sử. Mỗi xe chỉ có một nguồn ghi tại một thời điểm.
- Giữ cả hai lượt hợp lệ có cùng thời điểm nhưng khác chỉ số. Báo quản lý, chưa tính giờ từ mốc đó. Quản lý chọn một lượt đúng hoặc loại cả hai khỏi phép tính. Phải có lý do và giữ nguyên bản gốc.
- Lượt đến muộn làm thay đổi giờ đã tính thì tự tính lại kỳ chưa chốt, lưu lịch sử. Kỳ đã chốt chỉ báo chênh lệch để quản lý duyệt.
- Khi thay đồng hồ, quản lý nơi phụ trách xác nhận số giờ đã chạy trong kỳ và chỉ số mới kèm lý do. Giữ cảnh báo theo tháng của [lịch bảo dưỡng](B6_CYCLE.md).

## Luồng dự kiến

1. Quản lý chọn xe và nguồn, công bố phiên bản mẫu có nhóm câu hỏi và cờ bắt buộc. Đổi câu hỏi tạo phiên bản mới. Mẫu đã có lượt ghi giữ nguyên để tra lịch sử.
2. Người vận hành mở xe được giao, kiểm tra thời điểm, nhập chỉ số và câu trả lời. Trước khi gửi, hiển thị câu bắt buộc còn trống và lý do cần rà. Máy chủ xác định tài khoản, đơn vị, xe, nguồn và mẫu tại thời điểm phát sinh. Nếu vừa đổi người thì chặn ghi nội bộ và yêu cầu tải lại.
3. Khi lưu thành công, hiện mã lượt và trạng thái tính giờ. Tách “đã nhận” khỏi “đã tính”. Khi bất thường, chỉ rõ lý do và kỳ bị ảnh hưởng. Không tự đổi nguồn nếu mất kết nối.
4. Quản lý xem bản gốc cạnh nhau, nguồn, thời điểm ghi và nhận, chỉ số, kỳ trước và sau, kết quả cũ và dự kiến. Chọn cách xử lý và nhập lý do. Nếu dữ liệu đổi trong lúc xem, yêu cầu tải lại. Kỳ đã chốt cần thao tác duyệt chênh lệch riêng.
5. Lịch sử hiển thị ai quyết định, khi nào, lý do, các lượt liên quan và giá trị trước và sau. Xe đã chuyển không thuộc hiệu suất hiện tại nơi cũ. Truy vấn lịch sử vẫn kiểm quyền theo nơi lập, không tự cấp cho nơi nhận.

## Dữ liệu và ranh giới ghi

| Nhóm dữ liệu đề xuất | Ràng buộc cần kiểm tra |
|---|---|
| Xe, quyền, khoảng nguồn | Dùng định danh xe ổn định và [ánh xạ đơn vị](B2_SOURCE_MAPPING.md). Đối chiếu thời điểm ghi với lịch đơn vị và nguồn theo khoảng gồm đầu, không gồm cuối. Chặn khoảng chồng khi hai người cùng sửa. Lưu phiên bản, nguồn trước và sau, người ghi, thời điểm hiệu lực, thời điểm thao tác, lý do. Không có nguồn phù hợp thì giữ bản nhập chờ đối soát, không tính giờ. |
| Mẫu và câu hỏi | Khóa đơn vị, mã mẫu, phiên bản, mã câu. Khi gửi từ màn hình cũ mà mẫu đã đổi, không gán sang bản mới. Nhập lịch sử theo đúng bản có hiệu lực. Mẫu không biết hoặc câu hỏi lạ thì từ chối toàn lượt. |
| Lượt, chỉ số, câu trả lời | Giữ riêng mã lượt, mã chỉ số và liên kết khi nguồn cung cấp. Không ghép theo tên hoặc thời điểm trùng. Lưu thời điểm phát sinh và nhận theo UTC mili giây, giữ giá trị gốc và ba chữ số thập phân. Phân biệt câu thiếu, null, khoảng trắng và chuỗi “0”. Câu bắt buộc bỏ trống là bất thường. Không suy đoán số 0 khi thiếu chỉ số. |
| Nhập lặp | Trong phạm vi nguồn đã ánh xạ, kiểm riêng từng loại reading và submission theo cặp source, source_key của H2. Giữ chữ hoa thường và số 0 đầu. Trùng khóa cùng nội dung trả kết quả cũ, khác nội dung giữ bản đến trong đối soát, không ghi đè. Không tiết lộ bản cũ khi khác quyền. |
| Quyết định và kỳ | Lưu riêng dữ liệu gốc, danh sách ứng viên, lựa chọn hoặc loại bỏ, phiên bản phép tính, trạng thái chốt, chênh lệch và quyết định duyệt. Khóa theo xe và kiểm phiên bản trước khi ghi. Mọi thay đổi có dấu thời gian máy chủ. |

Đề xuất một giao dịch cho mỗi lượt gồm bản ghi, câu trả lời, chỉ số kèm theo, trạng thái bất thường, lịch sử và vị trí đọc nguồn. Hỏng giữa lượt thì hoàn tác toàn bộ, giữ vị trí đã hoàn tất trước đó. Không nhảy qua lỗi. Khi nhận lại cùng khóa sau mất phản hồi, kiểm quyền và trả đúng một kết quả. Không gắn hạn 24 giờ của nháp báo hỏng vào khóa nguồn Checklist.

## Phép tính và đối soát

Theo [B1](B1_B2_CONTRACT.md), đổi thời điểm sang Asia/Ho_Chi_Minh để chọn ngày. Lấy lượt hợp lệ đầu tiên từ 06:00:00.000 đến trước 00:00 ngày kế tiếp. Bỏ lượt trước 06 giờ khỏi tính mốc và giữ bản gốc. Không sửa thời điểm để ép về đầu hoặc cuối ngày.

- Xét các lượt theo thời điểm phát sinh đầy đủ, không theo thứ tự dòng. Hai mã khác nhau, cùng thời điểm, cùng số thì giữ cả hai và chỉ dùng một giá trị. Nếu khác số, lập một vấn đề cho cả nhóm. Khi nhóm là ứng viên đầu ngày, tạm dừng các kỳ cần mốc đó, không tự nhảy sang lượt sau hay nối xuyên qua mốc xung đột. Nếu đã có mốc sớm hơn không tranh chấp thì vẫn báo nhóm xung đột sau, không thay mốc sớm.
- Khi quản lý loại cả hai, chạy lại quy tắc chọn mốc với các lượt còn lại. Nếu không còn lượt hợp lệ thì để thiếu ngày. Đây là đề xuất áp dụng B1 sau quyết định loại. Nếu phát sinh thêm ứng viên khác số sau đối soát, mở lại vấn đề với đầy đủ lịch sử.
- Tính hiệu của hai mốc hợp lệ gần nhất của cùng xe trong phạm vi được phép. Ngày trống không chia bình quân. Lưu ngày thực của cả hai mốc. Dùng số nguyên phần nghìn giờ, chỉ cảnh báo khi hiệu lớn hơn 25.000 giờ. Không tự nối qua đơn vị khác khi chưa có quy tắc bàn giao chỉ số.
- Thiếu đầu trả rỗng với lý do thiếu đầu. Chỉ số giảm hoặc báo thay đồng hồ thì chờ quản lý xác nhận, không lấy hiệu âm, không tự cộng số cũ với số mới. Sau xác nhận giữ số giờ đã chạy trong kỳ và lấy chỉ số mới làm cơ sở tiếp theo. Không tự đặt lại lịch đại tu hay xóa cảnh báo tháng.
- Lượt muộn có thể thay mốc, tách một kỳ thành hai hoặc làm mất mốc. Tính lại từ mốc trước bị ảnh hưởng đến mốc sau ổn định, gồm cả hai phía của mốc thay đổi. So từng kỳ với phiên bản đang có. Với kỳ mở, ghi phiên bản mới và nguyên nhân. Với kỳ chốt, giữ nguyên số đang dùng, tạo chênh lệch chờ duyệt. Nếu cả nhóm thay đổi có thể gây đếm trùng với kỳ chốt, giữ riêng phần dự kiến chồng lấn đến khi duyệt. Không đưa đồng thời số cũ và số dự kiến vào tổng. Khi duyệt phải kiểm tra lại phiên bản, lưu lý do và chỉ thay thế một lần. Khi không duyệt giữ bản đã chốt và ghi lịch sử.

## Ca nghiệm thu đề xuất, chưa chạy trên B7

[Dữ liệu mẫu và đáp án K01–K09](B7_CHECKLIST_CASES.json) tách riêng từng nhánh. Các giá trị giờ dùng dấu chấm thập phân.

| Mã | Dữ liệu và kết quả bắt buộc |
|---|---|
| K01 | 06:05:10 có 100 và 101, đảo thứ tự vẫn chờ. Mốc trước là 90, lượt 06:05:11 là 103. Chọn 101 được 11 giờ. Trên mẫu riêng loại cả hai thì lấy 103 được 13 giờ. Đối soát không lý do bị từ chối. |
| K02 | 05:59:59.999 bị loại, 06:00:00.000 được xét. Cùng dữ liệu UTC và +07 cho cùng ngày, kể cả giao thừa. 100 đến 125 không báo, 125.001 thay cho 125 thì báo. Hai mã cùng giờ cùng số chỉ góp một mốc. |
| K03 | Nguồn đổi lúc 08:00. Lượt 07:59:59.999 đến muộn thuộc nguồn cũ, đúng 08:00 thuộc nguồn mới. Sai nguồn hoặc khoảng trống không vào tổng. Khi tắt nguồn ngoài, xe cấu hình nội bộ vẫn ghi được. |
| K04 | Hai quản lý cùng sửa một phiên bản nguồn thì chỉ một lần thành công. Chặn sai đơn vị, thiếu lý do, người vận hành, kỹ thuật viên và quản trị tài khoản. Lịch sử đủ trước và sau. |
| K05 | Gây lỗi sau câu trả lời đầu. Không có dữ liệu dở hoặc tiến vị trí. Thử lại một lần, mất phản hồi rồi gửi lại vẫn một bản. Đổi nội dung cùng khóa thì đối soát. Thử mẫu cũ và xe điều chuyển. |
| K06 | Ngày 01 có 100, ngày 03 có 125, ngày 02 đến muộn là 110. Kỳ mở thay 25 bằng 10 và 15. Kỳ chốt giữ 25 và chỉ hiện đề nghị thay hai đoạn dù tổng bằng nhau. Thử duyệt hai lần, từ chối, phiên cũ và cả trường hợp đổi số cuối thành 126 do có lượt sớm hơn. |
| K07 | Người vận hành chỉ ghi cho xe được giao. Đổi người khi đang nhập thì từ chối. Quản lý tạo mẫu và xử lý bất thường nhưng không ghi thay. Thử truy cập khác đơn vị cả khi biết mã lượt. |
| K08 | 125 xuống 4, thiếu đầu và thay đồng hồ lần hai. Kiểm riêng từng lý do, quyền xác nhận, hạn tháng và lịch sử. Lượt cao hơn đến sau không tự gỡ yêu cầu xác nhận. |
| K09 | Câu bắt buộc thiếu, null hoặc toàn khoảng trắng phải báo. “0” không trống. Câu tùy chọn trống không báo lỗi bắt buộc. Sai mã câu hoặc phiên bản lạ không ghi. |

Đối chiếu lại 9 ca B7 của H2 draft.2 trong [bảng đầu vào](B7_CHECKLIST_INPUTS.md) cùng toàn bộ 24 ca hồi quy gồm T05c hai nhánh. K01–K09 bổ sung cho V2, không sửa đáp án H2. Nhật ký V1 ngày 12–13/12 ghi nhận chốt cuối ngày khác mốc 06 giờ, phụ thuộc thứ tự và sai lệch UTC trong một số phép thử nội bộ. Chưa kết luận tương thích với mã vận hành V1.

Điều kiện nhận sau này gồm màn hình nội bộ chạy được khi tắt nguồn ngoài, kiểm tra quyền và giao dịch trên PostgreSQL, đối chiếu từng kỳ với đáp án, thử đồng thời và khởi động lại, rà độc lập bằng chứng. Nhóm tích hợp giữ phần còn lại. Kết nối thật, gửi thông báo B7-C2, xuất báo cáo B8 và chuyển dữ liệu B10 nằm ngoài thiết kế này.
