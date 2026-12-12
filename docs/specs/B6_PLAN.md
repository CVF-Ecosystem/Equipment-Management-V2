# B6-C2 · Phiếu kế hoạch, chuyển loại và gia hạn

13/12/2026 · [Roadmap](../roadmaps/V2_PRODUCT_MASTER_ROADMAP.md) · [Quyết định và J05](B6_JOURNAL.md) · [B1 R06–R07](B1_B2_CONTRACT.md) · [Quyền](B5_IDENTITY.md)

Áp dụng chuẩn dự án Core 0daaeb87 bản 2026-11-01. Sau ad51310, chỉ mẫu tự tạo tại 127.0.0.1 với Docker, PostgreSQL và Chrome sẵn có. Không cài gói, dùng dữ liệu thật, camera, sửa V1, nâng workspace, triển khai hoặc kết luận về điều khiển AI.

## Quy tắc và giả định thử bản 1

Chủ dự án đã giao quản lý lập kế hoạch và chuyển loại tại nơi phụ trách, có lý do và lịch sử. Áp dụng cùng quyền này cho điều chỉnh hạn trong mẫu. Kỹ thuật chỉ ghi việc, hoàn thành phiếu đã giao như trước. Phiếu theo kế hoạch là công việc đã mở, có hạn hoàn thành. Chưa tự sinh từ lịch bảo dưỡng. Giờ lưu UTC mili giây và hiển thị theo giờ Việt Nam.

- J07 · Quản lý lập phiếu PLANNED cho xe ACTIVE cùng nơi, có mô tả, hạn tương lai và lý do. Tạo repair và event REPORT trong cùng giao dịch. Được giao, ghi nhật ký và đóng theo B6-C1, chặn điều chuyển khi còn mở. Báo hỏng cũ mặc định BREAKDOWN không hạn. Cho phép nhiều việc độc lập trên một xe theo T05. Không áp dụng cho khóa kế hoạch bảo dưỡng định kỳ.
- J08 · Chỉ khi ASSIGNED cho chuyển qua lại PLANNED và BREAKDOWN. Không cho chuyển cùng loại. Giữ mã, người phụ trách, hạn, nhật ký và lịch sử. Phiếu chưa có hạn khi chuyển sang PLANNED phải nhập hạn tương lai. Khi đã có hạn không tự thay hạn. Tách số lần thay đổi kế hoạch khỏi phiên bản 1, 2, 3 của phiếu. Không sửa lịch sử cũ.
- J09 · Gia hạn khi ASSIGNED, đã có hạn, hạn mới sau hạn hiện hành và giờ ghi. Lưu hạn trước, sau, thời điểm, số lần tăng dần, mã sự kiện, lý do và người ghi. Tính hạn hiện hành bằng resolveDeadline theo H1-V1-20261212-01 1.0.0 phần gia hạn, SHA-256 eaedc486b6522050e94f6b0166c0e209bced80227ef81982311c6604eec54349 đã kiểm tra lại. Khi cần đối soát hiển thị nhãn, để trống hạn, chặn thay đổi kế hoạch. Không suy diễn hạn từ thứ tự dòng. Giữ nguyên giờ sửa và trạng thái thực.
- J10 · Chỉ quản lý được đọc và ghi phần kế hoạch. Kiểm tra phiên và nơi trước khi trả kết quả cũ. Khóa gửi lại theo nơi và người trong 24 giờ từ lần ghi thành công đầu, cùng khóa khác nội dung hoặc từ đúng hạn trả 409. Khóa phiếu khi chuyển loại, gia hạn và đóng. Khóa xe khi tạo phiếu. Mỗi thao tác có lý do 1–500 ký tự, kiểm tra quyền trong giao dịch, không nhận tác giả hoặc thời điểm ghi từ máy khách.

## Hợp đồng thử

Cài plan.sql sau journal.sql chỉ trong lượt thử mới. Giữ các trang và đường gọi cũ. Trang /plan/index.html cho quản lý, dùng /v2/login, session, logout. GET /v2/plan trả {assets,items,technicians}. assets gồm {id,code} xe hoạt động. technicians là danh sách mã tài khoản kỹ thuật như workshop. items gồm {id,equipment,code,description,state,version,assignee,kind,revision,dueMs,review,history}. revision bằng 0 nếu chưa có thay đổi, tăng 1 cho mỗi sự kiện kế hoạch. history theo revision tăng, mỗi dòng có {id,action,actor,atMs,reason,kind,previousMs,dueMs,revision,sequence}. sequence là số lần gia hạn hoặc null. dueMs, previousMs có thể null. Giữ lịch sử tại nơi lập kể cả khi xe chuyển đi. Giao việc dùng POST /v1/repairs/:id/assign như cũ.

POST /v2/plan có Idempotency-Key. Chỉ nhận đúng các trường sau. Thành công 201, gửi lại 200, cùng kết quả {id,revision} với id là mã phiếu. Thiếu phiên 401, sai vai trò 403, ngoài nơi 404, dữ liệu sai 400, tranh chấp hoặc sai trạng thái 409.

- {action:"CREATE",equipment,description,dueMs,reason}
- {action:"CONVERT",id,revision,kind,dueMs,reason}, dueMs null nếu giữ hạn
- {action:"EXTEND",id,revision,dueMs,reason}

## Kiểm tra trước khi nhận

| Ca | Bằng chứng |
|---|---|
| J07 | Tạo, giao và đóng phiếu, mã xe trùng nơi khác, chặn chuyển xe, so số liệu và lịch sử. Thử cả báo hỏng đột xuất. |
| J08 | Trước giao, đã giao, sau đóng, chuyển hai chiều, nhập thiếu hạn, lý do trống, sai nơi, sai quyền và phiên bản cũ. |
| J09 | Hai lần gia hạn cùng giờ, hạn lùi, hạn thiếu, hạng và lý do, đọc lại sau khởi động lại. So giờ sửa và bản ghi thực. Kiểm tra lại hàm J05. |
| J10 | Gửi trùng đồng thời, mất phản hồi sau ghi, biên 24 giờ, hai thay đổi cùng phiên bản, cạnh tranh đóng và gia hạn. Chrome 390 px và máy tính, dọn dữ liệu khi đăng xuất. Chạy lại J01–J06, B6-C1, Python và H2. |

Giữ T01–T06, H2 và H3. Nhóm bảo trì giữ đại tu, mốc giờ hoặc tháng, điều chỉnh chu kỳ, đồng hồ thay, nhập trùng và kế hoạch bảo dưỡng đang mở. Không đóng B6-C2, xác nhận toàn bộ H1 hay kết luận phát hành.

~~~powershell
python -B ../.Controlled-Vibe-Framework-CVF/scripts/lib/downstream_governance/cvf_downstream_gate_runner.py run --trusted --project-root . --packet docs/work_orders/B6_PLAN_LOCAL.md --receipt-dir docs/reviews/B6/plan/checked --phase pre-dispatch
~~~
