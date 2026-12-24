// Builds and runs the whole application on this machine, with sample data.
//   node scripts/app/app.mjs                       start; Ctrl+C stops it and keeps the data
//   node scripts/app/app.mjs stop                  stop it from another window
//   node scripts/app/app.mjs backup [folder]       copy the data, running or not
//   node scripts/app/app.mjs restore <folder>      put a copy back, application stopped
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, openSync, readFileSync} from 'node:fs';
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, relative} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {backup, recover, restore, restoreUnfinished, settled} from './backup.mjs';
import {address, B3, checkDocker, checkNames, checkPackages, claim, compose, composeEnv, createSettings, databasePort,
  files, HERE, holder, home, port, portTaken, Problem, project, reserve, ROOT, say, saved, secrets, volumeExists,
  working} from './machine.mjs';
import {migrate, SchemaError} from './schema.mjs';
import {addSample, password, PEOPLE} from './sample.mjs';

const stopFlag = join(home, 'stop');

async function settings() {
  if (existsSync(secrets)) return saved();
  if (volumeExists()) {
    throw new Problem(`Đã có dữ liệu cũ (ổ Docker ${project}_pg) nhưng mất tệp mật khẩu ${secrets}.\n`
      + `Ảnh đã gửi cũng nằm trong thư mục ${home}.\n`
      + 'Ứng dụng không tự xóa. Hãy đưa thư mục đó về chỗ cũ, hoặc nhờ người quản trị máy xử lý ổ dữ liệu.');
  }
  return createSettings();
}

function build() {
  const tsc = join(B3, 'node_modules', 'typescript', 'bin', 'tsc');
  const vite = join(B3, 'node_modules', 'vite', 'bin', 'vite.js');
  const steps = [
    [tsc, '-p', 'tsconfig.json'], [tsc, '-p', 'tsconfig.web.json'], [tsc, '-p', 'web/app/tsconfig.json'],
    [vite, 'build', 'web', '--outDir', join(B3, 'web-dist'), '--emptyOutDir'],
    [vite, 'build', 'web/app', '--config', 'web/app/vite.config.mjs', '--outDir', join(B3, 'web-dist', 'app'), '--emptyOutDir'],
  ];
  for (const step of steps) {
    const result = spawnSync(process.execPath, step, {cwd: B3, encoding: 'utf8', windowsHide: true});
    if (result.status !== 0) throw new Problem('Không dựng được ứng dụng:\n' + (result.stdout + result.stderr).slice(-2000));
  }
}

async function start() {
  checkPackages();
  checkDocker();
  // Held for as long as the application runs, so no restore or second start touches the data.
  const lock = await claim('app');
  if (!lock) {
    const kind = await holder();
    throw kind === 'backup' || kind === 'restore' ? working(kind) : portTaken();
  }
  const reserved = await reserve().catch(error => { lock.release(); throw error; });
  const servers = [];
  let env, started = false, asked = false, lost;
  const stop = () => { asked = true; };
  try {
    if (restoreUnfinished()) {
      started = true;
      say(settled(await recover()));
    }
    await mkdir(files, {recursive: true});
    await rm(stopFlag, {force: true});
    const {dbPassword, passwords} = await settings();
    say('Đang dựng ứng dụng…');
    build();
    say('Đang khởi động cơ sở dữ liệu…');
    env = composeEnv(dbPassword);
    started = true;
    compose(env, 'up', '--detach', '--wait');
    const dbPort = String(databasePort(env));

    const {Client} = createRequire(join(B3, 'package.json'))('pg');
    const client = new Client({host: '127.0.0.1', port: Number(dbPort), user: 'b3', password: dbPassword, database: 'b3_test'});
    await client.connect();
    try {
      const applied = await migrate(client, B3);
      if (applied.length) say(`Đã cài ${applied.length} tệp cơ sở dữ liệu.`);
      const {seeded} = (await client.query('SELECT seeded FROM b5_schema')).rows[0];

      await new Promise(resolve => reserved.close(resolve));
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, stop);
      const serverEnv = {...env, B3_SESSION_MODE: 'identity', B3_PORT: String(port), B3_DB_PORT: dbPort, B3_FILES: files};
      // Read once, by the first start. Trial accounts nobody uses get a password that is not kept.
      if (!seeded) {
        const members = (await client.query('SELECT id FROM member')).rows.map(row => row.id);
        serverEnv.B5_SEED_PASSWORD = JSON.stringify(Object.fromEntries(members.map(id => [id, passwords[id] ?? password()])));
      }
      for (const role of ['api', 'worker']) {
        const log = openSync(join(home, role + '.log'), 'a');
        const child = spawn(process.execPath, ['--import', pathToFileURL(join(HERE, 'tether.mjs')).href,
          join(B3, 'dist', 'main.js'), role], {cwd: B3, windowsHide: true, stdio: ['ignore', log, log, 'ipc'],
          env: role === 'api' ? serverEnv : {...serverEnv, B5_SEED_PASSWORD: undefined}});
        child.once('exit', () => { lost = role; });
        servers.push(child);
      }
      await ready(() => lost, () => asked);
      if (!asked && await addSample(client, address.slice(0, -1), passwords)) say('Đã thêm người, xe và tài khoản mẫu.');
    } finally {
      await client.end().catch(() => {});
    }
    if (!asked) await report(passwords);
    while (!asked && !lost && !existsSync(stopFlag)) await delay(300);
    // Ctrl+C reaches the servers as well, and may end one of them just before this process hears of it.
    if (lost && !asked) await delay(500);
    if (lost && !asked && !existsSync(stopFlag)) {
      throw new Problem(`Ứng dụng dừng bất ngờ. Xem ${join(home, lost + '.log')}`);
    }
  } finally {
    reserved.close(() => {});
    await Promise.all(servers.map(child => child.exitCode !== null || child.signalCode !== null ? null
      : new Promise(resolve => { child.once('exit', resolve); child.kill(); })));
    if (started) {
      // A copy being made uses the database until it is finished.
      if (lock.busy()) say('Đang đợi lệnh sao lưu lấy xong dữ liệu…');
      await lock.idle();
      say('Đang dừng…');
      try { compose(env ?? composeEnv('unused'), 'stop'); say('Đã dừng. Dữ liệu được giữ lại cho lần sau.'); }
      catch (error) { say(error.message); }
      await rm(stopFlag, {force: true});
    }
    lock.release();
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.off(signal, stop);
  }
}

async function ready(lost, asked) {
  const end = Date.now() + 60_000;
  while (!asked()) {
    if (lost() || Date.now() > end) {
      const text = existsSync(join(home, 'api.log')) ? readFileSync(join(home, 'api.log'), 'utf8').slice(-800) : '';
      throw new Problem(`Máy chủ không khởi động được. Xem ${join(home, 'api.log')}\n${text}`);
    }
    try { if ((await fetch(address + 'health/ready')).status === 200) return; } catch {}
    await delay(200);
  }
}

async function report(passwords) {
  const rows = PEOPLE.map(([site, member, role]) =>
    `  Địa điểm ${site}   Tên đăng nhập ${member.padEnd(7)}  Mật khẩu ${passwords[member] ?? '(không còn lưu)'}   ${role}`);
  const note = join(home, 'tai-khoan-mau.txt');
  const text = [`Địa chỉ: ${address}`, '', 'Tài khoản mẫu (mật khẩu đã đổi trong ứng dụng thì dùng mật khẩu mới):', ...rows, ''];
  await writeFile(note, '\uFEFF' + text.join('\r\n'), {mode: 0o600});
  say(['', 'Ứng dụng đã sẵn sàng.', ...text,
    `Bảng trên cũng được lưu tại ${relative(ROOT, note)} (không đưa lên Git).`,
    'Dừng: bấm Ctrl+C trong cửa sổ này, hoặc mở cửa sổ khác chạy: node scripts/app/app.mjs stop'].join('\n'));
}

async function stopRunning() {
  checkDocker();
  const refuseDuringCopy = async () => {
    const kind = await holder();
    if (kind === 'backup' || kind === 'restore') throw working(kind);
  };
  await refuseDuringCopy();
  if (existsSync(home)) await writeFile(stopFlag, '');
  // A running application notices the flag, ends its servers, lets a copy finish and stops the database.
  let lock;
  for (let tries = 0; !(lock = await claim('stop')); tries++) {
    await refuseDuringCopy();
    if (tries > 9000) throw new Problem('Ứng dụng chưa dừng xong. Xem cửa sổ đang chạy ứng dụng.');
    await delay(200);
  }
  try {
    for (let tries = 0; tries < 300; tries++) {
      const server = await reserve().catch(() => null);
      if (server) { await new Promise(resolve => server.close(resolve)); break; }
      await delay(200);
    }
    // Stopping needs no password; the file only has to fill the setting in.
    compose(composeEnv('unused'), 'stop');
    await rm(stopFlag, {force: true});
  } finally {
    lock.release();
  }
  say('Đã dừng. Dữ liệu được giữ lại cho lần sau.');
}

const [command, argument, extra] = process.argv.slice(2);
const commands = {
  start: [start, 0, 0], stop: [stopRunning, 0, 0], backup: [backup, 0, 1], restore: [restore, 1, 1],
};
try {
  const [work, least, most] = commands[command ?? 'start'] ?? [];
  const given = argument === undefined ? 0 : extra === undefined ? 1 : 2;
  if (!work || command === 'start' || given < least || given > most) {
    throw new Problem('Dùng: node scripts/app/app.mjs  [stop | backup [thư mục] | restore <thư mục bản sao>]');
  }
  checkNames();
  await work(argument);
} catch (error) {
  if (error instanceof Problem || error instanceof SchemaError) console.error(error.message);
  else console.error('Có lỗi ngoài dự kiến. Dữ liệu không bị xóa. Chạy lại, nếu vẫn lỗi thì gửi phần dưới cho người hỗ trợ:\n', error);
  process.exitCode = 1;
}
