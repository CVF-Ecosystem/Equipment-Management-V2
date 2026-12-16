# Đối chiếu lại K01–K09 tại 263fd24

Tại thư mục gốc V2 chạy riêng từng đoạn qua đầu vào chuẩn của `node --input-type=module` với TZ lần lượt UTC và Asia/Ho_Chi_Minh. [Phạm vi và kết luận](RECHECK.md).

## Hai đường nhận độc lập

```js
import assert from 'node:assert/strict'
import {Periods} from './platform/b7/periods.mts'
import {Sources} from './platform/b7/sources.mts'
import {Handover} from './platform/b7/handover.mts'
const scope={site:'A',asset:'001'}, t=(day,h='06:05:10')=>Date.parse('2027-01-'+String(day).padStart(2,'0')+'T'+h+'+07:00')
const loc={...scope,from:t(1,'00:00:00'),until:null},cut=t(5,'08:00:00')
const m={id:'M',role:'manager',site:'A',active:true,assigned:[]}
const op={...m,id:'O',role:'operator',assigned:['001']},next={...op,id:'N'}
const fixtures={locations:[loc],windows:[{...loc,source:'INTERNAL',revision:4}],
 forms:[{site:'A',id:'F',version:1,effective:loc.from,publisher:m.id,questions:[{id:'Q',label:'q',required:true,ordinal:1}]}],
 streams:[{namespace:'sample',id:'main',source:'X',position:40,enabled:true}]}
const facts={monthlyDue:'2027-01-31',monthlyAlert:true,overhaul:{due:'2028-01-31',completed:null}}
const draft=(key,at,meter,value='0')=>({...scope,form:'F',version:1,key,at,meter,sourceRevision:4,answers:[{question:'Q',value}]})
function check(r,status='ACCEPTED'){assert.equal(r.status,status);return r.entry}
for(const route of ['handover','source'])for(const reverse of [false,true])for(const gap of ['115.000','115.001']){
 const p=new Periods(scope,facts),v=()=>p.view(m),last=()=>v().rows.at(-1)
 const h=new Handover(fixtures,[{...loc,operator:'O',until:t(3)},{...loc,operator:'N',from:t(3)}])
 const src=new Sources(fixtures)
 const send=(a,d,now=d.at,f)=>route==='handover'?h.submit(a,d,now,f):src.submitInternal(a,d,now,f)
 function feed(e){
  assert.equal(e.id,e.reading.submission)
  assert.equal(e.origin.revision,e.reading.sourceRevision)
  check(p.receive(e.reading))
 }
 function lock(key,now){const r=last();check(p.lock(m,{day:r.day,expectedRevision:r.revision,key},now),'SAVED')}
 const d=draft('A01',t(1,'06:00:00'),'90.000')
 check(send(op,{...d,sourceRevision:3}),'RELOAD')
 check(send(op,d,d.at,'after-reading'),'FAILED')
 const e=check(send(op,d))
 assert.deepEqual(e.missing,[]);feed(e)
 assert.deepEqual(check(send(op,d),'REPLAY'),e)
 check(send(op,{...d,meter:'91.000'}),'KEY_REUSED')
 feed(check(send(op,draft('early',t(2,'05:59:59'),'999.000'))))
 const selected={},pending=[]
 function late(){
 for(const n of (reverse?[101,100]:[100,101])){
  const o=check(send(op,draft('late'+n,t(2),n+'.000','  '),route==='source'?t(3)+1:t(2)))
  assert.deepEqual(o.missing,['Q']);selected[n]=o.reading.id;pending.push(o)
 }
 }
 if(route==='handover'){
  late();check(send(op,d,t(3)),'DENIED');check(send(next,d,t(3)),'DENIED')
 }
 feed(check(send(next,draft('Z',t(3),gap))))
 assert.equal(last().hours,gap==='115.000'?'25.000':'25.001')
 assert.equal(last().over25,gap==='115.001')
 lock('lock1',t(3))
 if(route==='source')late()
 pending.forEach(feed)
 const stale=v().proposals.at(-1);assert.ok(stale.blocked)
 check(p.resolve(m,{issue:'I1',expectedRevision:1,key:'resolve',action:'SELECT',selectedId:selected[101],reason:'checked'},t(4)),'RESOLVED')
 const prop=v().proposals.at(-1)
 assert.deepEqual(prop.proposed.map(x=>x.hours),['11.000',gap==='115.000'?'14.000':'14.001'])
 assert.equal(last().state,'CLOSED')
 const approve=q=>p.decide(m,{action:'APPROVE',proposal:q.id,expectedRevision:q.revision,key:q.id,reason:'checked'},t(4))
 check(approve(stale),'STALE');check(approve(prop),'SAVED')
 feed(check(send(next,draft('reset',t(4),'4.000'))))
 if(route==='source'){
  const change={...scope,source:'X',expectedRevision:4,from:cut,reason:'checked'}
  check(src.switchSource(m,change,cut),'CHANGED')
  check(src.switchSource({...m,id:'M2'},{...change,source:'Y'},cut),'RELOAD')
  const at='2027-01-05T08:00:00+07:00'
  const imp={...scope,source:'X',at,key:'X5',originalId:'005'}
  const request={...imp,namespace:'sample',stream:'main',position:41,form:'F',version:1,answers:[],
   reading:{...imp,value:'6.000',valid:true,previous:'4.000',submissionId:'005'}}
  check(src.importSubmission(m,request,cut,'after-reading'),'FAILED')
  const imported=check(src.importSubmission(m,request,cut))
  assert.equal(imported.origin.revision,5);feed(imported)
  assert.deepEqual(check(src.importSubmission(m,request,cut),'REPLAY'),imported)
 }else feed(check(send(next,draft('six',cut,'6.000'))))
 const issue=v().meterIssue
 const confirm={key:'confirm',issue:issue.id,expectedRevision:issue.revision,current:'6.000',elapsed:'7.000',reason:'checked'}
 check(p.confirm(m,confirm,cut),'CONFIRMED')
 if(route==='source'){
  const r=src.importReading(m,{...scope,namespace:'sample',stream:'main',position:42,source:'X',key:'X6',originalId:'006',
   at:'2027-01-06T06:05:10+07:00',value:'9.000',previous:'6.000',valid:true},t(6))
  check(r);assert.equal(r.reading.submission,null);check(p.receive(r.reading))
 }else feed(check(send(next,draft('nine',t(6),'9.000'))))
 assert.equal(last().hours,'3.000');lock('lock2',t(6))
 const before=v();check(p.confirm(m,confirm,t(6)),'REPLAY');assert.deepEqual(v(),before)
 assert.deepEqual(v().maintenance,facts)
 console.log(route,reverse,gap,last().hours,last().state)
}
```

Mỗi múi giờ in tám dòng kết thúc bằng `3.000 CLOSED`. Cột thứ hai cho biết có đảo thứ tự hai chỉ số ngày 02 hay không.

## Gián đoạn, trùng mã và kiểm nguồn

```js
import assert from 'node:assert/strict'
import {Periods} from './platform/b7/periods.mts'
import {Sources} from './platform/b7/sources.mts'
import {Handover} from './platform/b7/handover.mts'
const scope={site:'A',asset:'001'}, t=(day,h='06:05:10')=>Date.parse('2027-01-'+String(day).padStart(2,'0')+'T'+h+'+07:00')
const loc={...scope,from:t(1,'00:00:00'),until:null},cut=t(5,'08:00:00')
const m={id:'M',role:'manager',site:'A',active:true,assigned:[]}
const op={...m,id:'O',role:'operator',assigned:['001']},next={...op,id:'N'}
const fixtures={locations:[loc],windows:[{...loc,source:'INTERNAL',revision:4}],
 forms:[{site:'A',id:'F',version:1,effective:loc.from,publisher:m.id,questions:[{id:'Q',label:'q',required:true,ordinal:1}]}],
 streams:[{namespace:'sample',id:'main',source:'X',position:40,enabled:true}]}
const facts={monthlyDue:'2027-01-31',monthlyAlert:true,overhaul:{due:'2028-01-31',completed:null}}
const draft=(key,at,meter,value='0')=>({...scope,form:'F',version:1,key,at,meter,sourceRevision:4,answers:[{question:'Q',value}]})
function check(r,status='ACCEPTED'){assert.equal(r.status,status);return r.entry}
const h=new Handover(fixtures,[{...loc,operator:'O'}]),s=new Sources(fixtures),p=new Periods(scope)
const a=draft('A',t(1),'90.000'),b=draft('B',t(2),'100.000')
const first=check(h.submit(op,a,a.at)).reading, second=check(s.submitInternal(op,b,b.at)).reading
assert.equal(first.id,second.id)
check(p.receive(first,'before-commit'),'FAILED')
const retry=check(h.submit(op,a,a.at),'REPLAY').reading
check(p.receive(retry))
const saved=p.view(m)
check(p.receive(retry),'INVALID')
check(p.receive(second),'INVALID')
assert.deepEqual(p.view(m),saved)
const isolated=new Periods(scope)
check(isolated.receive({...second,site:'B'}),'OUT_OF_SCOPE')
check(isolated.receive({...second,source:'WRONG',sourceRevision:999}))
console.log(first.id,second.id,'retry after failure OK, duplicate and collision INVALID, unchecked source ACCEPTED')
```

Cả hai múi giờ cùng in `R1 R1 retry after failure OK, duplicate and collision INVALID, unchecked source ACCEPTED`.
