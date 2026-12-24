// S15: the ledger of database files, and the one command that builds and runs the application.
// node --test tests/b6/setup.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {FILES, migrate, SchemaError, unwrap} from '../../scripts/app/schema.mjs';
import {until} from './browser.mjs';
import {accounts, B3, compose, database, destroy, launch, ROOT, startApp, stopApp, trial} from './lib.mjs';

const LOCK = 7_240_316;
let scratch;
before(async () => { scratch = await mkdtemp(join(tmpdir(), 'v2b6-setup-')); });
after(async () => { await rm(scratch, {recursive: true, force: true}); });
const step = (name, run) => test(name, {timeout: 400_000}, run);

step('the list names every database file, and only the expected wrapper is accepted', async () => {
  const present = (await readdir(B3)).filter(name => name.endsWith('.sql') && !name.endsWith('_rollback.sql'));
  assert.deepEqual(FILES.map(([file]) => file).sort(), present.sort());
  for (const [file, wrapped] of FILES) {
    const body = unwrap((await readFile(join(B3, file), 'utf8')).replace(/\r\n/g, '\n'), wrapped, file);
    assert.ok(body.trim().length > 0, file);
  }
  const good = "-- COMMIT;\nBEGIN;\n/* ROLLBACK; /* nested */ ; */\nDO $$ BEGIN PERFORM 1; END $$;\nSELECT 'a;COMMIT;';\nCOMMIT;\n-- end\n";
  const body = unwrap(good, true, 'x.sql');
  assert.ok(body.includes('DO $$ BEGIN') && !/^\s*BEGIN;/m.test(body) && !/^COMMIT;/m.test(body));
  for (const bad of ['SELECT 1;', 'BEGIN; SELECT 1;', 'SELECT 1; COMMIT;', 'BEGIN; SELECT 1; COMMIT; SELECT 2;',
    'BEGIN; SELECT 1; COMMIT; BEGIN; SELECT 2; COMMIT;', 'BEGIN; COMMIT;', 'BEGIN ISOLATION LEVEL SERIALIZABLE; SELECT 1; COMMIT;',
    "BEGIN; SELECT 'x; COMMIT;"]) {
    assert.throws(() => unwrap(bad, true, 'x.sql'), SchemaError, bad);
  }
  for (const bad of ['SELECT 1; COMMIT;', 'BEGIN; SELECT 1;', 'SELECT 1; ROLLBACK', 'SAVEPOINT a; SELECT 1;']) {
    assert.throws(() => unwrap(bad, false, 'x.sql'), SchemaError, bad);
  }
});

step('a run killed inside a file leaves nothing of it; two runs apply once; an edited file stops', async t => {
  const names = await trial('mig');
  const password = randomBytes(16).toString('hex');
  await mkdir(names.home, {recursive: true});
  await writeFile(join(names.home, 'app.json'), JSON.stringify({dbPassword: password}));
  const open = [];
  const connect = async () => { const client = await database(names, password); open.push(client); return client; };
  const fresh = async () => {
    for (const client of open.splice(0)) await client.end();
    compose(names, 'down', '--volumes', '--remove-orphans');
    compose(names, 'up', '--detach', '--wait');
    return connect();
  };
  const once = () => launch(names, {script: join(ROOT, 'tests', 'b6', 'migrate_once.mjs'), env: {
    TRIAL_DB_PASSWORD: password, TRIAL_DB_PORT: compose(names, 'port', 'db', '5432').split(':').at(-1)}});
  const ledger = async client => (await client.query('SELECT file FROM app_schema ORDER BY position')).rows.map(r => r.file);
  const exists = async (client, table) => (await client.query('SELECT to_regclass($1) AS t', [table])).rows[0].t !== null;
  const waiting = async (client, type, count) => until(async () => (await client.query(
    'SELECT count(*)::int AS n FROM pg_locks WHERE locktype = $1 AND NOT granted', [type])).rows[0].n === count,
  count + ' waiting for a ' + type + ' lock');
  const all = FILES.map(([file]) => file);

  await t.test('killed in the middle of the last file', async () => {
    const db = await fresh();
    assert.deepEqual(await migrate(db, B3, FILES.slice(0, -2)), all.slice(0, -2));
    // input.sql creates its table, then waits here for the index on photo.
    const blocker = await connect();
    await blocker.query('BEGIN; LOCK TABLE photo IN ROW EXCLUSIVE MODE');
    const run = once();
    await waiting(db, 'relation', 1);
    run.child.kill('SIGKILL');
    await run.exited;
    await blocker.query('ROLLBACK');
    // The database finishes what it was sent, finds nobody to commit it and gives it up.
    await until(async () => (await db.query(`SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = 'b3_test' AND pid <> pg_backend_pid() AND state <> 'idle'`)).rows[0].n === 0, 'the dead run to end');
    assert.equal(await exists(db, 'employee_approval'), false);
    assert.equal(await exists(db, 'photo_repair_idx'), false);
    assert.deepEqual(await ledger(db), all.slice(0, -2));
    assert.deepEqual(await migrate(db, B3), ['input.sql', 'checklist.sql']);
    assert.equal(await exists(db, 'employee_approval'), true);
    assert.deepEqual(await migrate(db, B3), []);
    assert.deepEqual(await ledger(db), all);
  });

  await t.test('two runs at the same time', async () => {
    const db = await fresh();
    await db.query('SELECT pg_advisory_lock($1)', [LOCK]);
    const runs = [once(), once()];
    await waiting(db, 'advisory', 2);
    await db.query('SELECT pg_advisory_unlock($1)', [LOCK]);
    for (const run of runs) assert.equal(await run.exited, 0, run.text());
    assert.deepEqual(runs.map(run => JSON.parse(run.text()).length).sort((a, b) => a - b), [0, all.length]);
    assert.deepEqual(await ledger(db), all);
  });

  await t.test('line endings do not matter, a changed or failing file does', async () => {
    const db = await fresh();
    const copy = join(scratch, 'sql');
    await mkdir(copy);
    for (const file of all) await cp(join(B3, file), join(copy, file));
    await migrate(db, copy);
    for (const file of all) {
      await writeFile(join(copy, file), (await readFile(join(copy, file), 'utf8')).replace(/\r?\n/g, '\r\n'));
    }
    assert.deepEqual(await migrate(db, copy), []);

    const extra = [...FILES, ['them.sql', true]];
    await writeFile(join(copy, 'them.sql'), 'BEGIN;\nCREATE TABLE them_mot (x int);\nSELECT khong_co();\nCOMMIT;\n');
    await assert.rejects(() => migrate(db, copy, extra), /them\.sql/);
    assert.equal(await exists(db, 'them_mot'), false);
    assert.deepEqual(await ledger(db), all);

    await writeFile(join(copy, 'them.sql'), 'BEGIN;\nCREATE TABLE them_mot (x int);\nCOMMIT;\n');
    const original = await readFile(join(copy, 'plan.sql'), 'utf8');
    await writeFile(join(copy, 'plan.sql'), original + '-- sửa sau khi đã áp dụng\n');
    await assert.rejects(() => migrate(db, copy, extra), /plan\.sql đã áp dụng nhưng nội dung đã bị sửa/);
    assert.equal(await exists(db, 'them_mot'), false);
    await writeFile(join(copy, 'plan.sql'), original);
    assert.deepEqual(await migrate(db, copy, extra), ['them.sql']);
    // A list that has lost a file already applied is not accepted either.
    await assert.rejects(() => migrate(db, copy, FILES), /không khớp danh sách/);
    await rm(join(copy, 'life.sql'));
    await assert.rejects(() => migrate(db, copy, extra), /Không đọc được tệp cơ sở dữ liệu life\.sql/);
    // A database with data and no ledger is left exactly as it is.
    await db.query('DROP TABLE app_schema');
    await assert.rejects(() => migrate(db, B3), /không có sổ phiên bản/);
    assert.equal(await exists(db, 'app_schema'), false);
  });

  for (const client of open) await client.end();
  await destroy(names);
});

step('the start command says in plain words what is missing', async () => {
  const names = await trial('msg');
  const fails = async (options, message) => {
    const run = launch(names, options);
    assert.equal(await run.exited, 1, run.text());
    assert.match(run.text(), message);
    assert.doesNotMatch(run.text(), /\n\s+at /, 'no stack trace');
  };
  await fails({env: {DOCKER_HOST: 'tcp://127.0.0.1:1'}}, /Docker chưa chạy/);
  await fails({env: {PATH: scratch, Path: scratch}}, /Máy chưa có Docker/);
  // A copy of the launcher where nothing has been installed.
  const bare = join(scratch, 'bare');
  await mkdir(join(bare, 'platform', 'b3'), {recursive: true});
  await cp(join(ROOT, 'scripts', 'app'), join(bare, 'scripts', 'app'), {recursive: true});
  await fails({script: join(bare, 'scripts', 'app', 'app.mjs')}, /Thiếu thư viện[\s\S]*npm ci --prefix platform\/b3\/web\/qr/);
  const other = createServer();
  await new Promise(resolve => other.listen(names.port, '127.0.0.1', resolve));
  try { await fails({}, new RegExp(`Cổng ${names.port} đang được dùng`)); }
  finally { await new Promise(resolve => other.close(resolve)); }
  assert.equal(existsSync(names.home), false, 'nothing was created');
});

step('one command starts it, stop keeps the data, and a restart reuses it', async () => {
  const names = await trial('run');
  let app;
  const call = async (path, token, body) => {
    const response = await fetch(names.base + path, {method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: {'Content-Type': 'application/json', ...(token && {Authorization: 'Bearer ' + token})}});
    assert.ok(response.ok, path + ' ' + response.status);
    return response.json();
  };
  const signIn = async (member, password) =>
    (await call('v2/login', '', {site: member[0], username: member, password})).token;
  const connected = () => fetch(names.base + 'health/live').then(() => true, () => false);
  try {
    app = await startApp(names);
    assert.match(app.text(), /Đã cài 15 tệp cơ sở dữ liệu/);
    assert.match(app.text(), new RegExp(names.base));
    // The passwords shown are the ones that work, and they are kept where Git does not look.
    const shown = [...app.text().matchAll(/Tên đăng nhập (\S+)\s+Mật khẩu (\S+)/g)].map(m => [m[1], m[2]]);
    assert.equal(shown.length, 10);
    assert.equal(new Set(shown.map(([, p]) => p)).size, 10);
    for (const [member, password] of shown) await signIn(member, password);
    const note = join(names.home, 'tai-khoan-mau.txt');
    assert.ok((await readFile(note, 'utf8')).includes(shown[0][1]));
    assert.equal(spawnSync('git', ['-C', ROOT, 'check-ignore', '--quiet', note]).status, 0, 'the password note is ignored');
    const saved = await readFile(join(names.home, 'app.json'), 'utf8');
    const manager = await signIn('A-M', accounts(names).passwords['A-M']);
    const workshop = await call('v2/workshop', manager);
    assert.deepEqual(workshop.assets.map(a => a.code), ['XN-11', 'XN-12', 'XN-13']);
    assert.deepEqual(workshop.technicians, ['A-NV13', 'A-NV14']);
    await call('v2/employees/approve', await signIn('A-D', accounts(names).passwords['A-D']), {code: 'GIU-LAI', role: 'TECH'});

    const second = launch(names);
    assert.equal(await second.exited, 1);
    assert.match(second.text(), /đang được dùng/);
    assert.equal(await connected(), true, 'the first one keeps running');

    await stopApp(names, app);
    assert.equal(await connected(), false);
    // Removing the containers but not the volume is more than a computer restart does.
    compose(names, 'down');
    await rename(join(names.home, 'app.json'), join(names.home, 'app.json.cat'));
    const lost = launch(names);
    assert.equal(await lost.exited, 1);
    assert.match(lost.text(), /mất tệp mật khẩu[\s\S]*không tự xóa/);
    await writeFile(join(names.home, 'app.json'), saved.slice(0, 20));
    const broken = launch(names);
    assert.equal(await broken.exited, 1);
    assert.match(broken.text(), /bị hỏng/);
    assert.doesNotMatch(broken.text(), /\n\s+at /);
    await rename(join(names.home, 'app.json.cat'), join(names.home, 'app.json'));

    app = await startApp(names);
    assert.doesNotMatch(app.text(), /Đã cài|Đã thêm người/);
    assert.equal(await readFile(join(names.home, 'app.json'), 'utf8'), saved);
    const db = await database(names);
    assert.equal((await db.query("SELECT 1 FROM employee_approval WHERE code = 'GIU-LAI'")).rowCount, 1);
    // The 14 trial members of the database files and the 6 sample people, none added twice.
    assert.equal((await db.query('SELECT count(*)::int AS n FROM account')).rows[0].n, 20);
    await db.end();
    await signIn('A-NV11', accounts(names).passwords['A-NV11']);

    if (process.platform !== 'win32') {
      app.child.kill('SIGINT');
      assert.equal(await app.exited, 0, app.text());
      app = await startApp(names);
    }
    // Even ending the launcher by force does not leave the servers holding the port.
    app.child.kill('SIGKILL');
    await app.exited;
    await until(async () => !await connected(), 'the servers to stop with their launcher');
    app = await startApp(names);
  } finally {
    await destroy(names, app);
  }
});
