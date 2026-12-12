(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:'+accounts.viewport+'px;height:850px;border:0';
  frame.src='/'+accounts.page+'/index.html';
  document.body.append(frame);
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,label)=>{if(!ok)throw new Error(label);};
  const find=sel=>frame.contentDocument?.querySelector(sel);
  const get=sel=>{const el=find(sel);assert(el,'Missing '+sel);return el;};
  const wait=async(label,test)=>{
    const until=Date.now()+14000;
    document.body.dataset.step=label;while(Date.now()<until){if(test())return;await sleep(50);}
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
  let done=false;
  async function pace(){
    while(!done){
      await fetch('/flow/index.html',{method:'HEAD',cache:'no-store'});
      await sleep(50);
    }
  }
  void pace();
  try{
    await wait('load',()=>find('#login'));
    const win=frame.contentWindow;
    const set=(sel,value)=>{
      const el=get(sel);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
      el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
      assert(el.value===value,'Cannot set '+sel);
    };
    const {page,user,cid,rid,closed}=accounts;
    const title='G05 Kiểm tra động cơ';
    if(page!=='flow')set('#site','A');
    set('#username',user);set('#password',accounts[user]);
    await click('#login');await status('Đã đăng nhập');layout();
    if(page==='plan'){
      set('#equipment','001');set('#description',title);
      set('#due','2030-08-10T09:00');set('#reason','G05 Lập kế hoạch');
      await click('#create');await status('Đã lập phiếu kế hoạch');
      await wait('technician',()=>find('#technician'));
      set('#technician','A-NV03');await click('#assign');await status('Đã phân công');
    }else if(page==='flow'){
      assert(get('[data-ticket]').textContent.includes(title),'Wrong planned ticket');
      await click('[data-ticket]');await wait('work',()=>find('#work'));
      set('#work','G07 Đã bảo dưỡng');await click('#close');await status('Đã hoàn thành');
    }else{
      assert(page==='cycle'&&frame.contentDocument.querySelectorAll('[data-cycle]').length===2,'Schedules');
      await click('[data-cycle="'+cid+'"]');
      await wait('schedule detail',()=>find('#due'));
      if(!closed){
        set('#repair',rid);set('#op-reason','G06 Gắn phiếu');
        await click('#link');await status('Đã gắn phiếu');
        set('#op-reason','Thử đổi kỳ');set('#adjust-months','2');
        assert(get('#adjust').disabled&&get('#repair').disabled,'Missing repair lock');
      }else{
        const due=get('#due').textContent;
        assert(due.includes('2027-01-03')&&due.includes('Cần xác nhận'),'Next date or hour warning');
        const last=get('#history .history:last-child').textContent;
        assert(last.includes(rid)&&last.includes('A-NV03')&&last.includes('G07 Đã bảo dưỡng'),'Completion history');
        assert(!get('#repair').disabled,'Repair still locked');
      }
    }
    layout();
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';
  }finally{done=true;frame.remove();}
})();
