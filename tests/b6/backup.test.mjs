// U01: the backup command, with the application running and stopped, interrupted and refused.
// node --test tests/b6/backup.test.mjs
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readdir, readFile, rm, symlink, truncate, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {after, before, test} from 'node:test';
import {accounts, checkCopy, cli, fails, folderFiles, folderOf, gitIgnores, hasVolume,
  held, listing, offline, ok, otherMachine, photoDigests,
  plant, running, tables} from './data.mjs';
import {call, json, report, sample, signIn, upload} from './trial_app.mjs';
import {until} from './browser.mjs';
import {compose, database, destroy, launch, ROOT, startApp, stopApp, trial} from './lib.mjs';

let names, app, scratch, copies, seeded, moment, momentCopy;

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'v2b6-luu-'));
  copies = join(scratch, 'Bản sao của tôi');
  names = await trial('bak');
  app = await startApp(names);
  seeded = await sample(names);
}, {timeout: 400_000});

after(async () => {
  if (names) await destroy(names, app);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 400_000}, run);
const finished = async folder => (await listing(folder)).filter(name => !name.endsWith('.dang-do'));
const partial = async folder => (await listing(folder)).filter(name => name.endsWith('.dang-do'));
const referenced = async db => (await db.query('SELECT id, digest FROM photo ORDER BY id')).rows;
const noPasswords = text => {
  const {dbPassword, passwords} = accounts(names);
  for (const secret of [dbPassword, ...Object.values(passwords)]) assert.ok(!text.includes(secret), 'a password was printed');
};
const portFree = () => new Promise(resolve => {
  const server = createServer().once('error', () => resolve(false))
    .listen(names.port, '127.0.0.1', () => server.close(() => resolve(true)));
});

step('running: the copy is the moment of the database, while pictures arrive and a ticket is closed', async () => {
  const db = await database(names);
  await until(async () => (await db.query('SELECT 1 FROM jobs WHERE result IS NULL')).rowCount === 0, 'the pictures to be checked');
  moment = await tables(db);
  const before = await referenced(db);
  assert.equal(before.length, 3);

  const backup = await held(names, ['backup', copies], 'backup:snapshot', scratch);
  // Everything below happens after the moment the copy is taken from.
  const later = await upload(names, seeded.operator, 'png', 9);
  await report(names, seeded.operator, [later]);
  await json(names, `v1/repairs/${seeded.assigned}/close`, {token: seeded.tech, body: {version: 2, work: 'Đã thay đèn'}});
  const folder = await folderFiles(names);
  await writeFile(join(folder, randomBytes(16).toString('hex') + '.jpg'), 'một tệp đang gửi dở');
  await writeFile(join(folder, 'rac.tam'), 'x');
  const done = await backup.release();
  assert.equal(done.code, 0, done.text);
  noPasswords(done.text);
  assert.match(done.text, /chứa mật khẩu và ảnh[\s\S]*giữ kín/);

  momentCopy = folderOf(done.text);
  const manifest = await checkCopy(momentCopy);
  const photos = manifest.files.filter(item => item.path.startsWith('files/'));
  assert.deepEqual(photos.map(item => [item.path.slice(6, 38), item.sha256]).sort(), before.map(row => [row.id, row.digest]));
  assert.equal(manifest.schema.length, 15);
  assert.equal(await readFile(join(momentCopy, 'app.json'), 'utf8'), await readFile(join(names.home, 'app.json'), 'utf8'));
  // The application kept serving, and still does.
  assert.equal((await call(names, 'health/ready')).status, 200);
  assert.equal((await call(names, 'v2/session', {token: seeded.operator})).status, 200);
  assert.equal(app.child.exitCode, null);
  await db.end();
});

step('running: two copies made at the same moment go to two folders', async () => {
  const before = await finished(copies);
  const [first, second] = await Promise.all([ok(names, ['backup', copies]), ok(names, ['backup', copies])]);
  assert.notEqual(folderOf(first), folderOf(second));
  assert.equal((await finished(copies)).length, before.length + 2);
  for (const text of [first, second]) await checkCopy(folderOf(text));
});

step('running: a stop asked for during a copy waits until the copy has the database', async () => {
  const backup = await held(names, ['backup', copies], 'backup:snapshot', scratch);
  const stop = launch(names, {args: ['stop']});
  await until(() => app.text().includes('Đang đợi lệnh sao lưu'), 'the application to wait', 60_000);
  assert.equal(running(names), true);
  const done = await backup.release();
  assert.equal(done.code, 0, done.text);
  await checkCopy(folderOf(done.text));
  assert.equal(await stop.exited, 0, stop.text());
  assert.equal(await app.exited, 0, app.text());
  assert.equal(running(names), false);
});

step('stopped: only the database is opened, the port is held, and it is stopped again', async () => {
  const backup = await held(names, ['backup', copies], 'backup:dumped', scratch);
  assert.equal(running(names), true);
  assert.equal(await portFree(), false, 'the port is held');
  await assert.rejects(fetch(names.base + 'health/live'), 'no application was started');
  await fails(names, [], /Đang sao lưu dữ liệu/);
  await fails(names, ['stop'], /Đang sao lưu dữ liệu/);
  await fails(names, ['restore', momentCopy], /Đang sao lưu dữ liệu/);
  await fails(names, ['backup', copies], /Đang sao lưu dữ liệu/);
  assert.equal(running(names), true, 'the refused commands left the database open for the copy');
  const done = await backup.release();
  assert.equal(done.code, 0, done.text);
  await checkCopy(folderOf(done.text));
  assert.equal(running(names), false);
  assert.equal(await portFree(), true);
});

step('the copy made while the application was in use restores to exactly that moment', async () => {
  await ok(names, ['restore', momentCopy]);
  await offline(names, async db => {
    assert.deepEqual(await tables(db), moment);
    assert.equal((await db.query('SELECT 1 FROM identity_session WHERE revoked_ms IS NULL')).rowCount, 0);
    const found = await photoDigests(await folderFiles(names));
    for (const row of await referenced(db)) assert.equal(found[row.id + '.png'] ?? found[row.id + '.jpg'], row.digest);
  });
});

step('a copy interrupted at any step is not taken for a copy, and the next one works', async t => {
  const target = join(scratch, 'ngat');
  const next = async () => {
    const before = (await finished(target)).length;
    const text = await ok(names, ['backup', target]);
    await checkCopy(folderOf(text));
    assert.equal((await finished(target)).length, before + 1);
    assert.equal(running(names), false);
  };
  await t.test('killed', async () => {
    for (const point of ['backup:snapshot', 'backup:dumped', 'backup:copied', 'backup:written', 'backup:verified']) {
      const before = await listing(target);
      const backup = await held(names, ['backup', target], point, scratch);
      await backup.kill();
      const added = (await listing(target)).filter(name => !before.includes(name));
      assert.equal(added.length, 1, point);
      assert.match(added[0], /\.dang-do$/, point);
      await fails(names, ['restore', join(target, added[0])], /dở dang/);
    }
    await next();
  });
  await t.test('asked to stop, or failing', async () => {
    const left = await listing(target);
    for (const [at, message] of [['backup:snapshot=interrupt', /Đã dừng theo yêu cầu/], ['backup:dumped=interrupt', /Đã dừng theo yêu cầu/],
      ['backup:copied=fail', /Không sao lưu được/], ['backup:dumped=full', /hết chỗ/], ['backup:verified=full', /hết chỗ/]]) {
      await fails(names, ['backup', target], message, {env: {APP_TEST_POINT: at}});
      assert.deepEqual(await listing(target), left, at);
      assert.equal(running(names), false, at);
    }
    // Windows cannot send Ctrl+C to another process; there the step above stands in for it.
    if (process.platform !== 'win32') {
      for (const point of ['backup:snapshot', 'backup:verified']) {
        const backup = await held(names, ['backup', target], point, scratch);
        backup.child.kill('SIGINT');
        await delay(200);
        const done = await backup.release();
        assert.equal(done.code, 1, done.text);
        assert.match(done.text, /Đã dừng theo yêu cầu/);
        assert.deepEqual(await listing(target), left, point);
        assert.equal(running(names), false, point);
      }
    }
  });
  await t.test('killed at random moments', async () => {
    const started = Date.now();
    await next();
    const length = Date.now() - started;
    for (let i = 0; i < 5; i++) {
      const backup = launch(names, {args: ['backup', target]});
      const timer = setTimeout(() => backup.child.kill('SIGKILL'), Math.random() * length);
      await backup.exited;
      clearTimeout(timer);
      // Whatever carries a finished name is complete.
      for (const name of await finished(target)) await checkCopy(join(target, name));
    }
    await next();
  });
});

step('a missing or wrong picture stops the copy and says which; unmentioned files do not matter', async () => {
  const target = join(scratch, 'anh');
  const folder = await folderFiles(names);
  const name = seeded.camera + '.jpg';
  const path = join(folder, name);
  const bytes = await readFile(path);
  await rm(path);
  await fails(names, ['backup', target], new RegExp(`thiếu ảnh ${seeded.camera}`));
  await writeFile(path, Buffer.concat([bytes, Buffer.from('x')]));
  await fails(names, ['backup', target], new RegExp(`ảnh ${name} sai nội dung`));
  assert.deepEqual(await listing(target), []);
  assert.equal(running(names), false);
  await writeFile(path, bytes);
  await checkCopy(folderOf(await ok(names, ['backup', target])));
});

step('a copy that is damaged on the way is not called done', async () => {
  const target = join(scratch, 'hong');
  for (const [point, file, message] of [['backup:written', join('files', seeded.camera + '.jpg'), /Đọc lại files\/.* không khớp/],
    // Cut before its digest is taken: only PostgreSQL can tell.
    ['backup:dumped', 'database.dump', /pg_restore/]]) {
    const backup = await held(names, ['backup', target], point, scratch);
    const [folder] = await partial(target);
    await truncate(join(target, folder, file), file === 'database.dump' ? 20_000 : 10);
    const done = await backup.release();
    assert.equal(done.code, 1, done.text);
    assert.match(done.text, message);
    assert.deepEqual(await listing(target), []);
  }
});

step('the folder for copies: not inside the project, not unwritable', async () => {
  const link = join(scratch, 'loi-tat');
  await symlink(join(ROOT, 'docs'), link, 'junction');
  const inside = [ROOT, join(ROOT, 'scripts'), join(ROOT, 'sao-luu', 'con'), join(ROOT, 'ban-sao'), link, join(link, 'moi')];
  for (const folder of inside) await fails(names, ['backup', folder], /nằm trong thư mục dự án/);
  await rm(link);
  assert.equal(existsSync(join(ROOT, 'ban-sao')), false);
  const file = join(scratch, 'mot-tep');
  await writeFile(file, 'x');
  await fails(names, ['backup', join(file, 'duoi-tep')], /Không sao lưu được/);
  await fails(names, ['backup', file], /Không sao lưu được/);
  await fails(names, ['backup', 'a', 'b'], /Dùng: node scripts\/app\/app\.mjs/);
  if (process.platform === 'win32') {
    const letter = [...'QRSTUVWXYZ'].find(name => !existsSync(name + ':\\'));
    await fails(names, ['backup', letter + ':\\ban sao'], /Không có ổ đĩa/);
  }
  assert.equal(running(names), false);
});

step('without a folder the copy goes to sao-luu in the project, which Git ignores', async () => {
  assert.equal(gitIgnores(join(ROOT, 'sao-luu', 'x', 'app.json')), true);
  // Tried on a second copy of the launcher, so the owner's own sao-luu is never touched.
  const other = await otherMachine(scratch, await trial('def'));
  try {
    await plant(other.names);
    const folder = folderOf(await ok(other.names, ['backup'], {script: other.script}));
    assert.equal(join(folder, '..'), join(other.root, 'sao-luu'));
    await checkCopy(folder);
    // Naming that same folder is allowed too.
    await ok(other.names, ['backup', join(other.root, 'sao-luu')], {script: other.script});
  } finally {
    await destroy(other.names);
    await other.remove();
  }
});

step('a machine without data is told so, and nothing is made', async () => {
  const empty = await trial('non');
  const target = join(scratch, 'trong');
  try {
    await fails(empty, ['backup', target], /chưa có dữ liệu/);
    assert.equal(existsSync(empty.home), false);
    assert.equal(hasVolume(empty), false, 'no database was made');
    // Settings written, but the database never created.
    await mkdir(empty.home, {recursive: true});
    await writeFile(join(empty.home, 'app.json'), JSON.stringify({dbPassword: 'x'.repeat(48), passwords: {}}));
    await fails(empty, ['backup', target], /chưa có dữ liệu/);
    // A database with nothing in it.
    compose(empty, 'up', '--detach', '--wait');
    compose(empty, 'stop');
    await fails(empty, ['backup', target], /chưa có dữ liệu/);
    assert.equal(existsSync(target), false);
    assert.equal(running(empty), false);
    await rm(join(empty.home, 'app.json'));
    await fails(empty, ['backup', target], /mất tệp mật khẩu/);
    assert.equal(existsSync(target), false);
  } finally {
    await destroy(empty);
  }
});
