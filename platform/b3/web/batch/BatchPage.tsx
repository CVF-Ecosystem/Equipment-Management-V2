import React,{useRef,useState} from 'react';
import {loginWait} from '../loginWait';
import {said, useEmbedded, useReveal, type Embedded} from '../embedded';
import {namer, type Names} from '../text';

type User={member:string;
  site:string;
  role:string};
type History={revision:number;
  actor:string;
  atMs:number;
  reason:string;
  job:string;
  months:number|null;
  hours:number|null};
type Template={id:string;
  group:string;
  system:string;
  kind:string;
  job:string;
  months:number|null;
  hours:number|null;
  revision:number;
  history:History[]};
type Data={names?:Names;today:string;
  groups:{code:string;
  name:string}[];
  templates:Template[]};
type Row={key:string;
  code:string;
  completed:string;
  completedMeter:string;
  currentMeter:string};
type Due={date:string|null;
  meter:number|null;
  byDate:boolean;
  byHours:boolean;
  confirmHours:boolean;
  status:string};
type ResultRow={line:number;
  code:string;
  error:string|null;
  due:Due|null};
type Preview={previewId:string|null;
  rows:ResultRow[]};
type Request={body:object;
  key:string;
  message:string};
const empty:Data={today:'',groups:[],templates:[]};
const row=():Row=>({key:crypto.randomUUID(),code:'',completed:'',completedMeter:'',currentMeter:''});
const num=(v:string)=>v.trim()===''?null:Number(v);
const labels:Record<string,string>={INVALID:'Thông tin chưa hợp lệ',DUPLICATE:'Mã xe trùng trong lô',UNAVAILABLE:'Không tìm thấy xe hoạt động',WRONG_GROUP:'Xe không thuộc nhóm của mẫu',EXISTS:'Xe đã có lịch tương ứng',OPEN_REPAIR:'Lịch đang có phiếu mở'};
const errors:Record<string,string>={SESSION:'Phiên đã hết. Vui lòng đăng nhập lại.',ROLE:'Tài khoản không có quyền quản lý mẫu.',STALE:'Mẫu đã thay đổi. Hãy tải lại và xem trước.',KEY_REUSED:'Khóa gửi lại không khớp. Cần đối soát.',RETRY_EXPIRED:'Đã hết hạn gửi lại. Cần đối soát.',PREVIEW_EXPIRED:'Bản xem trước đã hết hạn. Hãy xem trước lại.',PREVIEW_USED:'Bản xem trước đã dùng. Hãy xem trước lại.',PREVIEW_CHANGED:'Dữ liệu đã thay đổi. Hãy xem trước lại.',PREVIEW_SESSION:'Cần xác nhận trong phiên đã xem trước.',CONFLICT:'Dữ liệu vừa thay đổi. Hãy xem trước lại.',DUPLICATE:'Mẫu đã tồn tại.',NOT_FOUND:'Không tìm thấy dữ liệu trong phạm vi được phép.'};
class ApiError extends Error{}
export function BatchPage({app}:{app?:Embedded}){
 const own=useRef(''),token=app?.token??own,pending=useRef<Request|null>(null);
 const [site,setSite]=useState('A'),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[user,setUser]=useState<User|null>(app?.user??null);
 const [view,setView]=useState<Data>(empty),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[status,setStatus]=useState(app?'Đang tải…':'Đăng nhập bằng tài khoản quản lý để bắt đầu.');
 const [group,setGroup]=useState(''),[system,setSystem]=useState(''),[kind,setKind]=useState('SERVICE'),[job,setJob]=useState(''),[months,setMonths]=useState(''),[hours,setHours]=useState(''),[templateReason,setTemplateReason]=useState(''),[editRevision,setEditRevision]=useState(0);
 const [rows,setRows]=useState<Row[]>([row()]),[batchReason,setBatchReason]=useState(''),[preview,setPreview]=useState<Preview|null>(null);
 const template=view.templates.find(x=>x.id===selected);
 const blocked=busy||locked;
 function clear(){token.current='';
  pending.current=null;
  setUser(null);
  setPassword('');
  setView(empty);
  setSelected('');
  setGroup('');
  setSystem('');
  setKind('SERVICE');
  setJob('');
  setMonths('');
  setHours('');
  setTemplateReason('');
  setEditRevision(0);
  setRows([row()]);
  setBatchReason('');
  setPreview(null);
  setLocked(false);}
 async function call<T>(url:string,body?:object,key?:string):Promise<T>{
  const headers=new Headers();
  if(token.current)headers.set('Authorization','Bearer '+token.current);
  if(body)headers.set('Content-Type','application/json');
  if(key)headers.set('Idempotency-Key',key);
  const response=await fetch(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  if(response.status===401){clear();app?.end();
  throw new Error(errors.SESSION);}const value=await response.json();
  if(response.status===429)throw new ApiError(loginWait(response,value.code));
  if(!response.ok)throw new ApiError(errors[value.code]||'Không thể thực hiện. Hãy tải lại và kiểm tra.');
  return value as T;
 }
 async function run(fn:()=>Promise<void>){if(busy)return;
  setBusy(true);
  try{await fn();}catch(e){setStatus(said(e));}finally{setBusy(false);}}
 async function refresh(sync=false){const data=await call<Data>('/v2/batch');
  setView(data);
  const latest=data.templates.find(t=>t.id===selected);
  if(sync&&latest&&latest.revision!==editRevision)selectTemplate(latest);
  setGroup(old=>data.groups.some(g=>g.code===old)?old:(data.groups[0]?.code||''));
  setSelected(old=>data.templates.some(t=>t.id===old)?old:'');}
 function login(e:React.FormEvent){e.preventDefault();
  run(async()=>{clear();
  try{token.current=(await call<{token:string}>('/v2/login',{site,username,password})).token;
  const u=await call<User>('/v2/session');
  if(u.role!=='MANAGER'){try{await call('/v2/logout',{});}finally{clear();}throw new Error(errors.ROLE);}await refresh();
  setUser(u);
  setStatus('Đã đăng nhập.');}catch(e){clear();
  throw e;}});}
 function send(body?:object,message?:string){run(async()=>{
  if(body&&!pending.current){pending.current={body,key:crypto.randomUUID(),message:message||'Đã lưu.'};
  setLocked(true);}const p=pending.current;
  if(!p)return;
  try{const result=await call<{id?:string;
  ids?:string[]}>('/v2/batch',p.body,p.key);
  pending.current=null;
  setLocked(false);
  if(result.id){setPreview(null);
  setTemplateReason('');
  setSelected(result.id);
  setEditRevision((p.body as {revision:number}).revision+1);}if(result.ids){setPreview(null);
  setRows([row()]);
  setBatchReason('');}await refresh();
  setStatus(p.message);}
  catch(e){if(!token.current)throw e;
  if(!pending.current)throw new Error('Đã ghi thay đổi nhưng chưa tải được danh sách. Hãy bấm Tải lại.');
  if(e instanceof ApiError){pending.current=null;
  setLocked(false);
  setPreview(null);
  throw e;}throw new Error('Chưa nhận được kết quả. Nội dung được giữ lại. Bấm Gửi lại.');}
 });}
 function save(){send({action:'SAVE',group,system:system.trim(),kind,job:job.trim(),months:num(months),hours:num(hours),revision:editRevision,reason:templateReason.trim()},'Đã lưu mẫu.');}
 const payload=()=>({templateId:template!.id,revision:template!.revision,reason:batchReason.trim(),rows:rows.map(r=>({code:r.code,completed:r.completed,completedMeter:num(r.completedMeter),currentMeter:num(r.currentMeter)}))});
 function previewBatch(){if(!template)return;
  run(async()=>{setPreview(null);
  const data=await call<Preview>('/v2/batch',{action:'PREVIEW',...payload()});
  setPreview(data);
  setStatus(data.previewId?'Xem trước hoàn tất. Có thể xác nhận.':'Lô có dòng cần sửa. Chưa ghi lịch nào.');});}
 function confirmBatch(){if(template&&preview?.previewId)send({action:'CONFIRM',...payload(),previewId:preview.previewId},'Đã tạo lịch cho cả lô.');}
 function selectTemplate(t:Template){if(selected!==t.id){setRows([row()]);
  setBatchReason('');}setSelected(t.id);
  setGroup(t.group);
  setSystem(t.system);
  setKind(t.kind);
  setJob(t.job);
  setMonths(t.months===null?'':String(t.months));
  setHours(t.hours===null?'':String(t.hours));
  setEditRevision(t.revision);
  setTemplateReason('');
  setPreview(null);}
 function newTemplate(){setRows([row()]);
  setBatchReason('');
  setSelected('');
  setSystem('');
  setKind('SERVICE');
  setJob('');
  setMonths('');
  setHours('');
  setEditRevision(0);
  setTemplateReason('');
  setPreview(null);}
 function editRow(key:string,field:keyof Row,value:string){setRows(old=>old.map(r=>r.key===key?{...r,[field]:value}:r));
  setPreview(null);}
 const field=(id:string,label:string,value:string,set:(v:string)=>void,type='text',disabled=blocked)=><label>{label}<input id={id} type={type} disabled={disabled} value={value} onChange={e=>set(e.target.value)} {...(type==='number'?{min:0,step:'any'}:{})}/></label>;
 // Names are added only inside the one application; the separate page keeps the codes alone.
 const who=namer(app?view.names:undefined);
 useReveal(app,selected,'.batch');
 useEmbedded(app,()=>run(async()=>{await refresh();setStatus('Chọn hoặc tạo một mẫu để nhập lịch.');}),locked);
 return <>{!app&&<header>
    <div className="brand">
    <span className="mark">✳</span> THIẾT BỊ <small>/ BẢO DƯỠNG</small>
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
    <div className="eyebrow">QUẢN LÝ THIẾT BỊ / BẢO DƯỠNG</div>
    <h1>Mẫu chu kỳ và nhập lịch</h1>
    <p>Tạo mẫu theo nhóm và kiểm tra từng dòng trước khi ghi lịch.</p>
    </div>
    {user&&<button id="reload" disabled={blocked} onClick={()=>run(async()=>
    {await refresh(true);setPreview(null);setStatus('Đã tải lại.');})}>↻ &nbsp; Tải lại</button>}
    </div>
    <p id="status" role="status" className="notice">
    {status}
    </p>
 {!user?<form className="card login" onSubmit={login}>
    <div className="eyebrow">CHÀO MỪNG TRỞ LẠI</div>
    <h2>Đăng nhập</h2>
    <p>Nhập thông tin tài khoản quản lý.</p>
    {field('site','Địa điểm',site,setSite)}{field('username','Tên đăng nhập',username,setUsername)}<label>Mật khẩu<input id="password" type="password" required value={password} onChange={e=>setPassword(e.target.value)}/>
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
    <section className="card">
    <div className="section-heading">
    <div>
    <div className="eyebrow">CẤU HÌNH NHÓM</div>
    <h2>
    {editRevision?'Chỉnh sửa mẫu':'Tạo mẫu chu kỳ'}
    </h2>
    </div>
    <button id="new-template" disabled={blocked} onClick={newTemplate}>＋ Mẫu mới</button>
    </div>
    <p>Mẫu mới chỉ áp dụng cho lịch tạo sau. Lịch hiện có được giữ nguyên.</p>
    <label>Nhóm thiết bị<select id="group" disabled={blocked||editRevision>0} value={group} onChange={e=>setGroup(e.target.value)}>
    {view.groups.map(g=>
    <option key={g.code} value={g.code}>
    {g.code} · {g.name}
    </option>)}
    </select>
    </label>
    {field('system','Phân hệ',system,setSystem,'text',blocked||editRevision>0)}<label>Loại việc<select id="kind" disabled={blocked||editRevision>0} value={kind} onChange={e=>setKind(e.target.value)}>
    <option value="SERVICE">Bảo dưỡng</option>
    <option value="OVERHAUL">Đại tu</option>
    </select>
    </label>
    {field('job','Nội dung công việc',job,setJob)}<div className="pair">
    {field('months','Chu kỳ tháng',months,setMonths,'number')}{field('hours','Chu kỳ giờ',hours,setHours,'number')}
    </div>
    {field('template-reason','Lý do thay đổi mẫu',templateReason,setTemplateReason)}<button id="save-template" className="primary wide" disabled={blocked||!group||!system.trim()||!job.trim()||(!months&&!hours)||!templateReason.trim()} onClick={save}>Lưu mẫu →</button>
    <div className="template-list">
    <h3>Mẫu đã lưu <span className="count">
    {view.templates.length}
    </span>
    </h3>
    {!view.templates.length&&<p>Chưa có mẫu chu kỳ.</p>}{view.templates.map(t=>
    <button data-template={t.id} key={t.id} className={'ticket '+(selected===t.id?'selected':'')} disabled={blocked} onClick={()=>selectTemplate(t)}>
    <span>
    <strong>
    {t.group} · {t.system}
    </strong>
    <small>
    {t.job} · {t.kind==='SERVICE'?'Bảo dưỡng':'Đại tu'} · Lần {t.revision}
    </small>
    </span>
    </button>)}
    </div>
    {template&&<div className="operation">
    <h3>Lịch sử mẫu</h3>
    <div id="history">
    {template.history.map(h=>
    <article className="history" key={h.revision}>
    <div>
    <strong>Lần {h.revision} · {who(h.actor)}
    </strong>
    <time>
    {new Date(h.atMs).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}
    </time>
    </div>
    <p>
    {h.reason}
    </p>
    <small>
    {h.job} · {h.months??'—'} tháng · {h.hours??'—'} giờ</small>
    </article>)}
    </div>
    </div>}
    </section>
 <section className="card batch">
    <div className="eyebrow">NHẬP LỊCH THEO LÔ</div>
    <h2>Bảng thiết bị</h2>
    {template?<>
    <div className="template-summary">
    <strong>
    {template.group} · {template.system} · {template.kind==='SERVICE'?'Bảo dưỡng':'Đại tu'}
    </strong>
    <span>
    {template.job} · {template.months??'—'} tháng · {template.hours??'—'} giờ · Mẫu lần {template.revision}
    </span>
    </div>
    <p>Nhập mã xe đúng như danh mục. Tối đa 50 dòng. Lô có lỗi sẽ không ghi lịch nào.</p>
    {field('batch-reason','Lý do tạo lịch',batchReason,v=>
    {setBatchReason(v);setPreview(null);})}<div className="row-head">
    <span>Mã xe</span>
    <span>Ngày hoàn tất</span>
    <span>Chỉ số hoàn tất</span>
    <span>Chỉ số hiện tại</span>
    <span>
    </span>
    </div>
    <div id="rows">
    {rows.map((r,i)=>
    <div className="row-wrap" data-row={i+1} key={r.key}>
    <div className="row-grid">
    <label>
    <span>Dòng {i+1} · Mã xe</span>
    <input data-code={i+1} disabled={blocked} value={r.code} onChange={e=>editRow(r.key,'code',e.target.value)} placeholder="Ví dụ: 001"/>
    </label>
    <label>
    <span>Ngày hoàn tất</span>
    <input data-completed={i+1} type="date" disabled={blocked} value={r.completed} onChange={e=>editRow(r.key,'completed',e.target.value)}/>
    </label>
    <label>
    <span>Chỉ số hoàn tất</span>
    <input data-completed-meter={i+1} type="number" min="0" step="any" disabled={blocked} value={r.completedMeter} onChange={e=>editRow(r.key,'completedMeter',e.target.value)}/>
    </label>
    <label>
    <span>Chỉ số hiện tại</span>
    <input data-current-meter={i+1} type="number" min="0" step="any" disabled={blocked} value={r.currentMeter} onChange={e=>editRow(r.key,'currentMeter',e.target.value)}/>
    </label>
    <button data-remove={i+1} disabled={blocked||rows.length===1} onClick={()=>
    {setRows(rows.filter(x=>x.key!==r.key));setPreview(null);}} aria-label={'Xóa dòng '+(i+1)}>×</button>
    </div>
    {preview?.rows[i]&&<div className={preview.rows[i].error?'row-error':'row-ok'} data-result={i+1}>
    {preview.rows[i].error?(labels[preview.rows[i].error!]||preview.rows[i].error):`Hợp lệ · Hạn ngày ${preview.rows[i].due?.date??'không áp dụng'} · Mốc giờ ${preview.rows[i].due?.meter??'chưa xác định'}`}
    </div>}
    </div>)}
    </div>
    <div className="actions">
    <button id="add-row" disabled={blocked||rows.length>=50} onClick={()=>
    {setRows([...rows,row()]);setPreview(null);}}>＋ Thêm dòng</button>
    <button id="preview" disabled={blocked||!batchReason.trim()} onClick={previewBatch}>Xem trước</button>
    <button id="confirm" className="primary" disabled={blocked||!preview?.previewId} onClick={confirmBatch}>Xác nhận tạo lịch</button>
    </div>
    </>:<div className="empty">Chọn hoặc tạo một mẫu để nhập lịch.</div>}
    </section>
    </div>
    </>}
 </main>
    </>;
}
