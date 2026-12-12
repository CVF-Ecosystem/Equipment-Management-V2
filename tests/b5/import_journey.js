// Synthetic browser journey; the runner supplies accounts in memory.
(async () => {
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(label,predicate)=>{const end=Date.now()+20000;while(Date.now()<end){const value=predicate();if(value)return value;await sleep(50);}throw new Error(`Timed out: ${label}`);};
 const assert=(condition,message)=>{if(!condition)throw new Error(message);};
 try {
  const frame=document.createElement('iframe');frame.title='Nhập danh mục';frame.src='/import/index.html';frame.style.cssText='width:1280px;height:900px;border:0';document.body.append(frame);
  await wait('login',()=>frame.contentDocument?.querySelector('#login'));
  const doc=frame.contentDocument,win=frame.contentWindow;
  const get=selector=>{const el=doc.querySelector(selector);if(!el)throw new Error(`Missing ${selector}`);return el;};
  const set=(selector,value)=>{const el=get(selector);Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new win.Event('input',{bubbles:true}));};
  const click=selector=>{const el=get(selector);assert(!el.disabled,`${selector} disabled`);el.click();};
  const status=text=>wait(text,()=>get('#status').textContent.includes(text));
  const login=async id=>{set('#site',id[0]);set('#username',id);set('#password',accounts[id]);click('#login');await status('Đã đăng nhập');};
  const logout=async()=>{click('#logout');await wait('logout',()=>doc.querySelector('#login'));};
  const counts=()=>[...doc.querySelectorAll('#counts strong')].map(el=>Number(el.textContent));
  await login('C-M');await wait('initial counts',()=>counts().length===5&&counts().every(Number.isFinite));
  assert(counts().every(n=>n===0),'Site C must start empty');
  click('#preview-invalid');await status('Dữ liệu chưa hợp lệ');assert(get('#errors').textContent.length>0,'Missing validation errors');assert(get('#confirm').disabled,'Invalid preview can be confirmed');assert(counts().every(n=>n===0),'Invalid preview changed counts');
  click('#preview');await status('Xem trước thành công');assert(doc.querySelectorAll('.table-card').length===5,'Missing preview tables');assert(doc.querySelectorAll('tbody tr').length===8,'Missing preview rows');assert(counts().every(n=>n===0),'Preview changed counts');
  // Drop only the response after the real server commits. Retry the same preview.
  const original=win.fetch;
  let lost=false;
  win.fetch=async (...args)=>{
   const response=await original.apply(win,args);
   if(args[0]==='/v2/import/confirm' && response.ok && !lost){
    await response.text();
    lost=true;
    throw new win.TypeError('Response lost');
   }
   return response;
  };
  try { click('#confirm');await status('Chưa nhận được kết quả'); }
  finally { win.fetch=original; }
  assert(lost && !get('#confirm').disabled,'Retry is not available');
  // Drop the status body after successful confirmation and receipt of headers.
  let interrupted=false;
  win.fetch=async (...args)=>{
   const response=await original.apply(win,args);
   if(args[0]==='/v2/import/status' && response.ok && !interrupted){
    await response.body.cancel();
    interrupted=true;
   }
   return response;
  };
  try {
   click('#confirm');
   await wait('retry after interrupted status',()=>interrupted && !get('#confirm').disabled);
   await status('Chưa nhận được kết quả');
   assert(counts().length===5 && counts().every(n=>n===0),'Interrupted status replaced counts');
  } finally { win.fetch=original; }
  click('#confirm');await status('Đã xác nhận nhập');assert(JSON.stringify(counts())===JSON.stringify([1,1,2,2,2]),'Wrong saved counts');
  assert(get('#confirm').disabled,'Unexpected repeat confirmation');
  await logout();await login('C-M');
  assert(JSON.stringify(counts())===JSON.stringify([1,1,2,2,2]),'Retry changed persisted counts');
  frame.style.width='375px';await sleep(100);assert(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth,'Small layout overflows');
  await logout();await login('A-M');await wait('site A counts',()=>counts().length===5&&counts().every(Number.isFinite));assert(counts().every(n=>n===0),'Other site sees imported counts');
  await logout();await login('C-D');assert(!doc.querySelector('#preview,#confirm,#counts'),'Account administrator can access import');await logout();
  document.body.dataset.verdict='PASS';
 } catch(error){document.body.dataset.reason=error instanceof Error?error.message:'Import journey failed';document.body.dataset.verdict='FAIL';}
})();
