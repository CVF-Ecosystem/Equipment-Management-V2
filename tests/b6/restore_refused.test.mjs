// U02: a restore on another machine, of an older copy, and what is refused without touching anything.
// node --test tests/b6/restore_refused.test.mjs
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {appendFile, cp, readFile, rename, rm, symlink, truncate, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {FILES} from '../../scripts/app/schema.mjs';
import {accounts, checkCopy, fails, folderOf, held, offline, ok, otherMachine, keptFolders, plant, resign,
  running} from './data.mjs';
import {compose, destroy, trial} from './lib.mjs';
import {names, scratch, seeded, copyA, settingsA, everything, photosMatch, isStateA, opensWithCopy,
  step} from './restore_lib.mjs';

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
    // The byte in the middle of the manifest may fall in a size, in the form itself or in the list of database files.
    await bad(/sai cỡ hoặc sai mã băm|hỏng hoặc sai dạng|lược đồ trong bản sao không khớp/, flip('manifest.json'));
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
    await fails(other.names, ['restore', copy], /checklist\.sql[\s\S]*Dữ liệu đang có không thay đổi/, {script: other.script});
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
