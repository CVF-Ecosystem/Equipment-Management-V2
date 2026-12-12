# Phạm vi xác minh roadmap V2 ngày 12/12/2026

Chỉ đối chiếu V2-P0 ở cấp kế hoạch cục bộ theo yêu cầu lập roadmap. Orchestrator điều phối và reviewer độc lập kiểm tra. Nguồn chạy là Core được ghim, chính sách CORE_ONLY. Việc nâng cấp hay chạy bộ bổ sung vẫn giữ riêng. Không có lệnh giao sửa ứng dụng hoặc yêu cầu trả sửa.

Lệnh kiểm tra lần đầu, chạy từ thư mục dự án

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --phase pre-dispatch --project-root . --packet docs/roadmaps/V2_PRODUCT_MASTER_ROADMAP.md --receipt-dir docs/reviews/PLAN --json
~~~

Lưu nguyên biên nhận [lần đầu](../reviews/PLAN/pre-dispatch.json). INST, CONT, RANGE và COV đạt trong vùng làm việc chưa có commit. APPL và ROUTE không áp dụng do chỉ có README trong thư mục giao việc và chưa có phân công thi công. ACT thiếu đánh giá đầu tiên. Sau review độc lập dùng thư mục PLAN/checked để ghi kết quả kiểm tra lại. Kết quả này chỉ áp dụng đúng gói và tiêu chí đã chọn.
