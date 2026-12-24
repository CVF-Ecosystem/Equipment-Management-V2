// B7 in the application, W05 and W06: a replaced meter, the maintenance schedules, a vehicle that moves or retires.
// node --test tests/b6/checklist_meter.test.mjs
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {march, newKey, replayed, send, vn, world} from './checklist_lib.mjs';

const START = vn('2030-03-08', '09:00');
let app;

before(async () => { app = await world('meter', START); }, {timeout: 400_000});
after(async () => { await app?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 120_000}, run);
const submissions = equipment => `v2/checklist/assets/${equipment}/submissions`;
const meterPath = equipment => `v2/checklist/assets/${equipment}/meter`;
const entries = async equipment => (await app.rows(`SELECT count(*)::integer AS total FROM checklist_entry n
  JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book) WHERE b.equipment = $1`, [equipment]))[0].total;
const waitingVehicles = async () => (await app.ok('A-M', 'v2/overview')).groups.reconcile.map(item => item.id);
const put = (equipment, day, meter, time = '06:10', extra = {}) => app.submit(equipment, march(day), time, meter, extra);
// [day, hours or why there are none] with the total.
const figures = async equipment => {
  const view = await app.figures(equipment);
  return [view.rows.map(row => [Number(row[0]), row[1]]), view.total];
};

// ---------------------------------------------------------------- W05 a: N5

step('W05a: a marked reading waits; 8 hours and 101 are confirmed once; the next day counts 2 hours from 101', async () => {
  const equipment = await app.vehicle('V1');
  await put(equipment, 1, '100.000');
  const marked = await put(equipment, 2, '101.000', '06:10', {meterChanged: true});
  assert.deepEqual([marked.meterChanged, marked.calculation, marked.calculationReason], [true, 'HELD', 'REPLACED']);
  assert.deepEqual(await figures(equipment), [[[1, 'MISSING_START'], [2, 'REPLACED']], null]);
  let view = await app.issues(equipment);
  assert.deepEqual([view.review, view.meter.reason, view.meter.canConfirm, view.meter.anchor.value,
    view.marks.map(item => item.value)], [true, 'REPLACED', true, '101.000', ['101.000']]);
  assert.deepEqual(await waitingVehicles(), [equipment]);
  const body = await app.meterBody(equipment, '8.000', '101.000');
  await app.refused(400, 'REASON_REQUIRED', 'A-M', meterPath(equipment), {...body, reason: ''});
  await app.refused(409, 'METER_VALUE', 'A-M', meterPath(equipment), {...body, current: '100.000'});
  await app.refused(400, 'INVALID', 'A-M', meterPath(equipment), {...body, elapsed: '8'});
  assert.equal(await entries(equipment), 2);
  const key = newKey();
  const confirmed = await app.call('A-M', meterPath(equipment), body, key);
  assert.equal(confirmed.status, 201);
  assert.deepEqual([confirmed.body.confirmed, confirmed.body.schedules], [true, 0]);
  const repeated = await app.call('A-M', meterPath(equipment), body, key);
  assert.deepEqual([repeated.status, repeated.body], [200, confirmed.body]);
  await app.refused(409, 'STALE', 'A-M', meterPath(equipment), body);
  assert.deepEqual(await waitingVehicles(), []);
  // The confirmed reading keeps its mark.
  await app.refused(409, 'SETTLED', 'A-M', `v2/checklist/assets/${equipment}/submissions/${marked.id}/mark`,
    {book: (await app.issues(equipment)).book, marked: false, reason: 'Đánh dấu nhầm'});

  await put(equipment, 3, '103.000');
  const periods = await app.periods(equipment);
  assert.deepEqual(periods.rows.find(row => row.day === march(3)).hours, '2.000');
  assert.deepEqual(periods.confirmed.map(item => [item.day, item.elapsed, item.current, item.actor]),
    [[march(2), '8.000', '101.000', 'A-M']]);
  // A marked reading of day 1 that arrives only now goes to the history; no figure changes.
  const late = await put(equipment, 1, '99.000', '12:00', {meterChanged: true});
  assert.deepEqual([late.calculation, late.calculationReason], ['HELD', 'HISTORICAL']);
  assert.deepEqual((await app.periods(equipment)).rows, periods.rows);
  view = await app.issues(equipment);
  assert.deepEqual([view.review, view.meter, view.historical.map(item => item.value)], [false, null, ['99.000']]);
});

// ---------------------------------------------------------------- W05 b and c: a manager marks afterwards

step('W05b: marking 101 holds both periods; taking the mark back gives 1 and 2 hours, 3 in all', async () => {
  const equipment = await app.vehicle('V2');
  await put(equipment, 1, '100.000');
  const two = await put(equipment, 2, '101.000');
  await put(equipment, 3, '103.000');
  const clean = [[[1, 'MISSING_START'], [2, '1.000'], [3, '2.000']], '3.000'];
  assert.deepEqual(await figures(equipment), clean);
  await app.mark(equipment, two.id, true);
  const [rows, total] = await figures(equipment);
  assert.deepEqual([rows.slice(1).map(row => typeof row[1] === 'string' && /^\d/.test(row[1])), total], [[false, false], null]);
  assert.equal((await app.ok('A-M', `v2/checklist/submissions/${two.id}`)).marked, true);
  assert.deepEqual(await waitingVehicles(), [equipment]);
  await app.mark(equipment, two.id, false, 'Đánh dấu nhầm');
  assert.deepEqual(await figures(equipment), clean);
  assert.deepEqual(await waitingVehicles(), []);
});

step('W05c: with day 2 closed it keeps 1 hour, day 3 waits and nothing can be approved; taking the mark back gives 3', async () => {
  const prepare = async code => {
    const equipment = await app.vehicle(code);
    await put(equipment, 1, '100.000');
    const two = await put(equipment, 2, '101.000');
    await put(equipment, 3, '103.000');
    await app.lock(equipment, march(2));
    await app.mark(equipment, two.id, true);
    return {equipment, two};
  };
  const {equipment, two} = await prepare('V3');
  const view = await app.periods(equipment);
  assert.deepEqual(view.rows.slice(1).map(row => [row.hours === null, row.hours, row.state]),
    [[false, '1.000', 'CLOSED'], [true, null, 'OPEN']]);
  assert.equal(view.total, null);
  const pending = view.proposals.filter(item => item.state === 'PENDING');
  assert.equal(pending.every(item => !item.canApprove && item.canReject), true, JSON.stringify(pending));
  for (const proposal of pending) {
    const answer = await app.call('A-M', `v2/checklist/assets/${equipment}/proposals/${proposal.id}/decisions`,
      {book: view.book, expectedRevision: proposal.revision, action: 'APPROVE', reason: 'Thử duyệt'});
    assert.deepEqual([answer.status, answer.body.code], [409, 'BLOCKED']);
  }
  await app.mark(equipment, two.id, false, 'Đánh dấu nhầm');
  assert.equal((await app.periods(equipment)).total, '3.000');

  // The other way out: 5 hours confirmed at 103, then 104.500 counts 1.5 from there.
  const branch = await prepare('V4');
  await app.confirm(branch.equipment, '5.000', '103.000');
  await put(branch.equipment, 4, '104.500');
  const after_ = await app.periods(branch.equipment);
  assert.deepEqual([after_.rows.find(row => row.day === march(4)).hours, after_.rows.find(row => row.day === march(2)).hours],
    ['1.500', '1.000']);
  // The closed day still has a proposal that cannot be approved; rejecting it is what ends the waiting.
  const [left] = after_.proposals.filter(item => item.state === 'PENDING');
  assert.deepEqual([left.canApprove, left.canReject], [false, true]);
  await app.ok('A-M', `v2/checklist/assets/${branch.equipment}/proposals/${left.id}/decisions`,
    {book: after_.book, expectedRevision: left.revision, action: 'REJECT', reason: 'Giữ số đã chốt'});
  assert.deepEqual(await waitingVehicles(), []);
  // Day 3 stays without hours, so the month that holds it shows no total.
  const end = await app.periods(branch.equipment);
  assert.deepEqual([end.total, end.reasons, end.rows.find(row => row.day === march(2)).hours], [null, ['REPLACED'], '1.000']);
});

// ---------------------------------------------------------------- W05 d: a mark between two daily points

step('W05d: a marked 3 at 14:00 needs a daily point before it can be confirmed, and then only with that point', async () => {
  const equipment = await app.vehicle('V5');
  await put(equipment, 1, '100.000', '06:00');
  const marked = await put(equipment, 1, '3.000', '14:00', {meterChanged: true});
  assert.deepEqual([marked.calculation, marked.calculationReason], ['HELD', 'REPLACED']);
  let view = await app.issues(equipment);
  assert.deepEqual([view.review, view.meter, view.waitingAnchor, view.marks.map(item => item.value)],
    [true, null, true, ['3.000']]);
  assert.deepEqual(await waitingVehicles(), [equipment]);
  const early = await app.meterBody(equipment, '1.000', '3.000');
  assert.equal((await app.call('A-M', meterPath(equipment), early)).status, 409);
  await put(equipment, 2, '5.000', '06:00');
  view = await app.issues(equipment);
  assert.deepEqual([view.meter.reason, view.meter.canConfirm, view.meter.since.value, view.meter.anchor.value,
    view.waitingAnchor], ['REPLACED', true, '100.000', '5.000', false]);
  const body = await app.meterBody(equipment, '2.000', '3.000');
  await app.refused(409, 'METER_VALUE', 'A-M', meterPath(equipment), body);
  await app.ok('A-M', meterPath(equipment), {...body, current: '5.000'});
  assert.deepEqual(await waitingVehicles(), []);

  // A mark at 05:00, before any daily point of that day, still holds the 06:00 that follows.
  const early_ = await app.vehicle('V6');
  await put(early_, 1, '100.000', '06:00');
  await put(early_, 2, '100.500', '05:00', {meterChanged: true});
  await put(early_, 2, '101.000', '06:00');
  assert.deepEqual(await figures(early_), [[[1, 'MISSING_START'], [2, 'REPLACED']], null]);
  assert.equal((await app.issues(early_)).meter.anchor.value, '101.000');
});

step('W05, W01: after two confirmations each reading says whether it was used, and none of them still waits', async () => {
  const equipment = await app.vehicle('V6b');
  const sent = [await put(equipment, 1, '100.000'), await put(equipment, 2, '5.000', '06:10', {meterChanged: true}),
    await put(equipment, 3, '7.000')];
  const told = async () => {
    const {items} = await app.ok('A-NV11', submissions(equipment) + '?from=2030-03-01&through=2030-03-31');
    return sent.map(({id}) => items.find(item => item.id === id)).map(item => [item.calculation, item.calculationReason]);
  };
  const used = ['CALCULATED', null], passed = ['UNUSED', 'METER_CHANGED'], waits = reason => ['HELD', reason];
  assert.deepEqual(await told(), [used, waits('REPLACED'), waits('REPLACED')]);
  await app.confirm(equipment, '4.000', '7.000');
  assert.deepEqual(await told(), [used, passed, used]);
  // The second change: the reading of the first confirmation is where day 4 counts from, so it stays used.
  sent.push(await put(equipment, 4, '9.000'), await put(equipment, 5, '1.000'), await put(equipment, 6, '2.000'));
  assert.deepEqual(await told(), [used, passed, used, used, waits('DECREASE'), waits('DECREASE')]);
  await app.confirm(equipment, '3.000', '2.000');
  assert.deepEqual(await told(), [used, passed, used, used, passed, used]);
  assert.equal((await app.issues(equipment)).confirmedMs, vn(march(6)));
});

// ---------------------------------------------------------------- W05 đ: the same instant

step('W05đ: 101 and a marked 101 at one instant wait; 101 and a marked 4 must be chosen between first', async () => {
  const same = await app.vehicle('V7');
  await put(same, 1, '100.000');
  await put(same, 2, '101.000');
  await put(same, 2, '101.000', '06:10', {meterChanged: true});
  assert.deepEqual(await figures(same), [[[1, 'MISSING_START'], [2, 'REPLACED']], null]);

  const equipment = await app.vehicle('V8');
  await put(equipment, 1, '100.000');
  await put(equipment, 2, '101.000');
  const four = await put(equipment, 2, '4.000', '06:10', {meterChanged: true});
  let view = await app.issues(equipment);
  assert.deepEqual([view.groups.map(group => group.state), view.meter?.canConfirm ?? false, view.waitingAnchor],
    [['OPEN'], false, false]);
  assert.equal((await app.call('A-M', meterPath(equipment), await app.meterBody(equipment, '1.000', '101.000'))).status, 409);
  const chosen = view.groups[0].candidates.find(item => item.value === '101.000');
  await app.resolve(equipment, 'SELECT', chosen.reading);
  view = await app.issues(equipment);
  assert.deepEqual([view.groups[0].state, view.meter.reason, view.meter.anchor.value], ['RESOLVED', 'REPLACED', '101.000']);
  assert.deepEqual(await figures(equipment), [[[1, 'MISSING_START'], [2, 'REPLACED']], null]);
  await app.mark(equipment, four.id, false, 'Đánh dấu nhầm');
  view = await app.issues(equipment);
  assert.deepEqual([view.groups[0].state, view.meter], ['OPEN', null]);
});

// ---------------------------------------------------------------- W05: the maintenance schedules

const schedule = async (equipment, system, fields) => (await app.ok('A-M', 'v2/cycle', {action: 'CREATE', equipment, system,
  kind: 'SERVICE', job: 'Việc ' + system, completed: '2030-01-01', completedMeter: null, currentMeter: null,
  months: null, hours: null, reason: 'Lịch thử', ...fields})).id;
const scheduled = async () => Object.fromEntries((await app.ok('A-M', 'v2/cycle')).items.map(item => [item.id, item]));
const brief = item => [item.due.status, item.due.confirmHours, item.due.meter, item.revision];
const replaced = async code => {
  const equipment = await app.vehicle(code);
  await put(equipment, 1, '100.000');
  await put(equipment, 2, '101.000', '06:10', {meterChanged: true});
  return equipment;
};

step('W05 schedules: hour schedules go back to "confirm hours"; months, completion dates and stored meters stay', async () => {
  const equipment = await replaced('V9');
  const hours = await schedule(equipment, 'H', {hours: 250, completedMeter: 100, currentMeter: 200});
  const over = await schedule(equipment, 'QUA', {hours: 250, completedMeter: 100, currentMeter: 360});
  const overhaul = await schedule(equipment, 'DT', {kind: 'OVERHAUL', hours: 5000, completedMeter: 10, currentMeter: 20});
  const months = await schedule(equipment, 'DTT', {kind: 'OVERHAUL', months: 60});
  const both = await schedule(equipment, 'HT', {hours: 100, months: 1, completed: '2030-01-01', completedMeter: 100,
    currentMeter: 150});
  const waiting = await schedule(equipment, 'CHO', {hours: 100, completedMeter: 10});
  const before_ = await scheduled();
  assert.deepEqual([before_[hours].due.meter, before_[over].due.status, before_[both].due.status], [350, 'DUE', 'DUE']);
  assert.equal(before_[waiting].due.confirmHours, true);

  const result = await app.confirm(equipment, '1.000', '101.000');
  assert.equal(result.schedules, 4);
  const after_ = await scheduled();
  for (const id of [hours, over, overhaul]) {
    assert.deepEqual([after_[id].due.confirmHours, after_[id].due.meter, after_[id].revision], [true, null, 2], after_[id].system);
    assert.notEqual(after_[id].due.status, 'DUE', after_[id].system);
    assert.deepEqual(after_[id].history.map(item => item.action), ['CREATE', 'METER_CHANGE'], after_[id].system);
  }
  assert.deepEqual([after_[months].revision, after_[waiting].revision], [1, 1], 'month-only and already waiting');
  assert.deepEqual([after_[both].due.status, after_[both].due.confirmHours], ['DUE', true], 'its month date still warns');
  assert.deepEqual([after_[hours].completed, after_[hours].hours, after_[hours].currentMeter], ['2030-01-01', 250, 200]);
  const [, change] = after_[hours].history;
  assert.deepEqual([change.action, change.actor, change.reason, change.data.cause.source, change.data.cause.current,
    change.data.before.meterReview, change.data.after.meterReview], ['METER_CHANGE', 'A-M', 'Thay đồng hồ', 'CHECKLIST',
    '101.000', false, true]);
  assert.ok((await app.ok('A-M', 'v2/overview')).groups.confirm.some(row => row.id === hours));

  await app.ok('A-M', 'v2/cycle', {action: 'CONFIRM', id: hours, revision: 2, currentMeter: 101, elapsed: 150,
    reason: 'Đã chạy 150 giờ'});
  assert.equal((await scheduled())[hours].due.meter, 201);

  const lower = await app.vehicle('V9b');
  await put(lower, 1, '100.000');
  await put(lower, 2, '7.000');
  const fallen = await schedule(lower, 'H', {hours: 250, completedMeter: 90, currentMeter: 100});
  const view = await app.issues(lower);
  assert.deepEqual([view.meter.reason, view.meter.since.value, view.meter.anchor.value], ['DECREASE', '100.000', '7.000']);
  assert.equal((await app.confirm(lower, '3.000', '7.000')).schedules, 1);
  assert.equal((await scheduled())[fallen].due.confirmHours, true);
});

step('W05: the figure offered to the schedules is cut to two decimals and only for a vehicle with nothing waiting', async () => {
  const equipment = await app.vehicle('V10');
  await put(equipment, 1, '100.000');
  await put(equipment, 2, '125.129');
  const offered = async () => (await app.ok('A-M', 'v2/cycle')).checklist?.[equipment];
  assert.deepEqual(await offered(), {day: march(2), meter: 125.12});
  await put(equipment, 3, '1.000');
  assert.equal(await offered(), undefined);
});

step('W05: when a schedule cannot be changed, the meter is not confirmed either', async () => {
  const equipment = await replaced('V11');
  const hours = await schedule(equipment, 'H', {hours: 250, completedMeter: 100, currentMeter: 200});
  await app.db.query(`CREATE FUNCTION test_refuse() RETURNS trigger LANGUAGE plpgsql AS
    'BEGIN RAISE EXCEPTION ''test''; END'`);
  await app.db.query(`CREATE TRIGGER test_refuse BEFORE UPDATE ON maintenance_cycle FOR EACH ROW
    WHEN (NEW.equipment = 'V11') EXECUTE FUNCTION test_refuse()`);
  const body = await app.meterBody(equipment, '1.000', '101.000'), key = newKey();
  const [{state}] = await app.rows('SELECT state FROM checklist_book WHERE equipment = $1', [equipment]);
  const failed = await app.call('A-M', meterPath(equipment), body, key);
  assert.equal(failed.status, 500);
  assert.equal(await entries(equipment), 2);
  assert.deepEqual((await app.rows('SELECT state FROM checklist_book WHERE equipment = $1', [equipment]))[0].state, state);
  assert.equal((await scheduled())[hours].revision, 1);
  await app.db.query('DROP TRIGGER test_refuse ON maintenance_cycle');
  await app.db.query('DROP FUNCTION test_refuse()');
  assert.equal((await app.call('A-M', meterPath(equipment), body, key)).status, 201);
  assert.equal((await scheduled())[hours].revision, 2);
});

step('W05: closing a linked ticket while the meter is confirmed: both finish, no deadlock', async () => {
  const equipment = await replaced('V12');
  const linked = await schedule(equipment, 'H', {hours: 250, completedMeter: 100, currentMeter: 200});
  const other = await schedule(equipment, 'A', {hours: 100, completedMeter: 100, currentMeter: 150});
  const ticket = (await app.ok('A-M', 'v2/plan', {action: 'CREATE', equipment, description: 'Phiếu gắn',
    dueMs: START + 30 * 86_400_000, reason: 'Lịch thử'})).id;
  const version = async () => (await app.rows('SELECT version FROM repair WHERE id = $1', [ticket]))[0].version;
  await app.ok('A-M', `v1/repairs/${ticket}/assign`, {version: await version(), assignee: 'A-NV13'});
  await app.ok('A-M', 'v2/cycle', {action: 'LINK', id: linked, revision: 1, repairId: ticket, reason: 'Gắn thử'});
  const body = await app.meterBody(equipment, '1.000', '101.000');
  const close = {version: await version(), work: 'Đã bảo dưỡng'};
  await app.token('A-M'), await app.token('A-NV13');
  // Both stop at the schedules, then go on in whatever order the database wakes them.
  const held = await app.hold('SELECT 1 FROM maintenance_cycle WHERE equipment = $1 FOR UPDATE', [equipment]);
  const sent = [app.call('A-M', meterPath(equipment), body), app.call('A-NV13', `v1/repairs/${ticket}/close`, close)];
  await app.waiting(2);
  await held.release();
  const [confirmed, closed] = await Promise.all(sent);
  assert.deepEqual([confirmed.status, closed.status], [201, 200], JSON.stringify([confirmed.body, closed.body]));
  const after_ = await scheduled();
  assert.equal(after_[linked].repairId, null);
  assert.deepEqual([after_[linked].due.confirmHours, after_[other].due.confirmHours], [true, true]);
});

// ---------------------------------------------------------------- W06: a vehicle that moves

const asset = async (manager, equipment) => (await app.ok(manager, 'v2/life')).assets.find(item => item.id === equipment);
const propose = async (manager, equipment, kind, target) => (await app.ok(manager, 'v2/life/propose',
  {equipment, version: (await asset(manager, equipment)).version, kind, target, reason: 'Điều chuyển thử'})).id;
const accept = (manager, request, code) => app.ok(manager, 'v2/life/decide',
  {id: request, action: 'ACCEPT', reason: 'Nhận xe', ...(code && {code})});

step('W06: A to B and back: each place starts without a first point, old books are read only', async () => {
  const equipment = await app.vehicle('V13');
  await put(equipment, 1, '100.000');
  await put(equipment, 2, '101.000');
  const first = (await app.periods(equipment)).book;

  await app.at(vn(march(10), '09:00'));
  await accept('B-M', await propose('A-M', equipment, 'TRANSFER', 'B'), 'V13');
  const [{id: there}] = await app.rows(`SELECT id FROM equipment WHERE site = 'B' AND code = 'V13'`);
  await app.ok('B-M', 'v2/life/assign', {equipment: there, version: (await asset('B-M', there)).version,
    member: 'B-NV11', reason: 'Giao xe'});
  // The old vehicle is gone for its operator; its book stays readable and can no longer be written.
  await app.refused(404, 'NOT_FOUND', 'A-NV11', submissions(equipment), app.body(march(9), '06:10', '150.000'));
  let old = await app.periods(equipment);
  assert.deepEqual([old.book, old.writable, old.rows.at(-1).hours, old.rows.at(-1).canLock], [first, false, '1.000', false]);
  await app.refused(409, 'READ_ONLY', 'A-M', `v2/checklist/assets/${equipment}/periods/${march(2)}/close`,
    {book: first, expectedRevision: old.rows.at(-1).revision});
  const listed = (await app.ok('A-M', 'v2/checklist/assets')).assets.find(item => item.id === equipment);
  assert.deepEqual([listed.writable, listed.review, listed.book], [false, false, first]);

  await app.at(vn(march(13), '09:00'));
  const form = await app.ok('B-NV11', `v2/checklist/assets/${there}/form`);
  assert.equal(form.arrivedMs, vn(march(10), '09:00'));
  const b = (day, meter) => app.ok('B-NV11', submissions(there),
    {...app.body(march(day), '06:10', meter), formId: 'F-B'});
  await app.refused(409, 'BEFORE_ARRIVAL', 'B-NV11', submissions(there),
    {...app.body(march(10), '08:00', '190.000'), formId: 'F-B'});
  await b(11, '200.000');
  await b(12, '201.000');
  const away = await app.ok('B-M', `v2/checklist/assets/${there}/periods?from=2030-03-01&through=2030-03-31`);
  assert.deepEqual([away.rows.map(row => [row.day, row.hours ?? row.reason]), away.total],
    [[[march(11), 'MISSING_START'], [march(12), '1.000']], '1.000']);
  assert.equal((await app.call('A-M', `v2/checklist/assets/${there}/periods`)).status, 404);

  await app.at(vn(march(15), '09:00'));
  await accept('A-M', await propose('B-M', there, 'TRANSFER', 'A'), 'V13');
  await app.ok('A-M', 'v2/life/assign', {equipment, version: (await asset('A-M', equipment)).version,
    member: 'A-NV11', reason: 'Giao lại'});
  await app.at(vn(march(18), '09:00'));
  await app.refused(409, 'BEFORE_ARRIVAL', 'A-NV11', submissions(equipment), app.body(march(9), '06:10', '150.000'));
  await put(equipment, 16, '300.000');
  await put(equipment, 17, '302.000');
  const back = await app.periods(equipment);
  assert.notEqual(back.book, first);
  assert.deepEqual(back.books.map(item => [item.id, item.current]), [[back.book, true], [first, false]]);
  assert.deepEqual([back.rows.map(row => [row.day, row.hours ?? row.reason]), back.total],
    [[[march(16), 'MISSING_START'], [march(17), '2.000']], '2.000']);
  old = await app.periods(equipment, `from=2030-03-01&through=2030-03-31&book=${first}`);
  assert.deepEqual([old.writable, old.total], [false, '1.000']);
  await app.refused(409, 'READ_ONLY', 'A-M', `v2/checklist/assets/${equipment}/periods/${march(2)}/close`,
    {book: first, expectedRevision: old.rows.at(-1).revision});
});

step('W06: a retired vehicle can be read and no longer written', async () => {
  await app.at(vn(march(20), '09:00'));
  const equipment = await app.vehicle('V14');
  await put(equipment, 18, '10.000');
  await put(equipment, 19, '11.000');
  await accept('A-M', await propose('A-M', equipment, 'RETIRE', null));
  await app.refused(404, 'NOT_FOUND', 'A-NV11', submissions(equipment), app.body(march(19), '07:00', '12.000'));
  const view = await app.periods(equipment);
  assert.deepEqual([view.lifecycle, view.writable, view.total], ['RETIRED', false, '1.000']);
  await app.refused(409, 'READ_ONLY', 'A-M', `v2/checklist/assets/${equipment}/periods/${march(19)}/close`,
    {book: view.book, expectedRevision: view.rows.at(-1).revision});
  assert.equal((await app.issues(equipment)).review, false);
});

step('W06: the vehicle is given to another person while the form is being filled in', async () => {
  const equipment = await app.vehicle('V15'), key = newKey();
  await app.ok('A-NV11', `v2/checklist/assets/${equipment}/form`);
  const sent = app.body(march(18), '06:10', '0.500');
  const receipt = await app.ok('A-NV11', submissions(equipment), sent, key);
  await app.ok('A-M', 'v2/life/assign', {equipment, version: (await asset('A-M', equipment)).version, member: 'A-NV12',
    reason: 'Đổi người'});
  await app.refused(404, 'NOT_FOUND', 'A-NV11', submissions(equipment), app.body(march(19), '06:10', '1.000'));
  await app.refused(404, 'NOT_FOUND', 'A-NV11', submissions(equipment), sent, key);
  await app.refused(404, 'NOT_FOUND', 'A-NV11', `v2/checklist/submissions/${receipt.id}`);
  await app.refused(404, 'NOT_FOUND', 'A-NV11', submissions(equipment));
  assert.equal(await entries(equipment), 1);
});

step('W06: a transfer and a sending at the same moment take one order or the other', async () => {
  for (const [code, first] of [['V16', 'submission'], ['V17', 'transfer']]) {
    const equipment = await app.vehicle(code);
    await put(equipment, 18, '10.000');
    const request = await propose('A-M', equipment, 'TRANSFER', 'B');
    await app.token('A-NV11'), await app.token('B-M');
    const send_ = () => app.call('A-NV11', submissions(equipment), app.body(march(19), '06:10', '11.000'));
    const move = () => app.call('B-M', 'v2/life/decide', {id: request, action: 'ACCEPT', reason: 'Nhận', code});
    // What is held makes the one that goes first stop while it has the vehicle, so the other has to queue.
    const held = first === 'submission'
      ? await app.hold('SELECT 1 FROM checklist_book WHERE equipment = $1 FOR UPDATE', [equipment])
      : await app.hold(`SELECT 1 FROM equipment WHERE site = 'A' AND id = $1 FOR UPDATE`, [equipment]);
    const one = first === 'submission' ? send_() : move();
    await app.waiting(1);
    const two = first === 'submission' ? move() : send_();
    await app.waiting(2);
    await held.release();
    const [a, b] = await Promise.all([one, two]);
    const [sent, moved] = first === 'submission' ? [a, b] : [b, a];
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.equal(sent.status, first === 'submission' ? 201 : 404, `${code}: ${JSON.stringify(sent.body)}`);
    assert.equal(await entries(equipment), first === 'submission' ? 2 : 1);
    assert.equal((await app.periods(equipment)).writable, false);
  }
});

step('W03: every saved book equals its entries played again through platform/b7', async () => {
  const result = await replayed(app.db);
  assert.ok(result.books >= 18 && result.entries >= 60, JSON.stringify(result));
  const unused = await send(app.server.base, 'v2/checklist/assets', 'not-a-session');
  assert.equal(unused.status, 401);
});
