# B6-C3 · Đối soát nháp khi xe đổi người phụ trách

13/12/2026 · Sau ca23255 · [Hàng đợi](B6_QUEUE.md) · [Nháp](B6_OFFLINE.md) · [Quyền và hạn](B1_B2_CONTRACT.md)

Chuẩn dự án Core 0daaeb87 bản 2026-11-01. Chỉ Chrome, Node, PostgreSQL và Docker có sẵn, dữ liệu tài khoản, xe và PNG tự tạo trên 127.0.0.1. Không camera, tài khoản hoặc ảnh thật, sửa V1, cài gói, nâng workspace, phát hành hoặc triển khai.

Người tạo đăng nhập trực tuyến đúng đơn vị sau tải lại, chủ động gửi từng phiếu. Khi chưa rõ kết quả chỉ gửi lại đúng nội dung cũ hoặc đối soát. Không chuyển nháp theo xe. Giữ hai hạn 24 giờ, không xóa tự động. Giả định thử lưu thêm bước đã thử trong nháp mã hóa để giải thích việc cần kiểm tra. Nháp cũ thiếu dấu bước được diễn giải thận trọng. Không suy đoán máy chủ đã ghi khi chưa nhận xác nhận.

- D13 · Lưu nháp trong trang đang mở khi chặn mạng. Quản lý giao xe cho người khác qua dịch vụ thật tại máy. Người cũ bấm gửi, phát hiện mất quyền trước ảnh, báo chưa gửi ảnh và phiếu. Cập nhật danh sách xe để tránh tiếp tục tạo nháp cho xe vừa mất quyền. Không tự đổi xe cho nội dung đang nhập.
- D14 · Ảnh đã ghi nhưng mất phản hồi, đổi người trước khi gửi lại. Không ghi thêm ảnh hay tạo phiếu. Báo chưa rõ ảnh, phiếu chưa gửi. Thử thêm đổi người ngay sau ghi ảnh trước ghi phiếu, máy chủ từ chối phiếu, giữ nháp và nêu ảnh đã nhận.
- D15 · Phiếu đã ghi nhưng mất phản hồi, đổi người trước khi gửi lại. Không tạo phiếu thứ hai. Cảnh báo có thể đã ghi, cần hỏi quản lý kiểm tra lịch sử trước khi lập lại. Không hiển thị dữ liệu máy chủ ngoài quyền.
- D16 · Sau tải lại, người mới không thấy nháp. Người cũ vẫn thấy lý do đối soát, không thể gửi hoặc hủy nháp đang đối soát kể cả khi được giao lại xe. Thử Chrome 390 và 1200 px, đối chiếu số ảnh, phiếu, người tạo và sự kiện. Chạy lại D01–D08, Python và H2 draft.2 T01–T06.

Không sửa API, SQL, quyền B5, T05 hay hợp đồng H1–H3. Chỉ hướng dẫn đối soát, chưa tự giải quyết hoặc xóa các nháp đó. Frontend và API giữ B6-C3 mở cho thiết bị thật và quyết định xử lý sau đối soát. Không kết luận về điều khiển AI.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_RECONNECT_LOCAL.md --receipt-dir docs/reviews/B6/reconnect/checked --phase pre-dispatch
~~~
