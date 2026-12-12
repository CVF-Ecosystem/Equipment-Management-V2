# B7-C1 · Màn hình Checklist và các trạng thái cần kiểm tra

13/12/2026 · Đề xuất 0.1 tại 08206a7 · Nhóm tích hợp · [Quyết định nghiệp vụ](B7_CHECKLIST_DESIGN.md) · [Dữ liệu](B7_CHECKLIST_DATA.md) · [Quyền và giao tiếp](B7_CHECKLIST_API.md)

Đây là bản vẽ bằng chữ và tiêu chí cho nhóm phát triển. Chưa có trang chạy, chưa thử trên trình duyệt, chưa cấp quyền mới. Tên nút, bố cục, cách giữ nội dung khi gián đoạn và lời nhắc là đề xuất. Các trạng thái dưới đây dùng mẫu độc lập, không ghép các ca khác nhau thành lịch sử của một xe.

## 1. Người vận hành · Từ hồ sơ xe đến biên nhận

Bắt đầu từ danh sách xe được giao theo [B5](B5_IDENTITY.md). Tìm theo mã hoặc tên, giữ bộ lọc khi trở lại. Chọn xe rồi mở **Ghi Checklist**. Trang chỉ hiển thị xe đang chọn. Quản lý có thể xem mẫu nhưng không có nút gửi thay.

~~~text
‹ Xe được giao                 Đơn vị A
001 · Ghi Checklist
Mẫu F · Bản 1                 Nội bộ

Thời điểm ghi · Giờ Việt Nam
[02/01/2027]  [06:00:00]
Đồng hồ · giờ
[125,000]

1. Đèn hoạt động · Bắt buộc
[0]
2. Ghi chú · Không bắt buộc
[                              ]

[Kiểm tra trước khi gửi]
~~~

- **V1 · Chọn xe.** Trong lúc tải, chưa cho nhập. Danh sách trống hiện “Chưa có xe được giao”. Nếu bộ lọc không khớp thì hiện “Không tìm thấy xe” và **Bỏ lọc**. Tải lỗi có **Thử tải lại**. Khi đổi xe hủy kết quả trả về muộn của lần chọn trước.
- **V2 · Nhập.** Hiện mã xe, mẫu, phiên bản, thời điểm và nguồn đã xác nhận. Không cho chọn nguồn. Chưa xác định được nguồn thì chặn gửi và cho tải lại. Với nguồn ngoài đang hiệu lực, giải thích nơi ghi theo cấu hình, không tự chuyển sang nội bộ khi mất mạng. Giờ dùng dấu phẩy thập phân khi hiển thị. Ví dụ 125,000 giờ gửi thành chuỗi 125.000. Không nhận số âm, dấu phân nhóm, hai dấu thập phân hoặc quá ba số lẻ. Không biến ô trống thành số 0. Không tự đổi thời điểm trước 06 giờ thành 06 giờ.
- **V3 · Kiểm tra.** Tóm tắt xe, thời điểm, chỉ số và câu trả lời. Nêu số câu bắt buộc còn trống, đặt liên kết tới từng câu. **Sửa câu trả lời** quay về đúng ô. Trường hợp bỏ trống, dùng **Gửi kèm cảnh báo** sau khi người ghi đã thấy cảnh báo. Thiếu dòng, null và toàn khoảng trắng đều cảnh báo. Chuỗi “0” có giá trị. Không tự điền câu tùy chọn. Nếu không còn cảnh báo thì dùng **Gửi Checklist**.
- **V4 · Chờ kết quả.** Khóa nút gửi và bản đang gửi. Chưa có phản hồi thì hiện “Chưa rõ máy chủ đã nhận lượt này”. Trong cùng phiên và trang còn mở, **Gửi lại đúng lượt** giữ nội dung và khóa, kiểm lại quyền. Không tự gửi khi có mạng. Nếu chưa gửi yêu cầu nào, hiện “Chưa gửi” và giữ các ô trong trang. Không hứa khôi phục sau khi đóng trang. Không dùng hàng đợi báo hỏng hoặc tự áp hạn 24 giờ.
- **V5 · Biên nhận.** Hiện “Đã nhận lượt S1” cùng bất thường của chính lượt đó. Khi chưa có kết quả tính giờ, ghi “Chưa có kết quả tính giờ”. Không suy ra đã tính từ danh sách lỗi rỗng. **Xem lượt vừa ghi** chỉ đọc đúng mẫu tại lúc ghi, phải còn quyền. Không cho xem các lượt của đồng nghiệp, chi tiết đối soát hoặc tổng giờ của đơn vị.

## 2. Quản lý · Cấu hình, đối soát và chốt

Ở màn hình rộng, danh sách xe và trạng thái ở trái, chi tiết xe ở phải. Ở màn hình hẹp, chọn một xe để mở chi tiết, quay lại giữ ngày và bộ lọc nếu còn quyền. Có ba mục **Mẫu và nguồn**, **Cần đối soát**, **Kỳ giờ máy**. Mỗi lần đổi xe, bỏ chọn quyết định cũ và nạp lại phiên bản. Không suy ra không còn bất thường khi tải lỗi.

| Màn hình | Thông tin phải thấy | Hành động và kết quả |
|---|---|---|
| Q1 · Mẫu | Mã, phiên bản, câu hỏi, thứ tự, cờ bắt buộc và ngày hiệu lực | Xem trước thay đổi, nhập lý do, **Công bố bản mới**. Giữ nguyên lượt đã ghi bằng bản cũ. |
| Q2 · Nguồn | Xe, nguồn hiện tại, thời điểm bắt đầu và kết thúc, phiên bản lịch | Chọn nguồn, giờ hiệu lực và lý do. Xem lại hai khoảng liền nhau trước **Xác nhận đổi nguồn**. Đúng 08 giờ dùng nguồn mới trong K03. Nếu bản cũ bị thay thế thì tải lại, không gửi đè. |
| Q3 · Chỉ số trùng thời điểm | Mọi mã lượt, nguồn, thời điểm ghi và nhận, chỉ số và kỳ bị ảnh hưởng. Không sắp thứ tự nhận thành thứ tự ưu tiên. | Không chọn sẵn. Chọn một lượt hoặc **Loại tất cả khỏi phép tính**, ghi lý do và xác nhận. Giữ bản gốc. Chưa xử lý thì ngừng tính từ mốc tranh chấp. |
| Q4 · Đồng hồ | Phân biệt thiếu mốc đầu, giảm chỉ số và thay đồng hồ. Hiện chỉ số trước, hiện tại, giờ đã xác nhận nếu có. | Khi thay đồng hồ, nhập giờ đã chạy, chỉ số mới và lý do. **Xác nhận đồng hồ**. Không tự gỡ cảnh báo khi nhận số cao hơn. Không che hạn tháng. Thiếu đầu không tự gán là thay đồng hồ. |
| Q5 · Kỳ giờ máy | Mốc đầu và cuối thực tế, số giờ, trạng thái mở hoặc đã chốt, cảnh báo. Đúng 25,000 giờ không báo, 25,001 giờ phải báo. | **Chốt kỳ** chỉ dùng cho kỳ mở có số liệu và đã xử lý hết bất thường liên quan. Xác nhận lại xe, ngày và số giờ. Sau khi thành công hiển thị người và thời điểm chốt. Không tự chốt khi sang ngày. |
| Q6 · Duyệt chênh lệch | Căn cứ, phiên bản, kỳ cũ, kỳ dự kiến và ảnh hưởng lên tổng. Giữ lịch sử thay đổi kỳ mở. | **Duyệt điều chỉnh** hoặc **Bác đề nghị** đều cần lý do. Không chọn sẵn. Không trộn với thao tác chốt lần đầu. Chỉ cập nhật sau phản hồi và tải lại dữ liệu cùng xe. |

### Q6 · Hai lượt đến muộn

~~~text
001 · Kỳ giờ máy                  01–03/01/2027
Cần đối soát · Hai kỳ dùng mốc khác nhau

Kỳ              Đang dùng          Đề nghị P2
01–02  Đã chốt  10,000 giờ · R2    8,000 giờ · R5
02–03  Đang mở  17,000 giờ · R5    Giữ nguyên

Tổng            Chờ đối soát
Lý do           [                             ]
[Bác đề nghị]   [Duyệt điều chỉnh]
~~~

Trong [mẫu K06b](B7_K06B.json), R2 là cuối kỳ chốt, R5 là đầu kỳ mở. Trước khi có R5, P1 đề nghị 9 giờ. Sau khi có R5, P1 hết hiệu lực. Nếu người dùng đang xem P1 thì khóa quyết định khi nhận thông báo cũ, yêu cầu **Tải lại** và không chuyển lựa chọn sang P2. Duyệt P2 đúng phiên bản cho 8 + 17 = 25 giờ. Gửi lại cùng khóa không cộng lần nữa. Bác P2 giữ 10 và 17 giờ cùng cảnh báo, bỏ nút duyệt P2. Tổng bị ảnh hưởng tiếp tục ẩn dù không còn đề nghị chờ. Không hiện 0 hoặc 27. Các tổng không liên quan vẫn hiện.

## 3. Bảng đối chiếu 31 ví dụ

Mỗi mã trong cột cuối trỏ tới id của [bộ mẫu](B7_CHECKLIST_API.json). Các dòng lỗi do sai vai trò hoặc dữ liệu không hợp lệ cũng cần thử bằng yêu cầu trực tiếp dù màn hình không cho tạo yêu cầu đó.

| Màn hình | Thao tác | Trạng thái hoặc phản hồi cần thấy | Mã ví dụ |
|---|---|---|---|
| V2 | form | Mở đúng F bản 1 và hai câu | load |
| V5 | submit | Nhận một mã S1, gửi lại vẫn S1 | accept, retry |
| V4 | submit | Khóa cũ khác nội dung, dừng gửi và yêu cầu đối soát | changed |
| V4 | submit | Xe không còn thuộc phạm vi, bỏ dữ liệu xe khỏi trang | lostAccess |
| Q1 | submit | Không có nút ghi thay, yêu cầu trực tiếp bị từ chối | proxy |
| V5 | view | Đọc đúng lượt của mình, giữ “0” | read |
| Q3 | view | Không tiết lộ lượt khác đơn vị | crossSite |
| Q1 | publish | Hiện bản 2 sau khi công bố | publish |
| V5 | submit | Nhận lượt có cảnh báo Q1, không kết luận đã tính | blank0, blank1, blank2 |
| V3 | submit | Chưa ghi, tải lại đúng mẫu, không tự đổi phiên bản | unknown, unknownForm |
| Q2 | source | Xác nhận phiên bản 5 hoặc yêu cầu tải lại khi tranh ghi | switch, race |
| V4 | submit | Nguồn đổi, ngừng gửi và nạp lại cấu hình | staleSource |
| Q2 | source | Đặt tiêu điểm ô lý do, chưa ghi | noReason |
| Q3 | issues | Hai ứng viên A và B, chưa chọn | list |
| Q3 | resolve | Hai nhánh riêng cho 11 và 13 giờ | SELECT, EXCLUDE_ALL |
| Q4 | meter | Đã xác nhận 7 giờ, chỉ số mới 6 | confirm |
| Q5 | periods | Hiện đúng cảnh báo vượt ngưỡng | limit0, limit1 |
| Q5 | lock | Đã chốt hoặc vẫn mở và nêu lý do chặn | lock, blocked |
| Q6 | periods | Ẩn tổng bị ảnh hưởng, đề nghị P2 bản 1 | mixed |
| Q6 | decide | P1 cũ, không thay đổi dữ liệu | stale |
| Q6 | decide | Hai lần phản hồi cùng P2 đã duyệt, tổng 25 giờ | approve, repeat |
| Q6 | decide | P2 bị bác, vẫn cần đối soát | reject |

## 4. Trạng thái chung và điều kiện kiểm tra sau này

- Kiểm quyền theo [88 ô dự kiến](B7_CHECKLIST_API.md) cả khi đổi xe, mở lại, gửi lại hoặc phân công tạm vừa hết hạn. 401 yêu cầu đăng nhập lại. 403 báo thiếu quyền. 404 báo không tìm thấy trong phạm vi được phép. Xóa dữ liệu đã mất quyền khỏi màn hình, bộ nhớ trang và hộp thoại. Đăng xuất, đổi đơn vị hoặc đổi người không hiện lại dữ liệu trước. Không tự gửi yêu cầu cũ sau đăng nhập. Quyền chính còn hợp lệ vẫn có hiệu lực khi giao tạm hết hạn.
- Với xung đột phiên bản, tải lại trước khi quyết định lại. Với 409 do còn bất thường, mở đúng mục đối soát nếu còn quyền. Khi lưu thành công nhưng tải mới lỗi, giữ biên nhận và chỉ thử tải lại. Khi mất phản hồi ghi, dùng cơ chế phát lại có kiểm quyền như V4 cho cả quản lý. Không báo thành công nếu lỗi giữa giao dịch.
- Theo [B4](B4_PREVIEW.md), thử bố cục 390 và 1200 px, phóng to, điều hướng bằng bàn phím, không cuộn ngang toàn trang. Bảng so sánh ở màn hình hẹp chuyển thành từng kỳ có nhãn cũ và mới. Cảnh báo có chữ, không chỉ dùng màu. Đọc thông báo trạng thái bằng trình đọc màn hình. Lỗi đưa tiêu điểm đến trường cần sửa. Escape hủy hộp thoại trước khi gửi, trả tiêu điểm về nút đã mở. Không coi đóng hộp thoại là hủy giao dịch đã gửi.

## 5. Dữ liệu cần đọc để hiển thị đúng

[Tám ví dụ bổ sung](B7_SCREEN_FIELDS.json) là phần trích của phản hồi thành công dự kiến. Không thêm đường dẫn hay mở rộng đối tượng được xem. Các mẫu độc lập, trừ Q4 và Q5 cùng minh họa M1, hai mẫu Q6 minh họa trước và sau bác P2. Giá trị giao diện phải lấy từ dữ liệu người đang đăng nhập được phép đọc.

| Dữ liệu đọc | Phạm vi và xử lý khi thiếu |
|---|---|
| form | Người vận hành chỉ thấy mẫu, phiên bản nguồn, loại nguồn và khả năng gửi trên xe được giao. Chỉ cho gửi khi nguồn nội bộ, đúng phiên bản và canSubmit đúng. Quản lý có thêm khoảng hiệu lực, người đổi, thời điểm ghi, thời điểm hiệu lực, nguồn trước và sau, lý do. Không có quyền gửi thay. |
| view | Chỉ lượt được phép xem. calculation nhận PENDING, HELD hoặc CALCULATED cho chờ tính, chờ đối soát hoặc đã tính. Nếu thiếu thì báo chưa có kết quả. Người vận hành chỉ thấy cảnh báo của lượt mình, không nhận dữ liệu ứng viên hoặc quyết định của người khác. |
| issues | Quản lý xem mã, phiên bản, kỳ bị ảnh hưởng và loại bất thường. Nhóm xung đột hiển thị thời điểm chung và từng ứng viên kèm nguồn, giờ nhận. Với đồng hồ hiển thị chỉ số trước, lúc thay, hiện tại và giờ đã xác nhận nếu có. Giá trị null để trống kèm chú thích chưa xác nhận. |
| periods | Quản lý xem kỳ, phiên bản, mốc, số giờ, cờ cho chốt và lý do chặn. Mỗi mã mốc phải tra được thời điểm và chỉ số từ cùng phản hồi, theo các giá trị R1–R5 trong mẫu K06b. Kỳ đã chốt cần người và thời điểm chốt. Phần lịch sử đề nghị ghi trạng thái, người quyết định, thời điểm và lý do nếu đã có quyết định. |
| periods khi có chênh lệch | Chỉ cho duyệt hoặc bác khi canDecide đúng, có mã và phiên bản đề nghị đang chờ, đủ căn cứ cũ và mới. Khi không có đề nghị chờ, vẫn dùng needsReconciliation để hiện cảnh báo. Thiếu mốc hoặc sai phiên bản phải tải lại. Không tự tính tổng từ các dòng. |

Các cờ hiển thị không thay kiểm tra quyền tại máy chủ. Nếu phản hồi thiếu thông tin hoặc trả về cho xe hoặc phiên đã đổi, không cho thực hiện quyết định từ dữ liệu đó. Khi thử sau này phải kiểm tra cả dữ liệu trả về, không chỉ kiểm tra phần nhìn thấy.

Nhóm tích hợp giữ phần còn lại. Đây là tiêu chí đề xuất cho K01–K09 và K06b, chưa xác minh trên ứng dụng. B6 P01–P04 vẫn chờ quyền thiết bị và mạng riêng.