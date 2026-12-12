# B6-C1 · Kiểm tra giờ đóng phiếu

13/12/2026 · Sau 7b678f7 · [Luồng nghiệm thu bước 4](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Luồng ban đầu](B6_FLOW.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Mở lại B6-C1 do phát hiện mới khi rà B6. Trên mẫu 712bd07e476a, mở và phân công tại T+1000, gọi đóng tại T+999, nhận CLOSED. PostgreSQL xác nhận closed_ms − opened_ms = −1 và 1|3|3|0|0. Chỉ đổi đồng hồ giả lập có sẵn của dịch vụ thử. changeRepair ghi thẳng thời điểm máy chủ sau khi kiểm tra quyền, trạng thái và phiên bản. Phiếu, sự kiện, kết quả yêu cầu đều đã được ghi. schema.sql chưa ràng buộc thứ tự hai mốc.

Giới hạn thực hiện tại 127.0.0.1, Docker, Node, Chrome và PostgreSQL sẵn có. Chỉ sửa luồng ghi qua API chung, thông báo trang flow và bộ thử. Không sửa lược đồ, dữ liệu cũ, đồng hồ hệ thống, API bên ngoài, V1, quyền B5, hạn T05 hay cách tính kỳ bảo dưỡng. Không dữ liệu thật, camera, cài đặt, nâng workspace, phát hành hoặc triển khai.

- F07 · Nếu thời điểm máy chủ dùng cho lần đóng mới nhỏ hơn giờ mở thì trả 409 TIME_ORDER. Kiểm tra dưới khóa hàng, sau quyền, trạng thái và phiên bản, trước khi hoàn thành lịch liên kết, ghi sự kiện hoặc lưu kết quả. Trang flow hướng dẫn kiểm tra giờ máy chủ. Từ chối khi sớm 1 ms, không đổi phiếu, lịch sử, số liệu hoặc kết quả yêu cầu.
- F08 · Cho đóng đúng thời điểm mở hoặc sau 1 ms. Thử lại cùng khóa sau lần từ chối khi giờ hợp lệ. Gửi lại lệnh đã thành công phải trả kết quả cũ, không ghi thêm sự kiện hoặc tính lại lịch. Giữ kiểm tra sai người, sai phiên bản, cùng khóa khác nội dung.
- F09 · Chạy lại F01–F06, thử đóng liên kết bảo dưỡng, chạy Python và H2 draft.2 T01–T06. Đối chiếu tiêu chí B6-C1/C2/C3, ghi riêng phần còn thiếu, điều kiện trước B7-C1. Không dùng thử trên máy thay cho bằng chứng điện thoại thật.

Giữ hợp đồng H1–H3, không kết luận về điều khiển AI, không đóng toàn B6 hoặc mở triển khai B7. Nhóm sửa chữa giữ phần còn lại.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_CLOSE_TIME_LOCAL.md --receipt-dir docs/reviews/B6/close_time/checked --phase pre-dispatch
~~~
