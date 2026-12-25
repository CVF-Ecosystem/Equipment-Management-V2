// B8, the server's report: X01 (who, which days, which vehicles, one moment), X02 (repair), X04 (maintenance)
// and the clear refusals of X06. The expected figures are worked out by hand or by a query written separately.
// node --test tests/b8/report.test.mjs
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {after, before, test} from 'node:test';
import {deflateSync} from 'node:zlib';
import {build} from '../b6/checklist_books.mjs';
import {HOUR, send, serve, vn, world} from '../b6/checklist_lib.mjs';

const EARLY = vn('2030-02-20', '09:00'), NOW = vn('2030-03-20', '09:00');
let app;

before(async () => { app = await world('report', EARLY); }, {timeout: 400_000});
after(async () => { await app?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 120_000}, run);
const range = (from, through, extra = '') => `v2/report?from=${from}&through=${through}${extra}`;
const report = (from, through, extra, member = 'A-M') => app.ok(member, range(from, through, extra));
const row = (value, code) => value.repairs.rows.find(item => item.code === code);
const four = item => [item.carried, item.opened, item.closed, item.open];
const hex = () => randomBytes(16).toString('hex');

// A second server on the same database, always stopped again: one left running would keep the test from ending.
async function second(env, run) {
  const server = await serve(app.names, env);
  try {
    await run(server);
  } finally {
    await server.stop();
  }
}

// A ticket with exactly these times. closed: null for one still open.
async function ticket(equipment, opened, closed = null, {site = 'A', state} = {}) {
  const id = hex(), at = state ?? (closed === null ? 'ASSIGNED' : 'CLOSED');
  await app.db.query(`INSERT INTO repair(site, id, equipment, reporter, assignee, description, state, version,
      opened_ms, work, closed_ms) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
  [site, id, equipment, site + '-M', at === 'REPORTED' ? null : site + '-T', `Phiếu ${equipment}`, at,
    at === 'REPORTED' ? 1 : at === 'ASSIGNED' ? 2 : 3, opened, at === 'CLOSED' ? 'Đã sửa' : null, closed]);
  return id;
}

const schedule = async (equipment, system, extra) => (await app.ok('A-M', 'v2/cycle', {action: 'CREATE', equipment, system,
  kind: 'SERVICE', job: 'Việc ' + system, completed: '2030-01-01', completedMeter: null, currentMeter: null,
  months: null, hours: null, reason: 'Lịch thử', ...extra})).id;

const asset = async (manager, equipment) => (await app.ok(manager, 'v2/life')).assets.find(item => item.id === equipment);
const propose = async (manager, equipment, kind, target) => (await app.ok(manager, 'v2/life/propose',
  {equipment, version: (await asset(manager, equipment)).version, kind, target, reason: 'Điều chuyển thử'})).id;
const accept = (manager, request, code) => app.ok(manager, 'v2/life/decide',
  {id: request, action: 'ACCEPT', reason: 'Nhận xe', ...(code && {code})});

// Vehicles with a year of readings each, written directly: enough work for the report to take a while.
async function fleet(prefix, count) {
  const template = build('TEMPLATE', 365, true, vn('2029-03-01', '06:00'));
  const text = JSON.stringify(template.saved);
  for (let number = 1; number <= count; number++) {
    const code = prefix + number;
    await app.vehicle(code, null);
    await app.db.query(`INSERT INTO checklist_book(site, id, equipment, stay_ms, seq, state, latest_day, latest_value)
      VALUES ('A', $1, $2, 0, $3, $4, $5, $6)`, [hex(), code, template.entries.length,
      deflateSync(text.replaceAll('"TEMPLATE"', JSON.stringify(code))), template.latest.day, template.latest.value]);
  }
}

// ---------------------------------------------------------------- X04, first: completions carry the clock's date

const done = {};
step('X04: only closing a linked ticket is work done, on the day it was closed, both ends of the range included', async () => {
  const code = await app.vehicle('M1');
  const ids = {};
  for (const [name, at] of [['FIRST', vn('2030-03-01', '00:00:00.000')], ['LAST', vn('2030-03-10', '23:59:59.999')],
    ['AFTER', vn('2030-03-11', '00:00:00.000')]]) {
    ids[name] = await schedule(code, name, {months: 6, completed: '2030-01-05'});
    const id = (await app.ok('A-M', 'v2/plan', {action: 'CREATE', equipment: code, description: 'Bảo dưỡng ' + name,
      dueMs: at + 30 * 86_400_000, reason: 'Lịch thử'})).id;
    const version = async () => (await app.rows('SELECT version FROM repair WHERE id = $1', [id]))[0].version;
    await app.ok('A-M', `v1/repairs/${id}/assign`, {version: await version(), assignee: 'A-NV13'});
    await app.ok('A-M', 'v2/cycle', {action: 'LINK', id: ids[name], revision: 1, repairId: id, reason: 'Gắn thử'});
    done[name] = {id, at, version: await version()};
  }
  for (const [name, item] of Object.entries(done)) {
    await app.at(item.at);
    await app.ok('A-NV13', `v1/repairs/${item.id}/close`, {version: item.version, work: 'Đã làm ' + name});
  }
  await app.at(NOW);
  // Setting a schedule up with a date inside the range is not work done.
  await schedule(code, 'NEW', {months: 6, completed: '2030-03-05'});
  const listed = async () => (await report('2030-03-01', '2030-03-10', '&equipment=M1')).maintenance.done;
  const before_ = await listed();
  assert.deepEqual(before_.map(item => [item.code, item.system, item.kind, item.job, item.date, item.work, item.actor]), [
    ['M1', 'FIRST', 'SERVICE', 'Việc FIRST', '2030-03-01', 'Đã làm FIRST', 'A-NV13'],
    ['M1', 'LAST', 'SERVICE', 'Việc LAST', '2030-03-10', 'Đã làm LAST', 'A-NV13']]);
  assert.equal((await report('2030-03-01', '2030-03-10', '&equipment=M1')).names['A-NV13'], 'Thợ sửa mẫu 13');
  // A later change of a schedule leaves the history as it was.
  await app.ok('A-M', 'v2/cycle', {action: 'ADJUST', id: ids.FIRST, revision: 3, months: 12, hours: null,
    reason: 'Đổi chu kỳ'});
  assert.deepEqual(await listed(), before_);
  assert.deepEqual((await report('2030-03-02', '2030-03-09')).maintenance.done, []);
  assert.deepEqual((await report('2030-03-11', '2030-03-11')).maintenance.done.map(item => item.system), ['AFTER']);
});

// ---------------------------------------------------------------- X02

let balanced;
step('X02: T04, overlaps, the ends of the range, unclosed and impossible times, by hand', async () => {
  for (const code of ['N0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9']) await app.vehicle(code, null);
  await ticket('R1', vn('2029-12-31', '20:00'), vn('2030-01-01', '03:00'));
  await ticket('R2', vn('2030-03-02', '08:00'), vn('2030-03-02', '12:00'));
  await ticket('R2', vn('2030-03-02', '10:00'), vn('2030-03-02', '14:00'));
  await ticket('R3', vn('2030-02-27', '08:00'), vn('2030-03-12', '08:00'));
  await ticket('R4', vn('2030-02-28', '08:00'), vn('2030-03-01', '00:00:00.000'));
  await ticket('R4', vn('2030-02-28', '08:00'), vn('2030-02-28', '23:59:59.999'));
  await ticket('R5', vn('2030-03-05', '00:00'), vn('2030-03-15', '00:00'));
  // R6: the first and last instants of 03-01..03-10, and the instants just outside them.
  await ticket('R6', vn('2030-03-01', '00:00:00.000'));
  await ticket('R6', vn('2030-02-28', '23:59:59.999'), null, {state: 'REPORTED'});
  await ticket('R6', vn('2030-03-10', '23:59:59.999'));
  await ticket('R6', vn('2030-03-11', '00:00:00.000'));
  await ticket('R7', vn('2030-03-05', '10:00'), vn('2030-03-05', '09:00'));
  await ticket('R7', vn('2030-03-06', '10:00'), vn('2030-03-06', '12:00'));
  await ticket('R8', vn('2030-03-03', '00:00'), vn('2030-03-03', '01:00'));
  await ticket('R8', vn('2030-03-04', '00:00'));
  await ticket('R9', vn('2030-03-10', '12:00'), vn('2030-03-10', '23:59:59.999'));
  await ticket('R9', vn('2030-03-10', '13:00'), vn('2030-03-11', '00:00:00.000'));

  const day = await report('2030-01-01', '2030-01-01');
  assert.deepEqual([four(row(day, 'R1')), row(day, 'R1').timeMs], [[1, 0, 1, 0], 3 * HOUR]);
  // The one impossible ticket is listed for any range, in none of the numbers, and hides that vehicle's time.
  assert.deepEqual([four(row(day, 'R7')), row(day, 'R7').review, row(day, 'R7').timeMs, row(day, 'R7').totalMs],
    [[0, 0, 0, 0], 1, null, null]);
  assert.equal(day.partial, false);

  const value = await report('2030-03-01', '2030-03-10');
  const figures = code => [...four(row(value, code)), row(value, code).timeMs, row(value, code).totalMs,
    row(value, code).pending, row(value, code).review];
  assert.equal(row(value, 'R1'), undefined);
  assert.deepEqual(figures('R2'), [0, 2, 2, 0, 6 * HOUR, 6 * HOUR, 0, 0]);
  assert.deepEqual(figures('R3'), [1, 0, 0, 1, 240 * HOUR, 240 * HOUR, 0, 0]);
  assert.deepEqual(figures('R4'), [1, 0, 1, 0, 0, 0, 0, 0]);
  // Open at the end of the range although closed by now.
  assert.deepEqual(figures('R5'), [0, 1, 0, 1, 144 * HOUR, 144 * HOUR, 0, 0]);
  // Only open tickets, the first from before the range: the whole range, all of it provisional.
  assert.deepEqual(figures('R6'), [1, 2, 0, 3, 0, 240 * HOUR, 3, 0]);
  assert.deepEqual(figures('R7'), [0, 1, 1, 0, null, null, 0, 1]);
  assert.deepEqual(figures('R8'), [0, 2, 1, 1, HOUR, 169 * HOUR, 1, 0]);
  // 12:00 to the end of the range: the two overlap and the range cuts them.
  assert.deepEqual(figures('R9'), [0, 2, 1, 1, 12 * HOUR, 12 * HOUR, 0, 0]);
  assert.equal(value.repairs.tickets.filter(item => item.equipment === 'R6').length, 3);
  const [impossible] = value.repairs.tickets.filter(item => item.review);
  assert.deepEqual([impossible.equipment, impossible.closedMs - impossible.openedMs], ['R7', -HOUR]);
  balanced = value;
});

step('X02: tickets still open count up to the moment of viewing, apart from the closed ones (H1-V1-20261225-01)', async () => {
  for (const code of ['P1', 'P2', 'P3', 'P4']) await app.vehicle(code, null);
  // The example agreed with V1, moved to this clock: 10 closed hours, 14:00 to 18:00 shared, 122 in all.
  await ticket('P1', vn('2030-03-15', '07:00'), vn('2030-03-15', '17:00'));
  await ticket('P1', vn('2030-03-15', '13:00'));
  // Inside a closed one from beginning to end, and two at once: nothing twice.
  await ticket('P2', vn('2030-03-01', '00:00'), vn('2030-03-20', '08:30'));
  await ticket('P2', vn('2030-03-19', '00:00'));
  await ticket('P2', vn('2030-03-19', '12:00'), null, {state: 'REPORTED'});
  // Opened later than the moment of viewing, as with a clock set back: no time, and none below zero.
  await ticket('P3', NOW + 3_600_000);
  // One vehicle needing reconciliation gives no figure, open ticket or not.
  await ticket('P4', vn('2030-03-05', '10:00'), vn('2030-03-05', '09:00'));
  await ticket('P4', vn('2030-03-06', '00:00'));
  const value = await report('2030-03-01', '2030-03-31');
  const until = value.atMs - NOW;
  assert.ok(value.partial && until >= 0 && until < 10 * 60_000, String(until));
  const times = (from, code) => [row(from, code).timeMs, row(from, code).totalMs, row(from, code).pending];
  assert.deepEqual(times(value, 'P1'), [10 * HOUR, 122 * HOUR + until, 1]);
  const closed = vn('2030-03-20', '08:30') - vn('2030-03-01', '00:00');
  assert.deepEqual(times(value, 'P2'), [closed, closed + HOUR / 2 + until, 2]);
  assert.deepEqual(times(value, 'P3'), [0, 0, 1]);
  assert.deepEqual(times(value, 'P4'), [null, null, 1]);
  // A range that has ended: to its end and no further, however long the ticket stays open.
  assert.deepEqual(times(await report('2030-03-15', '2030-03-16'), 'P1'), [10 * HOUR, 41 * HOUR, 1]);
  assert.deepEqual(times(await report('2030-03-16', '2030-03-16'), 'P1'), [0, 24 * HOUR, 1]);
});

step('X02: the four numbers balance and match a query written for the test, vehicle by vehicle and summed', async () => {
  for (const [from, through] of [['2029-12-01', '2030-02-28'], ['2030-01-01', '2030-01-01'], ['2030-03-01', '2030-03-10'],
    ['2030-03-05', '2030-03-05'], ['2030-03-01', '2030-03-31']]) {
    const value = await report(from, through);
    const bounds = [vn(from, '00:00'), vn(through, '00:00') + 86_400_000];
    const good = `site = 'A' AND NOT (closed_ms IS NOT NULL AND closed_ms < opened_ms)`;
    const expected = await app.rows(`SELECT equipment,
        count(*) FILTER (WHERE opened_ms < $1 AND COALESCE(closed_ms >= $1, true))::integer AS carried,
        count(*) FILTER (WHERE opened_ms BETWEEN $1 AND $2::bigint - 1)::integer AS opened,
        count(*) FILTER (WHERE closed_ms BETWEEN $1 AND $2::bigint - 1)::integer AS closed,
        count(*) FILTER (WHERE opened_ms < $2 AND COALESCE(closed_ms >= $2, true))::integer AS open
      FROM repair WHERE ${good} GROUP BY equipment`, bounds);
    const listed = value.repairs.rows.map(item => [item.equipment, ...four(item)]).filter(item => item.slice(1).some(Boolean));
    assert.deepEqual(listed.sort(), expected.map(item => [item.equipment, ...four(item)])
      .filter(item => item.slice(1).some(Boolean)).sort(), `${from} ${through}`);
    for (const item of [...value.repairs.rows, value.repairs.totals]) {
      assert.equal(item.carried + item.opened - item.closed, item.open, `${from} ${through} ${item.code ?? 'total'}`);
    }
    for (const name of ['carried', 'opened', 'closed', 'open']) {
      assert.equal(value.repairs.totals[name], value.repairs.rows.reduce((sum, item) => sum + item[name], 0));
    }
    const [{idle}] = await app.rows(`SELECT count(*)::integer AS idle FROM equipment e WHERE e.site = 'A'
      AND e.lifecycle = 'ACTIVE' AND NOT EXISTS (SELECT 1 FROM repair r WHERE (r.site, r.equipment) = (e.site, e.id)
        AND ((r.opened_ms < $2 AND COALESCE(r.closed_ms >= $1, true)) OR r.closed_ms < r.opened_ms))`, bounds);
    assert.equal(value.repairs.idle, idle, `${from} ${through}`);
    assert.equal(value.partial, bounds[1] > NOW);
  }
  assert.deepEqual(balanced.repairs.totals.review, 1);
  // One vehicle chosen: only its row, even with no ticket at all, and no other's ticket.
  const one = await report('2030-03-01', '2030-03-10', '&equipment=R2');
  assert.deepEqual([one.equipment, one.repairs.rows.map(item => item.code), one.repairs.tickets.length], ['R2', ['R2'], 2]);
  const none = await report('2030-03-01', '2030-03-10', '&equipment=N0');
  assert.deepEqual([none.repairs.rows.map(item => [item.code, ...four(item), item.timeMs]), none.repairs.tickets],
    [[['N0', 0, 0, 0, 0, 0]], []]);
});

step('X02: a vehicle that leaves keeps its figures where they happened, comes back, or retires', async () => {
  await app.vehicle('T1', null);
  await app.vehicle('T2', null);
  await ticket('T1', vn('2030-03-02', '08:00'), vn('2030-03-02', '10:00'));
  await ticket('T2', vn('2030-03-02', '08:00'), vn('2030-03-02', '11:00'));
  // Away some days ago, back today: a stay has to have lasted before it can end.
  await app.at(vn('2030-03-15', '09:00'));
  await accept('B-M', await propose('A-M', 'T1', 'TRANSFER', 'B'), 'T1');
  await accept('A-M', await propose('A-M', 'T2', 'RETIRE', null));
  const check = async (t1, t2) => {
    const value = await report('2030-03-01', '2030-03-10');
    assert.deepEqual([row(value, 'T1').lifecycle, row(value, 'T1').opened, row(value, 'T1').timeMs], [t1, 1, 2 * HOUR]);
    assert.deepEqual([row(value, 'T2').lifecycle, row(value, 'T2').opened, row(value, 'T2').timeMs], [t2, 1, 3 * HOUR]);
    assert.equal(value.vehicles.find(item => item.id === 'T1').lifecycle, t1);
  };
  await app.at(NOW);
  await check('TRANSFERRED', 'RETIRED');
  // The other site has the vehicle, none of this site's tickets, and cannot ask for this site's row.
  const [{id: there}] = await app.rows(`SELECT id FROM equipment WHERE site = 'B' AND code = 'T1'`);
  const theirs = await report('2030-03-01', '2030-03-10', '', 'B-M');
  assert.deepEqual([theirs.site, theirs.repairs.tickets, theirs.repairs.rows], ['B', [], []]);
  assert.ok(theirs.vehicles.every(item => item.code !== 'R2'));
  await app.refused(404, 'NOT_FOUND', 'A-M', range('2030-03-01', '2030-03-10', `&equipment=${there}`));
  await app.refused(404, 'NOT_FOUND', 'B-M', range('2030-03-01', '2030-03-10', '&equipment=R2'));
  await accept('A-M', await propose('B-M', there, 'TRANSFER', 'A'), 'T1');
  await check('ACTIVE', 'RETIRED');
});

// ---------------------------------------------------------------- X04

step('X04: the schedules are those of the overview at the same moment, one in two groups, not tied to the range', async () => {
  for (const code of ['S1', 'S2', 'S3', 'S4']) await app.vehicle(code, null);
  const both = await schedule('S1', 'HAI', {months: 1, hours: 250, completedMeter: 100, currentMeter: 200});
  await app.ok('A-M', 'v2/cycle', {action: 'READ', id: both, revision: 1, currentMeter: 5, changed: true, reason: 'Thay'});
  const soon = await schedule('S2', 'SAP', {months: 1, completed: '2030-03-01'});
  const quiet = await schedule('S3', 'CHUA', {months: 12, completed: '2030-03-19'});
  const gone = await schedule('S4', 'NGUNG', {months: 1});
  await accept('A-M', await propose('A-M', 'S4', 'RETIRE', null));
  const value = await report('2030-03-01', '2030-03-31');
  const overview = await app.ok('A-M', 'v2/overview');
  assert.equal(value.atMs, overview.atMs);
  assert.deepEqual(value.maintenance.thresholds, overview.thresholds);
  const {schedules} = value.maintenance;
  for (const group of ['due', 'soon', 'confirm']) {
    assert.deepEqual(schedules.filter(item => item[group]).map(({equipment, due, soon: near, confirm, ...shown}) => shown),
      overview.groups[group], group);
  }
  const flags = id => { const item = schedules.find(entry => entry.id === id); return [item.due, item.soon, item.confirm]; };
  assert.deepEqual([flags(both), flags(soon), flags(quiet)], [[true, false, true], [false, true, false], [false, false, false]]);
  assert.equal(schedules.some(item => item.id === gone), false);
  assert.deepEqual((await report('2029-01-01', '2029-01-31')).maintenance.schedules, schedules);
  assert.deepEqual((await report('2030-03-01', '2030-03-31', '&equipment=S2')).maintenance.schedules.map(item => item.id), [soon]);
});

// ---------------------------------------------------------------- X01

step('X01: managers only, their own site; the days asked for are checked', async () => {
  for (const member of ['A-D', 'A-NV11', 'A-NV13']) {
    await app.refused(403, 'ROLE', member, 'v2/report');
    await app.refused(403, 'ROLE', member, 'v2/report?from=nonsense');
  }
  const anonymous = await send(app.server.base, 'v2/report', '');
  assert.deepEqual([anonymous.status, anonymous.body.code], [401, 'SESSION']);
  const plain = await app.ok('A-M', 'v2/report');
  assert.deepEqual([plain.site, plain.member, plain.atMs, plain.today, plain.from, plain.through, plain.partial,
    plain.equipment], ['A', 'A-M', NOW, '2030-03-20', '2030-03-01', '2030-03-31', true, null]);
  assert.equal((await report('2030-03-01', '2030-03-19')).partial, false);
  assert.equal((await report('2030-03-01', '2030-03-20')).partial, true);
  // 366 days, both ends included, is the most.
  await report('2029-03-20', '2030-03-20');
  for (const [from, through] of [['2029-03-19', '2030-03-20'], ['2028-01-01', '2030-03-20']]) {
    const answer = await app.refused(422, 'REPORT_DAYS', 'A-M', range(from, through));
    assert.equal(answer.body.repairs, undefined);
  }
  await report('2030-03-20', '2030-12-31');
  for (const query of ['from=2030-03-21&through=2030-03-31', 'from=2030-03-10&through=2030-03-09', 'from=2030-02-30',
    'from=2030-3-1', 'other=1', 'from=2030-03-01&from=2030-03-02', 'through=2030-02-28']) {
    await app.refused(400, 'INVALID', 'A-M', 'v2/report?' + query);
  }
  for (const id of ['khong-co', 'a%20b', '']) {
    await app.refused(404, 'NOT_FOUND', 'A-M', 'v2/report?equipment=' + id);
  }
  assert.deepEqual(plain.vehicles.map(item => item.id).filter(id => id === 'T2' || id === 'X'), ['T2', 'X']);
});

step('X01: a machine in another time zone gives the same report', async () => {
  const token = await app.signIn('A-M');
  await second({TZ: 'Pacific/Auckland'}, async far => {
    for (const query of [range('2030-03-01', '2030-03-10'), range('2030-01-01', '2030-01-01'), 'v2/report']) {
      const answer = await send(far.base, query, token);
      assert.equal(answer.status, 200);
      assert.deepEqual(answer.body, await app.ok('A-M', query));
    }
  });
});

// Sends a report and says when it has answered.
function sent(token, path = 'v2/report') {
  const state = {done: false, started: performance.now()};
  state.answer = send(app.server.base, path, token).then(answer => {
    state.done = true;
    state.ms = performance.now() - state.started;
    return answer;
  });
  return state;
}
const later = ms => new Promise(resolve => setTimeout(resolve, ms));

step('X01: while a long report is calculated, others write, and the report stays at its one moment', async () => {
  await fleet('F', 90);
  await app.vehicle('W1');
  const token = await app.token('A-M');
  const slow = sent(token);
  await later(300);
  const late = await ticket('R2', vn('2030-03-07', '08:00'), vn('2030-03-07', '09:00'));
  const started = performance.now();
  await app.submit('W1', '2030-03-20', '06:10', '10.000');
  const writing = performance.now() - started;
  assert.equal(slow.done, false, 'the report was already answered; the test needs a longer one');
  const answer = await slow.answer;
  assert.equal(answer.status, 200);
  console.log(`report ${Math.round(slow.ms)} ms, submission meanwhile ${Math.round(writing)} ms`);
  assert.equal(answer.body.repairs.tickets.some(item => item.id === late), false);
  assert.equal(answer.body.hours.rows.find(item => item.code === 'W1').book, null);
  const next = await app.ok('A-M', 'v2/report');
  assert.equal(next.repairs.tickets.some(item => item.id === late), true);
  assert.notEqual(next.hours.rows.find(item => item.code === 'W1').book, null);
});

step('X01: signing out while a report is calculated does not wait for it, and the report is then refused', async () => {
  const token = await app.signIn('A-M');
  const slow = sent(token);
  await later(300);
  const started = performance.now();
  const out = await send(app.server.base, 'v2/logout', token, {});
  assert.equal(out.status, 200, JSON.stringify(out.body));
  assert.equal(slow.done, false, 'the report was already answered; the test needs a longer one');
  console.log(`sign-out meanwhile ${Math.round(performance.now() - started)} ms`);
  const answer = await slow.answer;
  assert.deepEqual([answer.status, answer.body.code, answer.body.repairs], [401, 'SESSION', undefined]);
});

step('X06: closing the page stops the calculation', async () => {
  const token = await app.signIn('A-M');
  const controller = new AbortController();
  const asked = fetch(app.server.base + 'v2/report', {headers: {Authorization: 'Bearer ' + token},
    signal: controller.signal}).catch(error => error.name);
  await later(400);
  controller.abort();
  assert.equal(await asked, 'AbortError');
  const stopped = () => app.server.output().split('\n').some(line => line.includes('"operation":"report"') &&
    line.includes('"status":408'));
  for (let turn = 0; turn < 100 && !stopped(); turn++) await later(100);
  assert.ok(stopped(), 'the server went on calculating');
});

// ---------------------------------------------------------------- X06, the refusals

// Over a limit: a code of its own, the vehicles to choose from, and no figure at all.
const overLimit = (answer, code) => {
  assert.deepEqual([answer.status, answer.body.code], [422, code]);
  assert.deepEqual(Object.keys(answer.body).sort(), ['code', 'message', 'vehicles']);
  assert.ok(answer.body.vehicles.some(item => item.id === 'R2'));
};

step('X06: the calculation taking too long, or the database not answering in time, is said so', async () => {
  // A test server that may not spend any time at all.
  const token = await app.signIn('A-M');
  await second({B3_REPORT_MS: '0'}, async hasty => overLimit(await send(hasty.base, 'v2/report', token), 'REPORT_TIME'));
  await app.db.query('ALTER TABLE checklist_book RENAME TO checklist_book_held');
  await app.db.query(`CREATE VIEW checklist_book AS SELECT * FROM checklist_book_held
    WHERE (SELECT pg_sleep(6)::text) IS NOT NULL`);
  try {
    overLimit(await app.call('A-M', 'v2/report'), 'REPORT_TIME');
  } finally {
    await app.db.query('DROP VIEW checklist_book');
    await app.db.query('ALTER TABLE checklist_book_held RENAME TO checklist_book');
  }
});

step('X06: 10,000 tickets are answered; one more is refused with its own code', async () => {
  const [{total}] = await app.rows(`SELECT count(*)::integer AS total FROM repair WHERE site = 'A'
    AND opened_ms < $2 AND COALESCE(closed_ms >= $1, true)`, [vn('2030-03-01', '00:00'), vn('2030-04-01', '00:00')]);
  const [{impossible}] = await app.rows(`SELECT count(*)::integer AS impossible FROM repair
    WHERE site = 'A' AND closed_ms < opened_ms AND NOT (opened_ms < $2 AND closed_ms >= $1)`,
  [vn('2030-03-01', '00:00'), vn('2030-04-01', '00:00')]);
  const add = (first, last) => app.db.query(`INSERT INTO repair(site, id, equipment, reporter, assignee, description,
      state, version, opened_ms, work, closed_ms)
    SELECT 'A', md5(n::text), 'R2', 'A-M', 'A-T', 'Phiếu số ' || n, 'CLOSED', 3, $3::bigint + n, 'Đã sửa', $3::bigint + n + 1
    FROM generate_series($1::integer, $2::integer) n`, [first, last, vn('2030-03-15', '00:00')]);
  await add(1, 10_000 - total - impossible);
  const query = range('2030-03-01', '2030-03-31', '&equipment=R2');
  const full = await app.ok('A-M', 'v2/report');
  assert.equal(full.repairs.tickets.length, 10_000);
  await add(10_000, 10_000);
  overLimit(await app.call('A-M', 'v2/report'), 'REPORT_TICKETS');
  // Choosing a vehicle without that many gets its report.
  await app.ok('A-M', 'v2/report?equipment=R3');
  assert.ok(await app.ok('A-M', query));
});

// ---------------------------------------------------------------- a part that is not installed

step('X01: a part whose tables are not installed is left out, not counted as zero', async () => {
  await app.db.query('ALTER TABLE checklist_book RENAME TO checklist_book_held');
  await app.db.query('ALTER TABLE maintenance_cycle RENAME TO maintenance_cycle_held');
  try {
    const token = await app.signIn('A-M');
    await second({}, async bare => {
      const answer = await send(bare.base, 'v2/report?equipment=R3', token);
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      assert.deepEqual([answer.body.hours, answer.body.maintenance, answer.body.repairs.rows.length],
        [undefined, undefined, 1]);
    });
  } finally {
    await app.db.query('ALTER TABLE checklist_book_held RENAME TO checklist_book');
    await app.db.query('ALTER TABLE maintenance_cycle_held RENAME TO maintenance_cycle');
  }
});
