# Quản lý bảo trì phương tiện, thiết bị · V2

V2 theo dõi một phiếu từ lúc người vận hành báo hỏng đến khi quản lý giao việc, kỹ thuật viên hoàn tất và đơn vị tra lại lịch sử của xe.

[Tiến độ hiện tại](CVF_SESSION/ROADMAP_PROGRESS.md) · [Lộ trình V2](docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Danh mục tài liệu](docs/INDEX.md)

![Người vận hành gửi ảnh báo hỏng, quản lý phân công, kỹ thuật viên sửa và đóng phiếu. Quản lý tra cứu lịch sử. Giao diện web kết nối với cơ sở dữ liệu qua API.](docs/images/overview.svg)

## Xem thử trong trình duyệt

1. Mở thư mục dự án trên máy. Nếu đang xem trên GitHub, tải và giải nén mã nguồn trước.
2. Mở [docs/specs/B0_PREVIEW.html](docs/specs/B0_PREVIEW.html) bằng trình duyệt.
3. Chọn ca 01 để xem một phiếu đi qua ba vai trò. Chọn ca 02 để xem vì sao gửi lại sau khi mất phản hồi vẫn chỉ tạo một phiếu.

Bản mô phỏng dùng dữ liệu tự tạo trong bộ nhớ. Phần thử API chạy riêng bằng Python và SQLite. [Nền tảng dự kiến](docs/specs/B3_PLATFORM.md) dùng React, NestJS và PostgreSQL trên máy chủ nội bộ, hiện chưa có bản cài.

## Cấu trúc thư mục chính

```text
Equipment-Management-V2/
├── backend/                    API thử tại máy và công cụ tạo ảnh PNG mẫu
├── tests/                      Kiểm tra phiếu, quyền, ảnh và dữ liệu
├── docs/
│   ├── specs/                  Mô phỏng, hợp đồng API, lược đồ và ví dụ
│   ├── decisions/              Quyết định và giới hạn từng đợt thử
│   ├── reviews/                Kết quả kiểm tra và gói mẫu đối chiếu V1
│   ├── roadmaps/               Lộ trình và tiêu chí nghiệm thu
│   └── work_orders/            Phạm vi từng công việc và bản dự thảo
├── CVF_SESSION/                Nhật ký tiến độ và bàn giao
├── scripts/                    Công cụ kiểm tra và tạo danh mục
└── IMPLEMENTATION_STATUS.json  Trạng thái triển khai và bằng chứng
```

## Kiểm tra tại máy

Chạy từ thư mục gốc với Python có SQLite. Các lệnh dưới đây đã được thử với Python 3.13. Bộ thử dùng địa chỉ vòng lặp trên máy và bản sao dữ liệu mẫu có sẵn trong V2.

```sh
python -B -m unittest discover -s tests
python -B docs/specs/check_examples.py
python -B docs/specs/B2_h2_review.py draft.2
```

Lệnh đầu kiểm tra mã V2. Lệnh thứ hai kiểm tra ví dụ nghiệp vụ và API. Lệnh cuối đối chiếu 24 ca trong gói mẫu H2 của V1, gồm cả hai lần thử đóng phiếu trước và sau phân công. Kết quả mẫu chưa xác nhận khả năng chuyển dữ liệu thật.

[Từ điển dữ liệu](docs/specs/B2_DATA_DICTIONARY.md) · [OpenAPI](docs/specs/B2_OPENAPI.json) · [Kết quả và giới hạn](docs/reviews/B2/READINESS.md)

**Tác giả** · Tiền - Tân Thuận Port (Blackbird) · Thạch - Tân Thuận Port
