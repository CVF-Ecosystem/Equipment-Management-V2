# B6 · Người báo xem tiếp phiếu của mình

23/12/2026 · Chủ dự án quyết định: "Đồng ý cho người báo xem tiếp phiếu, chỉ xem". Áp dụng cho S09 và S10 của [đặc tả S01–S16](../specs/B6_USABLE.md), thay phần giới hạn "trên xe đang được giao" trong hai mục đó và trong ma trận [B5](../specs/B5_IDENTITY.md) đối với phiếu do chính mình báo.

- GET /v2/my-repairs trả mọi phiếu do chính người đang đăng nhập báo tại đơn vị của mình, kể cả khi xe không còn giao cho họ, đã chuyển đi hoặc đã thanh lý. Vẫn chỉ cho OPERATOR có phiên còn hiệu lực.
- GET /v2/photos/:id cho người báo xem ảnh đã gắn vào phiếu của chính mình trong cùng điều kiện.
- Chỉ xem. Không mở lại quyền báo hỏng mới, sửa, gửi thêm ảnh, xem phiếu người khác, xem hồ sơ xe hay tra mã QR của xe đã hết giao.
- Đường /v1 và hợp đồng B2 giữ nguyên quy tắc cũ.
- Tài khoản bị khóa, nhân viên ngừng hoạt động hoặc đổi vai trò thì không xem được.

Ca thử thêm: hết hạn giao giữa hai trang vẫn đọc tiếp được phiếu của mình. Người vận hành khác cùng xe không thấy phiếu này. Sau khi hết giao, báo hỏng mới trên xe đó vẫn nhận 404. Phiếu và ảnh vẫn xem được sau khi xe chuyển đi.
