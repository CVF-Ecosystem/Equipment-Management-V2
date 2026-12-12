// The trial server clock is one millisecond before the assigned ticket opened.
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
    await login('A-NV03');
    await click('[data-ticket]');
    await wait('work',()=>find('#work'));
    set('#work','Kiểm tra giờ');
    await click('#close');
    await status('Giờ đóng trước giờ mở phiếu');
    assert(get('#status').textContent.includes('kiểm tra giờ máy chủ'),'Missing guidance');
    assert(!find('#retry-action')&&get('#close').disabled,'Unclear outcome');
    layout();
    await click('#reload');await status('Đã tải lại');
    assert(find('[data-ticket]'),'Task disappeared');
    await logout();
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;
    document.body.dataset.verdict='FAIL';
  }finally{frame.remove();}
})();
