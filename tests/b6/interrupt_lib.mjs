// U02: a restore ended at exact steps leaves the old data or the new one, never a mixture, and the next use settles it.
// Shared by the interrupt*.test.mjs files. Each file is its own process with its own trial machine, so they can run together.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';
import {folderFiles, keptFolders, look, ok, twoStates} from './data.mjs';
import {destroy} from './lib.mjs';

export let names, copy, third, states, scratch;
let app;
// An application a step has opened, closed at the end if the step fails.
export const opened = value => { app = value; };

before(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'v2b6-ngat-'));
  ({names, copy, third, states} = await twoStates(scratch, 'cut'));
}, {timeout: 300_000});

after(async () => {
  if (names) await destroy(names, app);
  if (scratch) await rm(scratch, {recursive: true, force: true});
}, {timeout: 120_000});

export const step = (name, run) => test(name, {timeout: 600_000}, run);

// The new data must bring the picture the old data does not have.
export const fromOld = async () => {
  await rm(join(await folderFiles(names), third), {force: true});
  return keptFolders(names);
};

// Takes the machine back to the old data from what the restore kept.
async function goBack(before) {
  const [added, ...more] = (await keptFolders(names)).filter(name => !before.includes(name));
  assert.ok(added && !more.length, 'one kept folder was added');
  await ok(names, ['restore', join(names.home, added)]);
}

export async function expectAfter(wanted, before, message) {
  const {state, text} = await look(names, states, scratch);
  assert.equal(state, wanted);
  if (message) assert.match(text, message);
  if (state === 'new') {
    assert.equal(existsSync(join(await folderFiles(names), third)), true);
    await goBack(before);
  } else assert.deepEqual(await keptFolders(names), before, 'nothing was kept for a switch that did not happen');
}
