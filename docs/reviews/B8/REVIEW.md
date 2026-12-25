# B8 · Rà độc lập báo cáo cơ bản và xuất Excel (X01–X06)

Risk: R2
Worker: nhóm thực hiện
Reviewer: Opus 5.6, rà độc lập

25/12/2026 · [Quy tắc](../../specs/B8_REPORT.md) · [Phạm vi](../../work_orders/B8_REPORT_LOCAL.md) · [Rà trước khi làm](PREPARATION.md) · Mẫu tự tạo, 127.0.0.1, một máy Windows, PostgreSQL trong Docker, Chrome thật chạy ẩn.

## Kết luận

ACCEPTED sau các sửa đổi dưới đây. Điều phối chạy toàn bộ trên mã cuối sau lượt rà: 71 nhóm đạt, 0 lỗi, 46,7 phút. Không đóng B8-C1, B8 hay sản phẩm.

Không tìm thấy số sai, số của nơi khác, tổng hiện 0 khi thiếu căn cứ, hay số cũ đứng cạnh bộ lọc mới. Lỗi đáng kể duy nhất là nhiều báo cáo cùng lúc làm người ghi phải đợi.

## Đã tìm và sửa

Mức trung bình:

1. `platform/b3/report.ts:182`. Bốn báo cáo cùng lúc thì mỗi bước của người đang ghi phải đợi bốn sổ. Một lượt ghi mất 2,1–2,2 giây, có một lần 10,9 giây, quá mức 1 giây của X06. Nay các báo cáo thay phiên nhau từng sổ. Lượt ghi còn 0,10–0,14 giây, thời gian của cả bốn báo cáo không đổi (khoảng 14 giây). Báo cáo một xe không phải đợi hết báo cáo mọi xe. Bài `timing` đo thêm ca này.
2. `tests/b8/screen.test.mjs`, ca trả lời muộn. Bỏ cả hai lớp chặn của trang mà bài vẫn đạt, vì trang được xem trước khi trả lời cũ về tới. Nay giữ lại trả lời đã có sẵn rồi mới thả, và bài bắt được. Mã của trang vốn đúng.

Mức thấp:

3. `tests/b8/hours.test.mjs`. Thiếu ca khoảng ngày không có kỳ nào nhưng nằm trong lần xác nhận đồng hồ. Đã thêm, mã vốn đúng.
4. Lời báo quá thời gian tính chưa từng được xem trong Chrome. Đã thêm ca vào `screen.test.mjs`: đúng lời, không có số, vẫn chọn được một xe.
5. `web/report/tables.ts`. Cột "Vì sao chưa có tổng" ghi "Đã đủ căn cứ" khi có tổng, đọc ngược nghĩa. Đổi thành "Căn cứ, hoặc lý do chưa có tổng". "Xe hiện" đổi thành "Tình trạng xe". Đổi cả trên trang và trong tệp.
6. `web/report/ReportPage.tsx`. Trang thêm câu giải thích dấu phẩy như trang Giờ máy, vì "3,000" dễ đọc thành ba nghìn.
7. `web/report/report.css`. Ô chữ dài bị khoảng trống thừa do trùng tên kiểu với trang Kế hoạch.

## Đã kiểm

- Đọc toàn bộ thay đổi và tệp mới, đối chiếu X01–X06.
- Sửa chữa: 25 xe với phiếu ngẫu nhiên, 25 khoảng ngày, 304 lượt so sánh. Bốn số và thời gian đều bằng phép đếm từng phút viết riêng.
- Giờ máy: 200 sổ, tổng bằng chỉ số mốc cuối trừ mốc đầu. Các ca đối soát bằng trang Kỳ giờ máy.
- Các đường cũ: `periodFigures`, `standing`, `openTime` giữ nguyên phép tính. Trang Kỳ giờ máy vẫn lập hai lần xem khi có mốc đầu, một lần khi không, như trước. Không thấy trả lời hay số lần tính thay đổi.
- Quyền: chỉ quản lý, chỉ nơi mình, một câu truy vấn, đóng giao dịch trước khi tính, kiểm lại đăng nhập sau khi tính. `B3_REPORT_MS` chỉ có tác dụng khi `B3_ENV=test` và `B3_CLOCK=fixture`.
- `breathe()`: đợi tối đa 30 mili giây sau mỗi sổ, nên 200 sổ thêm nhiều nhất khoảng 6 giây. Với 8 người đọc liên tục, báo cáo mất 10,3–10,7 giây, có một lần 15,6 giây, luôn bị chặn bởi giới hạn 30 giây.
- Excel có sẵn trên máy mở hai tệp thử, 0 ô công thức, `=1+1`, `001`, `_x0041_` còn nguyên, 23:59:59 ngày 31/12 đúng ngày. Không thấy tệp ghi nhận sửa lỗi, nhưng đã tắt hộp thông báo khi mở.
- Xem ảnh 390 và 1200 px: báo cáo, một xe, bị từ chối. Không cuộn ngang, chữ đọc được.
- Làm hỏng thử 28 kiểu trong bản sao riêng. Lượt đầu bốn kiểu lọt: hai kiểu là mục 2 và 3, nay đều bị bắt; hai kiểu còn có lớp chặn khác (bỏ riêng một lớp chặn trả lời muộn, và biên cuối khoảng đã lọc ở câu truy vấn).

Lệnh trên mã cuối: `python -B tests/run_all.py --jobs 3 b8/ b6/checklist b6/guide b6/app b5/cycle b5/history b5/conflict b5/flow`: 20 nhóm đạt, 0 lỗi, 5,4 phút. Số bài B8: report 13, hours 5, excel 3, screen 9, timing 1. B6: app 20, checklist 18, data 6, meter 15, ui 8, decide 11, entry 9, manager 13, send 13, guide 14, guide_ui 14. Bốn nhóm B5 đạt.

`python -B tests/run_all.py b8/timing`, chạy riêng, cắm điện (BatteryStatus 2), mã cuối: đạt.

| Đo | Kết quả | Mức |
|---|---|---|
| Trả lời, 200 xe, 1 năm chốt hết, 5.000 phiếu | 3,5 và 3,6 giây | 10 giây |
| Máy chủ bị giữ lâu nhất | 105 mili giây | 500 |
| Lượt ghi cạnh một báo cáo | 137 mili giây | 1.000 |
| Lượt ghi cạnh bốn báo cáo | 111 mili giây | 1.000 |

## Quyết định về các điều nhóm thực hiện nêu

1. Thời gian: đạt X06. Mức 10 giây và 1 giây áp dụng khi chạy một mình, cắm điện. Khi dùng pin, nhóm thực hiện đo 8–14 giây và ghi 0,68–1,09 giây, tôi chưa đo lại. Không nâng giới hạn. Nên ghi: "cắm điện khoảng 3–4 giây, dùng pin có thể tới khoảng 14 giây, quá 30 giây tính thì trang mời chọn một xe".
2. Xe không có sổ trong khoảng hiện ba ô trên trang, đủ cột trong tệp: chấp nhận, vì các cột kia chỉ ghi "Chưa có", "Không có" hoặc 0 kỳ.
3. Khoảng trống quanh lần thay đồng hồ ghi "Chưa có số liệu": đúng X03 và bằng trang Kỳ giờ máy, vì khoảng đó không có kỳ, mốc hay lần xác nhận.
4. Lời báo quá thời gian: nay đã có ca Chrome.

## Hai thay đổi bài thử trong 82f31bc

- (a) `tests/run_all.py`, chia `usable_lab` và `input_lab`: ĐẠT. Trước đây mỗi bài tự gọi lại chính nó với `--only` cho từng phần, mỗi phần tự dựng và tự nạp dữ liệu. Nay `run_all` gọi đúng các lệnh đó. Tên lấy từ `TRIALS`, đủ 8 và 10 phần, không mất phép thử hay điều kiện chung. Không đọc được `TRIALS` thì báo lỗi, không bỏ qua.
- (b) `tests/b6/browser.mjs`, bỏ qua "Fetch domain is not enabled": ĐẠT. Chỉ bỏ qua đúng câu đó và chỉ trong hàm nghe sự kiện. Mọi lỗi khác vẫn làm bài thất bại, lệnh thả yêu cầu của bài thử không đi qua chỗ này. Khi việc giữ yêu cầu đã tắt thì Chrome tự cho yêu cầu đi tiếp, nên bài chờ lỗi mạng vẫn sẽ thất bại ở phép kiểm của nó.

## Giới hạn còn lại

- Trong lượt thử đầu, trước khi sửa, bốn báo cáo cùng lúc đều nhận "mất quá lâu" sau 11,6 giây, sớm hơn 30 giây. Máy lúc đó chậm bất thường. Khả năng là cơ sở dữ liệu hết giờ đọc, nhưng tôi chưa xác định được. Không lặp lại trong hai lượt trước và hai lượt sau khi sửa.
- Nhiều báo cáo mọi xe cùng lúc thì mỗi báo cáo chậm tương ứng. Trên máy chậm hoặc dùng pin, vài báo cáo cùng lúc có thể chạm 30 giây.
- Sổ nhiều năm vẫn như đã nêu ở phần rà trước khi làm.

Chưa kiểm: chạy khi dùng pin, sổ 5 năm qua đường báo cáo, điện thoại thật, trình đọc màn hình, Linux, GitHub, toàn bộ bài thử. Không khẳng định: dùng dữ liệu thật, tương đương V1, mở cổng ra mạng, phát hành.
