# B5-C1 · Tương thích phiên quản trị tài khoản

12/12/2026 · Rà soát thiết kế CS2 tại 65e74b9. [Chính sách và ma trận](../../specs/B5_IDENTITY.md) · [Bằng chứng ba vai trò](../B3/ROLE_MATRIX.md). Chưa thay đổi mã chạy, sơ đồ dữ liệu hay hợp đồng đang dùng. B3-C1 vẫn cần máy sạch.

## Kết luận kỹ thuật

Đề xuất giữ nguyên /v1/session của [B2 0.1.3](../../specs/B2_OPENAPI.json) cho ba vai trò hiện có. Định nghĩa riêng /v2/session cho ứng dụng B5, vẫn trả site, member và role của chính phiên đang dùng. Thêm giá trị ACCOUNT_ADMIN trong phiên bản mới. Không đổi tên quản trị thành MANAGER để phục vụ máy khách cũ vì sẽ cấp nhầm quyền phân công và tổng hợp. Đây là đề xuất phiên bản API, chưa có đường dẫn mới.

| Người dùng | /v1/session | /v2/session dự kiến | Bảy thao tác nghiệp vụ hiện có |
|---|---|---|---|
| Vận hành, quản lý, kỹ thuật | 200 với đúng vai trò cũ | 200 cùng danh tính và vai trò | Theo ma trận CS2, kiểm tra lại quyền người, xe và phiếu |
| Chỉ quản trị tài khoản | 403 ROLE khi dùng phiên hợp lệ | 200 ACCOUNT_ADMIN | 403 ROLE cho cả bảy |
| Chưa có phiên, hết phiên hoặc bị thu hồi | 401 | 401 | 401 |

Cột Phiên của quản trị trong ma trận B5 dùng phiên bản mới. Quyền quản trị chỉ áp dụng cho các chức năng tài khoản trong phạm vi được giao. Không được tự gán vai trò nghiệp vụ, cấp quyền cho chính mình qua tài khoản thay thế, giao xe tạm hoặc thực hiện công việc trên phiếu. Chưa thiết kế xong quy trình cấp quản trị đầu tiên. Không sử dụng tài khoản mặc định có mật khẩu dùng chung.

## Những điểm cần thay đổi đồng bộ khi được giao thực hiện

1. [SQLite B2](../../specs/B2_SCHEMA.sql) và [PostgreSQL B3](../../../platform/b3/schema.sql) ràng buộc role vào ba giá trị. B2 là bản đối chứng. Với B5 cần chuyển đổi dữ liệu có phiên bản và phương án quay lại đã thử. Giữ nguyên mã thành viên, liên kết nhân sự, địa điểm, người tạo và lịch sử. Nếu quay lại bản cũ còn dữ liệu quản trị, chặn chuyển đổi không tương thích thay vì xóa người hoặc đổi thành quản lý.
2. [NestJS](../../../platform/b3/api.ts) chỉ nhận sáu phiên giả. Ở truy vấn danh sách xe, hai điều kiện riêng cho OPERATOR và TECH không loại được một vai trò thứ tư. [Python B2](../../../backend/local_contract.py) cũng có cấu trúc tương tự. Đây là rủi ro khi mở rộng. Chưa có phiên quản trị chạy được tại B3. Khi thực hiện, chỉ cho phép rõ ràng các vai trò được quyền ở từng thao tác, trước truy vấn dữ liệu, ghi ảnh, đọc lại kết quả hoặc cấp mã đọc tiếp.
3. [Giao diện thử](../../../platform/b3/web/main.tsx) đọc phiên và danh sách xe đồng thời. Giao diện B5 cần đọc phiên trước, chỉ mở màn hình quản trị cho ACCOUNT_ADMIN và không tải danh mục xe, lịch sử hoặc tổng hợp. Khi đổi người phải bỏ trạng thái màn hình cũ. Vai trò không nhận diện được phải dừng an toàn. Không suy ra quyền từ hậu tố mã phiên.
4. Khi đổi quyền, kiểm tra tư cách và hiệu lực lại trên máy chủ trước mọi lần gửi lại. Mã đọc tiếp phải gắn với phiên, địa điểm, vai trò và đường dẫn. Phiên quản trị không lấy được dữ liệu của phiên nghiệp vụ cũ, kể cả cùng người. Giữ nguyên hạn 24 giờ cho nháp và gửi lại. Không mở quyền đóng phiếu ngoài T05c.

## Điều kiện thử bổ sung cho I02, I04 và I09

- Hai địa điểm A và B có xe trùng mã. Chạy lại 48 ô cũ trên cùng dữ liệu, thêm 16 ô quản trị (hai nơi × phiên mới và bảy thao tác). Hai lần đọc phiên mới thành công, 14 lần nghiệp vụ bị từ chối. Thử riêng hai lần /v1/session của quản trị đều trả 403. Kiểm tra không có nội dung phiếu, danh mục, tổng hợp, tệp mới hoặc thay đổi các bảng nghiệp vụ.
- Kiểm tra giao diện quản trị không gửi yêu cầu nghiệp vụ tự động. Thử khóa tài khoản trong cùng địa điểm và từ chối thao tác ngoài phạm vi. Xác nhận mọi phiên bị thu hồi theo chính sách, không tái sử dụng mã đọc tiếp và không nhận kết quả ghi cũ. Kiểm tra người thao tác và thời điểm trong lịch sử quản trị.
- So sánh dữ liệu trước và sau chuyển đổi, thử quay lại bằng bản sao độc lập. Nếu chưa có cách giữ nguyên quyền và lịch sử thì chưa nhận chuyển đổi. Chủ trì B5-C1 phải đưa các kiểm tra này vào phạm vi thực hiện sau B3, trước khi cho phép phiên quản trị.

## Đối chiếu đã chạy tại máy

Chạy từ gốc V2. Mỗi cấu trúc phiên đạt 10/10 kỳ vọng, gồm ba vai trò cũ, quản trị, bốn giá trị sai, thiếu vai trò và trường thừa. Bản mới chỉ là bản sao trong bộ nhớ. SQLite từ chối vai trò thứ tư và không thêm dòng. Cả tám đường dẫn có khai báo 403. Chưa thử phản hồi thật của quản trị hoặc chuyển đổi PostgreSQL. Kết quả này không xác nhận API B5.

~~~powershell
@'
import json,sqlite3
from pathlib import Path
from copy import deepcopy
from jsonschema import Draft202012Validator as Validator
spec=json.loads(Path("docs/specs/B2_OPENAPI.json").read_text(encoding="utf8"))
v1=spec["components"]["schemas"]["Session"]
roles=["OPERATOR","TECH","MANAGER"]
assert set(v1["properties"]["role"]["enum"])==set(roles)
v2=deepcopy(v1)
v2["properties"]["role"]["enum"].append("ACCOUNT_ADMIN")
cases=[(r,True,True) for r in roles]+[("ACCOUNT_ADMIN",False,True),("OTHER",False,False),("",False,False),(None,False,False),(["MANAGER","ACCOUNT_ADMIN"],False,False)]
for schema,i in [(v1,1),(v2,2)]:
    Validator.check_schema(schema)
    check=Validator(schema)
    for case in cases:
        assert check.is_valid(dict(site="A",member="M1",role=case[0]))==case[i]
    assert not check.is_valid(dict(site="A",member="M1"))
    assert not check.is_valid(dict(site="A",member="M1",role="TECH",admin=True))
    print(i,"10/10")
assert len(spec["paths"])==8
for path,op in spec["paths"].items():
    assert "403" in next(iter(op.values()))["responses"],path
db=sqlite3.connect(":memory:")
db.executescript(Path("docs/specs/B2_SCHEMA.sql").read_text(encoding="utf8"))
db.execute("insert into site values('A','Sample')")
try:
    db.execute("insert into member(site,id,employee,role) values('A','M1','E1','ACCOUNT_ADMIN')")
except sqlite3.IntegrityError as e:
    assert e.sqlite_errorname=="SQLITE_CONSTRAINT_CHECK" and "role" in str(e)
else: raise AssertionError("role")
assert db.execute("select count(*) from member").fetchone()==(0,)
db.close()
print("B2 SQLite rejected fourth role. 8/8 routes document 403")
'@ | python -B -;if($LASTEXITCODE){throw 'compatibility'}
~~~

## Rà soát độc lập ngày 12/12/2026

Đạt ở mức thiết kế CS2 tại 65e74b9. Đã đối chiếu I02, I04, I09 và ma trận B3, đọc hai truy vấn danh sách xe, ràng buộc vai trò và cách giao diện lấy dữ liệu. Chạy lại đoạn kiểm tra trên cho kết quả 10/10 ở mỗi cấu trúc phiên, SQLite từ chối thêm quản trị, 8/8 đường dẫn có khai báo 403.

Khi thực hiện, ngoài 48 ô cũ dùng /v1/session và 16 ô quản trị, cần thử riêng sáu lượt /v2/session cho ba vai trò cũ tại hai nơi. So sánh site, member và role với phiên bản cũ. Thử cả hai phiên bản khi thiếu phiên, hết hạn và đã thu hồi, đều phải trả 401. Chưa xác minh các phản hồi này trên B5 hoặc việc chuyển đổi dữ liệu.
