import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculate,pairTotal} from '../../platform/b7/hours.mts';

const scope = {site:'A',asset:'001'};
const r = (id, at, value, extra={}) => ({...scope,id,at,value,valid:true,...extra});
const day = (n,time='06:00:00') => '2027-01-0'+n+'T'+time+'+07:00';
const calc = (rows,d=[]) => calculate(scope,rows,d);
const periods = rows => calc(rows).periods;
const first = r('first',day(1),'100.000');

test('L01 local midnight, inclusive 06:00, invalid and other vehicles',()=>{
  const rows = [r('old','2026-12-31T07:00:00+07:00','90.000'),
    r('before','2026-12-31T22:59:59.999Z','95.000'),
    r('edge','2026-12-31T23:00:00.000Z','100.000'),
    r('extra',day(1),'101.000',{site:'B'}),r('foreign',day(1),'103.000',{asset:'002'}),
    r('early',day(1,'06:05:00'),'102.000'),r('late',day(1,'07:00:00'),'103.000')];
  assert.deepEqual(periods(rows).map(p=>[p.day,p.end.id]),[['2026-12-31','old'],['2027-01-01','edge']]);
  assert.equal(periods(rows.filter(x=>x.id!=='edge')).at(-1).end.id,'early');
  rows[5].valid=false;
  assert.equal(periods(rows.filter(x=>x.id!=='edge')).at(-1).end.id,'late');
  assert.deepEqual(periods([rows[1]]),[]);
});

test('L02 preserve actual interval across gaps and exact threshold',()=>{
  for(const [end,expected,over] of [['125.000','25.000',false],['125.001','25.001',true],
      ['126.000','26.000',true],['100.000','0.000',false]]){
    const [a,b]=periods([r('last',day(3),end),first]);
    assert.equal(a.reason,'MISSING_START');
    assert.equal(a.hours,null);
    assert.deepEqual([b.start.day,b.end.day,b.hours,b.over25],['2027-01-01','2027-01-03',expected,over]);
  }
});

test('L02 no automatic recovery through decrease or replacement',()=>{
  for(const [value,replaced,reason] of [['4.000',false,'DECREASE'],['105.000',true,'REPLACED']]){
    const [,b,c]=periods([first,r('B',day(2),value,{replaced}),r('C',day(3),'110.000')]);
    assert.deepEqual([b.hours,b.reason,c.hours,c.reason],[null,reason,null,reason]);
  }
  const later=r('reset',day(1,'09:00:00'),'4.000',{replaced:true});
  assert.equal(periods([first,later,r('next',day(2),'106.000')])[1].reason,'REPLACED');
});

const start=r('start',day(1),'90.000');
const A=r('A',day(2,'06:05:10'),'100.000');
const B=r('B','2027-01-01T23:05:10Z','101.000');
const C=r('C',day(2,'06:05:11'),'103.000');
const choice={snapshot:calc([A,B]).conflicts[0].snapshot,select:'B',reason:'Đã đối soát'};

test('L02 later disputed replacement blocks the next calculation',()=>{
  const reset=r('reset',day(1,'07:00:00'),'4.000',{replaced:true});
  const other=r('other',reset.at,'5.000');
  for (const group of [[reset,other],[other,reset]]) {
    const result=calc([first,...group,r('after',day(2),'115.000'),r('later',day(3),'130.000')]);
    assert.equal(result.conflicts.length,1);
    for (const p of result.periods.slice(1)) {
      assert.equal(p.hours,null);
      assert.equal(p.reason,'REPLACED');
    }
  }
});

test('L03 resume only when both endpoints are independent of the dispute',()=>{
  const rows=[start,A,B,r('after',day(3),'115.000'),r('later',day(4),'130.000')];
  assert.deepEqual(periods(rows).slice(1).map(p=>p.hours),[null,null,'15.000']);
  const replaced=[{...start,replaced:true},...rows.slice(1)];
  assert.equal(periods(replaced).at(-1).reason,'REPLACED');
  assert.equal(periods(replaced).at(-1).hours,null);
});

test('L03 K01 all six orders, no mutation or fallback across conflict',()=>{
  for(const order of [[A,B,C],[A,C,B],[B,A,C],[B,C,A],[C,A,B],[C,B,A]]){
    const rows=[start,...order,r('next',day(3),'115.000')];
    const original=structuredClone(rows);
    const result=calc(rows);
    assert.deepEqual(result.conflicts.map(c=>c.ids),[['A','B']]);
    assert.deepEqual(result.periods.slice(1).map(p=>[p.hours,p.reason]),[[null,'CONFLICT'],[null,'CONFLICT']]);
    assert.equal(calc(rows,[choice]).periods[1].hours,'11.000');
    assert.equal(calc(rows,[{...choice,select:null}]).periods[1].hours,'13.000');
    assert.deepEqual(rows,original);
  }
});

test('L03 later conflict reported without replacing earlier value, equal readings share one point',()=>{
  const earlier=r('prior',day(2),'96.000');
  const result=calc([start,A,B,earlier]);
  assert.equal(result.conflicts.length,1);
  assert.equal(result.periods[1].hours,'6.000');
  const equal=calc([start,A,{...B,value:A.value}]);
  assert.equal(equal.conflicts.length,0);
  assert.equal(equal.periods.length,2);
  assert.equal(equal.periods[1].hours,'10.000');
});

test('L03 invalid or stale decisions cannot override a changed group',()=>{
  for(const d of [{...choice,reason:'  '},{...choice,select:'C'}])
    assert.throws(()=>calc([A,B],[d]),RangeError);
  assert.throws(()=>calc([A,B,{...A,id:'D'}],[choice]),/stale/);
  assert.throws(()=>calc([A,{...B,value:'102.000'}],[choice]),/stale/);
  assert.throws(()=>calc([A,B],[choice,choice]),/resolution/);
});

test('L01-L03 reject malformed and duplicate scoped inputs',()=>{
  for(const value of ['-1.000','1','01.000','1.0011','9007199254740.992',null,1])
    assert.throws(()=>calc([{...first,value}]),RangeError);
  for(const at of ['2027-02-29T06:00:00Z','2027-01-01T24:00:00Z','2027-01-01T06:00:00','bad'])
    assert.throws(()=>calc([{...first,at}]),RangeError);
  assert.throws(()=>calc([first,first]),/reading id/);
  assert.throws(()=>calc([{...first,valid:1}]),/flags/);
});

test('L04 K06 late intermediate reading splits an open interval',()=>{
  const end=r('end',day(3),'125.000');
  assert.equal(periods([first,end])[1].hours,'25.000');
  assert.deepEqual(periods([first,end,r('middle',day(2),'110.000')]).map(p=>p.hours),[null,'10.000','15.000']);
});

test('L04 K06b recompute five inputs and compare snapshots including rejection',()=>{
  const f=JSON.parse(readFileSync(new URL('../../docs/specs/B7_K06B.json',import.meta.url),'utf8'));
  const inputs=f.readings.map(x=>r(x.id,x.at,x.value));
  for(const [i,row] of [...f.states,f.alternative].entries()){
    const [,left,right]=periods(inputs.slice(0,Math.min(i+3,5)));
    assert.equal(right.start.id,row.openStart);
    assert.equal(right.hours,row.openHours.toFixed(3));
    assert.equal(left.hours,(row.proposedClosedHours??(row.openStart===row.closedEnd?row.closedHours:8)).toFixed(3));
    const used=periods(inputs.filter(x=>x.id==='R1'||x.id===row.closedEnd))[1];
    assert.equal(used.hours,row.closedHours.toFixed(3));
    const total=pairTotal({...scope,start:'R1',end:used.end.id,hours:used.hours},
      {...scope,start:right.start.id,end:'R3',hours:right.hours});
    assert.deepEqual(total,{verifiedTotal:row.verifiedTotal?.toFixed(3)??null,
      needsReconciliation:row.verifiedTotal===null});
  }
});

test('L04 no total for missing hours, cross-site or overflow',()=>{
  const l={...scope,start:'L',end:'M',hours:'9007199254740.991'};
  const h={...scope,start:'M',end:'R',hours:'0.001'};
  assert.throws(()=>pairTotal(l,h),/overflow/);
  assert.throws(()=>pairTotal(l,{...h,site:'B'}),/scope/);
  assert.equal(pairTotal(l,{...h,hours:null}).verifiedTotal,null);
});
