// Use two tabs on the same origin. Intercept transport, never fabricate an API result.
(async()=>{
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
  const frames=[];
  // Keep virtual time paced even while awaiting a raw IndexedDB transaction.
  let done=false;
  async function pace(){
    while(!done){
      await fetch('/offline/index.html',{method:'HEAD',cache:'no-store'});
      await sleep(50);
    }
  }
  void pace();
  function page(width){
    const frame=document.createElement('iframe');
    frames.push(frame);
    frame.style.cssText='width:'+width+'px;height:850px;border:0';
    frame.src='/offline/index.html';
    document.body.append(frame);
    const find=s=>frame.contentDocument?.querySelector(s);
    const get=s=>{const el=find(s);assert(el,'Missing '+s);return el;};
    const wait=async(label,check)=>{
      const end=Date.now()+12000;
      document.body.dataset.step=label;
      while(Date.now()<end){if(check())return;await sleep(40);}
      throw new Error(label+' / '+find('#status')?.textContent);
    };
    const click=async s=>{await wait('enabled '+s,()=>find(s)&&!find(s).disabled);get(s).click();};
    const set=(s,value)=>{
      const el=get(s);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
      el.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));
    };
    const status=msg=>wait(msg,()=>find('#status')?.textContent.includes(msg));
    const count=()=>frame.contentDocument.querySelectorAll('[data-draft]').length;
    const layout=()=>{const root=frame.contentDocument.documentElement;assert(root.scrollWidth<=root.clientWidth,'Overflow');};
    async function login(name){
      await wait('login',()=>find('#login'));
      set('#username',name);set('#password',accounts[name]);
      await click('#login');await status('Đã mở');layout();
    }
    async function logout(){
      await click('#logout');await wait('logout',()=>find('#login'));
      assert(!count()&&!get('#password').value&&!find('#description'),'Session residue');
    }
    return {frame,find,get,wait,click,set,status,count,layout,login,logout};
  }
  async function entries(){
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('equipment-reports-v1');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    try{
      return await new Promise((resolve,reject)=>{
        const req=db.transaction('queue').objectStore('queue').getAll();
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
    }finally{db.close();}
  }
  try{
    const one=page(390);
    const {get,click,status,find,set,wait}=one;
    await one.login('A-NV01');
    const win=one.frame.contentWindow;
    const original=win.fetch;
    const put=win.IDBObjectStore.prototype.put;
    const description='Đèn cảnh báo sáng liên tục';
    win.fetch=async()=>{throw new win.TypeError('offline');};
    set('#description',description);await click('#photo');
    win.IDBObjectStore.prototype.put=function(){throw new win.DOMException('full','QuotaExceededError');};
    await click('#save');
    await status('Không lưu được');
    assert(!one.count()&&get('#description').value===description,'Input lost on write failure');
    win.IDBObjectStore.prototype.put=put;
    // A committed write is authoritative even when a subsequent list read fails.
    const getAll=win.IDBIndex.prototype.getAll;
    win.IDBIndex.prototype.getAll=function(){throw new win.DOMException('read failed','UnknownError');};
    try{
      await click('#save');await status('Đã lưu nháp');
      assert(one.count()===1&&!get('#description').value&&get('#save').disabled,'Committed draft may be duplicated');
    }finally{win.IDBIndex.prototype.getAll=getAll;}
    const id=get('[data-draft]').dataset.draft;
    const first='[data-draft="'+id+'"] ';
    set('#description','Dòng cần hủy');await click('#photo');await click('#save');
    await wait('saved two',()=>one.count()===2);
    const second='[data-draft]:not([data-draft="'+id+'"]) ';
    await click(second+'[data-cancel]');await click(second+'[data-keep]');
    assert(one.count()===2,'Unexpected delete');
    await click(second+'[data-cancel]');await click(second+'[data-discard]');
    await wait('discard',()=>one.count()===1);
    const [record]=await entries();
    assert(record.id===id&&record.data instanceof ArrayBuffer&&record.iv.length===12,'Vault record');
    assert(Object.keys(record).sort().join(',')==='data,id,iv,owner,version'&&
      !new TextDecoder().decode(record.data).includes(description),'Unexpected plaintext');
    assert(!win.localStorage.length&&!win.sessionStorage.length,'Unexpected web storage');
    win.fetch=original;
    const stale=page(1200);await stale.login('A-NV01');
    assert(stale.count()===1,'Second tab missing queue');
    win.fetch=async()=>{throw new win.TypeError('offline');};
    await click(first+'[data-send]');await status('Chưa rõ');
    assert(!find('[data-cancel]'),'Unknown report cancellable');
    win.fetch=original;
    win.dispatchEvent(new win.Event('online'));await sleep(80);
    assert(one.count()===1,'Auto sent');
    await stale.click('[data-cancel]');await stale.click('[data-discard]');await stale.status('đã thay đổi');
    await stale.click('#reload');await stale.status('Đã cập nhật');
    assert(!stale.find('[data-cancel]'),'Stale tab restored draft');
    await stale.logout();
    await one.logout();await one.login('A-NV02');
    assert(!one.count()&&!one.frame.contentDocument.body.textContent.includes(description),'Foreign draft');
    await one.logout();
    const calls=[];
    async function reload(){
      const old=one.frame.contentDocument;
      win.location.reload();
      await wait('reloaded',()=>one.frame.contentDocument!==old&&find('#login'));
      assert(!one.count(),'Visible before login');
      await one.login('A-NV01');
      assert(get(first+'p').textContent===description,'Draft text lost');
    }
    await reload();
    for(const path of ['/v1/photos','/v1/repairs','']){
      const live=win.fetch;
      let dropped=false;
      win.fetch=async(...args)=>{
        const r=await live.apply(win,args);
        const endpoint=new URL(r.url).pathname;
        if(endpoint==='/v1/photos'||endpoint==='/v1/repairs'){
          calls.push({endpoint,status:r.status,key:args[1].headers.get('Idempotency-Key')});
          if(r.ok&&endpoint===path&&!dropped){
            dropped=true;await r.arrayBuffer();throw new win.TypeError('Response lost');
          }
        }
        return r;
      };
      await click(first+'[data-send]');
      if(path){
        await status('Chưa rõ');
        assert(dropped&&one.count()===1,'Lost response discarded');
        await reload();
      }else await status('Đã gửi báo hỏng');
    }
    assert(calls.map(x=>x.status).join(',')==='201,200,201,200','Unexpected attempts');
    assert(calls[0].key===calls[1].key&&calls[2].key===calls[3].key&&calls[1].key!==calls[2].key,'Retry key changed');
    assert(!one.count()&&!(await entries()).length,'Queue not cleaned');
    one.layout();
    // Revoke the current session through the actual logout endpoint.
    const live=win.fetch;
    win.fetch=async(...args)=>{
      if(args[0]==='/v1/equipment'){
        await live.call(win,'/v2/logout',{method:'POST',headers:{Authorization:args[1].headers.get('Authorization'),'Content-Type':'application/json'},body:'{}'});
      }
      return live.apply(win,args);
    };
    set('#description','Nháp khi hết phiên');await click('#photo');await click('#save');
    await wait('extra draft',()=>one.count()===1);await click('[data-send]');
    await status('Phiên đã hết');
    assert(!one.count()&&find('#login')&&(await entries()).length===1,'401 residue or data loss');
    win.fetch=live;
    const login=await fetch('/v2/login',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({site:'A',username:'A-M',password:accounts['A-M']})});
    assert(login.ok,'Manager session');
    const headers={Authorization:'Bearer '+(await login.json()).token,'Content-Type':'application/json'};
    const assets=(await (await fetch('/v2/life',{headers})).json()).assets;
    const change=await fetch('/v2/life/assign',{method:'POST',headers,body:JSON.stringify({
      equipment:'001',member:'A-NV02',version:assets.find(x=>x.id==='001').version,reason:'Chuyển ca mẫu'
    })});
    assert(change.ok,'Assignment change');
    await fetch('/v2/logout',{method:'POST',headers,body:'{}'});
    await one.login('A-NV01');
    await click('[data-send]');await status('Cần đối soát');
    assert(find('[data-state="review"]')&&!find('[data-send],[data-cancel]'),'Permission conflict not held');
    await one.logout();await one.login('A-NV01');
    assert(find('[data-state="review"]')&&one.count()===1,'Review not persisted');
    await one.logout();
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{done=true;frames.forEach(f=>f.remove());}
})();
