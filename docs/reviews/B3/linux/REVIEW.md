# B3-C1 · Rà soát độc lập kết quả Linux

Astra · 12/12/2026 · Đề nghị **VERIFIED** cho [tiêu chí nền tảng B3-C1](../../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) trên dữ liệu tự tạo. B2-C1 và B2-C2 đã đạt theo bảng tiến độ.

Đối chiếu [kết quả và trích nhật ký](run-48984304565.json) với [quy trình](../../../../.github/workflows/b3-clean-linux.yml), [mã thử](../../../../tests/b3/run.py) và [P01–P07](../../../specs/B3_PLATFORM.md) tại b47af7d7c100596db9c1bac6e41eee378375dc42. Lượt 48984304565, lần 1, main, 75 giây, cả 13 bước thành công. Mã nguồn trong trích nhật ký trùng với phiên bản được kiểm tra. Người rà soát đọc bằng chứng tại kho, không chạy lại hay truy cập GitHub.

| Ca | Căn cứ đánh giá |
|---|---|
| P01 | Máy Ubuntu 24.04 mới, ảnh máy 20261129.29.1. Bước kiểm tra bản sao sạch, thư mục, kết nối Docker và khóa gói thành công. Mã băm khóa và ảnh PostgreSQL khớp. Dựng ứng dụng, mở web, kiểm tra dịch vụ và nhịp xử lý nền thành công. |
| P02 | Hàm config kiểm tra thiếu lần lượt sáu mục và dùng sai thư mục phục hồi. Bản trích 37 dòng ghi đủ bảy lần thoát mã 1, gồm cả dòng Rejected B3_DB_PASSWORD 1 chỉ ghi tên mục, không chứa giá trị. Chỉ in P02 OK sau khi đối chiếu dữ liệu không đổi và khởi động lại. |
| P03 | Luồng web có ảnh hoàn thành, phiên bản phiếu 3, nơi B không thấy phiếu nơi A. Mã yêu cầu d9609273-a873-479c-b651-ae635329d261 nối sự kiện với việc nền và hai nhật ký. |
| P04 | Hai kết nối đồng thời dùng cùng danh tính mẫu A-T. Trước giao 403/403, sau giao 200/409 và một lần đóng. Gửi lại trả cùng phiếu, đổi nội dung bị từ chối. 24/24 của H2 draft.2 chạy riêng bằng Python. |
| P05 | Ba mốc quanh 24 giờ lệch −1, 0 và +1 mili giây đạt. Thiếu ảnh thứ hai không để lại dữ liệu dở dang. |
| P06 | Khi việc nền bị ngắt, kiểm tra sẵn sàng báo 503. Sau khởi động lại, số dòng vẫn là 5/9/13/4/3. Hai lần nhận việc, một lần kiểm tra xong. |
| P07 | Đích riêng từ chối bản thiếu ảnh, sau bổ sung khớp dữ liệu và mã SHA-256 của bốn ảnh. Đọc được lịch sử, ghi thêm một phiếu ở đích, nguồn vẫn có năm phiếu. Kiểm tra dọn dẹp thành công. |

Giới hạn kết luận gồm một máy Linux mới và các phiên mẫu của B3. Hai kết nối của P04 chưa chứng minh hai phiên đăng nhập độc lập của B5. Chưa xác minh cài đặt trên Windows mới, vận hành thật, tương thích đầy đủ với V1 hay điều kiện phát hành. Kết quả này không cấp quyền triển khai.
