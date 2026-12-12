# B3-C1 · Phiếu xác minh trên máy sạch

[Phạm vi tại máy hiện có](../../decisions/B3_SCOPE.md) · [Tiêu chí gốc](../../specs/B3_PLATFORM.md) · [Đối chứng](RESULT.md)

12/12/2026. Quy trình chuẩn bị của nhóm nền tảng. Chưa có máy mới được giao. Không tự chuyển mã sang máy khác, tạo máy ảo, cài phần mềm hệ thống hoặc thay đổi Docker của người dùng. Chỉ thực hiện trên đích mới sau khi được cấp phạm vi phù hợp. Không yêu cầu chủ ứng dụng chạy thử.

## Điều kiện trước lượt xác minh

1. Ghi loại máy Windows x64 mới hoặc máy ảo khởi tạo mới, nguồn ảnh hệ điều hành, ngày khởi tạo và bằng chứng chưa từng chạy V2. Nếu máy ảo, phải chạy được Docker Linux tại chính máy đó. Không dùng lại vùng dữ liệu, ảnh PostgreSQL từ máy phát triển, bộ nhớ đệm V2, npm hoặc thư mục dựng. Giữ bằng chứng không có thông tin người dùng. Không xóa dữ liệu sẵn có để biến một máy thành máy sạch.
2. Ghi riêng cách chuẩn bị và phiên bản Git, PowerShell, Node, npm, Python, jsonschema, Chrome và Docker Compose. [Bản đối chứng](RESULT.md) dùng jsonschema 4.26.0 và Chrome trong Program Files. Chỉ dùng công cụ được phép. Nếu thiếu, ghi đúng thành phần và dừng. Kiểm tra Docker nối cục bộ qua npipe, không có DOCKER_HOST, không chuyển ngữ cảnh. Chỉ lấy gói từ npm chính thức và ảnh PostgreSQL ghim trong [Compose](../../../platform/b3/compose.yaml). Không sao chép .env, hồ sơ Chrome hay bí mật.
3. Dùng kho V2 tại gốc đã kiểm tra theo AGENTS.md, có đúng commit bên dưới. Từ PowerShell tại gốc, tạo thư mục mới trong V2, giải nén bản Git độc lập và chạy bộ thử. Chỉ dùng ảnh sinh tự động, địa chỉ 127.0.0.1 và tài nguyên riêng. Không chạy đồng thời hai lượt trong cùng thư mục.

~~~powershell
$ErrorActionPreference = 'Stop'
function Invoke-B3Check {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
$rev = 'aac2fbd1f908d4c8ab1b9942199e3e4f24bb190c'
$dir = Join-Path $pwd ('.cvf\runtime\host-' + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $dir | Out-Null
$zip = Join-Path $dir 'source.zip'
$src = Join-Path $dir 'src'
Invoke-B3Check git @('archive','--format=zip','-o',$zip,$rev)
Expand-Archive -LiteralPath $zip -DestinationPath $src
Invoke-B3Check node @('--version')
Invoke-B3Check npm.cmd @('--version')
Invoke-B3Check python @('-B','-c',"import sys,importlib.metadata as m;print(sys.version,m.version('jsonschema'))")
Invoke-B3Check docker @('compose','version')
Invoke-B3Check docker @('context','show')
Invoke-B3Check npm.cmd @('ci','--prefix',"$src\platform\b3",'--cache',"$dir\npm-cache",'--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org/')
Invoke-B3Check python @('-B',"$src\tests\b3\run.py")
Invoke-B3Check python @('-B',"$src\docs\specs\B2_h2_review.py",'draft.2')
~~~

## Biên bản phải trả

| Phần | Bằng chứng và điều kiện đạt |
|---|---|
| Nguồn và máy | Mã Git, thời điểm, tình trạng máy trước khi chuẩn bị, phiên bản công cụ, mã băm khóa và ảnh Docker, lệnh và mã thoát. Thiếu bằng chứng máy sạch thì giữ mở P01. |
| P01–P03 | Mã lượt, cổng cục bộ, khởi động web và nhịp nền, bảy lần từ chối cấu hình mã 1, hai đơn vị tách biệt và mã yêu cầu nối đến kết quả kiểm ảnh. |
| P04–P05 | Trước giao 403/403, sau giao 200/409. Không nhân đôi, ba mốc 24 giờ và hoàn tác khi thiếu ảnh. Đối chiếu H2 riêng bằng python -B docs/specs/B2_h2_review.py draft.2 trên đúng bản nguồn. |
| P06–P07 | Ghi số dòng trước và sau, mã việc, hai lần nhận và một lần xác nhận, từ chối thiếu ảnh, đối chiếu bốn SHA-256 cùng lịch sử. Bản phục hồi ghi thêm một phiếu, nguồn không đổi. |
| Kết thúc | Xác nhận đã dừng tiến trình và dọn đúng dự án Docker của lượt, ghi nơi còn bản sao và nhật ký. Không đưa tệp tạm vào Git. Nếu lỗi, giữ mã bước và bằng chứng đã lọc, dừng phần phụ thuộc. Nhóm độc lập xem lại trước khi kết luận B3-C1. |

## Đã diễn tập trên máy phát triển

Lượt 85b4560ca899, thư mục .cvf/runtime/host-55871d21, bộ nhớ đệm npm riêng. 138 gói, khóa khớp. Mã thoát chung 0. P01–P07 đạt trong giới hạn [bài thử](../../../tests/b3/run.py). P03 yêu cầu 8f654da0-3864-4422-8c8a-727f950ee666. P06 việc 106cbe83aa0842cbbd02ac07f067bca1 giữ 5 phiếu và 3 việc. P07 thiếu ảnh bị từ chối, sau phục hồi thêm phiếu thứ sáu ở đích. Docker và ảnh PostgreSQL đã có sẵn. Chưa xác minh khởi tạo trên máy mới. Không dùng kết quả này để mở triển khai.
