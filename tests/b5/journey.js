// Every journey runs on Chrome's virtual clock. It stops for a request, but not while a picture is encoded
// or decoded, and could then jump past a time limit or to the end of the run. One small request after another
// keeps it close to real time until there is a verdict.
(async () => {
 while (!document.body.dataset.verdict) {
  await fetch(location.href, { cache: "no-store" }).catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 5));
 }
})();
(async () => {
 if (accounts.catalogJourney === "input") {
  const { runInput } = await import("/input-probe.js");
  return runInput(accounts);
 }
 if (accounts.catalogJourney === "usable") {
  const { runUsable } = await import("/usable-probe.js");
  return runUsable(accounts);
 }
 if (accounts.catalogJourney === "conflict") {
  const { runConflict } = await import("/conflict-probe.js");
  return runConflict(accounts);
 }
 if (accounts.catalogJourney === "linked") {
  const { runLinked } = await import("/linked-probe.js");
  return runLinked(accounts);
 }
 if (accounts.catalogJourney === "device") {
  const { runDevice } = await import("/device-probe.js");
  return runDevice(accounts);
 }
 if (accounts.catalogJourney === "history") {
  const { runHistory } = await import("/history-probe.js");
  return runHistory(accounts);
 }
 if (accounts.catalogJourney === "closeTime") {
  const { runCloseTime } = await import("/close-time-probe.js");
  return runCloseTime(accounts);
 }
 if (accounts.catalogJourney === "legacy") {
  const { runLegacy } = await import("/legacy-probe.js");
  return runLegacy(accounts);
 }
 if (accounts.catalogJourney === "resolution") {
  const { runResolution } = await import("/resolution-probe.js");
  return runResolution(accounts);
 }
 if (accounts.catalogJourney === "reconnect") {
  const { runReconnect } = await import("/reconnect-probe.js");
  return runReconnect(accounts);
 }
 if (accounts.catalogJourney === "shell") {
  const { runShell } = await import("/shell-probe.js");
  return runShell(accounts);
 }
 if (accounts.catalogJourney === "queue") {
  const { runQueue } = await import("/queue-probe.js");
  return runQueue(accounts);
 }
 if (accounts.catalogJourney === "offline") {
  const { runOffline } = await import("/offline-probe.js");
  return runOffline(accounts);
 }
 if (accounts.catalogJourney === "batch") {
  const { runBatch } = await import("/batch-probe.js");
  return runBatch(accounts);
 }
 if (accounts.catalogJourney === "cycle") {
  const { runCycle } = await import("/cycle-probe.js");
  return runCycle(accounts);
 }
 if (accounts.catalogJourney === "plan") {
  const { runPlan } = await import("/plan-probe.js");
  return runPlan(accounts);
 }
 if (accounts.catalogJourney === "journal") {
  const { runJournal } = await import("/journal-probe.js");
  return runJournal(accounts);
 }
 if (accounts.catalogJourney === "flow") {
  const { runFlow } = await import("/flow-probe.js");
  return runFlow(accounts);
 }
 if (accounts.catalogJourney === "life") {
  const { runLife } = await import("/life-probe.js");
  return runLife(accounts);
 }
 if (accounts.catalogJourney === "import") {
  const { runImport } = await import("/import-probe.js");
  return runImport(accounts);
 }
 if (accounts.catalogJourney === "qr") {
  const { runQR } = await import("/qr-probe.js");
  return runQR(accounts);
 }
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async(label,fn)=>{const deadline=Date.now()+20000;while(Date.now()<deadline){const value=fn();if(value)return value;await sleep(50);}throw new Error(`Timed out: ${label}`);};
 const assert=(condition,message)=>{if(!condition)throw new Error(message);};
 try {
  const frame=document.createElement('iframe');frame.title='B5';frame.src='/identity.html';frame.style.cssText='width:1280px;height:900px;border:0';document.body.append(frame);
  await wait('login',()=>frame.contentDocument?.querySelector('#login'));const doc=frame.contentDocument;
  const get=s=>{const el=doc.querySelector(s);if(!el)throw new Error(`Missing ${s}`);return el;};
  const set=(s,value)=>{const el=get(s),win=frame.contentWindow;const proto=el.tagName==='SELECT'?win.HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?win.HTMLTextAreaElement.prototype:win.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));};
  const click=s=>{const el=get(s);assert(!el.disabled,`${s} disabled`);el.click();};
  const status=message=>wait(message,()=>get('#status').textContent.includes(message));
  const login=async(id,user=id)=>{set('#site',id[0]);set('#username',user);set('#password',accounts[id]);click('#login');await status('Đã đăng nhập');};
  const logout=async(all=false)=>{click(all?'#logout-all':'#logout');await wait('logged out',()=>doc.querySelector('#login'));};
  const row=id=>[...doc.querySelectorAll('[data-testid="ticket"]')].find(x=>x.dataset.ticketId===id);
  for (const width of [320,390]) { frame.style.width=`${width}px`; await wait(`resize ${width}`,()=>frame.contentWindow.innerWidth===width); await sleep(100); assert(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth,`Horizontal overflow at ${width}px`); }
  frame.style.width='1280px'; await wait('resize desktop',()=>frame.contentWindow.innerWidth===1280);
  // Exercise only the UI fallback for an unsupported future role. Login and logout still use the local API.
  const win=frame.contentWindow, originalFetch=win.fetch, paths=[];
  win.fetch=async(path,opts)=>{
    paths.push(path);
    const response=await originalFetch.call(win,path,opts);
    if(path!=='/v2/session'||!response.ok)return response;
    return win.Response.json({...await response.json(),role:'UNKNOWN'});
  };
  try{
    set('#username','A-O');set('#password',accounts['A-O']);click('#login');
    await status('Vai trò không được hỗ trợ');
    assert(paths.join(',')==='/v2/login,/v2/session,/v2/logout','Unexpected request for unknown role');
    assert(doc.querySelector('#login')&&!doc.querySelector('#employee,#summary'),'Unknown role opened workspace');
  }finally{win.fetch=originalFetch;}
  await login('A-D');assert(!frame.contentWindow.performance.getEntriesByType('resource').some(entry=>new URL(entry.name).pathname.startsWith('/v1/')),'Admin requested business API');set('#employee','E-A-N');set('#new-username','A-N');set('#new-password',accounts['A-N']);click('#create-account');await status('Đã cấp tài khoản');
  set('#account-id','A-N');set('#rename','A-N-RENAMED');click('#rename-account');await status('Đã đổi tên');click('#lock-account');await status('Đã khóa tài khoản');await logout();
  await login('A-M');set('#grant-member','A-O2');set('#grant-equipment','X');const dateLocal=ms=>{const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};set('#grant-start',dateLocal(Date.now()-60000));set('#grant-end',dateLocal(Date.now()+3600000));set('#grant-reason','Thay ca thử nghiệm');click('#grant');await status('Đã giao xe tạm');const grant=await wait('grant row',()=>[...doc.querySelectorAll('[data-grant-id]')].find(x=>x.textContent.includes('A-O2')&&x.querySelector('.revoke')));grant.querySelector('.revoke').click();await status('Đã thu hồi quyền tạm');await logout(true);
  await login('B-M');const baseline=get('#summary').textContent;await logout();
  await login('A-O');set('#note','Kiểm tra hành trình báo hỏng bằng dữ liệu mẫu');click('#photo');await status('Đã tải ảnh thử');click('#report');await status('Đã tạo phiếu');const ticket=await wait('created ticket',()=>doc.querySelector('[data-testid="ticket"].selected'));const id=ticket.dataset.ticketId;assert(id,'Missing ticket id');await logout();
  await login('A-M');const manager=await wait('manager ticket',()=>row(id));manager.click();set('#assignee','A-T');click('#assign');await status('Đã phân công');await logout();
  await login('A-T');const technician=await wait('technician ticket',()=>row(id));technician.click();set('#work','Đã kiểm tra và khắc phục trên dữ liệu mẫu');click('#close');await status('Đã hoàn thành');assert(get('#history').textContent.includes('Đã hoàn thành'),'Closed state missing');await logout();
  await login('B-M');assert(!row(id),'Ticket leaked to unit B');assert(get('#summary').textContent===baseline,'Unit B summary changed');await logout(true);
  document.body.dataset.ticket=id;document.body.dataset.verdict='PASS';
 }catch(error){document.body.dataset.reason=error instanceof Error?error.message:'Journey failed';document.body.dataset.verdict='FAIL';}
})();
