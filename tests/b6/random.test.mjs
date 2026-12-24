// U02: restores killed at random moments, and interruptions on a machine that has no data yet.
// node --test tests/b6/random.test.mjs
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {folderFiles, hasVolume, held, keptFolders, look, ok, twoStates} from './data.mjs';
import {destroy, launch, startApp, stopApp, trial} from './lib.mjs';

let names, copy, third, states, scratch;

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'v2b6-ngau-'));
  ({names, copy, third, states} = await twoStates(scratch, 'rnd'));
}, {timeout: 300_000});

after(async () => {
  if (names) await destroy(names);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 600_000}, run);

// Kills the command after a random part of the given time, unless it has ended by then.
async function killedAt(machine, length) {
  const run = launch(machine, {args: ['restore', copy]});
  const wait = Math.random() * length;
  const timer = setTimeout(() => run.child.kill('SIGKILL'), wait);
  const code = await run.exited;
  clearTimeout(timer);
  return {code, wait: Math.round(wait), text: run.text()};
}

step('killed at random moments: always the old data or the new one', async t => {
  let start = Date.now();
  let before = await keptFolders(names);
  const goBack = async () => {
    const [added] = (await keptFolders(names)).filter(name => !before.includes(name));
    await ok(names, ['restore', join(names.home, added)]);
  };
  await ok(names, ['restore', copy]);
  const length = Date.now() - start;
  await goBack();
  for (let i = 0; i < 8; i++) {
    await rm(join(await folderFiles(names), third), {force: true});
    before = await keptFolders(names);
    const {wait} = await killedAt(names, length);
    const {state} = await look(names, states, scratch);
    t.diagnostic(`killed after ${wait} of ${length} ms: ${state}`);
    if (state === 'new') await goBack();
  }
});

step('on a machine without data, the restore can simply be run again', async () => {
  const empty = await trial('raw');
  const only = {new: states.new};
  try {
    for (const point of ['restore:loaded', 'restore:ready']) {
      const restore = await held(empty, ['restore', copy], point, scratch);
      await restore.kill();
      assert.equal(hasVolume(empty), true);
      await ok(empty, ['restore', copy]);
      assert.equal((await look(empty, only, scratch)).state, 'new', point);
      await destroy(empty);
    }
    // Early kills: while the database of the machine is being made for the first time.
    for (let i = 0; i < 3; i++) {
      await killedAt(empty, 9000);
      await ok(empty, ['restore', copy]);
      assert.equal((await look(empty, only, scratch)).state, 'new');
      await destroy(empty);
    }
  } finally {
    await destroy(empty);
  }
});

step('on a machine without data, killed after the switch, opening the application finishes it', async () => {
  const empty = await trial('new');
  let app;
  try {
    const restore = await held(empty, ['restore', copy], 'restore:switched', scratch);
    await restore.kill();
    app = await startApp(empty);
    assert.match(app.text(), /đã làm nốt/);
    await stopApp(empty, app);
    assert.equal((await look(empty, {new: states.new}, scratch)).state, 'new');
  } finally {
    await destroy(empty, app);
  }
});
