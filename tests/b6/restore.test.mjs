// U02: what a restore brings back and what it keeps.
// node --test tests/b6/restore.test.mjs
import assert from 'node:assert/strict';
import {readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {accounts, addPhoto, fails, folderFiles, held, keptOf, offline, ok, keptFolders, running,
  tables} from './data.mjs';
import {startApp, stopApp} from './lib.mjs';
import {names, scratch, seeded, copyA, settingsA, stateB, opened, settingsText, photosMatch, isStateA, opensWithCopy,
  step} from './restore_lib.mjs';
import {call, signIn} from './trial_app.mjs';

let keptB;

step('the copy comes back: rows, pictures and passwords; old sessions are refused; an open application is left alone', async () => {
  const later = accounts(names).passwords['A-M'];
  const text = await ok(names, ['restore', copyA]);
  keptB = keptOf(text);
  assert.match(text, /Đã khôi phục dữ liệu của \d/);
  assert.match(text, /Việc làm sau .* chỉ còn trong dữ liệu trước khôi phục/);
  assert.match(text, /Chỉ khôi phục bản sao do chính bạn tạo/);
  for (const secret of [settingsA.dbPassword, later, settingsA.passwords['A-M']]) assert.ok(!text.includes(secret));
  assert.equal(running(names), false);
  assert.deepEqual(accounts(names), settingsA);
  await isStateA(names);
  await opensWithCopy(names);
  const app = await startApp(names);
  opened(app);
  await assert.rejects(() => signIn(names, 'A-M', later));
  await fails(names, ['restore', copyA], /Ứng dụng đang mở/);
  assert.equal(app.child.exitCode, null);
  assert.equal((await call(names, 'health/ready')).status, 200);
  await stopApp(names, app);
});

step('the data from before the restore is kept whole and can be taken back', async () => {
  const text = await ok(names, ['restore', keptB]);
  assert.notEqual(keptOf(text), keptB);
  await offline(names, async db => {
    assert.deepEqual(await tables(db), stateB);
    await photosMatch(names, db);
  });
  assert.equal(accounts(names).passwords['A-M'], 'mat-khau-sau-sao-luu');
  // The kept folder stays usable.
  await ok(names, ['restore', keptB]);
  await offline(names, async db => assert.deepEqual(await tables(db), stateB));
});

step('two restores in a row keep both earlier states', async () => {
  const before = await keptFolders(names);
  const first = keptOf(await ok(names, ['restore', copyA]));
  const second = keptOf(await ok(names, ['restore', copyA]));
  assert.equal((await keptFolders(names)).length, before.length + 2);
  await isStateA(names);
  await ok(names, ['restore', first]);
  await offline(names, async db => assert.deepEqual(await tables(db), stateB));
  await ok(names, ['restore', second]);
  await isStateA(names);
});

step('lost settings: a restore given up leaves the database password alone, so the right file still opens the data', async () => {
  const had = await offline(names, tables), settings = await settingsText(names);
  for (const end of ['kill', 'release']) {
    await rm(join(names.home, 'app.json'));
    const restore = await held(names, ['restore', copyA], end === 'kill' ? 'restore:loaded' : 'restore:copied', scratch);
    if (end === 'kill') await restore.kill();
    else {
      // Another program takes the loaded copy away, so the command itself gives up.
      await rm(join(names.home, 'khoi-phuc-dang-do', 'database.dump'));
      assert.equal((await restore.release()).code, 1);
    }
    await writeFile(join(names.home, 'app.json'), settings);
    await ok(names, ['backup', join(scratch, 'dua-lai')]);
    assert.deepEqual(await offline(names, tables), had, end);
  }
});

step('lost settings, a damaged picture and a missing one do not prevent a restore; the damaged one is set aside', async () => {
  const folder = await folderFiles(names);
  const damaged = join(folder, seeded.pictured + '.png');
  await writeFile(damaged, 'hỏng');
  await rm(join(folder, seeded.camera + '.jpg'));
  await rm(join(names.home, 'app.json'));
  const kept = keptOf(await ok(names, ['restore', copyA]));
  assert.notEqual(accounts(names).dbPassword, settingsA.dbPassword, 'a new password was set');
  assert.deepEqual(accounts(names).passwords, settingsA.passwords);
  await isStateA(names);
  assert.deepEqual((await readdir(kept)).sort(), ['anh-hong', 'kept.json']);
  const [aside] = await readdir(join(kept, 'anh-hong'));
  assert.ok(aside.startsWith(seeded.pictured + '.png'));
  assert.equal(await readFile(join(kept, 'anh-hong', aside), 'utf8'), 'hỏng');
});

step('data kept with a picture already lost can still be taken back, and the owner is told', async () => {
  const lost = await offline(names, db => addPhoto(db, names, 9));
  await rm(join(await folderFiles(names), lost));
  const had = await offline(names, tables);
  const kept = keptOf(await ok(names, ['restore', copyA]));
  await isStateA(names);
  const text = await ok(names, ['restore', kept]);
  assert.match(text, new RegExp(`vốn đã có lỗi ảnh: thiếu ảnh ${lost.slice(0, 32)}`));
  await offline(names, async db => assert.deepEqual(await tables(db), had));
  await fails(names, ['backup', join(scratch, 'thieu')], new RegExp(`thiếu ảnh ${lost.slice(0, 32)}`));
  await ok(names, ['restore', copyA]);
  await isStateA(names);
});
