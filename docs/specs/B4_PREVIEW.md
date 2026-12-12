# B4-C1 · Phiếu và phương tiện trên máy tính và điện thoại

Nguồn yêu cầu là [B4-C1](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) và [thiết kế B0](B0_DESIGN.md). Chỉ dùng tệp tĩnh trong máy, không có API, gói ngoài, định danh hay thiết bị thật. Tên, mã và tình huống tự tạo. B3 vẫn là điều kiện để nối máy chủ.

| Ca | Thao tác và kết quả phải thấy |
|---|---|
| U1 | Người vận hành tìm xe bằng mã hoặc tên, xem hồ sơ và lịch sử, báo hỏng một lần. Mã phiếu mới xuất hiện đúng xe. |
| U2 | Đổi sang quản lý để giao việc rồi sang kỹ thuật viên để đóng. Quay lại hồ sơ còn lịch sử. Không tự chuyển vai để vượt quyền. |
| U3 | Thử lọc danh sách dài, tìm không có kết quả và bỏ lọc. Quay lại từ hồ sơ giữ từ khóa và bộ lọc. |
| U4 | Thử tải, rỗng, lỗi và mất mạng. Khi không gửi được, giữ nháp riêng theo người và xe trong bộ nhớ. Đổi người không lộ nháp, trở lại khôi phục đúng nội dung. |
| U5 | Thử ở chiều rộng nhỏ và desktop, phóng to, dùng bàn phím, đóng hộp thoại bằng Escape, khôi phục tiêu điểm, không che thao tác. |

Đánh giá bằng trình duyệt cục bộ với dữ liệu mẫu và bằng chứng kích thước. Không coi mô phỏng ngoại tuyến là khả năng đồng bộ của B6. Không tự lưu qua lần tải lại. Người dùng không phải làm QA.
