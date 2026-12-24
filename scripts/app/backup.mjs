// Copies the data out of the application and puts a copy back. Run through app.mjs.
//   backup   the database first, as one snapshot, then exactly the photos that snapshot mentions.
//   restore  the copy is loaded into a second database and checked there. One transaction then swaps the
//            two databases: before its commit the old data is in use, after it the new data.
//            recover() settles the rest, at once or after any interruption.
import {spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {closeSync, createReadStream, existsSync, fsyncSync, openSync, realpathSync} from 'node:fs';
import {copyFile, lstat, mkdir, readdir, readFile, rename, rm, stat, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {address, B3, checkDocker, checkPackages, claim, compose, composeArgs, composeEnv, createSettings, databasePort,
  docker, files, holder, home, isSettings, newDatabasePassword, port, Problem, project, reserve, ROOT, say, saved, secrets,
  visit, volumeExists, working} from './machine.mjs';
import {load, migrate, SchemaError} from './schema.mjs';

// A restore under way. While this folder exists, the data is not used before recover() has run.
const STAGE = join(home, 'khoi-phuc-dang-do');
const DONE = STAGE + '-xong';
const MARKER = join(STAGE, 'chuyen.json');
const OLD_LOGIN = join(STAGE, 'mat-khau-cu.json');
const KEPT = /^truoc-khoi-phuc-\d{8}-\d{6}-[0-9a-f]{4}$/;
const KEPT_DATABASE = /^b3_truoc_[0-9a-f]{18}$/;
const PARTIAL = '.dang-do';
const PHOTO = /^files\/[A-Za-z0-9_-]{1,80}\.(png|jpg)$/;
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
const NO_DATA = 'Máy chưa có dữ liệu để sao lưu. Không tạo gì.';
const APP_OPEN = 'Ứng dụng đang mở (hoặc chương trình khác đang dùng cổng của nó). Dừng ứng dụng bằng Ctrl+C trong cửa sổ '
  + 'của nó, hoặc chạy: node scripts/app/app.mjs stop. Rồi khôi phục lại.';
const LOST = () => `Đã có dữ liệu nhưng mất tệp mật khẩu ${secrets}, nên không sao lưu được đầy đủ. `
  + 'Đưa tệp đó về chỗ cũ, hoặc khôi phục một bản sao đã có.';

// ---------------------------------------------------------------- shared

let interrupted = new AbortController();

function watchSignals() {
  interrupted = new AbortController();
  const stop = () => interrupted.abort();
  for (const signal of SIGNALS) process.on(signal, stop);
  return () => { for (const signal of SIGNALS) process.off(signal, stop); };
}

function stopIfAsked() {
  if (interrupted.signal.aborted) throw new Problem('Đã dừng theo yêu cầu khi chưa làm xong.');
}

// Used by the tests only, to stop or break a command at an exact step:
// APP_TEST_POINT=<step>=hold|fail|full|interrupt, and APP_TEST_GO=<a file that ends the hold>.
async function point(name) {
  const [at, action] = (process.env.APP_TEST_POINT || '').split('=');
  if (at !== name) return;
  say(`[thử] ${name}`);
  if (action === 'hold') while (!existsSync(process.env.APP_TEST_GO || '')) await delay(50);
  if (action === 'interrupt') process.emit('SIGINT');
  if (action === 'fail') throw new Problem('Lỗi do bài thử tạo ra.');
  if (action === 'full') throw Object.assign(new Error('no space'), {code: 'ENOSPC'});
}

// A step that may still be given up.
async function step(name) {
  await point(name);
  stopIfAsked();
}

function explain(error) {
  if (error instanceof Problem || error instanceof SchemaError) return error.message;
  if (error.code === 'ENOSPC') return 'Ổ đĩa đã hết chỗ.';
  if (['EACCES', 'EPERM', 'EROFS', 'ENOTDIR', 'EEXIST', 'ENOENT', 'EBUSY'].includes(error.code)) {
    return `Không đọc hoặc ghi được ${error.path ?? 'một tệp cần thiết'} (${error.code}).`;
  }
  return error.message;
}

// Runs a PostgreSQL tool in the database container, reading from or writing to a file on this machine.
function tool(env, args, {input, output} = {}) {
  const read = input ? openSync(input, 'r') : 'ignore';
  const write = output ? openSync(output, 'wx', 0o600) : 'ignore';
  return new Promise((done, fail) => {
    const child = spawn('docker', composeArgs('exec', '-T', 'db', ...args),
      {env, stdio: [read, write, 'pipe'], windowsHide: true, signal: interrupted.signal});
    let errors = '';
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-1500); });
    child.on('error', error => { errors += error.message; });
    child.on('close', code => {
      try {
        if (output && code === 0) fsyncSync(write);
        for (const open of [read, write]) if (open !== 'ignore') closeSync(open);
        stopIfAsked();
        if (code !== 0) throw new Problem(`PostgreSQL (${args[0]}) báo lỗi:\n${errors}`);
        done();
      } catch (error) { fail(error); }
    });
  });
}

function sql(env, database, script) {
  const result = docker(composeArgs('exec', '-T', 'db', 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'b3', '-d', database),
    {env, input: script});
  if (result.status !== 0) throw new Problem('Cơ sở dữ liệu không làm được việc này:\n' + (result.stderr || '').slice(-1500));
  return result.stdout.trim();
}

const hasDatabase = (env, name) => sql(env, 'postgres', `SELECT 1 FROM pg_database WHERE datname = '${name}';`) === '1';

async function connectTo(env, password, database) {
  const {Client} = createRequire(join(B3, 'package.json'))('pg');
  const client = new Client({host: '127.0.0.1', port: databasePort(env), user: 'b3', password, database});
  client.on('error', () => {});
  await client.connect();
  return client;
}

function stopDatabase() {
  say('Đang dừng cơ sở dữ liệu…');
  // Stopping needs no password; the file only has to fill the setting in.
  try { compose(composeEnv('unused'), 'stop'); }
  catch (error) { say(error.message); }
}

async function digest(path) {
  const sum = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) { sum.update(chunk); size += chunk.length; }
  return {size, sha256: sum.digest('hex')};
}

// The file holding a photo, only when it still has the digest the database recorded.
async function photoFile(folder, id, wanted) {
  let damaged;
  for (const name of [id + '.jpg', id + '.png']) {
    const bytes = await readFile(join(folder, name)).catch(error => { if (error.code !== 'ENOENT') throw error; });
    if (!bytes) continue;
    if (createHash('sha256').update(bytes).digest('hex') === wanted) return {name, bytes};
    damaged = name;
  }
  return {problem: damaged ? `ảnh ${damaged} sai nội dung` : `thiếu ảnh ${id}`};
}

const some = list => list.slice(0, 5).join(', ') + (list.length > 5 ? ` và ${list.length - 5} lỗi khác` : '');

const fresh = (path, bytes) => writeFile(path, bytes, {flag: 'wx', mode: 0o600, flush: true});
const readJson = path => readFile(path, 'utf8').then(JSON.parse).catch(() => null);

// Put in place whole: the file is the old one or the new one, never half.
async function putWhole(path, value) {
  await writeFile(path + '.moi', JSON.stringify(value, null, 2), {mode: 0o600, flush: true});
  await move(path + '.moi', path);
}

// Windows refuses a rename for a moment while another program, such as a virus scanner, has the file open.
async function move(from, to) {
  for (let tries = 0; ; tries++) {
    try { return await rename(from, to); }
    catch (error) {
      if (tries >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      await delay(100);
    }
  }
}

function stamp() {
  const date = new Date(), two = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}-`
    + `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}-${randomBytes(2).toString('hex')}`;
}

const when = time => new Date(time).toLocaleString('vi-VN');

// ---------------------------------------------------------------- backup

// Where copies go: the folder Git ignores, or any folder outside the project.
function destination(given) {
  let existing = resolve(given ?? join(ROOT, 'sao-luu'));
  const rest = [];
  while (!existsSync(existing) && dirname(existing) !== existing) {
    rest.unshift(basename(existing));
    existing = dirname(existing);
  }
  if (!existsSync(existing)) throw new Problem(`Không có ổ đĩa ${existing}. Kiểm tra ổ đã cắm và đúng chữ cái rồi chạy lại.`);
  // Links are followed first, so a link cannot lead a copy into the project.
  const real = join(realpathSync.native(existing), ...rest);
  const inside = relative(realpathSync.native(ROOT), real);
  const outside = inside === '..' || inside.startsWith('..' + sep) || isAbsolute(inside);
  if (!outside && (process.platform === 'win32' ? inside.toLowerCase() : inside) !== 'sao-luu') {
    throw new Problem(`Không để bản sao ở ${real}: chỗ này nằm trong thư mục dự án, mật khẩu và ảnh có thể bị đưa lên Git.\n`
      + 'Chọn thư mục ngoài dự án, hoặc bỏ trống để dùng thư mục sao-luu.');
  }
  return real;
}

const live = () => fetch(address + 'health/live', {signal: AbortSignal.timeout(5000)})
  .then(response => response.json()).then(body => body.status === 'live').catch(() => false);

export async function backup(given) {
  checkPackages();
  checkDocker();
  const container = destination(given);
  let lock = await claim('backup'), reserved, guest, started = false;
  const unwatch = watchSignals();
  try {
    if (lock) reserved = await reserve().catch(() => null);
    let env;
    if (reserved) {
      // The application is stopped. Only the database is opened, and the port is kept until it is closed again.
      if (restoreUnfinished()) { started = true; say(settled(await recover())); }
      if (!volumeExists()) throw new Problem(NO_DATA);
      if (!existsSync(secrets)) throw new Problem(LOST());
      env = composeEnv((await saved()).dbPassword);
      stopIfAsked();
      started = true;
      compose(env, 'up', '--detach', '--wait');
    } else {
      // Something holds the port or the data. Only the running application can be copied from.
      lock?.release();
      lock = null;
      guest = await visit();
      // The application stops its database only after this command has left.
      if (guest && guest.kind !== 'app') throw working(guest.kind);
      if (!await live()) {
        throw new Problem(`Cổng ${port} đang được dùng nhưng ứng dụng chưa sẵn sàng (đang mở, đang dừng, hoặc là chương trình `
          + 'khác). Đợi một lúc rồi chạy lại. Chưa tạo bản sao nào.');
      }
      if (!existsSync(secrets)) throw new Problem(LOST());
      env = composeEnv((await saved()).dbPassword);
    }
    await copy(env, container);
  } finally {
    if (started) stopDatabase();
    guest?.leave();
    reserved?.close();
    lock?.release();
    unwatch();
  }
}

async function copy(env, container) {
  const settings = await readFile(secrets);
  if (!isSettings(await readJson(secrets))) throw new Problem(`Tệp mật khẩu ${secrets} sai dạng. Chưa tạo bản sao nào.`);
  let client, folder;
  try {
    client = await connectTo(env, JSON.parse(settings).dbPassword, 'b3_test');
    const {rows: [found]} = await client.query(
      "SELECT to_regclass('public.app_schema') AS ledger, to_regclass('public.photo') AS photo");
    if (!found.ledger || !found.photo) throw new Problem(NO_DATA);
    // The dump and the list of photos see the database at the same moment, whatever people do meanwhile.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const snapshot = (await client.query('SELECT pg_export_snapshot() AS id')).rows[0].id;
    const photos = (await client.query('SELECT id, digest FROM photo ORDER BY id')).rows;
    const schema = (await client.query('SELECT file, sha256 FROM app_schema ORDER BY position')).rows;
    const time = new Date(), name = stamp();
    await mkdir(container, {recursive: true, mode: 0o700});
    await mkdir(join(container, name + PARTIAL), {mode: 0o700});
    folder = join(container, name + PARTIAL);
    say('Đang lấy cơ sở dữ liệu…');
    await step('backup:snapshot');
    await tool(env, ['pg_dump', '-U', 'b3', '-d', 'b3_test', '-Fc', '--snapshot=' + snapshot],
      {output: join(folder, 'database.dump')});
    await client.query('COMMIT');
    await step('backup:dumped');

    say(`Đang lấy ${photos.length} ảnh…`);
    await fresh(join(folder, 'app.json'), settings);
    const list = [{path: 'database.dump', ...await digest(join(folder, 'database.dump'))},
      {path: 'app.json', size: settings.length, sha256: createHash('sha256').update(settings).digest('hex')}];
    await mkdir(join(folder, 'files'), {mode: 0o700});
    const problems = [];
    for (const {id, digest: wanted} of photos) {
      stopIfAsked();
      const photo = await photoFile(files, id, wanted);
      if (photo.problem) { problems.push(photo.problem); continue; }
      await fresh(join(folder, 'files', photo.name), photo.bytes);
      list.push({path: 'files/' + photo.name, size: photo.bytes.length, sha256: wanted});
    }
    if (problems.length) {
      throw new Problem(`${some(problems)}. Ảnh nằm trong ${files}. Đưa đúng ảnh đó về (lấy từ một bản sao cũ) `
        + 'rồi chạy lại, hoặc khôi phục một bản sao cũ.');
    }
    await step('backup:copied');
    await putWhole(join(folder, 'manifest.json'), {format: 1, createdAt: time.toISOString(), files: list, schema});

    say('Đang đọc lại bản sao từ đĩa…');
    await step('backup:written');
    for (const item of list) {
      const actual = await digest(join(folder, item.path));
      if (actual.size !== item.size || actual.sha256 !== item.sha256) {
        throw new Problem(`Đọc lại ${item.path} không khớp. Hãy kiểm tra ổ đĩa.`);
      }
    }
    // Reads every part of the database copy, not only its table of contents.
    await tool(env, ['pg_restore', '-f', '/dev/null'], {input: join(folder, 'database.dump')});
    await step('backup:verified');
    const final = join(container, name);
    await move(folder, final);
    folder = undefined;
    say(['', `Đã sao lưu xong (dữ liệu lúc ${when(time)}, ${photos.length} ảnh).`, `Bản sao nằm ở: ${final}`,
      'Bản sao chứa mật khẩu và ảnh: hãy chép sang ổ đĩa khác và giữ kín.',
      `Khi cần khôi phục: dừng ứng dụng rồi chạy  node scripts/app/app.mjs restore "${final}"`].join('\n'));
  } catch (error) {
    if (folder) await rm(folder, {recursive: true, force: true, maxRetries: 10}).catch(() => {});
    throw new Problem(`Không sao lưu được: ${explain(error)}\nChưa có bản sao mới nào.`);
  } finally {
    await client?.end().catch(() => {});
  }
}

// ---------------------------------------------------------------- what a restore is given

const refuse = reason => new Problem(`Không khôi phục được: ${reason}\nDữ liệu đang có không thay đổi. `
  + 'Chỉ khôi phục bản sao do chính bạn tạo.');
// Files that Windows or macOS adds by itself. Windows hides them, so the command to delete one is given.
function strange(folder, names) {
  const own = names.find(name => /(^|\/)(thumbs\.db|desktop\.ini|\.ds_store)$/i.test(name));
  return refuse(`bản sao có tệp lạ: ${some(names)}.` + (!own ? '' : ` ${own} do hệ điều hành tự thêm và thường bị ẩn. `
    + 'Xóa tệp đó rồi khôi phục lại' + (process.platform !== 'win32' ? '.'
      : `:\n  powershell -Command "Remove-Item -Force -LiteralPath '${join(folder, own).replaceAll("'", "''")}'"`)));
}
const keys = (value, names) => !!value && typeof value === 'object' && Object.keys(value).sort().join() === names;
const isSha = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

// Everything is checked before any data is touched. The digests find damage; they do not prove who made a copy.
async function inspect(given) {
  const folder = resolve(given);
  if (!(await stat(folder).catch(() => null))?.isDirectory()) throw refuse(`không có thư mục ${folder}.`);
  if (folder.endsWith(PARTIAL)) throw refuse('đây là bản sao dở dang, chưa làm xong.');
  if (existsSync(join(folder, 'kept.json'))) return keptData(folder);

  const names = await readdir(folder);
  const expected = ['app.json', 'database.dump', 'files', 'manifest.json'];
  const extra = names.filter(name => !expected.includes(name));
  if (extra.length) throw strange(folder, extra);
  // A link is neither a file nor a folder here, so nothing outside the copy is ever read.
  const kind = async (path, directory) => {
    const info = await lstat(join(folder, path)).catch(() => null);
    if (!info) throw refuse(`bản sao thiếu ${path}.`);
    if (directory ? !info.isDirectory() : !info.isFile()) throw refuse(`${path} trong bản sao là liên kết hoặc sai loại.`);
    return info;
  };
  for (const name of expected) await kind(name, name === 'files');

  if ((await kind('manifest.json')).size > 20 * 1024 * 1024) throw refuse('danh sách tệp quá lớn.');
  const manifest = await readJson(join(folder, 'manifest.json'));
  if (!keys(manifest, 'createdAt,files,format,schema') || manifest.format !== 1 || Number.isNaN(Date.parse(manifest.createdAt))
      || !Array.isArray(manifest.files) || !Array.isArray(manifest.schema) || !manifest.schema.length) {
    throw refuse('danh sách tệp (manifest.json) hỏng hoặc sai dạng.');
  }
  const listed = new Set();
  for (const item of manifest.files) {
    if (!keys(item, 'path,sha256,size') || typeof item.path !== 'string' || !Number.isSafeInteger(item.size) || !isSha(item.sha256)) {
      throw refuse('danh sách tệp (manifest.json) hỏng hoặc sai dạng.');
    }
    // Only the names a backup makes: no other folder, no way up.
    if (!['database.dump', 'app.json'].includes(item.path) && !PHOTO.test(item.path)) throw refuse(`tên tệp lạ ${item.path}.`);
    if (listed.has(item.path.toLowerCase())) throw refuse(`tên tệp ${item.path} bị ghi hai lần.`);
    listed.add(item.path.toLowerCase());
  }
  if (!listed.has('database.dump') || !listed.has('app.json')) throw refuse('danh sách thiếu cơ sở dữ liệu hoặc tệp thiết lập.');
  const photos = (await readdir(join(folder, 'files'))).map(name => 'files/' + name);
  const unlisted = photos.filter(path => !manifest.files.some(item => item.path === path));
  if (unlisted.length) throw strange(folder, unlisted);
  for (const item of manifest.files) {
    await kind(item.path);
    const actual = await digest(join(folder, item.path));
    if (actual.size !== item.size || actual.sha256 !== item.sha256) throw refuse(`${item.path} sai cỡ hoặc sai mã băm (tệp hỏng).`);
  }
  if (!isSettings(await readJson(join(folder, 'app.json')))) throw refuse('tệp thiết lập app.json sai dạng.');
  const plan = await load(B3);
  if (manifest.schema.some((row, i) => !keys(row, 'file,sha256') || row.file !== plan[i]?.file || row.sha256 !== plan[i].sha256)) {
    throw refuse('lược đồ trong bản sao không khớp ứng dụng này (bản ứng dụng mới hơn, hoặc tệp đã bị sửa).');
  }
  return {copy: true, folder, time: manifest.createdAt, list: manifest.files, schema: manifest.schema};
}

// The data a restore on this machine set aside: its database is still in the database server.
async function keptData(folder) {
  const own = await stat(home).then(() => realpathSync.native(dirname(folder)) === realpathSync.native(home), () => false);
  const note = await readJson(join(folder, 'kept.json'));
  if (!own || !KEPT.test(basename(folder)) || !KEPT_DATABASE.test(note?.database)) {
    throw refuse('thư mục dữ liệu giữ lại này không phải của máy này hoặc đã bị sửa.');
  }
  const settings = await readJson(join(folder, 'app.json'));
  return {copy: false, folder, time: note.createdAt, database: note.database, settings: isSettings(settings) ? settings : null};
}

// ---------------------------------------------------------------- restore

export async function restore(given) {
  checkPackages();
  const source = await inspect(given);
  checkDocker();
  const lock = await claim('restore');
  if (!lock) {
    const kind = await holder();
    throw kind === 'app' ? new Problem(APP_OPEN) : working(kind);
  }
  let reserved, started = false, kept, failure;
  const unwatch = watchSignals();
  try {
    reserved = await reserve().catch(() => { throw new Problem(APP_OPEN); });
    if (restoreUnfinished()) { started = true; say(settled(await recover())); }
    try {
      const hasVolume = volumeExists();
      // On a machine without data, make the settings a first start would, so an interruption leaves a usable machine.
      if (!hasVolume && !existsSync(secrets)) await createSettings();
      const current = await readJson(secrets);
      // The password that opens this machine's database stays. The copy's own password is never used.
      const password = typeof current?.dbPassword === 'string' && current.dbPassword ? current.dbPassword : newDatabasePassword();
      const env = composeEnv(password);
      stopIfAsked();
      started = true;
      say('Đang mở cơ sở dữ liệu…');
      let exists, hadData;
      try {
        compose(env, 'up', '--detach', '--wait');
        exists = hasDatabase(env, 'b3_test');
        hadData = exists && sql(env, 'b3_test', "SELECT count(*) FROM pg_tables WHERE schemaname = 'public';") !== '0';
      } catch (error) {
        if (!hasVolume) throw error;
        throw refuse(`cơ sở dữ liệu đang có không mở được, nên không đụng tới. Cần người quản trị máy xem ổ Docker ${project}_pg.\n`
          + error.message);
      }
      await mkdir(join(STAGE, 'files'), {recursive: true, mode: 0o700});
      // Also makes a lost or copied-over password file right again. The old one, as PostgreSQL stores it, is
      // noted first: if the restore is given up, the right file may still be found and put back.
      await putWhole(OLD_LOGIN, sql(env, 'postgres', "SELECT rolpassword FROM pg_authid WHERE rolname = 'b3';"));
      sql(env, 'postgres', `ALTER ROLE b3 PASSWORD '${password.replaceAll("'", "''")}';`);

      say('Đang nạp bản sao vào chỗ riêng và kiểm tra…');
      await loadCopy(env, password, source);
      await step('restore:loaded');

      const settings = (source.copy ? await readJson(join(STAGE, 'app.json')) : source.settings) ?? current;
      await putWhole(join(STAGE, 'app.json'), {passwords: settings?.passwords ?? {}, dbPassword: password});
      const name = stamp();
      const old = 'b3_truoc_' + name.replaceAll('-', '');
      if (hadData) kept = {folder: join(home, 'truoc-khoi-phuc-' + name), database: old};
      const id = randomBytes(16).toString('hex');
      // Written before the kept folder is made, so an interruption here leaves no folder behind.
      await putWhole(MARKER, {id, keptFolder: kept ? basename(kept.folder) : null});
      if (kept) {
        await mkdir(kept.folder, {mode: 0o700});
        if (existsSync(secrets)) await copyFile(secrets, join(kept.folder, 'app.json'));
        await putWhole(join(kept.folder, 'kept.json'), {database: old, createdAt: new Date().toISOString()});
      }
      sql(env, 'postgres', `COMMENT ON DATABASE b3_moi IS '${id}';`);
      await step('restore:ready');

      say('Đang chuyển sang dữ liệu mới…');
      // The one deciding moment: both renames are committed together, or neither is.
      sql(env, 'postgres', `BEGIN;\n${exists ? `ALTER DATABASE b3_test RENAME TO ${old};\n` : ''}`
        + 'ALTER DATABASE b3_moi RENAME TO b3_test;\nCOMMIT;\n');
      await point('restore:switched');
    } catch (error) {
      failure = error;
    }
    // One path finishes a switch that happened and throws away one that did not, here as after a crash.
    const outcome = existsSync(STAGE) ? await recover() : null;
    if (outcome !== 'switched') {
      if (failure instanceof Problem && failure.message.startsWith('Không khôi phục được')) throw failure;
      throw refuse(failure ? explain(failure) : 'việc chuyển không thành.');
    }
    say(['', `Đã khôi phục dữ liệu của ${when(source.time)}.`,
      'Mọi phiên đăng nhập cũ đã hết hiệu lực. Mật khẩu đăng nhập theo dữ liệu vừa khôi phục.',
      ...(kept ? [`Việc làm sau ${when(source.time)} không có trong dữ liệu này; nó chỉ còn trong dữ liệu trước khôi phục.`,
        'Dữ liệu trước khôi phục được giữ trọn, không xóa: cơ sở dữ liệu '
          + `${kept.database} trong ổ Docker ${project}_pg, ảnh trong ${files},`, `thiết lập trong ${kept.folder}`,
        `Muốn quay lại: node scripts/app/app.mjs restore "${kept.folder}"`] : []),
      'Mở ứng dụng: node scripts/app/app.mjs', 'Chỉ khôi phục bản sao do chính bạn tạo.'].join('\n'));
  } finally {
    if (started) stopDatabase();
    reserved?.close();
    lock.release();
    unwatch();
  }
}

// Loads the source into the second database and checks it there. The data in use is not touched.
async function loadCopy(env, password, source) {
  sql(env, 'postgres', 'DROP DATABASE IF EXISTS b3_moi;');
  let photos = files;
  if (source.copy) {
    // Everything used from here on is the staged copy, checked again.
    photos = join(STAGE, 'files');
    for (const item of source.list) {
      stopIfAsked();
      const target = join(STAGE, item.path);
      if (item.path === 'database.dump') await copyFile(join(source.folder, item.path), target);
      else await fresh(target, await readFile(join(source.folder, item.path)));
      if ((await digest(target)).sha256 !== item.sha256) throw refuse(`${item.path} đổi trong lúc đang đọc.`);
    }
    await step('restore:copied');
    sql(env, 'postgres', 'CREATE DATABASE b3_moi TEMPLATE template0;');
    await tool(env, ['pg_restore', '-U', 'b3', '-d', 'b3_moi', '--exit-on-error', '--single-transaction'],
      {input: join(STAGE, 'database.dump')});
  } else {
    if (!hasDatabase(env, source.database)) throw refuse(`không còn cơ sở dữ liệu ${source.database} trên máy này.`);
    sql(env, 'postgres', `CREATE DATABASE b3_moi TEMPLATE ${source.database};`);
  }

  const client = await connectTo(env, password, 'b3_moi');
  try {
    if (source.copy) {
      const {rows: [found]} = await client.query("SELECT to_regclass('public.app_schema') AS ledger");
      const rows = found.ledger ? (await client.query('SELECT file, sha256 FROM app_schema ORDER BY position')).rows : [];
      if (rows.length !== source.schema.length || rows.some((row, i) => row.file !== source.schema[i].file
          || row.sha256 !== source.schema[i].sha256)) throw refuse('lược đồ trong cơ sở dữ liệu không khớp danh sách của bản sao.');
    }
    // Refuses a ledger with unknown, reordered or changed files, then brings an older copy up to date.
    const added = await migrate(client, B3);
    if (added.length) say(`Bản sao cũ hơn ứng dụng: đã nâng thêm ${added.length} tệp cơ sở dữ liệu.`);
    await client.query('UPDATE identity_session SET revoked_ms = $1 WHERE revoked_ms IS NULL', [Date.now()]);
    const problems = [], used = new Set();
    for (const row of (await client.query('SELECT id, digest FROM photo')).rows) {
      const photo = await photoFile(photos, row.id, row.digest);
      if (photo.problem) problems.push(photo.problem);
      else used.add(photo.name);
    }
    if (problems.length) {
      if (source.copy) throw refuse(`${some(problems)}.`);
      // This machine's own earlier data goes back as it was, so the way back never closes.
      say(`Lưu ý: dữ liệu giữ lại này vốn đã có lỗi ảnh: ${some(problems)}. Vẫn đưa về đúng như cũ; `
        + `sao lưu sẽ báo lỗi cho tới khi đúng ảnh đó được đưa về ${files}.`);
    }
    if (source.copy && (await readdir(photos)).some(name => !used.has(name))) {
      throw refuse('bản sao có ảnh mà cơ sở dữ liệu của nó không nhắc tới.');
    }
  } finally {
    await client.end().catch(() => {});
  }
}

export const restoreUnfinished = () => existsSync(STAGE) || existsSync(DONE);

export const settled = outcome => outcome === 'switched'
  ? 'Lần khôi phục trước bị ngắt sau khi đã chuyển: đã làm nốt, đang dùng dữ liệu đã khôi phục.'
  : 'Lần khôi phục trước bị ngắt trước khi chuyển: đã bỏ phần dở, dữ liệu cũ còn nguyên.';

// Settles a restore that did not reach its end, before the data is used. The database is left running.
// The caller holds the lock and stops the database.
export async function recover() {
  const finished = existsSync(DONE);
  await rm(DONE, {recursive: true, force: true, maxRetries: 10});
  if (!existsSync(STAGE)) return finished ? 'switched' : null;
  const marker = await readJson(MARKER);
  const password = (await readJson(secrets))?.dbPassword ?? (await readJson(join(STAGE, 'app.json')))?.dbPassword ?? 'unused';
  const env = composeEnv(password);
  compose(env, 'up', '--detach', '--wait');
  // Take the loaded database away first. After this, no switch still under way in the server can happen.
  for (let tries = 0; hasDatabase(env, 'b3_moi'); tries++) {
    try {
      sql(env, 'postgres', "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'b3_moi';\n"
        + 'DROP DATABASE IF EXISTS b3_bo;\nALTER DATABASE b3_moi RENAME TO b3_bo;');
    } catch (error) {
      if (tries >= 20) throw error;
      await delay(500);
    }
  }
  // The commit of the switch moved the database carrying this restore's mark to the name in use.
  const mark = sql(env, 'postgres',
    "SELECT shobj_description(oid, 'pg_database') FROM pg_database WHERE datname = 'b3_test';");
  if (marker && mark === marker.id) {
    await finish(marker);
    return 'switched';
  }
  sql(env, 'postgres', 'DROP DATABASE IF EXISTS b3_bo;');
  const login = await readJson(OLD_LOGIN);
  if (login) sql(env, 'postgres', `ALTER ROLE b3 PASSWORD '${login.replaceAll("'", "''")}';`);
  // Only the note made for a switch that never happened; the data it named is the data in use.
  if (KEPT.test(marker?.keptFolder)) await rm(join(home, marker.keptFolder), {recursive: true, force: true});
  await rm(STAGE, {recursive: true, force: true, maxRetries: 10});
  return 'discarded';
}

// After the switch: photos, then settings. Each part can be done again.
async function finish(marker) {
  try {
    const staged = join(STAGE, 'files');
    await mkdir(files, {recursive: true});
    for (const name of await readdir(staged).catch(() => [])) {
      const from = join(staged, name), to = join(files, name);
      if (existsSync(to)) {
        if ((await digest(to)).sha256 === (await digest(from)).sha256) continue;
        // A damaged photo is set aside with the old data, never overwritten.
        const aside = join(home, KEPT.test(marker.keptFolder) ? marker.keptFolder : '.', 'anh-hong');
        await mkdir(aside, {recursive: true});
        await move(to, join(aside, `${name}.${randomBytes(4).toString('hex')}`));
      }
      await move(from, to);
    }
    await point('restore:photos');
    if (existsSync(join(STAGE, 'app.json'))) await move(join(STAGE, 'app.json'), secrets);
    await point('restore:settings');
    // Renamed first: the folder is there with everything in it, or not there at all.
    await move(STAGE, DONE);
    await rm(DONE, {recursive: true, force: true, maxRetries: 10});
  } catch (error) {
    throw new Problem(`Đã chuyển sang dữ liệu mới nhưng chưa làm xong: ${explain(error)}\nSửa nguyên nhân rồi chạy lại lệnh này, `
      + 'mở ứng dụng hoặc sao lưu: phần còn lại được làm nốt trước khi dùng dữ liệu.');
  }
}
