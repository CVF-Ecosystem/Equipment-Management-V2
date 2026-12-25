// B8, X03: the machine hours of the report are those of the periods page, book by book and range by range.
// node --test tests/b8/hours.test.mjs
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {march, vn, world} from '../b6/checklist_lib.mjs';

let app;

before(async () => { app = await world('hours', vn('2030-03-05', '09:00')); }, {timeout: 400_000});
after(async () => { await app?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 120_000}, run);
const put = (equipment, day, meter, time = '06:10', extra = {}) => app.submit(equipment, march(day), time, meter, extra);
const report = (from, through, extra = '') => app.ok('A-M', `v2/report?from=${from}&through=${through}${extra}`);
const rowsOf = async (equipment, from = march(1), through = march(31)) =>
  (await report(from, through)).hours.rows.filter(row => row.equipment === equipment);
const short = row => [row.total, row.periods, row.closed, row.reasons];

const asset = async (manager, equipment) => (await app.ok(manager, 'v2/life')).assets.find(item => item.id === equipment);
const propose = async (manager, equipment, kind, target) => (await app.ok(manager, 'v2/life/propose',
  {equipment, version: (await asset(manager, equipment)).version, kind, target, reason: 'Điều chuyển thử'})).id;
const accept = (manager, request, code) => app.ok(manager, 'v2/life/decide',
  {id: request, action: 'ACCEPT', reason: 'Nhận xe', ...(code && {code})});

const RANGES = [[march(1), march(31)], [march(1), march(1)], [march(2), march(3)], [march(3), march(12)],
  [march(3), march(4)], [march(13), march(31)], ['2030-02-01', '2030-02-28']];

// Every book of every vehicle, against the periods page for the same book and the same days.
async function compare(label) {
  const books = await app.rows(`SELECT id, equipment FROM checklist_book WHERE site = 'A'`);
  let shown = 0;
  // A range that has not begun yet is refused, so it is left out until the clock reaches it.
  const today = new Date(app.now + 7 * 3_600_000).toISOString().slice(0, 10);
  for (const [from, through] of RANGES.filter(([first]) => first <= today)) {
    const value = await report(from, through);
    for (const {id, equipment} of books) {
      const page = await app.ok('A-M', `v2/checklist/assets/${equipment}/periods?from=${from}&through=${through}&book=${id}`);
      const found = value.hours.rows.filter(row => row.book === id);
      const at = `${label}: ${equipment} ${from}..${through}`;
      if (!page.rows.length && !page.confirmed.length) {
        assert.equal(found.length, 0, at);
        continue;
      }
      assert.equal(found.length, 1, at);
      shown++;
      const [row] = found;
      // The first point of a book is where counting begins and is not one of the periods.
      const counted = page.rows.filter(period => period.day !== page.baseline);
      const point = value => value ? {day: value.day, atMs: value.atMs, value: value.value} : null;
      assert.deepEqual([row.total, row.reasons, row.confirmed], [page.total, page.reasons, page.confirmed], at);
      assert.deepEqual([row.periods, row.closed, row.first, row.last],
        [counted.length, counted.filter(period => period.state === 'CLOSED').length, point(counted[0]?.start),
          point(counted.filter(period => period.end).at(-1)?.end)], at);
      assert.deepEqual(row.held, page.rows.filter(period => period.hours === null)
        .map(period => ({day: period.day, reason: period.reason, hours: null})), at);
    }
  }
  return shown;
}

step('X03: K01, two figures at the same second: no total until the manager chooses, then 11 hours', async () => {
  await app.vehicle('K1');
  await put('K1', 1, '90.000');
  await put('K1', 2, '100.000', '06:05:10');
  await put('K1', 2, '101.000', '06:05:10');
  await put('K1', 2, '103.000', '06:05:11');
  let [row] = await rowsOf('K1');
  assert.equal(row.total, null);
  assert.ok(row.reasons.includes('CONFLICT'), JSON.stringify(row.reasons));
  await compare('K01 open');
  const view = await app.issues('K1');
  const [group] = view.groups;
  const candidate = group.candidates.find(item => item.value === '101.000');
  await app.resolve('K1', 'SELECT', candidate.reading);
  [row] = await rowsOf('K1');
  assert.deepEqual([row.total, row.reasons], ['11.000', []]);
  await compare('K01 resolved');
});

step('X03: K06b, a locked period and late submissions: 25, then waiting, then 25 again; refused keeps it hidden', async () => {
  for (const code of ['K6', 'K7']) {
    await app.vehicle(code);
    await put(code, 1, '100.000');
    await put(code, 2, '110.000');
    await put(code, 3, '125.000');
    await app.lock(code, march(2));
    assert.deepEqual(short((await rowsOf(code))[0]), ['25.000', 2, 1, []]);
    await put(code, 2, '109.000', '06:05');
    assert.equal((await rowsOf(code))[0].total, null);
    await put(code, 2, '108.000', '06:02');
    const [row] = await rowsOf(code);
    assert.ok(row.total === null && row.reasons.includes('PROPOSAL'), JSON.stringify(row));
  }
  await compare('K06b waiting');
  for (const [code, action] of [['K6', 'APPROVE'], ['K7', 'REJECT']]) {
    const view = await app.issues(code);
    const [proposal] = view.proposals;
    await app.ok('A-M', `v2/checklist/assets/${code}/proposals/${proposal.id}/decisions`,
      {book: view.book, expectedRevision: proposal.revision, action, reason: 'Theo biên bản'});
  }
  assert.equal((await rowsOf('K6'))[0].total, '25.000');
  assert.equal((await rowsOf('K7'))[0].total, null);
  await compare('K06b decided');
});

step('X03: a replaced meter keeps the confirmed hours apart, also when the range lies between its two readings', async () => {
  await app.vehicle('M1');
  await put('M1', 1, '100.000');
  await put('M1', 2, '101.000', '06:10', {meterChanged: true});
  await app.confirm('M1', '8.000', '101.000');
  await put('M1', 3, '103.000');
  const [row] = await rowsOf('M1');
  assert.deepEqual([row.confirmed.map(item => [item.day, item.elapsed, item.current, item.actor]),
    row.confirmed.length, row.periods], [[[march(2), '8.000', '101.000', 'A-M']], 1, 2]);
  assert.equal((await report(march(1), march(31))).names?.['A-M'], (await app.periods('M1')).names?.['A-M']);
  // A meter that fell on day 2 and is confirmed on day 4: day 3 lies between the two points of the confirmation,
  // shows it and still has no total.
  await app.vehicle('M2');
  await put('M2', 1, '100.000');
  await put('M2', 2, '7.000');
  await put('M2', 3, '8.000');
  await put('M2', 4, '9.000');
  await app.confirm('M2', '3.000', '9.000');
  const [between] = await rowsOf('M2', march(3), march(3));
  assert.deepEqual([between.periods, between.total, between.confirmed.map(item => [item.fromDay, item.day, item.elapsed])],
    [1, null, [[march(2), march(4), '3.000']]]);
  // Five days with no reading in between: a range inside the gap holds no period, on the page as in the report.
  await app.vehicle('M3');
  await put('M3', 1, '100.000');
  await put('M3', 5, '7.000', '06:10', {meterChanged: true});
  await app.confirm('M3', '3.000', '7.000');
  assert.deepEqual((await rowsOf('M3', march(2), march(3))).map(row => row.book), [null]);
  const gap = await app.periods('M3', `from=${march(2)}&through=${march(3)}`);
  assert.deepEqual([gap.rows, gap.confirmed, gap.total, gap.reasons], [[], [], null, ['NO_DATA']]);
  // The meter fell on day 2, the next reading is on day 5: days 3 and 4 hold no period but lie within the
  // confirmation, which is shown for them.
  await app.vehicle('M4');
  await put('M4', 1, '100.000');
  await put('M4', 2, '7.000');
  await put('M4', 5, '9.000');
  await app.confirm('M4', '3.000', '9.000');
  const [within] = await rowsOf('M4', march(3), march(4));
  assert.deepEqual([within.periods, within.total, within.reasons, within.confirmed.map(item => item.elapsed)],
    [0, null, ['NO_DATA'], ['3.000']]);
  await compare('replaced meter');
});

step('X03: only the first point, no submissions at all, and a vehicle that left without any', async () => {
  await app.vehicle('B1');
  await put('B1', 1, '100.000');
  await app.vehicle('E1');
  assert.deepEqual((await rowsOf('B1')).map(short), [[null, 0, 0, ['MISSING_START']]]);
  const [empty] = await rowsOf('E1');
  assert.deepEqual([empty.book, empty.total, empty.periods, empty.reasons, empty.first, empty.last], [null, null, 0, [], null, null]);
  // B1 has a book but nothing in February: still an active vehicle, so it is said to have no figures.
  assert.deepEqual((await rowsOf('B1', '2030-02-01', '2030-02-28')).map(row => row.book), [null]);
  // The sample's old vehicle is retired and has nothing: not listed, unless it is the one asked for.
  assert.deepEqual(await rowsOf('X'), []);
  const one = await report(march(1), march(31), '&equipment=X');
  assert.deepEqual(one.hours.rows.map(row => [row.equipment, row.lifecycle, row.book]), [['X', 'RETIRED', null]]);
  await compare('first point');
});

step('X03: a vehicle that left and came back has one row for each stay, never added up', async () => {
  await app.vehicle('R1');
  await put('R1', 1, '100.000');
  await put('R1', 2, '101.000');
  await app.at(vn(march(10), '09:00'));
  await accept('B-M', await propose('A-M', 'R1', 'TRANSFER', 'B'), 'R1');
  const [away] = await rowsOf('R1');
  assert.deepEqual([away.lifecycle, away.total, away.current], ['TRANSFERRED', '1.000', false]);
  await compare('vehicle away');
  const [{id: there}] = await app.rows(`SELECT id FROM equipment WHERE site = 'B' AND code = 'R1'`);
  await app.at(vn(march(12), '09:00'));
  await accept('A-M', await propose('B-M', there, 'TRANSFER', 'A'), 'R1');
  await app.ok('A-M', 'v2/life/assign', {equipment: 'R1', version: (await asset('A-M', 'R1')).version,
    member: 'A-NV11', reason: 'Giao xe'});
  await app.at(vn(march(20), '09:00'));
  await put('R1', 13, '200.000');
  await put('R1', 14, '202.000');
  const rows = await rowsOf('R1');
  assert.deepEqual(rows.map(row => [row.lifecycle, row.current, row.total, row.periods]),
    [['ACTIVE', false, '1.000', 1], ['ACTIVE', true, '2.000', 1]]);
  assert.ok(rows[0].stayMs < rows[1].stayMs);
  assert.ok((await compare('vehicle back')) > 10);
});
