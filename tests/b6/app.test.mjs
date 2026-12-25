// S14 and S16: the one application in a real Chrome, checked against PostgreSQL and the photo files.
// node --test tests/b6/app.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {openBrowser, until} from './browser.mjs';
import {accounts, database, destroy, startApp, stopApp, trial} from './lib.mjs';

const MENUS = {
  'A-NV11': ['Báo hỏng', 'Nháp', 'Phiếu của tôi', 'Checklist'],
  'A-NV14': ['Việc của tôi', 'Nhật ký'],
  'A-M': ['Tổng quan', 'Điều phối', 'Kế hoạch', 'Lịch bảo dưỡng', 'Giờ máy', 'Báo cáo', 'Nhập theo nhóm', 'Danh mục', 'Xe',
    'Giao xe tạm', 'Mã QR'],
  'A-D': ['Tài khoản', 'Duyệt nhân viên'],
};
const FAULT = 'Phanh kêu khi dừng xe nâng ở bãi số hai, cần kiểm tra sớm';
const ENDED = 'Phiên đã hết';

let names, app, page, db, passwords, scratch, repair, pictureAddress;

before(async () => {
  names = await trial('app');
  scratch = await mkdtemp(join(tmpdir(), 'v2b6-app-'));
  app = await startApp(names);
  passwords = accounts(names).passwords;
  db = await database(names);
  page = await openBrowser();
  await page.send('Network.enable');
  await page.goto(names.base);
}, {timeout: 300_000});

after(async () => {
  await page?.close();
  await db?.end();
  if (names) await destroy(names, app);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const rows = async (text, values) => (await db.query(text, values)).rows;
const gone = () => page.wait(`!document.querySelector('.app-bar') && !!document.querySelector('#login')`, 'the sign-in screen');
// Lets everything already received by the page be handled before the screen is looked at.
const settled = () => page.evaluate(`fetch('/health/live').then(r => r.text())
  .then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))`);

async function signIn(member) {
  await gone();
  await page.fill('#site', member[0]);
  await page.fill('#username', member);
  await page.fill('#password', passwords[member]);
  await page.click('#login');
  await page.wait(`document.querySelector('#app-user')?.innerText.startsWith(${JSON.stringify(member + ' ')})`, member + ' signed in');
}
async function open(menu) {
  await page.click(`[data-menu="${menu}"]`);
  await page.wait(`!!document.querySelector('[data-menu="${menu}"][aria-current]')
    && !document.querySelector('.app-page')?.innerText.includes('Đang tải')`, menu + ' loaded');
}
async function signOut() {
  await page.click('#app-logout');
  await gone();
}
const optionValue = (select, label) => page.wait(`[...document.querySelectorAll('${select} option')]
  .find(o => o.textContent.trim() === ${JSON.stringify(label)})?.value`, label + ' in ' + select);
const pick = async (select, label) => page.fill(select, await optionValue(select, label));
const picturesShown = () => page.wait(`[...document.querySelectorAll('.photos img')].length > 0
  && [...document.querySelectorAll('.photos img')].every(i => i.naturalWidth > 0)`, 'the pictures');
const offline = down => page.send('Network.emulateNetworkConditions',
  {offline: down, latency: 0, downloadThroughput: -1, uploadThroughput: -1});

async function screen(name) {
  for (const width of [390, 1200]) {
    await page.viewport(width);
    await settled();
    if (process.env.SHOTS) await page.screenshot(join(process.env.SHOTS, `${name}-${width}.png`));
    assert.deepEqual(await page.audit(), [], `${name} at ${width} px`);
  }
}

// Stops matching requests in the browser until the test lets them go.
async function hold(patterns, answer = () => 'keep') {
  const held = [];
  page.on('Fetch.requestPaused', async paused => {
    const what = answer(paused);
    if (what === 'pass') return page.send(paused.responseStatusCode ? 'Fetch.continueResponse' : 'Fetch.continueRequest',
      {requestId: paused.requestId});
    if (what === 'fail') return page.send('Fetch.failRequest', {requestId: paused.requestId, errorReason: 'Failed'});
    held.push(paused);
  });
  await page.send('Fetch.enable', {patterns});
  return {
    next: () => until(() => held.shift(), 'a held request'),
    release: paused => page.send(paused.responseStatusCode ? 'Fetch.continueResponse' : 'Fetch.continueRequest',
      {requestId: paused.requestId}),
    end: () => page.send('Fetch.disable'),
  };
}
function answered(suffix) {
  return new Promise(resolve => page.on('Network.responseReceived', ({response}) => {
    if (new URL(response.url).pathname === suffix) resolve(response.status);
  }));
}

async function saveDraft(vehicle, description, picture) {
  await open('report');
  await pick('#equipment', vehicle);
  await page.fill('#description', description);
  if (picture) {
    await page.files('#photos', [picture]);
    await page.see('Đã có 1 ảnh', '#status');
  }
  await page.click('#save');
  await page.see('Đã lưu nháp', '#status');
  await page.wait(`!!document.querySelector('[data-menu="drafts"][aria-current]')`, 'the drafts to open');
}

step('the home page is the application and asks to sign in', async () => {
  await gone();
  assert.equal(await page.has('.app-signin'), true);
  await page.goto(names.base + 'index.html');
  assert.equal(await page.has('.app-signin'), true);
  await screen('dang-nhap');
  await page.fill('#username', 'A-M');
  await page.fill('#password', 'khong-dung-mat-khau');
  await page.click('#login');
  await page.see('Sai địa điểm, tên đăng nhập hoặc mật khẩu', '#app-status');
});

step('each role gets its own menu, and the server still refuses the rest', async () => {
  for (const [member, menu] of Object.entries(MENUS)) {
    await page.goto(names.base);
    await signIn(member);
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('[data-menu]')].map(b => b.innerText)`), menu);
    assert.equal(await page.evaluate('localStorage.length + sessionStorage.length + document.cookie.length'), 0);
    await signOut();
  }
  const session = await (await fetch(names.base + 'v2/login', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({site: 'A', username: 'A-NV11', password: passwords['A-NV11']})})).json();
  for (const path of ['v2/plan', 'v2/accounts', 'v2/workshop', 'v2/import/status']) {
    const response = await fetch(names.base + path, {headers: {Authorization: 'Bearer ' + session.token}});
    assert.equal(response.status, 403, path);
  }
});

step('S16: the operator reports a fault with a real photo, saved while offline', async () => {
  const picture = join(scratch, 'anh.jpg');
  const data = await page.evaluate(`(() => { const c = document.createElement('canvas'); c.width = 1800; c.height = 1200;
    const x = c.getContext('2d'); x.fillStyle = '#c60'; x.fillRect(0, 0, 1800, 1200); x.fillStyle = '#036';
    x.fillRect(300, 300, 900, 500); return c.toDataURL('image/jpeg', 0.9); })()`);
  await writeFile(picture, Buffer.from(data.split(',')[1], 'base64'));
  await signIn('A-NV11');
  await page.wait(`document.querySelector('#equipment')?.innerText.includes('·')`, 'the names of the vehicles');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#equipment option')].map(o => o.textContent)`),
    ['XN-11 · Xe nâng XN-11', 'XN-12 · Xe nâng XN-12']);
  await offline(true);
  await saveDraft('XN-11 · Xe nâng XN-11', FAULT, picture);
  await page.click('[data-send]');
  await page.see('Chưa rõ kết quả', '#status');
  await offline(false);
  assert.equal((await rows('SELECT 1 FROM repair')).length, 0);
  await page.click('[data-send]');
  await page.see('Đã gửi báo hỏng', '#status');
  await open('mine');
  await page.see('Chờ phân công', '#mine');
  await page.click('[data-show-photos]');
  await picturesShown();
  await screen('van-hanh-phieu-cua-toi');
  await signOut();
  repair = (await rows('SELECT id FROM repair'))[0].id;
});

step('S16: the manager assigns, then hands the ticket to another technician', async () => {
  await signIn('A-M');
  await open('flow');
  await page.click(`[data-ticket="${repair}"]`);
  await pick('#technician', 'Thợ sửa mẫu 13 (A-NV13)');
  await page.click('#assign');
  await page.see('Đã phân công', '#status');
  await pick('#reassignee', 'Thợ sửa mẫu 14 (A-NV14)');
  await page.fill('#reassign-reason', 'Người cũ nghỉ ca');
  await page.click('#reassign');
  await page.see('Đã đổi người làm', '#status');
  await signOut();
});

step('S16: the new technician writes the journal and closes the ticket', async () => {
  await signIn('A-NV13');
  await page.see('Chưa có phiếu sửa chữa', '.app-page');
  await signOut();
  await signIn('A-NV14');
  await open('journal');
  await page.click(`[data-ticket="${repair}"]`);
  assert.equal(await page.has('#close'), false);
  await page.fill('#journal-text', 'Đã tháo kiểm tra má phanh');
  await page.click('#journal-save');
  await page.see('Đã lưu nhật ký', '#status');
  await screen('ky-thuat-nhat-ky');
  await open('work');
  await page.click(`[data-ticket="${repair}"]`);
  await picturesShown();
  await page.fill('#work', 'Đã thay má phanh và chạy thử');
  await screen('ky-thuat-viec');
  await page.click('#close');
  await page.see('Đã hoàn thành', '#status');
  await signOut();
});

step('S16: the reporter sees the result', async () => {
  await signIn('A-NV11');
  await open('mine');
  await page.wait(`!!document.querySelector('[data-mine="${repair}"][data-state="CLOSED"]')`, 'the closed ticket');
  await page.see('Đã làm: Đã thay má phanh và chạy thử', '#mine');
  await signOut();
});

step('S16: the manager sees the history and the photo, matching the database and the files', async () => {
  await signIn('A-M');
  await open('flow');
  await page.click(`[data-ticket="${repair}"]`);
  await picturesShown();
  pictureAddress = await page.evaluate(`document.querySelector('.photos img').src`);
  await page.click('#history');
  await page.see('Đã tải lịch sử', '#status');
  const history = await page.text('#repairs');
  for (const part of ['Mở phiếu', 'Phân công', 'Đổi người làm', 'Người cũ nghỉ ca', 'Hoàn thành', 'Phiếu mở lúc']) {
    assert.ok(history.includes(part), part);
  }
  assert.ok(!history.includes(repair), 'the server identifier is not shown');
  await screen('quan-ly-dieu-phoi');

  assert.deepEqual(await rows(`SELECT e.code, r.reporter, r.assignee, r.state, r.description, r.work, r.version
    FROM repair r JOIN equipment e ON (e.site, e.id) = (r.site, r.equipment)`),
  [{code: 'XN-11', reporter: 'A-NV11', assignee: 'A-NV14', state: 'CLOSED', description: FAULT,
    work: 'Đã thay má phanh và chạy thử', version: 4}]);
  assert.deepEqual(await rows(`SELECT action, actor, previous_assignee, assignee, reason FROM event ORDER BY version`)
    .then(list => list.map(e => [e.action, e.actor])),
  [['REPORT', 'A-NV11'], ['ASSIGN', 'A-M'], ['REASSIGN', 'A-M'], ['CLOSE', 'A-NV14']]);
  assert.deepEqual(await rows(`SELECT previous_assignee, assignee, reason FROM event WHERE action = 'REASSIGN'`),
    [{previous_assignee: 'A-NV13', assignee: 'A-NV14', reason: 'Người cũ nghỉ ca'}]);
  assert.deepEqual(await rows('SELECT actor, text FROM repair_note'), [{actor: 'A-NV14', text: 'Đã tháo kiểm tra má phanh'}]);
  const photos = await rows('SELECT id, digest, repair_id FROM photo');
  assert.equal(photos.length, 1);
  assert.equal(photos[0].repair_id, repair);
  const folder = join(names.home, 'test', 'files');
  assert.deepEqual(await readdir(folder), [photos[0].id + '.jpg']);
  const stored = await readFile(join(folder, photos[0].id + '.jpg'));
  assert.equal(createHash('sha256').update(stored).digest('hex'), photos[0].digest);
  assert.deepEqual([...stored.subarray(0, 3)], [0xff, 0xd8, 0xff]);
});

step('signing out releases the pictures and clears the screen', async () => {
  const alive = () => page.evaluate(`fetch(${JSON.stringify(pictureAddress)}).then(() => true, () => false)`);
  assert.equal(await alive(), true);
  await signOut();
  assert.equal(await alive(), false);
  assert.equal(await page.evaluate(`document.querySelector('#username').value + document.querySelector('#password').value`), '');
  assert.ok(!(await page.text()).includes(FAULT));
});

step('drafts survive signing out, and another account sees nothing of them', async () => {
  await signIn('A-NV11');
  await saveDraft('XN-12 · Xe nâng XN-12', 'Nháp riêng của người thứ nhất');
  await signOut();
  await signIn('A-NV12');
  await page.wait(`document.querySelector('#equipment')?.innerText.includes('·')`, 'the names of the vehicles');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#equipment option')].map(o => o.textContent)`), ['XN-13 · Xe nâng XN-13']);
  assert.equal(await page.evaluate(`document.querySelector('#description').value`), '');
  await open('drafts');
  await page.see('Danh sách chờ (0)', '.app-page');
  await open('mine');
  await page.see('Bạn chưa gửi phiếu nào', '#mine');
  assert.ok(!(await page.text()).includes('người thứ nhất'));
  await signOut();
  await signIn('A-NV11');
  await open('drafts');
  await page.see('Nháp riêng của người thứ nhất', '.app-page');
  await screen('van-hanh-nhap');
  await open('report');
  await screen('van-hanh-bao-hong');
  await signOut();
});

step('the back and forward buttons bring back nothing of a session', async () => {
  await signIn('A-M');
  const depth = await page.evaluate('history.length');
  for (const menu of ['plan', 'cycle', 'flow']) await open(menu);
  assert.equal(await page.evaluate('history.length'), depth);
  await page.goto(names.base + 'health/live');
  await page.evaluate('history.back()');
  await gone();
  await page.evaluate('history.forward()');
  await page.wait(`location.pathname === '/health/live'`, 'forward');
  await page.evaluate('history.back()');
  await gone();
  assert.ok(!(await page.text()).includes('A-M ·'));
});

step('a sign-in ended by the server returns to the sign-in screen', async () => {
  const revoke = member => db.query('UPDATE identity_session SET revoked_ms = 1 WHERE member = $1 AND revoked_ms IS NULL', [member]);
  // Noticed by the next thing the person does.
  await signIn('A-M');
  await open('flow');
  await revoke('A-M');
  await page.click('#reload');
  await gone();
  await page.see(ENDED, '#app-status');
  // Noticed without doing anything, when the window gets attention again.
  await signIn('A-M');
  await revoke('A-M');
  await page.evaluate(`window.dispatchEvent(new Event('focus'))`);
  await gone();
  await page.see(ENDED, '#app-status');
  // Past its time limit.
  await signIn('A-D');
  await db.query(`UPDATE identity_session SET expires_ms = 1 WHERE member = 'A-D'`);
  await page.evaluate(`window.dispatchEvent(new Event('focus'))`);
  await gone();
  // The operator's saved draft is still there afterwards.
  await signIn('A-NV11');
  await open('mine');
  await page.see('Xe XN-11', '#mine');
  await revoke('A-NV11');
  await page.click('#mine-reload');
  await gone();
  await signIn('A-NV11');
  await open('drafts');
  await page.see('Nháp riêng của người thứ nhất', '.app-page');
  await signOut();
});

step('late answers of an ended session neither show in nor close the next one', async () => {
  // A list that arrives after its owner left.
  let first = true;
  const list = await hold([{urlPattern: '*/v2/workshop*', requestStage: 'Response'}],
    () => (first ? (first = false, 'keep') : 'pass'));
  await page.fill('#site', 'A');
  await page.fill('#username', 'A-M');
  await page.fill('#password', passwords['A-M']);
  await page.click('#login');
  // The manager now arrives at the overview; the list of tickets is read when its page is opened.
  await page.click('[data-menu="flow"]');
  const late = await list.next();
  await signOut();
  await signIn('A-NV13');
  await page.see('Chưa có phiếu sửa chữa', '.app-page');
  await list.release(late);
  await settled();
  assert.equal(await page.evaluate(`document.querySelector('#summary')?.innerText.trim() ?? ''`), '');
  assert.equal(await page.has('[data-ticket]'), false);
  await list.end();
  await signOut();

  // A refusal that arrives after its owner left must not sign the next person out.
  first = true;
  const mine = await hold([{urlPattern: '*/v2/my-repairs*'}], () => (first ? (first = false, 'keep') : 'pass'));
  await signIn('A-NV11');
  await page.click('[data-menu="mine"]');
  const unsent = await mine.next();
  await signOut();
  await signIn('A-NV12');
  const refusal = answered('/v2/my-repairs');
  await mine.release(unsent);
  assert.equal(await refusal, 401);
  await settled();
  assert.equal(await page.evaluate(`document.querySelector('#app-user')?.innerText.startsWith('A-NV12 ')`), true);
  await mine.end();
  await signOut();

  // The same for the pages that end the session on any refusal.
  first = true;
  const plan = await hold([{urlPattern: '*/v2/plan'}], () => (first ? (first = false, 'keep') : 'pass'));
  await signIn('A-M');
  await page.click('[data-menu="plan"]');
  const stale = await plan.next();
  await signOut();
  await signIn('A-NV14');
  const refused = answered('/v2/plan');
  await plan.release(stale);
  assert.equal(await refused, 401);
  await settled();
  assert.equal(await page.evaluate(`document.querySelector('#app-user')?.innerText.startsWith('A-NV14 ')`), true);
  await plan.end();
  await signOut();
});

step('a report still on its way stops at sign-out, even if the server never hears of the sign-out', async () => {
  const text = 'Phiếu đang gửi dở khi đăng xuất';
  await signIn('A-NV11');
  await saveDraft('XN-12 · Xe nâng XN-12', text, join(scratch, 'anh.jpg'));
  // The photo answer is held, and the sign-out request is lost on the way.
  const net = await hold([{urlPattern: '*/v2/photos', requestStage: 'Response'}, {urlPattern: '*/v2/logout'}],
    paused => (paused.request.url.endsWith('/v2/logout') ? 'fail' : 'keep'));
  const draft = `[...document.querySelectorAll('[data-draft]')].find(a => a.innerText.includes(${JSON.stringify(text)}))`;
  await page.wait(`!!${draft}`, 'the draft');
  await page.evaluate(`${draft}.querySelector('[data-send]').click()`);
  const photo = await net.next();
  await page.click('#app-logout');
  await gone();
  await page.see('Chưa xác nhận đăng xuất với máy chủ', '#app-status');
  const report = answered('/v1/repairs');
  await net.release(photo);
  assert.equal(await report, 401, 'the report must not be sent in the name of someone who signed out');
  await net.end();
  assert.equal((await rows('SELECT 1 FROM repair WHERE description = $1', [text])).length, 0);
  // The same draft goes through after signing in again, once.
  await signIn('A-NV11');
  await open('drafts');
  await page.wait(`!!${draft}`, 'the draft');
  await page.evaluate(`${draft}.querySelector('[data-send]').click()`);
  await page.see('Đã gửi báo hỏng', '#status');
  assert.equal((await rows('SELECT 1 FROM repair WHERE description = $1', [text])).length, 1);
  await signOut();
});

step('a change without an answer keeps the menu until it is sent again', async () => {
  await signIn('A-M');
  await open('flow');
  const id = (await rows(`SELECT id FROM repair WHERE state = 'REPORTED'`))[0].id;
  await page.click(`[data-ticket="${id}"]`);
  await pick('#technician', 'Thợ sửa mẫu 13 (A-NV13)');
  const net = await hold([{urlPattern: '*/v1/repairs/*/assign'}], () => 'fail');
  await page.click('#assign');
  await page.see('Chưa rõ kết quả', '#status');
  await page.wait(`document.querySelector('[data-menu="plan"]').disabled`, 'the menu to be held');
  assert.equal(await page.has('#app-held'), true);
  await screen('quan-ly-cho-gui-lai');
  await net.end();
  await page.click('#retry-action');
  await page.see('Đã phân công', '#status');
  await page.wait(`!document.querySelector('[data-menu="plan"]').disabled`, 'the menu to be free');
  await signOut();
});

step('a lost connection is said in Vietnamese, and a change on its way keeps the page', async () => {
  await signIn('A-M');
  for (const [menu, address, start] of [['flow', '*/v2/workshop', '#reload'], ['plan', '*/v2/plan', '#reload'],
    ['cycle', '*/v2/cycle', '#reload'], ['batch', '*/v2/batch', '#reload'], ['life', '*/v2/life', '#reload'],
    ['qr', '*/v2/qr', '#generate']]) {
    await open(menu);
    const net = await hold([{urlPattern: address}], () => 'fail');
    await page.click(start);
    await page.see('chưa rõ kết quả', '#status');
    assert.ok(!(await page.text('#status')).includes('fetch'), menu);
    await net.end();
  }
  // Held before it reaches the server: the menu waits for the answer.
  await open('flow');
  const id = (await rows(`SELECT id FROM repair WHERE state = 'ASSIGNED'`))[0].id;
  await page.click(`[data-ticket="${id}"]`);
  await pick('#reassignee', 'Thợ sửa mẫu 14 (A-NV14)');
  await page.fill('#reassign-reason', 'Đổi ca');
  const net = await hold([{urlPattern: '*/reassign'}]);
  await page.click('#reassign');
  const waiting = await net.next();
  await page.wait(`document.querySelector('[data-menu="plan"]').disabled`, 'the menu to be held');
  await net.release(waiting);
  await page.see('Đã đổi người làm', '#status');
  await net.end();
  await page.wait(`!document.querySelector('[data-menu="plan"]').disabled`, 'the menu to be free');
  await signOut();
});

step('on a phone the chosen ticket and the result of an action are in sight', async () => {
  await page.viewport(390);
  await signIn('A-M');
  await open('flow');
  await page.evaluate('window.scrollTo(0, 0)');
  await page.click('[data-ticket]');
  await page.wait(`(() => { const r = document.querySelector('.detail').getBoundingClientRect();
    return r.top >= 0 && r.top < innerHeight / 2; })()`, 'the details to be in view');
  assert.equal(await page.evaluate(`(() => { const r = document.querySelector('#status').getBoundingClientRect();
    return scrollY > 0 && r.top >= 0 && r.bottom <= innerHeight; })()`), true);
  await signOut();
});

step('signing out everywhere ends the other machine too, for every role, and says so only when it is true', async () => {
  const elsewhere = async member => (await (await fetch(names.base + 'v2/login', {method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({site: 'A', username: member, password: passwords[member]})})).json()).token;
  const status = async token => (await fetch(names.base + 'v2/session', {headers: {Authorization: 'Bearer ' + token}})).status;
  const other = await elsewhere('A-NV12');
  for (const member of Object.keys(MENUS)) {
    const phone = await elsewhere(member);
    await signIn(member);
    const net = await hold([{urlPattern: '*/v2/logout-all'}], () => 'fail');
    await page.click('#app-logout-all');
    await gone();
    await page.see('Chưa đăng xuất được các máy khác', '#app-status');
    await net.end();
    assert.equal(await status(phone), 200);
    await signIn(member);
    await page.click('#app-logout-all');
    await page.see('Đã đăng xuất khỏi mọi máy', '#app-status');
    assert.equal(await status(phone), 401, member);
  }
  assert.equal(await status(other), 200, 'only the same person is signed out');
});

step('every manager page works inside the application', async () => {
  await signIn('A-M');
  await open('plan');
  await pick('#equipment', 'XN-13 · Xe nâng XN-13');
  await page.fill('#description', 'Kiểm tra hệ thống làm mát');
  await page.fill('#due', '2040-01-02T08:00');
  await page.fill('#reason', 'Lịch quý');
  await page.click('#create');
  await page.see('Đã lập phiếu kế hoạch', '#status');
  await screen('quan-ly-ke-hoach');

  await open('cycle');
  await pick('#equipment', 'XN-13 · Xe nâng XN-13');
  await page.fill('#system', 'Thủy lực');
  await page.fill('#job', 'Thay dầu thủy lực');
  await page.fill('#months', '6');
  await page.fill('#completed', '2026-06-01');
  await page.fill('#reason', 'Theo sổ tay');
  await page.click('#create');
  await page.see('Đã tạo lịch', '#status');
  await screen('quan-ly-lich');

  await open('batch');
  await page.fill('#system', 'Phanh');
  await page.fill('#job', 'Bảo dưỡng phanh');
  await page.fill('#months', '3');
  await page.fill('#template-reason', 'Mẫu đầu tiên');
  await page.click('#save-template');
  await page.see('Đã lưu mẫu', '#status');
  await screen('quan-ly-theo-nhom');

  await open('import');
  await page.see('dòng đã lưu', '#counts');
  await screen('quan-ly-danh-muc');

  await open('life');
  await page.click('[data-code="XN-11"]');
  await page.click('#history');
  await page.see('Đã hoàn thành', '#repairs');
  assert.ok(!(await page.text('#repairs')).includes(repair));
  await screen('quan-ly-xe');

  await open('qr');
  await pick('#equipment', 'XN-12 · Xe nâng XN-12');
  await page.click('#generate');
  await page.see('Đã tạo ảnh QR', '#status');
  const code = join(scratch, 'qr.png');
  const data = await page.evaluate(`document.querySelector('#qr-canvas').toDataURL('image/png')`);
  await writeFile(code, Buffer.from(data.split(',')[1], 'base64'));
  await page.files('#qr-file', [code]);
  await page.see('XN-12', '#lookup-result');
  await screen('quan-ly-qr');
  await signOut();
});

step('the account administrator approves codes and sees accounts in everyday words', async () => {
  const atWork = active => db.query(`UPDATE employee SET active = $1 WHERE site = 'A' AND id = 'NV30'`, [active]);
  await signIn('A-D');
  await open('accounts');
  await page.see('A-NV11', '#accounts');
  assert.ok(!(await page.text('#accounts')).includes('Chưa hoạt động'), 'switched-off trial accounts are not listed');
  // A person with a profile and no account yet: only such a person can be chosen for a new one.
  await db.query(`INSERT INTO employee(site, id, member_id, role, display_name)
    VALUES ('A', 'NV30', 'A-NV30', 'OPERATOR', 'Lái xe mẫu 30')`);
  await open('approve');
  await open('accounts');
  await pick('#employee', 'Lái xe mẫu 30 (NV30)');
  // Changed by someone else after being chosen.
  await atWork(false);
  await page.fill('#new-username', 'thu');
  await page.fill('#new-password', 'mat-khau-thu');
  await page.click('#create-account');
  await page.see('Không tìm thấy nhân viên hoặc tài khoản này', '#status');
  await atWork(true);
  await open('approve');
  await open('accounts');
  await pick('#employee', 'Lái xe mẫu 30 (NV30)');
  await page.fill('#new-password', 'mat-khau-thu');
  await page.fill('#new-username', 'tên có dấu');
  await page.click('#create-account');
  await page.see('chỉ gồm chữ không dấu', '#status');
  await screen('quan-tri-tai-khoan');
  await open('approve');
  await page.fill('#approve-code', 'NV90');
  await page.click('#approve');
  await page.see('Đã duyệt mã', '#status');
  await page.fill('#approve-code', 'NV90');
  await page.fill('#approve-role', 'TECH');
  await page.click('#approve');
  await page.see('đã duyệt với vai trò khác', '#status');
  await screen('quan-tri-duyet');
  await signOut();
});

step('nothing on the pages failed, and stopping keeps the data', async () => {
  assert.deepEqual(page.errors, []);
  await db.end();
  db = undefined;
  const said = await stopApp(names, app);
  assert.ok(said.includes('Dữ liệu được giữ lại'), said);
});
