import React, {useEffect, useRef, useState} from 'react';
import {commit, read, type Draft, type Vault} from './store';
import {openQueue, vehicles} from './open';
import {loginWait} from '../loginWait';
import {useVehicleLabel} from '../embedded';
import {preparePhoto} from './photo';
import {MyRepairs} from './MyRepairs';


type User = {member:string;site:string;role:string};
type Asset = {id:string;code:string};
// realInput: the server takes photos from the device and lists the operator's own tickets.
type Session = {user:User;vault:Vault;realInput?:boolean};
const PHOTOS = 5;
const sample = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqsgEAAHDAQSZuF4JAAAAAElFTkSuQmCC';
const messages:Record<string,string> = {
  RETRY_EXPIRED:'Đã hết hạn gửi lại.', PHOTO_UNAVAILABLE:'Ảnh không còn khả dụng.',
  KEY_REUSED:'Nội dung khác lần gửi trước.', NOT_FOUND:'Không còn quyền với xe này.',
  ROLE:'Tài khoản không được báo hỏng.', SESSION:'Phiên đã hết. Hãy đăng nhập lại.',
};
class Refusal extends Error {}
// Refused for now only. The draft stays ready to send.
class Later extends Error {}
class VehicleUnavailable extends Refusal {}

function conflictHint(draft:Draft, firstReportRejected:boolean){
  if(firstReportRejected)return draft.photos?.length===0?'Máy chủ từ chối phiếu.':'Máy chủ đã nhận ảnh và từ chối phiếu.';
  if(draft.step==='checking')return 'Chưa gửi ảnh và phiếu.';
  if(draft.step==='photo')return 'Chưa rõ máy chủ đã nhận ảnh chưa. Chưa gửi phiếu.';
  return 'Có thể máy chủ đã nhận phiếu. Nhờ quản lý kiểm tra lịch sử xe trước khi lập lại.';
}
const stale = 'Danh sách đã thay đổi. Hãy cập nhật danh sách chờ.';
const storage = 'Không lưu được trên máy. Kiểm tra dung lượng và quyền lưu trữ.';

export type QueueStart = {token:string;session:Session;assets:Asset[];rows:Draft[]};
// Inside the one application it owns the sign-in, the header and which part is on screen.
type Shell = {token:{current:string};section:'report'|'drafts'|'mine';visit:number;onSaved:()=>void};
type Props = {initial?: QueueStart; onExit?: (message:string)=>void; shell?: Shell};
const titles = {report:'Báo hỏng thiết bị',drafts:'Phiếu nháp chờ gửi',mine:'Phiếu của tôi'};
const hints = {report:'Chọn xe, mô tả tình trạng rồi lưu nháp để gửi.',drafts:'Phiếu đã lưu nằm ở đây. Khi có mạng, bấm Gửi phiếu.',
  mine:'Theo dõi kết quả các phiếu bạn đã gửi.'};

function ResolveDraft({busy,confirm}:{busy:boolean;confirm:(reason:string,reference:string)=>void}){
  const [editing,setEditing]=useState(false);
  const [reason,setReason]=useState(''), [reference,setReference]=useState('');
  if(!editing)return <button data-resolve disabled={busy} onClick={()=>setEditing(true)}>Ghi kết quả đối soát</button>;
  return <div className="resolution">
    <p>Cần có mạng để xác nhận tài khoản. Kết quả chỉ lưu trên trình duyệt này. Sau khi xác nhận, bạn không thể sửa hoặc gửi lại nháp.</p>
    <label>Lý do đối soát (bắt buộc)<textarea data-reason disabled={busy} maxLength={500}
      value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <label>Mã phiếu nếu có<input data-reference disabled={busy} maxLength={100} autoComplete="off"
      value={reference} onChange={e=>setReference(e.target.value)}/></label>
    <p>Mã tự ghi, chưa được xác minh.</p>
    <div className="actions">
      <button data-back disabled={busy} onClick={()=>{setReason('');setReference('');setEditing(false);}}>Quay lại</button>
      <button className="primary" data-confirm disabled={busy||!reason.trim()}
        onClick={()=>confirm(reason.trim(),reference.trim())}>Xác nhận đã đối soát</button>
    </div>
  </div>;
}

export function OperatorQueue({initial,onExit,shell}:Props){
  const own=useRef(initial?.token??''), token=shell?.token??own;
  const label=useVehicleLabel(shell?.token,shell?.visit);
  const shows=(part:Shell['section'])=>!shell||shell.section===part;
  const [site,setSite]=useState('A'), [name,setName]=useState(''), [password,setPassword]=useState('');
  const [session,setSession]=useState<Session|null>(initial?.session??null);
  const [assets,setAssets]=useState<Asset[]>(initial?.assets??[]), [vehicle,setVehicle]=useState(initial?.assets[0]?.id??'');
  const [text,setText]=useState(''), [photo,setPhoto]=useState(false);
  const [photos,setPhotos]=useState<string[]>([]), [sent,setSent]=useState(0);
  const realInput=useRef(!!initial?.session.realInput);
  const [rows,setRows]=useState<Draft[]>(initial?.rows??[]), [cancel,setCancel]=useState('');
  // Inside the application the hint of the part on screen stands until there is something to report.
  const [status,setStatus]=useState(shell?'':initial?'Đã mở danh sách chờ. Chọn từng phiếu để gửi.':'Đăng nhập khi có mạng để mở danh sách chờ.');
  const [busy,setBusy]=useState(false);
  const [online,setOnline]=useState(navigator.onLine);
  function clear(){
    token.current=''; setSession(null); setAssets([]); setRows([]); setPassword('');
    setVehicle(''); setText(''); setPhoto(false); setPhotos([]); setCancel(''); realInput.current=false;
  }
  useEffect(()=>{
    const network=()=>setOnline(navigator.onLine);
    const restored=(event:PageTransitionEvent)=>{if(event.persisted)location.reload();};
    window.addEventListener('online',network);
    window.addEventListener('offline',network);
    window.addEventListener('pageshow',restored);
    return ()=>{
      window.removeEventListener('online',network);
      window.removeEventListener('offline',network);
      window.removeEventListener('pageshow',restored);
    };
  },[]);
  // A vehicle lent or handed over since sign-in appears when the report form is opened again while
  // online. A list that cannot be read leaves the old one; drafts and what was typed are not touched.
  const signedIn=useRef(true), asked=useRef(0);
  useEffect(()=>{
    if(signedIn.current){signedIn.current=false;return;}
    if(shell?.section!=='report'||!navigator.onLine||!session)return;
    const mine=++asked.current;
    vehicles(call).then(list=>{
      if(mine!==asked.current||!token.current)return;
      setAssets(list);
      // Another vehicle is never picked in place of one that is gone.
      setVehicle(id=>list.some(x=>x.id===id)?id:assets.length?'':list[0]?.id??'');
    }).catch(()=>{});
  },[shell?.section,shell?.visit]);
  async function call<T>(url:string, body?:object, key?:string):Promise<T>{
    const headers=new Headers(), used=token.current;
    if(token.current)headers.set('Authorization','Bearer '+token.current);
    if(key)headers.set('Idempotency-Key',key);
    if(body && !(body instanceof FormData))headers.set('Content-Type','application/json');
    const res=await fetch(url,{headers,method:body?'POST':'GET',
      body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
    if(res.status===401){
      // Tickets and pictures load on their own: a late answer to a session already left must not close the next one.
      if(used===token.current){clear();onExit?.(messages.SESSION);}
      throw new Refusal(messages.SESSION);
    }
    if(url==='/v2/session')realInput.current=res.headers.get('X-Real-Input')==='1';
    const result=await res.json();
    if(res.status===429&&result.code==='PHOTO_LIMIT')throw new Later(
      'Bạn đang có 50 ảnh chưa gắn vào phiếu. Ảnh cũ hết hạn sau 24 giờ, khi đó hãy gửi lại.');
    if(res.status===429)throw new Refusal(loginWait(res,result.code));
    if(res.status>=500)throw new TypeError();
    if(!res.ok&&url==='/v1/repairs'&&result.code==='NOT_FOUND')throw new VehicleUnavailable(messages.NOT_FOUND);
    if(!res.ok)throw new Refusal(messages[result.code]||'Không thể thực hiện yêu cầu.');
    return result;
  }
  async function photoBlob(id:string){
    const used=token.current;
    const res=await fetch('/v2/photos/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+used}});
    if(res.status===401&&used===token.current){clear();onExit?.(messages.SESSION);}
    if(!res.ok)throw new Error();
    return res.blob();
  }
  async function pick(input:HTMLInputElement){
    const files=Array.from(input.files??[]);
    input.value='';
    await run(async()=>{
      const added=[...photos], unreadable:string[]=[];
      let extra=0;
      setStatus('Đang xử lý ảnh…');
      for(const file of files){
        if(added.length>=PHOTOS){extra++;continue;}
        try{added.push(await preparePhoto(file));}
        catch{unreadable.push(file.name);}
      }
      setPhotos(added);
      setStatus([
        unreadable.length?'Không đọc được ảnh: '+unreadable.join(', ')+'. Hãy chọn hoặc chụp ảnh khác. Nội dung đã nhập vẫn giữ.':'',
        extra?`Mỗi phiếu tối đa ${PHOTOS} ảnh. Chưa thêm ${extra} ảnh.`:'',
        `Đã có ${added.length} ảnh.`,
      ].filter(Boolean).join(' '));
    });
  }
  async function run(task:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setCancel('');
    try{await task();}
    catch(e){
      setStatus(e instanceof TypeError?'Không nhận được phản hồi. Hãy kiểm tra kết nối.':
        e instanceof Error?e.message:'Chưa hoàn tất.');
    }finally{setBusy(false);}
  }
  async function load(vault:Vault){
    try{setRows(await read(vault));}
    catch{throw new Error('Không mở được danh sách chờ. Dữ liệu trên máy vẫn được giữ.');}
  }
  function login(e:React.FormEvent){
    e.preventDefault();
    run(async()=>{
      clear();
      try{
        token.current=(await call<{token:string}>('/v2/login',{site,username:name,password})).token;
        const user=await call<User>('/v2/session');
        if(user.role!=='OPERATOR')throw new Refusal(messages.ROLE);
        const {vault,assets:list,rows:kept}=await openQueue(call);
        setSession({user,vault,realInput:realInput.current});setAssets(list);setVehicle(list[0]?.id||'');setRows(kept);
        setStatus('Đã mở danh sách chờ. Chọn từng phiếu để gửi.');
      }catch(err){
        if(token.current)await call('/v2/logout',{}).catch(()=>{});
        clear();throw err;
      }
    });
  }
  if(!session)return <main className="entry">
    <div className="eyebrow">THIẾT BỊ / HIỆN TRƯỜNG</div>
    <h1>Báo hỏng thiết bị</h1>
    <form className="card login" onSubmit={login}>
      <h2>Đăng nhập</h2>
      <p role="status" id="status">{status}</p>
      <label>Địa điểm<input id="site" required value={site} onChange={e=>setSite(e.target.value)}/></label>
      <label>Tài khoản<input id="username" required value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Mật khẩu<input id="password" required type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button className="primary wide" id="login" disabled={busy}>Đăng nhập →</button>
    </form>
  </main>;
  const {user,vault}=session;
  const real=!!session.realInput;
  const pending=rows.filter(d=>!d.resolution);
  const resolved=rows.filter(d=>d.resolution);
  function resolve(d:Draft,reason:string,reference:string){
    if(d.state!=='review'||d.resolution||!reason)return;
    run(async()=>{
      const active=await call<User>('/v2/session');
      if(active.role!=='OPERATOR'||active.site!==user.site||active.member!==user.member){
        clear();onExit?.(messages.SESSION);throw new Error(messages.SESSION);
      }
      await write(d,{...d,version:d.version+1,resolution:{reason,reference:reference||undefined,at:Date.now()}});
      setStatus('Đã lưu kết quả đối soát trên trình duyệt này.');
    });
  }
  async function write(before:Draft|null,next:Draft|null){
    try{await commit(vault,before,next);}
    catch(e){throw new Error(e instanceof Error&&e.message==='STALE'?stale:storage);}
    // A completed write must not look unsuccessful if a later read fails.
    // Other tabs are reconciled on explicit refresh or a fresh login.
    const id = (before ?? next)!.id;
    setRows(existing => {
      if (!next) return existing.filter(row => row.id !== id);
      if (!before) return [...existing, next];
      return existing.map(row => row.id === id ? next : row);
    });
  }
  function save(){
    run(async()=>{
      const asset=assets.find(x=>x.id===vehicle);
      if(!asset||!text.trim()||(!real&&!photo))return;
      await write(null,{id:crypto.randomUUID(),version:1,created:Date.now(),
        equipmentId:asset.id,code:asset.code,description:text.trim(),
        ...(real?{photos:photos.map(jpeg=>({jpeg,key:crypto.randomUUID()}))}
          :{png:sample,photoKey:crypto.randomUUID()}),
        reportKey:crypto.randomUUID(),state:'draft'});
      setText('');setPhoto(false);setPhotos([]);setStatus('Đã lưu nháp trên máy. Chưa gửi.');shell?.onSaved();
    });
  }
  function send(draft:Draft){
    run(async()=>{
      let current=draft;
      async function advance(change:Partial<Draft>){
        const next={...current,...change,version:current.version+1};
        await write(current,next);
        current=next;
      }
      await advance({state:'sending',step:draft.state==='draft'?'checking':draft.step,message:undefined});
      let firstReport=false;
      try{
        const allowed=await vehicles(call);
        if(!allowed.some(x=>x.id===current.equipmentId))throw new VehicleUnavailable(messages.NOT_FOUND);
        async function upload(url:string,data:string,type:string,key:string){
          const form=new FormData();
          const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
          form.append('file',new Blob([bytes],{type}),type==='image/png'?'mau.png':'anh.jpg');
          await advance({step:'photo'});
          const photo=await call<{id:string}>(url,form,key);
          if(!photo.id)throw new TypeError();
          return photo.id;
        }
        // No report can have been sent while a picture was still missing.
        const unreported=current.step!=='report';
        for(const [i,p] of (current.photos??[]).entries()){
          if(p.id)continue;
          const id=await upload('/v2/photos',p.jpeg,'image/jpeg',p.key);
          await advance({photos:current.photos!.map((x,j)=>j===i?{...x,id}:x)});
        }
        if(current.png&&!current.photoId){
          const id=await upload('/v1/photos',current.png,'image/png',current.photoKey!);
          await advance({photoId:id});
        }
        if(current.step!=='report')await advance({step:'report'});
        firstReport=unreported;
        const attachmentIds=current.photos?current.photos.map(p=>p.id!):[current.photoId!];
        const result=await call<{id:string}>('/v1/repairs',{equipmentId:current.equipmentId,
          description:current.description,attachmentIds},current.reportKey);
        if(!result.id)throw new TypeError();
        await write(current,null);
        setSent(n=>n+1);
        setStatus(real?'Đã gửi báo hỏng. Xem ở mục Phiếu của tôi.':'Đã gửi báo hỏng. Mã phiếu '+result.id);
      }catch(e){
        if(!token.current)throw e;
        if(e instanceof Later){
          // No report was sent, and pictures already received expire before the user is told to retry. Start them again.
          await advance({state:'draft',step:undefined,message:e.message,
            photos:current.photos?.map(({jpeg})=>({jpeg,key:crypto.randomUUID()}))});
          setStatus(e.message+' Bản nháp vẫn còn trên máy.');
        }else if(e instanceof Refusal){
          let message=e.message;
          if(e instanceof VehicleUnavailable){
            setAssets(list=>list.filter(a=>a.id!==current.equipmentId));
            setVehicle(id=>id===current.equipmentId?'':id);
            message+=' '+conflictHint(current,firstReport);
          }
          await advance({state:'review',message});
          setStatus(message+' Cần đối soát. Bản lưu vẫn còn trên máy.');
        }else if(e instanceof TypeError||e instanceof SyntaxError){
          setStatus('Chưa rõ kết quả. Khi có mạng, chọn Gửi lại trên chính phiếu này.');
        }else throw e;
      }
    });
  }
  return <>
    {!shell&&<header><div className="brand"><span className="mark brandmark">✳</span> THIẾT BỊ <small>/ HIỆN TRƯỜNG</small></div>
      <div className="account">{user.member} · {user.site}
        <button id="logout" disabled={busy} onClick={()=>run(async()=>{
          let message='Đã đăng xuất.';
          try{await call('/v2/logout',{});}
          catch{message='Đã khóa trên máy. Chưa xác nhận đăng xuất với máy chủ.';}
          finally{clear();setStatus(message);onExit?.(message);}
        })}>Đăng xuất</button>
      </div>
    </header>}
    <main>
      <div className="intro"><div><div className="eyebrow">BÁO HỎNG</div><h1>{shell?titles[shell.section]:'Phiếu hiện trường'}</h1></div>
      <span className={online?'signal':'signal off'}>{online?'Thiết bị có mạng':'Đang ngoại tuyến'}</span></div>
      <p role="status" className="notice" id="status">{status||(shell&&hints[shell.section])}</p>
      <div className={shell?'workspace single':'workspace'}>
        <section className="card" hidden={!shows('report')}>
          <h2>Tạo phiếu</h2>
          <label>Thiết bị<select id="equipment" value={vehicle} disabled={busy} onChange={e=>setVehicle(e.target.value)}>
            {!vehicle&&<option value="">{assets.length?'Chọn lại xe':'Chưa được giao xe'}</option>}
            {assets.map(x=><option key={x.id} value={x.id}>{label(x)}</option>)}
          </select></label>
          <label>Mô tả tình trạng<textarea id="description" disabled={busy} value={text} maxLength={500}
            onChange={e=>setText(e.target.value)} placeholder="Nhập dấu hiệu bất thường"/></label>
          {real?<>
            <label className={busy||photos.length>=PHOTOS?'pick off-limit':'pick'}>＋ Chụp hoặc chọn ảnh
              <input id="photos" type="file" accept="image/*" multiple disabled={busy||photos.length>=PHOTOS}
                onChange={e=>pick(e.target)}/></label>
            <p id="photo-hint">Đã chọn {photos.length}/{PHOTOS} ảnh. Ảnh được thu nhỏ và bỏ thông tin vị trí.</p>
            {photos.length>0&&<div className="photos">{photos.map((jpeg,i)=><figure key={i} data-chosen={i}>
              <img src={'data:image/jpeg;base64,'+jpeg} alt={'ảnh '+(i+1)}/>
              <button disabled={busy} onClick={()=>setPhotos(list=>list.filter((_,j)=>j!==i))}>Bỏ ảnh</button>
            </figure>)}</div>}
          </>:<button id="photo" disabled={busy||photo} onClick={()=>setPhoto(true)}>{photo?'✓ Đã tạo ảnh mẫu':'＋ Tạo ảnh mẫu'}</button>}
          <button id="save" className="primary wide" disabled={busy||!vehicle||!text.trim()||(!real&&!photo)} onClick={save}>Lưu nháp</button>
          <p>Chỉ lưu trên trình duyệt này. Sau khi tải lại trang, cần có mạng để đăng nhập và mở nháp.</p>
        </section>
        <section className="card" hidden={!shows('drafts')}>
          <div className="heading"><h2>Danh sách chờ ({pending.length})</h2>
            <button id="reload" disabled={busy} onClick={()=>run(async()=>{await load(vault);setStatus('Đã cập nhật danh sách chờ.');})}>Cập nhật</button>
          </div>
          {!pending.length&&<p>Chưa có phiếu chờ. Lưu nháp trước khi gửi.</p>}
          {pending.map(d=><article key={d.id} data-draft={d.id} data-state={d.state}>
            <div className="heading"><strong>Xe {d.code}</strong><span className="badge">
              {d.state==='draft'?'Chưa gửi':d.state==='review'?'Cần đối soát':'Chưa rõ kết quả'}
            </span></div>
            <p>{d.description}</p>
            <small>{new Date(d.created).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} · {d.photos?d.photos.length+' ảnh':'1 ảnh mẫu'}</small>
            {d.message&&<p>{d.message}{d.state==='review'&&' Liên hệ quản lý để đối soát.'}</p>}
            <div className="actions">
              {d.state==='review'&&<ResolveDraft busy={busy} confirm={(reason,ref)=>resolve(d,reason,ref)}/>}
              {d.state!=='review'&&<button className="primary" data-send disabled={busy} onClick={()=>send(d)}>
                {d.state==='draft'?'Gửi phiếu':'Gửi lại'}</button>}
              {d.state==='draft'&&(cancel===d.id?<><button data-keep onClick={()=>setCancel('')}>Giữ nháp</button>
                <button data-discard onClick={()=>run(async()=>{
                  await write(d,null);setStatus('Đã hủy bản nháp chưa gửi.');
                })}>Xác nhận hủy</button></>:<button data-cancel disabled={busy} onClick={()=>setCancel(d.id)}>Hủy nháp</button>)}
            </div>
          </article>)}
          {resolved.length>0&&<div className="resolved">
            <h2>Đã đối soát ({resolved.length})</h2>
            <small>Bản lưu riêng trên trình duyệt này</small>
            {resolved.map(d=><article key={d.id} data-resolved={d.id}>
              <strong>Xe {d.code}</strong>
              <p>{d.description}</p>
              <p>{d.message}</p>
              <p><b>Lý do đối soát</b> · {d.resolution!.reason}</p>
              {d.resolution!.reference&&<p>Mã phiếu tự ghi, chưa xác minh · {d.resolution!.reference}</p>}
              <small>Đã đối soát lúc {new Date(d.resolution!.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</small>
            </article>)}
          </div>}
        </section>
      </div>
      {real&&shows('mine')&&<MyRepairs fresh={sent} load={photoBlob}
        read={cursor=>call('/v2/my-repairs'+(cursor?'?cursor='+encodeURIComponent(cursor):''))}/>}
    </main>
  </>;
}
