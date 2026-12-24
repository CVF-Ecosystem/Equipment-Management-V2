// U02: what a restore brings back, what it keeps, and what it refuses without touching anything.
// node --test tests/b6/restore.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes, scryptSync} from 'node:crypto';
import {existsSync} from 'node:fs';
import {appendFile, cp, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, truncate, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {FILES} from '../../scripts/app/schema.mjs';
import {accounts, addPhoto, checkCopy, fails, folderFiles, folderOf, held, keptOf, listing, offline, ok, otherMachine, photoDigests,
  keptFolders, plant, resign, running, sha, tables} from './data.mjs';
import {call, sample, signIn} from './trial_app.mjs';
import {compose, database, destroy, startApp, stopApp, trial} from './lib.mjs';

let names, app, scratch, seeded, copyA, stateA, settingsA, oldSession, keptB, stateB;

const settingsText = machine => readFile(join(machine.home, 'app.json'), 'utf8');

// Everything a restore that is refused must leave as it was.
async function everything(machine) {
  const inside = await offline(machine, async db => ({tables: await tables(db),
    databases: (await db.query('SELECT datname FROM pg_database ORDER BY 1')).rows.map(row => row.datname)}));
  return {...inside, photos: await photoDigests(await folderFiles(machine)), settings: await settingsText(machine),
    kept: await keptFolders(machine), unfinished: (await listing(machine.home)).filter(name => name.startsWith('khoi-phuc'))};
}

// The photos the database mentions are in place with their digests.
async function photosMatch(machine, db) {
  const found = await photoDigests(await folderFiles(machine));
  for (const {id, digest} of (await db.query('SELECT id, digest FROM photo')).rows) {
    assert.equal(found[id + '.png'] ?? found[id + '.jpg'], digest, id);
  }
}

async function isStateA(machine) {
  await offline(machine, async db => {
    assert.deepEqual(await tables(db), stateA);
    assert.equal((await db.query('SELECT 1 FROM identity_session WHERE revoked_ms IS NULL')).rowCount, 0);
    await photosMatch(machine, db);
  });
}

async function opensWithCopy(machine) {
  const opened = await startApp(machine);
  try {
    assert.equal((await call(machine, 'v2/session', {token: oldSession})).status, 401);
    await signIn(machine, 'A-M', settingsA.passwords['A-M']);
    const operator = await signIn(machine, 'A-NV11', settingsA.passwords['A-NV11']);
    const picture = await call(machine, 'v2/photos/' + seeded.camera, {token: operator});
    assert.equal(picture.status, 200);
    assert.equal(sha(Buffer.from(await picture.arrayBuffer())), (await photoDigests(await folderFiles(machine)))[seeded.camera + '.jpg']);
  } finally {
    await stopApp(machine, opened);
  }
}

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'v2b6-khoi-phuc-'));
  names = await trial('res');
  app = await startApp(names);
  seeded = await sample(names);
  oldSession = await signIn(names, 'A-M');
  await stopApp(names, app);
  settingsA = accounts(names);
  stateA = await offline(names, tables);
  copyA = folderOf(await ok(names, ['backup', join(scratch, 'ban-sao')]));

  // Work done after the copy: another picture, another password for A-M, and another settings file.
  const later = 'mat-khau-sau-sao-luu', salt = randomBytes(16);
  stateB = await offline(names, async db => {
    await addPhoto(db, names, 7);
    await db.query("UPDATE account SET password_salt = $1, password_hash = $2 WHERE site = 'A' AND member = 'A-M'",
      [salt, scryptSync(later, salt, 64)]);
    return tables(db);
  });
  await writeFile(join(names.home, 'app.json'),
    JSON.stringify({dbPassword: settingsA.dbPassword, passwords: {...settingsA.passwords, 'A-M': later}}));
}, {timeout: 600_000});

after(async () => {
  if (names) await destroy(names, app);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 400_000}, run);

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
  app = await startApp(names);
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

step('a machine without data, with another database password, gets the copy and opens with it', async () => {
  const empty = await trial('moi');
  try {
    const text = await ok(empty, ['restore', copyA]);
    assert.doesNotMatch(text, /Muốn quay lại/);
    assert.deepEqual(accounts(empty).passwords, settingsA.passwords);
    assert.notEqual(accounts(empty).dbPassword, settingsA.dbPassword);
    assert.deepEqual(await keptFolders(empty), []);
    await isStateA(empty);
    await opensWithCopy(empty);
  } finally {
    await destroy(empty);
  }
});

step('a copy with anything wrong is refused, and the data in use does not change', async t => {
  const before = await everything(names);
  let number = 0;
  const bad = async (message, change, suffix = '') => {
    const folder = join(scratch, `hong-${++number}${suffix}`);
    await cp(copyA, folder, {recursive: true});
    await change(folder);
    const text = await fails(names, ['restore', folder], message);
    assert.match(text, /Dữ liệu đang có không thay đổi/);
    return folder;
  };
  const flip = path => async folder => {
    const bytes = await readFile(join(folder, path));
    bytes[bytes.length >> 1] ^= 1;
    await writeFile(join(folder, path), bytes);
  };
  const list = change => folder => readFile(join(folder, 'manifest.json'), 'utf8').then(text => {
    const manifest = JSON.parse(text);
    change(manifest);
    return writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest));
  });
  const png = 'files/' + seeded.pictured + '.png', jpg = 'files/' + seeded.camera + '.jpg';

  await t.test('found before anything is opened', async () => {
    for (const path of ['database.dump', 'app.json', png, jpg]) await bad(/sai cỡ hoặc sai mã băm/, flip(path));
    await bad(/sai cỡ hoặc sai mã băm|hỏng hoặc sai dạng/, flip('manifest.json'));
    await bad(/sai cỡ hoặc sai mã băm/, list(m => { m.files[0].size++; }));
    await bad(/thiếu/, folder => rm(join(folder, png)));
    await bad(/thiếu database\.dump/, folder => rm(join(folder, 'database.dump')));
    await bad(/thiếu manifest\.json/, folder => rm(join(folder, 'manifest.json')));
    await bad(/tệp lạ: ghi-chu\.txt/, folder => writeFile(join(folder, 'ghi-chu.txt'), 'x'));
    for (const name of ['Thumbs.db', join('files', 'Thumbs.db')]) {
      const folder = await bad(/Thumbs\.db do hệ điều hành tự thêm/, folder => writeFile(join(folder, name), 'x'));
      if (process.platform === 'win32') {
        // The command that is printed works, also on a hidden system file.
        const path = join(folder, name);
        assert.equal(spawnSync('attrib', ['+h', '+s', path]).status, 0);
        const text = await fails(names, ['restore', folder], /Remove-Item/);
        assert.equal(spawnSync(/powershell -Command .+/.exec(text)[0], {shell: true, windowsHide: true}).status, 0);
        assert.equal(existsSync(path), false);
      }
    }
    await bad(/tệp lạ: files\/them\.png/, folder => writeFile(join(folder, 'files', 'them.png'), 'x'));
    for (const path of ['..\\x.png', '../x', 'files/../../x.png', 'files\\..\\..\\x.png', '/etc/passwd', 'C:\\x.png',
      'files/con/x.png']) {
      await bad(/tên tệp lạ/, list(m => m.files.push({path, size: 1, sha256: 'a'.repeat(64)})));
    }
    await bad(/ghi hai lần/, list(m => m.files.push(m.files.at(-1))));
    await bad(/dở dang/, () => {}, '.dang-do');
    await bad(/liên kết/, async folder => {
      await rename(join(folder, 'files'), folder + '-anh');
      await symlink(folder + '-anh', join(folder, 'files'), 'junction');
    });
    if (process.platform !== 'win32') {
      await bad(/liên kết/, async folder => {
        await rename(join(folder, png), folder + '-mot-anh');
        await symlink(folder + '-mot-anh', join(folder, png));
      });
    }
    await bad(/app\.json sai dạng/, async folder => {
      await writeFile(join(folder, 'app.json'), '{"dbPassword": 1, "passwords": {}}');
      await resign(folder);
    });
    await bad(/lược đồ trong bản sao không khớp/, list(m => m.schema.push({file: 'la.sql', sha256: 'a'.repeat(64)})));
    assert.equal(running(names), false);
  });
  await t.test('found while loading', async () => {
    await bad(/pg_restore/, async folder => {
      await truncate(join(folder, 'database.dump'), 4000);
      await resign(folder);
    });
    await bad(new RegExp(`thiếu ảnh ${seeded.camera}`), async folder => {
      await rm(join(folder, jpg));
      await resign(folder, m => { m.files = m.files.filter(item => item.path !== jpg); });
    });
    await bad(/không nhắc tới/, async folder => {
      const extra = 'files/' + 'ab'.repeat(16) + '.png';
      await writeFile(join(folder, extra), 'x');
      await resign(folder, m => m.files.push({path: extra, size: 0, sha256: 'a'.repeat(64)}));
    });
    await bad(/sai nội dung/, async folder => {
      await appendFile(join(folder, png), 'x');
      await resign(folder);
    });
  });
  await t.test('a database whose own ledger is unknown', async () => {
    const strange = await trial('la');
    try {
      await plant(strange, 1);
      await offline(strange, db => db.query("INSERT INTO app_schema(position, file, sha256) VALUES (99, 'la.sql', 'x')"));
      const copy = folderOf(await ok(strange, ['backup', join(scratch, 'la')]));
      await fails(names, ['restore', copy], /lược đồ trong bản sao không khớp/);
      await resign(copy, m => m.schema.pop());
      await fails(names, ['restore', copy], /không khớp danh sách của bản sao/);
    } finally {
      await destroy(strange);
    }
  });
  assert.deepEqual(await everything(names), before);
});

step('an older copy is brought up to date; when that fails, nothing changes', async () => {
  const old = await trial('cu');
  const other = await otherMachine(scratch, await trial('loi'));
  try {
    const planted = await plant(old, 2, FILES.slice(0, -1));
    const copy = folderOf(await ok(old, ['backup', join(scratch, 'cu')]));
    assert.equal((await checkCopy(copy)).schema.length, FILES.length - 1);

    await plant(other.names, 1);
    const before = await everything(other.names);
    const file = join(other.b3, FILES.at(-1)[0]);
    const sql = await readFile(file, 'utf8');
    await writeFile(file, sql.replace(/COMMIT;(?![\s\S]*COMMIT;)/, 'SELECT khong_co();\nCOMMIT;'));
    await fails(other.names, ['restore', copy], /input\.sql[\s\S]*Dữ liệu đang có không thay đổi/, {script: other.script});
    assert.deepEqual(await everything(other.names), before);

    await writeFile(file, sql);
    const text = await ok(other.names, ['restore', copy], {script: other.script});
    assert.match(text, /nâng thêm 1 tệp/);
    await offline(other.names, async db => {
      assert.equal((await db.query('SELECT 1 FROM app_schema')).rowCount, FILES.length);
      assert.equal((await db.query('SELECT 1 FROM employee_approval')).rowCount, 0);
      await photosMatch(other.names, db);
    });
    assert.deepEqual(accounts(other.names).passwords, planted.settings.passwords);
  } finally {
    await destroy(old);
    await destroy(other.names);
    await other.remove();
  }
});

step('while one restore works, a second one, a backup, a start and a stop are refused', async () => {
  const restore = await held(names, ['restore', copyA], 'restore:loaded', scratch);
  for (const args of [['restore', copyA], ['backup', join(scratch, 'khong')], [], ['stop']]) {
    await fails(names, args, /Đang khôi phục dữ liệu/);
  }
  assert.equal(running(names), true);
  const done = await restore.release();
  assert.equal(done.code, 0, done.text);
  assert.equal(running(names), false);
  await isStateA(names);
});

step('a database that cannot be opened is left as it is', async () => {
  const broken = await trial('hu');
  const version = text => compose(broken, 'run', '--rm', '--no-deps', '--entrypoint', 'sh', 'db', '-c',
    `echo ${text} > /var/lib/postgresql/data/PG_VERSION`);
  try {
    await plant(broken, 1);
    const before = await everything(broken);
    version(99);
    await fails(broken, ['restore', copyA], /cơ sở dữ liệu đang có không mở được, nên không đụng tới/);
    assert.equal(running(broken), false);
    version(16);
    assert.deepEqual(await everything(broken), before);
  } finally {
    await destroy(broken);
  }
});
