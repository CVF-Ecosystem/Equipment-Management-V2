# B5-C2 · Danh mục tài sản và điều chuyển

12/12/2026 · Nhóm tài sản · [Tiêu chí](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Quyền nền](B5_IDENTITY.md) · [Ánh xạ nguồn](B2_SOURCE_MAPPING.md). Thiết kế tại 562f1f2, chưa giao thực hiện. Áp dụng chuẩn phát triển dự án của Core 0daaeb87 bản 2026-11-01. Giữ truy cập tại máy, đối chiếu thay đổi dữ liệu, phục hồi và rà độc lập trước khi nhận.

## Quyết định của chủ dự án

1. Quản lý nhập danh mục nơi phụ trách. Quản lý nơi gửi lập đề nghị, quản lý nơi nhận xác nhận điều chuyển. Quản trị tài khoản vẫn tách riêng.
2. Còn phiếu mở thì được lập đề nghị, chưa được hoàn tất điều chuyển hoặc thanh lý. Giữ lịch sử tại nơi lập phiếu.
3. Chỉ dùng Excel và ảnh QR tự tạo tại máy. Thư viện cần thiết chỉ thêm trong dự án sau rà soát. Không mở camera, không nhập workbook của V1, không dùng dữ liệu thật.

## Khoảng trống đã xác minh

Tại 562f1f2, PostgreSQL 16.14, lượt cbc4dd035fc9 dựng schema.sql, worker.sql và b5.sql trong cơ sở dữ liệu dùng một lần. Trong giao dịch, chèn thêm thiết bị A có id DIFFERENT và code XN-01. Đếm theo nơi cho kết quả A có 2, B có 1. Sau ROLLBACK không còn id DIFFERENT. B2_SCHEMA.sql và [từ điển](B2_DATA_DICTIONARY.md) yêu cầu duy nhất theo nơi. Cần kiểm tra trước khi chuyển đổi và ràng buộc tại PostgreSQL, từ chối khi trùng, không tự gộp xe. Hiện các bảng giới hạn A/B, chưa chứng minh khởi tạo đơn vị mới.

## Mô hình đề xuất để thử

- Tạo hai đơn vị mẫu độc lập từ cơ sở dữ liệu trống bằng lệnh khởi tạo cục bộ. Chỉ đặt sẵn quản lý và quản trị cần thiết cho từng nơi. Mỗi đơn vị có địa điểm, nhân viên, nhóm, loại hư hỏng, thiết bị và phân công. Giữ ranh giới site của B5-C1. Thử thêm một địa điểm trống để phát hiện phụ thuộc A/B. Tệp nhập không tạo tài khoản, không sửa vai trò hoặc phiên.
- Mỗi xe có định danh bền vững. Mỗi lần ở một nơi có liên kết riêng với thiết bị nội bộ tại đó. Giữ nguyên khóa phiếu và ảnh. Không nối lịch sử theo tên hoặc mã hiển thị. Mã hiển thị dạng chữ giữ số 0 đầu, bỏ khoảng trắng hai đầu, chuẩn hóa chữ hoa cho kiểm tra trùng tại một nơi. Mã đã lưu trùng sau chuẩn hóa phải đưa ra đối soát.
- Thời gian theo đồng hồ máy chủ UTC, hiển thị giờ Việt Nam. Khoảng hiệu lực gồm đầu và loại cuối. Đổi người phụ trách kết thúc quyền chính thức cũ và mở quyền mới trong một giao dịch. Giao tạm xét riêng theo CS3. Khi xe rời nơi, kết thúc mọi quyền xe tại nơi cũ, kể cả lịch giao tương lai. Chỉ quản lý có thẩm quyền và người được phép theo lịch sử B5 được đọc hồ sơ cũ. Nơi nhận không được đọc phiếu nơi gửi.
- Đề nghị giữ nguyên vị trí xe. Quản lý nơi nhận chỉ thấy thông tin tối thiểu để xác nhận và chọn mã đích hợp lệ. Khi xác nhận, khóa xe, kiểm tra lại nơi gửi, người nhận, phiên bản, mã đích, trạng thái và số phiếu chưa đóng. Cùng quy tắc khóa khi tạo phiếu. Nếu có tranh chấp, một kết quả hợp lệ thắng, yêu cầu còn lại nhận lỗi rõ ràng. Đề nghị chưa xong không được tạo thêm đề nghị cạnh tranh. Thanh lý do quản lý hiện tại hoàn tất, không có nơi nhận. Ghi người, lý do, thời điểm, nơi và phiên bản cho mọi thay đổi.
- Mẫu Excel .xlsx có bảng nhóm, loại hư hỏng, nhân viên, thiết bị và phân công. Mỗi bảng có mã tham chiếu dạng chữ, tên nếu có, phân công dùng mã người, mã xe và mốc hiệu lực. Nơi lấy từ phiên. Chỉ thêm mới trong đợt đầu. Hiển thị trước số dòng, dòng lỗi theo bảng, cột, số dòng và lý do. Có lỗi thì không ghi dòng nào. Kiểm tra lại quyền, nội dung và phiên bản danh mục khi xác nhận. Không thực thi công thức, macro hay liên kết ngoài. Giới hạn kích thước nén, giải nén, số bảng, dòng và ô trước khi đọc. Chốt con số và phiên bản thư viện trong hồ sơ giao thực hiện.
- QR chứa mã tra cứu ngẫu nhiên, không chứa đường dẫn tự mở, thông tin nhân viên, quyền hoặc mã phiên. Đọc ảnh PNG mẫu, yêu cầu đăng nhập và kiểm tra lại phạm vi tại máy chủ mỗi lần tra. Sau chuyển nơi, mã trỏ tới xe hiện tại khi người xem đủ quyền. Xe thanh lý chỉ còn lịch sử cho người đủ quyền.

Khi chuyển xe, các khoảng thuộc địa điểm của cùng xe không được chồng lấn. Đóng khoảng cũ và mở khoảng mới ở cùng một mốc. Mã xe đã chuyển đi hoặc thanh lý vẫn được giữ tại nơi cũ. Với A/X và B/X cùng XN-01, chuyển từ A vào B bằng XN-01 phải bị chặn, không ghi đè. Thử lại với mã đích còn trống. Sau chuyển, thử dùng lại mã QR, trang lịch sử và yêu cầu tạo phiếu cũ còn trong hạn 24 giờ bằng phiên nơi gửi. Không trả kết quả cũ nếu người gửi đã mất quyền.

Các giả định sau chỉ dành cho dữ liệu tự tạo. Quản lý nơi gửi có thể hủy đề nghị đang chờ, nơi nhận có thể từ chối, cả hai phải ghi lý do. Đề nghị thanh lý đang chờ có thể hủy bởi quản lý tại chỗ. Không thanh lý khi đang chờ chuyển, không chuyển khi đang chờ thanh lý. Thử hủy, từ chối, xác nhận lại đề nghị đã kết thúc và kiểm tra không đổi quyền. Khi xe quay lại nơi cũ, tái sử dụng liên kết (asset_id, site) của chính xe với khoảng mới, không hồi sinh phân công cũ. Nếu không xác định được liên kết thì dừng để đối soát.

Trình khởi tạo mẫu có danh sách mã nhân viên và vai trò nghiệp vụ định trước theo nơi, tách khỏi tệp nhập. Quản lý chỉ thêm hồ sơ theo mã đã đối chiếu, không đặt hoặc đổi vai trò, không thêm quản trị. Mã chưa có trong danh sách báo lỗi theo dòng. Chỉ quản trị tài khoản cấp tài khoản theo CS1–CS2 sau khi có nhân viên. C05 thử cả cột vai trò tự thêm và mã người khác nơi.

## Bài thử bắt buộc

| Mã | Thực hiện | Kết quả cần thấy |
|---|---|---|
| C01 | Tạo từ trống, thêm địa điểm ngoài A/B, mở lại | Đúng quan hệ và số lượng, không cần dữ liệu mẫu B3 có sẵn |
| C02 | Hai nơi cùng mã, trùng trong tệp và với cơ sở dữ liệu, hai lần ghi đồng thời | Khác nơi hợp lệ, cùng nơi không có hai xe trùng. Chuyển đổi gặp trùng dừng trước ghi |
| C03 | Xem trước tệp hợp lệ, tệp sai tham chiếu, sai định dạng, quá giới hạn, chứa công thức | Chỉ tệp hợp lệ được xác nhận. Lỗi có vị trí hoặc lý do cấp tệp, không phát sinh dữ liệu dở |
| C04 | Đổi nội dung, đổi phiên, mất quyền hoặc ghi cạnh tranh sau xem trước, gửi lại khi mất phản hồi | Chặn xác nhận cũ, không ghi trùng, giữ hạn 24 giờ |
| C05 | Người vận hành, kỹ thuật, quản trị và quản lý nơi khác sửa danh mục | Từ chối ở máy chủ. Nhập nhân viên không cấp tài khoản hoặc quyền mới |
| C06 | Đổi người phụ trách và thử ở biên trước, đúng, sau 1 ms | Quyền chính thức đổi đúng thời điểm. Quyền tạm còn hạn được xét riêng |
| C07 | Đề nghị chuyển xe đang có phiếu, tự xác nhận, sai nơi, đóng phiếu rồi nơi nhận xác nhận | Chưa đổi nơi khi bị chặn. Chỉ chuyển một lần, đúng lịch sử, không mang theo quyền cũ |
| C08 | Thanh lý khi có phiếu mở, đóng phiếu rồi thử lại. Tạo phiếu đồng thời khi chuyển hoặc thanh lý | Không có xe đã rời nơi với phiếu mới chưa đóng. Giữ ảnh và lịch sử, loại khỏi hiệu suất hiện tại |
| C09 | Đọc PNG hợp lệ, sai mã, chưa đăng nhập, hết phiên, sai nơi, sau điều chuyển và thanh lý | Mở đúng hồ sơ được phép, không tiết lộ lịch sử ngoài phạm vi |
| C10 | Khởi động lại, phục hồi bản sao, so sánh bảng và ảnh, chạy lại B3, B5-C1, H2 | Bảo toàn quan hệ, lịch sử và quyền, tách kết quả từng lớp |

H1 giữ quy tắc hiện tại, chưa xác minh thay đổi gia hạn V1. H2-V1-20261212-01 draft.2 dùng bản sao V2, kiểm tra thời điểm mở phiếu. H3 còn chờ bằng chứng khóa nguồn qua nhiều lần xuất. T01–T03 không đổi cách tính giờ, T04 không nhân đôi phiếu, T05 giữ quyền và 24 giờ, T06 loại xe rời nơi và giữ lịch sử. Chưa thay đổi hợp đồng trao đổi.
