// Shared by the backup and restore tests: run the commands, stop them at exact steps, and read what the data is.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {cp, mkdir, readdir, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {deflateSync, crc32} from 'node:zlib';
import {PEOPLE} from '../../scripts/app/sample.mjs';
import {FILES, migrate} from '../../scripts/app/schema.mjs';
import {until} from './browser.mjs';
import {accounts, B3, compose, database, launch, ROOT, trial} from './lib.mjs';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const folderFiles = async names => join(names.home, 'test', 'files');
export const listing = folder => readdir(folder).catch(() => []);

// ---------------------------------------------------------------- commands

export async function cli(names, args, {env = {}, script} = {}) {
  const run = launch(names, {args, env, ...(script && {script})});
  const code = await run.exited;
  return {code, text: run.text()};
}

export async function ok(names, args, options) {
  const result = await cli(names, args, options);
  assert.equal(result.code, 0, `${args.join(' ')}\n${result.text}`);
  return result.text;
}

export async function fails(names, args, message, options) {
  const result = await cli(names, args, options);
  assert.equal(result.code, 1, `${args.join(' ')}\n${result.text}`);
  assert.match(result.text, message);
  assert.doesNotMatch(result.text, /\n\s+at /, 'no stack trace');
  return result.text;
}

// Runs a command that waits at the named step until release(), or until it is killed.
export async function held(names, args, point, scratch, {script, env = {}} = {}) {
  const go = join(scratch, 'go-' + randomBytes(6).toString('hex'));
  const run = launch(names, {args, env: {...env, APP_TEST_POINT: point + '=hold', APP_TEST_GO: go}, ...(script && {script})});
  let code;
  run.exited.then(value => { code = value ?? -1; });
  await until(() => run.text().includes(`[thử] ${point}`) || code !== undefined, point, 180_000);
  assert.equal(code, undefined, `ended before ${point}:\n${run.text()}`);
  return {...run, release: async () => { await writeFile(go, ''); return {code: await run.exited, text: run.text()}; },
    kill: async () => { run.child.kill('SIGKILL'); await run.exited; }};
}

export const folderOf = text => /Bản sao nằm ở: (.+)/.exec(text)[1].trim();
export const keptOf = text => /Muốn quay lại: node scripts\/app\/app\.mjs restore "(.+)"/.exec(text)[1];

// ---------------------------------------------------------------- the data

export const running = names => compose(names, 'ps', '--status', 'running', '--quiet') !== '';
export const hasVolume = names => spawnSync('docker', ['volume', 'ls', '--quiet', '--filter', `name=^${names.project}_pg$`],
  {encoding: 'utf8', windowsHide: true}).stdout.trim() !== '';

// Opens the database of a stopped application, and stops it again.
export async function offline(names, work, password) {
  compose(names, 'up', '--detach', '--wait');
  const db = await database(names, password);
  try { return await work(db); }
  finally { await db.end(); compose(names, 'stop'); }
}

// Every row of every table, except the heartbeat and when a session was ended.
export async function tables(db) {
  const list = (await db.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'heartbeat' ORDER BY 1")).rows;
  const result = {};
  for (const {tablename} of list) {
    const query = tablename === 'identity_session'
      ? 'SELECT (token_hash, site, member, employee_version, expires_ms)::text AS row FROM identity_session ORDER BY 1'
      : `SELECT t::text AS row FROM "${tablename}" t ORDER BY 1`;
    result[tablename] = (await db.query(query)).rows.map(row => row.row);
  }
  return result;
}

export async function photoDigests(folder) {
  const result = {};
  for (const name of (await listing(folder)).sort()) result[name] = sha(await readFile(join(folder, name)));
  return result;
}

export async function manifestOf(copy) {
  return JSON.parse(await readFile(join(copy, 'manifest.json'), 'utf8'));
}

// Every listed file is there with its size and digest, and no other.
export async function checkCopy(copy) {
  const manifest = await manifestOf(copy);
  for (const item of manifest.files) {
    const bytes = await readFile(join(copy, item.path));
    assert.equal(bytes.length, item.size, item.path);
    assert.equal(sha(bytes), item.sha256, item.path);
  }
  assert.deepEqual((await readdir(join(copy, 'files'))).map(name => 'files/' + name).sort(),
    manifest.files.map(item => item.path).filter(path => path.startsWith('files/')).sort());
  assert.deepEqual((await readdir(copy)).sort(), ['app.json', 'database.dump', 'files', 'manifest.json']);
  return manifest;
}

// Writes the sizes and digests of the files as they are now, to reach the checks behind the digests.
export async function resign(copy, change = () => {}) {
  const manifest = await manifestOf(copy);
  change(manifest);
  for (const item of manifest.files) {
    const bytes = await readFile(join(copy, item.path)).catch(() => null);
    if (bytes) Object.assign(item, {size: bytes.length, sha256: sha(bytes)});
  }
  await writeFile(join(copy, 'manifest.json'), JSON.stringify(manifest));
}

// ---------------------------------------------------------------- data made directly, without the application

export function png(shade) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(4);
  header.writeUInt32BE(4, 4);
  header.set([8, 2], 8);
  const pixels = Buffer.alloc(4 * 13, shade);
  for (let row = 0; row < 4; row++) pixels[row * 13] = 0;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0))]);
}

// A small gray picture the server accepts, as in tests/b5/input_lab.py.
export function jpeg() {
  const segment = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  const table = Buffer.from([1, ...Array(15).fill(0), 0]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xdb, Buffer.from([0, ...Array(64).fill(16)])),
    segment(0xc0, Buffer.from([8, 0, 64, 0, 64, 1, 1, 0x11, 0])), segment(0xc4, Buffer.concat([Buffer.from([0]), table])),
    segment(0xc4, Buffer.concat([Buffer.from([0x10]), table])), segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.alloc(16), Buffer.from([0xff, 0xd9])]);
}

// Adds one photo row and its file, as a saved upload would.
export async function addPhoto(db, names, shade) {
  const id = randomBytes(16).toString('hex'), bytes = png(shade);
  await mkdir(await folderFiles(names), {recursive: true});
  await writeFile(join(await folderFiles(names), id + '.png'), bytes);
  await db.query("INSERT INTO photo(site, id, owner, digest, retry_until_ms) VALUES ('A', $1, 'A-O', $2, 1)", [id, sha(bytes)]);
  return id + '.png';
}

// A machine with the current database files, its settings and some photos, made without building the application.
export async function plant(names, photos = 2, files = FILES) {
  await mkdir(names.home, {recursive: true});
  // A password for every sample account, so the application can also be started on this machine.
  const passwords = Object.fromEntries(PEOPLE.map(([, member]) => [member, randomBytes(8).toString('hex')]));
  const settings = {dbPassword: randomBytes(24).toString('hex'), passwords};
  await writeFile(join(names.home, 'app.json'), JSON.stringify(settings, null, 2));
  const added = [];
  await offline(names, async db => {
    await migrate(db, B3, files);
    for (let i = 0; i < photos; i++) added.push(await addPhoto(db, names, i + 1));
  });
  return {settings, photos: added};
}

// ---------------------------------------------------------------- old and new data, for the interruption tests

// A copy holding the "new" data (pictures 1, 2, 3), on a machine whose data is then "old" (pictures 1, 2, 4
// and another password file). Which of the two a machine has is read from a backup made of it.
export async function twoStates(scratch, tag) {
  const names = await trial(tag);
  const planted = await plant(names, 3);
  const [first, second, third] = planted.photos;
  const copy = folderOf(await ok(names, ['backup', join(scratch, 'moi')]));
  const extra = await offline(names, async db => {
    await db.query('DELETE FROM photo WHERE id = $1', [third.slice(0, 32)]);
    return addPhoto(db, names, 4);
  });
  await rm(join(await folderFiles(names), third));
  const oldPasswords = {...planted.settings.passwords, 'A-M': 'mat-khau-cu'};
  await writeFile(join(names.home, 'app.json'), JSON.stringify({dbPassword: planted.settings.dbPassword, passwords: oldPasswords}));
  return {names, copy, third, states: {
    old: {photos: [first, second, extra].sort(), passwords: oldPasswords},
    new: {photos: [first, second, third].sort(), passwords: planted.settings.passwords},
  }};
}

// The next use of the data: a backup, which first settles anything unfinished and then checks every picture.
export async function look(machine, states, scratch) {
  const text = await ok(machine, ['backup', join(scratch, 'xem')]);
  const copy = folderOf(text);
  const manifest = await manifestOf(copy);
  const photos = manifest.files.map(item => item.path).filter(path => path.startsWith('files/')).map(path => path.slice(6)).sort();
  const {passwords} = JSON.parse(await readFile(join(copy, 'app.json'), 'utf8'));
  const found = Object.keys(states).find(name => isDeepStrictEqual(states[name], {photos, passwords}));
  assert.ok(found, 'a mixture of old and new data: ' + JSON.stringify({photos, states}));
  assert.equal((await listing(machine.home)).some(name => name.startsWith('khoi-phuc')), false, 'nothing unfinished is left');
  await rm(copy, {recursive: true, force: true});
  return {state: found, text};
}

export const keptFolders = async machine => (await listing(machine.home)).filter(name => name.startsWith('truoc-khoi-phuc-'));

// ---------------------------------------------------------------- a second copy of the launcher, as another machine

export async function otherMachine(scratch, names) {
  const root = join(scratch, 'may-khac-' + randomBytes(4).toString('hex'));
  const b3 = join(root, 'platform', 'b3');
  await mkdir(join(b3, 'web', 'qr'), {recursive: true});
  await cp(join(ROOT, 'scripts', 'app'), join(root, 'scripts', 'app'), {recursive: true});
  for (const file of [...FILES.map(([file]) => file), 'compose.yaml', 'package.json']) await cp(join(B3, file), join(b3, file));
  const links = [join(b3, 'node_modules'), join(b3, 'web', 'qr', 'node_modules')];
  await symlink(join(B3, 'node_modules'), links[0], 'junction');
  await symlink(join(B3, 'web', 'qr', 'node_modules'), links[1], 'junction');
  return {root, b3, script: join(root, 'scripts', 'app', 'app.mjs'), names: {...names, home: join(b3, '.runtime', names.run)},
    // The links go first, so nothing behind them can be removed.
    remove: async () => { for (const link of links) if (existsSync(link)) await rm(link); await rm(root, {recursive: true, force: true}); }};
}

export const gitIgnores = path => spawnSync('git', ['-C', ROOT, 'check-ignore', '--quiet', path]).status === 0;
export {accounts};
