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
    const manager=await fetch('/v2/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({site:'A',username:'A-M',password:accounts['A-M']})});
    assert(manager.ok,'Manager login');
    const headers={Authorization:'Bearer '+(await manager.json()).token,'Content-Type':'application/json'};
    async function assign(member){
      const {assets}=await (await fetch('/v2/life',{headers})).json();
      const version=assets.find(x=>x.id==='001').version;
      const change=await fetch('/v2/life/assign',{method:'POST',headers,
        body:JSON.stringify({equipment:'001',member,version,reason:'Chuyển ca mẫu'})});
      assert(change.ok,'Assignment '+change.status);
    }
    await login('A-NV01');
    const native=win.fetch;
    win.fetch=lost;
    const rows=()=>[...frame.contentDocument.querySelectorAll('[data-draft]')];
    const ids={};
    const hint={
      D13:'Chưa gửi ảnh và phiếu',
      D14a:'Chưa rõ máy chủ đã nhận ảnh chưa. Chưa gửi phiếu',
      D14b:'Máy chủ đã nhận ảnh và từ chối phiếu',
      D15:'Có thể máy chủ đã nhận phiếu. Nhờ quản lý kiểm tra lịch sử xe'
    };
    for(const code of Object.keys(hint)){
      set('#description',code);await click('#photo');await click('#save');
      const row=()=>rows().find(r=>r.querySelector('p').textContent===code);
      await wait('save '+code,()=>row()&&!get('#logout').disabled);
      ids[code]='[data-draft="'+row().dataset.draft+'"]';
    }
    const calls=[];
    let mode='';
    win.fetch=async(path,opt)=>{
      const res=await native.call(win,path,opt);
      if(path==='/v1/photos'||path==='/v1/repairs'){
        calls.push(path+':'+res.status);
        if(mode==='D14b'&&path==='/v1/photos')await assign('A-NV02');
        if((mode==='D14a'&&path==='/v1/photos')||(mode==='D15'&&path==='/v1/repairs')){
          await res.arrayBuffer();lost();
        }
      }
      return res;
    };
    async function send(code,state){
      mode=code;
      await click(ids[code]+' [data-send]');
      await wait(code,()=>get(ids[code]).dataset.state===state&&!get('#logout').disabled);
      if(state==='review')assert(get(ids[code]).textContent.includes(hint[code]),code+' '+get('#status').textContent);
      layout();
    }
    await send('D14a','sending');await send('D15','sending');
    set('#description','Đang nhập');await click('#photo');
    await send('D14b','review');
    assert(!get('#equipment').value&&get('#save').disabled&&get('#description').value==='Đang nhập','Stale selection');
    await send('D13','review');
    await send('D14a','review');await send('D15','review');
    assert(calls.join(',')==='/v1/photos:201,/v1/photos:201,/v1/repairs:201,/v1/photos:201,/v1/repairs:404','Requests '+calls);
    win.fetch=native;
    const check=()=>{
      assert(rows().length===4&&!find('[data-send],[data-cancel],[data-discard]'),'Review unlocked');
      for(const code of Object.keys(ids))assert(get(ids[code]).textContent.includes(hint[code]),'Lost '+code);
      layout();
    };
    check();
    frame.style.width='1200px';
    await navigate('flow');await login('A-NV02');
    assert(get('#equipment').value==='001'&&!rows().length,'New operator');
    await logout();await login('A-NV01');check();await logout();
    await assign('A-NV01');
    await login('A-NV01');check();
    assert(get('#equipment').value==='001','Not restored');
    await logout();
    await fetch('/v2/logout',{method:'POST',headers,body:'{}'});
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;
    document.body.dataset.verdict='FAIL';
  }finally{done=true;frame.remove();}
})();
