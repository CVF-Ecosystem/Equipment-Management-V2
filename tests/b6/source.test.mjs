// U03: the sign-in limit by the source of the connection. Sources are simulated by binding to 127.0.0.2, 127.0.0.3, ...
// node --test tests/b6/source.test.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {request} from 'node:http';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {until} from './browser.mjs';
import {accounts, B3, database, destroy, startApp, trial} from './lib.mjs';

const MINUTE = 60_000;
let names, app, db, passwords, passwordsModule;

before(async () => {
  names = await trial('src');
  app = await startApp(names);
  passwords = accounts(names).passwords;
  db = await database(names);
  // The built server modules, with the settings they ask for when loaded. Nothing is connected or listened to.
  Object.assign(process.env, {B3_ENV: 'test', B3_SESSION_MODE: 'identity', B3_PORT: String(names.port), B3_DB_PORT: '1024',
    B3_DB_PASSWORD: 'unused', B3_FILES: join(names.home, 'test', 'files')});
  passwordsModule = createRequire(import.meta.url)(join(B3, 'dist', 'passwords.js'));
}, {timeout: 400_000});

after(async () => {
  await db?.end();
  if (names) await destroy(names, app);
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 180_000}, run);

// One request from the given address.
function send(source, path, {body, token, headers = {}} = {}) {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const data = body && JSON.stringify(body);
    const call = request({host: '127.0.0.1', port: names.port, path: '/' + path, localAddress: source, agent: false,
      method: data ? 'POST' : 'GET', headers: {...(data && {'Content-Type': 'application/json'}),
        ...(token && {Authorization: 'Bearer ' + token}), ...headers}}, response => {
      let text = '';
      response.setEncoding('utf8').on('data', chunk => { text += chunk; });
      response.on('end', () => resolve({status: response.statusCode, ...JSON.parse(text),
        wait: Number(response.headers['retry-after']), ms: performance.now() - started}));
    });
    call.on('error', reject);
    call.end(data);
  });
}

const login = (source, member, password = passwords[member], options = {}) =>
  send(source, 'v2/login', {...options, body: {site: member.startsWith('B-') ? 'B' : 'A', username: member, password}});
const wrong = (source, name, options) => login(source, name, 'sai-mat-khau', options);
let unknown = 0;
const nobody = () => 'ai-do-' + ++unknown;

// Wrong passwords for names not used before, ten at a time.
async function guess(source, count) {
  const results = [];
  while (results.length < count) {
    results.push(...await Promise.all(Array.from({length: Math.min(10, count - results.length)}, () => wrong(source, nobody()))));
  }
  return results;
}

step('the source is the address: IPv4 written as IPv6 is the same, other IPv6 counts by /64', () => {
  const {sourceOf} = passwordsModule;
  for (const address of ['10.1.2.3', '::ffff:10.1.2.3', '::ffff:a01:203', '0:0:0:0:0:ffff:0a01:0203']) {
    assert.equal(sourceOf(address), '10.1.2.3', address);
  }
  const block = sourceOf('2001:db8:1:2::1');
  for (const address of ['2001:db8:1:2:ffff:ffff:ffff:ffff', '2001:0DB8:0001:0002:0000:0000:0000:0009', '2001:db8:1:2:0:0:10.0.0.1']) {
    assert.equal(sourceOf(address), block, address);
  }
  assert.notEqual(sourceOf('2001:db8:1:3::1'), block);
  assert.equal(sourceOf('fe80::1%eth0'), sourceOf('fe80::2'));
  assert.equal(sourceOf('::1'), '0:0:0:0::/64');
  assert.notEqual(sourceOf('::1'), sourceOf('127.0.0.1'));
  for (const address of [undefined, '', 'khong-phai-dia-chi']) assert.equal(sourceOf(address), 'unknown');
});

step('99 are allowed, the 100th blocks for 5 minutes, exactly, and the count starts again', () => {
  const throttle = passwordsModule.createSourceThrottle(10);
  const fail = (count, time) => { for (let i = 0; i < count; i++) throttle.fail('a', time); };
  fail(99, 0);
  assert.equal(throttle.left('a', 0), 0);
  fail(1, 1000);
  assert.equal(throttle.left('a', 1000), 5 * MINUTE);
  // Failures of computations already under way neither extend the block nor count afterwards.
  fail(3, 2 * MINUTE);
  assert.equal(throttle.left('a', 1000 + 5 * MINUTE - 1), 1);
  assert.equal(throttle.left('a', 1000 + 5 * MINUTE), 0);
  fail(99, 1000 + 5 * MINUTE);
  assert.equal(throttle.left('a', 1000 + 5 * MINUTE), 0);
  fail(1, 1000 + 5 * MINUTE);
  assert.equal(throttle.left('a', 1000 + 5 * MINUTE), 5 * MINUTE, 'no longer the second time');
  // Only the last 15 minutes count.
  const other = passwordsModule.createSourceThrottle(10);
  for (let i = 0; i < 99; i++) other.fail('b', 0);
  other.fail('b', 15 * MINUTE);
  assert.equal(other.left('b', 15 * MINUTE), 0);
  for (let i = 0; i < 99; i++) other.fail('c', 0);
  other.fail('c', 15 * MINUTE - 1);
  assert.equal(other.left('c', 15 * MINUTE - 1), 5 * MINUTE);
});

step('at most 10000 sources are remembered; a blocked one stays while there is another to drop', () => {
  const throttle = passwordsModule.createSourceThrottle(10_000);
  for (let i = 0; i < 100; i++) throttle.fail('blocked', 0);
  throttle.fail('old', -15 * MINUTE);
  for (let i = 0; i < 9998; i++) throttle.fail('s' + i, i);
  assert.equal(throttle.keys().length, 10_000);
  throttle.fail('new', 9999);
  assert.ok(!throttle.keys().includes('old'), 'the expired one went first');
  assert.ok(throttle.keys().includes('s0'));
  throttle.fail('newer', 10_000);
  assert.equal(throttle.keys().length, 10_000);
  assert.ok(!throttle.keys().includes('s0') && throttle.keys().includes('blocked'));
  assert.ok(throttle.left('blocked', 10_000) > 0);
});

step('34 places for a source, 136 for the server, 2 at work, and waiting sources take turns', async () => {
  const {admitPasswordWork} = passwordsModule;
  let working = 0, most = 0;
  const order = [];
  const job = source => admitPasswordWork(async () => {
    order.push(source);
    most = Math.max(most, ++working);
    await new Promise(resolve => setImmediate(resolve));
    working--;
  }, source);
  const busy = error => error.status === 429 && error.code === 'BUSY';
  const all = ['a', 'b', 'c', 'd'].flatMap(source => Array.from({length: 40}, () => job(source)));
  const late = job('e');
  await assert.rejects(late, busy);
  const results = await Promise.allSettled(all);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 136);
  assert.ok(results.filter(r => r.status === 'rejected').every(r => busy(r.reason)));
  assert.equal(most, 2);
  // Two of the first source start at once; from then on every waiting source has one turn in each round.
  assert.deepEqual(order.slice(2, 10), ['a', 'b', 'c', 'd', 'a', 'b', 'c', 'd']);
  assert.equal((await job('e'), order.at(-1)), 'e');
  order.length = 0;
  const flood = Array.from({length: 30}, () => job('flood')), quiet = job('quiet');
  await Promise.all([...flood, quiet]);
  assert.ok(order.indexOf('quiet') <= 3, 'a quiet source does not wait behind the flood: ' + order.indexOf('quiet'));
});

step('sign-in holds at most 2 database connections, so a burst leaves the application working', async () => {
  const token = (await login('127.0.0.20', 'A-M')).token;
  const blocker = await database(names), watcher = await database(names);
  try {
    await blocker.query('BEGIN; LOCK TABLE account IN ACCESS EXCLUSIVE MODE');
    const waiting = async () => (await watcher.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock'")).rows[0].n;
    const burst = Array.from({length: 30}, (_, i) => wrong(`127.0.1.${i + 1}`, nobody()));
    await until(async () => await waiting() >= 2, 'two sign-ins to reach the database');
    // Work that needs a connection of its own is answered while the sign-ins wait.
    const answers = await Promise.all(Array.from({length: 12}, () => send('127.0.0.20', 'v1/equipment', {token})));
    assert.deepEqual(answers.map(a => a.status), Array(12).fill(200));
    assert.equal(await waiting(), 2);
    await blocker.query('ROLLBACK');
    assert.deepEqual((await Promise.all(burst)).map(a => a.status), Array(30).fill(401));
  } finally {
    await blocker.end();
    await watcher.end();
  }
});

step('60 at once from one source: others sign in, the person working is not held up, no errors, blocked or not', async () => {
  const flooder = '127.0.0.2';
  const token = (await login('127.0.0.8', 'A-M')).token;
  const seen = [];
  let flooding = true;
  const flood = Array.from({length: 60}, async () => {
    while (flooding) seen.push(await wrong(flooder, nobody()));
  });
  const measure = async () => {
    const people = ['A-NV11', 'A-NV12', 'A-NV13', 'B-M', 'B-NV11'];
    let slowest = 0;
    const [logins] = await Promise.all([
      Promise.all(people.map((member, i) => login(`127.0.0.${3 + i}`, member))),
      (async () => {
        for (let i = 0; i < 10; i++) {
          const answer = await send('127.0.0.8', 'v2/workshop', {token});
          assert.equal(answer.status, 200);
          slowest = Math.max(slowest, answer.ms);
        }
      })(),
    ]);
    assert.deepEqual(logins.map(a => a.status), Array(5).fill(200));
    assert.ok(slowest < 2000, 'the person working waited ' + slowest);
    return {signIn: Math.round(Math.max(...logins.map(a => a.ms))), working: Math.round(slowest)};
  };
  try {
    await until(() => seen.length > 0, 'the flood to be under way');
    const before = await measure();
    assert.equal(seen.some(a => a.code === 'TOO_MANY'), false, 'measured before the block');
    await until(() => seen.some(a => a.code === 'TOO_MANY'), 'the source to be blocked', 60_000);
    const during = await measure();
    console.log('# flood: slowest ms before the block', JSON.stringify(before), 'after', JSON.stringify(during));
  } finally {
    flooding = false;
    await Promise.all(flood);
  }
  assert.deepEqual([...new Set(seen.map(a => a.status))].sort(), [401, 429]);
  assert.ok(seen.filter(a => a.status === 401).length <= 101, 'no more than 101 were computed');
  assert.ok(seen.some(a => a.code === 'BUSY'));
  // No header from the sender changes who the sender is.
  for (const headers of [{'X-Forwarded-For': '10.9.9.9'}, {'X-Real-IP': '10.9.9.9'}, {Forwarded: 'for=10.9.9.9'}]) {
    const answer = await login(flooder, 'A-M', passwords['A-M'], {headers});
    assert.deepEqual([answer.status, answer.code], [429, 'TOO_MANY']);
    assert.equal(answer.retryAfter, answer.wait);
    assert.ok(answer.wait > 0 && answer.wait <= 300);
  }
  assert.equal((await login('127.0.0.9', 'A-M')).status, 200);
});

step('99 then 100, and requests sent together at the limit stay within 101', async () => {
  const source = '127.0.0.10';
  assert.ok((await guess(source, 99)).every(a => a.status === 401));
  const together = await Promise.all(Array.from({length: 30}, () => wrong(source, nobody())));
  const computed = together.filter(a => a.status === 401).length;
  assert.ok(computed >= 1 && computed <= 2, 'computed ' + computed);
  assert.ok(together.filter(a => a.status !== 401).every(a => a.status === 429 && a.code === 'TOO_MANY' && a.wait > 290));
  const sessions = async () => (await db.query('SELECT count(*)::int AS n FROM identity_session')).rows[0].n;
  const count = await sessions();
  const right = await login(source, 'A-M');
  assert.deepEqual([right.status, right.code], [429, 'TOO_MANY']);
  assert.ok(right.ms < 1000);
  assert.equal(await sessions(), count);
});

step('a successful sign-in in between does not clear the count of the source', async () => {
  const source = '127.0.0.11';
  await guess(source, 50);
  assert.equal((await login(source, 'A-M')).status, 200);
  await guess(source, 49);
  assert.equal((await login(source, 'A-M')).status, 200, '99 wrong');
  assert.equal((await wrong(source, nobody())).status, 401);
  assert.equal((await login(source, 'A-M')).code, 'TOO_MANY');
});

step('ten people at one address, each wrong four times and then right, all get in', async () => {
  const results = await Promise.all(Object.keys(passwords).map(async member => {
    for (let i = 0; i < 4; i++) assert.equal((await wrong('127.0.0.12', member)).status, 401);
    return (await login('127.0.0.12', member)).status;
  }));
  assert.deepEqual(results, Array(10).fill(200));
});

step('a signed-in administrator still works and resets a password while that address is blocked; the longer wait is told', async () => {
  const source = '127.0.0.13';
  const admin = (await login(source, 'A-D')).token;
  for (let i = 0; i < 5; i++) assert.equal((await wrong('127.0.0.14', 'bi-khoa-ten')).status, 401);
  assert.equal((await wrong('127.0.0.14', 'bi-khoa-ten')).wait, 60);
  await guess(source, 100);
  assert.equal((await login(source, 'A-D')).code, 'TOO_MANY');
  assert.ok((await wrong(source, 'bi-khoa-ten')).wait > 60, 'the longer of the two');
  assert.equal((await send(source, 'v2/accounts', {token: admin})).status, 200);
  const reset = await send(source, 'v2/accounts/A-NV14/password', {token: admin, body: {password: 'mat-khau-moi-14'}});
  assert.equal(reset.status, 200);
  assert.equal((await login('127.0.0.15', 'A-NV14', 'mat-khau-moi-14')).status, 200);
  // No address is written to the log.
  assert.equal((await readFile(join(names.home, 'api.log'), 'utf8')).includes('127.0.'), false);
});
