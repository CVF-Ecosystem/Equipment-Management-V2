import React, {useRef, useState} from 'react';
import {History,type HistoryRow} from './History';
import {loginWait} from '../loginWait';
import {OperatorQueue, type QueueStart} from '../offline/OperatorQueue';
import {openQueue} from '../offline/open';
import {Photos} from '../Photos';
import {said, useEmbedded, useReveal, useShow, useVehicleLabel, type Embedded} from '../embedded';
import {namer,type Names} from '../text';

type TicketCommand={kind:'assign'|'close'|'reassign';id:string;key:string;body:object};

type User={site:string;member:string;role:string};
type Equipment={id:string;code:string};
type Note={id:string;actor:string;atMs:number;text:string};
type Ticket={id:string;equipment:string;code:string;description:string;assignee:string|null;state:string;version:number;work:string|null;photos:number;photoIds?:string[];openedMs?:number;notes?:Note[]};
type BatchItem={id:string;description:string;version:number;work:string;key:string;result:'waiting'|'unknown'|'success'|'error';message:string};
type Asset={id:string;code:string;open:number;status:string};
type Workshop={items:Ticket[];assets:Asset[];technicians:string[];reassign?:boolean;names?:Names};
type Pending={equipmentId:string;description:string;photoKey:string;reportKey:string;photoId?:string;bytes:Uint8Array<ArrayBuffer>};
const empty:Workshop={items:[],assets:[],technicians:[]};
const labels:Record<string,string>={REPORTED:'Chờ phân công',ASSIGNED:'Đang xử lý',CLOSED:'Đã hoàn thành',OPEN:'Còn phiếu mở',CHECK_RELEASE:'Cần kiểm tra trước khi vận hành'};
const errors:Record<string,string>={
 TIME_ORDER:'Giờ đóng trước giờ mở phiếu. Chưa hoàn thành. Hãy nhờ quản lý kiểm tra giờ máy chủ.',
 SESSION:'Phiên đã hết. Vui lòng đăng nhập lại.',ROLE:'Tài khoản không có quyền thực hiện.',NOT_FOUND:'Không tìm thấy dữ liệu được phép xem.',STALE:'Dữ liệu đã thay đổi. Hãy tải lại.',STATE:'Phiếu không còn ở trạng thái phù hợp.',TECH:'Không tìm thấy kỹ thuật viên hợp lệ.',PHOTO_UNAVAILABLE:'Ảnh không còn khả dụng. Cần đối soát trước khi tiếp tục.',KEY_REUSED:'Nội dung không khớp lần gửi trước. Cần đối soát.',RETRY_EXPIRED:'Đã hết thời hạn gửi lại. Cần đối soát.',ASSIGNEE:'Phiếu không được giao cho tài khoản này.',SAME_ASSIGNEE:'Người mới phải khác người đang làm.',TYPE:'Ảnh mẫu không hợp lệ.'};
const makeKey=()=>crypto.randomUUID();
const sample=()=>Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqsgEAAHDAQSZuF4JAAAAAElFTkSuQmCC'),c=>c.charCodeAt(0));

// journalOnly: the technician's journal entry of the menu, the same tickets with only their journal.
// start: the ticket a figure of the overview led to.
export function FlowPage({app,journalOnly,start}:{app?:Embedded;journalOnly?:boolean;start?:string}){
 const label=useVehicleLabel(app?.user.role==='MANAGER'?app.token:undefined);
 const queueEnabled=useRef(false), realInput=useRef(false);
 const [queue,setQueue]=useState<QueueStart|null>(null);
 const [retry,setRetry]=useState<TicketCommand|null>(null);
 // A change on its way: leaving the page now would lose a failure that arrives later.
 const [sending,setSending]=useState(false);
 const [needsReload,setNeedsReload]=useState(false);
 const own=useRef(''), token=app?.token??own, pending=useRef<Pending|null>(null), journalPending=useRef<{repairId:string;text:string;key:string}|null>(null), batchPending=useRef<BatchItem[]>([]);
 const [site,setSite]=useState('A'),[username,setUsername]=useState(''),[password,setPassword]=useState('');
 const [user,setUser]=useState<User|null>(app?.user??null),[busy,setBusy]=useState(false),[status,setStatus]=useState(app?'Đang tải…':'Đăng nhập để bắt đầu.');
 const [equipment,setEquipment]=useState<Equipment[]>([]),[equipmentId,setEquipmentId]=useState(''),[description,setDescription]=useState(''),[hasPhoto,setHasPhoto]=useState(false),[locked,setLocked]=useState(false);
 const [view,setView]=useState<Workshop>(empty),[ticketId,setTicketId]=useState(''),[technician,setTechnician]=useState(''),[work,setWork]=useState('');
 const [history,setHistory]=useState<HistoryRow[]|null>(null),[summary,setSummary]=useState<{open:number;closed:number}|null>(null);
 const [filter,setFilter]=useState<'all'|'open'>('all'),[noteText,setNoteText]=useState(''),[journalLocked,setJournalLocked]=useState(false);
 const [reassignee,setReassignee]=useState(''),[reassignReason,setReassignReason]=useState('');
 const [arrived,setArrived]=useState('');
 const [chosen,setChosen]=useState<string[]>([]),[batchWork,setBatchWork]=useState<Record<string,string>>({}),[batch,setBatch]=useState<BatchItem[]>([]);

 const journalEnabled=view.items.some(x=>Array.isArray(x.notes)&&typeof x.openedMs==='number');
 const visible=filter==='open'?view.items.filter(x=>x.state!=='CLOSED').slice().sort((a,b)=>(a.openedMs??0)-(b.openedMs??0)||a.id.localeCompare(b.id)):view.items;
 const ticket=visible.find(x=>x.id===ticketId);
 const unresolved=batch.some(x=>x.result==='unknown'||x.result==='waiting');
 const controlsLocked=busy||journalLocked||unresolved||!!retry||needsReload;
 const localTime=(ms:number)=>new Date(ms).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
 function clear(){queueEnabled.current=false;setQueue(null);setRetry(null);setNeedsReload(false);token.current='';pending.current=null;journalPending.current=null;batchPending.current=[];setFilter('all');setNoteText('');setJournalLocked(false);setChosen([]);setBatchWork({});setBatch([]);setUser(null);setPassword('');setEquipment([]);setEquipmentId('');setDescription('');setHasPhoto(false);setLocked(false);setView(empty);setTicketId('');setTechnician('');setWork('');setHistory(null);setSummary(null);setReassignee('');setReassignReason('');}
 async function call<T>(url:string, body?:object|FormData, key?:string):Promise<T>{
  const headers=new Headers(); if(token.current)headers.set('Authorization','Bearer '+token.current);
  if(key)headers.set('Idempotency-Key',key);
  if(body && !(body instanceof FormData))headers.set('Content-Type','application/json');
  const response=await fetch(url,{method:body?'POST':'GET',headers,body:body?(body instanceof FormData?body:JSON.stringify(body)):undefined});
  if(response.status===401){clear();app?.end();throw new Error(errors.SESSION);}
  if(url==='/v2/session'){queueEnabled.current=response.headers.get('X-Operator-Queue')==='1';realInput.current=response.headers.get('X-Real-Input')==='1';}
  if(response.status>=500)throw new TypeError('Chưa nhận được kết quả từ máy chủ.');
  const value=await response.json();
  if(response.status===429)throw new Error(loginWait(response,value.code));
  if(!response.ok)throw new Error(errors[value.code]||'Không thể thực hiện. Hãy tải lại và kiểm tra.');
  return value as T;
 }
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);try{await fn();}catch(e){setStatus(said(e));}finally{setBusy(false);}}
 function change(fn:()=>Promise<void>){run(async()=>{setSending(true);try{await fn();}finally{setSending(false);}});}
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
     const closed=result.items.filter(x=>x.state==='CLOSED').length;
     const counts=u.role==='MANAGER'?{open:result.items.length-closed,closed}:null;
     // Selections are editable only for currently assigned work. A retry has
     // its own immutable payload and remains reachable even if the list empties.
     const assigned=new Set(result.items.filter(x=>x.state==='ASSIGNED').map(x=>x.id));
     setChosen(ids=>ids.filter(id=>assigned.has(id)));
     setBatchWork(old=>Object.fromEntries(Object.entries(old).filter(([id])=>assigned.has(id))));
     setView(result);
     setTicketId(old=>result.items.some(x=>x.id===old)?old:'');
     setSummary(counts);
     return result;
   }
 }
 function login(e:React.FormEvent){
   e.preventDefault();
   run(async()=>{
     clear();
     try{
       token.current=(await call<{token:string}>('/v2/login',{site,username,password})).token;
       const u=await call<User>('/v2/session');
       if(!['OPERATOR','MANAGER','TECH'].includes(u.role))throw new Error('Tài khoản này không được thao tác sửa chữa.');
       if(u.role==='OPERATOR'&&queueEnabled.current){
         try{
           const {vault,assets,rows}=await openQueue(call);
           setQueue({token:token.current,session:{user:u,vault,realInput:realInput.current},assets,rows});
           setPassword('');
           return;
         }catch(err){
           if(!token.current)throw err;
           throw new Error('Không mở được danh sách chờ. Kiểm tra kết nối và quyền lưu trữ rồi đăng nhập lại.');
         }
       }
       await refresh(u);
       setUser(u);setPassword('');setStatus('Đã đăng nhập.');
     }catch(err){
       if(token.current)await call('/v2/logout',{}).catch(()=>{});
       clear();throw err;
     }
   });
 }
 async function photoBlob(id:string){
   const used=token.current;
   const response=await fetch('/v2/photos/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+used}});
   // A late answer to a session already left must not close the next one.
   if(response.status===401&&used===token.current){clear();app?.end();setStatus(errors.SESSION);}
   if(!response.ok)throw new Error();
   return response.blob();
 }
 function submit(){run(async()=>{
  if(!pending.current){pending.current={equipmentId,description:description.trim(),photoKey:makeKey(),reportKey:makeKey(),bytes:sample()};setLocked(true);}
  const p=pending.current;
  try{
   if(!p.photoId){const form=new FormData();form.append('file',new Blob([p.bytes],{type:'image/png'}),'mau.png');p.photoId=(await call<{id:string}>('/v1/photos',form,p.photoKey)).id;}
   await call('/v1/repairs',{equipmentId:p.equipmentId,description:p.description,attachmentIds:[p.photoId]},p.reportKey);
   pending.current=null;setLocked(false);setDescription('');setHasPhoto(false);setStatus('Đã gửi báo hỏng.');
  }catch(e){if(!token.current)throw e;const message=e instanceof Error?e.message:'';if(e instanceof TypeError || message.includes('JSON'))throw new Error('Chưa nhận được kết quả. Nội dung và ảnh được giữ lại. Bấm Gửi lại.');throw new Error(message+' Nội dung và ảnh được giữ lại để đối soát hoặc gửi lại.');}
 });}
 function action(kind:TicketCommand['kind']){
   if(!ticket||!user)return;
   const cmd=retry??{id:ticket.id,kind,key:makeKey(),body:kind==='assign'?
     {version:ticket.version,assignee:technician}:kind==='reassign'?
     {version:ticket.version,assignee:reassignee,reason:reassignReason.trim()}:{version:ticket.version,work:work.trim()}};
   change(async()=>{
     try{
       await call((cmd.kind==='reassign'?'/v2':'/v1')+'/repairs/'+encodeURIComponent(cmd.id)+'/'+cmd.kind,cmd.body,cmd.key);
     }catch(e){
       if(!token.current)throw e;
       if(e instanceof TypeError||e instanceof SyntaxError){
         setRetry(cmd);
         throw new Error('Chưa rõ kết quả. Giữ trang này và bấm Gửi lại khi có mạng.');
       }
       setRetry(null);setNeedsReload(true);
       throw new Error((e instanceof Error?e.message:'Không ghi được.')+' Hãy tải lại để đối chiếu.');
     }
     setRetry(null);setWork('');setHistory(null);setTechnician('');setReassignee('');setReassignReason('');
     const saved={assign:'Đã phân công.',close:'Đã hoàn thành.',reassign:'Đã đổi người làm.'}[cmd.kind];
     try{await refresh(user);setStatus(saved);}
     catch(e){
       if(!token.current)throw e;
       setNeedsReload(true);
       setStatus(saved+' Chưa cập nhật danh sách. Hãy bấm Tải lại.');
     }
   });
 }
 function saveJournal(){if(!ticket||!user)return;run(async()=>{
   if(!journalPending.current){journalPending.current={repairId:ticket.id,text:noteText.trim(),key:makeKey()};setJournalLocked(true);}
   const p=journalPending.current;
   try {
     await call('/v2/journal',{repairId:p.repairId,text:p.text},p.key);
   } catch(e) {
     if(!token.current) throw e;
     if(e instanceof TypeError || e instanceof SyntaxError)
       throw new Error('Chưa nhận được kết quả. Bấm Gửi lại nhật ký.');
     journalPending.current=null;
     setJournalLocked(false);
     throw e;
   }
   journalPending.current=null;
   setJournalLocked(false);
   setNoteText('');
   try { await refresh(user); setStatus('Đã lưu nhật ký.'); }
   catch(e) {
     if(!token.current) throw e;
     setStatus('Đã lưu nhật ký. Hãy tải lại danh sách.');
   }
 });}
 function closeBatch(){if(!user)return;change(async()=>{
   if(!batchPending.current.length){batchPending.current=chosen.map(id=>{const t=view.items.find(x=>x.id===id)!;return {id,description:t.description,version:t.version,work:batchWork[id].trim(),key:makeKey(),result:'waiting' as const,message:'Đang chờ'};});}
   const list=batchPending.current;
   for(const row of list){
     if(row.result!=='waiting'&&row.result!=='unknown')continue;
     try{await call('/v1/repairs/'+encodeURIComponent(row.id)+'/close',{version:row.version,work:row.work},row.key);row.result='success';row.message='Đã hoàn thành';}
     catch(e){if(!token.current)throw e;const msg=e instanceof Error?e.message:'';if(e instanceof TypeError||e instanceof SyntaxError){row.result='unknown';row.message='Chưa rõ kết quả — cần gửi lại';}else{row.result='error';row.message=msg;}}
     setBatch(list.map(x=>({...x})));
   }
   const unknown=list.some(x=>x.result==='unknown');
   if(!unknown){batchPending.current=[];setChosen([]);setBatchWork({});}
   await refresh(user);setHistory(null);setStatus(unknown?'Có phiếu chưa rõ kết quả. Gửi lại phần chưa rõ.':'Đã xử lý các phiếu đã chọn.');
 });}
 useReveal(app,ticketId,'.detail');
 useShow(arrived);
 useEmbedded(app,()=>run(async()=>{
   const result=await refresh(app!.user);
   if(!start)return setStatus('Chọn một phiếu để xem chi tiết.');
   const found=result?.items.find(x=>x.id===start);
   if(!found)return setStatus('Phiếu này không còn trong danh sách. Hãy xem lại Tổng quan.');
   setTicketId(found.id);setArrived('.detail');
   setStatus(found.state==='CLOSED'?'Phiếu này đã được hoàn thành.':'Đang xem phiếu đã chọn.');
 }),
   !!retry||journalLocked||unresolved||sending);
 if(queue)return <OperatorQueue initial={queue} onExit={message=>{clear();setStatus(message);}}/>;
 const historyEquipment=ticket?.equipment||equipmentId;
 // Names are added only inside the one application; the separate page keeps the codes alone.
 const who=namer(app?view.names:undefined);
 return <>
    {!app&&<header>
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
    </header>}
 <main>
    <div className="intro">
    <div>
    <div className="eyebrow">QUẢN LÝ THIẾT BỊ <span> / </span> SỬA CHỮA</div>
    <h1>
    {user?.role==='OPERATOR'?'Báo hỏng thiết bị':journalOnly?'Nhật ký công việc':user?.role==='TECH'?'Công việc của tôi':'Theo dõi sửa chữa'}
    </h1>
    <p>Ghi nhận, phân công và theo dõi công việc tại một nơi.</p>
    </div>
    {user&&<button id="reload" className="secondary" disabled={busy||locked||journalLocked||unresolved||!!retry} onClick={()=>run(async()=>
    {await refresh(user);setNeedsReload(false);setHistory(null);setStatus('Đã tải lại.');})}>↻ &nbsp; Tải lại</button>}
    </div>
 <p id="status" className="notice" role="status">
    {status}
    </p>
 {retry&&<div className="retry-action">
    <p>Chỉ giữ yêu cầu này trong trang đang mở. Nếu tải lại trang hoặc đăng xuất, hãy kiểm tra lịch sử trước khi tiếp tục.</p>
    <button id="retry-action" className="primary" disabled={busy} onClick={()=>action(retry.kind)}>
      {{assign:'Gửi lại phân công',close:'Gửi lại hoàn thành',reassign:'Gửi lại đổi người làm'}[retry.kind]}
    </button>
 </div>}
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
    {visible.length}
    </span>
    </h2>
    <p>Chọn một phiếu để xem chi tiết.</p>
    {journalEnabled&&<div className="filter-bar"><button id="filter-all" disabled={controlsLocked} className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>Tất cả</button><button id="filter-open" disabled={controlsLocked} className={filter==='open'?'active':''} onClick={()=>{if(ticket?.state==='CLOSED'){setTicketId('');setHistory(null);}setFilter('open');}}>Còn tồn đọng</button></div>}
    {visible.length===0&&<div className="empty">Chưa có phiếu sửa chữa.</div>}
    {visible.map(x=>
    <div className="ticket-row" key={x.id}>
    {journalEnabled&&!journalOnly&&user.role==='TECH'&&x.state==='ASSIGNED'&&<label className="check"><input type="checkbox" data-batch-select={x.id} disabled={controlsLocked} checked={chosen.includes(x.id)} onChange={e=>setChosen(e.target.checked?[...chosen,x.id]:chosen.filter(id=>id!==x.id))}/><span>Chọn</span></label>}
    <button disabled={controlsLocked} data-ticket={x.id} key={x.id} className={'ticket '+(ticketId===x.id?'selected':'')} onClick={()=>
    {setTicketId(x.id);setNoteText('');setHistory(null);setTechnician('');setWork('');setReassignee('');setReassignReason('');}}>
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
    </button></div>)}
    {user.role==='TECH'&&(chosen.length>0||batch.length>0)&&<div className="batch-panel"><h3>Hoàn thành nhiều phiếu</h3><p>Mỗi phiếu có nội dung và kết quả riêng.</p>
    {chosen.map(id=>{const x=view.items.find(t=>t.id===id);return x&&<label key={id}>{x.description}<textarea data-batch-work={id} disabled={controlsLocked} maxLength={500} value={batchWork[id]||''} onChange={e=>setBatchWork({...batchWork,[id]:e.target.value})} placeholder="Nội dung xử lý cho phiếu này"/></label>;})}
    {batch.map(x=><div className="batch-result" data-batch-result={x.id} key={x.id}><strong>{x.description}</strong><span>{x.message}</span></div>)}
    {(chosen.length>0||unresolved)&&<button id="batch-close" className="primary wide" disabled={busy||journalLocked||!!retry||needsReload||(!unresolved&&chosen.some(id=>!batchWork[id]?.trim()))} onClick={closeBatch}>{unresolved?'Gửi lại phần chưa rõ':'Hoàn thành các phiếu đã chọn'}</button>}
    </div>}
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
    {ticket.assignee?who(ticket.assignee):'Chưa phân công'}
    </strong>
    </div>
    <div>
    <span>Ảnh đính kèm</span>
    <strong>
    {ticket.photos}
    </strong>
    </div>
    </div>
    {!journalOnly&&!!ticket.photoIds?.length&&<Photos key={ticket.id} ids={ticket.photoIds} load={photoBlob}/>}
    {Array.isArray(ticket.notes)&&typeof ticket.openedMs==='number'&&<div className="journal"><h3>Nhật ký công việc</h3><p>Ngày mở: {localTime(ticket.openedMs)}</p>{ticket.notes.length?ticket.notes.map(n=><div className="note" key={n.id}><strong>{who(n.actor)}</strong><time>{localTime(n.atMs)}</time><p>{n.text}</p></div>):<p>Chưa có nhật ký.</p>}{user.role==='TECH'&&ticket.state==='ASSIGNED'&&<><label>Nội dung nhật ký<textarea id="journal-text" disabled={controlsLocked} maxLength={500} value={noteText} onChange={e=>setNoteText(e.target.value)} placeholder="Ghi lại công việc trong ngày"/></label><button id="journal-save" className="secondary wide" disabled={busy||unresolved||!!retry||needsReload||(!journalLocked&&!noteText.trim())} onClick={saveJournal}>{journalLocked?'Gửi lại nhật ký':'Lưu nhật ký'}</button></>}</div>}
    {ticket.work&&<p>
    <strong>Nội dung xử lý:</strong> {ticket.work}
    </p>}
    {user.role==='MANAGER'&&ticket.state==='REPORTED'&&<>
    <label>Kỹ thuật viên<select id="technician" disabled={controlsLocked} value={technician} onChange={e=>setTechnician(e.target.value)}>
    <option value="">Chọn kỹ thuật viên</option>
    {view.technicians.map(x=>
    <option key={x} value={x}>
    {who(x)}
    </option>)}
    </select>
    </label>
    <button id="assign" className="primary wide" disabled={controlsLocked||!technician} onClick={()=>action('assign')}>Phân công →</button>
    </>}
    {user.role==='MANAGER'&&view.reassign&&ticket.state==='ASSIGNED'&&<div className="reassign">
    <h3>Đổi người làm</h3>
    <label>Người làm mới<select id="reassignee" disabled={controlsLocked} value={reassignee} onChange={e=>setReassignee(e.target.value)}>
    <option value="">Chọn kỹ thuật viên</option>
    {view.technicians.filter(x=>x!==ticket.assignee).map(x=>
    <option key={x} value={x}>
    {who(x)}
    </option>)}
    </select>
    </label>
    <label>Lý do đổi người (bắt buộc)<textarea id="reassign-reason" disabled={controlsLocked} maxLength={500} value={reassignReason} onChange={e=>setReassignReason(e.target.value)}/>
    </label>
    <button id="reassign" className="secondary wide" disabled={controlsLocked||!reassignee||!reassignReason.trim()} onClick={()=>action('reassign')}>Đổi người làm</button>
    </div>}
    {!journalOnly&&user.role==='TECH'&&ticket.state==='ASSIGNED'&&<>
    <label>Nội dung xử lý<textarea id="work" disabled={controlsLocked} maxLength={500} value={work} onChange={e=>setWork(e.target.value)} placeholder="Ghi lại công việc đã thực hiện"/>
    </label>
    <button id="close" className="primary wide" disabled={controlsLocked||chosen.length>0||!work.trim()} onClick={()=>action('close')}>Hoàn thành →</button>
    </>}{!journalOnly&&<button id="history" className="secondary wide" disabled={controlsLocked} onClick={()=>run(async()=>
    {const h=user.role==='MANAGER'?
      (await refresh(user))!.items.filter(x=>x.equipment===historyEquipment):
      await allPages<HistoryRow>('/v1/equipment/'+encodeURIComponent(historyEquipment)+'/repairs');
      setHistory(h);setStatus('Đã tải lịch sử.');})}>Xem lịch sử sửa chữa</button>}
    {history&&<History rows={history} manager={user.role==='MANAGER'} labels={labels} plain={!!app}/>}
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
    {label(a)}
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
