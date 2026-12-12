import React, {useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './flow.css';

type User={site:string;member:string;role:string};
type Equipment={id:string;code:string};
type Ticket={id:string;equipment:string;code:string;description:string;assignee:string|null;state:string;version:number;work:string|null;photos:number};
type Asset={id:string;code:string;open:number;status:string};
type Workshop={items:Ticket[];assets:Asset[];technicians:string[]};
type Pending={equipmentId:string;description:string;photoKey:string;reportKey:string;photoId?:string;bytes:Uint8Array<ArrayBuffer>};
const empty:Workshop={items:[],assets:[],technicians:[]};
const labels:Record<string,string>={REPORTED:'Chờ phân công',ASSIGNED:'Đang xử lý',CLOSED:'Đã hoàn thành',OPEN:'Còn phiếu mở',CHECK_RELEASE:'Cần kiểm tra trước khi vận hành'};
const errors:Record<string,string>={SESSION:'Phiên đã hết. Vui lòng đăng nhập lại.',ROLE:'Tài khoản không có quyền thực hiện.',NOT_FOUND:'Không tìm thấy dữ liệu được phép xem.',STALE:'Dữ liệu đã thay đổi. Hãy tải lại.',STATE:'Phiếu không còn ở trạng thái phù hợp.',TECH:'Không tìm thấy kỹ thuật viên hợp lệ.',PHOTO_UNAVAILABLE:'Ảnh không còn khả dụng. Cần đối soát trước khi tiếp tục.',KEY_REUSED:'Nội dung không khớp lần gửi trước. Cần đối soát.',RETRY_EXPIRED:'Đã hết thời hạn gửi lại. Cần đối soát.',ASSIGNEE:'Phiếu không được giao cho tài khoản này.',TYPE:'Ảnh mẫu không hợp lệ.'};
const makeKey=()=>crypto.randomUUID();
const sample=()=>Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqsgEAAHDAQSZuF4JAAAAAElFTkSuQmCC'),c=>c.charCodeAt(0));

function App(){
 const token=useRef(''), pending=useRef<Pending|null>(null);
 const [site,setSite]=useState('A'),[username,setUsername]=useState(''),[password,setPassword]=useState('');
 const [user,setUser]=useState<User|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState('Đăng nhập để bắt đầu.');
 const [equipment,setEquipment]=useState<Equipment[]>([]),[equipmentId,setEquipmentId]=useState(''),[description,setDescription]=useState(''),[hasPhoto,setHasPhoto]=useState(false),[locked,setLocked]=useState(false);
 const [view,setView]=useState<Workshop>(empty),[ticketId,setTicketId]=useState(''),[technician,setTechnician]=useState(''),[work,setWork]=useState('');
 const [history,setHistory]=useState<{id:string;state:string}[]|null>(null),[summary,setSummary]=useState<{open:number;closed:number}|null>(null);
 const ticket=view.items.find(x=>x.id===ticketId);
 function clear(){token.current='';pending.current=null;setUser(null);setPassword('');setEquipment([]);setEquipmentId('');setDescription('');setHasPhoto(false);setLocked(false);setView(empty);setTicketId('');setTechnician('');setWork('');setHistory(null);setSummary(null);}
 async function call<T>(url:string, body?:object|FormData, key?:string):Promise<T>{
  const headers=new Headers(); if(token.current)headers.set('Authorization','Bearer '+token.current);
  if(key)headers.set('Idempotency-Key',key);
  if(body && !(body instanceof FormData))headers.set('Content-Type','application/json');
  const response=await fetch(url,{method:body?'POST':'GET',headers,body:body?(body instanceof FormData?body:JSON.stringify(body)):undefined});
  if(response.status===401){clear();throw new Error(errors.SESSION);}
  const value=await response.json();
  if(!response.ok)throw new Error(errors[value.code]||`Không thể thực hiện (${value.code||response.status}). Cần kiểm tra lại.`);
  return value as T;
 }
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);try{await fn();}catch(e){setStatus(e instanceof Error?e.message:'Không nhận được kết quả.');}finally{setBusy(false);}}
 async function allPages<T>(path:string):Promise<T[]> {
   const items:T[]=[];
   let cursor:string|undefined;
   do {
     const page:{items:T[];nextCursor?:string}=await call(
       cursor ? path+'?cursor='+encodeURIComponent(cursor) : path
     );
     items.push(...page.items);
     cursor=page.nextCursor;
   } while(cursor);
   return items;
 }
 async function refresh(u:User){
   if(u.role==='OPERATOR'){
     const rows=await allPages<Equipment>('/v1/equipment');
     setEquipment(rows);
     setEquipmentId(old=>rows.some(x=>x.id===old)?old:(rows[0]?.id||''));
   } else {
     const result=await call<Workshop>('/v2/workshop');
     const counts=u.role==='MANAGER'?await call<{open:number;closed:number}>('/v1/reports/summary'):null;
     setView(result);
     setTicketId(old=>result.items.some(x=>x.id===old)?old:'');
     setSummary(counts);
   }
 }
 function login(e:React.FormEvent){e.preventDefault();run(async()=>{clear();token.current=(await call<{token:string}>('/v2/login',{site,username,password})).token;const u=await call<User>('/v2/session');if(!['OPERATOR','MANAGER','TECH'].includes(u.role)){try{await call('/v2/logout',{});}finally{clear();}throw new Error('Tài khoản này không được thao tác sửa chữa.');}await refresh(u);setUser(u);setStatus('Đã đăng nhập.');});}
 function submit(){run(async()=>{
  if(!pending.current){pending.current={equipmentId,description:description.trim(),photoKey:makeKey(),reportKey:makeKey(),bytes:sample()};setLocked(true);}
  const p=pending.current;
  try{
   if(!p.photoId){const form=new FormData();form.append('file',new Blob([p.bytes],{type:'image/png'}),'mau.png');p.photoId=(await call<{id:string}>('/v1/photos',form,p.photoKey)).id;}
   await call('/v1/repairs',{equipmentId:p.equipmentId,description:p.description,attachmentIds:[p.photoId]},p.reportKey);
   pending.current=null;setLocked(false);setDescription('');setHasPhoto(false);setStatus('Đã gửi báo hỏng.');
  }catch(e){if(!token.current)throw e;const message=e instanceof Error?e.message:'';if(e instanceof TypeError || message.includes('JSON'))throw new Error('Chưa nhận được kết quả. Nội dung và ảnh được giữ lại. Bấm Gửi lại.');throw new Error(message+' Nội dung và ảnh được giữ lại để đối soát hoặc gửi lại.');}
 });}
 function action(kind:'assign'|'close'){if(!ticket||!user)return;run(async()=>{
   await call('/v1/repairs/'+encodeURIComponent(ticket.id)+'/'+kind,kind==='assign'?{version:ticket.version,assignee:technician}:{version:ticket.version,work:work.trim()},makeKey());
   await refresh(user);setHistory(null);setWork('');setStatus(kind==='assign'?'Đã phân công.':'Đã hoàn thành.');
 });}
 const historyEquipment=ticket?.equipment||equipmentId;
 return <>
    <header>
    <div className="brand">
    <span className="brandmark">✳</span>
    <span>THIẾT BỊ <small> / SỬA CHỮA</small>
    </span>
    </div>
    {user&&<div className="account">
    <span>
    {user.member} · {user.site}
    </span>
    <button id="logout" disabled={busy} onClick={()=>run(async()=>
    {try{await call('/v2/logout',{});}finally{clear();setStatus('Đã đăng xuất.');}})}>Đăng xuất</button>
    </div>}
    </header>
 <main>
    <div className="intro">
    <div>
    <div className="eyebrow">QUẢN LÝ THIẾT BỊ <span> / </span> SỬA CHỮA</div>
    <h1>
    {user?.role==='OPERATOR'?'Báo hỏng thiết bị':user?.role==='TECH'?'Công việc của tôi':'Theo dõi sửa chữa'}
    </h1>
    <p>Ghi nhận, phân công và theo dõi công việc tại một nơi.</p>
    </div>
    {user&&<button id="reload" className="secondary" disabled={busy||locked} onClick={()=>run(async()=>
    {await refresh(user);setHistory(null);setStatus('Đã tải lại.');})}>↻ &nbsp; Tải lại</button>}
    </div>
 <p id="status" className="notice" role="status">
    {status}
    </p>
 {!user?<form className="login card" onSubmit={login}>
    <div className="section-kicker">CHÀO MỪNG TRỞ LẠI</div>
    <h2>Đăng nhập</h2>
    <p>Nhập thông tin để tiếp tục công việc.</p>
    <label>Địa điểm<input id="site" value={site} onChange={e=>setSite(e.target.value)} required/>
    </label>
    <label>Tên đăng nhập<input id="username" value={username} onChange={e=>setUsername(e.target.value)} required autoComplete="username"/>
    </label>
    <label>Mật khẩu<input id="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/>
    </label>
    <button id="login" className="primary" disabled={busy}>Đăng nhập <span>→</span>
    </button>
    </form>:
 user.role==='OPERATOR'?<div className="operator-layout">
    <section className="card">
    <div className="section-kicker">PHIẾU MỚI</div>
    <h2>Thông tin báo hỏng</h2>
    <p>Chọn thiết bị được giao và mô tả tình trạng cần xử lý.</p>
    <label>Thiết bị<select id="equipment" disabled={busy||locked} value={equipmentId} onChange={e=>setEquipmentId(e.target.value)}>
    {!equipment.length&&<option value="">Chưa có thiết bị được giao</option>}
    {equipment.map(x=>
    <option key={x.id} value={x.id}>
    {x.code}
    </option>)}
    </select>
    </label>
    <label>Mô tả tình trạng<textarea id="description" disabled={busy||locked} value={description} maxLength={500} onChange={e=>setDescription(e.target.value)} placeholder="Ví dụ: Thiết bị phát ra tiếng ồn khi vận hành"/>
    </label>
    <div className="photo-box">
    <div>
    <strong>Ảnh minh họa</strong>
    <p>
    {hasPhoto?'Đã tạo ảnh PNG mẫu.':'Tạo ảnh mẫu để đính kèm vào phiếu.'}
    </p>
    </div>
    <button id="photo" disabled={busy||locked} onClick={()=>setHasPhoto(true)}>
    {hasPhoto?'✓ Đã tạo ảnh':'＋ Tạo ảnh mẫu'}
    </button>
    </div>
    <button id="submit" className="primary wide" disabled={busy||(!locked&&(!equipmentId||!description.trim()||!hasPhoto))} onClick={submit}>
    {locked?'Gửi lại':'Gửi báo hỏng'} <span>→</span>
    </button>
    </section>
    <aside className="guide">
    <div className="guide-icon">✳</div>
    <h2>Mỗi thông tin đều hữu ích</h2>
    <p>Mô tả rõ tình trạng giúp người xử lý chuẩn bị và theo dõi công việc dễ dàng hơn.</p>
    <div className="guide-line">01 <span>Chọn thiết bị</span>
    </div>
    <div className="guide-line">02 <span>Mô tả tình trạng</span>
    </div>
    <div className="guide-line">03 <span>Thêm ảnh và gửi</span>
    </div>
    </aside>
    </div>:
 <>
    <div className="metrics" id="summary">
    {user.role==='MANAGER'&&summary&&<>
    <div>
    <span>PHIẾU ĐANG MỞ</span>
    <strong>
    {summary.open}
    </strong>
    </div>
    <div>
    <span>ĐÃ HOÀN THÀNH</span>
    <strong>
    {summary.closed}
    </strong>
    </div>
    <div>
    <span>THIẾT BỊ THEO DÕI</span>
    <strong>
    {view.assets.length}
    </strong>
    </div>
    </>}
    </div>
    <div className="workspace">
    <section className="card list">
    <div className="section-kicker">DANH SÁCH CÔNG VIỆC</div>
    <h2>Phiếu sửa chữa <span className="count">
    {view.items.length}
    </span>
    </h2>
    <p>Chọn một phiếu để xem chi tiết.</p>
    {view.items.length===0&&<div className="empty">Chưa có phiếu sửa chữa.</div>}
    {view.items.map(x=>
    <button disabled={busy} data-ticket={x.id} key={x.id} className={'ticket '+(ticketId===x.id?'selected':'')} onClick={()=>
    {setTicketId(x.id);setHistory(null);setTechnician('');setWork('');}}>
    <span>
    <strong>
    {x.code}
    </strong>
    <small>
    {x.description}
    </small>
    </span>
    <em>
    {labels[x.state]||x.state}
    </em>
    </button>)}
    </section>
    <section className="card detail">
    <div className="section-kicker">CHI TIẾT PHIẾU</div>
    {ticket?<>
    <h2>
    {ticket.code}
    </h2>
    <div className="badge">
    {labels[ticket.state]||ticket.state}
    </div>
    <p className="description">
    {ticket.description}
    </p>
    <div className="facts">
    <div>
    <span>Người xử lý</span>
    <strong>
    {ticket.assignee||'Chưa phân công'}
    </strong>
    </div>
    <div>
    <span>Ảnh đính kèm</span>
    <strong>
    {ticket.photos}
    </strong>
    </div>
    </div>
    {ticket.work&&<p>
    <strong>Nội dung xử lý:</strong> {ticket.work}
    </p>}
    {user.role==='MANAGER'&&ticket.state==='REPORTED'&&<>
    <label>Kỹ thuật viên<select id="technician" disabled={busy} value={technician} onChange={e=>setTechnician(e.target.value)}>
    <option value="">Chọn kỹ thuật viên</option>
    {view.technicians.map(x=>
    <option key={x} value={x}>
    {x}
    </option>)}
    </select>
    </label>
    <button id="assign" className="primary wide" disabled={busy||!technician} onClick={()=>action('assign')}>Phân công →</button>
    </>}
    {user.role==='TECH'&&ticket.state==='ASSIGNED'&&<>
    <label>Nội dung xử lý<textarea id="work" disabled={busy} maxLength={500} value={work} onChange={e=>setWork(e.target.value)} placeholder="Ghi lại công việc đã thực hiện"/>
    </label>
    <button id="close" className="primary wide" disabled={busy||!work.trim()} onClick={()=>action('close')}>Hoàn thành →</button>
    </>}<button id="history" className="secondary wide" disabled={busy} onClick={()=>run(async()=>
    {const h=await allPages<{id:string;state:string}>('/v1/equipment/'+encodeURIComponent(historyEquipment)+'/repairs');setHistory(h);setStatus('Đã tải lịch sử.');})}>Xem lịch sử sửa chữa</button>
    {history&&<div id="repairs">
    <h3>Lịch sử sửa chữa</h3>
    {history.length?history.map(x=>
    <p key={x.id}>
    {x.id} · {labels[x.state]||x.state}
    </p>):<p>Chưa có phiếu.</p>}
    </div>}
    </>:<div className="empty detail-empty">Chọn một phiếu trong danh sách để xem thông tin và thao tác.</div>}
    </section>
    </div>
    {user.role==='MANAGER'&&<section className="card asset-section">
    <div className="section-kicker">TÌNH TRẠNG THIẾT BỊ</div>
    <h2>Thiết bị tại địa điểm</h2>
    <div className="asset-grid">
    {view.assets.map(a=>
    <div className="asset" key={a.id}>
    <strong>
    {a.code}
    </strong>
    <span>
    {a.open} phiếu mở · {labels[a.status]||a.status}
    </span>
    </div>)}
    {!view.assets.length&&<p>Chưa có thiết bị.</p>}
    </div>
    </section>}
    </>}
 </main>
    </>;
}
createRoot(document.getElementById('root')!).render(<App/>);
