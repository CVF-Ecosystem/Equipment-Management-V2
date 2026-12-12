// Exercise the actual cycle page, including a lost create response.
(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:1200px;height:850px;border:0';
  frame.src='/cycle/index.html';
  document.body.append(frame);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,label)=>{if(!ok)throw new Error(label);};
  const find=sel=>frame.contentDocument?.querySelector(sel);
  const get=sel=>{const el=find(sel);assert(el,'Missing '+sel);return el;};
  const wait=async(label,test)=>{const until=Date.now()+14000;while(Date.now()<until){if(test())return;await sleep(50);}throw new Error(label+' / '+find('#status')?.textContent);};
  const status=text=>wait(text,()=>find('#status')?.textContent.includes(text));
  const click=async sel=>{await wait('enabled '+sel,()=>find(sel)&&!get(sel).disabled);get(sel).click();};
  const layout=()=>{const root=frame.contentDocument.documentElement;assert(root.scrollWidth<=root.clientWidth,'Horizontal overflow '+root.scrollWidth);};
  const revision=n=>wait('revision '+n,()=>find('#revision')?.textContent.trim()===String(n));
  try{
    await wait('load',()=>find('#login'));
    const win=frame.contentWindow;
    const set=(sel,value)=>{const el=get(sel);Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));assert(el.value===value,'Cannot set '+sel);};
    set('#site','A');set('#username','A-M');set('#password',accounts['A-M']);await click('#login');await status('Đã đăng nhập');layout();
    if(accounts.completedTicket){
      await click('[data-cycle]');await revision(7);
      const last=get('#history .history:last-child').textContent;
      assert(last.includes(accounts.completedTicket)&&last.includes('Hoàn tất bảo dưỡng'),'Closed ticket missing from history');
      assert(get('#due').textContent.includes('Cần xác nhận'),'Missing post-completion meter warning');
      frame.style.width='390px';await sleep(100);layout();
      await click('#logout');await wait('logout',()=>find('#login'));
      document.body.dataset.verdict='PASS';return;
    }
    assert(frame.contentDocument.querySelectorAll('[data-cycle]').length===0,'Unexpected seeded schedule');
    set('#equipment','001');set('#system','Động cơ');set('#job','Kiểm tra mẫu');set('#months','1');set('#hours','100');set('#completed','2026-11-01');set('#completed-meter','100');set('#current-meter','200');set('#reason','Lập lịch mẫu');
    const original=win.fetch,seen=[];
    win.fetch=async(...args)=>{
      const response=await original.apply(win,args);
      if(new URL(response.url).pathname==='/v2/cycle'&&args[1]?.method==='POST'&&response.ok){
        seen.push({status:response.status,key:new Headers(args[1].headers).get('Idempotency-Key'),body:args[1].body});
        if(seen.length===1){await response.arrayBuffer();throw new win.TypeError('Response lost');}
      }
      return response;
    };
    try{
      await click('#create');await wait('lost create',()=>find('#retry')&&!get('#retry').disabled);
      assert(get('#system').value==='Động cơ'&&get('#create').disabled&&get('#reload').disabled,'Lost or unlocked draft');
      await click('#retry');await status('Đã tạo lịch');
      assert(seen.length===2&&seen[0].status===201&&seen[1].status===200&&seen[0].key===seen[1].key&&seen[0].body===seen[1].body,'Create replay');
    }finally{win.fetch=original;}
    await revision(1);
    assert(frame.contentDocument.querySelectorAll('[data-cycle]').length===1,'Duplicate schedule');
    const id=get('[data-cycle]').dataset.cycle;
    assert(get('#due').textContent.includes('Đã đến hạn theo ngày')&&get('#due').textContent.includes('Đã đến hạn theo giờ'),'Missing calendar and hour alerts');
    frame.style.width='390px';await sleep(100);layout();
    set('#op-reason','Thiếu chỉ số');set('#reading','');await click('#read');await revision(2);
    assert(get('#due').textContent.includes('Đã đến hạn theo ngày')&&get('#due').textContent.includes('Cần xác nhận'),'Missing calendar alert or confirmation');
    set('#op-reason','Thay đồng hồ');set('#reading','5');await click('#changed');await click('#read');await revision(3);
    assert(get('#due').textContent.includes('Đã đến hạn theo ngày')&&get('#due').textContent.includes('Cần xác nhận'),'Changed meter lost calendar alert');
    set('#op-reason','Xác nhận giờ đã chạy');set('#reading','5');set('#elapsed','100');await click('#confirm');await revision(4);
    assert(get('#due').textContent.includes('Đã đến hạn theo ngày')&&get('#due').textContent.includes('Đã đến hạn theo giờ'),'Confirmed due alerts');
    set('#op-reason','Điều chỉnh kỳ giờ');set('#adjust-months','1');set('#adjust-hours','120');await click('#adjust');await revision(5);
    assert(get('#due').textContent.includes('Đã đến hạn theo ngày'),'Calendar alert after adjustment');
    const options=Array.from(get('#repair').options).filter(x=>x.value);
    assert(options.length===1,'Expected one assignable repair');set('#repair',options[0].value);set('#op-reason','Gắn công việc đang mở');await click('#link');await revision(6);
    assert(get('#adjust').disabled&&get('#link').disabled,'Open repair did not lock schedule');
    const history=get('#history').textContent;
    assert(history.includes('Thiếu chỉ số')&&history.includes('Thay đồng hồ')&&history.includes('Xác nhận giờ đã chạy')&&history.includes('Điều chỉnh kỳ giờ')&&history.includes('Gắn công việc đang mở'),'Missing history');
    assert(frame.contentDocument.querySelectorAll('[data-cycle]').length===1&&get('[data-cycle]').dataset.cycle===id,'Schedule identity changed');layout();
    await click('#logout');await wait('logout',()=>find('#login'));assert(!find('[data-cycle],#history,#due')&&!get('#password').value,'Session residue');
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{frame.remove();}
})();
