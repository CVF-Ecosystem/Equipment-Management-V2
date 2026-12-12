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
      await click('#login');await status(['A-NV01','A-NV02'].includes(name)?'Đã mở danh sách chờ':'Đã đăng nhập');layout();
    }
    async function logout(){
      await click('#logout');await wait('logout',()=>find('#login'));
      assert(!count()&&!get('#password').value&&!find('#description'),'Session residue');
    }
    return {frame,find,get,wait,click,set,status,count,layout,login,logout};
  }
  const {step,user,target}=accounts;
  const ticket='[data-ticket="'+target+'"]';
  async function race(){
    const assigning=step==='assign';
    const input=assigning?'#technician':'#work';
    const values=assigning?['A-NV03','A-NV04']:['G10 Thay đèn','G10 Sửa dây'];
    const button='#'+step;
    const pages=[page(1200),page(390)];
    const results=[],sessions=new Set();
    let release;
    const ready=new Promise(resolve=>{release=resolve;});
    let arrivals=0;
    for(const [i,p] of pages.entries()){
      await p.login(user);await p.click(ticket);
      await p.wait(input,()=>p.find(input));p.set(input,values[i]);
      const win=p.frame.contentWindow,native=win.fetch;
      // Both pages must reach the write before either request goes to the API.
      win.fetch=async(path,opt)=>{
        if(path!=='/v1/repairs/'+encodeURIComponent(target)+'/'+step)
          return native.call(win,path,opt);
        sessions.add(new Headers(opt.headers).get('Authorization'));
        assert(JSON.parse(opt.body).version===(assigning?1:2),'Wrong repair version');
        if(++arrivals===2)release();
        await ready;
        const response=await native.call(win,path,opt);
        results[i]=response.status;
        return response;
      };
    }
    await Promise.all(pages.map(p=>p.click(button)));
    await pages[0].wait('both responses',()=>results.filter(Boolean).length===2);
    assert(arrivals===2&&sessions.size===2&&!sessions.has(null),'Expected independent writes');
    const winner=results.indexOf(200),loser=results.indexOf(409);
    assert(winner>=0&&loser>=0,'Unexpected results '+results.join(','));
    const stale=pages[loser];
    await pages[winner].status(assigning?'Đã phân công':'Đã hoàn thành');
    await stale.status('Dữ liệu đã thay đổi');
    assert(stale.get(button).disabled&&!stale.find('#retry-action'),'Stale editor still active');
    await stale.click('#reload');await stale.status('Đã tải lại');
    assert(!stale.find(button)&&stale.frame.contentDocument.body.textContent.includes(values[winner]),
      'Reload lost the accepted result');
    for(const p of pages){p.layout();await p.logout();}
  }
  async function history(){
    const p=page(1200);
    await p.login(user);await p.click(ticket);
    await p.click('#history');await p.status('Đã tải lịch sử');
    assert(p.get('#repairs').querySelectorAll('[data-event]').length===3,'Event count');
    const minutes=n=>p.wait('minutes '+n,()=>p.get('#downtime').textContent===n+' phút dừng');
    await minutes(45);
    p.set('#history-day','2026-12-31');await minutes(20);
    p.set('#history-day','2027-01-01');await minutes(25);
    await p.logout();
  }
  async function draft(){
    const p=page(step==='private'?1200:390);
    const reason='G12 Đã kiểm tra với quản lý';
    const reference='MAU-G12';
    const description='G11 Nháp tại xe';
    await p.login(user);
    if(step==='save'){
      p.set('#description',description);await p.click('#photo');await p.click('#save');
      await p.status('Đã lưu nháp');assert(p.count()===1,'No draft');
      return;
    }
    assert(!p.count()&&!p.find('[data-resolved]')&&
      !p.frame.contentDocument.body.textContent.includes(reason),'Private data leaked');
    await p.logout();
    if(step==='private')return;
    await p.login('A-NV01');
    if(step==='resolve'){
      assert(p.count()===1&&p.get('[data-draft]').textContent.includes(description),'Wrong draft');
      await p.click('[data-send]');await p.wait('reassigned',()=>p.find('[data-resolve]'));
      assert(!p.find('[data-send]'),'Still sendable');
      await p.click('[data-resolve]');p.set('[data-reason]',reason);p.set('[data-reference]',reference);
      await p.click('[data-confirm]');await p.status('Đã lưu kết quả');
    }else assert(step==='archive','Unexpected step');
    const record=p.get('[data-resolved]');
    assert(!p.count()&&record.textContent.includes(reason)&&record.textContent.includes(reference)&&
      record.textContent.includes('chưa xác minh')&&!record.querySelector('button,input,textarea'),'Archive');
    p.layout();await p.logout();
  }
  try{
    if(step==='assign'||step==='close')await race();
    else if(step==='history')await history();
    else await draft();
    document.body.dataset.verdict='PASS';
  }catch(e){document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';}
  finally{done=true;frames.forEach(f=>f.remove());}
})();
