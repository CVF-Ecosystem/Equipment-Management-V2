import React, { useRef, useState } from 'react';
import {loginWait} from '../loginWait';
import {said, useEmbedded, type Embedded} from '../embedded';
import {COLUMNS as columns, readWorkbook, SHEETS as names, WorkbookError} from './xlsx';
import {sampleWorkbook} from './sample';

type Session = {site:string; member:string; role:string};
type Tables = string[][][];
type Summary = {counts:number[]; version:number};
const roles:Record<string,string>={MANAGER:'Quản lý',ACCOUNT_ADMIN:'Quản trị tài khoản',OPERATOR:'Vận hành',TECH:'Kỹ thuật'};
export function ImportPage({app}:{app?:Embedded}){
 const own=useRef(''), token=app?.token??own; const generation=useRef(0);
 const [session,setSession]=useState<Session|null>(app?.user??null), [site,setSite]=useState('C'), [username,setUsername]=useState(''), [password,setPassword]=useState('');
 const [status,setStatus]=useState(app?'Đang tải…':'Đăng nhập để bắt đầu.'), [busy,setBusy]=useState(false), [summary,setSummary]=useState<Summary|null>(null);
 const [tables,setTables]=useState<Tables|null>(null), [previewId,setPreviewId]=useState(''), [errors,setErrors]=useState<string[]>([]);
 function reset(){generation.current++;token.current='';setSession(null);setPassword('');setSummary(null);setTables(null);setPreviewId('');setErrors([]);}
 async function request<T>(path:string,body?:unknown):Promise<T>{
  const epoch=generation.current; const headers:Record<string,string>={'Content-Type':'application/json'}; if(token.current) headers.Authorization=`Bearer ${token.current}`;
  const response=await fetch(path,body===undefined?{headers}:{method:'POST',headers,body:JSON.stringify(body)});
  const data=await response.json().catch(()=>{
   if(response.ok)throw new TypeError('Không đọc được đầy đủ phản hồi.');
   return {};
  });
  if(!response.ok){if(response.status===401)app?.end(); if(response.status===401&&token.current&&epoch===generation.current)reset(); const messages=Array.isArray(data.errors)?data.errors.map(String):[]; setErrors(messages); throw new Error(response.status===429?loginWait(response,data.code):messages.length?'Dữ liệu chưa hợp lệ. Xem chi tiết bên dưới.':response.status===403?'Tài khoản không có quyền thực hiện thao tác này.':response.status===409?'Dữ liệu đã thay đổi hoặc bản xem trước không còn hiệu lực.':data.message||'Không thể hoàn tất yêu cầu.');} return data as T;
 }
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setErrors([]);try{await fn();}catch(e){setStatus(said(e));}finally{setBusy(false);}}
 function login(e:React.FormEvent){
  e.preventDefault();
  run(async()=>{
   const credentials={site,username,password};
   reset();
   const result=await request<{token:string}>('/v2/login',credentials);
   token.current=result.token;
   const who=await request<Session>('/v2/session');
   if (!Object.hasOwn(roles,who.role)) {
    try { await request('/v2/logout',{}); } finally { reset(); }
    throw new Error('Vai trò không được hỗ trợ.');
   }
   setSession(who);
   if(who.role==='MANAGER') setSummary(await request<Summary>('/v2/import/status'));
   setStatus('Đã đăng nhập.');
  });
 }
 function logout(){run(async()=>{try{await request('/v2/logout',{});}finally{reset();setStatus('Đã đăng xuất.');}});}
 function preview(invalid:boolean){run(async()=>{setPreviewId('');setTables(null);const response=await fetch('/import/sample.json');if(!response.ok)throw new Error('Không tìm thấy dữ liệu mẫu.');const sample=await response.json() as {tables:Tables};const rows=sample.tables.map(table=>table.map(row=>[...row]));if(invalid){rows[0].push([...rows[0][0]]);rows[3][0][2]='NHOM-KHONG-TON-TAI';}setTables(rows);const result=await request<{previewId:string;counts:number[]}>('/v2/import/preview',{tables:rows});setPreviewId(result.previewId);setStatus('Xem trước thành công. Kiểm tra các dòng trước khi xác nhận.');});}
 // The file is read here; the server checks the rows again.
 function chooseFile(input:HTMLInputElement){
  const file=input.files?.[0];
  input.value='';
  if(!file)return;
  run(async()=>{
   setPreviewId('');setTables(null);setStatus('Đang đọc tệp '+file.name+'…');
   let rows:Tables;
   try{rows=await readWorkbook(file);}
   catch(error){
    setErrors(error instanceof WorkbookError?error.errors:['Không mở được tệp. Đóng tệp trong Excel, kiểm tra tệp còn trên máy rồi chọn lại.']);
    throw new Error('Chưa đọc được tệp '+file.name+'. Xem chi tiết bên dưới, sửa rồi chọn lại.');
   }
   setTables(rows);
   const result=await request<{previewId:string;counts:number[]}>('/v2/import/preview',{tables:rows});
   setPreviewId(result.previewId);
   setStatus('Đã đọc tệp '+file.name+'. Kiểm tra các dòng trước khi xác nhận.');
  });
 }
 function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(sampleWorkbook());
  link.download='mau-danh-muc.xlsx';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
 }
 function confirm(){
  run(async()=>{
   if(!tables||!previewId)return;
   try {
    await request<Summary>('/v2/import/confirm',{previewId,tables});
    setSummary(await request<Summary>('/v2/import/status'));
    setPreviewId('');
    setStatus('Đã xác nhận nhập danh mục.'+(app?' Nhân viên mới đăng nhập được sau khi quản trị tài khoản cấp tài khoản.':''));
   } catch (error) {
    if(error instanceof TypeError) throw new Error('Chưa nhận được kết quả. Chọn lại Xác nhận nhập danh mục để thử lại.');
    throw error;
   }
  });
 }
 useEmbedded(app,()=>run(async()=>{setSummary(await request<Summary>('/v2/import/status'));setStatus('Chọn tệp .xlsx để nhập, hoặc tải tệp mẫu về điền.');}));
 const content=<div className="content"><div className="heading"><div><div className="eyebrow"><span/> THIẾT LẬP BAN ĐẦU</div><h1>Nhập danh mục<br/><em>từ tệp Excel</em></h1><p>Kiểm tra năm bảng trước khi xác nhận. Dữ liệu chỉ được lưu tại địa điểm đang đăng nhập.</p></div>{session&&!app&&<button id="logout" className="button secondary" disabled={busy} onClick={logout}>Đăng xuất</button>}</div><div id="status" role="status" className="notice">● &nbsp;{status}</div>
 {!session?<section className="card login-card"><div className="section-kicker">TÀI KHOẢN CÁ NHÂN</div><h2>Đăng nhập</h2><form onSubmit={login}><label htmlFor="site">Địa điểm</label><input id="site" value={site} onChange={e=>setSite(e.target.value)} required/><label htmlFor="username">Tên đăng nhập</label><input id="username" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required/><label htmlFor="password">Mật khẩu</label><input id="password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/><button id="login" className="button primary full" disabled={busy}>Đăng nhập →</button></form></section>:session.role!=='MANAGER'?<section className="card"><h2>Không có quyền nhập danh mục</h2><p>Chỉ quản lý của đơn vị được nhập danh mục.</p></section>:<><section className="card intro"><div><div className="section-kicker">01 / TÌNH TRẠNG HIỆN TẠI</div><h2>Danh mục đơn vị {session.site}</h2><p>Số lượng đang lưu tại đơn vị. Xem trước không làm thay đổi dữ liệu.</p></div><span className="version">Phiên bản {summary?.version ?? '—'}</span></section><div id="counts" className="count-grid">{names.map((name,i)=><div className="count-card" key={name}><span>{name}</span><strong>{summary?.counts[i] ?? '—'}</strong><small>dòng đã lưu</small></div>)}</div><section className="card action-card file-card"><div><div className="section-kicker">02 / TỆP EXCEL CỦA ĐƠN VỊ</div><h2>Nhập từ tệp .xlsx</h2><p>Tải tệp mẫu, thay các dòng ví dụ bằng dữ liệu của đơn vị, giữ ô ở dạng Văn bản. Tối đa 200 dòng mỗi bảng, tệp tối đa 512 KB.</p></div><div className="actions"><button id="sample-file" className="button secondary" onClick={download}>Tải tệp mẫu</button><label className="button primary pick">Chọn tệp .xlsx<input id="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={e=>chooseFile(e.target)}/></label></div></section>{!app&&<section className="card action-card"><div><div className="section-kicker">THỬ NHANH</div><h2>Chuẩn bị danh mục mẫu</h2><p>Dữ liệu được tạo cho lần thử tại máy. Bản có lỗi giúp kiểm tra thông báo trùng mã và thiếu tham chiếu.</p></div><div className="actions"><button id="preview" className="button primary" disabled={busy} onClick={()=>preview(false)}>Xem trước mẫu →</button><button id="preview-invalid" className="button secondary" disabled={busy} onClick={()=>preview(true)}>Thử mẫu có lỗi</button></div></section>}{errors.length>0&&<section id="errors" className="error-box" role="alert"><strong>Cần kiểm tra lại dữ liệu</strong><ul>{errors.map((error,i)=><li key={i}>{error}</li>)}</ul></section>}{tables&&<section className="preview-area"><div className="preview-heading"><div><div className="section-kicker">03 / XEM TRƯỚC</div><h2>Kiểm tra từng bảng</h2><p>Mọi dòng trong mẫu được hiển thị bên dưới.</p></div><button id="confirm" className="button primary" disabled={busy||!previewId} onClick={confirm}>Xác nhận nhập danh mục</button></div>{tables.map((rows,i)=><div className="card table-card" key={names[i]}><div className="table-title"><h3>{names[i]}</h3><span>{rows.length} dòng</span></div><div className="table-scroll"><table><thead><tr><th>Dòng</th>{columns[i].map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((row,j)=><tr key={j}><td>{j+2}</td>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table></div></div>)}</section>}</>}
 {!app&&<footer>THIẾT BỊ <span>·</span> Không gian thử nghiệm cục bộ</footer>}</div>;
 if(app)return content;
 return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-mark">✳</span><div><strong>THIẾT BỊ</strong><small>QUẢN LÝ BẢO TRÌ</small></div></div><div className="side-label">KHÔNG GIAN LÀM VIỆC</div><div className="nav-active">▦ &nbsp; Nhập danh mục</div><div className="side-bottom">● &nbsp; Môi trường thử cục bộ<br/><small>Chỉ sử dụng dữ liệu mẫu</small></div></aside><main><header className="topbar"><div className="breadcrumb">Không gian làm việc <span>/</span> <strong>Nhập danh mục</strong></div>{session&&<div className="identity"><span className="identity-icon">●</span><div><strong>{session.member}</strong><small>Đơn vị {session.site} · {roles[session.role]||session.role}</small></div></div>}</header>{content}</main></div>;
}
