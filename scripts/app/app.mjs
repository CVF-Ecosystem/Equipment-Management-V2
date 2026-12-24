// Builds and runs the whole application on this machine, with sample data.
//   node scripts/app/app.mjs         start; Ctrl+C stops it and keeps the data
//   node scripts/app/app.mjs stop    stop it from another window
import {spawn, spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync, openSync, readFileSync, realpathSync} from 'node:fs';
import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {dirname, join, relative} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {migrate, SchemaError} from './schema.mjs';
import {addSample, password, PEOPLE} from './sample.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = realpathSync(join(HERE, '..', '..'));
const B3 = join(ROOT, 'platform', 'b3');
// The tests run their own copy under other names. The person using the application keeps the defaults.
const project = process.env.APP_PROJECT || 'v2app';
const run = process.env.APP_RUN || 'a00000000001';
const port = Number(process.env.APP_PORT || 8480);
const home = join(B3, '.runtime', run);
const files = join(home, 'test', 'files');
const secrets = join(home, 'app.json');
const stopFlag = join(home, 'stop');
const address = `http://127.0.0.1:${port}/`;

class Problem extends Error {}
const say = text => console.log(text);

function checkPackages() {
  const needed = [...['typescript', 'vite', 'pg', 'react', '@nestjs/core'].map(name => join(B3, 'node_modules', name)),
    ...['jsqr', 'qrcode-generator'].map(name => join(B3, 'web', 'qr', 'node_modules', name))];
  if (needed.every(path => existsSync(join(path, 'package.json')))) return;
  throw new Problem('Thiếu thư viện. Chạy hai lệnh này một lần (cần mạng), rồi chạy lại:\n'
    + '  npm ci --prefix platform/b3\n  npm ci --prefix platform/b3/web/qr');
}

function docker(args, env) {
  return spawnSync('docker', args, {encoding: 'utf8', env, windowsHide: true});
}

function checkDocker() {
  const version = docker(['version', '--format', '{{.Server.Version}}']);
  if (version.error) throw new Problem('Máy chưa có Docker. Hãy cài Docker Desktop rồi chạy lại.');
  if (version.status) throw new Problem('Docker chưa chạy. Mở Docker Desktop, đợi báo đã sẵn sàng rồi chạy lại.');
  const context = docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
  const hosts = [process.env.DOCKER_HOST, context.stdout?.trim()].filter(Boolean);
  if (hosts.some(host => !/^(npipe|unix):\/\//.test(host))) {
    throw new Problem('Ứng dụng chỉ chạy với Docker trên chính máy này.');
  }
}

// Keeps the port while the application is prepared, which also stops a second start.
function reserve() {
  return new Promise((resolve, reject) => {
    const server = createServer(socket => socket.destroy());
    server.once('error', () => reject(new Problem(`Cổng ${port} đang được dùng. Nếu ứng dụng đã mở ở cửa sổ khác, `
      + `cứ dùng tại ${address}. Muốn dừng: node scripts/app/app.mjs stop. Nếu không phải, hãy tắt chương trình đang dùng cổng này.`)));
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function saved() {
  try { return JSON.parse(await readFile(secrets, 'utf8')); }
  catch { throw new Problem(`Tệp mật khẩu ${secrets} bị hỏng. Hãy lấy lại bản lưu của tệp này. Ứng dụng không tự xóa dữ liệu.`); }
}

async function settings() {
  if (existsSync(secrets)) return saved();
  const volume = docker(['volume', 'ls', '--quiet', '--filter', `name=^${project}_pg$`]);
  if (volume.status !== 0) throw new Problem('Docker chưa trả lời. Mở lại Docker Desktop rồi chạy lại.');
  if (volume.stdout.trim()) {
    throw new Problem(`Đã có dữ liệu cũ (ổ Docker ${project}_pg) nhưng mất tệp mật khẩu ${secrets}.\n`
      + `Ảnh đã gửi cũng nằm trong thư mục ${home}.\n`
      + 'Ứng dụng không tự xóa. Hãy đưa thư mục đó về chỗ cũ, hoặc nhờ người quản trị máy xử lý ổ dữ liệu.');
  }
  const value = {dbPassword: randomBytes(24).toString('hex'),
    passwords: Object.fromEntries(PEOPLE.map(([, member]) => [member, password()]))};
  // Put in place whole, so an interrupted first start never leaves half a file.
  await writeFile(secrets + '.moi', JSON.stringify(value, null, 2), {mode: 0o600});
  await rename(secrets + '.moi', secrets);
  return value;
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

function composeEnv(dbPassword) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(B3_|B5_|PG|COMPOSE_)/.test(name)));
  return {...env, B3_ENV: 'test', B3_DB_PASSWORD: dbPassword};
}

function compose(env, ...args) {
  const result = docker(['compose', '--project-name', project, '--file', join(B3, 'compose.yaml'), ...args], env);
  if (result.status !== 0) throw new Problem('Docker không làm được việc này:\n' + (result.stderr || '').slice(-1500));
  return result.stdout.trim();
}

async function start() {
  if (!/^[a-z0-9][a-z0-9_-]{0,50}$/.test(project) || !/^[a-f0-9]{12}$/.test(run)
      || !(port >= 1024 && port <= 65535)) throw new Problem('APP_PROJECT, APP_RUN hoặc APP_PORT không hợp lệ.');
  checkPackages();
  checkDocker();
  const reserved = await reserve();
  const servers = [];
  let env, started = false, asked = false, lost;
  const stop = () => { asked = true; };
  try {
    await mkdir(files, {recursive: true});
    await rm(stopFlag, {force: true});
    const {dbPassword, passwords} = await settings();
    say('Đang dựng ứng dụng…');
    build();
    say('Đang khởi động cơ sở dữ liệu…');
    env = composeEnv(dbPassword);
    started = true;
    compose(env, 'up', '--detach', '--wait');
    const dbPort = compose(env, 'port', 'db', '5432').split(':').at(-1);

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
      say('Đang dừng…');
      try { compose(env, 'stop'); say('Đã dừng. Dữ liệu được giữ lại cho lần sau.'); }
      catch (error) { say(error.message); }
      await rm(stopFlag, {force: true});
    }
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
    `  Địa điểm ${site}   Tên đăng nhập ${member.padEnd(7)}  Mật khẩu ${passwords[member]}   ${role}`);
  const note = join(home, 'tai-khoan-mau.txt');
  const text = [`Địa chỉ: ${address}`, '', 'Tài khoản mẫu (mật khẩu đã đổi trong ứng dụng thì dùng mật khẩu mới):', ...rows, ''];
  await writeFile(note, '\uFEFF' + text.join('\r\n'), {mode: 0o600});
  say(['', 'Ứng dụng đã sẵn sàng.', ...text,
    `Bảng trên cũng được lưu tại ${relative(ROOT, note)} (không đưa lên Git).`,
    'Dừng: bấm Ctrl+C trong cửa sổ này, hoặc mở cửa sổ khác chạy: node scripts/app/app.mjs stop'].join('\n'));
}

async function stopRunning() {
  checkDocker();
  if (existsSync(home)) await writeFile(stopFlag, '');
  // A running application notices the flag, ends its servers and stops the database itself.
  for (let tries = 0; tries < 300; tries++) {
    const server = await reserve().catch(() => null);
    if (server) { await new Promise(resolve => server.close(resolve)); break; }
    await delay(200);
  }
  // Stopping needs no password; the file only has to fill the setting in.
  compose(composeEnv('unused'), 'stop');
  await rm(stopFlag, {force: true});
  say('Đã dừng. Dữ liệu được giữ lại cho lần sau.');
}

const command = process.argv[2];
try {
  if (command && command !== 'stop') throw new Problem('Dùng: node scripts/app/app.mjs  hoặc  node scripts/app/app.mjs stop');
  await (command === 'stop' ? stopRunning() : start());
} catch (error) {
  if (error instanceof Problem || error instanceof SchemaError) console.error(error.message);
  else console.error('Có lỗi ngoài dự kiến. Dữ liệu không bị xóa. Chạy lại, nếu vẫn lỗi thì gửi phần dưới cho người hỗ trợ:\n', error);
  process.exitCode = 1;
}
