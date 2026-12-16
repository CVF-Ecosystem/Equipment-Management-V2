import assert from 'node:assert/strict';
import test from 'node:test';
import { selectSource, Sources } from '../../platform/b7/sources.mts';

const start = Date.parse('2027-01-01T00:00:00+07:00');
const cutover = Date.parse('2027-01-02T08:00:00+07:00');
const later = Date.parse('2027-01-02T09:00:00+07:00');
const transfer = Date.parse('2027-01-03T00:00:00+07:00');
const siteA = { site: 'A', asset: '001' };
const siteB = { site: 'B', asset: '001' };
const second = { site: 'A', asset: '002' };
const manager = { id: 'M1', site: 'A', role: 'manager', active: true, assigned: [] };
const operator = { id: 'O1', site: 'A', role: 'operator', active: true, assigned: ['001', '002'] };
const form = {
  site: 'A', id: 'F', version: 1, effective: start, publisher: 'M1',
  questions: [
    { id: 'Q1', label: 'Tình trạng', required: true, ordinal: 1 },
    { id: 'Q2', label: 'Ghi chú', required: false, ordinal: 2 },
  ],
};
const window = (scope, source = 'INTERNAL', from = start, until = null, revision = 4) =>
  ({ ...scope, source, from, until, revision });
const fixtures = ({ switched = false, enabled = true, moved = false } = {}) => ({
  windows: [
    window(siteA, 'INTERNAL', start, switched ? cutover : null),
    ...(switched ? [window(siteA, 'X', cutover, moved ? transfer : null, 5)] : []),
    ...(moved ? [window(siteB, 'INTERNAL', transfer, null, 6)] : []),
    window(second),
  ],
  locations: [
    { ...siteA, from: start, until: moved ? transfer : null },
    ...(moved ? [{ ...siteB, from: transfer, until: null }] : []),
    { ...second, from: start, until: null },
  ],
  forms: [structuredClone(form)],
  streams: [{ namespace: 'sample', id: 'main', source: 'X', position: 40, enabled }],
});
const value = (question, text) => ({ question, value: text });
const internal = (answers = [], extra = {}) => ({
  ...siteA, key: 's1', form: 'F', version: 1, at: cutover - 1, answers, ...extra,
});
const imported = (extra = {}) => ({
  ...siteA, namespace: 'sample', stream: 'main', position: 41, source: 'X', key: '0007',
  originalId: 'legacy-1', at: '2027-01-02T08:00:00+07:00', form: 'F', version: 1,
  answers: [value('Q1', 'Đạt'), value('Q2', '0')], ...extra,
});
const change = (source, extra = {}) => ({
  ...siteA, source, from: cutover, expectedRevision: 4, reason: 'Chuyển ca', ...extra,
});

test('K03 uses occurrence time on both sides of 08:00 and accepts late or reversed arrival', () => {
  for (const order of ['external-first', 'internal-first']) {
    const model = new Sources(fixtures({ switched: true }));
    const actions = [
      () => assert.equal(model.importSubmission(manager, imported(), cutover).entry.origin.revision, 5),
      () => assert.equal(model.submitInternal(operator, internal(), later).entry.origin.revision, 4),
    ];
    if (order === 'internal-first') actions.reverse();
    actions.forEach(run => run());
    assert.equal(model.inspect().entryCount, 2);
  }
  const wrong = new Sources(fixtures({ switched: true }));
  assert.equal(wrong.submitInternal(operator, internal([], { at: cutover }), later).status, 'RECONCILE');
  assert.equal(wrong.importSubmission(manager, imported({ at: '2027-01-02T07:59:59+07:00' }), later).status, 'RECONCILE');
  assert.equal(wrong.inspect().streams[0].position, 40);
  assert.equal(wrong.inspect().entryCount, 0);
});

test('K03 holds gaps, overlapping windows and mismatched scope', () => {
  const closed = window(siteA, 'INTERNAL', start, cutover);
  assert.equal(selectSource([closed, window(second)], siteA, cutover, 'INTERNAL').status, 'RECONCILE');
  assert.equal(selectSource([closed, window(siteB)], siteA, cutover - 1, 'INTERNAL').status, 'RECONCILE');
  assert.equal(selectSource([window(siteB)], siteA, cutover, 'INTERNAL').status, 'RECONCILE');
  assert.deepEqual(selectSource([closed, window(second)], second, cutover, 'INTERNAL'), { status: 'MATCH', revision: 4 });
});

test('K03/K05 disabling X leaves internal intake on vehicle 002 available', () => {
  const model = new Sources(fixtures({ switched: true, enabled: false }));
  const before = model.inspect();
  assert.equal(model.importSubmission(manager, imported(), later).status, 'OFFLINE');
  assert.equal(model.submitInternal(operator, internal([], { at: cutover }), later).status, 'RECONCILE');
  assert.deepEqual(model.inspect(), before);
  assert.equal(model.submitInternal(operator, internal([], { ...second, at: cutover }), later).status, 'ACCEPTED');
});

test('K04 only one change from revision 4 wins, in either order', () => {
  for (const [first, secondSource] of [['X', 'Y'], ['Y', 'X']]) {
    const model = new Sources(fixtures());
    assert.deepEqual(model.switchSource(manager, change(first), cutover), { status: 'CHANGED', revision: 5 });
    const saved = model.inspect();
    assert.equal(model.switchSource({ ...manager, id: 'M2' }, change(secondSource), cutover).status, 'RELOAD');
    assert.deepEqual(model.inspect(), saved);
    assert.equal(saved.windows.find(entry => entry.asset === '001' && entry.revision === 4).until, cutover);
    assert.deepEqual(selectSource(saved.windows, siteA, cutover, first), { status: 'MATCH', revision: 5 });
    assert.equal(saved.sourceEvents.length, 1);
    const [event] = saved.sourceEvents;
    assert.equal(event.before.until, null);
    assert.equal(event.after.from, cutover);
    assert.equal(event.actor, 'M1');
    assert.equal(event.reason, 'Chuyển ca');
    assert.equal(event.recorded, cutover);
  }
});

test('K04 forbidden, invalid and offline changes leave the schedule and history intact', () => {
  const model = new Sources(fixtures());
  const before = model.inspect();
  const disallowed = [
    operator, { ...manager, role: 'technician' }, { ...manager, role: 'admin' },
    { ...manager, active: false }, { ...manager, site: 'B' },
  ];
  for (const actor of disallowed) assert.equal(model.switchSource(actor, change('X'), cutover).status, 'DENIED');
  assert.equal(model.switchSource(manager, change('X', { from: cutover - 1 }), cutover).status, 'INVALID');
  assert.equal(model.switchSource(manager, change('X', { reason: ' \t ' }), cutover).status, 'INVALID');
  assert.equal(model.switchSource(manager, change('X'), cutover, false).status, 'OFFLINE');
  assert.deepEqual(model.inspect(), before);
});

test('K05 staged failure rolls everything back, retry commits once, reordered replay is canonical', () => {
  const model = new Sources(fixtures({ switched: true }));
  const before = model.inspect();
  const draft = imported();
  assert.equal(model.importSubmission(manager, draft, later, 'after-first-answer').status, 'FAILED');
  assert.deepEqual(model.inspect(), before);
  const result = model.importSubmission(manager, draft, later);
  assert.equal(result.status, 'ACCEPTED');
  assert.equal(result.entry.origin.key, '0007');
  assert.equal(result.entry.operator, null);
  assert.equal(result.entry.origin.originalAt, draft.at);
  assert.deepEqual(result.entry.answers, draft.answers);
  const after = model.inspect();
  assert.equal(after.streams[0].position, 41);
  assert.equal(after.entryCount, 1);
  assert.equal(after.receipts, 1);
  assert.equal(after.originalIds, 1);
  assert.equal(after.entryEvents.length, 1);
  draft.answers.reverse();
  assert.deepEqual(model.importSubmission(manager, draft, later + 1000), { status: 'REPLAY', entry: result.entry });
  assert.deepEqual(model.inspect(), after);
  assert.equal(model.importSubmission(manager, { ...draft, position: 42 }, later).status, 'REPLAY');
  assert.equal(model.inspect().streams[0].position, 42);
  assert.equal(model.inspect().entryEvents.length, 1);
  assert.equal(model.importSubmission(manager, { ...draft, position: 40 }, later).status, 'POSITION');
});

test('K05 changed content and original ID collisions hold once and block skipping ahead', () => {
  const model = new Sources(fixtures({ switched: true }));
  const first = model.importSubmission(manager, imported(), later).entry;
  const changes = imported({ position: 42, answers: [value('Q1', 'Khác'), value('Q2', '0')] });
  assert.equal(model.importSubmission(manager, changes, later).status, 'RECONCILE');
  assert.equal(model.importSubmission(manager, changes, later + 1000).status, 'RECONCILE');
  assert.equal(model.inspect().holds, 1);
  assert.equal(model.importSubmission(manager, imported({ position: 43, key: 'new', originalId: 'legacy-2' }), later).status, 'POSITION');
  assert.equal(model.importSubmission(manager, imported({ position: 42, key: 'new' }), later).status, 'RECONCILE');
  assert.equal(model.importSubmission(manager, imported({ position: 42 }), later).status, 'RECONCILE');
  assert.equal(model.inspect().streams[0].position, 41);
  assert.deepEqual(model.view(manager, 'A', first.id, later).entry, first);
});

test('K05 old form, answers and origin site are preserved after publish and transfer', () => {
  const seed = fixtures({ switched: true, moved: true });
  const model = new Sources(seed);
  seed.forms[0].questions[0].label = 'changed outside model';
  seed.windows[1].source = 'untrusted';
  seed.streams[0].position = 500;
  const draft = imported();
  const first = model.importSubmission(manager, draft, later).entry;
  assert.equal(first.form.questions[0].label, form.questions[0].label);
  assert.equal(model.inspect().streams[0].position, 41);
  const form2 = { ...structuredClone(form), version: 2, effective: later + 1 };
  form2.questions[0].label = 'Mẫu mới';
  assert.equal(model.publishForm(manager, form2, later).status, 'PUBLISHED');
  form2.questions[0].label = 'changed outside model';
  first.form.questions[0].label = 'changed result';
  first.answers[0].value = 'changed result';
  draft.answers[0].value = 'changed request';
  const history = model.view(manager, 'A', first.id, transfer).entry;
  assert.equal(history.form.version, 1);
  assert.equal(history.form.questions[0].label, 'Tình trạng');
  assert.deepEqual(history.answers, imported().answers);
  assert.equal(history.site, 'A');
  assert.equal(model.view({ ...manager, site: 'B' }, 'A', first.id, transfer).status, 'DENIED');
  assert.equal(model.view({ ...manager, site: 'B' }, 'B', first.id, transfer).status, 'DENIED');
  assert.deepEqual(model.importSubmission({ ...manager, site: 'B' }, imported({ ...siteB }), transfer), { status: 'DENIED' });
  assert.deepEqual(model.importSubmission(manager, imported(), transfer), { status: 'REPLAY', entry: history });
  const late = imported({ position: 42, originalId: 'old-2', key: '0008' });
  assert.equal(model.importSubmission(manager, late, transfer).entry.form.version, 1);
});

test('K05 checks current read and replay access before returning existing results', () => {
  const model = new Sources(fixtures({ switched: true, moved: true }));
  const external = model.importSubmission(manager, imported(), later).entry;
  const draft = internal();
  const own = model.submitInternal(operator, draft, later).entry;
  const before = model.inspect();
  for (const actor of [{ ...manager, active: false }, { ...manager, site: 'B' }, operator]) {
    assert.deepEqual(model.importSubmission(actor, imported(), later), { status: 'DENIED' });
    assert.deepEqual(model.view(actor, 'A', external.id, later), { status: 'DENIED' });
  }
  const revoked = { ...operator, assigned: [] };
  assert.deepEqual(model.submitInternal(revoked, draft, later), { status: 'DENIED' });
  assert.deepEqual(model.view(revoked, 'A', own.id, later), { status: 'DENIED' });
  assert.deepEqual(model.view({ ...operator, id: 'O2' }, 'A', own.id, later), { status: 'DENIED' });
  assert.equal(model.view(operator, 'A', own.id, later).status, 'FOUND');
  assert.deepEqual(model.submitInternal(operator, draft, transfer), { status: 'DENIED' });
  assert.deepEqual(model.view(operator, 'A', own.id, transfer), { status: 'DENIED' });
  assert.deepEqual(model.inspect(), before);
});

test('K09 internal missing, null and blank are missing only for required questions', () => {
  const model = new Sources(fixtures());
  const cases = [
    [[], ['Q1'], []],
    [[value('Q1', null)], ['Q1'], [value('Q1', null)]],
    [[value('Q1', ' \t'), value('Q2', '')], ['Q1'], [value('Q1', null), value('Q2', null)]],
    [[value('Q1', '0'), value('Q2', null)], [], [value('Q1', '0'), value('Q2', null)]],
  ];
  for (const [index, [answers, missing, normalized]] of cases.entries()) {
    const result = model.submitInternal(operator, internal(answers, { key: String(index) }), later);
    assert.equal(result.status, 'ACCEPTED');
    assert.deepEqual(result.entry.missing, missing);
    assert.deepEqual(result.entry.answers, normalized);
  }
  const after = model.inspect();
  assert.equal(model.submitInternal(operator, internal([value('Q1', null)], { key: '0' }), later).status, 'RECONCILE');
  assert.equal(model.submitInternal(operator, internal([value('Q1', ' ')], { key: '1' }), later).status, 'REPLAY');
  assert.deepEqual(model.inspect(), after);
});

test('K09 malformed answer, unknown or stale version and noncanonical H2 reject the whole draft', () => {
  const model = new Sources(fixtures({ switched: true }));
  const before = model.inspect();
  for (const answers of [[value('Q3', '0')], [value('Q1', null), value('Q1', '0')], [{}]]) {
    assert.equal(model.submitInternal(operator, internal(answers), later).status, 'INVALID');
    assert.equal(model.importSubmission(manager, imported({ answers }), later).status, 'INVALID');
  }
  for (const bad of [' ', ' 0 ', '', 'e\u0301']) {
    assert.equal(model.importSubmission(manager, imported({ answers: [value('Q1', bad)] }), later).status, 'INVALID');
  }
  for (const at of ['2027-02-30T08:00:00+07:00', '2027-01-02T01:00:00Z', '2027-01-02T08:00:00.001+07:00']) {
    assert.equal(model.importSubmission(manager, imported({ at }), later).status, 'INVALID');
  }
  assert.equal(model.submitInternal(operator, internal([], { version: 99 }), later).status, 'INVALID');
  assert.equal(model.importSubmission(manager, imported({ version: 99 }), later).status, 'INVALID');
  assert.deepEqual(model.inspect(), before);
  assert.equal(model.publishForm(manager, { ...form, version: 2, effective: later }, later).status, 'PUBLISHED');
  assert.equal(model.submitInternal(operator, internal(), later).status, 'RELOAD');
  const good = model.importSubmission(manager, imported({ answers: [value('Q1', null), value('Q2', '0')] }), later);
  assert.equal(good.status, 'ACCEPTED');
  assert.deepEqual(good.entry.missing, ['Q1']);
  assert.deepEqual(good.entry.answers, [value('Q1', null), value('Q2', '0')]);
  assert.equal(model.importSubmission(manager, imported({ answers: [value('Q2', '0')] }), later).status, 'RECONCILE');
});
