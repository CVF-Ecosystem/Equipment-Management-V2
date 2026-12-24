// Starts and removes a throwaway copy of the application, under names no real use has.
import {spawn, spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync, readFileSync, realpathSync} from 'node:fs';
import {rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {until} from './browser.mjs';

export const ROOT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
export const B3 = join(ROOT, 'platform', 'b3');
const CLI = join(ROOT, 'scripts', 'app', 'app.mjs');
export const {Client} = createRequire(join(B3, 'package.json'))('pg');

export function freePort() {
  return new Promise(resolve => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });
}

export async function trial(tag) {
  const run = randomBytes(6).toString('hex');
  const port = await freePort();
  return {project: `v2b3${run}${tag}`, run, port, home: join(B3, '.runtime', run), base: `http://127.0.0.1:${port}/`};
}

export const appEnv = names => ({...process.env, APP_PROJECT: names.project, APP_RUN: names.run, APP_PORT: String(names.port)});

export function launch(names, {args = [], env = {}, script = CLI} = {}) {
  const child = spawn(process.execPath, [script, ...args],
    {env: {...appEnv(names), ...env}, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const exited = new Promise(resolve => child.once('close', resolve));
  return {child, exited, text: () => output};
}

export async function startApp(names) {
  const app = launch(names);
  let code;
  app.exited.then(value => { code = value ?? -1; });
  await until(() => app.text().includes('Dừng: bấm') || code !== undefined, 'the application to start', 240_000);
  if (code !== undefined) throw new Error('The application did not start:\n' + app.text());
  return app;
}

export async function stopApp(names, app) {
  const stop = launch(names, {args: ['stop']});
  if (await stop.exited !== 0) throw new Error('stop failed:\n' + stop.text());
  const code = await app.exited;
  if (code !== 0) throw new Error(`The application ended with ${code}:\n` + app.text());
  return stop.text();
}

export const accounts = names => JSON.parse(readFileSync(join(names.home, 'app.json'), 'utf8'));

export function compose(names, ...args) {
  const password = existsSync(join(names.home, 'app.json')) ? accounts(names).dbPassword : 'unused';
  const result = spawnSync('docker', ['compose', '--project-name', names.project, '--file', join(B3, 'compose.yaml'), ...args],
    {encoding: 'utf8', windowsHide: true, env: {...process.env, B3_ENV: 'test', B3_DB_PASSWORD: password}});
  if (result.status !== 0) throw new Error('docker compose ' + args.join(' ') + ': ' + result.stderr);
  return result.stdout.trim();
}

export async function database(names, password = accounts(names).dbPassword) {
  const port = Number(compose(names, 'port', 'db', '5432').split(':').at(-1));
  const client = new Client({host: '127.0.0.1', port, user: 'b3', database: 'b3_test', password});
  await client.connect();
  // A database stopped underneath an open connection must not hide the failure that came first.
  client.on('error', () => {});
  return client;
}

// Removes only what this trial created.
export async function destroy(names, app) {
  if (app && app.child.exitCode === null) {
    const stop = launch(names, {args: ['stop']});
    await stop.exited;
    const force = setTimeout(() => app.child.kill(), 30_000);
    await app.exited;
    clearTimeout(force);
  }
  compose(names, 'down', '--volumes', '--remove-orphans');
  await rm(names.home, {recursive: true, force: true, maxRetries: 20, retryDelay: 200});
}
