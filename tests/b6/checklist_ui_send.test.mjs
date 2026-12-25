// B7 in the application, W01 and W02 for the operator in a real Chrome, on a machine set to another time zone:
// the time offered, reading what is typed, a lost answer, a busy server, a form published meanwhile, what
// survives a switch of section, access lost, and the whole of it by keyboard.
// node --test tests/b6/checklist_ui_send.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {HOUR, march, vn} from './checklist_lib.mjs';
import {quote, screens} from './checklist_ui_lib.mjs';

const NOW = vn(march(10), '09:30:45.700');
let ui, app, page;

before(async () => {
  ui = await screens('uisend', NOW);
  ({app, page} = ui);
  await page.send('Emulation.setTimezoneOverride', {timezoneId: 'America/Los_Angeles'});
  await app.vehicle('T1');
  await app.vehicle('T2');
}, {timeout: 400_000});
after(async () => { await ui?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const stored = equipment => app.rows(`SELECT n.at_ms::float8 AS at, n.data, n.submission FROM checklist_entry n
  JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book) WHERE b.equipment = $1 ORDER BY n.seq`, [equipment]);
const requests = async () => (await app.rows(`SELECT count(*)::integer AS total FROM checklist_request
  WHERE actor = 'A-NV11'`))[0].total;
const held = () => page.wait(`document.querySelector('[data-menu="report"]').disabled`, 'the menu to be held');
const free = () => page.wait(`!document.querySelector('[data-menu="report"]').disabled`, 'the menu to be free');
const publish = async (expectedVersion, questions) => app.ok('A-M', 'v2/checklist/forms/F-A/versions',
  {expectedVersion, reason: 'Đổi câu hỏi', questions});

step('W01: the time offered is the server\'s, in Vietnam, whole seconds, whatever zone the machine is in', async () => {
  await ui.signIn('A-NV11');
  await ui.vehicle('T1');
  assert.equal(await page.evaluate('new Intl.DateTimeFormat().resolvedOptions().timeZone'), 'America/Los_Angeles');
  assert.equal(await ui.value('#cl-at'), '2030-03-10T09:30:45');
  assert.match(await page.text('#cl-detail'), /Lượt đã gửi không sửa được[^]*đúng thời điểm của lượt cũ/);
  assert.match(await page.text('.checklist .intro'), /cần có mạng/);
  await ui.shot('van-hanh-nhap');
});

step('W01: a reading is never guessed at, and an empty box is no reading', async () => {
  for (const wrong of ['1.250', '-1', '1,2345', '1,2,3', 'mười']) {
    await page.fill('#cl-meter', wrong);
    await page.click('#cl-review');
    await page.see('Đồng hồ chỉ nhập số', '#cl-status');
    await ui.focused('#cl-meter');
    assert.equal(await page.has('#cl-summary'), false, wrong);
  }
  assert.equal(await page.evaluate(`document.querySelector('#cl-changed').disabled`), false);
  await page.fill('#cl-meter', '');
  assert.equal(await page.evaluate(`document.querySelector('#cl-changed').disabled`), true, 'no meter change without a reading');
  // A time after the server's now is refused before anything is sent.
  await page.fill('#cl-at', '2030-03-10T09:31:30');
  await page.click('#cl-review');
  await page.see('sau giờ máy chủ', '#cl-status');
  await ui.focused('#cl-at');
});

step('V3: empty required answers are named, each leading to its question; "0" is an answer', async () => {
  await page.fill('#cl-at', '2030-03-10T06:15');
  await page.fill('#cl-meter', '125,5');
  await page.fill('#cl-q-Q1', '0');
  await page.fill('#cl-q-Q3', '   ');
  await page.click('#cl-review');
  assert.match(await page.text('#cl-missing'), /Còn 3 câu bắt buộc để trống/);
  assert.match(await page.text('#cl-summary'), /10\/03\/2030[^]*125,500 giờ/);
  assert.equal(await page.text('#cl-send'), 'Gửi kèm cảnh báo');
  await ui.shot('van-hanh-xem-lai');
  await page.click('[data-missing="Q3"]');
  await ui.focused('#cl-q-Q3');
  await page.fill('#cl-q-Q2', 'Đạt');
  await page.fill('#cl-q-Q3', 'Đạt');
  await page.fill('#cl-q-Q4', 'Đạt');
  await page.click('#cl-review');
  assert.equal(await page.text('#cl-send'), 'Gửi Checklist');
});

step('a lost answer after the server saved: the menu is held, and sending again gives one submission', async () => {
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/*/submissions', requestStage: 'Response'}], () => 'fail');
  await page.click('#cl-send');
  await page.see('Chưa rõ máy chủ đã nhận lượt này', '#cl-status');
  await held();
  await ui.focused('#cl-resend');
  assert.equal(await page.has('#app-held'), true);
  assert.equal(await page.evaluate(`document.querySelector('[data-vehicle="T2"]').disabled
    && document.querySelector('#cl-send').disabled`), true);
  // Pressing the held entry again reads nothing and keeps what waits.
  await ui.open('checklist');
  assert.equal(await page.has('#cl-resend'), true);
  await ui.shot('van-hanh-chua-ro');
  assert.equal((await stored('T1')).length, 1, 'the server had saved it');
  await net.end();
  await page.click('#cl-resend');
  await page.wait(`!!document.querySelector('#cl-receipt')`, 'the receipt');
  await free();
  const [row, ...more] = await stored('T1');
  assert.equal(more.length, 0);
  assert.equal(await requests(), 1, 'one key stored for this one submission');
  assert.equal(row.at, vn(march(10), '06:15'), 'typed as Vietnam time on a machine in another zone');
  assert.equal(row.data.meter, '125.500');
  assert.deepEqual(row.data.answers.slice(0, 2), [{id: 'Q1', value: '0'}, {id: 'Q2', value: 'Đạt'}]);
  assert.match(await page.text('#cl-receipt'), /Tính giờ: Đã tính/);
  await ui.shot('van-hanh-bien-nhan');
});

step('W01: the same time again with another figure waits for the manager; own submissions can be read', async () => {
  await page.click('#cl-again');
  assert.equal(await ui.value('#cl-at'), '2030-03-10T06:15', 'the time of the one being put right');
  await ui.focused('#cl-meter');
  await page.fill('#cl-meter', '126');
  await ui.send();
  assert.match(await page.text('#cl-calculated'), /Chờ đối soát: cùng thời điểm có chỉ số khác, chờ quản lý chọn/);
  // Before 06:00, without a reading, and with an empty required answer.
  await page.click('#cl-another');
  await page.wait(`document.querySelector('#cl-at')?.value === '2030-03-10T09:30:45'`, 'a new time');
  await page.fill('#cl-at', '2030-03-10T05:00');
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Chưa dùng để tính: không có chỉ số đồng hồ', '#cl-calculated');
  assert.match(await page.text('#cl-receipt'), /Đồng hồ: không ghi[^]*Câu bắt buộc bỏ trống: Đèn, còi/);
  await page.click('#cl-history');
  await page.wait(`document.querySelectorAll('[data-submission]').length === 3`, 'three submissions');
  assert.equal(await ui.value('#cl-from'), '2030-03-01');
  assert.equal(await ui.value('#cl-through'), '2030-03-31');
  const list = await page.text('#cl-detail .operation');
  for (const part of ['125,500 giờ', '126,000 giờ', 'Chờ đối soát']) assert.ok(list.includes(part), part);
  assert.ok(!list.includes('A-NV11'), 'an operator is told no name');
  await page.evaluate(`document.querySelectorAll('#cl-detail details').forEach(e => e.open = true)`);
  await ui.shot('van-hanh-luot-cua-toi');
});

step('a busy server: the same content goes again by itself with the same key', async () => {
  await ui.vehicle('T2');
  await ui.fill('50');
  let tries = 0;
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/*/submissions'}], () => (tries++ ? 'pass' : 'busy'));
  await ui.send();
  await net.end();
  assert.equal(net.seen.length, 2);
  assert.equal(net.seen[0].headers['Idempotency-Key'], net.seen[1].headers['Idempotency-Key']);
  assert.equal(net.seen[0].postData, net.seen[1].postData);
  assert.equal((await stored('T2')).length, 1);
  // Busy every time: nothing is written and it is kept for the person to send.
  await page.click('#cl-another');
  await page.wait(`!!document.querySelector('#cl-at')?.value`, 'the new form');
  await ui.fill('51');
  const down = await ui.hold([{urlPattern: '*/v2/checklist/assets/*/submissions'}], () => 'busy');
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Máy chủ đang bận, chưa ghi', '#cl-status');
  await held();
  assert.equal(down.seen.length, 3);
  assert.equal((await stored('T2')).length, 1);
  await down.end();
  await page.click('#cl-resend');
  await page.wait(`!!document.querySelector('#cl-receipt')`, 'the receipt');
  await free();
  assert.equal((await stored('T2')).length, 2);
});

step('no network: nothing is sent, nothing is held, what was typed stays', async () => {
  await page.click('#cl-another');
  await page.wait(`!!document.querySelector('#cl-at')?.value`, 'the new form');
  await ui.fill('52');
  await page.click('#cl-review');
  const offline = down => page.send('Network.emulateNetworkConditions',
    {offline: down, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  await offline(true);
  await page.click('#cl-send');
  await page.see('Chưa gửi: máy đang mất mạng', '#cl-status');
  assert.equal(await page.has('#cl-resend'), false);
  assert.equal(await page.evaluate(`document.querySelector('[data-menu="report"]').disabled`), false);
  await offline(false);
  await page.click('#cl-back');
  assert.equal(await ui.value('#cl-meter'), '52');
});

step('W02: a form published while typing is refused, and the typed content is kept', async () => {
  await ui.vehicle('T1');
  await ui.fill('127', {Q1: 'Đã kiểm đèn'});
  await page.fill('#cl-q-Q5', 'Ghi chú đang gõ');
  await publish(1, [{id: 'Q1', label: 'Đèn và còi hoạt động', required: true}, {id: 'Q2', label: 'Phanh tốt', required: true},
    {id: 'Q3', label: 'Không rò rỉ', required: true}, {id: 'Q4', label: 'Lốp tốt', required: true},
    {id: null, label: 'Đai an toàn', required: true}]);
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Mẫu câu hỏi đã đổi sang bản 2', '#cl-status');
  await page.see('Mẫu câu hỏi bản 2', '#cl-detail');
  assert.equal(await ui.value('#cl-meter'), '127');
  assert.equal(await ui.value('#cl-q-Q1'), 'Đã kiểm đèn');
  assert.equal(await ui.value('#cl-q-Q6'), '');
  assert.match(await page.text('#cl-left'), /sẽ không được gửi[^]*Ghi chú khác: Ghi chú đang gõ/);
  assert.equal(await page.has('#cl-resend'), false);
  assert.equal((await stored('T1')).length, 3);
  await ui.shot('van-hanh-mau-doi');
  await page.fill('#cl-q-Q6', 'Đạt');
  await ui.send();
  const row = (await stored('T1')).at(-1);
  assert.equal(row.data.formVersion, 2);
  assert.deepEqual(row.data.answers.map(answer => answer.id), ['Q1', 'Q2', 'Q3', 'Q4', 'Q6']);
});

step('drafts and typed text survive a switch of section, and neither hold releases the other', async () => {
  await ui.open('report');
  await page.wait(`!!document.querySelector('#equipment')?.value`, 'the vehicles of the report');
  await page.fill('#description', 'Phanh kêu, đã lưu nháp');
  await page.click('#save');
  await page.see('Đã lưu nháp', '#status');
  // A report whose answer is lost stays in the queue; the queue holds no menu.
  const lost = await ui.hold([{urlPattern: '*/v1/repairs', requestStage: 'Response'}], () => 'fail');
  await page.click('[data-send]');
  await page.see('Chưa rõ kết quả', '#status');
  await lost.end();
  await ui.open('report');
  await page.fill('#description', 'Đang gõ dở về đèn');
  await ui.vehicle('T2');
  assert.equal(await ui.value('#cl-meter'), '', 'another vehicle starts empty');
  await ui.fill('53', {Q1: 'Đang trả lời'});
  await ui.open('report');
  assert.equal(await ui.value('#description'), 'Đang gõ dở về đèn');
  await ui.open('drafts');
  assert.equal(await ui.count('[data-draft]'), 1);
  await ui.open('checklist');
  await page.wait(`!!document.querySelector('#cl-meter')`, 'the form again');
  assert.deepEqual([await ui.value('#cl-meter'), await ui.value('#cl-q-Q1')], ['53', 'Đang trả lời']);
  // The Checklist holds the menu while the queue still has its own unknown report, and lets go by itself.
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/*/submissions', requestStage: 'Response'}], () => 'fail');
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Chưa rõ máy chủ đã nhận lượt này', '#cl-status');
  await held();
  assert.equal(await page.evaluate(`document.querySelector('[data-menu="drafts"]').disabled`), true);
  await net.end();
  await page.click('#cl-resend');
  await page.wait(`!!document.querySelector('#cl-receipt')`, 'the receipt');
  await free();
  await ui.open('drafts');
  assert.match(await page.text('[data-draft]'), /Chưa rõ kết quả[^]*Phanh kêu, đã lưu nháp/);
  await ui.open('report');
  assert.equal(await ui.value('#description'), 'Đang gõ dở về đèn');
});

step('W01: a late answer for the vehicle chosen before is dropped', async () => {
  await ui.open('checklist');
  await page.click('[data-vehicle="T1"]');
  await page.wait(`!!document.querySelector('#cl-meter')`, 'a form');
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/*/form', requestStage: 'Response'}],
    paused => paused.request.url.includes('XN-') ? 'keep' : 'pass');
  const [first] = await page.evaluate(`[...document.querySelectorAll('[data-vehicle^="XN-"]')].map(b => b.dataset.vehicle)`);
  await page.click(`[data-vehicle="${first}"]`);
  const late = await net.next();
  await page.click('[data-vehicle="T2"]');
  await page.wait(`!!document.querySelector('#cl-meter')`, 'the second form');
  await page.fill('#cl-meter', '60');
  await net.release(late);
  await ui.settled();
  assert.match(await page.text('#cl-detail h2'), /^T2 /);
  assert.equal(await ui.value('#cl-meter'), '60');
  await net.end();
});

step('W06: access lost while filling in: the vehicle and what was typed for it leave the page', async () => {
  await app.vehicle('T9', null);
  await app.ok('A-M', 'v2/grants', {member: 'A-NV11', equipment: 'T9', startMs: NOW - HOUR, endMs: NOW + HOUR,
    reason: 'Cho mượn'});
  await ui.open('checklist');
  await page.click('#cl-reload');
  await ui.vehicle('T9');
  // Not held at that moment: kept, and the time is the thing to fix.
  await ui.fill('10');
  await page.fill('#cl-at', '2030-03-10T07:00');
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Bạn không được giao xe này vào thời điểm đã ghi', '#cl-status');
  await ui.focused('#cl-at');
  assert.equal(await ui.value('#cl-meter'), '10');
  const [grant] = (await app.ok('A-M', 'v2/grants')).items.filter(item => item.code === 'T9');
  await app.ok('A-M', `v2/grants/${grant.id}/revoke`, {});
  await page.fill('#cl-at', '2030-03-10T09:00');
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Bạn không còn quyền với xe này', '#cl-status');
  assert.equal(await page.has('#cl-detail'), false);
  assert.equal(await page.has('[data-vehicle="T9"]'), false);
  assert.equal((await stored('T9')).length, 0);
  // Lost while another section was open: noticed when the Checklist is opened again.
  // Chosen without pressing the menu again: that would start a reading of the list, which could still be under way
  // when the access ends and would then notice it first, in other words.
  await page.click('[data-vehicle="T2"]');
  await page.wait(`!!document.querySelector('#cl-at')?.value && document.querySelector('#cl-detail h2')
    .innerText.startsWith('T2 ')`, 'the form of T2');
  await page.fill('#cl-meter', '61');
  await ui.open('report');
  await app.rows(`UPDATE catalog_assignment SET cancelled_ms = $1 WHERE equipment = 'T2'`, [NOW - 1000]);
  await ui.open('checklist');
  await page.see('Bạn không còn được giao xe đã chọn', '#cl-status');
  assert.equal(await page.has('#cl-detail'), false);
  assert.equal(await page.has('[data-vehicle="T2"]'), false);
});

step('W02: a site without a form says to tell the manager; no vehicle says so', async () => {
  await ui.signOut();
  // As on a machine that already had data when the Checklist came: site B has published nothing. The stored
  // forms are append-only, so their guard is put aside for this one statement.
  await app.rows('SET session_replication_role = replica');
  await app.rows(`DELETE FROM checklist_form WHERE site = 'B'`);
  await app.rows('SET session_replication_role = DEFAULT');
  await ui.signIn('B-NV11');
  await ui.open('checklist');
  await page.click('[data-vehicle="XN-21"]');
  await page.see('Chưa có mẫu, hãy báo quản lý', '#cl-noform');
  assert.equal(await page.has('#cl-review'), false);
  await ui.shot('van-hanh-chua-co-mau');
  await ui.signOut();
  await app.clone('A-NV12', 'A-NV19', 'Vận hành chưa được giao');
  await ui.signIn('A-NV19');
  await ui.open('checklist');
  await page.see('Chưa có xe được giao', '.checklist');
});

step('W01: the Checklist is filled in and sent by the keyboard alone', async () => {
  await ui.signOut();
  await page.viewport(390);
  await ui.signIn('A-NV11');
  await ui.tabTo('[data-menu="checklist"]');
  await ui.press('Enter');
  await page.wait(`!!document.querySelector('#cl-search')`, 'the vehicles');
  await ui.tabTo('#cl-search');
  await ui.type('t1');
  await ui.tabTo('[data-vehicle="T1"]');
  await ui.press('Enter');
  await page.wait(`!!document.querySelector('#cl-at')?.value`, 'the form');
  await ui.tabTo('#cl-meter');
  await ui.type('130');
  await ui.tabTo('#cl-changed');
  await ui.press(' ');
  await ui.press(' ');
  for (const id of ['Q1', 'Q2', 'Q3', 'Q4']) {
    await ui.tabTo('#cl-q-' + id);
    await ui.type('Đạt');
  }
  await ui.tabTo('#cl-review');
  await ui.press('Enter');
  await ui.focused('#cl-summary');
  await ui.tabTo('[data-missing="Q6"]');
  await ui.press('Enter');
  await ui.focused('#cl-q-Q6');
  await ui.type('Đạt');
  await ui.tabTo('#cl-review');
  await ui.press('Enter');
  await ui.tabTo('#cl-send');
  await ui.press('Enter');
  await page.wait(`!!document.querySelector('#cl-receipt')`, 'the receipt');
  await ui.focused('#cl-receipt');
  assert.equal((await stored('T1')).at(-1).data.meter, '130.000');
  assert.deepEqual(page.errors, []);
});
