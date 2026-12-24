// B7 in the application, W02, W04 and W05 for the manager in a real Chrome, the less common cases: a proposal
// that can never be approved, a falling meter, two confirmations, decisions refused on screen, days chosen,
// more than one page of submissions, questions written on a form that was replaced, and the keyboard.
// node --test tests/b6/checklist_ui_decide.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {march, replayed, vn} from './checklist_lib.mjs';
import {screens} from './checklist_ui_lib.mjs';

const NOW = vn(march(31), '09:00');
let ui, app, page;
const reading = (equipment, day, meter, time = '06:05', extra) => app.submit(equipment, march(day), time, meter, extra);

before(async () => {
  ui = await screens('uidecide', NOW);
  ({app, page} = ui);
  await app.clone('A-M', 'A-M2', 'Quản lý hai');
  await ui.signIn('A-M');
}, {timeout: 400_000});
after(async () => { await ui?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const said = text => page.see(text, '#status');
// The vehicles are read when the section is entered.
const look = async (code, part) => {
  await ui.open('overview');
  await ui.hours(code, part);
};
const days = async (from, through) => {
  await page.fill('#hr-from', from);
  await page.fill('#hr-through', through);
  await page.click('#hr-range');
};
const period = day => page.text(`[data-period="${march(day)}"]`);
// 100, 101, 103 with day 2 closed.
const closed = async code => {
  await app.vehicle(code);
  await reading(code, 1, '100.000');
  const second = await reading(code, 2, '101.000');
  await reading(code, 3, '103.000');
  await app.lock(code, march(2));
  return second;
};

step('W05c: marked and confirmed by keyboard; the closed period\'s proposal says only rejecting is left', async () => {
  const second = await closed('C');
  await look('C', 'submissions');
  await ui.tabTo(`#open-${second.id}`);
  await ui.press('Enter');
  await ui.focused(`#mark-${second.id}`);
  await ui.type('Theo biên bản thay đồng hồ');
  await ui.tabTo('[data-action="mark"]');
  await ui.press('Enter');
  await said('Đã đánh dấu đồng hồ được thay.');
  await page.click('[data-part="review"]');
  await page.wait(`!!document.querySelector('[data-proposal]')`, 'the proposal');
  assert.match(await page.text('[data-proposal]'), /Đang dùng — 02\/03\/2030: 1,000 giờ[^]*Đồng hồ được báo thay, chờ xác nhận/);
  assert.match(await page.text('[data-proposal]'), /Chưa duyệt được vì còn việc đối soát liên quan/);
  assert.equal(await page.has('[data-action="approve"]'), false);
  await ui.tabTo('#hr-elapsed');
  await ui.type('5');
  await ui.tabTo('#hr-meter-reason');
  await ui.type('Thợ ghi 5 giờ');
  await ui.tabTo('[data-action="meter"]');
  await ui.press('Enter');
  await said('Đã xác nhận đồng hồ.');
  await page.wait(`!document.querySelector('#hr-meter') && !!document.querySelector('[data-proposal]')`, 'the proposal alone');
  const card = await page.text('[data-proposal]');
  assert.match(card, /Đề nghị — 02\/03\/2030: Thay đồng hồ, giờ đã xác nhận riêng/);
  assert.match(card, /Không duyệt được[^]*Hãy bác đề nghị để giữ số đã chốt/);
  assert.ok(!/chờ xác nhận|Chưa duyệt được/.test(card), card);
  assert.deepEqual([await ui.count('[data-action="approve"]'), await ui.count('[data-action="reject"]')], [0, 1]);
  await ui.shot('quan-ly-de-nghi-khong-duyet');
  await page.fill('[data-proposal] [data-reason]', 'Giữ số đã chốt');
  await page.click('[data-action="reject"]');
  await page.wait(`!!document.querySelector('#hr-nothing')`, 'nothing left');
});

step('W04: a month with a confirmed meter change has no total and says how to see one; the days after it have', async () => {
  await reading('C', 4, '104.500');
  await page.click('[data-part="periods"]');
  await page.see('Muốn xem tổng, hãy chọn khoảng ngày trước hoặc sau những ngày đó', '#hr-total');
  assert.match(await period(2), /1,000 giờ\s+Đã chốt bởi/);
  assert.match(await period(3), /Thay đồng hồ, giờ đã xác nhận riêng/);
  assert.match(await page.text('#hr-detail'), /1,000 giờ là một giờ/);
  await days(march(4), march(31));
  await page.see('Tổng giờ trong khoảng ngày: 1,500 giờ', '#hr-total');
  assert.equal(await ui.count('[data-period]'), 1);
  assert.equal(await page.has('#hr-confirmed'), false);
  await days(march(20), march(21));
  await page.see('chưa có kỳ nào trong khoảng ngày này', '#hr-total');
});

step('W04: a rejected proposal stops hiding the total once the mark is taken back', async () => {
  const second = await closed('U');
  await app.mark('U', second.id, true);
  const view = await app.issues('U');
  await app.ok('A-M', `v2/checklist/assets/U/proposals/${view.proposals[0].id}/decisions`, {book: view.book,
    expectedRevision: view.proposals[0].revision, action: 'REJECT', reason: 'Giữ số'});
  await look('U', 'periods');
  assert.match(await period(2), /đã bác: giữ số đã chốt, tổng có kỳ này vẫn ẩn/);
  await app.mark('U', second.id, false);
  await page.click('#reload');
  await page.see('Tổng giờ trong khoảng ngày: 3,000 giờ', '#hr-total');
  assert.match(await period(2), /đã bác: giữ số đã chốt\./);
});

step('W04: a period that does not meet its closed neighbour is not closed; the last proposal speaks for the day', async () => {
  await app.vehicle('K');
  await reading('K', 1, '100.000');
  await reading('K', 2, '110.000');
  await reading('K', 3, '125.000');
  await app.lock('K', march(2));
  await reading('K', 2, '108.000', '06:02');
  const answer = async action => {
    const view = await app.issues('K');
    await app.ok('A-M', `v2/checklist/assets/K/proposals/${view.proposals[0].id}/decisions`, {book: view.book,
      expectedRevision: view.proposals[0].revision, action, reason: 'Theo sổ'});
  };
  await answer('REJECT');
  await look('K', 'periods');
  assert.match(await page.text('#hr-total'), /kỳ đã chốt giữ số cũ, không khớp/);
  await page.click(`#close-${march(3)}`);
  await page.click('#hr-close-yes');
  await said('không khớp mốc với kỳ đã chốt liền kề. Chưa ghi.');
  await page.wait(`!document.querySelector('.confirm')`, 'the question to go');
  await reading('K', 2, '107.000', '06:01');
  await answer('APPROVE');
  await page.click('#reload');
  await page.see('Tổng giờ trong khoảng ngày: 25,000 giờ', '#hr-total');
  assert.match(await period(2), /7,000 giờ[^]*Đã duyệt điều chỉnh/);
  assert.ok(!(await period(2)).includes('đã bác'));
});

step('K08: 25,001 hours warn and 25,000 do not; a falling meter is confirmed, twice, and nothing reads as waiting', async () => {
  await app.vehicle('F');
  const first = await reading('F', 1, '100.000');
  await reading('F', 2, '125.000');
  await reading('F', 3, '150.001');
  await reading('F', 4, '7.000');
  await look('F', 'periods');
  assert.ok(!(await period(2)).includes('Vượt quá'));
  assert.match(await period(3), /25,001 giờ[^]*Vượt quá 25 giờ/);
  assert.match(await period(4), /Chỉ số giảm, chờ xác nhận đồng hồ/);
  assert.match(await page.text('#hr-total'), /chỉ số giảm chưa được xác nhận/);
  await page.click('[data-part="review"]');
  await page.wait(`!!document.querySelector('#hr-meter')`, 'the meter');
  assert.match(await page.text('#hr-meter'), /Chỉ số giảm so với mốc trước[^]*03\/03\/2030 · 150,001[^]*04\/03\/2030 · 7,000/);
  assert.equal(await page.has('#hr-nofirst'), false);
  // A figure that could be a thousand is not taken.
  await page.fill('#hr-meter-reason', 'Đồng hồ về không');
  await page.fill('#hr-elapsed', '1.250');
  await page.click('[data-action="meter"]');
  await page.see('Không dùng dấu chấm', '#hr-meter');
  await ui.focused('#hr-elapsed');
  await page.fill('#hr-elapsed', '6,5');
  await ui.shot('quan-ly-chi-so-giam');
  await page.click('[data-action="meter"]');
  await said('Đã xác nhận đồng hồ.');
  await reading('F', 5, '9.000');
  await reading('F', 6, '1.000');
  await app.confirm('F', '3.000', '1.000');
  const late = await reading('F', 1, '99.000', '12:00');
  await look('F', 'periods');
  for (const day of [4, 6]) assert.match(await period(day), /Thay đồng hồ, giờ đã xác nhận riêng/);
  assert.match(await period(5), /2,000 giờ/);
  assert.ok(!/chờ xác nhận|chưa được xác nhận/.test(await page.text('#hr-detail')));
  await page.click('[data-part="review"]');
  await page.see('99,000 giờ', '#hr-historical');
  await page.click('[data-part="submissions"]');
  await page.wait(`document.querySelectorAll('[data-submission]').length === 7`, 'the submissions');
  assert.match(await page.text(`[data-submission="${late.id}"]`), /quản lý đã xác nhận đồng hồ ở mốc sau lượt này/);
  // Settled readings offer no mark; the confirmed one itself is refused with the reason.
  assert.equal(await page.has(`#open-${first.id}`), false);
  assert.equal(await ui.count('[data-marking]'), 1);
  await page.click('[data-marking]');
  await page.fill('#hr-detail [data-reason]', 'Thử');
  await page.click('[data-action="mark"]');
  await said('Lượt này thuộc phần đã xác nhận đồng hồ, không đánh dấu hay bác dấu được nữa. Chưa ghi.');
});

step('W05: the very first reading marked: taking the mark back is what makes it the first point', async () => {
  await app.vehicle('E');
  await reading('E', 1, '3.000', '06:05', {meterChanged: true});
  await look('E', 'review');
  assert.match(await page.text('#hr-nofirst'), /hãy bác dấu/);
  await page.fill('[data-mark] [data-reason]', 'Lượt đầu tiên');
  await page.click('[data-action="unmark"]');
  await page.wait(`!!document.querySelector('#hr-nothing')`, 'nothing left');
  await page.click('[data-part="periods"]');
  await page.wait(`document.querySelector('[data-period]')?.innerText.includes('Mốc đầu của sổ')`, 'the first point');
});

step('what the page says of a vehicle follows its details, and a vehicle that has just left is not written', async () => {
  await app.vehicle('L');
  await reading('L', 1, '10.000');
  await look('E', 'review');
  await reading('L', 2, '11.000');
  await reading('L', 2, '12.000');
  await page.click('[data-car="L"]');
  await page.wait(`!!document.querySelector('#hr-detail fieldset')`, 'the group');
  await page.see('Cần đối soát: 1 nhóm trùng giờ', '#hr-detail > p');
  await app.resolve('L', 'EXCLUDE_ALL');
  await reading('L', 3, '13.000');
  await page.click('[data-part="periods"]');
  await page.wait(`!!document.querySelector('#close-${march(3)}')`, 'a period to close');
  await page.click(`#close-${march(3)}`);
  const asset = (await app.ok('A-M', 'v2/life')).assets.find(item => item.code === 'L');
  const {id} = await app.ok('A-M', 'v2/life/propose', {equipment: asset.id, version: asset.version, kind: 'RETIRE',
    target: null, reason: 'Thanh lý'});
  await app.ok('A-M', 'v2/life/decide', {id, action: 'ACCEPT', reason: 'Đồng ý'});
  await page.click('#hr-close-yes');
  await said('Phần này chỉ còn xem');
  await page.see('Chỉ xem: xe đã thanh lý', '#hr-detail');
  assert.equal(await ui.count('[data-close]'), 0);
});

step('refused and then not read again: the page does not claim fresh data', async () => {
  await app.vehicle('N');
  await reading('N', 1, '10.000');
  await reading('N', 2, '11.000');
  await look('N', 'periods');
  await page.click(`#close-${march(2)}`);
  await app.lock('N', march(2));
  const net = await ui.hold([{urlPattern: '*/v2/checklist/assets/N/issues*'}], () => 'fail');
  await page.click('#hr-close-yes');
  await said('chưa tải lại được. Hãy bấm Tải lại.');
  await net.end();
  await page.click('#reload');
  await page.wait(`document.querySelector('[data-period="${march(2)}"]')?.innerText.includes('Đã chốt bởi')`, 'closed');
});

step('W04: more than a hundred submissions: the next page adds to the days on screen, each once', async () => {
  await app.vehicle('H');
  for (let i = 0; i < 101; i++) {
    await reading('H', 1 + i % 20, null, `07:${String(Math.floor(i / 20)).padStart(2, '0')}`);
  }
  await look('H', 'submissions');
  assert.equal(await ui.count('[data-submission]'), 100);
  // Days typed and not asked for yet do not change what the next page is of.
  await page.fill('#hr-from', march(15));
  await page.click('#hr-more');
  await page.wait(`document.querySelectorAll('[data-submission]').length === 101`, 'the last one');
  assert.equal(await page.evaluate(`new Set([...document.querySelectorAll('[data-submission]')]
    .map(e => e.dataset.submission)).size`), 101);
  assert.equal(await page.has('#hr-more'), false);
});

step('W02: questions written on a form replaced meanwhile are listed, also after looking elsewhere', async () => {
  await ui.hours(null, 'form');
  await ui.tabTo('#hr-form [data-row="0"] [data-label]');
  await ui.type(' và sạch');
  await ui.tabTo('[data-row="4"] [data-remove]');
  await ui.press('Enter');
  await ui.focused('#hr-add');
  await page.click('[data-part="periods"]');
  await app.ok('A-M2', 'v2/checklist/forms/F-A/versions', {expectedVersion: 1, reason: 'Người khác sửa',
    questions: [{id: 'Q2', label: 'Phanh tốt', required: true}]});
  await ui.hours(null, 'form');
  await page.see('Đang dùng bản 2', '#hr-version');
  assert.match(await page.text('#hr-lost'), /và sạch/);
  await page.click('[data-part="periods"]');
  await ui.hours(null, 'form');
  assert.match(await page.text('#hr-lost'), /và sạch/);
  await page.fill('#hr-form-reason', 'Dùng bản mới');
  await page.click('#hr-publish');
  await said('Đã công bố bản 3.');
  await page.see('Đang dùng bản 3', '#hr-version');
  assert.equal(await page.has('#hr-lost'), false);
  // Nothing written, another version: nothing to list.
  await page.click('[data-part="periods"]');
  await app.ok('A-M2', 'v2/checklist/forms/F-A/versions', {expectedVersion: 3, reason: 'Người khác sửa',
    questions: [{id: 'Q2', label: 'Phanh rất tốt', required: true}]});
  await ui.hours(null, 'form');
  await page.see('Đang dùng bản 4', '#hr-version');
  assert.equal(await page.has('#hr-lost'), false);
});

step('the stored books are what their entries give, and nothing on the pages failed', async () => {
  await replayed(app.db);
  assert.deepEqual(page.errors, []);
});
