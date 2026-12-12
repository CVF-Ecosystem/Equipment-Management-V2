const {test} = require('node:test');
const assert = require('node:assert/strict');
const {resolveDeadline,extensionTotals,nextService}=require('../../platform/b3/dist/maintenance-rules.js');
const day=n=>'2026-08-'+n+'T00:00:00+07:00';
const original=day('09');
const a={ticket:'T',id:'GH1',recorded:'2026-08-07T09:00:00+07:00',previous:original,due:day(10),sequence:1,reason:'Đợi phụ tùng'};
const b={...a,id:'GH2',previous:a.due,due:day(11),sequence:'02'};
const resolve=rows=>resolveDeadline('T',original,rows);
function both(rows,expected,count){
  for(const input of [rows,rows.slice().reverse()]){
    const result=resolve(input);
    assert.equal(result.review,expected===null);
    assert.equal(result.deadline,expected===null?null:Date.parse(expected));
    assert.equal(result.count,count);
  }
}

test('H1 original and isolation',()=>both([{...a,ticket:'B'}],original,0));
test('H1 09:00 tie, repeated second event, UTC and local equivalence',()=>{
  both([a,b],b.due,2);
  both([b,a,{...b,sequence:2,recorded:'2026-08-07T02:00:00Z',due:Date.parse(b.due)}],b.due,2);
});
test('H1 newer recording wins independent of sequence',()=>{
  both([a,{...b,recorded:Date.parse(a.recorded)-1}],a.due,2);
  both([{...a,sequence:null}],a.due,1);
  both([a,{...b,sequence:1},{...b,id:'GH3',recorded:Date.parse(a.recorded)+1,sequence:null}],b.due,3);
});
test('H1 all latest ties require distinct positive safe ranks',()=>{
  for(const sequence of [1,'01',null,0,-1,'',2.5,'+3',' 3',Number.MAX_SAFE_INTEGER+1]){
    both([a,{...b,sequence}],null,null);
  }
  both([a,b,{...a,id:'GH3',sequence:'02'}],null,null);
});
test('H1 identifier conflict retained, no arbitrary choice',()=>{
  for(const patch of [{reason:'khác'},{due:b.due},{previous:b.due},{sequence:2},{recorded:1}]){
    const rows=[a,{...a,...patch},a];both(rows,null,null);
    assert.equal(resolve(rows).history.length,2);
  }
  both([a,{...a,id:'GH3',recorded:Date.parse(a.recorded)-1}],a.due,2);
});
test('H1 malformed input including invalid civil day never defaults to epoch',()=>{
  for(const value of [null,'','bad','2026-02-30T01:00:00Z','2026-08-11T12:00:00','2026-08-11T24:00:00Z']){
    for(const key of ['recorded','due'])both([{...a,[key]:value},b],null,null);
  }
  for(const id of [null,' ',''])both([{...a,id},b],null,null);
});
test('H1 unresolved tickets remain in total and extension numerator',()=>{
  const values=[resolve([a,a,b]),resolveDeadline('B',original,[{...a,ticket:'B',id:null}]),resolveDeadline('C',original,[])];
  assert.deepEqual(extensionTotals(values),{tickets:3,withRows:2,review:1,verifiedEvents:2});
  assert.throws(()=>extensionTotals([values[0],values[0]]));
});

const cycle={completed:'2024-01-31',today:'2024-02-28',months:1,hours:25,completedMeter:100,currentMeter:124};
test('J06 first threshold inclusive, anchored to completion',()=>{
  const check=patch=>nextService({...cycle,...patch});
  assert.equal(check({}).status,'NOT_DUE');
  assert.equal(check({}).date,'2024-02-29');
  assert.equal(check({currentMeter:125}).status,'DUE');
  assert.equal(check({today:'2024-02-29'}).status,'DUE');
  assert.equal(check({months:undefined,currentMeter:125}).byHours,true);
  assert.equal(check({hours:undefined,currentMeter:null,today:'2024-03-01'}).byDate,true);
  assert.equal(check({months:13}).date,'2025-02-28');
});
test('J06 decimal and scientific notation at the exact boundary',()=>{
  const decimal={...cycle,months:undefined,completedMeter:0.1,hours:0.2,currentMeter:0.3};
  assert.equal(nextService(decimal).meter,0.3);
  assert.equal(nextService(decimal).byHours,true);
  assert.equal(nextService({...decimal,currentMeter:0.29999999999999993}).byHours,false);
  assert.equal(nextService({...decimal,completedMeter:1e-7,hours:2e-7,currentMeter:3e-7}).byHours,true);
});
test('J06 missing or changed meter never cancels calendar alert',()=>{
  for(const patch of [{meterChanged:true},{completedMeter:null},{currentMeter:null},{currentMeter:4}]){
    assert.equal(nextService({...cycle,...patch}).status,'CONFIRM_HOURS');
    const due=nextService({...cycle,...patch,today:'2024-03-01'});
    assert.equal(due.status,'DUE');assert.equal(due.confirmHours,true);assert.equal(due.meter,null);
  }
});
test('J06 malformed inputs and impossible dates',()=>{
  for(const patch of [{completed:'2023-02-29'},{today:'2023-12-31'},{months:0},{months:1.1},{hours:-1},{months:undefined,hours:undefined}]){
    assert.throws(()=>nextService({...cycle,...patch}),RangeError);
  }
});
