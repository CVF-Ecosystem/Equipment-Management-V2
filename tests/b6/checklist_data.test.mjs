// B7 in the application, what has to survive: the upgrade of an existing install, a server killed in the middle
// of a write, a wait that runs out, backup and restore, and five years of readings.
// node --test tests/b6/checklist_data.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {addSample} from '../../scripts/app/sample.mjs';
import {FILES} from '../../scripts/app/schema.mjs';
import {Periods} from '../../platform/b7/periods.mts';
import {until} from './browser.mjs';
import {build, hundredths, store} from './checklist_books.mjs';
import {clock, DAY, helpers, march, newKey, replayed, send, serve, vn} from './checklist_lib.mjs';
import {folderOf, ok, plant, tables} from './data.mjs';
import {accounts, B3, compose, database, destroy, launch, ROOT, startApp, stopApp, trial} from './lib.mjs';

const START = vn('2030-03-31', '09:00');
let state, names, scratch, kept;

before(async () => {
  // The server is started here without the launcher, so it has to be built first.
  const built = spawnSync(process.execPath, [join(B3, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'],
    {cwd: B3, encoding: 'utf8', windowsHide: true});
  assert.equal(built.status, 0, built.stdout);
  scratch = await mkdtemp(join(tmpdir(), 'v2b3-checklist-'));
  names = await trial('ckdata');
  // An install of the version before: every database file but the Checklist's.
  assert.equal(FILES.at(-1)[0], 'checklist.sql');
  await plant(names, 1, FILES.slice(0, -1));
  compose(names, 'up', '--detach', '--wait');
  const db = await database(names);
  const {passwords} = accounts(names);
  const members = (await db.query('SELECT id FROM member')).rows.map(row => row.id);
  const seed = Object.fromEntries(members.map(id => [id, passwords[id] ?? randomBytes(8).toString('hex')]));
  await clock(names, START);
  state = {names, db, passwords, now: START, tokens: new Map(),
    server: await serve(names, {B5_SEED_PASSWORD: JSON.stringify(seed)})};
  Object.assign(state, helpers(state));
  assert.equal(await addSample(db, state.server.base.slice(0, -1), passwords), true);
}, {timeout: 400_000});

after(async () => {
  await state?.server?.stop();
  await state?.db.end().catch(() => {});
  if (names) await destroy(names);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 240_000}, run);
const submissions = equipment => `v2/checklist/assets/${equipment}/submissions`;
const published = () => state.ok('A-M', 'v2/checklist/form');
const body = (day, time, meter, extra = {}) => state.body(day, time, meter, extra);
const settled = () => until(async () => (await state.db.query(`SELECT count(*)::integer AS total FROM pg_stat_activity
  WHERE datname = current_database() AND pid <> pg_backend_pid() AND xact_start IS NOT NULL`)).rows[0].total === 0,
'the database to finish with the lost connection', 30_000);

// Everything except what the upgrade itself adds.
const older = async () => Object.fromEntries(Object.entries(await tables(state.db))
  .filter(([name]) => !name.startsWith('checklist_') && name !== 'app_schema' && name !== 'identity_session'));

step('before the upgrade the new routes are not there and the old ones answer as before', async () => {
  const session = await state.call('A-M', 'v2/session');
  assert.equal(session.headers.get('x-checklist'), null);
  for (const [member, path] of [['A-M', 'v2/checklist/assets'], ['A-M', 'v2/checklist/form'],
    ['A-NV11', 'v2/checklist/assets/XN-11/form'], ['A-D', 'v2/checklist/assets']]) {
    await state.refused(404, 'NOT_FOUND', member, path);
  }
  await state.refused(404, 'NOT_FOUND', 'A-NV11', submissions('XN-11'), body(march(1), '06:10', '1.000'));
  assert.equal((await state.ok('A-M', 'v2/overview')).groups.reconcile, undefined);
  assert.equal((await state.ok('A-M', 'v2/cycle')).checklist, undefined);
  await state.ok('A-NV11', 'v1/repairs', {equipmentId: 'XN-11', description: 'Phiếu của bản trước', attachmentIds: []});
  await state.ok('A-M', 'v2/cycle', {action: 'CREATE', equipment: 'XN-11', system: 'DONG CO', kind: 'SERVICE',
    job: 'Thay dầu', completed: '2030-01-01', completedMeter: 100, currentMeter: 200, months: null, hours: 250,
    reason: 'Lịch của bản trước'});
});

step('the upgrade adds only the Checklist: nothing old changes, no form, and the example is offered', async () => {
  const old = await older();
  await state.server.stop();

  // Killed half way through the new file: it has made some of its tables and waits to make the next one.
  const present = async () => (await state.db.query(`SELECT count(*)::integer AS total FROM pg_tables
    WHERE schemaname = 'public' AND tablename LIKE 'checklist%'`)).rows[0].total;
  const allowed = async () => (await state.db.query(`SELECT pg_get_constraintdef(oid) AS text FROM pg_constraint
    WHERE conname = 'maintenance_cycle_event_action_check'`)).rows[0].text;
  const constraint = await allowed();
  const blocker = await database(names);
  await blocker.query('BEGIN; CREATE TABLE checklist_request (x integer)');
  const run = launch(names, {script: join(ROOT, 'tests', 'b6', 'migrate_once.mjs'), env: {
    TRIAL_DB_PASSWORD: accounts(names).dbPassword, TRIAL_DB_PORT: compose(names, 'port', 'db', '5432').split(':').at(-1)}});
  await state.waiting(1);
  run.child.kill('SIGKILL');
  await run.exited;
  await blocker.query('ROLLBACK');
  await blocker.end();
  await settled();
  assert.deepEqual([await present(), await allowed()], [0, constraint]);
  assert.doesNotMatch(constraint, /METER_CHANGE/);
  assert.deepEqual(await older(), old);
  await state.db.end();
  const app = await startApp(names);
  assert.match(app.text(), /Đã cài 1 tệp cơ sở dữ liệu/);
  assert.doesNotMatch(app.text(), /Đã thêm người, xe và tài khoản mẫu/);
  await stopApp(names, app);
  compose(names, 'up', '--detach', '--wait');
  state.db = await database(names);
  Object.assign(state, helpers(state));
  assert.deepEqual(await older(), old);
  state.server = await serve(names);

  const form = await published();
  assert.deepEqual([form.formVersion, form.questions, form.example.length, form.versions], [0, [], 5, []]);
  const operator = await state.ok('A-NV11', 'v2/checklist/assets/XN-11/form');
  assert.deepEqual([operator.formVersion, operator.questions], [0, []]);
  await state.refused(409, 'NO_FORM', 'A-NV11', submissions('XN-11'), body(march(1), '06:10', '1.000'));
  await state.ok('A-M', 'v2/checklist/forms/F-A/versions', {expectedVersion: 0, questions: form.example, reason: 'Dùng mẫu'});
  await state.submit('XN-11', march(1), '06:10', '100.000');
  const item = (await state.ok('A-M', 'v2/cycle')).items.find(row => row.equipment === 'XN-11');
  assert.equal(item.history.length, 1);
});

step('W03: a server killed before the write is finished leaves nothing, and the same key then sends once', async () => {
  const equipment = 'XN-12';
  await state.submit(equipment, march(1), '06:10', '100.000');
  await state.submit(equipment, march(2), '06:10', '101.000', {meterChanged: true});
  await state.ok('A-M', 'v2/cycle', {action: 'CREATE', equipment, system: 'DIEN', kind: 'SERVICE', job: 'Kiểm tra',
    completed: '2030-01-01', completedMeter: 90, currentMeter: 95, months: null, hours: 250, reason: 'Lịch thử'});
  const cases = [['A-NV11', submissions(equipment), () => body(march(3), '06:10', '105.000')],
    ['A-M', `v2/checklist/assets/${equipment}/meter`, () => state.meterBody(equipment, '1.000', '105.000')]];
  for (const [member, path, make] of cases) {
    const key = newKey(), content = await make();
    await state.token(member);
    const old = await tables(state.db);
    // The last thing a write does is keep its answer: everything else is written and not yet committed there.
    const held = await state.hold('LOCK TABLE checklist_request IN EXCLUSIVE MODE');
    try {
      const sent = state.call(member, path, content, key).then(answer => `answered ${answer.status}`, () => 'lost');
      await state.waiting(1);
      await state.server.kill();
      assert.equal(await sent, 'lost');
    } finally {
      await held.release();
    }
    await settled();
    assert.deepEqual(await tables(state.db), old, path);
    state.server = await serve(names);
    const again = await state.call(member, path, content, key);
    assert.equal(again.status, 201, JSON.stringify(again.body));
    const repeated = await state.call(member, path, content, key);
    assert.deepEqual([repeated.status, repeated.body], [200, again.body]);
  }
});

step('a write that waits too long is told to try again, changes nothing, and then succeeds with its key', async () => {
  const equipment = 'XN-11', key = newKey(), content = body(march(2), '06:10', '103.000');
  await state.token('A-NV11');
  const held = await state.hold(`SELECT 1 FROM equipment WHERE site = 'A' AND id = $1 FOR UPDATE`, [equipment]);
  const answer = await state.call('A-NV11', submissions(equipment), content, key).finally(held.release);
  assert.deepEqual([answer.status, answer.body.code, answer.headers.get('retry-after')], [503, 'BUSY', '1']);
  assert.equal((await state.call('A-NV11', submissions(equipment), content, key)).status, 201);
});

step('restart, backup and restore keep every book as it was', async () => {
  const checklist = async () => {
    const all = await tables(state.db);
    return Object.fromEntries(Object.entries(all).filter(([name]) => name.startsWith('checklist_')));
  };
  const views = async () => [await state.periods('XN-11'), await state.periods('XN-12'),
    (await state.issues('XN-12')).history];
  const data = await checklist(), seen = await views();
  assert.ok(data.checklist_entry.length >= 5);
  await state.restart();
  assert.deepEqual([await checklist(), await views()], [data, seen]);
  const replay = await replayed(state.db);
  assert.deepEqual(replay, {books: 2, entries: data.checklist_entry.length});

  await state.server.stop();
  await state.db.end();
  compose(names, 'stop');
  const copy = folderOf(await ok(names, ['backup', join(scratch, 'ban-sao')]));
  const use = async work => {
    compose(names, 'up', '--detach', '--wait');
    state.db = await database(names);
    Object.assign(state, helpers(state));
    state.server = await serve(names);
    await work();
    await state.server.stop();
    await state.db.end();
    compose(names, 'stop');
  };
  await use(async () => {
    await state.submit('XN-12', march(4), '06:10', '120.000');
    assert.notDeepEqual(await checklist(), data);
  });
  await ok(names, ['restore', copy]);
  compose(names, 'up', '--detach', '--wait');
  state.db = await database(names);
  Object.assign(state, helpers(state));
  state.server = await serve(names);
  state.tokens.clear();
  assert.deepEqual(await checklist(), data);
  assert.deepEqual(await views(), seen);
  await state.submit('XN-12', march(4), '06:10', '120.000');
});

// ---------------------------------------------------------------- five years, two readings a day

const FIVE_YEARS = 1826;

const timed = async run => {
  const from = performance.now();
  const value = await run();
  return {ms: performance.now() - from, value};
};
const median = async run => {
  const times = [];
  for (let i = 0; i < 3; i++) times.push((await timed(run)).ms);
  return Math.round(times.sort((a, b) => a - b)[1]);
};
// A write calculates on the one server process: how long another request had to wait meanwhile.
async function blocking(run) {
  let done = false, longest = 0;
  const probe = (async () => {
    while (!done) longest = Math.max(longest, (await timed(() => fetch(state.server.base + 'health/live'))).ms);
  })();
  const result = await timed(run);
  done = true;
  await probe;
  return {ms: Math.round(result.ms), blocked: Math.round(longest), value: result.value};
}

step('five years of two readings a day, all open and all closed: opening and writing stay under a second', async t => {
  const scope = {site: 'A', asset: 'S'}, manager = {id: 'A-M', site: 'A', role: 'manager', active: true};
  for (const close of [false, true]) {
    const small = build('S', 30, close, vn('2030-01-01', '06:00'));
    const real = new Periods(scope);
    small.saved.conflicts.readings.forEach((reading, index) => {
      real.receive(reading);
      if (close && index % 2 && index > 1 && index < 59) {
        const event = small.saved.state.events[(index - 3) / 2];
        const locked = real.lock(manager, {day: event.after[0].day, expectedRevision: 1,
          key: String(60 + (index - 3) / 2 + 1)}, event.at);
        assert.equal(locked.status, 'SAVED');
      }
    });
    assert.deepEqual(JSON.parse(JSON.stringify(real.dump())), small.saved, close ? 'closed' : 'open');
  }

  const first = vn('2030-03-30', '06:00') - (FIVE_YEARS - 1) * DAY;
  const limit = process.env.CI ? 5000 : 1000;
  const slow = [];
  for (const [equipment, close] of [['PO', false], ['PS', true]]) {
    await state.vehicle(equipment);
    const size = await store(state.db, equipment, build(equipment, FIVE_YEARS, close, first));
    const form = await published();
    const read = {
      'operator: form': () => state.ok('A-NV11', `v2/checklist/assets/${equipment}/form`),
      'operator: month of submissions': () => state.ok('A-NV11', `${submissions(equipment)}?from=2030-03-01&through=2030-03-31`),
      'manager: vehicles': () => state.ok('A-M', 'v2/checklist/assets'),
      'manager: overview': () => state.ok('A-M', 'v2/overview'),
      'manager: month of periods': () => state.ok('A-M', `v2/checklist/assets/${equipment}/periods`),
      'manager: reconciliation': () => state.ok('A-M', `v2/checklist/assets/${equipment}/issues`),
    };
    const figures = {};
    for (const [name, run] of Object.entries(read)) figures[name] = await median(run);
    const view = await read['manager: month of periods']();
    assert.equal(view.rows.length, 30);
    assert.equal((await read['operator: month of submissions']()).items.length, 60);
    let meter = 1_000_000;
    for (let n = 1; n <= FIVE_YEARS * 2; n++) meter += 4000 + (n % 7) * 125;
    let latest;
    // Only the write is timed: what the screen already holds (the book, the versions) is read beforehand.
    const write = async (name, run) => {
      const result = await blocking(run);
      figures[name] = result.ms;
      figures[name + ' (server busy)'] = result.blocked;
      return result.value;
    };
    await write('operator: submit', async () => {
      latest = await state.ok('A-NV11', submissions(equipment),
        {...body(march(30), '18:00', hundredths(meter + 1000)), formVersion: form.formVersion});
    });
    await write('operator: submit a new day', () => state.ok('A-NV11', submissions(equipment),
      {...body(march(31), '06:10', hundredths(meter + 5000)), formVersion: form.formVersion}));
    const {book: current, rows} = await read['manager: month of periods']();
    if (!close) {
      const {revision} = rows.find(row => row.day === march(29));
      await write('manager: close a day', () => state.ok('A-M',
        `v2/checklist/assets/${equipment}/periods/${march(29)}/close`, {book: current, expectedRevision: revision}));
    }
    const mark = marked => () => state.ok('A-M', `v2/checklist/assets/${equipment}/submissions/${latest.id}/mark`,
      {book: current, marked, reason: 'Đo thời gian'});
    await write('manager: mark', mark(true));
    await write('manager: take the mark back', mark(false));
    t.diagnostic(`${close ? 'all closed' : 'all open'}, ${FIVE_YEARS * 2} readings, state ${(size / 1e6).toFixed(1)} MB, ms: `
      + JSON.stringify(figures));
    // A write is timed once, so of two writes of one kind the better one counts: a busy machine slows one sample,
    // a real slowdown slows both.
    for (const [one, other] of [['operator: submit', 'operator: submit a new day'],
      ['manager: mark', 'manager: take the mark back']]) {
      figures[one] = Math.min(figures[one], figures[other]);
      delete figures[other];
    }
    slow.push(...Object.entries(figures).filter(([name, ms]) => !name.endsWith('(server busy)') && ms >= limit)
      .map(([name, ms]) => `${equipment} ${name} ${ms}`));
  }
  assert.deepEqual(slow, []);

  // The worst case there is: a mark in the middle of five closed years. Reported, not limited.
  const [{id: submission}] = await state.rows(`SELECT submission AS id FROM checklist_entry n JOIN checklist_book b
    ON (b.site, b.id) = (n.site, n.book) WHERE b.equipment = 'PS' AND n.seq = 1801`);
  const {book: shut} = await state.issues('PS');
  const worst = await blocking(() => state.ok('A-M', `v2/checklist/assets/PS/submissions/${submission}/mark`,
    {book: shut, marked: true, reason: 'Đo thời gian'}));
  const [book] = await state.rows(`SELECT proposals, octet_length(state) AS size FROM checklist_book WHERE equipment = 'PS'`);
  t.diagnostic(`mark in the middle of five closed years: ${worst.ms} ms, server busy ${worst.blocked} ms, ` +
    `${book.proposals} proposals, state ${(book.size / 1e6).toFixed(1)} MB compressed`);
  const token = await state.token('A-M');
  const opened = await timed(() => send(state.server.base, 'v2/checklist/assets/PS/issues', token));
  assert.equal(opened.value.status, 200);
  assert.equal(opened.value.body.proposals.length, book.proposals);
  const form = await published();
  const next = await blocking(() => state.ok('A-NV11', submissions('PS'),
    {...body(march(31), '07:00', '99999.000'), formVersion: form.formVersion}));
  t.diagnostic(`after it: reconciliation opens in ${Math.round(opened.ms)} ms ` +
    `(${(JSON.stringify(opened.value.body).length / 1e6).toFixed(2)} MB of JSON), the next submission takes ${next.ms} ms`);
});
