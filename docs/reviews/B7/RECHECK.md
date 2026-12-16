# B7-C1 · Đối chiếu lại từ gửi Checklist đến chốt kỳ

16/12/2026 · V2 tại `263fd24` · [Ba phát hiện ban đầu](CROSS_CHECK.md) · [Phép thử lặp lại](RECHECK_PROBES.md) · [Rà độc lập](RECHECK_REVIEW.md)

**Mỗi đường nhận riêng đã cho kết quả đúng trên mẫu. Khi ghép hai đường, hai chỉ số khác nhau có thể nhận cùng mã.** Không thể dựa vào kết quả này để nối trực tiếp hai nơi nhận vào phần tính kỳ.

## Điều đã kiểm tra

Dùng một xe tại đơn vị A. Với mỗi đường nhận, chạy hai thứ tự nhận chỉ số xung đột và hai mức 25.000, 25.001 giờ. Chuyển nguyên số đọc đã nhận sang phần tính kỳ bằng lệnh thử. Không tự ghép theo giờ hay tên xe. Mỗi múi giờ UTC và Asia/Ho_Chi_Minh đạt 8/8 tổ hợp. Mỗi tổ hợp kiểm phần chung và nhánh tương ứng dưới đây.

| Tiêu chí | Kết quả quan sát |
| --- | --- |
| K01, K02 | Nhận 90 lúc 06 giờ. Bỏ 999 lúc 05:59:59. Chỉ cảnh báo ở 25.001. Giữ hai ứng viên 100 và 101, chọn đúng mã của 101 dù đảo thứ tự. |
| K03, K04 | Ở nhánh Sources, nguồn X có hiệu lực từ 08 giờ ngày 05. Lần đổi thứ hai dùng phiên bản cũ phải tải lại. Lượt gắn chỉ số 6 đúng giờ chuyển mang phiên bản 5. Chỉ số 9 đứng riêng vẫn không gắn lượt. |
| K05, K09 | Ghi lỗi sau bước tạo chỉ số, thử lại thành công. Gửi lặp trả cùng kết quả, đổi số cùng khóa bị chặn. Giữ câu “0” và báo thiếu khi chỉ nhập khoảng trắng. |
| K06, K06b | Chốt trước khi chuyển hai số ngày 02 sang tính kỳ. Từ chối đề nghị cũ, giữ kỳ chốt đến khi duyệt tách 11 và 14 hoặc 14.001. Các ca kỳ hỗn hợp còn được chạy trong bộ thử riêng. |
| K07 | Ở nhánh Handover, ngày 03 người cũ không được gửi lại, người mới không được nhận lượt trước ngày được giao. Hai lượt ngày 02 đã nhận trước khi đổi người, chỉ chuyển sang tính kỳ sau chốt. Ở nhánh Sources dùng thông tin phân công cho sẵn. |
| K08 | Sau khi giảm còn 4 rồi tăng lên 6, xác nhận 7 giờ đã chạy với mốc mới 6. Chỉ số 9 tạo kỳ 3 giờ chốt được. Gửi lại xác nhận giữ nguyên toàn bộ trạng thái, hạn tháng và đại tu. |

## Hai giới hạn cần xử lý trước khi tích hợp

1. Hai bộ nhận độc lập cùng cấp `R1` cho 90 và 100. Nếu lần chuyển đầu bị ngắt trước khi ghi, lấy lại biên nhận rồi chuyển lại thì thành công. Sau khi đã ghi, chuyển lại chính số đó và chuyển số khác trùng mã đều báo `INVALID`. Kỳ không đổi. Bên chuyển không thể chỉ dựa vào thông báo này để biết lượt nào đã được nhận.
2. Phần tính kỳ chặn sai đơn vị nhưng nhận số cùng xe, cùng đơn vị khai nguồn `WRONG`, phiên bản 999. Nó giả định đầu vào đã qua kiểm tra. Đây là kết quả khi gọi trực tiếp mô hình với dữ liệu mẫu. Chưa chứng minh có đường nhập như vậy trong ứng dụng.

Nhóm tích hợp B7-C1 giữ phần còn lại. Bước tiếp theo là đặc tả và rà độc lập một nơi cấp mã, kiểm nguồn và liên kết, cách gửi lại khi ngắt trước hoặc sau khi ghi. Đối chiếu quy tắc hiện có trước khi quyết định cần sửa mã ở đâu. Chưa cấp quyền triển khai.

## Phạm vi bằng chứng

- Node 24.19.0 đạt 76/76 mỗi múi giờ, TypeScript strict đạt. Chạy lại [đoạn 1](CROSS_CHECK_PROBES.md) được 1.296 phép so khớp mỗi múi giờ trước quyết định. Các phần dùng chung hàm tính.
- B1 đạt 21 ví dụ, giao tiếp 10 ví dụ, H2 draft.2 đạt 24/24 và Python 45/45. H1–H3 và T01–T06 không đổi. Chưa xác nhận tương thích hai phía.
- Chỉ kiểm dữ liệu tự tạo trong bộ nhớ, tuần tự, chuyển thủ công giữa các phần. Chưa kiểm lưu bền, đồng thời, đăng nhập thật, thiết bị hay ứng dụng. Giữ mở B6, B7 và sản phẩm. Không sửa mã chạy. Mức kiểm tra quy trình INVOKED, không kết luận về quản trị AI.
