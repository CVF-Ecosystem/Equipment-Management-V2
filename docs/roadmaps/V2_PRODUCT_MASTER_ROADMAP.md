# V2 — Lộ trình sản phẩm quản lý bảo trì thiết bị

**Sản phẩm đầu tiên cần dùng được** là một luồng báo hỏng trọn vẹn trên điện thoại và máy tính. Người điều khiển chọn thiết bị, gửi báo hỏng. Người quản lý điều phối. Kỹ thuật viên ghi nhận công việc và hoàn thành. Người quản lý truy được lịch sử và số liệu vừa thay đổi. Một người mất mạng và gửi lại vẫn chỉ tạo một phiếu.

Ngày 12/12/2026, kho Equipment-Management-V2 có README và bộ quản trị riêng, chưa có ứng dụng. Hướng đã thống nhất là tách giao diện, backend và cơ sở dữ liệu ngay từ đầu. V2 hoạt động độc lập, có thể tiếp nhận dữ liệu V1 qua hợp đồng được kiểm tra. Người triển khai cần cài, cấu hình, cập nhật và phục hồi tại một đơn vị thứ hai mà không sửa mã ứng dụng.

## Trình tự giao sản phẩm

| Đợt | Người nhận và thứ dùng thử được | Mốc và điểm quyết định |
|---|---|---|
| 1. Định nghĩa sản phẩm | Quản lý xem được luồng, quyền, tình huống lỗi và dữ liệu mẫu. Đội kỹ thuật có mô hình và hợp đồng để triển khai | B0–B2. Chốt nhóm người dùng đầu tiên, nền tảng thử, cách xác thực và quy tắc dùng dữ liệu |
| 2. Bản chạy đầu | Đội QA cài trên máy sạch, tạo đơn vị, chọn PT, báo hỏng, tiếp nhận, hoàn thành và truy lịch sử | B3–B5 và B6-C1. Chỉ mở rộng sau khi chạy trọn luồng qua API, database và giao diện |
| 3. Bản nghiệp vụ | Quản lý theo dõi sửa chữa, bảo dưỡng, giờ hoạt động và bất thường từ cùng hồ sơ PT. Người hiện trường tiếp tục được việc khi mạng yếu | B6-C2/C3, B7–B8. Đối chiếu luật, báo cáo và khả năng gửi lại. Chốt phạm vi tương đương từng chức năng |
| 4. Bản có thể phân phối | Nhóm khác tự cài, nâng cấp, phục hồi và nhập thử dữ liệu theo hướng dẫn | B9–B10. Có bản kê gói, kiểm tra chuyển dữ liệu và so sánh một chiều |
| 5. Sẵn sàng chuyển đổi | Đơn vị nhận có gói ứng viên, hướng dẫn, hồ sơ diễn tập và phương án quay lại | B11–B12. Đề nghị phát hành riêng. Việc thay đổi bản đang chạy do người có thẩm quyền quyết định |

### Lượt đầu sau kế hoạch

1. **B0-C1** xác minh danh tính dự án, ranh giới môi trường và danh mục tài sản. **B0-C2** lập bảng tiếp nhận theo quyền của từng tài sản, bao gồm thư viện ngoài. Không chuyển workbook gốc, mã cấu hình thật, tệp nhân viên hoặc lịch sử Git của fork.
2. **B0-C3** soạn bản thiết kế với một địa điểm, hai phương tiện giả, người điều khiển, quản lý và kỹ thuật viên. Ví dụ gồm một phiếu đang mở, một thao tác ngoài quyền, một lần mất phản hồi và một lần kết thúc đồng thời. Làm rõ trường hợp còn phiếu khác và trạng thái danh mục lệch nhật ký trước khi chốt đáp án.
3. **B1** ghi các quy tắc đầu tiên và kết quả mong đợi, gồm đầu vào, đơn vị, thời điểm và quy tắc làm tròn. **B2** chuyển từng tình huống thành ràng buộc dữ liệu và hợp đồng API. **B4** có thể phác thảo trên bộ mẫu này trong khi hoàn thiện B2. Cả ba dùng dữ liệu tự dựng. Tính tương thích với V1 chỉ được kết luận sau đối soát H1–H3.

## Kiến trúc cần kiểm chứng

Giả định để đánh giá tại B0–B3 là một khách hàng có thể có nhiều địa điểm, mỗi khách hàng có một vùng dữ liệu độc lập. Đích thử ban đầu là máy chủ nội bộ phục vụ trình duyệt desktop và điện thoại. Công nghệ dưới đây là phương án đề xuất để lập thiết kế và ước lượng, chưa phải quyết định mua dịch vụ.

| Thành phần | Phương án đầu | Ranh giới và lý do xem xét lại |
|---|---|---|
| Giao diện | React, TypeScript và Vite. PWA với lưu cục bộ có giới hạn | Web gọi API. Giao diện không truy cập trực tiếp DB. Thử camera, QR, HTTPS, phiên dùng chung, trình duyệt đích và mạng chập chờn |
| Dịch vụ | NestJS, REST, OpenAPI. Backend chia module và triển khai chung | Định danh, tài sản, sửa chữa, bảo dưỡng, giờ máy, Checklist, báo cáo tách trách nhiệm. Tách dịch vụ riêng khi có nhu cầu tải hoặc cách ly đo được |
| Dữ liệu | PostgreSQL, migration có phiên bản, cân nhắc Prisma | UUID nội bộ, mã nghiệp vụ theo phạm vi, khóa ngoại, điều kiện duy nhất, transaction và kiểm soát phiên bản. Lưu thời gian chuẩn và múi giờ đơn vị. Giữ dấu vết sửa và phiên bản quy tắc |
| Tệp và tác vụ nền | Kho tệp riêng tương thích S3 hoặc dịch vụ lưu trữ tại chỗ. Hàng đợi dùng PostgreSQL | API kiểm tra quyền tệp. Chống gửi trùng, có giới hạn thử lại, xử lý tệp mồ côi và phục hồi liên kết tệp khi khôi phục |
| Tích hợp | Adapter Excel, Google Sheets, Google Forms, thông báo | Tắt từng kênh vẫn vận hành lõi. Có nguồn gốc, trạng thái và thời điểm nhận từng lượt. Không ghi hai nguồn chính |
| Phân phối | Monorepo gồm web, API, worker, hợp đồng, domain, migration và bộ cài. Thử Docker Compose trước | Chọn gói phù hợp máy đích qua thử nghiệm cài sạch, bảo trì, điều kiện cấp phép và chi phí. Bộ cài Windows, dịch vụ cloud và SaaS là các lựa chọn sau đánh giá |

### Luồng nghiệm thu phần mềm đầu tiên

| Bước | Thao tác và kết quả kiểm tra |
|---|---|
| 1. Truy cập | Đăng nhập, chọn hoặc quét mã. Chỉ hiện thiết bị thuộc phạm vi. QR định danh thiết bị, quyền được quyết định trên server |
| 2. Báo hỏng | Nhập mô tả, đính kèm ảnh, gửi. Thử mất phản hồi và gửi lại cùng khóa yêu cầu. Một phiếu, một danh tính người báo và một lịch sử nhất quán |
| 3. Điều phối | Quản lý nhận phiếu và phân người làm. Hai trình duyệt cùng cập nhật thì hiển thị xung đột và cho tải bản mới, tránh ghi đè âm thầm |
| 4. Kết thúc | Kỹ thuật viên ghi việc, người có quyền hoàn thành phiếu. Cập nhật trạng thái PT theo các phiếu và phiên còn mở. Từ chối thời gian kết thúc trước lúc bắt đầu |
| 5. Kiểm tra | Tải lại web, mở lịch sử, dashboard và audit. Tên người thao tác, thời điểm, thời gian dừng và số phiếu khớp dữ liệu lưu. Một giao dịch lỗi không để lại phiếu hoàn thành dở |

### Trải nghiệm và phân phối

- **Hiện trường** ưu tiên phương tiện được giao, Checklist, báo hỏng, ghi giờ, quét QR, trạng thái gửi và lịch sử. **Kỹ thuật** ưu tiên công việc của tôi, tiến độ, vật chứng và hoàn thành. **Quản lý** ưu tiên hạn xử lý, phân công, chờ duyệt, tồn đọng và số liệu truy ngược. Quyền tổ trưởng, lãnh đạo và quản trị cần được chốt trong ma trận B5.
- **Hồ sơ PT** liên kết thông số, người phụ trách, lịch sử vận hành, Checklist, sửa chữa, bảo dưỡng, tài liệu và báo cáo. Cùng mã mở cùng hồ sơ từ tìm kiếm, báo cáo và QR. Thay đổi cấu hình theo ngày hiệu lực để tái lập số liệu quá khứ.
- **Cấu hình sau cài đặt** gồm tên đơn vị, logo, địa điểm, ca, múi giờ, mốc chốt, nhóm PT, quy tắc mã, chu kỳ, phân quyền, mẫu Checklist, cảnh báo, báo cáo và sao lưu. Hồ sơ cấu hình có phiên bản, mặc định và kiểm tra tương thích.
- **Mục tiêu đo thử, chờ chốt tại B0** gồm báo hỏng cơ bản trong 30 giây, tìm bằng QR trong 5 giây với phiên có sẵn, tối đa 3 thao tác đến chức năng thường dùng, đào tạo người điều khiển trong 15 phút, cài với mẫu trong 30 phút và nâng cấp thử trong 10 phút. QA ghi cấu hình máy, mạng, dung lượng, điểm bắt đầu và kết thúc, số lần, p50/p95 và ca thất bại. Quyết định ngưỡng chính thức trước nghiệm thu, tách thời gian chờ quyền bên ngoài.
- **Sau bản đầu** cân nhắc chi phí, vật tư, kho, nhà cung cấp, bảo hành, kiểm định, ERP, AI phân tích và SaaS. Quyết định mở rộng dựa trên nhu cầu, dữ liệu, quyền và số đo. Ưu tiên hoàn thiện sản phẩm lõi trước.

## Chuyển đổi và quay lại

1. Xác nhận hệ thống đang ghi chính tại thời điểm chuyển. Bản Original có thể vẫn là nguồn vận hành. V1 mới là một kho phát triển riêng. Ghi rõ ở đâu có dữ liệu chủ của từng nhóm và cách nhận diện thay đổi muộn.
2. Đọc bản xuất đã duyệt vào vùng tạm. Đề xuất DM_PT → assets, DM_NV → employees, PHAN_CONG_PT → asset_assignments, NK_SC → repair_orders, LS_CV_SC → repair_activities, LS_GH → repair_extensions, LS_GIO_HD → meter_readings, KH_BD_PT → maintenance_plans, NK_BD → maintenance_sessions, LS_AUDIT_LOG → audit_events. Tách cấu hình khỏi bí mật. Đối soát theo cả sheet năm và kho sâu.
3. Khi diễn tập, khóa mô phỏng ghi nguồn, lưu mốc và sao lưu, nạp phần thay đổi cuối, so số lượng, khóa, giá trị, tệp, quyền, KPI và hàng đợi. Sai khác chưa giải thích, mất nguồn hoặc vượt cửa sổ thì dừng, giữ nguồn hiện hành.
4. Chỉ chuyển quyền ghi sau quyết định riêng. Duy trì một bên ghi, một bên tra cứu. Nếu cần quay lại, tạm dừng ghi V2, trích phần mới, ánh xạ ngược và đối chiếu trước khi mở lại nguồn cũ. Nếu có bản ghi không ánh xạ được, giữ cách ly và chuyển chủ dữ liệu quyết định. Đo cả thời gian phục hồi và phần dữ liệu có nguy cơ mất.

## V2-RELEASE — Bảng tiêu chí nghiệm thu

Bản 1 ngày 12/12/2026. Mã ở cột đầu là tiêu chí ổn định. Cột cuối chỉ ra điểm quay lại và trạng thái trước kiểm tra. Chỉ V2-P0 thuộc lượt này. Các hàng còn lại là công việc dự kiến. NOT_STARTED là chưa làm, UNKNOWN là thiếu dữ kiện, IMPLEMENTED_UNPROVED là đã có đầu ra cần kiểm chứng, BLOCKED là phần đang giữ.

| ID | Mốc, người phụ trách và việc cần làm | Phép thử và bằng chứng phải nộp | Căn cứ hiện tại và phần thiếu | Điểm quay lại và trạng thái |
|---|---|---|---|---|
| V2-P0 | **Kế hoạch — Orchestrator**. Đối chiếu B0–B12, điểm nhận H1–H3, quyền triển khai, độc lập với kho cũ và phạm vi đầu tiên. | Kiểm tra bằng máy, so README, handoff, yêu cầu đã chốt và kết luận reviewer độc lập. | Có README và bộ quy tắc. Chờ đối chiếu bản 1. | Lượt PLAN-V2 tại máy. IMPLEMENTED_UNPROVED |
| B0-C1 | **B0. Độc lập — Nền tảng**. Kiểm tra Git root, origin V2, hai tác giả, dữ liệu mẫu và biên hệ thống. Ghi mục tiêu triển khai thử và người sử dụng. | Biên bản nguồn, danh sách file và kiểm tra cấu hình chứng minh không trỏ Apps Script, Drive, database hay workflow của bản đang dùng. | Đã tạo kho riêng và README. Chưa có ứng dụng. | Rà soát lại trước nhập mã hoặc cấu hình. IMPLEMENTED_UNPROVED |
| B0-C2 | **B0. Tài sản — Chủ sản phẩm**. Phân loại từng tài sản dự kiến dùng lại, nguồn, phiên bản, quyền sửa, phân phối, giới hạn bảo mật và phương án thay thế. | Có quyết định tiếp nhận hoặc tự xây dựng cho từng mục. Mẫu tổng hợp phải dựng được từ đầu, không kèm dữ liệu nhân viên, token hoặc ID thật. | Tiền xác nhận tự viết mã cũ. Chưa kiểm kê từng tài sản. | Kiểm tra trước mỗi lần nhận H1, H2, H3 hoặc thư viện. UNKNOWN |
| B0-C3 | **B0. Thiết kế sản phẩm — Kiến trúc sư**. Vẽ hành trình người điều khiển và quản lý, biên giao diện, API, dữ liệu, tích hợp và phục hồi. Chốt phạm vi bản tối thiểu và hợp đồng báo hỏng có ví dụ. | Từ mẫu giả tái hiện đúng vai trò, trạng thái, hành động bị từ chối và kết quả khi gửi lại. Ghi lý do chọn nền tảng và đích cài thử. | Đã chốt kiến trúc tách ba lớp, công nghệ cụ thể đang đề xuất. | Sau B0-C1, độc lập tài sản cũ nếu tự tạo ví dụ. NOT_STARTED |
| B1-C1 | **B1. Chuẩn nghiệp vụ — Phân tích nghiệp vụ**. Lập danh mục luật, ma trận trạng thái và dữ liệu chuẩn. Tiếp nhận H1 khi được phép, hoặc soạn đặc tả độc lập có nguồn và đáp án đã chốt. | Quy tắc có ID, phiên bản, điều kiện, kết quả, ngoại lệ. Bộ mẫu gồm qua năm, thiếu mốc, reset, quá 25 giờ, chuyển loại, thanh lý, đồng thời và gửi lại. | Chưa có bộ đáp án V2. | Sau B0-C3. Đối chiếu H1 trước tuyên bố tương thích V1. NOT_STARTED |
| B2-C1 | **B2. Dữ liệu — Kiến trúc dữ liệu**. Chốt sơ đồ quan hệ, từ điển, timezone, đơn vị, ràng buộc, lịch sử, chính sách lưu và quyền theo địa điểm. Ánh xạ H2 theo khóa ổn định. | Tạo schema trống, nạp bộ mẫu, thử trùng, liên kết mồ côi, tranh chấp ghi và trả phiên bản cũ. Không có bản ghi nửa chừng hoặc rò dữ liệu qua đơn vị. | PostgreSQL là đề xuất ưu tiên. | Sau B1 cho từng nhóm dữ liệu. NOT_STARTED |
| B2-C2 | **B2. Hợp đồng API — Backend**. Định nghĩa OpenAPI cho phiên, danh mục, phiếu, thao tác chuyển trạng thái và báo cáo. Chuẩn hóa mã lỗi, phân trang, phiên bản bản ghi và khóa chống gửi trùng. | Kiểm thử bên gọi và bên nhận với yêu cầu hợp lệ, sai lớp quyền, thiếu trường, gửi lại và hai cập nhật cùng phiên bản. Kết quả xung đột rõ ràng. | Chưa chốt hợp đồng. | Sau B0-C3 và luật B1 liên quan. NOT_STARTED |
| B3-C1 | **B3. Nền tảng — Nền tảng**. Khởi chạy web, API, database, lưu file và xử lý nền trên máy sạch bằng cấu hình mẫu. Phân tách môi trường, log theo request và kiểm tra sức khỏe. | Từ checkout sạch dựng được hệ thống, ghi đọc mẫu qua API, khởi động lại còn dữ liệu, phục hồi bản sao thử. Chặn khởi động khi thiếu cấu hình quan trọng. | Kho đang ở bước tài liệu. | Sau B2-C1/C2. Chốt stack trước cài phụ thuộc. NOT_STARTED |
| B4-C1 | **B4. Giao diện — UX**. Mẫu có tương tác cho màn hình theo vai trò, danh sách công việc, tìm kiếm, hồ sơ PT, báo hỏng, bảng dài, bàn phím và điện thoại. Có trạng thái tải, rỗng, lỗi và mất mạng. | QA đi hết đường chính trên màn hình nhỏ và desktop, không che thao tác. Kiểm tra phóng to, focus, đổi bộ lọc, nháp, chuyển tài khoản và quay lại. | Ưu tiên thao tác tại hiện trường. | Có thể dựng mẫu sau B0-C3, nối API sau B3. NOT_STARTED |
| B5-C1 | **B5. Danh tính — Chủ ứng dụng**. Tách người dùng và nhân viên. Lập ma trận vai trò × địa điểm × phương tiện × hành động, kiểm tra tại API. Hỗ trợ nhân viên không email theo phương thức được chốt. | Đúng quyền đọc và ghi được. Sai địa điểm, sai phân công, hết phiên và nhân viên ngừng hoạt động bị từ chối. Thử hai thiết bị, đăng xuất và thu hồi quyền. | Cần chốt phương thức định danh, vai trò bổ sung và phân công tạm. | Sau B3 và chốt chính sách. UNKNOWN |
| B5-C2 | **B5. Danh mục — Nhóm tài sản**. Khởi tạo đơn vị, địa điểm, thiết bị, nhân sự, nhóm, loại hư hỏng và phân công có hiệu lực theo thời gian. Nhập Excel có xem trước, lỗi theo dòng và tra cứu QR. | Tạo bộ mẫu từ đơn vị trống. Quét QR mở đúng hồ sơ sau xác thực. Mã trùng, đổi người phụ trách, điều chuyển và thanh lý phản ánh đúng quyền và lịch sử. | Chưa có danh mục chạy được. | Sau B4 và B5-C1. NOT_STARTED |
| B6-C1 | **B6. Luồng đầu tiên — Nhóm sửa chữa**. Từ điện thoại chọn PT → báo hỏng kèm ảnh → quản lý tiếp nhận và phân công → kỹ thuật ghi việc → hoàn thành → mở lịch sử và xem số liệu. | Test xuyên web, API, DB, tệp và audit. Một yêu cầu chỉ sinh một phiếu. Thử phản hồi bị mất, hai người kết thúc cùng lúc, ảnh lỗi và phiếu khác còn mở. Trạng thái PT và dashboard đúng luật. | Chưa có bản dùng thử. | Sau B5. Dừng mở rộng khi chuỗi này chưa chạy ổn định. NOT_STARTED |
| B6-C2 | **B6. Sửa chữa và bảo dưỡng — Nhóm bảo trì**. Bổ sung sửa chữa theo kế hoạch và đột xuất, gia hạn, chuyển loại, nhật ký ngày, kết thúc nhiều phiếu, tồn đọng, đại tu, mốc giờ hoặc tháng và điều chỉnh chu kỳ. | So từng chuyển trạng thái hợp lệ và bị từ chối, gồm đồng hồ thay, nhập trùng và kế hoạch đang mở. Đối chiếu trạng thái, lịch tiếp theo và audit sau khi thử lại. | Cần luật theo nhóm PT và phân hệ. | Sau B6-C1 và B1 tương ứng. NOT_STARTED |
| B6-C3 | **B6. Hiện trường — Frontend và API**. Lưu nháp theo tài khoản, hàng đợi cục bộ có trạng thái, khóa gửi lại, dọn nháp an toàn, xử lý xung đột khi reconnect. | Trên thiết bị thử, mất mạng trước và sau ghi, tải lại trang, đổi phiên, hủy và gửi lại. Không mất nội dung đã xác nhận, lộ nháp hoặc nhân đôi phiếu. Báo rõ dữ liệu chưa đồng bộ. | PWA và IndexedDB là lựa chọn cần thử. | Sau B6-C1, xác định giới hạn offline từng thao tác. NOT_STARTED |
| B7-C1 | **B7. Checklist — Tích hợp**. Mẫu câu hỏi có phiên bản, nguồn ngoài tùy chọn, nhập lặp có định danh và nguồn gốc. Chỉ định một nguồn ghi cho mỗi thời kỳ và PT. Quản lý bất thường và xác nhận thay đồng hồ. | Ca thiếu mốc, trống, nhiều lượt, 06h, đúng 25 và trên 25 giờ, reset và cập nhật dở đều khớp đáp án. Tắt Google vẫn chạy được nguồn nội bộ. | Nguồn Checklist bên ngoài chưa kết nối. | Sau B6 và đặc tả B1, đối chiếu H2 khi nhập định dạng cũ. NOT_STARTED |
| B7-C2 | **B7. Điều hành — Dịch vụ nền**. Tập hợp việc quá hạn, sắp bảo dưỡng, lỗi đồng bộ, bất thường, thiếu giờ và việc chờ duyệt. Phân người nhận, gắn hành động và truy vết thông báo. | Thử lại tác vụ lỗi không gửi trùng, tôn trọng múi giờ và quyền. Hoàn tất việc thì cảnh báo đổi trạng thái. Đích thử cô lập email thật. | Cần xác định lịch và kênh được phép. | Sau B7-C1 và ma trận B5. NOT_STARTED |
| B8-C1 | **B8. Phân tích — Nhóm báo cáo**. Dashboard theo vai trò, hồ sơ điện tử, báo cáo tình trạng, giờ máy, hư hỏng lặp, bảo dưỡng, KPI và Excel. Mỗi số liệu có thể truy về bản ghi và công thức. | So từng kỳ với bộ chuẩn, cùng bộ lọc cho UI và Excel. Đối chiếu mốc thực, thời gian giao kỳ, nhóm PT, hai sheet giờ máy, thiết bị đã chuyển và thiếu nguồn. | Phải phân loại mọi báo cáo V1 trước tuyên bố tương đương. | Sau B1, B6 và B7. NOT_STARTED |
| B9-C1 | **B9. Cài đặt — Phát hành**. Đóng gói bản thử. Trình hướng dẫn kiểm tra máy, tạo quản trị, đơn vị, kết nối DB, nhập danh mục, thiết lập ca, bảo dưỡng, Checklist, thông báo, chạy chẩn đoán. | QA khác nhóm cài trên máy sạch không sửa mã. Cài lại sau ngắt không nhân đôi. Tạo hai cấu hình khách hàng cùng bản phát hành và kiểm tra cách ly. | Máy đích, tài nguyên tối thiểu và cách đóng gói cần quyết định. | Thử khung sau B3. Chốt gói sau B8. NOT_STARTED |
| B9-C2 | **B9. Vòng đời — Vận hành**. Tách phiên bản app, schema, cấu hình, báo cáo và công cụ khôi phục. Tạo bản kê tương thích, kiểm tra trước nâng cấp, sao lưu DB, tệp và cấu hình, xác minh sau nâng cấp. | Diễn tập thành công và lỗi giữa migration. Bản không tương thích bị chặn. Khôi phục đúng phiên bản, đối soát cả quyền và tệp. Đo thời gian và mức mất dữ liệu. | Chưa chốt thời gian dừng và phục hồi cho đơn vị đầu tiên. | Sau B9-C1, chốt mục tiêu trước đánh giá. NOT_STARTED |
| B10-C1 | **B10. Chuyển thử — Kỹ sư dữ liệu**. Nhận H3. Đọc vào vùng tạm, ánh xạ khóa, kiểm tra, cách ly lỗi, chạy thử và nạp lại. Lưu bảng nối ID cũ với UUID để đối chiếu và chạy lại. | Nguồn hợp lệ được giải trình đủ, không mồ côi, không trùng, tệp có mã kiểm, sai khác KPI chưa giải thích bằng 0. Nạp lại không tạo thêm dữ liệu. | Chưa nhận H3. | Sau B8, B9-C2 và bộ xuất H3 được phép. NOT_STARTED |
| B10-C2 | **B10. Chạy song song — QA tích hợp**. Dùng môi trường cách ly. Nguồn được chọn ghi chính, V2 chỉ nhận một chiều và so sánh. Kiểm tra đồng bộ tăng dần, cập nhật muộn, sửa và hủy. | Tái hiện một kỳ báo cáo, giao ngày, qua năm và tình huống mất mạng bằng mẫu. So theo ca, nhóm, phương tiện và tổng. Không có tác động ngược hoặc thông báo thật. | Chưa có dữ liệu đối chứng. | Sau B10-C1, cơ chế đồng bộ và thẩm quyền nguồn được xác định. NOT_STARTED |
| B11-C1 | **B11. Ứng viên phát hành — QA độc lập**. Cài bản đóng gói ở môi trường thứ hai. Chạy E2E, phân quyền, tải, offline, nâng cấp, phục hồi và sẵn sàng hỗ trợ. Đánh giá lỗi còn mở theo mức độ. | Lưu phiên bản, hồ sơ đo, nhật ký, hướng dẫn cài, vận hành và quay lại. Không còn lỗi nghiêm trọng ảnh hưởng dữ liệu, quyền, phục hồi. Reviewer nêu đề nghị phát hành hoặc giữ. | Chưa có ứng viên. | Sau B10. Tách ý kiến người dùng khỏi QA nội bộ. NOT_STARTED |
| B12-C1 | **B12. Diễn tập chuyển đổi — Chủ chuyển đổi**. Dựng lại đầy đủ cửa sổ chuyển trên môi trường thử, chọn nguồn ghi, sao lưu, chốt delta, chuyển kết nối, kiểm tra nhanh và diễn tập quay lại sau phát sinh mới. | Đối soát trước và sau cả hai chiều. Không ghi đôi, không mất thay đổi mới, quyền và thông báo đúng. Có biên bản thời gian, người ra quyết định và điều kiện dừng. | Chưa có diễn tập. | Sau B11, trước mọi đề nghị chuyển thật. NOT_STARTED |
| B12-C2 | **B12. Quyết định vận hành — Chủ phát hành**. Bàn giao gói đã diễn tập, kế hoạch hỗ trợ, danh sách người trực, cửa sổ, mức sai lệch cho phép, điều kiện quay lại và phân quyền tra cứu bản cũ. | Đội kỹ thuật lập hồ sơ đủ để quyết định. Chuyển thật cần quyền riêng và biên bản xác nhận nguồn, đích, sao lưu, kết quả đối soát sau chuyển. | Chưa có quyết định chuyển thật. | Sau B12-C1. Tác động vận hành giữ riêng. BLOCKED |

## Chuyển giao giữa hai phiên bản

Hai kho có lịch sử, mã nguồn, môi trường và quyền phát hành độc lập. Dùng gói có phiên bản, không tạo thư viện chung bắt buộc hoặc phụ thuộc đường dẫn sang máy người phát triển. Chủ dữ liệu ghi nguồn, quyền sử dụng, phạm vi, revision, mã băm và người nhận. Bên nhận lưu kết quả chấp nhận, từ chối hoặc sai khác theo từng ID.

| Gói | Điểm giao và nhận | Điều kiện nhận |
|---|---|---|
| H1. Nghiệp vụ | V1 R4 → V2 B1 | Luật, trạng thái, đơn vị, múi giờ, trường hợp ngoại lệ, dữ liệu tổng hợp và đáp án. Đánh dấu lỗi cũ. Tái hiện ca chuẩn mà không cần Apps Script |
| H2. Dữ liệu | V1 R6 → V2 B2 và B7 | Từ điển cột, kiểu, rỗng, khóa, nguồn lịch sử, định dạng ngày, phiên bản và mẫu nhập xuất. Bên nhận phát hiện sai tiêu đề, trùng khóa và thay đổi phiên bản |
| H3. Chuyển thử | V1 R10 → V2 B10 | Bộ xuất được phép, tổng theo nhóm và năm, liên kết tệp, danh mục lỗi và bằng chứng chạy lặp. Bên nhận giải trình đủ số dòng nguồn theo nhóm đã nhận, trùng có lý do và cách ly. Không để mất dòng âm thầm |

**Bộ ca tối thiểu đề xuất cho H1** theo hồ sơ nghiệp vụ tháng 8 và đánh giá EA ngày 12/12. Chốt nguồn và công thức trước khi dùng làm đáp án.

| Ca | Dữ liệu tổng hợp | Kết quả phải quan sát |
|---|---|---|
| T01 | Lượt 05:59, 06:05 và 07:00 cùng ngày | Lấy 06:05 nếu hai lượt sau đều hợp lệ |
| T02 | Ngày liền trước thiếu mốc. Hai chỉ số hợp lệ gần nhất là 100 và 125 | Một kỳ, ghi đúng ngày thực của mốc đầu. Đúng 25 giờ chưa vượt ngưỡng. Đổi 125 thành 126 phải cảnh báo |
| T03 | Chỉ số từ 125 xuống 4 hoặc thiếu mốc đầu | Nêu rõ trường hợp cần xác nhận. Không tự ghi số giờ âm |
| T04 | Phiếu đột xuất từ 20:00 ngày 31/12 đến 03:00 ngày 01/01. Một bản sao xuất hiện ở hai kho | Ngày 01/01 nhận đúng 3 giờ dừng. Cùng khóa khác nội dung phải chuyển đối soát |
| T05 | Gửi lại cùng yêu cầu sau mất phản hồi và hai yêu cầu khác nhau cùng thời điểm | Lượt thử lại không nhân đôi. Hai công việc độc lập nhận hai định danh riêng |
| T06 | Câu trả lời trống ở vùng câu hỏi, phương tiện đã chuyển đơn vị | Đánh dấu bất thường theo quy tắc biểu mẫu. Loại PT khỏi hiệu suất hiện hành, vẫn truy xuất lịch sử được theo quyền |

## Điều phối, bằng chứng và quyền quyết định

**Nguồn quyết định.** Theo yêu cầu ngày 12/12/2026, kho gốc giữ làm tham chiếu. Hai kho mới ghi Tiền - Tân Thuận Port (Blackbird) và Thạch - Tân Thuận Port theo README. Lượt này chỉ soạn và kiểm tra kế hoạch. Chưa mở quyền sửa ứng dụng, ghi dữ liệu thật, dùng tài khoản ngoài, triển khai, commit hoặc push. Mọi tài sản chuyển giao phải có nguồn và phạm vi dùng đã xác định.

**Trước giao việc.** Orchestrator đối chiếu phiên bản, môi trường, toàn bộ tiêu chí của mốc và ảnh hưởng liên kho. Lập đặc tả, sau đó lập lệnh công việc con ghi rõ ID, người ghi duy nhất cho mỗi phạm vi, đường dẫn, đầu ra, trần thời gian và số lần thử, điều kiện dừng và hoàn nguyên. Kiểm tra từ Core đã ghim cho đúng lệnh trước giao. Hồ sơ xác minh kế hoạch chỉ gắn với nội dung kế hoạch. Muốn sửa đổi phải xét lại đúng phiên bản. Khi thiếu dữ kiện chỉ cho phép xác minh giới hạn. Nhánh độc lập cần căn cứ và kết luận của Orchestrator trước khi thực hiện.

**Khi nhận kết quả.** Nhóm phát triển tự chứng minh luồng dùng được trước khi xin góp ý. Mỗi ID cần nguồn kỳ vọng, phiên bản thực giao, môi trường và dữ liệu, thao tác, kết quả thực so với kỳ vọng, giới hạn, chủ nhận và đường dẫn bằng chứng trong docs/reviews. Tách kiểm tra tĩnh, ca giả lập, tích hợp và chạy trọn luồng. Reviewer độc lập kiểm tra việc rủi ro cao. Chỉ ghi VERIFIED khi đủ bằng chứng đúng phạm vi. Lưu cả lần thất bại, bỏ qua, hết thời gian hoặc chưa chạy.

**Điểm quyết định.** Cuối mỗi đợt, khi hết trần, trễ mốc, thay đổi nguồn, rủi ro hoặc yêu cầu, Orchestrator ghi ngày, revision, bằng chứng và chọn tiếp tục, sửa trong quyền, giữ hoặc dừng. Đề nghị đổi baseline phải nêu giá trị cũ, giá trị mới, ảnh hưởng tới chi phí, nghiệm thu, quyền và người quyết định. Chủ sản phẩm chốt nghiệp vụ. Giữ quyết định cũ tới khi có quyết định mới. Phân biệt sẵn sàng nội bộ, phản hồi người dùng, quyền phát hành và kết quả vận hành.

**Khi sửa thất bại.** Sau lần sửa không đạt đầu tiên, Local tự giới hạn và phân tích chuỗi nguyên nhân trước khi thử tiếp. Ghi lịch sử, tiêu chí bị ảnh hưởng, thời gian tích lũy và bằng chứng gắn mã băm vào repairControls trong docs/milestone-coverage-authority.json theo Repair Convergence Admission. Giữ UNKNOWN nếu thiếu số đo. Reviewer kiểm tra giả thuyết, phép thử phân biệt, người xử lý, trần bổ sung và điều kiện dừng hoặc mở lại. Sửa tĩnh chưa đóng kết quả trọn luồng. Giữ lịch sử cũ và bằng chứng độc lập khi làm việc khác.

**Áp dụng CVF.** Core 0daaeb87f48f6599177a0a0b7b35ae61cf378623, profile 1.4.0, chính sách CORE_ONLY và PINNED_CORE. [Manifest](../../.cvf/manifest.json), [chính sách](../../.cvf/policy.json), [nguồn tiêu chí](../milestone-coverage-authority.json) và [trạng thái sản phẩm](../../IMPLEMENTATION_STATUS.json). Nguồn biên soạn bổ sung của workspace là operator-local 0d4a897c0, project-development-application-standard SHA-256 D06B62387E015160A77658F333882A2A316D54FFD0421071354CF63A3730DD7A và roadmap-progress-form 1.4 SHA-256 5B72318D26ADEEF04D5786A7E98FDA3C1FD27DCCDB88FC8A2DE16F502B717C98. Dùng hợp đồng độ phủ, hướng dẫn chuyển profile và checklist bằng chứng của workspace. Mọi tuyên bố về CVF kiểm soát AI thực tế cần bằng chứng nhà cung cấp thật.

**Kết luận tại lúc lập kế hoạch.** Chỉ chọn kiểm tra hồ sơ tại máy, tối đa 30 phút cho việc đối chiếu mỗi kho, một lượt chính và một lượt xác nhận sau review. Dừng khi sai nguồn, lệch mã băm, thiếu bằng chứng hoặc hết trần. Công sức trước đó UNKNOWN. Chưa chốt hạn, nhân lực và ngân sách triển khai. Các đề xuất công nghệ và mục tiêu định lượng đang chờ quyết định. Trạng thái trong bảng là đầu vào trước review. Kết quả kiểm tra kế hoạch ghi nối tiếp tại [handoff](../../CVF_SESSION/handoffs/AGENT_HANDOFF_V1_2026-12-12.md).

## Dữ liệu kiểm tra kế hoạch

<details>
<summary>Đối chiếu tự động với bảng tiêu chí, bản 1</summary>

```cvf-milestone-coverage-json
{
  "schemaVersion": "cvf.milestoneCoverage@1.0.0",
  "authority": {
    "path": "docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md",
    "heading": "## V2-RELEASE — Bảng tiêu chí nghiệm thu",
    "sha256": "172a8d4010becdc02da8277763d1efd8ca5e6325cd89513b614f06ca01ebb5b5"
  },
  "milestone": {
    "id": "V2-RELEASE",
    "consumer": "Người hiện trường, quản lý và đơn vị nhận cài đặt",
    "outcome": "V2 độc lập, dùng được, cài lại và chuyển đổi có đối soát",
    "checkpoint": {
      "trigger": "Khi có gói bàn giao hoặc hết trần kiểm tra",
      "owner": "Orchestrator",
      "decision": "Review bằng chứng, tiếp tục, sửa trong quyền hoặc giữ phần phụ thuộc"
    }
  },
  "phase": "PLAN",
  "action": {
    "kind": "VERIFY",
    "selected": [
      "V2-P0"
    ],
    "owner": "Orchestrator",
    "output": "Biên bản đối chiếu kế hoạch tại handoff đang hoạt động",
    "budgetMinutes": 30,
    "stop": "Dừng khi sai phiên bản, thiếu nguồn hoặc sau 30 phút",
    "next": "Review độc lập rồi xác định phạm vi công việc đầu tiên",
    "question": "Đối chiếu B0–B12, điểm nhận H1–H3, quyền triển khai, độc lập với kho cũ và phạm vi đầu tiên.",
    "sourceBoundary": "README, bàn giao, hồ sơ kế hoạch đã tổng hợp trong dự án và Core đã ghim. Kiểm tra local."
  },
  "rows": [
    {
      "id": "V2-P0",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Có README và bộ quy tắc. Chờ đối chiếu bản 1.",
      "owner": "Orchestrator",
      "destination": "Lượt PLAN-V2 tại máy",
      "evidence": []
    },
    {
      "id": "B0-C1",
      "state": "IMPLEMENTED_UNPROVED",
      "gap": "Đã tạo kho riêng và README. Chưa có ứng dụng.",
      "owner": "Nền tảng",
      "destination": "Rà soát lại trước nhập mã hoặc cấu hình",
      "evidence": []
    },
    {
      "id": "B0-C2",
      "state": "UNKNOWN",
      "gap": "Tiền xác nhận tự viết mã cũ. Chưa kiểm kê từng tài sản.",
      "owner": "Chủ sản phẩm",
      "destination": "Kiểm tra trước mỗi lần nhận H1, H2, H3 hoặc thư viện",
      "evidence": []
    },
    {
      "id": "B0-C3",
      "state": "NOT_STARTED",
      "gap": "Đã chốt kiến trúc tách ba lớp, công nghệ cụ thể đang đề xuất.",
      "owner": "Kiến trúc sư",
      "destination": "Sau B0-C1, độc lập tài sản cũ nếu tự tạo ví dụ",
      "evidence": []
    },
    {
      "id": "B1-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có bộ đáp án V2.",
      "owner": "Phân tích nghiệp vụ",
      "destination": "Sau B0-C3. Đối chiếu H1 trước tuyên bố tương thích V1",
      "evidence": []
    },
    {
      "id": "B2-C1",
      "state": "NOT_STARTED",
      "gap": "PostgreSQL là đề xuất ưu tiên.",
      "owner": "Kiến trúc dữ liệu",
      "destination": "Sau B1 cho từng nhóm dữ liệu",
      "evidence": []
    },
    {
      "id": "B2-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa chốt hợp đồng.",
      "owner": "Backend",
      "destination": "Sau B0-C3 và luật B1 liên quan",
      "evidence": []
    },
    {
      "id": "B3-C1",
      "state": "NOT_STARTED",
      "gap": "Kho đang ở bước tài liệu.",
      "owner": "Nền tảng",
      "destination": "Sau B2-C1/C2. Chốt stack trước cài phụ thuộc",
      "evidence": []
    },
    {
      "id": "B4-C1",
      "state": "NOT_STARTED",
      "gap": "Ưu tiên thao tác tại hiện trường.",
      "owner": "UX",
      "destination": "Có thể dựng mẫu sau B0-C3, nối API sau B3",
      "evidence": []
    },
    {
      "id": "B5-C1",
      "state": "UNKNOWN",
      "gap": "Cần chốt phương thức định danh, vai trò bổ sung và phân công tạm.",
      "owner": "Chủ ứng dụng",
      "destination": "Sau B3 và chốt chính sách",
      "evidence": []
    },
    {
      "id": "B5-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa có danh mục chạy được.",
      "owner": "Nhóm tài sản",
      "destination": "Sau B4 và B5-C1",
      "evidence": []
    },
    {
      "id": "B6-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có bản dùng thử.",
      "owner": "Nhóm sửa chữa",
      "destination": "Sau B5. Dừng mở rộng khi chuỗi này chưa chạy ổn định",
      "evidence": []
    },
    {
      "id": "B6-C2",
      "state": "NOT_STARTED",
      "gap": "Cần luật theo nhóm PT và phân hệ.",
      "owner": "Nhóm bảo trì",
      "destination": "Sau B6-C1 và B1 tương ứng",
      "evidence": []
    },
    {
      "id": "B6-C3",
      "state": "NOT_STARTED",
      "gap": "PWA và IndexedDB là lựa chọn cần thử.",
      "owner": "Frontend và API",
      "destination": "Sau B6-C1, xác định giới hạn offline từng thao tác",
      "evidence": []
    },
    {
      "id": "B7-C1",
      "state": "NOT_STARTED",
      "gap": "Nguồn Checklist bên ngoài chưa kết nối.",
      "owner": "Tích hợp",
      "destination": "Sau B6 và đặc tả B1, đối chiếu H2 khi nhập định dạng cũ",
      "evidence": []
    },
    {
      "id": "B7-C2",
      "state": "NOT_STARTED",
      "gap": "Cần xác định lịch và kênh được phép.",
      "owner": "Dịch vụ nền",
      "destination": "Sau B7-C1 và ma trận B5",
      "evidence": []
    },
    {
      "id": "B8-C1",
      "state": "NOT_STARTED",
      "gap": "Phải phân loại mọi báo cáo V1 trước tuyên bố tương đương.",
      "owner": "Nhóm báo cáo",
      "destination": "Sau B1, B6 và B7",
      "evidence": []
    },
    {
      "id": "B9-C1",
      "state": "NOT_STARTED",
      "gap": "Máy đích, tài nguyên tối thiểu và cách đóng gói cần quyết định.",
      "owner": "Phát hành",
      "destination": "Thử khung sau B3. Chốt gói sau B8",
      "evidence": []
    },
    {
      "id": "B9-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa chốt thời gian dừng và phục hồi cho đơn vị đầu tiên.",
      "owner": "Vận hành",
      "destination": "Sau B9-C1, chốt mục tiêu trước đánh giá",
      "evidence": []
    },
    {
      "id": "B10-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa nhận H3.",
      "owner": "Kỹ sư dữ liệu",
      "destination": "Sau B8, B9-C2 và bộ xuất H3 được phép",
      "evidence": []
    },
    {
      "id": "B10-C2",
      "state": "NOT_STARTED",
      "gap": "Chưa có dữ liệu đối chứng.",
      "owner": "QA tích hợp",
      "destination": "Sau B10-C1, cơ chế đồng bộ và thẩm quyền nguồn được xác định",
      "evidence": []
    },
    {
      "id": "B11-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có ứng viên.",
      "owner": "QA độc lập",
      "destination": "Sau B10. Tách ý kiến người dùng khỏi QA nội bộ",
      "evidence": []
    },
    {
      "id": "B12-C1",
      "state": "NOT_STARTED",
      "gap": "Chưa có diễn tập.",
      "owner": "Chủ chuyển đổi",
      "destination": "Sau B11, trước mọi đề nghị chuyển thật",
      "evidence": []
    },
    {
      "id": "B12-C2",
      "state": "BLOCKED",
      "gap": "Chưa có quyết định chuyển thật.",
      "owner": "Chủ phát hành",
      "destination": "Sau B12-C1. Tác động vận hành giữ riêng",
      "evidence": []
    }
  ],
  "supportingWork": [],
  "conclusions": {
    "tranche": "PENDING",
    "trancheSummary": "Bản đầu vào để kiểm tra kế hoạch",
    "trancheEvidence": [],
    "product": "PENDING",
    "productSummary": "Chưa thực hiện phát triển sản phẩm",
    "acceptance": [],
    "owner": "Orchestrator"
  }
}
```

</details>
