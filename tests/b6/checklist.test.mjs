// B7 in the application, W01 to W04, over HTTP and PostgreSQL with a clock the test sets.
// node --test tests/b6/checklist.test.mjs
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {DAY, march, newKey, replayed, send, vn, world} from './checklist_lib.mjs';

const START = vn('2030-03-31', '09:00');
let app, version = 1;

before(async () => {
  app = await world('checklist', START);
  await app.clone('A-M', 'A-M2', 'Quản lý hai');
  await app.clone('A-NV12', 'A-NV19', 'Vận hành chưa được giao');
}, {timeout: 400_000});
after(async () => { await app?.close(); }, {timeout: 120_000});

const step = (name, run) => test(name, {timeout: 120_000}, run);
const submissions = equipment => `v2/checklist/assets/${equipment}/submissions`;
const entries = async equipment => (await app.rows(`SELECT count(*)::integer AS total FROM checklist_entry n
  JOIN checklist_book b ON (b.site, b.id) = (n.site, n.book) WHERE b.equipment = $1`, [equipment]))[0].total;
const reconcile = async () => (await app.ok('A-M', 'v2/overview')).groups.reconcile;
const hoursOf = async equipment => (await app.figures(equipment)).rows.map(row => [row[0], row[1]]);

// ---------------------------------------------------------------- W01

step('W01: who sees the Checklist, the form an operator is given and the vehicles to choose', async () => {
  for (const [member, shown] of [['A-NV11', '1'], ['A-M', '1'], ['A-NV13', null], ['A-D', null]]) {
    const answer = await app.call(member, 'v2/session');
    assert.equal(answer.headers.get('x-checklist'), shown, member);
  }
  const form = await app.ok('A-NV11', 'v2/checklist/assets/XN-11/form');
  assert.deepEqual(form, {equipment: 'XN-11', formId: 'F-A', formVersion: 1, serverMs: START, arrivedMs: 0,
    limits: {questions: 50, label: 200, value: 500}, questions: [
      {id: 'Q1', label: 'Đèn, còi và tín hiệu hoạt động tốt', required: true},
      {id: 'Q2', label: 'Phanh và tay lái hoạt động tốt', required: true},
      {id: 'Q3', label: 'Không rò rỉ dầu hoặc nước làm mát', required: true},
      {id: 'Q4', label: 'Lốp hoặc xích không hư hỏng', required: true},
      {id: 'Q5', label: 'Ghi chú khác', required: false}]});
  assert.deepEqual((await app.ok('A-NV11', 'v2/checklist/assets')).assets.map(item => item.id), ['XN-11', 'XN-12']);
  assert.deepEqual((await app.ok('B-NV11', 'v2/checklist/assets')).assets.map(item => item.id), ['XN-21']);
  // A manager is told the history of the form; the other site has its own.
  const manager = await app.ok('A-M', 'v2/checklist/form');
  assert.equal(manager.formVersion, 1);
  assert.equal(manager.versions.length, 1);
  assert.equal(manager.example, undefined);
  assert.equal((await app.ok('B-M', 'v2/checklist/form')).formId, 'F-B');
});

step('W01: the receipt, a blank answer and "0" are different, and a sending without a meter', async () => {
  const equipment = await app.vehicle('T1');
  const receipt = await app.ok('A-NV11', submissions(equipment), app.body(march(1), '06:10', '125.000',
    {answers: [{id: 'Q1', value: '0'}, {id: 'Q2', value: '   '}, {id: 'Q3', value: null}]}));
  const {id, ...rest} = receipt;
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.deepEqual(rest, {equipment, received: true, atMs: vn(march(1), '06:10'), receivedMs: START, formVersion: 1,
    meter: '125.000', meterChanged: false, missing: ['Q2', 'Q3', 'Q4'], calculation: 'CALCULATED', calculationReason: null});
  const view = await app.ok('A-NV11', `v2/checklist/submissions/${id}`);
  assert.deepEqual(view.answers.slice(0, 3), [{id: 'Q1', value: '0'}, {id: 'Q2', value: null}, {id: 'Q3', value: null}]);
  assert.equal(view.operator, undefined, 'an operator is told no name');
  assert.equal(view.names, undefined);
  const seen = await app.ok('A-M', `v2/checklist/submissions/${id}`);
  assert.equal(seen.operator, 'A-NV11');
  assert.deepEqual(Object.keys(seen.names), ['A-NV11']);
  const without = await app.submit(equipment, march(1), '07:00', null);
  assert.deepEqual([without.meter, without.calculation, without.calculationReason], [null, 'UNUSED', 'NO_METER']);
  const later = await app.submit(equipment, march(1), '08:00', '126.000');
  assert.deepEqual([later.calculation, later.calculationReason], ['UNUSED', 'NOT_DAILY']);
  const list = await app.ok('A-NV11', `${submissions(equipment)}?from=2030-03-01&through=2030-03-01`);
  assert.deepEqual(list.items.map(item => [item.atMs, item.meter]),
    [[vn(march(1), '08:00'), '126.000'], [vn(march(1), '07:00'), null], [vn(march(1), '06:10'), '125.000']]);
  assert.equal(list.names, undefined);
  assert.equal(list.items.every(item => item.operator === undefined), true);
});

step('W01: two people with one vehicle: each sees only their own sendings, and only through that vehicle', async () => {
  const equipment = await app.vehicle('T6'), other = await app.vehicle('T7');
  await app.ok('A-M', 'v2/grants', {member: 'A-NV12', equipment, startMs: START - DAY, endMs: START + DAY, reason: 'Giao tạm'});
  const first = await app.submit(equipment, march(1), '06:10', '10.000');
  const month = `${submissions(equipment)}?from=2030-03-01&through=2030-03-31`;
  assert.deepEqual((await app.ok('A-NV12', month)).items, []);
  await app.refused(404, 'NOT_FOUND', 'A-NV12', `v2/checklist/submissions/${first.id}`);
  const second = await app.submit(equipment, march(31), '08:00', '40.000', {member: 'A-NV12'});
  assert.deepEqual((await app.ok('A-NV12', month)).items.map(item => item.id), [second.id]);
  assert.deepEqual((await app.ok('A-NV11', month)).items.map(item => item.id), [first.id]);
  assert.deepEqual((await app.ok('A-M', month)).items.map(item => [item.id, item.operator]),
    [[second.id, 'A-NV12'], [first.id, 'A-NV11']]);

  // A decision reaches only what belongs to the vehicle and the book it names.
  await app.submit(other, march(1), '06:10', '10.000');
  const {book} = await app.issues(other);
  await app.refused(404, 'NOT_FOUND', 'A-M', `v2/checklist/assets/${other}/submissions/${first.id}/mark`,
    {book, marked: true, reason: 'Nhầm xe'});
  const {book: own} = await app.issues(equipment);
  for (const view of ['issues', 'periods', 'submissions']) {
    await app.refused(404, 'NOT_FOUND', 'A-M', `v2/checklist/assets/${other}/${view}?book=${own}`);
    await app.refused(404, 'NOT_FOUND', 'A-M', `v2/checklist/assets/${other}/${view}?book=%00`);
  }
});

step('W01: one key, one submission: repeated, changed, a day later, and four at once', async () => {
  const equipment = await app.vehicle('T2'), key = newKey();
  const body = app.body(march(2), '06:10', '125.000');
  const first = await app.call('A-NV11', submissions(equipment), body, key);
  assert.equal(first.status, 201);
  const again = await app.call('A-NV11', submissions(equipment), body, key);
  assert.deepEqual([again.status, again.body], [200, first.body]);
  await app.refused(409, 'KEY_REUSED', 'A-NV11', submissions(equipment), {...body, meter: '126.000'}, key);
  await app.at(START + DAY + 3_600_000);
  const late = await app.call('A-NV11', submissions(equipment), body, key);
  assert.deepEqual([late.status, late.body], [200, first.body]);
  await app.at(START);
  assert.equal(await entries(equipment), 1);

  const other = await app.vehicle('T3'), shared = newKey();
  // Holding the vehicle keeps all four inside their transactions until they are certainly together.
  const held = await app.hold(`SELECT 1 FROM equipment WHERE site = 'A' AND id = $1 FOR UPDATE`, [other]);
  await app.token('A-NV11');
  const sent = [0, 1, 2, 3].map(() => app.call('A-NV11', submissions(other), app.body(march(2), '06:10', '50.000'), shared));
  await app.waiting(4);
  await held.release();
  const answers = await Promise.all(sent);
  assert.deepEqual(answers.map(item => item.status).sort(), [200, 200, 200, 201]);
  assert.equal(new Set(answers.map(item => item.body.id)).size, 1);
  assert.equal(await entries(other), 1);
});

step('W03: two different keys at once on a vehicle that has no book yet are both accepted, in one book', async () => {
  const equipment = await app.vehicle('T4');
  await app.token('A-NV11');
  // Both have to wait at the moment of creating the book.
  const held = await app.hold('LOCK TABLE checklist_book IN EXCLUSIVE MODE');
  const sent = ['70.000', '71.000'].map((meter, index) =>
    app.call('A-NV11', submissions(equipment), app.body(march(2), `06:1${index}`, meter)));
  await app.waiting(2);
  await held.release();
  assert.deepEqual((await Promise.all(sent)).map(item => item.status), [201, 201]);
  assert.deepEqual(await app.rows('SELECT seq FROM checklist_book WHERE equipment = $1', [equipment]), [{seq: 2}]);
});

step('W01: the person must have had the vehicle when the meter was read and when the sending arrives', async () => {
  const day = march(10), equipment = await app.vehicle('G1', null);
  const grant = async (vehicle, from, to) => (await app.ok('A-M', 'v2/grants',
    {member: 'A-NV12', equipment: vehicle, startMs: vn(day, from), endMs: vn(day, to), reason: 'Giao tạm'})).id;
  const send_ = (vehicle, time) => app.call('A-NV12', submissions(vehicle), app.body(day, time, '10.000'));
  const answer = async (vehicle, time) => { const got = await send_(vehicle, time); return [got.status, got.body.code]; };
  await app.at(vn(day, '07:00'));
  await grant(equipment, '08:00', '10:00');
  await grant(equipment, '11:00', '12:00');
  assert.deepEqual(await answer(equipment, '07:00'), [404, 'NOT_FOUND'], 'not yet at arrival');
  await app.at(vn(day, '08:00'));
  assert.deepEqual(await answer(equipment, '07:59:59.999'), [403, 'NOT_ASSIGNED_THEN']);
  assert.equal((await send_(equipment, '08:00:00.000')).status, 201);
  await app.at(vn(day, '09:59:59.999'));
  assert.equal((await send_(equipment, '09:59:59.999')).status, 201);
  await app.at(vn(day, '10:00'));
  assert.deepEqual(await answer(equipment, '09:00'), [404, 'NOT_FOUND'], 'had it then, not on arrival');
  await app.at(vn(day, '11:00'));
  assert.deepEqual(await answer(equipment, '10:00'), [403, 'NOT_ASSIGNED_THEN']);
  assert.equal((await send_(equipment, '09:30')).status, 201, 'had it then and has it now');
  assert.equal((await send_(equipment, '11:00')).status, 201);
  assert.equal(await entries(equipment), 4);

  const revoked = await app.vehicle('G2', null);
  const first = await grant(revoked, '08:00', '12:00');
  await grant(revoked, '13:00', '14:00');
  await app.at(vn(day, '09:00'));
  await app.ok('A-M', `v2/grants/${first}/revoke`, {});
  await app.at(vn(day, '13:00'));
  assert.deepEqual(await answer(revoked, '09:00'), [403, 'NOT_ASSIGNED_THEN']);
  assert.equal((await send_(revoked, '08:59:59.999')).status, 201);

  // An official assignment cancelled at 09:00 counts for what happened before that moment.
  const cancelled = await app.vehicle('G3', 'NV12');
  await app.db.query('UPDATE catalog_assignment SET cancelled_ms = $2 WHERE equipment = $1', [cancelled, vn(day, '09:00')]);
  await grant(cancelled, '13:00', '14:00');
  assert.deepEqual(await answer(cancelled, '09:00'), [403, 'NOT_ASSIGNED_THEN']);
  assert.equal((await send_(cancelled, '08:59:59.999')).status, 201);
  await app.at(START);
});

step('W01: what is refused writes nothing', async () => {
  const equipment = await app.vehicle('T5'), path = submissions(equipment);
  const body = app.body(march(3), '06:10', '10.000');
  await app.refused(400, 'FUTURE', 'A-NV11', path, {...body, atMs: START + 1});
  await app.refused(400, 'UNKNOWN_QUESTION', 'A-NV11', path, {...body, answers: [{id: 'Q9', value: 'x'}]});
  await app.refused(400, 'UNKNOWN_FORM', 'A-NV11', path, {...body, formVersion: 2});
  await app.refused(400, 'UNKNOWN_FORM', 'A-NV11', path, {...body, formId: 'F-B'});
  for (const wrong of [{meter: '10'}, {meter: '-1.000'}, {meter: 10}, {meterChanged: true, meter: null},
    {answers: [{id: 'Q1', value: 'x'}, {id: 'Q1', value: 'y'}]}, {answers: [{id: 'Q1', value: 'x'.repeat(501)}]},
    {atMs: '1'}, {extra: 1}]) {
    await app.refused(400, 'INVALID', 'A-NV11', path, {...body, ...wrong});
  }
  const token = await app.token('A-NV11');
  const big = await send(app.server.base, path, token, {...body, padding: 'x'.repeat(131_072)});
  assert.deepEqual([big.status, big.body.code], [413, 'SIZE']);
  const keyless = await send(app.server.base, path, token, body, '');
  assert.equal(keyless.status, 400);
  assert.equal(await entries(equipment), 0);
});

// ---------------------------------------------------------------- W03: the daily point and the 25 hours

step('W03: 05:59:59.999 is no daily point, 06:00:00.000 is; 25.000 hours pass and 25.001 are marked', async () => {
  for (const [code, value, over] of [['N1', '125.000', false], ['N2', '125.001', true]]) {
    const equipment = await app.vehicle(code);
    await app.submit(equipment, march(1), '06:00:00.000', '100.000');
    const early = await app.submit(equipment, march(2), '05:59:59.999', '105.000');
    assert.deepEqual([early.calculation, early.calculationReason], ['UNUSED', 'BEFORE_06']);
    await app.submit(equipment, march(2), '06:00:00.000', value);
    // The same figure at the same instant from a second sending is still one daily point.
    await app.submit(equipment, march(2), '06:00:00.000', value);
    const view = await app.periods(equipment);
    assert.deepEqual(view.rows.map(row => [row.day, row.hours, row.over25]),
      [[march(1), null, false], [march(2), over ? '25.001' : '25.000', over]], code);
    assert.equal(view.baseline, march(1));
    assert.equal(view.total, over ? '25.001' : '25.000', 'the first point is where counting begins');
    assert.equal(view.needsReconciliation, false);
    assert.equal(view.rows[1].start.value, '100.000');
    assert.equal(view.rows[1].end.operator, 'A-NV11');
  }
});

// ---------------------------------------------------------------- W04

step('W04 K01: two figures at one instant wait; choosing 101 gives 11 hours, leaving both out gives 13', async () => {
  const prepare = async code => {
    const equipment = await app.vehicle(code);
    await app.submit(equipment, march(1), '06:00', '90.000');
    const a = await app.submit(equipment, march(2), '06:05:10', '100.000');
    const b = await app.submit(equipment, march(2), '06:05:10', '101.000');
    await app.submit(equipment, march(2), '06:05:11', '103.000');
    assert.deepEqual([b.calculation, b.calculationReason], ['HELD', 'CONFLICT']);
    return {equipment, a, b};
  };
  assert.deepEqual(await reconcile(), []);
  const one = await prepare('K1'), two = await prepare('K1b');
  assert.deepEqual((await reconcile()).map(item => [item.code, item.conflicts]), [['K1', 1], ['K1b', 1]]);
  const view = await app.issues(one.equipment);
  assert.equal(view.review, true);
  assert.deepEqual(view.groups.map(group => [group.state, group.day, group.candidates.map(item => item.value)]),
    [['OPEN', march(2), ['100.000', '101.000']]]);
  const [group] = view.groups;
  let figures = await app.figures(one.equipment);
  assert.deepEqual(figures.rows.map(row => [row[0], row[1]]), [['01', 'MISSING_START'], ['02', 'CONFLICT']]);
  assert.deepEqual([figures.total, figures.needs], [null, true]);
  const chosen = group.candidates[1].reading;
  const decide = {book: view.book, expectedRevision: group.revision, action: 'SELECT', selected: chosen};
  const path = `v2/checklist/assets/${one.equipment}/issues/${group.id}/decisions`;
  await app.refused(400, 'REASON_REQUIRED', 'A-M', path, {...decide, reason: '   '});
  await app.refused(409, 'STALE', 'A-M', path, {...decide, expectedRevision: group.revision + 1, reason: 'Sai bản'});
  assert.equal(await entries(one.equipment), 4, 'nothing written by either refusal');
  await app.ok('A-M', path, {...decide, reason: 'Theo sổ giao ca'});
  figures = await app.figures(one.equipment);
  assert.deepEqual([figures.rows[1].slice(0, 2), figures.total, figures.needs], [['02', '11.000'], '11.000', false]);
  await app.resolve(two.equipment, 'EXCLUDE_ALL');
  assert.deepEqual(await hoursOf(two.equipment), [['01', 'MISSING_START'], ['02', '13.000']]);
  assert.deepEqual(await reconcile(), [], 'both handled');
  const history = (await app.issues(one.equipment)).history;
  assert.deepEqual(history.map(item => [item.kind, item.actor, item.data.reason]), [['RESOLVE', 'A-M', 'Theo sổ giao ca']]);
});

step('W04: two managers decide the same conflict at once and only one of them does', async () => {
  const equipment = await app.vehicle('K1c');
  await app.submit(equipment, march(1), '06:00', '90.000');
  await app.submit(equipment, march(2), '06:05', '100.000');
  await app.submit(equipment, march(2), '06:05', '101.000');
  const view = await app.issues(equipment), [group] = view.groups;
  const path = `v2/checklist/assets/${equipment}/issues/${group.id}/decisions`;
  const body = index => ({book: view.book, expectedRevision: group.revision, action: 'SELECT',
    selected: group.candidates[index].reading, reason: 'Quyết định đồng thời'});
  await app.token('A-M'), await app.token('A-M2');
  const held = await app.hold('SELECT 1 FROM checklist_book WHERE equipment = $1 FOR UPDATE', [equipment]);
  const sent = [app.call('A-M', path, body(0)), app.call('A-M2', path, body(1))];
  await app.waiting(2);
  await held.release();
  const answers = await Promise.all(sent);
  assert.deepEqual(answers.map(item => item.status).sort(), [201, 409], JSON.stringify(answers.map(item => item.body)));
  assert.equal(await entries(equipment), 4);
});

step('W04 K06, open periods: a late reading replaces 25 hours by 10 and 15', async () => {
  const equipment = await app.vehicle('K6');
  await app.submit(equipment, march(1), '06:10', '100.000');
  await app.submit(equipment, march(3), '06:10', '125.000');
  assert.deepEqual(await hoursOf(equipment), [['01', 'MISSING_START'], ['03', '25.000']]);
  await app.submit(equipment, march(2), '06:10', '110.000');
  const figures = await app.figures(equipment);
  assert.deepEqual(figures.rows, [['01', 'MISSING_START', 'OPEN'], ['02', '10.000', 'OPEN'], ['03', '15.000', 'OPEN']]);
  assert.equal(figures.total, '25.000');
});

step('W04 K06, closed period: 25 hours stay until approved, once, and are never added to the new parts', async () => {
  const prepare = async code => {
    const equipment = await app.vehicle(code);
    await app.submit(equipment, march(1), '06:10', '100.000');
    await app.submit(equipment, march(3), '06:10', '125.000');
    const closed = await app.lock(equipment, march(3));
    assert.equal(closed.state, 'CLOSED');
    assert.equal(closed.closedBy, 'A-M');
    await app.submit(equipment, march(2), '06:10', '110.000');
    return equipment;
  };
  const equipment = await prepare('K6c');
  let view = await app.periods(equipment);
  assert.deepEqual(view.rows.map(row => [row.day.slice(8), row.hours, row.state]).at(-1), ['03', '25.000', 'CLOSED']);
  // The parts still join the same two ends, so the closed 25 can be shown as the total while they wait.
  assert.deepEqual([view.total, view.needsReconciliation], ['25.000', false]);
  const [proposal] = view.proposals;
  assert.equal(proposal.delta, '0.000');
  assert.deepEqual([proposal.state, proposal.old.hours, proposal.proposed.map(row => row.hours)],
    ['PENDING', '25.000', ['10.000', '15.000']]);
  assert.equal(proposal.canApprove, true);
  assert.equal((await reconcile()).find(item => item.id === equipment).proposals, 1);
  const path = `v2/checklist/assets/${equipment}/proposals/${proposal.id}/decisions`;
  const body = {book: view.book, expectedRevision: proposal.revision, action: 'APPROVE', reason: 'Đúng thực tế'};
  await app.refused(400, 'REASON_REQUIRED', 'A-M', path, {...body, reason: ''});
  const key = newKey();
  const approved = await app.call('A-M', path, body, key);
  assert.equal(approved.status, 201);
  const repeated = await app.call('A-M', path, body, key);
  assert.deepEqual([repeated.status, repeated.body], [200, approved.body]);
  assert.equal((await app.call('A-M', path, body)).status, 409);
  view = await app.periods(equipment);
  assert.deepEqual(view.rows.map(row => row.hours), [null, '10.000', '15.000']);
  assert.equal(view.total, '25.000', 'not 50');

  const rejected = await prepare('K6r');
  const before = await app.periods(rejected);
  await app.ok('A-M', `v2/checklist/assets/${rejected}/proposals/${before.proposals[0].id}/decisions`,
    {book: before.book, expectedRevision: before.proposals[0].revision, action: 'REJECT', reason: 'Giữ số đã chốt'});
  const kept = await app.periods(rejected);
  assert.equal(kept.rows.find(row => row.day === march(3)).hours, '25.000');

  // A branch without the reading of day 2: an earlier one of day 3 changes the closed figure by one hour.
  const branch = await app.vehicle('K6b');
  await app.submit(branch, march(1), '06:10', '100.000');
  await app.submit(branch, march(3), '06:10', '125.000');
  await app.lock(branch, march(3));
  await app.submit(branch, march(3), '06:05', '126.000');
  const [change] = (await app.periods(branch)).proposals;
  assert.deepEqual([change.delta, change.proposed.map(row => [row.hours, row.over25])], ['1.000', [['26.000', true]]]);
});

step('W04 K06b: two late readings, the first proposal gives way to the second, step by step', async () => {
  const prepare = async code => {
    const equipment = await app.vehicle(code);
    await app.submit(equipment, march(1), '06:10', '100.000');
    await app.submit(equipment, march(2), '06:10', '110.000');
    await app.submit(equipment, march(3), '06:10', '125.000');
    await app.lock(equipment, march(2));
    return equipment;
  };
  // [closed hours of the period ending day 2, open hours to day 3, hours proposed for the closed one, total]
  const state = async equipment => {
    const view = await app.periods(equipment);
    const pending = view.proposals.filter(item => item.state === 'PENDING');
    return [view.rows.find(row => row.day === march(2)).hours, view.rows.find(row => row.day === march(3)).hours,
      pending.map(item => item.proposed.find(row => row.day === march(2)).hours), view.total];
  };
  const equipment = await prepare('K6d'), other = await prepare('K6e');
  assert.deepEqual(await state(equipment), ['10.000', '15.000', [], '25.000']);
  let first;
  for (const vehicle of [equipment, other]) {
    await app.submit(vehicle, march(2), '06:05', '109.000');
    assert.deepEqual(await state(vehicle), ['10.000', '16.000', ['9.000'], null]);
    if (vehicle === equipment) first = (await app.periods(vehicle)).proposals[0];
    await app.submit(vehicle, march(2), '06:02', '108.000');
    assert.deepEqual(await state(vehicle), ['10.000', '17.000', ['8.000'], null]);
  }
  const view = await app.periods(equipment);
  const [second] = view.proposals.filter(item => item.state === 'PENDING');
  const decide = (vehicle, book, proposal, action) => app.call('A-M',
    `v2/checklist/assets/${vehicle}/proposals/${proposal.id}/decisions`,
    {book, expectedRevision: proposal.revision, action, reason: 'Theo biên bản'});
  const stale = await decide(equipment, view.book, first, 'APPROVE');
  assert.deepEqual([stale.status, stale.body.code], [409, 'STALE']);
  assert.equal((await decide(equipment, view.book, second, 'APPROVE')).status, 201);
  assert.deepEqual(await state(equipment), ['8.000', '17.000', [], '25.000']);
  const refused = await app.periods(other);
  assert.equal((await decide(other, refused.book, refused.proposals.find(item => item.state === 'PENDING'), 'REJECT')).status, 201);
  assert.deepEqual(await state(other), ['10.000', '17.000', [], null]);
  assert.equal((await app.periods(other)).needsReconciliation, true);
});

// ---------------------------------------------------------------- W02

step('W02: two managers publish from version 1: one makes version 2, the other is told it is out of date', async () => {
  const equipment = await app.vehicle('F1');
  const old = await app.submit(equipment, march(4), '06:10', '10.000');
  const questions = [{id: 'Q1', label: 'Đèn hoạt động đầu ca', required: true}, {label: 'Còi', required: false}];
  const publish = {expectedVersion: 1, questions, reason: 'Đổi mẫu ca sáng'};
  const path = 'v2/checklist/forms/F-A/versions';
  await app.refused(400, 'REASON_REQUIRED', 'A-M', path, {...publish, reason: ' '});
  await app.refused(400, 'INVALID', 'A-M', path, {...publish, questions: []});
  await app.refused(400, 'INVALID', 'A-M', path, {...publish, questions: [{label: 'x'.repeat(201), required: true}]});
  await app.refused(404, 'NOT_FOUND', 'A-M', 'v2/checklist/forms/F-B/versions', publish);
  await app.token('A-M'), await app.token('A-M2');
  const held = await app.hold(`SELECT pg_advisory_xact_lock(hashtextextended('checklist-form:A', 0))`);
  const keys = [newKey(), newKey()];
  const sent = ['A-M', 'A-M2'].map((member, index) => app.call(member, path, publish, keys[index]));
  await app.waiting(2);
  await held.release();
  const answers = await Promise.all(sent);
  assert.deepEqual(answers.map(item => item.status).sort(), [201, 409]);
  const winner = answers.findIndex(item => item.status === 201);
  assert.deepEqual(answers[winner].body, {formId: 'F-A', formVersion: 2});
  assert.equal(answers[1 - winner].body.code, 'STALE');
  const again = await app.call(['A-M', 'A-M2'][winner], path, publish, keys[winner]);
  assert.deepEqual([again.status, again.body], [200, answers[winner].body]);
  version = 2;

  // What was typed on the old form is refused whole, so that it can be looked at again and sent.
  const before = await entries(equipment);
  await app.refused(409, 'FORM_CHANGED', 'A-NV11', submissions(equipment), app.body(march(5), '06:10', '12.000'));
  assert.equal(await entries(equipment), before);
  const form = await app.ok('A-NV11', `v2/checklist/assets/${equipment}/form`);
  assert.deepEqual([form.formVersion, form.questions],
    [2, [questions[0], {id: 'Q6', label: 'Còi', required: false}]]);
  const sentAgain = await app.ok('A-NV11', submissions(equipment), {formId: 'F-A', formVersion: 2,
    atMs: vn(march(5), '06:10'), meter: '12.000', answers: [{id: 'Q1', value: 'Đạt'}]});
  assert.deepEqual(sentAgain.missing, []);
  const shown = await app.ok('A-NV11', `v2/checklist/submissions/${old.id}`);
  assert.equal(shown.formVersion, 1);
  assert.equal(shown.questions[0].label, 'Đèn, còi và tín hiệu hoạt động tốt');
  const list = await app.ok('A-M', `${submissions(equipment)}?from=2030-03-01&through=2030-03-31`);
  assert.deepEqual(Object.keys(list.forms), ['1', '2']);
});

step('W02: the largest form and the largest answers fit', async () => {
  const equipment = await app.vehicle('F2');
  const questions = Array.from({length: 50}, (_, index) => ({id: 'L' + index, label: 'ệ'.repeat(200), required: true}));
  const published = await app.ok('A-M', 'v2/checklist/forms/F-A/versions', {expectedVersion: version, questions, reason: 'Mẫu lớn'});
  version = published.formVersion;
  const receipt = await app.ok('A-NV11', submissions(equipment), {formId: 'F-A', formVersion: version,
    atMs: vn(march(5), '06:10'), meter: '1.000', answers: questions.map(({id}) => ({id, value: 'ộ'.repeat(500)}))});
  assert.deepEqual(receipt.missing, []);
  const back = await app.ok('A-M', `v2/checklist/submissions/${receipt.id}`);
  assert.equal(back.answers.length, 50);
  assert.equal(back.answers[0].value.length, 500);
});

// ---------------------------------------------------------------- the 80 permission cells

step('W01: the 80 permission cells, and a refusal writes nothing', async () => {
  const actors = ['operator', 'temporary', 'unassigned', 'manager', 'technician', 'admin', 'outsideManager', 'expired'];
  const who = {operator: 'A-NV11', temporary: 'A-NV12', unassigned: 'A-NV19', manager: 'A-M', technician: 'A-NV13',
    admin: 'A-D', outsideManager: 'B-M', expired: 'A-NV11'};
  const matrix = {
    form: [200, 200, 404, 200, 403, 403, 404, 401], submit: [201, 201, 404, 403, 403, 403, 403, 401],
    view: [200, 200, 404, 200, 403, 403, 404, 401], publish: [403, 403, 403, 201, 403, 403, 404, 401],
    issues: [403, 403, 403, 200, 403, 403, 404, 401], resolve: [403, 403, 403, 201, 403, 403, 404, 401],
    meter: [403, 403, 403, 201, 403, 403, 404, 401], periods: [403, 403, 403, 200, 403, 403, 404, 401],
    lock: [403, 403, 403, 200, 403, 403, 404, 401], decide: [403, 403, 403, 201, 403, 403, 404, 401],
  };
  // A vehicle for each decision, so that the manager's cell has something real to decide.
  const form = await app.ok('A-M', 'v2/checklist/form');
  const answers = [];
  const put = (vehicle, day, meter, extra = {}) => app.ok('A-NV11', submissions(vehicle),
    {formId: 'F-A', formVersion: form.formVersion, atMs: vn(march(day), '06:10'), meter, answers, ...extra});
  const main = await app.vehicle('M1'), meter = await app.vehicle('M2'), proposal = await app.vehicle('M3');
  await app.ok('A-M', 'v2/grants', {member: 'A-NV12', equipment: main, startMs: START - DAY, endMs: START + 30 * DAY,
    reason: 'Giao tạm'});
  await put(main, 1, '90.000');
  await put(main, 2, '100.000');
  await put(main, 2, '101.000');
  await put(meter, 1, '100.000');
  await put(meter, 2, '5.000');
  await put(proposal, 1, '100.000');
  await put(proposal, 3, '125.000');
  await app.lock(proposal, march(3));
  await put(proposal, 2, '110.000');
  await put(main, 3, '110.000');

  const books = {};
  for (const vehicle of [main, meter, proposal]) books[vehicle] = (await app.issues(vehicle)).book;
  const group = (await app.issues(main)).groups[0];
  const issue = (await app.issues(meter)).meter;
  const change = (await app.periods(proposal)).proposals[0];
  const own = {};
  const base = `v2/checklist/`;
  const requests = {
    form: actor => [`${base}assets/${main}/form`],
    submit: actor => [submissions(main), {formId: 'F-A', formVersion: form.formVersion, atMs: START - DAY, answers}],
    view: actor => [`${base}submissions/${own[actor] ?? own.operator}`],
    publish: () => [`${base}forms/F-A/versions`, {expectedVersion: form.formVersion, reason: 'Ô quyền',
      questions: [{label: 'Câu', required: false}]}],
    issues: () => [`${base}assets/${main}/issues`],
    resolve: () => [`${base}assets/${main}/issues/${group.id}/decisions`,
      {book: books[main], expectedRevision: group.revision, action: 'EXCLUDE_ALL', reason: 'Ô quyền'}],
    meter: () => [`${base}assets/${meter}/meter`, {book: books[meter], issue: issue.issue,
      expectedRevision: issue.revision, elapsed: '4.000', current: '5.000', reason: 'Ô quyền'}],
    periods: () => [`${base}assets/${main}/periods?from=2030-03-01&through=2030-03-31`],
    lock: async () => [`${base}assets/${main}/periods/${march(3)}/close`, {book: books[main],
      expectedRevision: (await app.periods(main)).rows.find(item => item.day === march(3)).revision}],
    decide: () => [`${base}assets/${proposal}/proposals/${change.id}/decisions`,
      {book: books[proposal], expectedRevision: change.revision, action: 'APPROVE', reason: 'Ô quyền'}],
  };
  const written = async () => (await app.rows(`SELECT (SELECT count(*) FROM checklist_entry)::integer +
    (SELECT count(*) FROM checklist_form)::integer + (SELECT count(*) FROM checklist_request)::integer AS total`))[0].total;
  const tokens = {};
  for (const actor of actors) tokens[actor] = await app.signIn(who[actor]);
  // The expired session is one signed in long before the others.
  await app.at(START - 9 * 3_600_000);
  tokens.expired = await app.signIn(who.expired);
  await app.at(START);
  let cells = 0;
  for (const [operation, expected] of Object.entries(matrix)) {
    // Refusals first, so that the one who may do it finds it still to be done.
    const order = actors.map((actor, index) => [actor, expected[index]]).sort((a, b) => Number(a[1] < 300) - Number(b[1] < 300));
    for (const [actor, status] of order) {
      const [path, body] = await requests[operation](actor);
      const before = await written();
      const answer = await send(app.server.base, path, tokens[actor], body);
      assert.equal(answer.status, status, `${operation} by ${actor}: ${JSON.stringify(answer.body)}`);
      if (status >= 300 || body === undefined) assert.equal(await written(), before, `${operation} by ${actor} wrote`);
      if (operation === 'submit' && status === 201) own[actor] = answer.body.id;
      cells++;
    }
  }
  assert.equal(cells, 80);
});

// ---------------------------------------------------------------- the books themselves

step('W03: every saved book equals its entries played again through platform/b7', async () => {
  const result = await replayed(app.db);
  assert.ok(result.books >= 15 && result.entries >= 60, JSON.stringify(result));
});

step('W03: a book that does not match its last entry is not written on, and stored entries cannot change', async () => {
  const equipment = await app.vehicle('Z1');
  const form = await app.ok('A-M', 'v2/checklist/form');
  const body = {formId: 'F-A', formVersion: form.formVersion, atMs: vn(march(6), '06:10'), meter: '1.000', answers: []};
  await app.ok('A-NV11', submissions(equipment), body);
  await app.db.query('UPDATE checklist_book SET seq = 0 WHERE equipment = $1', [equipment]);
  await app.refused(409, 'BOOK_MISMATCH', 'A-NV11', submissions(equipment), body);
  assert.equal(await entries(equipment), 1);
  await app.db.query('UPDATE checklist_book SET seq = 1 WHERE equipment = $1', [equipment]);
  await assert.rejects(app.db.query(`UPDATE checklist_entry SET actor = 'A-M'`), /CHECKLIST_APPEND_ONLY/);
  await assert.rejects(app.db.query('DELETE FROM checklist_entry'), /CHECKLIST_APPEND_ONLY/);
  await assert.rejects(app.db.query('DELETE FROM checklist_form'), /CHECKLIST_APPEND_ONLY/);
});
