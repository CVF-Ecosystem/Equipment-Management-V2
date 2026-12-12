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
  let done=false;
  async function pace(){
    while(!done){
      await fetch('/offline/index.html',{method:'HEAD',cache:'no-store'});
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
    const login=async(name,msg='Đã mở danh sách chờ')=>{
      set('#username',name);set('#password',accounts[name]);
      await click('#login');await status(msg);layout();
    };
    const logout=async()=>{
      await click('#logout');await wait('logout',()=>find('#login'));
      assert(!find('[data-draft]')&&!get('#password').value&&!find('[data-ticket]'),'Session residue');
    };
    const navigate=async page=>{
      const old=frame.contentDocument;
      frame.src='/'+page+'/index.html';
      await wait(page,()=>old!==frame.contentDocument&&find('#login'));
    };
    const lost=()=>{throw new win.TypeError('No response');};
    const attempts=new Map();
    function transport(drop,block=false,refresh=false){
      const native=win.fetch;
      win.fetch=async(path,init)=>{
        if(refresh&&path==='/v2/workshop')lost();
        if(!/^\/v1\/(photos|repairs)(\/|$)/.test(path)||init?.method!=='POST')return native.call(win,path,init);
        const step=path.split('/').pop();
        if(!attempts.has(step))attempts.set(step,[]);
        const row={key:init.headers.get('Idempotency-Key'),body:step==='photos'?'png':init.body,status:0};
        attempts.get(step).push(row);
        if(block)lost();
        const res=await native.call(win,path,init);
        row.status=res.status;
        if(step===drop){await res.arrayBuffer();lost();}
        return res;
      };
      return ()=>{win.fetch=native;};
    }
    function verify(step,statuses){
      const rows=attempts.get(step);
      assert(rows?.map(x=>x.status).join(',')===statuses,step+' '+rows?.map(x=>x.status));
      assert(rows.every(x=>x.key&&x.key===rows[0].key&&x.body===rows[0].body),'Changed '+step);
    }
    const native=win.fetch;
    win.fetch=(path,opt)=>path==='/v2/offline-key'?lost():native.call(win,path,opt);
    await login('A-NV01','Không mở được danh sách chờ');
    assert(find('#login')&&!find('#submit'),'Fallback');
    win.fetch=native;
    await login('A-NV01');
    assert(find('#save')&&!find('#submit'),'Queue missing');
    win.fetch=lost;
    set('#description','Đèn cảnh báo sáng liên tục');
    await click('#photo');await click('#save');await status('Đã lưu nháp');
    const id=get('[data-draft]').dataset.draft;
    await click('[data-send]');await status('Chưa rõ');
    assert(!find('[data-cancel]'),'Unsafe cancel');
    win.fetch=native;
    await logout();await login('A-NV02');
    assert(!find('[data-draft]'),'Foreign queue');
    await logout();
    for(const [page,drop] of [['offline','photos'],['flow','repairs'],['flow','']]){
      await navigate(page);
      const restore=transport(drop);
      await login('A-NV01');
      assert(get('[data-draft]').dataset.draft===id,'Draft changed');
      await click('[data-send]');await status(drop?'Chưa rõ':'Đã gửi báo hỏng');
      restore();layout();
    }
    verify('photos','201,200');verify('repairs','201,200');
    assert(!find('[data-draft]'),'Sent draft retained');
    await logout();
    frame.style.width='1200px';
    await login('A-M','Đã đăng nhập');
    const ticket=get('[data-ticket]').dataset.ticket;
    await click('[data-ticket]');await wait('select',()=>find('#technician'));set('#technician','A-NV03');
    async function uncertain(button,step,block,locked){
      const restore=transport(step,block);
      const n=attempts.get(step)?.length||0;
      await click(button);
      await wait(step,()=>attempts.get(step)?.length===n+1&&find('#retry-action')&&!get('#retry-action').disabled);
      restore();layout();
      for(const s of ['#reload','[data-ticket]',...locked])assert(get(s).disabled,'Unlocked '+s);
    }
    await uncertain('#assign','assign',true,['#technician','#assign']);
    await uncertain('#retry-action','assign',false,['#technician','#assign']);
    const restore=transport('',false,true);
    await click('#retry-action');await status('Chưa cập nhật danh sách');
    restore();verify('assign','0,200,200');
    assert(!find('#retry-action')&&get('#assign').disabled,'Unclear refresh');
    await click('#reload');await status('Đã tải lại');await logout();
    frame.style.width='390px';
    await login('A-NV03','Đã đăng nhập');
    assert(get('[data-ticket]').dataset.ticket===ticket,'Wrong task');
    await click('[data-ticket]');await wait('note',()=>find('#journal-text'));
    set('#journal-text','Kiểm tra dây điện');
    await click('#journal-save');await status('Đã lưu nhật ký');
    set('#work','Kiểm tra và thay đèn báo');
    await uncertain('#close','close',false,['#close','#work','#journal-text','#journal-save','[data-batch-select]']);
    const reset=transport('');
    await click('#retry-action');await status('Đã hoàn thành');
    reset();verify('close','200,200');
    await logout();await login('A-M','Đã đăng nhập');
    await click('[data-ticket]');await click('#history');await status('Đã tải lịch sử');
    const content=frame.contentDocument.body.textContent;
    assert(get('#repairs').textContent.includes(ticket)&&content.includes('Kiểm tra dây điện')&&content.includes('Kiểm tra và thay đèn báo'),'Missing history');
    layout();await logout();
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;
    document.body.dataset.verdict='FAIL';
  }finally{done=true;frame.remove();}
})();
