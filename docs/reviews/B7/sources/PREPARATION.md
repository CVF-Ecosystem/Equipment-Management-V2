# B7-C1 · Rà độc lập lịch nguồn và phiên bản biểu mẫu

16/12/2026 · Sol · [Phạm vi thử](../../../work_orders/B7_SOURCES_LOCAL.md) · [Ca thử](../../../specs/B7_SOURCES.md)

Phụ lục 1.1 đã ghi Git tại `f51af6f`, cho phép tách từng phần thử tại máy bằng dữ liệu tự tạo. Bảng lộ trình, phụ lục và phạm vi thử đều có 24 tiêu chí. Lượt này chỉ chọn B7-C1. Kết quả L01–L04 đã được rà riêng. B6 còn P01–P04 và B7 còn việc ghép ứng dụng, nên cả hai mốc vẫn mở. [Phụ lục](../../../roadmaps/V2_B7_LOCAL_SEQUENCE.md) · [Kết quả L01–L04](../hours/REVIEW.md)

- K03–K04 cần chọn nguồn theo xe, đơn vị và thời điểm phát sinh. Kiểm tra ngay trước và đúng 08:00 giờ Việt Nam, khi lượt đến muộn hoặc đảo thứ tự, và khi lịch thiếu hoặc chồng nhau. Hai yêu cầu cùng dùng bản 4 chỉ được ghi một lần lên bản 5. Mốc kết thúc nguồn cũ bằng mốc bắt đầu nguồn mới. Yêu cầu bị từ chối giữ nguyên dữ liệu.
- K05 cần thử lỗi sau câu đầu, vị trí vẫn 40, sau thử lại đạt 41 và chỉ có một lượt hai câu. Kiểm tra quyền trước khi tìm hoặc trả kết quả cũ. Khóa giữ nguyên mã `0007`. Nội dung đổi cùng khóa phải chờ đối soát. Lượt cũ giữ mẫu F bản 1 sau khi đổi mẫu hoặc điều chuyển.
- K09 cần phân biệt câu bắt buộc với câu tùy chọn, giữ chuỗi `0`, báo thiếu câu bắt buộc nội bộ khi bỏ trống và từ chối khoảng trắng từ H2. Mã câu lạ, câu trùng, phiên bản không hợp lệ hoặc mẫu nội bộ đã hết hiệu lực khi ghi mới đều bị từ chối. [Quy tắc dữ liệu](../../../specs/B7_CHECKLIST_DATA.md) · [Ví dụ giao tiếp](../../../specs/B7_CHECKLIST_API.md)

Đã chạy lại B1 đạt 21 ví dụ, H2 bản 0.1.0-draft.2 khớp 24/24 và Python đạt 45/45. Các bài này kiểm tra nền và đối chiếu dữ liệu, chưa chạy mô-đun mới. Bản thử giới hạn ở hai tệp mới, 150 phút và dữ liệu trong bộ nhớ. Kiểm khóa đồng thời, giao dịch bền, xác thực, màn hình, K06–K08 và đối soát thực thuộc phần tích hợp.

Kiểm tra trước giao độc lập tại `2685c0e` đạt 6/7. Mục còn thiếu là ghi nhận quyền cho đúng lượt thử (`ACT_ACTION_MISSING`). Chỉ bắt đầu sau khi điều phối hoàn tất ghi nhận này, chạy lại kiểm tra đạt và ghi Git. [Biên nhận độc lập](independent/pre-dispatch.json)
