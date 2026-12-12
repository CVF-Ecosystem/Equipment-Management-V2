// Exercise the actual batch page, including a lost confirmation response.
(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:1200px;height:850px;border:0';
  frame.src='/batch/index.html';
  document.body.append(frame);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,label)=>{if(!ok)throw new Error(label);};
  const find=sel=>frame.contentDocument?.querySelector(sel);
  const get=sel=>{const el=find(sel);assert(el,'Missing '+sel);return el;};
  const wait=async(label,test)=>{const until=Date.now()+14000;while(Date.now()<until){if(test())return;await sleep(50);}throw new Error(label+' / '+find('#status')?.textContent);};
  const status=text=>wait(text,()=>find('#status')?.textContent.includes(text));
  const click=async sel=>{await wait('enabled '+sel,()=>find(sel)&&!get(sel).disabled);get(sel).click();};
  const layout=()=>{const root=frame.contentDocument.documentElement;assert(root.scrollWidth<=root.clientWidth,'Horizontal overflow '+root.scrollWidth);};
  try{
    await wait('load',()=>find('#login'));
    const win=frame.contentWindow;
    const set=(sel,value)=>{const el=get(sel);Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));assert(el.value===value,'Cannot set '+sel);};
    set('#site','A');set('#username','A-M');set('#password',accounts['A-M']);await click('#login');await status('Đã đăng nhập');layout();

    set('#group','N01');set('#system','Động cơ');set('#job','Kiểm tra mẫu');
    set('#months','1');set('#hours','100');set('#template-reason','Lập mẫu');
    await click('#save-template');await wait('saved',()=>find('#batch-reason'));
    set('#batch-reason','Lập lịch tháng 12');
    await click('#add-row');await wait('row 2',()=>find('[data-code="2"]'));
    for (const i of [1,2]) {
      set('[data-code="'+i+'"]','001');
      set('[data-completed="'+i+'"]','2026-11-02');
      set('[data-completed-meter="'+i+'"]','20');
      set('[data-current-meter="'+i+'"]','80');
    }
    await click('#preview');await status('cần sửa');
    assert(get('[data-result="2"]').textContent.includes('trùng')&&get('#confirm').disabled,'Duplicate accepted');
    set('[data-code="2"]','XN-02');await click('#preview');await status('Có thể xác nhận');
    assert(get('[data-result="1"]').textContent.includes('120'),'Missing threshold');
    layout();frame.style.width='390px';await sleep(100);layout();
    set('#batch-reason','Chốt lô tháng 12');await sleep(60);
    assert(get('#confirm').disabled,'Edited preview accepted');
    await click('#preview');await wait('valid',()=>!get('#confirm').disabled);
    const original=win.fetch, calls=[];
    win.fetch=async(...args)=>{
      const res=await original.apply(win,args);
      if(args[1]?.body && JSON.parse(args[1].body).action==='CONFIRM'){
        calls.push({key:args[1].headers.get('Idempotency-Key'),body:args[1].body,status:res.status});
        if(calls.length===1){await res.arrayBuffer();throw new win.TypeError('Response lost');}
      }
      return res;
    };
    try {
      await click('#confirm');await wait('retry',()=>find('#retry'));
      assert(get('#add-row').disabled,'Pending batch mutable');
      await click('#retry');await status('Đã tạo lịch');
      assert(calls.length===2&&calls[0].status===201&&calls[1].status===200&&calls[0].key===calls[1].key&&calls[0].body===calls[1].body,'Bad replay');
    } finally {win.fetch=original;}
    set('#hours','125');set('#template-reason','Kỳ mới');
    await click('#save-template');await wait('updated',()=>get('#history').textContent.includes('Kỳ mới'));
    layout();await click('#logout');await wait('logout',()=>find('#login'));
    assert(!find('#history,#rows')&&!get('#password').value,'Session residue');
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{frame.remove();}
})();
