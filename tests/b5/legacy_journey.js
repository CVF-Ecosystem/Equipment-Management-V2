// Use two application versions on the same origin. Intercept transport, never fabricate an API result.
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
  function page(width,path="flow"){
    const frame=document.createElement('iframe');
    frames.push(frame);
    frame.style.cssText='width:'+width+'px;height:850px;border:0';
    frame.src='/'+path+'/index.html';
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
  const attempts=[];
  let drop='';
  function track(p){
    const win=p.frame.contentWindow;
    const send=win.fetch;
    win.fetch=async(path,opt)=>{
      const response=await send.call(win,path,opt);
      if(path==='/v1/photos'||path==='/v1/repairs'){
        attempts.push({path,key:opt.headers.get('Idempotency-Key'),status:response.status,
          body:path==='/v1/repairs'?opt.body:null});
        if(path===drop){
          await response.arrayBuffer();
          throw new win.TypeError('Lost reply');
        }
      }
      return response;
    };
  }
  function replay(index,other){
    const a=attempts[index],b=attempts[other];
    assert(a.key&&a.key===b.key&&a.path===b.path&&a.body===b.body&&
      a.status===201&&b.status===200,'Replay mismatch '+index);
  }
  try{
    const old=page(390,accounts.writer);
    await old.login('A-NV01');track(old);
    const codes=['D21-A','D21-B','D21-C','D21-D'];
    const ids=[];
    for(const code of codes){
      old.set('#description',code);await old.click('#photo');await old.click('#save');
      await old.wait('save '+code,()=>old.count()===ids.length+1&&!old.get('#logout').disabled);
      const rows=[...old.frame.contentDocument.querySelectorAll('[data-draft]')];
      ids.push(rows.find(el=>el.querySelector('p').textContent===code).dataset.draft);
    }
    const row=i=>'[data-draft="'+ids[i]+'"]';
    const button=i=>row(i)+' [data-send]';
    for(const i of [1,2,3]){
      drop=i===1?'/v1/photos':'/v1/repairs';
      await old.click(button(i));
      await old.wait('lost '+i,()=>old.get(row(i)).dataset.state==='sending'&&
        !old.get(button(i)).disabled&&old.get('#status').textContent.includes('Chưa rõ'));
    }
    drop='';
    assert(attempts.length===5&&attempts.every(x=>x.status===201),'Old writes');
    const current=page(1200);
    await current.wait('current login',()=>current.find('#login'));
    track(current);
    assert(current.count()===0,'Before login');
    await current.login('A-NV02');assert(!current.count(),'Foreign drafts');await current.logout();
    await current.login('A-NV01');
    assert(current.count()===4&&attempts.length===5,'Automatic send or missing drafts');
    codes.forEach((code,i)=>assert(current.get(row(i)).textContent.includes(code)&&
      current.get(row(i)).dataset.state===(i?'sending':'draft'),'Lost '+code));
    for(const i of [0,1,2]){
      await current.click(button(i));
      await current.wait('sent '+i,()=>!current.find(row(i))&&!current.get('#logout').disabled);
      assert(current.count()===3-i&&current.find(row(3)),'Wrong draft removed');
    }
    // A creates photo + report. B replays its photo. C replays its report.
    assert(attempts.length===10&&new Set(attempts.map(x=>x.key)).size===8,'Write count');
    replay(0,7);replay(2,9);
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
    await current.click(button(3));await current.status('Cần đối soát');
    assert(current.get(row(3)).textContent.includes('Có thể máy chủ đã nhận phiếu')&&
      !current.find('[data-send],[data-cancel]'),'Ambiguous legacy outcome');
    await current.click('[data-resolve]');
    const reason='Đã kiểm tra lịch sử phiếu cũ';
    current.set('[data-reason]',reason);
    await current.click('[data-confirm]');await current.status('Đã lưu kết quả');
    await old.click(button(3));await old.status('Danh sách đã thay đổi');
    await old.click('#reload');await old.status('Đã cập nhật');
    assert(old.count()===1&&old.get(row(3)).dataset.state==='review'&&
      !old.find('[data-send],[data-cancel]')&&attempts.length===10,'Legacy overwrite');
    old.layout();await old.logout();await current.logout();
    const fresh=page(390);
    await fresh.login('A-NV02');
    assert(!fresh.count()&&!fresh.find('[data-resolved]'),'Foreign result');
    await fresh.logout();await fresh.login('A-NV01');
    const saved=fresh.get('[data-resolved]');
    assert(!fresh.count()&&saved.dataset.resolved===ids[3]&&saved.textContent.includes(reason),'Resolution lost');
    fresh.layout();await fresh.logout();
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{done=true;frames.forEach(f=>f.remove());}
})();
