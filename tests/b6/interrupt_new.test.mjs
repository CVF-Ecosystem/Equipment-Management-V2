// U02: a restore ended at exact steps leaves the old data or the new one, never a mixture, and the next use settles it.
// node --test tests/b6/interrupt_new.test.mjs
import assert from 'node:assert/strict';
import {cli, running} from './data.mjs';
import {copy, expectAfter, fromOld, names, step} from './interrupt_lib.mjs';

step('stopped or failing inside the command: the same rule, after the switch', async () => {
  for (const [at, wanted, code, message] of [
    ['restore:switched=interrupt', 'new', 0, /Đã khôi phục dữ liệu/],
    ['restore:switched=fail', 'new', 0, /Đã khôi phục dữ liệu/],
    ['restore:photos=fail', 'new', 1, /Đã chuyển sang dữ liệu mới nhưng chưa làm xong/],
    ['restore:settings=full', 'new', 1, /Đã chuyển sang dữ liệu mới nhưng chưa làm xong/],
  ]) {
    const before = await fromOld();
    const result = await cli(names, ['restore', copy], {env: {APP_TEST_POINT: at}});
    assert.equal(result.code, code, at + '\n' + result.text);
    assert.match(result.text, message, at);
    assert.equal(running(names), false, at);
    await expectAfter(wanted, before);
  }
});
