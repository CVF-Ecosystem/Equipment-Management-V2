// Drive the actual page. Drop successful responses only after the server has committed.
(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:390px;height:850px;border:0';
  frame.src='/flow/index.html';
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
  const layout=()=>{
    const root=frame.contentDocument.documentElement;
    assert(root.scrollWidth<=root.clientWidth,'Overflow '+root.scrollWidth+' at '+root.clientWidth);
  };
  try{
    await wait('load',()=>find('#login'));
    const win=frame.contentWindow;
    const set=(sel,value)=>{
      const el=get(sel);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
      el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
      assert(el.value===value,'Cannot set '+sel);
    };
    const login=async user=>{
      set('#site','A');set('#username',user);set('#password',accounts[user]);
      await click('#login');await status('Đã đăng nhập');layout();
    };
    const logout=async()=>{
      await click('#logout');await wait('logout',()=>find('#login'));
      assert(!find('[data-ticket],#description,#repairs,#work,#summary')&&!get('#password').value,'Session residue');
    };
    const totals=(open,closed)=>{
      const numbers=Array.from(get('#summary').querySelectorAll('strong'),node=>Number(node.textContent));
      assert(numbers.join(',')===[open,closed,27].join(','),'Wrong site totals');
      const asset=Array.from(frame.contentDocument.querySelectorAll('.asset')).find(row=>row.querySelector('strong')?.textContent==='001');
      assert(asset?.textContent.includes(open?'Còn phiếu mở':'Cần kiểm tra trước khi vận hành'),'Wrong availability');
    };
    await login('A-NV01');
    if(accounts.pageTest){
      const codes=Array.from(get('#equipment').options,o=>o.value);
      assert(codes.includes('Z24')&&codes.length===26&&new Set(codes).size===26,'Incomplete equipment');
      await logout();await login('A-M');
      await click('[data-ticket]');await click('#history');await status('Đã tải lịch sử');
      const rows=Array.from(get('#repairs').querySelectorAll('p'),p=>p.textContent);
      assert(rows.length===26&&new Set(rows).size===26&&rows.some(t=>t.includes('Đã hoàn thành')),'Incomplete history');
      layout();await logout();document.body.dataset.verdict='PASS';return;
    }
    set('#equipment','001');set('#description','Đèn cảnh báo sáng liên tục');
    await click('#photo');
    const original=win.fetch;
    const attempts={ '/v1/photos':[], '/v1/repairs':[] };
    win.fetch=async(...args)=>{
      const response=await original.apply(win,args);
      const path=new URL(response.url).pathname;
      if(Object.hasOwn(attempts,path)&&response.ok){
        const seen=attempts[path];
        seen.push(response.status);
        if(seen.length===1){
          await response.arrayBuffer();
          throw new win.TypeError('Response lost');
        }
      }
      return response;
    };
    try{
      for(const path of Object.keys(attempts)){
        await click('#submit');
        await wait('drop '+path,()=>attempts[path].length===1&&!get('#submit').disabled&&
          /gửi lại/i.test(get('#submit').textContent+' '+get('#status').textContent));
        assert(get('#description').value==='Đèn cảnh báo sáng liên tục','Lost draft');
        layout();
      }
      await click('#submit');await status('Đã gửi báo hỏng');
      for(const seen of Object.values(attempts))assert(seen.join(',')==='201,200','Expected create then replay');
    }finally{win.fetch=original;}
    await logout();
    frame.style.width='1200px';await sleep(100);
    await login('A-M');
    await click('#reload');await status('Đã tải lại');
    totals(1,0);
    const ticket=get('[data-ticket]').dataset.ticket;
    assert(ticket&&frame.contentDocument.querySelectorAll('[data-ticket]').length===1,'Duplicate ticket');
    await click('[data-ticket]');await wait('technicians',()=>find('#technician'));set('#technician','A-NV03');
    await click('#assign');await status('Đã phân công');layout();
    await logout();
    frame.style.width='390px';await sleep(100);
    await login('A-NV03');
    assert(get('[data-ticket]').dataset.ticket===ticket,'Wrong task');
    await click('[data-ticket]');await wait('work',()=>find('#work'));set('#work','Kiểm tra và thay đèn báo');
    await click('#close');await status('Đã hoàn thành');layout();
    await logout();
    await login('A-M');
    totals(0,1);await click('[data-ticket]');
    await click('#history');await status('Đã tải lịch sử');
    assert(get('#repairs').textContent.includes(ticket)&&get('#repairs').textContent.includes('Đã hoàn thành'),'Missing closed history');
    assert(frame.contentDocument.body.textContent.includes('Kiểm tra và thay đèn báo'),'Missing completed work');
    layout();await logout();
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;
    document.body.dataset.verdict='FAIL';
  }
})();
