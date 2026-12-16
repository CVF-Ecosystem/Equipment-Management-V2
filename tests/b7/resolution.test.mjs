import assert from 'node:assert/strict';
import test from 'node:test';
import { Periods } from '../../platform/b7/periods.mts';
import { Conflicts } from '../../platform/b7/conflicts.mts';
import api from '../../docs/specs/B7_CHECKLIST_API.json' with { type: 'json' };

const scope = { site: 'A', asset: '001' };
const manager = { id: 'M', site: 'A', role: 'manager', active: true };
const now = Date.parse('2027-01-07T09:00:00+07:00');
const day = n => `2027-01-0${n}`;
const reading = (id, date, value, at = '06:05:00') => ({ ...scope, id, at: `${day(date)}T${at}+07:00`, value, valid: true });
const first = reading('R90', 1, '90.000');
const a = reading('A', 2, '100.000');
const b = reading('B', 2, '101.000');
const c = reading('C', 2, '103.000', '06:05:01');
const last = reading('R115', 3, '115.000');
const later = reading('R121', 4, '121.000');
const read = model => model.view(manager);
const pending = (model, n) => read(model).proposals.find(item => item.state === 'PENDING' && item.day === day(n));
const amounts = rows => rows.filter(row => row.start !== null).map(row => row.hours);

function add(model, ...rows) {
  for (const row of rows) assert.equal(model.receive(row).status, 'ACCEPTED');
}

function modelWith(...rows) {
  const model = new Periods(scope);
  add(model, ...rows);
  return model;
}

const lock = (model, n, key = 'L' + n) => ({
  day: day(n), key, expectedRevision: read(model).rows.find(row => row.day === day(n)).revision,
});
const decision = (item, action = 'APPROVE', key = item.id) =>
  ({ proposal: item.id, expectedRevision: item.revision, key, action, reason: 'Đối chiếu' });
const resolution = (model, choice = 'SELECT', key = 'C1', n = 2) => {
  const issue = read(model).issues.find(item => item.day === day(n));
  return { issue: issue.id, expectedRevision: issue.revision, action: choice, key, reason: 'Đối chiếu',
    ...(choice === 'SELECT' && { selectedId: 'B' }) };
};

test('resolution SELECT replaces only the open calculations in either arrival order', () => {
  for (const readings of [[a, b], [b, a]]) {
    const model = modelWith(first, last, ...readings);
    assert.equal(read(model).verifiedTotal, null);
    assert.equal(model.lock(manager, lock(model, 2), now).status, 'BLOCKED');
    const request = resolution(model);
    const accepted = model.resolve(manager, request, now);
    assert.equal(accepted.status, 'RESOLVED');
    assert.equal(accepted.decision.hours, '11.000');
    const state = read(model);
    assert.deepEqual(amounts(state.rows), ['11.000', '14.000']);
    assert.equal(state.verifiedTotal, '25.000');
    assert.equal(state.rows.filter(row => row.state === 'OPEN').length, 3);
    assert.deepEqual(state.conflictHistory, [accepted.decision]);
    assert.ok(state.history.some(row => row.day === day(3) && row.hours === '25.000'));
    assert.deepEqual(model.resolve(manager, request, now + 1), { status: 'REPLAY', decision: accepted.decision });
    assert.deepEqual(read(model), state);
  }
});

test('resolution turns blocked closed split into separate approve and reject branches', () => {
  for (const [order, action] of [[[a, b], 'APPROVE'], [[b, a], 'REJECT']]) {
    const model = modelWith(first, last);
    const closed = model.lock(manager, lock(model, 3), now).event.after[0];
    add(model, ...order);
    const blocked = pending(model, 3);
    assert.equal(blocked.blocked, true);
    assert.equal(model.decide(manager, decision(blocked), now).status, 'BLOCKED');
    assert.equal(model.resolve(manager, resolution(model), now).status, 'RESOLVED');
    const current = pending(model, 3);
    assert.equal(current.blocked, false);
    assert.deepEqual(amounts(current.proposed), ['11.000', '14.000']);
    assert.equal(read(model).proposals.find(item => item.id === blocked.id).state, 'SUPERSEDED');
    assert.deepEqual(read(model).rows.at(-1), closed);
    assert.equal(model.decide(manager, decision(blocked), now).status, 'STALE');
    const request = decision(current, action);
    assert.equal(model.decide(manager, request, now).status, 'SAVED');
    const state = read(model);
    assert.deepEqual(amounts(state.rows), action === 'APPROVE' ? ['11.000', '14.000'] : ['25.000']);
    assert.equal(state.verifiedTotal, '25.000');
    assert.ok(state.rows.filter(row => row.start).every(row => row.state === 'CLOSED'));
    assert.ok(state.history.some(row => row.day === day(3) && row.revision === closed.revision && row.hours === '25.000'));
    assert.equal(model.decide(manager, request, now).status, 'REPLAY');
    assert.deepEqual(read(model), state);
  }
});

test('resolution EXCLUDE_ALL uses C if present, preserves history and creates no replacement point without C', () => {
  for (const additional of [[c], []]) {
    const model = modelWith(first, last, a, b, ...additional);
    const result = model.resolve(manager, resolution(model, 'EXCLUDE_ALL'), now);
    assert.equal(result.status, 'RESOLVED');
    const state = read(model);
    assert.deepEqual(amounts(state.rows), additional.length ? ['13.000', '12.000'] : ['25.000']);
    assert.equal(state.rows.find(item => item.day === day(2))?.end.id, additional.length ? 'C' : undefined);
    assert.equal(state.verifiedTotal, '25.000');
    assert.ok(state.history.some(row => row.day === day(2) && row.end === null));
  }
  const closed = modelWith(first, last);
  const original = closed.lock(manager, lock(closed, 3), now).event.after[0];
  add(closed, a, b);
  const blocked = pending(closed, 3);
  assert.equal(closed.resolve(manager, resolution(closed, 'EXCLUDE_ALL'), now).status, 'RESOLVED');
  assert.equal(pending(closed, 3), undefined);
  assert.equal(closed.decide(manager, decision(blocked), now).status, 'STALE');
  assert.deepEqual(read(closed).rows.at(-1), original);
});

test('resolution later conflict cannot change an earlier chosen point and K02 threshold still applies', () => {
  for (const id of ['limit0', 'limit1']) {
    const expected = api.examples.find(item => item.id === id).result.items[0];
    const model = modelWith(first, a, b, { ...last, value: id === 'limit0' ? '126.000' : '126.001' },
      reading('F', 3, '160.000', '07:00:00'), reading('G', 3, '165.000', '07:00:00'));
    assert.equal(model.resolve(manager, resolution(model), now).status, 'RESOLVED');
    const local = model.view(manager, { from: day(3), through: day(3) });
    assert.equal(local.verifiedTotal, expected.hours);
    assert.equal(local.rows[0].over25, expected.over25);
    assert.equal(model.resolve(manager, resolution(model, 'EXCLUDE_ALL', 'C2', 3), now).status, 'RESOLVED');
    assert.deepEqual(model.view(manager, { from: day(3), through: day(3) }).rows, local.rows);
  }
});

test('resolution never implicitly clears a replacement flag from a disputed or newly added reading', () => {
  for (const choice of ['SELECT', 'EXCLUDE_ALL']) {
    const model = modelWith(first, { ...a, replaced: true }, b, c, last);
    assert.equal(model.resolve(manager, resolution(model, choice), now).status, 'RESOLVED');
    assert.deepEqual(read(model).rows.slice(1).map(row => [row.hours, row.reason]), [[null, 'REPLACED'], [null, 'REPLACED']]);
    assert.equal(model.lock(manager, lock(model, 3), now).status, 'BLOCKED');
  }
  const model = modelWith(first, a, b, c, last);
  const request = resolution(model);
  model.resolve(manager, request, now);
  add(model, { ...b, id: 'new-marker', replaced: true });
  assert.equal(model.resolve(manager, request, now).status, 'REPLAY');
  assert.equal(read(model).issues[0].state, 'OPEN');
  assert.equal(read(model).rows.at(-1).reason, 'REPLACED');
});

test('resolution creates new proposal on changed candidates, leaves other issues and range totals intact', () => {
  const model = modelWith(first, last, later);
  model.lock(manager, lock(model, 3), now);
  add(model, a, b, reading('F', 4, '150.000', '07:00:00'), reading('G', 4, '155.000', '07:00:00'));
  const request = resolution(model);
  const result = model.resolve(manager, request, now);
  const oldProposal = pending(model, 3);
  const independent = model.view(manager, { from: day(4), through: day(4) });
  assert.equal(independent.verifiedTotal, '6.000');
  add(model, { ...b, id: 'D', value: '102.000' });
  const state = read(model);
  assert.equal(state.issues.find(issue => issue.day === day(2)).state, 'OPEN');
  assert.deepEqual(model.view(manager, { from: day(4), through: day(4) }), independent);
  assert.equal(model.decide(manager, decision(oldProposal), now).status, 'STALE');
  assert.equal(pending(model, 3).blocked, true);
  assert.equal(state.verifiedTotal, null);
  assert.deepEqual(model.resolve(manager, request, now), { status: 'REPLAY', decision: result.decision });
  assert.deepEqual(read(model), state);
});

test('resolution preserves each closed row during a two-closed-period boundary mismatch', () => {
  const model = modelWith(first, b, last, later);
  model.lock(manager, lock(model, 2), now);
  model.lock(manager, lock(model, 3), now);
  add(model, a);
  const request = { ...resolution(model), selectedId: 'A' };
  assert.equal(model.resolve(manager, request, now).status, 'RESOLVED');
  const left = pending(model, 2);
  const right = pending(model, 3);
  assert.deepEqual(amounts(read(model).rows), ['11.000', '14.000', '6.000']);
  assert.equal(model.decide(manager, decision(left), now).status, 'SAVED');
  assert.equal(read(model).verifiedTotal, null);
  assert.equal(model.decide(manager, decision(right), now).status, 'STALE');
  assert.equal(model.decide(manager, decision(pending(model, 3)), now).status, 'SAVED');
  const final = read(model);
  assert.deepEqual(amounts(final.rows), ['10.000', '15.000', '6.000']);
  assert.equal(final.verifiedTotal, '31.000');
  assert.deepEqual(final.rows.filter(row => row.state === 'CLOSED').map(row => row.day), [day(2), day(3)]);
});

test('resolution without a replacement boundary protects a mixed total even when queried by end day', () => {
  const model = modelWith(first, b, last, later);
  const closed = model.lock(manager, lock(model, 2), now).event.after[0];
  add(model, a);
  assert.equal(model.resolve(manager, resolution(model, 'EXCLUDE_ALL'), now).status, 'RESOLVED');
  const current = read(model);
  assert.equal(current.verifiedTotal, null);
  assert.deepEqual(current.rows.find(row => row.day === day(2)), closed);
  assert.equal(pending(model, 2).blocked, true);
  const overlap = model.view(manager, { from: day(3), through: day(3) });
  assert.equal(overlap.rows[0].start.id, 'R90');
  assert.equal(overlap.verifiedTotal, null);
  assert.equal(overlap.needsReconciliation, true);
  assert.equal(model.view(manager, { from: day(4), through: day(4) }).verifiedTotal, '6.000');
});

test('resolution failures and out-of-scope, stale and forged choices leave history, periods and receipts intact', () => {
  const conflicts = new Conflicts(scope);
  conflicts.receive(a);
  conflicts.receive(b);
  assert.throws(() => conflicts.calculation(), /calculation access/);
  assert.throws(() => conflicts.fork().calculation(Symbol()), /calculation access/);
  const model = modelWith(first, a, b, last);
  const request = resolution(model);
  const before = read(model);
  assert.equal(model.resolve(manager, request, now, 'before-commit').status, 'FAILED');
  assert.equal(model.resolve(manager, { ...request, selectedId: 'C' }, now).status, 'INVALID');
  assert.equal(model.resolve(manager, { ...request, snapshot: 'unverified' }, now).status, 'INVALID');
  assert.equal(model.resolve(manager, { ...request, reason: ' ' }, now).status, 'INVALID');
  assert.equal(model.resolve(manager, { ...request, expectedRevision: 0 }, now).status, 'STALE');
  for (const session of [{ ...manager, site: 'B' }, { ...manager, active: false }, { ...manager, role: 'operator' }]) {
    assert.deepEqual(model.resolve(session, request, now), { status: 'DENIED' });
  }
  assert.deepEqual(read(model), before);
  assert.equal(model.resolve(manager, request, now).status, 'RESOLVED');
  const after = read(model);
  const edited = read(model);
  edited.conflictHistory[0].candidates[0].id = 'forged';
  edited.issues[0].revision = 100;
  assert.equal(model.resolve(manager, { ...request, selectedId: 'A' }, now).status, 'KEY_REUSED');
  assert.deepEqual(model.resolve({ ...manager, active: false }, request, now), { status: 'DENIED' });
  assert.deepEqual(read(model), after);
});
