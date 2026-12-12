// Browser C09 journey using synthetic accounts supplied in memory by the probe.
(async () => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const wait = async (label, predicate) => {
    const end = Date.now() + 20000;
    while (Date.now() < end) { const result = predicate(); if (result) return result; await sleep(50); }
    throw new Error(`Timed out: ${label}`);
  };
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  try {
    let generated;
    async function page(path,work){
    const frame = document.createElement('iframe');
    frame.title = 'B5 Life'; frame.src = '/'+path+'/index.html'; frame.style.cssText = 'width:375px;height:900px;border:0';
    document.body.append(frame);
    await wait('login', () => frame.contentDocument?.querySelector('#login'));
    const doc = frame.contentDocument, win = frame.contentWindow;
    const get = selector => { const el = doc.querySelector(selector); if (!el) throw new Error(`Missing ${selector}`); return el; };
    const set = (selector, value) => {
      const el = get(selector);
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(el,value);
      el.dispatchEvent(new win.Event('input',{bubbles:true}));
    };
    const click = selector => { const el=get(selector); assert(!el.disabled,`${selector} disabled`); el.click(); };
    const status = async message => {try{await wait(message, () => get('#status').textContent.includes(message));}catch(e){throw new Error(e.message+' / '+get('#status').textContent);}};
    const login = async id => { set('#site',id[0]); set('#username',id); set('#password',accounts[id]); click('#login'); await status('Đã đăng nhập'); };
    const logout = async () => { click('#logout'); await wait('logout',()=>doc.querySelector('#login')); };
    const choose = file => {
      const input=get('#qr-file'), transfer=new win.DataTransfer(); transfer.items.add(file); input.files=transfer.files;
      input.dispatchEvent(new win.Event('change',{bubbles:true}));
    };
    const canvasFile = async (canvas,name) => {
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      assert(blob && blob.type==='image/png','PNG generation failed');
      return new win.File([blob],name,{type:'image/png'});
    };

    const action=async (selector,msg)=>{
      set('#reason','Bàn giao mẫu'); await sleep(30);
      click(selector);await status(msg);
    };
    await work({set,get,login,logout,click,status,choose,canvasFile,action,doc});
    assert(doc.documentElement.scrollWidth<=doc.documentElement.clientWidth,'Horizontal overflow '+path);
    frame.remove();
    }
    await page('qr',async({login,set,click,status,get,canvasFile,logout})=>{
      await login('A-M');set('#equipment','001');click('#generate');await status('Đã tạo ảnh QR');
      generated=await (await canvasFile(get('#qr-canvas'),'original.png')).arrayBuffer();await logout();
    });
    await page('life',async({login,set,click,status,action,logout,get})=>{
      await login('A-M');click('#reload');await status('Đã tải lại');
      click('[data-code="001"]');set('#member','A-NV02');await action('#assign','Đã đổi người');
      assert(get('a').getAttribute('href')==='/qr/index.html','QR link');
      set('#target','B');await action('#transfer','Đã lập đề nghị');
      await action('.cancel','Đã hủy đề nghị');
      set('#target','B');await action('#transfer','Đã lập đề nghị');await logout();
      await login('B-M');await action('.reject','Đã từ chối');await logout();
      await login('A-M');click('[data-code="001"]');set('#target','B');
      await action('#transfer','Đã lập đề nghị');await logout();
      await login('B-M');set('.request input','001');await action('.accept','Mã xe đã có');
      set('.request input','B-001');await action('.accept','Đã nhận xe');
      click('[data-code="B-001"]');
    });
    async function read(id,expected){
      await page('qr',async({login,choose,status,get,doc})=>{
        await login(id);choose(new doc.defaultView.File([generated],'original.png',{type:'image/png'}));
        await status(expected?'Đã tìm thấy thiết bị':'Không tìm thấy thiết bị');
        assert(expected?get('#lookup-result').textContent.includes(expected):!doc.querySelector('#lookup-result'),'QR scope');
      });
    }
    await read('A-M',null);await read('B-M','B-001');
    await page('life',async({login,click,action,status,get,doc})=>{
      await login('B-M');click('[data-code="B-001"]');
      await action('#retire','Đã lập đề nghị');await action('.accept','Đã thanh lý xe');
      click('#history');await status('Đã tải lịch sử');
      assert(get('#repairs')&&!doc.querySelector('#retire'),'Retired controls');
    });
    await read('B-M','Đã thanh lý');
    document.body.dataset.verdict='PASS';
  } catch(error) {
    document.body.dataset.reason=error instanceof Error?error.message:'Life journey failed';
    document.body.dataset.verdict='FAIL';
  }
})();
