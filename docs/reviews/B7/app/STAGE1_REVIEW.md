# B7 · Rà độc lập chặng 1 của Checklist giờ máy trong ứng dụng (W01–W06)

Risk: R2
Worker: Sonnet, nhóm thực hiện
Reviewer: Opus 5.6, rà độc lập

24/12/2026 · [Quy tắc](../../../specs/B7_APP.md) · [Phạm vi](../../../work_orders/B7_APP_LOCAL.md) · Mẫu tự tạo, 127.0.0.1, một máy Windows, PostgreSQL trong Docker.

## Kết luận

ACCEPTED cho chặng 1, gồm phần tính, bảng, máy chủ và bài thử PostgreSQL, sau các sửa đổi dưới đây. Điều phối chạy toàn bộ trên mã cuối sau lượt rà: 45 nhóm đạt, 0 lỗi, 18,9 phút. Màn hình và bài thử Chrome thuộc chặng 2, chưa rà. Không đóng B6, B7 hay sản phẩm.

Không tìm thấy lỗi tính sai giờ, hở quyền, mất hoặc ghi trùng lượt. Vấn đề đáng kể duy nhất là tốc độ ở mục 1.

Điều phối cần xác nhận một điểm: để đạt tốc độ, người rà đã sửa vài dòng có sẵn trong `platform/b7/hours.mts` và `periods.mts`, trong khi phạm vi ghi phần này "chỉ thêm theo đặc tả". Kết quả tính không đổi theo các phép so ở dưới. Phần này do người rà viết nên cần một người khác đọc lại.

## Đã tìm và sửa

1. Mức trung bình, W03: ghi vào sổ 5 năm đã chốt hết gần hoặc vượt 1 giây. Bài thử lúc đạt lúc không tùy máy. Nguyên nhân là chi phí thật trong mã, không chỉ do máy bận. Đã sửa:
   - Trạng thái 3,5 MB được nén trước khi gửi vào cơ sở dữ liệu, còn khoảng một phần mười. Cột `state` đổi từ chữ sang dữ liệu nén.
   - Đổi giờ UTC sang giờ Việt Nam bằng phép cộng 7 giờ từ năm 1976, trước đó vẫn dùng cách cũ.
   - Tìm các kỳ theo khoảng ngày bằng cách chia đôi, không duyệt lại mọi kỳ cho từng kỳ đã chốt.
   - Bỏ một lần chép trạng thái khi lưu. Trang đối soát không còn đọc trạng thái hai lần và không tính lại tổng của mọi kỳ.
2. Mức thấp: `?book=` có ký tự lạ ở đường xem kỳ và vấn đề đi thẳng vào truy vấn, có thể thành lỗi 500. Nay trả 404.
3. Mức thấp, chỉ ở bài thử: chưa có ca hai người cùng được giao một xe. Mã đúng. Đã thêm: người này không thấy và không mở được lượt của người kia, quản lý không đánh dấu được lượt qua đường dẫn của xe khác.
4. Mức thấp, chỉ ở bài thử: bỏ ghi lịch sử của lịch đại tu khi thay đồng hồ thì bài thử vẫn đạt. Đã thêm kiểm lịch sử cho từng lịch bị đổi.
5. `tests/b6/restore.test.mjs` chạy 837 giây, gần giới hạn 900 giây. Đã tách thành hai tệp độc lập và một tệp dùng chung. Đủ 11 bước, nội dung từng bước giữ nguyên.

Tệp đã sửa: `platform/b7/hours.mts`, `platform/b7/periods.mts`, `platform/b3/checklist.sql`, `checklist-model.ts`, `checklist-book.ts`, `checklist.ts`, `tests/b7/app_rules.test.mjs`, `tests/b6/checklist.test.mjs`, `checklist_data.test.mjs`, `checklist_meter.test.mjs`, `checklist_lib.mjs`, `restore.test.mjs`. Tệp mới: `tests/b6/restore_lib.mjs`, `restore_refused.test.mjs`. Không nâng giới hạn, không đổi cách chấm, không sửa chín tệp thử B7 có sẵn.

## Tốc độ

Sổ 5 năm, 3.652 lượt, mọi kỳ đã chốt, tính bằng mili giây. Cả hai lần chạy riêng một mình, máy đang dùng pin.

| Việc | Trước khi sửa | Mã cuối |
|---|---|---|
| Gửi lượt, hai lần | 1714, 1529 | 625, 617 |
| Đánh dấu, bác dấu | 1567, 1644 | 655, 608 |
| Trang đối soát | 1193 | 204 |
| Kỳ trong tháng | 626 | 263 |
| Máy chủ bận lâu nhất khi gửi | 861 | 353 |

Nay từng lần đo đều dưới 1 giây, không còn phải nhờ lần tốt hơn trong hai lần. Còn dư khoảng một phần ba. Trường hợp nặng nhất, đánh dấu giữa 5 năm đã chốt tạo 925 đề nghị: 671, lượt gửi kế tiếp 744. Chi phí vẫn tăng theo số năm và mỗi lần ghi vẫn giữ máy chủ khoảng 0,3 giây ở cỡ này.

## Đã kiểm

- Đọc toàn bộ thay đổi, đối chiếu W01–W06, các tài liệu B7 và mã khóa của phiếu, lịch, chuyển xe, giao tạm. Thứ tự khóa không tạo vòng chờ. Đường cũ chạy như trước khi chưa cài bảng mới.
- `python -B tests/run_all.py` trên cây làm việc cuối: checklist 18 bài, checklist_data 6, checklist_meter 14, B7 105 (gồm 95 ca cũ), maintenance-rules 11, restore 6, restore_refused 8. Tất cả đạt.
- So bản tính trước và sau khi tăng tốc: 147 chuỗi, 8.820 thao tác ngẫu nhiên, trạng thái lưu giống từng ký tự, phần xem và tóm tắt giống nhau. Chạy lại sổ gốc vẫn đúng trạng thái đã lưu.
- 20.265 lần kiểm ngẫu nhiên khác trên quy tắc dấu thay: dấu chưa xử lý luôn chặn kỳ mở phía sau, kỳ bị giữ luôn có việc cho quản lý, bác dấu trả lại số cũ khi không đụng nhóm trùng giờ.
- Làm hỏng thử 22 quy tắc trong bản sao riêng, gồm biên giao tạm, xem lượt người khác, giờ tương lai, khóa gửi lại, số thứ tự sổ, mẫu cũ, vai trò, quyền khi gửi lại, lượt trước ngày đến, sổ chỉ đọc, dấu trước 06 giờ, cắt hai số lẻ, lịch đại tu. 20 kiểu làm bài thử lỗi. Một kiểu lọt là mục 4, đã thêm kiểm và nay bị phát hiện. Kiểu còn lại bỏ điều kiện thừa ở mốc gợi ý cho lịch, kết quả không đổi. Các kiểu được gộp nhiều cái mỗi lần chạy. Ba kiểu bị kiểu khác che đã chạy lại tách riêng, đều bị phát hiện.
- Sửa `aff3d84` của bài khôi phục bị ngắt: đúng. Hai lần đổi tên nằm trong một giao dịch, nên tên tạm mất đi mới chứng tỏ đã chuyển xong. Nếu không chuyển thì bài thử vẫn lỗi sau 60 giây.
- Tách `interrupt` thành bốn tệp: so từng dòng với bản trong Git, đủ mọi bước, tám ca, thông báo và phép kiểm. Mỗi tệp có máy thử riêng. Đọc nhật ký của điều phối: 4 đạt, tệp lâu nhất 230 giây. Không chạy lại.
- Các bài cũ chỉ đổi ở chỗ được phép: 14 thành 15 tệp, tên tệp cuối, nhóm tổng quan mới. Ở bài khôi phục, thông báo chấp nhận khi hỏng `manifest.json` rộng thêm một câu, vì byte giữa tệp nay rơi vào danh sách tệp lược đồ.

## Bảng bằng chứng

Mọi ca của W01–W06 thuộc phần máy chủ có bài thử. Chưa có, thuộc chặng 2:

- W02: nội dung đã nhập còn nguyên sau khi mẫu đổi. Máy chủ đã trả 409 và không ghi gì.
- W01: giữ thực đơn khi chưa rõ kết quả, không mất nháp khi qua lại, giờ mặc định.
- Chung: chuỗi trọn bằng Chrome, 390 px, máy tính, bàn phím.

## Quyết định

1. Lượt không được chọn trong nhóm trùng giờ có lý do `NOT_DAILY`, giống lượt sau mốc ngày. Chấp nhận, màn hình nên ghi "không dùng để tính" chung cho cả hai.
2. K06: khi hai đoạn đề nghị nối cùng hai đầu, tổng vẫn hiện 25 trong lúc chờ duyệt. Chấp nhận, phép tính cũ đã chốt như vậy và không cộng trùng.

## Giới hạn còn lại

- Đường đọc chờ khóa quá 3 giây trả 500 như các đường đọc cũ, chỉ đường ghi trả 503 để thử lại.
- Trạng thái đã nén nên không đọc trực tiếp bằng SQL được. Sổ gốc vẫn đọc được.
- Lịch bảo dưỡng tạo cùng lúc với xác nhận thay đồng hồ có thể không bị chuyển sang chờ, như khi tạo ngay sau đó.
- Chưa chạy trên Linux hay GitHub.

Không khẳng định: dùng dữ liệu thật, HTTPS, mở cổng ra mạng, phát hành, đóng B6-C2 hay B7-C1.
