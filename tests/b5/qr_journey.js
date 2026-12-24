// Browser C09 journey using synthetic accounts supplied in memory by the probe.
(async () => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  // Chrome's virtual clock stops for a request but not while a picture is decoded, so without one
  // the time limit can pass before the picture is ready.
  const realTime = () => fetch('/qr/index.html', {cache: 'no-store'});
  const wait = async (label, predicate) => {
    const end = Date.now() + 20000;
    while (Date.now() < end) { const result = predicate(); if (result) return result; await realTime(); await sleep(10); }
    throw new Error(`Timed out: ${label}`);
  };
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  try {
    const frame = document.createElement('iframe');
    frame.title = 'B5 QR'; frame.src = '/qr/index.html'; frame.style.cssText = 'width:1280px;height:900px;border:0';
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
    const status = message => wait(message, () => get('#status').textContent.includes(message));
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
    await login('A-M'); set('#equipment','X');
    let locked=false;
    const observer=new win.MutationObserver(()=>{locked ||= get('#equipment').disabled;});
    observer.observe(get('#equipment'),{attributes:true,attributeFilter:['disabled']});
    click('#generate'); await status('Đã tạo ảnh QR');
    observer.disconnect();
    assert(locked && !get('#equipment').disabled,'Equipment must be locked while generating');
    const generated=await canvasFile(get('#qr-canvas'),'generated.png');
    assert(get('#download').href===get('#qr-canvas').toDataURL('image/png'),'Download link is stale');
    set('#equipment','X2');
    await wait('clear previous label',()=>get('#qr-canvas').hidden && !doc.querySelector('#download'));
    set('#equipment','X');
    assert(get('#qr-canvas').hidden && !doc.querySelector('#download'),'Previous label reappeared');
    const small=doc.createElement('canvas'); small.width=63; small.height=64;
    choose(await canvasFile(small,'small.png')); await status('Kích thước ảnh');
    choose(new win.File([new Uint8Array(524289)],'huge.png',{type:'image/png'})); await status('dung lượng');
    const bytes=new Uint8Array(await generated.arrayBuffer());
    const animated=new win.File([bytes.slice(0,33),new Uint8Array([0,0,0,0,97,99,84,76,0,0,0,0]),bytes.slice(33)],'animation.png',{type:'image/png'});
    choose(animated); await status('PNG tĩnh');
    choose(generated); await status('Đã tìm thấy thiết bị');
    assert(get('#lookup-result').textContent.includes('XN-01'),'Generated PNG did not resolve expected equipment');
    const blank=doc.createElement('canvas'); blank.width=128; blank.height=128;
    const ctx=blank.getContext('2d'); ctx.fillStyle='white'; ctx.fillRect(0,0,128,128);
    choose(await canvasFile(blank,'blank.png')); await status('Không nhận diện được');
    assert(!doc.querySelector('#lookup-result'),'Invalid image kept previous lookup result');
    await logout(); await login('A-O'); choose(generated); await status('Đã tìm thấy thiết bị');
    assert(get('#lookup-result').textContent.includes('XN-01'),'Authorized operator lookup failed');
    assert(!doc.querySelector('#generate'),'Operator can access QR generation');
    await logout(); await login('B-M'); choose(generated); await status('Không tìm thấy thiết bị');
    assert(!doc.querySelector('#lookup-result'),'Cross-site result was visible');
    await logout(); await login('A-D');
    assert(!doc.querySelector('#qr-file,#generate'),'Account administrator can access equipment UI');
    await logout();
    document.body.dataset.verdict='PASS';
  } catch(error) {
    document.body.dataset.reason=error instanceof Error?error.message:'QR journey failed';
    document.body.dataset.verdict='FAIL';
  }
})();
