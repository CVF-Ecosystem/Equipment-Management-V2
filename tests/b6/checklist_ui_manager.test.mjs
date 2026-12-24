// B7 in the application, W02, W04, W05 and W06 for the manager in a real Chrome: equal times, a wrong mark
// taken back, a proposal rejected, a screen gone stale, lost answers, the overview's count, the form of each
// site and the books of a vehicle that left and came back.
// node --test tests/b6/checklist_ui_manager.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {march, replayed, vn} from './checklist_lib.mjs';
import {quote, screens} from './checklist_ui_lib.mjs';

const NOW = vn(march(31), '09:00');
let ui, app, page;
const reading = (equipment, day, meter, time = '06:05') => app.submit(equipment, march(day), time, meter);
const conflict = async equipment => {
  await reading(equipment, 1, '90.000');
  await reading(equipment, 2, '100.000', '06:05:10');
  await reading(equipment, 2, '101.000', '06:05:10');
};

before(async () => {
  ui = await screens('uimanager', NOW);
  ({app, page} = ui);
  await app.clone('A-M', 'A-M2', 'Quản lý hai');
  for (const code of ['G', 'M', 'P', 'S']) await app.vehicle(code);
  await conflict('G');
  await reading('M', 1, '100.000');
  await reading('M', 2, '101.000');
  await reading('M', 3, '103.000');
  // K06b: the period ending on day 2 is closed, then an earlier reading of that day arrives.
  await reading('P', 1, '100.000');
  await reading('P', 2, '110.000');
  await reading('P', 3, '125.000');
  await app.lock('P', march(2));
  await reading('P', 2, '108.000', '06:02');
}, {timeout: 400_000});
after(async () => { await ui?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const entries = async (equipment, kind) => (await app.rows(`SELECT count(*)::integer AS total FROM checklist_entry n
  JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book) WHERE b.equipment = $1 AND n.kind = $2`, [equipment, kind]))[0].total;
const waiting = count => page.wait(`document.querySelector('main[data-loading="false"] [data-group="reconcile"] strong')
  ?.innerText === '${count}'`, count + ' vehicles to reconcile');
const overview = async count => {
  await ui.open('overview');
  await waiting(count);
};
const said = text => page.see(text, '#status');
const radio = label => `[...document.querySelectorAll('#hr-detail fieldset label')]
  .find(e => e.innerText.includes(${quote(label)})).querySelector('input')`;

step('the overview counts the vehicles waiting and a row opens exactly that vehicle', async () => {
  await ui.signIn('A-M');
  await waiting(2);
  await page.click('[data-group="reconcile"]');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('[data-list="reconcile"] [data-row]')]
    .map(b => b.dataset.row)`), ['G', 'P']);
  assert.match(await page.text('[data-list="reconcile"]'), /G\s+1 nhóm chỉ số trùng thời điểm[^]*P\s+1 đề nghị điều chỉnh/);
  await page.click('[data-list="reconcile"] [data-row="G"]');
  await page.wait(`!!document.querySelector('#hr-detail fieldset')`, 'the group');
  await ui.focused('#hr-detail');
  assert.equal(await page.has('[data-menu="hours"][aria-current]'), true);
  assert.equal(await page.has('[data-part="review"][aria-pressed="true"]'), true);
  assert.match(await page.text('#hr-detail h2'), /^G /);
  assert.equal(await page.evaluate(`document.querySelector('[data-car="G"]').getAttribute('aria-pressed')`), 'true');
});

step('W04: equal times are chosen between by keyboard, with nothing chosen beforehand', async () => {
  assert.equal(await ui.count('#hr-detail input[type="radio"]'), 3);
  assert.equal(await ui.count('#hr-detail input[type="radio"]:checked'), 0);
  await ui.shot('quan-ly-trung-gio');
  await ui.tabTo('[data-reason]');
  await ui.type('Theo sổ tay lái xe');
  await ui.tabTo('[data-action="resolve"]');
  await ui.press('Enter');
  await page.see('Chọn một lượt, hoặc loại tất cả.', '#hr-detail');
  await ui.focused('#hr-detail input[type="radio"]');
  assert.equal(await entries('G', 'RESOLVE'), 0);
  // The first choice is the reading received first; the second one is meant.
  await ui.press('ArrowDown');
  assert.equal(await page.evaluate(`${radio('101,000 giờ')}.checked`), true);
  await ui.tabTo('[data-action="resolve"]');
  await ui.press('Enter');
  await said('Đã ghi quyết định cho nhóm trùng thời điểm.');
  await page.wait(`!!document.querySelector('#hr-nothing')`, 'nothing left');
  assert.match(await page.text('[data-state="RESOLVED"]'), /Đã quyết: dùng lượt [^]*101,000 giờ/);
  assert.equal(await entries('G', 'RESOLVE'), 1);
  await page.click('[data-part="periods"]');
  await page.see('11,000 giờ', '#hr-total');
  await overview(1);
});

step('W05: a mark made by mistake hides the total until it is taken back', async () => {
  await ui.hours('M', 'submissions');
  const [second] = await app.rows(`SELECT submission FROM checklist_entry WHERE data->>'meter' = '101.000'
    AND book = (SELECT id FROM checklist_book WHERE equipment = 'M')`);
  const card = `[data-submission="${second.submission}"]`;
  assert.match(await page.text(card), /02\/03\/2030 · Lái xe mẫu 11 \(A-NV11\)[^]*101,000 giờ/);
  await page.click(`${card} [data-marking]`);
  await page.click(`${card} [data-action="cancel"]`);
  await page.wait(`!document.querySelector('[data-action="mark"]')`, 'the box to close without a reason');
  await page.click(`${card} [data-marking]`);
  await page.click(`${card} [data-action="mark"]`);
  await ui.focused(`#mark-${second.submission}`);
  await page.fill(`#mark-${second.submission}`, 'Nghi đã thay đồng hồ');
  await page.click(`${card} [data-action="mark"]`);
  await said('Đã đánh dấu đồng hồ được thay.');
  await page.wait(`!!document.querySelector('${card} [data-marked]')`, 'the mark');
  await ui.shot('quan-ly-luot-da-ghi');
  await page.click('[data-part="periods"]');
  await page.see('Chưa hiện tổng giờ', '#hr-total');
  assert.match(await page.text('#hr-total'), /đồng hồ được báo thay chưa được xác nhận/);
  assert.ok(!/\b0(,000)? giờ/.test(await page.text('#hr-detail')), 'never 0 in place of an unknown figure');
  assert.match(await page.text('[data-period="2030-03-02"]'), /Đồng hồ được báo thay, chờ xác nhận/);
  await ui.shot('quan-ly-tong-an');
  await overview(2);
  await ui.hours('M', 'review');
  await page.fill(`#unmark-${second.submission}`, 'Đánh dấu nhầm');
  await page.click('[data-action="unmark"]');
  await said('Đã bác dấu thay đồng hồ.');
  await page.wait(`!!document.querySelector('#hr-nothing')`, 'nothing left');
  assert.match(await page.text('#hr-history'), /Bác dấu thay đồng hồ[^]*Đánh dấu đồng hồ đã thay/);
  await page.click('[data-part="periods"]');
  await page.see('Tổng giờ trong khoảng ngày: 3,000 giờ', '#hr-total');
  await overview(1);
});

step('a screen gone stale is read again and the old choice is dropped', async () => {
  await conflict('S');
  await ui.hours('S', 'review');
  await page.evaluate(`${radio('100,000 giờ')}.click()`);
  await page.fill('#hr-detail [data-reason]', 'Quyết định cũ');
  const view = await app.issues('S', 'A-M2');
  await app.ok('A-M2', `v2/checklist/assets/S/issues/${view.groups[0].id}/decisions`, {book: view.book,
    expectedRevision: view.groups[0].revision, action: 'EXCLUDE_ALL', reason: 'Người khác đã quyết'});
  await page.click('[data-action="resolve"]');
  await said('Dữ liệu đã đổi trong lúc bạn xem. Đã tải lại, hãy xem rồi quyết định lại. Chưa ghi.');
  await page.wait(`!!document.querySelector('[data-state="RESOLVED"]') && !document.querySelector('[data-action="resolve"]')`,
    'the group as it is now');
  assert.match(await page.text('[data-state="RESOLVED"]'), /loại tất cả khỏi phép tính/);
  assert.equal(await entries('S', 'RESOLVE'), 1);
});

step('W04: a proposal is rejected; a lost answer is sent again once and the total stays hidden', async () => {
  await ui.hours('P', 'review');
  const card = await page.text('[data-proposal="2030-03-02"]');
  assert.match(card, /Đang dùng — 02\/03\/2030: 10,000 giờ[^]*Đề nghị — 02\/03\/2030: 8,000 giờ[^]*Chênh lệch: -2,000 giờ/);
  await ui.shot('quan-ly-de-nghi');
  await page.click('[data-action="reject"]');
  await ui.focused('#hr-detail [data-reason]');
  await page.fill('#hr-detail [data-reason]', 'Giữ số đã chốt');
  const net = await ui.hold([{urlPattern: '*/proposals/*/decisions', requestStage: 'Response'}], () => 'fail');
  await page.click('[data-action="reject"]');
  await said('Chưa rõ máy chủ đã ghi chưa');
  const holds = '[data-menu="overview"], [data-part], [data-car], [data-action], #reload';
  assert.equal(await page.evaluate(`[...document.querySelectorAll('${holds}')].every(b => b.disabled)`), true,
    'held until the answer is known');
  assert.equal(await entries('P', 'DECIDE'), 1);
  await net.end();
  await page.click('#hr-resend');
  await said('Đã bác đề nghị, giữ số đã chốt.');
  await page.wait(`!document.querySelector('[data-proposal]') && !document.querySelector('[data-menu="overview"]').disabled`,
    'the proposal gone');
  assert.equal(await entries('P', 'DECIDE'), 1);
  await page.click('[data-part="periods"]');
  await page.see('Chưa hiện tổng giờ', '#hr-total');
  assert.match(await page.text('[data-period="2030-03-02"]'), /10,000 giờ[^]*Đề nghị điều chỉnh đã bác/);
  assert.match(await page.text('[data-period="2030-03-03"]'), /17,000 giờ/);
  assert.ok(!/Tổng giờ trong khoảng ngày/.test(await page.text('#hr-total')));
  await ui.shot('quan-ly-de-nghi-da-bac');
  await overview(0);
});

step('closing a period: Escape drops the question and the keyboard is back on the button', async () => {
  await ui.hours('G', 'periods');
  await ui.tabTo('#close-2030-03-02');
  await ui.press('Enter');
  await ui.focused('#hr-close-yes');
  await ui.press('Escape');
  await ui.focused('#close-2030-03-02');
  assert.equal(await entries('G', 'LOCK'), 0);
  await ui.press('Enter');
  await ui.press('Enter');
  await said('Đã chốt kỳ 02/03/2030.');
  assert.equal(await entries('G', 'LOCK'), 1);
});

step('W05: a mark with no daily point after it says it waits for the next one', async () => {
  await app.vehicle('W');
  await app.submit('W', march(1), '06:00', '100.000');
  await app.submit('W', march(1), '14:00', '3.000', {meterChanged: true});
  // The vehicle list is read when the section is entered.
  await ui.open('overview');
  await ui.hours('W', 'review');
  assert.equal(await page.text('#hr-waiting'), 'Chờ mốc ngày kế tiếp để xác nhận.');
  assert.equal(await page.has('#hr-meter'), false);
  assert.equal(await ui.count('[data-action="unmark"]'), 1, 'it can still be taken back');
  // Confirmed two days later: the day passed over in between must not go on reading as waiting.
  const passed = await app.submit('W', march(2), '06:05', '5.000');
  await app.submit('W', march(3), '06:05', '7.000');
  await app.confirm('W', '4.000', '7.000');
  await ui.open('overview');
  await ui.hours('W', 'periods');
  for (const day of ['02', '03']) {
    assert.match(await page.text(`[data-period="2030-03-${day}"]`), /Thay đồng hồ, giờ đã xác nhận riêng/);
  }
  assert.match(await page.text('#hr-total'), /giờ của khoảng đó đã xác nhận riêng/);
  assert.ok(!/chờ xác nhận|chưa được xác nhận/.test(await page.text('#hr-detail')));
  await page.click('[data-part="submissions"]');
  await page.wait(`!!document.querySelector('[data-submission="${passed.id}"]')`, 'the submissions');
  assert.match(await page.text(`[data-submission="${passed.id}"]`), /Không dùng để tính: thuộc lúc thay đồng hồ/);
});

step('W04: a busy server keeps the decision; sending again approves the proposal once', async () => {
  await app.vehicle('R');
  await reading('R', 1, '100.000');
  await reading('R', 2, '110.000');
  await reading('R', 3, '125.000');
  await app.lock('R', march(2));
  await reading('R', 2, '108.000', '06:02');
  await ui.open('overview');
  await ui.hours('R', 'review');
  await page.fill('#hr-detail [data-reason]', 'Số đến sau là đúng');
  const down = await ui.hold([{urlPattern: '*/proposals/*/decisions'}], () => 'busy');
  await page.click('[data-action="approve"]');
  await said('Máy chủ đang bận, chưa ghi. Bấm Gửi lại.');
  assert.equal(down.seen.length, 3);
  assert.equal(new Set(down.seen.map(request => request.headers['Idempotency-Key'])).size, 1);
  assert.equal(await entries('R', 'DECIDE'), 0);
  await down.end();
  await page.click('#hr-resend');
  await said('Đã duyệt điều chỉnh.');
  assert.equal(await entries('R', 'DECIDE'), 1);
  await page.click('[data-part="periods"]');
  await page.see('Tổng giờ trong khoảng ngày: 25,000 giờ', '#hr-total');
  assert.match(await page.text('[data-period="2030-03-02"]'), /8,000 giờ[^]*Đã chốt bởi/);
});

step('W02: the form is edited, needs a reason, and another manager\'s publication comes first', async () => {
  await ui.hours(null, 'form');
  const labels = () => page.evaluate(`[...document.querySelectorAll('#hr-form [data-label]')].map(e => e.value)`);
  assert.equal((await labels()).length, 5);
  await page.click('#hr-add');
  await page.wait(`document.activeElement?.matches('[data-label]')`, 'focus on the new question');
  await ui.type('Đai an toàn còn tốt');
  await page.click('[data-row="5"] [data-up]');
  await page.click('[data-row="0"] [data-remove]');
  await page.click('[data-row="3"] input[type="checkbox"]');
  await page.click('#hr-publish');
  await page.see('Cần ghi lý do công bố.', '#hr-form');
  await ui.focused('#hr-form-reason');
  await page.fill('#hr-form-reason', 'Thêm đai an toàn');
  // What is being written stays while another part is looked at.
  await page.click('[data-part="periods"]');
  await ui.hours(null, 'form');
  assert.equal((await labels()).at(-2), 'Đai an toàn còn tốt');
  await ui.shot('quan-ly-mau-cau-hoi');
  const lost = await ui.hold([{urlPattern: '*/v2/checklist/forms/*/versions', requestStage: 'Response'}], () => 'fail');
  await page.click('#hr-publish');
  await said('Chưa rõ máy chủ đã ghi chưa');
  await lost.end();
  await page.click('#hr-resend');
  await said('Đã công bố bản 2.');
  await page.see('Đang dùng bản 2', '#hr-version');
  const published = (await app.ok('A-M', 'v2/checklist/form')).versions;
  assert.equal(published.length, 2);
  assert.deepEqual(published[0].questions.map(q => [q.id, q.required]), [['Q2', true], ['Q3', true], ['Q4', true],
    ['Q6', true], ['Q5', false]]);
  await page.evaluate(`document.querySelectorAll('#hr-form details').forEach(e => e.open = true)`);
  assert.match(await page.text('[data-version="1"]'), /Đèn, còi/);
  // Another publication comes first.
  await page.fill('#hr-form [data-label]', 'Phanh và tay lái rất tốt');
  await page.fill('#hr-form-reason', 'Sửa chữ');
  await app.ok('A-M2', 'v2/checklist/forms/F-A/versions', {expectedVersion: 2, reason: 'Người khác sửa',
    questions: [{id: 'Q2', label: 'Phanh tốt', required: true}]});
  await page.click('#hr-publish');
  await said('Dữ liệu đã đổi trong lúc bạn xem.');
  await page.see('Đang dùng bản 3', '#hr-version');
  assert.deepEqual(await labels(), ['Phanh tốt']);
  assert.match(await page.text('#hr-lost'), /chưa được\s+công bố[^]*Phanh và tay lái rất tốt \(bắt buộc\)/);
  assert.equal(await page.evaluate(`document.querySelector('#hr-form-reason').value`), '');
  assert.equal((await app.ok('A-M', 'v2/checklist/form')).formVersion, 3);
  await ui.shot('quan-ly-mau-bi-doi');
});

step('two sites: each manager sees only its own vehicles, counts and form; the example is used once published', async () => {
  await ui.signOut();
  await app.rows('SET session_replication_role = replica');
  await app.rows(`DELETE FROM checklist_form WHERE site = 'B'`);
  await app.rows('SET session_replication_role = DEFAULT');
  await ui.signIn('B-M');
  await waiting(0);
  await ui.open('hours');
  await page.wait(`!!document.querySelector('[data-car]')`, 'the vehicles of B');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('[data-car]')].map(b => b.dataset.car)`), ['XN-21']);
  await ui.hours(null, 'form');
  assert.match(await page.text('#hr-version'), /Chưa công bố mẫu nào[^]*mẫu ví dụ[^]*sau khi bạn bấm Công bố/);
  assert.equal(await ui.count('#hr-form [data-label]'), 5);
  assert.equal((await app.ok('B-M', 'v2/checklist/form')).formVersion, 0, 'shown is not published');
  await page.fill('#hr-form-reason', 'Dùng mẫu ví dụ');
  await page.click('#hr-publish');
  await said('Đã công bố bản 1.');
  assert.equal((await app.ok('B-M', 'v2/checklist/form')).formVersion, 1);
  assert.equal((await app.ok('A-M', 'v2/checklist/form')).formVersion, 3);
});

step('W06: a vehicle that left is read only, and its old book stays readable after it returns', async () => {
  let minutes = 0;
  const move = async (from, to) => {
    // A vehicle cannot arrive and leave in the same instant.
    await app.at(NOW + ++minutes * 60_000);
    const asset = (await app.ok(from, 'v2/life')).assets.find(item => item.code === 'G' && item.lifecycle === 'ACTIVE');
    const {id} = await app.ok(from, 'v2/life/propose', {equipment: asset.id, version: asset.version, kind: 'TRANSFER',
      target: to[0], reason: 'Điều chuyển'});
    await app.ok(to, 'v2/life/decide', {id, action: 'ACCEPT', code: 'G', reason: 'Nhận'});
  };
  await move('A-M', 'B-M');
  await ui.signOut();
  await ui.signIn('A-M');
  await ui.hours('G', 'periods');
  assert.match(await page.text('#hr-detail'), /Chỉ xem: xe đã chuyển đi[^]*Sổ này chỉ còn xem/);
  assert.match(await page.text('[data-period="2030-03-02"]'), /11,000 giờ\s+Đã chốt bởi/);
  assert.equal(await ui.count('[data-close]'), 0);
  await page.click('[data-part="submissions"]');
  await page.wait(`document.querySelectorAll('#hr-detail [data-submission]').length === 3`, 'the submissions');
  assert.equal(await ui.count('[data-marking]'), 0);
  await page.click('[data-part="review"]');
  await page.wait(`!!document.querySelector('[data-state="RESOLVED"]')`, 'the old group');
  assert.equal(await ui.count('#hr-detail [data-action], #hr-detail input[type="radio"]'), 0);
  await ui.shot('quan-ly-so-chi-xem');
  // Back again: a new stay starts its own book, the old one is chosen from the list.
  await move('B-M', 'A-M');
  await page.click('#reload');
  await page.wait(`!!document.querySelector('#hr-book') && !!document.querySelector('#hr-nothing')`, 'the new stay');
  assert.equal(await ui.count('#hr-history'), 0);
  const old = await page.evaluate(`document.querySelector('#hr-book').options[1].value`);
  await page.fill('#hr-book', old);
  await page.wait(`!!document.querySelector('#hr-readonly') && !!document.querySelector('[data-state="RESOLVED"]')`,
    'the old book');
  await page.click('[data-part="submissions"]');
  await page.wait(`document.querySelectorAll('#hr-detail [data-submission]').length === 3`, 'its submissions');
  assert.equal(await ui.count('[data-marking]'), 0);
});

step('the stored books are what their entries give, and nothing on the pages failed', async () => {
  await replayed(app.db);
  assert.deepEqual(page.errors, []);
});

step('without the Checklist tables neither the menu entries nor the overview group are there', async () => {
  // As on a machine that has not had the new schema file yet. The server looks when it starts.
  await app.rows('ALTER TABLE checklist_book RENAME TO checklist_book_aside');
  await app.restart();
  await page.goto(app.server.base);
  const entriesShown = () => page.evaluate(`[...document.querySelectorAll('[data-menu]')].map(b => b.dataset.menu)`);
  await ui.signIn('A-M');
  await page.wait(`!!document.querySelector('main[data-loading="false"] [data-group]')`, 'the figures');
  assert.equal(await page.has('[data-group="reconcile"]'), false);
  assert.ok(!(await entriesShown()).includes('hours'));
  await ui.signOut();
  await ui.signIn('A-NV11');
  assert.ok((await entriesShown()).includes('report'));
  assert.ok(!(await entriesShown()).includes('checklist'));
});
