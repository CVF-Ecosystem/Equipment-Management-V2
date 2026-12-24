# B7 · Rà độc lập chặng 2 của Checklist giờ máy trong ứng dụng (W01–W06, màn hình)

Risk: R2
Worker: Sonnet, nhóm thực hiện
Reviewer: Opus 5.6, rà độc lập

24/12/2026 · [Quy tắc](../../../specs/B7_APP.md) · [Màn hình](../../../specs/B7_CHECKLIST_SCREENS.md) · [Phạm vi](../../../work_orders/B7_APP_LOCAL.md) · [Chặng 1](STAGE1_REVIEW.md) · Mẫu tự tạo, 127.0.0.1, một máy Windows, PostgreSQL trong Docker, Chrome thật chạy ẩn.

## Kết luận

ACCEPTED cho chặng 2, gồm màn hình Checklist của vận hành, Giờ máy của quản lý và bài thử Chrome, sau các sửa đổi dưới đây. Điều phối chạy toàn bộ trên mã cuối sau lượt rà: 66 nhóm đạt, 0 lỗi, 34,3 phút. Không đóng B6, B7 hay sản phẩm.

Không tìm thấy lỗi mất hoặc ghi trùng lượt, sai giờ do múi giờ, hở tên người cho vận hành, hay tổng hiện 0 khi thiếu căn cứ. Các lỗi tìm thấy là chỉ dẫn sai cho quản lý, mất nội dung mẫu đang soạn và hiện trùng dòng khi xem thêm.

## Đã tìm và sửa

Mức trung bình:

1. Kỳ đã chốt có dấu thay đồng hồ, sau khi xác nhận đồng hồ, thẻ đề nghị vẫn ghi "chờ xác nhận" và "còn việc đối soát liên quan", trong khi không còn việc nào và đề nghị không bao giờ duyệt được. Quản lý sẽ chờ mãi. Nay ghi "giờ đã xác nhận riêng" và "Hãy bác đề nghị để giữ số đã chốt". Máy chủ trả thêm một trường `confirmedMs` để trang biết mốc đã xác nhận.
2. Sau hai lần xác nhận đồng hồ, lượt làm mốc của lần thứ nhất bị báo không dùng để tính, dù kỳ sau tính từ đó. Trước thay đổi của nhóm thực hiện thì báo chờ đối soát, cũng sai. Nay mọi mốc đã xác nhận đều báo "Đã tính". Thay đổi `METER_CHANGED` của nhóm thực hiện đúng với W05, W01 và được giữ, đã thêm bài thử máy chủ.
3. Quản lý đang soạn mẫu, sang phần khác rồi quay lại sau khi người khác công bố thì nội dung mất không báo. Danh sách "chưa được công bố" cũng mất khi đổi phần. Nay danh sách được hiện và giữ tới khi công bố xong hoặc rời trang.

Mức thấp:

4. Vận hành bấm "Xem thêm" hai lần nhanh thì trang sau được cộng hai lần. Ở cả hai trang, sửa ngày rồi bấm "Xem thêm" thì trộn hai khoảng ngày. Đã sửa cả hai.
5. Một ngày có đề nghị bị bác, sau đó đề nghị mới được duyệt, trang vẫn ghi "đã bác". Nay theo đề nghị cuối. Đề nghị đã bác nhưng tổng đã hiện lại thì không còn ghi "tổng vẫn ẩn".
6. Khi bị từ chối do dữ liệu đổi mà tải lại cũng lỗi, trang nói "Đã tải lại". Nay nói chưa tải lại được.
7. Trạng thái xe trong danh sách cũ hơn phần chi tiết khi chọn xe. Nay đọc lại cùng lúc.
8. Lượt trước mốc đã xác nhận vẫn có nút đánh dấu, bấm luôn bị từ chối. Đã bỏ nút.
9. Chữ trên trang: giải thích dấu phẩy, lý do ẩn tổng, lý do không chốt được kỳ cạnh kỳ đã chốt, lượt đến muộn, lượt đầu tiên của sổ có dấu, nút phải bấm khi mẫu chưa tải được. Thêm mũi tên cho phần mở ra được. Tiêu điểm bàn phím đi vào ô lý do khi mở hộp đánh dấu, về nút khi đóng, không rơi mất khi bỏ câu hỏi.

Tệp đã sửa: `platform/b3/checklist-model.ts`, `checklist-book.ts`, trong `platform/b3/web/checklist`: `ChecklistPage.tsx`, `HoursPage.tsx`, `ReconcilePart.tsx`, `PeriodsPart.tsx`, `SubmissionsPart.tsx`, `FormPart.tsx`, `hours.ts`, `words.ts`, `checklist.css`, và `tests/b6/checklist_meter.test.mjs` (thêm một bài). Tệp mới: `tests/b6/checklist_ui_decide.test.mjs`, `checklist_ui_entry.test.mjs`. Các bài thử Chrome của nhóm thực hiện giữ nguyên. Không nâng giới hạn, không sửa tệp thử trong tests/b7.

## Đã kiểm

- Đọc toàn bộ thay đổi của chặng 2, đối chiếu W01–W06, tài liệu màn hình, đường máy chủ và phần tính.
- Bài thử qua `tests/run_all.py` trên mã cuối, số bài đạt: checklist_ui 8, checklist_ui_send 13, checklist_ui_manager 13, checklist_ui_decide 11, checklist_ui_entry 9, checklist_meter 15, checklist 18, app 20, guide_ui 14, checklist_data 6 (chạy riêng), B7 105. Nhóm cycle_lab đạt. Không có lỗi.
- Tốc độ sổ 5 năm chốt hết: gửi 680 và 639 mili giây, đánh dấu 638, trang đối soát 221. Trường hợp nặng nhất: đánh dấu 713, lượt gửi kế tiếp 887. Vẫn dưới 1 giây, nhưng phần dư ở ca cuối ít.
- Làm hỏng thử 19 quy tắc trong bản sao riêng, mỗi lần một quy tắc. 17 kiểu bị bài thử phát hiện, gồm khóa gửi lại, múi giờ, giữ thực đơn, mất nháp, dấu chấm hiểu thành dấu phẩy, giữ nội dung khi mẫu đổi, chọn sẵn, tổng hiện 0, câu trả lời muộn của xe trước. Kiểu cuối lúc đầu lọt, đã thêm bài thử. Hai kiểu còn lại không bị phát hiện. Theo mã, chúng có lớp chặn khác ở các ca đã thử: xóa nội dung xe khi mất quyền (xe đã rời danh sách nên phần chi tiết ẩn) và bỏ lựa chọn cũ khi bị từ chối (đổi phiên bản đã bỏ lựa chọn).
- Xem một số ảnh chụp ở 390 và 1200 px. Phép kiểm trong bài thử không thấy cuộn ngang, chữ dưới 14 px hay nút dưới 44 px ở mọi màn hình được chụp.
- Hai bài cũ `app` và `guide_ui` chỉ đổi danh sách thực đơn và nhóm tổng quan, đúng phạm vi cho phép.

## Bảng bằng chứng

Mọi dòng của bảng trong B7_APP.md có bài thử ở máy chủ hoặc Chrome. Ba phần chặng 1 để lại nay đã có: nội dung còn khi mẫu đổi, giữ thực đơn và nháp cùng giờ mặc định, chuỗi trọn bằng Chrome với 390 px, máy tính và bàn phím. Điều kiện "toàn bộ bài cũ đạt" chờ lần chạy của điều phối.

Đã thêm ca trên màn hình: 25,000 và 25,001 giờ, đề nghị không duyệt được, lượt đến muộn, chỉ số giảm, hai lần xác nhận, trước 06:00, Xem thêm, Thử tải lại, Bỏ lọc, khoảng ngày, xác nhận và đánh dấu bằng bàn phím, và các lời từ chối vì trước lúc xe đến, sổ chỉ đọc, đã xác nhận, không khớp kỳ chốt.

Để lại, không thử trên màn hình: `CONFLICT_OPEN` và `METER_VALUE` vì mỗi lượt mới đổi phiên bản nên trang nhận "dữ liệu đã đổi" trước, `KEY_REUSED` vì trang không dùng lại khóa cho nội dung khác. `METER_VALUE` đã có bài thử máy chủ.

## Quyết định

1. Dấu phẩy: giữ cách viết ba số lẻ theo đặc tả. Riêng "1,000 giờ" dễ đọc thành một nghìn, và người ghi gõ 1,250 với ý một nghìn hai trăm năm mươi sẽ được nhận là 1,25. Trang nay giải thích ngay ở bước xem lại và ở phần Cần đối soát, Kỳ giờ máy của quản lý. Chỉ là lời nhắc, không chặn.
2. Công bố mẫu sau người khác: hiện lại câu đã soạn dạng chữ để đối chiếu là đủ. W02 yêu cầu giữ nguyên ô nhập cho lượt Checklist, không yêu cầu cho bản soạn của quản lý. Lý do đã gõ không được giữ.
3. Khoảng ngày có thay đồng hồ không có tổng: đúng W04, vì giờ xác nhận không cộng vào tổng và một kỳ không có số. Trang nay chỉ cách chọn khoảng ngày trước hoặc sau.

## Giới hạn còn lại

- Kỳ mở cạnh kỳ đã chốt có đề nghị bị bác không chốt được, vì hai kỳ dùng mốc khác nhau. Nút Chốt kỳ vẫn hiện, bấm thì trang nói lý do.
- Xác nhận đồng hồ và công bố mẫu không hỏi lại lần hai. Xác nhận đồng hồ không hoàn tác được.
- Rời mục Giờ máy thì bản mẫu đang soạn mất. Đóng trang thì Checklist đang nhập mất, đúng như V4 đã nêu.
- Có thêm lượt khác số, trùng đúng giờ mốc đã xác nhận, thì lượt mốc cũ vẫn ghi "Đã tính", trong khi xe báo cần đối soát. Đọc từ mã, chưa thử trên màn hình.
- Chưa thử trên điện thoại thật, trình đọc màn hình, Linux hay GitHub.

Không khẳng định: dùng dữ liệu thật, HTTPS, mở cổng ra mạng, phát hành, đóng B6-C2 hay B7-C1.
