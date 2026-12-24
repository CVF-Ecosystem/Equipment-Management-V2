// U02: what a restore brings back, what it keeps, and what it refuses without touching anything.
// Shared by the restore*.test.mjs files. Each file is its own process with its own trial machine, so they can run together.
import assert from 'node:assert/strict';
import {randomBytes, scryptSync} from 'node:crypto';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {accounts, addPhoto, folderFiles, folderOf, listing, offline, ok, photoDigests, keptFolders, sha,
  tables} from './data.mjs';
import {destroy, startApp, stopApp, trial} from './lib.mjs';
import {call, sample, signIn} from './trial_app.mjs';

export let names, scratch, seeded, copyA, stateA, settingsA, stateB;
let app, oldSession;
// An application a step has opened, closed at the end if the step fails.
export const opened = value => { app = value; };

export const settingsText = machine => readFile(join(machine.home, 'app.json'), 'utf8');

// Everything a restore that is refused must leave as it was.
export async function everything(machine) {
  const inside = await offline(machine, async db => ({tables: await tables(db),
    databases: (await db.query('SELECT datname FROM pg_database ORDER BY 1')).rows.map(row => row.datname)}));
  return {...inside, photos: await photoDigests(await folderFiles(machine)), settings: await settingsText(machine),
    kept: await keptFolders(machine), unfinished: (await listing(machine.home)).filter(name => name.startsWith('khoi-phuc'))};
}

// The photos the database mentions are in place with their digests.
export async function photosMatch(machine, db) {
  const found = await photoDigests(await folderFiles(machine));
  for (const {id, digest} of (await db.query('SELECT id, digest FROM photo')).rows) {
    assert.equal(found[id + '.png'] ?? found[id + '.jpg'], digest, id);
  }
}

export async function isStateA(machine) {
  await offline(machine, async db => {
    assert.deepEqual(await tables(db), stateA);
    assert.equal((await db.query('SELECT 1 FROM identity_session WHERE revoked_ms IS NULL')).rowCount, 0);
    await photosMatch(machine, db);
  });
}

export async function opensWithCopy(machine) {
  const started = await startApp(machine);
  try {
    assert.equal((await call(machine, 'v2/session', {token: oldSession})).status, 401);
    await signIn(machine, 'A-M', settingsA.passwords['A-M']);
    const operator = await signIn(machine, 'A-NV11', settingsA.passwords['A-NV11']);
    const picture = await call(machine, 'v2/photos/' + seeded.camera, {token: operator});
    assert.equal(picture.status, 200);
    assert.equal(sha(Buffer.from(await picture.arrayBuffer())), (await photoDigests(await folderFiles(machine)))[seeded.camera + '.jpg']);
  } finally {
    await stopApp(machine, started);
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

export const step = (name, run) => test(name, {timeout: 400_000}, run);
