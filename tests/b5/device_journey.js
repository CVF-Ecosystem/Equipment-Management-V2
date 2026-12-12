// Drive the actual page. Drop successful responses only after the server has committed.
(async()=>{
  const frame=document.createElement('iframe');
  frame.style.cssText='width:'+accounts.viewport+'px;height:850px;border:0';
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
    const rows=()=>[...frame.contentDocument.querySelectorAll('[data-draft]')];
    const pending='G04 Giữ tại hiện trường';
    const report='G02 Đèn báo';
    const checkPending=()=>assert(rows().length===1&&rows()[0].textContent.includes(pending)&&
      rows()[0].dataset.state==='draft','Unexpected remaining draft');
    const ticket=async()=>{
      assert(frame.contentDocument.querySelectorAll('[data-ticket]').length===1&&
        get('[data-ticket]').textContent.includes(report),'Wrong ticket');
      await click('[data-ticket]');
    };
    assert(!rows().length&&!find('[data-ticket]')&&!get('#password').value,'Before login');
    switch(accounts.step){
      case 'draft':{
        await login('A-NV01');
        const original=win.fetch;
        win.fetch=async()=>{throw new win.TypeError('offline');};
        for(const text of [report,pending]){
          const count=rows().length;
          set('#description',text);await click('#photo');await click('#save');
          await wait('offline save',()=>rows().length===count+1&&!get('#logout').disabled);
        }
        layout();win.fetch=original;
        break; // Close the entire process without logging out.
      }
      case 'isolated':
        await login('A-NV01');
        assert(!rows().length&&!find('[data-resolved]'),'Shared local queue');
        await logout();break;
      case 'retry':{
        await login('A-NV02');assert(!rows().length,'Wrong account');await logout();
        const native=win.fetch,calls=[];
        win.fetch=async(path,opt)=>{
          const response=await native.call(win,path,opt);
          if(path==='/v1/repairs'&&opt.method==='POST'){
            calls.push({key:opt.headers.get('Idempotency-Key'),body:opt.body,status:response.status});
            if(calls.length===1){await response.arrayBuffer();throw new win.TypeError('Lost response');}
          }
          return response;
        };
        await login('A-NV01');
        assert(rows().length===2&&!calls.length,'Restart lost or sent drafts');
        const id=rows().find(row=>row.textContent.includes(report)).dataset.draft;
        const selector='[data-draft="'+id+'"] [data-send]';
        await click(selector);await status('Chưa rõ kết quả');
        assert(!get(selector).closest('article').querySelector('[data-cancel]'),'Unsafe discard');
        await click(selector);await status('Đã gửi báo hỏng');
        assert(calls.length===2&&calls[0].status===201&&calls[1].status===200&&
          calls[0].key&&calls[0].key===calls[1].key&&calls[0].body===calls[1].body,'Replay mismatch');
        checkPending();win.fetch=native;await logout();break;
      }
      case 'assign':
        await login('A-M','Đã đăng nhập');await ticket();
        await wait('technician',()=>find('#technician'));set('#technician','A-NV03');
        await click('#assign');await status('Đã phân công');await logout();break;
      case 'finish':
        await login('A-NV03','Đã đăng nhập');
        assert(!rows().length&&!frame.contentDocument.body.textContent.includes(pending),'Draft leak');
        await ticket();await wait('journal',()=>find('#journal-text'));
        set('#journal-text','Kiểm tra dây điện');
        await click('#journal-save');await status('Đã lưu nhật ký');
        set('#work','Đã thay đèn');await click('#close');await status('Đã hoàn thành');
        layout();await logout();break;
      case 'history':{
        await login('A-M','Đã đăng nhập');await ticket();
        await click('#history');await status('Đã tải lịch sử');
        const content=frame.contentDocument.body.textContent;
        assert(get('#repairs').textContent.includes('Đã hoàn thành')&&
          get('#repairs').querySelectorAll('[data-event]').length===3&&
          content.includes('Kiểm tra dây điện')&&content.includes('Đã thay đèn'),'Incomplete history');
        assert([...get('#summary').querySelectorAll('strong')].slice(0,2).map(x=>x.textContent.trim()).join(',')==='0,1','Summary');
        layout();await logout();break;
      }
      case 'remaining':
        await login('A-NV01');checkPending();
        await click('[data-cancel]');await click('[data-discard]');
        await wait('confirmed discard',()=>!rows().length);
        await logout();break;
      default:throw new Error('Unknown step');
    }
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=e.message;document.body.dataset.verdict='FAIL';
  }finally{done=true;frame.remove();}
})();
