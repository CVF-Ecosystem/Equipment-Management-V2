# B7-C1 · Đầu vào Checklist

13/12/2026 · Rà đầu vào sau 51e8199. Chưa giao xây dựng. [Lộ trình](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) yêu cầu B6 và đặc tả B1 trước B7-C1. [Từ điển](B2_DATA_DICTIONARY.md) chưa có các bảng ghi Checklist dùng thật.

## Quyết định của chủ dự án

1. Hai lượt hợp lệ của cùng xe có cùng thời điểm ghi nhưng khác chỉ số phải được giữ cả hai. Báo quản lý đối soát và chưa tính giờ từ mốc đó. Không chọn theo thứ tự nhận hoặc theo mã lượt.
2. Quản lý tại đơn vị chọn nguồn cho xe, thời điểm hiệu lực và ghi lý do. Lưu người đổi, thời điểm ghi, nguồn trước và sau, cùng lịch sử hiệu lực. Mỗi xe chỉ có một nguồn ghi tại một thời điểm. Quản trị tài khoản không mặc nhiên có quyền này.

## Hồ sơ đã đối chiếu

[H2-V1-20261212-01](../reviews/B2/H2-V1-20261212-01-draft.2.zip) phiên bản 0.1.0-draft.2 có SHA-256 `948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26`. Manifest `2e7fae6717b68aac6ad595e9a1ca294f643413f4cbcf46e989bb7a257dade90a`. Nhật ký V1 mục H2 ghi cùng phiên bản. Chạy [đối chiếu H2](B2_h2_review.py) draft.2 kiểm tra cả bốn tệp thành phần, 12 bảng, 62 trường, 28 dòng và 24/24 ca khớp. Có chín ca ghi đích B7-C1. [B1](B1_B2_CONTRACT.md) có 21 ví dụ. H1 và H3 không đổi. Chưa kiểm chứng dữ liệu thật.

| Đầu vào | Định danh và ràng buộc cần giữ |
|---|---|
| reading | reading_id, xe, thời điểm, giá trị, chỉ số cũ nếu có, cờ hợp lệ, nguồn và mã nguồn. Giữ ba số lẻ, không thay chỉ số cũ thiếu bằng 0. |
| question | form_id, form_version, question_id và cờ bắt buộc. Mẫu cũ phải tra đúng phiên bản cũ. |
| submission | submission_id, xe, đơn vị, thời điểm, mã và phiên bản mẫu, nguồn và mã nguồn. |
| answer | submission_id và question_id. Phân biệt giá trị rỗng null, chuỗi “0”, dòng thiếu và mã câu hỏi lạ. |

Mẫu dùng cặp source và source_key duy nhất trong từng bảng reading và submission. Phân biệt hoa thường và giữ số 0 đầu của mã. Thời điểm mẫu mang +07:00, dùng ngày Việt Nam để chốt. Hai lượt khác mã nguồn cùng thời điểm không phải cùng một bản ghi. Cùng mã và nội dung chỉ nhận một lần, cùng mã khác nội dung đưa đối soát theo B1, không ghi đè.

| Ca H2 trực tiếp | Kết quả mẫu |
|---|---|
| T01, T01b | Bỏ 05:59, chọn 06:05. Nếu 06:05 không hợp lệ thì lấy 07:00. Tính từ 06:00 kể cả đúng mốc. |
| T02, T02b | Thiếu ngày 02/01, lấy 01/01 đến 03/01 làm một kỳ. 100 đến 125 không báo, 100 đến 126 phải báo. Không chia trung bình. |
| T03, T03b | 125 xuống 4 cần xác nhận thay đồng hồ. Thiếu đầu cũng không tính. Giữ hai lý do riêng, không ghi giờ âm. |
| T06, T06c | Q-1 bắt buộc có null là bất thường. Q-2 có “0” không phải trống. Xe đã chuyển không tính vào hiệu suất hiện hành nơi cũ. Ghi lỗi sau câu đầu không để lại dữ liệu dở, không tiến dấu đồng bộ. Thử lại chỉ một bản. |
| N09 | Từ chối phiên bản mẫu không biết. |

T06b thuộc B2-C1, không cấp quyền thì không xem lịch sử. T04, T05 và các nhánh vẫn là ca hồi quy, kể cả T05c trước và sau phân công. Kết quả trên thuộc bộ đối chứng, chưa chứng minh hai quyết định mới hoặc đồng bộ B7.

## Ca bổ sung cho đặc tả sau B6

| Mã | Tình huống và kết quả cần kiểm |
|---|---|
| K01 | Hai mã khác nhau lúc 06:05:10 cho 100.000 và 101.000. Đảo thứ tự nhận vẫn giữ hai lượt, một vấn đề cần quản lý xem, không phát sinh giờ từ mốc xung đột. Phân biệt hai lượt lệch nhau một giây. |
| K02 | 06:00:00 được xét, 05:59:59 bị loại. Đúng 25.000 giờ không báo, 25.001 cần rà. Không lấy kết quả của xe hoặc nơi khác. |
| K03 | Đề xuất khoảng hiệu lực có đầu và không gồm cuối theo B1. Nguồn nội bộ kết thúc lúc 08:00, nguồn kế tiếp nhận từ 08:00. Đối chiếu theo giờ phát sinh kể cả đến muộn. Không có nguồn hợp lệ thì giữ chờ đối soát. |
| K04 | Hai quản lý cùng sửa lịch nguồn. Chỉ nhận phiên bản còn hiệu lực, không chồng khoảng, lưu lý do và lịch sử. Chặn khác đơn vị, kỹ thuật viên, người vận hành và thiếu lý do. |
| K05 | Thử nguồn nội bộ khi tắt Google. Giả lập gián đoạn giao dịch mẫu, thử lại cùng khóa, đổi mẫu giữa hai lần đọc, tra lịch sử sau điều chuyển. Không tự chuyển nguồn khi mất mạng. |

Điểm cần lưu ý khi xây dựng là [bộ đối chứng](B2_h2_review.py) T01 chỉ xét tới phút và [ví dụ B1](check_examples.py) lấy cặp nhỏ nhất. Không dùng cách đó để quyết định hai chỉ số khác nhau cùng thời điểm. Chưa có trường hiệu lực nguồn, lịch sử điều chỉnh hay quyết định xử lý xung đột trong bốn bảng mẫu. Không sửa ZIP hoặc suy ra V1 đã hỗ trợ. Nhóm tích hợp giữ phần còn lại. Chỉ đề xuất trao đổi hợp đồng mới nếu sau này cần thay đổi dữ liệu liên kho.
