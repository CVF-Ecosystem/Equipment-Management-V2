import assert from 'node:assert/strict';
import test from 'node:test';
import { Periods } from '../../platform/b7/periods.mts';

const scope = { site: 'A', asset: '001' };
const manager = { id: 'M', site: 'A', role: 'manager', active: true };
const facts = { monthlyDue: '2027-01-31', monthlyAlert: true, overhaul: { due: '2028-01-31', completed: null } };
const day = n => `2027-01-${String(n).padStart(2, '0')}`;
const now = Date.parse(day(12) + 'T09:00:00+07:00');
const reading = (id, d, value, time = '06:05:00', extra = {}) => ({
  ...scope, id, value, at: `${day(d)}T${time}+07:00`, valid: true, ...extra,
});
const first = reading('R125', 1, '125.000');
const decrease = reading('R4', 2, '4.000');
const anchor = reading('R6', 3, '6.000');
const next = reading('R9', 4, '9.000');
const second = reading('R1', 5, '1.000');
const view = model => model.view(manager);
const range = (model, from, through = from) => model.view(manager, { from: day(from), through: day(through) });
const current = (model, d) => range(model, d).rows[0];
const lock = (model, d) => ({ day: day(d), expectedRevision: current(model, d).revision, key: 'lock-' + d });
const proposal = (model, d) => view(model).proposals.find(item => item.state === 'PENDING' && item.day === day(d));
const decide = (p, action = 'APPROVE') => ({ proposal: p.id, expectedRevision: p.revision, key: p.id, action, reason: 'Đối chiếu' });
const confirmation = (model, more = {}) => {
  const issue = view(model).meterIssue;
  return { issue: issue.id, expectedRevision: issue.revision, current: '6.000', elapsed: '7.000', reason: 'Thay đồng hồ', key: 'M1', ...more };
};
const resolve = (model, selectedId, key) => {
  const issue = view(model).issues.find(item => item.state === 'OPEN');
  return model.resolve(manager, { issue: issue.id, expectedRevision: issue.revision, key, reason: 'Đối chiếu',
    ...(selectedId ? { action: 'SELECT', selectedId } : { action: 'EXCLUDE_ALL' }) }, now);
};
function add(model, ...rows) {
  for (const item of rows) assert.equal(model.receive(item).status, 'ACCEPTED');
}
function loaded(...rows) {
  const model = new Periods(scope, facts);
  add(model, ...rows);
  return model;
}
function accepted(model) {
  const request = confirmation(model);
  assert.equal(model.confirm(manager, request, now).status, 'CONFIRMED');
  return request;
}

test('periods consumes confirmed meter baseline once, permits new 3-hour lock and keeps second reset separate', () => {
  const model = loaded(first, decrease, anchor);
  assert.deepEqual(view(model).rows.map(item => item.reason), ['MISSING_START', 'DECREASE', 'DECREASE']);
  assert.equal(model.lock(manager, lock(model, 3), now).status, 'BLOCKED');
  const original = view(model).rows;
  const request = accepted(model);
  assert.deepEqual(view(model).rows, original);
  assert.deepEqual(view(model).maintenance, facts);
  add(model, next);
  assert.equal(current(model, 4).start.id, 'R6');
  assert.equal(range(model, 4).verifiedTotal, '3.000');
  assert.equal(view(model).verifiedTotal, null);
  assert.equal(model.lock(manager, lock(model, 4), now).status, 'SAVED');
  const closed = current(model, 4);
  add(model, second);
  assert.equal(current(model, 5).reason, 'DECREASE');
  assert.equal(model.confirm(manager, request, now).status, 'REPLAY');
  assert.equal(current(model, 5).hours, null);
  assert.equal(model.confirm(manager, confirmation(model, { key: 'M2', current: '1.000', elapsed: '2.000' }), now).status, 'CONFIRMED');
  add(model, reading('R2', 6, '2.000'));
  assert.equal(range(model, 6).verifiedTotal, '1.000');
  assert.deepEqual(view(model).meterDecisions.map(record => [record.elapsed, record.current]), [['7.000', '6.000'], ['2.000', '1.000']]);
  assert.deepEqual(current(model, 4), closed);
  assert.deepEqual(view(model).maintenance, facts);
});

test('periods warning after confirmation follows exactly 25.000 versus 25.001', () => {
  for (const [value, hours, over] of [['31.000', '25.000', false], ['31.001', '25.001', true]]) {
    const model = loaded(first, decrease, anchor);
    accepted(model);
    add(model, reading('limit', 4, value));
    assert.equal(range(model, 4).verifiedTotal, hours);
    assert.equal(current(model, 4).over25, over);
  }
});

test('periods authorization, validation, exact replay and staged failure use one read/write boundary', () => {
  const model = loaded(first, decrease, anchor);
  const request = confirmation(model);
  const before = view(model);
  for (const session of [{ ...manager, role: 'operator' }, { ...manager, active: false }, { ...manager, site: 'B' }]) {
    assert.deepEqual(model.confirm(session, request, now), { status: 'DENIED' });
  }
  for (const change of [{ elapsed: '-7.000' }, { elapsed: '7.0001' }, { current: '6.00' }, { current: '5.000' },
    { reason: ' ' }, { anchor: 'forged' }]) {
    assert.equal(model.confirm(manager, { ...request, ...change }, now).status, 'INVALID');
  }
  assert.equal(model.confirm(manager, { ...request, expectedRevision: request.expectedRevision - 1 }, now).status, 'STALE');
  assert.equal(model.confirm(manager, request, Date.parse(first.at)).status, 'INVALID');
  assert.equal(model.confirm(manager, request, now, 'before-commit').status, 'FAILED');
  assert.deepEqual(view(model), before);
  const result = model.confirm(manager, request, now);
  const after = view(model);
  assert.equal(model.confirm({ ...manager, active: false }, request, now).status, 'DENIED');
  assert.deepEqual(model.confirm(manager, request, now + 1), { status: 'REPLAY', decision: result.decision });
  assert.equal(model.confirm(manager, { ...request, elapsed: '8.000' }, now).status, 'KEY_REUSED');
  result.decision.elapsed = '999.000';
  const exposed = view(model);
  exposed.maintenance.monthlyDue = 'forged';
  exposed.meterDecisions[0].anchor = 'forged';
  assert.deepEqual(view(model), after);
});

test('periods conflicts block confirmation in either order and verified selection keeps replacement flag', () => {
  const flagged = { ...anchor, replaced: true };
  const rival = reading('RV', 3, '5.000');
  for (const rows of [[flagged, rival], [rival, flagged]]) {
    const model = loaded(first, decrease, ...rows);
    const request = confirmation(model);
    assert.equal(model.confirm(manager, request, now).status, 'CONFLICT');
    assert.equal(resolve(model, 'RV', 'R1').status, 'RESOLVED');
    assert.equal(view(model).meterIssue.reason, 'DECREASE');
    assert.equal(current(model, 3).reason, 'REPLACED');
    assert.equal(model.confirm(manager, request, now).status, 'STALE');
    assert.equal(model.confirm(manager, confirmation(model, { current: '5.000' }), now).status, 'CONFIRMED');
    add(model, next);
    assert.equal(range(model, 4).verifiedTotal, '4.000');
    assert.equal(current(model, 4).start.id, 'RV');
  }
});

test('periods newly conflicting point at confirmed anchor and EXCLUDE_ALL cannot silently change the baseline', () => {
  const model = loaded(first, decrease, anchor);
  const request = accepted(model);
  add(model, next);
  const closed = model.lock(manager, lock(model, 4), now).event.after[0];
  add(model, reading('competing', 3, '5.000'));
  assert.deepEqual(current(model, 4), closed);
  assert.equal(range(model, 4).verifiedTotal, null);
  assert.equal(model.decide(manager, decide(proposal(model, 4)), now).status, 'BLOCKED');
  assert.equal(resolve(model, undefined, 'exclude').status, 'RESOLVED');
  assert.equal(range(model, 4).verifiedTotal, null);
  assert.equal(view(model).meterIssue.reason, 'REPLACED');
  assert.equal(model.confirm(manager, request, now).status, 'REPLAY');
  assert.deepEqual(current(model, 4), closed);
  assert.equal(view(model).meterDecisions.length, 1);
  assert.equal(model.confirm(manager, confirmation(model, { key: 'new', current: '9.000' }), now).status, 'CONFIRMED');
  add(model, reading('post-reconfirm', 5, '10.000'));
  assert.equal(range(model, 5).verifiedTotal, '1.000');
  assert.deepEqual(current(model, 4), closed);
});

test('periods exact anchor late same-value flag requires another confirmation and earlier rows enter history queue', () => {
  const model = loaded(first, decrease, anchor);
  accepted(model);
  const old = view(model);
  const historical = reading('earlier', 2, '3.000');
  assert.equal(model.receive(historical, 'before-commit').status, 'FAILED');
  assert.deepEqual(view(model), old);
  assert.equal(model.receive(historical).status, 'HISTORICAL');
  historical.value = '99.000';
  assert.equal(view(model).historicalReadings[0].value, '3.000');
  assert.deepEqual(view(model).rows, old.rows);
  assert.deepEqual(view(model).meterDecisions, old.meterDecisions);
  assert.equal(model.receive(historical).status, 'INVALID');
  add(model, { ...anchor, id: 'AA-same-value' }, next);
  assert.equal(current(model, 4).start.id, anchor.id);
  assert.equal(range(model, 4).verifiedTotal, '3.000');
  add(model, { ...anchor, id: 'marker', replaced: true });
  assert.equal(current(model, 4).reason, 'REPLACED');
  assert.equal(range(model, 4).verifiedTotal, null);
});

test('periods reconfirms the same anchor once without creating duplicate days or suppressing later flags', () => {
  const model = loaded(first, decrease, anchor);
  accepted(model);
  const originalRows = view(model).rows;
  add(model, { ...anchor, id: 'new-flag', replaced: true });
  assert.equal(view(model).meterIssue.reason, 'REPLACED');
  const request = confirmation(model, { key: 'same-anchor-new-confirmation' });
  assert.equal(model.confirm(manager, request, now).status, 'CONFIRMED');
  assert.equal(model.confirm(manager, request, now).status, 'REPLAY');
  assert.deepEqual(view(model).rows, originalRows);
  add(model, next);
  assert.equal(range(model, 4).verifiedTotal, '3.000');
  add(model, { ...anchor, id: 'another-flag', replaced: true });
  assert.equal(range(model, 4).verifiedTotal, null);
  assert.equal(view(model).meterIssue.reason, 'REPLACED');
});

test('periods late points after confirmation only propose updates to closed periods and keep unrelated totals', () => {
  for (const action of ['APPROVE', 'REJECT']) {
    const model = loaded(first, decrease, anchor);
    accepted(model);
    add(model, reading('R10', 5, '10.000'), reading('R12', 6, '12.000'), reading('R14', 7, '14.000'));
    const closed = model.lock(manager, lock(model, 5), now).event.after[0];
    add(model, next);
    const stale = proposal(model, 5);
    add(model, reading('R8', 4, '8.000', '06:04:00'));
    assert.deepEqual(current(model, 5), closed);
    assert.equal(model.decide(manager, decide(stale), now).status, 'STALE');
    const request = decide(proposal(model, 5), action);
    const outcome = model.decide(manager, request, now);
    assert.equal(outcome.status, 'SAVED');
    assert.equal(model.decide(manager, request, now).status, 'REPLAY');
    assert.equal(range(model, 7).verifiedTotal, '2.000');
    assert.equal(range(model, 4, 5).verifiedTotal, '4.000');
    assert.equal(current(model, 5).hours, action === 'APPROVE' ? '2.000' : '4.000');
    assert.equal(view(model).meterDecisions[0].elapsed, '7.000');
    assert.deepEqual(view(model).maintenance, facts);
  }
});
