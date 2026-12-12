// Use two independent sessions on the same origin. Intercept transport, never fabricate an API result.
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
      el.dispatchEvent(new frame.contentWindow.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
    };
    const status=msg=>wait(msg,()=>find('#status')?.textContent.includes(msg));
    const count=()=>frame.contentDocument.querySelectorAll('[data-draft]').length;
    const layout=()=>{const root=frame.contentDocument.documentElement;assert(root.scrollWidth<=root.clientWidth,'Overflow');};
    async function login(name){
      await wait('login',()=>find('#login'));
      set('#username',name);set('#password',accounts[name]);
      await click('#login');await status('Đã đăng nhập');layout();
    }
    async function logout(){
      await click('#logout');await wait('logout',()=>find('#login'));
      assert(!count()&&!get('#password').value&&!find('#description'),'Session residue');
    }
    return {frame,find,get,wait,click,set,status,count,layout,login,logout};
  }
  try{
    const first=page(1200),second=page(390);
    const target='[data-ticket="'+accounts.target+'"]';
    for(const p of [first,second]){
      await p.login('A-M');await p.click(target);
      await p.wait('technician',()=>p.find('#technician'));
      p.set('#technician',p===first?'A-NV03':'A-NV04');
    }
    await first.click('#assign');await first.status('Đã phân công');
    await second.click('#assign');await second.status('Dữ liệu đã thay đổi');
    assert(second.get('#assign').disabled&&!second.find('#retry-action'),'Stale write not blocked');
    await second.click('#reload');await second.status('Đã tải lại');
    assert(!second.find('#assign')&&second.get('.facts').textContent.includes('A-NV03'),'Overwritten');
    await first.logout();
    const old=second.frame.contentDocument;
    second.frame.contentWindow.location.reload();
    await second.wait('reload',()=>second.frame.contentDocument!==old&&second.find('#login'));
    assert(!second.find('[data-ticket]'),'Session remained');
    await second.login('A-M');await second.click(target);
    await second.click('#history');await second.status('Đã tải lịch sử');
    const {get,set,wait,click,layout}=second;
    const root=get('#repairs');
    assert(root.querySelectorAll('[data-history]').length===3&&
      root.querySelectorAll('[data-event]').length===8,'Incomplete history');
    assert(root.textContent.includes('Người mẫu 01 (A-NV01)')&&root.textContent.includes('Thợ chính (A-NV03)')&&
      root.textContent.includes('A-M'),'Missing actor');
    const times=[...root.querySelectorAll('time')];
    assert(times.some(t=>t.dateTime==='2026-12-31T13:00:00.000Z'&&t.textContent.includes('20:00:00'))&&
      times.some(t=>t.dateTime==='2026-12-31T20:00:00.000Z'&&t.textContent.includes('03:00:00')),'Wrong time');
    assert([...get('#summary').querySelectorAll('strong')].slice(0,2).map(x=>x.textContent.trim()).join(',')==='1,2','Totals');
    const check=async n=>{await wait('minutes '+n,()=>get('#downtime').textContent===n+' phút dừng');layout();};
    await check(420);
    set('#history-day','2026-12-31');await check(240);
    set('#history-day','2027-01-01');await check(180);
    set('#history-day','2027-01-02');await check(0);
    await click('#history-all');await check(420);
    await second.logout();
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{done=true;frames.forEach(f=>f.remove());}
})();
