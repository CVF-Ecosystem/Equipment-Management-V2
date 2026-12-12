# B3 · Quyền của ba vai trò mẫu tại hai địa điểm

Ngày 12/12/2026 · 174d228 · Lượt 6b67ae438571 · [Hợp đồng](../../specs/B2_OPENAPI.json) · [Thiết kế đang xét](../../specs/B5_IDENTITY.md)

## Đối chiếu dự kiến và kết quả

Cùng xe hiển thị XN-01, cùng mã nội bộ X, cùng khóa gửi lại theo thao tác tại A và B. Mỗi ô dưới đây là mã dự kiến và đã nhận ở cả hai nơi. Có 48/48 ô đạt. Kiểm tra cả nội dung, mẫu phản hồi và mã yêu cầu qua [Lab.call](../../../tests/b3/run.py). Với 403 trong bảng, mã lỗi là ROLE. Lịch sử của từng người chỉ chứa đúng phiếu đã đóng ở nơi mình làm việc.

| Vai trò | Phiên | Xe | Ảnh | Báo hỏng | Giao sửa | Đóng | Lịch sử | Tổng hợp |
|---|---|---|---|---|---|---|---|---|
| Vận hành | 200 | 200 | 201 | 201 | 403 | 403 | 200 | 403 |
| Quản lý | 200 | 200 | 403 | 403 | 200 | 403 | 200 | 200 |
| Kỹ thuật | 200 | 200 | 403 | 403 | 403 | 200 | 200 | 403 |

Thêm 25 yêu cầu ngoài bảng. Tổng cộng 73 mã yêu cầu khác nhau trong nhật ký API. Có 33 phản hồi 200, 4 phản hồi 201, 2 phản hồi 401, 24 phản hồi 403, 8 phản hồi 404 và 2 phản hồi 409.

- Trước giao, kỹ thuật không có xe hay phiếu trong danh sách, hai lần đóng đều 403 ASSIGNEE tại mỗi nơi. Sau giao, đúng người đóng được. Đợt này đóng tuần tự. Xem [P04](RESULT.md) cho tranh chấp ghi.
- Dùng ảnh nháp nơi khác bị từ chối 409 PHOTO_UNAVAILABLE. Giao phiếu nơi khác trả 404 NOT_FOUND. Chỉ định kỹ thuật khác nơi hoặc đã tắt hoạt động trả 404 TECH. Sau đó giao đúng người vẫn nhận phiên bản 2.
- Gửi lại khi còn quyền nhận đúng phản hồi tạo ban đầu. Tắt tài khoản kỹ thuật A khiến đọc phiên và gửi lại lệnh đóng trả 401 INACTIVE. Bỏ giao xe cho vận hành A khiến danh sách rỗng, lịch sử và gửi lại báo hỏng trả 404 NOT_FOUND. Vận hành B vẫn thấy một phiếu.
- Sau các lần thu hồi, nội dung năm bảng phiếu, sự kiện, kết quả gửi lại, ảnh và việc nền cùng mã băm tệp không đổi so với ngay trước thu hồi. Số dòng lần lượt là 2, 6, 8, 2, 2. Hai yêu cầu tạo 5afba3e3-4fed-40f5-bed3-c9fb3d0657b1 và 3810c09b-7c84-4b9b-b823-f651f896e51e đều có kết quả kiểm ảnh MATCH.

## Giới hạn

Chỉ kiểm tra ứng dụng sẵn có bằng phiên mẫu cố định. Thay đổi trạng thái và phân công trực tiếp trong cơ sở dữ liệu thử riêng. Chưa kiểm tra chức năng quản trị, nhân viên khác tài khoản, thời hạn phiên, hai thiết bị độc lập, giao xe tạm, hoặc thu hồi trong lúc giao dịch đang chạy. Chưa có hai người cùng vai trò tại cùng địa điểm. Không nghiệm thu I01–I10 hay toàn bộ B3. Không thay đổi quyền, dữ liệu V1, T01–T06 hoặc cách xuất nhập.

## Lệnh đối chứng đã chạy

PowerShell tại gốc V2, cùng [điều kiện thử B3](../../decisions/B3_SCOPE.md), phụ thuộc đã có. Node 24.19.0, PostgreSQL 16.14 tại 127.0.0.1. Thoát 0. Không còn container hoặc volume của lượt sau khi dừng. Mỗi lần chạy có mã riêng. Chỉ dùng dữ liệu giả. Phần đổi quyền bên dưới chỉ tác động cơ sở dữ liệu thử do chính lượt này tạo.

~~~powershell
@'
import runpy
b = runpy.run_path("tests/b3/run.py")
b["build"]()
lab = b["Lab"]("test")
history, report = b["HISTORY"], b["REPORT"]
roles = {"O": [200,200,201,201,403,403,200,403],
         "M": [200,200,403,403,200,403,200,200],
         "T": [200,200,403,403,403,200,200,403]}
seen = set()
traces = []
def cell(actor, col, path, data=None):
    status = roles[actor[-1]][col]
    assert (actor,col) not in seen
    key = "probe"+str(col) if data is not None else None
    result = lab.call(path,actor,data,key,status,traces)
    if status == 403:
        assert result["code"] == "ROLE"
    seen.add((actor,col))
    return result

def check_site(site,other):
    o,m,t = [site+"-"+role for role in roles]
    for actor in (m,t):
        cell(actor,2,"photos",b["png"]())
        cell(actor,3,"repairs",report)
    photo = cell(o,2,"photos",b["png"]())["id"]
    body = dict(report,attachmentIds=[photo])
    before = lab.snapshot()
    assert lab.call("repairs",other+"-O",body,"foreign",409)["code"] == "PHOTO_UNAVAILABLE"
    assert before == lab.snapshot()
    ticket = cell(o,3,"repairs",body)
    path = "repairs/"+ticket["id"]
    assign = dict(version=1,assignee=t)
    work = dict(version=2,work="OK")
    assert lab.call("equipment",t)["items"] == []
    assert lab.call(history,t)["items"] == []
    before = lab.snapshot()
    for actor in (o,t):
        cell(actor,4,path+"/assign",assign)
    for actor in (o,m):
        cell(actor,5,path+"/close",work)
    for suffix in ("1","2"):
        assert lab.call(path+"/close",t,dict(work,version=1),"early"+suffix,403)["code"]=="ASSIGNEE"
    assert lab.call(path+"/assign",other+"-M",assign,"other",404)["code"]=="NOT_FOUND"
    assert lab.call(path+"/assign",m,dict(assign,assignee=other+"-T"),"cross",404)["code"]=="TECH"
    lab.sql(f"update member set active=false where id='{t}'")
    assert lab.call(path+"/assign",m,assign,"inactive",404)["code"]=="TECH"
    lab.sql(f"update member set active=true where id='{t}'")
    assert before == lab.snapshot()
    assert cell(m,4,path+"/assign",assign)["version"]==2
    closed = cell(t,5,path+"/close",work)
    assert closed == dict(ticket,state="CLOSED",version=3)
    for actor in (o,m,t):
        user = cell(actor,0,"session")
        assert (user["site"],user["member"])==(site,actor)
        assert cell(actor,1,"equipment")["items"]==[dict(id="X",code="XN-01",lifecycle="ACTIVE")]
        assert cell(actor,6,history)["items"] == [closed]
        summary = cell(actor,7,"reports/summary")
        if actor==m:
            assert summary==dict(open=0,closed=1)
    assert lab.call("repairs",o,body,"probe3")==ticket
    print(site,"matrix",len(seen),lab.counts(),flush=True)
    return body,path,work

try:
    lab.setup()
    lab.boot()
    print("run",b["ID"],flush=True)
    body,path,work = check_site("A","B")
    check_site("B","A")
    assert len(seen)==len(set(traces))==48
    assert lab.counts()=="2|6|8|2|2"
    assert lab.sql("select count(*) from jobs where result='MATCH'")=="2"
    assert lab.call(history,"A-M")["items"][0]["id"] == path.split("/")[1]
    before = lab.snapshot()
    lab.sql("update member set active=false where id='A-T'")
    for route,data,key in [("session",None,None),(path+"/close",work,"probe5")]:
        assert lab.call(route,"A-T",data,key,401)["code"]=="INACTIVE"
    lab.sql("delete from operator_equipment where site='A' and actor='A-O' and equipment='X'")
    assert lab.call("equipment","A-O")["items"]==[]
    assert lab.call(history,"A-O",status=404)["code"]=="NOT_FOUND"
    assert lab.call("repairs","A-O",body,"probe3",404)["code"]=="NOT_FOUND"
    assert len(lab.call(history,"B-O")["items"])==1
    assert lab.snapshot()==before
    print("PASS",len(seen),"matrix cells, inactive 401, revoked 404",lab.counts())
finally:
    lab.cleanup()
'@ | python -B -
~~~
## Kiểm tra bổ sung khi chuyển trang

Lượt riêng 559c83cb1c5f trên 127.0.0.1, thoát 0. Ba phiếu ở A. Ghép hai trang đúng danh sách gốc. Dùng mã đọc tiếp tại B, với quản lý A hoặc trên danh sách xe đều bị từ chối 400 CURSOR. Thu hồi xe sau trang đầu thì người vận hành mất quyền mở trang tiếp theo (404 NOT_FOUND). Quản lý cùng nơi vẫn thấy đủ ba phiếu. Năm bảng và tệp giữ nguyên, số dòng 3, 3, 3, 0, 0. Chưa có hai phiên riêng của cùng tài khoản.

~~~powershell
@'
import runpy
b = runpy.run_path("tests/b3/run.py")
b["build"]()
lab = b["Lab"]("test")
try:
    lab.setup()
    lab.boot()
    print("run", b["ID"], flush=True)
    o, h = "A-O", b["HISTORY"]
    for n in range(3):
        lab.call("repairs", o, b["REPORT"], f"page{n}", 201)
    all_rows = lab.call(h, o)["items"]
    assert len(all_rows) == 3
    first = lab.call(h+"?limit=1", o)
    url = h+"?cursor="+first["nextCursor"]
    assert first["items"] + lab.call(url, o)["items"] == all_rows
    for other in ("B-O","A-M"):
        assert lab.call(url, other, status=400)["code"]=="CURSOR"
    assert lab.call("equipment?cursor="+first["nextCursor"],o,status=400)["code"]=="CURSOR"
    before = lab.snapshot()
    lab.sql("delete from operator_equipment where site='A' and actor='A-O' and equipment='X'")
    assert lab.call(url, o, status=404)["code"]=="NOT_FOUND"
    assert lab.call(h, "A-M")["items"] == all_rows
    assert lab.snapshot() == before
    print("PASS pagination",lab.counts())
finally:
    lab.cleanup()
'@ | python -B -
~~~

## Rà soát độc lập · Astra · 12/12/2026

Đã đối chiếu hai lệnh với Lab.call, Lab.snapshot, api.ts và ma trận đề xuất B5 tại 174d228. Nhật ký 6b67ae438571 khớp thứ tự thao tác và mã trả về của 48 ô cùng 25 yêu cầu bổ sung, đủ 73 mã riêng. Hai mã tạo phiếu khớp hai lần kiểm ảnh MATCH. Lượt 559c83cb1c5f có 11 mã riêng, gồm ba lần 400 khi dùng sai con trỏ, tiếp đó 404 rồi 200 đúng thứ tự.

Chấp nhận bằng chứng giới hạn cho phiên mẫu. Nhật ký không chứa vai trò, nội dung trả về hay bản chụp bảng. Các chi tiết này dựa vào lệnh và kết quả đã ghi. Lượt phân trang chỉ in số dòng. Khi chạy lại, việc kiểm ảnh có thể còn chạy lúc so bảng việc nền vì lệnh đầu không đợi việc hoàn tất. Không chạy lại Docker khi rà soát. Chưa chứng minh hai phiên cùng người, máy sạch hay phân quyền B5 thực tế.

## Tái hiện sau rà soát

Lượt d3b0acc2a769 đã chạy lại nguyên lệnh đầu với đúng một dòng bổ sung sau khi tạo phiếu, trước dòng gán path trong check_site. Khi tái hiện dùng dòng này để chờ từng ảnh được kiểm xong trước khi so sánh bảng việc nền.

~~~python
    b["eventually"](lambda: lab.sql("select count(*) from jobs where result='MATCH'") == ("1" if site=="A" else "2"))
~~~

Kết quả 48/48, từ chối 401 và 404 sau khi thu hồi, số dòng 2, 6, 8, 2, 2. Mã thoát 0. Bản đầu được giữ lại để đối chiếu. Không thay đổi mã sản phẩm.
