import assert from 'node:assert/strict';
import test from 'node:test';
import { Handover, MeterHistory } from '../../platform/b7/handover.mts';

const scope = { site: 'A', asset: '001' };
const ms = text => Date.parse(text + '+07:00');
const opened = ms('2027-01-01T07:50:00');
const handover = ms('2027-01-01T08:00:00');
const newTime = ms('2027-01-01T08:10:00');
const nextDay = day => ms(`2027-01-${String(day).padStart(2, '0')}T09:00:00`);
const manager = { id: 'M1', site: 'A', role: 'manager', active: true };
const oldOperator = { id: 'NV01', site: 'A', role: 'operator', active: true };
const newOperator = { ...oldOperator, id: 'NV02' };
const managerB = { ...manager, site: 'B' };
const technician = { ...manager, role: 'technician' };
const admin = { ...manager, role: 'admin' };
const disabledManager = { ...manager, active: false };
const draft = {
  ...scope, key: '0007', form: 'F', version: 1, at: opened,
  answers: [{ question: 'Q1', value: 'Đạt' }],
};
const form = {
  site: 'A', id: 'F', version: 1, effective: opened, publisher: 'M1',
  questions: [{ id: 'Q1', label: 'Tình trạng', required: true, ordinal: 1 }],
};
const fixtures = {
  windows: [{ ...scope, source: 'INTERNAL', from: opened, until: null, revision: 1 }],
  locations: [{ ...scope, from: opened, until: null }],
  forms: [form], streams: [],
};
const assignments = [
  { ...scope, operator: 'NV01', from: opened, until: handover },
  { ...scope, operator: 'NV02', from: handover, until: null },
];

test('K07 stale open draft and replay cannot recover an expired assignment at handover', () => {
  const model = new Handover(fixtures, assignments);
  const accepted = model.submit(oldOperator, draft, handover - 1);
  assert.equal(accepted.status, 'ACCEPTED');
  assert.equal(accepted.entry.operator, 'NV01');
  const unsaved = { ...draft, key: 'draft-open-before-handover' };
  assert.deepEqual(model.submit(oldOperator, unsaved, handover), { status: 'DENIED' });
  assert.deepEqual(model.submit(oldOperator, draft, handover), { status: 'DENIED' });
  assert.deepEqual(model.submit({ ...oldOperator, assigned: ['001'] }, draft, newTime), { status: 'DENIED' });
  assert.deepEqual(model.view(oldOperator, 'A', accepted.entry.id, handover), { status: 'DENIED' });
  assert.deepEqual(model.view(newOperator, 'A', accepted.entry.id, newTime), { status: 'DENIED' });
  assert.equal(model.submit(newOperator, { ...draft, at: handover }, handover - 1).status, 'DENIED');
  assert.deepEqual(model.submit(newOperator, { ...draft, at: handover - 1 }, handover), { status: 'DENIED' });
  const newEntry = model.submit(newOperator, { ...draft, at: handover }, handover);
  assert.equal(newEntry.status, 'ACCEPTED');
  assert.equal(newEntry.entry.operator, 'NV02');
  assert.equal(model.view(newOperator, 'A', newEntry.entry.id, newTime).status, 'FOUND');
  assert.equal(model.submit(newOperator, { ...draft, at: handover }, newTime).status, 'REPLAY');
  assert.deepEqual(model.view(manager, 'A', accepted.entry.id, newTime).entry, accepted.entry);
});

test('K07 checks current site and role on every write and history read, while manager can publish', () => {
  const supplied = structuredClone(assignments);
  const model = new Handover(fixtures, supplied);
  supplied[1].operator = oldOperator.id;
  const entry = model.submit(newOperator, { ...draft, at: handover }, newTime).entry;
  for (const actor of [manager, managerB, technician, admin, { ...newOperator, site: 'B' }, { ...newOperator, active: false }]) {
    assert.deepEqual(model.submit(actor, { ...draft, at: handover }, newTime), { status: 'DENIED' });
  }
  for (const actor of [managerB, technician, admin, { ...newOperator, site: 'B' }, { ...newOperator, active: false }]) {
    assert.deepEqual(model.view(actor, 'A', entry.id, newTime), { status: 'DENIED' });
  }
  assert.deepEqual(model.view(managerB, 'B', entry.id, newTime), { status: 'DENIED' });
  const form2 = { ...form, version: 2, effective: newTime };
  assert.equal(model.publishForm(managerB, form2, newTime).status, 'DENIED');
  assert.equal(model.publishForm(manager, form2, newTime).status, 'PUBLISHED');
  assert.equal(model.view(manager, 'A', entry.id, newTime).entry.form.version, 1);
});

const facts = { monthlyDue: '2027-01-01', monthlyAlert: true, overhaul: { due: '2027-12-08', completed: null } };
const point = (id, day, value, extra = {}) => ({
  ...scope, id, at: `2027-01-${String(day).padStart(2, '0')}T06:00:00+07:00`, value, valid: true, ...extra,
});
const first = point('R125', 1, '125.000');
const decrease = point('R4', 2, '4.000');
const anchor = point('R6', 3, '6.000');
const next = point('R9', 4, '9.000');
const second = point('R1', 5, '1.000');
const meter = () => new MeterHistory(scope, [first, decrease, anchor], facts, 2);
const confirm = (model, extra = {}) => {
  const { issue } = model.view(manager);
  return { issue: issue.id, expectedRevision: issue.revision, key: 'old-meter', elapsed: '7.000',
    current: '6.000', reason: 'Thay đồng hồ', ...extra };
};

test('K08 confirms 2 to 3, keeps separately entered elapsed hours, and holds a second replacement', () => {
  const model = meter();
  const before = model.view(manager);
  assert.deepEqual(before.periods.map(row => [row.reason, row.hours]), [
    ['MISSING_START', null], ['DECREASE', null], ['DECREASE', null],
  ]);
  assert.equal(before.issue.revision, 2);
  const request = confirm(model);
  const result = model.confirm(manager, request, nextDay(3));
  assert.deepEqual(result, { status: 'CONFIRMED', decision: {
    issue: request.issue, before: 2, revision: 3, actor: manager.id, reason: request.reason,
    recorded: nextDay(3), elapsed: '7.000', current: '6.000', anchor: 'R6',
  } });
  const confirmed = model.view(manager);
  assert.equal(confirmed.issue, null);
  assert.deepEqual(confirmed.periods, before.periods);
  assert.deepEqual(confirmed.maintenance, facts);
  assert.equal(model.addReading(next).status, 'ADDED');
  const afterNine = model.view(manager);
  assert.deepEqual(afterNine.periods.map(row => row.hours), [null, null, null, '3.000']);
  assert.equal(afterNine.periods.at(-1).start.id, 'R6');
  assert.equal(afterNine.decisions.length, 1);
  assert.equal(afterNine.decisions[0].elapsed, '7.000');
  assert.equal(model.addReading(second).status, 'ADDED');
  const afterOne = model.view(manager);
  assert.equal(afterOne.periods.at(-1).hours, null);
  assert.equal(afterOne.periods.at(-1).reason, 'DECREASE');
  assert.notEqual(afterOne.issue.id, request.issue);
  assert.deepEqual(afterOne.maintenance, facts);
  assert.equal(model.confirm(manager, { ...request, key: 'old-fresh-key', expectedRevision: afterOne.revision }, nextDay(5)).status, 'STALE');
  const decision2 = model.confirm(manager, confirm(model, { key: 'second', elapsed: '2.000', current: '1.000' }), nextDay(5));
  assert.equal(decision2.status, 'CONFIRMED');
  assert.equal(model.addReading(point('R2', 6, '2.000')).status, 'ADDED');
  const final = model.view(manager);
  assert.deepEqual(final.periods.map(row => row.hours), [null, null, null, '3.000', null, '1.000']);
  assert.deepEqual(final.decisions.map(row => row.elapsed), ['7.000', '2.000']);
  assert.deepEqual(final.maintenance, facts);
});

test('K08 current scope and correct issue, revision, values and reason are required before writing', () => {
  const model = meter();
  const original = model.view(manager);
  const request = confirm(model);
  for (const actor of [oldOperator, managerB, technician, admin, disabledManager]) {
    assert.deepEqual(model.confirm(actor, request, nextDay(3)), { status: 'DENIED' });
    assert.deepEqual(model.view(actor), { status: 'DENIED' });
  }
  for (const change of [{ expectedRevision: 1 }, { issue: 'other' }]) {
    assert.equal(model.confirm(manager, { ...request, ...change }, nextDay(3)).status, 'STALE');
  }
  for (const change of [{ reason: '  ' }, { elapsed: '-7.000' }, { elapsed: '7.0001' },
    { current: '6.00' }, { current: '4.000' }, { current: '+6.000' }, { key: '' }]) {
    assert.equal(model.confirm(manager, { ...request, ...change }, nextDay(3)).status, 'INVALID');
  }
  assert.equal(model.confirm(manager, request, nextDay(2)).status, 'INVALID');
  assert.deepEqual(model.view(manager), original);
});

test('K08 replays original history once with access and rejects changed content under the same key', () => {
  const model = meter();
  const request = confirm(model);
  const accepted = model.confirm(manager, request, nextDay(3));
  const saved = model.view(manager);
  assert.deepEqual(model.confirm(manager, { ...request, reason: ' Thay đồng hồ ' }, nextDay(4)),
    { status: 'REPLAY', decision: accepted.decision });
  assert.deepEqual(model.confirm(disabledManager, request, nextDay(4)), { status: 'DENIED' });
  assert.deepEqual(model.confirm(managerB, request, nextDay(4)), { status: 'DENIED' });
  assert.equal(model.confirm(manager, { ...request, elapsed: '8.000' }, nextDay(4)).status, 'KEY_REUSED');
  assert.equal(model.confirm(manager, { ...request, key: 'other' }, nextDay(4)).status, 'STALE');
  accepted.decision.elapsed = '99.999';
  const response = model.view(manager);
  response.maintenance.overhaul.completed = 'changed';
  response.periods[0].end.id = 'changed';
  assert.deepEqual(model.view(manager), saved);
});

test('K08 replacement flag on a rising point holds and a competing point blocks confirmation', () => {
  const marker = point('R128', 2, '128.000', { replaced: true });
  const model = new MeterHistory(scope, [first, marker, point('R130', 3, '130.000')], facts, 2);
  const request = confirm(model, { current: '130.000' });
  assert.deepEqual(model.view(manager).periods.map(row => row.reason), ['MISSING_START', 'REPLACED', 'REPLACED']);
  assert.equal(model.addReading(point('R131', 3, '131.000')).status, 'ADDED');
  const conflicted = model.view(manager);
  assert.equal(conflicted.conflicts.length, 1);
  assert.equal(model.confirm(manager, request, nextDay(3)).status, 'STALE');
  assert.equal(model.confirm(manager, { ...request, expectedRevision: conflicted.revision }, nextDay(3)).status, 'CONFLICT');
  assert.deepEqual(model.view(manager), conflicted);
});

test('K08 after confirmation an extra replacement flag at the same instant remains unresolved', () => {
  const model = meter();
  model.confirm(manager, confirm(model), nextDay(3));
  assert.equal(model.addReading({ ...anchor, id: 'new-marker', replaced: true }).status, 'ADDED');
  model.addReading(next);
  const result = model.view(manager);
  assert.equal(result.periods.filter(row => row.day === '2027-01-03').length, 1);
  assert.equal(result.periods.at(-1).hours, null);
  assert.equal(result.issue.reason, 'REPLACED');
});

test('K08 a new replacement flag at the confirmed anchor can be confirmed without a later reading', () => {
  const model = meter();
  const original = confirm(model);
  model.confirm(manager, original, nextDay(3));
  assert.equal(model.addReading({ ...anchor, id: 'new-marker', replaced: true }).status, 'ADDED');
  const pending = model.view(manager);
  assert.equal(pending.issue.reason, 'REPLACED');
  const request = confirm(model, { key: 'new-marker', elapsed: '0.000' });
  const decision = model.confirm(manager, request, nextDay(3));
  assert.equal(decision.status, 'CONFIRMED');
  const confirmed = model.view(manager);
  assert.equal(confirmed.issue, null);
  assert.deepEqual(confirmed.periods, pending.periods);
  assert.equal(confirmed.decisions.length, 2);
  assert.deepEqual(model.confirm(manager, request, nextDay(3)), { status: 'REPLAY', decision: decision.decision });
  assert.equal(model.addReading(next).status, 'ADDED');
  assert.equal(model.view(manager).periods.at(-1).hours, '3.000');
});

test('K08 a competing value at the confirmed anchor blocks the dependent interval and preserves history', () => {
  const model = meter();
  model.confirm(manager, confirm(model), nextDay(3));
  const saved = model.view(manager);
  assert.equal(model.addReading({ ...anchor, id: 'competing-value', value: '5.000' }).status, 'ADDED');
  assert.equal(model.addReading(next).status, 'ADDED');
  assert.equal(model.addReading(point('historical', 2, '3.000')).status, 'HISTORICAL');
  const result = model.view(manager);
  assert.deepEqual(result.periods.slice(0, -1), saved.periods);
  assert.deepEqual(result.decisions, saved.decisions);
  assert.deepEqual(result.conflicts[0].ids, ['R6', 'competing-value']);
  assert.equal(result.periods.at(-1).reason, 'CONFLICT');
  assert.equal(result.periods.at(-1).hours, null);
});

test('K08 uses first eligible 06:00 point, scoped vehicle only and exact warning threshold', () => {
  const wrongSite = point('B', 1, '1000.000', { site: 'B' });
  const early = point('Early', 1, '0.000', { at: '2027-01-01T05:59:59.999+07:00' });
  const late = point('Late', 1, '500.000', { at: '2027-01-01T07:00:00+07:00' });
  const daily = [wrongSite, early, { ...first, at: '2026-12-31T23:00:00Z' }, late,
    point('R150', 2, '150.000'), point('R175', 3, '175.001')];
  const model = new MeterHistory(scope, daily, facts);
  assert.deepEqual(model.view(manager).periods.map(row => [row.end.id, row.hours, row.over25]), [
    ['R125', null, false], ['R150', '25.000', false], ['R175', '25.001', true],
  ]);
  const saved = model.view(manager);
  assert.equal(model.addReading(point('Other', 3, '1.000', { asset: '002' })).status, 'OUT_OF_SCOPE');
  assert.equal(model.addReading(point('Bad', 4, '1.99')).status, 'INVALID');
  assert.deepEqual(model.view(manager), saved);
});
