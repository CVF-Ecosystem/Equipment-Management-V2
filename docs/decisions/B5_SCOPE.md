# B5-C1 · Phạm vi thử tài khoản tại máy

Chủ dự án giao tiếp tục roadmap và duyệt CS1–CS3. Chỉ dùng nhân viên, xe, mật khẩu, phiên và ảnh tự tạo trong lượt thử. Không dùng tài khoản GitHub làm tài khoản ứng dụng. Docker và npm đã có trên máy, chỉ 127.0.0.1. Không kết nối dịch vụ danh tính, không mở LAN, không cài hệ thống hoặc chuyển dữ liệu thật. Không thay đổi cấu hình workspace. Git chỉ lưu mã và bằng chứng đã rà soát, không đưa thông tin xác thực hay dữ liệu tạm vào kho.

Dùng riêng chế độ B5 với cơ sở dữ liệu thử tạo theo lượt từ B3. Quản trị đầu tiên của mỗi nơi chỉ do trình tạo dữ liệu mẫu khởi tạo với mật khẩu ngẫu nhiên. Không có chức năng tự nhận quyền quản trị. Tài khoản mới chỉ gắn nhân viên cùng nơi đã định vai trò nghiệp vụ. Một nhân viên không có hai tài khoản trong cùng nơi. Không cấp quản trị qua biểu mẫu. Tắt nhân viên hoặc khóa tài khoản làm mất quyền mọi phiên. Phiên D1 và D2 là hai máy khách độc lập tại máy thử, không suy ra đã thử thiết bị vật lý.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B5_LOCAL.md --receipt-dir docs/reviews/B5/checked --phase pre-dispatch
~~~
