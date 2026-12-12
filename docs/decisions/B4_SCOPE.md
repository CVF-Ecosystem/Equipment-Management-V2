# B4-C1 · Giới hạn thử mẫu

Chỉ tạo và kiểm tra giao diện độc lập trên máy theo yêu cầu tiếp tục roadmap. Không cài đặt, không lấy tài sản ngoài, không mở cổng mạng, không thay đổi dữ liệu B2, không dùng danh tính thật. Tệp tạm của thử nghiệm nằm trong .cvf/runtime. Kết quả và ảnh kiểm tra ở docs/reviews/B4. Lưu Git theo quyền thường trực sau khi rà soát đạt.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B4_PREVIEW.md --receipt-dir docs/reviews/B4/checked --phase pre-dispatch
~~~
