// Shared by the Checklist tests: the application built and filled by the command people use, then served with a
// clock the test sets, a second database connection to hold locks with, and the requests written short.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
import {Periods} from '../../platform/b7/periods.mts';
import {until} from './browser.mjs';
import {accounts, B3, compose, database, destroy, freePort, startApp, stopApp, trial} from './lib.mjs';

export const DAY = 86_400_000;
export const HOUR = 3_600_000;
// The instant of a day and time on the site's clock, seven hours ahead of UTC.
export const vn = (day, time = '06:10:00.000') => Date.parse(`${day}T${time.length === 5 ? time + ':00.000' : time}+07:00`);
export const march = number => '2030-03-' + String(number).padStart(2, '0');

export async function serve(names, extra = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, [join(B3, 'dist', 'main.js'), 'api'], {cwd: B3, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'], env: {...process.env, B3_ENV: 'test', B3_SESSION_MODE: 'identity', B3_CLOCK: 'fixture',
      B3_PORT: String(port), B3_DB_PORT: compose(names, 'port', 'db', '5432').split(':').at(-1),
      B3_DB_PASSWORD: accounts(names).dbPassword, B3_FILES: join(names.home, 'test', 'files'), ...extra}});
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const exited = new Promise(resolve => child.once('close', resolve));
  const base = `http://127.0.0.1:${port}/`;
  await until(async () => {
    assert.equal(child.exitCode, null, output);
    return (await fetch(base + 'health/live').catch(() => null))?.ok;
  }, 'the server', 60_000);
  return {base, child, output: () => output, stop: async () => { child.kill(); await exited; },
    kill: async () => { child.kill('SIGKILL'); await exited; }};
}

export async function clock(names, ms) {
  await mkdir(join(names.home, 'test', 'files'), {recursive: true});
  await writeFile(join(names.home, 'test', 'clock'), String(ms));
}

export const newKey = () => randomBytes(12).toString('hex');

export async function send(base, path, token, body, key, headers = {}) {
  const response = await fetch(base + path, {method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: {'Content-Type': 'application/json', ...(token && {Authorization: 'Bearer ' + token}),
      ...(body !== undefined && {'Idempotency-Key': key ?? newKey()}), ...headers}});
  return {status: response.status, body: await response.json(), headers: response.headers};
}

// A world of its own: the sample sites, people and vehicles, the published example form, one test clock.
export async function world(tag, start) {
  const names = await trial(tag);
  const app = await startApp(names);
  await stopApp(names, app);
  const {passwords} = accounts(names);
  compose(names, 'up', '--detach', '--wait');
  const db = await database(names);
  await clock(names, start);
  const state = {names, db, passwords, server: await serve(names), now: start, tokens: new Map()};
  return Object.assign(state, helpers(state));
}

export function helpers(state) {
  const {db, names} = state;
  const api = {
    at: async ms => { state.now = ms; await clock(names, ms); },
    signIn: async member => {
      const answer = await send(state.server.base, 'v2/login', '',
        {site: member[0], username: member, password: state.passwords[member]});
      assert.equal(answer.status, 200, `${member}: ${JSON.stringify(answer.body)}`);
      state.tokens.set(member, answer.body.token);
      return answer.body.token;
    },
    token: async member => state.tokens.get(member) ?? await api.signIn(member),
    // Signs in again once when the clock has passed the end of the session.
    call: async (member, path, body, key) => {
      const sameKey = body === undefined ? undefined : key ?? newKey();
      let answer = await send(state.server.base, path, await api.token(member), body, sameKey);
      if (answer.status === 401) answer = await send(state.server.base, path, await api.signIn(member), body, sameKey);
      return answer;
    },
    ok: async (member, path, body, key) => {
      const answer = await api.call(member, path, body, key);
      assert.ok(answer.status < 300, `${path}: ${answer.status} ${JSON.stringify(answer.body)}`);
      return answer.body;
    },
    refused: async (status, code, member, path, body, key) => {
      const answer = await api.call(member, path, body, key);
      assert.deepEqual([answer.status, answer.body.code], [status, code], `${member} ${path} ${JSON.stringify(body)}`);
      return answer;
    },
    rows: async (text, values) => (await db.query(text, values)).rows,
    // A new vehicle at site A, held by operator NV11 from long ago, with a book of its own.
    vehicle: async (code, holder = 'NV11') => {
      await db.query(`INSERT INTO equipment(site, id, code, lifecycle) VALUES ('A', $1, $1, 'ACTIVE')`, [code]);
      await db.query(`INSERT INTO catalog_equipment(site, equipment, name, group_code) VALUES ('A', $1, $2, 'NHOM-NANG')`,
        [code, 'Xe ' + code]);
      if (holder) {
        await db.query(`INSERT INTO catalog_assignment(site, equipment, employee, starts_ms, ends_ms)
          SELECT 'A', $1, id, $3, $4 FROM employee WHERE site = 'A' AND member_id = $2`,
        [code, 'A-' + holder, Date.parse('2026-01-01T00:00:00Z'), Date.parse('2046-01-01T00:00:00Z')]);
      }
      return code;
    },
    // Another person with the same password as an existing one: a second manager, or an operator without a vehicle.
    clone: async (like, member, name) => {
      await db.query(`INSERT INTO employee SELECT (jsonb_populate_record(e, jsonb_build_object('id', 'E-' || $2::text,
        'member_id', $2::text, 'display_name', $3::text))).* FROM employee e WHERE site = 'A' AND member_id = $1`,
      [like, member, name]);
      await db.query(`INSERT INTO member SELECT (jsonb_populate_record(m, jsonb_build_object('id', $2::text,
        'employee', 'E-' || $2::text))).* FROM member m WHERE site = 'A' AND id = $1`, [like, member]);
      await db.query(`INSERT INTO account SELECT (jsonb_populate_record(a, jsonb_build_object('member', $2::text,
        'username', $2::text))).* FROM account a WHERE site = 'A' AND member = $1`, [like, member]);
      state.passwords[member] = state.passwords[like];
    },
    // One checklist sent by an operator. `meter` is the text of the reading; answers are all given.
    body: (day, time, meter, extra = {}) => ({formId: 'F-A', formVersion: 1, atMs: vn(day, time),
      ...(meter !== null && {meter}), answers: ['Q1', 'Q2', 'Q3', 'Q4'].map(id => ({id, value: 'Đạt'})), ...extra}),
    submit: (equipment, day, time, meter, {member = 'A-NV11', key, ...extra} = {}) =>
      api.ok(member, `v2/checklist/assets/${equipment}/submissions`, api.body(day, time, meter, extra), key),
    periods: (equipment, query = 'from=2030-03-01&through=2030-03-31', member = 'A-M') =>
      api.ok(member, `v2/checklist/assets/${equipment}/periods?${query}`),
    issues: (equipment, member = 'A-M') => api.ok(member, `v2/checklist/assets/${equipment}/issues`),
    // The manager's decisions, each with the book and versions read just before, as the screen would send them.
    mark: async (equipment, submission, marked, reason = 'Theo biên bản') => api.ok('A-M',
      `v2/checklist/assets/${equipment}/submissions/${submission}/mark`,
      {book: (await api.issues(equipment)).book, marked, reason}),
    resolve: async (equipment, action, selected, reason = 'Theo biên bản') => {
      const view = await api.issues(equipment);
      const group = view.groups.find(item => item.state === 'OPEN') ?? view.groups[0];
      return api.ok('A-M', `v2/checklist/assets/${equipment}/issues/${group.id}/decisions`, {book: view.book,
        expectedRevision: group.revision, action, ...(selected !== undefined && {selected}), reason});
    },
    meterBody: async (equipment, elapsed, current) => {
      const view = await api.issues(equipment);
      return {book: view.book, issue: view.meter?.issue ?? 'none', expectedRevision: view.meter?.revision ?? 1,
        elapsed, current, reason: 'Thay đồng hồ'};
    },
    confirm: async (equipment, elapsed, current) =>
      api.ok('A-M', `v2/checklist/assets/${equipment}/meter`, await api.meterBody(equipment, elapsed, current)),
    lock: async (equipment, day) => {
      const view = await api.periods(equipment);
      const row = view.rows.find(item => item.day === day);
      return api.ok('A-M', `v2/checklist/assets/${equipment}/periods/${day}/close`,
        {book: view.book, expectedRevision: row.revision});
    },
    // [day, hours or the reason there are none, state] of every period of March 2030.
    figures: async equipment => {
      const view = await api.periods(equipment);
      return {rows: view.rows.map(row => [row.day.slice(8), row.hours ?? row.reason, row.state]),
        total: view.total, needs: view.needsReconciliation};
    },
    // Resolves once that many connections of the database are waiting for a lock.
    waiting: (count, holder = db) => until(async () => (await holder.query(`SELECT count(*)::integer AS total
      FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`)).rows[0].total >= count,
    `${count} waiting for a lock`, 15_000),
    // A transaction of the test's own that keeps a lock until release() is called.
    hold: async (statement, values) => {
      const holder = await database(names);
      await holder.query('BEGIN');
      await holder.query(statement, values);
      return {release: async () => { await holder.query('ROLLBACK'); await holder.end(); }};
    },
    restart: async () => {
      await state.server.stop();
      state.server = await serve(names);
    },
    close: async () => {
      await state.server?.stop();
      await db.end();
      await destroy(names);
    },
  };
  return api;
}

// W03. Every book's entries played again through platform/b7, one by one and with nothing saved in between,
// must give exactly the state the application saved, and the summary columns that go with it.
export async function replayed(db) {
  const books = (await db.query('SELECT * FROM checklist_book ORDER BY site, id')).rows;
  let entries = 0;
  for (const book of books) {
    const {rows} = await db.query(`SELECT seq, kind, actor, recorded_ms::float8 AS at_server, at_ms::float8, reading, data
      FROM checklist_entry WHERE site = $1 AND book = $2 ORDER BY seq`, [book.site, book.id]);
    assert.equal(rows.length, book.seq, book.equipment);
    const model = new Periods({site: book.site, asset: book.equipment});
    let changed = false;
    for (const [index, row] of rows.entries()) {
      assert.equal(row.seq, index + 1, book.equipment);
      const {data, at_server: time} = row;
      const session = {id: row.actor, site: book.site, role: 'manager', active: true};
      const request = {key: String(row.seq), expectedRevision: data.expectedRevision, reason: data.reason};
      let status;
      if (row.kind === 'SUBMISSION') {
        if (!row.reading) continue;
        status = model.receive({site: book.site, asset: book.equipment, id: row.reading,
          at: new Date(row.at_ms).toISOString(), value: data.meter, valid: true,
          ...(data.meterChanged && {replaced: true})}).status;
      } else if (row.kind === 'MARK') {
        status = model.mark(session, data.reading, data.marked).status;
      } else if (row.kind === 'RESOLVE') {
        status = model.resolve(session, {...request, issue: data.issue, action: data.action,
          ...(data.selected !== null && {selectedId: data.selected})}, time).status;
      } else if (row.kind === 'METER') {
        status = model.confirm(session, {...request, issue: data.issue, elapsed: data.elapsed, current: data.current}, time).status;
      } else if (row.kind === 'LOCK') {
        status = model.lock(session, {...request, day: data.day}, time).status;
      } else {
        status = model.decide(session, {...request, proposal: data.proposal, action: data.action}, time).status;
      }
      assert.ok(['ACCEPTED', 'HISTORICAL', 'RESOLVED', 'CONFIRMED', 'SAVED'].includes(status), `${row.kind} ${status}`);
      changed = true;
    }
    entries += rows.length;
    if (!changed) {
      assert.equal(book.state, null);
      continue;
    }
    assert.equal(JSON.stringify(model.dump()), inflateSync(book.state).toString(), `the saved state of ${book.equipment}`);
    const summary = model.summary();
    assert.deepEqual([book.conflicts, book.meter, book.marks, book.proposals, book.review],
      [summary.conflicts, summary.meter, summary.marks, summary.proposals, summary.review], book.equipment);
    assert.equal(book.latest_day, summary.latest?.day ?? null);
  }
  return {books: books.length, entries};
}
