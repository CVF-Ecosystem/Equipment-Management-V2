# V2 · Ca sửa chữa đầu tiên

Bản thiết kế 0.1 ngày 12/12/2026 · [Mở mô phỏng](B0_PREVIEW.html) · [Nguồn tài sản](../reviews/B0_ENVIRONMENT.md) · [Roadmap](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md)

**B0-C2.** Tự viết HTML, CSS và JavaScript cho bản xem thử. Dựng mới hai xe nâng, một bến, ba vai trò và một phiếu đang mở. Không mang theo mã, dữ liệu, ảnh thật hay thư viện ngoài. Không tiếp nhận gói H3 ở bước này. Các hợp đồng H1 và H2 chỉ dùng để đối chiếu yêu cầu. Quyền phân phối của gói sản phẩm tương lai vẫn cần xét riêng.

**B0-C3.** Mục tiêu tối thiểu là ghi một lần, phân công được, đóng đúng phiếu và tra lại lịch sử. Thử bằng trình duyệt cục bộ vì mở được một tệp khi không có mạng. Đích tích hợp đề xuất là một máy thử riêng trong mạng nội bộ, một đơn vị, một API và một cơ sở dữ liệu giao dịch. Hỗ trợ web trước để tránh cài ứng dụng riêng trên từng điện thoại. Chưa chốt nhà cung cấp hoặc bộ công nghệ.

```mermaid
flowchart LR
  A[Người vận hành] -->|Báo hỏng| B[Giao diện web]
  C[Quản lý] -->|Giao việc và xem lịch sử| B
  D[Kỹ thuật viên] -->|Ghi việc và đóng phiếu| B
  B -->|Phiên và khóa yêu cầu| E[API kiểm tra quyền]
  E --> F[(Phiếu và nhật ký)]
  E --> G[Kho ảnh riêng]
  F --> H[Bản sao thử]
  G --> H
  H --> I[Khôi phục và đối soát riêng]
```

## Hợp đồng dự kiến

Gửi `POST /v1/repairs` kèm `Idempotency-Key: sample-01`. Đơn vị, người dùng và quyền lấy từ phiên đã xác minh. Ví dụ yêu cầu và kết quả tạo mới HTTP 201 lần lượt như sau.

```json
{"equipmentId":"XN01","description":"Rò dầu","attachmentIds":["sample-photo-01"]}
```

```json
{"id":"P02","state":"REPORTED","version":1}
```

Đối chiếu quyền với thiết bị và ảnh trước khi đọc kết quả cũ. Khóa duy nhất theo đơn vị, người gửi, thao tác và khóa yêu cầu. Lưu dấu nội dung, kết quả, phiếu và sự kiện trong một giao dịch. Cùng nội dung trả lại P02, thay nội dung trả 409. Ảnh chưa tải xong giữ bản nháp và cho thử lại. Không ghi phiếu tham chiếu ảnh thiếu.

Quản lý gửi `POST /v1/repairs/P02/assign` với người nhận và phiên bản 1. Phiếu sang ASSIGNED phiên bản 2, hiển thị “Đang sửa” trong mẫu rút gọn. Kỹ thuật viên được giao gửi `POST /v1/repairs/P02/close` kèm việc đã làm và phiên bản 2. Chỉ một lần cập nhật có điều kiện được ghi CLOSED phiên bản 3. Hai yêu cầu đóng có khóa khác nhau cùng dùng phiên bản 2 thì một yêu cầu nhận 409. Lặp lại cùng khóa và nội dung sau mất phản hồi phải trả kết quả cũ. Đọc lịch sử bằng `GET /v1/equipment/XN01/repairs`. Nhật ký chỉ ghi một lần hoàn thành. Còn phiếu mở phải giữ cảnh báo. Hết phiếu mở chưa tự xác nhận xe đủ điều kiện vận hành.

## Bảy ví dụ tự dựng

Đầu mỗi ca, xe XN02 có P01 đang sửa. Xe XN01 chưa có phiếu. Đổi tình huống hoặc bấm Làm lại sẽ khôi phục trạng thái đầu ca.

| Ca | Điểm kiểm tra | Số phiếu mở cuối ca |
|---|---|---:|
| 01 | Tạo P02, giao, đóng và xem lịch sử | 1 |
| 02 | Mất phản hồi rồi gửi lại vẫn chỉ có một P02 | 1 |
| 03 | Người vận hành nhận 403, phiếu không đổi trước khi giao | 1 |
| 04 | Cửa sổ thứ hai dùng phiên bản cũ nhận 409 | 1 |
| 05 | Đóng P02 vẫn còn lỗi đèn P03 trên XN01 | 2 |
| 06 | Đổi nội dung khi dùng lại khóa nhận 409, giữ P02 | 2 |
| 07 | Danh mục lệch nhật ký, đánh dấu XN02 cần đối soát | 1 |

Đã chạy nút chuyển bước, chọn ca, làm lại và kiểm tra số phiếu, lỗi, nhật ký trong Chrome với khung 320, 390 và 960 px. Khung cố định thay phép đo dựa trên kích thước cửa sổ vì ảnh chụp ban đầu bị cắt. Đây là mô phỏng theo kịch bản trong bộ nhớ. Không có ảnh thực, xác thực, tranh chấp giao dịch, API hay lưu trữ thật. Cần kiểm tra riêng các điều kiện đó ở bản tích hợp và diễn tập khôi phục cả ảnh lẫn dữ liệu.
