# B3-C1 · Xác minh riêng bằng GitHub Actions Linux

12/12/2026 · Bổ sung phạm vi xác minh theo quyết định của chủ dự án sau 9505284. Thừa hưởng [P01–P07](../../specs/B3_PLATFORM.md) và [mã thử đã rà soát](../../../tests/b3/run.py). Giữ nguyên hồ sơ B3_LOCAL đã ghim, [phép thử Windows](CLEAN_HOST.md) và quy trình kiểm tra chung. Chỉ xác minh sản phẩm hiện có. Không giao lập trình B5, không thay đổi mã ứng dụng hoặc tiêu chí. Core 0daaeb87, chuẩn phát triển dự án áp dụng cho cách ly, quyền tối thiểu và bằng chứng tái hiện.

## Phạm vi và trách nhiệm

- Điều phối xác minh [quy tắc tính phí](https://docs.github.com/en/billing/concepts/product-billing/github-actions) và [ngân sách](https://docs.github.com/en/billing/how-tos/set-up-budgets) qua GitHub trước khi chạy. Kho riêng. Chỉ chạy nếu ngân sách trả thêm của tổ chức cho Actions là 0 USD và bật chặn. Không thay đổi ngân sách. Không lưu thông tin xác thực. Không dùng máy trả phí bổ sung.
- Chỉ tạo lệnh xác minh theo yêu cầu tại .github/workflows/b3-clean-linux.yml, hồ sơ tại docs/reviews/B3 và tài liệu đồng bộ. Một máy Ubuntu 24.04 x64 tiêu chuẩn do GitHub cấp mới, tối đa 10 phút. Chỉ trên main V2 tại mã đã rà. Không kích hoạt theo lần đẩy, không tạo lịch. Chỉ đọc nội dung kho, không lưu thông tin Git, không dùng bí mật dự án, không tải lên ảnh, bản dựng hoặc bộ nhớ đệm. Chỉ tải gói chính thức và ảnh PostgreSQL đã ghim. Dữ liệu giả đi qua 127.0.0.1 trong cùng máy.
- Kiểm tra phiên bản, thư mục sạch, Docker cục bộ và nguồn gói. Chạy P01–P07, đối chiếu H2 bằng Python riêng, kiểm tra không còn tài nguyên PostgreSQL của bài thử. Ghi lệnh, mã nguồn, số lượt, kết quả và giới hạn. Dừng phần phụ thuộc nếu lỗi, giữ bằng chứng. Không công bố hay triển khai. Người rà soát độc lập kiểm tra quy trình trước khi Git lưu và kiểm tra kết quả trước khi đánh giá B3-C1.
- Máy Linux mới cho phép đánh giá điều kiện máy sạch của nền tảng B3. Không dùng kết quả để khẳng định cài trên Windows mới, phát hành B9, chuyển dữ liệu B10 hoặc chứng minh hành vi quản trị AI. Các kiểm tra quy trình chỉ ở mức INVOKED theo từng controlId trong biên nhận.

## Rà soát độc lập trước khi chạy · Astra · 12/12/2026

Đạt ở mức cấu hình. Đã đối chiếu lệnh chạy thủ công trên main, quyền đọc, giới hạn 10 phút, mã băm gói và ảnh PostgreSQL, đường dẫn Chrome cùng trình tự P01–P07 trong tests/b3/run.py. Hai môi trường thử và phục hồi dùng dữ liệu mẫu, tên riêng theo lượt, cổng nội bộ và có bước kiểm tra dọn dẹp. H2 chạy riêng. Không thấy thao tác triển khai hoặc tham chiếu bí mật dự án.

Điều phối kiểm tra lại giới hạn chi phí trước khi chạy và đối chiếu mã nguồn với nhật ký. Chưa có kết quả máy Linux mới. Chưa xác nhận B3-C1.
