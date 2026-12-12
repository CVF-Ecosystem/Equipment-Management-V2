// Exercise the real plan page and drop the first successful create response.
(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:1200px;height:850px;border:0';
  frame.src='/plan/index.html';
  document.body.append(frame);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,label)=>{if(!ok)throw new Error(label);};
  const find=sel=>frame.contentDocument?.querySelector(sel);
  const get=sel=>{const el=find(sel);assert(el,'Missing '+sel);return el;};
  const wait=async(label,test)=>{
    const until=Date.now()+14000;
    while(Date.now()<until){if(test())return;await sleep(50);}
    throw new Error(label+' / '+find('#status')?.textContent);
  };
  const status=text=>wait(text,()=>find('#status')?.textContent.includes(text));
  const click=async sel=>{await wait('enabled '+sel,()=>find(sel)&&!get(sel).disabled);get(sel).click();};
  const layout=()=>{const root=frame.contentDocument.documentElement;assert(root.scrollWidth<=root.clientWidth,'Horizontal overflow '+root.scrollWidth);};
  try{
    await wait('load',()=>find('#login'));
    const win=frame.contentWindow;
    const set=(sel,value)=>{
      const el=get(sel);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
      el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
      assert(el.value===value,'Cannot set '+sel);
    };
    const login=async name=>{set('#site','A');set('#username',name);set('#password',accounts[name]);await click('#login');await status('Đã đăng nhập');layout();};
    const logout=async()=>{await click('#logout');await wait('logout',()=>find('#login'));assert(!find('[data-ticket],#history,#description')&&!get('#password').value,'Session residue');};
    await login('A-M');
    assert(frame.contentDocument.querySelectorAll('[data-ticket]').length===0,'Unexpected seeded ticket');
    set('#equipment','001');set('#description','Kiểm tra định kỳ mẫu');set('#due','2030-08-10T09:00');set('#reason','Lập lịch kiểm tra mẫu');
    const original=win.fetch, seen=[];
    win.fetch=async(...args)=>{
      const response=await original.apply(win,args);
      if(new URL(response.url).pathname==='/v2/plan'&&args[1]?.method==='POST'&&response.ok){
        seen.push({status:response.status,key:new Headers(args[1].headers).get('Idempotency-Key'),body:args[1].body});
        if(seen.length===1){await response.arrayBuffer();throw new win.TypeError('Response lost');}
      }
      return response;
    };
    try{
      await click('#create');await wait('lost create response',()=>find('#retry')&&!get('#retry').disabled);
      assert(get('#description').value==='Kiểm tra định kỳ mẫu'&&get('#equipment').value==='001','Lost create input');
      assert(get('#create').disabled&&get('#reload').disabled,'Unresolved request must lock changes');
      await click('#retry');await status('Đã lập phiếu kế hoạch');
      assert(seen.length===2&&seen[0].status===201&&seen[1].status===200&&seen[0].key===seen[1].key&&seen[0].body===seen[1].body,'Create replay');
    }finally{win.fetch=original;}
    await wait('created ticket',()=>find('[data-ticket]')&&find('#technician'));
    assert(frame.contentDocument.querySelectorAll('[data-ticket]').length===1,'Duplicate created ticket');
    const ticket=get('[data-ticket]').dataset.ticket;
    set('#technician','A-NV03');await click('#assign');await status('Đã phân công');
    frame.style.width='390px';await sleep(100);layout();
    await wait('conversion controls',()=>find('#convert'));
    set('#change-reason','Điều chỉnh thành đột xuất');await click('#convert');await wait('first conversion',()=>find('#convert')&&get('#convert').textContent.includes('kế hoạch'));
    assert(get('#convert').textContent.includes('kế hoạch'),'Wrong first conversion');
    set('#change-reason','Trở lại kế hoạch');await click('#convert');await wait('second conversion',()=>find('#convert')&&get('#convert').textContent.includes('đột xuất'));
    assert(get('#convert').textContent.includes('đột xuất'),'Wrong second conversion');
    set('#change-reason','Cần thêm thời gian');set('#change-due','2030-08-11T09:00');
    await click('#extend');await status('Đã gia hạn');
    assert(get('#revision').textContent.trim()==='4','Wrong plan revision');
    const history=get('#history').textContent;
    assert(history.includes('Điều chỉnh thành đột xuất')&&history.includes('Trở lại kế hoạch')&&history.includes('Cần thêm thời gian'),'Missing history');
    assert(frame.contentDocument.querySelectorAll('[data-ticket]').length===1&&get('[data-ticket]').dataset.ticket===ticket,'Ticket identity changed');
    layout();await logout();
    let revoked=false;
    win.fetch=async(...args)=>{
      const response=await original.apply(win,args);
      if(new URL(response.url).pathname==='/v2/logout'&&response.ok){
        const check=await original.call(win,'/v2/session',{headers:args[1].headers});
        revoked=check.status===401;
      }
      return response;
    };
    try{
      set('#site','A');set('#username','A-NV03');set('#password',accounts['A-NV03']);await click('#login');
      await status('không có quyền');
      assert(revoked&&!find('[data-ticket],#history')&&!get('#password').value,'Rejected session still active or visible');
    }finally{win.fetch=original;}
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{frame.remove();}
})();
