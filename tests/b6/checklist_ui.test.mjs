// B7 in the application, the whole chain in a real Chrome ("Chung" of docs/specs/B7_APP.md): two days recorded,
// the right period, a meter change, its confirmation, a later period closed, the maintenance schedule waiting.
// node --test tests/b6/checklist_ui.test.mjs      (SHOTS=<folder> keeps screenshots)
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {march, replayed, vn} from './checklist_lib.mjs';
import {quote, screens} from './checklist_ui_lib.mjs';

let ui, app, page, schedule;

before(async () => {
  ui = await screens('uichain', vn(march(1), '06:10'));
  ({app, page} = ui);
  await app.vehicle('T1');
  schedule = (await app.ok('A-M', 'v2/cycle', {action: 'CREATE', equipment: 'T1', system: 'THỦY LỰC', kind: 'SERVICE',
    job: 'Thay dầu thủy lực', months: null, hours: 250, completed: '2030-01-01', completedMeter: 100, currentMeter: 100,
    reason: 'Theo sổ tay'})).id;
}, {timeout: 400_000});
after(async () => { await ui?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 90_000}, run);
const submissions = async () => (await app.rows(`SELECT count(*)::integer AS total FROM checklist_entry
  WHERE kind = 'SUBMISSION'`))[0].total;

async function record(day, meter, extra) {
  await app.at(vn(march(day), '06:10'));
  await ui.signIn('A-NV11');
  await ui.vehicle('T1');
  assert.equal(await ui.value('#cl-at'), `${march(day)}T06:10`, 'the time offered is the server\'s');
  await ui.fill(meter);
  if (extra) await extra();
  await ui.send();
  const said = await page.text('#cl-receipt');
  await ui.signOut();
  return said;
}

step('two days are recorded and the manager sees the one hour between them', async () => {
  assert.match(await record(1, '100'), /Đã nhận lượt của xe T1[^]*Đồng hồ: 100,000 giờ[^]*Tính giờ: Đã tính/);
  await record(2, '101');
  await ui.signIn('A-M');
  await ui.hours('T1', 'periods');
  assert.match(await page.text('[data-period="2030-03-02"]'), /02\/03\/2030 · 1,000 giờ\s+Đang mở/);
  assert.match(await page.text('[data-period="2030-03-01"]'), /Mốc đầu của sổ, chưa tính giờ/);
  assert.equal(await page.text('#hr-total'), 'Tổng giờ trong khoảng ngày: 1,000 giờ');
  await ui.shot('chuoi-ky-gio-may');
});

step('the schedule page offers the newest reading and saves nothing by itself', async () => {
  await ui.open('cycle');
  await page.click(`[data-cycle="${schedule}"]`);
  await page.see('Checklist ghi mới nhất: 101 giờ, ngày 02/03/2030.', '.operation');
  await page.click('.operation [data-use]');
  assert.equal(await ui.value('#reading'), '101');
  await ui.shot('chuoi-lich-bao-duong-goi-y');
  assert.equal((await app.rows('SELECT current_meter::float8 AS meter FROM maintenance_cycle'))[0].meter, 100);
  await ui.signOut();
});

step('the operator reports a replaced meter and is told the figure waits', async () => {
  const said = await record(3, '5', async () => {
    await page.click('#cl-changed');
  });
  assert.match(said, /đã báo đồng hồ vừa được thay/);
  assert.match(said, /Chờ đối soát: đồng hồ được báo thay, chờ quản lý xác nhận/);
  assert.equal(await submissions(), 3);
});

step('the overview leads to the vehicle; the manager confirms the meter against the server\'s reading', async () => {
  await ui.signIn('A-M');
  await page.click('[data-group="reconcile"]');
  assert.match(await page.text('[data-list="reconcile"]'), /T1\s+Đồng hồ chờ xác nhận/);
  await ui.shot('chuoi-tong-quan-doi-soat');
  await page.click('[data-list="reconcile"] [data-row="T1"]');
  await page.wait(`!!document.querySelector('#hr-meter') && !!document.querySelector('[data-part="review"][aria-pressed="true"]')`,
    'the meter to confirm');
  await ui.focused('#hr-detail');
  assert.match(await page.text('#hr-meter'), /Mốc tốt cuối: 02\/03\/2030 · 101,000 · Lái xe mẫu 11 \(A-NV11\)/);
  assert.match(await page.text('#hr-current'), /^03\/03\/2030 · 5,000 · /);
  // Without a figure, then without a reason: the keyboard goes to what is missing.
  await page.click('[data-action="meter"]');
  await ui.focused('#hr-meter-reason');
  await page.fill('#hr-meter-reason', 'Thay đồng hồ ngày 02/03');
  await page.click('[data-action="meter"]');
  await ui.focused('#hr-elapsed');
  await page.fill('#hr-elapsed', '3');
  await ui.shot('chuoi-xac-nhan-dong-ho');
  await page.click('[data-action="meter"]');
  await page.see('Đã xác nhận đồng hồ.', '#status');
  await page.wait(`!!document.querySelector('#hr-nothing')`, 'nothing left to reconcile');
  assert.match(await page.text('#hr-history'), /Xác nhận đồng hồ: đã chạy 3,000 giờ, chỉ số mới 5,000/);
  await ui.open('overview');
  await page.wait(`document.querySelector('[data-group="reconcile"] strong')?.innerText === '0'`, 'no vehicle waiting');
});

step('the maintenance schedule counted in hours now waits for the hours to be confirmed', async () => {
  await ui.open('cycle');
  await page.click(`[data-cycle="${schedule}"]`);
  await page.see('Chờ xác nhận giờ', '#due');
  const history = await page.text('#history');
  assert.match(history, /Thay đồng hồ theo Checklist/);
  await ui.shot('chuoi-lich-cho-xac-nhan');
  await ui.signOut();
});

step('the next day counts from the new meter, and the manager closes that period', async () => {
  await record(4, '7,0');
  await ui.signIn('A-M');
  await ui.hours('T1', 'periods');
  assert.match(await page.text('[data-period="2030-03-04"]'), /04\/03\/2030 · 2,000 giờ/);
  assert.match(await page.text('#hr-confirmed'), /không cộng vào tổng[^]*3,000 giờ, chỉ số mới 5,000/);
  await page.click('[data-period="2030-03-04"] [data-close]');
  const asked = await page.text('[data-period="2030-03-04"] .confirm');
  for (const part of ['T1', '04/03/2030', '2,000 giờ']) assert.ok(asked.includes(part), part);
  await ui.focused('#hr-close-yes');
  await ui.shot('chuoi-xac-nhan-chot');
  await page.click('#hr-close-yes');
  await page.see('Đã chốt kỳ 04/03/2030.', '#status');
  await page.wait(`document.querySelector('[data-period="2030-03-04"]')?.innerText.includes('Đã chốt bởi')`, 'closed');
  assert.equal(await ui.count('[data-period="2030-03-04"] [data-close]'), 0);
  await ui.shot('chuoi-ky-da-chot');
  await ui.signOut();
});

step('W05: a reading with three decimals is offered to the schedule cut to two, never rounded up', async () => {
  await record(5, '7,129');
  await ui.signIn('A-M');
  await ui.open('cycle');
  await page.click(`[data-cycle="${schedule}"]`);
  await page.see('Checklist ghi mới nhất: 7,12 giờ, ngày 05/03/2030.', '.operation');
  await page.click('.operation [data-use]');
  assert.equal(await ui.value('#reading'), '7.12');
  await ui.signOut();
});

step('the stored book is what its entries give, and nothing on the pages failed', async () => {
  assert.equal(await submissions(), 5);
  await replayed(app.db);
  assert.deepEqual(page.errors, []);
});
