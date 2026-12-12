# B5-C1 · Tài khoản và phân quyền theo địa điểm

12/12/2026 · Đã chốt ba chính sách nghiệp vụ. B5-C1 chờ xác minh B3 trên máy sạch, chưa lập trình. [Roadmap](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Quy tắc B2](B1_B2_CONTRACT.md) · [Từ điển](B2_DATA_DICTIONARY.md) · [Mã thử B3](../../platform/b3/api.ts)

## Ba chính sách đã chốt ngày 12/12/2026

Chủ dự án xác nhận “đồng ý cả 3” sau bản đề xuất tại 7fb0f0a. Các quyết định dưới đây áp dụng cho B5-C1. Mốc thời gian mẫu, cách lưu và chi tiết kiểm tra bên dưới là thiết kế kỹ thuật dự kiến.

| Mã | Quyết định | Ca kiểm tra chính |
|---|---|---|
| CS1 | Mỗi người có tài khoản cá nhân do đơn vị cấp. Đăng nhập bằng tên đăng nhập và mật khẩu riêng, không bắt buộc email. | I01–I03 |
| CS2 | Tách quản trị tài khoản khỏi quyền nghiệp vụ. Chỉ có vai trò quản trị tài khoản thì không được đọc, sửa, giao hoặc đóng phiếu. | I04, I09 |
| CS3 | Quản lý giao xe tạm trong cùng đơn vị, ghi người nhận, xe, lý do, thời điểm bắt đầu và kết thúc. Hết hạn tự mất quyền tạm, vẫn giữ lịch sử. | I05, I07, I08 |

## Phạm vi dự kiến

Một hồ sơ nhân viên có thể chưa có tài khoản. Dùng mã nội bộ ổn định để liên kết, không dùng email, tên đăng nhập hoặc mã xe hiển thị làm khóa liên đơn vị. Mỗi tài khoản nghiệp vụ gắn đúng một người trong địa điểm đang xét. Từ chối liên kết mơ hồ. Đổi tên hoặc khóa tài khoản vẫn giữ người thực hiện trong sự kiện cũ. Chưa có quy tắc nhập tự động từ H1, H2 hoặc H3.

Đề xuất mỗi phiên chọn một địa điểm có tư cách thành viên đang hiệu lực. Kiểm tra lại phiên, tài khoản, nhân viên, tư cách, vai trò và đối tượng cho từng lần đọc, ghi, chuyển trang và gửi lại. Lấy địa điểm từ phiên đã kiểm tra. Với thao tác ghi, xác nhận quyền trước khi trả kết quả cũ và trong giao dịch trước khi ghi. Quyền đã bị thu hồi trước khi xử lý phải thắng khóa gửi lại. Không suy ra quyền từ QR hoặc từ việc nút đang hiển thị.

### Ma trận cho tám đường dẫn hiện có

Chỉ áp dụng khi phiên và địa điểm hợp lệ. Mỗi dòng là một vai trò riêng. Ô “—” là từ chối. Quản trị tài khoản là vai trò thứ tư trong thiết kế B5. Chức năng cấp quyền, thu hồi và giao xe tạm chưa thuộc tám đường dẫn.

| Vai trò | Phiên | Danh sách xe | Tải ảnh | Tạo phiếu | Giao sửa | Đóng | Lịch sử xe | Tổng hợp |
|---|---|---|---|---|---|---|---|---|
| Vận hành | Mình | Xe được giao | Nháp của mình | Xe hoạt động được giao, ảnh của mình | — | — | Phiếu mình báo trên xe được giao | — |
| Quản lý | Mình | Địa điểm phụ trách | — | — | Cho kỹ thuật đang hoạt động cùng nơi | — | Tại nơi phụ trách | Cùng nơi |
| Kỹ thuật | Mình | Xe có phiếu đã giao mình | — | — | — | Đúng phiếu đã giao mình | Phiếu giao mình | — |
| Quản trị tài khoản | Mình | — | — | — | — | — | — | — |

Quyền giao xe cho người vận hành và quyền giao phiếu cho kỹ thuật là hai quan hệ riêng. Giao xe tạm dùng thời gian máy chủ theo UTC, có hiệu lực từ đầu khoảng đến ngay trước cuối khoảng. Cấm khoảng rỗng, giao chéo địa điểm và tạo quyền tạm cho người đã ngừng hoạt động. Thu hồi sớm làm mất quyền từ thời điểm thu hồi. Kết thúc quyền tạm không xóa phân công chính thức đang hợp lệ. Lưu người giao, thời điểm, lý do, đích và thay đổi. Khi có nhiều căn cứ, chỉ dùng quyền còn hiệu lực. Đồng hồ này độc lập với 24 giờ gửi lại hoặc dùng ảnh nháp.

### Ca nghiệm thu dự kiến

Dùng hai địa điểm có cùng mã xe XN-01, hai thiết bị D1 và D2, hai người vận hành, hai kỹ thuật viên, một quản lý và một quản trị tài khoản mỗi nơi. Ghi kết quả HTTP, mã yêu cầu, số dòng trước/sau, phiên bản phiếu và dấu vết thay đổi quyền bằng định danh giả. Không lưu thông tin xác thực. Kiểm tra cả giao diện và yêu cầu trực tiếp. Mọi từ chối giữ nguyên phiếu, ảnh, việc nền và kết quả gửi lại. Có thể ghi sự kiện từ chối riêng.

| Mã | Thao tác | Kết quả phải quan sát |
|---|---|---|
| I01 | Tạo nhân viên chưa cấp tài khoản, cấp một lần không có email, đăng nhập bằng tên và mật khẩu, nhận quyền vận hành và được giao xe đang hoạt động, tạo phiếu cho xe đó rồi đổi tên đăng nhập và tra lịch sử | Trước cấp chưa đăng nhập được. Sau cấp đúng một liên kết, đăng nhập thành công dù không có email. Lịch sử không đổi người. |
| I02 | Cùng tài khoản đăng nhập D1 và D2. Thử dùng con trỏ phân trang của D1 tại D2, đăng xuất riêng D1, sau đó thu hồi tất cả | D2 không dùng được con trỏ của D1. Đề xuất D1 bị từ chối ngay sau đăng xuất, D2 còn dùng được với con trỏ riêng đến lúc thu hồi chung. Phiên cũ không tự hoạt động lại. |
| I03 | Đọc và ghi trước hạn phiên, đúng hạn và sau hạn. Thử tài khoản bị khóa và nhân viên ngừng hoạt động riêng rẽ | Chỉ cho phép khi tất cả điều kiện còn hiệu lực. Phiên hết hạn trả 401. Kiểm tra cả hai thiết bị. |
| I04 | Mỗi vai trò thử đủ tám cột với dữ liệu đúng. Thử lại với mã phiếu và ảnh của nơi khác | Đúng ma trận. Không trả nội dung ngoài phạm vi, không cộng nhầm tổng. Cùng mã hiển thị không nối hai xe. |
| I05 | Hai người cùng vai trò, chỉ một người được giao. Đổi quyền sau trang đầu, mở tiếp và dùng lại khóa vừa thành công | Người còn quyền thấy đúng bản ghi. Người mất quyền không đọc được trang cũ hoặc kết quả cũ. Không tạo thêm phiếu. |
| I06 | Đóng hai lần trước giao, giao đúng người rồi dùng hai phiên của cùng kỹ thuật viên để đóng đồng thời cùng phiên bản với hai khóa gửi lại khác nhau. Thử người khác | T05c giữ 403/403, sau giao một 200 và một 409. Một sự kiện đóng. Kỹ thuật khác không được đóng. |
| I07 | Thử giao tạm trước đầu 1 ms, tại đầu, trước cuối 1 ms, tại cuối, sau cuối, thu hồi sớm, có và không có quyền chính thức | Riêng quyền tạm lần lượt từ chối, cho phép, cho phép, từ chối, từ chối. Thu hồi sớm có hiệu lực, quyền chính thức còn nguyên. Không cho phép đóng phiếu nhờ giao xe. |
| I08 | Gửi lại khi còn hạn nhưng đã mất quyền, sau đó thử khi quyền hợp lệ nhưng đủ 24 giờ | Lần đầu từ chối do quyền, lần sau 409 do hết hạn. Không tự xóa nháp hoặc ảnh đã gắn. |
| I09 | Dùng tài khoản chỉ có quyền quản trị, thử tự cấp quyền nghiệp vụ, sửa phiếu và quản trị tài khoản ngoài phạm vi | Từ chối cả ba. Thử cấp và khóa tài khoản đúng phạm vi có lưu người thực hiện. |
| I10 | Quản lý giao cho kỹ thuật đã nghỉ hoặc khác địa điểm, sau đó giao cho người hợp lệ | Hai lần đầu bị từ chối không tăng phiên bản. Lần cuối ghi một sự kiện giao. |

### Ví dụ đối chiếu CS3 cho I07 và I08

Ngày 12/12/2026, giờ Việt Nam (UTC+7). Quản lý A giao xe XN-01 cho người vận hành A thay ca từ 08:00 đến 10:00. Tất cả dòng dùng phiên hợp lệ, người và xe đang hoạt động, cùng địa điểm. Mỗi dòng là một trường hợp độc lập. Quyền được xét là xem xe và báo hỏng. Cột chính thức chỉ phân công hợp lệ cho chính người và xe đó. Dấu — nghĩa là chưa thu hồi sớm.

| Ca | Giờ kiểm tra | Giờ thu hồi sớm | Chính thức | Quyền tạm | Được dùng xe |
|---|---|---|---|---|---|
| G01 | 07:59:59.999 | — | Không | Không | Không |
| G02 | 08:00:00.000 | — | Không | Có | Có |
| G03 | 09:59:59.999 | — | Không | Có | Có |
| G04 | 10:00:00.000 | — | Không | Không | Không |
| G05 | 10:00:00.001 | — | Không | Không | Không |
| G06 | 08:59:59.999 | 09:00 | Không | Có | Có |
| G07 | 09:00:00.000 | 09:00 | Không | Không | Không |
| G08 | 09:00:00.000 | 09:00 | Có | Không | Có |
| G09 | 10:00:00.000 | — | Có | Không | Có |

- Thử tạo phân công thiếu lý do, chỉ có khoảng trắng, thiếu một trong hai mốc, kết thúc không sau bắt đầu, sai đơn vị hoặc người không còn hoạt động. Từng trường hợp phải bị từ chối, không tạo quyền. Kiểm tra người giao không phải quản lý cũng bị từ chối.
- Với G04, giả sử yêu cầu tạo phiếu thành công lúc 09:59 nhưng mất phản hồi. Gửi lại cùng nội dung, cùng người gửi và đúng khóa lúc 10:00 phải bị từ chối vì hết quyền, dù chưa hết 24 giờ. Quản lý vẫn thấy đúng một phiếu và lịch sử giao xe. Với G09, cùng tình huống thì trả lại kết quả cũ vì còn quyền chính thức và khóa còn hạn.
- Dù G02 có hiệu lực, quyền vận hành không cho phép đóng phiếu. T05c vẫn đòi hỏi đúng kỹ thuật viên đã được giao phiếu. Cấm áp dụng quyền tạm cho xe cùng mã hiển thị ở đơn vị B.

## Giới hạn và bàn giao

[Hợp đồng phiên B2](B2_OPENAPI.json) chỉ nhận OPERATOR, TECH và MANAGER. Xem [đối chiếu phiên quản trị](../reviews/B5/SESSION_COMPATIBILITY.md) và các ca cần thử trước khi mở vai trò thứ tư. B3 lưu con trỏ theo thành viên, chưa chứng minh cách ly hai phiên cùng tài khoản.

Ở aac2fbd, B3 chỉ nhận sáu phiên giả cố định. Bảng member chưa có liên kết nhân sự riêng như từ điển B2. operator_equipment chưa có khoảng thời gian. Chưa có cấp tài khoản, hết phiên, đăng xuất hay thu hồi theo thiết bị. Các ca trên là yêu cầu tương lai, không dùng kết quả B3 thay cho kết quả B5.

Áp dụng chuẩn phát triển dự án trong Core 0daaeb87, phần phân quyền, tách dữ liệu, bằng chứng và phục hồi. Đã chốt CS1–CS3. Nhóm nền tảng hoàn tất [máy sạch](../reviews/B3/CLEAN_HOST.md). Sau đó mới lập phạm vi thực hiện B5-C1, rà độc lập hợp đồng phiên và thay đổi dữ liệu. Không thay đổi T01–T06. B5-C2 chịu trách nhiệm danh mục, nhập và QR. B6 giữ luồng thật và nháp ngoại tuyến.
