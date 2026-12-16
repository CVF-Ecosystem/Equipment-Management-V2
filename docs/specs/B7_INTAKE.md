# B7-C1 · Một đầu nhận chỉ số cho Checklist

16/12/2026 · Thiết kế trên mẫu tại b2d6ad7 · [Phát hiện](../reviews/B7/RECHECK.md) · [Rà độc lập](../reviews/B7/INTAKE_REVIEW.md)

## Quyết định và giới hạn

Giữ [quy tắc dữ liệu §3](B7_CHECKLIST_DATA.md), [giao tiếp](B7_CHECKLIST_API.md), [nguồn](B7_SOURCES.md) và [liên kết](B7_LINK.md). Nhóm tích hợp B7-C1 đề xuất một đầu nhận sở hữu **một** bộ Sources, lịch phân công và các bộ Periods theo cặp đơn vị, xe trong cùng lần chạy. Cả ghi nội bộ lẫn nhập mẫu dùng chung lịch nguồn, mẫu, sổ mã và biên nhận. Không ghép hai danh sách bằng cách đổi tiền tố R1. Không trao quyền gọi thẳng thao tác nhận chỉ số của Periods cho người nhập.

Hiện [Handover](../../platform/b7/handover.mts) tạo Sources riêng, [Sources](../../platform/b7/sources.mts) cấp mã theo danh sách của nó và [Periods](../../platform/b7/periods.mts) tin số đọc đã kiểm. Chưa có lần ghi chung. Tái dùng phép tra phân công của Handover với bộ Sources chung, kiểm tra và cấp mã của Sources, chuyển nội bộ đúng bản ghi do nó tạo sang Periods. Chỉ đề xuất ghép trong bộ nhớ, tuần tự. Chưa giao sửa mã, đổi bảng, đầu nối, quyền, giao diện hoặc dịch vụ.

## Căn cứ nhận và nhận lại

1. Dùng phiên và đồng hồ tin cậy của mô hình. Kiểm tra đúng thao tác, vai trò còn hiệu lực và đơn vị trước cả khi trả kết quả cũ. Người vận hành chỉ ghi nội bộ, phải được giao xe cả lúc phát sinh lẫn lúc nhận. Quản lý đúng đơn vị mới nhập mẫu, không ghi thay người vận hành. Không tin danh sách tự khai. Không tiết lộ biên nhận của người khác. Từ chối trường ngoài hợp đồng, kể cả mã chỉ số nội bộ, cờ hợp lệ hoặc nguồn do người vận hành tự gán.
2. Nội bộ tra theo đơn vị, người, thao tác, khóa. Nhập mẫu tra theo bộ nguồn đã cấu hình, loại, nguồn và khóa gốc. Ràng buộc thêm tính duy nhất của mã gốc theo bộ và loại. Không dùng vị trí, lần thử hay tên tệp làm khóa nguồn. Giữ số 0 đầu. Phân biệt loại lượt và chỉ số dù cùng khóa. Kiểm luồng, quyền tại nơi lập và đối chiếu phạm vi trước khi dùng kết quả. Hai khóa khác nhau cùng xe và cùng giờ vẫn có thể là hai số đọc riêng.
3. So toàn bộ nội dung nghiệp vụ đã chuẩn hóa theo §3.3, gồm xe, đơn vị, thời điểm chính xác, mã gốc, mẫu và phiên bản, câu sắp theo mã, có hay không chỉ số, giá trị ba chữ số thập phân không làm tròn, previous (null khác 0), valid kiểu boolean, liên kết và phiên bản nguồn do bên gửi nội bộ cung cấp. Giữ khác biệt thiếu, null, “0”. Không đưa giờ nhận hoặc vị trí vào phép so. Cùng khóa cùng nội dung còn quyền trả REPLAY với kết quả gốc, trước khi xét mẫu hiện tại. Không tính lại kỳ hay tạo thêm sự kiện. Nội bộ đổi chỉ số cùng khóa trả KEY_REUSED. Nhập khác nội dung giữ đối soát riêng một lần, không đè bản cũ. Không tự đổi khóa hoặc hết hạn sau 24 giờ.
4. Với bản mới, xác định duy nhất đơn vị lịch sử và cửa sổ nguồn theo từng thời điểm phát sinh, gồm đầu, loại cuối. Kiểm phiên bản mẫu nội bộ lúc nhận, mẫu nhập lúc phát sinh. Nội bộ có chỉ số bắt buộc đúng sourceRevision, sai thì RELOAD. Nhập dùng luồng đã ánh xạ và phiên bản tra từ lịch, không nhận phiên bản tự khai. Nguồn không khớp hoặc thiếu ánh xạ thì chờ đối soát, không vào tổng. Không đổi nguồn khi mất kết nối.
5. Chỉ số kèm lượt nội bộ do mô hình liên kết. Khi nhập kèm, kiểm mã tham chiếu đúng mã gốc của lượt, cùng bộ, xe, nguồn và đơn vị lịch sử. Tra lịch riêng cho từng bản, không suy ra từ giờ trùng nhau. Chỉ số đứng riêng không mang liên kết. Lượt không chỉ số không tạo số đọc. Không thêm trường vào H2. Lưu nguyên nguồn gốc và liên kết, không dùng mã bên gửi làm mã nội bộ.
6. Cấp mã chỉ số bất biến, duy nhất trong bộ chung, không tái dùng mã đã ghi kể cả khi chuyển xe hoặc lưu vào lịch sử. Dùng mã đó xuyên suốt kỳ, ứng viên và quyết định. Chỉ chuyển bản mới đã kiểm, lấy từ trạng thái đang chuẩn bị ghi, không lấy từ bản sao do bên gọi trả lại. Không có thao tác công khai nhập Reading tùy ý. Nếu mã nội bộ đã tồn tại mà không có biên nhận khớp, dừng toàn lượt và báo lỗi toàn vẹn. Không coi INVALID là đã nhận.

## Một lần ghi có thể thử lại

Chuẩn bị trên bản tách biệt của toàn bộ trạng thái chịu tác động. Với nhập mẫu, kiểm vị trí luồng trước xe, rồi kỳ theo thời gian. Giữ nguồn gốc, lượt, câu trả lời, chỉ số, lịch sử, sự kiện, biên nhận, bất thường, kỳ và vị trí trong cùng lần công bố. Không đưa câu trả lời vào nhật ký. Không để tham chiếu đầu vào hay kết quả sửa dữ liệu đã lưu.

| Điểm dừng | Điều phải quan sát |
| --- | --- |
| Lỗi sau câu, sau cấp mã, trước nhận kỳ, hoặc sau khi kỳ đã tính nhưng chưa công bố | Bỏ toàn bộ bản tạm kể cả mã, đề nghị và biên nhận. Trạng thái bằng trước thử. Gửi lại cùng khóa như lần mới. |
| Nhận hợp lệ nhưng có xung đột, giảm chỉ số hoặc kỳ chốt | Ghi trọn lượt cùng kết quả chờ xử lý. Giữ kỳ chốt, chỉ lập hoặc thay đề nghị. Không nhầm chờ quyết định với lỗi ghi. |
| Số đọc đến trước mốc thay đồng hồ đã xác nhận | HISTORICAL là đã tiếp nhận vào lịch sử chờ đối soát. Không đổi mốc, không cộng giờ hoặc tạo hàng chờ thứ hai khi gửi lại. |
| Đã công bố, mất phản hồi | Cả hai phần đã ghi. Gửi lại sau kiểm quyền trả kết quả gốc, không chuyển lần hai sang kỳ, kể cả sau khi kỳ đã đổi hoặc chốt. |
| Luồng nhập ở 40, nhận 41 rồi lặp 41 hoặc cùng bản tại 42 | Lặp 41 giữ 41. Nếu 42 liên tục và được phép, chỉ xác nhận vị trí 42. Không nhảy cóc, vượt dòng chờ hay nhân đôi bản ghi. Lỗi kỹ thuật ở 41 giữ 40. |
| Nội dung nguồn cần đối soát | Tách vùng chờ theo luồng, vị trí, khóa và nội dung. Không tiến vị trí, không tạo lượt hoặc kỳ. Lặp lỗi không nhân bản chờ. |

## Điều kiện cho lần thử sau

| Mã | Ca bắt buộc và kết quả mong đợi |
| --- | --- |
| N1 · K03–K05 | Cùng xe, nội bộ 90 lúc 06 giờ ngày 01, nguồn X từ 08 giờ ngày 02 nhập 100 đúng mốc. Hai mã khác nhau, kỳ 10 giờ. Thử lượt kèm số và số đứng riêng ở hai nhánh. Đổi nguồn bằng phiên bản cũ phải thất bại. Không cho trộn hai kho cấp R1 độc lập. |
| N2 · K03, K07, K09 | Chặn sai xe, sai nơi, sai liên kết, giả nguồn WRONG hoặc phiên bản 999. Đổi người trước gửi lại không trả kết quả cũ. Thử đổi mẫu sau ghi, thiếu câu, null, “0”, sai mã và trường lạ. Kiểm trạng thái và không lộ dữ liệu khi bị từ chối. |
| N3 · K05, K06 | Thử từng điểm lỗi trong bảng cho nội bộ và nhập có chỉ số, thêm chỉ số đứng riêng ở các bước áp dụng. So toàn trạng thái, số sự kiện, mã và vị trí với lần thành công không lỗi. Mất phản hồi rồi lặp, đổi 125 thành 126 cùng khóa, sửa bản trả về, trùng mã khác nội dung đều không làm thay đổi kỳ cũ. |
| N4 · K01, K02, K06, K06b | Chạy lại [tám tổ hợp](../reviews/B7/RECHECK_PROBES.md) qua một đầu nhận, không chuyển tay. Dùng hai nhánh nội bộ suốt kỳ hoặc chuyển sang X từ 08 giờ ngày 05, hai thứ tự 100 và 101, hai mức chênh. Giữ NV01 liên tục từ ngày 01 đến hết ngày 03. Chốt lúc 06:05:10 ngày 03, sau đó 1 và 2 mili giây mới nhận hai lượt phát sinh cùng lúc 06:05:10 ngày 02. Nhánh riêng đổi người đúng lúc chốt phải chặn cả lượt muộn của người cũ và lượt hồi tố của người mới, kể cả khi thử lấy lại biên nhận không còn quyền. Kiểm 05:59:59 và 05:59:59.999, 06:00:00 giờ Việt Nam (22:59:59, 22:59:59.999 và 23:00:00 UTC ngày trước), 25.000 và 25.001, hai thứ tự xung đột, đề nghị cũ, duyệt, bác và kỳ hỗn hợp theo [quy tắc kỳ](B7_RESOLUTION.md). |
| N5 · K08 | Thử 125 → 4 → 6, xác nhận riêng 7, đến 9 chốt 3. Thử lượt trước mốc, xung đột tại mốc, giảm tiếp, phát lại sau chốt. Giữ lịch sử, hạn tháng và đại tu theo [quy tắc đồng hồ](B7_METER.md). |

Chạy UTC và Asia/Ho_Chi_Minh, toàn bộ thử B7, TypeScript strict, B1, H2 và Python, rà độc lập trước nhận. Không đổi H1–H3, T01–T06 hoặc H2-V1-20261212-01 draft.2. Lưu bền, đồng thời, quyền thật và tích hợp sau B6 thuộc nhóm tích hợp. B6, B7 và sản phẩm còn mở.
