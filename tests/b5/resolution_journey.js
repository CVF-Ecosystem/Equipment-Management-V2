// Use two tabs on the same origin. Intercept transport, never fabricate an API result.
(async()=>{
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
  const frames=[];
  // Keep virtual time paced even while awaiting a raw IndexedDB transaction.
  let done=false;
  async function pace(){
    while(!done){
      await fetch('/flow/index.html',{method:'HEAD',cache:'no-store'});
      await sleep(50);
    }
  }
  void pace();
  function page(width){
    const frame=document.createElement('iframe');
    frames.push(frame);
    frame.style.cssText='width:'+width+'px;height:850px;border:0';
    frame.src='/flow/index.html';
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
    for(const n of [1,2]){
      set('#description','Nháp số '+n);
      await click('#photo');await click('#save');
      await wait('save',()=>one.count()===n&&!get('#logout').disabled);
      assert(!find('[data-resolve]'),'Editable before conflict');
    }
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
    for(const n of [1,2]){
      await click('[data-send]');
      await wait('review '+n,()=>one.frame.contentDocument.querySelectorAll('[data-resolve]').length===n&&!get('#logout').disabled);
    }
    const id=get('[data-draft]').dataset.draft;
    const row='[data-draft="'+id+'"] ';
    const archived='[data-resolved="'+id+'"]';
    const two=page(1200);
    await two.login('A-NV01');
    await two.click(row+'[data-resolve]');
    two.set('[data-reason]','Ghi đè');
    await click(row+'[data-resolve]');
    set('[data-reason]','   ');
    assert(get('[data-confirm]').disabled,'Whitespace accepted');
    set('[data-reason]','Bỏ qua');
    await click('[data-back]');await click(row+'[data-resolve]');
    assert(!get('[data-reason]').value&&one.count()===2,'Back mutated');
    const reason='Đã tra lịch sử với quản lý';
    const reference='MAU-2026-001';
    set('[data-reason]','  '+reason+'  ');set('[data-reference]',reference);
    one.layout();
    win.fetch=async()=>{throw new win.TypeError('offline');};
    await click('[data-confirm]');await status('Không nhận được phản hồi');
    assert(!find('[data-resolved]')&&get('[data-reason]').value.trim()===reason,'Offline mutation');
    win.fetch=original;
    await click('[data-confirm]');await status('Đã lưu kết quả');
    assert(one.count()===1&&get(archived).textContent.includes(reference),'First result');
    await two.click('[data-confirm]');await two.status('Danh sách đã thay đổi');
    await two.click('#reload');await two.status('Đã cập nhật');
    assert(two.count()===1&&two.get(archived).textContent.includes(reason),'Conflict lost');
    two.layout();await two.logout();
    await click('[data-resolve]');set('[data-reason]','Xác nhận chưa lập phiếu');
    await click('[data-confirm]');await wait('two results',()=>one.count()===0&&!get('#logout').disabled);
    function check(p){
      const doc=p.frame.contentDocument;
      const all=doc.querySelectorAll('[data-resolved]');
      assert(all.length===2&&doc.body.textContent.includes('Danh sách chờ (0)')&&
        doc.body.textContent.includes('Đã đối soát (2)'),'Counts');
      assert(!p.find('[data-resolved] button,[data-resolved] input,[data-resolved] textarea'),'Editable record');
      assert(p.get(archived).textContent.includes(reason)&&p.get(archived).textContent.includes(reference)&&
        p.get(archived).textContent.includes('chưa xác minh'),'Reference');
      const other=p.get('[data-resolved]:not('+archived+')').textContent;
      assert(other.includes('Xác nhận chưa lập phiếu')&&!other.includes('Mã phiếu'),'Optional reference');
      for(const el of all)assert(el.textContent.includes('Chưa gửi ảnh và phiếu'),'Original message');
      p.layout();
    }
    check(one);
    const stored=await entries();
    assert(stored.length===2&&stored.every(x=>Object.keys(x).sort().join(',')==='data,id,iv,owner,version'&&
      !new TextDecoder().decode(x.data).includes(reference)),'Storage');
    await one.logout();
    assert(!find('[data-resolved]'),'Logout residue');
    const fresh=page(390);
    await fresh.login('A-NV02');
    assert(!fresh.count()&&!fresh.find('[data-resolved]'),'Foreign records');
    await fresh.logout();await fresh.login('A-NV01');check(fresh);
    await fresh.logout();
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{done=true;frames.forEach(f=>f.remove());}
})();
