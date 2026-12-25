# B8 · Kết quả báo cáo cơ bản và xuất Excel (X01–X06)

25/12/2026 · Mẫu tự tạo trên một máy Windows, PostgreSQL trong Docker, Chrome, 127.0.0.1. [Đặc tả](../../specs/B8_REPORT.md) · [Rà độc lập](REVIEW.md) · [Rà phạm vi](PREPARATION.md)

## Đã làm

- Quản lý có mục Báo cáo: chọn khoảng ngày và một xe hoặc mọi xe, xem sửa chữa, giờ máy, bảo dưỡng.
- Thiếu căn cứ thì ghi lý do, không ghi 0. Số giờ khớp trang Kỳ giờ máy, bảo dưỡng khớp Tổng quan, thời gian có phiếu mở dùng chung phép tính với lịch sử xe.
- Nút tạo tệp Excel dùng đúng số đang hiện trên trang, không cài gói mới, không có ô công thức.
- Quá 366 ngày, trên 10.000 phiếu hoặc tính quá 30 giây thì trang nói rõ lý do và không hiện số.

## Kiểm tra

- `python -B tests/run_all.py` trên mã cuối: 71 nhóm đạt, 0 lỗi, 46,7 phút. Mã và bài thử không đổi trong lúc chạy.
- Năm tệp bài thử mới: máy chủ 13, giờ máy 5, Excel 3, màn hình Chrome 9, thời gian 1.
- Người rà so 304 trường hợp sửa chữa với phép đếm từng phút viết riêng, tất cả khớp. Người rà sửa một lỗi mức trung bình trong mã: nhiều báo cáo cùng lúc làm người đang ghi phải đợi. Các chỗ sửa khác là bài thử và cách ghi.
- Một lượt giao việc, không trả lại người làm lần nào.

## Thử cả ứng dụng

25/12/2026, điều phối chạy `node scripts/app/app.mjs` trên một bản riêng với dữ liệu mẫu, dùng Chrome: báo hỏng, giao việc, hoàn thành, hai lượt Checklist (100 rồi 104,5 cho 4,500 giờ), chốt kỳ, tạo lịch bảo dưỡng, báo cáo và tệp Excel mở bằng openpyxl khớp với trang. Sao lưu, dừng, mở lại thì dữ liệu còn nguyên. Không có lỗi trong trang. Bản riêng đã xóa. Khôi phục thử trên một bản riêng khác: lịch tạo trước lúc sao lưu còn, lịch tạo sau không còn, đăng nhập lại được. Mở lại cơ sở dữ liệu ngay sau lệnh sao lưu đạt 4 trên 4 lần.

## Thời gian

200 xe, một năm, 5.000 phiếu: cắm điện 3,5–3,6 giây, lượt ghi cùng lúc 0,11–0,14 giây. Dùng pin 8–14 giây và 0,68–1,09 giây, đo trước lần sửa cuối, vượt mức 10 giây và 1 giây.

## Còn mở

- Chưa đối chiếu V1, KPI, hư hỏng lặp và báo cáo theo nhóm. Tệp xuất không phải gói H3. B8-C1 chưa đạt.
- Một lần bốn báo cáo cùng lúc bị từ chối sau 11,6 giây khi máy chậm bất thường, chưa tái hiện. Theo mã, khả năng là hết 4–5 giây chờ cơ sở dữ liệu. Trang chỉ báo quá lâu, không hiện số.
- Chưa đo sổ 5 năm qua đường báo cáo sau khi hoàn tất, chưa thử điện thoại thật, trình đọc màn hình.
- [Lượt GitHub tại 46ac737](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51705077509) hỏng một nhóm, `b6/checklist_data`, không thuộc phần báo cáo. Ngay sau lệnh sao lưu dừng cơ sở dữ liệu, lệnh mở lại thấy nó còn chạy rồi nó tắt. Bài cuối của nhóm hỏng theo. Nhóm này đạt trên máy và ở các lượt GitHub trước. Tắt rồi mở 34 lần liên tiếp tại máy không tái hiện, nên chưa xác định nguyên nhân, nghi Docker báo trạng thái chậm. Nếu gặp khi dùng thật thì chạy lại lệnh. [Lượt sau tại f2f4a79](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51707486471), cùng mã ứng dụng và bài thử, đạt toàn bộ. Nguyên nhân vẫn chưa rõ. Lặp lại thì phải sửa, không chỉ chạy lại.
- Hỏi chủ dự án khi thử cuối: phiếu chưa đóng có tính vào thời gian không, giờ hay phút, 366 ngày có đủ không, mẫu báo cáo đang nộp thiếu cột nào.

## Dùng thử thay chủ dự án

25/12/2026, chủ dự án nhắn "tự là đi", điều phối hiểu là tự dùng thử và giữ các mặc định. Mở đủ 19 mục của bốn vai trên bản riêng, ở 390 và 1200 px: không lỗi trang, không cuộn ngang, không nút quá nhỏ.

- Đã sửa cách ghi: ngày hiện tại ở Lịch bảo dưỡng theo ngày/tháng/năm, cột "Hệ thống" của báo cáo và tệp Excel thành "Phân hệ" như trang lập lịch, lời dẫn trang Mã QR. Không đổi số liệu hay máy chủ. Sáu nhóm bài thử liên quan đạt. Điều phối tự xem lại vì chỉ đổi chữ hiện trên màn hình, chưa có người rà riêng.
- Hai điểm để lại lúc đó (chỉ hiện mã xe, thực đơn điện thoại dài) đã làm ở phần dưới.
- Mặc định đang giữ: cột báo cáo như hiện có, mẫu 5 câu hỏi, phiếu chưa đóng không tính vào thời gian (đã thay bằng luật H1-V1-20261225-01 ở phần dưới), hiện theo giờ, tối đa 366 ngày, người hết quyền trên xe không xem lại lượt cũ.

## Tên xe và thực đơn điện thoại

25/12/2026, chủ dự án nhắn "tiếp" sau khi được đề nghị hai việc này. Cùng phạm vi V01 của [B6_GUIDE](../../specs/B6_GUIDE.md), chỉ sửa trang và bài thử, không đổi máy chủ hay cơ sở dữ liệu.

- Báo hỏng, Kế hoạch, Lịch bảo dưỡng, Mã QR và danh sách xe của Điều phối hiện `mã · tên`. Tên lấy từ đường đọc xe của Checklist, đúng phạm vi từng người. Không có tên thì hiện mã. Danh sách phiếu vẫn chỉ hiện mã.
- Dưới 700 px, thực đơn trên 6 mục gọn thành một nút ghi tên mục đang mở, chọn mục hoặc mở từ Tổng quan thì gọn lại. Dùng được bằng bàn phím.
- Bài `b6/checklist_ui_send` W06 lúc đạt lúc hỏng: quyền bị thu khi lần đọc danh sách trước còn dở, trang vẫn bỏ xe đúng nhưng dùng câu báo khác. Đã sửa trình tự bài thử, giữ nguyên điều kiện kiểm.
- Người rà độc lập (Opus 5.6 Medium): ACCEPT, dựng lại được lỗi trình tự trên, làm hỏng thử năm kiểu đều bị bài thử phát hiện. Ba góp ý mức thấp. Điều phối sửa hai: thực đơn gọn lại khi mở từ Tổng quan, bài mất tên phải thấy yêu cầu bị chặn. Góp ý còn lại, đọc tên lại mỗi lần bấm thực đơn, giữ nguyên vì chi phí nhỏ. Hai sửa này chưa được rà lại.
- 14 nhóm bài thử liên quan đạt sau khi sửa. Chưa chạy đủ 71 nhóm tại máy, [lượt GitHub tại 82f1f16](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51718511550) đạt toàn bộ. Chưa thử điện thoại thật, trình đọc màn hình, tên xe rất dài.

## Luật phiếu chưa đóng, H1-V1-20261225-01 · 0.1.0-draft.1

25/12/2026, điều phối V1 đề nghị, điều phối V2 đồng ý có làm rõ. V1 chuyển lời chủ dự án "có cần thống nhất giữa V1 với V2 thì tự 2 bên chốt đi, ko hỏi tôi". Lời này đến qua phiên V1, chưa nhận trực tiếp ở phiên V2. Lúc thống nhất chưa áp dụng, đã áp dụng cùng ngày, xem phần dưới.

1. Đóng hay đang mở xét tại lúc chốt số. Phiếu đang mở tính đến mốc sớm hơn giữa cuối khoảng và lúc chốt, hiện riêng là "đang mở, tạm tính".
2. Từng xe, cắt tại hai đầu khoảng: đã đóng là hợp các khoảng của phiếu đã đóng, tổng là hợp của mọi phiếu, đang mở là tổng trừ đã đóng. Giờ đóng thiếu hoặc ngược vẫn cần đối soát, ẩn giờ của xe đó.
3. Phiếu mở từ kỳ trước có tính giờ, không tính là lần hỏng mới. Chỉ số chia cho số lần hỏng ghi "Không có lần hỏng mới", không ghi 0 hay 100%. V1 đang báo 100%, là khác luật có chủ đích.
4. Tỷ lệ sẵn sàng khi làm sẽ dùng tổng ở mục 2. Mẫu số và việc tính phiếu kế hoạch còn để mở.
5. Đối soát H3 tách phần đã đóng và đang mở tại cùng `tai_ngay`, tính lại từ dòng phiếu. Bảng nối mã một-một làm ở B10-C1.

V1 đã ghi cùng luật tại `docs/decisions/H1-V1-20261225-01.md`, commit c78bbc7 (chưa đẩy lúc nhận), SHA-256 da66658ad0839896784e21f9b50c1c77caab58a26570c06083c6a9cbc65a0c6c. V2 đã đọc, khớp ý. Ví dụ: kỳ 01/12 đến 01/01, chốt 25/12 10:00, phiếu đóng 20/12 08:00–18:00, phiếu mở từ 20/12 14:00: đã đóng 10 giờ, tổng 122 giờ, đang mở 112 giờ. Khi đối soát tách trước các xe có phiếu đóng thiếu giờ, giờ đóng trước giờ mở, hoặc giờ đóng sau `tai_ngay`, vì bộ xuất V1 tính khác.

## Áp dụng luật phiếu chưa đóng vào báo cáo

25/12/2026, trong phạm vi X02 và X05, sửa [bản quy tắc](../../specs/B8_REPORT.md). Không đổi cơ sở dữ liệu, quyền hay các đường đọc khác.

- Mỗi xe có ba số trên trang và trong tệp Excel: giờ của phiếu đã đóng, giờ thêm của phiếu đang mở tạm tính, tổng. Ví dụ chung với V1 ra 10, 112 và 122 giờ. Trường `timeReason` của trả lời được thay bằng `totalMs`. Trang lịch sử từng xe vẫn chỉ tính phiếu đã đóng.
- Người rà độc lập (Opus 5.6 Medium): ACCEPT. So với cách đếm viết riêng trên 200.000 trường hợp ngẫu nhiên, không lệch. Năm kiểu làm hỏng thử, bốn bị phát hiện, kiểu đổi chỗ tiêu đề cột thì chưa.
- Điều phối làm cả bốn góp ý sau rà: bài thử kiểm tiêu đề cột, câu báo lệch 0,01 do làm tròn, quy tắc cho phiếu đóng sau lúc xem, sửa hồ sơ. Các sửa này chưa được rà lại.
- Bài thử tại máy: báo cáo, Excel, màn hình, giờ máy, lịch sử và đo thời gian đạt. Chưa chạy đủ 71 nhóm tại máy. Chưa xác nhận tương thích H1 hay H3.
- Chủ dự án nhắn "bạn tự test đi". Điều phối thử trên bản riêng của ứng dụng tại ae72a7b, khổ điện thoại, dữ liệu mẫu: báo hai phiếu, phân công, đóng một, lùi giờ theo ví dụ chung với V1. Trang và tệp Excel cùng ra 10, 112 và 122 giờ, một ngày đã qua ra 24 giờ tạm tính, lịch sử vẫn 600 phút. Excel thật trên máy mở tệp, đọc đủ 6 trang tính. Tên xe, thực đơn gọn và 19 mục của bốn vai ở hai khổ không lỗi. Tắt rồi mở lại vẫn còn dữ liệu. Đã xóa bản thử.
- [Lượt GitHub tại ae72a7b](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/51721828545) đạt toàn bộ.
- Để lại: trang Báo cáo và tệp Excel chỉ hiện mã xe, chưa kèm tên. Trả lời của máy chủ đã có tên trong `vehicles`.
