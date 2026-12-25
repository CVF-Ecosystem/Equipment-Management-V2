import React, {useRef, useState} from 'react';
import {loginWait} from '../loginWait';
import {said, useEmbedded, useReveal, useShow, useVehicleLabel, type Embedded} from '../embedded';
import {namer, toMs, type Names} from '../text';

type User={site:string;member:string;role:string};
type History={id:string;action:string;actor:string;atMs:number;reason:string;kind:string;previousMs:number|null;dueMs:number|null;revision:number;sequence:number|null};
type Plan={id:string;equipment:string;code:string;description:string;state:string;version:number;assignee:string|null;kind:string;revision:number;dueMs:number|null;review:boolean;history:History[]};
type Data={assets:{id:string;code:string}[];items:Plan[];technicians:string[];names?:Names};
type Request={url:string;body:object;key:string;message:string};
const empty:Data={assets:[],items:[],technicians:[]};
const stateLabels:Record<string,string>={REPORTED:'Chờ phân công',ASSIGNED:'Đang xử lý',CLOSED:'Đã hoàn thành'};
const kindLabels:Record<string,string>={PLANNED:'Theo kế hoạch',BREAKDOWN:'Đột xuất'};
const actionLabels:Record<string,string>={CREATE:'Lập kế hoạch',CONVERT:'Chuyển loại',EXTEND:'Gia hạn'};
const messages:Record<string,string>={SESSION:'Phiên đã hết. Vui lòng đăng nhập lại.',ROLE:'Tài khoản không có quyền quản lý kế hoạch.',STALE:'Phiếu đã thay đổi. Hãy tải lại để kiểm tra.',STATE:'Trạng thái phiếu không cho phép thao tác này.',NOT_FOUND:'Không tìm thấy dữ liệu trong phạm vi được phép.',KEY_REUSED:'Nội dung không khớp lần gửi trước. Cần đối soát.',RETRY_EXPIRED:'Đã hết thời hạn gửi lại. Cần đối soát.'};
class ApiError extends Error {}
const dateLabel=(value:number|null)=>value===null?'Chưa có':new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});

// start: the ticket a figure of the overview led to.
export function PlanPage({app,start}:{app?:Embedded;start?:string}){
 const label=useVehicleLabel(app?.token);
 const own=useRef(''), token=app?.token??own, pending=useRef<Request|null>(null);
 const [site,setSite]=useState('A'),[username,setUsername]=useState(''),[password,setPassword]=useState('');
 const [user,setUser]=useState<User|null>(app?.user??null),[view,setView]=useState<Data>(empty),[busy,setBusy]=useState(false),[locked,setLocked]=useState(false);
 const [status,setStatus]=useState(app?'Đang tải…':'Đăng nhập bằng tài khoản quản lý để bắt đầu.');
 const [selected,setSelected]=useState(''),[equipment,setEquipment]=useState(''),[description,setDescription]=useState(''),[due,setDue]=useState(''),[reason,setReason]=useState('');
 const [tech,setTech]=useState(''),[changeReason,setChangeReason]=useState(''),[changeDue,setChangeDue]=useState('');
 const item=view.items.find(x=>x.id===selected);
 const [arrived,setArrived]=useState('');
 // Names are added only inside the one application; the separate page keeps the codes alone.
 const who=namer(app?view.names:undefined);
 function clear(){token.current='';pending.current=null;setUser(null);setView(empty);setPassword('');setSelected('');setEquipment('');setDescription('');setDue('');setReason('');setTech('');setChangeReason('');setChangeDue('');setLocked(false);}
 async function call<T>(url:string,body?:object,key?:string):Promise<T>{
  const headers=new Headers();if(token.current)headers.set('Authorization','Bearer '+token.current);
  if(body)headers.set('Content-Type','application/json');if(key)headers.set('Idempotency-Key',key);
  const response=await fetch(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  if(response.status===401){clear();app?.end();throw new Error(messages.SESSION);}
  const result=await response.json();
  if(response.status===429)throw new ApiError(loginWait(response,result.code));
  if(!response.ok)throw new ApiError(messages[result.code]||'Không thể thực hiện. Hãy tải lại và kiểm tra.');
  return result as T;
 }
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);try{await fn();}catch(e){setStatus(said(e));}finally{setBusy(false);}}
 async function refresh(){const data=await call<Data>('/v2/plan');setView(data);setEquipment(old=>data.assets.some(x=>x.id===old)?old:(data.assets[0]?.id||''));setSelected(old=>data.items.some(x=>x.id===old)?old:'');return data;}
 function login(e:React.FormEvent){e.preventDefault();run(async()=>{clear();try{token.current=(await call<{token:string}>('/v2/login',{site,username,password})).token;const u=await call<User>('/v2/session');if(u.role!=='MANAGER'){await call('/v2/logout',{});throw new Error(messages.ROLE);}await refresh();setUser(u);setStatus('Đã đăng nhập.');}catch(err){clear();throw err;}});}
 function send(request?:Request){run(async()=>{
  if(request&&!pending.current){pending.current=request;setLocked(true);}
  const p=pending.current;if(!p)return;
  try{
   const result=await call<{id:string}>(p.url,p.body,p.key);
   pending.current=null;setLocked(false);
   if(p.url==='/v2/plan' && (p.body as {action?:string}).action==='CREATE'){setSelected(result.id);setDescription('');setDue('');setReason('');}
   setChangeReason('');setChangeDue('');setTech('');
   await refresh();setStatus(p.message);
  }catch(e){
   if(!token.current)throw e;
   if(!pending.current)throw new Error('Đã ghi thay đổi nhưng chưa tải được danh sách. Hãy bấm Tải lại.');
   const msg=e instanceof Error?e.message:'';
   if(e instanceof ApiError){pending.current=null;setLocked(false);throw e;}
   if(e instanceof TypeError||msg.includes('JSON'))throw new Error('Chưa nhận được kết quả. Nội dung được giữ lại; bấm Gửi lại.');
   throw new Error(msg+' Nội dung được giữ lại để đối soát.');
  }
 });}
 function create(){send({url:'/v2/plan',body:{action:'CREATE',equipment,description:description.trim(),dueMs:toMs(due),reason:reason.trim()},key:crypto.randomUUID(),message:'Đã lập phiếu kế hoạch.'});}
 function assign(){if(item)send({url:'/v1/repairs/'+encodeURIComponent(item.id)+'/assign',body:{version:item.version,assignee:tech},key:crypto.randomUUID(),message:'Đã phân công.'});}
 function convert(){if(item)send({url:'/v2/plan',body:{action:'CONVERT',id:item.id,revision:item.revision,kind:item.kind==='PLANNED'?'BREAKDOWN':'PLANNED',dueMs:item.dueMs===null&&item.kind==='BREAKDOWN'?toMs(changeDue):null,reason:changeReason.trim()},key:crypto.randomUUID(),message:'Đã chuyển loại.'});}
 function extend(){if(item)send({url:'/v2/plan',body:{action:'EXTEND',id:item.id,revision:item.revision,dueMs:toMs(changeDue),reason:changeReason.trim()},key:crypto.randomUUID(),message:'Đã gia hạn.'});}
 const validDate=(v:string)=>Number.isFinite(toMs(v));
 useReveal(app,selected,'.detail');
 useShow(arrived);
 useEmbedded(app,()=>run(async()=>{
  const data=await refresh();
  if(!start)return setStatus('Chọn phiếu để xem và cập nhật.');
  if(!data.items.some(x=>x.id===start))return setStatus('Phiếu này không còn trong danh sách. Hãy xem lại Tổng quan.');
  setSelected(start);setArrived('.detail');setStatus('Đang xem phiếu đã chọn.');
 }),locked);
 return <>
    {!app&&<header>
    <div className="brand">
    <span className="mark">✳</span>
    <div>THIẾT BỊ <small>/ KẾ HOẠCH</small>
    </div>
    </div>
    {user&&<div className="account">
    <span>
    {user.member} · {user.site}
    </span>
    <button id="logout" disabled={busy} onClick={()=>run(async()=>
    {try{await call('/v2/logout',{});}finally{clear();setStatus('Đã đăng xuất.');}})}>Đăng xuất</button>
    </div>}
    </header>}
 <main>
    <div className="intro">
    <div>
    <div className="eyebrow">QUẢN LÝ THIẾT BỊ / SỬA CHỮA</div>
    <h1>Kế hoạch công việc</h1>
    <p>Lập phiếu, theo dõi hạn và ghi nhận thay đổi tại địa điểm của bạn.</p>
    </div>
    {user&&<button id="reload" disabled={busy||locked} onClick={()=>run(async()=>
    {await refresh();setStatus('Đã tải lại.');})}>↻ &nbsp; Tải lại</button>}
    </div>
 <p className="notice" id="status" role="status">
    {status}
    </p>
 {!user?<form className="card login" onSubmit={login}>
    <div className="eyebrow">CHÀO MỪNG TRỞ LẠI</div>
    <h2>Đăng nhập</h2>
    <p>Nhập thông tin tài khoản quản lý.</p>
    <label>Địa điểm<input id="site" value={site} required onChange={e=>setSite(e.target.value)}/>
    </label>
    <label>Tên đăng nhập<input id="username" value={username} required autoComplete="username" onChange={e=>setUsername(e.target.value)}/>
    </label>
    <label>Mật khẩu<input id="password" type="password" value={password} required autoComplete="current-password" onChange={e=>setPassword(e.target.value)}/>
    </label>
    <button id="login" className="primary wide" disabled={busy}>Đăng nhập →</button>
    </form>:<>
 {locked&&<div className="retry">
    <div>
    <strong>Đang giữ thao tác chưa hoàn tất</strong>
    <p>Giữ nguyên thông tin để gửi lại hoặc đối soát.</p>
    </div>
    <button id="retry" className="primary" disabled={busy} onClick={()=>send()}>Gửi lại</button>
    </div>}
 <div className="workspace">
    <section className="card create">
    <div className="eyebrow">BẮT ĐẦU CÔNG VIỆC</div>
    <h2>Lập phiếu kế hoạch</h2>
    <p>Thông tin hạn dùng giờ Việt Nam.</p>
    <label>Thiết bị<select id="equipment" disabled={busy||locked} value={equipment} onChange={e=>setEquipment(e.target.value)}>
    {!view.assets.length&&<option value="">Chưa có thiết bị</option>}
    {view.assets.map(x=>
    <option value={x.id} key={x.id}>
    {label(x)}
    </option>)}
    </select>
    </label>
    <label>Nội dung công việc<textarea id="description" disabled={busy||locked} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ví dụ: Kiểm tra hệ thống làm mát"/>
    </label>
    <label>Hạn hoàn thành <small>(giờ Việt Nam)</small>
    <input id="due" type="datetime-local" disabled={busy||locked} value={due} onChange={e=>setDue(e.target.value)}/>
    </label>
    <label>Lý do lập phiếu<textarea id="reason" disabled={busy||locked} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Nhập lý do"/>
    </label>
    <button id="create" className="primary wide" disabled={busy||locked||!equipment||!description.trim()||!reason.trim()||!validDate(due)} onClick={create}>Lập phiếu →</button>
    </section>
 <div>
    <section className="card list">
    <div className="section-heading">
    <div>
    <div className="eyebrow">THEO DÕI TẠI ĐỊA ĐIỂM</div>
    <h2>Danh sách công việc <span className="count">
    {view.items.length}
    </span>
    </h2>
    </div>
    </div>
    <p>Chọn phiếu để xem và cập nhật.</p>
    {view.items.length===0&&<div className="empty">Chưa có phiếu công việc.</div>}
    {view.items.map(x=>
    <button className={'ticket '+(selected===x.id?'selected':'')} disabled={busy||locked} data-ticket={x.id} key={x.id} onClick={()=>
    {setSelected(x.id);setTech('');setChangeReason('');setChangeDue('');}}>
    <span>
    <strong>
    {x.code} · {x.description}
    </strong>
    <small>
    {kindLabels[x.kind]||x.kind} · {x.review?'Cần đối soát':dateLabel(x.dueMs)}
    </small>
    </span>
    <em>
    {stateLabels[x.state]||x.state}
    </em>
    </button>)}
    </section>
 {item&&<section className="card detail">
    <div className="eyebrow">CHI TIẾT CÔNG VIỆC</div>
    <h2>
    {item.code} · {item.description}
    </h2>
    <div className="badges">
    <span>
    {stateLabels[item.state]||item.state}
    </span>
    <span>
    {kindLabels[item.kind]||item.kind}
    </span>
    </div>
    <div className="facts">
    <div>
    <small>Hạn hiện tại</small>
    <strong id="current-due">
    {item.review?'Cần đối soát':dateLabel(item.dueMs)}
    </strong>
    </div>
    <div>
    <small>Người xử lý</small>
    <strong>
    {item.assignee?who(item.assignee):'Chưa phân công'}
    </strong>
    </div>
    <div>
    <small>Lần thay đổi</small>
    <strong id="revision">
    {item.revision}
    </strong>
    </div>
    </div>
 {item.state==='REPORTED'&&<div className="operation">
    <h3>Phân công</h3>
    <label>Kỹ thuật viên<select id="technician" disabled={busy||locked} value={tech} onChange={e=>setTech(e.target.value)}>
    <option value="">Chọn kỹ thuật viên</option>
    {view.technicians.map(x=>
    <option key={x} value={x}>
    {who(x)}
    </option>)}
    </select>
    </label>
    <button id="assign" className="primary" disabled={busy||locked||!tech} onClick={assign}>Phân công</button>
    </div>}
 {item.state==='ASSIGNED'&&!item.review&&<div className="operation">
    <h3>Thay đổi kế hoạch</h3>
    <p>{item.dueMs===null?'Nhập hạn hoàn thành trong tương lai để chuyển sang kế hoạch.':'Chuyển loại giữ nguyên hạn hiện tại.'} Mọi thay đổi đều có lý do.</p>
    <label>Lý do thay đổi<textarea id="change-reason" disabled={busy||locked} maxLength={500} value={changeReason} onChange={e=>setChangeReason(e.target.value)} placeholder="Nhập lý do thay đổi"/>
    </label>
    <label>{item.dueMs===null?'Hạn hoàn thành khi chuyển sang kế hoạch':'Hạn mới khi gia hạn'} <small>(giờ Việt Nam)</small>
    <input id="change-due" type="datetime-local" disabled={busy||locked} value={changeDue} onChange={e=>setChangeDue(e.target.value)}/>
    </label>
    <div className="actions">
    <button id="convert" disabled={busy||locked||!changeReason.trim()||(item.kind==='BREAKDOWN'&&item.dueMs===null&&!validDate(changeDue))} onClick={convert}>Chuyển sang {item.kind==='PLANNED'?'đột xuất':'kế hoạch'}
    </button>
    <button id="extend" className="primary" disabled={busy||locked||!changeReason.trim()||!validDate(changeDue)||item.dueMs===null||toMs(changeDue)<=item.dueMs} onClick={extend}>Gia hạn</button>
    </div>
    </div>}
 {item.review&&<p className="review">Hạn cần đối soát trước khi thay đổi kế hoạch.</p>}
 <div className="operation">
    <h3>Lịch sử thay đổi</h3>
    <div id="history">
    {item.history.length===0?<p>Chưa có thay đổi.</p>:item.history.map(h=>
    <article className="history" key={h.id}>
    <div>
    <strong>
    {actionLabels[h.action]||h.action}
    </strong>
    <time>
    {dateLabel(h.atMs)}
    </time>
    </div>
    <p>
    {h.reason}
    </p>
    <small>
    {who(h.actor)} · Lần {h.revision}
    {h.sequence!==null?' · Gia hạn '+h.sequence:''} · {kindLabels[h.kind]||h.kind}
    {h.dueMs!==null?' · Hạn '+dateLabel(h.dueMs):''}
    </small>
    </article>)}
    </div>
    </div>
    </section>}
    </div>
    </div>
 </>}
 </main>
    </>;
}
