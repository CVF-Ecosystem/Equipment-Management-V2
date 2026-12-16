# K01–K09 · Cách lặp lại phép đối chiếu

Đo trên bản V2 c5590a4 tại thư mục gốc, chỉ dùng bộ nhớ và dữ liệu tự tạo. [Kết luận và giới hạn](CROSS_CHECK.md). Ba đoạn sau là lệnh kiểm tra đã chạy qua đầu vào chuẩn của Node, không cần ghi tệp hoặc khởi động ứng dụng. Mỗi đoạn chạy riêng bằng `node --input-type=module`. Dùng TZ lần lượt UTC và Asia/Ho_Chi_Minh. Chạy lại trên mã mới có thể cho kết quả khác.

## 1. Mốc giờ trước khi có quyết định

So sánh 216 kết hợp của ba ngày sau ngày đầu, mỗi kết hợp dùng cả thứ tự xuôi và đảo. Một phép so xét toàn bộ chuỗi kết quả của một mô hình. Cùng dùng calculate nên đây là kiểm tra sự nhất quán, không phải ba cách xác minh độc lập công thức.

```js
import {calculate} from './platform/b7/hours.mts'
import {Periods} from './platform/b7/periods.mts'
import {MeterHistory} from './platform/b7/handover.mts'
import {Conflicts} from './platform/b7/conflicts.mts'
import assert from 'node:assert/strict'
const s={site:'A',asset:'001'},m={id:'M',site:'A',active:true,role:'manager'}
const facts={monthlyDue:'2027-01-31',monthlyAlert:true,overhaul:{due:'2028-01-31',completed:null}}
function day(d,k){
 const r=(id,n,at='06:00:00',replaced=false)=>({...s,id:id+d,value:n+'.000',valid:true,at:'2027-01-0'+d+'T'+at+'+07:00',replaced})
 const n=100+10*d,a=r('a',n)
 return [[a],[a,r('b',n)],[a,r('b',n+1)],[r('a',n,'06:00:00',true)],[r('a',4)],[a,r('b',n+1,'07:00:00'),r('c',n+2,'07:00:00')]][k]
}
const trim=rows=>rows.map(p=>[p.day,p.start?.id,p.end?.id,p.hours,p.reason,p.over25])
let checks=0
for(let i=0;i<216;i++)for(const reverse of [false,true]){
 const rows=[...day(1,0),...day(2,i%6),...day(3,Math.floor(i/6)%6),...day(4,Math.floor(i/36))]
 const expected=trim(calculate(s,rows).periods)
 if(reverse)rows.reverse()
 const p=new Periods(s),c=new Conflicts(s),h=new MeterHistory(s,[],facts)
 for(const r of rows){p.receive(r);c.receive(r);h.addReading(r)}
 for(const observed of [p.view(m).rows,c.view(m).periods,h.view(m).periods]){
   assert.deepEqual(trim(observed),expected)
   checks++
 }
}
console.log(process.env.TZ,checks)
```

## 2. Lượt gắn chỉ số gửi lại

Chuyển tên trường từ ba ví dụ accept, retry và changed sang bản thử nội bộ. Cố ý truyền thêm hai trường meter và sourceRevision từ mẫu qua JavaScript. Chúng nằm ngoài kiểu dữ liệu Internal. Cột cuối cho biết kết quả có mang trường meter hay không. Không gọi API.

```js
import {Sources} from './platform/b7/sources.mts'
import {Handover} from './platform/b7/handover.mts'
import api from './docs/specs/B7_CHECKLIST_API.json' with {type:'json'}
const examples=Object.values(api).find(v=>Array.isArray(v)&&v.some(i=>i.id==='accept'))
const scope={site:'A',asset:'001'}, start=Date.parse('2027-01-01T00:00:00+07:00')
const location={...scope,from:start,until:null},actor={id:'NV01',role:'operator',active:true,site:'A',assigned:['001']}
const fixtures={windows:[{...location,source:'INTERNAL',revision:4}],locations:[location],streams:[],forms:[{site:'A',id:'F',version:1,effective:start,questions:[{id:'Q1',required:true}]}]}
const src=new Sources(fixtures),handover=new Handover(fixtures,[{...location,operator:actor.id}])
for(const id of ['accept','retry','changed']){
 const {body:b,key}=examples.find(i=>i.id===id)
 const draft={...scope,at:Date.parse(b.at),form:b.formId,version:b.formVersion,answers:b.answers.map(a=>({question:a.id,value:a.value})),key,meter:b.meter,sourceRevision:b.sourceRevision}
 const res=src.submitInternal(actor,draft,draft.at)
 console.log(id,b.meter,res.status,handover.submit(actor,draft,draft.at).status,res.entry?.origin.revision,Object.hasOwn(res.entry??{},'meter'))
}
```

## 3. Sau khi chọn chỉ số hoặc xác nhận thay đồng hồ

Cấp cùng dữ liệu cho từng mô hình. Chỉ đưa quyết định vào mô hình có phương thức tương ứng. Quan sát đầu ra các mô hình riêng, không thêm cách nối giả định.

```js
import {calculate} from './platform/b7/hours.mts'
import {Periods} from './platform/b7/periods.mts'
import {MeterHistory} from './platform/b7/handover.mts'
import {Conflicts} from './platform/b7/conflicts.mts'
import assert from 'node:assert/strict'
const s={site:'A',asset:'001'},m={id:'M',site:'A',active:true,role:'manager'}
const facts={monthlyDue:'2027-01-31',monthlyAlert:true,overhaul:{due:'2028-01-31',completed:null}}

const at=Date.parse('2027-01-07T09:00:00+07:00')
function models(values){
 const p=new Periods(s),c=new Conflicts(s),h=new MeterHistory(s,[],facts)
 for(const [id,d,n] of values){
  const r={...s,id,at:'2027-01-0'+d+'T06:05:00+07:00',value:n+'.000',valid:true}
  h.addReading(r);p.receive(r);c.receive(r)
 }
 return {p,c,h}
}
for(const action of ['SELECT','EXCLUDE_ALL']){
 const {p,c,h}=models([['O',1,90],['A',2,100],['B',2,101]])
 const r={...s,id:'C',at:'2027-01-02T06:05:01+07:00',value:'103.000',valid:true}
 h.addReading(r);p.receive(r);c.receive(r)
 console.log(action,c.resolve(m,{action,issue:'I1',key:'k',expectedRevision:1,reason:'verified',...(action==='SELECT'?{selectedId:'B'}:{})},at).decision.hours,h.view(m).periods.at(-1).reason,p.view(m).rows.at(-1).reason)
}
const {p,c,h}=models([['a',1,125],['b',2,4],['c',3,6]])
const issue=h.view(m).issue
console.log(h.confirm(m,{issue:issue.id,key:'M',expectedRevision:issue.revision,reason:'replace',elapsed:'7.000',current:'6.000'},at).status)
const r={...s,id:'d',at:'2027-01-08T06:05:00+07:00',value:'9.000',valid:true}
h.addReading(r);p.receive(r);c.receive(r)
const last=p.view(m).rows.at(-1)
console.log('after',h.view(m).periods.at(-1).hours,c.view(m).periods.at(-1).reason,last.reason,p.lock(m,{key:'L',day:last.day,expectedRevision:last.revision},at+86400000).status)

```


## Kết quả theo thứ tự ba đoạn trên

```text
v24.19.0
UTC 1296
accept 125.000 ACCEPTED ACCEPTED 4 false
retry 125.000 REPLAY REPLAY 4 false
changed 126.000 REPLAY REPLAY 4 false
SELECT 11.000 CONFLICT CONFLICT
EXCLUDE_ALL 13.000 CONFLICT CONFLICT
CONFIRMED
after 3.000 DECREASE DECREASE BLOCKED
v24.19.0
Asia/Ho_Chi_Minh 1296
accept 125.000 ACCEPTED ACCEPTED 4 false
retry 125.000 REPLAY REPLAY 4 false
changed 126.000 REPLAY REPLAY 4 false
SELECT 11.000 CONFLICT CONFLICT
EXCLUDE_ALL 13.000 CONFLICT CONFLICT
CONFIRMED
after 3.000 DECREASE DECREASE BLOCKED
```
