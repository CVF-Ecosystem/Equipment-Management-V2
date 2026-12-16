import assert from 'node:assert/strict';
import test from 'node:test';
import { Periods } from '../../platform/b7/periods.mts';
import fixture from '../../docs/specs/B7_K06B.json' with { type: 'json' };
import api from '../../docs/specs/B7_CHECKLIST_API.json' with { type: 'json' };

const scope = { site: fixture.site, asset: fixture.asset };
const manager = { id: 'M1', site: 'A', role: 'manager', active: true };
const now = Date.parse('2027-01-07T09:00:00+07:00');
const readings = fixture.readings.slice().sort((a, b) => a.receivedOrder - b.receivedOrder)
  .map(({ id, at, value }) => ({ ...scope, id, at, value, valid: true }));
const [r1, r2, r3, r4, r5] = readings;
const day = n => `2027-01-0${n}`;
const row = (model, n) => model.view(manager).rows.find(item => item.day === day(n));
const pending = model => model.view(manager).proposals.find(item => item.state === 'PENDING');
const example = id => api.examples.find(item => item.id === id);
const lock = (model, n, key = 'lock') => ({ day: day(n), expectedRevision: row(model, n).revision, key });
const decision = (proposal, action = 'APPROVE', key = 'decide') => ({
  proposal: proposal.id, expectedRevision: proposal.revision, key, action, reason: 'Đối chiếu số giờ',
});
const load = (...items) => {
  const model = new Periods(scope);
  for (const item of items) assert.equal(model.receive(item).status, 'ACCEPTED');
  return model;
};

test('K06 late R2 automatically splits an open 25 into 10 + 15 and retains old version', () => {
  const model = load(r1, r3);
  assert.equal(row(model, 3).hours, '25.000');
  const previous = row(model, 3);
  assert.equal(model.receive(r2).status, 'ACCEPTED');
  const view = model.view(manager);
  assert.deepEqual(view.rows.slice(1).map(item => [item.hours, item.state]), [['10.000', 'OPEN'], ['15.000', 'OPEN']]);
  assert.deepEqual(view.history.find(item => item.day === day(3) && item.revision === previous.revision), previous);
  assert.equal(row(model, 3).revision, previous.revision + 1);
  assert.equal(view.verifiedTotal, '25.000');
  assert.equal(view.needsReconciliation, false);
  assert.equal(view.proposals.length, 0);
});

test('K06 closed 25 stays unchanged pending a late split, one approval preserves closed history and total', () => {
  const model = load(r1, r3);
  const close = model.lock(manager, lock(model, 3), now);
  const old = close.event.after[0];
  model.receive(r2);
  assert.deepEqual(row(model, 3), old);
  assert.equal(row(model, 2), undefined);
  const proposal = pending(model);
  assert.deepEqual(proposal.proposed.map(item => item.hours), ['10.000', '15.000']);
  assert.equal(proposal.delta, '0.000');
  const request = decision(proposal);
  const accepted = model.decide(manager, request, now + 1);
  const snap = model.view(manager);
  assert.deepEqual(accepted.event.before, old);
  assert.deepEqual(accepted.event.after.map(item => [item.hours, item.state]), [['10.000', 'CLOSED'], ['15.000', 'CLOSED']]);
  assert.equal(row(model, 3).revision, old.revision + 1);
  assert.deepEqual(snap.history.find(item => item.day === old.day && item.revision === old.revision), old);
  assert.equal(snap.verifiedTotal, '25.000');
  assert.equal(model.decide(manager, request, now + 2).status, 'REPLAY');
  assert.equal(model.decide(manager, { ...request, key: 'new' }, now + 2).status, 'STALE');
  assert.deepEqual(model.view(manager), snap);
});

test('K06 rejection leaves the old 25 closed and a different earlier 126 offers +1 and warning', () => {
  const model = load(r1, r3);
  model.lock(manager, lock(model, 3), now);
  model.receive(r2);
  const proposal = pending(model);
  assert.equal(model.decide(manager, decision(proposal, 'REJECT'), now).status, 'SAVED');
  assert.equal(row(model, 3).hours, '25.000');
  assert.equal(row(model, 3).state, 'CLOSED');
  assert.equal(pending(model), undefined);
  const alternative = load(r1, r3);
  alternative.lock(manager, lock(alternative, 3), now);
  alternative.receive({ ...r3, id: 'R126', value: '126.000', at: '2027-01-03T06:05:00+07:00' });
  const change = pending(alternative);
  assert.equal(change.delta, '1.000');
  assert.equal(change.proposed[0].hours, '26.000');
  assert.equal(change.proposed[0].over25, true);
  assert.equal(row(alternative, 3).hours, '25.000');
});

function compareFixture(model, expected) {
  const open = row(model, 3);
  const closed = row(model, 2);
  const proposal = pending(model);
  const shown = model.view(manager);
  assert.deepEqual({
    closedEnd: closed.end.id, openStart: open.start.id,
    closedHours: Number(closed.hours), openHours: Number(open.hours),
    pending: proposal?.id ?? null,
    proposedClosedHours: proposal ? Number(proposal.proposed[0].hours) : null,
    verifiedTotal: shown.verifiedTotal === null ? null : Number(shown.verifiedTotal),
  }, {
    closedEnd: expected.closedEnd, openStart: expected.openStart,
    closedHours: expected.closedHours, openHours: expected.openHours, pending: expected.pending,
    proposedClosedHours: expected.proposedClosedHours ?? null, verifiedTotal: expected.verifiedTotal,
  }, expected.step);
  assert.equal(shown.needsReconciliation, expected.verifiedTotal === null);
}

function mixed() {
  const model = load(r1, r2, r3);
  model.lock(manager, lock(model, 2), now);
  compareFixture(model, fixture.states[0]);
  model.receive(r4);
  compareFixture(model, fixture.states[1]);
  const p1 = pending(model);
  model.receive(r5);
  compareFixture(model, fixture.states[2]);
  return { model, p1, p2: pending(model) };
}

test('K06b supersedes P1, hides 10 + 17 despite both rows remaining visible, then approves P2 and replays once', () => {
  const { model, p1, p2 } = mixed();
  assert.equal(p1.revision, example('stale').body.expectedRevision);
  assert.equal(p2.revision, example('mixed').result.pendingRevision);
  assert.equal(p2.revision, example('approve').body.expectedRevision);
  assert.equal(model.view(manager).proposals.find(item => item.id === p1.id).state, 'SUPERSEDED');
  assert.equal(model.decide(manager, decision(p1), now).status, 'STALE');
  compareFixture(model, fixture.states[3]);
  const saved = model.decide(manager, decision(p2), now);
  assert.equal(saved.status, 'SAVED');
  compareFixture(model, fixture.states[4]);
  const post = model.view(manager);
  assert.deepEqual(model.decide(manager, decision(p2), now + 1), { status: 'REPLAY', event: saved.event });
  assert.deepEqual(model.view(manager), post);
  compareFixture(model, fixture.states[5]);
});

test('K06b reject keeps mismatched rows and hides total without disturbing an unrelated period', () => {
  const { model } = mixed();
  assert.equal(model.decide(manager, decision(pending(model), 'REJECT'), now).status, 'SAVED');
  compareFixture(model, fixture.alternative);
  model.receive({ ...r3, id: 'R6', at: '2027-01-04T06:10:00+07:00', value: '128.000' });
  const independent = model.view(manager, { from: day(4), through: day(4) });
  assert.equal(independent.verifiedTotal, '3.000');
  assert.equal(independent.needsReconciliation, false);
  assert.equal(pending(model), undefined);
  assert.equal(model.view(manager).verifiedTotal, null);
});

test('K06b equal proposal values backed by revised adjacent period still require refreshed approval', () => {
  const { model, p2 } = mixed();
  model.receive({ ...r3, id: 'R6', at: '2027-01-03T06:01:00+07:00', value: '126.000' });
  const refreshed = pending(model);
  assert.notEqual(refreshed.id, p2.id);
  assert.deepEqual(refreshed.proposed, p2.proposed);
  const snapshot = model.view(manager);
  assert.equal(model.decide(manager, decision(p2), now).status, 'STALE');
  assert.equal(model.decide(manager, { ...decision(refreshed), expectedRevision: refreshed.revision + 1 }, now).status, 'STALE');
  assert.deepEqual(model.view(manager), snapshot);
  assert.equal(model.decide(manager, decision(refreshed), now).status, 'SAVED');
  assert.equal(model.view(manager).verifiedTotal, '26.000');
});

test('K06 manager scope and current access precede replay and lock/decide reject invalid requests', () => {
  const model = load(r1, r3);
  const request = lock(model, 3);
  assert.equal(model.lock(manager, lock(model, 1, 'missing'), now).status, 'BLOCKED');
  assert.equal(model.lock(manager, { ...request, expectedRevision: 0 }, now).status, 'STALE');
  const saved = model.lock(manager, request, now);
  assert.equal(saved.status, 'SAVED');
  assert.equal(model.lock(manager, request, now + 1).status, 'REPLAY');
  assert.equal(model.lock(manager, { ...request, day: day(1) }, now).status, 'KEY_REUSED');
  model.receive(r2);
  const approve = decision(pending(model));
  assert.equal(model.decide(manager, { ...approve, reason: '\t ' }, now).status, 'INVALID');
  assert.equal(model.decide(manager, approve, now).status, 'SAVED');
  const snapshot = model.view(manager);
  assert.equal(model.decide(manager, { ...approve, action: 'REJECT' }, now).status, 'KEY_REUSED');
  for (const actor of [{ ...manager, role: 'operator' }, { ...manager, role: 'admin' },
    { ...manager, site: 'B' }, { ...manager, active: false }]) {
    assert.deepEqual(model.view(actor), { status: 'DENIED' });
    assert.deepEqual(model.lock(actor, request, now), { status: 'DENIED' });
    assert.deepEqual(model.decide(actor, approve, now), { status: 'DENIED' });
  }
  assert.deepEqual(model.view(manager), snapshot);
});

test('K06 holds conflict and rolls back failed lock, late calculation and decision including versions and keys', () => {
  const model = load(r1, r3);
  const initial = model.view(manager);
  const request = lock(model, 3);
  assert.equal(model.lock(manager, request, now, 'before-commit').status, 'FAILED');
  assert.deepEqual(model.view(manager), initial);
  assert.equal(model.lock(manager, request, now).status, 'SAVED');
  const closed = model.view(manager);
  assert.equal(model.receive(r2, 'before-commit').status, 'FAILED');
  assert.deepEqual(model.view(manager), closed);
  assert.equal(model.receive(r2).status, 'ACCEPTED');
  const approve = decision(pending(model));
  const before = model.view(manager);
  assert.equal(model.decide(manager, approve, now, 'before-commit').status, 'FAILED');
  assert.deepEqual(model.view(manager), before);
  assert.equal(model.receive({ ...r2, id: 'conflict', value: '109.000' }).status, 'ACCEPTED');
  const blocked = pending(model);
  assert.equal(blocked.blocked, true);
  assert.equal(model.decide(manager, approve, now).status, 'STALE');
  assert.equal(model.decide(manager, decision(blocked), now).status, 'BLOCKED');
  assert.equal(model.view(manager).verifiedTotal, null);
  assert.equal(row(model, 3).hours, '25.000');
  const open = load(r1, r2, { ...r2, id: 'conflict', value: '109.000' }, r3);
  assert.equal(open.lock(manager, lock(open, 3), now).status, 'BLOCKED');
});

test('K06 snapshots do not alias readings, period history, proposal or results', () => {
  const seed = { ...r1 };
  const model = load(seed, r2, r3);
  seed.value = '998.000';
  const closed = model.lock(manager, lock(model, 2), now).event;
  closed.after[0].hours = '99.000';
  model.receive(r4);
  const snapshot = model.view(manager);
  const exposed = model.view(manager);
  exposed.rows[0].end.id = 'bad';
  exposed.proposals[0].proposed[0].hours = '100.000';
  exposed.history[0].revision = 777;
  assert.deepEqual(model.view(manager), snapshot);
  assert.equal(row(model, 2).hours, '10.000');
  assert.equal(model.receive({ ...r5, site: 'B' }).status, 'OUT_OF_SCOPE');
  assert.equal(model.receive(r4).status, 'INVALID');
  assert.deepEqual(model.view(manager), snapshot);
});

test('K06 a conflict after the selected daily anchor remains visible without blocking unrelated hours', () => {
  const model = load(r1, r2, r3);
  model.lock(manager, lock(model, 2), now);
  const at = '2027-01-02T07:00:00+07:00';
  model.receive({ ...r2, id: 'late-a', at, value: '111.000' });
  model.receive({ ...r2, id: 'late-b', at, value: '112.000' });
  const view = model.view(manager);
  assert.equal(view.verifiedTotal, '25.000');
  assert.equal(view.needsReconciliation, false);
  assert.deepEqual(view.conflicts.map(conflict => conflict.ids), [['late-a', 'late-b']]);
  assert.equal(pending(model), undefined);
  assert.equal(model.lock(manager, lock(model, 3, 'next-period'), now).status, 'SAVED');
});
