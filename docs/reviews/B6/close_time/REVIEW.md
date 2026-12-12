# B6-C1 · Rà độc lập F07–F09

13/12/2026 · b6review · [Phạm vi](../../../work_orders/B6_CLOSE_TIME_LOCAL.md) · [Kết quả nhóm](RESULT.md) · [Kiểm tra](final/reviewer-fast.json)

Rà năm tệp tại 9d1597b33167c2e50dbcdb244d9abd9526e510fb sau 2b4553a. Cây mã khớp bản được giao. Điều kiện cập nhật so giờ mở với chính giờ đóng được ghi trên hàng đã khóa. Vẫn kiểm tra quyền và tra kết quả cũ. Lần đóng mới phải đúng phiên bản và trạng thái trước khi kiểm tra giờ. Lỗi dừng trước cập nhật chu kỳ, ghi sự kiện và lưu kết quả. Chỉ áp dụng qua API chung, không sửa dữ liệu cũ.

Tự chạy close_time_lab.trial() trên bản dựng chung, lượt 51fa67d979ff đạt. Cả phiếu kế hoạch và đột xuất đều bị từ chối khi sớm 1 ms. Chrome rộng 390 px hiện hướng dẫn kiểm tra giờ máy chủ, tải lại vẫn thấy việc. Phiếu kế hoạch, lịch liên kết, tổng hợp và số bản ghi không đổi. Thử lại cùng khóa hợp lệ, thời lượng 0 và 1 ms được chấp nhận. Hai phiếu có đúng hai sự kiện đóng. Gửi lại sau khi lùi giờ vẫn trả kết quả cũ và lịch chỉ hoàn thành một lần. Sai người, phiên bản cũ và đổi nội dung cùng khóa đều bị chặn. Đã đối chiếu báo cáo F01–F06, J11–J14, Python và H2 của nhóm.

Đề nghị nhận riêng F07–F09. Theo [lộ trình](../../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md), B6-C1 còn thử xung đột và tải lại trên hai phiên giao diện ở bước 3. Bước 5 cần so người thao tác, thời điểm, thời gian dừng tránh cộng trùng và số phiếu sau tải lại với dữ liệu đã lưu. Cần thử luồng trên điện thoại, kiểm tra B6-C2 trên thiết bị riêng theo hồ sơ và B6-C3 khi mất mạng, đổi phiên, tải lại trên thiết bị thật. B7-C1 chờ B6 và đặc tả B1, đối chiếu H2 nếu nhập định dạng cũ.
