import assert from 'node:assert/strict';
import test from 'node:test';
import { Conflicts } from '../../platform/b7/conflicts.mts';
import api from '../../docs/specs/B7_CHECKLIST_API.json' with { type: 'json' };

const scope = { site: 'A', asset: '001' };
const manager = { id: 'A-M', site: 'A', role: 'manager', active: true };
const now = Date.parse('2027-01-02T09:00:00+07:00');
const example = id => api.examples.find(item => item.id === id);
const reading = (id, at, value, extra = {}) => ({ ...scope, id, at, value, valid: true, ...extra });
const first = reading('R90', '2027-01-01T06:00:00+07:00', '90.000');
const a = reading('A', '2027-01-02T06:05:10+07:00', '100.000');
const b = reading('B', a.at, '101.000');
const c = reading('C', '2027-01-02T06:10:00+07:00', '103.000');
const load = (...readings) => {
  const model = new Conflicts(scope);
  for (const item of readings) assert.equal(model.receive(item).status, 'ACCEPTED');
  return model;
};
const conflict = () => load(first, a, b, c);
const action = (id, issue = 'I1') => ({ issue, key: example(id).key, ...example(id).body });
const last = model => model.view(manager).periods.at(-1);

test('K01 list matches API candidate set and no arrival order skips the earliest dispute', () => {
  const expected = example('list').result.items[0];
  for (const order of [[a,b,c], [a,c,b], [b,a,c], [b,c,a], [c,a,b], [c,b,a]]) {
    const model = load(first, ...order);
    const view = model.view(manager);
    assert.equal(view.issues.length, 1);
    const { state, day, ...issue } = view.issues[0];
    assert.equal(state, 'OPEN');
    assert.equal(day, '2027-01-02');
    assert.deepEqual(issue, expected);
    assert.deepEqual(view.readings.map(row => row.id).sort(), ['A', 'B', 'C', 'R90']);
    assert.equal(last(model).hours, null);
    assert.equal(last(model).reason, 'CONFLICT');
  }
});

test('K01 separate SELECT and EXCLUDE_ALL branches give 11 and 13 hours with immutable decision history', () => {
  for (const [name, end] of [['SELECT', 'B'], ['EXCLUDE_ALL', 'C']]) {
    const model = conflict();
    const request = action(name);
    const saved = model.resolve(manager, request, now);
    const expected = example(name).result;
    assert.equal(saved.status, 'RESOLVED');
    assert.equal(saved.decision.hours, expected.hours);
    assert.equal(saved.decision.revision, expected.revision);
    assert.equal(saved.decision.before, 1);
    assert.equal(saved.decision.actor, manager.id);
    assert.equal(saved.decision.recorded, now);
    assert.equal(saved.decision.reason, request.reason);
    assert.equal(saved.decision.action, name);
    assert.deepEqual(saved.decision.candidates, example('list').result.items[0].candidates);
    assert.equal(last(model).end.id, end);
    assert.equal(last(model).hours, expected.hours);
    const view = model.view(manager);
    assert.deepEqual(view.history, [saved.decision]);
    assert.equal(view.issues[0].state, 'RESOLVED');
    saved.decision.candidates[0].value = '999.000';
    const mutable = model.view(manager);
    mutable.history[0].snapshot = 'untrusted';
    mutable.issues[0].revision = 99;
    mutable.readings[0].value = '123.000';
    assert.deepEqual(model.view(manager), view);
  }
});

test('K01 later conflicting group can be excluded or selected without changing the earlier eligible point', () => {
  const d = reading('D', c.at, '120.000');
  for (const request of [action('EXCLUDE_ALL'), { ...action('SELECT'), selectedId: 'D' }]) {
    const model = load(first, a, c, d);
    assert.equal(last(model).end.id, 'A');
    assert.equal(last(model).hours, '10.000');
    assert.deepEqual(model.view(manager).issues[0].candidates.map(item => item.id), ['C', 'D']);
    const saved = model.resolve(manager, request, now);
    assert.equal(saved.status, 'RESOLVED');
    assert.equal(saved.decision.hours, '10.000');
    assert.equal(last(model).end.id, 'A');
  }
});

test('K01 fresh authorization precedes read and replay; successful replay precedes stale checks', () => {
  const model = conflict();
  const request = action('SELECT');
  const saved = model.resolve(manager, request, now);
  const before = model.view(manager);
  assert.deepEqual(model.resolve(manager, { ...request, reason: ' ' + request.reason + ' ' }, now + 1),
    { status: 'REPLAY', decision: saved.decision });
  for (const actor of [{ ...manager, site: 'B' }, { ...manager, active: false }, { ...manager, role: 'operator' },
    { ...manager, role: 'admin' }, { ...manager, role: 'technician' }]) {
    assert.deepEqual(model.view(actor), { status: 'DENIED' });
    assert.deepEqual(model.resolve(actor, request, now), { status: 'DENIED' });
  }
  assert.equal(model.resolve(manager, { ...request, selectedId: 'A' }, now).status, 'KEY_REUSED');
  assert.equal(model.resolve(manager, { ...request, key: 'new-key' }, now).status, 'STALE');
  assert.deepEqual(model.view(manager), before);
});

test('K01 rejects unknown candidates, mixed actions, wrong revisions and blank reasons without writes', () => {
  const model = conflict();
  const request = action('SELECT');
  const before = model.view(manager);
  for (const changes of [{ selectedId: 'C' }, { selectedId: '' }, { reason: '\t ' }, { action: 'IGNORE' },
    { action: 'EXCLUDE_ALL' }, { key: ' ' }]) {
    assert.equal(model.resolve(manager, { ...request, ...changes }, now).status, 'INVALID');
  }
  assert.equal(model.resolve(manager, { ...request, expectedRevision: 0 }, now).status, 'STALE');
  assert.equal(model.resolve(manager, { ...request, issue: 'unknown' }, now).status, 'STALE');
  assert.deepEqual(model.view(manager), before);
});

test('K01 same-instant late candidate reopens the same issue and preserves the old receipt and history', () => {
  const model = conflict();
  const request = action('SELECT');
  const saved = model.resolve(manager, request, now);
  const copy = reading('D', '2027-01-01T23:05:10Z', '101.000');
  assert.equal(model.receive(copy).status, 'ACCEPTED');
  copy.value = '750.000';
  const reopened = model.view(manager);
  const current = reopened.issues[0];
  assert.equal(current.id, request.issue);
  assert.equal(current.revision, 3);
  assert.equal(current.state, 'OPEN');
  assert.deepEqual(current.candidates.map(item => [item.id, item.value]), [
    ['A', '100.000'], ['B', '101.000'], ['D', '101.000'],
  ]);
  assert.equal(last(model).hours, null);
  assert.deepEqual(reopened.history, [saved.decision]);
  assert.equal(model.resolve(manager, { ...request, key: 'old-new-key' }, now).status, 'STALE');
  assert.deepEqual(model.resolve(manager, request, now + 1), { status: 'REPLAY', decision: saved.decision });
  assert.deepEqual(model.view(manager), reopened);
  const resolved = model.resolve(manager, { ...request, selectedId: 'D', expectedRevision: 3, key: 'new' }, now + 2);
  assert.equal(resolved.decision.revision, 4);
  assert.equal(resolved.decision.hours, '11.000');
  assert.equal(last(model).end.id, 'D');
  assert.equal(model.view(manager).history.length, 2);
});

test('K01 staged failures and out-of-scope points leave decisions, readings and keys unchanged', () => {
  const model = conflict();
  const original = model.view(manager);
  const request = action('SELECT');
  assert.equal(model.resolve(manager, request, now, 'before-commit').status, 'FAILED');
  assert.equal(model.receive({ ...c, id: 'D' }, 'before-commit').status, 'FAILED');
  assert.equal(model.receive({ ...b, id: 'Other', site: 'B' }).status, 'OUT_OF_SCOPE');
  assert.equal(model.receive({ ...b, id: 'Other', asset: '002' }).status, 'OUT_OF_SCOPE');
  assert.equal(model.receive(b).status, 'INVALID');
  assert.deepEqual(model.view(manager), original);
  assert.equal(model.resolve(manager, request, now).status, 'RESOLVED');
});

test('K02 05:59:59.999 is ignored, 06:00 at year change is selected, and 25.001 alone warns', () => {
  for (const [limit, value] of [['limit0', '125.000'], ['limit1', '125.001']]) {
    const expected = example(limit).result.items[0];
    const previous = reading('Dec31', '2026-12-31T06:00:00+07:00', '100.000');
    const early = reading('Early', '2026-12-31T22:59:59.999Z', '105.000');
    const boundary = reading('Midnight-UTC', '2026-12-31T23:00:00.000Z', value);
    const duplicate = reading('Same-value', '2027-01-01T06:00:00.000+07:00', value);
    const model = load(duplicate, previous, early, boundary);
    assert.equal(model.view(manager).issues.length, 0);
    assert.equal(model.view(manager).periods.length, 2);
    const period = last(model);
    assert.equal(period.day, '2027-01-01');
    assert.equal(period.start.id, previous.id);
    assert.equal(period.end.id, boundary.id);
    assert.equal(period.hours, expected.hours);
    assert.equal(period.over25, expected.over25);
  }
});
