# B7-C1 · Thử lịch nguồn và phiên bản Checklist tại máy

16/12/2026 · [Phạm vi tại 6bb5580](../../../work_orders/B7_SOURCES_LOCAL.md) · [Mô hình](../../../../platform/b7/sources.mts) · [Ca thử](../../../../tests/b7/sources.test.mjs)

| Ca | Kết quả trên dữ liệu tự tạo |
|---|---|
| K03 | Nhận lượt nội bộ lúc 07:59:59.999 kể cả đến muộn và nguồn X từ đúng 08:00. Đảo thứ tự đến không đổi kết quả. Lịch thiếu, chồng hoặc sai nguồn thì chờ đối soát. |
| K04 | Đảo thứ tự hai yêu cầu cùng dùng bản 4. Chỉ một lần lên 5 và một sự kiện có người, lý do. Không đổi lịch khi mất kết nối, sai quyền, thiếu lý do hoặc lùi mốc. |
| K05 | Dừng sau câu đầu giữ vị trí 40. Thử lại ghi một lượt hai câu, lên 41. Đảo câu và gửi lại không nhân đôi. Đổi nội dung cùng khóa phải đối soát. Đã tách khóa gửi nội bộ khỏi khóa nguồn. Bản F1 và câu trả lời vẫn thuộc nơi lập sau đổi mẫu và chuyển xe. Xe 002 vẫn ghi nội bộ khi tắt X. |
| K09 | Câu bắt buộc thiếu, null hoặc trắng nội bộ được đánh dấu. Chuỗi 0 được giữ. Từ chối câu lạ, trùng, phiên bản không tồn tại và giá trị trắng của nguồn nhập. |

Đối chiếu bổ sung bằng Node qua đầu vào chuẩn. Lấy mốc 08:00 ngày 02/01/2027 tại Việt Nam, dịch cuối khoảng cũ từ −10 đến +10 ms, giữ đầu khoảng mới cố định. Thử từng ms từ −12 đến +12, hai thứ tự lịch, ba nguồn và hai đơn vị. Cả 6.300 phép so đều khớp. Chỉ nhận nguồn cũ trước cả hai mốc, nguồn mới từ mốc muộn hơn, đúng đơn vị và đúng xe.

Chạy tại gốc V2 với Node 24.19.0. Dùng `node --test tests/b7/*.test.mjs` với TZ lần lượt UTC và Asia/Ho_Chi_Minh. Kiểm kiểu bằng `node platform/b3/node_modules/typescript/bin/tsc --noEmit --strict --target es2023 --module nodenext --allowImportingTsExtensions platform/b7/hours.mts platform/b7/sources.mts`. Python 45/45, B1 21 ví dụ, H2-V1-20261212-01 draft.2 24/24. H1–H3 và T01–T06 giữ nguyên.

Giới hạn là mô hình tuần tự trong bộ nhớ, quyền giả định và luồng nhập mẫu. Chưa kiểm tra khóa đồng thời, lưu bền, đăng nhập, quyền thực tế, nguồn ngoài, màn hình hoặc luồng đầy đủ. Nhóm tích hợp giữ các phần đó sau B6. Chưa thay đổi tiêu chí sản phẩm. Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.

Đạt 23/23 mỗi múi giờ, gồm 11 ca mới và 12 ca tính giờ. [Bàn giao](first/worker-return.json) · [Rà độc lập](REVIEW.md) · [Kết quả kiểm tra](final/reviewer-fast.json).
