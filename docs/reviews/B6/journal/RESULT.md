# B6-C2 · Nhật ký sửa chữa và phép tính hạn

13/12/2026 · [Quy tắc](../../../specs/B6_JOURNAL.md) · [Phạm vi 583e090](../../../work_orders/B6_JOURNAL_LOCAL.md) · [Hướng dẫn](../../../../README.md)

## Thử tại máy

Chạy `python -B tests/b5/journal_lab.py` rồi `node --test tests/b5/maintenance-rules.test.cjs` từ V2. Mỗi nhánh khởi tạo PostgreSQL 16.14 riêng trong Docker, chỉ dùng dữ liệu tự tạo. Node 24.19.0, Python và Chrome trên một máy Windows. Ứng dụng cũ vẫn chạy khi chưa có bảng nhật ký.

- J01–J03 · API 4c23a24d9445 và 3bd307b76633 kiểm tra quyền quản lý, kỹ thuật viên, vận hành và quản trị. Địa điểm B cũng có xe 001. Ngăn truy cập chéo, đặt sai người hoặc giờ ghi, ghi sau đóng và gửi lại sau chuyển xe. Hai lần ghi cùng khóa đồng thời chỉ có một dòng. Hai ghi chú cùng thời điểm có thứ tự ổn định. Dòng tiếp theo qua nửa đêm Việt Nam. Gửi lại trước hạn 1 ms giữ nguyên kết quả, đúng 24 giờ bị chặn. Khi ghi đồng thời với đóng, chỉ chấp nhận ghi trước đóng hoặc từ chối.
- J04 · Chrome 390 và 1200 px. Lượt 581727664a7d đọc ô nhập trước khi màn hình sẵn sàng. Đã sửa trình thử chờ đúng ô và thử đổi phiếu để tránh chuyển nhầm nội dung. 1bb4ad79b879 và 532254a50876 đạt. Bỏ phản hồi thật sau khi máy chủ ghi nhật ký và sau khi đóng một phiếu. Gửi lại ghi chú trả 200, không thêm dòng. Chỉ gửi lại phiếu chưa rõ kết quả. Phiên thứ hai đóng một phiếu trước khi gửi nhóm tiếp theo, giao diện báo xung đột riêng và phiếu còn lại thành công. PostgreSQL có 5 phiếu, 4 đóng, 1 chờ giao, 13 sự kiện và 13 kết quả lệnh sửa chữa. Một dòng nhật ký. Xe vẫn OPEN.
- J05 · H1-V1-20261212-01 phần gia hạn 1.0.0. SHA-256 tệp được phép đọc khớp eaedc486b6522050e94f6b0166c0e209bced80227ef81982311c6604eec54349. Dùng ví dụ tự dựng. Cùng 09 giờ ngày 07/08, lần 2 chọn 11/08 ở cả hai thứ tự. Dòng trùng y hệt không tăng số lần. Cùng thứ tự tại giờ mới nhất, khác hạn hoặc trùng mã khác lý do thì giữ phiếu, không chọn hạn. Khác giờ ưu tiên giờ mới nhất. Tách số phiếu có gia hạn khỏi số lần đã xác minh. Phản hồi V1 chỉ xác nhận các ví dụ tính toán, chưa đối chiếu đầy đủ 67 ca, báo cáo hay CSV.
- J06 · Đạt đúng mốc giờ hoặc ngày tính từ hoàn tất thực tế. Thử ngày cuối tháng, năm nhuận, đổi năm, thiếu số, thay hoặc giảm đồng hồ. Giữ cảnh báo tháng khi phần giờ cần xác nhận. Đã tái hiện sai số 0,1 cộng 0,2 làm trễ cảnh báo tại 0,3 giờ. Cộng theo chữ số thập phân và thử ngay trước, đúng mốc và dạng số mũ. Tổng 11 nhóm J05–J06 đạt.

## Đối chiếu

B6-C1 6df3979514e0 và 6bb44b2d82e0 đạt cả luồng ảnh và 26 xe, 26 phiếu. Python 45/45, 21 ví dụ B1 và 10 ví dụ API đạt. H2 draft.2 khớp 24/24. H2 không chứa bảng gia hạn. H3 và T01–T06 không thay đổi. Kiểm tra dự án phát hiện thay đổi hàm dùng chung đã ghim ở B5. Đã trả lại tệp gốc, tách hàm thử trong journal_lab.py, chạy lại và đạt 29/29.

Chỉ kiểm tra trong phiên trình duyệt hiện tại. Không triển khai, không xác nhận trên điện thoại vật lý, lưu nháp qua tải lại hay khả năng chịu tải. Kiểm tra quy trình ở mức INVOKED. Không kết luận về điều khiển AI. J05 và J06 là hàm độc lập, chưa tính trực tiếp trên phiếu đang sử dụng. B6-C2 còn mở cho nhóm bảo trì.

## Sau rà soát

Bản 5482b77f dùng tổng số phiếu cho nhãn danh sách khi lọc, còn giữ lựa chọn không hợp lệ sau khi tải lại và có thể ẩn kết quả lô nếu không còn phiếu trong danh sách. Bản 300cb738 tính nhãn theo số đang hiển thị, loại lựa chọn cũ khi làm mới và giữ kết quả từng phiếu riêng. Chrome 8be4149fc15d xác nhận thứ tự cũ trước, 0 việc mở với kỹ thuật viên và 1 phiếu tồn với quản lý, tổng 1 mở và 4 đóng. Phần lựa chọn cũ và hiển thị kết quả khi mất toàn bộ phạm vi được kiểm tra qua mã. Chưa mô phỏng chuyển hết xe trong lúc mất phản hồi đóng nhiều phiếu. 67216790f4e5 chạy lại luồng B6-C1 và phân trang đạt. 6dd4f71fca17 kiểm tra trang phục vụ tại máy với đầu ra tương tác trong bộ nhớ, đăng nhập, ngắt và dọn dữ liệu thử.
