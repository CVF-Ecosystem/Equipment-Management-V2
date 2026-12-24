// U02: a restore ended at exact steps leaves the old data or the new one, never a mixture, and the next use settles it.
// node --test tests/b6/interrupt.test.mjs
import {held} from './data.mjs';
import {copy, expectAfter, fromOld, names, scratch, step} from './interrupt_lib.mjs';

step('killed before the switch: the old data', async () => {
  for (const point of ['restore:copied', 'restore:loaded', 'restore:ready']) {
    const before = await fromOld();
    const restore = await held(names, ['restore', copy], point, scratch);
    await restore.kill();
    await expectAfter('old', before, /bị ngắt trước khi chuyển: đã bỏ phần dở/);
  }
});

step('killed after the switch: the new data, finished by the next use', async () => {
  for (const point of ['restore:switched', 'restore:photos', 'restore:settings']) {
    const before = await fromOld();
    const restore = await held(names, ['restore', copy], point, scratch);
    await restore.kill();
    await expectAfter('new', before, /bị ngắt sau khi đã chuyển: đã làm nốt/);
  }
});
