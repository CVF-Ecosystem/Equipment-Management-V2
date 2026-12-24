// U02: a restore ended at exact steps leaves the old data or the new one, never a mixture, and the next use settles it.
// node --test tests/b6/interrupt_switch.test.mjs
import assert from 'node:assert/strict';
import {until} from './browser.mjs';
import {accounts, held, look, ok} from './data.mjs';
import {copy, expectAfter, fromOld, names, opened, scratch, states, step} from './interrupt_lib.mjs';
import {Client, compose, launch, startApp, stopApp} from './lib.mjs';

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
  const app = await startApp(names);
  opened(app);
  assert.match(app.text(), /bị ngắt sau khi đã chuyển: đã làm nốt/);
  await stopApp(names, app);
  const {state} = await look(names, states, scratch);
  assert.equal(state, 'new');
});
