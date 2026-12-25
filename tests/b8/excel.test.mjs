// B8, X05: the Excel file the browser makes, read back by openpyxl. No database, server or browser.
// node --test tests/b8/excel.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {vn} from '../b6/checklist_lib.mjs';
import {B3, ROOT} from '../b6/lib.mjs';

let folder, xlsx;

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'v2-xlsx-'));
  const {build} = await import(pathToFileURL(createRequire(join(B3, 'package.json')).resolve('vite')));
  await build({configFile: false, root: B3, logLevel: 'silent',
    build: {ssr: 'web/report/xlsx.ts', outDir: join(folder, 'built'), emptyOutDir: true}});
  xlsx = await import(pathToFileURL(join(folder, 'built', 'xlsx.mjs')));
}, {timeout: 120_000});
after(() => rm(folder, {recursive: true, force: true}));

let count = 0;
async function read(report) {
  const bytes = await xlsx.workbook(report);
  const file = join(folder, `${++count}.xlsx`);
  await writeFile(file, bytes);
  // XLSX_KEEP=<folder> keeps the files, to open them in a spreadsheet program.
  if (process.env.XLSX_KEEP) await writeFile(join(process.env.XLSX_KEEP, `${count}.xlsx`), bytes);
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  const done = spawnSync(python, ['-B', join(ROOT, 'tests', 'b8', 'read_xlsx.py'), file],
    {encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024});
  assert.equal(done.status, 0, done.stderr ?? String(done.error));
  return JSON.parse(done.stdout);
}

const NASTY = 'Đã sửa hệ thống thủy lực <&> "nháy" \'đơn\'';
const ticket = (code, description, extra = {}) => ({id: code, equipment: code, code, description, state: 'CLOSED',
  openedMs: vn('2030-12-31', '08:00'), closedMs: vn('2030-12-31', '23:59:59.999'), assignee: 'A-NV13',
  work: description, review: false, ...extra});
const counts = {carried: 1, opened: 2, closed: 3, open: 0};
const repair = (code, extra = {}) => ({equipment: code, code, lifecycle: 'ACTIVE', ...counts, timeMs: 1_200_000,
  totalMs: 1_200_000, pending: 0, review: 0, ...extra});
const stay = (code, extra = {}) => ({equipment: code, code, lifecycle: 'ACTIVE', book: 'b', stayMs: 0, current: true,
  total: '12.345', periods: 3, closed: 1, first: {day: '2030-01-01', atMs: vn('2030-01-01', '06:10'), value: '100.000'},
  last: {day: '2030-01-04', atMs: vn('2030-01-04', '06:10'), value: '112.345'}, reasons: [], held: [], confirmed: [], ...extra});
const schedule = (code, extra = {}) => ({id: code, equipment: code, code, system: 'HỆ THỐNG ĐIỆN', job: 'Thay dầu',
  kind: 'SERVICE', date: '2031-02-28', meter: 250.5, currentMeter: 100.25, linked: false, due: false, soon: false,
  confirm: false, ...extra});

const FULL = {
  site: 'A', member: 'A-M', atMs: vn('2031-01-05', '09:00:01.500'), today: '2031-01-05', from: '2030-01-06',
  through: '2030-12-31', partial: false, equipment: null,
  vehicles: [{id: '001', code: '001', name: 'Xe 001', lifecycle: 'ACTIVE'}], names: {'A-M': 'Quản lý', 'A-NV13': '=Thợ'},
  repairs: {idle: 4, totals: {...counts, pending: 1, review: 1},
    rows: [repair('001'), repair('=1+1', {timeMs: 0, totalMs: 5_400_000, pending: 2, lifecycle: 'RETIRED'}),
      repair('+84', {timeMs: null, totalMs: null, review: 1, lifecycle: 'TRANSFERRED'}),
      repair('-2', {timeMs: 0, totalMs: 0}), repair('@SUM(A1)', {timeMs: 3 * 3_600_000, totalMs: 10 * 3_600_000, pending: 1})],
    tickets: [ticket('001', '=1+1'), ticket('=HYPERLINK("x")', NASTY), ticket('_x0041_', '_x0041_ và _x005F_'),
      ticket('+1', 'a\u0000b\u0001c\u000bd\u001fe\ufffef\ud800g\ndòng hai\r\nvà\ttab 🚜'),
      ticket('-1', '-1', {closedMs: null, assignee: null, work: null, state: 'REPORTED'}),
      ticket('@x', '@x', {openedMs: vn('2030-03-02', '10:00'), closedMs: vn('2030-03-02', '09:00'), review: true})]},
  hours: {rows: [stay('001'),
    stay('E1', {book: null, stayMs: null, current: false, total: null, periods: 0, closed: 0, first: null, last: null}),
    stay('H1', {total: null, reasons: ['MISSING_START'], first: null, last: null}),
    stay('R2', {total: null, reasons: ['REPLACED'], stayMs: vn('2029-05-01', '07:00'),
      held: [{day: '2030-05-02', reason: 'REPLACED', hours: null}],
      confirmed: [{day: '2030-05-02', fromDay: '2030-05-01', elapsed: '8.000', current: '101.000', reason: 'Thay',
        actor: 'A-M', recordedMs: 0}]}),
    stay('R3', {confirmed: ['2030-05-02', '2030-06-02'].map(day => ({day, fromDay: day, elapsed: '1.500',
      current: '1.000', reason: 'Thay', actor: 'A-M', recordedMs: 0}))})]},
  maintenance: {thresholds: {days: 30, hoursPercent: 10},
    schedules: [schedule('001', {due: true, confirm: true}), schedule('S2', {soon: true, linked: true}),
      schedule('S3', {date: null, meter: null, currentMeter: null}), schedule('S4', {date: '1900-03-01'}),
      schedule('S5', {date: '1900-02-28'})],
    done: [{equipment: '001', code: '001', system: 'PHANH', kind: 'OVERHAUL', job: 'Đại tu phanh', date: '1899-12-31',
      work: '=cmd|\'/c calc\'!A1', actor: 'A-NV13', atMs: 0}]},
};

const values = (sheet, from = 1) => sheet.rows.slice(from).map(row => row.map(cell => cell.v));
const DATE_TIME = 'dd/mm/yyyy hh:mm:ss', DATE = 'dd/mm/yyyy';

test('X05: six sheets with frozen, wide columns; every cell of the kind it says, no formula', async () => {
  const book = await read(FULL);
  assert.deepEqual(book.sheets.map(sheet => sheet.name),
    ['Thông tin', 'Sửa chữa theo xe', 'Phiếu', 'Giờ máy', 'Lịch bảo dưỡng', 'Bảo dưỡng đã làm']);
  for (const sheet of book.sheets) {
    assert.equal(sheet.frozen, 'A2', sheet.name);
    assert.ok(sheet.widths.every(width => width >= 8), `${sheet.name} ${sheet.widths}`);
    for (const row of sheet.rows) {
      for (const cell of row) {
        // Text of the Text format, so that it stays text when it is edited; numbers and times as themselves.
        if (cell.t === 's') assert.equal(cell.f, '@', `${sheet.name} ${cell.v}`);
        else assert.ok(cell.t === 'n' || cell.t === 'd', `${sheet.name} ${JSON.stringify(cell)}`);
      }
    }
  }
  const [information, repairs, tickets, hours, schedules, done] = book.sheets;
  const told = Object.fromEntries(values(information).map(row => [row[0], row[1]]));
  assert.deepEqual([told['Địa điểm'], told['Từ ngày'], told['Đến ngày'], told['Xe'], told['Số liệu lúc (giờ Việt Nam)'],
    told['Người xuất']], ['A', '2030-01-06T00:00:00', '2030-12-31T00:00:00', 'Mọi xe', '2031-01-05T09:00:01', 'Quản lý (A-M)']);
  assert.match(told['Sửa chữa'], /không phải thời gian ngừng vận hành/);
  assert.match(told['Lịch bảo dưỡng'], /30 ngày.*10% số giờ/);
  assert.match(told['Nhóm lịch'], /Đến hạn: 1; Sắp đến hạn: 1; Chờ xác nhận giờ: 1; Không thuộc nhóm nào: 3/);
  assert.equal(told['Dòng giờ máy'], '2 dòng có tổng giờ, 3 dòng chưa có.');

  // The titles too: the same figures under another title would say something else.
  assert.deepEqual(repairs.rows[0].map(cell => cell.v), ['Xe', 'Tình trạng xe', 'Còn mở từ trước', 'Mở trong khoảng',
    'Đóng trong khoảng', 'Còn mở lúc hết khoảng', 'Giờ của phiếu đã đóng', 'Giờ thêm của phiếu đang mở, tạm tính',
    'Tổng giờ có phiếu mở', 'Phiếu chưa đóng lúc xem', 'Phiếu cần đối soát']);
  assert.deepEqual(values(repairs), [
    ['001', 'Đang hoạt động', 1, 2, 3, 0, 1_200_000 / 3_600_000, 0, 1_200_000 / 3_600_000, 0, 0],
    ['=1+1', 'Đã thanh lý', 1, 2, 3, 0, 0, 1.5, 1.5, 2, 0],
    ['+84', 'Đã chuyển đi', 1, 2, 3, 0, 'Cần đối soát', 'Cần đối soát', 'Cần đối soát', 0, 1],
    ['-2', 'Đang hoạt động', 1, 2, 3, 0, 0, 0, 0, 0, 0],
    ['@SUM(A1)', 'Đang hoạt động', 1, 2, 3, 0, 3, 7, 10, 1, 0],
    ['Cộng các xe', 'Tất cả', 1, 2, 3, 0, 'Không cộng giữa các xe', 'Không cộng giữa các xe', 'Không cộng giữa các xe', 1, 1]]);
  assert.deepEqual(repairs.rows[1].slice(2, 8).map(cell => [cell.t, cell.f]).slice(0, 4),
    [['n', '#,##0'], ['n', '#,##0'], ['n', '#,##0'], ['n', '#,##0']]);
  assert.deepEqual(repairs.rows[1].slice(6, 9).map(cell => cell.f), ['#,##0.00', '#,##0.00', '#,##0.00']);

  const listed = values(tickets);
  assert.deepEqual([listed[0][0], listed[0][1]], ['001', '=1+1']);
  // 23:59:59.999 on the last day of the year stays on that day.
  assert.deepEqual([listed[0][3], tickets.rows[1][3].t, tickets.rows[1][3].f], ['2030-12-31T23:59:59', 'd', DATE_TIME]);
  assert.equal(listed[0][2], '2030-12-31T08:00:00');
  assert.deepEqual([listed[1][0], listed[1][1], listed[1][4]], ['=HYPERLINK("x")', NASTY, '=Thợ (A-NV13)']);
  // openpyxl gives the underscore that was guarded as it is written; Excel shows the text unchanged.
  assert.deepEqual([listed[2][0], listed[2][1]], ['_x005F_x0041_', '_x005F_x0041_ và _x005F_x005F_']);
  assert.equal(listed[3][1], 'a\ufffdb\ufffdc\ufffdd\ufffde\ufffdf\ufffdg\ndòng hai\r\nvà\ttab 🚜');
  assert.deepEqual(listed[4].slice(3), ['Chưa đóng', 'Chưa phân công', 'Chờ phân công', 'Chưa ghi', 'Không']);
  assert.match(listed[5][7], /Cần đối soát/);

  const machine = values(hours);
  assert.deepEqual(machine[0], ['001', 'Đang hoạt động', 'Lần ở hiện tại', 12.345, 'Đã đủ căn cứ', 3, 1,
    '2030-01-01T06:10:00', 100, '2030-01-04T06:10:00', 112.345, 'Không có', 'Không có']);
  assert.deepEqual([hours.rows[1][3].f, hours.rows[1][8].f], ['#,##0.000', '#,##0.000']);
  assert.deepEqual(machine[1].slice(2, 5), ['Chưa có số liệu', 'Chưa có số liệu', 'Không có kỳ nào trong khoảng ngày này']);
  assert.deepEqual(machine[1].slice(7, 11), ['Chưa có', 'Chưa có', 'Chưa có', 'Chưa có']);
  assert.deepEqual(machine[2].slice(3, 5), ['Chưa hiện tổng giờ', 'mới có mốc đầu, chưa có giờ']);
  assert.match(machine[3][2], /^Lần ở hiện tại, từ .*01\/05\/2029/);
  assert.match(machine[3][4], /thay đồng hồ/);
  assert.deepEqual(machine[3].slice(11), [8, '2030-05-02T00:00:00']);
  assert.deepEqual(machine[4].slice(11), ['02/05/2030: 1,500; 02/06/2030: 1,500', 'Nhiều lần']);

  const plan = values(schedules);
  assert.deepEqual(plan[0].slice(4), ['Đến hạn, Chờ xác nhận giờ', '2031-02-28T00:00:00', 250.5, 100.25, 'Không']);
  assert.deepEqual(plan[2].slice(4), ['Không thuộc nhóm nào', 'Không theo tháng', 'Chưa có mốc giờ', 'Chưa có', 'Không']);
  // Excel has no true calendar before 1 March 1900: earlier days are words.
  assert.deepEqual([plan[3][5], schedules.rows[4][5].t, plan[4][5], schedules.rows[5][5].t],
    ['1900-03-01T00:00:00', 'd', '28/02/1900', 's']);
  assert.equal(schedules.rows[1][5].f, DATE);
  assert.deepEqual(values(done)[0], ['001', 'PHANH', 'Đại tu', 'Đại tu phanh', '31/12/1899', '=cmd|\'/c calc\'!A1',
    '=Thợ (A-NV13)']);
});

test('X05: nothing in the range gives a row that says so; a part that is not installed has no sheet', async () => {
  const empty = {...FULL, partial: true, equipment: '001', names: undefined,
    repairs: {idle: 0, totals: {carried: 0, opened: 0, closed: 0, open: 0, pending: 0, review: 0}, rows: [], tickets: []},
    hours: {rows: []}, maintenance: {thresholds: {days: 30, hoursPercent: 10}, schedules: [], done: []}};
  const book = await read(empty);
  for (const sheet of book.sheets.slice(1)) {
    assert.equal(sheet.rows.length, 2, sheet.name);
    assert.match(sheet.rows[1][0].v, /^Không có /, sheet.name);
  }
  const told = Object.fromEntries(values(book.sheets[0]).map(row => [row[0], row[1]]));
  assert.deepEqual([told['Xe'], told['Người xuất'], told['Khoảng ngày chưa kết thúc']], ['001', 'A-M', 'Số tới lúc xem']);
  const {hours, maintenance, ...bare} = empty;
  assert.deepEqual((await read(bare)).sheets.map(sheet => sheet.name), ['Thông tin', 'Sửa chữa theo xe', 'Phiếu']);
});

test('X05: the file name holds the site, the days and the vehicle chosen, in unaccented letters and digits', () => {
  assert.equal(xlsx.fileName(FULL), 'bao-cao-A-2030-01-06-2030-12-31.xlsx');
  const chosen = code => xlsx.fileName({...FULL, equipment: 'e', vehicles: [{id: 'e', code, name: null, lifecycle: 'ACTIVE'}]});
  assert.equal(chosen('XN-Đ/1 ồ..\\x'), 'bao-cao-A-2030-01-06-2030-12-31-XN-D-1-o-x.xlsx');
  assert.equal(chosen('=#'), 'bao-cao-A-2030-01-06-2030-12-31-xe.xlsx');
  assert.equal(xlsx.XLSX, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
});
