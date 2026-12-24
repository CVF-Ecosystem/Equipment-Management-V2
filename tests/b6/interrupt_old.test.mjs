// U02: a restore ended at exact steps leaves the old data or the new one, never a mixture, and the next use settles it.
// node --test tests/b6/interrupt_old.test.mjs
import assert from 'node:assert/strict';
import {cli, running} from './data.mjs';
import {copy, expectAfter, fromOld, names, step} from './interrupt_lib.mjs';

step('stopped or failing inside the command: the same rule, before the switch', async () => {
  for (const [at, wanted, code, message] of [
    ['restore:copied=full', 'old', 1, /hết chỗ[\s\S]*không thay đổi/],
    ['restore:loaded=interrupt', 'old', 1, /Đã dừng theo yêu cầu/],
    ['restore:ready=fail', 'old', 1, /không thay đổi/],
    ['restore:ready=interrupt', 'old', 1, /Đã dừng theo yêu cầu/],
  ]) {
    const before = await fromOld();
    const result = await cli(names, ['restore', copy], {env: {APP_TEST_POINT: at}});
    assert.equal(result.code, code, at + '\n' + result.text);
    assert.match(result.text, message, at);
    assert.equal(running(names), false, at);
    await expectAfter(wanted, before);
  }
});
