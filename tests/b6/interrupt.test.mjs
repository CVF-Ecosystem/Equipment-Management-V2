// U02: a restore ended at exact steps leaves the old data or the new one, never a mixture, and the next use settles it.
// node --test tests/b6/interrupt.test.mjs
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {until} from './browser.mjs';
import {accounts, cli, folderFiles, held, keptFolders, look, ok, running, twoStates} from './data.mjs';
import {Client, compose, destroy, launch, startApp, stopApp} from './lib.mjs';

let names, copy, third, states, scratch, app;

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'v2b6-ngat-'));
  ({names, copy, third, states} = await twoStates(scratch, 'cut'));
}, {timeout: 300_000});

after(async () => {
  if (names) await destroy(names, app);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 600_000}, run);

// The new data must bring the picture the old data does not have.
const fromOld = async () => {
  await rm(join(await folderFiles(names), third), {force: true});
  return keptFolders(names);
};

// Takes the machine back to the old data from what the restore kept.
async function goBack(before) {
  const [added, ...more] = (await keptFolders(names)).filter(name => !before.includes(name));
  assert.ok(added && !more.length, 'one kept folder was added');
  await ok(names, ['restore', join(names.home, added)]);
}

async function expectAfter(wanted, before, message) {
  const {state, text} = await look(names, states, scratch);
  assert.equal(state, wanted);
  if (message) assert.match(text, message);
  if (state === 'new') {
    assert.equal(existsSync(join(await folderFiles(names), third)), true);
    await goBack(before);
  } else assert.deepEqual(await keptFolders(names), before, 'nothing was kept for a switch that did not happen');
}

step('killed before the switch: the old data', async () => {
  for (const point of ['restore:copied', 'restore:loaded', 'restore:ready']) {
    const before = await fromOld();
    const restore = await held(names, ['restore', copy], point, scratch);
    await restore.kill();
    await expectAfter('old', before, /bị ngắt trước khi chuyển: đã bỏ phần dở/);
  }
});

step('killed after the switch: the new data, finished by the next use', async () => {
  for (const point of ['restore:switched', 'restore:photos', 'restore:settings']) {
    const before = await fromOld();
    const restore = await held(names, ['restore', copy], point, scratch);
    await restore.kill();
    await expectAfter('new', before, /bị ngắt sau khi đã chuyển: đã làm nốt/);
  }
});

step('stopped or failing inside the command: the same rule', async () => {
  for (const [at, wanted, code, message] of [
    ['restore:copied=full', 'old', 1, /hết chỗ[\s\S]*không thay đổi/],
    ['restore:loaded=interrupt', 'old', 1, /Đã dừng theo yêu cầu/],
    ['restore:ready=fail', 'old', 1, /không thay đổi/],
    ['restore:ready=interrupt', 'old', 1, /Đã dừng theo yêu cầu/],
    ['restore:switched=interrupt', 'new', 0, /Đã khôi phục dữ liệu/],
    ['restore:switched=fail', 'new', 0, /Đã khôi phục dữ liệu/],
    ['restore:photos=fail', 'new', 1, /Đã chuyển sang dữ liệu mới nhưng chưa làm xong/],
    ['restore:settings=full', 'new', 1, /Đã chuyển sang dữ liệu mới nhưng chưa làm xong/],
  ]) {
    const before = await fromOld();
    const result = await cli(names, ['restore', copy], {env: {APP_TEST_POINT: at}});
    assert.equal(result.code, code, at + '\n' + result.text);
    assert.match(result.text, message, at);
    assert.equal(running(names), false, at);
    await expectAfter(wanted, before);
  }
});

// The restore is killed while the database is in the middle of the switch: PostgreSQL itself then decides,
// and the next use follows it. An open transaction holding the data in use makes the switch wait.
async function duringSwitch(afterKill) {
  const restore = await held(names, ['restore', copy], 'restore:ready', scratch);
  const connect = async () => {
    const client = new Client({host: '127.0.0.1', port: Number(compose(names, 'port', 'db', '5432').split(':').at(-1)),
      user: 'b3', database: 'postgres', password: accounts(names).dbPassword});
    client.on('error', () => {});
    await client.connect();
    return client;
  };
  const blocker = await connect(), watcher = await connect();
  await blocker.query("BEGIN; COMMENT ON DATABASE b3_test IS 'held by a test'");
  const switching = () => watcher.query(`SELECT 1 FROM pg_stat_activity WHERE state = 'active' AND wait_event_type = 'Lock'
    AND query LIKE 'ALTER DATABASE b3_test %'`).then(result => result.rowCount);
  const ended = restore.release();
  await until(switching, 'the switch to wait', 60_000);
  restore.child.kill('SIGKILL');
  await ended;
  assert.equal(await switching(), 1, 'the database still has the switch to decide');
  try { await afterKill({release: () => blocker.query('ROLLBACK'), watcher, switching}); }
  finally {
    await blocker.end().catch(() => {});
    await watcher.end().catch(() => {});
  }
}

step('killed during the switch, and the database then commits it: the new data', async () => {
  const before = await fromOld();
  await duringSwitch(async ({release, watcher}) => {
    await release();
    // Two renames make up the switch: only the loaded database losing its name shows that it was committed.
    await until(async () => (await watcher.query("SELECT 1 FROM pg_database WHERE datname = 'b3_moi'")).rowCount === 0,
      'the database to commit the switch', 60_000);
  });
  await expectAfter('new', before, /đã làm nốt/);
});

step('killed during the switch, and the next use comes while it is still pending: the old data', async () => {
  const before = await fromOld();
  await duringSwitch(async ({release}) => {
    // The next use is another restore that fails after loading. Once it has settled the first one, the
    // pending switch is let go: it must no longer be able to happen.
    const next = launch(names, {args: ['restore', copy], env: {APP_TEST_POINT: 'restore:loaded=fail'}});
    await until(() => next.text().includes('đã bỏ phần dở'), 'the next use to settle it', 120_000);
    await release();
    assert.equal(await next.exited, 1, next.text());
  });
  await expectAfter('old', before);
});

step('the next use may be another restore', async () => {
  const before = await fromOld();
  const restore = await held(names, ['restore', copy], 'restore:ready', scratch);
  await restore.kill();
  const text = await ok(names, ['restore', copy]);
  assert.match(text, /đã bỏ phần dở[\s\S]*Đã khôi phục dữ liệu/);
  await expectAfter('new', before);
});

step('the next use may be opening the application', async () => {
  await fromOld();
  const restore = await held(names, ['restore', copy], 'restore:switched', scratch);
  await restore.kill();
  app = await startApp(names);
  assert.match(app.text(), /bị ngắt sau khi đã chuyển: đã làm nốt/);
  await stopApp(names, app);
  const {state} = await look(names, states, scratch);
  assert.equal(state, 'new');
});
