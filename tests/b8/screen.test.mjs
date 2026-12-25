// B8 in Chrome: the report page used as a manager uses it, at phone and computer width, and the Excel file it
// downloads compared cell by cell with what is on screen. SHOTS=<folder> keeps a picture of each state.
// node --test tests/b8/screen.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {until} from '../b6/browser.mjs';
import {march, send, vn} from '../b6/checklist_lib.mjs';
import {quote, screens} from '../b6/checklist_ui_lib.mjs';
import {ROOT} from '../b6/lib.mjs';

const NOW = vn('2030-03-20', '09:00');
const LONG = 'Sửa bơm thủy lực =1+1 <b>"đậm"</b> & \'nháy\' — ' + 'rất dài '.repeat(30) + 'x'.repeat(120);
let ui, app, page, downloads;

before(async () => {
  ui = await screens('report-ui', NOW);
  ({app, page} = ui);
  // The computer of the manager is far from Vietnam: every day and time shown and written stays Vietnam's.
  await page.send('Emulation.setTimezoneOverride', {timezoneId: 'America/Los_Angeles'});
  downloads = await mkdtemp(join(tmpdir(), 'v2-report-'));
  await data();
}, {timeout: 400_000});
after(async () => {
  await ui?.close();
  if (downloads) await rm(downloads, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 120_000}, run);

async function ticket(equipment, description, opened, closed = null) {
  const id = randomBytes(16).toString('hex');
  await app.db.query(`INSERT INTO repair(site, id, equipment, reporter, assignee, description, state, version,
      opened_ms, work, closed_ms) VALUES ('A', $1, $2, 'A-M', 'A-NV13', $3, $4, $5, $6, $7, $8)`,
  [id, equipment, description, closed === null ? 'ASSIGNED' : 'CLOSED', closed === null ? 2 : 3, opened,
    closed === null ? null : 'Đã thay ống dẫn dầu', closed]);
  return id;
}

let first;
async function data() {
  for (const code of ['R2', 'R3', 'R7']) await app.vehicle(code, null);
  await app.vehicle('H1');
  await app.vehicle('B1');
  first = await ticket('R2', LONG, vn('2030-03-02', '08:00'), vn('2030-03-02', '12:00'));
  await ticket('R2', 'Thay lốp', vn('2030-03-02', '10:00'), vn('2030-03-02', '14:00'));
  await ticket('R3', 'Đèn pha không sáng', vn('2030-03-04', '07:00'));
  await ticket('R7', 'Giờ đóng nhập sai', vn('2030-03-05', '10:00'), vn('2030-03-05', '09:00'));
  for (const [day, meter] of [[1, '100.000'], [2, '101.000'], [3, '103.000']]) {
    await app.submit('H1', march(day), '06:10', meter);
  }
  await app.submit('B1', march(1), '06:10', '50.000', {member: 'A-NV11'});
  const create = async (equipment, system, extra) => (await app.ok('A-M', 'v2/cycle', {action: 'CREATE', equipment,
    system, kind: 'SERVICE', job: 'Thay dầu ' + system, completed: '2030-01-01', completedMeter: null,
    currentMeter: null, months: 1, hours: null, reason: 'Lịch thử', ...extra})).id;
  await create('R2', 'THỦY LỰC', {});
  const linked = await create('H1', 'ĐỘNG CƠ', {months: 3, hours: 250, completedMeter: 100, currentMeter: 120});
  const id = (await app.ok('A-M', 'v2/plan', {action: 'CREATE', equipment: 'H1', description: 'Bảo dưỡng động cơ',
    dueMs: NOW + 86_400_000, reason: 'Lịch thử'})).id;
  const version = async () => (await app.rows('SELECT version FROM repair WHERE id = $1', [id]))[0].version;
  await app.ok('A-M', `v1/repairs/${id}/assign`, {version: await version(), assignee: 'A-NV13'});
  await app.ok('A-M', 'v2/cycle', {action: 'LINK', id: linked, revision: 1, repairId: id, reason: 'Gắn thử'});
  await app.ok('A-NV13', `v1/repairs/${id}/close`, {version: await version(), work: 'Thay dầu và lọc'});
}

const ready = () => page.wait(`document.querySelector('main.report')?.dataset.loading === 'false'
  && !!document.querySelector('#rp-summary')`, 'the report');
const status = text => page.wait(`document.querySelector('#status')?.innerText.includes(${quote(text)})`, text);
const figures = () => page.evaluate(`document.querySelectorAll('#rp-summary, [data-table], #rp-excel').length`);
// The rows of one table on screen: the first column, then each labelled value.
const table = id => page.evaluate(`[...document.querySelectorAll('[data-table="${id}"] [data-entry]')].map(entry =>
  [entry.querySelector('strong').textContent, ...[...entry.querySelectorAll('dd')].map(value => value.textContent)])`);
const rowOf = async (id, code) => (await table(id)).find(row => row[0] === code);
const view = async () => {
  await page.click('#rp-view');
  await ready();
};

step('the menu opens the report of this month by itself, at both widths', async () => {
  await ui.signIn('A-M');
  await ui.open('reports');
  await ready();
  assert.deepEqual([await ui.value('#rp-from'), await ui.value('#rp-through'), await ui.value('#rp-vehicle')],
    ['2030-03-01', '2030-03-31', '']);
  await status('Số liệu lúc 09:00:00 20/03/2030 (giờ Việt Nam).');
  assert.match(await page.text('#rp-summary'), /Địa điểm A · 01\/03\/2030 đến 31\/03\/2030 · Mọi xe[\s\S]*số tới lúc xem/);
  assert.equal((await rowOf('repairs', 'R2'))[6], '6,00');
  // Still open, since 07:00 on 04/03: 16 days and 2 hours, given apart from the closed ones.
  assert.deepEqual((await rowOf('repairs', 'R3')).slice(6, 10), ['0,00', '386,00', '386,00', '1']);
  assert.deepEqual((await rowOf('repairs', 'R2')).slice(6, 10), ['6,00', '0,00', '6,00', '0']);
  assert.deepEqual((await rowOf('repairs', 'R7')).slice(6), ['Cần đối soát', 'Cần đối soát', 'Cần đối soát', '0', '1']);
  assert.deepEqual((await rowOf('repairs', 'Cộng các xe')).slice(6, 9), Array(3).fill('Không cộng giữa các xe'));
  assert.match(await page.text('[data-table="repairs"]'), /Giờ thêm của phiếu đang mở, tạm tính[\s\S]*Tổng giờ có phiếu mở/);
  assert.match(await page.text('[data-table="repairs"]'), /không phải thời gian ngừng vận hành[\s\S]*không có phiếu trong khoảng: \d+/i);
  assert.equal((await rowOf('hours', 'H1'))[3], '3,000');
  assert.deepEqual((await rowOf('hours', 'B1')).slice(3, 5), ['Chưa hiện tổng giờ', 'mới có mốc đầu, chưa có giờ']);
  assert.deepEqual((await rowOf('hours', 'R2')).slice(2), ['Chưa có số liệu', 'Không có kỳ nào trong khoảng ngày này']);
  assert.match(await page.text('[data-table="hours"]'), /1 dòng có tổng giờ, \d+ dòng chưa có\./);
  assert.match(await page.text('[data-table="hours"]'), /1,000 giờ là một giờ/);
  assert.equal((await rowOf('schedules', 'R2'))[4], 'Đến hạn');
  assert.deepEqual((await rowOf('done', 'H1')).slice(4), ['20/03/2030', 'Thay dầu và lọc', 'Thợ sửa mẫu 13 (A-NV13)']);
  assert.equal(await page.evaluate(`document.querySelector('[data-count="Đến hạn"] strong').textContent`), '1');
  // Text that looks like markup or a formula is shown as typed.
  assert.equal((await table('tickets')).find(row => row[1] === LONG)?.[0], 'R2');
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-table] b').length`), 0);
  await ui.shot('report');
});

step('the history page gives the same time for the same tickets', async () => {
  await ui.open('flow');
  await page.click(`[data-ticket="${first}"]`);
  await page.click('#history');
  await page.see('360 phút dừng', '#downtime');
  await ui.open('reports');
  await ready();
  assert.equal((await rowOf('repairs', 'R2'))[6], '6,00');
});

step('changing a filter takes the figures away; the keyboard alone asks again; one vehicle is shown', async () => {
  const chosen = await page.evaluate(`[...document.querySelectorAll('#rp-vehicle option')]
    .find(option => option.textContent.startsWith('H1')).value`);
  await page.fill('#rp-vehicle', chosen);
  await status('Bộ lọc đã đổi. Bấm Xem báo cáo.');
  assert.equal(await figures(), 0);
  await page.evaluate(`document.querySelector('#rp-from').focus()`);
  await ui.tabTo('#rp-through');
  await ui.tabTo('#rp-vehicle');
  await ui.tabTo('#rp-view');
  await ui.press('Enter');
  await ready();
  assert.match(await page.text('#rp-summary'), / · H1\n/);
  assert.deepEqual((await table('repairs')).map(row => row[0]), ['H1']);
  assert.deepEqual((await table('hours')).map(row => row[0]), ['H1']);
  assert.equal((await table('schedules')).length, 1);
  assert.match(await page.text('[data-table="tickets"]'), /Bảo dưỡng động cơ/);
  assert.doesNotMatch(await page.text('[data-table="repairs"]'), /không có phiếu trong khoảng/i);
  await ui.shot('report-one-vehicle');
  // A range with nothing: every table says so and shows no zero in place of a missing figure.
  await page.fill('#rp-from', '2029-05-01');
  await page.fill('#rp-through', '2029-05-31');
  await view();
  assert.match(await page.text('[data-table="tickets"]'), /Không có phiếu nào trong khoảng ngày này\./);
  assert.match(await page.text('[data-table="done"]'), /Không có việc bảo dưỡng nào hoàn tất/);
  assert.equal((await rowOf('hours', 'H1'))[2], 'Chưa có số liệu');
  await ui.shot('report-empty-range');
  await page.fill('#rp-vehicle', '');
  await page.fill('#rp-from', '2030-03-01');
  await page.fill('#rp-through', '2030-03-31');
  await view();
});

step('a refused or lost answer shows why and no figure', async () => {
  for (const [from, through, text] of [['2029-01-01', '2030-03-31', 'Khoảng ngày dài quá 366 ngày.'],
    ['2030-03-10', '2030-03-09', 'Khoảng ngày chưa hợp lệ'], ['2030-03-21', '2030-03-31', 'Khoảng ngày chưa hợp lệ']]) {
    await page.fill('#rp-from', from);
    await page.fill('#rp-through', through);
    await page.click('#rp-view');
    await status(text);
    assert.equal(await figures(), 0, text);
  }
  await ui.shot('report-refused');
  await page.fill('#rp-from', '2030-03-01');
  await page.fill('#rp-through', '2030-03-31');
  for (const [what, text] of [['fail', 'Không tải được báo cáo.'], ['busy', 'Máy chủ đang bận.']]) {
    const hold = await ui.hold([{urlPattern: '*/v2/report*'}], () => what);
    await page.click('#rp-view');
    await status(text);
    assert.equal(await figures(), 0, what);
    await hold.end();
  }
  // Too long to calculate: said with what to do about it, and a vehicle can still be chosen from the answer.
  page.on('Fetch.requestPaused', ({requestId}) => page.send('Fetch.fulfillRequest', {requestId, responseCode: 422,
    body: Buffer.from('{"code":"REPORT_TIME","vehicles":[{"id":"H1","code":"H1","name":null,"lifecycle":"ACTIVE"}]}')
      .toString('base64')}));
  await page.send('Fetch.enable', {patterns: [{urlPattern: '*/v2/report*'}]});
  await page.click('#rp-view');
  await status('Lập báo cáo mất quá lâu. Hãy chọn một xe.');
  assert.equal(await figures(), 0);
  await page.send('Fetch.disable');
  await page.fill('#rp-vehicle', 'H1');
  await view();
  assert.deepEqual((await table('repairs')).map(row => row[0]), ['H1']);
  await page.fill('#rp-vehicle', '');
  await view();
});

step('while loading there is no Excel button, and a late answer never replaces the newer one', async () => {
  // Held with their answers already made, so that a released one is on the page before the page is looked at.
  const hold = await ui.hold([{urlPattern: '*/v2/report*', requestStage: 'Response'}]);
  await page.click('#rp-view');
  const old = await hold.next();
  assert.deepEqual([await figures(), await page.text('#status')], [0, 'Đang lập báo cáo…']);
  assert.equal(await page.evaluate(`document.querySelector('#rp-view').disabled`), true);
  const chosen = await page.evaluate(`[...document.querySelectorAll('#rp-vehicle option')]
    .find(option => option.textContent.startsWith('R2')).value`);
  await page.fill('#rp-vehicle', chosen);
  await page.click('#rp-view');
  const newer = await hold.next();
  await hold.release(newer);
  await ready();
  // The page dropped the older request; letting it go now changes nothing.
  await hold.release(old).catch(() => {});
  await ui.settled();
  assert.match(await page.text('#rp-summary'), / · R2\n/);
  assert.deepEqual((await table('repairs')).map(row => row[0]), ['R2']);
  await hold.end();
  await page.fill('#rp-vehicle', '');
  await view();
});

// ---------------------------------------------------------------- the Excel file

const whole = digits => new Intl.NumberFormat('vi-VN', {minimumFractionDigits: digits, maximumFractionDigits: digits});
const moment = new Intl.DateTimeFormat('vi-VN', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit',
  minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'UTC'});
// A cell of the file as the page writes such a value.
function written(cell) {
  if (cell.t === 's') return cell.v;
  if (cell.t === 'd') {
    // The file holds Vietnam's clock.
    if (cell.f === 'dd/mm/yyyy') return cell.v.slice(0, 10).split('-').reverse().join('/');
    return moment.format(Date.parse(cell.v + 'Z'));
  }
  assert.equal(cell.t, 'n', JSON.stringify(cell));
  return whole({'#,##0': 0, '#,##0.00': 2, '#,##0.000': 3}[cell.f]).format(cell.v);
}

async function download(press) {
  for (const name of await readdir(downloads)) await rm(join(downloads, name));
  await press();
  await status('Đã tạo tệp ');
  const name = /Đã tạo tệp (.+)\.$/.exec(await page.text('#status'))[1];
  await until(async () => (await readdir(downloads)).includes(name), 'the file ' + name);
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const done = spawnSync(python, ['-B', join(ROOT, 'tests', 'b8', 'read_xlsx.py'), join(downloads, name)],
    {encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024});
  assert.equal(done.status, 0, done.stderr ?? String(done.error));
  return {name, book: JSON.parse(done.stdout)};
}

const SHEETS = {'Sửa chữa theo xe': 'repairs', 'Phiếu': 'tickets', 'Giờ máy': 'hours', 'Lịch bảo dưỡng': 'schedules',
  'Bảo dưỡng đã làm': 'done'};

// Every row and every cell of every sheet against the table on screen.
async function sameAsScreen(book) {
  assert.deepEqual(book.sheets.map(sheet => sheet.name), ['Thông tin', ...Object.keys(SHEETS)]);
  for (const sheet of book.sheets.slice(1)) {
    const id = SHEETS[sheet.name];
    const [header, ...rows] = sheet.rows;
    const shown = await table(id);
    if (!shown.length) {
      assert.equal((await page.text(`[data-table="${id}"] .empty`)), rows[0][0].v, id);
      continue;
    }
    // On screen a vehicle without machine hours shows only what says something about it.
    const bare = row => id === 'hours' && row[2] === 'Chưa có số liệu';
    assert.deepEqual(rows.map(row => row.map(written)).map(row => bare(row) ? [0, 1, 3, 4].map(i => row[i]) : row), shown, id);
    const labels = await page.evaluate(`[...document.querySelectorAll('[data-table="${id}"] [data-entry]')]
      .map(entry => [...entry.querySelectorAll('dt')].map(label => label.textContent))
      .sort((left, right) => right.length - left.length)[0]`);
    const columns = header.map(cell => cell.v);
    assert.deepEqual(labels, labels.length === columns.length - 1 ? columns.slice(1) : [1, 3, 4].map(i => columns[i]), id);
  }
  return Object.fromEntries(book.sheets[0].rows.slice(1).map(row => [row[0].v, written(row[1])]));
}

step('the downloaded file holds what is on screen, cell by cell, and needs no server', async () => {
  await page.send('Page.setDownloadBehavior', {behavior: 'allow', downloadPath: downloads});
  const hold = await ui.hold([{urlPattern: '*/v2/*'}], () => 'fail');
  const {name, book} = await download(async () => {
    await page.evaluate(`document.querySelector('#rp-vehicle').focus()`);
    await ui.tabTo('#rp-excel');
    await ui.press('Enter');
  });
  assert.equal(hold.seen.length, 0, 'the file asked the server for something');
  await hold.end();
  assert.equal(name, 'bao-cao-A-2030-03-01-2030-03-31.xlsx');
  const told = await sameAsScreen(book);
  assert.deepEqual([told['Địa điểm'], told['Xe'], told['Số liệu lúc (giờ Việt Nam)']], ['A', 'Mọi xe', '09:00:00 20/03/2030']);
});

step('more than 200 tickets: 200 at a time on screen, all of them in the file; a chosen vehicle names the file', async () => {
  await app.db.query(`INSERT INTO repair(site, id, equipment, reporter, assignee, description, state, version,
      opened_ms, work, closed_ms)
    SELECT 'A', md5(n::text), 'R7', 'A-M', 'A-NV13', 'Phiếu số ' || n, 'CLOSED', 3, $1::bigint + n * 60000, 'Đã sửa',
      $1::bigint + n * 60000 + 30000 FROM generate_series(1, 450) n`, [vn('2030-03-10', '00:00')]);
  const chosen = await page.evaluate(`[...document.querySelectorAll('#rp-vehicle option')]
    .find(option => option.textContent.startsWith('R7')).value`);
  await page.fill('#rp-vehicle', chosen);
  await view();
  assert.equal((await table('tickets')).length, 200);
  assert.equal(await page.text('#rp-left'), 'Còn 251 phiếu chưa hiện. Tệp Excel có đủ.');
  const part = await download(() => page.click('#rp-excel'));
  assert.equal(part.name, 'bao-cao-A-2030-03-01-2030-03-31-R7.xlsx');
  assert.equal(part.book.sheets[2].rows.length, 452);
  await page.click('#rp-more');
  assert.equal((await table('tickets')).length, 400);
  assert.equal(await page.text('#rp-more'), 'Hiện thêm 51 phiếu');
  await ui.tabTo('#rp-more');
  await ui.press('Enter');
  assert.equal((await table('tickets')).length, 451);
  assert.equal(await page.has('#rp-more'), false);
  await sameAsScreen(part.book);
});

step('over 10,000 tickets there is a reason and no figure, and one vehicle can still be chosen', async () => {
  await app.db.query(`INSERT INTO repair(site, id, equipment, reporter, assignee, description, state, version,
      opened_ms, work, closed_ms)
    SELECT 'A', md5('x' || n), 'R3', 'A-M', 'A-NV13', 'Phiếu số ' || n, 'CLOSED', 3, $1::bigint + n, 'Đã sửa',
      $1::bigint + n + 1 FROM generate_series(1, 9600) n`, [vn('2030-03-12', '00:00')]);
  await page.fill('#rp-vehicle', '');
  await page.click('#rp-view');
  await status('Có quá 10.000 phiếu trong khoảng này. Hãy thu hẹp khoảng ngày hoặc chọn một xe.');
  assert.equal(await figures(), 0);
  await ui.shot('report-too-many');
  const chosen = await page.evaluate(`[...document.querySelectorAll('#rp-vehicle option')]
    .find(option => option.textContent.startsWith('H1')).value`);
  await page.fill('#rp-vehicle', chosen);
  await view();
  assert.deepEqual((await table('repairs')).map(row => row[0]), ['H1']);
});

step('a sign-in that no longer counts goes back to the sign-in screen', async () => {
  await app.db.query('UPDATE identity_session SET revoked_ms = $1 WHERE revoked_ms IS NULL', [NOW]);
  await page.click('#rp-view');
  await page.wait(`!!document.querySelector('#login')`, 'the sign-in screen');
  assert.equal(await figures(), 0);
  assert.deepEqual(page.errors, []);
});
