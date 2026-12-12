# B5-C2 · Đổi người, bàn giao, thanh lý và phục hồi

12/12/2026 · [Phạm vi](../../../decisions/B5_LIFE_SCOPE.md) tại 19b362b · [C01–C05](../import/RESULT.md) · [QR trước khi chuyển](../catalog/RESULT.md) · [Mở bản thử](../../../../README.md)

Chạy `python -B tests/b5/life_lab.py` trong V2 để lần lượt thử dịch vụ và Chrome. Dùng môi trường của B5, PostgreSQL 16.14 trong Docker, Node 24.19.0, Python 3.13. Tách mỗi lượt, chỉ dùng dữ liệu tự tạo và địa chỉ 127.0.0.1. Dừng các bản thử khác trước khi dựng web.

| Kiểm tra | Bằng chứng |
|---|---|
| C06 · Lượt 10106a32af4e | Phiên thiếu, sai vai trò, người ngoài nơi và phiên bản cũ đều bị từ chối. Đổi tại T+1 ms. Thử quyền trước, đúng và sau khi đổi, gửi lại phiếu cũ bị chặn. Lịch chính thức tương lai bị hủy, giao tạm còn hạn có hiệu lực riêng. |
| C07 · Cùng lượt | Cho đề nghị khi đang có phiếu. Chặn tự nhận, sai nơi, trùng mã và xác nhận khi chưa đóng hết. Thử hủy, từ chối, lặp và hai lần nhận đồng thời. Thử tạo phiếu cùng lúc với nhận xe. Khi về A, không khôi phục phân công cũ. Lịch sử và ảnh ở nơi lập phiếu. |
| C08 · Cùng lượt | Thanh lý bị chặn khi còn phiếu, thành công sau khi đóng. Thử riêng cạnh tranh với báo hỏng. Xe rời danh sách đang hoạt động, từ chối báo mới và chặn kỹ thuật viên đọc lịch sử xe thanh lý. Quản lý vẫn xem được. Kiểm tra tập xe đầu vào cho hiệu suất hiện tại. Báo cáo đếm phiếu theo nơi vẫn giữ phiếu đã đóng, chưa chứng minh công thức hiệu suất B6. |
| C09 · fa63d78a0ace | Chrome rộng 375 px. Tạo PNG ở A, đổi người, hủy, từ chối, thử trùng mã rồi chuyển sang B. Đọc đúng các byte ảnh cũ ở A bị từ chối, B nhận B-001. Sau thanh lý cùng ảnh trả trạng thái đã thanh lý. Kiểm tra không tràn ngang ở cuối từng trang. |
| C10 · c4050d3e885a | Dừng ghi, sao lưu và phục hồi sang dự án Docker thử khác. So SHA-256 nội dung từng bảng theo thứ tự ổn định, khớp cả 28 bảng và một PNG. Thu hồi phiên trước khi mở lại dịch vụ. Từ chối phiên cũ, kiểm tra lại lịch sử, quyền và QR. |
| Mở tại máy · 86752a8ca030 | Kiểm tra lệnh phục vụ bằng đầu ra tương tác mô phỏng, HTTP 200, đăng nhập A-M, ngắt và dọn lượt thử. Không lưu mật khẩu vào hồ sơ. |

## Các lỗi đã gặp và phạm vi kết luận

- Rà mã phát hiện quyền xem lịch sử sau thanh lý và giới hạn nhận lại xe mã dài. Dùng cùng cách bỏ khoảng trắng như nhập Excel. Ca 2d59e4d2725c phát hiện mã dài 81 ký tự vượt giới hạn 80 của danh sách /v1. Riêng danh sách này trả mã nội bộ khi vượt giới hạn. V2 và QR giữ mã gốc. Đã thử chuyển đi và về với mã 81 ký tự, từ chối mã toàn khoảng trắng U+0085.
- 8547bc48b030 hết thời gian đợi QR ở nơi cũ khi giữ đối tượng tệp qua các trang. Bộ thử hiện giữ byte PNG rồi tạo đối tượng tệp trong từng trang. Lần thử tiếp theo đạt. Hoạt động gần đây trên web gắn với danh mục tại nơi đang xem, có thể chưa hiện lần từ chối xe chưa từng đến. Cơ sở dữ liệu giữ sự kiện.
- T01–T03 giữ nguyên. Kiểm tra T04–T06 qua gửi lại, phân công trước đóng, quyền và lịch sử theo nơi. 45/45 kiểm tra Python, 21 ví dụ nghiệp vụ, 10 ví dụ API trên 8 đường dẫn. H2-V1-20261212-01 bản 0.1.0-draft.2 khớp 24/24, gồm cả hai nhánh T05c. Không đổi định dạng H1–H3.
- Không thử camera, nhập tệp ngoài, người dùng thật, điện thoại thật, phục hồi đè hay triển khai. Không kết luận về điều khiển AI. Các kiểm tra quy trình ghi mức INVOKED trong biên nhận.

## Kiểm tra sau sửa phân trang

[Rà độc lập](REVIEW.md) trên 462f2aa6 và phần chênh lệch đến 11fb55a7. Bản trước lưu mã hiển thị thay cho mã sắp xếp khi phân trang. Giữ mã gốc trong con trỏ rồi mới đổi nhãn ở danh sách cũ. Lượt b4099857fa07 lấy ba trang, mỗi trang một xe, mã dài nằm giữa. Đúng thứ tự, không lặp hoặc thiếu, trang cuối không còn con trỏ. C06–C09 qua dịch vụ đạt. C10 phục hồi 5e3963ad45f9 khớp 28 bảng và ảnh, quyền và lịch sử đúng. Kiểm tra khi bàn giao 7/7, rà độc lập 8/8.

Chạy lại trên cây mã 11fb55a7cc688f0391fb1fb346a9015a26cdbe27 trước khi thêm hồ sơ.

- B3 924b076f1dd6 P01–P07 đạt, khớp 4 mã băm ảnh. Kiểm tra Python, ví dụ và H2 lặp lại đạt đúng số lượng ở trên.
- B5 c0b812ef8f42 khởi động lại giữ dữ liệu, 893c298890e2 I01–I10, G01–G09 và 64 ô quyền đạt. Chrome 24ee27951708 đạt.
- B5 danh mục fa25dcd0524b và Chrome 5b0a430e4890 đạt C02, C09. Xem trước Excel năm bảng đạt. Nhập a551e6a5dc82 và Chrome 009b66cdf916 đạt C01, C03–C05, gồm gửi đồng thời và biên 24 giờ.
- Chrome bàn giao c677a3f2bd63 đạt sau sửa phân trang. Các lần kiểm tra nhật ký đều đạt.

Đủ C01–C10 của B5-C2 trong phạm vi mẫu tại máy. Nhóm sửa chữa tiếp nhận B6-C1. Chưa kết luận về sản phẩm vận hành.
