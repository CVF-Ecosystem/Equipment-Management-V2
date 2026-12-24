import React, {useState} from 'react';

type Change={actor:string;name:string|null;atMs:number;version:number;action:string;
  reason?:string;previous?:string;previousName?:string|null;assignee?:string;assigneeName?:string|null};
export type HistoryRow={
  id:string;state:string;openedMs?:number;closedMs?:number|null;events?:Change[];
};
const actions:Record<string,string>={REPORT:'Mở phiếu',ASSIGN:'Phân công',REASSIGN:'Đổi người làm',CLOSE:'Hoàn thành'};
const person=(name:string|null|undefined,member?:string)=>name?name+' ('+member+')':member;
const formatTime=new Intl.DateTimeFormat('vi-VN',{
  dateStyle:'short',timeStyle:'medium',hourCycle:'h23',timeZone:'Asia/Ho_Chi_Minh'
});

export function downtime(rows:HistoryRow[],day:string){
  const start=day?Date.parse(day+'T00:00:00+07:00'):-Infinity;
  const end=day?start+86400000:Infinity;
  const spans:[number,number][]=[];
  for(const row of rows){
    if(row.state!=='CLOSED')continue;
    const a=row.openedMs,b=row.closedMs;
    if(a==null||b==null||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||b<a)return null;
    if(b>start&&a<end)spans.push([Math.max(start,a),Math.min(end,b)]);
  }
  let total=0,last=-Infinity;
  for(const [a,b] of spans.sort((x,y)=>x[0]-y[0])){
    total+=Math.max(0,b-Math.max(a,last));
    last=Math.max(last,b);
  }
  return total;
}

// plain: name tickets by when they were opened, or by their order, instead of by the server's identifier.
export function History({rows,manager,labels,plain}:{rows:HistoryRow[];manager:boolean;labels:Record<string,string>;plain?:boolean}){
  const title=(row:HistoryRow,index:number)=>!plain?row.id:
    row.openedMs!=null?'Phiếu mở lúc '+formatTime.format(row.openedMs):'Phiếu '+(rows.length-index);
  const [day,setDay]=useState('');
  const ms=manager?downtime(rows,day):null;
  const closed=rows.filter(r=>r.state==='CLOSED').length;
  return <div id="repairs">
    <h3>Lịch sử sửa chữa</h3>
    {manager&&<div className="history-summary">
      <b>{closed} phiếu đã đóng · {rows.length-closed} phiếu mở</b>
      <label>Ngày tính thời gian dừng
        <input type="date" id="history-day" value={day} onChange={e=>setDay(e.target.value)}/>
      </label>
      {day&&<button id="history-all" className="secondary" onClick={()=>setDay('')}>Tất cả các ngày</button>}
      <strong id="downtime">{ms===null?'Cần đối soát thời gian':(ms/60000).toLocaleString('vi-VN',{maximumFractionDigits:3})+' phút dừng'}</strong>
      <small>{day?'Trong ngày đã chọn':'Tất cả các ngày'} · Chỉ tính phiếu đã đóng của xe này. Khoảng trùng tính một lần. Giờ Việt Nam.</small>
    </div>}
    {rows.length?rows.map((x,i)=><section key={x.id} className="history-entry" data-history={x.id}>
      <p>{title(x,i)} · {labels[x.state]||x.state}</p>
      {manager&&x.events?.map(ev=><div key={ev.version} data-event={ev.action}>
        <b>{actions[ev.action]||ev.action}</b> · {person(ev.name,ev.actor)}
        <time dateTime={new Date(ev.atMs).toISOString()}>{formatTime.format(ev.atMs)}</time>
        {ev.action==='REASSIGN'&&<div className="handover">Từ {person(ev.previousName,ev.previous)} sang {person(ev.assigneeName,ev.assignee)}. Lý do: {ev.reason}</div>}
      </div>)}
    </section>):<p>Chưa có phiếu.</p>}
  </div>;
}
