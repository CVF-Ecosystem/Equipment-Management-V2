import assert from 'node:assert/strict';
import test from 'node:test';
import { Sources } from '../../platform/b7/sources.mts';
import { Handover } from '../../platform/b7/handover.mts';
import { calculate } from '../../platform/b7/hours.mts';
import api from '../../docs/specs/B7_CHECKLIST_API.json' with { type: 'json' };

const scope = { site: 'A', asset: '001' };
const start = Date.parse('2027-01-01T00:00:00+07:00');
const cutover = Date.parse('2027-01-02T08:00:00+07:00');
const transfer = Date.parse('2027-01-03T08:00:00+07:00');
const at = Date.parse('2027-01-02T06:00:00.000+07:00');
const location = { ...scope, from: start, until: null };
const actor = { id: 'NV01', role: 'operator', active: true, site: 'A', assigned: ['001'] };
const manager = { ...actor, id: 'M1', role: 'manager' };
const fixtures = {
  windows: [{ ...location, source: 'INTERNAL', revision: 4 }], locations: [location], streams: [],
  forms: [{ site: 'A', id: 'F', version: 1, effective: start, questions: [{ id: 'Q1', required: true }] }],
};
const examples = Object.values(api).find(values => Array.isArray(values) && values.some(item => item.id === 'accept'));
const draft = (id = 'accept') => {
  const { body: b, key } = examples.find(item => item.id === id);
  return { ...scope, at: Date.parse(b.at), form: b.formId, version: b.formVersion,
    answers: b.answers.map(answer => ({ question: answer.id, value: answer.value })), key, meter: b.meter,
    sourceRevision: b.sourceRevision };
};

test('B7 link exact A01 probe through Sources and Handover records once and rejects changed meter', () => {
  const src = new Sources(fixtures);
  const handover = new Handover(fixtures, [{ ...location, operator: actor.id }]);
  for (const submit of [body => src.submitInternal(actor, body, body.at), body => handover.submit(actor, body, body.at)]) {
    const accepted = submit(draft('accept'));
    assert.equal(accepted.status, 'ACCEPTED');
    assert.equal(accepted.entry.meter, '125.000');
    assert.equal(accepted.entry.origin.revision, 4);
    assert.equal(accepted.entry.reading.submission, accepted.entry.id);
    assert.equal(accepted.entry.reading.sourceRevision, 4);
    assert.equal(accepted.entry.reading.source, 'INTERNAL');
    assert.equal(accepted.entry.reading.valid, true);
    assert.equal(accepted.entry.reading.at, new Date(at).toISOString());
    assert.deepEqual(accepted.entry.answers, [{ question: 'Q1', value: '0' }]);
    assert.deepEqual(submit(draft('retry')), { status: 'REPLAY', entry: accepted.entry });
    assert.deepEqual(submit(draft('changed')), { status: 'KEY_REUSED' });
  }
  const state = src.inspect();
  assert.equal(state.entryCount, 1);
  assert.equal(state.readings.length, 1);
  assert.equal(state.entryEvents.length, 1);
  assert.equal(state.readingEvents.length, 1);
});

test('B7 link adding and dropping a meter changes the key while old answer-only submits replay', () => {
  const src = new Sources(fixtures);
  const { meter, sourceRevision, ...legacy } = draft();
  const plain = src.submitInternal(actor, legacy, at);
  assert.equal(plain.status, 'ACCEPTED');
  assert.ok(!Object.hasOwn(plain.entry, 'meter'));
  assert.equal(src.submitInternal(actor, legacy, at).status, 'REPLAY');
  assert.equal(src.submitInternal(actor, draft(), at).status, 'KEY_REUSED');
  const second = { ...draft(), key: 'second' };
  const accepted = src.submitInternal(actor, second, at);
  assert.equal(accepted.status, 'ACCEPTED');
  assert.equal(src.submitInternal(actor, { ...legacy, key: 'second' }, at).status, 'KEY_REUSED');
  assert.equal(src.submitInternal(actor, { ...second, sourceRevision: 3 }, at).status, 'KEY_REUSED');
  assert.equal(src.inspect().readings.length, 1);
});

test('B7 link validates meter precision, scope, occurrence revision and server-owned fields', () => {
  const src = new Sources(fixtures);
  const snapshot = src.inspect();
  for (const meter of [-1, '125', '125.00', '125.0000', '-125.000', ' 125.000', '0125.000', '9007199254740.992', null]) {
    assert.equal(src.submitInternal(actor, { ...draft(), meter }, at).status, 'INVALID');
  }
  for (const body of [{ source: 'X' }, { sourceId: 'X' }, { submissionId: 'forged' }, { valid: false }, { sourceRevision: undefined }]) {
    assert.equal(src.submitInternal(actor, { ...draft(), ...body }, at).status, 'INVALID');
  }
  const expandedYear = Date.parse('+010000-01-02T06:00:00.000Z');
  assert.equal(src.submitInternal(actor, { ...draft(), at: expandedYear }, expandedYear).status, 'INVALID');
  assert.equal(src.submitInternal(actor, { ...draft(), sourceRevision: 5 }, at).status, 'RELOAD');
  assert.deepEqual(src.inspect(), snapshot);
  assert.equal(src.switchSource(manager, { ...scope, source: 'X', expectedRevision: 4, from: cutover, reason: 'Đổi ca' }, cutover).status, 'CHANGED');
  assert.equal(src.submitInternal(actor, { ...draft(), at: cutover }, cutover).status, 'RECONCILE');
  assert.equal(src.submitInternal(actor, draft(), cutover).status, 'ACCEPTED');
  assert.equal(src.inspect().readings[0].sourceRevision, 4);
});

test('B7 link Handover evaluates current and historical assignment before new entry and retry', () => {
  const handover = new Handover(fixtures, [
    { ...location, operator: actor.id, until: cutover },
    { ...location, operator: 'NV02', from: cutover },
  ]);
  const accepted = handover.submit(actor, draft(), at);
  assert.equal(accepted.status, 'ACCEPTED');
  assert.deepEqual(handover.submit(actor, draft(), cutover), { status: 'DENIED' });
  assert.deepEqual(handover.submit(actor, draft('changed'), cutover), { status: 'DENIED' });
  assert.deepEqual(handover.view(actor, 'A', accepted.entry.id, cutover), { status: 'DENIED' });
  assert.deepEqual(handover.submit({ ...actor, id: 'NV02' }, draft(), cutover), { status: 'DENIED' });
  assert.equal(handover.submit({ ...actor, id: 'NV02' }, { ...draft(), at: cutover }, cutover).status, 'ACCEPTED');
  assert.deepEqual(handover.view(manager, 'A', accepted.entry.id, cutover).entry, accepted.entry);
});

test('B7 link internal stages answers and reading together and emits two typed points for hours', () => {
  const src = new Sources(fixtures);
  const before = src.inspect();
  for (const fault of ['after-first-answer', 'after-reading']) {
    assert.equal(src.submitInternal(actor, draft(), at, fault).status, 'FAILED');
    assert.deepEqual(src.inspect(), before);
  }
  const input = draft();
  const accepted = src.submitInternal(actor, input, at);
  input.meter = '0.000';
  input.answers[0].value = 'changed';
  accepted.entry.reading.value = 'changed return';
  const returned = src.view(actor, 'A', accepted.entry.id, at);
  assert.equal(returned.entry.reading.value, '125.000');
  assert.equal(returned.entry.answers[0].value, '0');
  const next = Date.parse('2027-01-03T06:00:00.000+07:00');
  const second = src.submitInternal(actor, { ...draft(), key: 'next', meter: '128.000', at: next, answers: [] }, next);
  assert.deepEqual(second.entry.missing, ['Q1']);
  assert.equal(calculate(scope, [returned.entry.reading, second.entry.reading]).periods.at(-1).hours, '3.000');
});

const importFixtures = {
  ...fixtures,
  windows: [
    { ...location, until: transfer, source: 'X', revision: 4 },
    { site: 'B', asset: '001', from: transfer, until: null, source: 'X', revision: 5 },
  ],
  locations: [{ ...location, until: transfer }, { site: 'B', asset: '001', from: transfer, until: null }],
  streams: [{ namespace: 'legacy', id: 'main', source: 'X', position: 40, enabled: true }],
};
const imported = {
  ...scope, namespace: 'legacy', stream: 'main', position: 41, source: 'X', key: '0007', originalId: '0001',
  at: '2027-01-02T06:00:00+07:00', form: 'F', version: 1, answers: [{ question: 'Q1', value: '0' }],
};
const meter = {
  ...scope, source: 'X', key: '0007', originalId: '0001', at: imported.at,
  value: '125.000', previous: '120.000', valid: true,
};
const linked = { ...imported, reading: { ...meter, submissionId: imported.originalId } };

test('B7 link imported standalone reading and answer-only same-time submission remain independent by kind', () => {
  const src = new Sources(importFixtures);
  const standalone = { ...imported, ...meter };
  const before = src.inspect();
  assert.equal(src.importReading(manager, standalone, transfer, 'after-reading').status, 'FAILED');
  assert.deepEqual(src.inspect(), before);
  const accepted = src.importReading(manager, standalone, transfer);
  assert.equal(accepted.status, 'ACCEPTED');
  assert.equal(accepted.reading.submission, null);
  assert.equal(accepted.reading.site, 'A');
  assert.equal(accepted.reading.sourceRevision, 4);
  assert.equal(accepted.reading.key, '0007');
  assert.equal(accepted.reading.originalId, '0001');
  assert.equal(src.importReading(manager, standalone, transfer).status, 'REPLAY');
  const answerOnly = src.importSubmission(manager, { ...imported, position: 42 }, transfer);
  assert.equal(answerOnly.status, 'ACCEPTED');
  assert.equal(answerOnly.entry.reading, undefined);
  assert.equal(src.inspect().readings.length, 1);
  assert.equal(src.inspect().streams[0].position, 42);
});

test('B7 link paired import stages both parts, preserves keys and refuses changed reading fields on replay', () => {
  const src = new Sources(importFixtures);
  const before = src.inspect();
  for (const fault of ['after-first-answer', 'after-reading']) {
    assert.equal(src.importSubmission(manager, linked, transfer, fault).status, 'FAILED');
    assert.deepEqual(src.inspect(), before);
  }
  const result = src.importSubmission(manager, linked, transfer);
  assert.equal(result.status, 'ACCEPTED');
  assert.equal(result.entry.reading.submission, result.entry.id);
  assert.equal(result.entry.meter, '125.000');
  assert.equal(result.entry.reading.previous, '120.000');
  assert.deepEqual(src.importSubmission(manager, linked, transfer + 1), { status: 'REPLAY', entry: result.entry });
  const forged = { ...linked, position: 42, reading: { ...linked.reading, namespace: 'different-source-set' } };
  assert.equal(src.importSubmission(manager, forged, transfer).status, 'INVALID');
  assert.equal(src.importReading(manager, { ...imported, ...linked.reading, position: 42 }, transfer).status, 'INVALID');
  assert.deepEqual(src.importSubmission({ ...manager, site: 'B' }, { ...linked, site: 'B' }, transfer), { status: 'DENIED' });
  for (const changes of [{ value: '126.000' }, { previous: null }, { valid: false }, { originalId: '0028' }, { submissionId: '0080' }]) {
    assert.equal(src.importSubmission(manager, { ...linked, reading: { ...linked.reading, ...changes } }, transfer).status, 'RECONCILE');
  }
  assert.equal(src.importSubmission(manager, imported, transfer).status, 'RECONCILE');
  const after = src.inspect();
  assert.equal(after.streams[0].position, 41);
  assert.equal(after.readings.length, 1);
  assert.equal(after.readingReceipts, 1);
  assert.equal(after.readingEvents.length, 1);
  assert.deepEqual(src.view(manager, 'A', result.entry.id, transfer).entry, result.entry);
});

test('B7 link paired reading needs explicit matching submission, source, vehicle and historical site', () => {
  for (const changes of [{ submissionId: undefined }, { submissionId: 'other' }, { source: 'Y' }, { asset: '002' },
    { site: 'B' }, { at: '2027-01-03T08:00:00+07:00' }]) {
    const src = new Sources(importFixtures);
    assert.equal(src.importSubmission(manager, { ...linked, reading: { ...linked.reading, ...changes } }, transfer).status, 'RECONCILE');
    const state = src.inspect();
    assert.equal(state.entryCount, 0);
    assert.equal(state.readings.length, 0);
    assert.equal(state.streams[0].position, 40);
  }
  const src = new Sources(importFixtures);
  assert.equal(src.importSubmission(manager, { ...linked, reading: { ...linked.reading, previous: '1.99' } }, transfer).status, 'INVALID');
  assert.equal(src.importSubmission(manager, { ...linked, reading: { ...linked.reading, valid: 'true' } }, transfer).status, 'INVALID');
  assert.equal(src.importSubmission(manager, { ...linked, reading: { ...linked.reading, at: '2027-01-02T06:00:00Z' } }, transfer).status, 'INVALID');
  assert.equal(src.importSubmission(manager, linked, transfer).status, 'ACCEPTED');
});
