# B7-C1 · Lặp lại kiểm tra độ bao phủ

17/12/2026 · [Kết quả và giới hạn](LOCAL_COVERAGE.md) · Tại thư mục gốc V2 ở `0fe4d7b`. Chỉ dùng dữ liệu tự tạo trong bộ nhớ.

Chạy đoạn JavaScript qua đầu vào chuẩn của `node --input-type=module` lần lượt với TZ bằng UTC và Asia/Ho_Chi_Minh. Nguồn X là cấu hình thử, không kết nối dịch vụ. Bốn biến là cấu hình nguồn ngoài, thứ tự đến, độ lệch giây và giá trị cuối. Đoạn cuối so cùng cặp chỉ số khi có và khi thiếu sự kiện thay đồng hồ.

```js
import assert from 'node:assert/strict';
import { Intake } from './platform/b7/intake.mts';
const scope={site:'A',asset:'001'},op={id:'O',site:'A',role:'operator',active:true};
const manager={...op,id:'M',role:'manager'};
const t=(day,clock='06:00:00')=>Date.parse('2027-01-0'+day+'T'+clock+'+07:00');
const loc={...scope,from:t(1,'00:00:00'),until:null};
const stream={namespace:'demo',id:'main',source:'X',position:40,enabled:false};
const form={id:'F',site:'A',version:1,effective:loc.from,publisher:'M',
 questions:[{id:'Q',label:'Q',required:true,ordinal:1}]};
function setup(streams){
 return new Intake({locations:[loc],windows:[{...loc,source:'INTERNAL',revision:4}],
 forms:[form],streams},[{...loc,operator:op.id}]);
}
const draft=(key,at,meter)=>({...scope,key,at,form:'F',version:1,
 answers:[{question:'Q',value:'0'}],meter,sourceRevision:4});
const view=m=>m.periods(manager,scope);
let cases=0;
for(const config of [[],[stream]])for(const reverse of [false,true])
for(const seconds of [0,1])for(const end of ['125.000','125.001']){
 const m=setup(config),initial=draft('one',t(1),'100.000');
 const offline=m.importReading(manager,{...scope,namespace:'demo',stream:'main',
  source:'X',key:'x',position:41,originalId:'01',at:'2027-01-01T06:00:00+07:00',
  value:'99.000',previous:null,valid:true},t(1));
 assert.equal(offline.status,'OFFLINE');
 assert.equal(m.submit(op,initial,t(1)).status,'ACCEPTED');
 assert.equal(view(m).rows[0].reason,'MISSING_START');
 const inputs=[draft('two',t(2),end),draft('extra',t(2)+seconds*1000,'130.000')];
 for(const d of reverse?inputs.reverse():inputs)assert.equal(m.submit(op,d,t(3)).status,'ACCEPTED');
 const row=view(m).rows.at(-1);
 assert.equal(row.hours,seconds?end==='125.000'?'25.000':'25.001':null);
 assert.equal(row.over25,seconds===1&&end==='125.001');
 assert.equal(view(m).issues.filter(i=>i.state==='OPEN').length,seconds?0:1);
 assert.equal(m.lock(manager,scope,{key:'L',day:row.day,expectedRevision:row.revision},t(3)).status,
  seconds?'SAVED':'BLOCKED');
 const saved=view(m);
 assert.equal(m.submit(op,initial,t(3)).status,'REPLAY');
 assert.deepEqual(view(m),saved);
 cases++;
}
console.log('verified',cases);
import { Periods } from './platform/b7/periods.mts';
const m=setup([]), p=new Periods(scope);
for(const [i,value] of ['100.000','101.000'].entries()){
 const d=draft('p'+i,t(i+1),value);
 if(i) assert.equal(m.submit(op,{...d,replaced:true},d.at).status,'INVALID');
 const accepted=m.submit(op,d,d.at);
 assert.equal(accepted.status,'ACCEPTED');
 assert.equal(p.receive({...accepted.entry.reading,replaced:i===1}).status,'ACCEPTED');
}
assert.equal(view(m).rows.at(-1).hours,'1.000');
assert.equal(view(m).meterIssue,null);
assert.equal(p.view(manager).rows.at(-1).reason,'REPLACED');
assert.equal(p.view(manager).rows.at(-1).hours,null);
console.log('no event: 1.000, caller flag: INVALID, trusted flag: REPLACED');
```

Mỗi múi giờ in hai dòng sau.

```text
verified 16
no event: 1.000, caller flag: INVALID, trusted flag: REPLACED
```

## Kiểm tra hồ sơ có trước

Chạy Python ở cùng phiên bản. Chọn biên nhận khi nhận kết quả thực hiện. Với intake, thư mục final chứa lần rà thiết kế nên dùng return. Kết quả chín bộ, 71 PASS và một mục không áp dụng.

```python
from pathlib import Path
from collections import Counter
import json,subprocess
tot=Counter()
for f in sorted(Path("docs/reviews/B7").glob("*/RESULT.md")):
 root=f.parent
 receipt=root/("return" if root.name=="intake" else "final")/"reviewer-fast.json"
 for x in (f,root/"REVIEW.md",receipt):
  assert x.read_bytes().replace(b'\r\n',b'\n')==subprocess.check_output(['git','show','0fe4d7b:'+x.as_posix()]).replace(b'\r\n',b'\n'),x
 data=json.loads(receipt.read_bytes())
 assert data['exitCode']==0 and all(r['ok'] and not r['findingCount'] for r in data['results'])
 tot.update(r['outcome'] for r in data['results'])
 print(root.name,len(data['results']))
print(tot)
```

## Bộ thử sẵn có

Chạy Node và kiểm kiểu trong PowerShell, rồi chạy ba lệnh Python.

```powershell
foreach($zone in 'UTC','Asia/Ho_Chi_Minh'){$env:TZ=$zone;
Write-Output $zone;
node --test tests/b7/*.test.mjs|Select-Object -Last 8;
if($LASTEXITCODE){throw 'tests'}};
$inputs=Get-ChildItem platform/b7/*.mts|ForEach-Object {$_.FullName};
node platform/b3/node_modules/typescript/bin/tsc --noEmit --strict --target es2023 --module nodenext --allowImportingTsExtensions $inputs;
if($LASTEXITCODE){throw 'types'};
python docs/specs/check_examples.py
python docs/specs/B2_h2_review.py
python -m unittest discover -s tests -p 'test_*.py'
```
