// Drive the real pages for reassignment, account recovery and moved maintenance schedules.
(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:390px;height:850px;border:0';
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
  const status=label=>wait(label,()=>find('#status')?.textContent.includes(label));
  const click=async sel=>{
    await wait('enabled '+sel,()=>find(sel)&&!get(sel).disabled);
    get(sel).click();
  };
  const set=(sel,value)=>{
    const el=get(sel), win=frame.contentWindow;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
    el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
    assert(el.value===value,'Cannot set '+sel);
  };
  const open=async page=>{
    frame.src=page;
    await wait('open '+page,()=>frame.contentDocument?.URL.endsWith(page)&&find('#login'));
  };
  const signIn=(user,password)=>{set('#site',user[0]);set('#username',user);set('#password',password);return click('#login');};
  const login=async user=>{await signIn(user,accounts[user]);await status('Đã đăng nhập');};
  const logout=async()=>{await click('#logout');await wait('logout',()=>find('#login'));};
  const layout=()=>{
    const root=frame.contentDocument.documentElement;
    assert(root.scrollWidth<=root.clientWidth,'Overflow '+root.scrollWidth+' at '+root.clientWidth);
  };
  // New controls: at least 44 px tall and 14 px text.
  const readable=(...selectors)=>{
    for(const sel of selectors){
      const el=get(sel), view=frame.contentWindow;
      assert(el.getBoundingClientRect().height>=44,'Small target '+sel);
      assert(parseFloat(view.getComputedStyle(el).fontSize)>=14,'Small text '+sel);
    }
  };
  // A second manager session, outside the page.
  const api=async(path,token,body,key)=>{
    const headers={'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(key)headers['Idempotency-Key']=key;
    const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body)});
    assert(response.ok,'API '+path+' '+response.status);
    return response.json();
  };
  try{
    const [first,second]=accounts.reassignTickets.split(',');
    await open('/flow/index.html');
    await login('A-M');
    await click(`[data-ticket="${first}"]`);
    await wait('reassign form',()=>find('#reassignee'));
    const names=Array.from(get('#reassignee').options,o=>o.value);
    assert(names.includes('A-NV04')&&!names.includes('A-NV03'),'Wrong choices '+names);
    set('#reassignee','A-NV04');
    assert(get('#reassign').disabled,'Reason must be required');
    set('#reassign-reason','Người cũ nghỉ ca');
    readable('#reassignee','#reassign');layout();
    await click('#reassign');await status('Đã đổi người làm');
    await wait('new person',()=>get('.facts').textContent.includes('A-NV04'));
    await click('#history');await status('Đã tải lịch sử');
    const history=get('#repairs').textContent;
    for(const text of ['Đổi người làm','A-NV03','A-NV04','Người cũ nghỉ ca'])assert(history.includes(text),'History '+text);
    layout();

    // The ticket changes elsewhere while this page is open.
    await click(`[data-ticket="${second}"]`);
    await wait('second form',()=>find('#reassignee'));
    set('#reassignee','A-NV04');set('#reassign-reason','Đổi từ trang này');
    const other=(await api('/v2/login',null,{site:'A',username:'A-M',password:accounts['A-M']})).token;
    await api(`/v2/repairs/${second}/reassign`,other,{version:2,assignee:'A-NV04',reason:'Quản lý khác đổi'},'elsewhere');
    await click('#reassign');await status('Hãy tải lại');
    await click('#reload');await status('Đã tải lại');
    await wait('reloaded',()=>get('.facts').textContent.includes('A-NV04'));

    // The answer is lost after the server saved: the same request is sent again.
    set('#reassignee','A-NV03');set('#reassign-reason','Giao lại');
    const win=frame.contentWindow, original=win.fetch, seen=[];
    win.fetch=async(...args)=>{
      const response=await original.apply(win,args);
      if(new URL(response.url).pathname.endsWith('/reassign')){
        seen.push(response.status);
        if(seen.length===1){await response.arrayBuffer();throw new win.TypeError('Response lost');}
      }
      return response;
    };
    try{
      await click('#reassign');
      await wait('retry offered',()=>find('#retry-action')?.textContent.includes('Gửi lại đổi người làm'));
      await click('#retry-action');await status('Đã đổi người làm');
      assert(seen.join()==='200,200','Replay '+seen);
    }finally{win.fetch=original;}
    await logout();

    await open('/identity.html');
    await login('A-D');
    await wait('recovery actions',()=>find('#unlock-account')&&find('#set-password'));
    set('#account-id','A-NV02');
    await click('#lock-account');await status('Đã khóa tài khoản');
    await click('#unlock-account');await status('Đã mở khóa');
    set('#reset-password','ngan');assert(get('#set-password').disabled,'Short password offered');
    set('#reset-password',accounts.nextPassword);
    readable('#unlock-account','#set-password');layout();
    await click('#set-password');await status('Đã đặt lại mật khẩu');
    await logout();
    for(let i=0;i<5;i++){
      await signIn('A-NV02','sai-mat-khau');
      await wait('refusal '+i,()=>!get('#login').disabled&&get('#status').textContent.includes('SESSION'));
    }
    await signIn('A-NV02',accounts.nextPassword);
    await status('Hãy thử lại sau 1 phút');layout();

    await open('/cycle/index.html');
    await login('A-M');
    const moved=get('.departed [data-cycle]');
    assert(moved.textContent.includes('Xe đã chuyển đi')&&moved.textContent.includes('XN-02'),'Departed label');
    readable('.departed [data-cycle]');
    moved.click();
    await wait('departed detail',()=>find('#due')?.textContent.includes('Xe đã chuyển đi'));
    assert(!find('.list > [data-cycle]')&&get('#history').textContent.includes('Tạo lịch'),'Old history');
    layout();await logout();
    await login('B-M');
    const arrived=get('.list > [data-cycle]');
    assert(arrived.textContent.includes('Chờ xác nhận giờ'),'Hours to confirm: '+arrived.textContent);
    arrived.click();
    await wait('arrived detail',()=>find('#due')?.textContent.includes('Cần xác nhận giờ'));
    assert(get('#history').textContent.includes('Nhận theo xe chuyển đến')&&get('#history').textContent.includes('Từ đơn vị A'),'Arrival history');
    layout();await logout();
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;
    document.body.dataset.verdict='FAIL';
  }
})();
