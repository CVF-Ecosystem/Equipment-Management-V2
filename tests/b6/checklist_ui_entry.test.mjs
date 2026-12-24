// B7 in the application, W01 and W06 for the operator in a real Chrome, the less common cases: lists that do not
// load, a filter without a match, receipts for early and late readings, the comma, a vehicle that came back,
// more than one page, a late answer after another person signed in, access lost while an answer is unknown.
// node --test tests/b6/checklist_ui_entry.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {march, vn} from './checklist_lib.mjs';
import {screens} from './checklist_ui_lib.mjs';

const NOW = vn(march(20), '09:30');
let ui, app, page;

before(async () => {
  ui = await screens('uientry', NOW);
  ({app, page} = ui);
  await app.vehicle('T1');
  await app.vehicle('T2');
}, {timeout: 400_000});
after(async () => { await ui?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const stored = async equipment => (await app.rows(`SELECT count(*)::integer AS total FROM checklist_entry n
  JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book) WHERE b.equipment = $1`, [equipment]))[0].total;

step('V1: a list that does not load is not an empty one; a filter without a match can be dropped', async () => {
  await ui.signIn('A-NV11');
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets'}], () => 'fail');
  await ui.open('checklist');
  await page.see('Chưa tải được danh sách xe', '#cl-status');
  assert.ok(!(await page.text('.checklist')).includes('Chưa có xe được giao'));
  await net.end();
  await page.click('#cl-retry-list');
  await page.wait(`!!document.querySelector('[data-vehicle="T1"]')`, 'the vehicles');
  await page.fill('#cl-search', 'không có xe này');
  await page.see('Không tìm thấy xe', '.checklist');
  await page.click('#cl-unfilter');
  await page.wait(`!!document.querySelector('[data-vehicle="T1"]')`, 'the vehicles again');
});

step('W01: the comma is explained before sending; a reading before 06:00 is received and said not to count', async () => {
  await ui.vehicle('T1');
  await ui.fill('1,25');
  await page.fill('#cl-at', `${march(20)}T05:59:59`);
  await page.click('#cl-review');
  assert.match(await page.text('#cl-summary'), /1,250 giờ[^]*1,250 là hơn một giờ[^]*thì ghi 1250/);
  await ui.shot('van-hanh-dau-phay');
  await page.click('#cl-send');
  await page.wait(`!!document.querySelector('#cl-receipt')`, 'the receipt');
  assert.match(await page.text('#cl-calculated'), /Chưa dùng để tính: trước 06:00 không làm mốc ngày/);
  assert.match(await page.text('#cl-receipt'), /Đã nhận lượt/);
});

step('W05: a reading before a confirmed meter is received into the history only', async () => {
  await app.submit('T1', march(18), '06:05', '100.000');
  await app.submit('T1', march(19), '06:05', '5.000', {meterChanged: true});
  await app.confirm('T1', '3.000', '5.000');
  await page.click('#cl-another');
  await page.wait(`!!document.querySelector('#cl-at')?.value`, 'a new form');
  await ui.fill('99');
  await page.fill('#cl-at', `${march(18)}T12:00`);
  await ui.send();
  assert.match(await page.text('#cl-calculated'), /quản lý đã xác nhận đồng hồ ở mốc sau lượt này, chỉ lưu vào lịch sử/);
});

step('W02: a changed form that cannot be read yet leaves the content, and the page says what to press', async () => {
  await ui.vehicle('T2');
  await ui.fill('40', {Q1: 'Đã xem'});
  await app.ok('A-M', 'v2/checklist/forms/F-A/versions', {expectedVersion: 1, reason: 'Đổi', questions:
    ['Q1', 'Q2', 'Q3', 'Q4'].map(id => ({id, label: 'Câu mới ' + id, required: true}))});
  await page.click('#cl-review');
  const net = await ui.hold([{urlPattern: '*/form'}], () => 'fail');
  await page.click('#cl-send');
  await page.see('Kiểm tra kết nối rồi bấm Tải lại.', '#cl-status');
  await net.end();
  assert.equal(await ui.value('#cl-meter'), '40');
  await page.click('#cl-reload');
  await page.see('Mẫu câu hỏi đã đổi sang bản 2', '#cl-status');
  assert.deepEqual([await ui.value('#cl-meter'), await ui.value('#cl-q-Q1')], ['40', 'Đã xem']);
  assert.equal(await stored('T2'), 0);
});

step('more than a hundred own submissions: pressed twice, the next page is added once', async () => {
  for (let i = 0; i < 101; i++) {
    await app.submit('T2', march(1 + i % 19), `07:${String(Math.floor(i / 19)).padStart(2, '0')}`, null, {formVersion: 2});
  }
  await page.click('#cl-history');
  await page.wait(`document.querySelectorAll('[data-submission]').length === 100`, 'the first page');
  await page.fill('#cl-from', march(15));
  await page.evaluate(`(() => { const b = document.querySelector('#cl-more'); b.click(); b.click(); })()`);
  await page.wait(`document.querySelectorAll('[data-submission]').length > 100`, 'the last one');
  await ui.settled();
  assert.equal(await ui.count('[data-submission]'), 101);
  assert.equal(await page.has('#cl-more'), false);
});

step('a late answer for the vehicle chosen before changes neither the form nor the vehicle on screen', async () => {
  for (const [status, body] of [[200, {formId: 'F-A', formVersion: 99, questions: [], serverMs: NOW, arrivedMs: 0,
    limits: {value: 500}}], [404, {code: 'NOT_FOUND'}]]) {
    const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/T1/form', requestStage: 'Response'}]);
    await page.click('[data-vehicle="T1"]');
    const late = await net.next();
    await ui.vehicle('T2');
    await ui.fill('60');
    await page.send('Fetch.fulfillRequest', {requestId: late.requestId, responseCode: status,
      body: Buffer.from(JSON.stringify(body)).toString('base64')});
    await ui.settled();
    await net.end();
    assert.match(await page.text('#cl-detail'), /^T2 [^]*Mẫu câu hỏi bản 2/, String(status));
    assert.equal(await ui.value('#cl-meter'), '60');
    assert.equal(await page.has('[data-vehicle="T1"]'), true);
  }
});

step('W06: a time before the vehicle came back is refused on the page and by the server', async () => {
  await app.vehicle('T3');
  const move = async (from, to, minutes) => {
    await app.at(NOW + minutes * 60_000);
    const asset = (await app.ok(from, 'v2/life')).assets.find(item => item.code === 'T3' && item.lifecycle === 'ACTIVE');
    const {id} = await app.ok(from, 'v2/life/propose', {equipment: asset.id, version: asset.version, kind: 'TRANSFER',
      target: to[0], reason: 'Điều chuyển'});
    await app.ok(to, 'v2/life/decide', {id, action: 'ACCEPT', code: 'T3', reason: 'Nhận'});
  };
  await move('A-M', 'B-M', 1);
  await move('B-M', 'A-M', 2);
  const asset = (await app.ok('A-M', 'v2/life')).assets.find(item => item.id === 'T3');
  await app.ok('A-M', 'v2/life/assign', {equipment: 'T3', version: asset.version, member: 'A-NV11', reason: 'Giao lại'});
  await app.at(NOW + 5 * 60_000);
  await page.click('#cl-reload');
  await ui.vehicle('T3');
  await ui.fill('10');
  await page.fill('#cl-at', `${march(19)}T06:05`);
  await page.click('#cl-review');
  await page.see('trước lúc xe đến địa điểm này', '#cl-status');
  await ui.focused('#cl-at');
  assert.equal(await ui.value('#cl-meter'), '10');
  // The vehicle left and came back again after the form was read: only the server knows.
  await page.fill('#cl-at', `${march(20)}T09:34`);
  await page.click('#cl-review');
  await move('A-M', 'B-M', 6);
  await move('B-M', 'A-M', 7);
  const again = (await app.ok('A-M', 'v2/life')).assets.find(item => item.id === 'T3');
  await app.ok('A-M', 'v2/life/assign', {equipment: 'T3', version: again.version, member: 'A-NV11', reason: 'Giao lại'});
  await page.click('#cl-send');
  await page.see('trước lúc xe đến địa điểm này. Hãy sửa lại thời điểm. Chưa ghi lượt này.', '#cl-status');
  await ui.focused('#cl-at');
  assert.equal(await stored('T3'), 0);
});

step('W06: access lost while an answer is unknown: sending again shows no receipt and releases the menu', async () => {
  // Reading the form again also reads the server's time, which the test clock moved on.
  await ui.vehicle('T1');
  await ui.vehicle('T3');
  await ui.fill('10');
  await page.fill('#cl-at', `${march(20)}T09:37`);
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/*/submissions', requestStage: 'Response'}], () => 'fail');
  await page.click('#cl-review');
  await page.click('#cl-send');
  await page.see('Chưa rõ máy chủ đã nhận lượt này', '#cl-status');
  await net.end();
  assert.equal(await stored('T3'), 1);
  const asset = (await app.ok('A-M', 'v2/life')).assets.find(item => item.id === 'T3');
  await app.ok('A-M', 'v2/life/assign', {equipment: 'T3', version: asset.version, member: 'A-NV12', reason: 'Đổi người'});
  await page.click('#cl-resend');
  await page.see('Bạn không còn quyền với xe này. Hỏi quản lý', '#cl-status');
  assert.deepEqual([await page.has('#cl-receipt'), await page.has('#cl-detail'), await page.has('[data-vehicle="T3"]')],
    [false, false, false]);
  assert.equal(await page.evaluate(`document.querySelector('[data-menu="report"]').disabled`), false);
  assert.equal(await stored('T3'), 1);
});

step('a late answer for the person who signed out does not reach the next one', async () => {
  await ui.vehicle('T1');
  await page.fill('#cl-meter', '77');
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/T2/form', requestStage: 'Response'}]);
  await page.click('[data-vehicle="T2"]');
  const late = await net.next();
  await ui.signOut();
  assert.ok(!/T1|T2/.test(await page.text()));
  await ui.signIn('A-NV12');
  await ui.open('checklist');
  await page.wait(`!!document.querySelector('[data-vehicle="T3"]')`, 'the other person\'s vehicle');
  await net.release(late);
  await ui.settled();
  await net.end();
  assert.deepEqual([await page.has('#cl-detail'), await page.has('[data-vehicle="T1"]')], [false, false]);
  // T3 was handed over: the submission of the one before is not this person's to read.
  await ui.vehicle('T3');
  assert.equal(await ui.value('#cl-meter'), '');
  await page.click('#cl-history');
  await page.see('Không có lượt nào trong khoảng ngày này', '#cl-detail');
  assert.deepEqual(page.errors, []);
});
