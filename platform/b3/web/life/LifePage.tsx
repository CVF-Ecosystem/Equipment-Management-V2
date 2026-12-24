import React, { useRef, useState } from 'react';
import {loginWait} from '../loginWait';
import {said, useEmbedded, useReveal, type Embedded} from '../embedded';

type User = {member:string;site:string;role:string};
type Asset = {id:string;code:string;name:string;version:number;lifecycle:string;member:string|null};
type RequestRow = {id:string;source:string;target:string|null;equipment:string;code:string};
type Change = {actor:string;action:string;at:string;reason:string;equipment:string};
type Overview = {assets:Asset[];requests:RequestRow[];events:Change[]};
const blank:Overview={assets:[],requests:[],events:[]};
const labels:Record<string,string>={
  ACTIVE:'Đang hoạt động',RETIRED:'Đã thanh lý',TRANSFERRED:'Đã chuyển',
  ASSIGN:'Đổi người phụ trách',PROPOSE_TRANSFER:'Đề nghị chuyển',ACCEPT_TRANSFER:'Nhận xe',
  REJECT_TRANSFER:'Từ chối nhận',CANCEL_TRANSFER:'Hủy điều chuyển',PROPOSE_RETIRE:'Đề nghị thanh lý',
  ACCEPT_RETIRE:'Thanh lý',CANCEL_RETIRE:'Hủy thanh lý',
};
// Inside the one application a ticket is shown in everyday words, without the server's identifier.
const repairStates:Record<string,string>={REPORTED:'Chờ phân công',ASSIGNED:'Đang xử lý',CLOSED:'Đã hoàn thành'};
const messages:Record<string,string>={
  OPEN_REPAIR:'Cần đóng hết phiếu sửa chữa trước khi hoàn tất.',
  CODE_CONFLICT:'Mã xe đã có tại nơi nhận. Chọn mã khác.',
  ORIGINAL_CODE_REQUIRED:'Xe quay lại cần dùng đúng mã đã giữ tại đây.',
  GROUP_REQUIRED:'Nơi nhận chưa có nhóm thiết bị tương ứng.',
  STALE:'Dữ liệu đã thay đổi. Hãy tải lại danh sách.',
  NOT_FOUND:'Không tìm thấy dữ liệu trong phạm vi được phép.',
  SESSION:'Phiên không hợp lệ. Hãy đăng nhập lại.',
  PENDING:'Xe đã có đề nghị đang chờ.',
};

export function LifePage({app}:{app?:Embedded}){
  const own=useRef(''),token=app?.token??own;
  const [site,setSite]=useState('A'),[username,setUsername]=useState(''),[password,setPassword]=useState('');
  const [user,setUser]=useState<User|null>(app?.user??null),[data,setData]=useState(blank);
  const [busy,setBusy]=useState(false),[status,setStatus]=useState(app?'Đang tải…':'Đăng nhập bằng tài khoản quản lý.');
  const [selected,select]=useState(''),[reason,setReason]=useState(''),[member,setMember]=useState('');
  const [target,setTarget]=useState(''),[codes,setCodes]=useState<Record<string,string>>({});
  const [history,setHistory]=useState<{id:string;state:string}[]|null>(null);
  const active=data.assets.find(x=>x.id===selected)??data.assets[0];
  const waiting=data.requests.some(r=>r.source===user?.site&&r.equipment===active?.id);
  const ready=!busy&&!!reason.trim();
  function clear(){
    token.current='';setUser(null);setData(blank);select('');setMember('');setTarget('');
    setPassword('');setCodes({});setHistory(null);setReason('');
  }
  async function call<T>(url:string,body?:object):Promise<T>{
    const headers=new Headers({'Content-Type':'application/json'});
    if(token.current)headers.set('Authorization','Bearer '+token.current);
    const res=await fetch(url,{headers,method:body?'POST':'GET',body:JSON.stringify(body)});
    if(res.status===401){clear();app?.end();}
    const value=await res.json();
    if(res.status===429)throw new Error(loginWait(res,value.code));
    if(!res.ok)throw new Error(messages[value.code]||'Không thể thực hiện. Kiểm tra thông tin và tải lại danh sách.');
    return value;
  }
  async function run(work:()=>Promise<void>){
    if(busy)return;
    setBusy(true);
    try{await work();}
    catch(e){setStatus(said(e));}
    finally{setBusy(false);}
  }
  async function refresh(){
    const view=await call<Overview>('/v2/life');
    setData(view);setHistory(null);
  }
  function login(e:React.FormEvent){
    e.preventDefault();
    run(async()=>{
      clear();
      token.current=(await call<{token:string}>('/v2/login',{site,username,password})).token;
      const u=await call<User>('/v2/session');
      if(u.role!=='MANAGER'){
        try{await call('/v2/logout',{});}finally{clear();}
        throw new Error('Chỉ quản lý được bàn giao thiết bị.');
      }
      await refresh();setUser(u);setStatus('Đã đăng nhập.');
    });
  }
  function write(action:string,body:object,message:string){
    run(async()=>{
      await call('/v2/life/'+action,{...body,reason:reason.trim()});
      setReason('');setCodes({});setMember('');setTarget('');
      await refresh();setStatus(message);
    });
  }
  function propose(kind:'TRANSFER'|'RETIRE'){
    write('propose',{equipment:active.id,version:active.version,kind,target:kind==='TRANSFER'?target:null},'Đã lập đề nghị.');
  }
  function decide(row:RequestRow,action:string){
    const body={id:row.id,action,...(row.target&&action==='ACCEPT'?{code:codes[row.id]}:{})};
    write('decide',body,action==='ACCEPT'?(row.target?'Đã nhận xe.':'Đã thanh lý xe.'):
      action==='REJECT'?'Đã từ chối.':'Đã hủy đề nghị.');
  }
  const field=(id:string,title:string,value:string,set:(v:string)=>void,placeholder='')=>
    <label>{title}<input id={id} disabled={busy} value={value} maxLength={id==='reason'?500:id.startsWith('code-')?1200:80}
      placeholder={placeholder} onChange={e=>set(e.target.value)}/></label>;
  useReveal(app,selected,'.grid section:nth-child(2)');
  useEmbedded(app,()=>run(async()=>{await refresh();setStatus('Chọn thiết bị để xem và bàn giao.');}));
  return <>
    {!app&&<header><b><i>✳</i> THIẾT BỊ</b><a href="/qr/index.html" target="_blank" rel="noreferrer">Tra ảnh QR ↗</a>
    {user&&<><span>{user.member}</span><button disabled={busy} id="logout" onClick={()=>run(async()=>{
      try{await call('/v2/logout',{});}finally{clear();setStatus('Đã đăng xuất.');}
    })}>Đăng xuất</button></>}</header>}
    <main>
      <small>QUẢN LÝ TÀI SẢN · {user?'ĐỊA ĐIỂM '+user.site:'DỮ LIỆU MẪU'}</small>
      <h1>Bàn giao thiết bị</h1>
      <p id="status" role="status">{status}</p>
      {!user?<form onSubmit={login}>
        <h2>Đăng nhập</h2>
        {field('site','Địa điểm',site,setSite)}
        {field('username','Tên đăng nhập',username,setUsername)}
        <label>Mật khẩu<input type="password" autoComplete="current-password" id="password" value={password}
          onChange={e=>setPassword(e.target.value)}/></label>
        <button className="primary" id="login" disabled={busy}>Đăng nhập →</button>
      </form>:<>
        <section className="bar">
          {field('reason','Lý do cho thao tác tiếp theo',reason,setReason,'Nhập lý do trước khi xác nhận')}
          <button id="reload" disabled={busy} onClick={()=>run(async()=>{await refresh();setStatus('Đã tải lại.');})}>Tải lại</button>
        </section>
        <h2>Đề nghị đang chờ · {data.requests.length}</h2>
        {data.requests.map(r=><section key={r.id} className="request" data-request={r.code}>
          <strong>{r.code} · {r.target?r.source+' → '+r.target:'Thanh lý tại '+r.source}</strong>
          {r.target===user.site&&field('code-'+r.id,'Mã xe tại nơi nhận',codes[r.id]||'',v=>setCodes({...codes,[r.id]:v}))}
          {(!r.target||r.target===user.site)&&<button className={r.target?'primary accept':'danger accept'}
            disabled={!ready||!!r.target&&!codes[r.id]?.trim()} onClick={()=>decide(r,'ACCEPT')}>
            {r.target?'Xác nhận nhận xe':'Xác nhận thanh lý'}</button>}
          {r.source===user.site?<button className="cancel" disabled={!ready} onClick={()=>decide(r,'CANCEL')}>Hủy đề nghị</button>:
            <button className="reject" disabled={!ready} onClick={()=>decide(r,'REJECT')}>Từ chối</button>}
        </section>)}
        <div className="grid"><section><h2>Danh mục tại nơi này</h2>
          {data.assets.map(x=><button className={'asset '+(x.id===active?.id?'selected':'')} key={x.id}
            data-code={x.code} disabled={busy} onClick={()=>{select(x.id);setHistory(null);setMember('');setTarget('');setReason('');}}>
            <strong>{x.code} · {x.name}</strong><span>{labels[x.lifecycle]}</span></button>)}
        </section>
        {active&&<section><h2>{active.code} · {active.name}</h2>
          <p id="member-label">Phụ trách: {active.member||'Chưa giao'}</p>
          <button id="history" disabled={busy} onClick={()=>run(async()=>{
            const result=await call<{items:{id:string;state:string}[]}>('/v1/equipment/'+encodeURIComponent(active.id)+'/repairs');
            setHistory(result.items);setStatus('Đã tải lịch sử.');
          })}>Lịch sử sửa chữa</button>
          {history&&<div id="repairs">{history.length?history.map((x,i)=><p key={x.id}>{app?'Phiếu '+(history.length-i)+' · '+(repairStates[x.state]||x.state):x.id+' · '+x.state}</p>):'Chưa có phiếu tại đây.'}</div>}
          {active.lifecycle==='ACTIVE'&&!waiting&&<>
            <hr/>{field('member','Tài khoản vận hành',member,setMember,user.site+(app?'-NV12':'-NV02'))}
            <button id="assign" className="primary" disabled={!ready||!member.trim()} onClick={()=>write('assign',
              {member:member.trim(),equipment:active.id,version:active.version},'Đã đổi người phụ trách.')}>Đổi người phụ trách</button>
            <hr/>{field('target','Địa điểm nhận xe',target,setTarget,app?'A hoặc B':'A, B hoặc C')}
            <button id="transfer" disabled={!ready||!target||target===user.site} onClick={()=>propose('TRANSFER')}>Đề nghị chuyển</button>
            <button id="retire" className="danger" disabled={!ready} onClick={()=>propose('RETIRE')}>Đề nghị thanh lý</button>
          </>}
        </section>}</div>
        <section><h2>Hoạt động gần đây tại nơi này</h2>
          {data.events.length===0&&'Chưa có thay đổi.'}
          {data.events.map((e,i)=><p key={i}>{new Date(Number(e.at)).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}
            {' · '}{e.actor} · {labels[e.action]} · {data.assets.find(x=>x.id===e.equipment)?.code} · {e.reason}</p>)}
        </section>
      </>}
    </main>
  </>;
}
