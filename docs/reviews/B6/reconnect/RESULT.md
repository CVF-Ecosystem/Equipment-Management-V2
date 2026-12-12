# B6-C3 · Nháp khi xe đổi người phụ trách

13/12/2026 · [Phạm vi](../../../work_orders/B6_RECONNECT_LOCAL.md) tại 21622cf · [Ca thử](../../../specs/B6_RECONNECT.md) · [Bàn giao](returned/worker-return.json)

Chrome 7c6fcab3b74b ở 390 và 1200 px, Node 24.19.0 và PostgreSQL 16.14 trên 127.0.0.1. Chạy reconnect_lab.trial() trên bản dựng chung. Bốn nháp ảnh mẫu được tạo khi chặn yêu cầu từ trang. Quản lý A-M chuyển xe 001 từ A-NV01 sang A-NV02 qua dịch vụ tại máy.

| Ca | Kết quả quan sát |
|---|---|
| D13 | Mất quyền trước khi gửi. Không ghi ảnh hoặc phiếu. Trang bỏ xe mất quyền, giữ mô tả đang nhập và khóa lưu khi chưa chọn xe. |
| D14a | Máy chủ đã ghi ảnh nhưng phản hồi bị bỏ. Trang nêu chưa rõ kết quả nhận ảnh. Không gửi phiếu. |
| D14b | Đổi người sau ghi ảnh, trước khi gửi phiếu. API từ chối phiếu với 404. Trang nêu đã nhận ảnh và từ chối phiếu. |
| D15 | Máy chủ đã ghi phiếu nhưng phản hồi bị bỏ. Trang hướng dẫn hỏi quản lý kiểm tra lịch sử. Không gửi lặp. |
| D16 | Sau tải lại, A-NV02 thấy xe nhưng không thấy nháp. A-NV01 thấy đủ bốn lý do. Sau khi giao lại xe, bốn bản vẫn khóa gửi và hủy. |

Cơ sở dữ liệu có đúng một phiếu D15, một sự kiện REPORT của A-NV01, bốn kết quả yêu cầu, ba ảnh của A-NV01, một tác vụ khớp. Hai ảnh chưa gắn vẫn còn. Không đổi quyền B5, API, SQL, khóa gửi lại hoặc hạn T05. Chỉ thêm dấu bước trong nội dung nháp mã hóa. Nháp cũ đang gửi thiếu dấu bước được cảnh báo thận trọng theo mã nguồn, chưa chạy riêng dữ liệu cũ.

D01–D04 c1464e48ec3b và 3242c2c97ea9 đạt. D05–D08 b50f378c16e1 đạt. Python 45/45, B1 21 ví dụ, API 10 ví dụ. H2-V1-20261212-01 draft.2 T01–T06 khớp 24/24. Không đổi H1, H3 hoặc V1. Kiểm tra quy trình INVOKED theo biên nhận, không kết luận về điều khiển AI.

Chỉ thử trên máy, chưa dùng thiết bị thật hoặc triển khai. Frontend và API giữ B6-C3 mở. Quyết định cho đợt tiếp theo là người tạo đánh dấu đã đối soát, ghi lý do và mã phiếu nếu có, giữ riêng bản lưu và không tự xóa hoặc gửi lại.
