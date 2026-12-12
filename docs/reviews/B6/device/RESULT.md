# B6 · Hai hồ sơ Chrome trên cùng máy

13/12/2026 · [Phạm vi](../../../work_orders/B6_DEVICE_LOCAL.md) tại d703a94 · [Kế hoạch](../../../specs/B6_DEVICE.md) · [Bàn giao](returned/worker-return.json)

Lượt 350800e37d35 đạt G01–G04. Chrome chạy ẩn trên Windows, Node 24.19.0 và PostgreSQL 16.14 trong Docker tại máy. Bảy lần mở Chrome nối tiếp dùng hai thư mục hồ sơ riêng, cùng địa chỉ dịch vụ. Chỉ dùng tài khoản, ảnh PNG và xe mẫu.

| Lần | Hồ sơ | Kết quả quan sát |
|---|---|---|
| 1 | Hiện trường 390 px | A-NV01 lưu hai nháp mã hóa khi chặn yêu cầu trong trang, đóng Chrome không đăng xuất. |
| 2 | Văn phòng 1200 px | Cùng A-NV01 không thấy nháp. Năm số đếm đều bằng 0. |
| 3 | Hiện trường | A-NV02 không thấy nháp. A-NV01 thấy cả hai, chọn gửi riêng “G02 Đèn báo”. Trang mất phản hồi sau khi máy chủ trả 201. Gửi lại thủ công cùng khóa và nội dung nhận 200. Số đếm 1/1/2/1/1. |
| 4 | Văn phòng | A-M giao cho A-NV03. Số đếm 1/2/3/1/1. |
| 5 | Hiện trường | A-NV03 không thấy nháp người vận hành, ghi một dòng nhật ký và hoàn tất. Số đếm 1/3/4/1/1. |
| 6 | Văn phòng | A-M thấy nhật ký, việc đã làm và ba sự kiện. Không còn phiếu mở, một phiếu đóng. |
| 7 | Hiện trường | A-NV01 thấy nháp chưa gửi còn nguyên, chọn hủy và xác nhận. |

Năm số đếm lần lượt là số phiếu, sự kiện, kết quả yêu cầu, ảnh và tác vụ. Đối chiếu bằng flow_lab.evidence xác nhận một phiếu đóng, ba sự kiện REPORT → ASSIGN → CLOSE đúng người và phiên bản, bốn kết quả yêu cầu, một ảnh và một tác vụ. Mã SHA-256 ảnh và công việc khớp. Có một dòng nhật ký. Thư mục hồ sơ tạm và device-probe.js trong V2 đã được dọn.

Kiểm tra bổ sung đạt 45/45 ca Python, 21 ví dụ B1 và 10 ví dụ API trên 8 đường dẫn. H2-V1-20261212-01 draft.2 khớp danh sách tệp và 24/24 ca gồm hai nhánh T05c và T06c. SHA-256 gói là `948f4be0ec2e1ccae48e4b9269d1f1de8712f1eff2b61ea23d2d6f455e73bc26`.

G03 chỉ kiểm tra nhật ký trên phiếu báo hỏng. Chưa thử việc kế hoạch hoặc lịch liên kết qua hai hồ sơ. Mô phỏng gián đoạn trong trang đang mở, chưa chứng minh mở ứng dụng khi mất mạng. B6 còn mở. P01–P04 chờ thiết bị và quyền kết nối mạng riêng. [B7](../../../specs/B7_CHECKLIST_INPUTS.md) mới ghi đầu vào. Các kiểm tra quy trình ở mức INVOKED, không xác nhận hành vi quản trị AI.
