# Quản lý bảo trì phương tiện, thiết bị · V2

V2 theo dõi một phiếu từ lúc người vận hành báo hỏng đến khi quản lý giao việc, kỹ thuật viên hoàn tất và đơn vị tra lại lịch sử của xe.

[Tiến độ hiện tại](CVF_SESSION/ROADMAP_PROGRESS.md) · [Lộ trình V2](docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Danh mục tài liệu](docs/INDEX.md)

![Người vận hành gửi ảnh báo hỏng, quản lý phân công, kỹ thuật viên sửa và đóng phiếu. Quản lý tra cứu lịch sử. Giao diện web kết nối với cơ sở dữ liệu qua API.](docs/images/overview.svg)

## Chạy ứng dụng trên máy này

Ứng dụng dùng dữ liệu mẫu và chỉ mở được trên chính máy đang chạy. Cần Node 24 và Docker Desktop.

1. Cài một lần khi có mạng, từ thư mục gốc V2: `npm ci --prefix platform/b3` rồi `npm ci --prefix platform/b3/web/qr`.
2. Mở Docker Desktop và đợi sẵn sàng.
3. Chạy `node scripts/app/app.mjs`. Màn hình lệnh hiện bảng tài khoản mẫu, cũng lưu tại `platform/b3/.runtime/a00000000001/tai-khoan-mau.txt`.
4. Mở http://127.0.0.1:8480/ và đăng nhập tại địa điểm **A**. **A-NV11** báo hỏng rồi gửi, **A-M** xem Tổng quan rồi giao việc cho **A-NV13**, **A-NV13** ghi việc và đóng phiếu, **A-NV11** xem kết quả trong Phiếu của tôi.
   - **Checklist và Giờ máy**: **A-NV11** ghi giờ máy trong mục Checklist. **A-M** xem lượt, đối soát và chốt kỳ trong mục Giờ máy. [Kết quả và giới hạn](docs/reviews/B7/app/STAGE2_RESULT.md)
   - **Báo cáo**: **A-M** chọn khoảng ngày, xem báo cáo rồi tạo tệp Excel. Báo cáo một năm cho 200 xe mất khoảng 4 giây khi máy cắm điện, có thể tới 14 giây khi dùng pin. [Kết quả và giới hạn](docs/reviews/B8/RESULT.md)
5. Dừng bằng Ctrl+C hoặc `node scripts/app/app.mjs stop`. Dữ liệu được giữ cho lần sau.

Giữ nguyên thư mục `platform/b3/.runtime/a00000000001` vì ảnh và mật khẩu nằm ở đó. [Kết quả và giới hạn](docs/reviews/B6/usable/STAGE3_RESULT.md)

### Sao lưu và khôi phục

- Sao lưu, kể cả khi ứng dụng đang mở: `node scripts/app/app.mjs backup`. Bản sao nằm trong thư mục `sao-luu`. Muốn để nơi khác thì thêm đường dẫn thư mục ở cuối lệnh, ví dụ `node scripts/app/app.mjs backup "E:\Sao luu thiet bi"`.
- Bản sao chứa mật khẩu và ảnh, không được mã hóa. Hãy chép sang ổ khác và giữ kín.
- Khôi phục: chạy `node scripts/app/app.mjs stop`, rồi `node scripts/app/app.mjs restore "<thư mục bản sao>"`. Mọi người phải đăng nhập lại. Việc làm sau thời điểm của bản sao không có trong dữ liệu khôi phục.
- Chỉ khôi phục bản sao do chính bạn tạo. Bản do người khác sửa có thể gây hại.
- Dữ liệu trước khôi phục được giữ trên máy này. Ghi lại dòng "Muốn quay lại" trên màn hình. Phần giữ lại này không thay cho bản sao lưu.
- Nếu bị ngắt giữa chừng, chạy lại lệnh hoặc mở ứng dụng. Máy tự làm nốt hoặc bỏ phần dở.
- Một địa chỉ nhập sai mật khẩu 100 lần trong 15 phút thì bị dừng đăng nhập 5 phút. [Kết quả và giới hạn](docs/reviews/B6/safeguard/RESULT.md)

Chạy toàn bộ bài thử: `python -B tests/run_all.py --jobs 3`, khoảng 35 phút. Để máy cắm điện vì có bài đo thời gian.

## Tiến độ sửa chữa và Checklist

[Phụ lục lộ trình 1.1](docs/roadmaps/V2_B7_LOCAL_SEQUENCE.md) cho phép thử riêng từng phần Checklist trên dữ liệu tự tạo trong khi chờ thiết bị B6. Các điều kiện nghiệm thu giữ nguyên.

- [B6 đã thử trên máy](docs/reviews/B6/LOCAL_COVERAGE.md) với hai hồ sơ Chrome. Bốn ca P01–P04 còn chờ điện thoại thử và mạng riêng.
- [B7 đã thử riêng phép tính giờ](docs/reviews/B7/hours/RESULT.md). [Thiết kế Checklist](docs/specs/B7_CHECKLIST_DESIGN.md) dành cho người vận hành ghi lượt và quản lý đối soát. Màn hình đã có trong ứng dụng, mục Checklist và Giờ máy.
- [Quy tắc chốt giờ máy](docs/specs/B7_CHECKLIST_DATA.md) và [mẫu hai lượt muộn](docs/specs/B7_K06B.json) minh họa khi nào cần ẩn tổng và đối soát lại.
- [Bảng quyền Checklist](docs/specs/B7_CHECKLIST_API.md) và [31 ví dụ giao tiếp](docs/specs/B7_CHECKLIST_API.json) mô tả quyền theo xe, gửi lại và duyệt điều chỉnh.
- [Bản vẽ màn hình Checklist](docs/specs/B7_CHECKLIST_SCREENS.md) mô tả cách ghi một lượt, xử lý chỉ số bất thường và xem hai kỳ lệch mốc. Đây là tài liệu thiết kế.

## Thử Checklist độc lập

[Một đầu nhận và ghi trọn kỳ](docs/reviews/B7/intake/RESULT.md) · [Rà độc lập](docs/reviews/B7/intake/REVIEW.md)

[Mốc thay đồng hồ trong kỳ](docs/reviews/B7/meter/RESULT.md) · [Rà độc lập](docs/reviews/B7/meter/REVIEW.md)

[Quyết định xung đột và kỳ chốt](docs/reviews/B7/resolution/RESULT.md) · [Rà độc lập](docs/reviews/B7/resolution/REVIEW.md)

[Chỉ số kèm lượt Checklist](docs/reviews/B7/link/RESULT.md) · [Rà độc lập](docs/reviews/B7/link/REVIEW.md)

[Xử lý xung đột và bảng đối chiếu K01–K09](docs/reviews/B7/conflicts/RESULT.md) · [Rà độc lập](docs/reviews/B7/conflicts/REVIEW.md)

[Lượt đến muộn và kỳ chốt](docs/reviews/B7/periods/RESULT.md) · [Rà độc lập](docs/reviews/B7/periods/REVIEW.md)

[Đổi người phụ trách và thay đồng hồ](docs/reviews/B7/handover/RESULT.md) · [Rà độc lập](docs/reviews/B7/handover/REVIEW.md)

[Lịch nguồn và phiên bản mẫu](docs/reviews/B7/sources/RESULT.md) · [Rà độc lập](docs/reviews/B7/sources/REVIEW.md)

1. Từ thư mục gốc V2 với Node 24.19.0, chạy `node --test tests/b7/*.test.mjs`.
2. Kiểm tra 95 ca đạt và 0 lỗi. Bộ thử dùng dữ liệu mẫu, không cần máy chủ hoặc cơ sở dữ liệu.

## Thử bàn giao phiếu qua hai hồ sơ Chrome

1. Dừng các lượt thử khác. Từ thư mục gốc V2 trên máy thử đã chuẩn bị, chạy `python -B tests/b5/device_lab.py`.
2. Chờ dòng `G01-G04 two local profiles, one closed repair and one note OK`. Bài thử tự mở lại Chrome bảy lần với hai hồ sơ riêng, dùng xe và ảnh mẫu tại máy.

[Kết quả](docs/reviews/B6/device/RESULT.md) · [Kế hoạch thử điện thoại](docs/specs/B6_DEVICE.md) · [Đầu vào Checklist](docs/specs/B7_CHECKLIST_INPUTS.md)

## Thử hai phiên cùng xử lý phiếu và đổi người phụ trách xe

1. Dừng các lượt thử khác. Trên máy thử đã chuẩn bị, chạy `python -B tests/b5/conflict_lab.py` từ thư mục gốc V2.
2. Chờ dòng bắt đầu bằng `G09-G12` và kết thúc bằng `45 min, isolated resolution OK`. Kỹ thuật viên và nội dung được ghi có thể khác giữa các lượt. Chỉ một phân công và một lần đóng được chấp nhận.

[Ca thử](docs/specs/B6_CONFLICT.md) · [Kết quả trên hai hồ sơ Chrome](docs/reviews/B6/conflict/RESULT.md)

## Thử bàn giao phiếu kế hoạch gắn lịch bảo dưỡng

1. Trên máy thử đã chuẩn bị, dừng các lượt thử khác và chạy `python -B tests/b5/linked_lab.py` từ thư mục gốc V2.
2. Chờ dòng `G05-G08 planned repair, linked service and isolated overhaul OK`. Bài thử tự mở Chrome bốn lần trên cùng máy. Sau khi đóng phiếu, kỳ bảo dưỡng mới phải tính từ ngày hoàn tất và lịch đại tu phải giữ nguyên.

[Ca thử](docs/specs/B6_LINKED.md) · [Kết quả đối chiếu](docs/reviews/B6/linked/RESULT.md)

## Xem lịch sử xe và thời gian dừng theo phiếu

1. Trong lượt thử sửa chữa bên dưới, đăng nhập bằng **A-M**, mở một phiếu và chọn **Xem lịch sử sửa chữa**.
2. Xem các lần mở, phân công và hoàn thành theo giờ Việt Nam. Mỗi dòng có mã người thao tác và tên hiện tại nếu danh mục có tên.
3. Chọn **Ngày tính thời gian dừng** để xem số phút trong ngày. Chọn **Tất cả các ngày** để trở về tổng. Khoảng thời gian chồng nhau chỉ tính một lần. Phiếu đang mở được đếm riêng.

Nếu hai phiên cùng phân công, phiên dùng dữ liệu cũ phải bấm **Tải lại** để xem kết quả đã ghi. Để [kiểm tra tự động](docs/reviews/B6/history/RESULT.md), dừng lượt khác rồi chạy `python -B tests/b5/history_lab.py`. Dòng `F10-F13 stale assignment, scoped history, 420/240/180 min and logs OK` xác nhận bài thử đạt.

## Kiểm tra giờ đóng phiếu

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/close_time_lab.py`. Bài thử dùng thời gian riêng của dịch vụ mẫu.
2. Chờ dòng `F08-F09 0 and +1 ms, replay, linked completion and logs OK`. [Báo cáo B6](docs/reviews/B6/close_time/RESULT.md) ghi kết quả kiểm tra phiếu sửa chữa và lịch bảo dưỡng liên kết.

Nếu trang báo **Giờ đóng trước giờ mở phiếu**, phiếu chưa hoàn thành. Nhờ quản lý kiểm tra giờ máy chủ rồi bấm **Tải lại** để xem trạng thái hiện tại.

## Kiểm tra nháp tạo từ V2 phiên bản cũ

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/legacy_lab.py`. Kho Git trên máy cần có phiên bản `ca23255`.
2. Chờ dòng `D21-D24 four unique reports, attachments, actors and logs OK`. Bài thử tự tạo bốn nháp bằng giao diện cũ, mở lại bằng bản hiện tại, gửi lại và kiểm tra trường hợp xe đã đổi người.

Hai phiên bản dùng chung trình duyệt và địa chỉ máy chủ thử. Giao diện cũ vẫn ghi **Cần đối soát** cho bản đã xử lý và khóa gửi lại. Xem kết quả trong mục **Đã đối soát** của bản hiện tại. [Chi tiết thử tương thích](docs/reviews/B6/legacy/RESULT.md).

## Ghi kết quả đối soát nháp

1. Trong bản thử hàng đợi bên dưới, mở một nháp có trạng thái **Cần đối soát**. Kiểm tra xe và nội dung với quản lý rồi chọn **Ghi kết quả đối soát**.
2. Nhập lý do và mã phiếu nếu có. Mã này do người tạo tự ghi, hệ thống chưa xác minh. Chọn **Quay lại** nếu chưa chắc chắn.
3. Khi có mạng, chọn **Xác nhận đã đối soát**. Bản lưu chuyển sang mục **Đã đối soát**. Chỉ người tạo đăng nhập đúng đơn vị trên cùng trình duyệt mới xem lại được trong lượt thử. Không thể sửa, gửi lại hoặc hủy từ mục này.

Để thử tự động, dừng lượt khác rồi chạy `python -B tests/b5/resolution_lab.py`. Dòng `D17-D20 two local resolutions, no submissions, owner and logs OK` xác nhận [hai bản lưu thử](docs/reviews/B6/resolution/RESULT.md). Kết quả nằm trên trình duyệt, chưa đồng bộ sang thiết bị khác. Khi dừng máy chủ thử, khóa của lượt đó không còn dùng được.

## Kiểm tra nháp khi xe đổi người phụ trách

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/reconnect_lab.py`.
2. Chờ dòng `D13-D16 one report, two unattached photos, owner and logs OK`. Chrome tự thử trên bốn nháp, trong đó có hai trường hợp mất phản hồi sau khi máy chủ đã ghi.

Khi thấy **Cần đối soát**, đọc thông báo trên từng nháp. Nếu phiếu có thể đã được ghi, nhờ quản lý kiểm tra lịch sử xe trước khi lập lại. Người mới nhận xe không xem được nháp của người cũ. Xem [kết quả từng trường hợp](docs/reviews/B6/reconnect/RESULT.md).

## Kiểm tra mở lại trang khi mất kết nối

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/shell_lab.py`.
2. Chờ dòng `D09-D12 restart, login, owner isolation and log check OK`. Bài thử tự mở Chrome ở chế độ ẩn, dừng rồi khởi động lại máy chủ thử. Không cần ngắt mạng máy tính.

Sau lần mở có mạng, nếu tải lại trang sửa chữa lúc máy chủ mất kết nối, bản thử chỉ hiện hướng dẫn và **Thử lại**. Khi kết nối trở lại, người tạo phải đăng nhập đúng đơn vị để mở nháp. Tính năng này chỉ bật trong [lượt thử riêng](docs/reviews/B6/shell/RESULT.md).

## Thử báo hỏng, giao việc và hoàn thành trên cùng trang

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/queue_lab.py --only serve`. Mở địa chỉ kết thúc bằng `/flow/index.html`. Dùng đơn vị **A** và các mật khẩu mẫu hiện trong PowerShell.
2. Đăng nhập bằng **A-NV01**. Với xe **001**, nhập mô tả, chọn **Tạo ảnh mẫu** rồi **Lưu nháp**. Chọn **Gửi phiếu** khi có mạng. Nếu chưa rõ kết quả, chọn **Gửi lại** trên chính phiếu đó. Đăng xuất sau khi gửi thành công.
3. Dùng **A-M** mở phiếu, chọn **A-NV03**, bấm **Phân công** rồi đăng xuất.
4. Dùng **A-NV03** mở phiếu, nhập nhật ký, chọn **Lưu nhật ký**. Nhập nội dung xử lý, chọn **Hoàn thành** rồi đăng xuất.
5. Dùng **A-M** mở phiếu và xem lịch sử sửa chữa. Đăng xuất và nhấn `Ctrl+C` trong PowerShell để dừng.

Hai trang `/flow` và `/offline` dùng chung danh sách chờ trên cùng trình duyệt và địa chỉ máy chủ trong lượt thử. Sau khi tải lại, cần có mạng để đăng nhập đúng tài khoản và đơn vị. Khi phân công hoặc hoàn thành mà chưa rõ kết quả, giữ trang để gửi lại. Nếu đã thoát, kiểm tra trạng thái phiếu trước khi thao tác tiếp. Khi máy chủ đã xác nhận nhưng danh sách chưa cập nhật, chỉ cần bấm **Tải lại**.

## Thử lưu nháp báo hỏng khi mạng yếu

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/offline_lab.py --only serve`. Mở địa chỉ có đuôi `/offline/index.html` và đăng nhập tại **A** bằng **A-NV01** với mật khẩu mẫu in trong PowerShell.
2. Chọn xe **001**, nhập mô tả, chọn **Tạo ảnh mẫu** rồi **Lưu nháp**. Chờ thông báo đã lưu trên máy. Tạo thêm một nháp để thử **Hủy nháp** và **Xác nhận hủy**.
3. Đăng xuất rồi đăng nhập bằng **A-NV02**. Danh sách của tài khoản này không có nháp vừa lưu. Đăng xuất, tải lại trang và đăng nhập lại bằng **A-NV01** trên cùng trình duyệt.
4. Trong **Danh sách chờ**, chọn **Gửi phiếu**. Nếu chưa rõ kết quả, chọn **Gửi lại** trên chính phiếu đó khi có mạng. Khi thấy **Cần đối soát**, giữ bản lưu để kiểm tra với quản lý.
5. Đăng xuất và nhấn `Ctrl+C` trong PowerShell để dừng lượt thử.

Trang đã mở có thể lưu nháp khi mất mạng. Tải lại trang hoặc đăng xuất thì cần mạng để đăng nhập lại. Máy chủ thử và khóa mở nháp chỉ tồn tại trong lượt chạy này. Không dùng dữ liệu thật.

## Thử tạo lịch theo nhóm xe

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/batch_lab.py --only serve`. Mở địa chỉ có đuôi `/batch/index.html` rồi đăng nhập tại **A** bằng **A-M** và mật khẩu mẫu in trong PowerShell.
2. Chọn nhóm **N01**, nhập phân hệ **Động cơ**, loại **Bảo dưỡng**, nội dung công việc, chu kỳ **1 tháng** và **100 giờ**. Ghi lý do rồi chọn **Lưu mẫu**.
3. Ghi lý do tạo lịch. Chọn **Thêm dòng** để có hai dòng. Nhập mã **001** cho cả hai, ngày hoàn tất **02/11/2026**, chỉ số hoàn tất **20** và chỉ số hiện tại **80**. Chọn **Xem trước**. Khi mã xe trùng, nút xác nhận bị khóa và chưa có lịch nào được ghi.
4. Sửa mã dòng hai thành **XN-02**, chọn **Xem trước** rồi **Xác nhận tạo lịch**. Cả hai xe có mốc giờ tiếp theo là **120**.
5. Đổi chu kỳ mẫu thành **125 giờ**, ghi lý do mới và chọn **Lưu mẫu**. Hai lịch vừa tạo vẫn giữ chu kỳ **100 giờ**. Đăng xuất và nhấn `Ctrl+C` trong PowerShell để dừng lượt thử.

Bảng thử nhận tối đa 50 dòng mỗi lần cho một mẫu. Khi một dòng có lỗi, sửa hoặc bỏ dòng đó rồi xem trước lại. Nếu mẫu thay đổi trong lúc nhập, cần tải lại và xem trước bằng mẫu mới.

## Thử lịch bảo dưỡng và đại tu

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/cycle_lab.py --only serve`. Mở địa chỉ kết thúc bằng `/cycle/index.html`. Lượt thử dùng ngày **02/12/2026** và có sẵn một phiếu kế hoạch đã giao cho **A-NV03**.
2. Đăng nhập tại **A** bằng **A-M** và mật khẩu mẫu in trong PowerShell. Chọn xe **001**, phân hệ **Động cơ**, loại **Bảo dưỡng**. Nhập nội dung, chu kỳ **1 tháng** và **100 giờ**, ngày hoàn tất **01/11/2026**, chỉ số khi hoàn tất **100**, chỉ số hiện tại **200**. Ghi lý do rồi chọn **Tạo lịch**. Cả hai mốc đều đã đến hạn.
3. Ở phần cập nhật, nhập chỉ số **5**, đánh dấu **Đồng hồ đã thay**, ghi lý do và chọn **Ghi chỉ số**. Cảnh báo theo ngày vẫn hiện. Nhập lại **5** cùng **100** giờ đã chạy trong kỳ, ghi lý do rồi chọn **Xác nhận giờ**.
4. Đặt chu kỳ mới là **1 tháng** và **120 giờ**, ghi lý do và chọn **Điều chỉnh chu kỳ**. Mốc giờ tiếp theo là **25**. Chọn phiếu đã phân công, ghi lý do rồi chọn **Gắn phiếu**. Lịch sẽ khóa phần điều chỉnh đến khi phiếu hoàn tất.
5. Xem **Lịch sử thay đổi**, đăng xuất và nhấn `Ctrl+C` trong PowerShell để dừng lượt thử.

Mỗi xe tại một đơn vị có thể có một lịch bảo dưỡng và một lịch đại tu cho cùng phân hệ. Hoàn tất phiếu chỉ tính lại kỳ cho lịch đã gắn. Nếu phiếu không có chỉ số giờ lúc hoàn tất, quản lý cần xác nhận phần giờ.

## Thử lập kế hoạch và gia hạn phiếu

1. Dừng lượt thử khác. Trong môi trường B6 bên dưới, chạy `python -B tests/b5/plan_lab.py --only serve` tại thư mục V2. Mở địa chỉ kết thúc bằng `/plan/index.html` trong PowerShell.
2. Đăng nhập tại **A** bằng **A-M** và mật khẩu mẫu vừa hiện. Chọn xe **001**, nhập nội dung công việc, hạn trong tương lai theo giờ Việt Nam và lý do. Bấm **Lập phiếu**.
3. Chọn **A-NV03** rồi bấm **Phân công**. Ghi lý do và bấm **Chuyển sang đột xuất**. Nhập lý do lần nữa rồi bấm **Chuyển sang kế hoạch**. Mã phiếu, người phụ trách và hạn vẫn giữ nguyên.
4. Nhập lý do cùng **Hạn mới khi gia hạn** muộn hơn hạn cũ, bấm **Gia hạn**. Trong **Lịch sử thay đổi**, kiểm tra bốn dòng gồm lần lập, hai lần chuyển loại và lần gia hạn.
5. Bấm **Đăng xuất** và nhấn `Ctrl+C` tại PowerShell để dừng lượt thử.

## Thử nhật ký và hoàn thành nhiều phiếu

Dùng môi trường B6 bên dưới. Mỗi lượt thử tạo năm phiếu mẫu riêng cho xe **001**. Bốn phiếu đã giao cho kỹ thuật viên và một phiếu còn chờ phân công.

1. Dừng bản thử khác, chạy `python -B tests/b5/journal_lab.py --only serve` tại thư mục V2 và mở địa chỉ có đuôi `/flow/index.html` trong PowerShell.
2. Đăng nhập tại **A** với **A-M** và mật khẩu được in riêng cho lượt thử. Chọn **Còn tồn đọng** để xem phiếu cũ trước. Đăng xuất.
3. Dùng **A-NV03**, mở **Việc 1**, nhập nội dung nhật ký và chọn **Lưu nhật ký**. Đánh dấu **Chọn** ở **Việc 1** và **Việc 2**, ghi nội dung xử lý riêng cho từng phiếu rồi chọn **Hoàn thành các phiếu đã chọn**.
4. Xem kết quả từng phiếu. Nếu mất phản hồi, giữ trang và chọn **Gửi lại phần chưa rõ**. Chọn **Tất cả** để xem lại phiếu đã đóng. Dừng bằng Ctrl+C.

[Kết quả thử và giới hạn](docs/reviews/B6/journal/RESULT.md) gồm cả phép tính hạn bảo dưỡng và gia hạn. Hai phép tính này chưa nối vào màn hình lập kế hoạch.

## Thử quy trình sửa chữa B6 tại máy

Phần này dùng React, NestJS và PostgreSQL với dữ liệu tự tạo. Chuẩn bị môi trường B3 và các gói Python đọc Excel như hướng dẫn bên dưới. Dừng các bản thử khác trước khi chạy. [Xem kết quả và giới hạn](docs/reviews/B6/RESULT.md).

1. Mở PowerShell ở thư mục V2 và chạy `python -B tests/b5/flow_lab.py --only serve`. Mở địa chỉ kết thúc bằng `/flow/index.html`. Dùng địa điểm **A** và mật khẩu riêng của từng tài khoản được in trong PowerShell.
2. Đăng nhập bằng **A-NV01**. Chọn xe **001**, nhập mô tả, chọn **Tạo ảnh mẫu** rồi **Gửi báo hỏng**. Đợi xác nhận và đăng xuất.
3. Đăng nhập bằng **A-M**, chọn phiếu vừa tạo, chọn **A-NV03** rồi **Phân công**. Đăng xuất.
4. Đăng nhập bằng **A-NV03**, chọn phiếu, nhập nội dung xử lý rồi chọn **Hoàn thành**. Đăng xuất.
5. Trở lại **A-M**. Xem số phiếu đã hoàn thành, chọn phiếu và mở **Xem lịch sử sửa chữa**. Khi không còn phiếu mở, xe vẫn cần kiểm tra trước khi vận hành. Nhấn Ctrl+C trong PowerShell để dừng.

Nếu mất phản hồi lúc gửi báo hỏng, giữ nguyên trang và chọn **Gửi lại**. Bản thử giữ nội dung trong phiên đang mở. Tải lại trang hoặc đăng xuất sẽ mất bản nháp.

## Xem thử trong trình duyệt

[Ảnh máy tính](docs/reviews/B4/home-1366.png) · [Ảnh màn hình nhỏ](docs/reviews/B4/home-390.png) · [Kết quả kiểm tra giao diện](docs/reviews/B4/RESULT.md)

1. Mở [B4_PREVIEW.html](docs/specs/B4_PREVIEW.html) trên máy bằng trình duyệt. Nếu đang xem trên GitHub, tải riêng tệp HTML rồi mở tệp đã tải.
2. Ở vai **Vận hành · An**, chọn **Phương tiện**, tìm **XN-01**, vào **Hồ sơ** rồi chọn **Báo hỏng xe này**. Nhập mô tả và gửi.
3. Đổi sang **Quản lý · Chi**, mở phiếu vừa tạo và chọn **Giao cho Duy**. Đổi sang **Kỹ thuật · Duy**, mở phiếu, ghi việc đã làm rồi đóng. Vào lại hồ sơ để xem lịch sử.

Chọn **Mất mạng** ở cuối trang để thử giữ nháp. Đổi về **Bình thường** rồi mở lại đúng xe bằng cùng người dùng. Nháp và phiếu chỉ ở trong bộ nhớ của trang. Tải lại sẽ đưa mẫu về ban đầu. Có thể mở [bản mô phỏng B0](docs/specs/B0_PREVIEW.html) để xem riêng bảy tình huống theo từng bước.

Mẫu B4 ở trên chạy độc lập. Bộ thử B2 dùng Python và SQLite. Để thử lưu phiếu thật vào PostgreSQL với dữ liệu tự tạo, dùng màn hình B3 dưới đây.

## Thử web kết nối cơ sở dữ liệu tại máy

Đã thử trên Windows với Docker Desktop chạy Linux, Node 24, npm 11 và Python 3.13 có jsonschema. Xem [kết quả và giới hạn](docs/reviews/B3/RESULT.md). Chỉ dùng nội dung tự tạo. Mỗi lần chạy có cơ sở dữ liệu riêng.

1. Mở PowerShell ở thư mục gốc V2. Chạy `npm.cmd ci --prefix platform/b3 --ignore-scripts --no-audit --no-fund` rồi `python -B tests/b3/run.py --serve`.
2. Mở địa chỉ `http://127.0.0.1:…` in ngay trước dòng hướng dẫn dừng. Ở đơn vị A, dùng vai **Người vận hành**, nhập mô tả cho XN-01, chọn **Tạo ảnh thử** rồi **Gửi báo hỏng**.
3. Vẫn ở A, đổi sang **Quản lý**, chọn **Phân công xử lý**. Đổi sang **Kỹ thuật viên**, nhập nội dung xử lý và chọn **Hoàn thành phiếu**. Quay lại quản lý để xem số phiếu đã đóng. Đổi sang quản lý B để kiểm tra xe cùng mã có lịch sử riêng.
4. Nhấn Ctrl+C trong PowerShell để dừng và dọn cơ sở dữ liệu thử. Ảnh mẫu và nhật ký cục bộ còn trong `platform/b3/.runtime/`, được loại khỏi Git.

## Thử đăng nhập và giao xe tạm ở B5

B5 dùng cùng môi trường với B3 và tạo dữ liệu riêng cho mỗi lần chạy. Chỉ dùng tài khoản và ảnh mẫu trên máy. [Xem phạm vi kiểm tra](docs/reviews/B5/RESULT.md).

1. Chuẩn bị các gói bằng lệnh `npm.cmd ci` kèm các tham số ở bước 1 phía trên nếu chưa có. Dừng B3 rồi chạy `python -B tests/b5/run.py --serve` trong PowerShell.
2. Mở địa chỉ có đuôi `/identity.html` hiện trong cửa sổ đó. Nhập đơn vị **A**, tên **A-O** và mật khẩu ngẫu nhiên bên cạnh **A-O**. Chọn **Đăng nhập**.
3. Nhập mô tả, chọn **Tạo ảnh thử**, đợi tải xong rồi **Gửi báo hỏng**. Chọn **Đăng xuất**.
4. Đăng nhập lại bằng **A-M** để xem phiếu và giao xe **X** cho **A-O2** trong một khoảng thời gian có lý do. Tài khoản **A-D** chỉ quản trị tài khoản của A.
5. Nhấn Ctrl+C trong PowerShell để dừng. Mỗi lượt dùng mật khẩu mới. Không chia sẻ màn hình chứa mật khẩu.

## Thử danh mục, Excel và QR tại máy

Các bản thử dùng dữ liệu tự tạo. Bản [xem trước và tra QR](docs/reviews/B5/catalog/RESULT.md) và bản [xác nhận nhập](docs/reviews/B5/import/RESULT.md) tạo cơ sở dữ liệu riêng. Dừng lượt đang chạy trước khi mở lượt khác. Mã QR chỉ dùng được trong lượt đã tạo mã.

### Bàn giao xe giữa hai địa điểm

1. Dùng môi trường B3 và các gói Python ở phần nhập bên dưới. Chạy `python -B tests/b5/life_lab.py --only serve`. Mở địa chỉ kết thúc bằng `/life/index.html` được in trong PowerShell.
2. Đăng nhập tại **A** bằng **A-M** và mật khẩu của lượt thử. Chọn **001**, nhập lý do và tài khoản **A-NV02**, rồi chọn **Đổi người phụ trách**.
3. Nhập lý do mới, điền **B** vào ô địa điểm nhận và chọn **Đề nghị chuyển**. Đăng xuất.
4. Đăng nhập tại **B** bằng **B-M**. Nhập lý do và mã **B-001** vì B đã có xe **001**. Chọn **Xác nhận nhận xe**. Lịch sử tại A vẫn ở A.
5. Chọn **B-001**, nhập lý do và chọn **Đề nghị thanh lý**. Nhập lý do xác nhận rồi chọn **Xác nhận thanh lý**. Mở **Lịch sử sửa chữa** để xem các phiếu tại B. Nhấn Ctrl+C ở PowerShell để dừng.

[Kết quả bàn giao và phục hồi](docs/reviews/B5/life/RESULT.md) có hướng dẫn chạy lại tự động với cùng một ảnh QR qua các lần đổi nơi và thanh lý.

### Xác nhận nhập trên web

Dùng môi trường B3 ở trên cùng Python 3.13, openpyxl 3.1.5 và et_xmlfile 2.0.0. Chương trình tạo và đọc Excel trong bộ nhớ rồi chuyển năm bảng mẫu sang trang web. Trang này chưa nhận tệp Excel từ máy người dùng.

1. Chạy `python -B tests/b5/import_lab.py --only serve`. Mở địa chỉ có đuôi `/import/index.html` trong PowerShell. Đăng nhập địa điểm **C** với tên **C-M** và mật khẩu hiển thị cùng dòng.
2. Chọn **Thử mẫu có lỗi**. Xem lỗi ở bảng nhóm và thiết bị. Nút xác nhận bị khóa và số dòng đã lưu vẫn bằng 0.
3. Chọn **Xem trước mẫu**. Kiểm tra tám dòng trong năm bảng rồi chọn **Xác nhận nhập danh mục**. Kết quả gồm 1 nhóm, 1 loại hư hỏng, 2 nhân viên, 2 xe và 2 lượt phân công. Nhân viên chưa có tài khoản đăng nhập.
4. Đăng xuất rồi đăng nhập lại bằng **C-M** để xem số dòng đã lưu. Đổi sang địa điểm **A**, tài khoản **A-M** để thấy danh mục A vẫn trống. Tại C, **C-D** chỉ quản trị tài khoản và không có nút nhập.
5. Nhấn Ctrl+C trong PowerShell để dừng và dọn cơ sở dữ liệu mẫu.

### Xem trước năm bảng Excel

1. Với Python 3.13, openpyxl 3.1.5 và et_xmlfile 2.0.0, chạy `python -B tests/b5/catalog_preview.py`. Chương trình tự tạo và đọc một tệp Excel trong bộ nhớ. Mã xe **001** giữ nguyên hai số 0 đầu.
2. Chạy `python -B tests/b5/catalog_preview.py --case errors`. Bảng **Thiết bị** báo trùng mã ở A4 và thiếu nhóm ở C4. Lệnh trả mã 1 vì mẫu cố ý có lỗi. Cả hai lượt đều không ghi vào danh mục.

### Tra xe bằng ảnh QR

1. Chuẩn bị môi trường B3 ở trên và dừng các lượt thử khác. Trên máy này đã có gói QR. Với bản sao mới, chạy `npm.cmd ci --prefix platform/b3/web/qr --ignore-scripts --no-audit --no-fund` sau khi cài gói B3.
2. Chạy `python -B tests/b5/catalog.py --only serve`. Mở địa chỉ kết thúc bằng `/qr/index.html` hiện trong PowerShell. Đăng nhập đơn vị **A** với **A-M** và mật khẩu bên cạnh tên đó.
3. Giữ mã nội bộ **X**, chọn **Tạo ảnh QR**. Liên kết **Tải ảnh PNG** chứa ảnh vừa tạo. Dùng ô **Ảnh QR PNG** để đọc ảnh mẫu. Kết quả đúng là **XN-01**. Ảnh được đọc trong trình duyệt, máy chủ kiểm tra quyền tra cứu.
4. Đăng xuất, đăng nhập đơn vị **B** bằng **B-M** rồi chọn lại ảnh vừa tạo. Dù B cũng có xe mang mã **XN-01**, ảnh của A không mở hồ sơ xe của B. Nhấn Ctrl+C để dừng.

### Đổi người làm, mở khóa tài khoản và lịch theo xe

Chạy `python -B tests/b5/usable_lab.py` khi đã chuẩn bị môi trường B3. Bộ thử tự tạo dữ liệu mẫu rồi kiểm tra đổi người làm có lý do, mở khóa và đặt lại mật khẩu, tạm chặn khi nhập sai nhiều lần, lịch bảo dưỡng đi theo xe khi chuyển đơn vị. [Kết quả và giới hạn](docs/reviews/B6/usable/STAGE1_RESULT.md).

### Ảnh thật, phiếu của tôi và tệp Excel

Chạy `python -B tests/b5/input_lab.py` khi đã chuẩn bị môi trường B3. Bộ thử kiểm tra ảnh JPEG, quyền xem ảnh, trang Phiếu của tôi, duyệt nhân viên, nhập nối tiếp và đọc tệp .xlsx. [Kết quả và giới hạn](docs/reviews/B6/usable/STAGE2_RESULT.md).

## Cấu trúc thư mục chính

```text
Equipment-Management-V2/
├── backend/                    API thử tại máy và công cụ tạo ảnh PNG mẫu
├── platform/b3/                Web React, API NestJS, PostgreSQL và kiểm ảnh
├── platform/b7/                Phép tính giờ máy độc lập
│   └── web/
│       ├── batch/              Mẫu chu kỳ và nhập lịch theo nhóm xe
│       ├── cycle/              Lịch bảo dưỡng, đại tu và xác nhận giờ máy
│       ├── flow/               Báo hỏng, phân công, hoàn thành và lịch sử
│       ├── import/             Xem trước và xác nhận danh mục mẫu
│       ├── life/               Bàn giao, điều chuyển và thanh lý
│       ├── offline/            Nháp báo hỏng và danh sách chờ theo tài khoản
│       ├── plan/               Lập kế hoạch, chuyển loại và gia hạn phiếu
│       └── qr/                 Tra cứu bằng ảnh QR
├── tests/                      Kiểm tra phiếu, quyền, ảnh và dữ liệu
│   ├── b8/                     Báo cáo và tệp Excel
│   ├── b6/                     Ứng dụng ghép và bộ cài
│   └── b5/                     Tài khoản, Excel, QR, bàn giao và luồng sửa chữa B6
├── docs/
│   ├── specs/                  Mô phỏng, hợp đồng API, lược đồ và ví dụ
│   ├── decisions/              Quyết định và giới hạn từng đợt thử
│   ├── reviews/                Kết quả kiểm tra và gói mẫu đối chiếu V1
│   ├── roadmaps/               Lộ trình và tiêu chí nghiệm thu
│   └── work_orders/            Phạm vi từng công việc và bản dự thảo
├── CVF_SESSION/                Nhật ký tiến độ và bàn giao
├── scripts/                    Công cụ kiểm tra, tạo danh mục và chạy ứng dụng (app/)
└── IMPLEMENTATION_STATUS.json  Trạng thái triển khai và bằng chứng
```

## Kiểm tra tại máy

Chạy từ thư mục gốc với Python có SQLite và jsonschema. Các lệnh dưới đây đã được thử với Python 3.13. Bộ thử dùng địa chỉ vòng lặp trên máy và bản sao dữ liệu mẫu có sẵn trong V2.

```sh
python -B -m unittest discover -s tests
python -B docs/specs/check_examples.py
python -B docs/specs/B2_h2_review.py draft.2
```

Lệnh đầu kiểm tra mã V2. Lệnh thứ hai kiểm tra ví dụ nghiệp vụ và API. Lệnh cuối đối chiếu 24 ca trong gói mẫu H2 của V1, gồm cả hai lần thử đóng phiếu trước và sau phân công. Kết quả mẫu chưa xác nhận khả năng chuyển dữ liệu thật.

[Từ điển dữ liệu](docs/specs/B2_DATA_DICTIONARY.md) · [OpenAPI](docs/specs/B2_OPENAPI.json) · [Kết quả và giới hạn](docs/reviews/B2/READINESS.md)

**Tác giả** · Tiền - Tân Thuận Port (Blackbird) · Thạch - Tân Thuận Port
