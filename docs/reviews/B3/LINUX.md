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

## Kết quả thực đo ngày 12/12/2026

[Lượt 48984304565](https://github.com/CVF-Ecosystem/Equipment-Management-V2/actions/runs/48984304565) · [Trích nhật ký và trạng thái từng bước](linux/run-48984304565.json) · [Lệnh đã chạy](../../../.github/workflows/b3-clean-linux.yml) · [Bộ thử](../../../tests/b3/run.py)

GitHub trả success ở lần gọi đầu tiên. Mã nguồn b47af7d7c100596db9c1bac6e41eee378375dc42 trùng nhật ký máy chạy. Job 150664126004 từ 21:15:16 đến 21:16:31 giờ Việt Nam. Ubuntu 24.04 x64, ảnh máy 20261129.29.1. Node 24.22.3, npm 11.19.1, Python 3.13.18, Chrome 158.0.8127.88, Docker 28.0.4, Compose 2.38.2 và PostgreSQL 16.14. Không thay đổi mã sản phẩm hoặc bài thử B3 so với aac2fbd.

| Ca | Kết quả trên máy mới |
|---|---|
| P01 | Không có thư mục dựng, phụ thuộc hay dữ liệu thử V2 lúc bắt đầu. Bộ nhớ đệm npm mới. 137 gói trên Linux, khóa SHA-256 và ảnh PostgreSQL khớp. Web, API và nhịp nền sẵn sàng. |
| P02 | Sáu cấu hình thiếu và một lần dùng sai thư mục tệp đều bị chặn với mã thoát 1. |
| P03 | Chrome gửi ảnh mẫu, báo hỏng, giao và đóng. Kiểm tra hai đơn vị cùng mã xe, một phiếu, ba sự kiện, một việc kiểm ảnh. Mã yêu cầu d9609273-a873-479c-b651-ae635329d261. |
| P04 | Trước giao 403/403, sau giao 200/409, một lần đóng. Gửi lại đúng nội dung trả cùng phiếu. |
| P05 | Ba mốc −1, 0 và +1 ms quanh hạn 24 giờ đạt. Thiếu ảnh thứ hai không để lại giao dịch dở. |
| P06 | Việc d56bcdaeddef4b38afb210a8dc0f42ec được nhận hai lần và ghi kết quả một lần. Sau khởi động lại vẫn còn 5 phiếu, 9 sự kiện, 13 kết quả gửi lại, 4 ảnh và 3 việc nền. |
| P07 | Đích phục hồi riêng từ chối thiếu ảnh. Sau khi bổ sung, bốn SHA-256 khớp và lịch sử khớp. Thêm phiếu thứ sáu chỉ ở đích. Không còn container, volume hoặc mạng thử. |

H2-V1-20261212-01 0.1.0-draft.2 khớp 24/24 qua Python. T05c trước giao không đóng, sau giao đóng một lần. Không coi đây là 24 ca NestJS. Bằng chứng lưu chọn lọc từ GitHub, không đưa tệp ảnh, mật khẩu hoặc kết nối vào Git.

Trước lần gọi và sau khi hoàn thành, ngân sách trả thêm cho Actions ở tổ chức là 0 USD, có chặn. Tại thời điểm kiểm tra sau chạy, báo cáo tháng 12 ghi nhận phí ròng Actions cho kho V2 là 0 USD. Báo cáo sử dụng có thể cập nhật trễ. Không sửa ngân sách, không đặt lịch. Không tự chạy lại khi đẩy mã. Chưa thử cài đặt trên Windows mới.
