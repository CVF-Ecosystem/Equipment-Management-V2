import React, { useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import jsQR from 'jsqr';
import {loginWait} from '../loginWait';
import {said, useEmbedded, useVehicleLabel, type Embedded} from '../embedded';
import {vehicles, type Vehicle} from '../offline/open';

type Session = { site: string; member: string; role: string };
type Equipment = { id: string; code: string; lifecycle: string };
const allowed = ['OPERATOR', 'MANAGER', 'TECH', 'ACCOUNT_ADMIN'];
const roleLabels: Record<string,string> = { OPERATOR:'Vận hành', MANAGER:'Quản lý', TECH:'Kỹ thuật', ACCOUNT_ADMIN:'Quản trị tài khoản' };

export function QrPage({app}:{app?:Embedded}) {
  const own = useRef(''), token = app?.token ?? own;
  const label = useVehicleLabel(app?.user.role === 'MANAGER' ? app.token : undefined);
  // Inside the one application a manager picks the vehicle by its number instead of typing its identifier.
  const [assets, setAssets] = useState<Vehicle[]>([]);
  const generation = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [session, setSession] = useState<Session|null>(app?.user ?? null);
  const [site, setSite] = useState('A');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [equipment, setEquipment] = useState(app ? '' : 'X');
  const [result, setResult] = useState<Equipment|null>(null);
  const [qrCode, setQrCode] = useState('');
  const [status, setStatus] = useState(app ? 'Chọn ảnh QR để tra cứu, hoặc chọn xe để tạo ảnh.' : 'Đăng nhập để tra cứu thiết bị.');
  const [busy, setBusy] = useState(false);

  function reset() {
    generation.current++; token.current = ''; setSession(null); setPassword('');
    setQrCode(''); setResult(null); setEquipment('X');
    if (canvas.current) canvas.current.getContext('2d')?.clearRect(0,0,canvas.current.width,canvas.current.height);
  }
  async function request<T>(path:string, body?:unknown):Promise<T> {
    const epoch = generation.current;
    const headers:Record<string,string> = { 'Content-Type':'application/json' };
    if (token.current) headers.Authorization = `Bearer ${token.current}`;
    const response = await fetch(path, body === undefined ? {headers} : {method:'POST',headers,body:JSON.stringify(body)});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) {
      if (response.status===401) app?.end();
      if (response.status===401 && token.current && epoch===generation.current) reset();
      if (response.status===429) throw new Error(loginWait(response,data.code));
      throw new Error(response.status===404 ? 'Không tìm thấy thiết bị trong phạm vi được phép.' : data.message || 'Không thể hoàn tất yêu cầu.');
    }
    return data as T;
  }
  async function run(operation:()=>Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await operation(); }
    catch (error) { setStatus(said(error)); }
    finally { setBusy(false); }
  }
  function login(event:React.FormEvent) {
    event.preventDefault();
    run(async()=>{
      const credentials={site,username,password}; reset();
      const login=await request<{token:string}>('/v2/login',credentials); token.current=login.token;
      const who=await request<Session>('/v2/session');
      if (!allowed.includes(who.role)) { try { await request('/v2/logout',{}); } finally { reset(); } throw new Error('Vai trò không được hỗ trợ.'); }
      setSession(who); setStatus('Đã đăng nhập. Chọn thao tác bên dưới.');
    });
  }
  function logout(all=false) {
    run(async()=>{try { await request(all?'/v2/logout-all':'/v2/logout',{}); }
      finally { reset(); setStatus('Đã đăng xuất.'); }});
  }
  function generate() {
    run(async()=>{
      setResult(null); setQrCode('');
      const data=await request<{code:string}>('/v2/qr',{equipment});
      if (!/^V2:[0-9a-f]{32}$/.test(data.code)) throw new Error('Mã thiết bị không hợp lệ.');
      const qr=qrcode(0,'M'); qr.addData(data.code); qr.make();
      const surface=canvas.current; if(!surface) throw new Error('Không thể tạo ảnh.');
      const ctx=surface.getContext('2d'); if(!ctx) throw new Error('Không thể tạo ảnh.');
      const scale=6, margin=4, count=qr.getModuleCount(); surface.width=surface.height=(count+2*margin)*scale;
      ctx.fillStyle='#fff'; ctx.fillRect(0,0,surface.width,surface.height); ctx.fillStyle='#000';
      for(let y=0;y<count;y++) for(let x=0;x<count;x++) if(qr.isDark(y,x)) ctx.fillRect((x+margin)*scale,(y+margin)*scale,scale,scale);
      setQrCode(data.code); setStatus('Đã tạo ảnh QR mẫu.');
    });
  }
  function readFile(event:React.ChangeEvent<HTMLInputElement>) {
    const file=event.currentTarget.files?.[0]; event.currentTarget.value='';
    run(async()=>{
      setResult(null);
      if(!file || file.size>512*1024 || file.size<24) throw new Error('Ảnh PNG phải có dung lượng tối đa 512 KiB.');
      const head=new Uint8Array(await file.arrayBuffer());
      const magic=[137,80,78,71,13,10,26,10];
      if(!magic.every((v,i)=>head[i]===v) || String.fromCharCode(...head.slice(12,16))!=='IHDR') throw new Error('Chỉ hỗ trợ ảnh PNG hợp lệ.');
      const view=new DataView(head.buffer); const width=view.getUint32(16), height=view.getUint32(20);
      if(width<64 || height<64 || width>1024 || height>1024) throw new Error('Kích thước ảnh phải từ 64 đến 1024 px mỗi chiều.');
      if (view.getUint32(8)!==13) throw new Error('Ảnh PNG không hợp lệ.');
      let end=false;
      for(let pos=8;pos+12<=file.size;) {
        const size=view.getUint32(pos);
        const type=String.fromCharCode(...head.subarray(pos+4,pos+8));
        pos+=12+size;
        if (['acTL','fcTL','fdAT'].includes(type)) throw new Error('Chỉ hỗ trợ ảnh PNG tĩnh.');
        if (type==='IEND') { end=size===0 && pos===file.size; break; }
      }
      if(!end) throw new Error('Ảnh PNG không hợp lệ.');
      const bitmap=await createImageBitmap(file);
      try {
        if(bitmap.width!==width || bitmap.height!==height) throw new Error('Ảnh PNG không hợp lệ.');
        const surface=document.createElement('canvas'); surface.width=width; surface.height=height;
        const ctx=surface.getContext('2d',{willReadFrequently:true}); if(!ctx) throw new Error('Không thể đọc ảnh.');
        ctx.drawImage(bitmap,0,0); const pixels=ctx.getImageData(0,0,width,height);
        const decoded=jsQR(pixels.data,width,height);
        if(!decoded || !/^V2:[0-9a-f]{32}$/.test(decoded.data)) throw new Error('Không nhận diện được mã thiết bị hợp lệ.');
        const found=await request<Equipment>('/v2/lookup',{code:decoded.data});
        setResult(found); setStatus('Đã tìm thấy thiết bị.');
      } finally { bitmap.close(); }
    });
  }
  async function choices() {
    if (app!.user.role !== 'MANAGER') return;
    const list = await vehicles(request);
    setAssets(list); setEquipment(list[0]?.id ?? '');
  }
  useEmbedded(app,()=>run(choices));
  const content=<div className="content"><div className="heading"><div><div className="eyebrow"><span/> DANH MỤC THIẾT BỊ</div><h1>Mã QR thiết bị</h1><p>Tạo mã QR cho xe, hoặc chọn ảnh mã QR để tìm đúng xe. Chỉ xem được xe thuộc phạm vi của bạn.</p></div>{session&&!app&&<div className="session-actions"><button id="logout" className="button secondary" disabled={busy} onClick={()=>logout()}>Đăng xuất</button><button id="logout-all" className="button secondary" disabled={busy} onClick={()=>logout(true)}>Đăng xuất mọi phiên</button></div>}</div>
    <div id="status" role="status" className="notice">● &nbsp;{status}</div>
    {!session ? <section className="card login-card"><div className="section-kicker">TÀI KHOẢN CÁ NHÂN</div><h2>Đăng nhập</h2><form onSubmit={login}><label htmlFor="site">Đơn vị</label><input id="site" value={site} onChange={e=>setSite(e.target.value)} required/><label htmlFor="username">Tên đăng nhập</label><input id="username" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required/><label htmlFor="password">Mật khẩu</label><input id="password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/><button id="login" className="button primary full" disabled={busy}>Đăng nhập →</button></form></section> : session.role==='ACCOUNT_ADMIN' ? <section className="card"><h2>Không có quyền tra cứu thiết bị</h2><p>Vai trò quản trị tài khoản không bao gồm quyền nghiệp vụ.</p></section> : <div className="workspace"><section className="card"><div className="section-kicker">01 / TRA CỨU</div><h2>Đọc ảnh QR</h2><p>Chọn ảnh PNG từ 64 đến 1024 px, tối đa 512 KB. Ảnh chỉ được đọc trên trình duyệt.</p>{app?<label className="button secondary pick">Chọn ảnh QR (PNG)<input id="qr-file" type="file" accept="image/png" disabled={busy} onChange={readFile}/></label>:<><label htmlFor="qr-file">Ảnh QR PNG</label><input id="qr-file" type="file" accept="image/png" disabled={busy} onChange={readFile}/></>}{result&&<div id="lookup-result" className="detail-box"><small>THIẾT BỊ ĐƯỢC TÌM THẤY</small><strong>{result.code}</strong><span>{!app&&'Mã nội bộ '+result.id+' · '}{result.lifecycle==='ACTIVE'?'Đang hoạt động':result.lifecycle==='RETIRED'?'Đã thanh lý':result.lifecycle}</span></div>}</section>
    {session.role==='MANAGER'&&<section className="card"><div className="section-kicker">02 / TẠO MÃ</div><h2>Tạo ảnh QR thiết bị</h2><p>Tạo ảnh cho thiết bị đang hoạt động trong đơn vị hiện tại.</p><label htmlFor="equipment">{app?'Xe':'Mã thiết bị nội bộ'}</label>{app?<select id="equipment" value={equipment} disabled={busy} onChange={e=>{
      setEquipment(e.target.value);
      setQrCode('');
    }}>{assets.map(x=><option key={x.id} value={x.id}>{label(x)}</option>)}</select>:<input id="equipment" value={equipment} disabled={busy} onChange={e=>{
      setEquipment(e.target.value);
      setQrCode('');
      setStatus('Chọn Tạo ảnh QR để tạo mã cho thiết bị này.');
    }}/>}<button id="generate" className="button primary" disabled={busy||!equipment} onClick={generate}>Tạo ảnh QR</button><div className="qr-image"><canvas id="qr-canvas" ref={canvas} hidden={!qrCode}/>{qrCode&&<a id="download" className="button secondary" href={canvas.current?.toDataURL('image/png')} download="ma-thiet-bi.png">Tải ảnh PNG</a>}</div></section>}</div>}
    {!app&&<footer>THIẾT BỊ <span>·</span> Không gian thử nghiệm cục bộ</footer>}</div>;
  if(app)return content;
  return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">✳</span><div><strong>THIẾT BỊ</strong><small>QUẢN LÝ BẢO TRÌ</small></div></div><div className="side-label">KHÔNG GIAN LÀM VIỆC</div><div className="nav-active">▦ &nbsp; Tra cứu thiết bị</div><div className="side-bottom">● &nbsp; Môi trường thử cục bộ<br/><small>Chỉ sử dụng dữ liệu mẫu</small></div></aside>
    <main><header className="topbar"><div className="breadcrumb">Không gian làm việc <span>/</span> <strong>Tra cứu thiết bị</strong></div>{session&&<div className="identity"><span className="identity-icon">●</span><div><strong>{session.member}</strong><small>Đơn vị {session.site} · {roleLabels[session.role]}</small></div></div>}</header>
    {content}</main></div>;
}
