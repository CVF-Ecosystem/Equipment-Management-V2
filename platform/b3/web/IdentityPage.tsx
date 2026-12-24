import React, { useState, useRef } from 'react';
import {loginWait} from './loginWait';
import {said, useEmbedded, type Embedded} from './embedded';
import {person} from './text';
type Session={site:string;member:string;role:string};
type Equipment={id:string;code:string;lifecycle:string};
type Repair={id:string;version:number;state:string};
type Account={employee:string;member:string;username:string|null;role:string;active:boolean;employeeActive:boolean;name:string|null;canCreate:boolean};
// In the application people are chosen from these two lists instead of typing a code.
const mayCreate=(a:Account)=>a.canCreate;
const mayEdit=(a:Account)=>a.username!==null&&a.employeeActive;
type Grant={id:string;member:string;equipment:string;startMs:number;endMs:number;reason:string;revokedMs:number|null};
const labels:Record<string,string>={OPERATOR:'Vận hành',MANAGER:'Quản lý',TECH:'Kỹ thuật',ACCOUNT_ADMIN:'Quản trị tài khoản',REPORTED:'Mới báo hỏng',ASSIGNED:'Đã phân công',CLOSED:'Đã hoàn thành'};
const key=()=>`web-${crypto.randomUUID()}`;
// The server answers with a short code. Inside the one application it is said in everyday words.
const refusals:Record<string,string>={CONFLICT:'Tên đăng nhập này đã có người dùng, hoặc nhân viên này đã có tài khoản.',NOT_FOUND:'Không tìm thấy nhân viên hoặc tài khoản này.',INVALID:'Thông tin chưa hợp lệ. Mã và tên đăng nhập chỉ gồm chữ không dấu, số, gạch nối hoặc gạch dưới. Mật khẩu từ 8 ký tự.',ROLE:'Không được thao tác với tài khoản này.'};
// section: which of the account administrator's two menu entries is on screen.
export function IdentityPage({app,section}:{app?:Embedded;section?:'accounts'|'approve'}){
 const own=useRef(''), token=app?.token??own;
 const epoch=useRef(0);
 const retry=useRef<Record<string,{body:string;key:string}>>({});
 const [session,S]=useState<Session|null>(app?.user??null),[site,siteSet]=useState('A'),[username,userSet]=useState(''),[password,passSet]=useState(''),[status,statusSet]=useState(app?'Đang tải…':'Vui lòng đăng nhập để tiếp tục.'),[busy,busySet]=useState(false);
 const [equipment,E]=useState<Equipment[]>([]),[eq,EQ]=useState(''),[repairs,R]=useState<Repair[]>([]),[selected,SEL]=useState(''),[summary,SUM]=useState<{open:number;closed:number}|null>(null),[accounts,A]=useState<Account[]>([]),[grants,G]=useState<Grant[]>([]);
 const [employee,EMP]=useState(''),[newUser,NU]=useState(''),[newPass,NP]=useState(''),[accountId,AI]=useState(''),[rename,RN]=useState(''),[member,M]=useState(''),[grantEquipment,GE]=useState(''),[start,ST]=useState(''),[end,EN]=useState(''),[reason,RE]=useState(''),[note,N]=useState(''),[work,W]=useState(''),[photo,P]=useState(''),[assignee,AS]=useState('');
 const [recovery,RC]=useState(false),[resetPass,RP]=useState('');
 const [listed,LI]=useState(false);
 const [approving,AP]=useState(false),[newCode,NC]=useState(''),[newRole,NR]=useState('OPERATOR');
 const reset=()=>{LI(false);RC(false);RP('');AP(false);NC('');NR('OPERATOR');epoch.current++;token.current='';retry.current={};S(null);E([]);EQ('');R([]);SEL('');SUM(null);A([]);G([]);EMP('');NU('');NP('');AI('');RN('');M('');GE('');ST('');EN('');RE('');N('');W('');P('');AS('');passSet('');};
 async function request<T>(path:string,opts:RequestInit={}):Promise<T>{const requestEpoch=epoch.current;
 const headers=new Headers(opts.headers);
 if(token.current)headers.set('Authorization',`Bearer ${token.current}`);
 const response=await fetch(path,{...opts,headers});
 const body=await response.json().catch(()=>({}));
 if(!response.ok){const refused=(message:string)=>Object.assign(new Error(message),{status:response.status});if(response.status===401)app?.end();if(response.status===401&&token.current&&requestEpoch===epoch.current){reset();statusSet('Phiên đã hết hạn. Vui lòng đăng nhập lại.');}throw refused(response.status===429?loginWait(response,body.code):(app?refusals[body.code]:body.message)||'Không thể hoàn tất yêu cầu.');}return body as T;}
 async function post<T>(path:string,payload:unknown,business=false):Promise<T>{const body=JSON.stringify(payload), headers:Record<string,string>={'Content-Type':'application/json'};
 if(business){const old=retry.current[path];
 if(!old||old.body!==body)retry.current[path]={body,key:key()};headers['Idempotency-Key']=retry.current[path].key;}const result=await request<T>(path,{method:'POST',headers,body});delete retry.current[path];
 return result;}
 async function refresh(s:Session,preferred=''):Promise<Account[]|undefined>{const currentEpoch=epoch.current;
 if(s.role==='ACCOUNT_ADMIN'){const x=await request<{items:Account[];recovery?:boolean;approve?:boolean}>('/v2/accounts');
 if(currentEpoch===epoch.current){A(x.items);LI(true);RC(!!x.recovery);AP(!!x.approve);
  // A choice no longer offered is dropped rather than sent again.
  if(app){EMP(old=>x.items.some(a=>a.employee===old&&mayCreate(a))?old:'');AI(old=>x.items.some(a=>a.member===old&&mayEdit(a))?old:'');}}
 return x.items;}const [list,totals,gs]=await Promise.all([request<{items:Equipment[]}>('/v1/equipment'),s.role==='MANAGER'?request<{open:number;closed:number}>('/v1/reports/summary'):Promise.resolve(null),s.role==='MANAGER'?request<{items:Grant[]}>('/v2/grants'):Promise.resolve({items:[]})]);
 const chosen=list.items.some(x=>x.id===preferred)?preferred:list.items[0]?.id||'';
 const hist=chosen?await request<{items:Repair[]}>(`/v1/equipment/${encodeURIComponent(chosen)}/repairs`):{items:[]};
 if(currentEpoch!==epoch.current)return;E(list.items);EQ(chosen);R(hist.items);SEL(old=>hist.items.some(x=>x.id===old)?old:hist.items[0]?.id||'');SUM(totals);G(gs.items);}
 async function run(f:()=>Promise<void>){busySet(true);try{await f();}catch(e){statusSet(said(e));}finally{busySet(false);}}
 const login=(e:React.FormEvent)=>{e.preventDefault();run(async()=>{reset();
 const result=await post<{token:string;expiresAt:number}>('/v2/login',{site,username,password});token.current=result.token;passSet('');
 const who=await request<Session>('/v2/session');
 if(!['OPERATOR','MANAGER','TECH','ACCOUNT_ADMIN'].includes(who?.role)){
   try{await post('/v2/logout',{});}finally{reset();}
   throw new Error('Vai trò không được hỗ trợ. Vui lòng liên hệ quản trị viên.');
 }
 S(who);
 await refresh(who);statusSet('Đã đăng nhập. Sẵn sàng thao tác.');});};
 const logout=(all=false)=>run(async()=>{try{await post(all?'/v2/logout-all':'/v2/logout',{});}finally{reset();statusSet(all?'Đã đăng xuất khỏi mọi phiên.':'Đã đăng xuất.');}});
 const approve=()=>run(async()=>{
 try{await post('/v2/employees/approve',{code:newCode,role:newRole});}
 catch(e){
  const reason=e instanceof Error?e.message:'';
  throw new Error(reason==='CONFLICT'||reason===refusals.CONFLICT?'Mã này đã được dùng hoặc đã duyệt với vai trò khác.'
   :reason==='INVALID'||reason===refusals.INVALID?'Mã chỉ gồm chữ không dấu, số, gạch nối hoặc gạch dưới.':'Chưa duyệt được mã. Hãy thử lại.');
 }
 statusSet('Đã duyệt mã. Quản lý thêm hồ sơ bằng tệp nhập, sau đó cấp tài khoản.');
 NC('');
 });
 const current=repairs.find(x=>x.id===selected);
 const again=async(message:string,preferred=eq)=>{if(session)await refresh(session,preferred);statusSet(message);};
 // One account change. When the server refuses it in the application, another session has usually changed
 // the person: nothing was written, so read the lists again and say so. What else was typed is kept.
 const change=(write:()=>Promise<unknown>,done:string,kept:(items:Account[])=>boolean)=>run(async()=>{
  try{await write();}
  catch(e){
   const status=(e as {status?:number}).status;
   if(!app||!session||!token.current||!status||status>=500||status===429)throw e;
   const items=await refresh(session).catch(()=>undefined);
   throw new Error(said(e)+' Chưa ghi gì.'+(items&&!kept(items)?' Người đã chọn không còn trong danh sách, hãy chọn lại.':''));
  }
  await again(done);
 });
 const creatable=(items:Account[])=>items.some(a=>a.employee===employee&&mayCreate(a));
 const editable=(items:Account[])=>items.some(a=>a.member===accountId&&mayEdit(a));
 // The old separate page types the codes; the application picks a person.
 const unchosen=!!app&&!accountId;
 const upload=()=>run(async()=>{const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqsgEAAHDAQSZuF4JAAAAAElFTkSuQmCC'),c=>c.charCodeAt(0));
 const form=new FormData();form.append('file',new Blob([bytes],{type:'image/png'}),'anh-thu.png');
 const result=await request<{id:string}>('/v1/photos',{method:'POST',headers:{'Idempotency-Key':key()},body:form});P(result.id);statusSet('Đã tải ảnh thử.');});
 useEmbedded(app,()=>run(async()=>{await refresh(app!.user);statusSet('Đã tải xong. Chọn việc cần làm bên dưới.');}));
 const content=<div className="content">
{!app&&<div className="heading">
<div>
<div className="eyebrow">
<span/> TRUNG TÂM BẢO TRÌ</div>
<h1>{session?'Công việc của bạn':'Đăng nhập tài khoản.'}<br/>
<em>{session?'Rõ ràng trong từng bước.':'Tiếp tục công việc của bạn.'}</em>
</h1>
<p>{session?'Các chức năng hiển thị theo vai trò của bạn tại đơn vị.':'Dùng tài khoản cá nhân do đơn vị cấp để báo hỏng, theo dõi hoặc xử lý thiết bị.'}</p>
</div>{session&&<div className="session-actions">
<button id="logout" disabled={busy} className="button secondary" onClick={()=>logout()}>Đăng xuất</button>
<button id="logout-all" disabled={busy} className="button secondary" onClick={()=>logout(true)}>Đăng xuất mọi phiên</button>
</div>}</div>}
<div id="status" role="status" className="notice">● &nbsp;{status}</div>
 {!session?<section className="card login-card">
<div className="section-kicker">TÀI KHOẢN CÁ NHÂN</div>
<h2>Đăng nhập</h2>
<form onSubmit={login}>
<label htmlFor="site">Đơn vị</label>
<input id="site" value={site} onChange={e=>siteSet(e.target.value)} required/>
<label htmlFor="username">Tên đăng nhập</label>
<input id="username" autoComplete="username" value={username} onChange={e=>userSet(e.target.value)} required/>
<label htmlFor="password">Mật khẩu</label>
<input id="password" type="password" autoComplete="current-password" value={password} onChange={e=>passSet(e.target.value)} required/>
<button id="login" className="button primary full" disabled={busy}>Đăng nhập →</button>
</form>
</section>:session.role==='ACCOUNT_ADMIN'?<div className={app?'workspace single':'workspace'}>
{section!=='approve'&&<><section className="card">
<div className="section-kicker">01 / NHÂN VIÊN</div>
<h2>Cấp tài khoản</h2>
<p>Chọn nhân viên chưa có tài khoản và đặt thông tin đăng nhập.</p>
{app?<>
<label htmlFor="employee">Nhân viên</label>
<select id="employee" value={employee} onChange={e=>EMP(e.target.value)}>
<option value="">Chọn người</option>
{accounts.filter(mayCreate).map(a=><option key={a.employee} value={a.employee}>{person(a.name,a.employee)}</option>)}
</select>
{listed&&!accounts.some(mayCreate)&&<p className="none">Không còn nhân viên nào chưa có tài khoản. Muốn cấp cho người mới: {approving?'duyệt mã ở mục Duyệt nhân viên, rồi ':''}nhờ quản lý thêm hồ sơ ở mục Danh mục.</p>}
</>:<>
<label htmlFor="employee">Mã nhân viên</label>
<input id="employee" value={employee} onChange={e=>EMP(e.target.value)}/>
</>}
<label htmlFor="new-username">Tên đăng nhập</label>
<input id="new-username" value={newUser} onChange={e=>NU(e.target.value)}/>
<label htmlFor="new-password">Mật khẩu ban đầu</label>
<input id="new-password" type="password" value={newPass} onChange={e=>NP(e.target.value)}/>
<button id="create-account" className="button primary" disabled={busy||(!!app&&!employee)} onClick={()=>change(async()=>{await post('/v2/accounts',{employee,username:newUser,password:newPass});NP('');},'Đã cấp tài khoản.',creatable)}>Cấp tài khoản</button>
<div id="accounts">{accounts.filter(a=>!app||a.employeeActive).map(a=>
<div className="list-row" key={a.employee}>
<strong>{app&&a.name?person(a.name,a.member):a.member} · {a.employee}</strong>
<span>{a.username||'Chưa cấp'} · {labels[a.role]||a.role} · {a.active?'Đang hoạt động':'Chưa hoạt động'}</span>
</div>)}</div>
</section>
<section className="card">
<div className="section-kicker">02 / THAY ĐỔI</div>
<h2>Quản lý tài khoản</h2>
{app?<>
<label htmlFor="account-id">Tài khoản của</label>
<select id="account-id" value={accountId} onChange={e=>AI(e.target.value)}>
<option value="">Chọn người</option>
{accounts.filter(mayEdit).map(a=><option key={a.member} value={a.member}>{person(a.name,a.member)}{a.active?'':' · Đang khóa'}</option>)}
</select>
{listed&&!accounts.some(mayEdit)&&<p className="none">Chưa có tài khoản nào để sửa. Hãy cấp tài khoản ở khung phía trên trước.</p>}
</>:<>
<label htmlFor="account-id">Mã thành viên</label>
<input id="account-id" value={accountId} onChange={e=>AI(e.target.value)}/>
</>}
<label htmlFor="rename">Tên đăng nhập mới</label>
<input id="rename" value={rename} onChange={e=>RN(e.target.value)}/>
<div className="session-actions">
<button id="rename-account" className="button secondary" disabled={busy||unchosen} onClick={()=>change(()=>post(`/v2/accounts/${encodeURIComponent(accountId)}/rename`,{username:rename}),'Đã đổi tên đăng nhập.',editable)}>Đổi tên</button>
<button id="lock-account" className="button dark" disabled={busy||unchosen} onClick={()=>change(()=>post(`/v2/accounts/${encodeURIComponent(accountId)}/lock`,{}),'Đã khóa tài khoản.',editable)}>Khóa tài khoản</button>
</div>
{recovery&&<div className="recovery">
<button id="unlock-account" className="button secondary" disabled={busy||!accountId} onClick={()=>change(()=>post(`/v2/accounts/${encodeURIComponent(accountId)}/unlock`,{}),'Đã mở khóa tài khoản.',editable)}>Mở khóa</button>
<label htmlFor="reset-password">Mật khẩu mới (từ 8 ký tự)</label>
<input id="reset-password" type="password" autoComplete="new-password" value={resetPass} onChange={e=>RP(e.target.value)}/>
<button id="set-password" className="button secondary" disabled={busy||!accountId||[...resetPass].length<8} onClick={()=>change(async()=>{await post(`/v2/accounts/${encodeURIComponent(accountId)}/password`,{password:resetPass});RP('');},'Đã đặt lại mật khẩu. Người này cần đăng nhập lại.',editable)}>Đặt lại mật khẩu</button>
</div>}
</section></>}{approving&&section!=='accounts'&&<section className="card approve">
<div className="section-kicker">{app?'':'03 / '}NHÂN VIÊN MỚI</div>
<h2>Duyệt mã nhân viên</h2>
<p>Mã được duyệt thì quản lý mới thêm được hồ sơ bằng tệp nhập. Bước này chưa tạo tài khoản.</p>
<label htmlFor="approve-code">Mã nhân viên mới</label>
<input id="approve-code" value={newCode} maxLength={60} autoComplete="off" onChange={e=>NC(e.target.value)}/>
<label htmlFor="approve-role">Công việc</label>
<select id="approve-role" value={newRole} onChange={e=>NR(e.target.value)}>
<option value="OPERATOR">Vận hành</option>
<option value="TECH">Kỹ thuật</option>
</select>
<button id="approve" className="button primary" disabled={busy||!newCode.trim()} onClick={approve}>Duyệt mã</button>
</section>}
</div>:<>
<section id="summary" className="summary-grid">
<div className="metric">
<div>
<small>THIẾT BỊ HIỆN CÓ</small>
<strong>{equipment.length}</strong>
</div>
</div>
<div className="metric">
<div>
<small>PHIẾU ĐANG MỞ</small>
<strong>{summary?.open??'—'}</strong>
</div>
</div>
<div className="metric">
<div>
<small>ĐÃ HOÀN THÀNH</small>
<strong>{summary?.closed??'—'}</strong>
</div>
</div>
</section>
<div className="workspace">
<div className="main-column">
<section className="card">
<div className="section-kicker">01 / THIẾT BỊ</div>
<h2>Lịch sử xử lý</h2>
<label htmlFor="equipment">Thiết bị</label>
<select id="equipment" value={eq} onChange={e=>run(async()=>{if(session)await refresh(session,e.target.value);statusSet('Đã cập nhật lịch sử.');})}>{equipment.map(x=>
<option key={x.id} value={x.id}>{x.code}</option>)}</select>
<div id="history">{repairs.length?repairs.map(x=>
<button key={x.id} data-testid="ticket" data-ticket-id={x.id} className={`history-row ${selected===x.id?'selected':''}`} onClick={()=>SEL(x.id)}>
<span className="history-title">
<strong>Phiếu {x.id}</strong>
<small>Phiên bản {x.version}</small>
</span>
<span className="badge">{labels[x.state]||x.state}</span>
</button>):<div className="empty">Chưa có phiếu cho thiết bị này.</div>}</div>
</section>{session.role==='OPERATOR'&&<section className="card">
<div className="section-kicker">02 / GHI NHẬN</div>
<h2>Báo sự cố thiết bị</h2>
<label htmlFor="note">Mô tả sự cố</label>
<textarea id="note" value={note} onChange={e=>N(e.target.value)}/>
<div className="session-actions">
<button id="photo" className="button secondary" disabled={busy} onClick={upload}>＋ Tạo ảnh thử</button>
<span>{photo?'Đã đính kèm ảnh thử':''}</span>
<button id="report" className="button primary" disabled={busy} onClick={()=>run(async()=>{const result=await post<Repair>('/v1/repairs',{equipmentId:eq,description:note.trim(),attachmentIds:photo?[photo]:[]},true);N('');P('');
 await again('Đã tạo phiếu.',eq);SEL(result.id);})}>Gửi báo hỏng</button>
</div>
</section>}</div>
<aside className="detail-column">{session.role==='MANAGER'&&<>
<section className="card">
<div className="section-kicker">02 / PHÂN CÔNG</div>
<h2>Giao phiếu sửa chữa</h2>
<p>{current?`Phiếu ${current.id}`:'Chọn phiếu trong lịch sử.'}</p>
<label htmlFor="assignee">Mã kỹ thuật viên</label>
<input id="assignee" value={assignee} onChange={e=>AS(e.target.value)} placeholder={`${session.site}-T`}/>
<button id="assign" className="button primary" disabled={busy||!current} onClick={()=>run(async()=>{if(!current)return;
 await post(`/v1/repairs/${encodeURIComponent(current.id)}/assign`,{version:current.version,assignee:assignee||`${session.site}-T`},true);
 await again('Đã phân công.');})}>Phân công</button>
</section>
<section className="card">
<div className="section-kicker">03 / GIAO XE</div>
<h2>Phân công tạm thời</h2>
<label htmlFor="grant-member">Người nhận</label>
<input id="grant-member" value={member} onChange={e=>M(e.target.value)}/>
<label htmlFor="grant-equipment">Mã thiết bị</label>
<input id="grant-equipment" value={grantEquipment} onChange={e=>GE(e.target.value)}/>
<label htmlFor="grant-start">Bắt đầu</label>
<input id="grant-start" type="datetime-local" value={start} onChange={e=>ST(e.target.value)}/>
<label htmlFor="grant-end">Kết thúc</label>
<input id="grant-end" type="datetime-local" value={end} onChange={e=>EN(e.target.value)}/>
<label htmlFor="grant-reason">Lý do</label>
<input id="grant-reason" value={reason} onChange={e=>RE(e.target.value)}/>
<button id="grant" className="button primary" disabled={busy} onClick={()=>run(async()=>{await post('/v2/grants',{member,equipment:grantEquipment,startMs:new Date(start).getTime(),endMs:new Date(end).getTime(),reason});
 await again('Đã giao xe tạm.');})}>Giao xe</button>
<div id="grants">{grants.map(g=>
<div className="list-row" key={g.id} data-grant-id={g.id}>
<strong>{g.member} · {g.equipment}</strong>
<span>{g.reason} · {g.revokedMs?'Đã thu hồi':`${new Date(g.startMs).toLocaleString('vi-VN')} – ${new Date(g.endMs).toLocaleString('vi-VN')}`}</span>{!g.revokedMs&&<button className="button secondary revoke" disabled={busy} onClick={()=>run(async()=>{await post(`/v2/grants/${encodeURIComponent(g.id)}/revoke`,{});
 await again('Đã thu hồi quyền tạm.');})}>Thu hồi</button>}</div>)}</div>
</section>
</>}{session.role==='TECH'&&<section className="card">
<div className="section-kicker">02 / XỬ LÝ</div>
<h2>Hoàn thành công việc</h2>
<p>{current?`Phiếu ${current.id}`:'Chọn phiếu được giao.'}</p>
<label htmlFor="work">Nội dung xử lý</label>
<textarea id="work" value={work} onChange={e=>W(e.target.value)}/>
<button id="close" className="button dark" disabled={busy||!current} onClick={()=>run(async()=>{if(!current)return;
 await post(`/v1/repairs/${encodeURIComponent(current.id)}/close`,{version:current.version,work:work.trim()},true);W('');
 await again('Đã hoàn thành.');})}>Hoàn thành phiếu</button>
</section>}</aside>
</div>
</>}
 {!app&&<footer>THIẾT BỊ <span>·</span> Không gian thử nghiệm cục bộ</footer>}
</div>;
 if(app)return content;
 return <div className="app-shell">
<aside className="sidebar">
<div className="brand">
<span className="brand-mark">✳</span>
<div>
<strong>THIẾT BỊ</strong>
<small>QUẢN LÝ BẢO TRÌ</small>
</div>
</div>
<div className="side-label">KHÔNG GIAN LÀM VIỆC</div>
<div className="nav-active">▦ &nbsp; {session?.role==='ACCOUNT_ADMIN'?'Quản trị tài khoản':'Bảo trì thiết bị'}</div>
<div className="side-bottom">● &nbsp; Môi trường thử cục bộ<br/>
<small>Chỉ sử dụng dữ liệu mẫu</small>
</div>
</aside>
<main>
<header className="topbar">
<div className="breadcrumb">Không gian làm việc <span>/</span> <strong>{session?'Bảo trì thiết bị':'Đăng nhập'}</strong>
</div>{session&&<div className="identity">
<span className="identity-icon">●</span>
<div>
<strong>{session.member}</strong>
<small>Đơn vị {session.site} · {labels[session.role]||session.role}</small>
</div>
</div>}</header>
{content}
</main>
</div>;
}
