# B5-C1 · Rà soát độc lập tại máy

Astra, 12/12/2026 · [Phạm vi](../../work_orders/B5_LOCAL.md) · [Kết quả nhóm thực hiện](RESULT.md)

Đề nghị nhận phần B5-C1 với tài khoản tự tạo trên máy thử. Đã đọc thay đổi từ 5b776f2, cây ban đầu fedeead36e19db5326a5c26b58c1726e1221727c và hai chỉnh sửa trong cây 6c09719b8a84b29fa1dc1c162808542f4c5db466. Không còn lỗi chặn trong phạm vi này. Chưa kết luận cho vận hành thật.

## Đối chiếu mã và kết quả

Chạy độc lập `python -B tests/b5/run.py` từ gốc V2. Kết thúc 0, Node 24.19.0, PostgreSQL 16.14 tại 127.0.0.1. Cả ba lượt đạt kiểm tra nhật ký của chương trình thử.

- 083371d457b5 chuyển dữ liệu B3 có phiếu và ảnh sang B5. Đối chiếu năm bảng nghiệp vụ và ảnh sau khởi động lại. Từ chối hạ phiên bản khi còn quản trị và tài khoản, từ chối mở chế độ phiên cố định trên dữ liệu B5. Chưa chứng minh hạ phiên bản thành công hoặc khôi phục từ bản sao B5 riêng.
- 761ff4329995 đạt I01–I10, G01–G09. CS1 giữ liên kết người khi đổi tên. Mật khẩu dùng scrypt và muối riêng. Hai phiên độc lập, đăng xuất một hoặc tất cả, khóa tài khoản, tắt rồi bật nhân viên và biên hết phiên đều có kiểm tra. CS2 đạt 32 ô mỗi nơi, sáu so sánh phiên nghiệp vụ, hai lần từ chối quản trị trên phiên cũ cùng 14 thao tác nghiệp vụ bị từ chối. T05c tại A và B cho 403/403 trước giao, 200/409 khi đóng đồng thời, một sự kiện đóng mỗi nơi.
- CS3 kiểm tra theo giờ máy chủ, đầu khoảng có hiệu lực, cuối khoảng mất hiệu lực, thu hồi sớm và giữ quyền chính thức độc lập. Kiểm tra trang lịch sử và gửi lại khi mất quyền, kết quả cũ khi còn quyền và lỗi 409 đúng 24 giờ. So sánh ảnh và bảng nghiệp vụ theo từng nhóm từ chối.
- f8ed0cea744a trên Chrome đạt chuỗi quản trị, giao và thu hồi xe, báo hỏng có ảnh, giao sửa, đóng và đối chiếu đơn vị B. Số đếm cuối 1|3|4|1|1. Thử chiều rộng 320 và 390 px tại màn hình đăng nhập, thao tác ở 1280 px.

## Hai điểm đã xử lý

1. Giao diện từng coi mọi vai trò ngoài quản trị là nghiệp vụ. Người rà soát sửa ngay tại identity.tsx và thêm kiểm tra trong journey.js theo [yêu cầu tương thích](SESSION_COMPATIBILITY.md). Chỉ thay trường vai trò trong phản hồi mà trình duyệt nhận để thử giao diện. Lượt Chrome trên đã dựng lại mã sau sửa, chỉ ghi nhận đăng nhập, đọc phiên rồi đăng xuất, không mở màn hình nghiệp vụ hoặc quản trị. Máy chủ vẫn dùng tài khoản mẫu thật của lượt thử.
2. I02 ban đầu mới kiểm tra D2 còn phiên sau khi D1 thoát. Nhóm thực hiện bổ sung kiểm tra con trỏ riêng D2 dùng được sau khi D1 thoát và mất hiệu lực khi đăng xuất toàn bộ. Đã đọc phần bổ sung. Nhóm thực hiện báo lượt API a676f355bffd đạt sau sửa, tách biệt với lần chạy độc lập trước bổ sung này.

Kết quả P01–P07 và H2 lấy từ [hồ sơ của nhóm](RESULT.md). Không chạy lại hai bộ này trong lượt rà soát. Hai máy khách trên cùng máy, không có thiết bị vật lý thứ hai, dữ liệu nhân viên thật, phát hành hoặc đánh giá hành vi quản trị AI. Giữ B5-C2 và B6 riêng.

Risk: R2
Worker: B5_LOCAL implementation team
Reviewer: Astra
