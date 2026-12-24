// Where the application lives on this machine, and what its commands share.
import {spawnSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {existsSync, realpathSync} from 'node:fs';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {connect, createServer} from 'node:net';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {password, PEOPLE} from './sample.mjs';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = realpathSync(join(HERE, '..', '..'));
export const B3 = join(ROOT, 'platform', 'b3');
// The tests run their own copy under other names. The person using the application keeps the defaults.
export const project = process.env.APP_PROJECT || 'v2app';
export const run = process.env.APP_RUN || 'a00000000001';
export const port = Number(process.env.APP_PORT || 8480);
export const home = join(B3, '.runtime', run);
export const files = join(home, 'test', 'files');
export const secrets = join(home, 'app.json');
export const address = `http://127.0.0.1:${port}/`;

export class Problem extends Error {}
export const say = text => console.log(text);

export function checkNames() {
  if (!/^[a-z0-9][a-z0-9_-]{0,50}$/.test(project) || !/^[a-f0-9]{12}$/.test(run)
      || !(port >= 1024 && port <= 65535)) throw new Problem('APP_PROJECT, APP_RUN hoặc APP_PORT không hợp lệ.');
}

export function checkPackages() {
  const needed = [...['typescript', 'vite', 'pg', 'react', '@nestjs/core'].map(name => join(B3, 'node_modules', name)),
    ...['jsqr', 'qrcode-generator'].map(name => join(B3, 'web', 'qr', 'node_modules', name))];
  if (needed.every(path => existsSync(join(path, 'package.json')))) return;
  throw new Problem('Thiếu thư viện. Chạy hai lệnh này một lần (cần mạng), rồi chạy lại:\n'
    + '  npm ci --prefix platform/b3\n  npm ci --prefix platform/b3/web/qr');
}

export function docker(args, options = {}) {
  return spawnSync('docker', args, {encoding: 'utf8', windowsHide: true, ...options});
}

export function checkDocker() {
  const version = docker(['version', '--format', '{{.Server.Version}}']);
  if (version.error) throw new Problem('Máy chưa có Docker. Hãy cài Docker Desktop rồi chạy lại.');
  if (version.status) throw new Problem('Docker chưa chạy. Mở Docker Desktop, đợi báo đã sẵn sàng rồi chạy lại.');
  const context = docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
  const hosts = [process.env.DOCKER_HOST, context.stdout?.trim()].filter(Boolean);
  if (hosts.some(host => !/^(npipe|unix):\/\//.test(host))) {
    throw new Problem('Ứng dụng chỉ chạy với Docker trên chính máy này.');
  }
}

export function composeEnv(dbPassword) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(B3_|B5_|PG|COMPOSE_)/.test(name)));
  return {...env, B3_ENV: 'test', B3_DB_PASSWORD: dbPassword};
}

export const composeArgs = (...args) => ['compose', '--project-name', project, '--file', join(B3, 'compose.yaml'), ...args];

export function compose(env, ...args) {
  const result = docker(composeArgs(...args), {env});
  if (result.status !== 0) throw new Problem('Docker không làm được việc này:\n' + (result.stderr || '').slice(-1500));
  return result.stdout.trim();
}

export const databasePort = env => Number(compose(env, 'port', 'db', '5432').split(':').at(-1));

export function volumeExists() {
  const volume = docker(['volume', 'ls', '--quiet', '--filter', `name=^${project}_pg$`]);
  if (volume.status !== 0) throw new Problem('Docker chưa trả lời. Mở lại Docker Desktop rồi chạy lại.');
  return !!volume.stdout.trim();
}

export const portTaken = () => new Problem(`Cổng ${port} đang được dùng. Nếu ứng dụng đã mở ở cửa sổ khác, `
  + `cứ dùng tại ${address}. Muốn dừng: node scripts/app/app.mjs stop. Nếu không phải, hãy tắt chương trình đang dùng cổng này.`);

// Keeps the port while the data or the application is prepared, so nobody opens the application meanwhile.
export function reserve() {
  return new Promise((resolve, reject) => {
    const server = createServer(socket => socket.destroy());
    server.once('error', () => reject(portTaken()));
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

// A name only one process can hold, so one command at a time looks after the data of this folder.
// The system frees it when the process ends, however it ends.
const lockId = 'v2-' + createHash('sha256').update(process.platform === 'win32' ? home.toLowerCase() : home)
  .digest('hex').slice(0, 24);
const lockPath = process.platform === 'win32' ? '\\\\.\\pipe\\' + lockId : '\0' + lockId;

// Returns null when another process holds it. Visitors are told the holder's kind, and idle() waits
// until the last one has left.
export function claim(kind) {
  return new Promise((resolve, reject) => {
    const visitors = new Set();
    let empty;
    const server = createServer(socket => {
      visitors.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => { visitors.delete(socket); if (!visitors.size) empty?.(); });
      socket.resume();
      socket.write(kind);
    });
    server.once('error', error => error.code === 'EADDRINUSE' ? resolve(null) : reject(error));
    server.listen(lockPath, () => resolve({
      busy: () => visitors.size > 0,
      idle: () => new Promise(done => { if (visitors.size) empty = done; else done(); }),
      release() {
        for (const socket of visitors) socket.destroy();
        server.close();
      },
    }));
  });
}

// Who holds the name, or null. The holder is kept waiting until leave().
export function visit() {
  return new Promise(resolve => {
    const socket = connect(lockPath);
    socket.on('error', () => resolve(null));
    socket.on('close', () => resolve(null));
    socket.once('data', data => resolve({kind: String(data), leave: () => socket.destroy()}));
  });
}

export async function holder() {
  const found = await visit();
  found?.leave();
  return found?.kind;
}

const WORK = {backup: 'sao lưu dữ liệu', restore: 'khôi phục dữ liệu', stop: 'dừng ứng dụng'};
export const working = kind => new Problem(`Đang ${WORK[kind] ?? 'làm việc với dữ liệu'} ở cửa sổ khác. Đợi lệnh đó xong rồi chạy lại.`);

// The form of app.json: the database password and the passwords of the sample accounts.
export function isSettings(value) {
  return !!value && typeof value === 'object' && Object.keys(value).sort().join() === 'dbPassword,passwords'
    && typeof value.dbPassword === 'string' && value.dbPassword.length > 0 && value.dbPassword.length <= 200
    && !!value.passwords && typeof value.passwords === 'object' && !Array.isArray(value.passwords)
    && Object.values(value.passwords).every(item => typeof item === 'string');
}

export const newDatabasePassword = () => randomBytes(24).toString('hex');

export async function saved() {
  try { return JSON.parse(await readFile(secrets, 'utf8')); }
  catch { throw new Problem(`Tệp mật khẩu ${secrets} bị hỏng. Hãy lấy lại bản lưu của tệp này. Ứng dụng không tự xóa dữ liệu.`); }
}

export async function createSettings() {
  const value = {dbPassword: newDatabasePassword(),
    passwords: Object.fromEntries(PEOPLE.map(([, member]) => [member, password()]))};
  // Put in place whole, so an interrupted first start never leaves half a file.
  await mkdir(home, {recursive: true});
  await writeFile(secrets + '.moi', JSON.stringify(value, null, 2), {mode: 0o600});
  await rename(secrets + '.moi', secrets);
  return value;
}
