// V01 to V04 on screen, in a real Chrome against the running application and PostgreSQL.
// node --test tests/b6/guide_ui.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {openBrowser, until} from './browser.mjs';
import {accounts, database, destroy, startApp, trial} from './lib.mjs';

let names, app, page, db, passwords;
const ticket = {}, schedule = {}, request = {}, vehicle = {};

// ---------------------------------------------------------------- other people, through the server

async function send(path, token, body) {
  const response = await fetch(names.base + path, {method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: {'Content-Type': 'application/json', ...(token && {Authorization: 'Bearer ' + token}),
      ...(body && {'Idempotency-Key': randomBytes(12).toString('hex')})}});
  const value = await response.json();
  assert.ok(response.ok, `${path}: ${response.status} ${JSON.stringify(value)}`);
  return value;
}
const signedIn = async member =>
  (await send('v2/login', '', {site: member[0], username: member, password: passwords[member]})).token;
const rows = async (text, values) => (await db.query(text, values)).rows;
const version = async id => (await rows('SELECT version FROM repair WHERE id = $1', [id]))[0].version;

async function prepare() {
  for (const row of await rows('SELECT code, id FROM equipment')) vehicle[row.code] = row.id;
  // Two people with one name, told apart only by their codes.
  await db.query(`INSERT INTO employee(site, id, member_id, role, display_name) VALUES
    ('A', 'NV40', 'A-NV40', 'OPERATOR', 'Trùng Tên'), ('A', 'NV41', 'A-NV41', 'OPERATOR', 'Trùng Tên')`);
  await db.query(`UPDATE employee SET display_name = 'Quản lý mẫu' WHERE member_id = 'A-M' AND display_name IS NULL`);
  const admin = await signedIn('A-D'), manager = await signedIn('A-M'), driver = await signedIn('A-NV11'),
    mechanic = await signedIn('A-NV13'), otherSite = await signedIn('B-M');
  for (const code of ['NV40', 'NV41']) {
    passwords['A-' + code] = 'mat-khau-' + code;
    await send('v2/accounts', admin, {employee: code, username: 'A-' + code, password: passwords['A-' + code]});
  }
  const report = async (code, description) =>
    (await send('v1/repairs', driver, {equipmentId: vehicle[code], description, attachmentIds: []})).id;
  const assign = async id => send(`v1/repairs/${id}/assign`, manager, {version: await version(id), assignee: 'A-NV13'});
  const plan = async (code, description) => (await send('v2/plan', manager,
    {action: 'CREATE', equipment: vehicle[code], description, dueMs: Date.now() + 86_400_000, reason: 'Lịch'})).id;

  ticket.waiting = await report('XN-11', 'Đèn lùi không sáng, cần xem sớm');
  ticket.working = await report('XN-12', 'Phanh kêu khi dừng xe');
  await assign(ticket.working);
  await send('v2/journal', mechanic, {repairId: ticket.working, text: 'Đã xem phanh'});
  ticket.late = await plan('XN-13', 'Thay lọc dầu theo lịch');
  await assign(ticket.late);
  // Its deadline is moved into the past; the server refuses to create one there.
  await db.query('UPDATE repair_plan SET base_due_ms = $1 WHERE repair_id = $2',
    [Date.parse('2026-01-05T08:30:00+07:00'), ticket.late]);
  const cycle = async (code, system, fields) => (await send('v2/cycle', manager, {action: 'CREATE', equipment: vehicle[code],
    system, kind: 'SERVICE', job: 'Kiểm tra định kỳ', completed: '2026-01-01', completedMeter: null, currentMeter: null,
    months: null, hours: null, reason: 'Theo sổ tay', ...fields})).id;
  schedule.due = await cycle('XN-11', 'PHANH', {months: 1});
  schedule.soon = await cycle('XN-12', 'THỦY LỰC', {hours: 100, completedMeter: 10, currentMeter: 105});
  schedule.confirm = await cycle('XN-13', 'ĐIỆN', {hours: 250});
  await send('v2/batch', manager, {action: 'SAVE', revision: 0, reason: 'Mẫu đầu', group: 'NHOM-NANG', system: 'LỐP',
    kind: 'SERVICE', job: 'Thay lốp', months: 6, hours: null});
  await send('v2/cycle', manager, {action: 'LINK', id: schedule.confirm, revision: 1, repairId: ticket.late, reason: 'Gắn phiếu'});
  // A deadline history of an older system that cannot be read, so it is sent for checking.
  ticket.review = await plan('XN-12', 'Kiểm tra theo hạn cũ');
  await assign(ticket.review);
  await send('v2/plan', manager, {action: 'EXTEND', id: ticket.review, revision: 1, dueMs: Date.now() + 172_800_000, reason: 'Gia hạn'});
  await db.query(`UPDATE repair_plan_event SET extension_id = NULL WHERE repair_id = $1 AND action = 'EXTEND'`, [ticket.review]);
  const propose = async (token, code, kind, target) => {
    const asset = (await send('v2/life', token)).assets.find(a => a.code === code);
    return (await send('v2/life/propose', token, {equipment: asset.id, version: asset.version, kind, target, reason: 'Đề nghị'})).id;
  };
  request.retire = await propose(manager, 'XN-12', 'RETIRE', null);
  request.in = await propose(otherSite, 'XN-21', 'TRANSFER', 'A');
  request.out = await propose(manager, 'XN-13', 'TRANSFER', 'B');
}

// ---------------------------------------------------------------- the browser

before(async () => {
  names = await trial('guideui');
  app = await startApp(names);
  passwords = accounts(names).passwords;
  db = await database(names);
  await prepare();
  page = await openBrowser();
  await page.send('Network.enable');
  await page.goto(names.base);
}, {timeout: 300_000});

after(async () => {
  await page?.close();
  await db?.end();
  if (names) await destroy(names, app);
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const quote = JSON.stringify;

async function signIn(member) {
  await page.wait(`!!document.querySelector('#login')`, 'the sign-in screen');
  await page.fill('#site', member[0]);
  await page.fill('#username', member);
  await page.fill('#password', passwords[member]);
  await page.click('#login');
  await page.wait(`document.querySelector('#app-user')?.innerText.startsWith(${quote(member + ' ')})`, member + ' signed in');
}
const loaded = () => page.wait(`!document.querySelector('.app-page')?.innerText.includes('Đang tải')`, 'the page to load');
async function open(menu) {
  await page.click(`[data-menu="${menu}"]`);
  await page.wait(`!!document.querySelector('[data-menu="${menu}"][aria-current]')`, menu);
  await loaded();
}
async function signOut() {
  await page.click('#app-logout');
  await page.wait(`!!document.querySelector('#login')`, 'the sign-in screen');
}
async function key(name) {
  const event = {key: name, code: name, windowsVirtualKeyCode: 13};
  await page.send('Input.dispatchKeyEvent', {type: 'keyDown', ...event, text: '\r', unmodifiedText: '\r'});
  await page.send('Input.dispatchKeyEvent', {type: 'keyUp', ...event});
}
const options = select => page.evaluate(`[...document.querySelectorAll('${select} option')].map(o => o.textContent.trim())`);
const chosen = select => page.evaluate(`document.querySelector('${select}').selectedOptions[0].textContent.trim()`);
async function pick(select, label) {
  const value = await page.wait(`[...document.querySelectorAll('${select} option')]
    .find(o => o.textContent.trim() === ${quote(label)})?.value`, label + ' in ' + select);
  await page.fill(select, value);
}
// The top of the element is on screen, below the message that stays at the top, and not far down.
const inView = selector => page.wait(`(() => { const e = document.querySelector(${quote(selector)}); if (!e) return false;
  const r = e.getBoundingClientRect(), bar = document.querySelector('#status').getBoundingClientRect();
  return r.top >= 0 && r.top >= bar.bottom - 1 && r.top < innerHeight / 2; })()`, selector + ' in view');

async function screen(name) {
  for (const width of [390, 1200]) {
    await page.viewport(width);
    await page.evaluate(`new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))`);
    if (process.env.SHOTS) await page.screenshot(join(process.env.SHOTS, `${name}-${width}.png`));
    assert.deepEqual(await page.audit(), [], `${name} at ${width} px`);
  }
}

// Stops matching requests until the test lets them go.
async function hold(patterns, answer = () => 'keep') {
  const held = [];
  page.on('Fetch.requestPaused', async paused => {
    const what = answer(paused);
    const go = paused.responseStatusCode ? 'Fetch.continueResponse' : 'Fetch.continueRequest';
    if (what === 'pass') return page.send(go, {requestId: paused.requestId});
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

// ---------------------------------------------------------------- V04

const GROUPS = ['waiting', 'working', 'overdue', 'review', 'due', 'soon', 'confirm', 'approve', 'sent', 'reconcile'];
const tiles = () => page.evaluate(`Object.fromEntries([...document.querySelectorAll('[data-group]')]
  .map(b => [b.dataset.group, Number(b.querySelector('strong').innerText)]))`);
const fresh = () => page.wait(`document.querySelector('main[data-loading="false"] [data-group]') !== null`, 'the figures');
const list = async group => {
  await page.wait(`(() => { const b = document.querySelector('[data-group="${group}"]');
    if (!b) return false; if (b.getAttribute('aria-expanded') !== 'true') b.click(); return true; })()`, 'the tile ' + group);
  await page.wait(`!!document.querySelector('[data-list="${group}"]')`, 'the list ' + group);
};
const listed = group => page.evaluate(`[...document.querySelectorAll('[data-list="${group}"] [data-row]')].map(b => b.dataset.row)`);

step('V04: the manager arrives at the figures, and each number opens exactly its own list', async () => {
  await signIn('A-M');
  await fresh();
  assert.equal(await page.has('[data-menu="overview"][aria-current]'), true);
  const figures = await tiles();
  assert.deepEqual(figures, {waiting: 1, working: 3, overdue: 1, review: 1, due: 1, soon: 1, confirm: 1, approve: 2, sent: 1,
    reconcile: 0});
  assert.deepEqual(Object.keys(figures), GROUPS);
  for (const group of GROUPS) {
    await list(group);
    assert.equal((await listed(group)).length, figures[group], group);
  }
  await list('confirm');
  assert.ok((await page.text('[data-list="confirm"]')).includes('Đã gắn phiếu sửa chữa đang mở'));
  await list('working');
  const text = await page.text('[data-list="working"]');
  for (const part of ['XN-12 · Phanh kêu khi dừng xe', 'Người làm: Thợ sửa mẫu 13 (A-NV13)']) assert.ok(text.includes(part), part);
  assert.ok((await page.text('[data-list="working"]')).includes('Hạn: 08:30:00 05/01/2026'), 'the deadline in Vietnam time');
  const all = await page.text('.app-page');
  for (const id of [...Object.values(ticket), ...Object.values(schedule), ...Object.values(request)]) assert.ok(!all.includes(id), 'no ids');
  for (const part of ['30 ngày', '10%', 'đang dùng thử', 'không cộng các số', 'giờ Việt Nam']) assert.ok(all.includes(part), part);
  await screen('tong-quan-dang-xu-ly');
  await list('soon');
  await screen('tong-quan-sap-den-han');
});

step('V04: a row leads to exactly that item, in sight, and the menu keeps no selection', async () => {
  const back = async () => { await open('overview'); await fresh(); };
  async function follow(group, id, width = 390) {
    await back();
    await page.viewport(width);
    await list(group);
    await page.evaluate('window.scrollTo(0, 0)');
    await page.click(`[data-list="${group}"] [data-row="${id}"]`);
    await loaded();
  }
  await follow('waiting', ticket.waiting);
  await page.wait(`document.querySelector('.ticket.selected')?.dataset.ticket === ${quote(ticket.waiting)}`, 'the ticket');
  assert.equal(await page.has('[data-menu="flow"][aria-current]'), true);
  assert.ok((await page.text('.detail')).includes('Đèn lùi không sáng'));
  await inView('.detail');
  await screen('tu-tong-quan-den-phieu');

  await follow('working', ticket.working);
  await page.wait(`document.querySelector('.ticket.selected')?.dataset.ticket === ${quote(ticket.working)}`, 'the ticket in hand');
  assert.equal(await page.has('[data-menu="flow"][aria-current]'), true);
  await inView('.detail');

  await follow('review', ticket.review);
  await page.wait(`document.querySelector('.ticket.selected')?.dataset.ticket === ${quote(ticket.review)}`, 'the ticket to check');
  assert.equal(await page.has('[data-menu="plan"][aria-current]'), true);
  await page.see('Cần đối soát', '#current-due');
  await inView('.detail');

  await follow('sent', request.out);
  await page.wait(`document.querySelector('.request.selected')?.dataset.requestId === ${quote(request.out)}`, 'the sent request');
  await inView(`[data-request-id="${request.out}"]`);

  await follow('overdue', ticket.late);
  await page.wait(`document.querySelector('.ticket.selected')?.dataset.ticket === ${quote(ticket.late)}`, 'the planned ticket');
  assert.equal(await page.has('[data-menu="plan"][aria-current]'), true);
  await inView('.detail');

  for (const group of ['due', 'soon', 'confirm']) {
    await follow(group, schedule[group]);
    await page.wait(`document.querySelector('[data-cycle].selected')?.dataset.cycle === ${quote(schedule[group])}`, 'the schedule');
    assert.equal(await page.has('[data-menu="cycle"][aria-current]'), true);
    await inView('.detail');
  }

  await follow('approve', request.in);
  await page.wait(`document.querySelector('.request.selected')?.dataset.requestId === ${quote(request.in)}`, 'the request');
  await inView(`[data-request-id="${request.in}"]`);
  assert.equal(await page.evaluate(`document.querySelectorAll('.request.selected, .asset.selected').length`), 1);
  assert.equal(await page.has('#member-label'), false, 'no other vehicle is picked');
  await screen('tu-tong-quan-den-de-nghi');

  // The buttons of a request stay off until a reason is typed at the top of the page: that is said.
  await page.see('Nhập lý do ở đầu trang', '#status');

  // On a computer the item is brought into view as well.
  for (const [group, id, place] of [['waiting', ticket.waiting, '.detail'], ['overdue', ticket.late, '.detail'],
    ['due', schedule.due, '.detail'], ['approve', request.in, `[data-request-id="${request.in}"]`]]) {
    await follow(group, id, 1200);
    await page.wait(`document.activeElement?.matches(${quote(place)})`, group + ' to take the focus');
    await page.wait(`(() => { const r = document.querySelector(${quote(place)}).getBoundingClientRect(),
      bar = document.querySelector('#status').getBoundingClientRect();
      return r.top >= bar.bottom - 1 && r.top < innerHeight - 100; })()`, group + ' in view at 1200 px');
  }

  // Opening from the menu keeps nothing that was chosen.
  for (const [menu, selected] of [['flow', '.ticket.selected'], ['plan', '.ticket.selected'], ['cycle', '[data-cycle].selected'],
    ['life', '.request.selected']]) {
    await follow(menu === 'life' ? 'approve' : menu === 'cycle' ? 'due' : menu === 'plan' ? 'overdue' : 'waiting',
      menu === 'life' ? request.in : menu === 'cycle' ? schedule.due : menu === 'plan' ? ticket.late : ticket.waiting);
    await open('overview');
    await open(menu);
    assert.equal(await page.has(selected), false, menu);
  }
});

step('V04: an item that is gone is said to be gone, and nothing else is selected', async () => {
  await open('overview');
  await fresh();
  await list('approve');
  await send('v2/life/decide', await signedIn('A-M'), {id: request.in, action: 'REJECT', reason: 'Không nhận'});
  await page.click(`[data-row="${request.in}"]`);
  await page.see('Đề nghị này không còn chờ xử lý', '#status');
  assert.equal(await page.evaluate(`document.querySelectorAll('.request.selected, .asset.selected').length`), 0);
  assert.equal(await page.has('#member-label'), false);
});

step('V04: the figures are read again when asked for, and never replaced by older ones', async () => {
  const another = async description => send('v1/repairs', await signedIn('A-NV11'),
    {equipmentId: vehicle['XN-11'], description, attachmentIds: []});
  const waiting = count => page.wait(`document.querySelector('main[data-loading="false"] [data-group="waiting"] strong')
    ?.innerText === '${count}'`, count + ' waiting');
  await open('overview');
  await waiting(1);
  // Returning to the window.
  await another('Báo thêm một');
  await page.evaluate(`window.dispatchEvent(new Event('focus'))`);
  await waiting(2);
  // Pressing the menu entry again.
  await another('Báo thêm hai');
  await page.click('[data-menu="overview"]');
  await waiting(3);
  // An answer that arrives after a newer one is dropped.
  let first = true;
  const net = await hold([{urlPattern: '*/v2/overview', requestStage: 'Response'}], () => (first ? (first = false, 'keep') : 'pass'));
  await page.click('#reload');
  const old = await net.next();
  await another('Báo thêm ba');
  await page.click('#reload');
  await waiting(4);
  await net.release(old);
  await page.evaluate(`fetch('/health/live').then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))`);
  assert.equal((await tiles()).waiting, 4);
  await net.end();
  // A later read that fails keeps the old figures and says that they are old.
  const down = await hold([{urlPattern: '*/v2/overview'}], () => 'fail');
  await page.click('#reload');
  await page.see('Đây là số liệu cũ lúc', '#status');
  assert.equal((await tiles()).waiting, 4);
  await screen('tong-quan-so-lieu-cu');
  // A first read that fails shows no figure at all.
  await page.click('[data-menu="flow"]');
  await page.click('[data-menu="overview"]');
  await page.see('Không tải được số liệu', '#status');
  assert.equal(await page.has('[data-group]'), false);
  await down.end();
  await page.click('#reload');
  await waiting(4);
});

step('V04: the figures and their rows are reached and opened with the keyboard alone', async () => {
  const press = async (key, keyCode, text) => {
    await page.send('Input.dispatchKeyEvent', {type: text ? 'keyDown' : 'rawKeyDown', key, code: key,
      windowsVirtualKeyCode: keyCode, ...(text && {text, unmodifiedText: text})});
    await page.send('Input.dispatchKeyEvent', {type: 'keyUp', key, code: key, windowsVirtualKeyCode: keyCode});
  };
  const tabTo = async selector => {
    for (let presses = 0; presses < 60; presses++) {
      if (await page.evaluate(`document.activeElement?.matches(${quote(selector)}) ?? false`)) return;
      await press('Tab', 9);
    }
    assert.fail('the keyboard does not reach ' + selector);
  };
  await page.viewport(1200);
  await open('overview');
  await page.click('#reload');
  await fresh();
  await page.evaluate(`document.querySelector('[data-list]') && document.querySelector('[data-group][aria-expanded="true"]').click()`);
  await tabTo('[data-group="waiting"]');
  await press('Enter', 13, '\r');
  await tabTo(`[data-row="${ticket.waiting}"]`);
  await press('Enter', 13, '\r');
  await page.wait(`document.querySelector('.ticket.selected')?.dataset.ticket === ${quote(ticket.waiting)}`, 'the ticket');
  await page.wait(`document.activeElement?.classList.contains('detail')`, 'the details to take the focus');
  await tabTo('#technician');
});

// ---------------------------------------------------------------- V02

step('V02: every manager page writes a person as name and code', async () => {
  const mechanic = 'Thợ sửa mẫu 13 (A-NV13)';
  await open('flow');
  await page.click(`[data-ticket="${ticket.working}"]`);
  await page.see(mechanic, '.detail .facts');
  await page.see(mechanic, '.journal');
  assert.ok((await options('#reassignee')).includes('Thợ sửa mẫu 14 (A-NV14)'));
  await page.click('#history');
  await page.see('Phân công · Quản lý mẫu (A-M)', '#repairs');
  await screen('ten-dieu-phoi');
  await page.click(`[data-ticket="${ticket.waiting}"]`);
  assert.deepEqual(await options('#technician'), ['Chọn kỹ thuật viên', mechanic, 'Thợ sửa mẫu 14 (A-NV14)']);

  await open('plan');
  await page.click(`[data-ticket="${ticket.late}"]`);
  await page.see(mechanic, '.detail .facts');
  await page.see('Quản lý mẫu (A-M) · Lần 1', '#history');

  await open('cycle');
  await page.click(`[data-cycle="${schedule.due}"]`);
  await page.see('Quản lý mẫu (A-M) · Lần 1', '#history');

  await open('batch');
  await page.click('[data-template]');
  await page.see('Lần 1 · Quản lý mẫu (A-M)', '#history');

  await open('life');
  await page.click('[data-code="XN-11"]');
  await page.see('Phụ trách: Lái xe mẫu 11 (A-NV11)', '#member-label');
  await page.see('Quản lý mẫu (A-M) · Đề nghị thanh lý', '.app-page');
});

// ---------------------------------------------------------------- V01

step('V01: the vehicle holder is chosen by name, and a choice gone stale changes nothing', async () => {
  await open('life');
  await page.click('[data-code="XN-11"]');
  const offered = await options('#member');
  assert.equal(offered[0], 'Chọn người vận hành');
  assert.deepEqual(offered.slice(1), ['Lái xe mẫu 11 (A-NV11)', 'Lái xe mẫu 12 (A-NV12)', 'Trùng Tên (A-NV40)', 'Trùng Tên (A-NV41)']);
  assert.equal(await chosen('#member'), 'Chọn người vận hành');
  await pick('#member', 'Trùng Tên (A-NV41)');
  await page.fill('#reason', 'Đổi ca');
  const admin = await signedIn('A-D');
  await send('v2/accounts/A-NV41/lock', admin, {});
  await page.click('#assign');
  await page.see('Người đã chọn không còn nhận xe được. Chưa đổi người phụ trách', '#status');
  assert.equal(await chosen('#member'), 'Chọn người vận hành');
  assert.equal(await page.evaluate(`document.querySelector('#reason').value`), 'Đổi ca');
  assert.ok(!(await options('#member')).includes('Trùng Tên (A-NV41)'));
  const holders = () => rows(`SELECT e.member_id AS member FROM catalog_assignment a
    JOIN employee e ON (e.site, e.id) = (a.site, a.employee)
    WHERE a.site = 'A' AND a.equipment = $1 AND a.cancelled_ms IS NULL AND a.starts_ms <= $2 AND a.ends_ms > $2`,
  [vehicle['XN-11'], Date.now()]);
  assert.deepEqual(await holders(), [{member: 'A-NV11'}]);
  await pick('#member', 'Trùng Tên (A-NV40)');
  await page.click('#assign');
  await page.see('Đã đổi người phụ trách', '#status');
  await page.see('Phụ trách: Trùng Tên (A-NV40)', '#member-label');
  assert.deepEqual(await holders(), [{member: 'A-NV40'}]);
  await screen('doi-nguoi-phu-trach');
  await signOut();
});

step('V01: accounts are created and changed by choosing a person', async () => {
  await db.query(`INSERT INTO employee(site, id, member_id, role, display_name)
    VALUES ('A', 'NV45', 'A-NV45', 'OPERATOR', 'Người mới')`);
  await signIn('A-D');
  await loaded();
  assert.deepEqual(await options('#employee'), ['Chọn người', 'Người mới (NV45)']);
  const editable = await options('#account-id');
  assert.equal(editable[0], 'Chọn người');
  assert.ok(editable.includes('Trùng Tên (A-NV41) · Đang khóa'), editable.join());
  assert.ok(editable.includes('Trùng Tên (A-NV40)') && editable.includes('Lái xe mẫu 11 (A-NV11)'));
  assert.ok(!editable.some(label => label.includes('A-D)') || label.includes('A-O')), editable.join());
  assert.ok((await page.text('#accounts')).includes('Trùng Tên (A-NV40) · NV40'));
  for (const id of ['#create-account', '#rename-account', '#lock-account']) {
    assert.equal(await page.evaluate(`document.querySelector('${id}').disabled`), true, id);
  }
  // A locked account can be chosen and opened again.
  await pick('#account-id', 'Trùng Tên (A-NV41) · Đang khóa');
  await page.click('#unlock-account');
  await page.see('Đã mở khóa tài khoản', '#status');
  assert.ok((await options('#account-id')).includes('Trùng Tên (A-NV41)'));
  await screen('tai-khoan-chon-nguoi');

  // Someone who leaves after being chosen drops out of the list once it is read again. (The server's own
  // older rule still lets such an account be locked.)
  await pick('#account-id', 'Trùng Tên (A-NV41)');
  await db.query(`UPDATE employee SET active = false WHERE id = 'NV41'`);
  await page.click('#lock-account');
  await page.see('Đã khóa tài khoản', '#status');
  await page.wait(`document.querySelector('#account-id').value === ''`, 'the choice to be dropped');

  await pick('#employee', 'Người mới (NV45)');
  await page.fill('#new-username', 'nguoi-moi');
  await page.fill('#new-password', 'mat-khau-moi-1');
  await db.query(`UPDATE employee SET active = false WHERE id = 'NV45'`);
  await page.click('#create-account');
  await page.see('Chưa ghi gì. Người đã chọn không còn trong danh sách, hãy chọn lại.', '#status');
  assert.equal(await page.evaluate(`document.querySelector('#employee').value`), '');
  assert.equal(await page.evaluate(`document.querySelector('#new-username').value`), 'nguoi-moi');
  assert.deepEqual(await rows(`SELECT 1 FROM account WHERE username = 'nguoi-moi'`), []);
  assert.deepEqual(await options('#employee'), ['Chọn người']);
  await page.see('Không còn nhân viên nào chưa có tài khoản', '.app-page');
  await screen('tai-khoan-het-nguoi');
  await signOut();
});

// ---------------------------------------------------------------- V03

const grants = () => rows(`SELECT member, equipment, starts_ms::float8 AS start, ends_ms::float8 AS "end", reason,
  revoked_ms IS NOT NULL AS revoked FROM equipment_grant ORDER BY created_ms`);

step('V03: a temporary grant in Vietnam time, on a computer set to another time zone', async () => {
  await page.send('Emulation.setTimezoneOverride', {timezoneId: 'America/Los_Angeles'});
  await signIn('A-M');
  assert.notEqual(await page.evaluate('new Date().getTimezoneOffset()'), -420);
  await open('grant');
  await page.see('Người phụ trách chính của xe không đổi', '.app-page');
  assert.equal(await chosen('#grant-member'), 'Chọn người nhận');
  assert.equal(await chosen('#grant-equipment'), 'Chọn xe');
  assert.ok((await options('#grant-equipment')).includes('XN-11 · Xe nâng XN-11'));
  await pick('#grant-member', 'Lái xe mẫu 12 (A-NV12)');
  await pick('#grant-equipment', 'XN-11 · Xe nâng XN-11');
  await page.fill('#grant-reason', 'Thay ca tối');
  const disabled = () => page.evaluate(`document.querySelector('#grant').disabled`);
  await page.fill('#grant-start', '2040-03-01T08:00');
  await page.fill('#grant-end', '2040-03-01T08:00');
  await page.see('Giờ kết thúc phải sau giờ bắt đầu', '#grant-problem');
  assert.equal(await disabled(), true);
  await page.fill('#grant-start', '2020-03-01T08:00');
  await page.fill('#grant-end', '2020-03-02T08:00');
  await page.see('Giờ kết thúc đã qua', '#grant-problem');
  assert.equal(await disabled(), true);
  assert.deepEqual(await grants(), []);
  await page.fill('#grant-start', '2040-03-01T08:00');
  await page.fill('#grant-end', '2040-03-01T17:30');
  await screen('giao-xe-tam-nhap');
  await page.click('#grant');
  await page.see('Đã giao xe tạm', '#status');
  assert.deepEqual(await grants(), [{member: 'A-NV12', equipment: vehicle['XN-11'],
    start: Date.parse('2040-03-01T08:00:00+07:00'), end: Date.parse('2040-03-01T17:30:00+07:00'),
    reason: 'Thay ca tối', revoked: false}]);
  await page.see('Từ 08:00:00 01/03/2040 đến 17:30:00 01/03/2040', '#grants');
  await page.see('Sắp tới', '#grants');
  await page.send('Emulation.setTimezoneOverride', {timezoneId: ''});
});

step('V03: a lost answer is said to be unknown, and nothing is sent twice', async () => {
  const net = await hold([{urlPattern: '*/v2/grants', requestStage: 'Response'}],
    paused => (paused.request.method === 'POST' ? 'fail' : 'pass'));
  await pick('#grant-member', 'Trùng Tên (A-NV40)');
  await pick('#grant-equipment', 'XN-13 · Xe nâng XN-13');
  await page.fill('#grant-start', '2026-01-01T08:00');
  await page.fill('#grant-end', '2040-01-01T08:00');
  await page.fill('#grant-reason', 'Mất trả lời');
  await page.click('#grant');
  await page.see('Chưa nhận được trả lời khi giao xe. Danh sách đã được tải lại', '#status');
  await page.see('Lý do: Mất trả lời', '#grants');
  assert.equal((await grants()).filter(g => g.reason === 'Mất trả lời').length, 1);
  await net.end();
  // The form is still filled in, but the grant now in the list cannot be given a second time.
  const disabled = () => page.evaluate(`document.querySelector('#grant').disabled`);
  await page.see('Lượt giao này đã có trong danh sách', '#grant-problem');
  assert.equal(await disabled(), true);

  // While the list cannot be read either, the button stays off.
  const down = await hold([{urlPattern: '*/v2/grants', requestStage: 'Response'}], () => 'fail');
  await page.fill('#grant-reason', 'Không đọc được');
  assert.equal(await disabled(), false);
  await page.click('#grant');
  await page.see('chưa tải lại được danh sách', '#status');
  assert.equal(await page.evaluate(`document.querySelector('#grant').disabled`), true);
  await down.end();
  await page.click('#reload');
  await page.see('Đã tải lại', '#status');
  await page.see('Lý do: Không đọc được', '#grants');
  assert.equal((await grants()).length, 3);
});

step('V03: only upcoming and running grants can be taken back', async () => {
  await db.query(`INSERT INTO equipment_grant(site, id, member, equipment, starts_ms, ends_ms, reason, created_by, created_ms)
    VALUES ('A', $1, 'A-NV12', $2, 1000, 2000, 'Lượt cũ', 'A-M', 1)`, ['c'.repeat(32), vehicle['XN-12']]);
  await page.click('#reload');
  await page.see('Lý do: Lượt cũ', '#grants');
  const states = () => page.evaluate(`[...document.querySelectorAll('[data-grant]')]
    .map(e => [e.querySelector('.grant-state').innerText, !!e.querySelector('[data-revoke]')])`);
  // Newest first: two running, one to come, one over.
  assert.deepEqual(await states(), [['Đang hiệu lực', true], ['Đang hiệu lực', true], ['Sắp tới', true], ['Đã hết', false]]);
  await screen('giao-xe-tam-danh-sach');
  await page.evaluate(`[...document.querySelectorAll('[data-grant]')][2].querySelector('[data-revoke]').click()`);
  await page.see('Đã thu hồi.', '#status');
  assert.deepEqual((await states())[2], ['Đã thu hồi', false]);
  assert.equal((await grants()).filter(g => g.revoked).length, 1);
  await signOut();
});

step('V03: a receiver locked meanwhile gets nothing, and an empty list says what to do', async () => {
  await signIn('A-M');
  await open('grant');
  await pick('#grant-member', 'Trùng Tên (A-NV40)');
  await pick('#grant-equipment', 'XN-12 · Xe nâng XN-12');
  await page.fill('#grant-start', '2040-05-01T08:00');
  await page.fill('#grant-end', '2040-05-02T08:00');
  await page.fill('#grant-reason', 'Người đã khóa');
  const before = (await grants()).length;
  await send('v2/accounts/A-NV40/lock', await signedIn('A-D'), {});
  await page.click('#grant');
  await page.see('Chưa giao xe. Người nhận đã chọn không còn trong danh sách. Hãy chọn lại.', '#status');
  assert.equal(await chosen('#grant-member'), 'Chọn người nhận');
  assert.equal(await chosen('#grant-equipment'), 'XN-12 · Xe nâng XN-12');
  assert.equal(await page.evaluate(`document.querySelector('#grant-reason').value`), 'Người đã khóa');
  assert.equal((await grants()).length, before);
  const locked = (await rows(`UPDATE member SET active = false WHERE site = 'A' AND role = 'OPERATOR' AND active RETURNING id`))
    .map(row => row.id);
  await page.click('#reload');
  await page.see('Chưa có người vận hành nào có tài khoản đang dùng được', '.app-page');
  await screen('giao-xe-tam-khong-co-nguoi');
  await db.query(`UPDATE member SET active = true WHERE site = 'A' AND id = ANY($1)`, [locked]);
  await signOut();
});

step('V03: the driver sees a lent vehicle on reopening the report form, without signing in again', async () => {
  const manager = await signedIn('A-M');
  const lend = code => send('v2/grants', manager, {member: 'A-NV41', equipment: vehicle[code],
    startMs: Date.now() - 60_000, endMs: Date.now() + 3_600_000, reason: 'Cho mượn'});
  await db.query(`UPDATE employee SET active = true WHERE id = 'NV41'`);
  await send('v2/accounts/A-NV41/unlock', await signedIn('A-D'), {});
  await lend('XN-11');
  await signIn('A-NV41');
  const offered = () => options('#equipment'), named = code => `${code} · Xe nâng ${code}`;
  await page.wait(`document.querySelector('#equipment').innerText.includes('·')`, 'the name of the vehicle');
  assert.deepEqual(await offered(), [named('XN-11')]);
  await page.fill('#description', 'Đang gõ dở');
  await lend('XN-13');
  await open('drafts');
  await open('report');
  await page.wait(`document.querySelectorAll('#equipment option').length === 2
    && document.querySelector('#equipment').innerText.includes(${quote(named('XN-13'))})`, 'the lent vehicle');
  assert.deepEqual([await offered(), await chosen('#equipment')], [[named('XN-11'), named('XN-13')], named('XN-11')]);
  assert.equal(await page.evaluate(`document.querySelector('#description').value`), 'Đang gõ dở');
  await screen('van-hanh-xe-muon');
  // A list that cannot be read, or no network, leaves the old one.
  await lend('XN-12');
  const down = await hold([{urlPattern: '*/v1/equipment*'}], () => 'fail');
  await page.click('[data-menu="report"]');
  await open('drafts');
  await open('report');
  await page.evaluate(`fetch('/health/live').then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))`);
  assert.deepEqual(await offered(), [named('XN-11'), named('XN-13')]);
  await down.end();
  await page.send('Network.emulateNetworkConditions', {offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  await page.click('[data-menu="report"]');
  assert.deepEqual(await offered(), [named('XN-11'), named('XN-13')]);
  await page.send('Network.emulateNetworkConditions', {offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  await page.click('[data-menu="report"]');
  await page.wait(`document.querySelectorAll('#equipment option').length === 3`, 'the newest list');
  // The chosen vehicle is taken back: another one is not picked in its place.
  const mine = (await send('v2/grants', manager)).items.filter(g => g.member === 'A-NV41' && g.code === 'XN-11' && g.state === 'ACTIVE');
  for (const grant of mine) await send(`v2/grants/${grant.id}/revoke`, manager, {});
  await page.click('[data-menu="report"]');
  await page.wait(`document.querySelectorAll('#equipment option').length === 3 && document.querySelector('#equipment').value === ''`,
    'the choice to be cleared');
  assert.equal(await chosen('#equipment'), 'Chọn lại xe');
  await signOut();
});

step('V01: the manager reads the name beside the code wherever a vehicle is chosen, and the code alone without names', async () => {
  await signIn('A-M');
  const NAMED = 'XN-11 · Xe nâng XN-11';
  for (const menu of ['plan', 'cycle', 'qr']) {
    await open(menu);
    await page.wait(`[...document.querySelectorAll('#equipment option')].some(o => o.textContent.trim() === ${quote(NAMED)})`,
      'the names on ' + menu);
    // The same vehicles as the page had, each with the value it had.
    const listed = await page.evaluate(`[...document.querySelectorAll('#equipment option')].map(o => [o.value, o.textContent.trim()])`);
    const known = Object.fromEntries((await db.query(`SELECT e.id, e.code, c.name FROM equipment e
      LEFT JOIN catalog_equipment c ON (c.site, c.equipment) = (e.site, e.id) WHERE e.site = 'A' AND e.lifecycle = 'ACTIVE'`))
      .rows.map(row => [row.id, row.name ? `${row.code} · ${row.name}` : row.code]));
    assert.deepEqual(Object.fromEntries(listed), known, menu);
    await screen('ten-xe-' + menu);
  }
  await open('flow');
  await page.see(NAMED, '.asset-grid');
  let refused = 0;
  const lost = await hold([{urlPattern: '*/v2/checklist/assets'}], () => { refused++; return 'fail'; });
  await open('plan');
  await page.wait(`document.querySelectorAll('#equipment option').length > 0`, 'the vehicles');
  await until(() => refused > 0, 'the names to be asked for');
  await page.evaluate(`fetch('/health/live').then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))`);
  assert.ok((await options('#equipment')).includes('XN-11'));
  assert.ok(!(await options('#equipment')).some(text => text.includes('·')));
  await lost.end();
  await signOut();
});

step('on a phone the long menu is folded behind one button, and works with the keyboard', async () => {
  const shown = selector => page.evaluate(`!!document.querySelector(${quote(selector)})?.offsetParent`);
  const height = () => page.evaluate(`document.querySelector('.app-bar').offsetHeight`);
  const expanded = () => page.evaluate(`document.querySelector('#app-fold').getAttribute('aria-expanded')`);
  await signIn('A-M');
  await page.viewport(1200);
  assert.deepEqual([await shown('#app-fold'), await shown('[data-menu="qr"]')], [false, true]);
  await page.viewport(390);
  assert.deepEqual([await shown('#app-fold'), await shown('[data-menu="qr"]'), await expanded()], [true, false, 'false']);
  assert.equal(await page.text('#app-fold'), 'Thực đơn · Tổng quan');
  const folded = await height();
  await page.evaluate(`document.querySelector('#app-fold').focus()`);
  await key('Enter');
  await page.wait(`document.querySelector('#app-fold').getAttribute('aria-expanded') === 'true'`, 'the menu to open');
  assert.equal(await shown('[data-menu="qr"]'), true);
  assert.ok(await height() > folded + 100);
  await screen('thuc-don-mo');
  await page.viewport(390);
  await page.click('[data-menu="plan"]');
  await page.wait(`document.querySelector('#app-fold').innerText === 'Thực đơn · Kế hoạch'`, 'the page chosen');
  assert.deepEqual([await shown('[data-menu="qr"]'), await expanded(), await page.evaluate('document.activeElement.id')],
    [false, 'false', 'app-fold']);
  await screen('thuc-don-gon');
  // A figure of the overview leads to a page too, and folds the menu as well.
  await page.viewport(390);
  await page.click('#app-fold');
  await page.click('[data-menu="overview"]');
  await fresh();
  await list('waiting');
  await page.click('#app-fold');
  assert.equal(await expanded(), 'true');
  await page.click('[data-list="waiting"] [data-row]');
  await page.wait(`!document.querySelector('[data-menu="overview"][aria-current]')`, 'the page of the ticket');
  assert.deepEqual([await expanded(), await shown('[data-menu="qr"]')], ['false', false]);
  await signOut();
  // A short menu stays as it was.
  await page.viewport(390);
  await signIn('A-NV11');
  assert.deepEqual([await page.has('#app-fold'), await shown('[data-menu="checklist"]')], [false, true]);
  await signOut();
});

step('nothing on the pages failed', async () => {
  assert.deepEqual(page.errors, []);
});
