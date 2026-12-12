# B3_LOCAL · Thử nền tảng tại máy

Chủ dự án cho phép tải gói chính thức, dùng npm và Docker có sẵn để thử V2 tại máy. Giới hạn hai môi trường test, restore, tên dự án riêng, chỉ 127.0.0.1 và dữ liệu tạo mới. Không sửa phần mềm toàn máy, không tài khoản thật, không mở mạng nội bộ, không triển khai hoặc phân phối. Dùng thiết kế B3_PLATFORM và kết quả B2. Chạy trên bản sao sạch trong máy đang có, ghi riêng giới hạn nếu chưa có máy hoàn toàn mới. Không xóa tài nguyên của người dùng. Chỉ dừng tiến trình và dọn tài nguyên tạm đã tạo trong lượt thử cụ thể.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B3_LOCAL.md --receipt-dir docs/reviews/B3/checked --phase pre-dispatch
~~~
