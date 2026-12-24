// V01 to V04 at the server: the pick lists, names beside codes, temporary grants and the manager's overview,
// against PostgreSQL, with a clock the test sets so that every boundary is exact.
// node --test tests/b6/guide.test.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {FILES} from '../../scripts/app/schema.mjs';
import {until} from './browser.mjs';
import {plant} from './data.mjs';
import {accounts, B3, compose, database, destroy, freePort, startApp, stopApp, trial} from './lib.mjs';

const DAY = 86_400_000;
// 09:00 on 10 March 2030 in Vietnam.
const START = Date.parse('2030-03-10T09:00:00+07:00');
const FAR = START + 1000 * 1000 * 1000;

let names, db, server, passwords;
// What the setup created, by the label this file calls it.
const ticket = {}, schedule = {}, request = {}, vehicle = {};

// ---------------------------------------------------------------- the server with a controllable clock

async function serve(trialNames, extra = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, [join(B3, 'dist', 'main.js'), 'api'], {cwd: B3, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, B3_ENV: 'test', B3_SESSION_MODE: 'identity', B3_CLOCK: 'fixture',
      B3_PORT: String(port), B3_DB_PORT: compose(trialNames, 'port', 'db', '5432').split(':').at(-1),
      B3_DB_PASSWORD: accounts(trialNames).dbPassword, B3_FILES: join(trialNames.home, 'test', 'files'), ...extra}});
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const exited = new Promise(resolve => child.once('close', resolve));
  const base = `http://127.0.0.1:${port}/`;
  await until(async () => {
    assert.equal(child.exitCode, null, output);
    return (await fetch(base + 'health/live').catch(() => null))?.ok;
  }, 'the server', 60_000);
  return {base, stop: async () => { child.kill(); await exited; }};
}

async function clock(trialNames, ms) {
  await mkdir(join(trialNames.home, 'test', 'files'), {recursive: true});
  await writeFile(join(trialNames.home, 'test', 'clock'), String(ms));
}
const at = ms => clock(names, ms);

async function send(base, path, token, body) {
  const response = await fetch(base + path, {method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: {'Content-Type': 'application/json', ...(token && {Authorization: 'Bearer ' + token}),
      ...(body && {'Idempotency-Key': randomBytes(12).toString('hex')})}});
  return {status: response.status, body: await response.json()};
}
const call = (path, token, body) => send(server.base, path, token, body);
async function ok(path, token, body) {
  const answer = await call(path, token, body);
  assert.ok(answer.status < 300, `${path}: ${answer.status} ${JSON.stringify(answer.body)}`);
  return answer.body;
}
const signIn = async member => (await ok('v2/login', '',
  {site: member[0], username: member, password: passwords[member]})).token;
// Sessions last eight hours of the fixture clock, so they are renewed after it is moved far.
const signedIn = async (...members) => Object.fromEntries(await Promise.all(members.map(async m => [m, await signIn(m)])));

const rows = async (text, values) => (await db.query(text, values)).rows;
const ids = async (text, values) => (await rows(text, values)).map(row => row.id).sort();
const version = async id => (await rows('SELECT version FROM repair WHERE id = $1', [id]))[0].version;
const vehicleId = async code => (await rows(`SELECT id FROM equipment WHERE site = $1 AND code = $2`,
  [code === 'XN-21' ? 'B' : 'A', code]))[0].id;
const sorted = list => list.map(row => row.id).sort();
const labelled = (map, ...keys) => keys.map(key => map[key]).sort();

before(async () => {
  names = await trial('guide');
  // Built, migrated and filled with the sample by the command people use; then served again with the test's clock.
  const app = await startApp(names);
  await stopApp(names, app);
  passwords = accounts(names).passwords;
  compose(names, 'up', '--detach', '--wait');
  db = await database(names);
  await at(START);
  server = await serve(names);
  for (const code of ['XN-11', 'XN-12', 'XN-13', 'XN-21']) vehicle[code] = await vehicleId(code);
}, {timeout: 400_000});

after(async () => {
  await server?.stop();
  await db?.end();
  if (names) await destroy(names);
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 120_000}, run);

// ---------------------------------------------------------------- V04: the figures

// The same groups written again, straight from the tables, without any of the application's code.
async function counted(now, today) {
  const open = `r.site = 'A' AND r.state <> 'CLOSED'`;
  const unreadable = `EXISTS (SELECT 1 FROM repair_plan_event e WHERE e.site = r.site AND e.repair_id = r.id
    AND e.action = 'EXTEND' AND e.extension_id IS NULL)`;
  const deadline = `COALESCE((SELECT e.due_ms FROM repair_plan_event e WHERE e.site = r.site AND e.repair_id = r.id
    AND e.action = 'EXTEND' ORDER BY e.at_ms DESC, e.sequence DESC LIMIT 1),
    (SELECT p.base_due_ms FROM repair_plan p WHERE p.site = r.site AND p.repair_id = r.id))`;
  const marks = `WITH m AS (SELECT c.id, c.hours, c.current_meter AS meter,
      (c.completed + make_interval(months => c.months))::date AS date,
      CASE WHEN c.hours IS NULL OR c.meter_review THEN NULL
        WHEN c.confirmed_meter IS NOT NULL THEN c.confirmed_meter + c.hours - c.confirmed_elapsed
        ELSE c.completed_meter + c.hours END AS mark
    FROM maintenance_cycle c JOIN equipment e ON (e.site, e.id) = (c.site, c.equipment)
    WHERE c.site = 'A' AND e.lifecycle = 'ACTIVE'),
    d AS (SELECT *, COALESCE(date <= $1::date, false) OR COALESCE(meter >= mark, false) AS due FROM m)`;
  const pending = `SELECT id FROM life_request WHERE status = 'PENDING'`;
  return {
    waiting: await ids(`SELECT r.id FROM repair r WHERE r.site = 'A' AND r.state = 'REPORTED'`),
    working: await ids(`SELECT r.id FROM repair r WHERE r.site = 'A' AND r.state = 'ASSIGNED'`),
    overdue: await ids(`SELECT r.id FROM repair r WHERE ${open} AND NOT ${unreadable} AND ${deadline} < $1::bigint`, [now]),
    review: await ids(`SELECT r.id FROM repair r WHERE ${open} AND ${unreadable}`),
    due: await ids(`${marks} SELECT id FROM d WHERE due`, [today]),
    soon: await ids(`${marks} SELECT id FROM d WHERE NOT due AND (COALESCE(date > $1::date AND date <= $1::date + 30, false)
      OR COALESCE(mark - meter <= hours * 0.1, false))`, [today]),
    confirm: await ids(`${marks} SELECT id FROM d WHERE hours IS NOT NULL AND mark IS NULL AND $1::date IS NOT NULL`, [today]),
    approve: await ids(`${pending} AND ((kind = 'TRANSFER' AND target = 'A') OR (kind = 'RETIRE' AND source = 'A'))`),
    sent: await ids(`${pending} AND kind = 'TRANSFER' AND source = 'A'`),
    // No checklist has been sent in this trial, so no vehicle waits for a reconciliation.
    reconcile: [],
  };
}

// The overview's groups as id sets, after checking them against the database.
async function figures(token, now, today) {
  const view = await ok('v2/overview', token);
  assert.equal(view.atMs, now);
  assert.equal(view.today, today);
  assert.deepEqual(view.thresholds, {days: 30, hoursPercent: 10});
  const got = Object.fromEntries(Object.entries(view.groups).map(([key, list]) => [key, sorted(list)]));
  assert.deepEqual(got, await counted(now, today));
  return {view, got};
}

step('V04: the sample work is set up through the server', async () => {
  const t = await signedIn('A-M', 'A-NV11', 'A-NV13', 'A-NV14', 'B-M', 'B-NV11');
  const report = async (label, member, code, description) => {
    ticket[label] = (await ok('v1/repairs', t[member], {equipmentId: vehicle[code], description, attachmentIds: []})).id;
  };
  const plan = async (label, code, dueMs, manager = 'A-M') => {
    ticket[label] = (await ok('v2/plan', t[manager], {action: 'CREATE', equipment: vehicle[code],
      description: 'Phiếu ' + label, dueMs, reason: 'Lịch thử'})).id;
  };
  const assign = async (label, member) => ok(`v1/repairs/${ticket[label]}/assign`, t['A-M'],
    {version: await version(ticket[label]), assignee: member});
  const change = async (label, body) => ok('v2/plan', t['A-M'], {id: ticket[label],
    revision: (await rows('SELECT revision FROM repair_plan WHERE repair_id = $1', [ticket[label]]))[0].revision,
    reason: 'Lý do thử', ...body});

  await report('old', 'A-NV11', 'XN-11', 'Báo hỏng chưa giao');
  await report('given', 'A-NV11', 'XN-11', 'Báo hỏng đã giao');
  await assign('given', 'A-NV13');
  await plan('planned', 'XN-12', START + 60_000);
  await plan('turned', 'XN-11', START + 120_000);
  await assign('turned', 'A-NV14');
  await change('turned', {action: 'CONVERT', kind: 'BREAKDOWN', dueMs: null});
  await plan('unclear', 'XN-12', START + 180_000);
  await assign('unclear', 'A-NV13');
  await change('unclear', {action: 'EXTEND', dueMs: START + 240_000});
  // Data of an older system: an extension that cannot be told apart, which the rules send for checking.
  await db.query(`UPDATE repair_plan_event SET extension_id = NULL WHERE repair_id = $1 AND action = 'EXTEND'`, [ticket.unclear]);
  await plan('done', 'XN-11', START + 30_000);
  await assign('done', 'A-NV13');
  await ok(`v1/repairs/${ticket.done}/close`, t['A-NV13'], {version: await version(ticket.done), work: 'Đã xong'});
  await plan('linked', 'XN-11', FAR);
  await assign('linked', 'A-NV13');

  const cycle = async (label, code, fields, manager = 'A-M') => {
    schedule[label] = (await ok('v2/cycle', t[manager], {action: 'CREATE', equipment: vehicle[code], system: label,
      kind: 'SERVICE', job: 'Việc ' + label, completed: '2030-01-01', completedMeter: null, currentMeter: null,
      months: null, hours: null, reason: 'Lịch thử', ...fields})).id;
  };
  // By the calendar, on 10 March 2030: due today, 30, 31 and 1 day away.
  await cycle('C1', 'XN-11', {months: 1, completed: '2030-02-10'});
  await cycle('C2', 'XN-11', {months: 12, completed: '2029-04-09'});
  await cycle('C3', 'XN-11', {months: 12, completed: '2029-04-10'});
  await cycle('C4', 'XN-11', {months: 12, completed: '2029-03-11'});
  // By the meter: a mark of 300.5, so a tenth of the cycle is 10.05 hours.
  await cycle('C5', 'XN-11', {hours: 100.5, completedMeter: 200, currentMeter: 290.45});
  await cycle('C6', 'XN-11', {hours: 100.5, completedMeter: 200, currentMeter: 290.44});
  await cycle('C7', 'XN-11', {hours: 100.5, completedMeter: 200, currentMeter: 300.5});
  // Hours still to be confirmed, with and without a date that is near.
  await cycle('C8', 'XN-12', {hours: 100, months: 12, completed: '2029-04-09'});
  await cycle('C9', 'XN-12', {hours: 100, completedMeter: 10});
  // Confirmed afterwards: what is left is compared with the whole cycle of 100 hours, not with the remainder.
  for (const [label, elapsed] of [['C10', 89.99], ['C11', 90]]) {
    await cycle(label, 'XN-12', {hours: 100, completedMeter: 500, currentMeter: 400});
    await ok('v2/cycle', t['A-M'], {action: 'CONFIRM', id: schedule[label], revision: 1, currentMeter: 1000, elapsed,
      reason: 'Xác nhận thử'});
  }
  // Near by date and by hours at once: still one row.
  await cycle('C12', 'XN-12', {months: 12, completed: '2029-04-09', hours: 100, completedMeter: 0, currentMeter: 95});
  await cycle('D1', 'XN-13', {months: 1, completed: '2030-02-01'});
  await cycle('D2', 'XN-13', {months: 12, completed: '2029-03-20'});
  await ok('v2/cycle', t['A-M'], {action: 'LINK', id: schedule.C1, revision: 1, repairId: ticket.linked, reason: 'Gắn thử'});

  // Site B has late work and due schedules of its own, none of which may count for A.
  await plan('other', 'XN-21', START + 1, 'B-M');
  await cycle('B1', 'XN-21', {months: 1, completed: '2030-02-01'}, 'B-M');

  const life = async (manager, code, kind, target) => {
    const view = await ok('v2/life', t[manager]);
    const asset = view.assets.find(a => a.code === code);
    return (await ok('v2/life/propose', t[manager],
      {equipment: asset.id, version: asset.version, kind, target, reason: 'Đề nghị thử'})).id;
  };
  request.retire = await life('A-M', 'XN-12', 'RETIRE', null);
  request.out = await life('A-M', 'XN-13', 'TRANSFER', 'B');
  request.in = await life('B-M', 'XN-21', 'TRANSFER', 'A');
});

step('V04: each figure equals the database and the sample worked out by hand', async () => {
  const token = await signIn('A-M');
  const {view, got} = await figures(token, START, '2030-03-10');
  assert.deepEqual(got, {
    waiting: labelled(ticket, 'old', 'planned'),
    working: labelled(ticket, 'given', 'turned', 'unclear', 'linked'),
    overdue: [],
    review: labelled(ticket, 'unclear'),
    due: labelled(schedule, 'C1', 'C7', 'D1'),
    soon: labelled(schedule, 'C2', 'C4', 'C5', 'C8', 'C11', 'C12', 'D2'),
    confirm: labelled(schedule, 'C8', 'C9'),
    approve: labelled(request, 'retire', 'in'),
    sent: labelled(request, 'out'),
    reconcile: [],
  });
  assert.deepEqual(view.groups.review.map(row => [row.code, row.dueMs, row.review]), [['XN-12', null, true]]);
  const linked = view.groups.due.find(row => row.id === schedule.C1);
  assert.deepEqual([linked.code, linked.system, linked.date, linked.linked], ['XN-11', 'C1', '2030-03-10', true]);
  assert.deepEqual(view.groups.soon.find(row => row.id === schedule.C11).meter, 1010);
  assert.deepEqual(view.groups.sent.map(row => [row.code, row.kind, row.from, row.to]), [['XN-13', 'TRANSFER', 'A', 'B']]);
  assert.deepEqual(view.names, {'A-NV13': 'Thợ sửa mẫu 13', 'A-NV14': 'Thợ sửa mẫu 14'});

  const other = await ok('v2/overview', await signIn('B-M'));
  assert.deepEqual(sorted(other.groups.approve), labelled(request, 'out'));
  assert.deepEqual(sorted(other.groups.sent), labelled(request, 'in'));
  assert.deepEqual(sorted(other.groups.due), labelled(schedule, 'B1'));
});

step('V04: a ticket is late only after its deadline, and only while it has one and is open', async () => {
  const token = await signIn('A-M');
  for (const [offset, late] of [[59_999, []], [60_000, []], [60_001, ['planned']], [120_000, ['planned']],
    [120_001, ['planned', 'turned']], [10 * 60_000, ['planned', 'turned']]]) {
    await at(START + offset);
    const view = await ok('v2/overview', token);
    // Earliest deadline first; the unclear and the closed ticket are past theirs too and are not here.
    assert.deepEqual(view.groups.overdue.map(row => row.id), late.map(label => ticket[label]), 'at ' + offset);
  }
  // Tickets without a deadline are never late, however old.
  await at(FAR + 1);
  const view = (await figures(await signIn('A-M'), FAR + 1, new Date(FAR + 1 + 7 * 3600_000).toISOString().slice(0, 10))).view;
  assert.deepEqual(view.groups.overdue.map(row => row.id), ['planned', 'turned', 'linked'].map(label => ticket[label]));

  await at(START + 10 * 60_000);
  const t = await signedIn('A-M', 'A-NV14');
  await ok('v2/plan', t['A-M'], {action: 'CONVERT', id: ticket.turned, revision: 2, kind: 'PLANNED', dueMs: null, reason: 'Lại kế hoạch'});
  await ok('v2/plan', t['A-M'], {action: 'EXTEND', id: ticket.turned, revision: 3, dueMs: FAR, reason: 'Gia hạn'});
  let now = (await figures(t['A-M'], START + 10 * 60_000, '2030-03-10')).got;
  assert.deepEqual(now.overdue, labelled(ticket, 'planned'));
  await ok(`v1/repairs/${ticket.turned}/close`, t['A-NV14'], {version: await version(ticket.turned), work: 'Đã làm'});
  now = (await figures(t['A-M'], START + 10 * 60_000, '2030-03-10')).got;
  assert.deepEqual(now.working, labelled(ticket, 'given', 'unclear', 'linked'));
});

step('V04: the calendar day turns at midnight in Vietnam, not at midnight elsewhere', async () => {
  const midnight = Date.parse('2030-03-11T00:00:00+07:00');
  await at(midnight - 1);
  let {got} = await figures(await signIn('A-M'), midnight - 1, '2030-03-10');
  assert.deepEqual(got.due, labelled(schedule, 'C1', 'C7', 'D1'));
  assert.deepEqual(got.soon, labelled(schedule, 'C2', 'C4', 'C5', 'C8', 'C11', 'C12', 'D2'));
  await at(midnight);
  ({got} = await figures(await signIn('A-M'), midnight, '2030-03-11'));
  assert.deepEqual(got.due, labelled(schedule, 'C1', 'C4', 'C7', 'D1'));
  assert.deepEqual(got.soon, labelled(schedule, 'C2', 'C3', 'C5', 'C8', 'C11', 'C12', 'D2'));
  await at(START + 10 * 60_000);
});

// Makes the overview's statement wait in its first part, the tickets, until release() is called.
async function halted(work) {
  await db.query('ALTER TABLE repair_plan RENAME TO repair_plan_table');
  await db.query(`CREATE FUNCTION guide_gate() RETURNS boolean LANGUAGE plpgsql VOLATILE AS
    'BEGIN PERFORM pg_advisory_xact_lock_shared(4711); RETURN true; END'`);
  await db.query('CREATE VIEW repair_plan AS SELECT * FROM repair_plan_table WHERE guide_gate()');
  const holder = await database(names);
  try {
    await holder.query('SELECT pg_advisory_lock(4711)');
    const waiting = () => until(async () => (await rows(
      `SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = 4711 AND NOT granted`)).length, 'the statement to wait');
    await work(waiting, () => holder.query('SELECT pg_advisory_unlock(4711)'));
  } finally {
    await holder.end();
    await db.query('DROP VIEW repair_plan');
    await db.query('DROP FUNCTION guide_gate');
    await db.query('ALTER TABLE repair_plan_table RENAME TO repair_plan');
  }
}

step('V04: all figures of one answer are from one moment, while others write', async () => {
  const token = await signIn('A-M');
  const before = await ok('v2/overview', token);
  await halted(async (waiting, release) => {
    const answer = call('v2/overview', token);
    await waiting();
    // Changes to the parts the statement has not reached yet.
    await db.query(`UPDATE maintenance_cycle SET completed = '2030-03-09' WHERE id = $1`, [schedule.C1]);
    await db.query(`UPDATE life_request SET status = 'CANCEL' WHERE id = $1`, [request.retire]);
    await release();
    const {status, body} = await answer;
    assert.equal(status, 200);
    assert.deepEqual(body.groups, before.groups);
  });
  const later = await ok('v2/overview', token);
  assert.equal(later.groups.due.length, before.groups.due.length - 1);
  assert.equal(later.groups.approve.length, before.groups.approve.length - 1);
  await db.query(`UPDATE maintenance_cycle SET completed = '2030-02-10' WHERE id = $1`, [schedule.C1]);
  await db.query(`UPDATE life_request SET status = 'PENDING' WHERE id = $1`, [request.retire]);
});

step('V04: a sign-in that runs out or is revoked while the figures are read gets nothing', async () => {
  const token = await signIn('A-M');
  await halted(async (waiting, release) => {
    const answer = call('v2/overview', token);
    await waiting();
    await at(START + 2 * DAY);
    await release();
    const {status, body} = await answer;
    assert.deepEqual([status, body.code, body.groups], [401, 'SESSION', undefined]);
  });
  await at(START + 10 * 60_000);
  const next = await signIn('A-M');
  const holder = await database(names);
  try {
    await holder.query('BEGIN');
    await holder.query(`SELECT 1 FROM member WHERE site = 'A' AND id = 'A-M' FOR UPDATE`);
    const answer = call('v2/overview', next);
    await until(async () => (await rows(`SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock'`)).length,
      'the request to wait for the member');
    await holder.query(`UPDATE identity_session SET revoked_ms = 1 WHERE member = 'A-M' AND revoked_ms IS NULL`);
    await holder.query('COMMIT');
    assert.equal((await answer).status, 401);
  } finally {
    await holder.end();
  }
});

step('V04: only a manager, only without parameters', async () => {
  const t = await signedIn('A-M', 'A-NV11', 'A-NV13', 'A-D');
  assert.equal((await call('v2/overview', '')).status, 401);
  for (const member of ['A-NV11', 'A-NV13', 'A-D']) assert.equal((await call('v2/overview', t[member])).status, 403, member);
  assert.equal((await call('v2/overview?site=B', t['A-M'])).status, 400);
});

step('V04: accepting and refusing requests, and a vehicle leaving, change the figures', async () => {
  const t = await signedIn('A-M', 'B-M');
  await ok('v2/life/decide', t['A-M'], {id: request.in, action: 'REJECT', reason: 'Không nhận'});
  await ok('v2/life/decide', t['A-M'], {id: request.retire, action: 'CANCEL', reason: 'Giữ xe'});
  let {got} = await figures(t['A-M'], START + 10 * 60_000, '2030-03-10');
  assert.deepEqual([got.approve, got.sent], [[], labelled(request, 'out')]);
  await ok('v2/life/decide', t['B-M'], {id: request.out, action: 'ACCEPT', code: 'XN-31', reason: 'Nhận xe'});
  ({got} = await figures(t['A-M'], START + 10 * 60_000, '2030-03-10'));
  assert.deepEqual(got.sent, []);
  // The vehicle that left takes its due and soon schedules out of the figures; its history stays.
  assert.deepEqual(got.due, labelled(schedule, 'C1', 'C7'));
  assert.deepEqual(got.soon, labelled(schedule, 'C2', 'C4', 'C5', 'C8', 'C11', 'C12'));
});

// ---------------------------------------------------------------- V01: the pick lists

step('V01: each list holds exactly the people and vehicles the server would accept', async () => {
  const added = [['A', 'NV40', 'OPERATOR', 'Trùng Tên'], ['A', 'NV41', 'OPERATOR', 'Trùng Tên'], ['A', 'NV42', 'OPERATOR', null],
    ['A', 'NV43', 'OPERATOR', 'Bị khóa'], ['A', 'NV44', 'OPERATOR', 'Đã nghỉ'], ['A', 'NV45', 'OPERATOR', 'Chưa có tài khoản'],
    ['A', 'NV46', 'OPERATOR', 'Nghỉ trước khi cấp'], ['A', 'NV47', 'TECH', 'Thợ mới'], ['B', 'NV48', 'OPERATOR', 'Người bên B']];
  for (const [site, code, role, name] of added) {
    await db.query('INSERT INTO employee(site, id, member_id, role, display_name) VALUES ($1, $2, $3, $4, $5)',
      [site, code, `${site}-${code}`, role, name]);
  }
  const t = await signedIn('A-M', 'A-D', 'A-NV11', 'A-NV13');
  for (const code of ['NV40', 'NV41', 'NV42', 'NV43', 'NV44']) {
    passwords['A-' + code] = 'mat-khau-' + code;
    await ok('v2/accounts', t['A-D'], {employee: code, username: 'A-' + code, password: passwords['A-' + code]});
  }
  await ok('v2/accounts/A-NV43/lock', t['A-D'], {});
  await db.query(`UPDATE employee SET active = false WHERE site = 'A' AND id IN ('NV44', 'NV46')`);

  const accountView = await ok('v2/accounts', t['A-D']);
  assert.deepEqual(Object.keys(accountView).filter(key => !['items', 'recovery', 'approve'].includes(key)), []);
  const offered = accountView.items.filter(row => row.canCreate);
  assert.deepEqual(offered.map(row => [row.employee, row.name]), [['NV45', 'Chưa có tài khoản'], ['NV47', 'Thợ mới']]);
  const editable = accountView.items.filter(row => row.username !== null && row.employeeActive);
  assert.deepEqual(editable.map(row => row.member).sort(), ['A-M', 'A-NV11', 'A-NV12', 'A-NV13', 'A-NV14',
    'A-NV40', 'A-NV41', 'A-NV42', 'A-NV43']);
  assert.deepEqual(editable.filter(row => !row.active).map(row => row.member), ['A-NV43']);
  assert.equal(editable.find(row => row.member === 'A-NV42').name, null);
  // Everyone offered for a new account is accepted; nobody else is.
  for (const code of ['NV46', 'NV44', 'NV48', 'NV11']) {
    assert.ok((await call('v2/accounts', t['A-D'], {employee: code, username: 'thu-' + code, password: 'mat-khau-thu-1'})).status >= 400, code);
  }

  const operators = ['A-NV11', 'A-NV12', 'A-NV40', 'A-NV41', 'A-NV42'];
  const grants = await ok('v2/grants', t['A-M']);
  assert.deepEqual([...grants.operators].sort(), operators);
  assert.deepEqual((await ok('v2/life', t['A-M'])).operators, operators);
  // XN-13 has been transferred and the sample's vehicle X is retired: neither is offered.
  assert.deepEqual(grants.vehicles.map(v => [v.code, v.name]), [['XN-11', 'Xe nâng XN-11'], ['XN-12', 'Xe nâng XN-12']]);
  assert.equal(grants.names['A-NV40'], 'Trùng Tên');
  assert.equal(grants.names['A-NV41'], 'Trùng Tên');
  assert.equal(grants.names['A-NV42'], undefined);

  // The lists stay with their roles.
  for (const [path, member] of [['v2/grants', 'A-NV11'], ['v2/life', 'A-NV13'], ['v2/accounts', 'A-M'], ['v2/grants', 'A-D']]) {
    assert.equal((await call(path, t[member])).status, 403, `${member} ${path}`);
  }

  // A locked account is in the list so that it can be opened again, and can then be given a vehicle.
  await ok('v2/accounts/A-NV43/unlock', t['A-D'], {});
  assert.deepEqual([...(await ok('v2/grants', t['A-M'])).operators].sort(), [...operators, 'A-NV43'].sort());
  await ok('v2/accounts/A-NV43/lock', t['A-D'], {});
  // A choice that stopped being valid is refused and nothing is written.
  const before = (await rows('SELECT count(*)::int AS n FROM equipment_grant'))[0].n;
  const refused = await call('v2/grants', t['A-M'],
    {member: 'A-NV43', equipment: vehicle['XN-11'], startMs: START, endMs: FAR, reason: 'Người đã bị khóa'});
  assert.deepEqual([refused.status, refused.body.code], [404, 'NOT_FOUND']);
  assert.equal((await rows('SELECT count(*)::int AS n FROM equipment_grant'))[0].n, before);
});

// ---------------------------------------------------------------- V02: names beside codes

// Every member of the site that the response mentions and who has a name, and nobody else.
async function namesMatch(path, token) {
  const {names: given, ...rest} = await ok(path, token);
  const mentioned = new Set();
  JSON.stringify(rest, (key, value) => { if (typeof value === 'string') mentioned.add(value); return value; });
  const known = await rows(`SELECT member_id AS member, display_name AS name FROM employee
    WHERE site = 'A' AND display_name IS NOT NULL AND member_id = ANY($1)`, [[...mentioned]]);
  assert.deepEqual(given ?? {}, Object.fromEntries(known.map(row => [row.member, row.name])), path);
  return given ?? {};
}

step('V02: a response names exactly the people it mentions, and its old fields are as before', async () => {
  // The database's own manager has no profile name; give one so that what a manager did is named too.
  await db.query(`UPDATE employee SET display_name = 'Quản lý mẫu' WHERE site = 'A' AND member_id = 'A-M'`);
  // The same member code at another site: that person's name must never appear here.
  await db.query(`INSERT INTO employee(site, id, member_id, role, display_name)
    VALUES ('B', 'NV99', 'A-NV13', 'TECH', 'Người nơi khác')`);
  const t = await signedIn('A-M', 'A-NV13', 'A-NV14', 'A-NV11');
  await ok('v2/journal', t['A-NV13'], {repairId: ticket.given, text: 'Đã xem'});
  await ok(`v2/repairs/${ticket.given}/reassign`, t['A-M'],
    {version: await version(ticket.given), assignee: 'A-NV14', reason: 'Đổi ca'});
  await ok('v2/batch', t['A-M'], {action: 'SAVE', revision: 0, reason: 'Mẫu', group: 'NHOM-NANG', system: 'PHANH',
    kind: 'SERVICE', job: 'Bảo dưỡng', months: 3, hours: null});
  for (const path of ['v2/workshop', 'v2/plan', 'v2/cycle', 'v2/batch', 'v2/life', 'v2/grants', 'v2/overview']) {
    const given = await namesMatch(path, t['A-M']);
    assert.ok(Object.keys(given).length, path);
  }
  const workshop = await ok('v2/workshop', t['A-M']);
  assert.ok(workshop.technicians.every(x => typeof x === 'string'), 'technicians stay an array of codes');
  assert.ok((await ok('v2/plan', t['A-M'])).technicians.every(x => typeof x === 'string'));

  // A technician sees only their own name and those who wrote on the tickets now theirs.
  const mine = await namesMatch('v2/workshop', t['A-NV14']);
  assert.deepEqual(Object.keys(mine).sort(), ['A-NV13', 'A-NV14']);
  const other = await namesMatch('v2/workshop', t['A-NV13']);
  assert.deepEqual(Object.keys(other), ['A-NV13']);
  // An operator gets nothing new.
  assert.equal((await ok('v2/my-repairs', t['A-NV11'])).names, undefined);
  assert.deepEqual(Object.keys(await ok('v1/equipment', t['A-NV11'])).filter(key => key !== 'nextCursor'), ['items']);
});

// ---------------------------------------------------------------- V03: a vehicle lent for a time

step('V03: a grant works from exactly its start to just before its end, and never changes the holder', async () => {
  const from = START + DAY, to = from + 3600_000;
  await at(START);
  const lent = (await ok('v2/grants', await signIn('A-M'),
    {member: 'A-NV12', equipment: vehicle['XN-11'], startMs: from, endMs: to, reason: 'Thay ca'})).id;
  async function look(now) {
    await at(now);
    const t = await signedIn('A-M', 'A-NV12');
    const view = await ok('v2/grants', t['A-M']);
    assert.equal(view.nowMs, now);
    const listed = (await ok('v1/equipment', t['A-NV12'])).items.some(x => x.id === vehicle['XN-11']);
    const reported = await call('v1/repairs', t['A-NV12'], {equipmentId: vehicle['XN-11'], description: 'Thử ' + now, attachmentIds: []});
    const holder = (await ok('v2/life', t['A-M'])).assets.find(a => a.id === vehicle['XN-11']).member;
    assert.equal(holder, 'A-NV11');
    const grant = view.items.find(x => x.id === lent);
    assert.deepEqual([grant.code, grant.member, grant.startMs, grant.endMs, grant.reason], ['XN-11', 'A-NV12', from, to, 'Thay ca']);
    return [grant.state, listed, reported.status];
  }
  assert.deepEqual(await look(from - 1), ['UPCOMING', false, 404]);
  assert.deepEqual(await look(from), ['ACTIVE', true, 201]);
  assert.deepEqual(await look(to - 1), ['ACTIVE', true, 201]);
  assert.deepEqual(await look(to), ['ENDED', false, 404]);
  // Revoking a grant that has already ended leaves it ended.
  await ok(`v2/grants/${lent}/revoke`, await signIn('A-M'), {});
  assert.deepEqual(await look(to + 1), ['ENDED', false, 404]);
});

step('V03: taking a grant back, or the vehicle leaving, ends it as revoked', async () => {
  await at(START + 2 * DAY);
  const t = await signedIn('A-M', 'B-M');
  const give = async (member, code, startMs) => (await ok('v2/grants', t['A-M'],
    {member, equipment: vehicle[code], startMs, endMs: FAR, reason: 'Thử thu hồi'})).id;
  const states = async () => Object.fromEntries((await ok('v2/grants', t['A-M'])).items.map(x => [x.id, x.state]));
  const running = await give('A-NV12', 'XN-11', START);
  const later = await give('A-NV40', 'XN-11', START + 3 * DAY);
  const leaving = await give('A-NV41', 'XN-12', START);
  assert.deepEqual([(await states())[running], (await states())[later], (await states())[leaving]],
    ['ACTIVE', 'UPCOMING', 'ACTIVE']);
  await ok(`v2/grants/${running}/revoke`, t['A-M'], {});
  await ok(`v2/grants/${later}/revoke`, t['A-M'], {});
  // XN-12's open tickets are finished first, as a transfer requires.
  const techs = await signedIn('A-NV13');
  await ok(`v1/repairs/${ticket.planned}/assign`, t['A-M'], {version: await version(ticket.planned), assignee: 'A-NV13'});
  for (const label of ['planned', 'unclear']) {
    await ok(`v1/repairs/${ticket[label]}/close`, techs['A-NV13'], {version: await version(ticket[label]), work: 'Xong'});
  }
  const asset = (await ok('v2/life', t['A-M'])).assets.find(a => a.code === 'XN-12');
  const move = (await ok('v2/life/propose', t['A-M'],
    {equipment: asset.id, version: asset.version, kind: 'TRANSFER', target: 'B', reason: 'Chuyển'})).id;
  await ok('v2/life/decide', t['B-M'], {id: move, action: 'ACCEPT', code: 'XN-32', reason: 'Nhận'});
  assert.deepEqual([(await states())[running], (await states())[later], (await states())[leaving]],
    ['REVOKED', 'REVOKED', 'REVOKED']);
});

// ---------------------------------------------------------------- installations without the later parts

// A separate database holding only the first files, served by the same program.
async function partial(tag, files, work) {
  const other = await trial(tag);
  let running, client;
  try {
    await plant(other, 0, files);
    compose(other, 'up', '--detach', '--wait');
    client = await database(other);
    const members = (await client.query('SELECT id FROM member')).rows.map(row => row.id);
    const secrets = Object.fromEntries(members.map(id => [id, 'mat-khau-' + id]));
    await clock(other, START);
    running = await serve(other, {B5_SEED_PASSWORD: JSON.stringify(secrets)});
    const get = async (path, member) => {
      const {body} = await send(running.base, 'v2/login', '', {site: 'A', username: member, password: secrets[member]});
      const answer = await send(running.base, path, body.token);
      assert.equal(answer.status, 200, `${path}: ${JSON.stringify(answer.body)}`);
      return answer.body;
    };
    await work(get, client);
  } finally {
    await running?.stop();
    await client?.end();
    await destroy(other);
  }
}
const through = file => FILES.slice(0, FILES.findIndex(([name]) => name === file) + 1);

step('V04: parts that are not installed send no group at all', async () => {
  await partial('guidecore', through('b5.sql'), async get => {
    const view = await get('v2/overview', 'A-M');
    assert.deepEqual(view.groups, {waiting: [], working: []});
    assert.equal(view.names, undefined);
    // Without the name column everything still works, with codes alone.
    const accountsView = await get('v2/accounts', 'A-D');
    assert.ok(accountsView.items.length && accountsView.items.every(row => row.name === null));
    assert.deepEqual(Object.keys(accountsView).filter(key => key !== 'items' && key !== 'recovery'), []);
    const grants = await get('v2/grants', 'A-M');
    assert.ok(grants.vehicles.length && grants.vehicles.every(row => row.name === undefined));
  });
  await partial('guideimport', through('import.sql'), async get => {
    assert.deepEqual(Object.keys((await get('v2/overview', 'A-M')).groups), ['waiting', 'working']);
    // Profiles without a name: no names field at all.
    assert.equal((await get('v2/workshop', 'A-M')).names, undefined);
  });
});

step('V04: a retired vehicle is in no maintenance group, also where schedules do not yet follow vehicles', async () => {
  await partial('guidecycle', through('cycle.sql'), async (get, client) => {
    await client.query(`INSERT INTO equipment(site, id, code, lifecycle)
      VALUES ('A', 'CON', 'XN-90', 'ACTIVE'), ('A', 'HET', 'XN-91', 'RETIRED')`);
    for (const [id, equipment] of [['a'.repeat(32), 'CON'], ['b'.repeat(32), 'HET']]) {
      await client.query(`INSERT INTO maintenance_cycle(site, id, equipment, system, kind, job, months, hours, completed,
        meter_review, revision) VALUES ('A', $1, $2, 'PHANH', 'SERVICE', 'Kiểm tra', 1, 100, '2030-01-01', true, 1)`, [id, equipment]);
    }
    const view = await get('v2/overview', 'A-M');
    assert.deepEqual(Object.keys(view.groups),
      ['waiting', 'working', 'overdue', 'review', 'due', 'soon', 'confirm', 'approve', 'sent']);
    assert.deepEqual([view.groups.due, view.groups.confirm].map(list => list.map(row => row.code)), [['XN-90'], ['XN-90']]);
    assert.deepEqual(view.groups.soon, []);
  });
});
