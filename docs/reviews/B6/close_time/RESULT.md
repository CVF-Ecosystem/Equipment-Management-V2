# B6 · Đối chiếu lộ trình và kiểm tra giờ đóng phiếu

13/12/2026 · [Bước 4 và 5 của luồng đầu tiên](../../../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Phạm vi](../../../work_orders/B6_CLOSE_TIME_LOCAL.md) tại 2b4553a · [Bàn giao](returned/worker-return.json)

## Từ lúc phát hiện tới khi kiểm tra lại

Trên 7b678f7, lượt 712bd07e476a tạo và giao phiếu tại T+1000. Máy chủ mẫu lùi về T+999. Phiếu đóng được và PostgreSQL ghi chênh lệch âm 1 ms. Khi đó có một phiếu, ba sự kiện, ba kết quả yêu cầu. Mở lại B6-C1, giữ nguyên kết quả F01–F06 trong lịch sử.

Máy chủ đã khóa hàng, kiểm tra người được giao, phiên bản và trạng thái. Lệnh cập nhật trước đây không kiểm tra thứ tự hai mốc. Bổ sung điều kiện opened_ms <= thời điểm ghi ngay tại lệnh cập nhật chung. Nếu không đạt, trả 409 TIME_ORDER trước khi chuyển lịch liên kết, ghi sự kiện và kết quả. Tra yêu cầu đã thành công vẫn áp dụng quy tắc cũ. Không thay đổi đồng hồ máy tính, lược đồ, phiếu cũ hay quyền. Không khẳng định chặn ghi trực tiếp ngoài API hoặc kiểm tra mọi mốc trung gian.

## Kết quả kiểm tra

Node 24.19.0, PostgreSQL 16.14, Chrome, dữ liệu tự tạo trên 127.0.0.1. Dùng close_time_lab.trial() trên bản dựng chung. Có thể chạy riêng bằng `python -B tests/b5/close_time_lab.py`.

- F07 · f5f11710236b. Phiếu kế hoạch có lịch liên kết và phiếu đột xuất đều bị từ chối khi sớm 1 ms. Sai kỹ thuật viên trả 403, phiên bản cũ trả STALE. Chrome hiện hướng dẫn kiểm tra giờ, không nhầm với mất phản hồi. Sau Tải lại vẫn có việc. Phiếu kế hoạch vẫn ASSIGNED phiên bản 2, chưa có nội dung hoàn thành, số bản ghi, lịch liên kết và tổng hợp không đổi.
- F08 · Cùng khóa đã bị từ chối được dùng khi giờ hợp lệ. Đóng đúng giờ mở và sau 1 ms đều thành công. Khi đồng hồ lùi lần nữa, gửi lại đúng yêu cầu đã thành công trả kết quả cũ, thay nội dung trả KEY_REUSED. Lịch có đúng CREATE, LINK, COMPLETE. Hai phiếu tạo đúng hai sự kiện đóng, số mở 0, số đóng 2.
- F09 · 72d41bbc4f27 và 559690f793cc chạy lại API và Chrome F01–F06, kể cả 26 xe, 26 dòng lịch sử. e775236f3753 chạy lại J11–J14, có đại tu, đồng hồ, hoàn thành qua nửa đêm và giới hạn 24 giờ. Python 45/45, B1 21 ví dụ, API 10 ví dụ. H2-V1-20261212-01 draft.2 T01–T06 khớp 24/24. Không sửa V1 hoặc thay H1–H3, T05.

## Đối chiếu B6 trước khi chuyển B7

Rà 11 bộ kết quả trước đợt này. Mỗi bộ có báo cáo rà độc lập và biên nhận reviewer-fast mã thoát 0 với tám mục. Đây là đối chiếu hồ sơ, không phải chạy lại tất cả các bộ thử.

| Tiêu chí và bên phụ trách | Bằng chứng tại máy | Phần còn lại |
|---|---|---|
| B6-C1 · Nhóm sửa chữa | [F01–F06](../RESULT.md) kiểm tra ảnh, người báo, giao việc, đóng đồng thời, lịch sử và đếm phiếu. F07–F09 bổ sung chặn thời lượng âm. | Đối chiếu xung đột và tải bản mới trực tiếp trên hai phiên giao diện. Bước 5 còn cần hiển thị và đối chiếu người thao tác, thời điểm và thời gian dừng sau tải lại. Số mở và đóng cùng lịch sử trạng thái chưa đủ. |
| B6-C2 · Nhóm bảo trì | [J01–J06](../journal/RESULT.md), [J07–J10](../plan/RESULT.md), [J11–J14](../cycle/RESULT.md), [J15–J18](../batch/RESULT.md) bao phủ nhật ký, nhóm, tồn đọng, chuyển loại, gia hạn, đại tu, kỳ giờ và tháng, thay đồng hồ và nhập lịch. | Giữ kiểm chứng trên thiết bị riêng theo hồ sơ trước. V1 EA-05 chưa đối chiếu xong. |
| B6-C3 · Frontend và API | [Nháp](../offline/RESULT.md), [gửi lại](../queue/RESULT.md), [mở lại](../shell/RESULT.md), [đổi người](../reconnect/RESULT.md), [đối soát](../resolution/RESULT.md), [nháp cũ](../legacy/RESULT.md) bao phủ D01–D24. | Chrome trên một máy. Chưa xác nhận điện thoại thật. Chỉ mẫu riêng mở hướng dẫn tĩnh khi máy chủ ngừng phản hồi. Kết quả đối soát lưu riêng tại trình duyệt. |

Ưu tiên kiểm tra bước 3 và 5 qua trang flow trên máy trước khi mở rộng. Đối chiếu thời gian dừng theo B1, tránh cộng trùng các khoảng giao nhau. Giữ báo cáo toàn kỳ và Excel ở B8. B7-C1 phụ thuộc B6 và đặc tả B1. Có thể rà câu hỏi, mốc 06h, biên 25 giờ và dữ liệu H2 trên giấy. Chưa giao xây dựng B7, kết nối Google hoặc gửi thông báo. Không triển khai. Kiểm tra quy trình INVOKED theo biên nhận, không kết luận về điều khiển AI.
