import mixed from '../../docs/specs/B7_K06B.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import { Intake } from '../../platform/b7/intake.mts';

const scope = { site: 'A', asset: '001' };
const day = n => '2027-01-' + String(n).padStart(2, '0');
const time = (n, h = '06:05:10') => Date.parse(day(n) + 'T' + h + '+07:00');
const start = time(1, '00:00:00');
const cut = time(2, '08:00:00');
const location = { ...scope, from: start, until: null };
const manager = { id: 'M', site: 'A', role: 'manager', active: true };
const op = { ...manager, id: 'NV01', role: 'operator' };
const form = { site: 'A', id: 'F', version: 1, effective: start, publisher: 'M',
  questions: [{ id: 'Q', label: 'Kiểm tra', required: true, ordinal: 1 }] };
const facts = { monthlyDue: day(31), monthlyAlert: true, overhaul: { due: '2028-01-31', completed: null } };
const fixtures = {
  locations: [location], forms: [form],
  windows: [{ ...location, source: 'INTERNAL', revision: 4 }],
  streams: [{ namespace: 'legacy', id: 'main', source: 'X', position: 40, enabled: true }],
};
function make(assignments = [{ ...location, operator: op.id }]) {
  return new Intake(fixtures, assignments, facts);
}
function expect(result, status = 'ACCEPTED') {
  assert.equal(result.status, status);
  return result;
}
const draft = (key, at, meter, value = '0') => ({
  ...scope, key, at, form: 'F', version: 1, answers: [{ question: 'Q', value }],
  ...(meter !== undefined && { meter, sourceRevision: 4 }),
});
function imported(at, value, position = 41) {
  const origin = { ...scope, source: 'X', key: '000' + position, originalId: '00' + position,
    at: new Date(at + 7 * 3600000).toISOString().slice(0, 19) + '+07:00' };
  const stream = { namespace: 'legacy', stream: 'main', position };
  const reading = { ...origin, value, previous: null, valid: true };
  const linked = { ...origin, ...stream, form: 'F', version: 1, answers: [{ question: 'Q', value: '0' }],
    reading: { ...reading, submissionId: origin.originalId } };
  return { linked, standalone: { ...reading, ...stream } };
}
function switchAt(model, from = cut) {
  const change = { ...scope, source: 'X', from, expectedRevision: 4, reason: 'Điều chuyển' };
  expect(model.switchSource(manager, change, from), 'CHANGED');
  expect(model.switchSource({ ...manager, id: 'M2' }, { ...change, source: 'Y' }, from), 'RELOAD');
}
const view = model => model.periods(manager, scope);
const last = model => view(model).rows.at(-1);
function send(model, input, now = input.at) {
  return expect(model.submit(op, input, now)).entry;
}
function lock(model, n, now = time(n)) {
  const row = view(model).rows.find(r => r.day === day(n));
  expect(model.lock(manager, scope, { day: row.day, expectedRevision: row.revision, key: 'L' + n }, now), 'SAVED');
}
const decision = (proposal, action = 'APPROVE') => ({
  action, proposal: proposal.id, expectedRevision: proposal.revision, key: proposal.id, reason: 'Đã kiểm',
});

const state = model => ({ sources: model.snapshot(manager), periods: view(model) });

test('N1 shared ID allocation across source change, explicit links only', () => {
  for (const standalone of [true, false]) {
    const model = make();
    const first = send(model, draft('A', time(1, '06:00:00'), '90.000'));
    switchAt(model);
    const item = imported(cut, '100.000');
    const second = standalone
      ? expect(model.importReading(manager, item.standalone, cut)).reading
      : expect(model.importSubmission(manager, item.linked, cut)).entry.reading;
    assert.notEqual(first.reading.id, second.id);
    assert.equal(first.reading.sourceRevision, 4);
    assert.equal(second.sourceRevision, 5);
    assert.equal(second.submission, standalone ? null : 2);
    assert.equal(second.originalId, '0041');
    assert.equal(second.previous, null);
    assert.equal(last(model).start.id, first.reading.id);
    assert.equal(last(model).end.id, second.id);
    assert.equal(last(model).hours, '10.000');
    if (standalone) {
      const answer = { ...item.linked, position: 42 };
      delete answer.reading;
      const before = view(model);
      assert.equal(expect(model.importSubmission(manager, answer, cut)).entry.reading, undefined);
      assert.deepEqual(view(model), before);
    }
  }
});

test('N2 trust boundary rejects forged inputs, checks both assignments even before replay', () => {
  const model = make([{ ...location, operator: op.id, until: time(3) },
    { ...location, operator: 'NV02', from: time(3) }]);
  const d = draft('A', time(2), '125.000');
  const before = state(model);
  assert.equal(model.receive, undefined);
  for (const extra of [{ source: 'WRONG' }, { valid: true }, { unexpected: 1 }, { id: 'R1' },
    { answers: [{ question: 'BAD', value: '0' }] }]) {
    expect(model.submit(op, { ...d, ...extra }, d.at), 'INVALID');
  }
  expect(model.submit(op, { ...d, sourceRevision: 999 }, d.at), 'RELOAD');
  for (const actor of [manager, { ...op, site: 'B' }, { ...op, active: false }]) {
    expect(model.submit(actor, d, d.at), 'DENIED');
  }
  expect(model.submit({ ...op, assigned: ['002'] }, { ...d, asset: '002' }, d.at), 'DENIED');
  assert.deepEqual(state(model), before);
  const accepted = send(model, d);
  assert.deepEqual(accepted.missing, []);
  const stored = state(model);
  for (const actor of [op, { ...op, id: 'NV02' }]) {
    assert.deepEqual(model.submit(actor, d, time(3)), { status: 'DENIED' });
    expect(model.submit(actor, { ...d, key: 'new' }, time(3)), 'DENIED');
  }
  expect(model.view(op, 'A', accepted.id, time(3)), 'DENIED');
  expect(model.periods(op, scope), 'DENIED');
  expect(model.snapshot(op), 'DENIED');
  assert.deepEqual(state(model), stored);
});

test('N2 form history, ignored blank vs zero and exact retry after publication', () => {
  const model = make();
  const d = draft('A', time(1), '125.000');
  const original = send(model, d);
  for (const [key, answers] of [['missing', []], ['null', [{ question: 'Q', value: null }]],
    ['blank', [{ question: 'Q', value: ' ' }]]]) {
    assert.deepEqual(send(model, { ...draft(key, d.at), answers }).missing, ['Q']);
  }
  expect(model.publishForm(manager, { ...form, version: 2, effective: cut }, cut), 'PUBLISHED');
  assert.deepEqual(expect(model.submit(op, d, cut), 'REPLAY').entry, original);
  expect(model.submit(op, { ...d, key: 'new' }, cut), 'RELOAD');
  expect(model.submit(op, { ...d, meter: '126.000' }, cut), 'KEY_REUSED');
  original.reading.value = '999.000';
  d.answers[0].value = 'changed';
  const entry = model.view(manager, scope.site, original.id, cut).entry;
  assert.equal(entry.answers[0].value, '0');
  assert.equal(entry.reading.value, '125.000');
});

test('N2 wrong link is quarantined once without advancing the stream or entering periods', () => {
  for (const patch of [{ site: 'B' }, { asset: '002' }, { submissionId: 'unknown' }, { source: 'WRONG' }]) {
    const model = make();
    switchAt(model);
    const { linked } = imported(cut, '100.000');
    Object.assign(linked.reading, patch);
    const before = view(model);
    for (let n = 0; n < 2; n++) expect(model.importSubmission(manager, linked, cut), 'RECONCILE');
    assert.deepEqual(view(model), before);
    const snap = model.snapshot(manager);
    assert.equal(snap.holds, 1);
    assert.equal(snap.streams[0].position, 40);
    assert.equal(snap.readings.length, 0);
    assert.equal(snap.entryCount, 0);
    expect(model.importReading(manager, imported(cut, '110.000', 42).standalone, cut), 'POSITION');
  }
});

test('N3 rollback at every applicable stage and lost response across all three operations', () => {
  for (const route of ['submit', 'importSubmission', 'importReading']) {
    const internal = route === 'submit';
    const prepare = () => {
      const model = make();
      send(model, draft('initial', time(1), '90.000'));
      if (!internal) switchAt(model);
      return model;
    };
    const { linked, standalone } = imported(cut, '125.000');
    const input = internal ? draft('A01', cut, '125.000') : route === 'importReading' ? standalone : linked;
    const run = (model, fault) => model[route](internal ? op : manager, input, cut, fault);
    const clean = prepare();
    const result = expect(run(clean));
    const committed = state(clean);
    assert.equal(last(clean).hours, '35.000');
    for (const fault of ['after-first-answer', 'after-reading', 'before-periods', 'after-periods', 'lost-response']) {
      if (route === 'importReading' && fault === 'after-first-answer') continue;
      const model = prepare();
      const before = state(model);
      const lost = fault === 'lost-response';
      assert.deepEqual(run(model, fault), { status: lost ? 'LOST_RESPONSE' : 'FAILED' });
      assert.deepEqual(state(model), lost ? committed : before);
      const retry = expect(run(model), lost ? 'REPLAY' : 'ACCEPTED');
      assert.deepEqual(retry.entry ?? retry.reading, result.entry ?? result.reading);
      assert.deepEqual(state(model), committed);
      lock(model, 2, cut);
      const closed = state(model);
      expect(run(model), 'REPLAY');
      assert.deepEqual(state(model), closed);
    }
    if (!internal) {
      expect(clean[route](manager, { ...input, position: 42 }, cut), 'REPLAY');
      const after = state(clean);
      assert.equal(after.sources.streams[0].position, 42);
      assert.deepEqual(after.sources.readingEvents, committed.sources.readingEvents);
      assert.deepEqual(after.sources.entryEvents, committed.sources.entryEvents);
      assert.deepEqual(after.periods, committed.periods);
      const changed = route === 'importReading' ? { ...input, value: '126.000' }
        : { ...input, reading: { ...input.reading, value: '126.000' } };
      expect(clean[route](manager, { ...changed, position: 43 }, cut), 'RECONCILE');
      assert.deepEqual(view(clean), committed.periods);
      assert.equal(clean.snapshot(manager).streams[0].position, 42);
    }
  }
});

function confirm(model, at) {
  const issue = view(model).meterIssue;
  const request = { issue: issue.id, expectedRevision: issue.revision, current: '6.000', elapsed: '7.000',
    key: 'confirm', reason: 'Thay đồng hồ' };
  expect(model.confirm(manager, scope, request, at), 'CONFIRMED');
  return request;
}

for (const external of [false, true]) for (const reverse of [false, true]) for (const over of [false, true]) {
  test('N4 late conflict through close, external=' + external + ', reverse=' + reverse + ', over=' + over, () => {
    const model = make();
    const first = send(model, draft('base', time(1, '06:00:00'), '90.000'));
    assert.equal(first.reading.at, '2026-12-31T23:00:00.000Z');
    for (const h of ['05:59:59', '05:59:59.999']) {
      const early = send(model, draft('early' + h.replace(/\D/g, ''), time(2, h), '999.000'));
      assert.equal(early.reading.at, '2027-01-01T22:59:59.' + (h.endsWith('999') ? '999' : '000') + 'Z');
    }
    send(model, draft('end', time(3), over ? '115.001' : '115.000'));
    const row = last(model);
    assert.equal(row.hours, over ? '25.001' : '25.000');
    assert.equal(row.over25, over);
    lock(model, 3);
    const closed = last(model);
    const values = reverse ? ['101.000', '100.000'] : ['100.000', '101.000'];
    const ids = new Map();
    for (const [i, value] of values.entries()) {
      const point = draft('late' + value.slice(0, 3), time(2), value);
      const before = state(model);
      expect(model.submit(op, point, time(3) + i + 1, 'after-periods'), 'FAILED');
      assert.deepEqual(state(model), before);
      ids.set(value, send(model, point, time(3) + i + 1).reading.id);
    }
    assert.notEqual(ids.get('101.000'), ids.get('100.000'));
    const stale = view(model).proposals.at(-1);
    assert.ok(stale.blocked);
    const issue = view(model).issues.find(i => i.state === 'OPEN');
    const request = { issue: issue.id, expectedRevision: issue.revision, action: 'SELECT',
      selectedId: ids.get('101.000'), key: 'choose', reason: 'Đã kiểm' };
    expect(model.resolve(manager, scope, request, time(3) + 3), 'RESOLVED');
    assert.deepEqual(last(model), closed);
    const proposal = view(model).proposals.at(-1);
    assert.deepEqual(proposal.proposed.map(r => r.hours), ['11.000', over ? '14.001' : '14.000']);
    expect(model.decide(manager, scope, decision(stale), time(3) + 4), 'STALE');
    expect(model.decide(manager, scope, decision(proposal), time(3) + 5), 'SAVED');
    expect(model.decide(manager, scope, decision(proposal), time(3) + 6), 'REPLAY');
    send(model, draft('reset', time(4), '4.000'));
    const change = time(5, '08:00:00');
    if (external) {
      switchAt(model, change);
      expect(model.importSubmission(manager, imported(change, '6.000').linked, change));
    } else send(model, draft('six', change, '6.000'));
    const confirmation = confirm(model, change);
    if (external) expect(model.importReading(manager, imported(time(6), '9.000', 42).standalone, time(6)));
    else send(model, draft('nine', time(6), '9.000'));
    assert.equal(last(model).hours, '3.000');
    lock(model, 6);
    const final = state(model);
    expect(model.confirm(manager, scope, confirmation, time(6)), 'REPLAY');
    assert.deepEqual(state(model), final);
    assert.equal(last(model).state, 'CLOSED');
    assert.deepEqual(view(model).maintenance, facts);
  });
}

test('N4 mixed periods never expose a spurious total on approval or rejection', () => {
  for (const action of ['APPROVE', 'REJECT']) {
    const model = make();
    const now = time(7);
    const record = r => send(model, draft(r.id, Date.parse(r.at), r.value), now);
    mixed.readings.slice(0, 3).forEach(record);
    lock(model, 2, now);
    record(mixed.readings[3]);
    const stale = view(model).proposals.at(-1);
    record(mixed.readings[4]);
    assert.deepEqual(view(model).rows.slice(-2).map(r => r.hours), ['10.000', '17.000']);
    assert.equal(view(model).verifiedTotal, null);
    expect(model.decide(manager, scope, decision(stale), now), 'STALE');
    expect(model.decide(manager, scope, decision(view(model).proposals.at(-1), action), now), 'SAVED');
    assert.equal(view(model).verifiedTotal, action === 'APPROVE' ? '25.000' : null);
  }
});

test('N5 historical replay, new reset and conflict at confirmed anchor preserve closed hours', () => {
  for (const sameAnchor of [false, true]) {
    const model = make();
    for (const [d, v] of [[1, '125.000'], [2, '4.000'], [3, '6.000']]) {
      send(model, draft('r' + d, time(d), v));
    }
    const request = confirm(model, time(3));
    send(model, draft('next', time(4), '9.000'));
    assert.equal(last(model).hours, '3.000');
    lock(model, 4);
    const closed = last(model);
    const earlier = draft('past', time(3) - 1, '5.000');
    const before = state(model);
    expect(model.submit(op, earlier, time(5), 'after-periods'), 'FAILED');
    assert.deepEqual(state(model), before);
    const historical = expect(model.submit(op, earlier, time(5)));
    assert.equal(historical.periodStatus, 'HISTORICAL');
    const saved = state(model);
    assert.equal(saved.periods.historicalReadings.length, 1);
    expect(model.submit(op, earlier, time(5)), 'REPLAY');
    assert.deepEqual(state(model), saved);
    if (sameAnchor) {
      send(model, draft('conflict', time(3), '5.000'), time(5));
      assert.ok(view(model).issues.some(i => i.state === 'OPEN'));
      assert.equal(view(model).proposals.at(-1).blocked, true);
    } else {
      send(model, draft('again', time(5), '1.000'));
      assert.equal(view(model).meterIssue.reason, 'DECREASE');
    }
    const after = state(model);
    expect(model.confirm(manager, scope, request, time(5)), 'REPLAY');
    assert.deepEqual(state(model), after);
    assert.deepEqual(view(model).rows.find(r => r.day === day(4)), closed);
    assert.deepEqual(view(model).meterDecisions.map(d => d.elapsed), ['7.000']);
    assert.deepEqual(view(model).maintenance, facts);
  }
});

test('N2 two sites cannot exchange rows, snapshots, assignments or linked receipts', () => {
  const other = { site: 'B', asset: '002' };
  const second = { ...location, ...other };
  const model = new Intake({
    ...fixtures, locations: [location, second], forms: [form, { ...form, site: 'B' }],
    windows: [...fixtures.windows, { ...second, source: 'INTERNAL', revision: 4 }],
    streams: [{ ...fixtures.streams[0], site: 'A' }],
  }, [{ ...location, operator: op.id }, { ...second, operator: op.id }], facts);
  const otherManager = { ...manager, site: 'B' };
  const a = draft('same', time(1), '100.000');
  const b = { ...a, ...other, meter: '200.000' };
  const first = send(model, a);
  const next = expect(model.submit({ ...op, site: 'B' }, b, b.at)).entry;
  assert.notEqual(first.reading.id, next.reading.id);
  expect(model.periods(otherManager, scope), 'DENIED');
  expect(model.view(otherManager, 'A', first.id, cut), 'DENIED');
  const snap = model.snapshot(otherManager);
  assert.deepEqual(snap.readings, [next.reading]);
  assert.equal(snap.entryCount, 1);
  assert.equal(snap.streams.length, 0);
  assert.equal(snap.readingEvents.length, 1);
  assert.deepEqual(model.snapshot(manager).readings, [first.reading]);
  assert.equal(view(model).maintenance, undefined);
  assert.equal(view(model).rows.length, 1);
  assert.equal(model.periods(otherManager, other).rows[0].end.id, next.reading.id);
  switchAt(model);
  expect(model.importReading(otherManager, { ...imported(cut, '12.000').standalone, ...other }, cut), 'DENIED');
  assert.deepEqual(model.snapshot(otherManager), snap);
});

test('N2 an unbound stream shared by multiple sites cannot advance or reserve the cursor', () => {
  const other = { site: 'B', asset: '002' };
  const second = { ...location, ...other };
  const model = new Intake({
    ...fixtures, locations: [location, second], forms: [form, { ...form, site: 'B' }],
    windows: [location, second].map(item => ({ ...item, source: 'X', revision: 4 })),
  }, []);
  const otherManager = { ...manager, site: 'B' };
  const { standalone, linked } = imported(cut, '100.000');
  const a = model.snapshot(manager);
  const b = model.snapshot(otherManager);
  expect(model.importReading(otherManager, { ...standalone, ...other }, cut), 'DENIED');
  expect(model.importSubmission(manager, linked, cut), 'DENIED');
  assert.deepEqual(model.snapshot(manager), a);
  assert.deepEqual(model.snapshot(otherManager), b);

  const unbound = new Intake({
    ...fixtures, locations: [location, second],
    windows: [location, second].map(item => ({ ...item, source: 'INTERNAL', revision: 4 })),
  }, []);
  switchAt(unbound);
  assert.deepEqual(unbound.snapshot(manager).streams, []);
  expect(unbound.importReading(manager, standalone, cut), 'DENIED');
});

test('N2 invalid reading remains traceable but cannot change the pending meter issue', () => {
  const model = make();
  send(model, draft('start', time(1), '90.000'));
  send(model, draft('drop', time(2), '4.000'));
  switchAt(model);
  const before = view(model);
  assert.ok(before.meterIssue);
  const point = { ...imported(cut, '200.000').standalone, valid: false };
  const result = expect(model.importReading(manager, point, cut));
  assert.equal(result.reading.valid, false);
  assert.deepEqual(view(model), before);
  const snapshot = model.snapshot(manager);
  assert.equal(snapshot.streams[0].position, 41);
  assert.equal(snapshot.readings.length, 3);
  expect(model.importReading(manager, point, cut), 'REPLAY');
  assert.deepEqual(model.snapshot(manager), snapshot);
  expect(model.importReading(manager, { ...point, previous: '0.000', position: 42 }, cut), 'RECONCILE');
  assert.deepEqual(view(model), before);
});

test('N3 nested input and receipt copies do not authorize new or modified readings', () => {
  const model = make();
  switchAt(model);
  const { linked } = imported(cut, '120.000');
  const original = structuredClone(linked);
  for (const field of [{ id: 'R1' }, { sourceRevision: 999 }, { replaced: true }]) {
    expect(model.importSubmission(manager, { ...linked, reading: { ...linked.reading, ...field } }, cut), 'INVALID');
  }
  const entry = expect(model.importSubmission(manager, linked, cut)).entry;
  const saved = state(model);
  entry.reading.value = '999.000';
  linked.reading.value = '888.000';
  model.snapshot(manager).readings[0].value = '777.000';
  assert.equal(expect(model.importSubmission(manager, original, cut), 'REPLAY').entry.reading.value, '120.000');
  assert.deepEqual(state(model), saved);
});
