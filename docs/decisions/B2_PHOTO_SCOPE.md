# B2_PHOTO · Ảnh mẫu tại máy · 12/12/2026

## Phạm vi và quyết định

Chủ dự án cho phép thử riêng ảnh tự tạo tại máy và chọn 24 giờ cho gửi lại phiếu và dùng ảnh nháp. B2-C1, B2-C2. Không sửa B2_LOCAL. Dữ liệu giả, Python chuẩn, SQLite tạm trong .cvf/runtime và 127.0.0.1 cổng tạm. Không phụ thuộc tệp hay tài khoản V1, thông tin xác thực thật, dịch vụ ngoài, công cụ bổ sung hoặc gói cài mới. B0-C2 và B5-C1 tiếp tục mở. Dùng lại mô hình vai trò, liên kết, giao dịch và thời gian B2. Không dùng ảnh thật hoặc nội dung do người khác gửi. Không công bố, di chuyển dữ liệu, commit, mở B3 hoặc tự xóa khi quá hạn.

## Đặc tả và nghiệm thu

Giả định chỉ cho bài thử là một trường file của multipart/form-data, ảnh PNG tự sinh RGB 8 bit không xen kẽ, bộ lọc dòng 0, tối đa 64 KiB mỗi ảnh, 256 KiB dữ liệu điểm ảnh sau giải nén, thân HTTP tối đa 68 KiB. Tên tệp không quyết định nơi lưu. Lưu byte và mã băm SHA-256 trong cùng giao dịch SQLite, có thể khôi phục cả hai. Chỉ vai trò vận hành. Cô lập đơn vị, chủ ảnh, khóa và nội dung. Giữ đường thử thông tin ảnh riêng, không cho nó giả làm tệp. Không mở đường đọc tệp công khai.

POST /v1/photos trả 201 khi tạo, 200 cùng mã khi gửi lại, 409 nếu khác nội dung hoặc hết hạn. Sai trường, thiếu hoặc trống trả 400, sai định dạng 415, quá hạn mức 413. Sau 24 giờ cần đối soát, không xóa tự động, không buộc ảnh đã gắn rời phiếu. Thử trước và đúng hạn, lỗi giữa giao dịch, tải gián đoạn, giới hạn 5 ảnh, gửi lại, sai người, từ chối liên kết chéo, phục hồi, kiểm tra số hàng và băm. Chạy lại bộ B2 và H2. Đánh giá độc lập trước nhận kết quả. Bằng chứng chỉ ở mức mẫu.

## Lệnh kiểm tra trước giao

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B2_PHOTO.md --receipt-dir docs/reviews/B2/photo/checked --phase pre-dispatch
~~~
