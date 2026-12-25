import React,{useEffect,useRef,useState} from 'react';
import {loginWait} from '../loginWait';
import {said, useEmbedded, useReveal, useShow, useVehicleLabel, type Embedded} from '../embedded';
import {namer, vnDay, type Names} from '../text';

type User={member:string;site:string;role:string};
type Event={revision:number;action:string;actor:string;atMs:number;reason:string;data:unknown};
type Cycle={id:string;equipment:string;system:string;kind:string;job:string;months:number|null;hours:number|null;completed:string;currentMeter:number|null;revision:number;repairId:string|null;due:{date:string|null;meter:number|null;byDate:boolean;byHours:boolean;confirmHours:boolean;status:string}|null;history:Event[];active?:boolean;lifecycle?:string;code?:string};
type Data={today:string;assets:{id:string;code:string}[];repairs:{id:string;equipment:string;description:string}[];items:Cycle[];names?:Names;
 // The newest Checklist reading of each vehicle that waits for no decision, cut to two decimals by the server.
 checklist?:Record<string,{day:string;meter:number}>};
type Request={body:object;key:string;message:string};
const empty:Data={today:'',assets:[],repairs:[],items:[]};
const labels:Record<string,string>={CREATE:'Tạo lịch',READ:'Ghi chỉ số',CONFIRM:'Xác nhận giờ',ADJUST:'Điều chỉnh chu kỳ',LINK:'Gắn phiếu',COMPLETE:'Hoàn thành',TRANSFER_IN:'Nhận theo xe chuyển đến',METER_CHANGE:'Thay đồng hồ theo Checklist'};
const departed=(x:{lifecycle?:string})=>x.lifecycle==='RETIRED'?'Xe đã thanh lý':'Xe đã chuyển đi';
const errors:Record<string,string>={SESSION:'Phiên đã hết. Vui lòng đăng nhập lại.',ROLE:'Tài khoản không có quyền quản lý lịch.',STALE:'Dữ liệu đã thay đổi. Hãy tải lại.',STATE:'Không thể thực hiện với trạng thái hiện tại.',NOT_FOUND:'Không tìm thấy dữ liệu trong phạm vi được phép.',KEY_REUSED:'Nội dung không khớp. Cần đối soát.',RETRY_EXPIRED:'Đã hết hạn gửi lại. Cần đối soát.',DUPLICATE:'Đã có lịch cho thiết bị, phân hệ và loại việc này.',OPEN_REPAIR:'Phiếu đang mở. Không thể điều chỉnh chu kỳ hoặc gắn thêm phiếu.'};
class ApiError extends Error{}
const numberOrNull=(v:string)=>v.trim()===''?null:Number(v);
const time=(ms:number)=>new Date(ms).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
// plain: leave out the server's ticket identifier, which tells a reader nothing.
function eventValues(data:unknown,plain:boolean):string {
 const root=data as {values?:Record<string,unknown>;after?:Record<string,unknown>;repairId?:string;source?:{site:string}}|null;
 // Completion clears the live link. The event retains the completed ticket.
 const values:Record<string,unknown>=root?.values||(root?.repairId?{...root.after,repairId:root.repairId}:root?.after)||{};
 const names:Record<string,string>={months:'Tháng',hours:'Giờ',completed:'Ngày hoàn tất',completedMeter:'Chỉ số hoàn tất',currentMeter:'Chỉ số hiện tại',elapsed:'Giờ đã chạy',changed:'Thay đồng hồ',repairId:'Phiếu'};
 const origin=root?.source?['Từ đơn vị '+root.source.site]:[];
 return origin.concat(Object.entries(names).filter(([k])=>Object.hasOwn(values,k)&&!(plain&&k==='repairId')).map(([k,label])=>label+': '+(values[k]===null?'không có':values[k]===true?'có':values[k]===false?'không':String(values[k])))).join(' · ');
}
// start: the schedule a figure of the overview led to.
export function CyclePage({app,start}:{app?:Embedded;start?:string}){
 const label=useVehicleLabel(app?.token);
 const own=useRef(''),token=app?.token??own,pending=useRef<Request|null>(null);
 const [site,setSite]=useState('A'),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[user,setUser]=useState<User|null>(app?.user??null);
 const [view,setView]=useState<Data>(empty),[selected,setSelected]=useState(''),[busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[status,setStatus]=useState(app?'Đang tải…':'Đăng nhập bằng tài khoản quản lý để bắt đầu.');
 const [equipment,setEquipment]=useState(''),[system,setSystem]=useState(''),[kind,setKind]=useState('SERVICE'),[job,setJob]=useState(''),[months,setMonths]=useState(''),[hours,setHours]=useState(''),[completed,setCompleted]=useState(''),[completedMeter,setCompletedMeter]=useState(''),[currentMeter,setCurrentMeter]=useState(''),[reason,setReason]=useState('');
 const [opReason,setOpReason]=useState(''),[reading,setReading]=useState(''),[changed,setChanged]=useState(false),[elapsed,setElapsed]=useState(''),[adjustMonths,setAdjustMonths]=useState(''),[adjustHours,setAdjustHours]=useState(''),[repair,setRepair]=useState('');
 const item=view.items.find(x=>x.id===selected);
 const [arrived,setArrived]=useState('');
 // Names are added only inside the one application; the separate page keeps the codes alone.
 const who=namer(app?view.names:undefined);
 const availableRepairs=view.repairs.filter(x=>x.equipment===item?.equipment);
 const inactive=!!item&&!view.assets.some(a=>a.id===item.equipment);
 useEffect(()=>{if(item){setAdjustMonths(item.months===null?'':String(item.months));setAdjustHours(item.hours===null?'':String(item.hours));}},[item?.id,item?.revision]);
 function clear(){token.current='';pending.current=null;setUser(null);setView(empty);setPassword('');setSelected('');setEquipment('');setSystem('');setKind('SERVICE');setJob('');setMonths('');setHours('');setCompleted('');setCompletedMeter('');setCurrentMeter('');setReason('');setOpReason('');setReading('');setChanged(false);setElapsed('');setAdjustMonths('');setAdjustHours('');setRepair('');setLocked(false);}
 async function call<T>(url:string,body?:object,key?:string):Promise<T>{
  const headers=new Headers();if(token.current)headers.set('Authorization','Bearer '+token.current);if(body)headers.set('Content-Type','application/json');if(key)headers.set('Idempotency-Key',key);
  const response=await fetch(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  if(response.status===401){clear();app?.end();throw new Error(errors.SESSION);}const value=await response.json();
  if(response.status===429)throw new ApiError(loginWait(response,value.code));
  if(!response.ok)throw new ApiError(errors[value.code]||'Không thể thực hiện. Hãy tải lại và kiểm tra.');return value as T;
 }
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);try{await fn();}catch(e){setStatus(said(e));}finally{setBusy(false);}}
 async function refresh(){const data=await call<Data>('/v2/cycle');setView(data);setEquipment(old=>data.assets.some(x=>x.id===old)?old:(data.assets[0]?.id||''));setSelected(old=>data.items.some(x=>x.id===old)?old:'');return data;}
 function login(e:React.FormEvent){e.preventDefault();run(async()=>{clear();try{token.current=(await call<{token:string}>('/v2/login',{site,username,password})).token;const u=await call<User>('/v2/session');if(u.role!=='MANAGER'){try{await call('/v2/logout',{});}finally{clear();}throw new Error(errors.ROLE);}await refresh();setUser(u);setStatus('Đã đăng nhập.');}catch(e){clear();throw e;}});}
 function send(body?:object,message?:string){run(async()=>{
  if(body&&!pending.current){pending.current={body,key:crypto.randomUUID(),message:message||'Đã lưu.'};setLocked(true);}
  const p=pending.current;if(!p)return;
  try{const result=await call<{id:string}>('/v2/cycle',p.body,p.key);pending.current=null;setLocked(false);setSelected(result.id);setOpReason('');setReading('');setElapsed('');setChanged(false);setRepair('');await refresh();setStatus(p.message);}
  catch(e){if(!token.current)throw e;if(!pending.current)throw new Error('Đã ghi thay đổi nhưng chưa tải được danh sách. Hãy bấm Tải lại.');if(e instanceof ApiError){pending.current=null;setLocked(false);throw e;}throw new Error('Chưa nhận được kết quả. Nội dung được giữ lại; bấm Gửi lại.');}
 });}
 function create(){send({action:'CREATE',equipment,system:system.trim(),kind,job:job.trim(),months:numberOrNull(months),hours:numberOrNull(hours),completed,completedMeter:numberOrNull(completedMeter),currentMeter:numberOrNull(currentMeter),reason:reason.trim()},'Đã tạo lịch.');}
 function action(name:string,extra:object,message:string){if(item)send({action:name,id:item.id,revision:item.revision,...extra,reason:opReason.trim()},message);}
 const current=view.items.filter(x=>x.active!==false), left=view.items.filter(x=>x.active===false);
 const lockedControls=busy||locked;
 const row=(x:Cycle)=><button key={x.id} data-cycle={x.id} disabled={lockedControls} className={'ticket '+(selected===x.id?'selected':'')} onClick={()=>
    {setSelected(x.id);setOpReason('');setReading('');setElapsed('');setChanged(false);setAdjustMonths(x.months===null?'':String(x.months));setAdjustHours(x.hours===null?'':String(x.hours));setRepair('');}}>
    <span>
    <strong>
    {view.assets.find(a=>a.id===x.equipment)?.code||x.code||x.equipment} · {x.system}
    </strong>
    <small>
    {x.job} · {x.kind==='SERVICE'?'Bảo dưỡng':'Đại tu'}{x.due?.status==='DUE'&&x.due.confirmHours?' · Chờ xác nhận giờ':''}
    </small>
    </span>
    <em>
    {!x.due?departed(x):x.due.status==='DUE'?'Đến hạn':x.due.confirmHours?'Chờ xác nhận giờ':'Chưa đến hạn'}
    </em>
    </button>;
 const actionLocked=lockedControls||inactive;
 // W05. Offered beside the input and only put into it: saving stays a separate action of the manager.
 const offered=(vehicle:string,set:(value:string)=>void)=>{
  const latest=view.checklist?.[vehicle];
  return latest&&<div className="offered" data-offered>
   <p>Checklist ghi mới nhất: <b>{String(latest.meter).replace('.',',')} giờ</b>, ngày {vnDay(latest.day)}.</p>
   <button type="button" data-use disabled={lockedControls} onClick={()=>set(String(latest.meter))}>Đưa vào ô chỉ số</button>
  </div>;
 };
 const numeric=(v:string)=>v===''||Number.isFinite(Number(v));
 const field=(id:string,label:string,value:string,set:(s:string)=>void,type='text')=><label>{label}<input id={id} type={type} disabled={lockedControls} value={value} onChange={e=>set(e.target.value)} {...(type==='number'?{min:0,step:'any'}:{})}/></label>;
 useReveal(app,selected,'.detail');
 useShow(arrived);
 useEmbedded(app,()=>run(async()=>{
  const data=await refresh();
  if(!start)return setStatus('Chọn lịch để xem hạn và cập nhật.');
  const found=data.items.find(x=>x.id===start);
  if(!found)return setStatus('Lịch này không còn trong danh sách. Hãy xem lại Tổng quan.');
  setSelected(start);setArrived('.detail');
  setStatus(found.active===false?'Xe của lịch này không còn ở địa điểm. Chỉ xem được lịch sử.':'Đang xem lịch đã chọn.');
 }),locked);
 return <>
    {!app&&<header>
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
    <h1>Lịch bảo dưỡng</h1>
    <p>Theo dõi chu kỳ, đồng hồ và công việc cho từng thiết bị.</p>
    </div>
    {user&&<button id="reload" disabled={lockedControls} onClick={()=>run(async()=>
    {await refresh();setStatus('Đã tải lại.');})}>↻ &nbsp; Tải lại</button>}
    </div>
    <p id="status" role="status" className="notice">
    {status}
    </p>
 {!user?<form className="card login" onSubmit={login}>
    <div className="eyebrow">CHÀO MỪNG TRỞ LẠI</div>
    <h2>Đăng nhập</h2>
    <p>Nhập thông tin tài khoản quản lý.</p>
    {field('site','Địa điểm',site,setSite)}
    {field('username','Tên đăng nhập',username,setUsername)}<label>Mật khẩu<input type="password" id="password" value={password} onChange={e=>setPassword(e.target.value)} required/>
    </label>
    <button id="login" className="primary wide" disabled={busy}>Đăng nhập →</button>
    </form>:<>
 {locked&&<div className="retry">
    <div>
    <strong>Đang giữ thao tác chưa hoàn tất</strong>
    <p>Giữ nguyên thông tin để gửi lại hoặc đối soát.</p>
    </div>
    <button className="primary" id="retry" disabled={busy} onClick={()=>send()}>Gửi lại</button>
    </div>}
 <div className="workspace">
    <section className="card">
    <div className="eyebrow">LỊCH MỚI</div>
    <h2>Tạo lịch bảo dưỡng</h2>
    <p>Ngày hiện tại: {view.today.split('-').reverse().join('/')}. Không đặt chu kỳ mặc định.</p>
    <label>Thiết bị<select id="equipment" disabled={lockedControls} value={equipment} onChange={e=>setEquipment(e.target.value)}>
    {view.assets.map(x=>
    <option key={x.id} value={x.id}>
    {label(x)}
    </option>)}
    </select>
    </label>
    {field('system','Phân hệ',system,setSystem)}<label>Loại việc<select id="kind" disabled={lockedControls} value={kind} onChange={e=>setKind(e.target.value)}>
    <option value="SERVICE">Bảo dưỡng</option>
    <option value="OVERHAUL">Đại tu</option>
    </select>
    </label>
    {field('job','Nội dung công việc',job,setJob)}<div className="pair">
    {field('months','Chu kỳ tháng',months,setMonths,'number')}
    {field('hours','Chu kỳ giờ',hours,setHours,'number')}
    </div>
    {field('completed','Ngày hoàn tất gần nhất',completed,setCompleted,'date')}<div className="pair">
    {field('completed-meter','Chỉ số khi hoàn tất',completedMeter,setCompletedMeter,'number')}
    {field('current-meter','Chỉ số hiện tại',currentMeter,setCurrentMeter,'number')}
    </div>
    {hours.trim()&&offered(equipment,setCurrentMeter)}
    {field('reason','Lý do tạo lịch',reason,setReason)}<button id="create" className="primary wide" disabled={lockedControls||!equipment||!system.trim()||!job.trim()||!completed||!reason.trim()||(!months&&!hours)||![months,hours,completedMeter,currentMeter].every(numeric)} onClick={create}>Tạo lịch →</button>
    </section>
 <div>
    <section className="card list">
    <div className="eyebrow">THEO DÕI TẠI ĐỊA ĐIỂM</div>
    <h2>Danh sách lịch <span className="count">
    {current.length}
    </span>
    </h2>
    <p>Chọn lịch để xem hạn và điều chỉnh.</p>
    {!current.length&&<div className="empty">Chưa có lịch bảo dưỡng.</div>}
    {current.map(row)}
    {left.length>0&&<div className="departed">
    <h3>Lịch sử xe không còn ở đơn vị</h3>
    <p>Chỉ để xem lại, không tính đến hạn.</p>
    {left.map(row)}
    </div>}
    </section>
 {item&&<section className="card detail">
    <div className="eyebrow">CHI TIẾT LỊCH</div>
    <h2>
    {item.system} · {item.job}
    </h2>
    <div className="facts">
    <div>
    <small>Chu kỳ</small>
    <strong>
    {item.months??'—'} tháng · {item.hours??'—'} giờ</strong>
    </div>
    <div>
    <small>Ngày hoàn tất</small>
    <strong>
    {item.completed}
    </strong>
    </div>
    <div>
    <small>Chỉ số hiện tại</small>
    <strong>
    {item.currentMeter??'Chưa có'}
    </strong>
    </div>
    <div>
    <small>Lần thay đổi</small>
    <strong id="revision">
    {item.revision}
    </strong>
    </div>
    </div>
    {!item.due?<div id="due" className="due">
    <strong>{departed(item)}</strong>
    <p>Lịch được giữ để xem lại, không tính đến hạn.</p>
    </div>:<div id="due" className="due">
    <strong>
    {item.due.status==='DUE'?'Đến hạn':item.due.confirmHours?'Chờ xác nhận giờ':'Chưa đến hạn'}
    </strong>
    <p>Hạn ngày: {item.due.date??'Không áp dụng'}
    {item.due.byDate?' · Đã đến hạn theo ngày':''}
    </p>
    <p>Mốc giờ: {item.due.meter??'Chưa xác định'}
    {item.due.byHours?' · Đã đến hạn theo giờ':''}
    </p>
    {item.due.confirmHours&&<p className="warning">Cần xác nhận giờ đã chạy và chỉ số hiện tại.</p>}
    </div>}
 <div className="operation">
    <h3>Cập nhật lịch</h3>
    {inactive&&<p className="warning">Thiết bị không còn hoạt động tại địa điểm này; chỉ xem lịch sử.</p>}
    {field('op-reason','Lý do thao tác',opReason,setOpReason)}
    {item.hours!==null&&<>
    <div className="pair">
    {field('reading','Chỉ số hiện tại (để trống nếu thiếu)',reading,setReading,'number')}
    {field('elapsed','Số giờ đã chạy trong kỳ',elapsed,setElapsed,'number')}
    </div>
    {!inactive&&offered(item.equipment,setReading)}
    <label className="check">
    <input id="changed" type="checkbox" checked={changed} disabled={lockedControls} onChange={e=>setChanged(e.target.checked)}/> Đồng hồ đã thay</label>
    <div className="actions">
    <button id="read" disabled={actionLocked||!opReason.trim()||!numeric(reading)} onClick={()=>action('READ',{currentMeter:numberOrNull(reading),changed},'Đã ghi chỉ số.')}>Ghi chỉ số</button>
    <button id="confirm" disabled={actionLocked||!opReason.trim()||reading===''||elapsed===''||!numeric(reading)||!numeric(elapsed)} onClick={()=>action('CONFIRM',{currentMeter:numberOrNull(reading),elapsed:numberOrNull(elapsed)},'Đã xác nhận giờ.')}>Xác nhận giờ</button>
    </div>
    </>}
 <div className="pair">
    <p>Giữ giá trị hiện tại hoặc sửa; để trống một ô sẽ bỏ mốc đó.</p>
    {field('adjust-months','Chu kỳ tháng mới',adjustMonths,setAdjustMonths,'number')}
    {field('adjust-hours','Chu kỳ giờ mới',adjustHours,setAdjustHours,'number')}
    </div>
    <button id="adjust" disabled={actionLocked||!!item.repairId||!opReason.trim()||(!adjustMonths&&!adjustHours)||!numeric(adjustMonths)||!numeric(adjustHours)} onClick={()=>action('ADJUST',{months:numberOrNull(adjustMonths),hours:numberOrNull(adjustHours)},'Đã điều chỉnh chu kỳ.')}>Điều chỉnh chu kỳ</button>
    {item.repairId&&<p className="warning">Không thể điều chỉnh khi phiếu đang mở.</p>}
 <label>Phiếu kế hoạch đã phân công<select id="repair" disabled={actionLocked||!!item.repairId} value={repair} onChange={e=>setRepair(e.target.value)}>
    <option value="">Chọn phiếu</option>
    {availableRepairs.map(r=>
    <option key={r.id} value={r.id}>
    {r.description}
    </option>)}
    </select>
    </label>
    <button id="link" className="primary" disabled={actionLocked||!!item.repairId||!opReason.trim()||!repair} onClick={()=>action('LINK',{repairId:repair},'Đã gắn phiếu.')}>Gắn phiếu</button>
    {item.repairId&&<p>{app?'Đã gắn một phiếu sửa chữa.':'Đã gắn phiếu: '+item.repairId}
    </p>}
    </div>
 <div className="operation">
    <h3>Lịch sử thay đổi</h3>
    <div id="history">
    {item.history.map(h=>
    <article className="history" key={h.revision}>
    <div>
    <strong>
    {labels[h.action]||h.action}
    </strong>
    <time>
    {time(h.atMs)}
    </time>
    </div>
    <p>
    {h.reason}
    </p>
    <small>
    {who(h.actor)} · Lần {h.revision}
    </small>
    {eventValues(h.data,!!app)&&<p>{eventValues(h.data,!!app)}</p>}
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
