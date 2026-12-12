// Restart the dedicated test service between navigations.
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
      await fetch('/flow/register.js',{method:'HEAD',cache:'no-store'}).catch(()=>{});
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
      document.body.dataset.step='exit';await click('#logout');await wait('logout',()=>find('#login'));
      assert(!find('[data-draft]')&&!get('#password').value&&!find('[data-ticket]'),'Session residue');
    };
    const signal=async()=>{
      const result=await fetch(accounts.signal,{method:'POST'});
      assert(result.status===204,'Signal failed');
    };
    const navigate=async(selector,action)=>{
      const old=frame.contentDocument;
      action();
      await wait(selector,()=>frame.contentDocument!==old&&find(selector));
      layout();
    };
    const open=()=>{frame.src='/flow/index.html';};
    const registration=state=>wait(state,()=>frame.contentDocument.documentElement.dataset.reconnect===state);
    await registration('unavailable');
    await login('A-NV01');
    set('#description','D09 private draft');
    await click('#photo');await click('#save');await status('Đã lưu nháp');
    const id=get('[data-draft]').dataset.draft;
    await signal();
    await navigate('#login',open);
    await registration('ready');
    const reg=await win.navigator.serviceWorker.ready;
    assert(reg.scope===location.origin+'/flow/','Scope mismatch');
    await signal();
    for(const width of [390,1200]){
      frame.style.width=width+'px';
      await navigate('#reconnect',open);
      const html=frame.contentDocument.documentElement.outerHTML;
      assert(!find('input,form,script,[data-draft]')&&!html.includes('private draft')&&
        !html.includes('A-NV01')&&!html.includes(id),'Private data');
      assert((await win.caches.keys()).length===0,'Cache created');
      let failed=false;
      try{await win.fetch('/v2/session');}catch{failed=true;}
      assert(failed,'Unexpected session response');
    }
    await signal();
    assert(find('#reconnect'),'Automatic navigation');
    await navigate('#login',()=>get('#reconnect').click());
    assert(!get('#password').value&&!find('[data-draft]'),'Session restored');
    await login('A-NV02');
    assert(!find('[data-draft]'),'Other user');
    await logout();document.body.dataset.step="owner";await login('A-NV01');
    assert(get('[data-draft]').dataset.draft===id&&get('[data-draft]').textContent.includes('D09 private draft'),'Lost draft');
    await logout();
    document.body.dataset.step='unregister';
    // The original iframe document has been discarded. Use the persistent test page.
    const current=await navigator.serviceWorker.getRegistration('/flow/');
    assert(current&&await current.unregister(),'Cleanup');
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;
    document.body.dataset.verdict='FAIL';
  }finally{done=true;frame.remove();}
})();
