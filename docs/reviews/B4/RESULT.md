# B4-C1 · Kiểm tra mẫu giao diện trên máy

12/12/2026 · [Mẫu mở trực tiếp](../../specs/B4_PREVIEW.html) · [Yêu cầu](../../specs/B4_PREVIEW.md) · [Bài thử](../../../tests/b4/check_ui.py) · [Màn hình máy tính](home-1366.png) · [Màn hình nhỏ](home-390.png)

Mốc giao việc 3a3a119. Git blob HTML trước rà soát a4f521f470a678f3b53f2dca07496381da860684. Nhóm UX dùng dữ liệu tạo trong trang, 32 xe, 58 phiếu, bốn người dùng giả thuộc ba vai trò. Mỗi người chỉ thấy phần mẫu dành cho mình.

## Bằng chứng

Chạy python -B tests/b4/check_ui.py từ thư mục gốc V2 trên Windows bằng Chrome có sẵn. Có thể đặt B4_BROWSER tới tệp Chrome khác và thêm --screenshots để tạo lại ảnh. Dùng hồ sơ tạm trong .cvf/runtime và xóa khi kết thúc. Không mở cổng hoặc cài gói.

| Ca | Thao tác và quan sát |
|---|---|
| U1 | Tìm theo tên không dấu và mã XN-01, mở hồ sơ, chặn nội dung trống. Gửi một lần tăng từ 58 lên 59 phiếu, P-1059 nằm đúng xe. Dấu ngoặc HTML hiển thị như văn bản. |
| U2 | Vai An không có nút phân công hoặc đóng. Chi giao cho Duy. Duy phải ghi việc đã làm trước khi đóng. An xem lại kết quả trong lịch sử xe. |
| U3 | Trang sau và trước, thẻ trạng thái, lọc, tìm không có kết quả, bỏ lọc. Đóng hồ sơ giữ từ khóa và trả tiêu điểm về nút mở. |
| U4 | Tải, rỗng, lỗi có đường quay lại. Mất mạng giữ nháp, không tạo phiếu. Đổi xe hoặc đổi An sang Bình không thấy nháp của An. Quay lại và gửi thành công một lần thì nháp trống. |
| U5 | Phát sự kiện bàn phím trong Chrome cho /, Enter, Escape. Xác nhận tiêu điểm và đóng hộp thoại. Đo chiều rộng trang, hộp thoại và các nút. Kiểm tra 320×680, 390×844, 1366×900 và 1280×900 với CSS zoom 200%. |

Lần đầu Chrome áp chiều rộng 504 px dù yêu cầu 320 hoặc 390 px, ảnh nhỏ bị cắt. Đã sửa công cụ dùng khung có kích thước xác định, từ chối kết quả nếu số đo không đúng. Sau sửa chạy đạt 4/4 cấu hình. Đã kiểm tra trực quan ảnh 390 và 1366. Kiểm tra lại phần độc lập đạt 45/45 V2, 21 ví dụ B1, 10 ví dụ API, 24/24 H2 bản 2.

Đây là trình duyệt máy tính mô phỏng chiều rộng điện thoại. Chưa thử thiết bị vật lý hoặc trình đọc màn hình. Phím được phát bằng mã, không phải bàn phím vật lý. Dữ liệu và vai trò chỉ mô phỏng, chưa có B3, đăng nhập B5, lưu qua tải lại hay đồng bộ ngoại tuyến B6.

## Lịch sử giao việc

[Ban đầu](initial/pre-dispatch.json) và [kiểm tra độc lập](independent/pre-dispatch.json) đều thiếu liên kết hành động. Sau khi đối chiếu sáu đánh giá độc lập và giới hạn của công cụ bổ sung, [kiểm tra trước khi giao](checked/pre-dispatch.json) đạt 7/7. [Trả việc](checked/worker-return.json). Mức INVOKED cho các mục đã chạy. Không sử dụng kết quả này để kết luận về kiểm soát AI hoặc sẵn sàng phát hành.

## Rà soát độc lập và sửa U3/U4

Astra phát hiện thao tác bỏ bộ lọc khi tìm không thấy đã tự bật lại kết nối giả. [Lượt rà đầu](checked/reviewer-fast.json) không phát hiện bằng kiểm tra hồ sơ. Ca hồi quy mới thất bại trước khi sửa ở khung 1366. Người rà soát đã sửa tại chỗ để chỉ đặt lại kết nối khi thoát trạng thái tải, lỗi hoặc danh sách rỗng. Bỏ lọc khi mất mạng giữ nguyên cảnh báo và không cho ghi.

Sau sửa, Astra và nhóm thực hiện chạy lại đạt 4/4. [Rà soát cuối](final/reviewer-fast.json) ghi 7 mục đạt, 1 không áp dụng. Mã Git cuối của HTML là 53fcefd30cc32cb42f37dfc71cd47aecc81157c8, mã bài thử là 67f3a870ff08064e9f570066118f833847a96cc0. B4-C1 đạt VERIFIED cho mẫu độc lập U1–U5. Chỉ nối API sau B3.
