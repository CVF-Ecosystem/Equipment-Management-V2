// Run against the real loopback service with the four assigned sample tickets.
(async()=>{
  const frame = document.createElement('iframe');
  frame.style.cssText = 'width:1200px;height:850px;border:0';
  frame.src = '/flow/index.html';
  document.body.append(frame);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const assert = (ok, label) => { if (!ok) throw new Error(label); };
  const find = sel => frame.contentDocument?.querySelector(sel);
  const get = sel => { const el = find(sel); assert(el, 'Missing ' + sel); return el; };
  const wait = async (label, test) => {
    const until = Date.now() + 14000;
    while (Date.now() < until) { if (test()) return; await sleep(50); }
    throw new Error(label + ' / ' + find('#status')?.textContent);
  };
  const status = text => wait(text, () => find('#status')?.textContent.includes(text));
  const click = async sel => { await wait('enabled ' + sel, () => find(sel) && !get(sel).disabled); get(sel).click(); };
  const layout = () => {
    const root = frame.contentDocument.documentElement;
    assert(root.scrollWidth <= root.clientWidth, 'Horizontal overflow ' + root.scrollWidth);
  };
  try {
    await wait('load', () => find('#login'));
    const win = frame.contentWindow;
    const set = (sel, value) => {
      const el = get(sel);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
      el.dispatchEvent(new win.Event(el.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
    };
    const login = async name => {
      set('#site', 'A'); set('#username', name); set('#password', accounts[name]);
      await click('#login'); await status('Đã đăng nhập'); layout();
    };
    const logout = async () => {
      await click('#logout'); await wait('logout', () => find('#login'));
      assert(!find('[data-ticket],#journal-text,[data-batch-result],#summary') && !get('#password').value, 'Session residue');
    };
    const rows = () => Array.from(frame.contentDocument.querySelectorAll('[data-ticket]'));
    const row = description => {
      const item = rows().find(el => el.textContent.includes(description));
      assert(item, 'Missing ticket ' + description); return item;
    };
    const choose = async description => {
      const id = row(description).dataset.ticket;
      await click('[data-batch-select="' + id + '"]');
      await wait('batch input',()=>find('[data-batch-work="'+id+'"]'));
      set('[data-batch-work="' + id + '"]', 'Hoàn thành ' + description);
      return id;
    };
    await login('A-M');
    assert(rows().length === 5, 'Manager must see five tickets');
    await click('#filter-open');
    assert(rows().length === 5 && get('#summary').textContent.includes('5'), 'Backlog or totals');
    await wait('oldest first',()=>rows().map(el=>el.querySelector('small').textContent).join('|')==='Việc 1|Việc 2|Việc 3|Việc 4|Chờ giao');
    await click('#filter-all');
    assert(rows().length === 5, 'All tickets');
    row('Việc 1').click();
    await click('#history'); await status('Đã tải lịch sử');
    assert(get('#repairs').querySelectorAll('p').length === 5, 'Manager history');
    layout(); await logout();
    frame.style.width = '390px'; await sleep(100);
    let bearer = '';
    const original = win.fetch;
    let journalAttempts = [], closeAttempts = [];
    let dropClose = true;
    win.fetch = async (...args) => {
      const path = new URL(args[0], win.location.href).pathname;
      if (path === '/v2/workshop') bearer = new Headers(args[1]?.headers).get('Authorization') || '';
      const response = await original.apply(win, args);
      if (path === '/v2/journal' && response.ok) {
        journalAttempts.push(response.status);
        if (journalAttempts.length === 1) { await response.arrayBuffer(); throw new win.TypeError('Response lost'); }
      }
      if (/^\/v1\/repairs\/[^/]+\/close$/.test(path) && response.ok) {
        closeAttempts.push({path, status:response.status});
        if (dropClose) { dropClose = false; await response.arrayBuffer(); throw new win.TypeError('Response lost'); }
      }
      return response;
    };
    try {
      await login('A-NV03');
      assert(rows().length === 4 && !rows().some(el => el.textContent.includes('Chờ giao')), 'Tech visibility');
      await click('#filter-open'); assert(rows().length === 4, 'Tech backlog');
      row('Việc 1').click();
      await wait('show journal',()=>find('#journal-text'));
      set('#journal-text','Bản nháp riêng');
      row('Việc 2').click();
      await wait('clear prior draft',()=>get('#journal-text').value==='');
      row('Việc 1').click();await sleep(50);
      set('#journal-text', 'Kiểm tra ban đầu'); await click('#journal-save');
      await wait('lost journal response', () => journalAttempts.length === 1 && /Gửi lại/.test(get('#journal-save').textContent) && !get('#journal-save').disabled);
      assert(get('#journal-text').value === 'Kiểm tra ban đầu', 'Journal draft lost');
      await click('#journal-save'); await status('Đã lưu nhật ký');
      assert(journalAttempts.join(',') === '201,200', 'Journal replay status');
      assert(frame.contentDocument.body.textContent.includes('Kiểm tra ban đầu'), 'Missing note');
      const one = await choose('Việc 1'), two = await choose('Việc 2');
      await click('#batch-close');
      await wait('partial batch', () => !get('#batch-close').disabled && /Gửi lại/.test(get('#batch-close').textContent));
      assert(get('[data-batch-result="' + one + '"]').textContent.includes('Chưa rõ'), 'Missing unknown result');
      assert(get('[data-batch-result="' + two + '"]').textContent.includes('Đã hoàn thành'), 'Missing successful result');
      await click('#batch-close'); await status('Đã xử lý các phiếu');
      assert(closeAttempts.filter(x => x.path.includes(one)).map(x => x.status).join(',') === '201,200' ||
        closeAttempts.filter(x => x.path.includes(one)).map(x => x.status).join(',') === '200,200', 'Close replay');
      assert(closeAttempts.filter(x => x.path.includes(two)).length === 1, 'Successful close resent');
      const three = await choose('Việc 3'), four = await choose('Việc 4');
      const session=await original.call(win,'/v2/login',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({site:'A',username:'A-NV03',password:accounts['A-NV03']})});
      const peer='Bearer '+(await session.json()).token;
      assert(session.ok && bearer && peer!==bearer, 'Missing second session');
      const concurrent = await original.call(win, '/v1/repairs/' + encodeURIComponent(three) + '/close', {
        method:'POST', headers:{Authorization:peer,'Content-Type':'application/json','Idempotency-Key':win.crypto.randomUUID()},
        body:JSON.stringify({version:2,work:'Hoàn thành từ phiên đồng thời'})
      });
      assert(concurrent.ok, 'Concurrent close failed ' + concurrent.status);
      await click('#batch-close');
      await wait('conflict outcome',()=>find('[data-batch-result="'+four+'"]')?.textContent.includes('Đã hoàn thành')&&!get('#filter-all').disabled);
      assert(/thay đổi|trạng thái/i.test(get('[data-batch-result="' + three + '"]').textContent), 'Missing conflict');
      assert(get('[data-batch-result="' + four + '"]').textContent.includes('Đã hoàn thành'), 'Independent close failed');
      assert(rows().length===0&&get('.count').textContent.trim()==='0'&&!find('#history'),'Stale filtered count or detail');
      await click('#filter-all');
      await wait('show closed',()=>rows().length===4);row('Việc 1').click(); await click('#history'); await status('Đã tải lịch sử');
      assert(get('#repairs').querySelectorAll('p').length === 4, 'Tech history');
      await click('#filter-open');
      await wait('hide closed detail',()=>!find('#history')&&!find('#repairs')&&!rows().length);
      layout(); await logout();
      await login('A-M');await click('#filter-open');
      await wait('remaining backlog',()=>rows().length===1&&get('.count').textContent.trim()==='1');
      assert(row('Chờ giao')&&Array.from(get('#summary').querySelectorAll('strong'),el=>Number(el.textContent)).join(',')==='1,4,2','Dashboard changed with filter');
      await logout();
    } finally { win.fetch = original; }
    document.body.dataset.verdict = 'PASS';
  } catch (e) {
    document.body.dataset.reason = e.message;
    document.body.dataset.verdict = 'FAIL';
  } finally { frame.remove(); }
})();
